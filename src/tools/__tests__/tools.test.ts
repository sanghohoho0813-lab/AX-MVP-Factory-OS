/**
 * 도구함 이식 계약 테스트 (D-88)
 *  - 정책자금 진단 엔진: 샘플·기본·손으로 만든 프로필 8벌의 판정이 원본 규칙대로 나오는지 (특성 고정)
 *  - 영업 도구 표: 개수·순서·함수 결과
 *  - 도구 결과 저장 규약: normalize · withToolResult · 발행 표시 · 지우기
 *  - 크레탑 미팅 포인트: 문턱값 규칙
 * 실행: npm run test:tools
 */

import { kosmeCases } from './kosmeCases'
import { semasCases } from './semasCases'
import { buildAgenda, contentAgenda } from '../../services/upcomingAgenda'
import { DEFAULT_INPUT, SAMPLE_INPUT, runDiagnosis } from '../policyFunding/diagnosis'
import { subjectMismatch } from '../shared/toolSubject'
import { chunkFate, chunkUrlOf, isStaleChunkError, reloadOnceForNewVersion, shouldReloadForPreloadError } from '../../lib/staleChunk'
import { isQuotaError } from '../../storage/storageFull'
import { brandSync, retint, themeHtml } from '../shared/brandHex'
import { cleanLabelText, selectCaptionText, symbolButtonName } from '../../lib/a11yAutoLabel'
import { customerPrivacyText } from '../../services/customerPrivacyText'
import { loadStartupTaxForm, saveStartupTaxForm, startupTaxKey, STARTUP_TAX_STORAGE_KEY } from '../startupTax/lib/formStore'
import { moduleForPath, moduleMatchLength, screenTitleForPath } from '../../config/moduleRegistry'
import { changeColor, CRETOP_C, TREND_COMMENT_TONE } from '../cretop/lib/tones'
import { mapHref as labHref } from '../labcare/orig/nav'
import { sharedToolKey } from '../shared/toolStorage'
import { osCompanyDefaults } from '../employment/orig/store'
import { mapHref as pfHref } from '../policyFunding/orig/nav'
import { buildCustomerFromDiagnosis, customerFromRow, getStoredCustomerById, reportCustomerFor, resetPolicyStoreForTest, saveCustomer, todayStr } from '../policyFunding/orig/storage'
import { aiReasoning, oneLineConclusion, todayTasks } from '../policyFunding/coach'
import { assessHeadlineFor, buildProfile, inferIndustryCategory } from '../policyFunding/engine/knowledgeEngine'
import { blockerApplies, hardBlockers, screenIndustry, smallBizStatus } from '../policyFunding/engine/eligibility'
import { REPORT_DISCLAIMER } from '../policyFunding/report'
import type { DiagnosisInput } from '../policyFunding/types'
import {
  ACTUAL_BUSINESS_OPTIONS,
  BONUS_ITEM_OPTIONS,
  BUSINESS_TYPES,
  CEO_AGE_OPTIONS,
  CREDIT_BAND_OPTIONS,
  CREDIT_OPTIONS,
  CUSTOMER_STAGES,
  DEBT_RELIEF_OPTIONS,
  EMPLOYEE_OPTIONS,
  EXISTING_DEBT_LEVEL_OPTIONS,
  FACILITY_USE_OPTIONS,
  FUNDING_SIZE_OPTIONS,
  HIRING_PLAN_OPTIONS,
  LAST_YEAR_REVENUE_OPTIONS,
  NET_PROFIT_OPTIONS,
  PLAN_CHECKLIST_ITEMS,
  PURPOSE_OPTIONS,
  REVENUE_OPTIONS,
  SECOND_FINANCE_OPTIONS,
  STRENGTH_OPTIONS,
  YEARS_OPTIONS,
  YES_NO_UNKNOWN_OPTIONS,
  likelihoodOf,
  lowerLikelihood,
} from '../policyFunding/types'
import {
  CRETOP_WEAPONS,
  CUST_FLAGS,
  HOLD_REASONS,
  MEETING_THEMES,
  STRATEGY_LIBRARY,
  buildDefaultPackages,
  buildLeadPlan,
  buildMeetingPlan,
  deriveInterests,
  detectTheme,
  financeSignal,
  parseMemo,
  recommendedStrategiesFor,
  scoreBand,
  scoreLead,
} from '../salesKit/lib/salesData.js'
import { buildCretopMeetingPoints, cretopGradeIsLow } from '../cretop/lib/meetingPoints'
import { buildCretopParsedForUi, extractCretopCore } from '../cretop/engine/index.js'
import { normalizeClientOps, safeOpenPath, withDocument, withToolResult, withToolResultPublished, withoutToolResult, TOOL_RESULT_LIMIT, TOOL_DEADLINE_LIMIT } from '../../services/clientOpsService'
import { latestToolResult, toolResultGroups, withToolResultDeadline } from '../../services/toolResultGroups'
import { findOrgForClient, orgGapsFromClient, orgInputFromClient } from '../../services/axClientLink'
import type { Organization } from '../../types/domain'
import { buildClientSchedule, SCHEDULE_KIND_LABEL } from '../../services/clientOpsSchedule'
import { roundDeadlines } from '../employment/lib/toolDeadlines'
import { changeDeadlines, surveyDeadlineDate } from '../labcare/lib/toolDeadlines'
import { TOOL_ORIGINS } from '../../config/toolOrigins'
import { sectionAccent, TOOLS, liveTools, plannedTools, reviewTools, searchTools, toolOf, toolsNeeding } from '../../config/toolRegistry'
import { missingDocsForTools, missingDocsText, missingReason, toolReadiness } from '../../services/toolReadiness'
import { ageOf, businessTypeOf, clientFacts, employeeCountOf, industryValueOf, prefilledText, yearsInBusiness } from '../shared/clientPrefill'
import { buildToolPublishInput, isToolResultPublished } from '../../services/toolPublish'
import { listUpdates, publishUpdate } from '../../services/customerBridgeService'
import { summarizeModule } from '../shared/ModuleDashboard'
import { accessLabel, canUse, defaultAccess, trialDaysLeft, trialEndDate, trialExpired, TRIAL_DAYS } from '../../services/moduleAccess'
import { daysSinceContact, emptyConsult, isOpenStage, isStage, summarizeConsults } from '../policyFunding/lib/consultRecord'
import { buildReportModel } from '../policyFunding/report'
import { PIPE6, SALES_STAGES, conversionRate, funnelOf, normalizeSalesStage, pipe6Of } from '../salesKit/lib/pipeline'
import { accountsCsv, emptyAccount, followUpOf, summarizeAccounts } from '../salesKit/lib/salesAccounts'
import { CONTENT_SEEDS, benchmarkTitles, channelTexts } from '../salesKit/lib/contentSeeds'
import type { Customer } from '../policyFunding/types'
import { listRows, saveRow, deleteRow, replaceRows, rowData } from '../../services/moduleData'
import { judge } from '../startupTax/lib/judgement'
import { EMPTY_FORM } from '../startupTax/lib/formDefaults'

