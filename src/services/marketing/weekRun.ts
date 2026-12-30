/**
 * D-346 1주일치 한 번에 — 여섯 갈래(롱폼 · 쇼츠 둘 · 스레드 셋)를 동시에 부르고, 진행 상태 · 결과를 화면 밖(이 모듈)에 둔다.
 * 화면을 나갔다 들어와도(같은 접속) 쓰는 중 · 다 씀 · 실패가 그대로 보이고, 결과는 이 브라우저(사람별 금고)에 주마다 남긴다.
 * 콘텐츠 묶음 AI(packAi)와 같은 길 — 서버가 '1분에 많이' 로 막으면 그 갈래만 1분 뒤 한 번 더.
 * D-349 답이 온 갈래마다 클라우드에도 남기고 내 콘텐츠 · 릴스 · 스레드 목록으로 모은다(weekCollect) — 한 줄로 차례차례(늦게 간 저장이 새 것을 덮지 않게).
 * 화면을 열 때 클라우드 쪽이 새것이면 그것을 쓰고, 이 브라우저에만 있던 주(예전 휴대폰 결과)는 클라우드로 올리고 모은다.
 */
import { AssistError, callAssist } from '../aiAssist/client'
import { newRequestId, readChoice } from '../aiAssist/store'
import { collectWeek, loadWeeksCloud, saveWeekCloud } from './weekCollect'
import { WEEK_PARTS, WEEK_STORE_KEY, fixedDraft, parseWeekStore, partResult, putWeekStore, type WeekFixRequest, type WeekPart, type WeekRequest, type WeekSaved } from './weekPlan'
import { markWeekRunLoaded } from './weekRunFlag'

// D-479 이 모듈이 읽혔다 — 앱 틀이 '1주일치 쓰는 중' 표시를 받아 와도 된다
markWeekRunLoaded()

/** D-350 stopped = [멈추기] 로 멈춘 갈래(다 쓴 갈래는 그대로 남는다) */
export type WeekPartState = 'idle' | 'running' | 'done' | 'error' | 'stopped'

export interface WeekRun {
  parts: Record<WeekPart, WeekPartState>
  errors: string[]
  storeFull: boolean
  /** D-350 쓰기를 마친 때(멈춘 것 빼고) — 다른 화면에 있었으면 '다 썼어요' 알림 */
  finishedAt?: number
  /** D-350 그 알림을 봤나(1주일치 화면을 열었거나 닫기) */
  seen?: boolean
}

const allParts = (s: WeekPartState) => Object.fromEntries(WEEK_PARTS.map((p) => [p.part, s])) as Record<WeekPart, WeekPartState>
export const IDLE_WEEK: WeekRun = { parts: allParts('idle'), errors: [], storeFull: false }

const runs = new Map<string, WeekRun>()
const memory = new Map<string, WeekSaved>()
const subs = new Set<() => void>()
let version = 0
const emit = () => {
  version += 1
  for (const f of subs) f()
}
const setRun = (start: string, fn: (r: WeekRun) => WeekRun) => {
  runs.set(start, fn(runs.get(start) ?? IDLE_WEEK))
  emit()
}

export function subscribeWeek(f: () => void): () => void {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}
export const weekVersion = () => version

/**
 * D-744 갈래마다 지금까지 쓴 글(흐르는 글 · 지킴이를 지난 것만) — 여섯 갈래가 동시에 자란다.
 * part = 마지막으로 자란 갈래 · text = 그 갈래가 지금 쓰는 안의 본문 · chars = 갈래마다 지금까지 쓴 글자 수. 다 쓰거나 멈추면 그 갈래는 빠진다.
 * 화면은 0.2초에 한 번만 다시 그린다(여섯 갈래가 한꺼번에 흘러도 무겁지 않게).
 */
export interface WeekLive {
  part: WeekPart
  text: string
  chars: Partial<Record<WeekPart, number>>
}
const lives = new Map<string, WeekLive>()
export const weekLive = (start: string): WeekLive | null => lives.get(start) ?? null
let liveTimer: ReturnType<typeof setTimeout> | null = null
const emitSoon = () => {
  if (liveTimer) return
  liveTimer = setTimeout(() => {
    liveTimer = null
    emit()
  }, 200)
}
const dropLive = (start: string, part?: WeekPart) => {
  const cur = lives.get(start)
  if (!cur) return
  if (!part) {
    lives.delete(start)
    return
  }
  const chars = { ...cur.chars }
  delete chars[part]
  if (!Object.keys(chars).length) lives.delete(start)
  else lives.set(start, { ...cur, chars, ...(cur.part === part ? { text: '' } : {}) })
}
export const weekRun = (start: string): WeekRun => runs.get(start) ?? IDLE_WEEK
export const weekRunning = (start: string) => Object.values(weekRun(start).parts).includes('running')

