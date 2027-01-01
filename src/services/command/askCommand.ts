/**
 * D-768 말로 묻기 — 업체 이름 없이 묻는 세 가지(규칙 · AI 아님).
 *
 *  돈 한 장    "이번 달 매출 얼마야" · "지난달 얼마 벌었어" · "이번 달 남는 돈" · "받을 돈 얼마 남았어"
 *              → 매출 · 비용 화면과 같은 계산(monthSummary) — 들어온 돈 · 들어올 예정 · 나간 돈 · 남는 돈
 *  보낼 안내   "오늘 보낼 안내 뭐 있어" · "누구한테 연락해야 돼" → 오늘 [보낼 안내] 판과 같은 목록(outboundNotices)
 *  도움말      "뭐라고 말하면 돼?" · "말로 뭘 시킬 수 있어?" → 말로 시킬 수 있는 것 한 장(예시를 누르면 질문칸에)
 *
 * 숫자 · 목록을 새로 만들지 않는다 — 그 화면이 쓰는 함수를 그대로 부른다.
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { CostCategory, CostLine, Expense, FinanceSettings, Income, MonthSummary, Subscription } from '../finance/financeCore'
import { particle, quoted } from '../../lib/josa'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { dailyDoneOn, isDailyTodo } from '../journalKind'
import { apptDue, apptPath } from '../apptDue'
import type { OutboundNotice } from '../outbound'
import type { BestMonthAsk, CompareAsk, TopSpendAsk } from './moneyCompare'
import type { CommandResult, CommandRow } from './types'
import { spanOfPeriod } from './moneyCompare'
import { won } from './types'

/* ------------------------------------------------------------------ */
/* 돈                                                                    */
/* ------------------------------------------------------------------ */

export interface MoneyAsk {
  /** YYYY-MM */
  ym: string
  label: string
  /** subs = 정기 결제 목록(D-792) */
  focus: 'all' | 'revenue' | 'cost' | 'receivable' | 'subs' | /** D-1029 세금계산서 발행할 것 */ 'invoice'
  /** D-832 한 해를 물었으면 그 해(달 요약을 달마다 더한 한 장 — ym 은 그 해 1월) */
  year?: number
  /** D-871 분기 · 반기 — 그 기간의 달들(YYYY-MM · 달 요약을 더한 한 장) */
  months?: string[]
  /** D-872 짧은 기간에 들어온 · 들어올 돈 */
  income?: IncomeAsk
  /** D-845 쓴 돈을 한 달보다 짧은 기간 · 갈래로 물었으면('이번 주 쓴 돈 · 식비 얼마 썼어') — 매출 · 비용 화면의 줄을 그대로 걸러 더한 한 장 */
  spend?: SpendAsk
  /** D-865 두 기간을 견준 물음('지난달보다 매출 늘었어') — 두 기간의 달 요약을 나란히 */
  compare?: CompareAsk
  /** D-865 가장 많이 쓴 곳('어디에 제일 많이 썼어') — 그 기간의 갈래별 나간 돈을 큰 순서로 */
  top?: TopSpendAsk
  /** D-868 가장 많이 번 · 쓴 달('매출 제일 많은 달 언제야') — 그 해의 달 요약을 큰 순서로 */
  best?: BestMonthAsk
}

/** D-845 쓴 돈 묻기 — 기간(오늘 · 어제 · 이번 주 · 지난주 · 달 · 해) · 갈래(식비 · 교통비) · 이름 낱말(택시) */
/** D-872 한 달보다 짧은 기간에 들어온 · 들어올 돈('오늘 얼마 들어왔어 · 이번 주 매출 · 다음 주 들어올 돈') */
export interface IncomeAsk {
  /** YYYY-MM-DD */
  from: string
  to: string
  label: string
  /** 들어올 돈(받기로 한 날이 그 기간) — 아니면 들어온 돈(입금한 날이 그 기간) */
  due?: boolean
  /** D-881 이름으로 거르기('계약금 · 성공보수 · 강의료') — 매출 줄의 이름에 그 낱말이 든 것만 */
  word?: string
}

export interface SpendAsk {
  /** YYYY-MM-DD */
  from: string
  to: string
  /** '오늘' · '이번 주' · '이번 달(12월)' */
  label: string
  category?: CostCategory
  /** 줄 이름에 든 낱말로 거르기('택시비' → '택시') */
  word?: string
  /** 무엇을 물었나('식비' · '택시비' — 없으면 '') */
  what: string
}

const MONEY = /(못\s*받은\s*돈|안\s*들어온\s*돈|밀린\s*돈|받아야\s*(?:할|하는)\s*돈|매출|수입|들어온\s*돈|들어올\s*돈|들어오는\s*돈|번\s*돈|벌었|비용|지출|나간\s*돈|나갈\s*돈|나가는\s*돈|쓴\s*돈|얼마\s*(?:를\s*)?썼|남는\s*돈|남은\s*돈|순이익|이익|받을\s*돈|미수금?|수금)/
const MONEY_WHAT = /(얼마|어때|알려|정리|보여|몇|현황|요약|브리핑|어떻게\s*돼|뭐가\s*(?:제일|가장)|어디에\s*(?:제일|가장))/
/** 한 달을 넘는 기간 — 돈 한 장은 한 달짜리다 */
const YEAR_SPAN = /(올해|금년|작년|지난\s*해|전년|내년|연간|연\s*매출|한\s*해|분기|반기|\d{4}\s*년)/
/** D-832 한 해 한 장으로 답할 수 있는 말 — 올해 · 작년 · 2025년(분기 · 반기 · 내년은 달 요약을 더해서 답할 수 없어 예전처럼 대화가) */
const YEAR_NOT = /(내년|분기|반기|재작년|보다|대비|비교|늘었|줄었)/
// (D-860 값을 정해 달라는 조언 '컨설팅 비용 얼마로 하는 게 좋아 · 수수료 얼마 받는 게 적당해' 는 돈 한 장이 아니다)
const MONEY_NOT = /(적어|넣어|추가|기록|등록|처리|올려|줄이|아끼|늘리|방법|어떻게\s*하면|왜|계산기|급여|월급|연봉|세금|법인세|부가세|목표|얼마로\s*(?:하|할|잡|받|낼|내|정)|좋을까|좋아\s*\??$|좋을지|적당|적정|보통\s*얼마)/