let passed = 0
let failed = 0
function check(name: string, cond: boolean, detail?: string): void {
  if (cond) passed += 1
  else {
    failed += 1
    console.error(`FAIL: ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

/* ---- 1. 정책자금 진단 — 특성 고정 ---- */
{
  const r = runDiagnosis(SAMPLE_INPUT)
  check('정책자금: 샘플(제조·특허·시설자금) 1순위는 기술보증기금 또는 중진공', /기술보증기금|중소벤처기업진흥공단/.test(r.topAgency), r.topAgency)
  check('정책자금: 추천 기관은 정확히 3곳', r.agencies.length === 3)
  check('정책자금: 순위가 점수 내림차순', r.agencies.every((a, i, arr) => i === 0 || arr[i - 1].score >= a.score))
  check('정책자금: 종합 점수 42~96 사이', r.overallScore >= 42 && r.overallScore <= 96, String(r.overallScore))
  check('정책자금: 진행 가능성은 점수로 정해진다', r.likelihoodLevel === likelihoodOf(r.overallScore))
  check('정책자금: 필수 서류 8종', r.documents.length === 8, String(r.documents.length))
  check('정책자금: 로드맵이 있고 단계가 있다', !!r.roadmap && r.roadmap.steps.length >= 6)
  check('정책자금: 세부 트랙 후보에 R&D 또는 스마트공장이 든다', (r.specialTracks ?? []).some((t) => /R&D|스마트공장|혁신성장/.test(t.name)), (r.specialTracks ?? []).map((t) => t.name).join())
  check('정책자금: 사업계획 완성도는 100점 만점 9개 항목', !!r.planScore && r.planScore.dimensions.length === 9 && r.planScore.dimensions.reduce((s, d) => s + d.max, 0) === 100)
  check('정책자금: 한 줄 결론에 1순위 기관이 들어간다', oneLineConclusion(r).includes(r.topAgency))
  check('정책자금: 오늘 할 일은 최대 5개', todayTasks(SAMPLE_INPUT, r).length <= 5 && todayTasks(SAMPLE_INPUT, r).length >= 3)
  check('정책자금: 절대 약속 금지 문구가 있다', r.coachInsight.neverPromise.length > 0)
  check('정책자금: 면책 문구는 승인 보장을 부정한다', /보장/.test(REPORT_DISCLAIMER))

  const d = runDiagnosis(DEFAULT_INPUT)
  check('정책자금: 기본값도 오류 없이 3곳 추천', d.agencies.length === 3)

  const mk = (patch: Partial<DiagnosisInput>): DiagnosisInput => ({ ...DEFAULT_INPUT, ...patch })
  const lowCreditFood = runDiagnosis(mk({ industry: '치킨집', businessType: '개인사업자', years: '1~3년', revenue: '1억 미만', employees: '1~4명', credit: '낮음', purpose: '저신용자금', strengths: ['없음'] }))
  check('정책자금: 저신용 음식점은 미소금융·지역신보·소진공 계열이 1순위', /미소금융|지역신용보증재단|소상공인시장진흥공단/.test(lowCreditFood.topAgency), lowCreditFood.topAgency)
  check('정책자금: 저신용 음식점 1순위에 신보는 없다', !lowCreditFood.agencies.some((a) => a.rank === 1 && a.name === '신용보증기금'))

  const bigCorp = runDiagnosis(mk({ industry: '자동차부품 제조', businessType: '법인사업자', years: '7년 이상', revenue: '30억 이상', employees: '10명 이상', credit: '우수', purpose: '운전자금', strengths: ['제조업', '고용증가'] }))
  check('정책자금: 매출 30억 우수신용 법인은 신보가 TOP3 에 든다', bigCorp.agencies.some((a) => a.name === '신용보증기금'), bigCorp.agencies.map((a) => a.name).join())

  const tiny = runDiagnosis(mk({ industry: '온라인 소매', revenue: '1억 미만', credit: '보통', purpose: '운전자금', strengths: ['없음'] }))
  check('정책자금: 매출 1억 미만이면 신보는 후순위(−45)', !tiny.agencies.slice(0, 2).some((a) => a.name === '신용보증기금'), tiny.agencies.map((a) => `${a.name}${a.score}`).join())

  const arrears = runDiagnosis(mk({ taxArrears: '있음', insuranceArrears: '있음' }))
  check('정책자금: 체납이 있으면 로드맵 0일차가 완납 정리', !!arrears.roadmap && /체납/.test(arrears.roadmap.steps[0].task), arrears.roadmap?.steps[0].task)
  // D-136: 예전엔 >= 라서 체납을 무시해도(같은 점수) 통과했다 — 이제 반드시 더 높아야 한다
  check('정책자금: 체납이 있으면 리스크 점수가 기본보다 높다', (arrears.risk?.score ?? 0) > (d.risk?.score ?? 0), `${arrears.risk?.score} vs ${d.risk?.score}`)

  const youth = runDiagnosis(mk({ industry: 'IT 플랫폼', years: '1년 미만', ceoAge: '만 39세 이하', purpose: '창업자금', strengths: ['청년대표'] }))
  check('정책자금: 청년 창업은 청년창업 트랙이 잡힌다', (youth.specialTracks ?? []).some((t) => /청년/.test(t.name)), (youth.specialTracks ?? []).map((t) => t.name).join())

  const exporter = runDiagnosis(mk({ industry: '전자부품 제조', businessType: '법인사업자', years: '3~7년', revenue: '10~30억', strengths: ['제조업', '수출'], purpose: '시설자금' }))
  check('정책자금: 수출 제조는 수출 트랙 또는 업셀에 수출바우처', (exporter.specialTracks ?? []).some((t) => /수출/.test(t.name)) || exporter.upsells.some((u) => /수출/.test(u.title)))

  const inventory = runDiagnosis(mk({ industry: '생활용품 도소매', purpose: '운전자금', workingCapitalUse: '재고매입', strengths: ['없음'] }))
  check('정책자금: 재고매입 도소매도 3곳 추천·서류·로드맵이 나온다', inventory.agencies.length === 3 && inventory.documents.length > 0 && !!inventory.roadmap)

  check('정책자금: 같은 입력이면 같은 결과(결정적)', JSON.stringify(runDiagnosis(SAMPLE_INPUT)) === JSON.stringify(r))
  check('정책자금: 고객 단계 12개', CUSTOMER_STAGES.length === 12, String(CUSTOMER_STAGES.length))
  check('정책자금: 사업계획 체크리스트 10개', PLAN_CHECKLIST_ITEMS.length === 10)
}

/* ---- 1-1. D-136 정책자금 — 첫 줄 판정이 틀리면 큰일 ---- */
{
  const mk = (base: DiagnosisInput, patch: Partial<DiagnosisInput>): DiagnosisInput => ({ ...base, ...patch })
  const rank = (l: string | undefined) => (l === '높음' ? 2 : l === '보통' ? 1 : 0)
  const r0 = runDiagnosis(SAMPLE_INPUT)

  // 나쁜 사실: 칸 → 값별 심한 정도 (0 = 나쁘지 않음)
  const SEV: Record<string, Record<string, number>> = {
    taxArrears: { 있음: 1 },
    insuranceArrears: { 있음: 1 },
    debtRelief: { 신용회복: 1, 회생: 2, 파산: 3 },
    creditBand: { '600점대': 1, '600점 미만': 2 },
    credit: { 낮음: 1 },
    recentDelinquency: { 있음: 1 },
    secondFinance: { '일부 있음': 1, 많음: 2 },
    existingDebtLevel: { '매출 대비 높음': 1, '매출 초과': 2 },
    netProfit: { 적자: 1 },
    debtRatioStatus: { 높음: 1 },
    interestCoverage: { 낮음: 1 },
  }
  const sevOf = (k: string, v: unknown) => SEV[k][String(v)] ?? 0
  // 지금 값보다 같거나 더 나쁜 값으로만 켠다
  const flipsOf = (x: DiagnosisInput): { label: string; next: DiagnosisInput }[] => {
    const out: { label: string; next: DiagnosisInput }[] = []
    for (const k of Object.keys(SEV)) {
      const cur = sevOf(k, (x as unknown as Record<string, unknown>)[k])
      for (const v of Object.keys(SEV[k])) {
        if (SEV[k][v] > 0 && SEV[k][v] >= cur && v !== (x as unknown as Record<string, unknown>)[k]) out.push({ label: `${k}=${v}`, next: { ...x, [k]: v } })
      }
    }
    return out
  }

  // 1) 나쁜 사실을 켜면 첫 줄 점수·가능성이 절대 오르지 않는다 (전체 진단으로, 기본값·샘플에서)
  for (const [name, base] of [['기본값', DEFAULT_INPUT], ['샘플', SAMPLE_INPUT]] as const) {
    const b = runDiagnosis(base)
    const bad = flipsOf(base).filter((f) => {
      const a = runDiagnosis(f.next)
      return a.overallScore > b.overallScore || rank(a.likelihoodLevel) > rank(b.likelihoodLevel)
    })
    check(`정책자금 D-136: ${name}에서 나쁜 사실 하나를 켜도 첫 줄이 오르지 않는다`, bad.length === 0, bad.map((f) => f.label).join())
  }

  // 2) 최악 → 낮음
  const WORST: DiagnosisInput = mk(SAMPLE_INPUT, { credit: '낮음', creditBand: '600점 미만', recentDelinquency: '있음', debtRelief: '파산', taxArrears: '있음', insuranceArrears: '있음', existingDebtLevel: '매출 초과', secondFinance: '많음', netProfit: '적자', debtRatioStatus: '높음', interestCoverage: '낮음' })
  const worst = runDiagnosis(WORST)
  check('정책자금 D-136: 최악 프로필은 낮음', worst.likelihoodLevel === '낮음', `${worst.likelihoodLevel} ${worst.overallScore}`)
  check('정책자금 D-136: 최악 프로필 리스크는 매우 높음', worst.risk?.level === '매우 높음', worst.risk?.level)
  const worstNoArrears = runDiagnosis(mk(WORST, { taxArrears: '없음', insuranceArrears: '없음' }))
  check('정책자금 D-136: 체납이 없어도 파산·600점 미만·연체면 낮음', worstNoArrears.likelihoodLevel === '낮음', `${worstNoArrears.likelihoodLevel} ${worstNoArrears.overallScore}`)
  check('정책자금 D-136: 예전처럼 나쁜 사실이 샘플보다 점수를 올리지 않는다', worst.overallScore < runDiagnosis(SAMPLE_INPUT).overallScore)

  // 3) 체납 → 낮음 · 결론 · 오늘 할 일 · 다음 할 일
  for (const [label, patch] of [['국세/지방세', { taxArrears: '있음' }], ['4대보험', { insuranceArrears: '있음' }]] as const) {
    const r = runDiagnosis(mk(SAMPLE_INPUT, patch as Partial<DiagnosisInput>))
    const concl = oneLineConclusion(r)
    const tasks = todayTasks(SAMPLE_INPUT, r)
    check(`정책자금 D-136: ${label} 체납 → 가능성 낮음`, r.likelihoodLevel === '낮음' && r.overallScore < 50, `${r.likelihoodLevel} ${r.overallScore}`)
    check(`정책자금 D-136: ${label} 체납 → 이유에 "체납 해소 전에는 대부분 기관 접수 불가"`, (r.headline?.reasons[0] ?? '').includes('체납 해소 전에는 대부분 기관 접수 불가'), r.headline?.reasons[0])
    check(`정책자금 D-136: ${label} 체납 → 결론은 체납부터 (기관 검토 권유 아님)`, /체납/.test(concl) && !concl.includes('가장 유리') && !concl.includes(r.topAgency), concl)
    check(`정책자금 D-136: ${label} 체납 → 오늘 할 일에 체납 해소·완납증명`, tasks.some((t) => /체납/.test(t)) && tasks.some((t) => /완납증명/.test(t)) && !tasks.some((t) => t.includes(`${r.topAgency} 중심으로`)), tasks.join(' | '))
    check(`정책자금 D-136: ${label} 체납 → 다음 할 일이 1순위 기관 상담 예약이 아니다`, !r.nextAction.includes(r.topAgency) && !/예약/.test(r.nextAction) && /체납/.test(r.nextAction), r.nextAction)
    check(`정책자금 D-136: ${label} 체납 → 리스크 매우 높음 · 첫 위험이 체납`, r.risk?.level === '매우 높음' && /체납/.test(r.risk?.factors[0] ?? ''), `${r.risk?.level} ${r.risk?.factors[0]}`)
    check(`정책자금 D-136: ${label} 체납 → 트랙도 높음이 아니다`, (r.specialTracks ?? []).every((t) => t.level !== '높음'))
    check(`정책자금 D-136: ${label} 체납 → 고객 메시지가 "가능성 있어 보인다"고 하지 않는다`, !r.followUpMessage.includes('충분히 가능성'))
  }
  check('정책자금 D-136: JSON 의 막는 사실(hardBlockers)은 전부 입력 칸에 이어져 있다', hardBlockers().length >= 2 && hardBlockers().every((b) => blockerApplies(b, {}) !== null), hardBlockers().map((b) => b.condition).join())

  // 4) 파산 · 600점 미만 (신용 칸은 '보통') → 리스크 높음 이상, 저신용 말투
  for (const [label, patch] of [['파산', { debtRelief: '파산' }], ['회생', { debtRelief: '회생' }], ['600점 미만', { creditBand: '600점 미만' }]] as const) {
    for (const base of [DEFAULT_INPUT, SAMPLE_INPUT]) {
      const r = runDiagnosis(mk(base, { ...(patch as Partial<DiagnosisInput>), credit: '보통' }))
      check(`정책자금 D-136: ${label}(신용 보통) → 리스크 높음 이상`, r.risk?.level === '높음' || r.risk?.level === '매우 높음', `${r.risk?.level} ${r.risk?.score}`)
      check(`정책자금 D-136: ${label}(신용 보통) → 가능성 낮음`, r.likelihoodLevel === '낮음', `${r.likelihoodLevel} ${r.overallScore}`)
      check(`정책자금 D-136: ${label}(신용 보통) → 설명이 저신용 기준`, /저신용/.test(r.reasoning ?? '') && /신용|파산|회생/.test(r.nextAction), r.nextAction)
    }
  }

  // 5) 심층 답(부채비율·이자보상배수·기대출 매출 초과·적자)이 점수·리스크를 바꾼다
  for (const [label, patch] of [['부채비율 높음', { debtRatioStatus: '높음' }], ['이자보상배수 낮음', { interestCoverage: '낮음' }], ['기대출 매출 초과', { existingDebtLevel: '매출 초과' }], ['적자', { netProfit: '적자' }]] as const) {
    const b = runDiagnosis(SAMPLE_INPUT)
    const r = runDiagnosis(mk(SAMPLE_INPUT, patch as Partial<DiagnosisInput>))
    check(`정책자금 D-136: 심층 '${label}' → 첫 줄 점수가 내려간다`, r.overallScore < b.overallScore, `${b.overallScore} → ${r.overallScore}`)
    check(`정책자금 D-136: 심층 '${label}' → 리스크 점수가 오른다`, (r.risk?.score ?? 0) > (b.risk?.score ?? 0), `${b.risk?.score} → ${r.risk?.score}`)
  }

  // 6) 무작위 5,000건 (고정 씨앗) — 낮음에 닿고, 나쁜 사실 하나를 켜서 오르는 일이 없다
  let seed = 136
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = seed
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]
  const INDUSTRIES = ['', '자동차부품 제조', '치킨집', '카페', 'IT 플랫폼', '온라인 소매', '인테리어 시공', '헤어샵', '물류 운송', '생활용품 도소매', '식품 가공', '학원', '전자상거래', '부품 도소매']
  const randomInput = (): DiagnosisInput => ({
    ...DEFAULT_INPUT,
    companyName: pick(['', '가나(주)']),
    industry: pick(INDUSTRIES),
    businessType: pick(BUSINESS_TYPES),
    years: pick(YEARS_OPTIONS),
    revenue: pick(REVENUE_OPTIONS),
    employees: pick(EMPLOYEE_OPTIONS),
    credit: pick(CREDIT_OPTIONS),
    purpose: pick(PURPOSE_OPTIONS),
    strengths: STRENGTH_OPTIONS.filter(() => rnd() < 0.2),
    actualBusiness: pick(ACTUAL_BUSINESS_OPTIONS),
    ceoAge: pick(CEO_AGE_OPTIONS),
    lastYearRevenue: pick(LAST_YEAR_REVENUE_OPTIONS),
    revenueTrend3y: pick(['증가', '유지', '감소', '미확인'] as const),
    netProfit: pick(NET_PROFIT_OPTIONS),
    creditBand: pick(CREDIT_BAND_OPTIONS),
    recentDelinquency: pick(YES_NO_UNKNOWN_OPTIONS),
    debtRelief: pick(DEBT_RELIEF_OPTIONS),
    taxArrears: pick(YES_NO_UNKNOWN_OPTIONS),
    insuranceArrears: pick(YES_NO_UNKNOWN_OPTIONS),
    existingDebtLevel: pick(EXISTING_DEBT_LEVEL_OPTIONS),
    secondFinance: pick(SECOND_FINANCE_OPTIONS),
    fundingSize: pick(FUNDING_SIZE_OPTIONS),
    facilityUse: pick(FACILITY_USE_OPTIONS),
    hiringPlan: pick(HIRING_PLAN_OPTIONS),
    majorClients: pick(YES_NO_UNKNOWN_OPTIONS),
    bonusItems: BONUS_ITEM_OPTIONS.filter(() => rnd() < 0.1),
    debtRatioStatus: pick(['양호', '보통', '높음', '미확인'] as const),
    interestCoverage: pick(['양호', '보통', '낮음', '미확인'] as const),
  })
  const seen = { 낮음: 0, 보통: 0, 높음: 0 }
  const violations: string[] = []
  let outOfRange = 0
  for (let n = 0; n < 5000; n += 1) {
    const x = randomInput()
    const h = assessHeadlineFor(x)
    seen[h.level] += 1
    if (h.score < 5 || h.score > 96 || h.level !== likelihoodOf(h.score)) outOfRange += 1
    for (const f of flipsOf(x)) {
      const a = assessHeadlineFor(f.next)
      if (a.score > h.score || rank(a.level) > rank(h.level)) violations.push(`#${n} ${f.label} ${h.score}→${a.score}`)
    }
  }
  check('정책자금 D-136: 무작위 5,000건에서 낮음·보통·높음이 모두 나온다', seen.낮음 > 0 && seen.보통 > 0 && seen.높음 > 0, JSON.stringify(seen))
  check('정책자금 D-136: 무작위 5,000건 — 나쁜 사실 하나를 켜서 첫 줄이 오른 적 0번', violations.length === 0, violations.slice(0, 5).join(' / '))
  check('정책자금 D-136: 첫 줄 점수는 5~96, 가능성은 점수로 정해진다', outOfRange === 0, String(outOfRange))
  let mismatch = 0
  for (let n = 0; n < 150; n += 1) {
    const x = randomInput()
    const r = runDiagnosis(x)
    if (r.overallScore !== assessHeadlineFor(x).score || r.likelihoodLevel !== likelihoodOf(r.overallScore)) mismatch += 1
    // 파산·회생·600점 미만이면 리스크는 높음 이상
    if ((x.debtRelief === '파산' || x.debtRelief === '회생' || x.creditBand === '600점 미만') && !(r.risk?.level === '높음' || r.risk?.level === '매우 높음')) mismatch += 1
  }
  check('정책자금 D-136: 전체 진단의 첫 줄 = 가벼운 판정 (무작위 150건)', mismatch === 0, String(mismatch))

  // 7) 제외 업종은 절대 높음이 아니다
  for (const ind of ['유흥주점', '단란주점', '카지노 바', '사행성 게임장', '대부업', '대부중개업', '부동산 임대업', '부동산 매매업', '보험대리점']) {
    const levels = [DEFAULT_INPUT, SAMPLE_INPUT, WORST].map((b) => runDiagnosis(mk(b, { industry: ind, actualBusiness: '기타' })))
    check(`정책자금 D-136: 제외 업종 '${ind}' → 낮음 · 제외 업종 확인`, levels.every((r) => r.likelihoodLevel === '낮음' && r.headline?.blocked === '제외 업종' && /제외 업종/.test(r.headline?.reasons[0] ?? '')), levels.map((r) => r.likelihoodLevel).join())
    check(`정책자금 D-136: 제외 업종 '${ind}' → 결론이 업종 확인`, /업종/.test(oneLineConclusion(levels[1])), oneLineConclusion(levels[1]))
  }
  for (const ind of ['부동산 중개', '부동산개발', '장비 임대업']) {
    const r = runDiagnosis(mk(SAMPLE_INPUT, { industry: ind, actualBusiness: '기타' }))
    check(`정책자금 D-136: 일부 제외 '${ind}' → 높음 아님 · ★확인`, r.likelihoodLevel !== '높음' && (r.headline?.checks ?? []).some((c) => c.includes('★')), `${r.likelihoodLevel} ${r.headline?.checks.join()}`)
  }
  check('정책자금 D-136: 자동차 경정비는 제외 업종이 아니다', screenIndustry('자동차 경정비').kind === null)
  check('정책자금 D-136: 애견 분양은 제외 업종이 아니다', screenIndustry('애견 분양샵').kind === null)

  // 8) 소상공인(소진공) — 5인 미만, 제조·건설·운수·광업 10인 미만
  const cafe59 = runDiagnosis(mk(DEFAULT_INPUT, { industry: '카페', actualBusiness: '음식점·카페', employees: '5~9명', purpose: '시설자금' }))
  check('정책자금 D-136: 카페 직원 5~9명 → 소진공은 추천 3곳에 없다', !cafe59.agencies.some((a) => a.name === '소상공인시장진흥공단'), cafe59.agencies.map((a) => a.name).join())
  check('정책자금 D-136: 카페 직원 5~9명 → 소진공 "대상 아님" 사유', (cafe59.deprioritized ?? []).some((d) => d.name === '소상공인시장진흥공단' && /대상 아님/.test(d.reason)), JSON.stringify(cafe59.deprioritized))
  check('정책자금 D-136: 소상공인 아니면 성장촉진자금(소상공인 전용) 없음', !(cafe59.specialTracks ?? []).some((t) => t.name === '성장촉진자금'), (cafe59.specialTracks ?? []).map((t) => t.name).join())
  const mfg59 = runDiagnosis(mk(DEFAULT_INPUT, { industry: '식품 가공', actualBusiness: '제조', employees: '5~9명' }))
  check('정책자금 D-136: 제조 5~9명은 소상공인(10인 미만) — 소진공이 빠지지 않는다', !(mfg59.deprioritized ?? []).some((d) => /대상 아님/.test(d.reason)), JSON.stringify(mfg59.deprioritized))
  for (const ind of ['카페', '식품 가공', '인테리어 시공', '']) {
    const big = runDiagnosis(mk(DEFAULT_INPUT, { industry: ind, actualBusiness: '기타', employees: '10명 이상' }))
    check(`정책자금 D-136: 직원 10명 이상('${ind || '업종 없음'}') → 소진공 1순위 아님`, big.topAgency !== '소상공인시장진흥공단' && !big.agencies.some((a) => a.name === '소상공인시장진흥공단'), big.agencies.map((a) => a.name).join())
  }
  const unsure = runDiagnosis(mk(DEFAULT_INPUT, { industry: '', actualBusiness: '기타', employees: '5~9명' }))
  const unsureSemas = unsure.agencies.find((a) => a.name === '소상공인시장진흥공단')
  check('정책자금 D-136: 업종을 몰라 기준(5인/10인)이 갈리면 소진공은 1순위가 아니고 ★확인', unsure.topAgency !== '소상공인시장진흥공단' && (!unsureSemas || unsureSemas.cautions.some((c) => c.includes('★'))), `${unsure.topAgency} ${unsureSemas?.cautions.join()}`)
  check('정책자금 D-136: 1~4명 카페는 소상공인', smallBizStatus(buildProfile(mk(DEFAULT_INPUT, { industry: '카페', employees: '1~4명' }))) === 'yes')

  // 9) 업종 분류 — 글자 일부만 맞아 틀리던 것들
  const CLS: [string, string][] = [
    ['전자상거래', '도소매'],
    ['부품 도소매', '도소매'],
    ['기계 판매 도매', '도소매'],
    ['부동산개발', '건설/기타'],
    ['배달대행', '서비스'],
    ['hair salon', '서비스'],
    ['헤어샵', '서비스'],
    ['자동차부품 제조', '제조'],
    ['전자부품 제조', '제조'],
    ['IT 플랫폼', 'IT/지식서비스'],
    ['AI 솔루션', 'IT/지식서비스'],
    ['치킨집', '음식/외식'],
    ['생활용품 도소매', '도소매'],
    ['스마트팜', '건설/기타'],
  ]
  for (const [text, want] of CLS) check(`정책자금 D-136: 업종 '${text}' → ${want}`, inferIndustryCategory(text) === want, inferIndustryCategory(text))
  check('정책자금 D-136: "hair" 는 IT 가 아니다', inferIndustryCategory('hair') !== 'IT/지식서비스')
  check('정책자금 D-136: 실제 하는 일(제조)을 고르면 업종 글자(도소매)보다 앞선다', runDiagnosis(mk(DEFAULT_INPUT, { industry: '부품 도소매', actualBusiness: '제조' })).industryCategory === '제조')
  const reasonCat = aiReasoning(mk(DEFAULT_INPUT, { industry: '온라인', actualBusiness: '제조', creditBand: '600점대' }), runDiagnosis(mk(DEFAULT_INPUT, { industry: '온라인', actualBusiness: '제조', creditBand: '600점대' })))
  check('정책자금 D-136: 판단 근거는 엔진 업종(실제 하는 일)과 신용점수 구간을 쓴다', reasonCat.signals.includes('제조업') && reasonCat.signals.some((s) => s.includes('600점대')), reasonCat.signals.join())

  // 10) 트랙 요건
  const youthOld = runDiagnosis(mk(DEFAULT_INPUT, { industry: 'IT 플랫폼', years: '7년 이상', ceoAge: '만 39세 이하', strengths: ['청년대표'] }))
  check('정책자금 D-136: 업력 7년 이상이면 청년창업·창업기업지원융자 없음', !(youthOld.specialTracks ?? []).some((t) => /청년창업|창업기업지원/.test(t.name)), (youthOld.specialTracks ?? []).map((t) => t.name).join())
  const young = runDiagnosis(mk(DEFAULT_INPUT, { industry: 'IT 플랫폼', employees: '5~9명', years: '1~3년', taxArrears: '없음', insuranceArrears: '없음' }))
  check('정책자금 D-136: 업력 7년 미만이면 창업기업지원융자 후보', (young.specialTracks ?? []).some((t) => t.name === '창업기업지원융자'), (young.specialTracks ?? []).map((t) => t.name).join())
  const restart = runDiagnosis(mk(DEFAULT_INPUT, { debtRelief: '파산' }))
  const restartTrack = (restart.specialTracks ?? []).find((t) => t.name === '재창업')
  check('정책자금 D-136: 파산 진행 중이면 재창업 트랙은 높음이 아니고 ★확인', !!restartTrack && restartTrack.level !== '높음', JSON.stringify(restartTrack))
  const hire = runDiagnosis(mk(DEFAULT_INPUT, { hiringPlan: '있음', taxArrears: '없음', insuranceArrears: '없음' }))
  const hireTrack = (hire.specialTracks ?? []).find((t) => t.name === '고용창출')
  check('정책자금 D-136: "전 업종" 트랙이 조건 하나로 높음이 되지 않는다', !!hireTrack && hireTrack.level === '보통', JSON.stringify(hireTrack?.level))
  check('정책자금 D-136: 샘플은 트랙이 그대로 높음 (혁신성장·스마트공장)', (r0.specialTracks ?? []).filter((t) => t.level === '높음').length >= 3)

  // 11) 리포트 — 체납 없음이면 "세금 체납"이라 쓰지 않는다 · 진단 전은 "진단 전"
  const baseCustomer = { id: 'c9', companyName: '가', industry: '-', businessType: '개인사업자', recommendedAgency: '-', score: 0, stage: '신규 DB', nextAction: '', lastContactedAt: '', updatedAt: '', upsellOpportunities: [], memo: '' } as unknown as Customer
  const withResult = (inp: DiagnosisInput) => {
    const res = runDiagnosis(inp)
    return buildReportModel({ ...baseCustomer, recommendedAgency: res.topAgency, score: res.overallScore, likelihoodLevel: res.likelihoodLevel, diagnosisInput: inp, diagnosisResult: res })
  }
  const sampleReport = withResult(SAMPLE_INPUT)
  check('정책자금 D-136: 체납 없음인 샘플 리포트에 "세금 체납"이 핵심 리스크로 찍히지 않는다', sampleReport.riskKeyword !== '세금 체납', sampleReport.riskKeyword)
  check('정책자금 D-136: 샘플 결과의 위험 목록에 확인 안내가 섞이지 않는다', !(r0.risk?.factors ?? []).some((f) => /여부를 먼저 확인/.test(f)) && (r0.risk?.reminders ?? []).length > 0)
  check('정책자금 D-136: 체납 있음 리포트는 "세금 체납"', withResult(mk(SAMPLE_INPUT, { taxArrears: '있음' })).riskKeyword === '세금 체납')
  const undiag = buildReportModel(baseCustomer)
  check('정책자금 D-136: 진단 전 고객 → 가능성 "진단 전" · 점수·별 없음', undiag.likelihood === '진단 전' && undiag.score === null && undiag.stars === null && !undiag.diagnosed && undiag.riskKeyword === '진단 전', JSON.stringify({ l: undiag.likelihood, s: undiag.score, st: undiag.stars }))
  check('정책자금 D-136: 모듈 기록에서 점수 없이 읽은 고객도 진단 전', buildReportModel(customerFromRow('cli_z', { stage: '신규 DB' })).likelihood === '진단 전')
  check('정책자금 D-136: 체납 결과 리포트는 이유를 싣는다', withResult(mk(SAMPLE_INPUT, { taxArrears: '있음' })).verdictReasons.some((t) => /체납/.test(t)))

  // 중진공 2027년 공고
  kosmeCases(check)
  semasCases(check)

  // 12) 빈 값이 와도 멈추지 않는다
  const messy = { ...DEFAULT_INPUT, strengths: null, industry: undefined, memo: null, companyName: null, bonusItems: undefined } as unknown as DiagnosisInput
  let threw = ''
  try {
    const r = runDiagnosis(messy)
    oneLineConclusion(r)
    todayTasks(messy, r)
    aiReasoning(messy, r)
    if (r.agencies.length !== 3) threw = 'agencies'
  } catch (e) {
    threw = String(e)
  }
  check('정책자금 D-136: strengths·industry·memo·companyName 이 비어도(null) 진단된다', threw === '', threw)

  // 13) 매출 칸 두 개 — 전년도 매출을 적었으면 그것 하나만
  const pick3 = (x: ReturnType<typeof runDiagnosis>) => JSON.stringify({ u: x.upsells, c: x.cases, a: x.agencies })
  const lyA = runDiagnosis(mk(DEFAULT_INPUT, { businessType: '법인사업자', revenue: '1억 미만', lastYearRevenue: '10~30억' }))
  const lyB = runDiagnosis(mk(DEFAULT_INPUT, { businessType: '법인사업자', revenue: '10~30억', lastYearRevenue: '10~30억' }))
  check('정책자금 D-136: 전년도 매출이 있으면 옛 매출 칸은 업셀·사례·기관에 안 쓰인다', pick3(lyA) === pick3(lyB))
  check('정책자금 D-136: 전년도 매출 10~30억 법인 → 법인 절세 업셀', lyA.upsells.some((u) => /절세|법인/.test(u.title)), lyA.upsells.map((u) => u.title).join())

  // 14) 오늘 날짜는 이 기기 날짜 · 같은 점수 순서는 결정적
  check('정책자금 D-136: 오늘 날짜는 로컬 날짜', todayStr(new Date(2026, 8, 29, 0, 30)) === '2026-09-29' && todayStr(new Date(2026, 0, 5, 23, 59)) === '2026-01-05')
  const tie = runDiagnosis(SAMPLE_INPUT).agencies
  check('정책자금 D-136: 100점 동점도 순서가 매번 같다', JSON.stringify(tie.map((a) => a.name)) === JSON.stringify(runDiagnosis({ ...SAMPLE_INPUT }).agencies.map((a) => a.name)))

  // 15) 기관 칸 가능성 배지도 첫 줄보다 높게 말하지 않는다
  check('정책자금 D-136: 둘 중 낮은 가능성', lowerLikelihood('높음', '낮음') === '낮음' && lowerLikelihood('보통', '높음') === '보통')
}

