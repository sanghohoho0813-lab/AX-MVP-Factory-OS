/**
 * D-767 말로 업체 묻기 — 대표(2026-12-08 최종 목표): "말 한 마디로 … 알아서 맞는 모듈을 돌려 결과를."
 *
 *  판정 한 장(verdict) — "○○ 정책자금 돼?" · "○○ 연구소 만들 수 있어?" · "○○ 뭐부터 제안해?"
 *     → 맞춤 추천 카드 · 모듈 화면과 같은 판정 줄(buildInsights — D-618 판정은 한 곳). 새로 판정하지 않는다.
 *  업체 한 줄(info) — "○○ 전화번호" · "○○ 대표 누구야" · "○○ 서류 뭐 남았어" · "○○ 다음 약속 언제야" · "○○ 받을 돈 얼마야"
 *     → 업체 기록 그대로(서류는 요청한 서류 · 업무에 필요한 서류, 돈은 수금 탭과 같은 계산 moneyPlanOf).
 *
 * 규칙 계산이다(AI 아님). 업체 한 줄에는 사람 이름 · 전화가 들어가므로 AI 에 보내지 않는다(aiText 없음 · 머리 글에도 안 씀).
 * 전문 모듈 판정은 고객 계정(기본 OS)에 닫는다(길잡이가 막는다 — D-563).
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { MET_DAYS, metList } from '../metLetter'
import { isGrantApp, isGrantBookmark, serviceStateOf } from '../../types/clientOps'
import { applyRunText, applyStage } from '../grants/grantApply'
import { sayName } from '../sayName'
import { josa } from '../../lib/josa'
import { pickLine } from '../../lib/askPicks'
import { SERVICES, SERVICE_STATUS_LABEL, isServiceTouched } from '../../content/clientOpsCatalog'
import { clientOpsProgress, documentStatus, documentsWithExpiry } from '../clientOpsAlerts'
import { allDocumentMetas } from '../clientOpsDocuments'
import { askedWhen } from '../docRequests'
import { stepCount } from '../workStepsCore'
import { certExpiries, certLatestUntil, credentialsOf } from '../grants/grantProfile'
import { ventureWorkDoneOf, ventureWorkPendingOn } from '../../certification/core/ventureWork'
import { localDateOf } from '../../lib/appClock'
import { CERT_LABEL, certsFromText, type CertKey } from '../grants/grantMatch'
import { docsNamed } from './tickRun'
import { pendingDocs } from '../goalProgress'
import { contractEndText } from '../contractRenewal'
import { formatWon } from '../customerFacts'
import { clientFacts } from '../../tools/shared/clientPrefill'
import { moneyPlanOf } from '../feeStatus'
import { daysInStage, freshStop, salesStageLabelOf } from '../salesPipeline'
import { stopText } from '../stopWhy'
import { findClients, intentsOf, INTENT_MODULES, normName, type NamedClient } from '../homeAsk/homeAsk'
import { docRequestText } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import type { NoticeKind, OutboundNotice } from '../outbound'
import { noticeSays } from '../noticeShape'
import type { Insight } from '../clientInsights'
import { INSIGHT_TONE_LABEL as TONE_LABEL } from '../insightLabels'
import { KEEP_RULES, isKeepDoc, keepDues, keepUnknown, keepWhen, type KeepKind } from '../keepRights'
import { keepTopic } from './keepWords'
import type { CommandResult, CommandRow } from './types'
import { won } from './types'

export type ClientField = 'person' | 'phone' | 'biz' | 'corp' | 'work' | 'finance' | 'biztype' | 'birth' | 'address' | 'next' | 'docs' | 'docexp' | 'certs' | 'money' | 'contract' | 'staff' | 'revenue' | 'founded' | 'industry' | 'email' | 'stage' | 'sales' | 'why'

/** 그 업체가 왜 멈췄는지 묻는 말 — 말 끝까지 그 꼴일 때만 */
const WHY_STOP = /(?:왜\s*(?:이렇게\s*)?(?:계약(?:이|을)?\s*)?(?:안|못)\s*(?:됐|된|했|한|하신|하겠|하기로\s*(?:했|하셨))(?:어|지|나|을까|대|다고|는지|더라)(?:요)?|왜\s*(?:이탈|보류|멈췄|떠났)(?:했|됐|이)?(?:어|지|나|야|을까)?(?:요)?|계약(?:이|을)?\s*왜\s*(?:안|못)\s*(?:됐|했)(?:어|지|나|을까)(?:요)?|(?:이탈|보류|멈춘|계약\s*안\s*된|안\s*한)\s*(?:한\s*)?(?:까닭|이유)(?:이|가|은|는|를|을)?\s*(?:뭐야|뭐였어|뭐였지|뭐지|알려\s*줘|보여\s*줘)?)\s*[?.!~]*$/

/** '왜' 앞에 있어도 되는 말 — 업체 이름 · 가리키는 말 · 계약 이야기 */
const WHY_LEAD = /^(?:근데|그런데|그래서|결국|도대체|대체|혹시|아니|참|그때|지난번에?|저번에?|이번에?|마지막에?|예전에?|처음에?|작년에?|전에|우리랑|나랑|저희랑|그|이|저|그거|그건|그게|거기|여기|업체|회사|고객|고객님|대표님|사장님|곳|건|계약|제안|견적|상담)(?:이|가|은|는|을|를|도|에서|랑)?$/
/** 그 업체와의 계약이 멈춘 까닭을 묻는 말인가 — '○○ 특허 왜 안 됐어 · 입금 왜 안 됐어' 처럼 다른 일을 물은 것은 아니다 */
function whyStopped(t: string, names: readonly string[]): boolean {
  const at = WHY_STOP.exec(t)
  if (!at) return false
  return t
    .slice(0, at.index)
    .split(/[\s,]+/)
    .filter(Boolean)
    .every((w) => {
      const bare = normName(w.replace(/(?:이|가|은|는|이랑|랑|하고|과|와|도|에서|쪽)$/, ''))
      return WHY_LEAD.test(w) || (bare.length >= 2 && names.some((n) => n.includes(bare) || n.includes(normName(w))))
    })
}

export type ClientAsk =
  | { kind: 'verdict'; clientId: string; /** 물어본 모듈 키 — 비면 먼저 제안할 것(위에서 셋) */ modules: string[]; heard: string }
  | { kind: 'info'; clientId: string; fields: ClientField[]; heard: string; /** D-1063 일이 어디까지 됐는지 물은 말 — 한눈에 한 장 맨 위에 업무 상태 */ progress?: true; /** D-830 업체 이름만 말한 것 — 찾기 · 다른 대화창은 가로채지 않는다(오늘 대화창 · AI 비서만 한 장) */ bare?: true; /** D-875 업무 진행을 물은 말(어느 업무인지 낱말을 찾는다) */ said?: string }
  /** D-773 보낼 문구 — '○○ 약속 안내 문구 줘' · '○○ 서류 요청 문구 만들어 줘'(보낼 안내 판과 같은 글 · 보내는 것은 사람이) */
  | { kind: 'text'; clientId: string; /** 물어본 안내 종류 — 비면 그 업체에 보낼 것 전부 */ kinds: NoticeKind[]; heard: string }

/** D-773 보낼 문구를 달라는 말 */
const TEXT_WORD = /(문구|문자|카톡|메시지|멘트|안내\s*글)/
const TEXT_DO = /(줘|주세요|보여|알려|뭐|복사|만들어|써|작성|뽑아|있어|(?:문구|문자|카톡|메시지|멘트)\s*$)/
/** 정해진 안내가 아니라 새로 써야 하는 글(감사 · 축하 · 견적 …)은 AI 가 쓴다 */
const TEXT_FREE = /(감사|축하|사과|거절|견적|제안서|소개|홍보|후기|명절|새해|추석|설날|답장|위로|안부)/
/** D-1134 '만난 뒤 글 · 미팅 후 문자' */
const MET_LETTER = /(?:만난|미팅|방문|상담|통화)\s*(?:한\s*)?(?:뒤|후|다음)에?\s*(?:보낼\s*)?(?:글|문자|문구|인사|카톡)/
/** D-1139 받았다는 답 — '입금 확인 문자 · 입금 확인 안내 · 돈 받았다고 문자'('입금 확인해 달라는 문자' 는 부탁이다) */
const PAID_LETTER = /(?:입금|송금|돈|대금|계약금|중도금|잔금|자문료|기장료|성공\s*보수|비용)\s*(?:을|를|이|은|는)?\s*(?:잘\s*)?(?:확인(?!\s*(?:해|부탁|요청|바라))|받았다|들어왔다|들어온)\S*\s*(?:안내\s*)?(?:보낼\s*)?(?:글|문자|문구|인사|카톡|메시지|답장|안내)/
/** 말한 낱말 → 안내 종류(보낼 문구 D-773 · 말로 [보냈어요] D-797 이 같이 쓴다) */
export const TEXT_KINDS: readonly [NoticeKind[], RegExp, string][] = [
  [['apply'], /신청\s*(?:하는\s*)?(?:날|일)\s*(?:안내|알림|문자|문구|카톡)|접수일?\s*(?:안내|문자|문구|카톡)/, '신청하는 날 안내'],
  // D-1134 '○○ 만난 뒤 글 줘 · 미팅 후 문자' — '미팅 안내' 보다 먼저
  [['met'], MET_LETTER, '만난 뒤 인사'],
  [['meet'], /약속|미팅|방문|상담\s*(?:일정|안내)|일정\s*안내/, '약속 안내'],
  [['docs', 'got'], /서류/, '서류'],
  // D-1139 '○○ 입금 확인 문자 줘' — 받았다는 답(다른 글에 얹혀 나갈 때도 있다 · `noticeSays`)
  [['paid'], PAID_LETTER, '입금 확인'],
  [['fee'], /입금|잔금|계약금|성공\s*보수|수금|미수|청구|돈/, '입금 안내'],
  [['thanks'], /감사\s*(?:인사|문자|문구|카톡|안내|메시지)/, '감사 인사'],
  [['review'], /후기\s*(?:를\s*)?(?:부탁|요청)/, '후기 부탁'],
  [['refer'], /소개\s*(?:를\s*)?(?:부탁|요청)/, '소개 부탁'],
  [['start'], /계약\s*(?:첫\s*)?(?:안내|인사)|첫\s*안내|시작\s*안내/, '계약 첫 안내'],
  [['hello'], /첫\s*인사|(?<!감사\s?)인사/, '첫 인사'],
  [['done'], /(?:완료|마무리)\s*(?:안내|문자|문구|알림)/, '완료 안내'],
  [['reply'], /회신\s*(?:부탁|요청|독촉|안내|문자|문구)/, '회신 부탁'],
  [['again'], /다시\s*연락|재연락|재접촉/, '다시 연락'],
]
/** 그 말이 가리키는 안내 — '미팅 후 문자' 는 만난 뒤 글이지 약속 안내가 아니다 */
export const textKindsIn = (t: string): (typeof TEXT_KINDS)[number][] => {
  const hit = TEXT_KINDS.filter(([, re]) => re.test(t))
  const no: NoticeKind[] = [...(hit.some(([k]) => k.includes('met')) ? (['meet'] as const) : []), ...(hit.some(([k]) => k.includes('paid')) ? (['fee'] as const) : [])]
  return hit.filter(([k]) => !no.includes(k[0]))
}

