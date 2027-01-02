/**
 * D-784 말로 고객 목록 묻기 — "서류 덜 받은 업체 어디야" · "미수금 있는 곳 알려 줘" · "연구소 되는 업체 어디야" · "2차 미팅 단계 업체"
 * D-785 영업 현황 — "영업 현황 알려 줘" · "잠재고객 몇 곳이야"
 * D-786 기한 · 챙길 고객 — "놓치면 끝나는 기한 뭐 있어" · "재계약 챙길 업체 어디야" · "오래 연락 안 한 고객 누구야"
 *
 * 대표(최종 목표): "그릇 먼저(규칙) — AI 없이도 기본 결과가 나오게."
 * 여기는 말 읽기만(가볍게). 고르는 조건은 고객 관리 '보기'(clientOpsFilter) · 카드 추천 띠(cardRecoChips) · 영업 보드(groupBySalesStage)와
 * 같은 함수가 정한다(listRun.ts — 조건을 따로 만들지 않는다).
 *  - 업체 이름을 말하면 여기가 아니다(그 업체 한 줄 — clientCommand).
 *  - '어디부터 연락할까' 처럼 판단을 묻는 말은 받지 않는다(AI · 규칙 정리가 답한다).
 * 규칙 계산이다(AI 아님).
 */
import { spanOfWorkAsk, type SpanAsk } from './spanSay'
import type { ExpertRole, HirePlanKind, SalesStage } from '../../types/clientOps'
import { SALES_STAGE_LABEL } from '../../types/clientOps'
import { intentsOf, INTENT_MODULES } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { STAGE_WORDS } from './clientEdit'
import { namedSpan } from './moneyCompare'
import { keepTopic } from './keepWords'
import type { KeepKind } from '../keepRights'
import type { Area } from '../regions'
import type { LookKey } from '../salesLook'
import { SERVICES } from '../../content/clientOpsCatalog'

export type ListKey = 'near' | 'look' | 'earn' | 'docs' | 'unpaid' | 'overdue' | 'late' | 'waiting' | 'module' | 'stage' | 'count' | 'sales' | 'deadline' | 'care' | 'rank' | 'seg' | 'work' | 'docq' | 'cert' | 'apply' | 'hire' | 'keep' | 'handed' | 'span'
/** D-885 서류로 여러 업체 묻기 — 만료(지난 · 곧 · 이번 달 · 다음 달 · 다시 받아야) · 그 서류를 받은/없는 업체 · 서류를 다 받은 업체 */
export type DocQuery = 'expired' | 'soon' | 'month' | 'nextMonth' | 'renew' | 'have' | 'lack' | 'allIn' | 'recent'
/** D-887 받은 날로 서류 묻기의 기간 */
export type DocSpan = 'today' | 'yesterday' | 'week' | 'lastWeek' | 'month' | 'lastMonth' | 'recent'
export type CertName = 'venture' | 'innobiz' | 'mainbiz' | 'lab' | 'women'
/** D-873 조건으로 업체 찾기 — 지역 · 업종 · 법인/개인 · 직원 수 · 매출 · 빈 칸(회사 정보에 적힌 값으로 거르기만) */
export type MissingField = 'phone' | 'email' | 'biz' | 'address' | 'next' | 'signed' | 'person' | 'industry' | 'staff'
export type SegOp = 'gte' | 'gt' | 'lte' | 'lt'
/** D-878 업무 상태로 묻기 — 진행 중 · 완료 · 고객 회신 대기 · 보류 · 시작 전 · 상관없이 */
export type WorkStatusAsk = 'doing' | 'done' | 'waiting' | 'hold' | 'not_started' | 'any'
export interface ListSeg {
  /** '서울' · '경기' · '충청' … */
  region?: string
  /** 말한 업종 낱말('제조') */
  industry?: string
  biz?: 'corporation' | 'individual'
  staff?: { op: SegOp; n: number }
  revenue?: { op: SegOp; won: number }
  missing?: MissingField
  /** D-874 업력(설립한 지 n년 — 꽉 찬 해) */
  years?: { op: SegOp; n: number }
  /** D-874 대표 생일이 든 달(1 ~ 12) — 실행할 때 오늘로 '이번 달 · 다음 달' 을 센다 */
  /** D-943 'today' · 'tomorrow' — '오늘 · 내일 생일인 대표님 있어' */
  birthday?: 'month' | 'nextMonth' | 'week' | 'today' | 'tomorrow'
}
/** D-868 줄 세우는 기준 — 계약 금액 · 받은 돈 · 그 회사 매출 · 직원 수 · 계약한 지 오래된/최근 · 받을 날이 가장 오래 지난 돈 */
export type RankBy = 'contract' | 'received' | 'revenue' | 'staff' | 'oldest' | 'newest' | 'overdueAge' | 'signedIn' | 'addedIn'
/** D-871 그 기간에 계약한 · 새로 등록한 업체 — 기간 낱말만(날짜는 실행할 때 오늘로 센다) */
export type ListSpan = 'week' | 'lastWeek' | 'month' | 'lastMonth' | 'year' | 'lastYear' | 'recent'

export interface ListAsk {
  key: ListKey
  /** key = span — D-1126 앞서 끝낸 같은 업무가 며칠 걸렸나 · 얼마에 계약했나 */
  spanAsk?: SpanAsk
  /** key = module — 모듈 키(맞춤 추천 판정 key 와 같다) */
  modules?: string[]
  /** key = module — 중진공 · 소상공인 자금을 말했을 때(올해 공고에 대어 본 내 업체 목록 · again = 지난해 떨어진 곳만) */
  kosme?: 'open' | 'again' | 'semas'
  /** key = keep — 이름을 말한 인증 · 권리만 */
  keepKinds?: KeepKind[]
  /** key = keep — '인증 · 확인서' 라고만 했으면 서류함의 다른 인증 · 확인서도 */
  keepRest?: boolean
  /** key = near — 가는 김에 들를 곳(D-1121): 말한 지역 · 말한 날 · 이름을 말한 업체 */
  nearPlace?: string
  nearArea?: Area
  /** 말한 구가 있는 시들('중구') */
  nearCities?: string[]
  nearDay?: string
  /** 시 · 군 · 구 이름이 아닌 곳('오창') — 고객 주소에서 찾는다 */
  nearUnread?: string
  nearClient?: string
  /** key = look — 영업 돌아보기의 기간(D-1118 · 짚은 기간이면 range) */
  look?: LookKey
  lookLabel?: string
  /** key = stage */
  stage?: SalesStage
  /** D-952 key = stage — 그 단계에 오래(영업 보드 '오래 머묾' 과 같은 날 수) 머문 곳만 */
  stale?: boolean
  /** key = care — 재계약 · 1주년 · 오래 조용 가운데 하나만 물었을 때 */
  /** 'again' = 계약 전 업체 가운데 다시 연락할 곳(D-1026 — 영업 보드와 같은 목록) */
  /** 'loose' = 지난주 · 이번 주에 이야기했는데 다음 약속 · 할 일이 비어 있는 곳(D-1072 — 주간 돌아보기와 같은 판정) */
  care?: 'renewal' | 'anniversary' | 'quiet' | 'again' | 'loose'
  /** key = rank */
  by?: RankBy
  /** key = rank · by = signedIn | addedIn */
  span?: ListSpan
  /** D-1081 달 · 분기를 이름으로 말한 기간('12월에 계약한 업체') — span 대신 */
  range?: { from: string; to: string }
  /** D-951 by = addedIn — 유입 경로로 거르기('글 보고 온 고객' · '스레드 보고 온 곳' — 마케팅 화면 '글을 보고 온 곳' 과 같은 값) · 비면 거르지 않는다 */
  via?: string[]
  /** key = seg */
  seg?: ListSeg
  /** key = work — 업무 탭의 칸으로 여러 업체를(D-878) */
  work?: { /** 말한 업무 낱말('정책자금') — 없으면 모든 업무 */ service?: string; status: WorkStatusAsk }
  /** key = apply — 신청 준비 중 · 접수하고 결과를 기다리는 곳(D-1080 — 정책자금 · 지원사업) */
  /** D-1120 key = handed — 세무사 · 노무사 … 가운데 말한 갈래(null 은 모두) */
  role?: ExpertRole | null
  /** D-1107 들은 채용 계획 — 누구를 뽑는 계획인지('' 은 모두) */
  hire?: HirePlanKind | ''
  /** D-1107 그때의 계획만('이번 달 채용 예정인 업체') · 계약 전 업체만('… 있는 잠재고객') */
  hireIn?: { from: string; to: string; label: string }
  hireLead?: true
  apply?: { at: 'preparing' | 'waiting'; of: 'kosme' | 'semas' | 'fund' | 'grant' | '' }
  /** key = docq — 서류함의 받음 · 유효기간으로 여러 업체를(D-885) */
  doc?: { q: DocQuery; /** 말한 서류 낱말('납세증명서' · '벤처') — 없으면 모든 서류 */ word?: string; /** q = recent — 서류함에 넣은 날 */ span?: DocSpan }
  /** key = cert — 보유 인증으로 여러 업체를(D-885 · 비면 '인증이 하나도') */
  cert?: { certs: CertName[]; have: boolean }
  heard: string
}

/** D-1026 계약 전 업체인데 조용한 곳을 묻는 말 */
/** D-1072 이야기했는데 다음이 비어 있는 업체를 묻는 말 — '다음 할 일이 없는 업체'(D-873 업체 전체에서 빈 칸)와는 다른 목록 */
const LOOSE = /다음\s*(?:약속|일정|연락|미팅)\s*(?:이|을|은|도)?\s*(?:없는|비어\s*있는|안\s*(?:잡은|잡힌|정한|정해진)|못\s*(?:잡은|정한))\s*(?:업체|고객|거래처|회사|곳|데|분)|(?:놓친|빠뜨린|까먹은)\s*(?:후속\s*)?(?:연락|업체|고객)(?!\s*(?:서류|돈))/
const LEAD_QUIET = /(?:잠재\s*고객|가망\s*고객|상담|미팅|제안|견적|만나).{0,10}(?:연락\s*(?:이\s*)?(?:없|뜸|끊|안\s*(?:한|된|하)|못\s*한)|답(?:장)?\s*(?:이\s*)?없|조용)|(?:연락\s*(?:이\s*)?(?:없는|뜸한|끊긴|안\s*[한된]|못\s*한)|조용한)\s*(?:잠재|가망)\s*고객/

