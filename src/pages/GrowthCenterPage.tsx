/**
 * 중앙 성장관리 센터(G6-6) — 대표만(성장관리 권한 can_manage_growth_network · DB 가 판단).
 *
 * 첫 화면은 줄 넷(누르기 전 글자 적게): 공고 수집 · 승인 대기 · 연결된 AX · 통합 상담 — 누르면 다음 단계(?view=).
 *  - 공고 수집: 마지막 실행 · 공고 수 · 서버 준비(값 0) · [지금 새로 받기](서버 함수가 비밀값으로 · 3분 안 다시 누름 막힘)
 *  - 승인 대기: 자동 공개 규칙이 아닌 후보 — 고객에게 보일 제목 · 한 줄을 다듬어 [승인] · [반려]. 전문가 전용 · 보험은 승인 못 함(서버도 막음)
 *  - 연결된 AX: 업체마다 설치 · DEMO 가 기본 · 연결 토큰은 한 번만 보임(DB 에는 해시만) · 멈춤 · 다시 켜기 · 해제(두 번 확인)
 *  - 통합 상담: AX · 홈페이지에서 온 상담 — 단계 · 고객에게 보일 한 줄 · 내부 메모
 * 0037 전 · 되돌린 뒤 · 연습 모드는 '아직 꺼져 있어요' 한 줄. 팀장 · 구독 고객 · 대표가 팀장 화면을 보는 중에는 막힘.
 * 실제 고객사 연결 · 예약 수집을 켜는 것은 대표 승인 뒤(docs/GROWTH_MASTER_PLAN.md).
 */
import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Copy, RefreshCw } from 'lucide-react'
import { Line, List, More, Row } from './growthCenter/parts'
import { md, when } from './growthCenter/format'
import { ClientsView, GatesLine, MatchView, RereviewView } from './growthCenter/Phase2Views'
import { EngineView } from './growthCenter/EngineView'
import type { ClientOpsRecord } from '../types/clientOps'
import { AuthContext } from '../auth/authContext'
import { useCustomerViewAllowed } from './customerViewAccess'
import { ScreenTitle } from '../components/ui/primitives'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { TwoStepConfirm } from '../components/ui/TwoStepConfirm'
import { useToast } from '../components/ui/toastContext'
import { generateId } from '../storage/localStore'
import { localDateOf } from '../lib/appClock'
import { listClients } from '../services/clientOpsService'
import { CONSULT_TOPIC_LABEL } from '../services/growth/catalog'
import {
  COLLECT_STATUS_LABEL,
  CONSULT_STATUS_LABEL,
  INSTALL_STATUS_LABEL,
  PUBLICATION_LABEL,
  SCOPE_LABEL,
  collectNow,
  collectServerConfig,
  collectStatus,
  createInstallation,
  growthAccess,
  growthErrorText,
  isGrowthCoreOff,
  isGrowthLocal,
  isGrowthPhase2Off,
  issueLink,
  listConsultations,
  listClientItems,
  listInstallations,
  listPendingItems,
  listRereview,
  engineStatus,
  reviewItem,
  serviceLabel,
  setConsultStatus,
  setInstallStatus,
  topicsText,
  type CollectStatus,
  type Consultation,
  type ConsultStatus,
  type GrowthItemRow,
  type InstallScope,
  type Installation,
  type RereviewRow,
  type EngineStatus,
} from '../services/growthCenter'

type View = 'collect' | 'review' | 'ax' | 'consult' | 'match' | 'rereview' | 'clients' | 'engine'
const VIEWS: View[] = ['collect', 'review', 'ax', 'consult', 'match', 'rereview', 'clients', 'engine']
const VIEW_TITLE: Record<View, string> = {
  collect: '공고 수집',
  review: '승인 대기',
  ax: '연결된 AX',
  consult: '통합 상담',
  match: '공고로 추천 보내기',
  rereview: '다시 볼 항목',
  clients: '업체별 진행',
  engine: '후보 계산',
}
const ENGAGED_STATES = new Set(['interested', 'consult_requested'])
const PAGE = 5

