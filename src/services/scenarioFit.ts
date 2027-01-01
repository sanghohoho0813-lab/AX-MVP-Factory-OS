/**
 * 상황 예시 — 이 업체에 맞는 상황인가 (D-201 · 대표 지적 "기준을 모르겠다 · 그냥 갖다 붙인 것 같다").
 *
 * D-199 는 23가지 상황을 모든 업체에 다 계산했다 — '바로 설계됨' 은 '계산에 필요한 숫자가 있다' 는 뜻이었지
 * '이 업체에 맞는 상황' 이라는 뜻이 아니었다. 그래서 매출이 작은 업체에 '세후 월 800만원 급여' 가,
 * 직원 나이를 모르는 업체에 '만 60세 이상 채용' 이 설계되어 나왔다.
 *
 * 이제 상황마다 먼저 '맞는가' 를 따진다. 넷 중 하나:
 *   fit   업체 기록에 근거가 있다 — 근거 한 줄(왜)을 붙여 설계한다
 *   ask   계획 · 사정은 기록에 없다(채용 계획 · 계약직 · 설비 투자 …) — 대표에게 예/아니요 하나만 묻는다
 *   data  판단할 숫자가 없다(영업이익 · 이익잉여금 · 설립일 …) — 받을 자료를 말한다
 *   no    기록이 반대를 말한다(개인사업자 · 창업 5년 지남 · 이익이 모자람 …) — 까닭과 함께 접어 둔다
 * 대표의 답은 업체 기록 `decided` 에 `scn.질문` 으로 남는다(DB 변경 없음 · 확인함과 같은 칸).
 *
 * 규칙 계산이다(AI · LLM 호출 없음). 기준은 아래 함수에 한 줄씩 — 바꾸면 시험(scenarios.test.ts)도 같이 바꾼다.
 */
import type { ClientOpsRecord, ShareholderRow } from '../types/clientOps'
import { clientFacts, type ClientFacts } from '../tools/shared/clientPrefill'
import { customFactValue, formatWon, parseWonInput, researchLabOf } from './customerFacts'
import { continuingOf } from './workRules'
import { savedStartupFor, startupRegion } from './clientInsights'
import { notNewStart } from '../tools/startupTax/lib/judgement'
import { VENTURE_UNTIL, startupRates, startupZone, ventureDeadline } from '../tools/startupTax/lib/rules'
import { industryClassOf, industryRow } from '../tools/startupTax/lib/industries'
import { ZONE27_FROM, ventureRateOf } from '../tools/startupTax/lib/zones'
import { entityKindOf } from './clientOrder'
import { latestEmploymentRoster } from './toolResultGroups'
import { policyHiring } from './policyEvidence'
import { isExcludedIndustryText } from '../tools/labcare/lib/assessmentOptions'
import type { ScenarioPreset } from './scenarioPresets'
import { parseGoalText, profileSuggestions, salaryPlan, SUCCESSION_NEW_FROM, successionLimit, successionMinYears, viewProfile, type ProfileView, type TaxProfile } from './taxPlan'
import { CONVERT_MIN, convertCompare } from './corpConvert'

export type FitKind = 'fit' | 'ask' | 'data' | 'no'

export const FIT_LABEL: Record<FitKind, string> = {
  fit: '이 업체에 맞음',
  ask: '물어보면 알 수 있음',
  data: '자료를 받으면 판단',
  no: '이 업체엔 안 맞음',
}

export { SCENARIO_QUESTIONS, scenarioAnswer, withScenarioAnswer } from './scenarioAnswers'
export type { QuestionKey } from './scenarioAnswers'
import { SCENARIO_QUESTIONS, scenarioAnswer, type QuestionKey } from './scenarioAnswers'

export interface ScenarioFit {
  kind: FitKind
  /** 화면 한 줄 — 맞는 근거 · 안 맞는 까닭 · 무엇을 알면 판단하는지 */
  why: string
  /** ask — 대표에게 물을 것 */
  question?: QuestionKey
  /** data — 받으면 판단할 것(요청 문구의 항목 이름) */
  dataNeeds?: string[]
  /** fit · no 가 대표의 답에서 나왔으면 그 질문(답 바꾸기) */
  answered?: QuestionKey
}


/** D-430 재무제표 연구개발비(회사 정보 '연구개발비') — 연구소 상황 예시의 '맞음' 근거 */
function rndWhy(record: ClientOpsRecord): string {
  const v = customFactValue(record, '연구개발비')
  return v ? `재무제표에 연구개발비 ${v.replace(/\s*\([^)]*\)\s*$/, '')} — 이미 연구 · 개발을 하고 있어요(연구소가 있으면 세액공제 대상)` : ''
}


/* ------------------------------------------------------------------ */
/* 판단에 쓰는 업체 사정                                                 */
/* ------------------------------------------------------------------ */

export interface FitContext {
  /** 판정하는 날(YYYY-MM-DD) — 해마다 바뀌는 기준을 고를 때 */
  today: string
  record: ClientOpsRecord
  facts: ClientFacts
  /** 법인 · 개인(근거가 확실) · 모름(이름에 '주식회사' 가 없을 뿐) */
  entity: 'corporation' | 'individual' | 'unknown'
  /** 왜 그렇게 봤는지 — 화면 문구에 쓴다 */
  entityBasis: string
  p: ProfileView
  /** 절세 현황에 적힌 칸(0 도 '적힘') */
  given: (k: keyof TaxProfile) => boolean
  reg: readonly ShareholderRow[]
  /** 자녀 수 — 주주명부 · 절세 현황에서(모르면 null) */
  children: number | null
  netIncome: number | null
  opProfit: number | null
  revenue: number | null
  retained: number | null
  loan: number | null
  roster: { youth: number; senior: number; active: number } | null
  /** D-312 명부로 센 고용 증가 · 청년 — 청년 채용 질문 옆에 '명부: …' 로 보인다(없으면 '') */
  hireHint: string
  hasLab: boolean
  industryText: string
}

