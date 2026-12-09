/**
 * D-769 말로 쓰기 — 메모 · 비용 · 매출 적기 · '방금 거 취소' · 설정 말(규칙 · AI 아님).
 *
 *  메모        "한빛푸드 메모해 줘 대표님이 내년에 공장 옮긴대" · "…라고 기록해 줘" → 업무 일기 메모(그 업체에) · [되돌리기]
 *  비용 · 매출  "주유비 6만 원 비용으로 적어 줘" · "어제 점심 만 이천 원 비용 처리해 줘" · "강의료 50만 원 매출로 적어 줘"
 *              → 매출 · 비용 화면의 '쓴 돈' · '직접 적은 매출' 한 줄(분류는 낱말로 짐작 · 화면에서 고칠 수 있다) · [되돌리기]
 *  취소        "방금 거 취소해 줘" · "되돌려 줘" → 마지막으로 말로 한 일 되돌리기(5분 안)
 *  설정        "글자 크게 해 줘" · "글자 기본으로" · "할 일은 확인하고 넣어 줘" · "답은 소리로 읽어 줘"
 *
 * 쓰는 일은 묻지 않고 바로 하고 되돌리기를 준다(D-763 대표: "물어보지 말고 바로"). 지우기 · 외부 발송은 말로 하지 않는다.
 */
import type { UiThemeKey } from '../../types/ui'
import type { ContentWidth } from '../../lib/contentWidth'
import { koreanWon } from '../../lib/format'
import type { CostCategory, IncomeCategory } from '../finance/financeCore'
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import type { CommandResult } from './types'
import { dropLeadFiller, dropWordParticle } from '../homeAsk/todoCommand'
import { askish, forbids, negated } from './spoken'

const QUESTION = /(\?|어떻게|방법|되나요|될까|뭐야|어디서|왜)/

/* ------------------------------------------------------------------ */
/* 메모                                                                  */
/* ------------------------------------------------------------------ */

export interface MemoCommand {
  content: string
  clientId: string | null
}

const MEMO_VERB = /(?:(?:이라고|라고|고)\s*)?(?:메모|기록)\s*(?:좀\s*)?(?:해\s*(?:줘요|줘|주세요|줄래|둬|놔|놓아)?|(?:로\s*)?(?:남겨|적어)\s*(?:줘요|줘|주세요|줄래|둬|놔)?|해$)/
const MEMO_NOT = /(일정|할\s*일|할일|달력|스케줄|비용|매출|지출)/

/**
 * D-830 '○○ 메모 대표님이 다음 달에 다시 연락 달라고 하심' · '메모: 견적서 금요일까지' — 말끝 없이 '메모' 뒤에 적을 말을 붙인 꼴.
 * '메모' 앞은 비었거나 업체 이름뿐일 때만 · 메모를 보여 달라 · 묻는 말('○○ 메모 뭐 있어')은 아니다.
 */
const MEMO_PRE = /^(.{0,24}?)\s*메모\s*[:：]?\s+(.+)$/
const MEMO_PRE_NOT = /^(?:좀\s*)?(?:보여|알려|찾아|열어|뭐|무엇|있|없|어디|지워|삭제|목록|내용|확인|읽어|몇|어떻게|남겨|남길|남기|적어|적을|해\s*(?:줘|주세요|둬|놔)|해줘|쓰는|하는|기능|화면|칸|앱|장)|(?:\?|있어|있나|없어|돼|되나|뭐야|어때|할까|줄래)\s*$/
function memoPrefix(t: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>>): MemoCommand | null {
  const m = MEMO_PRE.exec(t)
  if (!m) return null
  const head = m[1].trim()
  const body = m[2].trim()
  if (body.replace(/\s/g, '').length < 4 || MEMO_PRE_NOT.test(body) || MEMO_NOT.test(head)) return null
  let clientId: string | null = null
  if (head) {
    // '메모' 앞 말은 업체 이름 하나뿐이어야 한다('오늘 회의 메모 …' 같은 말은 받지 않는다)
    const ids = findClients(head, clients, aliases)
    if (ids.length !== 1 || head.includes(' ') && !findClients(head.split(' ')[0] ?? '', clients, aliases).includes(ids[0])) return null
    const name = clients.find((c) => c.id === ids[0])?.companyName ?? ''
    const bare = head.replace(/(?:에|은|는|의)$/, '').replace(/\s|\(주\)|주식회사|㈜/g, '')
    if (bare.length > name.replace(/\s|\(주\)|주식회사|㈜/g, '').length) return null
    clientId = ids[0]
  }
  return { content: body.slice(0, 500), clientId }
}

