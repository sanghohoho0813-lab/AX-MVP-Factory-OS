/**
 * 모듈이 쌓는 기록 (D-91).
 *
 * 원본 OS 들은 저마다 데이터를 들고 있었다 — 고용지원금은 직원·회차, 연구소는 연구과제·연구노트,
 * 세일즈는 리드·교육·법령. 그 기록들이 이 OS 안에 살 자리를 만든다.
 *
 * 원칙
 *  - **업체(회사)는 만들지 않는다.** 업체는 이 OS 의 고객 운영 하나뿐이다(`operations_clients`).
 *    모듈 기록은 `clientId` 로 그 업체를 가리킨다. 명단이 두 벌로 갈라지지 않게.
 *  - 모듈마다 상자 하나(`moduleKey`), 상자 안에 갈래(`bucket`) 별로 줄(row)이 쌓인다.
 *  - 로컬 모드: 이 브라우저(localStorage). 클라우드 모드: 추가 전용 표 `module_data`
 *    (`supabase/module_data.sql` — 대표가 실행할 때까지는 브라우저에 쌓이고, 실행하면 클라우드로 간다).
 *  - 주민등록번호·비밀번호는 여기에 들어오지 않는다. 그런 값은 애초에 만들지 않는다.
 */

import { getDataModeConfig } from '../data/dataMode'
import { announceStorageFull, isQuotaError, StorageFullError } from '../storage/storageFull'
import { getSupabaseClient } from '../lib/supabase/client'
import { generateId } from '../storage/localStore'
import { nowIso } from '../lib/appClock'
import { insertOnce, sameSig, sureSave } from './insertOnce'

const PREFIX = 'axmvp.module.'

/** D-535 이 창이 마지막으로 본 판(줄 id → updated_at). 서버가 고칠 때마다 updated_at 을 서버 시각으로 바꾼다(트리거) */
const rowVersions = new Map<string, string>()
/** D-535 같은 줄 저장은 부른 순서대로 하나씩(앞 저장이 끝나 새 판을 기억한 뒤 다음 저장) — 이 창 스스로와 '충돌' 하지 않게 */
const rowChains = new Map<string, Promise<unknown>>()
/** D-535 다른 기기가 먼저 고친 판을 덮기 전에 보관해 두는 갈래 이름 — 같은 모듈 안 `<갈래>.overwritten` */
export const OVERWRITTEN_SUFFIX = '.overwritten'
export const MODULE_OVERWROTE_EVENT = 'axmvp:module-overwrote'

export interface ModuleRow {
  id: string
  /** 어느 업체의 기록인가 (업체와 상관없는 것은 '') */
  clientId: string
  /** 내용 — 갈래마다 모양이 다르다 */
  data: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

function keyOf(moduleKey: string, bucket: string, workspaceId: string | null): string {
  return `${PREFIX}${moduleKey}.${bucket}${workspaceId ? `.${workspaceId}` : ''}`
}

function isCloud(): boolean {
  return getDataModeConfig().mode === 'supabase'
}

/* ------------------------------------------------------------------ */
/* 브라우저 저장 (로컬 모드 · 클라우드 표가 아직 없을 때의 대비)            */
/* ------------------------------------------------------------------ */

/** localStorage 가 없는 곳(시험·서버)에서는 이 세션 메모리에만 담는다 */
const memory = new Map<string, string>()
/** 저장 공간이 차서 메모리에만 들고 있는 칸 — 읽을 때 메모리 것이 최신이다 */
const overflowKeys = new Set<string>()

function rawGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return memory.get(key) ?? null
    if (overflowKeys.has(key)) {
      // D-1071 자리가 났으면 그때 남긴다 — 다시 누른 저장이 '이미 있다' 고 넘어가 끝내 안 남는 일이 없게
      const held = memory.get(key) ?? null
      if (held !== null)
        try {
          localStorage.setItem(key, held)
          overflowKeys.delete(key)
        } catch {
          /* 아직 가득 참 — 이 창에서만 들고 있는다 */
        }
      return held
    }
    return localStorage.getItem(key)
  } catch {
    return memory.get(key) ?? null
  }
}

