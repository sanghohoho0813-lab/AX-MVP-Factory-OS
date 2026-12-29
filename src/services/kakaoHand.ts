/** D-1031 붙여 넣은 카톡 대화를 창이 있는 화면(오늘 · 업체)까지 들고 간다 — 이 탭 메모리만(주소 · 저장소에 싣지 않는다) */
let held: string | null = null
export const handKakao = (text: string): void => {
  held = text
}
export function takeKakao(): string {
  const t = held ?? ''
  held = null
  return t
}
