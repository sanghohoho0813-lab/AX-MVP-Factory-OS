/**
 * D-711 AI 비서 — 순수 함수(저장 · 화면과 따로, 단위 시험이 지킨다).
 *
 * 대표(2026-12-02): "클로드급으로 — 어느 대화에서 하든 다 기억하고 연결되게. 궁금하면 GPT · 클로드보다 내 운영 체계를 먼저 찾게."
 *
 *  1. 대화(Conversation) — 말 목록 · 업체 꼬리표 · 사람(owner). 기존 모듈 기록(module_data · 'assistant' / 'chats')에 한 줄씩
 *  2. 기억(Memory) — 이 사람이 알려 준 오래 가는 사실 · 선호 · 결정(업체 꼬리표 가능). 'assistant' / 'memory' 에 한 줄씩
 *  3. 보낼 자료 — 앞선 대화(이 대화 전부 · 예산 안) · 내 기억(지금 말에 맞는 것 먼저) · 첨부(녹취록 · 강의 메모)
 *  4. 답 나누기 — 본문 · 문서(오른쪽 판) · 기억(기억 창고) · 할 일(일정) · 이어서 누를 말
 */
import { commandOf, type CommandResult } from '../command/types'
import type { AssistAnswer, AssistItem } from '../aiAssist/client'
import type { AssistSection } from '../aiAssist/context'
import type { RuleSource } from '../ruleFacts'
import { localDateOf } from '../../lib/appClock'

export const ASSISTANT_MODULE = 'assistant'
export const CHAT_BUCKET = 'chats'
export const MEMORY_BUCKET = 'memory'
export const ASSISTANT_ID = 'assistant.chat'

/** 한 대화에 남기는 말 수 · 글자 수 상한(줄 하나가 너무 커지지 않게) */
export const MAX_MESSAGES = 200
export const MAX_TEXT = 20_000
export const MAX_ATTACH = 60_000
export const MAX_MEMORIES = 500
/** 보낼 때 예산 — 서버는 한 번에 4만 자까지 읽는다(업체 자료 · 할 일 몫을 남긴다) */
export const PRIOR_BUDGET = 14_000
export const ATTACH_BUDGET = 16_000
export const MEMORY_BUDGET = 4_000
export const MEMORY_SEND_MAX = 30

export interface ChatAttachment {
  name: string
  /** D-883 원본 파일 번호 — 이 탭의 메모리에 원본이 있으면(attachFiles) '서류함에 넣어 줘' 가 그 파일을 넘긴다. 새로 고치면 원본은 없다 */
  fid?: string
  /** 원래 글자 수(잘리기 전) */
  chars: number
  text: string
  /**
   * D-890 글을 읽지 못한 파일(암호가 걸린 PDF · 글자 인식이 안 된 스캔 · 사진) — 내용으로는 답할 수 없지만 원본은 서류함에 넣을 수 있다.
   * text 에는 '읽지 못했다' 는 한 줄만 든다(AI 가 내용을 지어내지 않게).
   */
  unread?: true
}