function rawSet(key: string, value: string): void {
  if (typeof localStorage === 'undefined') {
    memory.set(key, value)
    return
  }
  try {
    localStorage.setItem(key, value)
    overflowKeys.delete(key)
  } catch (cause) {
    // D-95: 전에는 여기서 조용히 메모리에만 담아 '저장된 척' 했다 — 새로고침하면 사라졌다.
    // 지금 창에서는 계속 쓰게 메모리에 두되, 저장 못 한 것은 알린다(OS 띠 + 부른 쪽에 오류).
    memory.set(key, value)
    overflowKeys.add(key)
    if (isQuotaError(cause)) {
      announceStorageFull(key)
      throw new StorageFullError()
    }
    throw cause
  }
}

function readLocal(key: string): ModuleRow[] {
  try {
    const raw = rawGet(key)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as ModuleRow[]).filter((r) => r && typeof r.id === 'string') : []
  } catch {
    return []
  }
}

function writeLocal(key: string, rows: ModuleRow[]): void {
  rawSet(key, JSON.stringify(rows))
}

/* ------------------------------------------------------------------ */
/* 클라우드 저장 (있으면 쓰고, 없으면 조용히 브라우저로)                   */
/* ------------------------------------------------------------------ */

/** 표가 아직 없는지 (대표가 SQL 을 아직 실행하지 않은 상태) */
function missingTable(message: string): boolean {
  return /module_data/.test(message) && /(does not exist|not find|schema cache)/i.test(message)
}

/** 한 번에 받는 줄 수 — 서버가 그 뒤를 조용히 자른다 */
const LIST_PAGE = 1000

async function cloudList(workspaceId: string, moduleKey: string, bucket: string, clientIds?: readonly string[]): Promise<ModuleRow[] | null> {
  try {
    const got = new Map<string, ModuleRow>()
    // 첫 쪽은 예전 그대로 · 꽉 찼을 때만 이어 받는다(직원 기록이 1,000줄을 넘으면 오래된 줄이 말없이 빠졌다)
    for (let from = 0; from < 50_000; from += LIST_PAGE) {
      let query = getSupabaseClient()
        .from('module_data')
        .select('*')
        .eq('workspace_id', workspaceId)
        .eq('module_key', moduleKey)
        .eq('bucket', bucket)
      if (clientIds) query = query.in('client_id', [...clientIds])
      const page = query.order('updated_at', { ascending: false }).order('id')
      const { data, error } = await (from ? page.range(from, from + LIST_PAGE - 1) : page)
      if (error) {
        if (missingTable(error.message)) return null
        throw error
      }
      const size = got.size
      for (const row of data ?? []) {
        const r = fromRow(row as Record<string, unknown>)
        got.set(r.id, r)
      }
      if ((data ?? []).length < LIST_PAGE || got.size === size) break
    }
    const rows = [...got.values()]
    // D-535 이 창이 읽은 판을 기억 — 나중에 고쳐 저장할 때 '그새 다른 기기가 고쳤나' 를 이 판과 견준다
    for (const r of rows) {
      rowVersions.set(r.id, r.updatedAt)
      // 새로 읽었으면 화면도 이 판을 들고 있다 — 예전에 합친 것을 또 얹지 않는다(취소한 입금이 되살아나지 않게). 저장이 줄 서 있으면 그 저장이 끝날 때까지 둔다
      if (!rowChains.has(r.id)) mergedAs.delete(r.id)
    }
    return rows
  } catch (cause) {
    if (cause instanceof Error && missingTable(cause.message)) return null
    throw cause
  }
}

function fromRow(row: Record<string, unknown>): ModuleRow {
  const payload = (row.payload ?? {}) as Record<string, unknown>
  return {
    id: String(row.id ?? generateId()),
    clientId: typeof row.client_id === 'string' ? row.client_id : '',
    data: payload,
    createdAt: typeof row.created_at === 'string' ? row.created_at : nowIso(),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : nowIso(),
  }
}

/* ------------------------------------------------------------------ */
/* 바깥에서 쓰는 것                                                      */
/* ------------------------------------------------------------------ */

