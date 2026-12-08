/**
 * D-802 말로 하는 화면 손짓 — 브라우저가 하는 일 그대로(뒤로 · 앞으로 · 새로 고침 · 인쇄 · 맨 위 · 맨 아래).
 * 말 읽기는 services/command/navCommand. 저장하는 것이 없어 되돌리기도 없다.
 */
import type { NavAct } from '../services/command/navCommand'

export function runNavAct(act: NavAct): void {
  if (typeof window === 'undefined') return
  const behavior: ScrollBehavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
  if (act === 'back') window.history.back()
  else if (act === 'forward') window.history.forward()
  else if (act === 'reload') window.location.reload()
  // 질문칸이 비고 알림이 그려진 다음에 인쇄 창이 뜨게 한 박자 쉰다
  else if (act === 'print') window.setTimeout(() => window.print(), 250)
  else if (act === 'top') window.scrollTo({ top: 0, behavior })
  else window.scrollTo({ top: document.documentElement.scrollHeight, behavior })
}

/** 길잡이가 넘긴 것 따라가기 — 손짓이면 손짓, 아니면 그 화면으로(오른쪽 대화 판 · 모듈 대화창 · 찾기가 같이 쓴다) */
export function followHandoff(hand: { path: string; nav?: NavAct }, navigate: (path: string) => void): void {
  if (hand.nav) runNavAct(hand.nav)
  else navigate(hand.path)
}
