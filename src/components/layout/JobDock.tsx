/**
 * D-762 작업판 — 어느 화면에서나 아래에 작게: '작업 2개 하는 중 · 12초' → 누르면 목록(일마다 지난 시간 · [보기] · [멈추기]).
 * 대표(2026-12-08): "동시에 다른 작업도 또 할 수 있어야 되고, 돌아가는 작업은 돌아가고 있다는 표시가 실시간으로 계속."
 *  - 시킨 일은 jobBus 한 곳에(AI 비서 답 · 오늘 대화창 · 말로 시킨 모듈 계산 · 가운데 화면 AI 글)
 *  - 1주일치 진행(WeekRunDock)도 같은 자리에 쌓는다(겹치지 않게)
 *  - 끝난 일은 [보기] · [닫기] 를 누를 때까지 남는다(새로 고치면 사라진다 — 결과는 각 화면에 그대로)
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CheckCircle2, ChevronDown, Loader2, Square, TriangleAlert, X } from 'lucide-react'
import { canStopJob, elapsedText, jobsSnapshot, markAllSeen, markJobSeen, startJob, stopJob, subscribeJobs, type Job, type JobHandle } from '../../services/jobs/jobBus'
import { onScreenAi } from '../../services/aiAssist/screenBus'

/** 가운데 화면 AI 일(D-712 신호)도 작업판에 */
function useScreenAiJobs() {
  const handles = useRef(new Map<string, JobHandle>())
  useEffect(
    () =>
      onScreenAi((e) => {
        if (e.phase === 'start') {
          const h = startJob({ label: 'AI · 글 쓰기', source: 'screen', path: e.path, detail: '쓰는 중' })
          handles.current.set(e.id, h)
          // 단추 이름은 그때 불러온다(첫 화면 무게를 늘리지 않게)
          void import('../../services/aiAssist/presets')
            .then((m) => {
              const label = m.ASSIST_PRESETS.find((p) => p.id === e.assistId)?.label
              if (label) h.update({ label: `AI · ${label}` })
            })
            .catch(() => undefined)
          return
        }
        const h = handles.current.get(e.id)
        handles.current.delete(e.id)
        if (!h) return
        if (e.phase === 'done') h.done({ detail: '다 썼어요' })
        else h.fail(e.message ? '못 썼어요 — 그 화면에서 다시 눌러 주세요' : undefined)
      }),
    [],
  )
}

function JobIcon({ state }: { state: Job['state'] }) {
  if (state === 'running') return <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin text-violet-700" />
  if (state === 'done') return <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-success-600" />
  return <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-danger-600" />
}

