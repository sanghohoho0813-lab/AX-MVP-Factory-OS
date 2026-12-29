import { useCallback, useRef } from 'react'

/**
 * 한 기록을 차례대로 저장한다 (D-120).
 *
 * 칸마다 바로 저장하는 화면에서, 응답이 늦게 온 예전 저장이 새로 고친 값을 덮던 문제를 막는다.
 *  - 같은 id 를 저장하는 중에 또 고치면, 끝난 뒤 '가장 새 값' 으로 한 번 더 저장한다(가운데 값은 건너뛴다).
 *  - 늦게 온 예전 응답은 onSaved 로 넘기지 않는다 — 화면에는 늘 가장 새 값이 남는다.
 * 돌려주는 함수는 저장이 됐으면 true, 실패하면 false(onError 가 먼저 불린다).
 * D-1025 저장 중에 또 누른 사람도 그 저장이 끝난 진짜 결과를 받는다(예전엔 바로 true — 아직 저장 전인데 '됐다' 고 알렸다).
 */
export function useSerialSave<T extends { id: string }>(
  save: (record: T) => Promise<T>,
  onSaved: (saved: T) => void,
  onError: (cause: unknown, id: string) => void,
  /** D-1025 저장 중에 또 고쳐서 한 번 더 저장하는 동안, 앞의 것은 이미 저장됐다 — 뒤 저장이 실패해도 앞 것까지 되돌리지 않게 */
  onStep?: (saved: T) => void,
): (next: T) => Promise<boolean> {
  const latest = useRef(new Map<string, T>())
  const running = useRef(new Map<string, Promise<boolean>>())
  const cb = useRef({ save, onSaved, onError, onStep })
  cb.current = { save, onSaved, onError, onStep }

  return useCallback((next: T): Promise<boolean> => {
    const id = next.id
    latest.current.set(id, next)
    const already = running.current.get(id)
    if (already) return already
    const run = (async (): Promise<boolean> => {
      await Promise.resolve() // running 에 먼저 걸고 시작한다
      try {
        for (;;) {
          const target = latest.current.get(id)
          if (!target) return true
          const saved = await cb.current.save(target)
          if (latest.current.get(id) === target) {
            latest.current.delete(id)
            cb.current.onSaved(saved)
            return true
          }
          cb.current.onStep?.(saved)
        }
      } catch (cause) {
        latest.current.delete(id)
        cb.current.onError(cause, id)
        return false
      } finally {
        running.current.delete(id)
      }
    })()
    running.current.set(id, run)
    return run
  }, [])
}
