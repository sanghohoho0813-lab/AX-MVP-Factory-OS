/**
 * D-743 오른쪽 AI 도우미 대화를 모든 기기에 — 대표(2026-12-03) "다 10점으로 · 9 를 목표로".
 * 점수표 §6 '남은 것 3': 오른쪽 판 대화 기록이 그 브라우저 · 화면마다 6개뿐이라 PC 에서 물은 것을 휴대폰에서 이어 못 물었다.
 *
 * 저장: 기존 모듈 기록(module_data · module 'assistant' · 갈래 'panel') — 사람마다 · 달마다 한 줄(새 표 · 운영 SQL 0).
 *   그 브라우저 기록(axmvp.ai.history.v1)과 같은 모양 그대로 — 별칭(영업자 A → 실제 이름)도 같이 실어
 *   다른 기기에서도 '앞선 대화' 는 별칭으로 AI 에 가고(실제 이름은 안 감) 화면에는 되돌린 이름이 보인다.
 *   같은 작업공간 구성원이 서버에서 읽을 수 있는 범위는 다른 모듈 기록과 같다(RLS 는 작업공간 단위 · 화면에는 본인 것만).
 * 대표가 팀장 화면으로 볼 때는 올리지도 받지도 않는다(D-257 '저장 0').
 * 순수 함수는 위쪽(단위 시험) · 저장은 아래쪽.
 */
import { allHistory, importHistory, type HistoryEntry } from './store'

export const PANEL_MODULE = 'assistant'
export const PANEL_BUCKET = 'panel'
/** 서버 한 줄(한 달)에 화면마다 몇 개 · 모두 몇 개 */
export const PANEL_PER_SCOPE = 12
export const PANEL_PER_MONTH = 150
/** 답 원문은 이만큼만(읽은 답 structured 가 따로 있다) */
export const PANEL_RAW_MAX = 8000
/** 한 줄 크기 상한(글자) — 한 번 저장에 보내는 양을 1MB 안으로(AI 비서 대화 줄과 같은 생각) */
export const PANEL_ROW_CHARS = 300_000

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const strMap = (v: unknown, keys = 400, len = 300): Record<string, string> | undefined => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const out: Record<string, string> = {}
  for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, keys)) if (typeof x === 'string') out[k.slice(0, 80)] = x.slice(0, len)
  return Object.keys(out).length ? out : undefined
}

/** 사람마다 · 달마다 한 줄(작업공간도 넣는다 — 같은 사람이 다른 작업공간에서 물은 것과 겹치지 않게) */
export function panelRowId(ws: string | null, owner: string, at: string): string {
  return `aip_${(ws ?? 'local').slice(0, 40)}_${owner.slice(0, 60)}_${at.slice(0, 7)}`
}

/** 올리기 전에 줄이기 — 답 원문 길이 · 쓰지 않는 칸 */
export function slimEntry(e: HistoryEntry): HistoryEntry {
  const run = { ...e.run, raw: String(e.run.raw ?? '').slice(0, PANEL_RAW_MAX) }
  return {
    scope: e.scope,
    assistId: e.assistId,
    label: e.label,
    ask: e.ask,
    hash: e.hash,
    run,
    ...(e.links ? { links: e.links } : {}),
    ...(e.ids ? { ids: e.ids } : {}),
    ...(e.follow ? { follow: e.follow } : {}),
    ...(e.aliases ? { aliases: e.aliases } : {}),
    ...(e.done?.length ? { done: e.done } : {}),
    ...(e.mem ? { mem: e.mem } : {}),
    ...(e.files?.length ? { files: e.files } : {}),
  }
}

