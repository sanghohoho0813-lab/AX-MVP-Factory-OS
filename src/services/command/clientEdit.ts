/**
 * D-775 말로 영업 단계 옮기기 — "미래상사 2차 미팅으로 옮겨 줘" · "미래상사 보류로 해 줘"
 * D-776 말로 업체 정보 고치기 — "한솔테크 전화번호 010-1111-2222로 바꿔 줘" · "한솔테크 담당자 이과장으로 바꿔 줘" · "직원 수 12명으로"
 *
 * 분명히 시킨 말만(…로 옮겨 줘 · 바꿔 줘 · 고쳐 줘) — 바로 하고 [되돌리기](D-769). 규칙만 쓴다(AI 0).
 * 영업 단계는 보드와 같은 함수(withSalesStage · salesMoveBlocked)로 옮긴다 — 계약한 업체는 계약 전으로 안 옮기고,
 * '계약 완료' 는 계약 금액 · 받을 돈을 같이 적어야 해서 말로 하지 않는다(화면으로 안내).
 * 날짜가 있는 말('2차 미팅 금요일로 옮겨 줘')은 할 일 옮기기(D-764)다 — 여기서 받지 않는다.
 * 이 파일은 말 읽기만(가볍게) — 결과 글 · 저장은 clientEditResult.ts · useClientAct 가.
 */
import { SALES_STAGE_LABEL, type SalesStage, type ServiceStatus } from '../../types/clientOps'
import { SERVICES, SERVICE_STATUS_LABEL } from '../../content/clientOpsCatalog'
import { SALES_INTERESTS } from '../../content/salesCatalog'
import { spokenWon } from './writeCommand'
import { FEE_WORDS, monthOfTalk } from './feeCommand'
import { dateOfTalk } from '../homeAsk/homeTalk'
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { talkNumbers } from '../homeAsk/homeTalk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { askish, negated } from './spoken'

export interface StageCommand {
  clientId: string
  stage: SalesStage
  heard: string
  /** D-904 가리키는 말로 이어받은 것('거기 2차 미팅으로 옮겨 줘') — 바로 옮기지 않고 한 번 누르게 */
  ask?: boolean
}

export const STAGE_WORDS: readonly [SalesStage, RegExp][] = [
  ['m1sched', /(?:1|일)\s*차\s*(?:미팅)?\s*예정|첫\s*미팅\s*예정/],
  ['m1done', /(?:1|일)\s*차\s*(?:미팅)?\s*(?:완료|끝)|첫\s*미팅\s*(?:완료|끝)/],
  ['m2', /(?:2|이)\s*차\s*(?:미팅)?/],
  ['closing', /(?:3|삼)\s*차\s*(?:클로징|미팅)?|클로징|계약\s*직전/],
  ['contracted', /계약\s*(?:완료|체결|고객)|계약(?:한|된|\s*맺은)\s*(?:업체|고객|곳|회사|거래처)/],
  ['hold', /보류|장기\s*관리/],
  ['lost', /이탈/],
  ['lead', /잠재\s*고객|잠재/],
]
/**
 * D-839 단계 이름을 다르게 부른 말 — 옮기라는 말에서만 읽는다(목록 묻기 `listCommand` 는 위 표만 — '1차 미팅 한 업체' 가 '예정' 으로 읽히지 않게).
 * '1차 미팅으로' 는 보드의 첫 미팅 칸('1차 미팅 예정') · '실패 · 드랍 · 무산' 은 '이탈'.
 */
const STAGE_LOOSE: readonly [SalesStage, RegExp][] = [
  ['m1sched', /(?:1|일)\s*차\s*미팅|첫\s*미팅|미팅\s*(?:잡힘|예정)/],
  ['lost', /실패|드랍|드롭|무산/],
]
/** 단계 · 칸이라고 했거나 '…(으)로 옮겨 · 바꿔' 처럼 가는 곳을 말했을 때만 */
const STAGE_MOVE = /(?:단계|칸)\s*(?:로|으로)?\s*(?:옮겨|옮기|바꿔|변경|이동|넘겨|해\s*줘|해줘|해\s*주세요|처리|표시)|(?:로|으로)\s*(?:옮겨|옮기|바꿔|변경해|이동|넘겨|되돌려|돌려\s*놔)|(?:단계|칸)(?:로|으로)\s*$/
/** 보류 · 이탈은 '…로 해 줘 · 처리해 줘' 도(같은 이름의 할 일이 있을 일이 없다) */
const STAGE_SOFT = /(?:보류|장기\s*관리|이탈|드랍|드롭)\s*(?:로|으로)?\s*(?:해\s*줘|해줘|해\s*주세요|처리|표시|돌려)/
/**
 * D-808 '○○ 계약했어 · 계약 됐어 · 계약 따냈어' — 영업 보드의 계약 완료 창을 연다(계약 금액 · 받을 돈은 그 창에서 사람이 확인하고 저장 · D-779 와 같은 길).
 * 말 끝의 끝난 말만 — '계약했대'(들은 말) · '계약하기로 했어'(앞일) · 계약서 · 계약금 · 재계약 이야기는 아니다.
 */
