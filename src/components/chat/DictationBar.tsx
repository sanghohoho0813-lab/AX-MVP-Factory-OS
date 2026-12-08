/**
 * D-759 듣고 있어요 줄 — 흐르는 파동 · 지난 시간 · 조용하면 '말이 없어도 m:ss 더 기다려요'.
 * 오늘 대화창 · AI 비서 · 오른쪽 대화 판이 같은 줄을 쓴다(D-761 '어디서 말해도 같은 마이크').
 */
import { VoiceWave } from './VoiceWave'
import { clockOf } from '../../lib/dictation'

export function DictationBar({ speaking, elapsedMs, idleLeftMs, prefix }: { speaking: boolean; elapsedMs: number; idleLeftMs: number; /** data-testid 앞말('home-ask' → home-ask-listening …) */ prefix: string }) {
  return (
    <div className="flex flex-col gap-0.5 px-1.5 pb-1" data-testid={`${prefix}-listening`}>
      <div className="flex items-center gap-2">
        <VoiceWave speaking={speaking} className="flex-1" />
        <span className="t-meta shrink-0 font-semibold text-slate-600 tabular-nums" data-testid={`${prefix}-mic-time`}>
          {clockOf(elapsedMs)}
        </span>
      </div>
      <p className="t-meta text-slate-500" aria-live="polite" data-testid={`${prefix}-mic-hint`}>
        {idleLeftMs < 170_000 ? `말이 없어도 ${clockOf(idleLeftMs)} 더 기다려요` : '듣고 있어요 · 다 말하면 ✓'}
      </p>
    </div>
  )
}