/** D-350 어느 화면에서든 띄울 1주일치 — 쓰는 중이거나, 다 썼는데 아직 안 본 주(가장 최근) */
export function activeWeekRun(): { start: string; run: WeekRun } | null {
  const xs = [...runs.entries()].filter(([s, r]) => weekRunning(s) || (r.finishedAt && !r.seen)).sort((a, b) => b[0].localeCompare(a[0]))
  return xs.length ? { start: xs[0][0], run: xs[0][1] } : null
}
export function markWeekSeen(start: string): void {
  const r = runs.get(start)
  if (r && r.finishedAt && !r.seen) setRun(start, (x) => ({ ...x, seen: true }))
}

export function readWeekStore(): Record<string, WeekSaved> {
  try {
    return parseWeekStore(window.localStorage.getItem(WEEK_STORE_KEY))
  } catch {
    return {}
  }
}
function writeWeekStore(saved: WeekSaved): boolean {
  try {
    window.localStorage.setItem(WEEK_STORE_KEY, JSON.stringify(putWeekStore(readWeekStore(), saved)))
    return true
  } catch {
    return false
  }
}

/** 이번 접속에서 쓴 것 먼저, 없으면 이 브라우저에 남긴 것 */
export function weekSaved(start: string): WeekSaved | null {
  return memory.get(start) ?? readWeekStore()[start] ?? null
}

/* ------------------------------------------------------------------ */
/* D-349 클라우드 · 목록으로 모으기                                         */
/* ------------------------------------------------------------------ */

export interface WeekSync {
  state: 'idle' | 'saving' | 'done' | 'error'
  /** 목록에 있게 된 줄(새로 · 같음 · 고친 것 그대로 · 올린 것) */
  idea: number
  shorts: number
  threads: number
  /** 대표가 고친 글이라 덮지 않은 줄 */
  kept: number
}
export const IDLE_SYNC: WeekSync = { state: 'idle', idea: 0, shorts: 0, threads: 0, kept: 0 }
const syncs = new Map<string, WeekSync>()
/** D-350 클라우드에서 마지막으로 읽은 주들(내 콘텐츠 '1주일치 묶음' — 이 브라우저에 4주만 남겨도 지난 주들이 보이게) */
const cloudWeeks = new Map<string, WeekSaved>()

/** D-350 만든 주 전부 — 이번 접속 · 이 브라우저 · 클라우드 가운데 같은 주는 가장 새것, 최근 주 먼저 */
export function allWeeks(): WeekSaved[] {
  const out = new Map<string, WeekSaved>()
  for (const w of [...cloudWeeks.values(), ...Object.values(readWeekStore()), ...memory.values()]) {
    const had = out.get(w.start)
    if (!had || w.at >= had.at) out.set(w.start, w)
  }
  return [...out.values()].sort((a, b) => b.start.localeCompare(a.start))
}
const syncIds = new Map<string, { idea: Set<string>; shorts: Set<string>; threads: Set<string>; kept: Set<string> }>()
let chain: Promise<void> = Promise.resolve()
export const weekSync = (start: string): WeekSync => syncs.get(start) ?? IDLE_SYNC

/** 차례차례 — 앞 일이 실패해도 다음 일은 한다 */
function queue(start: string, job: () => Promise<void>): Promise<void> {
  syncs.set(start, { ...weekSync(start), state: 'saving' })
  emit()
  chain = chain.then(job).then(
    () => {
      syncs.set(start, { ...weekSync(start), state: 'done' })
      emit()
    },
    () => {
      syncs.set(start, { ...weekSync(start), state: 'error' })
      emit()
    },
  )
  return chain
}