const CONTRACT_DONE = /계약(?:을|이|은)?\s*(?:했|됐|되었|따냈|성사\s*됐|체결했|체결\s*됐|도장\s*찍었)(?:어요|어|다|음|네|습니다)\s*[.!~]*$|계약\s*완료(?:\s*(?:했|됐|되었)(?:어요|어|다|음|네|습니다))?\s*[.!~]*$/
const CONTRACT_NOT = /(계약서|계약금|재계약|가계약|계약\s*(?:기간|만료|끝|연장|해지|취소)|언제|언젠|누가|누구랑|왜)/
const HAS_DATE = /(오늘|내일|모레|글피|다음\s*주|담주|이번\s*주|[월화수목금토일]요일|\d+\s*월|\d+\s*일|\d+\s*시|오전|오후|아침|저녁)/
const NOT_EDIT = /(\?|일정|할\s*일|할일|메모|기록해|어떻게|방법|얼마|몇\s|뭐야|알려|보여)/

export function stageCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): StageCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  // D-804 '…로 옮기지 마' 는 옮기라는 말이 아니다
  if (t.length < 6 || t.length > 50 || NOT_EDIT.test(t) || negated(t) || askish(t)) return null
  // D-808 '○○ (오늘) 계약했어' — 날짜 말이 있어도 된다(오늘 · 어제 계약했다는 말)
  if (CONTRACT_DONE.test(t) && !CONTRACT_NOT.test(t)) {
    const who = findClients(t, clients, aliases)
    if (who.length !== 1) return null
    const nm = clients.find((c) => c.id === who[0])?.companyName ?? '업체'
    return { clientId: who[0], stage: 'contracted', heard: `${nm} 계약 완료` }
  }
  if (HAS_DATE.test(t)) return null
  const hit = STAGE_WORDS.find(([, re]) => re.test(t)) ?? STAGE_LOOSE.find(([, re]) => re.test(t))
  if (!hit) return null
  const soft = (hit[0] === 'hold' || hit[0] === 'lost') && STAGE_SOFT.test(t)
  if (!STAGE_MOVE.test(t) && !soft) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  return { clientId: ids[0], stage: hit[0], heard: `${name} 영업 단계 → ${SALES_STAGE_LABEL[hit[0]]}` }
}

export type EditField = 'contactPhone' | 'contactName' | 'representativeName' | 'employeeCount' | 'contactEmail' | 'industry' | 'salesSource' | 'salesReferrer' | 'salesInterest' | 'salesFee' | 'feeDue' | 'service' | 'monthlyFee' | 'fund'

/** 사실 창고 칸에 적는 값 — 회사 숫자(D-800 `TalkNumber`)와 회사 기본 정보(D-839 주소 · 설립일 · 사업자등록번호) */
export interface EditFact {
  /** 사실 창고의 열쇠(`customerFacts FACT_DEFS`) */
  key: string
  value: string
  display: string
  asOf: string
  label: string
  /** D-900 있던 값에 보탠다(보유 인증 — 적혀 있던 인증을 지우지 않는다 · 이미 있으면 '이미 그렇게 적혀 있어요') */
  append?: boolean
}

export interface ClientEditCommand {
  clientId: string
  /** 'fact' — 회사 숫자(D-800 · 아래 fact 에 무엇을 얼마로) */
  field: EditField | 'fact'
  value: string
  heard: string
  /** D-904 가리키는 말로 이어받은 것('그 업체 매출 30억으로 적어 줘') — 바로 고치지 않고 한 번 누르게 */
  ask?: boolean
  /**
   * D-800 회사 숫자(매출 · 영업이익 · 순이익 · 자산 · 부채) — '○○ 매출 30억으로 적어 줘'.
   * 오늘 대화창의 '말한 숫자 → [기록]'(D-503)과 같은 읽기(talkNumbers) · 같은 칸(사실 창고 · 출처 '상담 메모').
   */
  fact?: EditFact
  /** D-959 관심 분야 '추가' — 있던 관심에 보탠다(덮지 않는다) */
  append?: boolean
  /** D-959 받기로 한 날 고치기 — 말한 돈 이름(잔금 · 계약금 · 중도금 · 성공보수 · 없으면 []) */
  feeWords?: string[]
  /** D-988 업무 상태 — '○○ 정책자금 업무 시작해 줘 · ○○ 벤처 끝났어' (업무 탭 칸 · 같은 withService) */
  svc?: { key: string; label: string; status: ServiceStatus }
  /** D-1019 매달 받는 돈 — 며칠인지 안 말했으면 day 는 null(넣지 않고 물어본다) */
  /** D-1122 되풀이해 받는 돈인데 못 읽은 것 — 없는 간격('두 달마다') · 한 번에 얼마인지 모름('월 30만 원씩 석 달마다') */
  unclear?: 'gap' | 'amount'
  monthly?: { name: string; amount: number; day: number | null; months?: number; from?: number | 'next' | 'this'; until?: number; every?: 1 | 3 | 6 | 12 }
  /** D-1080 정책자금 신청 준비 · 접수 — org '' = 기관을 말하지 않음 */
  fund?: { do: 'start' | 'submitted'; org: 'kosme' | 'semas' | '' }
  /** 'N월분' 이라고 말한 달(받기로 한 날 고치기) */
  feeMonth?: number
}

