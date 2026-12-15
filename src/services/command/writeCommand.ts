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
  /** D-904 가리키는 말로 이어받은 것('그 업체 메모해 줘 …') — 그 업체가 맞는지 보여 주고 한 번 누르게 */
  ask?: boolean
}

// D-844 '메모 추가해 줘 …'('추가해 줘' 가 메모 글에 섞여 들어가던 것) · '특이사항 적어 줘 … · 상담 내용 적어 줘 …'(메모라는 낱말이 없어 못 알아듣던 것)
const MEMO_VERB =
  /(?:(?:이라고|라고|고)\s*)?(?:(?:메모|기록)\s*(?:좀\s*)?(?:해\s*(?:줘요|줘|주세요|줄래|둬|놔|놓아)?|(?:로\s*)?(?:남겨|적어|추가해|달아)\s*(?:줘요|줘|주세요|줄래|둬|놔)?|해$)|(?:특이\s*사항|상담\s*내용|통화\s*내용|미팅\s*내용|회의\s*내용)(?:으로|로|을|를)?\s*(?:좀\s*)?(?:남겨|적어|기록해|추가해)\s*(?:줘요|줘|주세요|줄래|둬|놔))/
const MEMO_NOT = /(일정|할\s*일|할일|달력|스케줄|비용|매출|지출)/

/**
 * D-830 '○○ 메모 대표님이 다음 달에 다시 연락 달라고 하심' · '메모: 견적서 금요일까지' — 말끝 없이 '메모' 뒤에 적을 말을 붙인 꼴.
 * '메모' 앞은 비었거나 업체 이름뿐일 때만 · 메모를 보여 달라 · 묻는 말('○○ 메모 뭐 있어')은 아니다.
 */
const MEMO_PRE = /^(.{0,24}?)\s*메모\s*[:：]?\s+(.+)$/
const MEMO_PRE_NOT = /^(?:좀\s*)?(?:보여|알려|찾아|열어|뭐|무엇|있|없|어디|지워|삭제|목록|내용|확인|읽어|몇|어떻게|남겨|남길|남기|적어|적을|해\s*(?:줘|주세요|둬|놔)|해줘|쓰는|하는|기능|화면|칸|앱|장)/
/** 묻는 말끝 — 짧은 글이거나 물음표가 있을 때만 묻는 말로 본다(D-914 '○○ 메모 대표님이 내년 확장 계획 있음' 은 '있어' 로 고쳐 읽혀도 적는 글) */
const MEMO_PRE_ASK = /(?:\?|있어|있나|없어|돼|되나|뭐야|어때|할까|줄래)\s*$/
function memoPrefix(t: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>>): MemoCommand | null {
  const m = MEMO_PRE.exec(t)
  if (!m) return null
  const head = m[1].trim()
  const body = m[2].trim()
  if (body.replace(/\s/g, '').length < 4 || MEMO_PRE_NOT.test(body) || MEMO_NOT.test(head)) return null
  if (MEMO_PRE_ASK.test(body) && (/\?/.test(body) || body.split(' ').length < 3 || !head)) return null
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
  /** D-954 말한 결제 수단('법인카드로 · 현금으로 · 계좌이체로' — 매출 · 비용 화면의 결제 수단 칸 값) · '카드로' 만은 어느 카드인지 몰라 비운다 */
  payMethod?: 'corp_card' | 'personal_card' | 'transfer' | 'cash' | 'auto'
}

/** D-954 무엇으로 냈는지 — 매출 · 비용 화면 결제 수단 칸(financeCore PayMethod) 값 */
const PAY_TAIL = /\s*(?:(?:법인|개인|회사|내)\s*카드|법카|카드|현금|계좌\s*이체|자동\s*이체|이체|(?:카카오|네이버|토스)\s*페이)\s*(?:으로|로)?\s*(?:결제|계산)?\s*[.!~]*$/
function payMethodOf(t: string): MoneyWrite['payMethod'] | undefined {
  if (/(?:법인|회사)\s*카드|법카/.test(t)) return 'corp_card'
  if (/(?:개인|내)\s*카드/.test(t)) return 'personal_card'
  if (/자동\s*이체/.test(t)) return 'auto'
  if (/계좌\s*이체|(?<![가-힣])이체(?:로|해서|했)/.test(t)) return 'transfer'
  if (/현금(?:으로|로|\s*결제|\s*냈|\s*줬|$)/.test(t)) return 'cash'
  return undefined
}

/** D-778 적으라는 말은 없지만 돈을 썼다 · 들어왔다는 말(업체 이름이 없을 때만 — 업체 이야기는 그 업체 수금 · 들은 말 길로) */
const COST_CASUAL = /(?:썼|결제했|(?<!보)냈|지출했|샀|긁었|계산했|나갔|납부했|이체했|송금했|충전했|구매했|구입했|끊었|먹었|마셨)(?:어요|어|다|음|네|습니다)?\s*[.!~]*$|(?:결제|구매|구입|납부)\s*[.!~]*$/
/** D-840 '줬어 · 보냈어 · 했어' 는 흔한 말끝이라, 무엇에 낸 돈인지가 돈 나가는 이름일 때만('직원 월급 250만 원 줬어 · 축의금 10만 원 보냈어 · 주유 7만 원 했어') */
const COST_LOOSE = /(?:보냈|줬|했|넣었)(?:어요|어|다|음|네|습니다)?\s*[.!~]*$/
/** D-862 '택시비 2만 원 나왔어 · 수리비 30만 원 들었어' — 값이 얼마 나왔다는 말도 쓴 돈일 수 있다(이름이 쓴 돈 꼴일 때만 · 한 번 누르게).
 *  견적 · 매출 · 세금 · 결과가 '나왔다' 는 말은 쓴 돈이 아니다 */
const COST_BILL = /(?:나왔|들었)(?:어요|어|다|음|네|습니다)?\s*[.!~]*$/
/** '택시비가 2만 원 나왔어' 처럼 이름에 조사가 붙어도 */
const COST_BILL_NAME = /(?:^|\s)(?!준비|대비|낭비)[가-힣A-Za-z]{1,8}(?:비|값|요금)(?:가|이|은|는|로)?(?=\s|$)|주차료|통행료|이용료|사용료|구독료|배송료|수수료/
const COST_BILL_NOT = /(견적|매출|수익|이익|순익|환급|결과|점수|판정|세금|보험금|지원금|대출|한도|계산|예상|얘기|이야기|말씀|소식|연락)/
const PAY_NOUN = /(축의금|부의금|조의금|부조금|경조사|월급|급여|상여|보너스|용돈|회비|기부|후원|월세|임대료|관리비|이자|보험료|세금(?!\s*계산서)|카드값|주유|충전|결제|이체|납부|송금)/
const INCOME_CASUAL = /(?:들어왔|입금\s*됐|입금\s*되었|받았)(?:어요|어|다|음|네|습니다)?\s*[.!~]*$/

