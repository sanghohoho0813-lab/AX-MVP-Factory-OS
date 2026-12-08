/**
 * D-763 말로 할 일 넣기 — 바로 넣기(기본) · 확인하고 넣기.
 * 대표(2026-12-08): "올려 달라고 하면 그냥 물어보지 말고 바로 올렸으면 — 아니면 그것마저도 개인 설정할 수 있게."
 *  - 바로 넣기: '일정에 … 넣어 줘' 를 말하면 판 없이 바로 할 일로 넣고, 넣은 판에 [되돌리기] · [일정에서 보기]
 *  - 확인하고 넣기: 예전처럼 '이렇게 넣을게요' 판 → [넣기]
 * 설정 › 계정 · 보기에서 고른다. 이 브라우저에 기억한다(기본값은 저장하지 않는다).
 */
import { useSyncExternalStore } from 'react'

export type VoiceTodoMode = 'auto' | 'confirm'

const KEY = 'axmvp.voiceTodo.mode'
const EVENT = 'axmvp:voice-todo-mode'

/** 확인하고 넣기로 바꿔 둔 것이 아니면 바로 넣기(값이 없거나 못 읽으면 바로) */
export function readVoiceTodoMode(): VoiceTodoMode {
  try {
    return localStorage.getItem(KEY) === 'confirm' ? 'confirm' : 'auto'
  } catch {
    return 'auto'
  }
}

export function writeVoiceTodoMode(mode: VoiceTodoMode) {
  try {
    if (mode === 'confirm') localStorage.setItem(KEY, 'confirm')
    else localStorage.removeItem(KEY)
  } catch {
    /* 못 적어도 이번 화면에서는 따른다 */
  }
  try {
    window.dispatchEvent(new Event(EVENT))
  } catch {
    /* 창이 없으면 넘어간다 */
  }
}

export function useVoiceTodoMode(): VoiceTodoMode {
  return useSyncExternalStore(
    (l) => {
      window.addEventListener(EVENT, l)
      window.addEventListener('storage', l)
      return () => {
        window.removeEventListener(EVENT, l)
        window.removeEventListener('storage', l)
      }
    },
    readVoiceTodoMode,
    () => 'auto',
  )
}