export function fitContext(record: ClientOpsRecord, today: string): FitContext {
  const facts = clientFacts(record, new Date(`${today}T00:00:00`))
  const industryText = facts.industryText || [record.businessCategory, record.businessItem].map((v) => (v ?? '').trim()).filter(Boolean).join(' · ')
  const base: TaxProfile = Object.fromEntries(Object.entries(record.taxProfile ?? {}).filter(([, v]) => typeof v === 'string' && v.trim() !== ''))
  const profile: TaxProfile = { ...base }
  for (const s of profileSuggestions(record, base, today)) profile[s.key] = s.value
  const p = viewProfile(profile)
  const given = (k: keyof TaxProfile) => typeof base[k] === 'string' && base[k]!.trim() !== ''
  const reg = record.shareholderRegister ?? []
  // 법인 · 개인 — 법인번호 · 사업자번호 가운데 두 자리 · 이름 · 주주명부. 근거가 이름이 없다는 것뿐이면 '모름'
  const digits = (record.businessNumber ?? '').replace(/\D/g, '')
  const mid = digits.length === 10 ? Number(digits.slice(3, 5)) : null
  const kind = entityKindOf(record)
  let entity: FitContext['entity'] = 'unknown'
  let entityBasis = '법인인지 개인사업자인지 몰라요'
  if (kind === 'corporation') {
    entity = 'corporation'
    entityBasis = record.corporateNumber.trim() ? '법인번호 있음' : mid !== null && [81, 82, 84, 85, 86, 87, 88].includes(mid) ? '사업자번호가 법인' : '회사 이름이 법인'
  } else if (reg.length > 0) {
    entity = 'corporation'
    entityBasis = '주주명부 있음'
  } else if (mid !== null && ((mid >= 1 && mid <= 79) || (mid >= 90 && mid <= 99))) {
    entity = 'individual'
    entityBasis = '사업자번호가 개인사업자'
  }
  const kids = reg.filter((r) => r.relation === 'child' || r.relation === 'minor_child').length
  const children = kids > 0 ? Math.max(kids, p.children) : given('children') ? p.children : null
  const roster = latestEmploymentRoster(record)
  const rd = roster ? (roster.data as { counts?: { youthCount?: number; seniorCount?: number; activeCount?: number } }).counts : null
  return {
    today,
    record,
    facts,
    entity,
    entityBasis,
    p,
    given,
    reg,
    children,
    netIncome: facts.netIncome?.won ?? null,
    opProfit: facts.operatingProfit?.won ?? null,
    revenue: facts.revenue?.won ?? null,
    retained: given('retainedEarnings') ? p.retainedEarnings : null,
    loan: given('loanBalance') ? p.loanBalance : null,
    roster: rd ? { youth: rd.youthCount ?? 0, senior: rd.seniorCount ?? 0, active: rd.activeCount ?? 0 } : null,
    hireHint: hireHintOf(record, today),
    // D-340 회사 정보 글 · 올린 인정서 둘 다('없음' 글은 아님)
    hasLab: researchLabOf(record) !== '',
    industryText,
  }
}

/** D-312 '명부: 고용 증가(2025년 평균 5명 → 2026년 예상 6.5명, 청년 2명)' · 줄었거나 1년 넘은 명부는 '' (묻는 말 옆에 쓸 만한 것만) */
function hireHintOf(record: ClientOpsRecord, today: string): string {
  const h = policyHiring(record, today)
  if (!h || (!h.grew && h.youth === 0)) return ''
  // D-404 원천세 신고서로 본 고용 증가면 그 이름으로
  return `${h.line.includes('원천세') ? '원천세 신고서' : '명부'}: ${h.line.replace(/ — .*$/, '')}`
}

/* ------------------------------------------------------------------ */
/* 기준                                                                  */
/* ------------------------------------------------------------------ */

const krw = (n: number) => formatWon(n)
/** '2027-03-05' → '2027.3.5' */
const dot = (day: string) => `${day.slice(0, 4)}.${Number(day.slice(5, 7))}.${Number(day.slice(8, 10))}`
const EOK = 100_000_000

const fit = (why: string, answered?: QuestionKey): ScenarioFit => ({ kind: 'fit', why, ...(answered ? { answered } : {}) })
const no = (why: string, answered?: QuestionKey): ScenarioFit => ({ kind: 'no', why, ...(answered ? { answered } : {}) })
const data = (why: string, dataNeeds: string[]): ScenarioFit => ({ kind: 'data', why, dataNeeds })
const ask = (question: QuestionKey, why = ''): ScenarioFit => ({ kind: 'ask', why: why || SCENARIO_QUESTIONS[question], question })

/** 답이 있으면 그대로, 없으면 묻는다 */
function byAnswer(c: FitContext, q: QuestionKey, yes: string, noWhy: string, hint = ''): ScenarioFit {
  const a = scenarioAnswer(c.record, q)
  if (a === 'yes') return fit(`대표 답: ${yes}`, q)
  if (a === 'no') return no(`대표 답: ${noWhy}`, q)
  return ask(q, hint ? `${SCENARIO_QUESTIONS[q]} — ${hint}` : '')
}

