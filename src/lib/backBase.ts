/**
 * D-1063 앱을 막 연 첫 화면에서도 휴대폰 뒤로가기가 창부터 닫게.
 *
 * 라우터의 막기(backToClose)는 앞에 방문 기록이 있어야 뒤로가기를 받을 수 있다. 홈 화면 아이콘으로 열면 앞 기록이 없어
 * 약속 결과를 적다가 뒤로가기를 누르면 창이 아니라 앱이 닫혔다(적던 글도 함께).
 * 그래서 휴대폰에서 새로 열 때만 밑에 한 칸을 깔아 둔다 — 그 칸까지 물러나면(열린 창 없음) 한 번 더 물러나 예전처럼 나간다.
 * 밑칸의 번호는 -1 — 첫 화면은 그대로 0 이라 '앱 안에서 왔나'(idx > 0) 를 보는 곳은 바뀌지 않는다.
 */
import { hasOpenLayer } from './backToClose'

const BASE = 'ax-base'
const keyNow = () => (window.history.state as { key?: string } | null)?.key

export function putBackBase(): void {
  if (typeof window === 'undefined') return
  try {
    if (window.top !== window.self) return
    const phone = window.matchMedia('(max-width: 640px)').matches || window.matchMedia('(display-mode: standalone)').matches
    // 새로 고침 · 앞뒤로 온 것은 번호가 이미 있다
    if (phone && typeof (window.history.state as { idx?: number } | null)?.idx !== 'number') {
      // 주소 값(?appt=1 같은 '창 열기')은 밑칸에 남기지 않는다 — 물러났을 때 그 창이 다시 열리지 않게
      const here = window.location.href
      window.history.replaceState({ usr: null, key: BASE, idx: -1 }, '', window.location.pathname)
      window.history.pushState({ usr: null, key: 'first', idx: 0 }, '', here)
    }
    window.addEventListener('popstate', () => {
      if (keyNow() !== BASE || hasOpenLayer()) return
      // '저장 안 한 내용' 막기가 되돌려 놓았으면 이미 밑칸이 아니다
      window.setTimeout(() => {
        if (keyNow() === BASE && !hasOpenLayer()) window.history.back()
      }, 60)
    })
  } catch {
    // 막아 둔 브라우저 — 예전 그대로
  }
}