/** 서버에서 읽은 한 줄 → 지난 답(모양이 틀린 것은 버린다) */
export function entryOf(v: unknown): HistoryEntry | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const run = o.run as HistoryEntry['run'] | undefined
  const scope = str(o.scope, 120)
  const assistId = str(o.assistId, 80)
  if (!scope || !assistId || !run || typeof run !== 'object' || typeof run.requestId !== 'string' || !run.requestId || typeof run.createdAt !== 'string' || !run.createdAt) return null
  const done = Array.isArray(o.done) ? o.done.filter((x): x is string => typeof x === 'string').slice(-100) : []
  const files = Array.isArray(o.files) ? o.files.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 120)).slice(0, 3) : []
  const links = strMap(o.links)
  const ids = strMap(o.ids)
  const aliases = strMap(o.aliases, 200, 120)
  return {
    scope,
    assistId,
    label: str(o.label, 120),
    ask: str(o.ask, 2000),
    hash: str(o.hash, 40),
    run: { ...run, raw: typeof run.raw === 'string' ? run.raw : '' },
    ...(links ? { links } : {}),
    ...(ids ? { ids } : {}),
    ...(o.follow && typeof o.follow === 'object' ? { follow: o.follow as HistoryEntry['follow'] } : {}),
    ...(aliases ? { aliases } : {}),
    ...(done.length ? { done } : {}),
    ...(typeof o.mem === 'number' && o.mem > 0 ? { mem: Math.floor(o.mem) } : {}),
    ...(files.length ? { files } : {}),
  }
}

/**
 * 두 목록 합치기 — 같은 답(요청 번호)은 한 번 · [할 일로 넣기] 표시(done)는 둘을 합친다 · 새것부터.
 * perScope · max 는 남길 개수(화면마다 · 모두).
 */
export function mergeHistory(a: readonly HistoryEntry[], b: readonly HistoryEntry[], perScope = PANEL_PER_SCOPE, max = PANEL_PER_MONTH): HistoryEntry[] {
  const byId = new Map<string, HistoryEntry>()
  for (const e of [...a, ...b]) {
    const id = e.run.requestId
    const cur = byId.get(id)
    if (!cur) {
      byId.set(id, e)
      continue
    }
    const done = [...new Set([...(cur.done ?? []), ...(e.done ?? [])])].slice(-100)
    byId.set(id, done.length ? { ...cur, done } : cur)
  }
  const sorted = [...byId.values()].sort((x, y) => y.run.createdAt.localeCompare(x.run.createdAt))
  const seen = new Map<string, number>()
  const out: HistoryEntry[] = []
  for (const e of sorted) {
    const n = seen.get(e.scope) ?? 0
    if (n >= perScope) continue
    seen.set(e.scope, n + 1)
    out.push(e)
    if (out.length >= max) break
  }
  return out
}

/** 한 줄 크기 안으로 — 오래된 답부터 뺀다(새 답은 남긴다) */
export function fitPanelRow(items: readonly HistoryEntry[], maxChars = PANEL_ROW_CHARS): HistoryEntry[] {
  let list = [...items]
  while (list.length > 1 && JSON.stringify(list).length > maxChars) list = list.slice(0, -1)
  return list
}

export function prevMonthOf(at: string): string {
  const y = Number(at.slice(0, 4))
  const m = Number(at.slice(5, 7))
  if (!y || !m) return at
  return `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}-01T00:00:00.000Z`
}

function parseRow(data: Record<string, unknown> | null | undefined): HistoryEntry[] {
  const items = data && Array.isArray(data.items) ? data.items : []
  return items.map(entryOf).filter((x): x is HistoryEntry => !!x)
}

/* ------------------------------------------------------------------ */
/* 저장 — 클라우드 모드에서만(로컬 모드는 그 브라우저 기록이 전부)          */
/* ------------------------------------------------------------------ */

async function cloudOn(ws: string | null): Promise<boolean> {
  if (!ws) return false
  const { getDataModeConfig } = await import('../../data/dataMode')
  return getDataModeConfig().mode === 'supabase'
}

async function readMonth(ws: string, owner: string, at: string): Promise<HistoryEntry[]> {
  const { readModuleRow } = await import('../moduleData')
  const row = await readModuleRow(ws, panelRowId(ws, owner, at))
  const data = row?.data as Record<string, unknown> | undefined
  // 다른 사람 줄이면(같은 번호가 생길 일은 없지만) 읽지 않는다
  if (data && typeof data.owner === 'string' && data.owner !== owner) return []
  return parseRow(data)
}

