/**
 * D-1118 이탈 · 보류로 옮긴 뒤 까닭 묻기 — 영업 보드 · 업체 화면이 같은 창 · 같은 저장 길(`salesPipeline withStopWhy`).
 * 두 번 건너뛰면 이 탭에서는 저절로 묻지 않는다(여러 곳을 한꺼번에 옮길 때 창이 계속 뜨지 않게) — 직접 누르는 단추는 그대로.
 */
import { useCallback, useState } from 'react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { salesStageOf, withStopWhy } from '../../services/salesPipeline'
import { StopWhySheet, type StopChoice } from './StopWhySheet'

let skips = 0
const parked = (r: ClientOpsRecord): 'hold' | 'lost' | null => {
  const s = salesStageOf(r)
  return s === 'hold' || s === 'lost' ? s : null
}
/** 이번에 이탈 · 보류로 옮긴 것인가 */
export const justParked = (before: ClientOpsRecord | null | undefined, next: ClientOpsRecord): boolean => !!before && parked(next) !== null && salesStageOf(before) !== salesStageOf(next)

interface Ask {
  record: ClientOpsRecord
  onUndo?: () => void
  /** 창이 닫힌 뒤(열지 않았으면 바로) — kept 는 까닭을 적었나 */
  after?: (kept: boolean) => void
}

export function useStopWhy({ save, showToast }: { /** 그 순간 저장된 판에 얹어 저장 — 저장된 기록을 돌려준다 */ save: (id: string, edit: (now: ClientOpsRecord) => ClientOpsRecord) => Promise<ClientOpsRecord>; showToast: (m: string) => void }) {
  const [open, setOpen] = useState<Ask | null>(null)
  /** 묻기 — force 는 사람이 직접 누른 것(건너뛴 적이 있어도 연다) */
  const ask = useCallback((record: ClientOpsRecord, o: { onUndo?: () => void; after?: (kept: boolean) => void; force?: boolean } = {}) => {
    if (!parked(record) || (!o.force && skips >= 2)) {
      o.after?.(false)
      return
    }
    setOpen({ record, onUndo: o.onUndo, after: o.after })
  }, [])
  const stage = open ? parked(open.record) : null
  const sheet =
    open && stage ? (
      <StopWhySheet
        key={open.record.id}
        record={open.record}
        stage={stage}
        today={todayLocalDate()}
        onUndo={
          open.onUndo
            ? () => {
                open.onUndo?.()
                setOpen(null)
              }
            : undefined
        }
        onSave={async (c: StopChoice) => {
          try {
            let moved = false
            const saved = await save(open.record.id, (now) => {
              moved = parked(now) === null
              return withStopWhy(now, c)
            })
            showToast(moved ? `${saved.companyName} — 그 사이 영업 단계가 바뀌어 적지 않았어요.` : `${saved.companyName} — 적어 두었어요${c.again ? ` · ${Number(c.again.slice(5, 7))}/${Number(c.again.slice(8))}에 다시 알려 드려요` : ''}.`)
            return true
          } catch (e) {
            showToast(errorText(e, '저장하지 못했어요 — 고른 것은 그대로 있어요. 다시 눌러 주세요'))
            return false
          }
        }}
        onClose={(skipped) => {
          if (skipped) skips += 1
          else skips = 0
          const after = open.after
          setOpen(null)
          after?.(!skipped)
        }}
      />
    ) : null
  return { ask, sheet }
}