/** 쓰는 말 · 다른 길잡이의 말 — 여기서는 받지 않는다 */
const NOT_ASK = /((?<!사업자\s?)등록(?!\s?(?:증|번호))|추가해|넣어|적어|메모해|기록해|남겨|미뤄|옮겨|완료|열어|열기|켜\s*줘|보여\s*줘|써\s*줘|만들어(?!진|졌)|작성|뽑아|바꿔|바꾸|고쳐|수정|변경|삭제|지워)/
/** 미팅 준비 · 말하기처럼 풀어 써야 하는 물음은 대화(AI · 규칙 정리)가 답한다 */
const TALKY = /(미팅|준비|대본|어떻게\s*(?:말|제안|진행|하면|설명)|왜|이유|차이|비교|전략|순서|방법)/
/** 들은 말 · 정한 일을 전하는 말('잔금 다음 주에 준대' · '…하기로 했어')은 물음이 아니다 — 대화가 받아 적는다(D-502 말한 업체 사정) */
const HEARSAY = /(?:[준한온간된있없했판산쓴낸줬]대(?:요)?|[었았였겠]대(?:요)?|(?:이|아니)래(?:요)?|(?<!뭐|뭐였|얼마|얼마였|언제|언제였|누구|누구였|어디|어디였|몇\s?[가-힣]?)더라(?:고요?)?|던데(?:요)?|다네(?:요)?|답니다|기로\s*했[가-힣]*|하기로\s*함|할\s*예정[가-힣]*|[다라]고\s*(?:해|했|함|하더라|하네|하던데)[가-힣]*)\s*[.!~]*$/
const FIELD_WORDS: readonly [ClientField, RegExp, string][] = [
  ['phone', /(전화\s*번호|연락처|휴대폰|핸드폰|폰\s*번호|(?<!사업자\s?)(?<!등록\s?)(?<!법인\s?)(?<!팩스\s?)(?<!계좌\s?)번호\s*(?:뭐|알려|좀|가)|전화\s*(?:걸|해야|할|좀|해\s*줘|해줘|하자|연결)|(?:한테|에게|께)\s*전화|전화\s*(?:가|는)?\s*몇\s*번)/, '전화'],
  ['email', /(이메일|메일\s*주소|e-?mail)/i, '이메일'],
  ['person', /(대표(?:님|자|이사)?\s*(?:이름|성함|가\s*누구|는\s*누구|누구)|담당자?\s*(?:이름|성함|누구)|누가\s*대표)/, '대표 · 담당'],
  ['biz', /(사업자\s*(?:등록)?\s*번호)/, '사업자등록번호'],
  // D-873 '○○ 법인번호 뭐야' — 회사 정보의 법인등록번호 칸
  ['corp', /(법인\s*(?:등록)?\s*번호)/, '법인등록번호'],
  // D-875 재무 숫자 — 회사 정보(재무제표에서 확인한 값) 그대로 · 비율은 계산이라 받지 않는다
  ['finance', /(영업\s*이익|(?:당기\s*)?순이익|(?:총\s*)?자산(?!\s*(?:관리|운용))|부채(?!\s*비율)|재무\s*(?:상태|현황|숫자|제표\s*숫자))\s*(?:이|은|는|가|도|총계)?\s*(?:얼마|어때|알려|보여|몇|어느\s*정도)/, '재무 숫자'],
  // D-875 법인인지 개인사업자인지
  ['biztype', /(법인\s*(?:이야|이지|인가|이에요|맞아|인지)\s*(?:개인|\??$)|개인\s*사업자?\s*(?:야|이야|이지|인가|맞아|인지)|법인이야\s*개인이야|사업자\s*(?:유형|형태|종류))/, '사업자 형태'],
  // D-875 대표 생년월일 — 값은 줄에만(머리 글 · AI 에는 안 간다)
  // D-943 업체 이름 바로 뒤의 '생일 · 생신'('○○ 생일 언제야')도 대표 생일(회사에는 생일이 없다 · 창립일은 설립일 칸)
  ['birth', /(?:(?:대표(?:님|자|이사)?|사장님?)\s*(?:의\s*)?(?:생일|생신|생년월일|나이|몇\s*살|몇\s*년생|연세)|^\S+\s+(?:생일|생신)\s*(?:이|은|는)?\s*(?:언제|며칠|알려|몇)|^\S+\s+(?:생일|생신)\s*\??$)/, '대표 생년월일'],
  ['address', /((?<!메일\s?)(?<!홈페이지\s?)(?<!사이트\s?)(?<!블로그\s?)(?<!링크\s?)(?<!웹\s?)주소|어디\s*(?:있|야|에\s*있)|위치\s*(?:가|는|좀)?\s*(?:어디|알려|뭐|보여|\??$))/, '주소'],
  ['staff', /(직원\s*(?:수|이|은|는)?\s*(?:몇|얼마나)|직원\s*수|인원\s*(?:수|이)?\s*(?:몇|얼마)?|몇\s*명\s*(?:이야|이지|이에요|있어|일해|다녀|이나)|(?<!매출\s?)규모\s*(?:가|는|이)?\s*(?:어떻게|어느|얼마|어때|알려))/, '직원 수'],
  ['revenue', /(?:연\s*)?매출(?:액)?\s*(?:이|은|는)?\s*(?:얼마|몇|규모|어느\s*정도|알려|어때)|(?<!직원\s?)(?<!인원\s?)규모\s*(?:가|는|이)?\s*(?:어떻게|어느|얼마|어때|알려)/, '매출'],
  ['founded', /(?:설립일?|창업일?|개업일?|업력)\s*(?:이|은|는)?\s*(?:언제|몇|얼마|알려)|몇\s*년\s*(?:차|됐|된|째)|언제\s*(?:설립|창업|개업|만들|생긴|생겼|세운|세웠|시작한\s*(?:회사|업체|곳))|(?:설립|창업|개업)\s*(?:한|된)\s*지\s*(?:얼마|몇)/, '설립일'],
  ['industry', /(업종|업태)\s*(?:이|은|는)?\s*(?:뭐|무엇|알려|어떻게)|무슨\s*(?:일|사업)\s*하는|(?:뭐|뭘|무엇을?)\s*(?:하는|만드는|파는)\s*(?:회사|업체|곳|데)/, '업종'],
  ['contract', /(계약\s*한\s*지\s*(?:얼마|며칠|몇)|계약\s*(?:기간)?\s*(?:이|은|는)?\s*(?:며칠|얼마나|몇\s*(?:일|주|달|개월))\s*남|계약\s*(?:기간|만료|종료|끝)|재계약|계약(?:이|은)?\s*언제\s*(?:끝|까지|만료|종료|했|한|됐|된)|언제\s*계약|계약\s*(?:일|날짜|한\s*날)\s*(?:이|은|는)?\s*(?:언제|알려|뭐))/, '계약 기간'],
  // D-952 영업 칸 — '○○ 어디서 왔어 · 유입 경로 뭐야 · 누가 소개해 줬어 · 관심 분야 뭐야 · 고민이 뭐야 · 이 단계 며칠째야'(영업 관리 잠재고객 칸 그대로)
  ['sales', /(어디서\s*(?:왔|온\s*(?:고객|곳|업체|거야|건지)|알고\s*(?:왔|연락)|연락\s*(?:왔|온))|유입\s*경로|(?:누가|누구)\s*(?:소개(?:해\s*줬|했|한)|(?:이|가)\s*소개)|소개(?:해\s*준|한)\s*(?:사람|분)|소개자|관심\s*(?:분야|있는\s*(?:거|것|분야|게))|(?:뭐|무엇)에\s*관심|고민(?:이|은)?\s*(?:뭐|뭔|무엇)|망설이는\s*(?:이유|까닭|게|거)|(?:단계|칸)(?:에)?\s*(?:몇\s*일|며칠)\s*(?:째|됐|있었|머)|(?:몇\s*일|며칠)\s*째\s*(?:그\s*)?(?:단계|칸))/, '영업 칸'],
  // D-812 영업 단계 — '○○ 영업 단계 뭐야' · '○○ 지금 어느 단계야'(영업 보드의 그 칸 이름 그대로)
  // D-854 '○○ 계약했어? · 계약한 업체야?' 는 묻는 말이다(물음표 · 묻는 말끝) — 영업 단계 한 줄('○○ 계약했어' 라고 말한 것은 계약 완료 창 · D-808)
  ['stage', /(영업\s*단계|(?:어느|무슨|몇)\s*단계|단계\s*(?:가|는|이)?\s*(?:뭐|어디|어느|어떻게\s*돼|알려)|보드\s*(?:어디|어느\s*칸)|계약\s*(?:했|됐)(?:어요?|나요?|니|는지|습니까)?\s*\?|계약\s*(?:한|된)\s*(?:업체|곳|고객|데)\s*(?:야|이야|니|인가|맞아|맞지|인지))/, '영업 단계'],
  // D-944 '○○ 미팅 언제였지 · 상담 언제 했더라' 는 지난 기록이다(다음 약속이 아니다 — 아래 HISTORY 가 받는다) · '○○랑 미팅 잡혀 있어?'(묻는 꼴만 — '미팅 잡혔어' 는 넣을 할 일 판 D-922)는 다음 약속
  ['next', /(다음\s*(?:약속|미팅|할\s*일|일정|연락)|(?:약속|미팅|방문|상담)\s*(?:이|은|는|일정(?:이|은)?)?\s*(?:언제|몇\s*시)(?!\s*(?:였|했|봤|만났|갔))|언제\s*(?:만나|미팅|약속|가|보기로|뵙기로)|(?:미팅|약속|방문|상담)\s*(?:이|은)?\s*(?:잡혀\s*(?:있(?:어|어요)?\s*\?|있나|있니|있는지)|있어\?|있나|있니))/, '다음 할 일'],
  ['money', /((?:총|전부|모두|다\s*합쳐)\s*얼마\s*(?:에\s*)?계약|계약\s*총액|남은\s*(?:돈|금액|잔액)|(?:준|낸|보낸|받은|입금한)\s*돈|언제\s*(?:돈|입금|잔금|대금)|(?:돈|잔금|대금)\s*(?:은|을|이)?\s*언제|받을\s*돈|미수금?|잔금|수금|입금|계약금|성공\s*보수|돈\s*(?:은|이)?\s*들어왔|얼마\s*(?:남|받|들어)|계약\s*금액|수수료\s*(?:가|는|이)?\s*(?:얼마|어떻게))/, '받을 돈'],
  // D-885 서류 유효기간 — '○○ 벤처확인서 언제 만료돼 · 납세증명서 유효기간 얼마나 남았어 · 만료된 서류 있어'(계약 만료는 계약 칸)
  //   묻는 꼴일 때만 — 서류에서 옮겨 적은 줄('유효기간 : 2026-12-31')은 물음이 아니다
  ['docexp', /(?=.*(?:언제|며칠|몇\s*일|얼마나|남았|지났|까지\s*(?:야|지|예요|인가|냐|인지)|있어|있나|있니|있는지|뭐|알려|보여|됐어|됐나|돼\s*\??$|되나|\?\s*$))(?:.*)(유효\s*기간|(?<!계약\s?)(?<!계약이\s?)(?<!계약은\s?)만료|(?<!계약\s?)갱신\s*(?:일|날|언제|해야|할))/, '서류 유효기간'],
  // D-825 서류 이름으로 물어도('○○ 등기부등본 서류함에 있어 · 사업자등록증 어디 있어') 서류 한 줄 — 예전에는 '어디 있어' 가 주소로 읽혔다
  ['docs', /(서류).{0,12}(남|덜|안\s*받|못\s*받|뭐|무엇|몇|받았|받아야|부족|빠진|현황|상태|다\s*(?:받|왔))|(?:받을|받아야\s*할|안\s*받은|못\s*받은)\s*서류|서류\s*(?:를|은|는)?\s*언제\s*(?:요청|부탁)|서류\s*(?:를\s*)?(?:요청|부탁)한\s*지|(?:서류|등기부|등본|증명서|등록증|명부|재무제표|확인서|인정서|계약서|정관).{0,10}(?:어디\s*(?:있|에\s*있)|있어\??$|있나\??$|들어왔|올라왔|받았어\s*\?|받았나\??$|받았는지|받았니\??$|받았을까|왔나\??$|왔는지|도착했나)/, '서류'],
]
const ALL_FIELDS: ClientField[] = ['person', 'phone', 'next', 'docs', 'money']
/** 판정을 묻는 말 */
const VERDICT_ASK = /(돼\??$|돼\?|되나|될까|되는지|가능|(?:받을|만들|세울|설립할|신청할|할)\s*수|해당|맞아\??|판정|자격|대상(?:이야|인가|이 되))/
/** 모듈을 가리지 않고 '무엇부터' */
const PROPOSE = /(맞춤\s*추천\s*(?:이|은|는)?\s*(?:뭐|알려|보여)|(?:뭐|뭘)\s*추천(?:해|하|할)|뭐부터\s*제안|뭘\s*먼저\s*제안|먼저\s*제안할|뭘\s*제안|제안할\s*(?:거|것|게)|뭐가\s*맞|맞는\s*(?:모듈|제도|지원)|받을\s*수\s*있는\s*(?:거|게|것|지원))/
// D-854 '○○ 상황 알려 줘 · 진행 상황 · 근황 · 요즘 어떻게 돼 가' 도 한눈에(전에는 규칙 답 없음)
const SUMMARY_ONLY = /^\S+\s+(?:(?:한\s*장으로|한눈에|간단히|짧게|좀)\s*)*(?:정리|요약)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|해\s*봐)\s*[.!~]*$/
const GENERAL = /(현황|상태|요약|브리핑|어때\??$|정보|한눈에|어디까지\s*(?:진행|왔|됐|갔|했)|(?:^|\s)(?:상황|근황)(?=\s|$|[이은는을도])|진행\s*(?:상황|사항)|어떻게\s*(?:돼|되)\s*(?:가|고\s*있|어\s*가))/
const PROGRESS_ASK = /(어디까지|진행\s*(?:상황|사항)|어떻게\s*(?:돼|되)\s*(?:가|고\s*있|어\s*가))/
/**
 * D-854 '○○ 뭐 해야 돼 · 다음에 뭐 해야 해 · 뭐 남았어 · 남은 일 뭐야 · 뭐부터 해야 해' — 그 업체에 남은 것(다음 할 일 · 남은 서류 · 받을 돈).
 * 무엇을 **제안**할지 묻는 말(PROPOSE)과 모듈을 말한 말('정책자금 뭐부터 해야 해')은 여기가 아니다.
 */
