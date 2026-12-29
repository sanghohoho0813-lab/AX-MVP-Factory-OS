/**
 * D-1017 엑셀 목록 → 업체 기록 저장 · 되돌리기.
 *
 * 저장은 있던 길 그대로 — 새 업체는 createClient(처음부터 계약일 · 받을 돈 · 메모까지 한 번에), 이미 있는 업체는 editClient 로 빈 칸만.
 * 중간에 끊기면 넣은 곳까지 남고, 다시 누르면 남은 곳만 이어서 넣는다(누를 때마다 서버 목록을 다시 읽어 넣은 곳은 '이미 있는 곳' 이 된다).
 */
import type { ClientOpsRecord, ServiceKey } from '../types/clientOps'
import { emptySales, isCustomServiceKey } from '../types/clientOps'
import { SERVICES } from '../content/clientOpsCatalog'
import { workNameKey } from './contractWork'
import { todayLocalDate } from '../lib/appClock'
import { createClient, deleteClient, editClient, listClients } from './clientOpsService'
import type { RowKind } from './clientBulkMore'
import { listJournal } from './journalService'
import { fillFromRows, kindOfRow, planBulk, type PasteRow } from './clientBulkPaste'
import { mergeClientEdits } from './clientMerge'
import { archiveCustomService, ensureWorkItems, listCustomServices, loadCustomServicesIntoCatalog } from './customServiceService'

export interface ImportResult {
  added: ClientOpsRecord[]
  /** 빈 칸을 채운 업체 — 채우기 전 · 채운 뒤 */
  filled: { before: ClientOpsRecord; after: ClientOpsRecord }[]
  /** 이번에 새로 만든(또는 되살린) 업무 항목 — 되돌리면 아무도 안 쓸 때 다시 내린다 */
  works: ServiceKey[]
}

/** 보냈는데 답을 못 받은 저장 하나 — 새 업체는 우리가 정한 id 로, 채운 업체는 우리가 남긴 활동 줄의 시각으로 알아본다 */
export interface PendingSave {
  id: string
  /** 빈 칸을 채우던 업체면 채우기 전 기록 · 새 업체면 null */
  before: ClientOpsRecord | null
  at: string
}

export class ImportStopped extends Error {
  readonly done: ImportResult
  readonly at: string
  /** 서버에 들어갔는지 아직 모르는 저장 — 다음에 누를 때 · 되돌릴 때 다시 본다 */
  readonly pending: PendingSave | null
  constructor(done: ImportResult, at: string, pending: PendingSave | null, cause: unknown) {
    super(cause instanceof Error ? cause.message : '저장하지 못했습니다', { cause })
    this.done = done
    this.at = at
    this.pending = pending
  }
}
/** 지금 업체 목록을 못 읽었다 — 무엇이 이미 있는지 모르니 넣지 않는다 */
export class ImportNotReady extends Error {}

export interface ImportInput {
  rows: PasteRow[]
  /** 줄에 '구분' 이 없을 때 */
  kind: RowKind | null
  /** 이미 있는 곳의 빈 칸도 채울지 */
  fillExisting: boolean
  /** 이름만 같은 곳을 다른 회사로 새로 등록할지 */
  asNew?: boolean
  /** 업무 탭에 '진행 중' 으로 시작할 업무 이름 */
  works: readonly string[]
  /** D-1019 매달 받는 돈을 달마다 받을 돈으로(끄면 메모) */
  monthly?: boolean
  /** 앞서 답을 못 받은 저장 — 들어가 있으면 이번에 넣은 것으로 센다(되돌리기에서 빠지지 않게) */
  resume?: PendingSave
}

const STATUS = { contract: 'active', prospect: 'waiting', closed: 'completed' } as const

/**
 * 넣는다 — **누른 그 순간 서버의 목록을 다시 읽고** 거기에 맞춰 다시 계획한다.
 * 화면이 들고 있던 목록이 오래됐거나(다른 탭 · 끊긴 뒤) 아예 못 읽었을 때 같은 업체가 두 벌 생겼다.
 * 두 탭에서 같이 누르면 서로의 업체를 못 본 채 두 벌이 되므로, 이 브라우저에서는 한 번에 하나만 돈다.
 */
