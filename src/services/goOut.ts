/**
 * D-1043 약속 나서기 — 다음 약속에 가기 전에 필요한 것 한 장(만나는 곳 · 길찾기 · 달력에 넣기).
 *
 * 앱이 알려 주는 알림은 화면이 열려 있을 때만 울린다(D-906). 그래서 약속을 '쓰던 휴대폰 달력' 에 넣어, 앱을 닫아도 휴대폰이 울리게 한다.
 *  - 만나는 곳은 업체 기록의 주소 그대로 — 다른 곳에서 만나면 그 약속에만 적는다(약속 날이 바뀌면 다시 묻는다).
 *  - 우리가 달력에 넣는 것이 아니다 — 달력 화면을 열거나 파일을 만들 뿐. 넣었는지는 모르므로 '넣었어요' 라고 쓰지 않는다.
 *  - 약속이 바뀌어도 달력은 저절로 바뀌지 않는다 — 예전 것을 지우라고 알린다(calStale).
 * 순수 함수만(외부 부름 0 · 주소를 어디에도 보내지 않는다 — 길찾기는 사람이 눌러 여는 링크).
 */
import { apptName, isCallAppt, isMeetingAppt } from './apptKind'
import { clockLabel, meetClock } from './notify/notifyPlan'
import { friendlyDate } from './clientOpsNextAction'
import { PLACE_MAX, tidyPlace, type ApptGo } from './apptGo'
import type { ClientOpsRecord } from '../types/clientOps'

const YMD = /^\d{4}-\d{2}-\d{2}$/
/** 끝나는 때를 모르면 한 시간으로 — 달력에서 바로 고칠 수 있다 */
export const GO_MINUTES = 60

type Rec = Pick<ClientOpsRecord, 'companyName' | 'businessAddress' | 'nextAction' | 'nextActionDueDate'> & { apptGo?: ApptGo }

/** 무엇을 하러 가는 약속인가 — visit 찾아감 · mine 고객이 오심 · remote 화상 · 통화 · task 혼자 하는 일 */
export type GoKind = 'visit' | 'mine' | 'remote' | 'task'
const REMOTE = /화상|온라인|비대면|줌\s*(?:미팅|회의|상담)|구글\s*미트|팀즈|\b(?:zoom|meet)\b/i
const COMES = /내방|(?:저희|우리|제)\s*사무실|사무실(?:로|에)\s*(?:오|방문)/

export function goKindOf(text: string): GoKind {
  if (isCallAppt(text) || REMOTE.test(text)) return 'remote'
  if (!isMeetingAppt(text)) return 'task'
  return COMES.test(text) ? 'mine' : 'visit'
}

/** 아직 남은 약속인가(날짜가 오늘이거나 뒤) */
export const hasAhead = (r: Rec, today: string): boolean => YMD.test(r.nextActionDueDate) && r.nextActionDueDate >= today && r.nextAction.trim() !== ''

export interface GoPlace {
  text: string
  /** typed 이 약속에만 적은 곳 · company 회사 주소 · none 모름 */
  from: 'typed' | 'company' | 'none'
}

/** 만나는 곳 — 이 약속에 적은 곳 → 찾아가는 약속이면 회사 주소 → 모름 */
export function placeOf(r: Rec): GoPlace {
  const typed = r.apptGo?.date === r.nextActionDueDate ? (r.apptGo?.place ?? '') : ''
  if (typed) return { text: typed, from: 'typed' }
  const addr = tidyPlace(r.businessAddress, 200)
  return goKindOf(r.nextAction) === 'visit' && addr ? { text: addr, from: 'company' } : { text: '', from: 'none' }
}

/** 지난번에 적어 둔 다른 곳 — 약속 날이 바뀌면 저절로 쓰지 않고 한 번 누르게 */
export const lastPlace = (r: Rec): string => (r.apptGo && r.apptGo.date !== r.nextActionDueDate ? (r.apptGo.place ?? '') : '')

/**
 * 지도에서 찾을 말 — 도로명 · 지번까지만. 층 · 호수 · 괄호가 붙으면 지도가 '찾는 곳이 없다' 고 한다.
 * 주소 꼴이 아니면(가게 이름 · '강남역 11번 출구') 적힌 그대로.
 */
