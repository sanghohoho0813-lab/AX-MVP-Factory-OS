/**
 * D-975 반응 남기기 창을 여는 한 길 — 오늘 '먼저 제안할 것' 줄 · 할 일을 눌렀을 때 뜨는 창(오늘 · 일정)이 같이 쓴다.
 *
 *  - 진단서(pitch:follow): 그 업체의 가장 최근 진단서 기록으로 무엇을 제안했는지 읽는다.
 *  - 맞는 공고(pitch:grants): 그 확인 할 일의 글에 적힌 공고 이름으로.
 *  - 저장은 한 곳(recordPitchReply) — 반응 메모 + 다음 할 일 + 확인 끝내기. 두 번 눌러도 한 번.
 *  - 대표가 팀장 화면을 볼 때는 열지 않는다(대표 이름의 기록을 팀장 작업공간에 만들지 않는다).
 */
import { useCallback, useState, type ReactNode } from 'react'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { GRANT_FOLLOW_KEY, PITCH_FOLLOW_KEY, grantFollowNames, pitchDidOf, pitchFollowText, pitchReplyDone, pitchReplyText } from '../../services/pitchState'
import { recordPitchReply } from '../../services/pitchFollow'
import { useViewingPilot } from '../../auth/osAccess'
import { useCustomerAudience } from '../../config/customerAudience'
import { PitchReplySheet } from './PitchReplySheet'

interface ReplyTarget {
  clientId: string
  companyName: string
  kind: 'diag' | 'grants'
  key: string
  did: string
  picks: string[]
  since: string
  checkContent: string
}

export function usePitchReplySheet(o: {
  workspaceId: string | null
  userId: string | null
  clients: readonly ClientOpsRecord[]
  today: string
  /** 저장 · 다시 읽기 · 알림을 맡는 그 화면의 길 — 됐으면 true(오늘 화면 journalMutate · 일정 화면 mutate) */
  run: (fn: () => Promise<unknown>, done: string) => Promise<boolean>
}): {
  /** 이 화면에서 반응을 남길 수 있나(팀장 화면 보기에서는 false) */
  enabled: boolean
  /** 오늘 '먼저 제안할 것' 줄에서 — 그 업체의 가장 최근 진단서 */
  openDiag: (clientId: string, did?: string) => void
  /** 이 할 일(확인 할 일)에서 반응을 남길 수 있나 */
  canReplyTodo: (entry: JournalEntry) => boolean
  openTodo: (entry: JournalEntry) => void
  sheet: ReactNode
} {
  const { workspaceId, userId, clients, today, run } = o
  // 팀장 화면 보기 · 구독 고객 계정에서는 열지 않는다(고객 계정에는 제안 확인 할 일이 생길 길이 없지만 여기서도 한 번 더 막는다)
  const customer = useCustomerAudience()
  const enabled = useViewingPilot() === null && !customer
  const [target, setTarget] = useState<ReplyTarget | null>(null)

  const diagTarget = useCallback(
    (clientId: string, did?: string): ReplyTarget | null => {
      const rec = clients.find((c) => c.id === clientId)
      const last = rec?.diagnosisGiven?.[0]
      if (!rec || !last) return null
      const picks = last.lines.filter((l) => l.pick).map((l) => l.label)
      return { clientId, companyName: rec.companyName, kind: 'diag', key: PITCH_FOLLOW_KEY, did: did || pitchDidOf(last, today), picks, since: last.at, checkContent: pitchFollowText(picks) }
    },
    [clients, today],
  )
  const todoTarget = useCallback(
    (entry: JournalEntry): ReplyTarget | null => {
      if (entry.completed || entry.entryType !== 'follow_up' || !entry.clientId) return null
      if (entry.serviceKey === PITCH_FOLLOW_KEY) return diagTarget(entry.clientId)
      if (entry.serviceKey !== GRANT_FOLLOW_KEY) return null
      const rec = clients.find((c) => c.id === entry.clientId)
      if (!rec) return null
      return {
        clientId: rec.id,
        companyName: rec.companyName,
        kind: 'grants',
        key: GRANT_FOLLOW_KEY,
        // 날짜는 적지 않는다 — 같은 할 일에 여러 번 알릴 수 있어 처음 만든 날이 마지막으로 알린 날이 아닐 수 있다
        did: '맞는 공고 안내',
        picks: grantFollowNames(entry.content),
        since: entry.createdAt,
        checkContent: entry.content,
      }
    },
    [clients, diagTarget],
  )

  const openDiag = useCallback(
    (clientId: string, did?: string) => {
      if (enabled) setTarget(diagTarget(clientId, did))
    },
    [enabled, diagTarget],
  )
  const canReplyTodo = useCallback((entry: JournalEntry) => enabled && todoTarget(entry) !== null, [enabled, todoTarget])
  const openTodo = useCallback(
    (entry: JournalEntry) => {
      if (enabled) setTarget(todoTarget(entry))
    },
    [enabled, todoTarget],
  )

  const sheet = target ? (
    <PitchReplySheet
      companyName={target.companyName}
      did={target.did}
      picks={target.picks}
      today={today}
      kind={target.kind}
      onClose={() => setTarget(null)}
      onSave={(choice) =>
        run(
          () =>
            recordPitchReply({
              workspaceId,
              userId,
              clientId: target.clientId,
              key: target.key,
              today,
              since: target.since,
              reply: choice.reply,
              note: choice.reply === 'unsent' ? '' : pitchReplyText(choice.reply, target.picks, choice.memo, target.kind),
              checkContent: target.checkContent,
              next: choice.next,
            }),
          pitchReplyDone(choice.reply, choice.next),
        )
      }
    />
  ) : null

  return { enabled, openDiag, canReplyTodo, openTodo, sheet }
}
