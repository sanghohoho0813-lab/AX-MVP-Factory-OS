/**
 * D-1127 '물으시면 하던 답' 창을 여는 한 길 — 업체 화면 [더보기] · 카톡 창 · 오늘(말로)에서. 창은 누를 때 받는다.
 * 대표가 팀장 화면을 볼 때는 열지 않는다(남의 답을 고치지 않게).
 */
import { Suspense, lazy, useCallback, useState, type ReactNode } from 'react'
import { useViewingPilot } from '../../auth/osAccess'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { AnswersStart } from './AnswersSheet'

const AnswersSheet = lazy(() => import('./AnswersSheet').then((m) => ({ default: m.AnswersSheet })))

export function useAnswers(workspaceId: string | null): { enabled: boolean; open: (record: ClientOpsRecord | null, start?: AnswersStart) => void; sheet: ReactNode } {
  const enabled = useViewingPilot() === null
  const [at, setAt] = useState<{ record: ClientOpsRecord | null; start?: AnswersStart; n: number } | null>(null)
  const open = useCallback((record: ClientOpsRecord | null, start?: AnswersStart) => setAt((cur) => ({ record, start, n: (cur?.n ?? 0) + 1 })), [])
  const sheet =
    enabled && at ? (
      <Suspense fallback={null}>
        <AnswersSheet key={at.n} record={at.record} start={at.start} workspaceId={workspaceId} onClose={() => setAt(null)} />
      </Suspense>
    ) : null
  return { enabled, open, sheet }
}
