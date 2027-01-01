/**
 * 날짜 칸 하나 — 연도를 손으로 고치는 동안 값이 지워지지 않게.
 *  '2028' 을 치는 동안 브라우저는 '0002-03-15' → '0020-…' 를 차례로 낸다. 그때마다 옛 값으로 되돌리면 칸이 비고, 그 빈 값이 '지웠다' 로 저장됐다.
 *  치는 중인 값은 칸이 들고 있다가 온전한 날이 됐을 때만 넘긴다. 지우기(clearable)는 칸이 정말 빈 때만 — 덜 친 날은 떠날 때 저장된 날로 돌아간다.
 */
import { useState, type InputHTMLAttributes } from 'react'

export function DayInput({ value, max = '2099-12-31', onDay, clearable = false, ...rest }: { value: string | null | undefined; /** 지난 날만 받는 칸이면 오늘 */ max?: string; onDay: (day: string) => void; /** 비우면 빈 값을 넘긴다 */ clearable?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'max' | 'onChange' | 'onBlur' | 'type'>) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      {...rest}
      type="date"
      value={draft ?? value ?? ''}
      max={max}
      onChange={(e) => {
        const v = e.target.value
        setDraft(v)
        if (/^20\d{2}-\d{2}-\d{2}$/.test(v) && v <= max) onDay(v)
        else if (v === '' && clearable && value && !e.target.validity.badInput) onDay('')
      }}
      onBlur={() => setDraft(null)}
    />
  )
}