const COST_WORD = /(비용|지출|경비)/
/** D-818 '택시비 2만 원 적어 줘' — '비용으로' 를 붙이지 않아도 이름이 쓴 돈 꼴(…비 · …값 · …요금)이면 쓴 돈으로 알아듣는다(바로 적지 않고 한 번 누르게) */
const COST_NAME = /(?:^|\s)(?!준비|대비|낭비)[가-힣A-Za-z]{1,8}(?:비|값|요금)(?=\s|$)|(?:^|\s)요금(?=\s|$)|주차료|통행료|이용료|사용료|구독료|배송료/
/** 앞날 · '…하기' 가 섞인 말('내일 택시비 2만 원 챙기기 넣어 줘')은 할 일이다 */
// D-948 '지난주 금요일 주유비 7만 원' 은 지난 날이라 받는다(앞날 요일만 거른다)
const COST_NAME_NOT = /(내일|모레|글피|다음\s*(?:주|달)|담주|(?<!(?:지난|저번)\s*주\s*)[월화수목금토일]요일|\d{1,2}\s*시(?:\s|에|$)|[가-힣]기(?:\s|$))/
const COST_NAME_ORDER = /(?:적어|넣어|추가해|올려|등록해)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|둬|놔)\s*[.!~]*$/
const INCOME_WORD = /(매출|수입)/
const WRITE_VERB = /(적어|넣어|추가|기록|처리|올려|등록|잡아)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|둬|놔)?|(?:비용|지출|경비|매출|수입)\s*(?:으로|로)?\s*$/
const COST_CAT: readonly [CostCategory, RegExp][] = [
  ['travel', /(주유|기름|택시|교통|주차|톨비|통행료|하이패스|기차|KTX|ktx|버스|지하철|항공|비행기|숙박|출장|대리운전|세차|정비|타이어|렌트)/],
  ['meal', /(점심|저녁|아침|식대|식비|밥|커피|카페|회식|간식|다과|접대|도시락|야식|음료)/],
  ['marketing', /(광고|홍보|마케팅|전단|명함|현수막)/],
  ['telecom', /(통신|인터넷|휴대폰\s*요금|전화\s*요금)/],
  ['office', /(사무|문구|프린터|토너|복사|용지|택배|우편|등기|월세|임대료|임차료|비품|책상|의자|노트북|컴퓨터|모니터)/],
  ['outsourcing', /(외주|용역|디자인\s*비|번역)/],
  ['tax', /(세금|부가세|원천세|지방세|면허세|소득세|법인세|주민세|재산세|자동차세|(?:4대|사대)\s*보험|국민연금|건강보험|고용보험|산재보험|공과금|전기세|전기\s*요금|수도세|수도\s*요금|가스비|가스\s*요금|관리비)/],
  ['fee', /(수수료|이체\s*수수료|중개|기장료|세무사|노무사|법무사)/],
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

const DOW_IDX: Record<string, number> = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 }
const DAY_COUNT: Record<string, number> = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 엿새: 6, 이레: 7, 열흘: 10, 보름: 15 }

/**
 * D-840 돈을 쓴 · 받은 날 — **지난 날**을 읽는다. 할 일의 날짜 읽기(`dateOfTalk`)는 앞날을 읽는다 — '금요일' 이 거기서는 다가오는 금요일, 여기서는 지난 금요일.
 * '어제 · 그저께 · 3일 전 · 사흘 전 · 일주일 전 · 지난주 금요일 · 금요일 · 12월 1일 · 12/1 · 지난달 25일 · 5일에'. 못 읽으면 null(오늘로 적는다).
 * said 는 이름에서 뗄 말(날짜 말이 쓴 돈의 이름에 남지 않게).
 */
export function pastDateOf(text: string, today: string): { date: string; said: string } | null {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay()
  const monday = minus(today, (dow + 6) % 7)
  const ymd = (y: number, mo: number, d: number): string | null => {
    const dt = new Date(Date.UTC(y, mo - 1, d))
    return mo >= 1 && mo <= 12 && d >= 1 && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null
  }
  const Y = Number(today.slice(0, 4))
  const M = Number(today.slice(5, 7))
  const lastMonth = (d: number) => (M === 1 ? ymd(Y - 1, 12, d) : ymd(Y, M - 1, d))
  let m: RegExpExecArray | null
  if ((m = /엊그저께|엊그제|그저께|그제/.exec(text))) return { date: minus(today, 2), said: m[0] }
  if ((m = /어저께|어젯밤|어제/.exec(text))) return { date: minus(today, 1), said: m[0] }
  if ((m = /(\d{1,2})\s*일\s*전/.exec(text))) return { date: minus(today, Number(m[1])), said: m[0] }
  if ((m = /(하루|이틀|사흘|나흘|닷새|엿새|이레|열흘|보름)\s*전/.exec(text))) return { date: minus(today, DAY_COUNT[m[1]]), said: m[0] }
  if ((m = /(?:(\d)\s*주(?:일)?|(일주일|한\s*주)|(두\s*주|이\s*주))\s*전/.exec(text))) return { date: minus(today, 7 * (m[1] ? Number(m[1]) : m[3] ? 2 : 1)), said: m[0] }
  if ((m = /(지지난\s*주|지난\s*주|저번\s*주|이번\s*주)\s*([월화수목금토일])요일(?:날)?/.exec(text))) {
    const back = /지지난/.test(m[1]) ? 14 : /지난|저번/.test(m[1]) ? 7 : 0
    const d = minus(monday, back - ((DOW_IDX[m[2]] + 6) % 7))
    return d <= today ? { date: d, said: m[0] } : null
  }
  // 'X요일' 만 — 가장 가까운 지난 그 요일(오늘이 그 요일이면 지난주)
  if ((m = /(?<![가-힣])([월화수목금토일])요일(?:날)?/.exec(text))) return { date: minus(today, (dow - DOW_IDX[m[1]] + 7) % 7 || 7), said: m[0] }
  if ((m = /(?:지난\s*달|저번\s*달|전달)\s*(\d{1,2})\s*일(?:날)?/.exec(text))) {
    const d = lastMonth(Number(m[1]))
    return d ? { date: d, said: m[0] } : null
  }
  // D-898 해까지 말한 날짜('2026년 12월 1일') — 그 해 그날(앞으로 올 날은 쓴 · 받은 날이 아니다)
  if ((m = /(?<!\d)((?:19|20)\d{2})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:날)?/.exec(text))) {
    const d = ymd(Number(m[1]), Number(m[2]), Number(m[3]))
    return d && d <= today ? { date: d, said: m[0] } : null
  }
  if ((m = /(작년\s*|지난해\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:날)?/.exec(text)) || (m = /()(?<![\d/.])(\d{1,2})\/(\d{1,2})(?![\d/])/.exec(text))) {
    let d = ymd(m[1] ? Y - 1 : Y, Number(m[2]), Number(m[3]))
    // 올해 그날이 아직 안 왔으면 작년 그날
    if (d && d > today) d = ymd(Y - 1, Number(m[2]), Number(m[3]))
    return d ? { date: d, said: m[0] } : null
  }
  if ((m = /(?<![\d월/.])(?:이번\s*달\s*)?(\d{1,2})\s*일(?:(?:날|자)(?=에?\s|\s*$)|(?=에\s))|(?<![\d월/.])이번\s*달\s*(\d{1,2})\s*일(?:날)?/.exec(text))) {
    const n = Number(m[1] ?? m[2])
    let d = ymd(Y, M, n)
    if (d && d > today) d = lastMonth(n)
    return d ? { date: d, said: m[0] } : null
  }
  return null
}

