/**
 * D-822 '하는 법' 을 묻는 말 — "업체 등록은 어떻게 해" · "서류는 어떻게 받아" · "휴대폰에서도 돼?"
 *
 * 처음 쓰는 사람이 가장 먼저 묻는 말인데, 길잡이가 받지 않아 이 프로그램을 모르는 AI 로 넘어갔다(일반론이 돌아왔다).
 * 답은 이미 써 둔 기능 안내 글(D-569 functionGuide — 무엇 · 왜 · 쓰면)을 그대로 한 장으로 — 새 글을 짓지 않는다(D-790 과 같은 원칙).
 * 여기에는 '어떤 말이 어떤 기능인가' 만 적는다(말 → 안내 열쇠 · 열 화면 · 말로 하는 길).
 *
 *  - 구독 고객에게도 열려 있는 기능만 둔다(닫힌 화면을 권하지 않는다).
 *  - 길잡이 맨 끝에서만 본다 — 시킨 말('새 업체 ○○ 등록해 줘' · '○○ 서류 올리기 링크 줘')은 예전 길 그대로.
 *  - 제도 · 모듈을 묻는 말('정책자금 서류는 어떻게 받아')은 받지 않는다(그 물음은 AI · 모듈이 답한다).
 * 규칙이다 — AI 가 아니다.
 */

export interface HowAsk {
  /** 기능 안내 열쇠(fn-…) */
  key: string
  /** [○○ 열기] 로 갈 화면 */
  path: string
  heard: string
  /** 말로 하는 길(누르면 질문칸에 들어간다) */
  says?: string[]
}

/** 하는 법 · 되는지를 묻는 꼬리 */
const HOW = /(어떻게|어떡해|어떡하|하는\s*법|는\s*법|방법|하려면|려면|할\s*수\s*있|쓸\s*수\s*있|어디서|어디에서|어디에|어디다|어디\s*있|되나|돼\s*\??$|되는\s*거|가능해|가능한가)/

/** 제도 · 전문 모듈 이야기 — 이 한 장으로 답하지 않는다 */
const MODULE_TALK = /(정책\s*자금|지원금|지원\s*사업|보조금|대출|보증|연구소|인증|벤처|세금|세무|법인세|부가세|절세|감면|특허|공고)/

/** 여러 업체를 한 번에 등록 — 엑셀 목록 붙여넣기 창(D-582). 시킨 말 · 묻는 말 모두 그 창을 연다 */
export function bulkAsk(text: string): boolean {
  const t = String(text ?? '')
  if (t.length > 40) return false
  if (!/(업체|고객|거래처|회사|명단|목록|리스트|엑셀)/.test(t)) return false
  return /(한꺼번에|한\s*번에|여러\s*(?:곳|개|업체|명|군데|회사)|엑셀|목록|명단|리스트).{0,14}(등록|올리|올려|넣|추가|가져오|불러오|붙여)/.test(t) && !/(받|내려|뽑|저장|내보|백업)/.test(t)
}

interface Topic {
  key: string
  path: string
  heard: string
  re: RegExp
  says?: string[]
  /** 묻는 꼬리가 없어도 받는 말(되는지를 묻는 말 자체가 물음) */
  bare?: boolean
  /** 이 말이 있으면 받지 않는다(구체적인 일 하나를 말한 것 — 하는 법을 물은 것이 아니다) */
  not?: RegExp
}