/** clientIds 를 주면 그 업체 것만(D-1008 — 한 업체의 보고서를 만들며 작업공간 전체를 읽지 않게 · 많아도 잘리지 않게) */
export async function listRows(
  workspaceId: string | null,
  moduleKey: string,
  bucket: string,
  clientIds?: readonly string[],
): Promise<ModuleRow[]> {
  if (isCloud() && workspaceId) {
    const cloud = await cloudList(workspaceId, moduleKey, bucket, clientIds)
    if (cloud) return cloud
  }
  const rows = readLocal(keyOf(moduleKey, bucket, workspaceId))
  return clientIds ? rows.filter((r) => clientIds.includes(r.clientId)) : rows
}

/** 한 줄만 — 없으면 null(D-1022 답을 못 받은 저장이 정말 들어갔나 볼 때) */
export async function readRow(workspaceId: string | null, moduleKey: string, bucket: string, id: string): Promise<ModuleRow | null> {
  if (isCloud() && workspaceId) {
    const { data, error } = await getSupabaseClient().from('module_data').select('*').eq('id', id).eq('workspace_id', workspaceId).maybeSingle()
    if (!error) return data ? fromRow(data as Record<string, unknown>) : null
    if (!missingTable(error.message)) throw error
  }
  return readLocal(keyOf(moduleKey, bucket, workspaceId)).find((r) => r.id === id) ?? null
}

/** D-521 내보내기용 — 어느 상자 · 갈래의 줄인지까지 */
export interface WorkspaceModuleRow extends ModuleRow {
  moduleKey: string
  bucket: string
}

/**
 * D-521 이 작업공간의 모듈 기록 전부(작업공간 전체 내보내기 — 읽기만).
 * 클라우드 모드가 아니거나 서버 표가 아직 없으면 null — 그때 모듈 기록은 이 브라우저에 있고 백업의 도구 입력값 칸에 이미 담긴다.
 * 1000줄씩 끝까지 읽는다(안전 상한 50,000줄). 서버가 이 작업공간 구성원에게만 준다(RLS).
 */
export async function listWorkspaceRows(workspaceId: string | null): Promise<WorkspaceModuleRow[] | null> {
  if (!isCloud() || !workspaceId) return null
  const PAGE = 1000
  const out: WorkspaceModuleRow[] = []
  for (let from = 0; from < 50_000; from += PAGE) {
    const { data, error } = await getSupabaseClient()
      .from('module_data')
      .select('*')
      .eq('workspace_id', workspaceId)
      // 고정 순서(id) — 내보내는 사이 다른 기기가 저장해도 쪽이 밀려 줄이 겹치거나 빠지지 않게
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) {
      if (missingTable(error.message)) return null
      throw error
    }
    const rows = (data ?? []) as Record<string, unknown>[]
    out.push(...rows.map((row) => ({ ...fromRow(row), moduleKey: String(row.module_key ?? ''), bucket: String(row.bucket ?? '') })))
    if (rows.length < PAGE) break
  }
  return out
}

export async function saveRow(
  workspaceId: string | null,
  moduleKey: string,
  bucket: string,
  input: { id?: string; clientId?: string; data: Record<string, unknown> },
): Promise<ModuleRow> {
  const now = nowIso()
  const row: ModuleRow = {
    id: input.id ?? generateId(),
    clientId: input.clientId ?? '',
    data: input.data,
    createdAt: now,
    updatedAt: now,
  }

  if (isCloud() && workspaceId) {
    try {
      // D-1025 번호가 정해진 줄이라 다시 보내도 한 벌 — 답을 못 받으면 잠깐 쉬고 다시 보낸다
      const data = await sureSave(async () => {
        const { data, error } = await getSupabaseClient()
          .from('module_data')
          .upsert({
            id: row.id,
            workspace_id: workspaceId,
            module_key: moduleKey,
            bucket,
            client_id: row.clientId || null,
            payload: row.data,
            updated_at: now,
          })
          .select()
          .single()
        if (error && !missingTable(error.message)) throw error
        return data
      })
      if (data) {
        const saved = fromRow(data as Record<string, unknown>)
        // D-1022 이 창이 방금 쓴 판 — 기억하지 않으면 새로 만든 줄을 처음 고칠 때 내 앞 저장을 다른 기기 것으로 본다(지운 칸이 되살아났다)
        rowVersions.set(saved.id, saved.updatedAt)
        return saved
      }
    } catch (cause) {
      if (!(cause instanceof Error && missingTable(cause.message))) throw cause
    }
  }

  const key = keyOf(moduleKey, bucket, workspaceId)
  const rows = readLocal(key)
  const at = rows.findIndex((r) => r.id === row.id)
  if (at >= 0) rows[at] = { ...rows[at], ...row, createdAt: rows[at].createdAt }
  else rows.unshift(row)
  writeLocal(key, rows)
  return row
}

