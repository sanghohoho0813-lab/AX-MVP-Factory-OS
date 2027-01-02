/**
 * D-1014 상담 신청에 남긴 말(또는 대표 고민) 한 줄 — 전화하기 전 · 만나기 전에 보이는 곳마다 같은 모양.
 * 길면 앞부분만 → 누르면 다 보인다. 화면에만 — 고객에게 보내는 글에는 넣지 않는다.
 */
import { useState } from 'react'
import { leftWords, shortWords, type LeftWords } from '../../services/leftWords'
import type { ClientOpsRecord } from '../../types/clientOps'

export function LeftWordsLine({ record, max = 60, className = '' }: { record: ClientOpsRecord; max?: number; className?: string }) {
  return <SaidLine said={leftWords(record)} max={max} className={className} />
}

/** 읽어 둔 글만 아는 곳(보낼 안내 판 · 오늘 약속 줄) — 없으면 아무것도 그리지 않는다 */
export function SaidLine({ said, max = 60, className = '' }: { said: LeftWords | null | undefined; max?: number; className?: string }) {
  const [all, setAll] = useState(false)
  if (!said) return null
  const { label, text, picked } = said
  const { short, cut } = shortWords(text, max)
  const line = text && (
    <p className={`t-sub min-w-0 [overflow-wrap:anywhere] break-keep text-slate-700 ${picked ? '' : className}`} data-testid="left-words">
      <span className="font-semibold text-slate-600">{label}</span> “{all ? text : short}”
      {cut && (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="tap ml-1.5 font-semibold text-brand-700 hover:underline" data-testid="left-words-more">
          {all ? '접기' : '다 보기'}
        </button>
      )}
    </p>
  )
  if (!picked) return line
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 ${className}`}>
      <p className="t-sub min-w-0 [overflow-wrap:anywhere] break-keep text-slate-700" data-testid="ask-picked">
        <span className="font-semibold text-slate-600">신청할 때 고른 것</span> {picked}
      </p>
      {line}
    </div>
  )
}

/** D-1023 누구 소개로 온 분인지 — '정가람 대표님 (가람정밀) 소개'. 화면에만(고객에게 보내는 글에는 넣지 않는다) */
export function FromLine({ from, className = '' }: { from: string | null | undefined; className?: string }) {
  if (!from) return null
  return (
    <p className={`t-sub min-w-0 [overflow-wrap:anywhere] break-keep text-slate-700 ${className}`} data-testid="referred-from">
      <span className="font-semibold text-slate-600">소개</span> {from}
    </p>
  )
}
