/**
 * D-1136 전화하고 돌아왔는지 — 앱 뼈대의 가벼운 듣는 곳. 물을 것이 있을 때만 그 조각(CallBackHost)을 받는다.
 */
import { useEffect, useState } from 'react'
import { callToAsk, markLeft, type CallBack } from '../../lib/callBack'

export function useCallBack(on: boolean): CallBack | null {
  const [call, setCall] = useState<CallBack | null>(null)
  useEffect(() => {
    if (!on) return
    const look = () => {
      if (document.visibilityState === 'hidden') return markLeft()
      const v = callToAsk()
      if (v) setCall((was) => (was?.at === v.at ? was : v))
    }
    // 통화하는 사이 휴대폰이 앱을 정리했으면 다시 켜질 때 묻는다
    look()
    document.addEventListener('visibilitychange', look)
    const gone = () => markLeft()
    window.addEventListener('pagehide', gone)
    return () => {
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('pagehide', gone)
    }
  }, [on])
  return on ? call : null
}
