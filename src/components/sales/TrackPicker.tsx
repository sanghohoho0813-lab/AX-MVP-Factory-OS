/** D-1099 함께한 결과 넣기 — 제안서 한 장과 상품 · 제안의 제안서가 같이 쓴다. 기록에 있는 것만 · 고른 것만 · 없으면 그리지 않는다 */
import { ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { RESULTS_MAX, pickTrack, trackItems } from '../../services/trackRecord'
import type { SubsidyBook } from '../../services/subsidyIncome'
import type { ClientOpsRecord } from '../../types/clientOps'

export function TrackPicker({ records, client, works, picked, onPicked, subsidy, note }: { records: readonly ClientOpsRecord[]; /** 제안을 받는 업체(이 업체 것은 세지 않는다) — 내 소개 한 장처럼 받는 분이 정해지지 않았으면 없음 */ client?: ClientOpsRecord; works: readonly string[]; picked: readonly string[]; onPicked: (keys: string[]) => void; /** 받은 고용지원금(D-1102) */ subsidy?: ReadonlyMap<string, SubsidyBook>; /** 아직 못 읽은 것이 있으면 그렇다고 */ note?: string }) {
  const names = works.join('|')
  const keep = picked.join('|')
  const items = useMemo(() => trackItems(records, { for: client, works: names.split('|').filter(Boolean), keep: keep.split('|').filter(Boolean), subsidy }), [records, client, names, keep, subsidy])
  const chosen = useMemo(() => pickTrack(items, picked), [items, picked])
  const [open, setOpen] = useState(false)
  const [full, setFull] = useState(false)
  if (!items.length) return null
  const toggle = (key: string) => {
    setFull(false)
    if (picked.includes(key)) return onPicked(picked.filter((k) => k !== key))
    if (chosen.length >= RESULTS_MAX) return setFull(true)
    // 지금은 기록에서 안 보이는 것(되돌린 일)은 자리가 모자랄 때만 놓는다
    const now = picked.length >= RESULTS_MAX ? chosen.map((x) => x.key) : picked
    onPicked([...now, key])
  }
  return (
    <div className="flex flex-col gap-1.5" data-testid="offer-track">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="tap t-sub flex min-h-10 items-center gap-1 self-start font-semibold text-slate-700 hover:underline" data-testid="offer-track-open">
        <ChevronRight aria-hidden="true" className={`size-4 ${open ? 'rotate-90' : ''}`} /> 함께한 결과 넣기(선택){chosen.length > 0 ? ` · ${chosen.length}개 넣음` : ''}
      </button>
      {open && (
        <>
          <p className="t-sub break-keep text-slate-600">업체 기록에 있는 것만 셌어요. 회사 이름은 나가지 않아요.{note ? ` ${note}` : ''}</p>
          <ul className="flex flex-col gap-1.5">
            {items.map((x) => {
              const on = chosen.some((c) => c.key === x.key)
              return (
                <li key={x.key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(x.key)}
                    className={`tap t-sub flex min-h-11 w-full flex-col justify-center gap-0.5 rounded-(--radius-control) border bg-white px-3 py-2 text-left break-keep [overflow-wrap:anywhere] ${on ? 'border-brand-600' : 'border-slate-200 hover:border-slate-400'}`}
                    data-testid="offer-track-item"
                    data-on={on ? '1' : '0'}
                    data-key={x.key}
                  >
                    <span className="text-slate-800">
                      {on && <span aria-hidden="true">✓ </span>}
                      {x.text}
                    </span>
                    {x.only && <span className="text-slate-500">{x.only} (여기에만 보여요)</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
      {open && full && (
        <p role="status" className="t-sub text-warning-800">
          {RESULTS_MAX}개까지 넣어요 — 넣은 것을 하나 빼면 바꿀 수 있어요.
        </p>
      )}
    </div>
  )
}