/** 한 달보다 짧은 기간 — 돈 한 장(한 달 요약)으로 답하면 다른 기간의 숫자가 답처럼 보인다 */
const SHORT_SPAN = /(오늘|어제|그저께|그제|엊그제|이번\s*주|금주|지난\s*주|저번\s*주)/
/** 쓴 돈을 이르는 말 */
const SPENT = /(쓴\s*돈|썼|지출|비용|나간\s*돈|나갔|경비)/
/** 갈래를 이르는 말 → 매출 · 비용 화면의 갈래 */
const SPEND_CATS: readonly [CostCategory, RegExp][] = [
  ['meal', /(식비|식대|밥값)/],
  ['travel', /(교통비|차량비|차비)/],
  ['telecom', /(통신비)/],
  ['marketing', /(광고비|마케팅비|홍보비)/],
  ['outsourcing', /(외주비|용역비)/],
]
/** '택시비 얼마 썼어 · 커피값 얼마야' — '○○비 · ○○값 · ○○ 요금' 의 ○○ 이 줄 이름에 든 것만 */
const SPEND_WORD = /([가-힣A-Za-z]{1,8}?)\s*(비|값|요금)(?:은|는|로|으로|를|을|가|이|에)?\s*(?:(?:(?:이번|지난|저번)\s*(?:달|주)|오늘|어제|올해|작년|\d{1,2}\s*월)(?:에|은|는)?\s*)?(?:얼마|몇\s*(?:건|번)|다\s*해서|합쳐서|총)/
/** D-858 '○○비 · ○○값' 꼴이 아닌 쓴 돈 이름 — '보험료 · 임대료 · 수수료'(두 글자 이상 + 료) · 월세 · 급여 · 인건비 · 월급(이름에 든 낱말로 줄을 찾는다) */
const SPEND_NAMED = /((?:[가-힣]{2,6})(?=료(?![가-힣]*(?:비|값)))|월세|전세|급여|인건|월급)(?:료|비)?/
/** 썼다 · 나갔다는 말(받을 돈 · 계산 이야기가 아님을 가리는 말) */
const SPEND_OUT = /(썼|나갔|나가|지출|냈어|냈지|냈나|들었|줬어|줬지|지급했)/
/** 쓴 돈 갈래가 아닌 '○○비' — 다른 길잡이가 받는다 */
const SPEND_WORD_NOT = /^(?:매출|수입|이번|지난|올해|작년|인건|급여|월급|연봉|세|부가세|법인세|관리|컨설팅|자문|성공\s*보수|계약|잔|착수|수임|상담|고정|구독|비|준|대|소|낭|설|장|자|수|예|구|겸|완|방|경|[가-힣]*(?:달|주|월|늘|제|해|년))$/
const ymd = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return ymd(d)
}
const monthLast = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`

/**
 * D-845 쓴 돈을 기간 · 갈래로 물은 말 — '오늘 얼마 썼어 · 이번 주 쓴 돈 얼마야 · 이번 달 식비 얼마 썼어 · 택시비 얼마 썼어'.
 * 전에는 모두 **이번 달 전체** 나간 돈으로 답했다(물은 기간 · 갈래가 사라졌다). 새 계산은 없다 — 매출 · 비용 화면의 줄을 걸러 더한다.
 */
export function spendAsk(text: string, today: string): SpendAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  // D-858 '급여 · 월급 얼마 나갔어' 는 쓴 돈을 묻는 말 — 급여 낱말만으로 돈 물음에서 빼지 않는다(계산 · 세금 이야기는 그대로 급여 계산으로)
  const paidPay = /(급여|월급)/.test(t) && SPEND_OUT.test(t) && !/(계산|실수령|세후|세금|%|퍼센트|프로|줄이|줄여|낮추|낮춰|적정|맞춰|맞추)/.test(t)
  if (t.length < 4 || t.length > 40 || MONEY_NOT.test(paidPay ? t.replace(/급여|월급/g, '') : t) || !/(얼마|몇\s*(?:건|번)|알려|보여|정리)/.test(t)) return null
  // D-858 '접대비' 의 '대비' 는 견주는 말이 아니다(전에는 '접대비 얼마 썼어' 가 이번 달 전체로 답했다)
  if (/(매출|수입|들어온|들어올|번\s*돈|벌었|남는|순이익|이익|받을\s*돈|미수|수금|보다|(?<!접)대비|비교|늘었|줄었|제일|가장)/.test(t)) return null
  if (/얼마\s*(?:를\s*)?썼/.test(t) && /(AI|에이아이|글|대본|토큰|시간|용량)/i.test(t)) return null
  const cat = SPEND_CATS.find(([, re]) => re.test(t))
  const wm = cat ? null : SPEND_WORD.exec(t)
  // D-858 '보험료 · 임대료 · 수수료 얼마 썼어' · '월세 얼마 나갔어' · '급여 · 인건비 얼마 나갔어' — 썼다 · 나갔다는 말이 있을 때만 그 이름의 줄로
  //   (전에는 이번 달 전체로 답하거나 · 급여 계산으로 갔다 · '수수료 얼마야' 처럼 받을 돈일 수 있는 말은 그대로)
  const named = cat || (wm && !SPEND_WORD_NOT.test(wm[1].trim())) || !SPEND_OUT.test(t) ? null : SPEND_NAMED.exec(t)
  const word = wm && !SPEND_WORD_NOT.test(wm[1].trim()) ? wm[1].trim() : named ? named[1].replace(/\s+/g, '') : ''
  const short = SHORT_SPAN.exec(t)?.[1] ?? ''
  // D-871 달 요약 · 줄로 답할 수 없는 기간('다음 분기 · 분기별 · 내년 식비')은 이번 달로 답하지 않는다
  if (/(다음\s*분기|분기\s*별|반기\s*별|월\s*별|내년|재작년)/.test(t)) return null
  // 기간이 한 달보다 짧거나 · 갈래 · 이름을 짚은 말만 받는다(그 밖의 '이번 달 비용 얼마야' 는 돈 한 장이 그대로)
  if (!cat && !word && !(short && SPENT.test(t))) return null
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7))
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay()
  const monday = addDays(today, -((dow + 6) % 7))
  let from = `${today.slice(0, 7)}-01`
  let to = monthLast(y, m)
  let label = `이번 달(${m}월)`
  if (/오늘/.test(short)) [from, to, label] = [today, today, '오늘']
  else if (/어제/.test(short)) [from, to, label] = [addDays(today, -1), addDays(today, -1), '어제']
  else if (/그저께|그제|엊그제/.test(short)) [from, to, label] = [addDays(today, -2), addDays(today, -2), '그저께']
  else if (/이번\s*주|금주/.test(short)) [from, to, label] = [monday, today, '이번 주']
  else if (/지난\s*주|저번\s*주/.test(short)) [from, to, label] = [addDays(monday, -7), addDays(monday, -1), '지난주']
  else if (/(지난\s*달|저번\s*달|전달|전월)/.test(t)) {
    const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1]
    ;[from, to, label] = [`${py}-${String(pm).padStart(2, '0')}-01`, monthLast(py, pm), `지난달(${pm}월)`]
  } else if (spanOfPeriod(t, today)) {
    // D-871 분기 · 반기 · 작년 달('3분기 식비 얼마 썼어 · 작년 11월 택시비') — 그 기간의 줄만(전에는 이번 달 · 작년 전체로 답했다)
    const sp = spanOfPeriod(t, today)!
    ;[from, to, label] = [sp.from, sp.to > today ? today : sp.to, sp.label]
  } else if (/(올해|금년)/.test(t)) [from, to, label] = [`${y}-01-01`, today, `올해(${y}년)`]
  else if (/(작년|지난\s*해|전년)/.test(t)) [from, to, label] = [`${y - 1}-01-01`, `${y - 1}-12-31`, `작년(${y - 1}년)`]
  else {
    const said = /(?:^|[^\d])(\d{1,2})\s*월(?!\s*\d)/.exec(t)
    const sm = said ? Number(said[1]) : 0
    if (sm >= 1 && sm <= 12 && sm !== m) {
      const sy = sm > m ? y - 1 : y
      ;[from, to, label] = [`${sy}-${String(sm).padStart(2, '0')}-01`, monthLast(sy, sm), `${sy === y ? '' : '지난해 '}${sm}월`]
    }
  }
  const what = cat ? (cat[1].exec(t)?.[1] ?? '') : named && word ? named[0].replace(/\s+/g, '') : wm && word ? `${word}${wm[2]}` : ''
  return { from, to, label, ...(cat ? { category: cat[0] } : {}), ...(word ? { word } : {}), what }
}

/** D-845 쓴 돈 한 장 — lines = 매출 · 비용 화면의 줄(costInMonth lines · 기간에 걸친 달들) */
export function spendResult(ask: SpendAsk, all: readonly CostLine[], today = ''): CommandResult {
  const mine = all.filter((l) => l.date >= ask.from && l.date <= ask.to && (!ask.category || l.category === ask.category) && (!ask.word || l.name.includes(ask.word)))
  // 나간 돈은 오늘까지 — 그 기간에 아직 나갈 줄(정기 결제)은 '없다' 고 하지 않고 언제 나갈지 말한다
  const ahead = today ? mine.filter((l) => l.date > today).sort((a, b) => a.date.localeCompare(b.date)) : []
  const aheadSum = ahead.reduce((acc, l) => acc + l.krw, 0)
  const day = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`
  const hit = mine
    .filter((l) => !today || l.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name))
  const sum = hit.reduce((acc, l) => acc + l.krw, 0)
  const what = ask.what || '쓴 돈'
  const rows: CommandRow[] = hit.slice(0, 8).map((l) => ({ label: `${Number(l.date.slice(5, 7))}/${Number(l.date.slice(8))}`, value: `${l.name} ${won(l.krw)}` }))
  return {
    kind: 'money',
    ok: true,
    // D-858 조사는 받침을 보고('커피값으로 · 월급으로 · 택시비로 · 월세로')
    title: hit.length ? `${ask.label} ${what} ${won(sum)} — ${hit.length}건` : ahead.length ? `${ask.label} ${what} — 아직 나가지 않았어요 · ${day(ahead[0].date)}${ahead.length > 1 ? '부터' : '에'} ${won(aheadSum)} 나갈 예정` : `${ask.label} ${what}${particle(what, '으로/로')} 적힌 것이 없어요`,
    heard: [`${ask.label} ${what}`],
    rows: hit.length ? rows : ahead.slice(0, 8).map((l) => ({ label: day(l.date), value: `${l.name} ${won(l.krw)}` })),
    notes: [
      ...(hit.length && ahead.length ? [`앞으로 나갈 것 ${ahead.length}건 ${won(aheadSum)} — ${day(ahead[0].date)} ${ahead[0].name}${ahead.length > 1 ? ' …' : ''}`] : []),
      ...(hit.length > 8 ? [`${hit.length - 8}건 더 있어요 — 매출 · 비용 화면에서 모두 보세요`] : []),
      ask.word ? `이름에 ${quoted(ask.word, '이/가')} 든 줄만 셌어요` : '매출 · 비용 화면의 줄 그대로예요(직접 적은 쓴 돈 · 정기 결제)',
      ...(hit.length === 0 && !ahead.length ? ["쓴 돈은 '택시비 2만 원 썼어' 처럼 말하면 적혀요"] : []),
    ],
    links: [{ label: '매출 · 비용 열기', path: '/money' }],
    // 줄 이름에는 사람 이름이 들 수 있다 — AI 에는 합계만
    aiText: `${ask.label} ${what}(규칙 계산 · 숫자 그대로): ${won(sum)} · ${hit.length}건${ahead.length ? ` · 앞으로 나갈 예정 ${won(aheadSum)}` : ''}`,
  }
}

/**
 * D-872 한 달보다 짧은 기간의 들어온 · 들어올 돈 — '오늘 얼마 들어왔어 · 어제 매출 얼마였어 · 이번 주 얼마 벌었어 · 지난주 들어온 돈' ·
 * '이번 주 들어올 돈 얼마야 · 다음 주 받을 돈 · 내일 들어올 돈 있어'.
 * 전에는 규칙 답이 없거나('이번 주 매출') 이번 달 숫자로 답했다('다음 주 들어올 돈 · 이번 주 받을 돈'). 새 계산은 없다 —
 * 매출 · 비용 화면의 매출 줄(입금한 날 · 받기로 한 날)을 그 기간으로 걸러 더한다(쓴 돈 D-845 와 같은 방법).
 */
/** D-881 수금 항목 · 매출 이름 + 받았다는 말('계약금 얼마 들어왔어 · 성공보수 얼마 받았어 · 강의료 얼마 입금됐어') */
const INCOME_LABEL = /(계약금|착수금|선금|중도금|잔금|성공\s*보수|[가-힣]{2,6}(?:료|비))\s*(?:는|은|이|가|를|을|로|도)?\s*(?:얼마|몇\s*건)\s*(?:나\s*)?(?:들어왔|받았|입금\s*(?:됐|되었|됨)|벌었)/
const INCOME_SPAN = /(오늘|어제|그저께|그제|엊그제|내일|모레|이번\s*주|금주|지난\s*주|저번\s*주|다음\s*주|담주)/
const INCOME_WORD = /(매출|수입|들어온\s*(?:돈|거|것|게)|들어왔|벌었|번\s*돈|입금|수금|들어올\s*(?:돈|거|것|게)|들어오는\s*(?:돈|거|것|게)|받을\s*돈|받기로\s*한\s*돈)/
const INCOME_ASKS = /(얼마|있어|있나|있지|뭐|알려|보여|내역|정리|몇\s*건)/
const INCOME_NOT = /(썼|쓴\s*돈|비용|지출|나간|나갈|서류|상담|신청|문의|공고|고객|업체|거래처|메일|문자|카톡|전화|평균|보다|(?<!접)대비|비교|늘었|줄었|순위|제일|가장|못\s*받은|안\s*들어온|미수금?|밀린|남는|순이익|이익|일정|할\s*일|약속|미팅|확인해)/

