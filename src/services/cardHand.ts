/** D-1071 영수증 창 — 매출 · 비용 화면(사진은 이 탭 메모리만) */
export const RECEIPT_PATH = '/money?receipt=1'
let receipts: File[] = []
export const handReceipts = (files: readonly File[]): void => {
  receipts = [...files]
}
export function takeReceipts(): File[] {
  const f = receipts
  receipts = []
  return f
}

/** D-1037 대화창에 붙인 명함 사진을 등록 창이 있는 화면(영업 관리)까지 들고 간다 — 이 탭 메모리만(주소 · 저장소에 싣지 않는다) */
export const CARD_PATH = '/sales/board?card=1'
let held: File[] = []
export const handCards = (files: readonly File[]): void => {
  held = [...files]
}
/** 창이 열리며 읽는 사진 — 화면은 그리다 만 것을 버리고 다시 그릴 수 있어, 그리는 동안에는 비우지 않는다(비우면 빈 창이 열린다) */
export const heldCards = (): File[] => held
/** 창이 자리 잡은 뒤에 비운다 — 다음에 열 때 지난 사진이 나오지 않게 */
export const dropHeldCards = (): void => {
  held = []
}
