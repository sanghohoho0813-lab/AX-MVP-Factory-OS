/**
 * D-819 계정 말 — 요금제 · 이용 기간 · 문의 · 비밀번호 · 로그아웃 · 인사, 그리고 '이 계정에 닫힌 화면을 열어 달라' 는 말.
 *
 * 돈을 내고 쓰는 사람이 대화창에 가장 먼저 묻는 것들인데, 예전에는 규칙이 없어 AI 로 넘어갔다 —
 * AI 는 요금 · 기간을 모르니 지어낼 수 있고("요금제 얼마야"), 인사 한마디에도 이번 달 AI 양을 썼다.
 *  - 요금제 · 이용 기간 · AI 사용량 → 설정 › 요금제 · 결제 칸 · 이번 달 AI 사용량 칸이 쓰는 함수 그대로(billingSummary · periodText · usedPct).
 *    금액은 서버가 준 값만(결제 칸이 꺼져 있으면 금액을 말하지 않는다 — 가격은 화면에 따로 정해 두지 않는다).
 *  - 닫힌 화면('정책자금 열어 줘' — 고객 계정) → 엉뚱한 AI 답 대신 '아직 열려 있지 않아요' 한 장 + 지금 쓸 수 있는 것 + 문의하기.
 *  - 로그아웃은 바로 하지 않고 한 번 누르게(잘못 알아들으면 쓰던 화면이 닫힌다).
 * 규칙만(AI 아님) · 사람 이름 · 번호를 쓰지 않는다.
 */
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { daysLeft, periodText, usedPct, type AiAccess } from '../aiAccess'
import { billingSummary, showBillingPanel, type BillingState } from '../billing'
import type { CommandResult } from './types'
import { askish, negated } from './spoken'

export type AccountKind = 'plan' | 'signout' | 'hello' | 'thanks' | 'who' | 'closed'

export interface AccountAsk {
  kind: AccountKind
  /** 화면에 보일 '알아들은 것' */
  heard: string
  /** closed — 열어 달라고 한 화면 이름 */
  label?: string
}

const clean = (text: string) => dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/[.!~?]+$/, '').trim()

/** 요금제 · 결제 · 이용 기간 — '정기 결제 뭐 있어'(내가 내는 구독 목록 · D-792)는 여기가 아니다 */
const PLAN_WORD = /(요금제|구독료|이용료|이용\s*(?:기간|기한)|무료\s*(?:기간|체험)|체험\s*기간|결제\s*(?:는|를|은|일|수단|방법|카드|정보|내역)?|카드\s*(?:등록|변경|바꾸|바꿔)|해지|환불|AI\s*(?:사용량|남은|얼마나\s*남)|사용량)/i
const PLAN_ASK = /(얼마|언제|어떻게|어디|알려|보여|뭐야|뭐지|하고\s*싶|할래|하려면|해\s*줘|남았|까지|확인|되나|돼\??$|바꾸|변경|끝나)/
const PLAN_NOT = /(정기\s*결제|결제일|매출|비용|수금|입금|고객|업체|계약금|잔금|청구|견적|세금계산서|적어|기록|메모|일정|할\s*일)/

/** D-822 '가격 얼마야 · 한 달 요금 얼마야' — 말 앞에 다른 것(컨설팅 · 상품 …)이 붙지 않은 이 서비스 값 물음만 */
const PRICE_ASK = /^(?:이거|여기|이\s*(?:서비스|프로그램|앱)|서비스|프로그램|한\s*달|월)?\s*(?:가격|요금|이용\s*요금|사용료|구독\s*(?:료|비|요금))\s*(?:이|은|는|가)?\s*(?:얼마|얼만|어떻게|알려|뭐야)|^(?:이거|여기|이\s*(?:서비스|프로그램|앱))?\s*(?:한\s*달(?:에)?|월|매달|매월|1년(?:에)?|일\s*년(?:에)?)\s*(?:에\s*)?(?:얼마|얼만)(?:야|지|니|이야|가요|나요)?\s*\??$/

