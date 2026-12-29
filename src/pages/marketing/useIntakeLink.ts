import { useCallback, useEffect, useRef, useState } from 'react'
import { INTAKE_CHANGED, loadIntakeLink, type IntakeLoad, type IntakeState } from '../../services/intakeLink'

/** 이 작업공간의 링크 상태 — 바뀜 알림 · 창으로 돌아올 때 다시 읽는다 */
export function useIntakeLink(workspaceId: string | null | undefined) {
  const [state, setState] = useState<IntakeState | null>(null)
  /** 읽는 중 · 읽음 · 이 작업공간에는 없음 · 잠깐 못 읽음 */
  const [status, setStatus] = useState<'loading' | IntakeLoad['status']>('loading')
  const alive = useRef(true)
  const refresh = useCallback(async () => {
    const r = await loadIntakeLink(workspaceId)
    if (!alive.current) return
    setStatus(r.status)
    if (r.status === 'ready') setState(r.state)
    else if (r.status === 'missing') setState(null)
  }, [workspaceId])
  useEffect(() => {
    alive.current = true
    setState(null)
    setStatus('loading')
    void refresh()
    const on = () => void refresh()
    const onVis = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    window.addEventListener(INTAKE_CHANGED, on)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      alive.current = false
      window.removeEventListener(INTAKE_CHANGED, on)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [refresh])
  return { state, setState, status, refresh }
}
