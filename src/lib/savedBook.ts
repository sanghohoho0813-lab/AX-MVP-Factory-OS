/**
 * D-1025 화면을 먼저 바꾸고 저장하는 곳의 '저장된 마지막 기록'.
 *
 * 끊긴 채 체크 둘을 연달아 누르면, 앞 저장이 실패할 때는 화면이 이미 다음 것이라 되돌리지 못하고, 뒤 저장이 실패할 때는
 * '저장 안 된 첫 번째 체크' 로 되돌렸다 — 저장되지 않은 것이 저장된 것처럼 남았다. 되돌릴 곳은 늘 저장된 기록이다.
 */
export interface SavedBook<T extends { id: string }> {
  /** 저장을 시작하며 — 그 전 기록(먼저 시작한 저장이 있으면 그때의 저장된 기록을 그대로 쓴다) */
  start: (before: T) => void
  /** 저장됐다 */
  done: (saved: T) => void
  /** 저장이 안 됐다 — 되돌릴 기록 */
  back: (id: string) => T | undefined
}

export function savedBook<T extends { id: string }>(): SavedBook<T> {
  const book = new Map<string, { saved: T; open: number }>()
  const close = (id: string) => {
    const b = book.get(id)
    if (!b) return undefined
    b.open -= 1
    if (b.open <= 0) book.delete(id)
    return b.saved
  }
  return {
    start: (before) => {
      const b = book.get(before.id)
      if (b) b.open += 1
      else book.set(before.id, { saved: before, open: 1 })
    },
    done: (saved) => {
      const b = book.get(saved.id)
      if (b) b.saved = saved
      close(saved.id)
    },
    back: close,
  }
}
