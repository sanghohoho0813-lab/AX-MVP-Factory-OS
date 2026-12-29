/**
 * D-593 새로 생긴 것 — 쓰는 사람이 '뭐가 바뀌었지?' 를 화면 안에서 바로 보고 한 번 눌러 써 볼 수 있게.
 *
 * 사용법 안내 화면의 접힌 한 줄('새로 생긴 것 — 최근 n가지')에 나온다. 최근 것이 위.
 *  - 쉬운 말로 한 줄(무엇이 생겼나) + 한 줄(이렇게 써 보세요) + 갈 화면(있을 때만).
 *  - 고객 계정에도 보이는 글이다 — 모듈 · 판정 · 예상 금액을 쓰지 않는다. 고객에게 닫힌 화면으로 보내지 않는다(시험 K31).
 *  - 열 개까지만 둔다(오래된 것은 아래에서 뺀다 — 기능을 지우는 것이 아니라 이 목록에서만).
 * 규칙 글이다 — AI 가 쓰지 않는다.
 */
export interface WhatsNewItem {
  id: string
  /** 생긴 날(YYYY-MM-DD) */
  date: string
  title: string
  /** 이렇게 써 보세요 */
  how: string
  /** 한 번 눌러 가 볼 화면 — 없으면 단추 없이 글만 */
  path?: string
  cta?: string
  /** 마케팅 · 브랜딩 화면이 열린 계정에만 */
  marketing?: boolean
  /** 외부 구독 고객 계정에만(D-1012 — 대표 · 팀장 화면에는 없는 단추) */
  basicOnly?: boolean
}

export const WHATS_NEW_MAX = 10