export function JobDock({ week }: { week?: ReactNode }) {
  useScreenAiJobs()
  const all = useSyncExternalStore(subscribeJobs, jobsSnapshot)
  const shown = all.filter((j) => j.state === 'running' || !j.seen)
  const running = shown.filter((j) => j.state === 'running')
  const [open, setOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const navigate = useNavigate()
  // 화면 아래에 질문칸이 있는 곳(AI 비서 — data-job-anchor)은 그 칸 바로 위로 올려 가리지 않게(높이를 재서)
  const pathname = useLocation().pathname
  const [lift, setLift] = useState<number | null>(null)
  useEffect(() => {
    // 칸을 매번 새로 찾는다(화면이 늦게 그려지거나 다시 그려져도) — 없으면 평소 자리
    const measure = () => {
      const el = document.querySelector('[data-job-anchor]')
      const top = el ? el.getBoundingClientRect().top : 0
      setLift(el && top > 0 ? Math.max(0, Math.round(window.innerHeight - top + 8)) : null)
    }
    measure()
    const timers = [60, 300, 1000].map((ms) => setTimeout(measure, ms))
    // 작업판이 떠 있는 동안은 1초마다 다시(질문칸 높이가 바뀌어도 따라가게)
    const tick = shown.length > 0 ? setInterval(measure, 1000) : undefined
    const el = document.querySelector('[data-job-anchor]')
    const ro = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (el && ro) ro.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      timers.forEach(clearTimeout)
      if (tick) clearInterval(tick)
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [pathname, shown.length])
  const boxRef = useRef<HTMLDivElement>(null)
  // 알약이 떠 있는 동안 본문 아래 여백을 그만큼 늘린다 — 휴대폰에서 끝까지 내려도 맨 아래 줄([더 보기] 같은)이 알약에 가려 눌리지 않던 것
  const docked = shown.length > 0 || !!week
  useEffect(() => {
    if (!docked) return
    const root = document.documentElement
    root.style.setProperty('--job-dock-room', '3.5rem')
    return () => {
      root.style.removeProperty('--job-dock-room')
    }
  }, [docked])
  // 돌아가는 일이 있으면 1초마다 지난 시간
  useEffect(() => {
    if (running.length === 0) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [running.length])
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  if (shown.length === 0 && !week) return null
  const oldest = running.length ? Math.min(...running.map((j) => j.startedAt)) : 0
  const failed = shown.filter((j) => j.state === 'failed').length
  const pill = running.length ? `작업 ${running.length}개 하는 중 · ${elapsedText(now - oldest)}` : failed ? `작업 ${failed}개 못 했어요` : `끝난 작업 ${shown.length}개`
  const pillShort = running.length ? `작업 ${running.length} · ${elapsedText(now - oldest)}` : `끝남 ${shown.length}`
  const view = (j: Job) => {
    markJobSeen(j.id)
    setOpen(false)
    if (j.path) navigate(j.path)
  }
  return (
    <div
      ref={boxRef}
      className="no-print fixed bottom-[calc(4.35rem+env(safe-area-inset-bottom))] left-4 z-30 flex max-w-[calc(100vw-6rem)] flex-col items-start gap-2 lg:right-[calc(var(--dock-float,0px)+var(--side-reserve,0px)+5rem)] lg:bottom-6 lg:left-auto lg:items-end"
      style={lift !== null ? { bottom: lift } : undefined}
      data-testid="job-dock"
    >
      {open && shown.length > 0 && (
        <div role="dialog" aria-label="하고 있는 작업" className="w-[min(22rem,calc(100vw-2rem))] rounded-(--radius-panel) border border-slate-200 bg-white p-1.5 shadow-(--shadow-overlay)" data-testid="job-list">
          <div className="flex items-center gap-2 px-2.5 py-1.5">
            <span className="t-sub font-bold text-slate-900">작업판</span>
            <span className="t-meta text-slate-500">동시에 여러 일을 시켜도 돼요</span>
            {shown.some((j) => j.state !== 'running') && (
              <button type="button" onClick={() => markAllSeen()} className="tap t-meta ml-auto rounded-full px-2 font-semibold text-slate-500 hover:bg-slate-100" data-testid="job-clear">
                끝난 것 닫기
              </button>
            )}
          </div>
          <ul className="flex max-h-[50vh] flex-col overflow-y-auto">
            {shown.map((j) => (
              <li key={j.id} className="flex items-center gap-2 rounded-[8px] px-2.5 py-2 hover:bg-slate-50" data-testid="job-row" data-state={j.state} data-source={j.source}>
                <JobIcon state={j.state} />
                <div className="min-w-0 flex-1">
                  <p className="t-sub truncate font-semibold text-slate-900">{j.label}</p>
                  <p className="t-meta truncate text-slate-500" data-testid="job-detail">
                    {j.detail}
                    {j.total ? ` · ${j.done ?? 0}/${j.total}` : ''} · {j.state === 'running' ? `${elapsedText(now - j.startedAt)}째` : elapsedText((j.endedAt ?? now) - j.startedAt)}
                  </p>
                </div>
                {j.state === 'running' && canStopJob(j.id) && (
                  <button type="button" onClick={() => stopJob(j.id)} aria-label={`${j.label} 멈추기`} className="tap inline-flex size-9 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100" data-testid="job-stop">
                    <Square aria-hidden="true" className="size-3.5" />
                  </button>
                )}
                {j.path && (
                  <button type="button" onClick={() => view(j)} className="tap t-meta shrink-0 rounded-full border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50" data-testid="job-view">
                    보기
                  </button>
                )}
                {j.state !== 'running' && (
                  <button type="button" onClick={() => markJobSeen(j.id)} aria-label="닫기" className="tap inline-flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100" data-testid="job-dismiss">
                    <X aria-hidden="true" className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {week}
      {shown.length > 0 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="tap flex max-w-full items-center gap-1.5 rounded-full border border-violet-200 bg-white py-1 pr-2 pl-3 shadow-(--shadow-overlay) hover:bg-slate-50"
          data-testid="job-pill"
          data-guide="fn-jobs"
          data-running={running.length}
        >
          {running.length ? <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin text-violet-700" /> : failed ? <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-danger-600" /> : <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-success-600" />}
          <span className="t-sub min-w-0 truncate font-semibold text-slate-900 tabular-nums" role="status">
            <span className="sm:hidden">{pillShort}</span>
            <span className="hidden sm:inline">{pill}</span>
          </span>
          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-slate-400 transition-transform ${open ? '' : 'rotate-180'}`} />
        </button>
      )}
    </div>
  )
}