/** D-890 글을 읽지 못한 첨부의 text — AI 에 이 줄이 간다(내용을 지어내지 않게) */
export const UNREAD_ATTACH_TEXT = '(이 파일은 글을 읽지 못했어요 — 암호가 걸렸거나 글자 인식이 안 된 스캔 · 사진이에요. 내용은 알 수 없어요.)'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  /** 내 말 · AI 답 본문(headline) */
  text: string
  at: string
  answer?: AssistAnswer | null
  provider?: string
  model?: string
  ms?: number
  attachments?: ChatAttachment[]
  /** 답을 못 받았을 때 화면 글(다시 보내기 단추와 함께) */
  error?: string
  /** 이 답에서 기억 창고에 넣은 기억 번호(취소하면 빠진다) */
  memoryIds?: string[]
  /** [할 일로 넣기] 를 누른 할 일 항목 차례 */
  doneTodos?: number[]
  /** 이 답에 같이 보낸 것 한 줄(기억 n · 업체 · 앞선 대화 n …) */
  note?: string
  /** D-1114 이 답에 같이 보낸 '확인한 기준' 문서 */
  basis?: RuleSource[]
  /** D-761 말로 시킨 모듈 결과(급여 계산 · 콘텐츠 뽑기 · 일정 — 규칙 계산 그대로) */
  command?: CommandResult
  /** D-883 [다시 쓰기] · [고쳐서 다시 묻기] 로 다시 물은 예전 말 — 지우지 않고 남긴다(흐리게 · '다시 묻기 전') · AI 에 앞선 대화로 보내지 않는다 */
  old?: true
  /** D-883 AI 가 하지 않은 일을 했다고 말한 답 — 화면이 '실제로는 바뀌지 않았어요' 한 줄을 붙인다 */
  claim?: true
  /** D-897 AI 가 알아들은 '시킬 말' — 길잡이(규칙)가 읽을 수 있는 한 문장. 답 아래 [바로 하기] 로 보인다(누르면 그 말이 규칙으로 간다) */
  doSay?: string
  /** D-897 그 말이 읽기만 하는 한 장이라 그 자리에서 바로 보여 줬다(단추 대신 '이렇게 알아들었어요' 한 줄) */
  doAuto?: true
  /** D-901 여러 걸음 — 그 자리에서 바로 보여 준 말(읽기만 하는 앞쪽 걸음) */
  doShown?: string[]
  /** D-901 여러 걸음 — 한 번씩 누를 말(쓰는 일 · 화면 이동부터 끝까지 · 차례대로). 남은 걸음은 그 뒤에 한 말로 센다(`stepsLeft`) */
  doSteps?: string[]
  /** D-901 누른 걸음 차례(doSteps 의 자리) — 누르면 그 단추는 사라진다 */
  doDone?: number[]
}

export interface Conversation {
  id: string
  title: string
  /** 이 대화를 묶은 업체(없으면 '') — 모듈 기록 client_id 칸과 같다 */
  clientId: string
  owner: string
  createdAt: string
  updatedAt: string
  messages: ChatMessage[]
  /** D-725 목록 맨 위 '고정' 묶음에(없으면 false — 예전 대화) */
  pinned?: boolean
}

export interface Memory {
  id: string
  text: string
  clientId: string
  owner: string
  /** fact = 대화에서 나온 사실 · 선호 / knowledge = 첨부(녹취록 · 강의)에서 뽑은 지식 / manual = 직접 적은 것 */
  kind: 'fact' | 'knowledge' | 'manual'
  source: { conversationId: string; title: string } | null
  pinned: boolean
  createdAt: string
  updatedAt: string
}

/* ------------------------------------------------------------------ */
/* 저장 모양 다듬기(깨진 값 · 모르는 칸은 버린다)                               */
/* ------------------------------------------------------------------ */

const str = (v: unknown, max = MAX_TEXT): string => (typeof v === 'string' ? v.slice(0, max) : '')
const iso = (v: unknown, fallback: string): string => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : fallback)

function attachmentsOf(v: unknown): ChatAttachment[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out = v
    .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object')
    .map((a) => ({ name: str(a.name, 120) || '첨부', chars: typeof a.chars === 'number' && a.chars >= 0 ? a.chars : str(a.text, MAX_ATTACH).length, text: str(a.text, MAX_ATTACH), ...(typeof a.fid === 'string' && a.fid ? { fid: a.fid.slice(0, 60) } : {}), ...(a.unread === true ? { unread: true as const } : {}) }))
    .filter((a) => a.text)
    .slice(0, 5)
  return out.length ? out : undefined
}