/**
 * 말한 돈 한 조각 — '6만 원' · '23,000원' · '9천 원' · '만 2000 원'(만 이천 원) · '1억 2천'.
 * 숫자 · 단위(억 만 천 백 십)가 이어진 덩어리 + '원', 또는 '원' 없이 큰 단위(만 · 억)로 끝나는 덩어리.
 * '점심만 2000원' 의 '만' 처럼 낱말에 붙은 토씨는 단위로 읽지 않는다(앞이 한글이면 거기서 시작하지 않는다).
 */
const WON_UNIT = '(?:\\d[\\d,.]*|[억만천백십])'
const wonRe = () => new RegExp(`(?<![가-힣\\d,.])(${WON_UNIT}(?:\\s*${WON_UNIT})*)\\s*원|(?<![가-힣\\d,.])(\\d[\\d,.]*\\s*(?:억|만)(?:\\s*\\d[\\d,.]*\\s*(?:만|천))?)(?![가-힣]*원)`, 'g')

/** 말 안의 돈 조각 전부(차례대로 · 자리와 함께) — 두 가지 돈을 이어 말했는지 볼 때 */
export function spokenWons(text: string): { won: number; raw: string; index: number; end: number }[] {
  const out: { won: number; raw: string; index: number; end: number }[] = []
  for (const m of text.matchAll(wonRe())) {
    const body = (m[1] ?? m[2] ?? '').replace(/\s/g, '')
    if (!/\d|[억만천백]/.test(body)) continue
    const won = koreanWon(body)
    if (won && won > 0) out.push({ won, raw: m[0].trim(), index: m.index ?? 0, end: (m.index ?? 0) + m[0].length })
  }
  return out
}

export function spokenWon(text: string): { won: number; raw: string } | null {
  const first = spokenWons(text)[0]
  return first ? { won: first.won, raw: first.raw } : null
}

/**
 * multi — 돈 두 가지를 이어 말한 것도 첫 금액으로 읽어 본다(길잡이가 '이 말이 돈 적기인가' 만 볼 때 · 결과를 적는 데 쓰지 않는다).
 */
