/**
 * MIRAE AI LAB OS 통합 재구축 · 계약 테스트
 *  - 브랜드 설정 · 모듈/서비스 레지스트리
 *  - 업무 일기 순수 함수
 *  - 오늘 브리핑(Top 3 규칙·하루 정리·돈·자금)
 *  - 고객 브릿지 순수 함수(정렬·요약·고객 투영 allowlist)
 * 실행: npm run test:mirae-os
 */

import { brand, documentTitle } from '../../brand/brand.config'
import { UI_THEMES, isThemeKey } from '../../lib/uiTheme'
import { uiPreferencesRepository } from '../../repositories/uiPreferencesRepository'
import { readRaw, writeRaw } from '../../storage/localStore'
import { MODULES, MODULE_GROUPS, NAV_SHORTCUTS, enabledModulesByGroup, isPilotHiddenPath, moduleForPath, navParentForPath, navPathForSidebar, screenGroupForPath, screenTitleForPath } from '../../config/moduleRegistry'
import { identityFromSession } from '../../auth/currentUser'
import { routeCrumbs } from '../../lib/wayfinding'
import { CLIENT_FLOW, TOOL_FLOWS, flowPosition } from '../../content/flowSteps'
import { CLIENT_DETAIL_TABS } from '../../config/clientDetailTabs'
import { FUTURE_ITEMS } from '../../config/capabilityStatus'
import { REVIEW_HUB_PATH, TOOLS, liveTools, plannedTools, reviewTools, searchTools } from '../../config/toolRegistry'
import { formatClockDate, formatClockTime } from '../../components/layout/HeaderClock'
import {
  CUSTOMER_STAGE_ORDER,
  SERVICE_REGISTRY,
  enabledServices,
  stageToOffer,
  suggestCustomerStage,
  suggestServiceForProduct,
} from '../../config/serviceCatalog'
import { applyJournalFilter, dueFollowUps, postponedDue, shiftDate, weekStart } from '../journalService'
import { wonOf } from '../../lib/format'
import {
  buildDaySummary,
  buildFundingDeadlines,
  buildMoneySignals,
  buildTopActions,
  daySummaryText,
  hardDeadlineActions,
} from '../dailyBriefService'
import { DOC_CHANGED, EVENT_TYPE_LABEL, answerRequest, archiveUpdate, buildProjection, closeDocumentEvents, closeRequestEvents, createLink, documentIdOfEvent, documentReviewPath, eventSummary, isOpenEvent, listDocumentsForLinks, listEvents, listOpenRequests, listPendingActions, listPendingDocuments, listRequestsForLinks, listUpdatesForLinks, openRequestIdsAmong, publishUpdate, requestAnswerPath, requestDocument, requestIdOfEvent, resolveRequestById, reviewDocument, seedDemoRequest, seedDemoUpload, sortEvents, unreviewedDocumentIdsAmong, updateEvent, waitingDays, waitingLevel } from '../customerBridgeService'
import signupSql from '../../../supabase/migrations/20260925000014_signup_event.sql?raw'
import hardenSql from '../../../supabase/migrations/20261004000016_security_hardening.sql?raw'
import publicLinksSql from '../../../supabase/migrations/20261005000017_public_links_hardening.sql?raw'
import { buildClientReport, reportFrom, reportKakao } from '../clientReport'
import { documentsWithExpiry } from '../clientOpsAlerts'
import { careItemFor, careList, careMessage, careSnoozeUntil, lastTouchOf, nextAnniversary, withCareContact, withCareSnooze } from '../clientCare'
import staffLookupSql from '../../../supabase/migrations/20261006000018_staff_customer_lookup.sql?raw'
import { normalizeClientOps, withContract, withCustomField, withFee, withNewFee, withNewFunding, withService, withoutCustomField, withoutFee } from '../clientOpsService'
import {
  contractAgeShort,
  contractAgeText,
  doneWorks,
  monthlyPremiumTotal,
  monthsSinceContract,
  summarizeContract,
} from '../contractSummary'
import type { ClientOpsRecord, OpsAlert } from '../../types/clientOps'
import { ensureCustomServiceCatalog, mergeServices, normalizeCustomService, toServiceMeta } from '../customServiceService'
import { buildKpis, kpisByGroup, kpiStatusSummary } from '../kpiService'
import { bsWon, netIncomeSlots, svCurrent, svDefaults, svLoad, svMerge, svSave, svSummaryLines } from '../../tools/cretop/mini/stockValueCalc.js'
import { builtinForLabel, numberKindForCustom, profileFields, profileFieldsByGroup, regionOf } from '../clientOpsProfile'
import { CONTRACT_STAGE_ORDER, CONTRACT_STAGE_CHOICES,
  CONTRACT_STAGE_LABEL, contractStageOf, statusForStage } from '../../types/clientOps'
import { UPCOMING_PRODUCTS } from '../../config/upcomingProducts'
import type { ClientOpsStatus, ContractStage } from '../../types/clientOps'
import { buildClientAlerts, clientOpsProgress } from '../clientOpsAlerts'
import {
  countContractClients,
  daysInStage,
  groupBySalesStage,
  importLegacySalesAccounts,
  isContractClient,
  isProspect,
  normalizeSales,
  salesStageFrom,
  salesInFlow,
  salesStageOf,
  stageReached,
  withNewProspect,
  withSalesInfo,
  withSalesStage,
} from '../salesPipeline'
import { closingRoundOf, salesMoveBlocked, salesStageLabelOf, withClosingRound } from '../salesPipeline'
import { SALES_FLOW_STAGES, SALES_STAGE_ORDER } from '../../types/clientOps'
import { SALES_TABS, SALES_TAB_PATHS } from '../../config/salesTabs'
import {
  CUST_FLAGS,
  MEETING_THEMES,
  STRATEGY_LIBRARY,
  analyzeTranscript,
  buildLeadPlan,
  buildMeetingPlan,
  followUpKakao,
  recommendedStrategiesFor,
  scoreLead,
  scoreTier,
} from '../salesEngine'
import { engineIndustry, factSalesDefaults, interestsFromIssues, liveRoundOf, missingDocSlots, profileFromMemo, roundForStage, stageAfterMeeting, toEngineItem, withDocSlots, withMeetingNote, withSalesProfile } from '../salesMeeting'
import { withFactValue } from '../customerFacts'
import { PATH_TO_KIND, agentRateOf, contractCloseDraft, contractGap, contractedNamesOf, servicesForProducts, withContractClose } from '../salesContract'
import { withInboxPayload } from '../inboxToSales'
import salesAppSource from '../../tools/salesKit/orig/SalesApp.jsx?raw'
import cretopCompanyText from '../../../e2e/fixtures/cretop-company.txt?raw'
import { analyzeCretopText } from '../../tools/cretop/mini/analysisCore.js'
import { applyCretopToClient, tidyCompanyName, companyKey, cretopForMeeting, cretopResultInput, cretopTier, digestCretop, findClientForCretop, meetingPicks, normalizeEstablished, FLOW_ROUND } from '../salesCretop'
import { SALES_PATH_INFO, buildJourney, journeyTools, requestedDocsStatus, withSalesPath } from '../salesJourney'
import { withToolResult } from '../clientOpsService'
import { NEXT_QUICK_DAYS, addDaysLocal, friendlyDate, nextSuggestions, relativeDay, withNextAction } from '../clientOpsNextAction'
import { suggestsFirstMeeting } from '../apptKind'
import { buildClientSchedule } from '../clientOpsSchedule'
import { agendaWhen, buildAgenda } from '../upcomingAgenda'
import { withToolDeadlineDone } from '../toolResultGroups'
import { localDateOf } from '../../lib/appClock'
import { KR_PUBLIC_HOLIDAYS, addDaysOff, daysOffByDate, listDaysOff, missingPublicHolidays, holidayYearToAdd, monthWorkdays, prevWorkday, rangeDates, removeDayOff, toDayOff, weekdayOf } from '../daysOff'
import { repeatDates } from '../repeatDates'
import { feeStateOf, fundingFactsOf, moneyPlanOf, isWaiting } from '../feeStatus'
import { planLines, recommendedMethod, withContractPlan } from '../contractPlan'
import { trialEndDate } from '../moduleAccess'
import {
  CONTRACT_CHECKLIST,
  DEFAULT_PACKAGES,
  PKG_CATEGORIES,
  PROPOSAL_STATES,
  REQUIRED_DOCS,
  affordability,
  buildProposal,
  buildScopeDoc,
  insuranceSim,
  manToText,
  matchPackages,
} from '../salesProposal'
import { CRETOP_WEAPONS, PROPOSAL_TOPICS, TAX_STRATEGIES } from '../salesLibrary'
import { customersForTopic, lastSalesTouch, salesActionPath, salesRisks } from '../salesSignals'
import { buildVisitReport } from '../salesProposal'
import { catalogWithPrices, cleanPrices, feeSum, toProposalItem, withContractFromProposal, withContractPrep, withProposal } from '../salesOffer'
import { digitsOf, formatNumberOf, numberSegments } from '../../lib/format'
import { agentLedger, agentLedgerTotals, agentShares, feeMathOf, feeTotals, marginPct, marginText, netAmountOf } from '../feeMath'
import { CLIENT_FILTER_ORDER, filterClients, isClientFilterKey, matchesClientFilter } from '../clientOpsFilter'
import { CLIENT_SORT_ORDER, activityScore, isClientSortKey, sortClients } from '../clientOpsSort'
import { clientSearchText, matchesClientSearch, searchHit } from '../clientOpsSearch'
import { allDocumentMetas, customDocumentMeta, documentMetaOf, makeCustomDocumentKey } from '../clientOpsDocuments'
import { withCustomDocument, withDocument, withoutCustomDocument } from '../clientOpsService'
import { documentStatus } from '../clientOpsAlerts'
import { DOCUMENTS } from '../../content/clientOpsCatalog'
import { isCustomDocumentKey } from '../../types/clientOps'
import { classifyDocument, findIssuedDate, KNOWN_EXTRA_DOCS } from '../docClassify'
import { lawBasis, lawBasisStatus } from '../lawBasis'
import taxCalcSrc from '../taxCalc.ts?raw'
import { TAX_CALCULATORS, calculatorOf, unlistedShareValuation, computeSalary, corpTaxLocal, corpTaxNational, defaultValues, giftDeduction, incomeTax9, inheritGiftTax, oldBracketTax, pct, salaryBracketTax, won, yearsRoundUp9 } from '../taxCalc'
import { formatYmd, profileAsText, yearsInBusiness } from '../clientOpsProfile'
import { SERVICE_STATUS_ORDER, isServiceOpen, isServiceNotApplicable, normalizeServiceStatus } from '../../content/clientOpsCatalog'
import { BUILTIN_SERVICES, SERVICES, builtinServicesHidden, clearBuiltinServiceUse, isServiceTouched, noteBuiltinServiceUse, registerCustomServices, setBuiltinServicesHidden } from '../../content/clientOpsCatalog'
import type { CustomerEvent, JournalEntry, PortalClientLink, PortalDocument, PortalRequest, PortalUpdate } from '../../types/bridge'
import { compactName, compareCompanyName, entityKindOf, orderForPicker, pickerGroups } from '../clientOrder'

