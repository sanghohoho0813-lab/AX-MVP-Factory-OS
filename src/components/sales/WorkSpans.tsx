/**
 * D-1126 계약 완료 창 — 시작할 업무가 언제쯤 끝날지. 적으면 그 업무의 목표일이 되고 계약 첫 안내에도 들어간다.
 * 제안서에 적은 기간은 이미 들어와 있고, 앞서 끝낸 같은 일이 있으면 그 날 수를 눌러 넣는다(저절로 넣지 않는다).
 */
import { useEffect, useMemo, useState } from 'react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { listClients } from '../../services/clientOpsService'
import { friendlyDate } from '../../services/clientOpsNextAction'
import { workNameKey } from '../../services/contractWork'
import { contractPromises, type ContractCloseDraft } from '../../services/salesContract'
import { pastDays, pastDaysText } from '../../services/workPast'
import { SPAN_MAX, spanWord } from '../../services/workSpan'

export function WorkSpans({ record, d, today, onSpans }: { record: ClientOpsRecord; d: ContractCloseDraft; today: string; onSpans: (spans: Record<string, string>) => void }) {
  const [open, setOpen] = useState(false)
  const [all, setAll] = useState<ClientOpsRecord[]>([])
  const ws = record.workspaceId ?? null
  useEffect(() => {
    let alive = true
    // 못 읽으면 앞선 기록 이야기만 빠진다
    void listClients(ws)
      .then((list) => {
        if (alive) setAll(list)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [ws])
  const list = contractPromises(record, d, today)
  const names = list.map((p) => p.name).join('|')
  const pasts = useMemo(() => new Map(names.split('|').map((n) => [n, pastDays(all, n, record.id)])), [all, names, record.id])
  if (!list.length) return null
  const set = (name: string, v: string) => onSpans({ ...(d.spans ?? {}), [workNameKey(name)]: v })
  const dated = list.filter((p) => p.on)
  return (
    <div className="mt-2 rounded-(--radius-control) border border-slate-200 px-3 py-1.5" data-testid="contract-close-goals">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="tap t-sub flex min-h-10 w-full items-center justify-between gap-2 text-left break-keep text-slate-800" data-testid="contract-close-goals-open">
        <span>
          <span className="font-semibold">언제쯤 끝날까요</span>
          <span className="block text-slate-600">{dated.length ? dated.map((p) => `${p.name} ${friendlyDate(p.on)}`).join(' · ') : '적으면 목표일이 잡히고 첫 안내에도 들어가요'}</span>
        </span>
        <span className="shrink-0 font-semibold text-brand-700">{open ? '접기' : dated.length ? '고치기' : '적기'}</span>
      </button>
      {open && (
        <ul className="flex flex-col gap-2 pt-1 pb-2">
          {list.map((p) => {
            const past = pasts.get(p.name) ?? null
            const word = past ? spanWord(past.mid) : ''
            return (
              <li key={p.name} className="flex flex-col gap-1" data-testid="contract-close-goal">
                <span className="t-sub break-keep text-slate-800 [overflow-wrap:anywhere]">{p.name}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <input value={p.span} maxLength={SPAN_MAX} placeholder="예: 6주 · 두 달" aria-label={`${p.name} 언제쯤 끝나는지`} onChange={(e) => set(p.name, e.target.value)} className="t-body min-h-10 w-36 min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-slate-800" data-testid="contract-close-span" />
                  {word && word !== p.span.trim() && (
                    <button type="button" onClick={() => set(p.name, word)} className="tap t-sub min-h-10 rounded-full border border-slate-300 px-3 font-semibold text-slate-700 hover:border-slate-400" data-testid="contract-close-span-past">
                      {word} 넣기
                    </button>
                  )}
                  {p.on && <span className="t-sub font-semibold whitespace-nowrap text-slate-900">{friendlyDate(p.on)}쯤</span>}
                </span>
                {past && <span className="t-meta break-keep text-slate-500">{pastDaysText(past)} 걸렸어요</span>}
                {p.kept && <span className="t-meta break-keep text-slate-500" data-testid="contract-close-goal-kept">먼저 적어 둔 목표일이에요 — 기간을 고쳐 적으면 그 날로 바뀌어요.</span>}
                {p.span.trim() !== '' && !p.on && <span className="t-meta break-keep text-slate-500">날짜로 바꾸지 못했어요 — '6주 · 두 달' 처럼 적어 주세요(이미 지난 날이면 넣지 않아요).</span>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