/** D-1025 새 줄 하나 — 저장은 됐는데 답만 못 받아 다시 누르면 같은 번호로(같은 글이 두 줄이 되지 않게) */
export async function saveNewRow(workspaceId: string | null, moduleKey: string, bucket: string, input: { clientId?: string; data: Record<string, unknown> }, prefix = ''): Promise<ModuleRow> {
  const id = `${prefix}${generateId()}`
  if (!isCloud() || !workspaceId) return saveRow(workspaceId, moduleKey, bucket, { ...input, id })
  return insertOnce({
    sig: sameSig(`${moduleKey}.${bucket}`, workspaceId, input),
    id,
    insert: (key) => saveRow(workspaceId, moduleKey, bucket, { ...input, id: key }),
    find: (key) => readRow(workspaceId, moduleKey, bucket, key),
  })
}

/**
 * D-535 고쳐 저장하기 — 다른 기기의 고침을 **알림 없이 지우지 않는다**(점검 A3).
 *
 * 예전 saveRow 는 줄을 통째로 덮었다(나중에 저장한 쪽이 이김 · 알림 없음). PC 와 휴대폰에서 같은 기록을 고치면 한쪽 고침이 조용히 사라졌다.
 * 이 함수는 저장을 막지 않는다(저장이 새로 실패하는 길을 만들지 않는다). 대신
 *   1. 이 창이 읽은 판 그대로면 → 그 판에만 고쳐 쓴다(보통 이 길 — 요청 하나).
 *   2. 그새 다른 기기가 고쳤으면 → 그 판을 같은 모듈의 `<갈래>.overwritten` 에 **보관해 두고** 내 것을 저장한다 + OS 띠로 알린다.
 *      보관 줄은 백업(전체 내보내기 · 모듈 기록)에 그대로 담긴다. 보관을 못 하면 덮지 않고 오류를 낸다(두 판 모두 지킨다).
 *   3. 그 줄이 그새 지워졌으면 → 다시 만든다(내 글을 잃지 않게).
 *   이 창이 그 줄을 읽은 적이 없으면(새 줄 · 처음) → 넣기만 한다. 번호가 정해진 줄을 다른 기기가 먼저 만들었으면 그 위에 합친다(D-1022).
 * 로컬 모드(브라우저 하나)는 예전 그대로.
 */
export async function saveRowChecked(
  workspaceId: string | null,
  moduleKey: string,
  bucket: string,
  /** before — D-1022 고치기 전 내용. 있으면 그새 다른 기기가 고친 **다른 칸**은 덮지 않고 합친다(같은 칸을 고쳤을 때만 보관해 두고 덮는다) */
  input: { id?: string; clientId?: string; data: Record<string, unknown>; before?: Record<string, unknown> },
): Promise<ModuleRow> {
  const id = input.id
  if (!id || !isCloud() || !workspaceId) return saveRow(workspaceId, moduleKey, bucket, input)
  const prev = rowChains.get(id) ?? Promise.resolve()
  const run = prev.catch(() => undefined).then(async () => {
    const data = await overMerged(id, input)
    return sureSave(() => saveCheckedNow(workspaceId, moduleKey, bucket, { ...input, id, data }))
  })
  const tail = run.catch(() => undefined)
  rowChains.set(id, tail)
  void tail.then(() => {
    if (rowChains.get(id) === tail) rowChains.delete(id)
  })
  return run
}

