/**
 * D-867 그날 준비 한 장 — "내일 준비해 줘" · "내일 뭐 챙겨야 돼" · "금요일 미팅 뭐 준비해야 돼"
 *
 * 그날 잡힌 업체 약속 · 할 일(일정과 같은 기록) + 약속이 있는 업체마다 챙길 것:
 *   덜 받은 서류(업체 한 줄 '서류' 와 같은 함수 pendingDocs) · 받을 날이 지난 돈(돈 탭 moneyPlanOf) · 아직 안 보낸 약속 안내(보낼 안내 판 outboundNotices)
 * 새 계산 · 새 판단을 만들지 않는다 — 그 화면들이 쓰는 값을 한 장에 모으기만(보기만 · 쓰는 일 0).
 * 줄에 할 일 글(사람 이름이 들 수 있다)이 실려 AI 에는 넘기지 않는다(일정 한 장과 같게).
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { particle } from '../../lib/josa'
import { moneyPlanOf } from '../feeStatus'
import { goKindOf, placeOf } from '../goOut'
import { isDailyTodo } from '../journalKind'
import { areaLabel, areaOf, nearStops } from '../nearby'
import type { OutboundNotice } from '../outbound'
import { pendingDocs } from './clientCommand'
import type { ScheduleQuery } from './scheduleCommand'
import type { CommandResult, CommandRow } from './types'
import { manWon } from './types'

const MAX_MEET = 4
const MAX_TODO = 5
const short = (name: string) => name.replace(/\(주\)|㈜|주식회사/g, '').trim()
const MEETING = /(미팅|상담|방문|회의|만나|만남|발표|설명회|PT)/

export function prepResult(q: ScheduleQuery, entries: readonly JournalEntry[], records: readonly ClientOpsRecord[], notices: readonly OutboundNotice[], today: string): CommandResult {
  const day = q.from
  const label = q.label
  const name = new Map(records.map((r) => [r.id, r.companyName]))
  const who = (e: JournalEntry) => (e.clientId && name.get(e.clientId) && !e.content.includes(name.get(e.clientId) ?? '') ? ` · ${name.get(e.clientId)}` : '')
  const todos = entries.filter((e) => e.entryType === 'follow_up' && !isDailyTodo(e) && !e.completed && e.dueDate === day)
  // 약속이 있는 업체마다 챙길 것 — 챙길 것이 있는 곳 먼저(같으면 이름 순서)
  const meets = records
    .filter((r) => !r.archivedAt && r.nextAction.trim() && r.nextActionDueDate === day)
    .map((r) => {
      const docs = pendingDocs(r, today).labels.length
      const overdue = moneyPlanOf(r, today).overdue
      const notice = notices.some((n) => n.clientId === r.id && n.kind === 'meet')
      return { r, docs, notice, need: [docs ? `덜 받은 서류 ${docs}개` : '', overdue > 0 ? `받을 날 지난 돈 ${manWon(overdue)}` : '', notice ? '약속 안내 아직 안 보냄' : ''].filter(Boolean) }
    })
    .sort((a, b) => b.need.length - a.need.length || a.r.companyName.localeCompare(b.r.companyName, 'ko'))
  const rows: CommandRow[] = []
  const says: string[] = []
  const needs = meets.reduce((s, m) => s + m.need.length, 0)
  const unsent = meets.some((m) => m.notice)
  meets.slice(0, MAX_MEET).forEach(({ r, docs, need }, i) => {
    rows.push({ label: `약속 · ${r.companyName}`, value: `${r.nextAction.trim()}${need.length ? ` — ${need.join(' · ')}` : ''}`, ...(i === 0 ? { strong: true } : {}) })
    if (i === 0) {
      if (docs) says.push(`${short(r.companyName)} 서류 뭐 남았어`)
      // 말하기 대본은 만나는 약속일 때만(통화 · 서류 확인에는 내밀지 않는다) · 구독 고객에게는 닫힌 길이라 내밀지 않는다
      if (!q.basic && MEETING.test(r.nextAction)) says.push(`${short(r.companyName)} 말하기 대본 보여 줘`)
    }
  })
  // D-1121 찾아가는 약속이 있는 날 — 같은 시 · 군 · 구에서 들를 까닭이 있는 고객(약속 나서기 창과 같은 함수 · 첫 방문 약속 하나만)
  const trip = meets.map((m) => m.r).find((r) => goKindOf(r.nextAction) === 'visit' && (areaOf(placeOf(r).text) ?? areaOf(r.businessAddress)))
  const area = trip ? (areaOf(placeOf(trip).text) ?? areaOf(trip.businessAddress)) : null
  if (trip && area) {
    const near = nearStops(records, area, day, today, entries, meets.map((m) => m.r.id)).here
    if (near.length) {
      rows.push({ label: `${areaLabel(area)} 가는 김에`, value: `${near[0].record.companyName} — ${near[0].whys[0].text}${near.length > 1 ? ` · 외 ${near.length - 1}곳` : ''}` })
      says.push(`${short(trip.companyName)} 가는 김에 들를 곳 있어`)
    }
  }
  todos.slice(0, MAX_TODO).forEach((e) => rows.push({ label: '할 일', value: `${e.content}${who(e)}` }))
  if (unsent) says.push('오늘 보낼 안내 뭐 있어')
  const notes: string[] = []
  if (meets.length > MAX_MEET) notes.push(`약속 ${meets.length - MAX_MEET}건 더 — [일정에서 보기] 에서 볼 수 있어요`)
  if (todos.length > MAX_TODO) notes.push(`할 일 ${todos.length - MAX_TODO}개 더 — [일정에서 보기] 에서 볼 수 있어요`)
  if (meets.length) notes.push(needs ? '약속이 있는 업체의 서류 · 돈 · 보낼 안내를 같이 봤어요(보기만 했어요)' : '약속이 있는 업체에 덜 받은 서류 · 지난 돈 · 안 보낸 안내는 없어요')
  const parts = [meets.length ? `약속 ${meets.length}건` : '', todos.length ? `할 일 ${todos.length}개` : '', needs ? `챙길 것 ${needs}가지` : ''].filter(Boolean)
  return {
    kind: 'prep',
    ok: true,
    title: parts.length ? `${label} 준비 — ${parts.join(' · ')}` : `${label}${particle(label, '은/는')} 잡힌 약속 · 할 일이 없어요 — 준비할 것이 없어요`,
    heard: [`${label} 준비`],
    rows,
    ...(notes.length ? { notes } : {}),
    ...(says.length ? { says } : {}),
    links: [{ label: '일정에서 보기', path: '/ops/calendar' }, ...(meets.length === 1 ? [{ label: '업체 화면 열기', path: `/ops/clients/${encodeURIComponent(meets[0].r.id)}` }] : [])],
    aiText: '',
  }
}
