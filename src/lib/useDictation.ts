/**
 * D-759 말로 적기 — 조용해도 3분까지 기다리는 받아 적기(브라우저 받아 적기 · 서버 0 · AI 0).
 *
 *   const d = useDictation((text, why) => …)   // 끝났을 때 받아 적은 글 전부
 *   d.start() · d.stop() · d.cancel() · d.listening · d.text(확정) · d.interim(아직 듣는 중인 말) · d.speaking(방금 말소리)
 *
 * 규칙(다시 켜기 · 겹친 글 합치기 · 오류 말)은 dictation.ts 한 곳.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DICTATION_GRACE_MS, DICTATION_MAX_MS, DICTATION_QUICK_END_MS, dictationErrorText, joinSpoken, mergeFinals, shouldRestart } from './dictation'

type RecResults = ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>
interface Rec {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives?: number
  start: () => void
  stop: () => void
  abort?: () => void
  onresult: ((e: { results: RecResults }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error?: string }) => void) | null
  onspeechstart?: (() => void) | null
  onsoundstart?: (() => void) | null
}
type RecCtor = new () => Rec

function recCtor(): RecCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export type DictationEnd = 'user' | 'idle' | 'max' | 'error' | 'hidden'

/** 말소리를 들은 지 이만큼 안이면 '말하는 중'(파동이 크게) */
const SPEAKING_MS = 900

