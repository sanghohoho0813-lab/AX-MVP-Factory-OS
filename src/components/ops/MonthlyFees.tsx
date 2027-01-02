/**
 * D-1019 매달 받는 돈(자문료 · 기장료) — 수금 탭의 묶음 한 칸 · 넣는 창 · 고치는 창.
 *
 * 달마다 수금 항목 한 줄이지만 화면에는 한 묶음으로 보인다(열두 줄을 늘어놓지 않는다) — 받을 날이 된 달만 줄로 나온다.
 * 규칙은 services/monthlyFee 한 곳. 받은 달은 여기서 고치거나 지우지 않는다.
 */
import { useState, type ReactNode } from 'react'
import { ChevronDown, Pencil } from 'lucide-react'
import type { ClientOpsRecord, FeeItem } from '../../types/clientOps'
import { EVERY, EVERY_WORD, termGuess, termLag, withEvery, type Every, type TermSide } from '../../services/feeEvery'
import {
  LAST_DAY,
  addYm,
  countUntil,
  dayWord,
  defaultCount,
  maxCount,
  monthlyDues,
  monthlyEnding,
  monthlyLabel,
  monthlySeries,
  monthOf,
  moreCount,
  newMonthlyId,
  nextFirst,
  withMonthly,
  withMonthlyAmount,
  withMonthlyDay,
  withMonthlyMore,
  withoutMonthlyFrom,
  ymOfDay,
  type MonthlyDraft,
  type MonthlySeries,
} from '../../services/monthlyFee'
import { contractEnd, termStart } from '../../services/contractRenewal'
import { formatKrw, formatKrwCompact } from '../../lib/format'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { InlineConfirm } from '../ui/InlineConfirm'
import { AmountField } from './opsControls'

type Save = (next: ClientOpsRecord) => void | boolean | Promise<boolean | void>

const money = (n: number) => formatKrwCompact(n) || formatKrw(n)
const chip = (on: boolean) =>
  `tap t-sub inline-flex min-h-10 items-center rounded-full border px-3 py-1.5 font-semibold ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400'}`
const field = 't-body h-11 rounded-(--radius-control) border border-slate-300 bg-white px-3 text-slate-900'
const ymText = (ym: string, today: string) => `${ym.slice(0, 4) === today.slice(0, 4) ? '' : `${ym.slice(0, 4)}년 `}${Number(ym.slice(5, 7))}월`
const dText = (d: string, today: string) => `${ymText(d.slice(0, 7), today)} ${Number(d.slice(8, 10))}일`

/** 매달 며칠 — 1 ~ 30일 · 말일 */
export function MonthDaySelect({ value, onChange, label = '받는 날' }: { value: number | null; onChange: (day: number | null) => void; label?: string }) {
  return (
    <select aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={field} data-testid="monthly-day">
      <option value="">며칠</option>
      {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
        <option key={d} value={d}>
          {d}일
        </option>
      ))}
      <option value={LAST_DAY}>말일</option>
    </select>
  )
}

/** 몇 달에 한 번 받나 — 제안서 · 계약 완료 창의 한 줄에서 고른다 */
export function EverySelect({ value, label, onChange }: { value: Every; label: string; onChange: (every: Every) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value) as Every)} className={field} data-testid="every-select">
      {EVERY.map((e) => (
        <option key={e} value={e}>
          {EVERY_WORD[e]}
        </option>
      ))}
    </select>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="t-sub font-medium text-slate-700">{label}</span>
      {children}
    </div>
  )
}

const NAMES: Record<Every, readonly string[]> = { 1: ['자문료', '기장료', '관리 수수료'], 3: ['자문료', '관리 수수료'], 6: ['자문료', '사후관리비'], 12: ['조정료', '자문료', '사후관리비'] }
/** 몇 번 받을지 고르는 칩 */
const SPANS: Record<Every, readonly number[]> = { 1: [6, 12, 24], 3: [4, 8, 12], 6: [2, 4, 6], 12: [1, 3, 5] }
/** 무엇의 값을 받나 — 받는 달을 고르면 어느 때 치인지를 그대로 보인다 */
const sidesOf = (every: Every): readonly TermSide[] => (every === 3 || every === 6 ? [false, 'here', true] : [false, true])
const sideText = (side: TermSide, every: Every, first: string): string =>
  every === 1 ? (side ? '지난달 치를 받아요' : '그달 치를 받아요') : `${monthlyLabel('', `${first}-01`, side, every).trim().replace(/분$/, '')} 치를 받아요`