/** D-1022 다른 기기 것과 합쳐 저장한 줄 — 화면이 그 칸을 받아 가기 전에 이미 줄 서 있던 다음 저장이 합친 것을 지우지 않게 */
const mergedAs = new Map<string, { sent: Record<string, unknown>; stored: Record<string, unknown> }>()
async function overMerged(id: string, input: { data: Record<string, unknown>; before?: Record<string, unknown> }): Promise<Record<string, unknown>> {
  const m = mergedAs.get(id)
  if (!m) return input.data
  const { mergeRow, sameValue } = await import('./clientMerge')
  const seen = input.before ?? input.data
  const news = Object.keys({ ...m.stored, ...m.sent }).filter((k) => !sameValue(m.stored[k], m.sent[k]))
  if (news.every((k) => sameValue(seen[k], m.stored[k]))) {
    mergedAs.delete(id)
    return input.data
  }
  const data = mergeRow(m.sent, input.data, m.stored).data
  mergedAs.set(id, { sent: input.data, stored: data })
  return data
}

/** D-1022 답을 못 받은 저장들 — 넘긴 내용(몇 개까지). 서버에 이미 들어가 있으면 다른 기기 것이 아니라 내 것이다 */
const unanswered = new Map<string, Record<string, unknown>[]>()
const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v ?? {}))

async function saveCheckedNow(
  workspaceId: string,
  moduleKey: string,
  bucket: string,
  input: { id: string; clientId?: string; data: Record<string, unknown>; before?: Record<string, unknown> },
): Promise<ModuleRow> {
  const base = rowVersions.get(input.id)
  const db = getSupabaseClient()
  const now = nowIso()
  const lost = unanswered.get(input.id) ?? []
  unanswered.set(input.id, [...lost, input.data].slice(-6))
  // 이 창이 읽은 적 없는 줄(처음 저장) — 넣기만 한다. 다른 기기가 먼저 같은 번호로 만들었으면 아래에서 합친다(덮지 않는다)
  const { data, error } = base
    ? await db
        .from('module_data')
        .update({ client_id: input.clientId || null, payload: input.data, updated_at: now })
        .eq('id', input.id)
        .eq('workspace_id', workspaceId)
        .eq('updated_at', base)
        .select()
        .maybeSingle()
    : await db
        .from('module_data')
        .insert({ id: input.id, workspace_id: workspaceId, module_key: moduleKey, bucket, client_id: input.clientId || null, payload: input.data, updated_at: now })
        .select()
        .maybeSingle()
  if (error && (base || error.code !== '23505')) {
    if (missingTable(error.message)) {
      unanswered.delete(input.id)
      return saveRow(workspaceId, moduleKey, bucket, input)
    }
    throw error
  }
  unanswered.delete(input.id)
  if (data) {
    const row = fromRow(data as Record<string, unknown>)
    rowVersions.set(row.id, row.updatedAt)
    return row
  }
  // 0줄 — 판이 바뀌었거나(다른 기기가 먼저 고침) 줄이 없다(지워짐)
  const { data: cur, error: readError } = await db.from('module_data').select('*').eq('id', input.id).eq('workspace_id', workspaceId).maybeSingle()
  if (readError) throw readError
  if (cur && lost.length) {
    const { sameValue } = await import('./clientMerge')
    const there = (cur as { payload?: unknown }).payload ?? {}
    if (lost.some((x) => sameValue(there, plain(x)))) {
      // 답을 못 받은 내 앞 저장이 그대로 들어가 있다 — 그 판을 이어 고친다(합치지 않는다 · 알리지 않는다)
      rowVersions.set(input.id, String((cur as Record<string, unknown>).updated_at ?? ''))
      return saveCheckedNow(workspaceId, moduleKey, bucket, input)
    }
  }
  let clash = true
  const before = input.before ?? (base ? null : {})
  if (cur && before) {
    const theirs = cur as Record<string, unknown>
    const { mergeRow } = await import('./clientMerge')
    const both = mergeRow(before, input.data, (theirs.payload ?? {}) as Record<string, unknown>)
    mergedAs.set(input.id, { sent: input.data, stored: both.data })
    input = { ...input, data: both.data }
    clash = both.clash
  }
  if (cur && !clash) {
    // 겹친 칸이 없다 — 방금 읽은 판 위에만 쓴다(그 사이 또 바뀌었으면 처음부터)
    const at = String((cur as Record<string, unknown>).updated_at ?? '')
    const again = await db.from('module_data').update({ client_id: input.clientId || null, payload: input.data, updated_at: nowIso() }).eq('id', input.id).eq('workspace_id', workspaceId).eq('updated_at', at).select().maybeSingle()
    if (again.error) throw again.error
    if (again.data) {
      const row = fromRow(again.data as Record<string, unknown>)
      rowVersions.set(row.id, row.updatedAt)
      return row
    }
    rowVersions.set(input.id, at)
    return saveCheckedNow(workspaceId, moduleKey, bucket, { ...input, before: (cur as { payload?: Record<string, unknown> }).payload ?? {} })
  }
  if (cur) {
    const theirs = cur as Record<string, unknown>
    const keepId = `ow_${input.id}_${Date.now().toString(36)}`.slice(0, 120)
    const { error: keepError } = await db.from('module_data').insert({
      id: keepId,
      workspace_id: workspaceId,
      module_key: moduleKey,
      bucket: `${bucket}${OVERWRITTEN_SUFFIX}`,
      client_id: typeof theirs.client_id === 'string' ? theirs.client_id : null,
      payload: { originalId: input.id, originalUpdatedAt: theirs.updated_at ?? '', replacedAt: now, data: theirs.payload ?? {} },
    })
    if (keepError) {
      throw new Error('다른 기기에서 먼저 고친 내용이 있어 저장하지 않았어요(그 내용을 보관하지 못했어요) — 새로 고친 뒤 다시 저장해 주세요.')
    }
    announceOverwrote(moduleKey, bucket)
  }
  const row = await saveRow(workspaceId, moduleKey, bucket, input)
  rowVersions.set(row.id, row.updatedAt)
  return row
}

