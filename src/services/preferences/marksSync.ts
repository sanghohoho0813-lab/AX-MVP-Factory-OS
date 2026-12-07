/**
 * D-755 할 일 중요 표시를 기기끼리 같게 — 내 클라우드 설정(ui_preferences.payload.todoMarks · 본인만)에.
 * 열 때 · 창으로 돌아올 때 맞추고(할 일마다 새로 바꾼 쪽), 이 기기에서 표시를 바꾸면 곧 보낸다. 못 읽으면 아무것도 덮지 않는다.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { MARKS_CHANGED_EVENT, applyMarks, mergeMarks, parseMarks, readMarks } from '../todoMarks'
import { patchUiPayload, readUiPayload } from './uiPayload'

const PULL_GAP_MS = 15_000
const PUSH_DELAY_MS = 600

export async function pullMarks(client: SupabaseClient, userId: string, workspaceId: string): Promise<{ toLocal: boolean; toCloud: boolean }> {
  const { ok, payload } = await readUiPayload(client, userId, workspaceId)
  if (!ok) return { toLocal: false, toCloud: false }
  const m = mergeMarks(readMarks(), parseMarks(payload?.todoMarks))
  if (m.toLocal) applyMarks(m.merged)
  if (m.toCloud) await pushMarks(client, userId, workspaceId)
  return { toLocal: m.toLocal, toCloud: m.toCloud }
}

function pushMarks(client: SupabaseClient, userId: string, workspaceId: string): Promise<void> {
  return patchUiPayload(client, userId, workspaceId, (payload) => {
    const m = mergeMarks(readMarks(), parseMarks(payload.todoMarks))
    if (m.toLocal) applyMarks(m.merged)
    return m.toCloud ? { ...payload, todoMarks: m.merged } : null
  })
}

export function startMarksSync(
  client: SupabaseClient,
  userId: string,
  workspaceId: string,
  deps: { target?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null; doc?: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'> | null } = {},
): () => void {
  const win = deps.target === undefined ? (typeof window !== 'undefined' ? window : null) : deps.target
  const doc = deps.doc === undefined ? (typeof document !== 'undefined' ? document : null) : deps.doc
  let lastPull = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  const pull = () => {
    lastPull = Date.now()
    void pullMarks(client, userId, workspaceId).catch(() => undefined)
  }
  const onChanged = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void pushMarks(client, userId, workspaceId)
    }, PUSH_DELAY_MS)
  }
  const onBack = () => {
    if (doc && doc.visibilityState === 'hidden') return
    if (Date.now() - lastPull < PULL_GAP_MS) return
    pull()
  }
  pull()
  win?.addEventListener(MARKS_CHANGED_EVENT, onChanged)
  win?.addEventListener('focus', onBack)
  doc?.addEventListener('visibilitychange', onBack)
  return () => {
    if (timer) {
      clearTimeout(timer)
      void pushMarks(client, userId, workspaceId)
    }
    win?.removeEventListener(MARKS_CHANGED_EVENT, onChanged)
    win?.removeEventListener('focus', onBack)
    doc?.removeEventListener('visibilitychange', onBack)
  }
}
