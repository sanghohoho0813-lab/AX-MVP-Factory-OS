/** D-1134 만난 뒤 글 창을 이어서 몇 번 미뤘나 — 세 번이면 저절로 띄우지 않는다(이 기기 · 보내면 처음부터) */
const KEY = 'axmvp.metLetter.later'
const read = (): number => {
  try {
    return Number(localStorage.getItem(KEY)) || 0
  } catch {
    return 0
  }
}
const write = (n: number): void => {
  try {
    if (n) localStorage.setItem(KEY, String(n))
    else localStorage.removeItem(KEY)
  } catch {
    /* 저장 공간이 없으면 다음에도 띄운다 */
  }
}
export const metLaterQuiet = (): boolean => read() >= 3
export const metLaterAgain = (): void => write(read() + 1)
export const metLaterReset = (): void => write(0)
