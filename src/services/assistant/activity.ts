/**
 * D-712 'AI 한 일' — 가운데 화면에서 AI 로 만든 것(스레드 글 · 대본 · 1주일치 · 명세서 초안 …)을 모든 기기에 남긴다.
 * AI 비서가 이것을 알고 이어서 답하고(“아까 스레드에서 쓴 글 다듬어 줘”), [화면에서 한 일] 판에서 다시 연다.
 *
 * 저장: 기존 모듈 기록(module_data · module 'assistant' · 갈래 'activity') — 사람마다 · 달마다 한 줄(새 표 · 운영 SQL 0).
 * 업체 꼬리표: 그 화면 주소의 업체(?client= · /ops/clients/<id>) — 이름이 같다고 저절로 잇지 않는다.
 * 순수 함수는 이 파일 위쪽(단위 시험) · 저장은 아래쪽.
 */
import type { AssistAnswer, AssistRun } from '../aiAssist/client'
import type { AssistSection } from '../aiAssist/context'
import { getDataModeConfig } from '../../data/dataMode'
import { listRows, readModuleRow, saveRow } from '../moduleData'
import { ASSISTANT_MODULE } from './model'

export const ACTIVITY_BUCKET = 'activity'
export const ACTIVITY_PER_MONTH = 200
export const ACTIVITY_BODY_MAX = 4000
export const ACTIVITY_SEND_MAX = 8
export const ACTIVITY_BUDGET = 5000