function announceOverwrote(moduleKey: string, bucket: string): void {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent(MODULE_OVERWROTE_EVENT, { detail: { moduleKey, bucket } }))
  } catch {
    /* 알림을 못 보내도 보관 · 저장은 끝났다 */
  }
}

/* ------------------------------------------------------------------ */
/* D-550 SYNC-5 덮이기 전 판 보기 · 되돌리기                              */
/* ------------------------------------------------------------------ */

/** D-550 보관해 둔 '덮이기 전 판' 하나(D-535 가 `<갈래>.overwritten` 에 넣은 줄) */
export interface OverwrittenEntry {
  /** 보관 줄 id */
  id: string
  moduleKey: string
  /** 원래 갈래(.overwritten 을 뺀 것) */
  bucket: string
  clientId: string
  /** 덮인 원래 줄 id */
  originalId: string
  /** 덮이기 전 그 판의 시각(서버) */
  originalUpdatedAt: string
  /** 덮인 때 */
  replacedAt: string
  data: Record<string, unknown>
  /** 이 판으로 되돌린 때(되돌린 적 없으면 '') */
  restoredAt: string
  /** 'restore' = 되돌리기 직전에 보관한 그때 내용 · '' = 다른 기기 저장에 덮인 내용 */
  reason: '' | 'restore'
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')

function toEntry(row: Record<string, unknown>): OverwrittenEntry {
  const p = (row.payload ?? {}) as Record<string, unknown>
  const bucket = String(row.bucket ?? '')
  const data = p.data
  return {
    id: String(row.id ?? ''),
    moduleKey: String(row.module_key ?? ''),
    bucket: bucket.endsWith(OVERWRITTEN_SUFFIX) ? bucket.slice(0, -OVERWRITTEN_SUFFIX.length) : bucket,
    clientId: typeof row.client_id === 'string' ? row.client_id : '',
    originalId: str(p.originalId),
    originalUpdatedAt: str(p.originalUpdatedAt),
    replacedAt: str(p.replacedAt) || str(row.created_at),
    data: data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {},
    restoredAt: str(p.restoredAt),
    reason: p.reason === 'restore' ? 'restore' : '',
  }
}

/**
 * D-550 이 작업공간에 보관된 '덮이기 전 판' — 새것부터(최근 limit 개).
 * 클라우드가 아니면 null(보관은 클라우드에서만 생긴다 — D-535). 서버가 이 작업공간 구성원에게만 준다(RLS).
 */
export async function listOverwritten(workspaceId: string | null, limit = 200): Promise<OverwrittenEntry[] | null> {
  if (!isCloud() || !workspaceId) return null
  const { data, error } = await getSupabaseClient()
    .from('module_data')
    .select('*')
    .eq('workspace_id', workspaceId)
    .like('bucket', `%${OVERWRITTEN_SUFFIX}`)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) {
    if (missingTable(error.message)) return null
    throw error
  }
  return ((data ?? []) as Record<string, unknown>[]).map(toEntry).filter((e) => e.originalId && e.bucket)
}

