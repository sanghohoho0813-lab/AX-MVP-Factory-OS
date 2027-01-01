/**
 * 고용지원금 도구 — 특성화(characterization) 시험.
 *
 * 원본(고용지원금 매니저 Pro)의 표·계산식이 옮기는 동안 한 글자도 안 바뀌었는지 못 박는다.
 * 실행: npm run test:employment
 */
import { makeSimpleXlsx } from '../../../services/__tests__/xlsxFixture'
import origSubsidySrc from '../orig/SubsidyApp.jsx?raw'
import { BOSU_FLOOR_2026, bosuFloorFor, bosuFloorOn, DIAG_CATS, ELIG, EXCL, MIN_WAGE_2026, MIN_WAGE_MONTH_2026, minWageOn, STS } from '../lib/constants'
import { childcareFor } from '../lib/childcareRules'
import { isOldNote, OLD_NOTES } from '../lib/oldNotes'
import { COMPANY_DEFAULT_DOCS, DEFAULT_PROGRAMS, PROGRAM_CHECKLISTS, PROGRAM_ENABLED_DEFAULTS, PROGRAM_LIST, programForRegion, roundsMismatch, roundsSum, type Program } from '../lib/programs'
import { addMo, calcAgeDetailed, calcMilitaryLimit, fD, formatDday, getDdayFrom, parseJumin, toYMD, youthAgeAt, youthByYears } from '../lib/dates'
import { fMan, fProgramAmt, fmtBizNo, fmtPhone, clampMoney, clampRate } from '../lib/format'
import { wonOf } from '../../../lib/format'
import { YOUTH_JUMP_SMALL_EXCEPTIONS, buildAnswers, checkWage, diagnoseHiring, youthGate, type HiringAnswers } from '../lib/eligibility'
import { withholdingTax } from '../lib/withholdingTable'
import { youthRegionOf } from '../lib/youthRegion'
import { computePayroll, payRatesOn, pensionBaseLimits, RATE_LABELS, rateLabelsOn, RATES_2026, RATES_2027 } from '../lib/payroll'
import { buildRounds, coverRegisterRounds, coverSchedule, employeeRoundClaim, leaveRegisterRounds, leaveSchedule, roundDate, roundSchedule, sumReceived, sumRemaining } from '../lib/schedule'
import { HANDOVER_LABEL, coverMonthly, coverPayRead, coverRoundPlan, smallOf } from '../lib/coverRounds'
import { coverFormOf } from '../lib/coverRegister'
import { REST_LABEL, leaveRoundPlan, leaveSpan, spanMonths } from '../lib/leaveRounds'
import { periodEnd } from '../lib/dates'
import {
  EMP_STAGES,
  boardColumns,
  empNextDate,
  empNextDday,
  empReceived,
  empRemaining,
  empUrgency,
  normalizeStage,
  rollupByClient,
  summarizeEmployees,
  toEmpRecord,
  type EmpRecord,
} from '../lib/empRecords'
import { companyMetaOf, employeeRowData, matchOsClient, memosFromRow, osCompanyDefaults, osPickList, programsFromD91, regionOfAddress, toOrigCompany, toOrigEmployee, withBoxDocs } from '../orig/store'
import type { ClientOpsRecord } from '../../../types/clientOps'
import { simulate, simulationText } from '../lib/simulator'
import { HIRE_WINDOWS, enrollBadgeText, enrollSpanText, enrollWindowOf, fullMonthsSince, hireWindowBlocks, hireWindowOf, notEnrolledYet } from '../lib/hireWindow'
import { CLAIM_RULES, CLAIM_RULES_CHECKED_ON, claimDeadlineOf, claimWindowFor, endWindowExpiresOn, firstClaimDeadlineOf, layoffRuleOf, noLayoffRule, restAfterLeaving, sourceLine } from '../lib/claimRules'
import { UNCLAIMED_STATUS, claimableQuarters, findUnclaimed, unclaimedAskText, unclaimedCardLine, unclaimedDeadlines, unclaimedEstimate, unclaimedForRecord, unclaimedSummary } from '../lib/unclaimed'
import { roundDeadlines, leaveBackDay, leaveReturnDeadline, leftRestOf } from '../lib/toolDeadlines'
import { buildRetirePlan, companyRetireOf, reachAgeDate, retireCardLine, retireConsultDeadline, retireForRecord, retirePrepText, unclaimedRetireAge } from '../lib/retirePlan'
import { retireAgeOf, retireTypeOf } from '../../../services/workRules'
import { maskStaff } from '../../../services/aiAssist/builders'
import { notYetRegistered, youthEmployeeRecord, youthEnrollDeadlines, youthEnrollItems } from '../lib/rosterEnroll'
import { agencyAutoComment, agencyDocRequestText, agencyReportData, agencySummaryText, commissionSummary, companyRanking, companyRiskRanking, ddayAlerts, emptyCompanyMeta, monthlyReceived, pendingPayments, programPipeline } from '../lib/companyMeta'
import { buildImportPreview, makeCompanyFinder, mergeImportedCompany, normCoName, parseBulkPaste, parseMoneyCell, xlAutoMap, xlBizNoCheck, xlDetectHeader, xlNormDate } from '../lib/excelImport'
import { escDeep, escHtml } from '../lib/htmlEscape'
import { birthFromCell, looksLikeRrn, safeBizNo } from '../lib/privacy'
import { normBirthCell } from '../lib/birthCell'
import { latestEmploymentRoster } from '../../../services/toolResultGroups'
import {
  analyzeRoster,
  buildCopyText,
  classifyEmployee,
  CONFIDENCE_META,
  creditYears,
  defaultTaxUnits,
  deriveFromRRN,
  EMP_DOC_CHECKLIST,
  estimateSubsidyTotal,
  estimateTaxCredit,
  LEVELS,
  maskRRN,
  parseRosterFile,
  parseRosterText,
  ROSTER_FIELDS,
  rosterStaleness,
  SUBSIDY_DEFS,
  SUBSIDY_ESTIMATE_NOTE,
  SUBSIDY_MAX_PER_PERSON,
  TAX_CHECKLIST,
  textToGrid,
  detectRoster,
  extractEmployees,
  headcountTaxCredit,
  headText,
  idCellKind,
  normDate,
  parseRosterTable,
  rosterHeadcount,
  type RosterEmployee,
} from '../lib/payrollDiagnosis'
import { makeXls } from '../../../services/__tests__/officeFixtures'