export function moneyWrite(text: string, today: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}, multi = false): MoneyWrite | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 120 || QUESTION.test(t)) return null
  const ids = findClients(t, clients, aliases)
  const clientId = ids.length === 1 ? ids[0] : null
  const told = WRITE_VERB.test(t) && (COST_WORD.test(t) || INCOME_WORD.test(t))
  // D-778 시킨 말이 아니어도 '주유비 6만 원 썼어' · '강의료 50만 원 들어왔어'(업체 이름 없이 · 80자 안) → 한 번 누르면 적는다
  const namedCost = !told && ids.length === 0 && t.length <= 60 && COST_NAME_ORDER.test(t) && COST_NAME.test(t) && !COST_NAME_NOT.test(t) && !INCOME_CAT.some(([, re]) => re.test(t))
  // D-830 '점심값 2만 원' — 말끝 없이 이름(…비 · …값 · …요금) + 금액뿐인 말도 쓴 돈일 수 있다(한 번 누르게)
  //   D-840 이름이 …비 꼴이 아니어도 쓴 돈 분류 낱말이면('커피 5천 원 · 주유 7만 원')
  // D-954 '점심 만 이천 원 카드로 · 주유비 5만 원 법인카드' — 끝에 붙인 결제 수단은 떼고 본다(전에는 '원' 으로 안 끝나 아무 일도 안 됐다)
  const tNoPay = t.replace(PAY_TAIL, '').trim()
  const bareCost = !told && ids.length === 0 && tNoPay.length <= 24 && /(?:원|\d\s*만|\d\s*천)\s*$/.test(tNoPay) && (COST_NAME.test(t) || COST_CAT.some(([, re]) => re.test(t))) && !COST_NAME_NOT.test(t) && !INCOME_CAT.some(([, re]) => re.test(t))
  // D-840 흔한 말끝('줬어 · 보냈어 · 했어')은 돈 나가는 이름이 있을 때만
  const looseCost = COST_LOOSE.test(t) && (PAY_NOUN.test(t) || COST_NAME.test(t))
  // D-862 '택시비 2만 원 나왔어 · 수리비 30만 원 들었어'
  const billCost = COST_BILL.test(t) && COST_BILL_NAME.test(t) && !COST_BILL_NOT.test(t) && !COST_NAME_NOT.test(t)
  // D-924 업체 이름과 같이 말한 쓴 돈('한솔테크 접대비 8만 원 썼어 · ○○ 미팅 점심 4만 원 결제했어') — 내가 쓴 말끝이고 쓴 돈 이름이 있으면 그 업체 비용(한 번 누르게)
  const clientCost = !told && ids.length === 1 && t.length <= 60 && /(?:썼|결제했|냈|계산했|샀)(?:어요|어|음|다|습니다)?\s*[.!~]*$/.test(t) && (COST_NAME.test(t) || COST_CAT.some(([, re]) => re.test(t))) && !COST_NAME_NOT.test(t) && !INCOME_CAT.some(([, re]) => re.test(t))
  // D-946 '점심 만 원 적어 줘 · 커피 5천 원 적어 줘'(…비 꼴이 아닌 분류 낱말 + 금액 + 적어 줘) — 전에는 '점심' 이 할 일로 읽혔다(한 번 누르게)
  const catCost = !told && ids.length === 0 && t.length <= 40 && /(?:적어|기록해)\s*(?:줘요|줘|주세요|줄래)?\s*[.!~]*$/.test(t) && /\d\s*(?:원|만|천)/.test(t) && COST_CAT.some(([, re]) => re.test(t)) && !COST_NAME_NOT.test(t) && !INCOME_CAT.some(([, re]) => re.test(t))
  const casualCost = !told && ((ids.length === 0 && t.length <= 80 && (COST_CASUAL.test(t) || looseCost || namedCost || bareCost || billCost || catCost)) || clientCost)
  const casualIncome = !told && !casualCost && ids.length === 0 && t.length <= 80 && INCOME_CASUAL.test(t)
  const cost = told ? COST_WORD.test(t) : casualCost
  const income = told ? !cost && INCOME_WORD.test(t) : casualIncome
  if (!cost && !income) return null
  // D-804 '주유비 6만 원 안 썼어 · 안 들어왔어' 는 적을 돈이 아니다 · 시킨 말이어도 '적지 마' 는 적지 않는다
  if (told ? forbids(t) : negated(t)) return null
  // D-807 '비용으로 적어도 돼 · 적어야 해' 는 적으라는 말이 아니다
  if (askish(t)) return null
  if (/(일정|할\s*일|할일|달력|얼마야|얼마\s*(?:썼|들|나갔)|알려|보여|정리)/.test(t)) return null
  if (!told && /(메모|기록해|서류|계약서|견적|자료|연락|전화(?!\s*(?:요금|비))|문자|메일|답장|회신)/.test(t)) return null
  const found = spokenWon(t)
  if (!found) return null
  // D-840 돈 두 가지를 이어 말한 것('택시비 2만 원이랑 점심값 만 원 썼어')은 한 줄로 적지 않는다 — 첫 금액만 읽고 이름이 뒤섞였다.
  //   이어 말하기(compound)가 한 가지씩 나눠 다시 읽힌다
  if (!multi && spokenWons(t).length >= 2) return null
  const amount = found.won
  if (!(amount > 0) || amount > 10_000_000_000) return null
  // D-800 업체 이름과 같이 말한 '매출' 은 그 회사의 매출(회사 정보)일 수 있다 — 해 말(작년 · 올해) · 1억 이상 · '30억으로 · 30억이래' 는
  // 내 장부에 들어온 돈으로 적지 않는다(업체 정보 고치기 clientEdit · 상담 메모 카드가 받는다). '○○ 강의료 50만 원 매출로 적어 줘' 는 그대로.
  // D-836 '○○ 수입 30억으로 적어 줘 · 수익 30억' 도 같다 — 그 회사의 숫자를 내 장부에 들어온 돈으로 적지 않는다
  if (clientId && income && /(매출|수입|수익)/.test(t) && !/(수수료|컨설팅|자문|강의|착수금|성공\s*보수|입금|받았|들어왔)/.test(t)) {
    const raw = found.raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (/(작년|올해|전년|지난해|재작년|\d{4}\s*년|연\s*(?:매출|수입|수익)|매출액)/.test(t) || amount >= 100_000_000 || new RegExp(`${raw}\\s*(?:으로|로|이래|래|이라고|라고|이야|이에요|입니다)`).test(t)) return null
  }
  // D-840 쓴 · 받은 날 — 지난 날을 읽는다('지난주 금요일 · 12월 1일 · 사흘 전' — 전에는 어제 · 그저께만 읽고 나머지는 오늘로 적었다)
  const past = pastDateOf(t.replace(found.raw, ' '), today)
  const date = past?.date ?? today
  // 이름 — 금액 · 날짜 말 · 시키는 말 · '비용으로' 를 뗀 나머지
  let name = t.replace(found.raw, ' ')
  if (past) name = name.replace(new RegExp(`${past.said.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:에는|에|은|는)?`), ' ')
  name = name
    .replace(/(오늘|어제|그저께|그제|방금|아까)(?:에|는|은)?/g, ' ')
    .replace(/(?:지지난|지난|저번|이번)\s*(?:주|달)(?:에|는|은)?(?=\s|$)/g, ' ')
    .replace(/(?<=원|\s)어치(?=\s|$)/g, ' ')
    .replace(/(?:비용|지출|경비|매출|수입)\s*(?:으로|로|에|처리)?/g, ' ')
    .replace(/(?:적어|넣어|추가|기록|처리|올려|등록|잡아)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|둬|놔)?/g, ' ')
    .replace(/(?:썼|(?<!보)냈|결제했|긁었|샀|지출했|계산했|빠져나갔|나갔|납부했|이체했|송금했|충전했|구매했|구입했|끊었|먹었|마셨|보냈|줬|넣었|했|들어왔|받았|입금\s*됐|입금\s*되었|나왔|들었)(?:어요|어|다|음|네|습니다)?\s*[.!~]*$/g, ' ')
    .replace(/(?:^|\s)(?:결제|구매|구입|납부)\s*[.!~]*$/g, ' ')
    .replace(/(?:썼어|썼음|썼다|(?<!보)냈어|(?<!보)냈음|결제했어|긁었어|나갔어|지출했어|탔어|들어왔어|받았어|입금됐어)(?:요)?/g, ' ')
    // D-840 무엇으로 냈는지('법인카드로 · 현금으로 · 계좌이체로')는 이름이 아니다
    .replace(/(?:법인|개인|회사)?\s*카드(?!\s*(?:값|대금|수수료))(?:으로|로)?(?=\s|$)|현금(?:으로|로)(?=\s|$)|계좌\s*이체(?:로)?(?=\s|$)|(?:카카오|네이버|토스)\s*페이(?:로)?(?=\s|$)/g, ' ')
    .replace(/(?:^|\s)(?:좀|그거|이거|해\s*줘|해줘|줘|으로|로)(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  name = name.split(' ').map(dropWordParticle).join(' ').replace(/(?:으로|로|을|를|이|가|은|는)$/, '').trim()
  // 시킨 말이 아닌데 무엇에 쓴 돈인지도 없으면('5만 원 썼어') 적을 것이 없다 — 대화로
  //   D-840 한 글자 이름이어도 물건 이름이면('책 2만 원어치 샀어 · 밥 만 원 먹었어')
  if (!told && name.replace(/\s/g, '').length < 2 && !/^[책밥술차약옷꽃빵물떡쌀귤껌펜]$/.test(name.trim())) return null
  if (name.replace(/\s/g, '').length < 1) name = cost ? '쓴 돈' : '들어온 돈'
  const category = cost ? (COST_CAT.find(([, re]) => re.test(t))?.[0] ?? 'etc') : (INCOME_CAT.find(([, re]) => re.test(t))?.[0] ?? 'etc')
  const payMethod = cost ? payMethodOf(t) : undefined
  return { kind: cost ? 'expense' : 'income', name: name.slice(0, 60), amount, date, category, clientId, ...(told ? {} : { ask: true }), ...(payMethod ? { payMethod } : {}) }
}

/* ------------------------------------------------------------------ */
/* D-905 방금 적은 돈 고치기                                               */
/* ------------------------------------------------------------------ */

/**
 * D-905 방금 적은 돈을 고치라는 말 — '방금 적은 돈 3만 원으로 고쳐 줘 · 방금 적은 비용 어제로 바꿔 줘 · 방금 적은 돈 식비로 바꿔 줘'.
 * 이어 묻기(followUp)가 '택시비 2만 원 적어 줘' 뒤의 '아니 3만 원 · 그거 어제 쓴 거야 · 그거 식비로 바꿔 줘' 를 이 꼴로 고쳐 넘긴다(새 규칙을 따로 만들지 않는다).
 * 무엇을 고칠지(금액 · 날짜 · 이름 · 분류)만 읽는다 — 어느 줄인지는 받는 곳이 정한다(아직 안 적은 판이면 그 판 · 아니면 하루 안에 적은 가장 최근 돈).
 */
export interface MoneyFix {
  amount?: number
  /** 쓴 · 받은 날(지난 날 — pastDateOf) */
  date?: string
  /** 이름을 고쳐 말한 것('주차비 · 식비' — …비 · …값 · …요금 · …료 꼴) */
  name?: string
  /** 분류를 고쳐 말한 낱말('식대 · 교통 · 광고 · 기타') — 비용 · 매출 어느 쪽 분류인지는 고칠 줄을 찾은 뒤에 정한다(`moneyFixCategory`) */
  catWord?: string
  /** 말한 종류 — '비용 · 쓴 돈' 이면 expense · '매출 · 들어온 돈' 이면 income · 안 말했으면 '' */
  noun: 'expense' | 'income' | ''
  /** 가리키는 말 · 고쳐 말하기로 이어받은 것 — 바로 고치지 않고 한 번 누르게 */
  ask?: boolean
  heard: string
}

const FIX_HEAD = /^(?:방금|아까|좀\s*전에?|조금\s*전에?)\s*(?:(적은|넣은|쓴|말한|적었던)\s*)?(쓴\s*돈|들어온\s*돈|받은\s*돈|돈|비용|지출|경비|매출|수입|거|것|그거)(?:을|를|은|는|도)?\s+(.+)$/
const FIX_VERB = /\s*(?:으로|로)?\s*(?:고쳐|바꿔|수정해|변경해|정정해)\s*(?:줘요|줘|주세요|줄래|놔|둬)?\s*[.!~]*$/
/** 분류로 읽는 낱말 — 매출 · 비용 화면의 분류 이름(그 일부)과 같은 말 */
const CAT_WORD = /^(?:식대|식비|접대|교통|차량|교통비|광고|마케팅|광고비|홍보|통신|통신비|사무|사무실|비품|외주|수수료|세금|공과금|소프트웨어|서버|AI|ai|기타|강의|교육|컨설팅|자문|중개|지원금|보조금)$/

export function moneyFixCommand(text: string, today: string): MoneyFix | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 8 || t.length > 60 || negated(t) || askish(t)) return null
  const head = FIX_HEAD.exec(t)
  if (!head) return null
  const verb = FIX_VERB.exec(head[3])
  if (!verb) return null
  let body = head[3].slice(0, verb.index).trim()
  const nounWord = head[2].replace(/\s/g, '')
  const noun: MoneyFix['noun'] = /^(?:쓴돈|비용|지출|경비)$/.test(nounWord) ? 'expense' : /^(?:들어온돈|받은돈|매출|수입)$/.test(nounWord) ? 'income' : ''
  const generic = /^(?:거|것|그거)$/.test(nounWord)
  // 무엇을 고칠지 앞에 붙인 낱말('금액 · 날짜 · 분류 · 이름 · 항목')은 뗀다
  body = body.replace(/^(?:금액|돈|액수|날짜|날|분류|종류|이름|항목)(?:을|를|은|는)?\s+/, '').trim()
  const fix: MoneyFix = { noun, heard: '' }
  const won = spokenWon(body)
  if (won) {
    fix.amount = won.won
    body = body.replace(won.raw, ' ')
  }
  const past = pastDateOf(body, today)
  if (past) {
    fix.date = past.date
    body = body.replace(past.said, ' ')
  }
  const rest = body.replace(/(?:으로|로|에|이야|야)$/, '').replace(/\s+/g, ' ').trim().replace(/(?:으로|로)$/, '').trim()
  if (rest) {
    if (rest.includes(' ') || rest.length > 10) return null
    if (CAT_WORD.test(rest)) fix.catWord = rest
    else if (/[가-힣A-Za-z]{1,8}(?:비|값|요금|료)$/.test(rest) && !/^(?:준비|대비|낭비)$/.test(rest)) {
      fix.name = rest
      fix.catWord = rest
    } else return null
  }
  if (fix.amount === undefined && !fix.date && !fix.catWord) return null
  // '방금 넣은 거 어제로' 처럼 무엇인지 말하지 않은 말은 돈 낱말(금액 · …비 이름 · 분류)이 있을 때만 — 날짜만이면 할 일일 수 있다(적은 · 쓴 이라고 했으면 돈)
  if (generic && fix.amount === undefined && !fix.catWord && !/적은|쓴|적었던/.test(head[1] ?? '')) return null
  const what = [fix.amount !== undefined ? won!.raw.replace(/\s/g, ' ') : '', fix.date ? (past?.said ?? '') : '', fix.name ?? fix.catWord ?? ''].filter(Boolean).join(' · ')
  fix.heard = `방금 적은 ${noun === 'income' ? '매출' : noun === 'expense' ? '비용' : '돈'} 고치기 — ${what}`
  return fix
}

