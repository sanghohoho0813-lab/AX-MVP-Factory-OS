/**
 * D-761 말로 일정 묻기 — "오늘 일정 뭐 있어?" · "내일 할 일 알려 줘" · "이번 주 약속 정리해 줘"
 *
 * 업무 일기 할 일(기한이 그날 · 그 주) + 매일 고정 할 일(오늘만) + 업체 다음 약속(그날 · 그 주)을 한 목록으로.
 * 늦은 할 일(기한 지남 · 안 끝남)은 오늘을 물을 때 맨 앞에. 규칙 계산이다 — AI 가 아니다.
 */
import type { JournalEntry } from '../../types/bridge'
import { dailyDoneOn, isDailyTodo } from '../journalKind'
import { dateOfTalk } from '../homeAsk/homeTalk'
import type { CommandResult, CommandRow } from './types'

export interface ScheduleQuery {
  from: string
  to: string
  /** '오늘' · '내일' · '이번 주' · '12/10' */
  label: string
}

const ASK = /(일정|할\s*일|할일|스케줄|약속|미팅|해야\s*(?:할|될)\s*(?:거|것|일))/
const WHAT = /(뭐|뭘|무엇|있어|있나|있니|있지|알려|보여|정리|몇\s*(?:개|건|시)|어때|확인|읽어|말해|브리핑)/
const ADD = /(추가|넣어|넣고|적어|올려|등록|잡아)/
const PREP = /(준비|챙겨|챙길|가져가|자료|어떻게|전략|물어볼|말할|제안|설명|부터|먼저|순서|우선|좋을까|좋을지|추천|정해\s*줘|뭐\s*하는\s*(?:곳|화면|데|메뉴|거|기능)|무슨\s*(?:화면|메뉴|기능)|사용법|쓰는\s*법)/
const WHEN = /(오늘|내일|모레|이번\s*주|다음\s*주|담주|금주|주간|요일|\d+\s*월|\d+\s*일)/

function plus(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** 이 말이 일정을 묻는가 */
export function scheduleQuery(text: string, today: string): ScheduleQuery | null {
  const t = String(text ?? '').trim()
  if (!ASK.test(t) || !WHAT.test(t) || ADD.test(t)) return null
  // '○○ 미팅 뭐 준비해?' · '무엇부터 할까 · 순서 정해 줘' 는 일정 목록이 아니라 준비 · 순서 물음(AI 가 할 일 · 업체 자료를 보고)
  if (PREP.test(t)) return null
  // '미팅 · 약속' 만 있고 때(오늘 · 내일 · 이번 주 · 요일 · 날짜)가 없으면 일정 묻기로 보지 않는다
  if (!/(일정|스케줄|할\s*일|할일)/.test(t) && !WHEN.test(t)) return null
  if (/이번\s*주|금주|주간/.test(t)) {
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay()
    const monday = plus(today, -((dow + 6) % 7))
    return { from: today, to: plus(monday, 6), label: '이번 주' }
  }
  if (/다음\s*주|담주/.test(t) && !/요일/.test(t)) {
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay()
    const monday = plus(today, 7 - ((dow + 6) % 7))
    return { from: monday, to: plus(monday, 6), label: '다음 주' }
  }
  const d = dateOfTalk(t, today) || today
  const label = d === today ? '오늘' : d === plus(today, 1) ? '내일' : `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`
  return { from: d, to: d, label }
}

export interface ScheduleClient {
  id: string
  companyName: string
  nextAction?: string
  nextActionDueDate?: string
  archivedAt?: string | null
}

/** 물은 기간의 할 일 · 약속 → 결과 한 장 */
export function scheduleAnswer(q: ScheduleQuery, entries: readonly JournalEntry[], clients: readonly ScheduleClient[], today: string): CommandResult {
  const name = new Map(clients.map((c) => [c.id, c.companyName]))
  const inRange = (d: string) => d >= q.from && d <= q.to
  const rows: CommandRow[] = []
  const day = (d: string) => (q.from === q.to ? '' : `${Number(d.slice(5, 7))}/${Number(d.slice(8))} · `)
  const who = (e: JournalEntry) => (e.clientId && name.get(e.clientId) && !e.content.includes(name.get(e.clientId) ?? '') ? ` · ${name.get(e.clientId)}` : '')
  const todos = entries.filter((e) => e.entryType === 'follow_up' && !isDailyTodo(e))
  const late = q.from === today ? todos.filter((e) => !e.completed && e.dueDate && e.dueDate < today) : []
  for (const e of late.slice(0, 5)) rows.push({ label: `늦음 · ${Number(e.dueDate.slice(5, 7))}/${Number(e.dueDate.slice(8))}`, value: `${e.content}${who(e)}`, strong: true })
  const due = todos.filter((e) => e.dueDate && inRange(e.dueDate)).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || Number(a.completed) - Number(b.completed))
  for (const e of due) rows.push({ label: `${day(e.dueDate)}${e.completed ? '끝냄' : '할 일'}`, value: `${e.content}${who(e)}` })
  if (q.from <= today && today <= q.to) {
    for (const e of entries.filter(isDailyTodo)) rows.push({ label: dailyDoneOn(e, today) ? '매일 · 오늘 함' : '매일', value: e.content })
  }
  const meets = clients.filter((c) => !c.archivedAt && c.nextAction && c.nextActionDueDate && inRange(c.nextActionDueDate)).sort((a, b) => (a.nextActionDueDate ?? '').localeCompare(b.nextActionDueDate ?? ''))
  for (const c of meets) rows.push({ label: `${day(c.nextActionDueDate ?? '')}업체 약속`, value: `${c.companyName} · ${c.nextAction}` })
  const open = due.filter((e) => !e.completed).length + meets.length
  const title =
    rows.length === 0
      ? `${q.label}은 잡힌 일정이 없어요`
      : `${q.label} 할 일 ${due.filter((e) => !e.completed).length}개 · 업체 약속 ${meets.length}개${late.length ? ` · 늦은 할 일 ${late.length}개` : ''}`
  return {
    kind: 'schedule',
    ok: true,
    title,
    heard: [`${q.label} 일정`],
    rows: rows.slice(0, 20),
    notes: rows.length > 20 ? [`${rows.length - 20}개 더 있어요 — 일정에서 모두 보세요`] : open === 0 && rows.length ? ['남은 일이 없어요'] : undefined,
    links: [{ label: '일정에서 보기', path: '/ops/calendar' }],
    aiText: [`[${q.label} 일정 — OS 기록 그대로]`, ...rows.map((r) => `${r.label}: ${r.value}`)].join('\n'),
  }
}
