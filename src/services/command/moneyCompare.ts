/**
 * D-865 견주어 묻기 · 가장 많이 쓴 곳 — 내 장부가 있어야 답할 수 있는 물음(규칙 · AI 아님).
 *
 *  견주기      "지난달보다 매출 늘었어" · "지난달이랑 이번 달 매출 비교해 줘" · "작년보다 얼마나 늘었어" · "지난달보다 식비 많이 썼어?"
 *              → 두 기간의 달 요약(monthSummary — 매출 · 비용 화면과 같은 계산)을 나란히 + 늘었는지 · 줄었는지
 *  많이 쓴 곳  "이번 달 어디에 제일 많이 썼어" · "가장 큰 비용이 뭐야" · "지출 순위 알려 줘"
 *              → 그 달 갈래별 나간 돈(costInMonth byCategory)을 큰 순서로 + 가장 큰 한 건
 *
 * 숫자를 새로 만들지 않는다 — 그 화면이 쓰는 함수의 값을 두 번 읽어 빼기만 한다.
 * 전에는 '지난달보다 매출 얼마나 늘었어' 에 지난달 숫자 한 장만 냈다(견준 답이 아닌데 답처럼 보였다).
 * 까닭 · 방법을 묻는 말('왜 줄었어 · 어떻게 늘려')과 분기 · 반기 · 내년은 받지 않는다(대화로).
 */
import type { CostCategory, CostLine } from '../finance/financeCore'
import { particle } from '../../lib/josa'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import type { SpendAsk } from './askCommand'
import type { CommandResult, CommandRow } from './types'
import { won } from './types'

/** 견줄 기간 하나 — 달(YYYY-MM) · 해(YYYY) · 분기(YYYY-Qn) · 반기(YYYY-Hn · D-870) */
export interface PeriodRef {
  kind: 'month' | 'year' | 'quarter' | 'half'
  key: string
  label: string
}

export interface CompareAsk {
  /** 앞선 기간(기준) */
  a: PeriodRef
  /** 뒤 기간(견줄 것) */
  b: PeriodRef
  focus: 'revenue' | 'cost' | 'net' | 'all'
  /** 쓴 돈 갈래 · 이름을 짚었으면('식비 · 택시비') — 그 줄만 걸러 견준다 */
  spend?: { category?: CostCategory; word?: string; what: string }
}

export interface TopSpendAsk {
  period: PeriodRef
}

/** 그 기간의 합계(달 요약에서 읽은 값) */
export interface PeriodTotals {
  received: number
  spent: number
  net: number
}

/** 긴 말부터(D-870 '작년 같은 달 · 작년 12월 · 지난 분기 · 3분기 · 상반기' — 전에는 '작년 같은 달보다' 가 작년 전체 ↔ 올해로 읽혔다) */
const PERIOD_TOKEN =
  /((?:작년|지난\s*해|전년)\s*(?:같은\s*달|이\s*맘\s*때|이번\s*달|이\s*달|동월|같은\s*기간)|(?:작년|지난\s*해|전년|올해|금년)\s*\d{1,2}\s*월(?!\s*\d)|(?:작년|지난\s*해|전년)\s*(?:같은|동)\s*분기|(?:(?:작년|지난\s*해|전년|올해|금년)\s*)?[1-4]\s*분기|(?:이번|금|지난|저번|직전|전)\s*분기|(?:(?:작년|지난\s*해|전년|올해|금년)\s*)?(?:상반기|하반기)|이번\s*달|이달|금월|당월|지난\s*달|저번\s*달|전달(?![해하받드되])|전월|올해|금년|작년|지난\s*해|전년|(?<!\d)\d{1,2}\s*월(?!\s*\d))/g
/** 달 요약을 더해서 답할 수 없는 기간 — 받지 않는다 */
const PERIOD_NOT = /(재작년|내년|후년|다음\s*분기|분기\s*별|반기\s*별|월\s*별|다음\s*달|내달|이번\s*주|지난\s*주|저번\s*주|다음\s*주|오늘|어제|내일|\d{4}\s*년)/
const COMPARE = /(보다|대비|비교|견줘|견주|차이)/
/** 까닭 · 방법 · 바라는 것 · 적는 말 — 견준 숫자 한 장이 아니다 */
const NOT_ASK = /(왜|어떻게\s*하면|방법|늘리|늘려|줄이|줄여|아끼|올려\s*줘|올리고|목표|적어|넣어|기록|등록|메모|계산기|세금|급여|월급|연봉|표\s*(?:로)?\s*만들|그래프|차트|늘까|줄까|될까|예상|전망|좋을까|해야)/
const REVENUE = /(매출|수입|들어온\s*돈|번\s*돈|벌었|벌어|벌고)/
const COST = /(비용|지출|쓴\s*돈|나간\s*돈|썼|쓰고|나갔|경비)/
const NET = /(남는\s*돈|남은\s*돈|순이익|이익|남았|남겼|남기)/