async function saveAndCollect(ws: string | null, next: WeekSaved, prev: WeekSaved | null, parts?: readonly WeekPart[]): Promise<void> {
  await saveWeekCloud(ws, next)
  const got = await collectWeek(ws, next, prev, parts)
  const ids = syncIds.get(next.start) ?? { idea: new Set<string>(), shorts: new Set<string>(), threads: new Set<string>(), kept: new Set<string>() }
  for (const k of ['idea', 'shorts', 'threads'] as const) for (const id of got.ids[k]) ids[k].add(id)
  for (const id of got.keptIds) ids.kept.add(id)
  syncIds.set(next.start, ids)
  syncs.set(next.start, { state: weekSync(next.start).state, idea: ids.idea.size, shorts: ids.shorts.size, threads: ids.threads.size, kept: ids.kept.size })
}

/**
 * 화면을 열 때 한 번 — 클라우드가 새것이면 그것을 쓰고, 이 브라우저에만 있던(또는 더 새) 주는 올리고 모은다.
 * 이번 주는 한 번 더 모아 본다(같은 글이면 쓰지 않는다 · 다른 기기에서 모으다 끊긴 것도 채운다).
 */
export async function openWeekSync(ws: string | null, current: string): Promise<void> {
  let cloud: WeekSaved[]
  try {
    cloud = await loadWeeksCloud(ws)
  } catch {
    return
  }
  cloudWeeks.clear()
  for (const w of cloud) cloudWeeks.set(w.start, w)
  const local = readWeekStore()
  const byStart = new Map(cloud.map((w) => [w.start, w]))
  let adopted = false
  for (const w of cloud) {
    const mine = memory.get(w.start) ?? local[w.start]
    if (!weekRunning(w.start) && (!mine || w.at > mine.at)) {
      memory.set(w.start, w)
      writeWeekStore(w)
      adopted = true
    }
  }
  if (adopted) emit()
  const jobs: Promise<void>[] = []
  for (const w of Object.values({ ...local, ...Object.fromEntries(memory) })) {
    const up = byStart.get(w.start)
    if (!up || w.at > up.at) jobs.push(queue(w.start, () => saveAndCollect(ws, w, up ?? null)))
    else if (w.start === current && !weekRunning(w.start)) jobs.push(queue(w.start, () => collectOnly(ws, weekSaved(w.start) ?? w)))
  }
  await Promise.all(jobs)
}

async function collectOnly(ws: string | null, w: WeekSaved): Promise<void> {
  const got = await collectWeek(ws, w, null)
  const ids = { idea: new Set(got.ids.idea), shorts: new Set(got.ids.shorts), threads: new Set(got.ids.threads), kept: new Set(got.keptIds) }
  syncIds.set(w.start, ids)
  syncs.set(w.start, { state: weekSync(w.start).state, idea: ids.idea.size, shorts: ids.shorts.size, threads: ids.threads.size, kept: ids.kept.size })
}

export const WEEK_RATE_RETRY_MS = 65_000

export interface WeekAiOptions {
  retryMs?: number
  /** 작업공간 — 주면 답이 온 갈래마다 클라우드 · 목록으로 모은다(팀장 화면 보기 · 저장 안 함이면 주지 않는다) */
  ws?: string | null
}

/** D-350 주마다 지금 쓰는 차례 — [멈추기] 를 누르면 끊고(늦게 온 답은 버린다) · 1분 뒤 다시 부르기도 취소 */
const ctls = new Map<string, { ac: AbortController; timers: Set<ReturnType<typeof setTimeout>>; gen: number }>()
let gens = 0

/** 쓰는 중인 갈래를 멈춘다 — 이미 다 쓴 갈래는 그대로 남고 목록에도 모인다 */
export function stopWeekAi(start: string): void {
  const c = ctls.get(start)
  if (!c || !weekRunning(start)) return
  c.ac.abort()
  for (const t of c.timers) clearTimeout(t)
  ctls.delete(start)
  dropLive(start)
  setRun(start, (x) => ({ ...x, parts: Object.fromEntries(Object.entries(x.parts).map(([k, v]) => [k, v === 'running' ? 'stopped' : v])) as Record<WeekPart, WeekPartState>, finishedAt: undefined, seen: true }))
}

/** 마지막 갈래가 끝났으면 '다 썼어요' 알림 자리(다른 화면에서 보게) */
const finishIfDone = (start: string) => setRun(start, (x) => (Object.values(x.parts).includes('running') ? x : { ...x, finishedAt: Date.now(), seen: false }))