export const WHATS_NEW: ReadonlyArray<WhatsNewItem> = [
  {
    id: 'tax-invoice',
    date: '2026-12-30',
    title: '세금계산서를 언제까지 발행할지 챙겨 줘요',
    how: '돈을 받으면 다음 달 10일까지 발행할 것이 매출 · 비용에 모여요. 상대 회사 정보와 금액을 복사해 홈택스에 옮기고 [발행했어요] 를 누르세요.',
    path: '/money?invoice=1',
    cta: '세금계산서 챙기기',
  },
  {
    id: 'contract-start',
    date: '2026-12-30',
    title: '계약하면 고객에게 보낼 첫 안내 글이 만들어져요',
    how: '계약을 저장하면 알림에 [첫 안내 보기] 가 떠요 — 맡겨 주신 일 · 비용과 내는 때 · 보내 주실 서류가 한 통이에요. 내 정보에 받을 계좌를 적어 두면 계좌도 같이 들어가요.',
    path: '/me?open=company',
    cta: '받을 계좌 적기',
  },
  {
    id: 'missed-call',
    date: '2026-12-30',
    title: '전화를 안 받으셨을 때도 적을 수 있어요',
    how: '지난 약속 줄 [결과 남기기] › [안 받으셨어요] — 몇 번째인지 남고, 다시 걸 날과 남길 문자를 바로 골라요. 오늘 화면 대화창에 "한솔테크 전화했는데 안 받으셔" 라고 말해도 돼요.',
    path: '/',
    cta: '오늘 화면 열기',
  },
  {
    id: 'again',
    date: '2026-12-30',
    title: '상담 · 제안 뒤 조용해진 곳에 다시 보낼 글을 만들어 줘요',
    how: "오늘 화면 › [보낼 안내] 에 하루 세 곳까지 떠요 — 드린 제안 · 말씀하신 것으로 글이 적혀 있으니 복사해 보내고 [보냈어요] 를 누르세요. 다음 약속을 잡아 둔 곳 · 얼마 전 통화한 곳은 빠져요.",
    path: '/?notices=1',
    cta: '보낼 안내 열기',
  },
  {
    id: 'my-topics',
    date: '2026-12-30',
    title: '글 주제가 내 분야 · 내 고객의 관심 주제부터 나와요',
    how: '마케팅 › 스레드 · 릴스에서 주제를 고를 때, 고객 여러 곳이 관심 있는 주제가 맨 앞에 보여요. 주제 이름과 곳 수만 쓰고 고객 이름은 쓰지 않아요.',
    path: '/marketing/threads',
    cta: '글 쓰러 가기',
    marketing: true,
  },
  {
    id: 'refer',
    date: '2026-12-30',
    title: '맡은 일을 잘 마친 고객에게 소개를 부탁하는 글을 만들어 줘요',
    how: '업체 화면 › 더보기 › [소개 부탁] — 부탁 글과 그대로 전달할 글을 따로 복사해 보내세요. 그 주소로 신청이 들어오면 누구 소개인지 저절로 적혀요.',
    path: '/ops/clients',
    cta: '고객 관리 열기',
  },
  {
    id: 'month-news',
    date: '2026-12-30',
    title: '매달 받는 고객에게 이번 달에 한 일을 한 통으로 보내요',
    how: '업체 화면 › 더보기 › [이번 달 한 일 알리기] — 끝낸 업무 · 통화 · 만난 날 · 정리한 서류가 이미 적혀 있어요. 보낼 줄만 남기고 복사하세요.',
    path: '/ops/clients',
    cta: '고객 관리 열기',
  },
  {
    id: 'bank-statement',
    date: '2026-12-30',
    title: '통장 내역을 넣으면 어느 업체 돈인지 짚어 줘요',
    how: "은행에서 거래내역을 엑셀로 내려받아 매출 · 비용 › [적기] › [통장 내역으로 한 번에] 에 넣어 보세요 — 받을 돈과 맞는 줄은 켜진 채로 나와서 한 번에 입금으로 적고, 나간 돈은 비용으로 적어요. 같은 내역을 또 넣어도 두 번 적히지 않아요.",
    path: '/money?bank=1',
    cta: '통장 내역 넣기',
  },
  {
    id: 'monthly-fee',
    date: '2026-12-30',
    title: '자문료 · 기장료처럼 매달 받는 돈을 한 번만 적으면 돼요',
    how: "업체 › 수금 › [항목 넣기] › [매달 받는 돈] 에서 금액과 '매달 며칠' 만 고르면 달마다 받을 돈으로 들어가요 — 계약 완료 창 · 제안서에서도 [매달] 로 적을 수 있어요. 받을 날이 되면 매출 · 비용의 [한 번에 확인] 에서 통장과 견주며 들어온 줄만 고르면 여러 업체가 한 번에 적혀요",
    path: '/money?receive=1',
    cta: '받을 돈 한 번에 확인',
  },
  {
    id: 'offer-sheet',
    date: '2026-12-28',
    title: '상담에서 들은 말로 제안서 한 장을 만들어요',
    how: "영업 관리 › 미팅 준비에서 업체를 고르고 [제안서 만들기] 를 누르세요 — 말씀하신 것 · 해 드릴 일 · 비용만 고르면 인쇄하거나 카톡 글로 복사할 수 있어요. 3일 뒤 반응을 확인할 일이 생기고, 계약할 때 항목 · 금액을 다시 적지 않아도 돼요",
    path: '/sales/meeting',
    cta: '미팅 준비 열기',
    basicOnly: true,
  },
]

/** 이 계정에 보일 것만 — 마케팅 화면이 닫힌 계정에는 마케팅 줄을 빼고, 열 개까지 */
export function whatsNewFor(opts: { marketingOpen: boolean; /** 외부 구독 고객 계정인가 — false 면 그 계정에만 있는 줄을 뺀다 */ basic?: boolean }): WhatsNewItem[] {
  return WHATS_NEW.filter((x) => (opts.marketingOpen || !x.marketing) && !(x.basicOnly && opts.basic === false)).slice(0, WHATS_NEW_MAX)
}

/** '2026-11-11' → '11월 11일' */
export function whatsNewDateLabel(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  return m ? `${Number(m[2])}월 ${Number(m[3])}일` : date
}
