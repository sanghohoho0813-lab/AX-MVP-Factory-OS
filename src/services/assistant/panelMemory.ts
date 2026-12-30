/**
 * D-729 기억은 어디서나 — 대표(2026-12-02) "어느 대화에서 하든 연결이 되고 기억을 하고".
 * AI 비서의 기억 창고(module_data 'assistant' · 'memory')를 화면마다 오른쪽 판(AI 도우미 · 자유 대화)도 같이 쓴다.
 *   1. 물을 때 — 이 물음 · 이 화면 업체에 맞는 기억만(고정 · 이 업체 · 낱말이 겹치는 것 · 8개 · 1,500자) '내 기억' 칸으로 같이 보낸다.
 *      아무 기억이나 다 보내지 않는다(맞는 것이 없으면 칸도 없음). 등록된 업체의 사람 이름은 '(이름)' 으로 가린다(AI 비서와 같은 규칙).
 *   2. "기억해 줘: …" 라고 쓰면 — AI 를 부르기 전에 기억 창고에 바로 넣는다(이 화면 업체 꼬리표 · 겹치면 안 넣음).
 * 대표 · 내부 팀장만(구독 고객 · 대표가 팀장 화면으로 볼 때는 부르는 쪽이 막는다). 새 표 0 · 서버 0.
 */
import type { AssistSection } from '../aiAssist/context'
import type { ClientOpsRecord } from '../../types/clientOps'
import { explicitMemory, freshMemories, wordsOf, type Memory } from './model'
import { clientFromPath } from './activity'

export const PANEL_MEMORY_MAX = 8
export const PANEL_MEMORY_BUDGET = 1_500
export const PANEL_MEMORY_NAME = '내 기억(AI 비서 기억 창고 — 이 물음에 맞는 것만)'

