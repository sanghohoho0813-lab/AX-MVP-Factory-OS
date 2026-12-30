import { LoadFailed } from '../components/ui/LoadFailed'
import { useMissedRead } from '../lib/useMissedRead'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { GrowingList } from '../components/ui/GrowingList'
import { AiAssist } from '../components/ai/AiAssist'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronDown, Inbox, RefreshCw, SlidersHorizontal, Sparkles } from 'lucide-react'
import { useFold } from '../components/ui/fold'
import { WorkspaceScope } from '../components/workspace/WorkspaceScope'
import { ScreenTitle } from '../components/ui/primitives'
import { ArrangeArea, ArrangeItem } from '../components/ui/arrange'
import { useToast } from '../components/ui/toastContext'
import { ScrollHintRow } from '../components/ui/ScrollHintRow'
import { EventCard } from '../components/ops/EventCard'
import { useRequestAnswers } from '../components/ops/useRequestAnswer'
import { LinkCustomerModal } from '../components/ops/LinkCustomerModal'
import { listClients } from '../services/clientOpsService'
import { CLIENT_TYPE_LABEL, clientTypeOf } from '../services/clientType'
import { useIsPilot } from '../auth/osAccess'
import { EVENT_TYPE_LABEL, isOpenEvent, listEvents, seedDemoEvents, updateEvent, waitingDays } from '../services/customerBridgeService'
import { todayLocalDate } from '../lib/appClock'
import { getDataModeConfig } from '../data/dataMode'
import { brand } from '../brand/brand.config'
import type { ClientOpsRecord } from '../types/clientOps'
import type { CustomerEvent, CustomerEventStatus, CustomerEventType } from '../types/bridge'

type Filter = 'open' | 'all' | CustomerEventStatus

/** 종류 칩 순서 — 먼저 챙길 것부터. 여기 없는 종류는 뒤에 붙는다. */
const TYPE_ORDER: CustomerEventType[] = [
  'service_order_created',
  'consultation_requested',
  'customer_request_created',
  'document_uploaded',
  'customer_signed_up',
  'diagnosis_completed',
  'customer_action_completed',
]

function isEventType(v: string | null): v is CustomerEventType {
  return v !== null && Object.prototype.hasOwnProperty.call(EVENT_TYPE_LABEL, v)
}

function matchesStatus(e: CustomerEvent, filter: Filter): boolean {
  if (filter === 'open') return isOpenEvent(e)
  if (filter === 'all') return true
  return e.status === filter
}

/** 브릿지 테이블이 아직 없을 때(마이그레이션 미적용) 나는 오류인지 */
function isNotReadyError(cause: unknown): boolean {
  const o = cause as { message?: unknown; code?: unknown; details?: unknown } | null
  const msg = [o?.message, o?.code, o?.details].filter((v) => typeof v === 'string').join(' ') || String(cause)
  return /relation .* does not exist|customer_events|42P01|schema cache/i.test(msg)
}

/**
 * 고객 이벤트함 — miraeailab.com 에서 일어난 일(진단·주문·서류·요청)이 여기로 들어온다.
 * 각 이벤트를 고객사에 연결하고 처리 상태를 남기면, 오늘 화면과 업체 상세에도 반영된다.
 */
