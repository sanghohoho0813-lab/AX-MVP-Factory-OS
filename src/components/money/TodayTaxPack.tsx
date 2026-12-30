/**
 * D-1046 오늘 — 부가세 확정신고 앞(과세기간이 끝난 다음 날 ~ 신고 기한)에만 '세무 자료 · 1/25까지' 칩.
 * 그 기간에 받은 돈이 있고 아직 안 보냈을 때만. 보냈거나 [이번엔 안 보내요] 면 사라진다. 대표가 팀장 화면을 볼 때는 그리지 않는다.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileSpreadsheet } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useViewingPilot } from '../../auth/osAccess'
import { loadSettings } from '../../services/finance/financeStore'
import { taxMd, taxTermDue } from '../../services/taxPack'

export function TodayTaxPack({ clients, workspaceId, today, chip = false }: { clients: readonly ClientOpsRecord[]; workspaceId: string | null; today: string; chip?: boolean }) {
  const viewing = useViewingPilot() !== null
  const term = useMemo(() => taxTermDue(today), [today])
  const has = useMemo(() => !!term && clients.some((c) => (c.fees ?? []).some((f) => !!f.amount && !!f.receivedAt && f.receivedAt >= term.from && f.receivedAt <= term.to)), [clients, term])
  const need = has && !viewing
  const [got, setGot] = useState<{ ws: string | null; sent: Record<string, string> } | null>(null)
  useEffect(() => {
    if (!need) return
    let alive = true
    loadSettings(workspaceId)
      .then((s) => alive && setGot({ ws: workspaceId, sent: s.taxSent ?? {} }))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [need, workspaceId])
  if (!term || !need || !got || got.ws !== workspaceId || got.sent[term.id]) return null
  const until = `${taxMd(term.due)}까지`
  return (
    <Link
      to="/money?tax=1"
      aria-label={`세무사에게 보낼 자료 — 부가세 신고 ${until}`}
      data-testid="today-tax"
      data-guide="fn-tax-pack"
      className={
        chip
          ? 'tap inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-left hover:border-slate-300 hover:bg-slate-50'
          : 'tap t-sub inline-flex shrink-0 items-center gap-1.5 font-semibold text-brand-700 hover:underline'
      }
    >
      <FileSpreadsheet aria-hidden="true" className={`size-4 shrink-0 ${chip ? 'text-slate-500' : ''}`} />
      {chip ? (
        <>
          <span className="t-sub break-keep whitespace-nowrap text-slate-600">세무 자료</span>
          <strong className="t-body font-bold whitespace-nowrap text-brand-700 tabular-nums">{until}</strong>
        </>
      ) : (
        `세무 자료 · ${until}`
      )}
    </Link>
  )
}
