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

/** D-849 되돌릴 것의 종류 — '방금 넣은 **할 일** 지워 줘' 처럼 무엇인지 말했을 때 */
export type UndoNoun = 'todo' | 'memo' | 'cost' | 'income' | 'money'
/** 되돌릴 일의 이름표 머리 — '할 일 2개 넣기 · 할 일 1개를 내일로 옮겼어요' · '… 업무 일기에 메모를 남겼어요' · '비용 적기 — 택시비' · '매출 적기 — …'(이름에 든 낱말로 헷갈리지 않게 머리만 본다) */
const NOUN_LABEL: Record<UndoNoun, RegExp> = { todo: /^할 일 \d+개/, memo: /메모를 남겼어요$|^메모/, cost: /^비용 (?:적기|고치기)/, income: /^매출 (?:적기|고치기)|^입금 확인/, money: /^비용 (?:적기|고치기)|^매출 (?:적기|고치기)|^입금 확인/ }

/**
 * D-849 말한 종류와 방금 한 일이 다르면 그 일의 이름 — 같거나 · 종류를 말하지 않았거나 · 되돌릴 것이 없으면 ''.
 * '방금 넣은 할 일 지워 줘' 라고 했는데 방금 한 일이 비용 적기면 그 비용을 되돌리지 않는다(말한 것과 다른 것을 지우지 않게).
 */
export function undoOther(noun: UndoNoun | '' | undefined, now = Date.now()): string {
  const e = peekUndo(now)
  return e && noun && !NOUN_LABEL[noun].test(e.label) ? e.label : ''
}

/** 되돌리고 무엇을 되돌렸는지 돌려준다 — 없으면 null · 못 되돌렸으면 던진다(D-1025 되돌릴 것은 남아 있어 다시 말하면 된다) */
export async function runLastUndo(now = Date.now()): Promise<string | null> {
  const e = peekUndo(now)
  if (!e) return null
  // 도는 동안 또 말해도 두 번 되돌리지 않게 먼저 비우고, 못 되돌렸으면 도로 넣는다
  last = null
  try {
    await e.run()
  } catch (cause) {
    if (!last) last = { ...e, at: now }
    throw cause
  }
  return e.label
}
