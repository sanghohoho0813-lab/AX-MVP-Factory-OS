/**
 * D-1113 제안서에 '앞으로 1년' 넣기 — 이 회사에 돌아오는 날(1년 일정표 그대로)에서 고른다. 처음엔 아무것도 넣지 않는다.
 * 매달 받는 일이 있으면 '챙겨 드립니다' 로, 없으면 '미리 알아 두실 날' 로 나간다(맡지 않은 일을 약속하지 않는다).
 */
import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { ClientOpsRecord, OfferYearRow } from '../../types/clientOps'
import { yearText, yearWhen } from '../../services/offerYear'
import { OFFER_YEAR_MAX, isRhythm, sortYear } from '../../services/offerYearShape'
import { movedRows, offerYearBest, offerYearChoices, type OfferYearChoice } from '../../services/offerYearPick'
import { Button } from '../ui/Button'

export default function OfferYearPicker({ record, today, monthly, picked, onPicked }: { record: ClientOpsRecord; today: string; monthly: boolean; picked: readonly OfferYearRow[]; onPicked: (rows: OfferYearRow[]) => void }) {
  const choices = useMemo(() => offerYearChoices(record, today, monthly), [record, today, monthly])
  const best = useMemo(() => offerYearBest(choices), [choices])
  const [open, setOpen] = useState(false)
  const [full, setFull] = useState(false)
  // 매달 받는 일을 뺐으면 날짜 없는 약속은 종이에도 없다 — 세지 않는다
  const live = picked.filter((r) => monthly || !isRhythm(r))
  // 저장해 둔 줄이 지금 일정표에 없어도(지난 날 · 바뀐 기록) 뺄 수 있게 같이 보인다
  // 고른 줄은 저장한 그대로(종이에 나가는 날) — 지금 일정표와 다르면 아래에서 알린다
  const rows: OfferYearChoice[] = sortYear([...choices.filter((c) => !live.some((p) => p.key === c.key)), ...live])
  const moved = movedRows(live, choices)
  if (!rows.length) return null
  const on = (key: string) => live.some((p) => p.key === key)
  const toggle = ({ unsure: _, ...r }: OfferYearChoice) => {
    setFull(false)
    if (on(r.key)) return onPicked(live.filter((p) => p.key !== r.key))
    if (live.length >= OFFER_YEAR_MAX) return setFull(true)
    onPicked(sortYear([...live, r]))
  }
  return (
    <div className="flex flex-col gap-1.5" data-testid="offer-year">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="tap t-sub flex min-h-10 items-center gap-1 self-start font-semibold text-slate-700 hover:underline" data-testid="offer-year-open" data-guide="fn-offer-year">
        <ChevronRight aria-hidden="true" className={`size-4 ${open ? 'rotate-90' : ''}`} /> 앞으로 1년 넣기(선택){live.length > 0 ? ` · ${live.length}개 넣음` : ''}
      </button>
      {moved.length > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="offer-year-moved">
          <p className="t-sub min-w-0 flex-1 break-keep text-warning-800">
            날짜가 바뀌었어요 — {moved.slice(0, 3).map((m) => `${m.was.text} ${yearWhen(m.was.on, today)} → ${yearWhen(m.now.on, today)}`).join(' · ')}
          </p>
          <Button size="sm" variant="secondary" onClick={() => onPicked(sortYear(live.map((p) => moved.find((m) => m.was.key === p.key)?.now ?? p)))} data-testid="offer-year-refresh">
            새 날짜로 바꾸기
          </Button>
        </div>
      )}
      {open && (
        <>
          <p className="t-sub break-keep text-slate-600">
            {monthly ? "매달 받는 비용으로 무엇을 챙겨 드리는지 보여 주는 칸이에요. 계약하면 이 날들이 일정에 들어가요." : "이 회사에 돌아오는 날이에요. 매달 받는 일이 없으면 '미리 알아 두실 날' 로 나가요."}
          </p>
          {live.length === 0 && best.length > 1 && (
            <Button size="sm" variant="secondary" className="self-start" onClick={() => onPicked(best.map(({ unsure: _, ...r }) => r))} data-testid="offer-year-best">
              추천 {best.length}개 한 번에 넣기
            </Button>
          )}
          <ul className="flex flex-col gap-1.5">
            {rows.map((r) => (
              <li key={r.key}>
                <button
                  type="button"
                  aria-pressed={on(r.key)}
                  onClick={() => toggle(r)}
                  data-testid="offer-year-item"
                  data-on={on(r.key) ? '1' : '0'}
                  data-key={r.key}
                  className={`tap t-sub flex min-h-11 w-full items-center gap-2 rounded-(--radius-control) border bg-white px-3 py-2 text-left break-keep [overflow-wrap:anywhere] ${on(r.key) ? 'border-brand-600' : 'border-slate-200 hover:border-slate-400'}`}
                >
                  <span className="min-w-0 flex-1 text-slate-800">
                    {on(r.key) && <span aria-hidden="true">✓ </span>}
                    <b className="mr-1 tabular-nums">{yearWhen(r.on, today)}</b>{' '}
                    {yearText(r, monthly)}
                    {r.unsure && ' '}
                    {r.unsure && <span className="t-meta ml-1.5 text-slate-600">날짜는 확인해 보세요</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {open && full && (
        <p role="status" className="t-sub text-warning-800">
          {OFFER_YEAR_MAX}개까지 넣어요 — 넣은 것을 하나 빼면 바꿀 수 있어요.
        </p>
      )}
    </div>
  )
}
