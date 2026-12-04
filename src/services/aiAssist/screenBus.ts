/**
 * D-712 화면 AI 신호 — 대표(2026-12-02) "왼쪽 메인 화면에서 AI 로 글을 썼으면 오른쪽 AI 에도 뜨게 · 백그라운드에서 뭐가 돌아가는지 보이게".
 *
 * 모든 AI 단추는 callAssist 를 지난다(D-629). 그 가운데 **가운데 화면에서 부른 것**(스레드 [AI로 완성 글 쓰기] · 1주일치 · 대본 …)은
 * 시작 · 끝 · 실패를 이 신호로 알린다 — 듣는 곳:
 *   - 그 화면의 오른쪽 대화 판(AiAssist) — '가운데에서 쓰는 중 · n초' → 끝나면 같은 대화에 한 턴
 *   - 한 일 기록(components/assistant/ScreenAiRecorder) — 그 화면 대화 기록 · AI 비서가 아는 'AI 한 일'
 * 대화창이 스스로 부른 것(오른쪽 판 · 자유 대화 · 오늘 대화창 · AI 비서)은 origin 'panel' 이라 알리지 않는다(이미 대화에 보인다).
 * 신호는 이 탭 안에서만(브라우저 이벤트) — 보낸 자료 · 물음은 싣지 않는다(답만).
 */
import type { AssistRun } from './client'

export const SCREEN_AI_EVENT = 'axmvp:screen-ai'
/** 그 화면 대화 기록에 넣을 때 단추 이름 앞에 붙는 말 — 오른쪽 판은 이 턴을 '내 말' 대신 '가운데 화면에서' 한 줄로 보인다 */
export const SCREEN_PREFIX = '가운데에서 · '
export const HISTORY_EVENT = 'axmvp:ai-history'
export const ACTIVITY_EVENT = 'axmvp:ai-activity'

interface Base {
  /** 요청 번호(callAssist 의 requestId) */
  id: string
  page: string
  assistId: string
  /** 그 화면 주소(업체 꼬리표 · 다시 열기) */
  path: string
  at: string
  /** D-746 이 글이 누구 일인지(주소에 업체가 없어도 — 스레드 · 릴스에 넣은 고객 사례) */
  clientId?: string
}
export type ScreenAiEvent = (Base & { phase: 'start' }) | (Base & { phase: 'done'; run: AssistRun }) | (Base & { phase: 'fail'; message: string })

const live = new Map<string, Base>()

/** 지금 가운데 화면에서 도는 AI 일(늦게 열린 판도 '쓰는 중' 을 보이게) */
export function liveScreenAi(page?: string): Base[] {
  return [...live.values()].filter((x) => !page || x.page === page)
}

export function emitScreenAi(e: ScreenAiEvent): void {
  if (e.phase === 'start') live.set(e.id, { id: e.id, page: e.page, assistId: e.assistId, path: e.path, at: e.at })
  else live.delete(e.id)
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent<ScreenAiEvent>(SCREEN_AI_EVENT, { detail: e }))
  } catch {
    // 알림을 못 보내도 AI 답은 그 화면에 그대로
  }
}

export function onScreenAi(fn: (e: ScreenAiEvent) => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  const h = (ev: Event) => fn((ev as CustomEvent<ScreenAiEvent>).detail)
  window.addEventListener(SCREEN_AI_EVENT, h)
  return () => window.removeEventListener(SCREEN_AI_EVENT, h)
}

export function currentPath(): string {
  if (typeof window === 'undefined') return ''
  return `${window.location.pathname}${window.location.search}`
}

/**
 * D-728 오른쪽 판(AI 도우미)이 **업체 화면**에서 받은 답 — 대표(2026-12-02) "어느 대화에서 하든 연결되고 기억하게".
 * 그 판의 대화 기록(이 브라우저)에는 판이 직접 넣고, 이 신호로는 'AI 한 일'(모든 기기 · 업체 꼬리표)에만 남긴다(ScreenAiRecorder).
 * 업체 꼬리표가 없는 화면 · 자유 대화(side)의 답은 남기지 않는다(듣는 쪽이 거른다). 답은 화면에 보이는 글(별칭을 되돌린 것)로.
 */
export const PANEL_AI_EVENT = 'axmvp:panel-ai'
export interface PanelAiEvent {
  run: AssistRun
  page: string
  assistId: string
  /** 단추 이름(직접 물으면 '직접 물어본 것') */
  label: string
  /** 직접 물어본 말(연락처를 가린 것 · 없으면 '') */
  ask: string
  path: string
  at: string
}

export function emitPanelAi(e: PanelAiEvent): void {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent<PanelAiEvent>(PANEL_AI_EVENT, { detail: e }))
  } catch {
    // 기록을 못 해도 판의 답은 그대로
  }
}

export function onPanelAi(fn: (e: PanelAiEvent) => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  const h = (ev: Event) => fn((ev as CustomEvent<PanelAiEvent>).detail)
  window.addEventListener(PANEL_AI_EVENT, h)
  return () => window.removeEventListener(PANEL_AI_EVENT, h)
}
