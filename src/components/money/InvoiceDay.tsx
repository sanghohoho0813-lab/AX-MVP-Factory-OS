/** D-1029 세금계산서 발행한 날 — 치는 도중의 날짜(0002년 · 12월 1일)를 저장하지 않게 칸을 떠날 때 한 번만. 지우기는 단추로 */
import { useState } from 'react'

const DAY = /^20\d{2}-\d{2}-\d{2}$/

export function InvoiceDay({ label, at, onSave }: { label: string; at: string; /** 'YYYY-MM-DD' · '' = 지움 */ onSave: (at: string) => void }) {
  const saved = at === 'none' ? '' : at
  const [day, setDay] = useState(saved)
  const commit = () => {
    if (DAY.test(day) && day !== saved) onSave(day)
    else setDay(saved)
  }
  return (
    <div className="t-sub flex flex-wrap items-center gap-2 font-medium text-slate-600">
      <label className="flex flex-wrap items-center gap-2">
        세금계산서 발행한 날
        <input
          type="date"
          aria-label={`${label} 세금계산서 발행한 날`}
          value={day}
          onChange={(e) => setDay(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          className="t-body h-11 rounded-(--radius-control) border border-slate-300 bg-white px-3 tabular-nums"
        />
      </label>
      {at && (
        <button type="button" onClick={() => onSave('')} className="tap min-h-10 text-slate-500 underline underline-offset-2" data-testid="fee-invoice-clear">
          {at === 'none' ? '발행 안 하는 돈 — 다시 챙기기' : '발행한 날 지우기'}
        </button>
      )}
    </div>
  )
}