const oneWord = (every: Every): string => (every === 1 ? '한 달' : '한 번')

/** 넣는 창 — 몇 달에 한 번 · 이름 · 금액 · 며칠 · 언제부터 언제까지 */
export function MonthlyFeeSheet({ record, today, onSave, onClose }: { record: ClientOpsRecord; today: string; onSave: Save; onClose: () => void }) {
  // 창을 열 때 한 번 — 저장을 두 번 눌러도 · 답을 못 받고 다시 눌러도 한 벌
  const [key] = useState(() => newMonthlyId())
  const [every, setEvery] = useState<Every>(1)
  // 간격은 묶음 열쇠에 적힌다
  const id = withEvery(key, every)
  const [name, setName] = useState('자문료')
  const [amount, setAmount] = useState(0)
  const [day, setDay] = useState<number | null>(null)
  const [firstPick, setFirst] = useState('')
  const [side, setSide] = useState<TermSide | null>(null)
  const end = contractEnd(record.contract)
  const [span, setSpan] = useState<number | 'end'>(end > today ? 'end' : defaultCount(1))
  const [busy, setBusy] = useState(false)
  const auto = nextFirst(today, day ?? 1)
  const first = firstPick || auto
  const start = termStart(record.contract)
  // 분기 끝 달 말일에 받으면 그 분기 치로 먼저 골라 둔다
  const guess = termGuess(first, day ?? 1, every)
  const prev = side !== null && sidesOf(every).includes(side) ? side : guess
  const untilEnd = day ? countUntil(first, day, end, prev, every, start) : 0
  const count = span === 'end' ? untilEnd : span
  const draft: MonthlyDraft = { id, name, amount, day: day ?? 1, first, count, prev }
  const dues = day ? monthlyDues(draft) : []
  // 일곱 달 계약에 석 달 치를 세 번 — 마지막 치가 계약 뒤까지 간다
  const lastTerm = every === 3 || every === 6 ? (dues.length ? addYm(ymOfDay(dues[dues.length - 1]), every - 1 - termLag(prev, every)) : '') : ''
  const overrun = span === 'end' && lastTerm > ymOfDay(end) ? `계약은 ${dText(end, today)}에 끝나는데 마지막 ${monthlyLabel('', dues[dues.length - 1], prev, every).trim()}은 그 뒤까지예요 — 맞는지 봐 주세요.` : ''
  const ready = !!name.trim() && amount > 0 && !!day && dues.length > 0
  const same = monthlySeries(record, today).find((s) => s.name === name.trim() && s.next)

  const save = async () => {
    if (!ready || busy) return
    setBusy(true)
    const ok = await onSave(withMonthly(record, draft))
    setBusy(false)
    if (ok !== false) onClose()
  }

  return (
    <BottomSheet
      title={`${EVERY_WORD[every]} 받는 돈`}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          {ready && (
            <p className="t-sub break-keep text-slate-700" data-testid="monthly-preview">
              <b className="text-slate-900">{monthlyLabel(name.trim(), dues[0], prev, every)}</b> {dText(dues[0], today)} → <b className="text-slate-900">{monthlyLabel('', dues[dues.length - 1], prev, every).trim()}</b> {dText(dues[dues.length - 1], today)} · {dues.length}번 · 모두 {money(amount * dues.length)}
            </p>
          )}
          <Button variant="primary" className="w-full" onClick={() => void save()} disabled={!ready || busy} data-testid="monthly-save">
            {busy ? '저장 중…' : ready ? '넣기' : amount > 0 ? '며칠에 받는지 고르세요' : `${oneWord(every)} 금액을 적으세요`}
          </Button>
        </div>
      }
    >
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4" data-testid="monthly-sheet">
        <Row label="얼마마다 받나요">
          <div className="flex flex-wrap gap-1.5" data-testid="monthly-every">
            {EVERY.map((e) => (
              <button
                key={e}
                type="button"
                aria-pressed={every === e}
                onClick={() => {
                  setEvery(e)
                  setSpan(end > today && countUntil(first, day ?? 1, end, prev, e, start) > 0 ? 'end' : defaultCount(e))
                  if (Object.values(NAMES).flat().includes(name.trim())) setName(NAMES[e][0])
                }}
                className={chip(every === e)}
              >
                {EVERY_WORD[e]}
              </button>
            ))}
          </div>
        </Row>
        <Row label="무엇을 받나요">
          <div className="flex flex-wrap gap-1.5">
            {NAMES[every].map((n) => (
              <button key={n} type="button" aria-pressed={name.trim() === n} onClick={() => setName(n)} className={chip(name.trim() === n)}>
                {n}
              </button>
            ))}
          </div>
          <input value={name} maxLength={30} aria-label="이름" onChange={(e) => setName(e.target.value)} className={field} />
          {same && <span className="t-sub break-keep text-warning-800">이미 '{same.name}' {EVERY_WORD[same.every]} {money(same.amount)}이 있어요 — 금액이 바뀐 것이면 그 칸의 [고치기] 에서 바꾸세요.</span>}
        </Row>
        <AmountField id="monthly-amount" label={`${oneWord(every)} 금액(원)`} value={amount} onChange={setAmount} />
        <Row label="언제 받나요">
          <div className="flex flex-wrap items-center gap-2">
            {every === 1 && <span className="t-body text-slate-700">매달</span>}
            {every === 1 && <MonthDaySelect value={day} onChange={setDay} />}
            <select aria-label="처음 받는 달" value={first} onChange={(e) => setFirst(e.target.value === auto ? '' : e.target.value)} className={field} data-testid="monthly-first">
              {Array.from({ length: 19 }, (_, i) => addYm(ymOfDay(today), i - 6)).map((ym) => (
                <option key={ym} value={ym}>
                  {ymText(ym, today)}{every === 1 ? '부터' : ''}
                </option>
              ))}
            </select>
            {every !== 1 && <MonthDaySelect value={day} onChange={setDay} />}
            {every !== 1 && <span className="t-body break-keep text-slate-700">부터 {EVERY_WORD[every]}</span>}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="어느 때 치">
            {sidesOf(every).map((p) => (
              <button key={String(p)} type="button" aria-pressed={prev === p} onClick={() => setSide(p)} className={chip(prev === p)}>
                {sideText(p, every, first)}
              </button>
            ))}
          </div>
        </Row>
        <Row label="언제까지">
          <div className="flex flex-wrap gap-1.5" data-testid="monthly-span">
            {end > today && (
              <button type="button" aria-pressed={span === 'end'} onClick={() => setSpan('end')} className={chip(span === 'end')}>
                계약 끝({dText(end, today)})까지
              </button>
            )}
            {SPANS[every].map((n) => (
              <button key={n} type="button" aria-pressed={span === n} onClick={() => setSpan(n)} className={chip(span === n)}>
                {n}번
              </button>
            ))}
          </div>
          {span !== 'end' && <span className="t-meta break-keep text-slate-500">마지막 {every === 1 ? '달' : '때'}이 다가오면 이어 받을지 물어봐요.</span>}
          {overrun && <span className="t-sub break-keep text-warning-800" data-testid="monthly-overrun">{overrun}</span>}
          {span === 'end' && !!day && untilEnd === 0 && <span className="t-sub break-keep text-warning-800">계약이 끝나기 전에 받는 날이 없어요 — 몇 번 받을지 고르세요.</span>}
        </Row>
      </fieldset>
    </BottomSheet>
  )
}

