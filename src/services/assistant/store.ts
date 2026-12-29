/**
 * D-711 AI 비서 저장 — 기존 모듈 기록(module_data)에 그대로. 새 표 · 운영 SQL 없이 모든 기기에서 이어진다.
 *   'assistant' / 'chats'  대화 한 줄(말 목록 · 업체 꼬리표 → client_id 칸)
 *   'assistant' / 'memory' 기억 한 줄(업체 꼬리표 → client_id 칸 — 나중에 업체 화면이 '이 업체에 대해 기억하는 것' 으로 읽는다)
 * 클라우드 모드가 아니거나 표가 없으면 moduleData 가 이 브라우저에 쌓는다(예전 길 그대로).
 * 화면에는 본인(owner) 것만 — 같은 작업공간 구성원끼리 서버에서 읽을 수 있는 것은 다른 모듈 기록과 같다(RLS 는 작업공간 단위).
 */
import { deleteRow, listRows, saveRow } from '../moduleData'
import { ASSISTANT_MODULE, CHAT_BUCKET, MAX_MEMORIES, MEMORY_BUCKET, conversationOf, memoryOf, type Conversation, type Memory } from './model'

/**
 * 줄 하나 크기 상한(글자) — 넘으면 오래된 첨부 글부터 비우고, 그래도 넘으면 오래된 말부터 뺀다.
 * 한글 한 글자 = 3바이트라 30만 자 ≈ 0.9MB — 한 번 저장에 보내는 양을 1MB 안으로.
 */
export const ROW_CHARS_MAX = 300_000

export function fitForSave(c: Conversation, max = ROW_CHARS_MAX): Conversation {
  const size = (x: Conversation) => JSON.stringify(x).length
  if (size(c) <= max) return c
  let messages = c.messages.map((m) => ({ ...m }))
  // 1) 오래된 첨부 글부터 비운다(이름 · 글자 수는 남긴다)
  for (let i = 0; i < messages.length && size({ ...c, messages }) > max; i++) {
    const m = messages[i]
    if (m.attachments?.length) messages[i] = { ...m, attachments: m.attachments.map((a) => ({ ...a, text: a.text.slice(0, 200) })) }
  }
  // 2) 그래도 크면 오래된 말부터
  while (messages.length > 2 && size({ ...c, messages }) > max) messages = messages.slice(1)
  return { ...c, messages }
}

const sortConv = (a: Conversation, b: Conversation) => b.updatedAt.localeCompare(a.updatedAt)

export async function loadConversations(ws: string | null, owner: string): Promise<Conversation[]> {
  const rows = await listRows(ws, ASSISTANT_MODULE, CHAT_BUCKET)
  const now = new Date().toISOString()
  return rows
    .map((r) => conversationOf(r.data, r, now))
    .filter((c): c is Conversation => !!c && c.owner === owner)
    .sort(sortConv)
}

/** 대화마다 한 줄 — 잇달아 저장할 때 먼저 보낸 것이 늦게 닿아 뒤의 말을 지우지 않게 */
const chatLanes = new Map<string, Promise<unknown>>()
export function saveConversation(ws: string | null, c: Conversation): Promise<void> {
  const run = (chatLanes.get(c.id) ?? Promise.resolve()).catch(() => undefined).then(() => putConversation(ws, c))
  const tail = run.catch(() => undefined)
  chatLanes.set(c.id, tail)
  void tail.then(() => {
    if (chatLanes.get(c.id) === tail) chatLanes.delete(c.id)
  })
  return run
}

async function putConversation(ws: string | null, c: Conversation): Promise<void> {
  const fit = fitForSave(c)
  await saveRow(ws, ASSISTANT_MODULE, CHAT_BUCKET, {
    id: fit.id,
    clientId: fit.clientId,
    data: { v: 1, title: fit.title, clientId: fit.clientId, owner: fit.owner, createdAt: fit.createdAt, updatedAt: fit.updatedAt, messages: fit.messages, ...(fit.pinned ? { pinned: true } : {}) },
  })
}

export async function removeConversation(ws: string | null, id: string): Promise<void> {
  await deleteRow(ws, ASSISTANT_MODULE, CHAT_BUCKET, id)
}

export async function loadMemories(ws: string | null, owner: string): Promise<Memory[]> {
  const rows = await listRows(ws, ASSISTANT_MODULE, MEMORY_BUCKET)
  const now = new Date().toISOString()
  return rows
    .map((r) => memoryOf(r.data, r, now))
    .filter((m): m is Memory => !!m && m.owner === owner)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_MEMORIES)
}

export async function saveMemory(ws: string | null, m: Memory): Promise<void> {
  await saveRow(ws, ASSISTANT_MODULE, MEMORY_BUCKET, {
    id: m.id,
    clientId: m.clientId,
    data: { v: 1, text: m.text, clientId: m.clientId, owner: m.owner, kind: m.kind, source: m.source, pinned: m.pinned, createdAt: m.createdAt, updatedAt: m.updatedAt },
  })
}

export async function removeMemory(ws: string | null, id: string): Promise<void> {
  await deleteRow(ws, ASSISTANT_MODULE, MEMORY_BUCKET, id)
}
