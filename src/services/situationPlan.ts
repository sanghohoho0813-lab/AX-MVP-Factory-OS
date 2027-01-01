/**
 * 상황별 한 장 설계서 (D-242 · 로드맵 7단계) — 상황 하나를 여러 모듈 엔진으로 한 장에.
 *
 * 대표 지시(고도화 목표 3): 계산기는 상황 예시로 — 한 번 누르면 그 업체 숫자로 설계까지.
 * 상황 예시(D-199)는 모듈 하나씩이었다. '청년 2명 채용' 은 고용지원금 · 세액공제 · 정책자금이 한꺼번에 걸리는데
 * 세 화면을 따로 열어 더해야 했다. 이제 한 장에:
 *   1. 받을 수 있는 돈(1차 추정) — 고용지원금 × 사람 수 + 세액공제(1년 차 · 유지하면 3년)
 *   2. 모듈별 근거 — 모듈 화면과 같은 엔진(채용 진단 diagnoseHiring · 명부 세액공제 estimateTaxCredit ·
 *      연구개발비 세액공제 getTaxCreditEstimate · 정책자금 runDiagnosis)
 *   3. 추천 행동 — 언제 무엇을 → 업체에 붙이면 할 일로(달력 · 오늘)
 *  - 맞는 상황인지는 상황 예시와 같은 기준(scenarioFit) — 안 맞으면 설계를 보여 주지 않는다.
 *  - 모르는 것은 짐작하지 않는다 — 가정은 ★ 로 적는다. 정책자금은 갚는 돈(대출)이라 합계에 넣지 않는다.
 *  - 규칙 계산이다(AI · LLM 호출 없음). 저장하지 않고 볼 때마다 계산한다 — 붙일 때만 업체 기록에 한 줄.
 *
 * D-244: '창업 5년 안 채용' — 창업감면(판정기 그대로) + 청년 채용(고용지원금 · 통합고용세액공제 · 정책자금)을 한 장에.
 *  창업감면은 판정만(감면율 · 기간) — 금액은 그해 낼 세금을 알아야 해서 새 식을 만들지 않았다.
 *  두 제도를 같은 해에 함께 받는지 · 고용 증가 추가 감면은 ★ 세무사 확인으로 적는다.
 */
import type { ClientOpsRecord, ToolDeadline } from '../types/clientOps'
import { clientFacts, type ClientFacts } from '../tools/shared/clientPrefill'
import { manwonText, savedStartupFor, smeConfirmed, startupRegion } from './clientInsights'
import { requestItemFor, requestMessage, type RequestItem } from './recoRequest'
import { scenarioPath, scenarioPreset } from './scenarioPresets'
import { fitContext, scenarioFit, startedAs, type FitContext, type ScenarioFit } from './scenarioFit'
import { startupFormOf, type ScenarioNeed } from './scenarios'
import { addDaysLocal } from './clientOpsNextAction'
import { placeOf } from './grants/grantMatch'
import { diagnoseHiring, type DiagnosisRow, type HiringAnswers } from '../tools/employment/lib/eligibility'
import { DEFAULT_PROGRAMS, YOUTH_JUMP_2027_FROM, youthStayBonus } from '../tools/employment/lib/programs'
import { youthRegionOf } from '../tools/employment/lib/youthRegion'
import { CHILDCARE, childcareFor, childcareSourceLine, maleBonusText } from '../tools/employment/lib/childcareRules'
import { claimRuleOf, dayBefore, endWindowExpiresOn } from '../tools/employment/lib/claimRules'
import { addMo, parseYMD, periodEnd, ymdString } from '../tools/employment/lib/dates'
import { leaveRoundsOf, leaveSpan } from '../tools/employment/lib/leaveRounds'
import { creditYears, defaultTaxUnits, estimateTaxCredit, regionTypeOf, type RegionType } from '../tools/employment/lib/taxCredit'
import { getTaxCreditEstimate, rndZoneNote } from '../tools/labcare/lib/taxCredit'
import type { Client as LabClient } from '../tools/labcare/types'
import { runDiagnosis } from '../tools/policyFunding/diagnosis'
import { policyInputFromFacts } from '../tools/policyFunding/clientInput'
import { policyAssumption, policyEvidence } from './policyEvidence'
import { CONVERT_MIN, businessIncomeOf, convertCompare, diligentLine } from './corpConvert'
import { formatWon } from './customerFacts'
import { judge, VERDICT_LABEL } from '../tools/startupTax/lib/judgement'
import { startupCreditOverlap, startupCreditOverlapLine } from '../tools/startupTax/lib/rules'
import { josa } from '../lib/josa'

export type PlanId = 'hire-youth' | 'hire-senior' | 'lab-start' | 'startup-hire' | 'corp-convert' | 'hire-woman' | 'hire-disabled' | 'childcare'

export interface PlanDef {
  id: PlanId
  /** 고르는 칩 글 */
  label: string
  /** 상황 예시(D-199)의 아이디 — 맞는지 기준 · 모듈 화면 가정을 같이 쓴다 */
  preset: string
  /** 채용 상황(고용지원금 가정 · 채용 계획 질문) — 없으면 preset 이 채용 상황 */
  hiring?: string
  /** 사람 수 칩 */
  counts: readonly number[]
  defaultCount: number
  /** 한 줄 설명 */
  when: string
}

export const SITUATION_PLANS: readonly PlanDef[] = [
  { id: 'hire-youth', label: '청년 채용', preset: 'emp-youth', counts: [1, 2, 3, 5], defaultCount: 2, when: '만 15~34세를 정규직으로 새로 뽑을 때 — 지원금 · 세액공제 · 정책자금 가점' },
  { id: 'hire-senior', label: '만 60세 이상 채용', preset: 'emp-senior', counts: [1, 2, 3], defaultCount: 1, when: '경력 있는 만 60세 이상을 새로 뽑을 때 — 지원금 · 세액공제' },
  { id: 'lab-start', label: '연구소 만들기', preset: 'lab-two', counts: [1, 2, 3, 5], defaultCount: 2, when: '연구원을 두고 연구소(전담부서)를 만들 때 — 연구개발비 세액공제 · 정책자금 가점' },
  { id: 'startup-hire', label: '창업 5년 안 채용', preset: 'startup-new', hiring: 'emp-youth', counts: [1, 2, 3], defaultCount: 1, when: '창업감면 기간(5년) 안에 청년을 뽑을 때 — 창업감면 · 지원금 · 세액공제 · 정책자금' },
  // D-385 개인사업자 법인전환 — 세금 차이(계산기 03 · 01 · 05 식 그대로) · 정책자금 '법인전환 기업' 가점 · 진행 순서. 법인 업체에는 보이지 않는다
  { id: 'corp-convert', label: '법인전환', preset: 'calc-t9-convert', counts: [1], defaultCount: 1, when: '개인사업자 사업소득이 커졌을 때 — 법인으로 바꾸면 덜 내는 세금 · 정책자금 가점 · 진행 순서' },
  // D-510 채용 상황 둘 더 — 상황 예시(채용 진단 같은 단추 값) · 통합고용세액공제 '청년 등'(장애인 · 경력단절 여성 포함) 같은 식
  { id: 'hire-woman', label: '경력단절 여성 채용', preset: 'emp-woman', counts: [1, 2, 3], defaultCount: 1, when: '육아 · 가사로 일을 쉬었던 여성을 정규직으로 뽑을 때 — 지원금 · 세액공제 · 정책자금 가점' },
  { id: 'hire-disabled', label: '장애인 채용', preset: 'emp-disabled', counts: [1, 2, 3], defaultCount: 1, when: '장애인을 정규직으로 새로 뽑을 때 — 지원금 · 세액공제 · 정책자금 가점' },
  // D-980 직원 출산 · 육아휴직 — 회사가 받는 장려금(육아휴직 + 대체인력 또는 업무분담 하나) · 직원이 받는 급여는 따로(합계 0) · 진행 순서 · 신청기한
  { id: 'childcare', label: '직원 출산 · 육아휴직', preset: 'emp-childcare', counts: [1, 2, 3], defaultCount: 1, when: '직원이 출산휴가 · 육아휴직을 쓸 때 — 회사가 받는 장려금 · 빈자리 · 진행 순서(직원 급여는 따로)' },
]

/** 채용 상황마다 세액공제 줄의 '누가' · 그 사람이 '청년 등' 단가를 받는 요건(세무사 확인) */
const HIRE_WHO: Partial<Record<PlanId, { who: string; note?: string }>> = {
  'hire-youth': { who: '청년' },
  'startup-hire': { who: '청년' },
  'hire-senior': { who: '만 60세 이상' },
  'hire-woman': { who: '경력단절 여성', note: '★ 경력단절 여성은 세법 요건(결혼 · 임신 · 출산 · 육아 · 자녀교육으로 그만둔 뒤 정해진 기간 안에 재취업 등)이 맞아야 청년 등 단가 — 세무사 확인' },
  'hire-disabled': { who: '장애인', note: '★ 장애인 근로자(등록 장애인 · 상이 국가유공자 등)라야 청년 등 단가 — 장애인증명서 · 세무사 확인' },
}