/** 여러 업체를 가리키는 말 */
const MANY = /(업체|고객|회사|거래처|(?<![가-힣])곳|군데|(?:있는|된|되는|받은|지난|남은|인|한|준|낸)\s*데)/
/** 목록 · 수를 묻는 말 */
const WHICH = /(어디|어느|누구|몇\s*(?:곳|군데|개|명|건)|목록|리스트|명단|알려|보여|뽑아\s*줘|정리해|찾아|있어\??$|있나|있지|있는지|있을까|(?:업체|고객|회사|거래처|곳)(?:들)?\s*(?:은|는)?\s*\??$)/
/** 판단 · 쓰기 · 다른 길잡이의 말 */
const NOT = /(등록|추가해|넣어|적어|메모|기록해|미뤄|옮겨|바꿔|고쳐|삭제|지워|문구|문자|카톡|써\s*줘|글|콘텐츠|주제|왜|어떻게|방법|전략|우선\s*순위|부터|먼저|열어|화면)/

const CRITERIA: readonly [Exclude<ListKey, 'module' | 'stage' | 'count' | 'sales'>, RegExp, string][] = [
  ['docs', /서류.{0,12}(?:덜|안\s*(?:낸|준|보낸|받은|온|들어온|왔)|못\s*받은|기다리|밀린|남은|회신|안\s*옴)/, '서류 덜 받은 업체'],
  ['overdue', /(?:돈|잔금|수금|미수금?|입금|결제|수수료|계약금).{0,10}(?:지난|밀린|연체|늦은)|연체|(?:받을|입금)\s*날.{0,4}지난/, '받을 날이 지난 업체'],
  ['unpaid', /미수금?|받을\s*돈|못\s*받은\s*돈|안\s*받은\s*돈|안\s*들어온\s*돈|잔금\s*(?:남|안)|돈\s*(?:못|안)\s*받은|돈\s*(?:을\s*)?(?:아직\s*)?안\s*(?:준|낸|보낸|넣은)|입금\s*(?:을\s*)?(?:아직\s*)?(?:안|못)\s*(?:한|된|들어온)|결제\s*(?:아직\s*)?안\s*한/, '받을 돈이 있는 업체'],
  ['late', /(?:약속|다음\s*할\s*일|연락).{0,8}(?:지난|놓친|밀린|늦은)/, '다음 약속이 지난 업체'],
  ['waiting', /(?:회신|답장?|답변).{0,8}(?:기다|대기|안\s*온|없는)/, '고객 회신을 기다리는 업체'],
]
/** 모듈이 되는 곳을 묻는 말 */
const MODULE_FIT = /(되는|돼\??$|되나|될까|가능|받을\s*수|할\s*수|만들\s*수|맞는|해당|추천|제안할|할\s*만한|대상)/
const MODULE_LABEL: Record<string, string> = { 'policy-funding': '정책자금', employment: '고용지원금', labcare: '연구소', tax: '절세', 'startup-tax': '창업감면', grants: '지원사업' }
/** D-786 놓치면 끝나는 기한 · 다가오는 마감(업무 마감 · 신청 마감 · 도구 기한 · 서류 만료) */
// D-966 '얘기한 · 이야기한' 속의 '기한' 은 기한이 아니다('어제 얘기한 업체 어디야' 가 다가오는 마감 목록으로 갔다)
const DEADLINE = /놓치면\s*끝나는|(?:마감|(?<![얘야])기한|만료).{0,14}(?:임박|다가오|다가온|가까운|얼마\s*안|곧|뭐|있어|있나|있지|알려|보여|정리|어디|어느)|(?:임박한|다가오는|급한|곧)\s*(?:마감|(?<![얘야])기한|만료)|(?:이번\s*주|다음\s*주|이번\s*달)\s*(?:마감|(?<![얘야])기한|만료)/
/** D-786 챙길 계약 고객 — 재계약 · 계약 1주년 · 한 달 넘게 조용 */
const CARE = /(챙길|챙겨야\s*할|안부|오래\s*(?:연락|조용)|연락\s*(?:이\s*)?(?:안\s*한|못\s*한|뜸한|끊긴|없는)|조용한|재계약|계약\s*(?:이\s*)?(?:끝나|만료|종료)|(?:1|일)\s*주년)/
const SALES = /(영업|파이프라인).{0,6}(현황|상황|요약|정리|어때|어떻게\s*돼|브리핑|단계)|파이프라인\s*(?:알려|보여)/
const COUNT = /(?:고객|업체|거래처|계약\s*고객|잠재\s*고객)\s*(?:이|가|은|는|수|수가)?\s*(?:모두|전부|총)?\s*몇\s*(?:곳|군데|개|명)/

/* D-868 순위 · 최고를 묻는 말 — '제일 큰 고객 누구야 · 계약 금액 제일 큰 업체 · 매출 제일 큰 회사 · 직원 제일 많은 업체 · 가장 오래된 고객 · 가장 오래된 미수금' */
const SUPER = /(제일|가장|젤|최고로)\s*(?:큰|많이|많은|오래된|오래|최근|먼저|처음)|순위|랭킹|(?:1|일)\s*등|톱\s*\d|top\s*\d/i
/** 달을 묻는 말('매출 제일 많은 달') · 쓴 돈 갈래('제일 많이 쓴') · 판단('제일 급한 · 중요한') · 내 일('할 일 제일 많은')은 여기가 아니다 */
const RANK_NOT = /((?:달|월)(?:이|은|는)?\s*(?:언제|몇|어느)|어느\s*달|몇\s*월|많이\s*(?:쓴|썼|나간)|급한|중요한|좋은|할\s*일|서류|콘텐츠|글|영상|주제|연락)/
const RANK_BY: readonly [RankBy, RegExp, string][] = [
  ['overdueAge', /(?:오래된|오래\s*(?:된|밀린|안\s*들어온|못\s*받은))\s*(?:미수금?|돈|잔금|수금)|(?:미수금?|돈|잔금)\s*(?:중에?\s*)?(?:제일|가장)\s*오래/, '받을 날이 가장 오래 지난 돈'],
  ['staff', /(?:직원|사람|인원|종업원)\s*(?:이|가|수|수가)?\s*(?:제일|가장|젤)\s*많/, '직원이 많은 업체'],
  ['revenue', /(?:매출)\s*(?:이|가|액이)?\s*(?:제일|가장|젤)\s*(?:큰|많은|높은)\s*(?:회사|업체|기업|곳|데)|(?:제일|가장|젤)\s*(?:큰|규모가?\s*큰)\s*(?:회사|기업)/, '매출이 큰 회사'],
  ['received', /(?:제일|가장|젤)\s*많이\s*(?:받은|준|낸|입금)|(?:돈|수금)\s*(?:을\s*)?(?:제일|가장|젤)\s*많이\s*(?:받은|준|낸)/, '받은 돈이 많은 업체'],
  ['oldest', /(?:제일|가장|젤)\s*(?:오래된|오래\s*(?:된|거래한|함께한|같이\s*한)|먼저\s*계약한|처음\s*계약한)\s*(?:고객|업체|거래처|회사|곳)/, '가장 오래된 계약 고객'],
  ['newest', /(?:제일|가장|젤)\s*최근(?:에)?\s*(?:계약한|계약|들어온|생긴)?\s*(?:고객|업체|거래처|회사|곳|계약)/, '가장 최근에 계약한 업체'],
  ['contract', /(?:제일|가장|젤)\s*큰\s*(?:고객|업체|거래처|곳|계약)|계약\s*(?:금액|금|규모)(?:이|가)?\s*(?:제일|가장|젤)\s*(?:큰|많은|높은)|(?:고객|업체|거래처)\s*(?:별\s*)?(?:매출\s*)?(?:순위|랭킹)|매출\s*(?:이|가)?\s*(?:제일|가장|젤)\s*(?:큰|많은)\s*(?:고객|거래처)/, '계약 금액이 큰 업체'],
]

export function rankAsk(t: string): ListAsk | null {
  if (t.length > 30 || !SUPER.test(t) || RANK_NOT.test(t)) return null
  if (!/(어디|어느|누구|뭐야|뭐지|알려|보여|정리|순위|랭킹|\?$|(?:고객|업체|회사|거래처|곳)(?:은|는)?$)/.test(t)) return null
  const hit = RANK_BY.find(([, re]) => re.test(t))
  // '미수금 제일 큰 곳 · 받을 돈 제일 많은 업체' 는 받을 돈 목록이 그대로 받는다(큰 순서로 나온다) — 오래된 순서를 물었을 때만 여기
  if (hit && hit[0] !== 'overdueAge' && /(미수금?|받을\s*돈|못\s*받은|안\s*받은|잔금)/.test(t)) return null
  return hit ? { key: 'rank', by: hit[0], heard: hit[2] } : null
}

/**
 * D-871 '이번 달 계약 몇 건 했어 · 올해 계약한 업체 어디야 · 이번 주 새로 들어온 고객 있어 · 최근에 등록한 업체 어디야' —
 * 계약 칸의 계약일 · 업체를 등록한 날로 그 기간 것만 거른다(새 계산 0 · 전에는 답이 없거나 계약 고객 전체 · 고객 수 전체를 냈다).
 */
const SPAN_WORDS: readonly [ListSpan, RegExp, string][] = [
  ['lastWeek', /(지난\s*주|저번\s*주)/, '지난주'],
  ['week', /(이번\s*주|금주)/, '이번 주'],
  ['lastMonth', /(지난\s*달|저번\s*달|전달)/, '지난달'],
  ['month', /(이번\s*달|이달|금월)/, '이번 달'],
  ['lastYear', /(작년|지난\s*해)/, '작년'],
  ['year', /(올해|금년)/, '올해'],
  ['recent', /(최근|요즘|요새)/, '최근 30일'],
]
const SIGNED_IN =
  /(?:새로\s*|신규\s*)?(?:계약\s*(?:을|를)?\s*(?:한|된|했|맺은|체결한)?\s*(?:업체|고객|곳|회사|거래처|데|건)?|새\s*계약|신규\s*계약)\s*(?:은|는|이|가|을)?\s*(?:몇\s*(?:건|곳|개|군데)|어디|누구|있어|있나|있지|알려|보여|뭐\s*있)|몇\s*(?:건|곳|군데)\s*(?:이나\s*)?계약\s*(?:했|됐|한|된)/
