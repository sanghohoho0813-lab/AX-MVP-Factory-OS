/**
 * D-1056 업무를 시작할 때 '지난번에 하던 순서' 도 같이 — 계약 완료 창 · 이어 하기 창이 같이 쓴다.
 *
 * 예전에는 계약하고 업무를 시작한 뒤, 업무 탭에서 업무마다 카드를 펼쳐 [하는 순서 적기] 를 또 눌러야 지난번 순서가 들어왔다.
 *  - 내가 앞서 다른 고객에게 적어 둔 순서가 있는 업무만 보인다(없으면 아무것도 그리지 않는다).
 *  - 켜 둔 채로 보이되 [보기] 로 무엇이 들어가는지 먼저 볼 수 있고, 끄면 넣지 않는다.
 *  - 그 고객의 회사 · 대표 · 담당자 이름이 든 걸음은 옮기지 않는다(ordersFor).
 */
import { useEffect, useMemo, useState } from 'react'
import type { ClientOpsRecord, ServiceKey } from '../../types/clientOps'
import { listClients } from '../../services/clientOpsService'
import { ordersFor, type WorkOrder } from '../../services/workSteps'
import { josa } from '../../lib/josa'

/** 이번에 시작할 업무(keys)마다 지난번 순서 — 창이 열린 동안 한 번 읽는다(못 읽으면 없는 것으로) */
export function useLastOrders(record: ClientOpsRecord | undefined, keys: readonly ServiceKey[]): WorkOrder[] {
  const [all, setAll] = useState<ClientOpsRecord[]>([])
  const ws = record?.workspaceId ?? null
  const on = !!record
  useEffect(() => {
    if (!on) return
    let alive = true
    void listClients(ws)
      .then((list) => {
        if (alive) setAll(list)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [on, ws])
  const slot = keys.join('|')
  return useMemo(() => (record && all.length ? ordersFor(all, record, slot ? (slot.split('|') as ServiceKey[]) : []) : []), [all, record, slot])
}

export function LastOrderPick({ orders, nameOf, on, onChange }: { orders: readonly WorkOrder[]; nameOf: (key: ServiceKey) => string; on: boolean; onChange: (on: boolean) => void }) {
  const [open, setOpen] = useState(false)
  if (orders.length === 0) return null
  const from = orders.every((o) => o.clientId === orders[0].clientId) ? `지난번 ${josa(orders[0].name, '과/와')} 하던 순서` : '지난번에 하던 순서'
  return (
    <div className="mt-2 rounded-(--radius-control) border border-slate-200 px-3 py-1.5" data-testid="last-order">
      <div className="flex items-center gap-2">
        <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5">
          <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} data-testid="last-order-on" className="size-5 shrink-0" />
          <span className="t-sub min-w-0 break-keep text-slate-800 [overflow-wrap:anywhere]">
            <span className="font-semibold">하는 순서도 같이 넣기</span>
            <span className="block text-slate-600" data-testid="last-order-text">
              {orders.map((o) => `${nameOf(o.key)} ${o.steps.length}걸음`).join(' · ')} — {from}
            </span>
          </span>
        </label>
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} data-testid="last-order-look" className="tap t-sub min-h-10 shrink-0 rounded-(--radius-control) px-2 font-semibold text-brand-700 hover:bg-slate-50">
          {open ? '접기' : '보기'}
        </button>
      </div>
      {open && (
        <div className="flex flex-col gap-2 pt-1 pb-2" data-testid="last-order-steps">
          {orders.map((o) => (
            <div key={o.key}>
              {orders.length > 1 && <p className="t-sub font-semibold text-slate-700">{nameOf(o.key)}</p>}
              <ol className="t-sub list-decimal pl-5 text-slate-700">
                {o.steps.map((t) => (
                  <li key={t} className="break-keep [overflow-wrap:anywhere]">
                    {t}
                  </li>
                ))}
              </ol>
            </div>
          ))}
          <p className="t-meta break-keep text-slate-500">넣은 뒤 업무 탭에서 고칠 수 있어요.</p>
        </div>
      )}
    </div>
  )
}
