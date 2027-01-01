/**
 * D-1082 지난해 서류 부탁 [보냈어요] — 서류함 '요청한 서류' 한 줄 + 보낸 글 기록.
 * 그 순간 저장된 판에 얹는다(editClient) — 두 번 눌러도 · 다른 기기에서 먼저 적었어도 요청은 하나. 보내는 것은 사람이다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { editClient } from './clientOpsService'
import type { GreetRow, GreetSeason } from './greeting'
import { withYearDocsAsked, withoutYearDocsAsked } from './yearDocs'

export async function markYearDocsAsked(row: GreetRow, season: GreetSeason, text: string, o: { workspaceId: string | null; logOwner: string; today: string }): Promise<{ saved: ClientOpsRecord[]; undo: () => Promise<ClientOpsRecord[]> }> {
  const at = new Date().toISOString()
  const saved = await editClient(o.workspaceId, row.id, (r) => withYearDocsAsked(r, text, season, o.today, at))
  const sentId = `${season.id}:${row.id}:${at}`
  const logged = (async () => {
    if (!o.logOwner) return null
    try {
      const m = await import('./outboundLog')
      await m.recordSent(o.workspaceId, o.logOwner, { id: sentId, at, clientId: row.id, companyName: row.name, title: season.word, text, kind: 'docs' })
      return m
    } catch {
      return null
    }
  })()
  return {
    saved: [saved],
    undo: async () => {
      const back = await editClient(o.workspaceId, row.id, (r) => withoutYearDocsAsked(r, season))
      const m = await logged
      if (m) await m.removeSent(o.workspaceId, o.logOwner, sentId, at).catch(() => undefined)
      return [back]
    },
  }
}