const ADDED_IN =
  /(?:잠재\s*)?(?:고객|업체|거래처)(?:이|가)?\s*(?:몇\s*(?:명|곳|개|군데)(?:이나)?|얼마나)\s*(?:늘었|늘어났|생겼|들어왔)|(?:새(?:로)?\s*(?:들어온|생긴|등록한|등록된|온|받은)?\s*|신규\s*)(?:잠재\s*)?(?:고객|업체|거래처|회사)(?:사)?\s*(?:은|는|이|가|수)?\s*(?:몇\s*(?:곳|군데|개|명|건)|어디|누구|있어|있나|있지|알려|보여|뭐\s*있)|(?:등록한|등록된|추가한|들어온)\s*(?:잠재\s*)?(?:고객|업체|거래처|회사)\s*(?:은|는|이|가)?\s*(?:몇|어디|누구|있어|있나|알려|보여|뭐)/
const SPAN_NOT = /(등록해|추가해|넣어|적어|메모|기록해|미뤄|옮겨|바꿔|고쳐|삭제|지워|문구|문자|카톡|써\s*줘|글|콘텐츠|주제|왜|어떻게|방법|전략|우선\s*순위|열어|화면|끝나|끝난|만료|종료|계약금|목표|제일|가장|젤|상담\s*신청|문의|할까|될까)/

/**
 * D-873 '제조업 고객 몇 곳이야 · 서울에 있는 업체 어디야 · 직원 10명 넘는 업체 · 매출 10억 넘는 업체 · 법인 고객 몇 곳 · 전화번호 없는 업체 어디야' —
 * 회사 정보에 적힌 주소 · 업종 · 직원 수 · 매출 · 빈 칸으로 거르기만(새 계산 0). 전에는 답이 없거나 조건을 버리고 **고객 수 전체**를 냈다.
 */
const SEG_REGION = /(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청|전라|경상)(?:특별자치도|특별자치시|특별시|광역시|도|시)?(?=\s*(?:에|의|쪽|지역|권|소재|\s|업체|고객|회사|거래처))/
const SEG_INDUSTRY =
  /(제조|도소매|도매|소매|건설|서비스|IT|정보통신|소프트웨어|음식점|식당|음식|외식|숙박|운수|물류|운송|부동산|교육|의료|병원|농업|유통|무역|디자인|광고|출판|식품|화장품|기계|전자|금속|화학|섬유|자동차|에너지|바이오|게임|인쇄|가구|환경|미용|학원)(?:업종|업계|업)?\s*(?:분야|쪽)?\s*(?:을|를)?\s*(?:하는\s*|인\s*)?(?:고객|업체|회사|거래처|곳)/i
const SEG_BIZ = /(법인|개인\s*사업자?|개인)\s*(?:인\s*)?(?:고객|업체|회사|거래처)/
const SEG_OP: readonly [SegOp, RegExp][] = [
  ['gte', /^(?:이상|부터)/],
  ['gt', /^(?:넘는|넘은|초과|보다\s*(?:많은|큰)|넘어가는)/],
  ['lte', /^(?:이하|까지)/],
  ['lt', /^(?:미만|안\s*되는|보다\s*(?:적은|작은)|못\s*미치는)/],
]
const SEG_STAFF = /(?:직원|인원|종업원|근로자)\s*(?:수\s*)?(?:이|가)?\s*(\d+)\s*(?:명|인)\s*(이상|부터|넘는|넘은|초과|보다\s*(?:많은|큰)|넘어가는|이하|까지|미만|안\s*되는|보다\s*(?:적은|작은)|못\s*미치는)/
const SEG_REVENUE = /매출\s*(?:액)?\s*(?:이|가)?\s*(\d+(?:\.\d+)?)\s*(억|천만|백만|만)\s*(?:원)?\s*(이상|부터|넘는|넘은|초과|보다\s*(?:많은|큰)|넘어가는|이하|까지|미만|안\s*되는|보다\s*(?:적은|작은)|못\s*미치는)/
const SEG_MISSING_WORDS: readonly [MissingField, RegExp, string][] = [
  ['phone', /(?:전화\s*번호|연락처|휴대폰|핸드폰)/, '전화번호'],
  ['email', /(?:이메일|메일\s*주소|메일)/, '이메일'],
  ['biz', /사업자\s*(?:등록)?\s*번호/, '사업자등록번호'],
  ['address', /주소/, '주소'],
  ['next', /(?:다음\s*)?할\s*일/, '다음 할 일'],
  ['signed', /계약\s*(?:일|날짜)/, '계약일'],
  ['person', /(?:담당자?|대표자?)\s*(?:이름|성함)?/, '대표 · 담당자 이름'],
  ['industry', /업종/, '업종'],
  ['staff', /직원\s*수/, '직원 수'],
]
const SEG_MISSING = /(전화\s*번호|연락처|휴대폰|핸드폰|이메일|메일\s*주소|메일|사업자\s*(?:등록)?\s*번호|주소|(?:다음\s*)?할\s*일|계약\s*(?:일|날짜)|(?:담당자?|대표자?)\s*(?:이름|성함)?|업종|직원\s*수)\s*(?:가|이|을|를|는|은|도)?\s*(?:아직\s*)?(?:없는|안\s*적은|안\s*적힌|안\s*넣은|안\s*들어간|빈|비어\s*있는|비어있는|모르는|빠진)\s*(?:업체|고객|회사|거래처|곳|데)/
/** D-874 업력 — '설립 3년 안 된 업체 · 업력 7년 넘은 업체 · 창업 5년 이내 고객' */
const SEG_YEARS = /(?:업력|설립|창업|개업)\s*(?:한\s*지\s*|된\s*지\s*)?(\d+)\s*년\s*(?:이\s*)?(이상|넘는|넘은|초과|지난|이하|이내|미만|안\s*되는|안\s*된|안\s*지난|안\s*넘은|못\s*된)/
/** D-874 대표 생일 — '이번 달 생일인 대표님 있어 · 다음 달 생일인 고객 누구야 · 이번 주 생일인 대표 있어' */
const SEG_BIRTHDAY = /(이번\s*달|이달|다음\s*달|내달|이번\s*주|금주|오늘|내일)(?:에)?\s*생일\s*(?:인|이신|맞는|맞이하는|있는)?\s*(?:대표(?:님|자)?|고객|업체|사장님?|분|사람)/
const SEG_NOT = /(등록해|추가해|넣어|적어|메모|기록해|미뤄|옮겨|바꿔|고쳐|삭제|지워|문구|문자|카톡|써\s*줘|글|콘텐츠|주제|왜|어떻게|방법|전략|우선\s*순위|열어|화면|공고|지원\s*사업|평균|제일|가장|젤|순위|비교|가는\s*길|날씨|할까|될까|좋을까|추천)/
const SEG_UNIT: Record<string, number> = { 억: 100_000_000, 천만: 10_000_000, 백만: 1_000_000, 만: 10_000 }

/**
 * D-877 조건만 바꿔 묻기 — '제조업 고객 몇 곳이야' ▶ '건설업은?' · '서울에 있는 업체 어디야' ▶ '경기는?' · '직원 10명 넘는 업체' ▶ '20명은?' · '전화번호 없는 업체' ▶ '이메일은?'.
 * 앞 말(lastQ)의 **같은 갈래** 조건을 새 낱말로 바꾼 말을 먼저, 그 갈래가 없으면 그 조건만으로 묻는 말을 준다(읽히는지는 부르는 쪽이 길잡이로 다시 본다).
 */
export function segSwap(lastQ: string, word: string): string[] {
  const w = word.trim()
  const out: string[] = []
  const tail = /(몇\s*(?:곳|군데|개|명)[가-힣]*|어디[가-힣]*|누구[가-힣]*|알려\s*줘|보여\s*줘|있어|있나)\s*\??$/.exec(lastQ)?.[1] ?? '어디야'
  const region = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청|전라|경상)(?:특별자치도|특별자치시|특별시|광역시|도|시|권|\s*지역|\s*쪽)?$/.exec(w)
  if (region) {
    const had = SEG_REGION.exec(lastQ)
    if (had) out.push(lastQ.replace(had[0], region[1]))
    out.push(`${region[1]} 업체 ${tail}`)
  }
  const ind = new RegExp(`^(${SEG_INDUSTRY.source.slice(1, SEG_INDUSTRY.source.indexOf(')'))})(?:업종|업계|업)?$`, 'i').exec(w)
  if (ind) {
    const had = SEG_INDUSTRY.exec(lastQ)
    if (had) out.push(lastQ.replace(had[1], ind[1]))
    out.push(`${/^it$/i.test(ind[1]) ? 'IT' : `${ind[1]}업`} 업체 ${tail}`)
  }
  const biz = /^(법인|개인\s*사업자?)$/.exec(w)
  if (biz) {
    const had = SEG_BIZ.exec(lastQ)
    if (had) out.push(lastQ.replace(had[1], biz[1]))
    out.push(`${biz[1]} 고객 ${tail}`)
  }
  const staff = /^(\d+)\s*(?:명|인)$/.exec(w)
  const hadStaff = SEG_STAFF.exec(lastQ)
  if (staff && hadStaff) out.push(lastQ.replace(hadStaff[0], hadStaff[0].replace(/\d+/, staff[1])))
  const rev = /^(\d+(?:\.\d+)?)\s*(억|천만|백만|만)(?:\s*원)?$/.exec(w)
  const hadRev = SEG_REVENUE.exec(lastQ)
  if (rev && hadRev) out.push(lastQ.replace(hadRev[0], hadRev[0].replace(/\d+(?:\.\d+)?\s*(?:억|천만|백만|만)/, `${rev[1]}${rev[2]}`)))
  const yrs = /^(\d+)\s*년$/.exec(w)
  const hadYrs = SEG_YEARS.exec(lastQ)
  if (yrs && hadYrs) out.push(lastQ.replace(hadYrs[0], hadYrs[0].replace(/\d+/, yrs[1])))
  const hadMiss = SEG_MISSING.exec(lastQ)
  if (hadMiss && SEG_MISSING_WORDS.some(([, re]) => re.test(w))) out.push(lastQ.replace(hadMiss[1], w))
  return [...new Set(out)].filter((x) => x !== lastQ)
}