/** D-824 '요금제 뭐 있어 · 무료 체험 있어 · 영수증 받고 싶어' — 요금제 낱말이 분명한 말만(내가 내는 정기 결제 묻기 D-792 와 섞이지 않게) */
const PLAN_LIST = /(?:요금제|무료\s*(?:기간|체험)|체험\s*기간).{0,6}(?:뭐\s*있|종류|있어|있나)|^(?:결제\s*)?영수증\s*(?:좀\s*)?(?:받고|받을|발급|출력|뽑|어디|줘|주세요)/

/** 이 말이 요금제 · 이용 기간을 묻는가(고객 계정만 — 대표 · 팀장 계정에는 요금제가 없다) */
export function planAsk(text: string): AccountAsk | null {
  const t = clean(text)
  if (t.length < 3 || t.length > 30) return null
  if (PLAN_NOT.test(t)) return null
  // D-830 '언제까지 쓸 수 있어 · 얼마나 더 쓸 수 있어' — 이용 기간을 묻는 말(무엇을 쓰는지 다른 낱말이 붙지 않았을 때만)
  if (/^(?:나|저|내\s*계정|이거|여기)?\s*(?:언제까지|며칠\s*(?:더|동안)?|얼마나\s*(?:더|오래))\s*(?:더\s*)?(?:쓸|사용할|이용할)\s*수\s*있(?:어요?|나요?|지|니)\s*\??$/.test(t)) return { kind: 'plan', heard: '요금제 · 이용 기간' }
  if (PRICE_ASK.test(t) || PLAN_LIST.test(t)) return { kind: 'plan', heard: '요금제 · 이용 기간' }
  // D-951 'AI 다 썼어? · 이번 달 AI 몇 번 썼어 · AI 얼마나 더 쓸 수 있어' — 이번 달 AI 사용량 칸('AI 가 다 썼어?' 처럼 AI 가 임자인 말은 아니다)
  if (/^(?:이번\s*달(?:에)?\s*|오늘\s*)?(?:AI|에이아이)\s*(?:를|을|는|은)?\s*(?:다\s*(?:썼|쓴)|몇\s*번\s*(?:썼|남|더|쓸|쓴)|얼마나\s*(?:썼|쓴|남|더)|많이\s*썼|한도)/i.test(t)) return { kind: 'plan', heard: '요금제 · 이용 기간' }
  if (!PLAN_WORD.test(t) || !PLAN_ASK.test(t)) return null
  return { kind: 'plan', heard: '요금제 · 이용 기간' }
}

/** D-822 같이 쓰는 사람을 초대하고 싶다는 말 — 구독 고객 계정에는 아직 닫힌 기능이라 '아직 열려 있지 않아요' 한 장으로 */
const TEAM = /((?:팀원|동료|다른\s*사람|직원|파트너).{0,10}(?:초대|같이\s*쓸|같이\s*쓰|계정\s*(?:추가|만들)|추가\s*(?:하고|할|해))|같이\s*쓸\s*수|여럿이\s*쓸|여러\s*명이\s*(?:쓸|같이))/
export function teamAsk(text: string): AccountAsk | null {
  const t = clean(text)
  if (t.length < 4 || t.length > 30 || negated(t)) return null
  return TEAM.test(t) ? { kind: 'closed', heard: '같이 쓰는 사람 초대', label: '같이 쓰는 사람 초대' } : null
}

const SIGNOUT = /^(?:로그\s*아웃|로그아웃)\s*(?:좀\s*)?(?:해\s*줘|해줘|해\s*주세요|할래요?|할게요?|하고\s*싶(?:어요?|습니다)|시켜\s*줘|하자|해요?)?$/
/** '로그아웃 해 줘' — 바로 하지 않고 한 번 누르게 */
export function signoutAsk(text: string): AccountAsk | null {
  const t = clean(text)
  if (t.length < 4 || t.length > 16 || negated(t) || askish(t)) return null
  return SIGNOUT.test(t) ? { kind: 'signout', heard: '로그아웃' } : null
}