export function incomeAsk(text: string, today: string): IncomeAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  // D-881 이름으로 물은 받은 돈 — '계약금 얼마 들어왔어 · 이번 달 성공보수 얼마 받았어 · 강의료 얼마 들어왔어'(전에는 규칙 답 없음 · '성공보수' 는 급여 계산으로 갔다)
  //   매출 줄(수금 항목 이름 · 직접 적은 매출 이름)에 그 낱말이 든 것만 거른다 · 기간은 말한 대로(안 말했으면 이번 달)
  const lab = INCOME_LABEL.exec(t)
  if (lab && t.length <= 40 && !MONEY_NOT.test(t) && !/(썼|쓴\s*돈|지출|나갔|냈어|줬어|보다|(?<!접)대비|비교|평균|왜|못\s*받은|안\s*들어온|미수금?|밀린|들어올|받을|예정)/.test(t)) {
    const word = lab[1].replace(/\s+/g, '')
    const y0 = Number(today.slice(0, 4))
    const m0 = Number(today.slice(5, 7))
    const dow0 = new Date(`${today}T00:00:00Z`).getUTCDay()
    const mon0 = addDays(today, -((dow0 + 6) % 7))
    if (/오늘/.test(t)) return { from: today, to: today, label: '오늘', word }
    if (/어제/.test(t)) return { from: addDays(today, -1), to: addDays(today, -1), label: '어제', word }
    if (/(이번\s*주|금주)/.test(t)) return { from: mon0, to: today, label: '이번 주', word }
    if (/(지난\s*주|저번\s*주)/.test(t)) return { from: addDays(mon0, -7), to: addDays(mon0, -1), label: '지난주', word }
    if (/(지난\s*달|저번\s*달|전달|전월)/.test(t)) {
      const [py, pm] = m0 === 1 ? [y0 - 1, 12] : [y0, m0 - 1]
      return { from: `${py}-${String(pm).padStart(2, '0')}-01`, to: monthLast(py, pm), label: `지난달(${pm}월)`, word }
    }
    if (/(올해|금년)/.test(t)) return { from: `${y0}-01-01`, to: today, label: `올해(${y0}년)`, word }
    if (/(작년|지난\s*해|전년)/.test(t)) return { from: `${y0 - 1}-01-01`, to: `${y0 - 1}-12-31`, label: `작년(${y0 - 1}년)`, word }
    if (/(분기|반기|다음\s*달|내년|\d{1,2}\s*월)/.test(t)) return null
    return { from: `${today.slice(0, 7)}-01`, to: today, label: `이번 달(${m0}월)`, word }
  }
  if (t.length < 6 || t.length > 40 || MONEY_NOT.test(t) || INCOME_NOT.test(t)) return null
  const span = INCOME_SPAN.exec(t)?.[1].replace(/\s+/g, '') ?? ''
  if (!span || !INCOME_WORD.test(t) || !INCOME_ASKS.test(t)) return null
  // 달 · 해 · 분기를 같이 말했으면 그쪽 길잡이가 받는다
  if (/(이번\s*달|이달|지난\s*달|저번\s*달|다음\s*달|올해|작년|분기|반기|\d{1,2}\s*월)/.test(t)) return null
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay()
  const monday = addDays(today, -((dow + 6) % 7))
  const future = /^(내일|모레|다음주|담주)$/.test(span)
  const due = future || /(들어올|들어오는|받을\s*돈|받기로|예정)/.test(t)
  // 지난 날에 '들어올 돈' 을 묻는 말은 받지 않는다(이미 지난 날의 예정은 못 받은 돈 이야기다)
  if (due && /^(어제|그저께|그제|엊그제|지난주|저번주)$/.test(span)) return null
  if (span === '오늘') return { from: today, to: today, label: '오늘', ...(due ? { due } : {}) }
  if (span === '어제') return { from: addDays(today, -1), to: addDays(today, -1), label: '어제' }
  if (/^(그저께|그제|엊그제)$/.test(span)) return { from: addDays(today, -2), to: addDays(today, -2), label: '그저께' }
  if (span === '내일') return { from: addDays(today, 1), to: addDays(today, 1), label: '내일', due: true }
  if (span === '모레') return { from: addDays(today, 2), to: addDays(today, 2), label: '모레', due: true }
  if (/^(지난주|저번주)$/.test(span)) return { from: addDays(monday, -7), to: addDays(monday, -1), label: '지난주' }
  if (/^(다음주|담주)$/.test(span)) return { from: addDays(monday, 7), to: addDays(monday, 13), label: '다음 주', due: true }
  // 이번 주 — 들어온 돈은 월요일 ~ 오늘 · 들어올 돈은 오늘 ~ 일요일
  return due ? { from: today, to: addDays(monday, 6), label: '이번 주', due: true } : { from: monday, to: today, label: '이번 주' }
}

