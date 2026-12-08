/**
 * D-762 작업판 — 대표(2026-12-08): "작업을 시켜 놓고 동시에 다른 작업도 할 수 있어야 하고, 돌아가는 작업은 돌아가고 있다는 표시가 실시간으로 계속."
 *
 * 시킨 일(AI 비서 답 · 오늘 대화창 답 · 가운데 화면 AI 글 · 말로 시킨 콘텐츠 · 계산 …)은 여기에 한 줄씩 올라간다.
 * 어느 화면에서나 아래 작업판(components/layout/JobDock)이 '돌아가는 중 n · 지난 시간' 을 보여 주고, 끝나면 [보기] 로 그 결과 화면.
 * 돌아가는 일은 이 탭 안에서만(메모리). D-766 아직 안 본 '끝남 · 실패' 줄은 이 브라우저에 남겨(하루) 새로 고쳐도 작업판 · 종(알림)에 다시 보인다 —
 * [보기] · [닫기] 로 본 줄은 지운다. 보낸 자료 · 물음 원문은 싣지 않는다(이름표 한 줄 · 주소만).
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
/** D-766 안 본 끝난 줄 — 이 브라우저에 하루 */
const KEEP_KEY = 'axmvp.jobs.unseen'
const KEEP_MS = 24 * 60 * 60 * 1000

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** 안 본 끝난 줄만 남긴다(돌아가던 일은 새로 고치면 끊기므로 남기지 않는다) */
function persist() {
  const ls = storage()
  if (!ls) return
  try {
    const keep = [...jobs.values()]
      .filter((j) => (j.state === 'done' || j.state === 'failed') && !j.seen && (j.endedAt ?? 0) > Date.now() - KEEP_MS)
      .map((j) => ({ id: j.id, label: j.label, detail: j.detail, state: j.state, startedAt: j.startedAt, endedAt: j.endedAt, path: j.path, source: j.source }))
    if (keep.length) ls.setItem(KEEP_KEY, JSON.stringify(keep))
    else ls.removeItem(KEEP_KEY)
  } catch {
    /* 저장 공간이 가득 차도 일은 그대로 */
  }
}

/** 지난번에 안 본 끝난 줄 — 모양이 맞는 것만(하루 지난 것은 버림) */
export function hydrateJobs(raw: string | null, now = Date.now()): Job[] {
  try {
    const arr: unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(arr)) return []
    return arr
      .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
      .filter((x) => typeof x.id === 'string' && typeof x.label === 'string' && (x.state === 'done' || x.state === 'failed') && typeof x.endedAt === 'number' && x.endedAt > now - KEEP_MS)
      .slice(0, KEEP_FINISHED)
      .map((x) => ({
        id: String(x.id).slice(0, 60),
        label: String(x.label).slice(0, 80),
        detail: typeof x.detail === 'string' ? x.detail.slice(0, 80) : '',
        state: x.state as JobState,
        startedAt: typeof x.startedAt === 'number' ? x.startedAt : (x.endedAt as number),
        endedAt: x.endedAt as number,
        ...(typeof x.path === 'string' && x.path.startsWith('/') ? { path: x.path.slice(0, 600) } : {}),
        source: (['assistant', 'home', 'screen', 'command', 'panel'].includes(String(x.source)) ? x.source : 'command') as Job['source'],
        seen: false,
      }))
  } catch {
    return []
  }
}

function emit() {
  const all = [...jobs.values()]
  const finished = all.filter((j) => j.state !== 'running').sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))
  for (const j of finished.slice(KEEP_FINISHED)) jobs.delete(j.id)
  snapshot = [...jobs.values()].sort((a, b) => b.startedAt - a.startedAt)
  persist()
  for (const f of listeners) {
    try {
      f()
    } catch {
      /* 듣는 쪽 오류가 일을 멈추지 않게 */
    }
  }
}

// 지난번에 안 본 끝난 줄을 다시 올린다(새로 고침 · 다시 열기)
{
  const ls = storage()
  let raw: string | null = null
  try {
    raw = ls?.getItem(KEEP_KEY) ?? null
  } catch {
    raw = null
  }
  for (const j of hydrateJobs(raw)) jobs.set(j.id, j)
  snapshot = [...jobs.values()].sort((a, b) => b.startedAt - a.startedAt)
}

/** 종(알림)에 보일 것 — 아직 안 본 끝난 · 실패한 일(새것부터 · 내가 멈춘 일은 빼고) */
export const unseenFinished = (list: readonly Job[]): Job[] => list.filter((j) => (j.state === 'done' || j.state === 'failed') && !j.seen).sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))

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
