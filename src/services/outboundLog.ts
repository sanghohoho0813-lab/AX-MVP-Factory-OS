/**
 * D-747 보낸 안내 문구 기록 — 대표(2026-12-03) "9 를 목표로" · 점수표 §6 '보낸 문구는 아직 찾기에 없음'.
 * 오늘 [보낼 안내] 에서 [보냈어요] 를 누르면 그때 보낸 글(문구) 그대로 한 줄 — Ctrl K 에서 낱말 · 업체 이름으로 다시 찾는다.
 * (업체 활동 기록에는 예전처럼 '고객에게 안내 보냄 — 제목' 한 줄 · 이 기록은 글 전체를 사람마다 따로)
 *
 * 저장: 기존 모듈 기록(module_data · 'outbound' / 'sent') — 사람마다 · 달마다 한 줄(새 표 · 운영 SQL 0) · 그 달 200개까지.
 * 실제로 보내지는 않는다(외부 발송 0) — 대표가 카톡 · 문자에 붙여 보낸 것을 적어 두는 것뿐.
 * 순수 함수는 위쪽(단위 시험) · 저장은 아래쪽.
 */

import { localDateOf } from '../lib/appClock'

export const SENT_MODULE = 'outbound'
export const SENT_BUCKET = 'sent'
export const SENT_PER_MONTH = 200
export const SENT_TEXT_MAX = 1500

export interface SentEntry {
  /** 보낸 한 번(되돌리기 · 같은 것 한 번) */
  id: string
  at: string
  clientId: string
  companyName: string
  /** 한 줄(보낼 안내의 제목) */
  title: string
  /** 보낸 글 그대로 */
  text: string
  kind: string
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

export function sentOf(v: unknown): SentEntry | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const id = str(o.id, 120)
  const at = str(o.at, 40)
  const text = str(o.text, SENT_TEXT_MAX)
  if (!id || !at || !text.trim()) return null
  return { id, at, clientId: str(o.clientId, 120), companyName: str(o.companyName, 120), title: str(o.title, 200), text, kind: str(o.kind, 40) }
}

/** 새것을 맨 앞에 · 같은 번호는 한 번 · 달마다 200개까지 */
export function mergeSent(list: readonly SentEntry[], add: readonly SentEntry[], max = SENT_PER_MONTH): SentEntry[] {
  const byId = new Map<string, SentEntry>()
  for (const e of [...add, ...list]) if (!byId.has(e.id)) byId.set(e.id, e)
  return [...byId.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, max)
}

export function sentRowId(ws: string | null, owner: string, at: string): string {
  return `obs_${(ws ?? 'local').slice(0, 40)}_${owner.slice(0, 60)}_${at.slice(0, 7)}`
}

export function prevMonthAt(at: string): string {
  const y = Number(at.slice(0, 4))
  const m = Number(at.slice(5, 7))
  if (!y || !m) return at
  return `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}-01T00:00:00.000Z`
}

/** 활동 기록 한 줄(보낸 때)의 글 — 같은 업체 · 1분 안에 적힌 가장 가까운 것 */
export function sentNear(list: readonly SentEntry[], clientId: string, at: string): SentEntry | null {
  const gap = (e: SentEntry) => Math.abs(Date.parse(e.at) - Date.parse(at))
  return list.filter((e) => e.clientId === clientId && gap(e) < 60_000).sort((a, b) => gap(a) - gap(b))[0] ?? null
}

const norm = (s: string) => String(s ?? '').toLowerCase().replace(/\s+/g, '')
const wordsOf = (q: string) =>
  String(q ?? '')
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/(은|는|이|가|을|를|에|의|와|과|로|으로|에서|에게|도|만)$/u, ''))
    .filter((w) => w.length >= 2)

export interface SentHit {
  id: string
  label: string
  sublabel: string
  path: string
}

