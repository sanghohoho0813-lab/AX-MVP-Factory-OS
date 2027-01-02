/**
 * D-1123 여쭌 답장 저장 — 업무 일기에 답장 그대로 한 줄 + 켠 것만 업체 기록에(그 순간 저장된 판 위에). 되돌리기는 이 한 번만 거꾸로.
 * 일기를 못 적었으면 업체 기록도 건드리지 않는다 — '넣었어요' 는 둘 다 된 뒤에만.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { withFactPicks, type FactPick } from './askFacts'
import { undoEdits } from './clientMerge'
import { editClient } from './clientOpsService'
import { answerLost } from './insertOnce'
import { createJournalEntry, deleteJournalEntry, listJournalFor } from './journalService'

export const FACTS_MEMO = 'facts:reply'

export interface FactsSaved {
  before: ClientOpsRecord
  record: ClientOpsRecord
  undo: () => Promise<{ record: ClientOpsRecord; left: boolean }>
}

export async function saveFactsReply(a: {
  workspaceId: string | null
  userId: string | null
  clientId: string
  picks: readonly Pick<FactPick, 'key' | 'value' | 'said'>[]
  memo: string
  askedId?: string
  today: string
  at: string
  /** 이 답장의 이름표 — 답을 못 받고 다시 눌러도 일기는 한 줄 */
  draftId: string
}): Promise<FactsSaved> {
  const entry = await createJournalEntry(a.workspaceId, a.userId, { draftId: a.draftId, content: a.memo, entryType: 'note', entryDate: a.today, clientId: a.clientId, serviceKey: FACTS_MEMO })
  let before: ClientOpsRecord | null = null
  let record: ClientOpsRecord
  try {
    record = await editClient(a.workspaceId, a.clientId, (fresh) => {
      before = fresh
      return withFactPicks(fresh, a.picks, { today: a.today, at: a.at, askedId: a.askedId })
    })
  } catch (cause) {
    // 답만 못 받았으면 들어갔을 수 있다 — 일기를 거두지 않는다(다시 누르면 같은 줄을 쓴다)
    if (!answerLost(cause)) await deleteJournalEntry(entry).catch(() => undefined)
    throw cause
  }
  const was = before as unknown as ClientOpsRecord
  return {
    before: was,
    record,
    undo: async () => {
      const back = await editClient(a.workspaceId, a.clientId, (now) => undoEdits(was, record, now))
      let left = false
      try {
        const now = (await listJournalFor(a.workspaceId, a.clientId, FACTS_MEMO)).find((x) => x.id === entry.id)
        // 그 뒤에 고친 일기는 지우지 않는다
        if (now && now.content === entry.content) await deleteJournalEntry(now)
        else left = !!now
      } catch {
        left = true
      }
      return { record: back, left }
    },
  }
}
