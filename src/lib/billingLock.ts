/**
 * D-749 지금 이 계정이 '읽기만'(구독 기간 끝 · 대표가 읽기만을 켬)인가 — 저장 실패 글을 사람 말로 바꿀 때 본다.
 * 값은 서버(billing_state.locked)가 정한 것을 화면 띠(BillingLockLine)가 한 번 적어 둔다. 화면 정리일 뿐 — 막는 것은 DB(RLS)다.
 */
let locked = false
export const BILLING_LOCKED_TEXT = '이용 기간이 끝나 지금은 읽기만 돼요 — 설정 › 요금제 · 결제에서 결제하면 바로 다시 저장돼요.'
export function setBillingLocked(next: boolean) {
  locked = next
}
export function isBillingLocked(): boolean {
  return locked
}
