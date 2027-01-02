/**
 * D-1137 지금 고객과 화면을 같이 보고 있나 — 그동안은 이 기기 알림을 띄우지 않는다.
 * 약속 · 할 일 알림에는 다른 고객 이름이 들어 있어, 고객 앞에서 뜨면 그대로 보인다. 닫으면 밀린 알림이 그때 뜬다.
 */
let count = 0
export const isShowing = (): boolean => count > 0
export function startShowing(): () => void {
  count += 1
  let on = true
  return () => {
    if (!on) return
    on = false
    count -= 1
  }
}
