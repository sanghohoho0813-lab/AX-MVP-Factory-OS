/**
 * D-966 누구를 만났는지 묻기 — '어제 누구 만났지 · 지난주에 만난 고객 누구야 · 이번 주에 미팅한 업체 어디야 · 마지막으로 통화한 고객 누구야 · 지난번에 만난 업체 어디였지'
 *
 * 업무 일기(통화 · 미팅 · 상담 · 방문 메모 · 끝낸 할 일)를 그 기간으로 거르기만 한다 — 업체 최근 기록(D-793)과 같은 기록 · 새 계산 0.
 * 앞으로의 약속('내일 누구 만나 · 이번 주 미팅 뭐 있어')은 일정 한 장이 받는다 · 업체를 말한 것은 그 업체 최근 기록.
 * 줄에 메모 글이 그대로 들어가므로(사람 이름이 있을 수 있다) AI · 소리로 넘기지 않는다.
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { localDateOf } from '../../lib/appClock'
import { APPT_DONE_KEY } from '../apptDue'
import { JOURNAL_TYPE_LABEL } from '../journalService'
import type { CommandResult, CommandRow } from './types'
import { namedSpan } from './moneyCompare'
import { pastDateOf } from './writeCommand'

export type MetFocus = 'meet' | 'call' | 'any'
export type MetSpan = 'today' | 'yesterday' | 'thisWeek' | 'lastWeek' | 'thisMonth' | 'lastMonth' | 'thisYear' | 'day' | 'range' | 'latest'
export interface MetAsk {
  kind: 'met'
  focus: MetFocus
  span: MetSpan
  /** '몇 곳 · 몇 명' — 수를 물었다 */
  count: boolean
  /** span 'day' — 그날(돈 적기와 같은 지난 날 읽기 pastDateOf · '그저께 · 지난 금요일 · 12월 3일') */
  day?: string
  dayWord?: string
  /** span 'range' — 달 · 분기 · 해를 이름으로('12월에 · 작년에 · 지난 분기에' D-1081) */
  range?: { from: string; to: string; label: string }
  heard: string
}

/** 지난 일 — 만났다 · 통화했다 · 연락했다(앞으로의 '만날 · 미팅할' 은 받지 않는다) */
const DID = /(만났|만난(?!다)|다녀(?:왔|온)|다녔|(?:미팅|회의|통화|전화|연락|상담|방문|면담)(?:을|를)?\s*(?:했|한(?!다)))/
/** 누구 · 어디 · 몇 곳을 묻는 말 */
const WHO = /(누구|누굴|어디|어느\s*(?:업체|고객|회사|곳)|몇\s*(?:곳|군데|명|분|개\s*업체|업체)|업체\s*(?:뭐|어디)|고객\s*(?:뭐|어디))/
const FUTURE = /(만날|미팅할|통화할|전화할|연락할|방문할|상담할|예정|잡혀|잡힌|해야|하기로|할\s*거|할까|한다|내일|모레|다음\s*(?:주|달)|이따)/
const NOT = /(적어|넣어|메모해|기록해|남겨|지워|삭제|보내|바꿔|고쳐|옮겨|미뤄|등록해|만들어|열어|안\s*(?:만난|통화한|연락한)|못\s*(?:만난|통화한)|오래|\s중(?:에|에서)?\s|가운데|계약|주소|서류|전화\s*번호|연락처|매출|직원|남았)/
/** 이 길잡이가 모르는 때 말(그저께 · 요일 · 날짜 · 올해 …)이 있으면 받지 않는다 — 묻지 않은 기간으로 답하지 않게 */
const OTHER_TIME = /(그저께|그제|엊그제|[월화수목금토일]요일|\d+\s*월|\d+\s*일|올해|작년|재작년|분기|상반기|하반기|며칠|\d+\s*(?:일|주|달|개월)\s*전)/

function spanOf(t: string): MetSpan {
  if (/오늘/.test(t)) return 'today'
  if (/어제/.test(t)) return 'yesterday'
  if (/(지난\s*주|저번\s*주)/.test(t)) return 'lastWeek'
  if (/(이번\s*주|금주)/.test(t)) return 'thisWeek'
  if (/(지난\s*달|저번\s*달|지난달)/.test(t)) return 'lastMonth'
  if (/(이번\s*달|이달)/.test(t)) return 'thisMonth'
  return 'latest'
}