const LEFT_ASK = /(?:챙길|챙겨야\s*할|해\s*줄|해야\s*할)\s*(?:거|것|게|일)\s*(?:이|가|은|는)?\s*(?:뭐|있|알려|보여|남)|(?:뭐|뭘|무엇을?)\s*(?:부터\s*)?(?:해야|하면)\s*(?:돼|해|하지|할까|되지|되나|될까|하나)|뭐부터\s*(?:해|하)|(?:뭐|뭐가|무엇이)\s*남았|남은\s*(?:일|거|것|게)\s*(?:이|가|은|는)?\s*(?:뭐|있|알려|보여)|할\s*(?:일|거|것)\s*(?:이|가|은|는)?\s*(?:뭐\s*남|남았)/

/** D-885 보유 인증을 묻는 말 — 인증 이름 + 있어 · 받았어 · 보유 · 언제까지 · 만료 */
const CERT_ASK = /((?:벤처|이노비즈|메인비즈|여성\s*기업)(?:\s*기업)?(?:\s*(?:인증|확인))?|(?:기업\s*)?(?:부설\s*)?연구소|(?:연구\s*개발\s*)?전담\s*부서|(?:보유\s*)?인증)\s*(?:이|은|는|도|을|를|이나)?\s*(?:있어|있나|있니|있는지|있지|있음|없어|없나|받았|땄|보유\s*(?:했|하고|중이|여부|하나|인가|야\s*\??$)|가지고\s*있|갖고\s*있|뭐\s*있|뭐야|뭐가\s*있|몇\s*개|현황|언제\s*(?:까지|만료|끝)|유효\s*기간|만료)/
/** 될지 · 만들 수 있는지 묻는 말(모듈 판정) · 서류 이야기는 인증 보유가 아니다 */
/** D-1110 연차료 · 다시 신청하는 날 — 언제까지인지만. 공동인증서 · 중소기업확인서는 서류 유효기간이 · 미팅 · 돈 · 업무 · 지난 일은 그 길이 답한다 */
const KEEP_ASK = /(연차료|(?:특허|상표|디자인|실용신안)\s*등록료|(?:벤처|이노비즈|메인비즈|여성\s*기업|직접\s*생산|ISO|상표|인증|확인서)[^?]{0,8}(?:갱신|재확인|다시\s*(?:신청|받)|연장))/i
const keepAsk = (t: string): boolean => KEEP_ASK.test(t) && keepTopic(t, true) !== null
const CERT_VERDICT = /(돼\s*\??$|되나|될까|되는지|가능|수\s*있|만들|세울|설립|신청|준비|요건|조건|방법|어떻게|확인서|인증서|서류|파일)/
/** D-875 업무 진행을 묻는 말 */
// D-945 '○○ 업무 진행 상황 · 업무 상황 · 업무 진행' 도(전에는 '진행 상황' 이 한눈에 한 장 — 대표 · 전화까지 — 으로 갔다)
const WORK_ASK = /(업무\s*(?:가|는|은)?\s*(?:뭐|무엇|몇|어디까지|어떻게\s*(?:돼|되)|현황|목록|알려|보여|진행\s*(?:상황|사항|현황)|상황|진행\s*(?:은|는)?\s*\??$)|(?:끝난|끝낸|완료한|완료된|진행\s*중인|하고\s*있는|맡은)\s*업무|(?:진행\s*중인|맡은)\s*(?:일|거|것|건|게)\s*(?:이|가|은|는)?\s*(?:뭐|무엇|몇|알려|보여|있어)|(?:무슨|어떤)\s*(?:일|업무)\s*(?:을|를)?\s*(?:맡|하기로\s*했))/
const WORK_NAMED = /(어디까지\s*(?:했|됐|왔|갔|진행)|진행\s*(?:상황|단계|사항|현황|률)|얼마나\s*(?:됐|진행|남았)|끝났어\s*\?|끝났나|끝났는지|시작했어\s*\?|시작했나)/
const VERDICT_ONLY = /(돼\??$|되나|될까|가능|받을\s*수|해당|자격|대상)/

