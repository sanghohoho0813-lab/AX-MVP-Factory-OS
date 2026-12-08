/**
 * D-759 듣고 있어요 파동 — 말로 적기를 켜면 막대가 오른쪽에서 왼쪽으로 흐른다(GPT · Claude 처럼).
 * 말소리를 알아들은 순간에는 크게, 조용할 때는 낮게 숨 쉬듯. 마이크 소리 크기를 따로 재지 않는다(휴대폰에서 받아 적기와 마이크가 부딪치지 않게) —
 * 받아 적기가 보내는 '말소리 들림' 신호로 움직인다. 움직임 줄이기를 켠 기기는 멈춘 막대.
 */
import { useEffect, useState } from 'react'

const BARS = 44
const quiet = () => 0.08 + Math.random() * 0.06

function reducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export function VoiceWave({ speaking, className = '' }: { speaking: boolean; className?: string }) {
  const [levels, setLevels] = useState<number[]>(() => Array.from({ length: BARS }, quiet))
  const [still] = useState(reducedMotion)
  useEffect(() => {
    if (still) return
    const id = setInterval(() => {
      setLevels((cur) => {
        const prev = cur[cur.length - 1] ?? 0.1
        const target = speaking ? 0.35 + Math.random() * 0.65 : quiet()
        return [...cur.slice(1), prev * 0.3 + target * 0.7]
      })
    }, 90)
    return () => clearInterval(id)
  }, [speaking, still])
  const shown = still ? levels.map((_, i) => (speaking ? 0.3 + 0.5 * Math.abs(Math.sin(i * 0.7)) : 0.12)) : levels
  return (
    <div aria-hidden="true" className={`flex h-8 min-w-0 items-center justify-end gap-[3px] overflow-hidden ${className}`} data-testid="voice-wave" data-speaking={speaking ? '1' : '0'}>
      {shown.map((v, i) => (
        <span key={i} className="w-[3px] shrink-0 rounded-full bg-slate-800 transition-[height] duration-100" style={{ height: `${Math.max(3, Math.round(v * 28))}px` }} />
      ))}
    </div>
  )
}
