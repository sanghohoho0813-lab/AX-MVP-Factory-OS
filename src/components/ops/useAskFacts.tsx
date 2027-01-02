/**
 * D-1123 회사 정보 여쭙기 창을 여는 한 길 — 미팅 준비처럼 업체 화면이 아닌 곳에서(창 · 저장은 누를 때 받는다).
 * 대표가 팀장 화면을 볼 때는 열지 않는다(대표 이름의 일기를 팀장 작업공간에 만들지 않는다).
 */
import { Suspense, lazy, useCallback, useState, type ReactNode } from 'react'
import { useViewingPilot } from '../../auth/osAccess'
import type { ClientOpsRecord } from '../../types/clientOps'

const AskFactsSheet = lazy(() => import('./AskFactsSheet').then((m) => ({ default: m.AskFactsSheet })))

export function useAskFacts(o: { workspaceId: string | null; userId: string | null; today: string; onSaved: (saved: ClientOpsRecord) => void; onPicks?: (id: string) => void }): { enabled: boolean; open: (record: ClientOpsRecord) => void; sheet: ReactNode } {
  const { workspaceId, userId, today, onSaved, onPicks } = o
  const enabled = useViewingPilot() === null
  const [record, setRecord] = useState<ClientOpsRecord | null>(null)
  const open = useCallback((r: ClientOpsRecord) => setRecord(r), [])
  const sheet =
    enabled && record ? (
      <Suspense fallback={null}>
        <AskFactsSheet
          key={record.id}
          record={record}
          today={today}
          workspaceId={workspaceId}
          userId={userId}
          onSaved={(saved) => {
            setRecord((cur) => (cur ? saved : cur))
            onSaved(saved)
          }}
          onPicks={
            onPicks
              ? () => {
                  setRecord(null)
                  onPicks(record.id)
                }
              : undefined
          }
          onClose={() => setRecord(null)}
        />
      </Suspense>
    ) : null
  return { enabled, open, sheet }
}
