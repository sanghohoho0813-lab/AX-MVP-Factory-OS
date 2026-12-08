/**
 * D-769 '방금 거 취소해 줘' — 마지막으로 말(글)로 한 일 하나를 되돌린다.
 * 할 일 넣기 · 끝내기 · 미루기 · 메모 · 비용 적기가 여기에 '되돌리는 법' 을 남긴다(이 탭 안 · 5분).
 * 되돌린 뒤에는 비운다 — 같은 일을 두 번 되돌리지 않는다.
 */
export interface UndoEntry {
  /** '할 일 2개 넣기' · '비용 적기 — 주유비' */
  label: string
  run: () => Promise<void>
  at: number
}

const KEEP_MS = 5 * 60 * 1000
let last: UndoEntry | null = null

export function rememberUndo(label: string, run: () => Promise<void>, now = Date.now()): void {
  last = { label: label.slice(0, 60), run, at: now }
}

/** 화면의 [되돌리기] 로 이미 되돌렸으면 지운다 */
export function forgetUndo(run?: () => Promise<void>): void {
  if (!run || last?.run === run) last = null
}

export function peekUndo(now = Date.now()): UndoEntry | null {
  if (last && now - last.at > KEEP_MS) last = null
  return last
}

/** 되돌리고 무엇을 되돌렸는지 돌려준다 — 없으면 null */
export async function runLastUndo(now = Date.now()): Promise<string | null> {
  const e = peekUndo(now)
  if (!e) return null
  last = null
  await e.run()
  return e.label
}