export function importClients(workspaceId: string | null, input: ImportInput, onProgress: (done: number) => void = () => undefined): Promise<ImportResult> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  if (!locks) return runImport(workspaceId, input, onProgress)
  return locks.request(`client-import:${workspaceId ?? 'local'}`, { ifAvailable: true }, (lock) => {
    if (!lock) throw new ImportNotReady('다른 탭에서 고객 목록을 넣고 있어요 — 끝난 뒤 다시 눌러 주세요')
    return runImport(workspaceId, input, onProgress)
  })
}

async function runImport(workspaceId: string | null, input: ImportInput, onProgress: (done: number) => void): Promise<ImportResult> {
  const today = todayLocalDate()
  const out: ImportResult = { added: [], filled: [], works: [] }
  let fresh: ClientOpsRecord[]
  try {
    fresh = await listClients(workspaceId)
  } catch (cause) {
    throw new ImportNotReady('지금 업체 목록을 읽지 못해 아무것도 넣지 않았어요 — 인터넷을 확인하고 다시 눌러 주세요', { cause })
  }
  const settled = input.resume?.id
  if (input.resume) countPending(out, input.resume, fresh)
  const plan = planBulk(input.rows, fresh, today, { asNew: input.asNew })
  let name = ''
  let pending: PendingSave | null = null
  try {
    // 이 화면에 있는 기본 업무('정책자금 · 정부지원금')는 짧은 이름('정책자금')으로도 같은 것 — 같은 뜻의 항목을 하나 더 만들지 않는다
    const builtin = new Map(input.works.flatMap((w) => {
      const hit = SERVICES.filter((s) => !isCustomServiceKey(s.key) && [s.label, s.shortLabel].some((l) => workNameKey(l) === workNameKey(w)))
      return hit.length === 1 ? [[w, hit[0].key] as const] : []
    }))
    const own = input.works.filter((w) => !builtin.has(w))
    const before = own.length ? new Set((await listCustomServices(workspaceId)).filter((c) => !c.archived).map((c) => c.key)) : new Set<ServiceKey>()
    const made = await ensureWorkItems(workspaceId, own)
    out.works = [...new Set(made.values())].filter((k) => isCustomServiceKey(k) && !before.has(k))
    const workKeys = new Map([...made, ...builtin])
    for (const row of plan.add) {
      name = row.companyName
      const at = new Date().toISOString()
      const kind = kindOfRow(row, input.kind) ?? 'contract'
      const saved = await createClient(
        workspaceId,
        { companyName: row.companyName, status: STATUS[kind], ...(kind === 'prospect' ? { sales: emptySales('lead') } : {}) },
        (made) => {
          pending = { id: made.id, before: null, at }
          return fillFromRows(made, row, plan.joins.get(row.line), { today, at, workKeys, created: true, monthly: input.monthly }).record
        },
      )
      pending = null
      out.added.push(saved)
      onProgress(out.added.length)
    }
    if (input.fillExisting)
      for (const f of plan.fills) {
        // 방금 넣은 것으로 센 업체(답을 못 받았던 곳)는 이미 다 들어가 있다
        if (f.id === settled) continue
        name = f.existing
        const at = new Date().toISOString()
        let was: ClientOpsRecord | null = null
        // 그 순간 저장된 판을 다시 읽어 빈 칸만 — 그사이 채워진 칸은 건드리지 않는다
        const after = await editClient(workspaceId, f.id, (now) => {
          const { record, filled } = fillFromRows(now, f.row, plan.joins.get(f.row.line), { today, at, workKeys, monthly: input.monthly })
          was = filled.length ? now : null
          pending = was ? { id: f.id, before: was, at } : null
          return filled.length ? record : null
        })
        pending = null
        if (was) out.filled.push({ before: was, after })
        onProgress(out.added.length + out.filled.length)
      }
    return out
  } catch (cause) {
    // 서버에는 들어갔는데 답만 못 받았을 수 있다 — 지금 읽히면 바로 넣은 것으로 센다(안 읽히면 다음에 누를 때 resume 으로)
    let rest = pending as PendingSave | null
    if (rest) {
      const now = await listClients(workspaceId).catch(() => null)
      if (now) {
        countPending(out, rest, now)
        rest = null
      }
    }
    throw new ImportStopped(out, name, rest, cause)
  }
}