const SPAN_WORD: Record<MetSpan, string> = { today: '오늘', yesterday: '어제', thisWeek: '이번 주', lastWeek: '지난주', thisMonth: '이번 달', lastMonth: '지난달', thisYear: '올해', day: '그날', range: '', latest: '최근' }

export function metAsk(text: string, clientCount: number, today = ''): MetAsk | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 6 || t.length > 40 || clientCount > 0) return null
  if (!DID.test(t) || !WHO.test(t) || FUTURE.test(t) || NOT.test(t)) return null
  const focus: MetFocus = /(통화|전화)/.test(t) ? 'call' : /(연락)/.test(t) ? 'any' : 'meet'
  // 다른 때 말 — 올해는 1월 1일부터 · 하루를 집은 말('그저께 · 지난 금요일 · 12월 3일')은 돈 적기와 같은 지난 날 읽기로 그날만 · 못 읽으면 받지 않는다(묻지 않은 기간으로 답하지 않게)
  if (OTHER_TIME.test(t)) {
    const what0 = focus === 'call' ? '통화한' : focus === 'any' ? '연락한' : '만난'
    const count0 = /몇\s*(?:곳|군데|명|분|개)/.test(t)
    if (/올해|금년/.test(t) && !/(작년|재작년|분기|반기|\d+\s*월)/.test(t)) return { kind: 'met', focus, span: 'thisYear', count: count0, heard: `올해 ${what0} 업체` }
    const named = today && !/재작년|\d+\s*월\s*\d+\s*일|요일/.test(t) ? namedSpan(t, today) : null
    if (named) return { kind: 'met', focus, span: 'range', count: count0, range: named, heard: `${named.label} ${what0} 업체` }
    if (!today || /(올해|작년|재작년|분기|반기|며칠|전에)/.test(t)) return null
    const d = pastDateOf(t, today)
    if (!d || d.date > today) return null
    return { kind: 'met', focus, span: 'day', count: count0, day: d.date, dayWord: d.said, heard: `${d.said} ${what0} 업체` }
  }
  const span = spanOf(t)
  const count = /몇\s*(?:곳|군데|명|분|개)/.test(t)
  const what = focus === 'call' ? '통화한' : focus === 'any' ? '연락한' : '만난'
  return { kind: 'met', focus, span, count, heard: `${span === 'latest' ? '최근에' : SPAN_WORD[span]} ${what} 업체` }
}

const ymdShift = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
function rangeOf(span: MetSpan, today: string, day?: string): { from: string; to: string } {
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7
  const mon = ymdShift(today, -dow)
  const [y, m] = today.split('-').map(Number)
  switch (span) {
    case 'today':
      return { from: today, to: today }
    case 'day':
      return { from: day ?? today, to: day ?? today }
    case 'thisYear':
      return { from: `${today.slice(0, 4)}-01-01`, to: today }
    case 'yesterday':
      return { from: ymdShift(today, -1), to: ymdShift(today, -1) }
    case 'thisWeek':
      return { from: mon, to: today }
    case 'lastWeek':
      return { from: ymdShift(mon, -7), to: ymdShift(mon, -1) }
    case 'thisMonth':
      return { from: `${today.slice(0, 7)}-01`, to: today }
    case 'lastMonth': {
      const py = m === 1 ? y - 1 : y
      const pm = m === 1 ? 12 : m - 1
      const last = new Date(Date.UTC(py, pm, 0)).getUTCDate()
      return { from: `${py}-${String(pm).padStart(2, '0')}-01`, to: `${py}-${String(pm).padStart(2, '0')}-${String(last).padStart(2, '0')}` }
    }
    default:
      return { from: ymdShift(today, -60), to: today }
  }
}