/* ---- 2. 영업 도구 표 ---- */
{
  check('영업: 전략 라이브러리 17종 (원본 그대로)', STRATEGY_LIBRARY.length === 17, String(STRATEGY_LIBRARY.length))
  check('영업: 전략마다 질문 3개·수임료·난도', STRATEGY_LIBRARY.every((s) => s.questions.length === 3 && s.fee && ['낮음', '보통', '높음'].includes(s.level)))
  check('영업: 미팅 테마 8종 (general 포함)', Object.keys(MEETING_THEMES).length === 8, Object.keys(MEETING_THEMES).join())
  check('영업: 테마마다 1차 질문 8개', Object.values(MEETING_THEMES).every((t) => t.m1q.length === 8))
  const pkgs = buildDefaultPackages()
  check('영업: 상품 40종·8분류', pkgs.length === 40 && new Set(pkgs.map((p) => p.cat)).size === 8, `${pkgs.length}/${new Set(pkgs.map((p) => p.cat)).size}`)
  check('영업: 상품 가격은 80~500만원', pkgs.every((p) => p.fee >= 80 && p.fee <= 500))
  check('영업: 연구소 사후관리 패키지 80만원', pkgs.find((p) => p.name === '연구소 사후관리 패키지')?.fee === 80)
  check('영업: 제안 주제 5분류 34종 (원본 그대로)', CRETOP_WEAPONS.length === 5 && CRETOP_WEAPONS.reduce((n, c) => n + c.items.length, 0) === 34, String(CRETOP_WEAPONS.reduce((n, c) => n + c.items.length, 0)))
  check('영업: 고객 플래그 17종', CUST_FLAGS.length === 17)
  check('영업: 보류 사유 8종', HOLD_REASONS.length === 8)

  const item = { name: '한솔테크', interests: ['가지급금'], ceoAge: 58, estYears: 18, empCount: 12, revenue: 2500, industry: '제조업', flags: { gajigeup: true }, stage: 'meeting1_done', dbSource: '소개' }
  check('영업: 가지급금 관심 → suspense 테마', detectTheme(item) === 'suspense')
  check('영업: 대표 58세·업력 18년 → 승계 전략이 1순위(+20)', recommendedStrategiesFor(item)[0]?.id === 'succession', recommendedStrategiesFor(item).map((s) => s.id).join())
  const m1 = buildMeetingPlan(item, 'm1')
  check('영업: 1차 미팅 대본에 질문·카톡·요청 자료가 있다', m1.questions.length >= 8 && m1.kakao.length > 20 && m1.docs.length > 0)
  const m2 = buildMeetingPlan(item, 'm2')
  check('영업: 2차 미팅 대본에 반론 3종', Array.isArray(m2.objections) && m2.objections.length === 3)
  const m3 = buildMeetingPlan(item, 'm3')
  check('영업: 3차 클로징에 가격 저항·보류 대응', m3.priceTalk.length > 0 && m3.holdTalk.length > 0)
  const s = scoreLead(item)
  check('영업: 리드 점수 40~88', s >= 40 && s <= 88, String(s))
  check('영업: 점수 구간 라벨', scoreBand(90).label === '계약 가능성 높음' && scoreBand(10).label === '낮음')
  check('영업: 리드 플랜에 후킹·전화·카톡·반론', (() => { const lp = buildLeadPlan(item); return typeof lp.hook === 'string' && typeof lp.phone === 'string' && typeof lp.kakao === 'string' && Array.isArray(lp.objections) })())
  check('영업: 플래그 → 관심사 파생 (가지급금·정관정비)', (() => { const d = deriveInterests({ flags: { gajigeup: true } }); return d.includes('가지급금') && d.includes('정관정비') })())
  const pm = parseMemo('제조업 매출 25억 직원 12명 대표 58세 업력 18년 가지급금 있음') as Record<string, unknown>
  check('영업: 메모 붙여넣기 인식', pm.industry === '제조업' && pm.revenue === 2500 && pm.empCount === 12 && pm.ceoAge === 58 && pm.estYears === 18 && (pm.flags as Record<string, boolean>).gajigeup === true, JSON.stringify(pm))
  check('영업: 재무 신호등 — 가지급금이면 노란불', financeSignal(item).level === 'yellow')
}

/* ---- 3. 크레탑 미팅 포인트 ---- */
{
  check('크레탑: CCC·D·R 등급은 낮은 등급', cretopGradeIsLow('CCC+') && cretopGradeIsLow('D') && !cretopGradeIsLow('BBB') && !cretopGradeIsLow(''))
  const text = [
    '기업명 세방형(주)', '요약 손익계산서 단위:백만원', '구분 2023 2024 2025', '매출액 6000 6200 6397', '영업이익 90 95 104', '당기순이익 150 180 202',
    '요약 재무상태표 단위:백만원', '구분 2023 2024 2025', '자산총계 12000 11500 11000', '부채총계 9800 10100 8740', '자본총계 2200 1400 1000', '유동자산 3000 2900 2801', '유동부채 9500 9800 10000',
    '재무비율 단위:%', '구분 2023 2024 2025', '부채비율 445.45 721.43 874.00', '유동비율 31.58 29.59 28.01', '이자보상배수 0.75 0.61 0.52',
  ].join('\n')
  const ui = buildCretopParsedForUi(text)
  const core = extractCretopCore(text)
  const pts = buildCretopMeetingPoints({ rows: core.rows, company: { industry: '제조업', employees: 12 }, computed: ui.corePreview })
  check('크레탑: 부채비율 874·유동비율 28·이자보상 0.52 → 상위 포인트에 유동비율·이자보상 위험', pts.topPoints.some((p) => /유동비율이 낮은 편/.test(p)) && pts.topPoints.some((p) => /이자보상배수가 낮은 편/.test(p)), pts.topPoints.join(' | '))
  check('크레탑: 포인트는 최대 5개, 질문은 최대 8개', pts.topPoints.length <= 5 && pts.questions.length <= 8)
  check('크레탑: 제조업이면 연구소·인증 포인트가 들어간다', pts.proposals.some((p) => /인증·연구소/.test(p)))
  check('크레탑: 요청 자료가 중복 없이 모인다', new Set(pts.docs).size === pts.docs.length && pts.docs.length > 0)
}