/** 고칠 줄의 종류(비용 · 매출)로 분류를 정한다 — 못 정하면 null(그 분류는 그 종류에 없다) */
export function moneyFixCategory(word: string, kind: 'expense' | 'income'): CostCategory | IncomeCategory | null {
  const w = String(word ?? '').trim()
  if (!w) return null
  if (w === '기타') return 'etc'
  if (kind === 'expense') return COST_CAT.find(([, re]) => re.test(w))?.[0] ?? (/^(?:교통|차량|교통비)$/.test(w) ? 'travel' : /^(?:접대)$/.test(w) ? 'meal' : /^(?:공과금)$/.test(w) ? 'tax' : /^(?:서버)$/.test(w) ? 'software' : /^(?:ai)$/i.test(w) ? 'ai' : null)
  return INCOME_CAT.find(([, re]) => re.test(w))?.[0] ?? null
}

/* ------------------------------------------------------------------ */
/* 방금 거 취소                                                           */
/* ------------------------------------------------------------------ */

const UNDO = /^(?:잘못\s*(?:적었|넣었|했|눌렀|말했|들어갔)(?:어요?|네요?|다|습니다)?[,.]?\s*)?(?:방금|아까|좀\s*전|조금\s*전|마지막)?(?:에)?\s*(?:(?:한|시킨|말한|넣은|적은|등록한)\s*)?(?:거|것|건|일|그거)?\s*(?:을|를)?\s*(?:다시\s*)?(?:취소|되돌려|되돌리|원래대로|무르|물러)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|놔|$)/

/** '방금 넣은 거 지워 줘' — 방금 말로 한 일을 지우라는 말은 취소다(다른 것을 지우라는 말은 refuseAsk) */
// D-948 '방금 적은 돈 지워 줘' 도(전에는 지우는 곳 안내 — 방금 한 일이 돈 적기가 아니면 되돌리지 않는다 undoOther)
const UNDO_DELETE = /^(?:방금|아까|좀\s*전|조금\s*전|마지막)(?:에)?\s*(?:넣은|적은|한|만든|등록한|올린|말한)?\s*(?:거|것|건|일|그거|할\s*일|메모|비용|매출|돈|쓴\s*돈|들어온\s*돈|지출)?\s*(?:을|를)?\s*(?:지워|삭제|없애|빼)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|버려|$)/

const LAST_NOUN_DELETE = /^마지막\s*(?:할\s*일|일정|메모|비용|매출)\s*(?:을|를)?\s*(?:지워|삭제|없애|빼)/

