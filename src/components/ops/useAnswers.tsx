/**
 * D-1127 '물으시면 하던 답' 창을 여는 한 길 — 업체 화면 [더보기] · 카톡 창 · 오늘(말로)에서. 창은 누를 때 받는다.
 * 대표가 팀장 화면을 볼 때는 열지 않는다(남의 답을 고치지 않게).
 */
import { Suspense, lazy, useCallback, useState, type ReactNode } from 'react'
import { useViewingPilot } from '../../auth/osAccess'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useToast } from '../ui/toastContext'
import type { AnswersStart } from './AnswersSheet'

const AnswersSheet = lazy(() => import('./AnswersSheet').then((m) => ({ default: m.AnswersSheet })))

export function useAnswers(workspaceId: string | null): { enabled: boolean; open: (record: ClientOpsRecord | null, start?: AnswersStart) => void; /** 위에 떠 있던 창을 잊는다 — 카톡 창이 닫히면 같이(다음 고객의 창 위에 앞 고객의 답이 다시 뜨지 않게) */ close: () => void; sheet: ReactNode } {
  const enabled = useViewingPilot() === null
  const { showToast } = useToast()
  const [at, setAt] = useState<{ record: ClientOpsRecord | null; start?: AnswersStart; n: number } | null>(null)
  const open = useCallback(
    (record: ClientOpsRecord | null, start?: AnswersStart) => {
      if (!enabled) return showToast('팀장 화면을 보는 동안에는 열지 않아요 — 담당자가 적어 둔 답이라 담당자 화면에서 꺼내 써요')
      setAt((cur) => ({ record, start, n: (cur?.n ?? 0) + 1 }))
    },
    [enabled, showToast],
  )
  const close = useCallback(() => setAt(null), [])
  const sheet =
    enabled && at ? (
      <Suspense fallback={null}>
        <AnswersSheet key={at.n} record={at.record} start={at.start} workspaceId={workspaceId} onClose={close} />
      </Suspense>
    ) : null
  return { enabled, open, close, sheet }
}