/* ---- 4. 도구 결과 저장 규약 ---- */
{
  const base = normalizeClientOps({ id: 'c1', companyName: '테스트', workspaceId: null })
  check('도구결과: 없는 기록은 빈 배열', Array.isArray(base.toolResults) && base.toolResults.length === 0)
  const withOne = withToolResult(base, { toolKey: 'startup-tax', title: '창업감면 판정', verdict: 'good', verdictLabel: '🟢 감면 가능성 높음', summary: '요약', data: { a: 1 } })
  check('도구결과: 붙이면 맨 앞에 온다', withOne.toolResults.length === 1 && withOne.toolResults[0].toolKey === 'startup-tax')
  check('도구결과: 활동 기록에 tool 한 줄', withOne.activity[0]?.kind === 'tool' && withOne.activity[0].text.includes('창업감면 판정'))
  check('도구결과: 발행 전에는 publishedUpdateId 가 null', withOne.toolResults[0].publishedUpdateId === null)
  const pub = withToolResultPublished(withOne, withOne.toolResults[0].id, 'upd_1')
  check('도구결과: 발행하면 update id 를 기억', pub.toolResults[0].publishedUpdateId === 'upd_1')
  const round = normalizeClientOps(JSON.parse(JSON.stringify(pub)) as Record<string, unknown>)
  check('도구결과: 저장 → 다시 읽어도 그대로', round.toolResults[0].verdictLabel === '🟢 감면 가능성 높음' && round.toolResults[0].publishedUpdateId === 'upd_1' && (round.toolResults[0].data as { a: number }).a === 1)
  const junk = normalizeClientOps({ id: 'c2', companyName: 'x', toolResults: [{ nope: 1 }, { toolKey: 'cretop' }, 'str'] } as unknown as Record<string, unknown>)
  check('도구결과: 깨진 항목은 버리고 toolKey 만 있어도 살린다', junk.toolResults.length === 1 && junk.toolResults[0].title === 'cretop' && junk.toolResults[0].summary === '')
  const gone = withoutToolResult(pub, pub.toolResults[0].id)
  check('도구결과: 지우면 비고 활동 기록에 남는다', gone.toolResults.length === 0 && gone.activity[0].text.includes('지움'))
  let many = base
  for (let i = 0; i < TOOL_RESULT_LIMIT + 5; i += 1) many = withToolResult(many, { toolKey: 'cretop', title: `t${i}`, verdict: null, verdictLabel: '', summary: '', data: null })
  check('도구결과: 상한을 넘으면 오래된 것부터 잘린다', many.toolResults.length === TOOL_RESULT_LIMIT && many.toolResults[0].title === `t${TOOL_RESULT_LIMIT + 4}`)
}

/* ---- 4-2. 도구가 심은 기한 → 달력 (D-89) ---- */
{
  const base = normalizeClientOps({ id: 'c3', companyName: '한솔테크(주)', workspaceId: null })
  const withDeadlines = withToolResult(base, {
    toolKey: 'employment',
    title: '고용지원금 회차 일정',
    verdict: null,
    verdictLabel: '청년일자리도약장려금',
    summary: '요약',
    data: null,
    deadlines: [
      { date: '2026-10-01', title: '1회차 신청', note: '예상 240만원' },
      { date: '2027-04-01', title: '2회차 신청', note: '' },
      { date: '날짜아님', title: '버려야 한다', note: '' },
    ],
  })
  check('기한: 날짜 모양이 아닌 것은 버린다', withDeadlines.toolResults[0].deadlines.length === 2)
  check('기한: 저장 → 다시 읽어도 남는다', normalizeClientOps(JSON.parse(JSON.stringify(withDeadlines)) as Record<string, unknown>).toolResults[0].deadlines[0].note === '예상 240만원')
  const events = buildClientSchedule(withDeadlines, '2026-09-22')
  const toolEvents = events.filter((e) => e.kind === 'tool')
  check('기한: 달력 일정으로 나온다', toolEvents.length === 2 && toolEvents[0].title === '1회차 신청', JSON.stringify(toolEvents.map((e) => e.title)))
  check('기한: 남은 날짜를 센다', toolEvents[0].daysLeft === 9, String(toolEvents[0].daysLeft))
  // D-210: 도구 기한은 '했다' 는 기록이 없다 — 지났다고 '처리됨'(줄 긋기)이 아니라 '지남'(남은 날 음수)으로 남는다
  const lapsed = buildClientSchedule(withDeadlines, '2026-10-02').filter((e) => e.kind === 'tool')[0]
  check('D210 기한: 지난 도구 기한(못 낸 회차)은 처리됨이 아니라 지남', lapsed.done === false && lapsed.daysLeft === -1, JSON.stringify(lapsed))
  const lateAgenda = buildAgenda({ schedule: buildClientSchedule(withDeadlines, '2026-10-16'), journal: [], clientNames: new Map(), prospectIds: new Set(), today: '2026-10-16' })
  check('D210 기한: 지난 회차는 오늘 화면 다가오는 일에 늦은 일로(30일 안)', lateAgenda.some((a) => a.title === '1회차 신청' && a.daysLeft === -15), JSON.stringify(lateAgenda.map((a) => [a.title, a.daysLeft])))
  const farAgenda = buildAgenda({ schedule: buildClientSchedule(withDeadlines, '2026-11-20'), journal: [], clientNames: new Map(), prospectIds: new Set(), today: '2026-11-20' })
  check('D210 기한: 30일이 넘게 지난 것은 오늘 화면에서 빠짐', !farAgenda.some((a) => a.title === '1회차 신청'))
  check('기한: 종류 이름이 있다', SCHEDULE_KIND_LABEL.tool === '도구 기한')
  const overflow = withToolResult(base, {
    toolKey: 'employment', title: 't', verdict: null, verdictLabel: '', summary: '', data: null,
    deadlines: Array.from({ length: TOOL_DEADLINE_LIMIT + 5 }, (_, i) => ({ date: `2026-10-${String((i % 28) + 1).padStart(2, '0')}`, title: `r${i}`, note: '' })),
  })
  check('기한: 상한을 넘기지 않는다', overflow.toolResults[0].deadlines.length === TOOL_DEADLINE_LIMIT)
  // 다시 판정해 붙이면 옛 기한은 달력에서 내린다 (결과 자체는 남는다)
  {
    const again = withToolResult(withDeadlines, {
      toolKey: 'employment',
      title: '고용지원금 회차 일정',
      verdict: null,
      verdictLabel: '청년일자리도약장려금',
      summary: '다시 판정',
      data: null,
      deadlines: [{ date: '2026-11-01', title: '1회차 신청(고친 입사일)', note: '' }],
    })
    const ev = buildClientSchedule(again, '2026-09-22').filter((e) => e.kind === 'tool')
    check('기한: 다시 붙이면 옛 기한은 달력에서 내려간다', ev.length === 1 && ev[0].title.includes('고친 입사일'), JSON.stringify(ev.map((e) => e.title)))
    check('기한: 옛 결과 자체는 기록에 남는다', again.toolResults.length === 2 && again.toolResults[1].summary === '요약')
    const other = withToolResult(again, { toolKey: 'labcare', title: '연구소 기한', verdict: null, verdictLabel: '', summary: '', data: null, deadlines: [{ date: '2027-04-30', title: '활동조사', note: '' }] })
    check('기한: 다른 도구의 기한은 건드리지 않는다', buildClientSchedule(other, '2026-09-22').filter((e) => e.kind === 'tool').length === 2)
    // D-211: 다시 붙인 결과에 기한이 없으면(열린 기한 없음 · 회차를 다 받음) 옛 기한도 내린다 — 사람이 건 할 일은 남는다
    const withTodo = { ...again, toolResults: again.toolResults.map((r, i) => (i === 0 ? { ...r, deadlines: [...r.deadlines, { date: '2026-12-01', title: '대표님께 전화', note: '', todo: true }] } : r)) }
    const none = withToolResult(withTodo, { toolKey: 'employment', title: '고용지원금 회차 일정', verdict: null, verdictLabel: '', summary: '다 받음', data: null, deadlines: [] })
    const left = buildClientSchedule(none, '2026-09-22').filter((e) => e.kind === 'tool').map((e) => e.title)
    check('D211 기한: 기한 없는 새 결과를 붙이면 옛 도구 기한은 내려가고 사람이 건 할 일만 남음(예전: 옛 기한이 계속 뜸)', left.length === 1 && left[0] === '대표님께 전화', JSON.stringify(left))
    // D-211: 회차 일정은 직원(사업 · 입사일)마다 따로 — 두 번째 직원 일정이 첫 직원 기한을 지우지 않는다 · 예전 짧은 제목의 같은 직원 일정은 새 일정이 대신한다
    const sched = (start: string, title: string, date: string) => ({ toolKey: 'employment', title, verdict: null, verdictLabel: '', summary: '', data: { tab: 'schedule', programId: 'youth_jump', startDate: start }, deadlines: [{ date, title: `청년도약(입사 ${start}) 1차 신청`, note: '' }] })
    const a1 = withToolResult(base, sched('2026-05-04', '고용지원금 회차 일정 · 청년도약 · 입사 2026-05-04', '2026-11-04'))
    const a2 = withToolResult(a1, sched('2026-07-01', '고용지원금 회차 일정 · 청년도약 · 입사 2026-07-01', '2027-01-01'))
    check('D211 회차 일정: 다른 입사일 직원 일정을 붙여도 앞 직원 기한이 남음(예전: 두 번째가 첫 번째를 지움)', buildClientSchedule(a2, '2026-09-22').filter((e) => e.kind === 'tool').length === 2)
    const legacy = withToolResult(base, sched('2026-05-04', '고용지원금 회차 일정', '2026-11-04'))
    const upgraded = withToolResult(legacy, sched('2026-05-04', '고용지원금 회차 일정 · 청년도약 · 입사 2026-05-04', '2026-11-05'))
    const up = buildClientSchedule(upgraded, '2026-09-22').filter((e) => e.kind === 'tool').map((e) => e.date)
    check('D211 회차 일정: 예전 짧은 제목으로 붙인 같은 직원 일정은 새 일정으로 바뀜(겹치지 않음)', up.length === 1 && up[0] === '2026-11-05', JSON.stringify(up))
    const otherEmp = withToolResult(legacy, sched('2026-07-01', '고용지원금 회차 일정 · 청년도약 · 입사 2026-07-01', '2027-01-01'))
    check('D211 회차 일정: 예전 제목이어도 다른 직원(입사일 다름) 기한은 그대로', buildClientSchedule(otherEmp, '2026-09-22').filter((e) => e.kind === 'tool').length === 2)
  }

  check('기한: 결과에 기한이 없으면 달력에도 없다', buildClientSchedule(withToolResult(base, { toolKey: 'cretop', title: 'x', verdict: null, verdictLabel: '', summary: '', data: null }), '2026-09-22').filter((e) => e.kind === 'tool').length === 0)

  // 고용지원금: 받은 회차는 심지 않는다
  const rows = [
    { index: 0, label: '1회차', month: 3, amount: 2_400_000, date: '2026-10-01', dday: 9, ddayLabel: 'D-9', kind: '신청 예정' as const, isPaid: false },
    { index: 1, label: '2회차', month: 6, amount: 2_400_000, date: '2027-01-01', dday: 101, ddayLabel: 'D-101', kind: '신청 예정' as const, isPaid: true },
  ]
  const rd = roundDeadlines('청년일자리도약장려금', rows)
  check('고용지원금: 아직 안 받은 회차만 기한이 된다', rd.length === 1 && rd[0].title === '청년일자리도약장려금 1회차 신청', JSON.stringify(rd))
  check('고용지원금: 예상액을 한 줄로 적는다', rd[0].note.includes('240'), rd[0].note)

  // 연구소: 신고 완료는 빼고, 활동조사 마감은 항상 붙는다
  const cd = changeDeadlines(
    [
      { id: 'a', reasons: ['연구소장 변경'], memo: '', status: '확인 필요', occurredDate: '2026-09-01', deadline: '2026-10-01' },
      { id: 'b', reasons: ['주소 변경'], memo: '', status: '신고 완료', occurredDate: '2026-08-01', deadline: '2026-08-31' },
    ],
    new Date('2026-09-22T00:00:00'),
  )
  check('연구소: 신고 완료한 건은 기한에서 빠진다', cd.length === 2 && cd[0].title.includes('연구소장 변경'), JSON.stringify(cd.map((d) => d.title)))
  check('연구소: 활동조사 마감이 늘 붙는다', cd[1].date === '2027-04-30' && cd[1].title.includes('연구개발활동조사'), cd[1].date)
  check('연구소: 4월 안이면 올해 마감', surveyDeadlineDate(new Date('2027-02-01T00:00:00')) === '2027-04-30')
}

/* ---- 5. 도구 목록 ---- */
{
  check('도구목록: 쓸 수 있는 도구 9개 (세금·창업감면·크레탑·고용지원금·연구소·정책자금·기업인증 D-170·홈페이지 만들기 D-202·홍보 글 만들기 D-203)', liveTools().length === 9, liveTools().map((t) => t.key).join())
  check('도구목록: 검토중 0개 · 옮겨 감 1개(영업 도구 모음 → 영업 관리, D-118) · 자리만 0개(기업인증이 들어왔다, D-170)', reviewTools().length === 0 && TOOLS.filter((t) => t.status === 'moved').length === 1 && plannedTools().length === 0)
  check('도구목록: 키가 겹치지 않는다', new Set(TOOLS.map((t) => t.key)).size === TOOLS.length)
  check('도구목록: 옮겨 온 것은 원본을 적는다(D-957 — 화면 묶음 밖 toolOrigins)', TOOLS.filter((t) => t.status !== 'planned').every((t) => !!TOOL_ORIGINS[t.key]))
  check('도구목록: toolOf 로 찾는다', toolOf('cretop')?.path === '/tools/cretop' && toolOf('nope') === undefined)

  // 검색 (D-89) — 대표는 도구 이름이 아니라 하고 싶은 일로 찾는다
  check('도구검색: 빈 말이면 쓸 수 있는 것 + 검토중 (자리만 잡은 것 · 옮겨 간 것은 빼고)', searchTools('').length === 9 && searchTools('').every((t) => t.path !== null))
  check('도구검색: 이름으로', searchTools('크레탑').map((t) => t.key).join() === 'cretop')
  check('도구검색: 이름에 없는 말로도 — 부채비율 → 크레탑', searchTools('부채비율').map((t) => t.key).join() === 'cretop')
  check('도구검색: 지원금 → 고용지원금', searchTools('장려금').map((t) => t.key).join() === 'employment')
  check('도구검색: 블로그 · 카드뉴스 → 홍보 글 만들기(D-203)', searchTools('블로그').map((t) => t.key).join() === 'content' && searchTools('카드뉴스').map((t) => t.key).join() === 'content')
  check('도구검색: 보증 → 정책자금', searchTools('기술보증').map((t) => t.key).join() === 'policy-funding')
  check('도구검색: 퇴직금 → 세금 계산기', searchTools('퇴직금').map((t) => t.key).join() === 'tax')
  check('도구검색: 없는 말이면 빈 목록', searchTools('없는말입니다').length === 0)
}