/** 여섯 갈래를 동시에 — 이미 쓰는 중이면 그대로 둔다. 다시 쓰면 그 주 결과를 새로 채운다(답이 온 갈래부터 바뀐다).
 * 화면을 나가도(뒤로 가기 · 고객 관리 · 특허 등 다른 메뉴) 이 모듈에서 계속 돈다 — 멈추는 것은 [멈추기] 뿐. */
export function startWeekAi(start: string, topics: readonly string[], requests: readonly WeekRequest[], opts: WeekAiOptions = {}): void {
  const retryMs = opts.retryMs ?? WEEK_RATE_RETRY_MS
  if (weekRunning(start) || requests.length === 0) return
  /** D-1074 이번에 다시 쓰기 전의 AI 글 — 목록의 글이 이것 그대로면 고친 적이 없는 글이라 새 글로 바꾼다(주제가 바뀌었어도) */
  const before = weekSaved(start)
  const choice = readChoice()
  const ctl = { ac: new AbortController(), timers: new Set<ReturnType<typeof setTimeout>>(), gen: ++gens }
  ctls.set(start, ctl)
  const live = () => ctls.get(start)?.gen === ctl.gen && !ctl.ac.signal.aborted
  setRun(start, () => ({ parts: { ...allParts('idle'), ...Object.fromEntries(requests.map((r) => [r.part, 'running'])) }, errors: [], storeFull: false }))
  lives.delete(start)
  // D-744 이 갈래가 쓰는 중인 글 — 마지막으로 자란 안의 본문 · 갈래 전체 글자 수
  const onItemsOf = (part: WeekPart) => (bodies: string[]) => {
    if (!live()) return
    const text = [...bodies].reverse().find((b) => b.trim()) ?? ''
    const cur = lives.get(start)
    lives.set(start, { part, text, chars: { ...(cur?.chars ?? {}), [part]: bodies.reduce((n, b) => n + b.length, 0) } })
    emitSoon()
  }
  const call = (r: WeekRequest, attempt: number) =>
    void callAssist({ requestId: newRequestId(), assistId: r.assistId, page: r.page, choice, context: r.context, signal: ctl.ac.signal, onItems: onItemsOf(r.part) })
      .then((run) => {
        dropLive(start, r.part)
        if (!live()) return
        const got = run.structured ? partResult(r.part, run.structured, r.headline) : null
        if (!got) throw new AssistError('provider_error', 'AI 답을 칸으로 나누지 못했습니다.')
        // 다시 쓰기 — 같은 주라도 주제가 바뀌었으면 예전 갈래 결과를 섞지 않는다
        const prev = weekSaved(start)
        const same = prev && prev.topics.join('|') === topics.join('|')
        const next: WeekSaved = { ...(same ? prev : {}), at: run.createdAt || new Date().toISOString(), model: run.model, start, topics: [...topics], ...got }
        memory.set(start, next)
        const kept = writeWeekStore(next)
        setRun(start, (x) => ({ ...x, parts: { ...x.parts, [r.part]: 'done' }, storeFull: x.storeFull || !kept }))
        finishIfDone(start)
        // 누르기 전 AI 글과 비교해 직접 고친 글만 지킨다. 예전에는 주제가 바뀌면 견주지 않아, 고친 적 없는 앞 주제 글이
        // '직접 고친 글' 로 목록에 남고 카드의 [올렸어요] 가 다른 주제의 글을 열었다
        if (opts.ws !== undefined) void queue(start, () => saveAndCollect(opts.ws ?? null, next, before, [r.part]))
      })
      .catch((e: unknown) => {
        dropLive(start, r.part)
        if (!live()) return
        if (e instanceof AssistError && e.code === 'rate_limited' && attempt === 0) {
          const t = setTimeout(() => {
            ctl.timers.delete(t)
            if (live()) call(r, 1)
          }, retryMs)
          ctl.timers.add(t)
          return
        }
        const label = WEEK_PARTS.find((p) => p.part === r.part)?.label ?? r.part
        const msg = `${label}: ${e instanceof Error ? e.message : '다시 눌러 주세요.'}`
        setRun(start, (x) => ({ ...x, parts: { ...x.parts, [r.part]: 'error' }, errors: x.errors.includes(msg) ? x.errors : [...x.errors, msg] }))
        finishIfDone(start)
      })
  for (const r of requests) call(r, 0)
}

