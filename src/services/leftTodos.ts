/**
 * D-1061 떠난 업체 · 보관한 업체의 남은 할 일 — '서류 받기 · 다시 전화' 가 오늘 화면에 계속 밀린 일로 남았다.
 *
 *  - 저절로 끝내지 않는다. 옮긴 바로 뒤 '남은 할 일 n개도 정리할까요?' 를 한 번 묻고, 누르면 끝낸 것으로 · [되돌리기] 로 그대로 다시 연다.
 *  - 보류(잠깐 멈춤)에는 묻지 않는다 — '한 달 뒤 다시 연락' 이 그 할 일이다.
 *  - '영업 제안 반응 확인' 은 단계를 옮길 때 스스로 끝난다(`settleOfferFollow`) — 여기서 세지 않는다 · 개인 일정도 아니다.
 */
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import type { JournalEntry } from '../types/bridge'
import { isPersonalEntry } from './journalKind'
import { OFFER_FOLLOW_KEY } from './pitchState'
import { salesStageOf } from './salesPipeline'

type Base = Pick<ClientOpsRecord, 'archivedAt' | 'status' | 'sales' | 'contract'>

/** 지금 챙기지 않는 곳인지 — 보관 · 이탈 · 계약 종료 */
export const isLeft = (r: Base): boolean => !!r.archivedAt || salesStageOf(r as ClientOpsRecord) === 'lost' || contractStageOf(r.status) === 'closed'

/** 이번에 옮긴 것이 '이제 챙기지 않는 곳' 으로 간 것인지 — 보관 · 이탈 · 계약 종료 */
export function justLeft(before: Base | null, next: Base): boolean {
  if (!before) return false
  if (next.archivedAt && !before.archivedAt) return true
  if (salesStageOf(next as ClientOpsRecord) === 'lost' && salesStageOf(before as ClientOpsRecord) !== 'lost') return true
  return contractStageOf(next.status) === 'closed' && contractStageOf(before.status) !== 'closed'
}

/** 그 업체에 남은 할 일(끝낸 것 · 개인 일정 · 저절로 끝나는 것은 빼고) */
export function leftTodosIn(entries: readonly JournalEntry[]): JournalEntry[] {
  return entries.filter((e) => !e.completed && (e.entryType === 'follow_up' || !!e.dueDate) && !isPersonalEntry(e) && e.serviceKey !== OFFER_FOLLOW_KEY)
}

type Toast = (message: string, action?: { label: string; onClick: () => void }) => void

/** 옮긴 저장이 끝난 뒤 — 남은 할 일이 있을 때만 한 번 묻는다. 못 읽으면 조용히(할 일은 그대로 남는다) */
export async function askLeftTodos(workspaceId: string | null, clientId: string, toast: Toast, after?: () => void): Promise<void> {
  const [{ listJournalFor, setTodosDone }, { listClients }] = await Promise.all([import('./journalService'), import('./clientOpsService')])
  const open = leftTodosIn(await listJournalFor(workspaceId, clientId).catch(() => []))
  if (!open.length) return
  const first = open[0].content.replace(/\s+/g, ' ').trim()
  const which = first ? `('${first.length > 16 ? `${first.slice(0, 16)}…` : first}'${open.length > 1 ? ' 외' : ''})` : ''
  toast(`남은 할 일 ${open.length}개${which}도 끝낸 것으로 정리할까요?`, {
    label: '정리하기',
    onClick: () => {
      void (async () => {
        // 묻는 사이 단계를 되돌렸으면 할 일을 끝내지 않는다
        const now = (await listClients(workspaceId).catch(() => [])).find((c) => c.id === clientId)
        if (now && !isLeft(now)) {
          toast('그 사이 되돌려서 할 일은 그대로 두었어요.')
          return
        }
        const done = await setTodosDone(workspaceId, open.map((e) => e.id), true)
        if (!done.length) {
          toast('정리하지 못했어요 — 할 일은 그대로 있어요.')
          return
        }
        after?.()
        toast(done.length < open.length ? `할 일 ${done.length}개를 정리했어요 — ${open.length - done.length}개는 못 했어요.` : `할 일 ${done.length}개를 정리했어요.`, {
          label: '되돌리기',
          onClick: () => {
            void setTodosDone(workspaceId, done, false).then((back) => {
              after?.()
              toast(back.length === done.length ? '할 일을 다시 열었어요.' : `할 일 ${back.length}개만 다시 열었어요.`)
            })
          },
        })
      })()
    },
  })
}