function segAsk(t: string): ListAsk | null {
  if (SEG_NOT.test(t) || (!WHICH.test(t) && !/^\S+(?:\s+\S+)?\s*생일\s*(?:인|이신)\s*(?:대표(?:님|자)?|사장님?|고객|업체)(?:들)?\s*\??$/.test(t))) return null
  const opOf = (w: string): SegOp => SEG_OP.find(([, re]) => re.test(w))?.[0] ?? 'gte'
  const seg: ListSeg = {}
  const heard: string[] = []
  const miss = SEG_MISSING.exec(t)
  if (miss) {
    const hit = SEG_MISSING_WORDS.find(([, re]) => re.test(miss[1]))
    if (hit) {
      seg.missing = hit[0]
      return { key: 'seg', seg, heard: `${hit[2]}${/[가-힣]$/.test(hit[2]) && (hit[2].charCodeAt(hit[2].length - 1) - 0xac00) % 28 ? '이' : '가'} 없는 업체` }
    }
  }
  const bday = SEG_BIRTHDAY.exec(t)
  if (bday) {
    const when = bday[1].replace(/\s+/g, '')
    seg.birthday = /^(다음달|내달)$/.test(when) ? 'nextMonth' : /^(이번주|금주)$/.test(when) ? 'week' : when === '오늘' ? 'today' : when === '내일' ? 'tomorrow' : 'month'
    return { key: 'seg', seg, heard: `${({ nextMonth: '다음 달', week: '이번 주', today: '오늘', tomorrow: '내일', month: '이번 달' } as const)[seg.birthday]} 대표 생일인 업체` }
  }
  if (!MANY.test(t)) return null
  const region = SEG_REGION.exec(t)
  if (region) {
    seg.region = region[1]
    heard.push(region[1])
  }
  const ind = SEG_INDUSTRY.exec(t)
  if (ind) {
    // '음식점 · 식당' 은 업종 글의 '음식' 으로 찾는다
    const word = /^(음식점|식당)$/.test(ind[1]) ? '음식' : ind[1]
    seg.industry = word
    heard.push(/^it$/i.test(word) ? 'IT' : `${word}업`)
  }
  const biz = SEG_BIZ.exec(t)
  if (biz) {
    seg.biz = biz[1].startsWith('법인') ? 'corporation' : 'individual'
    heard.push(seg.biz === 'corporation' ? '법인' : '개인사업자')
  }
  const staff = SEG_STAFF.exec(t)
  if (staff) {
    seg.staff = { op: opOf(staff[2]), n: Number(staff[1]) }
    heard.push(`직원 ${staff[1]}명 ${staff[2].replace(/\s+/g, ' ')}`)
  }
  const rev = SEG_REVENUE.exec(t)
  if (rev) {
    seg.revenue = { op: opOf(rev[3]), won: Math.round(Number(rev[1]) * (SEG_UNIT[rev[2]] ?? 1)) }
    heard.push(`매출 ${rev[1]}${rev[2]} ${rev[3].replace(/\s+/g, ' ')}`)
  }
  const yrs = SEG_YEARS.exec(t)
  if (yrs) {
    const w = yrs[2].replace(/\s+/g, ' ')
    seg.years = { op: /^(이상)/.test(w) ? 'gte' : /^(넘는|넘은|초과|지난)/.test(w) ? 'gt' : /^(이하|이내)/.test(w) ? 'lte' : 'lt', n: Number(yrs[1]) }
    heard.push(`업력 ${yrs[1]}년 ${w}`)
  }
  if (!heard.length) return null
  return { key: 'seg', seg, heard: `${heard.join(' · ')} 업체` }
}

/**
 * D-885 서류로 여러 업체 묻기 — '유효기간 지난 서류 있는 업체 · 곧 만료되는 서류 뭐 있어 · 이번 달 만료되는 서류 · 납세증명서 다시 받아야 하는 업체 ·
 * 재무제표 안 받은 업체 · 사업자등록증 있는 업체 몇 곳 · 서류 다 받은 업체'. 서류함의 받음 · 유효기간(달력 · 서류함과 같은 계산)으로 거르기만(새 계산 0).
 * 전에는 답이 없거나 '다가오는 마감'(14일 안 · 지난 서류는 빠짐)으로 답했다. 계약 만료 · 재계약은 챙길 고객(care) 그대로.
 */
const DOC_NOUN = /(서류|증명서|확인서|등록증|등본|등기부|명부|재무\s*제표|인증서|신고서|인감|정관|규정|계약서|크레탑|신분증)/
const DOC_WORD = /((?:[가-힣A-Za-z0-9]{1,10}\s?)?(?:증명서|확인서|등록증|등기부\s*등본|등기부|등본|명부|인증서|신고서|인감증명서)|재무\s*제표|주주\s*명부|정관|크레탑|신분증|벤처|이노비즈|메인비즈|연구소|4대\s*보험)/
// D-908 '서류 끝나가는 거 뭐 있어' — 서류 낱말 바로 뒤의 '끝나 가는' 도 만료(예전에는 '잘 나가는 주제' 로 읽혀 마케팅 화면이 열렸다)
const DOC_EXP = /(유효\s*기간|만료|(?:다시|새로)\s*(?:받아야|떼야|발급)|갱신|(?:서류|확인서|증명서|인증서?)\s*(?:이|가|들)?\s*(?:곧\s*)?끝나(?:\s*가|갈)?(?:는|게))/
const DOC_NOT = /(계약|등록해|추가해|넣어|적어|메모|기록해|미뤄|옮겨|바꿔|고쳐|삭제|지워|문구|문자|카톡|써\s*줘|콘텐츠|주제|왜|어떻게|방법|요청해|부탁해|달라고|올려|보내|되는|가능|수\s*있|어디서|어디에서|떼|발급\s*받)/
const RECV = /(받은|올린|넣은|올려\s*(?:둔|놓은)|받아\s*(?:둔|놓은))\s*(?:서류|파일)/
const RECV_WHEN: readonly [DocSpan, RegExp, string][] = [
  ['today', /오늘/, '오늘'],
  ['yesterday', /어제/, '어제'],
  ['lastWeek', /(지난\s*주|저번\s*주)/, '지난주'],
  ['week', /(이번\s*주|금주)/, '이번 주'],
  ['lastMonth', /(지난\s*달|저번\s*달)/, '지난달'],
  ['month', /(이번\s*달|이달|금월)/, '이번 달'],
  ['recent', /(최근|요즘|요새|근래)/, '최근 30일'],
]
export function docListAsk(text: string): ListAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  // '만료되는 · 다시 받아야' 는 될지를 묻는 말 · 발급처를 묻는 말이 아니다
  if (t.length < 5 || t.length > 45 || DOC_NOT.test(t.replace(/(?:다시|새로)\s*(?:받아야|떼야|발급\s*받아야)/g, '').replace(/만료\s*(?:되는|될|되|예정인?)/g, '만료'))) return null
  // D-887 받은 날로 — '이번 주에 받은 서류 뭐야 · 어제 받은 서류 · 최근에 올린 서류 · 이번 달 받은 서류 몇 개'(서류함에 넣은 기록 — 업체 화면 '방금 올린 서류' 와 같은 기록)
  //   전에는 '고객이 올린 서류'(넣기 전 대기 목록)로 답했다. 때를 말하지 않은 '받은 서류 뭐 있어 · 올라온 서류 있어' 는 그 목록 그대로
  {
    const when = RECV_WHEN.find(([, re]) => re.test(t))
    if (when && RECV.test(t) && /(뭐|뭘|무엇|몇\s*(?:개|건|장)|있어|있나|있지|알려|보여|목록|정리해\s*줘)/.test(t) && !/(넣어|옮겨)\s*(?:줘|주세요|줄래)/.test(t)) return { key: 'docq', doc: { q: 'recent', span: when[0] }, heard: `${when[2]} 받은 서류` }
    // D-945 '이번 주에 서류 받은 업체 · 어제 서류 올린 곳' — 같은 기록(줄마다 업체 이름이 있다)
    if (when && /(?:서류|파일)\s*(?:을|를)?\s*(?:받은|올린|넣은|보낸|올려\s*준|보내\s*준)\s*(?:업체|고객|곳|회사|데)/.test(t) && !/(?:안|못)\s*(?:받은|올린|보낸)/.test(t)) return { key: 'docq', doc: { q: 'recent', span: when[0] }, heard: `${when[2]} 받은 서류` }
  }
  const wordHit = DOC_WORD.exec(t)
  const word = wordHit ? wordHit[1].replace(/\s+/g, '').replace(/^(?:지난|만료된|만료되는|있는|없는|받은|안받은|인증)+/, '') : ''
  // 만료 — 서류 · 인증 낱말이 있을 때만('마감 · 기한' 은 다가오는 마감이 그대로)
  if (DOC_EXP.test(t) && (DOC_NOUN.test(t) || /인증|벤처|이노비즈|메인비즈|연구소/.test(t)) && (MANY.test(t) || WHICH.test(t))) {
    const q: DocQuery = /(다시|새로)\s*(?:받아야|떼야|발급)|갱신/.test(t) ? 'renew' : /(지난|지났|만료된|만료됐|끝난|끝났)/.test(t) ? 'expired' : /(다음\s*달|내달)/.test(t) ? 'nextMonth' : /(이번\s*달|이달|금월)/.test(t) ? 'month' : 'soon'
    const label = q === 'expired' ? '유효기간이 지난' : q === 'renew' ? '다시 받아야 하는' : q === 'month' ? '이번 달 만료되는' : q === 'nextMonth' ? '다음 달 만료되는' : '곧 만료되는'
    return { key: 'docq', doc: { q, ...(word && !/^(서류|인증)$/.test(word) ? { word } : {}) }, heard: `${label} ${word && !/^(서류|인증)$/.test(word) ? word : '서류'}` }
  }
  if (!MANY.test(t) || !WHICH.test(t)) return null
  // 서류를 다 받은 업체
  if (/서류\s*(?:를|는|가)?\s*(?:다|모두|전부)\s*(?:받은|들어온|낸|준|온|챙긴|모은|갖춘)|서류\s*(?:가\s*)?(?:완비|다\s*된|끝난)/.test(t)) return { key: 'docq', doc: { q: 'allIn' }, heard: '서류를 다 받은 업체' }
  // 그 서류를 받은 · 없는 업체 — 서류 이름을 말했을 때만('서류 안 받은 업체' 는 서류 덜 받은 업체가 그대로)
  if (wordHit && word.length >= 2 && !/^(벤처|이노비즈|메인비즈|연구소)$/.test(word)) {
    const after = t.slice(wordHit.index + wordHit[0].length)
    if (/^\s*(?:이|가|은|는|을|를|도)?\s*(?:없는|안\s*(?:받은|낸|준|온|들어온|올린|가져온)|못\s*받은|빠진|아직\s*(?:없는|안))/.test(after)) return { key: 'docq', doc: { q: 'lack', word }, heard: `${word} 없는 업체` }
    if (/^\s*(?:이|가|은|는|을|를|도)?\s*(?:있는|받은|낸|준|들어온|올린|가져온|받아\s*둔|챙긴)/.test(after)) return { key: 'docq', doc: { q: 'have', word }, heard: `${word} 받은 업체` }
  }
  return null
}