/** D-849 무엇을 되돌리라는 말인가 — '방금 넣은 할 일 지워 줘 · 방금 메모 지워 줘 · 아까 비용 삭제해 줘'(말하지 않았으면 '') */
export function undoNoun(text: string): 'todo' | 'memo' | 'cost' | 'income' | 'money' | '' {
  const t = String(text ?? '')
  if (/할\s*일|일정|약속/.test(t)) return 'todo'
  if (/메모/.test(t)) return 'memo'
  if (/비용|쓴\s*돈|지출/.test(t)) return 'cost'
  if (/매출|받은\s*돈|들어온\s*돈|수입/.test(t)) return 'income'
  // D-948 '방금 적은 돈' — 쓴 돈이든 들어온 돈이든(돈 적기만 되돌린다)
  if (/(?:^|\s|적은\s*|넣은\s*)돈/.test(t)) return 'money'
  return ''
}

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
  /** D-843 지우는 법을 물은 말 — 같은 안내 한 장이지만 머리 글은 '어디서 지우는지' 부터 */
  how?: boolean
}

const DELETE = /(?:삭제|지워|지우|없애|제거)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|버려|하자|해|$)/
const DELETE_NOT = /(\?|어떻게|방법|되나|돼요|될까|지워지|삭제\s*되|삭제\s*돼|지웠|삭제했|메모해|기록해|라고|다고|달라고|일정에|넣어)/

/** 지우라는 말 — 말로는 지우지 않는다(잘못 알아들으면 되돌릴 수 없다). 어디서 지우는지만 알려 준다 */
/** D-830 잡아 둔 약속을 취소해 달라는 말 · 취소됐다는 말 — '방금 거 취소'(되돌리기)와 다르다 · D-943 '없어졌어 · 무산됐어 · 엎어졌어' 도 */
const CANCEL_MEET = /(미팅|약속|일정|방문|통화|상담|회의|식사|점심|저녁|교육|강의|세미나|촬영|출장)\s*(?:이|가|은|는|을|를|도)?\s*(?:(?:취소|캔슬)\s*(?:해\s*(?:줘요?|주세요|줄래)|해줘|시켜\s*줘|됐어요?|됐대요?|됐음|됨|되었어요?|됐습니다|$)|(?:없어졌|무산됐|무산되었|엎어졌|파토\s*났)(?:어요?|대요?|음|습니다)?$)/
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

/** D-843 지우는 법을 묻는 말('할 일은 어떻게 지워 · 업체 삭제는 어떻게 해 · 어디서 지워') — 지우라는 말과 같은 안내 한 장(어디서 지우는지) */
const DELETE_HOW = /(?:삭제|지우|지워|없애|제거).{0,8}(?:어떻게|방법|하려면|려면|어디서|어디에서|는\s*법|할\s*수)|(?:어떻게|어디서|어디에서)\s*(?:삭제|지우|지워|없애)/
export function deleteHowAsk(text: string): RefuseCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/[.!~?]+$/, '')
  if (t.length < 4 || t.length > 40 || !DELETE_HOW.test(t) || /(지웠|삭제했|지워지|삭제\s*(?:되|돼|됐)|메모해|기록해|라고|다고)/.test(t)) return null
  const target = /(할\s*일|할일|일정|약속|스케줄)/.test(t) ? 'todo' : /(비용|매출|지출|수입|결제|구독)/.test(t) ? 'money' : /메모|일기/.test(t) ? 'memo' : /(업체|고객|거래처|회사)/.test(t) ? 'client' : 'other'
  return { target, clientId: null, how: true }
}