export function memoCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): MemoCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 400) return null
  const m = MEMO_VERB.exec(t)
  if (!m) return memoPrefix(t, clients, aliases)
  if (MEMO_NOT.test(t.slice(0, m.index + m[0].length + 4))) return null
  const before = t.slice(0, m.index).trim()
  const after = t.slice(m.index + m[0].length).trim().replace(/^[:,\-—·]\s*/, '')
  // 물음('메모 어떻게 해?')은 아님 — 메모 글 안의 물음표는 괜찮다
  if (!after && QUESTION.test(before) && before.length < 12) return null
  const ids = findClients(t, clients, aliases)
  const clientId = ids.length === 1 ? ids[0] : null
  // 내용 — 동사 뒤 글이 있으면 그것(앞은 업체 이름), 없으면 앞 글에서 업체 이름 · 토씨를 뗀 것
  let content = after
  if (!content) {
    content = before
    if (clientId) {
      // 맨 앞 낱말이 그 업체를 가리키면(이름 · 별명) 뗀다 — '한솔테크 대표님이 …' → '대표님이 …'
      const first = content.split(' ')[0] ?? ''
      if (first && content.includes(' ') && findClients(first, clients, aliases).includes(clientId)) content = content.slice(first.length).trim()
    }
  }
  content = content.replace(/\s*(?:이라고|라고)$/, '').replace(/^['"‘“]|['"’”]$/g, '').trim()
  if (content.replace(/\s/g, '').length < 2) return null
  // D-805 '○○ 메모해 줘' 처럼 적을 말이 없으면(남은 것이 업체 이름뿐) 메모가 아니다 — 무엇을 적을지 대화가 묻는다
  if (clientId && !content.includes(' ') && findClients(content, clients, aliases).includes(clientId)) return null
  return { content: content.slice(0, 500), clientId }
}

/* ------------------------------------------------------------------ */
/* 비용 · 매출 적기                                                       */
/* ------------------------------------------------------------------ */

export interface MoneyWrite {
  kind: 'expense' | 'income'
  name: string
  amount: number
  /** YYYY-MM-DD */
  date: string
  category: CostCategory | IncomeCategory
  clientId: string | null
  /** D-778 '썼어 · 들어왔어' 처럼 시킨 말이 아니면 — 바로 적지 않고 결과 한 장에서 한 번 누르게 한다 */
  ask?: boolean
}

/** D-778 적으라는 말은 없지만 돈을 썼다 · 들어왔다는 말(업체 이름이 없을 때만 — 업체 이야기는 그 업체 수금 · 들은 말 길로) */
const COST_CASUAL = /(?:썼|결제했|냈|지출했|샀|긁었|계산했|나갔)(?:어요|어|다|음|네|습니다)?\s*[.!~]*$/
const INCOME_CASUAL = /(?:들어왔|입금\s*됐|입금\s*되었|받았)(?:어요|어|다|음|네|습니다)?\s*[.!~]*$/

const COST_WORD = /(비용|지출|경비)/
/** D-818 '택시비 2만 원 적어 줘' — '비용으로' 를 붙이지 않아도 이름이 쓴 돈 꼴(…비 · …값 · …요금)이면 쓴 돈으로 알아듣는다(바로 적지 않고 한 번 누르게) */
const COST_NAME = /(?:^|\s)(?!준비|대비|낭비)[가-힣A-Za-z]{1,8}(?:비|값|요금)(?=\s|$)|(?:^|\s)요금(?=\s|$)|주차료|통행료|이용료|사용료|구독료|배송료/
/** 앞날 · '…하기' 가 섞인 말('내일 택시비 2만 원 챙기기 넣어 줘')은 할 일이다 */
const COST_NAME_NOT = /(내일|모레|글피|다음\s*(?:주|달)|담주|[월화수목금토일]요일|\d{1,2}\s*시(?:\s|에|$)|[가-힣]기(?:\s|$))/
const COST_NAME_ORDER = /(?:적어|넣어|추가해|올려|등록해)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|둬|놔)\s*[.!~]*$/
const INCOME_WORD = /(매출|수입)/
const WRITE_VERB = /(적어|넣어|추가|기록|처리|올려|등록|잡아)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|둬|놔)?|(?:비용|지출|경비|매출|수입)\s*(?:으로|로)?\s*$/
const COST_CAT: readonly [CostCategory, RegExp][] = [
  ['travel', /(주유|기름|택시|교통|주차|톨비|통행료|기차|KTX|ktx|버스|지하철|항공|비행기|숙박|출장)/],
  ['meal', /(점심|저녁|아침|식대|식비|밥|커피|카페|회식|간식|다과)/],
  ['marketing', /(광고|홍보|마케팅|전단|명함|현수막)/],
  ['telecom', /(통신|인터넷|휴대폰\s*요금|전화\s*요금)/],
  ['office', /(사무|문구|프린터|토너|복사|용지|택배|우편|등기)/],
  ['outsourcing', /(외주|용역|디자인\s*비|번역)/],
  ['tax', /(세금|부가세|원천세|지방세|면허세)/],
  ['fee', /(수수료|이체\s*수수료|중개)/],
  ['ai', /(GPT|지피티|클로드|제미나이|AI\s*구독|챗지피티)/i],
  ['software', /(구독|프로그램|소프트웨어|라이선스|도메인|호스팅|서버)/],
]
const INCOME_CAT: readonly [IncomeCategory, RegExp][] = [
  ['lecture', /(강의|교육|특강|세미나)/],
  ['commission', /(수수료|중개|소개비)/],
  ['grant', /(지원금|보조금|장려금)/],
  ['consulting', /(컨설팅|자문|상담료|착수금|성공\s*보수)/],
]

