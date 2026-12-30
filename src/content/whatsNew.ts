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
    id: 'one-letter',
    date: '2026-12-30',
    title: '한 고객에게 보낼 안내가 여럿이면 한 통으로 묶어요',
    how: "오늘 화면 › [보낼 안내] 에서 같은 업체에 갈 글이 둘이 넘으면 '한 통으로 묶기' 가 떠요. 약속 확인 · 서류 부탁 · 입금 안내가 글 하나가 되고, 빼고 싶은 것은 이름을 눌러 빼면 돼요. [보냈어요] 도 한 번이면 끝나요.",
    path: '/?notices=1',
    cta: '보낼 안내 열기',
  },
  {
    id: 'client-review',
    date: '2026-12-30',
    title: '고객 후기를 받아 다음 제안서에 넣을 수 있어요',
    how: '일을 마친 고객 화면 › [더보기] › [후기 부탁 · 받은 후기] 를 누르세요. 부탁 글을 보내고, 받은 말은 이름을 가려도 되는지와 함께 적어 두면 제안서와 글에서 골라 쓸 수 있어요.',
    path: '/ops/clients',
    cta: '고객 관리 열기',
  },
  {
    id: 'progress-news',
    date: '2026-12-30',
    title: "'지금 어디까지 됐어요?' 에 보낼 글이 바로 나와요",
    how: '고객 화면 › [더보기] › [진행 상황 알리기] 를 누르세요. 몇 단계까지 왔는지 · 다음 할 일 · 부탁드릴 서류가 한 통으로 나와요. 맡은 일이 진행 중인데 2주 넘게 소식을 전하지 않은 고객은 오늘 화면에서 먼저 알려 줘요.',
    path: '/ops/clients',
    cta: '고객 관리 열기',
  },
  {
    id: 'work-steps',
    date: '2026-12-30',
    title: '업무 하는 순서를 적어 두면 다음 고객에게도 그대로 나와요',
    how: "고객 화면 › 업무에서 업무를 펼치고 [하는 순서 적기] 를 누르세요. 끝낸 걸음을 누르면 날짜가 남고 다음 걸음이 다음 할 일이 돼요. 다음에 같은 업무를 맡으면 지난번 순서가 먼저 적혀 있어요.",
    path: '/ops/clients',
    cta: '고객 관리 열기',
  },
  {
    id: 'post-leads',
    date: '2026-12-30',
    title: '어느 글을 보고 상담을 신청했는지 알 수 있어요',
    how: "상담 신청 링크를 만들고 [끝인사에 넣기] 를 눌러 두세요. 그 뒤로 새로 쓰는 글마다 주소가 달라져, 신청이 오면 '본 글' 이 같이 보여요. 스레드 [기록표] 에서는 글마다 몇 곳이 신청했는지 세어 줘요.",
    path: '/marketing/basics?open=intake',
    cta: '상담 신청 링크 보기',
    marketing: true,
  },
  {
    id: 'tax-pack',
    date: '2026-12-30',
    title: '부가세 신고 때 세무사에게 보낼 엑셀을 한 번에 만들어요',
    how: "매출 · 비용의 [적기] › '세무사에게 보낼 자료' 를 누르세요. 들어온 돈 · 쓴 돈이 여섯 달 치 한 파일로 모이고, 계산서를 안 끊은 돈처럼 확인할 것도 짚어 줘요.",
    path: '/money?tax=1',
    cta: '자료 만들기',
  },
  {
    id: 'greet',
    date: '2026-12-30',
    title: '새해 인사를 한 분씩 넘기며 보낼 수 있어요',
    how: "오늘 화면 위쪽 '새해 인사' 를 누르세요. 분마다 부르는 말과 글이 달라요. 휴대폰에서는 [문자로 열기] 를 누르면 번호와 글이 채워진 문자 창이 열려요. 설 · 추석 앞에도 저절로 보여요.",
    path: '/?greet=1',
    cta: '새해 인사 보내기',
  },
  {
    id: 'go-out',
    date: '2026-12-30',
    title: '약속을 휴대폰 달력에 넣고 길찾기까지 한 번에 돼요',
    how: '업체 화면의 다음 약속에서 [길찾기 · 달력] 을 누르세요. 앱을 닫아 두어도 휴대폰 달력이 약속을 알려 줘요. 만나는 곳은 카카오맵 · 네이버지도로 바로 열려요.',
    path: '/ops/calendar',
    cta: '일정 보기',
  },
  {
    id: 'biz-card',
    date: '2026-12-30',
    title: '받은 명함을 찍으면 잠재고객으로 등록돼요',
    how: '영업 관리 › [새 잠재고객] › [명함이 있으면 찍어서 등록] 에서 명함을 찍거나 사진을 고르세요. 여러 장도 한 번에 돼요. 읽은 글자를 사진과 맞춰 보고 등록하면 첫 인사 문구까지 이어져요.',
    path: '/sales/board?card=1',
    cta: '명함으로 등록하기',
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
