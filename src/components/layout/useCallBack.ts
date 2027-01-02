/**
 * D-1136 전화하고 돌아왔는지 — 앱 뼈대의 가벼운 듣는 곳. 물을 것이 있을 때만 그 조각(CallBackHost)을 받는다.
 * live 가 꺼져도(방금 적었다) call 은 남긴다 — 저장한 뒤 이어서 뜨는 글 창이 조각과 함께 사라지지 않게.
 */
import { useEffect, useState } from 'react'
import { CALL_EVENT, callToAsk, markLeft, type CallBack } from '../../lib/callBack'

export interface CallAsk {
  call: CallBack
  live: boolean
}

export function useCallBack(on: boolean): CallAsk | null {
  const [ask, setAsk] = useState<CallAsk | null>(null)
  useEffect(() => {
    if (!on) return
    const look = () => {
      const v = callToAsk()
      setAsk((was) => (v ? (was?.live && was.call.at === v.at ? was : { call: was?.call.at === v.at ? was.call : v, live: true }) : was?.live ? { ...was, live: false } : was))
    }
    const onVisible = () => (document.visibilityState === 'hidden' ? markLeft() : look())
    // 통화하는 사이 휴대폰이 앱을 정리했으면 다시 켜질 때 묻는다
    onVisible()
    const gone = () => markLeft()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pagehide', gone)
    window.addEventListener(CALL_EVENT, look)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pagehide', gone)
      window.removeEventListener(CALL_EVENT, look)
    }
  }, [on])
  return on ? ask : null
}
