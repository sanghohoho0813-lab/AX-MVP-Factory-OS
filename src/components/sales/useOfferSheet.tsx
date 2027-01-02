/**
 * D-1012 제안서 한 장을 여는 한 길 — 미팅 준비 · 업체 화면이 같이 쓴다(창 · 저장은 누를 때 받는다).
 *
 *  - 우리 상품표로 만드는 상품 · 제안 화면이 닫힌 구독 계정만 쓴다(대표 · 내부 팀장은 상품 · 제안 화면 그대로).
 *  - 저장은 지금 저장된 업체 기록 위에(editClient) — 화면이 들고 있던 기록을 통째로 덮지 않는다.
 *  - 인쇄 · 복사하면 진단서 · 공고 안내와 같은 길(ensureFollowTodo)로 3일 뒤 '영업 제안 반응 확인' 한 줄.
 */
import { Suspense, lazy, useCallback, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../ui/toastContext'
import { useCustomerAudience } from '../../config/customerAudience'
import { nowIso, todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { editClient, listClients } from '../../services/clientOpsService'
import { OFFER_FOLLOW_KEY, offerFollowText } from '../../services/pitchState'
import { ensureFollowTodo, followNote } from '../../services/pitchFollow'
import type { ClientOpsRecord } from '../../types/clientOps'

const OfferSheet = lazy(() => import('./OfferSheet').then((m) => ({ default: m.OfferSheet })))

export function useOfferSheet(o: {
  workspaceId: string | null
  userId: string | null
  /** 저장된 업체 기록 — 그 화면의 업체를 바꾼다 */
  onSaved: (saved: ClientOpsRecord) => void
}): { enabled: boolean; open: (record: ClientOpsRecord) => void; sheet: ReactNode } {
  const { workspaceId, userId, onSaved } = o
  const enabled = useCustomerAudience()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [target, setTarget] = useState<{ record: ClientOpsRecord; all: ClientOpsRecord[] } | null>(null)

  const open = useCallback(
    (record: ClientOpsRecord) => {
      if (!enabled) return
      // 앞서 쓴 항목 · 금액을 이어 채우려고 다른 업체의 제안도 읽는다 — 못 읽으면 이 업체 것만
      void listClients(workspaceId)
        .catch(() => [record])
        .then((all) => setTarget({ record: all.find((r) => r.id === record.id) ?? record, all }))
    },
    [enabled, workspaceId],
  )

  const sheet = target ? (
    <Suspense fallback={null}>
      <OfferSheet
        key={target.record.id}
        record={target.record}
        records={target.all}
        today={todayLocalDate()}
        toast={showToast}
        onClose={() => setTarget(null)}
        onSave={async (input) => {
          try {
            const { withOfferSheet } = await import('../../services/offerSheet')
            const saved = await editClient(workspaceId, target.record.id, (fresh) => {
              const next = withOfferSheet(fresh, input, nowIso())
              return next === fresh ? null : next
            })
            onSaved(saved)
            setTarget((t) => (t && t.record.id === saved.id ? { ...t, record: saved } : t))
            return true
          } catch (cause) {
            showToast(errorText(cause, '제안서를 저장하지 못했어요 — 적은 것은 그대로예요. 다시 눌러 주세요'))
            return false
          }
        }}
        onHanded={async (names) =>
          followNote(await ensureFollowTodo({ workspaceId, userId, clientId: target.record.id, key: OFFER_FOLLOW_KEY, day: todayLocalDate(), content: (was) => offerFollowText(names, was) }), '영업 제안 반응 확인')
        }
        onQuote={() => {
          setTarget(null)
          navigate(`/ops/clients/${encodeURIComponent(target.record.id)}?bill=quote`)
        }}
        onContract={() => {
          setTarget(null)
          navigate(`/ops/clients/${encodeURIComponent(target.record.id)}?contract=1`)
        }}
      />
    </Suspense>
  ) : null

  return { enabled, open, sheet }
}