export function planDef(id: string | null | undefined): PlanDef | null {
  return SITUATION_PLANS.find((p) => p.id === id) ?? null
}

/** 상황 제목 — '청년 2명 채용' */
export function planTitle(id: PlanId, count: number): string {
  if (id === 'hire-youth') return `청년 ${count}명 채용`
  if (id === 'hire-senior') return `만 60세 이상 ${count}명 채용`
  if (id === 'startup-hire') return `창업 5년 안 청년 ${count}명 채용`
  if (id === 'corp-convert') return '개인사업자 → 법인전환'
  if (id === 'hire-woman') return `경력단절 여성 ${count}명 채용`
  if (id === 'hire-disabled') return `장애인 ${count}명 채용`
  if (id === 'childcare') return `직원 ${count}명 출산 · 육아휴직`
  return `연구원 ${count}명으로 연구소 만들기`
}

export type BlockKey = 'startup' | 'subsidy' | 'credit' | 'rnd' | 'policy' | 'convert' | 'parental' | 'cover' | 'worker'
/** ok: 금액 · 판정이 나옴 · need: 받을 것이 있어야 계산 · none: 이 조건에 맞는 것이 없음 */
export type BlockState = 'ok' | 'need' | 'none'

export interface PlanBlock {
  key: BlockKey
  label: string
  state: BlockState
  headline: string
  /** 합계에 더하는 돈(원 · 1년 안) — 정책자금(대출)은 0 */
  won: number
  /** 이어 가면 더 받는 돈(원) — 세액공제 2 · 3년 차 */
  laterWon: number
  /** 사람이 읽는 금액(없으면 '') */
  amount: string
  lines: string[]
  assumptions: string[]
  needs: ScenarioNeed[]
  /** 모듈 화면 — 같은 업체 · 같은 가정으로 */
  openPath: string
  openLabel: string
}

export interface PlanAction {
  id: string
  /** 언제 — '채용 전' · '뽑고 6개월 뒤' · '결산 전' */
  when: string
  text: string
  /** 업체에 붙일 때 걸 할 일 날짜(YYYY-MM-DD) */
  date: string
}

export interface SituationPlan {
  id: PlanId
  title: string
  count: number
  when: string
  fit: ScenarioFit
  blocks: PlanBlock[]
  /** 1년 안에 받을 수 있는 돈(지원금 + 세액공제 1년 차) */
  firstWon: number
  /** 이어 가면(세액공제 3년 · 연구개발비 3년) 모두 */
  keepWon: number
  keepYears: number
  /** '인원을 그대로 두면' · '연구를 이어 가면' */
  keepLabel: string
  /** D-385 머리 금액 이름 — '1년 안에 받을 수 있는 돈' · 법인전환은 '1년에 덜 내는 세금' */
  totalLabel: string
  /** 머리 금액 글 — '약 3,780만원(1차 추정)' · 계산 못 하면 '' */
  totalText: string
  actions: PlanAction[]
  assumptions: string[]
  /** 빠진 숫자 요청 문구(같은 자료는 하나로 · 없으면 '') */
  request: string
  /** D-980 출산 · 육아 — 휴직 시작 · 끝(마지막 날) · 개월 · 시작일을 몰라 한 달 뒤로 본 것인지 */
  leave?: { start: string; end: string; months: number; assumed: boolean }
}

const man = (won: number) => manwonText(won) || '0원'
const q = (id: string) => `?client=${encodeURIComponent(id)}`

function need(label: string, value: string | null | undefined): ScenarioNeed {
  const v = (value ?? '').trim()
  return { label, ok: v !== '', value: v }
}

/** 시 · 도 짧은 이름 — '전라남도 …' · '충청북도 …' 처럼 긴 이름도(지원사업 맞춤과 같은 풀이) */
function sidoOf(facts: ClientFacts): string {
  return placeOf(facts.address).sido
}

/** 중소기업 확인 — clientInsights 로 옮김(D-302 · 맞춤 추천 고용 세액공제도 같은 기준) */
export { smeConfirmed }

/** 할 일 날짜가 토 · 일이면 다음 월요일로 — 달력 · 오늘 화면에 주말 할 일이 뜨지 않게 */
function workday(date: string): string {
  const d = new Date(`${date}T00:00:00`).getDay()
  return d === 6 ? addDaysLocal(date, 2) : d === 0 ? addDaysLocal(date, 1) : date
}

/** 오늘부터 n일 뒤(주말이면 월요일) */
const after = (today: string, n: number) => workday(addDaysLocal(today, n))

/** 다음 결산 전(12월 1일 · 주말이면 월요일) — 오늘이 12월이면 다음 해 */
function beforeClosing(today: string): string {
  const y = Number(today.slice(0, 4))
  return workday(today.slice(5, 7) === '12' ? `${y + 1}-12-01` : `${y}-12-01`)
}

/* ------------------------------------------------------------------ */
/* 채용 — 고용지원금 · 통합고용세액공제                                    */
/* ------------------------------------------------------------------ */

function hiringRows(record: ClientOpsRecord, facts: ClientFacts, presetId: string, today: string): { rows: DiagnosisRow[]; regionKnown: boolean } {
  const s = scenarioPreset(presetId)!
  const sido = sidoOf(facts)
  const answers: HiringAnswers = {
    ...s.hiring!,
    milMonths: 0,
    region: sido && !['서울', '경기', '인천'].includes(sido) ? '비수도권' : '수도권',
    youthRegion: youthRegionOf(facts.address), // D-1091 강화 · 옹진 · 가평 · 연천은 청년도약에서 비수도권
    companySize: facts.employeeCount,
    preApply: true,
    noLayoff: true,
    aboveFloor: true,
    youthEligible: true,
  }
  void record
  return { rows: diagnoseHiring(answers, Object.values(DEFAULT_PROGRAMS), today), regionKnown: sido !== '' }
}

/** 청년도약 — 청년 몫 한 줄 · 2027년 채용분은 새 지침 전이라는 한 줄(회차 · 기한을 지난해 것으로 단정하지 않는다) */
function youthLines(metro: boolean, today: string): string[] {
  const b = youthStayBonus(metro, today)
  return [
    ...(b && !b.fresh ? [`청년 본인도 6개월 넘게 다니면 2년간 ${b.text}(지역에 따라 · 회사 몫과 따로) — 채용 때 청년에게 알려 주세요`] : []),
    ...(b && b.fresh ? [`★ 청년 본인도 2년간 ${b.text}(회사 몫과 따로) — 고용노동부 발표 · ${Number(YOUTH_JUMP_2027_FROM.slice(5, 7))}/${Number(YOUTH_JUMP_2027_FROM.slice(8))}부터 · 새 지침으로 확인`] : []),
    ...(today >= '2027-01-01' ? ['★ 2027년 채용분의 받는 때 · 신청기한은 새 지침이 나오면 다시 — 지금은 2026년 회차로 본 참고'] : []),
  ]
}