/* ------------------------------------------------------------------ */
/* D-561 90점 아래 AI 글만 고쳐 쓰기 — 한 번 눌러 이번 주 글을 90점까지          */
/* ------------------------------------------------------------------ */

export interface WeekFix {
  state: 'idle' | 'running' | 'done'
  total: number
  /** 답이 온 글(성공 · 그대로 · 실패 모두) */
  done: number
  /** 점수가 오르거나 같아 고친 글로 바꾼 것 */
  improved: number
  /** 다듬었는데 점수가 내려가 원래 글을 둔 것 */
  kept: number
  failed: number
  /** 고친 글 이름 · 점수(알림 · 화면 한 줄) */
  lines: string[]
}
export const IDLE_FIX: WeekFix = { state: 'idle', total: 0, done: 0, improved: 0, kept: 0, failed: 0, lines: [] }
const fixes = new Map<string, WeekFix>()
export const weekFix = (start: string): WeekFix => fixes.get(start) ?? IDLE_FIX
const setFix = (start: string, fn: (f: WeekFix) => WeekFix) => {
  fixes.set(start, fn(weekFix(start)))
  emit()
}

/**
 * 90점 아래 AI 글을 같은 단추(threads.write · shorts.write)로 '고칠 곳만' 고쳐 받아 그 자리에 넣는다.
 * 한 번에 셋씩 · 글마다 한 번만 · 점수가 내려가면 원래 글 그대로 · 고친 글은 이 브라우저 · 클라우드 · 목록(스레드 · 릴스 기록표)에 같이.
 * 쓰는 중(여섯 갈래)이거나 이미 고치는 중이면 하지 않는다. 다른 화면으로 가도 계속(이 모듈).
 */
export function startWeekFix(start: string, reqs: readonly WeekFixRequest[], opts: { ws?: string | null } = {}): void {
  if (weekRunning(start) || weekFix(start).state === 'running' || reqs.length === 0) return
  const choice = readChoice()
  setFix(start, () => ({ ...IDLE_FIX, state: 'running', total: reqs.length }))
  const todo = [...reqs]
  const finish = () =>
    setFix(start, (f) => (f.done >= f.total ? { ...f, state: 'done' } : f))
  const one = async (r: WeekFixRequest): Promise<void> => {
    try {
      const run = await callAssist({ requestId: newRequestId(), assistId: r.assistId, page: r.page, choice, context: r.context })
      const prev = weekSaved(start)
      const arr = (prev?.[r.part] ?? []) as unknown[]
      const old = arr[r.at] as Parameters<typeof fixedDraft>[2] | undefined
      const got = run.structured && old ? fixedDraft(r, run.structured, old) : null
      if (!prev || !old || !got) {
        setFix(start, (f) => ({ ...f, done: f.done + 1, kept: f.kept + (old && run.structured ? 1 : 0), failed: f.failed + (old && run.structured ? 0 : 1), lines: [...f.lines, `${r.label} ${r.before}점 — 그대로(점수가 오르지 않음)`] }))
        return
      }
      const nextArr = arr.map((d, i) => (i === r.at ? got.draft : d))
      const next: WeekSaved = { ...prev, at: new Date().toISOString(), [r.part]: nextArr }
      memory.set(start, next)
      writeWeekStore(next)
      setFix(start, (f) => ({ ...f, done: f.done + 1, improved: f.improved + 1, lines: [...f.lines, `${r.label} ${r.before}점 → ${got.after}점`] }))
      // 목록(스레드 · 릴스 기록표)에도 — 대표가 그 화면에서 고친 글은 덮지 않는다(prev 와 비교)
      if (opts.ws !== undefined) void queue(start, () => saveAndCollect(opts.ws ?? null, next, prev, [r.part]))
    } catch (e) {
      const msg = e instanceof Error && e.message ? e.message : '다시 눌러 주세요.'
      setFix(start, (f) => ({ ...f, done: f.done + 1, failed: f.failed + 1, lines: [...f.lines, `${r.label} — 못 고침(${msg})`] }))
    }
  }
  const worker = async () => {
    for (let r = todo.shift(); r; r = todo.shift()) {
      await one(r)
      finish()
    }
  }
  for (let i = 0; i < Math.min(3, reqs.length); i++) void worker()
}
