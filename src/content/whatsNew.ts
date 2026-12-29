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
    id: 'biz-card',
    date: '2026-12-30',
    title: '받은 명함을 찍으면 잠재고객으로 등록돼요',
    how: '영업 관리 › [새 잠재고객] › [명함이 있으면 찍어서 등록] 에서 명함을 찍거나 사진을 고르세요. 여러 장도 한 번에 돼요. 읽은 글자를 사진과 맞춰 보고 등록하면 첫 인사 문구까지 이어져요.',
    path: '/sales/board?card=1',
    cta: '명함으로 등록하기',
  },
  {
    id: 'kakao-talk',
    date: '2026-12-30',
    title: '고객과 나눈 카톡을 붙여 넣으면 약속 · 서류 · 할 일로 정리돼요',
    how: 'PC 카톡에서 대화를 끌어 복사해 오늘 화면 대화창에 그대로 붙여 넣으세요. 휴대폰은 카톡 [대화 내용 내보내기] 로 만든 파일을 고르면 돼요. 읽은 것을 보고 필요 없는 것은 끄고 [기록에 남기기] 를 누르세요.',
    path: '/?kakao=1',
    cta: '카톡 대화 붙여넣기',
  },
  {
    id: 'apply-follow',
    date: '2026-12-30',
    title: '신청한 뒤에도 결과와 입금을 챙겨 드려요',
    how: '고객 화면 [더보기] › [자금 · 지원사업 보기] 에 신청한 곳과 마감일을 적어 두세요. 마감이 지나면 냈는지, 때가 되면 결과가 나왔는지, 승인된 뒤에는 돈이 들어왔는지 여쭤봐요. 들어왔다고 답하면 성공보수를 청구할 때가 됐다고 알려 드려요.',
    path: '/ops/decide',
    cta: '확인할 것 보기',
  },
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
