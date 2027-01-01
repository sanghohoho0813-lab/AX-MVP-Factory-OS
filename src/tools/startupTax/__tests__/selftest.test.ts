/**
 * 대규모 조합 셀프테스트
 *
 * 수천~수만 개의 입력 조합을 전수 생성해 judge()를 실행하고,
 * 구조적 불변식(structural invariants)과 도메인 규칙(domain rules)을 검증한다.
 *
 * 원본: startup-tax-checker/scripts/selftest.ts — 옮길 때 import 경로와 마지막 요약 줄만 바꿨다.
 * D-136: 판정 규칙을 고치며 불변식·경계 사례를 더했다 (창업 당시 청년 나이 · 과밀+비청년 · 5개 과세연도 ·
 *        머리 판정 ≤ 조특법 · 지역↔과밀 · 업종 목록 · 동종 재개업 · 예시 날짜 · 예비창업 · 2026 창업 · 시간대).
 *        TZ=UTC 와 TZ=Asia/Seoul 둘 다에서 돌아야 한다 — 기준일은 로컬 달력 날짜로 만든다.
 * 실행: npm run test:startup-tax
 */
import type { AdvancedInput, FormData, JudgementResult, Verdict } from '../types'
import {
  judge,
  NOTICE_DATE_ORDER,
  NOTICE_MISSING_DATES,
  NOTICE_PRE_STARTUP,
  VERDICT_LABEL,
  VERDICT_ONELINE,
} from '../lib/judgement'
import { buildSummaryText } from '../lib/summary'
import { calcAge, formatDate, parseLocalDate } from '../lib/date'
import { calendarYearsBetween, formatAge, formatTaxRemaining } from '../lib/lineage'
import { EMPTY_FORM, PLACEHOLDER_BIRTH, PLACEHOLDER_STARTUP, openSavedForm, withoutPlaceholders } from '../lib/formDefaults'
import { REVISED_RULE_ALERT } from '../lib/rules'
import { INDUSTRIES, industryClassOf, startupIndustryOf } from '../lib/industries'
import { ZONE27_ALERT, zone27Listed, zone27Of } from '../lib/zones'
import {
  BUSINESS_TYPES,
  OVERCONCENTRATIONS,
  REGIONS,
  STARTUP_FORMS,
} from '../lib/options'

// 로컬 달력 날짜 (new Date('YYYY-MM-DD') 는 UTC 라 시간대마다 날짜가 달라진다)
const BASE = new Date(2026, 5, 24) // 2026-06-24
const BASE27 = new Date(2027, 5, 24)
const BASE_YEAR = BASE.getFullYear()

const EMPTY_ADV: AdvancedInput = {
  originalStartDate: '',
  hasExistingSole: '',
  hasExistingCorp: '',
  isExistingExec: '',
  newOwnerShare: '',
  familyShare: '',
  existingCorpExecShare: '',
  isOligopoly: '',
  prevIndustryRelation: '',
  assetTakeoverRatio: '',
  employeeMoved: '',
  reuseIdentity: '',
  sameAddress: '',
}

const NO_CHECK = {
  incomeTax: false,
  acquisitionTax: false,
  propertyTax: false,
  registrationTax: false,
}

function mkForm(p: Partial<FormData> = {}, adv: Partial<AdvancedInput> = {}): FormData {
  return {
    businessType: 'corporation',
    birthDate: '1990-01-01',
    startupDate: '2024-01-01',
    region: 'other_local',
    overconcentration: 'no',
    industry: 'manufacturing',
    startupForm: 'brand_new',
    checkItems: { ...NO_CHECK },
    ...p,
    advanced: { ...EMPTY_ADV, ...adv },
  } as FormData
}

// ---------------------------------------------------------------------------
// 검증 결과 수집
// ---------------------------------------------------------------------------
interface Failure {
  rule: string
  detail: string
  form: string
}
const failures: Failure[] = []
let checks = 0

