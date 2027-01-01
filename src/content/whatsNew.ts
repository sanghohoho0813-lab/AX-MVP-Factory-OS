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
    id: 'doc-transfer',
    date: '2027-01-01',
    title: '다른 회사 서류가 섞이면 알려 주고, 한 번에 옮겨요',
    how: '재무제표 · 가입자 명부 · 주주명부에 적힌 회사 이름이 이 업체와 다르면 값을 바로 넣지 않고 물어봐요. ‘○○로 옮기기’ 를 누르면 파일은 그대로, 숫자까지 맞는 업체로 가요.',
    path: '/ops/clients',
    cta: '고객 관리 열기',
  },
  {
    id: 'year-docs',
    date: '2027-01-01',
    title: '지난해 서류를 고객마다 골라 부탁해요',
    how: '1월 중순부터 오늘 화면에 ‘지난해 서류 부탁’ 이 떠요. 가입자 명부 · 부가세 증명 · 결산 재무제표 가운데 그 고객에게 없는 것만 골라, 어디서 떼는지까지 적은 글을 만들어 줘요. 들어온 서류는 저절로 빠지고 직원 수 · 매출도 새 숫자로 바뀌어요.',
    path: '/?greet=docs',
    cta: '지난해 서류 부탁 열기',
  },
  {
    id: 'year-news',
    date: '2027-01-01',
    title: '올해 달라진 것을 고객마다 알려 줘요',
    how: '최저임금 · 4대보험 · 프리랜서 원천징수처럼 공식 문서로 확인한 것 가운데 그 회사에 해당되는 것만 골라 한 통으로 만들어요. 한 분씩 넘기며 보내세요. ‘올해 최저임금 얼마야’ 라고 물어도 바로 답해요.',
    path: '/?greet=law',
    cta: '올해 달라진 것 안내 열기',
  },
  {
    id: 'journal-review',
    date: '2026-12-31',
    title: '이야기하고 잊은 고객을 찾아 줘요',
    how: '일정 › [주간 돌아보기] 에 통화하거나 만났는데 다음 약속도 할 일도 없는 곳이 모여요. [다음 잡기] 를 누르면 그 자리에서 정해지고, 지난주 것도 볼 수 있어요.',
    path: '/journal/week',
    cta: '주간 돌아보기 열기',
  },
  {
    id: 'receipt',
    date: '2026-12-30',
    title: '영수증을 찍으면 비용으로 적혀요',
    how: '매출 · 비용 › [적기] › [비용 적기] › [영수증 사진으로 적기] 를 누르세요. 여러 장을 한 번에 골라도 금액 · 날짜 · 가게를 읽어 주고, 이미 적은 돈이면 두 번 세지 않게 알려 줘요.',
    path: '/money?receipt=1',
    cta: '영수증 넣기',
  },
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