/**
 * D-885 보유 인증으로 여러 업체 묻기 — '벤처 인증 있는 업체 어디야 · 벤처기업 몇 곳이야 · 연구소 있는 업체 · 이노비즈 받은 업체 · 인증 하나도 없는 업체'.
 * 지원사업 맞추기 · 정책자금 가점과 같은 함수(회사 정보의 보유 인증 · 올린 인증서 · 만료된 것은 뺀다). 될 곳('연구소 되는 업체')은 모듈 목록 · 만료는 서류 묻기.
 */
const CERT_WORDS: readonly [CertName, RegExp][] = [
  ['venture', /벤처/],
  ['innobiz', /이노비즈/],
  ['mainbiz', /메인비즈/],
  ['lab', /연구소|전담\s*부서/],
  ['women', /여성\s*기업/],
]
const CERT_HAVE = /(있는|받은|보유|가진|딴|인증\s*(?:업체|기업|고객)|(?:벤처|이노비즈|메인비즈|여성)\s*기업|(?:업체|고객|회사|기업|곳)\s*(?:이|가|은|는)?\s*(?:어디|누구|몇|알려|보여|목록))/
const CERT_NOT = /(되는|돼\??$|되나|될까|가능|수\s*있|만들|세울|설립|신청|준비|요건|조건|방법|어떻게|왜|만료|유효\s*기간|갱신|확인서|인증서|서류|등록|추가해|넣어|적어|메모|바꿔|지워|문구|문자|써\s*줘|콘텐츠|주제|열어|화면|공고|지원\s*사업|자금|지원금|진행|업무|끝난|하고\s*있)/
/** '만료되는 …' 는 서류 만료 목록(D-885)이 그대로 받는다. */
/** D-1110 곧 다시 신청할 인증 · 특허 연차료 — '연차료 낼 업체 어디야 · 인증 갱신할 고객 누구야 · 벤처 곧 끝나는 업체' */
const KEEP_LIST = /연차료|등록료|(?:인증|벤처|이노비즈|메인비즈|여성\s*기업|직접\s*생산|ISO|아이에스오|특허|상표|확인서)[^?]{0,10}(?:갱신|재확인|다시\s*(?:신청해야|신청할|받아야|받을)|이어\s*(?:갈|가야)|연장할|연장해야|(?:곧|이제)?\s*끝나|챙길|챙겨야)/i
/** 때를 말한 물음('이번 달 …')은 서류 만료 목록이 받는다 · 나머지 다른 길은 keepWords 의 OFF */
const KEEP_LIST_NOT = /(만료된|지난|이번\s*[달주]|다음\s*[달주]|올해|내년)|(?:해|써|적어|넣어|보내)\s*(?:줘|주세요)\s*$/
export function keepListAsk(text: string): ListAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 5 || t.length > 40 || !KEEP_LIST.test(t) || KEEP_LIST_NOT.test(t)) return null
  const topic = keepTopic(t, false)
  if (!topic) return null
  return (MANY.test(t) || /(?:인증|특허)\s*(?:이|가|은|는)?\s*(?:뭐|무엇)|챙(?:길|겨야\s*할)\s*(?:거|것|게|인증|특허)/.test(t)) && WHICH.test(t) ? { key: 'keep', heard: '곧 챙길 인증 · 특허', ...(topic.kinds.length ? { keepKinds: topic.kinds } : { keepRest: true }) } : null
}
export function certListAsk(text: string): ListAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 5 || t.length > 40 || CERT_NOT.test(t)) return null
  if (!(MANY.test(t) || /기업\s*(?:이|가|은|는)?\s*(?:몇|어디|누구)/.test(t)) || !WHICH.test(t)) return null
  const certs = CERT_WORDS.filter(([, re]) => re.test(t)).map(([k]) => k)
  const label = (k: CertName) => (k === 'venture' ? '벤처기업' : k === 'innobiz' ? '이노비즈' : k === 'mainbiz' ? '메인비즈' : k === 'lab' ? '연구소 · 전담부서' : '여성기업')
  // '인증 하나도 없는 업체 · 인증 없는 업체'
  if (!certs.length) return /인증\s*(?:이|은|는|도)?\s*(?:하나도\s*)?(?:없는|안\s*받은|못\s*받은)/.test(t) ? { key: 'cert', cert: { certs: [], have: false }, heard: '보유 인증이 없는 업체' } : null
  const lack = /(없는|안\s*받은|못\s*받은|아닌)\s*(?:업체|고객|회사|기업|곳|데)/.test(t)
  if (!lack && !CERT_HAVE.test(t)) return null
  return { key: 'cert', cert: { certs, have: !lack }, heard: `${certs.map(label).join(' · ')} ${lack ? '없는' : '있는'} 업체` }
}

/**
 * D-878 업무로 여러 업체 묻기 — '정책자금 진행 중인 업체 어디야 · 진행 중인 업무 뭐 있어 · 회신 대기 중인 업무 · 벤처인증 끝난 업체 · 업무 몇 개 진행 중이야'.
 * 업체 화면 › 업무 탭의 칸(상태)으로 거르기만(새 계산 0). 전에는 답이 없거나 **오늘 일정** · **고객 수 전체**를 냈다.
 * 업체 이름을 말하면 그 업체 한 줄(D-875) · 판정('정책자금 되는 업체')은 모듈 목록 · 기간을 말한 '이번 달 끝낸 업무' 는 한 일 돌아보기가 그대로.
 */
const WORK_STATUS: readonly [WorkStatusAsk, RegExp, string][] = [
  ['waiting', /(회신\s*(?:을\s*)?(?:대기|기다리)|답(?:장)?\s*기다리|고객\s*(?:답|회신)\s*(?:을\s*)?기다)/, '고객 회신 대기 중인'],
  ['hold', /보류/, '보류한'],
  ['not_started', /(시작\s*(?:도\s*)?(?:안|못)\s*한|시작\s*전(?:인)?|아직\s*안\s*한|손\s*(?:도\s*)?(?:안|못)\s*댄)/, '시작 전인'],
  ['done', /(끝난|끝낸|완료한|완료된|마친|마무리한|마무리된)/, '완료한'],
  ['doing', /(진행\s*중|진행하는|진행하고\s*있는|하고\s*있는|하는\s*중|맡고\s*있는|진행\s*(?:상황|현황))/, '진행 중인'],
]
const WORK_NOT = /(등록|추가해|넣어|적어|메모|기록해|미뤄|옮겨|바꿔|고쳐|삭제|지워|문구|문자|카톡|써\s*줘|글|콘텐츠|주제|왜|어떻게\s*(?:하|해)|방법|전략|우선\s*순위|부터|먼저|열어|화면|되는|가능|받을\s*수|자격|대상|이번\s*(?:주|달)|지난\s*(?:주|달)|오늘|어제|올해|작년|마감|기한)/

/** 말에 든 업무 이름 — 업무 탭 목록(SERVICES · 직접 만든 항목 포함)의 이름 조각으로 찾는다 */
function serviceWordIn(t: string): string {
  const flat = t.replace(/\s+/g, '')
  for (const m of SERVICES) {
    for (const piece of `${m.shortLabel}·${m.label}`.split(/[·/(),\s]+/)) {
      const w = piece.trim()
      if (w.length >= 2 && !/^(및|추가|기획|개발|신청|출원)$/.test(w) && flat.includes(w)) return w
    }
  }
  return ''
}

/**
 * D-885 서류 · 인증 목록 뒤의 이어 묻기 — '벤처 인증 있는 업체 어디야' ▶ '연구소는? · 이노비즈는?' · '재무제표 안 받은 업체 어디야' ▶ '사업자등록증은?' ·
 * '곧 만료되는 서류 뭐 있어' ▶ '다음 달은? · 지난 건?'. 앞 말의 같은 갈래 낱말만 바꿔 끼운다(읽히는지는 부르는 쪽이 길잡이로 다시 본다).
 */
export function docSwap(lastQ: string, word: string): string[] {
  const w = word.trim()
  const out: string[] = []
  const certRe = /(벤처(?:\s*기업)?|이노비즈|메인비즈|(?:기업\s*)?(?:부설\s*)?연구소|(?:연구\s*개발\s*)?전담\s*부서|여성\s*기업)/
  const hadCert = certRe.exec(lastQ)
  if (hadCert && certRe.test(w)) out.push(lastQ.replace(hadCert[1], w))
  const hadDoc = DOC_WORD.exec(lastQ)
  if (hadDoc && DOC_WORD.test(w) && !certRe.test(w)) out.push(lastQ.replace(hadDoc[1], w))
  // 만료 목록 — 때만 바꿔('다음 달은? · 이번 달은? · 지난 건?')
  if (DOC_EXP.test(lastQ)) {
    const what = hadDoc && !/^(벤처|이노비즈|메인비즈|연구소)$/.test(hadDoc[1]) ? hadDoc[1] : '서류'
    if (/^(다음\s*달|내달|이번\s*달|이달)$/.test(w)) out.push(`${w} 만료되는 ${what} 뭐 있어`)
    if (/^(지난|만료된|끝난)\s*(?:건|것|거|서류)$/.test(w)) out.push(`유효기간 지난 ${what} 있는 업체 어디야`)
    if (/^(곧|임박한)\s*(?:건|것|거|서류)?$/.test(w)) out.push(`곧 만료되는 ${what} 뭐 있어`)
  }
  return [...new Set(out)].filter((x) => x !== lastQ)
}

