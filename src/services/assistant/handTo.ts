/**
 * D-1072 다른 화면에서 AI 비서에게 일 맡기기 — 업체 · 글을 들고 가서 바로 시작한다(사업계획서 초안 · 제안서 문장 다듬기).
 * 이 탭 메모리에만 둔다(저장 0 · 주소에 글을 싣지 않는다). AI 비서 화면이 자리 잡은 뒤 한 번 꺼내 쓰고 비운다.
 */
export interface AssistantHand {
  ask: string
  /** 묶을 업체('' = 없음) */
  clientId: string
  /** 같이 볼 글(이름표 · 글) */
  file?: { name: string; text: string }
}

export const HAND_PARAM = 'hand'
/** 넘기고 다른 곳에 들렀다 한참 뒤 돌아와서 저절로 시작되지 않게 */
const HAND_MS = 60_000

let held: { hand: AssistantHand; at: number } | null = null

export function handToAssistant(hand: AssistantHand): string {
  held = { hand, at: Date.now() }
  return `/assistant?${HAND_PARAM}=1`
}

export const heldHand = (): AssistantHand | null => (held && Date.now() - held.at < HAND_MS ? held.hand : null)

export const dropHand = (): void => {
  held = null
}

export const BIZPLAN_ASK = [
  '이 업체의 정책자금 신청에 쓸 사업계획서 초안을 문서 하나로 써 줘.',
  '차례는 회사 소개 → 자금이 필요한 까닭 → 쓸 곳과 금액 → 제품 · 시장 → 매출 계획 → 상환 계획 → 기대 효과로.',
  '자료에 있는 것만 쓰고, 모르는 숫자 · 사실은 지어내지 말고 [직접 적기: 무엇] 으로 비워 둬. 승인이나 금액을 보장하는 말은 쓰지 마.',
  // D-1096 신청서는 대표님이 직접 쓰고 직접 내는 글이다 — 그대로 내지 않게
  "문서 맨 위에 '대표님이 직접 고쳐 쓰실 참고용 — 이대로 내지 않습니다' 한 줄을 적고, 문서 뒤에 대표님께 여쭤볼 것만 짧게 모아 줘.",
].join('\n')

export const polishAsk = (docName: string): string =>
  [
    `붙인 글은 고객사 대표님께 드릴 ${docName}야. 문장만 읽기 쉽고 자연스럽게 다듬어 줘.`,
    '항목 · 차례 · 숫자 · 금액 · 날짜는 하나도 바꾸지 말고, 없는 사실이나 효과를 더하지 마. 보장 · 확정한다는 말도 쓰지 마.',
    "'(이름)' 처럼 가려진 자리는 그대로 둬 — 내가 채울게. 다듬은 글 전체를 문서 하나로 써 줘.",
  ].join('\n')
