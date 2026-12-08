/**
 * D-793 업체 최근 기록 한 장 — 업체 화면 › 업무 일기에 보이는 그 기록(업무 일기 · 끝낸 할 일)을 최근 것부터.
 * 아직 안 끝낸 할 일은 '한 일' 이 아니라서 뺀다(그것은 일정 묻기 · 업체 한 줄 '다음 할 일'). 개인 일정은 뺀다.
 * 기간 말(이번 주 · 지난달)은 AI 비서와 같은 기간 함수(periodOf)로 읽는다.
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { localDateOf } from '../../lib/appClock'
import { JOURNAL_TYPE_LABEL } from '../journalService'
import { periodOf } from '../assistant/turn'
import type { HistoryAsk } from './historyCommand'
import type { CommandResult, CommandRow } from './types'

const MAX = 6
const md = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)
const agoText = (day: string, today: string) => {
  const d = daysBetween(day, today)
  return d <= 0 ? '오늘' : d === 1 ? '어제' : `${d}일 전`
}

const FOCUS_WORD: Record<HistoryAsk['focus'], string> = { all: '기록', call: '통화 기록', meet: '미팅 기록', memo: '메모' }
const FOCUS_TEST: Record<HistoryAsk['focus'], (j: JournalEntry) => boolean> = {
  all: () => true,
  call: (j) => j.entryType === 'call' || /(통화|전화)/.test(j.content),
  meet: (j) => /(미팅|상담|방문|회의)/.test(j.content),
  memo: (j) => j.entryType === 'note',
}

export function runHistoryAsk(ask: HistoryAsk, record: ClientOpsRecord, journal: readonly JournalEntry[], today: string): CommandResult {
  const name = record.companyName
  const link = { label: '업무 일기 열기', path: `/ops/clients/${encodeURIComponent(record.id)}?tab=journal` }
  const period = periodOf(ask.text, today)
  const mine = journal
    .filter((j) => j.clientId === record.id && j.serviceKey !== 'personal' && !(j.entryType === 'follow_up' && !j.completed))
    .map((j) => ({ j, day: j.entryType === 'follow_up' && j.completed && j.completedAt ? localDateOf(j.completedAt) : j.entryDate }))
    .filter((x) => x.day <= today && (!period || (x.day >= period.from && x.day <= period.to)))
    .sort((a, b) => b.day.localeCompare(a.day) || b.j.createdAt.localeCompare(a.j.createdAt))
  const when = period ? `${period.label} ` : ''
  if (!mine.length) {
    return {
      kind: 'client-history',
      ok: true,
      title: `${name} — ${when}남긴 기록이 아직 없어요`,
      heard: [ask.heard],
      rows: [],
      notes: [`'${name} 메모해 줘 …' 라고 말하면 바로 적어요`],
      links: [link],
      aiText: '',
    }
  }
  const focused = mine.filter((x) => FOCUS_TEST[ask.focus](x.j))
  const shownFrom = focused.length ? focused : mine
  const fell = ask.focus !== 'all' && !focused.length
  const rows: CommandRow[] = shownFrom.slice(0, MAX).map((x, i) => ({
    label: `${md(x.day)} · ${x.j.entryType === 'follow_up' ? '끝낸 할 일' : (JOURNAL_TYPE_LABEL[x.j.entryType] ?? '기록')}`,
    value: x.j.content.replace(/\s+/g, ' ').trim().slice(0, 140),
    strong: i === 0,
  }))
  const last = shownFrom[0].day
  const word = fell ? '기록' : FOCUS_WORD[ask.focus]
  return {
    kind: 'client-history',
    ok: true,
    title: `${name} ${when}${word} ${shownFrom.length}건 — 마지막은 ${md(last)}(${agoText(last, today)})`,
    heard: [ask.heard],
    rows,
    notes: [
      ...(fell ? [`${FOCUS_WORD[ask.focus]}이라고 적힌 것은 없어 남긴 기록을 최근 것부터 보여 드려요`] : []),
      ...(shownFrom.length > MAX ? [`그 밖에 ${shownFrom.length - MAX}건 — [업무 일기 열기] 에서 볼 수 있어요`] : []),
      '업무 일기에 남긴 것과 끝낸 할 일이에요',
    ],
    links: [link],
    aiText: '',
  }
}