/* ---- 6. 창업감면 — 화면 기본값이 판정기와 맞물린다 ---- */
{
  const r = judge({ ...EMPTY_FORM, businessType: 'corporation', birthDate: '1995-03-01', startupDate: '2025-01-15', overconcentration: 'no', industry: 'manufacturing', startupForm: 'brand_new' }, new Date('2026-09-22'))
  check('창업감면: 청년·비과밀·제조·신규 → 종합 good', r.overall === 'good', r.overall)
  check('창업감면: 기본 폼(빈칸)도 판정기가 죽지 않는다', typeof judge(EMPTY_FORM, new Date('2026-09-22')).overall === 'string')
}

/* ---- 7. 고객 플랫폼으로 나가는 것 (D-89) ---- */
// "도구 결과를 발행하면 고객이 무엇을 보는가" 를 못 박는다.
// 나가는 것은 제목과 요약뿐 — 입력값·기한·판정 키·내부 메모·수수료는 나가지 않는다.
{
  const store = new Map<string, string>()
  ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
    get length() {
      return store.size
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  }

  const summary = '[창업감면 사전진단 결과]\n· 판정: 감면 가능성 높음\n· 근거: 청년 · 비과밀 · 제조업'
  const input = buildToolPublishInput('link-1', { title: '창업감면 판정', summary })
  check('발행: 갈래는 결과(result)', input.category === 'result')
  check('발행: 제목은 도구 이름 + 결과', input.title === '창업감면 판정 결과', input.title)
  check('발행: 본문은 요약 글 그대로', input.body === summary)
  check('발행: 고객이 할 일은 없다', input.customerActionRequired === false)
  const keys = Object.keys(input).sort().join()
  check('발행: 그 밖의 것은 담지 않는다', keys === 'body,category,customerActionRequired,linkId,title', keys)

  // 실제로 내보내 본다 (로컬 모드) — 저장된 글에 내부 정보가 없어야 한다
  const published = await publishUpdate(null, input)
  check('발행: 저장된 글이 공개 상태', published.status === 'published')
  const stored = await listUpdates(null, 'link-1')
  const raw = JSON.stringify(stored)
  check('발행: 고객이 보는 목록에 한 줄 생긴다', stored.length === 1 && stored[0].title === '창업감면 판정 결과', raw.slice(0, 120))
  check('발행: 저장본에 요약이 그대로', raw.includes('감면 가능성 높음'))
  for (const secret of ['수수료', '내부 메모', 'businessNumber', 'startupDate', '입력값']) {
    check(`발행: 저장본에 '${secret}' 가 없다`, !raw.includes(secret))
  }

  const once = withToolResult(normalizeClientOps({ id: 'p1', companyName: 'P사', workspaceId: null }), {
    toolKey: 'startup-tax', title: '창업감면 판정', verdict: 'good', verdictLabel: '높음', summary, data: { birthDate: '1995-03-01' },
  })
  check('발행: 붙인 직후에는 아직 안 보냈다', isToolResultPublished(once.toolResults[0]) === false)
  const marked = withToolResultPublished(once, once.toolResults[0].id, published.id)
  check('발행: 한 번 보내면 그렇게 기억한다 (두 번 안 보낸다)', isToolResultPublished(marked.toolResults[0]) === true)
  check('발행: 입력값은 우리 기록에만 남는다', JSON.stringify(marked.toolResults[0].data).includes('1995-03-01') && !raw.includes('1995-03-01'))
}

/* ---- 8. 도구가 쓰는 서류 · 업체 준비 상태 (D-90) ---- */
{
  const TODAY = '2026-09-23'
  const base = normalizeClientOps({ id: 'r1', companyName: '한솔테크(주)', workspaceId: null })

  const employment = toolOf('employment')!
  const cretop = toolOf('cretop')!
  const tax = toolOf('tax')!
  const policy = toolOf('policy-funding')!

  check('서류: 도구마다 필요한 서류가 정해져 있다', (employment.requiredDocs ?? []).join() === 'payrollRoster' && (cretop.requiredDocs ?? []).join() === 'cretopReport')
  check('서류: 세금 계산기는 서류가 필요 없다', (tax.requiredDocs ?? []).length === 0)
  check('서류: 정책자금은 둘이 필요하다', (policy.requiredDocs ?? []).join() === 'businessRegistration,financialStatements')
  check('서류: 이 서류를 쓰는 도구를 거꾸로 찾는다', toolsNeeding('payrollRoster').map((t) => t.key).join() === 'employment')
  check('서류: 아무 도구도 안 쓰는 서류도 있다', toolsNeeding('jointCertificate').length === 0)

  // 아무 서류도 없는 업체 — 이름이 그대로 나와야 한다
  const empty = toolReadiness(base, employment, TODAY)
  check('준비상태: 없으면 준비 안 됨', empty.ready === false && empty.missing.length === 1)
  check('준비상태: 없는 서류를 이름으로 알려 준다', empty.missing[0].label === '4대보험 가입자 명부', empty.missing[0].label)
  check('준비상태: 왜 못 쓰는지 한 줄', missingReason(empty.missing[0]) === '아직 안 받음')
  check('준비상태: 서류가 필요 없는 도구는 늘 준비됨', toolReadiness(base, tax, TODAY).ready === true && toolReadiness(base, tax, TODAY).needsNothing === true)

  // 받았다고 체크만 하고 파일이 없으면 — 도구는 읽을 수 없다
  const checkedOnly = withDocument(base, 'payrollRoster', { received: true, issuedAt: '2026-09-01' })
  const half = toolReadiness(checkedOnly, employment, TODAY)
  check('준비상태: 받음 표시만으로는 부족하다 (파일이 있어야 읽는다)', half.ready === false && missingReason(half.missing[0]).includes('파일이 없음'), missingReason(half.missing[0]))

  // 파일까지 올라오면 준비됨
  const withFile = withDocument(checkedOnly, 'payrollRoster', { fileName: '명부.xlsx', fileSize: 1024 })
  check('준비상태: 파일까지 있으면 준비됨', toolReadiness(withFile, employment, TODAY).ready === true)

  // 유효기간이 지난 것은 없는 것으로 본다 (명부는 3개월)
  const stale = withDocument(base, 'payrollRoster', { received: true, issuedAt: '2026-01-02', fileName: '명부.xlsx' })
  const staleR = toolReadiness(stale, employment, TODAY)
  check('준비상태: 기한 지난 서류는 없는 것으로 본다', staleR.ready === false && missingReason(staleR.missing[0]) === '유효기간 지남')

  // 있으면 좋은 서류는 막지 않는다
  const cretopOk = withDocument(base, 'cretopReport', { received: true, issuedAt: '2026-09-01', fileName: '크레탑.pdf' })
  const cr = toolReadiness(cretopOk, cretop, TODAY)
  check('준비상태: 권장 서류가 없어도 막지 않는다', cr.ready === true && cr.missingOptional.length === 1 && cr.missingOptional[0].label === '최근 3개년 재무제표')

  // 업체 전체 — 없는 서류를 한 줄로, 많이 쓰는 것부터
  const all = missingDocsForTools(base, liveTools(), TODAY)
  check('준비상태: 업체에서 빠진 서류를 모아 준다', all.length === 4, missingDocsText(all))
  check('준비상태: 사업자등록증이 맨 앞 (도구 셋이 쓴다)', all[0].label === '사업자등록증', missingDocsText(all))
  check('준비상태: 같은 서류를 두 번 세지 않는다', new Set(all.map((n) => n.key)).size === all.length)
  const ready = liveTools().map((t) => toolReadiness(withFile, t, TODAY)).filter((r) => r.ready).length
  check('준비상태: 명부만 있으면 고용지원금·세금 계산기가 열린다(+ 서류 없이 여는 홈페이지 만들기 D-202 · 홍보 글 만들기 D-203)', ready === 4, String(ready))
}

/* ---- 9. 업체 기록 → 도구 입력값 (D-90) ---- */
{
  const T = new Date('2026-09-23T00:00:00')
  const rec = normalizeClientOps({
    id: 'p2',
    companyName: '한솔테크(주)',
    workspaceId: null,
    corporateNumber: '110111-1234569',
    representativeBirth: '1978-05-10',
    establishedAt: '2019-03-02',
    industry: '자동차 부품 제조',
    employeeCount: '12명(대표 포함)',
  } as Record<string, unknown>)
  const f = clientFacts(rec, T)

  check('채우기: 법인번호가 있으면 법인사업자', f.businessType === 'corporation')
  check('채우기: 법인번호가 없으면 비워 둔다', businessTypeOf({ corporateNumber: '' }) === '')
  check('채우기: 업종 글에서 제조업을 알아본다', f.industry === 'manufacturing', f.industry)
  check('채우기: 모르는 업종은 비워 둔다', industryValueOf('우주선 조종') === '')
  check('채우기: 직원 수는 숫자만 뽑는다', f.employeeCount === 12, String(f.employeeCount))
  check('채우기: 직원 수를 못 읽으면 null', employeeCountOf('여러 명') === null)
  check('D-216 채우기: 쉼표 직원 수 1,234명 → 1234(예전 1)', employeeCountOf('1,234명') === 1234, String(employeeCountOf('1,234명')))
  check('채우기: 업력 계산', f.years === 7, String(f.years))
  check('채우기: 설립일이 없으면 null', yearsInBusiness('', T) === null)
  check('채우기: 대표 나이 계산 (생일 전)', f.representativeAge === 48, String(f.representativeAge))
  check('채우기: 생일이 지나면 한 살 더', ageOf('1978-01-10', T) === 48 && ageOf('1978-12-10', T) === 47)
  check('채우기: 채운 칸을 말로 적는다', prefilledText(['대표자 생년월일', '창업일']).includes('업체 기록에서 채웠습니다'))
  check('채우기: 아무것도 못 채웠으면 아무 말도 안 한다', prefilledText([]) === '')

  const bare = normalizeClientOps({ id: 'p3', companyName: '이름만', workspaceId: null })
  const bf = clientFacts(bare, T)
  check('채우기: 모르는 것은 비워 둔다 (짐작 안 함)', bf.businessType === '' && bf.industry === '' && bf.employeeCount === null && bf.years === null && bf.representativeAge === null)
}


/* ---- 9. D-91 모듈 틀 — 목차 · 대시보드 · 모듈 기록 ---- */
{
  // 목차: 모든 도구가 목차를 갖고, 키가 겹치지 않고, 화면 키는 주소에 쓸 수 있는 글자만
  const withSections = TOOLS.filter((t) => t.path !== null)
  check('모듈 목차: 주소가 있는 도구는 전부 목차를 갖는다', withSections.every((t) => (t.sections ?? []).length >= 1), withSections.filter((t) => !t.sections).map((t) => t.key).join(','))
  const dupes = withSections.filter((t) => new Set((t.sections ?? []).map((s) => s.key)).size !== (t.sections ?? []).length)
  check('모듈 목차: 한 모듈 안에서 화면 키가 겹치지 않는다', dupes.length === 0, dupes.map((t) => t.key).join(','))
  const badKey = withSections.flatMap((t) => (t.sections ?? []).map((s) => s.key)).filter((k) => !/^[a-z0-9-]+$/.test(k))
  check('모듈 목차: 화면 키는 주소에 쓸 수 있는 글자만', badKey.length === 0, badKey.join(','))
  check('모듈 목차: 고용지원금 10화면 · 연구소 15화면 · 영업 14화면',
    (toolOf('employment')?.sections?.length === 10) && (toolOf('labcare')?.sections?.length === 15) && (toolOf('sales-kit')?.sections?.length === 14),
    `${toolOf('employment')?.sections?.length}/${toolOf('labcare')?.sections?.length}/${toolOf('sales-kit')?.sections?.length}`)

  // 대시보드: 업체 명단(고객 운영)을 그대로 읽는다 — 모듈이 명단을 따로 갖지 않는다
  const TODAY = '2026-09-23'
  const ready = withDocument(
    normalizeClientOps({ id: 'm1', companyName: '준비된곳', workspaceId: null }),
    'payrollRoster',
    { received: true, fileName: '명부.xlsx', storagePath: 'x/명부.xlsx' },
  )
  const readyWithResult = withToolResult(ready, {
    toolKey: 'employment',
    title: '회차 일정',
    verdict: null,
    verdictLabel: '1회차',
    summary: '',
    data: {},
    deadlines: [{ date: '2026-09-30', title: '1회차 신청', note: '' }],
  })
  const bare = normalizeClientOps({ id: 'm2', companyName: '서류없는곳', workspaceId: null })
  const otherTool = withToolResult(normalizeClientOps({ id: 'm3', companyName: '딴도구', workspaceId: null }), {
    toolKey: 'cretop',
    title: '크레탑 분석',
    verdict: null,
    verdictLabel: '',
    summary: '',
    data: {},
  })

  const sum = summarizeModule([readyWithResult, bare, otherTool], 'employment', TODAY)
  check('모듈 대시보드: 업체는 고객 운영 명단 그대로', sum.clients.length === 3, String(sum.clients.length))
  check('모듈 대시보드: 서류가 다 있는 업체만 바로 돌릴 수 있다', sum.ready.length === 1 && sum.ready[0].id === 'm1', sum.ready.map((c) => c.id).join(','))
  check('모듈 대시보드: 빠진 서류는 이름으로 말한다', sum.gaps.some((g) => g.clientId === 'm2' && g.missing.some((m) => m.includes('명부'))), JSON.stringify(sum.gaps))
  check('모듈 대시보드: 다른 도구의 결과는 세지 않는다', sum.results.length === 1 && sum.results[0].clientId === 'm1', String(sum.results.length))
  check('모듈 대시보드: 도구가 만든 기한을 업체와 함께 모은다', sum.dues.length === 1 && sum.dues[0].clientName === '준비된곳' && sum.dues[0].daysLeft === 7, JSON.stringify(sum.dues))

  const archived = { ...bare, archivedAt: '2026-01-01T00:00:00.000Z' }
  check('모듈 대시보드: 보관한 업체는 빼고 센다', summarizeModule([readyWithResult, archived], 'employment', TODAY).clients.length === 1)
}