/** D-550 지금 그 기록(원래 줄) — 달라진 곳을 견주려고 읽기만. 지워졌으면 null */
export async function readModuleRow(workspaceId: string, id: string): Promise<ModuleRow | null> {
  const { data, error } = await getSupabaseClient().from('module_data').select('*').eq('id', id).eq('workspace_id', workspaceId).maybeSingle()
  if (error) throw error
  return data ? fromRow(data as Record<string, unknown>) : null
}

/**
 * D-550 보관한 판으로 되돌리기 — **지금 내용을 먼저 보관하고** 되돌린다(되돌린 것도 다시 되돌릴 수 있게 · 지우는 것 0).
 *   1. 지금 줄이 있으면 → 그 내용을 같은 보관 갈래에 넣는다(reason 'restore'). 못 넣으면 되돌리지 않는다.
 *   2. 읽은 판 그대로일 때만 덮는다(그새 다른 기기가 또 고쳤으면 멈추고 알림 — 그 내용도 지키게).
 *   3. 지금 줄이 지워졌으면 → 같은 id 로 다시 만든다.
 *   4. 보관 줄에 '되돌린 때' 를 적는다(실패해도 되돌리기는 끝 — 표시만 빠짐).
 * 이 창이 기억한 판(rowVersions)은 일부러 그대로 둔다 — 이 창에 그 기록을 연 화면이 남아 예전 내용으로 저장하면 D-535 길로 되돌린 판을 다시 보관한다(조용히 덮지 않음).
 */
export async function restoreOverwritten(workspaceId: string, entryId: string): Promise<{ recreated: boolean }> {
  const db = getSupabaseClient()
  const { data: arch, error } = await db.from('module_data').select('*').eq('id', entryId).eq('workspace_id', workspaceId).maybeSingle()
  if (error) throw error
  if (!arch) throw new Error('보관한 내용을 찾지 못했어요 — 목록을 새로 읽어 주세요.')
  const archRow = arch as Record<string, unknown>
  const entry = toEntry(archRow)
  if (!entry.originalId || !entry.bucket) throw new Error('어느 기록의 내용인지 알 수 없어 되돌리지 않았어요.')
  const now = nowIso()
  const { data: cur, error: curError } = await db.from('module_data').select('*').eq('id', entry.originalId).eq('workspace_id', workspaceId).maybeSingle()
  if (curError) throw curError
  if (cur) {
    const theirs = cur as Record<string, unknown>
    const { error: keepError } = await db.from('module_data').insert({
      id: `ow_${entry.originalId}_${Date.now().toString(36)}`.slice(0, 120),
      workspace_id: workspaceId,
      module_key: entry.moduleKey,
      bucket: `${entry.bucket}${OVERWRITTEN_SUFFIX}`,
      client_id: typeof theirs.client_id === 'string' ? theirs.client_id : null,
      payload: { originalId: entry.originalId, originalUpdatedAt: theirs.updated_at ?? '', replacedAt: now, data: theirs.payload ?? {}, reason: 'restore', restoredFrom: entry.id },
    })
    if (keepError) throw new Error('지금 내용을 보관하지 못해 되돌리지 않았어요 — 인터넷을 확인하고 다시 눌러 주세요.')
    const { data: done, error: saveError } = await db
      .from('module_data')
      .update({ client_id: entry.clientId || null, payload: entry.data, updated_at: now })
      .eq('id', entry.originalId)
      .eq('workspace_id', workspaceId)
      .eq('updated_at', String(theirs.updated_at ?? ''))
      .select()
      .maybeSingle()
    if (saveError) throw saveError
    if (!done) throw new Error('그사이 다른 기기에서 이 기록을 또 고쳤어요 — 목록을 새로 읽고 다시 눌러 주세요(방금 내용도 보관해 두었어요).')
  } else {
    const { error: makeError } = await db.from('module_data').insert({
      id: entry.originalId,
      workspace_id: workspaceId,
      module_key: entry.moduleKey,
      bucket: entry.bucket,
      client_id: entry.clientId || null,
      payload: entry.data,
    })
    if (makeError) throw new Error('지워진 기록을 다시 만들지 못했어요 — 다시 눌러 주세요.')
  }
  const p = (archRow.payload ?? {}) as Record<string, unknown>
  await db
    .from('module_data')
    .update({ payload: { ...p, restoredAt: now } })
    .eq('id', entry.id)
    .eq('workspace_id', workspaceId)
    .then(
      () => undefined,
      () => undefined,
    )
  // 되돌린 판이 지금 것이다 — 예전에 합친 것을 다음 저장에 또 얹지 않는다
  mergedAs.delete(entry.originalId)
  return { recreated: !cur }
}

