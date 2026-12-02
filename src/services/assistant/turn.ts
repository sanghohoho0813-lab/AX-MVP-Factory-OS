/**
 * D-711 AI 비서 — 한 번 묻기: 보낼 자료 묶기 → 서버 단추(assistant.chat) → 답.
 * 오늘 대화창(HomeAsk)이 쓰는 업체 찾기(findClients) · 업체 자료(clientBundle + 모듈 판정 buildInsights) · 묶음 합치기(mergeBundles)를 그대로 쓴다 —
 * 판정을 따로 만들지 않는다(D-618). 브라우저는 AI 공급자를 직접 부르지 않는다(callAssist → /api/ai-assist).
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import type { AssistBundle, AssistSection } from '../aiAssist/context'
import { callAssist, type AssistAnswer, type AssistRun } from '../aiAssist/client'
import { newRequestId, readChoice } from '../aiAssist/store'
import { answerOf, chatAnswerOf } from '../aiAssist/looseJson'
import { findClients } from '../homeAsk/homeAsk'
import { personNames, safeText } from '../aiAssist/context'
import { ASSISTANT_ID, attachmentSection, memorySection, priorSection, type ChatAttachment, type ChatMessage, type Memory } from './model'
import { activitySection, type ActivityEntry } from './activity'
import { NOTICE_KIND_WORD, outboundNotices } from '../outbound'

export interface TurnInput {
  question: string
  attachments: ChatAttachment[]
  /** 이 대화의 앞선 말(지금 말 빼고) */
  prior: ChatMessage[]
  memories: Memory[]
  clients: ClientOpsRecord[]
  journal: JournalEntry[]
  /** 이 대화를 묶은 업체 */
  clientId: string
  today: string
  /** D-712 가운데 화면에서 AI 로 한 일(최근 · 모든 기기) */
  activities?: ActivityEntry[]
  aliases?: Record<string, string>
  signal?: AbortSignal
}

/** 이번에 보낸 것 — 화면의 '진행 단계' 와 답 아래 한 줄(무엇을 같이 보고 답했는지) */
export interface TurnSent {
  clients: { id: string; name: string }[]
  memories: number
  memoryTotal: number
  priorTurns: number
  attachments: number
  todos: number
  /** D-712 같이 보낸 '화면에서 한 AI 일' 수 */
  activities: number
  /** D-727 같이 보낸 '오늘 고객에게 보낼 안내' 수(오늘 [보낼 안내] 판과 같은 목록) */
  notices: number
}

/**
 * D-727 오늘 고객에게 보낼 안내 — 오늘 화면 [보낼 안내] 판 · 오늘 대화창(D-670)과 같은 목록(outboundNotices).
 * 업체 · 종류 · 한 줄만 — 문구 · 연락처 · 사람 이름은 보내지 않는다(문구는 오늘 [보낼 안내] 에 만들어져 있다).
 */
export function noticeSection(clients: readonly ClientOpsRecord[], today: string): AssistSection | null {
  const list = outboundNotices(clients, today)
  if (!list.length) return null
  const byId = new Map(clients.map((c) => [c.id, c]))
  return {
    name: '오늘 고객에게 보낼 안내(문구는 오늘 [보낼 안내] 에 만들어져 있음)',
    rows: list.slice(0, 20).map((n) => {
      const c = byId.get(n.clientId)
      return { 업체: n.companyName, 종류: NOTICE_KIND_WORD[n.kind], 내용: safeText(n.title, c ? personNames(c) : [], 120) }
    }),
    total: list.length,
  }
}

/** 열린 할 일(늦은 것 · 오늘 · 7일 안 · 고정) — 업체 이름과 함께 */
export function todoSection(journal: readonly JournalEntry[], clients: readonly ClientOpsRecord[], today: string): AssistSection | null {
  const byId = new Map(clients.map((c) => [c.id, c]))
  const d = new Date(`${today}T00:00:00`)
  d.setDate(d.getDate() + 7)
  const week = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const open = journal
    .filter((j) => !j.completed && j.serviceKey !== 'personal' && (j.entryType === 'follow_up' || j.dueDate || j.pinned))
    .filter((j) => j.pinned || (j.dueDate && j.dueDate <= week))
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
    .slice(0, 30)
  if (!open.length) return null
  // 할 일 글에 섞인 사람 이름(대표 · 담당자 · 주주) · 전화번호는 가린다 — 업체 묶음과 같은 규칙(safeText)
  const names = clients.flatMap((c) => personNames(c))
  return {
    name: '내 할 일(늦은 것 · 오늘 · 7일 안)',
    rows: open.map((j) => ({
      할일: safeText(j.content, names, 120),
      기한: j.dueDate || '',
      상태: j.dueDate && j.dueDate < today ? '늦음' : j.dueDate === today ? '오늘' : '',
      업체: j.clientId ? byId.get(j.clientId)?.companyName ?? '' : '',
    })),
  }
}