const minus = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

/**
 * 말한 돈 한 조각 — '6만 원' · '23,000원' · '9천 원' · '만 2000 원'(만 이천 원) · '1억 2천'.
 * 숫자 · 단위(억 만 천 백 십)가 이어진 덩어리 + '원', 또는 '원' 없이 큰 단위(만 · 억)로 끝나는 덩어리.
 * '점심만 2000원' 의 '만' 처럼 낱말에 붙은 토씨는 단위로 읽지 않는다(앞이 한글이면 거기서 시작하지 않는다).
 */
export function spokenWon(text: string): { won: number; raw: string } | null {
  const UNIT = '(?:\\d[\\d,.]*|[억만천백십])'
  const re = new RegExp(`(?<![가-힣\\d,.])(${UNIT}(?:\\s*${UNIT})*)\\s*원|(?<![가-힣\\d,.])(\\d[\\d,.]*\\s*(?:억|만)(?:\\s*\\d[\\d,.]*\\s*(?:만|천))?)(?![가-힣]*원)`, 'g')
  for (const m of text.matchAll(re)) {
    const body = (m[1] ?? m[2] ?? '').replace(/\s/g, '')
    if (!/\d|[억만천백]/.test(body)) continue
    const won = koreanWon(body)
    if (won && won > 0) return { won, raw: m[0].trim() }
  }
  return null
}

