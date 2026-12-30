/**
 * 적던 글 — 탭을 바꾸거나 다른 화면에 다녀와도 이 브라우저 탭 안에서는 남는다 (D-125)
 *
 * 미팅 메모(D-120)와 같은 방식: sessionStorage 라 이 탭 안에서만 산다(다른 사람 · 다른 기기로 가지 않는다).
 * 저장이 되면 clear() 로 지운다. 저장 공간이 없어도 화면은 평소처럼 돈다.
 */
import { useCallback, useRef, useState } from 'react'

function read<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

/** 남겨 둔 것이 있나(그 안의 값으로 판단) — 접어 둔 칸을 펼친 채 보일지 정할 때 */
export function keptDraft<T>(key: string): T | null {
  return read<T | null>(key, null)
}
/** 남긴다 — 빈 것이면 지운다 */
export function keepDraft(key: string, value: Record<string, unknown>): void {
  if (!Object.keys(value).length) return forgetDraft(key)
  try {
    sessionStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* 저장 공간이 없어도 화면은 돈다 */
  }
}
/** 남겨 둔 것을 지운다 — 저장이 끝난 뒤 그 칸 밖에서 */
export function forgetDraft(key: string): void {
  try {
    sessionStorage.removeItem(key)
  } catch {
    /* 무시 */
  }
}

export function useSessionDraft<T>(key: string, fallback: T): [T, (next: T) => void, () => void] {
  const [value, setValue] = useState<T>(() => read(key, fallback))
  // 다른 업체로 바뀌면(열쇠가 바뀌면) 그 업체의 적던 글로
  const [seenKey, setSeenKey] = useState(key)
  if (seenKey !== key) {
    setSeenKey(key)
    setValue(read(key, fallback))
  }
  const set = useCallback(
    (next: T) => {
      setValue(next)
      try {
        const empty = next === '' || next === null || (Array.isArray(next) && next.length === 0)
        if (empty) sessionStorage.removeItem(key)
        else sessionStorage.setItem(key, JSON.stringify(next))
      } catch {
        /* 저장 공간이 없어도 화면은 돈다 */
      }
    },
    [key],
  )
  const clear = useCallback(() => {
    setValue(fallback)
    try {
      sessionStorage.removeItem(key)
    } catch {
      /* 무시 */
    }
    // fallback 은 부르는 쪽의 고정 값(빈 글 등)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return [value, set, clear]
}

/**
 * 여러 칸짜리 적던 것(회사 사정 · 제안 고르던 상품) — 저장된 값과 다를 때만 남긴다.
 * set 은 값 또는 (앞 값 → 새 값) 함수를 받는다. 저장된 값과 같아지면 남긴 것을 지운다.
 */
export function useDraftState<T>(key: string, saved: T): [T, (u: T | ((prev: T) => T)) => void, () => void] {
  const [value, setValue] = useState<T>(() => read<T | null>(key, null) ?? saved)
  // D-1048 저장하는 사이 칸이 화면에서 내려가도(목록을 다시 읽느라) 남긴 글은 지워지게 — 화면 값과 따로 센다
  const now = useRef(value)
  const write = (v: T | null) => {
    try {
      if (v === null) sessionStorage.removeItem(key)
      else sessionStorage.setItem(key, JSON.stringify(v))
    } catch {
      /* 무시 */
    }
  }
  const set = (u: T | ((prev: T) => T)) => {
    const v = typeof u === 'function' ? (u as (p: T) => T)(now.current) : u
    now.current = v
    write(JSON.stringify(v) === JSON.stringify(saved) ? null : v)
    setValue(v)
  }
  const reset = () => {
    write(null)
    now.current = saved
    setValue(saved)
  }
  return [value, set, reset]
}