export function mapQuery(place: string): string {
  const t = place.replace(/\([^)]*\)?/g, ' ').replace(/^\s*\[?\d{5}\]?\s+/, '').replace(/[,·]/g, ' ').replace(/\s+/g, ' ').trim()
  const road = /^(.*?[가-힣0-9]+(?:대로|로|길)(?:\s*\d+번?[가나다라]?길)?\s*(?:지하\s*)?\d+(?:-\d+)?)(?=\s|번지|$)/.exec(t)
  if (road) return road[1].trim()
  const lot = /^(.*?[가-힣0-9]+(?:동|리|가|읍|면)\s*(?:산\s*)?\d+(?:-\d+)?)(?=\s|번지|$)/.exec(t)
  return lot ? lot[1].trim() : t
}

/** 주소 꼴로 적었나(도로명 · 지번) — '강남역 스타벅스' 는 아니다 */
export const looksAddress = (place: string): boolean => {
  const t = place.trim()
  return /[가-힣]/.test(t) && /\s/.test(t) && /[가-힣0-9]+(?:대로|로|길|동|리|가|읍|면)\s*(?:지하\s*|산\s*)?\d+(?:-\d+)?(?=\s|번지|,|$)/.test(t)
}

export const kakaoMapUrl = (place: string): string => `https://map.kakao.com/link/search/${encodeURIComponent(mapQuery(place))}`
export const naverMapUrl = (place: string): string => `https://map.naver.com/p/search/${encodeURIComponent(mapQuery(place))}`

/* ------------------------------------------------------------------ */
/* 달력                                                                 */
/* ------------------------------------------------------------------ */

export interface CalEvent {
  uid: string
  title: string
  date: string
  /** 하루 안의 분 — 시각을 안 정했으면 null(하루 종일) */
  clock: number | null
  minutes: number
  place: string
  /** 업체 화면 주소 — 달력에서 눌러 들어온다 */
  url: string
}

/** 약속 → 달력 한 칸(날짜가 없으면 null). 고객 전화 · 메모는 싣지 않는다 — 다른 달력 서비스로 나가는 글이다 */
export function calEventOf(r: Rec & Pick<ClientOpsRecord, 'id'>, origin = ''): CalEvent | null {
  if (!YMD.test(r.nextActionDueDate) || !r.nextAction.trim()) return null
  const name = apptName(r.nextAction)
  const company = r.companyName.trim()
  const clock = meetClock(r.nextAction)?.clock ?? null
  return {
    uid: `${r.id}-${r.nextActionDueDate}-${clock ?? 'day'}@ax-mvp-factory-os`,
    title: company && !name.includes(company) ? `${company} ${name}` : name,
    date: r.nextActionDueDate,
    clock,
    minutes: GO_MINUTES,
    place: placeOf(r).text,
    url: origin ? `${origin.replace(/\/+$/, '')}/ops/clients/${encodeURIComponent(r.id)}` : '',
  }
}

const plain = (ymd: string): string => ymd.replace(/-/g, '')
const nextDay = (ymd: string): string => {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}
/** 한국 시각 → 세계시 'YYYYMMDDTHHMMSSZ'(이 기기 시간대와 상관없이 — 해외에서 열어도 한국 시각 약속) */
const utcStamp = (ymd: string, min: number): string => {
  const at = Date.parse(`${ymd}T00:00:00Z`) + (min - 9 * 60) * 60_000
  return `${new Date(at).toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`
}

/** 구글 달력 '새 일정' 화면 주소 — 칸이 채워진 채 열리고, [저장] 은 사람이 */
export function googleCalUrl(e: CalEvent): string {
  const dates = e.clock === null ? `${plain(e.date)}/${plain(nextDay(e.date))}` : `${utcStamp(e.date, e.clock)}/${utcStamp(e.date, e.clock + e.minutes)}`
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates, ctz: 'Asia/Seoul' })
  if (e.place) q.set('location', e.place)
  if (e.url) q.set('details', e.url)
  return `https://calendar.google.com/calendar/render?${q.toString()}`
}

const esc = (s: string): string => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
/** 한 줄은 75바이트까지 — 넘으면 다음 줄 맨 앞 빈칸으로 잇는다(한글을 반으로 자르지 않는다) */
export function foldIcs(line: string): string {
  const enc = new TextEncoder()
  const out: string[] = []
  let cur = ''
  let size = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (size + n > 74) {
      out.push(cur)
      cur = ' '
      size = 1
    }
    cur += ch
    size += n
  }
  out.push(cur)
  return out.join('\r\n')
}