export const EDIT_FIELD_LABEL: Record<EditField, string> = { contactPhone: '전화', contactName: '담당자', representativeName: '대표', employeeCount: '직원 수', contactEmail: '이메일', industry: '업종', salesSource: '유입 경로', salesReferrer: '소개한 사람', salesInterest: '관심 분야', salesFee: '예상 수수료', feeDue: '받기로 한 날', service: '업무 상태', monthlyFee: '매달 받는 돈', fund: '정책자금 신청' }

const EDIT_VERB = /(바꿔|고쳐|수정|변경|정정|업데이트|(?:로|으로)\s*(?:해\s*줘|해줘|해\s*주세요|적어|넣어))/
const PHONE = /(0\d{1,2})[-\s.]?(\d{3,4})[-\s.]?(\d{4})/
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const TITLE = '(?:과장|대리|부장|팀장|실장|이사|주임|차장|사원|상무|전무|본부장|매니저)'
const PERSON = new RegExp(`담당(?:자)?(?:\\s*(?:이름|성함))?\\s*(?:을|를|은|는)?\\s*([가-힣]{2,4}?(?:\\s?${TITLE})?)\\s*(?:님|씨)?\\s*(?:으로|로)\\s`)
const CEO = /대표(?:님|자|이사)?(?:\s*(?:이름|성함))?\s*(?:을|를|은|는)?\s*([가-힣]{2,4}?)\s*(?:님|씨|대표)?\s*(?:으로|로)\s/
const STAFF = /(?:직원|인원|종업원|상시\s*근로자|근로자)\s*(?:수|숫자)?\s*(?:을|를|은|는)?\s*(\d{1,5})\s*명/
/** D-839 '…(으)로 바꿔 줘' 의 꼬리 — 값은 이 앞까지('판교로 12로 바꿔 줘' 의 주소는 '판교로 12') */
const TO_TAIL = '\\s*(?:으로|로)\\s*(?:바꿔|고쳐|수정|변경|정정|업데이트|해\\s*줘|해줘|해\\s*주세요|적어|넣어)'
const ADDRESS = new RegExp(`주소(?:지)?\\s*(?:을|를|은|는)?\\s*(.{5,50}?)${TO_TAIL}`)
/** 주소처럼 생긴 말만 — 시 · 도 · 구 · 군 · 읍 · 면 · 동 · 로 · 길 가운데 하나는 있어야 한다('주소 그걸로 바꿔 줘' 는 아니다) */
const ADDRESS_LIKE = /[가-힣](?:특별시|광역시|시|도|구|군|읍|면|동|로|길)(?:\s|\d|$)/
const INDUSTRY = new RegExp(`업종\\s*(?:을|를|은|는)?\\s*([가-힣A-Za-z0-9·,/\\s]{2,24}?)${TO_TAIL}`)
/** D-952 '○○ 유입 경로 스레드로 적어 줘 · 바꿔 줘' — 영업 관리 '유입 경로' 칸(목록에 있는 값만 · content/salesCatalog SALES_SOURCES) */
const SOURCE_EDIT = /유입\s*경로\s*(?:을|를|은|는)?\s*(스레드|인스타(?:그램)?|유튜브|블로그|상담\s*(?:신청\s*)?링크|홈페이지(?:\s*상담\s*신청)?|소개|전화|광고|기존\s*인맥|교육|세미나|기타)\s*(?:으로|로)\s*(?:바꿔|고쳐|수정|변경|적어|넣어|해\s*줘|해줘|해\s*주세요)/
const SOURCE_VALUE: readonly [RegExp, string][] = [[/인스타/, '인스타'], [/상담/, '상담 링크'], [/홈페이지/, '홈페이지 상담신청'], [/기존/, '기존인맥'], [/교육|세미나/, '교육/세미나']]
const BIZ_NO = /사업자\s*(?:등록)?\s*번호\s*(?:을|를|은|는)?\s*(\d{3})[-\s]?(\d{2})[-\s]?(\d{5})(?!\d)/
const FOUNDED = /(?:설립일|개업일|창립일|(?:설립|개업|창립)\s*(?:연월일|날짜|일자))\s*(?:을|를|은|는)?\s*((?:19|20)\d{2})\s*(?:년|[-./])\s*(\d{1,2})\s*(?:월|[-./])\s*(\d{1,2})\s*일?/

