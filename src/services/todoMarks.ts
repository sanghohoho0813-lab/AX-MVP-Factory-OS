/**
 * D-755 할 일 중요 표시 — 대표(2026-12-07): "급한 거는 눌러서 색깔이 딱 바뀌었으면 — 박스 전체 말고 구석에라도 색으로 표시.
 * 1번부터 5번까지 적은 순서대로 나오긴 하는데 뭐가 제일 급한지 눈에 잘 안 들어온다."
 *
 *  - 할 일 창에서 색 하나(빨강 · 주황 · 파랑 · 초록)를 고르고 [저장] 을 누르면 그 할 일 칸 오른쪽 끝에 짧은 세로 꼬리표(달력 칸 줄엔 색 점).
 *    D-756(대표 2026-12-07): 구석 삼각형 대신 책 옆에 붙이는 플래그처럼 — 칸 밖으로 살짝 나온 짧은 직사각형.
 *    박스를 칠하지 않는다(박스 색 하나 규칙) · 변 전체를 칠하는 한쪽 테두리도 아니다(D-483) — 따로 붙인 꼬리표 하나.
 *    색 고르기는 창의 다른 칸처럼 '고친 내용' — 매일 고정 · 다른 칸과 상관없이 [저장] 으로 붙는다(예전엔 [저장] 이 꺼져 있어 안 붙은 것처럼 보였다).
 *  - 순서는 그대로(적은 순서 번호 — D-158). 표시는 눈에 띄게만.
 *  - 기억: 이 기기(axmvp.todo.marks — 사람별 금고로 옮겨진다) + 로그인했으면 내 클라우드 설정(본인만 · services/preferences/marksSync).
 *    업무 일기 표는 고치지 않는다(DB 변경 0). 표시를 지운 것도 다른 기기로 가게 '지움' 을 때와 함께 남긴다.
 */
import { useSyncExternalStore } from 'react'
import { readRaw, writeRaw } from '../storage/localStore'

export type MarkColor = 'red' | 'orange' | 'blue' | 'green'

export const MARK_COLORS: readonly MarkColor[] = ['red', 'orange', 'blue', 'green']

export const MARK_LABEL: Record<MarkColor, string> = { red: '빨강', orange: '주황', blue: '파랑', green: '초록' }

/** 꼬리표 · 점 · 고르는 칩의 색(테마에 있는 단계) */
export const MARK_BG: Record<MarkColor, string> = { red: 'bg-danger-500', orange: 'bg-orange-500', blue: 'bg-sky-500', green: 'bg-emerald-500' }

export interface MarkItem {
  /** null = 지움(다른 기기에도 지워지게 남긴 표시) */
  color: MarkColor | null
  /** 마지막으로 바꾼 때(ISO) — 두 기기가 다르면 새것 */
  at: string
}
export type TodoMarks = Record<string, MarkItem>

const KEY = 'axmvp.todo.marks'
export const MARKS_CHANGED_EVENT = 'axmvp:todo-marks'
/** 이보다 오래 손대지 않은 '지움' 은 정리한다 */
const KEEP_CLEARED_DAYS = 90

const EMPTY: TodoMarks = {}
let cache: TodoMarks | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

const isColor = (v: unknown): v is MarkColor => typeof v === 'string' && (MARK_COLORS as readonly string[]).includes(v)

export function parseMarks(v: unknown): TodoMarks {
  const out: TodoMarks = {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out
  for (const [id, it] of Object.entries(v as Record<string, unknown>)) {
    if (!id || !it || typeof it !== 'object') continue
    const c = (it as { color?: unknown }).color
    const at = (it as { at?: unknown }).at
    if (c !== null && !isColor(c)) continue
    out[id] = { color: c, at: typeof at === 'string' ? at : '' }
  }
  return out
}

export function readMarks(): TodoMarks {
  if (cache) return cache
  try {
    const raw = readRaw(KEY)
    cache = raw ? parseMarks(JSON.parse(raw)) : EMPTY
  } catch {
    cache = EMPTY
  }
  return cache
}

function writeMarks(next: TodoMarks, quiet = false) {
  cache = next
  try {
    writeRaw(KEY, JSON.stringify(next))
  } catch {
    // 기억만 못 할 뿐 이번 화면에서는 보인다
  }
  emit()
  if (!quiet && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(MARKS_CHANGED_EVENT))
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === KEY) {
      cache = null
      emit()
    }
  })
}

export function useTodoMarks(): TodoMarks {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    readMarks,
    () => EMPTY,
  )
}

/** 지금 표시된 색(없으면 null) */
export const markOf = (marks: TodoMarks, id: string): MarkColor | null => marks[id]?.color ?? null

/** 표시 바꾸기 — null 이면 지움 */
export function setMark(id: string, color: MarkColor | null, now = new Date()): void {
  if (!id) return
  const cur = readMarks()
  if ((cur[id]?.color ?? null) === color) return
  const cutoff = new Date(now.getTime() - KEEP_CLEARED_DAYS * 86_400_000).toISOString()
  const next: TodoMarks = {}
  for (const [k, v] of Object.entries(cur)) if (k !== id && (v.color !== null || v.at >= cutoff)) next[k] = v
  next[id] = { color, at: now.toISOString() }
  writeMarks(next)
}

/** 다른 기기에서 적은 표시를 이 기기에 */
export function applyMarks(next: TodoMarks): void {
  writeMarks(next, true)
}

/** 두 기기의 표시 맞추기 — 할 일마다 새로 바꾼 쪽. toLocal · toCloud: 그쪽에 새로 적어야 하면 true */
export function mergeMarks(local: TodoMarks, cloud: TodoMarks): { merged: TodoMarks; toLocal: boolean; toCloud: boolean } {
  const merged: TodoMarks = {}
  for (const id of new Set([...Object.keys(local), ...Object.keys(cloud)])) {
    const a = local[id]
    const b = cloud[id]
    merged[id] = !a ? b : !b ? a : a.at >= b.at ? a : b
  }
  const key = (x: TodoMarks) => JSON.stringify(Object.entries(x).sort(([p], [q]) => p.localeCompare(q)))
  const m = key(merged)
  return { merged, toLocal: key(local) !== m, toCloud: key(cloud) !== m }
}
