/**
 * D-927 '알려 달라고 한 거 뭐 있어 · 알림 걸어 둔 거 보여 줘' 한 장 — 알려 달라고 한 할 일(D-918 이 기기 표시) 가운데 안 끝난 것.
 * 오늘 · 다가오는 차례(매일 하는 것은 '매일'). 읽기만 한다 — 지우기 · 끝내기는 할 일 창에서.
 * 알림은 이 기기에서 뜨므로 목록도 이 기기에서 걸어 둔 것만이다(다른 기기에서 말한 것은 그 기기에서).
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { dailyDoneOn, isDailyTodo } from '../journalKind'
import type { CommandResult, CommandRow } from './types'

/** '알려 달라고 한 거 뭐 있어 · 알림 걸어 둔 거 · 리마인더 뭐 있어 · 알람 맞춰 둔 거' */
const REMIND_LIST = /(?:알려\s*(?:달라고|주기로)\s*한\s*(?:거|것|일|게)|알림\s*(?:걸어|맞춰|해)\s*(?:놓은|놨던|둔|두었던)\s*(?:거|것|일|게)?|리마인더|리마인드\s*(?:한|걸어\s*둔)\s*(?:거|것)|알람\s*(?:맞춰|걸어)\s*(?:놓은|둔)\s*(?:거|것)?|(?:맞춰\s*(?:놓은|둔)\s*|걸어\s*(?:놓은|둔)\s*)?알람(?:\s*목록)?|알림\s*목록)\s*(?:이|가|은|는)?\s*(?:뭐|뭐야|뭐\s*있어|있어|있나|보여\s*줘|알려\s*줘|몇\s*개)?\s*\??$/
export const remindListAsk = (text: string): boolean => {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  return t.length <= 30 && REMIND_LIST.test(t)
}

const md = (iso: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')

export function remindListResult(entries: readonly JournalEntry[], remindIds: ReadonlySet<string>, records: readonly Pick<ClientOpsRecord, 'id' | 'companyName'>[], today: string): CommandResult {
  const names = new Map(records.map((r) => [r.id, r.companyName.replace(/\(주\)|㈜|주식회사/g, '').trim()]))
  const live = entries.filter((e) => remindIds.has(e.id) && e.entryType === 'follow_up' && (isDailyTodo(e) ? true : !e.completed && (e.dueDate ?? '') >= today))
  const rows: CommandRow[] = live
    .sort((a, b) => (isDailyTodo(a) ? '0' : a.dueDate || '9').localeCompare(isDailyTodo(b) ? '0' : b.dueDate || '9') || a.content.localeCompare(b.content))
    .slice(0, 12)
    .map((e) => {
      const day = isDailyTodo(e) ? `매일${dailyDoneOn(e, today) ? ' · 오늘 함' : ''}` : e.dueDate === today ? '오늘' : md(e.dueDate ?? '')
      const who = e.clientId && names.get(e.clientId) && !e.content.includes(names.get(e.clientId) ?? '') ? ` · ${names.get(e.clientId)}` : ''
      return { label: day, value: `${e.content}${who}` }
    })
  if (!rows.length) {
    return {
      kind: 'reminders',
      ok: true,
      title: '알려 달라고 하신 일이 없어요',
      heard: ['알려 달라고 한 일 보기'],
      rows: [],
      notes: ['이 기기에서 걸어 둔 것만 보여요 — 알림은 이 기기로 와요'],
      says: ['30분 뒤에 세무사 전화하라고 알려 줘', '매일 아침 9시에 약 먹으라고 알려 줘'],
      links: [],
      aiText: '',
    }
  }
  return {
    kind: 'reminders',
    ok: true,
    title: `알려 달라고 하신 일 ${live.length}개`,
    heard: ['알려 달라고 한 일 보기'],
    rows,
    notes: ['그 시각에 이 기기로 알려 드려요 — 끝내거나 지우는 것은 할 일 창에서'],
    links: [{ label: '일정에서 보기', path: '/ops/calendar' }],
    aiText: '',
  }
}
