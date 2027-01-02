/**
 * D-1138 만날 날 여쭙기 창을 여는 한 길(창 · 일정 읽기는 누를 때 받는다). 대표가 팀장 화면을 볼 때는 열지 않는다.
 */
import { Suspense, lazy, useCallback, useState, type ReactNode } from 'react'
import { useViewingPilot } from '../../auth/osAccess'
import type { ClientOpsRecord } from '../../types/clientOps'

const AskSlotsSheet = lazy(() => import('./AskSlotsSheet').then((m) => ({ default: m.AskSlotsSheet })))

export function useAskSlots(o: { workspaceId: string | null; userId: string | null; today: string; onSaved: (saved: ClientOpsRecord) => void }): { enabled: boolean; open: (record: ClientOpsRecord) => void; sheet: ReactNode } {
  const { workspaceId, userId, today, onSaved } = o
  const enabled = useViewingPilot() === null
  const [record, setRecord] = useState<ClientOpsRecord | null>(null)
  const open = useCallback((r: ClientOpsRecord) => setRecord(r), [])
  const sheet =
    enabled && record ? (
      <Suspense fallback={null}>
        <AskSlotsSheet
          key={record.id}
          record={record}
          today={today}
          workspaceId={workspaceId}
          me={userId ?? 'local'}
          onSaved={(saved) => {
            setRecord((cur) => (cur ? saved : cur))
            onSaved(saved)
          }}
          onClose={() => setRecord(null)}
        />
      </Suspense>
    ) : null
  return { enabled, open, sheet }
}
