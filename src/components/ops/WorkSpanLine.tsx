/**
 * D-1126 업무 카드 한 줄 — 시작한 지 며칠째인지 · 앞서 끝낸 같은 업무는 며칠 걸렸는지 · 계약할 때 잡은 마무리 날.
 * 목표일이 비어 있으면 앞선 기록으로 한 번에 잡는다(저절로 넣지 않는다). 세는 것은 `services/workPast` · `services/workPromise`.
 */
import { useEffect, useState } from 'react'
import type { ClientOpsRecord, ServiceKey, ServiceState } from '../../types/clientOps'
import { listClients } from '../../services/clientOpsService'
import { addDaysLocal, friendlyDate } from '../../services/clientOpsNextAction'
import { weekdayOnOrAfter } from '../../services/decisionLabels'
import { pastDays, pastDaysText, type Past } from '../../services/workPast'
import { lateWorks, toldDate, toldWord } from '../../services/workPromise'
import { localDateOf } from '../../lib/appClock'

const gap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

export function WorkSpanLine({ record, serviceKey, name, state, today, onDue }: { record: ClientOpsRecord; serviceKey: ServiceKey; name: string; state: Readonly<ServiceState>; today: string; onDue: (date: string) => void }) {
  const [past, setPast] = useState<Past | null>(null)
  const going = state.status === 'in_progress' || state.status === 'waiting_client'
  const ws = record.workspaceId ?? null
  useEffect(() => {
    if (!going) return
    let alive = true
    // 못 읽으면 앞선 기록 이야기만 빠진다
    void listClients(ws)
      .then((list) => {
        if (alive) setPast(pastDays(list, name, record.id))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [going, ws, name, record.id])
  if (!going) return null
  const from = state.startedAt ? localDateOf(state.startedAt) : ''
  const nth = from && from <= today ? gap(from, today) + 1 : 0
  const told = toldDate(record, serviceKey)
  const late = lateWorks(record, today).some((w) => w.key === serviceKey)
  const pick = past && from && !state.dueDate ? weekdayOnOrAfter(addDaysLocal(from, past.mid)) : ''
  const words = [nth > 1 ? `시작한 지 ${nth}일째` : '', past ? pastDaysText(past) : '', told && told !== state.dueDate ? toldWord(record, serviceKey, friendlyDate) : ''].filter(Boolean)
  if (!words.length) return null
  return (
    <p className="t-sub flex flex-wrap items-center gap-x-2 break-keep text-slate-600" data-testid="work-span">
      <span>{words.join(' · ')}</span>
      {pick > today && (
        <button type="button" onClick={() => onDue(pick)} className="tap min-h-10 font-semibold text-brand-700 hover:underline" data-testid="work-span-due">
          목표일 {friendlyDate(pick)}로 잡기
        </button>
      )}
      {late && <span data-testid="work-span-late">늦어진다고 알리는 글이 '보낼 안내' 에 있어요</span>}
    </p>
  )
}