/** 이 창의 저장은 한 줄로 — 연달아 물어도(가운데 · 오른쪽이 함께 끝나도) 앞 저장이 읽은 줄을 뒤 저장이 덮지 않게 */
let chain: Promise<unknown> = Promise.resolve()
function queued<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn)
  chain = run.catch(() => undefined)
  return run
}

/** 한 답 올리기 — 그 달 줄을 다시 읽어 합친 뒤 저장(다른 기기 · 다른 탭이 그새 넣은 것을 지우지 않게) */
export function uploadPanelEntry(ws: string | null, owner: string, entry: HistoryEntry): Promise<boolean> {
  return queued(() => uploadPanelEntryNow(ws, owner, entry))
}
async function uploadPanelEntryNow(ws: string | null, owner: string, entry: HistoryEntry): Promise<boolean> {
  if (!owner || !(await cloudOn(ws))) return false
  const at = entry.run.createdAt
  const cur = await readMonth(ws as string, owner, at)
  const items = fitPanelRow(mergeHistory([slimEntry(entry)], cur))
  const { saveRow } = await import('../moduleData')
  await saveRow(ws, PANEL_MODULE, PANEL_BUCKET, { id: panelRowId(ws, owner, at), data: { v: 1, owner, month: at.slice(0, 7), items } })
  return true
}

/** 이번 달 + 지난달(새것부터) — 못 읽으면 빈 목록(그 브라우저 기록은 그대로) */
export async function pullPanelHistory(ws: string | null, owner: string, now = new Date().toISOString()): Promise<HistoryEntry[] | null> {
  if (!owner || !(await cloudOn(ws))) return null
  const [a, b] = await Promise.all([readMonth(ws as string, owner, now), readMonth(ws as string, owner, prevMonthOf(now))])
  return mergeHistory(a, b, PANEL_PER_SCOPE, PANEL_PER_MONTH * 2)
}

/**
 * 판을 열 때 — 서버(이번 달 · 지난달)와 이 브라우저를 맞춘다.
 *   1. 서버에만 있는 답(다른 기기) → 이 브라우저 기록에(화면마다 6개)
 *   2. 이 브라우저에만 있는 답(끊겼을 때 · 이 기능 전에 물은 것 · 지난달까지) → 서버에(달마다 한 번 저장)
 * 30초 안에 다시 부르면 건너뛴다(force 면 바로). 바뀐 것이 있으면 true.
 */
const lastSync = new Map<string, number>()
export async function syncPanel(ws: string | null, owner: string, opts: { force?: boolean; now?: string } = {}): Promise<boolean> {
  const key = `${ws ?? ''}|${owner}`
  if (!opts.force && Date.now() - (lastSync.get(key) ?? 0) < 30_000) return false
  lastSync.set(key, Date.now())
  return queued(() => syncPanelNow(ws, owner, opts))
}
async function syncPanelNow(ws: string | null, owner: string, opts: { now?: string }): Promise<boolean> {
  const now = opts.now ?? new Date().toISOString()
  const remote = await pullPanelHistory(ws, owner, now)
  if (!remote) return false
  const have = new Map(remote.map((e) => [e.run.requestId, e]))
  const from = prevMonthOf(now).slice(0, 7)
  const missing = allHistory().filter((e) => {
    if (e.run.createdAt.slice(0, 7) < from) return false
    const r = have.get(e.run.requestId)
    return !r || (e.done ?? []).some((d) => !(r.done ?? []).includes(d))
  })
  if (missing.length) {
    const { saveRow } = await import('../moduleData')
    const months = [...new Set(missing.map((e) => e.run.createdAt.slice(0, 7)))]
    for (const m of months) {
      const at = `${m}-01T00:00:00.000Z`
      const cur = await readMonth(ws as string, owner, at)
      const items = fitPanelRow(mergeHistory(missing.filter((e) => e.run.createdAt.startsWith(m)).map(slimEntry), cur))
      await saveRow(ws, PANEL_MODULE, PANEL_BUCKET, { id: panelRowId(ws, owner, at), data: { v: 1, owner, month: m, items } })
    }
  }
  return importHistory(remote)
}