/** 법인에만 있는 일(배당 · 자사주 · 대표 급여 · 가지급금 · 퇴직금) */
function corpOnly(c: FitContext, what: string): ScenarioFit | null {
  if (c.entity === 'individual') return no(`개인사업자예요(${c.entityBasis}) — ${what}는 법인에만 있는 일이에요`)
  if (c.entity === 'unknown') return data(`법인인지 몰라요 — ${what}는 법인에만 있는 일이에요`, ['사업자등록증(법인 · 개인 구분)'])
  return null
}

/** 대표가 목돈을 가져갈 수 있는 이익이 있나 — 이익잉여금(쌓인 이익) + 앞으로 n년 순이익. label 은 '…억' 으로 끝난다(조사 '을') */
function cashRoom(c: FitContext, target: number, years: number, label: string): ScenarioFit {
  const ni = c.netIncome !== null ? Math.max(0, c.netIncome) : null
  if (c.retained !== null) {
    const room = c.retained + (ni ?? 0) * years
    const basis = `배당 가능한 이익 ${krw(c.retained)}${ni !== null && years > 0 ? ` + 순이익 ${krw(ni)}${years > 1 ? ` × ${years}년` : ''}` : ''}`
    if (room >= target) return fit(`${basis} — ${label}을 가져갈 만큼 이익이 있어요`)
    if (ni === null && years > 0) return data(`${basis} — 순이익까지 알면 ${label}이 되는지 판단해요`, ['최근 재무제표(순이익)'])
    return no(`${basis} — ${label}을 가져가기엔 이익이 모자라요`)
  }
  if (ni !== null && ni * Math.max(1, years) >= target) return fit(`순이익 ${krw(ni)}${years > 1 ? ` × ${years}년` : ''} — ${label}을 가져갈 만큼 이익이 있어요(쌓인 이익은 재무제표로 확인)`)
  return data(`쌓인 이익(이익잉여금)을 알아야 ${label}을 가져갈 수 있는지 판단해요${ni !== null ? ` — 최근 순이익 ${krw(ni)}` : ''}`, ['최근 재무제표(배당 가능한 이익)'])
}

/** 이 급여를 회사가 줄 수 있나 — 영업이익 + 지금 대표 급여(이미 비용) ≥ 새 급여 × 12 × 1.1(4대보험 회사 부담 어림) */
function salaryRoom(c: FitContext, s: ScenarioPreset): ScenarioFit {
  const g = parseGoalText(s.taxText ?? '')
  const plan = salaryPlan(c.p, g.salary ?? { mode: 'min' })
  if (!plan.ok || plan.monthly <= 0) return data('급여를 계산할 값이 모자라요', ['대표 월 급여'])
  const yearly = Math.round(plan.monthly * 12 * 1.1)
  const profit = c.opProfit ?? c.netIncome
  const profitName = c.opProfit !== null ? '영업이익' : '순이익'
  const now = c.p.monthlySalary * 12
  if (profit === null) return data(`이 급여(월 ${krw(plan.monthly)} · 회사 부담 포함 연 약 ${krw(yearly)})를 줄 수 있는지 이익을 알아야 해요`, ['최근 재무제표(영업이익)'])
  const room = profit + now
  const basis = `${profitName} ${krw(profit)}${now > 0 ? ` + 지금 대표 급여 연 ${krw(now)}` : ''}`
  if (room >= yearly) return fit(`${basis} — 이 급여(월 ${krw(plan.monthly)} · 회사 부담 포함 연 약 ${krw(yearly)})를 줄 수 있어요`)
  return no(`${basis} — 이 급여(월 ${krw(plan.monthly)} · 연 약 ${krw(yearly)})를 주기엔 이익이 모자라요`)
}

/** D-243 대표 말고 주식을 가진 친족 주주(배우자 · 자녀 · 부모 · 친족) — 05 · 06 계산기 상황은 이들이 있어야 뜻이 있다 */
function familyHolders(c: FitContext): ShareholderRow[] {
  return c.reg.filter((r) => r.shares > 0 && (r.relation === 'spouse' || r.relation === 'child' || r.relation === 'minor_child' || r.relation === 'parent' || r.relation === 'relative'))
}

const holderText = (rows: ShareholderRow[]) => rows.slice(0, 3).map((r) => r.name.trim() || '이름 없음').join(' · ') + (rows.length > 3 ? ` 외 ${rows.length - 3}명` : '')

/** 05 특정법인 — 법인 · 주주명부 · 친족 주주가 있어야, 그다음 대표에게 묻는다 */
function specialCorpFit(c: FitContext, what: string, q: QuestionKey, yes: string, noWhy: string): ScenarioFit {
  const corp = corpOnly(c, what)
  if (corp) return corp
  if (!c.reg.some((r) => r.shares > 0)) return data('주주명부를 알면 판단해요 — 가족이 주주인 회사에서만 생기는 일이에요', ['주주명부'])
  const fam = familyHolders(c)
  if (fam.length === 0) return no('주주명부에 대표 말고 친족 주주가 없어요 — 주주 가족에게 갈 이익이 없어요')
  return byAnswer(c, q, yes, noWhy, `친족 주주 ${holderText(fam)}`)
}