/* ---- 10. D-91 모듈 기록 저장소 (업체는 만들지 않고 clientId 로 가리킨다) ---- */
{
  const run = async () => {
    await replaceRows(null, 'employment', 'employees', [])
    const saved = await saveRow(null, 'employment', 'employees', { clientId: 'm1', data: { name: '김직원', hireDate: '2026-03-02' } })
    check('모듈 기록: 저장하면 id 와 시각이 붙는다', Boolean(saved.id) && Boolean(saved.createdAt) && saved.clientId === 'm1')
    const rows = await listRows(null, 'employment', 'employees')
    check('모듈 기록: 저장한 것을 그대로 읽는다', rows.length === 1 && rowData<{ name: string }>(rows[0]).name === '김직원', JSON.stringify(rows))

    const other = await listRows(null, 'labcare', 'employees')
    check('모듈 기록: 모듈이 다르면 섞이지 않는다', other.length === 0, String(other.length))
    const otherBucket = await listRows(null, 'employment', 'notes')
    check('모듈 기록: 갈래가 다르면 섞이지 않는다', otherBucket.length === 0, String(otherBucket.length))

    await saveRow(null, 'employment', 'employees', { id: saved.id, clientId: 'm1', data: { name: '김직원', hireDate: '2026-04-01' } })
    const after = await listRows(null, 'employment', 'employees')
    check('모듈 기록: 같은 id 로 저장하면 덮어쓴다(늘어나지 않는다)', after.length === 1 && rowData<{ hireDate: string }>(after[0]).hireDate === '2026-04-01', JSON.stringify(after))

    await deleteRow(null, 'employment', 'employees', saved.id)
    check('모듈 기록: 지우면 사라진다', (await listRows(null, 'employment', 'employees')).length === 0)
  }
  await run()
}

/* ---- 11. D-91 4단계: 정책자금 상담 기록 · 인쇄 리포트 ---- */
{
  const T = new Date('2026-09-23T00:00:00')
  const base = emptyConsult()
  check('상담: 처음은 신규 DB', base.stage === '신규 DB' && base.score === null)
  check('상담: 단계 이름을 검사한다', isStage('승인') && !isStage('없는단계'))
  check('상담: 승인·실패는 끝난 것', !isOpenStage('승인') && !isOpenStage('실패') && isOpenStage('서류 요청'))
  check('상담: 며칠 전 연락인지 센다', daysSinceContact('2026-09-09', T) === 14 && daysSinceContact('', T) === null)

  const sum = summarizeConsults(
    [
      { stage: '서류 요청', lastContactedAt: '2026-09-22' },
      { stage: '서류 요청', lastContactedAt: '2026-09-01' },
      { stage: '승인', lastContactedAt: '2026-08-01' },
      { stage: '실패', lastContactedAt: '2026-07-01' },
      { stage: '신규 DB', lastContactedAt: '' },
    ],
    T,
  )
  check('상담: 살아 있는 것·승인·실패를 나눠 센다', sum.open === 3 && sum.approved === 1 && sum.failed === 1, JSON.stringify(sum))
  check('상담: 2주 넘게 연락 없는 것만 센다', sum.stale === 2, String(sum.stale))

  // 인쇄 리포트 — 진단 없이도 1순위 기관으로 한 장이 나온다
  const customer = {
    id: 'c1',
    companyName: '한솔테크(주)',
    industry: '자동차부품 제조',
    businessType: '법인사업자',
    recommendedAgency: '기술보증기금',
    score: 72,
    stage: '서류 요청',
    nextAction: '재무제표 받기',
    lastContactedAt: '2026-09-20',
    updatedAt: '2026-09-20T00:00:00.000Z',
    upsellOpportunities: [],
    memo: '',
  } as unknown as Customer
  const model = buildReportModel(customer)
  check('리포트: 업체·기관·점수가 들어간다', model.companyName === '한솔테크(주)' && model.topAgency === '기술보증기금' && model.score === 72)
  check('리포트: 진단이 없으면 기본 서류 목록', model.documents.length >= 5 && model.documents.includes('사업자등록증'))
  check('리포트: 90일 로드맵이 붙는다', model.roadmap.length > 0)
  check('리포트: 면책 문구가 붙는다', model.disclaimer.length > 10)
}


/* ---- 12. D-91 5단계: 영업 단계 · 다음 연락 · 퍼널 · 콘텐츠 ---- */
{
  check('영업 단계: 원본 15단계 그대로', SALES_STAGES.length === 15 && SALES_STAGES[0].key === 'lead' && SALES_STAGES[14].key === 'lost')
  check('영업 단계: 보드는 6칸', PIPE6.length === 6 && PIPE6[5].key === 'contracted')
  check('영업 단계: 모르는 값은 발굴대상', normalizeSalesStage('없음') === 'lead')
  check('영업 단계: 15단계가 6칸으로 접힌다', pipe6Of('docs_received') === 'm1done' && pipe6Of('proposal_sent') === 'm2' && pipe6Of('lost') === 'hold')

  const T = '2026-09-23'
  const acc = emptyAccount()
  check('영업 기록: 처음은 발굴대상', acc.stage === 'lead' && acc.interests.length === 0)
  check('다음 연락: 지난 것·오늘·예정을 가른다',
    followUpOf('c1', { ...acc, nextContactAt: '2026-09-20' }, T).kind === '지남' &&
    followUpOf('c1', { ...acc, nextContactAt: T }, T).kind === '오늘' &&
    followUpOf('c1', { ...acc, nextContactAt: '2026-09-30' }, T).kind === '예정' &&
    followUpOf('c1', acc, T).kind === '날짜 없음')

  const rows = [
    { clientId: 'a', data: { ...acc, stage: 'contracted' as const, expectedFee: 3000000 } },
    { clientId: 'b', data: { ...acc, stage: 'proposal_sent' as const, expectedFee: 2000000, nextContactAt: '2026-09-20' } },
    { clientId: 'c', data: { ...acc, stage: 'lost' as const, expectedFee: 5000000 } },
  ]
  const sum = summarizeAccounts(rows, T)
  check('영업 모아보기: 이탈은 진행에서 뺀다', sum.live === 2 && sum.contracted === 1, JSON.stringify(sum))
  check('영업 모아보기: 예상 수수료는 계약 전 건만', sum.pipelineFee === 2000000, String(sum.pipelineFee))
  check('영업 모아보기: 지난 연락을 센다', sum.overdue === 1, String(sum.overdue))

  const funnel = funnelOf(rows.map((r) => r.data.stage))
  check('퍼널: 앞 칸이 뒤 칸보다 크거나 같다', funnel.every((f, i) => i === 0 || f.count <= funnel[i - 1].count), JSON.stringify(funnel.map((f) => f.count)))
  check('퍼널: 첫 칸은 100%', funnel[0].rate === 100)
  check('전환율: 이탈을 뺀 진행 건 기준', conversionRate(rows.map((r) => r.data.stage)) === 50, String(conversionRate(rows.map((r) => r.data.stage))))

  const csv = accountsCsv([{ name: '한솔테크(주)', data: { ...acc, memo: '줄바꿈\n포함' } }])
  check('CSV: 머리줄과 한 줄', csv.split('\n').length === 2 && csv.startsWith('업체,단계'))
  check('CSV: 줄바꿈은 한 칸으로 눌러 쓴다', !csv.split('\n')[1].includes('\n') && csv.includes('줄바꿈 포함'))

  check('콘텐츠: 원본 주제 8개', CONTENT_SEEDS.length === 8)
  const ch = channelTexts(CONTENT_SEEDS[0])
  check('콘텐츠: 채널 네 가지 문구', ch.length === 4 && ch[0].text === CONTENT_SEEDS[0].title)
  check('콘텐츠: 콜드콜 문장에 주제가 들어간다', ch[3].text.includes(CONTENT_SEEDS[0].cat))
  check('콘텐츠: 벤치마킹은 단정하는 말을 누른다', benchmarkTitles('무조건 해야 합니다')[0] === '먼저 확인해야 할 해야 합니다', benchmarkTitles('무조건 해야 합니다')[0])
  check('콘텐츠: 빈 글은 아무것도 안 만든다', benchmarkTitles('   ').length === 0)
}


/* ---- 13. D-91 6단계: 모듈 잠금 (잠김 · 체험 · 열림) ---- */
{
  const T = '2026-09-23'
  const open = defaultAccess('employment')
  check('잠금: 기본은 열림', open.state === 'open' && canUse(open, T))
  const locked = { ...open, state: 'locked' as const }
  check('잠금: 잠그면 못 쓴다', !canUse(locked, T) && accessLabel(locked, T) === '잠김')

  const trial = { ...open, state: 'trial' as const, trialEndsAt: trialEndDate(T) }
  check('체험: 오늘부터 14일', trial.trialEndsAt === '2026-10-07' && TRIAL_DAYS === 14, trial.trialEndsAt)
  check('체험: 기간 안이면 쓴다', canUse(trial, T) && trialDaysLeft(trial, T) === 14)
  check('체험: 남은 날을 말로 적는다', accessLabel(trial, T).includes('14일 남음'), accessLabel(trial, T))

  const over = { ...open, state: 'trial' as const, trialEndsAt: '2026-09-01' }
  check('체험: 끝나면 못 쓴다', trialExpired(over, T) && !canUse(over, T) && accessLabel(over, T) === '체험 끝남')
}


/* ---- 14. D-92 목차 색 · 크레탑 좋아짐/나빠짐 색 ---- */
{
  for (const t of TOOLS.filter((x) => (x.sections?.length ?? 0) > 1)) {
    const secs = t.sections ?? []
    // 같은 묶음은 같은 색
    const byGroup = new Map<string, Set<string>>()
    for (const s of secs) {
      const g = s.group ?? '(없음)'
      if (!byGroup.has(g)) byGroup.set(g, new Set())
      byGroup.get(g)!.add(sectionAccent(s))
    }
    const one = [...byGroup.values()].every((v) => v.size === 1)
    check(`목차 색: ${t.label} — 같은 묶음은 한 색`, !secs.some((s) => s.group) || one)
    // 묶음끼리는 다른 색
    if (secs.some((s) => s.group)) {
      const colors = [...byGroup.values()].map((v) => [...v][0])
      check(`목차 색: ${t.label} — 묶음끼리 겹치지 않는다`, new Set(colors).size === colors.length, colors.join(','))
    }
    check(`목차 색: ${t.label} — 두 가지 색 이상`, new Set(secs.map(sectionAccent)).size >= 2)
  }
  check('목차 색: 설정은 늘 회색', TOOLS.flatMap((t) => t.sections ?? []).filter((s) => s.key === 'settings').every((s) => sectionAccent(s) === 'system'))

  check('크레탑 색: 매출 오르면 초록', changeColor('revenue', '상승') === CRETOP_C.ok)
  check('크레탑 색: 매출 내리면 빨강', changeColor('revenue', '하락') === CRETOP_C.err)
  check('크레탑 색: 부채비율 내리면 초록', changeColor('debtRatio', '하락') === CRETOP_C.ok)
  check('크레탑 색: 차입금 늘면 빨강', changeColor('shortTermBorrowings', '상승') === CRETOP_C.err)
  check('크레탑 색: 그대로면 회색', changeColor('revenue', '유지') === CRETOP_C.textM)
  check('크레탑 색: 한 줄 평 글상자는 빨강·초록 바탕', TREND_COMMENT_TONE.red.bg === '#FEF2F2' && TREND_COMMENT_TONE.green.bg === '#F0FDF4')
}

/* ---- 15. D-92 원본 화면 대역 — 주소 바꾸기 · 상담 기록 = 고객 운영 업체 ---- */
{
  check('연구소 주소: 고객사 상세는 ?cid=', labHref('/clients/c1') === '/tools/labcare/clients?cid=c1')
  check('연구소 주소: 점검·리포트', labHref('/clients/c1/check') === '/tools/labcare/check?cid=c1' && labHref('/clients/c1/report?month=2026-09').startsWith('/tools/labcare/reports?'))
  check('연구소 주소: 원본 ?client= 는 lab 으로 (OS 의 업체 열기와 안 겹치게)', labHref('/notes?client=c1') === '/tools/labcare/notes?lab=c1')
  check('연구소 주소: 설립서류·활동조사 이름 맞추기', labHref('/setup-documents') === '/tools/labcare/setup-docs' && labHref('/activity-survey') === '/tools/labcare/survey')
  check('정책자금 주소: 대시보드 → 상담 고객 관리', pfHref('/dashboard') === '/tools/policy-funding/customers')
  check('정책자금 주소: 고객 상세·리포트는 ?cid= (+ 업체 띠용 client, D-94)', pfHref('/customers/x') === '/tools/policy-funding/customers?cid=x&client=x' && pfHref('/customers/x/report') === '/tools/policy-funding/report?cid=x&client=x')
  check('정책자금 주소: 진단은 ?client= 를 그대로 (업체로 열기)', pfHref('/diagnosis?client=x') === '/tools/policy-funding/diagnosis?client=x')

  const os = { id: 'cli_a', companyName: '가나(주)', industry: '제조업', corporateNumber: '110111-1234569' } as never
  const old = customerFromRow('cli_a', { stage: '서류 요청', nextAction: '서류 받기', lastContactedAt: '2026-09-01', memo: 'm', topAgency: '기술보증기금', score: 71 }, os)
  check('상담 기록: D-91 기록도 원본 고객 모양으로 읽힌다', old.id === 'cli_a' && old.companyName === '가나(주)' && old.recommendedAgency === '기술보증기금' && old.stage === '서류 요청' && old.score === 71)
  check('상담 기록: 법인번호가 있으면 법인사업자', old.businessType === '법인사업자')
  check('상담 기록: 모르는 단계는 신규 DB', customerFromRow('cli_a', { stage: '???' }, os).stage === '신규 DB')
  check('D-216 상담 기록: 연락한 날을 모르면 빈 칸(오늘로 채우지 않음)', customerFromRow('cli_a', { stage: '1차 상담 완료' }, os).lastContactedAt === '' && old.lastContactedAt === '2026-09-01')

  resetPolicyStoreForTest([old], [os])
  const r = runDiagnosis(SAMPLE_INPUT)
  const c = buildCustomerFromDiagnosis(SAMPLE_INPUT, r, { clientId: 'cli_a' })
  check('진단 저장: 고객 id 는 고객 운영 업체 id', c.id === 'cli_a' && c.companyName === '가나(주)')
  check('진단 저장: 이미 상담 중이면 단계·메모를 이어 간다', c.stage === '서류 요청' && c.memo === 'm')
  check('진단 저장: 1순위 기관·점수가 새로 붙는다', c.recommendedAgency === r.topAgency && c.score === r.overallScore)
  check('진단 저장: 저장 전에는 명단이 그대로', getStoredCustomerById('cli_a')?.stage === '서류 요청')
  resetPolicyStoreForTest([], [])
}