export function moneyWrite(text: string, today: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): MoneyWrite | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 120 || QUESTION.test(t)) return null
  const ids = findClients(t, clients, aliases)
  const clientId = ids.length === 1 ? ids[0] : null
  const told = WRITE_VERB.test(t) && (COST_WORD.test(t) || INCOME_WORD.test(t))
  // D-778 시킨 말이 아니어도 '주유비 6만 원 썼어' · '강의료 50만 원 들어왔어'(업체 이름 없이 · 80자 안) → 한 번 누르면 적는다
  const namedCost = !told && ids.length === 0 && t.length <= 60 && COST_NAME_ORDER.test(t) && COST_NAME.test(t) && !COST_NAME_NOT.test(t) && !INCOME_CAT.some(([, re]) => re.test(t))
  // D-830 '점심값 2만 원' — 말끝 없이 이름(…비 · …값 · …요금) + 금액뿐인 말도 쓴 돈일 수 있다(한 번 누르게)
  const bareCost = !told && ids.length === 0 && t.length <= 24 && /원\s*$/.test(t) && COST_NAME.test(t) && !COST_NAME_NOT.test(t) && !INCOME_CAT.some(([, re]) => re.test(t))
  const casualCost = !told && ids.length === 0 && t.length <= 80 && (COST_CASUAL.test(t) || namedCost || bareCost)
  const casualIncome = !told && !casualCost && ids.length === 0 && t.length <= 80 && INCOME_CASUAL.test(t)
  const cost = told ? COST_WORD.test(t) : casualCost
  const income = told ? !cost && INCOME_WORD.test(t) : casualIncome
  if (!cost && !income) return null
  // D-804 '주유비 6만 원 안 썼어 · 안 들어왔어' 는 적을 돈이 아니다 · 시킨 말이어도 '적지 마' 는 적지 않는다
  if (told ? forbids(t) : negated(t)) return null
  // D-807 '비용으로 적어도 돼 · 적어야 해' 는 적으라는 말이 아니다
  if (askish(t)) return null
  if (/(일정|할\s*일|할일|달력|얼마야|얼마\s*(?:썼|들|나갔)|알려|보여|정리)/.test(t)) return null
  if (!told && /(메모|기록해|서류|계약서|견적|자료|연락|전화|문자|메일|답장|회신)/.test(t)) return null
  const found = spokenWon(t)
  if (!found) return null
  const amount = found.won
  if (!(amount > 0) || amount > 10_000_000_000) return null
  // D-800 업체 이름과 같이 말한 '매출' 은 그 회사의 매출(회사 정보)일 수 있다 — 해 말(작년 · 올해) · 1억 이상 · '30억으로 · 30억이래' 는
  // 내 장부에 들어온 돈으로 적지 않는다(업체 정보 고치기 clientEdit · 상담 메모 카드가 받는다). '○○ 강의료 50만 원 매출로 적어 줘' 는 그대로.
  // D-836 '○○ 수입 30억으로 적어 줘 · 수익 30억' 도 같다 — 그 회사의 숫자를 내 장부에 들어온 돈으로 적지 않는다
  if (clientId && income && /(매출|수입|수익)/.test(t) && !/(수수료|컨설팅|자문|강의|착수금|성공\s*보수|입금|받았|들어왔)/.test(t)) {
    const raw = found.raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (/(작년|올해|전년|지난해|재작년|\d{4}\s*년|연\s*(?:매출|수입|수익)|매출액)/.test(t) || amount >= 100_000_000 || new RegExp(`${raw}\\s*(?:으로|로|이래|래|이라고|라고|이야|이에요|입니다)`).test(t)) return null
  }
  const date = /그저께|그제/.test(t) ? minus(today, 2) : /어제/.test(t) ? minus(today, 1) : today
  // 이름 — 금액 · 날짜 말 · 시키는 말 · '비용으로' 를 뗀 나머지
  let name = t.replace(found.raw, ' ')
  name = name
    .replace(/(오늘|어제|그저께|그제|방금|아까)(?:에|는|은)?/g, ' ')
    .replace(/(?:비용|지출|경비|매출|수입)\s*(?:으로|로|에|처리)?/g, ' ')
    .replace(/(?:적어|넣어|추가|기록|처리|올려|등록|잡아)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|둬|놔)?/g, ' ')
    .replace(/(?:썼|냈|결제했|긁었|샀|지출했|계산했|들어왔|받았|입금\s*됐|입금\s*되었)(?:어요|어|다|음|네|습니다)?\s*[.!~]*$/g, ' ')
    .replace(/(?:썼어|썼음|썼다|냈어|냈음|결제했어|긁었어|나갔어|지출했어|들어왔어|받았어|입금됐어)(?:요)?/g, ' ')
    .replace(/(?:^|\s)(?:좀|그거|이거|해\s*줘|해줘|줘|으로|로)(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  name = name.split(' ').map(dropWordParticle).join(' ').replace(/(?:으로|로|을|를|이|가|은|는)$/, '').trim()
  // 시킨 말이 아닌데 무엇에 쓴 돈인지도 없으면('5만 원 썼어') 적을 것이 없다 — 대화로
  if (!told && name.replace(/\s/g, '').length < 2) return null
  if (name.replace(/\s/g, '').length < 1) name = cost ? '쓴 돈' : '들어온 돈'
  const category = cost ? (COST_CAT.find(([, re]) => re.test(t))?.[0] ?? 'etc') : (INCOME_CAT.find(([, re]) => re.test(t))?.[0] ?? 'etc')
  return { kind: cost ? 'expense' : 'income', name: name.slice(0, 60), amount, date, category, clientId, ...(told ? {} : { ask: true }) }
}

/* ------------------------------------------------------------------ */
/* 방금 거 취소                                                           */
/* ------------------------------------------------------------------ */

const UNDO = /^(?:잘못\s*(?:적었|넣었|했|눌렀|말했|들어갔)(?:어요?|네요?|다|습니다)?[,.]?\s*)?(?:방금|아까|좀\s*전|조금\s*전|마지막)?(?:에)?\s*(?:(?:한|시킨|말한|넣은|적은|등록한)\s*)?(?:거|것|건|일|그거)?\s*(?:을|를)?\s*(?:다시\s*)?(?:취소|되돌려|되돌리|원래대로|무르|물러)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|놔|$)/

/** '방금 넣은 거 지워 줘' — 방금 말로 한 일을 지우라는 말은 취소다(다른 것을 지우라는 말은 refuseAsk) */
const UNDO_DELETE = /^(?:방금|아까|좀\s*전|조금\s*전|마지막)(?:에)?\s*(?:넣은|적은|한|만든|등록한|올린|말한)?\s*(?:거|것|건|일|그거|할\s*일|메모|비용|매출)?\s*(?:을|를)?\s*(?:지워|삭제|없애|빼)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|버려|$)/

const LAST_NOUN_DELETE = /^마지막\s*(?:할\s*일|일정|메모|비용|매출)\s*(?:을|를)?\s*(?:지워|삭제|없애|빼)/