interface Loaded {
  collect: CollectStatus | null
  server: { secret: boolean; bizinfoKey: boolean; cron: boolean } | null
  pending: GrowthItemRow[]
  installs: Installation[]
  consults: Consultation[]
  names: Map<string, string>
  clients: ClientOpsRecord[]
  /** 2단계(0038) — 없으면 null(새 줄 숨김) */
  phase2: { rereview: RereviewRow[]; engaged: number } | null
  /** 3단계(0039) 엔진 — 없으면 null(줄 숨김) */
  engine: EngineStatus | null
}

export function GrowthCenterPage() {
  const allowed = useCustomerViewAllowed()
  const auth = useContext(AuthContext)
  const ws = auth?.currentWorkspaceId ?? null
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const view = (VIEWS as string[]).includes(params.get('view') ?? '') ? (params.get('view') as View) : null
  const [state, setState] = useState<'loading' | 'yes' | 'no' | 'off' | 'local' | 'error'>('loading')
  const [data, setData] = useState<Loaded | null>(null)
  const [shown, setShown] = useState(PAGE)
  const [busy, setBusy] = useState(false)
  const [itemOpen, setItemOpen] = useState<GrowthItemRow | null>(null)
  const [installOpen, setInstallOpen] = useState<Installation | null>(null)
  const [newInstall, setNewInstall] = useState(false)
  const [consultOpen, setConsultOpen] = useState<Consultation | null>(null)

  const load = useCallback(async () => {
    if (isGrowthLocal()) {
      setState('local')
      return
    }
    if (!ws) return
    try {
      const access = await growthAccess()
      if (access !== 'yes') {
        setState(access)
        return
      }
      const [collect, server, pending, installs, consults, clients] = await Promise.all([
        collectStatus().catch(() => null),
        collectServerConfig(),
        listPendingItems(ws),
        listInstallations(ws),
        listConsultations(ws),
        listClients(ws).catch(() => []),
      ])
      // 2단계(0038) — 다시 볼 항목 · 고객 반응(관심 · 상담). 0038 전이면 새 줄만 숨긴다(1단계 화면은 그대로)
      const phase2 = await Promise.all([listRereview(ws), listClientItems(ws)])
        .then(([rereview, items]) => ({ rereview, engaged: items.filter((i) => ENGAGED_STATES.has(i.state)).length }))
        .catch((cause) => {
          if (isGrowthPhase2Off(cause)) return null
          throw cause
        })
      // 3단계(0039) — 엔진 상태. 0039 전이면 줄만 숨긴다
      const engine = phase2 ? await engineStatus(ws).catch(() => null) : null
      setData({ collect, server, pending, installs, consults, names: new Map(clients.map((c) => [c.id, c.companyName])), clients, phase2, engine })
      setState('yes')
    } catch (cause) {
      setState(isGrowthCoreOff(cause) ? 'off' : 'error')
    }
  }, [ws])

  useEffect(() => {
    if (allowed) void load()
  }, [allowed, load])
  useEffect(() => setShown(PAGE), [view])

  const go = (v: View | null) => {
    const next = new URLSearchParams(params)
    if (v) next.set('view', v)
    else next.delete('view')
    next.delete('notice')
    next.delete('client')
    setParams(next)
  }
  const name = (id: string) => data?.names.get(id) ?? '업체'

  if (!allowed) {
    return (
      <div className="mx-auto max-w-2xl" data-testid="growth-center-blocked">
        <ScreenTitle title="기업성장관리" />
        <p className="t-body mt-4 text-slate-700">대표님만 볼 수 있어요.</p>
      </div>
    )
  }

  const summary = data
    ? {
        collect: !data.collect ? '확인 못 함' : !data.collect.enabled ? '꺼짐' : data.collect.lastRun ? `${when(data.collect.lastRun.startedAt)} · ${COLLECT_STATUS_LABEL[data.collect.lastRun.status]}` : '아직 안 받음',
        pending: data.pending.length,
        installs: data.installs.filter((i) => i.status === 'active').length,
        consultsNew: data.consults.filter((c) => c.status === 'received').length,
      }
    : null

  const head = view ? (
    <div className="mb-3 flex items-center gap-1">
      <button type="button" onClick={() => go(null)} data-testid="gc-back" className="tap -ml-2 inline-flex h-10 items-center gap-0.5 rounded-(--radius-control) px-2 text-slate-700 hover:bg-slate-50">
        <ChevronLeft aria-hidden="true" className="size-5" />
        <span className="t-sub font-semibold">기업성장관리</span>
      </button>
    </div>
  ) : null

  return (
    <div className="mx-auto max-w-2xl" data-testid="growth-center" data-state={state} data-view={view ?? 'home'}>
      {head}
      <ScreenTitle title={view ? VIEW_TITLE[view] : '기업성장관리'} sub={view ? undefined : '공고 → 맞는 업체 → 고객 화면 · 상담'} />

      {state === 'loading' && <p className="t-sub mt-4 text-slate-600">불러오는 중…</p>}
      {(state === 'off' || state === 'local') && (
        <p className="t-body mt-4 break-keep text-slate-700" data-testid="gc-off">
          아직 꺼져 있어요 — 운영 DB 에 성장관리(0037)를 넣은 뒤 켜져요.
        </p>
      )}
      {state === 'no' && <p className="t-body mt-4 text-slate-700" data-testid="gc-no">성장관리 권한이 없어요.</p>}
      {state === 'error' && (
        <div className="mt-4 flex items-center gap-3" data-testid="gc-error">
          <p className="t-body text-slate-700">읽지 못했어요.</p>
          <Button onClick={() => void load()}>다시 읽기</Button>
        </div>
      )}

      {state === 'yes' && data && summary && !view && (
        <div className="mt-4">
          <List testId="gc-home">
            <Row label="공고 수집" value={summary.collect} onClick={() => go('collect')} testId="gc-row-collect" guide="fn-growth-collect" tone={summary.collect === '꺼짐' ? 'muted' : 'normal'} />
            {data.engine && (
              <Row
                label="후보 계산"
                value={data.engine.config.paused ? '멈춤' : data.engine.runs[0] ? `${md(data.engine.runs[0].startedAt.slice(0, 10))} 계산` : '아직 없음'}
                onClick={() => go('engine')}
                testId="gc-row-engine"
                guide="fn-growth-engine"
                tone={data.engine.config.paused ? 'alert' : 'normal'}
              />
            )}
            {data.phase2 && <Row label="공고로 추천 보내기" value={`열린 공고 ${data.collect?.open ?? 0}건`} onClick={() => go('match')} testId="gc-row-match" guide="fn-growth-match" />}
            <Row label="승인 대기" value={`${summary.pending}건`} onClick={() => go('review')} testId="gc-row-review" guide="fn-growth-review" tone={summary.pending > 0 ? 'alert' : 'normal'} />
            {data.phase2 && (
              <Row label="다시 볼 항목" value={`${data.phase2.rereview.length}건`} onClick={() => go('rereview')} testId="gc-row-rereview" guide="fn-growth-rereview" tone={data.phase2.rereview.length > 0 ? 'alert' : 'normal'} />
            )}
            {data.phase2 && (
              <Row label="업체별 진행" value={data.phase2.engaged > 0 ? `관심 ${data.phase2.engaged}건` : '보기'} onClick={() => go('clients')} testId="gc-row-clients" guide="fn-growth-clients" tone={data.phase2.engaged > 0 ? 'alert' : 'normal'} />
            )}
            <Row label="연결된 AX" value={`${summary.installs}곳`} onClick={() => go('ax')} testId="gc-row-ax" guide="fn-growth-ax" />
            <Row label="통합 상담" value={summary.consultsNew > 0 ? `새 ${summary.consultsNew}건` : `${data.consults.length}건`} onClick={() => go('consult')} testId="gc-row-consult" guide="fn-growth-consult" tone={summary.consultsNew > 0 ? 'alert' : 'normal'} />
          </List>
        </div>
      )}

      {state === 'yes' && data && view === 'collect' && (
        <CollectView
          data={data}
          busy={busy}
          onCollect={async () => {
            setBusy(true)
            const r = await collectNow(generateId())
            setBusy(false)
            // 첫 수집 확인: 기업마당이 알려 준 전체 건수와 받은 공고 수를 같이(쪽 나눔이 되는지)
            if (r.ok) showToast(`받았어요 — 새 공고 ${r.inserted}건 · 바뀐 공고 ${r.changed}건${r.reported ? ` · 전체 ${r.reported}건 중 ${r.distinct ?? 0}건` : ''}`)
            else
              showToast(
                r.reason === 'too_soon'
                  ? '방금 받았어요 — 3분 뒤 다시 눌러 주세요.'
                  : r.reason === 'locked'
                    ? '다른 수집이 도는 중이에요 — 조금 뒤 다시.'
                    : r.reason === 'off' || r.reason === 'not_installed'
                      ? '수집이 아직 꺼져 있어요(서버 준비 · DB 켜짐 필요).'
                      : '받지 못했어요 — 조금 뒤 다시 눌러 주세요.',
              )
            void load()
          }}
        />
      )}

      {state === 'yes' && data && view === 'review' && (
        <div className="mt-4">
          {data.pending.length === 0 ? (
            <p className="t-body text-slate-700" data-testid="gc-review-empty">승인 기다리는 것이 없어요.</p>
          ) : (
            <>
              <List testId="gc-review">
                {data.pending.slice(0, shown).map((it) => (
                  <li key={it.id}>
                    <button type="button" onClick={() => setItemOpen(it)} data-testid="gc-review-row" className="tap flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                      <span className="min-w-0 flex-1">
                        <span className="t-body block truncate font-semibold text-slate-900">{it.title}</span>
                        <span className="t-meta block truncate text-slate-600">
                          {name(it.clientId)} · {PUBLICATION_LABEL[it.publication]}
                        </span>
                      </span>
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                    </button>
                  </li>
                ))}
              </List>
              <More shown={shown} total={data.pending.length} onMore={() => setShown((n) => n + 20)} />
            </>
          )}
          {data.phase2 && <GatesLine />}
        </div>
      )}

      {state === 'yes' && data && ws && view === 'match' && data.phase2 && (
        <MatchView
          ws={ws}
          clients={data.clients}
          onPublished={(msg) => {
            showToast(msg)
            go('clients')
            void load()
          }}
        />
      )}
      {state === 'yes' && data && view === 'rereview' && data.phase2 && (
        <RereviewView
          rows={data.phase2.rereview}
          name={name}
          onChanged={(msg) => {
            showToast(msg)
            void load()
          }}
        />
      )}
      {state === 'yes' && data && ws && view === 'clients' && data.phase2 && <ClientsView ws={ws} clients={data.clients} name={name} />}
      {state === 'yes' && data && ws && view === 'engine' && data.engine && (
        <EngineView
          ws={ws}
          status={data.engine}
          name={name}
          onChanged={(msg) => {
            showToast(msg)
            void load()
          }}
        />
      )}

      {state === 'yes' && data && view === 'ax' && (
        <div className="mt-4">
          <div className="mb-3">
            <Button variant="primary" onClick={() => setNewInstall(true)} data-testid="gc-ax-new" data-guide="fn-growth-ax-new">
              새 연결
            </Button>
          </div>
          {data.installs.length === 0 ? (
            <p className="t-body text-slate-700" data-testid="gc-ax-empty">아직 연결된 AX 가 없어요.</p>
          ) : (
            <>
              <List testId="gc-ax">
                {data.installs.slice(0, shown).map((i) => (
                  <li key={i.id}>
                    <button type="button" onClick={() => setInstallOpen(i)} data-testid="gc-ax-row" data-status={i.status} className="tap flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                      <span className="min-w-0 flex-1">
                        <span className="t-body block truncate font-semibold text-slate-900">{i.label}</span>
                        <span className="t-meta block truncate text-slate-600">
                          {name(i.clientId)} · {i.env === 'DEMO' ? '연습(DEMO)' : '실제'}
                        </span>
                      </span>
                      <span className={`t-sub shrink-0 font-semibold ${i.status === 'active' ? 'text-success-700' : i.status === 'revoked' ? 'text-slate-500' : 'text-slate-700'}`}>{INSTALL_STATUS_LABEL[i.status]}</span>
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                    </button>
                  </li>
                ))}
              </List>
              <More shown={shown} total={data.installs.length} onMore={() => setShown((n) => n + 20)} />
            </>
          )}
        </div>
      )}

      {state === 'yes' && data && view === 'consult' && (
        <div className="mt-4">
          {data.consults.length === 0 ? (
            <p className="t-body text-slate-700" data-testid="gc-consult-empty">아직 들어온 상담이 없어요.</p>
          ) : (
            <>
              <List testId="gc-consult">
                {data.consults.slice(0, shown).map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setConsultOpen(c)} data-testid="gc-consult-row" data-status={c.status} className="tap flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                      <span className="min-w-0 flex-1">
                        <span className="t-body block truncate font-semibold text-slate-900">{topicsText(c.topics)}</span>
                        <span className="t-meta block truncate text-slate-600">
                          {name(c.clientId)} · {md(localDateOf(c.createdAt))}
                        </span>
                      </span>
                      <span className={`t-sub shrink-0 font-semibold ${c.status === 'received' ? 'text-danger-700' : 'text-slate-700'}`}>{CONSULT_STATUS_LABEL[c.status]}</span>
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                    </button>
                  </li>
                ))}
              </List>
              <More shown={shown} total={data.consults.length} onMore={() => setShown((n) => n + 20)} />
            </>
          )}
        </div>
      )}

      {itemOpen && (
        <ReviewModal
          item={itemOpen}
          company={name(itemOpen.clientId)}
          onClose={() => setItemOpen(null)}
          onDone={(msg) => {
            setItemOpen(null)
            showToast(msg)
            void load()
          }}
        />
      )}
      {installOpen && (
        <InstallModal
          inst={installOpen}
          company={name(installOpen.clientId)}
          onClose={() => setInstallOpen(null)}
          onChanged={(msg) => {
            setInstallOpen(null)
            showToast(msg)
            void load()
          }}
        />
      )}
      {newInstall && data && ws && (
        <NewInstallModal
          ws={ws}
          names={data.names}
          onClose={() => setNewInstall(false)}
          onCreated={() => {
            setNewInstall(false)
            showToast('설치를 만들었어요 — 눌러서 연결 토큰을 만드세요.')
            void load()
          }}
        />
      )}
      {consultOpen && (
        <ConsultModal
          c={consultOpen}
          company={name(consultOpen.clientId)}
          onClose={() => setConsultOpen(null)}
          onSaved={() => {
            setConsultOpen(null)
            showToast('저장했어요.')
            void load()
          }}
        />
      )}
    </div>
  )
}