/**
 * D-900 보유 인증 적기 — '○○ 벤처 인증 있다고 적어 줘 · ○○ 보유 인증에 이노비즈 추가해 줘 · ○○ 메인비즈 인증 보유로 적어 줘'.
 * 회사 정보의 '보유 인증' 칸(사실 창고 certifications — 지원사업 맞추기 · '○○ 벤처 인증 있어?' 가 읽는 칸)에 **보탠다**(있던 인증은 그대로).
 * 인증 이름은 지원사업 맞추기가 아는 넷(벤처기업 · 이노비즈 · 메인비즈 · 여성기업)만 — 연구소는 다른 칸이라 받지 않는다.
 * '없다고 적어 줘'(빼기) · 묻는 말 · 할 일에 넣으라는 말 · 받는 법은 받지 않는다.
 */
const CERT_NAMES: readonly [RegExp, string][] = [[/벤처(?:\s*기업)?/, '벤처기업'], [/이노비즈/, '이노비즈'], [/메인비즈/, '메인비즈'], [/여성\s*기업/, '여성기업']]
const CERT_HEAD = /(인증|확인서?|보유)/
const CERT_HAS = /(있다고|있대|있음|보유|받았다고|받았대|받았어|땄다고|땄대|땄어|취득했다고|취득했대|취득했어|추가|(?:으로|로)\s*(?:적어|넣어))/
const CERT_VERB = /(?:적어|넣어|추가해|표시해)\s*(?:줘|주세요|둬|놔)\s*$/
const CERT_NOT = /(\?|없다고|없대|없음|아니라고|취소|빼\s*줘|지워|할\s*일|할일|일정|메모|어떻게|방법|받으려면|하려면|준비|신청|서류\s*함|서류함|유효기간|만료|발급)/
function certEditCommand(t: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>>): ClientEditCommand | null {
  if (t.length < 10 || t.length > 60 || !CERT_VERB.test(t) || !CERT_HEAD.test(t) || !CERT_HAS.test(t) || CERT_NOT.test(t) || negated(t) || askish(t)) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const names = CERT_NAMES.filter(([re]) => re.test(t)).map(([, n]) => n)
  if (!names.length) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  const value = names.join(', ')
  return { clientId: ids[0], field: 'fact', value, heard: `${name} 보유 인증 적기`, fact: { key: 'certifications', label: '보유 인증', value, display: value, asOf: '', append: true } }
}

/*
 * D-959 영업 칸 말로 적기 — '○○ 소개한 사람 김철수 대표로 적어 줘 · ○○ 관심 분야에 정책자금 추가해 줘 · ○○ 예상 수수료 300만 원으로 적어 줘'.
 * 영업 관리 새 잠재고객 창 · 업체 영업 칸과 같은 칸(sales.referrer · interests · expectedFee) — 저장은 업체 화면과 같은 saveClient(useClientAct).
 * 관심 분야는 영업 관리 목록(SALES_INTERESTS)에 있는 값만 · '추가' 는 있던 관심에 보탠다(D-900 과 같이 덮지 않는다).
 */
const SALES_VERB = /(?:(?:바꿔|고쳐|수정|변경|적어|넣어|추가해|해)\s*(?:줘|주세요|둬|놔)|추가(?:요|함)?)\s*[.!~]*$/
const SALES_NOT = /(\?|없다고|빼\s*줘|지워|할\s*일|할일|일정|메모|어떻게|방법|얼마야|누구야|뭐야|알려|보여)/
const REF_EDIT = /(?:소개(?:한|해\s*준|시켜\s*준|해\s*주신)\s*(?:사람|분)|소개자|추천인)\s*(?:을|를|은|는)?\s*([가-힣]{2,4}(?:\s?(?:대표|사장|세무사|회계사|노무사|변호사|과장|부장|팀장|이사|실장|원장|교수))?)\s*(?:님|씨)?\s*(?:으로|로)\s*(?:바꿔|고쳐|수정|변경|적어|넣어|해\s*줘|해줘)/
const INTEREST_EDIT = /관심\s*(?:분야|사|사항|업무)\s*(?:에|을|를|은|는)?\s*(.{2,40}?)\s*(?:을|를)?\s*(추가|(?:으로|로)\s*(?:바꿔|고쳐|적어|넣어|해\s*줘|해줘))/
// '예상 매출' 은 그 회사 매출(회사 숫자 — D-800)이라 여기서 받지 않는다
const FEE_EDIT = /예상\s*(?:수수료|수임료|계약\s*(?:금액|금))\s*(?:을|를|은|는)?\s*(.{1,24}?)\s*(?:으로|로)\s*(?:바꿔|고쳐|수정|변경|적어|넣어|해\s*줘|해줘)/
const squash = (v: string) => v.replace(/[\s·]+/g, '')
function salesEditCommand(t: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>>): ClientEditCommand | null {
  if (t.length < 10 || t.length > 70 || !SALES_VERB.test(t) || SALES_NOT.test(t) || negated(t) || askish(t)) return null
  const ref = REF_EDIT.exec(t)
  const interest = ref ? null : INTEREST_EDIT.exec(t)
  const fee = ref || interest ? null : FEE_EDIT.exec(t)
  if (!ref && !interest && !fee) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  const mk = (field: EditField, value: string, extra: Partial<ClientEditCommand> = {}): ClientEditCommand => ({ clientId: ids[0], field, value, heard: `${name} ${EDIT_FIELD_LABEL[field]} 적기`, ...extra })
  if (ref) return mk('salesReferrer', ref[1].replace(/\s+/g, ' ').trim())
  if (interest) {
    const said = squash(interest[1])
    const hit = SALES_INTERESTS.filter((x) => said.includes(squash(x)))
    if (!hit.length) return null
    return mk('salesInterest', hit.join(', '), { append: interest[2] === '추가' })
  }
  const won = spokenWon(fee?.[1] ?? '')?.won ?? null
  return won !== null && won > 0 ? mk('salesFee', String(won)) : null
}

