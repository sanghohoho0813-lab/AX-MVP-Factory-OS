/** D-638 오늘 대화창 크게 / 한 줄 — 이 기기에 기억(처음은 크게) */
const BIG_KEY = 'axmvp.ui.home_ask_big'
export function readHomeAskBig(): boolean {
  try {
    return localStorage.getItem(BIG_KEY) !== '0'
  } catch {
    return true
  }
}
export function saveHomeAskBig(on: boolean) {
  try {
    localStorage.setItem(BIG_KEY, on ? '1' : '0')
  } catch {
    /* 이번 화면에서만 */
  }
}