export function workListAsk(text: string): ListAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 5 || t.length > 40 || WORK_NOT.test(t)) return null
  const service = serviceWordIn(t)
  const saysWork = /업무/.test(t)
  if (!service && !saysWork) return null
  const st = WORK_STATUS.find(([, re]) => re.test(t))
  // 업무 이름만 말하고 '어디까지 했어 · 하는 업체' 처럼 물으면 상태를 가리지 않는다
  const anyAsk = !!service && /(어디까지\s*(?:했|됐|왔|갔|진행)|(?:하는|맡은|진행하는)\s*(?:업체|고객|회사|거래처|곳))/.test(t)
  if (!st && !anyAsk) return null
  if (!/(어디|어느|누구|뭐|무엇|몇|알려|보여|있어|있나|목록|현황|\?$)/.test(t)) return null
  // 대상이 있어야 한다 — 업체들을 묻거나 · 업무를 묻거나 · 업무 이름 + 어디까지
  if (!MANY.test(t) && !saysWork && !anyAsk) return null
  const status: WorkStatusAsk = st ? st[0] : 'any'
  const label = st ? st[2] : ''
  return { key: 'work', work: { ...(service ? { service } : {}), status }, heard: `${service ? `${service} ` : ''}${label ? `${label} ` : ''}업무`.replace(/\s+/g, ' ').trim() }
}

/** 기간 말 하나 — 정해진 낱말(이번 주 · 지난달 …) · 없으면 달 · 분기 · 해 이름('12월 · 작년 12월 · 3분기')과 그날('12월 3일')(D-1081) */
function spanHit(t: string, today: string): { span?: ListSpan; range?: { from: string; to: string }; re: RegExp; word: string } | null {
  const named = today ? namedSpan(t, today) : null
  const hit = SPAN_WORDS.find(([, re]) => re.test(t))
  // '작년 12월 · 올해 3분기' 는 그 해 전체가 아니라 그 달 · 그 분기
  if (hit && !(named && /\d\s*(?:월|분기)|반기/.test(t))) return { span: hit[0], re: hit[1], word: hit[2] }
  if (!named) return null
  const said = /(?:(?:작년|지난\s*해|올해|금년)\s*(?:에\s*)?)?(?:\d{1,2}\s*월|[1-4]\s*분기|(?:이번|지난|저번)\s*분기|(?:이번\s*)?[상하]반기)/.exec(t)?.[0] ?? ''
  return { range: { from: named.from, to: named.to }, re: new RegExp(`(${said.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') || '^$'})`), word: named.label }
}

function spanAsk(t: string, today: string): ListAsk | null {
  if (SPAN_NOT.test(t)) return null
  const hit = spanHit(t, today)
  if (!hit) return null
  const span = [hit.span, hit.re, hit.word] as const
  const when = hit.span ? { span: hit.span } : { range: hit.range }
  // D-947 '이번 달 계약한 업체 · 이번 달 새로 들어온 고객'(말끝 없이 — 기간 + 그 업체들뿐)도 — 전에는 기간을 버리고 계약한 업체 전체가 나왔다
  const bare = (re: RegExp) => re.test(t.replace(new RegExp(`^(?:${span[1].source})(?:에|에는)?\\s*`), '').trim())
  if (SIGNED_IN.test(t) || bare(/^(?:새로\s*|신규\s*)?(?:계약\s*(?:한|된|맺은|체결한)|새\s*계약한|신규\s*계약한)\s*(?:업체|고객|곳|회사|거래처)(?:들)?\s*\??$/)) return { key: 'rank', by: 'signedIn', ...when, heard: `${span[2]} 계약한 업체` }
  if (ADDED_IN.test(t) || bare(/^(?:새(?:로)?\s*(?:들어온|생긴|등록한|등록된|온|받은)|신규|새)\s*(?:잠재\s*)?(?:고객|업체|거래처|회사)(?:사|들)?\s*\??$/)) return { key: 'rank', by: 'addedIn', ...when, heard: `${span[2]} 새로 등록한 업체` }
  return null
}

/**
 * D-951 구독 고객이 마케팅 끝에 묻는 말 — '글 보고 온 고객 몇 명이야 · 스레드 보고 연락 온 곳 · 이번 달 문의 몇 건이야'.
 * 글 · 영상을 보고 온 곳 = 영업 관리 유입 경로가 블로그 · 유튜브 · 인스타 · 스레드 · 상담 링크(마케팅 화면 MkPath 가 세는 값 그대로 · mkPath CONTENT_SOURCES · LINK_SOURCE).
 * '문의' 는 어느 등록이 문의였는지 따로 적지 않으니 그 기간에 등록한 업체 전부 + 그중 글 · 링크로 온 곳 수(한 줄) — 기간을 안 말한 '문의 몇 건' 은 받지 않는다.
 */
const VIA_WORD: readonly [RegExp, string[], string][] = [
  [/스레드/, ['스레드'], '스레드 보고 온 고객'],
  [/인스타/, ['인스타'], '인스타 보고 온 고객'],
  [/유튜브|쇼츠/, ['유튜브'], '유튜브 보고 온 고객'],
  [/블로그/, ['블로그'], '블로그 보고 온 고객'],
  [/(?:상담\s*)?링크/, ['상담 링크'], '상담 링크로 온 고객'],
]
const VIA_CONTENT = ['블로그', '유튜브', '인스타', '스레드', '상담 링크']
const VIA_Q = /(글|영상|게시물|콘텐츠|스레드|인스타|유튜브|쇼츠|릴스|블로그|SNS|에스엔에스|마케팅|홍보|(?:상담\s*)?링크)\s*(?:을|를|만)?\s*(?:보고|통해(?:서)?|타고|으로|로)\s*(?:온|들어온|연락\s*(?:온|준|한)|문의\s*(?:온|한|준)|찾아온|신청한)\s*(?:고객|업체|곳|사람|분|손님|문의|데)(?:들)?\s*(?:은|는|이|가)?\s*(?:몇\s*(?:명|곳|건|개|군데)|어디|누구|있어|있나|있지|알려|보여|뭐\s*있|얼마나)/
const INQ_Q = /^(?:(?:새로\s*)?(?:들어온|온|받은)\s*|새\s*|신규\s*)?(?:고객\s*)?문의\s*(?:가|는|이|를)?\s*(?:몇\s*(?:건|개|곳|명|군데)|얼마나|있어|있었어|있나|들어왔|왔어|왔나|받았)/
function inquiryAsk(t: string, today: string): ListAsk | null {
  if (t.length > 40 || /(등록해|추가해|넣어|적어|기록해|바꿔|고쳐|지워|써\s*줘|만들어|열어|왜|어떻게|방법|늘리|모으)/.test(t)) return null
  const hit = spanHit(t, today)
  const span = hit ? ([hit.span, hit.re, hit.word] as const) : null
  const when = hit ? (hit.span ? { span: hit.span } : { range: hit.range }) : {}
  if (VIA_Q.test(t)) {
    const one = VIA_WORD.find(([re]) => re.test(t.replace(/(?:을|를)?\s*(?:보고|통해|타고).*$/, '')))
    const via = one ? one[1] : VIA_CONTENT
    const what = one ? one[2] : '글 보고 온 고객'
    return { key: 'rank', by: 'addedIn', ...when, via, heard: span ? `${span[2]} ${what}` : what }
  }
  if (!span) return null
  const rest = t.replace(span[1], '').replace(/^\s*(?:에|에는|동안)?\s*/, '').trim()
  if (INQ_Q.test(rest)) return { key: 'rank', by: 'addedIn', ...when, heard: `${span[2]} 새로 등록한 업체` }
  return null
}

/** '고객 몇 곳이야' 앞에 조건(꾸미는 말)이 없는가 — '우리 · 전체 · 지금 · 총' 같은 말만 있으면 조건이 없는 것 */
function plainCount(t: string): boolean {
  const m = COUNT.exec(t)
  if (!m) return false
  const head = t.slice(0, m.index).replace(/(우리|저희|내|전체|모든|모두|전부|총|지금|현재|요즘|오늘|등록된|등록한|관리하는|관리\s*중인|있는|회사|의|은|는|이|가|,)/g, '').replace(/\s+/g, '')
  return head.length === 0
}