/** 연구소를 둘 만한 업종인가(제조 · IT · 연구 · 설계 …) — 서비스 · 도소매도 전담부서는 되지만 묻는다 */
const RND_INDUSTRY = /제조|소프트웨어|정보통신|정보서비스|IT|아이티|연구|개발|엔지니어링|바이오|전자|기계|화학|의료기기|반도체|설계|플랫폼|인공지능|AI|데이터|부품|소재|장비|시스템/i

/** 창업을 어떻게 시작했나 — 창업감면 판정기에서 고른 답 → 상황 질문에 대표가 답한 것. said 가 비면 새로 창업했거나 모른다 */
export function startedAs(record: ClientOpsRecord, facts: Pick<ClientFacts, 'startupSaid'>): { said: string; not: boolean; kind: string } {
  const saved = savedStartupFor(record).form
  // '잘 모르겠음' 은 답이 아니다
  const form = saved?.startupForm && saved.startupForm !== 'unknown' ? saved : null
  const kind = form?.startupForm || facts.startupSaid || ''
  const not = form?.startupForm ? notNewStart(form) : kind === 'acquisition' || kind === 'reopen_same'
  const said = kind === 'acquisition' ? '남의 사업을 넘겨받아 시작함' : kind === 'succession' ? '가족이 하던 사업을 물려받음' : kind === 'reopen_same' ? '같은 업종을 접고 다시 시작함' : kind === 'conversion' ? '개인사업자에서 법인으로 바꿈' : ''
  return { said, not, kind }
}