/** 이 말이 업체 한 곳에 대한 물음인가 — 아니면 null */
export function clientAsk(text: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>> = {}): ClientAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 2 || t.length > 60) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const clientId = ids[0]
  const name = clients.find((c) => c.id === clientId)?.companyName ?? '업체'
  // D-830 업체 이름만 말해도('한솔테크' · '한솔테크는?') — 그 업체 한눈에(이름 전체 · 배운 별명 · 세 글자 이상 앞부분)
  const said = normName(t.replace(/[?.!~\s]+$/, ''))
  const full = normName(name)
  const isName = (s: string) => s.length >= 2 && (s === full || (s.length >= 3 && full.startsWith(s)) || Object.entries(aliases).some(([a, id]) => id === clientId && normName(a) === s))
  if (isName(said) || isName(said.replace(/(?:은|는|요|이요)$/, ''))) return { kind: 'info', clientId, fields: ALL_FIELDS, heard: `${name} 한눈에`, bare: true }
  // D-941 '○○ 번호 · ○○ 번호 좀'(업체 이름 + 번호뿐) — 전화번호 한 줄('문의 번호 · 비밀번호' 같은 말은 아니다)
  {
    const num = /^(.+?)\s*(?:전화\s*)?번호(?:\s*좀)?\s*\??$/.exec(t)
    if (num && isName(normName(num[1]))) return { kind: 'info', clientId, fields: ['phone'], heard: `${name} 전화` }
  }
  if (t.length < 4) return null
  // D-881 '○○ 빼고 · 제외하고 · 말고' 는 그 업체를 묻는 말이 아니다(전에는 '한솔테크 빼고 매출 얼마야' 가 한솔테크 매출로 답했다 — 거꾸로)
  if (/(?:빼고|빼면|제외하고|제외하면|제외한|말고|외에|뺀)\s/.test(t)) return null
  // D-830 '○○ 어떤 회사야' — 회사 정보(업종 · 직원 수 · 설립일 · 영업 단계)
  if (/(?:어떤|무슨)\s*(?:회사|업체|곳|데)(?:야|지|예요|에요|인가|였지|더라)?\s*\??$/.test(t)) return { kind: 'info', clientId, fields: ['industry', 'staff', 'founded', 'stage'], heard: `${name} 어떤 회사` }
  // D-926 '○○ 보낼 안내 뭐 있어 · ○○한테 뭐 보내야 돼 · ○○한테 보낼 거 있어' — 그 업체에 보낼 안내 전부(보낼 안내 판과 같은 글 · 조언 '뭐 보내면 좋을까' 는 대화로)
  if (/(?:보낼\s*(?:안내|거|것|게|문구)|뭐\s*보내야)/.test(t) && /(뭐|있어|있나|알려|보여|돼|되|해)/.test(t) && !/좋/.test(t) && !/(오늘|내일|이번\s*주)\s*보낼/.test(t) && !TEXT_FREE.test(t) && !/(메모|기록해|일정에|할\s*일)/.test(t)) return { kind: 'text', clientId, kinds: [], heard: `${name} 보낼 안내` }
  // D-943 '○○ 뭐 받아야 돼 · ○○ 받을 거 뭐야 · 받을 거 있어' — 그 업체에서 받을 것(덜 받은 서류 · 받을 돈) 두 줄 · 서류 · 돈 · 모듈을 말한 것은 아래 그 칸이 · 조언('뭐 받으면 좋을까')은 대화로
  if (/(?:(?:뭐|뭘)\s*(?:더\s*)?받아야|받을\s*(?:거|것|게)\s*(?:이|가|은|는)?\s*(?:뭐|있|남))/.test(t) && !/좋/.test(t) && !TALKY.test(t) && !/(메모|기록해|일정에|할\s*일|서류|등기부|등본|증명서|등록증|명부|재무제표|확인서|돈|잔금|계약금)/.test(t) && !intentsOf(t).length) return { kind: 'info', clientId, fields: ['docs', 'money'], heard: `${name} 받을 것` }
  // D-773 보낼 문구 — 정해진 안내(약속 · 서류 · 입금 · 첫 인사)나 '보낼 문구' 를 달라는 말만(새로 써야 하는 글은 AI 가)
  if ((TEXT_WORD.test(t) || MET_LETTER.test(t) || PAID_LETTER.test(t)) && TEXT_DO.test(t) && !TEXT_FREE.test(t) && !/메모|기록해|일정에|할\s*일/.test(t)) {
    const hit = textKindsIn(t)
    if (hit.length || /보낼|보내|안내/.test(t)) return { kind: 'text', clientId, kinds: [...new Set(hit.flatMap(([k]) => k))], heard: `${name} ${hit.length ? hit.map(([, , w]) => w).join(' · ') : '보낼'} 문구` }
  }
  // D-814 '○○ 서류 요청해 줘 · 서류 달라고 해 줘' — 보내는 것은 사람이라, 보낼 문구 한 장을 준다(보낼 안내 판과 같은 글 · 모듈 서류 이야기는 대화가)
  //   D-825 서류 이름으로 시켜도('○○ 사업자등록증 요청해 줘 · 등기부등본 달라고 해 줘') 같은 요청 문구 한 장
  if (/(?:서류|등기부(?:등본)?|등본|증명서?|등록증|명부|재무제표|확인서|인정서)\s*(?:도|를|을|좀)?\s*(?:좀\s*)?(?:(?:다시|또|한\s*번\s*더)\s*)?(?:요청|부탁|달라고|보내\s*달라고)\s*(?:좀\s*)?(?:해\s*줘|해줘|해\s*주세요|하자|할래|해야겠)/.test(t) && !/(할\s*일|일정에|메모)/.test(t) && intentsOf(t).flatMap((k) => INTENT_MODULES[k] ?? []).length === 0) {
    return { kind: 'text', clientId, kinds: ['docs', 'got'], heard: `${name} 서류 요청 문구` }
  }
  // D-840 '언제 만나기로 했지 · 몇 시에 보기로 했더라' 는 들은 말('…기로 했대')이 아니라 묻는 말이다
  // D-854 '얼마 받기로 했지 · 누구 만나기로 했더라' 도 묻는 말('…기로 했어' 는 말한 것일 수 있어 때를 묻는 말에만)
  const asksWhen =
    (/(언제|몇\s*시|며칠|무슨\s*요일)/.test(t) && /기로\s*(?:했지|했더라|했었지|했나|했어|했는지|했죠)\s*\??$/.test(t)) || (/(얼마|누구|어디)/.test(t) && /기로\s*(?:했지|했더라|했었지|했나|했는지|했죠)\s*\??$/.test(t)) ||
    // D-871 '언제 돈 준대 · 얼마 준대 · 언제 온대' — 때 · 값을 묻는 말은 들은 말이 아니다
    (/(언제|얼마|몇\s*시|며칠)/.test(t) && /(?:는대|준대|한대|온대|된대|간대|낸대)(?:요)?\s*\??$/.test(t)) ||
    // D-941 '○○ 언제 계약했더라 · 대표 이름이 뭐였더라' — 기억을 더듬는 물음(들은 말이 아니다)
    (/(언제|얼마|누구|어디|뭐|몇)/.test(t) && /(?:했|였|었|았)더라\s*\??$/.test(t))
  // D-1118 '○○ 왜 계약이 안 됐지 · 이탈 이유 뭐야 · 보류 까닭 알려 줘' — 까닭을 묻는 조언 꼴보다 먼저
  if (whyStopped(t, [full, ...Object.entries(aliases).flatMap(([a, id]) => (id === clientId ? [normName(a)] : []))])) return { kind: 'info', clientId, fields: ['why'], heard: `${name} 멈춘 까닭` }
  if (NOT_ASK.test(t) || (HEARSAY.test(t) && !asksWhen)) return null
  // D-860 방법 · 시세를 묻는 조언('미수금 어떻게 받아 · 수수료는 보통 얼마 받아')과 다른 것을 요약해 달라는 말('오늘 회의 내용 요약해 줘')은 업체 한 줄이 아니다 — 대화로
  if (/(어떻게\s*(?:받|해야|하면|하지|할까|풀|정리|대응|답|올려|늘려|말해|말하)|보통\s*(?:얼마|어떻게|몇)|(?:받는|하는|내는)\s*(?:게|것이)\s*(?:좋|적당|맞)|(?:회의|미팅|통화|강의|영상|글|문서|내용|자료|대화)\s*(?:내용\s*)?(?:을|를|좀)?\s*(?:요약|정리))/.test(t)) return null
  //   까닭 · 조언 꼴 — '직원 수가 왜 줄었지 · 잔금 독촉해도 될까 · 매출 얼마나 올려야 해 · 주소로 뭐 보내면 좋을까 · 다음 약속 언제로 잡을까 · 미팅 때 뭐 가져가야 해 · 대표 성격 어때'
  if (/((?:^|\s)왜(?:\s|$)|[가-힣]왜\s|해도\s*(?:될까|돼\??$|되나|괜찮)|얼마나\s*(?:더\s*)?(?:올려|늘려|줄여|받아|내)야|(?:하면|보내면|가면|쓰면|내면|주면)\s*(?:좋|될)|언제(?:로|쯤)?\s*(?:잡을까|할까|하는\s*게|달라고|보낼까|갈까)|(?:으로|로)\s*(?:뭐|뭘|무엇을?)\s*(?:보내|조회|할\s*수|해야)|가져가야|챙겨\s*가야|준비해야|달라고\s*해야|성격|성향|스타일|분위기|인상이)/.test(t)) return null
  const modules = [...new Set(intentsOf(t).flatMap((k) => INTENT_MODULES[k] ?? []))]
  // D-875 업무 진행 — '○○ 업무 뭐 하고 있어 · 무슨 일 맡았지 · 끝난 업무 뭐야 · 정책자금 어디까지 했어 · 연구소 진행 상황'(전에는 그 업체 할 일로 읽히거나 규칙 답 없음)
  //   업체 화면 › 업무 탭의 칸(상태 · 목표일 · 다음 할 일) 그대로. 모듈 이름 없이 '어디까지 했어' 는 예전대로 한눈에
  if (WORK_ASK.test(t) || (modules.length > 0 && WORK_NAMED.test(t) && !VERDICT_ONLY.test(t))) return { kind: 'info', clientId, fields: ['work'], heard: `${name} 업무 진행`, said: t }
  // D-885 보유 인증 — '○○ 벤처 인증 있어? · 연구소 있어? · 이노비즈 받았어? · 인증 뭐 있어 · 벤처 인증 언제까지야'(회사 정보의 보유 인증 · 올린 인증서 — 지원사업 맞추기와 같은 함수).
  //   될지 묻는 말('연구소 만들 수 있어 · 벤처 돼?')은 모듈 판정이다
  // D-1110 '○○ 특허 연차료 언제 내 · ○○ 벤처 언제까지 다시 신청해야 돼' — 날짜만 답한다(되는지는 모듈 판정)
  if (keepAsk(t) && /(언제|며칠|날짜|기한|까지)/.test(t)) return { kind: 'info', clientId, fields: ['certs'], heard: `${name} 인증 · 특허 챙길 날`, said: t }
  if (CERT_ASK.test(t) && !CERT_VERDICT.test(t)) return { kind: 'info', clientId, fields: ['certs'], heard: `${name} 보유 인증`, said: t }
  // '이번 달 · 지난달 · 이번 주 매출' 은 내 돈 이야기(돈 한 장)다 — 업체 매출(재무제표의 한 해 매출)로 읽지 않는다(D-792 · 골라 둔 업체가 있어도)
  const myMoney = /(이번\s*달|지난\s*달|저번\s*달|이번\s*주|지난\s*주|오늘|금월)/.test(t)
  // D-825 서류가 어디 있냐는 말은 주소가 아니다
  // D-945 '○○ 계약서 · 견적서 · 통장 사본 어디 있어' 도 서류(전에는 주소 한 줄이 같이 나왔다)
  const docTalk = /(서류|등기부|등본|증명서|등록증|명부|재무제표|확인서|인정서|서류함|폴더|파일|계약서|견적서|제안서|사본|신청서|정관|주주명부)/.test(t)
  // D-875 생일 선물 · 축하 글을 묻는 말은 생년월일 한 줄이 아니다(대화로)
  const giftTalk = /(선물|축하|파티|케이크|뭐가\s*좋|뭘\s*(?:드리|보내|사|줄))/.test(t)
  // D-969 '○○ 대표님 고향 · 출신 · 모교 어디였지' 는 회사 주소가 아니다(사람 이야기 — 기록 · 대화로) · '집 주소' 처럼 주소라고 한 말은 그대로
  const personalWhere = /(고향|출신|모교|학교|본가|자택|사는\s*곳|사시는\s*곳|살아|사세요|살고)/.test(t) && !/주소/.test(t)
  const fields = FIELD_WORDS.filter(([f, re]) => re.test(t) && !(f === 'revenue' && myMoney) && !(f === 'address' && (docTalk || personalWhere)) && !(f === 'birth' && giftTalk) && !(f === 'docs' && /(양식|샘플|템플릿|서식|초안)/.test(t)) && !(f === 'docexp' && /(계약|보험|임대|구독|결제|회원|멤버십|도메인)/.test(t)))
  // 모듈 서류('정책자금 서류 뭐 받아야 해')는 그 모듈 준비 이야기 — 대화가 답한다
  if (modules.length && fields.some(([f]) => f === 'docs')) return null
  // D-885 유효기간을 물었으면 서류 한 줄(안 받은 서류 목록)은 같이 내지 않는다 — 물은 것만
  const picked = fields.some(([f]) => f === 'docexp') ? fields.filter(([f]) => f !== 'docs') : fields
  if (picked.some(([f]) => f === 'docexp') && (!modules.length || docTalk)) return { kind: 'info', clientId, fields: picked.map(([f]) => f), heard: `${name} ${picked.map(([, , w]) => w).join(' · ')}`, said: t }
  if (!modules.length && picked.length) return { kind: 'info', clientId, fields: picked.map(([f]) => f), heard: `${name} ${picked.map(([, , w]) => w).join(' · ')}`, ...(picked.some(([f]) => f === 'docs') ? { said: t } : {}) }
  if (TALKY.test(t)) return null
  // D-945 '○○ 세금계산서 발행해야 돼 · 신고해야 돼'(해야 할 일을 말한 것 — 물음표 없이)는 판정을 묻는 말이 아니다(전에는 '세금' 이 걸려 모듈 판정 한 장 · 넣을 할 일 판 D-941 이 받는다)
  const duty = /(?:하|해|내|보내|받|끊|올리|넣|제출|신청|신고|발행|정리|처리)\S{0,3}야\s*(?:돼|해|함|하는데|되는데|돼요|해요)\s*$/.test(t) && !/\?/.test(t)
  if (modules.length && VERDICT_ASK.test(t) && !duty && !/얼마|몇\s*(?:명|억|만)|\d/.test(t)) return { kind: 'verdict', clientId, modules, heard: `${name} 모듈 판정` }
  // D-875 '○○ 선물 뭐 추천해 · 식당 추천해 줘' 는 제안할 제도를 묻는 말이 아니다
  if (!modules.length && PROPOSE.test(t) && !/(선물|메뉴|식당|맛집|책|영상|노래|장소|카페|옷)/.test(t)) return { kind: 'verdict', clientId, modules: [], heard: `${name} 먼저 제안할 것` }
  if (!modules.length && LEFT_ASK.test(t)) return { kind: 'info', clientId, fields: ['next', 'docs', 'money'], heard: `${name} 남은 일` }
  // D-921 '한솔테크 정리해 줘 · 한 장으로 정리해 줘 · 간단히 요약해 줘'(이름 한 낱말 + 정리해 줘 뿐인 말) — 한눈에 한 장('요약해 줘' 와 같게)
  // D-1063 '○○ 어디까지 됐어 · 진행 상황 알려 줘' — 물은 것은 업무다(예전에는 전화 · 서류 · 돈만 나오고 업무가 빠졌다)
  if (!modules.length && (GENERAL.test(t) || SUMMARY_ONLY.test(t))) return { kind: 'info', clientId, fields: ALL_FIELDS, heard: `${name} 한눈에`, ...(PROGRESS_ASK.test(t) ? { progress: true } : {}) }
  return null
}