function subsidyBlock(record: ClientOpsRecord, facts: ClientFacts, presetId: string, count: number, today: string): { block: PlanBlock; main: DiagnosisRow | null } {
  const { rows, regionKnown } = hiringRows(record, facts, presetId, today)
  const usable = rows.filter((r) => r.status !== 'exclude' && r.program.totalAmount > 0)
  const main = usable.find((r) => r.status === 'recommend') ?? usable[0] ?? null
  const needs = [need('직원 수', facts.employeeCount === null ? '' : `${facts.employeeCount}명`), need('회사 주소(수도권 여부)', regionKnown ? facts.address.split(' ').slice(0, 2).join(' ') : '')]
  const openPath = scenarioPath({ id: presetId, module: 'employment' }, record.id)
  const assumptions = [
    '채용 전에 참여신청 · 최근 감원 없음 · 최저임금 이상 — 맞다고 보고 계산(★ 확인)',
    ...(regionKnown ? [] : ['주소를 몰라 수도권으로 보고 계산']),
    ...(facts.employeeCount === null ? ['직원 수를 몰라 규모 조건(피보험자 5인 이상 등)은 확인 못 함'] : []),
    '금액은 규칙표 총액 기준 1차 추정 — 공고로 확인',
  ]
  if (!main) {
    const why = rows.find((r) => r.blockers.length)?.blockers[0] ?? '조건을 바꿔 채용 진단에서 다시 보세요'
    return {
      main: null,
      block: { key: 'subsidy', label: '고용지원금', state: 'none', headline: '이 조건에 맞는 고용지원금이 지금은 없어요', won: 0, laterWon: 0, amount: '', lines: [why], assumptions, needs, openPath, openLabel: '채용 진단에서 이어서' },
    }
  }
  const per = main.program.totalAmount
  const total = per * count
  const rounds = main.program.rounds
  // D-244: '1년 안' 은 12개월 안에 받는 회차만 — 시니어 인턴십(3 · 9 · 18 · 24 · 36개월)은 나머지를 '이어 가면' 으로(예전엔 총액을 1년 안에 넣었다)
  const yearOne = rounds.length ? Math.min(per, rounds.filter((r) => r.month <= 12).reduce((a, r) => a + r.amount, 0)) : per
  const youthMetro = (youthRegionOf(facts.address) ?? '수도권') === '수도권'
  const lines = [
    `${main.status === 'recommend' ? '가능성 높음' : '검토'} · ${main.program.name} — 1명 최대 ${man(per)} × ${count}명`,
    `받는 때: ${rounds.slice(0, 3).map((r) => `${r.label} ${man(r.amount * count)}`).join(' → ')}${rounds.length > 3 ? ` → 그 뒤 ${rounds.length - 3}번 더` : ''}`,
    ...main.cautions.slice(0, 1).map((c) => `★ ${c}`),
    // 규칙표 note 의 수도권 조건(청년도약 — 수도권은 취업애로 요건 필수)
    ...(main.program.id === 'youth_jump' && youthMetro ? [`★ 수도권은 취업애로 요건이 있는 청년${today >= '2027-01-01' ? '이나 직무역량 프로그램을 수료한 청년(2027년 채용분부터)' : ''}만 대상 — 공고 확인`] : []),
    ...(main.program.id === 'youth_jump' ? ['평균 월급 450만원 이하 · 주 28시간 이상 · 기간을 정하지 않은 계약이어야 해요'] : []),
    // D-337 청년 본인에게도 근속 인센티브(회사 몫과 따로) — 채용할 때 청년에게 말해 줄 거리 · D-1076 2027년 채용분은 금액이 바뀌고 수도권도 생겼다
    ...(main.program.id === 'youth_jump' ? youthLines(youthMetro, today) : []),
  ]
  // '또는' 은 같은 근로 형태로 받을 수 있는 것만(정규직 채용에 인턴 사업을 나란히 두지 않는다)
  const empType = scenarioPreset(presetId)?.hiring?.empType
  const others = usable.filter((r) => r !== main && (!empType || r.program.match.empTypes.includes(empType))).slice(0, 2)
  if (others.length) lines.push(`또는 ${others.map((r) => `${r.program.name}(1명 최대 ${man(r.program.totalAmount)})`).join(' · ')} — 같은 사람에게 겹쳐 받기 어려워 하나만 셈`)
  return {
    main,
    block: {
      key: 'subsidy',
      label: '고용지원금',
      state: 'ok',
      headline: `${main.program.name} ${count}명 — 최대 ${man(total)}`,
      won: yearOne * count,
      laterWon: (per - yearOne) * count,
      amount: yearOne < per ? `1년 안 ${man(yearOne * count)} · 모두 최대 ${man(total)}` : `최대 ${man(total)}`,
      lines,
      assumptions,
      needs,
      openPath,
      openLabel: '채용 진단에서 이어서',
    },
  }
}

/** 통합고용세액공제 — 청년 등(만 15~34세 · 장애인 · 만 60세 이상 · 경력단절 여성) 상시근로자가 늘어난 만큼(명부 화면과 같은 식) */
function creditBlock(record: ClientOpsRecord, facts: ClientFacts, count: number, who: string, today: string, extra: readonly string[] = []): PlanBlock {
  const sido = sidoOf(facts)
  const region: RegionType | null = regionTypeOf(sido || null)
  const sme = smeConfirmed(record)
  const tooBig = !sme && facts.employeeCount !== null && facts.employeeCount >= 300
  const needs = [need('회사 주소(수도권 · 지방 단가)', sido ? sido : ''), need('중소기업 확인서', sme ? '있음' : '')]
  const openPath = `/tools/employment/roster${q(record.id)}`
  const base = { key: 'credit' as const, label: '통합고용세액공제', needs, openPath, openLabel: '명부 진단에서 이어서' }
  if (tooBig) {
    return { ...base, state: 'need', headline: '직원 300명 이상 — 기업 규모(중소 · 중견)를 알아야 단가를 정해요', won: 0, laterWon: 0, amount: '', lines: [], assumptions: ['중소기업 확인서가 있으면 바로 계산'] }
  }
  // D-319 올해 뽑으면 올해 늘어난 인원 — 2026년부터는 1 · 2 · 3년 차 단가가 다르다
  const units = defaultTaxUnits(region ?? 'metro', 'sme', Number(today.slice(0, 4)))
  const prev = facts.employeeCount ?? 0
  const est = estimateTaxCredit({ region: region ?? 'metro', sizeType: 'sme', prevTotal: prev, curTotal: prev + count, prevYouth: 0, curYouth: count, unitYouth: units.youth, unitNormal: units.normal })
  const year1 = est.creditTotal ?? 0
  const [, y2, y3] = creditYears(units, est.incYouth ?? 0, est.incNormal ?? 0)
  const reform = units.table === 2026
  return {
    ...base,
    state: 'ok',
    headline: `${who} ${count}명 늘면 1년 차 약 ${man(year1)} 덜 냄`,
    won: year1,
    laterWon: y2 + y3,
    amount: `1년 차 약 ${man(year1)}`,
    lines: [
      `1명 ${man(units.youth * 10_000)}(${region === 'local' ? '지방' : '수도권'} 중소기업 · 청년 등${reform ? ' · 2026년 개편 1년 차' : ''}) × ${count}명 = 1년 차 약 ${man(year1)}`,
      reform
        ? `인원을 그대로 두면 2년 차 약 ${man(y2)} · 3년 차 약 ${man(y3)} — 3년 합계 약 ${man(year1 + y2 + y3)}`
        : `인원을 그대로 두면 2년 더 — 3년 합계 약 ${man(year1 + y2 + y3)}`,
      reform ? '★ 회사 전체 상시근로자 수가 늘어야 해요 — 줄면 준 만큼만 그해 공제에서 빠져요(2026년 개편 · 예전처럼 되돌려 내지 않음)' : '★ 회사 전체 상시근로자 수가 늘어야 해요 — 그사이 다른 직원이 나가면 줄어요',
      ...extra,
    ],
    assumptions: [
      reform ? '단가는 2026년 개편표(1 · 2 · 3년 차 · 명부 진단 화면과 같음) — 담당 세무사 확인' : '단가는 명부 진단 화면과 같은 참고값 — 귀속연도 법령표 · 담당 세무사 확인',
      ...(sme ? [] : ['중소기업 확인서가 없어 중소기업으로 보고 계산(★)']),
      ...(region ? [] : ['주소를 몰라 수도권 단가(더 낮은 쪽)로 계산']),
      '소비성 서비스업 등 제외 업종 · 최저한세 · 중복공제는 세무사 확인',
    ],
  }
}

/* ------------------------------------------------------------------ */
/* 연구소 — 연구개발비 세액공제                                            */
/* ------------------------------------------------------------------ */

const RESEARCHER_PAY = 40_000_000

function rndBlock(record: ClientOpsRecord, facts: ClientFacts, count: number): PlanBlock {
  const sme = smeConfirmed(record)
  const payroll = RESEARCHER_PAY * count
  const client: LabClient = {
    id: 'plan',
    name: facts.companyName,
    industry: facts.industryText,
    labType: '기업부설연구소',
    ceoName: '',
    address: facts.address,
    certifiedDate: '',
    researcherCount: count,
    labName: '',
    consultant: '',
    createdAt: '',
    businessType: facts.businessType === 'individual' ? '개인사업자' : '법인사업자',
    researchersPayrollTotal: payroll,
    rndMaterialCost: 0,
    rndOtherCost: 0,
    taxCreditCategory: '일반 R&D',
    ...(sme ? { taxCompanySize: '중소기업' as const } : {}),
  }
  const est = getTaxCreditEstimate(client)
  const early = facts.months !== null && facts.months < 36
  const labNeed = early ? 2 : 3
  const kind = count >= labNeed ? '기업부설연구소' : '연구개발전담부서'
  const needs = [need('사업자 구분(법인 · 개인)', facts.businessType === 'corporation' ? '법인' : facts.businessType === 'individual' ? '개인' : ''), need('업종', facts.industryText)]
  // D-244: 고른 연구원 수(n)로 연다 — 연구소 화면도 같은 인건비 · 같은 금액
  const base = { key: 'rnd' as const, label: '연구개발비 세액공제', needs, openPath: `${scenarioPath({ id: 'lab-two', module: 'labcare' }, record.id)}&n=${count}`, openLabel: '연구소 세액공제에서 이어서' }
  if (!est.available) return { ...base, state: 'need', headline: est.warnings[0] ?? '연구개발비를 알면 계산해요', won: 0, laterWon: 0, amount: '', lines: [], assumptions: [] }
  return {
    ...base,
    state: 'ok',
    headline: `연구원 ${count}명 인건비 ${man(payroll)} → ${est.taxType} 해마다 약 ${man(est.annual)} 덜 냄`,
    won: est.annual,
    laterWon: est.annual * 2,
    amount: `해마다 약 ${man(est.annual)}`,
    lines: [
      `공제율 ${est.rate}%(일반 R&D${est.sizeAssumed ? ' · ★ 중소기업으로 가정' : ''}) — 연구원 1명 연봉 ${man(RESEARCHER_PAY)}으로 계산`,
      `${count}명이면 ${kind} 기준(소기업 연구소는 ${labNeed}명${early ? ' — 창업 3년 안' : ''} · 전담부서는 1명 · 중기업 연구소는 5명)`,
      '연구소(전담부서) 인정 · 연구노트 · 연구개발비 구분경리가 있어야 받아요',
      ...(rndZoneNote(facts.address) ? [rndZoneNote(facts.address)] : []),
    ],
    assumptions: [...est.assumptions.slice(0, 2), '공제액은 그해 낼 세금을 넘을 수 없어요(★ 세무사 확인)', '연구원을 새로 뽑으면 통합고용세액공제도 따로 — 청년 채용 설계서에서 확인'],
  }
}

