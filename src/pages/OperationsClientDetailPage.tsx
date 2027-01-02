import { LoadFailed } from '../components/ui/LoadFailed'
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CLIENT_DETAIL_TABS as DETAIL_TABS, type ClientDetailTab } from '../config/clientDetailTabs'
import { rememberClientNames, rememberClientTab } from '../lib/crumbStore'
import { useIsPilot } from '../auth/osAccess'
import { useAiAssistAccess, useOwnerAiAccess } from '../auth/ownerAiAccess'
import { useViewingPilot } from '../auth/osAccess'
import { NextStepEditor } from '../components/ops/NextStepEditor'
import { FromPostLine } from '../components/sales/FromPostLine'
import { FromLine, LeftWordsLine } from '../components/sales/LeftWordsLine'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { LINK_BUTTON } from '../components/sales/salesStyle'
import { ClientAssistButton } from '../components/ai/ClientAssistButton'
import { ClientSplit } from '../components/ops/ClientSideList'
import { fromState, navFromOf } from '../lib/navFrom'
import {
  MessageSquareQuote,
  ArrowLeft,
  Check,
  ChevronDown,
  Archive,
  BriefcaseBusiness,
  Building2,
  Landmark,
  Workflow,
  ChevronRight,
  ArrowRight,
  MoreHorizontal,
  ClipboardCopy,
  FileUp,
  FileWarning,
  Lock,
  Paperclip,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wrench,
  Presentation,
  ArrowRightLeft,
  FileText,
  Sparkles,
} from 'lucide-react'
import { FileArchive, FlaskConical, FolderOpen, Handshake, HardDrive, Link2, ListChecks, ListTree, MessageCircleQuestion, MessageCircleReply, PenLine, ReceiptText, ShieldCheck, ClipboardCheck, RefreshCcw, ChartColumn, MessageSquareText, ClipboardPaste, CalendarRange } from 'lucide-react'
import { usePilotMarketingScreens } from '../config/pilotMarketing'
import { ConfirmModal } from '../components/ui/ConfirmModal'
import { useUnsavedChangesGuard } from '../lib/useUnsavedChangesGuard'
import { consentDayText, withCaseConsent } from '../services/marketing/clientCase'
import { originalItems } from '../services/docOriginals'
import { withoutProvisional } from '../services/marketingTrial'
import { DocFolderView } from '../components/ops/DocFolderView'
import { readDocView, writeDocView, type DocView } from '../lib/docViewPref'
import { useAuth } from '../auth/AuthProvider'
import { ontoNow } from '../services/clientMerge'
import { alreadyIn, type CommitTry, keptOnto, withoutFailed } from '../services/commitUndo'
import { answerLost } from '../services/insertOnce'
import { errorText } from '../lib/errorText'
import { getDataModeConfig } from '../data/dataMode'
import {
  canUploadFiles,
  listClients,
  onClientSaveNews,
  editClient,
  saveClient,
  ClientSaveConflictError,
  askClientConflict,
  storeDocumentFile,
  withContract,
  withCustomDocument,
  withCustomField,
  withDocument,
  withArchived,
  deleteClient,
  withNewFunding,
  withNewNote,
  withNotePinned,
  withNoteText,
  withService,
  withoutCustomDocument,
  withoutCustomField,
  withoutNote,
  normalizeClientOps,
} from '../services/clientOpsService'
import { settleApplyPrep, settleOfferFollow } from '../services/pitchFollow'
import {
  buildClientAlerts,
  clientOpsProgress,
  documentStatus,
  dueText,
  expiryDate,
  missingDocumentsFor,
  daysLeftFrom,
} from '../services/clientOpsAlerts'
import {
  buildDocumentRequestMessage,
} from '../services/clientOpsMessages'
import {
  DOCUMENTS,
  SERVICES,
  SERVICE_STATUS_LABEL,
  SERVICE_STATUS_ORDER,
  isServiceStarted,
  servicesNeeding,
  builtinServicesHidden,
  isServiceOpen,
  isServiceTouched,
} from '../content/clientOpsCatalog'
import { nowDate, nowIso, todayLocalDate } from '../lib/appClock'
import { APPT_PARAM, apptDue, minutesNow } from '../services/apptDue'
import { useApptResult } from '../components/ops/useApptResult'
import { useGoOut } from '../components/ops/useGoOut'
import { goKindOf, hasAhead } from '../services/goOut'
import { formatFileSize, krwTile } from '../lib/format'
import {
  CONTRACT_KIND_LABEL,
  CONTRACT_STAGE_LABEL,
  contractStageOf,
  serviceStateOf,
  statusForStage,
} from '../types/clientOps'
import { contractAgeShort, doneWorks, summarizeContract } from '../services/contractSummary'
import { renewalState, renewalWhen } from '../services/contractRenewal'
import { Fold, FoldAllButton, HintTip, openFold, useFold } from '../components/ui/fold'
import { hintFor } from '../content/sectionHints'
import type {
  ClientOpsRecord,
  ContractStage,
  DocumentKey,
  HirePlanKind,
  ServiceKey,
  ServiceStatus,
} from '../types/clientOps'
import { HIRE_PLAN_KINDS, isPlanWhen, openPlanCount } from '../services/hirePlanShape'
import { Button } from '../components/ui/Button'
import { UploadLinkBar, UploadLinkSheet, useUploadLink } from '../components/ops/UploadLinkSheet'
import { NotFoundState } from '../components/ui/NotFoundState'
import { Modal } from '../components/ui/Modal'
import { Panel } from '../components/ui/Panel'
import { useToast } from '../components/ui/toastContext'
import { statusTone } from '../components/ops/opsParts'
import {
  DueDateField,
  MessageModal,
  PhoneLink,
  SavedBadge,
} from '../components/ops/opsControls'
import { CompanyProfileCard, NotesSection } from '../components/ops/opsProfile'
import { FactNumbersCard, factNumbersCount } from '../components/ops/ClientFactsCards'
import type { DocBatchSummary } from '../services/docAutoAnalyze'
import { pendingFacts } from '../services/customerFacts'

/** D-144: 맞춤 추천 탭 — 모듈 엔진(정책자금 · 창업감면 …)을 담고 있어 이 탭을 열 때만 불러온다 */
const ClientSmartTab = lazy(() => import('../components/ops/ClientSmartTab'))
// D-190: 개요 맨 위 '이 업체에 먼저 제안할 것' — 판정 엔진(정책자금 · 창업감면 …)은 따로 받아 첫 화면을 무겁게 하지 않는다
const ClientTopPicks = lazy(() => import('../components/ops/ClientTopPicks'))
/** D-482 '먼저 제안할 것' 자리 — 판정 엔진을 받는 동안(모양 · 제목은 같고, 내용 대신 한 줄) */
function TopPicksPlaceholder() {
  return (
    <section aria-busy="true" aria-label="이 업체에 먼저 제안할 것 — 판정하는 중" className="min-h-[11rem] rounded-(--radius-panel) border border-brand-200 bg-white px-4 py-4 shadow-sm sm:px-5" data-testid="top-picks-loading">
      <div className="flex items-center gap-3">
        <Sparkles aria-hidden="true" className="size-5 shrink-0 text-brand-600" />
        <p className="text-[1.2rem] font-bold break-keep text-slate-900">이 업체에 먼저 제안할 것</p>
      </div>
      <p className="t-sub mt-3 text-slate-500">맞는 모듈을 판정하는 중…</p>
    </section>
  )
}
// 대표 AI 전략실(V1) — 대표 전용 탭(기능 권한). 팀장 화면 · 권한 없는 계정에는 탭 · 더보기 단추 · 주소 모두 없다
const ClientAiTab = lazy(() => import('./ownerAi/ClientAiTab'))
// D-479 첫 화면을 가볍게 — 서류 읽기 창(글자 읽기 엔진)은 누를 때 · 화면이 뜬 뒤 조용히 받는다. 계약 경로 카드는 지금 꺼져 있다(SALES_SIMPLE)
const loadDocImport = () => import('../components/ops/DocImportModal')
const loadBulkSheet = () => import('../components/ops/BulkDocUploadSheet')
const DocResortSheet = lazy(() => import('../components/ops/DocResortSheet').then((m) => ({ default: m.DocResortSheet })))
const DocTransferSheet = lazy(() => import('../components/ops/DocTransferSheet').then((m) => ({ default: m.DocTransferSheet })))
const BulkDocUploadSheet = lazy(() => loadBulkSheet().then((m) => ({ default: m.BulkDocUploadSheet })))
const BillSheet = lazy(() => import('../components/ops/BillSheet').then((m) => ({ default: m.BillSheet })))
const FinSheet = lazy(() => import('../components/ops/FinSheet').then((m) => ({ default: m.FinSheet })))
const KeepSheet = lazy(() => import('../components/ops/KeepSheet').then((m) => ({ default: m.KeepSheet })))
const YearGoalSheet = lazy(() => import('../components/ops/YearGoalSheet').then((m) => ({ default: m.YearGoalSheet })))
const HandedSheet = lazy(() => import('../components/ops/HandedSheet').then((m) => ({ default: m.HandedSheet })))
const HirePlanSheet = lazy(() => import('../components/ops/HirePlanSheet').then((m) => ({ default: m.HirePlanSheet })))
const RenewOfferSheet = lazy(() => import('../components/ops/RenewOfferSheet').then((m) => ({ default: m.RenewOfferSheet })))
const DocImportModal = lazy(() => loadDocImport().then((m) => ({ default: m.DocImportModal })))
// D-1055 탭 · 창은 열 때 받는다 — 업체 화면이 처음 열릴 때 보이지도 않는 수금 · 고객 플랫폼 · 보고서 · 계산 규칙까지 받아 가장 늦게 떴다
const loadFeesTab = () => import('../components/ops/FeesPanel')
const loadJournalTab = () => import('../components/ops/ClientJournalTab')
const loadFundingTab = () => import('../components/ops/FundingSection')
const loadPortalTab = () => import('../components/ops/PortalTab')
const loadConsultingTab = () => import('../components/consulting/ClientConsultingTab')
const loadFilesTab = () => import('../components/ops/FilesTab')
const FeesPanel = lazy(() => loadFeesTab().then((m) => ({ default: m.FeesPanel })))
const ClientJournalTab = lazy(() => loadJournalTab().then((m) => ({ default: m.ClientJournalTab })))
const FundingSection = lazy(() => loadFundingTab().then((m) => ({ default: m.FundingSection })))
const PortalTab = lazy(() => loadPortalTab().then((m) => ({ default: m.PortalTab })))
const ClientConsultingTab = lazy(() => loadConsultingTab().then((m) => ({ default: m.ClientConsultingTab })))
const ClientSharedFiles = lazy(() => loadFilesTab().then((m) => ({ default: m.ClientSharedFiles })))
const DocOriginalsSheet = lazy(() => import('../components/ops/DocOriginalsSheet').then((m) => ({ default: m.DocOriginalsSheet })))
const GatherSheet = lazy(() => import('../components/ops/GatherSheet').then((m) => ({ default: m.GatherSheet })))
const ContractPlanSheet = lazy(() => import('../components/ops/ContractPlanSheet').then((m) => ({ default: m.ContractPlanSheet })))
const ContractCloseSheet = lazy(() => import('../components/sales/ContractCloseSheet').then((m) => ({ default: m.ContractCloseSheet })))
const ServiceCatalogModal = lazy(() => import('../components/ops/ServiceCatalogModal').then((m) => ({ default: m.ServiceCatalogModal })))
const ClientReportSheet = lazy(() => import('../components/ops/ClientReportSheet').then((m) => ({ default: m.ClientReportSheet })))
/** 탭을 받는 동안 한 줄 */
const TabWait = () => <p role="status" className="t-sub py-6 text-center text-slate-500">여는 중…</p>
const SalesJourneyCard = lazy(() => import('../components/sales/SalesJourneyCard').then((m) => ({ default: m.SalesJourneyCard })))
import { factNoteFor, readFact, withFactValue, withProfileFieldEdit, withProfileFieldTyped } from '../services/customerFacts'
import { todoDraftKept, TodoComposer } from '../components/journal/TodoBoard'
import { createJournalEntry, listJournal, listJournalFor, updateJournalEntry } from '../services/journalService'
import { dueMd, pendingDocKeys, recordRequestSent, requestLinesOf, resendText, selfTaken, todoStillWaiting, uploadDocsForRequest, withItemOff, withRequestResentLogged } from '../services/docRequests'
import { selfDocAt, withTaxOffice, withoutAsked } from '../services/docPaths'
import { DocPathRow } from '../components/ops/DocPathRow'
import { hintFromLink, openHint, sameHint, withUploadHint, withUploadLine } from '../services/uploadHint'
import { ClientNowPill, ClientNowSheets } from '../components/ops/ClientNowRow'
import { journalTouch } from '../services/recontact'
import { gotNoticeCount, useClientNow, useLeadJournal, type NowKind } from '../components/ops/clientNow'
import { twinsOf } from '../services/clientTwin'
import { saveUploadLink } from '../services/uploadLink'
import { askedIn, docSeason, withYearDocsAsked, yearDocsOf, yearDocsText } from '../services/yearDocs'
import type { GreetSeason } from '../services/greeting'
import { DocRequestPanel } from '../components/ops/DocRequestPanel'
import { requestFollowUpText } from '../services/recoFollowUp'
import { addDaysLocal } from '../services/clientOpsNextAction'
import { HANDED_EVENT, takeHandedDocs, type HandoffDoc } from '../services/docHandoff'
import { netAmountOf } from '../services/feeMath'
import { doneClaimText, fundingFactsOf, newDoneClaims, notDueYet } from '../services/feeStatus'
import { withFundingEdit, withoutFundingMoney } from '../services/grants/applyMoney'
import { withActivity } from '../services/clientOpsActivity'
import { CLIENT_TYPE_LABEL, clientTypeOf, rememberClientTypeView, withClientType } from '../services/clientType'
import { allDocumentMetas, emptyDocumentState } from '../services/clientOpsDocuments'
import { placeDocument } from '../services/docClassify'
import { WorkStepList, WorkStepsStart } from '../components/ops/WorkSteps'
import { WorkSpanLine } from '../components/ops/WorkSpanLine'
import { HandedLine, type HandedStart } from '../components/ops/HandedLine'
import { openHanded } from '../services/handed'
import { goalLine, goalLineYear } from '../services/yearGoals'
import { EXPERT_ROLES } from '../services/handedShape'
import { ActivityLog } from '../components/ops/ActivityLog'
import { SentNotice } from '../components/ops/SentNotice'
import { keptOf } from '../services/feeRefund'
import { formatKrw } from '../lib/format'
// D-713 펼칠 때만 불러온다(AI 비서 기록 읽기 부품)
const ClientAiWork = lazy(() => import('../components/assistant/ClientAiWork').then((m) => ({ default: m.ClientAiWork })))
import { ClientSalesCard } from '../components/sales/ClientSalesCard'
import type { BillKind } from '../services/billPaper'
import { useAskFacts } from '../components/ops/useAskFacts'
import { useAskSlots } from '../components/ops/useAskSlots'
import { slotsAskedLine } from '../services/askSlots'
import { blankFactCount } from '../services/blankFacts'
import { useOfferSheet } from '../components/sales/useOfferSheet'
import { ClientMenuSheet } from '../components/ops/ClientMenuSheet'
import { useMonthNews, useMonthNewsDue, useProgressDue } from '../components/ops/useMonthNews'
import { NOW_YM, hasProgress, isNowNews } from '../services/monthNews'
import { useRefer, useReferDue } from '../components/ops/useRefer'
import { referIndex, referredBy } from '../services/referral'
import { SALES_SIMPLE } from '../config/salesSimple'
import { isProspect, salesStageOf, withSalesStage } from '../services/salesPipeline'
import { leftToast, leftWhat, leftWorkOf, withLeftDropped } from '../services/leftClient'
import { askLeftTodos, justLeft } from '../services/leftTodos'
import { justParked, useStopWhy } from '../components/sales/useStopWhy'
import { ContractCard } from '../components/ops/ContractCard'
import { ContractStageMenu } from '../components/ops/ContractStageMenu'
import { InlineConfirm } from '../components/ui/InlineConfirm'
import { contractCloseDraft, contractSavedText, withContractClose, type ContractCloseDraft } from '../services/salesContract'
import { hasStartNotice } from '../services/startNotice'
import { ScrollHintRow } from '../components/ui/ScrollHintRow'
import { WorkHistoryCard } from '../components/ops/WorkHistoryCard'
import { ToolResultsCard } from '../components/ops/ToolResultsCard'
import { AxProjectsCard } from '../components/ops/AxProjectsCard'
import { ClientToolsCard } from '../components/ops/ClientToolsCard'
import { toolsNeeding } from '../config/toolRegistry'
import {
  Badge,
  Disclosure,
  Dot,
  MetricTile,
  Surface,
  type Tone,
} from '../components/ui/primitives'
import { loadCustomServicesIntoCatalog, readItemsSoon } from '../services/customServiceService'
import { useAnswers } from '../components/ops/useAnswers'
import { useKakao } from '../components/ops/useKakao'
import { takeKakao } from '../services/kakaoHand'
import { DocFileActions } from '../components/ops/DocFileActions'
import { DocKindPicker, DocShelfBar, OtherDocsPanel, StrangerDocsPanel } from '../components/ops/DocShelfBar'
import { CriticalIdCheck } from '../components/ops/CriticalIdCheck'
import { docReviewCounts, docShelfSummary, isOtherCell } from '../services/docShelf'
import { serviceLine } from '../services/serviceLine'
import { withoutDocumentFile } from '../services/docPlacementApply'
import { generateId } from '../storage/localStore'
import { SERVICE_STATUS_LOOK } from '../components/ops/serviceStatusLook'
import { josa } from '../lib/josa'
import { activeApplications, withApplyDocDone } from '../services/grants/grantApply'
import { afterOpen } from '../services/grants/afterShape'
import { usePortalDocRequests } from '../components/grants/usePortalDocRequests'
import type { ReportPeriod } from '../services/clientReport'
import { basicFlow, CLIENT_FLOW, flowPosition } from '../content/flowSteps'
import { useCustomerAudience } from '../config/customerAudience'
import { StepGuide, StepNext } from '../components/ui/StepGuide'
import { EDGE_BOX } from '../components/ui/edge'



const inputCls =
  'w-full rounded-(--radius-control) border border-slate-300 px-3 py-2 text-[1rem] focus:border-brand-500 focus:outline-none'

/** 계약 정보가 하나라도 적혀 있나 — 계약일 · 방식 · 현금 금액 · 보험 */
function hasContractInfo(r: ClientOpsRecord): boolean {
  return r.contract.signedAt !== '' || r.contract.kind !== '' || (r.contract.cashAmount ?? 0) > 0 || r.contract.policies.length > 0
}

type DetailTab = ClientDetailTab
const PILOT_HIDDEN_TABS = new Set<DetailTab>(['portal', 'consulting', 'ai'])
function isDetailTab(v: string | null): v is DetailTab {
  return DETAIL_TABS.some((t) => t.key === v)
}

