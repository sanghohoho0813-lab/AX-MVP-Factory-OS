/**
 * D-1082 지난해 서류 부탁 글에 '휴대폰으로 바로 올리는 주소' 넣기 — 그 업체의 올리기 링크(D-652)를 이 서류들로 만들고 글 끝에 붙인다.
 * 올린 서류는 그 업체 서류함 '고객이 올린 서류' 로 온다. 올리기 링크가 없는 서버 · 연습 모드에서는 그리지 않는다. 누를 때만 만든다(저절로 열지 않는다).
 */
import { useState } from 'react'
import { Link2 } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { errorText } from '../../lib/errorText'
import { editClient } from '../../services/clientOpsService'
import { uploadDocsForRequest } from '../../services/docRequests'
import { openHint, withUploadHint } from '../../services/uploadHint'
import { loadUploadLink, saveUploadLink } from '../../services/uploadLink'
import { getDataModeConfig } from '../../data/dataMode'
import { useToast } from '../ui/toastContext'

export function YearDocLink({ client, text, until, today, workspaceId, onLinked }: { client: ClientOpsRecord; text: string; until: string; today: string; workspaceId: string | null; onLinked: (record: ClientOpsRecord) => void }) {
  const { showToast } = useToast()
  const [busy, setBusy] = useState(false)
  const docs = uploadDocsForRequest(client, text)
  if (!workspaceId || getDataModeConfig().mode !== 'supabase' || openHint(client, today) || !docs.length) return null
  const run = async () => {
    setBusy(true)
    try {
      const has = await loadUploadLink(workspaceId, client.id)
      if (has.status !== 'ready') throw new Error('지금은 올리는 주소를 만들 수 없어요 — 사진이나 PDF로 받아 주세요')
      // 부탁한 날까지 + 일주일(링크는 최대 30일)
      const days = Math.min(30, Math.max(14, Math.round((Date.parse(until) - Date.parse(today)) / 86_400_000) + 7))
      const next = await saveUploadLink(workspaceId, client.id, docs, days)
      if (next.role !== 'writer' || !next.link) throw new Error('올리는 주소를 만들지 못했어요 — 다시 눌러 주세요')
      const at = new Date().toISOString()
      // 지난해 것이 이미 있는 칸 — 새로 올라온 것만 받은 것으로 센다
      const again = Object.fromEntries(docs.filter((d) => client.documents[d.key as keyof typeof client.documents]?.received).map((d) => [d.key, at]))
      onLinked(await editClient(workspaceId, client.id, (r) => withUploadHint(r, next.link, again)))
      showToast('글 끝에 올리는 주소를 넣었어요 — 고객이 휴대폰으로 바로 올려요')
    } catch (cause) {
      showToast(errorText(cause, '올리는 주소를 만들지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" onClick={() => void run()} disabled={busy} className="tap t-sub inline-flex min-h-10 items-center gap-1.5 self-start font-semibold text-brand-700 hover:underline" data-testid="year-docs-link">
      <Link2 aria-hidden="true" className="size-4" /> {busy ? '만드는 중…' : '휴대폰으로 올리는 주소 넣기'}
    </button>
  )
}