const md = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')

/** 아직 안 받은 서류 — 고객에게 부탁해 둔 것(요청한 서류) 먼저, 없으면 시작한 업무에 필요한 서류 */
// D-909 덜 받은 서류 — 맡긴 일(goalProgress)과 한 함수(여기서 그대로 내보낸다)
export { pendingDocs }

/** 업체 한 줄 — 기록 그대로(사람 이름 · 전화는 줄에만 · 머리 글과 AI 에는 안 간다) */
export function clientInfoResult(ask: Extract<ClientAsk, { kind: 'info' }>, record: ClientOpsRecord, today: string): CommandResult {
  const name = record.companyName
  const rows: CommandRow[] = []
  const notes: string[] = []
  const heads: string[] = []
  const fields: ClientField[] = ask.progress ? ['work', ...ask.fields] : ask.fields
  const only = fields.length === 1
  let call = ''
  for (const f of fields) {
    if (f === 'person') {
      const rep = record.representativeName.trim() || record.contactName.trim()
      rows.push({ label: '대표', value: rep || '아직 안 적었어요', strong: only })
      if (record.contactName.trim() && record.contactName.trim() !== rep) rows.push({ label: '담당', value: record.contactName.trim() })
      heads.push('대표 · 담당')
    } else if (f === 'phone') {
      const p = record.contactPhone.trim()
      rows.push({ label: '전화', value: p || '아직 안 적었어요', strong: true })
      if (/\d{7,}/.test(p.replace(/\D/g, ''))) call = p.replace(/[^\d+]/g, '')
      heads.push('전화')
    } else if (f === 'email') {
      rows.push({ label: '이메일', value: record.contactEmail.trim() || '아직 안 적었어요', strong: only })
      heads.push('이메일')
    } else if (f === 'biz') {
      rows.push({ label: '사업자등록번호', value: record.businessNumber.trim() || '아직 안 적었어요', strong: only })
      heads.push('사업자등록번호')
    } else if (f === 'corp') {
      rows.push({ label: '법인등록번호', value: record.corporateNumber.trim() || '아직 안 적었어요', strong: only })
      heads.push('법인등록번호')
    } else if (f === 'work') {
      // D-875 업무 탭의 칸 그대로 — 적어 둔 업무만(상태 · 목표일 · 다음 할 일). 말에 업무 이름이 있으면 그 줄을 굵게 · 맨 위로
      const said = (ask.said ?? '').replace(/\s+/g, '')
      const touched = SERVICES.filter((m) => isServiceTouched(record.services[m.key]))
      const named = (m: { label: string; shortLabel: string }) => [m.label, m.shortLabel].some((l) => l && l.replace(/[\s·/()]/g, '').length >= 2 && said.includes(l.replace(/[\s·/()]/g, '').slice(0, 4)))
      // '끝난 업무 뭐야' 는 완료한 줄을 · '진행 중인 거 뭐야' 는 진행 중인 줄을 굵게 · 위로
      const wantDone = /(끝난|끝낸|완료)/.test(said)
      const wantDoing = /(진행중|하고있는)/.test(said)
      const picked = (m: { key: string; label: string; shortLabel: string }) => {
        const st = serviceStateOf(record.services, m.key).status
        return named(m) || (wantDone && st === 'done') || (wantDoing && (st === 'in_progress' || st === 'waiting_client'))
      }
      const sorted = [...touched].sort((a, b) => Number(picked(b)) - Number(picked(a)))
      for (const m of sorted.slice(0, 8)) {
        const st = serviceStateOf(record.services, m.key)
        const due = md(st.dueDate)
        const count = stepCount(st)
        rows.push({ label: m.label, value: `${SERVICE_STATUS_LABEL[st.status]}${due ? ` · 목표 ${due}` : ''}${count ? ` · ${count.all}개 중 ${count.done}개 끝` : ''}${st.nextStep.trim() ? ` · 다음: ${st.nextStep.trim().slice(0, 40)}${md(count?.next?.due ?? '') ? ` (${md(count?.next?.due ?? '')}까지)` : ''}` : ''}`, strong: picked(m) || (only && sorted.length === 1) })
      }
      if (sorted.length > 8) notes.push(`그 밖에 ${sorted.length - 8}개 — 업무 탭에서 볼 수 있어요`)
      // D-1080 진행 중인 신청(정책자금 · 지원사업) — '정책자금 어디까지 됐어' 에 신청하는 날 · 서류 수까지
      for (const a of record.fundingApplications.filter((x) => !isGrantBookmark(x) && (applyStage(x) === 'preparing' || applyStage(x) === 'waiting')).slice(0, 4)) {
        rows.push({ label: sayName(a.programName) || '신청', value: applyRunText(record, a, today), strong: only && !isGrantApp(a) && /정책자금|중진공|소상공인|신청/.test(said) })
      }
      if (!touched.length && fields.length > 1) heads.push('시작한 업무 없음')
      if (!touched.length && fields.length === 1) notes.push('업무 칸에 적어 둔 것이 아직 없어요 — 업체 화면 › 업무 탭에서 상태 · 다음 할 일을 적으면 여기서 보여요')
      const doing = touched.filter((m) => serviceStateOf(record.services, m.key).status === 'in_progress' || serviceStateOf(record.services, m.key).status === 'waiting_client').length
      const done = touched.filter((m) => serviceStateOf(record.services, m.key).status === 'done').length
      if (touched.length || fields.length === 1) heads.push(touched.length ? `업무 ${touched.length}개 · 진행 ${doing} · 완료 ${done}` : '적어 둔 업무 없음')
    } else if (f === 'finance') {
      // D-875 재무 숫자 — 모듈이 쓰는 값 그대로(clientFacts · 재무제표에서 확인한 것). 모르면 모른다고
      const facts = clientFacts(record, new Date(`${today}T00:00:00`))
      const fin: [string, typeof facts.revenue][] = [['매출', facts.revenue], ['영업이익', facts.operatingProfit], ['순이익', facts.netIncome], ['자산', facts.totalAssets], ['부채', facts.totalLiabilities]]
      const known = fin.filter(([, v]) => v)
      for (const [label, v] of known) rows.push({ label: `${label}${v!.asOf ? `(${v!.asOf})` : ''}`, value: `${formatWon(v!.won)}${v!.estimated ? ' · 예상값' : ''}` })
      if (!known.length) notes.push('재무 숫자를 아직 몰라요 — 재무제표를 서류함에 올리면 채워져요')
      else if (known.length < fin.length) notes.push(`${fin.filter(([, v]) => !v).map(([l]) => l).join(' · ')}은 아직 몰라요`)
      heads.push(known.length ? `재무 숫자 ${known.length}가지` : '재무 숫자 모름')
    } else if (f === 'biztype') {
      const facts = clientFacts(record, new Date(`${today}T00:00:00`))
      const label = facts.businessType === 'corporation' ? '법인' : facts.businessType === 'individual' ? '개인사업자' : ''
      rows.push({ label: '사업자 형태', value: label || '아직 몰라요 — 사업자등록번호 · 법인등록번호를 적으면 알 수 있어요', strong: only })
      heads.push(label || '사업자 형태 모름')
    } else if (f === 'birth') {
      // 값은 줄에만 — 머리 글에는 쓰지 않는다
      const facts = clientFacts(record, new Date(`${today}T00:00:00`))
      const b = record.representativeBirth?.trim() || facts.representativeBirth
      rows.push({ label: '대표 생년월일', value: b ? `${b}${facts.representativeAge !== null ? ` · 만 ${facts.representativeAge}세` : ''}` : '아직 안 적었어요', strong: only })
      heads.push('대표 생년월일')
    } else if (f === 'address') {
      rows.push({ label: '주소', value: record.businessAddress.trim() || '아직 안 적었어요', strong: only })
      heads.push('주소')
    } else if (f === 'staff' || f === 'revenue' || f === 'founded' || f === 'industry') {
      // D-792 회사 정보 — 모듈이 쓰는 값 그대로(clientFacts · 사실 창고에서 확인한 것 먼저). 모르면 모른다고(지어내지 않음)
      const facts = clientFacts(record, new Date(`${today}T00:00:00`))
      if (f === 'staff') {
        rows.push({ label: '직원 수', value: facts.employeeCount !== null ? `${facts.employeeCount}명` : record.employeeCount.trim() || '아직 안 적었어요', strong: only })
        heads.push(facts.employeeCount !== null ? `직원 ${facts.employeeCount}명` : '직원 수 모름')
      } else if (f === 'revenue') {
        rows.push({ label: `매출${facts.revenue?.asOf ? `(${facts.revenue.asOf})` : ''}`, value: facts.revenue ? `${formatWon(facts.revenue.won)}${facts.revenue.estimated ? ' · 예상값' : ''}` : '아직 몰라요 — 재무제표 · 부가세 과세표준증명을 받으면 채워져요', strong: only })
        heads.push(facts.revenue ? `매출 ${formatWon(facts.revenue.won)}` : '매출 모름')
      } else if (f === 'founded') {
        rows.push({ label: '설립일', value: facts.establishedAt ? `${facts.establishedAt}${facts.years !== null ? ` · ${facts.years + 1}년 차` : ''}` : '아직 안 적었어요', strong: only })
        heads.push(facts.establishedAt ? `설립 ${facts.establishedAt}` : '설립일 모름')
      } else {
        rows.push({ label: '업종', value: facts.industryText.trim() || '아직 안 적었어요', strong: only })
        heads.push(facts.industryText.trim() ? `업종 ${facts.industryText.trim().slice(0, 30)}` : '업종 모름')
      }
    } else if (f === 'contract') {
      // D-786 계약 칸과 같은 글(끝나는 날 · 남은 날)
      const end = contractEndText(record.contract, today)
      rows.push({ label: '계약 끝나는 날', value: end ? end.text : '끝나는 날을 안 적었어요', strong: only })
      if (record.contract.signedAt) rows.push({ label: '계약일', value: record.contract.signedAt.slice(0, 10) })
      heads.push(end ? `계약 ${end.text}` : '계약 끝나는 날 없음')
    } else if (f === 'sales') {
      // D-952 영업 관리 잠재고객 칸 그대로 — 소개한 사람 이름은 줄에만(머리 글 · AI · 소리에는 안 씀 D-767)
      const sales = record.sales
      const d = daysInStage(record, new Date(`${today}T12:00:00`))
      rows.push({ label: '유입 경로', value: sales?.source || '적지 않았어요', strong: only })
      if (sales?.referrer) rows.push({ label: '소개한 사람', value: sales.referrer })
      else if (sales?.referCode) rows.push({ label: '소개한 사람', value: '소개 주소로 신청한 분 — 업체 화면에서 봐요' })
      rows.push({ label: '관심 분야', value: sales?.interests.length ? sales.interests.join(' · ') : '적지 않았어요' })
      if (sales?.asked) rows.push({ label: '신청할 때 고른 것', value: pickLine(sales.asked) })
      if (sales?.concern) rows.push({ label: '고민 · 망설임', value: sales.concern })
      rows.push({ label: '영업 단계', value: `${salesStageLabelOf(record)}${d !== null ? ` · ${d === 0 ? '오늘 옮김' : `${d}일째`}` : ''}` })
      heads.push(sales?.source ? `유입 경로 ${sales.source}` : '유입 경로 안 적음')
    } else if (f === 'stage') {
      // D-812 영업 보드의 칸 이름 그대로(클로징이면 고른 차수)
      const label = salesStageLabelOf(record)
      rows.push({ label: '영업 단계', value: label, strong: only })
      heads.push(`영업 단계 ${label}`)
    } else if (f === 'why') {
      // D-1118 왜 멈췄는지 — 보류 · 이탈로 옮길 때 적어 둔 까닭 그대로(다시 진행 중이면 '지난번')
      const note = record.sales?.stopWhy
      const now = freshStop(record)
      rows.push({ label: now ? '멈춘 까닭' : '지난번에 멈춘 까닭', value: note ? `${stopText(note)}${note.at ? ` (${md(localDateOf(note.at))})` : ''}` : '적어 둔 까닭이 없어요 — 영업 칸에서 [까닭 적기] 로 남길 수 있어요', strong: only })
      heads.push(note ? '적어 둔 까닭이 있어요' : '적어 둔 까닭 없음')
    } else if (f === 'next') {
      const next = record.nextAction.trim()
      const due = md(record.nextActionDueDate)
      rows.push({ label: '다음 할 일', value: next ? `${due ? `${due} · ` : ''}${next}` : '정해 둔 것이 없어요', strong: only })
      heads.push(next ? `다음 ${due || '할 일'}` : '다음 할 일 없음')
    } else if (f === 'docexp') {
      // D-885 서류 유효기간 — 서류함 · 달력이 쓰는 계산 그대로(서류에 찍힌 끝 날 · 없으면 발급일 + 유효 개월). 새 계산 0
      const when = (d: number) => (d === 0 ? '오늘까지' : d > 0 ? `${d}일 남음` : `${-d}일 지남`)
      const named = docsNamed(ask.said ?? '', record)
      if (named.length) {
        for (const n of named.slice(0, 6)) {
          const meta = allDocumentMetas(record).find((m) => m.key === n.key)
          const st = record.documents[n.key]
          const v = st && meta ? documentStatus(n.key, st, today, meta) : null
          rows.push({
            label: n.label,
            value: !v?.received ? '아직 받지 않았어요' : v.expiresOn ? `${v.expiresOn}까지 · ${when(v.daysLeft ?? 0)}` : '받음 · 유효기간이 없는 서류이거나 발급일이 안 적혀 있어요',
            strong: only,
          })
        }
        const first = named[0]
        const st0 = record.documents[first.key]
        const meta0 = allDocumentMetas(record).find((m) => m.key === first.key)
        const v0 = st0 && meta0 ? documentStatus(first.key, st0, today, meta0) : null
        heads.push(named.length > 1 ? `서류 ${named.length}개 유효기간` : !v0?.received ? `${first.label} 아직 안 받음` : v0.expiresOn ? `${first.label} ${v0.expiresOn}까지(${when(v0.daysLeft ?? 0)})` : `${first.label} 유효기간 모름`)
      } else {
        const all = documentsWithExpiry(record, today).sort((a, b) => (a.view.daysLeft ?? 0) - (b.view.daysLeft ?? 0))
        const gone = all.filter((x) => x.view.expired)
        const soon = all.filter((x) => !x.view.expired && x.view.expiringSoon)
        for (const x of all.slice(0, 8)) rows.push({ label: x.meta.label, value: `${x.view.expiresOn}까지 · ${when(x.view.daysLeft ?? 0)}`, strong: x.view.expired })
        if (all.length > 8) notes.push(`그 밖에 ${all.length - 8}개 — 서류함에서 볼 수 있어요`)
        if (!all.length) notes.push('유효기간을 따질 서류가 아직 없어요 — 받은 서류의 발급일 · 유효기간이 적히면 여기서 보여요')
        heads.push(all.length ? `만료된 서류 ${gone.length}개 · 곧 만료 ${soon.length}개 · 유효기간 있는 서류 ${all.length}개` : '유효기간 있는 서류 없음')
      }
    } else if (f === 'certs') {
      // D-885 보유 인증 — 지원사업 맞추기 · 정책자금 가점과 같은 함수(회사 정보의 보유 인증 · 연구소 글 + 올린 인증서 · 만료된 것은 뺀다)
      const cred = credentialsOf(record, today)
      const until = certExpiries(record, today)
      const asked = certsFromText(ask.said ?? '')
      // D-996 그 뒤 다시 한 벤처 업무가 있으면 '다시 받아야' 라고 하지 않는다(새 확인서를 기다리는 중)
      const redoneVenture = (c: CertKey) => c === 'venture' && ventureWorkPendingOn(ventureWorkDoneOf(record.services?.venture, today, localDateOf), today, { validUntil: certLatestUntil(record).venture ?? '' }).on !== ''
      const line = (c: CertKey) => (cred.certs.includes(c) ? `있어요${until[c] ? ` · ${until[c]}까지` : ''}` : cred.expired.includes(c) ? (redoneVenture(c) ? '만료됐어요 — 그 뒤 다시 한 업무의 새 확인서를 기다려요' : '만료됐어요 — 다시 받아야 해요') : cred.known ? '적혀 있지 않아요' : '아직 몰라요')
      if (asked.length) {
        for (const c of asked) rows.push({ label: CERT_LABEL[c], value: line(c), strong: only })
        heads.push(asked.map((c) => `${CERT_LABEL[c]} ${cred.certs.includes(c) ? '있음' : cred.expired.includes(c) ? '만료' : cred.known ? '없음(적힌 것 기준)' : '모름'}`).join(' · '))
      } else {
        for (const c of cred.certs) rows.push({ label: CERT_LABEL[c], value: line(c), strong: only })
        for (const c of cred.expired) rows.push({ label: CERT_LABEL[c], value: line(c) })
        heads.push(cred.certs.length ? `보유 인증 ${cred.certs.length}개` : cred.known ? '보유 인증 없음(적힌 것 기준)' : '보유 인증 모름')
      }
      // D-996 벤처인증 업무를 끝냈는데 그 확인서가 아직 없으면 — 기업인증 판정과 같은 규칙(ventureWork.ts · 예전 확인서는 그 업무보다 1년 넘게 이어질 때만 그 업무의 결과)
      const vLatest = certLatestUntil(record).venture ?? ''
      const vKnown = cred.certs.includes('venture') || cred.expired.includes('venture')
      const vWork = ventureWorkPendingOn(ventureWorkDoneOf(record.services?.venture, today, localDateOf), today, vKnown ? { validUntil: vLatest } : null)
      const vMd = vWork.on ? `${Number(vWork.on.slice(5, 7))}/${Number(vWork.on.slice(8, 10))}` : ''
      if (vWork.on && (!asked.length || asked.includes('venture'))) notes.push(`벤처인증 업무는 ${vMd}에 끝냈어요 — 받은 ${vWork.renewal ? '새 ' : ''}확인서를 서류함에 넣거나 회사 정보 '보유 인증' 칸에 적으면 '있음' 으로 봐요`)
      // D-1110 언제까지 다시 신청해야 이어지는지 · 연차료 — 보낼 안내와 같은 날(계약 전 업체에는 챙길 날을 말하지 않는다)
      if (!asked.length || keepAsk(ask.said ?? '')) {
        const topic = keepAsk(ask.said ?? '') ? keepTopic(ask.said ?? '', true) : null
        // 이름을 말했으면 그것만 — 벤처를 물었는데 특허 날짜를 답하지 않는다
        const only = (k: KeepKind): boolean => !topic?.kinds.length || topic.kinds.includes(k)
        const dues = keepDues(record, today).filter((d) => !d.done && only(d.right.kind))
        if (topic) {
          // 이름 없이 '인증 · 확인서' 라고만 했으면 서류함에 유효기간이 있는 다른 인증 · 확인서(HACCP · 중소기업확인서 …)도 날짜 차례로
          const others = topic.rest ? documentsWithExpiry(record, today).filter((x) => /인증|확인서/.test(x.meta.label) && !/공동|금융|범용/.test(x.meta.label) && !isKeepDoc(x.meta.label)) : []
          const list = [
            ...dues.map((d) => ({ on: d.by < today ? d.ends : d.by, label: d.right.name, value: keepWhen(d, today) })),
            ...others.map((x) => ({ on: x.view.expiresOn, label: x.meta.label, value: `${Number(x.view.expiresOn.slice(5, 7))}월 ${Number(x.view.expiresOn.slice(8, 10))}일까지${x.view.expired ? ' · 지났어요' : ` · ${x.view.daysLeft ?? 0}일 남음`}` })),
          ].sort((x, y) => x.on.localeCompare(y.on))
          rows.splice(0, rows.length, ...list.slice(0, 6).map((x, i) => ({ label: x.label, value: x.value, strong: i === 0 })))
          heads.splice(0, heads.length, list.length ? `${list[0].label} — ${list[0].value}` : `${topic.kinds.length === 1 ? KEEP_RULES[topic.kinds[0]].label : '인증 · 특허'} — 챙길 날이 적혀 있지 않아요`)
        } else for (const d of dues.slice(0, 4)) notes.push(`${d.right.name} — ${keepWhen(d, today)}`)
        const blank = keepUnknown(record, today).filter((r) => only(r.kind))
        if (blank.length) notes.push(`${blank.slice(0, 3).map((r) => r.name).join(' · ')} — ${blank.some((r) => r.why !== 'day') ? '날짜를 한 번 확인해 주세요' : '언제까지인지 적혀 있지 않아요'}. 업체 화면 [더보기] › '인증 · 특허 이어 가기' 에 적어 두면 미리 알려 드려요`)
      }
      if (!cred.known) notes.push('회사 정보에 보유 인증이 적혀 있지 않아요 — 인증서를 서류함에 올리거나 회사 정보 \'보유 인증\' 칸에 적으면 여기서 보여요')
      else notes.push('회사 정보 · 올린 인증서에 적힌 것 기준이에요(적지 않은 인증은 알 수 없어요)')
    } else if (f === 'docs') {
      const p = pendingDocs(record, today)
      const prog = clientOpsProgress(record, today)
      // D-887 '○○ 최근에 받은 서류 · 마지막으로 받은 서류' — 서류함에 넣은 기록 가운데 가장 최근 것부터(업체 화면 '방금 올린 서류' 와 같은 기록)
      if (/(최근|마지막|요즘|방금|가장\s*나중|제일\s*나중)/.test(ask.said ?? '') && /(받은|올린|넣은|들어온)/.test(ask.said ?? '')) {
        const logs = [...(record.docUploads ?? [])].sort((x, y) => y.at.localeCompare(x.at))
        const last = logs.flatMap((l) => l.placed.map((x) => ({ at: l.at, ...x }))).slice(0, 5)
        for (const x of last) rows.push({ label: `${md(x.at)} 넣음`, value: `${x.label} — ${x.fileName}`.slice(0, 80), strong: rows.length === 0 })
        heads.push(last.length ? `최근에 넣은 서류 ${last.length}개` : '서류함에 파일을 넣은 기록 없음')
      }
      // D-885 서류 이름을 말했으면('○○ 사업자등록증 있어 · 재무제표 받았어?') 그 서류부터 — 받음 · 발급일 · 유효기간
      for (const n of docsNamed(ask.said ?? '', record).slice(0, 4)) {
        const meta = allDocumentMetas(record).find((m) => m.key === n.key)
        const st = record.documents[n.key]
        const v = st && meta ? documentStatus(n.key, st, today, meta) : null
        rows.push({ label: n.label, value: !v?.received ? '아직 받지 않았어요' : `받았어요${st?.issuedAt ? ` · ${st.issuedAt} 발급` : ''}${v.expired ? ` · 만료(${v.expiresOn})` : v.expiresOn ? ` · ${v.expiresOn}까지` : ''}`, strong: true })
        heads.push(`${n.label} ${!v?.received ? '아직 안 받음' : v.expired ? '받았지만 만료' : '받음'}`)
      }
      if (p.asked) rows.push({ label: '요청한 서류', value: `받은 ${p.asked.got}/${p.asked.total} · ${askedWhen(p.asked.days, p.asked.due)}`, strong: only })
      rows.push({ label: '아직 안 받은 서류', value: p.labels.length ? `${p.labels.length}개` : '없어요', strong: only && !p.asked })
      for (const l of p.labels.slice(0, 6)) rows.push({ label: '·', value: l })
      if (p.labels.length > 6) notes.push(`그 밖에 ${p.labels.length - 6}개 — 서류함에서 볼 수 있어요`)
      rows.push({ label: '서류함', value: `쓸 수 있는 서류 ${prog.documentsUsable}/${prog.documentsTotal}` })
      heads.push(p.labels.length ? `안 받은 서류 ${p.labels.length}개` : '안 받은 서류 없음')
    } else if (f === 'money') {
      const m = moneyPlanOf(record, today)
      rows.push({ label: '지금 받을 돈', value: won(m.now), strong: true })
      if (m.overdue > 0) rows.push({ label: '그중 받을 날이 지난 돈', value: won(m.overdue) })
      rows.push({ label: '받은 돈', value: won(m.received) })
      if (m.later > 0) rows.push({ label: '조건부 · 예정', value: won(m.later) })
      if (m.unknownCount > 0) notes.push(`금액을 안 적은 항목 ${m.unknownCount}개는 뺐어요`)
      heads.push(`지금 받을 돈 ${won(m.now)}`)
    }
  }
  const tab = fields[0] === 'work' ? 'work' : fields.includes('docs') || fields.includes('docexp') ? 'docs' : fields.includes('money') ? 'fees' : fields.includes('work') ? 'work' : ''
  return {
    kind: 'client-info',
    ok: true,
    // 머리 글에는 사람 이름 · 전화 · 번호를 쓰지 않는다(대화 기록 · 앞선 대화로 AI 에 가지 않게) — 값은 아래 줄에
    title: `${name} — ${heads.join(' · ')}`,
    heard: [ask.heard],
    rows: rows.slice(0, 20),
    ...(notes.length ? { notes } : {}),
    ...(call ? { call: { label: '전화 걸기', tel: call, clientId: record.id } } : {}),
    links: [{ label: tab === 'docs' ? '서류함 열기' : tab === 'fees' ? '돈 탭 열기' : tab === 'work' ? '업무 탭 열기' : '업체 화면 열기', path: `/ops/clients/${encodeURIComponent(record.id)}${tab ? `?tab=${tab}` : ''}` }],
    aiText: '',
  }
}