/* ---- D-94: OS 안에서 자연스럽게 이어지게 ---- */
{
  // 다른 회사 보고서를 잘못 붙이지 않게
  const t = { companyName: '한솔테크(주)', businessNumber: '123-45-67890' }
  check('결과 회사: 사업자번호가 같으면 같은 회사', !subjectMismatch({ name: '다른이름', bizNo: '1234567890' }, t))
  check('결과 회사: 사업자번호가 다르면 다른 회사', subjectMismatch({ name: '한솔테크', bizNo: '9999999999' }, t))
  check('결과 회사: 번호가 없으면 (주)·㈜·띄어쓰기를 빼고 이름으로', !subjectMismatch({ name: '㈜ 한솔테크' }, t) && subjectMismatch({ name: '세방형(주)' }, t))
  check('결과 회사: 결과에 회사가 없으면 묻지 않는다', !subjectMismatch(undefined, t) && !subjectMismatch({}, t))

  // 창업감면 판정은 업체마다 따로 적힌다
  const store = new Map<string, string>()
  ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  }
  check('창업감면 저장: 업체 없이 쓰면 예전 칸 그대로', startupTaxKey(null) === STARTUP_TAX_STORAGE_KEY)
  check('창업감면 저장: 업체마다 다른 칸', startupTaxKey('cli_a') !== startupTaxKey('cli_b') && startupTaxKey('cli_a').startsWith('axmvp.tools.'))
  saveStartupTaxForm('cli_a', { ...EMPTY_FORM, businessType: '법인사업자' as typeof EMPTY_FORM.businessType })
  check('창업감면 저장: 한 업체의 답이 다른 업체로 새지 않는다', loadStartupTaxForm('cli_a')?.businessType === '법인사업자' && loadStartupTaxForm('cli_b') === null && loadStartupTaxForm(null) === null)

  // D-118: 영업 도구 모음은 영업 관리로 옮겨 갔다 — 예전 주소에 있어도 영업 관리 줄에 불이 켜지고, 머리줄에 도구 이름이 뜬다
  const review = moduleForPath('/tools/sales-kit/briefing')
  check('메뉴: 영업 도구 주소는 영업 관리 줄이 맡는다', review?.key === 'sales', review?.key)
  check('메뉴: 머리줄 이름은 영업 도구 모음', screenTitleForPath('/tools/sales-kit/briefing') === '영업 도구 모음', String(screenTitleForPath('/tools/sales-kit/briefing')))
  check('메뉴: 도구함 전체는 /tools 에서만 켜진다', moduleMatchLength({ path: '/tools', exact: true }, '/tools/cretop') === 0 && moduleForPath('/tools')?.key === 'tools')
  check('메뉴: 크레탑은 크레탑 줄', moduleForPath('/tools/cretop/core-check')?.path === '/tools/cretop')
}

/* ---- D-95: 배포 뒤 옛 조각 — 한 번만 새로고침 ---- */
{
  check('옛 조각 오류를 알아본다', isStaleChunkError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/CretopPage-a.js')))
  check('옛 조각 오류: 사파리 문구도', isStaleChunkError(new TypeError('Importing a module script failed.')))
  check('보통 오류는 옛 조각이 아니다', !isStaleChunkError(new Error('Cannot read properties of undefined')) && !isStaleChunkError(null))
  check(
    "D-743 조각 실패 신호에 저장 실패(500 · 끊김)가 실려 오면 새로 고치지 않는다 — 진짜 조각 실패 · CSS 만",
    !shouldReloadForPreloadError({ message: 'upstream connect error', code: '500' }) && !shouldReloadForPreloadError(new Error('저장하지 못했어요')) && !shouldReloadForPreloadError(new TypeError('Failed to fetch')) &&
      shouldReloadForPreloadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/a.js')) && shouldReloadForPreloadError(new Error('Unable to preload CSS for /assets/a.css')),
  )
  // D-1048 끊긴 것을 '새 버전' 으로 보고 새로 고치면 적던 글이 사라진다 — 까닭을 가린 뒤에만
  const gone = new TypeError('Failed to fetch dynamically imported module: https://x/assets/a1b2.js')
  const res = (ok: boolean, type: string, body = '') => () => Promise.resolve({ ok, headers: new Headers({ 'content-type': type }), text: () => Promise.resolve(body) })
  const cut = () => Promise.reject(new TypeError('Failed to fetch'))
  check('D-1048 오류 글에서 조각 주소를 읽는다 · 사파리는 없음', chunkUrlOf(gone) === 'https://x/assets/a1b2.js' && chunkUrlOf(new TypeError('Importing a module script failed.')) === '')
  check('D-1048 브라우저가 끊겼다고 하면 새로 고치지 않는다(서버에 묻지도 않음)', (await chunkFate(gone, { online: false, fetcher: res(false, '') })) === 'offline')
  check("D-1048 '연결됨' 인데 서버에 못 닿으면(지하 · 엘리베이터) 끊긴 것", (await chunkFate(gone, { online: true, fetcher: cut })) === 'offline')
  check('D-1048 조각이 그대로 있으면(잠깐 끊겼다 돌아옴) 새로 고치지 않는다', (await chunkFate(gone, { online: true, fetcher: res(true, 'application/javascript') })) === 'there')
  check('D-1048 서버에 그 조각이 없으면 새 배포(404 · 첫 화면 글로 답)', (await chunkFate(gone, { online: true, fetcher: res(false, 'text/plain') })) === 'gone' && (await chunkFate(gone, { online: true, fetcher: res(true, 'text/html; charset=utf-8') })) === 'gone')
  const safari = new TypeError('Importing a module script failed.')
  check('D-1048 주소를 모르면(사파리) 첫 화면이 같은 첫 조각을 쓰는지 본다', (await chunkFate(safari, { online: true, mainScript: '/assets/m1.js', fetcher: res(true, 'text/html', '<script src="/assets/m1.js">') })) === 'there' && (await chunkFate(safari, { online: true, mainScript: '/assets/m1.js', fetcher: res(true, 'text/html', '<script src="/assets/m2.js">') })) === 'gone' && (await chunkFate(safari, { online: true, mainScript: '/assets/m1.js', fetcher: cut })) === 'offline')
  const mem = new Map<string, string>()
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
  let reloads = 0
  const r = () => void (reloads += 1)
  check('처음이면 새로고침한다', reloadOnceForNewVersion(1_000_000, r, store) && reloads === 1)
  check('30초 안에 또 실패하면 다시 하지 않는다 (무한 새로고침 없음)', !reloadOnceForNewVersion(1_010_000, r, store) && reloads === 1)
  check('30초가 지나면 다시 한 번', reloadOnceForNewVersion(1_040_001, r, store) && reloads === 2)
}

/* ---- D-95: 브라우저 저장 공간이 가득 차도 '저장된 척' 하지 않는다 ---- */
await (async () => {
  const quota = Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError', code: 22 })
  check('저장 공간 초과 오류를 알아본다', isQuotaError(quota) && !isQuotaError(new Error('x')))
  const mem = new Map<string, string>()
  let full = false
  ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
    get length() {
      return mem.size
    },
    key: (i: number) => [...mem.keys()][i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw quota
      mem.set(k, v)
    },
    removeItem: (k: string) => void mem.delete(k),
  }
  await saveRow(null, 'd95test', 'rows', { clientId: 'c1', data: { n: 1 } })
  full = true
  let err: unknown = null
  try {
    await saveRow(null, 'd95test', 'rows', { clientId: 'c2', data: { n: 2 } })
  } catch (e) {
    err = e
  }
  check('가득 차면 저장이 실패로 돌아온다 (예전: 조용히 성공한 척)', err instanceof Error && (err as Error).name === 'StorageFullError', String(err))
  const rows = await listRows(null, 'd95test', 'rows')
  check('실패해도 이 창에서는 방금 것까지 보인다 (백업 받을 틈)', rows.length === 2, String(rows.length))
  full = false
  await saveRow(null, 'd95test', 'rows', { clientId: 'c3', data: { n: 3 } })
  const after = await listRows(null, 'd95test', 'rows')
  check('공간이 나면 다음 저장에 한꺼번에 다시 적힌다', after.length === 3 && JSON.parse(mem.get([...mem.keys()].find((k) => k.includes('d95test')) ?? '') ?? '[]').length === 3, String(after.length))
})()