const alarm = (trigger: string, title: string): string[] => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, `TRIGGER:${trigger}`, 'END:VALARM']

/** 달력 파일(.ics) — 아이폰 · 삼성 · 아웃룩 달력이 읽는 꼴. 시각이 있으면 하루 전 · 1시간 전, 없으면 전날 저녁 6시에 울린다 */
export function icsOf(e: CalEvent, stampIso: string): string {
  const stamp = stampIso.slice(0, 19).replace(/[-:]/g, '')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MIRAE AI LAB OS//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.uid}`,
    `DTSTAMP:${stamp}Z`,
    ...(e.clock === null
      ? [`DTSTART;VALUE=DATE:${plain(e.date)}`, `DTEND;VALUE=DATE:${plain(nextDay(e.date))}`]
      : [`DTSTART:${utcStamp(e.date, e.clock)}`, `DTEND:${utcStamp(e.date, e.clock + e.minutes)}`]),
    `SUMMARY:${esc(e.title)}`,
    ...(e.place ? [`LOCATION:${esc(e.place)}`] : []),
    ...(e.url ? [`DESCRIPTION:${esc(e.url)}`, `URL:${e.url}`] : []),
    ...(e.clock === null ? alarm('-PT6H', e.title) : [...alarm('-P1D', e.title), ...alarm('-PT1H', e.title)]),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return `${lines.map(foldIcs).join('\r\n')}\r\n`
}

/** 내려받는 파일 이름 — 한글 이름은 'download' 로 바꿔 버리는 브라우저가 있다(끝의 .ics 가 사라지면 달력이 열지 못한다) */
export const icsName = (e: CalEvent): string => `appointment-${e.date}.ics`

/* ------------------------------------------------------------------ */
/* 기록                                                                 */
/* ------------------------------------------------------------------ */

/** 만나는 곳을 이 약속에 적는다 — 비우면 회사 주소로 돌아간다 */
export function withApptPlace<T extends Rec>(r: T, date: string, place: string): T {
  // 창을 연 뒤 약속 날이 바뀌었으면 다른 약속이다 — 그 약속에 적지 않는다
  if (r.nextActionDueDate !== date) return r
  const p = tidyPlace(place, PLACE_MAX)
  const next: ApptGo = { date, ...(p ? { place: p } : {}), ...(r.apptGo?.cal ? { cal: r.apptGo.cal } : {}) }
  const { apptGo: _old, ...rest } = r
  void _old
  return (p || next.cal ? { ...rest, apptGo: next } : rest) as T
}

/** 달력 화면 · 파일을 연 때를 적는다 — 나중에 약속이 바뀌면 예전 것을 지우라고 알리려고 */
export function withCalOpened<T extends Rec>(r: T, seen: { date: string; text: string }, at: string): T {
  if (r.nextActionDueDate !== seen.date || r.nextAction !== seen.text) return r
  const place = r.apptGo?.date === seen.date ? r.apptGo.place : undefined
  return { ...r, apptGo: { date: seen.date, ...(place ? { place } : {}), cal: { date: seen.date, text: seen.text, at } } }
}

const whenWord = (date: string, text: string): string => {
  const c = meetClock(text)
  return `${friendlyDate(date)}${c ? ` ${clockLabel(c.clock).replace(/ 30분$/, ' 반')}` : ''}`
}

/** 달력에 넣은 뒤 약속이 바뀌었나 — 달력에 남아 있을 예전 때('12월 31일(목) 오후 2시') · 아니면 ''. 이미 지난 때는 말하지 않는다(다녀와서 다음 약속을 정한 것) */
export function calStale(r: Rec, today: string, nowMin = 0): string {
  const c = r.apptGo?.cal
  if (!c || c.date < today || (c.date === today && nowMin >= (meetClock(c.text)?.clock ?? 24 * 60))) return ''
  const same = c.date === r.nextActionDueDate && (meetClock(c.text)?.clock ?? null) === (meetClock(r.nextAction)?.clock ?? null) && apptName(c.text) === apptName(r.nextAction)
  return same ? '' : whenWord(c.date, c.text)
}
/** 지금 약속 그대로 달력 화면을 연 적이 있나 */
export const calOpened = (r: Rec): boolean => {
  const c = r.apptGo?.cal
  return !!c && c.date === r.nextActionDueDate && c.text === r.nextAction
}
export const goWhen = (r: Rec): string => whenWord(r.nextActionDueDate, r.nextAction)