export function scenarioFit(s: ScenarioPreset, c: FitContext): ScenarioFit {
  const f = c.facts
  const age = f.representativeAge
  const months = f.months
  const est = f.establishedAt
  /** D-1100 창업감면 대상 업종이 아니면 법인전환 · 이전 · 벤처 확인을 따져 볼 것이 없다 */
  const offList = industryClassOf(f.industry) === 'excluded' ? `업종(${c.industryText || (industryRow(f.industry)?.label ?? '')}) — 창업감면 대상 업종이 아니에요` : ''
  /** 창업으로 보지 않는 회사(이어받음 · 같은 업종 재창업) — 판정기에서 고른 답이 먼저, 없으면 대표 답. 벤처 확인 · 이전으로도 달라지지 않는다 */
  const began = s.module === 'startup-tax' ? startedAs(c.record, f) : null
  const notNew = began?.not ? `${began.said} — 창업으로 보지 않는 것이 원칙이라` : ''
  switch (s.id) {
    /* 절세 — 목돈 · 급여 */
    case 'tax-cash-1e':
      return corpOnly(c, '배당 · 자사주로 가져가기') ?? cashRoom(c, EOK, 1, '1억')
    case 'tax-cash-3e-split':
      return corpOnly(c, '배당 · 자사주로 가져가기') ?? cashRoom(c, 3 * EOK, 3, '3년에 나눠 3억')
    case 'tax-treasury': {
      const corp = corpOnly(c, '자사주 사기')
      if (corp) return corp
      // 자사주 취득은 배당 가능한 이익 안에서만
      if (c.retained === null) return data('자사주는 배당 가능한 이익 안에서만 살 수 있어요 — 이익잉여금을 알아야 판단', ['최근 재무제표(배당 가능한 이익)'])
      return c.retained >= EOK ? fit(`배당 가능한 이익 ${krw(c.retained)} — 자사주 1억 취득 한도 안`) : no(`배당 가능한 이익 ${krw(c.retained)} — 자사주 1억은 한도를 넘어요`)
    }
    case 'tax-salary-rate':
    case 'tax-salary-net':
      return corpOnly(c, '대표 급여 설계하기') ?? salaryRoom(c, s)
    /* 절세 — 자녀 · 승계 · 상속 */
    case 'tax-gift-10':
    case 'tax-gift-free': {
      const corp = corpOnly(c, '지분 증여하기')
      if (corp) return corp
      const a = scenarioAnswer(c.record, 'succession')
      if (a === 'no') return no('대표 답: 자녀에게 지분을 넘길 계획 없음', 'succession')
      if (c.children !== null && c.children > 0) return fit(c.reg.some((r) => r.relation === 'child' || r.relation === 'minor_child') ? `주주명부에 자녀 ${c.children}명` : `자녀 ${c.children}명(절세 현황)`)
      if (c.children === 0) return no('자녀 없음(절세 현황)')
      if (a === 'yes') return fit('대표 답: 자녀에게 지분을 넘길 계획 있음', 'succession')
      return ask('succession')
    }
    case 'tax-succession': {
      const corp = corpOnly(c, '가업승계 증여특례 받기')
      if (corp) return corp
      const need = successionMinYears(c.today)
      if (months !== null && months < need * 12) return no(`업력 ${Math.floor(months / 12)}년 — 가업승계 증여특례는 ${need}년 이상 경영한 회사`)
      if (age !== null && age < 50) return no(`대표 만 ${age}세 — 증여특례는 60세 이상 부모가 줄 때(지금 준비할 단계는 아님)`)
      if (months === null || age === null) return data(`업력 · 대표 나이를 알면 판단해요(${need}년 이상 경영 · 60세 이상)`, [months === null ? '설립일' : '', age === null ? '대표 생년월일' : ''].filter(Boolean))
      const a = scenarioAnswer(c.record, 'succession')
      if (a === 'no') return no('대표 답: 자녀에게 지분을 넘길 계획 없음', 'succession')
      if (c.children === 0) return no('자녀 없음(절세 현황)')
      const basis = `업력 ${Math.floor(months / 12)}년 · 대표 만 ${age}세`
      // D-1077 2027.7.1 부터 20년 이상 경영한 회사만 — 10 ~ 20년 회사는 6/30 까지가 마지막, 20년 이상은 한도 · 사후관리가 바뀐다
      // D-1090 7/1 부터는 경영 햇수만으로 되지 않는다 — 가업상속공제심사위원회가 전문 기술 · 경영 노하우를 인정한 회사만(상증법 §18의2①1호라목)
      const due = c.today >= SUCCESSION_NEW_FROM ? ' — 전문 기술 · 경영 노하우를 정부 심사로 인정받아야 하고 대상 업종이어야 해요(★ 세무사 확인)' : months < 240 ? ' — 2027.6.30까지 증여해야 해요(7/1부터 20년 이상 경영하고 정부 심사로 기술 · 노하우를 인정받은 회사만)' : ` — 2027.7.1부터 한도 ${krw(successionLimit(Math.floor(months / 12), SUCCESSION_NEW_FROM))} · 사후관리 10년(지금 ${krw(successionLimit(Math.floor(months / 12)))} · 5년) · 기술 · 노하우 심사가 생겨요`
      if (c.children !== null && c.children > 0) return fit(`${basis} · 자녀 ${c.children}명${due}`)
      if (a === 'yes') return fit(`${basis} · 대표 답: 물려줄 계획 있음${due}`, 'succession')
      return ask('succession', `${SCENARIO_QUESTIONS.succession} — ${basis}`)
    }
    case 'tax-inherit': {
      const estate = c.p.estateRealEstate + c.p.estateFinancial + c.p.estateOther - c.p.estateDebt
      if (estate >= 10 * EOK) return fit(`대표 재산 약 ${krw(estate)} — 상속 공제(10억 안팎)를 넘어요`)
      if (age !== null && age >= 60) return fit(`대표 만 ${age}세 — 상속세를 미리 볼 때`)
      if (age !== null) return no(`대표 만 ${age}세${estate > 0 ? ` · 재산 약 ${krw(estate)}` : ''} — 지금 상속세를 따질 때는 아니에요`)
      return data('대표 나이(또는 재산)를 알면 판단해요', ['대표 생년월일'])
    }
    case 'tax-loan': {
      const corp = corpOnly(c, '가지급금 정리하기')
      if (corp) return corp
      if (c.loan !== null) return c.loan > 0 ? fit(`가지급금 ${krw(c.loan)}(절세 현황)`) : no('가지급금 0원(절세 현황)')
      return byAnswer(c, 'loan', '가지급금 있음', '가지급금 없음')
    }
    case 'tax-retire': {
      const corp = corpOnly(c, '대표 퇴직금 받기')
      if (corp) return corp
      if (age !== null && age >= 60) return fit(`대표 만 ${age}세 — 퇴임 · 퇴직금을 준비할 때`)
      return byAnswer(c, 'retire', '퇴임 · 중간정산 생각 있음', '퇴임 · 중간정산 생각 없음')
    }
    /* D-374 개인사업자 → 법인전환 — 사업소득(소득금액증명 · 직접 적은 순이익)으로 */
    case 'calc-t9-convert': {
      if (c.entity === 'corporation') return no(`이미 법인이에요(${c.entityBasis})`)
      const inc = f.netIncome && !f.netIncome.estimated ? f.netIncome.won : null
      if (inc === null) return data('사업소득(소득금액증명)을 알면 판단해요', ['소득금액증명'])
      if (inc <= 0) return no(`사업소득 ${krw(inc)} — 낼 세금이 거의 없어요`)
      const r = convertCompare(inc)
      if (r && r.saving >= CONVERT_MIN) return fit(`사업소득 ${krw(inc)} — 법인이면 다 가져가도 1년 약 ${krw(r.saving)} 덜 내요`)
      return no(`사업소득 ${krw(inc)} — 법인으로 바꿔도 1년 차이가 ${krw(Math.max(0, r?.saving ?? 0))} 안쪽이에요`)
    }
    /* D-243 세금 계산기 05 · 06 — 가족이 주주인 회사 */
    case 'calc-t7-loan':
    case 'calc-t7-forgive':
      return specialCorpFit(c, '특정법인 증여의제', 'lendToCorp', '회사에 빌려준 돈(가수금) 있음 · 계획 있음', '회사에 빌려준 돈 없음')
    case 'calc-t7-gift':
      return specialCorpFit(c, '특정법인 증여의제', 'giftToCorp', '회사에 재산을 넣어 줄 계획 있음', '회사에 재산을 넣어 줄 계획 없음')
    case 'calc-t8-issue': {
      const corp = corpOnly(c, '유상증자')
      if (corp) return corp
      if (!c.reg.some((r) => r.shares > 0)) return data('주주명부를 알면 판단해요(지금 주주 · 주식 수)', ['주주명부'])
      const a = scenarioAnswer(c.record, 'succession')
      if (a === 'no') return no('대표 답: 자녀에게 지분을 넘길 계획 없음', 'succession')
      if (c.children !== null && c.children > 0) return fit(c.reg.some((r) => r.relation === 'child' || r.relation === 'minor_child') ? `주주명부에 자녀 ${c.children}명 — 증여 대신 증자로 지분을 넘길 때 비교` : `자녀 ${c.children}명(절세 현황) — 증자로 지분을 넘길 때 비교`)
      if (c.children === 0) return no('자녀 없음(절세 현황)')
      if (a === 'yes') return fit('대표 답: 자녀에게 지분을 넘길 계획 있음', 'succession')
      return ask('succession')
    }
    case 'calc-t8-reduce': {
      const corp = corpOnly(c, '유상감자')
      if (corp) return corp
      if (!c.reg.some((r) => r.shares > 0)) return data('주주명부를 알면 판단해요(대표 · 가족 주식 수)', ['주주명부'])
      if (!c.reg.some((r) => r.relation === 'ceo' && r.shares > 0)) return data('주주명부에 대표가 표시돼 있어야 판단해요', ['주주명부(대표 표시)'])
      const fam = familyHolders(c)
      if (fam.length === 0) return no('주주명부에 대표 말고 친족 주주가 없어요 — 감자로 이익을 볼 가족 주주가 없어요')
      return byAnswer(c, 'succession', '자녀에게 지분을 넘길 계획 있음', '자녀에게 지분을 넘길 계획 없음', `친족 주주 ${holderText(fam)}`)
    }
    /* 고용지원금 — 채용 계획은 기록에 없다 → 묻는다 */
    case 'emp-youth':
      return byAnswer(c, 'hireYouth', '청년을 뽑을 계획 있음', '청년 채용 계획 없음', c.hireHint)
    case 'emp-senior':
      return byAnswer(c, 'hireSenior', '만 60세 이상을 뽑을 계획 있음', '고령자 채용 계획 없음', c.roster && c.roster.senior > 0 ? `명부에 이미 만 60세 이상 ${c.roster.senior}명(계속고용은 명부 진단에서)` : '')
    case 'emp-childcare':
      if (f.employeeCount === 0) return no('직원 0명')
      return byAnswer(c, 'childcare', '육아휴직 직원 있음', '육아휴직 직원 없음')
    case 'emp-convert':
      if (f.employeeCount === 0) return no('직원 0명')
      return byAnswer(c, 'contract', '계약직 직원 있음', '계약직 직원 없음')
    case 'emp-woman':
      return byAnswer(c, 'hireWoman', '경력단절 여성을 뽑을 계획 있음', '경력단절 여성 채용 계획 없음')
    case 'emp-disabled':
      return byAnswer(c, 'hireDisabled', '장애인을 뽑을 계획 있음', '장애인 채용 계획 없음')
    case 'emp-flex':
      if (f.employeeCount === 0) return no('직원 0명')
      return byAnswer(c, 'flexWork', '유연근무 도입 계획 있음', '유연근무 도입 계획 없음')
    case 'emp-retire-keep': {
      if (f.employeeCount === 0) return no('직원 0명')
      // D-339 취업규칙의 정년 · 계속고용 제도(회사 정보 칸) — 질문 옆 · 맞음 근거에 같이
      const rule = continuingOf(customFactValue(c.record, '정년 · 계속고용'))
      const ruleWhy = rule === 'yes' ? '취업규칙에 계속고용 제도 있음' : rule === 'no' ? '취업규칙에 정년 뒤 재고용 조항 없음 — 정년을 1년 넘게 운영한 회사가 넣어 시행해야 대상이 될 수 있어요' : ''
      const r = byAnswer(c, 'retireKeep', '정년이 됐거나 곧 될 직원 있음', '정년 된 직원 없음', [c.roster && c.roster.senior > 0 ? `명부에 만 60세 이상 ${c.roster.senior}명` : '', ruleWhy].filter(Boolean).join(' · '))
      return r.kind === 'fit' && ruleWhy ? { ...r, why: `${r.why} · ${ruleWhy}` } : r
    }
    case 'emp-shorter':
      if (f.employeeCount === 0) return no('직원 0명')
      return byAnswer(c, 'childcare', '육아휴직 · 육아 중인 직원 있음', '육아 중인 직원 없음')
    /* 연구소 */
    case 'lab-one': {
      if (c.hasLab) return no('이미 연구소(전담부서)가 있어요 — 세액공제는 연구소 관리에서')
      if (isExcludedIndustryText(c.industryText)) return no(`업종(${c.industryText}) — 연구소 인정 제외 업종으로 보여요`)
      if (f.employeeCount === 0) return no('직원 0명 — 연구 · 개발 담당을 두기 어려워요')
      // D-430 재무제표에 연구개발비가 있으면(D-419) 이미 연구 · 개발을 하는 회사 — 대표가 아니라고 답하지 않았으면 맞음
      if (scenarioAnswer(c.record, 'researchStaff') === null && rndWhy(c.record)) return fit(rndWhy(c.record))
      return byAnswer(c, 'researchStaff', '연구 · 개발 맡을 직원 있음', '연구 · 개발 맡을 직원 없음')
    }
    case 'lab-three-growth': {
      if (isExcludedIndustryText(c.industryText)) return no(`업종(${c.industryText}) — 연구소 인정 제외 업종으로 보여요`)
      if (f.employeeCount !== null && f.employeeCount < 3) return no(`직원 ${f.employeeCount}명 — 연구원 3명을 두기 어려워요`)
      return byAnswer(c, 'researchStaff', '연구 · 개발 맡을 직원 있음', '연구 · 개발 맡을 직원 없음', '신성장 · 원천기술 분야 해당 여부는 세무사 확인')
    }
    case 'lab-two': {
      if (c.hasLab) return no('이미 연구소(전담부서)가 있어요 — 세액공제는 연구소 관리에서')
      if (isExcludedIndustryText(c.industryText)) return no(`업종(${c.industryText}) — 연구소 인정 제외 업종으로 보여요`)
      if (f.employeeCount !== null && f.employeeCount < 2) return no(`직원 ${f.employeeCount}명 — 연구원 2명을 두기 어려워요`)
      const a = scenarioAnswer(c.record, 'researchStaff')
      if (a === 'yes') return fit('대표 답: 연구 · 개발 맡을 직원 있음', 'researchStaff')
      if (a === 'no') return no('대표 답: 연구 · 개발 맡을 직원 없음', 'researchStaff')
      if (rndWhy(c.record)) return fit(rndWhy(c.record))
      if (RND_INDUSTRY.test(c.industryText) && f.employeeCount !== null && f.employeeCount >= 5) return fit(`업종 ${c.industryText} · 직원 ${f.employeeCount}명 · 연구소 없음 — 설립을 검토할 만해요`)
      return ask('researchStaff', c.industryText ? `${SCENARIO_QUESTIONS.researchStaff} — 업종 ${c.industryText}` : '')
    }
    case 'lab-material':
      if (isExcludedIndustryText(c.industryText)) return no(`업종(${c.industryText}) — 연구소 인정 제외 업종으로 보여요`)
      return byAnswer(c, 'prototype', '올해 시제품 · 개발 재료비 듦', '시제품 · 개발 재료비 없음', c.hasLab ? '연구소 있음' : '')
    /* 창업감면 — 5년 안 */
    case 'startup-new':
      if (!est || months === null) return data('설립일을 알면 판단해요(창업 5년 안이 대상)', ['설립일(창업일)'])
      // D-1090 감면은 '창업일부터 5년' 이 아니라 처음 소득이 난 해부터 5개 과세연도 — 첫 해들이 적자였으면 아직 남아 있을 수 있다
      if (offList) return no(offList)
      if (began?.said && !began.not && began.kind === 'acquisition') return data(`${began.said} — 넘겨받은 자산이 30% 이하면 창업으로 볼 수 있어요(세무사 확인)`, ['사업 양수도 계약서'])
      if (began?.said) return no(`${began.said} — 새로 창업한 경우가 아니에요`)
      if (months >= 60) return no(`설립 ${est} — 창업 5년이 지났어요(처음 이익이 난 해부터 5년이라, 첫 몇 해가 적자였으면 창업감면 판정에서 확인)`)
      return fit(`설립 ${est} — 창업 ${Math.floor(months / 12)}년 ${months % 12}개월(5년 안)`)
    case 'startup-convert':
      if (offList) return no(offList)
      if (c.entity === 'individual') return no(`지금 개인사업자예요(${c.entityBasis})`)
      if (months !== null && months >= 60) return no(`설립 ${est} — 창업 5년이 지났어요`)
      return byAnswer(c, 'conversion', '개인사업자에서 법인으로 바꿈', '처음부터 법인')
    case 'startup-move': {
      if (offList) return no(offList)
      if (notNew) return no(`${notNew} 본점을 옮겨도 달라지지 않아요`)
      if (months !== null && months >= 60) return no(`설립 ${est} — 창업 5년이 지났어요`)
      const { region, over } = startupRegion(f.address)
      if (!region) return data('본점 주소를 알면 판단해요(수도권 과밀억제권역 안이 대상)', ['회사 주소'])
      // D-209: 경기 · 인천은 시 · 구 · 동마다 달라 '모름' — 예전에는 모두 '이미 밖' 이라고 잘못 말했다
      if (over === 'unknown') return data(`본점 ${f.address.split(' ').slice(0, 2).join(' ')} — 이 시 · 구는 동마다 과밀억제권역 안팎이 달라요. 창업감면 판정에서 확인해요`, ['본점이 과밀억제권역 안인지(동 · 번지 — 창업감면 판정에서 고르기)'])
      if (over !== 'yes') return no('본점이 이미 과밀억제권역 밖이에요')
      return fit(`본점 ${f.address.split(' ').slice(0, 2).join(' ')} — 수도권 과밀억제권역 안`)
    }
    // D-328 창업 3년 안 벤처 확인 — 과밀억제권역 · 수도권(2026~ 25%) 일반 창업만 오른다
    case 'startup-venture': {
      if (offList) return no(offList)
      if (notNew) return no(`${notNew} 벤처 확인을 받아도 달라지지 않아요`)
      if (!est || months === null) return data('설립일을 알면 판단해요(창업 3년 안이 대상)', ['설립일(창업일)'])
      // D-1090 창업 3년이 되는 날까지 · 지금 법은 2027년 12월 31일 확인까지
      const due = ventureDeadline(est)
      if (c.today > `${Number(est.slice(0, 4)) + 3}${est.slice(4)}`) return no(`설립 ${est} — 창업 3년이 지나 벤처 확인을 받아도 창업벤처 감면(창업 3년 안 확인)은 안 돼요`)
      if (c.today > VENTURE_UNTIL) return no('지금 법은 2027년 12월 31일까지 확인받은 곳까지예요 — 기한이 늘었는지 세무사 확인')
      const by = ` · ${dot(due)}까지`
      if (f.ventureConfirmedAt) return no(`이미 벤처기업 확인(확인일 ${f.ventureConfirmedAt}) — 창업감면 판정에 반영돼 있어요`)
      const birth = f.representativeBirth
      const ageAtStart = /^\d{4}-\d{2}-\d{2}$/.test(birth) ? Number(est.slice(0, 4)) - Number(birth.slice(0, 4)) - (est.slice(5) < birth.slice(5) ? 1 : 0) : null
      if (ageAtStart !== null && ageAtStart <= 34) return no(`대표가 창업 당시 만 ${ageAtStart}세(청년) — 청년 감면이 같거나 더 커요`)
      const { region, over, popDecline, zone27 } = startupRegion(f.address)
      if (!region) return data('본점 주소를 알면 판단해요(과밀억제권역 · 수도권 일반 창업이 대상)', ['회사 주소'])
      // D-443 재무제표 연구개발비가 5,000만원 이상이면 — 벤처 확인 길(연구개발기업 유형)을 같이(판정은 그대로 · 기업인증에서 확인)
      const rv = customFactValue(c.record, '연구개발비')
      const rw = rv ? parseWonInput(/^(?:20\d{2}년\s*)?([^(]+)/.exec(rv)?.[1] ?? '') : null
      const rndRoute = rw !== null && rw >= 50_000_000 ? ` · 재무제표 연구개발비 ${rv.replace(/\s*\([^)]*\)\s*$/, '')} — 연구개발기업 유형으로 벤처 확인 검토(기업인증)` : ''
      if (over === 'yes') return fit(`본점 ${f.address.split(' ').slice(0, 2).join(' ')} — 과밀억제권역 일반 창업은 지금 0%, 벤처 확인이면 50%${by}${rndRoute}`)
      // D-1077 2027년부터 받는 벤처 확인은 권역마다 50 ~ 80% — 수도권 밖도 오른다. 지금 감면율은 창업한 해의 표로
      if (c.today >= ZONE27_FROM && (zone27 || region !== 'gyeonggi_incheon')) {
        const place = f.address.split(' ').slice(0, 2).join(' ')
        if (!zone27) return data(`본점 ${place} — 2027년부터 벤처 확인은 권역마다 50 ~ 80%예요. 시 · 군 · 구를 알면 판단해요`, ['회사 주소(시 · 군 · 구)'])
        const now = startupRates(startupZone({ region, overconcentration: over, popDecline, zone27 }, est >= '2026-01-01', est >= ZONE27_FROM), est >= '2026-01-01', est >= ZONE27_FROM).general
        const after = ventureRateOf(c.today, false, zone27)
        if (now !== null && after > now) return fit(`본점 ${place}(${zone27}권역) — 일반 창업 ${now}%, 지금 벤처 확인을 받으면 ${after}%(시행령 전 ★)${by}${rndRoute}`)
        if (now !== null) return no(`본점 ${place}(${zone27}권역) — 지금 ${now}%라 벤처 확인으로 더 오르지 않아요`)
      }
      if (region === 'gyeonggi_incheon' && est >= '2026-01-01' && popDecline !== 'yes') return fit(`${est.slice(0, 4)}년 창업 · 본점 ${f.address.split(' ').slice(0, 2).join(' ')} — 수도권 일반 창업 25%, 벤처 확인이면 50%${by}${rndRoute}`)
      if (over === 'unknown') return data(`본점 ${f.address.split(' ').slice(0, 2).join(' ')} — 과밀억제권역인지 동까지 봐야 해요. 창업감면 판정에서 확인해요`, ['본점이 과밀억제권역 안인지'])
      return no('수도권 밖 일반 창업은 이미 50% — 벤처 확인으로 더 오르지 않아요')
    }
    case 'startup-acquire':
      if (offList) return no(offList)
      if (months !== null && months >= 60) return no(`설립 ${est} — 창업 5년이 지났어요`)
      return byAnswer(c, 'acquired', '남의 사업을 넘겨받아 시작함', '넘겨받지 않고 새로 시작')
    case 'startup-reopen':
      if (offList) return no(offList)
      if (months !== null && months >= 60) return no(`설립 ${est} — 창업 5년이 지났어요`)
      return byAnswer(c, 'reopened', '같은 업종을 접고 다시 시작함', '같은 업종 재창업 아님')
    /* 정책자금 */
    case 'policy-startup':
      if (!est || months === null) return data('설립일을 알면 판단해요(창업 초기인지)', ['설립일(창업일)'])
      if (months < 36) return fit(`설립 ${est} — 창업 ${Math.floor(months / 12)}년 ${months % 12}개월(창업 초기)`)
      return no(`설립 ${est} — 창업 초기가 지나 창업자금보다 운전 · 시설자금 예시가 맞아요`)
    case 'policy-interior':
      return byAnswer(c, 'interior', '인테리어 · 리모델링 계획 있음', '인테리어 계획 없음')
    case 'policy-refinance':
      return byAnswer(c, 'highRateLoan', '금리가 높은 대출 있음', '고금리 대출 없음')
    case 'policy-emergency':
      return byAnswer(c, 'salesDrop', '최근 매출이 크게 줄었음', '매출 급감 없음')
    case 'policy-working':
      if (c.revenue !== null && c.revenue > 0) return fit(`매출 ${krw(c.revenue)} — 운전자금 상담 대상`)
      if (f.employeeCount !== null && f.employeeCount > 0) return fit(`직원 ${f.employeeCount}명 — 인건비 운전자금 상담 대상`)
      return data('매출이나 직원 수를 알면 판단해요', ['최근 재무제표(매출)', '4대보험 가입자 명부(직원 수)'])
    case 'policy-facility':
      return byAnswer(c, 'facility', '설비 살 계획(견적) 있음', '설비 투자 계획 없음')
    case 'policy-hiring':
      return byAnswer(c, 'hireYouth', '청년을 뽑을 계획 있음', '청년 채용 계획 없음', c.hireHint ? `${c.hireHint} — 더 뽑으면 고용창출 자금 가점` : '')
    default:
      return ask('facility')
  }
}