function ClientDetailContent({ workspaceId, userId }: { workspaceId: string | null; userId: string | null }) {
  const { clientId = '' } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  // D-129: 예전 '파일' 탭 주소는 서류로 — 고객과 주고받은 파일도 서류 탭 아래에 있다
  // D-162: Pilot 에게는 고객 플랫폼(대표 공개 사이트와 이어짐) · 컨설팅(특허·MVP) 탭이 없다 — 주소로 와도 개요로
  const pilot = useIsPilot()
  // D-563 외부 구독 고객 계정 — 전문 모듈로 가는 칸(먼저 제안할 것 · 전문 모듈 열기)은 그리지 않는다. 대표 · 내부 팀장은 그대로
  const customer = useCustomerAudience()
  // D-680 마케팅 화면이 열린 계정에만 [이 업체 사례로 글 쓰기](대표는 늘 · 팀장 · 고객은 열려 있을 때)
  const pilotMarketing = usePilotMarketingScreens()
  const caseWriteOpen = !pilot || pilotMarketing
  const requested: DetailTab = tabParam === 'files' ? 'docs' : isDetailTab(tabParam) ? tabParam : 'overview'
  const ownerAi = useOwnerAiAccess()
  // D-713 'AI 로 한 일' — AI 비서를 쓰는 계정(대표 · 내부 팀장)만 · 대표가 팀장 화면으로 볼 때는 없음
  const assistAccess = useAiAssistAccess()
  const viewingPilot = useViewingPilot() !== null
  const aiWorkOn = !customer && !viewingPilot && (assistAccess === 'owner' || assistAccess === 'pilot')
  const tab: DetailTab = (pilot && PILOT_HIDDEN_TABS.has(requested)) || (requested === 'ai' && ownerAi === 'no') ? 'overview' : requested
  /** 개요에서 항목을 누르면 그 항목이 열린 채로 업무 탭이 뜨도록 svc 를 함께 싣는다 */
  const location = useLocation()
  /** D-124: 영업에서 왔으면 돌아갈 곳 — 탭을 바꿔도 잃지 않게 state 를 함께 싣는다 */
  const navFrom = navFromOf(location.state)
  const setTab = (next: DetailTab, svc?: ServiceKey) =>
    setSearchParams(next === 'overview' ? {} : svc ? { tab: next, svc } : { tab: next }, { replace: true, state: location.state })
  const goBack = () => {
    if (!navFrom) {
      navigate('/ops/clients')
      return
    }
    // 앱 안에서 왔으면 한 칸 뒤로(보던 자리 그대로), 주소로 바로 열었으면 그 화면으로
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(navFrom.path)
  }
  const focusedService = searchParams.get('svc')
  // D-235: 업체 일 순서 — 팀장 화면에 없는 탭(고객 플랫폼)은 순서에서도 뺀다
  const flowPos = flowPosition(customer ? basicFlow(CLIENT_FLOW) : CLIENT_FLOW, tab, (k) => !(pilot && PILOT_HIDDEN_TABS.has(k as DetailTab)))
  const [infoOpen, setInfoOpen] = useState(false)
  const { showToast } = useToast()
  // D-152: 지원사업 신청 탭에서만 고객 플랫폼 연결 · 요청해 둔 서류를 읽는다
  const portalReq = usePortalDocRequests(workspaceId, clientId, '지원사업 신청에 필요한 서류입니다', tab === 'funding')
  const [record, setRecord] = useState<ClientOpsRecord | null>(null)
  // D-235: 경로 줄 — 이 업체 이름 · 지금 탭을 기억(이 업체의 모듈로 가면 '고객 관리 › 업체 › 맞춤 추천 › 모듈' 로 잇는다)
  const recordName = record?.companyName ?? ''
  useEffect(() => {
    if (clientId && recordName) rememberClientNames([{ id: clientId, companyName: recordName }])
  }, [clientId, recordName])
  useEffect(() => {
    if (clientId) rememberClientTab(clientId, tab)
  }, [clientId, tab])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [openCards, setOpenCards] = useState<Record<string, boolean>>({})
  const [message, setMessage] = useState<{ title: string; description: string; text: string; /** D-1082 지난해 서류 부탁 — 오늘 창과 같은 한 철에 한 번 */ yearDocs?: GreetSeason; /** D-512 '아직 안 온 것 다시 요청' 문구 — 새 요청이 아니라 그 요청에 '다시 보냄' */ resendId?: string; /** D-1131 대표님께 부탁하지 않고 내가 뗄 서류 */ mine?: string[]; /** D-1131 세무사무소에 보낼 글 붙이기(안 정했으면 다시 부탁할 때만) */ office?: boolean } | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  // D-479 서류 읽기 창 · 서류 분석은 첫 화면에서 빼고, 화면이 뜬 뒤 조용히 받아 둔다(누를 때 기다리지 않게)
  useEffect(() => {
    const t = window.setTimeout(() => {
      // D-1055 탭도 미리 — 눌렀을 때 기다리지 않게(실패해도 조용히 · 누를 때 다시 받는다)
      for (const load of [loadFeesTab, loadJournalTab, loadFundingTab, loadPortalTab, loadConsultingTab, loadFilesTab, loadDocImport, loadBulkSheet, () => import('../services/docAutoAnalyze')]) void load().catch(() => undefined)
    }, 2500)
    return () => window.clearTimeout(t)
  }, [])
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({})
  /** 개요에서 눌러 들어온 업무 카드로 화면을 옮긴다 */
  const focusedCardRef = useRef<HTMLDivElement | null>(null)
  const [catalogOpen, setCatalogOpen] = useState(false)
  /** 모바일에서 부가 행동을 담는 시트 */
  const [moreOpen, setMoreOpen] = useState(false)
  // D-549 SAFE-5 서류 원본 묶음(ZIP) 판
  const [originalsOpen, setOriginalsOpen] = useState(false)
  /* L-41 · D-652 서류 올리기 링크 — 업체 대표가 휴대폰으로 올린 서류(0031 전 · 로컬 모드면 아무것도 안 그림) */
  const [uplView, setUplView] = useState<null | 'make' | 'ready' | 'inbox'>(null)
  const upl = useUploadLink(workspaceId, clientId, canUploadFiles())
  // D-657 오늘 '받은 서류' · 고객 카드의 '고객이 올린 서류 n개' 는 ?inbox=1 로 들어와 그 판을 바로 연다(올린 것이 없으면 조용히 서류함만)
  const inboxParam = searchParams.get('inbox') === '1'
  const uplFiles = upl.state?.files.length ?? null
  useEffect(() => {
    if (!inboxParam || uplFiles === null) return
    if (uplFiles > 0) setUplView('inbox')
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('inbox')
        return next
      },
      { replace: true },
    )
  }, [inboxParam, uplFiles, setSearchParams])
  // D-796 말로 '○○ 서류 올리기 링크 줘' 는 ?uplink=1 로 들어와 링크 판을 바로 연다(링크가 있으면 그 주소 · 없으면 만들기부터 · 로컬 모드 · 0031 전이면 조용히 서류함만)
  const uplinkParam = searchParams.get('uplink') === '1'
  const uplReady = !!upl.state
  const uplHasLink = !!upl.state?.link
  useEffect(() => {
    if (!uplinkParam) return
    const drop = () =>
      setSearchParams(
        (cur) => {
          const next = new URLSearchParams(cur)
          next.delete('uplink')
          return next
        },
        { replace: true },
      )
    if (uplReady) {
      setUplView(uplFiles ? 'inbox' : uplHasLink ? 'ready' : 'make')
      drop()
      return
    }
    // 아직 읽는 중이면 잠깐 기다린다 — 끝내 못 읽으면(권한 · 꺼짐) 주소 값만 지운다
    if (!workspaceId || !canUploadFiles()) {
      drop()
      return
    }
    const id = window.setTimeout(drop, 4000)
    return () => window.clearTimeout(id)
  }, [uplinkParam, uplReady, uplHasLink, uplFiles, workspaceId, setSearchParams])
  // D-154: 성과 보고서 한 장
  // D-155: 오늘 '안부 챙길 계약 고객' 의 [성과 보고서] 는 ?report=1 로 들어와 바로 연다
  const [reportOpen, setReportOpen] = useState(() => searchParams.get('report') === '1')
  // 같은 화면이 떠 있는 채 다른 업체의 ?report=1 로 와도 연다
  const reportParam = searchParams.get('report') === '1'
  const reportPeriodParam: ReportPeriod | undefined = (['lastYear', 'year', 'last12', 'contract'] as const).find((p) => p === searchParams.get('period'))
  useEffect(() => {
    if (reportParam) setReportOpen(true)
  }, [reportParam, clientId])
  /** D-140: 계약 · 수금 한 번에 (개요의 계약 카드에서) */
  const [planOpen, setPlanOpen] = useState(false)
  /**
   * 삭제 확인 단계 — 0 닫힘 / 1 첫 번째 물음 / 2 두 번째 물음.
   * 되돌릴 수 없는 일이라 두 번 묻는다. 두 번째에서는 업체 이름을 그대로 적게 해
   * "예" 를 습관적으로 누르는 것을 막는다.
   */
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0)
  /** D-129: 두 번째 확인은 이름 타이핑이 아니라 체크 — 휴대폰 키보드 · 붙여넣기에서 자꾸 막혔다 */
  const [deleteChecked, setDeleteChecked] = useState(false)
  /* 직접 만든 서류 칸 (D-82) — 적는 중인 새 칸과, 이름을 고치는 중인 칸 */
  const [newDocLabel, setNewDocLabel] = useState('')
  const [newDocMonths, setNewDocMonths] = useState('')
  /** D-122: 서류 탭에서 펼쳐 둔 줄 — 받았고 문제없는 서류는 한 줄로 접는다 */
  const [openDocs, setOpenDocs] = useState<Set<string>>(() => new Set())
  /** D-896 고르기 — 켰을 때만 칸에 체크(null = 꺼짐). 체크는 받음을 바꾸지 않는다(대표: "체크를 풀었더니 첨부가 있는데도 안 받음이 됐다") */
  const [docPick, setDocPick] = useState<Set<string> | null>(null)
  // D-895 '서류함 열기' 가 방금 넣은 칸으로 — ?doc=<칸> 이면 그 칸을 펼치고(처음 다섯 칸 밖이어도 보이게) 그 자리로 · 주소 값은 한 번 쓰고 지운다
  const docParam = searchParams.get('doc')
  const docParamReady = !!record && record.id === clientId && tab === 'docs'
  useEffect(() => {
    if (!docParam || !docParamReady) return
    if (record?.documents[docParam as DocumentKey] !== undefined || allDocumentMetas(record!).some((m) => m.key === docParam)) {
      setOpenDocs((cur) => new Set(cur).add(docParam))
      window.setTimeout(() => {
        const el = document.getElementById(`doc-card-${docParam}`)
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
        el?.focus({ preventScroll: true })
      }, 120)
    }
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('doc')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docParam, docParamReady])
  // D-204: 서류함 보기 — 목차(서류 칸) · 폴더(올린 그대로). 이 브라우저에 기억
  const [docView, setDocView] = useState<DocView>(() => readDocView())
  const changeDocView = (v: DocView) => {
    setDocView(v)
    writeDocView(v)
  }
  const [renamingDoc, setRenamingDoc] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  /* 서류 한꺼번에 올리기 시트 (D-84) · D-144 머리줄 '서류 올리기'(읽자마자 저절로) */
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkShow, setBulkShow] = useState(0)
  /* D-146: 올려 둔 파일 다시 읽어 칸 옮기기 */
  const [resortOpen, setResortOpen] = useState(false)
  // D-1083 잘못 온 서류를 맞는 업체로 · '이 업체 것이 맞아요'
  const [transfer, setTransfer] = useState<{ key: DocumentKey; toId: string } | null>(null)
  const [keepingDoc, setKeepingDoc] = useState('')
  const [autoUploadOpen, setAutoUploadOpen] = useState(false)
  // D-157: 창을 숨기고 뒤에서 올리는 중에 [서류 올리기] 를 또 누르면 그 창을 다시 보인다
  const [uploadShow, setUploadShow] = useState(0)
  const openUpload = () => {
    setAutoUploadOpen(true)
    setUploadShow((n) => n + 1)
  }
  /** D-187: 새 업체 등록 창에서 넣은 서류 — 업체를 열자마자 서류함에 올리고 분석한다 */
  const [handedDocs, setHandedDocs] = useState<HandoffDoc[]>([])
  /** D-144: 방금 올린 서류에서 읽은 것 — 맞춤 추천 맨 위에 보여 준다 */
  const [lastBatch, setLastBatch] = useState<DocBatchSummary | null>(null)
  const [deleting, setDeleting] = useState(false)

  const today = todayLocalDate()
  /**
   * D-1007 이 화면 밖의 저장(약속 결과 · 되돌리기)이 낸 판을 받는다. 이 화면이 저장하는 중이면 그 저장이 끝난 뒤에 —
   * 도중에 바꿔 끼우면 방금 친 글자를 '내가 되돌린 것' 으로 읽어 지운다. 그 저장은 서버의 새 판과 합쳐진다.
   * 지금 판이 더 새것이면(되돌리기가 업무 일기를 지우는 사이 다른 칸을 고쳐 저장한 것) 늦게 온 판을 끼우지 않는다 — 그 고침이 다음 저장에서 사라진다.
   */
  const adoptSaved = useCallback((saved: ClientOpsRecord) => {
    const put = () => {
      if (latestRef.current?.id === saved.id && latestRef.current.updatedAt >= saved.updatedAt) return
      takeRef.current(saved)
      setSavedAt(Date.now())
    }
    if (!loopRef.current) return put()
    void loopRef.current.then(() => {
      if (!loopRef.current) put()
    })
  }, [])
  // D-1007 약속 결과 창 — 오늘 · 일정과 같은 창. ?appt=1(확인할 것 · 영업 신호) · done · moved · canceled(말로) 로 들어오면 바로 연다
  const appt = useApptResult({
    workspaceId,
    userId,
    clients: useMemo(() => (record ? [record] : []), [record]),
    today,
    onClientSaved: (saved) => adoptSaved(saved),
  })
  const { enabled: apptEnabled, open: openAppt } = appt
  // D-1043 약속 나서기 — 길찾기 · 내 달력에 넣기(?go=1 이면 바로)
  const goOut = useGoOut({ workspaceId, clients: useMemo(() => (record ? [record] : []), [record]), today, onSaved: (saved) => adoptSaved(saved) })
  const { open: openGo } = goOut
  /** 저장 알림의 [달력에 넣기] 는 나중에 눌린다 — 그때의 기록으로 연다 */
  const goRef = useRef(openGo)
  useEffect(() => {
    goRef.current = openGo
  }, [openGo])
  const goParam = searchParams.get('go') === '1'
  useEffect(() => {
    if (!goParam || !recordName) return
    openGo(clientId)
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('go')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [goParam, recordName])
  const apptParam = searchParams.get(APPT_PARAM)
  useEffect(() => {
    if (!apptParam || !recordName) return
    const outcome = (['done', 'missed', 'moved', 'canceled'] as const).find((x) => x === apptParam)
    openAppt(clientId, { outcome, to: { date: searchParams.get('appt_date') ?? undefined, time: searchParams.get('appt_time') ?? undefined } })
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        for (const k of [APPT_PARAM, 'appt_date', 'appt_time']) next.delete(k)
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [apptParam, recordName])
  // D-1031 카톡 대화 붙여넣기 — 업무 일기 탭 단추 · 다른 대화창에서 들고 온 대화(?kakao=1)
  const kakao = useKakao({
    workspaceId,
    userId,
    clients: useMemo(() => (record ? [record] : []), [record]),
    today,
    // 다른 업체에 적은 것이면 이 화면은 그대로
    onClientSaved: (saved) => {
      if (saved.id === clientId) adoptSaved(saved)
    },
    onJournal: () => setJournalTick((n) => n + 1),
  })
  const { open: openKakao } = kakao
  const [journalTick, setJournalTick] = useState(0)
  // D-1050 말로 '○○ 계약금 돌려줬어' — 수금 탭에서 그 돈의 칸을 채워 연다(주소 값은 한 번만)
  const refundParam = searchParams.get('refund')
  const [refundSay, setRefundSay] = useState<{ clientId: string; amount: number; word: string; at: number } | null>(null)
  // 다른 업체로 옮기면 그 업체의 돈에 이어지지 않게
  const refundAsk = refundSay?.clientId === clientId ? refundSay : null
  useEffect(() => {
    if (!refundParam) return
    setRefundSay({ clientId, amount: Number(refundParam) || 1, word: searchParams.get('refund_of') ?? '', at: Date.now() })
    const next = new URLSearchParams(searchParams)
    next.delete('refund')
    next.delete('refund_of')
    setSearchParams(next, { replace: true })
  }, [refundParam, clientId, searchParams, setSearchParams])
  // D-1127 물으시면 하던 답 — [더보기] · 말로(?answers=1)
  const answers = useAnswers(workspaceId)
  const { open: openAnswers } = answers
  const answersParam = searchParams.get('answers') === '1'
  useEffect(() => {
    if (!answersParam || !recordName) return
    openAnswers(latestRef.current)
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('answers')
        return next
      },
      { replace: true },
    )
  }, [answersParam, recordName, openAnswers, setSearchParams])
  const kakaoParam = searchParams.get('kakao') === '1'
  useEffect(() => {
    if (!kakaoParam || !recordName) return
    openKakao(takeKakao(), clientId)
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('kakao')
        return next
      },
      { replace: true },
    )
  }, [kakaoParam, recordName, clientId, openKakao, setSearchParams])
  // D-1012 제안서 한 장(구독 계정만) — ?offer=1 로 들어오면 바로 연다(미팅 준비 · 영업 신호 · 말로)
  const offerSheet = useOfferSheet({ workspaceId, userId, onSaved: adoptSaved })
  const { enabled: offerEnabled, open: openOffer } = offerSheet
  const offerParam = searchParams.get('offer') === '1'
  useEffect(() => {
    if (!offerParam || !recordName) return
    if (offerEnabled && latestRef.current) openOffer(latestRef.current)
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('offer')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [offerParam, recordName])
  /* D-660 · D-667 이 업체에서 지금 할 것 — 알약 하나(받은 서류 · 보낼 안내 · 서류 요청). 순서 안의 탭에서는 '일 순서 안내' 줄 자리에 선다 */
  // D-1018 같은 분의 다른 기록(신청 링크로 또 들어옴 · 엑셀로 또 옮김) — 팀장 화면을 볼 때는 모으지 않는다(업무 일기는 본인 것만 읽힌다)
  const [peers, setPeers] = useState<ClientOpsRecord[]>([])
  const twins = useMemo(() => (record && !viewingPilot ? twinsOf(record, peers) : []), [record, peers, viewingPilot])
  /** D-1083 잘못 온 서류를 옮길 수 있는 업체 — 팀장 화면을 볼 때는 없음 */
  const movableTo = useMemo(() => (record && !viewingPilot ? peers.filter((c) => c.id !== record.id && !c.archivedAt).sort((x, y) => x.companyName.localeCompare(y.companyName, 'ko')) : []), [record, peers, viewingPilot])
  const [gather, setGather] = useState<{ a: ClientOpsRecord; others: ClientOpsRecord[]; manual?: boolean } | null>(null)
  // D-1021 이번 달 한 일 알리기 — 지금 할 것 · [더보기] · ?news=1(말로) 이 같은 창
  const monthNews = useMonthNews({ workspaceId, onSaved: adoptSaved })
  const { enabled: newsEnabled, open: openNews } = monthNews
  const self = useMemo(() => (record ? [record] : []), [record])
  const newsDue = useMonthNewsDue(self, today, workspaceId)
  const newsParam = searchParams.get('news') ?? ''
  useEffect(() => {
    if (!newsParam || !recordName) return
    if (latestRef.current) openNews(latestRef.current, isNowNews(newsParam) || (/^\d{4}-(?:0[1-9]|1[0-2])$/.test(newsParam) && newsParam <= today.slice(0, 7)) ? newsParam : undefined)
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('news')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [newsParam, recordName])
  // D-1023 소개 — 부탁 글([더보기] · 지금 할 것 · ?refer=1) · 이 업체를 소개한 분
  const everyone = useMemo(() => (record ? [record, ...peers.filter((p) => p.id !== record.id)] : []), [record, peers])
  const refer = useRefer({ workspaceId, clients: everyone, onSaved: adoptSaved })
  const { enabled: referEnabled, open: openRefer } = refer
  const referDueAll = useReferDue(everyone, today)
  const referDue = useMemo(() => referDueAll.filter((d) => d.client.id === record?.id), [referDueAll, record?.id])
  const introducer = useMemo(() => (record?.sales ? referredBy(record, referIndex(everyone)) : null), [record, everyone])
  const referParam = searchParams.get('refer') ?? ''
  useEffect(() => {
    if (!referParam || !recordName) return
    // D-1058 ?refer=review 후기 부탁 · ?refer=got 받은 후기 적기
    if (latestRef.current) openRefer(latestRef.current, referParam === 'review' || referParam === 'got' ? referParam : 'refer')
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('refer')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [referParam, recordName])
  // D-1104 결산 한 장 — 지금 할 것 · 먼저 제안할 것 · 재무제표 칸 · ?fin=1(말로)이 같은 창
  const [finOpen, setFinOpen] = useState(false)
  const finParam = searchParams.get('fin') === '1'
  useEffect(() => {
    if (!finParam || !recordName) return
    setFinOpen(true)
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('fin')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [finParam, recordName])
  // D-1105 재계약 제안서 — 재계약 줄 · 계약 칸 · 말로(?renew=1)가 같은 창
  const [renewOpen, setRenewOpen] = useState(false)
  const renewParam = searchParams.get('renew') === '1'
  useEffect(() => {
    if (!renewParam || !recordName) return
    setRenewOpen(true)
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('renew')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [renewParam, recordName])
  // D-1107 채용 계획 — 확인할 것(?hire=<계획>) · 더보기 · 상황 예시에서 '예' · 말로(?hire=1)가 같은 창. 고용지원금 묶음이라 구독 고객에게는 없다
  const [hireOpen, setHireOpen] = useState<{ focus: string; kind?: HirePlanKind; start?: { kind: HirePlanKind; when: string; count: string } } | null>(null)
  const hireParam = searchParams.get('hire') ?? ''
  useEffect(() => {
    if (!hireParam || !recordName) return
    const kind = HIRE_PLAN_KINDS.find((k) => k === searchParams.get('hk'))
    const when = searchParams.get('hw') ?? ''
    // 말로 적은 계획(?hire=new&hk=…) — 들은 것을 채워 연다
    const start = hireParam === 'new' && kind ? { kind, when: isPlanWhen(when) ? when : '', count: /^[1-9]\d?$/.test(searchParams.get('hc') ?? '') ? (searchParams.get('hc') as string) : '' } : undefined
    if (!customer) setHireOpen({ focus: hireParam === '1' || hireParam === 'new' ? '' : hireParam, start })
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        for (const k of ['hire', 'hk', 'hw', 'hc']) next.delete(k)
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [hireParam, recordName])
  // D-1128 올해 함께 이룰 것 — 더보기 · 개요 · 미팅 준비 · 말로(?goals=1)가 같은 창
  const [goalsOpen, setGoalsOpen] = useState<true | number | false>(false)
  const [goalSaid, setGoalSaid] = useState<{ kind: string; target: number | null; more?: number; cert: string } | undefined>()
  const goalsAsked = searchParams.get('goals') ?? ''
  const goalsParam = /^(?:1|20\d{2})$/.test(goalsAsked)
  useEffect(() => {
    if (!goalsParam || !recordName) return
    setGoalsOpen(goalsAsked === '1' ? true : Number(goalsAsked))
    setGoalSaid(searchParams.get('gk') ? { kind: searchParams.get('gk') as string, target: Number(searchParams.get('gt')) || null, more: Number(searchParams.get('gm')) || undefined, cert: searchParams.get('gc') ?? '' } : undefined)
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        for (const k of ['goals', 'gk', 'gt', 'gm', 'gc']) next.delete(k)
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [goalsParam, recordName])
  // D-1120 전문가에게 넘긴 일 — 확인할 것(?handed=<그 일>) · 업무 카드 · 더보기 · 말로(?handed=new&hr=&hn=&ht=&hd=)가 같은 창
  const [handedOpen, setHandedOpen] = useState<{ focus: string; start?: HandedStart } | null>(null)
  const handedParam = searchParams.get('handed') ?? ''
  useEffect(() => {
    if (!handedParam || !recordName) return
    const role = EXPERT_ROLES.find((r) => r === searchParams.get('hr'))
    const start = handedParam === 'new' ? { ...(role ? { role, told: true } : {}), name: (searchParams.get('hn') ?? '').slice(0, 40), what: (searchParams.get('ht') ?? '').slice(0, 60), ...(/^20\d{2}-\d{2}-\d{2}$/.test(searchParams.get('hd') ?? '') ? { on: searchParams.get('hd') as string } : searchParams.get('hd') === 'ask' ? { askOn: true } : {}) } : undefined
    setHandedOpen({ focus: handedParam === '1' || handedParam === 'new' ? '' : handedParam, start })
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        for (const k of ['handed', 'hr', 'hn', 'ht', 'hd']) next.delete(k)
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [handedParam, recordName])
  // D-1110 인증 · 특허 이어 가기 — 확인할 것 · 미팅 준비 · 더보기 · 말로(?keep=1)가 같은 창
  const [keepOpen, setKeepOpen] = useState(false)
  // D-1124 견적서 · 청구서 한 장 — 수금 탭 · 더보기 · 제안서 · 보낼 안내 · 말로(?bill=quote|bill|1)가 같은 창
  const [billOpen, setBillOpen] = useState<{ kind?: BillKind } | null>(null)
  const billParam = searchParams.get('bill')
  useEffect(() => {
    if (!billParam || !recordName) return
    setBillOpen({ kind: billParam === 'quote' || billParam === 'bill' ? billParam : undefined })
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('bill')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [billParam, recordName])
  // D-1123 모르는 회사 정보 여쭙기 — 더보기 · 회사 기본 정보 · 먼저 제안할 것 · 오늘 · 확인할 것 · 말로(?facts=1)가 같은 창
  const askFacts = useAskFacts({ workspaceId, userId, today, onSaved: adoptSaved, onPicks: () => setTab('smart') })
  const factsParam = searchParams.get('facts') === '1'
  useEffect(() => {
    if (!factsParam || !recordName) return
    const now = latestRef.current ?? record
    if (now && askFacts.enabled) askFacts.open(now)
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('facts')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [factsParam, recordName])
  // D-1138 만날 날 여쭙기 — '다음 약속' 칸 · 확인할 것 · 주간 돌아보기 · 말로(?slots=1)가 같은 창
  const askSlots = useAskSlots({ workspaceId, userId, today, onSaved: adoptSaved })
  const slotsParam = searchParams.get('slots') === '1'
  useEffect(() => {
    if (!slotsParam || !recordName) return
    const now = latestRef.current ?? record
    if (now && askSlots.enabled) askSlots.open(now)
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('slots')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [slotsParam, recordName])
  const keepParam = searchParams.get('keep') === '1'
  useEffect(() => {
    if (!keepParam || !recordName) return
    setKeepOpen(true)
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('keep')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [keepParam, recordName])
  const leadJournal = useLeadJournal(record, workspaceId, viewingPilot, `${tab}|${record?.updatedAt ?? ''}`)
  const leadTouch = useMemo(() => (leadJournal ? journalTouch(leadJournal, today) : null), [leadJournal, today])
  const progressNow = useProgressDue(self, today, workspaceId, leadTouch)
  const nowItems = useClientNow(record, today, upl.state?.files.length ?? 0, tab === 'docs', twins.length > 1 ? `${twins.length}곳` : twins.length ? twins[0].companyName || '이름 없음' : '', newsDue.clients.length ? newsDue.ym : progressNow.clients.length ? progressNow.ym : '', everyone, referDue[0]?.moment.why ?? '', leadJournal)
  const [nowSheet, setNowSheet] = useState<'list' | 'notices' | 'renewal' | null>(null)
  // D-1028 계약을 저장한 알림의 [첫 안내 보기] — 영업 보드에서는 ?notices=1 로 이 화면의 보낼 안내를 연다
  const noticesParam = searchParams.get('notices') === '1'
  useEffect(() => {
    if (!noticesParam || !recordName) return
    setNowSheet('notices')
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('notices')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [noticesParam, recordName])
  const guideHostsNow = Boolean(flowPos.here) && flowPos.index >= 0
  const runNow = (what: NowKind | 'list') => {
    if (what === 'list' || what === 'notices' || what === 'renewal') return setNowSheet(what)
    setNowSheet(null)
    if (what === 'twin') {
      const now = latestRef.current ?? record
      if (now && twins.length) setGather({ a: now, others: twins })
    } else if (what === 'news') {
      const now = latestRef.current ?? record
      if (now) openNews(now, newsDue.clients.length ? newsDue.ym : progressNow.clients.length ? progressNow.ym : undefined)
    } else if (what === 'refer') {
      const now = latestRef.current ?? record
      if (now) openRefer(now)
    } else if (what === 'uploads') setUplView('inbox')
    else if (what === 'fin') setFinOpen(true)
    else setTab('docs')
  }
  const blankFacts = useMemo(() => (record ? blankFactCount(record) : 0), [record])
  const contractAge = contractAgeShort(record?.contract.signedAt ?? '', today)

  /**
   * D-120 저장 순서 — 칸마다 바로 저장하는데, 응답이 늦게 오면 예전 값이 새 값을 덮던 문제를 막는다.
   * latestRef 는 화면에 보이는 가장 새 기록. 저장 중에 또 고치면 끝난 뒤 가장 새 기록으로 한 번 더 저장하고,
   * 늦게 온 예전 응답은 화면에 되돌려 쓰지 않는다.
   */
  const latestRef = useRef<ClientOpsRecord | null>(null)
  /** D-209: 이 업체 화면이 아직 떠 있나 — 다른 업체로 옮긴 뒤 끝난 올리기가 그 화면의 탭을 바꾸지 않게 */
  const aliveRef = useRef(true)
  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])
  /** 지금 돌고 있는 저장 — 그동안 또 고친 사람도 이 저장이 끝난 결과(됐는지)를 기다린다(D-122) */
  const loopRef = useRef<Promise<boolean> | null>(null)
  /** 업체를 빨리 옮겨 다닐 때 늦게 온 예전 업체 응답을 버린다(D-122) */
  const loadSeq = useRef(0)

  /** D-1025 아직 '저장됐다' 는 답을 못 받은 고침들(처음 것의 before = 마지막으로 확인된 기록) · 저장 못 해 걷어 낸 것들 */
  const triesRef = useRef<CommitTry[]>([])
  const failedRef = useRef<CommitTry[]>([])
  const commitRef = useRef<((next: ClientOpsRecord, typed?: boolean) => Promise<boolean>) | null>(null)
  /** 저장하지 못한 채 서버도 다시 못 읽었다 — 연결되면 저절로 맞춘다. kept = 칸에 적던 글이 남아 있다 */
  const [outOfSync, setOutOfSync] = useState<'' | 'read' | 'kept'>('')
  /** 남겨 둔 글을 저절로 다시 저장해 보는 때 — 읽기만 되고 저장이 계속 안 되면 간격을 늘린다(8초 → 1분) · told = 이미 알렸다 */
  const autoRef = useRef({ next: 0, wait: 8000, told: false })

  /**
   * D-1025 다른 곳에서 저장된 판을 이 화면에 — 아직 저장 못 하고 남겨 둔 글이 있으면 그 위에 다시 얹는다
   * (예전에는 약속 결과 · 제안서 창이 저장한 판으로 바뀌며 남겨 둔 글이 빠지고, 다음 저장이 그 글을 '저장된 것' 으로 치웠다).
   * 같은 칸이 겹치면 덮지 않고 고르기 판에서 묻는다. 돌려주는 값은 '아직 저장할 글이 남아 있나'.
   */
  const take = (found: ClientOpsRecord): boolean => {
    const kept = loopRef.current ? undefined : triesRef.current[0]
    let shown = found
    let left = false
    if (kept?.before && kept.after.id === found.id) {
      const next = keptOnto(kept.before, kept.after, found)
      if (next.conflicts.length) askClientConflict(found, kept.after, next.record, next.conflicts)
      else if (next.left) {
        left = true
        shown = next.record
      }
    }
    if (!loopRef.current) {
      triesRef.current = left ? [{ before: found, after: shown, typed: true }] : []
      setOutOfSync(left ? 'kept' : '')
      if (!left) autoRef.current = { next: 0, wait: 8000, told: false }
    }
    latestRef.current = shown
    setRecord(shown)
    return left
  }
  const takeRef = useRef(take)
  takeRef.current = take

  const load = useCallback(
    async (quiet = false) => {
      const seq = ++loadSeq.current
      const at = latestRef.current
      try {
        // 저장 실패 뒤 다시 읽을 때는 화면을 '불러오는 중' 으로 바꾸지 않는다 — 열어 둔 칸 · 적던 글이 사라지지 않게
        if (!quiet) setLoading(true)
        const items = readItemsSoon(workspaceId)
        const all = await listClients(workspaceId)
        // D-122: 업체를 읽은 뒤 직접 만든 업무 항목을 올리고, 같은 자리에서 새 칸을 채운다(목록 · 기록이 어긋나는 틈을 없앤다)
        await loadCustomServicesIntoCatalog(workspaceId, items)
        if (seq !== loadSeq.current) return
        setPeers(all)
        const hit = all.find((r) => r.id === clientId)
        const found = hit ? normalizeClientOps(hit) : null
        // 조용히 다시 읽는 사이 또 고쳤으면 그 저장이 가장 새 것이다
        if (quiet && (loopRef.current || latestRef.current !== at)) return
        setNotFound(found === null)
        const failed = failedRef.current
        failedRef.current = []
        if (!quiet || !found) {
          triesRef.current = []
          setOutOfSync('')
          latestRef.current = found
          setRecord(found)
          return
        }
        const left = takeRef.current(found)
        // D-1025 답만 못 받았던 것이면 그렇다고 — 또 누르지 않게
        if (failed.some((t) => alreadyIn(t, found))) showToast('조금 전에 누른 것이 저장돼 있었어요 — 또 누르지 않아도 돼요.')
        // 남겨 둔 글을 다시 저장 — 저장만 계속 안 되는 때에 쉬지 않고 되풀이하지 않게 간격을 둔다
        if (!left || Date.now() < autoRef.current.next || !latestRef.current) return
        const auto = autoRef.current
        autoRef.current = { ...auto, next: Date.now() + auto.wait, wait: Math.min(auto.wait * 2, 60_000) }
        void commitRef.current?.(latestRef.current, true)
      } catch (cause) {
        if (!quiet) showToast(cause instanceof Error ? cause.message : '불러오지 못했습니다.')
      } finally {
        if (!quiet && seq === loadSeq.current) setLoading(false)
      }
    },
    [workspaceId, clientId, showToast],
  )

  useEffect(() => {
    void load()
  }, [load])

  /*
   * D-210: 다른 기기 · 다른 창에서 고친 것을 덮지 않게 — 이 화면을 한동안 떠났다가 돌아오면(탭 · 앱 전환)
   * 저장된 기록을 다시 읽어 더 새 것이면 바꿔 둔다. 예전에는 PC 에 열어 둔 화면이 휴대폰에서 한 입금 확인을
   * 모른 채 다음 약속을 고치며 통째로 저장해, 입금 확인이 말없이 되돌아갔다. 저장 중일 때는 건드리지 않는다.
   */
  useEffect(() => {
    let hiddenAt = 0
    const onVisible = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
        return
      }
      if (hiddenAt === 0 || Date.now() - hiddenAt < 5000) return
      hiddenAt = 0
      void (async () => {
        try {
          const mine = latestRef.current
          const all = await listClients(workspaceId)
          const hit = all.find((r) => r.id === clientId)
          if (!hit || !mine || loopRef.current || !aliveRef.current) return
          // 읽는 사이 이 화면에서 고친 것이 있으면 덮지 않는다 — 그 저장 결과가 최신이다
          if (latestRef.current !== mine) return
          if ((hit.updatedAt ?? '') > (mine.updatedAt ?? '')) {
            takeRef.current(normalizeClientOps(hit))
            showToast('다른 곳에서 고친 내용이 있어 새로 불러왔습니다.')
          }
        } catch {
          // 못 읽어도 화면은 그대로 둔다(다음에 돌아올 때 다시)
        }
      })()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [workspaceId, clientId, showToast])

  // D-187: 등록 창에서 넘겨받은 서류가 있으면 업체를 읽은 뒤 바로 '서류 올리기' 를 연다(한 번만 꺼낸다)
  useEffect(() => {
    if (!record || record.id !== clientId) return
    const take = () => {
      const docs = takeHandedDocs(clientId)
      if (docs.length === 0) return
      setHandedDocs(docs)
      setAutoUploadOpen(true)
      setUploadShow((n) => n + 1)
    }
    take()
    // D-893 이 화면이 열려 있는 동안 맡겨진 서류(오른쪽 AI 도우미에 붙이고 '서류함에 넣어 줘')도 바로 받는다
    const onHanded = (e: Event) => {
      if ((e as CustomEvent<string>).detail === clientId) take()
    }
    window.addEventListener(HANDED_EVENT, onHanded)
    return () => window.removeEventListener(HANDED_EVENT, onHanded)
  }, [record, clientId])

  // D-627 고객 플랫폼 연결 여부 칩은 머리에서 뺐다(고객 플랫폼 탭이 그대로 보여 준다) — 헤더용으로 따로 읽지 않는다

  const askStopRef = useRef<ReturnType<typeof useStopWhy>['ask'] | null>(null)
  const commit = useCallback(
    (next: ClientOpsRecord, /** 칸에 바로 적는 글 — 저장이 안 돼도 화면에서 걷어 내지 않는다 */ typed = false): Promise<boolean> => {
      const before = latestRef.current
      triesRef.current.push({ before, after: next, typed })
      latestRef.current = next
      setRecord(next)
      // D-1011 계약 · 이탈 · 보류로 바뀐 저장이면 열려 있던 '영업 제안 반응 확인' 할 일도 끝낸다(저장된 뒤에 · 되돌리면 다시 연다)
      const settle = (run: Promise<boolean>): Promise<boolean> => {
        void run.then((ok) => {
          if (!ok) return
          void settleOfferFollow(workspaceId, before, next)
          void settleApplyPrep(workspaceId, before, next).then((did) => did && setJournalTick((n) => n + 1)) // D-1065 접수한 공고의 '신청 준비' 할 일
          const leftTodos = () => { if (justLeft(before, next)) void askLeftTodos(workspaceId, next.id, showToast, () => setJournalTick((n) => n + 1)) }
          // D-1118 이탈 · 보류로 옮겼으면 왜인지 먼저 한 번(보관 · 종료에는 묻지 않는다)
          if (justParked(before, next)) askStopRef.current?.(next, { after: leftTodos })
          else leftTodos() // D-1061 보관 · 이탈 · 종료한 곳의 남은 할 일
        })
        return run
      }
      // 이미 저장 중이면 그 저장이 끝난 뒤 가장 새 기록으로 이어서 저장한다(아래 반복).
      // D-122: 기다린 사람에게도 '됐다' 를 미리 말하지 않는다 — 같은 결과를 기다려 받는다(실패하면 적던 칸이 남는다)
      if (loopRef.current) return settle(loopRef.current)
      const run = (async (): Promise<boolean> => {
        await Promise.resolve() // loopRef 에 먼저 걸고 시작한다
        try {
          // SYNC-2(D-547) 글자마다 저장하는 화면이라, 앞 저장이 도는 사이 친 글자는 그 앞 판(옛 판)에서 나온다.
          // D-1022 '그 사이 고친 것만' 저장된 판에 얹는 일은 saveClient 가 한다(넘긴 기록의 표시로 무엇을 보고 고쳤는지 안다) —
          //   여기서 한 번 더 얹으면, 세 번째 글자부터 다른 기기가 고친 칸을 '내가 되돌린 것' 으로 읽었다.
          for (;;) {
            const target: ClientOpsRecord | null = latestRef.current
            if (!target) break
            const sending = triesRef.current.length
            let saved: ClientOpsRecord
            try {
              saved = await saveClient(target)
            } catch (cause) {
              // 겹쳐서 막히는 사이 더 적었으면 그 글까지 담아 다시 묻는다(고르기 판의 '내가 고친 것' 이 앞 글자까지만 들고 있지 않게)
              if (cause instanceof ClientSaveConflictError && cause.conflicts.length > 0 && latestRef.current !== target) continue
              throw cause
            }
            triesRef.current = triesRef.current.slice(sending)
            if (latestRef.current === target) {
              setOutOfSync('')
              autoRef.current = { next: 0, wait: 8000, told: false }
              latestRef.current = saved
              setRecord(saved)
              setSavedAt(Date.now())
              break
            }
          }
          return true
        } catch (cause) {
          // SYNC-2(D-547) 같은 칸이 겹쳤으면 화면 위 고르기 판이 알린다 — 같은 말을 또 띄우지 않는다(먼저 저장된 내용을 보여 주고, 고르면 그 판으로 바뀐다)
          // D-1025 저장이 안 됐으면 화면도 저장 전으로 — 예전에는 다시 읽기마저 실패하면 저장 안 된 받을 돈 줄이 저장된 것처럼 남고, 다시 누르면 두 줄이 됐다
          const offline = answerLost(cause)
          const tries = triesRef.current
          // 칸에 적던 글은 까닭이 무엇이든 남긴다 — 겹친 칸이면 고르기 판이 그 글을 들고 있다
          const asked = cause instanceof ClientSaveConflictError && cause.conflicts.length > 0
          if (latestRef.current && tries.length) {
            const back = withoutFailed(latestRef.current, tries, !asked)
            latestRef.current = back.record
            setRecord(back.record)
            triesRef.current = back.kept ? [{ before: tries[0].before, after: back.record, typed: true }] : []
            failedRef.current = tries.filter((t) => !t.typed)
            setOutOfSync(back.kept ? 'kept' : 'read')
          }
          const kept = triesRef.current.length > 0
          const told = autoRef.current.told
          autoRef.current.told = kept
          if (cause instanceof ClientSaveConflictError) {
            if (cause.conflicts.length === 0 && !(kept && told)) showToast(`${cause.message}.`)
          } else if (kept) {
            // 저절로 다시 해 보는 동안 같은 말을 되풀이하지 않는다(위쪽 '아직 저장 전' 줄이 그대로 있다)
            if (!told) showToast(offline ? '아직 저장하지 못했어요 — 적은 글은 그대로 두었어요. 연결되면 저절로 저장할게요.' : `${errorText(cause, '저장하지 못했어요')} — 적은 글은 그대로 두었어요. 잠시 뒤 다시 저장해 볼게요.`)
          }
          else showToast(offline ? '인터넷 연결이 끊긴 것 같아요 — 저장하지 못해 저장 전으로 되돌렸어요. 연결되면 다시 눌러 주세요.' : `${errorText(cause, '저장하지 못했어요')} — 저장 전으로 되돌렸어요.`)
          void load(true)
          return false
        } finally {
          loopRef.current = null
        }
      })()
      loopRef.current = run
      return settle(run)
    },
    [showToast, load, workspaceId],
  )
  commitRef.current = commit
  // D-1118 이탈 · 보류로 옮기면 왜인지 — 저장은 이 화면의 저장 길로(그 사이 적던 글을 덮지 않게)
  const stopWhy = useStopWhy({
    showToast,
    onLighter: offerEnabled ? (r) => openOffer(r) : undefined,
    save: async (id, edit) => {
      const now = latestRef.current
      if (!now || now.id !== id) return editClient(workspaceId, id, edit)
      const next = edit(now)
      if (next !== now && !(await commit(next))) throw new Error('')
      return latestRef.current ?? next
    },
  })
  askStopRef.current = stopWhy.ask
  // 말로 이탈 · 보류로 옮긴 뒤 · 다른 화면의 '왜 안 됐는지 적기' — 들어온 그때 한 번(주소 값은 바로 지운다)
  const stopParam = searchParams.get('stop') === '1'
  const { ask: askStop } = stopWhy
  useEffect(() => {
    if (!stopParam || !record?.companyName) return
    if (latestRef.current) askStop(latestRef.current, { force: true })
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('stop')
        return next
      },
      { replace: true },
    )
  }, [stopParam, record?.companyName, askStop, setSearchParams])

  // D-1025 서버를 다시 못 읽은 채면 — 연결되는 대로(또는 8초마다) 저절로 맞추고, 남겨 둔 글을 저장한다. 그 전에 나가려 하면 한 번 묻는다
  useEffect(() => {
    if (!outOfSync) return
    const again = () => void load(true)
    const online = () => {
      autoRef.current.next = 0
      again()
    }
    const timer = window.setInterval(again, 8000)
    window.addEventListener('online', online)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', online)
    }
  }, [outOfSync, load])
  // 창을 닫을 때도 · 앱 안에서 다른 화면으로 갈 때도 묻는다 — 옮기면 남겨 둔 글을 저장해 줄 화면이 없어진다
  const { blocker: leaving } = useUnsavedChangesGuard(outOfSync === 'kept')

  /**
   * D-489 '무슨 서류인가요?' 로 맞는 칸에 옮기면 그 파일을 다시 읽어 회사 정보로(사업자등록증 → 번호 · 설립일 …).
   * 값 넣기 규칙(검산 · 다른 회사 · 이미 적힌 값과 다르면 묻기)은 서류 올리기와 같다. 파일이 클라우드에 있을 때만.
   */
  /** D-1083 이 업체 것이 맞다 — 그 이름을 기억하고 서류를 다시 읽는다 */
  const keepHere = async (key: DocumentKey) => {
    if (keepingDoc || !clientId) return
    setKeepingDoc(key)
    try {
      const { keepDocHere } = await import('../services/docTransfer')
      const out = await keepDocHere(workspaceId, clientId, key)
      adoptSaved(out.record)
      showToast(out.entered ? `이 업체 서류로 읽어 회사 정보 ${out.entered}개를 채웠어요.` : '이 업체 서류로 뒀어요 — 다음부터 이 이름은 묻지 않아요.')
    } catch {
      showToast('저장하지 못했어요 — 다시 눌러 주세요.')
    } finally {
      setKeepingDoc('')
    }
  }

  const moveAndReread = (next: ClientOpsRecord, to: string, key: DocumentKey) => {
    void commit(next).then(async (ok) => {
      if (!ok) return
      showToast(`'${to}' 칸으로 옮겼습니다.`)
      const { rereadMovedDoc } = await import('../services/docMoveReread')
      const start = latestRef.current ?? next
      const out = await rereadMovedDoc(start, key)
      if (!out || out.record === start) return
      // D-1022 읽는 몇 초 사이 적은 메모 · 돈을 옛 기록으로 덮지 않는다 · 그 사이 다른 업체로 옮겼으면 이 화면에 넣지 않는다
      const now = latestRef.current
      if (now && now.id !== start.id) return
      if (await commit(ontoNow(start, out.record, now ?? start))) showToast(out.entered > 0 ? `옮긴 서류를 다시 읽어 회사 정보 ${out.entered}개를 채웠습니다.` : '옮긴 서류를 다시 읽었습니다 — 확인할 것이 있으면 맞춤 추천에 보여요.')
    })
  }

  /**
   * SYNC-2(D-547) 다른 곳 고침과 합쳐 저장했거나 · 겹친 칸을 골라 저장했으면 이 화면도 그 판으로(다른 칸 · 다른 창에서 저장한 것도).
   * 이 화면이 저장하는 중이면 건드리지 않는다 — 그 저장이 끝나며 맞춘다.
   */
  useEffect(
    () =>
      onClientSaveNews((n) => {
        // SYNC-6 'saved'(목록 화면용 — 저장마다 온다)는 듣지 않는다: 이 화면은 예전 그대로 합쳐 저장 · 고른 뒤만 맞춘다(제 저장은 제가 받는다)
        // D-1007 'refreshed' — 다른 화면에서 저장한 약속 결과를 되돌리면(알림 띠 · '방금 거 취소해 줘') 이 화면이 옛 기록으로 되덮지 않게
        if (n.kind === 'refreshed' && n.record.id === clientId) return adoptSaved(n.record)
        if ((n.kind !== 'merged' && n.kind !== 'resolved') || n.record.id !== clientId || loopRef.current) return
        takeRef.current(n.record)
        setSavedAt(Date.now())
      }),
    [clientId, adoptSaved],
  )

  /** 지금 화면의 가장 새 기록 — 기다린 뒤(파일 올리기 등) 이것에 얹어 저장한다 */
  const current = useCallback((): ClientOpsRecord | null => latestRef.current ?? record, [record])

  /** D-122: 계약 완료 확인 시트 — 영업 카드 · 계약 단계에서 '계약 완료' 를 고르면 */
  const [closing, setClosing] = useState<ContractCloseDraft | null>(null)
  const [allRecords, setAllRecords] = useState<ClientOpsRecord[]>([])
  const openClose = async () => {
    if (!record) return
    // D-210: 다른 업체 기록을 먼저 읽고 초안을 만든다 — 소개자가 늘 받던 영업자 수수료가 처음 열 때도 채워지게
    // (예전에는 목록을 읽기 전에 창이 열려 처음 한 번은 비어 있었다. 보드에서는 채워졌다)
    let all = allRecords
    if (all.length === 0) {
      try {
        all = await listClients(workspaceId)
        setAllRecords(all)
      } catch {
        all = []
      }
    }
    // 목록을 읽는 사이 저장된 것(방금 만든 제안서)이 있으면 그 판으로
    const now = latestRef.current?.id === record.id ? latestRef.current : record
    setClosing(contractCloseDraft(now, { today, records: all.length > 0 ? all : [now] }))
  }
  // D-1012 ?contract=1 — 제안서 창 · 미팅 준비의 [계약 완료 창 열기]
  const contractParam = searchParams.get('contract') === '1'
  useEffect(() => {
    if (!contractParam || !recordName) return
    void openClose()
    setSearchParams(
      (cur) => {
        const next = new URLSearchParams(cur)
        next.delete('contract')
        return next
      },
      { replace: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [contractParam, recordName])

  /**
   * 계약 단계 변경 — 인라인 select 와 더보기 시트가 함께 쓴다.
   * D-122: 영업 단계도 함께 맞춘다. 예전에는 여기서 계약 완료로 바꿔도 영업 보드에는 3차 클로징으로 남아
   * 같은 업체가 계약 고객이면서 '진행 중' 으로 세였다. 계약 전으로 되돌리면 영업은 클로징으로.
   */
  const changeStage = (stage: ContractStage, direct = false) => {
    if (!record) return
    const before = contractStageOf(record.status)
    if (before === stage) return
    if (stage === 'signed' && before === 'pre' && !direct) {
      openClose()
      return
    }
    // D-210: '단계만 옮기기' 로 계약 완료가 되어도 계약일이 비지 않게(오늘) — 보드에서 옮길 때와 같게.
    // 계약일이 없으면 머리줄 · 목록의 계약 기간 · 계약 1주년 안부가 빠졌다
    const signedAt = stage === 'signed' && before === 'pre' && !record.contract.signedAt ? today : record.contract.signedAt
    // D-1040 계약을 되돌리면 영업은 클로징으로 — 영업 칸이 없던(바로 계약 고객으로 등록한) 업체도 같은 자리로(되돌렸다는 기록이 남아야 남은 돈을 묻는다)
    const from = stage === 'pre' && salesStageOf(record) === 'contracted' ? withSalesStage(record, 'closing') : record
    let next = withActivity(
      { ...from, status: statusForStage(stage), contract: { ...from.contract, signedAt } },
      'profile',
      `계약 단계 · ${CONTRACT_STAGE_LABEL[before]} → ${CONTRACT_STAGE_LABEL[stage]}`,
    )
    const sales = salesStageOf(next)
    if (stage !== 'pre' && sales !== 'contracted' && record.sales) next = withSalesStage(next, 'contracted')
    const left = leftToast(next)
    // D-1051 계약 완료를 잘못 눌렀다가 되돌린 것이면 그때 넣은 돈 · 시작한 업무 · 계약일까지 그 자리에서 한 번에(부탁한 서류가 있으면 할 일도 걸려 있어 '확인할 것' 에서)
    const w = leftWorkOf(next)
    void commit(next).then((ok) => {
      if (!ok || !left) return
      if (!w || w.as !== 'undone' || w.requests.length) return showToast(left)
      showToast(`계약 전으로 되돌렸어요 — ${leftWhat(w)}${josa(leftWhat(w), '은/는').slice(leftWhat(w).length)} 남아 있어요`, {
        label: '같이 빼기',
        onClick: () => {
          const now = latestRef.current
          if (!now || now.id !== next.id) return
          const cleaned = withLeftDropped(now, { id: w.id, feeIds: w.fees.map((x) => x.id), reqIds: [], works: w.works }, today)
          if (cleaned === now) return showToast('그 사이 바뀌었어요 — 수금 탭에서 지금 상태를 봐 주세요')
          void commit(cleaned).then((done) => {
            if (done) showToast('계약할 때 넣은 것을 뺐어요 — 무엇을 뺐는지는 활동 기록에 있어요')
          })
        },
      })
    })
  }

  /** D-1051 지우는 업체의 남은 할 일은 끝낸 것으로 — 업체만 사라지고 '○○ 서류 받기' 가 오늘 화면에 이름 없이 남았다. 못 지웠으면 다시 연다 */
  const deleteWithTodos = async () => {
    if (!record) return
    const { setTodosDone } = await import('../services/journalService')
    const open = (await listJournalFor(workspaceId, record.id).catch(() => [])).filter((e) => (e.entryType === 'follow_up' || !!e.dueDate) && !e.completed)
    const done = open.length ? await setTodosDone(workspaceId, open.map((e) => e.id), true) : []
    try {
      await deleteClient(record)
    } catch (cause) {
      if (done.length) await setTodosDone(workspaceId, done, false).catch(() => undefined)
      throw cause
    }
  }
  const receivedSum = useMemo(() => (record?.fees ?? []).filter((f) => f.receivedAt).reduce((n, f) => n + (keptOf(f) ?? 0), 0), [record])

  // D-144: 급한 것 먼저(심각 → 주의 → 남은 날)
  const alerts = useMemo(() => {
    const SEV: Record<string, number> = { critical: 0, warning: 1, info: 2 }
    return (record ? buildClientAlerts(record, today) : []).sort((a, b) => (SEV[a.severity] ?? 3) - (SEV[b.severity] ?? 3) || (a.daysLeft ?? 999) - (b.daysLeft ?? 999))
  }, [record, today])
  /** D-192: 접힌 목차 옆 숫자 · 한 줄 요약 */
  const factCount = useMemo(() => (record ? factNumbersCount(record) : { filled: 0, toConfirm: 0 }), [record])
  const contractLine = useMemo(() => {
    if (!record) return ''
    const c = summarizeContract(record.contract, today)
    // D-684 끝나는 날이 60일 안이거나 지났으면 접힌 줄에도(그 밖에는 펼쳐야 보임)
    const ends = renewalState(record.contract, today)
    const endsLine = ends && ends.daysLeft <= 60 ? `계약 끝 ${Number(ends.endsAt.slice(5, 7))}/${Number(ends.endsAt.slice(8, 10))}(${renewalWhen(ends.daysLeft)})` : ''
    return [c.kindLabel, c.moneyText, c.ageText, endsLine].filter((v) => v !== '').join(' · ')
  }, [record, today])

  /** 다음 행동이 늦었는지 — 늦었을 때만 색을 쓴다 */
  const nextActionDaysLeft = record?.nextActionDueDate ? daysLeftFrom(today, record.nextActionDueDate) : null
  const nextActionTone: Tone =
    nextActionDaysLeft === null ? 'neutral' : nextActionDaysLeft < 0 ? 'danger' : nextActionDaysLeft <= 3 ? 'warning' : 'brand'

  /** 지금 손대고 있는 업무 (완료·보류 제외) */
  const startedServices = useMemo(
    () =>
      record
        ? SERVICES.filter(
            (m) => isServiceStarted(serviceStateOf(record.services, m.key).status) && serviceStateOf(record.services, m.key).status !== 'done',
          )
        : [],
    [record],
  )

  /**
   * D-1013 업무 탭 줄 순서 — 직접 만든 업무 항목은 작업공간이 함께 쓰는 목록이라, 다른 업체와 계약하며 만든 일이 이 업체에도 '시작 전' 으로 있다.
   * 기본 업무 여섯 가지를 쓰지 않는 계정은 이 업체에서 손댄 업무를 먼저, 나머지는 [다른 업무 항목] 으로 접는다(대표 화면은 예전 순서 그대로).
   * 순서는 탭을 열 때 · 항목 수가 바뀔 때만 다시 정한다 — 상태를 고르는 순간 줄이 튀지 않게(D-558 과 같은 규칙).
   */
  const workKeysSig = SERVICES.map((s) => s.key).join('|')
  /** 업무 탭에서 추가 계약을 저장하면 새로 시작한 업무가 접힌 채 남지 않게 다시 정한다 */
  const [workRound, setWorkRound] = useState(0)
  const workOrder = useMemo(() => {
    const touched = new Set(record ? SERVICES.filter((s) => isServiceTouched(record.services[s.key])).map((s) => s.key) : [])
    if (!builtinServicesHidden() || touched.size === 0) return { list: [...SERVICES], first: 5 }
    return { list: [...SERVICES.filter((s) => touched.has(s.key)), ...SERVICES.filter((s) => !touched.has(s.key))], first: Math.min(5, touched.size) }
  }, [workKeysSig, tab, record?.id, workRound]) // eslint-disable-line react-hooks/exhaustive-deps

  /** 가장 급한 업무 하나 — 업무 탭에서 이것만 펼친 채로 시작한다 */
  const firstUrgentKey = useMemo(() => {
    if (!record) return null
    for (const m of SERVICES) {
      const st = serviceStateOf(record.services, m.key)
      if (!isServiceOpen(st.status)) continue
      const blocked = isServiceStarted(st.status) && missingDocumentsFor(record, m.key, today).length > 0
      const left = st.dueDate ? daysLeftFrom(today, st.dueDate) : null
      if (blocked || (left !== null && left < 0)) return m.key
    }
    return null
  }, [record, today])

  const paidAmount = useMemo(
    // 받은 돈도 내 몫으로 센다 (D-74)
    () => (record ? record.fees.filter((f) => f.receivedAt !== null).reduce((s, f) => s + netAmountOf(f), 0) : 0),
    [record],
  )
  const progress = useMemo(() => (record ? clientOpsProgress(record, today) : null), [record, today])

  /** 지금 착수한 업무가 필요로 하는데 없는 서류 (서류함 상단 고정) */
  const urgentDocs = useMemo(() => {
    if (!record) return new Set<DocumentKey>()
    const set = new Set<DocumentKey>()
    for (const s of SERVICES) {
      if (!isServiceStarted(serviceStateOf(record.services, s.key).status)) continue
      for (const d of missingDocumentsFor(record, s.key, today)) set.add(d.key)
    }
    return set
  }, [record, today])

  // D-558 대표: "받음 · 안 받음을 누르면 칸이 위로 올라가 헷갈려 — 그 자리에서 상태만" — '지금 필요' 칸을 위로 올리는 순서는
  //   서류함을 열 때 · 칸이 늘거나 줄 때 · 탭을 다시 열 때만 다시 정한다(체크를 바꿔도 칸은 제자리)
  const docKeysSig = record ? allDocumentMetas(record).map((m) => m.key).join('|') : ''
  const orderUrgent = useMemo(() => urgentDocs, [docKeysSig, tab]) // eslint-disable-line react-hooks/exhaustive-deps
  /**
   * D-895 대표(2026-12-11): "벤처기업확인서를 넣었는데 서류 탭엔 사업자등록증 · 등기부만 보여 '또 안 들어갔네' 했다 — [더 보기] 를 누르니 그제야 있었다."
   * 최근 7일 안에 파일을 넣은 칸은 '지금 필요' 다음 자리로(처음 보이는 다섯 칸 안에) — 순서는 지금 필요와 같이 서류함을 열 때만 다시 정한다(D-558 · 넣는 순간 칸이 튀지 않게)
   */
  const recentDocs = useMemo(() => (record ? recentUploads(record, today) : new Map<string, number>()), [docKeysSig, tab]) // eslint-disable-line react-hooks/exhaustive-deps
  /** '오늘 받음' 글 · 첫 화면에 보일 칸은 지금 기록 그대로(칸 순서만 위처럼 열 때 정한다) */
  const recentNow = useMemo(() => (record ? recentUploads(record, today) : new Map<string, number>()), [record, today])
  // D-896 고른 칸 — 아직 안 받은 것 · 파일이 있는 것(있는 칸만 센다 — 그새 없어진 칸은 뺀다)
  const pickedKeys = docPick && record ? [...docPick].filter((k) => allDocumentMetas(record).some((m) => m.key === k)) : []
  const pickedNotGot = record ? pickedKeys.filter((k) => !record.documents[k as DocumentKey]?.received && !record.documents[k as DocumentKey]?.fileName) : []
  const pickedWithFile = record ? pickedKeys.filter((k) => !!record.documents[k as DocumentKey]?.fileName) : []
  const markPickedGot = () => {
    if (!record || pickedNotGot.length === 0) return
    let next = record
    for (const k of pickedNotGot) next = withDocument(next, k as DocumentKey, { received: true })
    void commit(next).then((ok) => {
      if (!ok) return
      showToast(`서류 ${pickedNotGot.length}개를 받음으로 표시했습니다.`)
      setDocPick(null)
    })
  }
  const removePicked = () => {
    if (!record || pickedWithFile.length === 0) return
    let next = record
    for (const k of pickedWithFile) next = withoutDocumentFile(next, k as DocumentKey, { withDoc: withDocument, withoutCustom: withoutCustomDocument })
    void commit(next).then((ok) => {
      if (!ok) return
      showToast(`서류 ${pickedWithFile.length}개의 파일을 서류함에서 지웠습니다.`)
      setDocPick(null)
    })
  }

  /** D-512 요청한 뒤 아직 안 온 서류 칸 — 칸 알약 '요청함 · N일째' */
  const reqKeys = useMemo(() => (record ? pendingDocKeys(record, today) : new Map<DocumentKey, { days: number; due: string; renew: boolean }>()), [record, today])
  // D-518 받은 서류에서 읽었지만 아직 확인하지 않은 정보 — 칸마다 몇 개
  const reviewKeys = useMemo(() => (record ? docReviewCounts(record) : new Map<DocumentKey, number>()), [record])
  /** D-518 '확인할 정보' — 맞춤 추천 탭의 확인 칸으로 */
  const goReview = () => {
    setTab('smart')
    window.setTimeout(() => document.getElementById('fact-inbox')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 120)
  }

  const [todoOpen, setTodoOpen] = useState(false)
  // D-1048 이 업체에 적던 할 일이 남아 있으면 칸을 연 채로
  const [todoFor, setTodoFor] = useState('')
  if (record && todoFor !== record.id) {
    setTodoFor(record.id)
    setTodoOpen(todoDraftKept(`c.${record.id}`))
  }
  const [doingOpen, setDoingOpen] = useFold('overview.doing', false)
  const [docsAll, setDocsAll] = useFold('docs.all', false)
  const [docCustomOpen, setDocCustomOpen] = useFold('docs.custom', false)
  const [docHints] = useFold('docs.hints', false)
  const [workFirstOpen] = useFold('work.first', false)
  // D-627 업무 목록은 처음 5개(눌러서 들어온 업무는 늘) — [n개 더 보기]
  const [workAll, setWorkAll] = useFold('work.all', false)
  const prospect = record ? isProspect(record) : false

  useEffect(() => {
    if (!focusedService) return
    focusedCardRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [focusedService, tab])

  if (loading) return <p className="px-1 py-10 text-[1rem] text-slate-500">불러오는 중…</p>
  // D-1068 못 읽은 것과 없는 것을 가른다 — 예전에는 서버가 잠깐 안 될 때도 '이미 삭제된 업체입니다' 라고 했다
  if (!notFound && (!record || !progress)) return <LoadFailed onRetry={() => void load()} />
  if (notFound || !record || !progress) {
    return (
      <NotFoundState
        title="업체를 찾을 수 없습니다"
        description="주소가 잘못되었거나 이미 삭제된 업체입니다."
        backTo="/ops/clients"
        backLabel="고객 관리 현황으로"
      />
    )
  }

  const uploadable = canUploadFiles()

  const onPickFile = async (key: DocumentKey, file: File | undefined) => {
    if (!file) return
    try {
      // D-120: 파일을 올리는 동안 고친 것이 있어도 덮지 않게 — 올린 뒤의 가장 새 기록에 얹는다
      const patch = await storeDocumentFile(record, key, file)
      const base = current() ?? record
      // D-209: 파일을 '바꾸면' 옛 발급일 · 유효기간 끝을 물려받지 않는다(새 서류가 옛 만료일로 '만료됨' 이 됐다).
      // 파일 없이 적어 둔 발급일에 스캔본을 처음 붙일 때는 그대로 둔다. 새 파일에서 날짜를 읽으면 아래에서 다시 넣는다.
      const hadFile = Boolean(base.documents[key]?.fileName || base.documents[key]?.storagePath)
      // D-204: 칸에서 파일 하나를 고르면 폴더 정보는 그대로 둔다(같은 서류를 새 파일로 바꾼 것 — 폴더로 보기에서 제자리)
      const ok = await commit(withDocument(base, key, hadFile ? { ...patch, issuedAt: '', validUntil: undefined } : patch))
      // D-209: 저장에 실패하면 '보관했습니다' 라고 하지 않는다(실패 알림은 저장 쪽이 띄운다)
      if (!ok) return
      showToast(hadFile ? '새 파일로 바꿨습니다 — 발급일은 새 서류에서 다시 읽거나 적어 주세요.' : '파일을 보관했습니다.')
      // D-144: 올린 서류를 읽어 — 확실한 회사 정보는 바로 넣고, 애매한 것은 까닭과 함께 묻는다 · 크레탑 · 명부는 그 엔진이 읽는다
      const reader = ok ? await import('../services/docTextExtract') : null
      if (reader && reader.canExtractText(file)) {
        // D-432 못 읽은 까닭이 사람 말이면(아이폰 HEIC · 암호 문서) 알린다 — 파일은 이미 칸에 보관됨
        const res = await reader.extractTextFromFile(file).catch((e: unknown) => {
          if (e instanceof reader.OfficeReadError) showToast(`파일은 보관했어요. ${e.message}`)
          return null
        })
        if (res?.note) showToast(res.note)
        if (res && res.text.trim()) {
          // D-209: 새 서류에 찍힌 발급일 · 유효기간 끝을 그 칸에(사람이 그새 적었으면 그대로)
          const dated = placeDocument({ text: res.text, fileName: file.name }, allDocumentMetas(current() ?? record).filter((m) => m.needsFile))
          const now0 = current() ?? record
          if ((dated.issuedAt || dated.validUntil) && !now0.documents[key]?.issuedAt && !now0.documents[key]?.validUntil) {
            await commit(withDocument(now0, key, { ...(dated.issuedAt ? { issuedAt: dated.issuedAt } : {}), ...(dated.validUntil ? { validUntil: dated.validUntil } : {}) }))
          }
          const latest = current() ?? record
          const { analyzeUploadedDocs } = await import('../services/docAutoAnalyze')
          const out = await analyzeUploadedDocs(latest, [{ key, fileName: file.name, text: res.text, method: res.ocrPages?.length ? 'ocr' : res.method, docSure: true }], { now: nowIso(), today: todayLocalDate(), makeId: generateId })
          const sm = out.summary
          if ((sm.entered.length || sm.flagged.length || sm.cretop || sm.roster) && (await commit(out.record))) {
            // D-345 판정 비교는 칸에 파일을 넣기 전 기록과
            setLastBatch({ ...sm, before: base })
            showToast(
              [sm.entered.length ? `바로 넣은 정보 ${sm.entered.length}건` : '', sm.flagged.length ? `확인할 정보 ${sm.flagged.length}건` : '', sm.cretop ? '크레탑 분석 붙임' : '', sm.roster ? '명부 진단 붙임' : '']
                .filter(Boolean)
                .join(' · ') + ' — 맞춤 추천에서 보세요.',
            )
          }
          for (const w of sm.warnings) showToast(w)
        }
      }
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '파일을 보관하지 못했습니다.')
    }
  }

  const cardOpen = (key: ServiceKey, auto: boolean) => openCards[key] ?? (key === focusedService ? true : auto)
  const toggleCard = (key: ServiceKey, auto: boolean) =>
    setOpenCards((s) => ({ ...s, [key]: !(s[key] ?? auto) }))

  /* ---- D-656 서류 받기 한 길 — 요청 문구 ↔ 올리기 링크 ↔ 회신 대기 ---- */

  /** 링크를 만들거나 · 바꾸거나 · 닫으면 업체 기록의 사본도 같이(다시 부탁 문구 · 오늘 '보낼 안내' 가 주소를 붙인다). 같으면 저장하지 않는다 */
  const syncUploadHint = (link: Parameters<typeof hintFromLink>[0], again?: Record<string, string>) => {
    const base = current() ?? record
    const next = withUploadHint(base, link, again)
    if (sameHint(base.uploadHint, next.uploadHint)) return
    void commit(next)
  }

  /** 요청을 보냈다 — 3일 뒤 '받았는지 확인' 할 일 + 서류함 '요청함'(services/docRequests recordRequestSent 한 길). 링크 판 · 미팅 메모는 dedupe */
  const sendRequest = (title: string, text: string, dedupe: boolean, due = addDaysLocal(today, 3), self?: readonly string[]): Promise<string | false> =>
    recordRequestSent({
      title,
      text,
      today,
      due,
      nowIso: nowIso(),
      newId: generateId(),
      dedupe,
      current: () => current() ?? record,
      commit,
      createTodo: (content, due) => createJournalEntry(workspaceId, userId, { entryType: 'follow_up', entryDate: today, content, clientId: record.id, dueDate: due }),
      self,
    })
  /** D-1131 내가 떼기로 한 서류 — 내 할 일 한 줄(같은 줄이 열려 있으면 그대로) */
  const selfTodo = async (label: string): Promise<void> => {
    const content = `${label} 떼기 — ${selfDocAt(label) || '발급처'}`
    try {
      const open = (await listJournalFor(workspaceId, record.id)).some((e) => !e.completed && e.entryType === 'follow_up' && e.content === content)
      if (!open) await createJournalEntry(workspaceId, userId, { entryType: 'follow_up', entryDate: today, content, clientId: record.id, dueDate: today })
      showToast(`${label} — 내 할 일에 넣었어요`)
    } catch {
      showToast('할 일은 넣지 못했어요 — 업무 일기에 직접 적어 주세요.')
    }
  }

  const oldDocs = contractStageOf(record.status) === 'signed' && !record.archivedAt && !askedIn(record, docSeason(today)) ? yearDocsOf(record, today) : []
  /** 새 요청 문구인가(다시 요청 문구는 resendText 가 주소를 이미 붙인다) */
  const isRequestMessage = Boolean(message && /요청/.test(message.title) && !message.resendId)
  /** 열린 올리기 링크가 있으면 요청 문구 끝에 주소 한 줄 */
  // 지난번에 내가 떼기로 한 것은 새 글에서도 처음부터 뺀다
  const taken = message && isRequestMessage ? selfTaken(record).filter((l) => requestLinesOf(message.text).some((x) => x.label === l)) : []
  const askMine = [...new Set([...taken, ...(message?.mine ?? [])])]
  const askText = message ? withoutAsked(message.text, askMine) : ''
  const askLabels = message && (isRequestMessage || message.resendId) ? requestLinesOf(askText).map((l) => l.label) : []
  const askOffice = message?.office ?? !!message?.resendId
  const messageText = message ? ((t) => (askOffice ? withTaxOffice(t, record.companyName, askLabels) : t))(isRequestMessage ? withUploadLine(askText, record, today) : askText) : ''
  /** 링크가 아직 없으면 문구 창에서 바로 만들어 붙인다 — 문구의 서류 가운데 서류함 칸이 있는 것으로 · 14일 */
  const linkDocs = isRequestMessage && message && upl.state && workspaceId && !openHint(record, today) ? uploadDocsForRequest(record, askText) : []
  const linkTool = linkDocs.length
    ? {
        label: '올리기 링크 붙이기',
        run: async (): Promise<string | false> => {
          if (!workspaceId) return false
          const next = await saveUploadLink(workspaceId, record.id, linkDocs, 14)
          if (next.role !== 'writer' || !next.link) return false
          const ok = await commit(withUploadHint(current() ?? record, next.link))
          return ok ? `문구 끝에 올리기 주소를 붙였어요 — 대표님이 휴대폰으로 바로 올려요(서류 ${linkDocs.length}가지 · 14일)` : false
        },
      }
    : undefined

  return (
    <div className="flex flex-col gap-5">
      <SavedBadge savedAt={savedAt} />
      <ConfirmModal
        open={leaving.state === 'blocked'}
        title="아직 저장하지 못한 글이 있어요"
        message="지금 나가면 방금 적은 글이 사라져요. 여기 있으면 잠시 뒤 저절로 다시 저장해 볼게요."
        confirmLabel="저장하지 않고 나가기"
        cancelLabel="여기 있기"
        danger
        onConfirm={() => leaving.proceed?.()}
        onCancel={() => leaving.reset?.()}
      />
      {outOfSync === 'kept' && (
        <div role="status" data-testid="unsaved-bar" className="flex flex-wrap items-center justify-between gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-2.5">
          <p className="t-body break-keep text-slate-900">
            적은 글이 <b className="font-semibold text-danger-700">아직 저장 전</b>이에요 — 연결되면 저절로 저장해요.
          </p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              autoRef.current.next = 0
              autoRef.current.told = false
              void load(true)
            }}
          >
            지금 저장
          </Button>
        </div>
      )}

      {/* 헤더 — D-696 PC(lg) 는 두 칸: 왼쪽 이름 · 연락처 · 지금 할 것 / 오른쪽 동그라미 바로가기(휴대폰처럼 이름 아래에 두면 머리가 40px 넘게 길어져 회사 정보가 첫 화면 밖으로 밀렸다) */}
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:gap-x-6">
        {/*
          U4(D-544) 돌아가는 길 하나 — 고객 관리에서 열었으면 맨 위 경로 줄(고객 관리 › 업체 › 탭)이 그 길이라 단추를 또 두지 않는다.
          다른 곳(영업 관리 · 미팅 준비 …)에서 왔을 때만 그곳으로 돌아가는 단추.
        */}
        {navFrom && (
          <button
            type="button"
            data-testid="client-back"
            onClick={goBack}
            className="tap inline-flex w-fit items-center lg:col-span-2 gap-1.5 text-[0.9375rem] font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {`${navFrom.label}로`}
          </button>
        )}
        {/*
          머리말은 세 줄로 끝낸다 — 회사명 / 연락처 / 다음 행동.
          상태 변경·보고 문구·보관·가이드는 모바일에서 '더보기' 안으로 넣는다.
        */}
        <div className="flex flex-wrap items-start justify-between gap-3 lg:col-start-1">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="t-page min-w-0 break-keep text-slate-900 [overflow-wrap:anywhere]">{record.companyName || '(이름 없음)'}</h1>
              {/* D-140: 회사명 옆에서 바로 계약 상태 바꾸기 (계약 전 · 계약 중 · 계약 완료) */}
              <ContractStageMenu status={record.status} onChange={(s) => changeStage(s)} />
              {/* D-181: 컨설턴트 고객 표시 — 대표 화면만 */}
              {!pilot && clientTypeOf(record) === 'consultant' && (
                <span data-testid="client-type-badge" className="t-meta inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 font-semibold whitespace-nowrap text-brand-700">
                  <BriefcaseBusiness aria-hidden="true" className="size-3.5" />
                  {CLIENT_TYPE_LABEL.consultant}
                </span>
              )}
              {/* D-220: 마케팅 도구에서 가상으로 만들어 보다 임시등록한 기록 */}
              {record.provisional && (
                <span
                  data-testid="client-provisional-badge"
                  title={`마케팅 도구(홈페이지 · 홍보 글)에서 임시등록${record.provisional.requestedBy ? ` · 부탁한 사람 ${record.provisional.requestedBy}` : ''} — 더보기에서 표시를 지울 수 있어요`}
                  className="t-meta inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold whitespace-nowrap text-amber-800"
                >
                  <FlaskConical aria-hidden="true" className="size-3.5" />
                  임시등록
                </span>
              )}
            </div>
            <p className="t-sub mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-500">
              <PhoneLink phone={record.contactPhone} clientId={record.id} />
              {record.contactName && <span>{record.contactName}</span>}
              {/* D-627 글자 수 한도 — 계약 기간 · 고객 플랫폼 연결은 머리에서 뺐다(개요 '업체 기록' 의 계약 · 고객 플랫폼 탭에 그대로) */}
            </p>
            {/* D-627 '가장 임박' 줄은 머리에서 뺐다 — 개요 '다음 약속' · 맞춤 추천 '지금 챙길 것' 이 같은 기한을 보여 준다 */}
          </div>
        </div>

        {/* D-660 · D-667 이 업체에서 지금 할 것 — 알약 하나. 순서 안에 있는 탭은 아래 '일 순서 안내' 줄 자리에 서고(글자 수 그대로), 순서 밖 탭만 여기에 */}
        {!guideHostsNow && nowItems.length > 0 && (
          <div className="flex lg:col-start-1">
            <ClientNowPill items={nowItems} onRun={runNow} />
          </div>
        )}

        {/* 주요 행동 — 한 화면에 강조 버튼은 하나만 둔다. D-126: 잠재고객은 서류보다 미팅이 먼저 · U4 휴대폰은 사이를 좁혀 세 단추가 한 줄에
            D-692(토스처럼 ⑦) 휴대폰은 바로가기 칸 — 동그라미 아이콘 위 · 글자 아래(같은 단추 · 같은 이름표 · 강조는 첫 칸 동그라미만 진하게) */}
        <div className={`grid auto-cols-fr grid-flow-col gap-1 sm:auto-cols-[5.5rem] sm:justify-start sm:gap-2 lg:col-start-2 lg:row-span-2 ${navFrom ? 'lg:row-start-2' : 'lg:row-start-1'}`} data-testid="client-actions">
          {prospect && (
            <Link to={`/sales/meeting?client=${record.id}`} data-testid="client-primary-meeting" className={`${LINK_BUTTON.primary} ${QUICK}`}>
              <span className={QUICK_ICON_PRIMARY}>
                <Presentation aria-hidden="true" className="size-5" />
              </span>
              미팅 준비
            </Link>
          )}
          {/* D-144: 서류 올리기 — 파일 · 폴더째. 읽자마자 확실한 것은 바로 넣고, 모듈 판정은 맞춤 추천에 */}
          <Button variant={prospect ? 'secondary' : 'primary'} onClick={openUpload} data-testid="client-upload" data-guide="fn-docs-upload" className={QUICK}>
            <span className={prospect ? QUICK_ICON : QUICK_ICON_PRIMARY}>
              <FileUp aria-hidden="true" className="size-5" />
            </span>
            서류 올리기
          </Button>
          {/*
            U4(D-544) 머리 단추는 [서류 올리기] · [AI 도우미] · [더보기] 만 — AI 전략실 · 서류 요청 문구 · 진행 상황 보고는 [더보기] 맨 위에(하는 일 그대로).
          */}
          {/* D-239: 이 업체 AI 도우미 — 대표 계정에서만(팀장 화면 · 팀장 보기에는 없음) */}
          <ClientAssistButton record={record} today={today} />
          {/* D-122 점 세 개만 두지 않는다 — 글자는 남긴다 */}
          <Button variant="ghost" onClick={() => setMoreOpen(true)} data-testid="client-more" className={QUICK}>
            <span className={QUICK_ICON}>
              <MoreHorizontal aria-hidden="true" className="size-5" />
            </span>
            더보기
          </Button>
        </div>

        {record.archivedAt && (
          <p className="lg:col-span-2 rounded-(--radius-control) border border-slate-200 bg-slate-50 px-4 py-2.5 text-[0.9375rem] break-keep text-slate-600">
            보관된 업체입니다. 현황표·경고·일정에 나타나지 않습니다. 데이터는 그대로 있습니다.
          </p>
        )}
      </div>

      {/* 탭 — 개요는 요약, 나머지는 각 영역 */}
      {/* 탭은 화면 위에 붙여 둔다 — 아래로 내려가도 지금 어느 영역인지 잃지 않는다 */}
      {/* D-122: 오른쪽에 탭이 더 있으면 '›' — 휴대폰에서 수금 · 자금 · 고객 플랫폼 탭이 있는 줄 몰랐다 */}
      <ScrollHintRow
        role="tablist"
        ariaLabel="업체 상세"
        activeKey={tab}
        className="sticky top-16 z-20 -mx-4 bg-[color-mix(in_srgb,var(--theme-surface,#fff)_95%,transparent)] backdrop-blur sm:-mx-6 lg:-mx-10"
        innerClassName="flex gap-1 border-b border-slate-200 px-4 sm:px-6 lg:px-10"
      >
        {DETAIL_TABS.filter((t) => !(pilot && PILOT_HIDDEN_TABS.has(t.key)) && (!t.hidden || t.key === tab || (t.key === 'funding' && (activeApplications(record).length > 0 || record.fundingApplications.some((a) => afterOpen(a, today)))))).map((t) => {
          // D-236: 맞춤 추천 숫자 = 탭 안 · 개요 줄과 같은 것(확인할 정보 + 지금 챙길 것). 예전에는 '심각' 만 세어 개요 줄 숫자와 달랐다 — 빨간색은 확인할 정보 · 심각이 있을 때만
          const smartRed = t.key === 'smart' && pendingFacts(record).length + alerts.filter((a) => a.severity === 'critical').length > 0
          const badge =
            t.key === 'smart' ? pendingFacts(record).length + alerts.length
              : t.key === 'overview' ? 0
              : t.key === 'docs' ? urgentDocs.size
                : t.key === 'fees' ? record.fees.filter((f) => !f.receivedAt && !notDueYet(f, fundingFactsOf(record.fundingApplications), today)).length
                  : t.key === 'funding' ? record.fundingApplications.filter((a) => a.status === 'watching' || a.status === 'preparing').length
                    : 0
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              data-guide={`fn-client-${t.key}`}
              onClick={() => setTab(t.key)}
              className={`t-body -mb-px flex min-h-12 shrink-0 items-center gap-1.5 border-b-2 px-3 font-semibold whitespace-nowrap ${
                tab === t.key ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
              {badge > 0 && (
                <span className={`t-meta rounded-full px-1.5 font-semibold ${smartRed ? 'bg-danger-50 text-danger-700' : 'bg-slate-100 text-slate-600'}`}>
                  {badge}
                </span>
              )}
            </button>
          )
        })}
      </ScrollHintRow>

      {/* D-235: 지금 몇 번째 단계 · 무엇을 위한 것인지 · 이전/다음(탭 순서는 그대로 — 처음 쓰는 사람이 따라갈 순서만) */}
      {/* U4(D-544) 처음엔 한 줄 — 설명은 [펼치기](한 번 고르면 기억) */}
      <StepGuide pos={flowPos} onGo={(k) => setTab(k as DetailTab)} defaultMin labelInTabs lead={guideHostsNow && nowItems.length > 0 ? <ClientNowPill items={nowItems} onRun={runNow} /> : undefined} />
      <ClientNowSheets
        sheet={nowSheet}
        items={nowItems}
        record={record}
        among={everyone}
        journal={leadJournal}
        today={today}
        workspaceId={workspaceId}
        onRun={runNow}
        onSaved={adoptSaved}
        onClose={() => setNowSheet(null)}
      />
      {gather && (
        <Suspense fallback={null}><GatherSheet
          a={gather.a}
          others={gather.others}
          manual={gather.manual}
          today={today}
          workspaceId={workspaceId}
          userId={userId}
          onDone={(keepId, undone) => {
            // 이 업체를 옮겼으면 남은 업체 화면으로
            if (keepId !== clientId && !undone) navigate(`/ops/clients/${keepId}`)
            else void load(true)
          }}
          onClose={() => setGather(null)}
        /></Suspense>
      )}

      {/* D-1083 다른 회사 이름이 적힌 서류 — 올리고 나면 맞춤 추천으로 오니 두 탭 맨 위에 같이(평소에는 안 그림) */}
      {(tab === 'smart' || tab === 'docs') && (
        <StrangerDocsPanel
          record={record}
          others={movableTo}
          busyKey={keepingDoc}
          onTransfer={(key, toId) => setTransfer({ key, toId })}
          onKeep={(key) => void keepHere(key)}
          onDetail={(key) => navigate(`/ops/clients/${record.id}?tab=docs&doc=${encodeURIComponent(key)}`)}
        />
      )}
      {transfer && (
        <Suspense fallback={null}>
          <DocTransferSheet key={`${record.id}:${transfer.key}`} workspaceId={workspaceId} record={record} docKey={transfer.key} toId={transfer.toId} others={movableTo} onSaved={(next) => adoptSaved(next)} onClose={() => setTransfer(null)} />
        </Suspense>
      )}

      {tab === 'smart' && (
        <Suspense fallback={<p className="t-sub text-slate-500">맞춤 추천을 계산하는 중…</p>}>
          <ClientSmartTab
            onOffer={offerEnabled ? () => openOffer(latestRef.current ?? record) : undefined}
            onFin={() => setFinOpen(true)}
            touch={leadTouch}
            record={record}
            today={today}
            workspaceId={workspaceId}
            alerts={alerts}
            lastBatch={lastBatch}
            onUpload={openUpload}
            onCommit={async (next, msg, action) => {
              const ok = await commit(next)
              if (ok) showToast(msg, action)
              return ok
            }}
            onHire={customer ? undefined : (kind) => setHireOpen({ focus: '', kind })}
            userId={userId}
            onCommitQuiet={commit}
            onRequestText={(text, meta) =>
            setMessage({
              title: meta?.title ?? '받을 자료 요청 문구',
              description: meta?.description ?? '아직 판정하지 못한 모듈에 필요한 자료만 골라, 어디서 떼는지와 함께 정리했습니다. 크레탑 보고서처럼 저희가 조회하는 것은 뺐습니다.',
              text,
            })}
            onAlertOpen={(a) => setTab('work', a.serviceKey ?? undefined)}
            onFill={() => {
              setTab('overview')
              setInfoOpen(true)
              // D-237 비어 있는 첫 칸(주소 → 업종 → 설립일 → 직원 수)으로 바로 — 예전에는 업체 정보 제목까지만 내려가 어느 칸인지 찾아야 했다
              const empty = (['businessAddress', 'businessCategory', 'establishedAt', 'employeeCount'] as const).find((k) => !(k === 'businessCategory' ? `${record.businessCategory}${record.businessItem}${record.industry}` : record[k]).trim())
              window.setTimeout(() => {
                const input = empty ? document.querySelector<HTMLInputElement>(`section[aria-labelledby="info"] input[data-field="${empty}"]`) : null
                if (!input) return document.getElementById('info')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                input.scrollIntoView({ behavior: 'smooth', block: 'center' })
                input.focus({ preventScroll: true })
              }, 80)
            }}
          />
        </Suspense>
      )}

      {tab === 'overview' && (
        <>
      {/*
        D-190: 맨 위는 '이 업체에 먼저 제안할 것' — 대표 지시(고도화 목표 2) "서류가 다 들어오면 모듈 추천이 먼저, 눈에 잘 띄게".
        좋은 판정 3개만 크게, 누르면 그 모듈. 모든 판정은 맞춤 추천 탭에.
      */}
      {/* D-482 판정 엔진을 받는 동안 같은 모양의 빈 자리 — 뒤늦게 끼어들며 아래 회사 정보를 밀어내던 것 */}
      {!customer && (
      <Suspense fallback={<TopPicksPlaceholder />}>
        <ClientTopPicks
          compact
          onFin={() => setFinOpen(true)}
          onAsk={askFacts.enabled && blankFacts > 0 ? () => askFacts.open(latestRef.current ?? record) : undefined}
          record={record}
          today={today}
          workspaceId={workspaceId}
          userId={userId}
          onUpload={openUpload}
          onCommitQuiet={commit}
          onRequestText={(text, meta) =>
          setMessage({
            title: meta?.title ?? '받을 자료 요청 문구',
            description: meta?.description ?? '아직 판정하지 못한 모듈에 필요한 자료만 골라, 어디서 떼는지와 함께 정리했습니다. 크레탑 보고서처럼 저희가 조회하는 것은 뺐습니다.',
            text,
          })}
          onShowAll={() => {
            openFold('smart.verdicts')
            setTab('smart')
            window.setTimeout(() => document.getElementById('module-verdicts')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350)
          }}
        />
      </Suspense>
      )}
      {/*
        D-144: 그다음 회사 정보 — 업체를 여는 이유의 절반은 "사업자번호가 뭐였지 · 설립이 몇 년도지" 다.
        지금 챙길 것 · 맞는 지원사업 · 확인할 정보는 '맞춤 추천' 탭으로 옮겼다(여기는 한 줄로 알려만 준다).
      */}
      {/* D-492 서류에서 읽어 넣은 중요 번호(사업자 · 법인번호 · 설립일) — 처음 한 번만 원본과 맞춰 보기(없으면 그리지 않음) */}
      <CriticalIdCheck record={record} now={nowIso} onSave={(next, msg) => void commit(next).then((ok) => ok && showToast(msg))} />
      {/* D-192: 카드마다 접는 목차 — 제목 줄(▸ · 숫자 · 한 줄 요약)만 보이고, 마우스를 올리면 무슨 칸인지. 회사 정보만 펼친 채로 */}
      <div data-testid="overview-company" className="flex flex-col gap-3">
        {/* D-357 화면 원칙 — 첫 화면은 단순하게: 접힌 채로도 사업자번호 · 대표 · 설립은 한 줄로(펼친 것은 기억) */}
        <Fold
          panel
          id="overview.company"
          title="회사 기본 정보"
          testId="fold-company"
          // D-627 글자 수 한도 — 접힌 줄은 제목만(사업자번호 · 대표 · 설립은 펼치면 · 기억)
        >
          <CompanyProfileCard
            record={record}
            today={today}
            onImport={() => setImportOpen(true)}
            factNote={(key) => factNoteFor(record, key)}
            onEdit={(key, value) => void commit(withProfileFieldEdit(record, key, value, nowIso()))}
            onCustomField={(field) => void commit(withCustomField(record, field))}
            onRemoveCustomField={(id) => void commit(withoutCustomField(record, id))}
            // D-309 직접 만든 '사업자등록번호' 칸 → 비어 있는 기본 칸으로 한 번에(지우기 + 넣기를 한 번 저장)
            onMoveCustomField={(id, key) => {
              const c = record.customFields.find((x) => x.id === id)
              if (c) void commit(withProfileFieldEdit(withoutCustomField(record, id), key, c.value.trim(), nowIso()))
            }}
            bare
            hideTitle
          />
          {askFacts.enabled && blankFacts > 0 && (
            <p className="t-sub mt-2 flex flex-wrap items-center gap-x-2 break-keep text-slate-700" data-testid="company-blank">
              아직 모르는 것 {blankFacts}가지
              <button type="button" onClick={() => askFacts.open(latestRef.current ?? record)} className="tap inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline" data-testid="company-ask" data-guide="fn-ask-facts">
                고객께 한 번에 여쭙기
              </button>
            </p>
          )}
        </Fold>
      </div>


      {/*
        개요는 세 단계로만 말한다.
          1단계  지금 할 일
          2단계  막힘·돈·고객 연결
          3단계  나머지는 접어 둔다
      */}

      {/* 1단계 — 지금 할 일 */}
      <Surface showEdge edge={nextActionTone} className="!p-0">
        <div className="px-4 py-4 sm:px-5">
          {/* D-126: '지금 할 일 → 다음 약속 → 할 일 적기' 세 겹이던 것을 '다음 약속' 하나로 */}
          <p className="t-meta font-semibold tracking-wide text-slate-500 uppercase">다음 약속</p>
          {/* D-120: 여기서 바로 고친다(예전에는 고칠 곳이 없었다). 적은 날짜는 일정 · 오늘 화면에 뜬다 */}
          <div className="mt-1.5">
            <NextStepEditor
              record={record}
              today={today}
              hideLabel
              label="다음 약속"
              onResult={apptEnabled && apptDue(record.nextActionDueDate, record.nextAction, today, minutesNow(nowDate())) ? () => openAppt(record.id) : undefined}
              onSave={async (n, msg) => {
                const ok = await commit(n)
                // D-1043 약속을 적은 그 자리에서 — 앱을 닫아 두어도 휴대폰이 알려 주게
                if (ok) showToast(msg, hasAhead(n, today) && goKindOf(n.nextAction) !== 'task' ? { label: '달력에 넣기', onClick: () => goRef.current(n.id) } : undefined)
                return ok
              }}
              onGo={() => openGo(record.id)}
              onAskDays={askSlots.enabled && !record.archivedAt && record.sales?.stage !== 'lost' ? () => askSlots.open(record) : undefined}
              asked={askSlots.enabled ? slotsAskedLine(record, today) : ''}
              // D-1112 계약한 고객도 — 만나기 전에 여쭐 것 · 그동안 한 일(계약 전 업체는 맨 위 [미팅 준비])
              onPrep={contractStageOf(record.status) === 'signed' ? () => navigate(`/sales/meeting?client=${encodeURIComponent(record.id)}`, { state: fromState(location) }) : undefined}
            />
          </div>
          {/* D-1014 계약 전 — 상담 신청에 남긴 말(대표 고민)을 전화하기 전에 */}
          {contractStageOf(record.status) === 'pre' && <FromLine from={introducer?.label} className="mt-2" />}
          {contractStageOf(record.status) === 'pre' && <FromPostLine code={record.sales?.postCode} workspaceId={workspaceId} className="mt-2" />}
          <LeftWordsLine record={record} className="mt-2" />
        </div>
        {startedServices.length > 0 && (
          <div className="border-t border-slate-100 px-4 py-3 sm:px-5">
            {/* D-627 글자 수 한도 — 처음엔 '진행 중인 업무 n' 한 줄, 누르면 조각들(기억 · [모두 펼치기] 따름) */}
            <button type="button" onClick={() => setDoingOpen(!doingOpen)} aria-expanded={doingOpen} data-testid="overview-doing-toggle" className="tap t-meta inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-brand-700">
              진행 중인 업무 {startedServices.length}
              <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${doingOpen ? 'rotate-180' : ''}`} />
            </button>
            {doingOpen && (
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {startedServices.map((m) => (
                <li key={m.key}>
                  <button
                    type="button"
                    onClick={() => setTab('work', m.key)}
                    // D-129: 현황 카드와 같은 상태 조각(글자 + 바탕색)
                    data-chip-status={serviceStateOf(record.services, m.key).status}
                    className={`tap t-meta inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-medium hover:border-brand-500 ${SERVICE_STATUS_LOOK[serviceStateOf(record.services, m.key).status]}`}
                  >
                    <span className="font-semibold">{m.shortLabel}</span> {SERVICE_STATUS_LABEL[serviceStateOf(record.services, m.key).status]}
                  </button>
                </li>
              ))}
            </ul>
            )}
          </div>
        )}
      </Surface>

      {/* D-1128 함께 정한 목표가 있을 때만 한 줄 */}
      {goalLine(record, today) !== '' && (
        <button type="button" onClick={() => setGoalsOpen(goalLineYear(record, today))} className="tap t-sub flex min-h-11 items-center gap-2 rounded-(--radius-panel) border border-slate-200 bg-white px-4 py-2 text-left font-semibold break-keep text-slate-800 [overflow-wrap:anywhere] hover:bg-slate-50" data-testid="overview-goals">
          <span className="min-w-0 flex-1">{goalLine(record, today)}</span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
        </button>
      )}

      {/*
        통화 중에 적는 자리.
        상담하다 "그럼 다음 주에 서류 주세요" 가 나오면 그 자리에서 적어야 한다.
        일기 화면으로 옮겨 가면 십중팔구 안 적는다. 이 업체가 자동으로 붙는다.
      */}
      {/* D-126: 늘 열려 있던 두 번째 입력 칸을 접는다 — 필요할 때만 '내 할 일에도 넣기' */}
      {!todoOpen ? (
        <button
          type="button"
          data-testid="client-todo-open"
          onClick={() => setTodoOpen(true)}
          className="tap t-sub inline-flex w-fit items-center gap-1.5 self-start rounded-(--radius-control) border border-dashed border-slate-300 bg-white px-3.5 py-2 font-medium text-slate-600 hover:border-brand-400 hover:text-brand-700"
        >
          <Plus aria-hidden="true" className="size-4" />
          {/* D-627 글자 수 한도 — 짧게(무엇을 하는지는 마우스를 올리면) */}
          <span title="이 업체 일을 오늘 내 할 일에도 넣어요">할 일에 넣기</span>
        </button>
      ) : (
      <TodoComposer
        key={record.id}
        draftKey={`c.${record.id}`}
        date={today}
        clients={[]}
        compact
        kinds={false}
        onAdd={(draft) =>
          createJournalEntry(workspaceId, userId, {
            entryDate: today,
            entryType: 'follow_up',
            content: draft.content,
            clientId: record.id,
            dueDate: draft.dueDate,
          })
            .then(() => {
              showToast('오늘 할 일에 넣었습니다.')
              return true
            })
            .catch((cause: unknown) => {
              showToast(cause instanceof Error ? cause.message : '저장하지 못했습니다.')
              return false
            })
        }
      />
      )}

      {/* D-627 글자 수 한도 — 개요 첫 화면은 '먼저 제안할 것 · 회사 기본 정보 · 다음 약속' 만. 나머지 기록은 한 번 누르면(기억 · [모두 펼치기] 따름) */}
      {/* D-563 고객 계정 ⓘ 설명에는 닫힌 칸 이름(모듈 결과 · 맞춤 추천 줄)을 쓰지 않는다 */}
      <Fold
        panel
        id="overview.more"
        title="더 보기"
        testId="fold-overview-more"
        hint={customer ? '숫자 · 인증, 영업 · 계약 · 해 드린 일 · 진행 요약 · 활동 기록' : `숫자 · 인증, 맞춤 추천 줄, 영업 · 계약 · 해 드린 일 · 모듈 결과 · 진행 요약 · 활동 기록${aiWorkOn ? ' · AI 로 한 일' : ''}`}
      >
        <FoldAllButton className="-my-1 self-end" />
          {/* D-627 머리줄에 있던 계약 종류 · 몇 개월째는 여기로(머리줄은 이름 · 단계 · 전화만) */}
          {contractAge !== '' && (
            <p className="t-sub text-slate-600" data-testid="overview-contract-age">
              {record.contract.kind !== '' ? `${CONTRACT_KIND_LABEL[record.contract.kind]} · ` : '계약 · '}
              {contractAge}
            </p>
          )}
          {/* D-128: 업체 칸이 없던 사실(매출 · 영업이익 · 인증 …) — 출처와 확인 상태가 한 줄로 */}
          <Fold
            panel
            id="overview.numbers"
            title="숫자 · 인증"
            testId="fold-numbers"
            count={factCount.filled}
            countTone={factCount.toConfirm > 0 ? 'warning' : 'neutral'}
            summary={factCount.toConfirm > 0 ? `확인할 숫자 ${factCount.toConfirm}개` : undefined}
          >
            <FactNumbersCard record={record} now={nowIso()} hideTitle onCommit={async (next, msg) => { const ok = await commit(next); if (ok) showToast(msg); return ok }} />
          </Fold>

        {(pendingFacts(record).length > 0 || alerts.length > 0) && (
          <button
            type="button"
            onClick={() => setTab('smart')}
            data-testid="overview-smart-link"
            className="tap t-sub flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 text-left font-medium text-brand-800 hover:bg-brand-100/60"
          >
            <span className="font-bold">맞춤 추천</span>
            {pendingFacts(record).length > 0 && <span>확인할 정보 {pendingFacts(record).length}건</span>}
            {alerts.length > 0 && <span>지금 챙길 것 {alerts.length}건</span>}
            <span className="ml-auto inline-flex items-center gap-1 font-semibold">
              보기 <ArrowRight aria-hidden="true" className="size-4" />
            </span>
          </button>
        )}

        {/*
          2단계 — 계약과 해 드린 일.
          "이 회사 언제 계약했지, 얼마짜리였지, 우리가 뭘 해 줬더라" 는 상담 중에
          가장 자주 나오는 질문이다. 접어 두면 매번 카톡을 뒤지게 된다.
        */}
        {/* D-114: 영업 — 잠재고객이면 펼쳐서, 계약 고객이면 접어서 */}
        {/* D-119: 영업 흐름 — 1차 준비 → 1·2·3차 → 계약 → 계약 뒤 추가 제안, 걸음마다 할 일 · 작업실 도구 */}
        {/* D-167: 숨김(대표: 영업 흐름은 오히려 헷갈린다) — config/salesSimple 에서 다시 켤 수 있다 */}
        {SALES_SIMPLE.showJourney && (
          <Suspense fallback={null}>
            <SalesJourneyCard record={record} today={today} compact foldable onPathChange={(path) => void import('../services/salesJourney').then((m) => commit(m.withSalesPath(record, path)))} />
          </Suspense>
        )}

        <ClientSalesCard record={record} onWhy={() => latestRef.current && stopWhy.ask(latestRef.current, { force: true })} introducer={introducer?.client ? introducer.label : ''} onSave={commit} onContract={openClose} onOffer={offerEnabled ? () => openOffer(latestRef.current ?? record) : undefined} />

        {/* D-124: 계약 전(잠재고객)이고 적힌 계약 정보도 없으면 빈 계약 카드를 띄우지 않는다 — 계약은 영업 카드의 '계약 완료' 에서 */}
        {(!isProspect(record) || hasContractInfo(record)) && (
          <Fold panel id="overview.contract" title="계약" testId="fold-contract" summary={contractLine || '아직 적은 계약 정보가 없습니다'}>
            <ContractCard record={record} today={today} hideTitle onSave={(next) => commit(withContract(record, next))} onPlan={() => setPlanOpen(true)} />
          </Fold>
        )}
        {planOpen && <Suspense fallback={null}><ContractPlanSheet record={record} everyone={everyone} today={today} onSave={commit} onClose={() => setPlanOpen(false)} /></Suspense>}

        <Fold panel id="overview.history" title="해 드린 일" testId="fold-history" count={doneWorks(record).length} countTone="brand">
          <WorkHistoryCard record={record} hideTitle onOpen={(key) => setTab('work', key)} />
        </Fold>

        {/* 도구함에서 붙인 결과 — 창업감면 판정·크레탑 분석·정책자금 진단 … (D-88) */}
        <ToolResultsCard record={record} fold={{ id: 'overview.results', panel: true }} onChange={(next) => void commit(next)} />

        {/* 이 업체로 도구 열기 — 결과가 다시 여기로 돌아온다 (D-89). 없는 서류는 여기서 빨갛게 (D-90) */}
        {!customer && <ClientToolsCard record={record} today={today} fold={{ id: 'overview.tools', panel: true }} onOpenDocs={() => setTab('docs')} />}

        {/* D-135: 이 업체와 이어진 AX 스튜디오 프로젝트 */}
        <AxProjectsCard record={record} fold={{ id: 'overview.ax', panel: true }} />

        {/* 3단계 — 나머지는 접어 둔다 */}
        <Disclosure
          title="진행 요약"
          hint={`업무 ${progress.servicesDone}/${progress.servicesTotal} · 서류 ${progress.documentsUsable}/${progress.documentsTotal}`}
        >
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <MetricTile
              label="완료한 업무"
              value={`${progress.servicesDone}/${progress.servicesTotal}`}
              tone={progress.servicesDone === progress.servicesTotal ? 'success' : 'neutral'}
            />
            <MetricTile
              label="확보한 서류"
              value={`${progress.documentsUsable}/${progress.documentsTotal}`}
              tone={progress.documentsUsable < progress.documentsTotal ? 'warning' : 'success'}
            />
            <MetricTile label="받은 내 돈" value={krwTile(paidAmount)} />
          </div>
        </Disclosure>

        <Disclosure title="활동 기록" hint={`${record.activity.length}건`}>
          <ActivityLog
            entries={record.activity}
            bare
            // D-1051 [보냈어요] 를 잘못 눌렀을 때 — 알림이 사라진 뒤에도(대표가 팀장 화면을 볼 때는 없음)
            under={(a) =>
              a.sent && !viewingPilot ? (
                <SentNotice
                  key={a.id}
                  entry={a}
                  clientId={record.id}
                  workspaceId={workspaceId}
                  owner={userId ?? 'local'}
                  onSaved={(saved) => {
                    latestRef.current = saved
                    setRecord(saved)
                  }}
                />
              ) : null
            }
          />
        </Disclosure>
        {aiWorkOn && (
          <Disclosure title="AI 로 한 일">
            <Suspense fallback={null}>
              <ClientAiWork ws={workspaceId} owner={userId ?? 'local'} clientId={record.id} />
            </Suspense>
          </Disclosure>
        )}
      </Fold>
        </>
      )}

      {tab === 'work' && (
      <section aria-labelledby="svc" className="flex flex-col gap-3">
        {/* D-631 제목 글이 빠진 뒤(D-627) 왼쪽 끝에 ? 만 떨어져 있었다 — 단추 옆(오른쪽 한 묶음)으로 */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <HintTip tip={hintFor('진행 업무')} label="진행 업무">
            {/* D-627 바로 위 탭이 '업무' — 제목 글은 화면 읽기에만(ⓘ 설명은 그대로) */}
            <h2 id="svc" className="t-section text-slate-900">
              <span className="sr-only">진행 업무</span>
            </h2>
          </HintTip>
          <button
            type="button"
            onClick={() => setCatalogOpen(true)}
            className="tap t-sub flex items-center gap-1 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 font-medium text-slate-600 hover:bg-slate-50"
          >
            <Plus aria-hidden="true" className="size-4" />
            업무 항목 추가
          </button>
        </div>
        {/*
          업무 카드를 넓은 화면에서는 2열로 놓는다.
          한 카드에 들어가는 것은 제목 한 줄 + 다음 할 일 한 줄 + 상태 칸이 전부라
          1600px 폭을 가로로 다 쓰면 글자 사이가 텅 비어 오히려 읽기 어렵다.
          펼친 카드는 내용이 길어지므로 두 열을 다 쓰게 한다(아래 col-span).
        */}
        {/* D-188: 팀장 화면은 기본 6종이 없다 — 처음에는 상품표에서 골라 넣게 안내 */}
        {SERVICES.length === 0 && (
          <div data-testid="work-empty" className="flex flex-col items-start gap-3 rounded-(--radius-panel) border border-dashed border-slate-300 bg-slate-50/60 px-5 py-5">
            <p className="text-[1rem] font-semibold break-keep text-slate-800">아직 업무 항목이 없습니다</p>
            <p className="t-sub break-keep text-slate-600">
              {customer
                ? '계약 완료로 저장할 때 시작할 업무를 고르면 여기에 들어와요. 지금 바로 적어 넣어도 됩니다.'
                : '[업무 항목 추가]를 누르면 상품표 40가지(기업부설연구소 설립 · 정책자금 컨설팅 · 가업승계 사전점검 …)에서 골라 바로 넣을 수 있어요.'}
            </p>
            <Button variant="primary" onClick={() => setCatalogOpen(true)} data-testid="work-empty-add">
              <Plus aria-hidden="true" className="size-4" />
              업무 항목 추가
            </Button>
          </div>
        )}
        {/* D-631 한 줄의 두 카드는 같은 높이로(이름이 두 줄인 카드 옆 카드만 낮아 아래가 들쭉날쭉했다) — 펼친 카드는 두 칸을 다 쓰니 옆 카드가 없다 */}
        <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2">
          {workOrder.list.filter((meta, i) => workAll || i < workOrder.first || meta.key === focusedService).map((meta) => {
            const state = serviceStateOf(record.services, meta.key)
            const missing = missingDocumentsFor(record, meta.key, today)
            const svcLine = serviceLine(record, meta.key, today, reqKeys)
            const started = isServiceStarted(state.status)
            const blocked = started && missing.length > 0
            const open = isServiceOpen(state.status)
            const dLeft = state.dueDate ? daysLeftFrom(today, state.dueDate) : null
            const overdue = open && dLeft !== null && dLeft < 0
            const dueSoon = open && dLeft !== null && dLeft >= 0 && dLeft <= 7
            const setServiceStatus = (status: ServiceStatus) => {
              const next = withService(record, meta.key, { status })
              // D-985 이 바꿈으로 그 끝을 조건으로 걸어 둔 돈(잔금 · 프로젝트 완료 후 등)이 받을 때가 된 것 같으면 — 저장이 끝난 뒤 알리기만(바꾸는 것은 사람이 수금 탭 · 확인함에서)
              const text = doneClaimText(newDoneClaims(record, next))
              // D-1057 끝냈던 업무를 다시 시작하면 하는 순서가 첫 걸음부터 — 바로 거꾸로 할 수 있게 알린다
              const again = state.status === 'done' && !!state.steps?.some((x) => x.doneOn) && !serviceStateOf(next.services, meta.key).steps?.some((x) => x.doneOn)
              void commit(next).then((ok) => {
                if (ok && again)
                  showToast(`${meta.shortLabel} — 하는 순서를 첫 걸음부터 다시 시작해요`, {
                    label: '되돌리기',
                    onClick: () => void commit({ ...next, services: { ...next.services, [meta.key]: state } }),
                  })
                else if (ok && text) showToast(`${meta.shortLabel} ${SERVICE_STATUS_LABEL[status]} — ${text}`, { label: '수금 탭', onClick: () => setTab('fees') })
              })
            }
            // 자동으로 펼치는 것은 딱 하나 — 가장 급한 업무(또는 눌러서 들어온 업무).
            // 급한 것이 셋이면 셋 다 펼치는 대신 맨 위 하나만 펼친다.
            // D-627 글자 수 한도 — 처음엔 모두 접힌 한 줄(눌러서 들어온 업무만 펼침). [모두 펼치기] 를 해 둔 사람은 예전처럼 가장 급한 하나도
            const auto = meta.key === focusedService || (workFirstOpen && meta.key === firstUrgentKey)
            const expanded = cardOpen(meta.key, auto)

            return (
              <div
                key={meta.key}
                id={meta.key}
                ref={meta.key === focusedService ? focusedCardRef : undefined}
                // 급한 카드도 배경을 칠하지 않는다 — D-483 테두리 네 변의 색으로 말한다(왼쪽 선만 긋던 것).
                // 서류가 없는 것은 급한 것이 아니라 '아직 안 받은 것' 이라 여기서 뺐다
                className={`relative overflow-hidden rounded-(--radius-panel) border bg-white ${overdue ? EDGE_BOX.danger : dueSoon ? EDGE_BOX.warning : 'border-slate-200'} ${
                  meta.key === focusedService ? 'ring-2 ring-brand-400 ring-offset-2' : ''
                } ${expanded ? 'xl:col-span-2' : ''}`}
              >
                {/*
                  머리 부분은 두 줄이다.
                    1줄 — 펼치기 단추: 점 · 이름 · 급한 배지
                    2줄 — 다음 할 일(왼쪽) · 상태 고르는 칸(오른쪽)
                  예전에는 한 줄에 다 넣었는데, 상태 칸의 한글 문구가 자리를 다 먹어
                  360px 에서 이름이 60px 로 눌리고 글자가 세로로 흘렀다.
                  또 "완료" 를 요약과 상태 칸이 나란히 두 번 말하던 것도 없앴다.
                */}
                <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5 px-4 py-3">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => toggleCard(meta.key, auto)}
                    // UIX-2(D-548) 휴대폰은 누르는 높이 40px 넘게 — 바깥 여백을 같은 만큼 빼서 카드 높이는 그대로
                    className="-my-2.5 flex w-full min-w-0 items-start gap-2 py-2.5 text-left sm:my-0 sm:w-auto sm:flex-1 sm:py-0"
                  >
                    {/* D-631 꺾쇠 · 점은 이름 첫 줄 높이(1lh)에 맞춘다 — 이름이 길어 두 줄이 되면 점이 혼자 윗줄로 올라가고 꺾쇠가 줄 사이에 떠 있었다 */}
                    <span className="t-card flex h-[1lh] shrink-0 items-center">
                      <ChevronDown
                        aria-hidden="true"
                        className={`size-4 shrink-0 text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`}
                      />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                      <span className="t-card flex min-w-0 items-start gap-1.5">
                      <span className="flex h-[1lh] shrink-0 items-center">
                        <Dot tone={statusTone(state.status)} />
                      </span>
                      <span
                        className={`min-w-0 break-keep ${
                          state.status === 'not_applicable'
                            ? 'text-slate-400 line-through decoration-slate-300'
                            : 'text-slate-900'
                        }`}
                      >
                        {meta.label}
                      </span>
                      </span>
                      {/* 서류는 경고가 아니라 상태다 — 회색으로 조용히 */}
                      {/* D-627 아래 줄 '서류 n/m' 과 같은 말 — 자물쇠만(몇 개 빠졌는지는 마우스 · 화면 읽기로) */}
                      {blocked && (
                        <span title={`아직 안 받은 서류 ${missing.length}`} className="inline-flex items-center text-slate-500">
                          <Lock aria-hidden="true" className="size-3.5" />
                          <span className="sr-only">서류 {missing.length}</span>
                        </span>
                      )}
                      {open && dLeft !== null && (dLeft < 0 || dLeft <= 7) && (
                        <Badge tone={dLeft < 0 ? 'danger' : 'warning'}>
                          <span title={state.dueDate ? `목표 ${state.dueDate}` : undefined}>{dueText(dLeft)}</span>
                        </Badge>
                      )}
                    </span>
                  </button>

                  {/* 다음 할 일은 제목 아래에 붙이고, 상태 칸은 넓은 화면에서 제목 옆으로 간다 */}
                  {/* D-520 업무 한 줄 — 서류 n/m · 회신 대기 · 목표 · 다음(고객 관리 카드와 같은 규칙 · services/serviceLine) */}
                  {(svcLine.parts.length > 0 || meta.recurring) && (
                    <p className="t-sub w-full min-w-0 truncate pl-6 text-slate-500 sm:order-3 sm:pl-6" data-testid="svc-line" title={[...svcLine.parts, ...(meta.recurring ? ['반복'] : [])].join(' · ')}>
                      {/* D-627 기한 알약(77일 지남 · D-3)이 있으면 '목표 …' 는 줄에서 뺀다(같은 말) */}
                      {svcLine.parts.filter((part) => !(open && dLeft !== null && (dLeft < 0 || dLeft <= 7) && part.startsWith('목표'))).map((part, i) => (
                        <span key={part} className={part.startsWith('회신 대기') && svcLine.waiting.days >= 3 ? 'font-semibold text-danger-700' : part.startsWith('회신 대기') ? 'font-semibold text-brand-700' : ''}>
                          {i > 0 ? ' · ' : ''}
                          {part}
                        </span>
                      ))}
                      {svcLine.parts.length > 0 && meta.recurring ? ' · ' : ''}
                      {meta.recurring ? '반복' : ''}
                    </p>
                  )}
                  {/* D-698 토스처럼 — 입력 상자 대신 작은 알약(영업 보드 단계와 같은 모양 · 누르면 기기의 고르기 판) */}
                  <div className="flex items-center gap-2 pl-6 sm:pl-0">
                    <span className="relative inline-flex shrink-0">
                    <select
                      aria-label={`${meta.label} 상태`}
                      value={state.status}
                      onChange={(e) => {
                        setServiceStatus(e.target.value as ServiceStatus)
                      }}
                      className="min-h-10 shrink-0 cursor-pointer appearance-none rounded-full border border-slate-200 bg-white py-1.5 pr-8 pl-3.5 text-[0.9375rem] font-semibold text-slate-700 hover:bg-slate-50 sm:min-h-0"
                    >
                      {SERVICE_STATUS_ORDER.map((s) => (
                        <option key={s} value={s}>
                          {SERVICE_STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                    <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-slate-400" />
                    </span>
                  </div>
                </div>

                {expanded && (
                  <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3.5">
                    <p className="text-[0.9375rem] break-keep text-slate-500">{meta.description}</p>

                    {/* 서류는 경고가 아니라 상태다 — 빨간 판이 아니라 회색 판으로 알린다 */}
                    {blocked && (
                      <div className="rounded-(--radius-control) border border-slate-200 bg-slate-50 px-3 py-2.5">
                        <p className="flex items-start gap-1.5 text-[0.9375rem] font-semibold break-keep text-slate-700">
                          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                          아직 안 받은 서류
                        </p>
                        <ul className="mt-1.5 flex flex-wrap gap-1.5">
                          {missing.map((m) => (
                            <li
                              key={m.key}
                              className="rounded-full border border-danger-200 bg-white px-2 py-0.5 text-[0.875rem] font-medium text-danger-700"
                            >
                              {m.label}
                              {m.expired ? ' (만료)' : ''}
                            </li>
                          ))}
                        </ul>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="mt-2.5"
                          onClick={() =>
                            setMessage({
                              title: `${meta.label} — 서류 요청 문구`,
                              description: '이 업무에 필요한 서류만 정리했습니다.',
                              text: buildDocumentRequestMessage(record, today, [meta.key]),
                            })
                          }
                        >
                          <Send aria-hidden="true" className="size-3.5" />이 업무 서류 요청 문구
                        </Button>
                      </div>
                    )}

                    <WorkSpanLine record={record} serviceKey={meta.key} name={meta.label} state={state} today={today} onDue={(v) => void commit(withService(record, meta.key, { dueDate: v }))} />

                    <div className="grid gap-3 sm:grid-cols-2">
                      <DueDateField
                        label="마감·목표일"
                        value={state.dueDate}
                        today={today}
                        onChange={(v) => void commit(withService(record, meta.key, { dueDate: v }))}
                      />
                      {/* D-1052 하는 순서를 적어 두면 한 줄 칸 대신 걸음 목록 */}
                      {state.steps?.length ? (
                        <WorkStepList record={record} serviceKey={meta.key} name={meta.label} today={today} onSave={commit} onFinish={() => setServiceStatus('done')} />
                      ) : (
                        <div className="flex flex-col gap-1">
                          <label className="text-[0.875rem] font-medium text-slate-600">
                            다음에 할 일
                            <input
                              value={state.nextStep}
                              onChange={(e) => void commit(withService(record, meta.key, { nextStep: e.target.value }), true)}
                              placeholder="예: 선행기술 조사 결과 검토"
                              className={`mt-1 ${inputCls}`}
                            />
                          </label>
                          {state.status !== 'done' && state.status !== 'not_applicable' && <WorkStepsStart record={record} serviceKey={meta.key} name={meta.label} onSave={commit} />}
                        </div>
                      )}
                    </div>

                    {/* D-1032 자금 일 — 신청한 곳을 적어 두면 냈는지 · 결과 · 입금까지 때마다 묻는다(적는 곳이 [더보기] 안에만 있었다) */}
                    {/자금|지원금|지원사업/.test(meta.label) && (
                      <button type="button" onClick={() => setTab('funding')} data-testid="svc-funding" className="tap t-sub inline-flex min-h-10 items-center gap-1.5 self-start text-left font-semibold break-keep text-brand-700 hover:underline">
                        <Landmark aria-hidden="true" className="size-4 shrink-0" />
                        {record.fundingApplications.length > 0 ? `신청 건 ${record.fundingApplications.length}건 보기` : '신청한 곳 적기 — 결과 · 입금까지 챙겨 드려요'}
                      </button>
                    )}

                    {/* D-1120 세무사 · 노무사 · 변리사 · 법무사께 넘긴 일 — 누구에게 언제 넘겼는지 · 소식이 왔는지 */}
                    <HandedLine record={record} serviceKey={meta.key} name={meta.label} today={today} closed={state.status === 'done' || state.status === 'not_applicable'} onOpen={(focus, start) => setHandedOpen({ focus, start })} />

                    <label className="text-[0.875rem] font-medium text-slate-600">
                      메모
                      <textarea
                        value={state.note}
                        onChange={(e) => void commit(withService(record, meta.key, { note: e.target.value }), true)}
                        rows={2}
                        className={`mt-1 ${inputCls}`}
                      />
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[0.875rem] text-slate-500">필요 서류</span>
                      {meta.requiredDocuments.map((k) => {
                        const v = documentStatus(k, record.documents[k], today)
                        return (
                          <span
                            key={k}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.875rem] font-medium ${
                              v.usable
                                ? 'border-success-200 bg-success-50 text-success-700'
                                : 'border-slate-200 bg-slate-50 text-slate-500'
                            }`}
                          >
                            {v.usable ? (
                              <Check aria-hidden="true" className="size-3" />
                            ) : (
                              <span aria-hidden="true" className="text-[0.9em]">
                                ○
                              </span>
                            )}
                            {DOCUMENTS.find((d) => d.key === k)?.label}
                          </span>
                        )
                      })}
                      {/* D-129: 서류가 아니라 회사 기본 정보로 있어야 하는 것 — 값이 있으면 됨 */}
                      {(meta.requiredFacts ?? []).map((k) => {
                        const f = readFact(record, k)
                        const ok = !!f && f.status !== 'missing'
                        return (
                          <span
                            key={`fact-${k}`}
                            data-required-fact={k}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.875rem] font-medium ${ok ? 'border-success-200 bg-success-50 text-success-700' : 'border-slate-200 bg-slate-50 text-slate-500'}`}
                          >
                            {ok ? <Check aria-hidden="true" className="size-3" /> : <span aria-hidden="true" className="text-[0.9em]">○</span>}
                            회사 정보 · {f?.label ?? k}
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {(() => {
          const hidden = workAll ? 0 : workOrder.list.filter((meta, i) => i >= workOrder.first && meta.key !== focusedService).length
          return hidden > 0 ? (
            <button type="button" onClick={() => setWorkAll(true)} data-testid="work-show-all" className="tap t-sub self-start rounded-(--radius-control) px-3 py-2 font-semibold text-brand-700 hover:bg-brand-50">
              {workOrder.first < 5 ? `다른 업무 항목 ${hidden}개` : `${hidden}개 더 보기`}
            </button>
          ) : null
        })()}
      </section>

      )}

      {tab === 'docs' && (
      <section aria-labelledby="docs" className="flex flex-col gap-3">
        {/* U4(D-544) 제목 · 단추 한 줄(휴대폰도) — '서류 다시 분류' 는 휴대폰에서 '다시 분류' */}
        {/* D-631 제목 글이 빠진 뒤(D-627) 왼쪽 끝에 ? 만, 그 아래 줄에 저장 표시만 혼자 남아 있었다 — ? · 저장 표시 · 단추를 오른쪽 한 묶음으로 */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* D-192: '발급일을 넣으면 유효기간…' 설명은 목차 설명(ⓘ)으로 */}
          <HintTip tip={hintFor('서류함')} label="서류함">
            {/* D-627 바로 위 탭이 '서류' — 제목 글은 화면 읽기에만(ⓘ 설명은 그대로) */}
            <h2 id="docs" className="text-[1.2rem] font-bold text-slate-900">
              <span className="sr-only">서류함</span>
            </h2>
          </HintTip>
          {!uploadable && (
            // U4(D-544) 상자 대신 한 줄 글(클라우드에 연결한 화면에는 없는 안내)
            // D-627 글자 수 한도 — 한 줄 글 대신 작은 표시(마우스 · 화면 읽기에는 그대로)
            <p className="t-sub inline-flex h-10 shrink-0 items-center px-1 text-slate-500" data-testid="docs-local-note" title="이 브라우저에만 저장 중 — 받음 · 발급일은 기록되고, 파일 첨부는 클라우드 연결 뒤에 켜집니다.">
              <HardDrive aria-hidden="true" className="size-4" />
              <span className="sr-only">이 브라우저에만 저장 중</span>
            </p>
          )}
            {/* D-558 대표: '한꺼번에 올리기' 대신 그냥 '서류 올리기' */}
            {/* D-627 머리줄에 같은 [서류 올리기] 가 있어 여기는 아이콘만(이름은 마우스 · 화면 읽기로) */}
            <Button variant="secondary" size="sm" data-testid="docs-upload" title="서류 올리기" onClick={() => { setBulkOpen(true); setBulkShow((n) => n + 1) }}>
              <FileUp aria-hidden="true" className="size-3.5" />
              <span className="sr-only">서류 올리기</span>
            </Button>
            {/* L-41 · D-652 업체 대표가 휴대폰으로 올리는 링크 — 짧게(이름은 마우스 · 화면 읽기로) */}
            {upl.state && (
              <Button variant="secondary" size="sm" data-testid="docs-upload-link" data-guide="fn-docs-uplink" title="업체 대표가 휴대폰으로 올리는 링크" onClick={() => setUplView(upl.state?.link ? 'ready' : 'make')}>
                <Link2 aria-hidden="true" className="size-3.5" />
                <span>링크로 받기</span>
              </Button>
            )}
            {/* D-146: 예전 판별로 엉뚱한 칸에 들어간 파일을 제목으로 다시 가른다 */}
            {allDocumentMetas(record).some((m) => m.needsFile && record.documents[m.key]?.fileName) && (
              <Button variant="secondary" size="sm" data-testid="doc-resort" onClick={() => setResortOpen(true)}>
                <ArrowRightLeft aria-hidden="true" className="size-3.5" />
                <span title="서류 다시 분류">다시 분류</span>
              </Button>
            )}
            {/* D-549 SAFE-5 원본 파일을 압축 하나로(클라우드에 올린 파일이 있을 때만) — 전부 · 정책자금 신청 서류만 */}
            {uploadable && originalItems(record).length > 0 && (
              <Button variant="secondary" size="sm" data-testid="doc-originals-open" onClick={() => setOriginalsOpen(true)}>
                <FileArchive aria-hidden="true" className="size-3.5" />
                <span>원본<span className="max-sm:hidden"> 내려받기</span></span>
              </Button>
            )}
        </div>

        {resortOpen && (
          <Suspense fallback={null}>
            <DocResortSheet
              record={record}
              onClose={() => setResortOpen(false)}
              onApply={(next, moved, marked) => {
                setResortOpen(false)
                void commit(next).then((ok) => {
                  if (ok) showToast([moved ? `서류 ${moved}개를 맞는 칸으로 옮겼습니다.` : '', marked ? `다른 회사 이름이 적힌 서류 ${marked}개를 표시했어요 — 서류함 맨 위에서 옮겨 주세요.` : ''].filter(Boolean).join(' '))
                })
              }}
            />
          </Suspense>
        )}

        {/* D-1082 지난해 것이 없는 서류 — 계약 중인 고객만 · 이 철에 부탁했으면 사라진다 */}
        {oldDocs.length > 0 && (
          <button
            type="button"
            onClick={() =>
              setMessage({
                title: '지난해 서류 요청',
                description: '지난해 것이 없는 서류만 골랐습니다. 보낸 뒤 [보냈어요] 를 누르면 서류가 들어올 때마다 줄어들어요.',
                text: yearDocsText({ ...record, uploadHint: undefined }, oldDocs, today),
                yearDocs: docSeason(today),
              })
            }
            className="tap t-sub inline-flex min-h-10 items-center gap-1.5 self-start text-left font-semibold break-keep text-brand-700 hover:underline"
            data-testid="year-docs-ask"
            data-guide="fn-year-docs"
          >
            <Send aria-hidden="true" className="size-4 shrink-0" /> 지난해 서류 {oldDocs.length}가지 부탁하기
          </button>
        )}

        {/* D-512 보낸 요청 문구가 남아 — 며칠째 · n/m 받음 · 남은 것만 다시 요청 · 다 받으면 할 일까지 끝내기 */}
        <DocRequestPanel
          record={record}
          today={today}
          onCommit={commit}
          onResend={(req) =>
            setMessage({
              title: '아직 안 온 서류 다시 요청',
              description: '지난번 부탁한 것 중 아직 안 온 것만 모았습니다. 보낸 뒤 [다시 보냈어요] 를 누르면 기다린 날을 새로 셉니다.',
              text: resendText(record, req, today, undefined, false),
              resendId: req.id,
            })
          }
          onJump={(key) => {
            setOpenDocs((cur) => new Set(cur).add(key))
            requestAnimationFrame(() => {
              const el = document.getElementById(`doc-card-${key}`)
              el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
              el?.focus({ preventScroll: true })
            })
          }}
          onSelf={selfTodo}
          onFinish={async (req) => {
            // 날을 달리 말씀해 나뉜 줄이 아직 기다리면 확인 할 일은 남긴다
            if (!req.todoId || todoStillWaiting(record, req, todayLocalDate())) return
            // 이 요청으로 만든 '받았는지 확인' 할 일 — 아직 안 끝났으면 끝낸다(못 찾거나 실패해도 요청은 끝낸다)
            try {
              const todo = (await listJournal(workspaceId)).find((e) => e.id === req.todoId)
              if (todo && !todo.completed) await updateJournalEntry(todo, { completed: true })
            } catch {
              showToast('할 일은 끝내지 못했어요 — 오늘 화면에서 직접 끝내 주세요.')
            }
          }}
        />

        {/* L-41 · D-652 고객이 올린 서류 n개 · 열린 링크 — 한 줄(없으면 안 그림) */}
        {upl.state && <UploadLinkBar state={upl.state} onOpen={(v) => setUplView(v)} />}

        {/* D-631 손볼 것 한 줄 · 보기 방식을 한 줄에(왼쪽 · 오른쪽) — 받음 줄 · 칩 · 보기 방식이 한 칸씩 세 줄로 쌓여 있었다. 좁으면 보기 방식이 아랫줄로 */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {/* D-147: 손볼 것만 한 줄 — 누르면 그 칸으로 */}
        <DocShelfBar
          summary={docShelfSummary(record, today, urgentDocs)}
          onReview={goReview}
          onJump={(key) => {
            setOpenDocs((cur) => new Set(cur).add(key))
            requestAnimationFrame(() => {
              const el = document.getElementById(`doc-card-${key}`)
              el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
              el?.focus({ preventScroll: true })
            })
          }}
        />

        {/* D-204: 보기 방식 — 목차(서류 칸)와 폴더(올린 그대로)를 같이 쓴다 */}
        {/* D-700 토스처럼 — 알약 두 개 대신 둘 중 하나 고르기(회색 판 + 흰 칸 · 다른 화면과 같은 모양) */}
        <div role="group" aria-label="서류함 보기" className="flex items-center gap-1 rounded-(--radius-control) bg-slate-100 p-1" data-testid="doc-view-switch">
          {(
            [
              // D-627 짧게 — 긴 이름은 마우스 · 화면 읽기로
              ['list', '목차', ListTree],
              ['folder', '폴더', FolderOpen],
            ] as const
          ).map(([v, name, Icon]) => (
            <button
              key={v}
              type="button"
              aria-pressed={docView === v}
              onClick={() => changeDocView(v)}
              data-testid={`doc-view-${v}`}
              data-guide="fn-docs-view"
              title={`${name}로 보기`}
              aria-label={`${name}로 보기`}
              className={`tap t-body flex min-h-10 items-center gap-2 rounded-[8px] px-4 font-semibold ${docView === v ? 'bg-white text-slate-900 shadow-(--shadow-card)' : 'text-slate-500 hover:text-slate-800'}`}
            >
              <Icon aria-hidden="true" className="size-4" />
              {name}
            </button>
          ))}
        </div>
        </div>

        {docView === 'folder' ? (
          <DocFolderView
            record={record}
            cloud={uploadable}
            onMove={(next, to, key) => moveAndReread(next, to, key)}
            onShowInList={(key) => {
              changeDocView('list')
              setOpenDocs((cur) => new Set(cur).add(key))
              window.setTimeout(() => {
                const el = document.getElementById(`doc-card-${key}`)
                el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
                el?.focus({ preventScroll: true })
              }, 80)
            }}
          />
        ) : (
        <>
        {/* D-488 무슨 서류인지 모르는 것은 맨 위 판 하나에 한 줄씩 — 큰 카드가 여러 개 늘어서지 않게 */}
        <OtherDocsPanel
          record={record}
          openKeys={openDocs}
          onMove={(next, to, key) => moveAndReread(next, to, key)}
          onDetail={(key) => {
            setOpenDocs((cur) => new Set(cur).add(key))
            window.setTimeout(() => {
              const el = document.getElementById(`doc-card-${key}`)
              el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
              el?.focus({ preventScroll: true })
            }, 80)
          }}
        />
        {(() => {
          // D-627 글자 수 한도 — 처음엔 서류 칸 5개(지금 필요한 것 먼저 · 펼쳐 둔 칸은 늘 보임). [n개 더 보기] 로 전부(기억 · [모두 펼치기] 따름)
          const allMetas = docOrder(allDocumentMetas(record), orderUrgent, recentDocs)
            // D-488 모음 판에 있는 기타 칸은 목차에서 빼 둔다([자세히] 로 펼치면 다시)
            .filter((meta) => !(isOtherCell(meta.label) && !!record.documents[meta.key]?.fileName && !openDocs.has(meta.key)))
          // D-895 방금(최근 7일) 넣은 칸 가운데 가장 최근 3개는 '지금 필요' 가 다섯을 넘어도 첫 화면에 — 넣은 서류가 안 보여 '안 들어갔네' 하지 않게
          const recentTop = new Set([...recentNow.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k))
          const shownMetas = docsAll ? allMetas : allMetas.filter((meta, i) => i < 5 || openDocs.has(meta.key) || recentTop.has(meta.key))
          return (
        <>
        {/* D-896 고르기 — [고르기] 를 눌렀을 때만 칸에 체크가 보인다(받음 표시와 따로) */}
        {docPick && (
          <div data-testid="doc-pick-bar" className="flex flex-wrap items-center gap-2 rounded-(--radius-panel) border border-slate-200 bg-white px-3 py-2">
            <span className="t-sub font-semibold text-slate-700">{docPick.size}개 고름</span>
            <Button variant="secondary" size="sm" data-testid="doc-pick-got" disabled={pickedNotGot.length === 0} onClick={markPickedGot}>
              받음으로 표시
            </Button>
            {pickedWithFile.length > 0 && (
              <InlineConfirm label="파일 지우기" testId="doc-pick-remove" question={`고른 서류 ${pickedWithFile.length}개의 파일을 지울까요?`} onConfirm={removePicked} />
            )}
            <Button variant="ghost" size="sm" data-testid="doc-pick-done" onClick={() => setDocPick(null)}>
              고르기 끝
            </Button>
          </div>
        )}
        {/* D-896 칸마다 제 높이로(items-start) — 옆 칸을 펼쳐도 이 칸이 따라 늘어나지 않는다 */}
        <div className="grid items-start gap-3 lg:grid-cols-2" data-doc-hints={docHints ? '1' : undefined}>
          {shownMetas
            .map((meta) => {
              const state = record.documents[meta.key] ?? emptyDocumentState()
              const view = documentStatus(meta.key, state, today, meta)
              const needed = servicesNeeding(meta.key)
              const urgent = urgentDocs.has(meta.key)
              /* 직접 만든 칸이면 이름을 고치고 없앨 수 있다 (D-82) */
              const custom = record.customDocuments.find((d) => d.key === meta.key)
              // D-896 받음 — 파일이 있으면 늘 받음(자료 쪽 withDocument · normalizeClientOps 가 지킨다) · 펼친 칸만 길다
              const got = state.received || !!state.fileName
              const open = openDocs.has(meta.key)
              return (
                <div
                  key={meta.key}
                  id={`doc-card-${meta.key}`}
                  data-doc-card={meta.key}
                  tabIndex={-1}
                  // D-375 박스 색은 하나로 — 만료 · 지금 필요 · 곧 만료는 칸 안 알약(빨강 · 남은 날)이 말한다(분홍 · 노랑 바탕 없앰)
                  className="@container flex scroll-mt-24 flex-col gap-2.5 rounded-(--radius-panel) border border-slate-200 bg-white px-4 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                >
                  {meta.needsFile && (
                    <input
                      ref={(el) => {
                        fileInputs.current[meta.key] = el
                      }}
                      type="file"
                      aria-hidden="true"
                      tabIndex={-1}
                      /* 형식을 제한하지 않는다 — 한글(HWP)·워드·엑셀·압축파일도 그대로 올린다.
                         휴대폰에서는 카메라로 찍은 사진도 여기서 바로 선택된다. */
                      className="hidden"
                      data-file-input={meta.key}
                      onChange={(e) => void onPickFile(meta.key, e.target.files?.[0])}
                    />
                  )}
                  {/* D-896 대표(2026-12-11): "서류 칸이 제각각이라 스크롤이 길다 — 전부 한 줄 칸 크기로 · 받은 것은 초록 '받음' · 단추와 [펼쳐보기] 만".
                      모든 칸이 같은 높이(PC 한 줄 · 휴대폰 두 줄): 상태 알약 · 이름 · 표시 / 파일 단추 · [펼쳐보기]. 발급일 · 메모 · 파일 이름 · 지우기는 펼친 뒤에 */}
                  <div className="flex items-center justify-between gap-2" data-doc-row={meta.key}>
                    <div className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5">
                      {/* 체크는 고르기일 뿐 — 받음을 바꾸지 않는다([고르기] 를 눌렀을 때만 보인다) */}
                      {docPick && (
                        <input
                          type="checkbox"
                          aria-label={`${meta.label} 고르기`}
                          data-testid={`doc-pick-${meta.key}`}
                          checked={docPick.has(meta.key)}
                          onChange={() =>
                            setDocPick((cur) => {
                              const next = new Set(cur ?? [])
                              if (next.has(meta.key)) next.delete(meta.key)
                              else next.add(meta.key)
                              return next
                            })
                          }
                          className="size-5 shrink-0 accent-brand-600"
                        />
                      )}
                      {/* 한 줄 높이 상자 — 자리가 모자란 표시는 다음 줄로 넘어가 통째로 접힌다(글자가 중간에 잘리지 않는다 · 펼치면 모두 보인다) */}
                      <div className={open ? 'flex min-w-0 flex-wrap items-center gap-1.5' : 'flex h-7 min-w-0 flex-wrap items-center gap-x-1.5 gap-y-3 overflow-hidden'}>
                        <span className="flex max-w-full min-w-0 items-center gap-1.5">
                          {/* 상태는 알약 하나 — 받음(초록 · 최근에 넣었으면 '오늘 받음') · 만료됨(빨강) · n일 남음(노랑) / 안 받음 · 지금 필요(빨강) · 요청함 */}
                          {got ? (
                            view.expired ? (
                              <span data-testid={`doc-state-${meta.key}`} data-state="got" data-expired="1" className="t-meta inline-flex shrink-0 items-center gap-1 rounded-full border border-danger-200 bg-danger-100 px-1.5 py-0.5 font-bold text-danger-700" title="받음 · 만료됨">
                                <FileWarning aria-hidden="true" className="size-3" />
                                만료됨
                              </span>
                            ) : view.expiringSoon ? (
                              <span data-testid={`doc-state-${meta.key}`} data-state="got" className="t-meta inline-flex shrink-0 items-center gap-1 rounded-full border border-warning-200 bg-warning-100 px-1.5 py-0.5 font-bold text-warning-800" title="받음 · 곧 만료">
                                {dueText(view.daysLeft)}
                              </span>
                            ) : (
                              <span data-testid={`doc-state-${meta.key}`} data-state="got" className="t-meta inline-flex shrink-0 items-center gap-1 rounded-full border border-success-200 bg-success-50 px-1.5 py-0.5 font-semibold text-success-700">
                                <span aria-hidden="true" className="size-1.5 rounded-full bg-success-500" />
                                {/* D-895 방금 넣은 칸 — '오늘 받음 · 어제 받음 · n월 n일 받음' */}
                                {recentNow.has(meta.key) ? <span data-testid={`doc-put-day-${meta.key}`}>{putDayText(recentNow.get(meta.key) ?? 0, today)}</span> : '받음'}
                              </span>
                            )
                          ) : reqKeys.has(meta.key) ? (
                            // D-512 고객에게 부탁해 둔 서류는 '안 받음' 대신 '요청함 · N일째'(3일 넘으면 빨간 글자)
                            <span data-testid="doc-req-chip" className={`t-meta inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-1.5 py-0.5 font-semibold ${(reqKeys.get(meta.key)?.days ?? 0) >= 3 ? 'text-danger-700' : 'text-slate-600'}`}>
                              요청함 · {reqKeys.get(meta.key)?.due ? `${dueMd(reqKeys.get(meta.key)!.due)}까지` : (reqKeys.get(meta.key)?.days ?? 0) === 0 ? '오늘' : `${reqKeys.get(meta.key)?.days}일째`}
                            </span>
                          ) : (
                            // D-627 지금 필요한데 안 받은 칸은 알약 하나('지금 필요')
                            <span data-testid={`doc-state-${meta.key}`} data-state="none" className="t-meta inline-flex shrink-0 items-center gap-1 rounded-full border border-danger-200 bg-danger-50 px-1.5 py-0.5 font-semibold text-danger-700" title={urgent ? '안 받음 · 지금 필요' : undefined}>
                              <span aria-hidden="true" className="size-1.5 rounded-full bg-danger-500" />
                              {urgent ? '지금 필요' : '안 받음'}
                            </span>
                          )}
                          <span className={`text-[1rem] font-bold text-slate-900 ${open ? 'min-w-0 break-keep' : 'min-w-12 truncate'}`} title={meta.label}>
                            {meta.label}
                          </span>
                        </span>
                        {/* D-518 받았지만 이 서류에서 읽은 정보를 아직 확인하지 않음 — 누르면 맞춤 추천의 확인 칸으로 */}
                        {got && (reviewKeys.get(meta.key) ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault()
                              goReview()
                            }}
                            data-testid="doc-review-chip"
                            className="tap t-meta inline-flex shrink-0 items-center gap-1 rounded-full border border-warning-200 bg-warning-50 px-1.5 py-0.5 font-semibold text-warning-800"
                          >
                            확인할 정보 {reviewKeys.get(meta.key)}
                          </button>
                        )}
                        {got && reqKeys.has(meta.key) && (
                          <span data-testid="doc-req-chip" className="t-meta inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-1.5 py-0.5 font-semibold text-brand-700">
                            새 발급본 요청함
                          </span>
                        )}
                        {urgent && (got || reqKeys.has(meta.key)) && (
                          <span className="shrink-0 rounded-full border border-danger-200 bg-danger-100 px-1.5 py-0.5 t-meta font-bold text-danger-700">
                            지금 필요
                          </span>
                        )}
                        {meta.sensitive && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 t-meta font-medium text-slate-500">
                            <ShieldAlert aria-hidden="true" className="size-3" />
                            민감
                          </span>
                        )}
                        {open && custom && (
                          <span className="shrink-0 rounded-full border border-brand-200 bg-brand-50 px-1.5 py-0.5 t-meta font-medium text-brand-700">
                            직접 만든 칸
                          </span>
                        )}
                      </div>
                      {got && meta.needsFile && !state.fileName && <span className="sr-only" data-testid={`doc-compact-nofile-${meta.key}`}>파일 없음</span>}
                    </div>
                    <div className="flex shrink-0 items-center justify-end gap-1">
                      {/* D-129: 파일이 있으면 여기서 바로 — 미리보기 · 새 창 · 내려받기 · 교체(안 받은 칸은 파일 첨부) · 펼치면 아래 큰 단추로 */}
                      {!open && meta.needsFile && (
                        <DocFileActions
                          label={meta.label}
                          storagePath={state.storagePath}
                          fileName={state.fileName}
                          onReplace={() => fileInputs.current[meta.key]?.click()}
                          iconOnly
                          collapse
                        />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setOpenDocs((cur) => {
                            const next = new Set(cur)
                            if (next.has(meta.key)) next.delete(meta.key)
                            else next.add(meta.key)
                            return next
                          })
                        }
                        aria-expanded={open}
                        aria-label={`${meta.label} ${open ? '접기' : '펼쳐보기'}`}
                        title={open ? '접기' : '펼쳐보기 — 발급일 · 메모 · 파일 이름 · 지우기'}
                        data-testid={`doc-open-${meta.key}`}
                        className="tap t-sub inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-(--radius-control) px-2 font-semibold text-brand-700 hover:bg-brand-50"
                      >
                        <span className="hidden @[36rem]:inline">{open ? '접기' : '펼쳐보기'}</span>
                        <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {open && (
                    <div className="flex flex-col gap-2.5" data-doc-open={meta.key}>
                      {meta.hint && <span className="block text-[0.875rem] break-keep text-slate-500">{meta.hint}</span>}
                      {/* D-1104 재무제표 칸 — 지난해와 견주는 한 장 */}
                      {got && /재무\s*제표/.test(meta.label) && (
                        <Button variant="secondary" size="sm" className="self-start" data-testid={`doc-fin-${meta.key}`} data-guide="fn-fin-compare" onClick={() => setFinOpen(true)}>
                          지난해와 견줘 보기
                        </Button>
                      )}
                      {/* 받음은 여기서만 손으로 — 파일을 넣으면 저절로 받음(파일이 있는 칸은 '안 받음' 이 될 수 없다) */}
                      {!got && (
                        <Button
                          variant="secondary"
                          size="sm"
                          className="self-start"
                          data-testid={`doc-got-${meta.key}`}
                          aria-label={`${meta.label} 받음으로 표시`}
                          onClick={() => void commit(withDocument(record, meta.key, { received: true }))}
                        >
                          <Check aria-hidden="true" className="size-3.5" /> 받음으로 표시
                        </Button>
                      )}
                      {got && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {(meta.validMonths !== null || !!state.validUntil) && (
                            <label className="text-[0.875rem] font-medium text-slate-600">
                              발급일
                              <input
                                type="date"
                                max={today}
                                value={state.issuedAt}
                                // D-181: 발급일을 손으로 고치면 서류에서 읽은 유효기간 끝은 지운다(새 서류일 수 있다)
                                onChange={(e) => void commit(withDocument(record, meta.key, { issuedAt: e.target.value, validUntil: undefined }))}
                                className={`mt-1 ${inputCls}`}
                              />
                              <span data-testid={`doc-expiry-${meta.key}`} className="mt-1 block text-[0.875rem] text-slate-500">
                                {state.issuedAt > today
                                  ? '앞날이에요 — 서류에 적힌 발급일이 맞는지 봐 주세요'
                                  : state.validUntil && view.expiresOn
                                  ? `${view.expiresOn}까지 유효 (서류에 적힌 유효기간)`
                                  : view.expiresOn
                                    ? `${view.expiresOn}까지 유효${expiryDate(state.issuedAt, meta.validMonths) === view.expiresOn ? ` (${meta.validMonths}개월)` : ' (다음 결산서가 나올 때까지)'}`
                                    : `유효 ${meta.validMonths}개월 — 발급일을 넣어주세요`}
                              </span>
                            </label>
                          )}
                          <label className="text-[0.875rem] font-medium text-slate-600">
                            {meta.key === 'jointCertificate' ? '보관 위치 (비밀번호는 적지 마세요)' : '메모'}
                            <input
                              value={state.note}
                              onChange={(e) => void commit(withDocument(record, meta.key, { note: e.target.value }), true)}
                              placeholder={
                                meta.key === 'jointCertificate'
                                  ? '예: 대표님 USB / 회사 PC 바탕화면'
                                  : meta.needsFile
                                    ? '예: 8월 갱신본'
                                    : '값을 적어 두세요'
                              }
                              className={`mt-1 ${inputCls}`}
                            />
                          </label>
                        </div>
                      )}

                      {meta.needsFile && (
                        <div className="flex flex-col gap-1.5">
                          {state.fileName && (
                            <span className="t-sub inline-flex min-w-0 items-center gap-1 text-slate-600">
                              <Paperclip aria-hidden="true" className="size-3.5 shrink-0" />
                              <span className="truncate">{state.fileName}</span>
                              {state.fileSize > 0 && <span className="shrink-0 text-slate-400">{formatFileSize(state.fileSize)}</span>}
                            </span>
                          )}
                          <span className="flex flex-wrap items-center gap-1.5">
                            <DocFileActions
                              label={meta.label}
                              storagePath={state.storagePath}
                              fileName={state.fileName}
                              onReplace={() => fileInputs.current[meta.key]?.click()}
                            />
                            {state.fileName && (
                              <InlineConfirm
                                label="파일 지우기"
                                testId={`doc-remove-${meta.key}`}
                                question={custom ? `'${meta.label}' 칸과 파일을 지울까요?` : `'${meta.label}' 파일을 지울까요?`}
                                onConfirm={() => {
                                  void commit(withoutDocumentFile(record, meta.key, { withDoc: withDocument, withoutCustom: withoutCustomDocument })).then((ok) => {
                                    if (ok) showToast(`${meta.label} 파일을 서류함에서 지웠습니다.`)
                                  })
                                }}
                              />
                            )}
                            {state.fileName && movableTo.length > 0 && (
                              <button type="button" onClick={() => setTransfer({ key: meta.key, toId: '' })} data-testid={`doc-transfer-${meta.key}`} className="tap t-sub inline-flex min-h-10 items-center px-2 font-medium text-slate-500 hover:text-brand-700 hover:underline">
                                다른 업체로 옮기기
                              </button>
                            )}
                          </span>
                          {!uploadable && !state.fileName && (
                            <span className="t-meta break-keep text-slate-500">파일 첨부는 클라우드를 연결하면 켜집니다.</span>
                          )}
                        </div>
                      )}

                      {needed.length > 0 && (
                        <p className="text-[0.875rem] break-keep text-slate-500">
                          필요한 업무: {needed.map((s) => s.shortLabel).join(', ')}
                        </p>
                      )}

                      {/* 이 서류를 쓰는 도구 (D-90) — 올려 두면 그 도구가 바로 돈다 */}
                      {!customer && toolsNeeding(meta.key).length > 0 && (
                        <p className="text-[0.875rem] break-keep text-brand-700" data-testid={`doc-tools-${meta.key}`}>
                          <Wrench aria-hidden="true" className="mr-1 inline size-3.5 align-[-2px]" />
                          이 서류를 쓰는 도구: {toolsNeeding(meta.key).map((t) => t.label).join(' · ')}
                        </p>
                      )}

                      {/* D-147: 기타 칸 — 무슨 서류인지 고르면 맞는 칸으로 */}
                      <DocKindPicker record={record} docKey={meta.key} onMove={(next, to, key) => moveAndReread(next, to, key)} />

                      {custom &&
                        (renamingDoc === custom.id ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              autoFocus
                              aria-label={`${meta.label} 이름 고치기`}
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              className={inputCls}
                            />
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={renameDraft.trim() === ''}
                              onClick={() => {
                                void commit(withCustomDocument(record, { id: custom.id, label: renameDraft }))
                                setRenamingDoc(null)
                              }}
                            >
                              저장
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setRenamingDoc(null)}>
                              취소
                            </Button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingDoc(custom.id)
                                setRenameDraft(custom.label)
                              }}
                              className="tap t-sub inline-flex items-center font-medium text-slate-500 hover:text-brand-700 hover:underline"
                            >
                              이름 고치기
                            </button>
                            {/* D-122: 칸을 없애기 전에 한 번 묻는다(업체 정보의 직접 만든 칸과 같게) · D-146: 파일이 있으면 '파일 지우기' 하나로 */}
                            {!state.fileName && <InlineConfirm
                              label="칸 없애기"
                              question={`'${custom.label}' 칸을 없앨까요?`}
                              confirmLabel="없애기"
                              onConfirm={() => {
                                void commit(withoutCustomDocument(record, custom.id)).then((ok) => {
                                  if (ok) showToast('서류 칸을 없앴습니다. 올린 파일은 아래 ‘칸이 없어진 서류의 파일’ 에 남아 있습니다.')
                                })
                              }}
                            />}
                          </div>
                        ))}

                      {/* 파일 없이 받음으로 적어 둔 칸만 되돌릴 수 있다(한 번 더 묻는다) — 파일이 있으면 [파일 지우기] 가 그 일을 한다 */}
                      {got && !state.fileName && (
                        <InlineConfirm
                          icon={null}
                          label="안 받음으로 되돌리기"
                          testId={`doc-ungot-${meta.key}`}
                          question={`'${meta.label}' 칸을 안 받은 것으로 되돌릴까요?`}
                          confirmLabel="네, 되돌립니다"
                          onConfirm={() => void commit(withDocument(record, meta.key, { received: false }))}
                          className="self-start"
                        />
                      )}
                    </div>
                  )}
                </div>
              )
            })}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {shownMetas.length < allMetas.length && (
            <button type="button" onClick={() => setDocsAll(true)} data-testid="docs-show-all" className="tap t-sub self-start rounded-(--radius-control) px-3 py-2 font-semibold text-brand-700 hover:bg-brand-50">
              {allMetas.length - shownMetas.length}개 더 보기
            </button>
          )}
          {!docPick && (
            <button
              type="button"
              onClick={() => setDocPick(new Set())}
              data-testid="doc-pick-on"
              title="여러 서류를 골라 한꺼번에 받음으로 표시하거나 파일을 지워요"
              className="tap t-sub inline-flex items-center gap-1 rounded-(--radius-control) px-3 py-2 font-semibold text-slate-600 hover:bg-slate-100"
            >
              <ListChecks aria-hidden="true" className="size-4" />
              고르기
            </button>
          )}
        </div>
        </>
          )
        })()}
        </>
        )}

        {/*
          서류 칸 직접 만들기 (D-82).
          기본 10종으로 안 되는 서류가 늘 있다 — 법인인감증명서·국세완납증명서·재무제표.
          만든 칸은 기본 서류와 똑같이 받았는지·발급일·메모·파일을 쓴다.
        */}
        {/* D-627 글자 수 한도 — 처음엔 [서류 칸 직접 만들기] 단추 하나, 누르면 이름 · 유효기간 칸(기억 · [모두 펼치기] 따름) */}
        {!docCustomOpen ? (
          // D-627 칸을 다 펼쳤을 때만(칸이 5개보다 많으면 [n개 더 보기] 다음)
          (docsAll || allDocumentMetas(record).length <= 5) && <button type="button" onClick={() => setDocCustomOpen(true)} data-testid="doc-custom-open" className="tap t-sub inline-flex w-fit items-center gap-1.5 self-start rounded-(--radius-control) border border-dashed border-slate-300 bg-white px-3.5 py-2 font-medium text-slate-600 hover:border-brand-400 hover:text-brand-700">
            <Plus aria-hidden="true" className="size-4" />
            서류 칸 만들기
          </button>
        ) : (
        <div className="flex flex-wrap items-end gap-2 rounded-(--radius-panel) border border-dashed border-slate-300 bg-white p-4">
          {/* 휴대폰에서는 이름 칸이 한 줄을 다 쓴다 — 유효기간·단추와 나눠 쓰면 이름 칸이 짜부라진다(화면 규칙 §9) */}
          <label className="w-full text-[0.875rem] font-medium text-slate-600 sm:w-auto sm:max-w-xs sm:flex-1">
            서류 이름
            <input
              aria-label="새 서류 칸 이름"
              value={newDocLabel}
              onChange={(e) => setNewDocLabel(e.target.value)}
              placeholder="예: 법인인감증명서"
              className={`mt-1 ${inputCls}`}
            />
          </label>
          <label className="w-28 text-[0.875rem] font-medium text-slate-600">
            유효기간(개월)
            <input
              aria-label="새 서류 칸 유효기간"
              value={newDocMonths}
              onChange={(e) => setNewDocMonths(e.target.value.replace(/\D/g, ''))}
              inputMode="numeric"
              placeholder="없음"
              className={`mt-1 ${inputCls}`}
            />
          </label>
          {/* D-192: '기본 서류에 없는 서류를…' 설명은 단추 옆 ⓘ 로 */}
          <HintTip tip="기본 서류에 없는 서류 칸을 만듭니다. 유효기간을 넣으면 발급일 기준으로 만료를 알려 드립니다." label="서류 칸 추가">
          <Button
            variant="secondary"
            disabled={newDocLabel.trim() === ''}
            onClick={() => {
              // D-125: 저장이 된 뒤에만 칸을 비우고 알린다(실패하면 적은 이름이 남는다)
              void commit(
                withCustomDocument(record, {
                  label: newDocLabel,
                  validMonths: newDocMonths === '' ? null : Number(newDocMonths),
                }),
              ).then((ok) => {
                if (!ok) return
                setNewDocLabel('')
                setNewDocMonths('')
                showToast('서류 칸을 만들었습니다.')
              })
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            서류 칸 추가
          </Button>
          </HintTip>
        </div>
        )}

        {/* D-129: 예전 '파일' 탭 — 고객과 주고받은 파일 · 칸이 없어진 서류의 파일도 서류 탭 아래에서 */}
        <Suspense fallback={null}><ClientSharedFiles record={record} workspaceId={workspaceId} onCommit={commit} latest={() => current() ?? record} /></Suspense>
      </section>

      )}

      {tab === 'funding' && (
        <Suspense fallback={<TabWait />}><FundingSection
          record={record}
          today={today}
          onAdd={(input) => commit(withNewFunding(record, input))}
          onChange={(id, patch) => {
            // D-991 · D-1064 실제 입금 · 확정 금액을 고치면 걸어 둔 성공보수도 같이(applyMoney 한 곳) — 저장이 끝난 뒤 알린다
            const out = withFundingEdit(current() ?? record, id, patch, today)
            void commit(out.record).then((ok) => {
              if (ok && out.text) showToast(out.text, { label: '수금 탭', onClick: () => setTab('fees') })
            })
          }}
          onRemove={(id) => void commit(withoutFundingMoney(current() ?? record, id))}
          onToggleDoc={(id, label, done) => void commit(withApplyDocDone(current() ?? record, id, label, done))}
          docsHref={`/ops/clients/${record.id}?tab=docs`}
          onUpdate={(change, message) => void commit(change(current() ?? record)).then((ok) => ok && message && showToast(message))}
          feesHref={`/ops/clients/${record.id}?tab=fees`}
          portal={portalReq}
          workspaceId={workspaceId}
          onAsked={(title, text, due) => sendRequest(title, text, true, due)}
          planNow={searchParams.get('plan') ?? ''}
          onPlanNow={(found) => {
            if (!found) showToast('준비 중인 신청 건이 없어요 — 지원사업에서 [신청 준비] 를 먼저 눌러 주세요')
            setSearchParams(
              (cur) => {
                const next = new URLSearchParams(cur)
                next.delete('plan')
                return next
              },
              { replace: true },
            )
          }}
        /></Suspense>
      )}

      {tab === 'consulting' && <Suspense fallback={<TabWait />}><ClientConsultingTab record={record} workspaceId={workspaceId} /></Suspense>}

      {tab === 'fees' && <Suspense fallback={<TabWait />}><FeesPanel key={refundAsk ? `refund:${refundAsk.at}` : 'fees'} record={record} onChange={commit} today={today} onSaved={adoptSaved} refund={refundAsk} onBill={() => setBillOpen({})} /></Suspense>}

      {tab === 'ai' && (
        <Suspense fallback={<p className="t-sub text-slate-500">AI 전략실을 여는 중…</p>}>
          <ClientAiTab record={record} />
        </Suspense>
      )}

      {tab === 'portal' && <Suspense fallback={<TabWait />}><PortalTab record={record} workspaceId={workspaceId} onRecordChange={commit} latest={() => current() ?? record} /></Suspense>}

      {tab === 'journal' && (
        <>
          <Suspense fallback={<TabWait />}><ClientJournalTab record={record} workspaceId={workspaceId} userId={userId} onCommit={commit} latest={current} onKakao={kakao.enabled ? (text) => openKakao(text, record.id) : undefined} key={journalTick} /></Suspense>
          <NotesSection
            record={record}
            allowAdd={false}
            onAdd={(text) => commit(withNewNote(record, text))}
            onEdit={(id, text) => commit(withNoteText(record, id, text))}
            onPin={(id, pinned) => commit(withNotePinned(record, id, pinned))}
            onDelete={(id) => commit(withoutNote(record, id))}
          />
        </>
      )}

      {reportOpen && (
        <Suspense fallback={null}><ClientReportSheet
          record={record}
          workspaceId={workspaceId}
          today={today}
          initialPeriod={reportPeriodParam}
          onClose={() => {
            setReportOpen(false)
            if (searchParams.has('report')) {
              const next = new URLSearchParams(searchParams)
              next.delete('report')
              next.delete('period')
              setSearchParams(next, { replace: true, state: location.state })
            }
          }}
        /></Suspense>
      )}

      {appt.sheet}
      {stopWhy.sheet}
      {goOut.sheet}
      {kakao.sheet}
      {answers.sheet}
      {offerSheet.sheet}
      {askFacts.sheet}
      {askSlots.sheet}
      {billOpen && (
        <Suspense fallback={null}>
          <BillSheet record={record} today={today} workspaceId={workspaceId} userId={userId} kind={billOpen.kind} onSaved={adoptSaved} onClose={() => setBillOpen(null)} />
        </Suspense>
      )}
      {finOpen && (
        <Suspense fallback={null}>
          <FinSheet
            record={record}
            today={today}
            workspaceId={workspaceId}
            onSaved={adoptSaved}
            onUpload={() => {
              setFinOpen(false)
              openUpload()
            }}
            onClose={() => setFinOpen(false)}
          />
        </Suspense>
      )}
      {goalsOpen && (
        <Suspense fallback={null}>
          <YearGoalSheet
            record={record}
            today={today}
            workspaceId={workspaceId}
            startYear={typeof goalsOpen === 'number' ? goalsOpen : undefined}
            said={goalSaid}
            onSaved={adoptSaved}
            onYearPlan={
              customer
                ? undefined
                : () => {
                    setGoalsOpen(false)
                    navigate(`/ops/clients/${encodeURIComponent(record.id)}?tab=smart&year=1`)
                  }
            }
            onClose={() => {
              setGoalsOpen(false)
              setGoalSaid(undefined)
            }}
          />
        </Suspense>
      )}
      {handedOpen && (
        <Suspense fallback={null}>
          <HandedSheet
            record={record}
            today={today}
            workspaceId={workspaceId}
            focus={handedOpen.focus}
            start={handedOpen.start}
            onSaved={adoptSaved}
            onWork={(key) => {
              setHandedOpen(null)
              setSearchParams((cur) => {
                const next = new URLSearchParams(cur)
                next.set('tab', 'work')
                next.set('svc', key)
                return next
              })
            }}
            onClose={() => setHandedOpen(null)}
          />
        </Suspense>
      )}
      {keepOpen && (
        <Suspense fallback={null}>
          <KeepSheet
            record={record}
            today={today}
            workspaceId={workspaceId}
            onSaved={adoptSaved}
            onLetter={() => {
              setKeepOpen(false)
              setNowSheet('notices')
            }}
            onClose={() => setKeepOpen(false)}
          />
        </Suspense>
      )}
      {hireOpen && (
        <Suspense fallback={null}>
          <HirePlanSheet
            record={record}
            today={today}
            workspaceId={workspaceId}
            focus={hireOpen.focus}
            startKind={hireOpen.kind}
            start={hireOpen.start}
            onSaved={adoptSaved}
            onAskDocs={(text) => {
              setHireOpen(null)
              setMessage({ title: '새로 온 직원 서류 요청', description: '이미 부탁한 것과 받은 것은 뺐습니다. 보낸 뒤 [보냈어요] 를 누르면 서류가 들어올 때마다 줄어들어요.', text })
            }}
            onEmployment={() => navigate(`/tools/employment?client=${encodeURIComponent(record.id)}`)}
            onClose={() => setHireOpen(null)}
          />
        </Suspense>
      )}
      {renewOpen && (
        <Suspense fallback={null}>
          <RenewOfferSheet record={record} today={today} workspaceId={workspaceId} onSaved={adoptSaved} onClose={() => setRenewOpen(false)} />
        </Suspense>
      )}
      {monthNews.sheet(newsDue, progressNow)}
      {refer.sheet(referDue)}

      {originalsOpen && <Suspense fallback={null}><DocOriginalsSheet record={record} today={today} onClose={() => setOriginalsOpen(false)} /></Suspense>}

      {uplView && upl.state && workspaceId && (
        <UploadLinkSheet
          record={record}
          workspaceId={workspaceId}
          today={today}
          state={upl.state}
          initialView={uplView}
          onClose={() => setUplView(null)}
          onCommit={commit}
          current={current}
          onLink={syncUploadHint}
          onSent={(text) => sendRequest('서류 올리기 링크 요청', text, true)}
          notify={{
            count: gotNoticeCount(record, today),
            open: () => {
              setUplView(null)
              setNowSheet('notices')
            },
          }}
        />
      )}

      {/* D-1125 [더보기] — 할 수 있는 일을 다섯 묶음으로(계약 전이면 제안 · 돈, 계약한 고객이면 보내기부터) */}
      {moreOpen && (
        <ClientMenuSheet
          first={contractStageOf(record.status) === 'pre' ? 'deal' : 'send'}
          // D-295 · D-544 업체에서 바로 AI 전략실로(팀장에게는 없음)
          onAi={!pilot && ownerAi !== 'no' && tab !== 'ai' ? () => setTab('ai') : undefined}
          onClose={() => setMoreOpen(false)}
          items={[
            /* ── 보내기 ── */
            {
              key: 'doc-request',
              tab: 'send',
              label: '서류 요청 문구',
              icon: <Send aria-hidden="true" className="size-4" />,
              guide: 'fn-docs-request',
              onSelect: () =>
                setMessage({
                  title: '서류 요청 문구',
                  description: '지금 진행 중인 업무에 필요한데 아직 없는 서류만 골라 정리했습니다.',
                  text: buildDocumentRequestMessage(record, today),
                }),
            },
            // L-41 · D-652 업체 대표가 휴대폰으로 바로 올리는 링크
            upl.state && {
              key: 'upload-link',
              tab: 'send',
              label: '서류 올리기 링크 보내기',
              note: upl.state.files.length ? `받은 서류 ${upl.state.files.length}` : '',
              icon: <Link2 aria-hidden="true" className="size-4" />,
              onSelect: () => setUplView(upl.state?.files.length ? 'inbox' : upl.state?.link ? 'ready' : 'make'),
            },
            // D-1054 '지금 어디까지 됐어요?' — 줄을 고르고 고쳐 보낸다(다음 할 일 · 내부 글은 꺼 둔 채)
            newsEnabled && {
              key: 'status-report',
              tab: 'send',
              label: '진행 상황 알리기',
              icon: <ClipboardCopy aria-hidden="true" className="size-4" />,
              guide: 'fn-progress-news',
              onSelect: () => {
                // D-1013 알릴 업무가 없으면 빈 창 대신 업무 탭으로
                if (!hasProgress(record)) {
                  setTab('work')
                  showToast('아직 시작한 업무가 없어요 — 업무를 진행 중으로 바꾸면 보낼 글이 만들어져요.')
                  return
                }
                openNews(record, NOW_YM)
              },
            },
            // D-1021 그 달에 한 일 · 앞으로 할 일을 고객에게
            newsEnabled && contractStageOf(record.status) !== 'pre' && {
              key: 'month-news',
              tab: 'send',
              label: '이번 달 한 일 알리기',
              icon: <ListChecks aria-hidden="true" className="size-4" />,
              guide: 'fn-month-news',
              onSelect: () => openNews(record),
            },
            // D-1123 아직 모르는 회사 정보를 번호로 한 번에 여쭙고, 답장을 붙여 넣으면 칸이 채워진다
            askFacts.enabled && {
              key: 'facts',
              tab: 'send',
              label: '회사 정보 여쭙기',
              icon: <MessageCircleQuestion aria-hidden="true" className="size-4" />,
              guide: 'fn-ask-facts',
              onSelect: () => askFacts.open(latestRef.current ?? record),
            },
            // D-1023 부탁 글 + 그대로 전달할 글(내 상담 신청 주소)
            referEnabled && contractStageOf(record.status) !== 'pre' && {
              key: 'refer',
              tab: 'send',
              label: '소개 부탁',
              icon: <UserPlus aria-hidden="true" className="size-4" />,
              guide: 'fn-refer',
              onSelect: () => openRefer(record),
            },
            // D-1058 후기 부탁 글 · 받은 후기 적기(어디까지 써도 되는지)
            referEnabled && contractStageOf(record.status) !== 'pre' && {
              key: 'review',
              tab: 'send',
              label: '후기 부탁 · 받은 후기',
              note: record.reviews?.length ? String(record.reviews.length) : '',
              icon: <MessageSquareQuote aria-hidden="true" className="size-4" />,
              guide: 'fn-review',
              onSelect: () => openRefer(record, 'review'),
            },

            /* ── 제안 · 돈 ── */
            offerEnabled
              ? { key: 'offer', tab: 'deal', label: '제안서 한 장', icon: <FileText aria-hidden="true" className="size-4" />, guide: 'fn-offer-sheet', onSelect: () => openOffer(latestRef.current ?? record) }
              : !customer && { key: 'offer', tab: 'deal', label: '제안서(상품 · 제안)', icon: <FileText aria-hidden="true" className="size-4" />, onSelect: () => navigate(`/sales/proposal?client=${encodeURIComponent(record.id)}`) },
            !customer && { key: 'diag', tab: 'deal', label: '맞춤 진단서', icon: <ClipboardCheck aria-hidden="true" className="size-4" />, onSelect: () => navigate(`/ops/clients/${encodeURIComponent(record.id)}?tab=smart&diag=1`) },
            // D-1124 견적서 · 청구서 한 장
            // D-1127 비용 · 기간 · 안 되면 어떻게 되는지 — 늘 받는 물음에 내가 하던 답을 이 고객 이름으로
            answers.enabled && { key: 'answers', tab: 'deal', label: '물으시면 하던 답', icon: <MessageCircleReply aria-hidden="true" className="size-4" />, guide: 'fn-answers', onSelect: () => openAnswers(latestRef.current ?? record) },
            { key: 'bill', tab: 'deal', label: '견적서 · 청구서', icon: <ReceiptText aria-hidden="true" className="size-4" />, guide: 'fn-bill', onSelect: () => setBillOpen({}) },
            contractStageOf(record.status) !== 'pre' && { key: 'renew', tab: 'deal', label: '재계약 제안서', icon: <RefreshCcw aria-hidden="true" className="size-4" />, guide: 'fn-renew-offer', onSelect: () => setRenewOpen(true) },
            // D-154 고객 미팅 · 재계약 때 드리는 '함께 만든 성과' 한 장
            { key: 'report', tab: 'deal', label: '성과 보고서 한 장', note: '인쇄 · PDF', icon: <FileText aria-hidden="true" className="size-4" />, onSelect: () => setReportOpen(true) },
            { key: 'fin', tab: 'deal', label: '결산을 지난해와 비교', icon: <ChartColumn aria-hidden="true" className="size-4" />, guide: 'fn-fin-compare', onSelect: () => setFinOpen(true) },

            /* ── 챙기기 ── */
            { key: 'meeting', tab: 'care', label: '미팅 준비', icon: <Presentation aria-hidden="true" className="size-4" />, onSelect: () => navigate(`/sales/meeting?client=${encodeURIComponent(record.id)}`) },
            !customer && { key: 'talk', tab: 'care', label: '말하기 대본', icon: <MessageSquareText aria-hidden="true" className="size-4" />, onSelect: () => navigate(`/ops/clients/${encodeURIComponent(record.id)}?tab=smart&talk=1`) },
            kakao.enabled && { key: 'kakao', tab: 'care', label: '카톡 대화 붙여넣기', icon: <ClipboardPaste aria-hidden="true" className="size-4" />, guide: 'fn-kakao', onSelect: () => openKakao('', record.id) },
            // D-1110 인증 · 확인서 · 특허가 언제 끝나는지 — 끊기기 전에 다시 신청하게
            contractStageOf(record.status) !== 'pre' && { key: 'keep', tab: 'care', label: '인증 · 특허 이어 가기', icon: <ShieldCheck aria-hidden="true" className="size-4" />, guide: 'fn-keep-rights', onSelect: () => setKeepOpen(true) },
            // D-1120 세무사 · 노무사 · 변리사 · 법무사께 넘긴 일
            { key: 'handed', tab: 'care', label: '전문가에게 넘긴 일', note: openHanded(record).length ? String(openHanded(record).length) : '', icon: <Handshake aria-hidden="true" className="size-4" />, guide: 'fn-handed', onSelect: () => setHandedOpen({ focus: '' }) },
            // D-1107 상담에서 들은 채용 · 정규직 전환 · 육아휴직 계획 — 뽑기 전에 챙기게
            !customer && { key: 'hire', tab: 'care', label: '채용 계획 적기', note: openPlanCount(record) ? String(openPlanCount(record)) : '', icon: <BriefcaseBusiness aria-hidden="true" className="size-4" />, guide: 'fn-hire-plan', onSelect: () => setHireOpen({ focus: '' }) },
            // D-1128 올해 함께 이룰 것 — 1년 일정표는 그 창 안에서(한 묶음 일곱 줄 · 구독 고객에게는 일정표가 닫혀 있다)
            { key: 'goals', tab: 'care', label: customer ? '올해 함께 이룰 것' : '올해 목표 · 1년 일정표', icon: <CalendarRange aria-hidden="true" className="size-4" />, guide: 'fn-year-goals', onSelect: () => setGoalsOpen(true) },

            /* ── 자료 ── */
            // D-157 업체 홈 더보기에서도 서류 한꺼번에 올리기(대표 요청)
            { key: 'upload', tab: 'data', label: '서류 올리기', note: '파일 · 폴더째', icon: <FileUp aria-hidden="true" className="size-4" />, onSelect: openUpload },
            // D-549 SAFE-5 서류 원본 한 번에 — 칸 이름 그대로 압축 하나(정책자금 신청 서류만도)
            uploadable && originalItems(record).length > 0 && { key: 'doc-originals', tab: 'data', label: '서류 원본 내려받기', note: `ZIP · ${originalItems(record).length}개`, icon: <FileArchive aria-hidden="true" className="size-4" />, onSelect: () => setOriginalsOpen(true) },
            { key: 'import', tab: 'data', label: '서류에서 회사 정보 불러오기', icon: <Upload aria-hidden="true" className="size-4" />, onSelect: () => setImportOpen(true) },
            { key: 'funding', tab: 'data', label: '자금 · 지원사업 보기', note: record.fundingApplications.length > 0 ? `${record.fundingApplications.length}건` : '', icon: <Landmark aria-hidden="true" className="size-4" />, onSelect: () => setTab('funding') },
            // D-129 기본 탭 줄에서 뺀 영역 — 기능과 기록은 그대로, 여기서 연다
            !pilot && { key: 'consulting', tab: 'data', label: '컨설팅 프로젝트(특허 · MVP)', icon: <Workflow aria-hidden="true" className="size-4" />, onSelect: () => setTab('consulting') },
            // D-680 고객사 → 마케팅 — 이 업체를 고른 채로 스레드 쓰기의 사례 판이 열린다(이름을 가린 한 줄)
            caseWriteOpen && { key: 'case', tab: 'data', label: '이 업체 사례로 글 쓰기', note: '이름 가림', icon: <PenLine aria-hidden="true" className="size-4" />, guide: 'fn-client-case', onSelect: () => navigate(`/marketing/threads?case=${encodeURIComponent(record.id)}`) },
            // D-680 사례 공개 허락 — 고객이 '글에 회사 이름을 써도 된다' 고 한 날을 적어 둔다 · 다시 누르면 취소
            caseWriteOpen && {
              key: 'case-consent',
              tab: 'data',
              label: record.caseConsent ? '사례 공개 허락 취소' : '사례 공개 허락받음으로 적기',
              note: record.caseConsent ? `${consentDayText(record.caseConsent)} 받음` : '',
              on: !!record.caseConsent,
              icon: <ShieldCheck aria-hidden="true" className="size-4" />,
              onSelect: () => {
                const on = !record.caseConsent
                const next = withActivity(withCaseConsent(record, on, today), 'profile', on ? '사례 공개 허락받음 — 공개 글에 회사 이름을 써도 됨' : '사례 공개 허락 취소 — 공개 글에 회사 이름을 쓰지 않음')
                void commit(next).then((ok) => ok && showToast(on ? '허락받은 날을 남겼어요 — 글에 이 회사 이름을 쓰면 허락받은 고객으로 보여요.' : '허락을 취소했어요 — 글에 이 회사 이름이 있으면 다시 짚어 드려요.'))
              },
            },

            /* ── 관리 ── */
            // D-181 고객 종류 옮기기 — 대표만. 기록은 그대로, 고객 관리에서 보이는 쪽만 바뀐다
            !pilot && {
              key: 'client-type',
              tab: 'admin',
              label: clientTypeOf(record) === 'consultant' ? '중소기업 고객으로 되돌리기' : '컨설턴트 고객으로 옮기기',
              icon: clientTypeOf(record) === 'consultant' ? <Building2 aria-hidden="true" className="size-4" /> : <BriefcaseBusiness aria-hidden="true" className="size-4" />,
              onSelect: () => {
                const to = clientTypeOf(record) === 'consultant' ? 'sme' : 'consultant'
                const next = withActivity(withClientType(record, to), 'profile', `고객 종류 → ${CLIENT_TYPE_LABEL[to]}`)
                void commit(next).then((ok) => {
                  if (!ok) return
                  // 고객 관리로 돌아가면 옮긴 쪽이 보이게
                  rememberClientTypeView(to)
                  showToast(`${CLIENT_TYPE_LABEL[to]}으로 옮겼습니다. 고객 관리 › ${CLIENT_TYPE_LABEL[to]}에서 봅니다.`)
                })
              },
            },
            // D-220 임시등록 표시 지우기 — 기록은 그대로, 보통 고객 기록이 된다
            record.provisional && {
              key: 'clear-provisional',
              tab: 'admin',
              label: '임시등록 표시 지우기(정식으로)',
              icon: <FlaskConical aria-hidden="true" className="size-4" />,
              onSelect: () => {
                const next = withActivity(withoutProvisional(record), 'profile', '임시등록 표시 지움 — 정식 고객 기록으로')
                void commit(next).then((ok) => ok && showToast('임시등록 표시를 지웠어요. 이제 보통 고객 기록이에요.'))
              },
            },
            // D-1018 이름도 번호도 달라 저절로 못 찾은 같은 분 — 직접 골라 모은다
            !record.archivedAt && !viewingPilot && peers.filter((c) => c.id !== record.id && !c.archivedAt).length > 0 && {
              key: 'gather',
              tab: 'admin',
              label: '다른 기록과 모으기',
              icon: <Users aria-hidden="true" className="size-4" />,
              guide: 'fn-gather',
              onSelect: () => setGather({ a: latestRef.current ?? record, others: peers.filter((c) => c.id !== record.id && !c.archivedAt).sort((x, y) => x.companyName.localeCompare(y.companyName, 'ko')), manual: true }),
            },
            {
              key: 'archive',
              tab: 'admin',
              label: record.archivedAt ? '보관 해제' : '보관하기',
              icon: <Archive aria-hidden="true" className="size-4" />,
              onSelect: () => {
                const next = withArchived(record, record.archivedAt === null)
                // D-120: 저장이 된 뒤에 알린다(실패하면 commit 이 따로 알린다)
                void commit(next).then((ok) => {
                  if (ok) showToast(next.archivedAt ? '보관 처리했습니다. 목록·경고에서 빠집니다.' : '보관을 해제했습니다.')
                })
              },
            },
            { key: 'delete', tab: 'admin', label: '업체 삭제', danger: true, icon: <Trash2 aria-hidden="true" className="size-4" />, onSelect: () => setDeleteStep(1) },
          ]}
        />
      )}

      {/*
        업체 삭제 — 두 번 묻는다.
        1) 무엇이 함께 사라지는지 숫자로 보여 준다.
        2) '영구 삭제를 확인했습니다' 체크를 해야 단추가 눌린다 — D-129: 예전엔 이름을 다시 적게 했는데 휴대폰 키보드에서 불편했다.
        되돌릴 수 없으므로 지우기 전에 백업을 권한다.
      */}
      {deleteStep > 0 && (
        <Modal
          open
          title={deleteStep === 1 ? '이 업체를 삭제할까요?' : '정말 지웁니다 — 마지막 확인'}
          onClose={() => {
            setDeleteStep(0)
            setDeleteChecked(false)
          }}
        >
          {deleteStep === 1 ? (
            <>
              <p className="t-body break-keep text-slate-800">
                <strong className="font-semibold">{record.companyName || '(이름 없음)'}</strong> 와(과) 함께 아래가 모두
                사라집니다. <strong className="font-semibold text-danger-700">되돌릴 수 없습니다.</strong>
              </p>
              <ul className="t-sub mt-3 flex flex-col gap-1 rounded-(--radius-control) border border-slate-200 bg-slate-50 px-4 py-3 text-slate-700">
                <li>업무 {SERVICES.length}개의 진행 상태·마감·메모</li>
                <li>서류 {progress.documentsUsable}/{progress.documentsTotal}건의 기록{canUploadFiles() ? ' (첨부 파일 포함)' : ''}</li>
                <li>수금 {record.fees.length}건 · 자금 신청 {record.fundingApplications.length}건</li>
                {/* D-1051 받은 돈이 있는 업체를 지우면 지난달 매출까지 줄어든다 — 모르고 지웠다 */}
                {receivedSum > 0 && (
                  <li className="font-semibold break-keep text-danger-700" data-testid="delete-money">
                    받은 돈 {formatKrw(receivedSum)}도 매출 · 비용 화면과 세무사 자료에서 빠져요
                  </li>
                )}
                <li>메모 {record.notes_list.length}건 · 활동 기록 {record.activity.length}건</li>
                <li className="break-keep">남은 할 일은 끝낸 것으로 정리해요(업무 일기에 적은 글은 남아요)</li>
              </ul>
              <p className="t-sub mt-3 break-keep text-slate-600">
                지우는 대신 <strong className="font-semibold">보관하기</strong>를 쓰면 목록·경고에서만 빠지고 기록은
                남습니다. 정말 지워야 한다면 먼저 백업(더보기 → 백업 내려받기)을 받아 두세요.
              </p>
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => setDeleteStep(0)}>
                  취소
                </Button>
                {/* 지우기보다 보관이 먼저다 — 목록 · 경고에서만 빠지고 기록은 남는다 */}
                {record.archivedAt === null && (
                  <Button
                    variant="primary"
                    data-testid="delete-archive-instead"
                    onClick={() => {
                      setDeleteStep(0)
                      void commit(withArchived(record, true)).then((ok) => {
                        if (ok) showToast('보관 처리했습니다. 목록 · 경고에서 빠지고 기록은 남습니다.')
                      })
                    }}
                  >
                    <Archive aria-hidden="true" className="size-4" />
                    대신 보관하기
                  </Button>
                )}
                <Button variant="danger" onClick={() => setDeleteStep(2)}>
                  네, 다음으로
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="t-body break-keep text-slate-800">
                마지막으로 확인합니다. 지우면 <strong className="font-semibold text-danger-700">되돌릴 수 없습니다.</strong>
              </p>
              <label className="tap mt-3 flex cursor-pointer items-start gap-3 rounded-(--radius-control) border border-slate-200 bg-white px-3.5 py-3">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0 accent-danger-600"
                  checked={deleteChecked}
                  onChange={(e) => setDeleteChecked(e.target.checked)}
                  data-testid="delete-confirm-check"
                />
                <span className="t-body break-keep text-slate-800">
                  <strong className="font-semibold">{record.companyName || '(이름 없음)'}</strong> 업체를 영구 삭제하는 것을 확인했습니다.
                </span>
              </label>
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => { setDeleteStep(1); setDeleteChecked(false) }}>
                  뒤로
                </Button>
                <Button
                  variant="danger"
                  disabled={deleting || !deleteChecked}
                  onClick={() => {
                    setDeleting(true)
                    void deleteWithTodos()
                      .then(() => {
                        showToast(`${josa(record.companyName, '을/를')} 삭제했습니다.`)
                        navigate('/ops/clients')
                      })
                      .catch((cause: unknown) => {
                        showToast(cause instanceof Error ? cause.message : '삭제하지 못했습니다.')
                        setDeleting(false)
                      })
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  {deleting ? '지우는 중…' : '이 업체 영구 삭제'}
                </Button>
              </div>
            </>
          )}
        </Modal>
      )}

      {catalogOpen && (
        <Suspense fallback={null}><ServiceCatalogModal
          workspaceId={workspaceId}
          onClose={() => setCatalogOpen(false)}
          onChanged={() => void load(true)}
        /></Suspense>
      )}

      {/* 업체 정보 — 개요 아래에 접어 둔다 */}
      {tab === 'overview' && (
      <section aria-labelledby="info" className="flex flex-col gap-3">
        {/* D-192: 목차에 마우스를 올리면 무슨 칸인지 */}
        <HintTip tip={hintFor('업체 정보 수정')} label="업체 정보 수정">
          <h2 id="info" className="t-section text-slate-900">
            <button
              type="button"
              onClick={() => setInfoOpen((v) => !v)}
              aria-expanded={infoOpen}
              className="tap inline-flex min-h-11 items-center gap-1.5"
            >
              <ChevronRight
                aria-hidden="true"
                className={`size-5 text-slate-400 transition-transform duration-200 ${infoOpen ? 'rotate-90' : ''}`}
              />
              업체 정보 수정
            </button>
          </h2>
        </HintTip>
        {/* 펼쳤을 때만 그린다 — 늘 펼쳐 두면 개요 화면이 입력폼으로 뒤덮인다 */}
        {infoOpen && (
        <Panel>
          <div className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
            <TextField label="업체명" value={record.companyName} onChange={(v) => void commit(withProfileFieldTyped(record, 'companyName', v, nowIso()), true)} />
            <TextField label="설립일(개업일)" field="establishedAt" value={record.establishedAt} onChange={(v) => void commit(withProfileFieldTyped(record, 'establishedAt', v, nowIso()), true)} placeholder="2019-03-05" />
            <TextField label="사업자등록번호" value={record.businessNumber} onChange={(v) => void commit(withProfileFieldTyped(record, 'businessNumber', v, nowIso()), true)} placeholder="000-00-00000" />
            <TextField label="법인등록번호" value={record.corporateNumber} onChange={(v) => void commit(withProfileFieldTyped(record, 'corporateNumber', v, nowIso()), true)} />
            <TextField label="업태" field="businessCategory" value={record.businessCategory} onChange={(v) => void commit(withProfileFieldTyped(record, 'businessCategory', v, nowIso()), true)} placeholder="예: 제조업" />
            <TextField label="종목" value={record.businessItem} onChange={(v) => void commit(withProfileFieldTyped(record, 'businessItem', v, nowIso()), true)} placeholder="예: 간판 및 광고물 제조업" />
            <TextField label="종목(그 외)" value={record.businessItemsExtra} onChange={(v) => void commit({ ...record, businessItemsExtra: v }, true)} placeholder="여러 개면 · 로 이어서" />
            <TextField label="업종(분류)" value={record.industry} onChange={(v) => void commit({ ...record, industry: v }, true)} />
            <TextField label="본점 주소" field="businessAddress" value={record.businessAddress} onChange={(v) => void commit(withProfileFieldTyped(record, 'businessAddress', v, nowIso()), true)} />

            {/* 대표자와 담당자는 다른 사람일 수 있다 — 대표는 김대표인데 실무는 이과장이 하는 경우 */}
            <TextField label="대표자 이름" value={record.representativeName} onChange={(v) => void commit(withProfileFieldTyped(record, 'representativeName', v, nowIso()), true)} placeholder="비우면 담당자 이름을 씁니다" />
            <TextField label="대표자 생년월일" value={record.representativeBirth} onChange={(v) => void commit(withProfileFieldTyped(record, 'representativeBirth', v, nowIso()), true)} placeholder="1980-12-31" />
            <TextField label="담당자 이름" value={record.contactName} onChange={(v) => void commit({ ...record, contactName: v }, true)} />
            <TextField label="담당자 직급" value={record.contactTitle} onChange={(v) => void commit({ ...record, contactTitle: v }, true)} placeholder="예: 대표이사, 부장" />
            <TextField label="상시근로자 수" field="employeeCount" value={record.employeeCount} onChange={(v) => void commit(withProfileFieldTyped(record, 'employeeCount', v, nowIso()), true)} placeholder="예: 5명(대표님 빼고)" />
            <TextField label="주주·임원 구성" value={record.shareholders} onChange={(v) => void commit({ ...record, shareholders: v }, true)} placeholder="예: 대표 60% · 배우자 40% / 등기임원 2명" />

            <TextField label="담당자 휴대폰" value={record.contactPhone} onChange={(v) => void commit({ ...record, contactPhone: v }, true)} placeholder="010-0000-0000" />
            <TextField label="회사 대표번호" value={record.companyPhone} onChange={(v) => void commit({ ...record, companyPhone: v }, true)} />
            <TextField label="이메일" value={record.contactEmail} onChange={(v) => void commit({ ...record, contactEmail: v }, true)} />
            <TextField label="홈페이지" value={record.homepage} onChange={(v) => void commit({ ...record, homepage: v }, true)} />
          </div>
          <label className="mt-3 block text-[0.875rem] font-medium text-slate-600">
            메모
            <textarea
              value={record.notes}
              onChange={(e) => void commit({ ...record, notes: e.target.value }, true)}
              rows={3}
              className={`mt-1 ${inputCls}`}
            />
          </label>
          <p className="mt-3 flex items-start gap-1.5 text-[0.875rem] break-keep text-slate-400">
            <ShieldAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            공동인증서 비밀번호와 주민등록번호는 이 시스템에 저장하지 않습니다. 인증서는 "받았는지"와 "어디에 보관 중인지"만 기록하세요.
          </p>
        </Panel>
        )}
      </section>

      )}

      {/* D-631 [다음: ○○] 은 화면 맨 끝에 — 개요에서는 '업체 정보 수정' 목차가 이 단추 아래에 따로 떨어져 있었다 */}
      <StepNext pos={flowPos} onGo={(k) => setTab(k as DetailTab)} />

      {importOpen && (
        <Suspense fallback={null}>
          <DocImportModal
            currentValues={{
              companyName: record.companyName,
              businessNumber: record.businessNumber,
              corporateNumber: record.corporateNumber,
              representativeName: record.representativeName || record.contactName,
              representativeBirth: record.representativeBirth,
              establishedAt: record.establishedAt,
              address: record.businessAddress,
              businessCategory: record.businessCategory,
              businessItem: record.businessItem,
              businessItemsExtra: record.businessItemsExtra,
            }}
            onClose={() => setImportOpen(false)}
            onApply={({ picked, source }) => {
              // D-128: 서류에서 읽고 대표가 확인한 값 — 출처(사업자등록증 · 등기부등본)와 '확인됨' 을 함께 남긴다
              const from = source === 'corporate_registry' ? 'corporateRegistry' : 'businessRegistration'
              const now = nowIso()
              let next = { ...record }
              const put = (key: string, value: string | undefined) => {
                if (value) next = withFactValue(next, key, value, { source: from, status: 'confirmed', now })
              }
              put('companyName', picked.companyName)
              put('businessNumber', picked.businessNumber)
              put('corporateNumber', picked.corporateNumber)
              // 서류에서 읽은 대표자 이름은 대표자 칸으로 — 담당자 칸을 덮어쓰지 않는다
              put('representativeName', picked.representativeName)
              put('representativeBirth', picked.representativeBirth)
              put('establishedAt', picked.establishedAt)
              put('businessAddress', picked.address)
              put('businessCategory', picked.businessCategory)
              put('businessItem', picked.businessItem)
              if (picked.businessItemsExtra) next.businessItemsExtra = picked.businessItemsExtra
              const filled = Object.values(picked).filter((v) => typeof v === 'string' && v.trim() !== '').length
              // D-1025 저장된 뒤에만 창을 닫고 '반영했습니다' — 안 됐으면 고른 것이 창에 남아 다시 누르면 된다
              void commit(withActivity(next, 'profile', `서류에서 기업 정보 ${filled}개 항목 반영`)).then((ok) => {
                if (!ok) return
                setImportOpen(false)
                showToast('서류에서 읽은 정보를 반영했습니다.')
              })
            }}
          />
        </Suspense>
      )}

      {closing && (
        <Suspense fallback={null}><ContractCloseSheet
          record={record}
          draft={closing}
          onClose={() => setClosing(null)}
          onSubmit={async (d) => {
            // D-1013 업무 항목을 만드는 사이 저장된 것이 있으면 그 판에
            const now = latestRef.current?.id === record.id ? latestRef.current : record
            const next = withContractClose(now, d)
            const ok = await commit(next)
            if (ok) {
              showToast(contractSavedText(now, next, !!d.more), hasStartNotice(next, today) ? { label: '첫 안내 보기', onClick: () => setNowSheet('notices') } : undefined)
              setWorkRound((n) => n + 1)
            }
            return ok
          }}
          onStageOnly={async () => {
            changeStage('signed', true)
            return true
          }}
        /></Suspense>
      )}

      {/* D-209: 서류 탭의 '한꺼번에 올리기' 도 화면 맨 바깥에 — 서류 탭 안에 있으면 다른 탭으로 가는 순간 창이 없어져 읽어 둔 파일이 사라졌다 */}
      {bulkOpen && (
        <Suspense fallback={null}>
          <BulkDocUploadSheet
            showSignal={bulkShow}
            record={record}
            latest={() => latestRef.current ?? record}
            onClose={() => setBulkOpen(false)}
            onSaved={(saved, summary) => {
              latestRef.current = saved
              setRecord(saved)
              setSavedAt(Date.now())
              setLastBatch(summary)
            }}
          />
        </Suspense>
      )}

      {/* D-144: 머리줄 '서류 올리기' — 읽자마자 확실한 것은 저절로 올리고 분석 → 맞춤 추천으로 */}
      {autoUploadOpen && (
        <Suspense fallback={null}>
          <BulkDocUploadSheet
            auto
            showSignal={uploadShow}
            record={record}
            latest={() => latestRef.current ?? record}
            initialDocs={handedDocs}
            onClose={() => {
              setAutoUploadOpen(false)
              setHandedDocs([])
            }}
            onSaved={(saved, summary) => {
              latestRef.current = saved
              setRecord(saved)
              setSavedAt(Date.now())
              setLastBatch(summary)
              // D-209: 올리는 동안 다른 업체로 옮겨 갔으면 그 화면을 맞춤 추천으로 바꾸지 않는다
              if (aliveRef.current) setTab('smart')
            }}
          />
        </Suspense>
      )}

      {message && (
        <MessageModal
          title={message.title}
          description={message.description}
          text={messageText}
          to={{ phone: record.contactPhone, name: record.companyName }}
          onClose={() => setMessage(null)}
          tool={linkTool}
          extra={
            <DocPathRow
              labels={askLabels}
              mine={askMine}
              office={askOffice}
              onOffice={(office) => setMessage((m) => m && { ...m, office })}
              onMine={(label) => {
                setMessage((m) => m && { ...m, mine: [...(m.mine ?? []), label] })
                void selfTodo(label)
              }}
            />
          }
          followUp={(() => {
            // D-512 '아직 안 온 것 다시 요청' 문구 — 새 요청 · 새 할 일을 만들지 않고 그 요청에 '다시 보낸 날' 만 적는다(기다린 날을 새로 셈)
            const resendId = message.resendId
            if (resendId) {
              return {
                label: '다시 보냈어요',
                doneLabel: '다시 보냄으로 적음',
                run: async () => {
                  const base = latestRef.current ?? record
                  const own = (message.mine ?? []).reduce((r, label) => withItemOff(r, resendId, label, 'self', today), base)
                  const ok = await commit(withRequestResentLogged(own, resendId, today))
                  return ok ? '서류함 ‘요청한 서류’ 에 다시 보낸 날로 적었어요' : false
                },
              }
            }
            const season = message.yearDocs
            if (season) {
              return {
                label: '보냈어요',
                doneLabel: '요청함으로 적음',
                run: async () => {
                  const next = withYearDocsAsked(latestRef.current ?? record, messageText, season, today, nowIso())
                  return !next || (await commit(next)) ? '서류함에 ‘요청함’ 으로 적었어요 — 말씀드린 날이 지나도 안 오면 오늘 ‘보낼 안내’ 에 떠요' : false
                },
              }
            }
            // D-314 요청 문구(받을 자료 · 서류 요청 · 정책자금 신청 서류)를 보냈으면 — 3일 뒤 '받았는지 확인' 할 일(오늘 · 일정). 다음 약속은 덮지 않는다
            if (!isRequestMessage || !requestFollowUpText(messageText)) return undefined
            return {
              label: '보냈어요 · 3일 뒤 받았는지 확인',
              run: () => sendRequest(message.title, messageText, false, undefined, message.mine),
            }
          })()}
        />
      )}
    </div>
  )
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  field,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  /** D-237 맞춤 추천 [회사 정보 적기] 가 비어 있는 칸을 찾아 커서를 둔다 */
  field?: string
}) {
  return (
    <label className="block py-1.5 text-[0.875rem] font-medium text-slate-600">
      {label}
      <input
        value={value}
        data-field={field}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`mt-1 ${inputCls}`}
      />
    </label>
  )
}

function CloudClientDetail() {
  const { currentWorkspaceId, session } = useAuth()
  const { clientId = '' } = useParams()
  // D-209: 업체마다 새로 — 같은 화면을 다른 업체로 다시 쓰면 열어 둔 창 · 올리기 · 고르던 칸이 다음 업체로 넘어갔다
  return <ClientDetailContent key={clientId} workspaceId={currentWorkspaceId} userId={session?.user.id ?? null} />
}

function LocalClientDetail() {
  const { clientId = '' } = useParams()
  return <ClientDetailContent key={clientId} workspaceId={null} userId={null} />
}

/** D-146: 서류 칸 순서 — 지금 필요한 것 먼저, 같은 이름 칸('사업자등록증 (2)')은 원래 칸 바로 뒤에(나란히 보고 하나 지운다) */
function docOrder<T extends { key: string; label: string }>(metas: T[], urgent: ReadonlySet<string>, recent: ReadonlyMap<string, number> = new Map()): T[] {
  const base = (l: string) => l.replace(/\s*\(\d+\)$/, '').replace(/\s/g, '')
  const first = new Map<string, number>()
  metas.forEach((m, i) => {
    if (!first.has(base(m.label))) first.set(base(m.label), i)
  })
  const groupUrgent = new Set(metas.filter((m) => urgent.has(m.key)).map((m) => base(m.label)))
  // D-895 최근에 넣은 칸 — '지금 필요' 다음 · 가장 최근 것부터(같은 이름 묶음째)
  const groupRecent = new Map<string, number>()
  for (const m of metas) {
    const at = recent.get(m.key)
    if (at !== undefined) groupRecent.set(base(m.label), Math.max(groupRecent.get(base(m.label)) ?? 0, at))
  }
  return metas
    .map((m, i) => ({ m, i, g: first.get(base(m.label)) ?? i, r: groupRecent.get(base(m.label)) ?? 0 }))
    .sort((a, b) => Number(groupUrgent.has(base(b.m.label))) - Number(groupUrgent.has(base(a.m.label))) || b.r - a.r || a.g - b.g || a.i - b.i)
    .map((x) => x.m)
}

/** D-895 최근 7일 안에 파일을 넣은 칸 → 넣은 때(ms) */
const RECENT_DOC_DAYS = 7
function recentUploads(record: ClientOpsRecord, today: string): Map<string, number> {
  const out = new Map<string, number>()
  const floor = Date.parse(`${today}T00:00:00`) - (RECENT_DOC_DAYS - 1) * 86_400_000
  for (const [key, st] of Object.entries(record.documents)) {
    const at = st?.fileName && st.uploadedAt ? Date.parse(st.uploadedAt) : NaN
    if (Number.isFinite(at) && at >= floor) out.set(key, at)
  }
  return out
}

/** D-895 넣은 날 — 상태 알약 글 '오늘 받음 · 어제 받음 · 12월 9일 받음' */
function putDayText(at: number, today: string): string {
  const d = new Date(at)
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  if (ymd === today) return '오늘 받음'
  const y = new Date(Date.parse(`${today}T00:00:00`) - 86_400_000)
  const yd = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`
  return ymd === yd ? '어제 받음' : `${d.getMonth() + 1}월 ${d.getDate()}일 받음`
}

/**
 * D-692(토스처럼 ⑦) 업체 머리 단추 — 바로가기 칸(아이콘 동그라미 위 · 글자 아래).
 * D-696(2026-11-30 대표 지시 "PC 에서도 똑같이") PC 도 같은 칸 — 휴대폰은 화면 폭에 고르게, PC 는 왼쪽부터 같은 폭으로.
 */
// 단추 부품의 크기 · 색(PC 의 sm:h-10 · 강조 단추 흰 글자)을 이기도록 끝에 ! — 칸 모양은 동그라미가 맡는다
const QUICK =
  'h-auto! min-h-0! flex-col! gap-1! border-transparent! bg-transparent! px-0! py-1! text-[0.875rem]! font-semibold! text-slate-700! hover:border-transparent! hover:bg-slate-50! hover:text-slate-900!'
/** D-700 업체 [더보기] 판의 한 줄 — 칸막이 목록 안의 글자 줄(상자 없음) */
const QUICK_ICON_BASE = 'flex size-12 items-center justify-center rounded-full'
/** 보통 칸 · 강조 칸(첫 칸) — 바탕 이름이 한 칸에 겹치지 않게 나눠 둔다 */
const QUICK_ICON = `${QUICK_ICON_BASE} border border-slate-200 bg-white`
const QUICK_ICON_PRIMARY = `${QUICK_ICON_BASE} bg-brand-600 text-white`

export function OperationsClientDetailPage() {
  // U7(D-545) 넓은 PC 는 왼쪽에 업체 목록(업체를 바꿔도 목록은 그대로 · 같은 탭으로) — 좁으면 예전 그대로
  return (
    <ClientSplit>
      {getDataModeConfig().mode === 'supabase' ? <CloudClientDetail /> : <LocalClientDetail />}
    </ClientSplit>
  )
}
