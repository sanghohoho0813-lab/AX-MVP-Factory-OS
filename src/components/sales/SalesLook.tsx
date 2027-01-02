/**
 * D-1118 영업 돌아보기 — 새로 온 분이 어디까지 갔고, 어디서 · 왜 멈췄는지 한 장.
 * 셈은 `services/salesLook`(규칙 — AI 아님) 한 곳. 처음에는 한 줄 + 네 숫자만, 나머지는 탭 하나씩.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../ui/Modal'
import { LoadFailed } from '../ui/LoadFailed'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { LOOK_PERIODS, lookTitle, salesLook, sourceLine, type LookKey } from '../../services/salesLook'
import { freshStop } from '../../services/salesPipeline'
import { stopText } from '../../services/stopWhy'

type Tab = 'from' | 'stop' | 'why'
const TABS: readonly { key: Tab; label: string }[] = [
  { key: 'from', label: '어디서 왔나' },
  { key: 'stop', label: '어디서 멈췄나' },
  { key: 'why', label: '왜 안 됐나' },
]
const FEW = 5

/** 업체 이름 몇 개 — 누르면 그 업체 */
function Names({ list, onOpen }: { list: readonly ClientOpsRecord[]; onOpen: (r: ClientOpsRecord) => void }) {
  const [all, setAll] = useState(false)
  return (
    <div className="flex flex-wrap gap-x-3">
      {(all ? list : list.slice(0, 3)).map((r) => (
        <button key={r.id} type="button" onClick={() => onOpen(r)} title={stopText(freshStop(r))} className="tap t-sub min-h-10 max-w-full truncate text-slate-600 hover:underline">
          {r.companyName}
        </button>
      ))}
      {!all && list.length > 3 && (
        <button type="button" onClick={() => setAll(true)} className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline">
          외 {list.length - 3}곳
        </button>
      )}
    </div>
  )
}