let passed = 0
let failed = 0
function check(name: string, cond: boolean, detail?: string): void {
  if (cond) passed += 1
  else {
    failed += 1
    console.error(`FAIL: ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

const TODAY = '2026-09-03'

/* ------------------------------------------------------------------ */
/* 1. 브랜드 · 테마                                                       */
/* ------------------------------------------------------------------ */
check('brand: 제품명이 Factory 를 포함하지 않는다', !/factory/i.test(brand.productName + brand.productNameKo + brand.productSubtitle))
check('brand: 기본 테마는 9종 중 하나', isThemeKey(brand.defaultThemeId))
check('brand: 기본 테마는 onyx-gold(D-186)', brand.defaultThemeId === 'onyx-gold')
check('brand: 고객 플랫폼 URL 은 https', brand.customerPlatformUrl.startsWith('https://'))
check('brand: 로고 경로는 /brand 아래', brand.logoLight.startsWith('/brand/') && brand.logoDark.startsWith('/brand/'))
check('brand: 문서 제목 형식', documentTitle('오늘') === `오늘 | ${brand.productName}` && documentTitle() === brand.productName)
check('theme: 9종', UI_THEMES.length === 9 && new Set(UI_THEMES.map((t) => t.key)).size === 9)
// D-186: 기본 색은 오닉스 골드 — 처음 들어온 사람 · 예전에 저절로 저장된 딥 틸 · 직접 고른 딥 틸
{
  const K = 'axmvp.ui.preferences'
  const before = readRaw(K)
  const put = (v: unknown) => writeRaw(K, typeof v === 'string' ? v : JSON.stringify(v))
  writeRaw(K, '{')
  check('theme: 깨진 저장값 → 오닉스 골드', uiPreferencesRepository.get().theme === 'onyx-gold')
  put({ textScale: 'large', theme: 'deep-teal', updatedAt: 'x' })
  check('theme: 글자 크기와 함께 저절로 저장된 딥 틸 → 오닉스 골드(글자 크기는 그대로)', uiPreferencesRepository.get().theme === 'onyx-gold' && uiPreferencesRepository.get().textScale === 'large')
  put({ theme: 'navy-gold' })
  check('theme: 직접 고른 다른 테마(네이비 골드)는 그대로', uiPreferencesRepository.get().theme === 'navy-gold')
  uiPreferencesRepository.setTheme('deep-teal')
  check('theme: 설정에서 딥 틸을 고르면 딥 틸 · 고른 표시가 남는다', uiPreferencesRepository.get().theme === 'deep-teal' && JSON.parse(readRaw(K) ?? '{}').themeChosen === true)
  uiPreferencesRepository.update('extra_large')
  check('theme: 고른 딥 틸은 글자 크기를 바꿔도 남는다', uiPreferencesRepository.get().theme === 'deep-teal' && uiPreferencesRepository.get().textScale === 'extra_large')
  // D-315 이 버전이 모르는 값(다음 버전 새 칸 · 이름 바뀐 테마)은 다른 것을 바꿔도 저장된 그대로
  put({ textScale: 'large', theme: 'future-theme', themeChosen: true, contrast: 'high', updatedAt: 'x' })
  uiPreferencesRepository.setMotion('reduced')
  const kept = JSON.parse(readRaw(K) ?? '{}')
  check('D-315 모르는 테마 · 모르는 칸은 다른 설정을 바꿔도 지워지지 않음(화면은 기본 테마로)', kept.theme === 'future-theme' && kept.contrast === 'high' && kept.motion === 'reduced' && kept.textScale === 'large' && uiPreferencesRepository.get().theme === 'onyx-gold', JSON.stringify(kept))
  uiPreferencesRepository.reset()
  check('theme: 처음으로 되돌리면 오닉스 골드', uiPreferencesRepository.get().theme === 'onyx-gold' && JSON.parse(readRaw(K) ?? '{}').themeChosen === undefined)
  if (before === null) put({}); else writeRaw(K, before)
}

/* ------------------------------------------------------------------ */
/* 2. 모듈 레지스트리                                                     */
/* ------------------------------------------------------------------ */
const paths = MODULES.map((m) => m.path)
check('modules: 경로 중복 없음', new Set(paths).size === paths.length)
check('modules: 홈 /, 이벤트함, 고객 운영이 켜져 있다', ['/', '/ops/inbox', '/ops/clients'].every((p) => MODULES.some((m) => m.path === p && m.enabled)))
// D-103: 기록은 일정 안의 탭 — /journal 주소도 '일정' 메뉴가 맡는다
check('modules: /journal · /journal/week · /journal/all 은 일정이 맡는다', ['/journal', '/journal/week', '/journal/all'].every((p) => moduleForPath(p)?.key === 'calendar'))
check('modules: 모든 모듈의 group 이 정의된 그룹', MODULES.every((m) => MODULE_GROUPS.some((g) => g.key === m.group)))
const grouped = enabledModulesByGroup()
check('modules: 첫 그룹은 오늘', grouped[0]?.group.key === 'today')
check('modules: AX STUDIO 는 전문 모듈의 분야 한 줄(D-127) — 안의 화면은 그 줄 아래', MODULES.find((m) => m.key === 'cat-ax-studio')?.kind === 'category' && MODULES.filter((m) => m.parent === 'cat-ax-studio').length >= 5)

/* 메뉴 재분류 — 자주 쓰는 것이 위, 가끔 쓰는 것이 아래 (D-86) */
{
  const order = MODULE_GROUPS.map((g) => g.key)
  check('메뉴: 순서는 오늘 → 고객 → 영업 → 전문 모듈 → 잘 안 쓰는 기능 → 이 시스템 → 설정 (D-136)',
    order.join() === 'today,clients,sales,modules,rare,about,settings', order.join())
  check('메뉴: 잘 안 쓰는 기능 = 기술사업화(특허·벤처) · AX 스튜디오 · 웹 스튜디오 — 처음엔 접힘 (D-136)',
    MODULES.filter((m) => m.group === 'rare' && m.kind === 'category').map((m) => m.key).join() === 'cat-tech-biz,cat-ax-studio,cat-web-studio' &&
      MODULE_GROUPS.find((g) => g.key === 'rare')?.defaultCollapsed === true &&
      MODULES.filter((m) => m.group === 'modules' && m.kind === 'category').map((m) => m.key).join() === 'cat-growth,cat-tax-finance,cat-upcoming',
    MODULES.filter((m) => m.kind === 'category').map((m) => `${m.key}:${m.group}`).join())
  check('메뉴: 이름 — 고객 관리 · 잠재고객 상담신청 · 전문 모듈 · 특허·MVP (D-104 · D-127 · D-178)',
    MODULES.find((m) => m.key === 'client-ops')?.label === '고객 관리' && MODULES.find((m) => m.key === 'inbox')?.label === '잠재고객 상담신청' &&
    MODULE_GROUPS.find((g) => g.key === 'modules')?.title === '전문 모듈' && MODULES.find((m) => m.key === 'consulting-studio')?.label === '특허·MVP')
  check('메뉴: 숫자 — 고객 관리(고객사 수) · 상담신청 · 1차 미팅',
    MODULES.find((m) => m.key === 'client-ops')?.badge === 'clients' && MODULES.find((m) => m.key === 'inbox')?.badge === 'requests' && MODULES.find((m) => m.key === 'first-meeting')?.badge === 'first-meetings')
  const inGroup = (g: string) => MODULES.filter((m) => m.group === g).map((m) => m.key)
  check('메뉴: 오늘 · AI 비서(D-711) · 확인할 것(D-158) · 일정이 한 묶음', inGroup('today').join() === 'today,assistant,decide,calendar')
  check('메뉴: 특허·MVP → 기술사업화 · 지원사업 알림 → 기업성장 줄 아래(D-163) · 자금·지원사업 · 기관 전략은 숨김(D-167), 모듈 전체가 맨 끝 (D-127) · 검토중 도구가 없으면 도입 검토중 줄도 없다 (D-118)',
    MODULES.find((m) => m.key === 'consulting-studio')?.parent === 'cat-tech-biz' && !MODULES.some((m) => m.key === 'funding' || m.key === 'institutions') && MODULES.find((m) => m.key === 'grants')?.parent === 'cat-growth' && MODULES.find((m) => m.key === 'grants')?.group === 'modules' && !MODULES.some((m) => m.key === 'cat-gov-support') && inGroup('modules').slice(-1).join() === 'tools' && !inGroup('modules').includes('tools-review'), inGroup('modules').join())
  // D-193: 마케팅 · 브랜딩은 유튜브 벤치마킹이 들어와 '준비 중' 이 아니다
  check('메뉴: 영업 묶음 = 영업 관리(D-114) · 영업자 정산 · 매출 · 비용(D-142) · 마케팅(유튜브 벤치마킹 · D-193) · 1차 미팅 체크리스트(준비 중) — 지원사업 알림은 기업성장으로(D-163)',
    inGroup('sales').join() === 'sales,agents,money,marketing,first-meeting' && MODULES.find((m) => m.key === 'marketing')?.status !== 'soon' && MODULES.find((m) => m.key === 'first-meeting')?.status === 'soon' && moduleForPath('/marketing/youtube')?.key === 'marketing', inGroup('sales').join())
  check('메뉴: 고객 묶음에서 영업자 정산이 빠졌다', !inGroup('clients').includes('agents'))
  check('메뉴(D-185): 처음 사용 가이드는 없앴다 — 이 시스템 맨 위는 기획의도', !MODULES.some((m) => m.key === 'guide' || m.path === '/getting-started') && inGroup('about')[0] === 'why', inGroup('about').join())
  check('메뉴: 향후 확장은 눌러도 이동하지 않고 펼쳐진다', MODULES.find((m) => m.key === 'roadmap')?.expand === 'future-items')
  check('메뉴: 전문 모듈은 영업 다음', order.indexOf('modules') === order.indexOf('sales') + 1 && order.indexOf('sales') === order.indexOf('clients') + 1)
  check('메뉴: 세금 계산기는 절세·재무 줄 아래', MODULES.find((m) => m.key === 'tool-tax')?.parent === 'cat-tax-finance')
  // 도구를 목록에만 더하고 사이드바에 거는 것을 빠뜨리는 일이 없어야 한다 (D-86)
  check('메뉴: 쓸 수 있는 도구는 전부 사이드바 도구함에 걸린다',
    liveTools().every((t) => MODULES.some((m) => (m.group === 'modules' || m.group === 'rare') && m.path === t.path)))
  check('메뉴: 아직 없는 도구는 사이드바에 걸리지 않는다',
    plannedTools().every((t) => !MODULES.some((m) => m.key === `tool-${t.key}`)))
  check('메뉴: 없어진 그룹을 가리키는 모듈이 없다', MODULES.every((m) => MODULE_GROUPS.some((g) => g.key === m.group)))
  check('메뉴: 모든 모듈 주소가 겹치지 않는다', new Set(MODULES.map((m) => m.path)).size === MODULES.length)
  // D-206 → D-233: 마케팅 · 브랜딩이 함께 맡는 화면 셋 — 모듈이 아니다(주소 권한은 원래 모듈이 맡음) · 대표 "3개 목차 나누지 말고 마케팅 · 브랜딩으로 통일"
  // D-273 스레드 · 릴스 · 틱톡도 마케팅 · 브랜딩 목차 안(주소가 /marketing 아래라 권한은 마케팅 모듈)
  check('메뉴(D-233 · D-273): 콘텐츠 레이더 · 스레드 · 릴스 · 틱톡 · 홍보 글 만들기 · 홈페이지 만들기 — MODULES 에는 없고 주소 권한은 원래 모듈 · 함께 맡는 줄은 마케팅 · 브랜딩',
    NAV_SHORTCUTS.map((m) => m.path).join() === '/marketing/youtube,/marketing/threads,/marketing/shorts,/tools/content,/tools/homepage' && NAV_SHORTCUTS.every((m) => !MODULES.some((x) => x.key === m.key)) &&
      moduleForPath('/tools/content')?.key === 'tool-content' && moduleForPath('/tools/homepage')?.key === 'tool-homepage' && moduleForPath('/marketing/youtube')?.key === 'marketing' && moduleForPath('/marketing/threads')?.key === 'marketing' && moduleForPath('/marketing/shorts')?.key === 'marketing' &&
      ['/marketing/youtube', '/marketing/threads', '/marketing/shorts', '/tools/content/build', '/tools/homepage'].every((p) => navParentForPath(p)?.key === 'marketing') && navParentForPath('/tools/tax') === null,
    NAV_SHORTCUTS.map((m) => m.key).join())
  check('메뉴(D-233): 머리줄 이름 하나 — 영업 › 마케팅 · 브랜딩(콘텐츠 레이더 · 홍보 글 · 홈페이지 모두)',
    ['/tools/content', '/tools/content/build', '/tools/homepage/build', '/marketing/youtube', '/marketing', '/marketing/threads', '/marketing/shorts'].every((p) => screenTitleForPath(p) === '마케팅 · 브랜딩' && screenGroupForPath(p)?.title === screenGroupForPath('/marketing')?.title) && screenGroupForPath('/marketing')?.title === '영업',
    ['/tools/content', '/marketing/youtube'].map((p) => `${screenGroupForPath(p)?.title}›${screenTitleForPath(p)}`).join())
  check('G8 메뉴 밖 화면도 머리줄에 화면 이름 — 문의하기 · 피드백 · 받은 피드백함(예전엔 제품 이름) · 묶음 줄은 띄우지 않음',
    screenTitleForPath('/support') === '문의하기' && screenTitleForPath('/feedback') === '개발자에게 피드백' && screenTitleForPath('/feedback/inbox') === '받은 피드백함' && screenGroupForPath('/support') === null && screenTitleForPath('/supportx') !== '문의하기',
    ['/support', '/feedback', '/feedback/inbox'].map((p) => screenTitleForPath(p)).join())
  check('메뉴(D-233): 사이드바 불 — 세 화면 모두 마케팅 · 브랜딩 줄 주소로 본다(웹 스튜디오 묶음이 저절로 펼쳐지지 않게) · 다른 주소는 그대로',
    ['/marketing/youtube', '/marketing/threads', '/marketing/shorts', '/tools/content/build', '/tools/homepage'].every((p) => navPathForSidebar(p) === '/marketing') && navPathForSidebar('/tools/tax') === '/tools/tax' && navPathForSidebar('/ops/clients') === '/ops/clients')
  check('메뉴(D-206 · D-233): 팀장 화면에는 세 화면 모두 닫힘(부모 줄 · 주소)', ['/marketing/youtube', '/marketing/threads', '/marketing/shorts', '/tools/content', '/tools/homepage'].every((p) => isPilotHiddenPath(p)) && enabledModulesByGroup({ pilot: true }).every((g) => g.items.every((m) => m.key !== 'marketing')))
}

/* 지금 쓰는 사람 이름 (D-103) */
{
  const own = identityFromSession(null, null)
  check('이름: 로그인 없으면 대표 이름', own.name === '김상호' && own.title === '대표' && own.initial === '김')
  check('이름: 소유자인데 프로필 이름이 이메일 앞부분뿐이면 대표 이름', identityFromSession({ email: 'sanghohoho0813@gmail.com', user_metadata: { display_name: 'sanghohoho0813' } }, 'owner').name === '김상호')
  const named = identityFromSession({ email: 'park@x.com', user_metadata: { display_name: '박지훈' } }, 'editor')
  check('이름: 프로필에 이름을 넣으면 그 이름 + 역할', named.name === '박지훈' && named.title === '편집자' && named.initial === '박', JSON.stringify(named))
  const plain = identityFromSession({ email: 'choi@x.com', user_metadata: {} }, 'viewer')
  check('이름: 이름 없는 구성원은 이메일 앞부분 (대표 이름을 빌려 쓰지 않는다)', plain.name === 'choi' && plain.title === '보기 전용', JSON.stringify(plain))
  check('이름: 소유자가 이름을 넣으면 그 이름 · 직함은 대표', identityFromSession({ email: 'a@b.c', user_metadata: { full_name: '김상호' } }, 'owner').title === '대표')
}

/* 향후 확장 안내창 내용 (D-103) */
{
  check('향후 확장: 항목마다 돌아가는 순서 3단계 이상과 예시가 있다', FUTURE_ITEMS.every((f) => f.scenario.length >= 3 && f.example.length > 20 && f.short.length > 0))
  check('향후 확장: 짧은 이름이 겹치지 않는다', new Set(FUTURE_ITEMS.map((f) => f.short)).size === FUTURE_ITEMS.length)
}

/* 도구함 — 앞으로 붙을 것까지 목록 하나로 (D-86) */
{
  check('도구함: 세금 계산기는 지금 쓸 수 있다', liveTools().some((t) => t.path === '/tools/tax'))
  check('도구함: 자리만 잡아 둔 것은 주소가 없다', plannedTools().every((t) => t.path === null))
  check('도구함: 자리만 잡아 둔 것은 그렇게 적는다', plannedTools().every((t) => t.desc.includes('아직 없습니다')))
  check('도구함: 자리만 잡아 둔 것 없음 — 기업인증도 들어왔다(D-170)', plannedTools().length === 0)
  check('도구함: 옮겨 온 다섯 도구가 전부 쓸 수 있다', ['startup-tax', 'cretop', 'employment', 'labcare', 'policy-funding'].every((k) => liveTools().some((t) => t.key === k)))
  check('도구함: 영업 도구 모음은 영업 관리로 옮겨 감(D-118) — 검토중 도구 없음', reviewTools().length === 0 && TOOLS.find((t) => t.key === 'sales-kit')?.status === 'moved' && TOOLS.find((t) => t.key === 'sales-kit')?.movedTo?.path === '/sales/board')
  check('메뉴: 검토중 도구가 없으면 도입 검토중 줄도 없다', !MODULES.some((m) => m.key === 'tools-review' || m.path === REVIEW_HUB_PATH))
  check('메뉴: 옮겨 간 도구는 사이드바에 이름이 없고, 그 주소는 영업 관리가 맡는다', !MODULES.some((m) => m.path === '/tools/sales-kit') && moduleForPath('/tools/sales-kit/briefing')?.key === 'sales')
  check('메뉴: 옮겨 간 도구 — 머리줄 영업 › 영업 도구 모음 · 검색 · 서류 목록에서 빠짐', screenTitleForPath('/tools/sales-kit/meeting') === '영업 도구 모음' && screenGroupForPath('/tools/sales-kit/meeting')?.title === '영업' && !searchTools('영업').some((t) => t.key === 'sales-kit'))
  check('도구함: 모든 도구 주소가 /tools/ 아래', TOOLS.every((t) => t.path === null || t.path.startsWith('/tools/')))
  check('도구함: 키가 겹치지 않는다', new Set(TOOLS.map((t) => t.key)).size === TOOLS.length)
}

/* 최상단 시계 — 초까지 (D-87) */
{
  const d = new Date(2026, 8, 22, 9, 5, 7)
  check('시계: 날짜는 요일까지', formatClockDate(d) === '2026년 9월 22일 (화)', formatClockDate(d))
  check('시계: 시각은 초까지 두 자리', formatClockTime(d) === '09:05:07', formatClockTime(d))
  check('시계: 자정', formatClockTime(new Date(2026, 0, 1, 0, 0, 0)) === '00:00:00')
}
check('modules: 전문 모듈 묶음이 이 시스템 · 설정보다 앞 (D-127)', grouped.findIndex((g) => g.group.key === 'modules') < grouped.findIndex((g) => g.group.key === 'about'))
check('moduleForPath: 정확 일치 홈', moduleForPath('/')?.key === 'today')
check('moduleForPath: 하위 경로 → 가장 긴 접두', moduleForPath('/tools/policy-funding/diagnosis/x')?.key === MODULES.find((m) => m.path === '/tools/policy-funding')?.key, moduleForPath('/tools/policy-funding/diagnosis/x')?.key)
check('moduleForPath: 업체 상세 → 고객 운영', moduleForPath('/ops/clients/abc')?.key === 'client-ops')
check('moduleForPath: 홈은 접두 매칭하지 않음', moduleForPath('/nowhere') === null)

/* ------------------------------------------------------------------ */
/* 3. 서비스 레지스트리                                                   */
/* ------------------------------------------------------------------ */
check('services: 기존 6종 보존', SERVICE_REGISTRY.length === 6 && ['incorporation', 'businessScope', 'patent', 'venture', 'ax', 'policyFund'].every((k) => SERVICE_REGISTRY.some((s) => s.key === k)))
check('services: enabledServices 는 order 순', enabledServices().every((s, i, arr) => i === 0 || arr[i - 1].order <= s.order))
check('services: 주문 slug → 업무 추천 (venture-certification)', suggestServiceForProduct('venture-certification')?.key === 'venture')
check('services: 주문 slug → 업무 추천 (funding-consulting)', suggestServiceForProduct('funding-consulting')?.key === 'policyFund')
check('services: 모르는 slug 는 null', suggestServiceForProduct('coffee') === null && suggestServiceForProduct('') === null)
check('stage: 순서 6단계', CUSTOMER_STAGE_ORDER.length === 6 && CUSTOMER_STAGE_ORDER[0] === 'preparing' && CUSTOMER_STAGE_ORDER[5] === 'completed')
check('stage: 아무것도 시작 안 함 → 준비 중', suggestCustomerStage(['not_started', 'on_hold']) === 'preparing')
check('stage: 모두 완료 → 완료', suggestCustomerStage(['done', 'on_hold', 'done']) === 'completed')
// 업무 상태가 5단계로 줄면서 '접수 완료' 가 없어졌다. 고객 단계 '기관 접수' 는 남아
// 있지만 자동 추천 대상이 아니며, 발행 모달에서 사람이 직접 고른다.
check('stage: 진행 중이 섞이면 진행 중', suggestCustomerStage(['in_progress', 'done']) === 'in_progress')
check('stage: 진행 중', suggestCustomerStage(['in_progress', 'not_started']) === 'in_progress')
check('stage: 고객 대기·준비 → 자료 확인 중', suggestCustomerStage(['waiting_client']) === 'reviewing_docs')

/* ------------------------------------------------------------------ */
/* 4. 업무 일기 순수 함수                                                 */
/* ------------------------------------------------------------------ */
function entry(p: Partial<JournalEntry>): JournalEntry {
  return {
    id: p.id ?? Math.random().toString(36).slice(2),
    workspaceId: null,
    ownerId: null,
    entryDate: p.entryDate ?? TODAY,
    entryType: p.entryType ?? 'note',
    content: p.content ?? 'x',
    clientId: p.clientId ?? null,
    projectId: null,
    serviceKey: null,
    dueDate: p.dueDate ?? '',
    pinned: p.pinned ?? false,
    completed: p.completed ?? false,
    completedAt: p.completedAt ?? null,
    createdAt: p.createdAt ?? '2026-09-03T09:00:00.000Z',
    updatedAt: '2026-09-03T09:00:00.000Z',
  }
}
check('journal: shiftDate 월 경계', shiftDate('2026-09-01', -1) === '2026-08-31' && shiftDate('2026-12-31', 1) === '2027-01-01')
check('journal: weekStart 수요일→월요일', weekStart('2026-09-03') === '2026-08-31')
check('journal: weekStart 일요일→직전 월요일', weekStart('2026-09-06') === '2026-08-31')
const J = [
  entry({ id: 'a', entryDate: TODAY, entryType: 'call', createdAt: '2026-09-03T08:00:00.000Z' }),
  entry({ id: 'b', entryDate: TODAY, entryType: 'decision', pinned: true, createdAt: '2026-09-03T07:00:00.000Z' }),
  entry({ id: 'c', entryDate: '2026-09-01', entryType: 'follow_up', dueDate: '2026-09-02', clientId: 'c1' }),
  entry({ id: 'd', entryDate: '2026-08-20', entryType: 'follow_up', dueDate: '2026-09-10', completed: true }),
  entry({ id: 'e', entryDate: '2026-08-20', entryType: 'note' }),
]
check('journal: 오늘 필터', applyJournalFilter(J, { range: 'today' }, TODAY).map((e) => e.id).join() === 'b,a')
check('journal: 고정이 먼저', applyJournalFilter(J, { range: 'today' }, TODAY)[0].id === 'b')
check('journal: 이번 주 필터(8/31~)', applyJournalFilter(J, { range: 'week' }, TODAY).map((e) => e.id).sort().join() === 'a,b,c')
check('journal: 전체', applyJournalFilter(J, { range: 'all' }, TODAY).length === 5)
check('journal: 고객 필터', applyJournalFilter(J, { range: 'all', clientId: 'c1' }, TODAY).map((e) => e.id).join() === 'c')
check('journal: 종류 필터', applyJournalFilter(J, { range: 'all', type: 'follow_up' }, TODAY).length === 2)
check('journal: 안 끝난 후속조치만', applyJournalFilter(J, { range: 'all', openFollowUpsOnly: true }, TODAY).map((e) => e.id).join() === 'c')
check('journal: 기한 지난 후속조치', dueFollowUps(J, TODAY).map((e) => e.id).join() === 'c')

/* ------------------------------------------------------------------ */
/* 5. 고객 브릿지 순수 함수                                               */
/* ------------------------------------------------------------------ */
function ev(p: Partial<CustomerEvent>): CustomerEvent {
  return {
    id: p.id ?? Math.random().toString(36).slice(2),
    workspaceId: null,
    portalClientLinkId: p.portalClientLinkId ?? null,
    operationsClientId: p.operationsClientId ?? null,
    profileId: null,
    eventType: p.eventType ?? 'customer_request_created',
    sourceType: 'test',
    sourceId: p.id ?? 'x',
    dedupeKey: `test:${p.id}`,
    payloadVersion: 1,
    payload: p.payload ?? {},
    priority: p.priority ?? 'medium',
    status: p.status ?? 'new',
    occurredAt: p.occurredAt ?? '2026-09-03T08:00:00.000Z',
    receivedAt: '2026-09-03T08:00:00.000Z',
    handledAt: p.handledAt ?? null,
    handlingNote: '',
    createdAt: '2026-09-03T08:00:00.000Z',
    updatedAt: '2026-09-03T08:00:00.000Z',
  }
}
const E = [
  ev({ id: 'resolved', status: 'resolved', priority: 'high' }),
  ev({ id: 'low-new', status: 'new', priority: 'low' }),
  ev({ id: 'high-new-old', status: 'new', priority: 'high', occurredAt: '2026-09-01T00:00:00.000Z' }),
  ev({ id: 'high-new-recent', status: 'new', priority: 'high', occurredAt: '2026-09-03T00:00:00.000Z' }),
  ev({ id: 'linked', status: 'linked', priority: 'high' }),
]
check('events: 정렬 = 상태 → 우선순위 → 최신', sortEvents(E).map((e) => e.id).join() === 'high-new-recent,high-new-old,low-new,linked,resolved')
check('events: 열린 것 판정', isOpenEvent(E[1]) && !isOpenEvent(E[0]))
check('events: 주문 요약', eventSummary(ev({ eventType: 'service_order_created', payload: { company_name: '한빛', product_slug: 'venture', order_number: 'SO-1' } })).what.includes('SO-1'))
check('events: 요약 who 는 회사명 우선', eventSummary(ev({ payload: { company_name: '한빛', buyer_name: '김' } })).who === '한빛')
// D-106: 홈페이지 회원가입 → 잠재고객 상담신청
{
  const su = eventSummary(ev({ eventType: 'customer_signed_up', payload: { name: '이고객', email: 'lee@x.com', company_name: '새봄식품' } }))
  check('가입: 이름표는 회원가입', EVENT_TYPE_LABEL.customer_signed_up === '회원가입')
  check('가입: 회사가 있으면 회사 · 사람 · 이메일', su.who === '새봄식품' && su.what.includes('회원가입') && su.what.includes('이고객') && su.what.includes('lee@x.com'), JSON.stringify(su))
  const solo = eventSummary(ev({ eventType: 'customer_signed_up', payload: { email: 'k@x.com' } }))
  check('가입: 이름 · 회사 없어도 이메일로', solo.who === '고객' && solo.what.includes('k@x.com'), JSON.stringify(solo))
  check('가입: 처리 전이면 상담신청 숫자에 든다', isOpenEvent(ev({ eventType: 'customer_signed_up', status: 'new' })))
  // 가입을 절대 막지 않는 장치가 SQL 에서 빠지면 여기서 먼저 걸린다 (2026-09-03 가입 장애 재발 방지)
  check('가입 SQL: 오류를 삼켜 가입을 막지 않는다', /exception\s+when\s+others\s+then/i.test(signupSql) && signupSql.includes('raise warning'))
  check('가입 SQL: 기존 가입 트리거 뒤에 돈다 (zzz_)', signupSql.includes('create trigger zzz_bridge_on_auth_user_created') && signupSql.includes('after insert on auth.users'))
  check('가입 SQL: 내부 OS 직원 가입은 뺀다', signupSql.includes("'internal_os'"))
  check('가입 SQL: 표 · 열 삭제 없음', !/drop\s+table|drop\s+column|truncate/i.test(signupSql))
  check('가입 SQL: 기존 종류 여덟 가지를 모두 다시 허용', ['diagnosis_completed', 'consultation_requested', 'service_order_created', 'document_uploaded', 'customer_request_created', 'customer_action_completed', 'customer_reply', 'profile_updated', 'customer_signed_up'].every((t) => signupSql.includes(`'${t}'`)))
}
// D-150: 보안 단단히 SQL — 막는 장치가 빠지거나 지우는 문장이 들어가면 여기서 먼저 걸린다
// (실제 동작은 scripts/db-local/run.sh 로 로컬 PostgreSQL 에서 38가지 시험)
{
  const sql = hardenSql.toLowerCase()
  check('보안 SQL: 표 · 열 삭제 · RLS 끄기 없음', !/drop\s+table|drop\s+column|truncate|disable\s+row\s+level|drop\s+policy/.test(sql))
  check('보안 SQL: 공유 파일은 서류의 워크스페이스 폴더 안만', sql.includes("split_part(object_name, '/', 1) = d.workspace_id::text") && sql.includes('l.workspace_id = d.workspace_id'))
  check('보안 SQL: portal 네 표에 같은 워크스페이스 검사', ['portal_client_links', 'portal_updates', 'portal_requests', 'portal_documents'].every((t) => new RegExp(`before insert or update of [^;]* on public\\.${t}\\s+for each row execute function public\\.portal_same_workspace_guard`).test(sql)))
  check('보안 SQL: 소유자 권한은 소유자만 · 주인 줄 보호', sql.includes('before insert or update or delete on public.workspace_members') && sql.includes("new.role = 'owner' and not caller_is_owner") && sql.includes('old.user_id = ws_owner'))
  check('보안 SQL: 초대 받아도 소유자는 그대로', /role = case when public\.workspace_members\.role = 'owner'/.test(sql))
  check('보안 SQL: 검사 함수는 앱에서 직접 못 부른다', sql.includes('revoke all on function public.portal_same_workspace_guard() from public, anon, authenticated') && sql.includes('revoke all on function public.workspace_member_role_guard() from public, anon, authenticated'))
}
// D-151: 공개 링크 SQL — 만료 · 제출 뒤 잠금 · 신청 횟수 장치가 빠지면 여기서 먼저 걸린다
{
  const sql = publicLinksSql.toLowerCase()
  check('공개 링크 SQL: 표 · 열 삭제 · RLS 끄기 없음', !/drop\s+table|drop\s+column|truncate|disable\s+row\s+level|drop\s+policy/.test(sql))
  check('공개 링크 SQL: 설문 · 시험 넷 모두 만료 시각을 본다', (sql.match(/public\.public_link_expired\(/g) ?? []).length >= 4)
  check('공개 링크 SQL: 낸 설문 · 마친 시험은 다시 못 낸다', sql.includes("raise exception '이미 제출된 설문입니다.'") && sql.includes("raise exception '이미 마친 테스트입니다.'"))
  check('공개 링크 SQL: 알림 신청은 접속 주소마다 10분에 5번 · 같은 연락처 하루 한 번', sql.includes("interval '10 minutes') >= 5") && sql.includes("'grant_alert_contact'") && sql.includes("interval '1 day'"))
  check('공개 링크 SQL: 기록 표는 해시만 · 앱에서 못 읽음', sql.includes('alter table public.public_intake_log enable row level security') && sql.includes('revoke all on table public.public_intake_log from public, anon, authenticated') && !/create policy[^;]*public_intake_log/.test(sql))
}
// D-153: 직원의 고객 계정 찾기 SQL — 정확히 같은 이메일 · 직원만 · 두 칸만
{
  const sql = staffLookupSql.toLowerCase()
  check('계정 찾기 SQL: 표 · 정책 바꾸지 않음', !/drop\s|truncate|alter\s+table|create\s+policy|disable\s+row/.test(sql))
  check('계정 찾기 SQL: 정확히 같은 이메일만(like 없음) · 직원만 · id · email 만', sql.includes("lower(p.email) = lower(btrim(coalesce(p_email, '')))") && !/\blike\b|ilike/.test(sql) && sql.includes("m.role in ('owner', 'admin', 'editor')") && sql.includes('returns table (id uuid, email text)'))
  check('계정 찾기 SQL: 로그인 안 한 사람은 못 부름', sql.includes('revoke all on function public.staff_find_customer_profile(text) from public, anon'))
}
// D-154: 업체 성과 보고서 — 기간 · 확보 자금 · 끝낸 업무 · 도구 요약 · 서류 · 다음 할 일 · 내부 정보 없음
{
  const T = '2026-10-06'
  const rec = normalizeClientOps({
    id: 'r1', companyName: '보고상사', representativeName: '최대표', createdAt: '2025-03-01T00:00:00Z',
    contract: { signedAt: '2025-03-10', kind: 'cash', cashAmount: 5_000_000, policies: [], note: '비밀 계약 메모' },
    services: {
      venture: { status: 'done', completedAt: '2026-04-20T09:00:00Z', dueDate: '', nextStep: '', note: '내부 메모 벤처', startedAt: null, waitingSince: null },
      patent: { status: 'in_progress', completedAt: null, dueDate: '2026-11-10', nextStep: '명세서 회신 받기', note: '', startedAt: null, waitingSince: null },
      incorporation: { status: 'done', completedAt: '2025-05-01T00:00:00Z', dueDate: '', nextStep: '', note: '', startedAt: null, waitingSince: null },
    },
    fundingApplications: [
      { id: 'f1', programName: '수출바우처', status: 'selected', resultAt: '2026-06-01', approvedAmount: 30_000_000, executedAmount: 30_000_000, executedAt: '2026-07-15', applyDueDate: '', submittedAt: '2026-05-01' },
      { id: 'f2', programName: '스마트공장', status: 'submitted', resultDueDate: '2026-10-30', applyDueDate: '2026-09-30', submittedAt: '2026-09-29' },
    ],
    toolResults: [
      { id: 't1', toolKey: 'startup-tax', title: '창업감면 판정', verdict: 'good', verdictLabel: '감면 가능성 높음', summary: '예전 요약', data: { secret: 1 }, deadlines: [], createdAt: '2026-02-01T00:00:00Z' },
      { id: 't2', toolKey: 'startup-tax', title: '창업감면 판정', verdict: 'good', verdictLabel: '감면 가능성 높음', summary: '5년간 법인세 50% 감면 대상', data: { secret: 2 }, deadlines: [], createdAt: '2026-08-01T00:00:00Z' },
    ],
    fees: [{ id: 'fee1', kind: 'success', label: '수출바우처 성공보수', amount: 3_000_000, agentFee: 500_000, agentName: '홍영업', dueDate: '', receivedAt: null, note: '' }],
    notes_list: [{ id: 'n1', text: '대표 성격 까다로움', pinned: false }],
    documents: { businessRegistration: { received: true, issuedAt: '2024-01-02', fileName: 'a.pdf' }, corporateRegistry: { received: true, issuedAt: '2026-08-01', fileName: 'b.pdf' } },
  } as never)
  check('성과 보고서: 기간 시작 — 올해 1/1 · 최근 12개월 · 계약일', reportFrom(rec, 'year', T) === '2026-01-01' && reportFrom(rec, 'last12', T) === '2025-10-07' && reportFrom(rec, 'contract', T) === '2025-03-10')
  const r = buildClientReport(rec, T, 'year')
  check('성과 보고서(올해): 확보 자금 = 실제 입금 3천만 · 선정 1건', r.headline.securedTotal === 30_000_000 && r.headline.securedBasis === 'executed' && r.headline.selectedCount === 1, r.headline)
  check('성과 보고서(올해): 끝낸 업무는 올해 것만(벤처) · 진행 중 특허(다음 단계)', JSON.stringify(r.done.map((d) => d.label)) === JSON.stringify(['벤처기업 인증']) || (r.done.length === 1 && r.done[0].date === '2026-04-20'), r.done)
  // D-1057 내가 적은 다음 할 일은 화면에서 켜야 종이에 들어간다
  const opened = buildClientReport(rec, T, 'year', undefined, undefined, new Set(['patent']))
  check('성과 보고서: 진행 중 업무 · 다음 단계(켠 것만)', r.inProgress.length === 1 && r.inProgress[0].nextStep === '' && r.inProgress[0].own === true && opened.inProgress[0].nextStep === '명세서 회신 받기' && r.inProgress[0].dueDate === '2026-11-10', r.inProgress)
  check('성과 보고서: 같은 도구는 최근 요약 하나', r.tools.length === 1 && r.tools[0].summary === '5년간 법인세 50% 감면 대상')
  check('성과 보고서: 정리된 서류 2 · 다음에 챙길 것(결과 발표 · 특허 · 등기 만료) 날짜 순', r.headline.documentsReady === 2 && JSON.stringify(r.next.map((n) => n.date)) === JSON.stringify(['2026-10-30', '2026-11-01', '2026-11-10']), r.next)
  check('성과 보고서: 선정 뒤 입금된 사업은 한 줄(입금 · 선정일 함께) — 두 번 세지 않음', r.money.length === 1 && r.money[0].kind === 'executed' && r.money[0].selectedAt === '2026-06-01' && r.money[0].amount === 30_000_000, r.money)
  const all = buildClientReport(rec, T, 'contract')
  check('성과 보고서(계약 뒤 전체): 2025 법인 설립도 끝낸 업무', all.done.length === 2)
  const text = JSON.stringify(r) + reportKakao(r)
  check('성과 보고서: 수수료 · 영업자 · 메모 · 계약 메모 · 도구 입력값 없음', !/성공보수|홍영업|500,000|까다로움|내부 메모|비밀 계약|secret/.test(text), text.slice(0, 300))
  const k = reportKakao(r)
  check('카톡 요약: 대표님 · 기간 · 확보 자금 3,000만원 · 다음에 챙길 것', k.startsWith('안녕하세요, 최대표님.') && k.includes('올해(1/1 ~ 10/6)') && k.includes('확보한 자금(입금): 3,000만원') && k.includes('10/30 스마트공장 결과 발표'), k)
  const empty = buildClientReport(normalizeClientOps({ id: 'e', companyName: '빈상사' } as never), T, 'year')
  check('성과 보고서: 아무것도 없으면 0 · 확보 자금 없음', empty.headline.securedBasis === 'none' && empty.money.length === 0 && empty.done.length === 0)
}

// D-155: 계약 고객 돌봄 — 조용함 · 1주년 · 연락했어요 · 미루기 · 안부 문구
{
  const T = '2026-10-06'
  const mk = (id: string, extra: Record<string, unknown>) =>
    normalizeClientOps({ id, companyName: `${id}상사`, representativeName: '박대표', status: 'active', createdAt: '2026-01-01T00:00:00Z', ...extra } as never)
  const quiet = mk('q', { contract: { signedAt: '2026-02-01', kind: 'cash', cashAmount: null, policies: [], note: '' }, notes_list: [{ id: 'n', text: '전화함', createdAt: '2026-08-20T03:00:00Z' }] })
  const fresh = mk('f', { contract: { signedAt: '2026-02-01', kind: 'cash', cashAmount: null, policies: [], note: '' }, activity: [{ id: 'a', kind: 'fee_received', text: '입금', serviceKey: null, at: '2026-09-30T01:00:00Z' }] })
  const profileOnly = mk('p', { contract: { signedAt: '2026-02-01', kind: 'cash', cashAmount: null, policies: [], note: '' }, notes_list: [{ id: 'n', text: '메모', createdAt: '2026-07-01T00:00:00Z' }], activity: [{ id: 'a', kind: 'profile', text: '주소 고침', serviceKey: null, at: '2026-10-01T00:00:00Z' }] })
  const ann = mk('y', { contract: { signedAt: '2025-10-20', kind: 'cash', cashAmount: null, policies: [], note: '' }, activity: [{ id: 'a', kind: 'document', text: '서류', serviceKey: null, at: '2026-10-01T00:00:00Z' }] })
  const prospect = mk('w', { status: 'waiting', notes_list: [{ id: 'n', text: '메모', createdAt: '2026-01-01T00:00:00Z' }] })
  const archived = { ...quiet, id: 'qa', archivedAt: '2026-09-01T00:00:00Z' }
  check('돌봄: 마지막으로 챙긴 날 — 메모 8/20', lastTouchOf(quiet).date === '2026-08-20' && lastTouchOf(quiet).what === '메모', lastTouchOf(quiet))
  check('돌봄: 회사 정보 고침은 챙긴 날로 세지 않음', lastTouchOf(profileOnly).date === '2026-07-01')
  const q = careItemFor(quiet, T)
  check('돌봄: 47일 조용 → 한 달 넘게 조용(급함 아님)', q?.reason === 'quiet' && q.quietDays === 47 && !q.urgent && q.text.startsWith('47일째 조용'), q)
  check('돌봄: 97일 조용 → 급함', careItemFor(profileOnly, T)?.urgent === true)
  check('돌봄: 6일 전에 입금 확인 → 목록에 없음', careItemFor(fresh, T) === null)
  check('돌봄: 계약 전 · 보관 업체는 대상 아님', careItemFor(prospect, T) === null && careItemFor(archived as never, T) === null)
  const y = careItemFor(ann, T)
  check('돌봄: 계약 1주년 10/20(14일 남음) — 최근 챙겼어도 1주년으로', y?.reason === 'anniversary' && y.anniversary?.years === 1 && y.anniversary.daysLeft === 14 && !y.urgent && y.text.includes('1주년 10/20(14일 남음)'), y)
  check('돌봄: 올해 계약은 내년이 1주년 · 2/29 계약은 평년 2/28', nextAnniversary('2026-03-01', T)?.date === '2027-03-01' && nextAnniversary('2026-03-01', T)?.years === 1 && nextAnniversary('2024-02-29', '2027-02-20')?.date === '2027-02-28')
  check('돌봄: 1주년 지난 지 7일까지는 남고 8일째부터 다음 해', nextAnniversary('2025-09-29', T)?.daysLeft === -7 && nextAnniversary('2025-09-28', T)?.date === '2027-09-28')
  const contacted = withCareContact(ann, T, '2026-10-06T01:00:00Z')
  check('돌봄: [연락했어요] → 1주년도 챙긴 것 · 활동 기록 한 줄 · 저장 형태 그대로', careItemFor(contacted, T) === null && contacted.activity[0].kind === 'care' && normalizeClientOps(contacted as never).care?.lastContactAt === T)
  const snoozed = withCareSnooze(quiet, '2026-10-20')
  check('돌봄: [2주 뒤에] → 그 날까지 빠지고 그 날 다시', careItemFor(snoozed, T) === null && careItemFor(snoozed, '2026-10-20')?.reason === 'quiet')
  check('돌봄: 이상한 값은 버림', normalizeClientOps({ id: 'x', companyName: 'x', care: { lastContactAt: 'yesterday', snoozeUntil: 3 } } as never).care === undefined)
  const list = careList([fresh, quiet, ann, profileOnly, prospect], T)
  check('돌봄 목록: 급한 것 먼저 — 97일 조용 → 1주년 14일 → 47일 조용', JSON.stringify(list.map((i) => i.clientId)) === JSON.stringify(['p', 'y', 'q']), list.map((i) => i.clientId))
  const withFee = { ...ann, fees: [{ id: 'fee', kind: 'success', label: '성공보수', amount: 1_000_000, agentFee: 200_000, agentName: '홍영업', dueDate: '', receivedAt: null, note: '' }], notes_list: [{ id: 'n', text: '까다로운 대표', pinned: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '' }] }
  const msg = careMessage(withFee as never, y as never, T)
  check('안부 문구(1주년): 대표님 · 1년 · 보고서 · 30분 — 수수료 · 영업자 · 메모 없음', msg.startsWith('안녕하세요, 박대표님.') && msg.includes('함께한 지 1년') && msg.includes('30분') && !/성공보수|홍영업|까다로운|1,000,000|100만원/.test(msg), msg)
  check('안부 문구(조용): 안부 여쭙니다', careMessage(quiet, q as never, T).includes('안부 여쭙니다'))
  check('다음에: 조용함은 2주 · 1주년은 그 날 + 7일을 넘기지 않음(1주년 4일 앞 → 10/17)', careSnoozeUntil(q as never, T) === '2026-10-20' && careSnoozeUntil(y as never, T) === '2026-10-20' && careSnoozeUntil({ ...(y as object), anniversary: { date: '2026-10-10', years: 1, daysLeft: 4 } } as never, T) === '2026-10-17')
}

// D-212: 성과 보고서 · 돌봄 · 고객 단계 — 점검에서 찾은 것
{
  const T = '2026-10-06'
  const base = normalizeClientOps({
    id: 'r9', companyName: '점검상사', representativeName: '한대표', status: 'active', createdAt: '2025-03-01T00:00:00Z',
    contract: { signedAt: '2025-03-10', kind: 'cash', cashAmount: null, policies: [], note: '' },
    toolResults: [
      { id: 'c1', toolKey: 'cretop', title: '크레탑 분석', verdict: null, verdictLabel: '부채비율 높음', summary: '[점검상사] 미팅 전 1장 요약 ■ 우선 미팅 질문 ■ 추천 컨설팅 항목', data: {}, deadlines: [], createdAt: '2026-05-01T00:00:00Z' },
      { id: 't1', toolKey: 'startup-tax', title: '창업감면 판정', verdict: 'good', verdictLabel: '감면 가능성 높음', summary: '5년간 50% 감면', data: {}, deadlines: [], createdAt: '2026-05-02T00:00:00Z' },
      { id: 'x1', toolKey: 'future-tool', title: '새 도구', verdict: null, verdictLabel: '', summary: '모르는 도구', data: {}, deadlines: [], createdAt: '2026-05-03T00:00:00Z' },
    ],
    services: { venture: { status: 'done', completedAt: '2025-12-31T23:30:00Z', dueDate: '', nextStep: '', note: '', startedAt: null, waitingSince: null } },
  } as never)
  const r = buildClientReport(base, T, 'year')
  check('D-212 보고서: 크레탑(영업 준비 글) · 모르는 도구는 고객 종이에 없음 · 창업감면은 그대로', r.tools.length === 1 && r.tools[0].title === '창업감면 판정' && !/미팅 질문|컨설팅 항목|부채비율/.test(JSON.stringify(r) + reportKakao(r)), r.tools.map((t) => t.title))
  const tz = process.env.TZ
  process.env.TZ = 'Asia/Seoul'
  try {
    const kr = buildClientReport(base, T, 'year')
    check('D-212 보고서: 1/1 오전 8:30(한국)에 끝낸 일 → 올해 · 1/1 로(예전: UTC 12/31 이라 빠짐)', kr.done.length === 1 && kr.done[0].date === '2026-01-01', kr.done)
  } finally {
    if (tz === undefined) delete process.env.TZ
    else process.env.TZ = tz
  }
  // 같은 서류 두 장 — 옛 것이 곧 끝나도 새로 받은 (2) 가 더 길면 '새로 발급' 을 묻지 않고, 서류 수도 한 가지
  let d = withCustomDocument(base, { label: '법인인감증명서', validMonths: 3 })
  d = withCustomDocument(d, { label: '법인인감증명서 (2)', validMonths: 3 })
  const [oldKey, newKey] = d.customDocuments.map((c) => c.key)
  d = withDocument(d, oldKey, { received: true, issuedAt: '2026-07-20', fileName: 'old.pdf' })
  d = withDocument(d, newKey, { received: true, issuedAt: '2026-10-01', fileName: 'new.pdf' })
  const exp = documentsWithExpiry(d, T)
  check('D-212 만료: 같은 서류 두 장이면 늦게 끝나는 한 장만(옛 것 10/20 만료 알림 없음)', exp.filter((x) => x.meta.label.startsWith('법인인감')).length === 1 && exp.find((x) => x.meta.label.startsWith('법인인감'))?.meta.key === newKey, exp.map((x) => `${x.meta.label}:${x.view.expiresOn}`))
  const dr = buildClientReport(d, T, 'year')
  check('D-212 보고서: 법인인감 · 법인인감 (2) 는 서류 한 가지 · 다음에 챙길 것에 옛 것 새로 발급 없음', dr.headline.documentsReady === 1 && !dr.next.some((n) => n.text.includes('법인인감증명서 유효기간')), { n: dr.headline.documentsReady, next: dr.next })
  // 돌봄 — 예전 '끝남' 업체도 화면에는 '계약 완료' 라 넣는다
  const oldDone = normalizeClientOps({ id: 'od', companyName: '예전상사', representativeName: '오대표', status: 'completed', createdAt: '2025-01-01T00:00:00Z', contract: { signedAt: '2025-01-05', kind: 'cash', cashAmount: null, policies: [], note: '' }, notes_list: [{ id: 'n', text: '전화', createdAt: '2026-07-01T00:00:00Z' }] } as never)
  check('D-212 돌봄: 예전 끝남(화면엔 계약 완료) 업체도 한 달 넘게 조용하면 뜬다', careItemFor(oldDone, T)?.reason === 'quiet')
  // 고객 단계 — 추천이 지금보다 앞설 때만 고른다 · 해당 없음은 시작한 업무가 아님
  check('D-212 고객 단계: 완료 + 해당 없음 → 완료(예전: 준비 중)', suggestCustomerStage(['done', 'not_applicable', 'not_applicable']) === 'completed')
  check('D-212 고객 단계: 결과 대기인데 추천이 진행 중이면 그대로 둠(뒤로 안 감)', stageToOffer('awaiting_result', 'in_progress') === '' && stageToOffer('completed', 'preparing') === '')
  check('D-212 고객 단계: 앞선 추천만 고름', stageToOffer('preparing', 'in_progress') === 'in_progress' && stageToOffer('in_progress', 'completed') === 'completed' && stageToOffer('in_progress', 'in_progress') === '')
}
check('events: 값 없으면 고객', eventSummary(ev({ payload: {} })).who === '고객')
// D-107: 오래 기다린 상담신청 — "N일째 대기" (정오 UTC 로 잡아 시간대가 달라도 같은 날)
{
  const at = (d: string) => `${d}T12:00:00.000Z`
  check('대기: 같은 날은 0일', waitingDays(ev({ occurredAt: at('2026-09-25') }), '2026-09-25') === 0)
  check('대기: 사흘 전 들어온 새 신청은 3일', waitingDays(ev({ occurredAt: at('2026-09-22') }), '2026-09-25') === 3)
  check('대기: 처리 완료·보류는 기다리는 중이 아니다', waitingDays(ev({ status: 'resolved', occurredAt: at('2026-09-01') }), '2026-09-25') === null && waitingDays(ev({ status: 'ignored', occurredAt: at('2026-09-01') }), '2026-09-25') === null)
  check('대기: 연결만 하고 처리 안 한 것도 센다', waitingDays(ev({ status: 'linked', occurredAt: at('2026-09-20') }), '2026-09-25') === 5)
  check('대기: 날짜를 못 읽으면 null', waitingDays(ev({ occurredAt: 'nope' }), '2026-09-25') === null)
  check('대기: 미래 날짜는 0 (음수 없음)', waitingDays(ev({ occurredAt: at('2026-09-30') }), '2026-09-25') === 0)
  check('대기: 1일은 배지 없음 · 2일 주의 · 5일 빨강', waitingLevel(1) === null && waitingLevel(2) === 'warn' && waitingLevel(4) === 'warn' && waitingLevel(5) === 'danger' && waitingLevel(null) === null)
  // 같은 회원가입이라도 오래 기다린 쪽이 오늘 화면에서 먼저 나온다
  const fresh = ev({ id: 'su-fresh', eventType: 'customer_signed_up', occurredAt: at('2026-09-25') })
  const stale = ev({ id: 'su-stale', eventType: 'customer_signed_up', occurredAt: at('2026-09-19') })
  const acts = buildTopActions({ alerts: [], events: [fresh, stale], followUps: [], clientNames: new Map(), today: '2026-09-25' }, 5)
  check('대기: 오래 기다린 가입이 위로', acts[0]?.id === 'event:su-stale' && acts[1]?.id === 'event:su-fresh', acts.map((a) => a.id).join())
  check('대기: 이유에 며칠째인지 적힌다', acts[0]?.reason.includes('6일째 대기') === true && !acts[1]?.reason.includes('대기 중'), acts[0]?.reason)
  check('대기: 점수는 99를 넘지 않는다', acts.every((a) => a.score <= 99))
}
// 상품 코드는 화면에 그대로 나오면 안 된다 — 아는 코드면 한글 이름으로 바꾼다
check(
  'events: 주문 요약이 상품 코드를 한글 이름으로 바꾼다',
  (() => {
    const what = eventSummary(ev({ eventType: 'service_order_created', payload: { product_slug: 'venture-certification' } })).what
    return !what.includes('venture-certification') && what.includes('벤처인증')
  })(),
)
check(
  'events: 모르는 상품 코드는 그대로 둔다',
  eventSummary(ev({ eventType: 'service_order_created', payload: { product_slug: 'zzz-unknown' } })).what.includes('zzz-unknown'),
)

// 고객 투영 — SQL portal_project_projection 과 같은 규칙이어야 한다
const link: PortalClientLink = {
  id: 'L1', workspaceId: null, operationsClientId: 'cli', profileId: 'p', organizationId: null, primaryProjectId: null,
  status: 'active', customerStage: 'in_progress', displayName: '한빛 벤처인증', consultantName: '김팀장',
  linkedAt: '2026-09-01T00:00:00.000Z', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z', profileEmail: 'a@b.c', profileName: '',
}
const upd = (p: Partial<PortalUpdate>): PortalUpdate => ({
  id: p.id ?? 'u', workspaceId: null, portalClientLinkId: 'L1', projectId: null, category: p.category ?? 'progress', title: p.title ?? 't', body: p.body ?? '',
  status: p.status ?? 'published', customerActionRequired: p.customerActionRequired ?? false, customerActionLabel: '', dueDate: '', customerCompletedAt: null,
  publishedAt: p.publishedAt ?? '2026-09-02T00:00:00.000Z', createdAt: '2026-09-02T00:00:00.000Z', updatedAt: '2026-09-02T00:00:00.000Z',
})
const doc = (p: Partial<PortalDocument>): PortalDocument => ({
  id: p.id ?? 'd', workspaceId: null, portalClientLinkId: 'L1', projectId: null, operationsClientId: 'cli', documentType: 'x', title: p.title ?? 'doc',
  storagePath: p.storagePath ?? 'ws/cli/x.pdf', fileName: 'x.pdf', fileSize: null, mimeType: '', source: p.source ?? 'internal',
  visibility: p.visibility ?? 'internal_only', status: p.status ?? 'verified', customerNote: '', internalNote: p.internalNote ?? '',
  requestedAt: p.requestedAt ?? null, uploadedAt: p.uploadedAt ?? null, verifiedAt: null, createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z',
})
const req = (p: Partial<PortalRequest>): PortalRequest => ({
  id: p.id ?? 'r', workspaceId: null, portalClientLinkId: 'L1', projectId: null, requestType: 'status', title: 't', body: '', status: 'open', answer: '',
  createdAt: p.createdAt ?? '2026-09-02T00:00:00.000Z', answeredAt: null, resolvedAt: null, updatedAt: '2026-09-02T00:00:00.000Z',
})
const proj = buildProjection(
  link,
  '한빛정밀',
  [upd({ id: 'pub', publishedAt: '2026-09-03T00:00:00.000Z' }), upd({ id: 'draft', status: 'draft', title: '초안 비밀' }), upd({ id: 'old', publishedAt: '2026-09-01T00:00:00.000Z' })],
  [
    doc({ id: 'secret', visibility: 'internal_only', title: '내부검토', internalNote: '비밀' }),
    doc({ id: 'shared', visibility: 'shared_with_customer', title: '결과보고서', internalNote: '원본은 드라이브' }),
    doc({ id: 'req', status: 'requested', title: '사업자등록증', requestedAt: '2026-09-02T00:00:00.000Z', storagePath: '' }),
    doc({ id: 'up', status: 'uploaded', source: 'customer', visibility: 'customer_uploaded', uploadedAt: '2026-09-03T00:00:00.000Z' }),
  ],
  [req({ id: 'r1', createdAt: '2026-09-01T00:00:00.000Z' }), req({ id: 'r2', createdAt: '2026-09-02T00:00:00.000Z' })],
)
const projText = JSON.stringify(proj)
check('projection: 이름은 display_name 우선', proj.project?.name === '한빛 벤처인증' && proj.project?.company_name === '한빛정밀')
check('projection: 공개 업데이트만, 최신순', proj.updates.map((u) => u.id).join() === 'pub,old')
check('projection: 초안 제외', !projText.includes('초안 비밀'))
check('projection: internal_only 서류 제외', !proj.documents.some((d) => d.id === 'secret'))
check('projection: 요청받은 서류가 먼저', proj.documents[0].id === 'req')
check('projection: internal_note 절대 없음', !projText.includes('internal_note') && !projText.includes('비밀') && !projText.includes('드라이브'))
check('projection: 내부 id 노출 없음', !projText.includes('workspace') && !projText.includes('operations_client') && !projText.includes('profile'))
check('projection: 요청 최신순', proj.requests.map((r) => r.id).join() === 'r2,r1')
check('projection: updated_at 은 최신 공개일', proj.project?.updated_at === '2026-09-03T00:00:00.000Z')
check('projection: 필드 집합 고정', Object.keys(proj).sort().join() === 'documents,project,requests,updates')

/* ------------------------------------------------------------------ */
/* 6. 오늘 브리핑                                                         */
/* ------------------------------------------------------------------ */
function alert(p: Partial<OpsAlert>): OpsAlert {
  return { id: p.id ?? 'a', clientId: p.clientId ?? 'c1', clientName: p.clientName ?? '한빛', kind: p.kind ?? 'task_due_soon', severity: p.severity ?? 'warning', title: p.title ?? 't', detail: '', serviceKey: null, dueDate: '', daysLeft: null }
}
const names = new Map([['c1', '한빛'], ['c2', '푸른']])
const top = buildTopActions(
  {
    alerts: [alert({ id: 'w', kind: 'task_due_soon', severity: 'warning' }), alert({ id: 'o', kind: 'task_overdue', severity: 'critical' }), alert({ id: 'f', kind: 'funding_overdue', severity: 'critical' })],
    events: [ev({ id: 'order', eventType: 'service_order_created', priority: 'high' }), ev({ id: 'done', eventType: 'service_order_created', status: 'resolved' })],
    followUps: [entry({ id: 'fu', entryType: 'follow_up', dueDate: '2026-09-01', clientId: 'c2' }), entry({ id: 'fu-later', entryType: 'follow_up', dueDate: '2026-09-20' })],
    clientNames: names,
    today: TODAY,
  },
  5,
)
check('top: 자금 마감 지남 > 업무 마감 지남 > 결제 주문 > 지난 후속조치 > 임박', top.map((a) => a.id).join() === 'alert:f,alert:o,event:order,follow:fu,alert:w')
check('top: 모든 항목에 이유', top.every((a) => a.reason.length > 0))
check('top: 처리 완료 이벤트·미래 후속조치 제외', !top.some((a) => a.id === 'event:done' || a.id === 'follow:fu-later'))
check('top: 후속조치 이유에 며칠 지났는지', top.find((a) => a.id === 'follow:fu')?.reason.includes('2일') === true)
check('top: limit', buildTopActions({ alerts: [], events: [], followUps: [], clientNames: names, today: TODAY }).length === 0)
// D-125: 영업에서 멈춘 곳도 같은 줄에 선다(점수 순)
{
  const salesExtra = { id: 'sales:x', kind: 'sales' as const, title: 'x', detail: '', reason: '영업', severity: 'warning' as const, href: '/sales', clientId: 'x', clientName: 'x', score: 80 }
  const mixed = buildTopActions({ alerts: [alert({ id: 'w', kind: 'task_due_soon', severity: 'warning' })], events: [], followUps: [], clientNames: names, today: TODAY, extra: [salesExtra] }, 3)
  check('top: 영업 신호가 임박 마감보다 먼저', mixed.map((a) => a.id).join() === 'sales:x,alert:w', mixed.map((a) => a.id).join())
}

// 하루 정리
let rec = normalizeClientOps({ id: 'c1', companyName: '한빛', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z' })
rec = withService(rec, 'venture', { status: 'submitted' })
rec.activity = rec.activity.map((a) => ({ ...a, at: '2026-09-03T02:00:00.000Z' }))
const summary = buildDaySummary({
  today: TODAY,
  journal: [
    entry({ id: 'dec', entryType: 'decision', content: '성공보수 10%로 결정', clientId: 'c1' }),
    entry({ id: 'blk', entryType: 'blocker', content: '등기부 미수령' }),
    entry({ id: 'fu', entryType: 'follow_up', dueDate: TODAY, content: '서류 재요청' }),
    entry({ id: 'fu-done', entryType: 'follow_up', dueDate: TODAY, content: '견적 발송', completed: true, completedAt: '2026-09-03T05:00:00.000Z' }),
  ],
  clients: [rec],
  alerts: [alert({ id: 'o', kind: 'task_overdue', severity: 'critical', title: '특허 마감 지남' })],
  events: [ev({ id: 'new', status: 'new', payload: { company_name: '푸른' } }), ev({ id: 'res', status: 'resolved', handledAt: '2026-09-03T04:00:00.000Z', payload: { company_name: '한빛' } })],
  clientNames: names,
})
check('summary: 오늘 처리 = 활동 + 완료 후속 + 처리 이벤트', summary.done.length === 3 && summary.done.some((d) => d.includes('견적 발송')))
check('summary: 아직 남음 = 심각 경고 + 열린 이벤트', summary.remaining.length === 2 && summary.remaining[0].includes('특허'))
check('summary: 내일로 넘김 = 오늘까지 미완 후속조치', summary.carriedOver.join() === '서류 재요청')
check('summary: 결정에 고객명 접두', summary.decisions[0] === '한빛 · 성공보수 10%로 결정')
check('summary: 이슈 = 막힘 + 새 이벤트', summary.issues.length === 2)
check('summary: 텍스트에 5개 블록', (daySummaryText(summary).match(/\n\n/g) ?? []).length === 5)

// 돈 · 자금
let money = normalizeClientOps({ id: 'm', companyName: '돈', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z' })
money = withNewFee(money, { kind: 'deposit', amount: 1000000, dueDate: '2026-09-01' })
money = withNewFee(money, { kind: 'success', amount: 3000000, dueDate: '2026-09-30' })
money = withNewFee(money, { kind: 'interim', amount: null, dueDate: '2026-09-10' })
money = withNewFee(money, { kind: 'deposit', amount: 500000, dueDate: '2026-08-01' })
money = withFee(money, money.fees[3].id, { receivedAt: '2026-08-02' })
const ms = buildMoneySignals([money], TODAY)
check('money: 연체 = 예정일 지난 미수금', ms.overdue.count === 1 && ms.overdue.total === 1000000)
check('money: 예정 = 아직 안 온 돈', ms.scheduled.count === 1 && ms.scheduled.total === 3000000)
check('money: 금액 미정은 합산 제외', ms.unknownAmount === 1)
check('money: 받은 돈 제외', !ms.overdue.items.some((i) => i.amount === 500000))
let fund = normalizeClientOps({ id: 'f', companyName: '자금', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z' })
fund = withNewFunding(fund, { programName: '곧 마감', applyDueDate: '2026-09-05', status: 'preparing' })
fund = withNewFunding(fund, { programName: '멀었음', applyDueDate: '2026-10-30', status: 'watching' })
fund = withNewFunding(fund, { programName: '이미 접수', applyDueDate: '2026-09-04', status: 'submitted' })
const fd = buildFundingDeadlines([fund], TODAY)
check('funding: 14일 내 미접수만', fd.length === 1 && fd[0].programName === '곧 마감' && fd[0].daysLeft === 2)


/* ------------------------------------------------------------------ */
/* 직접 만든 업무 항목                                                   */
/* ------------------------------------------------------------------ */
{
  const custom = normalizeCustomService({ key: 'custom_iso1', label: 'ISO 인증', order: 100 })
  check('custom: 짧은 이름은 라벨에서 만든다', custom.shortLabel === 'ISO 인증')
  const merged = mergeServices([custom])
  check('custom: 기본 6종 뒤에 붙는다', merged.length === BUILTIN_SERVICES.length + 1 && merged[merged.length - 1].key === 'custom_iso1')
  check('custom: 내린 항목은 빠진다', mergeServices([{ ...custom, archived: true }]).length === BUILTIN_SERVICES.length)

  registerCustomServices([toServiceMeta(custom)])
  check('custom: 목록에 실제로 올라간다', SERVICES.some((s) => s.key === 'custom_iso1'))
  const withCustom = normalizeClientOps({
    id: 'c1', companyName: '커스텀', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z',
    services: { custom_iso1: { status: 'in_progress' } },
  } as unknown as Partial<ClientOpsRecord>)
  check('custom: 상태가 저장·복원된다', withCustom.services.custom_iso1.status === 'in_progress')

  // 목록에서 내려도(등록 해제) 이미 적어 둔 기록은 지키다
  registerCustomServices([])
  const kept = normalizeClientOps({
    id: 'c2', companyName: '보관', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z',
    services: { custom_iso1: { status: 'done' } },
  } as unknown as Partial<ClientOpsRecord>)
  check('custom: 목록에 없어도 기록은 남는다', kept.services.custom_iso1?.status === 'done')
}


/* ------------------------------------------------------------------ */
/* 성과 지표 — 있는 기록에서만 계산하고 숫자를 지어내지 않는다          */
/* ------------------------------------------------------------------ */
{
  const k1 = normalizeClientOps({
    id: 'k1', companyName: '지표A', status: 'active', createdAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z',
    services: { patent: { status: 'in_progress', dueDate: '2026-09-01' }, venture: { status: 'in_progress', dueDate: '2026-09-20' } },
    fees: [
      { id: 'a', kind: 'deposit', label: '계약금', amount: 1_000_000, dueDate: '2026-08-01', receivedAt: '2026-08-05' },
      { id: 'b', kind: 'success', label: '성공보수', amount: 2_000_000, dueDate: '2026-08-30', receivedAt: null },
      { id: 'c', kind: 'interim', label: '중도금', amount: null, dueDate: '2026-09-10', receivedAt: null },
    ],
    fundingApplications: [{ id: 'f1', programName: '놓친 공고', status: 'preparing', applyDueDate: '2026-08-20' }],
    activity: [{ id: 'act1', kind: 'service_status', text: 'x', serviceKey: null, at: '2026-09-02T01:00:00.000Z' }],
  } as unknown as Partial<ClientOpsRecord>)
  const k2 = normalizeClientOps({
    id: 'k2', companyName: '지표B', status: 'archived', archivedAt: '2026-08-01T00:00:00.000Z',
    createdAt: '2026-08-01T00:00:00.000Z', updatedAt: '2026-08-01T00:00:00.000Z',
    fees: [{ id: 'z', kind: 'deposit', label: '보관업체', amount: 9_000_000, dueDate: '2026-01-01', receivedAt: null }],
  } as unknown as Partial<ClientOpsRecord>)
  const kj: JournalEntry[] = [
    { id: 'j1', workspaceId: null, ownerId: null, entryDate: '2026-09-03', entryType: 'note', content: 'a', clientId: null, projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: '2026-09-03T00:00:00.000Z', updatedAt: '2026-09-03T00:00:00.000Z' },
    { id: 'j2', workspaceId: null, ownerId: null, entryDate: '2026-07-01', entryType: 'note', content: 'old', clientId: null, projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: '2026-07-01T00:00:00.000Z', updatedAt: '2026-07-01T00:00:00.000Z' },
  ]
  const kpis = buildKpis({ records: [k1, k2], journal: kj, events: [], today: TODAY })
  const by = (key: string) => kpis.find((m) => m.key === key)!

  check('kpi: 14개 지표가 5그룹으로 나뉜다 (D-114 영업 3개)', kpis.length === 14 && kpisByGroup(kpis).length === 5 && kpisByGroup(kpis).every((g) => g.items.length >= 2))
  check('kpi: 잴 수 없는 것은 값 없이 방법만', by('first_action_minutes').value === null && by('first_action_minutes').status === 'unknown' && by('first_action_minutes').method.length > 20)
  check('kpi: 예정일 지난 미수금 — 보관 업체는 제외', by('overdue_receivables_now').value === '1건 · 2,000,000원')
  check('kpi: 근거가 적으면 기준선 만드는 중', by('overdue_receivables_now').status === 'baseline_forming')
  check('kpi: 수금 지연 = 입금일 − 예정일 (4일 늦음)', by('collection_delay_days').value === '4일 늦게 · 제때 0/1건')
  check('kpi: 마감 지난 업무 1 / 진행 2', by('overdue_tasks_now').value === '1건 / 진행 2건')
  check('kpi: 놓친 자금 신청 1/1', by('funding_deadlines_missed').value === '1건 / 마감 있는 신청 1건')
  check('kpi: 관리 중 업체는 보관 제외 1곳', by('active_clients').value === '1곳')
  check('kpi: 30일 기록일 = 일기 1일 + 활동 1일 (오래된 일기 제외)', by('active_days_30').value === '2일 / 30일')
  check('kpi: 이벤트 없으면 처리율은 값 없음', by('events_handled_30').value === null)
  check('kpi: 가입 없으면 가입 지표도 값 없음', by('signups_30').value === null && by('signups_30').group === 'adoption')
  {
    const recentAt = `${shiftDate(TODAY, -3)}T12:00:00.000Z`
    const sEvents = [
      ev({ id: 's1', eventType: 'customer_signed_up', status: 'new', occurredAt: recentAt }),
      ev({ id: 's2', eventType: 'customer_signed_up', status: 'linked', operationsClientId: 'k1', occurredAt: recentAt }),
      ev({ id: 's3', eventType: 'customer_signed_up', status: 'ignored', occurredAt: recentAt }),
      ev({ id: 's-old', eventType: 'customer_signed_up', status: 'resolved', occurredAt: `${shiftDate(TODAY, -40)}T12:00:00.000Z` }),
      ev({ id: 'r1', eventType: 'consultation_requested', status: 'resolved', occurredAt: recentAt }),
    ]
    const sk = buildKpis({ records: [k1], journal: [], events: sEvents, today: TODAY }).find((m) => m.key === 'signups_30')!
    check('kpi: 30일 가입 3명 중 고객사 연결 1명 (40일 전 · 상담 신청 제외)', sk.value === '3명 · 고객사 연결 1명', String(sk.value))
    check('kpi: 가입 지표 근거 수 = 가입 수', sk.basis === 3)
  }
  const summary = kpiStatusSummary(kpis)
  check('kpi: 상태 요약 합이 지표 수', summary.measured + summary.baseline_forming + summary.unknown === kpis.length)
  check('kpi: 목표치 필드가 없다 (숫자 발명 금지)', kpis.every((m) => !('target' in m)))
}

/* ------------------------------------------------------------------ */
/* 회사 기본 정보 — 업체를 열면 바로 보이는 값들                          */
/* ------------------------------------------------------------------ */
{
  const TODAY = '2026-09-07'
  const rec = normalizeClientOps({
    id: 'p1',
    companyName: '한솔테크(주)',
    establishedAt: '2019-03-05',
    businessNumber: '123-45-67890',
    corporateNumber: '110111-1234569',
    businessAddress: '서울시 강남구 …',
    representativeName: '김대표',
    representativeBirth: '1980-12-31',
    contactName: '이과장',
    contactTitle: '부장',
    employeeCount: '5명(대표 포함)',
    shareholders: '대표 60% · 배우자 40%',
    contactPhone: '010-1111-2222',
    businessCategory: '제조업',
    businessItem: '간판 및 광고물 제조업',
    businessItemsExtra: '구조용 금속 판제품 및 공작물 제조업 · 전구 및 램프 제조업',
    documents: { jointCertificate: { received: true, issuedAt: '2026-01-10', note: '대표 USB' } },
  } as unknown as Partial<ClientOpsRecord>)
  const fields = profileFields(rec, TODAY)
  const get = (k: string) => fields.find((f) => f.key === k)!

  check('profile: 설립일에 업력이 붙는다', get('establishedAt').value.includes('8년차'))
  check('profile: 대표자와 담당자가 따로 나온다', get('representativeName').value.startsWith('김대표') && get('contactName').value === '이과장 부장')
  check('profile: 상시근로자·지분 구성이 있다', !get('employeeCount').empty && !get('shareholders').empty)
  check('profile: 공동인증서는 받음·발급일·보관 위치만', get('jointCertificate').value === '받음 · 발급 2026-01-10 · 보관: 대표 USB')
  check('profile: 인증서 칸은 복사 버튼을 붙이지 않는다', get('jointCertificate').copyable === false)
  // 자격증명 저장 금지 — 어떤 칸도 비밀번호를 담지 않는다
  check(
    'profile: 비밀번호를 담는 칸이 없다',
    fields.every((f) => !/비밀번호|password|passwd|pw/i.test(f.key + f.label)),
  )
  check('profile: 주민등록번호를 담는 칸이 없다', fields.every((f) => !/주민|resident/i.test(f.label)))
  check('profile: 종목은 대표 하나만 앞에 둔다', get('businessItem').value === '간판 및 광고물 제조업')
  check('profile: 나머지 종목은 따로 한 줄', get('businessItemsExtra').value.includes('전구 및 램프') && get('businessItemsExtra').wide === true)
  // 서류 없이도 채울 수 있어야 한다 — 인증서만 빼고 전부 화면에서 고칠 수 있다
  check(
    'profile: 인증서를 뺀 모든 칸을 화면에서 고칠 수 있다',
    fields.filter((f) => f.group !== 'credential').every((f) => f.edit !== undefined),
  )
  check('profile: 인증서 칸은 화면에서 직접 못 고친다', get('jointCertificate').edit === undefined)
  check('profile: 네 묶음으로 나뉜다', profileFieldsByGroup(rec, TODAY).map((g) => g.group).join() === 'identity,people,contact,credential')

  // 예전 기록 — 대표 이름을 담당자 칸에 넣어 두었던 것
  const old = normalizeClientOps({ id: 'p2', companyName: '옛기록', contactName: '박대표' } as unknown as Partial<ClientOpsRecord>)
  check('profile: 종목이 하나뿐이면 그 외 줄을 두지 않는다', !profileFields(old, TODAY).some((f) => f.key === 'businessItemsExtra'))
  check('profile: 대표자 칸이 비면 담당자 이름으로 대신한다', profileFields(old, TODAY).find((f) => f.key === 'representativeName')!.value === '박대표')
  check('profile: 안 받은 인증서는 미입력이 아니라 안 받음으로 말한다', profileFields(old, TODAY).find((f) => f.key === 'jointCertificate')!.value === '아직 안 받음')
}

/* ------------------------------------------------------------------ */
/* '해당 없음' — 이 회사에는 아예 없는 일                                 */
/* ------------------------------------------------------------------ */
{
  const TODAY = '2026-09-07'
  check('상태: 여섯 단계', SERVICE_STATUS_ORDER.length === 6 && SERVICE_STATUS_ORDER.includes('not_applicable'))
  check('상태: 해당 없음은 굴러가는 중이 아니다', !isServiceOpen('not_applicable'))
  check('상태: 보류도 굴러가는 중이 아니다', !isServiceOpen('on_hold'))
  check('상태: 해당 없음 판정', isServiceNotApplicable('not_applicable') && !isServiceNotApplicable('on_hold'))
  // 예전에 저장해 둔 'not_applicable' 은 원래 뜻으로 되돌아온다 (보류로 바뀌지 않는다)
  check('상태: 저장된 해당 없음을 보류로 바꾸지 않는다', normalizeServiceStatus('not_applicable') === 'not_applicable')
  check('상태: 예전 8단계는 그대로 진행 중으로', normalizeServiceStatus('submitted') === 'in_progress')

  // 특허가 없는 회사에서 특허를 세면 영원히 100% 가 되지 않는다
  const base = normalizeClientOps({ id: 'na1', companyName: '해당없음테스트' } as unknown as Partial<ClientOpsRecord>)
  const allDone = SERVICES.reduce((r, s) => withService(r, s.key, { status: 'done' }), base)
  check('진행률: 전부 완료면 업무 분모를 다 채운다', clientOpsProgress(allDone, TODAY).servicesDone === SERVICES.length)
  const oneNa = withService(allDone, 'patent', { status: 'not_applicable' })
  const p = clientOpsProgress(oneNa, TODAY)
  check('진행률: 해당 없음은 분모에서 빠진다', p.servicesTotal === SERVICES.length - 1 && p.servicesDone === SERVICES.length - 1)
}

/* ------------------------------------------------------------------ */
/* 지역 — 목록에 주소 전체를 늘어놓지 않는다                              */
/* ------------------------------------------------------------------ */
check('지역: 도 + 시 (시·군·구 글자는 그대로 둔다)', regionOf('경기도 남양주시 순화궁로 282, 221호') === '경기 남양주시')
check('지역: 특별시', regionOf('서울특별시 강남구 테헤란로 123') === '서울 강남구')
check('지역: 시·군·구가 아니면 앞말만', regionOf('세종특별자치시 한누리대로 2130') === '세종')
check('지역: 빈 주소는 빈 값', regionOf('') === '' && regionOf('   ') === '')

/* ------------------------------------------------------------------ */
/* 계약 단계 — 화면은 3단계, 저장은 예전 값 그대로                        */
/* ------------------------------------------------------------------ */
{
  check('계약: 세 단계', CONTRACT_STAGE_ORDER.join() === 'pre,signed,closed')
  check(
    '계약: 한글 이름(D-157 계약 전 · 계약 완료 — 계약 고객은 계약 완료, 예전 끝남도 계약 완료)',
    CONTRACT_STAGE_LABEL.pre === '계약 전' && CONTRACT_STAGE_LABEL.signed === '계약 완료' && CONTRACT_STAGE_LABEL.closed === '계약 완료',
  )
  check('계약: 고르는 칸은 둘(계약 전 · 계약 완료)', CONTRACT_STAGE_CHOICES.join() === 'pre,signed')

  // 예전 네 가지 저장 값이 빠짐없이 세 단계 중 하나로 간다
  const legacy: ClientOpsStatus[] = ['active', 'waiting', 'paused', 'completed']
  check('계약: 예전 값이 모두 옮겨진다', legacy.every((v) => CONTRACT_STAGE_ORDER.includes(contractStageOf(v))))
  check('계약: 진행 중·일시 중지 → 계약 중', contractStageOf('active') === 'signed' && contractStageOf('paused') === 'signed')
  check('계약: 고객 대기 → 계약 전', contractStageOf('waiting') === 'pre')
  check('계약: 종료 → 계약 완료', contractStageOf('completed') === 'closed')

  // 저장 값은 DB check 제약이 받는 네 가지 안에 있어야 한다 (마이그레이션 없이 쓰기 위해)
  const allowed = new Set<string>(legacy)
  check('계약: 저장 값이 DB 가 받는 범위 안', CONTRACT_STAGE_ORDER.every((s) => allowed.has(statusForStage(s))))
  check(
    '계약: 단계 → 저장 → 단계 왕복',
    CONTRACT_STAGE_ORDER.every((s: ContractStage) => contractStageOf(statusForStage(s)) === s),
  )
}

/* ------------------------------------------------------------------ */
/* 번호 서식 — 화면에는 하이픈, 복사는 고를 수 있게                         */
/* ------------------------------------------------------------------ */
{
  // 기록에 어떤 모양으로 들어와 있든 화면은 서류에 적히는 모양으로 보여 준다
  check('번호: 붙은 사업자번호에 하이픈', formatNumberOf('business', '3138112508') === '313-81-12508')
  check('번호: 이미 하이픈이면 그대로', formatNumberOf('business', '313-81-12508') === '313-81-12508')
  check('번호: 법인등록번호 6-7', formatNumberOf('corporate', '1101111234569') === '110111-1234569')
  check('번호: 휴대폰', formatNumberOf('phone', '01023456789') === '010-2345-6789')
  check('번호: 서울 지역번호', formatNumberOf('phone', '0212345678') === '02-1234-5678')
  // 자릿수가 안 맞으면 지어내지 않는다 — 원문 그대로 둔다
  check('번호: 자릿수가 다르면 원문', formatNumberOf('business', '12345') === '12345')
  check('번호: 빈 값은 빈 값', formatNumberOf('phone', '  ') === '')

  check('복사: 숫자만 뽑는다', digitsOf('313-81-12508') === '3138112508')
  check('복사: 숫자가 없으면 원문', digitsOf('없음') === '없음')

  // 설립일이 날것이어도 업력을 읽는다 (날것을 화면에 찍지 않기 위한 전제)
  check('업력: 8자리 설립일', yearsInBusiness('20020216', '2026-09-11')?.nthYear === 25)
  check('업력: 점 구분자', yearsInBusiness('2002.02.16', '2026-09-11')?.nthYear === 25)
  check('업력: 하이픈', yearsInBusiness('2002-02-16', '2026-09-11')?.nthYear === 25)
  check('업력: 못 읽으면 null', yearsInBusiness('언젠가', '2026-09-11') === null)
  check('업력: 말이 안 되는 달은 null', yearsInBusiness('20021316', '2026-09-11') === null)

  // 전체 복사 — 번호에서 하이픈을 뺀 판이 따로 있다
  const rec = normalizeClientOps({
    id: 'c-fmt', companyName: '서식테스트', businessNumber: '3138112508', contactPhone: '01023456789',
  })
  const asIs = profileAsText(rec, '2026-09-11')
  const plain = profileAsText(rec, '2026-09-11', { plainNumbers: true })
  check('전체 복사: 기본은 하이픈 포함', asIs.includes('313-81-12508') && asIs.includes('010-2345-6789'), asIs)
  check('전체 복사: 숫자만 판', plain.includes('3138112508') && plain.includes('01023456789') && !plain.includes('313-81-12508'), plain)
  check('전체 복사: 번호가 아닌 값은 그대로', plain.includes('서식테스트'))

  // 조각마다 따로 복사 — 칸이 나뉜 신청서용
  check('조각: 사업자등록번호 3조각', JSON.stringify(numberSegments('313-81-12508')) === JSON.stringify(['313', '81', '12508']))
  check('조각: 법인등록번호 앞뒤 2조각', JSON.stringify(numberSegments('110111-1234569')) === JSON.stringify(['110111', '1234569']))
  check('조각: 휴대폰 3조각', JSON.stringify(numberSegments('010-2345-6789')) === JSON.stringify(['010', '2345', '6789']))
  check('조각: 나눌 것이 없으면 빈 배열', numberSegments('3138112508').length === 0)
  check('조각: 빈 값', numberSegments('').length === 0 && numberSegments('-').length === 0)
  // 자릿수가 안 맞아 원문 그대로 둔 값은 나누지 않는다 — 조각이 숫자가 아니면 안 나눈다
  check('조각: 숫자가 아닌 조각이 섞이면 안 나눈다', numberSegments('가-나').length === 0 && numberSegments('313-8a-12508').length === 0)
  check('조각: 합치면 보이는 값 그대로', numberSegments('313-81-12508').join('-') === '313-81-12508')
  check('조각: 조각을 이으면 숫자만 판이 된다', numberSegments('313-81-12508').join('') === digitsOf('313-81-12508'))

  // 날짜도 서류 모양으로 — 20020216 을 그대로 찍지 않는다
  check('날짜 서식: 8자리', formatYmd('20020216') === '2002-02-16')
  check('날짜 서식: 점 구분자', formatYmd('2002.2.16') === '2002-02-16')
  check('날짜 서식: 이미 맞는 모양', formatYmd('2002-02-16') === '2002-02-16')
  check('날짜 서식: 못 읽으면 원문 그대로', formatYmd('언젠가') === '언젠가')
  const dated = normalizeClientOps({ id: 'c-date', companyName: '설립일', establishedAt: '20020216' })
  check('설립일 칸: 날것을 찍지 않는다', !profileAsText(dated, '2026-09-11').includes('20020216'), profileAsText(dated, '2026-09-11'))
}

/* ------------------------------------------------------------------ */
/* 계약 — 언제 · 어떤 방식 · 얼마 · 몇 달째                                */
/* ------------------------------------------------------------------ */
{
  const T = '2026-09-11'

  // 사람이 세는 방식 — 계약한 달이 1개월째다
  check('계약 개월: 같은 달', monthsSinceContract('2026-09-01', T) === 1)
  check('계약 개월: 계약일 당일', monthsSinceContract('2026-09-11', T) === 1)
  check('계약 개월: 그 달 계약일 전이면 한 달 덜', monthsSinceContract('2026-08-20', T) === 1)
  check('계약 개월: 그 달 계약일 지나면', monthsSinceContract('2026-08-05', T) === 2)
  check('계약 개월: 해를 넘어', monthsSinceContract('2025-03-15', T) === 18)
  check('계약 개월: 앞날이면 null', monthsSinceContract('2026-12-01', T) === null)
  check('계약 개월: 못 읽으면 null', monthsSinceContract('작년쯤', T) === null)
  check('계약 개월: 빈 칸이면 null', monthsSinceContract('', T) === null)
  check('계약 개월: 8자리도 읽는다', monthsSinceContract('20250315', T) === 18)

  check('계약 표기: 1년 미만', contractAgeText('2026-05-20', T) === '4개월째')
  check('계약 표기: 1년 넘으면 총 개월수 병기', contractAgeText('2025-03-15', T) === '1년 6개월째 (18개월)')
  // 12개월째가 '1년째' 다 — 2025-10-01 계약은 2026-09-11 에 12개월째
  check('계약 표기: 딱 떨어지는 해', contractAgeText('2025-10-01', T) === '1년째 (12개월)', contractAgeText('2025-10-01', T))
  check('계약 표기: 좁은 칸은 괄호 없이', contractAgeShort('2025-03-15', T) === '1년 6개월째')
  check('계약 표기: 못 읽으면 빈 칸', contractAgeText('', T) === '' && contractAgeShort('', T) === '')

  // 요약 — 없는 값을 지어내지 않는다
  const mixed = normalizeClientOps({
    id: 'c-ct1', companyName: '혼합계약',
    contract: {
      signedAt: '2025-03-15', kind: 'mixed', cashAmount: 3_000_000,
      policies: [
        { id: 'p1', insurer: '삼성생명', productName: 'CEO플랜', monthlyPremium: 500_000, startedAt: '2025-04-01', payTerm: '10년납', note: '' },
        { id: 'p2', insurer: '한화손보', productName: '', monthlyPremium: 250_000, startedAt: '', payTerm: '', note: '' },
      ],
      note: '',
    },
  })
  const sm = summarizeContract(mixed.contract, T)
  check('계약 요약: 방식 이름', sm.kindLabel === '현금 + 보험', sm.kindLabel)
  check('계약 요약: 현금과 월납 합계를 한 줄로', sm.moneyText === '현금 3,000,000원 · 월납 750,000원', sm.moneyText)
  check('계약 요약: 보험 건수', sm.policyCount === 2)
  check('계약 요약: 개월수', sm.ageText === '1년 6개월째 (18개월)', sm.ageText)
  check('계약 요약: 월납 합계', monthlyPremiumTotal(mixed.contract) === 750_000)

  const cashOnly = normalizeClientOps({
    id: 'c-ct2', companyName: '현금계약',
    contract: { signedAt: '2024-07-10', kind: 'cash', cashAmount: 8_000_000, policies: [], note: '' },
  })
  const sc = summarizeContract(cashOnly.contract, T)
  check('계약 요약: 현금만이면 월납 줄이 없다', sc.moneyText === '현금 8,000,000원', sc.moneyText)
  check('계약 요약: 보험 없으면 합계 null', monthlyPremiumTotal(cashOnly.contract) === null)

  const empty = normalizeClientOps({ id: 'c-ct3', companyName: '계약없음' })
  const se = summarizeContract(empty.contract, T)
  check('계약 없음: hasAny false', se.hasAny === false)
  check('계약 없음: 모든 줄이 비어 있다', se.ageText === '' && se.kindLabel === '' && se.moneyText === '')
  check('계약 없음: 옛 기록도 빈 계약으로 채워진다', Array.isArray(empty.contract.policies))
  check('계약 있음: hasAny true', sm.hasAny === true)

  // 고쳐 쓰면 활동 기록에 한 줄 남는다
  const changed = withContract(cashOnly, { ...cashOnly.contract, cashAmount: 9_000_000 })
  check('계약 수정: 활동 기록에 남는다', changed.activity[0]?.kind === 'contract', changed.activity[0]?.text)
  const cleared = withContract(cashOnly, { ...cashOnly.contract, cashAmount: null })
  check('계약 수정: 값을 지워도 기록에 남는다', cleared.activity[0]?.kind === 'contract', cleared.activity[0]?.text)
  const untouched = withContract(cashOnly, { ...cashOnly.contract })
  check('계약 수정: 안 바꾸면 기록을 만들지 않는다', untouched.activity.length === cashOnly.activity.length)

  // 해 드린 일 — 이미 저장된 완료 상태를 모아 보여 줄 뿐이다
  const worked = normalizeClientOps({
    id: 'c-ct4', companyName: '이력테스트',
    services: {
      incorporation: { status: 'done', completedAt: '2024-11-08T00:00:00.000Z' },
      patent: { status: 'done', completedAt: '2025-12-03T00:00:00.000Z' },
      venture: { status: 'in_progress' },
      ax: { status: 'waiting_client' },
      policyFund: { status: 'not_started' },
    },
  })
  const dw = doneWorks(worked)
  check('해 드린 일: 끝낸 것만', dw.length === 2, JSON.stringify(dw))
  check('해 드린 일: 최근 것이 위로', dw[0]?.key === 'patent' && dw[1]?.key === 'incorporation')
  check('해 드린 일: 완료 날짜', dw[0]?.at === '2025-12-03', dw[0]?.at)
  check('해 드린 일: 끝나지 않은 것은 빼고', !dw.some((w) => w.key === 'venture' || w.key === 'ax' || w.key === 'policyFund'))
  check('해 드린 일: 아무것도 없으면 빈 목록', doneWorks(empty).length === 0)
}

/* ------------------------------------------------------------------ */
/* 회사 기본 정보 — 직접 만든 칸                                          */
/* ------------------------------------------------------------------ */
{
  const T = '2026-09-11'
  const base = normalizeClientOps({ id: 'c-cf', companyName: '칸테스트', contactName: '김담당' })
  check('직접 만든 칸: 옛 기록은 빈 배열로 채워진다', Array.isArray(base.customFields) && base.customFields.length === 0)

  // 만들기
  const one = withCustomField(base, { group: 'identity', label: '공장 등록번호', value: '충남-2019-0042' })
  check('칸 만들기: 하나 생긴다', one.customFields.length === 1)
  check('칸 만들기: 묶음이 지켜진다', one.customFields[0]?.group === 'identity')
  check('칸 만들기: 활동 기록에 남는다', one.activity[0]?.kind === 'profile' && /공장 등록번호/.test(one.activity[0]?.text ?? ''), one.activity[0]?.text)
  check('칸 만들기: 이름이 비면 만들지 않는다', withCustomField(base, { group: 'people', label: '  ', value: 'x' }).customFields.length === 0)
  check('칸 만들기: 앞뒤 공백은 떼어 낸다', withCustomField(base, { group: 'people', label: ' 세무사 ', value: ' 박세무 ' }).customFields[0]?.label === '세무사')

  // 값이 비어 있어도 칸은 만들어진다 — '아직 안 적은 칸' 으로 남는다
  const blank = withCustomField(base, { group: 'contact', label: '비상 연락처', value: '' })
  check('칸 만들기: 값이 비어도 칸은 남는다', blank.customFields.length === 1 && blank.customFields[0]?.value === '')

  // 고치기 — 이름도 함께
  const id = one.customFields[0]?.id ?? ''
  const fixed = withCustomField(one, { id, group: 'identity', label: '공장등록번호', value: '충남-2019-0043' })
  check('칸 고치기: 새로 만들지 않고 고친다', fixed.customFields.length === 1)
  check('칸 고치기: 이름도 바뀐다', fixed.customFields[0]?.label === '공장등록번호')
  check('칸 고치기: 값도 바뀐다', fixed.customFields[0]?.value === '충남-2019-0043')
  check('칸 고치기: 안 바꾸면 기록을 만들지 않는다', withCustomField(one, { id, group: 'identity', label: '공장 등록번호', value: '충남-2019-0042' }).activity.length === one.activity.length)
  const moved = withCustomField(one, { id, group: 'people', label: '공장 등록번호', value: '충남-2019-0042' })
  check('칸 고치기: 묶음을 옮길 수 있다', moved.customFields[0]?.group === 'people')

  // 지우기
  const gone = withoutCustomField(one, id)
  check('칸 없애기: 사라진다', gone.customFields.length === 0)
  check('칸 없애기: 활동 기록에 남는다', gone.activity[0]?.kind === 'profile' && /지움/.test(gone.activity[0]?.text ?? ''), gone.activity[0]?.text)
  check('칸 없애기: 없는 id 는 아무 일도 없다', withoutCustomField(one, 'nope').customFields.length === 1)

  // 화면 목록에 섞여 나온다
  const shown = profileFields(one, T)
  const mine = shown.find((x) => x.label === '공장 등록번호')
  check('직접 만든 칸: 목록에 나온다', mine !== undefined)
  check('직접 만든 칸: 지울 수 있는 칸으로 표시된다', mine?.custom === id)
  check('직접 만든 칸: 복사할 수 있다', mine?.copyable === true)
  check('직접 만든 칸: 제 묶음에 들어간다', profileFieldsByGroup(one, T).find((g) => g.group === 'identity')?.fields.some((f) => f.custom === id) === true)
  check('직접 만든 칸: 전체 복사에도 들어간다', profileAsText(one, T).includes('공장 등록번호: 충남-2019-0042'))
  check('직접 만든 칸: 값이 비면 아직 안 적은 칸으로 센다', profileFields(blank, T).find((x) => x.label === '비상 연락처')?.empty === true)

  // 표준 칸은 값만 비운다 — 칸 자체는 남는다 (담당자가 대표일 때)
  const cleared = normalizeClientOps({ ...base, contactName: '' })
  const contact = profileFields(cleared, T).find((x) => x.key === 'contactName')
  check('표준 칸: 값을 비우면 빈 칸이 된다', contact?.empty === true)
  check('표준 칸: 비워도 칸은 남는다', contact !== undefined)
  check('표준 칸: 비운 값은 전체 복사에서 빠진다', !profileAsText(cleared, T).includes('담당자:'))

  // 저장된 값이 망가져 있어도 칸을 잃지 않는다
  const messy = normalizeClientOps({
    id: 'c-cf2', companyName: '이상한기록',
    customFields: [
      { id: '', group: 'nowhere', label: '이상한묶음', value: 'v' },
      { id: 'k2', group: 'contact', label: '', value: '이름없음' },
    ] as never,
  })
  check('직접 만든 칸: 묶음이 이상하면 회사로 보낸다', messy.customFields.find((f) => f.label === '이상한묶음')?.group === 'identity')
  check('직접 만든 칸: id 가 없으면 만들어 준다', (messy.customFields.find((f) => f.label === '이상한묶음')?.id ?? '') !== '')
  check('직접 만든 칸: 이름 없는 칸은 버린다', !messy.customFields.some((f) => f.label === ''))
}

/* ------------------------------------------------------------------ */
/* 수금 — 청구액 · 영업자 수수료 · 내 몫 · 이익률                          */
/* ------------------------------------------------------------------ */
{
  // 대표가 든 예시: 2,000만원 중 200만원이 영업자에게 → 내 몫 1,800만원 = 90%
  const m = feeMathOf({ amount: 20_000_000, agentFee: 2_000_000 })
  check('이익률: 2000만 중 200만 나가면 90%', m.marginPct === 90, String(m.marginPct))
  check('내 몫: 1,800만원', m.net === 18_000_000)
  check('이익률 표기: 정수면 소수점 없이', marginText(90) === '90%')
  check('이익률 표기: 소수점 한 자리', marginText(63.6) === '63.6%')

  check('이익률: 수수료가 없으면 100%', feeMathOf({ amount: 5_000_000, agentFee: null }).marginPct === 100)
  check('이익률: 수수료가 0이어도 100%', feeMathOf({ amount: 5_000_000, agentFee: 0 }).marginPct === 100)
  check('이익률: 청구액이 미정이면 null', feeMathOf({ amount: null, agentFee: 1_000_000 }).marginPct === null)
  check('내 몫: 청구액이 미정이면 null', feeMathOf({ amount: null, agentFee: 1_000_000 }).net === null)
  check('이익률: 청구액 0이면 null — 0으로 나누지 않는다', marginPct(0, 100) === null)
  check('이익률: 수수료가 더 크면 음수 그대로', feeMathOf({ amount: 1_000_000, agentFee: 1_500_000 }).marginPct === -50)
  check('이익률: 반올림은 소수점 한 자리', feeMathOf({ amount: 5_500_000, agentFee: 2_000_000 }).marginPct === 63.6)
  check('수수료: 음수는 없는 것으로 본다', feeMathOf({ amount: 1_000_000, agentFee: -5 }).agent === 0)

  // 합계 — 받은 것과 못 받은 것을 '내 몫' 기준으로도 센다
  const rec = normalizeClientOps({
    id: 'c-fee', companyName: '수금테스트',
    fees: [
      { id: 'f1', kind: 'deposit', label: '계약금', amount: 3_000_000, agentFee: null, dueDate: '', receivedAt: '2026-08-25' },
      { id: 'f2', kind: 'success', label: '성공보수', amount: 5_500_000, agentFee: 2_000_000, dueDate: '', receivedAt: null },
      { id: 'f3', kind: 'interim', label: '중도금', amount: null, agentFee: null, dueDate: '', receivedAt: null },
    ] as never,
  })
  const t = feeTotals(rec.fees)
  check('합계: 청구액', t.gross === 8_500_000, String(t.gross))
  check('합계: 영업자 수수료', t.agent === 2_000_000)
  check('합계: 내가 받는 돈', t.net === 6_500_000)
  check('합계: 못 받은 청구액', t.unpaidGross === 5_500_000)
  check('합계: 못 받은 내 돈 — 수수료를 뺀 것', t.unpaidNet === 3_500_000, String(t.unpaidNet))
  check('합계: 이미 받은 내 돈', t.receivedNet === 3_000_000)
  check('합계: 금액 미정은 세되 합산하지 않는다', t.unknownCount === 1)
  check('합계: 전체 이익률', t.marginPct !== null && Math.abs(t.marginPct - 76.5) < 0.05, String(t.marginPct))
  check('합계: 항목이 없으면 0', feeTotals([]).gross === 0 && feeTotals([]).marginPct === null)
  check('수수료: 옛 기록에 칸이 없어도 읽힌다', rec.fees[0]?.agentFee === null)

  // 내 몫 한 줄 — 모든 화면이 같은 함수를 쓴다 (D-74)
  check('내 몫: 청구액 − 수수료', netAmountOf({ amount: 5_500_000, agentFee: 2_000_000 }) === 3_500_000)
  check('내 몫: 수수료가 없으면 청구액 그대로', netAmountOf({ amount: 5_500_000, agentFee: null }) === 5_500_000)
  check('내 몫: 금액 미정은 0 — 합산에서 빠진다', netAmountOf({ amount: null, agentFee: 1_000_000 }) === 0)
  const prog = clientOpsProgress(rec, '2026-09-14')
  check('진행 요약: 못 받은 청구액은 그대로', prog.unpaidAmount === 5_500_000)
  check('진행 요약: 못 받은 내 돈은 수수료를 뺀 것', prog.unpaidNet === 3_500_000, String(prog.unpaidNet))
  const withDue = { ...rec, fees: rec.fees.map((f) => (f.id === 'f2' ? { ...f, dueDate: '2026-09-01' } : f)) }
  const sig = buildMoneySignals([withDue], '2026-09-14')
  check('오늘 돈: 연체 합계는 내 몫', sig.overdue.total === 3_500_000, String(sig.overdue.total))
  check('오늘 돈: 청구 기준은 따로 남긴다', sig.overdue.gross === 5_500_000)
  check('오늘 돈: 수수료가 없는 곳은 내 몫 = 청구', ms.overdue.total === ms.overdue.gross && ms.scheduled.total === ms.scheduled.gross)
  const kpi = buildKpis({ today: '2026-09-14', records: [withDue], journal: [], events: [] }).find((k) => k.key === 'overdue_receivables_now')
  check('KPI: 연체 금액도 내 몫', kpi?.value === '1건 · 3,500,000원', JSON.stringify(kpi))

  // 영업자 이름 — 누구한테 얼마
  const named = withNewFee(rec, { kind: 'success', amount: 4_000_000, agentFee: 1_000_000, agentName: ' 김영업 ' })
  check('영업자 이름: 앞뒤 공백을 지우고 저장', named.fees.at(-1)?.agentName === '김영업')
  check('영업자 이름: 옛 기록에 칸이 없어도 빈 문자열', rec.fees[0]?.agentName === '')
  const named2 = withNewFee(named, { kind: 'interim', amount: 2_000_000, agentFee: 500_000, agentName: '김영업' })
  const shares = agentShares(named2.fees)
  check('영업자별 합계: 같은 이름은 합친다', shares.find((s) => s.name === '김영업')?.amount === 1_500_000, JSON.stringify(shares))
  check('영업자별 합계: 이름 없는 수수료는 "이름 없음"', shares.find((s) => s.name === '이름 없음')?.amount === 2_000_000)
  check('영업자별 합계: 많이 나가는 순', shares[0]?.name === '이름 없음' && shares[1]?.name === '김영업')
  check('영업자별 합계: 수수료 없는 항목은 세지 않는다', agentShares([{ agentFee: null, agentName: '아무개' }]).length === 0)
}

/* ------------------------------------------------------------------ */
/* 업체 검색 — 회사명 말고도 내가 적어 둔 것 전부에서 (D-76)               */
/* ------------------------------------------------------------------ */
{
  let r = normalizeClientOps({
    id: 's1', companyName: '한솔테크', contactName: '박담당', contactPhone: '010-1234-5678',
    corporateNumber: '110111-1234569', businessNumber: '123-45-67890',
  })
  r = withCustomField(r, { group: 'contact', label: '담당 세무사', value: '김세무' })
  r = withNewFee(r, { kind: 'success', amount: 1_000_000, agentFee: 100_000, agentName: '최영업' })
  check('검색: 회사명', matchesClientSearch(r, '한솔'))
  check('검색: 대소문자 무시', matchesClientSearch(r, 'ㅎ') === false && matchesClientSearch(normalizeClientOps({ id: 'x', companyName: 'Acme' }), 'acme'))
  check('검색: 빈 검색어는 전부', matchesClientSearch(r, '  '))
  check('검색: 직접 만든 칸의 값', matchesClientSearch(r, '김세무'))
  check('검색: 직접 만든 칸의 이름', matchesClientSearch(r, '세무사'))
  check('검색: 영업자 이름', matchesClientSearch(r, '최영업'))
  check('검색: 법인번호', matchesClientSearch(r, '110111'))
  check('검색: 전화 뒷자리 — 하이픈 없이', matchesClientSearch(r, '5678'))
  check('검색: 사업자번호 — 하이픈 있게 적어도', matchesClientSearch(r, '123-45'))
  check('검색: 사업자번호 — 하이픈 없이 적어도', matchesClientSearch(r, '12345'))
  check('검색: 없는 말은 안 맞는다', matchesClientSearch(r, '없는회사') === false)
  check('검색: 없는 번호는 안 맞는다', matchesClientSearch(r, '9999') === false)
  check('검색 문자열: 업무 일기 내용은 넣지 않는다', !clientSearchText(r).includes('활동'))

  // 검색 근거 — 어느 칸이 맞았는지 (D-80)
  check('검색 근거: 회사명이 맞으면 말하지 않는다', searchHit(r, '한솔') === null)
  check('검색 근거: 직접 만든 칸', JSON.stringify(searchHit(r, '김세무')) === JSON.stringify({ label: '담당 세무사', value: '김세무' }))
  check('검색 근거: 전화 뒷자리', searchHit(r, '5678')?.label === '담당자 휴대폰')
  check('검색 근거: 영업자', searchHit(r, '최영업')?.label === '영업자')
  check('검색 근거: 안 맞으면 null', searchHit(r, '없음') === null)
  check('검색 근거: 빈 검색어는 null', searchHit(r, '') === null)
}

/* ------------------------------------------------------------------ */
/* 서류 칸 직접 만들기 (D-82)                                            */
/* ------------------------------------------------------------------ */
{
  const T = '2026-09-14'
  let r = normalizeClientOps({ id: 'doc1', companyName: '서류테스트' })
  check('서류 칸: 처음에는 없다', r.customDocuments.length === 0)
  check('서류 칸: 기본 13종', allDocumentMetas(r).length === DOCUMENTS.length)

  r = withCustomDocument(r, { label: ' 법인인감증명서 ', validMonths: 3 })
  const made = r.customDocuments[0]
  check('서류 칸: 앞뒤 공백을 지우고 만든다', made?.label === '법인인감증명서')
  check('서류 칸: 키는 customdoc_ 로 시작한다', isCustomDocumentKey(made?.key ?? ''))
  check('서류 칸: 유효기간이 남는다', made?.validMonths === 3)
  check('서류 칸: 기본 칸 뒤에 붙는다', allDocumentMetas(r).length === DOCUMENTS.length + 1 && allDocumentMetas(r).at(-1)?.label === '법인인감증명서')
  check('서류 칸: 만들면 상태 칸도 생긴다', r.documents[made.key]?.received === false)
  check('서류 칸: 파일을 받는 칸이다', customDocumentMeta(made).needsFile === true)
  check('서류 칸: 이름 없는 칸은 만들지 않는다', withCustomDocument(r, { label: '   ' }).customDocuments.length === 1)
  check('서류 칸: 만든 것이 활동 기록에 남는다', r.activity[0]?.text === '서류 칸 추가 — 법인인감증명서')

  // 진행률·만료가 기본 서류와 똑같이 돈다
  r = withDocument(r, made.key, { received: true, issuedAt: '2026-01-01' })
  const view = documentStatus(made.key, r.documents[made.key], T, documentMetaOf(r, made.key))
  check('서류 칸: 유효기간이 지나면 만료로 본다', view.expired === true && view.expiresOn === '2026-04-01', JSON.stringify(view.expiresOn))
  check('서류 칸: 이름으로 활동 기록', r.activity[0]?.text === '법인인감증명서 받음')
  check('서류 칸: 진행률 분모에 들어간다', clientOpsProgress(r, T).documentsTotal === DOCUMENTS.length + 1)
  r = withDocument(r, made.key, { issuedAt: '2026-09-01' })
  check('서류 칸: 유효하면 보유로 센다', clientOpsProgress(r, T).documentsUsable === 1)

  // 이름 고치기 — 키는 그대로여야 파일이 떨어지지 않는다
  const renamed = withCustomDocument(r, { id: made.id, label: '법인 인감증명서(최신)' })
  check('서류 칸: 이름을 고쳐도 키는 그대로', renamed.customDocuments[0]?.key === made.key)
  check('서류 칸: 이름 변경이 기록에 남는다', renamed.activity[0]?.text.includes('서류 칸 이름 변경'))

  // 없애기 — 정의만 지우고 상태는 남긴다
  const gone = withoutCustomDocument(renamed, made.id)
  check('서류 칸: 없애면 목록에서 빠진다', gone.customDocuments.length === 0)
  check('서류 칸: 없애도 올린 파일 경로는 남는다', gone.documents[made.key]?.received === true)
  check('서류 칸: 없앤 것이 기록에 남는다', gone.activity[0]?.text.includes('서류 칸 없앰'))
  check('서류 칸: 지운 칸의 이름은 기본 서류로 떨어지지 않는다', documentMetaOf(gone, made.key).label === '(지운 서류 칸)')
  check('서류 칸: 없는 id 는 아무 일도 없다', withoutCustomDocument(gone, 'nope') === gone)

  // 다시 읽어도 살아남는다 (payload 저장 — 마이그레이션 없음)
  const round = normalizeClientOps(JSON.parse(JSON.stringify(renamed)))
  check('서류 칸: 저장했다 읽어도 남는다', round.customDocuments[0]?.label === '법인 인감증명서(최신)')
  check('서류 칸: 상태도 함께 남는다', round.documents[made.key]?.issuedAt === '2026-09-01')
  const orphan = normalizeClientOps({ id: 'o', companyName: '고아', documents: { customdoc_zzz: { received: true, storagePath: 'p' } } as never })
  check('서류 칸: 정의가 없어진 상태도 버리지 않는다', orphan.documents.customdoc_zzz?.storagePath === 'p')
  check('서류 칸: 이름 없는 정의는 버린다', normalizeClientOps({ id: 'x', companyName: 'x', customDocuments: [{ label: '  ' }] as never }).customDocuments.length === 0)
  check('서류 칸: 유효기간이 0 이하면 없는 것으로', withCustomDocument(normalizeClientOps({ id: 'y', companyName: 'y' }), { label: 'ㄱ', validMonths: 0 }).customDocuments[0]?.validMonths === null)
  check('서류 칸: 키는 매번 다르다', makeCustomDocumentKey() !== makeCustomDocumentKey())
}

/* ------------------------------------------------------------------ */
/* 서류 종류 판별 — 한꺼번에 올리기 (D-84)                                */
/* ------------------------------------------------------------------ */
{
  const base = normalizeClientOps({ id: 'cls', companyName: '판별' })
  const withSeal = withCustomDocument(base, { label: '법인인감증명서', validMonths: 3 })
  const metas = allDocumentMetas(base)
  const metasSeal = allDocumentMetas(withSeal)
  const biz = `사업자등록증 ( 법인사업자 )
등록번호 : 123-45-67890
법인명(단체명) : 주식회사 한솔테크
개업연월일 : 2020 년 03 월 02 일
사업장 소재지 : 서울특별시 강남구
업 태 : 정보통신업   종 목 : 소프트웨어 개발
교부일자 : 2026 년 08 월 20 일`
  const reg = `등기사항전부증명서(말소사항 포함) - 법인
등기번호 012345   등록번호 110111-1234569
상호 주식회사 한솔테크
회사성립연월일 2020 년 02 월 28 일
1주의 금액 금 5,000 원
임원에 관한 사항  사내이사 김대표  대표이사 김대표
2026년 09월 01일  서울중앙지방법원 등기국`
  const idc = `주민등록증
홍 길 동
900101-1234567
서울특별시 종로구
2015. 03. 02.  서울특별시 종로구청장`
  const sme = `중소기업확인서
확인서 번호 제 2026-1234 호   기업구분 소기업
유효기간 2026.04.01 ~ 2027.03.31
중소벤처기업부장관`
  const hi = `건강보험 자격득실 확인서
가입자 구분 직장가입자  사업장명칭 주식회사 한솔테크
자격취득일 2020.03.02
발급일자 2026년 09월 10일  국민건강보험공단`
  const seal = `법인인감증명서
상호 주식회사 한솔테크   인감 (인)
발급일자 2026년 09월 12일`

  const c1 = classifyDocument({ text: biz, fileName: 'scan001.pdf' }, metas)
  check('판별: 사업자등록증 — 확실', c1.key === 'businessRegistration' && c1.confidence === 'sure', JSON.stringify(c1))
  check('판별: 교부일자를 발급일로 읽는다', c1.issuedAt === '2026-08-20', String(c1.issuedAt))
  check('판별: 근거를 사람 말로', c1.reason.includes('사업자등록증'))
  const c2 = classifyDocument({ text: reg, fileName: 'x.pdf' }, metas)
  check('판별: 등기부등본 — 확실', c2.key === 'corporateRegistry' && c2.confidence === 'sure', JSON.stringify(c2.scores))
  check('판별: 등기부의 마지막 날짜가 발급일', c2.issuedAt === '2026-09-01', String(c2.issuedAt))
  const c3 = classifyDocument({ text: idc, fileName: 'IMG_0001.jpg' }, metas)
  check('판별: 신분증 — 확실', c3.key === 'representativeId' && c3.confidence === 'sure', JSON.stringify(c3.scores))
  const c4 = classifyDocument({ text: sme, fileName: 'a.pdf' }, metas)
  check('판별: 중소기업확인서 — 확실', c4.key === 'smeCertificate' && c4.confidence === 'sure', JSON.stringify(c4.scores))
  const c5 = classifyDocument({ text: hi, fileName: 'b.pdf' }, metas)
  check('판별: 건강보험 득실확인서 — 확실 + 발급일', c5.key === 'healthInsurance' && c5.confidence === 'sure' && c5.issuedAt === '2026-09-10', JSON.stringify(c5))

  // 칸이 없는 알려진 서류 → 이름을 제안한다
  const c6 = classifyDocument({ text: seal, fileName: 'seal.pdf' }, metas)
  check('판별: 칸이 없는 인감증명서는 새 칸을 제안한다', c6.key === null && c6.suggestedLabel === '법인인감증명서' && c6.confidence === 'maybe', JSON.stringify(c6))
  // 같은 이름의 칸이 있으면 그 칸으로
  const c7 = classifyDocument({ text: seal, fileName: 'seal.pdf' }, metasSeal)
  check('판별: 인감증명서 칸이 있으면 그 칸으로 확실', c7.key === withSeal.customDocuments[0].key && c7.confidence === 'sure', JSON.stringify(c7))

  // 글자를 못 읽었을 때 — 파일 이름만으로는 확인 필요
  const c8 = classifyDocument({ text: '', fileName: '한솔 사업자등록증.hwp' }, metas)
  check('판별: 이름만 맞으면 확인 필요', c8.key === 'businessRegistration' && c8.confidence === 'maybe', JSON.stringify(c8))
  const c9 = classifyDocument({ text: '', fileName: 'scan_0042.jpg' }, metas)
  check('판별: 아무 힌트도 없으면 모름', c9.key === null && c9.confidence === 'unknown')
  // 문구가 한둘만 겹치면 확인 필요
  const c10 = classifyDocument({ text: '대표이사 김대표 귀하. 업태 서비스업.', fileName: 'memo.txt' }, metas)
  check('판별: 약한 근거는 확실로 올리지 않는다', c10.confidence !== 'sure', JSON.stringify(c10))
  // 파일을 받지 않는 칸은 후보가 아니다
  check('판별: 휴대폰번호 칸은 후보가 아니다', !Object.keys(c1.scores).includes('representativePhone'))
  // 직접 만든 칸 이름 그대로도 맞춘다
  const withTax = withCustomDocument(base, { label: '국세완납증명서' })
  const c11 = classifyDocument({ text: '국세완납증명서 발급 — 체납액 없음', fileName: 'x.txt' }, allDocumentMetas(withTax))
  check('판별: 직접 만든 칸 이름이 본문에 있으면 그 칸', c11.key === withTax.customDocuments[0].key, JSON.stringify(c11))
  check('발급일: 라벨 뒤 날짜', findIssuedDate('발급일자: 2026.09.10') === '2026-09-10')
  check('발급일: 말이 안 되는 해는 버린다', findIssuedDate('발급일자 1850년 1월 1일') === null)
  check('발급일: 없으면 null', findIssuedDate('아무 날짜 없음') === null)
  check('판별: 알려진 추가 서류 목록에 중복 이름이 없다', new Set(KNOWN_EXTRA_DOCS.map((k) => k.label)).size === KNOWN_EXTRA_DOCS.length)
}

/* ------------------------------------------------------------------ */
/* 세금 계산기 — 원본 계산식 그대로 (D-85). 화면 대조는 e2e/tax-parity.mjs */
/* ------------------------------------------------------------------ */
{
  check('세금: won 은 원본 모양', won(1234567.6) === '1,234,568원' && won(-5) === '-5원' && won(NaN) === '-')
  check('세금: pct 는 소수 한 자리', pct(0.123456) === '12.3%' && pct(0.4, 0) === '40%')
  check('세금: 근로소득 누진세율 — 1억 4천만 원 경계', salaryBracketTax(14000000) === 840000 && Math.round(salaryBracketTax(50000000)) === 6240000)
  check('세금: 상속·증여 세율 — 10억 경계', inheritGiftTax(1000000000) === 240000000)
  check('세금: 증여공제 — 배우자 6억', giftDeduction('배우자') === 600000000 && giftDeduction('타인') === 0)
  check('세금: 예전 누진세율표(퇴직) — 4,600만 경계', Math.round(oldBracketTax(46000000)) === 5820000)
  check('세금: 법인세(원본 이름 corpTaxLocal = 2026 국세 10%) — 2억 경계', corpTaxLocal(200000000) === 20000000)
  // D-341 세금 계산기(01~09)는 세무사 검토본 그대로 — 계산식 · 로직을 바꾸지 않는다(2026-10-29 대표 지시).
  //        파일 지문(export 낱말만 빼고)이 검토본과 같아야 한다. 바꿔야 하면 먼저 대표 확인 → 지문을 새로 적는다.
  {
    const norm = (src: string) => src.replace(/\r\n?/g, '\n').replace(/\bexport /g, '')
    const fnv = (src: string) => {
      let x = 0x811c9dc5
      for (let i = 0; i < src.length; i++) x = Math.imul(x ^ src.charCodeAt(i), 0x01000193) >>> 0
      return x.toString(16)
    }
    check('D-341 세금 계산기 계산식 = 세무사 검토본(지문 906a4fa3) — 바꾸려면 대표 확인', fnv(norm(taxCalcSrc)) === '906a4fa3', fnv(norm(taxCalcSrc)))
    check('D-341 검토본 그대로: 법인세 05 특정법인 10% · 06 감자 · 증자 9%(2억 경계) · 가지급금 기본 20%', corpTaxLocal(200000000) === 20000000 && corpTaxNational(200000000) === 18000000 && defaultValues(calculatorOf('t1')!).g_corp === '20')
    const t9 = calculatorOf('t9')!
    const g = t9.subs.find((x) => x.key === 'inc_a')!.compute(defaultValues(t9)).blocks.flatMap((b) => b.lines).find((l) => l.k === '배당가산액(Gross-up)')?.v
    check('D-341 검토본 그대로: 배당가산액 11%(배당 1억 → 8,800,000원)', g === '8,800,000원', g)
    // 비상장주식 — 순손익 가중(결산연도 3 · 직전 2 · 1년전 1) · 일반법인 2:3
    const base = { shares: 10000, ratePct: 10, asset: 3_000_000_000, debt: 1_000_000_000, reBook: 0, reFair: 0, severance: 0, goodwill: 0, corpType: '일반법인', months: [0, 0, 0] as [number, number, number], caps: [0, 0, 0] as [number, number, number] }
    const r = unlistedShareValuation({ ...base, income: [100_000_000, 200_000_000, 300_000_000] })
    check('세금: 비상장주식 순손익 가중 · 일반법인 2:3 · 1주 220,000원', Math.round(r.perShareIncomeValue) === 233333 && Math.round(r.finalPerShare) === 220000, JSON.stringify({ i: r.perShareIncomeValue, f: r.finalPerShare }))
    // D-332 기준 연도 · 다음 점검 — 해가 바뀌면 알림(고용 · 창업 · 연구소 기준)
    check('D-332 기준표 2027년(D-1077 개정 반영) · 다음 점검 2028-01-01 · 2027-12-31 은 그대로 · 2028-01-01 부터 알림', lawBasisStatus('2027-12-31').stale === false && lawBasisStatus('2028-01-01').stale === true && lawBasisStatus('2027-01-01').nextReview === '2028-01-01')
    check('D-1077 기준표 — 법인세 칸에 06 계산기 세율이 2026년부터 낡았다고 · 상속 칸에 가업승계 6/30 · 7/1 · 자기주식 · 연구 칸에 지방 비율', !!lawBasis().find((b) => b.id === 'corp')!.note?.includes('10 · 20 · 22 · 25%') && ['2027.6.30까지', '2027.7.1부터', '자기주식'].every((w) => lawBasis().find((b) => b.id === 'inherit')!.rows.some((x) => x.label.includes(w))) && lawBasis().find((b) => b.id === 'rnd')!.rows.some((x) => x.value.includes('4권역 150%')))
    // D-321 · D-341 계산 기준표 — 세금 칸은 검토본 계산기 함수에서 읽은 값
    const basis = lawBasis()
    const sec = (id: string) => basis.find((b) => b.id === id)
    const rowsText = (id: string) => (sec(id)?.rows ?? []).map((x) => `${x.label}=${x.value}`).join(' | ')
    check('D-321 기준표 11칸(D-334 고용지원금 · D-978 신청기한 · 감원 제한 더함) · 칸마다 기준 · 쓰는 곳', basis.length === 11 && basis.some((b) => b.id === 'subsidyClaim' && b.basis.includes('2027-01-01 확인') && b.rows.some((r) => r.label === '고용촉진장려금' && r.value.includes('1년 6개월'))) && basis.every((b) => b.basis.length > 4 && b.usedIn.length > 4 && b.rows.length > 0), basis.map((b) => b.id).join())
    check('D-334 기준표 고용지원금 = 규칙표(청년도약 720만 · 계속고용 1,080만 · 1,440만 · 정년에 이른 기존 직원)', rowsText('subsidy').includes('청년일자리도약장려금=720만') && rowsText('subsidy').includes('최대 3년(1,080만 · 1,440만)') && rowsText('subsidy').includes('정년에 이른 기존 직원'), rowsText('subsidy'))
    check('D-341 기준표 법인세 = 계산기 함수(05 특정법인 10 · 20 · 22 · 25% · 06 감자 · 증자 9 · 19 · 21 · 24% · 07 기본 20%)', rowsText('corp').includes('05 특정법인 증여의제=10% · 20% · 22% · 25%') && rowsText('corp').includes('06 불균등 증자 · 감자 — 법인세 상당액=9% · 19% · 21% · 24%') && rowsText('corp').includes('07 가지급금 — 법인세 적용세율=기본 20%') && sec('corp')!.basis.includes('세무사 검토본'), rowsText('corp'))
    check('D-321 기준표 소득세 1,400만 이하 6% · 10억 초과 45% · 02 퇴직급여 옛 구간표 · 배당가산 11% · 4대보험 4.75% · 3.595% · 13.14%', rowsText('income').includes('1,400만 이하=6%') && rowsText('income').includes('10억 초과=45%') && rowsText('income').includes('1,200만 · 4,600만 · 8,800만 구간표(6% · 15% · 24%') && rowsText('income').includes('배당가산율(Gross-up)=11%') && rowsText('insurance').includes('4.75%') && rowsText('insurance').includes('3.595%') && rowsText('insurance').includes('13.14%'), rowsText('income'))
    check('D-341 기준표 상속 · 증여 — 세율 10~50% · 혼인출산 공제 줄 없음 · 신고세액공제는 08 상속세만 · 고용 2026 표 · 창업 75%', rowsText('inherit').includes('과세표준 30억 초과=50%') && !rowsText('inherit').includes('혼인출산') && rowsText('inherit').includes('신고세액공제=08 상속세 계산기 3%') && rowsText('employ').includes('700 → 1,600 → 1,700만') && rowsText('startup').includes('청년 75%'), rowsText('inherit'))
  }
  check('세금: 2026 종합소득세 — 5천만 원', Math.round(incomeTax9(50000000)) === 6240000)
  check('세금: 근속연수 1년 미만 절상', yearsRoundUp9('2016-01-01', '2026-03-02') === 11 && yearsRoundUp9('2020-01-01', '2020-06-01') === 1)
  const s = computeSalary(10000000)
  check('세금: 월 1,000만 급여의 4대보험(연)', s.insTotal === s.pension + s.health + s.ltc && s.pension === 3756300, String(s.pension))
  check('세금: 계산기 9종, 번호 01~09', TAX_CALCULATORS.length === 9 && TAX_CALCULATORS.map((c) => c.no).join() === '01,02,03,04,05,06,07,08,09')
  for (const c of TAX_CALCULATORS) {
    const v = defaultValues(c)
    for (const sub of c.subs) {
      const out = sub.compute(v)
      check(`세금: ${c.key}/${sub.key} 기본값으로 결과가 나온다`, out.blocks.length > 0 && out.blocks.every((b) => b.lines.length > 0))
      const bad = out.blocks.flatMap((b) => b.lines).filter((l) => l.cls !== 'divider' && (l.v === '' || l.v.includes('NaN') || l.v.includes('undefined')))
      check(`세금: ${c.key}/${sub.key} 값이 비거나 NaN 이 없다`, bad.length === 0, JSON.stringify(bad.slice(0, 2)))
    }
  }
  const ids = new Set<string>()
  let dup = ''
  for (const c of TAX_CALCULATORS) for (const g of [...(c.shared ?? []), ...c.subs.flatMap((s) => s.groups)]) for (const f of g.fields) { if (ids.has(f.id)) dup = f.id; ids.add(f.id) }
  check('세금: 입력 칸 id 가 겹치지 않는다', dup === '', dup)
  // D-109: 09 비상장주식 가치평가 — 크레탑 주식가치 탭과 같은 함수. 기본값을 손으로 푼 값과 맞춘다.
  const base = {
    shares: 138000, ratePct: 10, asset: 3e9, debt: 1e9, reBook: 6e8, reFair: 8e8, severance: 0, goodwill: 0, corpType: '일반법인',
    income: [2.5e8, 5e8, 4.2e8] as [number, number, number], months: [8, 3, 10] as [number, number, number], caps: [0, -2e8, 0] as [number, number, number],
  }
  const uv = unlistedShareValuation(base)
  check('비상장: 순자산가액 = 자산 − 부채 + 부동산 평가차액', uv.netAssetValue === 2.2e9)
  check('비상장: 감자 조정 순손익 (−2천만 · −5백만 · 0)', uv.netIncome.join() === [2.3e8, 4.95e8, 4.2e8].join(), uv.netIncome.join())
  check('비상장: 기업가치 = 순자산 40% + 순손익가치 60% = 33.6억', Math.abs(uv.totalValue - 3.36e9) < 1, String(uv.totalValue))
  check('비상장: 부동산 비율 25% → 자동판정 일반법인', Math.abs(uv.reRatio - 0.25) < 1e-12 && uv.autoType === '일반법인')
  const t3 = calculatorOf('t3')!
  const t3line = t3.subs[0].compute(defaultValues(t3)).blocks[0].lines.find((l) => l.k.startsWith('1주당 평가액'))
  check('비상장: 세금 계산기 09 화면 값 = 같은 함수 값', t3line?.v === won(uv.finalPerShare), `${t3line?.v} vs ${won(uv.finalPerShare)}`)
  const loss = unlistedShareValuation({ ...base, income: [0, 0, -1e8] })
  check('비상장: 손실이면 최저 한도(순자산 × 80%)가 걸린다', loss.finalPerShare === loss.minFloor && loss.minFloor > loss.weightedValue)
  const special = unlistedShareValuation({ ...base, corpType: '특수법인' })
  check('비상장: 특수법인은 순자산 100%', special.wNetAsset === 1 && special.weightedValue === special.perShareNetAsset)
  const heavy = unlistedShareValuation({ ...base, reBook: 1.5e9, reFair: 2e9, corpType: '부동산과다보유법인' })
  check('비상장: 부동산 비율 57% → 자동판정 부동산과다 · 가중 60:40', heavy.autoType === '부동산과다보유법인' && heavy.wNetAsset === 0.6, `${heavy.reRatio}`)
  // D-111: 크레탑 원문 → 주식가치 요약 줄 (저장소 없이도 원문 값으로 계산)
  const tr = (key: string, vals: number[]) => ({ key, trend: { series: vals.map((val, i) => ({ year: 2023 + i, val })), latest: { val: vals[vals.length - 1] } } })
  const cui = { companyInfo: { companyName: '시험회사' }, shares: 200000, trendRows: [tr('netIncome', [1.5, 1.8, 2.02]), tr('totalAssets', [120, 115, 110]), tr('totalLiabilities', [98, 101, 87.4])] }
  const svc = svCurrent(cui as never)
  check('크레탑 주식가치: 원문 값으로 1주당 10,100원', !!svc.r && Math.round(svc.r.finalPerShare) === 10100, String(svc.r?.finalPerShare))
  const lines = svSummaryLines(cui as never)
  check('크레탑 주식가치: 1장 요약 줄 = 1주당 · 기업가치 · 원문 값', lines.length === 3 && lines[1].includes('10,100원') && lines[1].includes('2,020,000,000원') && lines[2].includes('크레탑 원문 값'), lines.join(' / '))
  check('크레탑 주식가치: 발행주식수 없으면 요약 줄 없음', svSummaryLines({ ...cui, shares: null } as never).length === 0)
  check('크레탑 주식가치: 개인사업자는 요약 줄 없음', svSummaryLines({ ...cui, bizForm: { isPersonal: true } } as never).length === 0)
  // D-136: 고친 칸만 저장 · 원문 칸(자산 · 부채 · 순이익)은 같은 결산연도 보고서에서 고친 것만 — 새 보고서는 자기 숫자
  {
    const mem: Record<string, string> = {}
    const g = globalThis as unknown as { localStorage?: unknown }
    const hadLs = g.localStorage !== undefined
    if (!hadLs) g.localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v }, removeItem: (k: string) => { delete mem[k] } }
    const trY = (key: string, y0: number, vals: Array<number | null>) => ({ key, trend: { series: vals.map((val, i) => ({ year: y0 + i, val })), latest: { val: vals[vals.length - 1] } } })
    const co = { companyName: '주식가치시험', businessNo: '111-11-11111' }
    const u24 = { companyInfo: co, shares: 200000, financialYears: [2022, 2023, 2024], trendRows: [trY('netIncome', 2022, [1.5, 1.8, 2.02]), trY('totalAssets', 2022, [120, 115, 110]), trY('totalLiabilities', 2022, [98, 101, 87.4])] } as never
    const u25 = { companyInfo: co, shares: 200000, financialYears: [2023, 2024, 2025], trendRows: [trY('netIncome', 2023, [1.8, 2.02, 3]), trY('totalAssets', 2023, [115, 110, 130]), trY('totalLiabilities', 2023, [101, 87.4, 90])] } as never
    const d24 = svDefaults(u24)
    svSave(u24, { cond: { ...d24, rate: '8' } })
    const saved = svLoad(u24)
    check('주식가치 저장: 고친 칸(이자율)만 · 결산연도와 함께', JSON.stringify(saved.cond) === JSON.stringify({ rate: '8' }) && saved.basis === '2024' && saved.v === 2, JSON.stringify(saved))
    const c24 = svCurrent(u24)
    check('주식가치 저장: 한 칸 고쳐도 자산 · 순이익은 원문 값 그대로', c24.cond.rate === '8' && c24.cond.asset === d24.asset && c24.cond.inc2 === d24.inc2 && c24.edited)
    svSave(u24, { cond: { ...d24, rate: '8', asset: '12,000,000,000' } })
    check('주식가치 저장: 같은 보고서에서 고친 자산은 다시 열어도 그대로', svCurrent(u24).cond.asset === '12,000,000,000')
    const c25 = svCurrent(u25)
    const d25 = svDefaults(u25)
    check('주식가치 저장: 새 보고서(2025)는 자기 자산 · 순이익(2024 에서 고친 자산을 쓰지 않음) · 이자율은 그대로', c25.cond.asset === d25.asset && c25.cond.asset !== '12,000,000,000' && c25.cond.inc2 === d25.inc2 && d25.inc2 === '300,000,000' && c25.cond.rate === '8', JSON.stringify(c25.cond))
    const legacy = svMerge(u25, { at: 'x', cond: { ...d24, rate: '9', asset: '99' } }, d25)
    check('주식가치 저장: 예전 모양(전체 조건 저장)은 원문 칸을 버리고 이자율만 살린다', legacy.cond.asset === d25.asset && legacy.cond.inc0 === d25.inc0 && legacy.cond.rate === '9')
    const holed = { companyInfo: { companyName: '빈칸' }, shares: 200000, financialYears: [2022, 2023, 2024], trendRows: [trY('netIncome', 2022, [1.5, 1.8, null]), trY('totalAssets', 2022, [120, 115, 110]), trY('totalLiabilities', 2022, [98, 101, 87.4])] } as never
    const slots = netIncomeSlots(holed)
    check('주식가치: 결산연도 순이익이 빈칸이면 그 자리는 비운다(2023 값이 결산연도 자리에 앉지 않음)', slots.map((x) => x.year).join() === '2022,2023,2024' && slots[2].val === null && svDefaults(holed).inc2 === '' && svDefaults(holed).inc1 === '180,000,000')
    check('주식가치: 결산연도 순이익이 없으면 계산하지 않는다', svCurrent(holed).r === null)
    const bsUi = (unit: string, land: Array<number | null>) => ({ detailStatements: { balanceSheet: { unit, items: [{ rawLabel: '토지', numberCandidates: land }] } } }) as never
    check('주식가치: 재무상태표 단위(백만원)를 쓴다 · 최신 칸이 비면 예전 값으로 채우지 않는다', bsWon(bsUi('백만원', [100, 100, 120]), ['토지']) === 1.2e8 && bsWon(bsUi('천원', [100, 100, 120]), ['토지']) === 120000 && bsWon(bsUi('백만원', [100, 100, null]), ['토지']) === null)
    if (!hadLs) delete g.localStorage
  }
  // 예전 크레탑 간이식((손익×3 + 자산×2) ÷ 5, 최저 한도 없음)과 달라지는 경우 — 손실 법인
  const oldSimple = (loss.perShareIncomeValue * 3 + loss.perShareNetAsset * 2) / 5
  check('비상장: 손실 법인은 예전 간이식보다 높게(최저 한도) 나온다', loss.finalPerShare > oldSimple)
}

// D-110: 휴대폰 머리줄 위 작은 묶음 이름
check('묶음 표시: 영업자 정산 → 영업', screenGroupForPath('/ops/agents')?.title === '영업')
check('묶음 표시: 세금 계산기 → 절세·재무 (D-127 분야 이름)', screenGroupForPath('/tools/tax')?.title === '절세·재무')
check('묶음 표시: 모듈 안쪽 화면도 → 기업성장', screenGroupForPath('/tools/employment/roster')?.title === '기업성장')
check('묶음 표시: 상담신청 · 고객 관리 → 고객', screenGroupForPath('/ops/inbox')?.title === '고객' && screenGroupForPath('/ops/clients/abc')?.title === '고객')
check('묶음 표시: 일정 → 오늘', screenGroupForPath('/ops/calendar')?.title === '오늘')
check('묶음 표시: 오늘 화면은 오늘 › 오늘 이 되므로 없음', screenGroupForPath('/') === null)
check('묶음 표시: 메뉴에 없는 주소는 없음', screenGroupForPath('/zzz-none') === null)

/* ------------------------------------------------------------------ */
/* 영업자 정산 — 누구한테 지금 얼마 (D-78)                               */
/* ------------------------------------------------------------------ */
{
  const fee = (id: string, agentFee: number | null, agentName: string, receivedAt: string | null, agentPaidAt: string | null, label = '성공보수') => ({
    id, label, amount: 1_000_000, agentFee, agentName, receivedAt, agentPaidAt,
  })
  const rows = agentLedger([
    { id: 'a', companyName: '가나', archivedAt: null, fees: [fee('f1', 300_000, '김영업', '2026-09-01', null), fee('f2', 100_000, '김영업', null, null)] },
    { id: 'b', companyName: '다라', archivedAt: null, fees: [fee('f3', 500_000, ' 김영업 ', '2026-08-01', '2026-08-05'), fee('f4', 200_000, '', '2026-09-02', null)] },
    { id: 'c', companyName: '보관', archivedAt: '2026-01-01T00:00:00.000Z', fees: [fee('f5', 900_000, '김영업', null, null)] },
    { id: 'd', companyName: '수수료 없음', archivedAt: null, fees: [fee('f6', null, '박영업', '2026-09-01', null)] },
  ])
  const kim = rows.find((r) => r.name === '김영업')
  check('정산: 같은 이름은 공백을 무시하고 합친다', kim?.total === 900_000, JSON.stringify(kim))
  check('정산: 지금 줄 돈 = 고객 입금됨 · 미지급', kim?.payable === 300_000)
  check('정산: 고객 입금 전은 줄 돈이 아니다', kim?.waiting === 100_000)
  check('정산: 준 돈', kim?.paid === 500_000)
  check('정산: 보관한 업체의 고객 입금 전 몫은 넣지 않는다', !kim?.items.some((i) => i.clientId === 'c'))
  check('정산: 수수료 없는 항목은 넣지 않는다', !rows.some((r) => r.name === '박영업'))
  check('정산: 이름 없는 수수료는 "이름 없음"', rows.find((r) => r.name === '이름 없음')?.payable === 200_000)
  check('정산: 줄 돈 많은 사람이 위', rows[0]?.name === '김영업')
  check('정산: 항목은 줄 돈 → 입금 전 → 준 돈 순', kim?.items.map((i) => i.feeId).join() === 'f1,f2,f3', kim?.items.map((i) => i.feeId).join())
  const t = agentLedgerTotals(rows)
  check('정산 합계: 줄 돈 · 입금 전 · 준 돈 · 전체', t.payable === 500_000 && t.waiting === 100_000 && t.paid === 500_000 && t.total === 1_100_000 && t.agents === 2, JSON.stringify(t))
  check('정산: 비어 있으면 0', agentLedgerTotals(agentLedger([])).agents === 0)
  // 정규화 — 옛 기록에 지급일 칸이 없어도 null
  const old = normalizeClientOps({ id: 'o', companyName: '옛', fees: [{ id: 'x', kind: 'deposit', label: '계약금', amount: 1, dueDate: '', receivedAt: null }] as never })
  check('정산: 옛 기록의 지급일은 null', old.fees[0]?.agentPaidAt === null)
  const paid = withFee(old, 'x', { agentPaidAt: '2026-09-10' })
  check('정산: 지급일을 적으면 남는다', paid.fees[0]?.agentPaidAt === '2026-09-10')
}

/* ------------------------------------------------------------------ */
/* 고객 목록 보기 (D-79)                                                 */
/* ------------------------------------------------------------------ */
{
  const T = '2026-09-14'
  const base = (id: string, extra: Record<string, unknown>) => normalizeClientOps({ id, companyName: id, ...extra } as never)
  const cash = base('현금', { status: 'active', contract: { signedAt: '2026-01-01', kind: 'cash', cashAmount: 1, policies: [], note: '' } })
  const ins = base('보험', { status: 'active', contract: { signedAt: '2026-01-01', kind: 'insurance', cashAmount: null, policies: [], note: '' } })
  const mixed = base('혼합', { status: 'active', contract: { signedAt: '2026-01-01', kind: 'mixed', cashAmount: 1, policies: [], note: '' } })
  const lead = base('계약전', { status: 'waiting' })
  const closed = base('종료', { status: 'completed' })
  let unpaid = base('미수', { status: 'active' })
  unpaid = withNewFee(unpaid, { kind: 'success', amount: 2_000_000, agentFee: 500_000, dueDate: '2026-09-01' })
  let paidAll = base('완납', { status: 'active' })
  paidAll = withNewFee(paidAll, { kind: 'deposit', amount: 1_000_000, receivedAt: '2026-09-01' })
  const all = [cash, ins, mixed, lead, closed, unpaid, paidAll]
  const names = (k: Parameters<typeof filterClients>[1]) => filterClients(all, k, T).map((r) => r.companyName).join()
  check('보기: 전체는 그대로', filterClients(all, 'all', T).length === 7)
  check('보기: 현금 계약', names('cash') === '현금')
  check('보기: 보험 계약', names('insurance') === '보험')
  check('보기: 현금 + 보험', names('mixed') === '혼합')
  check('보기: 계약 전 — 계약 단계 기준, 종료는 빠진다', names('unsigned') === '계약전', names('unsigned'))
  check('보기: 못 받은 돈 있음 — 내 몫 기준', names('unpaid') === '미수')
  check('보기: 연체 있음 — 예정일 지난 미수금', names('overdue') === '미수')
  check('보기: 완납은 못 받은 돈에 안 나온다', !matchesClientFilter(paidAll, 'unpaid', T))
  check('보기: 키 검사', isClientFilterKey('overdue') && !isClientFilterKey('x') && CLIENT_FILTER_ORDER[0] === 'all')
  // D-125: 다음 약속 지남 — 오늘보다 앞 날짜만(오늘 · 빈 날짜는 아님)
  check('보기: 고객 회신 대기 — waiting_client 업무가 있는 업체만', matchesClientFilter({ ...cash, services: { ...cash.services, ax: { ...cash.services.ax, status: 'waiting_client' } } }, 'waiting', T) && !matchesClientFilter(cash, 'waiting', T))
  // D-527 서류 덜 받음(요청함) — 끝내지 않은 요청에 아직 안 온 줄이 있을 때만
  {
    const req = { id: 'q1', sentAt: '2026-09-10', sentAtIso: '2026-09-10T01:00:00Z', title: '서류 요청', items: [{ label: '납세증명서', where: '홈택스' }] }
    const asked = { ...cash, docRequests: [req] } as typeof cash
    const gotAll = { ...cash, docRequests: [{ ...req, items: [{ label: '납세증명서', where: '홈택스', doneAt: '2026-09-12' }] }] } as typeof cash
    const closedReq = { ...cash, docRequests: [{ ...req, closedAt: '2026-09-12' }] } as typeof cash
    check('보기(D-527): 서류 덜 받음 — 요청 중 · 다 받음/끝낸 요청 · 요청 없음은 아님', matchesClientFilter(asked, 'docs', T) && !matchesClientFilter(gotAll, 'docs', T) && !matchesClientFilter(closedReq, 'docs', T) && !matchesClientFilter(cash, 'docs', T) && CLIENT_FILTER_ORDER[3] === 'docs')
  }
  check('보기: 다음 약속 지남', matchesClientFilter({ ...lead, nextActionDueDate: '2026-09-13' }, 'late', T) && !matchesClientFilter({ ...lead, nextActionDueDate: T }, 'late', T) && !matchesClientFilter({ ...lead, nextActionDueDate: '' }, 'late', T) && CLIENT_FILTER_ORDER[1] === 'late')
}

/* ------------------------------------------------------------------ */
/* 고객 목록 정렬                                                        */
/* ------------------------------------------------------------------ */
{
  const T = '2026-09-14'
  const mk = (id: string, name: string, est: string, signed: string) =>
    normalizeClientOps({ id, companyName: name, establishedAt: est, contract: { signedAt: signed, kind: 'cash', cashAmount: null, policies: [], note: '' } as never })
  const list = [
    mk('a', '하늘기업', '2019-01-01', '2026-01-10'),
    mk('b', '가나테크', '2002-02-16', '2024-07-10'),
    mk('c', '나라산업', '', ''),
  ]

  check('정렬: 여섯 가지 — 기본(맨 앞)은 요즘 챙기는 순(D-159) · 다음 추천 많은 순(D-190)', CLIENT_SORT_ORDER.length === 6 && CLIENT_SORT_ORDER[0] === 'active' && CLIENT_SORT_ORDER[1] === 'reco')
  check('정렬: 모르는 값은 거른다', isClientSortKey('name') && !isClientSortKey('아무거나'))
  check('정렬: 원본을 건드리지 않는다', sortClients(list, 'name', T) !== list && list[0]?.id === 'a')

  const byName = sortClients(list, 'name', T).map((r) => r.companyName)
  check('정렬: 가나다순', JSON.stringify(byName) === JSON.stringify(['가나테크', '나라산업', '하늘기업']), JSON.stringify(byName))

  const byYears = sortClients(list, 'years', T).map((r) => r.id)
  check('정렬: 업력순 — 오래된 회사가 위로', byYears[0] === 'b' && byYears[1] === 'a', JSON.stringify(byYears))
  check('정렬: 업력을 모르는 업체는 맨 뒤', byYears[2] === 'c')

  const byContract = sortClients(list, 'contract', T).map((r) => r.id)
  check('정렬: 계약 오래된 순', byContract[0] === 'b' && byContract[1] === 'a', JSON.stringify(byContract))
  check('정렬: 계약일이 없으면 맨 뒤', byContract[2] === 'c')
  check('정렬: 급한 순도 모두 돌려준다', sortClients(list, 'urgency', T).length === 3)

  // D-159: 요즘 챙기는 순 — 최근에 한 일 · 다가오는 일정 · 지난 마감이 많은 곳이 위로
  const act = (at: string) => ({ id: `x${at}`, at: `${at}T09:00:00.000Z`, kind: 'note', text: '통화' }) as never
  const busy = { ...list[2], activity: [act('2026-09-13'), act('2026-09-12'), act('2026-09-01')] }
  const soon = { ...list[1], nextAction: '2차 미팅', nextActionDueDate: '2026-09-18' }
  const late = { ...list[0], nextAction: '서류 받기', nextActionDueDate: '2026-09-10' }
  check('요즘 순: 이번 주 두 번(2+2) + 지난달 한 번(1) = 5', activityScore(busy, T).score === 5, JSON.stringify(activityScore(busy, T)))
  check('요즘 순: 14일 안 약속 2점 · 지난 약속 3점', activityScore(soon, T).score === 2 && activityScore(late, T).score === 3)
  check('요즘 순: 한 달 묵은 마감은 1점(급한 순이 따로 보여 줌)', activityScore({ ...late, nextActionDueDate: '2026-08-10' }, T).score === 1)
  check('요즘 순: 앞날 기록은 세지 않음 · 마지막 날로도 안 씀', activityScore({ ...list[0], activity: [act('2099-01-01')] }, T).score === 0 && activityScore({ ...list[0], activity: [act('2099-01-01')] }, T).last !== '2099-01-01')
  check('요즘 순: 보관한 업체는 맨 뒤(-1)', activityScore({ ...busy, archivedAt: '2026-09-01T00:00:00Z' }, T).score === -1)
  const byActive = sortClients([soon, late, busy], 'active', T).map((r) => r.id)
  check('요즘 순: 많이 챙긴 곳 → 지난 마감 → 다가오는 약속', byActive.join() === 'c,a,b', byActive.join())
  const quiet = sortClients([list[1], list[0]], 'active', T).map((r) => r.id)
  check('요즘 순: 점수가 같으면 가나다', quiet.join() === 'b,a', quiet.join())
}


/* ------------------------------------------------------------------ */
/* D-114 영업 통합 1단계 — 영업 칸 · 단계 · 계약 고객 수 · 옛 기록 옮기기     */
/* ------------------------------------------------------------------ */
{
  const at = '2026-09-26T01:00:00.000Z'
  const mk = (id: string, status: ClientOpsStatus, extra: Record<string, unknown> = {}) =>
    normalizeClientOps({ id, workspaceId: null, companyName: `업체${id}`, status, createdAt: at, updatedAt: at, ...extra })

  // 원본 15단계 → 8단계 (PIPE6 대응표)
  const legacyMap: [string, string][] = [
    ['lead', 'lead'], ['contacted', 'lead'], ['meeting_proposed', 'lead'],
    ['meeting1_scheduled', 'm1sched'], ['meeting1_done', 'm1done'], ['docs_requested', 'm1done'], ['docs_received', 'm1done'],
    ['proposal_sent', 'm2'], ['meeting2_scheduled', 'm2'], ['meeting2_done', 'm2'],
    ['closing_scheduled', 'closing'], ['decision_pending', 'closing'], ['contracted', 'contracted'], ['hold', 'hold'], ['lost', 'lost'],
  ]
  check('영업: 원본 15단계가 모두 8단계로 간다', legacyMap.every(([a, b]) => salesStageFrom(a) === b), JSON.stringify(legacyMap.map(([a]) => salesStageFrom(a))))
  check('영업: 새 단계 키는 그대로 · 모르는 값은 null', salesStageFrom('m2') === 'm2' && salesStageFrom('아무거나') === null && salesStageFrom(3) === null)
  check('영업: 8단계 · 흐름 6칸', SALES_STAGE_ORDER.length === 8 && SALES_FLOW_STAGES.length === 6 && !SALES_FLOW_STAGES.includes('hold'))

  // 정규화 — 없으면 null, 이상한 값은 걸러낸다
  check('영업: 영업 칸 없는 옛 업체는 null', mk('x', 'active').sales === null && normalizeSales(undefined) === null && normalizeSales({ stage: '??' }) === null)
  const ns = normalizeSales({ stage: 'docs_requested', source: ' 소개 ', interests: ['절세', '절세', '', 3], expectedFee: -5, history: [{ at, from: null, to: 'contacted' }, { bad: 1 }] })
  check('영업: 정규화 — 옛 단계 키 · 공백 · 중복 관심사 · 음수 수임료 · 깨진 이력',
    ns !== null && ns.stage === 'm1done' && ns.source === '소개' && JSON.stringify(ns.interests) === '["절세"]' && ns.expectedFee === null && ns.history.length === 1 && ns.history[0].to === 'lead',
    JSON.stringify(ns))
  const round = mk('r', 'waiting', { sales: { stage: 'm2', source: '전화', referrer: '', interests: [], concern: '', expectedFee: 3_000_000, history: [], movedAt: at } })
  check('영업: 고객 기록 정규화가 영업 칸을 지킨다(저장 → 다시 읽기)', round.sales?.stage === 'm2' && round.sales.expectedFee === 3_000_000 && normalizeClientOps(JSON.parse(JSON.stringify(round))).sales?.stage === 'm2')

  // 계약 고객 · 잠재고객
  const list = [mk('a', 'active'), mk('b', 'waiting'), mk('c', 'completed'), mk('d', 'paused'), { ...mk('e', 'active'), archivedAt: at }, { ...mk('f', 'waiting'), archivedAt: at }]
  check('영업: 계약 고객 = 보관 안 함 · 계약 전 아님 (a · c · d)', countContractClients(list) === 3 && isContractClient(list[0]) && !isContractClient(list[1]) && !isContractClient(list[4]))
  check('영업: 잠재고객 = 보관 안 함 · 계약 전 (b)', list.filter(isProspect).map((r) => r.id).join() === 'b')
  check('영업: 영업 칸 없는 업체의 칸 — 계약 전이면 잠재, 계약했으면 계약 완료', salesStageOf(list[1]) === 'lead' && salesStageOf(list[0]) === 'contracted' && salesStageOf(list[2]) === 'contracted')
  const groups = groupBySalesStage(list)
  check('영업: 보드 묶음 — 보관한 업체는 빠진다', groups.lead.map((r) => r.id).join() === 'b' && groups.contracted.length === 3 && SALES_STAGE_ORDER.every((s) => Array.isArray(groups[s])))
  const flow = salesInFlow([...list, round])
  check('영업: 진행 중 — 영업 칸 없는 계약 전 업체도 잠재로 센다(보드 · 오늘 · KPI 같은 기준)', flow.list.map((r) => r.id).sort().join() === 'b,r' && flow.fee === 3_000_000, flow.list.map((r) => r.id).join())

  // 단계 옮기기
  const p0 = withNewProspect(mk('p', 'waiting'), '홈페이지 상담신청', at)
  check('영업: 잠재고객 등록 — 잠재 고객 칸 · 유입 · 이력 1 · 활동 기록', p0.sales?.stage === 'lead' && p0.sales.source === '홈페이지 상담신청' && p0.sales.history.length === 1 && p0.activity[0]?.kind === 'sales' && p0.activity[0].text.includes('잠재고객 등록'))
  check('영업: 이미 영업 칸이 있으면 잠재고객 등록은 그대로', withNewProspect(p0, '전화') === p0)
  const at2 = '2026-09-27T02:00:00.000Z'
  const p1 = withSalesStage(p0, 'm1sched', at2)
  check('영업: 단계 옮김 — 이력 · movedAt · 활동 기록 문구', p1.sales?.stage === 'm1sched' && p1.sales.history.length === 2 && p1.sales.history[1].from === 'lead' && p1.sales.movedAt === at2 && p1.activity[0].text === '영업 단계 잠재 고객 → 1차 미팅 예정')
  check('영업: 같은 단계로는 아무것도 안 바뀐다', withSalesStage(p1, 'm1sched') === p1)
  check('영업: 중간 단계는 계약 단계를 건드리지 않는다', p1.status === 'waiting')
  const p2 = withSalesStage(p1, 'contracted', '2026-09-28T03:00:00.000Z')
  check('영업: 계약 완료 → 계약함(진행 중) · 계약일 비어 있으면 그날', p2.status === 'active' && p2.contract.signedAt === '2026-09-28' && isContractClient(p2))
  const signed = { ...p1, contract: { ...p1.contract, signedAt: '2026-09-01' } }
  check('영업: 계약일이 이미 있으면 그대로', withSalesStage(signed, 'contracted').contract.signedAt === '2026-09-01')
  const back = withSalesStage(p2, 'hold')
  check('영업: 계약 뒤 영업 단계를 되돌려도 계약은 취소하지 않는다', back.status === 'active' && back.sales?.stage === 'hold')
  const old = withSalesStage(mk('o', 'active'), 'hold', at2)
  check('영업: 영업 칸 없던 계약 고객 — 계약 완료 칸에서 출발', old.sales?.history[0].from === 'contracted' && old.activity[0].text === '영업 단계 계약 완료 → 보류·장기관리')
  check('영업: 머문 날 수', daysInStage(p1, new Date('2026-10-01T02:00:00.000Z')) === 4 && daysInStage(mk('z', 'active')) === null)

  // 영업 정보 고치기
  const i1 = withSalesInfo(p1, { referrer: '김소개', expectedFee: 5_000_000, interests: ['가업승계'] }, at2)
  check('영업: 정보 수정 — 바뀐 칸 이름만 활동 기록에', i1.sales?.referrer === '김소개' && i1.sales.expectedFee === 5_000_000 && i1.activity[0].text === '영업 정보 수정 — 소개자 · 관심사 · 예상 수임료')
  check('영업: 안 바뀌면 그대로', withSalesInfo(i1, { referrer: '김소개' }) === i1)

  // 영업 도구 모음 기록 옮기기
  const recs = [mk('k1', 'waiting'), mk('k2', 'active'), round, mk('k4', 'waiting')]
  const rows = [
    { clientId: 'k1', data: { stage: 'docs_received', dbSource: '소개', referrer: '박소개', interests: ['가지급금'], concern: '가지급금 1.5억', expectedFee: 600, memo: '메모' } },
    { clientId: 'k2', data: { stage: 'contracted', source: '전화', expectedFee: '1,200' } },
    { clientId: 'r', data: { stage: 'lead' } },
    { clientId: 'zz', data: { stage: 'lead' } },
  ]
  const moved = importLegacySalesAccounts(recs, rows, at)
  const k1 = moved.find((r) => r.id === 'k1')
  check('영업: 옮기기 — 영업 칸 없는 업체만 (k1 · k2), 이미 있는 r · 없는 업체 zz 는 건너뜀', moved.map((r) => r.id).join() === 'k1,k2', moved.map((r) => r.id).join())
  check('영업: 옮기기 — 단계 · 유입 · 소개자 · 관심사 · 고민 · 만원→원', k1?.sales?.stage === 'm1done' && k1.sales.source === '소개' && k1.sales.referrer === '박소개' && k1.sales.interests[0] === '가지급금' && k1.sales.concern === '가지급금 1.5억' && k1.sales.expectedFee === 6_000_000)
  check('영업: 옮기기 — 원래 기록 전체를 imported 에 · 활동 기록', k1?.sales?.imported?.memo === '메모' && k1.activity[0].text.includes('영업 도구 모음 기록 옮김'))
  check('영업: 옮기기 — 글자로 적힌 수임료 · source 도 읽는다', moved[1].sales?.expectedFee === 12_000_000 && moved[1].sales.source === '전화')
  check('영업: 옮기기 — 두 번 불러도 같은 결과(이미 옮긴 업체는 건너뜀)', importLegacySalesAccounts(recs.map((r) => moved.find((m) => m.id === r.id) ?? r), rows, at).length === 0)
  check('영업: 옮기기 — 계약 단계는 건드리지 않는다', k1?.status === 'waiting')

  // 메뉴 — 사이드바는 한 줄, 안에서 탭
  const salesItems = MODULES.filter((m) => m.group === 'sales' && m.enabled).map((m) => m.key)
  check('영업: 영업 묶음 = 영업 관리 · 영업자 정산 · 매출 · 비용 · 1차 미팅 체크리스트 자리(지원사업 알림은 기업성장, D-163)', salesItems.join() === 'sales,agents,money,marketing,first-meeting', salesItems.join())
  check('영업: 영업 관리가 탭 주소를 모두 맡는다', SALES_TAB_PATHS.every((p) => moduleForPath(p)?.key === 'sales') && SALES_TABS[0].to === '/sales/board')
  check('영업: 1차 미팅 체크리스트 자리는 따로 남는다', moduleForPath('/sales/first-meeting')?.key === 'first-meeting' && MODULES.find((m) => m.key === 'first-meeting')?.status === 'soon')
  check('영업: 머리줄 — 영업 › 영업 관리', screenGroupForPath('/sales/board')?.title === '영업')
}

/* ------------------------------------------------------------------ */
/* D-114 2단계 — 미팅 준비 (원본 영업 규칙 엔진 · 고객 기록 다리)            */
/* ------------------------------------------------------------------ */
{
  const at = '2026-09-26T01:00:00.000Z'
  // 원본과 같은가 — 문구가 원본 파일에 그대로 있다
  check('미팅: 전략 17 · 테마 8 · 고객 체크 17', STRATEGY_LIBRARY.length === 17 && Object.keys(MEETING_THEMES).length === 8 && CUST_FLAGS.length === 17)
  check('미팅: 전략 이름 · 맞는 고객 문구가 원본 그대로', STRATEGY_LIBRARY.every((st) => salesAppSource.includes(`name: "${st.name}"`) && salesAppSource.includes(st.pitch)))
  check('미팅: 테마 질문이 원본 그대로', Object.values(MEETING_THEMES).every((t) => t.m1q.every((q) => salesAppSource.includes(q))))

  // 원본 샘플 고객(대성정밀)로 점수 · 추천 · 대본
  const ds = { name: '대성정밀', industry: '제조업', revenue: 3500, empCount: 26, estYears: 18, ceoAge: 58, interests: ['가업승계', '미처분이익잉여금', '주식이동', '정관정비'], concern: '장남 승계', stage: 'meeting2_scheduled', source: '소개', nextDate: '2026-09-30' }
  const sc = scoreLead(ds)
  check('미팅: 원본 샘플 점수 20~88 사이 · 등급', sc >= 20 && sc <= 88 && scoreTier(sc).label.length > 0, String(sc))
  check('미팅: 점수 상한 88 · 하한 20', scoreLead({ ...ds, revenue: 99999, empCount: 999, interests: Object.keys({ 가업승계: 1, 미처분이익잉여금: 1, 가지급금: 1, 연구소: 1 }), stage: 'closing_scheduled' }) === 88 && scoreLead({}) >= 20)
  check('미팅: 등급 경계 85 · 70 · 55 · 40', scoreTier(85).key === 'high' && scoreTier(84).key === 'chase' && scoreTier(70).key === 'chase' && scoreTier(55).key === 'nurture' && scoreTier(40).key === 'long' && scoreTier(39).key === 'low')
  const top = recommendedStrategiesFor(ds)
  check('미팅: 전략 TOP3 — 승계 고객은 가업승계가 먼저', top.length === 3 && top[0].name.includes('가업승계'), top.map((t) => t.name).join())
  check('미팅: 관심사가 없어도 전략 3개', recommendedStrategiesFor({}).length === 3)
  const m1 = buildMeetingPlan(ds, 'm1')
  check('미팅: 1차 — 질문 12개 이하 · 오프닝에 회사 이름 · 자료', m1.questions.length > 0 && m1.questions.length <= 12 && m1.opening.includes('대성정밀') && m1.docs.length > 0)
  const m2 = buildMeetingPlan(ds, 'm2')
  check('미팅: 2차 — 이슈 3 · 거절 대응 · 수임료', m2.topIssues.length === 3 && m2.objections.length >= 3 && m2.fee.includes('만'))
  const m3 = buildMeetingPlan(ds, 'm3')
  check('미팅: 3차 — 제안 · 가격 · 보류 · 계약 카톡', [m3.proposal, m3.priceTalk, m3.holdTalk, m3.contractKakao].every((t) => t.length > 20))
  const lp = buildLeadPlan(ds)
  check('미팅: 첫 연락 — 전화 대본 · 거절 3 · 등급 키', lp.phone.includes('대성정밀') && lp.objections.length === 3 && lp.tier === scoreTier(lp.score).key)
  check('미팅: 후속 카톡은 테마별', followUpKakao(ds).includes('승계') && followUpKakao({ interests: ['연구소'] }).includes('연구개발'))
  const ta = analyzeTranscript('가지급금 정리는 관심 있는데 비용이 부담되고 세무사랑 상의해볼게요')
  check('미팅: 메모 나누기 — 주제 · 망설임 · 반응', ta.issues.includes('가지급금') && ta.hesitant.includes('비용/수임료 부담') && ta.hesitant.includes('가족/세무사 상의 필요') && ta.reaction === '신중·부담 반응 추정', JSON.stringify(ta.hesitant))

  // 고객 기록 → 엔진
  check('미팅: 업종 글 → 원본 업종', engineIndustry('금속 제조') === '제조업' && engineIndustry('소프트웨어 개발') === 'IT/소프트웨어' && engineIndustry('') === '' && engineIndustry('농업') === '농업')
  const rec = normalizeClientOps({ id: 'mt', workspaceId: null, companyName: '미팅테크', industry: '정밀기계 제조', employeeCount: '26명', establishedAt: '2008-03-02', status: 'waiting', nextActionDueDate: '2026-10-01', createdAt: at, updatedAt: at, sales: { stage: 'm1sched', source: '소개', referrer: '', interests: ['절세'], concern: '승계 고민', expectedFee: null, history: [], movedAt: at, ceoAge: 58, revenueM: 3500, flags: { gajigeup: true, childWorks: true }, memo: '메모' } })
  const it = toEngineItem(rec, new Date('2026-09-26T00:00:00Z'))
  check('미팅: 고객 기록 → 엔진 한 줄 (업종 · 직원 · 업력 · 나이 · 매출 · 단계 · 다음 날짜)', it.industry === '제조업' && it.empCount === 26 && it.estYears === 18 && it.ceoAge === 58 && it.revenue === 3500 && it.stage === 'meeting1_scheduled' && it.nextDate === '2026-10-01', JSON.stringify(it))
  {
    // D-238: 회사 사정(매출 · 대표 나이)을 안 적었으면 서류에서 읽은 사실로 — 적은 값이 있으면 그것이 먼저
    const bare = normalizeClientOps({ ...rec, sales: { ...rec.sales!, ceoAge: null, revenueM: null } })
    const withFacts = withFactValue(withFactValue(bare, 'revenue', '1230000000', { source: 'cretop', status: 'confirmed', now: at }), 'representativeBirth', '1970-12-01', { source: 'manual', status: 'confirmed', now: at })
    const fd = factSalesDefaults(withFacts, new Date('2026-10-18T00:00:00'))
    const fi = toEngineItem(withFacts, new Date('2026-10-18T00:00:00'))
    check('D-238 미팅: 비운 매출 · 대표 나이는 서류 사실로(12.3억 → 1230 · 1970-12-01 → 55세, 생일 전)', fd.revenueM === 1230 && fd.ceoAge === 55 && fi.revenue === 1230 && fi.ceoAge === 55, JSON.stringify({ fd, r: fi.revenue, a: fi.ceoAge }))
    check('D-238 미팅: 적은 값이 있으면 적은 값이 먼저', toEngineItem(withFactValue(rec, 'revenue', '1230000000', { source: 'cretop', status: 'confirmed', now: at }), new Date('2026-09-26T00:00:00Z')).revenue === 3500)
    check('D-238 미팅: 사실도 없으면 예전처럼 비움', toEngineItem(bare, new Date('2026-10-18T00:00:00')).revenue === undefined && toEngineItem(bare, new Date('2026-10-18T00:00:00')).ceoAge === undefined)
  }
  check('미팅: 체크 → 관심사 (가지급금 · 자녀 근무 → 가업승계 · 정관정비)', ['절세', '가지급금', '가업승계', '미처분이익잉여금', '정관정비'].every((x) => it.interests?.includes(x)), JSON.stringify(it.interests))
  check('미팅: 영업 칸 새 값이 저장 → 다시 읽기에서 살아남는다', normalizeClientOps(JSON.parse(JSON.stringify(rec))).sales?.flags?.gajigeup === true && rec.sales?.revenueM === 3500 && rec.sales.memo === '메모')
  check('미팅: 차수 — 단계별 기본값 · 기록 뒤 단계', roundForStage('lead') === 1 && roundForStage('m1done') === 2 && roundForStage('closing') === 3 && stageAfterMeeting(1) === 'm1done' && stageAfterMeeting(3) === 'closing')
  // D-218: 지금 기록할 차수 = 단계 + 이미 남긴 미팅 — 예전에는 2차를 기록해도(단계 '2차 미팅') 다음이 2차라 클로징을 기록할 수 없었다
  const lr = (stage: 'lead' | 'm1sched' | 'm1done' | 'm2' | 'closing' | 'contracted' | 'hold' | 'lost', rounds: (1 | 2 | 3)[]) =>
    liveRoundOf({ status: 'active', sales: { stage, source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: at, meetings: rounds.map((r, i) => ({ id: `m${i}`, at, round: r, text: '', reaction: '', issues: [], hesitant: [], nextDocs: [] })) } } as unknown as Parameters<typeof liveRoundOf>[0])
  check('D-218 미팅 차수: 2차를 기록해 단계가 2차 미팅이면 다음은 클로징(3) · 2차 기록 전이면 2', lr('m2', [1, 2]) === 3 && lr('m2', []) === 2, `${lr('m2', [1, 2])} ${lr('m2', [])}`)
  check('D-218 미팅 차수: 미팅 전에 보류한 잠재고객은 1차(예전 3차 클로징) · 1차 뒤 보류는 2차', lr('hold', []) === 1 && lr('hold', [1]) === 2 && lr('lost', [1, 2]) === 3 && roundForStage('hold') === 3)
  check('D-218 미팅 차수: 단계가 앞서면 단계대로', lr('m1done', []) === 2 && lr('closing', []) === 3 && lr('m1sched', []) === 1 && lr('contracted', []) === 3 && lr('m1sched', [1]) === 2)

  // 고객 정보 고치기 · 메모 채우기
  const p1 = withSalesProfile(rec, { ceoAge: 60, flags: { gajigeup: true, childWorks: true } }, at)
  check('미팅: 고객 정보 — 바뀐 것만 기록 (체크는 같아서 빠짐)', p1.sales?.ceoAge === 60 && p1.activity[0].text === '영업 고객 정보 수정 — 대표 나이')
  check('미팅: 고객 정보 — 안 바뀌면 그대로', withSalesProfile(rec, { ceoAge: 58, memo: '메모' }) === rec)
  const bare = normalizeClientOps({ id: 'b', workspaceId: null, companyName: '빈', status: 'waiting', createdAt: at, updatedAt: at, sales: { stage: 'lead', source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: at } })
  const fm = profileFromMemo(bare, '제조업 매출 35억 직원 26명 대표 58세 자녀 근무 가지급금')
  check('미팅: 메모로 빈 칸 채우기 — 나이 · 매출 · 체크', fm.patch.ceoAge === 58 && fm.patch.revenueM === 3500 && fm.patch.flags?.childWorks === true && fm.patch.flags?.gajigeup === true && fm.filled.length === 3, JSON.stringify(fm))
  check('미팅: 메모로 채우기 — 이미 적은 값은 덮지 않는다', profileFromMemo(rec, '대표 40세 매출 10억').filled.length === 0)

  // 미팅 기록
  const mn = withMeetingNote(rec, { round: 1, text: ' 가지급금 관심 있어요 ', analysis: ta, nextAction: '2차 미팅 준비', nextActionDueDate: '2026-09-30' }, at)
  check('미팅: 기록 — 미팅 목록 · 다음 할 일 · 활동 기록', mn.sales?.meetings?.[0].round === 1 && mn.sales.meetings[0].text === '가지급금 관심 있어요' && mn.nextAction === '2차 미팅 준비' && mn.nextActionDueDate === '2026-09-30' && mn.activity[0].text.startsWith('1차 미팅 기록 — 신중·부담 반응 추정'))
  check('미팅: 기록 — 다음 할 일을 비우면 그대로', withMeetingNote(rec, { round: 2, text: 'x', analysis: ta, nextAction: '' }).nextAction === rec.nextAction)
  check('미팅: 기록 — 단계는 따로 옮긴다(기록만으로는 안 바뀜)', mn.sales?.stage === 'm1sched')

  // 옮기기가 2단계 칸도 가져온다
  const mv = importLegacySalesAccounts([normalizeClientOps({ id: 'lg', workspaceId: null, companyName: '옛', status: 'waiting', createdAt: at, updatedAt: at })], [{ clientId: 'lg', data: { stage: 'lead', ceoAge: 61, revenue: '2000', flags: { hiring: true }, memo: '옛 메모' } }], at)
  check('미팅: 옛 기록 옮기기 — 나이 · 매출 · 체크 · 메모도', mv[0].sales?.ceoAge === 61 && mv[0].sales.revenueM === 2000 && mv[0].sales.flags?.hiring === true && mv[0].sales.memo === '옛 메모')

  check('미팅: 탭 — 영업 보드 · 미팅 준비, 1차 미팅 체크리스트 자리와 다른 주소', SALES_TABS.map((t) => t.to).slice(0, 2).join() === '/sales/board,/sales/meeting' && moduleForPath('/sales/meeting')?.key === 'sales' && moduleForPath('/sales/first-meeting')?.key === 'first-meeting')
}

/* ------------------------------------------------------------------ */
/* D-114 3단계 — 상품 · 제안 · 월납 · 계약 준비                           */
/* ------------------------------------------------------------------ */
{
  const at = '2026-09-26T01:00:00.000Z'
  check('제안: 상품 40 · 8분류 · 제안 상태 9 · 계약 체크 10 · 필수 서류 14', DEFAULT_PACKAGES.length === 40 && PKG_CATEGORIES.length === 8 && PROPOSAL_STATES.length === 9 && CONTRACT_CHECKLIST.length === 10 && REQUIRED_DOCS.length === 14)
  check('제안: 상품 이름 · 가격이 원본 그대로', DEFAULT_PACKAGES.every((p) => salesAppSource.includes(`["${p.name}", "${p.cat}", ${p.fee},`)), DEFAULT_PACKAGES.find((p) => !salesAppSource.includes(`["${p.name}", "${p.cat}", ${p.fee},`))?.name)
  check('제안: 가격 합계(원본 40종) 8,320만원', feeSum(DEFAULT_PACKAGES) === 8320)
  const ds = { name: '대성정밀', industry: '제조업', revenue: 3500, empCount: 26, estYears: 18, ceoAge: 58, interests: ['가업승계', '미처분이익잉여금'], stage: 'meeting2_scheduled', concern: '승계' }
  const mp = matchPackages(ds, DEFAULT_PACKAGES)
  check('제안: 추천 상품 3 — 승계 고객은 가업승계 사전점검 먼저', mp.length === 3 && mp[0].pkg.name === '가업승계 사전점검 패키지', mp.map((x) => x.pkg.name).join())
  check('D-1010 상품 추천 — 상품이 없는 주제는 건너뛰고 그다음 근거 있는 주제로(상품표 앞줄로 채우지 않는다)', mp.every((x) => x.grounded) && mp.map((x) => x.pkg.name).join() === '가업승계 사전점검 패키지,주식가치평가 패키지,이익소각 구조 검토 패키지' && !mp.some((x) => /검토 검토|점검 검토/.test(x.reason)), mp.map((x) => `${x.pkg.name} · ${x.reason}`).join(' / '))
  const none = matchPackages({ name: '빈회사', interests: [] }, DEFAULT_PACKAGES)
  check('D-1010 근거가 하나도 없으면 셋 다 참고(grounded false) — 연구소가 없는 회사에 사후관리 0', none.length === 3 && none.every((x) => !x.grounded) && !none.some((x) => x.pkg.name === '연구소 사후관리 패키지'), none.map((x) => x.pkg.name).join())
  const lab = matchPackages({ name: '연구회사', interests: ['연구소'], hasLab: true }, DEFAULT_PACKAGES)
  check('D-1010 연구소가 있는 회사 — 설립 대신 사후관리', lab[0]?.pkg.name === '연구소 사후관리 패키지' && lab[0].grounded && !lab.some((x) => x.pkg.name === '기업부설연구소 설립 패키지'), lab.map((x) => x.pkg.name).join())
  const judgedItem = { name: '가온', interests: [], judged: [{ strat: 'employ', why: '말씀하신 청년 채용 계획', score: 25 }, { strat: '', pkg: '차등배당/배당정책 검토', why: '배당 쪽이 덜 나와요', score: 9 }, { strat: 'suspense', why: '가지급금 2억', score: 22 }] }
  const jm = matchPackages(judgedItem, DEFAULT_PACKAGES)
  check('D-1010 맞춤 추천의 판정 차례 · 까닭 그대로 · 전략에 없는 상품은 이름으로', jm.map((x) => x.pkg.strat || x.pkg.name).join() === 'employ,suspense,차등배당/배당정책 검토' && jm[0].reason === '맞춤 추천 — 말씀하신 청년 채용 계획' && jm.every((x) => x.grounded), jm.map((x) => `${x.pkg.name} · ${x.reason}`).join(' / '))
  check('D-1010 이미 계약한 상품은 추천에서 뺀다', !matchPackages(judgedItem, DEFAULT_PACKAGES, new Set([jm[0].pkg.name])).some((x) => x.pkg.name === jm[0].pkg.name))
  const vr = buildVisitReport({ ...judgedItem, gotDoc: (l: string) => /재무제표|사업자등록증/.test(l) }, 'internal', { consultant: '담당', org: '', title: '' })
  check('D-1010 방문 리포트 — 추천 = 맞춤 추천 · 받아 둔 서류는 요청 자료에서 뺀다(여러 해를 받는 서류는 남은 해만)', vr.includes('고용지원금') && vr.includes('말씀하신 청년 채용 계획') && !/☐ 사업자등록증/.test(vr) && /☐ 재무제표\(3개년 가운데 아직 안 주신 해\)/.test(vr) && !/최근 3개년/.test(vr) && /☐ 법인등기부등본/.test(vr), vr.slice(0, 900))
  check('D-1010 방문 리포트(대표님 공유용) — 우리 판정 까닭 글은 나가지 않는다', !buildVisitReport(judgedItem, 'client', { consultant: '담당', org: '', title: '' }).includes('맞춤 추천'))
  const pc = buildProposal(ds, mp.map((x) => x.pkg), 'client')
  const pi = buildProposal(ds, mp.map((x) => x.pkg), 'internal')
  check('제안: 공유용 제안서 — 회사 · 상품 · 요청자료, 내부 영업 포인트 없음', pc.includes('[대성정밀 법인컨설팅 제안 초안]') && pc.includes('가업승계 사전점검 패키지') && pc.includes('■ 요청자료') && !pc.includes('[내부]'))
  check('제안: 내부용 제안서 — 영업 · 클로징 포인트', pi.includes('[내부]'))
  const sd = buildScopeDoc(ds, mp[0].pkg)
  check('제안: 업무범위서 — 범위 · 별도 협의 · 기간', sd.includes('[업무 범위]') && sd.includes('[별도 협의 범위]') && sd.includes('4~8주'))
  // 월납
  const sim = insuranceSim(300, 84, 100)
  check('월납: 300만 × 84개월 = 2억 5,200만', sim.total === 25200 && sim.base === 25200 && manToText(sim.total) === '2억 5,200만원')
  check('월납: 환급률 90% → 목적자금 90%', insuranceSim(100, 84, 90).base === 7560)
  check('월납: 순이익 3.1억 · 월 300만 = 초록(한도 930만)', affordability(300, 31000).level === 'green' && affordability(300, 31000).greenLimit === 930)
  check('월납: 순이익 1억 · 월 500만 = 노랑, 월 700만 = 빨강', affordability(500, 10000).level === 'yellow' && affordability(700, 10000).level === 'red')
  check('월납: 순이익 모르면 판정 안 함', affordability(300, null).level === 'none' && !affordability(300, null).hasBase)
  check('월납: 원본 색 값이 빠졌다', !('color' in affordability(300, 31000)))

  // 가격 고치기
  const first = DEFAULT_PACKAGES[0]
  check('상품표: 고친 가격만 덮는다', catalogWithPrices({ [first.id]: 999 })[0].fee === 999 && catalogWithPrices({})[0].fee === first.fee && catalogWithPrices(null)[1].fee === DEFAULT_PACKAGES[1].fee)
  check('상품표: 원본과 같은 값 · 이상한 값은 저장에서 빠진다', JSON.stringify(cleanPrices({ [first.id]: first.fee, [DEFAULT_PACKAGES[1].id]: 50, zz: 1, [DEFAULT_PACKAGES[2].id]: -1 })) === JSON.stringify({ [DEFAULT_PACKAGES[1].id]: 50 }))

  // 고객 기록 쪽
  const rec = normalizeClientOps({ id: 'pr', workspaceId: null, companyName: '제안상사', industry: '제조', status: 'waiting', createdAt: at, updatedAt: at, sales: { stage: 'closing', source: '소개', referrer: '', interests: ['가업승계'], concern: '', expectedFee: null, history: [], movedAt: at } })
  const pkgs = mp.map((x) => x.pkg)
  const p1 = withProposal(rec, { packages: pkgs.map((p) => p.name), feeManwon: feeSum(pkgs), status: '견적 전달', monthly: { premium: 300, months: 84, rate: 100, netIncome: 31000 } }, at)
  check('제안 저장: 상품 · 합계 · 상태 · 월납 · 예상 수임료(원) · 활동', p1.sales?.proposal?.packages.length === 3 && p1.sales.proposal.feeManwon === 1200 && p1.sales.proposal.status === '견적 전달' && p1.sales.proposal.monthly?.premium === 300 && p1.sales.expectedFee === 12_000_000 && p1.activity[0].text.startsWith('제안 저장 — 견적 전달 · 3개 · 1,200만원 · 월납 300만원'), JSON.stringify(p1.sales?.proposal))
  check('제안 저장: 같은 값이면 그대로', withProposal(p1, { packages: p1.sales!.proposal!.packages, feeManwon: 1200, status: '견적 전달', monthly: { premium: 300, months: 84, rate: 100, netIncome: 31000 } }, '2026-09-27T00:00:00.000Z') === p1)
  check('제안 저장: 저장 → 다시 읽기', normalizeClientOps(JSON.parse(JSON.stringify(p1))).sales?.proposal?.monthly?.netIncome === 31000)
  const pit = toProposalItem(p1)
  check('제안 문서 한 줄: 월납 값 · 순이익이 들어간다', pit.proposalMonthlyPremium === 300 && pit.proposalMonths === 84 && pit.netIncome === 31000 && pit.industry === '제조업')
  const c1 = withContractPrep(p1, '제안 범위 확인', true)
  check('계약 준비: 켜고 끄기 · 같은 값이면 그대로', c1.sales?.contractPrep?.includes('제안 범위 확인') === true && withContractPrep(c1, '제안 범위 확인', true) === c1 && withContractPrep(c1, '제안 범위 확인', false).sales?.contractPrep?.length === 0)
  const k1 = withContractFromProposal(c1, pkgs, '2026-09-28T03:00:00.000Z')
  check('계약 완료: 계약함 · 계약일 · 영업 단계 · 제안 상태', k1.status === 'active' && k1.contract.signedAt === '2026-09-28' && k1.sales?.stage === 'contracted' && k1.sales.proposal?.status === '계약 완료')
  check('계약 완료: 상품마다 수금 항목(계약금 · 상품표 가격 원)', k1.fees.length === rec.fees.length + 3 && k1.fees.some((f) => f.label === '가업승계 사전점검 패키지' && f.amount === 5_000_000 && f.kind === 'deposit'))
  check('계약 완료: 두 번 눌러도 수금 항목은 한 번', withContractFromProposal(k1, pkgs).fees.length === k1.fees.length)
  check('탭: 영업 보드 · 미팅 준비 · 상품·제안', SALES_TABS.map((t) => t.label).slice(0, 3).join() === '영업 보드,미팅 준비,상품·제안' && moduleForPath('/sales/proposal')?.key === 'sales')
}

/* ------------------------------------------------------------------ */
/* D-114 4단계 — 전략 라이브러리 · 영업 신호 · 성과 지표 영업 묶음            */
/* ------------------------------------------------------------------ */
{
  const now = new Date('2026-09-26T03:00:00.000Z')
  const today = '2026-09-26'
  const ago = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString()
  check('라이브러리: 크레탑 무기 34(5분류) · 절세 전략 25 · 제안 주제 7', CRETOP_WEAPONS.reduce((n, g) => n + g.items.length, 0) === 34 && CRETOP_WEAPONS.length === 5 && TAX_STRATEGIES.length === 25 && PROPOSAL_TOPICS.length === 7)
  check('라이브러리: 문구가 원본 그대로', CRETOP_WEAPONS.every((g) => g.items.every((w) => salesAppSource.includes(w.q))) && TAX_STRATEGIES.every((t) => salesAppSource.includes(`["${t.name}", "${t.cat}"`)))

  const mk = (id: string, extra: Record<string, unknown>) =>
    normalizeClientOps({ id, workspaceId: null, companyName: id, status: 'waiting', createdAt: ago(100), updatedAt: ago(100), ...extra })
  const sales = (stage: string, more: Record<string, unknown> = {}) => ({ stage, source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [{ at: ago(10), from: null, to: stage }], movedAt: ago(10), ...more })
  const overdue = mk('지난일', { nextActionDueDate: '2026-09-20', sales: sales('m1done') })
  const proposed = mk('제안후', { sales: sales('m2', { proposal: { packages: ['a'], feeManwon: 100, status: '제안 완료', at: '2026-09-10' } }), activity: [{ id: 'x', kind: 'sales', text: 't', serviceKey: null, at: ago(9) }] })
  const quoted = mk('견적후', { sales: sales('m2', { proposal: { packages: ['a'], feeManwon: 100, status: '견적 전달', at: '2026-09-10' } }), activity: [{ id: 'y', kind: 'sales', text: 't', serviceKey: null, at: ago(1) }] })
  const bigFee = mk('큰수임료', { sales: sales('lead', { expectedFee: 5_000_000 }), activity: [{ id: 'z', kind: 'sales', text: 't', serviceKey: null, at: ago(1) }], nextAction: '연락' })
  const won = mk('계약함', { status: 'active', nextActionDueDate: '2026-09-01', sales: sales('contracted') })
  const calm = mk('조용함', { sales: sales('lead'), nextAction: '연락', activity: [{ id: 'w', kind: 'sales', text: 't', serviceKey: null, at: ago(1) }] })
  const risks = salesRisks([overdue, proposed, quoted, bigFee, won, calm], today, now)
  const reasonOf = (id: string) => risks.find((r) => r.record.id === id)?.reason ?? ''
  check('신호: 다음 약속 지남 (6일)', reasonOf('지난일') === '다음 약속 6일 지남', reasonOf('지난일'))
  check('신호: 제안 완료 7일 후속 없음', reasonOf('제안후') === '제안 완료 후 7일 이상 후속 없음', reasonOf('제안후'))
  check('신호: 견적 전달 7일 변화 없음', reasonOf('견적후') === '견적 전달 후 7일 이상 변화 없음')
  check('신호: 예상 수임료 300만+ 인데 미팅 기록 없음', reasonOf('큰수임료') === '예상 수임료 높은데 미팅 기록 없음')
  check('신호: 계약 완료 · 이상 없는 곳은 안 뜬다', reasonOf('계약함') === '' && reasonOf('조용함') === '')
  check('신호: 마지막 활동 = 활동 · 미팅 · 단계 · 수정 중 가장 최근', lastSalesTouch(quoted) === ago(1) && lastSalesTouch(mk('빈', {})) === ago(100))

  const topicRd = PROPOSAL_TOPICS.find((t) => t.key === 'rd')!
  const rdHit = customersForTopic([mk('연구', { sales: sales('lead', { interests: ['연구소'] }) }), mk('제조사', { industry: '금속 제조', sales: sales('lead') }), mk('무관', { sales: sales('lead') }), { ...mk('보관', { sales: sales('lead', { interests: ['연구소'] }) }), archivedAt: ago(1) }], topicRd)
  check('주제별 고객: 관심사 · 업종 낱말로, 보관 · 이탈 빼고', rdHit.map((r) => r.id).join() === '연구,제조사', rdHit.map((r) => r.id).join())

  const vr = buildVisitReport({ name: '대성정밀', industry: '제조업', revenue: 3500, empCount: 26, estYears: 18, ceoAge: 58, interests: ['가업승계'], stage: 'meeting1_scheduled' }, 'client', { consultant: '김상호', title: '대표', org: '미래' })
  check('방문 리포트: 사전 점검 · TOP3 · 담당자 줄', vr.includes('[법인컨설팅 사전 점검 리포트]') && vr.includes('우선 검토 후보 TOP 3') && vr.includes('담당: 김상호 대표 · 미래'))
  // D-1009 고객에게 가는 글에 undefined · 빈 칸('-명 · -년 · 매출 0원') · 영업 단계가 나가지 않는다
  check('D-1009 방문 리포트 · 제안서: 안내 문구가 비어도 채워짐 · 모르는 칸은 빼고 · 영업 단계는 내부용에만', (() => {
    const prof = { consultant: '김상호', title: '대표', org: '미래' }
    const few = { name: '가온정밀', industry: '제조업', revenue: null, empCount: 12, estYears: null, interests: [], stage: 'new' } as never
    const docs = [buildVisitReport(few, 'client', prof), buildVisitReport({ name: '가온', stage: 'new', interests: [] } as never, 'client', prof), buildProposal(few, [], 'client', prof)] as string[]
    return docs.every((d) => !/undefined|null|NaN|-명|-년|0원/.test(d) && !/단계 /.test(d.split('\n').find((l) => l.startsWith('제조업')) ?? '')) && docs[0].includes('제조업 · 직원 12명') && docs[0].includes('※ 본 리포트는 상담 전 사전 점검용 자료') && buildVisitReport(few, 'internal', prof).includes('상담 단계')
  })())
  // D-577 구독 고객이 회사 이름을 아직 안 적었으면 '담당' 줄에 소속을 붙이지 않는다(대표 회사 이름 · 끝에 남는 ' · ' 0)
  const vrNoOrg = buildVisitReport({ name: '대성정밀', industry: '제조업', revenue: 3500, empCount: 26, estYears: 18, ceoAge: 58, interests: ['가업승계'], stage: 'meeting1_scheduled' }, 'client', { consultant: '박고객', title: '', org: '' })
  const staffLines = vrNoOrg.split('\n').filter((l) => l.startsWith('담당:'))
  check('D-577 방문 리포트: 소속이 비면 "담당: 박고객" 만(끝에 · 없음 · 대표 회사 이름 0)', staffLines.length >= 1 && staffLines.every((l) => l.trim() === '담당: 박고객') && !/미래에이아이랩|미래경영지원센터/.test(vrNoOrg), staffLines.join(' | '))

  // 성과 지표 — 영업 묶음
  const k1 = mk('k1', { sales: { ...sales('contracted'), history: [{ at: ago(30), from: null, to: 'lead' }, { at: ago(10), from: 'lead', to: 'contracted' }] } })
  const k2 = mk('k2', { sales: { ...sales('lost'), history: [{ at: ago(30), from: null, to: 'lead' }, { at: ago(5), from: 'lead', to: 'lost' }] } })
  const k3 = mk('k3', { sales: sales('m2', { expectedFee: 2_000_000, history: [{ at: ago(3), from: null, to: 'lead' }] }) })
  const kp = buildKpis({ records: [k1, k2, k3], journal: [], events: [], today })
  const kv = (key: string) => kp.find((m) => m.key === key)
  check('성과 지표: 영업 묶음 — 진행 중 1곳 · 예상 수임료', kv('sales_pipeline')?.value?.startsWith('1곳') === true && kv('sales_pipeline')?.group === 'sales', kv('sales_pipeline')?.value ?? '')
  check('성과 지표: 전환 50% (1/2, 진행 중은 빼고)', kv('sales_win_rate')?.value === '50% (1/2)' && kv('sales_win_rate')?.status === 'baseline_forming', kv('sales_win_rate')?.value ?? '')
  check('성과 지표: 계약까지 20일', kv('sales_days_to_win')?.value === '20일')
  check('성과 지표: 묶음 순서 — 매출 다음 영업', kpisByGroup(kp).map((g) => g.group).join() === 'cost,revenue,sales,scale,adoption')
  check('탭: 영업 보드 · 미팅 준비 · 상품·제안 · 전략', SALES_TABS.map((t) => t.label).join() === '영업 보드,미팅 준비,상품·제안,전략' && moduleForPath('/sales/strategy')?.key === 'sales')
}

/* ------------------------------------------------------------------ */
/* D-119 영업 흐름 한몸 — 크레탑 → 잠재고객 · 미팅 준비 · 영업 흐름 · 작업실 도구 */
/* ------------------------------------------------------------------ */
{
  const at = '2026-09-26T09:00:00.000Z'
  const today = '2026-09-26'
  // 크레탑 규칙 계산을 화면 밖에서 — 원본 buildResult 와 같은 칸
  // 크레탑 규칙의 대표 나이 = 올해 - 태어난 해(1962년생 · 2026년에 64) — 해가 바뀌어도 같은 규칙을 재게 올해에서 센다
  const CEO_AGE = 64 + (new Date().getFullYear() - 2026)
  const ui = analyzeCretopText(cretopCompanyText, null)
  const co = ui.companyInfo ?? {}
  check('크레탑(화면 밖): 회사 · 사업자번호 · 대표 · 대표 나이', co.companyName === '한빛정밀(주)' && co.businessNo === '214-87-35291' && (co as Record<string, unknown>).ceoName === '김한빛' && ui.ceoAge === CEO_AGE, JSON.stringify(co).slice(0, 200))
  check('크레탑(화면 밖): 주식가치 · 개인사업자 판별 칸도 만든다', 'bizForm' in ui && 'shares' in ui && 'stakeholders' in ui)

  const d = digestCretop(ui)
  check('다리: 회사 정보 — 설립일 YYYY-MM-DD · 직원 23 · 업종', d.company.established === '2008-04-15' && d.company.employees === 23 && d.company.industry.includes('제조업'))
  check('다리: 매출 67억 → 6704 백만원 · 대표 64세', d.revenueM === 6704 && d.ceoAge === CEO_AGE, `${d.revenueM}`)
  check('다리: 관심사 — 크레탑 추천(검토 권장 이상)에서 · 최대 5', d.interests.length > 0 && d.interests.length <= 5 && d.interests.includes('정책자금') && d.interests.includes('가업승계'), d.interests.join())
  check('다리: 체크 — 가지급금 · 대출', d.flags.gajigeup === true && d.flags.hasLoan === true, JSON.stringify(d.flags))
  check('다리: 고민 한 줄은 진단 요약의 가장 급한 줄', d.concern.includes('현금성 자산'), d.concern)
  check('다리: 순위 26개 · 등급 문턱 80/60/40', d.refs.length === 26 && cretopTier(80) === 'top' && cretopTier(60) === 'rec' && cretopTier(40) === 'cond' && cretopTier(39) === 'low')
  check('다리: PDF 이름 띄어쓰기 정리', tidyCompanyName('테스트산업 ( 주 )') === '테스트산업(주)' && tidyCompanyName('( 주 ) 한빛') === '(주)한빛' && tidyCompanyName('한빛정밀(주)') === '한빛정밀(주)')
  check('다리: 설립일 모양 맞추기', normalizeEstablished('2008.4.5') === '2008-04-05' && normalizeEstablished('2008년 04월 15일') === '2008-04-15' && normalizeEstablished('모름') === '')
  // D-136: 연도(연 · 월)만 있으면 날짜를 지어내지 않는다(예전 2011-01-01) · 없는 날짜도 비운다
  check('다리: 설립일 — 연도만 · 연월만 · 없는 날짜는 빈 글자', normalizeEstablished('2011년') === '' && normalizeEstablished('2011') === '' && normalizeEstablished('2008년 4월') === '' && normalizeEstablished('2008-13-01') === '')
  check('다리: 질문 흐름 차수 — A·B·C 1차 · D 2차 · E 3차', FLOW_ROUND.A === 1 && FLOW_ROUND.C === 1 && FLOW_ROUND.D === 2 && FLOW_ROUND.E === 3)

  // 같은 업체 찾기
  const mkc = (id: string, extra: Record<string, unknown> = {}) => normalizeClientOps({ id, workspaceId: null, companyName: id, status: 'waiting', createdAt: at, updatedAt: at, ...extra })
  const other = mkc('다른회사')
  const byBiz = mkc('한빛', { businessNumber: '2148735291' })
  const byName = mkc('한빛정밀 주식회사')
  check('같은 업체: 사업자번호(숫자만) 먼저', findClientForCretop([other, byBiz, byName], d.company)?.id === '한빛')
  check('같은 업체: 이름 — (주) · 주식회사 · 띄어쓰기 무시', findClientForCretop([other, byName], d.company)?.id === '한빛정밀 주식회사' && companyKey('㈜ 한빛 정밀') === '한빛정밀')
  check('같은 업체: 없으면 null', findClientForCretop([other], d.company) === null)
  // D-136: 번호가 같은 업체는 목록 순서와 상관없이 이름보다 먼저 · 이름이 같아도 번호가 다르면 다른 회사
  check('같은 업체: 번호 일치가 목록 뒤에 있어도 이름 일치보다 먼저', findClientForCretop([byName, other, byBiz], d.company)?.id === '한빛')
  const archivedBiz = mkc('보관된한빛', { businessNumber: '214-87-35291', archivedAt: at })
  check('같은 업체: 보관된 번호 일치 > 살아 있는 이름 일치', findClientForCretop([byName, archivedBiz], d.company)?.id === '보관된한빛')
  const sameNameOtherBiz = mkc('한빛정밀(주)', { businessNumber: '999-99-99999' })
  check('같은 업체: 이름이 같아도 사업자번호가 다르면 붙이지 않는다(null)', findClientForCretop([sameNameOtherBiz], d.company) === null)
  check('같은 업체: 번호 다른 같은 이름은 건너뛰고 번호 없는 같은 이름에', findClientForCretop([sameNameOtherBiz, byName], d.company)?.id === '한빛정밀 주식회사')
  check('같은 업체: 보고서에 번호가 없으면 이름으로', findClientForCretop([sameNameOtherBiz], { name: '한빛정밀(주)', bizNo: '' })?.id === '한빛정밀(주)')
  // D-136: 확인 필요 금액(최신 연도 빈칸 · 단위 모름 …)은 영업 칸(매출) · 체크로 넘기지 않는다
  const holed = analyzeCretopText(cretopCompanyText.replace('매출액 6472 6775 6704', '매출액 6472 6775 -').replace('매출액 6,472,000 6,775,000 6,703,634', '매출액 6,472,000 6,775,000 -'), null)
  const hd = digestCretop(holed)
  check('다리: 최신 연도 매출이 빈칸이면 매출을 넣지 않는다(2023 값을 최신으로 쓰지 않음)', hd.revenueM === null && (holed.corePreview as Record<string, { needsCheck?: boolean }>).revenue.needsCheck === true, `${hd.revenueM}`)
  const holedRec = applyCretopToClient(mkc('빈칸회사'), hd, { at }).record
  check('채우기: 확인 필요 매출은 영업 칸에 없다', holedRec.sales?.revenueM === undefined)

  // 고객 기록에 채우기 — 빈 칸만
  const fresh = mkc('한빛정밀(주)', { representativeName: '직접적은대표' })
  const { record: filled, filled: labels } = applyCretopToClient(fresh, d, { at, source: '소개' })
  check('채우기: 빈 칸만 — 사람이 적은 대표는 그대로', filled.representativeName === '직접적은대표' && filled.businessNumber === '214-87-35291' && filled.employeeCount === '23명' && filled.establishedAt === '2008-04-15' && !labels.includes('대표자'), labels.join())
  check('채우기: 영업 칸 — 잠재 고객 · 유입 경로 · 관심사 · 대표 나이 · 매출', filled.sales?.stage === 'lead' && filled.sales.source === '소개' && filled.sales.interests.includes('정책자금') && filled.sales.ceoAge === CEO_AGE && filled.sales.revenueM === 6704)
  check('채우기: 활동 기록 두 줄(등록 · 채움)', filled.activity.length === 2 && filled.activity.some((a) => a.text.startsWith('잠재고객 등록 · 크레탑')) && filled.activity.some((a) => a.text.startsWith('크레탑으로 기본 정보 채움')))
  const withOwn = mkc('기존', { sales: { stage: 'm1done', source: '전화', referrer: '', interests: ['절세'], concern: '내 고민', expectedFee: null, history: [], movedAt: at, ceoAge: 50 } })
  const again = applyCretopToClient(withOwn, d, { at }).record
  check('채우기: 이미 있는 영업 칸 — 단계 · 고민 · 대표 나이는 그대로, 관심사는 합친다', again.sales?.stage === 'm1done' && again.sales.concern === '내 고민' && again.sales.ceoAge === 50 && again.sales.interests[0] === '절세' && again.sales.interests.includes('정책자금'))
  check('채우기: 저장 → 다시 읽기', normalizeClientOps(JSON.parse(JSON.stringify(filled))).sales?.revenueM === 6704)

  // 도구 결과 — 크레탑 분석기 '붙이기' 와 같은 모양 + 순위 · 진단
  const input = cretopResultInput(ui, ['가업승계'])
  check('도구 결과: 제목 · 1장 요약 · 선택 항목', input.toolKey === 'cretop' && input.title === '크레탑 분석' && input.summary.includes('[한빛정밀(주)] 미팅 전 1장 요약') && input.summary.includes('■ 최종 선택 컨설팅 항목'))
  const attached = withToolResult(filled, input)
  const m = cretopForMeeting(attached)
  check('미팅 준비: 붙인 결과에서 순위 · 진단을 다시 꺼낸다', m !== null && m.picks.length === 26 && m.diagnosis.length > 0 && m.selected.join() === '가업승계')
  check('미팅 준비: 선택한 항목이 있으면 그것부터', meetingPicks(m!).map((p) => p.name).join() === '가업승계')
  check('미팅 준비: 전략마다 질문 흐름 A~E · 요청 자료', m!.picks[0].flow.length === 5 && m!.picks[0].flow[0].step === 'A' && m!.picks[0].docs.length > 0)
  const noSel = cretopForMeeting(withToolResult(filled, cretopResultInput(ui)))!
  const top = meetingPicks(noSel)
  check('미팅 준비: 선택이 없으면 검토 권장 이상 · 보유 아님 · 5개', top.length === 5 && top.every((p) => p.score >= 60 && !p.held) && top[0].name === '정책자금', top.map((p) => p.name).join())
  const legacy = withToolResult(fresh, { toolKey: 'cretop', title: '크레탑 분석', verdict: null, verdictLabel: '', summary: '', data: { oneLiner: { company: 'x', risks: ['위험 한 줄'], questions: [], strategies: ['정책자금', '없는전략'] }, selected: [] } })
  const lm = cretopForMeeting(legacy)
  check('미팅 준비: 예전 결과(순위 없음)는 추천 이름으로 · 모르는 이름은 뺀다', lm !== null && lm.picks.map((p) => p.name).join() === '정책자금' && lm.diagnosis[0].text === '위험 한 줄')

  // 작업실 도구 — 관심사 · 크레탑 근거로, 이 업체로 열림, 잠금 표시
  const tools = journeyTools(attached, { today })
  const key = tools.map((t) => t.key)
  check('작업실 도구: 정책자금 · 가업승계 → 정책자금 진단 · 주식가치 · 세금 계산기', key.includes('policy-funding') && key.includes('cretop-value') && key.includes('tax'), key.join())
  check('작업실 도구: 이 업체로 열린다(?client=)', tools.every((t) => t.to.includes(attached.id)))
  check('작업실 도구: 크레탑 근거를 이유로', tools.find((t) => t.key === 'policy-funding')?.reason.startsWith('크레탑 · 정책자금') === true)
  check('작업실 도구: 업력 18년이면 창업감면은 빼고', !key.includes('startup-tax'))
  const young = journeyTools({ ...attached, establishedAt: '2023-03-01' }, { today })
  check('작업실 도구: 업력 7년 이하면 창업감면 판정기', young.some((t) => t.key === 'startup-tax'))
  const locked = journeyTools(attached, { today, access: new Map([['policy-funding', { moduleKey: 'policy-funding', state: 'locked', trialEndsAt: '', updatedAt: '' }]]) })
  check('작업실 도구: 잠긴 모듈은 감추지 않고 잠김', locked.find((t) => t.key === 'policy-funding')?.locked === true && locked.find((t) => t.key === 'tax')?.locked === false)

  // 영업 흐름 여섯 걸음
  const j0 = buildJourney(attached, { today })
  check('영업 흐름: 여섯 걸음 · 잠재 고객은 1차 준비', j0.steps.map((s) => s.key).join() === 'prep,m1,m2,closing,contract,after' && j0.current === 'prep' && j0.steps[0].state === 'now')
  check('영업 흐름: 크레탑을 붙였으면 1차 준비 첫 할 일 체크', j0.steps[0].tasks[0].label === '크레탑 분석' && j0.steps[0].tasks[0].done)
  check('영업 흐름: 1차 미팅 체크리스트(AX) 자리 — 준비 중', j0.steps[0].tasks.some((t) => t.soon === true && t.to === '/sales/first-meeting'))
  const m1 = { ...attached, sales: { ...attached.sales!, stage: 'm1done' as const, meetings: [{ id: 'n', at, round: 1 as const, text: '', reaction: '', issues: [], hesitant: [], nextDocs: ['재무제표', '주주명부'] }] } }
  const j1 = buildJourney(m1, { today })
  check('영업 흐름: 1차 완료 → 1차 미팅 걸음, 기록 체크 · 요청 자료 이름', j1.current === 'm1' && j1.steps[0].state === 'done' && j1.steps[1].tasks[0].done && j1.steps[1].tasks[1].note === '2개 중 0개 받음 · 재무제표 · 주주명부', j1.steps[1].tasks[1].note)
  const cash = buildJourney(withSalesPath(m1, 'cash', at), { today })
  check('영업 흐름: 현금 계약이면 3차 · 클로징은 건너뛸 수 있음', cash.path === 'cash' && cash.steps[3].state === 'optional' && SALES_PATH_INFO.cash.hint.includes('2차'))
  check('영업 흐름: 법인보험은 3·4차 안내 · 건너뛰지 않음', buildJourney(withSalesPath(m1, 'insurance', at), { today }).steps[3].state === 'next' && SALES_PATH_INFO.insurance.hint.includes('4차'))
  check('계약 경로: 저장 → 다시 읽기 · 활동 기록', normalizeClientOps(JSON.parse(JSON.stringify(withSalesPath(m1, 'step', at)))).sales?.path === 'step' && withSalesPath(m1, 'step', at).activity[0].text === '계약 경로 · 단계별')
  check('계약 경로: 이상한 값은 버린다', normalizeClientOps(JSON.parse(JSON.stringify({ ...m1, sales: { ...m1.sales, path: 'weird' } }))).sales?.path === undefined)
  const won = { ...attached, status: 'active' as const, sales: { ...attached.sales!, stage: 'contracted' as const, proposal: { packages: ['정책자금 컨설팅'], feeManwon: 300, status: '계약 완료', at: today } }, fees: [{ id: 'f', serviceKey: 'policyFund' as never, kind: 'deposit' as const, label: '착수금', amount: 1000000, agentFee: 0, agentName: '', agentPaidAt: '', dueDate: '', receivedAt: '', note: '' }] }
  const jw = buildJourney(won, { today })
  check('영업 흐름: 계약 · 수금 항목까지 → 계약 후 관리', jw.current === 'after' && jw.steps[4].state === 'done')
  check('영업 흐름: 계약 뒤 추가 제안 — 이미 제안한 정책자금은 빼고 크레탑 추천에서', jw.steps[5].tasks.length > 0 && jw.steps[5].tasks.every((t) => t.label.startsWith('추가 제안 · ') && !t.label.includes('정책자금')), jw.steps[5].tasks.map((t) => t.label).join())
  const held = { ...m1, sales: { ...m1.sales, stage: 'hold' as const, history: [{ at, from: null, to: 'lead' as const }, { at, from: 'lead' as const, to: 'm2' as const }, { at, from: 'm2' as const, to: 'hold' as const }] } }
  check('영업 흐름: 보류는 거기까지 갔던 걸음(2차)에서', buildJourney(held, { today }).current === 'm2')
}

/* ------------------------------------------------------------------ */
/* D-120 다음 약속 · 로컬 날짜                                            */
/* ------------------------------------------------------------------ */
{
  const at = '2026-09-26T09:00:00.000Z'
  const mk = (extra: Record<string, unknown> = {}) => normalizeClientOps({ id: 'n1', workspaceId: null, companyName: '약속상사', status: 'waiting', createdAt: at, updatedAt: at, ...extra })
  const lead = mk({ sales: { stage: 'lead', source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: at } })

  // 날짜 말
  check('다음 약속: 날짜 더하기(달 넘김)', addDaysLocal('2026-09-29', 3) === '2026-10-02' && addDaysLocal('2026-12-31', 1) === '2027-01-01')
  check('다음 약속: 9월 29일(화)', friendlyDate('2026-09-29') === '9월 29일(화)' && friendlyDate('모름') === '모름')
  check('다음 약속: 오늘 · 내일 · 모레 · n일 뒤 · n일 지남', relativeDay('2026-09-26', '2026-09-26') === '오늘' && relativeDay('2026-09-27', '2026-09-26') === '내일' && relativeDay('2026-09-28', '2026-09-26') === '모레' && relativeDay('2026-10-03', '2026-09-26') === '7일 뒤' && relativeDay('2026-09-24', '2026-09-26') === '2일 지남')
  check('다음 약속: 빨리 고르기 5개(오늘 ~ 2주 뒤)', NEXT_QUICK_DAYS.map((q) => q.days).join() === '0,1,3,7,14')
  check('다음 약속: 단계별 자주 쓰는 말', nextSuggestions(lead)[0] === '1차 미팅' && nextSuggestions(mk({ status: 'active' }))[0] === '진행 상황 보고')

  // 바꾸기
  const a = withNextAction(lead, ' 1차 미팅 ', '2026-09-29', { at })
  check('다음 약속: 적기 — 글 · 날짜 · 활동 기록', a.nextAction === '1차 미팅' && a.nextActionDueDate === '2026-09-29' && a.activity[0].text === '다음 할 일 · 1차 미팅 · 2026-09-29')
  check('다음 약속: 같으면 그대로(기록도 안 늘어남)', withNextAction(a, '1차 미팅', '2026-09-29', { at }) === a)
  check('다음 약속: 이상한 날짜는 비운다', withNextAction(lead, '전화', '9/29', { at }).nextActionDueDate === '')
  check('다음 약속: 비우기', withNextAction(a, '', '', { at }).nextAction === '' && withNextAction(a, '', '', { at }).activity[0].text === '다음 할 일 비움')
  check('다음 약속: 잠재 + 1차 미팅 + 날짜면 1차 미팅 예정으로 옮길지 묻는다', suggestsFirstMeeting(lead, '1차 미팅', '2026-09-29') && !suggestsFirstMeeting(lead, '1차 미팅', '') && !suggestsFirstMeeting(lead, '전화', '2026-09-29'))
  const moved = withNextAction(lead, '1차 미팅', '2026-09-29', { moveToM1: true, at })
  check('다음 약속: 옮기기를 고르면 1차 미팅 예정', moved.sales?.stage === 'm1sched' && withNextAction(lead, '1차 미팅', '2026-09-29', { moveToM1: false, at }).sales?.stage === 'lead')

  // 일정 · 오늘
  const ev = buildClientSchedule(a, '2026-09-26').filter((e) => e.kind === 'next')
  check('일정: 다음 약속이 달력에 — 제목 · 남은 날', ev.length === 1 && ev[0].title === '1차 미팅' && ev[0].daysLeft === 3 && ev[0].done === false)
  check('일정: 지나도 끝난 것으로 치지 않는다(바꿀 때까지)', buildClientSchedule(a, '2026-10-05').find((e) => e.kind === 'next')?.done === false)
  check('일정: 날짜가 없으면 달력에 없다', buildClientSchedule(withNextAction(lead, '전화', '', { at }), '2026-09-26').every((e) => e.kind !== 'next'))
  check('일정: 보관한 업체는 없다', buildClientSchedule({ ...a, archivedAt: at }, '2026-09-26').length === 0)

  // 로컬 날짜
  const kstEarly = new Date(2026, 8, 26, 7, 30) // 로컬 9월 26일 오전 7:30
  check('로컬 날짜: 저장 시각 → 로컬 날짜(UTC 가 전날이어도)', localDateOf(kstEarly.toISOString()) === '2026-09-26')
  check('로컬 날짜: 날짜는 그대로 · 빈 값은 빈 글자', localDateOf('2026-09-26') === '2026-09-26' && localDateOf('') === '' && localDateOf(null) === '')
  check('체험 끝나는 날: 오늘 + 14일(하루 당겨지지 않음)', trialEndDate('2026-09-26') === '2026-10-10' && trialEndDate('2026-12-25', 14) === '2027-01-08')
}

/* ------------------------------------------------------------------ */
/* D-121 크레탑 분석기 단독 판매 경계 — 본체(mini · engine · lib)는 OS 를 모른다 */
/* ------------------------------------------------------------------ */
{
  const files = import.meta.glob('../../tools/cretop/{mini,engine,lib}/**/*.{js,jsx,ts}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  const bad: string[] = []
  for (const [path, src] of Object.entries(files)) {
    if (path.endsWith('.d.ts')) continue
    for (const m of src.matchAll(/(?:import|export)[^'"]*from\s*['"]([^'"]+)['"]/g)) {
      const spec = m[1]
      if (!spec.startsWith('.')) continue
      // 본체 안(./ ../mini ../engine ../lib)만 허용. 예외 둘: 주식가치 계산의 세금 계산(services/taxCalc) ·
      // 테마 색 읽기(tools/shared/brandHex — OS 밖에서는 기본 색으로 돈다)
      const allowed = /services\/taxCalc$|shared\/brandHex$/.test(spec)
      const outside = /^(\.\.\/){2,}/.test(spec) && !allowed
      const toOs = /\/(services|pages|components|config|types|repositories|auth|data)\//.test(spec) && !allowed
      const toSibling = /^\.\.\/(shared|CretopPage|CretopWorkbench|screens)/.test(spec)
      if (outside || toOs || toSibling) bad.push(`${path.replace('../../tools/cretop/', '')} → ${spec}`)
    }
  }
  check('크레탑 단독 경계: 본체 파일이 있다', Object.keys(files).length >= 10, String(Object.keys(files).length))
  check('크레탑 단독 경계: 본체(mini · engine · lib)는 OS(업체 · 영업 · 화면 · 저장소)를 import 하지 않는다 — 예외 taxCalc · brandHex', bad.length === 0, bad.join(' | '))
}

/* ------------------------------------------------------------------ */
/* D-122 안정화 — 돈 칸 · 미루기 · 지운 수금 기록                              */
/* ------------------------------------------------------------------ */
{
  check('돈 칸: 자리점 · 소수점 붙여넣기는 100배가 되지 않는다', wonOf('3,300,000.00') === 3_300_000 && wonOf('1,500,000원') === 1_500_000 && wonOf('1.5') === 1)
  check('돈 칸: 숫자가 없으면 null', wonOf('') === null && wonOf('원') === null && wonOf('.50') === null)
  check('내일로 미루기: 기한이 지났거나 오늘이면 오늘+1', postponedDue('2026-09-20', '2026-09-26') === '2026-09-27' && postponedDue('2026-09-26', '2026-09-26') === '2026-09-27' && postponedDue('', '2026-09-26') === '2026-09-27')
  check('내일로 미루기: 기한이 뒤면 그 다음 날(당겨지지 않는다)', postponedDue('2026-10-05', '2026-09-26') === '2026-10-06')
  const base = normalizeClientOps({ id: 'c_fee', companyName: '지움상사' })
  const withTwo = withNewFee(withNewFee(base, { kind: 'deposit', amount: 3_300_000 }), { kind: 'success', amount: 5_000_000 })
  const target = withTwo.fees[0]
  const paid = withFee(withTwo, target.id, { receivedAt: '2026-09-20' })
  const gone = withoutFee(paid, target.id)
  check('수금 항목 삭제: 그 하나만 지운다', gone.fees.length === 1 && gone.fees[0].id !== target.id)
  check('수금 항목 삭제: 무엇을 얼마 · 입금일까지 활동 기록에 남긴다', gone.activity[0]?.text.includes('수금 항목 삭제') && gone.activity[0].text.includes('3,300,000원') && gone.activity[0].text.includes('입금 2026-09-20'), gone.activity[0]?.text)
  check('수금 항목 삭제: 없는 id 면 그대로', withoutFee(paid, 'nope').fees.length === 2)
}

/* ------------------------------------------------------------------ */
/* D-122 흐름 잇기 — 계약 완료 한 번에 · 차이 · 미팅 → 관심사 · 서류 칸 · 상담신청 · 링크 */
/* ------------------------------------------------------------------ */
{
  const at = '2026-09-26T03:00:00.000Z'
  const lead = withSalesInfo(withNewProspect(normalizeClientOps({ id: 'c_close', companyName: '한번에상사', status: 'waiting' }), '소개', at), { referrer: '최영업', expectedFee: 5_000_000 }, at)
  const past = normalizeClientOps({ id: 'c_past', companyName: '예전', fees: [{ id: 'f1', serviceKey: null, kind: 'deposit', label: 'x', amount: 10_000_000, agentFee: 1_000_000, agentName: '최영업', agentPaidAt: null, dueDate: '', receivedAt: null, note: '' }] })
  check('계약 완료 초안: 영업자 = 소개한 사람 · 예전에 쓴 율(10%)', agentRateOf([past], '최영업') === 10 && contractCloseDraft(lead, { today: '2026-09-26', records: [past, lead] }).agentRatePct === 10)
  const d0 = contractCloseDraft(lead, { today: '2026-09-26' })
  check('계약 완료 초안: 계약일 오늘 · 받을 날 7일 뒤 · 예상 수임료 한 줄', d0.signedAt === '2026-09-26' && d0.dueDate === '2026-10-03' && d0.lines.length === 1 && d0.lines[0].amount === 5_000_000)
  const withProducts = contractCloseDraft(lead, { today: '2026-09-26', products: [{ name: '벤처인증 패키지', fee: 300 }, { name: '정책자금 컨설팅', fee: 500 }] })
  check('계약 완료 초안: 상품마다 한 줄(만원 → 원) · 업무 짐작(벤처 · 정책자금)', withProducts.lines.length === 2 && withProducts.lines[1].amount === 5_000_000 && withProducts.services.includes('venture') && withProducts.services.includes('policyFund'), JSON.stringify(withProducts.services))
  const closed = withContractClose(lead, { ...withProducts, agentName: '최영업', agentRatePct: 10, kind: 'mixed', monthlyPremium: 3_000_000 }, at)
  check('계약 완료: 계약 고객 · 영업 단계 계약 완료', closed.status === 'active' && closed.sales?.stage === 'contracted')
  check('계약 완료: 수금 항목 2개 — 받을 날 · 영업자 · 수수료 10%', closed.fees.length === 2 && closed.fees.every((f) => f.dueDate === '2026-10-03' && f.agentName === '최영업') && closed.fees[0].agentFee === 300_000)
  check('계약 완료: 계약 정보 — 현금 + 보험 · 현금 800만 · 월납 보험 한 줄', closed.contract.kind === 'mixed' && closed.contract.cashAmount === 8_000_000 && closed.contract.policies.length === 1 && closed.contract.policies[0].monthlyPremium === 3_000_000)
  check('계약 완료: 고른 업무는 진행 중으로', closed.services.venture.status === 'in_progress' && closed.services.policyFund.status === 'in_progress')
  const twice = withContractClose(closed, { ...withProducts, agentName: '', agentRatePct: null, kind: 'mixed', monthlyPremium: 3_000_000 }, at)
  check('계약 완료: 두 번 눌러도 수금 · 보험이 두 번 생기지 않는다', twice.fees.length === 2 && twice.contract.policies.length === 1)
  const noAgent = withContractClose(lead, { ...withProducts, agentName: '  ', agentRatePct: 10, kind: 'cash', monthlyPremium: null }, at)
  check('D210 계약 완료: 영업자 이름을 비우면 수수료도 없다(이름 없는 10% 가 붙지 않음)', noAgent.fees.length === 2 && noAgent.fees.every((f) => f.agentFee === null && f.agentName === ''), JSON.stringify(noAgent.fees.map((f) => [f.agentFee, f.agentName])))
  check('계약 · 수금 차이: 같으면 없음 · 다르면 차이', contractGap(closed) === null && contractGap({ ...closed, contract: { ...closed.contract, cashAmount: 10_000_000 } })?.gap === 2_000_000)
  check('계약 경로 → 방식: 현금 · 법인보험 · 종합', PATH_TO_KIND.cash === 'cash' && PATH_TO_KIND.insurance === 'insurance' && PATH_TO_KIND.total === 'mixed')

  check('미팅 주제 → 관심사: 목록에 있는 것만', JSON.stringify(interestsFromIssues(['가지급금', '연구소/세액공제', '특허/상표'])) === JSON.stringify(['가지급금', '연구소']))
  const ta2 = analyzeTranscript('가지급금 정리가 필요하고 연구소도 궁금합니다')
  const met = withMeetingNote(lead, { round: 1, text: '가지급금 정리가 필요하고 연구소도 궁금합니다', analysis: ta2 }, at)
  check('미팅 기록: 나온 주제가 관심사에 더해진다(빼지 않음)', (met.sales?.interests ?? []).includes('가지급금') && (met.sales?.interests ?? []).includes('연구소'))
  // D-124: 1차 미팅에서 확인한 관심사로 바꾼다 · 단계마다 보일 것
  const confirmedMet = withMeetingNote({ ...lead, sales: { ...lead.sales!, interests: ['절세', '정책자금'] } }, { round: 1, text: '가지급금 정리가 필요합니다', analysis: analyzeTranscript('가지급금 정리가 필요합니다'), interests: ['가지급금', '정책자금', ' '] }, at)
  check('1차 미팅 관심사 확인: 고른 것만 남는다(빈 칸 · 끈 것은 빠짐)', JSON.stringify(confirmedMet.sales?.interests) === JSON.stringify(['가지급금', '정책자금']), JSON.stringify(confirmedMet.sales?.interests))
  check('1차 미팅 관심사 확인: 활동 기록에 남는다', confirmedMet.activity[0]?.text.includes('관심사 확인: 가지급금 · 정책자금') === true, confirmedMet.activity[0]?.text)
  const sched = withSalesStage(lead, 'm1sched', at)
  check('단계 도달: 1차 미팅 예정은 1차 미팅 완료 전', !stageReached(sched, 'm1done') && stageReached(sched, 'm1sched') && stageReached(sched, 'lead'))
  check('단계 도달: 1차 미팅 기록이 있으면 1차 미팅 완료로 본다', stageReached(met, 'm1done') && !stageReached(met, 'm2'))
  const heldAfterM2 = withSalesStage(withSalesStage(sched, 'm2', at), 'hold', at)
  check('단계 도달: 2차까지 갔다가 보류해도 2차에서 정한 것은 보인다', stageReached(heldAfterM2, 'm2') && !stageReached(heldAfterM2, 'closing'))
  check('단계 도달: 영업 칸이 없는 계약 고객은 계약 완료', stageReached({ sales: null, status: 'active' }, 'closing'))
  const slots = missingDocSlots(lead, ['재무제표(최근 3개년)', '주주명부', '정관', '계정별원장'])
  check('서류 칸: 표준 칸(최근 3개년 재무제표)은 다시 만들지 않는다', !slots.some((x) => x.includes('재무제표')) && slots.includes('주주명부'), JSON.stringify(slots))
  const slotted = withDocSlots(lead, ['주주명부', '정관'])
  check('서류 칸: 만들고, 두 번째에는 없는 것만', slotted.customDocuments.length === 2 && missingDocSlots(slotted, ['주주명부', '정관']).length === 0)
  // D-125: 요청 자료 받기 · 다음 미팅 약속 체크
  const withReq = { ...slotted, nextAction: '2차 미팅', nextActionDueDate: '2026-12-31', sales: { ...slotted.sales!, stage: 'm1done' as const, meetings: [{ id: 'm1', at, round: 1 as const, text: 'x', reaction: '', issues: [], hesitant: [], nextDocs: ['주주명부', '정관'] }] } }
  check('요청 자료: 이름으로 서류 칸을 찾아 받았는지 본다(처음엔 둘 다 안 받음)', requestedDocsStatus(withReq, ['주주명부', '정관']).every((d) => !d.received))
  const keyOf = (label: string) => withReq.customDocuments.find((d) => d.label === label)!.key
  const oneIn = withDocument(withReq, keyOf('주주명부'), { received: true })
  const m1Of = (r: typeof withReq) => buildJourney(r, { today: '2026-09-27' }).steps.find((x) => x.key === 'm1')!.tasks
  check('요청 자료: 하나 받으면 1/2 · 아직 끝 아님', m1Of(oneIn)[1].done === false && m1Of(oneIn)[1].note.startsWith('2개 중 1개 받음'), m1Of(oneIn)[1].note)
  const allIn = withDocument(oneIn, keyOf('정관'), { received: true })
  check('요청 자료: 다 받으면 끝(2차 미팅 전이어도)', m1Of(allIn)[1].done === true)
  check('다음 미팅 약속: 1차 미팅 뒤 오늘 이후 날짜가 있으면 끝', m1Of(withReq)[2].done === true && m1Of({ ...withReq, nextActionDueDate: '2026-09-01' })[2].done === false)

  const fromInbox = withInboxPayload(lead, { message: '가지급금 때문에 상담 받고 싶습니다', program: '정책자금', preferred_contact_time: '평일 오후' }, '2026-09-26')
  check('상담신청 → 영업: 문의 내용 = 대표 고민 · 관심사 · 희망 연락 = 다음 약속', fromInbox.sales?.concern === '가지급금 때문에 상담 받고 싶습니다' && (fromInbox.sales?.interests ?? []).includes('정책자금') && (fromInbox.sales?.interests ?? []).includes('가지급금') && fromInbox.nextAction.startsWith('첫 연락') && fromInbox.nextActionDueDate === '2026-09-26')
  check('영업 신호 링크: 견적 → 상품·제안 · 다음 할 일 → 업체 · 그 밖 → 미팅 준비', salesActionPath('견적 · 업무범위서 보내기', 'x') === '/sales/proposal?client=x' && salesActionPath('다음 할 일 정하기', 'x') === '/ops/clients/x' && salesActionPath('연락하기', 'x') === '/sales/meeting?client=x')
  const withReport = { ...lead, documents: { ...lead.documents, cretopReport: { ...lead.documents.cretopReport, received: true } } }
  const contractStep = buildJourney(withReport, { today: '2026-09-26' }).steps.find((st) => st.key === 'contract')
  const firstDeal = withProposal(lead, { packages: ['정관정비 패키지'], feeManwon: 150, status: '계약 완료', monthly: null }, at)
  const upsell = withProposal(firstDeal, { packages: ['벤처인증 패키지'], feeManwon: 300, status: '제안 완료', monthly: null }, '2026-10-01T00:00:00.000Z')
  check('추가 제안: 계약한 제안은 지난 제안으로 남는다', upsell.sales?.proposal?.packages[0] === '벤처인증 패키지' && upsell.sales?.pastProposals?.[0]?.packages[0] === '정관정비 패키지')
  check('추가 제안: 계약 전 제안을 고칠 때는 쌓지 않는다', (withProposal(upsell, { packages: ['벤처인증 패키지', 'ISO'], feeManwon: 400, status: '견적 전달', monthly: null }, at).sales?.pastProposals?.length ?? 0) === 1)
  check('영업 흐름: 크레탑 보고서만으로는 계약 서류가 끝나지 않는다', contractStep?.tasks.find((t) => t.label === '계약 서류')?.done === false)
}

// ── D-138: 지나면 신청할 수 없는 도구 기한(hard) → 오늘 '지금 이것부터' ──
{
  const base = normalizeClientOps({ id: 'h1', companyName: '청년상사', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z' })
  const attach = (r: ClientOpsRecord, dls: { date: string; title: string; note: string; hard?: true; todo?: true }[]) =>
    withToolResult(r, { toolKey: 'employment', title: '4대보험 명부 진단', verdict: 'candidates', verdictLabel: '', summary: '', data: null, deadlines: dls })
  const r1 = normalizeClientOps(
    JSON.parse(JSON.stringify(attach(base, [
      { date: '2026-10-01', title: '청년도약 참여신청 — 급한청년', note: '', hard: true },
      { date: '2026-11-03', title: '청년도약 참여신청 — 최근청년', note: '', hard: true },
      { date: '2026-09-30', title: '1회차 신청', note: '' },
      { date: '2026-09-20', title: '청년도약 참여신청 — 지난사람', note: '', hard: true },
    ]))),
  )
  const kept = r1.toolResults[0].deadlines
  check('hard 기한: 저장 · 다시 읽어도 hard 가 남는다(모르는 값은 안 붙음)', kept.filter((d) => d.hard === true).length === 3 && kept.find((d) => d.title === '1회차 신청')?.hard === undefined)
  const sch = buildClientSchedule(r1, '2026-09-29')
  const acts = hardDeadlineActions(sch)
  check('hard 기한: 7일 안 · 안 지난 것만 오늘 맨 위 후보(D-2 하나)', acts.length === 1 && acts[0].title === '청년도약 참여신청 — 급한청년' && acts[0].reason.startsWith('D-2') && acts[0].severity === 'critical' && acts[0].href === '/ops/clients/h1', JSON.stringify(acts.map((a) => a.title)))
  check('hard 기한: 보통 도구 기한(1회차 신청)은 올리지 않음 · 지난 것도 올리지 않음', !acts.some((a) => a.title === '1회차 신청' || a.title.includes('지난사람')))
  const top = buildTopActions({ alerts: [], events: [], followUps: [], clientNames: new Map(), today: '2026-09-29', extra: acts }, 3)
  check('hard 기한: 지금 이것부터 첫 줄', top[0]?.id.startsWith('hard:') === true)
  const overdueFunding: OpsAlert = { id: 'fo', kind: 'funding_overdue', severity: 'critical', clientId: 'x', clientName: 'x', title: '지난 마감', detail: '', dueDate: '2026-09-10' } as OpsAlert
  const mixed = buildTopActions({ alerts: [overdueFunding], events: [], followUps: [], clientNames: new Map(), today: '2026-09-29', extra: acts }, 3)
  check('hard 기한: D-2 는 이미 지난 지원사업 마감 바로 다음(97 < 100) · 마지막 날이면 그보다 위(101)', mixed[0]?.id === 'alert:fo' && mixed[1]?.id.startsWith('hard:') === true && acts[0].score === 97)
  const lastDay = hardDeadlineActions(buildClientSchedule(r1, '2026-10-01'))
  check('hard 기한: 마지막 날에는 오늘이 마지막 날', lastDay[0]?.reason.startsWith('오늘이 마지막 날') === true && lastDay[0].score === 101)
  // 명부를 다시 붙이면 옛 기한은 내려간다(도구 기한 — todo 아님)
  const r2 = attach(r1, [{ date: '2026-11-03', title: '청년도약 참여신청 — 최근청년', note: '', hard: true }])
  const all = r2.toolResults.flatMap((t) => t.deadlines).filter((d) => d.title.startsWith('청년도약 참여신청'))
  check('hard 기한: 같은 명부 결과를 다시 붙이면 옛 기한은 달력에서 내린다(겹치지 않음)', all.length === 1, String(all.length))
}

// ── D-139: 쉬는 날 · 영업일 · 반복 할 일 ──
{
  check('쉬는 날: 모양이 틀린 줄은 버린다(없는 날짜 · 빈 날짜)', toDayOff({ id: 'a', data: { date: '2026-02-30', name: 'x' } }) === null && toDayOff({ id: 'b', data: {} }) === null && toDayOff({ id: 'c', data: { date: '2026-10-05', name: '  ', kind: '???' } })?.name === '쉬는 날' && toDayOff({ id: 'c', data: { date: '2026-10-05', kind: '???' } })?.kind === 'holiday')
  check('쉬는 날: 연휴 3일 · 달 넘김 · 최대 14일', rangeDates('2026-09-30', 3).join() === '2026-09-30,2026-10-01,2026-10-02' && rangeDates('2026-01-01', 99).length === 14 && rangeDates('bad', 3).length === 0)
  const W = '일월화수목금토'
  const subs = [...KR_PUBLIC_HOLIDAYS[2026], ...KR_PUBLIC_HOLIDAYS[2027]].filter((h) => h.kind === 'substitute')
  // 대체공휴일은 연휴 다음 첫 평일 — 대부분 월요일, 설날 연휴가 월요일까지 이어진 2027년은 화요일(2/9)
  const holidaySet = new Set([...KR_PUBLIC_HOLIDAYS[2026], ...KR_PUBLIC_HOLIDAYS[2027]].filter((h) => h.kind !== 'substitute').map((h) => h.date))
  check('공휴일 표: 대체공휴일은 연휴 다음 첫 평일(쉬는 날 · 주말이 아님 · 전날은 쉬는 날)', subs.length === 11 && subs.every((h) => !['일', '토'].includes(W[weekdayOf(h.date)]) && !holidaySet.has(h.date)), subs.map((h) => h.date + W[weekdayOf(h.date)]).join(' '))
  // D-1048 노동절 · 제헌절(2026년부터 공휴일) — 우주항공청 「2027년 월력요항」: 5월 1~3일 · 7월 17~19일 · 관공서 공휴일 24일(일요일 52일 밖)
  check('공휴일 표: 노동절 · 제헌절 2026 · 2027(대체 5/3 · 7/19) · 2027년 모두 24일', ['2026-05-01', '2026-07-17'].every((d) => KR_PUBLIC_HOLIDAYS[2026].some((h) => h.date === d)) && ['2027-05-01', '2027-05-03', '2027-07-17', '2027-07-19'].every((d) => KR_PUBLIC_HOLIDAYS[2027].some((h) => h.date === d)) && KR_PUBLIC_HOLIDAYS[2027].length === 24, String(KR_PUBLIC_HOLIDAYS[2027].length))
  // D-149: 2027 설날은 2월 7일(일) — 연휴 2/6~2/8 · 대체공휴일 2/9(화). 2/5(금)는 쉬는 날이 아니다
  check('공휴일 표: 2027 설날 2/7 · 연휴 2/6~2/8 · 대체 2/9 · 2/5 아님', KR_PUBLIC_HOLIDAYS[2027].some((h) => h.date === '2027-02-07' && h.name === '설날') && ['2027-02-06', '2027-02-08', '2027-02-09'].every((d) => KR_PUBLIC_HOLIDAYS[2027].some((h) => h.date === d)) && !KR_PUBLIC_HOLIDAYS[2027].some((h) => h.date === '2027-02-05'))
  check('공휴일 표: 2026 개천절(토) → 10/5(월) 대체 · 현충일(토)은 대체 없음', KR_PUBLIC_HOLIDAYS[2026].some((h) => h.date === '2026-10-05') && !KR_PUBLIC_HOLIDAYS[2026].some((h) => h.date === '2026-06-08'))
  const offs = new Set(['2026-10-05', '2026-10-09'])
  const oct = monthWorkdays(2026, 10, offs)
  check('영업일: 2026년 10월 = 평일 22일 − 쉬는 날 2일 = 20일', oct.workdays === 20 && oct.weekdayOffs === 2 && oct.days === 31, JSON.stringify(oct))
  check('영업일: 주말에 표시한 쉬는 날(10/3 토)은 평일 쉬는 날로 세지 않음', monthWorkdays(2026, 10, new Set(['2026-10-03'])).weekdayOffs === 0)
  check('전 영업일: 10/5(월 대체공휴일) → 10/2(금) · 10/10(토) → 10/8(목, 10/9 한글날 건너뜀)', prevWorkday('2026-10-05', offs) === '2026-10-02' && prevWorkday('2026-10-10', offs) === '2026-10-08')
  check('반복: 매주 4번', repeatDates('2026-10-06', 'weekly', 4).join() === '2026-10-06,2026-10-13,2026-10-20,2026-10-27')
  check('반복: 2주마다 3번', repeatDates('2026-10-06', 'biweekly', 3).join() === '2026-10-06,2026-10-20,2026-11-03')
  check('반복: 매월 31일 → 없는 달은 말일(11/30 · 2/28)', repeatDates('2026-10-31', 'monthly', 5).join() === '2026-10-31,2026-11-30,2026-12-31,2027-01-31,2027-02-28')
  check('반복: 매월 10일 · 쉬는 날/주말이면 앞 영업일(2026-10-10 토 → 10/9 한글날 → 10/8)', repeatDates('2026-10-10', 'monthly', 2, { skipOff: offs }).join() === '2026-10-08,2026-11-10')
  check('반복: 한 번 · 한도 24 · 잘못된 날짜', repeatDates('2026-10-10', 'none', 9).length === 1 && repeatDates('2026-10-10', 'weekly', 500).length === 24 && repeatDates('x', 'weekly', 3).length === 0)
  const existing = [{ id: '1', date: '2026-10-03', name: '개천절', kind: 'holiday' as const }]
  const miss = missingPublicHolidays(2026, existing)
  check('공휴일 넣기: 이미 있는 날은 빼고 보여 준다 · 모르는 해는 0', miss.length === KR_PUBLIC_HOLIDAYS[2026].length - 1 && !miss.some((h) => h.date === '2026-10-03') && missingPublicHolidays(2031, []).length === 0)
  const y27 = KR_PUBLIC_HOLIDAYS[2027].map((h, i) => ({ id: `y${i}`, ...h }))
  check('D-1034 12월에는 다음 해 공휴일부터 권한다 · 다른 달 · 지난 해 달력 · 다음 해를 다 넣었으면 보는 해', holidayYearToAdd(2026, 12, '2026-12-30', []) === 2027 && holidayYearToAdd(2026, 11, '2026-12-30', []) === 2026 && holidayYearToAdd(2026, 12, '2026-11-02', []) === 2026 && holidayYearToAdd(2026, 12, '2026-12-30', y27) === 2026 && holidayYearToAdd(2027, 1, '2027-01-04', []) === 2027)
  check('날짜별 묶기', daysOffByDate([...existing, { id: '2', date: '2026-10-03', name: '회사 휴무', kind: 'company' }]).get('2026-10-03')?.length === 2)
  // 저장(로컬) — 같은 날 같은 이름은 두 번 안 들어감 · 지우기
  const ws = 'ws-dayoff-test'
  const n1 = await addDaysOff(ws, [{ date: '2026-10-05', name: '대체공휴일', kind: 'substitute' }, { date: '2026-10-06', name: '회사 휴무', kind: 'company' }], [])
  const l1 = await listDaysOff(ws)
  const n2 = await addDaysOff(ws, [{ date: '2026-10-05', name: '대체공휴일', kind: 'substitute' }], l1)
  await removeDayOff(ws, l1[0].id)
  const l2 = await listDaysOff(ws)
  check('쉬는 날 저장: 2일 넣고 · 같은 것 다시 0 · 하나 지우면 1일(날짜순)', n1 === 2 && l1.length === 2 && l1[0].date === '2026-10-05' && n2 === 0 && l2.length === 1 && l2[0].date === '2026-10-06', JSON.stringify({ n1, n2, l1: l1.length, l2: l2.length }))
}

// ── D-140: 계약 → 받은 돈 → 남은 돈 · 수금 상태 · 미수금 ──
{
  const T = '2026-09-30'
  const base = normalizeClientOps({ id: 'cp', companyName: '가연인터내셔널', status: 'waiting', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z' })
  const plan = (portion: number, rest: Parameters<typeof planLines>[0]) => planLines({ ...rest, portion })
  // CASE 1 — 500만 · 전액 선금 · 500만 입금
  check('추천: 500만은 전액 선금 · 1,500만 · 3,000만은 선금 + 나머지', recommendedMethod(5_000_000) === 'full_upfront' && recommendedMethod(15_000_000) === 'upfront_rest' && recommendedMethod(30_000_000) === 'upfront_rest')
  const c1 = withContractPlan(base, plan(5_000_000, { portion: 0, method: 'full_upfront', paidNow: 5_000_000 }), { today: T, total: 5_000_000 })
  const m1 = moneyPlanOf(c1, T)
  check('CASE 1: 500만 전액 선금 입금 → 입금 500만 · 미수금 0 · 지금 받을 돈 0 · 계약 중', m1.contract === 5_000_000 && m1.received === 5_000_000 && m1.overdue === 0 && m1.now === 0 && m1.later === 0 && c1.status === 'active' && c1.contract.cashAmount === 5_000_000 && c1.fees[0].receivedAt === T, JSON.stringify(m1))
  // 전액 선금인데 아직 안 받음 → 청구 가능(미수금 아님)
  const c1b = withContractPlan(base, plan(5_000_000, { portion: 0, method: 'full_upfront', paidNow: 0 }), { today: T, total: 5_000_000 })
  check('전액 선금 · 아직 안 받음 → 저장해도 입금 아님 · 청구 가능 500만 · 미수금 0', c1b.fees.every((f) => f.receivedAt === null) && moneyPlanOf(c1b, T).now === 5_000_000 && moneyPlanOf(c1b, T).overdue === 0)
  // CASE 2 — 1,500만 · 선금 500만 입금 · 잔금 1,000만 정책자금 1억 이상
  const c2 = withContractPlan(base, plan(15_000_000, { portion: 0, method: 'upfront_rest', paidNow: 5_000_000, rest: { kind: 'funding_100m' } }), { today: T, total: 15_000_000 })
  const m2 = moneyPlanOf(c2, T)
  check('CASE 2: 선금 500만 입금 · 잔금 1,000만 조건 대기 → 미수금 0 · 조건부 1,000만', m2.received === 5_000_000 && m2.overdue === 0 && m2.now === 0 && m2.waiting === 10_000_000 && m2.later === 10_000_000, JSON.stringify(m2))
  const rest2 = c2.fees.find((f) => f.label === '잔금')!
  check('CASE 2: 잔금은 날짜를 지어내지 않는다(받을 날 없음) · 조건 대기', rest2.dueDate === '' && rest2.conditionKind === 'funding_100m' && feeStateOf(rest2, T) === 'waiting')
  check('CASE 2: 못 받은 돈 · 늦은 돈 · 경고 어디에도 조건 대기가 없다', feeTotals(c2.fees).unpaidGross === 0 && feeTotals(c2.fees).waitingGross === 10_000_000 && clientOpsProgress(c2, T).unpaidAmount === 0 && !buildClientAlerts(c2, T).some((a) => a.kind === 'payment_overdue'))
  // 정책자금 연결 — 선정만으로는 충족 아님 · 실제 입금액 1억 이상이면 청구 가능
  const selected = { ...c2, fundingApplications: [{ id: 'fa', programName: '중진공', institution: '', status: 'selected' as const, applyDueDate: '', submittedAt: null, resultAt: null, requestedAmount: 200_000_000, approvedAmount: 150_000_000, note: '', createdAt: T, updatedAt: T }] }
  check('정책자금: 선정 · 확정 1.5억만으로는 조건 충족이 아니다(실제 입금액 없음)', feeStateOf(rest2, T, fundingFactsOf(selected.fundingApplications)) === 'waiting')
  const funded = { ...selected, fundingApplications: [{ ...selected.fundingApplications[0], executedAmount: 120_000_000, executedAt: T }] }
  check('정책자금: 실제 입금 1.2억 → 잔금 청구 가능(미수금 아님)', feeStateOf(rest2, T, fundingFactsOf(funded.fundingApplications)) === 'claimable' && moneyPlanOf(funded, T).now === 10_000_000 && moneyPlanOf(funded, T).overdue === 0)
  const half = { ...selected, fundingApplications: [{ ...selected.fundingApplications[0], executedAmount: 60_000_000 }] }
  check('정책자금: 실제 입금 6천만 → 1억 조건은 대기 · 5천 조건은 충족', feeStateOf(rest2, T, fundingFactsOf(half.fundingApplications)) === 'waiting' && feeStateOf({ ...rest2, conditionKind: 'funding_50m' }, T, fundingFactsOf(half.fundingApplications)) === 'claimable')
  check('조건 충족됨(사람이 누름) → 청구 가능', feeStateOf({ ...rest2, conditionMetAt: T }, T) === 'claimable' && !isWaiting({ ...rest2, conditionMetAt: T }))
  // CASE 3 — 3,000만 · 선금(입금) + 중도금(날짜) + 성공보수(조건)
  const lines3 = planLines({
    portion: 30_000_000,
    method: 'split',
    paidNow: 0,
    lines: [
      { label: '계약금', kind: 'deposit', amount: 10_000_000, when: { kind: 'on_contract' }, receivedNow: true },
      { label: '중도금', kind: 'interim', amount: 10_000_000, when: { kind: 'date', date: '2026-11-30' }, receivedNow: false },
      { label: '성공보수', kind: 'success', amount: 10_000_000, when: { kind: 'funding_executed' }, receivedNow: false },
    ],
  })
  const c3 = withContractPlan(base, lines3, { today: T, total: 30_000_000 })
  const st3 = c3.fees.map((f) => `${f.label}:${feeStateOf(f, T)}`).join()
  check('CASE 3: 계약금 입금 완료 · 중도금 받을 예정 · 성공보수 조건 대기', st3 === '계약금:received,중도금:scheduled,성공보수:waiting', st3)
  check('CASE 3: 중도금 날짜가 지나면 미수금 · 성공보수는 여전히 조건 대기', c3.fees.map((f) => feeStateOf(f, '2026-12-05')).join() === 'received,overdue,waiting')
  const m3 = moneyPlanOf(c3, T)
  check('CASE 3: 숫자 — 입금 1,000만 · 지금 받을 돈 0 · 조건부 · 예정 2,000만', m3.received === 10_000_000 && m3.now === 0 && m3.later === 20_000_000 && m3.scheduled === 10_000_000 && m3.waiting === 10_000_000)
  // 이미 적힌 항목이 있으면 모자란 만큼만 · 이름 겹치면 번호
  const again = withContractPlan(c2, planLines({ portion: 1_000_000, method: 'upfront_rest', paidNow: 0, upfront: 0, rest: { kind: 'project_done' } }), { today: T, total: 15_000_000 })
  check('있는 항목 · 입금 기록은 그대로 · 새 줄은 잔금 2', again.fees.length === 3 && again.fees[0].receivedAt === T && again.fees[2].label === '잔금 2' && again.contract.cashAmount === 15_000_000)
  // CASE 4 — 예전 기록(조건 칸 없음)은 예전과 같은 판정
  const legacy = normalizeClientOps({ id: 'lg', companyName: '예전', status: 'active', createdAt: T, updatedAt: T, fees: [
    { id: 'a', serviceKey: null, kind: 'deposit', label: '계약금', amount: 3_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '2026-09-01', receivedAt: '2026-09-02', note: '' },
    { id: 'b', serviceKey: null, kind: 'interim', label: '중도금', amount: 2_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '2026-09-20', receivedAt: null, note: '' },
    { id: 'c', serviceKey: null, kind: 'success', label: '성공보수', amount: 5_500_000, agentFee: 1_500_000, agentName: '최영업', agentPaidAt: null, dueDate: '', receivedAt: null, note: '' },
    { id: 'd', serviceKey: null, kind: 'success', label: '성공보수 2', amount: 1_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '2026-10-10', receivedAt: null, note: '' },
  ] })
  check('CASE 4: 예전 기록은 조건 칸이 생기지 않는다(뜻 그대로)', legacy.fees.every((f) => f.conditionKind === undefined && f.conditionMetAt === undefined))
  check('CASE 4: 입금 완료는 그대로 · 날짜 지난 것만 미수금 · 날짜 없는 것은 받을 날 미정', legacy.fees.map((f) => feeStateOf(f, T)).join() === 'received,overdue,undated,scheduled')
  const lt = feeTotals(legacy.fees)
  check('CASE 4: 못 받은 돈 합계가 D-139 까지와 같다(8,500,000 · 내 몫 7,000,000) · 조건 대기 0', lt.unpaidGross === 8_500_000 && lt.unpaidNet === 7_000_000 && lt.waitingGross === 0, JSON.stringify(lt))
  check('CASE 4: 예전 기록 저장 · 다시 읽기에서 입금 · 날짜가 풀리지 않는다', JSON.stringify(normalizeClientOps(JSON.parse(JSON.stringify(legacy))).fees) === JSON.stringify(legacy.fees))
  const kept = normalizeClientOps(JSON.parse(JSON.stringify(c2)))
  check('새 조건 칸은 저장 · 다시 읽어도 남는다(모르는 조건 이름은 버림)', kept.fees[1].conditionKind === 'funding_100m' && normalizeClientOps({ id: 'x', companyName: 'x', fees: [{ ...kept.fees[1], conditionKind: '???' as never }] }).fees[0].conditionKind === undefined)
}

// D-143: 오늘 — '지금 이것부터' 대신 다가오는 마감 · 약속(날짜 있는 실제 일만, 날짜 순)
{
  const T = '2026-10-02'
  const base = normalizeClientOps({ id: 'ag1', companyName: '다가옴', nextAction: '2차 미팅', nextActionDueDate: '2026-10-08', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z' })
  const withTools = withToolResult(base, {
    toolKey: 'employment',
    title: '명부',
    verdict: 'candidates',
    verdictLabel: '',
    summary: '',
    data: null,
    deadlines: [
      { date: '2026-10-05', title: '청년도약 참여신청 — 급함', note: '', hard: true },
      { date: '2026-10-10', title: '1회차 신청', note: '' },
      { date: '2026-11-30', title: '먼 기한', note: '' },
    ],
  })
  const soon = normalizeClientOps({ id: 'ag2', companyName: '내일약속', nextAction: '자료 받기', nextActionDueDate: '2026-10-03', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z' })
  const schedule = [...buildClientSchedule(withTools, T), ...buildClientSchedule(soon, T)]
  const j = (id: string, due: string, done = false) => ({ id, workspaceId: null, ownerId: null, entryDate: T, entryType: 'follow_up' as const, content: `할 일 ${id}\n둘째 줄`, clientId: 'ag1', projectId: null, serviceKey: null, dueDate: due, pinned: false, completed: done, completedAt: null, createdAt: '', updatedAt: '' })
  const journal = [j('a', '2026-10-02'), j('b', '2026-10-06'), j('c', '2026-10-07', true), j('d', '2026-10-30')]
  const agenda = buildAgenda({ schedule, journal, clientNames: new Map([['ag1', '다가옴']]), prospectIds: new Set(['ag1']), today: T })
  const titles = agenda.map((a) => a.title)
  check('다가오는: 약속(10/8) · 도구 기한(10/10) · 앞으로 할 일(10/6) — 날짜 순', JSON.stringify(titles) === JSON.stringify(['할 일 b', '2차 미팅', '1회차 신청']), JSON.stringify(titles))
  check('다가오는: 위 칸에 있는 것 뺌 — 내일 약속 · 놓치면 끝나는 기한 · 오늘 할 일', !titles.some((t) => t.includes('자료 받기') || t.includes('급함') || t === '할 일 a'))
  check('다가오는: 끝낸 할 일 · 14일 넘는 것 뺌', !titles.includes('할 일 c') && !titles.includes('할 일 d') && !titles.includes('먼 기한'))
  check('다가오는: 잠재고객 약속은 미팅 준비로', agenda.find((a) => a.kind === 'next')?.href === '/sales/meeting?client=ag1')
  check('다가오는: 날짜 글자 — 내일 · D-6 · 요일', agendaWhen({ date: '2026-10-03', daysLeft: 1 }).label === '내일' && agendaWhen({ date: '2026-10-08', daysLeft: 6 }).label === 'D-6' && agendaWhen({ date: '2026-10-08', daysLeft: 6 }).date === '10/8 목')
}

// D-236: 홍보 글 '올렸어요' 한 칸은 오늘 화면 '늦음' · 다가오는 일에 안 뜬다(올리지 않은 칸만 늦음)
{
  const T = '2026-10-18'
  const base = normalizeClientOps({ id: 'pc1', companyName: '홍보올림', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z' })
  const plan = withToolResult(base, {
    toolKey: 'content',
    title: '홍보 글 한 달 계획',
    verdict: 'ready',
    verdictLabel: '',
    summary: '',
    data: null,
    deadlines: [
      { date: '2026-10-13', title: '홍보 글 올리기 · 블로그', note: '올린 글', done: true },
      { date: '2026-10-15', title: '홍보 글 올리기 · 카드뉴스', note: '안 올린 글' },
      { date: '2026-10-20', title: '홍보 글 올리기 · 블로그', note: '다음 글' },
    ],
  })
  const kept = normalizeClientOps(JSON.parse(JSON.stringify(plan)))
  const agendaOf = (r: ClientOpsRecord) => buildAgenda({ schedule: buildClientSchedule(r, T), journal: [], clientNames: new Map(), prospectIds: new Set(), today: T }).map((a) => a.detail)
  const sch = buildClientSchedule(kept, T)
  check('올림 표시(done)가 저장 · 다시 읽기에서 남고, 그 칸은 처리됨 · 안 올린 칸은 아직', kept.toolResults[0].deadlines[0].done === true && sch.find((e) => e.detail === '올린 글')?.done === true && sch.find((e) => e.detail === '안 올린 글')?.done === false)
  check("오늘 화면: 올린 칸은 '늦음' 에 없음 · 안 올린 지난 칸 · 다음 칸은 그대로", JSON.stringify(agendaOf(kept)) === JSON.stringify(['안 올린 글', '다음 글']), JSON.stringify(agendaOf(kept)))
  const posted = withToolDeadlineDone(kept, 'content', { date: '2026-10-15', title: '홍보 글 올리기 · 카드뉴스' }, true)
  check("'올렸어요' 를 누르면 그 칸도 처리됨 — 늦음에서 빠짐", JSON.stringify(agendaOf(posted)) === JSON.stringify(['다음 글']), JSON.stringify(agendaOf(posted)))
  const undone = withToolDeadlineDone(posted, 'content', { date: '2026-10-13', title: '홍보 글 올리기 · 블로그' }, false)
  check("'아직' 으로 되돌리면 다시 늦음 · 다른 모듈 · 맞는 칸이 없으면 기록 그대로", JSON.stringify(agendaOf(undone)) === JSON.stringify(['올린 글', '다음 글']) && withToolDeadlineDone(kept, 'employment', { date: '2026-10-15', title: '홍보 글 올리기 · 카드뉴스' }, true) === kept && withToolDeadlineDone(kept, 'content', { date: '2026-10-13', title: '홍보 글 올리기 · 블로그' }, true) === kept, JSON.stringify(agendaOf(undone)))
}

/* D-150: 영업 · 할 일 검토로 찾은 것 */
{
  const at = '2026-10-03T03:00:00.000Z'
  const ui150 = analyzeCretopText(cretopCompanyText, null)
  const d150 = digestCretop(ui150)
  const contracted = normalizeClientOps({ id: 'c150', companyName: '한빛정밀(주)', status: 'active' })
  const applied = applyCretopToClient(contracted, d150, { at, source: '' })
  check('크레탑: 영업 칸 없던 계약 고객에 붙여도 계약 완료 그대로(잠재고객으로 안 돌아감)', applied.record.sales?.stage === 'contracted', applied.record.sales?.stage)

  const lead = withNewProspect(normalizeClientOps({ id: 'c151', companyName: '같은줄상사', status: 'waiting' }), '소개', at)
  const draft = contractCloseDraft(lead, { today: '2026-10-03' })
  const closed = withContractClose(lead, { ...draft, lines: [{ label: '', amount: 3_000_000 }, { label: '', amount: 2_000_000 }], agentName: '', agentRatePct: null, kind: 'cash', monthlyPremium: null } as never, at)
  check('계약 완료: 이름 없는 두 줄(300만 · 200만)이 다 들어감 — 계약금 · 계약금 (2)', closed.fees.length === 2 && closed.fees.map((f) => f.label).join() === '계약금,계약금 (2)' && closed.fees.reduce((n, f) => n + (f.amount ?? 0), 0) === 5_000_000, JSON.stringify(closed.fees.map((f) => [f.label, f.amount])))
  const again = withContractClose(closed, { ...draft, lines: [{ label: '', amount: 3_000_000 }, { label: '', amount: 2_000_000 }], agentName: '', agentRatePct: null, kind: 'cash', monthlyPremium: null } as never, at)
  check('계약 완료: 다시 눌러도 두 번 안 들어감', again.fees.length === 2)

  const inq = withInboxPayload(lead, { message: '정책자금 지원금 문의', grant_query: 'r=서울&c=강남구' } as never, '2026-10-03')
  check('상담신청: 문의 글에 관심사가 있어도 지원사업 찾기 조건이 남음', inq.sales?.grantQuery === 'r=서울&c=강남구', String(inq.sales?.grantQuery))

  check('반복: 오늘(토 10/3) 시작한 매주 할 일은 오늘보다 앞서지 않음(다음 평일)', (() => {
    const ds = repeatDates('2026-10-03', 'weekly', 3, { skipOff: new Set(['2026-10-05']), notBefore: '2026-10-03' })
    return ds[0] === '2026-10-06'
  })(), JSON.stringify(repeatDates('2026-10-03', 'weekly', 3, { skipOff: new Set(['2026-10-05']), notBefore: '2026-10-03' })))
  check('반복: 평일 시작은 예전처럼(쉬는 날이면 앞 평일)', repeatDates('2026-10-07', 'weekly', 2, { skipOff: new Set(['2026-10-14']) }).join() === '2026-10-07,2026-10-13')

  const withNext = { ...lead, nextAction: '2차 미팅', nextActionDueDate: '2026-09-20' }
  const lost = withSalesStage(withNext, 'lost', at)
  check('이탈: 다음 약속을 닫고 활동 기록에 남김', lost.nextAction === '' && lost.nextActionDueDate === '' && lost.activity.some((a) => a.text.includes('다음 약속 닫음')))
  const won = withSalesStage(withNext, 'contracted', at)
  check('계약 완료: 이미 지난 다음 약속은 닫음', won.nextAction === '')
  const wonFuture = withSalesStage({ ...lead, nextAction: '계약서 서명', nextActionDueDate: '2026-10-10' }, 'contracted', at)
  check('계약 완료: 앞으로 남은 약속(계약서 서명)은 그대로', wonFuture.nextAction === '계약서 서명')
}

/* ---- D-168: 업체 고르는 칸 — 개인사업자 먼저 · 법인 가나다 ---- */
{
  check('업체 구분: 법인번호 → 법인', entityKindOf({ companyName: '하늘', corporateNumber: '110111-1234569' }) === 'corporation')
  check('업체 구분: 사업자번호 가운데 81 · 86 → 법인, 12 · 95 → 개인', entityKindOf({ companyName: 'a', businessNumber: '123-81-45678' }) === 'corporation' && entityKindOf({ companyName: 'a', businessNumber: '1238645678' }) === 'corporation' && entityKindOf({ companyName: 'a', businessNumber: '123-12-45678' }) === 'individual' && entityKindOf({ companyName: 'a', businessNumber: '123-95-45678' }) === 'individual')
  check('업체 구분(D-171): 이름의 (주) · 주식회사 → 법인, 아무것도 없으면 개인사업자', entityKindOf({ companyName: '(주)가나' }) === 'corporation' && entityKindOf({ companyName: '다라 주식회사' }) === 'corporation' && entityKindOf({ companyName: '마바상회' }) === 'individual')
  const list = [
    { id: '1', companyName: '하나정밀(주)' },
    { id: '2', companyName: '나무식당', businessNumber: '123-45-67890' },
    { id: '3', companyName: '㈜가람' },
    { id: '4', companyName: '마바상회' },
    { id: '5', companyName: '가게하나', businessNumber: '123-01-67890' },
  ]
  check('정렬: 개인사업자(가나다) → 법인(가나다 · ㈜ 앞말 빼고)', orderForPicker(list).map((c) => c.id).join() === '5,2,4,3,1', orderForPicker(list).map((c) => c.companyName).join())
  check('묶음(D-171): 개인사업자 3 · 법인 2 — 구분 모름 없음', pickerGroups(list).map((g) => `${g.label}${g.items.length}`).join() === '개인사업자3,법인2')
}


// D-169: 출시 예정 — 결과물이 나오는 컨설팅 상품을 가나다 순으로 · 내용은 상품표 그대로
{
  const kids = MODULES.filter((m) => m.parent === 'cat-upcoming')
  const names = kids.map((m) => m.label)
  check('출시 예정: 15가지 · 가나다 순', kids.length === 15 && names.join() === [...names].sort((a, b) => a.localeCompare(b, 'ko')).join(), names.join())
  check('출시 예정: 상품표에 모두 있다(기간 · 설명을 거기서 읽는다)', UPCOMING_PRODUCTS.every((p) => DEFAULT_PACKAGES.some((x) => x.name === p.pkgName)), UPCOMING_PRODUCTS.filter((p) => !DEFAULT_PACKAGES.some((x) => x.name === p.pkgName)).map((p) => p.pkgName).join())
  check('출시 예정: 이미 모듈이 있는 것 · 검토만 하는 것은 없다', !names.some((n) => /정책자금|고용|지원사업|연구소|벤처|메인비즈|ISO|신용등급|리파이낸싱|주주간|스마트공장/.test(n)), names.join())
  check('출시 예정: 주소 /upcoming/{key}', kids.every((m) => m.path.startsWith('/upcoming/')))
}

/* ---- D-171: 클로징 차수 · 직접 만든 업무 항목은 작업공간마다 ---- */
{
  const base = normalizeClientOps({ id: 'cls', workspaceId: null, companyName: '클로징상사', status: 'waiting', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z', sales: { stage: 'closing', source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: '2026-10-01T00:00:00Z' } })
  check('클로징 차수: 고르지 않으면 3차 · 이름 "3차 클로징"', closingRoundOf(base) === 3 && salesStageLabelOf(base) === '3차 클로징')
  const four = withClosingRound(base, 4, '2026-10-02T00:00:00Z')
  check('클로징 차수: 4차로 고르면 "4차 클로징" · 활동 기록 한 줄 · 단계는 그대로 closing', closingRoundOf(four) === 4 && salesStageLabelOf(four) === '4차 클로징' && four.sales?.stage === 'closing' && four.activity.some((a) => a.text.includes('클로징 차수 — 4차')))
  check('클로징 차수: 범위 밖 값은 3 ~ 5 안으로', closingRoundOf(withClosingRound(base, 9)) === 5 && closingRoundOf(withClosingRound(base, 1)) === 3 && closingRoundOf({ sales: { ...base.sales!, closingRound: 7 } }) === 3)
  check('클로징 차수: 클로징이 아닌 단계는 원래 이름', salesStageLabelOf({ ...base, sales: { ...base.sales!, stage: 'm2', closingRound: 5 } }) === '2차 미팅')
  const a = { reaction: '긍정', issues: [], hesitant: [], nextDocs: [], kakao: '' } as unknown as Parameters<typeof withMeetingNote>[1]['analysis']
  const m5 = withMeetingNote(four, { round: 3, roundNo: 5, text: '조건 정리', analysis: a }, '2026-10-03T00:00:00Z')
  check('미팅 기록: 클로징 미팅을 5차로 남기면 기록 · 활동에 5차', m5.sales?.meetings?.[0]?.roundNo === 5 && m5.activity.some((x) => x.text.startsWith('5차 미팅 기록')))
  const m2 = withMeetingNote(four, { round: 2, roundNo: 2, text: 'x', analysis: a })
  const back = normalizeClientOps(JSON.parse(JSON.stringify(m5)))
  check('클로징 차수 · 미팅 5차: 저장 → 다시 읽기에서 살아남는다', back.sales?.closingRound === 4 && back.sales?.meetings?.[0]?.roundNo === 5)
  check('미팅 기록: 1 · 2차는 차수 덧붙이지 않음', m2.sales?.meetings?.[0]?.roundNo === undefined && m2.activity.some((x) => x.text.startsWith('2차 미팅 기록')))

  // 대표가 만든 항목(세무기장)이 다른 작업공간(팀장 화면)으로 넘어가지 않는다
  ensureCustomServiceCatalog('ws-owner')
  registerCustomServices([{ ...BUILTIN_SERVICES[0], key: 'custom_tax', label: '세무기장', shortLabel: '세무기장', order: 101 }])
  check('업무 항목: 대표 작업공간에서는 세무기장이 보인다', SERVICES.some((x) => x.label === '세무기장'))
  ensureCustomServiceCatalog('ws-pilot')
  check('업무 항목(D-171): 작업공간이 바뀌는 순간 기본 6종만 — 앞 사람 항목 남지 않음', SERVICES.length === BUILTIN_SERVICES.length && !SERVICES.some((x) => x.label === '세무기장'))
  ensureCustomServiceCatalog('ws-pilot')
  check('업무 항목: 같은 작업공간이면 다시 비우지 않는다', SERVICES.length === BUILTIN_SERVICES.length)
  registerCustomServices([])

  // D-188: 팀장 화면은 기본 6종을 화면에서 뺀다 — 업체 기록 안의 값은 그대로
  const pkgItem = { ...BUILTIN_SERVICES[0], key: 'custom_lab', label: '기업부설연구소 설립', shortLabel: '연구소 설립', order: 101 }
  setBuiltinServicesHidden(true)
  registerCustomServices([pkgItem])
  check('D-188 팀장 화면: 기본 6종 빠지고 상품표에서 고른 항목만', builtinServicesHidden() && SERVICES.length === 1 && SERVICES[0].key === 'custom_lab')
  const pilotRec = normalizeClientOps({ id: 'p1', companyName: '팀장업체', services: { policyFund: { status: 'in_progress', dueDate: '2026-11-01', nextStep: '', note: '서류 받는 중', startedAt: null, completedAt: null, waitingSince: null } } as never })
  check('D-188 팀장 화면에서 읽어도 기본 6종 칸은 업체 기록에 그대로(저장해도 안 사라짐)', BUILTIN_SERVICES.every((b) => pilotRec.services[b.key] !== undefined) && pilotRec.services.policyFund.note === '서류 받는 중' && pilotRec.services.custom_lab !== undefined)
  const again = normalizeClientOps(JSON.parse(JSON.stringify(pilotRec)))
  check('D-188 저장 → 다시 읽기: 정책자금 진행 기록 그대로', again.services.policyFund.status === 'in_progress' && again.services.policyFund.dueDate === '2026-11-01')
  noteBuiltinServiceUse([pilotRec])
  check('D-188 적어 둔 기록이 있는 기본 항목(정책자금)은 다시 보인다 · 나머지 5종은 숨김', SERVICES.some((x) => x.key === 'policyFund') && SERVICES.filter((x) => BUILTIN_SERVICES.some((b) => b.key === x.key)).length === 1)
  check('D-188 "해당 없음" 만 고른 칸 · 빈 칸은 기록으로 보지 않음', !isServiceTouched({ status: 'not_applicable' }) && !isServiceTouched({ status: 'not_started', note: ' ' }) && isServiceTouched({ status: 'not_started', note: '메모' }) && isServiceTouched({ status: 'done' }))
  check('D-188 계약 완료 "시작할 업무": 상품 이름(패키지 뗀 것)이 같은 팀장 항목을 고른다 · 숨긴 기본 항목은 안 고름', JSON.stringify(servicesForProducts(['기업부설연구소 설립 패키지', '특허/상표/디자인권 검토'])) === JSON.stringify(['custom_lab']))
  clearBuiltinServiceUse()
  check('D-188 작업공간이 바뀌면 기록 있는 기본 항목도 새로 센다', !SERVICES.some((x) => x.key === 'policyFund'))
  setBuiltinServicesHidden(false)
  check('D-188 대표 화면: 기본 6종 그대로 + 내 항목', BUILTIN_SERVICES.every((b) => SERVICES.some((x) => x.key === b.key)) && SERVICES.some((x) => x.key === 'custom_lab'))
  check('D-188 대표 화면 계약 완료: 예전처럼 이름으로 기본 항목(특허) + 같은 이름 내 항목', JSON.stringify(servicesForProducts(['기업부설연구소 설립 패키지', '특허/상표/디자인권 검토']).sort()) === JSON.stringify(['custom_lab', 'patent'].sort()))
  registerCustomServices([])
}

// D-210 — 영업 단계 머문 날은 달력 날짜 · 계약한 업체는 영업 화면에서 계약 전으로 안 옮김 · 이름 찾기 · 가나다 순
{
  const prevTz = process.env.TZ
  process.env.TZ = 'Asia/Seoul'
  // 어제(10/15) 밤 11시에 옮긴 것 — 오늘(10/16) 아침 9시
  const moved = { sales: { movedAt: '2026-10-15T14:00:00.000Z' } } as never
  check('D210 영업 단계: 어제 밤에 옮긴 것은 오늘 아침 "1일째"(오늘 옮김 아님)', daysInStage(moved, new Date('2026-10-16T00:00:00.000Z')) === 1, String(daysInStage(moved, new Date('2026-10-16T00:00:00.000Z'))))
  check('D210 영업 단계: 같은 날은 0', daysInStage(moved, new Date('2026-10-15T14:30:00.000Z')) === 0)
  if (prevTz === undefined) delete process.env.TZ
  else process.env.TZ = prevTz

  const signed = normalizeClientOps({ id: 'd210s', companyName: '계약상사', status: 'active' } as never)
  const pre = normalizeClientOps({ id: 'd210p', companyName: '잠재상사', status: 'waiting' } as never)
  check('D210 계약한 업체: 계약 전 단계(클로징 · 이탈)로는 막힘 · 계약 완료는 그대로', salesMoveBlocked(signed, 'closing') !== null && salesMoveBlocked(signed, 'lost') !== null && salesMoveBlocked(signed, 'contracted') === null)
  check('D210 계약 전 업체는 어디로든', salesMoveBlocked(pre, 'closing') === null && salesMoveBlocked(pre, 'lost') === null)

  const ga = normalizeClientOps({ id: 'g1', companyName: '주식회사 가나 테크' } as never)
  check('D210 찾기: (주)가나테크 → 주식회사 가나 테크', matchesClientSearch(ga, '(주)가나테크') && matchesClientSearch(ga, '가나테크') && matchesClientSearch(ga, '㈜가나'))
  check('D210 찾기: 다른 이름은 안 맞음', !matchesClientSearch(ga, '다라테크'))
  const names = ['', '(주)마바', '가나다', '주식회사 다라', '㈜나라']
  const sorted = [...names].sort(compareCompanyName)
  check('D210 가나다 순: (주) · 주식회사 빼고 · 빈 이름은 맨 뒤', JSON.stringify(sorted) === JSON.stringify(['가나다', '㈜나라', '주식회사 다라', '(주)마바', '']), JSON.stringify(sorted))
  check('D210 compactName', compactName('(주) 가나 테크') === '가나테크' && compactName('주식회사가나') === '가나')
}
// D-213: 영업자 정산 · 수수료 · 상품표 — 점검에서 찾은 돈 버그
{
  const at = '2026-10-16T03:00:00.000Z'
  const lead = withSalesInfo(withNewProspect(normalizeClientOps({ id: 'c_add', companyName: '추가상사', status: 'waiting' }), '소개', at), { referrer: '김영업' }, at)
  // 2) 추가 계약 — 이미 계약한 상품은 빼고, 계약 현금 금액은 더한다
  const first = withContractClose(lead, { ...contractCloseDraft(lead, { today: '2026-10-16', products: [{ name: 'A 패키지', fee: 300 }, { name: 'B 패키지', fee: 300 }] }), agentName: '', agentRatePct: null }, at)
  check('D-213 첫 계약: 수금 2줄 · 계약 현금 600만', first.fees.length === 2 && first.contract.cashAmount === 6_000_000)
  const addOn = contractCloseDraft(first, { today: '2026-10-20', products: [{ name: 'A 패키지', fee: 300 }, { name: 'B 패키지', fee: 300 }, { name: 'C 패키지', fee: 200 }] })
  check('D-213 추가 계약 초안: 이미 계약한 A · B 는 빼고 C 만 · 뺀 이름 알림', addOn.lines.length === 1 && addOn.lines[0].label === 'C 패키지' && JSON.stringify(addOn.skipped) === JSON.stringify(['A 패키지', 'B 패키지']), JSON.stringify(addOn))
  const after = withContractClose(first, { ...addOn, agentName: '', agentRatePct: null }, '2026-10-20T03:00:00.000Z')
  check('D-213 추가 계약: 수금 3줄(두 번 안 잡힘) · 계약 현금 600만 + 200만 = 800만', after.fees.length === 3 && after.contract.cashAmount === 8_000_000 && contractGap(after) === null, JSON.stringify({ n: after.fees.length, cash: after.contract.cashAmount }))
  const boardFirst = withContractClose(withProposal(lead, { packages: ['A 패키지', 'B 패키지'], feeManwon: 600, status: '계약 예정', monthly: null }, at), { ...contractCloseDraft(withProposal(lead, { packages: ['A 패키지', 'B 패키지'], feeManwon: 600, status: '계약 예정', monthly: null }, at), { today: '2026-10-16' }), agentName: '', agentRatePct: null }, at)
  check('D-213 보드에서 계약금 한 줄로 계약한 제안 상품도 이미 계약한 것으로', contractedNamesOf(boardFirst).has('A 패키지') && contractCloseDraft(boardFirst, { today: '2026-10-20', products: [{ name: 'A 패키지', fee: 300 }] }).lines.length === 0)
  // 3) 보관한 업체도 고객이 입금했는데 영업자에게 안 준 몫은 정산에 남는다
  const fee = (id: string, receivedAt: string | null, agentPaidAt: string | null) => ({ id, label: '계약금', amount: 10_000_000, agentFee: 1_000_000, agentName: '김영업', receivedAt, agentPaidAt })
  const rows = agentLedger([{ id: 'z', companyName: '끝난업체', archivedAt: '2026-10-11T00:00:00.000Z', fees: [fee('z1', '2026-10-10', null), fee('z2', null, null), fee('z3', '2026-09-01', '2026-09-05')] }])
  check('D-213 정산: 보관한 업체의 줄 돈 100만은 남고(보관 표시) · 입금 전 · 이미 준 것은 빠짐', rows.length === 1 && rows[0].payable === 1_000_000 && rows[0].items.length === 1 && rows[0].items[0].archived === true && agentLedgerTotals(rows).payable === 1_000_000, JSON.stringify(rows))
}
/* ---------------- D-235 경로 줄 ---------------- */
{
  const names: Record<string, string> = { c1: '(주)샤인디자인', c2: '한솔정밀(주)' }
  const cr = (pathname: string, search = '', extra: Partial<Parameters<typeof routeCrumbs>[0]> = {}) => routeCrumbs({ pathname, search, clientName: (id) => names[id] ?? null, ...extra })
  const lab = (list: { label: string }[]) => list.map((c) => c.label).join(' › ')
  const detail = cr('/ops/clients/c1', '?tab=smart')
  check('D-235 경로 줄: 업체 화면 — 고객 관리 › 업체 이름 › 탭(맞춤 추천) · 앞 칸은 누를 곳 · 마지막은 지금 자리', lab(detail) === '고객 관리 › (주)샤인디자인 › 맞춤 추천' && detail[0].to === '/ops/clients' && detail[1].to === '/ops/clients/c1' && !detail[2].to, lab(detail))
  check('D-235 경로 줄: 탭이 없으면 개요 · 영업에서 왔으면 영업 관리부터 · 이름 모르면 업체', lab(cr('/ops/clients/c1')) === '고객 관리 › (주)샤인디자인 › 개요' && lab(cr('/ops/clients/c1', '?tab=docs', { fromSales: true })) === '영업 관리 › (주)샤인디자인 › 서류' && lab(cr('/ops/clients/zz')) === '고객 관리 › 업체 › 개요')
  const emp = cr('/tools/employment/diagnosis', '?client=c1', { lastClientTab: { clientId: 'c1', tab: 'smart' } })
  check('D-235 경로 줄: 업체로 연 모듈 — 고객 관리 › 업체 › 맞춤 추천(마지막 탭) › 고용지원금 관리 › 채용 진단 · 탭 칸은 그 탭 주소', lab(emp) === '고객 관리 › (주)샤인디자인 › 맞춤 추천 › 고용지원금 관리 › 채용 진단' && emp[2].to === '/ops/clients/c1?tab=smart' && emp[3].to === '/tools/employment?client=c1', lab(emp))
  check('D-235 경로 줄: 모듈 입구가 없는 탭(업무 일기 · 수금)에서 왔으면 가운데 칸 없이 업체 › 모듈', !lab(cr('/tools/employment/roster', '?client=c1', { lastClientTab: { clientId: 'c1', tab: 'journal' } })).includes('업무 일기') && lab(cr('/tools/employment', '?client=c1', { lastClientTab: { clientId: 'c1', tab: 'work' } })).includes('› 업무 ›'), lab(cr('/tools/employment/roster', '?client=c1', { lastClientTab: { clientId: 'c1', tab: 'journal' } })))
  check('D-235 경로 줄: 다른 업체 탭 기억은 쓰지 않음 · 화면 없는 모듈 첫 화면', lab(cr('/tools/policy-funding', '?client=c1', { lastClientTab: { clientId: 'c2', tab: 'smart' } })) === '고객 관리 › (주)샤인디자인 › ' + (TOOLS.find((t) => t.key === 'policy-funding')?.label ?? ''), lab(cr('/tools/policy-funding', '?client=c1')))
  const mk = cr('/tools/content/build', '?client=c2', { extras: [{ label: '짧은 영상 대본' }] })
  check('D-235 경로 줄: 마케팅 — 영업 › 마케팅 · 브랜딩 › 홍보 글 만들기 › 업체 › 글 종류(화면이 붙인 꼬리)', lab(mk) === '영업 › 마케팅 · 브랜딩 › 블로그 · 플레이스 홍보 글 만들기 › 한솔정밀(주) › 짧은 영상 대본' && mk[1].to === '/marketing' && mk[2].to === '/tools/content', lab(mk))
  // D-560 목차가 유튜브(만들기) · 남의 인기 영상 · 내 콘텐츠(살펴보기)로 — 가운데 칸은 화면이 정한다('유튜브 › 유튜브' 겹침 0)
  check('D-235 · D-507 · D-560 경로 줄: 유튜브 한 칸 · 남의 인기 영상 › 참고 채널 · 홈페이지', lab(cr('/marketing/youtube', '', { extras: [{ label: '유튜브' }] })) === '영업 › 마케팅 · 브랜딩 › 유튜브' && lab(cr('/marketing', '?view=channels', { extras: [{ label: '남의 인기 영상', to: '/marketing?view=top' }, { label: '참고 채널' }] })) === '영업 › 마케팅 · 브랜딩 › 남의 인기 영상 › 참고 채널' && lab(cr('/tools/homepage')) === '영업 › 마케팅 · 브랜딩 › 홈페이지 만들기', [lab(cr('/marketing/youtube', '', { extras: [{ label: '유튜브' }] })), lab(cr('/tools/homepage'))])
  check('D-235 경로 줄: 오늘은 없음 · 일정 = 오늘 › 일정 · 고객 관리 목록 = 고객 › 없이 한 칸이라 없음', cr('/').length === 0 && lab(cr('/ops/calendar')) === '오늘 › 일정' && cr('/ops/clients').length === 0, [lab(cr('/ops/calendar')), lab(cr('/ops/clients'))])
  check('D-235 경로 줄: 영업 탭 — 영업 › 영업 관리 › 미팅 준비', lab(cr('/sales/meeting')) === '영업 › 영업 관리 › 미팅 준비', lab(cr('/sales/meeting')))
  const toolNoClient = cr('/tools/employment/diagnosis')
  check('D-235 경로 줄: 업체 없이 연 모듈 — 분야 › 모듈 › 화면(분야 칸은 모듈 묶음 주소)', toolNoClient.length >= 2 && toolNoClient[toolNoClient.length - 1].label === '채용 진단' && toolNoClient.some((c) => c.label === '고용지원금 관리'), lab(toolNoClient))
  // 모든 메뉴 주소에서 경로 줄이 깨지지 않는다(빈 칸 · 같은 이름 연달아 · 마지막 칸에 갈 곳 없음)
  const bad: string[] = []
  for (const m of [...MODULES.filter((x) => x.enabled), ...TOOLS.filter((t) => t.path).map((t) => ({ path: t.path as string }))]) {
    for (const search of ['', '?client=c1']) {
      const list = cr(m.path, search)
      if (list.some((c) => !c.label.trim()) || list.some((c, i) => i > 0 && list[i - 1].label === c.label) || (list.length && list[list.length - 1].to)) bad.push(`${m.path}${search}: ${lab(list)}`)
    }
  }
  check(`D-235 경로 줄: 메뉴 · 모듈 주소 전부(업체 있음/없음) — 빈 칸 · 같은 이름 연달아 · 마지막 칸 링크 0`, bad.length === 0, bad.slice(0, 5))
}

/* ---------------- D-235 일 순서(단계 안내 줄) ---------------- */
{
  const tabKeys = CLIENT_DETAIL_TABS.map((t) => t.key as string)
  const c2 = flowPosition(CLIENT_FLOW, 'overview')
  check('D-235 일 순서: 업체 — 서류 → 회사 정보 → 맞춤 추천 → 업무 → 고객에게 보내기 → 수금 · 회사 정보는 2/6 · 앞뒤 단계', CLIENT_FLOW.steps.map((x) => x.key).join(',') === 'docs,overview,smart,work,portal,fees' && c2.index === 1 && c2.prev?.key === 'docs' && c2.next?.key === 'smart' && c2.flow.steps.length === 6, c2)
  check('D-235 일 순서: 업체 순서 · 순서 밖 탭은 모두 실제 탭 · 탭마다 순서 또는 설명이 있다', [...CLIENT_FLOW.steps.map((x) => x.key), ...Object.keys(CLIENT_FLOW.aside ?? {})].every((k) => tabKeys.includes(k)) && tabKeys.every((k) => flowPosition(CLIENT_FLOW, k).here !== null), tabKeys.filter((k) => !flowPosition(CLIENT_FLOW, k).here))
  const pilotPos = flowPosition(CLIENT_FLOW, 'work', (k) => k !== 'portal')
  check('D-235 일 순서: 팀장 화면(고객 플랫폼 없음) — 5단계 · 업무 다음은 수금', pilotPos.flow.steps.length === 5 && pilotPos.next?.key === 'fees' && pilotPos.index === 3, pilotPos)
  const j = flowPosition(CLIENT_FLOW, 'journal')
  check('D-235 일 순서: 업무 일기는 순서 밖 — 번호 없이 언제 여는지만', j.index === -1 && !j.prev && !j.next && !!j.here?.why.includes('고객에게는 보이지 않아요'), j)
  // 모듈 순서 — 모든 단계 · 순서 밖 화면 키가 그 모듈 목차에 실제로 있다(이름이 바뀌면 여기서 걸린다)
  const flowBad: string[] = []
  for (const [key, f] of Object.entries(TOOL_FLOWS)) {
    const tool = TOOLS.find((t) => t.key === key)
    const secs = (tool?.sections ?? []).map((x) => x.key)
    if (!tool) flowBad.push(`${key}: 도구 없음`)
    for (const k of [...f.steps.map((x) => x.key), ...Object.keys(f.aside ?? {})]) if (!secs.includes(k)) flowBad.push(`${key}/${k}`)
    for (const st of f.steps) if (!st.why.trim() || st.why.length > 90 || /AI/.test(st.why)) flowBad.push(`${key}/${st.key}: 설명`)
  }
  check('D-235 일 순서: 모듈 순서 키 = 목차 화면 · 설명 있음(90자 안 · 규칙 계산을 AI 라 부르지 않음)', flowBad.length === 0, flowBad)
  const emp = flowPosition(TOOL_FLOWS.employment, 'roster')
  check('D-235 일 순서: 고용지원금 — 명부 진단은 2/5 · 이전 채용 진단 · 다음 회차 일정 · 한눈에 보기는 순서 밖 설명', emp.index === 1 && emp.prev?.key === 'diagnosis' && emp.next?.key === 'schedule' && flowPosition(TOOL_FLOWS.employment, 'dashboard').index === -1 && !!flowPosition(TOOL_FLOWS.employment, 'dashboard').here, emp)
}

// D-309 '+' 로 만든 사업자등록번호 칸 — 기본 칸 이름 알아보기 · 번호 칸처럼 조각 복사 · 숫자만 · 기본 칸으로 옮기기
{
  check('D-309 칸 이름 → 기본 칸: 사업자등록번호 · 사업자 번호 · 사업자등록증 · 법인번호 · 대표번호 · 이메일 · 주소', builtinForLabel('사업자등록번호') === 'businessNumber' && builtinForLabel('사업자 번호') === 'businessNumber' && builtinForLabel('사업자등록증') === 'businessNumber' && builtinForLabel('법인번호') === 'corporateNumber' && builtinForLabel('대표번호') === 'companyPhone' && builtinForLabel('이메일') === 'contactEmail' && builtinForLabel('사업장 주소') === 'businessAddress')
  check('D-309 기본 칸이 아닌 이름은 그대로 새 칸(공장 등록번호 · 세무사 연락처)', builtinForLabel('공장 등록번호') === null && builtinForLabel('세무사 연락처') === null)
  check('D-309 번호 종류: 이름(사업자 · 법인 · 전화) → 값 모양(3-2-5 · 휴대폰) · 주민번호 모양은 번호로 안 봄', numberKindForCustom('사업자등록번호', '1248100998') === 'business' && numberKindForCustom('법인번호', '1101111234567') === 'corporate' && numberKindForCustom('세무사 연락처', '010-1234-5678') === 'phone' && numberKindForCustom('메모', '124-81-00998') === 'business' && numberKindForCustom('메모', '900101-1234567') === undefined)
  let rec = normalizeClientOps({ id: 'bz309', companyName: '번호테스트', businessNumber: '' } as never)
  rec = withCustomField(rec, { group: 'identity', label: '사업자등록번호', value: '1248100998' })
  const f = profileFields(rec, TODAY).find((x) => x.custom)!
  check('D-309 직접 만든 사업자등록번호 칸: 하이픈 모양 · 번호 종류(조각 복사 · 숫자만) · 기본 칸이 비어 기본 칸으로 옮기기', f.value === '124-81-00998' && f.numberKind === 'business' && f.moveTo === 'businessNumber', JSON.stringify(f))
  const filled = normalizeClientOps({ ...rec, businessNumber: '313-81-12508' } as never)
  check('D-309 기본 칸에 이미 번호가 있으면 옮기기 단추 없음(두 번째 번호일 수 있다)', !profileFields(filled, TODAY).find((x) => x.custom)!.moveTo)
  const plain = withCustomField(normalizeClientOps({ id: 'bz309b', companyName: 'x' } as never), { group: 'identity', label: '공장 등록번호', value: '4512-2026' })
  check('D-309 번호가 아닌 직접 만든 칸은 예전 그대로(번호 종류 없음 · 옮기기 없음)', !profileFields(plain, TODAY).find((x) => x.custom)!.numberKind && !profileFields(plain, TODAY).find((x) => x.custom)!.moveTo)
}

// D-976 고객 문의 → 답변 → 상담신청함 카드가 같이 닫힘(연습 모드 저장소 — 브라우저가 없으면 메모리)
{
  const ws = null
  const a1 = await createLink(ws, { operationsClientId: 'c-ask-976', profileId: 'demo-profile:a1@ask976.test', profileEmail: 'a1@ask976.test' })
  const a2 = await createLink(ws, { operationsClientId: 'c-ask-976', profileId: 'demo-profile:a2@ask976.test', profileEmail: 'a2@ask976.test' })
  const q1 = seedDemoRequest(a1.id, ws)
  const q2 = seedDemoRequest(a2.id, ws)
  const cardOf = async (rid: string) => (await listEvents(ws)).find((e) => requestIdOfEvent(e) === rid)
  const c1 = await cardOf(q1.id)
  check('D-976 문의 카드 → 문의 id(고객 문의에서 온 카드만) · 답변 칸 주소', !!c1 && requestIdOfEvent(c1) === q1.id && c1.operationsClientId === 'c-ask-976' &&
    requestIdOfEvent(ev({ id: 'x', eventType: 'customer_request_created' })) === '' && requestIdOfEvent({ eventType: 'document_uploaded', sourceType: 'portal_request', sourceId: 'z' }) === '' &&
    requestAnswerPath('c 1', 'q/1') === '/ops/clients/c%201?tab=portal&req=q%2F1')
  const open0 = (await listOpenRequests(ws)).filter((r) => r.id === q1.id || r.id === q2.id)
  const both = await listRequestsForLinks(ws, [a1.id, a2.id])
  check('D-976 답 안 한 문의 2건 · 두 계정 것을 같이 읽음(첫 계정 것만 읽지 않음) · 연결이 없으면 빈 목록', open0.length === 2 && both.filter((r) => r.id === q1.id || r.id === q2.id).length === 2 && (await listRequestsForLinks(ws, [])).length === 0)
  await answerRequest(q1, '다음 주 화요일에 서류 검토 결과를 드릴게요.', 'answered')
  const n1 = await closeRequestEvents(ws, q1.id)
  const n1b = await closeRequestEvents(ws, q1.id)
  const c1b = await cardOf(q1.id)
  const c2 = await cardOf(q2.id)
  check('D-976 답하면 그 문의 카드만 닫힘(1장) · 다시 불러도 0 · 다른 문의 카드는 그대로 열림', n1 === 1 && n1b === 0 && !!c1b && !isOpenEvent(c1b) && c1b.status === 'resolved' && !!c1b.handledAt && !!c2 && isOpenEvent(c2), JSON.stringify({ n1, n1b, s1: c1b?.status, s2: c2?.status }))
  check('D-976 답한 문의는 답 안 한 목록에서 빠짐', (await listOpenRequests(ws)).every((r) => r.id !== q1.id) && (await listOpenRequests(ws)).some((r) => r.id === q2.id))
  const r2 = await resolveRequestById(ws, q2.id)
  const r2b = await resolveRequestById(ws, q2.id)
  check('D-976 답변 없이 완료 = 그 문의가 해결로(답변 글 없음 · 해결한 때) · 두 번 불러도 같은 때 · 없는 id 는 null', r2?.status === 'resolved' && r2.answer === '' && !!r2.resolvedAt && r2b?.resolvedAt === r2.resolvedAt && (await resolveRequestById(ws, 'no-such')) === null && (await resolveRequestById(ws, '')) === null,
    JSON.stringify(r2))
  const q3 = seedDemoRequest(a1.id, ws)
  const among = await openRequestIdsAmong(ws, [q1.id, q2.id, q3.id, 'no-such', ''])
  check('D-976 문의 id 로 바로 묻기 — 답했거나 닫은 문의 · 없는 id 는 빠지고 아직 답 없는 것만 · 빈 목록은 빈 답', [...among].join() === q3.id && (await openRequestIdsAmong(ws, [])).size === 0, [...among])
  const q3a = await answerRequest(q3, '이미 드린 답변', 'answered')
  const q3b = await resolveRequestById(ws, q3.id)
  check('D-976 답변 없이 완료는 이미 답한 문의를 건드리지 않음 — 답변 글 · 상태(답변함) · 답한 때 그대로(다른 기기에서 그 사이 단 답을 덮지 않는다)', q3b?.status === 'answered' && q3b.answer === '이미 드린 답변' && q3b.answeredAt === q3a.answeredAt && q3b.resolvedAt === null, JSON.stringify(q3b))
  // D-977 고객이 올린 서류 → 확인 → 상담신청함 카드가 같이 닫힘
  const d1 = await requestDocument(ws, { linkId: a1.id, operationsClientId: 'c-ask-976', documentType: 'businessRegistration', title: '사업자등록증' })
  const d2 = await requestDocument(ws, { linkId: a2.id, operationsClientId: 'c-ask-976', documentType: 'other', title: '재무제표' })
  const pend0 = (await listPendingDocuments(ws)).filter((d) => d.id === d1.id || d.id === d2.id)
  seedDemoUpload(d1)
  seedDemoUpload(d2)
  const docCard = async (id: string) => (await listEvents(ws)).find((e) => documentIdOfEvent(e) === id)
  const dc1 = await docCard(d1.id)
  check('D-977 서류 카드 → 서류 id(올린 서류 카드만 · 올린 때가 붙은 source_id 에서 앞부분) · 확인할 곳 주소',
    !!dc1 && documentIdOfEvent(dc1) === d1.id && isOpenEvent(dc1) && documentIdOfEvent({ eventType: 'document_uploaded', sourceType: 'portal_document', sourceId: 'abc-1:2026-12-17 00:30:00+00' }) === 'abc-1' &&
    documentIdOfEvent({ eventType: 'customer_request_created', sourceType: 'portal_document', sourceId: 'abc:1' }) === '' && documentIdOfEvent(ev({ id: 'x', eventType: 'document_uploaded' })) === '' && requestIdOfEvent(dc1) === '' &&
    documentReviewPath('c 1', 'd/1') === '/ops/clients/c%201?tab=portal&pdoc=d%2F1')
  const unrev = await unreviewedDocumentIdsAmong(ws, [d1.id, d2.id, 'no-such', ''])
  const bothDocs = await listDocumentsForLinks(ws, [a1.id, a2.id])
  check('D-977 요청함 2건 → 올리면 확인 전 2건 · 두 계정 것을 같이 읽음 · 빈 목록은 빈 답', pend0.length === 2 && pend0.every((d) => d.status === 'requested') && [...unrev].sort().join() === [d1.id, d2.id].sort().join() &&
    bothDocs.filter((d) => d.id === d1.id || d.id === d2.id).length === 2 && (await listDocumentsForLinks(ws, [])).length === 0 && (await unreviewedDocumentIdsAmong(ws, [])).size === 0)
  const up1 = (await listDocumentsForLinks(ws, [a1.id])).find((d) => d.id === d1.id)!
  await reviewDocument(up1, 'verified')
  const nd1 = await closeDocumentEvents(ws, d1.id)
  const nd1b = await closeDocumentEvents(ws, d1.id)
  const dc1b = await docCard(d1.id)
  const dc2 = await docCard(d2.id)
  check('D-977 확인 완료하면 그 서류 카드만 닫힘(1장) · 다시 불러도 0 · 다른 서류 카드는 그대로 열림 · 확인 전 목록에서 빠짐', nd1 === 1 && nd1b === 0 && dc1b?.status === 'resolved' && !!dc2 && isOpenEvent(dc2) &&
    [...(await unreviewedDocumentIdsAmong(ws, [d1.id, d2.id]))].join() === d2.id && (await listPendingDocuments(ws)).every((d) => d.id !== d1.id), JSON.stringify({ nd1, nd1b, s1: dc1b?.status, s2: dc2?.status }))
  const up2 = (await listDocumentsForLinks(ws, [a2.id])).find((d) => d.id === d2.id)!
  await reviewDocument(up2, 'rejected')
  await closeDocumentEvents(ws, d2.id)
  const pend2 = (await listPendingDocuments(ws)).find((d) => d.id === d2.id)
  check('D-977 다시 요청해도 그 카드가 닫히고 · 서류는 다시 요청함으로 남아 기다리는 목록에', (await docCard(d2.id))?.status === 'resolved' && pend2?.status === 'rejected')
  // 다시 요청한 서류를 고객이 다시 올리면 새 카드가 온다 — 예전에 안 닫힌 카드가 남아 있어도 확인하면 그 서류의 카드가 모두 닫힌다
  // 올린 때(밀리초)가 앞 올림과 같으면 '그 사이 바뀜' 을 가를 수 없다 — 시험이 같은 밀리초에 두 번 올리지 않게 잠깐 쉰다
  await new Promise((r) => setTimeout(r, 5))
  const again = seedDemoUpload(pend2!)
  const oldCard = (await listEvents(ws)).find((e) => documentIdOfEvent(e) === d2.id && e.status === 'resolved')!
  await updateEvent(oldCard, { status: 'in_progress' })
  const openCards = (await listEvents(ws)).filter((e) => documentIdOfEvent(e) === d2.id && isOpenEvent(e))
  // 오래 열어 둔 화면(앞서 본 올림)에서 누르면 — 그 사이 새로 올린 파일을 '확인 완료' 로 만들지 않는다
  const stale = await reviewDocument(up2, 'verified').then(() => 'done', (e: unknown) => (e instanceof Error ? e.message : ''))
  const afterStale = (await listDocumentsForLinks(ws, [a2.id])).find((d) => d.id === d2.id)
  check('D-977 다시 올리면 새 카드(카드 2장 열림) · 앞서 본 올림으로 누르면 막힘(그 사이 바뀜 — 서류 · 카드 그대로) · 이미 확인한 서류를 또 눌러도 막힘',
    openCards.length === 2 && new Set(openCards.map((e) => e.sourceId)).size === 2 && stale === DOC_CHANGED && afterStale?.status === 'uploaded' && afterStale.uploadedAt === again.uploadedAt &&
    (await reviewDocument(up1, 'rejected').then(() => 'done', (e: unknown) => (e instanceof Error ? e.message : ''))) === DOC_CHANGED &&
    (await listEvents(ws)).filter((e) => documentIdOfEvent(e) === d2.id && isOpenEvent(e)).length === 2, JSON.stringify({ n: openCards.length, stale, s: afterStale?.status }))
  await reviewDocument(afterStale!, 'verified')
  const nd2 = await closeDocumentEvents(ws, d2.id)
  check('D-977 지금 올림을 확인하면 그 서류의 열린 카드 2장이 같이 닫힘 · 확인 전 0', nd2 === 2 && (await listEvents(ws)).filter((e) => documentIdOfEvent(e) === d2.id && isOpenEvent(e)).length === 0 && (await unreviewedDocumentIdsAmong(ws, [d2.id])).size === 0, String(nd2))
  // 부탁한 조치 — 공개했고 · 고객 조치가 필요하고 · 고객이 아직 안 끝낸 것만(두 계정 것을 같이)
  const u1 = await publishUpdate(ws, { linkId: a1.id, category: 'notice', title: '서명 요청', body: '', customerActionRequired: true, customerActionLabel: '참여 신청서 서명', dueDate: '2026-12-10' })
  const u2 = await publishUpdate(ws, { linkId: a2.id, category: 'notice', title: '둘째 계정 부탁', body: '', customerActionRequired: true })
  const u3 = await publishUpdate(ws, { linkId: a1.id, category: 'progress', title: '진행 소식', body: '', customerActionRequired: false })
  const u4 = await publishUpdate(ws, { linkId: a1.id, category: 'notice', title: '내린 부탁', body: '', customerActionRequired: true, dueDate: '2026-12-01' })
  await archiveUpdate(u4)
  const acts = (await listPendingActions(ws)).filter((u) => [u1.id, u2.id, u3.id, u4.id].includes(u.id))
  const bothUpd = await listUpdatesForLinks(ws, [a1.id, a2.id])
  check('D-977 부탁한 조치 읽기 — 조치가 필요한 공개 업데이트만(소식 · 내린 것은 빠짐) · 두 계정 것 · 기한 · 단추 글 그대로 · 탭도 두 계정 업데이트를 같이 읽음(빈 목록은 빈 답)',
    acts.map((u) => u.id).sort().join() === [u1.id, u2.id].sort().join() && acts.find((u) => u.id === u1.id)?.dueDate === '2026-12-10' && acts.find((u) => u.id === u1.id)?.customerActionLabel === '참여 신청서 서명' &&
    [u1.id, u2.id, u3.id, u4.id].every((id) => bothUpd.some((u) => u.id === id)) && (await listUpdatesForLinks(ws, [a2.id])).every((u) => u.portalClientLinkId === a2.id) && (await listUpdatesForLinks(ws, [])).length === 0,
    JSON.stringify(acts.map((u) => u.title)))
}

console.log(`\nmirae-os: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
void (0 as unknown as ClientOpsRecord)