/** Ctrl K — 낱말이 다 들어간 보낸 글(업체 이름 · 제목 · 글) · 새것부터 · max 개 */
export function searchSent(query: string, list: readonly SentEntry[], max = 5): SentHit[] {
  const ws = wordsOf(query)
  if (!ws.length || norm(query).length < 2) return []
  const out: SentHit[] = []
  for (const e of list) {
    const hay = norm(`${e.companyName} ${e.title} ${e.text}`)
    if (!ws.every((w) => hay.includes(norm(w)))) continue
    const t = e.text.replace(/\s+/g, ' ').trim()
    const w = ws[0]
    const pos = t.toLowerCase().indexOf(w)
    const from = pos < 0 ? 0 : Math.max(0, pos - 12)
    const part = t.slice(from, from + 40)
    const snip = `${from > 0 ? '…' : ''}${part}${from + 40 < t.length ? '…' : ''}`
    out.push({
      id: e.id,
      label: `${e.companyName || '업체'} · ${e.title || '보낸 안내'}`,
      // D-748 보낸 날은 이 기기 날짜로(한국 오전 9시 전에 보낸 것이 전날로 보이지 않게)
      sublabel: `${localDateOf(e.at).slice(5, 10).replace('-', '/')} 보냄 · ${snip}`,
      path: e.clientId ? `/ops/clients/${encodeURIComponent(e.clientId)}` : '/',
    })
    if (out.length >= max) break
  }
  return out
}

/* ------------------------------------------------------------------ */
/* 저장                                                                  */
/* ------------------------------------------------------------------ */

function parseRow(data: Record<string, unknown> | null | undefined): SentEntry[] {
  const items = data && Array.isArray(data.items) ? data.items : []
  return items.map(sentOf).filter((x): x is SentEntry => !!x)
}

/** strict — D-1022 쓰기 전에 읽을 때. 못 읽었으면 던진다(빈 달로 보고 저장하면 그 달 기록이 새 한 줄만 남는다) */
async function readMonth(ws: string | null, owner: string, at: string, strict = false): Promise<SentEntry[]> {
  const id = sentRowId(ws, owner, at)
  const [{ getDataModeConfig }, md] = await Promise.all([import('../data/dataMode'), import('./moduleData')])
  if (ws && getDataModeConfig().mode === 'supabase') {
    try {
      const row = await md.readModuleRow(ws, id)
      const data = row?.data as Record<string, unknown> | undefined
      if (data && typeof data.owner === 'string' && data.owner !== owner) return []
      return parseRow(data)
    } catch (cause) {
      if (strict) throw cause
      // 아래 이 브라우저 기록으로
    }
  }
  const rows = await md.listRows(ws, SENT_MODULE, SENT_BUCKET).catch((cause: unknown) => {
    if (strict) throw cause
    return []
  })
  return parseRow(rows.find((r) => r.id === id)?.data)
}

/** 이 창의 저장은 한 줄로 — [보냈어요] 를 연달아 눌러도 앞 저장이 읽은 줄을 뒤 저장이 덮지 않게 */
let chain: Promise<unknown> = Promise.resolve()
function queued<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn)
  chain = run.catch(() => undefined)
  return run
}

/** 한 줄 더 — 그 달 줄을 다시 읽어 합친 뒤 저장(다른 기기 · 탭이 넣은 것을 지우지 않게) */
export function recordSent(ws: string | null, owner: string, entry: SentEntry): Promise<void> {
  return queued(() => recordSentNow(ws, owner, entry))
}
async function recordSentNow(ws: string | null, owner: string, entry: SentEntry): Promise<void> {
  const cur = await readMonth(ws, owner, entry.at, true)
  const items = mergeSent(cur, [entry])
  const { saveRow } = await import('./moduleData')
  await saveRow(ws, SENT_MODULE, SENT_BUCKET, { id: sentRowId(ws, owner, entry.at), data: { v: 1, owner, month: entry.at.slice(0, 7), items } })
}

/** [되돌리기] — 그 한 줄만 뺀다 */
export function removeSent(ws: string | null, owner: string, id: string, at: string): Promise<void> {
  return queued(() => removeSentNow(ws, owner, id, at))
}
async function removeSentNow(ws: string | null, owner: string, id: string, at: string): Promise<void> {
  const cur = await readMonth(ws, owner, at, true)
  if (!cur.some((e) => e.id === id)) return
  const { saveRow } = await import('./moduleData')
  await saveRow(ws, SENT_MODULE, SENT_BUCKET, { id: sentRowId(ws, owner, at), data: { v: 1, owner, month: at.slice(0, 7), items: cur.filter((e) => e.id !== id) } })
}

/** 이번 달 + 지난달(새것부터) */
export async function loadSent(ws: string | null, owner: string, now = new Date().toISOString()): Promise<SentEntry[]> {
  const [a, b] = await Promise.all([readMonth(ws, owner, now), readMonth(ws, owner, prevMonthAt(now))])
  return mergeSent(a, b, SENT_PER_MONTH * 2)
}