export interface TurnContext {
  bundle: AssistBundle
  sent: TurnSent
  focusIds: string[]
  /** 보낼 물음 — 등록된 업체의 사람 이름을 '(이름)' 으로 가린 것 */
  ask: string
}

/** 등록된 업체의 사람 이름(대표 · 담당자 · 주주)을 '(이름)' 으로 — 줄바꿈은 그대로(녹취 · 앞선 대화). 전화 · 주민번호는 서버가 한 번 더 가린다 */
export function maskNames(text: string, names: readonly string[]): string {
  let out = text
  for (const n of [...new Set(names.map((x) => x.trim()).filter((x) => x.length >= 2))].sort((a, b) => b.length - a.length)) out = out.split(n).join('(이름)')
  return out
}

function maskSection(sec: AssistSection | null, names: readonly string[]): AssistSection | null {
  if (!sec || !names.length) return sec
  return { ...sec, rows: sec.rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'string' && k !== 'ref' ? maskNames(v, names) : v])) as typeof row) }
}

/** 보낼 자료 묶기 — 순서가 곧 우선순위(서버는 칸 12개 · 4만 자까지): 내 기억 → 첨부 → 물어본 업체 → 할 일 → 앞선 대화 */
export async function buildTurnContext(i: TurnInput): Promise<TurnContext> {
  const found = findClients(i.question, i.clients, i.aliases ?? {})
  const focusIds = [...new Set([i.clientId, ...found].filter(Boolean))].slice(0, 2)
  const focus = focusIds.map((id) => i.clients.find((c) => c.id === id)).filter((c): c is ClientOpsRecord => !!c)
  const nameOf = (id: string) => i.clients.find((c) => c.id === id)?.companyName ?? ''
  const names = i.clients.flatMap((c) => personNames(c))
  const { section: memRaw, used } = memorySection(i.memories, i.question, focusIds, nameOf)
  const memSec = maskSection(memRaw, names)
  const attSec = maskSection(attachmentSection(i.attachments, i.prior), names)
  const prior = maskSection(priorSection(i.prior), names)
  const acts = maskSection(activitySection(i.activities ?? [], focusIds, nameOf), names)
  const todos = todoSection(i.journal, i.clients, i.today)
  const notices = noticeSection(i.clients, i.today)
  let parts: { bundle: AssistBundle; rename?: (n: string) => string }[] = []
  if (focus.length) {
    const [{ buildInsights }, { clientBundle }] = await Promise.all([import('../clientInsights'), import('../aiAssist/builders')])
    parts = focus.map((r) => ({ bundle: clientBundle(r, i.today, buildInsights(r, i.today, [])), rename: (n: string) => `업체 · ${r.companyName} · ${n}` }))
  }
  const { mergeBundles } = await import('../homeAsk/homeAsk')
  const bundle = mergeBundles(
    parts,
    { title: 'AI 비서', today: i.today, purpose: '이 사람의 중소기업 컨설팅 일을 돕는 한 대화창 — 기억 · 업체 자료 · 할 일을 알고 이어서 답한다' },
    {
      before: [memSec, attSec, acts].filter((s): s is AssistSection => !!s),
      after: [todos, notices, prior].filter((s): s is AssistSection => !!s),
    },
  )
  return {
    bundle,
    focusIds,
    ask: maskNames(i.question, names),
    sent: {
      clients: focus.map((c) => ({ id: c.id, name: c.companyName })),
      memories: used.length,
      memoryTotal: i.memories.length,
      priorTurns: prior?.rows.length ?? 0,
      attachments: i.attachments.length,
      todos: todos?.rows.length ?? 0,
      activities: acts?.rows.length ?? 0,
      notices: notices?.rows.length ?? 0,
    },
  }
}

export interface TurnResult {
  run: AssistRun
  answer: AssistAnswer
  /** 답의 업체 번호(c1 …) → 업체 id */
  idOf: (ref: string) => string | undefined
}

export async function runTurn(ctx: TurnContext, question: string, signal?: AbortSignal): Promise<TurnResult> {
  const run = await callAssist({ requestId: newRequestId(), assistId: ASSISTANT_ID, page: 'today', choice: readChoice(), context: ctx.bundle.context, ask: (ctx.ask || question).slice(0, 2000), signal, origin: 'panel' })
  const answer = run.structured ?? answerOf(run) ?? chatAnswerOf({ structured: null, raw: run.raw, finish: run.finish })
  const ids = ctx.bundle.ids ?? {}
  return { run, answer, idOf: (ref) => (ref ? ids[ref.trim().toLowerCase()] ?? ids[ref.trim()] : undefined) }
}