/** D-872 짧은 기간의 들어온 · 들어올 돈 한 장 — lines = 그 기간에 걸친 달들의 매출 줄(매출 · 비용 화면과 같은 줄) */
export function incomeResult(ask: IncomeAsk, lines: readonly { kind: 'received' | 'expected' | 'overdue'; date: string; clientName: string; label: string; amount: number; refund?: true }[]): CommandResult {
  const want = ask.due ? 'expected' : 'received'
  const seen = new Set<string>()
  const hit = lines
    .filter((l) => l.kind === want && l.date >= ask.from && l.date <= ask.to && (!ask.word || l.label.replace(/\s+/g, '').includes(ask.word)))
    // 두 달에 걸친 기간이면 같은 줄이 두 번 읽힐 수 있다 — 한 번만
    .filter((l) => {
      const k = `${l.date}|${l.clientName}|${l.label}|${l.amount}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    .sort((a, b) => (ask.due ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)))
  const sum = hit.reduce((acc, l) => acc + l.amount, 0)
  const what = ask.word ? `들어온 ${ask.word}` : ask.due ? '들어올 돈' : '들어온 돈'
  const rows: CommandRow[] = hit.slice(0, 8).map((l) => ({ label: `${Number(l.date.slice(5, 7))}/${Number(l.date.slice(8))}`, value: `${[l.clientName, l.label].filter(Boolean).join(' ')} ${l.refund ? `돌려줌 ${won(l.amount)}` : won(l.amount)}` }))
  const back = hit.filter((l) => l.refund).length
  return {
    kind: 'money',
    ok: true,
    title: hit.length ? `${ask.label} ${what} ${won(sum)} — ${back ? `받은 것 ${hit.length - back}건 · 돌려준 것 ${back}건` : `${hit.length}건`}` : ask.word ? `${ask.label} 들어온 ${ask.word}${particle(ask.word, '이/가')} 없어요` : ask.due ? `${ask.label} 들어올 예정인 돈이 없어요` : `${ask.label} 들어온 돈이 없어요`,
    heard: [`${ask.label} ${what}`],
    rows,
    notes: [
      ...(hit.length > 8 ? [`${hit.length - 8}건 더 있어요 — 매출 · 비용 화면에서 모두 보세요`] : []),
      ask.word ? `이름에 ${quoted(ask.word, '이/가')} 든 줄만 셌어요(입금한 날 기준 · 계약 수금 항목 · 직접 적은 매출)` : ask.due ? '받기로 한 날이 이 기간인 돈이에요(받을 날이 지난 돈은 "못 받은 돈 얼마야" 로)' : '입금한 날이 이 기간인 돈이에요(계약 수금 · 직접 적은 매출)',
      ...(hit.length === 0 && !ask.due ? ["받은 돈은 '○○ 잔금 받았어' 처럼 말하면 적혀요"] : []),
    ],
    links: [{ label: '매출 · 비용 열기', path: '/money' }],
    // 줄에는 업체 이름이 든다 — AI 에는 합계만
    aiText: `${ask.label} ${what}(규칙 계산 · 숫자 그대로): ${won(sum)} · ${hit.length}건`,
  }
}

const prevYm = (ym: string): string => {
  const [y, m] = ym.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/** D-862 '이번 달 얼마 남았어 · 지난달 얼마 남겼지 · 이번 달 남는 게 얼마야' — 때 말 + '얼마 남…' 뿐인 말은 남는 돈을 묻는 말이다.
 *  무엇이 남았는지 다른 이름이 있으면('서류 얼마 남았어 · 무료 기간 얼마 남았어') 받지 않는다 · '얼마나 남았어' 는 날 수일 수도 있어 받지 않는다 */
const NET_LEFT =
  /^(이번\s*달|이달|지난\s*달|저번\s*달|전달|\d{1,2}\s*월)(?:에는|에|은|는)?\s*(?:돈\s*(?:은|이)?\s*)?(?:얼마\s*(?:가\s*)?(?:남았|남아|남겼|남지|남는|남나)[가-힣]{0,3}|(?:남는|남은)\s*게\s*얼마[가-힣]{0,3})\s*\??$/

/** 매출 · 번 돈을 묻는 말 앞에 조건(꾸미는 말)이 없는가 — 때 말 · '우리 · 전체 · 총 · 예상 · 실제' 같은 말만 있으면 조건이 없는 것 */
function plainRevenueHead(t: string): boolean {
  const m = /(매출|수입|번\s*돈|벌었)/.exec(t)
  if (!m) return true
  const head = t
    .slice(0, m.index)
    .replace(/(이번\s*달|요번\s*달|이\s*달|금월|당월|지난\s*달|저번\s*달|전달|전월|다음\s*달|내달|익월|올해|금년|작년|지난\s*해|전년|20\d{2}\s*년|\d{1,2}\s*월|오늘|어제|그저께|그제|이번\s*주|금주|지난\s*주|저번\s*주|다음\s*주|연간|한\s*해|누적|지금까지|여태|이제까지)/g, '')
    .replace(/(우리|저희|내|회사|전체|모두|전부|총|예상|실제|순|현재|요즘|에는|에|은|는|이|가|의|도|까지|얼마나|얼마|돈|,)/g, '')
    .replace(/\s+/g, '')
  return head.length === 0
}

/** 쓴 돈을 묻는 말 앞에 조건(꾸미는 말)이 없는가 */
function plainCostHead(t: string): boolean {
  const m = /(얼마\s*(?:를\s*|나\s*)?(?:썼|나갔|냈)|쓴\s*돈|비용|지출|나간\s*돈|나갈\s*돈)/.exec(t)
  if (!m || /(매출|수입|남는|이익|받을|들어)/.test(t)) return true
  const head = t
    .slice(0, m.index)
    .replace(/(이번\s*달|요번\s*달|이\s*달|금월|당월|지난\s*달|저번\s*달|전달|전월|다음\s*달|내달|익월|올해|금년|작년|지난\s*해|전년|20\d{2}\s*년|\d{1,2}\s*월|오늘|어제|그저께|그제|이번\s*주|금주|지난\s*주|저번\s*주|다음\s*주|연간|한\s*해|누적|지금까지|여태|이제까지)/g, '')
    .replace(/(우리|저희|내|회사|전체|모두|전부|총|예상|실제|현재|요즘|에는|에|은|는|이|가|의|도|까지|돈|을|를|,)/g, '')
    .replace(/\s+/g, '')
  return head.length === 0
}

export function moneyAsk(text: string, today: string): MoneyAsk | null {
  const t0 = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  const left = NET_LEFT.exec(t0)
  const t = left ? `${left[1]} 남는 돈 얼마야` : t0
  // D-845 쓴 돈을 짧은 기간 · 갈래로 물은 말이 먼저('교통비 얼마야' 처럼 돈 낱말이 없는 말도)
  const spend = spendAsk(t, today)
  if (spend) return { ym: spend.from.slice(0, 7), label: spend.label, focus: 'cost', spend }
  // D-872 짧은 기간의 들어온 · 들어올 돈('오늘 얼마 들어왔어 · 이번 주 매출 · 다음 주 들어올 돈')
  const income = incomeAsk(t, today)
  if (income) return { ym: income.from.slice(0, 7), label: income.label, focus: 'revenue', income }
  if (t.length < 4 || t.length > 50 || !MONEY.test(t) || !MONEY_WHAT.test(t) || MONEY_NOT.test(t)) return null
  // D-865 견주는 말('지난달보다 매출 얼마나 늘었어 · 지난달 대비 매출 어때')은 한 기간의 숫자로 답하지 않는다
  //   (전에는 지난달 숫자 한 장을 냈다 — 견준 한 장은 moneyCompare compareAsk 가 먼저 받는다 · 못 받은 말은 대화로)
  if (/(보다|(?<!접)대비|비교)/.test(t) && !/(받을\s*돈|못\s*받은|미수금?|밀린\s*돈)/.test(t)) return null
  // D-868 순위 · 등수를 묻는 말('고객 매출 순위 · 매출 몇 등')은 한 기간의 숫자로 답하지 않는다(전에는 이번 달 매출 한 장을 냈다)
  if (/(순위|랭킹|몇\s*등)/.test(t)) return null
  // D-881 조건이 붙은 매출('강의 매출 · 정책자금 매출 · 제조업 고객 매출 · 카드 매출 얼마야')은 전체 매출로 답하지 않는다(전에는 조건을 버리고 이번 달 전체를 냈다 — 대화로)
  if (!plainRevenueHead(t)) return null
  // D-882 쓴 돈도 같다 — '카드로 얼마 썼어 · 마케팅에 얼마 썼어 · 고객 접대에 얼마 썼어' 는 전체 비용으로 답하지 않는다(갈래 · 이름으로 읽힌 말은 위 spendAsk 가 이미 받았다)
  if (!plainCostHead(t)) return null
  // D-871 평균을 묻는 말('월평균 지출 얼마야 · 이번 달 평균 매출')은 한 달 숫자로 답하지 않는다(전에는 이번 달 숫자를 평균처럼 냈다 — 대화로)
  if (/평균/.test(t)) return null
  // D-845 한 달보다 짧은 기간의 매출 · 남는 돈('오늘 얼마 벌었어 · 이번 주 매출')은 한 달 숫자로 답하지 않는다(D-817 과 같은 까닭 — 대화가 받는다)
  if (SHORT_SPAN.test(t) && !/(받을\s*돈|못\s*받은|미수금?|밀린\s*돈)/.test(t)) return null
  // D-817 한 해 · 분기를 묻는 말('올해 매출 얼마야')은 한 달 숫자로 답하지 않는다 — 이번 달 숫자를 그 답처럼 보이지 않게.
  // D-832 올해 · 작년 · 20XX년은 달 요약을 달마다 더한 한 해 한 장으로(분기 · 반기 · 내년 · 견주는 말은 예전처럼 대화가)
  // D-871 '누적 매출 얼마야 · 지금까지 얼마 벌었어' 는 올해 1월부터 더한 한 해 한 장(전에는 이번 달 숫자를 냈다 · 달을 말했으면 그 달 그대로)
  const cumul = /(누적|지금까지|여태|이제까지)/.test(t) && !/(이번\s*달|이달|지난\s*달|저번\s*달|다음\s*달|\d{1,2}\s*월)/.test(t)
  if (YEAR_SPAN.test(t) || cumul) {
    if (YEAR_NOT.test(t)) return null
    const thisYear = Number(today.slice(0, 4))
    const said4 = /(?:^|[^\d])(20\d{2})\s*년/.exec(t)
    const year = said4 ? Number(said4[1]) : /(작년|지난\s*해|전년)/.test(t) ? thisYear - 1 : thisYear
    if (year > thisYear || year < thisYear - 5) return null
    const yFocus: MoneyAsk['focus'] = /(받을\s*돈|못\s*받은\s*돈|안\s*들어온\s*돈|밀린\s*돈|받아야\s*(?:할|하는)\s*돈|미수금?|수금)/.test(t) ? 'receivable' : /(비용|지출|나간\s*돈|쓴\s*돈|썼)/.test(t) && !/(매출|수입|남는|이익)/.test(t) ? 'cost' : /(매출|수입|들어온|번\s*돈|벌었)/.test(t) && !/(비용|남는|이익)/.test(t) ? 'revenue' : 'all'
    return { ym: `${year}-01`, label: year === thisYear ? `올해(${year}년)` : year === thisYear - 1 ? `작년(${year}년)` : `${year}년`, focus: yFocus === 'receivable' ? 'all' : yFocus, year }
  }
  // '글 얼마 썼어 · AI 얼마 썼어' 는 돈 이야기가 아니다
  if (/얼마\s*(?:를\s*)?썼/.test(t) && /(AI|에이아이|글|대본|토큰|시간|용량)/i.test(t)) return null
  const last = /(지난\s*달|저번\s*달|전달|전월)/.test(t)
  // D-817 '11월 매출 얼마야' — 말한 달로(올해 그 달 · 아직 안 온 달이면 지난해)
  const said = !last ? /(?:^|[^\d])(\d{1,2})\s*월(?!\s*\d)/.exec(t) : null
  const saidYm = (() => {
    if (!said) return ''
    const m = Number(said[1])
    if (m < 1 || m > 12) return ''
    const y = Number(today.slice(0, 4)) - (m > Number(today.slice(5, 7)) ? 1 : 0)
    return `${y}-${String(m).padStart(2, '0')}`
  })()
  const focus: MoneyAsk['focus'] = /(받을\s*돈|못\s*받은\s*돈|안\s*들어온\s*돈|밀린\s*돈|받아야\s*(?:할|하는)\s*돈|미수금?|수금)/.test(t) ? 'receivable' : /(비용|지출|나간\s*돈|쓴\s*돈|썼)/.test(t) && !/(매출|수입|남는|이익)/.test(t) ? 'cost' : /(매출|수입|들어온|번\s*돈|벌었)/.test(t) && !/(비용|남는|이익)/.test(t) ? 'revenue' : 'all'
  if (saidYm && saidYm !== today.slice(0, 7)) return { ym: saidYm, label: `${saidYm.slice(0, 4) === today.slice(0, 4) ? '' : '지난해 '}${Number(saidYm.slice(5))}월`, focus }
  // D-845 '다음 달 들어올 돈 얼마야' — 다음 달 요약(전에는 이번 달 숫자로 답했다)
  if (!last && /(다음\s*달|내달|익월)/.test(t)) {
    const [cy, cm] = today.slice(0, 7).split('-').map(Number)
    const nym = cm === 12 ? `${cy + 1}-01` : `${cy}-${String(cm + 1).padStart(2, '0')}`
    return { ym: nym, label: `다음 달(${Number(nym.slice(5))}월)`, focus }
  }
  const ym = last ? prevYm(today.slice(0, 7)) : today.slice(0, 7)
  return { ym, label: `${last ? '지난달' : '이번 달'}(${Number(ym.slice(5))}월)`, focus }
}

export interface MoneyInput {
  records: readonly ClientOpsRecord[]
  subscriptions: readonly Subscription[]
  expenses: readonly Expense[]
  settings: FinanceSettings
  incomes: readonly Income[]
}

/** D-792 정기 결제 묻기 — '정기 결제 뭐 있어' · '구독료 얼마 나가' · '매달 나가는 돈 뭐 있어' */
const SUBS = /(정기\s*결제|구독료|매달\s*나가는\s*(?:돈|것|거)|고정\s*(?:비|지출))/
const SUBS_WHAT = /(뭐|무엇|얼마|있어|있나|나가|알려|보여|정리|몇\s*(?:개|건))/

export function subsAsk(text: string, today: string): MoneyAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 4 || t.length > 40 || !SUBS.test(t) || !SUBS_WHAT.test(t) || MONEY_NOT.test(t) || /(해지|취소|끊어|결제\s*수단|카드\s*바꿔)/.test(t)) return null
  return { ym: today.slice(0, 7), label: '정기 결제', focus: 'subs' }
}

/**
 * D-1029 세금계산서 발행할 것 묻기 — '세금계산서 발행할 거 있어 · 세금계산서 언제까지 끊어야 돼 · 세금계산서 안 끊은 거 뭐야'.
 * 맨 앞이 '세금계산서' 일 때만(업체 이름을 말한 것 · 할 일로 적는 말은 그대로) · 했다는 말('발행했어') · 하는 법은 받지 않는다.
 */
const INVOICE = /^(?:(?:오늘|이번\s*(?:주|달)|이달|지금|아직)\s*)?(?:안\s*(?:끊은|발행한|뗀)\s*)?(?:전자\s*)?세금\s*계산서/
const INVOICE_WHAT = /(?:(?:발행|끊|떼|챙)[가-힣]*\s*(?:할|야\s*할|을|을만한|안\s*한|못\s*한)?\s*(?:거|것|곳|업체|건|데)?.{0,6}(?:있|없|뭐|어디|몇|얼마|남|알려|보여|언제)|언제까지|몇\s*건|안\s*(?:끊은|발행한|한)\s*(?:거|것|곳)|^안\s*(?:끊은|발행한))/

export function invoiceAsk(text: string, today: string): MoneyAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 40 || !INVOICE.test(t) || !INVOICE_WHAT.test(t)) return null
  if (/(어떻게|방법|왜|(?:했|냈|끊었|뗐)(?:어|음|다|습니다)|넣어|적어|메모|할\s*일|일정|가산세|수정|취소|써\s*줘)/.test(t)) return null
  // 이미 발행한 것을 묻는 말 · 알림을 넣으라는 말 · 받는 쪽 · 보관 · 대행 · 안 하면 어떻게 되는지는 '발행할 것' 목록으로 답하지 않는다(뜻이 거꾸로다)
  if (/(?<!안\s?)(?:발행한|끊은|뗀)\s*(?:거|것|건|곳|업체|데|세금)/.test(t) || /라고|하게\s|(?:내일|모레|요일|\d+\s*일)\s*(?:에\s*)?알려/.test(t) || /(받아야|받을\s*수|받으면|보관|대행|안내|문구|문자|안\s*(?:하|끊으|떼)면|비용|매입)/.test(t)) return null
  return { ym: today.slice(0, 7), label: '세금계산서', focus: 'invoice' }
}

/** 돈 한 장 — 매출 · 비용 화면의 그 달 요약 그대로 */
export function moneyResult(ask: MoneyAsk, s: MonthSummary): CommandResult {
  const rows: CommandRow[] = []
  const r = s.revenue
  const c = s.cost
  // D-1081 지난 달은 '들어올 예정' 이 없다(이미 지났다) — 못 받은 돈으로('예정 0원(그중 지난 돈 253만)' 처럼 앞뒤가 안 맞던 글)
  const late = r.expected === 0 && r.overdue > 0
  const rev: CommandRow[] = [
    { label: '들어온 돈', value: won(r.received), strong: ask.focus === 'revenue' },
    ...(late ? [{ label: '못 받은 돈', value: won(r.overdue), strong: ask.focus === 'receivable' }] : [
    { label: '들어올 예정', value: `${won(r.expected)}${r.overdue > 0 ? ` (그중 받을 날 지난 돈 ${won(r.overdue)})` : ''}`, strong: ask.focus === 'receivable' },
    ]),
  ]
  // D-1042 이달에 앞으로 나갈 정기 결제는 '나간 돈' 이 아니다 — 따로 한 줄
  const toGo = c.total - s.costSoFar
  // 아직 아무 돈도 오가지 않은 달(다음 달) — '남는 돈 0원' 이 아니라 예상으로
  const ahead = r.received === 0 && s.costSoFar === 0 && (r.expected > 0 || c.total > 0)
  const cost: CommandRow[] = [{ label: '나간 돈', value: won(s.costSoFar), strong: ask.focus === 'cost' }]
  if (toGo > 0) cost.push({ label: '앞으로 나갈 돈(이달)', value: won(toGo) })
  if (c.total > 0) cost.push({ label: '· 정기 결제 / 쓴 돈 / 영업자', value: `${won(c.subscriptions)} / ${won(c.expenses)} / ${won(c.agent)}` })
  if (ask.focus === 'cost') rows.push(...cost)
  else if (ask.focus === 'revenue' || ask.focus === 'receivable') rows.push(...rev)
  else rows.push(...rev, ...cost, { label: '남는 돈(들어온 돈 − 나간 돈)', value: won(s.netSoFar), strong: true }, { label: '다 들어오면', value: won(s.netExpected) })
  const head =
    ask.focus === 'cost'
      ? `나간 돈 ${won(s.costSoFar)}${toGo > 0 ? ` · 앞으로 ${won(toGo)}` : ''}`
      : ask.focus === 'revenue'
        ? `들어온 돈 ${won(r.received)} · ${late ? `못 받은 돈 ${won(r.overdue)}` : `들어올 예정 ${won(r.expected)}`}`
        : ask.focus === 'receivable'
          ? late ? `못 받은 돈 ${won(r.overdue)}` : `들어올 예정 ${won(r.expected)}${r.overdue > 0 ? ` · 그중 지난 돈 ${won(r.overdue)}` : ''}`
          : ahead
            ? `남는 돈 예상 ${won(s.netExpected)} (들어올 예정 ${won(r.expected)} − 나갈 돈 ${won(c.total)})`
            : `남는 돈 ${won(s.netSoFar)} (들어온 돈 ${won(r.received)} − 나간 돈 ${won(s.costSoFar)})`
  const title = `${ask.label} — ${head}`
  return {
    kind: 'money',
    ok: true,
    title,
    heard: [`${ask.label} 돈`],
    rows,
    notes: ['매출 · 비용 화면과 같은 계산이에요(계약 수금 · 직접 적은 매출 · 정기 결제 · 쓴 돈)'],
    links: [{ label: '매출 · 비용 열기', path: '/money' }],
    aiText: [`${ask.label} 돈(규칙 계산 · 숫자 그대로)`, ...rows.map((x) => `- ${x.label}: ${x.value}`)].join('\n'),
  }
}

/**
 * D-832 한 해 돈 한 장 — 매출 · 비용 화면의 달 요약(monthSummary)을 달마다 더한다(새 계산을 만들지 않는다).
 * months = 그 해 1월 ~ 12월의 달 요약(순서대로). 올해면 아직 안 온 달은 '들어올 예정' 에만 들어간다.
 */
export function moneyYearResult(ask: MoneyAsk, months: readonly MonthSummary[], today: string): CommandResult {
  const year = ask.year ?? Number(today.slice(0, 4))
  const nowYm = today.slice(0, 7)
  const past = months.filter((m) => m.ym <= nowYm)
  const received = past.reduce((s, m) => s + m.revenue.received, 0)
  // D-1042 '나간 돈' 은 오늘까지 — 이달에 앞으로 나갈 정기 결제까지 나간 돈이라고 하지 않는다
  const spent = past.reduce((s, m) => s + m.costSoFar, 0)
  const expected = months.reduce((s, m) => s + m.revenue.expected, 0)
  const net = received - spent
  const rows: CommandRow[] = []
  if (ask.focus !== 'cost') rows.push({ label: '들어온 돈', value: won(received), strong: ask.focus === 'revenue' })
  if (ask.focus !== 'cost' && expected > 0) rows.push({ label: '들어올 예정', value: won(expected) })
  if (ask.focus !== 'revenue') rows.push({ label: '나간 돈', value: won(spent), strong: ask.focus === 'cost' })
  if (ask.focus === 'all') rows.push({ label: '남는 돈(들어온 돈 − 나간 돈)', value: won(net), strong: true })
  // 달마다 — 숫자가 있는 달만(가장 최근 달부터 여섯 달)
  const live = past.filter((m) => (ask.focus === 'cost' ? m.costSoFar > 0 : ask.focus === 'revenue' ? m.revenue.received > 0 : m.revenue.received > 0 || m.costSoFar > 0)).reverse()
  for (const m of live.slice(0, 6)) {
    rows.push({ label: `${Number(m.ym.slice(5))}월`, value: ask.focus === 'cost' ? won(m.costSoFar) : ask.focus === 'revenue' ? won(m.revenue.received) : `들어온 ${won(m.revenue.received)} · 나간 ${won(m.costSoFar)}` })
  }
  const head = ask.focus === 'cost' ? `나간 돈 ${won(spent)}` : ask.focus === 'revenue' ? `들어온 돈 ${won(received)}` : `남는 돈 ${won(net)} (들어온 돈 ${won(received)} − 나간 돈 ${won(spent)})`
  // D-871 분기 · 반기는 그 기간이 아직 안 끝났을 때만 '○월 ○일까지'
  const through = ask.months ? (months.some((m) => m.ym === nowYm) ? ` · ${Number(nowYm.slice(5))}월 ${Number(today.slice(8, 10))}일까지` : '') : year === Number(today.slice(0, 4)) ? ` · ${Number(nowYm.slice(5))}월까지` : ''
  return {
    kind: 'money',
    ok: true,
    title: `${ask.label}${through} — ${head}`,
    heard: [`${ask.label} 돈`],
    rows,
    notes: [
      '매출 · 비용 화면의 달마다 숫자를 더했어요(계약 수금 · 직접 적은 매출 · 정기 결제 · 쓴 돈)',
      ...(live.length > 6 ? [`달마다 숫자는 최근 여섯 달만 보여요 — 나머지는 매출 · 비용 화면에서`] : []),
      // 들어올 예정이 있으면 '적힌 돈이 없다' 고 하지 않는다(D-872 — 0원 옆에 예정 금액이 보이는데 없다고 하던 것)
      ...(live.length === 0 && !(expected > 0 && ask.focus !== 'cost') ? [ask.months ? '이 기간에 적힌 돈이 아직 없어요' : '이 해에 적힌 돈이 아직 없어요'] : []),
    ],
    links: [{ label: '매출 · 비용 열기', path: '/money' }],
    aiText: [`${ask.label} 돈(규칙 계산 · 달 요약을 더한 숫자 그대로)`, ...rows.map((x) => `- ${x.label}: ${x.value}`)].join('\n'),
  }
}

/* ------------------------------------------------------------------ */
/* 보낼 안내                                                              */
/* ------------------------------------------------------------------ */

const NOTICE = /(보낼\s*안내|안내\s*(?:보낼|뭐|몇)|(?:연락|전화)할\s*(?:곳|데|업체|사람|고객)|(?:연락|전화)해야\s*할\s*(?:곳|데|업체|사람|고객)|^(?:오늘|이번\s*주)?\s*연락해야\s*(?:돼|되|할|하)[가-힣]*\s*\??$|누구(?:한테|에게)\s*(?:연락|전화|문자|카톡)|독촉할|챙길\s*고객)/
const NOTICE_NOT = /(만들어|써\s*줘|작성|방법|어떻게)/

export function noticeAsk(text: string): boolean {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  return t.length >= 4 && t.length <= 50 && NOTICE.test(t) && !NOTICE_NOT.test(t)
}

/** 보낼 안내 한 장 — 오늘 [보낼 안내] 판과 같은 목록 · 같은 차례(문구 · 전화는 싣지 않는다) */
export function noticeResult(notices: readonly OutboundNotice[], kindWord: Readonly<Record<string, string>>): CommandResult {
  if (!notices.length) {
    return { kind: 'notices', ok: true, title: '오늘 고객에게 보낼 안내가 없어요', heard: ['오늘 보낼 안내'], rows: [], links: [{ label: '오늘 열기', path: '/' }], aiText: '' }
  }
  const rows: CommandRow[] = notices.slice(0, 5).map((n, i) => ({ label: `${n.companyName} · ${n.kindWord ?? kindWord[n.kind] ?? '안내'}`, value: n.title, strong: i === 0 }))
  return {
    kind: 'notices',
    ok: true,
    title: `오늘 보낼 안내 ${notices.length}건 — ${notices[0].companyName}부터`,
    heard: ['오늘 보낼 안내'],
    rows,
    ...(notices.length > 5 ? { notes: [`그 밖에 ${notices.length - 5}건 — [보낼 안내] 판에서 볼 수 있어요`] } : {}),
    links: [{ label: '보낼 안내 판 열기', path: '/?notices=1' }],
    aiText: '',
  }
}

/* ------------------------------------------------------------------ */
/* 도움말 — 말로 시킬 수 있는 것                                           */
/* ------------------------------------------------------------------ */

const HELP = /(뭐라고\s*(?:말|해야|하면|시키)|^(?:너|넌|여기서)?\s*(?:무엇을|뭘|뭐를|어떤\s*(?:걸|것을|일을))\s*(?:도와\s*줄|시킬|부탁할|해\s*줄)\s*수\s*있(?:어요?|나요?|니|지|습니까)\s*\??$|뭘\s*(?:시킬|말하면|말해야|할\s*수)|무슨\s*말(?:을|로)?\s*(?:하면|해야)|말로\s*(?:뭐|뭘|무엇|할\s*수|시킬)|시킬\s*수\s*있는|할\s*수\s*있는\s*(?:말|명령|일이?\s*뭐)|명령어?\s*(?:뭐|목록|알려|보여)|음성\s*(?:명령|사용법|도움말)|도움말\s*(?:보여|알려)?$|^도움말|^(?:너|넌|여기서|이걸로|말로)?\s*뭐\s*(?:를\s*)?(?:할|시킬)\s*수\s*있(?:어요?|니|나|지)\s*\??$|^(?:여기\s*)?(?:무슨|어떤)\s*기능(?:이|들이)?\s*(?:있(?:어요?|니|나|지)|돼|되지)\s*\??$|^기능\s*(?:뭐\s*있(?:어|지)|목록|알려\s*줘|보여\s*줘)\s*\??$|^(?:너|넌)\s*(?:뭐|뭘|무엇을?)\s*(?:할\s*줄\s*알아|잘\s*해|할\s*줄\s*아니)\s*\??$)/

export function helpAsk(text: string): boolean {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  // D-860 남에게 할 말을 묻는 조언('고객이 계약을 망설이면 뭐라고 해야 돼 · 대표님한테 뭐라고 말하면 좋을까')은 이 프로그램 쓰는 법을 묻는 말이 아니다 — 대화로
  const lead = t.includes('뭐라고') ? t.slice(0, t.indexOf('뭐라고')) : ''
  if (/(고객|대표|업체|거래처|직원|상대|사장|팀장|손님|한테|에게|[가-힣]면\s*$)/.test(lead) && !/(여기|너한테|너에게|말로|시키|이\s*프로그램|음성|마이크|OS|도우미)/.test(t)) return false
  return t.length >= 3 && t.length <= 40 && HELP.test(t)
}

export interface SayGroup {
  label: string
  says: string[]
  /** 전문 모듈 — 고객 계정(기본 OS)에는 안 보인다 */
  pro?: boolean
  /** D-819 고객 계정에만 보이는 보기(요금제 · 이용 기간 — 대표 · 팀장 계정에는 없다) */
  basicOnly?: boolean
}

/** 말로 시킬 수 있는 것 — 명령 길잡이가 실제로 알아듣는 말만 적는다(시험이 하나하나 길잡이에 넣어 본다) */
export const SAY_GROUPS: readonly SayGroup[] = [
  { label: '오늘', says: ['오늘 브리핑해 줘', '오늘 일정 뭐 있어', '내일 첫 일정 몇 시야', '연말까지 할 일', '놓치면 끝나는 기한 뭐 있어', '이번 주 한 일 정리해 줘', '지금 돌아가는 일 뭐 있어', '어제 뭐 했어', '알림 뭐 있어', '금요일에 뭐 있어', '밀린 일 뭐야', '매일 하는 일 뭐야', '오늘 뭐 남았어', '주말에 뭐 있어', '오늘 누구 만나', '끝난 일 보여 줘', '오늘 일정 알려 주고 이번 달 매출도 알려 줘', '이번 주 금요일이 며칠이야', '설날까지 며칠 남았어', '내일 쉬는 날이야', '이번 달 공휴일 뭐 있어', '오늘 마무리해 줘', '내일 준비해 줘', '맡긴 일 어떻게 돼 가', '알려 달라고 한 거 뭐 있어', '내일 3시에 시간 돼?', '이번 주 언제 비어?', '내일 오전 일정', '세무사 관련 할 일'] },
  { label: '할 일', says: ['내일 오후 3시 미팅 일정에 넣어 줘', '잔금 청구 금요일로 옮겨 줘', '세무사 미팅 4시로 바꿔 줘', '세무사 미팅 30분 미뤄 줘', '10분 뒤에 알려 줘', '매달 첫째 주 월요일 월간 회의 넣어 줘', '세무사 통화 중요 표시해 줘', '오늘 할 일 다 내일로 미뤄 줘', '새 할 일 내일 세무사 통화', '금요일 세무사 통화', '3시에 세무사 통화 넣어 줘', '중요 표시한 할 일 뭐 있어', '매주 월요일 미수금 정리하라고 알려 줘', '세무사랑 통화 잡아 줘', '30분 뒤에 세무사 전화하라고 알려 줘', '내일까지 견적서 보내야 돼', '세무사 미팅 30분 전에 알려 줘', '12월 24일부터 26일까지 휴가 넣어 줘', '내일 연차야'] },
  { label: '업체', says: ['새 업체 미래상사 등록해 줘', '오늘 받은 명함 등록해 줘', '기록에서 가지급금 찾아 줘', '어제 누구 만났지', '서류 덜 받은 업체 어디야', '오늘 보낼 안내 뭐 있어', '미수금 있는 업체 알려 줘', '진행 중인 업무 뭐 있어', '챙길 고객 누구야', '재계약 챙길 업체 어디야', '새 상담 신청 있어', '고객이 올린 서류 뭐 있어', '서류 만료된 업체 어디야', '이번 주에 받은 서류 뭐야', '서류 다 받은 업체 어디야'] },
  { label: '영업', says: ['영업 현황 알려 줘', '2차 미팅 단계 업체 어디야', '우리 고객 몇 곳이야', '제일 큰 고객 누구야', '다음 약속 안 잡은 업체 어디야', '이번 달 계약 몇 건이야', '새해 인사 보내 줘', '작년 서류 안 받은 업체 어디야', '이번 주 새로 들어온 고객 있어', '이번 달 문의 몇 건이야', '글 보고 온 고객 몇 명이야', '오래 머문 잠재고객 어디야', '연락 끊긴 잠재고객 누구야', '스레드 보고 문의 온 미래상사 등록해 줘', '제조업 고객 몇 곳이야', '전화번호 없는 업체 어디야', '이번 달 생일인 대표님 있어'] },
  { label: '돈', says: ['이번 달 매출 얼마야', '세무사한테 보낼 자료 만들어 줘', '주유비 6만 원 비용으로 적어 줘', '영수증 찍어서 비용으로 적을래', '어제 택시비 2만 원 썼어', '정기 결제 뭐 있어', '넷플릭스 해지했어', '100만 원의 10%는 얼마야', '방금 적은 돈 3만 원으로 고쳐 줘', '점심값 2만 원', '올해 얼마 벌었어', '이번 분기 매출 얼마야', '오늘 얼마 들어왔어', '이번 주 들어올 돈 얼마야', '이번 주 얼마 썼어', '이번 달 식비 얼마 썼어', '지난달보다 매출 늘었어', '이번 달 어디에 제일 많이 썼어', '올해 매출 제일 많은 달 언제야', '이번 달 성과 알려 줘', '세금계산서 발행할 거 있어'] },
  { label: '콘텐츠', says: ['오늘 콘텐츠 3개 뽑아 줘', '이번 주 뜨는 주제 뭐야', '인스타 글 하나 써 줘', '이번 주에 뭐 올릴까', '이번 주 몇 편 올렸어', '스레드 올렸어', '오늘 마케팅 뭐 해', '어떤 글이 고객 데려왔어'] },
  { label: '계산 · 판정', says: ['대표 월급 800 세금 20% 안으로 맞춰 줘', '가지급금 3억이면 손실 얼마야', '곧 열리는 지원사업 뭐 있어', '퇴직금 5억 근속 20년이면 세금 얼마야', '급여 계산기 열어 줘', '중진공 신청할 수 있는 업체 어디야', '정책자금 신청 준비 중인 업체 어디야', '연구소 되는 업체 어디야', '맞는 공고 있는 업체 어디야'], pro: true },
  // D-822 하는 법을 묻는 말 — 기능 안내 글 그대로 한 장(howCommand)
  { label: '하는 법', says: ['업체 등록은 어떻게 해', '서류는 어떻게 받아', '상담 신청은 어떻게 받아', '휴대폰에서도 돼?', '매출은 어떻게 적어', '글자 크기는 어떻게 바꿔', '고객 한꺼번에 등록하고 싶어', '사업자등록증은 어디서 떼', '납세증명서 어디서 발급받아'] },
  { label: '계정', says: ['이용 기간 언제까지야', '문의하고 싶어', '비밀번호 바꾸고 싶어', '로그아웃 해 줘', '요금제 뭐 있어', '내 정보 바꾸고 싶어', '이번 달 AI 몇 번 썼어'], basicOnly: true },
  { label: '화면 · 그 밖에', says: ['매일 아침 8시에 브리핑해 줘', '다시 말해 줘', '일정 열어 줘', '방금 거 취소해 줘', '일정 화면은 뭐 하는 곳이야', '글자 크게 해 줘', '뒤로 가 줘', '맨 위로 가 줘', '아침마다 알려 줘', '백업 받아 줘', '매일 저녁 6시 반에 하루 마무리 알려 줘', '테마 초록으로 바꿔 줘', '화면 넓게 해 줘', '메뉴 접어 줘', '글자가 너무 작아'] },
]

/** 업체 이름이 있어야 하는 말 — 등록된 첫 업체 이름을 넣어 보여 준다 */
const CLIENT_SAYS: readonly { say: (name: string) => string; pro?: boolean }[] = [
  { say: (n) => `${n} 전화번호 뭐야` },
  { say: (n) => `${n} 정책자금 돼?`, pro: true },
  { say: (n) => `${n} 말하기 대본 보여 줘`, pro: true },
  { say: (n) => `${n} 청년 2명 뽑으면 얼마 받아`, pro: true },
  { say: (n) => `${n}에 맞는 지원사업 뭐 있어`, pro: true },
  { say: (n) => `${n} 서류 뭐 남았어` },
  { say: (n) => `${n} 서류 다 받을 때까지 챙겨 줘` },
  { say: (n) => `${n} 직원 몇 명이야` },
  { say: (n) => `${n} 할 일 뭐 있어` },
  { say: (n) => `${n} 매출 30억으로 적어 줘` },
  { say: (n) => `${n} 최근에 뭐 했어` },
  { say: (n) => `${n} 이번 달 한 일 보낼 글 써 줘` },
  { say: (n) => `${n} 소개 부탁 글 써 줘` },
  { say: (n) => `${n} 서류 올리기 링크 줘` },
  { say: (n) => `${n} 정책자금 열어 줘`, pro: true },
  { say: (n) => `${n} 잔금 받았어` },
  { say: (n) => `${n} 계약했어` },
  { say: (n) => `${n} 사업자등록증 받았어` },
  { say: (n) => `${n} 미팅 안내 보냈어` },
  { say: (n) => `${n} 보낼 문구 줘` },
  { say: (n) => `${n} 벤처 인증 있다고 적어 줘` },
  { say: (n) => `${n} 메모해 줘 다음 주에 다시 통화하기로 함` },
  // D-980 — 보이는 보기는 38줄까지라 끝에(보기 차례를 밀어내지 않게)
  { say: (n) => `${n} 직원 육아휴직 쓰면 얼마 받아`, pro: true },
  { say: (n) => `${n} 방문 다녀왔어` },
  { say: (n) => `${n} 전화했는데 안 받으셔` },
  { say: (n) => `${n} 길찾기 열어 줘` },
  { say: (n) => `${n} 제안서 만들어 줘` },
  { say: (n) => `${n} 진행 상황 알릴 글 써 줘` },
  { say: (n) => `${n} 자문료 매달 25일 30만 원 받기로 했어` },
  { say: (n) => `${n} 계약 첫 안내 문구 보여 줘` },
  { say: (n) => `${n} 후기 부탁 글 써 줘` },
]

export function helpResult(basic: boolean, sampleClient = ''): CommandResult {
  const groups = SAY_GROUPS.filter((g) => !(basic && g.pro) && !(!basic && g.basicOnly))
  const name = sampleClient.replace(/\(주\)|㈜|주식회사/g, '').trim()
  const withClient = name ? CLIENT_SAYS.filter((c) => !(basic && c.pro)).map((c) => c.say(name)) : []
  const says = [...groups.flatMap((g) => g.says.slice(0, 2)), ...withClient].slice(0, 40)
  return {
    kind: 'help',
    ok: true,
    title: '이렇게 말해 보세요 — 누르면 질문칸에 들어가요',
    heard: ['말로 시킬 수 있는 것'],
    rows: [],
    says,
    notes: [basic ? '오늘 맨 위 · 찾기 · 오른쪽 대화 판 어디서 말해도 같은 길이에요' : '오늘 맨 위 · AI 비서 · 찾기 · 오른쪽 대화 판 어디서 말해도 같은 길이에요', '업체 이름을 같이 말하면 그 업체 일로 알아들어요', "이어서 짧게 물어도 돼요 — '내일은? · 교통비는? · 서류는?'", "잘못 말했으면 고쳐 말해도 돼요 — '아니 내일 · 식비 말고 교통비'"],
    links: [{ label: '사용법 안내 열기', path: '/guide' }],
    aiText: '',
  }
}

/* ------------------------------------------------------------------ */
/* D-772 오늘 브리핑 — 오늘 화면 여러 칸의 숫자를 한 장으로                    */
/* ------------------------------------------------------------------ */

const BRIEF = /(브리핑|오늘\s*(?:하루)?\s*(?:요약|현황|상황|정리)\s*(?:해|좀|알려|보여|부탁|$)|아침\s*(?:보고|인사)|하루\s*(?:요약|시작)|오늘\s*(?:하루)?\s*(?:어때|어떤가)\s*\??$|오늘\s*뭐\s*(?:있어|있지|있나|있니|있어요)\s*\??$|(?:^|\s)급한\s*(?:거|것|게|일)\s*(?:이|가|은|는)?\s*(?:뭐|뭐야|있어|있나|있니|알려|보여))/
/** 미팅 준비 · 글 쓰기 · 순서 정하기는 브리핑이 아니다(AI · 그 화면이 답한다) */
const BRIEF_NOT = /(미팅|회의|제안|자료|준비|콘텐츠|영상|글|대본|만들어|써\s*줘|작성|부터|먼저|순서|우선|이번\s*주|다음\s*주|지난\s*주|이번\s*달|지난\s*달|내일|어제|(?<!급)한\s*일)/

export function briefAsk(text: string): boolean {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  return t.length >= 4 && t.length <= 40 && BRIEF.test(t) && !BRIEF_NOT.test(t)
}

export interface BriefInput {
  today: string
  entries: readonly JournalEntry[]
  clients: readonly { id: string; companyName: string; nextAction?: string; nextActionDueDate?: string; archivedAt?: string | null }[]
  notices: readonly OutboundNotice[]
  kindWord: Readonly<Record<string, string>>
  /** 받을 날이 지난 돈 — 업체 수 · 합계 · 가장 큰 곳 이름 */
  overdue: { count: number; sum: number; first: string }
  /** D-1033 기한이 닷새 안이거나 지난 세금계산서 — 건수 · '1/11까지' */
  invoices?: { count: number; when: string; late: number }
  /** D-911 맡긴 일(D-909) — 아직 안 끝낸 수 · 다 된 수 · 다 된 첫 줄 */
  goals?: { open: number; done: number; firstDone: string }
  /** D-965 오늘 생일인 대표님 — 업체 이름만(대표 이름 · 나이는 싣지 않는다) */
  birthdays?: readonly string[]
  /** D-968 내일 생일인 대표님 — 하루 마무리 한 장에(미리 축하 글을 챙기게 · 업체 이름만) */
  birthdaysTomorrow?: readonly string[]
  /** D-1072 월요일 — 지난주에 이야기했는데 다음이 비어 있는 곳(주간 돌아보기와 같은 함수) */
  loose?: { count: number; first: string }
}

/** 오늘 한 장 — 오늘 화면 · 일정 · 보낼 안내 판 · 돈 탭이 쓰는 값 그대로(새 계산 없음 · 문구 · 전화는 싣지 않는다) */
export function briefResult(inp: BriefInput): CommandResult {
  const { today } = inp
  const name = new Map(inp.clients.map((c) => [c.id, c.companyName]))
  const who = (e: JournalEntry) => (e.clientId && name.get(e.clientId) && !e.content.includes(name.get(e.clientId) ?? '') ? ` · ${name.get(e.clientId)}` : '')
  const todos = inp.entries.filter((e) => e.entryType === 'follow_up' && !isDailyTodo(e))
  const late = todos.filter((e) => !e.completed && e.dueDate && e.dueDate < today).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const dueToday = todos.filter((e) => e.dueDate === today)
  const open = dueToday.filter((e) => !e.completed)
  const daily = inp.entries.filter(isDailyTodo)
  const dailyOpen = daily.filter((e) => !dailyDoneOn(e, today))
  const meets = inp.clients.filter((c) => !c.archivedAt && c.nextAction && c.nextActionDueDate === today)
  const rows: CommandRow[] = []
  if (late.length) rows.push({ label: `늦은 할 일 ${late.length}개`, value: `${late[0].content}${who(late[0])}${late.length > 1 ? ` 외 ${late.length - 1}개` : ''}`, strong: true })
  if (dueToday.length) rows.push({ label: `오늘 할 일 ${open.length}개 남음`, value: open.length ? `${open[0].content}${who(open[0])}${open.length > 1 ? ` 외 ${open.length - 1}개` : ''}` : `${dueToday.length}개 모두 끝냈어요` })
  if (daily.length) rows.push({ label: '매일 하는 일', value: dailyOpen.length ? `${dailyOpen.length}개 남음 — ${dailyOpen[0].content}` : '오늘 치 다 했어요' })
  if (meets.length) rows.push({ label: `업체 약속 ${meets.length}건`, value: `${meets[0].companyName} · ${meets[0].nextAction}${meets.length > 1 ? ` 외 ${meets.length - 1}건` : ''}` })
  if (inp.notices.length) rows.push({ label: `보낼 안내 ${inp.notices.length}건`, value: `${inp.notices[0].companyName} · ${inp.kindWord[inp.notices[0].kind] ?? '안내'}${inp.notices.length > 1 ? ` 외 ${inp.notices.length - 1}건` : ''}` })
  if (inp.overdue.count) rows.push({ label: `받을 날 지난 돈 ${inp.overdue.count}곳`, value: `${won(inp.overdue.sum)}${inp.overdue.first ? ` — ${inp.overdue.first}${inp.overdue.count > 1 ? ' 등' : ''}` : ''}` })
  // D-1033 세금계산서는 늦으면 되돌릴 수 없는 일 — 아침 한 장에도
  if (inp.invoices) rows.push({ label: `세금계산서 발행 ${inp.invoices.count}건`, value: inp.invoices.when, strong: inp.invoices.late > 0 })
  // D-965 오늘 생일인 대표님 — 회사 정보 '대표 생년월일' 칸의 달 · 날만(이번 달 생일 목록 D-874 와 같은 칸)
  const bd = inp.birthdays ?? []
  if (bd.length) rows.push({ label: `오늘 생일 ${bd.length}분`, value: `${bd[0]} 대표님${bd.length > 1 ? ` 외 ${bd.length - 1}분` : ''} — 축하 한마디 어때요` })
  // D-1072 한 주를 여는 날 — 지난주에 이야기하고 다음을 안 정한 곳
  if (inp.loose?.count) rows.push({ label: `다음이 빈 곳 ${inp.loose.count}곳`, value: `지난주에 이야기한 ${inp.loose.first}${inp.loose.count > 1 ? ` 외 ${inp.loose.count - 1}곳` : ''}` })
  // D-911 맡긴 일 — 다 된 것이 있으면 한 줄(끝내기는 사람이)
  if (inp.goals?.done) rows.push({ label: `맡긴 일 다 됨 ${inp.goals.done}개`, value: `${inp.goals.firstDone}${inp.goals.done > 1 ? ` 외 ${inp.goals.done - 1}개` : ''} — 할 일에서 끝내 주세요`, strong: true })
  const parts = [
    open.length ? `할 일 ${open.length}개` : '',
    late.length ? `늦은 것 ${late.length}개` : '',
    meets.length ? `약속 ${meets.length}건` : '',
    inp.notices.length ? `보낼 안내 ${inp.notices.length}건` : '',
    inp.overdue.count ? `받을 날 지난 돈 ${inp.overdue.count}곳` : '',
    inp.invoices ? `세금계산서 ${inp.invoices.count}건` : '',
    inp.goals?.done ? `맡긴 일 다 됨 ${inp.goals.done}개` : '',
    bd.length ? `대표님 생일 ${bd.length}분` : '',
    inp.loose?.count ? `다음이 빈 곳 ${inp.loose.count}곳` : '',
  ].filter(Boolean)
  const quiet = rows.length === 0
  return {
    kind: 'brief',
    ok: true,
    title: quiet ? '오늘은 잡힌 일이 없어요 — 급한 것도 없어요' : parts.length ? `오늘 — ${parts.join(' · ')}` : dailyOpen.length ? `오늘 — 매일 하는 일 ${dailyOpen.length}개 남음` : '오늘 할 일은 다 끝냈어요',
    heard: ['오늘 브리핑'],
    rows,
    notes: quiet ? undefined : ['오늘 화면 · 일정 · 보낼 안내 판과 같은 기록이에요'],
    links: [
      { label: '일정에서 보기', path: '/ops/calendar' },
      ...(inp.notices.length ? [{ label: '보낼 안내 판 열기', path: '/?notices=1' }] : []),
      ...(inp.invoices ? [{ label: '세금계산서 보기', path: '/money?invoice=1' }] : []),
      ...(inp.overdue.count ? [{ label: '매출 · 비용 열기', path: '/money' }] : []),
      ...(inp.loose?.count ? [{ label: '지난주 돌아보기', path: '/journal/week' }] : []),
    ],
    aiText: '',
  }
}

/* ------------------------------------------------------------------ */
/* D-866 하루 마무리 — 오늘 한 것 · 남은 것 · 내일 것을 한 장으로               */
/* ------------------------------------------------------------------ */

/**
 * '오늘 마무리해 줘 · 하루 마무리 · 퇴근 전에 정리해 줘 · 퇴근해도 돼?' — 무엇인지 말하지 않은 '마무리' 는 할 일을 끝내라는 말이 아니다.
 * 전에는 할 일 끝내기로 읽혀, 남은 할 일이 하나뿐이면 그 할 일을 끝내 버렸다.
 * 무엇을 마무리하는지 말한 것('세무사 통화 마무리해 줘 · 글 마무리해 줘')은 받지 않는다 — 맨 앞부터 맨 끝까지 이 꼴일 때만.
 */
const WRAP_LEAD = '(?:이제|슬슬|그만|그럼|자)?\\s*(?:오늘은?|하루|오늘\\s*하루|퇴근\\s*(?:하기\\s*)?전에?)?\\s*(?:(?:업무|일|일과|하루)(?:를|을|는|은)?\\s*)?(?:여기까지(?:만)?\\s*)?'
const WRAP_TAIL = '(?:해\\s*줘|해\\s*줄래|해\\s*볼까|지어\\s*줘|하자|할게|할래|부탁해?|정리(?:\\s*해\\s*줘)?|브리핑(?:\\s*해\\s*줘)?)?'
const WRAP: readonly RegExp[] = [
  // '오늘 마무리해 줘 · 하루 마무리 · 이제 마무리하자 · 오늘 업무 마감해 줘 · 오늘은 여기까지 마무리하자'
  new RegExp(`^${WRAP_LEAD}(?:마무리|마감)\\s*(?:좀\\s*)?${WRAP_TAIL}$`),
  // '하루 정리해 줘'('오늘 정리해 줘 · 오늘 하루 정리해 줘' 는 오늘 브리핑이 그대로 받는다)
  /^(?:이제\s*)?하루\s*(?:를\s*)?정리\s*(?:좀\s*)?(?:해\s*줘|해\s*줄래|하자|할게)?$/,
  // '퇴근 전에 정리해 줘 · 퇴근 전에 뭐 남았어 · 퇴근 전 할 일'
  /^퇴근\s*(?:하기\s*)?전(?:에)?\s*(?:정리|마무리|체크|확인|브리핑|뭐\s*남았|남은\s*(?:일|거|것)|할\s*(?:일|거|것)|뭐\s*(?:해야|하면))/,
  // '퇴근해도 돼? · 이제 퇴근해도 될까'
  /^(?:이제\s*)?퇴근\s*해도\s*(?:돼|되나|되니|되지|될까|괜찮)/,
  // '마무리 브리핑해 줘 · 저녁 브리핑 · 퇴근 브리핑'
  /^(?:오늘\s*)?(?:마무리|마감|저녁|퇴근)\s*브리핑\s*(?:좀\s*)?(?:해\s*줘|해\s*줄래|부탁해?)?$/,
  // '오늘은 여기까지 · 오늘은 여기까지 할게'
  /^오늘은?\s*여기까지(?:만)?\s*(?:할게|하자|할래|하고\s*퇴근(?:할게)?)?$/,
  // 물음표를 붙여 물은 '오늘 다 했어? · 오늘 일 다 끝났어?'(물음표 없는 '오늘 할 일 다 했어' 는 끝냈다는 말이다) · '오늘 하루 어땠어'
  /^오늘\s*(?:할\s*일|일|업무)?\s*(?:은|는)?\s*다\s*(?:했|끝났|끝냈)(?:어|나|니|지)\s*\?+$/,
  /^오늘\s*(?:하루)?\s*어땠(?:어|나|니|지)\s*\??$/,
]

export function wrapAsk(text: string): boolean {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/[.!~]+$/, '').trim()
  // '오늘 마감 정리해 줘' 는 다가오는 기한 목록이 그대로 받는다(D-786)
  if (t.length < 4 || t.length > 30 || /마감\s*정리/.test(t)) return false
  return WRAP.some((re) => re.test(t))
}

export interface WrapInput extends BriefInput {
  /** 오늘 한 것 — 한 일 돌아보기(D-801)와 같은 줄에서 끝낸 할 일 · 남긴 기록만(이름은 그 함수가 가린 채) */
  did: { total: number; finished: number; latest: string }
  /** D-1063 오늘 계약한 곳 · 들어온 돈 줄(dayDeals) */
  deals?: CommandRow[]
  /** 내일(YYYY-MM-DD) */
  tomorrow: string
  /** 지금 몇 분 — 오늘 약속의 시각이 지났는지(모르면 하루가 끝난 것으로 본다) */
  nowMin?: number
}

/** 하루 마무리 한 장 — 오늘 브리핑 · 한 일 돌아보기 · 일정이 쓰는 값 그대로(새 계산 없음 · 쓰는 일 0 — 남은 것을 옮기는 것은 말 한 번으로) */
export function wrapResult(inp: WrapInput): CommandResult {
  const { today, tomorrow, did } = inp
  const name = new Map(inp.clients.map((c) => [c.id, c.companyName]))
  const who = (e: JournalEntry) => (e.clientId && name.get(e.clientId) && !e.content.includes(name.get(e.clientId) ?? '') ? ` · ${name.get(e.clientId)}` : '')
  const todos = inp.entries.filter((e) => e.entryType === 'follow_up' && !isDailyTodo(e))
  const late = todos.filter((e) => !e.completed && e.dueDate && e.dueDate < today).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const dueToday = todos.filter((e) => e.dueDate === today)
  const open = dueToday.filter((e) => !e.completed)
  const daily = inp.entries.filter(isDailyTodo)
  const dailyOpen = daily.filter((e) => !dailyDoneOn(e, today))
  const next = todos.filter((e) => !e.completed && e.dueDate === tomorrow)
  const meets = inp.clients.filter((c) => !c.archivedAt && c.nextAction && c.nextActionDueDate === tomorrow)
  // D-1007 날짜 · 시각이 지난 업체 약속 — 했는지 안 적힌 것(오늘 화면 [결과 남기기] 와 같은 판정)
  const unsaid = inp.clients
    .filter((c) => !c.archivedAt && c.nextAction && ['late', 'now'].includes(apptDue(c.nextActionDueDate ?? '', c.nextAction, today, inp.nowMin ?? 24 * 60) ?? ''))
    .sort((a, b) => (b.nextActionDueDate ?? '').localeCompare(a.nextActionDueDate ?? ''))
  const more = (n: number, unit: string) => (n > 1 ? ` 외 ${n - 1}${unit}` : '')
  const rows: CommandRow[] = []
  if (open.length) rows.push({ label: `오늘 남은 할 일 ${open.length}개`, value: `${open[0].content}${who(open[0])}${more(open.length, '개')}`, strong: true })
  else if (dueToday.length) rows.push({ label: '오늘 할 일', value: `${dueToday.length}개 모두 끝냈어요` })
  if (late.length) rows.push({ label: `늦은 할 일 ${late.length}개`, value: `${late[0].content}${who(late[0])}${more(late.length, '개')}` })
  if (daily.length) rows.push({ label: '매일 하는 일', value: dailyOpen.length ? `${dailyOpen.length}개 남음 — ${dailyOpen[0].content}` : '오늘 치 다 했어요' })
  if (unsaid.length) rows.push({ label: `결과 안 적은 약속 ${unsaid.length}건`, value: `${unsaid[0].companyName} · ${unsaid[0].nextAction}${more(unsaid.length, '건')}` })
  if (inp.notices.length) rows.push({ label: `아직 안 보낸 안내 ${inp.notices.length}건`, value: `${inp.notices[0].companyName} · ${inp.kindWord[inp.notices[0].kind] ?? '안내'}${more(inp.notices.length, '건')}` })
  rows.push(...(inp.deals ?? []))
  if (did.total) rows.push({ label: `오늘 한 것 ${did.total}건`, value: `${did.finished ? `끝낸 할 일 ${did.finished}건` : '남긴 기록'}${did.latest ? ` — ${did.latest}` : ''}` })
  // D-968 내일 생일인 대표님 — 줄로만(머리 글 · 저녁 알림은 그대로 — 남은 일이 있을 때만 온다)
  const bdT = inp.birthdaysTomorrow ?? []
  if (bdT.length) rows.push({ label: `내일 생일 ${bdT.length}분`, value: `${bdT[0]} 대표님${more(bdT.length, '분')} — 축하 한마디 미리 챙겨 두세요` })
  if (next.length || meets.length) rows.push({ label: `내일 ${[next.length ? `할 일 ${next.length}개` : '', meets.length ? `약속 ${meets.length}건` : ''].filter(Boolean).join(' · ')}`, value: next.length ? `${next[0].content}${who(next[0])}${more(next.length, '개')}` : `${meets[0].companyName} · ${meets[0].nextAction}${more(meets.length, '건')}` })
  const left = [open.length ? `남은 할 일 ${open.length}개` : '', late.length ? `늦은 것 ${late.length}개` : '', dailyOpen.length ? `매일 하는 일 ${dailyOpen.length}개` : '', inp.notices.length ? `안 보낸 안내 ${inp.notices.length}건` : ''].filter(Boolean)
  const quiet = rows.length === 0
  // D-870 늦은 할 일도 말 한 번으로 옮길 수 있게('밀린 할 일 다 내일로 미뤄 줘' — 있던 길잡이가 읽는다)
  const says = [...(open.length ? ['오늘 할 일 다 내일로 미뤄 줘'] : []), ...(late.length ? ['밀린 할 일 다 내일로 미뤄 줘'] : []), ...(did.total ? ['오늘 뭐 했지'] : []), '내일 일정 뭐 있어']
  return {
    kind: 'wrap',
    ok: true,
    title: quiet ? '오늘은 남은 일도 남긴 기록도 없어요 — 편히 마무리하세요' : left.length ? `오늘 마무리 — ${left.join(' · ')}` : `오늘 할 일은 다 끝냈어요${did.total ? ` — 오늘 한 것 ${did.total}건` : ''}`,
    heard: ['하루 마무리'],
    rows,
    notes: quiet ? undefined : [open.length || late.length ? '보기만 했어요 — 남은 것 · 늦은 것은 아래 말 한 번으로 내일로 옮길 수 있어요' : '오늘 화면 · 일정과 같은 기록이에요(보기만 했어요)'],
    says,
    links: [
      { label: '일정에서 보기', path: '/ops/calendar' },
      ...(unsaid.length ? [{ label: `${unsaid[0].companyName} 약속 결과 남기기`, path: apptPath(unsaid[0].id) }] : []),
      ...(inp.notices.length ? [{ label: '보낼 안내 판 열기', path: '/?notices=1' }] : []),
    ],
    aiText: '',
  }
}