/** 이어 넣는 달에도 영업자 몫이 같이 간다 — 안 주기로 했으면 그 줄에서 지우게 */
export function AgentLine({ s }: { s: Pick<MonthlySeries, 'agentFee' | 'agentName' | 'every'> }) {
  return (
    <span className="t-meta break-keep text-slate-500" data-testid="monthly-agent">
      영업자 {s.agentName ? `${s.agentName} ` : ''}몫 {s.every === 1 ? '달마다' : '받을 때마다'} {money(s.agentFee)}도 같이 넣어요 — 안 주기로 했으면 그 줄에서 지우세요.
    </span>
  )
}

/** 고치는 창 — 금액 바꾸기 · 이어 넣기 · 그만 받기. 받은 달은 그대로 둔다 */
export function MonthlyEditSheet({ record, id, today, onSave, onClose }: { record: ClientOpsRecord; id: string; today: string; onSave: Save; onClose: () => void }) {
  const s = monthlySeries(record, today).find((x) => x.id === id)
  const open = s?.fees.filter((f) => !f.receivedAt) ?? []
  const later = open.find((f) => f.dueDate > today) ?? open[0]
  const [amount, setAmount] = useState(s?.amount ?? 0)
  const [from, setFrom] = useState(later ? monthOf(later) : '')
  const [day, setDay] = useState<number | null>(s?.day ?? null)
  const [dayFrom, setDayFrom] = useState(later ? monthOf(later) : '')
  const [stopFrom, setStopFrom] = useState(later ? monthOf(later) : '')
  const [more, setMore] = useState(() => (s ? Math.min(moreCount(s, contractEnd(record.contract), termStart(record.contract)) || defaultCount(s.every), maxCount(s.every)) : defaultCount(1)))
  const [busy, setBusy] = useState(false)
  if (!s) return null
  const run = async (next: ClientOpsRecord) => {
    if (busy || next === record) return
    setBusy(true)
    const ok = await onSave(next)
    setBusy(false)
    if (ok !== false) onClose()
  }
  const months = (value: string, onChange: (ym: string) => void, label: string, testId: string) => (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={field} data-testid={testId}>
      {open.map((f) => (
        <option key={f.id} value={monthOf(f)}>
          {ymText(monthOf(f), today)}부터
        </option>
      ))}
    </select>
  )
  // 바꿀 것이 있을 때만 — 첫 달 금액과 같아도 그 뒤 달이 다르면 되돌릴 수 있게
  const priced = withMonthlyAmount(record, id, from, amount)
  const redated = day ? withMonthlyDay(record, id, dayFrom, day) : record
  const stopCount = open.filter((f) => monthOf(f) >= stopFrom).length
  return (
    <BottomSheet title={`${s.name} · ${EVERY_WORD[s.every]} ${money(s.amount)}`} onClose={onClose}>
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5" data-testid="monthly-edit">
        <p className="t-sub break-keep text-slate-600">
          {s.every === 1 ? '매달' : `${EVERY_WORD[s.every]} 받는 달`} {dayWord(s.day)} · {s.fees.length}번 중 {s.got}번 받음 · 마지막 {dText(s.last, today)}
        </p>
        {open.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="t-card text-slate-900">{oneWord(s.every)} 금액 바꾸기</h3>
            <AmountField id="monthly-edit-amount" label="새 금액(원)" value={amount} onChange={setAmount} />
            <div className="flex flex-wrap items-center gap-2">
              {months(from, setFrom, '어느 달부터', 'monthly-amount-from')}
              <Button variant="primary" disabled={busy || priced === record} onClick={() => void run(priced)} data-testid="monthly-amount-save">
                바꾸기
              </Button>
            </div>
          </section>
        )}
        {open.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="t-card text-slate-900">받는 날 바꾸기</h3>
            <div className="flex flex-wrap items-center gap-2">
              {months(dayFrom, setDayFrom, '어느 달부터 받는 날', 'monthly-day-from')}
              <span className="t-body text-slate-700">{s.every === 1 ? '매달' : '받는 달'}</span>
              <MonthDaySelect value={day} onChange={setDay} />
              <Button disabled={busy || redated === record} onClick={() => void run(redated)} data-testid="monthly-day-save">
                바꾸기
              </Button>
            </div>
          </section>
        )}
        <section className="flex flex-col gap-2">
          <h3 className="t-card text-slate-900">이어 넣기</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="몇 번 더" value={more} onChange={(e) => setMore(Number(e.target.value))} className={field} data-testid="monthly-more-count">
              {[...new Set([more, ...(s.every === 1 ? [3, 6, 12, 24] : SPANS[s.every])])].sort((a, b) => a - b).map((n) => (
                <option key={n} value={n}>
                  {n}번 더
                </option>
              ))}
            </select>
            <Button disabled={busy} onClick={() => void run(withMonthlyMore(record, id, more, today))} data-testid="monthly-more-save">
              {ymText(addYm(s.lastYm, s.every), today)}부터 이어 넣기
            </Button>
          </div>
          {s.agentFee > 0 && <AgentLine s={s} />}
        </section>
        {open.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="t-card text-slate-900">그만 받기</h3>
            <p className="t-sub break-keep text-slate-600">고른 달부터 아직 안 받은 줄을 뺍니다. 받은 달과 그 앞의 못 받은 달은 남아요.</p>
            <div className="flex flex-wrap items-center gap-2">
              {months(stopFrom, setStopFrom, '어느 달부터 그만', 'monthly-stop-from')}
              <InlineConfirm question={`${stopCount}번 빼고 그만 받을까요?`} label="그만 받기" confirmLabel="네, 뺍니다" icon={null} onConfirm={() => void run(withoutMonthlyFrom(record, id, stopFrom))} testId="monthly-stop" />
            </div>
          </section>
        )}
      </fieldset>
    </BottomSheet>
  )
}

