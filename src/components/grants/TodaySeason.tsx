/**
 * D-1092 오늘 — 마감이나 접수 시작이 2주 안인 정부 사업을 아직 말씀드리지 않은 계약 고객이 있을 때만 칩 하나.
 * 누르면 지원사업 화면의 '미리 준비할 사업' 목록. 표와 판정은 그린 뒤에 받는다(첫 화면과 함께 받지 않는다).
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarClock } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { GrantNotice } from '../../services/grants/grantMatch'
import type { SentRecord } from '../../services/grants/grantStore'
import { grantClients } from '../../services/grants/grantView'

type SeasonLib = typeof import('../../services/grants/season')
let kept: SeasonLib | null = null

export function TodaySeason({ clients, notices, sent, today, chip = false }: { clients: readonly ClientOpsRecord[]; notices: readonly GrantNotice[]; sent: readonly SentRecord[]; today: string; chip?: boolean }) {
  const navigate = useNavigate()
  const [lib, setLib] = useState<SeasonLib | null>(kept)
  useEffect(() => {
    if (lib) return
    let alive = true
    void import('../../services/grants/season').then(
      (m) => {
        kept = m
        if (alive) setLib(m)
      },
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [lib])
  const count = useMemo(() => (lib ? lib.seasonDue(grantClients(clients, today), lib.seasonNotices(notices, today), sent, today).length : 0), [lib, clients, notices, sent, today])
  if (!count) return null
  const label = `마감 가까운 사업 ${count}곳`
  return (
    <button
      type="button"
      onClick={() => navigate('/grants?season=1')}
      aria-label={`${label} — 미리 준비할 사업 보기`}
      data-testid="today-season"
      data-count={count}
      data-guide="fn-grant-season"
      className={
        chip
          ? 'tap inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-left hover:border-slate-300 hover:bg-slate-50'
          : 'tap t-sub inline-flex shrink-0 items-center gap-1.5 font-semibold text-brand-700 hover:underline'
      }
    >
      <CalendarClock aria-hidden="true" className={`size-4 shrink-0 ${chip ? 'text-slate-500' : ''}`} />
      {chip ? (
        <>
          <span className="t-sub break-keep whitespace-nowrap text-slate-600">마감 가까운 사업</span>
          <strong className="t-body font-bold whitespace-nowrap text-brand-700 tabular-nums">{count}곳</strong>
        </>
      ) : (
        label
      )}
    </button>
  )
}
