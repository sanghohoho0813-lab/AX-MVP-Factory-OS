/** D-1120 업무 카드의 한 줄 — 창(HandedSheet)은 열 때만 받는다 */
import type { ClientOpsRecord, ExpertRole, ServiceKey } from '../../types/clientOps'
import { EXPERTS, expertTo, handedState, openHanded, roleOfWork } from '../../services/handed'
import { sayName } from '../../services/sayName'

export interface HandedStart {
  role?: ExpertRole
  name?: string
  what?: string
  workKey?: ServiceKey
  /** 넘긴 날(말했을 때) */
  on?: string
  /** 때를 말했는데 어느 날인지 모르겠다 — 넘긴 날 칸을 연다 */
  askOn?: boolean
  /** '맡겼어' 라고 말해서 연 것 — 벌써 넘긴 일이라 [이미 넘겼어요] 가 먼저 */
  told?: boolean
}

/** 업무 카드의 한 줄 — 넘긴 일이 있으면 상태, 없으면 [전문가에게 넘기기] */
export function HandedLine({ record, serviceKey, name, today, closed, onOpen }: { record: ClientOpsRecord; serviceKey: ServiceKey; name: string; today: string; /** 끝났거나 안 하는 업무 — 새로 넘기라고 하지 않는다 */ closed: boolean; onOpen: (focus: string, start?: HandedStart) => void }) {
  const mine = openHanded(record).filter((h) => h.workKey === serviceKey)
  const role = roleOfWork(name)
  if (mine.length)
    return (
      <ul className="flex flex-col">
        {mine.map((h) => (
          <li key={h.id}>
            <button type="button" onClick={() => onOpen(h.id)} data-testid="work-handed" className="tap t-sub inline-flex min-h-10 items-center gap-1 text-left font-semibold break-keep text-slate-700 [overflow-wrap:anywhere] hover:underline">
              {expertTo(h)} 넘긴 일 · {handedState(h, today)} ›
            </button>
          </li>
        ))}
      </ul>
    )
  if (!role || closed) return null
  return (
    <button type="button" onClick={() => onOpen('', { role, what: sayName(name) || name, workKey: serviceKey })} data-testid="work-hand" className="tap t-sub inline-flex min-h-10 items-center self-start text-left font-semibold break-keep text-slate-700 hover:underline">
      {EXPERTS[role].label}에게 넘기기 — 누구에게 언제 넘겼는지 남아요 ›
    </button>
  )
}