/* ------------------------------------------------------------------ */
/* 창업감면 — 판정기 그대로(감면율 · 기간 · 맞는지) · 금액은 계산하지 않음      */
/* ------------------------------------------------------------------ */

function startupBlock(record: ClientOpsRecord, facts: ClientFacts, today: string): PlanBlock {
  const needs = [
    need('설립일(창업일)', facts.establishedAt),
    need('대표 생년월일', facts.representativeBirth),
    need('회사 주소(권역)', startupRegion(facts.address).region ? facts.address : ''),
    need('업종', facts.industry ? facts.industryText || facts.industry : ''),
  ]
  const base = { key: 'startup' as const, label: '창업감면', won: 0, laterWon: 0, amount: '', needs, // 창업 형태를 이미 아는 회사(넘겨받음 · 법인전환 …)는 '새로 창업' 가정을 넣지 않고 연다 — 열기만 해도 답이 새로 창업한 것으로 바뀌었다
    openPath: startedAs(record, facts).said ? `/tools/startup-tax?client=${encodeURIComponent(record.id)}` : scenarioPath({ id: 'startup-new', module: 'startup-tax' }, record.id), openLabel: '창업감면 판정에서 이어서' }
  const core = needs.slice(0, 2).filter((n) => !n.ok)
  if (core.length) return { ...base, state: 'need', headline: `${josa(core.map((n) => n.label).join(' · '), '을/를')} 받으면 창업감면도 같이 판정해요`, lines: [], assumptions: [] }
  // D-1100 창업 형태는 판정기에서 고른 답 · 상황 질문의 대표 답 그대로 — 모르면 새로 창업한 회사로 보고(그렇게 봤다고 적는다)
  const saved = savedStartupFor(record).form
  const mine = saved?.startupForm && saved.startupForm !== 'unknown' ? saved : null
  const kind = mine?.startupForm || facts.startupSaid || ''
  const r = judge({ ...startupFormOf(facts, { startupForm: kind || 'brand_new' }), ...(mine?.startupForm ? { advanced: mine.advanced } : {}) }, new Date(`${today}T00:00:00`))
  if (r.notice) return { ...base, state: 'need', headline: r.notice, lines: [], assumptions: [] }
  const item = r.coreItems.find((i) => i.key === 'incomeTax')
  // 감면 기간 — 판정기와 같이 보수적으로 '창업한 해 + 4년'(최초 소득이 늦게 생겼으면 더 뒤까지)
  const from = Number((r.lineage.effectiveStartDate || facts.establishedAt).slice(0, 4))
  const to = from + 4
  // 법인전환인데 개인사업을 처음 연 날을 모른다 — 법인 설립일로 세면 기간이 길게 나온다
  const noStart = r.lineage.needsOriginalDate
  const left = to - Number(today.slice(0, 4)) + 1
  const off = r.overall === 'bad'
  return {
    ...base,
    state: 'ok',
    headline: `${VERDICT_LABEL[r.overall]} — ${r.oneLineConclusion}`,
    lines: [
      r.taxRate.line,
      ...(item?.reasons ?? r.keyReasons).slice(0, 2),
      // 감면을 받기 어려운 회사(대상 업종이 아님 · 감면율 0%)에 '올해 포함 n년 남음' 이라고 하지 않는다
      ...(off && left > 0 ? [] : [
        noStart
          ? '감면 기간: 개인사업을 처음 시작한 해부터 5년 — 개인 개업일을 알아야 셀 수 있어요(★ 확인)'
          : left > 0
          ? `감면 기간: ${from}~${to}년(창업한 해부터 5년으로 보수적으로) — 올해 포함 ${left}년 남음. ${startupCreditOverlap(facts.establishedAt) === 'excluded' ? '뽑은 해엔 통합고용세액공제와 큰 쪽을 골라요(2025년 이후 창업)' : '뽑은 해부터 남은 해까지 함께 챙겨요'}`
          : `감면 기간: 창업한 해부터 5년이면 ${to}년에 끝 — 최초 소득이 늦게 생겼으면 올해도 남았을 수 있어요(★ 확인)`,
      ]),
      ...r.alerts.slice(0, 1).map((a) => `★ ${a}`),
      ...(off ? [] : ['★ 감면 기간 중 직원이 늘어난 해에는 늘어난 만큼 더 감면받는 규정도 있어요(업종별 직원 수 기준) — 세무사 확인']),
    ],
    assumptions: [
      kind && kind !== 'brand_new' ? `창업 형태는 답하신 대로 — ${startedAs(record, facts).said || '판정기에서 고른 것'}` : '새로 창업한 회사(이어받지 않음)로 보고 판정 — 법인전환 · 사업 양수면 달라요(★)',
      '감면율 · 기간은 판정기 규칙 — 업종 · 권역 · 창업 형태에 따라 달라요(★ 세무사 확인)',
      '감면 금액은 그해 낼 세금을 알아야 해서 계산하지 않았어요 — 판정만',
    ],
  }
}

/* ------------------------------------------------------------------ */
/* 정책자금 — 가점 힌트(대출이라 합계에 넣지 않음)                           */
/* ------------------------------------------------------------------ */

function policyBlock(record: ClientOpsRecord, facts: ClientFacts, id: PlanId, today: string): PlanBlock {
  const { input, missing } = policyInputFromFacts(facts)
  const needs = [need('업종', facts.industryText), need('설립일(업력)', facts.establishedAt), need('매출', facts.revenue && !facts.revenue.estimated ? man(facts.revenue.won) : '')]
  const convert = id === 'corp-convert'
  const hiring = id !== 'lab-start' && !convert
  const youth = id === 'hire-youth' || id === 'startup-hire'
  const openPath = hiring ? scenarioPath({ id: 'policy-hiring', module: 'policy-funding' }, record.id) : `/tools/policy-funding/diagnosis${q(record.id)}`
  const base = { key: 'policy' as const, label: '정책자금', won: 0, laterWon: 0, amount: '', needs, openPath, openLabel: '정책자금 진단에서 이어서' }
  const core = missing.filter((m) => m !== '매출')
  if (core.length) return { ...base, state: 'need', headline: `${josa(core.join(' · '), '을/를')} 받으면 정책자금도 같이 봐요`, lines: [], assumptions: [] }
  // D-312 맞춤 추천 카드와 같은 근거(서류함) 위에 이 상황의 가정 — 연구소 상황은 가점에 연구소를 더한다
  const ev = policyEvidence(record, facts, today)
  // D-385 법인전환 — 법인으로 바꾼 뒤 신청(법인사업자 · 가점 '법인전환 기업')
  const bonus = [...new Set([...(ev.input.bonusItems ?? []), ...(input.bonusItems ?? []), convert ? ('법인전환 기업' as const) : ('기업부설연구소 보유' as const)])]
  const r = runDiagnosis({
    ...input,
    ...ev.input,
    purpose: '운전자금',
    ...(convert ? { businessType: '법인사업자' as const } : {}),
    ...(hiring ? { hiringPlan: '있음' as const, ...(youth ? { youthEmployment: '예정' as const } : {}) } : { bonusItems: bonus }),
  })
  const level = r.likelihoodLevel ?? r.headline?.level ?? '보통'
  return {
    ...base,
    state: 'ok',
    headline: `진행 가능성 ${level} · 추천 기관 ${r.topAgency}`,
    lines: [
      hiring ? `채용 계획${youth ? '(청년)' : ''}이 가점이에요 — 신청서에 채용 계획을 적어요` : convert ? '법인으로 바꾼 뒤 신청하면 가점(법인전환 기업)이에요 — 업력은 개인사업자 때부터 이어져요(★ 기관 확인)' : '연구소 인정 뒤 신청하면 가점이에요(기술 · R&D 자금도 열려요)',
      ...(r.headline?.reasons ?? []).slice(0, 1),
      r.nextAction,
    ].filter(Boolean),
    assumptions: ['정책자금은 갚는 돈(대출 · 보증)이라 위 합계에 넣지 않았어요', policyAssumption(ev)],
  }
}

/* ------------------------------------------------------------------ */
/* 추천 행동                                                             */
/* ------------------------------------------------------------------ */

