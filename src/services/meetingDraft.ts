/**
 * 적던 미팅 메모 — 차수 · 고객을 바꾸거나 새로고침해도 이 탭에 남는다(D-120). 저장되면 지운다.
 * sessionStorage 라 이 브라우저 탭 안에서만 산다(다른 사람 · 다른 기기로 가지 않는다).
 * 미팅 준비 화면의 기록 칸이 쓰고, 약속 결과 창(D-1007)의 [자세히 적기] 가 적던 말을 이 칸으로 넘긴다.
 */
const draftKey = (id: string, round: number) => `axmvp.meetingDraft.${id}.${round}`
export function readDraft(id: string, round: number): string {
  try {
    return sessionStorage.getItem(draftKey(id, round)) ?? ''
  } catch {
    return ''
  }
}
export function writeDraft(id: string, round: number, text: string) {
  try {
    if (text.trim() === '') sessionStorage.removeItem(draftKey(id, round))
    else sessionStorage.setItem(draftKey(id, round), text)
  } catch {
    /* 저장 공간이 없어도 화면은 돈다 */
  }
}
