/**
 * D-1137 지금 고객과 화면을 같이 보고 있나 — 그동안은 이 기기 알림을 띄우지 않는다.
 * 약속 · 할 일 알림에는 다른 고객 이름이 들어 있어, 고객 앞에서 뜨면 그대로 보인다. 닫으면 밀린 알림이 그때 뜬다.
 * 다른 탭이 띄우는 알림도 같은 화면에 뜨므로 이 기기에 적어 둔다 — 탭이 그냥 꺼졌으면 1분 반 뒤에 저절로 풀린다.
 */
const KEY = 'axmvp.showing'
const BEAT_MS = 15_000
const LIVE_MS = 90_000
let count = 0
let beat: ReturnType<typeof setInterval> | undefined
const listeners = new Set<() => void>()

const mark = (): void => {
  try {
    if (count > 0) localStorage.setItem(KEY, String(Date.now()))
    else localStorage.removeItem(KEY)
  } catch {
    /* 저장 공간이 없으면 이 탭에서만 */
  }
}
/** 이 탭에서 보여 드리는 중인가 */
export const showingHere = (): boolean => count > 0
/** 이 기기 어느 탭에서든 */
export const isShowing = (): boolean => {
  if (count > 0) return true
  try {
    const at = Number(localStorage.getItem(KEY))
    const gone = Date.now() - at
    return at > 0 && gone >= 0 && gone < LIVE_MS
  } catch {
    return false
  }
}
export const watchShowing = (f: () => void): (() => void) => {
  listeners.add(f)
  return () => void listeners.delete(f)
}
export function startShowing(): () => void {
  count += 1
  mark()
  if (count === 1) beat = setInterval(mark, BEAT_MS)
  listeners.forEach((f) => f())
  let on = true
  return () => {
    if (!on) return
    on = false
    count -= 1
    if (count === 0) clearInterval(beat)
    mark()
    listeners.forEach((f) => f())
  }
}