function answerOf(v: unknown): AssistAnswer | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const a = v as Record<string, unknown>
  const items = Array.isArray(a.items) ? (a.items.filter((i) => i && typeof i === 'object' && typeof (i as AssistItem).title === 'string') as AssistItem[]).slice(0, 30) : []
  return {
    headline: str(a.headline),
    items,
    next: Array.isArray(a.next) ? a.next.filter((x): x is string => typeof x === 'string').slice(0, 6) : [],
    ...(typeof a.caution === 'string' && a.caution ? { caution: a.caution.slice(0, 600) } : {}),
  } as AssistAnswer
}

export function messageOf(v: unknown, now: string): ChatMessage | null {
  if (!v || typeof v !== 'object') return null
  const m = v as Record<string, unknown>
  if (m.role !== 'user' && m.role !== 'assistant') return null
  const id = str(m.id, 80)
  if (!id) return null
  const ids = Array.isArray(m.memoryIds) ? m.memoryIds.filter((x): x is string => typeof x === 'string').slice(0, 10) : undefined
  const done = Array.isArray(m.doneTodos) ? m.doneTodos.filter((x): x is number => Number.isInteger(x) && x >= 0).slice(0, 20) : undefined
  return {
    id,
    role: m.role,
    text: str(m.text),
    at: iso(m.at, now),
    ...(m.role === 'assistant' ? { answer: answerOf(m.answer) } : {}),
    ...(m.old === true ? { old: true as const } : {}),
    ...(m.claim === true ? { claim: true as const } : {}),
    ...(typeof m.provider === 'string' ? { provider: m.provider.slice(0, 20) } : {}),
    ...(typeof m.model === 'string' ? { model: m.model.slice(0, 80) } : {}),
    ...(typeof m.ms === 'number' && m.ms >= 0 ? { ms: Math.round(m.ms) } : {}),
    ...(attachmentsOf(m.attachments) ? { attachments: attachmentsOf(m.attachments) } : {}),
    ...(typeof m.error === 'string' && m.error ? { error: m.error.slice(0, 300) } : {}),
    ...(ids?.length ? { memoryIds: ids } : {}),
    ...(done?.length ? { doneTodos: done } : {}),
    ...(typeof m.note === 'string' && m.note ? { note: m.note.slice(0, 200) } : {}),
    ...(m.role === 'assistant' && commandOf(m.command) ? { command: commandOf(m.command) as CommandResult } : {}),
  }
}

/** 모듈 기록 한 줄(payload) → 대화. 깨진 줄은 null */
export function conversationOf(payload: unknown, row: { id: string; clientId?: string; createdAt?: string; updatedAt?: string }, now: string): Conversation | null {
  const p = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null
  if (!p || !row.id) return null
  const messages = (Array.isArray(p.messages) ? p.messages : []).map((m) => messageOf(m, now)).filter((m): m is ChatMessage => !!m).slice(-MAX_MESSAGES)
  return {
    id: row.id,
    title: str(p.title, 80) || '새 대화',
    clientId: str(p.clientId, 80) || row.clientId || '',
    owner: str(p.owner, 80),
    createdAt: iso(p.createdAt, row.createdAt ?? now),
    updatedAt: iso(p.updatedAt, row.updatedAt ?? now),
    messages,
    ...(p.pinned === true ? { pinned: true } : {}),
  }
}

export function memoryOf(payload: unknown, row: { id: string; clientId?: string; createdAt?: string; updatedAt?: string }, now: string): Memory | null {
  const p = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null
  const text = p ? str(p.text, 400).trim() : ''
  if (!p || !row.id || !text) return null
  const src = p.source && typeof p.source === 'object' ? (p.source as Record<string, unknown>) : null
  const kind = p.kind === 'knowledge' || p.kind === 'manual' ? p.kind : 'fact'
  return {
    id: row.id,
    text,
    clientId: str(p.clientId, 80) || row.clientId || '',
    owner: str(p.owner, 80),
    kind,
    source: src && typeof src.conversationId === 'string' ? { conversationId: src.conversationId.slice(0, 80), title: str(src.title, 80) } : null,
    pinned: p.pinned === true,
    createdAt: iso(p.createdAt, row.createdAt ?? now),
    updatedAt: iso(p.updatedAt, row.updatedAt ?? now),
  }
}