// D-911 '안부 문자 돌려 줘'(여럿에게 보내 달라는 말)도
const SEND = /(문자|카톡|카카오톡|메일|이메일|알림톡|메시지|메세지)\s*(?:를|을|로|으로|좀)?\s*(?:하나\s*)?(?:보내|전송|발송|날려|돌려)\s*(?:줘요|줘|주세요|줄래|하자|해|$)/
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
          : cmd.target === 'client'
            ? { label: '고객 관리 열기', path: '/ops/clients' }
            : { label: '오늘 열기', path: '/' }
  const where = cmd.target === 'todo' ? '할 일을 눌러 연 창' : cmd.target === 'money' ? '매출 · 비용 화면의 그 줄' : cmd.target === 'client' ? `${clientName || '업체'} 화면의 [더보기]` : cmd.target === 'memo' ? '업무 일기의 그 줄' : '그 화면'
  return {
    kind: 'refuse',
    ok: false,
    title: cmd.how ? `지우기는 ${where}에서 해요 — 말로는 지우지 않아요(잘못 알아들으면 되돌릴 수 없어서요)` : cmd.cancel ? '잡아 둔 약속은 말로 지우지 않아요 — 잘못 알아들으면 되돌릴 수 없어서요' : '지우기는 말로 하지 않아요 — 잘못 알아들으면 되돌릴 수 없어서요',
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
  /** D-943 'again' — '다시 말해 줘 · 방금 뭐라고 했어' 는 방금 읽은(읽었을) 답 한 줄을 다시 */
  | { key: 'speak'; value: 'on' | 'off' | 'again'; heard: string }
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
  /** D-906 먼저 알려 주기(이 기기 알림 · 아침 한 장 · 약속 전) */
  | { key: 'notify'; value: 'on' | 'off'; heard: string }
  /** D-942 아침 한 장 시각('매일 아침 8시에 브리핑해 줘 · 아침 알림 7시 반으로 바꿔 줘') — 'HH:MM' · 꺼져 있으면 같이 켠다 */
  | { key: 'notify-morning'; value: string; heard: string }
  /** D-961 저녁 한 장 시각('HH:MM' · '' = 끔) */
  | { key: 'notify-evening'; value: string; heard: string }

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
/** D-906 먼저 알려 주기 켜는 말 */
const NOTIFY_ON =
  /^(?:이제\s*)?(?:(?:휴대폰|폰|핸드폰|이\s*기기)\s*)?(?:(?:푸시|푸쉬)\s*)?(?:알림|푸시|푸쉬)\s*(?:좀\s*)?(?:켜\s*(?:줘|주세요)?|받을래|받고\s*싶어|받게\s*해\s*(?:줘|주세요)|오게\s*해\s*(?:줘|주세요))$|^(?:매일\s*아침(?:마다|에)?|아침(?:마다|에(?:\s*매일)?))\s*(?:오늘\s*)?(?:브리핑|한\s*장|할\s*일|일정)?\s*(?:을|를|좀)?\s*(?:알려|보내)\s*(?:줘|주세요)$|^(?:할\s*일|일정|약속|미팅)\s*(?:있으면|생기면|전에|있을\s*때)?\s*(?:미리|먼저)\s*(?:좀\s*)?알려\s*(?:줘|주세요)$|^(?:먼저|미리)\s*(?:좀\s*)?알려\s*(?:줘|주세요)$/
/** D-906 먼저 알려 주기 끄는 말 */
const NOTIFY_OFF = /^(?:이제\s*)?(?:(?:휴대폰|폰|핸드폰|이\s*기기)\s*)?(?:(?:푸시|푸쉬)\s*)?(?:알림|푸시|푸쉬)\s*(?:좀\s*|다\s*|전부\s*|모두\s*)?(?:꺼\s*(?:줘|주세요)?|끄기|그만\s*(?:보내|받을래)(?:\s*(?:줘|주세요))?|안\s*받을래|오지\s*않게\s*해\s*(?:줘|주세요))$|^(?:이제\s*)?(?:먼저|미리)\s*알려\s*주지\s*마(?:세요)?$|^(?:이제\s*)?아침\s*(?:브리핑|한\s*장)?\s*(?:알림\s*)?(?:그만\s*(?:보내|알려)|보내지\s*마|알려\s*주지\s*마)(?:\s*(?:줘|주세요|세요))?$/
/** 화면 테마 이야기가 아닌 '테마'(콘텐츠 · 글의 주제) */
const THEME_NOT = /(콘텐츠|글|영상|주제|마케팅|채널|이번\s*주|다음\s*주|홈페이지|제안서|보고서|대본)/

export function settingCommand(text: string): SettingCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/[.!~]+$/, '')
  // D-943 '다시 말해 줘 · 다시 읽어 줘 · 한 번 더 말해 줘 · 방금 뭐라고 했어 · 뭐라고? · 못 들었어' — 방금 답 한 줄을 다시 소리로(꺼져 있어도 이번 한 번)
  if (/^(?:방금\s*(?:거|것|답|말)?\s*)?(?:다시|한\s*번\s*더)\s*(?:말해|읽어|들려)\s*(?:줘|주세요|줄래|줘요|봐)?$|^(?:방금|아까)?\s*(?:뭐라고|뭐라)\s*(?:했어|했어요|했지|그랬어|하셨어요|했니)?\s*\??$|^(?:잘\s*)?(?:못\s*들었어|안\s*들려)(?:요)?\s*(?:다시)?\s*\??$/.test(t)) return { key: 'speak', value: 'again', heard: '방금 답 다시 읽기' }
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
  if (/(다크\s*모드|다크모드|야간\s*모드|밤\s*모드|어두운\s*(?:화면|모드|테마|색)|(?:화면|테마|배경)\s*(?:좀\s*)?(?:어둡게|검게|까맣게))/.test(t) && (DO.test(t) || /모드$/.test(t) || /^(?:화면|테마|배경)\s*(?:좀\s*)?(?:어둡게|검게|까맣게)$/.test(t))) return { key: 'none', what: 'dark', heard: '어두운 화면(다크 모드)' }
  // D-810 화면 테마 — '테마 초록으로 바꿔 줘' · '화면 색 남색으로' · '테마 바꿔 줘'(다음 테마) · '테마 원래대로'
  if (/(테마|화면\s*색)/.test(t) && !THEME_NOT.test(t) && (DO.test(t) || /(대로|색)$/.test(t))) {
    const hit = THEME_WORDS.find(([, re]) => re.test(t))
    if (hit) return { key: 'theme', value: hit[0], heard: `화면 테마 '${hit[2]}'` }
    if (/(바꿔|바꾸|변경|다른\s*(?:색|테마|걸로)|다음\s*(?:색|테마|걸로))/.test(t)) return { key: 'theme', value: 'next', heard: '화면 테마 다음 것으로' }
    return null
  }
  // D-810 본문 폭(PC) — '화면 넓게 해 줘' · '본문 폭 좁게' · '화면 폭 보통으로'
  if ((/(본문|화면|내용)\s*(?:폭|너비)|^(?:화면|본문)\s*(?:좀\s*)?(?:더\s*)?(?:넓게|좁게)/.test(t) && DO.test(t)) || /^(?:화면|본문)\s*(?:폭\s*)?(?:좀\s*)?(?:더\s*)?(?:넓게|좁게)$/.test(t)) {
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
  if (/^(?:왼쪽\s*)?(?:메뉴|사이드바|목차)\s*(?:좀\s*)?(?:펼쳐|펴\s*줘|펴줘|넓혀|넓게|다시\s*보이게|다시\s*(?:보여|열어|꺼내)\s*(?:줘|주세요))/.test(t)) return { key: 'nav', value: 'open', heard: '왼쪽 메뉴 펼치기' }
  if (/(할\s*일|할일|일정)/.test(t) && /(확인\s*(?:하고|후|받고)|물어\s*보고|묻고)\s*(?:넣|올|등록)/.test(t)) return { key: 'voice-todo', value: 'confirm', heard: "말로 할 일 넣기 '확인 후'" }
  if (/(할\s*일|할일|일정)/.test(t) && /(바로|묻지\s*말고|물어보지\s*말고|확인\s*없이)\s*(?:넣|올|등록)/.test(t)) return { key: 'voice-todo', value: 'auto', heard: "말로 할 일 넣기 '바로'" }
  // D-846 '할 일 넣기 전에 확인해 줘 · 넣을 때 물어봐 줘' / '넣을 때 물어보지 마 · 묻지 말고 바로' — 넣는 방식을 바꾸라는 말(앞의 것은 오늘 일정 한 장으로 읽혔다)
  if (/(할\s*일|할일|일정)\s*(?:을|를)?\s*(?:넣기\s*전에?|넣을\s*때(?:는|마다)?|올리기\s*전에?|올릴\s*때(?:는|마다)?)\s*(?:꼭\s*|한\s*번\s*|먼저\s*)?(?:확인|물어)/.test(t)) {
    return /(?:지\s*마|지\s*말|안\s*해도|필요\s*없)/.test(t) ? { key: 'voice-todo', value: 'auto', heard: "말로 할 일 넣기 '바로'" } : { key: 'voice-todo', value: 'confirm', heard: "말로 할 일 넣기 '확인 후'" }
  }
  // D-906 먼저 알려 주기 — '알림 켜 줘 · 아침마다 알려 줘 · 약속 있으면 미리 알려 줘' / '알림 꺼 줘 · 먼저 알려 주지 마'
  //   ('알림 뭐 있어'(D-809) 는 묻는 말이라 위에서 걸러진다 · '○○ 미팅 30분 전에 알려 줘' 처럼 할 일 하나를 말한 것은 받지 않는다)
  // D-942 아침 한 장 시각 — '매일 아침 8시에 브리핑해 줘 · 매일 아침 8시에 오늘 일정 알려 줘 · 아침 알림 7시 반으로 바꿔 줘'
  //   (전에는 지금 브리핑 한 장 · '아침 알림' 이라는 할 일 옮기기로 읽혔다 · '매일 아침 9시에 약 먹으라고 알려 줘' 는 할 일 알림 그대로)
  {
    const m1 = /^(?:매일\s*|날마다\s*)?(?:아침|오전)(?:마다)?\s*(\d{1,2})\s*시(?:\s*(반|(\d{1,2})\s*분))?(?:에|마다|쯤)?\s*(?:오늘\s*)?(?:브리핑|일정|할\s*일|아침\s*한\s*장|하루\s*정리)\s*(?:을|를)?\s*(?:좀\s*)?(?:해\s*줘|해줘|알려\s*줘|보내\s*줘|정리해\s*줘|읽어\s*줘)\s*$/.exec(t)
    const m2 = /^아침\s*(?:알림|한\s*장|브리핑)\s*(?:시간|시각)?\s*(?:을|를|은|는)?\s*(?:오전\s*)?(\d{1,2})\s*시(?:\s*(반|(\d{1,2})\s*분))?\s*(?:으로|로|에)\s*(?:바꿔|해|맞춰|변경해|옮겨|당겨|미뤄)\s*(?:줘|주세요)?\s*$/.exec(t)
    const m = m1 ?? m2
    if (m && !negated(t)) {
      const h = Number(m[1])
      const mm = m[2] === '반' ? 30 : m[3] ? Number(m[3]) : 0
      if (h >= 5 && h <= 11 && mm < 60) {
        const value = `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
        return { key: 'notify-morning', value, heard: `아침 한 장 ${h}시${mm ? ` ${mm}분` : ''}` }
      }
    }
  }
  // D-961 저녁 한 장 — '매일 저녁 6시 반에 하루 마무리 알려 줘 · 저녁 한 장 7시로 바꿔 줘 · 저녁 한 장 꺼 줘'(하루 마무리 한 장과 같은 글 · 남은 것이 있는 날만)
  //   늘 하는 일(매일 · 마다)과 '하루 마무리 · 남은 일' 을 같이 말한 것만 — '오후 3시에 마무리해 줘'(할 일) · '저녁 알림 꺼 줘'(그 할 일 알림 D-933)는 그대로(독립 검토)
  {
    if (/^(?:저녁\s*한\s*장|하루\s*마무리\s*알림|(?:저녁|퇴근)\s*마무리\s*알림)\s*(?:은|는|을|를)?\s*(?:꺼|끄|없애|빼)\s*(?:줘|주세요)?\s*$/.test(t)) return { key: 'notify-evening', value: '', heard: '저녁 한 장 끔' }
    const daily = /(매일|날마다|마다)/.test(t) && /(하루\s*마무리|남은\s*(?:할\s*)?일|오늘\s*마무리)/.test(t)
    const e1 = daily ? /^(?:매일\s*|날마다\s*)?(?:저녁|퇴근\s*(?:전|때)?)(?:마다)?\s*(\d{1,2})\s*시(?:\s*(반|(\d{1,2})\s*분))?(?:에|마다|쯤)?\s*(?:하루\s*|오늘\s*)?(?:마무리|남은\s*(?:할\s*)?일)\s*(?:을|를)?\s*(?:좀\s*)?(?:해\s*줘|해줘|알려\s*줘|보내\s*줘|정리해\s*줘)\s*$/.exec(t) : null
    const e2 = /^(?:저녁\s*한\s*장|하루\s*마무리\s*알림)\s*(?:시간|시각)?\s*(?:을|를|은|는)?\s*(?:저녁\s*|오후\s*)?(\d{1,2})\s*시(?:\s*(반|(\d{1,2})\s*분))?\s*(?:으로|로|에)\s*(?:바꿔|해|맞춰|변경해|옮겨|당겨|미뤄)\s*(?:줘|주세요)?\s*$/.exec(t)
    const m = e1 ?? e2
    if (m && !negated(t)) {
      const h0 = Number(m[1])
      const h = h0 >= 1 && h0 <= 11 ? h0 + 12 : h0
      const mm = m[2] === '반' ? 30 : m[3] ? Number(m[3]) : 0
      if (h >= 15 && h <= 23 && mm < 60) {
        const value = `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
        return { key: 'notify-evening', value, heard: `저녁 한 장 ${h0 >= 1 && h0 <= 11 ? h0 : h - 12}시${mm ? ` ${mm}분` : ''}` }
      }
    }
  }
  if (NOTIFY_OFF.test(t)) return { key: 'notify', value: 'off', heard: '먼저 알려 주기 끔' }
  if (NOTIFY_ON.test(t) && !negated(t)) return { key: 'notify', value: 'on', heard: '먼저 알려 주기 켬' }
  // D-805 읽어 주는 중에 짧게 — '그만 읽어' · '읽지 마' · '소리 꺼 줘' · '조용히 해 줘'(읽던 것도 그 자리에서 멈춘다) · '소리 켜 줘'
  if (/^(?:이제\s*)?(?:그만\s*읽어(?:\s*줘)?|읽지\s*마(?:세요)?|읽어\s*주지\s*마(?:세요)?|(?:소리\s*내서\s*)?말하지\s*마(?:세요)?|(?:소리|음성|목소리)\s*(?:좀\s*)?(?:꺼|끄)\s*(?:줘|주세요)?|조용히\s*(?:좀\s*)?해\s*(?:줘|주세요)?)$/.test(t)) return { key: 'speak', value: 'off', heard: '답 소리로 읽기 끔' }
  if (/^(?:소리|음성|목소리)\s*(?:좀\s*)?켜\s*(?:줘|주세요)?$/.test(t)) return { key: 'speak', value: 'on', heard: '답 소리로 읽기 켬' }
  if (/(소리|음성|목소리|읽어)/.test(t) && /(답|결과|대답)/.test(t)) {
    if (/(꺼|끄|하지\s*마|읽지\s*마|그만|안\s*읽|조용)/.test(t)) return { key: 'speak', value: 'off', heard: '답 소리로 읽기 끔' }
    if (/(켜|읽어\s*줘|들려|말해\s*줘|소리로)/.test(t)) return { key: 'speak', value: 'on', heard: '답 소리로 읽기 켬' }
  }
  return null
}

