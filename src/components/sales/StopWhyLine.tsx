/**
 * D-1118 '안 된 까닭 — 비용 부담' 한 줄 — 업체 화면 영업 칸 · 미팅 준비가 같이 쓴다. 내 화면에만(고객에게 보내는 글에는 넣지 않는다).
 * 지금 이탈 · 보류면 '안 된 까닭' + [적기/고치기], 다시 진행 중이면 '지난번에 멈춘 까닭'(적어 둔 것이 있을 때만).
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { salesStageOf } from '../../services/salesPipeline'
import { stopText } from '../../services/stopWhy'

export function StopWhyLine({ record, onWhy }: { record: ClientOpsRecord; onWhy?: () => void }) {
  const stage = salesStageOf(record)
  const parked = stage === 'hold' || stage === 'lost'
  const text = stopText(record.sales?.stopWhy)
  if (stage === 'contracted' || (!text && !(parked && onWhy))) return null
  const label = !parked ? '지난번에 멈춘 까닭' : stage === 'lost' ? '안 된 까닭' : '멈춘 까닭'
  return (
    <p className="t-sub flex min-w-0 flex-wrap items-center gap-x-2 break-keep text-slate-700" data-testid="stop-line">
      <span className="min-w-0">
        <span className="text-slate-500">{label}</span> {text || '아직 안 적었어요'}
      </span>
      {parked && onWhy && (
        <button type="button" onClick={onWhy} className="tap inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline" data-testid="stop-edit">
          {text ? '고치기' : '적기'}
        </button>
      )}
    </p>
  )
}
