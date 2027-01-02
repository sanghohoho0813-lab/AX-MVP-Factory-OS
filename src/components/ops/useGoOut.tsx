/**
 * D-1043 약속 나서기 창을 여는 한 길 — 오늘 '업체 약속' · 업체 화면 '다음 약속' · 일정의 약속 줄 · 말로(`?go=1`)가 같이 쓴다.
 * 창은 누를 때 받는다. 대표가 팀장 화면을 볼 때는 열리지만 적지 않는다(그 작업공간의 약속 기록은 담당자 것).
 */
import { Suspense, lazy, useCallback, useState, type ReactNode } from 'react'
import { useViewingPilot } from '../../auth/osAccess'
import { nowIso } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { editClient } from '../../services/clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useToast } from '../ui/toastContext'

const GoOutSheet = lazy(() => import('./GoOutSheet').then((m) => ({ default: m.GoOutSheet })))

export function useGoOut(o: { workspaceId: string | null; clients: readonly ClientOpsRecord[]; today: string; onSaved: (saved: ClientOpsRecord) => void }): {
  open: (clientId: string) => void
  sheet: ReactNode
} {
  const { workspaceId, clients, today, onSaved } = o
  const viewing = useViewingPilot() !== null
  const { showToast } = useToast()
  const [target, setTarget] = useState<ClientOpsRecord | null>(null)
  const open = useCallback(
    (clientId: string) => {
      const record = clients.find((c) => c.id === clientId)
      if (!record) return
      if (!record.nextAction.trim() || !record.nextActionDueDate || record.nextActionDueDate < today) {
        showToast(record.nextActionDueDate && record.nextActionDueDate < today ? '지난 약속이에요 — 결과를 남기고 다음 약속을 정해 주세요' : `${record.companyName} — 다음 약속을 먼저 정해 주세요`)
        return
      }
      setTarget(record)
    },
    [clients, today, showToast],
  )

  const onPlace = async (place: string, toCompany: boolean): Promise<boolean> => {
    if (!target) return false
    if (viewing) {
      showToast('팀장 화면을 보는 동안에는 만나는 곳을 적지 않아요 — 담당자 화면에서 적어요')
      return false
    }
    try {
      const [{ withApptPlace }, { withFactValue }] = await Promise.all([import('../../services/goOut'), import('../../services/customerFacts')])
      const date = target.nextActionDueDate
      let moved = false
      const saved = await editClient(workspaceId, target.id, (r) => {
        moved = r.nextActionDueDate !== date
        if (moved) return r
        // 비어 있던 회사 주소에 적으면 이번 약속도 그 주소로 — 같은 글을 두 곳에 두지 않는다
        if (toCompany && !r.businessAddress.trim()) return withFactValue(withApptPlace(r, date, ''), 'businessAddress', place.trim(), { source: 'manual', now: nowIso() })
        return withApptPlace(r, date, place)
      })
      onSaved(saved)
      if (moved) {
        setTarget((t) => (t && t.id === saved.id ? null : t))
        showToast('그사이 약속이 바뀌었어요 — 다시 열어 주세요')
        return false
      }
      // 저장하는 동안 창을 닫았거나 다른 업체를 열었으면 다시 띄우지 않는다
      setTarget((t) => (t && t.id === saved.id ? saved : t))
      return true
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
      return false
    }
  }

  // 달력을 연 때는 '나중에 약속이 바뀌면 알려 주려고' 적는 것 — 못 적어도 달력 넣기는 이미 됐으니 막지 않는다
  const onCal = () => {
    if (!target || viewing) return
    const seen = { date: target.nextActionDueDate, text: target.nextAction }
    void import('../../services/goOut')
      .then(({ withCalOpened }) => editClient(workspaceId, target.id, (r) => withCalOpened(r, seen, nowIso())))
      .then((saved) => {
        onSaved(saved)
        setTarget((t) => (t && t.id === saved.id ? saved : t))
      })
      .catch(() => undefined)
  }

  // 들를 곳에 적은 것은 지금 연 업체의 기록이 아니다 — 이 화면의 목록에 있는 업체일 때만 알린다(업체 화면에서는 그 업체 하나뿐)
  const onOther = (saved: ClientOpsRecord) => {
    if (clients.some((c) => c.id === saved.id)) onSaved(saved)
  }

  const sheet = target ? (
    <Suspense fallback={null}>
      <GoOutSheet key={target.id} record={target} today={today} nowIso={nowIso} onPlace={onPlace} onCal={onCal} onClose={() => setTarget(null)} workspaceId={workspaceId} readOnly={viewing} onOther={onOther} />
    </Suspense>
  ) : null
  return { open, sheet }
}