/** 이 물음 · 이 화면 업체에 맞는 기억만 — 고정 · 이 업체 · 낱말이 겹치는 것(점수 0 은 안 보냄) */
export function relevantMemories(memories: readonly Memory[], question: string, clientId: string, max = PANEL_MEMORY_MAX, budget = PANEL_MEMORY_BUDGET): Memory[] {
  const q = wordsOf(question)
  const scored = memories
    .map((m) => {
      let overlap = 0
      for (const t of wordsOf(m.text)) if (q.has(t)) overlap++
      const mine = !!clientId && m.clientId === clientId
      const other = !!m.clientId && m.clientId !== clientId
      // 다른 업체 기억은 낱말이 겹쳐도 보내지 않는다(이 화면 업체와 섞이지 않게)
      const score = other ? 0 : (m.pinned ? 5 : 0) + (mine ? 6 : 0) + overlap * 2
      return { m, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.m.updatedAt.localeCompare(a.m.updatedAt))
  const out: Memory[] = []
  let left = budget
  for (const { m } of scored) {
    if (out.length >= max) break
    const len = m.text.length + 20
    if (left - len < 0) continue
    out.push(m)
    left -= len
  }
  return out
}

/** 사람 이름(대표 · 담당자 · 주주) → '(이름)' — 길이가 긴 이름부터(AI 비서 maskNames 와 같은 규칙) */
function mask(text: string, names: readonly string[]): string {
  let out = text
  for (const n of [...new Set(names.map((x) => x.trim()).filter((x) => x.length >= 2))].sort((a, b) => b.length - a.length)) out = out.split(n).join('(이름)')
  return out
}

/** 화면 자료 칸들에 '내 기억' 칸을 더한다 — 작아서 맨 앞(서버가 앞 칸부터 한도를 쓴다) · 칸이 이미 12개면 맨 뒤(화면 칸을 밀어내지 않게) */
export function withMemorySection(sections: readonly AssistSection[], mem: AssistSection | null): AssistSection[] {
  if (!mem) return [...sections]
  return sections.length >= 12 ? [...sections, mem] : [mem, ...sections]
}

/** 보낼 '내 기억' 칸 — 맞는 것이 없으면 null */
export function panelMemorySection(memories: readonly Memory[], question: string, clientId: string, names: readonly string[], nameOf: (id: string) => string = () => ''): { section: AssistSection | null; used: Memory[] } {
  const used = relevantMemories(memories, question, clientId)
  if (!used.length) return { section: null, used }
  return {
    section: {
      name: PANEL_MEMORY_NAME,
      rows: used.map((m) => ({ 기억: mask(m.text, names), ...(m.clientId && nameOf(m.clientId) ? { 업체: nameOf(m.clientId) } : {}), ...(m.kind === 'knowledge' ? { 종류: '배운 것' } : {}) })),
    },
    used,
  }
}

/** "기억해 줘: …" → 새 기억(겹치면 null) */
export function panelExplicitMemory(text: string, existing: readonly Memory[], meta: { id: string; owner: string; clientId: string; at: string; where?: string }): Memory | null {
  const t = explicitMemory(text)
  if (!t) return null
  if (!freshMemories([{ text: t, ref: '' }], existing).length) return null
  return { id: meta.id, text: t, clientId: meta.clientId, owner: meta.owner, kind: 'manual', source: meta.where ? { conversationId: '', title: meta.where } : null, pinned: false, createdAt: meta.at, updatedAt: meta.at }
}

/* ------------------------------------------------------------------ */
/* 불러오기 · 넣기(브라우저) — 1분 동안은 다시 읽지 않는다                     */
/* ------------------------------------------------------------------ */

let cache: { key: string; at: number; memories: Memory[]; clients: ClientOpsRecord[] } | null = null

export function forgetPanelMemory(): void {
  cache = null
}

async function load(ws: string | null, owner: string): Promise<{ memories: Memory[]; clients: ClientOpsRecord[] }> {
  const key = `${ws ?? ''}|${owner}`
  if (cache && cache.key === key && Date.now() - cache.at < 60_000) return cache
  const [{ loadMemories }, { listClients }] = await Promise.all([import('./store'), import('../clientOpsService')])
  // D-1069 업체 목록을 못 읽으면 기억도 싣지 않는다 — 대표님 이름을 가릴 표가 없어 이름이 그대로 AI 로 갈 수 있다(부르는 쪽이 기억만 빼고 묻는다)
  const [memories, clients] = await Promise.all([loadMemories(ws, owner), listClients(ws)])
  cache = { key, at: Date.now(), memories, clients }
  return cache
}

/** 오른쪽 판이 물을 때 같이 보낼 '내 기억' 칸(못 읽으면 null — 묻기는 그대로) */
export async function panelMemoryFor(ws: string | null, owner: string, question: string, path: string): Promise<{ section: AssistSection | null; used: number }> {
  return memoryForClient(ws, owner, question, clientFromPath(path))
}

/** D-730 오늘 대화창처럼 화면 주소에 업체가 없는 곳 — 물음에서 찾은 업체로 */
export async function memoryForClient(ws: string | null, owner: string, question: string, clientId: string): Promise<{ section: AssistSection | null; used: number }> {
  try {
    const { memories, clients } = await load(ws, owner)
    if (!memories.length) return { section: null, used: 0 }
    const { personNames } = await import('../aiAssist/context')
    const names = clients.flatMap((c) => personNames(c))
    const nameOf = (id: string) => clients.find((c) => c.id === id)?.companyName ?? ''
    const { section, used } = panelMemorySection(memories, question, clientId, names, nameOf)
    return { section, used: used.length }
  } catch {
    return { section: null, used: 0 }
  }
}

/** "기억해 줘: …" 를 기억 창고에 — 넣었으면 그 기억(아니면 null) */
export async function rememberFromPanel(ws: string | null, owner: string, text: string, path: string): Promise<Memory | null> {
  return rememberForClient(ws, owner, text, clientFromPath(path), '오른쪽 AI 도우미')
}

/** where — 기억 창고에 '…에서' 로 보일 곳(D-735) */
export async function rememberForClient(ws: string | null, owner: string, text: string, clientId: string, where = '오늘 대화창'): Promise<Memory | null> {
  if (!explicitMemory(text)) return null
  const { memories } = await load(ws, owner)
  const at = new Date().toISOString()
  const m = panelExplicitMemory(text, memories, { id: `aim_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, owner, clientId, at, where })
  if (!m) return null
  const { saveMemory } = await import('./store')
  await saveMemory(ws, m)
  if (cache) cache = { ...cache, memories: [m, ...cache.memories] }
  return m
}
