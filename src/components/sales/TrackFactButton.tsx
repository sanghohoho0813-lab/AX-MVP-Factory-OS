/** D-1099 '확인된 사실' 칸에 — 업체 기록에서 센 결과 한 줄 넣기(누를 때만 업체를 읽는다 · 저장은 사람이 [저장]) */
import { useState } from 'react'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { Button } from '../ui/Button'

export function TrackFactButton({ workspaceId, value, max, onPut }: { workspaceId: string | null; value: string; max: number; onPut: (next: string) => void }) {
  // D-1102 고용지원금 모듈이 열린 계정만 그 기록을 읽는다
  const { ent } = useEntitlements()
  const hiring = featureUsable(ent, 'employment')
  const [busy, setBusy] = useState(false)
  const [say, setSay] = useState('')
  const put = async () => {
    setBusy(true)
    setSay('')
    try {
      const [{ listClients }, { trackFactLine, withTrackFact }, { todayLocalDate }] = await Promise.all([import('../../services/clientOpsService'), import('../../services/trackRecord'), import('../../lib/appClock')])
      const list = await listClients(workspaceId)
      // 못 읽었으면 그 줄만 빼고 그렇다고 알린다
      const books = hiring ? await import('../../services/subsidyIncome').then((m) => m.loadSubsidyBooks(workspaceId, list.map((c) => c.id))).catch(() => null) : undefined
      const missed = books === null ? ' 고용지원금 기록은 읽지 못해 빠졌어요.' : ''
      const line = trackFactLine(list, todayLocalDate(), books ?? undefined)
      if (!line) setSay('아직 셀 것이 없어요 — 지원사업 선정 · 자금 입금 · 마친 업무가 쌓이면 여기서 넣을 수 있어요.')
      else {
        const next = withTrackFact(value, line)
        if (next.length > max) setSay(`칸이 넘쳐서 넣지 않았어요(${max}자까지) — 적어 둔 것을 줄인 뒤 다시 눌러 주세요.`)
        else {
          onPut(next)
          setSay('업체 기록에서 센 숫자를 넣었어요 — 맞는지 보고 저장해 주세요.' + missed)
        }
      }
    } catch {
      setSay('업체 기록을 읽지 못했어요 — 잠시 뒤 다시 눌러 주세요.')
    }
    setBusy(false)
  }
  return (
    <div className="flex flex-col gap-1" data-testid="track-fact">
      <Button size="sm" variant="secondary" className="self-start" disabled={busy} onClick={() => void put()} data-testid="track-fact-put">
        {busy ? '세는 중…' : '업체 기록에서 결과 넣기'}
      </Button>
      {say && (
        <p role="status" className="t-sub break-keep text-slate-600">
          {say}
        </p>
      )}
    </div>
  )
}
