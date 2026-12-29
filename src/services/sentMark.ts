/**
 * D-1022 '무엇을 보고 고친 것인가' 를 어림하지 않게 — 저장하려고 넘긴 기록에 보이지 않는 표시를 달아 둔다.
 *
 * 화면은 저장이 끝나기 전에도 방금 고친 기록({...record, …})을 이어 고친다. 표시는 그렇게 이어 만든 기록에도 따라가므로,
 * 다음 저장은 '앞에 넘긴 것에서 무엇이 달라졌나' 를 그대로 안다(완료 → 바로 진행 중처럼 되돌린 고침도 놓치지 않는다).
 * 표시는 심볼이라 저장(JSON) · 견주기 · 화면에 나오지 않는다.
 */
const MARK = Symbol('sent')
type Marked = { [MARK]?: number }

let seq = 0

export interface SentMemory<T extends object> {
  /** 이 기록이 이어받은 표시(없으면 0) — 새 표시를 달기 전에 읽는다 */
  markOf(record: T): number
  /** 저장하려고 넘기는 이 기록에 새 표시 · 넘긴 내용을 기억한다 */
  mark(record: T, sent: T): number
  /** 그 표시로 넘겼던 내용(저장이 실패했거나 오래돼 잊었으면 undefined) */
  sentBy(mark: number): T | undefined
  /** 저장이 실패했다 — 그 고침은 저장된 적이 없으니 다음 저장이 함께 싣는다 */
  forget(mark: number): void
  clear(): void
}

export function sentMemory<T extends object>(max = 60): SentMemory<T> {
  const kept = new Map<number, T>()
  return {
    markOf: (record) => (record as Marked)[MARK] ?? 0,
    mark(record, sent) {
      seq += 1
      try {
        ;(record as Marked)[MARK] = seq
      } catch {
        return 0 // 얼려 둔 기록 — 표시 없이(예전처럼 어림으로)
      }
      kept.set(seq, sent)
      while (kept.size > max) {
        const oldest = kept.keys().next().value
        if (oldest === undefined) break
        kept.delete(oldest)
      }
      return seq
    },
    sentBy: (mark) => (mark ? kept.get(mark) : undefined),
    forget: (mark) => void kept.delete(mark),
    clear: () => kept.clear(),
  }
}

/** from 을 바탕으로 만든 새 기록에도 표시를 잇는다(합치기처럼 칸을 하나씩 새로 만드는 곳) */
export function carryMark<T extends object>(from: object, to: T): T {
  const mark = (from as Marked)[MARK]
  if (mark) (to as Marked)[MARK] = mark
  return to
}
