/**
 * 오늘 — 안부 챙길 계약 고객 (D-155).
 * 한 달 넘게 조용한 계약 고객 · 계약 1주년이 다가오는 고객. 줄마다 [안부 카톡] [연락했어요] [다음에] , 1주년은 [성과 보고서].
 * D-684 계약 끝나는 날이 30일 안(끝난 뒤 30일까지) — [재계약 문구] [성과 보고서] [재계약했어요](새 끝나는 날 고르기) [연락했어요](7일 뒤 다시) [다음에].
 * 챙길 곳이 없으면 칸을 그리지 않는다 — 오늘 화면을 길게 만들지 않으려고.
 */
import { useMemo, useState } from 'react'
import { HeartHandshake } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { careList } from '../../services/clientCare'
import { Fold } from '../ui/fold'
import { CareRow } from './CareRow'
import { useSubsidyBooks } from './useSubsidyBook'

const SHOW = 4

export function TodayCare({
  clients,
  today,
  workspaceId,
  onSaved,
}: {
  clients: ClientOpsRecord[]
  today: string
  /** D-212: 누르기 직전에 이 작업실 기록을 새로 읽는다 */
  workspaceId: string | null
  onSaved: (record: ClientOpsRecord) => void
}) {
  const items = useMemo(() => careList(clients, today), [clients, today])
  const [all, setAll] = useState(false)
  // D-1008 문구의 '자금 확보 …' 가 성과 보고서 숫자와 같게 — 받은 고용지원금도(챙길 곳이 있을 때만 읽는다)
  const subsidy = useSubsidyBooks(workspaceId, items.map((i) => i.clientId))
  if (items.length === 0) return null
  const byId = new Map(clients.map((c) => [c.id, c]))

  const shown = all ? items : items.slice(0, SHOW)
  return (
    // D-192: 접어 두고 숫자만 — 설명은 목차에 마우스를 올리거나 ⓘ
    <Fold
      id="today.care"
      title="안부 챙길 계약 고객"
      headingId="today-care-title"
      testId="today-care"
      icon={
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-nav-ops">
          <HeartHandshake className="size-4" />
        </span>
      }
      count={items.length}
    >
      <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-panel) border border-slate-200 bg-white">
        {shown.map((it) => {
          const rec = byId.get(it.clientId)
          return rec ? <CareRow key={it.clientId} item={it} record={rec} today={today} workspaceId={workspaceId} subsidy={subsidy} onSaved={onSaved} /> : null
        })}
      </ul>
      {items.length > SHOW && (
        <button type="button" className="tap t-sub self-start font-semibold text-brand-700 hover:underline" data-testid="care-more" onClick={() => setAll((v) => !v)}>
          {all ? '접기' : `${items.length - SHOW}곳 더 보기`}
        </button>
      )}
    </Fold>
  )
}