/** 답을 못 받은 저장이 실제로는 들어가 있으면 — 우리가 보낸 바로 그것일 때만 넣은 것으로 센다(다른 탭이 넣은 같은 이름의 업체를 세지 않는다) */
function countPending(out: ImportResult, p: PendingSave, now: readonly ClientOpsRecord[]): void {
  const hit = now.find((r) => r.id === p.id)
  if (!hit) return
  if (!p.before) {
    if (!out.added.some((r) => r.id === p.id)) out.added.push(hit)
  } else if (hit.activity.some((a) => a.at === p.at) && !out.filled.some((f) => f.after.id === p.id)) out.filled.push({ before: p.before, after: hit })
}

/** 이어서 넣은 것까지 한 묶음으로(중간에 멈췄다 다시 누른 때) */
export const joinImports = (a: ImportResult, b: ImportResult): ImportResult => ({ added: [...a.added, ...b.added], filled: [...a.filled, ...b.filled], works: [...new Set([...a.works, ...b.works])] })

/**
 * 방금 옮긴 것만 되돌린다 — 새로 만든 곳 가운데 **그 뒤 아무도 고치지 않은 곳만** 지우고, 빈 칸을 채운 곳은 채운 칸만 다시 비운다.
 * 그사이 서류를 올렸거나 고친 업체, 업무 일기를 적은 업체는 남긴다(몇 곳을 남겼는지 돌려준다).
 */
export async function undoImport(workspaceId: string | null, last: ImportResult, pending: PendingSave | null = null): Promise<{ removed: number; restored: number; kept: number }> {
  const list = await listClients(workspaceId)
  const now = new Map(list.map((r) => [r.id, r]))
  const done: ImportResult = { ...last, added: [...last.added], filled: [...last.filled] }
  if (pending) countPending(done, pending, list)
  // 업무 일기는 업체 기록 밖에 있어 '고친 때' 로는 안 보인다 — 할 일 · 통화 기록이 있으면 지우지 않는다. 못 읽으면 지우지 않고 알린다
  const wrote = done.added.length ? new Set((await listJournal(workspaceId)).map((e) => e.clientId)) : new Set<string | null>()
  let removed = 0
  let restored = 0
  let kept = 0
  for (const a of done.added) {
    const cur = now.get(a.id)
    if (!cur) continue
    if (cur.updatedAt !== a.updatedAt || wrote.has(a.id)) {
      kept++
      continue
    }
    await deleteClient(cur)
    removed++
  }
  for (const f of done.filled) {
    if (!now.has(f.after.id)) continue
    // 거꾸로 합치기 — 채운 칸만 그 전 값으로 · 그 뒤 다른 데서 고친 칸은 그대로
    await editClient(workspaceId, f.after.id, (latest) => mergeClientEdits(f.after, { ...f.before, docRequests: f.before.docRequests ?? [], decided: f.before.decided ?? {} }, latest).merged)
    restored++
  }
  if (done.works.length) {
    // 이번에 만든 업무 항목 — 남은 업체가 하나도 안 쓰면 목록에서 내린다(지우지 않는다)
    const rest = await listClients(workspaceId)
    const idle = (await listCustomServices(workspaceId)).filter((c) => !c.archived && done.works.includes(c.key) && !rest.some((r) => (r.services[c.key]?.status ?? 'not_started') !== 'not_started'))
    for (const c of idle) await archiveCustomService(c)
    if (idle.length) await loadCustomServicesIntoCatalog(workspaceId)
  }
  return { removed, restored, kept }
}

/** 이 줄들이 무엇으로 들어가는지 — '계약 고객 20곳 · 잠재고객 8곳' */
export function kindLine(rows: readonly PasteRow[], picked: RowKind | null, label: Record<RowKind, string>): string {
  const n = (k: RowKind) => rows.filter((r) => kindOfRow(r, picked) === k).length
  return (['contract', 'prospect', 'closed'] as const).map((k) => [label[k], n(k)] as const).filter(([, c]) => c > 0).map(([l, c]) => `${l} ${c}곳`).join(' · ')
}