const pad = (n: number) => String(n).padStart(2, '0')
const prevYm = (ym: string): string => {
  const [y, m] = ym.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`
}

/** 말에 든 기간들(나온 순서 · 겹치는 것은 한 번) */
function periodsIn(t: string, today: string): PeriodRef[] {
  const thisYm = today.slice(0, 7)
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7))
  const q = Math.ceil(m / 3)
  const h = m <= 6 ? 1 : 2
  const lastY = (w: string) => /^(작년|지난해|전년)/.test(w)
  const monthRef = (yy: number, mm: number): PeriodRef => {
    const key = `${yy}-${pad(mm)}`
    return { kind: 'month', key, label: key === thisYm ? `이번 달(${mm}월)` : key === prevYm(thisYm) ? `지난달(${mm}월)` : `${yy === y ? '' : yy === y - 1 ? '작년 ' : `${yy}년 `}${mm}월` }
  }
  const quarterRef = (yy: number, qq: number): PeriodRef => ({ kind: 'quarter', key: `${yy}-Q${qq}`, label: yy === y && qq === q ? `이번 분기(${qq}분기)` : (yy === y && qq === q - 1) || (q === 1 && yy === y - 1 && qq === 4) ? `지난 분기(${qq}분기)` : `${yy === y ? '' : '작년 '}${qq}분기` })
  const halfRef = (yy: number, hh: number): PeriodRef => ({ kind: 'half', key: `${yy}-H${hh}`, label: `${yy === y ? '' : '작년 '}${hh === 1 ? '상반기' : '하반기'}` })
  const out: PeriodRef[] = []
  for (const hit of t.matchAll(PERIOD_TOKEN)) {
    const w = hit[1].replace(/\s+/g, '')
    let p: PeriodRef | null = null
    if (/^(작년|지난해|전년)(같은달|이맘때|이번달|이달|동월|같은기간)$/.test(w)) p = monthRef(y - 1, m)
    else if (/^(작년|지난해|전년|올해|금년)\d{1,2}월$/.test(w)) {
      const mm = Number(w.replace(/\D/g, ''))
      if (mm >= 1 && mm <= 12) p = monthRef(lastY(w) ? y - 1 : y, mm)
    } else if (/^(작년|지난해|전년)(같은|동)분기$/.test(w)) p = quarterRef(y - 1, q)
    else if (/[1-4]분기$/.test(w)) {
      const qq = Number(w.replace(/\D/g, ''))
      // 해를 안 말한 분기는 올해 — 아직 안 온 분기면 지난해 것
      p = quarterRef(lastY(w) ? y - 1 : /^(올해|금년)/.test(w) || qq <= q ? y : y - 1, qq)
    } else if (/^(이번|금)분기$/.test(w)) p = quarterRef(y, q)
    else if (/^(지난|저번|직전|전)분기$/.test(w)) p = q === 1 ? quarterRef(y - 1, 4) : quarterRef(y, q - 1)
    else if (/(상반기|하반기)$/.test(w)) {
      const hh = /상반기$/.test(w) ? 1 : 2
      p = halfRef(lastY(w) ? y - 1 : /^(올해|금년)/.test(w) || hh <= h ? y : y - 1, hh)
    } else if (/^(이번달|이달|금월|당월)$/.test(w)) p = monthRef(y, m)
    else if (/^(지난달|저번달|전달|전월)$/.test(w)) p = monthRef(Number(prevYm(thisYm).slice(0, 4)), Number(prevYm(thisYm).slice(5)))
    else if (/^(올해|금년)$/.test(w)) p = { kind: 'year', key: String(y), label: `올해(${y}년)` }
    else if (/^(작년|지난해|전년)$/.test(w)) p = { kind: 'year', key: String(y - 1), label: `작년(${y - 1}년)` }
    else {
      const mm = Number(w.replace('월', ''))
      // 해를 안 말한 달은 올해 — 아직 안 온 달이면 지난해 것
      if (mm >= 1 && mm <= 12) p = monthRef(mm > m ? y - 1 : y, mm)
    }
    if (p && !out.some((x) => x.key === p!.key)) out.push(p)
  }
  return out
}

/** 한 기간만 말했으면 견줄 짝 — 지난달 ↔ 이번 달 · 작년 ↔ 올해 · 지난 분기 ↔ 이번 분기 · 지난 반기 ↔ 이번 반기(지난 것을 말했으면 지금 것과 · 지금 것을 말했으면 바로 앞 것과) */
function partnerOf(p: PeriodRef, today: string): PeriodRef {
  const thisYm = today.slice(0, 7)
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7))
  const said = (text: string) => periodsIn(text, today)[0]
  if (p.kind === 'year') return p.key === String(y) ? { kind: 'year', key: String(y - 1), label: `작년(${y - 1}년)` } : { kind: 'year', key: String(y), label: `올해(${y}년)` }
  if (p.kind === 'quarter') return p.key === `${y}-Q${Math.ceil(m / 3)}` ? said('지난 분기') : said('이번 분기')
  if (p.kind === 'half') {
    const h = m <= 6 ? 1 : 2
    return p.key === `${y}-H${h}` ? said(h === 2 ? '상반기' : '작년 하반기') : said(h === 1 ? '상반기' : '하반기')
  }
  if (p.key === thisYm) return { kind: 'month', key: prevYm(thisYm), label: `지난달(${Number(prevYm(thisYm).slice(5))}월)` }
  return { kind: 'month', key: thisYm, label: `이번 달(${Number(thisYm.slice(5))}월)` }
}

const rangeOfRef = (p: PeriodRef): { from: string; to: string } => {
  const ms = monthsOf(p)
  const last = ms[ms.length - 1]
  const [yy, mm] = last.split('-').map(Number)
  return { from: `${ms[0]}-01`, to: `${last}-${pad(new Date(Date.UTC(yy, mm, 0)).getUTCDate())}` }
}

/**
 * D-1081 지난 기간을 이름으로 — '12월 · 작년 12월 · 지난 분기 · 작년'(돈 말고 계약 · 만남 · 한 일 · 성과를 그 기간으로 거를 때).
 * 해를 안 말한 달은 이미 온 것 가운데 가장 가까운 달(1월에 말한 '12월' 은 지난해 12월). 기간이 둘이면 null.
 */
export function namedSpan(text: string, today: string): { from: string; to: string; label: string } | null {
  const ps = periodsIn(text, today)
  if (ps.length !== 1) return null
  const r = rangeOfRef(ps[0])
  const y = Number(today.slice(0, 4))
  const yy = Number(r.from.slice(0, 4))
  const label = ps[0].kind === 'month' ? `${yy === y ? '' : yy === y - 1 ? '작년 ' : `${yy}년 `}${Number(r.from.slice(5, 7))}월` : ps[0].label.replace(/\(.*\)$/, '')
  return r.from <= today ? { from: r.from, to: r.to > today ? today : r.to, label } : null
}

/** D-871 말에 든 분기 · 반기 · 작년 달 하나 → 날짜 범위(쓴 돈을 갈래 · 이름으로 물은 말이 그 기간의 줄만 거르게 — 전에는 '3분기 식비' 가 이번 달로 답했다) */
export function spanOfPeriod(text: string, today: string): { from: string; to: string; label: string } | null {
  const ps = periodsIn(text, today)
  if (ps.length !== 1) return null
  const p = ps[0]
  if (p.kind === 'year' || (p.kind === 'month' && (!/(작년|지난\s*해|전년)/.test(text) || p.key.slice(0, 4) === today.slice(0, 4)))) return null
  return { ...rangeOfRef(p), label: p.label }
}

/**
 * D-871 한 기간의 돈 — '이번 분기 매출 얼마야 · 상반기 얼마 벌었어 · 3분기 지출 알려 줘 · 작년 12월 매출 얼마야 · 작년 같은 달 매출'.
 * 분기 · 반기는 달 요약을 석 달 · 여섯 달 더한 한 장 · 작년 달은 그 달 한 장(전에는 답이 없거나 '작년 12월' 을 작년 전체로 답했다).
 * 한 해 · 이번 달 · 지난달 · 올해의 달은 예전대로 moneyAsk 가 받는다.
 */
export function periodMoneyAsk(text: string, today: string, spendOf: (said: string, today: string) => SpendAsk | null): { period: PeriodRef; focus: 'revenue' | 'cost' | 'all' } | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 40 || COMPARE.test(t.replace(/접대비/g, '')) || NOT_ASK.test(t) || PERIOD_NOT.test(t)) return null
  if (!/(얼마|알려|보여|어때|정리|몇|현황|요약)/.test(t) || /(평균|순위|랭킹|몇\s*등|고객|업체|거래처|받을\s*돈|못\s*받은|미수금?|밀린\s*돈|제일|가장)/.test(t)) return null
  if (!(REVENUE.test(t) || COST.test(t) || NET.test(t) || /(?:^|\s)돈(?:\s|은|이|$)/.test(t))) return null
  const ps = periodsIn(t, today)
  if (ps.length !== 1) return null
  const p = ps[0]
  if (p.kind === 'year') return null
  // 달은 '작년 …' 이라고 말한 것만(이번 달 · 지난달 · '11월' 은 moneyAsk)
  if (p.kind === 'month' && (!/(작년|지난\s*해|전년)/.test(t) || p.key.slice(0, 4) === today.slice(0, 4))) return null
  // 갈래 · 이름을 짚은 쓴 돈('3분기 식비 얼마 썼어')은 받지 않는다 — 기간이 다른 답이 되지 않게(대화로)
  if (spendOf(t, today)) return null
  const focus = COST.test(t) && !REVENUE.test(t) && !NET.test(t) ? 'cost' : REVENUE.test(t) && !COST.test(t) && !NET.test(t) ? 'revenue' : 'all'
  return { period: p, focus }
}

/**
 * 견주어 묻는 말인가 — 아니면 null.
 * spendOf = 쓴 돈 갈래 · 이름 읽기(askCommand spendAsk — 같은 읽기를 쓴다 · 새 규칙을 만들지 않는다)
 */
export function compareAsk(text: string, today: string, spendOf: (said: string, today: string) => SpendAsk | null): CompareAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 40 || !COMPARE.test(t) || NOT_ASK.test(t) || PERIOD_NOT.test(t)) return null
  // '접대비' 의 '대비' 는 견주는 말이 아니다
  if (!/(보다|비교|견줘|견주|차이)/.test(t) && !/(?<!접)대비/.test(t)) return null
  // '지난달보다 글 많이 썼어? · AI 많이 썼어?' 의 '썼어' 는 돈 이야기가 아니다
  if (/(AI|에이아이|글|대본|콘텐츠|영상|토큰|시간|용량|기능)/i.test(t) && !/(비용|지출|돈|매출|수입|[가-힣]비(?:\s|는|를|가|도|$)|값|요금)/.test(t)) return null
  const found = periodsIn(t, today)
  if (found.length === 0 || found.length > 2) return null
  const pair = found.length === 2 ? found : [found[0], partnerOf(found[0], today)]
  if (pair[0].kind !== pair[1].kind || pair[0].key === pair[1].key) return null
  const [a, b0] = [...pair].sort((x, y) => x.key.localeCompare(y.key))
  // D-870 해가 다른 두 기간이면 올해 것에 '올해' 를 붙인다('작년 3월 ↔ 올해 3월 · 작년 하반기 ↔ 올해 하반기')
  const b = a.key.slice(0, 4) !== b0.key.slice(0, 4) && b0.kind !== 'year' && !/^(이번|지난|올해|작년)/.test(b0.label) ? { ...b0, label: `올해 ${b0.label}` } : b0
  // 쓴 돈 갈래 · 이름('식비 · 택시비')을 짚었나 — 기간 · 견주는 말을 뗀 나머지를 같은 읽기로
  const rest = t.replace(PERIOD_TOKEN, ' ').replace(/(보다|(?<!접)대비|비교해\s*(?:줘|주세요|봐)?|비교하면|비교|견줘\s*(?:줘|봐)?|차이)/g, ' ').replace(/(이랑|랑|하고|와|과)(?=\s)/g, ' ').replace(/(늘었[가-힣]*|줄었[가-힣]*|많이|적게|더|덜|얼마나|어때|어떻[가-힣]*)/g, ' ').replace(/\s+/g, ' ').trim()
  //   ('접대비 많이 썼어?' 의 '썼어' 를 떼고 '이번 달 접대비 얼마 썼어' 로 읽힌다 — 이름 바로 뒤에 '얼마' 가 와야 이름으로 읽는다)
  const named = rest.replace(/[?.!~]+$/, '').replace(/\s*(?:을|를|은|는|이|가|도)?\s*(?:썼[가-힣]*|쓴\s*(?:거|것|게)[가-힣]*|쓰고[가-힣 ]*|나갔[가-힣]*|나간\s*(?:거|것|게)[가-힣]*)\s*$/, '').trim()
  const sp = named ? spendOf(`이번 달 ${named} 얼마 썼어`, today) : null
  if (sp && (sp.category || sp.word)) return { a, b, focus: 'cost', spend: { ...(sp.category ? { category: sp.category } : {}), ...(sp.word ? { word: sp.word } : {}), what: sp.what } }
  const focus: CompareAsk['focus'] | null = NET.test(t) ? 'net' : REVENUE.test(t) && !COST.test(t) ? 'revenue' : COST.test(t) && !REVENUE.test(t) ? 'cost' : REVENUE.test(t) && COST.test(t) ? 'all' : /돈/.test(t) ? 'all' : null
  // 돈 이야기가 아니면('지난달보다 일이 늘었어 · 작년보다 직원 늘었어') 받지 않는다
  if (!focus) return null
  return { a, b, focus }
}

const TOP_WORD = /(?:제일|가장|젤)\s*(?:많이\s*(?:쓴|썼|쓰|나간|나갔|나가)|큰\s*(?:비용|지출))|(?:비용|지출)\s*(?:은|이|가|중에|중|에서)?\s*(?:뭐가|어디가|무엇이|뭐\s*가)?\s*(?:제일|가장|젤)\s*(?:커|큰|크|많)|(?:지출|비용|쓴\s*돈|나간\s*돈)\s*순위|(?:어디에|어디다|어디\s*에다|뭐에|무엇에|어디에다)\s*(?:돈\s*(?:을|이)?\s*)?(?:(?:제일|가장|젤)\s*)?(?:많이\s*)?(?:썼|쓴|쓰고|나갔|나간|나가)|돈\s*(?:을|이)?\s*어디에\s*(?:(?:제일|가장|젤)\s*)?(?:많이\s*)?(?:썼|쓴|나갔)/
/** 묻는 낱말 — 무엇 · 어디 · 순위를 물어야 한다 */
const TOP_ASKS = /(뭐|뭘|무엇|어디|어느|순위|알려|보여|정리해|몇\s*(?:개|위))/
/** 돈 이야기가 아닌 '많이 쓴 것' */
const TOP_NOT = /(AI|에이아이|글|말|기능|화면|메뉴|단어|시간|토큰|용량|고객|업체|거래처|사람|직원|모듈|도구)/i

/** 가장 많이 쓴 곳을 묻는 말인가 — 아니면 null */
export function topSpendAsk(text: string, today: string): TopSpendAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 40 || !TOP_WORD.test(t) || TOP_NOT.test(t) || NOT_ASK.test(t) || COMPARE.test(t) || PERIOD_NOT.test(t)) return null
  // 묻는 말만 — '가장 큰 비용은 정기 결제입니다' 처럼 말한 글 · 제목은 받지 않는다
  if (!TOP_ASKS.test(t) || /(?:입니다|이에요|예요|였어요|이다|이네요?)\s*[.!~]*$/.test(t)) return null
  const found = periodsIn(t, today)
  if (found.length > 1) return null
  const m = Number(today.slice(5, 7))
  return { period: found[0] ?? { kind: 'month', key: today.slice(0, 7), label: `이번 달(${m}월)` } }
}

/** 그 기간에 드는 달들(YYYY-MM) — 해는 1월 ~ upTo월 */
export function monthsOf(p: PeriodRef, upTo = 12): string[] {
  if (p.kind === 'month') return [p.key]
  if (p.kind === 'quarter' || p.kind === 'half') {
    // D-870 분기 = 석 달 · 반기 = 여섯 달(달 요약을 더하기만)
    const [yy, tag] = p.key.split('-')
    const n = Number(tag.slice(1))
    const [from, len] = p.kind === 'quarter' ? [(n - 1) * 3 + 1, 3] : [(n - 1) * 6 + 1, 6]
    return Array.from({ length: len }, (_, i) => `${yy}-${pad(from + i)}`)
  }
  return Array.from({ length: Math.max(1, Math.min(12, upTo)) }, (_, i) => `${p.key}-${pad(i + 1)}`)
}

/** 늘었는지 · 줄었는지 한 마디 */
function diffText(a: number, b: number): string {
  const d = b - a
  if (a === 0 && b === 0) return '둘 다 0원이에요'
  if (d === 0) return '같아요'
  // 퍼센트는 두 값이 모두 0 이상이고 기준이 0 보다 클 때만(남는 돈이 마이너스로 넘어가면 뜻이 흐려진다)
  const pct = a > 0 && b >= 0 ? ` (${d > 0 ? '+' : '−'}${Math.abs((d / a) * 100).toFixed(1)}%)` : ''
  return `${won(Math.abs(d))} ${d > 0 ? '늘었어요' : '줄었어요'}${pct}`
}

const METRIC: Record<'revenue' | 'cost' | 'net', { label: string; of: (t: PeriodTotals) => number }> = {
  revenue: { label: '들어온 돈', of: (t) => t.received },
  cost: { label: '나간 돈', of: (t) => t.spent },
  net: { label: '남는 돈', of: (t) => t.net },
}

/** 아직 안 끝난 기간이면 한 줄 */
function partialNote(ask: { a: PeriodRef; b: PeriodRef }, today: string, upTo: number): string[] {
  const out: string[] = []
  const day = Number(today.slice(8, 10))
  if (ask.b.kind === 'month' && ask.b.key === today.slice(0, 7)) out.push(`이번 달은 아직 ${day}일까지예요 — 달이 끝나면 달라져요`)
  if ((ask.b.kind === 'quarter' || ask.b.kind === 'half') && monthsOf(ask.b).includes(today.slice(0, 7))) out.push(`${ask.b.kind === 'quarter' ? '이번 분기' : '이번 반기'}는 아직 ${Number(today.slice(5, 7))}월 ${day}일까지예요 — 끝나면 달라져요`)
  if (ask.b.kind === 'year' && ask.b.key === today.slice(0, 4)) out.push(upTo < 12 ? `올해가 아직 ${upTo}월이라 두 해 모두 1 ~ ${upTo}월로 견줬어요` : `올해 12월은 아직 ${day}일까지예요`)
  return out
}

/** 견준 한 장 — a · b = 그 기간의 합계(매출 · 비용 화면의 달 요약에서 읽은 값) */
export function compareResult(ask: CompareAsk, a: PeriodTotals, b: PeriodTotals, today: string, upTo = 12): CommandResult {
  const main = ask.focus === 'all' ? 'net' : ask.focus
  const order: ('revenue' | 'cost' | 'net')[] = main === 'revenue' ? ['revenue', 'cost', 'net'] : main === 'cost' ? ['cost', 'revenue', 'net'] : ['net', 'revenue', 'cost']
  const rows: CommandRow[] = order.map((k) => ({ label: METRIC[k].label, value: `${won(METRIC[k].of(a))} → ${won(METRIC[k].of(b))} · ${diffText(METRIC[k].of(a), METRIC[k].of(b))}`, ...(k === main ? { strong: true } : {}) }))
  const va = METRIC[main].of(a)
  const vb = METRIC[main].of(b)
  // 두 기간 모두 적힌 돈이 없으면 '같아요' 가 아니라 견줄 숫자가 없다고 말한다
  const empty = [a, b].every((t) => t.received === 0 && t.spent === 0)
  return {
    kind: 'money',
    ok: true,
    title: empty ? `${ask.a.label} · ${ask.b.label} 모두 들어온 돈 · 나간 돈이 적힌 것이 없어요 — 아직 견줄 숫자가 없어요` : `${METRIC[main].label} — ${ask.a.label} ${won(va)} → ${ask.b.label} ${won(vb)} · ${diffText(va, vb)}`,
    heard: [`${ask.a.label} ↔ ${ask.b.label} ${METRIC[main].label} 견주기`],
    rows: empty ? [] : rows,
    notes: empty ? ["받은 돈은 계약 수금 · '강의료 50만 원 받았어' 로, 쓴 돈은 '택시비 2만 원 썼어' 처럼 말하면 적혀요"] : [...partialNote(ask, today, upTo), '매출 · 비용 화면과 같은 계산이에요(들어온 돈 = 실제로 받은 돈)'],
    links: [{ label: '매출 · 비용 열기', path: '/money' }],
    aiText: [`${ask.a.label} → ${ask.b.label} 돈 견주기(규칙 계산 · 숫자 그대로)`, ...rows.map((x) => `- ${x.label}: ${x.value}`)].join('\n'),
  }
}

/** 쓴 돈 갈래 · 이름을 견준 한 장 — linesA · linesB = 그 기간의 줄(costInMonth lines) */
export function compareSpendResult(ask: CompareAsk, linesA: readonly CostLine[], linesB: readonly CostLine[], today: string, upTo = 12): CommandResult {
  const sp = ask.spend ?? { what: '쓴 돈' }
  const pick = (lines: readonly CostLine[]) => lines.filter((l) => (!sp.category || l.category === sp.category) && (!sp.word || l.name.includes(sp.word)))
  const ha = pick(linesA)
  const hb = pick(linesB)
  const sa = ha.reduce((s, l) => s + l.krw, 0)
  const sb = hb.reduce((s, l) => s + l.krw, 0)
  const what = sp.what || '쓴 돈'
  return {
    kind: 'money',
    ok: true,
    title: ha.length + hb.length ? `${what} — ${ask.a.label} ${won(sa)} → ${ask.b.label} ${won(sb)} · ${diffText(sa, sb)}` : `${ask.a.label} · ${ask.b.label} 모두 ${what}${particle(what, '으로/로')} 적힌 것이 없어요`,
    heard: [`${ask.a.label} ↔ ${ask.b.label} ${what} 견주기`],
    rows: [
      { label: ask.a.label, value: `${won(sa)} · ${ha.length}건` },
      { label: ask.b.label, value: `${won(sb)} · ${hb.length}건`, strong: true },
    ],
    notes: [...partialNote(ask, today, upTo), sp.word ? `이름에 '${sp.word}' 든 줄만 셌어요` : '매출 · 비용 화면의 줄 그대로예요(직접 적은 쓴 돈 · 정기 결제)'],
    links: [{ label: '매출 · 비용 열기', path: '/money' }],
    // 줄 이름에는 사람 이름이 들 수 있다 — AI 에는 합계만
    aiText: `${what} 견주기(규칙 계산 · 숫자 그대로): ${ask.a.label} ${won(sa)}(${ha.length}건) → ${ask.b.label} ${won(sb)}(${hb.length}건) · ${diffText(sa, sb)}`,
  }
}

/** 가장 많이 쓴 곳 한 장 — lines = 그 기간의 줄(costInMonth lines) · labelOf = 갈래 이름(매출 · 비용 화면과 같은 표) */
export function topSpendResult(ask: TopSpendAsk, lines: readonly CostLine[], labelOf: (c: CostCategory) => string): CommandResult {
  const total = lines.reduce((s, l) => s + l.krw, 0)
  const by = new Map<CostCategory, number>()
  for (const l of lines) by.set(l.category, (by.get(l.category) ?? 0) + l.krw)
  const cats = [...by.entries()].filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1])
  const share = (v: number) => (total > 0 ? `${Math.round((v / total) * 100)}%` : '0%')
  const rows: CommandRow[] = cats.slice(0, 5).map(([c, v], i) => ({ label: `${i + 1}. ${labelOf(c)}`, value: `${won(v)} · ${share(v)}`, ...(i === 0 ? { strong: true } : {}) }))
  const big = [...lines].filter((l) => l.krw > 0).sort((x, y) => y.krw - x.krw || y.date.localeCompare(x.date)).slice(0, 3)
  for (const l of big) rows.push({ label: `큰 한 건 · ${Number(l.date.slice(5, 7))}/${Number(l.date.slice(8))}`, value: `${l.name} ${won(l.krw)}` })
  const label = ask.period.label
  return {
    kind: 'money',
    ok: true,
    title: cats.length ? `${label} 가장 많이 쓴 곳 — ${labelOf(cats[0][0])} ${won(cats[0][1])}(나간 돈 ${won(total)}의 ${share(cats[0][1])})` : `${label}에 나간 돈으로 적힌 것이 없어요`,
    heard: [`${label} 많이 쓴 곳`],
    rows,
    notes: [
      ...(cats.length > 5 ? [`갈래 ${cats.length - 5}개 더 있어요 — 매출 · 비용 화면에서 모두 보세요`] : []),
      cats.length ? '매출 · 비용 화면의 갈래 그대로예요(정기 결제 · 직접 적은 쓴 돈 · 영업자 수수료)' : "쓴 돈은 '택시비 2만 원 썼어' 처럼 말하면 적혀요",
    ],
    links: [{ label: '매출 · 비용 열기', path: '/money' }],
    // 줄 이름에는 사람 이름이 들 수 있다 — AI 에는 갈래 합계만
    aiText: [`${label} 갈래별 나간 돈(규칙 계산 · 숫자 그대로) — 모두 ${won(total)}`, ...cats.slice(0, 5).map(([c, v]) => `- ${labelOf(c)}: ${won(v)} (${share(v)})`)].join('\n'),
  }
}

/* ------------------------------------------------------------------ */
/* D-868 가장 많이 번 · 쓴 달 — 그 해의 달 요약을 줄 세우기만              */
/* ------------------------------------------------------------------ */

export interface BestMonthAsk {
  year: number
  /** '올해' · '작년' */
  label: string
  focus: 'revenue' | 'cost' | 'net'
  /** '제일 적게 번 달 · 매출 제일 낮은 달' */
  worst?: boolean
}

const BEST = /(제일|가장|젤|최고로)\s*(?:많이|많은|많았던|큰|컸던|잘|높은|높았던|적게|적은|적었던|낮은|낮았던|못)|(?:최고|최대|최저)\s*(?:매출|수입|지출|비용)/
/** 달을 묻는 꼴 — '…달 언제야 · …달이 몇 월이야 · 어느 달에 … · 몇 월에 …' */
const BEST_MONTH = /(?:달|월)(?:이|은|는|을)?\s*(?:언제|몇\s*월|어느|어떤|뭐|알려|인지)|어느\s*달|몇\s*월(?:에|이|달)|(?:달|월)\s*(?:순위|랭킹)/
const BEST_NOT = /(왜|어떻게|방법|고객|업체|거래처|회사|이번\s*달|지난\s*달|저번\s*달|다음\s*달|재작년|내년|분기|반기|예상|목표|계획|세금|급여|월급)/

export function bestMonthAsk(text: string, today: string): BestMonthAsk | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 6 || t.length > 30 || !BEST.test(t) || !BEST_MONTH.test(t) || BEST_NOT.test(t)) return null
  const focus: BestMonthAsk['focus'] | null = /(쓴|썼|지출|비용|나간|나갔)/.test(t) ? 'cost' : /(남은|남긴|남았|남는|이익|흑자)/.test(t) ? 'net' : /(매출|수입|번\s|번$|벌|들어온|수금|입금|장사|잘\s*된)/.test(t) ? 'revenue' : null
  if (!focus) return null
  const y = Number(today.slice(0, 4))
  const last = /(작년|지난\s*해|전년)/.test(t)
  const worst = /(적게|적은|적었|낮은|낮았|못\s*번|최저)/.test(t)
  return { year: last ? y - 1 : y, label: last ? '작년' : '올해', focus, ...(worst ? { worst: true } : {}) }
}

/** 달마다의 합계(1월부터 — 올해는 이번 달까지)를 받아 줄 세운 한 장 */
export function bestMonthResult(ask: BestMonthAsk, months: readonly PeriodTotals[], today: string): CommandResult {
  const metric = METRIC[ask.focus]
  const what = `${ask.label} ${metric.label}이 가장 ${ask.worst ? '적은' : '많은'} 달`
  const link = { label: '매출 · 비용 열기', path: '/money' }
  const list = months.map((t, i) => ({ month: i + 1, value: metric.of(t), any: t.received !== 0 || t.spent !== 0 }))
  if (!list.some((x) => x.any)) return { kind: 'money', ok: true, title: `${ask.label}${ask.label === '올해' ? '는' : '은'} 아직 적힌 돈이 없어요 — 줄 세울 달이 없어요`, heard: [what], rows: [], links: [link], aiText: '' }
  const sorted = [...list].sort((a, b) => (ask.worst ? a.value - b.value : b.value - a.value) || a.month - b.month)
  const top = sorted[0]
  const thisYear = ask.year === Number(today.slice(0, 4))
  const rows: CommandRow[] = sorted.slice(0, 5).map((x, i) => ({ label: `${i + 1}. ${x.month}월`, value: won(x.value), ...(i === 0 ? { strong: true } : {}) }))
  const notes = [
    ...(thisYear ? [`올해는 1 ~ ${months.length}월 가운데서 골랐어요 · ${months.length}월은 아직 ${Number(today.slice(8, 10))}일까지예요`] : []),
    `매출 · 비용 화면의 달 숫자 그대로예요(${ask.focus === 'cost' ? '나간 돈' : ask.focus === 'net' ? '들어온 돈 − 나간 돈' : '받았다고 적은 돈 기준'})`,
  ]
  return {
    kind: 'money',
    ok: true,
    title: `${what} — ${top.month}월 ${won(top.value)}`,
    heard: [what],
    rows,
    notes,
    links: [link],
    aiText: [`[${what} — 매출 · 비용 화면의 달 숫자 그대로]`, ...sorted.map((x) => `${ask.year}년 ${x.month}월 ${metric.label}: ${won(x.value)}`)].join('\n'),
  }
}
