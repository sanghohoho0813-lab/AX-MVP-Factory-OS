/**
 * D-762 작업판 — 대표(2026-12-08): "작업을 시켜 놓고 동시에 다른 작업도 할 수 있어야 하고, 돌아가는 작업은 돌아가고 있다는 표시가 실시간으로 계속."
 *
 * 시킨 일(AI 비서 답 · 오늘 대화창 답 · 가운데 화면 AI 글 · 말로 시킨 콘텐츠 · 계산 …)은 여기에 한 줄씩 올라간다.
 * 어느 화면에서나 아래 작업판(components/layout/JobDock)이 '돌아가는 중 n · 지난 시간' 을 보여 주고, 끝나면 [보기] 로 그 결과 화면.
 * 이 탭 안에서만(메모리) — 새로 고치면 끝난 줄은 사라진다(결과는 각 화면 · 기록에 그대로 남아 있다).
 * 보낸 자료 · 물음 원문은 싣지 않는다(이름표 한 줄 · 주소만).
 */
export type JobState = 'running' | 'done' | 'failed' | 'stopped'

export interface Job {
  id: string
  /** 한 줄 이름 — 'AI 비서 · 한솔테크 정책자금 정리' */
  label: string
  /** 지금 하는 것 · 끝난 말 — '2/3 쓰는 중' · '다 썼어요' */
  detail: string
  state: JobState
  startedAt: number
  endedAt?: number
  /** 결과를 볼 화면 */
  path?: string
  /** 진행(있을 때만) */
  done?: number
  total?: number
  /** 어디서 시켰나 — 같은 곳 줄을 묶어 보일 때 */
  source: 'assistant' | 'home' | 'screen' | 'command' | 'panel'
  /** 끝난 뒤 사람이 봤나(본 줄은 작업판에서 빠진다) */
  seen: boolean
}

export interface JobHandle {
  id: string
  update: (p: { label?: string; detail?: string; done?: number; total?: number; path?: string }) => void
  done: (p?: { detail?: string; path?: string }) => void
  fail: (message?: string) => void
  stopped: () => void
}

const jobs = new Map<string, Job>()
const stoppers = new Map<string, () => void>()
const listeners = new Set<() => void>()
let snapshot: readonly Job[] = []
let seq = 0
/** 끝난 줄은 이만큼까지만 기억(오래된 것부터 빠짐) */
const KEEP_FINISHED = 8

function emit() {
  const all = [...jobs.values()]
  const finished = all.filter((j) => j.state !== 'running').sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))
  for (const j of finished.slice(KEEP_FINISHED)) jobs.delete(j.id)
  snapshot = [...jobs.values()].sort((a, b) => b.startedAt - a.startedAt)
  for (const f of listeners) {
    try {
      f()
    } catch {
      /* 듣는 쪽 오류가 일을 멈추지 않게 */
    }
  }
}

export function subscribeJobs(f: () => void): () => void {
  listeners.add(f)
  return () => listeners.delete(f)
}
export const jobsSnapshot = (): readonly Job[] => snapshot
export const runningJobs = (): Job[] => snapshot.filter((j) => j.state === 'running')

/** 일 하나 시작 — 돌려받은 손잡이로 진행 · 끝 · 실패를 알린다 */
export function startJob(o: {
  label: string
  source: Job['source']
  path?: string
  detail?: string
  total?: number
  stop?: () => void
  /** 끝난 순간 결과가 바로 눈앞에 있나(그 화면 · 그 대화를 보고 있으면) — 참이면 작업판에 '끝남' 줄을 남기지 않는다 */
  seenIf?: () => boolean
}): JobHandle {
  seq += 1
  const id = `job_${Date.now().toString(36)}_${seq}`
  jobs.set(id, { id, label: o.label.slice(0, 80), detail: o.detail ?? '하는 중', state: 'running', startedAt: Date.now(), path: o.path, total: o.total, done: o.total ? 0 : undefined, source: o.source, seen: false })
  if (o.stop) stoppers.set(id, o.stop)
  emit()
  const patch = (p: Partial<Job>) => {
    const cur = jobs.get(id)
    if (!cur) return
    // 끝난 일은 다시 돌아가지 않는다(늦게 온 진행 알림 무시)
    if (cur.state !== 'running' && !p.state) return
    jobs.set(id, { ...cur, ...p })
    emit()
  }
  const finish = (state: JobState, detail: string, path?: string) => {
    stoppers.delete(id)
    const cur = jobs.get(id)
    if (!cur || cur.state !== 'running') return
    let seen = false
    try {
      seen = state !== 'failed' && !!o.seenIf?.()
    } catch {
      seen = false
    }
    jobs.set(id, { ...cur, state, detail, endedAt: Date.now(), seen, ...(path ? { path } : {}), ...(state === 'done' && cur.total ? { done: cur.total } : {}) })
    emit()
  }
  return {
    id,
    update: (p) => patch({ ...(p.label ? { label: p.label.slice(0, 80) } : {}), ...(p.detail !== undefined ? { detail: p.detail } : {}), ...(p.done !== undefined ? { done: p.done } : {}), ...(p.total !== undefined ? { total: p.total } : {}), ...(p.path ? { path: p.path } : {}) }),
    done: (p) => finish('done', p?.detail ?? '다 했어요', p?.path),
    fail: (message) => finish('failed', message?.slice(0, 80) || '못 했어요 — 다시 시켜 주세요'),
    stopped: () => finish('stopped', '멈췄어요'),
  }
}

/** 작업판의 [멈추기] — 멈출 수 있는 일만 */
export function stopJob(id: string): void {
  const f = stoppers.get(id)
  if (!f) return
  try {
    f()
  } finally {
    const cur = jobs.get(id)
    if (cur?.state === 'running') {
      stoppers.delete(id)
      jobs.set(id, { ...cur, state: 'stopped', detail: '멈췄어요', endedAt: Date.now() })
      emit()
    }
  }
}
export const canStopJob = (id: string): boolean => stoppers.has(id)

/** 끝난 줄을 봤다(작업판에서 빠짐) */
export function markJobSeen(id: string): void {
  const cur = jobs.get(id)
  if (!cur || cur.state === 'running' || cur.seen) return
  jobs.set(id, { ...cur, seen: true })
  emit()
}
export function markAllSeen(): void {
  let changed = false
  for (const [id, j] of jobs) {
    if (j.state !== 'running' && !j.seen) {
      jobs.set(id, { ...j, seen: true })
      changed = true
    }
  }
  if (changed) emit()
}

/** 시험용 — 모두 비우기 */
export function __resetJobs(): void {
  jobs.clear()
  stoppers.clear()
  emit()
}

/** '12초' · '1분 5초' */
export function elapsedText(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return s < 60 ? `${s}초` : `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ''}`
}
