/**
 * D-761 어디서 말해도 같은 마이크 — 입력칸 하나에 '말로 적기'(조용해도 3분 · 파동)를 붙이는 손잡이.
 *   const mic = useMicInput(text, setText, (full) => send(full))
 *   입력칸 value={mic.liveText} readOnly={mic.listening} · 단추 <MicButton mic={mic} /> · 듣는 줄 <DictationBar … />
 * 듣는 중 [보내기] = mic.sendNow() — 마지막 말이 굳으면 그 글로 보낸다.
 */
import { useEffect, useRef, useState } from 'react'
import { useDictation, type DictationEnd } from './useDictation'
import { joinSpoken } from './dictation'
import { useToast } from '../components/ui/toastContext'

export function useMicInput(text: string, setText: (t: string) => void, onSend?: (full: string) => void) {
  const { showToast } = useToast()
  const [base, setBase] = useState('')
  const sendAfter = useRef(false)
  const sendRef = useRef(onSend)
  useEffect(() => {
    sendRef.current = onSend
  }, [onSend])
  const dict = useDictation((said: string, why: DictationEnd) => {
    const full = joinSpoken(base, said)
    setText(full)
    if (why === 'idle') showToast('3분 동안 말이 없어 받아 적기를 멈췄어요 — 적은 글은 그대로예요')
    else if (why === 'max') showToast('10분이 지나 받아 적기를 멈췄어요 — 이어서 말하려면 마이크를 다시 눌러 주세요')
    else if (why === 'hidden') showToast('화면을 벗어나 받아 적기를 멈췄어요 — 적은 글은 그대로예요')
    if (sendAfter.current) {
      sendAfter.current = false
      if (full.trim()) sendRef.current?.(full)
    }
  })
  const { error, clearError } = dict
  useEffect(() => {
    if (!error) return
    showToast(error)
    clearError()
  }, [error, clearError, showToast])
  return {
    supported: dict.supported,
    listening: dict.listening,
    speaking: dict.speaking,
    elapsedMs: dict.elapsedMs,
    idleLeftMs: dict.idleLeftMs,
    liveText: dict.listening ? joinSpoken(base, dict.text, dict.interim) : text,
    start: () => {
      setBase(text)
      sendAfter.current = false
      dict.start()
    },
    /** 듣기 끝(글은 칸에) */
    finish: () => dict.stop('user'),
    /** 버리고 처음 글로 */
    cancel: () => {
      sendAfter.current = false
      dict.cancel()
      setText(base)
    },
    /** 듣는 중 [보내기] — 끝 + 보내기 */
    sendNow: () => {
      sendAfter.current = true
      dict.stop('user')
    },
  }
}

export type MicInput = ReturnType<typeof useMicInput>