export function undoCommand(text: string): boolean {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/[.!~]+$/, '')
  if (t.length < 2 || t.length > 24) return false
  // D-817 '마지막 할 일 지워 줘' 는 목록의 마지막 줄일 수도 있다 — 방금 한 일(다른 종류일 수 있다)을 되돌리지 않고 지우는 곳을 알려 준다(refuseAsk)
  //   '마지막에 넣은 할 일 지워 줘' · '마지막 거 지워 줘' · '방금 할 일 지워 줘' 는 그대로 취소
  if (LAST_NOUN_DELETE.test(t)) return false
  return UNDO.test(t) || UNDO_DELETE.test(t)
}

/* ------------------------------------------------------------------ */
/* D-777 말로 하지 않는 일 — 지우기                                         */
/* ------------------------------------------------------------------ */

export interface RefuseCommand {
  /** 무엇을 지우라는 말인가(갈 화면을 고른다) */
  target: 'client' | 'todo' | 'money' | 'memo' | 'other' | 'send'
  clientId: string | null
  /** D-830 '내일 미팅 취소해 줘 · ○○ 미팅 취소됐어' — 잡아 둔 약속을 없애 달라는 말(지우기와 같은 안내 · 말만 '취소') */
  cancel?: boolean
}

const DELETE = /(?:삭제|지워|지우|없애|제거)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|버려|하자|해|$)/
const DELETE_NOT = /(\?|어떻게|방법|되나|돼요|될까|지워지|삭제\s*되|삭제\s*돼|지웠|삭제했|메모해|기록해|라고|다고|달라고|일정에|넣어)/

/** 지우라는 말 — 말로는 지우지 않는다(잘못 알아들으면 되돌릴 수 없다). 어디서 지우는지만 알려 준다 */
/** D-830 잡아 둔 약속을 취소해 달라는 말 · 취소됐다는 말 — '방금 거 취소'(되돌리기)와 다르다 */
const CANCEL_MEET = /(미팅|약속|일정|방문|통화|상담|회의|식사|점심|저녁|교육|강의|세미나|촬영|출장)\s*(?:이|가|은|는|을|를|도)?\s*(?:취소|캔슬)\s*(?:해\s*(?:줘요?|주세요|줄래)|해줘|시켜\s*줘|됐어요?|됐대요?|됐음|됨|되었어요?|됐습니다|$)/
const CANCEL_NOT = /(\?|어떻게|방법|되나|될까|해도|하면|할까|취소했|라고|다고|달라고|일정에|넣어|메모|기록)/

export function refuseAsk(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): RefuseCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/[.!~]+$/, '')
  if (t.length >= 5 && t.length <= 40 && CANCEL_MEET.test(t) && !CANCEL_NOT.test(t) && !/^(?:방금|아까|좀\s*전|조금\s*전)/.test(t)) {
    const cids = findClients(t, clients, aliases)
    return { target: 'todo', clientId: cids.length === 1 ? cids[0] : null, cancel: true }
  }
  if (t.length < 4 || t.length > 40 || !DELETE.test(t) || DELETE_NOT.test(t)) return null
  const ids = findClients(t, clients, aliases)
  const clientId = ids.length === 1 ? ids[0] : null
  const target = /(할\s*일|할일|일정|약속|스케줄)/.test(t) ? 'todo' : /(비용|매출|지출|수입|결제|구독)/.test(t) ? 'money' : /메모|일기/.test(t) ? 'memo' : clientId ? 'client' : 'other'
  return { target, clientId }
}

const SEND = /(문자|카톡|카카오톡|메일|이메일|알림톡|메시지|메세지)\s*(?:를|을|로|으로|좀)?\s*(?:하나\s*)?(?:보내|전송|발송|날려)\s*(?:줘요|줘|주세요|줄래|하자|해|$)/
const SEND_NOT = /(\?|어떻게|방법|보냈|문구|글|써\s*줘|보여|라고|다고|일정에|할\s*일)/

/**
 * D-824 보내 달라는 말('고객한테 문자 보내 줘' · '카톡으로 보내 줘') — 말로는 밖으로 보내지 않는다(외부 발송은 사람이 누른다).
 * 보낼 글을 만들어 주는 길을 알려 준다. 다른 길잡이(보낼 문구 · 서류 요청 문구)가 받지 않은 말만 여기로 온다.
 */
export function sendAsk(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): RefuseCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/[.!~]+$/, '')
  if (t.length < 5 || t.length > 40 || !SEND.test(t) || SEND_NOT.test(t) || negated(t) || askish(t)) return null
  const ids = findClients(t, clients, aliases)
  return { target: 'send', clientId: ids.length === 1 ? ids[0] : null }
}