/** 그 기간의 끝날 — 못 정하면 읽은 그대로 */
function planSpanEnd(t: string, s: { from: string; to: string }, today: string): string {
  const y = s.from.slice(0, 4)
  const monthEnd = (ym: string): string => `${ym}-${String(new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate()).padStart(2, '0')}`
  const end = /상반기/.test(t)
    ? `${y}-06-30`
    : /하반기/.test(t)
      ? `${y}-12-31`
      : /분기/.test(t)
        ? monthEnd(`${y}-${String(Math.ceil(Number(s.from.slice(5, 7)) / 3) * 3).padStart(2, '0')}`)
        : /\d\s*월|이번\s*달|이달/.test(t)
          ? monthEnd(s.from.slice(0, 7))
          : /이번\s*주/.test(t)
            ? new Date(Date.parse(`${s.from}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10)
            : /올해|금년/.test(t) && s.from <= today
              ? `${y}-12-31`
              : s.to
  return end > s.to ? end : s.to
}

/** D-1107 앞날을 물을 때의 달 — '3월에 뽑을 계획' 은 지난 3월이 아니라 다가오는 3월이다(지난 일 묻기 namedSpan 은 가까운 지난 달로 읽는다) */
function comingSpan(t: string, today: string): { from: string; to: string; label: string } | null {
  const was = namedSpan(t, today)
  if (!was) return null
  // 지난 일 묻기는 오늘까지만 센다 — 앞날은 그 기간 끝까지('올해 채용 예정' 은 12월까지 · '이번 달' 은 말일까지)
  const s = { ...was, to: planSpanEnd(t, was, today) }
  if (s.to >= today || /작년|재작년|지난|20\d\d\s*년/.test(t)) return s
  const up = (d: string) => `${Number(d.slice(0, 4)) + 1}${d.slice(4)}`
  const [from, to] = [up(s.from), up(s.to)]
  if (to < today) return null
  const year = Number(from.slice(0, 4)) - Number(today.slice(0, 4))
  return { from, to, label: `${year === 1 ? '내년 ' : ''}${s.label.replace(/^(?:재?작년|20\d\d년)\s*/, '')}` }
}

/**
 * D-1118 영업 돌아보기를 묻는 말 — 계약 · 영업 · 이탈을 말한 물음만, 말 전체가 그 꼴일 때만.
 * '왜 안 됐어'(모듈 판정을 되묻는 말) · '왜 안 됐는지 세무사한테 물어봐야 돼'(할 일) · '전환율이 뭐야'(뜻) · '어떻게 하면 계약이 잘 될까'(조언)는 대화로.
 */
const LOOK_TIME = '(?:(?:우리|내|요즘|최근|지난|이번|올해|금년|작년|지금까지|전체|석\\s*달|3개월|1년|일\\s*년|(?:\\d{1,2}|지난|이번|저번)\\s*(?:월|달|분기)|지난달|이번\\s*달|[상하]반기)(?:에는|에|의|은|는|간|동안|에서)?\\s*)*'
const LOOK_SHOW = '(?:\\s*(?:좀|다시|한번|한\\s*번))*\\s*(?:알려\\s*줘|보여\\s*줘|말해\\s*줘|정리해\\s*줘|궁금해|볼래)'
const LOOK_WHO = '(?:고객|업체|곳|분|손님)(?:님)?(?:들)?'
const LOOK_WHAT: readonly string[] = [
  // 영업 돌아보기 · 지난달 영업 어땠어 · 영업 분석해 줘
  `영업(?:을|은)?\\s*(?:돌아보기|되돌아보기|돌아봐|되돌아봐|성적표?|분석)(?:을|를|는|은)?(?:\\s*(?:줘|해\\s*줘|어때|어땠어)|${LOOK_SHOW})?`,
  '영업(?:은|이)?\\s*어땠(?:어|지|나)',
  // 계약률 얼마야
  `(?:계약률|계약\\s*전환율|계약\\s*성사율|성사율)(?:이|은|는)?\\s*(?:(?:얼마|몇)\\s*(?:%|퍼센트|프로)?\\s*(?:야|나\\s*돼|쯤\\s*돼|정도\\s*돼|정도야)?|어때|어땠어|어떻게\\s*돼)?(?:${LOOK_SHOW})?`,
  // 왜 계약이 안 됐지 · 계약이 왜 이렇게 안 됐어
  `(?:왜\\s*(?:이렇게\\s*|자꾸\\s*)?(?:계약|영업)(?:이|을|은)?|(?:계약|영업)(?:이|을|은)?\\s*왜)\\s*(?:이렇게\\s*|자꾸\\s*)?(?:안|못)\\s*(?:됐|된|되었|되|돼|했|하)(?:어|지|나|니|을까|는지|던\\s*거야|던\\s*걸까|\\s*거야|\\s*걸까|는\\s*거야|는\\s*걸까)?(?:${LOOK_SHOW})?`,
  // 계약 안 된 까닭 · 이탈 까닭 알려 줘 · 놓친 고객들 이유가 뭐야
  `(?:계약(?:이)?\\s*안\\s*된|이탈한?|보류한?|놓친|떠난)\\s*(?:${LOOK_WHO})?(?:의)?\\s*(?:까닭|이유)(?:이|가|은|는|를|을)?(?:\\s*(?:뭐야|뭐였어|뭐지|뭘까)|${LOOK_SHOW})?`,
  // 안 된 까닭 모아 줘 — '모아' 달라고 했거나 누구인지 말한 것만(모듈 판정을 되묻는 '안 된 이유가 뭐야' 는 대화로)
  `안\\s*된\\s*(?:${LOOK_WHO}(?:의)?\\s*(?:까닭|이유)(?:이|가|은|는|를|을)?(?:\\s*(?:뭐야|뭐였어|뭐지)|${LOOK_SHOW})?|(?:까닭|이유)(?:를|을)?\\s*모아\\s*줘)`,
  // 어디서 온 고객이 계약 많이 했어
  `(?:어디서|어디로|어떤\\s*경로로)\\s*(?:온|들어온|오신)\\s*${LOOK_WHO}(?:이|가|은|는)?\\s*(?:제일\\s*|가장\\s*|많이\\s*|잘\\s*)*계약(?:을|이)?\\s*(?:제일\\s*|가장\\s*|많이\\s*|잘\\s*)*(?:했|됐|하|되|돼)(?:어|지|나|는지|니)?(?:${LOOK_SHOW})?`,
  // 계약까지 보통 며칠 걸려
  '계약까지\\s*(?:보통\\s*|평균\\s*)?(?:며칠|몇\\s*(?:일|주|달)|얼마나)(?:이나|쯤)?\\s*걸(?:려|렸어|리나|리지|려요)',
  // 만난 고객 중 몇 명이 계약했어
  `(?:만난|새로\\s*온|제안한)\\s*${LOOK_WHO}\\s*(?:중에서?|가운데|중)?\\s*(?:몇\\s*(?:명|곳|군데|분)|얼마나)(?:이|가)?\\s*계약(?:을|이)?\\s*(?:했|됐)(?:어|지|나)`,
]
const LOOK_Q = new RegExp(`^(${LOOK_TIME})(?:${LOOK_WHAT.join('|')})\\s*[?.!~]*$`)
/** D-1129 무슨 일로 벌었나 — 말 전체가 그 꼴일 때만('어떤 일이 돈이 될까' 같은 조언은 대화로) */
const EARN_WHAT: readonly string[] = [
  `(?:무슨|어떤|어느)\\s*(?:일|업무|상품|컨설팅|서비스)(?:으로|로|에서|이|가|을)?\\s*(?:제일\\s*|가장\\s*|많이\\s*|얼마나\\s*)*(?:벌었|번|돈을?\\s*(?:제일\\s*|가장\\s*|많이\\s*)*벌었|돈이\\s*(?:제일\\s*|가장\\s*|많이\\s*)*(?:됐|되었|됬))(?:어|지|나|는지|니|\\s*거야|\\s*걸까)?(?:${LOOK_SHOW})?`,
  `(?:일|업무|상품|서비스)\\s*(?:마다|별로|별)\\s*(?:매출|(?:얼마(?:씩|나)?\\s*)?(?:벌었|번))(?:이|을|은|어|지|나|는지)?\\s*(?:얼마야|얼마였어|어때|어땠어)?(?:${LOOK_SHOW})?`,
  `매출(?:을|은)?\\s*(?:일|업무|상품|서비스)\\s*(?:마다|별로)(?:\\s*(?:나눠|봐))?(?:${LOOK_SHOW})?`,
  '무슨\\s*일로\\s*벌었나(?:\\s*(?:보기|열어\\s*줘|보여\\s*줘))?',
]
const EARN_Q = new RegExp(`^(${LOOK_TIME})(?:(?:내가|나는?|우리(?:가|는)?)\\s*)?(?:${EARN_WHAT.join('|')})\\s*[?.!~]*$`)
function lookAsk(t: string, today: string): ListAsk | null {
  const earn = EARN_Q.exec(t)
  const m = earn ?? LOOK_Q.exec(t)
  if (!m) return null
  const time = m[1].trim()
  const heard = earn ? '무슨 일로 벌었나' : '영업 돌아보기'
  if (earn) {
    if (/지금까지|전체/.test(time)) return { key: 'earn', look: 'all', heard }
    const bare = time.replace(/우리|내|요즘|최근|1\s*년|일\s*년|에는|에서|에|의|은|는|간|동안|\s/g, '')
    if (!bare) return { key: 'earn', look: 'year', heard }
    if (!today) return null
    const span = namedSpan(time, today) ?? (/^(?:올해|금년)$/.test(bare) ? { from: `${today.slice(0, 4)}-01-01`, to: today, label: '올해' } : /^이번달$/.test(bare) ? { from: `${today.slice(0, 7)}-01`, to: today, label: '이번 달' } : null)
    return span ? { key: 'earn', look: 'year', range: { from: span.from, to: span.to }, lookLabel: span.label, heard } : null
  }
  if (/지금까지|전체/.test(time)) return { key: 'look', look: 'all', heard }
  if (/1\s*년|일\s*년/.test(time)) return { key: 'look', look: 'year', heard }
  const plain = time.replace(/우리|내|요즘|최근|석\s*달|3개월|에는|에서|에|의|은|는|간|동안|\s/g, '')
  if (!plain) return { key: 'look', look: 'q', heard }
  if (!today) return null
  // 기간을 말했으면 그 기간만 — 못 읽거나 아직 안 온 때면 답하지 않는다
  const span = namedSpan(time, today) ?? (/^(?:올해|금년)$/.test(plain) ? { from: `${today.slice(0, 4)}-01-01`, to: today, label: '올해' } : /^이번달$/.test(plain) ? { from: `${today.slice(0, 7)}-01`, to: today, label: '이번 달' } : null)
  return span ? { key: 'look', look: 'q', range: { from: span.from, to: span.to }, lookLabel: span.label, heard } : null
}

export function listAsk(text: string, today = ''): ListAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 5 || t.length > 50) return null
  const look = lookAsk(t, today)
  if (look) return look
  const took = spanOfWorkAsk(t)
  if (took) return { key: 'span', spanAsk: took, heard: took.name }
  // D-951 '글 보고 온 고객 몇 명이야 · 이번 달 문의 몇 건이야' — 업체를 등록한 날 · 유입 경로로(마케팅 화면 '글을 보고 온 곳' 과 같은 값 · 아래 SPAN_NOT 이 '글 · 문의' 를 막기 전에)
  const inq = inquiryAsk(t, today)
  if (inq) return inq
  // D-871 기간에 계약한 · 새로 등록한 업체('등록한' 은 시키는 말이 아니다 — 아래 NOT 보다 먼저)
  const span = spanAsk(t, today)
  if (span) return span
  // D-873 조건으로 업체 찾기 — 조건을 버리고 고객 수 전체를 내기 전에
  // D-885 서류 · 인증으로 묻는 말 — 조건을 버리고 '다가오는 마감' · 고객 수 전체를 내기 전에
  // 서류 만료 목록보다 먼저 — 회사 정보 칸에만 적힌 인증 · 연차료까지 본다
  const keep = keepListAsk(t)
  if (keep) return keep
  const docq = docListAsk(t)
  if (docq) return docq
  const cert = certListAsk(t)
  if (cert) return cert
  const seg = segAsk(t)
  if (seg) return seg
  if (NOT.test(t)) return null
  if (SALES.test(t)) return { key: 'sales', heard: '영업 현황' }
  // D-868 순위 · 최고 — '제일 최근에 계약한 업체' 가 계약 완료 목록으로만 읽히기 전에
  const rank = rankAsk(t)
  if (rank) return rank
  const stage = STAGE_WORDS.find(([, re]) => re.test(t))
  // 영업 단계 — '2차 미팅 단계 업체 어디야' · '보류한 곳 알려 줘'(잠재고객 · 계약 고객 수는 아래 count 로)
  // D-952 '오래 머문 잠재고객 · 2차 미팅 단계에 오래 있는 곳' — 영업 보드 '오래 머묾'(같은 날 수)인 곳만
  if (stage && stage[0] !== 'contracted' && /(오래\s*(?:머문|머무는|머물러|있는|된|걸린|멈춘)|(?:멈춘|정체된|안\s*움직이는|진척\s*없는|진전\s*없는))/.test(t)) return { key: 'stage', stage: stage[0], stale: true, heard: `${SALES_STAGE_LABEL[stage[0]]} 단계에 오래 머문 업체` }
  if (stage && stage[0] !== 'lead' && stage[0] !== 'contracted' && MANY.test(t) && WHICH.test(t)) return { key: 'stage', stage: stage[0], heard: `${SALES_STAGE_LABEL[stage[0]]} 단계 업체` }
  // D-880 조건이 붙은 '… 업체 몇 곳이야'('서류 덜 받은 업체 몇 곳 · 미수금 있는 업체 몇 곳 · 주주명부 있는 업체 몇 곳')는 고객 수 전체가 아니다 —
  //   전에는 조건을 버리고 전체 수를 냈다. 꾸미는 말이 없을 때만 고객 수 · 있으면 아래 조건 목록(제목에 n곳)으로 · 모르는 조건이면 받지 않는다(대화로)
  if (COUNT.test(t) && plainCount(t)) return { key: 'count', heard: '고객 수' }
  // D-786 기한 — '놓치면 끝나는 기한 뭐 있어' · '이번 주 마감 알려 줘'(할 일 · 일정을 묻는 말은 일정 묻기가 먼저 받는다)
  // D-950 '이번 달 만료되는 서류'(말끝 없이) — 서류 만료 목록(D-885)이지 기한 전체가 아니다
  if (/만료/.test(t) && /서류/.test(t) && !/(?:마감|기한)/.test(t)) {
    const docq2 = docListAsk(`${t.replace(/[?.!~\s]+$/, '')} 있어`)
    if (docq2) return docq2
  }
  if (DEADLINE.test(t) && !/(재계약|계약\s*(?:기간|만료|종료)|할\s*일|할일|일정)/.test(t)) return { key: 'deadline', heard: '다가오는 마감 · 기한' }
  // D-1072 '다음 약속 안 잡은 업체 어디야 · 놓친 후속 연락 있어' — 주간 돌아보기의 '이야기했는데 다음이 비어 있는 곳'
  if (LOOSE.test(t) && !/(?:잡아|넣어|정해|적어)\s*(?:줘|둬)/.test(t)) return { key: 'care', care: 'loose', heard: '이야기했는데 다음이 비어 있는 곳' }
  // D-1026 잠재고객 · 상담 · 제안을 말한 '연락 끊긴 …' 은 계약 고객 목록이 아니라 계약 전 업체 목록('제안하고 연락 없는 업체 어디야' 에 계약 고객을 답했다)
  if (LEAD_QUIET.test(t) && (WHICH.test(t) || /(?:업체|고객|회사|곳)(?:들)?\s*\??$/.test(t))) return { key: 'care', care: 'again', heard: '다시 연락할 잠재고객' }
  // D-940 '요즘 연락 없는 고객 · 연락 뜸한 업체'(묻는 말끝 없이 이름만 말해도) — 오래 조용한 계약 고객 목록
  if (/^(?:요즘\s*|최근\s*|한동안\s*|오래\s*)?연락\s*(?:이\s*)?(?:없는|뜸한|끊긴|안\s*한|못\s*한)\s*(?:계약\s*)?(?:고객|업체|거래처|회사)(?:들|사)?\s*(?:은|는)?\s*(?:누구(?:야)?|어디(?:야)?|있어|있나|알려\s*줘|보여\s*줘|뭐\s*있어)?\s*\??$/.test(t)) return { key: 'care', care: 'quiet', heard: '오래 조용한 계약 고객' }
  if (!MANY.test(t) || !WHICH.test(t)) return null
  const hit = CRITERIA.find(([, re]) => re.test(t))
  if (hit) return { key: hit[0], heard: hit[2] }
  // D-786 챙길 계약 고객 — 오늘 화면 '안부 챙길 계약 고객' 칸과 같은 목록
  if (CARE.test(t)) {
    const care = /재계약|계약\s*(?:이\s*)?(?:끝나|만료|종료)/.test(t) ? 'renewal' : /주년/.test(t) ? 'anniversary' : /(오래|조용|연락\s*(?:이\s*)?(?:안|못|뜸|끊|없))/.test(t) ? 'quiet' : undefined
    return { key: 'care', ...(care ? { care } : {}), heard: care === 'renewal' ? '재계약을 챙길 업체' : care === 'anniversary' ? '계약 1주년이 가까운 업체' : care === 'quiet' ? '오래 조용한 계약 고객' : '챙길 계약 고객' }
  }
  // D-1080 '신청 준비 중인 업체 어디야 · 정책자금 접수하고 기다리는 곳 · 심사 중인 업체' — 신청 건의 상태로 거르기만
  const apply = /신청\s*(?:을\s*)?준비\s*(?:중|하는|하고\s*있는)/.test(t) ? 'preparing' : /(?:접수|신청)\s*(?:을\s*)?(?:하고|해\s*놓고|해서|한\s*뒤)\s*(?:결과\s*(?:를\s*)?)?기다리|(?:심사|결과)\s*(?:를\s*)?(?:중인|받는\s*중|받고\s*있는|기다리|대기)/.test(t) ? 'waiting' : ''
  if (apply) {
    const of = /소진공|소상공인|성장\s*촉진/.test(t) ? 'semas' : /중진공|벤처\s*기업\s*진흥/.test(t) ? 'kosme' : /정책\s*자금|융자|대출/.test(t) ? 'fund' : /지원\s*사업|공고/.test(t) ? 'grant' : ''
    const what = of === 'semas' ? '소상공인 자금 ' : of === 'kosme' ? '중진공 ' : of === 'fund' ? '정책자금 ' : of === 'grant' ? '지원사업 ' : ''
    return { key: 'apply', apply: { at: apply, of }, heard: `${what}${apply === 'preparing' ? '신청을 준비 중인' : '결과를 기다리는'} 업체` }
  }
  // D-1107 '채용 계획 있는 업체 어디야 · 사람 뽑는다는 고객 누구야 · 정규직 전환 계획 있는 곳' — 업체에 적어 둔 계획만('청년 뽑으면 되는 업체' 는 고용지원금 판정 그대로)
  // 없는 · 안 물어본 업체, 다른 조건을 겹친 말('… 중에 고용지원금 되는 업체'), 문구 · 전화 · 할 일 이야기는 이 목록이 아니다
  if (
    /(?:채용|충원|정규직\s*전환|육아\s*휴직|육휴)\s*(?:할\s*)?(?:계획|예정)|(?:직원|사람|청년|인원)(?:을|를)?\s*(?:새로\s*|더\s*)?뽑(?:는다는|는다고|으신다는|으신다고|을\s*(?:계획|예정))/.test(t) &&
    !/없는|없다|안\s*(?:물어|한|하는|뽑)|못|아직|물어볼|중에서?\s|(?<=업체|고객|곳)\s*중\s|문구|문자|카톡|보낼|말해|전화|얼마|서류|미수|할\s*일|라고\s*(?:내일|모레|오늘|\d)/.test(t)
  ) {
    const timed = /\d\s*월|이번|다음|내년|올해|내달|담달|분기|반기|요즘|최근/.test(t)
    const span = timed && today ? comingSpan(t, today) : null
    if (timed && !span) return null
    const hire: HirePlanKind | '' = /정규직/.test(t) ? 'convert' : /육아\s*휴직|육휴/.test(t) ? 'leave' : /청년/.test(t) ? 'youth' : ''
    const lead = /잠재\s*고객|계약\s*전/.test(t)
    return {
      key: 'hire',
      hire,
      ...(span ? { hireIn: span } : {}),
      ...(lead ? { hireLead: true as const } : {}),
      heard: `${span ? `${span.label} ` : ''}${hire === 'convert' ? '정규직 전환' : hire === 'leave' ? '육아휴직' : hire === 'youth' ? '청년 채용' : '채용'} 계획이 적힌 ${lead ? '잠재고객' : '업체'}`,
    }
  }
  // '중진공 신청할 수 있는 업체 어디야 · 중진공 올해 다시 낼 수 있는 곳' — [중진공 공고] › 내 업체와 같은 목록(정책자금 전체 판정이 아니라 올해 공고에 대어 본 것)
  if (/중진공|중소\s*벤처\s*기업\s*진흥/.test(t) && (MODULE_FIT.test(t) || /신청|다시\s*(?:낼|넣)|떨어/.test(t))) return { key: 'module', modules: ['policy-funding'], kosme: /다시|떨어/.test(t) ? 'again' : 'open', heard: /다시|떨어/.test(t) ? '올해 중진공에 다시 낼 수 있는 업체' : '올해 중진공에 신청할 업체' }
  // '소진공 신청할 수 있는 업체 어디야 · 소상공인 정책자금 되는 곳' — 같은 화면의 소상공인 쪽 목록
  if (/소진공|소상공인\s*(?:시장\s*진흥|정책\s*자금|자금|대출)|성장\s*촉진\s*자금|신용\s*취약/.test(t) && (MODULE_FIT.test(t) || /신청/.test(t))) return { key: 'module', modules: ['policy-funding'], kosme: 'semas', heard: '올해 소상공인 자금에 신청할 업체' }
  const modules = [...new Set(intentsOf(t).flatMap((k) => INTENT_MODULES[k] ?? []))]
  // D-860 사정을 말하며 제도를 묻는 말('직원 10명인데 받을 수 있는 지원금 뭐 있어')은 업체 목록을 묻는 말이 아니다 — 업체 · 고객 · 어디 · 누구를 말했을 때만
  if (modules.length && MODULE_FIT.test(t) && (/(업체|고객|거래처|회사|곳|어디|누구|누가|몇\s*(?:곳|군데|개))/.test(t) || !/(인데|이면|라면|\d+\s*(?:명|억|만|년))/.test(t))) return { key: 'module', modules, heard: `${modules.map((m) => MODULE_LABEL[m] ?? m).join(' · ')} 되는 업체` }
  if (stage) return { key: 'stage', stage: stage[0], heard: `${SALES_STAGE_LABEL[stage[0]]} 업체` }
  return null
}
