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
export function takeCards(): File[] {
  const f = held
  held = []
  return f
}