/*
 * D-959 받기로 한 날 고치기 — '○○ 잔금 다음 주 금요일에 들어온대 · ○○ 계약금 20일에 준대 · ○○ 잔금 받을 날 12월 20일로 바꿔 줘'.
 * 업체 돈 탭의 '받기로 한 날' 칸(FeeItem.dueDate) — 어느 돈인지는 그 업체의 안 받은 돈에서 고른다(clientEditResult feeDueOutcome).
 * 남이 알려 준 소식('…들어온대 · 준대')도 바꾸는 말로 읽지만 늘 한 번 누르게(useClientAct askBeforeWrite) · 이미 받았다는 말 · 묻는 말은 아니다.
 */
const FEE_DUE_WORD = /(잔금|잔액|계약금|착수금|선금|중도금|성공\s*보수|성과\s*보수|수수료|대금|입금)/
const FEE_DUE_SAY = /(?:받기로\s*했|들어온대|들어온다고|들어올\s*거래|들어올\s*거라|준대|준다고|주신대|주신다고|보낸대|보낸다고|보내\s*준대|입금한대|입금한다고|입금하신대|입금\s*예정|들어올\s*예정|준다고\s*했|주기로\s*했|보내\s*주기로\s*했|입금하기로\s*했)/
const FEE_DUE_EDIT = /(?:받기로\s*한\s*날|받을\s*날|입금일|입금\s*날짜|입금\s*예정일|결제일|지급일)\s*(?:을|를|은|는)?\s*.{1,20}?\s*(?:으로|로)\s*(?:바꿔|고쳐|수정|변경|미뤄|당겨|옮겨|적어|해\s*줘|해줘)/
const FEE_DUE_NOT = /(\?|기억|메모|들어왔|받았|입금\s*됐|입금했|얼마|언제|몇|안\s*(?:들어|준|줘)|못\s*(?:받|준)|할\s*일|일정에|메모|알려\s*줘|청구|독촉)/
const FEE_DUE_DAY = /([월화수목금토일]요일|글피|모레|내일|\d{1,2}\s*월\s*\d{1,2}\s*일|(?<![\d.])\d{1,2}\s*일(?!\s*(?:동안|간))|\d{1,2}\s*\/\s*\d{1,2}|(?:19|20)\d{2}\s*년)/
function feeDueCommand(t: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>>, today: string): ClientEditCommand | null {
  if (!today || t.length < 8 || t.length > 60 || !FEE_DUE_WORD.test(t) || !(FEE_DUE_SAY.test(t) || FEE_DUE_EDIT.test(t)) || FEE_DUE_NOT.test(t) || negated(t)) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  // 날을 콕 집어 말했을 때만 — '잔금 다음 주에 준대' 같은 느슨한 말은 대화가 '들은 말' 로 받는다(D-767)
  if (!FEE_DUE_DAY.test(t)) return null
  // '3월분 3월 28일에 들어온대' — 어느 달 것인지는 따로 읽고 날짜에서 뺀다
  const feeMonth = monthOfTalk(t)
  const date = dateOfTalk(feeMonth ? t.replace(/\d{1,2}\s*월\s*(?:분|치|달\s*치)/, ' ') : t, today)
  if (!date) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  const feeWords = FEE_WORDS.filter(([, re]) => re.test(t)).map(([w]) => w)
  // 남이 알려 준 소식은 바꾸라는 말이 아니다 — 한 번 누르게
  return { clientId: ids[0], field: 'feeDue', value: date, heard: `${name} 받기로 한 날 고치기`, feeWords, ...(feeMonth ? { feeMonth } : {}), ...(FEE_DUE_EDIT.test(t) ? {} : { ask: true }) }
}

