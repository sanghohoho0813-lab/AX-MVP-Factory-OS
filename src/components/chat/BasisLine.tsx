/**
 * D-1114 AI 답 아래 한 줄 — 이 답에 같이 보낸 '확인한 기준'(법 · 고시 · 공고)이 무엇인지.
 * AI 가 한 말을 고객에게 그대로 옮기기 전에, 사람이 어느 문서의 기준인지 보고 열어 볼 수 있게. 보낸 것이 없으면 아무것도 그리지 않는다.
 */
import { useState } from 'react'
import { ChevronDown, ScrollText } from 'lucide-react'
import type { RuleSource } from '../../services/ruleFacts'

const day = (ymd: string): string => `${Number(ymd.slice(0, 4))}.${Number(ymd.slice(5, 7))}.${Number(ymd.slice(8, 10))}`

export function BasisLine({ basis, testId = 'ai-basis' }: { basis?: readonly RuleSource[]; testId?: string }) {
  const [open, setOpen] = useState(false)
  if (!Array.isArray(basis) || basis.length === 0) return null
  // 올해 기준을 확인하지 못한 참고는 '확인해 둔 기준' 으로 세지 않는다
  const sure = basis.filter((b) => !b.soft).length
  return (
    <div className="w-full min-w-0" data-testid={testId} data-count={basis.length}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="tap t-meta inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-full px-1.5 text-left font-semibold text-slate-600 hover:bg-slate-100 md:min-h-8"
        data-testid={`${testId}-open`}
      >
        <ScrollText aria-hidden="true" className="size-3.5 shrink-0 text-slate-500" />
        <span className="min-w-0 break-keep">{sure > 0 ? `확인해 둔 기준 ${sure}건을 같이 봤어요` : '올해 기준은 아직 확인 전이에요'}</span>
        <ChevronDown aria-hidden="true" className={`size-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? (
        <ul className="t-meta mt-0.5 flex flex-col gap-1 pl-6 text-slate-700">
          {basis.map((b) => (
            <li key={b.name} className="break-keep [overflow-wrap:anywhere]">
              {b.url && /^https:\/\//.test(b.url) ? (
                <a href={b.url} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">
                  {b.name}
                </a>
              ) : (
                b.name
              )}
              {b.on ? <span className="text-slate-500"> · {day(b.on)} 확인</span> : b.soft ? <span className="text-slate-500"> · 참고</span> : null}
            </li>
          ))}
          <li className="break-keep text-slate-500">다른 숫자는 AI 가 아는 범위예요. 고객에게 말하기 전에 확인해 주세요.</li>
        </ul>
      ) : null}
    </div>
  )
}