/**
 * 판정 한 장 — 받은 판정 줄을 고르기만 한다(글을 바꾸지 않는다).
 * D-971 pitch = 이미 제안한 업체면 지금 상태 한 줄(오늘 '먼저 제안할 것' · 업체 화면과 같은 글 — pitchState). 드린 적 없으면 넘기지 않는다(예전 한 장 그대로).
 * D-989 lastReply = 마지막으로 남긴 반응 '지난 반응 12/16 보류(진단서)'(pitchReplyShort — 들은 말 없음 · 이 한 장은 AI 에도 간다). 남긴 적 없으면 ''.
 *   replySaid = 그 반응에 들은 말을 적었나 — 적었으면 '들은 말은 업체 화면에서 봐요' 를 붙인다(글은 싣지 않는다).
 */
export function clientVerdictResult(ask: Extract<ClientAsk, { kind: 'verdict' }>, record: ClientOpsRecord, insights: readonly Insight[], pitch = '', lastReply = '', replySaid = false): CommandResult {
  const name = record.companyName
  const want = new Set(ask.modules)
  const picks = (want.size ? insights.filter((x) => want.has(x.key)) : insights.filter((x) => (x.tone === 'good' || x.tone === 'maybe') && !x.busy)).slice(0, 3)
  const smart = { label: '맞춤 추천 보기', path: `/ops/clients/${encodeURIComponent(record.id)}?tab=smart` }
  if (!picks.length) {
    return {
      kind: 'client-verdict',
      ok: false,
      title: want.size ? `${name} — 그 모듈은 아직 판정할 자료가 없어요` : `${name} — 아직 먼저 제안할 것이 안 잡혀요. 사업자등록증 · 재무제표 · 4대보험 명부를 받으면 바로 판정해요`,
      heard: [ask.heard],
      rows: [],
      links: [smart, { label: '서류함 열기', path: `/ops/clients/${encodeURIComponent(record.id)}?tab=docs` }],
      aiText: '',
    }
  }
  const rows: CommandRow[] = []
  const notes: string[] = []
  for (const [i, x] of picks.entries()) {
    rows.push({ label: `${x.label} · ${TONE_LABEL[x.tone]}`, value: x.headline, strong: i === 0 })
    if (x.amount) rows.push({ label: `${x.label} 금액`, value: x.amount })
    // D-1066 이미 진행 중이거나 얼마 전에 나온 자금 — 새로 권하기 전에 그 사실부터
    if (x.busy) notes.unshift(`${x.label} — ${x.busy.card}`)
    if (x.missing.length) notes.push(`${x.label} — 더 필요한 것: ${x.missing.slice(0, 4).join(' · ')}`)
    // D-999 곧 넘는 문턱 — 카드와 같은 글(그날 뒤 같은 진단에서 후보가 빠진다)
    if (x.soon) notes.push(`${x.label} — ${x.soon.why}`)
  }
  // 무엇을 제안할지 물은 말(모듈을 짚지 않음)에만 — 이미 드린 것을 또 제안하라고 읽히지 않게
  const pitchLine = !want.size && pitch.trim() ? pitch.trim() : ''
  const replyLine = !want.size && lastReply.trim() ? lastReply.trim() : ''
  if (replyLine) notes.unshift(replySaid ? `${replyLine} — 들은 말은 업체 화면에서 봐요` : replyLine)
  if (pitchLine) notes.unshift(`제안 상태 — ${pitchLine}`)
  notes.push('맞춤 추천 카드 · 모듈 화면과 같은 판정이에요(규칙 계산)')
  const first = picks[0]
  const aiText = [`${name} 모듈 판정(규칙 계산 · 글자 그대로)`, ...picks.map((x) => `- ${x.label}: ${TONE_LABEL[x.tone]} — ${x.headline}${x.amount ? ` (${x.amount})` : ''}${x.missing.length ? ` · 더 필요한 것: ${x.missing.slice(0, 4).join(', ')}` : ''}${x.soon ? ` · 곧 넘는 문턱: ${x.soon.why}` : ''}`), ...(pitchLine ? [`- 제안 상태(진단서를 인쇄 · 복사한 기록과 전달 · 반응 확인 할 일 — 고객이 받았는지는 확인 전): ${pitchLine}`] : []), ...(replyLine ? [`- ${replyLine}(담당자가 남긴 고객 반응 — 반응 이름 · 날만)`] : [])].join('\n')
  return {
    kind: 'client-verdict',
    ok: true,
    title: `${name} — ${first.label} ${TONE_LABEL[first.tone]}${picks.length > 1 ? ` 외 ${picks.length - 1}개` : ''}`,
    heard: [ask.heard],
    rows,
    notes,
    links: [...picks.slice(0, 2).map((x) => ({ label: x.openLabel, path: x.openPath })), smart].filter((l, i, a) => a.findIndex((y) => y.path === l.path) === i).slice(0, 3),
    aiText,
  }
}