/** 지우기 안내 한 장 */
export function refuseResult(cmd: RefuseCommand, clientName = ''): CommandResult {
  if (cmd.target === 'send') {
    const who = clientName || '○○'
    return {
      kind: 'refuse',
      ok: false,
      title: '문자 · 카톡은 여기서 직접 보내지 않아요 — 보낼 글을 만들어 드리면 복사해서 보내세요',
      heard: ['보내기'],
      rows: [],
      notes: ['보낸 뒤 [보냈어요] 를 누르면 그 업체 기록에 남아요'],
      says: [`${who} 입금 안내 문자 보여 줘`, `${who} 서류 요청해 줘`, '오늘 보낼 안내 뭐 있어'],
      links: cmd.clientId ? [{ label: '업체 화면 열기', path: `/ops/clients/${encodeURIComponent(cmd.clientId)}` }] : [],
      aiText: '',
    }
  }
  const link =
    cmd.target === 'todo'
      ? { label: '일정에서 보기', path: '/ops/calendar' }
      : cmd.target === 'money'
        ? { label: '매출 · 비용 열기', path: '/money' }
        : cmd.target === 'client' && cmd.clientId
          ? { label: '업체 화면 열기', path: `/ops/clients/${encodeURIComponent(cmd.clientId)}` }
          : { label: '오늘 열기', path: '/' }
  const where = cmd.target === 'todo' ? '할 일을 눌러 연 창' : cmd.target === 'money' ? '매출 · 비용 화면의 그 줄' : cmd.target === 'client' ? `${clientName || '업체'} 화면의 [더보기]` : cmd.target === 'memo' ? '업무 일기의 그 줄' : '그 화면'
  return {
    kind: 'refuse',
    ok: false,
    title: cmd.cancel ? '잡아 둔 약속은 말로 지우지 않아요 — 잘못 알아들으면 되돌릴 수 없어서요' : '지우기는 말로 하지 않아요 — 잘못 알아들으면 되돌릴 수 없어서요',
    heard: [cmd.cancel ? '약속 취소' : '지우기'],
    rows: [{ label: '지우는 곳', value: where }],
    notes: [cmd.cancel ? "날짜만 바뀐 것이면 '○○ 미팅 금요일로 옮겨 줘' 라고 말해 보세요" : cmd.target === 'todo' ? "끝낸 일이면 '○○ 끝났어' · 미룰 일이면 '○○ 내일로 미뤄 줘' 라고 말해 보세요" : "방금 말로 한 일은 '방금 거 취소해 줘' 로 되돌릴 수 있어요"],
    links: [link],
    aiText: '',
  }
}

/* ------------------------------------------------------------------ */
/* 설정 말                                                               */
/* ------------------------------------------------------------------ */

export type SettingCommand =
  | { key: 'text-scale'; value: 'up' | 'down' | 'default' | 'large' | 'extra_large'; heard: string }
  | { key: 'voice-todo'; value: 'auto' | 'confirm'; heard: string }
  | { key: 'speak'; value: 'on' | 'off'; heard: string }
  /** D-810 화면 테마 9가지 — 이름 · 색 말로('테마 초록으로') · 'next' = 다음 테마로 */
  | { key: 'theme'; value: UiThemeKey | 'next'; heard: string }
  /** D-810 PC 본문 폭 3단계 */
  | { key: 'width'; value: ContentWidth; heard: string }
  /** D-810 마우스 안내 카드 */
  | { key: 'guide-hover'; value: 'on' | 'off'; heard: string }
  /** D-810 왼쪽 메뉴 접기 · 펼치기(PC) */
  | { key: 'nav'; value: 'fold' | 'open'; heard: string }
  /** D-810 없는 설정을 시킨 말(다크 모드) — 없다고 알려 주고 있는 것을 안내한다 */
  | { key: 'none'; what: 'dark'; heard: string }

const DO = /(해\s*줘|해줘|바꿔|해\s*주세요|줘|켜|꺼|으로$|로$|하게$|해$|크게$|작게$|키워$|줄여$)/
/** D-810 테마를 부르는 말 → 테마 열쇠(앞의 것이 먼저 — '네이비 골드' 가 '네이비' 보다 먼저) */
const THEME_WORDS: readonly [UiThemeKey, RegExp, string][] = [
  ['navy-gold', /네이비\s*골드|남색\s*(?:에\s*)?금/, '네이비 골드'],
  ['emerald-gold', /에메랄드|초록|녹색|그린/, '에메랄드 골드'],
  ['forest-sage', /포레스트|세이지|숲\s*색|숲색/, '포레스트 세이지'],
  ['deep-teal', /딥\s*틸|청록|틸\s*(?:색|로|으로)/, '딥 틸'],
  ['burgundy', /버건디|와인|자주|빨간|빨강|붉은/, '버건디 슬레이트'],
  ['plum-indigo', /플럼|인디고|보라/, '플럼 인디고'],
  ['steel', /스틸|플래티넘|강철|회색|은색|밝은\s*(?:색|테마|걸로)|옅은\s*(?:색|테마|걸로)/, '스틸 플래티넘'],
  ['navy-blue', /네이비|남색|파란|파랑|블루/, '딥 네이비 블루'],
  ['onyx-gold', /오닉스|기본|원래|처음|검정|검은|블랙|무채색/, '오닉스 골드'],
]
/** 화면 테마 이야기가 아닌 '테마'(콘텐츠 · 글의 주제) */
const THEME_NOT = /(콘텐츠|글|영상|주제|마케팅|채널|이번\s*주|다음\s*주|홈페이지|제안서|보고서|대본)/