function InboxContent({ workspaceId }: { workspaceId: string | null }) {
  const { showToast } = useToast()
  const navigate = useNavigate()
  const pilot = useIsPilot()
  const isLocal = getDataModeConfig().mode === 'local'
  const [events, setEvents] = useState<CustomerEvent[]>([])
  const [clients, setClients] = useState<ClientOpsRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [notReady, setNotReady] = useState(false)
  const [filter, setFilter] = useState<Filter>('open')
  const [filtersOpen, setFiltersOpen] = useFold('inbox.filters', false)
  // 종류는 주소에 남긴다 — 오늘 화면·성과 지표에서 "회원가입만" 으로 바로 들어올 수 있게.
  const [params, setParams] = useSearchParams()
  const typeParam = params.get('type')
  const typeFilter: CustomerEventType | 'all' = isEventType(typeParam) ? typeParam : 'all'
  // D-111: 오래 기다린 것 먼저 — 들어온 지 오래된 열린 신청부터. 이것도 주소에 남긴다.
  const waitingFirst = params.get('sort') === 'waiting'
  const setWaitingFirst = (on: boolean) => {
    const next = new URLSearchParams(params)
    if (on) next.set('sort', 'waiting')
    else next.delete('sort')
    setParams(next, { replace: true })
  }
  const setTypeFilter = (t: CustomerEventType | 'all') => {
    const next = new URLSearchParams(params)
    if (t === 'all') next.delete('type')
    else next.set('type', t)
    setParams(next, { replace: true })
  }
  const [linking, setLinking] = useState<{ event: CustomerEvent; tab: 'existing' | 'new' } | null>(null)

  // D-1068 처음 읽기에 실패했으면 '새 고객 요청이 없습니다' 대신 [다시 불러오기]
  const { missed, done: readDone, fail: readFail } = useMissedRead(workspaceId)
  const load = useCallback(async () => {
    try {
      setLoading(true)
      const c = await listClients(workspaceId)
      setClients(c)
      try {
        const e = await listEvents(workspaceId)
        setEvents(e)
        setNotReady(false)
      } catch (cause) {
        if (isNotReadyError(cause)) {
          setNotReady(true)
          setEvents([])
        } else {
          throw cause
        }
      }
      readDone()
    } catch (cause) {
      if (!readFail()) showToast(cause instanceof Error ? cause.message : '불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }, [workspaceId, showToast])

  useEffect(() => {
    void load()
  }, [load])

  const clientNames = useMemo(() => new Map(clients.map((c) => [c.id, c.companyName])), [clients])
  // D-182: 연결된 업체가 컨설턴트 고객이면 카드에 표시(대표 화면)
  const consultantIds = useMemo(() => new Set(pilot ? [] : clients.filter((c) => clientTypeOf(c) === 'consultant').map((c) => c.id)), [clients, pilot])

  const assistBuild = useCallback(async () => (await import('../services/aiAssist/builders')).inboxBundle(events, clients, todayLocalDate()), [events, clients])
  const visible = useMemo(() => {
    const list = events.filter((e) => matchesStatus(e, filter) && (typeFilter === 'all' || e.eventType === typeFilter))
    if (!waitingFirst) return list
    // 열린 것 중 오래된 것 → 열린 것 중 새것 → 닫힌 것(원래 순서). 같은 날이면 원래 순서(급한 것 먼저)
    const today = todayLocalDate()
    return list
      .map((e, i) => ({ e, i, w: waitingDays(e, today) }))
      .sort((a, b) => (b.w ?? -1) - (a.w ?? -1) || a.i - b.i)
      .map((x) => x.e)
  }, [events, filter, typeFilter, waitingFirst])

  // 상태 칩 숫자는 고른 종류 안에서, 종류 칩 숫자는 고른 상태 안에서 센다 — 누르면 그 숫자만큼 나온다.
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { open: 0, all: 0, new: 0, linked: 0, in_progress: 0, resolved: 0, ignored: 0 }
    for (const e of events) {
      if (typeFilter !== 'all' && e.eventType !== typeFilter) continue
      c.all += 1
      c[e.status] += 1
      if (isOpenEvent(e)) c.open += 1
    }
    return c
  }, [events, typeFilter])

  const typeChips = useMemo(() => {
    const present = new Set(events.map((e) => e.eventType))
    if (typeFilter !== 'all') present.add(typeFilter)
    const inStatus = events.filter((e) => matchesStatus(e, filter))
    const types = [...present].sort((a, b) => {
      const ia = TYPE_ORDER.indexOf(a)
      const ib = TYPE_ORDER.indexOf(b)
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
    })
    return {
      total: inStatus.length,
      items: types.map((t) => ({ key: t, label: EVENT_TYPE_LABEL[t], count: inStatus.filter((e) => e.eventType === t).length })),
    }
  }, [events, filter, typeFilter])

  const setStatus = async (event: CustomerEvent, status: CustomerEventStatus) => {
    try {
      const updated = await updateEvent(event, { status })
      setEvents((list) => list.map((e) => (e.id === updated.id ? updated : e)))
      showToast(status === 'resolved' ? '처리 완료로 표시했습니다.' : status === 'ignored' ? '보류했습니다.' : '상태를 바꿨습니다.')
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '저장하지 못했습니다.')
    }
  }
  // D-976 고객 문의 카드 — 답변 칸으로 가는 길 · 답 없이 닫으면 그 문의도 '해결' 로 같이
  const answerFor = useRequestAnswers(workspaceId, events, {
    onClosed: useCallback(
      (updated: CustomerEvent, text: string) => {
        setEvents((list) => list.map((e) => (e.id === updated.id ? updated : e)))
        showToast(text)
      },
      [showToast],
    ),
    onError: showToast,
  })

  const filters: { key: Filter; label: string }[] = [
    { key: 'open', label: '열린 것' },
    { key: 'new', label: '새 신청' },
    { key: 'in_progress', label: '처리 중' },
    { key: 'resolved', label: '처리 완료' },
    { key: 'ignored', label: '보류' },
    { key: 'all', label: '전체' },
  ]

  if (missed) return <LoadFailed title="잠재고객 상담신청" busy={loading} onRetry={() => void load()} />

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5">
      <ScreenTitle
        title="잠재고객 상담신청"
        sub={`${brand.customerPlatformLabel}에서 고객이 한 일이 여기로 들어옵니다.`}
        subAsHint
      />
      {notReady && (
        <div className="rounded-(--radius-panel) border border-slate-200 bg-white p-4">
          {/* D-122: 개발자 말(READY · 브릿지 · 마이그레이션 · 파일 경로)을 앞에 두지 않는다 */}
          <p className="text-[1rem] font-semibold text-warning-700">홈페이지 상담신청 연결을 아직 켜지 않았습니다</p>
          <p className="mt-1 text-[0.9375rem] break-keep text-slate-700">
            연결이 켜지면 홈페이지에서 들어온 상담신청 · 주문 · 서류 업로드가 여기 저절로 쌓입니다. 관리자에게 '상담신청 연결을 켜 달라' 고 알려 주세요.
          </p>
          <details className="mt-2 text-[0.875rem] text-slate-500">
            <summary className="sum-chev cursor-pointer">관리자용 안내</summary>
            <p className="mt-1 break-keep">클라우드에 브릿지 테이블이 없습니다. supabase/migrations/20260903000006_customer_bridge.sql 을 적용하세요(순서는 docs/SETUP.md).</p>
          </details>
        </div>
      )}

      {/* D-287 화면 꾸미기 — 칸 순서 · 오늘만 숨기기 · 계속 숨기기(경로 줄 [화면 꾸미기]) */}
      <ArrangeArea page="inbox" title="잠재고객 상담신청" className="flex flex-col gap-5">
        <ArrangeItem id="assist" label="AI 도우미" hint="전환 가능성 높은 순 · 먼저 연락할 곳 · 직접 묻기">
          {/* D-239: 상담신청함 AI 도우미 — 전환 가능성 높은 순 · 먼저 연락할 곳 · 오래 기다린 신청 */}
          {events.length > 0 && <AiAssist page="inbox" title="잠재고객 상담신청" presets={['inbox.rank', 'inbox.first', 'inbox.waiting']} build={assistBuild} />}
        </ArrangeItem>
        <ArrangeItem id="list" label="상담신청 목록" hint="상태 · 종류 · 정렬 · 신청">
          {/* D-484 거르기 줄끼리 겹치던 것(PC) — 감싸는 칸에 간격이 없는데 줄마다 -mt-2 로 당겨 8px 씩 포개졌다. 줄 사이를 띄우고 '상태 · 종류' 이름표를 맞춘다 */}
          <div className="flex flex-col gap-3" data-testid="inbox-filters">
          {/* D-627 거르기(상태 · 종류 · 순서)는 단추 하나 뒤로 — 처음엔 지금 보는 것만 한 줄 */}
          {/* D-692(토스처럼 ③) 거르기와 새로고침을 한 줄에 — 예전에는 [새로고침] 이 머리에서 따로 한 줄을 먹었다 */}
          <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(!filtersOpen)}
            data-testid="inbox-filters-toggle"
            className="tap t-sub inline-flex min-h-11 items-center gap-1.5 self-start rounded-(--radius-control) border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50"
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            {filters.find((f) => f.key === filter)?.label ?? '거르기'} {counts[filter]}
            <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${filtersOpen ? 'rotate-180' : ''}`} />
          </button>
          {/* 아이콘만 두면 무엇인지 모른다 — 글자 그대로 */}
          <button type="button" onClick={() => void load()} data-testid="inbox-refresh" className="tap t-sub inline-flex min-h-11 items-center gap-1.5 rounded-(--radius-control) px-3 font-medium text-slate-600 hover:bg-slate-100">
            <RefreshCw aria-hidden="true" className="size-4" />
            새로고침
          </button>
          </div>
          {filtersOpen && (
          <>
          <div className="flex flex-col gap-2 rounded-(--radius-panel) border border-slate-200 bg-white px-3 py-2.5 sm:px-4">
          {/* 한 줄로 유지하고 넘치면 옆으로 민다 — 두 줄이 되면 목록이 화면 밖으로 밀린다 */}
          {/* D-122: 오른쪽에 더 있으면 '›' */}
          <ScrollHintRow className="-mx-3 sm:mx-0" innerClassName="flex items-center gap-1.5 px-3 sm:flex-wrap sm:px-0" fade="from-white via-white/90" ariaLabel="상태별 보기">
            <span className="t-meta w-8 shrink-0 text-slate-500">상태</span>
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={`tap t-sub shrink-0 rounded-full border px-3.5 py-2 font-medium whitespace-nowrap ${
                  filter === f.key
                    ? 'border-brand-600 bg-brand-50 text-brand-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {f.label} <span className={counts[f.key] === 0 ? 'text-slate-400' : 'text-slate-500'}>{counts[f.key]}</span>
              </button>
            ))}
          </ScrollHintRow>

          {/* 종류가 두 가지 이상일 때만 — 한 가지뿐이면 고를 것이 없다 */}
          {typeChips.items.length >= 2 && (
            <div
              role="group"
              aria-label="종류별 보기"
              data-testid="inbox-type-filter"
              className="-mx-3 flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 px-3 pt-2 sm:mx-0 sm:flex-wrap sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <span className="t-meta w-8 shrink-0 text-slate-500">종류</span>
              {[{ key: 'all' as const, label: '전부', count: typeChips.total }, ...typeChips.items].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  aria-pressed={typeFilter === t.key}
                  onClick={() => setTypeFilter(t.key)}
                  className={`tap t-meta shrink-0 rounded-full border px-3 py-1.5 font-medium whitespace-nowrap ${
                    typeFilter === t.key
                      ? 'border-navy-800 bg-navy-800 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {t.label}{' '}
                  <span className={typeFilter === t.key ? 'text-white/70' : t.count === 0 ? 'text-slate-400' : 'text-slate-500'}>{t.count}</span>
                </button>
              ))}
            </div>
          )}
          </div>

          {/* D-111: 정렬 — 기본은 급한 것 · 새것 먼저, 켜면 오래 기다린 것 먼저 */}
          {!loading && visible.length > 1 && (
            <div className="-mt-1 flex items-center justify-end gap-1" role="group" aria-label="정렬">
              {[
                { on: false, label: '새것 먼저' },
                { on: true, label: '오래 기다린 것 먼저' },
              ].map((o) => (
                <button
                  key={o.label}
                  type="button"
                  aria-pressed={waitingFirst === o.on}
                  data-testid={o.on ? 'inbox-sort-waiting' : 'inbox-sort-new'}
                  onClick={() => setWaitingFirst(o.on)}
                  className={`tap t-meta rounded-full px-2.5 py-1 font-medium ${
                    waitingFirst === o.on ? 'bg-slate-200 text-slate-900' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
          </>
          )}

          {loading ? (
            <p className="py-8 text-center text-[0.9375rem] text-slate-500">불러오는 중…</p>
          ) : visible.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-(--radius-panel) border border-dashed border-slate-300 bg-white px-4 py-10 text-center">
              <Inbox aria-hidden="true" className="size-8 text-slate-300" />
              <p className="text-[1rem] font-semibold text-slate-700">{typeFilter !== 'all'
                  ? `${EVENT_TYPE_LABEL[typeFilter]} 중에 해당하는 것이 없습니다.`
                  : filter === 'open'
                    ? '새 고객 요청이 없습니다.'
                    : '해당하는 상담신청이 없습니다.'}</p>
              <p className="max-w-md text-[0.875rem] break-keep text-slate-500">
                고객이 {brand.customerPlatformLabel}에서 진단을 마치거나, 서비스를 주문하거나, 서류를 올리거나, 요청을 보내면 여기에 나타납니다.
              </p>
              {typeFilter !== 'all' && (
                <button type="button" onClick={() => setTypeFilter('all')} className="t-sub mt-1 font-medium text-brand-700 hover:underline">
                  모든 종류 보기
                </button>
              )}
              {isLocal && filter === 'open' && typeFilter === 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    const created = seedDemoEvents()
                    showToast(created.length ? `샘플 이벤트 ${created.length}건을 만들었습니다 (DEMO).` : '샘플 이벤트가 이미 있습니다.')
                    void load()
                  }}
                  className="tap t-sub mt-2 inline-flex h-11 items-center gap-1.5 rounded-(--radius-control) border border-dashed border-slate-300 bg-white px-4 font-medium text-slate-600 hover:bg-slate-50 sm:h-10"
                >
                  <Sparkles aria-hidden="true" className="size-4" /> 샘플 이벤트 만들기 (로컬 데모)
                </button>
              )}
            </div>
          ) : (
            // D-479 신청이 많이 쌓이면 처음 30건 · 아래로 내리면 이어서(보기 · 종류 · 순서를 바꾸면 처음부터)
            <GrowingList
              items={visible}
              resetKey={`${filter}|${typeFilter}|${waitingFirst}`}
              unit="건"
              className="flex flex-col gap-3"
              render={(e) => (
                <li key={e.id}>
                  <EventCard
                    collapsible
                    event={e}
                    clientName={e.operationsClientId ? (clientNames.get(e.operationsClientId) ?? null) : null}
                    clientTag={e.operationsClientId && consultantIds.has(e.operationsClientId) ? CLIENT_TYPE_LABEL.consultant : null}
                    onLink={() => setLinking({ event: e, tab: 'existing' })}
                    onCreateClient={() => setLinking({ event: e, tab: 'new' })}
                    onStatus={(status) => void setStatus(e, status)}
                    answer={answerFor(e)}
                  />
                </li>
              )}
            />
          )}
          </div>
        </ArrangeItem>
      </ArrangeArea>
      {linking && (
        <LinkCustomerModal
          event={linking.event}
          clients={clients}
          workspaceId={workspaceId}
          initialTab={linking.tab}
          onClose={() => setLinking(null)}
          onDone={(updated, link, created) => {
            setLinking(null)
            setEvents((list) => list.map((e) => (e.id === updated.id ? updated : e)))
            // D-122: 다음 걸음 — 미팅 준비(1차 = 크레탑 분석기)로 바로
            const cid = updated.operationsClientId
            // D-182: 새로 만들었으면 어디로 들어갔는지 말한다 — 컨설턴트 고객은 고객 관리 › 컨설턴트 고객으로 바로
            const made = created && !pilot ? clientTypeOf(created) : null
            const text = made
              ? `${created?.companyName} — ${CLIENT_TYPE_LABEL[made]}으로 등록하고 ${link ? '고객 계정까지 ' : ''}연결했습니다.`
              : link ? '업체와 고객 계정을 연결했습니다.' : '업체에 연결했습니다.'
            showToast(
              text,
              made === 'consultant'
                ? { label: '컨설턴트 고객 보기 →', onClick: () => navigate('/ops/clients?type=consultant') }
                : cid ? { label: '미팅 준비 →', onClick: () => navigate(`/sales/meeting?client=${cid}&round=1`) } : undefined,
            )
            void load()
          }}
        />
      )}
    </div>
  )
}

export function CustomerInboxPage() {
  return <WorkspaceScope>{(ctx) => <InboxContent workspaceId={ctx.workspaceId} />}</WorkspaceScope>
}