const MEET = /(미팅|상담|방문|회의|만남|만났|면담|찾아\s*(?:갔|뵈))/
const CALL = /(통화|전화(?!\s*번호))/
/** 앞으로 할 일을 적어 둔 글('미팅 잡기 · 미팅 예정 · 방문 준비')은 만난 기록이 아니다(끝낸 할 일은 만난 것) */
const PLAN = /(잡기|잡아|예정|준비|할\s*것|하기$)/
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`

/** 그 기간에 만난 · 통화한 업체 — 업체 최근 기록과 같은 기록(업무 일기 · 끝낸 할 일 · 개인 일정 빼고) */
export function metResult(ask: MetAsk, records: readonly ClientOpsRecord[], journal: readonly JournalEntry[], today: string): CommandResult {
  const name = new Map(records.map((r) => [r.id, r.companyName]))
  const { from, to } = ask.range ?? rangeOf(ask.span, today, ask.day)
  // D-1007 약속 결과 줄은 첫 줄('방문 — 했어요')만 본다 — 그 밑은 들은 말이라 '예정 · 준비' 가 들어 있어도 만난 것은 만난 것이다
  const head = (j: JournalEntry) => (j.serviceKey === APPT_DONE_KEY ? j.content.split('\n')[0] : j.content)
  const fits = (j: JournalEntry) =>
    ask.focus === 'call' ? j.entryType === 'call' || CALL.test(head(j)) : ask.focus === 'meet' ? MEET.test(head(j)) : j.entryType === 'call' || CALL.test(head(j)) || MEET.test(head(j)) || /연락/.test(head(j))
  const hits = journal
    .filter((j) => j.clientId && name.has(j.clientId) && j.serviceKey !== 'personal' && !(j.entryType === 'follow_up' && !j.completed))
    .map((j) => ({ j, day: j.entryType === 'follow_up' && j.completedAt ? localDateOf(j.completedAt) : j.entryDate }))
    .filter((x) => x.day && x.day >= from && x.day <= to && x.day <= today && fits(x.j) && (x.j.entryType === 'follow_up' || !PLAN.test(head(x.j))))
    .sort((a, b) => b.day.localeCompare(a.day) || b.j.createdAt.localeCompare(a.j.createdAt))
  // 업체마다 가장 최근 한 줄
  const seen = new Set<string>()
  const per = hits.filter((x) => (seen.has(x.j.clientId!) ? false : (seen.add(x.j.clientId!), true)))
  const what = ask.focus === 'call' ? '통화한' : ask.focus === 'any' ? '연락한' : '만난'
  const when = ask.span === 'latest' ? '' : ask.span === 'day' && ask.day ? `${ask.dayWord ?? ''}(${md(ask.day)}) ` : ask.range ? `${ask.range.label} ` : `${SPAN_WORD[ask.span]} `
  const link = { label: '일정에서 보기', path: '/ops/calendar' }
  if (!per.length) {
    return {
      kind: 'met',
      ok: true,
      title: `${when || '최근 두 달 동안 '}${what} 업체 기록이 없어요`,
      heard: [ask.heard],
      rows: [],
      notes: ['업무 일기에 통화 · 미팅을 적어 두거나 그 할 일을 끝내면 여기에 나와요'],
      links: [link],
      aiText: '',
    }
  }
  const shown = ask.span === 'latest' && !ask.count ? per.slice(0, 5) : per.slice(0, 8)
  const rows: CommandRow[] = shown.map((x, i) => ({
    label: `${name.get(x.j.clientId!) ?? '업체'} · ${md(x.day)} ${x.j.entryType === 'follow_up' ? '끝낸 할 일' : JOURNAL_TYPE_LABEL[x.j.entryType] ?? '기록'}`,
    value: x.j.content.replace(/\s+/g, ' ').trim().slice(0, 100),
    strong: i === 0,
  }))
  const first = per[0]
  const title =
    ask.span === 'latest' && !ask.count
      ? `마지막으로 ${what} 곳 — ${name.get(first.j.clientId!) ?? '업체'}(${md(first.day)})`
      : `${when}${what} 업체 ${per.length}곳`
  return {
    kind: 'met',
    ok: true,
    title,
    heard: [ask.heard],
    rows,
    notes: per.length > shown.length ? [`최근 ${shown.length}곳만 보여요`] : undefined,
    links: [link],
    aiText: '',
  }
}