export async function deleteRow(
  workspaceId: string | null,
  moduleKey: string,
  bucket: string,
  id: string,
): Promise<void> {
  if (isCloud() && workspaceId) {
    try {
      const { error } = await getSupabaseClient().from('module_data').delete().eq('id', id).eq('workspace_id', workspaceId)
      if (error && !missingTable(error.message)) throw error
      if (!error) {
        rowVersions.delete(id)
        mergedAs.delete(id)
        return
      }
    } catch (cause) {
      if (!(cause instanceof Error && missingTable(cause.message))) throw cause
    }
  }
  const key = keyOf(moduleKey, bucket, workspaceId)
  writeLocal(key, readLocal(key).filter((r) => r.id !== id))
}

/**
 * 이 모듈의 한 갈래를 통째로 바꾼다 (가져오기·되돌리기용).
 * D-120: 새 줄을 먼저 넣고(같은 id 는 고쳐 쓰고) 그다음 새 목록에 없는 줄만 지운다 —
 * 예전에는 먼저 다 지우고 넣어서, 넣기가 실패하면 갈래가 통째로 비었다.
 */
export async function replaceRows(
  workspaceId: string | null,
  moduleKey: string,
  bucket: string,
  rows: ModuleRow[],
): Promise<void> {
  if (isCloud() && workspaceId) {
    try {
      const client = getSupabaseClient()
      let usable = true
      if (rows.length > 0) {
        const { error } = await client.from('module_data').upsert(
          rows.map((r) => ({
            id: r.id,
            workspace_id: workspaceId,
            module_key: moduleKey,
            bucket,
            client_id: r.clientId || null,
            payload: r.data,
            updated_at: r.updatedAt,
          })),
          { onConflict: 'id' },
        )
        if (error && !missingTable(error.message)) throw error
        if (error) usable = false
      }
      if (usable) {
        let del = client.from('module_data').delete().eq('workspace_id', workspaceId).eq('module_key', moduleKey).eq('bucket', bucket)
        if (rows.length > 0) del = del.not('id', 'in', `(${rows.map((r) => `"${r.id.replace(/"/g, '')}"`).join(',')})`)
        const { error: delError } = await del
        if (delError && !missingTable(delError.message)) throw delError
        if (!delError) return
      }
    } catch (cause) {
      if (!(cause instanceof Error && missingTable(cause.message))) throw cause
    }
  }
  writeLocal(keyOf(moduleKey, bucket, workspaceId), rows)
}

/** 화면에서 바로 쓰기 좋은 모양 — id 와 내용만 */
export function rowData<T>(row: ModuleRow): T & { id: string; clientId: string } {
  return { ...(row.data as T), id: row.id, clientId: row.clientId }
}