/** D-824 '너 누구야 · 넌 뭐 하는 애야 · 이름이 뭐야' — 자기소개 한 줄(AI 를 부르지 않는다) */
const WHO_ARE = /^(?:너|넌|당신|얘)\s*(?:는|은)?\s*(?:누구|정체가\s*뭐)(?:야|니|세요|예요|냐|임|신가요)?$|^(?:너|넌|당신)\s*(?:는|은)?\s*뭐(?:야|니|예요|하는\s*(?:애|거)야?)$|^(?:네|너|니)\s*이름(?:이|은)?\s*뭐(?:야|니|예요)$|^누구세요$/
const HELLO = /^(?:안녕(?:하세요|하십니까)?|하이|헬로|hello|hi|반가워(?:요)?|반갑습니다|좋은\s*(?:아침|저녁|오후)(?:이에요|입니다)?|굿\s*모닝)$/i
const THANKS = /^(?:고마워(?:요)?|고맙습니다|감사(?:해요|합니다)?|수고(?:했어|했어요|하셨어요|하세요)?|땡큐|잘\s*했어(?:요)?|좋아(?:요)?|오케이|ㅇㅋ|ok)$/i
/** 인사 · 고맙다는 말 — AI 를 부르지 않고 한 줄로(이번 달 AI 양을 쓰지 않는다) */
export function chatAsk(text: string): AccountAsk | null {
  const t = clean(text)
  if (t.length < 2 || t.length > 12) return null
  if (HELLO.test(t)) return { kind: 'hello', heard: '인사' }
  if (THANKS.test(t)) return { kind: 'thanks', heard: '인사' }
  if (WHO_ARE.test(t)) return { kind: 'who', heard: '누구인지' }
  return null
}

/** 문의하기 — '문의하고 싶어' · '고객센터 어디야' · '오류 신고할래'('상담 신청' · '받은 문의' 는 받은 것 묻기 · D-794) */
const SUPPORT = /(문의\s*(?:하고\s*싶|할래|하기|하려면|할게|좀|드리|드립|합니다|해요|남기|보내|는\s*어디|어디|어떻게)|문의하기|(?:담당자|상담원|상담사|운영자|(?:진짜\s*)?사람)\s*(?:와|과|랑|이랑|하고)?\s*(?:통화|전화|얘기|이야기|연결)\s*(?:하고\s*싶(?:어요?|습니다|은데요?)?|할래요?|부탁(?:해요?|드려요|드립니다)?|할\s*수\s*있(?:어요?|나요?|을까요?))\s*[.!?~]*$|고객\s*센터|운영자(?:에게|한테)|(?:오류|버그|에러|불편)(?:가|이)?\s*(?:신고|제보|알리|났|납니다|나요|나서|나네요?|나는데|나(?=\s*[.!~]*$)|있어|떠요?(?=\s*[.!~]*$)|뜨네요?|뜹니다|뜨는데|생겼)|건의\s*(?:하고|할|사항)|(?:회원\s*|계정\s*)?탈퇴\s*(?:하고\s*싶|할래|하려면|하는\s*(?:법|방법)|어떻게|시켜|해\s*줘|신청|어디서))/
/** D-824 사람을 찾는 말 · 고쳐 달라는 말 · 안 된다는 말 — 모두 문의하기로(운영자가 답한다) */
const SUPPORT_MORE = /(상담(?:원|사)\s*(?:좀\s*)?(?:연결|바꿔|불러|통화|있어|부탁)|(?:사람|담당자|직원)\s*(?:이랑|과|하고|좀)?\s*연결\s*(?:해|좀|부탁|되|돼)|(?:기능|개선)\s*(?:을|를|좀)?\s*(?:제안|요청|건의)|(?:의견|피드백)\s*(?:을|를|좀)?\s*(?:보내|남기|주고|드리)|(?:화면|앱|프로그램|사이트|페이지)(?:이|가)?\s*(?:좀\s*|자꾸\s*)?(?:이상해|이상하|멈췄|멈춰|먹통|안\s*열려|안\s*떠|하얗게|깨져|깨졌|안\s*움직)|(?:로그인|저장|결제)(?:이|은|가)?\s*(?:자꾸\s*)?안\s*(?:돼|되네|돼요|됨|됩니다))/
const SUPPORT_NOT = /(상담\s*신청|받은\s*(?:문의|피드백)|(?:문의|피드백)\s*(?:온|들어온|받은|있어|왔)|고객\s*문의|업체|견적|거래처|대표님)/
export function supportAsk(text: string): boolean {
  const t = clean(text)
  // '이거 저장 안 돼?' 처럼 되는지 묻는 말은 고장 신고가 아니다 — 넓힌 말(D-824)은 묻는 꼴이 아닐 때만
  const more = SUPPORT_MORE.test(t) && !/\?\s*$/.test(String(text ?? '').trim())
  return t.length >= 3 && t.length <= 30 && (SUPPORT.test(t) || more) && !SUPPORT_NOT.test(t) && !negated(t)
}