/* ------------------------------------------------------------------ */
/* 대화 다루기                                                             */
/* ------------------------------------------------------------------ */

/** 첫 말로 대화 제목 — 첫 줄 30자(줄바꿈 · 겹친 띄어쓰기 접음) */
export function titleFrom(text: string, attachments: readonly { name: string }[] = []): string {
  const line = String(text ?? '').split('\n').map((l) => l.trim()).find(Boolean) ?? ''
  const base = line.replace(/\s+/g, ' ') || (attachments[0] ? `${attachments[0].name} 정리` : '새 대화')
  return Array.from(base).length > 30 ? `${Array.from(base).slice(0, 30).join('')}…` : base
}

/** 대화에 말 하나 더하기 — 상한을 넘으면 오래된 말부터 뺀다(줄이 너무 커지지 않게) */
export function withMessage(c: Conversation, m: ChatMessage, now: string): Conversation {
  const messages = [...c.messages.filter((x) => x.id !== m.id), m].slice(-MAX_MESSAGES)
  return { ...c, messages, updatedAt: now }
}

export function replaceMessage(c: Conversation, id: string, patch: Partial<ChatMessage>, now: string): Conversation {
  return { ...c, messages: c.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)), updatedAt: now }
}

/** 대화 목록 묶음 — 오늘 · 어제 · 지난 7일 · 이전(Claude · GPT 의 왼쪽 목록처럼) */
export function groupByDay(list: readonly Conversation[], today: string): { label: string; items: Conversation[] }[] {
  // D-748 저장 시각(UTC)을 이 기기 날짜로 — 한국 오전 9시 전에 만든 대화가 '어제' 로 묶이던 것(localDateOf · D-120)
  const day = (iso: string) => localDateOf(iso)
  const t = new Date(`${today}T00:00:00`)
  const minus = (n: number) => {
    const d = new Date(t)
    d.setDate(d.getDate() - n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const y = minus(1)
  const w = minus(7)
  const out: { label: string; items: Conversation[] }[] = [
    // D-725 고정한 대화는 날짜와 상관없이 맨 위
    { label: '고정', items: [] },
    { label: '오늘', items: [] },
    { label: '어제', items: [] },
    { label: '지난 7일', items: [] },
    { label: '이전', items: [] },
  ]
  for (const c of [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const d = day(c.updatedAt)
    out[c.pinned ? 0 : d >= today ? 1 : d === y ? 2 : d > w ? 3 : 4].items.push(c)
  }
  return out.filter((g) => g.items.length > 0)
}

/* ------------------------------------------------------------------ */
/* 보낼 자료                                                               */
/* ------------------------------------------------------------------ */

/** AI 답을 앞선 대화 한 칸으로 — 본문 + 만든 문서 이름(문서 내용은 다시 보내지 않는다 · 예산) */
function assistantSaid(m: ChatMessage): string {
  const parts = splitAnswer(m.answer ?? null, m.text)
  const docs = parts.docs.map((d) => `(문서: ${d.title})`).join(' ')
  return [parts.body, docs].filter(Boolean).join('\n')
}

/**
 * 앞선 대화 — 이 대화 전부를 오래된 것부터, 예산(글자)을 넘으면 오래된 말부터 줄이고 '(앞 n개 줄임)' 한 줄.
 * 지금 막 보낼 말(마지막 내 말)은 빼고 부른다 — 그것은 [대표가 더 묻는 것] 으로 간다.
 */
export function priorSection(messages: readonly ChatMessage[], budget = PRIOR_BUDGET): AssistSection | null {
  // D-883 다시 묻기 전의 예전 말(old)은 앞선 대화로 보내지 않는다(다시 쓴 답이 예전 답에 끌려가지 않게)
  const said = messages.filter((m) => !m.error && !m.old && (m.role === 'user' ? m.text.trim() || m.attachments?.length : m.answer || m.text.trim()))
  const rows: { 누가: string; 말: string }[] = []
  let left = budget
  let cut = 0
  for (let i = said.length - 1; i >= 0; i--) {
    const m = said[i]
    const text = m.role === 'user' ? [m.text.trim(), ...(m.attachments ?? []).map((a) => `(첨부: ${a.name})`)].filter(Boolean).join('\n') : assistantSaid(m)
    const t = text.length > 3000 ? `${text.slice(0, 3000)}…` : text
    if (left - t.length < 0 && rows.length > 0) {
      cut = i + 1
      break
    }
    rows.unshift({ 누가: m.role === 'user' ? '나' : '비서', 말: t })
    left -= t.length + 10
  }
  if (!rows.length) return null
  return { name: '앞선 대화', rows, ...(cut ? { total: rows.length + cut } : {}) }
}

/** 첨부 — 이번 말의 첨부 먼저 · 그다음 이 대화에서 앞서 넣은 첨부(새것부터) · 예산 안 */
export function attachmentSection(current: readonly ChatAttachment[], earlier: readonly ChatMessage[], budget = ATTACH_BUDGET): AssistSection | null {
  const all: { a: ChatAttachment; now: boolean }[] = [
    ...current.map((a) => ({ a, now: true })),
    ...[...earlier].reverse().flatMap((m) => (m.attachments ?? []).map((a) => ({ a, now: false }))),
  ]
  const rows: { 이름: string; 언제: string; 내용: string }[] = []
  let left = budget
  for (const { a, now } of all) {
    if (left < 400) break
    const take = Math.min(a.text.length, left)
    rows.push({ 이름: a.name, 언제: now ? '이번에 넣음' : '앞서 넣음', 내용: take < a.text.length ? `${a.text.slice(0, take)}…(뒤 줄임)` : a.text })
    left -= take + 40
  }
  return rows.length ? { name: '첨부', rows } : null
}

/** 견주기용 낱말 — 두 글자 이상 · 흔한 말 빼고 */
const STOP = new Set('오늘 내일 이번 다음 그리고 근데 그럼 이거 그거 저거 정도 관련 대해 대한 위해 위한 같은 처럼 어떻게 무엇 뭐 뭘 해줘 해 주세요 알려 알려줘 좀 많이 가장 제일 먼저 우리 저희 내 나 있는 하는 할 수'.split(' '))
export function wordsOf(text: string): Set<string> {
  return new Set(
    String(text ?? '')
      .toLowerCase()
      .split(/[^0-9a-z가-힣]+/u)
      .map((t) => t.replace(/(은|는|이|가|을|를|에|의|와|과|로|으로|에서|에게|도|만)$/u, ''))
      .filter((t) => t.length >= 2 && !STOP.has(t)),
  )
}

/**
 * 내 기억 — 지금 말에 맞는 것 먼저(겹치는 낱말 · 묶인 업체 · 고정한 것 · 새것). 예산 · 개수 안.
 * 기억이 적으면(30개 이하) 다 보낸다 — GPT 처럼 '늘 알고 있게'.
 */
export function memorySection(memories: readonly Memory[], question: string, clientIds: readonly string[], clientName: (id: string) => string = () => '', max = MEMORY_SEND_MAX, budget = MEMORY_BUDGET): { section: AssistSection | null; used: Memory[] } {
  if (!memories.length) return { section: null, used: [] }
  const q = wordsOf(question)
  const focus = new Set(clientIds.filter(Boolean))
  const scored = memories.map((m) => {
    const w = wordsOf(m.text)
    let overlap = 0
    for (const t of w) if (q.has(t)) overlap++
    const score = (m.pinned ? 5 : 0) + (m.clientId && focus.has(m.clientId) ? 6 : 0) + overlap * 2 + (m.clientId && !focus.has(m.clientId) ? -1 : 0)
    return { m, score }
  })
  scored.sort((a, b) => b.score - a.score || b.m.updatedAt.localeCompare(a.m.updatedAt))
  const used: Memory[] = []
  let left = budget
  for (const { m } of scored) {
    if (used.length >= max) break
    const len = m.text.length + 20
    if (left - len < 0) continue
    used.push(m)
    left -= len
  }
  if (!used.length) return { section: null, used }
  return {
    section: {
      name: '내 기억',
      rows: used.map((m) => ({ 기억: m.text, ...(m.clientId && clientName(m.clientId) ? { 업체: clientName(m.clientId) } : {}), ...(m.kind === 'knowledge' ? { 종류: '배운 것' } : {}) })),
      ...(memories.length > used.length ? { total: memories.length } : {}),
    },
    used,
  }
}

/* ------------------------------------------------------------------ */
/* 답 나누기                                                               */
/* ------------------------------------------------------------------ */

export interface SplitAnswer {
  body: string
  docs: AssistItem[]
  memories: { text: string; ref: string }[]
  todos: { item: AssistItem; index: number }[]
  /** 그 밖의 항목(근거 · 목록) — 본문 아래 접힌 목록 */
  others: AssistItem[]
  next: string[]
  caution: string
  /** D-897 tag "시키기" — OS 가 알아듣는 말 한 문장(길잡이가 읽어 본 뒤에만 쓴다) */
  dos: string[]
}

const tagOf = (t: string | undefined): 'doc' | 'memory' | 'todo' | 'do' | 'other' => {
  const s = String(t ?? '').replace(/\s+/g, '')
  if (/^(시키기|바로하기|시킬말)$/.test(s)) return 'do'
  if (/^(문서|파일|결과물|초안)$/.test(s)) return 'doc'
  if (/^기억/.test(s)) return 'memory'
  if (/^할일/.test(s)) return 'todo'
  return 'other'
}

export function splitAnswer(a: AssistAnswer | null, fallback = ''): SplitAnswer {
  const items = a?.items ?? []
  const out: SplitAnswer = { body: (a?.headline ?? '').trim() || fallback.trim(), docs: [], memories: [], todos: [], others: [], next: (a?.next ?? []).map((n) => n.trim()).filter(Boolean).slice(0, 3), caution: (a?.caution ?? '').trim(), dos: (a?.dos ?? []).map((d) => String(d).trim().slice(0, 80)).filter(Boolean) }
  items.forEach((it, index) => {
    const k = tagOf(it.tag)
    if (k === 'doc' && (it.body ?? '').trim()) out.docs.push(it)
    else if (k === 'memory' && it.title.trim()) out.memories.push({ text: it.title.trim().slice(0, 200), ref: (it.ref ?? '').trim() })
    else if (k === 'todo' && it.title.trim()) out.todos.push({ item: it, index })
    else if (k === 'do') {
      // 시킬 말은 화면에 항목으로 그리지 않는다(길잡이가 읽어 본 것만 [바로 하기] 로)
      if (it.title.trim()) out.dos.push(it.title.trim().slice(0, 80))
    } else out.others.push(it)
  })
  return out
}

/** 같은 기억이 이미 있나 — 띄어쓰기 · 기호 무시 · 한쪽이 다른 쪽을 품으면 같다고 본다 */
export function sameMemory(a: string, b: string): boolean {
  const n = (s: string) => s.replace(/[\s.,·!?~'"()[\]-]/g, '').toLowerCase()
  const x = n(a)
  const y = n(b)
  if (!x || !y) return false
  return x === y || (x.length >= 8 && y.includes(x)) || (y.length >= 8 && x.includes(y))
}

/** 새로 넣을 기억만(이미 있는 것 · 같은 답 안 겹침 빼고) */
export function freshMemories(found: readonly { text: string; ref: string }[], existing: readonly Memory[]): { text: string; ref: string }[] {
  const out: { text: string; ref: string }[] = []
  for (const f of found) {
    if (existing.some((m) => sameMemory(m.text, f.text))) continue
    if (out.some((o) => sameMemory(o.text, f.text))) continue
    out.push(f)
  }
  return out
}

/** "기억해 줘: …" 처럼 직접 기억하라고 한 말 — 그 뒤 글(없으면 '') */
export function explicitMemory(text: string): string {
  const t = String(text ?? '')
  const m = /^\s*(?:기억\s*해\s*(?:줘|주세요|둬|두세요)?|기억할\s*것|메모\s*해\s*(?:줘|둬))\s*[:：-]?\s*([\s\S]{4,300})$/u.exec(t)
  if (m) return m[1].trim()
  // 질문 뒤에 붙인 "… 기억해 줘: X" — 가운데에서는 쌍점이 있을 때만(“이거 기억해 줘?” 같은 말은 기억으로 안 봄)
  const mid = /(?:^|[\s.!?。,])(?:기억\s*해\s*(?:줘|주세요|둬|두세요)|기억할\s*것|메모\s*해\s*(?:줘|둬))\s*[:：]\s*([^\n]{4,300})\s*$/u.exec(t)
  if (mid) return mid[1].trim()
  return trailingMemory(t)
}

/**
 * D-960 말끝에 붙인 '기억해 줘' — '한솔테크 대표님 오전 통화 선호한다고 기억해 줘 · 공장 이전 예정이라는 거 기억해 둬'.
 * 말한 것이 사실 · 선호일 때만(…다고 · …라고 · …라는 거 · …다는 거 · …는 거) — '잔금 청구 기억해 줘 · 내일 3시 미팅 기억해 줘' 같은 할 일 말은 받지 않는다(할 일 · 대화로).
 * 묻는 말('기억해 줄래?') · 하지 말라는 말은 아니다. 적는 글은 말끝 꼬리('…다고' → '…다')만 다듬는다.
 */
function trailingMemory(t: string): string {
  const m = /^\s*([\s\S]{4,300}?)\s*기억\s*해\s*(?:줘|주세요|둬|두세요|놔|놓아\s*줘)\s*[.!~]*\s*$/u.exec(t)
  if (!m) return ''
  const said = m[1].trim()
  // 할 일 꼴('…보내야 한다고 · 금요일까지 …')은 기억이 아니다 — 할 일 · 대화로
  if (/(?:야\s*(?:한다|된다|해|돼)|까지|해야|챙겨야)/u.test(said)) return ''
  if (!/(?:다고|라고|(?:이)?라는\s*(?:거|것|걸|점)|다는\s*(?:거|것|걸|점)|(?:하|되|있|없|좋아하|싫어하|선호하)는\s*(?:거|것|걸|점))\s*(?:을|를)?$/u.test(said)) return ''
  const text = said
    .replace(/\s*(?:을|를)$/u, '')
    .replace(/(?:이)?라는\s*(?:거|것|걸|점)$/u, '')
    .replace(/다는\s*(?:거|것|걸|점)$/u, '다')
    .replace(/는\s*(?:거|것|걸|점)$/u, '는 편')
    .replace(/다고$/u, '다')
    .replace(/(?:이)?라고$/u, '')
    .trim()
  return [...text].length >= 4 ? text : ''
}

/** 문서 → 파일 이름(내려받기) */
export function docFileName(title: string): string {
  const base = String(title ?? '').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || '문서'
  return `${base}.md`
}

/** 화면에 보일 기억 수 — 업체 꼬리표별 */
export function memoriesFor(list: readonly Memory[], clientId: string | null): Memory[] {
  return clientId == null ? [...list] : list.filter((m) => m.clientId === clientId)
}

/**
 * D-721 대화 한 편 → 글 파일(.md) — Claude · GPT 의 '대화 내보내기' 처럼. 물음 · 답 본문 · 문서 · 다른 항목 · 확인할 점까지.
 * 첨부는 이름 · 글자 수만(첨부 글 전체는 넣지 않는다 — 파일이 커지고 녹취가 그대로 나가지 않게).
 */
export function conversationMarkdown(conv: Conversation, clientName = ''): string {
  const day = (iso: string) => {
    const d = new Date(iso)
    return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  const out: string[] = [`# ${conv.title || '대화'}`, '', [clientName ? `업체: ${clientName}` : '', `시작 ${day(conv.createdAt)}`, `마지막 ${day(conv.updatedAt)}`].filter(Boolean).join(' · '), '']
  for (const m of conv.messages) {
    if (m.role === 'user') {
      out.push(`## 나 · ${day(m.at)}${m.old ? ' · 다시 묻기 전' : ''}`, '')
      if (m.attachments?.length) out.push(...m.attachments.map((a) => `- 첨부: ${a.name} (${a.chars.toLocaleString('ko-KR')}자)`), '')
      if (m.text.trim()) out.push(m.text.trim(), '')
      continue
    }
    out.push(`## ${m.command ? '도우미' : 'AI 비서'} · ${day(m.at)}${m.old ? ' · 다시 묻기 전' : ''}`, '')
    if (m.error) {
      out.push(`(답을 받지 못했어요 — ${m.error})`, '')
      continue
    }
    const s = splitAnswer(m.answer ?? null, m.text)
    if (s.body) out.push(s.body, '')
    for (const o of s.others) out.push(`- **${o.title}**${o.body ? ` — ${o.body}` : ''}${o.detail ? ` (${o.detail})` : ''}`)
    if (s.others.length) out.push('')
    for (const t of s.todos) out.push(`- [ ] ${t.item.title}${t.item.when ? ` (${t.item.when})` : ''}`)
    if (s.todos.length) out.push('')
    for (const d of s.docs) out.push(`### ${d.title}`, '', (d.body ?? '').trim(), '')
    if (s.caution) out.push(`> 확인할 점: ${s.caution}`, '')
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

/* ------------------------------------------------------------------ */
/* D-734 오늘 대화창 → AI 비서에서 이어서                                       */
/* ------------------------------------------------------------------ */

export const SEED_KEY = 'axmvp.assistant.seed'

export interface ChatSeed {
  q: string
  a: string
  clientId: string
  at: number
}

export function seedOf(raw: unknown, now = Date.now()): ChatSeed | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const q = typeof o.q === 'string' ? o.q.trim().slice(0, 2000) : ''
  const a = typeof o.a === 'string' ? o.a.trim().slice(0, 8000) : ''
  const at = typeof o.at === 'number' ? o.at : 0
  // 10분 넘게 지난 것은 버린다(다른 날 열린 AI 비서가 엉뚱한 대화를 만들지 않게)
  if (!q || !a || now - at > 10 * 60_000 || at > now + 60_000) return null
  return { q, a, clientId: typeof o.clientId === 'string' ? o.clientId : '', at }
}

/** 오늘 대화창의 물음 · 답 → AI 비서 새 대화(두 줄 — 다음 물음부터는 이 대화를 '앞선 대화' 로 같이 보낸다) */
export function conversationFromSeed(seed: ChatSeed, meta: { id: string; owner: string; clientId: string; now: string; idOf: () => string }): Conversation {
  const base: Conversation = { id: meta.id, title: titleFrom(seed.q), clientId: meta.clientId, owner: meta.owner, createdAt: meta.now, updatedAt: meta.now, messages: [] }
  const user: ChatMessage = { id: `m_${meta.idOf()}`, role: 'user', text: seed.q, at: meta.now }
  const bot: ChatMessage = { id: `m_${meta.idOf()}`, role: 'assistant', text: seed.a, at: meta.now, note: '오늘 화면 대화창에서 이어 왔어요' }
  return withMessage(withMessage(base, user, meta.now), bot, meta.now)
}