function hiringActions(today: string, main: DiagnosisRow | null, count: number, policyOk: boolean, startup = false): PlanAction[] {
  const out: PlanAction[] = []
  if (main) {
    // '고용24(work24.go.kr)' · '고용24 / 1811-8447' → '고용24'
    const where = main.program.applyUrl.replace(/\(.*?\)/g, '').split(/\s*\/\s*|\s+/)[0]
    out.push({ id: 'apply', when: '뽑기 전', text: main.program.match.preApply ? `${where ? `${where}에서 ` : ''}${main.program.name} 참여신청` : `${main.program.name} 신청 요건 확인`, date: after(today, 3) })
  }
  out.push({ id: 'contract', when: '뽑을 때', text: '정규직 근로계약 · 최저임금 이상 · 4대보험 가입', date: after(today, 14) })
  const first = main?.program.rounds[0]
  if (main && first) out.push({ id: 'round1', when: `뽑고 ${first.month}개월 뒤`, text: `${main.program.name} ${first.label} 신청(${man(first.amount * count)})`, date: after(today, 14 + first.month * 30) })
  out.push(
    startup
      ? { id: 'tax', when: '결산 전', text: '세무사에게 창업감면 · 늘어난 인원 알리기 — 창업감면 · 통합고용세액공제 함께 검토', date: beforeClosing(today) }
      : { id: 'tax', when: '결산 전', text: '세무사에게 늘어난 인원 알리기 — 통합고용세액공제 신고', date: beforeClosing(today) },
  )
  if (policyOk) out.push({ id: 'policy', when: '이번 주', text: '정책자금 상담 — 채용 계획으로 가점', date: after(today, 7) })
  return out
}

function labActions(today: string, policyOk: boolean): PlanAction[] {
  return [
    { id: 'staff', when: '이번 주', text: '연구원 자격 확인 — 자연계 학사 이상(또는 학사 + 경력) · 연구 일만 하는 사람', date: after(today, 7) },
    { id: 'space', when: '이번 달', text: '독립된 연구 공간 — 칸막이 · 출입문 · 간판', date: after(today, 21) },
    { id: 'report', when: '공간 준비 뒤', text: '한국산업기술진흥협회(KOITA)에 연구소 · 전담부서 온라인 신고', date: after(today, 30) },
    { id: 'notes', when: '인정 뒤', text: '연구노트 · 연구개발비 구분경리 시작', date: after(today, 45) },
    { id: 'tax', when: '결산 전', text: '세무사에게 연구개발비 알리기 — 연구개발비 세액공제 신고', date: beforeClosing(today) },
    ...(policyOk ? [{ id: 'policy', when: '인정 뒤', text: '정책자금 상담 — 연구소 보유 가점', date: after(today, 45) }] : []),
  ]
}

/**
 * D-385 법인전환 — 개인 종합소득세 vs 법인(이익을 다 대표 급여로) 세금 · 세금 계산기 식 그대로(corpConvert).
 * 덜 내면 '1년에 덜 내는 세금' 에 더하고(사업소득이 같으면 3년), 더 내면 '아직' 이라고만.
 */
function convertBlock(record: ClientOpsRecord, facts: ClientFacts, today: string): PlanBlock {
  const income = businessIncomeOf(record, today)
  const needs = [need('사업소득(소득금액증명)', income > 0 ? man(income) : '')]
  const base = { key: 'convert' as const, label: '법인전환 세금', needs, openPath: scenarioPath(scenarioPreset('calc-t9-convert')!, record.id), openLabel: '세금 계산기 03에서 이어서' }
  const assumptions = ['세금만 비교 — 4대보험 · 법인 운영비(기장 · 등기) · 전환 비용(현물출자 · 사업양수도)은 뺐어요', '세금 계산기 01 · 03 · 05 식 그대로 · 세무사 확인']
  if (!(income > 0)) return { ...base, state: 'need', headline: '사업소득(소득금액증명)을 받으면 세금 차이를 바로 계산해요', won: 0, laterWon: 0, amount: '', lines: [], assumptions }
  const c = convertCompare(income)
  if (!c) return { ...base, state: 'need', headline: '사업소득으로 세금을 계산하지 못했어요 — 계산기에서 확인', won: 0, laterWon: 0, amount: '', lines: [], assumptions }
  const diligent = diligentLine(facts.revenue && !facts.revenue.estimated ? facts.revenue.won : 0, facts.industryText, formatWon)
  const lines = [
    `지금 개인 종합소득세 약 ${man(c.personal)} → 법인(이익을 다 대표 급여로 — 월 ${man(c.all.monthly)}) 약 ${man(c.all.total)}`,
    ...(c.keep.monthly !== c.all.monthly ? [`회사에 남겨 두면(대표 급여 월 ${man(c.keep.monthly)}) 올해 세금 약 ${man(c.keep.total)} — 남긴 돈은 나중에 배당세`] : []),
    ...(diligent ? [diligent] : []),
  ]
  if (c.saving <= 0) return { ...base, state: 'none', headline: '지금 사업소득이면 개인이 세금이 더 적어요 — 법인전환은 아직', won: 0, laterWon: 0, amount: '', lines, assumptions }
  // 맞춤 추천 카드와 같은 기준(CONVERT_MIN) — 차이가 작으면 법인 운영비(기장 · 등기)를 생각해 '아직'
  if (c.saving < CONVERT_MIN) return { ...base, state: 'none', headline: `1년 약 ${man(c.saving)} 차이 — 법인 운영비(기장 · 등기)를 생각하면 아직 작아요`, won: 0, laterWon: 0, amount: '', lines, assumptions }
  return { ...base, state: 'ok', headline: '법인으로 바꾸면 — 이익을 다 가져가도 세금이 줄어요', won: c.saving, laterWon: c.saving * 2, amount: `1년 약 ${man(c.saving)} 덜 냄`, lines, assumptions: [...assumptions, `사업소득 ${man(income)}이 3년 같다고 보고 3년 합계`] }
}

function convertActions(today: string, policyOk: boolean): PlanAction[] {
  return [
    { id: 'tax', when: '이번 주', text: '세무사와 전환 방식 정하기 — 현물출자 · 사업양수도(사업용 부동산이 있으면 양도세 이월과세 · 취득세 요건 검토)', date: after(today, 7) },
    { id: 'found', when: '이번 달', text: '법인 설립 — 자본금 · 정관(임원 퇴직금 규정 포함) · 대표 급여 정하기', date: after(today, 21) },
    { id: 'switch', when: '설립하면', text: '법인 사업자등록 · 개인사업자 폐업(날짜가 이어지게) — 거래처 · 통장 · 카드 단말기 · 인허가 명의 바꾸기', date: after(today, 30) },
    { id: 'staff', when: '설립하면', text: '직원 4대보험 · 진행 중인 고용지원금 명의 옮기기(승계 신청)', date: after(today, 35) },
    ...(policyOk ? [{ id: 'policy', when: '설립 뒤', text: '정책자금 상담 — 법인전환 기업 가점', date: after(today, 45) }] : []),
  ]
}

/* ------------------------------------------------------------------ */
/* D-980 직원 출산 · 육아휴직 — 회사가 받는 장려금 · 직원 급여(따로) · 진행 순서                */
/* ------------------------------------------------------------------ */

/** 맞는 날짜만(YYYY-MM-DD) — '2027-02-30' · 해를 치는 중의 '0202-…' 같은 값은 받지 않는다 */
const ymdOk = (v: string | undefined): v is string => {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const p = parseYMD(v)
  return !!p && p.y >= 1900 && ymdString(p) === v
}
const mdText = (ymd: string) => `${Number(ymd.slice(0, 4))}.${Number(ymd.slice(5, 7))}.${Number(ymd.slice(8, 10))}`

/** 휴직 시작 · 끝(마지막 날) · 개월 — 시작일을 모르면 오늘부터 한 달 뒤(주말이면 월요일)로 본다 · 개월은 1 ~ 지원 한도 */
function leaveOf(today: string, input?: { start?: string; months?: number }): NonNullable<SituationPlan['leave']> {
  const assumed = !ymdOk(input?.start)
  const start = assumed ? after(today, 30) : input!.start!
  const raw = Number(input?.months)
  const months = Number.isFinite(raw) && raw > 0 ? Math.min(Math.max(1, Math.round(raw)), CHILDCARE.leave.maxMonths) : 12
  return { start, end: periodEnd(start, months), months, assumed }
}

/**
 * 그 휴직을 지금 셀 수 있는지 — 표가 맞는 휴직인지(2026.1.1 이후 시작) · 신청기한(종료일에서 — 기한 표 `endWindow`)이 지났는지.
 * 마감(`…Last`)은 알리는 날(하루 앞) · 지났다(`…Gone`)는 n개월 되는 날이 지난 뒤에만.
 */
function leaveTiming(today: string, leave: NonNullable<SituationPlan['leave']>) {
  const gone = (exp: string) => !!exp && today > exp
  const duringExp = endWindowExpiresOn('parental_leave', leave.end, 'during')
  const restExp = endWindowExpiresOn('parental_leave', leave.end, 'rest')
  // D-1005 대체인력의 휴직 중 몫 · 업무분담은 휴직 끝난 날부터 12개월 — 복직 뒤 인수인계 1개월 몫만 그 1개월이 지난 날부터 12개월(늦은 쪽을 '마감' 으로 말하면 한 달 늦게 알린다)
  const repDuringExp = endWindowExpiresOn('replace_worker', leave.end)
  const repRestExp = endWindowExpiresOn('replace_worker', leave.end, 'rest')
  const shareExp = endWindowExpiresOn('work_share', leave.end)
  return {
    /** 2026년 전에 시작한 휴직 — 그해 기준(2025 특례 월 200만원 등)이라 이 표로 세지 않는다 */
    before: leave.start < CHILDCARE.appliesFrom,
    /** 이 표가 확인된 해 뒤에도 이어지는 휴직 — 그해 기준이 나오면 다시 */
    later: Number(leave.end.slice(0, 4)) > childcareFor(leave.start).knownYear,
    ended: leave.end < today,
    duringLast: duringExp ? dayBefore(duringExp) : '',
    restLast: restExp ? dayBefore(restExp) : '',
    /** 대체인력 휴직 중 몫 · 업무분담 마감(이른 쪽) */
    coverLast: [repDuringExp, shareExp].filter(Boolean).sort().map(dayBefore)[0] ?? '',
    /** 대체인력 복직 뒤 인수인계 1개월 몫 마감 */
    coverRestLast: repRestExp ? dayBefore(repRestExp) : '',
    /** 휴직 중 몫 · 업무분담은 지났고 인수인계 몫만 남음 */
    coverDuringGone: gone(repDuringExp) && gone(shareExp),
    duringGone: gone(duringExp),
    restGone: gone(restExp),
    coverGone: gone(repRestExp || repDuringExp) && gone(shareExp),
  }
}
type LeaveTiming = ReturnType<typeof leaveTiming>

