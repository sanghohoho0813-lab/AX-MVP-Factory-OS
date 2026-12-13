/**
 * D-906 먼저 알려 주기 — 앱 뼈대가 부르는 작은 훅. 설정을 켜고 브라우저가 허락한 기기에서만 알림 조각(services/notify/notifier)을 받아 돌린다.
 * 끈 기기 · 로그인 화면은 아무것도 더 받지 않는다(뼈대 무게 그대로).
 */
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { notifyPermission, useNotifyPref } from '../../lib/notifyPref'

export function useNotifier(workspaceId: string | null, enabled: boolean) {
  const pref = useNotifyPref()
  const navigate = useNavigate()
  const navRef = useRef(navigate)
  useEffect(() => {
    navRef.current = navigate
  }, [navigate])
  const run = enabled && pref.on && notifyPermission() === 'granted'
  useEffect(() => {
    if (!run) return
    let alive = true
    let stop: (() => void) | null = null
    void import('../../services/notify/notifier')
      .then((m) => {
        if (alive) stop = m.startNotifier({ workspaceId, navigate: (url) => navRef.current(url) })
      })
      .catch(() => undefined)
    return () => {
      alive = false
      stop?.()
    }
  }, [run, workspaceId])
}
