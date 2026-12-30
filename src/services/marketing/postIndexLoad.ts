/** D-1047 글 표시 → 글 — 글 보관함 · 내 콘텐츠를 한 번 읽어 1분 동안 같이 쓴다(업체 화면을 옮겨 다닐 때마다 읽지 않게). 한쪽을 못 읽어도 다른 쪽으로, 둘 다 못 읽으면 던진다 */
import { postIndex, type PostIndex } from './postLeads'

const KEEP_MS = 60_000
let kept: { ws: string | null; at: number; run: Promise<PostIndex> } | null = null

export function loadPostIndex(workspaceId: string | null): Promise<PostIndex> {
  if (kept && kept.ws === workspaceId && Date.now() - kept.at < KEEP_MS) return kept.run
  const run = (async () => {
    const [{ listThreadPosts }, { listIdeas }] = await Promise.all([import('./threads'), import('./radarStore')])
    const [t, i] = await Promise.allSettled([listThreadPosts(workspaceId), listIdeas(workspaceId)])
    if (t.status === 'rejected' && i.status === 'rejected') throw t.reason
    return postIndex(t.status === 'fulfilled' ? t.value : [], i.status === 'fulfilled' ? i.value : [])
  })()
  kept = { ws: workspaceId, at: Date.now(), run }
  run.catch(() => {
    if (kept?.run === run) kept = null
  })
  return run
}