/** 오늘 + 1일보다 앞이면 그날로(지난 날을 할 일 날짜로 심지 않는다) · 주말이면 월요일 */
const notPast = (today: string, date: string) => workday(date > today ? date : addDaysLocal(today, 1))

/**
 * 육아휴직 지원금(회사) — 휴직 중 3개월마다 몫 · 복직하고 n개월 뒤 나머지(rest).
 * 회차 날짜 · 금액은 회차 일정 탭과 같은 함수(D-982 `leaveRoundsOf` — 30일 · 2026년 전 판단은 이 설계서가 따로 한다).
 */
function parentalPays(leave: NonNullable<SituationPlan['leave']>, count: number): { date: string; won: number; label: string; rest: boolean }[] {
  const span = leaveSpan(leave.start, leave.end)
  if (!span) return []
  return leaveRoundsOf('parental_leave', span).map((r) => ({ date: r.date, won: r.amount * count, label: r.rest ? `복직 ${CHILDCARE.leave.afterMonths}개월 뒤` : `휴직 ${r.month}개월`, rest: r.rest }))
}

/** 직원 300명 이상이고 중소기업 확인이 없으면 — 우선지원대상기업인지부터(다른 상황과 같은 기준) */
const tooBigFor = (record: ClientOpsRecord, facts: ClientFacts) => !smeConfirmed(record) && facts.employeeCount !== null && facts.employeeCount >= 300

function childcareHold(base: Pick<PlanBlock, 'key' | 'label' | 'needs' | 'openPath' | 'openLabel'>, headline: string, lines: string[], state: BlockState = 'need'): PlanBlock {
  return { ...base, state, headline, won: 0, laterWon: 0, amount: '', lines, assumptions: ['금액은 규칙표 기준 1차 추정 — 지침 · 고용24 로 확인'] }
}

function parentalBlock(record: ClientOpsRecord, facts: ClientFacts, today: string, leave: NonNullable<SituationPlan['leave']>, count: number, t: LeaveTiming): PlanBlock {
  // D-1076 휴직을 시작한 날의 표 — 2027년에 시작하면 특례가 없고 남성 추가가 월 20만
  const rules = childcareFor(leave.start)
  const L = rules.leave
  const sme = smeConfirmed(record)
  const base = {
    key: 'parental' as const,
    label: '육아휴직 지원금(회사)',
    needs: [need('중소기업 확인서', sme ? '있음' : '')],
    openPath: scenarioPath({ id: 'emp-childcare', module: 'employment' }, record.id),
    openLabel: '채용 진단에서 이어서',
  }
  const deadline = `신청기한 — ${claimRuleOf('parental_leave')?.basis ?? ''}`
  if (tooBigFor(record, facts)) return childcareHold(base, `직원 300명 이상 — ${L.who}(중소기업 등)인지 알아야 해요(아니면 받지 못해요)`, [deadline])
  if (t.before) return childcareHold(base, '2026년 전에 시작한 휴직 — 그해 기준(특례 금액 등이 달라요)이라 이 한 장으로 세지 않아요', ['★ 이미 신청했는지 · 신청기한이 남았는지 — 채용 진단 · 고용24에서 확인', deadline])
  if (t.restGone) return childcareHold(base, `신청기한이 지났어요 — 나머지까지 ${mdText(t.restLast)}에 끝났어요`, [deadline], 'none')
  const pays = parentalPays(leave, count).filter((p) => (p.rest ? !t.restGone : !t.duringGone))
  const total = pays.reduce((a, p) => a + p.won, 0)
  const yearEnd = addMo(today, 12)
  // 이미 지난 회차(기한 안)는 '지금' 받을 수 있는 몫 — 1년 안에 든다
  const first = pays.filter((p) => p.date <= yearEnd).reduce((a, p) => a + p.won, 0)
  const during = pays.filter((p) => !p.rest).reduce((a, p) => a + p.won, 0)
  const restAt = pays.find((p) => p.rest)
  const rest = restAt?.won ?? 0
  const lines = [
    `${L.who}(중소기업 등) · 직원 ${count}명 × 월 ${man(L.monthly)} × ${leave.months}개월${t.duringGone ? ' — 휴직 중 몫은 기한이 지나 나머지만' : ''} — 최대 ${man(total)}`,
    t.duringGone
      ? `받는 때: 나머지 ${man(rest)} — 복직하고 ${L.afterMonths}개월 계속 일했으면(${restAt ? mdText(restAt.date) : ''}부터)`
      : `받는 때: 휴직 중 3개월마다 ${Math.round(L.duringShare * 100)}%(모두 ${man(during)})${rest > 0 && restAt ? ` · 나머지 ${man(rest)}은 복직하고 ${L.afterMonths}개월 계속 일하면(${mdText(restAt.date)} 무렵부터)` : ''}`,
    ...(L.special && !t.duringGone && leave.months >= L.special.months
      ? [`★ ${L.special.when} 첫 ${L.special.months}개월은 월 ${man(L.special.monthly)} — 그러면 최대 ${man(total + (L.special.monthly - L.monthly) * L.special.months * count)}(자녀 생년월일 확인) · ${L.special.blocks}`]
      : []),
    `★ ${maleBonusText(rules, leave.end, man)}`,
    `복직 뒤 육아기 근로시간 단축을 쓰면 단축 지원금 월 ${man(CHILDCARE.reduceMonthly)}(30일 이상)`,
    `신청 마감 — ${t.duringGone ? '' : `휴직 중 몫 ${mdText(t.duringLast)}까지 · `}나머지 ${mdText(t.restLast)}까지(${claimRuleOf('parental_leave')?.basis ?? ''})`,
  ]
  const assumptions = [
    ...(sme ? [] : [`${L.who}(중소기업 등)이라고 보고 계산 — ★ 중소기업 확인서 등으로 확인`]),
    `휴직 ${L.minDays}일 이상(출산전후휴가와 겹친 날 빼고) · 복직하고 ${L.afterMonths}개월 계속 고용 — 맞다고 보고 계산(★ 확인)`,
    `${rules.excluded}(★ 확인)`,
    ...(t.ended ? [`휴직이 이미 끝났어요(${mdText(leave.end)}) — 아직 신청하지 않았다고 보고 계산(★ 고용24 신청 내역 확인)`] : []),
    ...(t.later ? [`${rules.knownYear + 1}년 이후 몫은 그해 기준이 나오면 다시 — 지금은 ${rules.knownYear}년 기준으로 본 참고(★)`] : []),
    ...(leave.assumed ? ['휴직 시작일을 몰라 한 달 뒤로 보고 계산 — 정해지면 바꿔 주세요'] : []),
    '금액은 규칙표 기준 1차 추정 — 지침 · 고용24 로 확인',
  ]
  return {
    ...base,
    state: 'ok',
    headline: `직원 ${count}명 ${leave.months}개월 — ${t.duringGone ? '나머지 ' : ''}최대 ${man(total)}`,
    won: first,
    laterWon: total - first,
    amount: first < total ? `1년 안 ${man(first)} · 모두 최대 ${man(total)}` : `최대 ${man(total)}`,
    lines,
    assumptions,
  }
}

/**
 * 빈자리 — 대체인력 지원금 또는 업무분담 지원금(같은 휴직에는 하나) · 합계에 넣지 않는다.
 * 육아휴직 지원금과 함께 받는지는 대체인력만 고시 비고로 짐작할 수 있고 업무분담은 확인 못 함 — '더해져요' 라고 하지 않는다.
 */