/* ---------------- 공고 수집 ---------------- */
function CollectView({ data, busy, onCollect }: { data: Loaded; busy: boolean; onCollect: () => void }) {
  const c = data.collect
  const s = data.server
  const ready = !!c?.enabled && !!s?.secret && !!s?.bizinfoKey
  const yn = (v: boolean) => (v ? '있음' : '없음')
  return (
    <div className="mt-4" data-testid="gc-collect">
      <List>
        <Line label="자동 수집" value={c?.enabled ? '켜짐' : '꺼짐'} testId="gc-collect-enabled" />
        <Line label="마지막 실행" value={c?.lastRun ? `${when(c.lastRun.startedAt)} · ${COLLECT_STATUS_LABEL[c.lastRun.status]}` : '아직 없음'} testId="gc-collect-last" />
        <Line label="열린 공고 · 전체" value={c ? `${c.open} · ${c.total}건` : '—'} testId="gc-collect-count" />
        <Line label="오늘 새로 · 이번에 안 보임" value={c ? `${c.newToday} · ${c.missing}건` : '—'} />
        <Line label="서버 준비(비밀값 · 기업마당 키 · 예약)" value={s ? `${yn(s.secret)} · ${yn(s.bizinfoKey)} · ${yn(s.cron)}` : '확인 못 함'} testId="gc-collect-server" />
      </List>
      <div className="mt-4">
        <Button variant="primary" onClick={onCollect} disabled={busy || !ready} data-testid="gc-collect-now" data-guide="fn-growth-collect-now">
          <RefreshCw aria-hidden="true" className={`size-4 ${busy ? 'animate-spin' : ''}`} />
          {busy ? '받는 중…' : '지금 새로 받기'}
        </Button>
      </div>
      {!ready && (
        <p className="t-sub mt-2 break-keep text-slate-600" data-testid="gc-collect-why">
          켜려면 서버 비밀값 · 기업마당 키 · DB 켜짐이 모두 필요해요(대표님 승인 뒤).
        </p>
      )}
      <p className="t-meta mt-2 break-keep text-slate-500">한 번 수집에 안 보였다고 공고를 지우거나 닫지 않아요.</p>
    </div>
  )
}