/* ---- D-98: 테마를 바꾸면 영업·크레탑 팔레트가 새로고침 없이 따라간다 ---- */
{
  const palette = { blue: '#2563EB', blueBg: '#E8F1FE', ok: '#059669' }
  const btn = { background: palette.blue, border: `1px solid ${palette.blue}40` }
  const stages = [{ color: palette.blue, bg: palette.blueBg }, { color: palette.ok }]
  retint([palette, btn, stages], new Map([['#2563eb', '#7A2E4A'], ['#E8F1FE', '#FBF1F4']]))
  check('retint: 팔레트 값이 새 색으로', palette.blue === '#7A2E4A' && palette.blueBg === '#FBF1F4', JSON.stringify(palette))
  check('retint: 미리 담아 둔 단추 색·투명도 붙은 색도', btn.background === '#7A2E4A' && btn.border === '1px solid #7A2E4A40', JSON.stringify(btn))
  check('retint: 표 안의 표까지 · 뜻 있는 색(초록)은 그대로', stages[0].color === '#7A2E4A' && stages[0].bg === '#FBF1F4' && stages[1].color === '#059669', JSON.stringify(stages))
  const swap = { a: '#111111', b: '#222222' }
  retint([swap], new Map([['#111111', '#222222'], ['#222222', '#333333']]))
  check('retint: 옛 색→새 색이 다른 옛 색과 겹쳐도 한 번만 바뀐다', swap.a === '#222222' && swap.b === '#333333', JSON.stringify(swap))

  const g = globalThis as unknown as { document?: unknown; getComputedStyle?: unknown }
  const had = { document: g.document, gcs: g.getComputedStyle }
  const vars: Record<string, string> = { '--color-brand-600': '#0F766E', '--color-brand-50': '#F0FDFA' }
  g.document = { documentElement: {} }
  g.getComputedStyle = () => ({ getPropertyValue: (n: string) => vars[n] ?? '' })
  try {
    const C = { blue: '#0F766E', blueBg: '#F0FDFA' }
    const table = { 진행중: [C.blue, C.blueBg] }
    const sync = brandSync({ blue: ['600', '#2563EB'], blueBg: ['50', '#E8F1FE'] }, [C, table])
    check('brandSync: 테마가 그대로면 아무것도 안 바꾼다', sync() === false && C.blue === '#0F766E')
    vars['--color-brand-600'] = '#7A2E4A'
    vars['--color-brand-50'] = '#FBF1F4'
    check('brandSync: 테마를 바꾸면 true', sync() === true)
    check('brandSync: 팔레트·표가 새 테마색', C.blue === '#7A2E4A' && table.진행중[0] === '#7A2E4A' && table.진행중[1] === '#FBF1F4', JSON.stringify([C, table]))
    check('brandSync: 한 번 고친 뒤 다시 부르면 그대로', sync() === false)

    // D-99: 새 창·내려받는 보고서 HTML — 만드는 순간의 테마색 (지금 테마: 버건디 600 #7A2E4A · 50 #FBF1F4)
    const html = '<h1 style="border-bottom:3px solid #2563EB">x</h1><div style="background:#eff6ff;color:#059669;box-shadow:0 0 0 3px rgba(37,99,235,0.2)">y</div>'
    const themed = themeHtml(html)
    check('themeHtml: 원본 파랑 #2563EB → 지금 테마 600', themed.includes('#7A2E4A') && !/#2563eb/i.test(themed), themed)
    check('themeHtml: 옅은 파랑(소문자여도) → 테마 50', themed.includes('#FBF1F4') && !/#eff6ff/i.test(themed), themed)
    check('themeHtml: rgba 파랑 → 테마색 rgb', themed.includes('rgba(122,46,74,0.2)'), themed)
    check('themeHtml: 뜻 있는 색(초록 수수료)은 그대로', themed.includes('#059669'))
  } finally {
    g.document = had.document
    g.getComputedStyle = had.gcs
  }
}

/* ---- D-101: 원본 모듈 읽는 이름 ---- */
check('기호 단추 이름: 🔍 → 검색 · + → 추가 · ⋮ → 더 보기 · ✕ → 닫기', symbolButtonName('🔍') === '검색' && symbolButtonName(' + ') === '추가' && symbolButtonName('⋮') === '더 보기' && symbolButtonName('✕') === '닫기')
check('기호 단추 이름: 글자가 있으면 손대지 않는다', symbolButtonName('+ 업체 추가') === null && symbolButtonName('🔍 검색') === null && symbolButtonName('Aa') === null)
check('기호 단추 이름: 모르는 기호는 지어내지 않는다', symbolButtonName('🎁') === null)
check('칸 이름: 뒤 콜론·별표를 떼고 짧게', cleanLabelText('업체명 *') === '업체명' && cleanLabelText(' 사업자등록번호: ') === '사업자등록번호')
check('고르기 칸 이름: 첫 항목이 제목 — 콜론 앞 · 그림 글자 뺌', selectCaptionText('필터: 전체') === '필터' && selectCaptionText('🗂️ 전체 업체 기준') === '전체 업체 기준', `${selectCaptionText('필터: 전체')} ${selectCaptionText('🗂️ 전체 업체 기준')}`)
check('칸 이름: 설명문처럼 긴 글은 이름으로 쓰지 않는다', cleanLabelText('가'.repeat(41)) === null && cleanLabelText('123') === null && cleanLabelText('') === null)

/* ---- D-101: 고객 설문 개인정보 안내문에서 우리끼리 할 말을 뺀다 ---- */
{
  const old = '본 설문은 담당 컨설턴트가 귀사의 업무 진단을 위해 응답 내용을 내부적으로만 활용합니다. 수집 항목은 응답자 성명·직책·연락처 및 설문 응답이며, 실제 운영 전 개인정보 처리 문구는 법적 검토가 필요합니다.'
  const shown = customerPrivacyText(old)
  check('고객 안내문: 예전 기본 문구의 법적 검토 문장이 빠진다', !shown.includes('법적 검토'), shown)
  check('고객 안내문: 남은 문장이 자연스럽게 끝난다', shown.endsWith('설문 응답입니다.'), shown)
  check('고객 안내문: 대표가 직접 쓴 문구는 그대로', customerPrivacyText('응답은 진단에만 씁니다.') === '응답은 진단에만 씁니다.')
}


/* ---------------- D-134 결과 ↔ 업체 상세 ---------------- */
{
  let r = normalizeClientOps({ id: 'z1', companyName: '묶음', workspaceId: null })
  r = withToolResult(r, { toolKey: 'policy-funding', title: '정책자금 진단', verdict: null, verdictLabel: '가능성 보통', summary: 'a', data: null, openPath: '/tools/policy-funding?client=z1' })
  r = withToolResult(r, { toolKey: 'tax', title: '세금', verdict: null, verdictLabel: '퇴직', summary: 'b', data: null })
  r = withToolResult(r, { toolKey: 'policy-funding', title: '정책자금 진단', verdict: null, verdictLabel: '가능성 높음', summary: 'c', data: null, openPath: '/tools/policy-funding/diagnosis?client=z1&x=1' })
  const g = toolResultGroups(r.toolResults)
  check('묶음: 모듈마다 한 묶음 · 최근 쓴 모듈이 앞', g.length === 2 && g[0].toolKey === 'policy-funding' && g[1].toolKey === 'tax')
  check('묶음: 가장 최근 것이 앞 · 지난 것 1개', g[0].latest.verdictLabel === '가능성 높음' && g[0].older.length === 1 && g[0].older[0].verdictLabel === '가능성 보통')
  check('지난 결과: 모듈 줄에 가장 최근 것', latestToolResult(r, 'policy-funding')?.verdictLabel === '가능성 높음' && latestToolResult(r, 'labcare') === null)
  check('만든 화면: 앱 안 주소만 남는다', r.toolResults[0].openPath === '/tools/policy-funding/diagnosis?client=z1&x=1')
  check('만든 화면: 바깥 주소 · 스크립트는 버린다', safeOpenPath('https://evil.example/x') === '' && safeOpenPath('javascript:alert(1)') === '' && safeOpenPath('/tools/x?a=<b>') === '' && safeOpenPath('//evil.example') === '')
  const round = normalizeClientOps(JSON.parse(JSON.stringify(r)) as Record<string, unknown>)
  check('만든 화면: 저장 → 다시 읽어도 남는다 · 없던 결과는 없음', round.toolResults[0].openPath === r.toolResults[0].openPath && round.toolResults[1].openPath === undefined)
  const id = r.toolResults[0].id
  const hung = withToolResultDeadline(r, id, { date: '2026-10-05', title: '정책자금 신청 서류 준비', note: '정책자금 진단 결과에서' })
  check('할 일 걸기: 그 결과의 기한으로 → 달력 · 오늘', hung.toolResults[0].deadlines.length === 1 && hung.toolResults[0].deadlines[0].title === '정책자금 신청 서류 준비')
  check('할 일 걸기: 활동 기록에 남는다', hung.activity[0]?.text.includes('정책자금 신청 서류 준비') === true)
  check('할 일 걸기: 같은 날 · 같은 글은 두 번 안 걸린다', withToolResultDeadline(hung, id, { date: '2026-10-05', title: '정책자금 신청 서류 준비', note: '' }).toolResults[0].deadlines.length === 1)
  check('할 일 걸기: 날짜 · 글이 이상하면 그대로', withToolResultDeadline(r, id, { date: '10/5', title: 'x', note: '' }) === r && withToolResultDeadline(r, id, { date: '2026-10-05', title: '  ', note: '' }) === r && withToolResultDeadline(r, 'none', { date: '2026-10-05', title: 'x', note: '' }) === r)
  const again = withToolResult(hung, { toolKey: 'policy-funding', title: '정책자금 진단', verdict: null, verdictLabel: '다시', summary: '', data: null })
  check('할 일 걸기: 다시 진단해도(기한 없는 결과) 걸어 둔 할 일은 남는다', again.toolResults[1].deadlines.length === 1)
  const withCalc = withToolResult(hung, { toolKey: 'policy-funding', title: '정책자금 진단', verdict: null, verdictLabel: '회차', summary: '', data: null, deadlines: [{ date: '2026-11-01', title: '신청', note: '' }] })
  check('할 일 걸기: 도구가 기한을 새로 심어도 사람이 건 할 일은 남는다', withCalc.toolResults[1].deadlines.length === 1 && withCalc.toolResults[1].deadlines[0].todo === true && withCalc.toolResults[0].deadlines.length === 1)
  check('할 일 걸기: 저장 → 다시 읽어도 할 일 표시가 남는다', normalizeClientOps(JSON.parse(JSON.stringify(hung)) as Record<string, unknown>).toolResults[0].deadlines[0].todo === true)
}


/* ---------------- D-135 업체 ↔ AX 스튜디오 고객사 ---------------- */
{
  const rec = normalizeClientOps({
    id: 'cli_ax', companyName: '한솔테크(주)', workspaceId: null, businessNumber: '123-45-67890', corporateNumber: '110111-1234569',
    industry: '제조업', businessAddress: '경기도 성남시 분당구 판교로 1', establishedAt: '2015-03-02', employeeCount: '12명',
    contactName: '김대표', contactPhone: '010-1111-2222', contactEmail: 'ceo@example.com',
  })
  const input = orgInputFromClient(rec)
  check('AX 고객사: 업체 정보로 칸을 채운다', input.name === '한솔테크(주)' && input.businessRegistrationNumber === '123-45-67890' && input.industry === '제조업' && input.foundedAt === '2015-03-02' && input.employeeCount === 12 && input.address.startsWith('경기도') && input.primaryContact.phone === '010-1111-2222', JSON.stringify(input))
  check('AX 고객사: 법인 · 지역 · 끈', input.businessType === 'corporation' && input.region === '경기' && input.clientOpsId === 'cli_ax', `${input.businessType} ${input.region}`)
  const org = (o: Partial<Organization>): Organization => ({ ...input, clientOpsId: undefined, id: 'o', createdAt: '', updatedAt: '', archivedAt: null, ...o })
  const linked = org({ id: 'o1', clientOpsId: 'cli_ax', businessRegistrationNumber: '' })
  const sameBn = org({ id: 'o2', businessRegistrationNumber: '1234567890' })
  const nameOnly = org({ id: 'o3', businessRegistrationNumber: '', name: '한솔테크(주)' })
  const otherLinked = org({ id: 'o4', clientOpsId: 'cli_other', businessRegistrationNumber: '123-45-67890' })
  check('찾기: 끈이 있으면 그 고객사', findOrgForClient(rec, [sameBn, linked])?.id === 'o1')
  check('찾기: 끈이 없으면 사업자번호가 같은(하이픈 무관) 고객사', findOrgForClient(rec, [nameOnly, sameBn])?.id === 'o2')
  check('찾기: 이름만 같으면 잇지 않는다 · 다른 업체와 이어진 고객사도 아님', findOrgForClient(rec, [nameOnly, otherLinked]) === null)
  check('찾기: 사업자번호가 없거나 짧으면 끈으로만', findOrgForClient({ id: 'x', businessNumber: '' }, [sameBn]) === null)
  check('찾기: 보관한 고객사는 아님', findOrgForClient(rec, [{ ...linked, archivedAt: '2026-01-01' }]) === null)
  const gaps = orgGapsFromClient(org({ id: 'o5', industry: '', address: '서울 어딘가', foundedAt: null, employeeCount: null, businessRegistrationNumber: '123-45-67890' }), rec)
  check('채우기: 빈 칸만(고객사에서 적은 주소는 그대로) · 끈 잇기', gaps.industry === '제조업' && gaps.address === undefined && gaps.foundedAt === '2015-03-02' && gaps.employeeCount === 12 && gaps.clientOpsId === 'cli_ax', JSON.stringify(gaps))
  check('채우기: 다 차 있고 이어져 있으면 바꿀 것 없음', Object.keys(orgGapsFromClient(linked, rec)).length === 1 && Object.keys(orgGapsFromClient({ ...linked, businessRegistrationNumber: '123-45-67890' }, rec)).length === 0)
}

/* ---- D-165: 업체 없이 쓰는 도구 칸 — 작업공간마다 따로 · 업종은 업태/종목으로 · 직원 수는 첫 숫자 ---- */
{
  const store = new Map<string, string>()
  ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
    get length() {
      return store.size
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  }
  store.set('axmvp.tools.policyFunding', '{"company":"대표 쪽"}')
  check('D-165 로컬 모드(작업공간 없음)는 예전 칸 그대로', sharedToolKey('axmvp.tools.policyFunding', null) === 'axmvp.tools.policyFunding' && store.has('axmvp.tools.policyFunding'))
  const kA = sharedToolKey('axmvp.tools.policyFunding', 'ws-A')
  check('D-165 처음 연 작업공간 칸으로 예전 값을 옮긴다(잃지 않음)', kA === 'axmvp.tools.policyFunding@ws.ws-A' && store.get(kA) === '{"company":"대표 쪽"}' && !store.has('axmvp.tools.policyFunding'))
  const kB = sharedToolKey('axmvp.tools.policyFunding', 'ws-B')
  check('D-165 다른 작업공간에는 그 값이 보이지 않는다', store.get(kB) === undefined && store.get(kA) === '{"company":"대표 쪽"}')
  check('D-165 칸 이름은 여전히 axmvp.tools. 로 시작(백업 · 사람별 금고)', kB.startsWith('axmvp.tools.'))

  const base = normalizeClientOps({ id: 'x', companyName: '가', industry: '', businessCategory: '제조업', businessItem: '정밀기계', employeeCount: '12명(2025.6 기준)' } as Record<string, unknown>)
  check('D-165 업종 칸이 비면 업태 · 종목으로(업체 카드와 같은 업종)', clientFacts(base, new Date('2026-09-23T00:00:00')).industryText === '제조업 · 정밀기계', clientFacts(base, new Date('2026-09-23T00:00:00')).industryText)
  check('D-165 고용지원금 직원 수: 첫 숫자만(1220256 이 아님)', osCompanyDefaults(base).empCount === '12', osCompanyDefaults(base).empCount)
}

/* ---- D-224: 정책자금 — 저장 실패를 '저장됨' 으로 보이지 않게 · 진단 문장 조사 ---- */
{
  const os = { id: 'cli_pf', companyName: '라마(주)', industry: '제조업' } as never
  resetPolicyStoreForTest([], [os])
  const r = runDiagnosis(SAMPLE_INPUT)
  const c = buildCustomerFromDiagnosis(SAMPLE_INPUT, r, { clientId: 'cli_pf' })
  const store = new Map<string, string>()
  let failing = false
  ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
    get length() {
      return store.size
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (failing) {
        const e = new Error('quota')
        e.name = 'QuotaExceededError'
        throw e
      }
      store.set(k, v)
    },
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  }
  const ok = await saveCustomer(c)
  check('D-224 정책자금 저장: 저장되면 true(화면이 그때 저장됨이라고 말한다)', ok === true, String(ok))
  failing = true
  const bad = await saveCustomer({ ...c, memo: '실패할 메모' })
  check('D-224 정책자금 저장: 실패하면 false(예전: 실패를 삼키고 저장됨)', bad === false, String(bad))
  check('D-224 정책자금 저장: 실패해도 화면(명단)에는 적은 것이 남는다', getStoredCustomerById('cli_pf')?.memo === '실패할 메모')
  failing = false
  resetPolicyStoreForTest([], [])

  // 진단 문장 — 기관 · 회사 이름 뒤 조사가 받침에 맞게(예전: '신용보증기금이(가)' · '…재단가' · '…회사는' 고정)
  const texts = [SAMPLE_INPUT, DEFAULT_INPUT, { ...SAMPLE_INPUT, companyName: '하나로' }, { ...SAMPLE_INPUT, companyName: '미래산업' }]
    .map((i) => JSON.stringify(runDiagnosis(i as DiagnosisInput)))
    .join('\n')
  const awkward = texts.match(/이\(가\)|을\(를\)|은\(는\)|과\(와\)|(기금|재단|공단|금융)(가|는|와) /g) ?? []
  check('D-224 진단 문장: 이(가) · 을(를) · 받침과 안 맞는 조사 0', awkward.length === 0, awkward.slice(0, 5).join(' | '))
}

/* ---- D-237: 정책자금 결과서 — [기록에 붙이기] 만 누른 업체도 마지막 진단으로 ---- */
{
  const os = { id: 'cli_rp', companyName: '사바(주)', industry: '제조업' } as never
  resetPolicyStoreForTest([], [os])
  check('D-237 결과서: 저장한 상담도 붙인 진단도 없으면 null(진단하기 안내로)', reportCustomerFor('cli_rp', []) === null && reportCustomerFor('cli_rp', undefined) === null)
  const tr = (toolKey: string, input: unknown, createdAt: string) => ({ id: `r_${createdAt}`, toolKey, title: '', verdict: null, verdictLabel: '', summary: '', data: { input }, deadlines: [], createdAt, publishedUpdateId: null })
  const newer: DiagnosisInput = { ...SAMPLE_INPUT, companyName: '사바' }
  // 새것이 앞(withToolResult 가 앞에 붙인다) — 다른 모듈 결과 · 입력 없는 결과는 건너뛴다
  const results = [tr('employment', { x: 1 }, '2026-10-17T01:00:00.000Z'), tr('policy-funding', null, '2026-10-16T05:00:00.000Z'), tr('policy-funding', newer, '2026-10-16T01:00:00.000Z'), tr('policy-funding', DEFAULT_INPUT, '2026-10-01T01:00:00.000Z')] as never
  const fromAttach = reportCustomerFor('cli_rp', results)
  const want = runDiagnosis(newer)
  check('D-237 결과서: 붙이기만 했어도 마지막으로 붙인 정책자금 진단으로', !!fromAttach?.diagnosisResult && fromAttach.id === 'cli_rp' && fromAttach.companyName === '사바(주)' && fromAttach.recommendedAgency === want.topAgency && fromAttach.score === want.overallScore, fromAttach?.recommendedAgency)
  check('D-237 결과서: 진단일은 붙인 날(오늘 아님)', fromAttach?.lastContactedAt === todayStr(new Date('2026-10-16T01:00:00.000Z')), fromAttach?.lastContactedAt)
  check('D-237 결과서: 붙인 진단으로 그려도 명단(상담 저장)은 그대로', getStoredCustomerById('cli_rp') === undefined)
  const saved = buildCustomerFromDiagnosis(DEFAULT_INPUT, runDiagnosis(DEFAULT_INPUT), { clientId: 'cli_rp' })
  resetPolicyStoreForTest([saved], [os])
  check('D-237 결과서: 상담으로 저장한 진단이 있으면 그것이 먼저', reportCustomerFor('cli_rp', results) === saved)
  resetPolicyStoreForTest([customerFromRow('cli_rp', { stage: '서류 요청', memo: '옛 메모' }, os)], [os])
  const merged = reportCustomerFor('cli_rp', results)
  check('D-237 결과서: 진단 없는 옛 상담 줄 + 붙인 진단 → 진단은 붙인 것 · 단계 · 메모는 상담 줄', !!merged?.diagnosisResult && merged.stage === '서류 요청' && merged.memo === '옛 메모', merged?.stage)
  resetPolicyStoreForTest([], [])
}

/* ---- D-237: 내 콘텐츠 촬영일 · 게시일 → 오늘 화면 '다가오는 마감 · 약속'(3일 안) ---- */
{
  const T = '2026-10-18'
  const idea = (id: string, status: string, shootDate: string, publishDate: string) => ({ id, topic: `주제 ${id}`, status, shootDate, publishDate })
  const ideas = [
    idea('a', 'selected', '2026-10-18', '2026-10-21'),
    idea('b', 'filmed', '2026-10-19', '2026-10-20'),
    idea('c', 'published', '2026-10-19', '2026-10-19'),
    idea('d', 'script', '2026-10-22', ''),
    idea('e', 'idea', '2026-10-17', 'nope'),
  ]
  const items = contentAgenda(ideas, T)
  const got = items.map((x) => `${x.title}|${x.kindLabel}|${x.date}`).sort()
  check('D-237 내 콘텐츠: 3일 안 촬영(찍기 전만) · 게시(올리기 전만) — 찍은 것 촬영 · 올린 것 · 3일 넘은 것 · 지난 날 · 이상한 날짜 뺌', JSON.stringify(got) === JSON.stringify(['주제 a|게시 예정|2026-10-21', '주제 a|촬영 예정|2026-10-18', '주제 b|게시 예정|2026-10-20']), got)
  check('D-237 내 콘텐츠: 누르면 내 콘텐츠 탭 · 업체 없음 · 오늘은 daysLeft 0', items.every((x) => x.href === '/marketing?view=make' && x.clientId === null && x.kind === 'content') && items.find((x) => x.kindLabel === '촬영 예정')?.daysLeft === 0)
  const agenda = buildAgenda({ schedule: [], journal: [], clientNames: new Map(), prospectIds: new Set(), today: T, extra: items })
  check('D-237 오늘 화면: 업체 일과 같은 날짜 순으로 섞임', agenda.map((x) => x.date).join() === '2026-10-18,2026-10-20,2026-10-21', agenda.map((x) => x.date))
}

console.log(`\ntools: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