export function useDictation(onFinish: (text: string, why: DictationEnd) => void) {
  const Ctor = useMemo(recCtor, [])
  const [listening, setListening] = useState(false)
  const [text, setText] = useState('')
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const [now, setNow] = useState(0)
  const [voiceAt, setVoiceAt] = useState(0)
  const [startAt, setStartAt] = useState(0)
  const [heardAt, setHeardAt] = useState(0)
  const finishRef = useRef(onFinish)
  useEffect(() => {
    finishRef.current = onFinish
  }, [onFinish])
  const s = useRef({
    stopped: true,
    cancelled: false,
    fatal: false,
    why: 'user' as DictationEnd,
    startedAt: 0,
    lastHeard: 0,
    sessionAt: 0,
    quickEnds: 0,
    committed: '',
    finals: [] as string[],
    interim: '',
    rec: null as Rec | null,
    flush: 0 as ReturnType<typeof setTimeout> | 0,
  })

  const finish = useCallback(() => {
    const st = s.current
    if (st.flush) clearTimeout(st.flush)
    st.flush = 0
    const full = joinSpoken(st.committed, mergeFinals(st.finals), st.interim)
    const was = st.rec
    st.rec = null
    st.stopped = true
    st.finals = []
    st.interim = ''
    st.committed = ''
    setListening(false)
    setInterim('')
    setText('')
    if (was) {
      was.onresult = null
      was.onend = null
      was.onerror = null
    }
    if (!st.cancelled) finishRef.current(full, st.fatal ? 'error' : st.why)
  }, [])

  const open = useCallback(() => {
    const st = s.current
    if (!Ctor) return
    const r = new Ctor()
    r.lang = 'ko-KR'
    r.continuous = true
    r.interimResults = true
    try {
      r.maxAlternatives = 1
    } catch {
      /* 없는 브라우저 */
    }
    r.onresult = (e) => {
      if (st.rec !== r) return
      const finals: string[] = []
      let inter = ''
      for (let i = 0; i < e.results.length; i += 1) {
        const res = e.results[i]
        const t = res?.[0]?.transcript ?? ''
        if (res?.isFinal) finals.push(t)
        else inter += t
      }
      st.finals = finals
      st.interim = inter.trim()
      setText(joinSpoken(st.committed, mergeFinals(finals)))
      setInterim(st.interim)
      if (finals.some((f) => f.trim()) || st.interim) {
        const t = Date.now()
        st.lastHeard = t
        st.quickEnds = 0
        setVoiceAt(t)
        setHeardAt(t)
      }
    }
    r.onspeechstart = () => setVoiceAt(Date.now())
    r.onerror = (e) => {
      const { text: msg, fatal } = dictationErrorText(String(e?.error ?? ''))
      if (!fatal) return
      st.fatal = true
      setError(msg)
    }
    r.onend = () => {
      if (st.rec !== r) return
      // 이번 조각을 굳히고(듣던 말도) — 사람이 멈추지 않았으면 다시 켠다
      st.committed = joinSpoken(st.committed, mergeFinals(st.finals), st.interim)
      st.finals = []
      st.interim = ''
      setText(st.committed)
      setInterim('')
      const t = Date.now()
      if (t - st.sessionAt < DICTATION_QUICK_END_MS) st.quickEnds += 1
      if (shouldRestart({ stopped: st.stopped, now: t, startedAt: st.startedAt, lastHeard: st.lastHeard, quickEnds: st.quickEnds, fatal: st.fatal })) {
        setTimeout(() => {
          if (st.rec === r && !st.stopped) open()
        }, 120)
        return
      }
      if (!st.stopped && !st.fatal) {
        st.why = t - st.startedAt >= DICTATION_MAX_MS ? 'max' : t - st.lastHeard >= DICTATION_GRACE_MS ? 'idle' : 'error'
        if (st.why === 'error') setError('받아 적기가 계속 끊겨요 — 잠시 뒤 다시 눌러 주세요')
      }
      finish()
    }
    st.rec = r
    st.sessionAt = Date.now()
    try {
      r.start()
    } catch {
      st.fatal = true
      setError('받아 적기를 시작하지 못했어요 — 다시 눌러 주세요')
      finish()
    }
  }, [Ctor, finish])

  const start = useCallback(() => {
    const st = s.current
    if (!Ctor || !st.stopped) return
    const t = Date.now()
    Object.assign(st, { stopped: false, cancelled: false, fatal: false, why: 'user', startedAt: t, lastHeard: t, quickEnds: 0, committed: '', finals: [], interim: '' })
    setError('')
    setText('')
    setInterim('')
    setNow(t)
    setStartAt(t)
    setHeardAt(t)
    setVoiceAt(0)
    setListening(true)
    open()
  }, [Ctor, open])

  /** 멈추고 받아 적은 글을 넘긴다 — 마지막 말이 굳을 때까지 잠깐(최대 1.2초) 기다린다 */
  const stop = useCallback(
    (why: DictationEnd = 'user') => {
      const st = s.current
      if (st.stopped) return
      st.stopped = true
      st.why = why
      const r = st.rec
      if (!r) return finish()
      try {
        r.stop()
      } catch {
        return finish()
      }
      st.flush = setTimeout(finish, 1200)
    },
    [finish],
  )

  /** 멈추고 받아 적은 글은 버린다 */
  const cancel = useCallback(() => {
    const st = s.current
    if (st.stopped && !st.rec) return
    st.stopped = true
    st.cancelled = true
    const r = st.rec
    try {
      if (r?.abort) r.abort()
      else r?.stop()
    } catch {
      /* 이미 끝남 */
    }
    finish()
  }, [finish])

  // 시계 — 지난 시간 · 남은 기다림 · 말하는 중(파동) · 3분 · 10분 지나면 멈춤
  useEffect(() => {
    if (!listening) return
    const id = setInterval(() => {
      const st = s.current
      const t = Date.now()
      setNow(t)
      if (st.stopped) return
      if (t - st.startedAt >= DICTATION_MAX_MS) stop('max')
      else if (t - st.lastHeard >= DICTATION_GRACE_MS) stop('idle')
    }, 250)
    const away = () => {
      if (document.visibilityState === 'hidden') stop('hidden')
    }
    document.addEventListener('visibilitychange', away)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', away)
    }
  }, [listening, stop])

  // 화면을 떠나면 마이크를 끈다
  useEffect(
    () => () => {
      const st = s.current
      st.cancelled = true
      st.stopped = true
      try {
        st.rec?.abort?.()
      } catch {
        /* 이미 끝남 */
      }
    },
    [],
  )

  return {
    supported: !!Ctor,
    listening,
    text,
    interim,
    error,
    clearError: () => setError(''),
    speaking: listening && now - voiceAt < SPEAKING_MS,
    elapsedMs: listening ? Math.max(0, now - startAt) : 0,
    /** 말이 없을 때 앞으로 기다리는 시간 */
    idleLeftMs: listening ? Math.max(0, DICTATION_GRACE_MS - (now - heardAt)) : DICTATION_GRACE_MS,
    start,
    stop,
    cancel,
  }
}