let passed = 0
let failed = 0
function check(name: string, cond: boolean, detail?: string) {
  if (cond) passed += 1
  else {
    failed += 1
    console.error(`FAIL: ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

// ── 상수 ────────────────────────────────────────────────
check('최저임금 2026', MIN_WAGE_2026 === 10320 && MIN_WAGE_MONTH_2026 === 2156880 && BOSU_FLOOR_2026 === 1240000)
check('ELIG 11 · EXCL 5 — D-1091 지침에 없는 기타 장관 인정(e10)은 목록에서 빠짐', ELIG.length === 11 && EXCL.length === 5 && !ELIG.some((e) => e.id === 'e10'))
check('ELIG 첫·끝', ELIG[0].id === 'e1' && ELIG[0].label === '실업 4개월 이상' && ELIG[10].id === 'e12' && ELIG[10].from === '2027-01-01')
check('EXCL x3', EXCL[2].label === '외국인이 아닐 것' && EXCL[2].desc === '외국인 제외(F-2,F-5,F-6 예외)')
check('STS 7단계 순서', STS.map((s) => s.key).join(',') === 'preparing,submitted,reviewing,approved,inprogress,completed,resigned')
check('DIAG_CATS 6', DIAG_CATS.length === 6 && DIAG_CATS[4].label === '취업취약계층(프로그램 이수)')

// ── 규칙표 ──────────────────────────────────────────────
const EXPECTED_PROGRAMS: [string, number][] = [
  ['youth_jump', 7200000],
  ['work_exp', 1400000],
  ['saeil_women', 4000000],
  ['emp_promo', 7200000],
  ['senior_intern', 5500000],
  ['disabled_emp', 5400000],
  ['regular_convert', 7200000],
  ['senior_continue', 10800000], // D-334 2026 — 수도권 월 30만 · 최대 3년
  ['worklife45', 7200000],
  ['parental_leave', 3600000],
  ['parental_reduce', 3600000],
  ['replace_worker', 21000000],
  ['work_share', 600000], // D-981 한 달 예시 그대로(총액을 올리면 원본 화면이 등록 직원 예상액을 바꿔 센다)
  ['emp_retention', 6000000],
  ['job_sharing', 7200000],
]
check('DEFAULT_PROGRAMS 15개', Object.keys(DEFAULT_PROGRAMS).length === 15 && PROGRAM_LIST.length === 15, String(Object.keys(DEFAULT_PROGRAMS).length))
check(
  'DEFAULT_PROGRAMS id·순서·totalAmount',
  EXPECTED_PROGRAMS.every(([id, amt], i) => PROGRAM_LIST[i]?.id === id && PROGRAM_LIST[i]?.totalAmount === amt),
  PROGRAM_LIST.map((p) => `${p.id}:${p.totalAmount}`).join(' '),
)
check('youth_jump 회차 합 = totalAmount', DEFAULT_PROGRAMS.youth_jump.rounds.reduce((s, r) => s + r.amount, 0) === 7200000)
check('youth_jump 회차 라벨', DEFAULT_PROGRAMS.youth_jump.rounds.map((r) => r.label).join('|') === '1차(6개월)|2차(9개월)|3차(12개월)')
check('youth_jump match', (() => {
  const m = DEFAULT_PROGRAMS.youth_jump.match
  return m.cats[0] === '청년' && m.ageMin === 15 && m.ageMax === 34 && m.milExtend === true && m.preApply === true && m.regionSensitive === true && m.bosuFloor === true
})())
check('regular_convert companyMax 30', DEFAULT_PROGRAMS.regular_convert.match.companyMax === 30 && DEFAULT_PROGRAMS.regular_convert.match.empTypes.join() === '계약직')
check('worklife45 companyMin 20', DEFAULT_PROGRAMS.worklife45.match.companyMin === 20)
check('senior_continue ageMin 55 · 인원 상한 없음(우선지원대상 · 중견 — D-334)', DEFAULT_PROGRAMS.senior_continue.match.ageMin === 55 && DEFAULT_PROGRAMS.senior_continue.match.companyMax === null)
check('saeil_women gender female · special 경력단절', DEFAULT_PROGRAMS.saeil_women.match.gender === 'female' && DEFAULT_PROGRAMS.saeil_women.match.special?.[0] === '경력단절')
check('senior_intern 5회차 · 마지막 36개월', DEFAULT_PROGRAMS.senior_intern.rounds.length === 5 && DEFAULT_PROGRAMS.senior_intern.rounds[4].month === 36)
check('youth_jump note 원문', DEFAULT_PROGRAMS.youth_jump.note.startsWith('수도권: 기업 720만(취업애로요건 필수). 비수도권(강화·옹진·가평·연천 포함): 기업 720만+청년 근속인센티브 480~720만(2026년 채용분).'))
check('PROGRAM_CHECKLISTS 15개 · youth_jump 6항목', Object.keys(PROGRAM_CHECKLISTS).length === 15 && PROGRAM_CHECKLISTS.youth_jump.length === 6 && PROGRAM_CHECKLISTS.replace_worker.length === 8)
check('PROGRAM_ENABLED_DEFAULTS', Object.keys(PROGRAM_ENABLED_DEFAULTS).join() === 'youth_jump' && PROGRAM_ENABLED_DEFAULTS.youth_jump === true)
check('COMPANY_DEFAULT_DOCS 5묶음', COMPANY_DEFAULT_DOCS.length === 5 && COMPANY_DEFAULT_DOCS[1].docs.length === 3)

// ── 날짜 ────────────────────────────────────────────────
check('addMo 6개월', addMo('2026-01-15', 6) === '2026-07-15', addMo('2026-01-15', 6))
check('addMo 12개월', addMo('2026-01-15', 12) === '2027-01-15', addMo('2026-01-15', 12))
check('addMo 빈값', addMo('', 6) === '')
check('getDday 5일 전', getDdayFrom('2026-07-15', new Date('2026-07-10T00:00:00')) === 5)
check('getDday 당일', getDdayFrom('2026-07-15', new Date('2026-07-15T12:00:00')) === 0)
check('getDday 지남', getDdayFrom('2026-07-15', new Date('2026-07-18T00:00:00')) === -3)
check('getDday null', getDdayFrom('', new Date()) === null)
check('formatDday', formatDday(5) === 'D-5' && formatDday(0) === 'D-Day' && formatDday(-3) === 'D+3' && formatDday(null) === '')
check('calcAgeDetailed', (() => {
  const d = calcAgeDetailed('1991-01-15', '2026-06-01')
  return !!d && d.years === 35 && d.months === 4 && d.totalMonths === 424
})())
// D-136: 상한은 '만 34세 11개월(35번째 생일 전날)' + 복무 개월 · 최대 만 39세 11개월
check('calcMilitaryLimit 18개월', (() => {
  const m = calcMilitaryLimit(18)
  return m.maxTotalMonths === 34 * 12 + 11 + 18 && m.extMonths === 18 && m.maxYears === 35 && m.maxRemainMonths === 6 && m.isBorderline === true
})(), JSON.stringify(calcMilitaryLimit(18)))
check('calcMilitaryLimit 상한 만 39세 11개월', calcMilitaryLimit(100).maxTotalMonths === 39 * 12 + 11 && calcMilitaryLimit(100).extMonths === 72 && calcMilitaryLimit(100).maxYears === 39, JSON.stringify(calcMilitaryLimit(100)))
check('calcMilitaryLimit 0', calcMilitaryLimit(0).maxTotalMonths === 34 * 12 + 11 && calcMilitaryLimit(0).isBorderline === false)
check('parseJumin 9501011', (() => {
  const p = parseJumin('9501011')
  return !!p && p.birthDate === '1995-01-01' && p.gender === 'male' && p.year === 1995
})())
check('parseJumin 0203154 → 2002 여', (() => {
  const p = parseJumin('020315-4')
  return !!p && p.birthDate === '2002-03-15' && p.gender === 'female'
})())

// ── 표시 ────────────────────────────────────────────────
check('fMan', fMan(7200000) === '720만 원' && fMan(9500) === '9,500원')
check('fProgramAmt 월형', fProgramAmt(DEFAULT_PROGRAMS.replace_worker) === '월 최대 140만 원')
check('fProgramAmt 총액형', fProgramAmt(DEFAULT_PROGRAMS.youth_jump) === '1인당 최대 720만 원')
check('fmtBizNo', fmtBizNo('1234567890') === '123-45-67890')
check('fmtPhone 휴대폰', fmtPhone('01012345678') === '010-1234-5678')
check('fmtPhone 서울', fmtPhone('0212345678') === '02-1234-5678')
check('clampMoney', clampMoney(-5) === 0 && clampMoney(1e11) === 1e10 && clampMoney('abc') === 0)
check('clampRate', clampRate(150) === 100 && clampRate(33) === 33)

// ── checkWage ───────────────────────────────────────────
check('checkWage 40h', (() => {
  const w = checkWage(3000000, 40, '2026-12-31')
  return !!w && w.monthlyHours === 209 && w.hourlyWage === 14354 && w.minMonthly === 2156880 && w.isAboveMin && w.isAboveFloor && w.gap === 14354 - 10320
})())
check('checkWage 20h', (() => {
  const w = checkWage(1500000, 20, '2026-12-31')
  return !!w && w.monthlyHours === 104 && w.hourlyWage === 14423 && w.minMonthly === 1073280 && w.isAboveMin
})())
check('checkWage 0', checkWage(0, 40) === null)
// D-1076 해가 바뀌면 그해 최저임금 · 지원 제외 보수로 — 지난해 급여는 지난해 값 그대로
check('D-1076 최저임금 날짜로 — 2026.12.31 10,320원 · 2027.1.1 10,700원(월 2,236,300) · 2025년은 가장 앞 줄 · 모르는 뒷해는 가장 새 줄',
  minWageOn('2026-12-31').hourly === 10320 && minWageOn('2027-01-01').hourly === 10700 && minWageOn('2027-01-01').monthly === 2236300 && minWageOn('2025-05-01').year === 2026 && minWageOn('2029-01-01').year === 2027)
check('D-1076 작년 최저임금 그대로인 월급(2,156,880원)은 1월 1일부터 미달 — 새 기준 월 2,236,300원',
  checkWage(2156880, 40, '2026-12-31')!.isAboveMin && !checkWage(2156880, 40, '2027-01-01')!.isAboveMin && checkWage(2236300, 40, '2027-01-01')!.isAboveMin && checkWage(2156880, 40, '2027-01-01')!.minMonthly === 2236300 && checkWage(2156880, 40, '2027-01-01')!.year === 2027)
check('D-1076 지원 제외 보수 — 2027년 126만 · 고용촉진은 고용한 날로 · 계속고용은 아직 124만',
  bosuFloorOn('2026-12-31') === 1240000 && bosuFloorOn('2027-01-01') === 1260000 && bosuFloorFor('emp_promo', '2026-11-01', '2027-03-01') === 1240000 && bosuFloorFor('emp_promo', '2027-01-02', '2027-03-01') === 1260000 && bosuFloorFor('senior_continue', '2027-01-02', '2027-03-01') === 1240000 && bosuFloorFor('regular_convert', '2025-01-02', '2027-03-01') === 1260000)

// ── computePayroll ──────────────────────────────────────
// D-136: 2026 요율 (국민연금 4.75% · 상한 637만 · 하한 40만 · 건강 3.595% · 장기요양 13.14% · 고용안정 0.25%)
// D-331 국민연금 기준소득월액 상한은 7월에 바뀐다 — 월 800만 대표: 2026-06 은 637만 × 4.75% = 302,575 · 2026-10 은 659만 × 4.75% = 313,025
check('D-331 국민연금 상한 날짜로 — 6월 637만 · 7월부터 659만', computePayroll(8000000, 40, 1, '2026-06-30')!.pension_ee === 302575 && computePayroll(8000000, 40, 1, '2026-10-29')!.pension_ee === 313025 && pensionBaseLimits('2026-07-01').floor === 410000, JSON.stringify([computePayroll(8000000, 40, 1, '2026-06-30')?.pension_ee, computePayroll(8000000, 40, 1, '2026-10-29')?.pension_ee]))
check('computePayroll 2026 요율 한 묶음', RATES_2026.pensionEach === 0.0475 && RATES_2026.pensionBaseCap === 6590000 && RATES_2026.pensionBaseFloor === 410000 && RATES_2026.healthEach === 0.03595 && RATES_2026.careOfHealth === 0.1314 && RATES_2026.employEach === 0.009 && RATES_2026.employStabilityEr === 0.0025 && RATES_2026.injuryEr === 0.0143)
check('computePayroll 표시 글자도 같은 숫자', RATE_LABELS.pension === '4.75%' && RATE_LABELS.health === '3.595%' && RATE_LABELS.care === '건보×13.14%' && RATE_LABELS.injury.includes('★확인') && RATE_LABELS.note.includes('★') && RATE_LABELS.incomeTax.includes('간이세액표'), JSON.stringify(RATE_LABELS))
check('computePayroll 300만/40h/부양1', (() => {
  const r = computePayroll(3000000, 40, 1, '2026-12-25')
  if (!r) return false
  const monthly = 3000000
  const pension = Math.round(3000000 * 0.0475)
  const health = Math.round(monthly * 0.03595)
  const care = Math.round(health * 0.1314)
  const employ = Math.round(monthly * 0.009)
  const stab = Math.round(monthly * 0.0025)
  const injury = Math.round(monthly * 0.0143)
  // D-1091 근로소득 간이세액표(별표 2) 300만 원 · 가족 1명 칸 = 74,350원 · 지방소득세 10%(10원 미만 버림)
  const incomeTax = 74350
  return (
    r.pension_ee === pension &&
    r.pension_ee === 142500 &&
    r.health_ee === health &&
    r.health_ee === 107850 &&
    r.care_ee === care &&
    r.employ_ee === employ &&
    r.total4_ee === pension + health + care + employ &&
    r.pension_er === pension &&
    r.employStab_er === stab &&
    r.employStab_er === 7500 &&
    r.injury_er === injury &&
    r.total4_er === pension + health + care + employ + stab + injury &&
    r.incomeTax === incomeTax &&
    r.localTax === 7430 &&
    r.netPay === monthly - r.total4_ee - r.incomeTax - r.localTax &&
    r.totalEmployerCost === monthly + r.total4_er &&
    r.hourlyWage === 14354 &&
    r.isAboveMin
  )
})(), JSON.stringify(computePayroll(3000000, 40, 1, '2026-12-25')))
check('computePayroll 소득세: 예전 식(연금·특별공제 빠짐)보다 낮다 · 0 보다 크다', (() => {
  const r = computePayroll(3000000, 40, 1, '2026-12-25')
  return !!r && r.incomeTax > 0 && r.incomeTax < 131458
})(), String(computePayroll(3000000, 40, 1, '2026-12-25')?.incomeTax))
check('computePayroll 연금 상한 637만(2026년 6월까지)', (() => {
  const r = computePayroll(8000000, 40, 1, '2026-06-30')
  return !!r && r.pension_ee === Math.round(6370000 * 0.0475)
})())
check('computePayroll 연금 하한 40만(2026년 6월까지) · 41만(7월부터)', (() => {
  const r = computePayroll(300000, 15, 1, '2026-06-30')
  const r2 = computePayroll(300000, 15, 1, '2026-10-29')
  return !!r && r.pension_ee === Math.round(400000 * 0.0475) && !!r2 && r2.pension_ee === Math.round(410000 * 0.0475)
})())
check('computePayroll 저소득 → 소득세 0', (() => {
  const r = computePayroll(400000, 40, 1, '2026-12-25')
  return !!r && r.incomeTax === 0 && r.localTax === 0
})())
check('computePayroll 음수 급여 → 0 으로 보고 계산 안 함', computePayroll(-3000000, 40, 1) === null)
check('D-1091 간이세액표 — 공식 표와 같은 칸(200 · 250 · 400 · 500 · 600 · 998만 원 · 가족 1 · 2 · 3 · 11명) · 1,000원 미만은 0원', [
  [2000000, [19520, 14750, 6600, 0]],
  [2500000, [35600, 28600, 16530, 0]],
  [4000000, [195960, 167950, 109590, 23070]],
  [5000000, [335470, 306710, 237850, 87850]],
  [6000000, [505900, 466060, 395720, 245720]],
  [9980000, [1503990, 1428170, 1198650, 958650]],
  [770000, [0, 0, 0, 0]],
].every(([m, row]) => [1, 2, 3, 11].every((k, i) => withholdingTax(m as number, k) === (row as number[])[i])))
// 646줄 × 가족 11명 = 7,106칸을 더한 값(2027-01-01 공식 PDF 에서 더함) — 한 칸이라도 다르면 어긋난다
check('D-1091 간이세액표 — 77만 ~ 1,000만 원 모든 칸의 합이 공식 표와 같음(가족 수마다)', (() => {
  const want = [238690390, 222388570, 183458840, 174949870, 166716450, 158756930, 151054880, 143602130, 136386430, 129421250, 122706920]
  const starts: number[] = []
  for (let m = 770000; m < 1500000; m += 5000) starts.push(m)
  for (let m = 1500000; m < 3000000; m += 10000) starts.push(m)
  for (let m = 3000000; m < 10000000; m += 20000) starts.push(m)
  return starts.length === 646 && want.every((w, i) => starts.reduce((a, m) => a + withholdingTax(m, i + 1), 0) === w)
})())
check('D-1091 간이세액표 — 1,000만 원 · 넘는 몫(1,200만 · 1,400만) · 가족 12명 이상 · 이상한 값', withholdingTax(10000000, 1) === 1507400 && withholdingTax(10000000, 11) === 960840 && withholdingTax(12000000, 1) === 1507400 + 686000 + 25000 && withholdingTax(14000000, 1) === 1507400 + 1372000 + 25000 && withholdingTax(5000000, 12) === 87850 - (106600 - 87850) && withholdingTax(-1, 1) === 0 && withholdingTax(Number.NaN, 1) === 0)
check('D-1091 12월분을 1월에 줄 때 — 작년 요율(국민연금 4.75% · 고용보험 0.9% · 최저임금 10,320원) · 1월분은 새 요율', (() => {
  const dec = computePayroll(3000000, 40, 1, '2026-12-31')!
  const jan = computePayroll(3000000, 40, 1, '2027-01-05')!
  return dec.pension_ee === 142500 && jan.pension_ee === 150000 && dec.employ_ee === 27000 && jan.employ_ee === 30000 && dec.minMonthly === 2156880 && jan.minMonthly === 2236300 && dec.incomeTax === jan.incomeTax
})())
check('computePayroll 0 → null', computePayroll(0, 40, 1) === null)
// D-1076 2027년 요율 — 연금 5.0% · 건강 3.595%(그대로) · 요양 건보의 13.9% · 고용 1.0% · 산재 평균 1.47%
check('D-1076 300만 · 2027년 1월 급여 — 연금 150,000 · 건강 107,850 · 요양 14,991 · 고용 30,000 = 302,841(2026년보다 11,320원 더) · 사업주 354,441', (() => {
  const a = computePayroll(3000000, 40, 1, '2026-12-25')!
  const b = computePayroll(3000000, 40, 1, '2027-01-25')!
  return b.pension_ee === 150000 && b.health_ee === 107850 && b.care_ee === 14991 && b.employ_ee === 30000 && b.total4_ee === 302841 && b.total4_ee - a.total4_ee === 11320 && b.total4_er === 354441 && b.minMonthly === 2236300 && b.netPay < a.netPay
})(), JSON.stringify([computePayroll(3000000, 40, 1, '2026-12-25'), computePayroll(3000000, 40, 1, '2027-01-25')]))
check('D-1076 요율 글자도 그해 것 — 2026년 4.75% · 2027년 5% · 건보×13.9%', payRatesOn('2026-12-31') === RATES_2026 && payRatesOn('2027-01-01') === RATES_2027 && rateLabelsOn('2026-12-31').pension === '4.75%' && /^5(\.0)?%$/.test(rateLabelsOn('2027-01-01').pension) && rateLabelsOn('2027-01-01').care.includes('13.9'), JSON.stringify(rateLabelsOn('2027-01-01')))

// ── diagnoseHiring ──────────────────────────────────────
const BASE_ANSWERS: HiringAnswers = {
  situation: 'new',
  cats: ['청년'],
  specials: [],
  age: 29,
  gender: 'male',
  milMonths: 0,
  region: '비수도권',
  companySize: 10,
  empType: '정규직',
  preApply: true,
  noLayoff: true,
  aboveFloor: true,
  youthEligible: true,
}
function rowOf(rows: ReturnType<typeof diagnoseHiring>, id: string) {
  return rows.find((r) => r.program.id === id)
}

{
  const rows = diagnoseHiring(BASE_ANSWERS, PROGRAM_LIST)
  const yj = rowOf(rows, 'youth_jump')
  check('청년 정규직 비수도권 → youth_jump recommend', !!yj && yj.status === 'recommend' && yj.score === 75, JSON.stringify(yj && { s: yj.status, sc: yj.score, r: yj.reasons }))
  check('  reasons 원문', !!yj && yj.reasons.join('|') === '대상 유형 일치|나이 요건 충족|비수도권: 기업+청년 합산 가능')
  check('  정렬: recommend 가 맨 앞', rows[0].status === 'recommend' && rows[0].program.id === 'youth_jump')
  check('  work_exp 는 인턴 요건으로 maybe', rowOf(rows, 'work_exp')?.status === 'maybe' && rowOf(rows, 'work_exp')?.blockers.join() === '채용형태(인턴) 요건')
  check('  육아 제도는 exclude', rowOf(rows, 'parental_leave')?.status === 'exclude')
}
{
  const rows = diagnoseHiring({ ...BASE_ANSWERS, region: '수도권', youthEligible: false }, PROGRAM_LIST, '2026-12-25')
  const yj = rowOf(rows, 'youth_jump')
  check('수도권 청년 취업애로 미해당 → blocker', !!yj && yj.status === 'maybe' && yj.blockers.indexOf('수도권은 취업애로요건 필수') >= 0 && yj.score === 63)
}
{
  const rows = diagnoseHiring({ ...BASE_ANSWERS, cats: ['고령자'], age: 62 }, PROGRAM_LIST)
  check('60세 → senior_intern recommend', rowOf(rows, 'senior_intern')?.status === 'recommend' && rowOf(rows, 'senior_intern')?.score === 63)
  // D-334 새로 뽑는 사람은 계속고용 대상이 아님(정년에 이른 기존 직원만) — 계속 고용(retain)이면 recommend
  check('62세 새 채용 → senior_continue 는 대상 아님(D-334)', rowOf(rows, 'senior_continue')?.status === 'exclude' && /새로 뽑는 사람은 대상 아님/.test(rowOf(rows, 'senior_continue')?.blockers[0] ?? ''))
  check('62세 계속 고용 → senior_continue recommend', rowOf(diagnoseHiring({ ...BASE_ANSWERS, situation: 'retain', cats: ['고령자'], age: 62 }, PROGRAM_LIST), 'senior_continue')?.status === 'recommend')
  check('60세 → youth_jump 나이 미충족 exclude', rowOf(rows, 'youth_jump')?.status === 'exclude' && rowOf(rows, 'youth_jump')?.blockers.indexOf('나이 요건 미충족') >= 0)
}
{
  const answers = buildAnswers({ situation: 'new', cats: ['여성'], specials: [], age: '40', gender: 'female', milMonths: '', region: '수도권', companySize: '10', empType: '인턴', preApply: true, noLayoff: true, aboveFloor: true, youthEligible: true })
  check('buildAnswers 여성 → 경력단절 special', answers.specials.indexOf('경력단절') >= 0 && answers.age === 40 && answers.companySize === 10)
  const rows = diagnoseHiring(answers, PROGRAM_LIST)
  const sw = rowOf(rows, 'saeil_women')
  check('여성 인턴 → saeil_women recommend', !!sw && sw.status === 'recommend' && sw.score === 83, JSON.stringify(sw && { s: sw.status, sc: sw.score }))
}
{
  const answers = buildAnswers({ situation: 'retain', cats: [], specials: ['정규직전환'], age: '', gender: '', milMonths: '', region: '수도권', companySize: '40', empType: '계약직', preApply: true, noLayoff: true, aboveFloor: true, youthEligible: true })
  check('buildAnswers retain → 재직 cat', answers.cats.indexOf('재직') >= 0)
  const rows = diagnoseHiring(answers, PROGRAM_LIST, '2026-12-31')
  const rc = rowOf(rows, 'regular_convert')
  check('40인 정규직 전환 → companyMax 30 blocker(2026년 참여신청)', !!rc && rc.status === 'maybe' && rc.blockers.indexOf('30인 미만 대상') >= 0 && rc.score === 83)
  // D-1076 2027년 참여신청부터 30인 이상도 비정규직 '청년(만 15 ~ 34세)' 을 바꾸면 된다 — 나이를 모르면 단정하지 않는다
  const at = (age: number | null, size: number) => rowOf(diagnoseHiring({ ...answers, age, companySize: size }, PROGRAM_LIST, '2027-01-02'), 'regular_convert')!
  check('D-1076 40인 정규직 전환 2027년 — 28세는 막힘 없음 · 45세는 막힘 · 나이를 모르면 ★ 확인(가능성 높음 아님) · 4인은 막힘',
    at(28, 40).blockers.length === 0 && at(28, 40).status === 'recommend' && at(45, 40).blockers.length === 1 && at(null, 40).blockers.length === 0 && at(null, 40).status === 'maybe' && at(28, 4).blockers.length === 1, JSON.stringify([at(28, 40), at(45, 40), at(null, 40), at(28, 4)].map((r) => [r.status, r.blockers, r.cautions])))
}
{
  const deprecated: Program = { ...DEFAULT_PROGRAMS.youth_jump, id: 'old_prog', match: { ...DEFAULT_PROGRAMS.youth_jump.match, deprecated: true } }
  const rows = diagnoseHiring(BASE_ANSWERS, [deprecated, DEFAULT_PROGRAMS.youth_jump])
  const d = rowOf(rows, 'old_prog')
  check('deprecated → exclude · 2026년 신규 종료', !!d && d.status === 'exclude' && d.score === 0 && d.reasons.join() === '2026년 신규 종료')
  check('  deprecated 는 뒤로 정렬', rows[1].program.id === 'old_prog')
}
{
  const rows = diagnoseHiring({ ...BASE_ANSWERS, age: 36, milMonths: 24 }, PROGRAM_LIST)
  check('군복무 24개월 → 36세도 나이 충족', rowOf(rows, 'youth_jump')?.blockers.length === 0 && rowOf(rows, 'youth_jump')?.status === 'recommend')
  const rows2 = diagnoseHiring({ ...BASE_ANSWERS, age: 36, milMonths: 0 }, PROGRAM_LIST)
  check('군복무 0 → 36세 나이 미충족', rowOf(rows2, 'youth_jump')?.blockers.indexOf('나이 요건 미충족') >= 0)
  const rows3 = diagnoseHiring({ ...BASE_ANSWERS, noLayoff: false }, PROGRAM_LIST)
  // 감원 제한은 제도마다 다르다 — 제한 규정이 있는 지원금만 막고(기간 · 대상을 적는다), 규정이 없는 지원금은 낮추지 않는다
  const lay = (id: string) => rowOf(rows3, id)
  const base3 = diagnoseHiring({ ...BASE_ANSWERS }, PROGRAM_LIST)
  check('감원 이력 → 제한 규정이 있는 지원금만 막는 이유(청년도약 · 고용촉진 · 대체인력)', ['youth_jump', 'emp_promo', 'replace_worker'].every((id) => (lay(id)?.blockers.join() ?? '').includes('감원 제한 — ')) && (lay('youth_jump')?.blockers.join() ?? '').includes('채용 3개월 전 ~ 채용 후 1년'))
  check('  감원 제한이 없는 지원금(육아휴직 · 단축 · 업무분담 · 계속고용 · 장애인 · 정규직 전환)은 막지도 낮추지도 않는다', ['parental_leave', 'parental_reduce', 'work_share', 'senior_continue', 'disabled_emp', 'regular_convert', 'worklife45'].every((id) => !(lay(id)?.blockers.join() ?? '').includes('감원') && !(lay(id)?.cautions.join() ?? '').includes('감원') && lay(id)?.status === rowOf(base3, id)?.status && lay(id)?.score === rowOf(base3, id)?.score))
  check('  확인하지 못한 지원금은 막지 않고 확인할 것 한 줄만', ['work_exp', 'saeil_women', 'senior_intern', 'emp_retention'].every((id) => !(lay(id)?.blockers.join() ?? '').includes('감원') && (lay(id)?.cautions.join() ?? '').includes('감원 이력') && lay(id)?.status === rowOf(base3, id)?.status))
  check('  예전 일괄 문구는 어디에도 없다', rows3.every((r) => r.blockers.indexOf('최근 감원 이력—신청 제한') < 0))
  check('  규칙표: 제한 3종 · 없음 7종 · 표에 없는 지원금은 확인 못 함', ['youth_jump', 'emp_promo', 'replace_worker'].every((id) => layoffRuleOf(id).kind === 'restricted') && ['parental_leave', 'parental_reduce', 'work_share', 'senior_continue', 'disabled_emp', 'regular_convert', 'worklife45'].every((id) => layoffRuleOf(id).kind === 'none' && noLayoffRule(id)) && layoffRuleOf('work_exp').kind === 'unverified' && layoffRuleOf('없는지원금').kind === 'unverified')
  const rows4 = diagnoseHiring({ ...BASE_ANSWERS, preApply: false }, PROGRAM_LIST)
  check('youth_jump 사전신청 안 함 → ★ 입사 3개월 안 확인 · 가능성 높음 아님(D-137)', (rowOf(rows4, 'youth_jump')?.cautions.join() ?? '').includes('입사 후 3개월 안에 참여신청') && rowOf(rows4, 'youth_jump')?.blockers.length === 0 && rowOf(rows4, 'youth_jump')?.status === 'maybe')
  check('work_exp 사전신청 안 함 → blocker', rowOf(rows4, 'work_exp')?.blockers.indexOf('사전신청 필수') >= 0)
}

// ── youthGate ───────────────────────────────────────────
const ALL_ELIG_NONE: Record<string, boolean> = {}
const ALL_EXCL_OK: Record<string, boolean> = { x1: true, x2: true, x3: true, x4: true, x5: true }
{
  const g = youthGate({ birthDate: '1991-01-15', gender: 'male', milMonths: 18, elig: { e3: true }, excl: ALL_EXCL_OK, hireDate: '2026-06-01', today: '2026-06-01' })
  check('youthGate 경계선 (35세4개월 · 군 18개월)', g.age === 35 && g.ageOk && g.nearBorder && g.ok && g.maxLabel === '만34세(+복무 18개월 · 최대 39세)', JSON.stringify(g))
  const g2 = youthGate({ birthDate: '1991-01-15', gender: 'male', milMonths: 0, elig: { e3: true }, excl: ALL_EXCL_OK, hireDate: '2026-06-01', today: '2026-06-01' })
  check('youthGate 군복무 없으면 미충족', !g2.ageOk && !g2.ok && !g2.nearBorder && g2.maxLabel === '만34세')
  const g3 = youthGate({ birthDate: '1998-03-10', gender: 'female', milMonths: 0, elig: ALL_ELIG_NONE, excl: ALL_EXCL_OK, hireDate: '2026-06-01', today: '2026-06-01' })
  check('youthGate 취업애로 0개 → ok false', g3.ageOk && !g3.anyElig && !g3.ok)
  const g4 = youthGate({ birthDate: '1998-03-10', gender: 'female', milMonths: 0, elig: { e1: true }, excl: { ...ALL_EXCL_OK, x2: false }, hireDate: '2026-06-01', today: '2026-06-01' })
  check('youthGate 제외요건 해당 → failedExcl', !g4.allExclOk && g4.failedExcl.join() === '사업주 가족이 아닐 것' && !g4.ok)
}

// ── 회차 일정 ───────────────────────────────────────────
{
  const rounds = buildRounds(DEFAULT_PROGRAMS.youth_jump)
  check('buildRounds isPaid:false received:0', rounds.length === 3 && rounds.every((r) => r.isPaid === false && r.received === 0))
  check('roundDate', roundDate('2026-01-15', rounds[0]) === '2026-07-15' && roundDate('2026-01-15', rounds[2]) === '2027-01-15')
  rounds[0].isPaid = true
  rounds[0].received = 3600000
  check('sumReceived/sumRemaining', sumReceived(rounds) === 3600000 && sumRemaining(rounds) === 3600000)
  const sch = roundSchedule('2026-01-15', DEFAULT_PROGRAMS.youth_jump, new Date('2026-07-10T00:00:00'), [false, false, false])
  check('roundSchedule rows', sch.rows.length === 3 && sch.rows[0].date === '2026-07-15' && sch.rows[0].dday === 5 && sch.rows[0].ddayLabel === 'D-5' && sch.rows[0].kind === '신청 임박')
  check('roundSchedule total', sch.total === 7200000 && sch.remaining === 7200000 && sch.received === 0 && sch.next7 === 1 && sch.overdue === 0 && sch.nextDday === 5)
  const sch2 = roundSchedule('2025-01-15', DEFAULT_PROGRAMS.youth_jump, new Date('2026-07-10T00:00:00'), [true, false, false])
  // D-998 2025년 채용분도 2025년 지침의 기한으로 센다 — 2025.1.15 채용 · 2026.7.10 기준: 9개월분 마감 2025.12.31 · 12개월분(최종) 마감 2026.3.31 이 지남 → '기한 만료'
  check('roundSchedule 지급완료 · 2025년 채용분 기한 만료(2025년 지침)', sch2.rows[0].kind === '지급 완료' && sch2.rows[1].kind === '기한 만료' && sch2.rows[2].kind === '기한 만료' && sch2.received === 3600000, JSON.stringify({ rows: sch2.rows.map((r) => [r.kind, r.date]), overdue: sch2.overdue, expired: (sch2 as { expired?: number }).expired, rem: sch2.remaining }))
}

// ── 명부 진단 ───────────────────────────────────────────
const BASE = new Date('2026-06-01T00:00:00')
const ROSTER: RosterEmployee[] = [
  { name: '홍길동', birthDate: '1998-03-10', gender: 'M', rrnMasked: '980310-1******', hireDate: '2026-04-01', loseDate: null, statusRaw: '취득', insuranceRaw: '국민·건강·산재·고용', workplace: '', bizNo: '', ins: { np: true, hi: true, wc: true, ei: true }, insKnown: { np: true, hi: true, wc: true, ei: true } },
  { name: '박노인', birthDate: '1965-05-01', gender: 'M', rrnMasked: '650501-1******', hireDate: '2015-01-01', loseDate: null, statusRaw: '취득', insuranceRaw: '국민·건강·산재·고용', workplace: '', bizNo: '', ins: { np: true, hi: true, wc: true, ei: true }, insKnown: { np: true, hi: true, wc: true, ei: true } },
  { name: '김영희', birthDate: '1986-02-01', gender: 'F', rrnMasked: '860201-2******', hireDate: '2020-03-01', loseDate: null, statusRaw: '취득', insuranceRaw: '국민·건강', workplace: '', bizNo: '', ins: { np: true, hi: true, wc: false, ei: false }, insKnown: { np: true, hi: true, wc: true, ei: true } },
]
{
  const d0 = classifyEmployee(ROSTER[0], { baseDate: BASE })
  check('classify 청년 28세 · 신규입사', d0.age === 28 && d0.isYouth && d0.recentHire && d0.active && d0.eiOn && !d0.insPartial && !d0.relSuspect)
  check('  후보 youth_jump(check) · emp_promo(more)', d0.candidates.map((c) => `${c.key}:${c.level}`).join() === 'youth_jump:check,emp_promo:more')
  const d1 = classifyEmployee(ROSTER[1], { baseDate: BASE })
  // D-137: 2015년 입사 61세 — 계속고용은 입사일과 상관없어 후보, 시니어 인턴십은 채용 전 약정이 필요해 뺀다
  check('classify 61세(2015 입사) → senior_continue 후보 · senior_intern 은 뺌', d1.age === 61 && d1.isSenior && d1.candidates.map((c) => c.key).join() === 'senior_continue' && d1.candidates.every((c) => c.level === 'check') && d1.expired.map((c) => c.key).join() === 'senior_intern', JSON.stringify({ c: d1.candidates, e: d1.expired }))
  const d2 = classifyEmployee(ROSTER[2], { baseDate: BASE })
  check('classify 여성 40세 · 고용/산재 미가입', d2.age === 40 && d2.isFemale && d2.eiNeedsCheck && d2.wcNeedsCheck && d2.insPartial && d2.onlyNpHi && d2.relSuspect && d2.insMissingCount === 2)
  // D-137: 김영희는 입사(2020-03-01) 때 만 34세 → 청년. 그러나 6년 전 입사 — 청년도약(입사 3개월) · 고용촉진(12개월) 기한이 지났고
  //        새일여성인턴은 채용 전 약정이 필요하다 → 후보 0, 모두 '뺀 것'
  check('  6년 전 입사 여성 → 후보 없음(새일 · 청년도약 뺌 · 고용촉진 없음)', d2.isYouth && d2.hireAge === 34 && d2.candidates.length === 0 && ['youth_jump', 'saeil_women'].every((k) => d2.expired.some((c) => c.key === k)) && !d2.candidates.some((c) => c.key === 'emp_promo'), JSON.stringify({ c: d2.candidates, e: d2.expired }))
  check('  뺀 까닭이 보인다(입사 N개월 · 기한 지남 / 채용 전 약정)', d2.expired.find((c) => c.key === 'youth_jump')?.note.includes('기한') === true && d2.expired.find((c) => c.key === 'saeil_women')?.note.includes('이미 채용한 직원') === true)
  const d3 = classifyEmployee({ ...ROSTER[0], rel: 'ceo' }, { baseDate: BASE })
  check('classify 대표자 표시 → level more', d3.relMarked && d3.candidates[0].level === 'more')
  const d4 = classifyEmployee({ ...ROSTER[0], statusRaw: '상실' }, { baseDate: BASE })
  check('classify 상실 → active false', !d4.active)

  const a = analyzeRoster(ROSTER, { baseDate: BASE })
  check('analyzeRoster counts (청년은 입사일 기준)', a.counts.totalEmp === 3 && a.counts.activeCount === 3 && a.counts.youthCount === 2 && a.counts.seniorCount === 1 && a.counts.generalCount === 1 && a.counts.newHireCount === 1, JSON.stringify(a.counts))
  check('analyzeRoster 확인 필요 인원', a.eiCheckCount === 1 && a.wcCheckCount === 1 && a.partialInsCount === 1 && a.relCheckCount === 1)
  check('analyzeRoster 후보 지원금 2건(청년도약 · 계속고용) · 오래된 직원은 뺀 수로', a.candidateSubsidyCount === 2 && a.checkItemCount === 3, `${a.candidateSubsidyCount}/${a.checkItemCount}`)
  check('analyzeRoster 뺀 수: 새일 1 · 시니어 인턴 1 · 청년도약 1 · 고용촉진 0(나이 조건 없는 지원금은 세지 않음)', a.subsidySummary.find((s) => s.key === 'saeil_women')?.expired === 1 && a.subsidySummary.find((s) => s.key === 'senior_intern')?.expired === 1 && a.subsidySummary.find((s) => s.key === 'youth_jump')?.expired === 1 && a.subsidySummary.find((s) => s.key === 'emp_promo')?.expired === 0, JSON.stringify(a.subsidySummary.map((s) => [s.key, s.expired])))
  const yj = a.subsidySummary.find((s) => s.key === 'youth_jump')
  const pa = a.subsidySummary.find((s) => s.key === 'parental')
  check('summary youth_jump check 1 · level check', !!yj && yj.check === 1 && yj.candidateCount === 1 && yj.level === 'check' && yj.confidence === 'more')
  check('summary parental 는 항상 more', !!pa && pa.level === 'more' && pa.candidateCount === 0)
  // D-136: 규칙표 총액 하나만 쓴다 (청년도약 720 · 계속고용 720 · 시니어 인턴 550 · 새일 400)
  check('estimateSubsidyTotal — 새로 신청할 수 있는 후보만(청년도약 720 · 계속고용 1,080)', estimateSubsidyTotal(a.subsidySummary) === (720 + 1080) * 10000, String(estimateSubsidyTotal(a.subsidySummary)))
  // D-334 비수도권이면 계속고용 1,440만(월 40만 × 36) · 청년도약 기업 몫은 720만 그대로 · 모르면 수도권
  check('D-334 estimateSubsidyTotal 비수도권 — 720 + 1,440', estimateSubsidyTotal(a.subsidySummary, '비수도권') === (720 + 1440) * 10000 && estimateSubsidyTotal(a.subsidySummary, null) === (720 + 1080) * 10000, String(estimateSubsidyTotal(a.subsidySummary, '비수도권')))
  const txt = buildCopyText({ company: '미래상사', totalEmp: 3, youthCount: 1, seniorCount: 1, eiCheckCount: 1, wcCheckCount: 1, partialInsCount: 1, relCheckCount: 1, candidateSubsidyCount: 4 })
  check('buildCopyText 첫줄·주의문구', txt.startsWith('미래상사 4대보험 명부 1차 검토 결과') && txt.indexOf('· 통합고용세액공제 예상: 전년도 인원·소재지 입력 후 검토 가능') >= 0 && txt.indexOf('홍길동') < 0)
}

// ── parseRosterText (주민번호 원본 미보관 계약) ─────────
{
  const sample = ['사업장명: 미래상사 사업자등록번호 123-45-67890', '발급일시 2026.05.20', '성명 주민등록번호 국민연금 건강보험 산재보험 고용보험', '980310-1234567 홍길동', '2026-01-05 2026-01-05 2026-01-05 2026-01-05', '860201-2345678 김영희', '2020-03-01 2020-03-01 - -'].join('\n')
  const r = parseRosterText(sample)
  const json = JSON.stringify(r)
  check('parseRosterText 2명', r.employees.length === 2 && r.stats.rrnCount === 2, JSON.stringify(r.employees.map((e) => e.name)))
  check('  1번: 이름·생년월일·성별·마스킹', r.employees[0].name === '홍길동' && r.employees[0].birthDate === '1998-03-10' && r.employees[0].gender === 'M' && r.employees[0].rrnMasked === '980310-1******', JSON.stringify(r.employees[0]))
  check('  1번: 4대보험 전부 ON · 입사일', !!r.employees[0].ins && r.employees[0].ins.np && r.employees[0].ins.hi && r.employees[0].ins.wc && r.employees[0].ins.ei && r.employees[0].hireDate === '2026-01-05')
  check('  2번: 국민·건강만 ON', r.employees[1].name === '김영희' && r.employees[1].gender === 'F' && !!r.employees[1].ins && r.employees[1].ins.np && r.employees[1].ins.hi && !r.employees[1].ins.wc && !r.employees[1].ins.ei && r.employees[1].insuranceRaw === '국민·건강', JSON.stringify(r.employees[1]))
  check('  주민번호 뒷자리 원본이 결과 어디에도 없음', json.indexOf('1234567') < 0 && json.indexOf('2345678') < 0 && json.indexOf('234567') < 0, json.slice(0, 300))
  check('  meta 사업장·사업자번호·발급일', r.meta.workplace === '미래상사' && r.meta.bizNo === '123-45-67890' && r.meta.issueDate === '2026-05-20', JSON.stringify(r.meta))
  check('  preview 마스킹', r.stats.preview.indexOf('980310-1******') >= 0 && r.stats.preview.indexOf('1234567') < 0)
  check('  missingCount 0', r.missingCount === 0)
  const st = rosterStaleness(r.meta.issueDate, BASE)
  check('rosterStaleness 12일 → ok', !!st && st.days === 12 && st.level === 'ok')
  check('rosterStaleness 100일 → high', rosterStaleness('2026-02-20', BASE)?.level === 'high')
}
check('deriveFromRRN', (() => {
  const d = deriveFromRRN('020315-4******')
  return !!d && d.birthDate === '2002-03-15' && d.gender === 'F'
})())
check('maskRRN', maskRRN('980310-1234567') === '980310-1******' && maskRRN('980310') === '980310-*******' && maskRRN('12') === null)

// ── CSV 격자 파서 (xlsx 대체) ───────────────────────────
{
  const csv = ['성명,주민등록번호,자격취득일,자격상실일,성별', '홍길동,980310-1234567,2026-01-05,,남', '김영희,860201-2******,2020.03.01,,여', '합계,,,,'].join('\n')
  const grid = textToGrid(csv)
  const det = detectRoster(grid)
  const emps = extractEmployees(grid, det)
  check('CSV → 헤더 0행 · 2명', det.headerIdx === 0 && emps.length === 2, JSON.stringify({ h: det.headerIdx, n: emps.length, map: det.map }))
  check('CSV 1번 마스킹·생년월일', emps[0].rrnMasked === '980310-1******' && emps[0].birthDate === '1998-03-10' && emps[0].gender === 'M' && emps[0].hireDate === '2026-01-05')
  check('CSV 2번 날짜 점 표기', emps[1].hireDate === '2020-03-01' && emps[1].gender === 'F')
  check('CSV 원본 뒷자리 없음', JSON.stringify(emps).indexOf('1234567') < 0)
}

// ── 세액공제 ────────────────────────────────────────────
check('defaultTaxUnits 표', (() => {
  const a = defaultTaxUnits('local', 'sme')
  const b = defaultTaxUnits('metro', 'sme')
  const c = defaultTaxUnits('metro', 'mid')
  const d = defaultTaxUnits('local', 'other')
  return a.youth === 1550 && a.normal === 950 && b.youth === 1450 && b.normal === 850 && c.youth === 800 && c.normal === 450 && d.youth === 0 && d.normal === 0
})())
check('estimateTaxCredit 샘플', (() => {
  const e = estimateTaxCredit({ region: 'metro', sizeType: 'sme', prevTotal: 10, curTotal: 13, prevYouth: 2, curYouth: 4, unitYouth: 1450, unitNormal: 850 })
  return e.computable && e.youthKnown && e.incTotal === 3 && e.incYouth === 2 && e.incNormal === 1 && e.creditYouth === 29000000 && e.creditNormal === 8500000 && e.creditTotal === 37500000 && !e.overYouth
})(), JSON.stringify(estimateTaxCredit({ prevTotal: 10, curTotal: 13, prevYouth: 2, curYouth: 4, unitYouth: 1450, unitNormal: 850 })))
check('estimateTaxCredit 청년 초과 → needsRecheck', estimateTaxCredit({ prevTotal: 10, curTotal: 11, prevYouth: 0, curYouth: 3, unitYouth: 1450, unitNormal: 850 }).needsRecheck === true)
check('estimateTaxCredit 모름 → computable false', (() => {
  const e = estimateTaxCredit({ prevTotal: null, curTotal: 13 })
  return !e.computable && e.incTotal === null && e.creditTotal === null
})())

// ── 메타 표 ─────────────────────────────────────────────
check('LEVELS 4 · 라벨', LEVELS.likely.label === '가능성 높음' && LEVELS.check.label === '확인 필요' && LEVELS.more.label === '추가자료 필요' && LEVELS.unknown.label === '판단 불가')
check('CONFIDENCE_META', CONFIDENCE_META.some.label === '일부 자료 필요' && CONFIDENCE_META.limited.label === '판단 제한')
check('SUBSIDY_DEFS 6 · parental limited', SUBSIDY_DEFS.length === 6 && SUBSIDY_DEFS[5].key === 'parental' && SUBSIDY_DEFS[5].confidence === 'limited')
check('SUBSIDY_MAX_PER_PERSON = 규칙표 총액', SUBSIDY_MAX_PER_PERSON.youth_jump * 10000 === DEFAULT_PROGRAMS.youth_jump.totalAmount && SUBSIDY_MAX_PER_PERSON.saeil_women * 10000 === DEFAULT_PROGRAMS.saeil_women.totalAmount && SUBSIDY_MAX_PER_PERSON.senior_intern * 10000 === DEFAULT_PROGRAMS.senior_intern.totalAmount && SUBSIDY_MAX_PER_PERSON.parental === 0 && SUBSIDY_ESTIMATE_NOTE.startsWith('★'))
check('EMP_DOC_CHECKLIST 7 · TAX_CHECKLIST 7', EMP_DOC_CHECKLIST.length === 7 && TAX_CHECKLIST.length === 7 && TAX_CHECKLIST[6] === '세무대리인(세무사) 최종 검토 필요')
check('ROSTER_FIELDS 9', ROSTER_FIELDS.length === 9 && ROSTER_FIELDS[0].key === 'name' && ROSTER_FIELDS[1].aliases.indexOf('주민(앞)') >= 0)

// ── 엑셀(.xlsx) 명부 (D-89) ─────────────────────────────
// "엑셀은 CSV 로 저장해 주세요" 를 없앴다. 엑셀 파일 그대로 올려서 직원이 잡히는지 본다.
{
  const buf = await makeSimpleXlsx([
    ['사업장명', '한솔테크(주)'],
    [],
    ['연번', '성명', '주민등록번호', '자격취득일'],
    ['1', '김철수', '900101-1234567', '2026-01-15'],
    ['2', '박영희', '880202-2345678', '2025-07-01'],
  ])
  const file = new File([buf], '4대보험 가입자명부.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const r = await parseRosterFile(file)
  check('엑셀 명부: 그대로 읽는다', r.ok === true && r.method === 'xlsx', JSON.stringify({ ok: r.ok, error: r.error, method: r.method }))
  check('엑셀 명부: 두 명을 찾는다', (r.employees?.length ?? 0) === 2, JSON.stringify(r.employees?.map((e) => e.name)))
  check('엑셀 명부: 이름·입사일을 읽는다', r.employees?.[0].name === '김철수' && r.employees?.[0].hireDate === '2026-01-15', JSON.stringify(r.employees?.[0]))
  check('엑셀 명부: 주민번호 원본은 보관하지 않는다', JSON.stringify(r.employees).indexOf('900101-1234567') < 0 && r.employees?.[0].rrnMasked === '900101-1******' && r.employees?.[0].birthDate === '1990-01-01')
  const bad = await parseRosterFile(new File([new TextEncoder().encode('hwp 인 척')], '명부.hwp', { type: '' }))
  check('엑셀 아닌 파일: 안 읽는 것은 그대로 안 읽는다', bad.ok === false && bad.error === 'unsupported')
}

// ── D-301 옛 엑셀(.xls) 명부 — 예전엔 "xlsx 나 CSV 로 다시 저장하세요" ─────────
{
  const xls = makeXls([
    {
      name: '가입자명부',
      rows: [
        ['사업장명', '한솔테크(주)'],
        [],
        ['연번', '성명', '주민등록번호', '자격취득일'],
        [1, '김철수', '900101-1234567', { date: 46037 }],
        [2, '박영희', '880202-2345678', '2025-07-01'],
      ],
    },
  ])
  const r = await parseRosterFile(new File([xls as BlobPart], '4대보험 가입자명부.xls', { type: 'application/vnd.ms-excel' }))
  check('옛 엑셀(.xls) 명부: 그대로 읽어 두 명 · 이름 · 입사일(날짜 칸) · 주민번호 원본 보관 0', r.ok === true && (r.employees?.length ?? 0) === 2 && r.employees?.[0].name === '김철수' && r.employees?.[0].hireDate === '2026-01-15' && JSON.stringify(r.employees).indexOf('900101-1234567') < 0, JSON.stringify({ ok: r.ok, error: r.error, e: r.employees?.map((e) => [e.name, e.hireDate]) }))
  const html = '<html><meta charset="utf-8"><table><tr><td>연번</td><td>성명</td><td>주민등록번호</td><td>자격취득일</td></tr><tr><td>1</td><td>김철수</td><td>900101-1234567</td><td>2026-01-15</td></tr><tr><td>2</td><td>박영희</td><td>880202-2345678</td><td>2025-07-01</td></tr></table></html>'
  const r2 = await parseRosterFile(new File([new TextEncoder().encode(html)], 'EDI_명부.xls', { type: 'application/vnd.ms-excel' }))
  check('이름만 .xls 인 웹 표(EDI · 홈택스 엑셀 저장) 명부: 두 명', r2.ok === true && (r2.employees?.length ?? 0) === 2, JSON.stringify({ ok: r2.ok, error: r2.error }))
}

/* ---- D-91 모듈 기록: 대상자 · 진행 보드 · 시뮬레이터 ---- */
{
  const T = new Date('2026-09-23T00:00:00')
  const mk = (over: Partial<EmpRecord>): EmpRecord =>
    ({
      id: over.id ?? 'e1',
      clientId: over.clientId ?? 'c1',
      name: over.name ?? '김직원',
      hireDate: over.hireDate ?? '2026-03-02',
      birthDate: '',
      empType: '정규직',
      programId: 'youth_jump',
      stage: over.stage ?? 'preparing',
      rounds: over.rounds ?? buildRounds(DEFAULT_PROGRAMS.youth_jump),
      docs: over.docs ?? [],
      memo: '',
    })

  check('단계: 7단계 그대로', EMP_STAGES.length === 7 && EMP_STAGES[0].key === 'preparing' && EMP_STAGES[6].key === 'resigned')
  check('단계: 모르는 값은 준비중', normalizeStage('없는단계') === 'preparing' && normalizeStage('approved') === 'approved')
  check('기록: 빠진 칸이 있어도 한 줄로 읽는다', toEmpRecord('x', 'c1', { name: '박직원' }).stage === 'preparing' && toEmpRecord('x', 'c1', {}).rounds.length === 0)
  check('기록: 주민등록번호 칸은 아예 없다', Object.keys(toEmpRecord('x', 'c1', { rrn: '900101-1234567' })).indexOf('rrn') < 0)

  const e = mk({})
  const first = DEFAULT_PROGRAMS.youth_jump.rounds[0]
  check('돈: 아직 못 받은 예정액은 회차 합', empRemaining(e) === DEFAULT_PROGRAMS.youth_jump.rounds.reduce((s, r) => s + r.amount, 0), String(empRemaining(e)))
  check('돈: 받은 돈 0 에서 시작', empReceived(e) === 0)
  const paid = mk({ rounds: buildRounds(DEFAULT_PROGRAMS.youth_jump).map((r, i) => (i === 0 ? { ...r, isPaid: true, received: r.amount } : r)) })
  check('돈: 한 회차 받으면 그만큼', empReceived(paid) === first.amount, String(empReceived(paid)))
  check('기한: 다음 회차는 입사일 + n개월', empNextDate(e) === addMo('2026-03-02', first.month), empNextDate(e))
  check('기한: D-day 는 그 날짜 기준', empNextDday(e, T) === getDdayFrom(addMo('2026-03-02', first.month), T))

  const late = mk({ id: 'late', hireDate: '2025-01-02' })
  const soonRounds = buildRounds(DEFAULT_PROGRAMS.youth_jump)
  check('급한 순: 지난 것이 0', empUrgency(late, T) === 0, String(empUrgency(late, T)))
  const docsLeft = mk({ id: 'docs', hireDate: '2026-09-01', rounds: soonRounds.map((r) => ({ ...r, isPaid: true })), docs: [{ name: '재직증명서', done: false }] })
  check('급한 순: 서류가 덜 차면 2', empUrgency(docsLeft, T) === 2, String(empUrgency(docsLeft, T)))
  const plain = mk({ id: 'plain', hireDate: '2026-09-01', rounds: soonRounds.map((r) => ({ ...r, isPaid: true })), docs: [{ name: '재직증명서', done: true }] })
  check('급한 순: 남은 것도 없고 서류도 다 되면 3', empUrgency(plain, T) === 3, String(empUrgency(plain, T)))

  const cols = boardColumns([e, mk({ id: 'e2', stage: 'completed' }), late], T)
  check('보드: 단계별로 나뉜다', cols.length === 7 && cols[0].items.length === 2 && cols[5].items.length === 1, JSON.stringify(cols.map((c) => c.items.length)))
  check('보드: 지연이 맨 앞', cols[0].items[0].id === 'late', cols[0].items.map((i) => i.id).join(','))

  const sum = summarizeEmployees([e, late, mk({ id: 'out', stage: 'resigned' })], T)
  check('모아보기: 퇴사는 빼고 센다', sum.active === 2, String(sum.active))
  check('모아보기: 지난 회차를 센다', sum.overdue > 0 && sum.overdueAmount > 0, JSON.stringify({ o: sum.overdue, a: sum.overdueAmount }))

  const roll = rollupByClient([e, mk({ id: 'e3', clientId: 'c2' })], T)
  check('업체별: 업체마다 따로 센다', roll.size === 2 && roll.get('c1')?.active === 1 && roll.get('c2')?.active === 1)

  // 시뮬레이터 — 원본과 같은 계산
  const sim = simulate(DEFAULT_PROGRAMS.youth_jump, 2, '2026-03-02')
  const perPerson = DEFAULT_PROGRAMS.youth_jump.rounds.reduce((s, r) => s + r.amount, 0)
  check('시뮬레이터: 인원만큼 곱한다', sim.total === perPerson * 2, String(sim.total))
  check('시뮬레이터: 같은 달은 한 줄로 합친다', sim.monthly.every((m, i) => i === 0 || m.month > sim.monthly[i - 1].month))
  check('시뮬레이터: 첫 달은 입사 + 1회차', sim.monthly[0].month === addMo('2026-03-02', DEFAULT_PROGRAMS.youth_jump.rounds[0].month).substring(0, 7), sim.monthly[0].month)
  check('시뮬레이터: 인원 0 이면 아무것도 없다', simulate(DEFAULT_PROGRAMS.youth_jump, 0, '2026-03-02').total === 0)
  check('시뮬레이터: 상담 문구에 금액과 기간', simulationText('청년일자리도약장려금', 2, sim).includes('예상 총 수령액') && simulationText('청년일자리도약장려금', 2, sim).includes('~'))
}


/* ---- D-92: 업체 관리 기록 · 기관 보고서 · 대시보드 · 엑셀 마법사 ---- */
{
  const T = new Date('2026-09-23T00:00:00')
  const base = (over: Partial<EmpRecord>): EmpRecord => ({
    id: 'x',
    clientId: 'c1',
    name: '박청년',
    hireDate: '2026-01-05',
    birthDate: '2000-01-01',
    empType: '정규직',
    programId: 'youth_jump',
    stage: 'inprogress',
    rounds: buildRounds(DEFAULT_PROGRAMS.youth_jump),
    docs: [{ name: '근로계약서', done: false }],
    memo: '',
    salary: 2800000,
    ...over,
  })
  const paid = base({ id: 'p', rounds: buildRounds(DEFAULT_PROGRAMS.youth_jump).map((r, i) => (i === 0 ? { ...r, isPaid: true, received: 3000000, paidDate: '2026-07-10' } : r)) })
  const cs = commissionSummary({ rate: 20, retainer: 500000 }, [paid])
  check('수수료: 청구 가능액 = 착수금 + 수령액×율', cs.billable === 500000 + 600000, String(cs.billable))
  check('수수료: 청구 전에는 미수금 0', cs.receivable === 0 && cs.state === '미청구')
  check('수수료: 청구하고 입금 전이면 미수금', commissionSummary({ rate: 20, retainer: 500000, billed: true }, [paid]).receivable === 1100000)
  check('수수료: 입금하면 미수금 0', commissionSummary({ rate: 20, billed: true, paid: true }, [paid]).receivable === 0)
  check('수수료: 성공보수 끄면 착수금만', commissionSummary({ rate: 20, retainer: 300000, successFee: false }, [paid]).billable === 300000)
  check('수수료: 기본 수수료율 20%', commissionSummary({}, [paid]).rate === 20)

  const meta = { ...emptyCompanyMeta(), companyDocs: [{ id: 'd', label: '사업자등록증', done: false }] }
  const rd = agencyReportData('한솔테크', meta, [paid, base({ id: 'n', name: '무급여', salary: 0 })], () => '청년일자리도약장려금', T)
  check('기관 보고서: 급여일 미입력을 위험으로 잡는다', rd.riskItems.some((r) => r.problem === '급여일 미입력'))
  check('기관 보고서: 급여 누락을 필수 정보 누락으로', rd.riskItems.some((r) => r.problem.includes('필수 정보 누락') && r.problem.includes('급여')))
  check('기관 보고서: 업체 서류 + 직원 서류를 센다', rd.missingDocsCount === 3, String(rd.missingDocsCount))
  check('기관 보고서: 이번 주 계획 맨 앞은 서류 회수', rd.planWeek[0]?.startsWith('미제출 서류'))
  check('기관 보고서: 코멘트에 예상 총액', agencyAutoComment(rd).includes('예상 총액'))
  check('기관 보고서: 서류 요청 문구 번호 매김', agencyDocRequestText(rd).includes('1. 사업자등록증'))
  check('기관 보고서: 대표 요약에 미제출 서류', agencySummaryText(rd).includes('미제출 서류 3건'))

  const comps = [{ id: 'c1', name: '한솔테크', meta }]
  const tasks = ddayAlerts([base({ id: 'late', stage: 'preparing' })], comps, T)
  // D-138: 2026-01-05 입사 · 아직 준비 → 참여신청 기한(4/5) 지남이 맨 앞, 회차 신청 지연도 같이
  check('오늘 할 일: 준비 중인데 입사 3개월 지났으면 맨 앞에 기한 지남(기한 초과로 셈)', tasks[0]?.kind === '기한 지남' && tasks[0]?.pri === 0 && tasks[0]?.sub.includes('참여신청 기한 지남'), tasks[0]?.kind)
  check('오늘 할 일: 지난 회차는 신청 지연', tasks.some((t) => t.kind === '신청 지연'))
  const t2 = ddayAlerts([base({ id: 'new', stage: 'preparing', hireDate: '2026-06-30' }), base({ id: 'on', stage: 'submitted', hireDate: '2020-01-01' })], comps, T)
  check('오늘 할 일: 입사 3개월 기한 7일 남음 → 참여신청 기한 D-7', t2.some((t) => t.id === 'enr-new' && t.kind === '참여신청 기한' && t.dday === 7 && t.pri === 1 && t.sub.includes('2026-09-30')) && t2.find((t) => t.id === 'enr-new' && t.pri === 0) === undefined, JSON.stringify(t2.map((t) => [t.id, t.kind, t.dday])))
  check('오늘 할 일: 이미 신청한 직원(접수)은 입사일이 오래돼도 기한 알림 없음', !t2.some((t) => t.id === 'enr-on'))
  const t3 = ddayAlerts([base({ id: 'far', stage: 'preparing', hireDate: '2026-09-01' })], comps, T)
  check('오늘 할 일: 기한이 한참 남으면(D-68) 아직 안 띄움', !t3.some((t) => t.id === 'enr-far'))
  check('오늘 할 일: 급여일 미입력 알림', tasks.some((t) => t.kind === '정보 누락'))
  check('오늘 할 일: 서류 미완료 알림', tasks.some((t) => t.kind === '서류'))
  check('월별 수령: 지급일 달에 들어간다', monthlyReceived([paid], 2026)[6].received === 3000000)
  check('순위: 받은 돈 순', companyRanking([paid], [{ id: 'c1', name: '한솔테크' }])[0].total === 3000000)
  check('미지급: 회차가 남으면 목록에', pendingPayments([paid], T).length === 1)
  check('위험도: 지난 회차가 있으면 지연', companyRiskRanking([base({ id: 'r' })], comps, T)[0].level.t === '지연')
  check('파이프라인: 지원금별 진행률', programPipeline([paid], () => '청년').length === 1)

  // 엑셀 마법사
  const grid = [['고객 명단'], ['업체명', '사업자번호', '성명', '입사일자', '생년월일', '지원금', '상태'], ['한솔테크(주)', '123-45-67890', '김하나', '2026.3.2', '19990101', '청년일자리도약장려금', '지급중'], ['합계', '', '', '', '', '', ''], ['모르는회사', '', '이둘', '2026-04-01', '', '', '']]
  const h = xlDetectHeader(grid)
  check('엑셀: 헤더 행을 스스로 찾는다', h === 1, String(h))
  const am = xlAutoMap(grid[h])
  check('엑셀: 성명 → 직원명 (완전 일치)', am.map.empName === 2 && am.conf.empName === 'high')
  check('엑셀: 입사일자 → 입사일', am.map.startDate === 3)
  check('엑셀: 날짜 모양 여러 가지', xlNormDate('2026.3.2').value === '2026-03-02' && xlNormDate('19990101').value === '1999-01-01' && xlNormDate('45000').ok)
  check('엑셀: 사업자번호 하이픈 위치', !xlBizNoCheck('12-345-67890').ok && xlBizNoCheck('123-45-67890').ok)
  const pv = buildImportPreview({ grid, headerRow: h, map: am.map, clients: [{ id: 'c1', companyName: '(주)한솔테크', businessNumber: '1234567890' }], programs: [{ id: 'youth_jump', name: '청년일자리도약장려금' }], existing: [] })
  check('엑셀: 합계 줄은 건너뛴다', pv.junk === 1, String(pv.junk))
  check('엑셀: 사업자번호로 업체를 맞춘다', pv.toSave.length === 1 && pv.toSave[0].clientId === 'c1')
  check('엑셀: 고객 운영에 없는 업체는 뺀다', pv.excluded === 1)
  check('엑셀: 상태 말을 단계로', pv.toSave[0].stage === 'inprogress')
  const dup = buildImportPreview({ grid, headerRow: h, map: am.map, clients: [{ id: 'c1', companyName: '한솔테크', businessNumber: '' }], programs: [], existing: [{ clientId: 'c1', name: '김하나', hireDate: '2026-03-02' }] })
  check('엑셀: 이미 있는 사람은 중복', dup.duplicates === 1 && dup.toSave.length === 0)
}


/* ═══ D-93 원본 화면 저장 자리 (orig/store.ts) ═══ */
{
  const os = {
    id: 'cli_a', workspaceId: null, companyName: '(주)한솔테크', contactName: '이과장', contactPhone: '010-1111-2222', contactEmail: 'a@b.kr',
    businessNumber: '123-45-67890', corporateNumber: '110111-1234569', businessAddress: '경기 성남시 분당구', industry: '제조업',
    representativeName: '김대표', employeeCount: '12명(대표 포함)', establishedAt: '2019-03-02', contactTitle: '과장', companyPhone: '031-000-0000',
    businessCategory: '', archivedAt: null, createdAt: '2026-01-01T00:00:00Z',
  } as unknown as ClientOpsRecord
  const other = { ...os, id: 'cli_b', companyName: '바른상사', businessNumber: '987-65-43210', businessAddress: '부산 해운대구', corporateNumber: '' } as unknown as ClientOpsRecord
  const def = osCompanyDefaults(os)
  check('원본 업체: 고객 운영 기록으로 칸을 채운다', def.name === '(주)한솔테크' && def.bizNo === '123-45-67890' && def.ceoName === '김대표' && def.managerName === '이과장' && def.corpType === '법인' && def.empCount === '12')
  check('원본 업체: 주소로 수도권·비수도권', regionOfAddress('서울 강남구') === '수도권' && regionOfAddress('부산 해운대구') === '비수도권' && regionOfAddress('') === '')
  const comp = toOrigCompany(os, { payday: '25', commission: { rate: 20 }, companyDocs: [{ id: 'd1', label: '사업자등록증', done: false }], name: '옛 이름' })
  check('원본 업체: 이름은 늘 고객 운영 그대로 · id = 업체 id', comp.name === '(주)한솔테크' && comp.id === 'cli_a' && comp.osId === 'cli_a')
  check('원본 업체: 고용지원금 쪽 기록(급여일·수수료)이 붙는다', comp.payday === '25' && (comp.commission as { rate: number }).rate === 20)
  check('원본 업체: 서류에 파일 칸이 생긴다', Array.isArray((comp.companyDocs as Array<{ files: unknown[] }>)[0].files))
  // D-618 서류함에 받아 둔 서류 → 업체 서류 체크(이름으로 · 직접 정한 상태는 그대로 · 서류함에 없으면 예전 그대로)
  {
    const boxed = { ...os, customDocuments: [{ key: 'customdoc_a', label: '4대보험 가입자 명부', validMonths: null, sensitive: false }, { key: 'customdoc_b', label: '부동산 등기사항증명서', validMonths: null, sensitive: false }, { key: 'customdoc_c', label: '지방세 납세증명서', validMonths: null, sensitive: false }], documents: { businessRegistration: { received: true }, corporateRegistry: { received: false }, customdoc_a: { received: true }, customdoc_b: { received: true }, customdoc_c: { received: true } } } as unknown as ClientOpsRecord
    const docs = [
      { id: 'a', label: '사업자등록증', done: false },
      { id: 'b', label: '법인등기사항전부증명서 (법인)', done: false },
      { id: 'c', label: '4대보험 가입자 명부', status: 'requested', done: false },
      { id: 'd', label: '국세 완납 증명서', done: false },
      { id: 'e', label: '취업규칙', status: 'none', done: false },
      { id: 'f', label: '사업자등록증', status: 'revise', done: false },
    ]
    const out = withBoxDocs(docs, boxed) as Array<{ id: string; status?: string; done?: boolean; fromBox?: boolean }>
    const by = (id: string) => out.find((d) => d.id === id)!
    check('D-618 서류함에 있는 사업자등록증 · 명부(요청완료였어도) → 제출완료 · 서류함에 있음', by('a').status === 'submitted' && by('a').done === true && by('a').fromBox === true && by('c').status === 'submitted' && by('c').fromBox === true, JSON.stringify(out))
    check('D-618 서류함에 없는 것(안 받은 법인등기 · 취업규칙)은 그대로 · 부동산 등기 · 지방세 납세증명은 법인등기 · 국세 완납으로 안 침', !by('b').done && !by('b').fromBox && !by('e').done && !by('d').done && !by('d').fromBox)
    check('D-618 직접 정한 상태(보완필요)는 서류함에 있어도 그대로', by('f').status === 'revise' && !by('f').fromBox)
    check('D-618 서류함이 비어 있으면 아무것도 안 바꿈 · 업체 열 때(toOrigCompany) 같이 비춤', JSON.stringify(withBoxDocs(docs, os)) === JSON.stringify(docs) && ((toOrigCompany(boxed, { companyDocs: docs }).companyDocs as Array<{ fromBox?: boolean }>)[0].fromBox === true))
  }
  const meta = companyMetaOf({ ...comp, phone: '031-000-0000', addr: '서울 새 주소' }, os)
  check('원본 업체 저장: 고객 운영과 같은 값은 적지 않는다', !('phone' in meta) && !('bizNo' in meta) && !('name' in meta) && !('id' in meta))
  check('원본 업체 저장: 고친 값·고용지원금 기록은 적는다', meta.addr === '서울 새 주소' && meta.payday === '25')
  const pick = osPickList([os, other, { ...other, id: 'cli_x', archivedAt: '2026-01-01' } as unknown as ClientOpsRecord], new Set(['cli_a']))
  check('업체 고르기: 보관한 업체는 빼고, 등록된 업체는 표시', pick.length === 2 && pick[0].taken === true && pick[1].taken === false)
  check('엑셀 업체 맞추기: 사업자번호로', matchOsClient({ name: '아무개', bizNo: '9876543210' }, [os, other])?.id === 'cli_b')
  check('엑셀 업체 맞추기: (주) 떼고 이름으로', matchOsClient({ name: '한솔테크', bizNo: '' }, [os, other])?.id === 'cli_a')
  check('엑셀 업체 맞추기: 없으면 없다', matchOsClient({ name: '없는회사', bizNo: '' }, [os, other]) === undefined)

  // D-91 모양 직원 → 원본 직원
  const old = toOrigEmployee({ id: 'e1', clientId: 'cli_a', data: { name: '김청년', hireDate: '2026-03-02', stage: 'approved', gender: '여', militaryMonths: 0, rounds: [{ month: 6, amount: 3600000, label: '1차', isPaid: false, received: 0 }], docs: [{ name: '근로계약서', done: true }] } })
  check('옛 직원(D-91): 입사일·단계·성별을 원본 이름으로', old.startDate === '2026-03-02' && old.status === 'approved' && old.gender === 'female' && old.companyId === 'cli_a')
  check('옛 직원(D-91): 서류가 원본 모양으로', (old.employeeDocs as Array<{ label: string; done: boolean }>)[0].label === '근로계약서' && (old.employeeDocs as Array<{ done: boolean }>)[0].done)
  check('옛 직원(D-91): 회차 합계가 총 예정액', old.totalExpected === 3600000)
  const row = employeeRowData({ ...old, status: 'inprogress' })
  check('직원 저장: 원본 표시 + D-91 이름도 같이', row._v === 'orig' && row.hireDate === '2026-03-02' && row.stage === 'inprogress' && !('id' in row) && !('companyId' in row))
  const back = toOrigEmployee({ id: 'e1', clientId: 'cli_a', data: row })
  check('직원 저장 → 다시 읽기: 그대로', back.status === 'inprogress' && back.name === '김청년' && back.id === 'e1')

  // 지원금 표 · 달력 메모
  check('지원금 표: D-91 기록이 없으면 원본 기본 표', programsFromD91([], {}, {}) === undefined)
  const pm = programsFromD91([{ data: { programId: 'youth_jump', enabled: false } }, { data: { programId: 'my1', enabled: true, custom: { id: 'my1', name: '우리 지원금' } } }], { youth_jump: { id: 'youth_jump' }, work_exp: { id: 'work_exp' } }, { youth_jump: true })
  check('지원금 표: 끈 것은 끈 채로 · 기본값은 원본대로 · 더한 것도', pm?.youth_jump.enabled === false && pm?.work_exp.enabled === false && pm?.my1.enabled === true)
  const memos = memosFromRow({ memos: { '2026-09-05': [{ id: 'a', text: 'x' }], '2026-9-5': [{ id: 'b', text: 'y' }] } })
  check('달력 메모: D-92 날짜 열쇠를 원본 모양으로 모은다', Object.keys(memos).join() === '2026-9-5' && memos['2026-9-5'].length === 2)
}


/* ═══ D-136 고용지원금 바로잡기 — 틀리면 큰일인 곳 ═══ */
{
  const RRN_LIKE = /\d{6}\s*-?\s*[1-8]\d{6}/
  const noRrn = (v: unknown) => {
    const j = JSON.stringify(v)
    return !RRN_LIKE.test(j) && !/(?<!\d)\d{13}(?!\d)/.test(j) && j.indexOf('1234567') < 0
  }

  // ── 1. 주민번호가 사업자번호·메모로 저장되지 않는다 ──
  const m1 = xlAutoMap(['업체명', '주민등록번호', '성명', '생년월일'])
  check('RRN: 주민등록번호 칸은 사업자번호로 잡히지 않는다', m1.map.bizNo === -1 && Object.values(m1.map).indexOf(1) < 0, JSON.stringify(m1.map))
  check('RRN: 느슨한 "등록번호" 칸도 사업자번호가 아니다', xlAutoMap(['업체명', '등록번호', '성명']).map.bizNo === -1)
  check('RRN: "사업자 등록 번호(필수)" 는 사업자번호', xlAutoMap(['상호', '사업자 등록 번호(필수)', '이름']).map.bizNo === 1)
  check('RRN: 모양 판별', looksLikeRrn('950115-1234567') && looksLikeRrn('950115-1******') && looksLikeRrn('메모 9501151234567 확인') && !looksLikeRrn('123-45-67890') && !looksLikeRrn('2026-01-15') && !looksLikeRrn('010-1234-5678') && !looksLikeRrn('c1/1727654400000_a.pdf'))
  check('RRN: 사업자번호 칸 값', safeBizNo('950115-1234567') === '' && safeBizNo('9501151234567') === '' && safeBizNo('123-45-67890') === '123-45-67890')
  {
    const grid = [
      ['업체명', '번호', '성명', '메모', '생년월일'],
      ['한솔테크', '950115-1234567', '김하나', '주민 9501151234567 확인', '950115-1234567'],
    ]
    const pv = buildImportPreview({ grid, headerRow: 0, map: { companyName: 0, bizNo: 1, empName: 2, memo: 3, birthDate: 4, startDate: -1, salary: -1, programName: -1, status: -1 }, clients: [{ id: 'c1', companyName: '한솔테크', businessNumber: '' }], programs: [], existing: [] })
    const row = pv.rows[0]
    check('RRN: 사업자번호 칸에 주민번호를 직접 이어도 저장 안 함', row.bizNo === '' && row.messages.some((x) => x.includes('주민번호 모양')), JSON.stringify(row))
    check('RRN: 생년월일 칸의 주민번호는 생년월일만', row.birthDate === '1995-01-15' && row.messages.some((x) => x.includes('생년월일만')))
    check('RRN: 미리보기·저장 대상 어디에도 13자리가 없다', noRrn(pv) && row.memo.includes('[주민번호 지움]'), JSON.stringify(pv.toSave))
  }
  {
    const os = { id: 'cli_a', companyName: '한솔테크', businessNumber: '123-45-67890', businessAddress: '서울', corporateNumber: '', representativeName: '', contactName: '', archivedAt: null, createdAt: '' } as unknown as ClientOpsRecord
    const saved = companyMetaOf({ id: 'cli_a', name: '한솔테크', bizNo: '950115-1234567', memo: '9501151234567', notes: [{ id: 'n1', text: '대표 주민번호 950115-1234567' }], companyDocs: [{ id: 'd', label: '통장', files: [{ path: 'cli_a/1727654400000_a.pdf' }] }] }, os)
    check('RRN: 업체 저장 — 사업자번호 칸이 주민번호면 비운다', saved.bizNo === '', JSON.stringify(saved))
    check('RRN: 업체 저장 — 어디에도 13자리 번호가 없다(파일 경로 제외)', noRrn({ ...saved, companyDocs: undefined }), JSON.stringify(saved))
    check('RRN: 업체 저장 — 파일 경로 숫자는 건드리지 않는다', JSON.stringify(saved).includes('cli_a/1727654400000_a.pdf'))
    const er = employeeRowData({ id: 'e', companyId: 'c', name: '김', memo: '950115-1234567 / 880202-2******', birthDate: '1995-01-15' })
    check('RRN: 직원 저장 — 메모의 주민번호를 지운다 · 생년월일은 둔다', noRrn(er) && er.birthDate === '1995-01-15' && !String(er.memo).includes('880202-2'), JSON.stringify(er))
  }
  check('RRN: 생년월일 칸 읽기', birthFromCell('9501151', (x) => xlNormDate(x).value).value === '1995-01-15' && birthFromCell('19950115', (x) => xlNormDate(x).value).fromRrn === false && birthFromCell('19950115', (x) => xlNormDate(x).value).value === '1995-01-15')

  // ── 2. 청년 나이: 만 34세 11개월 통과 · 35세 0개월 탈락 · 병역 가산 · 두 화면 같은 답 ──
  const gate = (birthDate: string, milMonths = 0, gender: 'male' | 'female' = 'male') => youthGate({ birthDate, gender, milMonths, elig: { e1: true }, excl: ALL_EXCL_OK, hireDate: '2026-06-01', today: '2026-06-01' })
  check('청년: 34세 10개월 통과', gate('1991-07-02').ageOk && gate('1991-07-02').ok)
  check('청년: 34세 11개월(35번째 생일 전날) 통과', gate('1991-06-02').ageOk, JSON.stringify(gate('1991-06-02')))
  check('청년: 35세 0개월(35번째 생일 당일) 탈락', !gate('1991-06-01').ageOk)
  check('청년: 15세 미만 탈락 · 15세 통과', !gate('2011-06-02').ageOk && gate('2011-06-01').ageOk)
  check('청년: 36세 0개월 · 복무 12개월 → 35세 → 탈락', !youthAgeAt('1990-06-01', '2026-06-01', 12).ok)
  check('청년: 36세 0개월 · 복무 13개월 → 34세 → 통과(복무 덕)', youthAgeAt('1990-06-01', '2026-06-01', 13).ok && youthAgeAt('1990-06-01', '2026-06-01', 13).byService)
  check('청년: 39세 11개월 · 복무 72개월 → 통과', youthAgeAt('1986-06-02', '2026-06-01', 72).ok)
  check('청년: 40세 0개월 · 복무 72개월 → 탈락(최대 만 39세)', !youthAgeAt('1986-06-01', '2026-06-01', 72).ok)
  check('청년: 복무 100개월도 6년까지만', calcMilitaryLimit(100).extMonths === 72)
  check('청년: 여성은 복무 가산을 쓰지 않는다(입력 화면과 같게)', !gate('1990-06-01', 24, 'female').ageOk && gate('1990-06-01', 24, 'male').ageOk)
  // D-215: 직원 창이 빈 칸으로 시작하므로 2000-01-01 은 진짜 생년월일이다(예전: 자리값이라 '미입력' — 2000년 1월 1일생 청년은 판정이 안 됐다)
  check('청년/D-215: 2000-01-01 은 진짜 생년월일로 판정 · 빈 칸만 미입력', gate('2000-01-01').hasBirth && gate('2000-01-01').ageOk && !gate('').ok && !gate('').hasBirth)
  check('청년: 나이(만 N세)만 알 때', youthByYears(34, 0) === 'ok' && youthByYears(35, 0) === 'fail' && youthByYears(14, 0) === 'fail' && youthByYears(36, 24) === 'ok' && youthByYears(36, 18) === 'border' && youthByYears(40, 72) === 'fail')
  {
    // 두 화면이 서로 다른 답을 내지 않는다: 자격요건(생년월일) 통과인데 채용 진단(만 N세)이 막거나, 진단이 '충족' 인데 자격요건이 떨어뜨리는 일 없음
    let disagree = ''
    for (let y = 1984; y <= 1994; y++) {
      for (const md of ['01-15', '05-31', '06-01', '06-02', '12-31']) {
        for (const mil of [0, 11, 12, 18, 24, 60, 72]) {
          const b = `${y}-${md}`
          const g = youthAgeAt(b, '2026-06-01', mil)
          const v = youthByYears(g.age, mil)
          if (g.ok && v === 'fail') disagree += `${b}/${mil}:gate ok·diag fail `
          if (!g.ok && v === 'ok') disagree += `${b}/${mil}:gate fail·diag ok `
        }
      }
    }
    check('청년: 채용 진단과 자격요건이 같은 규칙', disagree === '', disagree)
  }
  {
    const rows = diagnoseHiring({ ...BASE_ANSWERS, age: 36, milMonths: 18 }, PROGRAM_LIST)
    const yj = rowOf(rows, 'youth_jump')
    check('채용 진단: 36세·복무 18개월은 경계 → 막지 않고 ★ 확인', !!yj && yj.status === 'maybe' && yj.blockers.length === 0 && yj.cautions.some((c) => c.includes('나이 경계')), JSON.stringify(yj && { s: yj.status, b: yj.blockers, c: yj.cautions }))
    const ans = buildAnswers({ situation: 'new', cats: ['청년'], specials: [], age: 'abc', gender: 'male', milMonths: 'x', region: '비수도권', companySize: '10', empType: '정규직', preApply: true, noLayoff: true, aboveFloor: true, youthEligible: true })
    const yj2 = rowOf(diagnoseHiring(ans, PROGRAM_LIST), 'youth_jump')
    check('채용 진단: 나이 "abc" 는 통과하지 않는다', ans.age === null && !!yj2 && yj2.reasons.indexOf('나이 요건 충족') < 0 && yj2.status !== 'recommend' && yj2.cautions.some((c) => c.includes('나이 미입력')), JSON.stringify(yj2 && { s: yj2.status, r: yj2.reasons, c: yj2.cautions }))
  }

  // ── 11. 청년도약 5인 이상 우선지원대상기업 ──
  {
    const small = rowOf(diagnoseHiring({ ...BASE_ANSWERS, companySize: 3 }, PROGRAM_LIST), 'youth_jump')
    check('청년도약: 피보험자 3명 → 가능성 높음으로 올리지 않고 ★', !!small && small.status === 'maybe' && small.cautions.some((c) => c.includes('5인 미만')), JSON.stringify(small && { s: small.status, c: small.cautions }))
    const unknown = rowOf(diagnoseHiring({ ...BASE_ANSWERS, companySize: null }, PROGRAM_LIST), 'youth_jump')
    check('청년도약: 규모 모름 → ★ 확인 문구', !!unknown && unknown.cautions.some((c) => c.includes('회사 규모 미입력')))
    const ok10 = rowOf(diagnoseHiring(BASE_ANSWERS, PROGRAM_LIST), 'youth_jump')
    check('청년도약: 10명이면 그대로 가능성 높음', !!ok10 && ok10.status === 'recommend' && ok10.cautions.length === 0)
  }

  // ── 3·4. 명부: 생년월일 칸이 날짜면 날짜로 · 이름 먼저 배치 ──
  {
    const grid = textToGrid(['성명,생년월일,자격취득일', '홍길동,1995-01-15,2026-01-05', '김영희,19880202,2025.07.01', '박철수,34714,2025-01-01', '이서준,1995.01.15,2025-02-01'].join('\n'))
    const emps = extractEmployees(grid, detectRoster(grid))
    check('명부: 생년월일 1995-01-15 → 그대로 (주민번호로 읽지 않음)', emps[0].birthDate === '1995-01-15' && emps[0].gender === null && emps[0].rrnMasked === null, JSON.stringify(emps[0]))
    check('명부: 19880202 · 엑셀 날짜 · 점 표기', emps[1].birthDate === '1988-02-02' && emps[2].birthDate === '1995-01-15' && emps[3].birthDate === '1995-01-15', JSON.stringify(emps.map((e) => e.birthDate)))
    check('명부: 칸 값 종류', idCellKind('950115-1******') === 'rrn' && idCellKind('9501151') === 'rrn' && idCellKind('9501151234567') === 'rrn' && idCellKind('1995-01-15') === 'date' && idCellKind('19950115') === 'date' && idCellKind('abc') === 'none')
  }
  {
    const nameFirst = ['성명 주민등록번호 국민연금 건강보험 산재보험 고용보험', '홍길동 980310-1****** 2026-01-05 2026-01-05 2026-01-05 2026-01-05', '김영희 860201-2****** 2020-03-01 2020-03-01 - -', '박철수 900101-1234567 2025.08.01 2025.08.01 2025.08.01 2025.08.01']
    for (const [label, text] of [['줄 나눔', nameFirst.join('\n')], ['한 줄', nameFirst.join(' ')]] as const) {
      const r = parseRosterText(text)
      const e = r.employees
      check(`명부 이름 먼저(${label}): 이름이 제자리`, e.length === 3 && e[0].name === '홍길동' && e[1].name === '김영희' && e[2].name === '박철수', JSON.stringify(e.map((x) => x.name)))
      check(`명부 이름 먼저(${label}): 입사일이 제자리`, e[0]?.hireDate === '2026-01-05' && e[1]?.hireDate === '2020-03-01' && e[2]?.hireDate === '2025-08-01', JSON.stringify(e.map((x) => x.hireDate)))
      check(`명부 이름 먼저(${label}): 보험 칸`, !!e[1]?.ins && e[1].ins.np && e[1].ins.hi && !e[1].ins.wc && !e[1].ins.ei && !!e[0]?.ins && e[0].ins.ei, JSON.stringify(e.map((x) => x.ins)))
      check(`명부 이름 먼저(${label}): 생년월일·성별 · 뒷자리 없음`, e[2]?.birthDate === '1990-01-01' && e[2]?.gender === 'M' && e[1]?.gender === 'F' && JSON.stringify(r).indexOf('1234567') < 0)
    }
    const glued = parseRosterText('980310-1****** 2026-01-05 2026-01-05 2026-01-05 2026-01-05 홍길동')
    check('명부: 가린 번호 뒤 날짜를 번호에 붙이지 않는다', glued.employees[0]?.hireDate === '2026-01-05' && glued.employees[0]?.name === '홍길동', JSON.stringify(glued.employees[0]))
    const glued2 = parseRosterText('홍길동 980310-1234567 2026-01-05 2026-01-05 2026-01-05 2026-01-05')
    check('명부: 전체 번호 뒤 날짜도 온전', glued2.employees[0]?.hireDate === '2026-01-05' && glued2.employees[0]?.name === '홍길동', JSON.stringify(glued2.employees[0]))
  }

  // ── 5·6·9. 급여 · 최저임금 ──
  check('최저임금: 2,156,879원 · 40시간 → 미달', checkWage(2156879, 40)?.isAboveMin === false && checkWage(2156879, 40)?.hourlyWage === 10319, JSON.stringify(checkWage(2156879, 40)))
  check('최저임금: 2,156,880원 · 40시간 → 충족', checkWage(2156880, 40, '2026-12-31')?.isAboveMin === true)
  check('최저임금: 급여 계산기도 같은 판정', computePayroll(2156879, 40, 1, '2026-12-31')?.isAboveMin === false && computePayroll(2156880, 40, 1, '2026-12-31')?.isAboveMin === true && computePayroll(2236299, 40, 1, '2027-01-25')?.isAboveMin === false && computePayroll(2236300, 40, 1, '2027-01-25')?.isAboveMin === true)
  check('최저임금: 음수 급여는 계산 안 함', checkWage(-100, 40) === null)

  // ── 7. 세액공제 ──
  {
    const e = estimateTaxCredit({ prevTotal: 10, curTotal: 11, prevYouth: 0, curYouth: 3, unitYouth: 1450, unitNormal: 850 })
    check('세액공제: 청년 증가는 전체 증가를 넘지 않는다', e.incYouth === 1 && e.incNormal === 0 && e.creditYouth === 14500000 && e.creditTotal === 14500000 && e.overYouth, JSON.stringify(e))
  }
  {
    const young = classifyEmployee({ ...ROSTER[0], birthDate: '1991-03-01', hireDate: '2026-01-05' }, { baseDate: BASE })
    check('세액공제·명부: 입사 때 34세면 청년 (지금 35세여도)', young.age === 35 && young.hireAge === 34 && young.isYouth, JSON.stringify({ a: young.age, h: young.hireAge, y: young.isYouth }))
    const older = classifyEmployee({ ...ROSTER[0], birthDate: '1990-12-01', hireDate: '2026-04-01' }, { baseDate: BASE })
    check('명부: 입사 때 35세 남성 → 청년 아님 · 복무 확인 ★', !older.isYouth && older.candidates.some((c) => c.key === 'youth_jump' && c.level === 'more' && c.note.includes('★')))
  }

  // ── 8·12. 날짜 ──
  check('날짜: 1월 31일 + 1개월 = 2월 28일', addMo('2026-01-31', 1) === '2026-02-28', addMo('2026-01-31', 1))
  check('날짜: 윤년 1월 31일 + 1개월 = 2월 29일', addMo('2028-01-31', 1) === '2028-02-29')
  check('날짜: 2월 29일 + 12개월 = 2월 28일', addMo('2024-02-29', 12) === '2025-02-28', addMo('2024-02-29', 12))
  check('날짜: 8월 31일 + 6개월 = 2월 28일 · 3월 31일 - 1개월', addMo('2025-08-31', 6) === '2026-02-28' && addMo('2026-03-31', -1) === '2026-02-28')
  check("날짜: '2026.1.15' · '2026-1-5' · 시각 붙은 값", addMo('2026.1.15', 6) === '2026-07-15' && addMo('2026-1-5', 1) === '2026-02-05' && addMo('2026-01-15T10:30:00', 6) === '2026-07-15' && toYMD('2026년 1월 15일') === '2026-01-15', addMo('2026.1.15', 6))
  check("날짜: '2026.1.15' D-day 가 하루 앞당겨지지 않는다", getDdayFrom('2026.1.15', new Date(2026, 0, 15, 23, 30)) === 0 && getDdayFrom('2026-01-15', new Date(2026, 0, 15, 0, 5)) === 0 && getDdayFrom('2026-01-16', new Date(2026, 0, 15, 23, 59)) === 1)
  {
    const sch = roundSchedule('2026.1.15', DEFAULT_PROGRAMS.youth_jump, new Date(2026, 6, 10, 9, 0), [false, false, false])
    check("날짜: '2026.1.15' 입사 → 1회차 2026-07-15 · D-5", sch.rows[0].date === '2026-07-15' && sch.rows[0].dday === 5, JSON.stringify(sch.rows[0]))
  }
  {
    let threw = false
    let out: unknown[] = []
    try {
      out = [addMo('2026-02-31', 1), addMo('abc', 3), addMo('2026-13-01', 1), getDdayFrom('abc', new Date()), fD('abc'), calcAgeDetailed('abc', '2026-01-01'), roundSchedule('abc', DEFAULT_PROGRAMS.youth_jump, new Date()).rows[0].dday, simulate(DEFAULT_PROGRAMS.youth_jump, 1, 'abc').monthly.length]
    } catch {
      threw = true
    }
    check('날짜: 잘못된 날짜는 던지지 않고 빈값', !threw && out[0] === '' && out[1] === '' && out[2] === '' && out[3] === null && out[4] === '' && out[5] === null && out[6] === null && out[7] === 3, JSON.stringify(out))
  }
  check('날짜: 명부 normDate 는 2026-02-31 을 거른다', normDate('2026-02-31') === null && normDate('2024-02-29') === '2024-02-29' && normDate('2025-02-29') === null && xlNormDate('2026-02-31').ok === false)
  check('날짜: parseJumin 은 없는 날짜를 거른다', parseJumin('9513011') === null && parseJumin('9502301') === null)
  check('날짜: 명부 발급 경과일은 시간대와 무관', rosterStaleness('2026-05-20', new Date(2026, 5, 1, 0, 0))?.days === 12 && rosterStaleness('2026-05-20', new Date(2026, 5, 1, 23, 59))?.days === 12)
  check('날짜: 월별 수령은 지급일 달 (1일도)', monthlyReceived([{ ...({} as EmpRecord), id: 'm', clientId: 'c', name: 'x', hireDate: '2026-01-01', birthDate: '', empType: '정규직', programId: 'youth_jump', stage: 'inprogress', docs: [], memo: '', rounds: [{ month: 6, amount: 100, label: '1', isPaid: true, received: 100, paidDate: '2026-07-01' }] }], 2026)[6].received === 100)

  // ── 8. 일괄등록: 주민번호가 없으면 모르는 채로 ──
  {
    const rows = parseBulkPaste(['이름\t주민번호앞7자리\t입사일\t연락처\t이메일\t지원금ID', '김하나\t\t2026.3.2\t010\ta@b.kr\tyouth_jump', '박둘\t9501011\t2026-03-02\t\t\tyouth_jump', '최셋\t9513011\t2026-02-31\t\t\tnone'].join('\n'), { youth_jump: {} })
    check('일괄등록: 주민번호 없으면 생년월일·성별 비움 (2000-01-01·남 아님)', rows[0].birthDate === '' && rows[0].gender === '' && rows[0].startDate === '2026-03-02', JSON.stringify(rows[0]))
    check('일괄등록: 앞 7자리는 생년월일·성별로만', rows[1].birthDate === '1995-01-01' && rows[1].gender === 'male' && JSON.stringify(rows).indexOf('9501011') < 0)
    check('일괄등록: 없는 날짜 · 모르는 지원금', rows[2].birthDate === '' && rows[2].startDate === '' && rows[2].programId === 'youth_jump')
  }

  // ── 12. 급여 글자 읽기 ──
  check('급여 칸: 3,000,000.00 · 2500000.5 · 280만 · 1억2천만 · 음수 · 글자', parseMoneyCell('3,000,000.00') === 3000000 && parseMoneyCell('2500000.5') === 2500000 && parseMoneyCell('280만') === 2800000 && parseMoneyCell('280만 원') === 2800000 && parseMoneyCell('2,800,000원') === 2800000 && parseMoneyCell('1억2천만') === 120000000 && parseMoneyCell('-100') === 0 && parseMoneyCell('abc') === 0 && parseMoneyCell(2800000) === 2800000, [parseMoneyCell('3,000,000.00'), parseMoneyCell('2500000.5'), parseMoneyCell('280만'), parseMoneyCell('1억2천만')].join(','))

  // ── 10. 회차 합 ≠ 규칙표 총액 — 목록을 드러낸다 (금액은 짐작해 고치지 않음 · ★ 표시) ──
  {
    const mismatched = PROGRAM_LIST.filter((p) => roundsMismatch(p)).map((p) => `${p.id}(회차 합 ${roundsSum(p)} / 총액 ${p.totalAmount})`)
    console.log(`  ★ 회차별 금액 확인 필요: ${mismatched.join(' · ')}`)
    // D-334 계속고용은 3년 12분기 회차로 총액과 맞췄다
    check('회차 합 ≠ 총액 목록이 정확히 이 셋', PROGRAM_LIST.filter((p) => roundsMismatch(p)).map((p) => p.id).join() === 'work_exp,disabled_emp,replace_worker', mismatched.join(' · '))

    // ── D-981 육아 네 가지 — 단가는 고시 별표 5 · 나눠 주는 방식은 시행령 제29조 · 별지 서식 작성방법(휴직 · 단축 중 3개월마다 절반 · 나머지 절반은 끝난 뒤 6개월 계속 고용) ──
    const pl = DEFAULT_PROGRAMS.parental_leave
    const pr = DEFAULT_PROGRAMS.parental_reduce
    const rw = DEFAULT_PROGRAMS.replace_worker
    const ws = DEFAULT_PROGRAMS.work_share
    const shape = (p: Program) => p.rounds.map((r) => `${r.month}:${r.amount}`).join()
    check('D-981 육아휴직 지원금: 3 · 6 · 9 · 12개월 45만씩(절반) + 18개월째 나머지 180만 — 합 360만 = 총액 · 예전 "3개월마다 90만"(휴직 중 전액) 아님', shape(pl) === '3:450000,6:450000,9:450000,12:450000,18:1800000' && roundsSum(pl) === 3600000 && !roundsMismatch(pl) && pl.rounds[4].label.includes('복직 6개월 뒤'), shape(pl))
    check('D-981 단축 지원금: 같은 꼴(나머지는 단축 끝 6개월 뒤) · "남성 +10만" 이 아니라 "처음 허용한 사업장 세 번째까지 월10만" · 확인 안 된 직원 급여 숫자 0', shape(pr) === shape(pl) && pr.rounds[4].label.includes('단축 끝') && !pr.note.includes('남성') && pr.note.includes('처음 허용한 사업장') && !pr.note.includes('250만') && pr.note.includes('직원 본인 신청'), pr.note)
    check('D-981 대체인력: 30인이상 130만 · 단축 대체 120만 · 80% · 인수인계 · 2026년부터 쓰는 동안 전액 · 예전 "최대15개월" · "즉시 선지급" 0 · 월 최대 140만 표시 그대로', rw.note.includes('30인이상 130만') && rw.note.includes('120만') && rw.note.includes('80%') && rw.note.includes('인수인계') && rw.note.includes('쓰는 동안') && !rw.note.includes('최대15개월') && !rw.note.includes('즉시') && fProgramAmt(rw) === '월 최대 140만 원' && rw.note.includes('2025년 이전에 뽑은 대체인력은 ★'), rw.note)
    check('D-981 업무분담: 30인이상 40만 · 단축 20만 · 준 수당만큼 · 확인 항목 "(30인미만)" 0 · 우선지원대상기업 · 총액은 한 달 예시 그대로(원본 화면 등록 직원 예상액을 바꾸지 않게) · 표시는 월 최대 60만', ws.note.includes('30인이상 40만') && ws.note.includes('단축 20만') && ws.note.includes('준 업무분담 수당만큼') && !PROGRAM_CHECKLISTS.work_share.some((x) => x.includes('(30인미만)')) && PROGRAM_CHECKLISTS.work_share[0].includes('우선지원대상기업') && ws.totalAmount === 600000 && fProgramAmt(ws) === '월 최대 60만 원', [ws.totalAmount, fProgramAmt(ws)])
    check('D-981 회차를 세는 날 이름 — 입사일이 아니라 휴직 · 단축 · 대체인력 사용 · 업무분담 시작일(다른 지원금은 없음)', pl.roundBase === '휴직 시작일' && pr.roundBase === '단축 시작일' && rw.roundBase === '대체인력 사용 시작일' && ws.roundBase === '업무분담 시작일' && PROGRAM_LIST.filter((p) => p.roundBase).length === 4)
    const plSch = roundSchedule('2026-03-02', pl, new Date('2026-12-20T00:00:00'))
    check('D-981 회차 일정: 휴직 3/2 시작 → 6/2 · 9/2 · 12/2 · 다음 해 3/2 각 45만 · 9/2 나머지 180만 · 총 360만 · 지난 회차는 "신청 지연"(기한을 문서로 세지 않음 — 만료 0)', plSch.rows.map((r) => r.date).join() === '2026-06-02,2026-09-02,2026-12-02,2027-03-02,2027-09-02' && plSch.total === 3600000 && plSch.rows.filter((r) => r.kind === '신청 지연').length === 3 && plSch.expired === 0, plSch.rows.map((r) => `${r.date}:${r.kind}`))
    const origLine = (id: string) => origSubsidySrc.split('\n').find((l) => l.includes(`${id}:{id:"${id}"`)) ?? ''
    check('D-981 원본 화면 사본도 같은 값(총액 · 회차 · 글) · 확인 항목', [pl, pr, rw, ws].every((p) => {
      const line = origLine(p.id)
      return line.includes(`totalAmount:${p.totalAmount},`) && line.includes(`note:${JSON.stringify(p.note)}`) && p.rounds.every((r) => line.includes(`{month:${r.month},amount:${r.amount},label:${JSON.stringify(r.label)}}`))
    }) && origSubsidySrc.includes('work_share:["우선지원대상기업 여부 · 피보험자 30인 미만 · 이상 확인 (단가가 다름)"'))
    const simPl = simulate(pl, 1, '2026-01-01')
    check('D-981 시뮬레이터: 육아휴직 1명 = 360만(회차 합 = 총액 · ★ 없음)', simPl.perPerson === 3600000 && !simPl.mismatch)
    const sim = simulate(DEFAULT_PROGRAMS.work_exp, 2, '2026-01-01')
    check('시뮬레이터: 1인당 = 회차 합 (총수령액과 같은 숫자) + ★', sim.perPerson === 800000 && sim.total === 1600000 && sim.mismatch && sim.tableTotal === 1400000 && simulationText('미래내일 일경험', 2, sim).includes('★ 회차별 금액 확인 필요'))
    const yj = simulate(DEFAULT_PROGRAMS.youth_jump, 1, '2026-01-01')
    check('시뮬레이터: 청년도약은 회차 합 = 총액', !yj.mismatch && yj.perPerson === 7200000 && yj.total === 7200000 && !simulationText('청년', 1, yj).includes('★'))
  }
}

// D-1076 기본 설명을 고치면 그 전 글은 oldNotes 에 — 저장된 표가 '사람이 고친 것' 으로 오해받지 않게
check('D-1076 예전 기본 설명을 알아본다 · 지금 글은 예전 글이 아니다 · 사람이 고친 글은 그대로', Object.entries(OLD_NOTES).every(([id, list]) => list.length > 0 && list.every((n) => n !== DEFAULT_PROGRAMS[id].note && isOldNote(id, n))) && Object.keys(OLD_NOTES).length === 9 && !isOldNote('emp_promo', DEFAULT_PROGRAMS.emp_promo.note) && !isOldNote('emp_promo', '우리 메모'))

// ── D-137: 15개 지원금 × 맞는 경우 / 안 맞는 경우 (채용 진단 표) ──
{
  const TYPES = ['정규직', '계약직', '인턴'] as const
  const fails: string[] = []
  const table: string[] = []
  // D-1076 일자리 함께하기는 신규 지원이 끝났다 — 어떤 조건이어도 '제외' 와 그 까닭
  const closed = diagnoseHiring({ ...BASE_ANSWERS, cats: ['재직'], specials: [] }, PROGRAM_LIST, '2027-01-02').find((r) => r.program.id === 'job_sharing')
  check('D-1076 일자리 함께하기 — 새로 신청을 받지 않아 권하지 않는다', closed?.status === 'exclude' && closed.blockers[0].startsWith('새로 신청을 받지 않아요'), JSON.stringify(closed))
  for (const p of PROGRAM_LIST.filter((x) => x.id !== 'job_sharing')) {
    const m = p.match
    const fit: HiringAnswers = {
      ...BASE_ANSWERS,
      cats: [m.cats[0]],
      specials: m.special ? [m.special[0]] : [],
      age: m.ageMin === 60 ? 62 : m.ageMin === 55 ? 60 : m.ageMax === 34 ? 29 : 40,
      gender: m.gender === 'female' ? 'female' : 'male',
      empType: m.empTypes[0],
      companySize: m.companyMin != null ? m.companyMin + 5 : m.companyMax != null ? Math.min(10, m.companyMax - 1) : 10,
    }
    const row = diagnoseHiring(fit, [p], '2026-12-31')[0]
    // 맞는 경우: 막는 것 0 · 제외 아님
    if (row.blockers.length || row.status === 'exclude') fails.push(`${p.id} 맞는 경우인데 ${row.status} ${row.blockers.join('/')}`)
    const cases: [string, Partial<HiringAnswers>, boolean][] = []
    if (m.ageMin != null) cases.push(['나이 모자람', { age: m.ageMin - 1 }, true])
    if (m.ageMax != null) cases.push(['나이 넘음', { age: m.milExtend ? 40 : m.ageMax + 1 }, true])
    if (m.gender === 'female') cases.push(['남성', { gender: 'male' }, true])
    const wrongType = TYPES.find((t) => m.empTypes.indexOf(t) < 0)
    if (wrongType) cases.push([`채용형태 ${wrongType}`, { empType: wrongType }, true])
    if (m.companyMax != null) cases.push([`${m.companyMax}인`, { companySize: m.companyMax }, true])
    if (m.companyMin != null) cases.push([`${m.companyMin - 1}인`, { companySize: m.companyMin - 1 }, true])
    if (m.preApply) cases.push(['사전신청 안 함', { preApply: false }, p.id !== 'youth_jump'])
    if (m.bosuFloor) cases.push(['보수 124만 아래', { aboveFloor: false }, true])
    // 감원은 제한 규정이 있는 지원금에만 '안 맞는 경우' 다 — 그 밖의 지원금은 감원 이력만으로 낮추지 않는다
    const layoffBlocks = layoffRuleOf(p.id).kind === 'restricted'
    if (layoffBlocks) cases.push(['최근 감원', { noLayoff: false }, true])
    else {
      const r0 = diagnoseHiring({ ...fit, noLayoff: false }, [p], '2026-12-31')[0]
      if (r0.blockers.length || r0.status !== row.status) fails.push(`${p.id} 감원 제한이 없는데 낮춤 ${r0.status} ${r0.blockers.join('/')}`)
    }
    let n = 0
    for (const [label, patch, mustBlock] of cases) {
      const r = diagnoseHiring({ ...fit, ...patch }, [p], '2026-12-31')[0]
      n++
      // 안 맞는 경우: 절대 '가능성 높음' 이 아니다. 막는 조건이면 막는 이유가 적힌다
      if (r.status === 'recommend') fails.push(`${p.id} ${label} → recommend`)
      if (mustBlock && !r.blockers.length) fails.push(`${p.id} ${label} → 막는 이유 없음`)
    }
    table.push(`${p.id}:${row.status}/${n}`)
  }
  console.log(`  15개 표: ${table.join(' ')}`)
  check('15개 지원금이 다 있다', PROGRAM_LIST.length === 15, String(PROGRAM_LIST.length))
  check('15개 × 맞는 경우는 막힘 없음 · 안 맞는 경우는 가능성 높음 아님 + 막는 이유', fails.length === 0, fails.join(' | '))
  // 청년 나이 경계(병역 가산): 34세 통과 · 35세 남 복무 없음 막힘 · 청년 아닌 유형은 청년 지원금 가능성 높음 아님
  const y35 = diagnoseHiring({ ...BASE_ANSWERS, age: 35, milMonths: 0 }, PROGRAM_LIST).find((r) => r.program.id === 'youth_jump')
  check('청년도약 35세 복무 없음 → 막힘', !!y35 && y35.blockers.includes('나이 요건 미충족') && y35.status !== 'recommend')
  const notYouth = diagnoseHiring({ ...BASE_ANSWERS, cats: ['고령자'], age: 62 }, PROGRAM_LIST).find((r) => r.program.id === 'youth_jump')
  check('고령자 62세 → 청년도약 가능성 높음 아님', !!notYouth && notYouth.status !== 'recommend')
}

// ── D-137: 입사일로 본 신청 기한 (대표: '몇 년 전에 입사했는데 대상자로 뜨면 안 된다') ──
{
  const T = '2026-06-15'
  const yj = (hd: string, today = T) => hireWindowOf('youth_jump', hd, today)
  check('기한: 청년도약 3개월 = 입사 3개월 되는 날까지', yj('2026-03-15').state === 'open' && yj('2026-03-15').deadline === '2026-06-15' && yj('2026-03-15').daysLeft === 0)
  check('  하루 지나면 닫힘', yj('2026-03-14').state === 'closed' && hireWindowBlocks(yj('2026-03-14')) && yj('2026-03-14').text.includes('지남'))
  check('  입사 1주 · 입사 예정은 열림', yj('2026-06-08').state === 'open' && yj('2026-07-01').state === 'open')
  check('  2년 전 · 6년 전 입사는 닫힘', yj('2024-06-15').state === 'closed' && yj('2020-03-01').state === 'closed' && yj('2020-03-01').monthsSinceHire === 75)
  check('  말일 입사: 11/30 → 2/28(평년) 까지', yj('2025-11-30', '2026-02-28').state === 'open' && yj('2025-11-30', '2026-03-01').state === 'closed' && yj('2025-11-30').deadline === '2026-02-28')
  check('  말일 입사: 2023-11-30 → 2024-02-29(윤년)', hireWindowOf('youth_jump', '2023-11-30', '2024-02-29').state === 'open' && hireWindowOf('youth_jump', '2023-11-30', '2024-03-01').state === 'closed')
  check('  입사일 모름 · 없는 날짜 → 판단 안 함(unknown)', yj('').state === 'unknown' && yj('2026-02-31').state === 'unknown' && !hireWindowBlocks(yj('')))
  check('  여러 모양 날짜(2026.3.15 · 20260315)', yj('2026.3.15').state === 'open' && yj('20260315').state === 'open')
  // 고용촉진장려금 첫 신청 — 2026.6.30 까지 고용은 12개월 · 2026.7.1 부터 고용은 1년 6개월(시행규칙 제45조 · 고시 제19조 · 경과규정)
  const ep = (hd: string, today: string) => hireWindowOf('emp_promo', hd, today)
  check('  고용촉진 12개월(2026.6.30 까지 고용) — 알리는 기한은 12개월 되는 날의 전날 · 닫힘은 그날이 지난 뒤 · ★ 없음', ep('2025-06-15', T).state === 'open' && ep('2025-06-15', T).deadline === '2026-06-14' && ep('2025-06-15', T).daysLeft === 0 && ep('2025-06-14', T).state === 'closed' && !ep('2025-06-14', T).text.includes('★확인') && ep('2025-06-15', T).months === 12)
  check('  고용촉진 경계: 2026-06-30 고용 = 12개월(알림 2027-06-29 · 닫힘 2027-07-01) · 2026-07-01 고용 = 1년 6개월(알림 2027-12-31 · 닫힘 2028-01-02)', ep('2026-06-30', '2027-06-30').state === 'open' && ep('2026-06-30', '2027-06-30').deadline === '2027-06-29' && ep('2026-06-30', '2027-07-01').state === 'closed' && ep('2026-07-01', '2027-07-02').state === 'open' && ep('2026-07-01', '2028-01-01').deadline === '2027-12-31' && ep('2026-07-01', '2028-01-01').state === 'open' && ep('2026-07-01', '2028-01-01').daysLeft === 0 && ep('2026-07-01', '2028-01-02').state === 'closed' && ep('2026-07-01', '2028-01-01').months === 18)
  check('  고용촉진 전날 · 당일 · 다음 날(18개월 — 9/10 고용 → 알림 2028-03-09)', ep('2026-09-10', '2028-03-08').daysLeft === 1 && ep('2026-09-10', '2028-03-09').daysLeft === 0 && ep('2026-09-10', '2028-03-10').state === 'open' && ep('2026-09-10', '2028-03-10').daysLeft === 0 && ep('2026-09-10', '2028-03-11').state === 'closed')
  check('  고용촉진 말일 · 윤년: 2026-08-31 고용 → 2028-02-29 의 전날(2/28) · 3/1 닫힘 · 2027-08-31 고용 → 2029-02-27 · 3/1 닫힘', ep('2026-08-31', '2028-02-29').deadline === '2028-02-28' && ep('2026-08-31', '2028-02-29').state === 'open' && ep('2026-08-31', '2028-03-01').state === 'closed' && ep('2027-08-31', '2029-02-28').deadline === '2029-02-27' && ep('2027-08-31', '2029-02-28').state === 'open' && ep('2027-08-31', '2029-03-01').state === 'closed')
  check('  고용촉진은 참여신청이 아니라 첫 신청 — 알약 · 꼬리 글 · 청년도약 3개월은 규칙표에서(그대로 3개월 되는 날까지)', enrollBadgeText(ep('2026-07-01', '2027-12-20')) === '첫 신청 D-11 (12/31까지)' && enrollBadgeText(ep('2025-01-01', T)) === '첫 신청 기한 지남' && enrollSpanText(ep('2026-07-01', '2027-12-20')) === '(입사 후 1년 6개월)' && enrollSpanText(ep('2025-12-20', T)) === '(입사 후 1년)' && enrollSpanText(yj('2026-06-08')) === '(입사 후 3개월)' && yj('2026-06-08').label === '참여신청' && CLAIM_RULES.youth_jump.participate.kind === 'within' && yj('2026-03-15').deadline === '2026-06-15')
  check('  사전 약정 지원금(새일 · 시니어 인턴 · 일경험): 이미 채용 → 막힘 · 채용 예정 → 열림', ['saeil_women', 'senior_intern', 'work_exp'].every((k) => hireWindowOf(k, '2026-06-01', T).state === 'preOnly' && hireWindowOf(k, '2026-06-15', T).state === 'preOnly' && hireWindowOf(k, '2026-07-01', T).state === 'open'))
  check('  입사일과 상관없는 지원금(계속고용 · 육아 · 고용유지 등) → na', ['senior_continue', 'parental_leave', 'emp_retention', 'worklife45', 'disabled_emp'].every((k) => hireWindowOf(k, '2010-01-01', T).state === 'na' && !hireWindowBlocks(hireWindowOf(k, '2010-01-01', T))))
  check('  확인한 기준은 청년도약 3개월 · 고용촉진 첫 신청 둘(나머지 ★)', Object.entries(HIRE_WINDOWS).filter(([, r]) => r.confirmed).map(([k]) => k).join() === 'youth_jump,emp_promo')
  check('  꽉 찬 개월: 1/31→2/28 = 1 · 3/15→6/14 = 2 · 앞날 = 0', fullMonthsSince('2026-01-31', '2026-02-28') === 1 && fullMonthsSince('2026-03-15', '2026-06-14') === 2 && fullMonthsSince('2026-07-01', '2026-06-15') === 0)
  check('  Date 로 넘겨도 같은 날(현지 기준)', hireWindowOf('youth_jump', '2026-03-15', new Date(2026, 5, 15, 23, 59)).state === 'open' && hireWindowOf('youth_jump', '2026-03-15', new Date(2026, 5, 16, 0, 1)).state === 'closed')

  // 청년 자격요건(직원 한 명 화면) — 기한 지나면 '대상자 예상' 이 나오지 않는다. 이미 참여 중이면 회차대로
  const g = (hireDate: string, enrolled = false) => youthGate({ birthDate: '1998-03-10', gender: 'female', milMonths: 0, elig: { e1: true }, excl: ALL_EXCL_OK, hireDate, today: T, enrolled })
  check('자격요건: 입사 1개월 → 대상자 예상', g('2026-05-15').ok && !g('2026-05-15').hireWindowBlocked)
  check('자격요건: 입사 2년 → 대상자 아님(기한 지남 문구)', !g('2024-06-01').ok && g('2024-06-01').hireWindowBlocked && g('2024-06-01').hireWindowText.includes('기한'))
  check('자격요건: 입사 2년이어도 이미 참여 중이면 막지 않음', g('2024-06-01', true).ok && !g('2024-06-01', true).hireWindowBlocked)
}

// ── D-137: 무작위 명부 500명 × 기준일 여럿 — 기한 지난 사람이 후보로 나오지 않는다 ──
{
  let seed = 137
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  const pad = (n: number) => String(n).padStart(2, '0')
  const rdate = (y0: number, y1: number) => { const y = y0 + Math.floor(rnd() * (y1 - y0 + 1)); const mo = 1 + Math.floor(rnd() * 12); const d = 1 + Math.floor(rnd() * 31); return `${y}-${pad(mo)}-${pad(Math.min(d, new Date(y, mo, 0).getDate()))}` }
  const bases = ['2026-01-31', '2026-03-01', '2026-06-15', '2026-09-29', '2026-12-31']
  const bad: string[] = []
  let youthCand = 0, youthExp = 0, total = 0
  for (const b of bases) {
    const emps: RosterEmployee[] = []
    for (let i = 0; i < 100; i++) {
      const gender = rnd() < 0.5 ? 'M' : 'F'
      const hireDate = rnd() < 0.08 ? null : rnd() < 0.4 ? rdate(2026, 2026) : rdate(2010, 2025)
      emps.push({ name: `직원${i}`, birthDate: rdate(1955, 2006), gender, rrnMasked: null, hireDate, loseDate: null, statusRaw: '취득', insuranceRaw: '국민·건강·산재·고용', workplace: '', bizNo: '', ins: { np: true, hi: true, wc: true, ei: true }, insKnown: { np: true, hi: true, wc: true, ei: true } })
    }
    for (const e of emps) {
      total++
      const d = classifyEmployee(e, { baseDate: b })
      for (const c of d.candidates) {
        const w = hireWindowOf(c.key, e.hireDate, b)
        if (hireWindowBlocks(w)) bad.push(`${b} ${e.hireDate} ${c.key}`)
        if (c.key === 'youth_jump' && e.hireDate && (fullMonthsSince(e.hireDate, b) ?? 0) >= 4) bad.push(`${b} 청년 ${e.hireDate} 입사 ${fullMonthsSince(e.hireDate, b)}개월`)
        if (c.key === 'emp_promo' && e.hireDate && (fullMonthsSince(e.hireDate, b) ?? 0) >= 13) bad.push(`${b} 고용촉진 ${e.hireDate}`)
        if (c.key === 'emp_promo' && !e.hireDate) bad.push(`${b} 고용촉진 입사일 모름`)
        if ((c.key === 'saeil_women' || c.key === 'senior_intern') && e.hireDate && e.hireDate <= b) bad.push(`${b} ${c.key} 이미 채용 ${e.hireDate}`)
        if (!e.hireDate && c.level !== 'more' && HIRE_WINDOWS[c.key]?.enrollMonths != null) bad.push(`${b} 입사일 모름인데 ${c.key}:${c.level}`)
        if (c.key === 'youth_jump') youthCand++
      }
      if (d.expired.some((c) => c.key === 'youth_jump')) youthExp++
      if (d.expired.some((c) => d.candidates.some((k) => k.key === c.key))) bad.push(`${b} 후보와 뺀 목록에 같은 지원금`)
    }
    const a = analyzeRoster(emps, { baseDate: b })
    const cand = a.subsidySummary.find((s) => s.key === 'youth_jump')
    const recount = emps.map((e) => classifyEmployee(e, { baseDate: b })).filter((d) => d.active && d.candidates.some((c) => c.key === 'youth_jump' && c.level !== 'more')).length
    if (cand && cand.candidateCount !== recount) bad.push(`${b} 요약 청년도약 ${cand.candidateCount} ≠ ${recount}`)
  }
  console.log(`  무작위 명부 ${total}명: 청년도약 후보 ${youthCand} · 기한 지나 뺌 ${youthExp}`)
  check('무작위 명부 500명: 기한 지난 사람은 어떤 지원금 후보에도 없다', bad.length === 0, bad.slice(0, 8).join(' | '))
  check('무작위 명부: 청년도약 후보와 뺀 사람이 둘 다 나온다(시험이 헛돌지 않음)', youthCand > 0 && youthExp > 0, `${youthCand}/${youthExp}`)
}

// ── D-138: 명부 → 참여신청 기한 · 직원 등록 · 등록 직원 기한 ──
{
  const T = '2026-09-29'
  const mk = (name: string, birthDate: string, gender: 'M' | 'F', hireDate: string | null, statusRaw = '취득'): RosterEmployee => ({ name, birthDate, gender, rrnMasked: null, hireDate, loseDate: null, statusRaw, insuranceRaw: '국민·건강·산재·고용', workplace: '', bizNo: '', ins: { np: true, hi: true, wc: true, ei: true }, insKnown: { np: true, hi: true, wc: true, ei: true } })
  const roster = [
    mk('가청년', '1998-03-10', 'M', '2026-08-03'),
    mk('나청년', '2000-05-10', 'F', '2026.7.1'),
    mk('다오래', '1999-01-01', 'M', '2023-03-02'),
    mk('라모름', '1999-01-01', 'M', null),
    mk('마고령', '1965-05-01', 'M', '2026-08-01'),
    mk('바퇴사', '1999-01-01', 'F', '2026-08-15', '상실'),
    mk('사예정', '2001-02-02', 'M', '2026-10-15'),
  ]
  const a = analyzeRoster(roster, { baseDate: T })
  const items = youthEnrollItems(a.rows, T)
  check('명부 → 참여신청: 기한 안 · 재직 · 입사일 아는 청년만(오래된 · 모름 · 고령 · 상실 뺌)', items.map((i) => i.name).join() === '나청년,가청년,사예정', items.map((i) => `${i.name}:${i.daysLeft}`).join())
  check('  기한이 가까운 사람부터 · 날짜 모양 맞춤(2026.7.1 → 2026-07-01)', items[0].name === '나청년' && items[0].hireDate === '2026-07-01' && items[0].deadline === '2026-10-01' && items[0].daysLeft === 2)
  check('  입사 예정은 입사 후 3개월까지', items[2].deadline === '2027-01-15' && items[2].gender === 'male')
  const dl = youthEnrollDeadlines(items)
  check('  업체에 붙일 기한: 사람마다 하나 · 도구 기한(todo 아님 — 다시 붙이면 바뀜) · 이름과 입사일', dl.length === 3 && dl.every((d) => !('todo' in d) && /^\d{4}-\d{2}-\d{2}$/.test(d.date)) && dl[0].title === '청년도약 참여신청 — 나청년' && dl[0].note.includes('2026-07-01'))
  const existing = [{ id: 'e1', companyId: 'c1', name: '나 청년', startDate: '2026-07-01' }, { id: 'e2', companyId: 'c2', name: '가청년', startDate: '2026-08-03' }]
  const todo = notYetRegistered(items, existing, 'c1')
  check('  이미 같은 업체에 같은 이름 + 입사일이면 다시 만들지 않음(다른 업체는 상관없음)', todo.map((i) => i.name).join() === '가청년,사예정')
  const rec = youthEmployeeRecord(items[1], 'c1', DEFAULT_PROGRAMS.youth_jump as never, 'emp-1')
  check('  등록 모양: 청년도약 · 준비 · 회차 3개 · 720만 · 서류', rec.programId === 'youth_jump' && rec.status === 'preparing' && (rec.rounds as unknown[]).length === 3 && rec.totalExpected === 7200000 && (rec.employeeDocs as unknown[]).length > 0 && rec.startDate === '2026-08-03')
  const row = employeeRowData(rec)
  const back = toOrigEmployee({ id: 'emp-1', clientId: 'c1', data: row })
  check('  모듈 기록으로 저장 → 원본 화면이 같은 직원으로 읽음', back.name === '가청년' && back.status === 'preparing' && back.startDate === '2026-08-03' && back.companyId === 'c1' && row.hireDate === '2026-08-03' && row.stage === 'preparing')
  check('  주민번호 모양은 기록에 없음', !JSON.stringify(row).match(/\d{6}-\d{7}/))

  // 등록 직원 배지
  check('등록 직원: 준비 · 빈 상태만 기한을 본다', notEnrolledYet('preparing') && notEnrolledYet('') && notEnrolledYet(undefined) && !notEnrolledYet('submitted') && !notEnrolledYet('approved'))
  const w1 = enrollWindowOf('youth_jump', '2026-08-03', 'preparing', T)
  check('  청년도약 입사 2개월 → 참여신청 D-35 (11/03까지)', !!w1 && enrollBadgeText(w1) === '참여신청 D-35 (11/03까지)', w1 ? enrollBadgeText(w1) : 'null')
  const w2 = enrollWindowOf('youth_jump', '2024-01-02', 'preparing', T)
  check('  입사 2년 · 준비 → 참여신청 기한 지남', !!w2 && enrollBadgeText(w2) === '참여신청 기한 지남')
  check('  이미 신청(접수)했으면 · 입사일과 상관없는 지원금이면 · 입사일 모르면 → 표시 없음', enrollWindowOf('youth_jump', '2024-01-02', 'submitted', T) === null && enrollWindowOf('parental_leave', '2010-01-01', 'preparing', T) === null && enrollWindowOf('youth_jump', '', 'preparing', T) === null)
  const w3 = enrollWindowOf('saeil_women', '2026-09-01', 'preparing', T)
  check('  새일 인턴을 이미 채용한 뒤 준비로 등록 → 채용 전 약정 필요', !!w3 && enrollBadgeText(w3) === '채용 전 약정 필요')
}

// ── D-215 표 명부 보험 칸 · 숫자 생년월일 · 명부 결과 찾기 ────────────
{
  const BASE215 = new Date(2026, 9, 17)
  // 1) 보험 칸이 없는 표(엑셀 · CSV) 명부 — 청년을 '추가자료 필요' 로 빼지 않는다
  const grid = textToGrid(['성명,주민등록번호,자격취득일', '김청년,000315-3******,2026-09-01'].join('\n'))
  const emps = extractEmployees(grid, detectRoster(grid))
  const a = analyzeRoster(emps, { baseDate: BASE215 })
  const yj = a.subsidySummary.find((x) => x.key === 'youth_jump')!
  check('D-215 표 명부(보험 칸 없음): 청년 후보로 셈 · 후보 지원금 1건 이상 · 특수관계자 의심 아님', yj.candidateCount === 1 && a.candidateSubsidyCount >= 1 && !a.rows[0].diag.relSuspect && a.rows[0].diag.candidates.find((c) => c.key === 'youth_jump')?.level === 'check', JSON.stringify({ yj, rel: a.rows[0].diag.relSuspect }))
  check('D-215 표 명부: 보험 칸이 없으면 \'가입 여부 확인 필요\' 로만(미가입 단정 아님)', /고용보험 가입 여부 확인 필요/.test(a.rows[0].diag.candidates.find((c) => c.key === 'youth_jump')!.note) && !/미가입으로 보임/.test(a.rows[0].diag.candidates.find((c) => c.key === 'youth_jump')!.note))
  // 보험 칸이 있고 고용보험이 빠졌으면 예전처럼 '추가자료 필요'
  const g2 = textToGrid(['성명,주민등록번호,자격취득일,가입보험', '박청년,000315-3******,2026-09-01,국민·건강'].join('\n'))
  const a2 = analyzeRoster(extractEmployees(g2, detectRoster(g2)), { baseDate: BASE215 })
  check('D-215 표 명부(보험 칸 국민·건강 — 고용 빠짐): 청년은 추가자료 필요 · 특수관계자 확인', a2.rows[0].diag.candidates.find((c) => c.key === 'youth_jump')?.level === 'more' && a2.rows[0].diag.relSuspect, JSON.stringify(a2.rows[0].diag.candidates))
  const g3 = textToGrid(['성명,주민등록번호,자격취득일,가입보험', '최청년,000315-3******,2026-09-01,국민·건강·고용·산재'].join('\n'))
  const a3 = analyzeRoster(extractEmployees(g3, detectRoster(g3)), { baseDate: BASE215 })
  check('D-215 표 명부(4대보험 모두): 청년 후보 · 고용보험 문구 없음', a3.rows[0].diag.candidates.find((c) => c.key === 'youth_jump')?.level === 'check' && !/고용보험/.test(a3.rows[0].diag.candidates.find((c) => c.key === 'youth_jump')!.note))

  // 2) 숫자로 들어온 생년월일
  const T = new Date(2026, 9, 17)
  check('D-215 생년월일: 6자리 950115 → 1995-01-15 · 010203 → 2001-02-03', normBirthCell('950115', { today: T }) === '1995-01-15' && normBirthCell('010203', { today: T }) === '2001-02-03')
  check('D-215 생년월일: 앞 0 빠진 10203(엑셀 숫자) → 2001-02-03(예전 1927-12-07) · 6자리 칸이면 315 → 2000-03-15', normBirthCell('10203', { today: T }) === '2001-02-03' && normBirthCell(10203, { today: T }) === '2001-02-03' && normBirthCell('315', { sixDigit: true, today: T }) === '2000-03-15' && normBirthCell('315', { today: T }) === null)
  check('D-215 생년월일: 진짜 엑셀 날짜 번호 33970 → 1993-01-01 · 6자리 칸이면 30101 → 2003-01-01', normBirthCell('33970', { today: T }) === '1993-01-01' && normBirthCell('30101', { sixDigit: true, today: T }) === '2003-01-01')
  check('D-215 생년월일: 날짜 글자 · 8자리 · 없는 날은 그대로 규칙', normBirthCell('1995.01.15', { today: T }) === '1995-01-15' && normBirthCell('19950115', { today: T }) === '1995-01-15' && normBirthCell('950230', { today: T }) === null)
  const g4 = [['성명', '주민앞자리', '취득일'], ['정청년', 10203, '2026-09-01']] as unknown as Parameters<typeof extractEmployees>[0]
  const e4 = extractEmployees(g4, detectRoster(g4))
  check('D-215 명부 표: \'주민앞자리\' 칸의 숫자 10203 → 2001-02-03(예전 1927-12-07)', e4.length === 1 && e4[0].birthDate === '2001-02-03', JSON.stringify(e4.map((e) => e.birthDate)))
  const xg = [['업체명', '사업자번호', '성명', '입사일자', '생년월일6자리'], ['한솔테크(주)', '123-45-67890', '김둘', '2026-09-01', '10203'], ['한솔테크(주)', '123-45-67890', '이셋', '2026-09-01', '950115']]
  const xm = xlAutoMap(xg[0])
  const xpv = buildImportPreview({ grid: xg, headerRow: 0, map: xm.map, clients: [{ id: 'c1', companyName: '(주)한솔테크', businessNumber: '1234567890' }], programs: [], existing: [] })
  check('D-215 엑셀 가져오기: 생년월일6자리 10203 → 2001-02-03 · 950115 → 1995-01-15(예전 1927 · 빈 칸)', xpv.toSave.map((r) => r.birthDate).join() === '2001-02-03,1995-01-15', JSON.stringify(xpv.toSave.map((r) => r.birthDate)))

  // 3) 회차 일정을 더 최근에 붙여도 명부 결과를 찾는다
  const rec = { toolResults: [
    { id: 't2', toolKey: 'employment', title: '고용지원금 · 회차 일정 · 김청년', verdict: null, verdictLabel: '', summary: '', data: { tab: 'schedule' }, deadlines: [], createdAt: '2026-10-17T01:00:00Z', publishedUpdateId: null },
    { id: 't1', toolKey: 'employment', title: '고용지원금 명부 진단', verdict: 'candidates', verdictLabel: '후보 2건', summary: '', data: { tab: 'roster' }, deadlines: [], createdAt: '2026-10-16T01:00:00Z', publishedUpdateId: null },
  ] } as unknown as Parameters<typeof latestEmploymentRoster>[0]
  check('D-215 명부 결과: 회차 일정이 더 최근이어도 명부 진단을 찾는다', latestEmploymentRoster(rec)?.id === 't1')
}

/* ---- D-224: 보고서 글자 · 엑셀 업체 이름 · 덮지 않고 더하기 · 성별 모름 ---- */
{
  const bad = '<img src=x onerror=alert(1)>'
  check('D-224 보고서 글자: 태그가 글자로(실행 안 됨)', escHtml(bad) === '&lt;img src=x onerror=alert(1)&gt;', escHtml(bad))
  check('D-224 보고서 글자: 따옴표 · & · 빈 값', escHtml(`"a" & 'b'`) === '&quot;a&quot; &amp; &#39;b&#39;' && escHtml(undefined) === '' && escHtml(null) === '' && escHtml(0) === '0')
  const rd = escDeep({ empCount: 3, employees: [{ name: bad, startDate: '2026-01-02', rounds: [{ isPaid: true, received: 100 }] }], upcomingRounds: [{ empName: '<b>홍</b>', dday: 5 }] })
  check('D-224 보고서 묶음: 안의 글자만 바꾸고 숫자 · 참거짓 · 날짜는 그대로',
    rd.empCount === 3 && rd.employees[0].name.startsWith('&lt;img') && rd.employees[0].startDate === '2026-01-02' && rd.employees[0].rounds[0].isPaid === true && rd.employees[0].rounds[0].received === 100 && rd.upcomingRounds[0].empName === '&lt;b&gt;홍&lt;/b&gt;' && rd.upcomingRounds[0].dday === 5)

  check('D-224 업체명 비교: (주) · 주식회사 · ㈜ · 띄어쓰기 무시', normCoName('(주) 미래 테크') === normCoName('미래테크 주식회사') && normCoName('㈜미래테크') === '미래테크')
  const comps = [
    { id: 'c-num', name: '번호있는(주)', bizNo: '123-45-67890' },
    { id: 'c-nonum', name: '번호없는상사', bizNo: '' },
    { id: 'c-other', name: '같은이름', bizNo: '111-11-11111' },
  ]
  const find = makeCompanyFinder(comps)
  check('D-224 엑셀 업체 찾기: 사업자번호가 같으면 그 업체', find({ name: '아무이름', bizNo: '1234567890' })?.id === 'c-num')
  check('D-224 엑셀 업체 찾기: 엑셀에 번호가 없으면 이름으로(예전: 새 업체로 잡힘)', find({ name: '(주)번호있는', bizNo: '' })?.id === 'c-num')
  check('D-224 엑셀 업체 찾기: 기존 업체에 번호가 없으면 이름으로', find({ name: '번호없는 상사', bizNo: '222-22-22222' })?.id === 'c-nonum')
  check('D-224 엑셀 업체 찾기: 둘 다 번호가 있는데 다르면 다른 업체(이름이 같아도)', find({ name: '같은이름', bizNo: '999-99-99999' }) === undefined)
  check('D-224 엑셀 업체 찾기: 처음 보는 업체는 없음', find({ name: '처음보는', bizNo: '' }) === undefined)

  const merged = mergeImportedCompany({ id: 'os-1', name: '미래', bizNo: '1234567890', ceoName: '', corpType: '', notes: [], companyDocs: [], importedFromExcel: true, importBatchId: 'b1', createdAt: '2026-10-17T00:00:00Z', empCount: 12, reviewIssues: [] })
  check('D-224 기존 업체에 얹기: 빈 칸 · 빈 목록 · 업무 일지 · 업체 서류 · 가져오기 표시는 빼고 값 있는 칸만',
    merged.id === 'os-1' && merged.name === '미래' && merged.empCount === 12 && !('ceoName' in merged) && !('corpType' in merged) && !('notes' in merged) && !('companyDocs' in merged) && !('importedFromExcel' in merged) && !('importBatchId' in merged) && !('createdAt' in merged) && !('reviewIssues' in merged),
    JSON.stringify(merged))

  const it = { name: '김청년', birthDate: '2001-02-03', gender: '' as const, hireDate: '2026-09-01', deadline: '2026-12-31', daysLeft: 70 }
  const r = youthEmployeeRecord(it, 'c1', DEFAULT_PROGRAMS.youth_jump as never, 'emp-g')
  check('D-224 명부 → 직원: 성별을 모르면 빈 칸(예전: 남)', r.gender === '', String(r.gender))
  check('D-224 명부 → 직원: 성별을 알면 그대로', youthEmployeeRecord({ ...it, gender: 'female' }, 'c1', DEFAULT_PROGRAMS.youth_jump as never, 'emp-f').gender === 'female')
}

// D-302 명부 날짜로 상시근로자 수(매월 말 평균) → 통합고용세액공제 — 전년 인원을 넣지 않아도
{
  const emp = (name: string, birthDate: string, hireDate: string | null, extra: Partial<RosterEmployee> = {}): RosterEmployee => ({ name, birthDate, gender: 'M', rrnMasked: null, hireDate, loseDate: null, statusRaw: '취득', insuranceRaw: '', workplace: '', bizNo: '', ...extra })
  const list: RosterEmployee[] = [
    emp('가오래', '1980-05-01', '2024-01-10'),
    emp('나청년', '1998-03-10', '2026-03-15'),
    emp('다퇴사', '1970-02-02', '2025-01-01', { loseDate: '2025-07-01', statusRaw: '상실' }),
    emp('라대표', '1975-01-01', '2019-01-01', { rel: 'ceo' }),
    emp('마임원', '1972-01-01', '2019-01-01', { ins: { np: true, hi: true, wc: false, ei: false }, insKnown: { np: true, hi: true, wc: true, ei: true } }),
    emp('바모름', '1990-01-01', null),
    emp('사상실', '1985-01-01', '2023-01-01', { statusRaw: '상실' }),
    emp('아고령', '1964-11-15', '2020-01-01'),
  ]
  const hc = rosterHeadcount(list, { baseDate: '2026-10-27', issueDate: '2026-09-20' })
  check('D-302 인원: 기준일은 명부 발급일(오늘보다 이르면)', hc?.asOf === '2026-09-20', hc?.asOf)
  check('D-302 인원: 작년 12달 매월 말 평균(퇴사자는 상실일 전 달까지) — (12+6+12)/12 = 2.5 · 청년 등(만 60세 이상) 1', hc?.prev.year === 2025 && hc.prev.total === 2.5 && hc.prev.youth === 1 && hc.prev.actualMonths === 12, JSON.stringify(hc?.prev))
  check('D-302 인원: 올해는 8월까지 실제 + 남은 달은 발급일 인원 그대로 — (12+10+12)/12 = 2.83(100분의 1 미만 버림) · 청년 등 1.83', hc?.cur.year === 2026 && hc.cur.total === 2.83 && hc.cur.youth === 1.83 && hc.cur.actualMonths === 8, JSON.stringify(hc?.cur))
  check('D-302 인원: 뺀 사람 — 대표 표시 1 · 고용보험 없음 1 · 입사일 모름 1 · 그만둔 날 모르는 상실 1', !!hc && hc.counted === 4 && hc.excluded.rel === 1 && hc.excluded.noEi === 1 && hc.excluded.noHire === 1 && hc.excluded.lostNoDate === 1, JSON.stringify(hc?.excluded))
  check('D-302 인원: 상실 날짜가 있는 명부는 history', hc?.basis === 'history')
  const cr = hc ? headcountTaxCredit(hc, 'local', 'sme') : null
  // D-319 2026년에 늘어난 인원 → 2026 개편표(지방 중소 청년 등 1년 차 1,000만 · 2년 차 1,900만 · 3년 차 2,000만)
  check('D-302 · D-319 세액공제: 늘어난 0.33명(청년 등 증가는 전체 증가로 자름) × 지방 중소 청년 1년 차 1,000만(2026 개편) = 약 330만원', !!cr && cr.units.youth === 1000 && cr.units.table === 2026 && Math.round(cr.estimate.creditTotal ?? 0) === 3_300_000, JSON.stringify(cr?.estimate))
  check('D-319 세액공제 표: 2025년까지 늘어난 인원은 3년 같은 금액(지방 1,550 · 수도권 1,450 · 중견 800)', defaultTaxUnits('local', 'sme', 2025).youth === 1550 && defaultTaxUnits('metro', 'sme', 2025).schedule.youth.join() === '1450,1450,1450' && defaultTaxUnits('metro', 'mid', 2025).youth === 800)
  check('D-319 세액공제 표: 2026년부터 중소 — 청년 등 수도권 700 · 1,600 · 1,700 / 지방 1,000 · 1,900 · 2,000 · 일반 수도권 400 · 900 · 1,000 / 지방 700 · 1,200 · 1,300', defaultTaxUnits('metro', 'sme', 2026).schedule.youth.join() === '700,1600,1700' && defaultTaxUnits('local', 'sme', 2026).schedule.youth.join() === '1000,1900,2000' && defaultTaxUnits('metro', 'sme', 2026).schedule.normal.join() === '400,900,1000' && defaultTaxUnits('local', 'sme', 2027).schedule.normal.join() === '700,1200,1300')
  {
    // D-324 상시근로자 수는 100분의 1 미만 버림 — 2 → 2.919(→ 2.91) · 청년 0 → 0.91 : 증가 0.91명 · 거짓 경고 없음 · 원 단위 반올림
    const e = estimateTaxCredit({ prevTotal: 2, curTotal: 2.919, prevYouth: 0, curYouth: 0.91, unitYouth: 700, unitNormal: 400 })
    check('D-324 세액공제: 인원은 소수 둘째 자리까지(버림) · 0.91명 · 청년 초과 거짓 경고 없음 · 637만원', e.incTotal === 0.91 && e.incYouth === 0.91 && e.incNormal === 0 && !e.overYouth && e.creditTotal === 6_370_000, JSON.stringify(e))
  }
  check('D-319 세액공제 표: 2026 중견은 직접 입력(0) — 옛 단가를 쓰지 않음', defaultTaxUnits('metro', 'mid', 2026).youth === 0 && defaultTaxUnits('metro', 'mid', 2026).table === 2026)
  check('D-319 1 · 2 · 3년 차(원) — 수도권 중소 청년 2명 · 일반 1명 = 1,800만 · 4,100만 · 4,400만', creditYears(defaultTaxUnits('metro', 'sme', 2026), 2, 1).join() === '18000000,41000000,44000000', creditYears(defaultTaxUnits('metro', 'sme', 2026), 2, 1).join())
  const cur = rosterHeadcount(list.filter((e) => !e.loseDate), { baseDate: '2026-10-27' })
  check('D-302 인원: 상실 날짜가 하나도 없으면 current(작년 퇴사자가 빠졌을 수 있음) · 발급일이 없으면 오늘까지 실제(9달)', cur?.basis === 'current' && cur.asOf === '2026-10-27' && cur.cur.actualMonths === 9, JSON.stringify(cur && { b: cur.basis, a: cur.asOf, m: cur.cur.actualMonths }))
  check('D-302 인원: 발급일이 오늘보다 늦게 적혀 있으면 오늘', rosterHeadcount(list, { baseDate: '2026-10-27', issueDate: '2026-12-01' })?.asOf === '2026-10-27')
  check('D-302 인원: 셀 사람이 없으면 null', rosterHeadcount([emp('대표만', '1970-01-01', '2020-01-01', { rel: 'ceo' })], { baseDate: '2026-10-27' }) === null)
  const down = rosterHeadcount([emp('가', '1980-01-01', '2020-01-01', { loseDate: '2026-02-01' }), emp('나', '1980-01-01', '2020-01-01')], { baseDate: '2026-10-27' })
  check('D-302 인원: 올해 그만두면 올해 평균이 작년보다 적다 → 공제 0', !!down && down.cur.total < down.prev.total && headcountTaxCredit(down, 'metro', 'sme').estimate.creditTotal === 0, JSON.stringify(down))
  check('D-302 인원 글: 2.5 · 2 · 0.41(뒤 0 없이)', headText(2.5) === '2.5' && headText(2) === '2' && headText(0.41) === '0.41')

  // 엑셀(탭) 명부 — 상실일 칸이 있으면 머리줄로 읽어 그만둔 날까지
  const tsv = ['4대보험 사업장 가입자 명부', '발급일 2026.09.20', ['성명', '주민등록번호', '자격취득일', '자격상실일'].join('\t'), ['홍길동', '980310-1234567', '2026-03-15', ''].join('\t'), ['김퇴사', '700202-1234567', '2025-01-01', '2025-07-01'].join('\t')].join('\n')
  const t = parseRosterTable(tsv)
  check('D-302 표 명부: 상실일 칸을 읽는다 · 발급일은 머리 위 글에서', t.employees.length === 2 && t.employees.find((e) => e.name === '김퇴사')?.loseDate === '2025-07-01' && t.meta.issueDate === '2026-09-20', JSON.stringify(t.employees.map((e) => [e.name, e.hireDate, e.loseDate])) + ' ' + t.meta.issueDate)
  check('D-302 표 명부: 주민번호 원본은 남지 않음', !JSON.stringify(t).includes('1234567'))
  const noLose = ['성명\t주민등록번호\t자격취득일', '홍길동\t980310-1234567\t2026-03-15'].join('\n')
  check('D-302 표 명부: 상실 · 상태 칸이 없으면 예전 읽기 그대로', JSON.stringify(parseRosterTable(noLose).employees) === JSON.stringify(parseRosterText(noLose).employees))
  check('D-302 표 명부: 탭이 없는 글(PDF 등)도 예전 읽기 그대로', JSON.stringify(parseRosterTable('980310-1234567 홍길동 2026-08-05').employees) === JSON.stringify(parseRosterText('980310-1234567 홍길동 2026-08-05').employees))
}

// ── D-334 고령자 계속고용장려금 2026 — 수도권 월 30만 · 비수도권 월 40만 · 최대 3년 ──
{
  const sc = DEFAULT_PROGRAMS.senior_continue
  check('D-334 계속고용 규칙표: 수도권 1,080만 · 12분기 × 90만 · 마지막 36개월', sc.totalAmount === 10_800_000 && sc.rounds.length === 12 && sc.rounds.every((r) => r.amount === 900_000) && sc.rounds[11].month === 36 && sc.rounds[0].label === '1년 차 1분기' && sc.rounds[11].label === '3년 차 4분기')
  const local = programForRegion(sc, '비수도권')
  check('D-334 비수도권: 1,440만 · 12분기 × 120만 · 원본 표는 그대로', local.totalAmount === 14_400_000 && local.rounds.every((r) => r.amount === 1_200_000) && roundsSum(local) === 14_400_000 && sc.totalAmount === 10_800_000)
  check('D-334 수도권 · 모름이면 그대로', programForRegion(sc, '수도권') === sc && programForRegion(sc, null) === sc)
  check('D-334 직접 고친 금액(예전 720만 표)은 지역 금액으로 덮지 않음', programForRegion({ ...sc, totalAmount: 7_200_000 }, '비수도권').totalAmount === 7_200_000)
  check('D-334 지역 금액이 없는 지원금은 그대로', programForRegion(DEFAULT_PROGRAMS.youth_jump, '비수도권') === DEFAULT_PROGRAMS.youth_jump)
  const base: HiringAnswers = { situation: 'retain', cats: ['고령자'], specials: ['정년도달'], age: 61, gender: null, milMonths: 0, region: '비수도권', companySize: 150, empType: '정규직', preApply: true, noLayoff: true, aboveFloor: true, youthEligible: true }
  const rowL = diagnoseHiring(base, PROGRAM_LIST).find((r) => r.program.id === 'senior_continue')
  const rowM = diagnoseHiring({ ...base, region: '수도권' }, PROGRAM_LIST).find((r) => r.program.id === 'senior_continue')
  check('D-334 채용 진단: 비수도권 1,440만 · 수도권 1,080만', rowL?.program.totalAmount === 14_400_000 && rowM?.program.totalAmount === 10_800_000, `${rowL?.program.totalAmount} ${rowM?.program.totalAmount}`)
  check('D-334 채용 진단: 150명 회사도 막지 않음(예전 100인 미만) · 60세 이상 비율 확인 ★', !!rowL && rowL.status === 'recommend' && !rowL.blockers.length && rowL.cautions.some((c) => c.includes('60세 이상 피보험자 30% 이하')), JSON.stringify(rowL && { s: rowL.status, b: rowL.blockers, c: rowL.cautions }))
  check('D-334 원본 앱 규칙표도 같은 금액 · 회차', (() => {
    const line = origSubsidySrc.split('\n').find((l) => l.includes('senior_continue:{id:"senior_continue"')) ?? ''
    return line.includes('totalAmount:10800000') && (line.match(/amount:900000/g) ?? []).length === 12 && line.includes('companyMax:null') && !line.includes('2년 최대720')
  })())
}

// D-426 스캔 명부 — 주민번호의 영문 O · '2024년 3월 1일' 취득일
{
  const H = ['4대보험 사업장 가입자 명부', '성명 주민등록번호 자격취득일']
  const o = parseRosterText([...H, '김가가 9OO1O1-1234567 2024-03-01', '이나나 950505-2234567 2025-01-02'].join('\n'))
  check('D-426 주민번호를 "9OO1O1" 로 읽어도 두 명 모두(예전: 한 명 빠짐) · 생년월일 1990-01-01', o.employees.length === 2 && o.employees.some((e) => e.birthDate === '1990-01-01'), JSON.stringify(o.employees.map((e) => e.name)))
  const k = parseRosterText([...H, '김가가 900101-1234567 2024년 3월 1일', '이나나 950505-2234567 2025년 1월 2일'].join('\n'))
  check('D-426 취득일 "2024년 3월 1일" → 입사일 2024-03-01(예전: 비었음)', k.employees.map((e) => e.hireDate).join() === '2024-03-01,2025-01-02', JSON.stringify(k.employees.map((e) => e.hireDate)))
  check('D-426 주민번호 원본은 남기지 않음(가림 그대로)', o.employees.every((e) => /\*{6}$/.test(e.rrnMasked)) && !JSON.stringify(o).includes('1234567'))
}

// ── 신청기한 한 표(claimRules) — 신청 가능일 ≠ 신청기한 · '신청 지연' ≠ '기한 만료' ──
{
  const D = (y: number, m: number, d: number) => new Date(y, m - 1, d)
  const yj = DEFAULT_PROGRAMS.youth_jump
  // 청년도약 2026 지침의 예시 그대로: 채용 '26.2.23 → 1회차 마감 10.31 · 2회차 '27.1.31 · 3회차 '27.4.30(이날이 지나면 지원 제외)
  const ex = [0, 1, 2].map((i) => claimDeadlineOf('youth_jump', '2026-02-23', { index: i, month: yj.rounds[i].month }))
  check('신청기한: 청년도약 지침 예시(2/23 채용 → 10/31 · 1/31 · 4/30) · 지원 제외는 맨 끝 기한', ex.map((x) => x.date).join() === '2026-10-31,2027-01-31,2027-04-30' && ex.every((x) => x.known && x.expiresOn === '2027-04-30'), JSON.stringify(ex))
  check('  1일 채용: 3/1 → 6개월 되는 날 8/31 이 속한 달의 다음 달부터 2개월 = 10/31(11/30 아님)', claimDeadlineOf('youth_jump', '2026-03-01', { index: 0, month: 6 }).date === '2026-10-31')
  check('  말일 채용: 8/31 → 6개월 신청 가능일 2027-02-28 → 4/30 · 12개월 → 2027-10-31', claimDeadlineOf('youth_jump', '2026-08-31', { index: 0, month: 6 }).date === '2027-04-30' && claimDeadlineOf('youth_jump', '2026-08-31', { index: 2, month: 12 }).date === '2027-10-31')
  // D-998 2025년 채용분은 2025년 사업운영 지침 원문으로 확인(같은 셈 · 지침 예시 2025.2.23 채용 → 3회차 마감 2026.4.30) · 2024년 이전 · 2027년 채용분은 여전히 모름
  check('  2025년 채용분은 2025년 지침대로(예시 2/23 채용 → 2026-04-30) · 2024년 이전 · 2027년 채용분은 기한을 말하지 않는다',
    claimDeadlineOf('youth_jump', '2025-02-23', { index: 2, month: 12 }).date === '2026-04-30' && claimDeadlineOf('youth_jump', '2025-01-01', { index: 0, month: 6 }).known && claimDeadlineOf('youth_jump', '2025-12-31', { index: 0, month: 6 }).known &&
      !claimDeadlineOf('youth_jump', '2024-12-31', { index: 0, month: 6 }).known && !claimDeadlineOf('youth_jump', '2027-01-01', { index: 0, month: 6 }).known && claimDeadlineOf('youth_jump', '2026-01-01', { index: 0, month: 6 }).known && claimDeadlineOf('youth_jump', '2026-12-31', { index: 0, month: 6 }).known,
    claimDeadlineOf('youth_jump', '2025-02-23', { index: 2, month: 12 }))
  // 회차 일정: 신청 가능일만 지남 = 신청 지연 · 맨 끝 기한까지 지남 = 기한 만료
  const at = (today: Date, paid?: boolean[]) => roundSchedule('2026-02-23', yj, today, paid)
  const s1 = at(D(2026, 11, 5))
  check('  회차 마감(10/31)만 지남 → 신청 지연(만료 아님) · 신청기한 칸', s1.rows[0].kind === '신청 지연' && s1.overdue === 1 && s1.expired === 0 && s1.rows[0].claimBy === '2026-10-31' && s1.rows[0].claimDday === -5 && s1.rows[0].expiresOn === '2027-04-30')
  const s2 = at(D(2027, 4, 30))
  const s3 = at(D(2027, 5, 1))
  check('  맨 끝 기한 당일(4/30)은 아직 신청 지연 · 다음 날(5/1) 기한 만료 3회차 모두', s2.rows.every((r) => r.kind === '신청 지연') && s2.expired === 0 && s2.overdue === 3 && s3.rows.every((r) => r.kind === '기한 만료') && s3.expired === 3 && s3.overdue === 0)
  const s4 = at(D(2027, 5, 1), [true, false, false])
  check('  받은 회차는 만료가 아니다 · 받은 돈 · 남은 돈 합계는 그대로', s4.rows[0].kind === '지급 완료' && s4.expired === 2 && s4.received === 3_600_000 && s4.remaining === 3_600_000 && s4.total === 7_200_000 && s3.total === 7_200_000 && s3.received === 0)
  // 고용촉진: 첫 회차만 기한이 문서에 있다(12개월 / 1년 6개월) — 2회차는 단정하지 않는다
  const epP = DEFAULT_PROGRAMS.emp_promo
  const e1 = roundSchedule('2026-07-01', epP, D(2028, 1, 1))
  const e2 = roundSchedule('2026-07-01', epP, D(2028, 1, 2))
  check('  고용촉진 2026-07-01 고용: 첫 회차 신청은 2027-12-31 까지(보수적) · 2028-01-01 까지는 만료라고 하지 않음 · 1/2 부터 기한 만료', e1.rows[0].claimBy === '2027-12-31' && e1.rows[0].expiresOn === '2028-01-01' && e1.rows[0].kind === '신청 지연' && e2.rows[0].kind === '기한 만료' && e2.expired === 1)
  check('  고용촉진 2회차는 기한을 확인하지 못해 만료라고 하지 않는다(★)', e2.rows[1].claimBy === '' && e2.rows[1].kind === '신청 지연' && !claimDeadlineOf('emp_promo', '2026-07-01', { index: 1, month: 12 }).known)
  check('  고용촉진 2026-06-30 고용 = 12개월(2027-06-30) · 전날 · 당일 · 다음 날', firstClaimDeadlineOf('emp_promo', '2026-06-30').expiresOn === '2027-06-30' && roundSchedule('2026-06-30', epP, D(2027, 6, 29)).rows[0].kind === '신청 지연' && roundSchedule('2026-06-30', epP, D(2027, 6, 30)).rows[0].kind === '신청 지연' && roundSchedule('2026-06-30', epP, D(2027, 7, 1)).rows[0].kind === '기한 만료')
  check('  규칙 고르기: 기준일 범위(from 포함 · to 미포함) · 날짜 없음 → 모름', claimWindowFor('emp_promo', '2026-06-30')?.months === 12 && claimWindowFor('emp_promo', '2026-07-01')?.months === 18 && claimWindowFor('emp_promo', '') === null && claimWindowFor('emp_promo', '2026-02-31') === null && claimWindowFor('없는지원금', '2026-07-01') === null)
  // 계속고용: 분기 말 다음 날부터 1년 — 가이드북 예시 '25년 1분기 = '25.4.1 ~ '26.3.31
  const sc = DEFAULT_PROGRAMS.senior_continue
  const q = claimDeadlineOf('senior_continue', '2025-02-15', { index: 0, month: sc.rounds[0].month }, { exactBase: true })
  check('  계속고용 분기: 2/15 시작 첫 회차(2/15~5/14) — 1분기분 2026-03-31 · 2분기분 2026-06-30', sc.rounds[0].month === 3 && q.date === '2026-03-31' && q.expiresOn === '2026-06-30', JSON.stringify(q))
  const sq = (today: Date) => roundSchedule('2025-02-15', sc, today, undefined, { exactBase: true }).rows[0]
  check('  계속고용: 2026-06-30 까지는 신청 지연 · 7/1 부터 기한 만료', sq(D(2026, 6, 30)).kind === '신청 지연' && sq(D(2026, 7, 1)).kind === '기한 만료')
  check('  분기가 해를 넘는 회차: 10/1 시작 → 4분기분 다음 해 12/31', claimDeadlineOf('senior_continue', '2025-10-01', { index: 0, month: 3 }, { exactBase: true }).date === '2026-12-31' && claimDeadlineOf('senior_continue', '2025-10-01', { index: 0, month: 3 }, { exactBase: true }).expiresOn === '2026-12-31')
  // 기준일이 입사일이 아닌 지원금(계속고용 · 정규직 전환)은 그 날짜를 받은 화면만 센다 — 직원 기록의 '입사일' 로는 만료를 말하지 않는다
  check('  계속고용 · 정규직 전환: 입사일 칸으로는 기한을 말하지 않는다(만료 0) · 기준일을 받은 화면(exactBase)만', !claimDeadlineOf('senior_continue', '2010-03-01', { index: 0, month: 3 }).known && !claimDeadlineOf('regular_convert', '2025-03-01', { index: 0, month: 1 }).known && roundSchedule('2010-03-01', sc, D(2026, 12, 17)).expired === 0 && roundSchedule('2010-03-01', sc, D(2026, 12, 17), undefined, { exactBase: true }).expired === 12 && CLAIM_RULES.senior_continue.baseIsHire === false && CLAIM_RULES.youth_jump.baseIsHire && CLAIM_RULES.emp_promo.baseIsHire)
  // 기한을 회차표로 세지 않는 지원금(종료일 · 달 기준)은 만료라고 하지 않는다
  check('  육아휴직 · 대체인력 · 장애인 · 확인 못 한 지원금은 회차 기한을 말하지 않는다', ['parental_leave', 'parental_reduce', 'replace_worker', 'work_share', 'disabled_emp', 'saeil_women', 'work_exp'].every((id) => !claimDeadlineOf(id, '2024-01-01', { index: 0, month: 1 }).known) && roundSchedule('2020-01-01', DEFAULT_PROGRAMS.parental_leave, D(2026, 12, 17)).expired === 0)
  check('  정규직 전환: 전환한 달의 다음 달부터 12개월(첫 신청) — 1/31 전환 → 다음 해 1/31 · 2/1 전환 → 다음 해 2월 말(윤년 2028-02-29)', firstClaimDeadlineOf('regular_convert', '2026-01-31', { exactBase: true }).expiresOn === '2027-01-31' && firstClaimDeadlineOf('regular_convert', '2027-02-01', { exactBase: true }).expiresOn === '2028-02-29')
  // 업체 기록에 붙는 기한: 마감일은 '놓치면 끝나는 기한'(hard) · 만료된 회차는 심지 않는다
  const dl = roundDeadlines('청년도약(입사 2/23)', s1.rows)
  check('  달력 기한: 회차 신청 3 + 마감 3(hard) — 회차 마감(10/31)이 이미 지난 1차는 지난 날이 아니라 최종 기한(4/30)을 심는다', dl.length === 6 && dl.filter((d) => d.hard).map((d) => d.date).join() === '2027-04-30,2027-01-31,2027-04-30' && dl[0].note.includes('신청기한 2027-04-30') && dl.filter((d) => d.hard).map((d) => d.title.replace('청년도약(입사 2/23) ', '')).join() === '1차(6개월) 최종 신청 마감,2차(9개월) 신청 마감,3차(12개월) 신청 마감', JSON.stringify(dl.filter((d) => d.hard)))
  check('  만료된 회차는 달력에 심지 않는다', roundDeadlines('청년도약', s3.rows).length === 0 && roundDeadlines('청년도약', s4.rows).length === 0)
  // 출처 · 기준일 — 확인한 규칙마다 문서 · 주소 · 시행일 · 확인한 날
  check('  규칙마다 출처 · 주소 · 시행일 · 확인한 날(2027-01-01)', Object.values(CLAIM_RULES).every((r) => r.verified && !!r.source && /^https:\/\//.test(r.source.url) && !!r.source.effective && r.source.checkedOn === CLAIM_RULES_CHECKED_ON && !!r.basis && !!r.baseLabel) && CLAIM_RULES_CHECKED_ON === '2027-01-01' && sourceLine('emp_promo').includes('2027.1.1 시행') && sourceLine('없는지원금') === '')
  check('  기준일 이름은 지원금마다 다르다(모두 입사일이 아님)', new Set(Object.values(CLAIM_RULES).map((r) => r.baseLabel)).size >= 6 && CLAIM_RULES.senior_continue.baseLabel === '계속고용 시작일' && CLAIM_RULES.parental_leave.baseLabel === '육아휴직 종료일')
  // 알림(오늘 할 일): 신청 지연과 기한 만료를 가른다 · 고용촉진 준비 직원은 '첫 신청 기한'
  const mk = (id: string, programId: string, hireDate: string, stage: string): Parameters<typeof ddayAlerts>[0][number] => ({ id, clientId: 'c1', name: id, hireDate, birthDate: '', empType: '정규직', programId, stage, rounds: DEFAULT_PROGRAMS[programId].rounds.map((r) => ({ ...r, isPaid: false, received: 0 })), docs: [], memo: '' }) as never
  const co = [{ id: 'c1', name: '한솔', meta: emptyCompanyMeta() }]
  const al = ddayAlerts([mk('늦음', 'youth_jump', '2026-02-23', 'submitted')], co, D(2026, 11, 5))
  check('  알림: 회차 마감만 지남 → 신청 지연 + 최종 기한 안내', al.some((t) => t.id === '늦음-0' && t.kind === '신청 지연' && t.sub.includes('최종 2027-04-30까지')), JSON.stringify(al.map((t) => [t.id, t.kind, t.sub])))
  const al2 = ddayAlerts([mk('끝남', 'youth_jump', '2026-02-23', 'submitted')], co, D(2027, 5, 1))
  check('  알림: 최종 기한 지남 → 기한 만료(신청해 뒀는지 확인) · 급한 줄(지연 · 임박 · 서류)보다 아래', al2.filter((t) => t.id.startsWith('끝남-')).length === 3 && al2.filter((t) => t.id.startsWith('끝남-')).every((t) => t.kind === '기한 만료' && t.pri === 3 && t.sub.includes('신청해 뒀는지 확인')))
  const al3 = ddayAlerts([mk('촉진', 'emp_promo', '2026-07-01', 'preparing')], co, D(2027, 12, 25))
  check('  알림: 고용촉진 준비 직원 → 첫 신청 기한(입사 후 1년 6개월) — 3개월이라고 쓰지 않는다', al3.some((t) => t.id === 'enr-촉진' && t.kind === '첫 신청 기한' && t.sub.includes('2027-12-31까지 (입사 후 1년 6개월)')) && al3.some((t) => t.id === '촉진-0' && t.kind === '신청 지연' && t.sub.includes('신청기한 2027-12-31까지(D-6)')), JSON.stringify(al3.map((t) => [t.id, t.kind, t.sub])))
  // 원본 주 화면도 같은 문구 · 같은 표를 쓴다
  const origPromo = origSubsidySrc.split('\n').filter((l) => l.includes('emp_promo:{id:"emp_promo"') || l.trimStart().startsWith('emp_promo:[')).join('\n')
  check('  원본 화면: 규칙표 · 체크 목록에 12개월 한 가지로 쓴 문구 0 · 규칙표를 들여옴 · 일괄 감원 문구 0 · 저장된 예전 안내는 알림', origPromo.length > 100 && !origPromo.includes('12개월 내 첫 신청') && (origPromo.match(/1년 6개월/g) ?? []).length === 2 && origSubsidySrc.includes('p.note.indexOf("12개월 내 첫 신청")') && origSubsidySrc.includes('2026.7.1 부터 고용') && origSubsidySrc.includes('from "../lib/claimRules"') && origSubsidySrc.includes('"기한 만료"') && !origSubsidySrc.includes('최근 3개월 내 감원 이력 없음 확인'))
  check('  규칙표 문구(lib): 고용촉진 12개월 · 1년 6개월 둘 다', DEFAULT_PROGRAMS.emp_promo.note.includes('1년 6개월') && PROGRAM_CHECKLISTS.emp_promo.join().includes('1년 6개월') && PROGRAM_CHECKLISTS.youth_jump.join().includes('채용 3개월 전 ~ 채용 후 1년'))
}

// ── 미청구 지원금 발굴(unclaimed) — 상태 7종 · 지원금마다 다른 기준일 · 중복 없음 · 모르면 단정하지 않음 ──
{
  const TODAY = '2026-12-17'
  const emp = (name: string, birthDate: string | null, hireDate: string | null, extra: Partial<RosterEmployee> = {}): RosterEmployee => ({ name, birthDate, gender: 'M', rrnMasked: null, hireDate, loseDate: null, statusRaw: '', insuranceRaw: '', workplace: '', bizNo: '', ins: { np: true, hi: true, wc: true, ei: true }, insKnown: { np: true, hi: true, wc: true, ei: true }, ...extra })
  const LIST: RosterEmployee[] = [
    emp('새청년', '1999-05-01', '2026-11-01'), // 참여신청 기한 2027-02-01 (D-46)
    emp('급한청년', '1998-03-03', '2026-09-25'), // 참여신청 기한 2026-12-25 (D-8) → 임박
    emp('지난청년', '1997-07-07', '2026-03-10'), // 참여신청 지남 · 지급 신청 최종 2027-05-31 → 절차 누락
    emp('작년청년', '1996-01-01', '2025-11-20'), // 2025 채용 · 13개월 → 2025년 지침(D-998) → 절차 누락 · 그 전에 참여신청했다면 지급 신청은 2027-01-31까지
    emp('옛청년', '1995-02-02', '2023-01-02'), // 오래 전 → 만료
    emp('날짜없음', '2000-01-01', null), // 입사일 모름 → 증빙
    emp('김고령', '1962-04-04', '2010-03-01'), // 만 64세 → 계속고용(증빙) · 2025년 4분기분 12/31
    emp('박고령', '1960-09-09', '2008-01-01'),
    emp('퇴사청년', '1999-09-09', '2026-10-01', { statusRaw: '상실', loseDate: '2026-11-30' }),
  ]
  const a = analyzeRoster(LIST, { baseDate: TODAY })
  const items = findUnclaimed({ rows: a.rows, registered: [], today: TODAY, region: '수도권' })
  const of = (name: string, pid: string) => items.find((i) => i.name === name && i.programId === pid)
  check('미청구: 기한 안 청년 → 확인 필요 + 참여신청 기한 · 추정 금액(확정 아님)', of('새청년', 'youth_jump')?.status === 'check' && of('새청년', 'youth_jump')?.deadline === '2027-02-01' && of('새청년', 'youth_jump')?.dday === 46 && of('새청년', 'youth_jump')?.deadlineLabel === '참여신청' && of('새청년', 'youth_jump')?.estimate === 7_200_000, JSON.stringify(of('새청년', 'youth_jump')))
  check('  30일 안이면 신청기한 임박', of('급한청년', 'youth_jump')?.status === 'urgent' && of('급한청년', 'youth_jump')?.dday === 8)
  check('  참여신청 기한이 지난 2026년 채용 → 사전 참여 절차 누락(해 뒀다면 2027-05-31 까지 지급 신청) · 금액 없음', of('지난청년', 'youth_jump')?.status === 'preMissed' && of('지난청년', 'youth_jump')?.deadline === '2027-05-31' && of('지난청년', 'youth_jump')?.estimate === null && (of('지난청년', 'youth_jump')?.asks.join() ?? '').includes('참여신청'), JSON.stringify(of('지난청년', 'youth_jump')))
  check('  2025년 채용(13개월) — 2025년 지침으로 지급 신청 마감(2027-01-31)까지 알림 · 참여신청 여부는 확인할 것(만료 단정 안 함)', of('작년청년', 'youth_jump')?.status === 'preMissed' && of('작년청년', 'youth_jump')?.deadline === '2027-01-31' && (of('작년청년', 'youth_jump')?.why ?? '').includes('지급 신청은 2027-01-31까지'), of('작년청년', 'youth_jump'))
  check('  몇 해 전 채용 → 신청기한 만료', of('옛청년', 'youth_jump')?.status === 'expired' && of('옛청년', 'youth_jump')?.estimate === null)
  check('  입사일을 모르면 추가 증빙 필요(기한 · 금액을 말하지 않는다)', of('날짜없음', 'youth_jump')?.status === 'evidence' && of('날짜없음', 'youth_jump')?.deadline === '' && of('날짜없음', 'youth_jump')?.estimate === null && of('날짜없음', 'youth_jump')?.asks[0].includes('입사일'))
  check('  고용촉진은 명부만으로 대상을 몰라 추가 증빙 — 첫 신청 기한은 고용한 날로(11/1 고용 → 2028-04-30 까지 · 3/10 고용 → 2027-03-09)', of('새청년', 'emp_promo')?.status === 'evidence' && of('새청년', 'emp_promo')?.deadline === '2028-04-30' && of('새청년', 'emp_promo')?.baseLabel === '고용한 날' && of('새청년', 'emp_promo')?.estimate === null && of('지난청년', 'emp_promo')?.deadline === '2027-03-09', JSON.stringify([of('새청년', 'emp_promo')?.deadline, of('지난청년', 'emp_promo')?.deadline]))
  check('  계속고용은 입사일이 아니라 분기 기준 — 2025년 4분기분 12/31(D-14) · 대상인지 몰라 임박이 아니라 추가 증빙 · 정년 · 제도 확인 질문', of('김고령', 'senior_continue')?.status === 'evidence' && of('김고령', 'senior_continue')?.deadline === '2026-12-31' && of('김고령', 'senior_continue')?.dday === 14 && of('김고령', 'senior_continue')?.deadlineLabel === '2025년 4분기분 신청' && of('김고령', 'senior_continue')?.baseLabel.includes('계속고용 시작일') && (of('김고령', 'senior_continue')?.asks.join() ?? '').includes('정년') && of('김고령', 'senior_continue')?.estimate === null)
  check('  퇴사자는 보지 않는다 · 같은 사람 · 같은 지원금은 한 줄', !items.some((i) => i.name === '퇴사청년') && new Set(items.map((i) => i.key)).size === items.length)
  check('  명부로 알 수 없는 지원금은 회사에 확인(육아 · 대체인력/업무분담 · 장애인) — 금액 · 기한 없음', ['parental_leave', 'replace_worker', 'disabled_emp'].every((pid) => { const c = items.find((i) => i.name === '' && i.programId === pid); return !!c && c.status === 'evidence' && c.estimate === null && c.deadline === '' && c.asks.length >= 2 }))
  check('  줄 차례: 임박 → 확인 필요 → 증빙(사람 줄 먼저 · 회사 줄 뒤) → 절차 누락 → 만료 · 대상인지 모르는 줄은 기한이 가까워도 임박이 아니다', items.map((i) => UNCLAIMED_STATUS[i.status].order).every((o, i, arr) => i === 0 || arr[i - 1] <= o) && items[0].status === 'urgent' && items.filter((i) => i.status === 'urgent').every((i) => i.programId === 'youth_jump') && (() => { const ev = items.filter((i) => i.status === 'evidence'); const firstCo = ev.findIndex((i) => !i.name); return firstCo > 0 && ev.slice(firstCo).every((i) => !i.name) })())
  const sum = unclaimedSummary(items)
  check('  요약: 사람은 한 번만 센다(청년도약 + 고용촉진 둘 다 뜬 사람도 1명)', sum.people === new Set(items.filter((i) => i.name && UNCLAIMED_STATUS[i.status].open).map((i) => i.name)).size && sum.urgent === 1 && sum.nearestDday === 8 && sum.nearest === '2026-12-25' && sum.byStatus.expired === 1, JSON.stringify(sum))
  check('  추정 금액: 한 사람의 여러 지원금을 더하지 않는다 · 증빙 줄은 0 — 확인 필요 · 임박 2명 × 720만', unclaimedEstimate(items) === 14_400_000 && unclaimedEstimate([...items, ...items]) === 14_400_000 && unclaimedEstimate(items.filter((i) => i.status === 'evidence')) === 0)
  // 이미 등록한 직원(신청 · 진행 중)은 '이미 신청' — 다시 후보로 세지 않는다
  const reg = [
    { name: '새청년', startDate: '2026-11-01', programId: 'youth_jump', status: 'submitted', rounds: [{ isPaid: false }] },
    { name: '급한 청년', startDate: '2026-09-25', programId: 'youth_jump', status: 'preparing', rounds: [] }, // 준비 = 아직 신청 전
    { name: '지난청년', hireDate: '2026-03-10', programId: 'youth_jump', stage: 'inprogress', rounds: [{ isPaid: true }, { isPaid: false }] },
    { name: '옛청년', startDate: '2022-05-05', programId: 'youth_jump', status: 'approved', rounds: [] }, // 입사일이 다른 동명이인
    { name: '김고령', startDate: '2025-01-01', programId: 'senior_continue', status: 'resigned', rounds: [] }, // 퇴사 처리된 기록은 신청으로 보지 않는다
  ]
  const items2 = findUnclaimed({ rows: a.rows, registered: reg, today: TODAY, region: '수도권' })
  const of2 = (name: string, pid: string) => items2.find((i) => i.name === name && i.programId === pid)
  check('  등록 직원(신청 · 지급 중) → 이미 신청 · 수령 · 추정 금액에서 빠짐', of2('새청년', 'youth_jump')?.status === 'claimed' && of2('지난청년', 'youth_jump')?.status === 'claimed' && (of2('지난청년', 'youth_jump')?.why ?? '').includes('받은 회차') && unclaimedEstimate(items2) === 7_200_000)
  check('  아직 준비(참여신청 전)인 등록 직원은 기한 그대로 임박 · 이름의 공백은 무시', of2('급한청년', 'youth_jump')?.status === 'urgent' && (of2('급한청년', 'youth_jump')?.why ?? '').includes('직원 등록은 했고 참여신청 전'))
  check('  이름만 같고 입사일이 다른 사람 · 퇴사 처리된 기록은 신청으로 보지 않는다', of2('옛청년', 'youth_jump')?.status === 'expired' && of2('김고령', 'senior_continue')?.status === 'evidence')
  // 계속고용 등록 직원의 날짜는 계속고용 시작일이다 — 명부 입사일과 달라도 같은 사람(이름 · 생년월일)이면 이미 신청으로 본다
  const reg3 = [{ name: '김고령', startDate: '2025-01-01', birthDate: '1962-04-04', programId: 'senior_continue', status: 'inprogress', rounds: [{ isPaid: true }] }, { name: '박고령', startDate: '2025-01-01', birthDate: '1955-01-01', programId: 'senior_continue', status: 'inprogress', rounds: [] }, { name: '새청년', startDate: '2026-11-01', programId: 'youth_jump', status: '모르는단계', rounds: [] }]
  const items3 = findUnclaimed({ rows: a.rows, registered: reg3, today: TODAY, region: '수도권' })
  check('  계속고용 등록 직원: 시작일이 입사일과 달라도 이미 신청 · 생년월일이 다른 동명이인은 아님 · 모르는 진행 단계는 준비로', items3.find((i) => i.name === '김고령' && i.programId === 'senior_continue')?.status === 'claimed' && items3.find((i) => i.name === '박고령' && i.programId === 'senior_continue')?.status === 'evidence' && items3.find((i) => i.name === '새청년' && i.programId === 'youth_jump')?.status === 'check')
  check('  한 지원금을 신청했어도 다른 지원금은 따로 본다(새청년의 고용촉진은 그대로 증빙)', of2('새청년', 'emp_promo')?.status === 'evidence')
  // 업체 기록에 붙는 기한 · 요약
  const dls = unclaimedDeadlines(items)
  check('  붙일 기한: 청년도약 참여신청 · 고용촉진(대상 모름)은 넣지 않는다 · 계속고용 분기 기한은 한 줄로 묶음(2명) · 2025년 채용 청년 지급 신청 마감 한 줄(D-998) · 요건을 모르는 줄은 hard 아님 · 직원 이름 가림 꼴', dls.length === 2 && !dls.some((d) => d.title.includes('참여신청') || d.title.includes('고용촉진')) && dls[0].title === '고령자 계속고용 장려금 검토 · 2025년 4분기분 신청 — 2명' && dls[1].title === '청년일자리도약장려금 검토 · 지급 신청 — 작년청년' && dls[1].date === '2027-01-31' && dls.every((d) => !d.hard && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && d.note.includes('확정 아님')) && maskStaff('고용촉진장려금 검토 · 첫 신청 — 홍길동') === '고용촉진장려금 검토 · 첫 신청 — (직원)' && (() => { const late = analyzeRoster([emp('늦은청년', '1998-01-01', '2026-01-20')], { baseDate: '2027-02-10' }); const d2 = unclaimedDeadlines(findUnclaimed({ rows: late.rows, today: '2027-02-10' })); return d2.length === 1 && d2[0].date === '2027-03-31' && !d2[0].hard && d2[0].title === '청년일자리도약장려금 검토 · 지급 신청 — 늦은청년' && maskStaff(d2[0].title) === '청년일자리도약장려금 검토 · 지급 신청 — (직원)' })(), JSON.stringify(dls))
  const rec = unclaimedForRecord(items)
  check('  업체 기록 요약: 사람 줄만(회사에 확인 줄 · 청년도약 참여신청 빼고) · 줄(이름 · 지원금 · 상태 · 기한만 — 생년월일 · 입사일 0)', rec.open === items.filter((i) => i.name && UNCLAIMED_STATUS[i.status].open && !(i.programId === 'youth_jump' && i.deadlineLabel === '참여신청')).length && rec.urgent === 0 && rec.items.length === rec.open && rec.items.every((i) => !!i.name) && rec.nearest === '2026-12-31' && !JSON.stringify(rec).includes('1999-05-01') && !JSON.stringify(rec).includes('2026-11-01') && Object.keys(rec.items[0]).join() === 'name,programId,status,deadline,deadlineLabel', JSON.stringify(rec).slice(0, 300))
  check('  맞춤 추천 카드 한 줄: 금액을 말하지 않는다 · 붙인 뒤 지난 기한은 말하지 않는다 · 예전 결과(값 없음) · 챙길 것 0 이면 빈 글', unclaimedCardLine(rec, TODAY) === `미청구 지원금 확인할 것 ${rec.open}건 · 가장 가까운 기한 12/31` && unclaimedCardLine(rec, '2027-01-05') === `미청구 지원금 확인할 것 ${rec.open}건` && unclaimedCardLine({ open: 2, urgent: 1, nearest: '2026-12-25' }, TODAY) === '미청구 지원금 확인할 것 임박 1건 포함 2건 · 가장 가까운 기한 12/25' && unclaimedCardLine({ open: 2, urgent: 1, nearest: '2026-12-25' }, '2026-12-26') === '미청구 지원금 확인할 것 2건' && !/만\s*원|원\b/.test(unclaimedCardLine(rec, TODAY)) && unclaimedCardLine(undefined) === '' && unclaimedCardLine({ open: 0 }) === '' && unclaimedCardLine('x') === '', unclaimedCardLine(rec, TODAY))
  const ask = unclaimedAskText('한솔테크', items)
  check('  고객 확인 질문: 회사 이름 · 지원금마다 한 묶음(해당 직원 이름을 한 줄에 · 질문은 한 번) · 금액 0 · 확정 아님', ask.startsWith('한솔테크 고용지원금') && ask.includes('지급이 확정된 것은 아닙니다') && !/\d+만\s*원/.test(ask.replace(/(124만|450만)\s*원/g, '')) && (ask.match(/정년\(취업규칙/g) ?? []).length === 1 && /고령자 계속고용 장려금 · 김고령, 박고령/.test(ask) && !ask.includes('위와 같은 내용') && (ask.match(/^\d+\. /gm) ?? []).length === new Set(items.filter((i) => UNCLAIMED_STATUS[i.status].open && i.asks.length).map((i) => i.programName)).size && unclaimedAskText('', []) === '', ask.slice(0, 200))
  // 자료가 모자랄 때 — 틀리게 단정하지 않는다
  const bare = analyzeRoster([emp('이름만', null, null), emp('', '1999-01-01', '2026-11-01')], { baseDate: TODAY })
  const bareItems = findUnclaimed({ rows: bare.rows, today: TODAY })
  check('  생년월일 · 입사일이 없는 직원 · 이름 없는 줄 → 사람 줄 0(회사에 확인할 것만) · 금액 0', bareItems.every((i) => i.name === '' && i.status === 'evidence') && unclaimedEstimate(bareItems) === 0, JSON.stringify(bareItems.map((i) => [i.name, i.programId, i.status])))
  check('  빈 명부 · 없는 날짜 → 빈 결과', findUnclaimed({ rows: [], today: TODAY }).length === 0 && findUnclaimed({ rows: a.rows, today: '2026-02-31' }).length === 0)
  // 계속고용: 그 분기에 이 회사에서 만 60세 이상으로 일했을 수 없는 분기의 기한은 말하지 않는다
  const sen = analyzeRoster([emp('올해입사고령', '1964-01-01', '2026-03-02'), emp('막예순', '1966-08-20', '2015-01-01'), emp('방금예순', '1966-12-01', '2015-01-01')], { baseDate: TODAY })
  const senItems = findUnclaimed({ rows: sen.rows, today: TODAY })
  const sOf = (n: string) => senItems.find((i) => i.name === n && i.programId === 'senior_continue')
  check('  계속고용: 2026-03-02 입사 → 2026년 1분기분부터(2025년 4분기 아님) · 2026-08-20 에 만 60세 → 3분기분부터 · 12/1 에 만 60세 → 끝난 분기 없음(기한 없이 증빙)', sOf('올해입사고령')?.deadlineLabel === '2026년 1분기분 신청' && sOf('올해입사고령')?.deadline === '2027-03-31' && sOf('막예순')?.deadlineLabel === '2026년 3분기분 신청' && sOf('방금예순')?.deadline === '' && sOf('방금예순')?.status === 'evidence' && unclaimedDeadlines(senItems).length === 0, JSON.stringify([sOf('올해입사고령')?.deadlineLabel, sOf('막예순')?.deadlineLabel, sOf('방금예순')?.deadline]))
  // 2027년 채용분은 지침이 없다 — 금액 · 기한을 확정처럼 말하지 않는다 · 채용 예정자는 '채용 전 참여신청' 이 원칙
  const y27 = analyzeRoster([emp('내년청년', '2000-02-02', '2027-01-10')], { baseDate: '2027-02-01' })
  const i27 = findUnclaimed({ rows: y27.rows, today: '2027-02-01' }).find((i) => i.name === '내년청년' && i.programId === 'youth_jump')
  const soon = analyzeRoster([emp('예정청년', '2000-02-02', '2026-12-28')], { baseDate: TODAY })
  const iSoon = findUnclaimed({ rows: soon.rows, today: TODAY }).find((i) => i.name === '예정청년' && i.programId === 'youth_jump')
  check('  2027년 채용분: 지침 확정 전 → 추가 증빙 · 금액 · 기한 없음 / 채용 예정자: 채용 전 참여신청이 원칙이라고 적는다', i27?.status === 'evidence' && i27.estimate === null && i27.deadline === '' && i27.why.includes('2027년 채용분의 사업 지침이 아직 없어요') && i27.why.includes('2026년 기준이면 2027-04-10까지') && (iSoon?.why ?? '').includes('채용 전에 참여신청') && iSoon?.deadline === '2027-03-28', JSON.stringify([i27, iSoon?.why]))
  // 같은 이름 · 같은 입사일인 두 사람은 생년월일로 가른다 · 병역 가산이 있어야 청년인 사람은 기한이 지나면 줄에 올리지 않는다
  const twins = analyzeRoster([emp('김민수', '1999-01-01', '2026-11-01'), emp('김민수', '2000-05-05', '2026-11-01'), emp('서른일곱', '1989-06-01', '2026-02-01')], { baseDate: TODAY })
  const tItems = findUnclaimed({ rows: twins.rows, today: TODAY })
  check('  동명이인(생년월일 다름)은 두 줄 · 사람 수도 2 · 만 37세 남(병역 가산 필요)이 기한을 넘기면 청년도약 줄 없음', tItems.filter((i) => i.name === '김민수' && i.programId === 'youth_jump').length === 2 && unclaimedSummary(tItems.filter((i) => i.name === '김민수')).people === 2 && unclaimedEstimate(tItems) === 14_400_000 && !tItems.some((i) => i.name === '서른일곱' && i.programId === 'youth_jump'))
  // 분기 소급: 오늘 기준 신청할 수 있는 끝난 분기 — 당일 · 다음 날 · 해 넘김
  const q1 = claimableQuarters('2026-12-17')
  check('  소급할 수 있는 분기: 12/17 → 2025년 4분기(12/31 마감) ~ 2026년 3분기', q1.map((x) => x.label).join() === '2025년 4분기,2026년 1분기,2026년 2분기,2026년 3분기' && q1[0].deadline === '2026-12-31' && q1[0].dday === 14)
  check('  마감 당일(12/31)은 아직 · 다음 날(1/1)은 그 분기가 빠지고 2026년 4분기가 들어온다', claimableQuarters('2026-12-31')[0].label === '2025년 4분기' && claimableQuarters('2026-12-31')[0].dday === 0 && claimableQuarters('2027-01-01').map((x) => x.label).join() === '2026년 1분기,2026년 2분기,2026년 3분기,2026년 4분기')
  // 5인 미만 예외 · 감원 문구
  check('  청년도약 5인 미만 예외 8가지(지침) · 진단 문구에 예외 기업', YOUTH_JUMP_SMALL_EXCEPTIONS.length === 8 && (diagnoseHiring({ ...BASE_ANSWERS, companySize: 3 }, PROGRAM_LIST).find((r) => r.program.id === 'youth_jump')?.cautions.join() ?? '').includes('예외 기업'))
}

// ── 정년 도래 예측(retirePlan) — 회사 정년 규정 기준 · 5년 안 · 모르면 참고라고 밝힘 · 받는다고 하지 않음 ──
{
  const TODAY = '2026-12-17'
  const emp = (name: string, birthDate: string | null, hireDate: string | null, extra: Partial<RosterEmployee> = {}): RosterEmployee => ({ name, birthDate, gender: 'M', rrnMasked: null, hireDate, loseDate: null, statusRaw: '', insuranceRaw: '', workplace: '', bizNo: '', ins: { np: true, hi: true, wc: true, ei: true }, insKnown: { np: true, hi: true, wc: true, ei: true }, ...extra })
  const LIST: RosterEmployee[] = [
    emp('오늘정년', '1966-12-17', '2010-01-01'), // 오늘 만 60세 — 당일부터 '이른 사람'(미청구 발굴이 본다)
    emp('어제정년', '1966-12-16', '2010-01-01'), // 어제 만 60세 — 이미 이름
    emp('내일정년', '1966-12-18', '2010-01-01'),
    emp('내일정년', '1966-12-18', '2010-01-01'), // 같은 사람이 두 줄 — 한 번만
    emp('일년경계', '1967-12-17', '2012-03-01'), // 꼭 1년 뒤 — 1년 안
    emp('일년하루', '1967-12-18', '2012-03-01'), // 1년 + 하루 — 5년 안
    emp('오년경계', '1971-12-17', '2015-01-01'), // 꼭 5년 뒤 — 들어감
    emp('오년하루', '1971-12-18', '2015-01-01'), // 5년 + 하루 — 빠짐
    emp('윤년생', '1968-02-29', '2015-01-01'), // 2028-02-29(윤년)
    emp('근속짧음', '1967-06-01', '2025-06-02'), // 정년 2027-06-01 · 입사 + 2년 = 2027-06-02 → 하루 모자람
    emp('근속딱', '1967-06-01', '2025-06-01'), // 입사 + 2년 = 정년일 → 됨
    emp('입사모름', '1968-08-08', null),
    emp('생일모름', null, '2015-01-01'),
    emp('젊은이', '1995-01-01', '2020-01-01'),
    emp('퇴사자', '1967-01-01', '2010-01-01', { statusRaw: '상실', loseDate: '2026-11-30' }),
    emp('상실일만', '1967-02-01', '2010-01-01', { loseDate: '2026-11-30' }), // 상태 칸 없이 상실일만 — 퇴사자
    emp('대표님', '1967-03-03', '2005-01-01', { rel: 'ceo' }),
    emp('가입안함', '1967-04-04', '2000-01-01', { ins: { np: true, hi: true, wc: true, ei: false } }), // 고용보험 미가입으로 보임
  ]
  const a = analyzeRoster(LIST, { baseDate: TODAY })
  const RULE_NO = '정년 60세 · 정년 뒤 재고용 · 연장 조항 없음(취업규칙)'
  const RULE_YES = '정년 60세 · 정년 뒤 재고용 조항 있음(취업규칙)'
  const RULE_EXT = '정년 62세 · 법정 정년(60세)보다 늦음 — 정년 연장 조항 있음(취업규칙 · 늘린 때 확인)'
  const RULE_AB = '정년 없음(정년 폐지) — 계속고용 제도 있음(취업규칙)'
  const p0 = buildRetirePlan({ rows: a.rows, today: TODAY, ruleLine: RULE_NO })
  const who = (plan: typeof p0, n: string) => plan.people.find((x) => x.name === n)
  check('정년 도래: 오늘 만 60세 · 어제 만 60세는 이미 이른 사람(미청구 발굴이 같은 날부터 본다) · 내일은 1일', !who(p0, '오늘정년') && !who(p0, '어제정년') && p0.reached === 2 && who(p0, '내일정년')?.daysLeft === 1 && who(p0, '내일정년')?.reachDate === '2026-12-18')
  check('  같은 사람이 두 줄이면 한 번만(줄 · 재직자 수)', p0.people.filter((x) => x.name === '내일정년').length === 1)
  check('  1년 경계: 꼭 1년 뒤는 1년 안 · 하루 더 지나면 5년 안', who(p0, '일년경계')?.band === 'soon' && who(p0, '일년경계')?.reachDate === '2027-12-17' && who(p0, '일년하루')?.band === 'plan')
  check('  5년 경계: 꼭 5년 뒤(2031-12-17)는 들어가고 하루 뒤는 빠짐', who(p0, '오년경계')?.reachDate === '2031-12-17' && !who(p0, '오년하루'))
  check('  윤년 2/29 생 → 2028-02-29 · 평년에 이르는 해(만 61세 2029)는 3/1(만 나이 셈과 같게)', who(p0, '윤년생')?.reachDate === '2028-02-29' && buildRetirePlan({ rows: a.rows, today: TODAY, ruleLine: '정년 61세 · 정년 뒤 재고용 조항 있음(취업규칙)' }).people.find((x) => x.name === '윤년생')?.reachDate === '2029-03-01' && reachAgeDate('1968-02-29', 61) === '2029-03-01' && reachAgeDate('1968-02-29', 60) === '2028-02-29')
  check('  정년 전 근속 2년: 딱 2년은 됨 · 하루 모자라면 대상이 아닐 수 있음 · 입사일 모르면 확인', who(p0, '근속딱')?.tenure === 'ok' && who(p0, '근속짧음')?.tenure === 'short' && who(p0, '근속짧음')?.check === true && who(p0, '입사모름')?.tenure === 'unknown' && who(p0, '입사모름')?.check === false)
  check('  젊은 직원 · 퇴사자(상태 칸 · 상실일만) · 생년월일 모르는 사람은 줄에 없음 · 대표 · 고용보험 미가입은 표시하고 수에서 뺌', !who(p0, '젊은이') && !who(p0, '퇴사자') && !who(p0, '상실일만') && !who(p0, '생일모름') && p0.unknownBirth === 1 && who(p0, '대표님')?.check === true && who(p0, '가입안함')?.noEi === true && who(p0, '가입안함')?.check === true && p0.flagged === 3)
  check('  상실일만 있는 명부: 상실일이 기준일 이전이면 퇴사 · 앞날이면 아직 재직', classifyEmployee(emp('x', '1967-02-01', '2010-01-01', { loseDate: '2026-11-30' }), { baseDate: TODAY }).active === false && classifyEmployee(emp('x', '1967-02-01', '2010-01-01', { loseDate: '2027-01-31' }), { baseDate: TODAY }).active === true && classifyEmployee(emp('x', '1967-02-01', '2010-01-01'), { baseDate: TODAY }).active === true)
  const plain = p0.people.filter((x) => !x.check)
  check('  가까운 순 · 수는 표시 없는 사람만 · 재직 피보험자 · 60세 이상 비율(소수 한 자리) · 한도(14명 → 4명)', p0.people.map((x) => x.daysLeft).every((d, i, arr) => i === 0 || arr[i - 1] <= d) && p0.soon === plain.filter((x) => x.band === 'soon').length && p0.later === plain.length - p0.soon && p0.headcount === 14 && p0.cap === 4 && p0.seniorRatio === 14.3, JSON.stringify([p0.soon, p0.later, p0.headcount, p0.cap, p0.seniorRatio]))
  check('  제도 없음(회사 정년 60세): 기준 = 업체 기록 · 첫 도래 분기 전에 취업규칙에 넣으라는 준비 · 6개월 전이 이미 지났으면 상담은 지금 · 달력에는 안 심음', p0.basis === 'rule' && p0.type === 'none' && p0.retireAge === 60 && p0.continuing === 'no' && p0.basisText.includes('회사 정년 만 60세') && p0.steps[0].includes('취업규칙에 넣습니다(10명 이상이면 변경 신고)') && p0.steps[0].includes('2026년 4분기') && p0.consult?.now === true && (p0.consult?.why ?? '').includes('전에 계속고용제도') && retireConsultDeadline(p0).length === 0)
  // 제도가 있는 회사 · 첫 도래가 멀면 분기 첫날의 3개월 전 · 제도가 없으면 6개월 전(직원 생일이 드러나지 않게 분기로 센다)
  const far = analyzeRoster([emp('멀리', '1968-09-01', '2010-01-01'), emp('더멀리', '1970-01-01', '2010-01-01')], { baseDate: TODAY })
  const pYes = buildRetirePlan({ rows: far.rows, today: TODAY, ruleLine: RULE_YES })
  const pNo = buildRetirePlan({ rows: far.rows, today: TODAY, ruleLine: RULE_NO })
  check('  재고용 제도 있음 → 상담 권장 = 첫 도래 분기(2028년 3분기) 첫날의 3개월 전 · 제도 없음 → 6개월 전 · 준비 글이 다름', pYes.type === 'rehire' && pYes.firstQuarter === '2028-3' && pYes.consult?.date === '2028-04-01' && pYes.consult?.now === false && pNo.consult?.date === '2028-01-01' && pYes.steps.join().includes('6개월 안에 1년 이상 계약') && pNo.steps.join().includes('취업규칙에 넣습니다') && pYes.steps.join() !== pNo.steps.join())
  check('  신청기한 글은 규칙표 한 곳에서(따로 적지 않음) · 출처는 조 번호 없이 규정 · 가이드북', pYes.steps.join().includes('분기 마지막 날의 다음 날부터 1년 안') && pYes.source.includes('제2026-36호') && !/제12조/.test(pYes.source) && pYes.source.includes('가이드북'))
  // 회사 정년을 모르면 지어내지 않는다 — 참고라고 밝히고 취업규칙부터
  const pUnknown = buildRetirePlan({ rows: far.rows, today: TODAY, ruleLine: '' })
  check('  정년 규정 모름 → 법정 하한 만 60세로 본 참고(★) · 첫 확인은 취업규칙 · 상담은 지금 · 달력에 심지 않음', pUnknown.basis === 'legalMin' && pUnknown.retireAge === 60 && pUnknown.continuing === null && pUnknown.basisText.startsWith('★ 회사 정년 규정 확인 전') && pUnknown.asks[0].includes('취업규칙') && pUnknown.consult?.now === true && pUnknown.steps[0].includes('취업규칙을 받아') && retireConsultDeadline(pUnknown).length === 0)
  const pNoAge = buildRetirePlan({ rows: far.rows, today: TODAY, ruleLine: '정년 나이 못 읽음 · 정년 뒤 재고용 조항 있음(취업규칙)' })
  check('  취업규칙을 올렸는데 나이를 못 읽음 → 다시 올리라고 하지 않고 칸에 적어 달라고', pNoAge.basis === 'legalMin' && pNoAge.asks[0].includes("'정년 60세' 처럼 적어") && !pNoAge.asks.join().includes('서류함에 올리면'))
  // 정년을 늘린 · 없앤 회사 — 종전 정년으로 센다 · 재고용 단계 글을 붙이지 않는다
  const pExt = buildRetirePlan({ rows: far.rows, today: TODAY, ruleLine: RULE_EXT })
  check('  정년 연장 회사(지금 62세) → 늘리기 전 정년(모름 · 만 60세 참고)으로 셈 · 2028-09-01 · 재고용 계약 단계 없음 · 상담은 지금(시행일 · 종전 정년 확인)', pExt.basis === 'extended' && pExt.retireAge === 60 && pExt.written === 62 && pExt.people.length === 2 && pExt.people[0].reachDate === '2028-09-01' && pExt.basisText.includes('지금 정년 만 62세') && pExt.basisText.includes('늘리기 전 정년') && !pExt.steps.join().includes('6개월 안에 1년 이상 계약') && pExt.steps[0].includes('늘린 날') && pExt.consult?.now === true && retireConsultDeadline(pExt).length === 0)
  const pAb = buildRetirePlan({ rows: far.rows, today: TODAY, ruleLine: RULE_AB })
  check('  정년 폐지 회사 → 종전 정년을 몰라 참고라고 밝히고 없앤 날 · 종전 정년을 묻는다 · 재고용 계약 단계 없음', pAb.basis === 'abolished' && pAb.basisText.includes('정년이 없는 회사') && pAb.asks[0].includes('없애기 전 정년') && !pAb.steps.join().includes('6개월 안에 1년 이상 계약') && pAb.steps[0].includes('없앤 날'))
  const p62 = buildRetirePlan({ rows: far.rows, today: TODAY, ruleLine: '정년 62세 · 정년 뒤 재고용 조항 있음(취업규칙)' })
  check('  정년 62세 · 재고용 회사 → 예정일이 2년 늦어짐(2030-09-01) · 5년 밖(2032)은 빠짐', p62.basis === 'rule' && p62.retireAge === 62 && p62.people.length === 1 && p62.people[0].reachDate === '2030-09-01' && p62.continuing === 'yes')
  const young = analyzeRoster([emp('오십팔', '1968-06-01', '2000-01-01')], { baseDate: TODAY })
  const p58 = buildRetirePlan({ rows: young.rows, today: TODAY, ruleLine: '정년 58세 · 정년 뒤 재고용 조항 있음(취업규칙)' })
  check('  60세 미만 정년(58세) → 만 60세로 봄(고령자고용법) · 58세 직원이 사라지지 않고 2028-06-01 예정', p58.retireAge === 60 && p58.written === 58 && p58.people[0]?.reachDate === '2028-06-01' && p58.reached === 0 && p58.basisText.includes('60세 미만 정년은 만 60세로'))
  const pOnlyAge = buildRetirePlan({ rows: far.rows, today: TODAY, ruleLine: '정년 60세' })
  check('  나이만 적힌 칸(조항 있는지 모름) → 제도가 있는 회사용 단계를 내지 않고 조항부터 확인', pOnlyAge.basis === 'rule' && pOnlyAge.type === null && pOnlyAge.steps[0].includes('조항이 취업규칙에 있는지부터') && !pOnlyAge.steps.join().includes('6개월 안에 1년 이상 계약') && pOnlyAge.consult?.now === true)
  check('  회사 정년 읽기: 60 · 65 · 폐지 · 빈 칸 · 터무니없는 나이 · 사람이 적는 꼴 · 검토 중인 폐지는 폐지가 아님', retireAgeOf(RULE_NO).age === 60 && retireAgeOf('정년 65세 · 정년 뒤 재고용 조항 있음(취업규칙)').age === 65 && retireAgeOf(RULE_AB).abolished && retireAgeOf('').age === null && !retireAgeOf('').abolished && retireAgeOf('정년 30세').age === null && retireAgeOf('정년 나이 못 읽음 · 정년 뒤 재고용 조항 있음(취업규칙)').age === null && retireAgeOf('정년: 60세').age === 60 && retireAgeOf('만 60세 정년').age === 60 && retireAgeOf('정년은 만 61세').age === 61 && retireAgeOf('정년 60세(정년 폐지 검토)').age === 60 && !retireAgeOf('정년 60세(정년 폐지 검토)').abolished)
  check('  제도 꼴 읽기: 재고용 · 연장 · 폐지 · 없음 · 모름', retireTypeOf(RULE_YES) === 'rehire' && retireTypeOf(RULE_EXT) === 'extend' && retireTypeOf(RULE_AB) === 'abolish' && retireTypeOf(RULE_NO) === 'none' && retireTypeOf('정년 60세') === null && retireTypeOf('') === null && retireTypeOf('정년 60세 · 정년 연장 검토') === null)
  // 근속이 모자란 사람 · 대표로 표시된 사람은 '첫 대상' 으로 치지 않는다
  const mixed = analyzeRoster([emp('짧은분', '1967-06-01', '2026-01-01'), emp('대표', '1967-07-01', '2000-01-01', { rel: 'ceo' }), emp('진짜첫', '1968-03-01', '2010-01-01')], { baseDate: TODAY })
  const pMix = buildRetirePlan({ rows: mixed.rows, today: TODAY, ruleLine: RULE_YES })
  check('  첫 대상 · 상담 권장 · 수는 근속 2년이 되고 대표 · 임원이 아닌 사람만(2028년 1분기 첫날의 3개월 전)', pMix.people[0].name === '짧은분' && pMix.firstQuarter === '2028-1' && pMix.consult?.date === '2027-10-01' && pMix.soon === 0 && pMix.later === 1 && pMix.flagged === 2)
  const onlyCeo = analyzeRoster([emp('대표', '1967-07-01', '2000-01-01', { rel: 'ceo' })], { baseDate: TODAY })
  const pCeo = buildRetirePlan({ rows: onlyCeo.rows, today: TODAY, ruleLine: RULE_YES })
  check('  대표 한 사람뿐 → 줄에는 표시와 함께 · 상담일 · 붙일 기한 0 · 카드 줄 0', pCeo.people.length === 1 && pCeo.consult === null && retireConsultDeadline(pCeo).length === 0 && retireCardLine(retireForRecord(pCeo, TODAY), TODAY, RULE_YES) === '')
  // 도래 예정이 없으면 상담일도 붙일 기한도 없다
  const none = analyzeRoster([emp('젊은이', '1995-01-01', '2020-01-01'), emp('이미지남', '1960-01-01', '2000-01-01')], { baseDate: TODAY })
  const pNone = buildRetirePlan({ rows: none.rows, today: TODAY, ruleLine: RULE_YES })
  check('  5년 안 도래 예정 0 → 상담일 없음 · 붙일 기한 0 · 준비 안내 빈 글 · 이미 이른 사람은 미청구 발굴로 안내', pNone.people.length === 0 && pNone.consult === null && retireConsultDeadline(pNone).length === 0 && retirePrepText('한솔', pNone) === '' && pNone.reached === 1 && pNone.steps[0].includes('미청구 지원금 발굴'))
  const pBirth = buildRetirePlan({ rows: analyzeRoster([emp('생일모름', null, '2015-01-01')], { baseDate: TODAY }).rows, today: TODAY, ruleLine: RULE_YES })
  check('  생년월일을 하나도 모르는 명부 → 못 봤다고 한 줄(판을 숨기지 않게 unknownBirth)', pBirth.people.length === 0 && pBirth.unknownBirth === 1 && pBirth.steps[0].includes('생년월일을 몰라'))
  // 업체 기록에는 수 · 분기 · 상담 권장일만 — 생일을 되짚을 수 있는 날짜를 싣지 않는다
  const rec = retireForRecord(pYes, TODAY)
  const recJson = JSON.stringify(rec)
  check('  업체 기록 요약: 수 · 분기 · 앞날 상담 권장일 · 진단한 달만(이름 · 생년월일 · 정년 도래 날짜 0)', Object.keys(rec).join() === 'age,written,basis,type,soon,later,flagged,firstQ,consult,asOf' && rec.firstQ === '2028-3' && rec.consult === '2028-04-01' && rec.asOf === '2026-12' && !recJson.includes('09-01') && !recJson.includes('1968') && !recJson.includes('1970') && !recJson.includes('멀리') && retireForRecord(p0, TODAY).consult === '', recJson)
  const dl = retireConsultDeadline(pYes)
  check('  붙일 기한: 업체마다 한 줄 · 이름 없이 수만 · hard 아님 · 권장일이라고 적음 · 메모에 정확한 날짜 없이 분기만', dl.length === 1 && dl[0].date === '2028-04-01' && dl[0].title === '계속고용장려금 사전 상담 — 정년 도래 예정 2명' && !('hard' in dl[0]) && dl[0].note.includes('권장일(공식 기한 아님)') && dl[0].note.includes('2028년 3분기') && !dl[0].note.includes('9.1') && maskStaff(dl[0].title) === dl[0].title)
  const card = retireCardLine(rec, TODAY, RULE_YES)
  check('  맞춤 추천 카드 한 줄: 수 · 첫 도래 분기 · 기준 · 진단한 달 · 제도 꼴에 맞는 끝말(금액 · 수급 여부 0)', card === '정년 도래 예정 5년 안 2명 · 첫 도래 2028년 3분기(회사 정년 60세 기준 · 2026년 12월 진단) — 계속고용 대상 확인 상담' && !/만\s*원|받을 수 있/.test(card), card)
  check('  카드: 첫 도래 분기가 지나면 낡은 수를 말하지 않고 다시 진단하라고 · 분기 마지막 날까지는 그대로', retireCardLine(rec, '2028-10-01', RULE_YES).includes('진단 뒤 정년에 이른 직원이 있어요 · 명부를 다시 진단해 주세요') && retireCardLine(rec, '2028-09-30', RULE_YES) === retireCardLine(rec, TODAY, RULE_YES))
  check('  카드: 붙인 뒤 정년 칸이 바뀌면(62세) 다시 진단하라고 · 칸을 안 넘기면 견주지 않음', retireCardLine(rec, TODAY, '정년 62세 · 정년 뒤 재고용 조항 있음(취업규칙)').includes('칸이 바뀌었어요') && retireCardLine(rec, TODAY) === card)
  check('  카드: 규정 모름 · 연장 · 폐지 회사는 그 말로 · 값이 없으면 빈 글', retireCardLine(retireForRecord(pUnknown, TODAY), TODAY, '').includes('정년 규정 확인 전 · 만 60세 기준 참고') && retireCardLine(retireForRecord(pUnknown, TODAY), TODAY, '').endsWith('정년 · 계속고용 조항 확인 상담') && retireCardLine(retireForRecord(pExt, TODAY), TODAY, RULE_EXT).includes('정년을 늘린 회사') && retireCardLine(retireForRecord(pAb, TODAY), TODAY, RULE_AB).includes('정년 폐지 회사') && retireCardLine(retireForRecord(pNo, TODAY), TODAY, RULE_NO).endsWith('계속고용제도 준비 상담') && retireCardLine(undefined) === '' && retireCardLine({ soon: 0, later: 0 }) === '' && retireCardLine(retireForRecord(pNone, TODAY), TODAY) === '')
  const prep = retirePrepText('한솔테크', pNo)
  check('  준비 안내 글: 회사 이름 · 준비할 것 · 확인 부탁 · 금액 0 · 확정 아님 · 직원 이름 0', prep.startsWith('한솔테크에 곧 정년에 이르는 직원이 있어') && prep.includes('[준비할 것]') && prep.includes('[확인 부탁드릴 것]') && prep.includes('지원이 확정된 것은 아닙니다') && !/\d+만\s*원/.test(prep) && !prep.includes('멀리'))
  check('  60세 이상 비율 · 한도는 참고로(10명 미만은 3명 · 명부가 비면 모름 · 잘못된 날짜면 0)', pYes.cap === 3 && pYes.seniorRatio === 0 && buildRetirePlan({ rows: [], today: TODAY, ruleLine: RULE_YES }).cap === null && buildRetirePlan({ rows: a.rows, today: '2026-02-31', ruleLine: RULE_YES }).people.length === 0)
  // 미청구 발굴과 같은 사람을 다르게 말하지 않는다 — 회사 정년(62세 · 재고용)을 알면 만 61세는 아직 정년 전
  const sixtyOne = analyzeRoster([emp('예순하나', '1965-06-01', '2000-01-01')], { baseDate: TODAY })
  const hasSenior = (age?: number) => findUnclaimed({ rows: sixtyOne.rows, today: TODAY, retireAge: age }).some((u) => u.programId === 'senior_continue')
  const RULE_62 = '정년 62세 · 정년 뒤 재고용 조항 있음(취업규칙)'
  check('  미청구 발굴: 회사 정년 62세(재고용)면 만 61세는 계속고용 줄 없음 · 정년 도래 판에 예정 · 정년을 모르면 예전처럼 줄', !hasSenior(unclaimedRetireAge(companyRetireOf(RULE_62))) && buildRetirePlan({ rows: sixtyOne.rows, today: TODAY, ruleLine: RULE_62 }).people[0]?.reachDate === '2027-06-01' && hasSenior(undefined) && hasSenior(unclaimedRetireAge(companyRetireOf(''))))
  check('  미청구 발굴에 넘기는 회사 정년: 나이를 아는 60세 초과 회사만(연장 · 폐지 · 모름 · 60세는 넘기지 않음)', unclaimedRetireAge(companyRetireOf(RULE_62)) === 62 && unclaimedRetireAge(companyRetireOf(RULE_EXT)) === undefined && unclaimedRetireAge(companyRetireOf(RULE_AB)) === undefined && unclaimedRetireAge(companyRetireOf('')) === undefined && unclaimedRetireAge(companyRetireOf(RULE_YES)) === undefined)
}

// ── D-982 회차 일정에 끝날 받기 — 육아휴직 · 단축의 회차 · 금액 · 신청기한을 실제 기간으로(별표 5 ※ 남은 날 나누기 · 기한 표 endWindow) ──
{
  const shape = (p: { rounds: { date: string; amount: number }[] } | null) => (p ? p.rounds.map((r) => `${r.date}:${r.amount}`).join(',') : 'null')
  const T = (ymd: string) => new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)))
  // 기간 끝날은 민법대로 — 끝 달에 같은 날이 없으면 그 달 말일 · 1일 시작은 끝 달 말일
  check('D-982 기간 끝날: 3/2 부터 12개월 → 다음 해 3/1 · 1/31 부터 1개월 → 2/28 · 11/30 부터 3개월 → 2/28 · 2027.11.30 부터 3개월 → 2028.2.29(윤년) · 1/1 부터 3개월 → 3/31',
    periodEnd('2026-03-02', 12) === '2027-03-01' && periodEnd('2026-01-31', 1) === '2026-02-28' && periodEnd('2026-11-30', 3) === '2027-02-28' && periodEnd('2027-11-30', 3) === '2028-02-29' && periodEnd('2026-01-01', 3) === '2026-03-31')
  const s12 = leaveSpan('2026-03-02', '2027-03-01')!
  const s7 = leaveSpan('2026-03-02', '2026-10-11')!
  check('D-982 기간 재기: 3/2 ~ 다음 해 3/1 = 꽉 찬 12개월 · 365일 / 3/2 ~ 10/11 = 7개월 + 10일(남은 날이 시작하는 10월의 31일로 나눔)',
    s12.months === 12 && s12.restDays === 0 && s12.days === 365 && s7.months === 7 && s7.restDays === 10 && s7.restMonthDays === 31 && Math.abs(spanMonths(s7) - (7 + 10 / 31)) < 1e-9, [s12, s7])
  check('D-982 끝날이 시작일보다 앞 · 잘못된 날짜 → 세지 않음(null) · 같은 날은 하루', leaveSpan('2026-05-01', '2026-04-30') === null && leaveSpan('2026-02-31', '2026-05-01') === null && leaveSchedule('parental_leave', '2026-05-01', '2026-04-30', T('2026-12-21')) === null && leaveSpan('2026-05-01', '2026-05-01')!.days === 1)
  const p12 = leaveRoundPlan('parental_leave', '2026-03-02', '2027-03-01')!
  check('D-982 꽉 찬 12개월 = 규칙표 예시와 같은 금액(45만 × 4 + 나머지 180만 = 360만) · 날짜는 3개월이 끝난 다음 날 · 나머지는 복직하고 6개월 뒤',
    shape(p12) === '2026-06-02:450000,2026-09-02:450000,2026-12-02:450000,2027-03-02:450000,2027-09-02:1800000' && p12.total === 3600000 && p12.rounds[4].label === REST_LABEL.parental_leave && p12.hold === '', shape(p12))
  const p7 = leaveRoundPlan('parental_leave', '2026-03-02', '2026-10-11')!
  check('D-982 7개월 10일: 3 · 3 · 1개월 10일 세 회차(남은 날은 마지막 회차에) · 금액 = 월 30만 × 기간 × 절반(남은 10일은 10/31) · 나머지 = 월 30만 × 7.32개월 × 절반 · 5월 넘는 예시 회차 0',
    shape(p7) === '2026-06-02:450000,2026-09-02:450000,2026-10-12:198387,2027-04-12:1098387' && p7.rounds[2].label === '3차(7개월 10일 · 절반)' && p7.total === 2196774 && p7.notes.some((n) => n.includes('10일') && n.includes('31일')), shape(p7))
  check('D-982 신청기한(기한 표 endWindow): 휴직 중 몫은 모두 끝난 날부터 12개월(알리는 날은 하루 앞) · 나머지는 6개월이 지난 날부터 12개월',
    p7.rounds.slice(0, 3).every((r) => r.claim.known && r.claim.date === '2027-10-10' && r.claim.expiresOn === '2027-10-11') && p7.rounds[3].claim.date === '2028-04-10' && p7.rounds[3].claim.expiresOn === '2028-04-11')
  // 3개월을 채운 뒤에 남은 날은 따로 한 회차 · 30일 이상이면 한 달이 안 돼도 센다
  const p6 = leaveRoundPlan('parental_leave', '2026-03-02', '2026-09-11')!
  const p30 = leaveRoundPlan('parental_leave', '2026-03-01', '2026-03-30')!
  check('D-982 6개월 10일 → 3 · 3 · 10일(따로 한 회차) · 30일(3/1 ~ 3/30) → 한 회차 30/31달',
    p6.rounds.length === 4 && p6.rounds[2].label === '3차(6개월 10일 · 절반)' && p6.rounds[2].amount === Math.round(150000 * 10 / 30) && p30.hold === '' && p30.rounds[0].label === '1차(30일 · 절반)' && p30.rounds[0].amount === 145161, [shape(p6), shape(p30)])
  const short = leaveRoundPlan('parental_leave', '2026-02-01', '2026-02-28')!
  const before = leaveRoundPlan('parental_reduce', '2025-12-01', '2026-05-31')!
  check('D-982 세지 않는 기간: 2월 한 달(28일) = 30일 미만 · 2026년 전에 시작한 단축 = 그해 기준 — 회차 · 금액 0 · 까닭 · 확인할 것',
    short.hold === 'short' && short.rounds.length === 0 && short.total === 0 && short.notes[0].includes('28일') && before.hold === 'before' && before.total === 0 && before.notes.some((n) => n.includes('2026년 전')) && before.notes.some((n) => n.startsWith('★')))
  // 한도 — 육아휴직 1년 6개월 · 단축 기본 1년(넘는 달은 ★ — 세지 않음)
  const pCap = leaveRoundPlan('parental_leave', '2026-01-05', '2027-12-31')!
  const rCap = leaveRoundPlan('parental_reduce', '2026-01-05', '2027-06-30')!
  check('D-982 한도: 23개월 휴직 → 18개월까지만(45만 × 6 + 나머지 270만 = 540만) · 단축 17개월 → 12개월까지(360만) + ★ 최대 3년 확인 · 나머지 날짜는 실제 끝날로',
    pCap.capped && pCap.rounds.length === 7 && pCap.total === 5400000 && pCap.rounds[5].date === '2027-07-05' && pCap.rounds[6].date === '2028-07-01' && pCap.notes.some((n) => n.includes('1년 6개월')) && rCap.capped && rCap.total === 3600000 && rCap.rounds[4].label === REST_LABEL.parental_reduce && rCap.notes.some((n) => n.startsWith('★ 단축 지원은 기본 1년')), [shape(pCap), shape(rCap)])
  check('D-982 ★ 글: 육아휴직 3개월 이상이면 특례(첫 3개월 월 100만 — 세지 않음) · 남성 추가 · 단축은 처음 허용 인센티브 · 2027년 몫은 확인된 기준(남성 추가는 2027년 기간 월 20만) · 2028년에 걸치면 그해 기준 다시 · 금액에는 더하지 않음',
    p12.notes.some((n) => n.includes('월 100만 원') && n.includes('대체인력')) && p12.notes.some((n) => n.includes('남성')) && !leaveRoundPlan('parental_leave', '2026-03-02', '2026-05-01')!.notes.some((n) => n.includes('100만')) && rCap.notes.some((n) => n.includes('처음 허용')) && !rCap.notes.some((n) => n.includes('남성')) && !p12.notes.some((n) => n.includes('2027년 이후')) && p12.notes.some((n) => n.includes('2027년 기간은 월 20만')) && !p7.notes.some((n) => n.includes('2027년 기간')) && leaveRoundPlan('parental_leave', '2027-01-04', '2028-01-03')!.notes.some((n) => n.includes('2028년 이후')), JSON.stringify([p12.notes, leaveRoundPlan('parental_leave', '2027-01-04', '2028-01-03')!.notes]))
  // D-1076 2027년에 시작한 휴직 · 단축 — 특례 · 단축 처음 허용 추가가 없고, 남성 추가는 월 20만
  const q12 = leaveRoundPlan('parental_leave', '2027-01-04', '2028-01-03')!
  const qR = leaveRoundPlan('parental_reduce', '2027-01-04', '2027-07-03')!
  check('D-1076 2027년 시작 — 특례(월 100만) 글 없음 · 남성 추가 월 20만 · 단축 처음 허용 추가 없음 · 금액은 그대로(월 30만 · 12개월 360만) · 2026.12.31 시작은 예전 표',
    q12.total === 3600000 && !q12.notes.some((n) => n.includes('100만')) && q12.notes.some((n) => n.includes('월 20만')) && !qR.notes.some((n) => n.includes('처음 허용')) && qR.total === 1800000
      && childcareFor('2026-12-31').leave.special !== null && childcareFor('2027-01-01').leave.special === null, JSON.stringify([q12.notes, qR.notes]))
  check('D-982 나머지 절반 이름 = 규칙표 예시 회차 이름(programs.ts)', REST_LABEL.parental_leave === DEFAULT_PROGRAMS.parental_leave.rounds.at(-1)!.label && REST_LABEL.parental_reduce === DEFAULT_PROGRAMS.parental_reduce.rounds.at(-1)!.label)
  // 신청기한 경계 — 알리는 날(하루 앞) · n개월 되는 날 · 그다음 날
  const kinds = (today: string) => leaveSchedule('parental_leave', '2026-01-05', '2026-03-04', T(today))!.schedule.rows.map((r) => r.kind).join(',')
  check('D-982 기한 경계(2개월 휴직 · 휴직 중 몫 기한 2027.3.4): 하루 앞 · 당일은 신청 지연 · 다음 날 기한 만료 · 나머지는 아직(신청 지연)',
    kinds('2027-03-03') === '신청 지연,신청 지연' && kinds('2027-03-04') === '신청 지연,신청 지연' && kinds('2027-03-05') === '기한 만료,신청 지연' && leaveSchedule('parental_leave', '2026-01-05', '2026-03-04', T('2027-03-05'))!.schedule.expired === 1, [kinds('2027-03-03'), kinds('2027-03-05')])
  const ls = leaveSchedule('parental_leave', '2026-03-02', '2026-10-11', T('2026-12-21'), [true])!
  check('D-982 받음 표시 → 받은 · 남은 금액(첫 회차 45만) · 총액 = 회차 합', ls.schedule.received === 450000 && ls.schedule.remaining === 2196774 - 450000 && ls.schedule.total === 2196774 && ls.schedule.rows[0].kind === '지급 완료')
  const lrows = leaveSchedule('parental_leave', '2026-03-02', '2026-10-11', T('2026-12-21'))!.schedule.rows
  const dl = roundDeadlines('육아휴직 지원금(사업주)(휴직 시작 3/2)', lrows, { mergeSameDue: true })
  const hard = dl.filter((d) => d.hard)
  check('D-982 달력: 회차마다 신청 가능일 한 줄 · 같은 날 같은 마감은 한 줄로(휴직 중 몫 세 회차 → "1차 … 외 2개 회차 신청 마감") · 나머지 마감은 따로',
    dl.length === 6 && hard.length === 2 && hard[0].date === '2027-10-10' && hard[0].title === '육아휴직 지원금(사업주)(휴직 시작 3/2) 1차(3개월 · 절반) 외 2개 회차 신청 마감' && hard[1].date === '2028-04-10' && hard[1].title.endsWith('나머지 절반(복직 6개월 뒤) 신청 마감'), dl.map((d) => `${d.date}:${d.title}`))
  // 합치기는 끝날로 센 육아 회차만 — 청년도약처럼 같은 날 마감이 겹치는 지원금의 기한 줄 · '놓치면 끝나는 기한' 수는 예전 그대로
  const yRows = roundSchedule('2026-01-15', DEFAULT_PROGRAMS.youth_jump, T('2027-02-10'), [], { exactBase: true }).rows
  check('D-982 같은 날 마감 합치기는 고른 곳만 — 청년도약 기한 줄 수 그대로 · 육아도 고르지 않으면 회차마다', roundDeadlines('청년도약', yRows).filter((d) => d.hard).length === yRows.filter((r) => !r.isPaid && r.kind !== '기한 만료' && r.claimBy && (r.claimDday !== null && r.claimDday < 0 ? r.expiresOn : r.claimBy) !== r.date).length && roundDeadlines('육아', lrows).filter((d) => d.hard).length === 4)
  // 검토 반영 — 달 끝 · 윤년에서 하루 이르지 않게(민법 — 다음 날부터 센 기간의 끝)
  const pEnd = leaveRoundPlan('parental_leave', '2026-03-31', '2026-08-30')!
  check('D-982 나머지 절반 신청 가능일: 8/30 끝 → 8/31 복직부터 6개월(다음 해 2/28까지) 계속 고용 → 3/1부터(2/28 아님)', pEnd.rounds.at(-1)!.date === '2027-03-01', pEnd.rounds.at(-1)!.date)
  check('D-982 기한 끝(만료)은 윤년에 하루 이르지 않음: 2027.2.28 끝 → 휴직 중 몫 2028.2.29까지 · 보통 날은 예전과 같은 날', endWindowExpiresOn('parental_leave', '2027-02-28') === '2028-02-29' && endWindowExpiresOn('parental_leave', '2026-10-11') === '2027-10-11' && endWindowExpiresOn('parental_leave', '2026-10-11', 'rest') === '2028-04-11' && endWindowExpiresOn('replace_worker', '2026-10-11', 'rest') === '2027-11-11')
  check('D-982 단축 글: 2026년 전 보류에 "금액 등이 달라요" 없음 · 30일 미만에 출산전후휴가 말 없음 · 육아휴직은 그대로',
    !before.notes[0].includes('금액') && !leaveRoundPlan('parental_reduce', '2026-02-01', '2026-02-28')!.notes[0].includes('출산전후휴가') && short.notes[0].includes('출산전후휴가'))
  check('D-982 한도는 누적 — "같은 자녀로 이미 쓴 … 한도에서 빠져요" ★ 한 줄(육아휴직 1년 6개월 · 단축 기본 1년)', p12.notes.some((n) => n.startsWith('★ 같은 자녀로 이미 쓴 육아휴직') && n.includes('1년 6개월')) && rCap.notes.some((n) => n.startsWith('★ 같은 자녀로 이미 쓴 단축') && n.includes('기본 1년')))
  check('D-982 끝날 없이 고른 회차 일정은 예전 그대로(규칙표 12개월 예시 · 신청기한 ★)', roundSchedule('2026-03-02', DEFAULT_PROGRAMS.parental_leave, T('2026-12-21'), [], { exactBase: true }).rows.map((r) => `${r.date}:${r.claimBy}`).join(',') === '2026-06-02:,2026-09-02:,2026-12-02:,2027-03-02:,2027-09-02:')
}

// ── D-992 원본 화면에서 육아휴직 · 단축을 끝날과 함께 등록 — 그 기간의 회차(날짜 · 금액) · 회차 날짜는 roundDate 한 함수(날짜 없는 회차는 예전 그대로) ──
{
  check('D-992 roundDate — 회차에 날짜가 있으면 그 날 · 없거나 잘못된 꼴이면 예전 그대로 입사일 + n개월(한 글자도 같음)',
    roundDate('2026-03-02', { month: 6 }) === addMo('2026-03-02', 6) && roundDate('2026-03-02', { month: 6, date: '2026-10-12' }) === '2026-10-12' && roundDate('2026-03-02', { month: 6, date: '' }) === addMo('2026-03-02', 6) && roundDate('2026-03-02', { month: 6, date: '10/12' }) === addMo('2026-03-02', 6))
  const reg = leaveRegisterRounds('parental_leave', '2026-03-02', '2026-10-11')!
  check('D-992 등록 회차 — 3/2 ~ 10/11 육아휴직 = 회차 일정 탭과 같은 네 회차(날짜 · 금액 · 이름) · 합계 2,196,774 · 받은 것 0 · 바로 저장 모양(isPaid · received)',
    !!reg && !reg.hold && reg.rounds.map((r) => `${r.date}:${r.amount}`).join(',') === '2026-06-02:450000,2026-09-02:450000,2026-10-12:198387,2027-04-12:1098387' && reg.total === 2196774 && reg.rounds.every((r) => r.isPaid === false && r.received === 0 && typeof r.month === 'number') && reg.rounds[2].label === '3차(7개월 10일 · 절반)',
    reg?.rounds)
  const held = leaveRegisterRounds('parental_reduce', '2025-12-01', '2026-05-31')!
  check("D-992 세지 않는 기간(2026년 전 시작) → hold · 회차 0 · 까닭 한 줄 / 끝날이 앞 · 날이 비면 null(예시 회차 그대로) · 육아 말고 다른 지원금 null",
    held.hold && held.rounds.length === 0 && held.total === 0 && held.note.includes('2026년 전') && leaveRegisterRounds('parental_leave', '2026-05-01', '2026-04-30') === null && leaveRegisterRounds('parental_leave', '2026-05-01', '') === null && leaveRegisterRounds('youth_jump', '2026-03-02', '2026-10-11') === null)
  // 회차 날짜를 읽는 모듈 쪽(다음 회차 날 · D-day)도 같은 함수 — 날짜 회차는 그 날
  const dated = { hireDate: '2026-03-02', rounds: reg.rounds }
  check('D-992 모듈 쪽 다음 회차 날 = 회차에 적힌 날(2026-06-02 — 입사일 + 3개월이 아니라 휴직 3개월이 끝난 다음 날) · 받은 회차는 건너뜀',
    empNextDate(dated as never) === '2026-06-02' && empNextDate({ hireDate: '2026-03-02', rounds: reg.rounds.map((r, i) => (i < 2 ? { ...r, isPaid: true } : r)) } as never) === '2026-10-12' && empNextDate({ hireDate: '2026-01-01', rounds: [{ month: 6, amount: 1, label: 'x', isPaid: false, received: 0 }] } as never) === addMo('2026-01-01', 6))
}
// ── D-993 끝날과 함께 등록한 육아 회차의 신청기한 — 기한 표 endWindow 로(회차 일정 탭과 같은 날) · 알림이 '기한 만료' 를 가른다 ──
{
  const reg = leaveRegisterRounds('parental_leave', '2026-03-02', '2026-10-11')!
  const emp = { programId: 'parental_leave', hireDate: '2025-05-12', leaveEndDate: '2026-10-11' }
  const c0 = employeeRoundClaim(emp, 0, reg.rounds[0])
  const c3 = employeeRoundClaim(emp, 3, reg.rounds[3])
  const plan = leaveRoundPlan('parental_leave', '2026-03-02', '2026-10-11')!
  check('D-993 휴직 중 몫 신청기한 = 끝난 날부터 12개월(2027-10-11 · 알리는 날 하루 앞) · 나머지 절반 = 2028-04-11 — 회차 일정 탭 · 설계서와 같은 값',
    c0.known && c0.expiresOn === '2027-10-11' && c0.date === '2027-10-10' && c3.known && c3.expiresOn === '2028-04-11' && c0.expiresOn === plan.rounds[0].claim.expiresOn && c3.expiresOn === plan.rounds[3].claim.expiresOn, [c0, c3])
  check('D-993 끝날을 모르면 · 날짜 회차가 아니면 육아 지원금은 예전처럼 모름(만료라고 단정하지 않음) · 다른 지원금은 claimDeadlineOf 그대로',
    !employeeRoundClaim({ programId: 'parental_leave', hireDate: '2025-05-12' }, 0, reg.rounds[0]).known && !employeeRoundClaim(emp, 0, { month: 3, label: '1차' }).known &&
      JSON.stringify(employeeRoundClaim({ programId: 'youth_jump', hireDate: '2026-03-02' }, 0, { month: 6 })) === JSON.stringify(claimDeadlineOf('youth_jump', '2026-03-02', { index: 0, month: 6 })))
  // 알림 — 신청 가능일이 지났고 신청기한까지 지났으면 '기한 만료'(예전: 육아는 기한을 몰라 늘 '신청 지연')
  const comps = [{ id: 'c1', name: '휴직상사', meta: emptyCompanyMeta() }]
  const rec = { id: 'e1', clientId: 'c1', name: '박육아', hireDate: '2025-05-12', birthDate: '', empType: '정규직', programId: 'parental_leave', stage: 'preparing', rounds: reg.rounds, docs: [], memo: '', leaveEndDate: '2026-10-11' } as never
  const late = ddayAlerts([rec], comps, new Date(2027, 9, 20), 7).filter((t) => t.title === '박육아')
  const soon = ddayAlerts([rec], comps, new Date(2027, 9, 1), 7).filter((t) => t.title === '박육아')
  check("D-993 알림 — 2027-10-20(휴직 중 몫 기한 지남): 1 · 2 · 3차 '기한 만료' · 나머지 절반은 '신청 지연' 아님(아직 안 옴) / 2027-10-01: '신청 지연 · 신청기한 2027-10-10까지(D-9)'",
    late.filter((t) => t.kind === '기한 만료').length === 3 && soon.some((t) => t.kind === '신청 지연' && t.sub.includes('신청기한 2027-10-10까지(D-9)')),
    { late: late.map((t) => [t.kind, t.sub]), soon: soon.map((t) => [t.kind, t.sub]) })
}
// D-1001 육아휴직 · 단축이 끝나기 전 — 복직(단축 끝) 뒤 6개월 계속 고용해야 나머지 절반(알리기만 · 회차 표 그대로)
{
  const reg = leaveRegisterRounds('parental_leave', '2026-03-02', '2026-10-11')!
  const comps = [{ id: 'c1', name: '휴직상사', meta: emptyCompanyMeta() }]
  const rec = (over: Record<string, unknown> = {}) => ({ id: 'e1', clientId: 'c1', name: '박육아', hireDate: '2025-05-12', birthDate: '', empType: '정규직', programId: 'parental_leave', stage: 'inprogress', rounds: reg.rounds, docs: [], memo: '', leaveEndDate: '2026-10-11', ...over }) as never
  const back = (r: never, d: Date) => ddayAlerts([r], comps, d, 7).filter((t) => t.id === 'back-e1')
  const a1 = back(rec(), new Date(2026, 8, 20))
  check("D-1001 끝나는 날 22일 전 — '복직 예정' · '휴직상사 · 2026-10-12 복직 — 그 뒤 6개월 계속 고용해야 나머지 절반을 받아요' · D-22",
    a1.length === 1 && a1[0].kind === '복직 예정' && a1[0].sub === '휴직상사 · 2026-10-12 복직 — 그 뒤 6개월 계속 고용해야 나머지 절반을 받아요' && a1[0].dday === 22, a1)
  check('D-1001 30일보다 앞 · 이미 복직 · 퇴사 · 최종지급완료 · 나머지 절반 받음 · 끝날 모름 → 없음',
    back(rec(), new Date(2026, 7, 1)).length === 0 && back(rec(), new Date(2026, 9, 13)).length === 0 && back(rec({ stage: 'resigned' }), new Date(2026, 8, 20)).length === 0 &&
      back(rec({ stage: 'completed' }), new Date(2026, 8, 20)).length === 0 && back(rec({ rounds: reg.rounds.map((r, i, a) => (i === a.length - 1 ? { ...r, isPaid: true } : r)) }), new Date(2026, 8, 20)).length === 0 &&
      back(rec({ leaveEndDate: undefined }), new Date(2026, 8, 20)).length === 0)
  const red = back(rec({ programId: 'parental_reduce' }), new Date(2026, 9, 11))
  check("D-1001 단축은 '단축 끝 예정' · 칸에 넣은 끝나는 날 그대로(10/11) · 그날 당일(D-0)도", red.length === 1 && red[0].kind === '단축 끝 예정' && red[0].sub.includes('2026-10-11 단축 끝 — 그 뒤 6개월') && red[0].dday === 0, red)
  check("D-1001 회차 없이 등록한 직원(30일 미만 · 2026년 전 — 회차 0)은 '나머지 절반' 을 말하지 않음 · 없는 날짜는 받지 않음", back(rec({ rounds: [] }), new Date(2026, 8, 20)).length === 0 && leaveBackDay('2026-02-30') === '' && back(rec({ leaveEndDate: '2026-02-30' }), new Date(2026, 1, 10)).length === 0)
  check("D-1001 회차 일정 붙이기 — 복직 날 한 줄('… 복직 — 6개월 계속 고용 확인') · 지난 날은 심지 않음 · 다음 날 셈(2/28 → 3/1 · 12/31 → 1/1)",
    JSON.stringify(leaveReturnDeadline('육아휴직 지원금', 'parental_leave', '2026-10-11', new Date(2026, 8, 20))) === JSON.stringify([{ date: '2026-10-12', title: '육아휴직 지원금 복직 — 6개월 계속 고용 확인', note: '나머지 절반은 복직 뒤 6개월 계속 고용해야 받아요(직원이 스스로 그만둔 경우는 받음)' }]) &&
      leaveReturnDeadline('육아휴직 지원금', 'parental_leave', '2026-10-11', new Date(2026, 9, 13)).length === 0 && leaveBackDay('2027-02-28') === '2027-03-01' && leaveBackDay('2026-12-31') === '2027-01-01' && leaveBackDay('') === '' &&
      leaveReturnDeadline('육아기 근로시간 단축 지원금', 'parental_reduce', '2026-10-11', new Date(2026, 8, 20))[0]?.date === '2026-10-11')
}
// D-1005 대체인력 · 업무분담 — 시작일 · 휴직(단축) 끝나는 날 · 규모(+ 준 임금 · 수당 · 인수인계)로 센 회차 · 금액 · 신청기한
{
  const won = (n: number) => n
  const a = coverRoundPlan('replace_worker', '2026-03-02', '2026-10-11', { small: true })!
  check("D-1005 대체인력 30인 미만 3/2 ~ 10/11(7개월 10일) — 3개월마다 전액 · 1차 420만(6/2) · 2차 420만(9/2) · 3차(7개월 10일) 140만 × (1 + 10/31) · 총액 · 회차 이름",
    a.hold === '' && a.monthly === won(1_400_000) && a.basis === 'cap' && a.rounds.length === 3
      && a.rounds.map((r) => `${r.label}:${r.amount}:${r.date}`).join('|') === '1차(3개월):4200000:2026-06-02|2차(6개월):4200000:2026-09-02|3차(7개월 10일):1851613:2026-10-12'
      && a.total === 4_200_000 * 2 + 1_851_613, JSON.stringify(a.rounds))
  check('D-1005 신청기한 — 휴직 끝난 날부터 12개월(2027.10.11 · 알리는 날은 하루 앞) · 모든 회차 같은 기한',
    a.rounds.every((r) => r.claim.known && r.claim.expiresOn === '2027-10-11' && r.claim.date === '2027-10-10'), JSON.stringify(a.rounds.map((r) => r.claim)))
  const h = coverRoundPlan('replace_worker', '2026-03-02', '2026-10-11', { small: true, handover: true })!
  const last = h.rounds[h.rounds.length - 1]
  check("D-1005 복직 뒤 인수인계 1개월 — 회차 하나 더(140만 · 11/12부터 · 기한은 그 1개월이 지난 날부터 12개월 = 2027.11.11)",
    h.rounds.length === 4 && last.label === HANDOVER_LABEL && last.handover && last.amount === 1_400_000 && last.date === '2026-11-12' && last.claim.expiresOn === '2027-11-11', JSON.stringify(last))
  check('D-1005 규모 · 준 돈 — 30인 이상 130만 · 임금 150만이면 80% 120만(준 돈으로) · 임금 200만이면 160만 > 월 최대라 140만(over) · 업무분담 60만/40만 · 수당 30만이면 30만',
    coverMonthly('replace_worker', false) === 1_300_000 && coverRoundPlan('replace_worker', '2026-03-02', '2026-10-11', { small: true, pay: 1_500_000 })!.monthly === 1_200_000
      && coverRoundPlan('replace_worker', '2026-03-02', '2026-10-11', { small: true, pay: 1_500_000 })!.basis === 'pay'
      && coverRoundPlan('replace_worker', '2026-03-02', '2026-10-11', { small: true, pay: 2_000_000 })!.basis === 'over'
      && coverRoundPlan('replace_worker', '2026-03-02', '2026-10-11', { small: true, pay: 2_000_000 })!.monthly === 1_400_000
      && coverMonthly('work_share', true) === 600_000 && coverMonthly('work_share', false) === 400_000 && coverMonthly('work_share', true, 300_000) === 300_000)
  const w = coverRoundPlan('work_share', '2026-04-01', '2026-12-31', { small: true })!
  check('D-1005 업무분담 4/1 ~ 12/31(꽉 찬 9개월) — 180만씩 세 회차 · 기한 2027.12.31 · 인수인계 회차 없음(대체인력만)',
    w.rounds.map((r) => `${r.amount}:${r.date}`).join('|') === '1800000:2026-07-01|1800000:2026-10-01|1800000:2027-01-01'
      && w.rounds.every((r) => r.claim.expiresOn === '2027-12-31') && coverRoundPlan('work_share', '2026-04-01', '2026-12-31', { small: true, handover: true })!.rounds.length === 3, JSON.stringify(w.rounds))
  const before = coverRoundPlan('replace_worker', '2025-11-03', '2026-05-02', { small: true })!
  check('D-1005 세지 않는 것 — 2026년 전에 시작(그해 기준 · 금액 0 · 까닭 한 줄) · 규모를 안 고름 · 끝날이 앞 → null',
    before.hold === 'before' && before.rounds.length === 0 && before.total === 0 && before.notes[0].includes('2026년 전에 시작한 대체인력')
      && coverRoundPlan('replace_worker', '2026-03-02', '2026-10-11', { small: null }) === null
      && coverRoundPlan('replace_worker', '2026-03-02', '2026-03-01', { small: true }) === null
      && smallOf('small') === true && smallOf('large') === false && smallOf('') === null && smallOf(undefined) === null)
  check("D-1005 ★ 줄 — 월 최대로 셌다(임금의 80%까지) · 인수인계 앞 2개월 한도 · 단축 대체 120만 · 같은 휴직 업무분담과 중복 불가 · 2028년 몫은 그해 기준이 나오면(2027년 단가는 고시로 확인)",
    a.notes.some((n) => n.startsWith('★ 월 최대 140만 원으로 셌어요')) && a.notes.some((n) => n.includes('휴가 · 휴직 시작 전 2개월')) && a.notes.some((n) => n.includes('120만'))
      && a.notes.some((n) => n.includes('함께 받지 못해요')) && !a.notes.some((n) => n.includes('2027년 이후'))
      && !coverRoundPlan('replace_worker', '2026-09-01', '2027-03-31', { small: true })!.notes.some((n) => n.includes('그해 기준이 나오면'))
      && coverRoundPlan('replace_worker', '2027-09-01', '2028-03-31', { small: true })!.notes.some((n) => n.includes('2028년 이후 몫은 그해 기준이 나오면')), JSON.stringify(a.notes))
  check("D-1005 검토 — 임금 '250만'(wonOf) = 250만 원 → 80% 200만 > 월 최대라 140만('over') · 175만 → 80% 140만 = 월 최대면 '준 돈으로'('pay') · 감원 제한 ★ · 기간 1년 6개월 넘으면 ★",
    coverRoundPlan('replace_worker', '2026-03-02', '2026-10-11', { small: true, pay: wonOf('250만') })!.basis === 'over'
      && coverRoundPlan('replace_worker', '2026-03-02', '2026-10-11', { small: true, pay: 1_750_000 })!.basis === 'pay'
      && wonOf('1,500,000.00') === 1_500_000
      && a.notes.some((n) => n.startsWith('★ 감원 제한 —')) && !w.notes.some((n) => n.startsWith('★ 감원 제한'))
      && coverRoundPlan('work_share', '2026-01-05', '2027-12-31', { small: true })!.notes.some((n) => n.includes('육아휴직은 1년 6개월까지')) && !w.notes.some((n) => n.includes('1년 6개월까지')))
  check('D-1005 검토 — 12월에 휴직이 끝나 인수인계 달이 다음 해면 그해 기준 ★ · 인수인계 기한은 윤년 끝까지(1/31 끝 → 2028.2.29)',
    coverRoundPlan('replace_worker', '2027-06-01', '2027-12-20', { small: true, handover: true })!.notes.some((n) => n.includes('2028년 이후 몫'))
      && !coverRoundPlan('replace_worker', '2027-06-01', '2027-12-20', { small: true })!.notes.some((n) => n.includes('2028년 이후 몫'))
      && coverRoundPlan('replace_worker', '2026-09-01', '2027-01-31', { small: true, handover: true })!.rounds.at(-1)!.claim.expiresOn === '2028-02-29')
  const sch = coverSchedule('replace_worker', '2026-03-02', '2026-10-11', { small: true }, new Date(2026, 9, 20), [true, false, false])!
  check('D-1005 회차 표 — 1차 받음 · 남은 2 · 같은 기한(merge 대상) · 첫 줄 지급 완료',
    sch.schedule.rows.length === 3 && sch.schedule.received === 4_200_000 && sch.schedule.remaining === 4_200_000 + 1_851_613 && sch.schedule.rows[0].kind === '지급 완료', JSON.stringify(sch.schedule.rows.map((r) => r.kind)))
  // 달력에 심는 기한 — 같은 날 마감인 휴직 중 몫은 한 줄로 · 인수인계 몫은 따로 한 줄(받은 1차는 빠짐)
  const schH = coverSchedule('replace_worker', '2026-03-02', '2026-10-11', { small: true, handover: true }, new Date(2026, 9, 20))!
  const dl = roundDeadlines('대체인력 지원금(대체인력 사용 시작일 3/2)', schH.schedule.rows, { mergeSameDue: true }).filter((d) => d.hard)
  check('D-1005 붙이는 기한 — 휴직 중 몫 마감 2027-10-10 한 줄(세 회차) · 인수인계 마감 2027-11-10 한 줄',
    dl.length === 2 && dl[0].date === '2027-10-10' && dl[1].date === '2027-11-10' && dl[0].title.includes('외 2개 회차'), JSON.stringify(dl))
}
// D-1006 원본 화면에서 대체인력 · 업무분담을 끝날 · 규모와 함께 등록 — 회차 일정 탭과 같은 회차(날짜 · 금액) · 신청기한은 끝날로
{
  const reg = coverRegisterRounds('replace_worker', '2026-03-02', '2026-10-11', { small: true, handover: true })!
  const plan = coverRoundPlan('replace_worker', '2026-03-02', '2026-10-11', { small: true, handover: true })!
  check('D-1006 등록 회차 = 회차 일정 탭과 같은 네 회차(날짜 · 금액 · 이름 · 인수인계 포함) · 합계 · 받은 것 0 · 바로 저장 모양',
    !!reg && !reg.hold && reg.rounds.map((r) => `${r.label}|${r.date}|${r.amount}`).join(',') === plan.rounds.map((r) => `${r.label}|${r.date}|${r.amount}`).join(',')
      && reg.total === plan.total && reg.rounds.length === 4 && reg.rounds.every((r) => r.isPaid === false && r.received === 0), reg?.rounds)
  check('D-1006 규모를 모르면 · 날이 비면 · 끝날이 앞이면 null(예시 회차 그대로) · 육아 · 다른 지원금 null · 업무분담은 인수인계를 넘겨도 회차에 넣지 않음',
    coverRegisterRounds('replace_worker', '2026-03-02', '2026-10-11', { small: null }) === null && coverRegisterRounds('work_share', '2026-03-02', '', { small: true }) === null
      && coverRegisterRounds('work_share', '2026-05-01', '2026-04-30', { small: true }) === null && coverRegisterRounds('parental_leave', '2026-03-02', '2026-10-11', { small: true }) === null
      && coverRegisterRounds('work_share', '2026-03-02', '2026-10-11', { small: true, handover: true })!.rounds.every((r) => !r.label.includes('인수인계')))
  const held = coverRegisterRounds('work_share', '2025-11-03', '2026-04-30', { small: false })!
  check('D-1006 2026년 전 시작 → hold · 회차 0 · 까닭 한 줄', held.hold && held.rounds.length === 0 && held.total === 0 && held.note.includes('2026년 전'))
  const emp = { programId: 'replace_worker', hireDate: '2026-03-02', leaveEndDate: '2026-10-11' }
  const c0 = employeeRoundClaim(emp, 0, reg.rounds[0])
  const cH = employeeRoundClaim(emp, 3, reg.rounds[3])
  check('D-1006 신청기한 — 휴직 중 몫 2027-10-11(알리는 날 하루 앞) · 인수인계 몫 2027-11-11 — 회차 일정 탭 · 설계서와 같은 값',
    c0.known && c0.expiresOn === '2027-10-11' && c0.date === '2027-10-10' && cH.known && cH.expiresOn === '2027-11-11' && c0.expiresOn === plan.rounds[0].claim.expiresOn && cH.expiresOn === plan.rounds[3].claim.expiresOn, [c0, cH])
  const ws = coverRegisterRounds('work_share', '2026-03-02', '2026-10-11', { small: true })!
  const w0 = employeeRoundClaim({ programId: 'work_share', hireDate: '2026-01-05', leaveEndDate: '2026-10-11' }, 0, ws.rounds[0])
  check('D-1006 업무분담 기한도 끝날로 · 끝날을 모르거나 날짜 회차가 아니면 예전 그대로(claimDeadlineOf)',
    w0.known && w0.expiresOn === coverRoundPlan('work_share', '2026-03-02', '2026-10-11', { small: true })!.rounds[0].claim.expiresOn
      && JSON.stringify(employeeRoundClaim({ programId: 'replace_worker', hireDate: '2026-03-02' }, 0, reg.rounds[0])) === JSON.stringify(claimDeadlineOf('replace_worker', '2026-03-02', { index: 0, month: reg.rounds[0].month }))
      && JSON.stringify(employeeRoundClaim(emp, 0, { month: 1, label: '1회차' })) === JSON.stringify(claimDeadlineOf('replace_worker', '2026-03-02', { index: 0, month: 1 })), w0)
  // 알림 — 회차 날짜는 회차에 적힌 날 · 기한이 지나면 '기한 만료' · 육아 아닌 직원은 '복직 예정' 줄 0
  const comps = [{ id: 'c1', name: '대체상사', meta: emptyCompanyMeta() }]
  const rec = { id: 'e9', clientId: 'c1', name: '김대체', hireDate: '2026-03-02', birthDate: '', empType: '정규직', programId: 'replace_worker', stage: 'preparing', rounds: reg.rounds, docs: [], memo: '', leaveEndDate: '2026-10-11' } as never
  const late = ddayAlerts([rec], comps, new Date(2027, 9, 20), 7).filter((t) => t.title === '김대체')
  const soon = ddayAlerts([rec], comps, new Date(2026, 4, 28), 7).filter((t) => t.title === '김대체')
  check("D-1006 알림 — 6/2 회차는 5/28 에 '신청 임박'(입사일 + 개월이 아니라 회차 날) · 2027-10-20 은 휴직 중 몫 셋 '기한 만료' · 인수인계 몫은 아직 · '복직 예정' 줄 0",
    soon.some((t) => t.kind === '신청 임박' && t.dday === 5) && late.filter((t) => t.kind === '기한 만료').length === 3 && late.some((t) => t.sub.includes(HANDOVER_LABEL) && t.kind === '신청 지연')
      && ddayAlerts([rec], comps, new Date(2026, 8, 20), 30).every((t) => !t.id.startsWith('back-')),
    { late: late.map((t) => [t.kind, t.sub]), soon: soon.map((t) => [t.kind, t.dday]) })
}
// D-1006 검토 — 등록 창 칸 읽기(coverFormOf): 규모만 고른 것 · 일찍 그만둠 · 인수인계 달 · 단축 대체 · 적은 임금
{
  const base = { programId: 'replace_worker', replaceStart: '2026-03-02', leaveEnd: '2026-10-11', size: 'small' }
  const sizeOnly = coverFormOf({ programId: 'replace_worker', replaceStart: '2026-03-02', size: 'small' })!
  const wsNone = coverFormOf({ programId: 'work_share', size: 'large' })!
  check('D-1006 규모만 고르고 날짜를 안 넣으면 실제 기간으로 세 달라는 뜻이 아님(예시 회차 · 저장 안 막음) · 업무분담은 시작일 · 끝날 하나만 넣어도 물음',
    !sizeOnly.asked && !wsNone.asked && coverFormOf({ programId: 'work_share', leaveStart: '2026-03-02' })!.asked && coverFormOf(base)!.asked && coverFormOf({ programId: 'youth_jump' }) === null)
  const early = coverFormOf({ ...base, replaceEnd: '2026-08-31', handover: true })!
  const ePlan = coverRegisterRounds('replace_worker', early.start, early.countEnd, { small: early.small, handover: early.handover })!
  const eClaim = employeeRoundClaim({ programId: 'replace_worker', hireDate: '2026-03-02', leaveEndDate: early.leaveEnd }, 0, ePlan.rounds[0])
  check('D-1006 대체인력이 휴직 끝나기 전에 그만둠(8/31) — 회차는 8/31 까지(마지막 회차 9/1) · 인수인계 칸 없음 · 기한은 휴직 끝나는 날(10/11)부터 2027-10-11',
    early.early && early.countEnd === '2026-08-31' && !early.canHand && !early.handover && ePlan.rounds.at(-1)!.date === '2026-09-01' && ePlan.rounds.every((r) => r.label !== HANDOVER_LABEL) && eClaim.expiresOn === '2027-10-11',
    { early, rounds: ePlan.rounds.map((r) => `${r.label}|${r.date}|${r.amount}`), eClaim })
  const same = coverFormOf({ ...base, replaceEnd: '2026-10-11', handover: true })!
  const mid = coverFormOf({ ...base, replaceEnd: '2026-10-25', handover: true })!
  const full = coverFormOf({ ...base, replaceEnd: '2026-11-11', handover: true })!
  check('D-1006 인수인계 달 — 대체 종료일 = 휴직 끝 · 복직 열흘 뒤 퇴사는 칸 없음 · 넣지 않았다고 알림(handGap) / 복직 뒤 1개월 끝(11/11)까지 일했거나 종료일을 모르면 칸 보임',
    !same.canHand && same.handGap && !same.handover && !mid.canHand && mid.handGap && !mid.early && full.canHand && full.handover && !full.handGap && coverFormOf({ ...base, handover: true })!.handover,
    { same, mid, full })
  const backwards = coverFormOf({ ...base, replaceEnd: '2026-02-20' })!
  check('D-1006 대체 종료일이 대체 시작일보다 앞 — 일찍 그만둠으로 읽고 회차 못 만듦(null → 그 칸을 짚는 알림)',
    backwards.early && coverRegisterRounds('replace_worker', backwards.start, backwards.countEnd, { small: true }) === null)
  const short = coverFormOf({ ...base, replaceReason: '육아기 근로시간 단축', handover: true })!
  const mat = coverFormOf({ ...base, replaceReason: '출산전후휴가', handover: true })!
  check('D-1006 근로시간 단축 대체는 세지 않음(shortCut) · 출산전후휴가 대체는 인수인계 칸 없음 · 업무분담은 인수인계 없음',
    short.shortCut && !short.canHand && !mat.shortCut && !mat.canHand && !mat.handover && !coverFormOf({ programId: 'work_share', leaveStart: '2026-03-02', leaveEnd: '2026-10-11', handover: true })!.handover)
  check("D-1006 준 임금 — '250만 · 2,500,000' 은 원으로 · '250' 처럼 만 원 아래는 버리고 월 최대(알림용 tiny) · 빈칸은 모름",
    coverFormOf({ ...base, payText: '250만' })!.pay === 2_500_000 && coverFormOf({ ...base, payText: '2,500,000' })!.pay === 2_500_000
      && coverFormOf({ ...base, payText: '250' })!.pay === null && coverFormOf({ ...base, payText: '250' })!.tinyPay === 250 && coverFormOf({ ...base, payText: '' })!.pay === null && coverFormOf({ ...base, payText: '' })!.tinyPay === null
      && coverPayRead(9_999).pay === null && coverPayRead(10_000).pay === 10_000)
}
// ── D-1091 2027년 고용지원금 독립 검토에서 나온 것(원문: 청년도약 2026년 지침 2026.10 개정 · 고시 제2026-126호 · 제2026-36호 · 시행령 제29조 · 시행규칙 제51조 · 보도참고자료 2026.12.31) ──
{
  const ask = (o: Partial<HiringAnswers>, day: string, list: readonly Program[] = PROGRAM_LIST) => diagnoseHiring({ ...BASE_ANSWERS, ...o }, list, day)
  const y27 = rowOf(ask({ region: '수도권', youthEligible: false }, '2027-01-10'), 'youth_jump')!
  check("D-1091 2027년부터 수도권 · 취업애로 아님 → 막지 않고 '직무역량 프로그램 수료' 를 확인(가능성 높음으로 올리지 않음)", y27.status === 'maybe' && y27.blockers.length === 0 && y27.cautions.some((c) => c.includes('직무역량 프로그램')), y27)
  const gp = rowOf(ask({ region: '수도권', youthRegion: '비수도권', youthEligible: false }, '2026-12-25'), 'youth_jump')!
  check('D-1091 가평 · 연천 · 강화 · 옹진은 청년도약에서 비수도권 — 취업애로요건을 묻지 않는다', gp.status === 'recommend' && gp.blockers.length === 0 && youthRegionOf('경기도 가평군 가평읍') === '비수도권' && youthRegionOf('인천광역시 강화군 강화읍') === '비수도권' && youthRegionOf('경기 연천군 전곡읍') === '비수도권' && youthRegionOf('인천 옹진군 영흥면') === '비수도권')
  check('D-1091 그 밖의 주소 — 서울 · 경기 시 · 인천 구는 수도권 · 부산은 비수도권 · 모르면 모름', youthRegionOf('서울 강남구') === '수도권' && youthRegionOf('경기도 화성시') === '수도권' && youthRegionOf('인천 서구') === '수도권' && youthRegionOf('부산 해운대구') === '비수도권' && youthRegionOf('') === null && youthRegionOf(undefined) === null)
  const pay = (cats: string[], specials: string[], situation: HiringAnswers['situation'], id: string) => rowOf(ask({ situation, cats, specials, aboveFloor: false }, '2027-01-10'), id)!
  check('D-1091 보수 하한 — 계속고용 124만 · 워라밸 4.5 · 업무분담 126만 · 고용유지지원금은 하한 없음',
    pay(['재직'], ['정년도달'], 'retain', 'senior_continue').blockers.join().includes('월보수 124만↑') && pay(['재직'], ['주4.5일제'], 'retain', 'worklife45').blockers.join().includes('월보수 126만↑') &&
      pay(['육아'], ['업무분담'], 'childcare', 'work_share').blockers.join().includes('월보수 126만↑') && !pay(['재직'], [], 'retain', 'emp_retention').blockers.join().includes('월보수'))
  const con = (cats: string[], specials: string[], situation: HiringAnswers['situation'], id: string, list?: readonly Program[]) => rowOf(ask({ situation, cats, specials, empType: '계약직' }, '2027-01-10', list), id)!
  check('D-1091 계약직 — 육아휴직 · 단축 · 업무분담 · 계속고용(재고용)은 정규직만이 아니다', ['parental_leave', 'parental_reduce', 'work_share'].every((id) => !con(['육아'], ['육아휴직', '근로시간단축', '업무분담'], 'childcare', id).blockers.join().includes('채용형태')) && !con(['재직'], ['정년도달'], 'retain', 'senior_continue').blockers.join().includes('채용형태'))
  const promo = con(['취약계층'], ['프로그램이수'], 'new', 'emp_promo')
  check("D-1091 고용촉진 계약직 — 막지 않되 '1년 이상 계약 · 별표 2' 를 확인하고 가능성 높음으로 올리지 않는다", promo.status === 'maybe' && !promo.blockers.length && promo.cautions.some((c) => c.includes('1년 이상 계약') && c.includes('별표 2')), promo)
  const oldTable = PROGRAM_LIST.map((p) => (p.id === 'parental_leave' ? { ...p, match: { ...p.match, empTypes: ['정규직'] as Program['match']['empTypes'] } } : p))
  check('D-1091 저장해 둔 예전 표로 진단해도 대상 조건은 지금 규칙표로(금액은 저장된 그대로) · 직접 만든 지원금은 그 조건 그대로', !con(['육아'], ['육아휴직'], 'childcare', 'parental_leave', oldTable).blockers.join().includes('채용형태') &&
    con(['육아'], ['육아휴직'], 'childcare', 'c1', [{ ...oldTable[0], id: 'c1', isCustom: true, match: { ...oldTable[0].match, empTypes: ['정규직'] } }]).blockers.join().includes('채용형태'))
  const gate = (o: Partial<Parameters<typeof youthGate>[0]>) => youthGate({ birthDate: '1998-03-10', gender: 'female', milMonths: 0, elig: {}, excl: ALL_EXCL_OK, hireDate: '2026-06-01', today: '2026-06-02', ...o })
  check('D-1091 자격요건 화면 — 비수도권 회사는 취업애로 0개여도 대상자 예상 · 수도권은 그대로 확인', gate({ region: '비수도권' }).ok && !gate({ region: '비수도권' }).eligNeeded && !gate({ region: '수도권' }).ok && !gate({}).ok)
  check("D-1091 예전에 체크해 둔 '기타 장관 인정' 은 세지 않음 · 2027년 채용분에만 '직무역량 프로그램 수료' 를 묻는다", !gate({ elig: { e10: true } }).ok && !gate({ elig: { e12: true } }).ok && gate({ elig: { e12: true }, hireDate: '2027-02-01', today: '2027-02-02' }).ok)
  const w = (today: string) => hireWindowOf('youth_jump', '2027-01-10', today)
  check("D-1091 2027년 채용분 참여신청 — 작년 기준의 날까지는 '안에 신청'(★) · 지나면 막지 않고 '새 지침으로 확인'", w('2027-02-01').state === 'open' && w('2027-02-01').deadline === '2027-04-10' && !w('2027-02-01').confirmed && w('2027-02-01').text.includes('새 지침 전') && w('2027-05-01').state === 'unknown' && !hireWindowBlocks(w('2027-05-01')) && w('2027-05-01').text.includes('새 지침으로 확인'), [w('2027-02-01'), w('2027-05-01')])
  check('D-1091 2026년 채용분은 예전 그대로(3개월 지나면 닫힘)', hireWindowOf('youth_jump', '2026-12-31', '2027-03-31').state === 'open' && hireWindowOf('youth_jump', '2026-12-31', '2027-04-01').state === 'closed' && hireWindowOf('youth_jump', '2026-12-31', '2027-03-01').confirmed)
  // 나머지 절반 — 직원이 스스로 그만둔 경우
  check('D-1091 나머지 절반 · 스스로 그만둠 — 이직한 다음 날부터 12개월 · 6개월을 채웠으면 원래 기한 · 끝나기 전에 그만뒀으면 없음', (() => {
    const e = restAfterLeaving('parental_leave', '2026-10-11', '2026-12-31')
    const f = restAfterLeaving('parental_leave', '2026-10-11', '2027-05-20')
    return !!e && e.early && e.from === '2027-01-01' && e.until === '2027-12-31' && !!f && !f.early && f.until === endWindowExpiresOn('parental_leave', '2026-10-11', 'rest') && restAfterLeaving('parental_leave', '2026-10-11', '2026-09-30') === null && restAfterLeaving('replace_worker', '2026-10-11', '2026-12-31') === null
  })(), restAfterLeaving('parental_leave', '2026-10-11', '2026-12-31'))
  const reg = leaveRegisterRounds('parental_leave', '2026-03-02', '2026-10-11')!
  const left = { programId: 'parental_leave', stage: 'resigned', leaveEndDate: '2026-10-11', resignDate: '2026-12-31', rounds: reg.rounds }
  check("D-1091 퇴사로 바꾼 직원 — '스스로 그만뒀으면 나머지 절반도' 한 줄(회사가 내보낸 것은 모르니 단정 0) · 받았거나 기한이 지났거나 재직 중이면 없음",
    (leftRestOf(left, '2027-02-01')?.text ?? '').includes('스스로 그만뒀으면') && leftRestOf(left, '2027-02-01')?.until === '2027-12-31' && leftRestOf(left, '2028-01-01') === null && leftRestOf({ ...left, stage: 'inprogress' }, '2027-02-01') === null &&
      leftRestOf({ ...left, rounds: reg.rounds.map((r) => ({ ...r, isPaid: true })) }, '2027-02-01') === null && leftRestOf({ ...left, leaveHold: true }, '2027-02-01') === null && leftRestOf({ ...left, resignDate: '' }, '2027-02-01') === null)
  const short = coverRoundPlan('replace_worker', '2026-03-02', '2026-03-25', { small: true })!
  check('D-1091 대체인력 30일 미만은 세지 않음(까닭 한 줄) · 30일부터 셈 · 업무분담은 나눠 맡은 기간의 하한이 없음', short.hold === 'short' && short.total === 0 && short.notes[0].includes('30일 이상') && coverRoundPlan('replace_worker', '2026-03-02', '2026-03-31', { small: true })!.hold === '' && coverRoundPlan('work_share', '2026-03-02', '2026-03-25', { small: true })!.hold === '', short)
}
console.log(`\nemployment: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