export function clientEditCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}, today = ''): ClientEditCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  // D-900 보유 인증 적기 — '…있다고 적어 줘' 는 '(으)로 바꿔 줘' 꼴이 아니라 아래 말끝 검사보다 먼저 본다
  const cert = certEditCommand(t, clients, aliases)
  if (cert) return cert
  // D-959 영업 칸(소개한 사람 · 관심 분야 · 예상 수수료) — '추가해 줘' 도 받으니 말끝 검사보다 먼저
  const sales = salesEditCommand(t, clients, aliases)
  if (sales) return sales
  // D-959 받기로 한 날 — '…들어온대' 소식도 받으니 말끝 검사보다 먼저
  const due = feeDueCommand(t, clients, aliases, today || new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10))
  if (due) return due
  if (t.length < 8 || t.length > 70 || NOT_EDIT.test(t) || !EDIT_VERB.test(t) || negated(t) || askish(t)) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  const mk = (field: EditField, value: string): ClientEditCommand => ({ clientId: ids[0], field, value, heard: `${name} ${EDIT_FIELD_LABEL[field]} 고치기` })
  const src = SOURCE_EDIT.exec(t)
  if (src) return mk('salesSource', SOURCE_VALUE.find(([re]) => re.test(src[1]))?.[1] ?? src[1])
  const email = EMAIL.exec(t)
  if (email && /(이메일|메일|email)/i.test(t)) return mk('contactEmail', email[0])
  const ph = PHONE.exec(t)
  if (ph && /(전화|연락처|휴대폰|핸드폰|폰|번호)/.test(t) && !/사업자|법인\s*번호|등록\s*번호/.test(t)) return mk('contactPhone', `${ph[1]}-${ph[2]}-${ph[3]}`)
  const staff = STAFF.exec(t)
  if (staff) return mk('employeeCount', `${Number(staff[1])}명`)
  const person = PERSON.exec(t)
  if (person) return mk('contactName', person[1].replace(/\s+/g, ' ').trim())
  const ceo = CEO.exec(t)
  if (ceo) return mk('representativeName', ceo[1])
  // D-839 회사 기본 정보 — 주소 · 설립일 · 사업자등록번호는 사실 창고 칸(출처 '상담 메모' · 회사 숫자와 같은 길) · 업종은 업체 칸
  const fact = (key: string, label: string, value: string): ClientEditCommand => ({ clientId: ids[0], field: 'fact', value, heard: `${name} ${label} 고치기`, fact: { key, label, value, display: value, asOf: '' } })
  const founded = FOUNDED.exec(t)
  if (founded) {
    const [y, m, d] = [Number(founded[1]), Number(founded[2]), Number(founded[3])]
    // 없는 날(13월 · 2월 30일)은 받지 않는다
    const real = new Date(Date.UTC(y, m - 1, d))
    if (m < 1 || m > 12 || real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) return null
    return fact('establishedAt', '설립일', `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  }
  const biz = BIZ_NO.exec(t)
  if (biz) return fact('businessNumber', '사업자등록번호', `${biz[1]}-${biz[2]}-${biz[3]}`)
  const addr = ADDRESS.exec(t)
  if (addr) {
    const value = addr[1].replace(/\s+/g, ' ').trim()
    return ADDRESS_LIKE.test(`${value} `) ? fact('businessAddress', '주소', value) : null
  }
  const ind = INDUSTRY.exec(t)
  if (ind) {
    // '제조업에서 도소매로 바꿔 줘' — 바꿀 값은 '에서' 뒤
    const value = ind[1].replace(/^.{1,14}?에서\s+/, '').replace(/\s+/g, ' ').trim()
    return value.length >= 2 ? mk('industry', value) : null
  }
  // D-800 회사 숫자 — 한 가지를 분명히 말했을 때만(둘 넘게 말하면 상담 메모 카드가 한 번에 받는다)
  const year = Number(today.slice(0, 4)) || new Date().getFullYear()
  const nums = talkNumbers(t, year).filter((n) => n.key !== 'employeeCount')
  if (nums.length === 1) return { clientId: ids[0], field: 'fact', value: nums[0].display, heard: `${name} ${nums[0].label} 고치기`, fact: nums[0] }
  return null
}

/**
 * D-928 바뀐 업체 정보 소식 — '한솔테크 담당자 김철수 과장으로 바뀌었어 · 전화번호 바뀌었어 010-1234-5678 · 다움에너지 주소 이전했어 서울 …· 직원 25명으로 늘었어'.
 * 예전에는 '전화번호 바뀌었어 010-…' 가 **예전 번호**를 보여 줬고 나머지는 아무 일도 안 됐다.
 * 고치는 말('…로 바꿔 줘')로 고쳐 같은 업체 정보 고치기에 태운다 — 소식이라 부르는 쪽이 한 번 누르게 한다. 새 값이 없으면('대표 바뀌었대') 받지 않는다.
 */
const FACT_CHANGED = /\s*(?:바뀌었|변경됐|변경되었|이전했|이사했|옮겼|늘었|줄었|됐)(?:어요|어|습니다|대요|대|다고\s*(?:해|했어|하네))?\s*[.!~]*/
export function factChangedSay(text: string): string | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 8 || t.length > 90 || /\?/.test(t)) return null
  const m = FACT_CHANGED.exec(t)
  if (!m) return null
  const before = t.slice(0, m.index).trim()
  const after = t.slice(m.index + m[0].length).trim().replace(/(?:으로|로)$/, '')
  // 만나고 온 말('통화했는데 직원 30명으로 늘었대')은 업체 기록(D-919)이 받는다 — 메모가 빠지지 않게
  if (/(?:는데|했고|통화|미팅|만났|방문)/.test(before)) return null
  // ① '… 김철수 과장으로 바뀌었어 · 25명으로 늘었어' — 새 값이 앞에(…로)
  if (!after && /(?:으로|로)$/.test(before)) return `${before} 바꿔 줘`
  // ② '전화번호 바뀌었어 010-… · 주소 이전했어 서울 …' — 새 값이 뒤에
  if (after && after.length >= 2 && !/(?:어|요|다)$/.test(after.split(' ').pop() ?? '')) {
    const field = /이전|이사|옮겼/.test(m[0]) && !/주소/.test(before) ? `${before} 주소` : before
    return `${field} ${after}로 바꿔 줘`
  }
  return null
}

/* ------------------------------------------------------------------ */
/* D-988 말로 업무 상태 바꾸기 — '○○ 정책자금 업무 시작해 줘 · ○○ 벤처 끝났어 · ○○ 특허 보류해 줘'      */
/* ------------------------------------------------------------------ */

/**
 * 업무 탭의 상태 칸(시작 전 · 진행 중 · 고객 회신 대기 · 완료 · 보류)을 말로. 이름을 말한 업체 하나 + 업무 이름 하나가 분명할 때만.
 *  - 시킨 말('…시작해 줘 · 완료로 바꿔 줘 · 보류 처리해 줘')은 바로 하고 [되돌리기] · 한 일을 말한 것('끝났어 · 시작했어')은 한 번 누르게
 *  - 묻는 말 · 하지 말라는 말 · 안 했다는 말 · 날짜가 있는 말(할 일 옮기기)은 받지 않는다 · 업무 이름이 둘 이상 맞으면 받지 않는다(지어내 고르지 않는다)
 *  - 업무 이름은 업무 탭에 보이는 항목(SERVICES — 팀장은 상품표 항목) — 짧은 이름 · 전체 이름 · 앞 낱말('벤처인증 (혁신성장유형)' → '벤처인증') · 끝말을 뗀 이름('벤처인증' → '벤처')
 */
const SVC_STATUS: readonly [ServiceStatus, RegExp][] = [
  ['done', /(?:끝났|끝냈|끝났습니다|마쳤|마무리\s*(?:했|됐|지었)|완료\s*(?:했|됐|되었|됨|처리|로|으로|야|입니다|예요|$))/],
  ['in_progress', /(?:시작|착수)\s*(?:해\s*줘|해줘|해\s*주세요|할게|하자|합니다|했(?:어|다|음|습니다)?|함|됐|처리)|진행\s*중\s*(?:으로|로)/],
  ['waiting_client', /(?:고객\s*)?(?:회신|답|자료)\s*(?:기다려|기다리는\s*중|대기)|회신\s*대기\s*(?:로|으로)?/],
  ['on_hold', /보류\s*(?:해\s*줘|해줘|해\s*주세요|했(?:어|다)?|로|으로|처리|함)|(?:업무를?|일을?)\s*(?:멈춰|중단)/],
]
/** 시킨 말 — 바로 한다 */
const SVC_ORDER = /(?:해\s*줘|해줘|해\s*주세요|(?:로|으로)\s*(?:바꿔|변경|돌려|옮겨|해)|처리\s*해)/
const SVC_NOT = /(\?|어디까지|언제|뭐|몇|얼마|왜|어떻게|됐나|했나|했니|됐니|끝났나|끝났니|인가|일까|할까|알려|보여|일정|할\s*일|할일|메모|기록해|서류|입금|받았|보냈|미팅|통화|계약)/
function svcNames(m: { label: string; shortLabel: string }): string[] {
  const out = new Set<string>()
  const add = (x: string) => {
    const v = x.replace(/\s+/g, ' ').trim()
    if (v.length >= 2) out.add(v)
  }
  add(m.shortLabel)
  add(m.label)
  add(m.label.split(/[\s·(]/)[0])
  add(m.shortLabel.replace(/(?:인증|설립|신청|대행|컨설팅|관리)$/, ''))
  return [...out]
}
const escRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** D-989 업무 이름은 띄어 말해도 — '벤처 인증 끝났어' · '법인 설립 마무리했어'(글자 사이 띄어쓰기를 가리지 않는다 · 상태 말이 바로 뒤에 붙어야 하는 것은 그대로) */
const looseName = (n: string) => [...n.replace(/\s+/g, '')].map(escRe).join('\\s*')
/** 업무 이름과 상태 말 사이에 올 수 있는 것 — '업무 · 일' · 조사 · '이제 · 지금 · 바로 · 드디어 · 오늘' 하나 */
const SVC_GLUE = '\\s*(?:업무|일)?\\s*(?:은|는|이|가|을|를|도)?\\s*(?:(?:이제|지금|바로|드디어|오늘)\\s*)?'
/**
 * 상태 말이 **업무 이름 바로 뒤에** 붙은 것만 — '기획 시작해 줘 — ○○ 정책자금 제안' 처럼 다른 낱말에 붙은 '시작해 줘' 로 업무 상태를 바꾸지 않는다.
 * 맞는 업무가 둘 이상이면 고르지 않는다.
 */
function namedServiceStatus(t: string): { key: string; label: string; status: ServiceStatus } | null {
  const hits = new Map<string, { key: string; label: string; status: ServiceStatus }>()
  for (const m of SERVICES) {
    for (const n of svcNames(m)) {
      // 이름 · 사이 말 · 상태 말을 한 식으로(사이 말이 상태 말의 앞 글자를 먹어도 되짚어 맞게)
      const st = SVC_STATUS.find(([, re]) => new RegExp(`(?:^|\\s)${looseName(n)}${SVC_GLUE}(?:${re.source})`).test(t))
      if (st && !hits.has(m.key)) hits.set(m.key, { key: m.key, label: m.shortLabel, status: st[0] })
    }
  }
  return hits.size === 1 ? [...hits.values()][0] : null
}

export function serviceStatusCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): ClientEditCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 50 || SVC_NOT.test(t) || HAS_DATE.test(t) || negated(t) || askish(t)) return null
  if (!SVC_STATUS.some(([, re]) => re.test(t))) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const svc = namedServiceStatus(t)
  if (!svc) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  return {
    clientId: ids[0],
    field: 'service',
    value: svc.status,
    heard: `${name} ${svc.label} 업무 → ${SERVICE_STATUS_LABEL[svc.status]}`,
    svc: { key: svc.key, label: svc.label, status: svc.status },
    ...(SVC_ORDER.test(t) ? {} : { ask: true }),
  }
}

/* ------------------------------------------------------------------ */
/* D-1080 말로 정책자금 신청 — '○○ 중진공 신청 준비해 줘' · '○○ 정책자금 접수했어'                        */
/* ------------------------------------------------------------------ */

const FUND_KOSME = /중진공|중소\s*벤처\s*기업\s*진흥/
const FUND_SEMAS = /소진공|소상공인\s*(?:시장\s*진흥|정책\s*자금|자금|대출)|성장\s*촉진\s*자금|신용\s*취약/
const FUND_ANY = /정책\s*자금/
/** 준비를 시키는 말 — '신청해 줘' 도 준비까지만 한다(신청은 대표님이 직접 낸다) */
const FUND_START = /신청\s*(?:준비\s*)?(?:를|을|좀)?\s*(?:시작\s*)?(?:해\s*줘|해줘|해\s*주세요|하자|할게|걸어\s*줘|넣어\s*줘|해\s*(?:놔|둬))/
const FUND_SENT = /(?:신청서?|접수|제출)\s*(?:를|을|도|까지)?\s*(?:했|냈|넣었|마쳤|완료\s*했|끝냈)(?:어|다|음|어요|습니다)?\s*[.!~]*$/
const FUND_NOT = /서류|문구|문자|카톡|안내|알려|보여|메모|기록|일정|할\s*일|약속|미팅|전화|까지|때|면\s|언제|얼마/

export function fundCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}, basic = false): ClientEditCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 8 || t.length > 50 || FUND_NOT.test(t) || HAS_DATE.test(t) || negated(t) || askish(t)) return null
  const org = FUND_SEMAS.test(t) ? 'semas' : FUND_KOSME.test(t) ? 'kosme' : ''
  if (!org && !FUND_ANY.test(t)) return null
  const sent = FUND_SENT.test(t)
  // 구독 고객 계정에는 정책자금 판정이 닫혀 있다 — 접수했다는 말(손으로 적은 건)만
  if (!sent && (basic || !FUND_START.test(t))) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  const what = org === 'kosme' ? '중진공' : org === 'semas' ? '소상공인 자금' : '정책자금'
  return { clientId: ids[0], field: 'fund', value: sent ? 'submitted' : 'start', heard: sent ? `${name} ${what} 접수` : `${name} ${what} 신청 준비`, fund: { do: sent ? 'submitted' : 'start', org }, ...(sent ? { ask: true } : {}) }
}
