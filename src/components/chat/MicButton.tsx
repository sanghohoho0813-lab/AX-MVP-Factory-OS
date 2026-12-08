/**
 * D-761 마이크 단추 — 누르면 듣기(파동), 다시 누르면 끝(✓). 받아 적기가 없는 브라우저에서는 그리지 않는다.
 */
import { Check, Mic, X } from 'lucide-react'
import type { MicInput } from '../../lib/useMicInput'

export function MicButton({ mic, testId, size = 'size-10', finishSends = false }: { mic: MicInput; testId: string; size?: string; /** ✓ 를 누르면 끝 + 바로 보내기(찾기 창처럼 보낼 단추가 따로 없는 곳) */ finishSends?: boolean }) {
  if (!mic.supported) return null
  return (
    <button
      type="button"
      onClick={mic.listening ? (finishSends ? mic.sendNow : mic.finish) : mic.start}
      aria-label={mic.listening ? '받아 적기 끝' : '말로 시키기'}
      aria-pressed={mic.listening}
      className={`tap inline-flex ${size} shrink-0 items-center justify-center rounded-full ${mic.listening ? 'bg-slate-900 text-white hover:bg-slate-700' : 'text-slate-600 hover:bg-slate-100'}`}
      data-testid={testId}
      data-listening={mic.listening ? '1' : '0'}
    >
      {mic.listening ? <Check aria-hidden="true" className="size-5" /> : <Mic aria-hidden="true" className="size-5" />}
    </button>
  )
}

/** 듣는 동안 [✕] — 받아 적은 말을 버리고 처음 글로 */
export function MicCancel({ mic, testId, size = 'size-10' }: { mic: MicInput; testId: string; size?: string }) {
  if (!mic.listening) return null
  return (
    <button type="button" onClick={mic.cancel} aria-label="받아 적기 취소" className={`tap inline-flex ${size} shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100`} data-testid={testId}>
      <X aria-hidden="true" className="size-5" />
    </button>
  )
}