/* ---------------- 승인 ---------------- */
function ReviewModal({ item, company, onClose, onDone }: { item: GrowthItemRow; company: string; onClose: () => void; onDone: (msg: string) => void }) {
  const [title, setTitle] = useState(item.title)
  const [reason, setReason] = useState(item.reason)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const expert = item.publication === 'EXPERT_ONLY' || item.serviceId === 'RISK08'
  const act = async (decision: 'approve' | 'reject') => {
    setBusy(true)
    setErr('')
    try {
      const r = await reviewItem(item.id, decision, title, reason)
      onDone(decision === 'approve' ? (r.visible ? '승인했어요 — 고객 화면에 보여요.' : '승인했어요.') : '반려했어요 — 고객에게 안 보여요.')
    } catch (cause) {
      setErr(growthErrorText(cause, '저장하지 못했어요 — 다시 눌러 주세요.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      title="승인 대기"
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => void act('reject')} disabled={busy} data-testid="gc-review-reject">
            반려
          </Button>
          <Button variant="primary" onClick={() => void act('approve')} disabled={busy || expert || !title.trim()} data-testid="gc-review-approve">
            승인
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="gc-review-modal">
        <p className="t-sub text-slate-600">
          {company} · {serviceLabel(item.serviceId)}
          {item.deadline ? ` · 마감 ${md(item.deadline)}` : ''}
        </p>
        <label className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-800">고객에게 보일 제목</span>
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} className="h-11 rounded-(--radius-control) border border-slate-300 px-3" data-testid="gc-review-title" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-800">고객에게 보일 한 줄</span>
          <textarea value={reason} maxLength={200} rows={2} onChange={(e) => setReason(e.target.value)} className="rounded-(--radius-control) border border-slate-300 px-3 py-2" data-testid="gc-review-reason" />
        </label>
        {item.internalNote && (
          <p className="t-sub break-keep text-slate-600">
            <span className="font-semibold">내부 메모(고객에게 안 보임)</span> · {item.internalNote}
          </p>
        )}
        {expert && <p className="t-sub break-keep text-danger-700" data-testid="gc-review-expert">전문가 전용 — 고객 화면에 올리지 않아요.</p>}
        {err && <p className="t-sub text-danger-700">{err}</p>}
      </div>
    </Modal>
  )
}

/* ---------------- AX 설치 ---------------- */
function InstallModal({ inst, company, onClose, onChanged }: { inst: Installation; company: string; onClose: () => void; onChanged: (msg: string) => void }) {
  const [link, setLink] = useState<{ token: string; expiresAt: string } | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setErr('')
    try {
      await fn()
    } catch (cause) {
      setErr(growthErrorText(cause, '하지 못했어요 — 다시 눌러 주세요.'))
    } finally {
      setBusy(false)
    }
  }
  const scopes = (xs: InstallScope[]) => (xs.length ? xs.map((x) => SCOPE_LABEL[x]).join(' · ') : '없음')
  return (
    <Modal open title={inst.label} onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="gc-ax-modal">
        <List>
          <Line label="업체" value={company} />
          <Line label="환경 · 상태" value={`${inst.env === 'DEMO' ? '연습(DEMO)' : '실제'} · ${INSTALL_STATUS_LABEL[inst.status]}`} />
          <Line label="허용 범위" value={scopes(inst.scopes)} />
          <Line label="대표님 동의 범위" value={scopes(inst.consentScopes)} />
          <Line label="연결한 때 · 마지막 접속" value={`${when(inst.linkedAt) || '—'} · ${when(inst.lastSeenAt) || '—'}`} />
        </List>
        {link && (
          <div className="rounded-(--radius-control) border border-slate-200 p-3" data-testid="gc-ax-link">
            <p className="t-sub font-semibold text-slate-900">연결 토큰 — 지금 한 번만 보여요</p>
            <code className="mt-1 block font-mono text-[0.8125rem] break-all text-slate-800" data-testid="gc-ax-link-token">
              {link.token}
            </code>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => void navigator.clipboard?.writeText(link.token)} data-testid="gc-ax-link-copy">
                <Copy aria-hidden="true" className="size-4" />
                복사
              </Button>
              <span className="t-meta text-slate-600">{when(link.expiresAt)} 까지 · 고객사 AX 서버에만 넣어요</span>
            </div>
          </div>
        )}
        {err && <p className="t-sub text-danger-700">{err}</p>}
        {inst.status !== 'revoked' && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={busy} onClick={() => void run(async () => setLink(await issueLink(inst.id, 30)))} data-testid="gc-ax-issue" data-guide="fn-growth-ax-link">
              {inst.linkedAt ? '다시 연결(키 바꾸기)' : '연결 토큰 만들기'}
            </Button>
            {inst.status === 'active' && (
              <Button disabled={busy} onClick={() =>
                  void run(async () => {
                    await setInstallStatus(inst.id, 'paused')
                    onChanged('멈췄어요 — 그 AX 는 지금부터 못 읽어요.')
                  })
                } data-testid="gc-ax-pause">
                멈추기
              </Button>
            )}
            {inst.status === 'paused' && (
              <Button disabled={busy} onClick={() =>
                  void run(async () => {
                    await setInstallStatus(inst.id, 'active')
                    onChanged('다시 켰어요.')
                  })
                } data-testid="gc-ax-resume">
                다시 켜기
              </Button>
            )}
            <TwoStepConfirm
              label="연결 해제"
              first="해제하면 그 AX 의 키가 모두 꺼지고 다시 켤 수 없어요. 해제할까요?"
              second="마지막 확인 — 연결을 해제할까요?"
              testId="gc-ax-revoke"
              onConfirm={() =>
                void run(async () => {
                  await setInstallStatus(inst.id, 'revoked', '대표 해제')
                  onChanged('해제했어요.')
                })
              }
            />
          </div>
        )}
      </div>
    </Modal>
  )
}