/** 비밀번호 바꾸기 */
const PASSWORD = /(비밀\s*번호|비번|패스워드|암호).{0,8}(바꾸|바꿔|변경|수정|재설정|잊|까먹|찾|몰라|모르겠)/
export function passwordAsk(text: string): boolean {
  const t = clean(text)
  return t.length >= 4 && t.length <= 30 && PASSWORD.test(t) && !negated(t)
}

/** 주제 없이 쓰는 법을 묻는 말 — '사용법 알려 줘' · '어떻게 쓰는 거야' · '처음인데 뭐부터 해'('○○ 화면 어떻게 써' 는 화면 안내 · D-790) */
const GUIDE_BARE = /^(?:(?:이거|이\s*프로그램|이\s*앱|여기|OS|오에스)\s*)?(?:사용법|사용\s*방법|쓰는\s*법|쓰는\s*방법|이용\s*방법|매뉴얼|설명서|튜토리얼)\s*(?:좀\s*)?(?:알려\s*(?:줘|주세요)|보여\s*(?:줘|주세요)|열어\s*(?:줘|주세요)|뭐야|어디\s*(?:있어|서\s*봐))?$|^(?:이거|이\s*프로그램|이\s*앱|여기)\s*어떻게\s*(?:써|쓰는\s*거야|쓰나요|쓰지|사용해)$|^어떻게\s*(?:사용(?:해|하나요|하죠|하지|하는\s*거야)|쓰는\s*거야|쓰는\s*건가요|쓰나요)$|^처음(?:인데|이라)?\s*(?:뭐|뭘|무엇)(?:부터)?\s*(?:해|하면\s*돼|해야\s*(?:해|돼)|하지)$|^(?:시작하는\s*(?:법|방법)|시작\s*방법|어떻게\s*시작(?:해|하면\s*돼|하지|해야\s*(?:해|돼)))\s*(?:좀\s*)?(?:알려\s*(?:줘|주세요))?$/i
export function guideBareAsk(text: string): boolean {
  const t = clean(text)
  return t.length >= 3 && t.length <= 24 && GUIDE_BARE.test(t)
}

/** 내 자료 내려받기 — '내 자료 내려받고 싶어' · '자료 내보내 줘'('백업 받아 줘' 는 D-803) */
const EXPORT = /^(?:내\s*)?(?:자료|데이터|기록)\s*(?:를|을|좀|전부|전체|모두|다)?\s*(?:내려\s*받|내려받|내보내|다운\s*로드|다운로드|다운\s*받|엑셀로\s*(?:받|내보내|저장))|^(?:엑셀|파일)로\s*(?:좀\s*)?(?:내보내|내려\s*받|내려받|받고|받을|저장|뽑)/
export function exportAsk(text: string): boolean {
  const t = clean(text)
  return t.length >= 5 && t.length <= 26 && EXPORT.test(t) && !negated(t)
}

/* ------------------------------------------------------------------ */
/* 결과 한 장                                                            */
/* ------------------------------------------------------------------ */

const SETTINGS = { label: '설정에서 보기', path: '/settings' }
const SUPPORT_LINK = { label: '문의하기', path: '/support' }

/**
 * 요금제 · 이용 기간 한 장 — 설정 칸과 같은 글.
 *  - 결제 칸이 보이는 계정(결제가 켜졌거나 이미 읽기만): 설정 › 요금제 · 결제의 머리 · 설명 그대로(billingSummary)
 *  - 아니면: 이용 기한(periodText) · 이번 달 AI 사용량(usedPct) — 금액은 말하지 않는다(서버가 준 값이 없다)
 */