function coverBlock(record: ClientOpsRecord, facts: ClientFacts, leave: NonNullable<SituationPlan['leave']>, count: number, t: LeaveTiming): PlanBlock {
  const rules = childcareFor(leave.start)
  const R = rules.replace
  const S = rules.share
  const size = facts.employeeCount
  const base = {
    key: 'cover' as const,
    label: '대체인력 또는 업무분담(회사)',
    needs: [need('직원 수', size === null ? '' : `${size}명`)],
    openPath: scenarioPath({ id: 'emp-childcare', module: 'employment' }, record.id),
    openLabel: '채용 진단에서 이어서',
  }
  const deadline = `신청기한 — 대체인력: ${claimRuleOf('replace_worker')?.basis ?? ''} · 업무분담: ${claimRuleOf('work_share')?.basis ?? ''}`
  if (tooBigFor(record, facts)) return childcareHold(base, `직원 300명 이상 — ${CHILDCARE.leave.who}(중소기업 등)인지 알아야 해요(아니면 받지 못해요)`, [deadline])
  if (t.before) return childcareHold(base, '2026년 전에 시작한 휴직 — 그해 기준(대체인력 금액 등이 달라요)이라 이 한 장으로 세지 않아요', ['★ 대체인력을 썼거나 동료가 나눠 맡았는지 · 신청기한이 남았는지 — 고용24에서 확인', deadline])
  if (t.coverGone) return childcareHold(base, `대체인력 · 업무분담 신청기한이 지났어요(${mdText(t.coverRestLast || t.coverLast)}까지였어요)`, [deadline], 'none')
  const small = size !== null && size < R.smallUnder
  const repMonthly = small ? R.small : R.large
  const shareMonthly = size === null ? S.large : size < S.smallUnder ? S.small : S.large
  // 대체인력은 인수인계(시작 전 2개월 · 육아휴직 복직 뒤 1개월)까지 — '최대' 는 그 달까지 센다(채용 진단 · 상황 예시의 1명 최대와 같은 셈)
  const handover = 3
  const rep = repMonthly * (leave.months + handover) * count
  const share = shareMonthly * leave.months * count
  const layoff = claimRuleOf('replace_worker')?.layoff
  const lines = [
    `대체인력: 월 최대 ${man(repMonthly)} × (휴직 ${leave.months}개월 + 인수인계 최대 ${handover}개월) × ${count}명 — 최대 ${man(rep)} · ${R.wageCap} · ${R.paid}`,
    `인수인계는 ${R.before} · ${R.after}까지 — 실제로 쓴 달만큼 · 출산전후휴가 기간을 대체해도 같은 금액(★ 확인)`,
    ...(layoff && layoff.kind === 'restricted' ? [`★ 감원 제한 — ${layoff.window}`] : []),
    `업무분담: 월 최대 ${man(shareMonthly)} × ${leave.months}개월 × ${count}명 — 최대 ${man(share)} · ${S.when}`,
    ...rules.noOverlap,
    ...(rules.leave.special ? [`★ ${rules.leave.special.blocks}`] : []),
    ...rules.unsure,
    t.coverDuringGone
      ? `휴직 중 몫 · 업무분담은 신청기한이 지났어요(${mdText(t.coverLast)}까지였어요) — 복직 뒤 인수인계 1개월 몫만 ${mdText(t.coverRestLast)}까지`
      : `신청 마감 — ${mdText(t.coverLast)}까지 · 복직 뒤 인수인계 1개월 몫은 ${mdText(t.coverRestLast)}까지(${claimRuleOf('replace_worker')?.basis ?? ''} · 업무분담: ${claimRuleOf('work_share')?.basis ?? ''})`,
  ]
  const assumptions = [
    ...(size === null ? [`직원 수를 몰라 ${R.smallUnder}인 이상 금액으로 계산 — ${R.smallUnder}인 미만이면 대체인력 월 ${man(R.small)} · 업무분담 월 ${man(S.small)}`] : []),
    R.sizeRule,
    S.sizeRule,
    '휴직 기간 내내 대체인력을 쓰거나 업무를 나눠 맡는다고 보고 계산 — 실제 쓴 달 · 준 임금 · 수당만큼만',
    ...(t.later ? [`${rules.knownYear + 1}년 이후 몫은 그해 기준이 나오면 다시 — 지금은 ${rules.knownYear}년 기준으로 본 참고(★)`] : []),
  ]
  return {
    ...base,
    state: 'ok',
    headline: `대체인력을 뽑으면 최대 ${man(rep)} · 동료가 나눠 맡으면 최대 ${man(share)} — 둘 중 하나 · 합계에 넣지 않았어요`,
    won: 0,
    laterWon: 0,
    amount: '',
    lines,
    assumptions,
  }
}

/** 직원이 받는 급여 — 직원 본인이 신청 · 회사 수령액이 아니다(합계 0) */
function workerBlock(record: ClientOpsRecord): PlanBlock {
  return {
    key: 'worker',
    label: '직원이 받는 급여',
    state: 'ok',
    headline: '직원 본인이 고용24에서 신청하는 급여 — 회사가 받는 돈에 넣지 않았어요',
    won: 0,
    laterWon: 0,
    amount: '',
    lines: [
      '출산전후휴가급여 — 출산 전후 휴가 동안(직원 신청)',
      '배우자 출산휴가 급여 — 남편 직원이 쓰는 휴가(직원 신청)',
      '육아휴직급여 — 휴직 기간 매달(직원 신청 · 금액은 직원 통상임금으로 정해져요)',
      '육아기 근로시간 단축급여 — 복직 뒤 줄인 시간만큼(직원 신청)',
    ],
    assumptions: ['금액은 직원의 통상임금 · 쓴 기간으로 정해져요 — 고용24 모의계산으로 직원과 함께 확인'],
    needs: [],
    openPath: scenarioPath({ id: 'emp-childcare', module: 'employment' }, record.id),
    openLabel: '채용 진단에서 이어서',
  }
}

function childcareActions(today: string, leave: NonNullable<SituationPlan['leave']>, count: number, t: LeaveTiming, hold: boolean): PlanAction[] {
  const L = CHILDCARE.leave
  // 2026년 전 휴직 · 300명 이상(우선지원대상 모름)은 확인부터 — 금액 · 신청 할 일을 심지 않는다
  if (t.before || hold) return [{ id: 'talk', when: '이번 주', text: t.before ? '그 휴직의 시작일 · 종료일 · 이미 신청했는지 확인 — 2026년 전에 시작한 휴직은 그해 기준으로 고용24 · 고용센터에서' : '우선지원대상기업(중소기업 등)인지 확인 — 중소기업 확인서', date: after(today, 7) }]
  const pays = parentalPays(leave, count)
  const first = pays[0]
  const restPay = pays.find((p) => p.rest)
  const started = leave.start <= today
  // 휴직이 곧이거나 이미 시작했으면 빈자리부터 — '이번 주' 확인이 빈자리보다 늦지 않게(같은 날까지 당긴다)
  const coverDate = notPast(today, addDaysLocal(leave.start, -30))
  const talkDate = after(today, 7) < coverDate ? after(today, 7) : coverDate
  const out: PlanAction[] = [
    { id: 'talk', when: '이번 주', text: t.ended ? '직원 휴직 · 복직 날짜와 이미 신청한 것 확인 — 고용24 신청 내역' : '직원과 출산 예정일 · 휴가 · 휴직 기간 · 복직 계획 확인 — ' + (childcareFor(leave.start).leave.special ? '자녀 생년월일(특례) · ' : '') + '배우자 휴직 여부도', date: talkDate },
  ]
  if (!t.coverGone) {
    out.push(
      t.ended
        ? { id: 'cover', when: '지금', text: t.coverDuringGone ? `복직 뒤 1개월 인수인계를 했는지 확인 — 했다면 그 한 달 몫 대체인력 지원금 신청(${mdText(t.coverRestLast)}까지)` : `휴직 동안 대체인력을 뽑았거나 동료가 업무를 나눠 맡았는지 확인 — 했다면 그 지원금도 신청(${mdText(t.coverLast)}까지)`, date: coverDate }
        : { id: 'cover', when: started ? '지금(휴직 중)' : '휴직 시작 전', text: `빈자리 정하기 — 대체인력 채용(${CHILDCARE.replace.before}부터 인정) 또는 동료 업무분담 수당(${childcareFor(leave.start).leave.special ? '특례를 받으면 대체인력은 안 돼요' : '둘 중 하나'})`, date: coverDate },
    )
  }
  if (first && !t.duringGone) {
    const late = first.date <= today
    out.push({
      id: 'apply1',
      when: late ? '지금' : `휴직 ${Math.min(3, leave.months)}개월 뒤`,
      text: late ? `육아휴직 지원금 신청 — 지난 회차부터 고용24(휴직 중 몫은 ${mdText(t.duringLast)}까지)` : `육아휴직 지원금 첫 신청 — 고용24(${man(first.won)})`,
      date: notPast(today, first.date),
    })
  }
  if (!t.ended) out.push({ id: 'back', when: '복직할 때', text: '복직 확인 · 육아기 근로시간 단축 희망 확인', date: notPast(today, addDaysLocal(leave.end, 1)) })
  if (restPay && !t.restGone) {
    out.push({
      id: 'rest',
      when: restPay.date <= today ? '지금' : `복직 ${L.afterMonths}개월 뒤`,
      text: `육아휴직 지원금 나머지 신청(${man(restPay.won)}) — ${mdText(t.restLast)}까지`,
      date: notPast(today, restPay.date),
    })
  }
  return out
}

/* ------------------------------------------------------------------ */

/**
 * 맞는지 — 상황 예시와 같은 기준. 채용이 붙은 상황(창업 5년 안 채용)은 둘 다 맞아야:
 * 창업 5년 안(설립일)이 먼저 — 모르거나 지났으면 그 까닭, 맞으면 채용 계획(대표 답)
 */
