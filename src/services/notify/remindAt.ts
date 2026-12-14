/**
 * D-918 '30분 뒤에 · 이따 5시에 … 알려 줘' 처럼 알려 달라고 한 할 일 — 그 시각에 알린다(다른 할 일처럼 n분 전이 아니라).
 * 알림은 이 기기에서 뜨므로(D-906) 표시도 이 기기에만 둔다 — 할 일 id 만(글 · 이름 0) · 최근 300개.
 */
const KEY = 'axmvp.notify.remindAt'
/** 새로 넣었다는 신호 — 알림 시계가 할 일을 바로 다시 읽는다 */
export const REMIND_ADDED_EVENT = 'axmvp:remind-added'

/** 표시 줄 — 'id' 또는 'id|앞서 알릴 분'(D-930 '30분 전에 알려 줘') */
function readRaw(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string')
  } catch {
    /* 못 읽으면 빈 것 — 그 할 일은 다른 할 일처럼 n분 전에 알린다 */
  }
  return []
}
const idOf = (raw: string): string => raw.split('|')[0]

export function readRemindIds(): Set<string> {
  return new Set(readRaw().map(idOf))
}

/** D-930 앞서 알릴 분(없으면 0 — 그 시각) */
export function readRemindLeads(): Map<string, number> {
  const out = new Map<string, number>()
  for (const raw of readRaw()) {
    const [id, lead] = raw.split('|')
    const n = Number(lead)
    if (lead && Number.isFinite(n) && n > 0 && n <= 2880) out.set(id, Math.round(n))
  }
  return out
}

export function markRemind(ids: readonly (string | { id: string; lead?: number })[]): void {
  if (!ids.length) return
  try {
    const fresh = ids.map((x) => (typeof x === 'string' ? x : x.lead && x.lead > 0 ? `${x.id}|${Math.round(x.lead)}` : x.id))
    const keep = readRaw().filter((r) => !fresh.some((f) => idOf(f) === idOf(r)))
    const all = [...keep, ...fresh].slice(-300)
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    /* 못 적어도 할 일은 들어가 있다 */
  }
  try {
    window.dispatchEvent(new Event(REMIND_ADDED_EVENT))
  } catch {
    /* 넘어간다 */
  }
}

/** D-931 알림 빼기(되돌리기) */
export function unmarkRemind(id: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(readRaw().filter((r) => idOf(r) !== id)))
  } catch {
    /* 넘어간다 */
  }
}
