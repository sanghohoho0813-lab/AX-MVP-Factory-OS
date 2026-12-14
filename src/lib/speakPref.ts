/**
 * D-770 말로 시킨 답 소리로 듣기 — 대표(2026-12-08 최종 목표): "음성 하나로 OS 안에서 할 수 있는 모든 것이 컨트롤되게."
 *  - 켜 두면 말 · 글로 시킨 일의 결과 한 줄(카드 머리 글)을 소리로 읽는다. 브라우저에 있는 읽기 기능만 쓴다(외부로 보내는 것 0 · AI 아님).
 *  - 기본은 끔(밖에서 갑자기 소리가 나지 않게). 설정 › 계정 · 보기 '답 소리로 듣기' 또는 "답은 소리로 읽어 줘" 라고 말해서 켠다. 이 브라우저에 기억.
 *  - 사람 이름 · 전화가 든 줄은 읽지 않는다(업체 한 줄은 머리 글에 그 값을 쓰지 않는다 — clientCommand).
 */
import { useSyncExternalStore } from 'react'

export type SpeakMode = 'off' | 'on'

const KEY = 'axmvp.speak.mode'
const EVENT = 'axmvp:speak-mode'

export function readSpeakMode(): SpeakMode {
  try {
    return localStorage.getItem(KEY) === 'on' ? 'on' : 'off'
  } catch {
    return 'off'
  }
}

export function writeSpeakMode(mode: SpeakMode) {
  try {
    if (mode === 'on') localStorage.setItem(KEY, 'on')
    else localStorage.removeItem(KEY)
  } catch {
    /* 못 적어도 이번 화면에서는 따른다 */
  }
  if (mode === 'off') stopSpeaking()
  try {
    window.dispatchEvent(new Event(EVENT))
  } catch {
    /* 창이 없으면 넘어간다 */
  }
}

export function useSpeakMode(): SpeakMode {
  return useSyncExternalStore(
    (l) => {
      window.addEventListener(EVENT, l)
      window.addEventListener('storage', l)
      return () => {
        window.removeEventListener(EVENT, l)
        window.removeEventListener('storage', l)
      }
    },
    readSpeakMode,
    () => 'off',
  )
}

/** 이 브라우저가 소리로 읽을 수 있나 */
export const canSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function'

/** 읽기 좋게 — 기호를 쉼으로 · 괄호 안 설명은 그대로 · 200자까지 */
export function speakable(text: string): string {
  return String(text ?? '')
    .replace(/\s*[—–·•]\s*/g, ', ')
    .replace(/[()[\]'"‘’“”]/g, ' ')
    .replace(/\s*,\s*(?:,\s*)*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
}

/**
 * D-788 긴 답(AI · 규칙 정리)에서 소리로 읽을 앞머리 — 꾸밈 기호 · 목록 표시를 빼고 첫 두 문장 · 160자까지.
 * 전화처럼 보이는 숫자가 든 줄은 읽지 않는다(밖에서 소리로 나가지 않게).
 */
export function answerSpeech(text: string, max = 160): string {
  const lines = String(text ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:#{1,6}\s*|[-*•·]\s+|\d+[.)]\s+|>\s*)/, '').replace(/\*\*|__|`/g, '').trim())
    .filter((l) => l && !/\d{2,4}[-.\s]\d{3,4}[-.\s]\d{4}/.test(l))
  const sentences = lines
    .join(' ')
    .split(/(?<=[.!?。])\s+/)
    .map((x) => x.trim())
    .filter(Boolean)
  let out = ''
  for (const x of sentences.slice(0, 2)) {
    if (out && out.length + x.length + 1 > max) break
    out = out ? `${out} ${x}` : x
  }
  return out.slice(0, max)
}

export function stopSpeaking() {
  try {
    if (canSpeak()) window.speechSynthesis.cancel()
  } catch {
    /* 읽기 기능이 없으면 넘어간다 */
  }
}

let primed = false
/**
 * 휴대폰(특히 아이폰)은 사람이 누른 그 순간에 한 번 소리를 내야 그 뒤에 온 결과를 읽을 수 있다.
 * 보내기 · 마이크를 누를 때 소리 없는 한 마디로 길을 열어 둔다(켜져 있을 때만 · 한 번).
 */
export function primeSpeech() {
  if (primed || readSpeakMode() !== 'on' || !canSpeak()) return
  primed = true
  try {
    const u = new window.SpeechSynthesisUtterance(' ')
    u.volume = 0
    u.lang = 'ko-KR'
    window.speechSynthesis.speak(u)
  } catch {
    /* 못 열어도 읽기는 그대로 시도한다 */
  }
}

/** 한국어 목소리가 있으면 그것으로(없으면 기기 기본 — lang 만 한국어) */
function koreanVoice(): SpeechSynthesisVoice | null {
  try {
    return window.speechSynthesis.getVoices().find((v) => /^ko(?:[-_]|$)/i.test(v.lang)) ?? null
  } catch {
    return null
  }
}

/** D-943 방금 읽은(꺼져 있었으면 읽었을) 답 한 줄 — '다시 말해 줘 · 방금 뭐라고 했어'. 이 탭 메모리에만(저장하지 않는다) */
let lastSaid = ''
export const lastSpeech = (): string => lastSaid

/** 켜져 있을 때만 읽는다(force 면 설정과 상관없이 — 단추로 눌렀을 때) */
export function speakResult(text: string, force = false): boolean {
  const say = speakable(text)
  if (say) lastSaid = say
  if (!force && readSpeakMode() !== 'on') return false
  if (!say || !canSpeak()) return false
  try {
    // 읽는 중일 때만 끊는다 — 끊자마자 읽으라고 하면 새 말까지 같이 끊기는 브라우저가 있다
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) window.speechSynthesis.cancel()
    const u = new window.SpeechSynthesisUtterance(say)
    u.lang = 'ko-KR'
    u.rate = 1.05
    const voice = koreanVoice()
    if (voice) u.voice = voice
    window.speechSynthesis.speak(u)
    return true
  } catch {
    return false
  }
}