export function planFit(def: PlanDef, ctx: FitContext): ScenarioFit {
  const base = scenarioFit(scenarioPreset(def.preset)!, ctx)
  if (!def.hiring || base.kind === 'no' || base.kind === 'data') return base
  const hire = scenarioFit(scenarioPreset(def.hiring)!, ctx)
  return hire.kind === 'fit' ? { ...hire, why: `${base.why} · ${hire.why}` } : hire
}

/** '창업 5년 안 채용' 에만 붙는 세액공제 확인 — 두 제도를 같은 해에(D-336 창업일로) · 낼 세금보다 공제가 클 때 */
const startupCreditNotes = (establishedAt: string) => [
  startupCreditOverlapLine(establishedAt),
  '★ 창업 초기엔 낼 세금이 적어 공제를 다 못 쓸 수 있어요 — 남은 공제를 다음 해로 넘기는지(이월) 세무사 확인',
]

/** 상황 하나 · 사람 수 → 이 업체 숫자로 한 장 */
export function buildSituationPlan(id: PlanId, record: ClientOpsRecord, today: string, count?: number, ctx: FitContext = fitContext(record, today), leaveIn?: { start?: string; months?: number }): SituationPlan {
  const def = planDef(id)!
  const n = count && count > 0 ? Math.min(Math.floor(count), 50) : def.defaultCount
  const facts = clientFacts(record, new Date(`${today}T00:00:00`))
  const f = facts.industryText ? facts : { ...facts, industryText: ctx.industryText }
  const fit = planFit(def, ctx)
  const blocks: PlanBlock[] = []
  let actions: PlanAction[]
  const leave = id === 'childcare' ? leaveOf(today, leaveIn) : undefined
  if (id === 'childcare' && leave) {
    const t = leaveTiming(today, leave)
    blocks.push(parentalBlock(record, f, today, leave, n, t), coverBlock(record, f, leave, n, t), workerBlock(record))
    actions = childcareActions(today, leave, n, t, tooBigFor(record, f))
  } else if (id === 'corp-convert') {
    blocks.push(convertBlock(record, f, today))
    const pol = policyBlock(record, f, id, today)
    blocks.push(pol)
    actions = convertActions(today, pol.state === 'ok')
  } else if (id === 'lab-start') {
    blocks.push(rndBlock(record, f, n))
    const pol = policyBlock(record, f, id, today)
    blocks.push(pol)
    actions = labActions(today, pol.state === 'ok')
  } else {
    const startup = id === 'startup-hire'
    if (startup) blocks.push(startupBlock(record, f, today))
    const { block, main } = subsidyBlock(record, f, def.hiring ?? def.preset, n, today)
    const hw = HIRE_WHO[id] ?? { who: '청년' }
    blocks.push(block, creditBlock(record, f, n, hw.who, today, startup ? startupCreditNotes(f.establishedAt) : hw.note ? [hw.note] : []))
    const pol = policyBlock(record, f, id, today)
    blocks.push(pol)
    actions = hiringActions(today, main, n, pol.state === 'ok', startup)
  }
  const firstWon = blocks.reduce((s, b) => s + (b.state === 'ok' ? b.won : 0), 0)
  const keepWon = firstWon + blocks.reduce((s, b) => s + (b.state === 'ok' ? b.laterWon : 0), 0)
  const title = planTitle(id, n)
  const items = blocks
    .flatMap((b) => b.needs.filter((x) => !x.ok).map((x) => requestItemFor(x.label, `${title} 설계서`)))
    .filter((x): x is RequestItem => x !== null)
  return {
    id,
    title,
    count: n,
    when: def.when,
    fit,
    blocks,
    firstWon,
    keepWon,
    keepYears: id === 'childcare' ? 0 : 3,
    keepLabel: id === 'lab-start' ? '연구를 이어 가면' : id === 'corp-convert' ? '사업소득이 같으면' : id === 'childcare' ? '복직 뒤 나머지까지' : '인원을 그대로 두면',
    totalLabel: id === 'corp-convert' ? '1년에 덜 내는 세금' : id === 'childcare' ? '1년 안에 회사가 받을 수 있는 돈' : '1년 안에 받을 수 있는 돈',
    totalText: firstWon > 0 ? `약 ${man(firstWon)}` : '',
    actions,
    assumptions:
      id === 'childcare'
        ? ['규칙 계산 · 1차 추정 — 실제 금액은 지침 · 고용24 확인으로 정해져요', '지급을 보장하지 않아요', `기준: ${childcareSourceLine(leave?.start)}`]
        : ['규칙 계산 · 1차 추정 — 실제 금액은 공고 · 세무사 확인으로 정해져요', '선정 · 승인을 보장하지 않아요'],
    // 같은 자료는 requestMessage 가 하나로 묶는다
    request: items.length ? requestMessage(record, items) : '',
    ...(leave ? { leave } : {}),
  }
}

/** 고르는 판 — 상황마다 맞는지(맞음이 먼저 · 같으면 카탈로그 순서) */
export function situationChoices(record: ClientOpsRecord, today: string, usable: (module: string) => boolean = () => true): { def: PlanDef; fit: ScenarioFit }[] {
  const ctx = fitContext(record, today)
  const rank = { fit: 0, ask: 1, data: 2, no: 3 } as const
  // D-385 법인전환은 개인사업자에게만(법인에는 칩도 없다) · 절세 모듈이 쓰일 때
  const individual = clientFacts(record, new Date(`${today}T00:00:00`)).businessType === 'individual'
  return SITUATION_PLANS.filter((d) => (d.id === 'corp-convert' ? individual && usable('tax') : usable(d.id === 'lab-start' ? 'labcare' : 'employment')))
    .map((def, i) => ({ def, fit: planFit(def, ctx), i }))
    .sort((a, b) => rank[a.fit.kind] - rank[b.fit.kind] || a.i - b.i)
    .map(({ def, fit }) => ({ def, fit }))
}

/** '인원을 그대로 두면 3년 합계' · 해 수가 없는 상황(출산 · 육아 — 복직 뒤 나머지)은 '… 합계' */
export function keepText(plan: Pick<SituationPlan, 'keepLabel' | 'keepYears'>): string {
  return `${plan.keepLabel} ${plan.keepYears ? `${plan.keepYears}년 ` : ''}합계`
}

/** 한 장 글 — 업체에 붙이는 요약 · 카톡 · 인쇄에 같은 글(내부 메모 · 수수료 없음) */
export function planSummary(plan: SituationPlan, companyName: string): string {
  const lines = [`[상황별 설계서] ${companyName} — ${plan.title}`]
  if (plan.totalText) lines.push(`${plan.totalLabel} ${plan.totalText}(1차 추정)${plan.keepWon > plan.firstWon ? ` · ${keepText(plan)} 약 ${man(plan.keepWon)}` : ''}`)
  for (const b of plan.blocks) {
    lines.push('', `■ ${b.label} — ${b.headline}`)
    for (const l of b.lines) lines.push(`· ${l}`)
  }
  if (plan.actions.length) {
    lines.push('', '■ 이렇게 진행해요')
    plan.actions.forEach((a, i) => lines.push(`${i + 1}. [${a.when}] ${a.text}`))
  }
  lines.push('', ...plan.assumptions.map((a) => `※ ${a}`))
  return lines.join('\n')
}

/**
 * 업체 기록에 붙일 결과 한 줄(withToolResult 입력) — 고른 추천 행동은 할 일로(달력 · 오늘).
 * D-244: 앞서 붙인 설계서에 같은 날 · 같은 할 일이 이미 있으면 다시 걸지 않는다(예전엔 다시 붙이면 할 일이 두 배)
 */
export function planResultInput(plan: SituationPlan, companyName: string, actionIds: readonly string[], prior: readonly { toolKey: string; deadlines: readonly { date: string; title: string }[] }[] = []) {
  const had = new Set(prior.filter((r) => r.toolKey === 'situation-plan').flatMap((r) => r.deadlines.map((d) => `${d.date}|${d.title}`)))
  const deadlines: ToolDeadline[] = plan.actions
    .filter((a) => actionIds.includes(a.id))
    .map((a) => ({ date: a.date, title: a.text.split(' — ')[0], note: `${plan.title} 설계서 · ${a.when}`, todo: true as const }))
    .filter((d) => !had.has(`${d.date}|${d.title}`))
  return {
    toolKey: 'situation-plan',
    title: `상황별 설계서 · ${plan.title}`,
    verdict: plan.firstWon > 0 ? 'amount' : 'plan',
    verdictLabel: plan.totalText ? `${plan.id === 'corp-convert' ? '1년 덜 냄' : '1년 안'} ${plan.totalText}(1차 추정)` : '설계서',
    summary: planSummary(plan, companyName),
    data: { planId: plan.id, count: plan.count, firstWon: plan.firstWon, keepWon: plan.keepWon, ...(plan.leave ? { leave: { start: plan.leave.start, months: plan.leave.months } } : {}), blocks: plan.blocks.map((b) => ({ key: b.key, state: b.state, won: b.won, headline: b.headline })) },
    deadlines,
  }
}
