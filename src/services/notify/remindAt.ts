/**
 * D-918 '30분 뒤에 · 이따 5시에 … 알려 줘' 처럼 알려 달라고 한 할 일 — 그 시각에 알린다(다른 할 일처럼 n분 전이 아니라).
 * 알림은 이 기기에서 뜨므로(D-906) 표시도 이 기기에만 둔다 — 할 일 id 만(글 · 이름 0) · 최근 300개.
 */
const KEY = 'axmvp.notify.remindAt'
/** 새로 넣었다는 신호 — 알림 시계가 할 일을 바로 다시 읽는다 */
export const REMIND_ADDED_EVENT = 'axmvp:remind-added'

export function readRemindIds(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    if (Array.isArray(v)) return new Set(v.filter((x): x is string => typeof x === 'string'))
  } catch {
    /* 못 읽으면 빈 것 — 그 할 일은 다른 할 일처럼 n분 전에 알린다 */
  }
  return new Set()
}

export function markRemind(ids: readonly string[]): void {
  if (!ids.length) return
  try {
    const all = [...readRemindIds(), ...ids].filter((x, i, a) => a.indexOf(x) === i).slice(-300)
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
