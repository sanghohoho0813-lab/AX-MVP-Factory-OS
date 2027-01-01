/**
 * D-791 한 일 한 장 — AI 비서가 '이번 주 한 일' 물음에 같이 보는 기록 칸(weekSection · D-736)과 같은 함수.
 * 기간 · 고르는 기록(업무 일기 · 그 기간에 끝낸 할 일 · 개인 일정 뺌) · 사람 이름 가리기가 모두 그 함수 것 — 여기서는 줄로 옮기기만.
 * AI 에는 따로 넘기지 않는다(AI 비서가 같은 칸을 스스로 싣는다 — 두 번 보내지 않게).
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { periodOf, weekSection } from '../assistant/turn'
import { dayDealRows, dayDeals } from './dayDeals'
import type { CommandResult, CommandRow } from './types'
import type { WeekAsk } from './weekCommand'

const MAX = 8
const shiftDay = (d: string, n: number): string => {
  const x = new Date(`${d}T00:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
const md = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')

export function runWeekAsk(ask: WeekAsk, journal: readonly JournalEntry[], records: readonly ClientOpsRecord[], today: string): CommandResult {
  // D-801 하루를 물었으면 그 하루만(같은 함수에 기간만 정해 준다)
  const day = ask.day?.date ?? (ask.dayBack === undefined ? '' : shiftDay(today, -ask.dayBack))
  const period = day ? { from: day, to: day, label: ask.day ? ask.day.said : ask.dayBack === 2 ? '그저께' : ask.dayBack === 1 ? '어제' : '오늘' } : periodOf(ask.text, today)
  const link = { label: '일정 열기', path: '/ops/calendar' }
  const label = period?.label ?? '이번 주'
  const section = weekSection(journal, records, today, ask.text, period ?? undefined)
  const all = (section?.rows ?? []) as Record<string, string>[]
  // D-879 통화 · 미팅만 — 업무 일기의 종류(통화)와 글에 든 낱말로 거르기만(아직 안 끝낸 할 일은 뺀다)
  const wordRe = ask.word === 'call' ? /통화|전화/ : /미팅|상담|방문|회의|면담/
  const rows = ask.word ? all.filter((r) => r.상태 !== '할 일' && ((ask.word === 'call' && r.종류 === '통화') || wordRe.test(r.내용))) : all
  if (ask.word) {
    const name = ask.word === 'call' ? '통화' : '미팅'
    const who = new Set(rows.map((r) => r.업체).filter(Boolean)).size
    const shownW: CommandRow[] = [...rows].reverse().slice(0, MAX).map((r, i) => ({ label: `${md(r.날짜)}${r.업체 ? ` · ${r.업체}` : ''}`, value: r.내용, strong: i === 0 }))
    const basis = ask.word === 'call' ? "업무 일기에 '통화' 로 적었거나 글에 통화 · 전화가 든 기록이에요(끝낸 할 일 포함)" : '글에 미팅 · 상담 · 방문 · 회의가 든 기록 · 끝낸 할 일이에요'
    return {
      kind: 'week',
      ok: true,
      title: rows.length ? `${label} ${name} 기록 ${rows.length}건${who ? ` · 업체 ${who}곳` : ''}` : `${label} ${name} 기록이 없어요`,
      heard: [ask.heard],
      rows: shownW,
      notes: [...(rows.length > MAX ? [`그 밖에 ${rows.length - MAX}건 — [일정 열기] 의 전체 기록에서 볼 수 있어요`] : []), basis, ...((section?.total ?? 0) > all.length ? ['기록이 많아 최근 80건 안에서 셌어요'] : [])],
      links: [link],
      aiText: '',
    }
  }
  // D-1063 그 기간에 계약한 곳 · 들어온 돈도 한 일이다(업무 일기에 안 적었어도)
  const deals = period && !ask.word ? dayDealRows(dayDeals(records, period.from, period.to, today), label) : []
  if (period && !rows.length && deals.length) {
    return { kind: 'week', ok: true, title: `${label} — ${deals.map((r) => (/계약|마친/.test(r.label) ? r.label.replace(`${label} `, '') : `들어온 돈 ${r.value.split(' — ')[0]}`)).join(' · ')}`, heard: [ask.heard], rows: deals, notes: ['업무 일기에 남긴 기록은 없어요 — 계약일 · 입금 확인한 날로 셌어요'], links: [link], aiText: '' }
  }
  if (!period || !rows.length) {
    return { kind: 'week', ok: true, title: `${label}${day ? '' : '에'} 남긴 기록이 아직 없어요 — 업무 일기에 적거나 할 일을 끝내면 여기에 모여요`, heard: [ask.heard], rows: [], links: [link], aiText: '' }
  }
  const total = section?.total ?? rows.length
  const done = rows.filter((r) => r.상태 === '끝냄').length
  const clients = new Set(rows.map((r) => r.업체).filter(Boolean)).size
  // 최근 것부터 8줄
  const shown: CommandRow[] = [...rows].reverse().slice(0, MAX).map((r, i) => ({ label: `${md(r.날짜)} · ${r.상태 === '끝냄' ? '끝낸 할 일' : r.종류}${r.업체 ? ` · ${r.업체}` : ''}`, value: r.내용, strong: i === 0 }))
  return {
    kind: 'week',
    ok: true,
    title: `${label} 기록 ${total}건 — 끝낸 할 일 ${done}건${clients ? ` · 업체 ${clients}곳` : ''}`,
    heard: [ask.heard],
    rows: [...deals, ...shown],
    notes: [...(total > MAX ? [`그 밖에 ${total - MAX}건 — [일정 열기] 의 전체 기록에서 볼 수 있어요`] : []), day ? `${md(day)} 하루 · 업무 일기와 그날 끝낸 할 일이에요(개인 일정은 뺌)` : `${period.from.slice(5).replace('-', '/')} ~ ${period.to.slice(5).replace('-', '/')} · 업무 일기와 그 기간에 끝낸 할 일이에요(개인 일정은 뺌)`],
    links: [link],
    aiText: '',
  }
}