function describe(f: FormData): string {
  const a = f.advanced
  const adv = Object.entries(a)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}=${v}`)
    .join(',')
  return `${f.businessType}/${f.industry}/${f.startupForm}/과밀=${f.overconcentration}/${f.region}/생년=${f.birthDate}/창업=${f.startupDate}${adv ? ' {' + adv + '}' : ''}`
}

function check(cond: boolean, rule: string, detail: string, f: FormData) {
  checks++
  if (!cond) failures.push({ rule, detail, form: describe(f) })
}

const VERDICTS: Verdict[] = ['good', 'caution', 'conditional', 'bad']
const RANK: Record<Verdict, number> = { bad: 0, conditional: 1, caution: 2, good: 3 }

// 문자열에 undefined/NaN 등 오염이 없는지
function clean(s: string): boolean {
  return (
    typeof s === 'string' &&
    s.length > 0 &&
    !s.includes('undefined') &&
    !s.includes('NaN') &&
    !s.includes('[object') &&
    !s.includes('null')
  )
}

// 시험이 따로 세는 만 나이 (글자로만 계산 — 판정기 코드와 독립, 시간대 무관)
function ageAt(birth: string, on: string): number {
  const [by, bm, bd] = birth.split('-').map(Number)
  const [y, m, d] = on.split('-').map(Number)
  let a = y - by
  if (m < bm || (m === bm && d < bd)) a--
  return a
}
const INHERITED = ['conversion', 'acquisition', 'succession']
/** D-1100 조특법 §6③ 에 그대로 적힌 업종 — 화면 표와 따로 적어 둔다(표가 바뀌면 여기서 걸린다) */
const ELIGIBLE_INDUSTRIES = ['mining', 'manufacturing', 'waste', 'construction', 'online_sales', 'logistics', 'restaurant', 'ict', 'consulting', 'facility', 'welfare', 'sports_arts', 'repair', 'beauty']
function validDate(s: string): boolean {
  return parseLocalDate(s) !== null
}
// 청년 판단에 쓰는 창업일 (승계형 + 기존 개시일 있으면 그 날짜)
function youthStartOf(f: FormData): string {
  return INHERITED.includes(f.startupForm) && validDate(f.advanced.originalStartDate)
    ? f.advanced.originalStartDate
    : f.startupDate
}
function effectiveOver(f: FormData): boolean {
  return f.region === 'seoul' || f.overconcentration === 'yes'
}

// ---------------------------------------------------------------------------
// 1) 구조적 불변식 — 모든 조합에 적용
// ---------------------------------------------------------------------------
/** D-1100 남이 하던 사업을 통째로 이어받음 — 창업이 아닌 것이 원칙(인수 자산 30% 이하라고 적은 양수만 단정하지 않음) */
const inheritedWhole = (f: FormData): boolean => f.startupForm === 'succession' || (f.startupForm === 'acquisition' && !(f.advanced.assetTakeoverRatio !== '' && Number(f.advanced.assetTakeoverRatio) <= 30))

function checkStructure(f: FormData, r: JudgementResult, base: Date = BASE) {
  const baseYear = base.getFullYear()
  check(VERDICTS.includes(r.overall), 'overall 유효값', `overall=${r.overall}`, f)
  check(
    r.oneLineConclusion === (r.notice ?? VERDICT_ONELINE[r.overall]),
    '한줄결론 일치',
    `conclusion="${r.oneLineConclusion}"`,
    f,
  )
  check(clean(r.oneLineConclusion), '한줄결론 오염없음', r.oneLineConclusion, f)
  for (const a of r.alerts) check(clean(a), '★확인 오염없음', a, f)
  check(new Set(r.alerts).size === r.alerts.length, '★확인 중복없음', r.alerts.join('|'), f)

  // 법 기준 3개
  check(r.frameworks.length === 3, '프레임워크 3개', `len=${r.frameworks.length}`, f)
  const keys = r.frameworks.map((x) => x.key).join(',')
  check(keys === 'taxLaw,startupLaw,localTax', '프레임워크 순서/키', keys, f)
  for (const fw of r.frameworks) {
    check(VERDICTS.includes(fw.verdict), `${fw.key} verdict 유효`, `${fw.verdict}`, f)
    check(clean(fw.conclusion), `${fw.key} conclusion 오염없음`, fw.conclusion, f)
    check(clean(fw.note), `${fw.key} note 오염없음`, fw.note, f)
    check(fw.points.length > 0, `${fw.key} points 존재`, `len=${fw.points.length}`, f)
    for (const p of fw.points) check(clean(p.text), `${fw.key} point 오염없음`, p.text, f)
    for (const rk of fw.risks) {
      check(clean(rk), `${fw.key} risk 오염없음`, rk, f)
      check(!rk.includes('약 0년'), `${fw.key} risk '약 0년' 없음 (D-136)`, rk, f)
    }
    for (const cp of fw.checkPoints) check(clean(cp), `${fw.key} checkPoint 오염없음`, cp, f)
  }

  // 핵심 이유 / 확인사항
  check(r.keyReasons.length <= 3, '핵심이유 3개 이하', `len=${r.keyReasons.length}`, f)
  for (const k of r.keyReasons) check(clean(k), '핵심이유 오염없음', k, f)
  for (const k of r.keyChecks) check(clean(k), '확인사항 오염없음', k, f)
  for (const k of r.reasons) check(clean(k), '판정사유 오염없음', k, f)

  // 상담 질문 — 중복 없음, 상한
  check(r.consultQuestions.length <= 8, '상담질문 8개 이하', `len=${r.consultQuestions.length}`, f)
  check(
    new Set(r.consultQuestions).size === r.consultQuestions.length,
    '상담질문 중복없음',
    r.consultQuestions.join('|'),
    f,
  )
  check(r.consultChecklist.length === 5, '체크리스트 5개', `len=${r.consultChecklist.length}`, f)

  // 등급
  check(['A', 'B', 'C', 'D'].includes(r.expertReview.grade), '추천도 등급 유효', r.expertReview.grade, f)
  check(['A', 'B', 'C', 'D'].includes(r.savingsLevel.level), '절세규모 등급 유효', r.savingsLevel.level, f)
  check(clean(r.savingsLevel.label), '절세규모 라벨 오염없음', r.savingsLevel.label, f)
  // D-136: '수천만 원 이상'(A)은 종합이 '가능성 높음' 일 때만
  if (r.savingsLevel.level === 'A') {
    check(r.overall === 'good', '절세 A 는 종합 good 일 때만', `overall=${r.overall}`, f)
  }

  // 등록면허세는 추천도 산정 요소에서 제외되어야 함
  check(
    !r.expertReview.factors.some((x) => x.includes('등록면허세')),
    '추천도에 등록면허세 미포함',
    r.expertReview.factors.join(','),
    f,
  )

  // 종합판정 = min(핵심 항목, 조특법 기준) — D-136: 조특법 블록보다 좋게 나오지 않는다
  const taxLaw = r.frameworks[0]
  // D-1100 소득세 · 법인세 감면이 들어 있으면 그것을 따른다(취득세 · 재산세는 부동산을 살 때만) · 부동산 쪽만 골랐으면 그 가운데 낮은 것 · 감면율이 0% 로 정해졌으면 불가
  const inc = r.coreItems.find((i) => i.key === 'incomeTax')
  const coreMin = inc ? RANK[inc.verdict] : r.coreItems.length > 0 ? Math.min(...r.coreItems.map((i) => RANK[i.verdict])) : RANK.conditional
  check(
    RANK[r.overall] === (r.taxRate.applied === 0 || inheritedWhole(f) ? RANK.bad : Math.min(coreMin, RANK[taxLaw.verdict])),
    '종합=min(소득세 감면, 조특법)',
    `overall=${r.overall} coreMin=${coreMin} tax=${taxLaw.verdict}`,
    f,
  )
  check(RANK[r.overall] <= RANK[taxLaw.verdict], '종합 ≤ 조특법', `overall=${r.overall} tax=${taxLaw.verdict}`, f)

  // 카톡 요약
  const sum = buildSummaryText(r)
  check(clean(sum), '요약문 오염없음', sum.slice(0, 40), f)
  check(sum.includes(VERDICT_LABEL[r.overall]), '요약문에 판정 포함', VERDICT_LABEL[r.overall], f)
  check(sum.split('\n').length <= 18, '요약문 길이 제한', `lines=${sum.split('\n').length}`, f)
  if (r.notice) check(sum.includes(r.notice), '요약문에 안내 포함', r.notice, f)

  // 승계 분석 일관성
  const L = r.lineage
  check(
    L.inherited === INHERITED.includes(f.startupForm as string),
    '승계형 판별 일치',
    `inherited=${L.inherited} form=${f.startupForm}`,
    f,
  )
  if (L.businessAgeYears !== null) {
    check(L.businessAgeYears >= 0, '업력 음수 아님', `${L.businessAgeYears}`, f)
    check(
      L.within7Years === L.businessAgeYears <= 7,
      '7년 판정 일치',
      `age=${L.businessAgeYears} within=${L.within7Years}`,
      f,
    )
  }
  // D-136: 감면 잔여는 과세연도 정수 — 남았다고 하면 1 이상
  if (L.taxRemainingYears !== null) {
    check(Number.isInteger(L.taxRemainingYears), '감면 잔여 정수', `${L.taxRemainingYears}`, f)
    check(L.hasTaxRemaining === L.taxRemainingYears >= 1, '감면 잔여 표시 일치', `${L.taxRemainingYears}/${L.hasTaxRemaining}`, f)
    check(L.taxLastYear !== null && L.taxRemainingYears === Math.max(0, L.taxLastYear - baseYear + 1), '감면 잔여 = 마지막해-올해+1', `${L.taxLastYear}`, f)
  }
}

// ---------------------------------------------------------------------------
// 2) 도메인 규칙
// ---------------------------------------------------------------------------
function checkDomain(f: FormData, r: JudgementResult, base: Date = BASE) {
  const tax = r.frameworks[0]
  const startup = r.frameworks[1]
  const income = r.coreItems.find((i) => i.key === 'incomeTax')

  // 부동산업 → 조특법 감면 불가
  if (f.industry === 'real_estate') {
    check(tax.verdict === 'bad', '부동산업 조특법 불가', tax.verdict, f)
  }
  // 금융보험업 → 조특법 good 아님
  if (f.industry === 'finance_insurance') {
    check(tax.verdict !== 'good', '금융보험 조특법 good아님', tax.verdict, f)
  }
  // D-136 · D-1100: 대상 업종 목록 밖이면 조특법·종합 good 금지
  if (!ELIGIBLE_INDUSTRIES.includes(f.industry)) {
    check(tax.verdict !== 'good', '목록 밖 업종 조특법 good아님', tax.verdict, f)
    check(r.overall !== 'good', '목록 밖 업종 종합 good아님', r.overall, f)
  }
  // 특수관계인 승계 → 종합 good 아님
  if (f.startupForm === 'succession') {
    check(r.overall !== 'good', '승계는 종합 good아님', r.overall, f)
  }
  // D-136: 폐업 후 동종 재개업 → 조특법 불가 (§6⑩)
  if (f.startupForm === 'reopen_same') {
    check(tax.verdict === 'bad', '동종 재개업 조특법 불가', tax.verdict, f)
    if (income) check(income.verdict === 'bad', '동종 재개업 법인세 항목 불가', income.verdict, f)
  }
  // 업력 7년 초과 → 창업지원법 불가
  if (r.lineage.within7Years === false) {
    check(startup.verdict === 'bad', '업력7년초과 창업기업 불가', startup.verdict, f)
  }
  // 승계형 + 개시일 미입력 → 판단 보류(good 금지)
  if (r.lineage.needsOriginalDate) {
    check(startup.verdict !== 'good', '개시일미입력 창업기업 good아님', startup.verdict, f)
    check(tax.verdict !== 'good', '개시일미입력 조특법 good아님', tax.verdict, f)
  }
  // D-136: 감면 5개 과세연도 (보수적: 창업한 해 + 4) — 신규 창업도
  const taxStart = r.lineage.inherited && !r.lineage.needsOriginalDate ? f.advanced.originalStartDate : f.startupDate
  if (!r.lineage.needsOriginalDate && validDate(taxStart) && !r.notice) {
    const last = Number(taxStart.slice(0, 4)) + 4
    if (BASE_YEAR > last) check(tax.verdict === 'bad', '감면 5개 과세연도 지나면 조특법 불가', `${taxStart} ${tax.verdict}`, f)
    else if (BASE_YEAR === last) check(tax.verdict !== 'good', '마지막 과세연도 조특법 good아님', `${taxStart} ${tax.verdict}`, f)
  }
  // 법인전환 + 업력 7년 이내 + 별도 결격사유 없음 → 창업기업 불가로 단정 금지
  // (친족 50%초과·과점주주 등 실제 제외사유가 있으면 bad는 정상)
  const a = f.advanced
  const hasDisqualifier =
    Number(a.familyShare || 0) > 50 ||
    Number(a.existingCorpExecShare || 0) > 50 ||
    a.isOligopoly === 'yes'
  if (f.startupForm === 'conversion' && r.lineage.within7Years === true && !hasDisqualifier) {
    check(startup.verdict !== 'bad', '법인전환 7년내 창업기업 단정불가 금지', startup.verdict, f)
  }

  // 청년 기준 정확성 — D-136: 조특법 청년은 "창업 당시" 나이
  const ys = youthStartOf(f)
  if (validDate(f.birthDate) && validDate(ys) && ageAt(f.birthDate, ys) >= 0) {
    const age = ageAt(f.birthDate, ys)
    check(r.youth.age === age, '청년 나이 = 창업 당시 나이', `${r.youth.age} vs ${age}`, f)
    if (age >= 15 && age <= 34) check(r.youth.taxLaw === true, '조특법청년 창업당시 15~34', `${age}`, f)
    else if (age >= 35 && age <= 40) check(r.youth.taxLaw === null, '조특법청년 경계 35~40(병역 확인)', `${age}`, f)
    else check(r.youth.taxLaw === false, '조특법청년 그외 false', `${age}`, f)
    check(r.isYouth === r.youth.taxLaw, '청년 카드 = 판정 청년값', `${r.isYouth}/${r.youth.taxLaw}`, f)
    if (r.youth.taxLaw === null) {
      check(!r.reasons.includes('청년 요건 미해당'), '35~40 은 미해당이라 쓰지 않음', r.reasons.join('|'), f)
    }
  }
  if (validDate(f.birthDate)) {
    const now = ageAt(f.birthDate, formatDate(base))
    check(r.youth.startupLaw === now <= 39, '창업지원법청년 39이하(오늘 나이)', `${now}`, f)
  }

  // D-136: 과밀(서울 포함) + 청년 아님(또는 병역 확인 전) → 조특법·종합 good 금지 (원칙 0%)
  if (effectiveOver(f)) {
    check(tax.verdict !== 'good', '과밀 조특법 good아님', tax.verdict, f)
    check(r.overall !== 'good', '과밀 종합 good아님', r.overall, f)
    // 지특법 §58의3 — 과밀이면 취득세·재산세 good 금지
    for (const it of r.coreItems) {
      if (it.key !== 'incomeTax') check(it.verdict !== 'good', '과밀 지방세 good아님', `${it.key}=${it.verdict}`, f)
    }
  }
  if (f.region === 'seoul' && f.overconcentration !== 'yes') {
    check(r.alerts.some((x) => x.includes('서울은 전 지역')), '서울 과밀 안내', r.alerts.join('|'), f)
  }
  // 지방 + 과밀 '예' → 두 답 불일치 → 종합 good 금지 · 안내
  if ((f.region === 'metro_city' || f.region === 'other_local') && f.overconcentration === 'yes') {
    check(r.overall !== 'good', '지방+과밀예 종합 good아님', r.overall, f)
    check(r.alerts.some((x) => x.includes('맞지 않습니다')), '지방+과밀예 안내', r.alerts.join('|'), f)
  }
  if (f.region === 'gyeonggi_incheon') {
    check(r.alerts.some((x) => x.includes('경기·인천')), '경기·인천 주소 확인 안내', r.alerts.join('|'), f)
  }

  // D-318: 2026 이후 창업은 개정 감면율표 — 경기 · 인천 과밀억제권역 밖인데 인구감소지역인지 모르면 good 금지 · 주소 안내
  if (f.startupDate >= '2026-01-01' && f.startupDate < '2027-01-01' && f.region === 'gyeonggi_incheon' && f.overconcentration === 'no' && !(f.popDecline === 'yes' || f.popDecline === 'no')) {
    check(r.overall !== 'good', '2026 경기·인천 인구감소지역 모름 종합 good아님', r.overall, f)
    check(r.alerts.includes(REVISED_RULE_ALERT), '2026 경기·인천 인구감소지역 안내', r.alerts.join('|'), f)
  }
  // D-318: 감면율은 표 안의 값만 — 청년 100 · 75 · 50 / 일반 50 · 25 · 0
  // D-1077: 2027년부터 창업은 네 권역 — 일반 60 · 70 은 그때만 · 권역을 모르면 good 금지가 아니라 폭으로(일반은 null) · 고시 기준이라는 안내
  if (f.startupDate >= '2027-01-01' && f.overconcentration !== 'yes' && f.region !== 'seoul' && f.region !== '') check(r.alerts.includes(ZONE27_ALERT), '2027 권역 시행령 전 안내', r.alerts.join('|'), f)
  if (f.startupDate >= '2027-01-01' && f.region === 'gyeonggi_incheon' && f.popDecline !== 'yes') {
    for (const it of r.coreItems) if (it.key !== 'incomeTax') check(it.verdict !== 'good', '2027 수도권 지방세 good아님(과밀 밖이어도)', `${it.key}=${it.verdict}`, f)
  }
  if (f.startupDate < '2027-01-01') check([50, 25, 0, null].includes(r.taxRate.general), '2026년까지 창업은 60 · 70 구간 없음', JSON.stringify(r.taxRate), f)
  check([100, 75, 50, null].includes(r.taxRate.youth) && [70, 60, 50, 25, 0, null].includes(r.taxRate.general), '감면율 표 안의 값', JSON.stringify(r.taxRate), f)
  if (f.startupDate < '2026-01-01') check(r.taxRate.youth !== 75 && r.taxRate.general !== 25, '2025년까지 창업은 75 · 25 구간 없음', JSON.stringify(r.taxRate), f)
  // D-136: 예비창업(창업일이 아직 안 옴) → 안내 · good 금지
  if (validDate(f.startupDate) && f.startupDate > formatDate(base) && validDate(f.birthDate)) {
    check(r.notice === NOTICE_PRE_STARTUP, '예비창업 안내', `${r.notice}`, f)
    check(r.overall !== 'good', '예비창업 종합 good아님', r.overall, f)
  }
  // 법인 + 청년(또는 확인 필요) → 최대주주 안내
  if (f.businessType === 'corporation' && r.youth.taxLaw === true) {
    check(r.alerts.some((x) => x.includes('최대주주')), '법인 청년 최대주주 안내', r.alerts.join('|'), f)
  }
}

// ---------------------------------------------------------------------------
// 3) 전수 조합 실행
// ---------------------------------------------------------------------------
const AGES = ['1995-06-01', '1988-06-01', '1986-06-01', '1971-06-01']
// 업력 2년 / 10년 / 마지막 과세연도(2022+4=2026) / 2026 창업(개정) / 예비창업(아직 안 옴)
const STARTUP_DATES = ['2024-01-01', '2016-01-01', '2022-03-01', '2026-02-01', '2026-12-01', '2027-02-01']
const ADV_VARIANTS: { name: string; adv: Partial<AdvancedInput> }[] = [
  { name: 'none', adv: {} },
  { name: 'orig2024', adv: { originalStartDate: '2024-03-01', prevIndustryRelation: 'same' } },
  { name: 'orig2015', adv: { originalStartDate: '2015-01-01', prevIndustryRelation: 'same' } },
  { name: 'heavy', adv: { familyShare: '70', isOligopoly: 'yes', assetTakeoverRatio: '60', sameAddress: 'yes', reuseIdentity: 'yes' } },
]

let total = 0
for (const bt of BUSINESS_TYPES) {
  for (const ind of INDUSTRIES) {
    for (const sf of STARTUP_FORMS) {
      for (const oc of OVERCONCENTRATIONS) {
        for (const birth of AGES) {
          for (const sd of STARTUP_DATES) {
            for (const av of ADV_VARIANTS) {
              const f = mkForm(
                {
                  businessType: bt.value,
                  industry: ind.value,
                  startupForm: sf.value,
                  overconcentration: oc.value,
                  birthDate: birth,
                  startupDate: sd,
                  region: REGIONS[total % REGIONS.length].value,
                  ...(sd >= '2027-01-01' ? { zone27: (['', '1', '2', '3', '4', 'unknown'] as const)[total % 6], popDecline: (['', 'yes', 'no'] as const)[total % 3] } : {}),
                },
                av.adv,
              )
              let r: JudgementResult
              try {
                r = judge(f, sd >= '2027-01-01' ? BASE27 : BASE)
              } catch (e) {
                failures.push({ rule: '예외 발생', detail: String(e), form: describe(f) })
                total++
                continue
              }
              checkStructure(f, r, sd >= '2027-01-01' ? BASE27 : BASE)
              checkDomain(f, r, sd >= '2027-01-01' ? BASE27 : BASE)
              total++
            }
          }
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 4) 속성(차등) 테스트
// ---------------------------------------------------------------------------
// (A) 창업기업 확인은 나이와 무관해야 한다 — 생년월일만 바꿔도 startupLaw 판정 동일
let ageIndepChecked = 0
for (const sf of STARTUP_FORMS) {
  for (const ind of INDUSTRIES) {
    const verdicts = AGES.map((b) => {
      const f = mkForm({ startupForm: sf.value, industry: ind.value, birthDate: b })
      return judge(f, BASE).frameworks[1].verdict
    })
    const same = verdicts.every((v) => v === verdicts[0])
    checks++
    ageIndepChecked++
    if (!same) {
      failures.push({
        rule: '창업기업확인 나이 무관',
        detail: `verdicts=${verdicts.join(',')}`,
        form: `${sf.value}/${ind.value}`,
      })
    }
  }
}

// (B) 단조성 — 리스크를 추가하면 판정이 좋아지면 안 된다
let monoChecked = 0
for (const sf of STARTUP_FORMS) {
  for (const ind of INDUSTRIES) {
    const baseF = mkForm({ startupForm: sf.value, industry: ind.value })
    const worseF = mkForm(
      { startupForm: sf.value, industry: ind.value },
      { familyShare: '80', isOligopoly: 'yes', assetTakeoverRatio: '70', sameAddress: 'yes', reuseIdentity: 'yes', employeeMoved: 'yes' },
    )
    const b = judge(baseF, BASE)
    const w = judge(worseF, BASE)
    for (let i = 0; i < 3; i++) {
      checks++
      monoChecked++
      if (RANK[w.frameworks[i].verdict] > RANK[b.frameworks[i].verdict]) {
        failures.push({
          rule: '단조성(리스크 추가 시 개선 금지)',
          detail: `${b.frameworks[i].key}: ${b.frameworks[i].verdict} → ${w.frameworks[i].verdict}`,
          form: `${sf.value}/${ind.value}`,
        })
      }
    }
  }
}

// (C) D-136 청년 단조성 — 같은 입력에서 청년이 청년 아님(또는 병역 확인 전)보다 나쁘면 안 된다
let youthMonoChecked = 0
for (const bt of BUSINESS_TYPES) {
  for (const ind of INDUSTRIES) {
    for (const sf of STARTUP_FORMS) {
      for (const oc of OVERCONCENTRATIONS) {
        for (const rg of REGIONS) {
          for (const sd of ['2024-01-01', '2022-03-01', '2026-02-01']) {
            const y = Number(sd.slice(0, 4))
            // 창업 당시 30세(청년) / 37세(병역 확인) / 50세(청년 아님)
            const births = [`${y - 30}-01-01`, `${y - 37}-01-01`, `${y - 50}-01-01`]
            const rs = births.map((b) =>
              judge(mkForm({ businessType: bt.value, industry: ind.value, startupForm: sf.value, overconcentration: oc.value, region: rg.value, startupDate: sd, birthDate: b }), BASE),
            )
            const tags = ['청년', '병역확인', '비청년']
            for (let i = 1; i < 3; i++) {
              for (const pick of [(r: JudgementResult) => r.overall, (r: JudgementResult) => r.frameworks[0].verdict]) {
                checks++
                youthMonoChecked++
                if (RANK[pick(rs[0])] < RANK[pick(rs[i])]) {
                  failures.push({
                    rule: '청년 단조성(청년이 더 나쁘면 안 됨)',
                    detail: `${tags[0]}=${pick(rs[0])} < ${tags[i]}=${pick(rs[i])}`,
                    form: `${bt.value}/${ind.value}/${sf.value}/${oc.value}/${rg.value}/${sd}`,
                  })
                }
              }
            }
          }
        }
      }
    }
  }
}

// (D) D-136 업종 — 모든 업종 값(모르는 값 포함)에서 목록 밖이면 good 이 나오지 않는다
let industryChecked = 0
for (const ind of [...INDUSTRIES.map((i) => i.value as string), '', '건설업', 'unknown', '도소매']) {
  const f = mkForm({ industry: ind as FormData['industry'], birthDate: '1995-06-01' })
  const r = judge(f, BASE)
  industryChecked++
  if (ELIGIBLE_INDUSTRIES.includes(ind)) {
    check(r.overall === 'good', '대상 업종(§6③) 깨끗한 입력 → good', r.overall, f)
  } else {
    check(r.overall !== 'good' && r.frameworks[0].verdict !== 'good', '목록 밖·모르는 업종 good 금지', `${r.overall}/${r.frameworks[0].verdict}`, f)
  }
}

// (D2) D-1100 사업자등록증의 업태 · 종목 글 → 대상 여부 — 글로 읽는 표(고치면 여기에 그 줄을 먼저 적는다)
//   Y 대상 · P 더 확인 · N 아님 · ? 섞였거나 모름(사람이 고른다)
const CARD_TEXTS: [string, string, 'Y' | 'P' | 'N' | '?'][] = [
  ['제조업', '자동차부품', 'Y'], ['제조업, 도매 및 소매업', '커피원두 로스팅, 원두 판매', 'Y'], ['제조업', '게임기', 'Y'], ['제조업', '태양광 구조물', 'Y'],
  ['건설업', '실내건축공사업', 'Y'], ['전문건설업', '철근콘크리트', 'Y'], ['건설업', '태양광발전 설비공사', 'Y'],
  ['도매 및 소매업', '철물', 'P'], ['소매업', '해외직구 구매대행', 'Y'], ['도소매', '전자상거래업', 'Y'], ['도매업', '소프트웨어', 'P'],
  ['운수업', '개별화물', 'Y'], ['운수업', '국제물류주선업', 'Y'], ['운수업', '전세버스', 'P'],
  ['음식점업', '한식', 'Y'], ['숙박 및 음식점업', '커피전문점', 'N'], ['음식업', '일반음식점(호프)', 'N'], ['숙박및음식점업', '제과점업', 'Y'], ['음식숙박업', '펜션', 'N'], ['숙박업', '관광호텔', 'P'],
  ['정보통신업', '응용소프트웨어 개발 및 공급업', 'Y'], ['서비스업', '유튜브 크리에이터', 'Y'], ['정보통신업', '블록체인 기반 암호화자산 매매 및 중개업', 'N'],
  ['전문, 과학 및 기술서비스업', '경영컨설팅업', 'Y'], ['전문, 과학 및 기술서비스업', '건축설계 및 관련 서비스업', 'N'], ['전문, 과학 및 기술서비스업', '세무사업', 'N'], ['서비스업', '온라인 광고 대행', 'Y'],
  ['사업시설 관리, 사업 지원 및 임대 서비스업', '건축물 일반 청소업', 'Y'], ['서비스업', '인력공급업', 'Y'], ['서비스업', '정수기 렌탈', 'N'],
  ['보건업 및 사회복지 서비스업', '방문요양서비스', 'Y'], ['보건업', '한의원', 'N'], ['사회복지서비스업', '가정어린이집', 'Y'],
  ['교육 서비스업', '입시학원', 'N'], ['교육서비스업', '코딩학원', 'P'],
  ['예술, 스포츠 및 여가관련 서비스업', '공연기획', 'Y'], ['서비스업', 'PC방', 'N'], ['서비스업', '키즈카페', '?'],
  ['서비스업', '피부미용업', 'Y'], ['협회 및 단체, 수리 및 기타 개인 서비스업', '셀프세탁소', 'N'], ['수리 및 기타 개인서비스업', '자동차 종합 수리업', 'Y'], ['협회및단체,수리및기타개인서비스업', '컴퓨터 수리', 'Y'],
  ['부동산업', '공인중개사', 'N'], ['금융업', '대부업', 'N'], ['농업, 임업 및 어업', '스마트팜 토마토 재배', 'N'], ['전기, 가스, 증기 및 공기 조절 공급업', '태양력 발전업', 'N'], ['광업', '석회석 채굴', 'Y'],
  // 공식 분류표(11차)와 조문을 맞춰 본 것 — 2027-01-01
  ['서비스업', '당구장', 'Y'], ['서비스업', '볼링장', 'Y'], ['서비스업', '골프연습장', 'Y'], ['서비스업', '독서실', 'Y'], ['서비스업', '자동차정비', 'Y'], ['서비스', '카센터', 'Y'],
  ['서비스업', '태권도장', 'N'], ['예술, 스포츠 및 여가관련 서비스업', '태권도 체육관', 'N'], ['서비스업', '필라테스', '?'], ['서비스업', '요가', '?'], ['서비스업', '스터디카페', '?'],
  ['서비스업', '애견미용', '?'], ['서비스업', '애견호텔', 'N'], ['도소매업', '애견용품', 'P'], ['음식점업', '치킨, 호프', '?'], ['음식점업', '커피, 제과점', '?'], ['음식점업', '커피', 'N'], ['휴게음식점', '커피, 음료', 'N'], ['음식점업', '분식', 'Y'],
  ['운수업', '택배', 'Y'], ['서비스업', '퀵서비스', 'Y'], ['서비스업', '배달대행', 'Y'], ['서비스업', '창고임대', 'Y'], ['부동산업', '창고임대', 'N'],
  ['서비스업', '국내외여행업, 여행사', 'Y'], ['서비스업', '경비용역', 'Y'], ['서비스업', '콜센터', 'Y'], ['건설업', '주택신축판매', '?'], ['', '주택신축판매', '?'], ['서비스업', '산업용 기계 수리', 'Y'],
  // 낱말 일부만 맞아도 업종으로 읽던 것 · 물건 이름 · 고객 업종 이름 · 끝 낱말(독립 검토에서 나온 글)
  ['서비스업', '소프트웨어업', 'Y'], ['정보통신업', '소프트웨어업', 'Y'], ['서비스업', '헤어업', 'Y'], ['서비스업', '홈케어업', '?'], ['서비스업', '관광업', '?'], ['관광업', '국내외여행업', 'Y'],
  ['도매 및 소매업', '음식료품 도매업', 'P'], ['도매 및 소매업', '예술품 및 골동품 소매업', 'P'], ['도소매, 서비스', '복지용구', 'P'], ['도소매, 서비스', '골프용품', 'P'], ['도소매', '음식재료', 'P'], ['도·소매', '의류', 'P'],
  ['건설업, 부동산업', '종합건설, 주택신축판매', '?'], ['건설업, 부동산업', '주택신축판매, 부동산매매', '?'], ['건설업', '종합건설, 주택신축판매', 'Y'], ['건설업', '건축공사, 분양', 'Y'],
  ['사업시설 관리, 사업 지원 및 임대 서비스업', '렌터카', 'N'], ['운수업', '자동차대여사업', 'N'], ['서비스업', '방송장비 임대', 'N'], ['서비스업', '스포츠 및 레크리에이션 용품 임대업', 'N'],
  ['서비스업', '교육용 소프트웨어 개발', 'Y'], ['서비스업', '병원경영컨설팅', 'Y'], ['서비스업', '학원 마케팅 대행', 'Y'], ['서비스업', '금융솔루션 개발', 'Y'], ['서비스업', '보험 마케팅', 'Y'], ['서비스업', '부동산 컨설팅', 'N'], ['서비스업', '병원 청소', 'Y'],
  ['음식점업', '김밥, 커피', '?'], ['음식점업', '횟집, 주점', '?'], ['음식점업', '일반음식점, 커피', '?'], ['숙박업, 음식점업', '펜션, 한식', '?'], ['음식점업', '마라탕', 'Y'],
  ['제조업', '농업기계', 'Y'], ['제조업', '폐기물처리기계', 'Y'], ['건설업', '지하수개발', 'Y'], ['보건업 및 사회복지 서비스업', '의원', 'N'], ['운수 및 창고업', '전세버스 운송업', 'P'],
  ['서비스업', '옥외광고물 제작', 'Y'], ['서비스업', '자동차 판금 도장', 'Y'], ['서비스업', '치과기공소', '?'], ['제조(금속가공)', '', 'Y'], ['서비스(광고대행)', '', 'Y'], ['교육, 컨설팅', '', '?'],
  // 한 조각에 두 가지 일 · 가운뎃점 여러 꼴 · 낱말 속 낱말(이동통신판매 · 스마트 · 중고물품) · 업태 안에서도 갈리는 종목 · 처음 보는 글
  ['서비스업', '실내건축', 'Y'], ['운수업', '학원버스', 'P'], ['음식점', '술집', 'N'], ['음식점업', '라운지바', 'N'], ['음식점업', '막걸리', 'N'], ['음식점업', '룸살롱', 'N'], ['음식', '밥집, 술', '?'], ['숙박 및 음식점업', '야영장업', '?'],
  ['서비스업', 'SW개발', 'Y'], ['서비스업', 'S/W 개발 및 공급', 'Y'], ['정보통신업', '만화카페', '?'], ['보건업 및 사회복지 서비스업', '주간보호센터', 'Y'], ['보건업', '치과기공소', '?'], ['교육 서비스업', '운전학원', 'P'],
  ['교육 서비스업', '바리스타 학원', 'P'], ['예술, 스포츠 및 여가관련 서비스업', '복권발행 및 판매업', 'N'], ['서비스업', '빨래방', 'N'], ['서비스업', '코인빨래방', 'N'], ['서비스업', '카센타', 'Y'], ['서비스업', '구두수선', 'Y'], ['서비스업', '의류수선', 'Y'],
  ['보건및사회복지사업', '의원', 'N'], ['숙박업 및 음식점업', '한식', 'Y'], ['숙박·음식점업', '한식 음식점업', 'Y'], ['음식·숙박업', '모텔', 'N'], ['음식 및 숙박업', '펜션', 'N'], ['음식점업', '소주방', 'N'], ['음식점업', '선술집', 'N'],
  ['음식점업', '펍', 'N'], ['음식점업', '바(BAR)', 'N'], ['음식점업', '실내포장마차', 'N'], ['음식점업', '스탠드바', 'N'], ['음식점업', '나이트클럽', 'N'], ['음식점업', '쥬스', 'N'], ['음식점업', '버블티', 'N'], ['음식점업', '차(茶)', 'N'],
  ['음식점업', '카페테리아', 'Y'], ['음식점업', '키즈카페', '?'], ['음식점업', '만화카페', '?'], ['음식점업', '애견카페', '?'], ['제 조 업', '전자부품', 'Y'], ['도 소 매', '의류', 'P'], ['건 설 업', '실내건축', 'Y'], ['제조업ㆍ도소매업', '식품', 'Y'],
  ['제조업\u2022도매업', '식품', 'Y'], ['제조업\u2219도매업', '식품', 'Y'], ['제조업\u2027도매업', '식품', 'Y'], ['제조업\u30FB도매업', '식품', 'Y'], ['제조업 도매업', '식품', 'Y'], ['', '화장품 제조 및 판매', 'Y'],
  ['', '식품 제조 및 유통', 'Y'], ['', '의료기기 제조 및 판매업', 'Y'], ['', '가구 제조 판매', 'Y'], ['', '기계 제작 및 임대', '?'], ['', '소프트웨어 개발 및 판매', 'Y'], ['', '소프트웨어 개발, 판매', 'Y'], ['', '앱 개발 및 교육', '?'],
  ['서비스업', '경영컨설팅 및 교육', '?'], ['서비스업', '컨설팅 및 교육', '?'], ['서비스업', '기업컨설팅 및 직원교육', '?'], ['', '인테리어 시공 및 자재 판매', 'Y'], ['', '장비 제조 및 임대', '?'], ['', '전기공사 및 태양광 발전', '?'],
  ['', '식품제조판매', 'Y'], ['', '식품제조유통업', 'Y'], ['', '의류 제조 도소매', 'Y'], ['', '플라스틱 제품 제조, 도매', 'Y'], ['', '정보시스템 구축 및 하드웨어 판매', 'Y'], ['서비스업', '미용실 및 네일재료 판매', 'Y'],
  ['서비스업', '행사기획 및 장비렌탈', '?'], ['', '자동차 정비 및 부품 판매', 'Y'], ['서비스업', '자동차정비 및 부품판매', 'Y'], ['서비스업', '청소용역 및 용품판매', 'Y'], ['서비스업', '가전제품 수리 및 판매', 'Y'], ['서비스업', '컴퓨터 수리 및 판매', 'Y'],
  ['서비스업', '방송 영상 제작 및 장비 대여', '?'], ['서비스업', '번역 및 어학교육', '?'], ['서비스업', '사진촬영 및 스튜디오 대여', '?'], ['서비스업', '교육 콘텐츠', 'Y'], ['서비스업', '교육 영상', 'Y'], ['서비스업', '태양광 설치', 'Y'],
  ['', '태양광설치업', 'Y'], ['서비스업', '태양광설비 유지관리', '?'], ['도소매업', '이동통신 판매', 'P'], ['도매 및 소매업', '이동통신판매업', 'P'], ['소매업', '이동통신판매점', 'P'], ['소매업', '정보통신 판매', 'P'], ['', '이동통신 판매점', 'P'],
  ['서비스업', '스마트공장 구축', 'Y'], ['', '스마트팩토리', '?'], ['서비스업', '스마트 안전관리', '?'], ['서비스업', '스마트시티', '?'], ['', '스마트홈', '?'], ['서비스업', '스마트주차', '?'], ['서비스업', '스마트헬스케어', '?'], ['', '중고물품', '?'],
  ['서비스업', '중고물품 위탁', '?'], ['', '중고물품 매매', 'P'], ['', '골프레슨', 'N'], ['서비스업', '골프레슨', 'N'], ['서비스업', '골프 아카데미', 'N'], ['예술, 스포츠 및 여가관련 서비스업', '골프레슨', 'N'], ['서비스업', '스포츠 강사', 'N'],
  ['서비스업', '스포츠 레슨', 'N'], ['예술, 스포츠 및 여가관련 서비스업', '키즈카페', '?'], ['예술, 스포츠 및 여가관련 서비스업', '만화방', '?'], ['예술, 스포츠 및 여가관련 서비스업', '화가', '?'], ['예술, 스포츠 및 여가관련 서비스업', '작가', '?'],
  ['예술, 스포츠 및 여가관련 서비스업', '인형뽑기방', 'N'], ['예술, 스포츠 및 여가관련 서비스업', '스터디카페', '?'], ['예술, 스포츠 및 여가관련 서비스업', '필라테스', '?'], ['예술, 스포츠 및 여가관련 서비스업', '가수', '?'], ['예술, 스포츠 및 여가관련 서비스업', '연예인', '?'],
  ['서비스업', '공연예술가', '?'], ['서비스업', '예술가', '?'], ['서비스업', '예술인', '?'], ['예술, 스포츠 및 여가관련 서비스업', '서핑', '?'], ['예술, 스포츠 및 여가관련 서비스업', '수상레저', 'N'], ['서비스업', '인터넷 뉴스 콘텐츠', '?'],
  ['서비스업', '온라인 미디어 뉴스', '?'], ['교육서비스업', '자격증 학원', 'P'], ['교육 서비스업', 'IT학원', 'P'], ['교육 서비스업', '프로그래밍 학원', 'P'], ['교육 서비스업', '중장비운전학원', 'P'], ['교육 서비스업', '커피 바리스타 교육', 'P'],
  ['교육 서비스업', '간호조무사학원', 'P'], ['교육 서비스업', '뷰티아카데미', 'P'], ['교육 서비스업', '제과제빵학원', 'P'], ['교육서비스업', '국비지원 교육', 'P'], ['교육서비스업', '드론교육', 'P'], ['건설업', '중기임대', '?'], ['숙박 및 음식점업', '기타', '?'],
  ['숙박 및 음식점업', '캠핑장', '?'], ['숙박 및 음식점업', '글램핑', '?'], ['숙박 및 음식점업', '풀빌라', 'N'], ['숙박 및 음식점업', '한옥체험업', '?'], ['숙박 및 음식점업', '에어비앤비', 'N'], ['숙박 및 음식점업', '여인숙', 'N'],
  ['숙박 및 음식점업', '애견카페', '?'], ['숙박 및 음식점업', '무인텔', 'N'], ['숙박 및 음식점업', '레지던스', '?'], ['숙박 및 음식점업', '셰어하우스', '?'], ['', '기계제작 및 설치', 'Y'], ['', '철강구조물 제작설치', 'Y'], ['', '빵집', 'Y'],
  ['', '베이커리 카페', '?'], ['', '브런치 카페', '?'], ['', '카페 프랜차이즈 본사', '?'], ['', '족발 보쌈', 'Y'], ['', '김밥집', 'Y'], ['', '주간보호센터', 'Y'], ['', '주류 수입', 'P'], ['', '와인 수입', 'P'], ['', '맥주 양조', 'Y'],
  ['', '학원 차량 운행', 'P'], ['제조업', '자동차 시트커버', 'Y'], ['', '알루미늄 창틀 제조 및 시공', 'Y'], ['', '김치 제조, 판매', 'Y'], ['', '반려동물 간식 제조 및 온라인 판매', 'Y'], ['', 'LED 조명 제조·납품', 'Y'],
  ['', '목재가구 생산 및 도매', 'Y'], ['', '아이스크림 도소매', 'P'], ['도매 및 소매업', '휴대폰 액세서리', 'P'], ['도소매', '이동통신기기 판매', 'P'], ['소매업', '정보통신기기', 'P'], ['도매 및 소매업', '해외직구 대행', 'Y'], ['통신판매업', '건강식품', 'Y'],
  ['', '자사몰 운영', '?'], ['서비스업', '누수탐지 및 방수공사', 'Y'], ['건설업', '철근콘크리트공사', 'Y'], ['건설업', '건설장비 임대', '?'], ['서비스', '에어컨 청소', 'Y'], ['서비스업', '입주청소', 'Y'], ['서비스업', '특수청소 및 소독', 'Y'],
  ['서비스업', '주차대행', '?'], ['서비스업', '드론 촬영', 'Y'], ['서비스업', '웹툰 제작', 'Y'], ['서비스업', '유튜브 채널 운영 대행', 'Y'], ['서비스업', '챗봇 개발', 'Y'], ['서비스업', 'AI 솔루션 개발 및 교육', '?'], ['서비스업', '전자출판', 'Y'],
  ['서비스업', '상표출원 대리', '?'], ['서비스업', '세무대리', 'N'], ['서비스업', '노무 컨설팅', 'Y'], ['서비스업', '분양대행', 'N'], ['서비스업', '공간대여(파티룸)', 'N'], ['서비스업', '캠핑카 대여', 'N'], ['서비스업', '정수기 렌탈', 'N'],
  ['음식점업', '낙지볶음', 'Y'], ['음식점업', '무한리필 삼겹살', 'Y'], ['음식점업', '이자카야', 'N'], ['음식점업', '와인바', 'N'], ['음식점업', '커피, 샌드위치', '?'], ['음식점업', '디저트카페', 'N'], ['숙박 및 음식점업', '일반음식점', 'Y'],
  ['숙박 및 음식점업', '펜션', 'N'], ['숙박 및 음식점업', '관광호텔업', 'P'], ['숙박 및 음식점업', '막국수', 'Y'], ['교육서비스업', '영어학원', 'N'], ['교육서비스업', '피아노 교습소', 'N'], ['교육서비스업', '요리학원', 'P'], ['교육서비스업', '간호학원', 'P'],
  ['', '태권도장', 'N'], ['예술, 스포츠 및 여가관련 서비스업', '스크린골프장', 'Y'], ['예술, 스포츠 및 여가관련 서비스업', '실내클라이밍장', 'Y'], ['예술, 스포츠 및 여가관련 서비스업', '코인노래연습장', 'N'], ['예술, 스포츠 및 여가관련 서비스업', '독서실', 'Y'],
  ['예술, 스포츠 및 여가관련 서비스업', '배드민턴 레슨', 'N'], ['예술, 스포츠 및 여가관련 서비스업', '방탈출카페', 'N'], ['보건업 및 사회복지 서비스업', '방문요양', 'Y'], ['보건업 및 사회복지 서비스업', '한의원', 'N'], ['보건업 및 사회복지 서비스업', '노인주간보호', 'Y'],
  ['협회 및 단체, 수리 및 기타 개인 서비스업', '네일아트', 'Y'], ['협회 및 단체, 수리 및 기타 개인 서비스업', '셀프빨래방', 'N'], ['협회 및 단체, 수리 및 기타 개인 서비스업', '자동차 종합수리업', 'Y'], ['운수 및 창고업', '개별화물', 'Y'], ['운수 및 창고업', '전세버스', 'P'],
  ['운수업', '퀵서비스, 꽃배달', 'Y'], ['부동산업', '상가임대, 부동산 컨설팅', 'N'], ['전기, 가스, 증기 및 공기 조절 공급업', '태양광발전업', 'N'], ['', '태양광 발전소 시공', 'Y'], ['농업', '딸기', 'N'], ['', '곤충 사육', 'N'],
  ['', '폐플라스틱 재생원료 제조', 'Y'], ['', '고철 수집', 'Y'], ['', '중고가구 판매', 'P'], ['', '중고 의류 매입 판매', 'P'], ['금융 및 보험업', '보험대리점', 'N'], ['정보통신업', '쇼핑몰 솔루션', 'Y'], ['', '모바일 앱 유지보수', 'Y'],
  ['', '물류센터 운영', 'Y'], ['', '이사짐센터', 'Y'], ['', '경영컨설팅, 세미나', 'Y'], ['', '옷가게', '?'], ['', '안경점', '?'], ['', '꽃집', '?'], ['', '정육점', '?'], ['', '반도체 부품 가공 및 조립', 'Y'], ['', '기계 수출입', 'P'],
  ['', '건축 인테리어 디자인', 'Y'], ['', '미용기기 제조', 'Y'], ['', '미용재료 도매', 'P'],
  ['제조업, 부동산업', '금속부품, 임대', '?'], ['서비스업', '', '?'], ['', '우주선 조종', '?'], ['', '', '?'],
]
let cardBad = 0
for (const [category, item, want] of CARD_TEXTS) {
  const v = startupIndustryOf(category, item)
  const got = v ? ({ eligible: 'Y', partial: 'P', excluded: 'N', unknown: '?' } as const)[industryClassOf(v)] : '?'
  if (got !== want) { cardBad++; console.log(`  업종 글 어긋남: ${category} | ${item} → ${v || '모름'}(${got}) · 기대 ${want}`) }
  check(got === want, `업종 글 ${category} | ${item}`, `${v}/${got} ≠ ${want}`, mkForm({}))
}

// ---------------------------------------------------------------------------
// (E) 핵심 회귀 케이스 — 명시적 기대값
// ---------------------------------------------------------------------------
interface Expect {
  name: string
  form: FormData
  base?: Date
  expect: (r: JudgementResult) => [boolean, string]
}
const tax = (r: JudgementResult) => r.frameworks[0].verdict
const item = (r: JudgementResult, k: string) => r.coreItems.find((i) => i.key === k)?.verdict
const hasAlert = (r: JudgementResult, s: string) => r.alerts.some((a) => a.includes(s))

const rate = (r: JudgementResult) => r.taxRate.applied
const CASES: Expect[] = [
  // ---- D-1100 종합은 소득세 · 법인세 감면을 따른다 ----
  {
    name: '[D-1100] 서울 · 청년 · 제조 2024 → 50% · 종합은 불가가 아님(취득세 · 재산세만 어려움)',
    form: mkForm({ startupDate: '2024-05-01', birthDate: '1995-03-01', region: 'seoul', overconcentration: 'yes' }),
    expect: (r) => [r.overall === 'caution' && rate(r) === 50 && item(r, 'acquisitionTax') === 'bad' && item(r, 'propertyTax') === 'bad', `overall=${r.overall} rate=${rate(r)}`],
  },
  {
    name: '[D-1100] 경기 과밀 밖 · 2027 청년 → 75% · 종합 good(취득세는 따로 어려움)',
    form: mkForm({ startupDate: '2027-01-01', birthDate: '1995-03-01', region: 'gyeonggi_incheon', overconcentration: 'no', popDecline: 'no', zone27: '1' }),
    base: new Date('2027-01-02T00:00:00'),
    expect: (r) => [r.overall === 'good' && rate(r) === 75 && item(r, 'acquisitionTax') === 'bad', `overall=${r.overall} rate=${rate(r)}`],
  },
  {
    name: '[D-1100] 서울 · 청년 아님 → 0% · 종합 불가(벤처 · 작은 매출은 ★ 확인 줄에)',
    form: mkForm({ startupDate: '2024-05-01', birthDate: '1975-03-01', region: 'seoul', overconcentration: 'yes' }),
    expect: (r) => [r.overall === 'bad' && rate(r) === 0 && hasAlert(r, '벤처기업이면'), `overall=${r.overall} rate=${rate(r)}`],
  },
  {
    name: '[D-1100] 이어받은 사업(양수 · 가족 승계) → 종합 불가 · 감면율 대신 까닭 / 법인전환 → 남은 기간을 볼 수 있어 확인 필요 / 인수 자산 30% 이하면 단정하지 않음',
    form: mkForm({ startupDate: '2024-05-01', birthDate: '1995-03-01', startupForm: 'acquisition' }),
    expect: (r) => {
      const of = (startupForm: FormData['startupForm'], assetTakeoverRatio = '') => judge(mkForm({ startupDate: '2024-05-01', birthDate: '1995-03-01', startupForm }, { assetTakeoverRatio }), BASE)
      return [
        r.overall === 'bad' && r.taxRate.line.includes('이어받으면 창업으로 보지 않는') && !r.taxRate.line.includes('%') && r.taxRate.lastYear === null && of('succession').overall === 'bad' && of('acquisition', '60').overall === 'bad' && of('acquisition', '20').overall === 'conditional' && of('conversion').overall === 'conditional' && of('conversion').taxRate.line.startsWith('감면율'),
        `${r.overall} · ${r.taxRate.line} · ${of('acquisition', '20').overall} · ${of('conversion').overall}`,
      ]
    },
  },
  {
    name: '[D-1100] 음식점 · 미용실 · 온라인 판매 — 소득세는 되고 취득세 · 재산세는 목록에 없음',
    form: mkForm({ startupDate: '2024-05-01', birthDate: '1995-03-01', industry: 'restaurant' }),
    expect: (r) => [
      (['restaurant', 'beauty', 'online_sales', 'repair', 'welfare'] as const).every((x) => {
        const y = judge(mkForm({ startupDate: '2024-05-01', birthDate: '1995-03-01', industry: x }), BASE)
        return y.overall === 'good' && item(y, 'incomeTax') === 'good' && item(y, 'acquisitionTax') === 'bad' && item(y, 'propertyTax') === 'bad' && hasAlert(y, '취득세 · 재산세 창업감면 업종 목록')
      }) && !r.frameworks[0].risks.some((x) => x.includes('지특법')),
      `overall=${r.overall} acq=${item(r, 'acquisitionTax')}`,
    ],
  },
  {
    name: '[D-1100] 제조 · 건설 · 정보통신 · 물류 · 폐기물 · 광업은 지방세 목록에도 있다',
    form: mkForm({ startupDate: '2024-05-01', birthDate: '1995-03-01' }),
    expect: () => [
      (['manufacturing', 'construction', 'ict', 'logistics', 'waste', 'mining'] as const).every((x) => item(judge(mkForm({ startupDate: '2024-05-01', birthDate: '1995-03-01', industry: x }), BASE), 'acquisitionTax') === 'good'),
      '지방세 업종',
    ],
  },
  // ---- D-326 감면 기간 끝 해 — 창업한 해 + 4년 · 창업벤처는 확인한 해 + 4년 ----
  {
    name: '[D-326] 2024 창업 → 감면 기간 ~2028년 · 기준 해 2026',
    form: mkForm({ startupDate: '2024-01-01', birthDate: '1995-06-01' }),
    expect: (r) => [r.taxRate.lastYear === 2028 && r.taxRate.baseYear === 2026, `last=${r.taxRate.lastYear} base=${r.taxRate.baseYear}`],
  },
  {
    name: '[D-326] 2024 창업 · 서울 · 일반 · 벤처 확인 2025 → 감면 기간 ~2029년',
    form: mkForm({ startupDate: '2024-01-01', birthDate: '1971-06-01', region: 'seoul', overconcentration: 'yes', ventureDate: '2025-06-01' }),
    expect: (r) => [r.taxRate.lastYear === 2029, `last=${r.taxRate.lastYear}`],
  },
  // ---- D-325 창업벤처중소기업(§6②) — 창업 3년 안 벤처 확인이면 권역 무관 50% ----
  {
    name: '[D-325] 2024 창업 · 서울 · 일반 · 벤처 확인 2025 → 50% · good(예전 조건부 0%)',
    form: mkForm({ startupDate: '2024-01-01', birthDate: '1971-06-01', region: 'seoul', overconcentration: 'yes', ventureDate: '2025-06-01' }),
    expect: (r) => [rate(r) === 50 && r.taxRate.venture && item(r, 'incomeTax') === 'good' && r.taxRate.line.includes('창업벤처중소기업') && r.coreItems[0].reasons.some((x) => x.includes('§6②')), `rate=${rate(r)} item=${item(r, 'incomeTax')} line=${r.taxRate.line}`],
  },
  {
    name: '[D-325] 벤처 확인이 창업 3년 뒤면 해당 없음(까닭 한 줄) · 0%',
    form: mkForm({ startupDate: '2022-03-01', birthDate: '1971-06-01', region: 'seoul', overconcentration: 'yes', ventureDate: '2025-04-01' }),
    expect: (r) => [rate(r) === 0 && !r.taxRate.venture && r.coreItems[0].reasons.some((x) => x.includes('창업 3년 뒤')), `rate=${rate(r)}`],
  },
  {
    name: '[D-325] 청년은 청년 감면 그대로(과밀 50%) — 창업벤처로 바꾸지 않음',
    form: mkForm({ startupDate: '2024-01-01', birthDate: '1995-06-01', region: 'seoul', overconcentration: 'yes', ventureDate: '2025-06-01' }),
    expect: (r) => [rate(r) === 50 && !r.taxRate.venture && !r.taxRate.line.includes('창업벤처'), `rate=${rate(r)} line=${r.taxRate.line}`],
  },
  {
    name: '[D-325] 2026 창업 · 경기 수도권(25%) · 일반 · 벤처 → 50%',
    form: mkForm({ startupDate: '2026-02-01', birthDate: '1971-06-01', region: 'gyeonggi_incheon', overconcentration: 'no', popDecline: 'no', ventureDate: '2026-05-01' }),
    expect: (r) => [rate(r) === 50 && r.taxRate.venture, `rate=${rate(r)}`],
  },
  {
    name: '[D-325] 2021 창업 · 2023 벤처 확인 → 감면 기간은 확인한 해 + 4년(2027)까지 — 2026년에 끝났다고 하지 않음',
    form: mkForm({ startupDate: '2021-03-01', birthDate: '1971-06-01', region: 'seoul', overconcentration: 'yes', ventureDate: '2023-05-01' }),
    expect: (r) => [item(r, 'incomeTax') !== 'bad' && !r.coreItems[0].reasons.some((x) => x.includes('끝났을 가능성')), `item=${item(r, 'incomeTax')} ${r.coreItems[0].reasons.join('|')}`],
  },
  // ---- D-318 2026년 이후 창업 감면율(조특법 §6① 2호 · 시행령 §5②) ----
  {
    name: '[D-318] 2026 창업 · 지방 · 청년 → 100% · good',
    form: mkForm({ startupDate: '2026-02-01', birthDate: '1995-06-01' }),
    expect: (r) => [rate(r) === 100 && tax(r) === 'good' && r.taxRate.line.includes('2026년 이후') && !hasAlert(r, '인구감소지역'), `rate=${rate(r)} tax=${tax(r)} line=${r.taxRate.line}`],
  },
  {
    name: '[D-318] 2026 창업 · 경기 과밀 밖 · 인구감소지역 아님 · 청년 → 75%',
    form: mkForm({ startupDate: '2026-02-01', birthDate: '1995-06-01', region: 'gyeonggi_incheon', overconcentration: 'no', popDecline: 'no' }),
    expect: (r) => [rate(r) === 75 && item(r, 'incomeTax') === 'good' && r.coreItems[0].reasons.some((x) => x.includes('75%')), `rate=${rate(r)} item=${item(r, 'incomeTax')}`],
  },
  {
    name: '[D-318] 2026 창업 · 경기 과밀 밖 · 인구감소지역 아님 · 일반 → 25%',
    form: mkForm({ startupDate: '2026-02-01', birthDate: '1971-06-01', region: 'gyeonggi_incheon', overconcentration: 'no', popDecline: 'no' }),
    expect: (r) => [rate(r) === 25 && r.coreItems[0].reasons.some((x) => x.includes('25%')), `rate=${rate(r)}`],
  },
  {
    name: '[D-318] 2026 창업 · 인천 강화(인구감소지역) · 일반 → 50%',
    form: mkForm({ startupDate: '2026-02-01', birthDate: '1971-06-01', region: 'gyeonggi_incheon', overconcentration: 'no', popDecline: 'yes' }),
    expect: (r) => [rate(r) === 50 && r.taxRate.line.includes('인구감소지역'), `rate=${rate(r)} line=${r.taxRate.line}`],
  },
  {
    name: '[D-318] 2026 창업 · 경기 과밀 밖 · 인구감소지역 모름 · 청년 → 75~100% · 주의 · 주소 안내',
    form: mkForm({ startupDate: '2026-02-01', birthDate: '1995-06-01', region: 'gyeonggi_incheon', overconcentration: 'no' }),
    expect: (r) => [rate(r) === null && item(r, 'incomeTax') === 'caution' && r.taxRate.line.includes('75~100%') && r.alerts.includes(REVISED_RULE_ALERT), `rate=${rate(r)} item=${item(r, 'incomeTax')} line=${r.taxRate.line}`],
  },
  {
    name: '[D-318] 2025년 창업 · 경기 과밀 밖 · 청년 → 옛 표 100%(인구감소지역 안 물음)',
    form: mkForm({ startupDate: '2024-01-01', birthDate: '1995-06-01', region: 'gyeonggi_incheon', overconcentration: 'no' }),
    expect: (r) => [rate(r) === 100 && !r.alerts.includes(REVISED_RULE_ALERT) && r.taxRate.line.includes('2025년까지'), `rate=${rate(r)} line=${r.taxRate.line}`],
  },
  // ---- D-1077 2027년 이후 창업 — 네 권역(조특법 §6① · 부칙 §40) ----
  ...(
    [
      ['1', 'gyeonggi_incheon', 75, 25],
      ['2', 'other_local', 100, 50],
      ['3', 'other_local', 100, 60],
      ['4', 'other_local', 100, 70],
    ] as const
  ).flatMap(([z, region, youth, general]) => [
    {
      name: `[D-1077] 2027 창업 · ${z}권역 · 청년 → ${youth}%`,
      form: mkForm({ startupDate: '2027-02-01', birthDate: '1995-06-01', region, overconcentration: 'no', zone27: z, popDecline: z === '1' ? 'no' : '' }),
      base: BASE27,
      expect: (r: JudgementResult): [boolean, string] => [rate(r) === youth && item(r, 'incomeTax') === 'good' && r.taxRate.line.includes('2027년 이후') && r.taxRate.line.includes(`${z}권역`), `rate=${rate(r)} line=${r.taxRate.line}`],
    },
    {
      name: `[D-1077] 2027 창업 · ${z}권역 · 일반 → ${general}%`,
      form: mkForm({ startupDate: '2027-02-01', birthDate: '1971-06-01', region, overconcentration: 'no', zone27: z, popDecline: z === '1' ? 'no' : '' }),
      base: BASE27,
      expect: (r: JudgementResult): [boolean, string] => [rate(r) === general && r.coreItems[0].reasons.some((x) => x.includes(`${general}%`)) && !r.coreItems[0].reasons.some((x) => x.includes('2026년 이후 창업')), `rate=${rate(r)} ${r.coreItems[0].reasons.join('|')}`],
    },
  ]),
  {
    name: '[D-1077] 2026.12.31 창업 · 4권역 · 일반 → 종전 표 50%(부칙 §40①)',
    form: mkForm({ startupDate: '2026-12-31', birthDate: '1971-06-01', zone27: '4' }),
    base: BASE27,
    expect: (r) => [rate(r) === 50 && !r.alerts.includes(ZONE27_ALERT), `rate=${rate(r)} ${r.alerts.join('|')}`],
  },
  {
    name: '[D-1077] 2027 창업 · 서울 · 일반 → 0% · 생계형 1억 400만원',
    form: mkForm({ startupDate: '2027-02-01', birthDate: '1971-06-01', region: 'seoul', overconcentration: 'yes' }),
    base: BASE27,
    expect: (r) => [rate(r) === 0 && r.coreItems[0].reasons.some((x) => x.includes('1억 400만원')) && !r.alerts.includes(ZONE27_ALERT), `rate=${rate(r)} ${r.coreItems[0].reasons.join('|')}`],
  },
  {
    name: '[D-1077] 2027 창업 · 지방인데 권역 모름 · 일반 → 폭으로(50~70%) · 지어내지 않음',
    form: mkForm({ startupDate: '2027-02-01', birthDate: '1971-06-01' }),
    base: BASE27,
    expect: (r) => [rate(r) === null && r.taxRate.line.includes('50~70%') && r.coreItems[0].reasons.some((x) => x.includes('주소(시 · 군 · 구) ★확인')), `line=${r.taxRate.line}`],
  },
  {
    name: '[D-1077] 2027 창업 · 화성(수도권 과밀 밖) → 취득세 · 재산세 대상 아님 · 가평이면 봄 · 2026 창업은 예전 그대로',
    form: mkForm({ startupDate: '2027-02-01', birthDate: '1995-06-01', region: 'gyeonggi_incheon', overconcentration: 'no', zone27: '1', popDecline: 'no' }),
    base: BASE27,
    expect: (r) => {
      const g = judge(mkForm({ startupDate: '2027-02-01', birthDate: '1995-06-01', region: 'gyeonggi_incheon', overconcentration: 'no', zone27: '3', popDecline: 'yes' }), BASE27)
      const o = judge(mkForm({ startupDate: '2026-12-01', birthDate: '1995-06-01', region: 'gyeonggi_incheon', overconcentration: 'no', zone27: '1', popDecline: 'no' }), BASE27)
      const v = [r, g, o].map((x) => `${item(x, 'acquisitionTax')}/${item(x, 'propertyTax')}`)
      return [v.join() === 'bad/bad,good/good,good/good', v.join()]
    },
  },
  {
    name: '[D-1077] 2026 창업 · 4권역 · 2027년 벤처 확인 → 80%(확인일로 표를 고름 · 부칙 §40②) · 2026년 확인은 그대로 50%',
    form: mkForm({ startupDate: '2026-02-01', birthDate: '1971-06-01', zone27: '4', ventureDate: '2027-02-01' }),
    base: BASE27,
    expect: (r) => {
      const o = judge(mkForm({ startupDate: '2026-02-01', birthDate: '1971-06-01', zone27: '4', ventureDate: '2026-12-01' }), BASE27)
      const s = judge(mkForm({ startupDate: '2026-02-01', birthDate: '1971-06-01', region: 'seoul', overconcentration: 'yes', ventureDate: '2027-02-01' }), BASE27)
      return [rate(r) === 80 && r.taxRate.line.includes('벤처') && r.alerts.includes(ZONE27_ALERT) && rate(o) === 50 && rate(s) === 50, `${rate(r)} ${rate(o)} ${rate(s)} ${r.taxRate.line}`]
    },
  },
  // ---- D-1090 독립 검토에서 나온 것 ----
  {
    name: '[D-1090] 2027년 벤처 확인 · 지방인데 권역 모름 → 60% 이상(지방은 2 ~ 4권역뿐) · 권역 안내',
    form: mkForm({ startupDate: '2025-02-01', birthDate: '1971-06-01', ventureDate: '2027-02-01' }),
    base: BASE27,
    expect: (r) => [rate(r) === 60 && r.taxRate.line.includes('60% 이상(권역 확인 전)') && r.taxRate.ventureLoose && r.alerts.includes(ZONE27_ALERT), `${rate(r)} ${r.taxRate.line}`],
  },
  {
    name: '[D-1090] 창업 3년이 되는 날까지의 벤처 확인은 3년 안 · 그다음 날은 아님',
    form: mkForm({ startupDate: '2024-02-01', birthDate: '1971-06-01', zone27: '4', ventureDate: '2027-02-01' }),
    base: BASE27,
    expect: (r) => {
      const late = judge(mkForm({ startupDate: '2024-02-01', birthDate: '1971-06-01', zone27: '4', ventureDate: '2027-02-02' }), BASE27)
      return [rate(r) === 80 && rate(late) === 50 && late.coreItems[0].reasons.some((x) => x.includes('창업 3년 뒤라')), `${rate(r)} ${rate(late)}`]
    },
  },
  {
    name: '[D-1090] 2028년에 받은 벤처 확인 — 지금 법(2027.12.31까지)으로 된다고 하지 않음 · 연장 확인',
    form: mkForm({ startupDate: '2026-02-01', birthDate: '1971-06-01', zone27: '4', ventureDate: '2028-01-10' }),
    base: new Date(2028, 1, 1),
    expect: (r) => [rate(r) === 50 && !r.taxRate.venture && r.coreItems[0].reasons.some((x) => x.includes('2027년 12월 31일까지 확인받은 곳')), `${rate(r)} ${r.coreItems[0].reasons.join('|')}`],
  },
  {
    name: '[D-1090] 2027년 과세연도부터 추계 신고면 감면 없음 — 개인사업자에게 장부 확인 · 법인 · 2026년에는 그 안내 없음',
    form: mkForm({ startupDate: '2026-02-01', birthDate: '1995-06-01', businessType: 'individual', region: 'other_local', overconcentration: 'no' }),
    base: BASE27,
    expect: (r) => {
      const c = judge(mkForm({ startupDate: '2026-02-01', birthDate: '1995-06-01', businessType: 'corporation', region: 'other_local', overconcentration: 'no' }), BASE27)
      const o = judge(mkForm({ startupDate: '2026-02-01', birthDate: '1995-06-01', businessType: 'individual', region: 'other_local', overconcentration: 'no' }), new Date(2026, 10, 1))
      return [hasAlert(r, '장부 없이 추계') && !hasAlert(c, '장부 없이 추계') && !hasAlert(o, '장부 없이 추계'), r.alerts.join('|')]
    },
  },
  {
    name: '[D-1077] 주소 → 권역(고시 별표 229곳) — 시 · 군 · 구를 모르면 비움',
    form: mkForm({}),
    expect: () => {
      const want: [string, string][] = [
        ['서울특별시 강남구 테헤란로 1', '1'], ['경기도 화성시 동탄대로 1', '1'], ['경기도 안성시 공도읍 1', '2'], ['경기도 동두천시 1', '3'], ['경기 가평군 1', '3'], ['경기도 광주시 1', '1'],
        ['인천광역시 연수구 1', '1'], ['인천 강화군 1', '3'], ['대전 유성구 1', '2'], ['세종특별자치시 한누리대로 1', '2'], ['제주특별자치도 제주시 1', '3'],
        ['부산광역시 해운대구 1', '2'], ['부산 서구 1', '3'], ['대구광역시 서구 1', '3'], ['대구 군위군 1', '4'], ['대구 수성구 1', '2'], ['울산 울주군 1', '3'], ['울산 중구 1', '2'],
        ['전남광주통합특별시 북구 1', '2'], ['광주광역시 서구 1', '2'], ['전라남도 순천시 1', '3'], ['전남 해남군 1', '4'], ['강원특별자치도 원주시 1', '2'], ['강원 홍천군 1', '3'], ['강원도 삼척시 1', '4'],
        ['충청북도 청주시 흥덕구 1', '2'], ['충북 영동군 1', '4'], ['충북 제천시 1', '3'], ['충청남도 천안시 서북구 1', '2'], ['충남 공주시 1', '3'], ['충남 금산군 1', '4'],
        ['전북특별자치도 전주시 덕진구 1', '2'], ['전북 완주군 1', '3'], ['전북 정읍시 1', '4'], ['경상북도 구미시 1', '2'], ['경북 포항시 남구 1', '3'], ['경북 안동시 1', '4'],
        ['경상남도 창원시 성산구 1', '3'], ['경남 밀양시 1', '4'], ['경기도', ''], ['부산', ''], ['', ''], ['대전', '2'],
      ]
      const bad = want.filter(([a, z]) => zone27Of(a) !== z).map(([a, z]) => `${a}→${zone27Of(a)}(${z})`)
      // 고시의 곳 수: 3권역 = 따로 적힌 54 + 제주 1 = 55 / 4권역 = 따로 적힌 것 + 나머지로 둔 도
      const n3 = ['전남', '부산', '대구', '인천', '울산', '경기', '강원', '충북', '충남', '전북', '경북', '경남'].reduce((a, x) => a + zone27Listed(x, '3'), 0)
      return [bad.length === 0 && n3 === 54, `${bad.join(' ')} 3권역=${n3}`]
    },
  },
  {
    name: '[D-336] 2025년 이후 창업 → 같은 해 통합고용세액공제와 함께 못 받을 수 있음 ★ · 2024년 창업은 그 안내 없음',
    form: mkForm({ startupDate: '2025-03-01', birthDate: '1995-06-01', region: 'other_local', overconcentration: 'no' }),
    expect: (r) => {
      const r24 = judge(mkForm({ startupDate: '2024-12-31', birthDate: '1995-06-01', region: 'other_local', overconcentration: 'no' }), BASE)
      return [hasAlert(r, '2025년 이후 창업 — 같은 과세연도에 통합고용세액공제와 함께') && !hasAlert(r24, '통합고용세액공제와 함께'), r.alerts.join('|')]
    },
  },
  {
    name: '[D-318] 2026 창업 · 서울 · 청년 50% / 일반 0%',
    form: mkForm({ startupDate: '2026-02-01', birthDate: '1995-06-01', region: 'seoul', overconcentration: 'yes' }),
    expect: (r) => [rate(r) === 50 && r.taxRate.general === 0, `rate=${rate(r)} general=${r.taxRate.general}`],
  },
  {
    name: '청년+제조+비과밀+신규 → 종합 good, 조특법 good',
    form: mkForm({ birthDate: '1995-06-01', industry: 'manufacturing', overconcentration: 'no', startupForm: 'brand_new' }),
    expect: (r) => [r.overall === 'good' && tax(r) === 'good', `overall=${r.overall} tax=${tax(r)}`],
  },
  {
    name: '비청년(55세)+제조+비과밀+신규 → 조특법 여전히 good (청년 게이팅 없음, 50%)',
    form: mkForm({ birthDate: '1971-06-01', industry: 'manufacturing', overconcentration: 'no', startupForm: 'brand_new' }),
    expect: (r) => [tax(r) === 'good', `tax=${tax(r)}`],
  },
  {
    name: '비청년(55세) 신규 → 창업지원법 good (청년 무관)',
    form: mkForm({ birthDate: '1971-06-01', startupForm: 'brand_new' }),
    expect: (r) => [r.frameworks[1].verdict === 'good', `startup=${r.frameworks[1].verdict}`],
  },
  {
    name: '2024개인창업→법인전환(동종) → 창업기업 유지가능(bad 아님), 감면 잔여 3개 과세연도',
    form: mkForm({ startupForm: 'conversion', startupDate: '2026-03-01' }, { originalStartDate: '2024-03-01', prevIndustryRelation: 'same' }),
    expect: (r) => [
      r.frameworks[1].verdict !== 'bad' && r.lineage.hasTaxRemaining === true && r.lineage.within7Years === true && r.lineage.taxRemainingYears === 3 && r.lineage.taxLastYear === 2028,
      `startup=${r.frameworks[1].verdict} remain=${r.lineage.taxRemainingYears} last=${r.lineage.taxLastYear} within7=${r.lineage.within7Years}`,
    ],
  },
  {
    name: '2015개인창업→법인전환 → 업력초과로 창업기업 불가',
    form: mkForm({ startupForm: 'conversion', startupDate: '2026-03-01' }, { originalStartDate: '2015-01-01' }),
    expect: (r) => [r.frameworks[1].verdict === 'bad' && r.lineage.within7Years === false, `startup=${r.frameworks[1].verdict} within7=${r.lineage.within7Years}`],
  },
  {
    name: '법인전환+개시일 미입력 → 조건부(판단 보류)',
    form: mkForm({ startupForm: 'conversion' }),
    expect: (r) => [r.lineage.needsOriginalDate === true && r.frameworks[1].verdict !== 'good', `needs=${r.lineage.needsOriginalDate} startup=${r.frameworks[1].verdict}`],
  },
  {
    name: '부동산업 → 조특법 불가',
    form: mkForm({ industry: 'real_estate' }),
    expect: (r) => [tax(r) === 'bad', `tax=${tax(r)}`],
  },
  {
    name: '특수관계인 승계 → 종합 good 아님',
    form: mkForm({ startupForm: 'succession' }),
    expect: (r) => [r.overall !== 'good', `overall=${r.overall}`],
  },
  {
    name: '신규창업 업력10년 → 창업기업 불가',
    form: mkForm({ startupForm: 'brand_new', startupDate: '2016-01-01' }),
    expect: (r) => [r.frameworks[1].verdict === 'bad', `startup=${r.frameworks[1].verdict}`],
  },
  {
    // (1990-01-01 생 · 2024-01-01 창업은 창업 당시 만 34세 = 경계구간이라 청년 나이를 28세로 둔다)
    name: '깨끗한 신규창업 법인 → 추천도 D (등록면허세 요소 제외 확인)',
    form: mkForm({ businessType: 'corporation', startupForm: 'brand_new', industry: 'manufacturing', overconcentration: 'no', birthDate: '1995-06-01' }),
    expect: (r) => [r.expertReview.grade === 'D', `grade=${r.expertReview.grade} factors=${r.expertReview.factors.join('|')}`],
  },

  // ---- 1. 청년 나이는 창업 당시 (조특법 시행령 §5) ----
  {
    name: '[1] 오늘 36세지만 창업 당시 33세 → 조특법 청년',
    form: mkForm({ birthDate: '1990-03-01', startupDate: '2023-05-01' }),
    expect: (r) => [r.youth.taxLaw === true && r.age === 33 && r.youth.ageNow === 36, `taxLaw=${r.youth.taxLaw} age=${r.age} now=${r.youth.ageNow}`],
  },
  {
    name: '[1] 35번째 생일 하루 전 창업 → 만 34세 청년',
    form: mkForm({ birthDate: '1990-06-02', startupDate: '2025-06-01' }),
    expect: (r) => [r.youth.taxLaw === true && r.age === 34 && r.overall === 'good', `taxLaw=${r.youth.taxLaw} age=${r.age} overall=${r.overall}`],
  },
  {
    name: '[1] 35번째 생일에 창업 → 만 35세, 병역 확인 필요(청년으로 보지 않음)',
    form: mkForm({ birthDate: '1990-06-01', startupDate: '2025-06-01' }),
    expect: (r) => [r.youth.taxLaw === null && r.isYouth === null && r.age === 35 && hasAlert(r, '병역'), `taxLaw=${r.youth.taxLaw} age=${r.age}`],
  },
  {
    name: '[1] 35번째 생일 창업 + 과밀 → 청년으로 보지 않아 good 아님',
    form: mkForm({ birthDate: '1990-06-01', startupDate: '2025-06-01', region: 'gyeonggi_incheon', overconcentration: 'yes' }),
    expect: (r) => [r.overall !== 'good' && tax(r) === 'conditional', `overall=${r.overall} tax=${tax(r)}`],
  },
  {
    name: '[1] 2월 29일생: 평년 2월 28일 창업은 아직 34세 → 청년',
    form: mkForm({ birthDate: '1992-02-29', startupDate: '2027-02-28' }),
    base: new Date(2027, 5, 1),
    expect: (r) => [r.age === 34 && r.youth.taxLaw === true, `age=${r.age} taxLaw=${r.youth.taxLaw}`],
  },
  {
    name: '[1] 2월 29일생: 평년 3월 1일 창업은 35세 → 병역 확인',
    form: mkForm({ birthDate: '1992-02-29', startupDate: '2027-03-01' }),
    base: new Date(2027, 5, 1),
    expect: (r) => [r.age === 35 && r.youth.taxLaw === null, `age=${r.age} taxLaw=${r.youth.taxLaw}`],
  },
  {
    name: '[1] 법인 + 청년 → 최대주주 ★확인',
    form: mkForm({ businessType: 'corporation', birthDate: '1995-06-01' }),
    expect: (r) => [hasAlert(r, '최대주주'), r.alerts.join('|')],
  },
  {
    name: '[1] 개인 + 청년 → 최대주주 안내 없음',
    form: mkForm({ businessType: 'individual', birthDate: '1995-06-01' }),
    expect: (r) => [!hasAlert(r, '최대주주'), r.alerts.join('|')],
  },
  {
    name: '[12] 창업 당시 37세 → 카드·판정 모두 "확인 필요"(미해당이라 쓰지 않음)',
    form: mkForm({ birthDate: '1986-06-01', startupDate: '2024-01-01' }),
    expect: (r) => [r.isYouth === null && r.youth.taxLaw === null && r.reasons.includes('청년 여부 확인 필요 (병역 기간)') && !r.reasons.includes('청년 요건 미해당'), r.reasons.join('|')],
  },

  // ---- 2. 과밀억제권역 + 청년 아님 → 원칙 0% ----
  {
    name: '[2] 비청년 + 과밀 → 원칙 0% — 종합 · 세액감면 항목 · 조특법 블록이 같은 말(어려움), 생계형·벤처는 ★확인',
    form: mkForm({ birthDate: '1971-06-01', region: 'gyeonggi_incheon', overconcentration: 'yes' }),
    expect: (r) => [r.overall === 'bad' && tax(r) === 'bad' && item(r, 'incomeTax') === 'bad' && !!r.coreItems.find((i) => i.key === 'incomeTax')?.reasons.some((x) => x.includes('생계형')) && hasAlert(r, '생계형(연 수입금액 1억 400만원 이하'), `overall=${r.overall} tax=${tax(r)}`],
  },
  {
    name: '[2] 청년 + 과밀 → 주의(50%) — 비청년보다 나쁘지 않음',
    form: mkForm({ birthDate: '1995-06-01', region: 'gyeonggi_incheon', overconcentration: 'yes' }),
    expect: (r) => [item(r, 'incomeTax') === 'caution' && tax(r) === 'caution', `income=${item(r, 'incomeTax')} tax=${tax(r)}`],
  },
  {
    name: '[2] 비청년 + 과밀 모름 → good 아님',
    form: mkForm({ birthDate: '1971-06-01', region: 'gyeonggi_incheon', overconcentration: 'unknown' }),
    expect: (r) => [r.overall !== 'good' && tax(r) !== 'good', `overall=${r.overall} tax=${tax(r)}`],
  },
  {
    name: '[2] 법인전환(잔여기간) + 과밀 + 비청년 → 원칙 0% 라 어려움',
    form: mkForm({ startupForm: 'conversion', birthDate: '1971-06-01', region: 'gyeonggi_incheon', overconcentration: 'yes', startupDate: '2025-03-01' }, { originalStartDate: '2024-03-01' }),
    expect: (r) => [item(r, 'incomeTax') === 'bad' && r.overall === 'bad', `income=${item(r, 'incomeTax')} overall=${r.overall}`],
  },

  // ---- 3. 신규 창업 5개 과세연도 ----
  {
    name: '[3] 2021년 창업 → 2021~2025 끝, 2026년에는 조특법 불가',
    form: mkForm({ startupDate: '2021-03-01', birthDate: '1995-06-01' }),
    expect: (r) => [tax(r) === 'bad' && r.overall === 'bad' && item(r, 'incomeTax') === 'bad' && hasAlert(r, '끝난 것으로') && r.lineage.hasTaxRemaining === false, `tax=${tax(r)} overall=${r.overall}`],
  },
  {
    name: '[3] 2021-12-31 창업도 2025 과세연도로 끝 → 2026년 불가',
    form: mkForm({ startupDate: '2021-12-31', birthDate: '1995-06-01' }),
    expect: (r) => [tax(r) === 'bad', `tax=${tax(r)}`],
  },
  {
    name: '[3] 2022년 창업 → 2026년이 마지막 과세연도 → 주의',
    form: mkForm({ startupDate: '2022-01-01', birthDate: '1995-06-01' }),
    expect: (r) => [tax(r) === 'caution' && r.overall === 'caution' && hasAlert(r, '마지막 과세연도') && r.lineage.taxRemainingYears === 1, `tax=${tax(r)} remain=${r.lineage.taxRemainingYears}`],
  },
  {
    name: '[3] 2023-12-31 창업 → 기간 남음 → good',
    form: mkForm({ startupDate: '2023-12-31', birthDate: '1995-06-01' }),
    expect: (r) => [r.overall === 'good' && r.lineage.taxRemainingYears === 2, `overall=${r.overall} remain=${r.lineage.taxRemainingYears}`],
  },
  {
    name: '[3] 경계: 2021-01-01 창업을 2025-12-31 에 보면 마지막 과세연도(주의)',
    form: mkForm({ startupDate: '2021-01-01', birthDate: '1995-06-01' }),
    base: new Date(2025, 11, 31, 23, 30),
    expect: (r) => [tax(r) === 'caution', `tax=${tax(r)}`],
  },
  {
    name: '[3] 경계: 2021-01-01 창업을 2026-01-01 에 보면 끝(불가)',
    form: mkForm({ startupDate: '2021-01-01', birthDate: '1995-06-01' }),
    base: new Date(2026, 0, 1, 0, 30),
    expect: (r) => [tax(r) === 'bad', `tax=${tax(r)}`],
  },

  // ---- 4. 머리 판정 ≤ 조특법 ----
  {
    name: '[4] 동종·자산 인수로 조특법이 내려가면 종합도 따라 내려간다',
    form: mkForm({ birthDate: '1995-06-01' }, { prevIndustryRelation: 'same', assetTakeoverRatio: '60' }),
    expect: (r) => [RANK[r.overall] <= RANK[tax(r)] && r.overall !== 'good', `overall=${r.overall} tax=${tax(r)}`],
  },
  {
    name: '[4] 취득세만 골라도 조특법이 불가면 종합 불가',
    form: mkForm({ startupDate: '2020-06-01', birthDate: '1995-06-01', checkItems: { ...NO_CHECK, acquisitionTax: true } }),
    expect: (r) => [r.coreItems.length === 1 && r.overall === 'bad', `overall=${r.overall} items=${r.coreItems.length}`],
  },

  // ---- 5. 지역 ↔ 과밀억제권역 ----
  {
    name: '[5] 서울 + 과밀 "아니오" → 과밀로 보고 good 아님 · 안내',
    form: mkForm({ birthDate: '1971-06-01', region: 'seoul', overconcentration: 'no' }),
    expect: (r) => [r.overall !== 'good' && tax(r) !== 'good' && hasAlert(r, '서울은 전 지역') && item(r, 'acquisitionTax') !== 'good', `overall=${r.overall} tax=${tax(r)}`],
  },
  {
    name: '[5] 서울 + 청년 + 과밀 "아니오" → 청년 과밀(주의)로',
    form: mkForm({ birthDate: '1995-06-01', region: 'seoul', overconcentration: 'no' }),
    expect: (r) => [r.overall === 'caution' || r.overall === 'bad', `overall=${r.overall}`],
  },
  {
    name: '[5] 서울 + 모름 → 과밀로 판정',
    form: mkForm({ birthDate: '1971-06-01', region: 'seoul', overconcentration: 'unknown' }),
    expect: (r) => [r.keyReasons.includes('수도권 과밀억제권역') && r.overall !== 'good', r.keyReasons.join('|')],
  },
  {
    name: '[5] 지방 광역시 + 과밀 "예" → 불일치 주의 · 안내',
    form: mkForm({ birthDate: '1995-06-01', region: 'metro_city', overconcentration: 'yes' }),
    expect: (r) => [r.overall !== 'good' && hasAlert(r, '맞지 않습니다'), `overall=${r.overall}`],
  },
  {
    name: '[5] 기타 지방 + 과밀 "예" → 불일치 주의',
    form: mkForm({ birthDate: '1995-06-01', region: 'other_local', overconcentration: 'yes' }),
    expect: (r) => [r.overall !== 'good' && hasAlert(r, '맞지 않습니다'), `overall=${r.overall}`],
  },
  {
    name: '[5] 경기·인천 + 아니오 → 답 그대로(청년 good) · 주소 ★확인',
    form: mkForm({ birthDate: '1995-06-01', region: 'gyeonggi_incheon', overconcentration: 'no' }),
    expect: (r) => [r.overall === 'good' && hasAlert(r, '경기·인천'), `overall=${r.overall}`],
  },
  {
    name: '[5] 기타 지방 + 아니오 → 안내 없음',
    form: mkForm({ birthDate: '1995-06-01', region: 'other_local', overconcentration: 'no' }),
    expect: (r) => [r.overall === 'good' && !hasAlert(r, '과밀억제권역입니다') && !hasAlert(r, '맞지 않습니다'), r.alerts.join('|')],
  },

  // ---- 6. 업종 (대상 업종 목록) ----
  ...(['manufacturing', 'ict', 'restaurant', 'construction', 'beauty', 'logistics', 'facility', 'welfare', 'sports_arts', 'consulting', 'online_sales'] as const).map((ind) => ({
    name: `[6] ${ind} → 대상 업종, good`,
    form: mkForm({ industry: ind, birthDate: '1995-06-01' }),
    expect: (r: JudgementResult): [boolean, string] => [r.overall === 'good' && item(r, 'incomeTax') === 'good', `overall=${r.overall}`],
  })),
  ...(['cafe_bar', 'medical', 'hagwon', 'lodging', 'personal', 'game_room', 'licensed_pro', 'farming'] as const).map((ind) => ({
    name: `[6] ${ind} → 목록에 없는 업종, 감면 불가`,
    form: mkForm({ industry: ind, birthDate: '1995-06-01' }),
    expect: (r: JudgementResult): [boolean, string] => [r.overall === 'bad' && tax(r) === 'bad' && item(r, 'incomeTax') === 'bad', `overall=${r.overall} tax=${tax(r)}`],
  })),
  {
    name: '[6] 도소매 → 주의 + 통신판매업만 ★확인',
    form: mkForm({ industry: 'wholesale_retail', birthDate: '1995-06-01' }),
    expect: (r) => [item(r, 'incomeTax') === 'caution' && tax(r) === 'caution' && hasAlert(r, '통신판매업'), `income=${item(r, 'incomeTax')}`],
  },
  {
    name: '[6] 전문서비스 → 주의 + 전문직 제외 ★확인',
    form: mkForm({ industry: 'professional', birthDate: '1995-06-01' }),
    expect: (r) => [item(r, 'incomeTax') === 'caution' && hasAlert(r, '세무사'), `income=${item(r, 'incomeTax')}`],
  },
  {
    name: '[6] 기타 → 주의 + 업종 확인 필요',
    form: mkForm({ industry: 'etc', birthDate: '1995-06-01' }),
    expect: (r) => [item(r, 'incomeTax') === 'caution' && hasAlert(r, '업종 확인 필요'), `income=${item(r, 'incomeTax')}`],
  },
  {
    name: '[6] 업종 빈칸 → 주의 + 업종 확인 필요',
    form: mkForm({ industry: '', birthDate: '1995-06-01' }),
    expect: (r) => [r.overall === 'caution' && hasAlert(r, '업종 확인 필요'), `overall=${r.overall}`],
  },
  {
    name: '[6] 모르는 업종 값(건설업) → 죽지 않고 good 아님',
    form: mkForm({ industry: '건설업' as FormData['industry'], birthDate: '1995-06-01' }),
    expect: (r) => [r.overall === 'caution' && hasAlert(r, '업종 확인 필요') && r.frameworks[0].checkPoints.some((c) => c.includes('업종 확인 필요')), `overall=${r.overall}`],
  },
  {
    name: '[6] 금융·보험 → 불가 + 핀테크 예외 ★확인',
    form: mkForm({ industry: 'finance_insurance', birthDate: '1995-06-01' }),
    expect: (r) => [tax(r) === 'bad' && r.overall === 'bad' && hasAlert(r, '정보통신을 활용한 금융서비스'), `tax=${tax(r)}`],
  },
  {
    name: '[6] 부동산 → 지방세도 불가',
    form: mkForm({ industry: 'real_estate', birthDate: '1995-06-01' }),
    expect: (r) => [item(r, 'acquisitionTax') === 'bad' && item(r, 'propertyTax') === 'bad' && r.savingsLevel.level === 'D', `acq=${item(r, 'acquisitionTax')}`],
  },

  // ---- 8. 폐업 후 동종 재개업 ----
  {
    name: '[8] 동종 재개업 → 조특법 불가, 창업지원법은 3년 규칙(불가로 단정 안 함)',
    form: mkForm({ startupForm: 'reopen_same', birthDate: '1995-06-01' }),
    expect: (r) => [
      tax(r) === 'bad' && item(r, 'incomeTax') === 'bad' && r.overall === 'bad' && r.frameworks[1].verdict !== 'bad' && r.frameworks[1].risks.some((x) => x.includes('3년')),
      `tax=${tax(r)} startup=${r.frameworks[1].verdict}`,
    ],
  },

  // ---- 9. 과세연도 · '약 0년' ----
  {
    name: '[9] 옛 365.25일 계산의 "약 0년 남음" 사례 → 과세연도로 끝(불가)',
    form: mkForm({ startupForm: 'conversion', startupDate: '2025-01-01' }, { originalStartDate: '2021-07-01' }),
    expect: (r) => [
      r.lineage.hasTaxRemaining === false && r.lineage.taxRemainingYears === 0 && tax(r) === 'bad' && !r.frameworks[0].risks.some((x) => x.includes('약 0년')),
      `remain=${r.lineage.taxRemainingYears} tax=${tax(r)} risks=${r.frameworks[0].risks.join('|')}`,
    ],
  },
  {
    name: '[9] 법인전환 · 기존 2022 개시 → 올해가 마지막 과세연도(주의, 1개 남음)',
    form: mkForm({ startupForm: 'conversion', startupDate: '2025-01-01' }, { originalStartDate: '2022-03-01' }),
    expect: (r) => [r.lineage.taxRemainingYears === 1 && tax(r) !== 'good' && formatTaxRemaining(r.lineage).includes('마지막'), `remain=${r.lineage.taxRemainingYears}`],
  },
  {
    name: '[9] 업력 7년 경계: 7번째 창업기념일 당일은 이내',
    form: mkForm({ startupDate: '2019-06-24' }),
    expect: (r) => [r.lineage.within7Years === true, `age=${r.lineage.businessAgeYears}`],
  },
  {
    name: '[9] 업력 7년 경계: 기념일 다음 날(하루 더 된 창업)은 초과',
    form: mkForm({ startupDate: '2019-06-23' }),
    expect: (r) => [r.lineage.within7Years === false, `age=${r.lineage.businessAgeYears}`],
  },

  // ---- 10. 예시 날짜 · 빈 날짜 · 잘못된 날짜 · 예비창업 ----
  {
    name: '[10] 예시 날짜 그대로(1980-01-01 · 2020-01-01) → 입력해야 판정 · good 아님',
    form: withoutPlaceholders(mkForm({ birthDate: PLACEHOLDER_BIRTH, startupDate: PLACEHOLDER_STARTUP })),
    expect: (r) => [r.notice === NOTICE_MISSING_DATES && r.oneLineConclusion === NOTICE_MISSING_DATES && r.overall !== 'good' && r.savingsLevel.level !== 'A', `overall=${r.overall} notice=${r.notice}`],
  },
  {
    name: '[10] 생년월일만 예시 → 입력해야 판정',
    form: withoutPlaceholders(mkForm({ birthDate: PLACEHOLDER_BIRTH, startupDate: '2024-01-01' })),
    expect: (r) => [r.notice === NOTICE_MISSING_DATES && r.overall !== 'good', `overall=${r.overall}`],
  },
  {
    // D-215: 예시 날짜 비교는 예전에 저장된 폼만 — 지금 폼에서 고른 1980-01-01 · 2020-01-01 은 진짜 날짜라 판정한다
    name: '[10] D-215 지금 폼의 1980-01-01 · 2020-01-01 → 판정함(입력해야 판정 아님)',
    form: openSavedForm({ ...mkForm({ birthDate: PLACEHOLDER_BIRTH, startupDate: PLACEHOLDER_STARTUP }), placeholdersCleared: true }),
    expect: (r) => [r.notice !== NOTICE_MISSING_DATES, `notice=${r.notice}`],
  },
  {
    name: '[10] D-215 예전에 저장된 폼(표시 없음)의 예시 날짜 → 한 번 빈 칸 → 입력해야 판정',
    form: openSavedForm(mkForm({ birthDate: PLACEHOLDER_BIRTH, startupDate: PLACEHOLDER_STARTUP })),
    expect: (r) => [r.notice === NOTICE_MISSING_DATES, `notice=${r.notice}`],
  },
  {
    name: '[10] 빈 폼 → 죽지 않고 입력해야 판정 · good 아님',
    form: { ...EMPTY_FORM, checkItems: { ...NO_CHECK }, advanced: { ...EMPTY_ADV } },
    expect: (r) => [r.notice === NOTICE_MISSING_DATES && r.overall !== 'good', `overall=${r.overall}`],
  },
  {
    name: '[10] 날짜 비움 + 나머지 좋은 조건 → good 아님(A 아님)',
    form: mkForm({ birthDate: '', startupDate: '' }),
    expect: (r) => [r.overall === 'conditional' && r.savingsLevel.level !== 'A', `overall=${r.overall} level=${r.savingsLevel.level}`],
  },
  {
    name: '[10] 없는 날짜(2023-02-30) → 입력해야 판정',
    form: mkForm({ startupDate: '2023-02-30', birthDate: '1995-06-01' }),
    expect: (r) => [r.notice === NOTICE_MISSING_DATES && r.overall !== 'good', `overall=${r.overall}`],
  },
  {
    name: '[10] 생년월일이 창업일보다 늦음 → 날짜 확인 안내',
    form: mkForm({ startupDate: '2024-01-01', birthDate: '2025-01-01' }),
    expect: (r) => [r.notice === NOTICE_DATE_ORDER && r.overall !== 'good', `notice=${r.notice}`],
  },
  {
    name: '[10] 창업일이 아직 안 옴 → 예비창업 — 창업 후 판정',
    form: mkForm({ startupDate: '2026-08-01', birthDate: '1995-06-01' }),
    expect: (r) => [r.notice === NOTICE_PRE_STARTUP && r.oneLineConclusion.includes('예비창업 — 창업 후 판정') && r.overall !== 'good', `overall=${r.overall}`],
  },
  {
    name: '[10] 창업일 = 오늘 → 예비창업 아님',
    form: mkForm({ startupDate: '2026-06-24', birthDate: '1995-06-01' }),
    expect: (r) => [r.notice === null, `notice=${r.notice}`],
  },

  // ---- 11. 지방세 · 과밀 ----
  {
    name: '[11] 과밀 → 취득세·재산세 불가 + 지특법 ★확인',
    form: mkForm({ birthDate: '1995-06-01', region: 'gyeonggi_incheon', overconcentration: 'yes' }),
    expect: (r) => [item(r, 'acquisitionTax') === 'bad' && item(r, 'propertyTax') === 'bad' && r.frameworks[2].verdict === 'bad' && hasAlert(r, '지특법'), `acq=${item(r, 'acquisitionTax')} prop=${item(r, 'propertyTax')}`],
  },
  {
    name: '[11] 과밀 모름 → 재산세 조건부(good 아님)',
    form: mkForm({ birthDate: '1995-06-01', region: 'gyeonggi_incheon', overconcentration: 'unknown' }),
    expect: (r) => [item(r, 'propertyTax') === 'conditional', `prop=${item(r, 'propertyTax')}`],
  },

  // ---- 13. 2026년 이후 창업 ----
  {
    // D-318 예전에는 2026 이후 창업을 '개정 규정 확인 필요' 로 막아 종합 '주의' 였다 — 이제 개정 표(지방 · 청년 100%)로 본다
    name: '[13] 2026-01-01 창업 · 지방 · 청년 → 개정 표 100% · good(막지 않음)',
    form: mkForm({ startupDate: '2026-01-01', birthDate: '1995-06-01' }),
    expect: (r) => [r.overall === 'good' && tax(r) === 'good' && rate(r) === 100 && !r.alerts.includes(REVISED_RULE_ALERT) && !r.frameworks[0].risks.includes(REVISED_RULE_ALERT), `overall=${r.overall} rate=${rate(r)}`],
  },
  {
    name: '[13] 2025-12-31 창업 → 개정 안내 없음 · good',
    form: mkForm({ startupDate: '2025-12-31', birthDate: '1995-06-01' }),
    expect: (r) => [r.overall === 'good' && !r.alerts.includes(REVISED_RULE_ALERT), `overall=${r.overall}`],
  },

  // ---- 절세 A 는 종합 good 일 때만 ----
  {
    name: '절세 A: 깨끗한 청년·비과밀·제조 → A',
    form: mkForm({ birthDate: '1995-06-01' }),
    expect: (r) => [r.savingsLevel.level === 'A' && r.overall === 'good', `level=${r.savingsLevel.level}`],
  },
  {
    // D-318 2026 창업 · 경기 과밀 밖 · 인구감소지역 모름 → 주의라 절세 A 아님
    name: '절세 A 금지: 2026 창업 · 경기 과밀 밖 · 인구감소지역 모름(종합 주의)',
    form: mkForm({ birthDate: '1995-06-01', startupDate: '2026-02-01', region: 'gyeonggi_incheon', overconcentration: 'no' }),
    expect: (r) => [r.savingsLevel.level !== 'A', `level=${r.savingsLevel.level}`],
  },
  // ---- D-225 지방세 창업감면은 창업 후 4년 안 취득만 — 업력을 보지 않아 오래된 업체도 '가능성 높음' 이었다 ----
  {
    name: '[D-225] 2015년 창업 · 비과밀 · 제조 → 취득세 good 아님 · 재산세 bad(4년 + 감면 기간 지남)',
    form: mkForm({ startupDate: '2015-03-01', birthDate: '1980-06-01' }),
    expect: (r) => [item(r, 'acquisitionTax') !== 'good' && item(r, 'propertyTax') === 'bad' && r.coreItems.some((i) => i.reasons.some((x) => x.includes('창업 후 5년 안'))), `acq=${item(r, 'acquisitionTax')} prop=${item(r, 'propertyTax')}`],
  },
  {
    name: '[D-225] 2021년 창업(5년 남짓) → 취득세 · 재산세 모두 good 아님(주의) · 까닭에 산 날 확인',
    form: mkForm({ startupDate: '2021-03-01', birthDate: '1980-06-01' }),
    expect: (r) => [item(r, 'acquisitionTax') === 'caution' && item(r, 'propertyTax') === 'caution', `acq=${item(r, 'acquisitionTax')} prop=${item(r, 'propertyTax')}`],
  },
  {
    name: '[D-225] 2024년 창업(2년 남짓) → 업력으로는 내리지 않음(취득세 · 재산세 good 그대로)',
    form: mkForm({ startupDate: '2024-01-01', birthDate: '1980-06-01' }),
    expect: (r) => [item(r, 'acquisitionTax') === 'good' && item(r, 'propertyTax') === 'good', `acq=${item(r, 'acquisitionTax')} prop=${item(r, 'propertyTax')}`],
  },
  {
    name: '요약문: ★ 세무사 확인 필요 건수가 들어간다',
    form: mkForm({ industry: 'wholesale_retail', birthDate: '1995-06-01' }),
    expect: (r) => [buildSummaryText(r).includes(`★ 세무사 확인 필요 ${r.alerts.length}건`), buildSummaryText(r)],
  },
]

const caseFails: string[] = []
for (const c of CASES) {
  checks++
  try {
    const r = judge(c.form, c.base ?? BASE)
    const [ok, detail] = c.expect(r)
    if (!ok) caseFails.push(`${c.name} → ${detail}`)
    // 회귀 케이스도 구조 불변식은 지킨다 (기준일이 다른 사례는 잔여 계산식 검사를 건너뛴다)
    if (!c.base) checkStructure(c.form, r)
  } catch (e) {
    caseFails.push(`${c.name} → 예외: ${e}`)
  }
}

// ---------------------------------------------------------------------------
// (F) 날짜 유틸 — 시간대와 무관 (TZ=UTC · TZ=Asia/Seoul 둘 다)
// ---------------------------------------------------------------------------
function unit(cond: boolean, name: string, detail = '') {
  checks++
  if (!cond) caseFails.push(`${name} → ${detail}`)
}
{
  const d = parseLocalDate('2024-01-01')
  unit(d !== null && d.getFullYear() === 2024 && d.getMonth() === 0 && d.getDate() === 1, '[12] 날짜는 로컬 달력으로 읽는다', String(d))
  for (const s of ['2024-01-01', '2024-02-29', '1992-02-29', '2026-12-31', '2000-06-15']) {
    const p = parseLocalDate(s)
    unit(p !== null && formatDate(p) === s, `[12] 읽고 다시 쓰면 같은 날짜 ${s}`, String(p))
  }
  for (const bad of ['', '2023-02-29', '2024-13-01', '2024-00-10', '2024-1-1', 'abc', '2024-04-31']) {
    unit(parseLocalDate(bad) === null, `[12] 잘못된 날짜는 null (${bad || '빈칸'})`)
  }
  unit(calcAge('1992-02-29', new Date(2027, 1, 28)) === 34, '[1] 2/29생 평년 2/28 = 34')
  unit(calcAge('1992-02-29', new Date(2027, 2, 1)) === 35, '[1] 2/29생 평년 3/1 = 35')
  unit(calcAge('1992-02-29', new Date(2028, 1, 29)) === 36, '[1] 2/29생 윤년 2/29 = 36')
  unit(calcAge('1990-06-02', new Date(2025, 5, 1)) === 34, '[1] 35번째 생일 하루 전 = 34')
  unit(calcAge('1980-01-01', new Date(2026, 0, 1, 0, 5)) === 46, '[12] 자정 직후도 그날 나이', String(calcAge('1980-01-01', new Date(2026, 0, 1, 0, 5))))
  unit(calcAge('2024-02-30', BASE) === null, '[12] 없는 생일은 나이 없음')
  const y7 = calendarYearsBetween('2019-06-24', BASE)
  unit(y7 === 7, '[9] 7번째 기념일 = 정확히 7년', String(y7))
  unit(calendarYearsBetween('2026-06-25', BASE) === null, '[9] 앞으로의 날짜는 업력 없음')
  unit(formatAge(0.999) === '0년 11개월', '[9] 업력 표시는 12개월이 되지 않는다', formatAge(0.999))
  const lastText = formatTaxRemaining({ taxLastYear: 2026, taxRemainingYears: 1 })
  unit(!/(^|\D)0(개|년)/.test(lastText) && lastText.includes('마지막'), '[9] 마지막 과세연도 글에 "0개·0년" 없음', lastText)
  unit(formatTaxRemaining({ taxLastYear: 2025, taxRemainingYears: 0 }).includes('끝남'), '[9] 끝난 과세연도 글')
}

// ---------------------------------------------------------------------------
// 리포트
// ---------------------------------------------------------------------------
console.log('='.repeat(70))
console.log('창업감면 판정기 셀프테스트')
console.log('='.repeat(70))
console.log(`조합 실행       : ${total.toLocaleString()} 건`)
console.log(`나이무관 속성   : ${ageIndepChecked} 건`)
console.log(`단조성 속성     : ${monoChecked} 건`)
console.log(`청년 단조성     : ${youthMonoChecked} 건`)
console.log(`업종 목록       : ${industryChecked} 건`)
console.log(`회귀 케이스     : ${CASES.length} 건`)
console.log(`총 검증(assert) : ${checks.toLocaleString()} 건`)
console.log('-'.repeat(70))

if (caseFails.length) {
  console.log(`\n❌ 회귀 케이스 실패 ${caseFails.length}건:`)
  caseFails.forEach((x) => console.log('  - ' + x))
}

if (failures.length) {
  // 규칙별 집계
  const byRule = new Map<string, Failure[]>()
  for (const f of failures) {
    if (!byRule.has(f.rule)) byRule.set(f.rule, [])
    byRule.get(f.rule)!.push(f)
  }
  console.log(`\n❌ 불변식 위반 ${failures.length.toLocaleString()}건 (규칙 ${byRule.size}종):`)
  for (const [rule, list] of [...byRule.entries()].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`\n  [${rule}] ${list.length}건`)
    list.slice(0, 3).forEach((x) => console.log(`    · ${x.detail}\n      ${x.form}`))
    if (list.length > 3) console.log(`    ... 외 ${list.length - 3}건`)
  }
} else if (!caseFails.length) {
  console.log('\n✅ 모든 검증 통과 — 실패 0건')
}

console.log('='.repeat(70))
const failedTotal = failures.length + caseFails.length
console.log(`\nstartup-tax: ${(checks - failedTotal).toLocaleString()} passed, ${failedTotal} failed`)
process.exit(failedTotal > 0 ? 1 : 0)