export function SalesLook({
  records,
  journal,
  today,
  again,
  span,
  start = 'q',
  onOpen,
  onWhy,
  onRetry,
  onClose,
}: {
  records: readonly ClientOpsRecord[]
  /** 업무 일기 — 읽는 중이면 null · 못 읽었으면 'missed'(만난 곳 · 첫 연락을 세지 못한다) */
  journal: readonly JournalEntry[] | null | 'missed'
  today: string
  /** 지금 '다시 연락할 곳' 수 — 없으면 그 단추를 그리지 않는다 */
  again: number
  /** 말로 짚은 기간('12월 · 지난 분기') — 답 한 장과 같은 기간으로 연다 */
  span?: { from: string; to: string; label: string } | null
  /** 처음 고른 기간 */
  start?: LookKey
  onOpen: (r: ClientOpsRecord) => void
  /** 까닭 적기 */
  onWhy: (r: ClientOpsRecord) => void
  onRetry: () => void
  onClose: () => void
}) {
  const [key, setKey] = useState<LookKey>(start)
  const [said, setSaid] = useState(span ?? null)
  const [tab, setTab] = useState<Tab | null>(null)
  const [more, setMore] = useState(false)
  const l = useMemo(() => (journal && journal !== 'missed' ? salesLook(records, journal, key, today, said ?? undefined) : null), [records, journal, key, today, said])
  useEffect(() => setMore(false), [tab, key, said])
  const steps: [string, number][] = l ? [['새로 옴', l.came], ['만남', l.met], ['제안', l.offered], ['계약', l.signed]] : []
  const rest = l ? [l.going ? `이야기 중 ${l.going}곳` : '', l.hold ? `보류 ${l.hold}곳` : '', l.lost ? `안 됨 ${l.lost}곳` : ''].filter(Boolean).join(' · ') : ''
  return (
    <Modal open size="lg" title="영업 돌아보기" onClose={onClose}>
      <div className="flex flex-col gap-4" data-testid="sales-look">
        <div role="group" aria-label="기간" className="flex gap-1 self-start rounded-(--radius-control) bg-slate-100 p-1">
          {said && (
            <button type="button" aria-pressed="true" data-testid="look-said" className="tap t-sub min-h-10 rounded-(--radius-control) bg-white px-3 font-semibold text-slate-900 shadow-sm">
              {said.label}
            </button>
          )}
          {LOOK_PERIODS.map((p) => (
            <button key={p.key} type="button" aria-pressed={!said && key === p.key} onClick={() => { setSaid(null); setKey(p.key) }} data-testid="look-period" className={`tap t-sub min-h-10 rounded-(--radius-control) px-3 font-semibold ${!said && key === p.key ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-300' : 'text-slate-600'}`}>
              {p.label}
            </button>
          ))}
        </div>
        {journal === 'missed' ? (
          <LoadFailed onRetry={onRetry} />
        ) : !l ? (
          <p className="t-body text-slate-600">세는 중이에요…</p>
        ) : (
          <>
            <p className="t-section break-keep text-slate-900" data-testid="look-title">
              {lookTitle(l)}
            </p>
            {l.came > 0 && (
              <>
                <ol className="grid grid-cols-4 rounded-(--radius-control) border border-slate-200 bg-white" data-testid="look-steps">
                  {steps.map(([name, n], i) => (
                    <li key={name} className={`flex flex-col items-center gap-0.5 px-1 py-3 text-center ${i ? 'border-l border-slate-200' : ''}`}>
                      <span className="t-num text-slate-900 tabular-nums">{n}</span>
                      <span className="t-sub text-slate-600">{name}</span>
                    </li>
                  ))}
                </ol>
                {rest && <p className="t-sub break-keep text-slate-600">{rest}</p>}
                {l.tip && (
                  <p className="t-body break-keep text-slate-800" data-testid="look-tip">
                    {l.tip.text}{' '}
                    {(again > 0 || !l.tip.to.includes('again=1')) && <Link to={l.tip.to} onClick={onClose} className="tap inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline">
                      {l.tip.cta} ›
                    </Link>}
                  </p>
                )}
                <div role="tablist" aria-label="자세히" className="flex gap-4 border-b border-slate-200">
                  {TABS.map((t) => (
                    <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(tab === t.key ? null : t.key)} data-testid="look-tab" data-tab={t.key} className={`tap t-body -mb-px min-h-11 border-b-2 font-semibold whitespace-nowrap ${tab === t.key ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
                {tab === 'from' && (
                  <ul className="flex flex-col divide-y divide-slate-100" data-testid="look-from">
                    {(more ? l.sources : l.sources.slice(0, FEW)).map((s) => (
                      <li key={s.name} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 py-2">
                        <span className="t-body min-w-0 font-semibold break-keep text-slate-800 [overflow-wrap:anywhere]">{s.name}</span>
                        <span className="t-body text-slate-600 tabular-nums">{sourceLine(s)}</span>
                      </li>
                    ))}
                    {!more && l.sources.length > FEW && (
                      <li>
                        <button type="button" onClick={() => setMore(true)} className="tap t-sub min-h-11 font-semibold text-brand-700 hover:underline">
                          {l.sources.length - FEW}개 더 보기
                        </button>
                      </li>
                    )}
                  </ul>
                )}
                {tab === 'stop' && (
                  <div className="flex flex-col gap-2" data-testid="look-stop">
                    {l.stops.every((s) => s.list.length === 0) ? (
                      <p className="t-body text-slate-600">이 기간에 온 곳 가운데 멈춘 곳이 없어요.</p>
                    ) : (
                      <ul className="flex flex-col divide-y divide-slate-100">
                        {l.stops
                          .filter((s) => s.list.length > 0)
                          .map((s) => (
                            <li key={s.key} className="py-2">
                              <p className="t-body flex justify-between gap-3 font-semibold text-slate-800">
                                {s.label} <span className="tabular-nums">{s.list.length}곳</span>
                              </p>
                              <Names list={s.list} onOpen={onOpen} />
                            </li>
                          ))}
                      </ul>
                    )}
                    {l.first && (
                      <p className="t-sub break-keep text-slate-600" data-testid="look-first">
                        상담 신청하신 {l.first.n}곳 가운데 {l.first.sameDay}곳에 그날 연락드렸어요{l.first.none ? ` · 연락한 기록이 없는 곳 ${l.first.none}곳` : ''}{l.first.slow ? ` · 가장 늦은 곳은 ${l.first.slow.days}일 뒤(${l.first.slow.record.companyName})` : ''}.
                      </p>
                    )}
                    {l.days !== null && <p className="t-sub text-slate-600">처음 온 날부터 계약까지 보통 {l.days ? `${l.days}일` : '그날'}</p>}
                  </div>
                )}
                {tab === 'why' && (
                  <div className="flex flex-col gap-2" data-testid="look-why">
                    {l.whys.length > 0 && (
                      <ul className="flex flex-col divide-y divide-slate-100">
                        {l.whys.map((w) => (
                          <li key={w.key} className="py-2">
                            <p className="t-body flex justify-between gap-3 font-semibold text-slate-800">
                              {w.label} <span className="tabular-nums">{w.list.length}곳</span>
                            </p>
                            <Names list={w.list} onOpen={onOpen} />
                          </li>
                        ))}
                      </ul>
                    )}
                    {l.blank.length > 0 ? (
                      <div className="flex flex-col" data-testid="look-blank">
                        <p className="t-sub break-keep text-slate-600">까닭을 안 적은 곳 {l.blank.length}곳 — 기억나는 것만 눌러 두세요.</p>
                        {(more ? l.blank : l.blank.slice(0, FEW)).map((r) => (
                          <button key={r.id} type="button" onClick={() => onWhy(r)} data-testid="look-why-add" className="tap t-body flex min-h-11 items-center justify-between gap-3 text-left text-slate-800 hover:underline">
                            <span className="min-w-0 truncate">{r.companyName}</span>
                            <span className="t-sub shrink-0 font-semibold text-brand-700">적기 ›</span>
                          </button>
                        ))}
                        {!more && l.blank.length > FEW && (
                          <button type="button" onClick={() => setMore(true)} className="tap t-sub min-h-11 self-start font-semibold text-brand-700 hover:underline">
                            {l.blank.length - FEW}곳 더 보기
                          </button>
                        )}
                      </div>
                    ) : (
                      l.whys.length === 0 && <p className="t-body text-slate-600">{l.hold + l.lost > 0 ? '적어 둔 까닭이 없어요 — 멈춘 곳은 모두 보관해 둔 곳이에요.' : '이 기간에 온 곳 가운데 멈춘 곳이 없어요.'}</p>
                    )}
                  </div>
                )}
              </>
            )}
            {l.skipped > 0 && (
              <p className="t-sub break-keep text-slate-500">처음부터 계약 고객이거나 목록에서 옮겨 온 {l.skipped}곳은 빼고 셌어요.</p>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
