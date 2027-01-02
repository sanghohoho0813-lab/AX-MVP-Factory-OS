/**
 * D-1129 무슨 일로 벌었나 — 받은 돈을 일마다, 그리고 한 가지를 마친 고객이 이어서 하신 일. 셈은 `services/workLook`(규칙 — AI 아님) 한 곳.
 * 처음에는 한 줄 + 일 다섯 줄만. 내 화면에만 보인다(고객 종이 · 글 0).
 */
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { Modal } from '../ui/Modal'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { Income } from '../../services/finance/financeCore'
import { wonShortText } from '../../services/feeAsk'
import { pastDaysText } from '../../services/workPast'
import { BANKED, MIXED, WORK_PERIODS, nextWorkName, nextWorks, spanEnd, unknownWork, workLook, workSpan, type WorkPeriod } from '../../services/workLook'
import { josa } from '../../lib/josa'

const FEW = 5
const md = (d: string) => `${Number(d.slice(0, 4))}. ${Number(d.slice(5, 7))}. ${Number(d.slice(8, 10))}.`
const LINK = 'tap t-sub inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline'

export default function WorkLookSheet({
  records,
  incomes,
  today,
  span,
  start = 'recent',
  onClose,
}: {
  records: readonly ClientOpsRecord[]
  incomes: readonly Income[]
  today: string
  /** 말로 짚은 기간 — 답 한 장과 같은 기간으로 */
  span?: { from: string; to: string; label: string } | null
  start?: WorkPeriod
  onClose: () => void
}) {
  const [period, setPeriod] = useState<WorkPeriod>(start)
  const [said, setSaid] = useState(span ?? null)
  const [tab, setTab] = useState<'work' | 'next'>('work')
  const [open, setOpen] = useState('')
  const [more, setMore] = useState(false)
  const at = workSpan(period, today)
  const from = said?.from ?? at.from
  const to = said?.to ?? at.to
  const look = useMemo(() => workLook(records, incomes, from, spanEnd(to, today)), [records, incomes, from, to, today])
  const next = useMemo(() => nextWorks(records, today), [records, today])
  const rows = more ? look.rows : look.rows.slice(0, FEW)
  const pick = (p: WorkPeriod) => {
    setSaid(null)
    setPeriod(p)
    setMore(false)
    setOpen('')
  }
  return (
    <Modal open size="lg" title="무슨 일로 벌었나" onClose={onClose}>
      <div className="flex flex-col gap-4" data-testid="work-look" data-from={from} data-to={to}>
        <div role="tablist" aria-label="보기" className="flex gap-4 border-b border-slate-200">
          {(
            [
              ['work', '일마다'],
              ['next', '이어서 하신 일'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setOpen(''); setMore(false) }} data-testid="work-tab" data-tab={k} className={`tap t-body -mb-px min-h-11 border-b-2 font-semibold whitespace-nowrap ${tab === k ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'work' && (
          <>
            <div role="group" aria-label="기간" className="flex flex-wrap gap-1 self-start rounded-(--radius-control) bg-slate-100 p-1">
              {said && (
                <button type="button" aria-pressed="true" data-testid="work-said" className="tap t-sub min-h-10 rounded-(--radius-control) bg-white px-3 font-semibold text-slate-900 shadow-sm ring-1 ring-slate-300">
                  {said.label}
                </button>
              )}
              {WORK_PERIODS.map((p) => (
                <button key={p} type="button" aria-pressed={!said && period === p} onClick={() => pick(p)} data-testid="work-period" data-key={p} className={`tap t-sub min-h-10 rounded-(--radius-control) px-3 font-semibold ${!said && period === p ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-300' : 'text-slate-600'}`}>
                  {workSpan(p, today).label}
                </button>
              ))}
            </div>
            {look.rows.length === 0 ? (
              <p className="t-body break-keep text-slate-700" data-testid="work-empty">
                {said ? said.label : at.label === '모두' ? '지금까지' : at.label} 받은 돈이 없어요.
              </p>
            ) : (
              <>
                <div>
                  <p className="t-section break-keep text-slate-900" data-testid="work-title">
                    {wonShortText(look.total)} 받았어요{look.clients > 0 ? ` — ${look.clients}곳` : ''}
                  </p>
                  {look.top && (
                    <p className="t-sub mt-1 break-keep text-slate-600 [overflow-wrap:anywhere]" data-testid="work-top">
                      이 가운데 {josa(wonShortText(look.top.amount), '이/가')} {look.top.name} 한 곳에서 왔어요.
                    </p>
                  )}
                  {look.regular > 0 && <p className="t-sub mt-1 break-keep text-slate-600" data-testid="work-regular">매달 · 해마다처럼 때마다 받는 돈은 {wonShortText(look.regular)}이에요.</p>}
                </div>
                <ul className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white">
                  {rows.map((r) => (
                    <li key={r.name} data-testid="work-row">
                      <button type="button" aria-expanded={open === r.name} onClick={() => setOpen(open === r.name ? '' : r.name)} className="tap flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50">
                        <span className="min-w-0 flex-1">
                          <span className="t-body block font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{r.name}</span>
                          <span className="t-sub block break-keep text-slate-600">
                            {[r.clients.length ? `${r.clients.length}곳` : '', r.days ? pastDaysText(r.days).replace(/^앞서 /, '끝낸 ') : ''].filter(Boolean).join(' · ') || '직접 적은 매출'}
                          </span>
                        </span>
                        <strong className="t-body shrink-0 font-bold whitespace-nowrap text-slate-900 tabular-nums">{wonShortText(r.amount)}</strong>
                        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-slate-400 ${open === r.name ? 'rotate-180' : ''}`} />
                      </button>
                      {open === r.name && (
                        <div className="flex flex-col px-4 pb-3" data-testid="work-clients">
                          {r.name === MIXED && <p className="t-sub break-keep text-slate-600">무슨 일의 돈인지 적혀 있지 않아요 — 업체 화면 수금 탭에서 그 줄을 고칠 때(연필) ‘무슨 일의 돈’ 을 고르면 여기서 나뉘어요.</p>}
                          {r.name === BANKED && <p className="t-sub break-keep text-slate-600">통장 내역에서 적은 매출이라 이름이 보낸 분이에요 — 매출 화면에서 그 줄의 분류나 이름을 고치면(예: 벤처인증) 여기서 나뉘어요.</p>}
                          {r.clients.length === 0 && !unknownWork(r.name) && <p className="t-sub break-keep text-slate-600">업체를 적지 않았거나 지운 업체의 매출이에요.</p>}
                          {r.clients.map((c) => (
                            <Link key={c.id} to={`/ops/clients/${encodeURIComponent(c.id)}?tab=fees`} className="tap t-sub flex min-h-10 items-center justify-between gap-3 text-slate-700 hover:underline">
                              <span className="min-w-0 truncate">{c.name}</span>
                              <span className="shrink-0 tabular-nums">{wonShortText(c.amount)}</span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                {!more && look.rows.length > FEW && (
                  <button type="button" onClick={() => setMore(true)} data-testid="work-more" className={`${LINK} self-center`}>
                    {look.rows.length - FEW}개 더 보기
                  </button>
                )}
              </>
            )}
          </>
        )}

        {tab === 'next' &&
          (next.length === 0 ? (
            <p className="t-body break-keep text-slate-700" data-testid="next-empty">두 곳 넘게 이어서 하신 일이 아직 없어요. 업무 탭에서 시작과 완료를 적어 두면 여기서 세요.</p>
          ) : (
            <>
              <p className="t-body break-keep text-slate-700">한 가지를 마친 고객이 그 뒤에 무엇을 시작하셨는지 센 것이에요.</p>
              <ul className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white">
                {(more ? next : next.slice(0, FEW)).map((x) => {
                  const k = `${x.a}>${x.b}`
                  return (
                    <li key={k} className="px-4 py-2.5" data-testid="next-row">
                      <p className="t-body font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">
                        {nextWorkName(x.a)} → {nextWorkName(x.b)}
                      </p>
                      <p className="t-sub break-keep text-slate-600">
                        마친 {x.did}곳 가운데 {x.then}곳이 이어서 하셨어요
                      </p>
                      {x.open.length > 0 && (
                        <button type="button" aria-expanded={open === k} onClick={() => setOpen(open === k ? '' : k)} data-testid="next-open" className={LINK}>
                          아직 안 하신 {x.open.length}곳 {open === k ? '접기' : '보기'}
                        </button>
                      )}
                      {open === k && (
                        <div className="flex flex-col" data-testid="next-clients">
                          {x.open.map((c) => (
                            <Link key={c.id} to={`/ops/clients/${encodeURIComponent(c.id)}`} className="tap t-sub flex min-h-10 items-center justify-between gap-3 text-slate-700 hover:underline">
                              <span className="min-w-0 truncate">{c.name}</span>
                              <span className="shrink-0 text-slate-500 tabular-nums">{md(c.on)} 마침</span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
              {!more && next.length > FEW && (
                <button type="button" onClick={() => setMore(true)} className={`${LINK} self-center`}>
                  {next.length - FEW}개 더 보기
                </button>
              )}
              <p className="t-sub break-keep text-slate-600">그 회사에 맞는 일인지는 업체마다 보고 말씀드리세요.</p>
            </>
          ))}
      </div>
    </Modal>
  )
}
