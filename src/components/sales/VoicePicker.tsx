/** 받은 후기 넣기(D-1058 · D-1066) — 제안서 한 장(구독 · 팀장)과 상품 · 제안의 제안서가 같이 쓴다. 허락하신 글만 보이고, 없으면 그리지 않는다 */
import { ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { VOICES_MAX, pickVoices, voicesOf } from '../../services/clientReviews'
import type { ClientOpsRecord } from '../../types/clientOps'

export function VoicePicker({ records, except, works, picked, onPicked }: { records: readonly ClientOpsRecord[]; /** 이 업체 후기는 빼고 */ except?: string; works: readonly string[]; picked: readonly string[]; onPicked: (keys: string[]) => void }) {
  const names = works.join('|')
  const voices = useMemo(() => voicesOf(records, { except, works: names.split('|').filter(Boolean) }), [records, except, names])
  const chosen = useMemo(() => pickVoices(records, picked, except), [records, picked, except])
  const [open, setOpen] = useState(false)
  const [full, setFull] = useState(false)
  if (!voices.length) return null
  const toggle = (key: string) => {
    setFull(false)
    const now = chosen.map((v) => v.key)
    if (now.includes(key)) return onPicked(now.filter((k) => k !== key))
    if (now.length >= VOICES_MAX) return setFull(true)
    onPicked([...now, key])
  }
  return (
    <div className="flex flex-col gap-1.5" data-testid="offer-voices">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="tap t-sub flex min-h-10 items-center gap-1 self-start font-semibold text-slate-700 hover:underline" data-testid="offer-voices-open">
        <ChevronRight aria-hidden="true" className={`size-4 ${open ? 'rotate-90' : ''}`} /> 받은 후기 넣기(선택){chosen.length > 0 ? ` · ${chosen.length}개 넣음` : ''}
      </button>
      {open && (
        <ul className="flex flex-col gap-1.5">
          {voices.slice(0, 5).map((v) => {
            const on = chosen.some((c) => c.key === v.key)
            return (
              <li key={v.key}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(v.key)}
                  className={`tap t-sub flex min-h-11 w-full flex-col gap-0.5 rounded-(--radius-control) border bg-white px-3 py-2 text-left break-keep [overflow-wrap:anywhere] ${on ? 'border-brand-600' : 'border-slate-200 hover:border-slate-400'}`}
                  data-testid="offer-voice"
                  data-on={on ? '1' : '0'}
                >
                  <span className="line-clamp-3 text-slate-800">
                    {on && <span aria-hidden="true">✓ </span>}“{v.text}”
                  </span>
                  <span className="text-slate-600">- {v.who}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {open && full && (
        <p role="status" className="t-sub text-warning-800">
          후기는 {VOICES_MAX}개까지 넣어요 — 넣은 것을 하나 빼면 바꿀 수 있어요.
        </p>
      )}
    </div>
  )
}