/**
 * D-773 보낼 문구 한 장 — 오늘 [보낼 안내] 판과 같은 글(outboundNotices)을 그 업체 것만. 복사는 여기서 · [보냈어요] 는 판에서.
 * 서류를 물었는데 다시 부탁할 때가 아니면 아직 안 받은 서류로 요청 문구(docRequestText — 서류 이름만 · 지어낸 기한 · 금액 없음).
 * 글에는 사람 이름이 들어갈 수 있다 — 머리 글 · AI · 소리에는 싣지 않는다.
 */
export function clientTextResult(ask: Extract<ClientAsk, { kind: 'text' }>, record: ClientOpsRecord, notices: readonly OutboundNotice[], kindWord: Readonly<Record<string, string>>, today: string): CommandResult {
  const name = record.companyName
  const own = notices.filter((n) => n.clientId === record.id)
  const hit = own.filter((n) => ask.kinds.length === 0 || noticeSays(n, ask.kinds))
  // D-1028 계약금 안내를 달라고 했는데 그 돈이 계약 첫 안내에 들어 있으면 그 글을 준다
  const mine = hit.length || !ask.kinds.includes('fee') ? hit : own.filter((n) => n.kind === 'start')
  const texts = mine.slice(0, 4).map((n) => ({ title: n.title, body: n.text, tag: n.kindWord ?? kindWord[n.kind] ?? '안내' }))
  if (!texts.length && ask.kinds.includes('docs')) {
    const labels = pendingDocs(record, today).labels
    const body = docRequestText(name, labels)
    if (body) texts.push({ title: `서류 ${Math.min(labels.length, 10)}가지 부탁`, body, tag: '서류 요청' })
  }
  const met = ask.kinds.includes('met')
  // 결과는 남겼는데 약속 이름만으로는 이 고객과 만난 것인지 몰라 글을 만들지 않았다
  const unsure = met && metList(record, today, true).some((x) => Date.parse(today) - Date.parse(x.on) <= MET_DAYS * 86_400_000) && !metList(record, today).some((x) => Date.parse(today) - Date.parse(x.on) <= MET_DAYS * 86_400_000)
  const client = { label: '업체 화면 열기', path: `/ops/clients/${encodeURIComponent(record.id)}` }
  if (!texts.length) {
    return {
      kind: 'client-text',
      ok: false,
      title: unsure ? `${name} — 약속 이름만으로는 이 고객과 만나신 것인지 몰라 글을 만들지 않았어요. 결과를 남길 때 [감사 글 보기] 를 켜면 나와요` : met ? `${name}에 지금 드릴 만난 뒤 글이 없어요 — 약속 결과를 [했어요] 로 남기면 사흘 동안 나와요` : ask.kinds.includes('paid') ? `${name}에 지금 드릴 입금 확인 글이 없어요 — 수금 탭에서 [입금 확인] 을 누르면 사흘 동안 나와요` : ask.kinds.includes('docs') ? `${josa(name, '은/는')} 지금 부탁할 서류가 없어요` : `${name}에 지금 보낼 안내가 없어요 — 약속 전날 · 서류를 부탁한 지 3일 · 받을 날 즈음에 저절로 생겨요`,
      heard: [ask.heard],
      rows: [],
      links: [client],
      aiText: '',
    }
  }
  return {
    kind: 'client-text',
    ok: true,
    title: `${name} — 보낼 문구 ${texts.length}개`,
    heard: [ask.heard],
    rows: [],
    texts,
    notes: ['[복사] 해서 카톡 · 문자에 붙여 보내세요 — 보낸 뒤 [보냈어요] 는 보낼 안내 판에서'],
    links: [...(mine.length ? [{ label: '보낼 안내 판 열기', path: '/?notices=1' }] : [{ label: '서류함 열기', path: `/ops/clients/${encodeURIComponent(record.id)}?tab=docs` }]), client],
    aiText: '',
  }
}
