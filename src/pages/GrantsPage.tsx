/**
 * 지원사업 알림 (D-141) — 토스 · 카카오톡의 '마감 임박 정부지원금' 처럼 보이되, 우리 업체 조건에 맞춘다.
 *
 *  공고별: 지역 · 갈래 칩 → 마감 급한 순 목록 → 공고마다 '맞는 업체 N곳(계약 고객 · 잠재고객)'
 *          → 공고를 누르면 맞는 업체 · 이유 · [카톡 문구 복사] · [고객 화면에 올리기]
 *  업체별: 업체마다 맞는 공고 수 · 이번 주 마감 → 누르면 그 업체에 맞는 공고 전부 · 한 통 문구 · 찾기 링크
 *
 * 영업: 잠재고객에게 "대표님 회사 조건으로 지금 신청 가능한 사업 N건" — 연락할 이유가 된다.
 * 가망고객 스스로: 찾기 링크(/grants/find) — 로그인 없이 자기 조건으로 보고 알림을 신청한다.
 */
import { errorText } from '../lib/errorText'
import { AiAssist } from '../components/ai/AiAssist'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BellRing, Link2, Plus, Search, Users } from 'lucide-react'
import { WorkspaceScope } from '../components/workspace/WorkspaceScope'
import { useToast } from '../components/ui/toastContext'
import { Button } from '../components/ui/Button'
import { Blank, BottomSheet, ScreenTitle } from '../components/ui/primitives'
import { ArrangeArea, ArrangeItem } from '../components/ui/arrange'
import { AddNoticeSheet, CategoryChips, NoticeRow, type ChallengeControl } from '../components/grants/GrantParts'
import { ClientGrantPanel, NoticeSheet } from '../components/grants/GrantSheets'
import { useGrantActions, useGrantDigest, type DigestControl, useGrantData } from '../components/grants/useGrants'
import { GrantFeedBar } from '../components/grants/GrantFeedBar'
import { isFeedNotice } from '../services/grants/grantFeed'
import { listClients, saveClient } from '../services/clientOpsService'
import { applicationBoard, applicationFor, applyReadiness, withGrantApplication, withGrantChallenge, withoutGrantChallenge } from '../services/grants/grantApply'
import { ApplyBoardView } from '../components/grants/ApplyBoardView'
import { localDateOf, todayLocalDate } from '../lib/appClock'
import type { ClientOpsRecord } from '../types/clientOps'
import { SIDO_LIST, deadlineOf, deadlineRank, inRegion, targetsSomeone, type GrantCategory, type GrantMatch, type GrantNotice } from '../services/grants/grantMatch'
import { exampleNotices } from '../services/grants/grantExamples'
import { addNotices, removeNotice, saveNotice, sentAt } from '../services/grants/grantStore'
import { digestSummary, sentIndexOf } from '../services/grants/grantDigest'
import { CLIENT_KIND_LABEL, clientsForNotice, fitSummary, grantClients, grantIndex, reachOf, type GrantClient, type NoticeInput } from '../services/grants/grantView'
import { profileLine } from '../services/grants/grantProfile'
import { factsOf, judgeGrant, loadGrantFilter, saveGrantFilter, type GrantFilterSettings } from '../services/grants/grantFilter'
import { GrantFilterSheet, GrantFunnel } from '../components/grants/GrantFilterPanel'
import { SeasonForClient, SeasonLine, SeasonSheet } from '../components/grants/SeasonGrants'
import { seasonNotices, seasonReach } from '../services/grants/season'
import { useCustomerAudience } from '../config/customerAudience'

type View = 'notices' | 'clients' | 'applying'

/** 한 번에 보여 줄 공고 수 — 1,000건도 화면이 무겁지 않게 '더 보기' 로 이어 본다 */
/** 처음에 보여 줄 공고 수 — 휴대폰은 20개(D-166: 50개가 한꺼번에 펼쳐져 화면이 13,000px 이었다) */
const PAGE = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 639px)').matches ? 20 : 50