const TOPICS: readonly Topic[] = [
  { key: 'fn-home-howto', path: '/guide', heard: '휴대폰에서 쓰는 법', re: /(휴대폰|핸드폰|스마트폰|모바일|아이폰|갤럭시|폰|앱|어플).{0,12}(돼|되나|되는|쓸\s*수|써도|쓰려면|쓰는\s*법|있어|있나|설치|깔|넣|가능)|홈\s*화면에?\s*(?:추가|넣|깔|설치|바로\s*가기)/, bare: true },
  // D-824 업체 이름 없이 시킨 말 — 무엇을 누르면 되는지 · 말로는 어떻게 하는지 한 장으로
  { key: 'fn-docs-uplink', path: '/ops/clients', heard: '서류 올리기 링크 만드는 법', re: /(?:올리기|업로드|제출)\s*(?:링크|주소).{0,8}(?:만들|줘|주세요|보내|복사|어디|어떻게)/, says: ['○○ 서류 올리기 링크 줘'], bare: true },
  { key: 'fn-mk-bio', path: '/marketing/basics', heard: '프로필 소개 글 만드는 법', re: /(?:프로필|내\s*소개|자기\s*소개|채널\s*소개)\s*(?:글|문구)?.{0,6}(?:써|쓰|만들|작성|짜)/, bare: true },
  { key: 'fn-mk-case', path: '/marketing/threads', heard: '고객 사례로 글 쓰는 법', re: /(?:고객|업체|거래처)\s*사례.{0,10}(?:글|써|쓰|올리|넣|만들)/, bare: true },
  { key: 'fn-sales-add', path: '/sales/board', heard: '잠재고객 등록하는 법', re: /(잠재\s*고객|가망\s*고객|영업\s*(?:대상|건)).{0,10}(등록|추가|넣|적)/ },
  { key: 'fn-clients-add', path: '/ops/clients?new=1', heard: '업체 등록하는 법', re: /(업체|고객|거래처|회사).{0,8}(등록|추가)/, says: ['새 업체 ○○ 등록해 줘'] },
  { key: 'fn-docs-request', path: '/ops/clients', heard: '서류 요청하는 법', re: /서류.{0,12}(요청|부탁|달라)/, says: ['○○ 서류 요청해 줘'] },
  { key: 'fn-docs-uplink', path: '/ops/clients', heard: '고객에게 서류 받는 법', re: /서류.{0,12}(받|모으|걷)/, says: ['○○ 서류 올리기 링크 줘'] },
  { key: 'fn-docs-upload', path: '/ops/clients', heard: '서류 올리는 법', re: /서류.{0,12}(올리|올려|넣|등록|저장)/ },
  { key: 'fn-mk-intake', path: '/marketing/basics', heard: '상담 신청 받는 법', re: /(상담\s*신청|문의).{0,12}(받|링크|주소|만들)/, says: ['상담 신청 링크 줘'] },
  { key: 'fn-today-capture', path: '/', heard: '할 일 · 약속 적는 법', re: /(할\s*일|일정|약속|미팅).{0,10}(적|넣|추가|등록|잡|기록)/, not: /(오늘|내일|모레|글피|다음\s*주|이번\s*주|\d+\s*(?:시|일|월)|요일|오전|오후)/, says: ['내일 오후 3시 ○○ 미팅 일정에 넣어 줘'] },
  { key: 'fn-client-fees', path: '/ops/clients', heard: '받을 돈 적는 법', re: /(받을\s*돈|수금|입금|미수금|계약금|잔금).{0,10}(적|넣|기록|관리|등록|확인)/, says: ['○○ 잔금 받았어'] },
  { key: 'fn-ask-voice', path: '/', heard: '말로 시키는 법', re: /(말로|음성으로|목소리로|마이크).{0,12}(돼|되나|되는|쓸|써|시키|어떻게|할\s*수|가능)/, says: ['뭐라고 말하면 돼?'], bare: true },
]

/** 하는 법을 묻는 말이면 그 기능 — 아니면 null(다른 길잡이 · 보통 물음으로) */
export function howAsk(text: string): HowAsk | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 4 || t.length > 40 || MODULE_TALK.test(t)) return null
  const asks = HOW.test(t)
  for (const x of TOPICS) {
    if (!x.re.test(t)) continue
    if (!asks && !x.bare) continue
    if (x.not?.test(t)) continue
    return { key: x.key, path: x.path, heard: x.heard, ...(x.says ? { says: x.says } : {}) }
  }
  return null
}

/** 이 길잡이가 쓰는 안내 열쇠 전부(시험이 안내 글 · 계정 범위를 확인한다) */
export const HOW_KEYS: readonly string[] = TOPICS.map((x) => x.key)
