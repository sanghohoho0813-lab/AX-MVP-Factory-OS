import { useCallback, useRef, useState } from 'react'

/**
 * D-1068 못 읽은 것을 '없음' 이라고 하지 않는다 — 이 작업공간 자료를 아직 한 번도 읽지 못했는지.
 * 한 번 읽은 뒤에 다시 읽다 실패한 것은 여기 해당하지 않는다(화면에 있던 것을 그대로 두고 알림만 띄운다).
 */
export function useMissedRead(workspaceId: string | null) {
  const readFor = useRef<string | null | undefined>(undefined)
  const [missed, setMissed] = useState(false)
  const done = useCallback(() => {
    readFor.current = workspaceId
    setMissed(false)
  }, [workspaceId])
  /** 처음 읽기에 실패했으면 true — 화면이 알림 대신 '다시 불러오기' 판을 그린다 */
  const fail = useCallback(() => {
    const first = readFor.current !== workspaceId
    if (first) setMissed(true)
    return first
  }, [workspaceId])
  return { missed, done, fail }
}