export function planResult(billing: BillingState | null, access: AiAccess | null, now = Date.now()): CommandResult {
  const rows: CommandResult['rows'] = []
  const notes: string[] = []
  let title = ''
  if (billing && showBillingPanel(billing)) {
    const b = billingSummary(billing, now)
    title = b.title
    rows.push({ label: '지금 상태', value: b.detail })
    notes.push('카드 등록 · 결제 · 해지는 설정 › 요금제 · 결제에서 해요')
  } else if (access && access.kind === 'customer') {
    const period = periodText(access, now)
    const left = daysLeft(access.activeUntil, now)
    title = period ? (left !== null && left < 0 ? `이용 기간이 끝났어요 — ${period}` : `이용 기간은 ${period}`) : '이용 기간이 아직 정해지지 않았어요'
    notes.push('요금 · 결제 방법이 궁금하면 문의하기로 알려 주세요 — 운영자가 답해 드려요')
  } else {
    title = '요금제 · 이용 기간은 설정에서 볼 수 있어요'
  }
  if (access && access.kind === 'customer') {
    const pct = usedPct(access)
    if (pct !== null && access.limit !== null) rows.push({ label: '이번 달 AI 사용량', value: `${pct}% 씀 · 남은 양 ${Math.max(0, access.limit - access.used).toLocaleString('ko-KR')}`, strong: !rows.length })
    if (!access.active && !(billing && showBillingPanel(billing))) notes.unshift('AI 기능은 이용 기간 동안만 돌아가요 — 업체 · 서류 · 일정은 그대로 쓸 수 있어요')
  }
  return { kind: 'account-plan', ok: true, title, heard: ['요금제 · 이용 기간'], rows, notes, links: [SETTINGS, SUPPORT_LINK], aiText: '' }
}

/** 닫힌 화면 — 지금 쓸 수 있는 것과 문의 길 */
export function closedResult(label: string): CommandResult {
  const name = label.replace(/\s*화면$/, '').trim() || '그'
  return {
    kind: 'account-closed',
    ok: false,
    title: `'${name}' 화면은 이 계정에 아직 열려 있지 않아요`,
    heard: [`${name} 열기`],
    rows: [],
    notes: ['지금은 고객 관리 · 서류 · 일정 · 영업 · 매출 · 마케팅을 쓸 수 있어요', '필요하시면 문의하기로 알려 주세요'],
    says: ['오늘 브리핑해 줘', '뭐라고 말하면 돼?'],
    links: [SUPPORT_LINK],
    aiText: '',
  }
}

/** 인사 · 고맙다는 말 · 누구냐는 말(D-824) — 바로 해 볼 말 두세 개 */
export function helloResult(kind: 'hello' | 'thanks' | 'who', hasClients: boolean): CommandResult {
  return {
    kind: 'account-hello',
    ok: true,
    title: kind === 'who' ? '이 화면 안의 도우미예요 — 말로 시키면 일을 하고, 물으면 찾아서 답해요' : kind === 'hello' ? '안녕하세요 — 말로 시키거나 물어보세요' : '천만에요 — 또 말씀하세요',
    heard: [],
    rows: [],
    says: kind !== 'thanks' ? (hasClients ? ['오늘 브리핑해 줘', '밀린 일 뭐야', '뭐라고 말하면 돼?'] : ['새 업체 미래상사 등록해 줘', '내일 오후 3시 미팅 일정에 넣어 줘', '뭐라고 말하면 돼?']) : [],
    links: [],
    aiText: '',
  }
}

/** 로그아웃 — 한 번 누르게 */
export function signoutResult(): CommandResult {
  return {
    kind: 'account-signout',
    ok: true,
    title: '로그아웃할까요?',
    heard: ['로그아웃'],
    rows: [],
    notes: ['적어 둔 것은 그대로 남아요 — 다시 로그인하면 이어서 쓸 수 있어요'],
    actions: [{ id: 'signout', label: '로그아웃 하기', primary: true }],
    links: [],
    aiText: '',
  }
}