export function settingCommand(text: string): SettingCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/[.!~]+$/, '')
  if (t.length < 4 || t.length > 40 || QUESTION.test(t)) return null
  // D-824 불편하다는 말도 시킨 말로 — '글자가 너무 작아' · '글씨가 안 보여' → 한 단계 크게 · '글자가 너무 커' → 한 단계 작게([되돌리기] 가 같이 나온다)
  if (/^(?:화면\s*)?(?:글자|글씨|폰트)(?:가|는|이)?\s*(?:너무|좀|많이|조금)?\s*(?:작아(?:요|서)?|작다|작네(?:요)?|안\s*보여(?:요)?|잘\s*안\s*보여(?:요)?|침침해(?:요)?)$/.test(t)) return { key: 'text-scale', value: 'up', heard: '글자 한 단계 크게' }
  if (/^(?:화면\s*)?(?:글자|글씨|폰트)(?:가|는|이)?\s*(?:너무|좀|많이|조금)?\s*(?:커(?:요|서)?|크다|크네(?:요)?)$/.test(t)) return { key: 'text-scale', value: 'down', heard: '글자 한 단계 작게' }
  // D-830 '화면이 너무 좁아 · 본문이 너무 넓어' — 본문 폭(PC)
  if (/^(?:화면|본문|내용)(?:이|은|는|\s*폭이)?\s*(?:너무|좀|많이|조금)\s*(?:좁아(?:요)?|좁다|좁네(?:요)?|답답해(?:요)?)$/.test(t)) return { key: 'width', value: 'wide', heard: "본문 폭 '넓게'" }
  if (/^(?:화면|본문|내용)(?:이|은|는|\s*폭이)?\s*(?:너무|좀|많이|조금)\s*(?:넓어(?:요)?|넓다|넓네(?:요)?|휑해(?:요)?)$/.test(t)) return { key: 'width', value: 'narrow', heard: "본문 폭 '좁게'" }
  if (/(글자|글씨|폰트)/.test(t) && DO.test(t)) {
    if (/(매우|아주|제일|가장|엄청|최대)\s*(크게|키워)/.test(t)) return { key: 'text-scale', value: 'extra_large', heard: "글자 '매우 크게'" }
    if (/(기본|원래|보통|표준)/.test(t)) return { key: 'text-scale', value: 'default', heard: "글자 '기본'" }
    if (/(크게|키워|크기\s*(?:올려|늘려)|더\s*크)/.test(t)) return { key: 'text-scale', value: 'up', heard: '글자 한 단계 크게' }
    if (/(작게|줄여|더\s*작)/.test(t)) return { key: 'text-scale', value: 'down', heard: '글자 한 단계 작게' }
    return null
  }
  // D-814 보기 설정을 바꾸는 말도 하지 말라는 말 · 해도 되냐는 말은 받지 않는다('테마 바꾸지 마' · '메뉴 접어도 돼' — D-804 · D-807 과 같은 원칙 · 소리 끄는 말 '읽지 마' 는 아래 그대로)
  if (/(테마|화면\s*색|다크|야간|어둡|본문|화면\s*(?:폭|너비|좀|더|넓|좁)|안내\s*카드|마우스|메뉴|사이드바|목차)/.test(t) && !/(소리|음성|목소리|읽)/.test(t) && (negated(t) || askish(t))) return null
  // D-810 어두운 화면은 없다 — 없는 것을 있는 척하지 않고 알려 준다(테마 9가지 안내)
  if (/(다크\s*모드|다크모드|야간\s*모드|밤\s*모드|어두운\s*(?:화면|모드|테마|색)|(?:화면|테마|배경)\s*(?:좀\s*)?(?:어둡게|검게|까맣게))/.test(t) && (DO.test(t) || /모드$/.test(t))) return { key: 'none', what: 'dark', heard: '어두운 화면(다크 모드)' }
  // D-810 화면 테마 — '테마 초록으로 바꿔 줘' · '화면 색 남색으로' · '테마 바꿔 줘'(다음 테마) · '테마 원래대로'
  if (/(테마|화면\s*색)/.test(t) && !THEME_NOT.test(t) && (DO.test(t) || /(대로|색)$/.test(t))) {
    const hit = THEME_WORDS.find(([, re]) => re.test(t))
    if (hit) return { key: 'theme', value: hit[0], heard: `화면 테마 '${hit[2]}'` }
    if (/(바꿔|바꾸|변경|다른\s*(?:색|테마|걸로)|다음\s*(?:색|테마|걸로))/.test(t)) return { key: 'theme', value: 'next', heard: '화면 테마 다음 것으로' }
    return null
  }
  // D-810 본문 폭(PC) — '화면 넓게 해 줘' · '본문 폭 좁게' · '화면 폭 보통으로'
  if (/(본문|화면|내용)\s*(?:폭|너비)|^(?:화면|본문)\s*(?:좀\s*)?(?:더\s*)?(?:넓게|좁게)/.test(t) && DO.test(t)) {
    if (/넓/.test(t)) return { key: 'width', value: 'wide', heard: "본문 폭 '넓게'" }
    if (/좁/.test(t)) return { key: 'width', value: 'narrow', heard: "본문 폭 '좁게'" }
    if (/(보통|기본|원래|중간)/.test(t)) return { key: 'width', value: 'normal', heard: "본문 폭 '보통'" }
    return null
  }
  // D-810 마우스 안내 카드 — '안내 카드 꺼 줘' · '마우스 설명 켜 줘'
  if (/(안내\s*카드|마우스\s*(?:안내|설명))/.test(t)) {
    if (/(꺼|끄|없애|안\s*뜨게|그만)/.test(t)) return { key: 'guide-hover', value: 'off', heard: '마우스 안내 카드 끔' }
    if (/(켜|뜨게|보이게|다시)/.test(t)) return { key: 'guide-hover', value: 'on', heard: '마우스 안내 카드 켬' }
    return null
  }
  // D-810 왼쪽 메뉴(PC) — '메뉴 접어 줘' · '사이드바 펼쳐 줘'
  if (/^(?:왼쪽\s*)?(?:메뉴|사이드바|목차)\s*(?:좀\s*)?(?:접어|접기|줄여|숨겨|아이콘만)/.test(t)) return { key: 'nav', value: 'fold', heard: '왼쪽 메뉴 접기' }
  if (/^(?:왼쪽\s*)?(?:메뉴|사이드바|목차)\s*(?:좀\s*)?(?:펼쳐|펴\s*줘|펴줘|넓혀|넓게|다시\s*보이게)/.test(t)) return { key: 'nav', value: 'open', heard: '왼쪽 메뉴 펼치기' }
  if (/(할\s*일|할일|일정)/.test(t) && /(확인\s*(?:하고|후|받고)|물어\s*보고|묻고)\s*(?:넣|올|등록)/.test(t)) return { key: 'voice-todo', value: 'confirm', heard: "말로 할 일 넣기 '확인 후'" }
  if (/(할\s*일|할일|일정)/.test(t) && /(바로|묻지\s*말고|물어보지\s*말고|확인\s*없이)\s*(?:넣|올|등록)/.test(t)) return { key: 'voice-todo', value: 'auto', heard: "말로 할 일 넣기 '바로'" }
  // D-805 읽어 주는 중에 짧게 — '그만 읽어' · '읽지 마' · '소리 꺼 줘' · '조용히 해 줘'(읽던 것도 그 자리에서 멈춘다) · '소리 켜 줘'
  if (/^(?:이제\s*)?(?:그만\s*읽어(?:\s*줘)?|읽지\s*마(?:세요)?|(?:소리|음성|목소리)\s*(?:좀\s*)?(?:꺼|끄)\s*(?:줘|주세요)?|조용히\s*(?:좀\s*)?해\s*(?:줘|주세요)?)$/.test(t)) return { key: 'speak', value: 'off', heard: '답 소리로 읽기 끔' }
  if (/^(?:소리|음성|목소리)\s*(?:좀\s*)?켜\s*(?:줘|주세요)?$/.test(t)) return { key: 'speak', value: 'on', heard: '답 소리로 읽기 켬' }
  if (/(소리|음성|목소리|읽어)/.test(t) && /(답|결과|대답)/.test(t)) {
    if (/(꺼|끄|하지\s*마|읽지\s*마|그만|안\s*읽|조용)/.test(t)) return { key: 'speak', value: 'off', heard: '답 소리로 읽기 끔' }
    if (/(켜|읽어\s*줘|들려|말해\s*줘|소리로)/.test(t)) return { key: 'speak', value: 'on', heard: '답 소리로 읽기 켬' }
  }
  return null
}