function GrantsContent({ workspaceId }: { workspaceId: string | null }) {
  const today = todayLocalDate()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [params, setParams] = useSearchParams()
  const { notices, setNotices, sent, setSent, linkOf, loaded, error, reload, feed } = useGrantData(workspaceId)
  const actions = useGrantActions({ workspaceId, setSent, linkOf, toast: showToast })
  // D-1092 미리 준비할 사업 — 공고가 아직 없는(또는 접수 전인) 2027년 사업. 공고 목록 · 개수와 섞지 않는다
  const customer = useCustomerAudience()
  const season = useMemo(() => (customer ? [] : seasonNotices(notices, today)), [customer, notices, today])
  const named = useMemo(() => [...notices, ...season], [notices, season])
  const [seasonOpen, setSeasonOpen] = useState(() => params.get('season') === '1')
  // D-623 골라서 보내기 — 업체마다 알린 기록을 한 번만 묶어 둔다(업체별 목록 · 업체 창이 같이 쓴다)
  const digestOf = useGrantDigest({ sent, notices: named, actions })
  const sentIdx = useMemo(() => sentIndexOf(sent), [sent])
  const [onlyDue, setOnlyDue] = useState(false)
  const [records, setRecords] = useState<ClientOpsRecord[]>([])
  const [loadError, setLoadError] = useState('')
  useEffect(() => {
    let alive = true
    setLoadError('')
    listClients(workspaceId)
      .then((list) => alive && setRecords(list))
      .catch((cause) => alive && setLoadError(cause instanceof Error ? cause.message : '업체를 불러오지 못했습니다.'))
    return () => {
      alive = false
    }
  }, [workspaceId])

  // D-151: 공고 → 이 업체로 신청 준비(업체의 자금 · 지원사업 신청 건). 저장 직전에 업체를 다시 읽어 다른 화면에서 고친 것을 덮지 않는다
  const [applying, setApplying] = useState('')
  const applyFor = async (notice: GrantNotice, record: ClientOpsRecord) => {
    if (applying) return
    setApplying(record.id)
    try {
      const fresh = (await listClients(workspaceId)).find((r) => r.id === record.id) ?? record
      const out = withGrantApplication(fresh, notice)
      const saved = out.record === fresh ? fresh : await saveClient(out.record)
      setRecords((prev) => prev.map((r) => (r.id === saved.id ? saved : r)))
      const app = applicationFor(saved, notice) ?? out.app
      const rd = applyReadiness(saved, app, today)
      showToast(
        out.created
          ? `${saved.companyName} — 신청 준비를 시작했어요 · 서류 ${rd.ready}/${rd.total}`
          : `${saved.companyName} — 이미 신청 준비 중이에요 · 서류 ${rd.ready}/${rd.total}`,
      )
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '저장하지 못했습니다. 다시 눌러 주세요.')
    } finally {
      setApplying('')
    }
  }

  // D-156: '도전해 볼 만함' 체크 · 풀기 — 체크한 공고만 마감이 일정 · 오늘에 뜬다. 신청 준비와 같이 저장 직전에 업체를 다시 읽는다
  const [challenging, setChallenging] = useState(false)
  const challengeFor = async (notice: GrantNotice, record: ClientOpsRecord) => {
    if (challenging) return
    setChallenging(true)
    try {
      const fresh = (await listClients(workspaceId)).find((r) => r.id === record.id) ?? record
      const on = applicationFor(fresh, notice)
      const next = on ? withoutGrantChallenge(fresh, notice) : withGrantChallenge(fresh, notice).record
      if (next === fresh) {
        showToast(`${fresh.companyName} — 이미 신청 준비 중이라 신청 탭에서 고쳐 주세요`)
        return
      }
      const saved = await saveClient(next)
      setRecords((prev) => prev.map((r) => (r.id === saved.id ? saved : r)))
      showToast(on ? `${saved.companyName} — 도전 체크를 풀었습니다` : `${saved.companyName} — 도전 체크 · 마감을 일정 · 오늘에 띄웁니다`)
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '저장하지 못했습니다. 다시 눌러 주세요.')
    } finally {
      setChallenging(false)
    }
  }

  // D-152: 신청 진행 — 준비 · 접수 · 성공보수 안 건 선정 수
  const applyingCount = useMemo(() => {
    const b = applicationBoard(records, today)
    return b.preparing.length + b.waiting.length + b.feeMissing
  }, [records, today])
  const view: View = params.get('view') === 'clients' ? 'clients' : params.get('view') === 'applying' ? 'applying' : 'notices'
  const region = SIDO_LIST.includes(params.get('r') ?? '') ? (params.get('r') as string) : ''
  const [category, setCategory] = useState<GrantCategory | 'all'>('all')
  const [onlyReach, setOnlyReach] = useState(false)
  // D-168: 2차(금액) · 3차(선정 규모 · 행사 · 마감 여유) 거르기 — 기준은 쓰는 사람 브라우저에 기억
  const filterScope = workspaceId ?? 'local'
  const [filter, setFilterState] = useState<GrantFilterSettings>(() => loadGrantFilter(filterScope))
  useEffect(() => setFilterState(loadGrantFilter(filterScope)), [filterScope])
  const setFilter = (v: GrantFilterSettings) => {
    setFilterState(v)
    saveGrantFilter(filterScope, v)
  }
  const [filterOpen, setFilterOpen] = useState(false)
  const [showHidden, setShowHidden] = useState(false)
  const [kindFilter, setKindFilter] = useState<'all' | 'contract' | 'prospect'>('all')
  const [showClosed, setShowClosed] = useState(false)
  const [query, setQuery] = useState('')
  const [paging, setPaging] = useState({ key: '', n: PAGE })
  const [openId, setOpenId] = useState(() => params.get('open') ?? '')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<GrantNotice | null>(null)
  const clientId = params.get('client') ?? ''

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next, { replace: true })
  }

  const clients = useMemo(() => grantClients(records, today), [records, today])
  // 업체 × 공고는 한 번만 계산한다(오늘 · 업체 상세 · 고객 관리가 같은 결과를 다시 쓴다)
  const index = useMemo(() => grantIndex(notices, clients, today), [notices, clients, today])
  const reach = index.byNotice
  const seasonHits = useMemo(() => seasonReach(clients, season, today), [clients, season, today])
  const seasonClients = useMemo(() => new Set([...seasonHits.values()].flat().map((x) => x.client.record.id)).size, [seasonHits])
  const assistBuild = useCallback(async () => (await import('../services/aiAssist/builders')).grantsBundle({ today, notices, clients, index, records }), [today, notices, clients, index, records])

  const regional = useMemo(() => notices.filter((n) => inRegion(n, region, '')), [notices, region])
  const open = useMemo(() => regional.filter((n) => deadlineOf(n, today).state !== 'closed'), [regional, today])
  const closed = useMemo(() => regional.filter((n) => deadlineOf(n, today).state === 'closed'), [regional, today])
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const n of open) c[n.category] = (c[n.category] ?? 0) + 1
    return c
  }, [open])
  // 공고 글에서 읽은 금액 · 선정 규모 · 행사 낱말(공고가 바뀔 때만 다시 읽는다)
  const facts = useMemo(() => new Map(notices.map((n) => [n.id, factsOf(n)])), [notices])
  const verdicts = useMemo(() => new Map(notices.map((n) => [n.id, judgeGrant(n, facts.get(n.id) ?? factsOf(n), filter, today)])), [notices, facts, filter, today])
  const funnel = useMemo(() => {
    const base = open
      .filter((n) => category === 'all' || n.category === category)
      .filter((n) => !query.trim() || `${n.title} ${n.agency} ${n.operator} ${n.target}`.toLowerCase().includes(query.trim().toLowerCase()))
    const s1 = onlyReach ? base.filter((n) => reachOf(reach.get(n.id) ?? []).fit > 0) : base
    const s2 = s1.filter((n) => verdicts.get(n.id)?.stage !== 2)
    const s3 = s2.filter((n) => verdicts.get(n.id)?.pass !== false)
    return { base, s1, s2, s3 }
  }, [open, category, query, onlyReach, reach, verdicts])
  const listed = useMemo(
    () =>
      (showHidden ? funnel.s1 : funnel.s3)
        .map((n) => ({ n, d: deadlineOf(n, today) }))
        .sort((a, b) => deadlineRank(a.d) - deadlineRank(b.d) || a.n.title.localeCompare(b.n.title, 'ko', { numeric: true }))
        .map((x) => x.n),
    [funnel, showHidden, today],
  )
  const urgent = open.filter((n) => deadlineOf(n, today).urgent).length
  // 거르기를 바꾸면 처음 50개부터 다시
  const pageKey = `${category}|${onlyReach}|${region}|${query}|${JSON.stringify(filter)}|${showHidden}`
  const limit = paging.key === pageKey ? paging.n : PAGE

  const byClient = useMemo(
    () =>
      clients
        .map((c) => ({ c, ms: (index.byClient.get(c.record.id) ?? []).filter((m) => verdicts.get(m.notice.id)?.pass !== false) }))
        .filter((x) => kindFilter === 'all' || x.c.kind === kindFilter)
        .map((x) => ({ ...x, sum: fitSummary(x.ms), dg: digestSummary(x.ms, sentIdx, x.c.record.id) }))
        .sort((a, b) => b.sum.fit - a.sum.fit || b.sum.check - a.sum.check || a.c.record.companyName.localeCompare(b.c.record.companyName)),
    [clients, index, kindFilter, verdicts, sentIdx],
  )
  // D-623 '보낼 곳만' — 새로 올라온 맞는 공고가 있는 업체(한 번도 안 알린 곳 포함) · 마감 급한 것이 많은 곳 먼저
  const dueCount = useMemo(() => byClient.filter((x) => x.dg.due).length, [byClient])
  const clientRows = useMemo(
    () => (onlyDue ? byClient.filter((x) => x.dg.due).sort((a, b) => b.dg.urgentFresh - a.dg.urgentFresh || b.dg.fresh - a.dg.fresh || a.c.record.companyName.localeCompare(b.c.record.companyName)) : byClient),
    [byClient, onlyDue],
  )

  const saveOne = async (v: NoticeInput, id?: string) => {
    const saved = await saveNotice(workspaceId, { ...v, id, ...(editing ? { createdAt: editing.createdAt } : {}) })
    setNotices((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)])
    showToast(id ? '공고를 고쳤습니다' : `공고를 넣었습니다 — 맞는 업체 ${reachOf(clientsForNotice(saved, clients, today)).fit}곳`)
    setAdding(false)
    setEditing(null)
  }
  const saveMany = async (list: NoticeInput[]) => {
    const r = await addNotices(workspaceId, list, notices)
    await reload()
    showToast(`공고 ${r.added}개를 넣었습니다${r.skipped ? ` · 이미 있는 ${r.skipped}개 건너뜀` : ''}`)
    setAdding(false)
  }
  const addExamples = async () => {
    try {
      const r = await addNotices(workspaceId, exampleNotices(today), notices)
      await reload()
      showToast(`예시 공고 ${r.added}개를 넣었습니다 — 실제 공고를 넣으면 지워 주세요`)
    } catch (e) {
      showToast(errorText(e, '예시 공고를 넣지 못했어요 — 잠시 뒤 다시 눌러 주세요'))
    }
  }

  const current = notices.find((n) => n.id === openId) ?? season.find((n) => n.id === openId) ?? null
  const currentClient = clients.find((c) => c.record.id === clientId) ?? null
  const sentForClient = useCallback((cid: string) => (nid: string) => sentAt(sent, cid, nid), [sent])

  return (
    <div className="flex flex-col gap-5">
      <ScreenTitle
        title="지원사업 알림"
        sub={`공고 ${notices.length.toLocaleString()}개 · 접수 중 ${open.length.toLocaleString()}개 · 7일 안에 마감 ${urgent}개`}
        actions={
          <>
            {/* NX-4 공고는 매일 저절로 받아진다 — 주 단추는 '맞는 업체 보기', [공고 넣기](손으로)는 옆에 그대로 */}
            {/* D-702 공고가 아직 없으면 진한 단추는 빈 칸의 [공고 넣기] 하나 — 맞는 업체 보기는 흰 단추로 */}
            {view !== 'clients' && (
              <Button variant={notices.length > 0 ? 'primary' : 'secondary'} onClick={() => setParam('view', 'clients')} data-testid="grant-fit-open">
                <Users aria-hidden="true" className="size-4" /> 맞는 업체 보기
              </Button>
            )}
            <Button variant={view === 'clients' ? 'primary' : 'secondary'} onClick={() => setAdding(true)} data-testid="grant-add-open">
              <Plus aria-hidden="true" className="size-4" /> 공고 넣기
            </Button>
            {actions.copyLink && (
              // D-697 주 단추 하나 · 보조 하나 — 셋째(찾기 링크)는 글자 단추로 조용하게
              <Button variant="ghost" onClick={() => void actions.copyLink?.(null)} data-testid="grant-finder-link">
                <Link2 aria-hidden="true" className="size-4" /> 가망고객용 찾기 링크
              </Button>
            )}
          </>
        }
      />
      {(error || loadError) && (
        <p role="alert" className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 text-danger-700">
          {error || loadError}
        </p>
      )}

      {/* D-287 화면 꾸미기 — 칸 순서 · 오늘만 숨기기 · 계속 숨기기(경로 줄 [화면 꾸미기]) */}
      <ArrangeArea page="grants" title="지원사업 알림" className="flex flex-col gap-5">
        <ArrangeItem id="assist" label="AI 도우미" hint="맞는 공고 TOP5 · 업체별 · 직접 묻기">
          {/* D-239: 지원사업 AI 도우미 — 맞는 공고 TOP5 · 업체별 도전할 공고 · 마감 임박 */}
          {notices.length > 0 && <AiAssist page="grants" title="지원사업 알림" presets={['grants.best', 'grants.client', 'grants.soon']} build={assistBuild} />}
        </ArrangeItem>
        <ArrangeItem id="feed" label="기업마당 공고 받아오기" hint="새 공고 받기 · 마지막 받은 때">
          <GrantFeedBar feed={feed} onRefresh={() => void feed.refresh()} />
        </ArrangeItem>
        <ArrangeItem id="season" label="미리 준비할 사업" hint="곧 열리는 2027년 사업">
          <SeasonLine count={season.length} clients={seasonClients} onOpen={() => setSeasonOpen(true)} />
        </ArrangeItem>
        <ArrangeItem id="main" label="공고 · 업체 · 신청 진행" hint="탭과 목록">
          {/* D-697 토스처럼 — 회색 판 안의 흰 칸(고른 탭) 대신 글자 탭 + 밑줄(업체 상세 · 영업 관리 탭과 같은 모양) */}
          <div role="tablist" className="flex max-w-md border-b border-slate-200">
            {(
              [
                ['notices', '공고별'],
                ['clients', '업체별'],
                ['applying', applyingCount ? `신청 진행 ${applyingCount}` : '신청 진행'],
              ] as [View, string][]
            ).map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={view === k} data-testid={`grant-view-${k}`} onClick={() => setParam('view', k === 'notices' ? '' : k)} className={`tap t-body -mb-px flex-1 border-b-2 px-3 py-2 font-semibold whitespace-nowrap ${view === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                {l}
              </button>
            ))}
          </div>

          {view === 'applying' && <ApplyBoardView records={records} today={today} />}

          {view === 'notices' && (
            <>
              {/* D-702 토스처럼 — 지역 제목 · 갈래 칩 · 찾기는 판 없이 탭 바로 아래에(탭 밑줄 + 테두리 판이 겹쳐 상자 안 상자처럼 보였다) */}
              <section className="flex flex-col gap-3 pt-3 pb-2" aria-label="지역 · 갈래">
                <h2 className="t-section break-keep text-slate-900" data-testid="grant-hero">
                  <label className="inline-flex items-center">
                    <span className="sr-only">지역</span>
                    <select value={region} onChange={(e) => setParam('r', e.target.value)} data-testid="grant-region" className="tap mr-1 rounded-(--radius-control) border-0 bg-transparent p-0 pr-1 font-bold text-brand-700 focus:outline-none">
                      <option value="">전국</option>
                      {SIDO_LIST.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                  에서 접수 중인 지원사업 <span className="text-brand-700">{open.length}개</span>
                </h2>
                <CategoryChips value={category} counts={counts} onChange={setCategory} />
                <label className="relative flex max-w-md items-center">
                  <span className="sr-only">공고 찾기</span>
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3 size-4 text-slate-400" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="공고 이름 · 기관으로 찾기"
                    data-testid="grant-search"
                    className="t-body w-full rounded-(--radius-control) border border-slate-300 bg-white py-2.5 pr-3 pl-9 focus:border-brand-500 focus:outline-none"
                  />
                </label>
              </section>
              {open.length > 0 && (
                <GrantFunnel
                  counts={{ base: funnel.base.length, stage1: onlyReach ? funnel.s1.length : null, stage2: funnel.s2.length, stage3: funnel.s3.length }}
                  settings={filter}
                  onlyReach={onlyReach}
                  onToggleReach={setOnlyReach}
                  onOpenSettings={() => setFilterOpen(true)}
                  showHidden={showHidden}
                  onToggleHidden={() => setShowHidden((v) => !v)}
                />
              )}

              {loaded && notices.length === 0 ? (
                // D-627 글자 수 한도 — 빈 칸은 한 줄. 무엇을 해 주는지는 마우스를 올리면(title) · 단추 둘이 같은 말
                <div title="기업마당 공고 글을 붙여 넣으면 우리 업체 중 맞는 곳을 바로 찾아 드립니다.">
                <Blank
                  icon={<BellRing className="size-8" />}
                  title="아직 넣은 공고가 없어요."
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button variant="primary" onClick={() => setAdding(true)}>
                        공고 넣기
                      </Button>
                      <Button variant="secondary" onClick={() => void addExamples()} data-testid="grant-examples">
                        예시 공고 6개 넣어 보기
                      </Button>
                    </div>
                  }
                />
                </div>
              ) : listed.length === 0 ? (
                <Blank title={open.length === 0 ? '접수 중인 공고가 없습니다.' : '이 조건에 맞는 공고가 없습니다.'} />
              ) : (
                <ul className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="grant-list">
                  {listed.slice(0, limit).map((n) => {
                    const r = reachOf(reach.get(n.id) ?? [])
                    return (
                      <NoticeRow
                        key={n.id}
                        notice={n}
                        today={today}
                        onOpen={() => setOpenId(n.id)}
                        facts={facts.get(n.id)}
                        verdict={verdicts.get(n.id)}
                        extra={
                          <span className="t-sub flex flex-wrap gap-x-2" data-testid="grant-reach">
                            {r.fit > 0 ? (
                              <span className="rounded-full bg-success-50 px-2 font-semibold text-success-700">
                                맞는 업체 {r.fit}곳{r.contract && r.prospect ? ` (계약 ${r.contract} · 잠재 ${r.prospect})` : r.prospect ? ' (잠재고객)' : ''}
                              </span>
                            ) : r.check === 0 && !targetsSomeone(n.rules) ? (
                              <span className="text-brand-700">전국 공통 · 누구나</span>
                            ) : (
                              <span className="text-slate-400">맞는 업체 없음</span>
                            )}
                            {r.check > 0 && <span className="text-warning-800">확인 필요 {r.check}곳</span>}
                          </span>
                        }
                      />
                    )
                  })}
                </ul>
              )}
              {listed.length > limit && (
                <Button variant="secondary" onClick={() => setPaging({ key: pageKey, n: limit + PAGE * 2 })} data-testid="grant-more" className="self-center">
                  더 보기 (남은 {(listed.length - limit).toLocaleString()}개)
                </Button>
              )}

              {closed.length > 0 && (
                <div>
                  <button type="button" onClick={() => setShowClosed((v) => !v)} className="tap t-sub font-semibold text-slate-500 hover:text-slate-700" aria-expanded={showClosed}>
                    마감된 공고 {closed.length}개 {showClosed ? '접기' : '보기'}
                  </button>
                  {showClosed && (
                    <ul className="mt-2 flex flex-col divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white opacity-80">
                      {closed.map((n) => (
                        <NoticeRow key={n.id} notice={n} today={today} onOpen={() => setOpenId(n.id)} />
                      ))}
                    </ul>
                  )}
                </div>
              )}
              {notices.length > 0 && notices.every((n) => n.source === 'example') && (
                <p className="t-sub text-slate-500">지금은 예시 공고뿐입니다. 실제 공고를 넣으면 예시는 공고를 눌러 지울 수 있어요.</p>
              )}
            </>
          )}

          {view === 'clients' && (
            <section className="flex flex-col gap-3" aria-label="업체별">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['all', '전체'],
                    ['contract', '계약 고객'],
                    ['prospect', '잠재고객'],
                  ] as ['all' | 'contract' | 'prospect', string][]
                ).map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={kindFilter === k} onClick={() => setKindFilter(k)} data-testid={`grant-kind-filter-${k}`} className={`tap t-sub rounded-full border px-3 py-1.5 font-semibold ${kindFilter === k ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
                    {l}
                  </button>
                ))}
                <button type="button" aria-pressed={onlyDue} onClick={() => setOnlyDue((v) => !v)} data-testid="grant-due-filter" data-guide="fn-grant-due" className={`tap t-sub rounded-full border px-3 py-1.5 font-semibold ${onlyDue ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
                  보낼 곳만 {dueCount}
                </button>
              </div>
              {clientRows.length === 0 ? (
                <Blank title={onlyDue ? '지금 새로 알릴 공고가 있는 업체가 없어요 — 다 알렸거나, 새로 올라온 맞는 공고가 없습니다.' : '업체가 없습니다.'} />
              ) : (
                <ul className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="grant-client-list">
                  {clientRows.map(({ c, sum, dg }) => {
                    const fit = sum.fit
                    // D-156: '7일 안 마감' 을 자동으로 세지 않는다 — 대표가 도전 체크한 공고 수만
                    const picked = c.record.fundingApplications.filter((a) => a.noticeId && a.status === 'watching').length
                    const last = localDateOf(sent.find((s) => s.clientId === c.record.id)?.at ?? '')
                    return (
                      <li key={c.record.id}>
                        <button type="button" onClick={() => setParam('client', c.record.id)} data-testid="grant-client-row" data-client={c.record.id} className="tap flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-slate-50 sm:px-5">
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="t-body truncate font-semibold text-slate-900">{c.record.companyName}</span>
                            <span className="t-sub truncate text-slate-500">
                              <span className={c.kind === 'prospect' ? 'font-semibold text-cat-client-700' : ''}>{CLIENT_KIND_LABEL[c.kind]}</span>
                              {profileLine(c.profile) ? ` · ${profileLine(c.profile)}` : ' · 업체 정보 비어 있음'}
                              {last ? ` · 알림 ${Number(last.slice(5, 7))}/${Number(last.slice(8, 10))}` : ''}
                            </span>
                            {dg.due && dg.lastSent && (
                              <span className="t-sub font-semibold text-brand-700" data-testid="grant-client-fresh">
                                지난번 알린 뒤 새로 올라온 맞는 공고 {dg.fresh}건
                              </span>
                            )}
                            {onlyDue && !dg.lastSent && <span className="t-sub text-slate-500">아직 한 번도 안 알림</span>}
                          </span>
                          <span className="flex shrink-0 flex-col items-end gap-0.5">
                            <span className={`t-body font-semibold tabular-nums ${fit > 0 ? 'text-success-700' : 'text-slate-400'}`} data-testid="grant-client-fit">
                              맞음 {fit}
                            </span>
                            {picked > 0 ? (
                              <span className="t-meta font-semibold text-amber-800" data-testid="grant-client-picked">★ 도전 체크 {picked}</span>
                            ) : !c.profile.sido || !c.profile.years || !c.profile.industry.trim() ? (
                              <span className="t-meta text-warning-800">정보를 적으면 맞춤</span>
                            ) : sum.check > 0 ? (
                              <span className="t-meta text-warning-800">확인 {sum.check}</span>
                            ) : null}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )}
        </ArrangeItem>
      </ArrangeArea>
      {current && (
        <NoticeSheet
          notice={current}
          today={today}
          matches={(current.source === 'season' ? seasonHits : reach).get(current.id) ?? []}
          sentOf={(cid) => sentAt(sent, cid, current.id)}
          linked={(cid) => linkOf(cid) !== null}
          onCopy={(x) => void actions.copyNotice(x.client, x.match)}
          onPortal={(x) => void actions.toPortal(x.client, [x.match])}
          readOnly={isFeedNotice(current)}
          onApply={(x) => void applyFor(current, x.client.record)}
          onChallenge={(x) => void challengeFor(current, x.client.record)}
          challengeBusy={challenging}
          onOpenApply={(cid) => navigate(`/ops/clients/${cid}?tab=funding`)}
          onEdit={() => {
            setEditing(current)
            setOpenId('')
          }}
          onTogglePublish={() => void saveOne({ ...current, published: !current.published }, current.id).catch((e) => showToast(errorText(e, '바꾸지 못했어요 — 잠시 뒤 다시 눌러 주세요')))}
          onDelete={() => {
            // MOD-1 지우기 실패가 조용히 묻히지 않게 — 공고는 그대로 두고 알린다
            void removeNotice(workspaceId, current).then(
              () => {
                setNotices((prev) => prev.filter((x) => x.id !== current.id))
                setOpenId('')
                showToast('공고를 지웠습니다')
              },
              () => showToast('공고를 지우지 못했습니다 — 인터넷 연결을 확인하고 다시 눌러 주세요. 공고는 그대로 있습니다.'),
            )
          }}
          onOpenClient={(cid) => {
            setOpenId('')
            setParam('client', cid)
          }}
          onClose={() => setOpenId('')}
        />
      )}

      {seasonOpen && !current && (
        <SeasonSheet
          notices={season}
          reach={seasonHits}
          today={today}
          onPick={setOpenId}
          onClose={() => {
            setSeasonOpen(false)
            if (params.get('season')) setParam('season', '')
          }}
        />
      )}

      {currentClient && (
        <ClientSheet
          season={customer ? null : { notices, today, onPrepare: (n) => applyFor(n, records.find((r) => r.id === currentClient.record.id) ?? currentClient.record), onOpenApply: () => navigate(`/ops/clients/${currentClient.record.id}?tab=funding`) }}
          client={currentClient}
          matches={(index.byClient.get(currentClient.record.id) ?? []).filter((m) => verdicts.get(m.notice.id)?.pass !== false)}
          sentOf={sentForClient(currentClient.record.id)}
          linked={linkOf(currentClient.record.id) !== null}
          actions={actions}
          digest={digestOf(currentClient)}
          challenge={{
            busy: challenging,
            of: (nid) => {
              const n = notices.find((x) => x.id === nid)
              const rec = records.find((r) => r.id === currentClient.record.id) ?? currentClient.record
              return n ? applicationFor(rec, n) : null
            },
            toggle: (m) => void challengeFor(m.notice, records.find((r) => r.id === currentClient.record.id) ?? currentClient.record),
          }}
          onPick={(id) => {
            setParam('client', '')
            setOpenId(id)
          }}
          onDetail={() => navigate(`/ops/clients/${currentClient.record.id}`)}
          onClose={() => setParam('client', '')}
        />
      )}

      {filterOpen && <GrantFilterSheet value={filter} onChange={setFilter} left={funnel.s3.length} onClose={() => setFilterOpen(false)} />}

      {(adding || editing) && (
        <AddNoticeSheet
          title={editing ? '공고 고치기' : '공고 넣기'}
          initial={editing ? { ...editing } : undefined}
          onClose={() => {
            setAdding(false)
            setEditing(null)
          }}
          onSave={(v) => saveOne(v, editing?.id)}
          onSaveMany={saveMany}
        />
      )}
    </div>
  )
}

function ClientSheet({
  client,
  matches,
  sentOf,
  linked,
  actions,
  onPick,
  onDetail,
  onClose,
  challenge,
  digest,
  season,
}: {
  /** D-1092 이 업체와 미리 준비할 사업 */
  season: { notices: GrantNotice[]; today: string; onPrepare: (n: GrantNotice) => Promise<void>; onOpenApply: () => void } | null
  challenge?: ChallengeControl
  digest?: DigestControl
  client: GrantClient
  matches: GrantMatch[]
  sentOf: (noticeId: string) => string
  linked: boolean
  actions: ReturnType<typeof useGrantActions>
  onPick: (noticeId: string) => void
  onDetail: () => void
  onClose: () => void
}) {
  const targeted = useMemo(() => matches.filter((m) => m.verdict !== 'general'), [matches])
  return (
    <BottomSheet title={client.record.companyName} onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="client-sheet">
        <p className="t-sub text-slate-500">{CLIENT_KIND_LABEL[client.kind]}</p>
        <ClientGrantPanel
          client={client}
          matches={matches}
          sentOf={sentOf}
          linked={linked}
          onCopyAll={() => void actions.copyAll(client, matches.filter((m) => m.verdict !== 'general'))}
          onCopyLink={actions.copyLink ? () => void actions.copyLink?.(client) : undefined}
          onPortal={() => void actions.toPortal(client, matches.filter((m) => m.verdict !== 'general'))}
          onPick={(m) => onPick(m.notice.id)}
          onFill={onDetail}
          challenge={challenge}
          digest={digest}
        />
        {season && <SeasonForClient client={client} notices={season.notices} skip={targeted} today={season.today} sentOf={sentOf} onCopy={(m) => void actions.copyNotice(client, m)} onPrepare={season.onPrepare} onOpenApply={season.onOpenApply} />}
        <Button variant="ghost" onClick={onDetail} className="self-start">
          업체 상세 열기
        </Button>
      </div>
    </BottomSheet>
  )
}

export default function GrantsPage() {
  return <WorkspaceScope>{(ctx) => <GrantsContent workspaceId={ctx.workspaceId} />}</WorkspaceScope>
}