/**
 * D-929 '적어 줘' 를 먼저 말하고 돈을 뒤에 — '오늘 들어온 돈 적어 줘 한솔테크 300만 원 · 쓴 돈 적어 줘 택시비 2만 원'.
 * 예전에는 '들어온 돈' · '한솔테크 300만 원' 두 줄의 할 일이 들어갔다. 돈을 앞으로 옮긴 말('… 들어왔어 · … 썼어')로 고쳐 같은 길(수금 확인 · 돈 적기 — 한 번 누르게).
 */
const MONEY_FIRST = /^(.{0,12}?)\s*(들어온\s*돈|받은\s*돈|입금(?:된\s*거)?|매출|수입|쓴\s*돈|나간\s*돈|비용|지출|경비)\s*(?:도\s*)?(?:좀\s*)?(?:적어|넣어|기록해|올려)\s*(?:줘요|줘|주세요)\s*[,.:]?\s+(.{3,40})$/
export function moneyFirstSay(text: string): string | null {
  const m = MONEY_FIRST.exec(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (!m || !/\d|[일이삼사오육칠팔구십백천만]\s*(?:만|천)?\s*원/.test(m[3])) return null
  const income = /(들어온|받은|입금|매출|수입)/.test(m[2])
  return `${m[1].trim()} ${m[3].trim()} ${income ? '들어왔어' : '썼어'}`.trim()
}