export interface ActivityEntry {
  /** 요청 번호(같은 답은 한 번만) */
  id: string
  at: string
  page: string
  assistId: string
  /** 단추 이름(예: 스레드 글 쓰기) */
  label: string
  /** 한 줄 제목(첫 항목 · 첫 줄) */
  title: string
  /** 읽을 수 있는 글(마크다운 — 제목 · 본문 · 목록) */
  body: string
  /** 그 화면 주소(다시 열기) */
  path: string
  clientId: string
  model: string
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

/** 답 → 한 줄 제목 + 읽을 수 있는 글(마크다운) */
export function answerText(answer: AssistAnswer | null, raw = ''): { title: string; body: string } {
  if (!answer) {
    const t = String(raw ?? '').trim()
    return { title: firstLine(t), body: t.slice(0, ACTIVITY_BODY_MAX) }
  }
  const parts: string[] = []
  if (answer.headline?.trim()) parts.push(answer.headline.trim())
  for (const it of answer.items ?? []) {
    const lines: string[] = []
    if (it.title?.trim()) lines.push(`### ${it.title.trim()}`)
    if (it.body?.trim()) lines.push(it.body.trim())
    if (it.detail?.trim()) lines.push(it.detail.trim())
    for (const o of it.outline ?? []) if (String(o).trim()) lines.push(`- ${String(o).trim()}`)
    if (lines.length) parts.push(lines.join('\n'))
  }
  if (answer.caution?.trim()) parts.push(`확인할 점 · ${answer.caution.trim()}`)
  const body = parts.join('\n\n').slice(0, ACTIVITY_BODY_MAX)
  const first = answer.items?.find((it) => it.title?.trim())
  // 글 쓰기 답(본문 있는 첫 항목)은 본문 첫 줄이 제목 — '1안' 같은 이름보다 무엇을 썼는지가 보이게
  const lead = answer.items?.find((it) => it.body?.trim())
  const title = lead?.body ? firstLine(lead.body) : first?.title?.trim() || firstLine(answer.headline ?? '')
  return { title: title || '(제목 없음)', body }
}

function firstLine(s: string): string {
  const line = String(s ?? '').split('\n').map((x) => x.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim()).find(Boolean) ?? ''
  return line.length > 40 ? `${line.slice(0, 40)}…` : line
}

/** 그 화면 주소의 업체 — /ops/clients/<id> 또는 ?client=<id>(D-618 업체로 연 모듈) */
export function clientFromPath(path: string): string {
  const p = String(path ?? '')
  const m = /\/ops\/clients\/([^/?#]+)/.exec(p)
  if (m && m[1] !== 'new') return decodeURIComponent(m[1])
  const q = /[?&]client=([^&#]+)/.exec(p)
  return q ? decodeURIComponent(q[1]) : ''
}

export function activityFromRun(run: AssistRun, meta: { page: string; assistId: string; label: string; path: string; at?: string; clientId?: string }): ActivityEntry {
  const { title, body } = answerText(run.structured, run.raw)
  return {
    id: run.requestId,
    at: meta.at ?? run.createdAt ?? new Date().toISOString(),
    page: meta.page,
    assistId: meta.assistId,
    label: meta.label,
    title,
    body,
    path: meta.path,
    // D-746 화면이 알려 준 업체(고객 사례를 넣은 스레드 · 릴스 글) 먼저 · 없으면 주소의 업체
    clientId: (meta.clientId ?? '').slice(0, 120) || clientFromPath(meta.path),
    model: run.servedModel || run.model || '',
  }
}

/** D-728 오른쪽 판(AI 도우미) 답이 'AI 한 일' 로 남는 곳 — 업체 꼬리표가 있는 화면만(자유 대화 'side' 는 빼고) */
export function panelActivity(e: { run: AssistRun; page: string; assistId: string; label: string; ask: string; path: string; at?: string }): ActivityEntry | null {
  if (e.page === 'side' || !clientFromPath(e.path)) return null
  const entry = activityFromRun(e.run, { page: e.page, assistId: e.assistId, label: `AI 도우미 · ${e.label}`, path: e.path, at: e.at })
  const ask = String(e.ask ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)
  return ask ? { ...entry, body: `물음 · ${ask}\n\n${entry.body}`.slice(0, ACTIVITY_BODY_MAX) } : entry
}

export function activityOf(v: unknown): ActivityEntry | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const id = str(o.id, 120)
  const at = str(o.at, 40)
  if (!id || !at) return null
  return {
    id,
    at,
    page: str(o.page, 40),
    assistId: str(o.assistId, 80),
    label: str(o.label, 80),
    title: str(o.title, 120) || '(제목 없음)',
    body: str(o.body, ACTIVITY_BODY_MAX),
    path: str(o.path, 300),
    clientId: str(o.clientId, 120),
    model: str(o.model, 80),
  }
}

/** 새 것을 맨 앞에 · 같은 번호는 한 번 · 달마다 200개까지 */
export function mergeActivity(list: readonly ActivityEntry[], add: readonly ActivityEntry[], max = ACTIVITY_PER_MONTH): ActivityEntry[] {
  const byId = new Map<string, ActivityEntry>()
  for (const e of [...add, ...list]) if (!byId.has(e.id)) byId.set(e.id, e)
  return [...byId.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, max)
}

/** 사람마다 · 달마다 한 줄(작업공간도 넣는다 — 같은 사람이 다른 작업공간에서 쓴 것과 줄 번호가 겹치지 않게) */
export function monthRowId(ws: string | null, owner: string, at: string): string {
  return `aia_${(ws ?? 'local').slice(0, 40)}_${owner.slice(0, 60)}_${at.slice(0, 7)}`
}

export function prevMonth(at: string): string {
  const y = Number(at.slice(0, 4))
  const m = Number(at.slice(5, 7))
  if (!y || !m) return at
  const py = m === 1 ? y - 1 : y
  const pm = m === 1 ? 12 : m - 1
  return `${py}-${String(pm).padStart(2, '0')}-01T00:00:00.000Z`
}

/**
 * AI 비서에 보낼 '화면에서 한 AI 일' — 묶은 · 물어본 업체 것 먼저, 그다음 최근 것. 8개 · 5천 자까지.
 * 업체 이름은 화면에 있는 이름 그대로(사람 이름은 보내기 전에 AI 비서가 가린다).
 */
export function activitySection(list: readonly ActivityEntry[], clientIds: readonly string[], clientName: (id: string) => string, max = ACTIVITY_SEND_MAX, budget = ACTIVITY_BUDGET): AssistSection | null {
  if (!list.length) return null
  const focus = new Set(clientIds.filter(Boolean))
  const sorted = [...list].sort((a, b) => Number(focus.has(b.clientId)) - Number(focus.has(a.clientId)) || b.at.localeCompare(a.at))
  const rows: { 언제: string; 화면: string; 일: string; 업체?: string; 내용: string }[] = []
  let left = budget
  for (const e of sorted) {
    if (rows.length >= max || left <= 200) break
    const 내용 = e.body.slice(0, Math.min(900, left))
    left -= 내용.length
    rows.push({ 언제: e.at.slice(0, 16).replace('T', ' '), 화면: e.label || e.page, 일: e.title, ...(e.clientId && clientName(e.clientId) ? { 업체: clientName(e.clientId) } : {}), 내용 })
  }
  return rows.length ? { name: '화면에서 한 AI 일(최근)', rows, ...(list.length > rows.length ? { total: list.length } : {}) } : null
}

/* ------------------------------------------------------------------ */
/* 저장                                                                  */
/* ------------------------------------------------------------------ */

function parseMonth(data: Record<string, unknown> | null | undefined): ActivityEntry[] {
  const items = data && Array.isArray(data.items) ? data.items : []
  return items.map(activityOf).filter((x): x is ActivityEntry => !!x)
}

/** strict — D-1022 쓰기 전에 읽을 때. 못 읽었으면 던진다(빈 달로 보고 저장하면 그 달 기록이 새 한 줄만 남는다) */
async function readMonth(ws: string | null, owner: string, at: string, strict = false): Promise<ActivityEntry[]> {
  const id = monthRowId(ws, owner, at)
  // 클라우드 — 그 달 줄 하나만 읽는다(작업공간의 모든 줄을 읽지 않게). 서버 표가 없거나 못 읽으면 이 브라우저 기록으로
  if (ws && getDataModeConfig().mode === 'supabase') {
    try {
      const row = await readModuleRow(ws, id)
      return parseMonth(row?.data)
    } catch (cause) {
      if (strict) throw cause
      // 아래 이 브라우저 기록으로
    }
  }
  const rows = await listRows(ws, ASSISTANT_MODULE, ACTIVITY_BUCKET).catch((cause: unknown) => {
    if (strict) throw cause
    return []
  })
  return parseMonth(rows.find((r) => r.id === id)?.data)
}

/** 한 줄 더 — 그 달 줄을 다시 읽어 합친 뒤 저장(다른 기기 · 다른 탭이 그새 넣은 것을 지우지 않게) */
export async function recordActivity(ws: string | null, owner: string, entry: ActivityEntry): Promise<void> {
  const cur = await readMonth(ws, owner, entry.at, true)
  const items = mergeActivity(cur, [entry])
  await saveRow(ws, ASSISTANT_MODULE, ACTIVITY_BUCKET, { id: monthRowId(ws, owner, entry.at), data: { v: 1, owner, month: entry.at.slice(0, 7), items } })
}

/** 이번 달 + 지난달(새 것 먼저) */
export async function loadActivities(ws: string | null, owner: string, now = new Date().toISOString()): Promise<ActivityEntry[]> {
  const [a, b] = await Promise.all([readMonth(ws, owner, now), readMonth(ws, owner, prevMonth(now))])
  return mergeActivity(a, b, ACTIVITY_PER_MONTH * 2)
}