function NewInstallModal({ ws, names, onClose, onCreated }: { ws: string; names: Map<string, string>; onClose: () => void; onCreated: () => void }) {
  const clients = useMemo(() => [...names.entries()].sort((a, b) => a[1].localeCompare(b[1], 'ko')), [names])
  const [clientId, setClientId] = useState('')
  const [label, setLabel] = useState('')
  const [env, setEnv] = useState<'DEMO' | 'LIVE'>('DEMO')
  const [consult, setConsult] = useState(true)
  const [url, setUrl] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [key] = useState(() => generateId())
  const urlBad = url.trim() !== '' && !/^https:\/\/[^\s<>"]+$/i.test(url.trim())
  const submit = async () => {
    setBusy(true)
    setErr('')
    try {
      await createInstallation(ws, { clientId, label: label.trim(), env, scopes: consult ? ['growth_items', 'consultations'] : ['growth_items'], deployUrl: url, requestKey: key })
      onCreated()
    } catch (cause) {
      setErr(growthErrorText(cause, '만들지 못했어요 — 다시 눌러 주세요.'))
    } finally {
      setBusy(false)
    }
  }
  const seg = (on: boolean) => `tap h-10 flex-1 rounded-(--radius-control) px-3 t-sub font-semibold ${on ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`
  return (
    <Modal
      open
      title="새 연결"
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => void submit()} disabled={busy || !clientId || !label.trim() || urlBad} data-testid="gc-ax-create">
            만들기
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="gc-ax-new-modal">
        <label className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-800">업체</span>
          <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="h-11 rounded-(--radius-control) border border-slate-300 px-3" data-testid="gc-ax-client">
            <option value="">업체 고르기</option>
            {clients.map(([id, n]) => (
              <option key={id} value={id}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-800">이름표</span>
          <input value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} placeholder="예: 생산관리 AX" className="h-11 rounded-(--radius-control) border border-slate-300 px-3" data-testid="gc-ax-label" />
        </label>
        <div className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-800">환경</span>
          <div className="flex gap-1 rounded-(--radius-control) bg-slate-100 p-1" role="radiogroup">
            <button type="button" role="radio" aria-checked={env === 'DEMO'} className={seg(env === 'DEMO')} onClick={() => setEnv('DEMO')} data-testid="gc-ax-env-demo">
              연습(DEMO)
            </button>
            <button type="button" role="radio" aria-checked={env === 'LIVE'} className={seg(env === 'LIVE')} onClick={() => setEnv('LIVE')} data-testid="gc-ax-env-live">
              실제
            </button>
          </div>
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={consult} onChange={(e) => setConsult(e.target.checked)} className="size-4" data-testid="gc-ax-scope-consult" />
          <span className="t-sub text-slate-800">상담 요청도 받기(성장 항목은 늘 포함)</span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-800">배포 주소(선택 · https)</span>
          <input value={url} maxLength={300} onChange={(e) => setUrl(e.target.value)} placeholder="https://" className="h-11 rounded-(--radius-control) border border-slate-300 px-3" data-testid="gc-ax-url" />
          {urlBad && <span className="t-meta text-danger-700">https:// 로 시작해야 해요.</span>}
        </label>
        <p className="t-meta break-keep text-slate-600">회사 이름 · 주소가 같다고 저절로 잇지 않아요 — 대표님 동의(연결 토큰)로만 켜져요. 실제(LIVE) 연결은 대표님 승인 뒤에.</p>
        {err && <p className="t-sub text-danger-700">{err}</p>}
      </div>
    </Modal>
  )
}

/* ---------------- 상담 ---------------- */
const CONSULT_STEPS: ConsultStatus[] = ['received', 'acknowledged', 'docs_requested', 'scheduled', 'reviewed', 'follow_up', 'closed', 'withdrawn']

function ConsultModal({ c, company, onClose, onSaved }: { c: Consultation; company: string; onClose: () => void; onSaved: () => void }) {
  const [status, setStatus] = useState<ConsultStatus>(c.status)
  const [pub, setPub] = useState(c.publicNote)
  const [internal, setInternal] = useState(c.internalNote)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    setErr('')
    try {
      await setConsultStatus(c.id, status, pub, internal)
      onSaved()
    } catch (cause) {
      setErr(growthErrorText(cause, '저장하지 못했어요 — 다시 눌러 주세요.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      title="통합 상담"
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => void save()} disabled={busy} data-testid="gc-consult-save">
            저장
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="gc-consult-modal">
        <p className="t-sub text-slate-600">
          {company} · {c.topics.map((t) => CONSULT_TOPIC_LABEL[t] ?? t).join(' · ')}
          {c.requesterLabel ? ` · ${c.requesterLabel}` : ''}
        </p>
        {c.message && <p className="t-body break-keep whitespace-pre-wrap text-slate-900">{c.message}</p>}
        <label className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-800">단계</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as ConsultStatus)} className="h-11 rounded-(--radius-control) border border-slate-300 px-3" data-testid="gc-consult-status">
            {CONSULT_STEPS.map((s) => (
              <option key={s} value={s}>
                {CONSULT_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-800">고객에게 보일 한 줄</span>
          <textarea value={pub} maxLength={500} rows={2} onChange={(e) => setPub(e.target.value)} className="rounded-(--radius-control) border border-slate-300 px-3 py-2" data-testid="gc-consult-public" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-800">내부 메모(고객에게 안 보임)</span>
          <textarea value={internal} maxLength={2000} rows={2} onChange={(e) => setInternal(e.target.value)} className="rounded-(--radius-control) border border-slate-300 px-3 py-2" data-testid="gc-consult-internal" />
        </label>
        {err && <p className="t-sub text-danger-700">{err}</p>}
      </div>
    </Modal>
  )
}