/** 수금 탭의 묶음 한 칸 — 받을 날이 된 달만 줄로 · 나머지는 [달마다 보기] */
export function MonthlyBlock({
  record,
  series: s,
  today,
  onSave,
  line,
}: {
  record: ClientOpsRecord
  series: MonthlySeries
  today: string
  onSave: Save
  /** 한 달 줄(입금 확인 · 고치기) — 수금 탭의 줄 그대로 */
  line: (fee: FeeItem) => ReactNode
}) {
  const [all, setAll] = useState(false)
  const [edit, setEdit] = useState(false)
  const [busy, setBusy] = useState(false)
  const ending = monthlyEnding(record, today).some((x) => x.id === s.id)
  const more = moreCount(s, contractEnd(record.contract), termStart(record.contract))
  const shown = all ? s.fees : s.due
  const facts = [s.every === 1 ? `매달 ${dayWord(s.day)}` : `받는 달 ${dayWord(s.day)}`, `${s.fees.length}번 중 ${s.got}번 받음`, s.due.length === 0 ? (s.next ? `다음 ${dText(s.next.dueDate, today)}` : '모두 받음') : '']
  return (
    <section aria-label={`${s.name} ${EVERY_WORD[s.every]} 받는 돈`} className="overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="monthly-block" data-series={s.id}>
      <div className="flex items-start gap-2 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline justify-between gap-3">
            <span className="t-body min-w-0 font-bold break-keep text-slate-900 [overflow-wrap:anywhere]">{s.name}</span>
            <span className="t-body shrink-0 font-bold text-slate-900 tabular-nums">{EVERY_WORD[s.every]} {money(s.amount)}</span>
          </p>
          <p className="t-sub break-keep text-slate-600">{facts.filter(Boolean).join(' · ')}</p>
        </div>
        <button type="button" aria-label={`${s.name} ${EVERY_WORD[s.every]} 받는 돈 고치기`} title="고치기" onClick={() => setEdit(true)} className="tap -mt-1 flex size-10 shrink-0 items-center justify-center rounded-(--radius-control) text-slate-500 hover:bg-slate-100" data-testid="monthly-edit-open">
          <Pencil aria-hidden="true" className="size-4" />
        </button>
      </div>
      {shown.length > 0 && <ul className="divide-y divide-slate-100 border-t border-slate-100">{shown.map((f) => line(f))}</ul>}
      {ending && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 sm:px-5" data-testid="monthly-ending">
          <span className="t-sub break-keep text-slate-700">{s.last >= today ? `${dText(s.last, today)}이 마지막이에요` : `${dText(s.last, today)}로 끝났어요`} — 계속 받나요?</span>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void Promise.resolve(onSave(withMonthlyMore(record, s.id, more, today))).finally(() => setBusy(false))
            }}
            data-testid="monthly-extend"
          >
            {more}번 이어 넣기
          </Button>
          {s.agentFee > 0 && <AgentLine s={s} />}
        </div>
      )}
      <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="tap t-sub flex w-full items-center justify-center gap-1 border-t border-slate-100 py-2.5 font-semibold text-slate-600 hover:bg-slate-50" data-testid="monthly-all">
        {s.every === 1 ? (all ? '받을 달만' : '달마다 보기') : all ? '받을 것만' : '모두 보기'} <ChevronDown aria-hidden="true" className={`size-4 ${all ? 'rotate-180' : ''}`} />
      </button>
      {edit && <MonthlyEditSheet record={record} id={s.id} today={today} onSave={onSave} onClose={() => setEdit(false)} />}
    </section>
  )
}
