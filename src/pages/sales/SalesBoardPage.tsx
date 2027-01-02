/**
 * 영업 관리 › 영업 보드 (D-114).
 *
 * 기업컨설팅 OS(영업 도구 모음)의 '영업 진행 현황' 을 고객 관리 한 장부 위로 옮겼다.
 *  - 업체는 고객 관리와 같은 기록이다. 여기서 만든 잠재고객도 고객 관리 '잠재고객' 에 그대로 보인다.
 *  - 단계: 잠재 고객 → 1차 미팅 예정 → 1차 미팅 완료 → 2차 미팅 → 3차 클로징 → 계약 완료, 그리고 보류 · 이탈.
 *  - '계약 완료' 로 옮기면 고객 관리의 계약 단계도 '계약함' 이 된다(메뉴 옆 계약 고객 숫자에 들어간다).
 *  - 화면을 열면 영업 도구 모음에 쌓인 업체별 영업 기록을 한 번 옮겨 온다(원본은 그대로 둔다).
 * 모양은 운영 OS 규칙을 따른다 — 원본의 여러 색 단계 표시 대신 테마색 하나와 회색, 급한 것만 경고색.
 */

import { LoadFailed } from '../../components/ui/LoadFailed'
import { useMissedRead } from '../../lib/useMissedRead'
import { forgetDraft, keepDraft, keptDraft } from '../../lib/useSessionDraft'
import { undoEdits } from '../../services/clientMerge'
import { GrowingList } from '../../components/ui/GrowingList'
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AiAssist } from '../../components/ai/AiAssist'
import { useIsPhone } from '../../lib/useIsPhone'
import { leftToast } from '../../services/leftClient'
import { askLeftTodos, justLeft } from '../../services/leftTodos'
import { savedBook } from '../../lib/savedBook'
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { fromState } from '../../lib/navFrom'
import { useQueryInUrl } from '../../lib/useQueryInUrl'
import { CallButton } from '../../components/ops/opsControls'
import { BellRing, CalendarCheck, ChevronDown, ChevronRight, CirclePlus, Coins, Hourglass, IdCard, KanbanSquare, Presentation, Route, ScanSearch, Search, TrendingUp } from 'lucide-react'
import { useClientGrantSummaries, type ClientGrantSummary } from '../../components/grants/useGrants'
import { WorkspaceScope } from '../../components/workspace/WorkspaceScope'
import { useToast } from '../../components/ui/toastContext'
import { Badge, Disclosure } from '../../components/ui/primitives'
import { SummaryChip } from '../../components/ui/SummaryChip'
import { usePageLayout, visibilityOf } from '../../lib/pageLayout'
import { NextActionBar, PageHero, PageStack, WorkPanel } from '../../components/ui/pageFrame'
import { ArrangeArea, ArrangeItem } from '../../components/ui/arrange'
import { SALES_FLOW, basicFlow, flowPosition } from '../../content/flowSteps'
import { stageColor } from '../../components/sales/salesColor'
import { salesActionPath, salesRisks } from '../../services/salesSignals'
import { journalTouch, recontacts as recontactsOf } from '../../services/recontact'
import { listJournal } from '../../services/journalService'
import type { JournalEntry } from '../../types/bridge'
import { AgainList } from '../../components/sales/AgainList'
import { justParked, useStopWhy } from '../../components/sales/useStopWhy'
import { settleOfferFollow } from '../../services/pitchFollow'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { SalesTabs } from '../../components/sales/SalesTabs'
import { ScrollHintRow } from '../../components/ui/ScrollHintRow'
import { LINK_BUTTON } from '../../components/sales/salesStyle'
import { createClient, editClient, listClients, normalizeClientOps, saveClient } from '../../services/clientOpsService'
import { withSaidTerms } from '../../services/contractSaid'
import { contractCloseDraft, contractSavedText, withContractClose, type ContractCloseDraft } from '../../services/salesContract'
import { hasStartNotice } from '../../services/startNotice'
import { findClientForCretop } from '../../services/clientMatch'
import { matchesClientSearch } from '../../services/clientOpsSearch'
import { listRows } from '../../services/moduleData'
import {
  daysInStage,
  groupBySalesStage,
  importLegacySalesAccounts,
  salesInFlow,
  salesStageOf,
  stageReached,
  withNewProspect,
  withSalesInfo,
  withSalesStage,
  salesMoveBlocked,
  signedInMonth,
} from '../../services/salesPipeline'
import { SALES_SOURCES, SALES_STALE_DAYS } from '../../content/salesCatalog'
import { CONTENT_SOURCES } from '../../services/marketing/mkPath'
import { referIndex, referredBy } from '../../services/referral'
import { formatKrwCompact, krwTile } from '../../lib/format'
import { todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import {
  SALES_FLOW_STAGES,
  SALES_STAGE_HINT,
  SALES_STAGE_LABEL,
  SALES_STAGE_ORDER,
  type ClientOpsRecord,
  type SalesStage,
} from '../../types/clientOps'
import { josa } from '../../lib/josa'
import { useIsPilot, useViewingPilot } from '../../auth/osAccess'
import { useSenderLine } from '../../components/layout/useCurrentUser'
import { useCustomerAudience } from '../../config/customerAudience'
import { isCustomerClosedSalesPath } from '../../config/salesTabs'
import { CLIENT_TYPE_LABEL, clientTypeOf, rememberClientTypeView, type ClientType } from '../../services/clientType'
import { ClientTypePicker } from '../../components/ops/ClientTypePicker'
import { HintTip } from '../../components/ui/fold'
import { EDGE_BOX } from '../../components/ui/edge'
import { useClientSaveNews } from '../../services/clientSaveNews'

// D-1055 계약 창은 열 때 받는다
const ContractCloseSheet = lazy(() => import('../../components/sales/ContractCloseSheet').then((m) => ({ default: m.ContractCloseSheet })))

const SalesLook = lazy(() => import('../../components/sales/SalesLook').then((m) => ({ default: m.SalesLook })))
const CardIntake = lazy(() => import('../../components/sales/CardIntake').then((m) => ({ default: m.CardIntake })))

const PICK_KEY = 'axmvp.sales.board.stage'

/** 계약 완료 · 보류 · 이탈은 '오래 머묾' 을 따지지 않는다 */
const QUIET_STAGES: SalesStage[] = ['contracted', 'hold', 'lost']

function StageSelect({ record, onMove }: { record: ClientOpsRecord; onMove: (r: ClientOpsRecord, s: SalesStage) => void }) {
  const stage = salesStageOf(record)
  // D-697 토스처럼 — 칸 가득 찬 입력 상자 대신 작은 알약(누르면 기기의 고르기 판 · 휴대폰은 아래에서 올라온다)
  return (
    <span className="relative inline-flex max-w-full min-w-0">
      <select
        value={stage}
        aria-label={`${record.companyName} 영업 단계`}
        onChange={(e) => onMove(record, e.target.value as SalesStage)}
        className="tap t-meta max-w-full min-w-0 cursor-pointer appearance-none truncate rounded-full border border-slate-200 bg-white py-1.5 pr-7 pl-3 font-semibold text-slate-700 hover:bg-slate-50 focus:border-brand-500 focus:outline-none"
      >
        {SALES_STAGE_ORDER.map((s) => (
          // D-210: 계약한 업체는 계약 전 단계로 고를 수 없다(되돌리기는 업체 화면 '계약 상태' 에서)
          <option key={s} value={s} disabled={salesMoveBlocked(record, s) !== null}>
            {SALES_STAGE_LABEL[s]}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-slate-400" />
    </span>
  )
}

/** 보드 카드 한 장 — 이름 · 누구 · 어디서 왔나 · 예상 수임료 · 머문 날 · 다음 할 일 */
function SalesCard({ record, today, from = '', grants, consultant = false, onOpen, onMove }: { record: ClientOpsRecord; today: string; /** D-1023 소개한 분 */ from?: string; grants?: ClientGrantSummary; consultant?: boolean; onOpen: () => void; onMove: (r: ClientOpsRecord, s: SalesStage) => void }) {
  const s = record.sales
  const stage = salesStageOf(record)
  const days = daysInStage(record)
  const stale = days !== null && days >= SALES_STALE_DAYS && !QUIET_STAGES.includes(stage)
  const who = record.representativeName.trim() || record.contactName.trim()
  const overdue = record.nextActionDueDate !== '' && record.nextActionDueDate < today
  return (
    // D-483 오래 멈춘 카드는 테두리 네 변을 주황으로(왼쪽 선만 긋던 것)
    <li data-testid="sales-card" data-stale={stale ? '' : undefined} className={`relative flex flex-col gap-1.5 overflow-hidden rounded-(--radius-control) border bg-white p-3 ${stale ? EDGE_BOX.warning : 'border-slate-200'}`}>
      <button type="button" onClick={onOpen} className="tap flex min-w-0 items-center gap-1 text-left">
        {/* D-697 PC 좁은 칸에서 '미래바…' 로 잘리던 이름 — 두 줄까지 */}
        <span className="t-body line-clamp-2 min-w-0 font-bold [overflow-wrap:anywhere] text-slate-900 hover:text-brand-700 hover:underline">{record.companyName || '(이름 없음)'}</span>
        <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
      </button>
      {/*
        D-631 전화 단추는 이름 줄에서 담당자 · 날짜 두 줄 옆으로 — PC 의 좁은 칸(약 120px)에서 이름 줄에 두면
        '다움에너지' 가 '다움…' 두 글자로 잘렸다. 이름은 한 줄을 다 쓰고, 단추는 작은 글 두 줄 높이 옆에 선다(카드 높이는 그대로).
      */}
      <div className="flex min-w-0 items-center gap-1">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(who || s?.source || consultant) && (
            <p className="t-meta truncate text-slate-500">
              {/* D-182: 컨설턴트 고객이면 보드에서도 보이게(대표 화면) */}
              {consultant && <span data-testid="sales-card-consultant" className="mr-1 rounded-full bg-slate-100 px-1.5 font-semibold text-slate-600">컨설턴트</span>}
              {[who, s?.source, from ? `소개 ${from}` : ''].filter(Boolean).join(' · ')}
            </p>
          )}
          {s && s.interests.length > 0 && stageReached(record, 'm1done') && (
            <p className="t-meta truncate text-slate-600">{s.interests.slice(0, 3).join(' · ')}{s.interests.length > 3 ? ` 외 ${s.interests.length - 3}` : ''}</p>
          )}
          <p className="t-meta flex flex-wrap items-baseline gap-x-2 text-slate-500">
            {s?.expectedFee ? <span className="font-semibold text-slate-800 tabular-nums">{formatKrwCompact(s.expectedFee)}</span> : null}
            {days !== null && <span className={stale ? 'font-semibold text-warning-700' : ''}>{days === 0 ? '오늘 옮김' : `${days}일째`}</span>}
            {record.nextActionDueDate && (
              <span className={overdue ? 'font-semibold text-danger-700' : ''}>다음 {record.nextActionDueDate.slice(5).replace('-', '.')}</span>
            )}
          </p>
        </div>
        {/* D-125: 카드에서 바로 전화 */}
        <CallButton phone={record.contactPhone.trim() || record.companyPhone.trim()} name={record.companyName} clientId={record.id} />
      </div>
      {/* D-143: 연락할 이유 — 이 회사 지역 · 업력 · 업종에 맞는 지원사업 */}
      {grants && grants.fit > 0 && (
        <Link to={`/grants?view=clients&client=${record.id}`} data-testid="sales-card-grants" className="tap t-meta inline-flex items-center gap-1 self-start px-1 font-semibold whitespace-nowrap text-success-700 hover:underline">
          <BellRing aria-hidden="true" className="size-3.5" />
          지원사업 {grants.fit}건 맞음
        </Link>
      )}
      {/* D-697 단계 알약과 '미팅 준비' 를 한 줄에(좁은 칸이면 두 줄) — 카드가 짧아진다 */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <StageSelect record={record} onMove={onMove} />
        {/* D-122: 아이콘만 두지 않는다 — '미팅 준비' 글자로 */}
        {!QUIET_STAGES.includes(stage) && (
          <Link
            to={`/sales/meeting?client=${record.id}`}
            aria-label={`${record.companyName} 미팅 준비`}
            className="tap t-meta inline-flex items-center gap-1 rounded-(--radius-control) px-1 font-semibold text-brand-700 hover:underline"
          >
            <Presentation aria-hidden="true" className="size-3.5" />
            미팅 준비
          </Link>
        )}
      </div>
    </li>
  )
}

interface ProspectForm {
  companyName: string
  contactName: string
  contactPhone: string
  source: string
  referrer: string
  interests: string[]
  concern: string
  feeManwon: string
  /** D-182: 어디로 분류할지(대표만 고른다) */
  clientType: ClientType
}

const EMPTY_FORM: ProspectForm = { companyName: '', contactName: '', contactPhone: '', source: '', referrer: '', interests: [], concern: '', feeManwon: '', clientType: 'sme' }

const inputClass = 'mt-1 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-[0.9375rem] text-slate-800 focus:border-brand-500 focus:outline-none'

/** 적다 만 새 잠재고객 — 등록이 끝나면 지운다 */
const PROSPECT_DRAFT = 'axmvp.draft.prospect'

function NewProspectModal({ open, busy, records, fromContent = false, initial = null, onCard, onClose, onSubmit }: { /** D-1037 손으로 적는 대신 명함으로 */ onCard: () => void; open: boolean; busy: boolean; records: ClientOpsRecord[]; fromContent?: boolean; initial?: Partial<ProspectForm> | null; onClose: () => void; onSubmit: (f: ProspectForm) => void }) {
  const [f, setF] = useState<ProspectForm>(() => ({ ...EMPTY_FORM, ...(initial ?? {}) }))
  const pilot = useIsPilot()
  // NX-2 같은 업체가 이미 있으면 먼저 알린다(고객 관리 등록 · 크레탑과 같은 규칙) — 예전엔 같은 업체가 두 번 생겼다. 다른 업체면 그대로 등록
  const dupe = f.companyName.trim().length >= 2 ? findClientForCretop(records, { name: f.companyName, bizNo: '' }) : null
  useEffect(() => {
    // D-952 말로 연 창(?new=1&name=…&source=…)은 그 칸이 채워진 채 — 저장은 사람이 [잠재고객 등록] 한 번
    // D-1048 적다가 닫혔으면(휴대폰 뒤로 · Esc · 다른 화면) 이어서 — 채워 준 칸이 있으면 그 업체가 먼저
    if (!open) return
    const kept = initial ? null : keptDraft<ProspectForm>(PROSPECT_DRAFT)
    setResumed(!!kept)
    setF({ ...EMPTY_FORM, ...(kept ?? initial ?? {}) })
  }, [open, initial])
  const [resumed, setResumed] = useState(false)
  const set = <K extends keyof ProspectForm>(k: K, v: ProspectForm[K]) => {
    const next = { ...f, [k]: v }
    setF(next)
    if (JSON.stringify(next) === JSON.stringify({ ...EMPTY_FORM, ...(initial ?? {}) })) forgetDraft(PROSPECT_DRAFT)
    else keepDraft(PROSPECT_DRAFT, next as unknown as Record<string, unknown>)
  }
  return (
    <Modal
      open={open}
      title="새 잠재고객"
      size="lg"
      onClose={() => { if (!busy) onClose() }}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>취소</Button>
          <Button variant="primary" onClick={() => onSubmit(f)} disabled={busy || f.companyName.trim() === ''}>
            {busy ? '등록 중…' : '잠재고객 등록'}
          </Button>
        </>
      }
    >
      {resumed && (
        <p className="t-sub mb-2 break-keep text-slate-700" data-testid="prospect-resumed">
          적다 만 내용을 이어서 보여 드려요.{' '}
          <button
            type="button"
            onClick={() => {
              forgetDraft(PROSPECT_DRAFT)
              setF(EMPTY_FORM)
              setResumed(false)
            }}
            className="tap min-h-10 font-semibold text-brand-700 hover:underline"
          >
            새로 적기
          </button>
        </p>
      )}
      <button type="button" disabled={busy} onClick={onCard} className="tap t-sub mb-3 flex min-h-10 items-center gap-1.5 font-semibold text-brand-700 hover:underline" data-testid="prospect-card" data-guide="fn-card">
        <IdCard aria-hidden="true" className="size-4" />
        명함이 있으면 찍어서 등록 ›
      </button>
      {!pilot && (
        <div className="mb-3">
          <ClientTypePicker value={f.clientType} onChange={(t) => set('clientType', t)} testId="prospect-client-type" />
        </div>
      )}
      {fromContent && (
        <p className="t-sub mb-2 break-keep font-semibold text-slate-800" data-testid="prospect-from-content">
          글을 보고 연락 온 분을 적어 두세요 — '유입 경로' 에 어디서 보셨는지 고르면, 어떤 글이 고객을 데려오는지 마케팅 화면에서 세어 드려요.
        </p>
      )}
      <p className="t-sub break-keep text-slate-500">
        계약 전 업체로 등록됩니다. 고객 관리{!pilot ? ` '${CLIENT_TYPE_LABEL[f.clientType]}' 쪽` : ''} '잠재고객' 에도 같이 보이고, 계약하면 계약 고객으로 넘어갑니다.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block text-[0.875rem] text-slate-500">
          {!pilot && f.clientType === 'consultant' ? '이름(회사명) *' : '회사명 *'}
          <input value={f.companyName} onChange={(e) => set('companyName', e.target.value)} className={inputClass} />
        </label>
        <label className="block text-[0.875rem] text-slate-500">
          대표자·담당자
          <input value={f.contactName} onChange={(e) => set('contactName', e.target.value)} className={inputClass} />
        </label>
        <label className="block text-[0.875rem] text-slate-500">
          휴대폰번호
          <input value={f.contactPhone} inputMode="tel" onChange={(e) => set('contactPhone', e.target.value)} placeholder="010-" className={inputClass} />
        </label>
        <label className="block text-[0.875rem] text-slate-500">
          유입 경로
          <select value={f.source} onChange={(e) => set('source', e.target.value)} className={inputClass}>
            <option value="">선택</option>
            {/* D-574 마케팅 화면에서 왔으면 글 · 영상 경로를 앞에(고르기 쉽게) — 목록 값은 같다 */}
            {(fromContent ? [...SALES_SOURCES.filter((x) => CONTENT_SOURCES.includes(x)), ...SALES_SOURCES.filter((x) => !CONTENT_SOURCES.includes(x))] : SALES_SOURCES).map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        {/* D-126: 소개로 왔을 때만 묻는다 */}
        {(f.source === '소개' || f.referrer !== '') && (
          <label className="block text-[0.875rem] text-slate-500">
            소개한 사람
            <input value={f.referrer} onChange={(e) => set('referrer', e.target.value)} className={inputClass} />
          </label>
        )}
        <label className="block text-[0.875rem] text-slate-500">
          예상 수임료 (만원)
          <input value={f.feeManwon} inputMode="numeric" onChange={(e) => set('feeManwon', e.target.value.replace(/[^0-9]/g, ''))} placeholder="예) 300" className={inputClass} />
        </label>
        <label className="block text-[0.875rem] text-slate-500 sm:col-span-2">
          대표 고민 한 줄
          <input value={f.concern} onChange={(e) => set('concern', e.target.value)} placeholder="예) 가지급금이 쌓여 정리 방법을 찾는 중" className={inputClass} />
        </label>
      </div>
      {dupe && (
        <p role="status" data-testid="prospect-dupe" className="t-sub mt-3 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 break-keep text-slate-800">
          같은 이름의 업체가 이미 있습니다 —{' '}
          <Link to={`/ops/clients/${dupe.id}`} className="font-semibold text-brand-700 underline">
            {dupe.companyName} 열기
          </Link>
          {dupe.archivedAt ? '(보관한 업체)' : ''}. 다른 업체면 그대로 등록하세요.
        </p>
      )}
      <p className="t-meta mt-3 break-keep text-slate-500">관심사는 1차 미팅을 마친 뒤 미팅 기록에서 확인합니다.</p>
    </Modal>
  )
}

function BoardContent({ workspaceId }: { workspaceId: string | null }) {
  const phone = useIsPhone()
  const pilot = useIsPilot()
  // D-617 외부 구독 고객 — 크레탑으로 등록 · 상품·제안 · 전략 길이 없다
  const customer = useCustomerAudience()
  const [allRisks, setAllRisks] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const today = todayLocalDate()
  const [records, setRecords] = useState<ClientOpsRecord[]>([])
  // SYNC-6 업체 저장이 끝나면(합쳐 저장 · 같은 칸을 고른 뒤 포함) — 보드 카드도 그 판으로 바로
  useClientSaveNews(setRecords)
  const refers = useMemo(() => referIndex(records), [records])
  const fromOf = (r: ClientOpsRecord) => (r.sales ? (referredBy(r, refers)?.label ?? '') : '')
  const grantSums = useClientGrantSummaries(workspaceId, records, today)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // D-119: 크레탑 등록 화면의 '크레탑 없이 직접 입력' → ?new=1 로 들어오면 바로 연다
  const [searchParams, setSearchParams] = useSearchParams()
  // D-124: 찾던 말은 주소(?q=)에 — 업체를 열었다가 뒤로 와도 그대로
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '')
  useQueryInUrl(query, searchParams, setSearchParams)
  const [formOpen, setFormOpen] = useState(() => searchParams.get('new') === '1')
  // D-574 마케팅 '글을 보고 연락이 왔나요?' 에서 왔다(?from=content) — 등록 창이 닫힐 때까지 기억
  const [fromContent, setFromContent] = useState(() => searchParams.get('new') === '1' && searchParams.get('from') === 'content')
  // D-952 말로 등록('스레드 보고 문의 온 미래상사 등록해 줘') — 이름 · 대표 · 전화 · 유입 경로를 채운 채 연다(유입 경로는 목록에 있는 값만)
  const [initial, setInitial] = useState<Partial<ProspectForm> | null>(() => {
    if (searchParams.get('new') !== '1') return null
    const name = (searchParams.get('name') ?? '').slice(0, 60).trim()
    const ceo = (searchParams.get('ceo') ?? '').slice(0, 20).trim()
    const phone = /^01\d-\d{3,4}-\d{4}$/.test(searchParams.get('phone') ?? '') ? (searchParams.get('phone') as string) : ''
    const src = searchParams.get('source') ?? ''
    const source = (SALES_SOURCES as readonly string[]).includes(src) ? src : ''
    const referrer = source === '소개' ? (searchParams.get('ref') ?? '').slice(0, 20).trim() : ''
    return name || ceo || phone || source ? { companyName: name, contactName: ceo, contactPhone: phone, source, referrer } : null
  })
  // D-124: ?new=1 은 한 번만 — 주소에 남으면 뒤로가기로 돌아올 때마다 빈 등록 창이 다시 떴다
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setSearchParams((p) => { const n = new URLSearchParams(p); for (const k of ['new', 'from', 'name', 'ceo', 'phone', 'source', 'ref']) n.delete(k); return n }, { replace: true })
    }
  }, [searchParams, setSearchParams])
  // D-1037 명함으로 등록 — ?card=1 은 한 번만(뒤로 가기로 또 열리지 않게)
  const [cardOpen, setCardOpen] = useState(false)
  useEffect(() => {
    if (searchParams.get('card') !== '1') return
    setCardOpen(true)
    setSearchParams((p) => { const n = new URLSearchParams(p); n.delete('card'); return n }, { replace: true })
  }, [searchParams, setSearchParams])
  const [busy, setBusy] = useState(false)
  // 좁은 화면에서는 한 번에 한 칸만 — 고른 칸을 기억한다
  const [picked, setPicked] = useState<SalesStage>(() => {
    try {
      const v = localStorage.getItem(PICK_KEY)
      return v && (SALES_STAGE_ORDER as string[]).includes(v) ? (v as SalesStage) : 'lead'
    } catch {
      return 'lead'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(PICK_KEY, picked)
    } catch {
      /* 저장 못 해도 화면은 돈다 */
    }
  }, [picked])

  // D-1068 처음 읽기에 실패했으면 '아직 영업 중인 업체가 없습니다' 대신 [다시 불러오기]
  const { missed, done: readDone, fail: readFail } = useMissedRead(workspaceId)
  const load = useCallback(async () => {
    try {
      setLoading(true)
      let list = await listClients(workspaceId)
      // 영업 도구 모음에 쌓인 영업 기록 — 영업 칸이 아직 없는 업체만 한 번 옮긴다(원본은 그대로)
      const legacy = await listRows(workspaceId, 'sales-kit', 'accounts').catch(() => [])
      const moved = importLegacySalesAccounts(list, legacy)
      if (moved.length > 0) {
        const saved = await Promise.all(moved.map((r) => saveClient(r)))
        const byId = new Map(saved.map((r) => [r.id, r]))
        list = list.map((r) => byId.get(r.id) ?? r)
        showToast(`영업 도구 모음에 있던 영업 기록 ${saved.length}곳을 옮겨 왔습니다. 원래 기록은 그대로 있습니다.`)
      }
      setRecords(list)
      setError('')
      readDone()
    } catch (cause) {
      if (!readFail()) setError(cause instanceof Error ? cause.message : '업체 목록을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }, [workspaceId, showToast, readDone, readFail])

  useEffect(() => {
    void load()
  }, [load])

  const visible = useMemo(() => records.filter((r) => matchesClientSearch(r, query) || (r.sales?.source ?? '').includes(query.trim())), [records, query])
  const groups = useMemo(() => groupBySalesStage(visible), [visible])
  const all = useMemo(() => groupBySalesStage(records), [records])

  const stats = useMemo(() => {
    const month = today.slice(0, 7)
    const { list: inFlow, fee } = salesInFlow(records)
    const wonThisMonth = records.filter((r) => signedInMonth(r, month)).length
    const stale = inFlow.filter((r) => {
      const d = daysInStage(r)
      return d !== null && d >= SALES_STALE_DAYS
    }).length
    return { inFlow: inFlow.length, fee, wonThisMonth, stale, parked: all.hold.length + all.lost.length }
  }, [all, records, today])

  const risks = useMemo(() => salesRisks(records, today), [records, today])
  // D-1026 다시 연락할 곳 — 업무 일기(통화 · 잡아 둔 할 일)까지 봐야 안다. 읽는 동안 · 못 읽었을 때 · 팀장 화면 보기(그 일기는 내게 안 보인다)에는 그리지 않는다
  const lookingAt = useViewingPilot()
  const senderLine = useSenderLine()
  const [leadJournal, setLeadJournal] = useState<JournalEntry[] | null>(null)
  const [journalMissed, setJournalMissed] = useState(false)
  const [journalTry, setJournalTry] = useState(0)
  useEffect(() => {
    let alive = true
    listJournal(workspaceId).then(
      (rows) => alive && (setLeadJournal(rows), setJournalMissed(false)),
      () => alive && setJournalMissed(true),
    )
    return () => {
      alive = false
    }
  }, [workspaceId, journalTry])
  // D-1118 영업 돌아보기 — ?look=1 로도 연다(말 · 안내 글). 대표가 팀장 화면을 볼 때는 그 일기를 못 읽어 만난 곳을 셀 수 없으니 두지 않는다
  const [lookOpen, setLookOpen] = useState<{ key?: 'year' | 'all'; span?: { from: string; to: string; label: string } } | null>(null)
  const [againShow, setAgainShow] = useState(0)
  useEffect(() => {
    const asked = searchParams.get('look')
    const look = asked === '1' || asked === 'year' || asked === 'all'
    const [from, to, label] = ['from', 'to', 'span'].map((k) => searchParams.get(k) ?? '')
    const span = [from, to].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) && label ? { from, to, label: label.slice(0, 20) } : undefined
    const again = searchParams.get('again') === '1'
    if (!look && !again) return
    if (look && lookingAt === null) setLookOpen({ ...(asked === 'year' || asked === 'all' ? { key: asked } : {}), ...(span ? { span } : {}) })
    if (again) setAgainShow((n) => n + 1)
    setSearchParams((p) => { const n = new URLSearchParams(p); for (const k of ['look', 'again', 'from', 'to', 'span']) n.delete(k); return n }, { replace: true })
  }, [searchParams, setSearchParams, lookingAt])
  const againRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (againShow > 0) againRef.current?.scrollIntoView({ block: 'center' })
  }, [againShow])
  const subscriber = useCustomerAudience()
  const stop = useStopWhy({
    showToast,
    // 제안서 한 장은 구독 계정에만 있다
    onLighter: subscriber ? (r) => navigate(`/ops/clients/${r.id}?offer=1`) : undefined,
    save: async (id, edit) => {
      const saved = await editClient(workspaceId, id, (now) => { const next = edit(now); return next === now ? null : next })
      setRecords((list) => list.map((r) => (r.id === saved.id ? saved : r)))
      return saved
    },
  })
  const recontacts = useMemo(() => (leadJournal && lookingAt === null ? recontactsOf(records, today, senderLine, journalTouch(leadJournal, today)) : []), [records, today, leadJournal, lookingAt, senderLine])
  const assistBuild = useCallback(async () => (await import('../../services/aiAssist/builders')).salesBundle(records, today, risks), [records, today, risks])
  // UIX-1(D-548) AI 도우미는 머리 단추 하나(일정 · 고객 관리와 같게) — 꾸미기에서 'AI 도우미'(sales-board:assist)를 숨기면 단추도 숨는다
  const salesLayout = usePageLayout('sales-board')
  const assistShown = visibilityOf(salesLayout, 'assist') === 'show'

  /** D-122: '계약 완료' 로 옮기면 확인 시트 — 수금 항목 · 받을 날 · 영업자 · 계약 방식까지 한 번에 */
  const [closing, setClosing] = useState<{ record: ClientOpsRecord; draft: ContractCloseDraft } | null>(null)
  // D-779 말로 '○○ 계약 완료로 옮겨 줘' → ?close=<업체 id> 로 오면 그 업체의 계약 완료 창을 한 번 연다(주소 값은 지운다 · 이미 계약한 곳 · 없는 곳이면 조용히 넘어감)
  const closeParam = searchParams.get('close')
  useEffect(() => {
    if (!closeParam || loading) return
    const record = records.find((r) => r.id === closeParam)
    if (record && salesStageOf(record) !== 'contracted') {
      // D-1063 '300만 원에 계약하기로 했어' 에서 왔으면 들은 금액을 빈 칸에 채운다
      setClosing({ record, draft: withSaidTerms(contractCloseDraft(record, { today, records }), searchParams.get('amt'), searchParams.get('half') === '1') })
      // D-1063 창을 닫으면 그 업체가 있는 칸 — 예전에는 '잠재 고객 0' 빈 칸에 남아 업체를 다시 찾아야 했다
      setPicked(salesStageOf(record))
    }
    setSearchParams((p) => { const n = new URLSearchParams(p); for (const k of ['close', 'amt', 'half']) n.delete(k); return n }, { replace: true })
  }, [closeParam, loading, records, today, searchParams, setSearchParams])
  const saveClose = async (record: ClientOpsRecord, d: ContractCloseDraft): Promise<boolean> => {
    try {
      // D-1013 그 순간 저장된 판에 얹는다 — 답을 못 받고 다시 눌렀을 때(실제로는 저장됨) 받을 돈이 두 벌 생기지 않게
      const saved = await editClient(workspaceId, record.id, (fresh) => withContractClose(fresh, d))
      setRecords((list) => list.map((r) => (r.id === saved.id ? saved : r)))
      if (hasStartNotice(saved, today)) showToast(contractSavedText(record, saved, !!d.more), { label: '첫 안내 보기', onClick: () => navigate(`/ops/clients/${saved.id}?notices=1`, { state: fromState(location) }) })
      else showToast(`${contractSavedText(record, saved, !!d.more)} 업체 상세에서 이어 갑니다.`)
      void settleOfferFollow(workspaceId, record, saved) // D-1011 열려 있던 '영업 제안 반응 확인' 은 끝난 일
      return true
    } catch (cause) {
      showToast(cause instanceof Error ? `${cause.message} — 다시 눌러 주세요.` : '저장하지 못했습니다. 다시 눌러 주세요.')
      void load()
      return false
    }
  }

  const [book] = useState(() => savedBook<ClientOpsRecord>())
  const ask = stop.ask
  const move = useCallback(
    async (record: ClientOpsRecord, stage: SalesStage, direct = false) => {
      if (stage === 'contracted' && !direct && salesStageOf(record) !== 'contracted') {
        setClosing({ record, draft: contractCloseDraft(record, { today, records }) })
        return
      }
      const blocked = salesMoveBlocked(record, stage)
      if (blocked) {
        showToast(blocked)
        return
      }
      const next = withSalesStage(record, stage)
      if (next === record) return
      book.start(record)
      setRecords((list) => list.map((r) => (r.id === next.id ? next : r)))
      try {
        const saved = await saveClient(next)
        book.done(saved)
        setRecords((list) => list.map((r) => (r === next ? saved : r))) // D-125: 그 사이 더 새로 고친 것이 있으면 늦게 온 응답으로 덮지 않는다
        void settleOfferFollow(workspaceId, record, next) // D-1011 계약 · 이탈 · 보류로 옮기면 '영업 제안 반응 확인' 도 끝
        // D-122: 작은 고르는 칸이라 휴대폰에서 잘못 스치기 쉽다 — 옮긴 뒤 8초 동안 '되돌리기'
        const undo = async () => {
          setRecords((list) => list.map((r) => (r.id === record.id ? record : r)))
          try {
            // D-1022 옮긴 단계만 되돌린다 — 다른 데서 적은 것은 그대로(저장된 판에는 다른 기기 고침이 합쳐져 있을 수 있어 '내가 바꾼 것' 으로 견준다)
            const back = await editClient(workspaceId, record.id, (now) => undoEdits(record, normalizeClientOps(next), now))
            setRecords((list) => list.map((r) => (r.id === back.id ? back : r)))
            if (salesStageOf(back) !== salesStageOf(record)) {
              showToast(`${record.companyName} — 그 뒤에 영업 단계를 또 고쳐서 되돌리지 않았어요(지금 ${SALES_STAGE_LABEL[salesStageOf(back)]})`)
              return
            }
            void settleOfferFollow(workspaceId, next, back)
            showToast(`${record.companyName} — ${josa(SALES_STAGE_LABEL[salesStageOf(record)], '으로/로')} 되돌렸습니다.`)
          } catch (e) {
            showToast(e instanceof Error ? e.message : '되돌리지 못했습니다.')
            void load()
          }
        }
        const left = leftToast(next)
        const told = () =>
          showToast(
            stage === 'contracted' && record.status === 'waiting'
              ? `${record.companyName} — 계약 완료. 고객 관리에서 계약 고객으로 넘어갔습니다.`
              : `${record.companyName} — ${SALES_STAGE_LABEL[stage]}${left ? ` · ${left}` : ''}`,
            { label: '되돌리기', onClick: () => void undo() },
          )
        const leftTodos = () => { if (justLeft(record, next)) void askLeftTodos(workspaceId, next.id, showToast) } // D-1061 이탈로 옮긴 곳의 남은 할 일
        // D-1118 이탈 · 보류 — 왜인지 먼저 한 번 묻고(건너뛸 수 있다), 창을 닫은 뒤에 알린다(휴대폰에서 알림 띠가 창의 단추를 덮지 않게 · 창 안에도 [잘못 옮겼어요] 가 있다)
        if (justParked(record, next))
          ask(saved, {
            onUndo: () => void undo(),
            after: (kept) => {
              if (!kept) told()
              leftTodos()
            },
          })
        else {
          told()
          leftTodos()
        }
      } catch (cause) {
        // D-1025 저장이 안 됐으면 카드도 옮기기 전 칸으로 — 다시 읽기까지 실패하면 옮겨진 것처럼 남았다
        //   (연달아 옮긴 것이 모두 실패하면 마지막으로 저장된 칸으로)
        const back = book.back(next.id) ?? record
        setRecords((list) => list.map((r) => (r === next ? back : r)))
        showToast(errorText(cause, '저장하지 못했어요 — 잠시 뒤 다시 옮겨 주세요'))
        void load()
      }
    },
    [showToast, load, today, records, workspaceId, book, ask],
  )

  // NX-2 업체는 만들어졌는데 영업 칸 저장만 실패했을 때 — 창 · 적은 내용은 그대로 두고, 다시 누르면 그 업체로 다시 저장(업체를 또 만들지 않음)
  const createdRef = useRef<ClientOpsRecord | null>(null)
  const closeForm = () => {
    const made = createdRef.current
    createdRef.current = null
    if (made) setRecords((list) => (list.some((r) => r.id === made.id) ? list : [made, ...list]))
    setFormOpen(false)
    setFromContent(false)
    setInitial(null)
  }

  const create = async (f: ProspectForm) => {
    if (!f.companyName.trim()) return
    setBusy(true)
    let created: ClientOpsRecord | null = createdRef.current
    // D-182: 대표가 고른 쪽으로 바로 — 팀장 화면은 늘 중소기업 고객
    const asType: ClientType = pilot ? 'sme' : f.clientType
    try {
      created =
        created ??
        (await createClient(workspaceId, {
          companyName: f.companyName,
          contactName: f.contactName,
          contactPhone: f.contactPhone,
          status: 'waiting',
          ...(asType === 'consultant' ? { clientType: 'consultant' as const } : {}),
        }))
      createdRef.current = created
      const fee = parseInt(f.feeManwon, 10)
      const next = withSalesInfo(withNewProspect(created, f.source), {
        referrer: f.referrer,
        interests: f.interests,
        concern: f.concern,
        expectedFee: Number.isFinite(fee) && fee > 0 ? fee * 10_000 : null,
      })
      const saved = await saveClient(next)
      createdRef.current = null
      forgetDraft(PROSPECT_DRAFT)
      setRecords((list) => [saved, ...list.filter((r) => r.id !== saved.id)])
      setFormOpen(false)
      setInitial(null)
      setPicked('lead')
      if (!pilot) rememberClientTypeView(asType)
      showToast(asType === 'consultant' ? `${saved.companyName} — 컨설턴트 고객 · 잠재고객으로 등록했습니다.` : `${saved.companyName} — 잠재고객으로 등록했습니다.`)
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : '등록하지 못했습니다.'
      if (created) {
        // D-120 → NX-2: 업체는 만들어졌는데 영업 칸 저장만 실패 — 예전엔 창을 닫아 적은 유입 경로 · 고민 · 수임료가 사라졌다.
        // 이제 창 · 적은 내용은 그대로, 다시 누르면 같은 업체로 영업 칸만 다시 저장(업체가 두 번 생기지 않음)
        showToast(`${josa(created.companyName, '은/는')} 만들었지만 영업 칸을 저장하지 못했습니다 — 적은 내용은 그대로예요. [잠재고객 등록] 을 다시 누르면 같은 업체로 다시 저장합니다. (${msg})`)
      } else {
        showToast(msg)
      }
    } finally {
      setBusy(false)
    }
  }

  const open = (r: ClientOpsRecord) => navigate(`/ops/clients/${r.id}`, { state: fromState(location) })
  const liveCount = records.filter((r) => r.archivedAt === null).length

  const column = (stage: SalesStage, list: ClientOpsRecord[]) => {
    const c = stageColor(stage)
    return (
    <section key={stage} aria-label={SALES_STAGE_LABEL[stage]} data-sales-col={stage} className="relative flex min-w-0 flex-col gap-2 overflow-hidden rounded-(--radius-panel) bg-slate-50 p-2">
      {/* D-118 단계 구분색(테마를 따라간다). D-483 대표 지시 — 칸 위쪽 띠 · 옅은 머리 바탕 대신 칸 머리 작은 박스의 네 변에만 색 */}
      {/* UXS-1 영업 보드 판 안이라 칸에는 테두리를 두르지 않는다(옅은 바탕으로만 — 상자 안 상자 안 상자를 만들지 않게) */}
      <div data-stage-head data-stage-bar className={`flex flex-col gap-0.5 rounded-(--radius-control) border-2 bg-white px-2.5 py-2 ${c.edge}`} style={c.style}>
        <div className="flex items-start justify-between gap-2">
          {/* D-192: 좁은 칸 머리 — ⓘ 없이 마우스를 올리면 단계 설명(아래 한 줄은 휴대폰에서만) */}
          {/* N1 칸이 좁으면 '1차 미팅 예정' · '1차 미팅 완료' 가 둘 다 '1차 미팅 …' 로 잘려 구분이 안 됐다 — 자르지 않고 두 줄로 */}
          <HintTip tip={SALES_STAGE_HINT[stage]} label={SALES_STAGE_LABEL[stage]} dot={false}>
            <h2 className={`t-sub min-w-0 leading-tight font-bold break-keep ${c.text}`} style={c.style}>{SALES_STAGE_LABEL[stage]}</h2>
          </HintTip>
          <span className={`t-meta shrink-0 rounded-full bg-white px-2 font-semibold tabular-nums ${list.length > 0 ? c.text : 'text-slate-400'}`} style={list.length > 0 ? c.style : undefined}>{list.length}</span>
        </div>
        {/* D-627 휴대폰 칸 설명 한 줄은 화면 읽기에만(PC 처럼 칸 이름의 ⓘ · 마우스) */}
        <p className="sr-only">{SALES_STAGE_HINT[stage]}</p>
      </div>
      {list.length === 0 ? (
        // D-627 빈 칸은 점선 칸만(글은 화면 읽기에만)
        <p className="t-meta rounded-(--radius-control) border border-dashed border-slate-200 px-2 py-4 text-center text-slate-400"><span className="sr-only">없음</span></p>
      ) : (
        // D-479 업체가 많으면 칸마다 처음 30장 · 아래로 내리면 이어서
        <GrowingList
          items={list}
          resetKey={stage}
          className={`grid gap-2 ${stage === 'hold' || stage === 'lost' ? 'sm:grid-cols-2 2xl:grid-cols-3' : ''}`}
          render={(r) => <SalesCard key={r.id} record={r} today={today} from={fromOf(r)} grants={grantSums.get(r.id)} consultant={!pilot && clientTypeOf(r) === 'consultant'} onOpen={() => open(r)} onMove={(rec, s) => void move(rec, s)} />}
        />
      )}
    </section>
    )
  }

  // UXS-1 지금 할 일 — 챙길 영업이 있으면 맨 위 하나, 없으면 영업 순서의 다음 단계(예전 순서 안내 상자가 하던 말)
  const topRisk = risks[0]
  const flow = flowPosition(customer ? basicFlow(SALES_FLOW) : SALES_FLOW, '/sales/board', customer ? (k) => !isCustomerClosedSalesPath(k) : undefined)

  if (missed) return <LoadFailed title="영업 관리" busy={loading} onRetry={() => void load()} />

  return (
    <PageStack>
      {/* UXS-1 ① 머리 — 제목 · 한 줄 상태 → 영업 관리 탭(보는 대상) → 주 단추 */}
      <PageHero
        art="sales"
        title="영업 관리"
        // D-627 숫자는 바로 아래 칩 · 보드 칸이 말한다 — 머리 한 줄(날짜 · 진행 중 · 계약 완료)은 뺐다
        context={<SalesTabs part="tabs" />}
        actions={
          <>
            {/* UIX-1(D-548) 예전 띠의 질문 단추(건마다 특징 · 밀어붙일 건 · 멈춘 건 · 계약 가능 금액 · 직접 묻기)는 누르면 열리는 판 안에 그대로 */}
            {assistShown && records.length > 0 && <AiAssist variant="button" page="sales" title="영업 관리" presets={['sales.brief', 'sales.push', 'sales.stuck', 'sales.money']} build={assistBuild} />}
            {/* D-119: 크레탑 보고서 한 번으로 등록 · 기본 정보 · 1차 미팅 전략까지 — D-617 외부 구독 고객에게는 없음(크레탑은 고객에게 닫힌 전문 모듈) */}
            {!customer && (
              <Link to="/sales/new" data-testid="board-cretop-intake" className={`${LINK_BUTTON.primary} max-sm:px-3`}>
                <ScanSearch aria-hidden="true" className="size-4" />
                크레탑으로 등록
              </Link>
            )}
            {/* D-651 휴대폰 — 두 단추가 한 줄에(1px 모자라 두 줄이 돼 머리가 52px 길었다) */}
            <Button variant={customer ? 'primary' : 'secondary'} className="max-sm:px-3" onClick={() => setFormOpen(true)} data-guide="fn-sales-add">
              <CirclePlus aria-hidden="true" className="size-4" />
              새 잠재고객
            </Button>
          </>
        }
      />

      {error && (
        <p role="alert" className="rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 text-[0.9375rem] text-danger-700">
          {error}
        </p>
      )}

      {/* D-287 화면 꾸미기 — 요약 · 지금 챙길 영업 · AI 도우미 · 챙길 곳 목록 · 영업 보드(휴대폰 기본은 지금 할 일이 요약 위 — UXS-1) */}
      <ArrangeArea page="sales-board" title="영업 관리" className="flex flex-col gap-4 sm:gap-5" pairGap="gap-4 sm:gap-5">
        {phone && (
          <ArrangeItem id="next" label="지금 챙길 영업" hint="가장 급한 한 곳 · 다음 단계">
          {/* ③ 지금 할 일 — 한 줄 · 단추 하나 */}
          {topRisk ? (
            <NextActionBar
              tone="orange"
              label={risks.length > 1 ? `지금 챙길 영업 · ${risks.length}곳` : '챙길 영업'}
              title={topRisk.record.companyName}
              detail={<span className="text-warning-800">{topRisk.reason}{risks.length > 1 ? ` · 나머지 ${risks.length - 1}곳은 아래 '지금 챙길 영업'에` : ''}</span>}
              action={
                <Link to={salesActionPath(topRisk.action, topRisk.record.id)} state={salesActionPath(topRisk.action, topRisk.record.id).startsWith('/ops/clients/') ? fromState(location) : undefined} className={LINK_BUTTON.primary} data-testid="sales-next-go">
                  {topRisk.action} <ChevronRight aria-hidden="true" className="size-4" />
                </Link>
              }
              testId="sales-next"
              compact
            />
          ) : flow.here ? (
            <NextActionBar
              tone="orange"
              icon={Route}
              label={`${flow.flow.name} · ${flow.index + 1} / ${flow.flow.steps.length}단계`}
              title={flow.here.label}
              // D-651 휴대폰 — 순서 안내의 설명 줄은 뺀다(제목 · 다음 단추만). 급한 곳이 있을 때의 까닭 줄은 그대로
              action={
                flow.next ? (
                  <Link to={flow.next.key} className={LINK_BUTTON.primary} data-testid="sales-next-go">
                    다음: {flow.next.label} <ChevronRight aria-hidden="true" className="size-4" />
                  </Link>
                ) : undefined
              }
              testId="sales-next"
              compact
            />
          ) : null}

          {/* D-239: 영업 관리 AI 도우미 — 건마다 특징 · 밀어붙일 건 · 멈춘 건 · 계약 가능 금액(대표 계정에서만) */}
          </ArrangeItem>
        )}
        <ArrangeItem id="summary" label="한눈에 숫자" hint="진행 중 · 예상 수임료 · 이번 달 계약 · 멈춤">
        {/*
          ② 요약 — UIX-1(D-548) 큰 칸 넷 → 한 줄 칩(오늘 · 고객 관리와 같은 모양). 같은 숫자 · 같은 판정, 설명은 마우스를 올리면.
          0 일 때는 색을 쓰지 않는다 · 휴대폰은 한 줄 가로 넘김.
        */}
        <section aria-label="영업 요약" data-testid="sales-summary" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <SummaryChip testId="sales-kpi-flow" icon={TrendingUp} label="진행 중" value={`${stats.inFlow}곳`} hint="잠재 고객 ~ 3차 클로징" />
          {/* D-627 0원이면 칩을 그리지 않는다(진행 중인 곳에 금액을 적으면 보인다) */}
          {stats.fee > 0 && <SummaryChip testId="sales-kpi-fee" icon={Coins} label="예상 수임료" value={krwTile(stats.fee)} hint="진행 중인 곳 합계" />}
          <SummaryChip testId="sales-kpi-won" icon={CalendarCheck} label="이번 달 계약" value={`${stats.wonThisMonth}곳`} urgency={stats.wonThisMonth > 0 ? 'brand' : 'neutral'} hint="계약 완료로 옮긴 곳" />
          {/* D-627 칩은 셋까지 — 멈춘 곳이 있을 때만 넷째 칩 */}
          {stats.stale > 0 && <SummaryChip testId="sales-kpi-stale" icon={Hourglass} label={`${SALES_STALE_DAYS}일 넘게 멈춤`} value={`${stats.stale}곳`} urgency={stats.stale > 0 ? 'warning' : 'neutral'} hint={`보류·이탈 ${stats.parked}곳은 따로`} />}
          {lookingAt === null && records.length > 0 && (
            <button type="button" onClick={() => setLookOpen({})} data-testid="sales-look-open" data-guide="fn-sales-look" className="tap t-sub min-h-10 shrink-0 px-1 font-semibold whitespace-nowrap text-brand-700 hover:underline">
              돌아보기 ›
            </button>
          )}
        </section>
        </ArrangeItem>
        {!phone && (
          <ArrangeItem id="next" label="지금 챙길 영업" hint="가장 급한 한 곳 · 다음 단계">
          {/* ③ 지금 할 일 — 한 줄 · 단추 하나 */}
          {topRisk ? (
            <NextActionBar
              tone="orange"
              label={risks.length > 1 ? `지금 챙길 영업 · ${risks.length}곳` : '챙길 영업'}
              title={topRisk.record.companyName}
              detail={<span className="text-warning-800">{topRisk.reason}{risks.length > 1 ? ` · 나머지 ${risks.length - 1}곳은 아래 '지금 챙길 영업'에` : ''}</span>}
              action={
                <Link to={salesActionPath(topRisk.action, topRisk.record.id)} state={salesActionPath(topRisk.action, topRisk.record.id).startsWith('/ops/clients/') ? fromState(location) : undefined} className={LINK_BUTTON.primary} data-testid="sales-next-go">
                  {topRisk.action} <ChevronRight aria-hidden="true" className="size-4" />
                </Link>
              }
              testId="sales-next"
            />
          ) : flow.here ? (
            <NextActionBar
              tone="orange"
              icon={Route}
              label={`${flow.flow.name} · ${flow.index + 1} / ${flow.flow.steps.length}단계`}
              title={flow.here.label}
              detail={flow.here.why}
              action={
                flow.next ? (
                  <Link to={flow.next.key} className={LINK_BUTTON.primary} data-testid="sales-next-go">
                    다음: {flow.next.label} <ChevronRight aria-hidden="true" className="size-4" />
                  </Link>
                ) : undefined
              }
              testId="sales-next"
            />
          ) : null}

          {/* D-239: 영업 관리 AI 도우미 — 건마다 특징 · 밀어붙일 건 · 멈춘 건 · 계약 가능 금액(대표 계정에서만) */}
          </ArrangeItem>
        )}
        {/*
          D-239 영업 관리 AI 도우미 — UIX-1(D-548) 띠 대신 머리 [AI 도우미] 단추(위 PageHero). 칸 자리는 비워 두고
          꾸미기 창의 'AI 도우미' 줄은 남긴다 — 숨기기 · 다시 보이기가 그 단추에 걸린다(저장된 꾸미기 그대로).
        */}
        <ArrangeItem id="assist" label="AI 도우미" hint="머리 [AI 도우미] 단추 — 숨기면 단추도 숨어요">
          {null}
        </ArrangeItem>
        <ArrangeItem id="signals" label="지금 챙길 영업 · 다시 연락할 곳" hint="목록(있을 때만)">
        {/* D-114 4단계: 원본 '영업 위험 신호' · '재접촉 명분' — 있을 때만, 접어서 */}
        {(risks.length > 1 || recontacts.length > 0) && (
          <div className="grid gap-2.5 xl:grid-cols-2" data-testid="sales-signals">
            {/* D-627 한 곳뿐이면 바로 위 '지금 챙길 영업' 줄이 같은 말 — 둘 이상일 때만 접힌 목록 */}
            {risks.length > 1 && (
              <Disclosure title="지금 챙길 영업" hint={`${risks.length}곳`} badge={<Badge tone="warning">{risks.length}</Badge>}>
                <ul className="flex flex-col divide-y divide-slate-100">
                  {(phone && !allRisks ? risks.slice(0, 3) : risks).map((r) => (
                    <li key={r.record.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                      <button type="button" onClick={() => open(r.record)} className="tap t-sub inline-flex items-center font-bold text-slate-900 hover:text-brand-700 hover:underline">{r.record.companyName}</button>
                      <span className="t-sub text-warning-700">{r.reason}</span>
                      <span className="ml-auto flex items-center gap-1.5">
                        <Link to={salesActionPath(r.action, r.record.id)} state={salesActionPath(r.action, r.record.id).startsWith('/ops/clients/') ? fromState(location) : undefined} className="tap t-sub inline-flex items-center font-semibold text-brand-700 hover:underline">{r.action} →</Link>
                        <CallButton phone={r.record.contactPhone.trim() || r.record.companyPhone.trim()} name={r.record.companyName} clientId={r.record.id} />
                      </span>
                    </li>
                  ))}
                </ul>
                {/* D-166: 휴대폰은 3곳만 — 열 곳이 펼쳐져 찾기 칸 · 단계 보드가 한참 아래로 밀렸다 */}
                {phone && !allRisks && risks.length > 3 && (
                  <button type="button" onClick={() => setAllRisks(true)} className="tap t-sub inline-flex items-center font-semibold text-brand-700 hover:underline" data-testid="sales-risks-more">
                    {risks.length - 3}곳 더 보기
                  </button>
                )}
              </Disclosure>
            )}
            {recontacts.length > 0 && (
              <div ref={againRef}><Disclosure key={againShow} defaultOpen={againShow > 0} title="다시 연락할 곳" hint={`${recontacts.length}곳 · 상담 · 제안 뒤 조용한 곳`} badge={<Badge>{recontacts.length}</Badge>}>
                <AgainList items={recontacts} today={today} workspaceId={workspaceId} onOpen={open} onSaved={(r) => setRecords((rs) => rs.map((x) => (x.id === r.id ? r : x)))} />
              </Disclosure></div>
            )}
          </div>
        )}

        {/* ④ 본문 작업 판 — 찾기는 판 첫 줄, 단계 칸은 판 안 */}
        </ArrangeItem>
        <ArrangeItem id="board" label="영업 보드" hint="단계별 칸반 · 찾기">
        <WorkPanel
          // D-651 휴대폰은 판 제목 줄을 뺀다 — 바로 위 탭이 '영업 보드' 를 말하고, 칸마다 숫자는 아래 고르개에
          title={phone ? undefined : '영업 보드'}
          count={liveCount}
          testId="sales-board-panel"
          toolbar={
            liveCount > 0 ? (
              <div className="relative w-full min-w-0 sm:max-w-md">
                <Search aria-hidden="true" className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="업체명·담당자·유입 경로로 찾기"
                  aria-label="영업 업체 검색"
                  className="w-full rounded-(--radius-control) border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-[1rem] focus:border-brand-500 focus:outline-none sm:py-2"
                />
              </div>
            ) : undefined
          }
        >
        {loading ? (
          <p className="t-sub text-slate-500">불러오는 중…</p>
        ) : liveCount === 0 ? (
          <div className="px-1 py-8 text-center">
            <KanbanSquare aria-hidden="true" className="mx-auto size-9 text-brand-400" />
            <p className="mt-3 text-[1.2rem] font-bold text-slate-900">아직 영업 중인 업체가 없습니다</p>
            <p className="mx-auto mt-2 max-w-xl text-[1rem] break-keep text-slate-600">
              처음 연락한 업체를 <strong className="font-semibold">새 잠재고객</strong>으로 등록하면 여기서 미팅 · 제안 · 계약까지 단계를 옮기며 봅니다.
              {customer ? "내 상담 신청 링크로 들어온 곳도 저절로 '잠재 고객' 칸에 들어옵니다." : "홈페이지 상담신청에서 만든 업체도 자동으로 '잠재 고객' 칸에 들어옵니다."}
            </p>
            <Button variant="primary" className="mt-5" onClick={() => setFormOpen(true)}>
              <CirclePlus aria-hidden="true" className="size-4" />첫 잠재고객 등록
            </Button>
            <button type="button" onClick={() => setCardOpen(true)} className="tap t-sub mx-auto mt-3 flex min-h-10 items-center gap-1.5 font-semibold text-brand-700 hover:underline" data-testid="board-card">
              <IdCard aria-hidden="true" className="size-4" />
              받은 명함으로 등록 ›
            </button>
          </div>
        ) : (
          <>
            {/* 넓은 화면 — 여섯 칸이 한눈에 */}
            {/* D-631 여섯 칸 머리 높이를 같게(두 줄 이름 기준) — '1차 미팅 예정' 처럼 두 줄이 되는 칸만 머리가 커서 카드 시작 줄이 칸마다 달랐다 */}
            <div data-testid="sales-board" className="hidden gap-2.5 xl:grid xl:grid-cols-6 [&_[data-stage-head]]:min-h-[4.25rem] [&_[data-stage-head]]:justify-center">
              {SALES_FLOW_STAGES.map((s) => column(s, groups[s]))}
            </div>
            <div className="hidden gap-2.5 xl:grid xl:grid-cols-2">
              {column('hold', groups.hold)}
              {column('lost', groups.lost)}
            </div>

            {/* 좁은 화면 — 칸을 골라 한 칸씩 (옆으로 밀지 않는다) */}
            <div className="flex flex-col gap-3 xl:hidden">
              {/* D-651 단계 칸 8개는 한 줄로(옆으로 밀기 · 고른 칸은 화면 안으로) — 3줄 236px 가 첫 카드를 화면 밖으로 밀었다 */}
              <ScrollHintRow fade="from-white via-white/90" activeKey={picked}>
                <div role="group" aria-label="영업 단계 고르기" data-testid="sales-stage-picker" className="flex w-max gap-1.5 pr-10">
                  {SALES_STAGE_ORDER.map((s) => {
                    const on = picked === s
                    return (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setPicked(s)}
                        className={`tap flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 whitespace-nowrap ${
                          on ? 'border-brand-500 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${on ? 'bg-white' : stageColor(s).dot}`} style={on ? undefined : stageColor(s).style} />
                        <span className="t-sub font-semibold">{SALES_STAGE_LABEL[s]}</span>
                        <span className={`t-sub font-bold tabular-nums ${on ? 'text-white' : groups[s].length > 0 ? 'text-slate-900' : 'text-slate-400'}`}>{groups[s].length}</span>
                      </button>
                    )
                  })}
                </div>
              </ScrollHintRow>
              {/* D-651 휴대폰은 칸에 업체가 있으면 설명 줄을 읽는 기계에만(빈 칸이면 보인다) */}
              <p className={`t-sub break-keep text-slate-500 ${groups[picked].length > 0 ? 'max-sm:sr-only' : ''}`}>{SALES_STAGE_LABEL[picked]} — {SALES_STAGE_HINT[picked]}</p>
              {groups[picked].length === 0 ? (
                <div className="t-sub flex flex-col items-center gap-2 rounded-(--radius-panel) border border-dashed border-slate-200 bg-white px-3 py-8 text-center text-slate-500">
                  <p>이 단계에 있는 업체가 없습니다</p>
                  {/* D-1048 찾은 업체가 다른 단계에 있으면 거기로 — 마지막에 본 칸을 기억한 채라 '없다' 로 보였다 */}
                  {query.trim() !== '' &&
                    SALES_STAGE_ORDER.filter((s) => s !== picked && groups[s].length > 0).map((s) => (
                      <button key={s} type="button" onClick={() => setPicked(s)} className="tap min-h-10 font-semibold break-keep text-brand-700 hover:underline" data-testid="sales-found-in">
                        {SALES_STAGE_LABEL[s]}에 {groups[s][0].companyName}{groups[s].length > 1 ? ` 외 ${groups[s].length - 1}곳` : ''} ›
                      </button>
                    ))}
                </div>
              ) : (
                <GrowingList
                  items={groups[picked]}
                  resetKey={picked}
                  className="grid gap-2 sm:grid-cols-2"
                  render={(r) => <SalesCard key={r.id} record={r} today={today} from={fromOf(r)} grants={grantSums.get(r.id)} consultant={!pilot && clientTypeOf(r) === 'consultant'} onOpen={() => open(r)} onMove={(rec, s) => void move(rec, s)} />}
                />
              )}
            </div>
          </>
        )}
        </WorkPanel>
        </ArrangeItem>
      </ArrangeArea>

      <NewProspectModal open={formOpen} busy={busy} records={records} fromContent={fromContent} initial={initial} onCard={() => { closeForm(); setCardOpen(true) }} onClose={closeForm} onSubmit={(f) => void create(f)} />
      {cardOpen && (
        <Suspense fallback={null}>
          <CardIntake
            clients={records}
            today={today}
            workspaceId={workspaceId}
            onSaved={(saved) => setRecords((list) => [...saved.filter((s) => !list.some((r) => r.id === s.id)), ...list.map((r) => saved.find((s) => s.id === r.id) ?? r)])}
            onReload={() => void load()}
            onClose={() => setCardOpen(false)}
          />
        </Suspense>
      )}
      {lookOpen && (
        <Suspense fallback={null}>
          <SalesLook
            records={records}
            journal={leadJournal ?? (journalMissed ? 'missed' : null)}
            today={today}
            again={recontacts.length}
            span={lookOpen.span}
            start={lookOpen.key}
            onOpen={(r) => { setLookOpen(null); open(r) }}
            onWhy={(r) => stop.ask(r, { force: true })}
            onRetry={() => setJournalTry((n) => n + 1)}
            onClose={() => setLookOpen(null)}
          />
        </Suspense>
      )}
      {stop.sheet}
      {closing && (
        <Suspense fallback={null}><ContractCloseSheet
          record={closing.record}
          draft={closing.draft}
          onClose={() => setClosing(null)}
          onSubmit={(d) => saveClose(closing.record, d)}
          onStageOnly={async () => {
            await move(closing.record, 'contracted', true)
            return true
          }}
        /></Suspense>
      )}
    </PageStack>
  )
}

export function SalesBoardPage() {
  return <WorkspaceScope>{(ctx) => <BoardContent workspaceId={ctx.workspaceId} />}</WorkspaceScope>
}
