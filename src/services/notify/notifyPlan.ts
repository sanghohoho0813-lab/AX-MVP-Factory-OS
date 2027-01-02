/**
 * D-906 먼저 알려 주기 — 언제 무엇을 알릴지(순수 함수 · 화면 · 저장 · 브라우저 0).
 *
 * 대표(2026-12-13): "ChatGPT 는 답을 주고, 이 OS 는 일을 끝낸다 — 매일 열게 하는 장치." 첫 단계는 OS 가 먼저 찾아가는 것.
 *  - 아침 한 장 — 정한 시각(기본 8:30)부터 네 시간 안에 하루 한 번. 글은 '오늘 브리핑해 줘' 한 장의 머리 글 그대로(숫자만 · 이름 0 — briefResult).
 *    잡힌 일이 하나도 없는 날은 보내지 않는다(알림이 귀찮아 꺼 버리지 않게).
 *  - 시각을 적은 오늘 할 일('오후 3시 한솔테크 미팅') · 오늘 업체 약속('2차 미팅 · 오후 2시') — 그 시각 n분 전에 한 번.
 *    알릴 때가 된 뒤에 적거나 고친 것은 알리지 않는다(방금 적은 3시 미팅을 2시 55분에 또 알리지 않게).
 *    같은 업체 · 같은 시각의 할 일과 약속은 한 번만.
 *  - 앱 아이콘 숫자 = 늦은 할 일 + 오늘 남은 할 일(매일 하는 일은 빼고 — 브리핑과 같은 셈).
 *  - 보낸 것은 열쇠(id)로 기억한다 — 열쇠에 날짜 · 시각이 들어 있어 시각을 바꾸면 새로 알린다.
 */
import type { JournalEntry } from '../../types/bridge'
import { dailyDoneOn, isDailyTodo } from '../journalKind'
import type { NotifyPref } from '../../lib/notifyPref'

export interface NotifyClient {
  id: string
  companyName: string
  nextAction?: string
  nextActionDueDate?: string
  archivedAt?: string | null
  updatedAt?: string
}

export interface NotifyItem {
  /** 보낸 것 기억 열쇠(날짜 · 시각 포함) */
  id: string
  title: string
  body: string
  /** 누르면 갈 곳 */
  url: string
  /** 같은 열쇠의 알림은 겹치지 않고 바뀐다(여러 탭 · 다시 알림) */
  tag: string
}

export interface NotifyInput {
  /** 지금(이 기기 시각) */
  now: Date
  /** 오늘 YYYY-MM-DD(이 기기 날짜) */
  today: string
  entries: readonly JournalEntry[]
  clients: readonly NotifyClient[]
  pref: NotifyPref
  /** 오늘 이미 보낸 열쇠 */
  sent: ReadonlySet<string>
  /** 아침 한 장 머리 글('오늘 브리핑해 줘' 한 장과 같은 글) — 잡힌 일이 없으면 quiet */
  brief: { title: string; quiet: boolean } | null
  /** D-961 저녁 한 장 머리 글('오늘 마무리해 줘' 한 장과 같은 글 · 숫자만) — 남은 것이 없으면 quiet */
  wrap?: { title: string; quiet: boolean } | null
  /** D-909 다 된 맡긴 일(goalsOf 가 다 됐다고 본 것 — 아직 할 일을 안 끝냄) — 하루 한 번씩 알린다 */
  goalsDone?: readonly { entryId: string; name: string; text: string }[]
  /** D-918 알려 달라고 한 할 일 id(이 기기 표시 — remindAt) — 그 시각에 알린다(n분 전이 아니라 · n분 전을 꺼 두어도) */
  remindIds?: ReadonlySet<string>
  /** D-930 '30분 전에 알려 줘' — 그 할 일은 그 시각보다 이만큼 앞서 */
  remindLeads?: ReadonlyMap<string, number>
}

/** D-918 알려 달라고 한 할 일 — 그 시각부터 이 동안(앱을 조금 늦게 열어도) */
export const REMIND_WINDOW_MIN = 10

/** 한 번에 띄우는 알림 수(처음 켰을 때 줄줄이 뜨지 않게) */
export const NOTIFY_MAX_AT_ONCE = 3
/** 아침 한 장을 보내는 동안(정한 시각부터) — 늦게 연 날도 점심 전까지는 */
export const MORNING_WINDOW_MIN = 240
export const MORNING_URL = `/?ask=${encodeURIComponent('오늘 브리핑해 줘')}`
/** D-961 저녁 한 장을 보내는 동안(정한 시각부터 세 시간) · 누르면 오늘 대화창 '오늘 마무리해 줘' 한 장 */
export const EVENING_WINDOW_MIN = 180
export const EVENING_URL = `/?ask=${encodeURIComponent('오늘 마무리해 줘')}`
/** D-909 맡긴 일이 끝났을 때 누르면 — 오늘 대화창 '맡긴 일 어떻게 돼 가' 한 장 */
export const GOALS_URL = `/?ask=${encodeURIComponent('맡긴 일 어떻게 돼 가')}`

const WORD = '(오전|오후|아침|저녁|낮|밤|새벽)'
const HOUR_WORDS = ['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한', '열두']
const KR_HOUR = new RegExp(`(^|[\\s·,/(~∼–-]|오전|오후|아침|저녁|낮|밤|새벽)(열한|열두|열|한|두|세|네|다섯|여섯|일곱|여덟|아홉)\\s*시(?=\\s|$|[,.·/)~∼–-]|반|에|부터|까지|쯤|경)`, 'g')
const ANY_CLOCK = `(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\\s*)?(?:\\d{1,2}\\s*시(?!간)(?:\\s*(?:반|\\d{1,2}\\s*분))?|\\d{1,2}:\\d{2})`
const MOVED = new RegExp(`${ANY_CLOCK}\\s*(?:에서|→|->|=>)\\s*(${ANY_CLOCK})\\s*(?:으로|로)\\s*(?:변경|바뀜|바꿈|바뀌\\S*|옮김|연기|조정|미룸)?`, 'g')
const OPEN_CLOSE = new RegExp(`(${ANY_CLOCK})\\s*시작\\s*[,·]?\\s*(${ANY_CLOCK})\\s*(?:종료|끝|마침)`, 'g')
/**
 * 사람이 적은 시각 글을 한 꼴로 — '오후 세시 · 2시30 · 2~4시 · 오후 2시~4 · 14:00~16 · PM 3:00 · 2시 시작 5시 종료 · 2시에서 4시로 변경'.
 * 시각을 읽는 곳(알림 · 약속 · 빈 시간)이 모두 이것을 거쳐 같은 값을 본다. 시각 말고는 바꾸지 않는다.
 */
export function tidyClock(text: string): string {
  const raw = String(text ?? '')
  if (!/\d|시/.test(raw)) return raw
  return raw
    .replace(KR_HOUR, (_all, lead: string, w: string) => `${lead}${HOUR_WORDS.indexOf(w) + 1}시`)
    .replace(/(^|[^A-Za-z])(PM|AM)\s*(?=\d{1,2}(?::\d{2}|\s*시))/gi, (_all, lead: string, w: string) => `${lead}${/p/i.test(w) ? '오후' : '오전'} `)
    .replace(/(\d\s*시)([0-5]\d)(?!\s*분|\d)/g, '$1 $2분')
    .replace(/(^|[^\d/.:])(\d{1,2})\s*[~∼–-]\s*(\d{1,2}\s*시)(?!간)/g, '$1$2시~$3')
    .replace(/(\d\s*시(?:\s*반)?)\s*[~∼–-]\s*(\d{1,2})(?!\s*(?:시|분|월|일|차|명|층|개|[:/.\d]))/g, '$1~$2시')
    .replace(/(\d{1,2}:\d{2})\s*[~∼–-]\s*(\d{1,2})(?!\s*(?:시|[:/.\d]))/g, '$1~$2:00')
    .replace(OPEN_CLOSE, '$1~$2')
    .replace(MOVED, '$1 ')
}
/** 때 말 없이 적은 이른 시각이 아침인가 — '7:30 조찬 · 6시 기상 후 출발 · 7시 아침 운동' */
const MORNING = /조찬|기상|아침|새벽|첫차|조깅|출근|해돋이|일출/
const SETTING_OFF = /공항|비행기|항공|출발|KTX|SRT|기차/i
const EVENING = /저녁|회식|만찬|술자리|퇴근|야간|디너|밤|송년|동창/
const KR_CLOCK = new RegExp(`^(?:${WORD}\\s*)?(\\d{1,2})\\s*시(?!간|안(?!에))(?:\\s*(반|(\\d{1,2})\\s*분))?`)
const HH_MM = new RegExp(`^(?:${WORD}\\s*)?(\\d{1,2}):(\\d{2})(?!\\d)`)
/** 할 일 글 맨 앞 시각(동안 '3시~5시' 포함) — 떼고 남은 글이 알림 글 */
const HEAD_CLOCK = new RegExp(`^(?:${WORD}\\s*)?\\d{1,2}\\s*시(?!간)(?:\\s*(?:반|\\d{1,2}\\s*분))?(?:\\s*[~∼–-]\\s*(?:${WORD}\\s*)?\\d{1,2}\\s*시(?:\\s*(?:반|\\d{1,2}\\s*분))?)?\\s*|^(?:${WORD}\\s*)?\\d{1,2}:\\d{2}(?:\\s*[~∼–-]\\s*(?:${WORD}\\s*)?\\d{1,2}:\\d{2})?\\s*`)
/** 업체 약속 글 끝 시각('2차 미팅 · 오후 2시' — 다음 할 일 칸이 쓰는 꼴) */
const TAIL_CLOCK = new RegExp(`\\s*·\\s*((?:${WORD}\\s*)?\\d{1,2}\\s*시(?:\\s*(?:반|\\d{1,2}\\s*분))?)\\s*$`)

/**
 * 때 말 · 시 · 분 → 하루 안의 분(0 ~ 1439). 때 말이 없는 1 ~ 7시는 오후로 읽는다(업무 약속 — '3시 미팅' 은 오후 3시).
 * 읽을 수 없는 시각이면 null.
 */
export function clockOf(word: string | undefined, h: number, m: number): number | null {
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 24 || m < 0 || m > 59) return null
  let hh = h
  if (word === '오전' || word === '아침' || word === '새벽') {
    if (hh === 12) hh = 0
  } else if (word === '오후' || word === '저녁' || word === '밤') {
    // '밤 12시' 는 오늘이 끝나는 때 — 오늘 알릴 시각이 아니다
    if (word === '밤' && hh === 12) return null
    if (hh < 12) hh += 12
  } else if (word === '낮') {
    if (hh < 6) hh += 12
  } else if (hh >= 1 && hh <= 7) hh += 12
  if (hh >= 24) return null
  return hh * 60 + m
}

/** 시각 하나 → 하루 안의 분. 때 말이 없으면 글(`near`)에서 아침 · 저녁을 본다 */
export function clockAt(token: string, near = token): number | null {
  const t = tidyClock(token).trim()
  const hm = HH_MM.exec(t)
  if (hm) {
    const h = Number(hm[2])
    const m = Number(hm[3])
    // '오후 2:30' · 때 말 없는 '2:30 미팅' 은 '2시 반' 과 같이 오후다('02:30' 처럼 두 자리로 적은 것은 적힌 그대로)
    if (hm[1]) return clockOf(hm[1], h, m)
    // '7:30 · 6:50' 은 아침이 많다 — 저녁 자리라고 적혀 있을 때만 오후 · 1 ~ 5시는 오후(나서는 시각 · 아침 일이면 그대로)
    if (hm[2].length === 1 && h >= 1 && h <= 7 && !MORNING.test(near) && (h >= 6 ? EVENING.test(near) : !SETTING_OFF.test(near))) return clockOf(undefined, h, m)
    return h <= 23 && m <= 59 ? h * 60 + m : null
  }
  const k = KR_CLOCK.exec(t)
  if (!k) return null
  const h = Number(k[2])
  return clockOf(k[1] ?? (h >= 4 && h <= 7 && MORNING.test(near) ? '오전' : undefined), h, k[3] === '반' ? 30 : k[4] ? Number(k[4]) : 0)
}
const readClock = (text: string): number | null => clockAt(text)

/** 할 일 글 맨 앞 시각('오후 3시 한솔테크 미팅' → 900) — 없으면 null */
export const todoClock = (content: string): number | null => readClock(content)

/** 할 일 글에서 맨 앞 시각을 뗀 글 */
export const withoutClock = (content: string): string => tidyClock(content).replace(HEAD_CLOCK, '').trim()

const CLOCK_IN = `(?:${WORD}\\s*)?\\d{1,2}\\s*시(?!간)(?:\\s*(?:반|\\d{1,2}\\s*분))?|(?:${WORD}\\s*)?(?<![\\d:/.-])\\d{1,2}:\\d{2}(?![\\d:])`
/** 때 말이 붙었거나(오후 2시) 14:30 꼴 — 글 속 어디에 있어도 시각이다 */
const SURE_CLOCK = new RegExp(`${WORD}\\s*\\d{1,2}\\s*시(?!간)|\\d{1,2}:\\d{2}`)
/** 그 시각에 만나는 것이 아닌 말 — '오후 5시까지 서류 받기 · 3시 전에 전화' */
const NOT_AT = /^\s*(?:까지|전(?:에|까지)?(?![가-힣])|이전|안(?:에|으로)|이내|경까지)/

/**
 * 업체 약속 글의 시각('2차 미팅 · 오후 2시' → 840 · 글은 '2차 미팅').
 * D-1048 시각 칸으로 고른 꼴이 아니어도 읽는다 — '공장 방문 오후 2시 45분 · 14:30 방문 · 오후 6시'.
 * 못 읽으면 달력에 종일 일정으로 들어가고, 만나기도 전에 '결과 남기기' 를 물었다. 시각이 둘이면(3시~5시) 앞의 것, 헷갈리면 null.
 */
export function meetClock(nextAction: string): { clock: number; base: string } | null {
  const text = tidyClock(nextAction)
  const m = TAIL_CLOCK.exec(text)
  if (m) {
    const clock = clockAt(m[1], text)
    return clock === null ? null : { clock, base: text.slice(0, m.index).trim() }
  }
  const all = [...text.matchAll(new RegExp(CLOCK_IN, 'g'))].filter((x) => !NOT_AT.test(text.slice(x.index + x[0].length)))
  // 때 말이 있는 시각이 먼저 — 없으면 글 맨 앞 · 맨 끝에 있는 것만('자료 3시 방향' 같은 글 속 숫자를 시각으로 읽지 않게)
  const sure = all.filter((x) => SURE_CLOCK.test(x[0]))
  const hit = sure[0] ?? all.find((x) => text.slice(0, x.index).trim() === '' || text.slice(x.index + x[0].length).trim() === '')
  if (!hit) return null
  const clock = clockAt(hit[0], text)
  if (clock === null) return null
  const base = `${text.slice(0, hit.index)} ${text.slice(hit.index + hit[0].length).replace(/^\s*(?:[~∼-]\s*\S*시(?:\s*(?:반|\d{1,2}분))?|부터|에(?=\s|$))/, '')}`
  return { clock, base: base.replace(/\s+/g, ' ').replace(/^[\s·,-]+|[\s·,-]+$/g, '') }
}

/** 600 → '오전 10시' · 870 → '오후 2시 30분' · 720 → '낮 12시' */
export function clockLabel(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  const word = h < 12 ? '오전' : h === 12 ? '낮' : '오후'
  const hh = h > 12 ? h - 12 : h === 0 ? 12 : h
  return `${word} ${hh}시${m ? ` ${m}분` : ''}`
}

/** 잠금 화면에 뜨는 글 — 전화 · 휴대폰 번호는 가린다(D-767 사람 번호는 결과 줄에만) */
export const lockSafe = (s: string): string => s.replace(/(?:\+?82[-\s]?0?|0)\d{1,2}[-\s.]?\d{3,4}[-\s.]?\d{4}/g, '(번호)')

/** 업체 이름 견주기 — '(주) · 주식회사 · 띄어쓰기' 빼고('한솔테크 미팅' 에 '한솔테크(주)' 가 이미 들어 있다) */
const squash = (s: string): string => s.replace(/\(주\)|㈜|주식회사|\(유\)|유한회사|\s/g, '')
const minutesOf = (d: Date): number => d.getHours() * 60 + d.getMinutes()
const hhmmMin = (s: string): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(s)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
/** 오늘 그 분(하루 안의 분)의 시각 */
const atToday = (now: Date, min: number): number => new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(min / 60), min % 60).getTime()
/** 'YYYY-MM-DD' + n 일 */
const plusDays = (d: string, n: number): string => {
  const x = new Date(`${d}T00:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
const stamp = (iso: string | undefined | null): number => {
  const t = iso ? Date.parse(iso) : NaN
  return Number.isFinite(t) ? t : 0
}

/** 앱 아이콘 숫자 — 늦은 할 일 + 오늘 남은 할 일(매일 하는 일 빼고) */
export function badgeCountOf(entries: readonly JournalEntry[], today: string): number {
  return entries.filter((e) => e.entryType === 'follow_up' && !e.completed && !isDailyTodo(e) && !!e.dueDate && e.dueDate <= today).length
}

/** 지금 띄울 알림(이미 보낸 것 빼고 · 이른 것부터 · 한 번에 셋까지) */
export function planNotices(inp: NotifyInput): NotifyItem[] {
  const { now, today, pref, sent } = inp
  if (!pref.on) return []
  const nowMin = minutesOf(now)
  const out: NotifyItem[] = []

  // ① 아침 한 장
  const morning = hhmmMin(pref.morning)
  const morningId = `morning:${today}`
  if (morning !== null && inp.brief && !inp.brief.quiet && nowMin >= morning && nowMin < morning + MORNING_WINDOW_MIN && !sent.has(morningId)) {
    out.push({ id: morningId, title: '오늘 아침 한 장', body: inp.brief.title, url: MORNING_URL, tag: 'axmvp-morning' })
  }

  // ② 시각을 적은 오늘 할 일 · 업체 약속 — n분 전
  const ahead = pref.ahead
  const remindIds = inp.remindIds ?? new Set<string>()
  if (ahead > 0 || remindIds.size > 0) {
    const names = new Map(inp.clients.map((c) => [c.id, c.companyName]))
    const due: (NotifyItem & { clock: number })[] = []
    const taken = new Set<string>()
    const inWindow = (clock: number) => nowMin >= clock - ahead && nowMin < clock
    const fresh = (touched: number, clock: number) => touched > 0 && touched > atToday(now, clock - ahead)
    for (const e of inp.entries) {
      // D-925 매일 알려 달라고 한 할 일('매일 아침 9시에 약 먹으라고 알려 줘')은 오늘 아직 안 했으면 날마다 그 시각에
      const daily = isDailyTodo(e)
      if (e.entryType !== 'follow_up') continue
      // D-932 '하루 · 이틀 전에 알려 줘' 는 그날이 아니라 그만큼 앞선 날(오늘)에 — 오늘 + 하루 · 이틀 뒤의 할 일
      const fullLead = remindIds.has(e.id) ? Math.max(0, Math.min(2880, inp.remindLeads?.get(e.id) ?? 0)) : 0
      const dayOff = daily ? 0 : Math.floor(fullLead / 1440)
      const wantDue = dayOff ? plusDays(today, dayOff) : today
      if (daily ? !remindIds.has(e.id) || dailyDoneOn(e, today) : e.completed || e.dueDate !== wantDue) continue
      const clock = todoClock(e.content)
      if (clock === null) continue
      if (e.clientId && !dayOff) taken.add(`${e.clientId}:${clock}`)
      const id = `todo:${e.id}:${today}:${clock}${dayOff ? `:d${dayOff}` : ''}`
      // D-918 알려 달라고 한 할 일 — 그 시각에(그 시각 전에 넣은 것만 · 지난 시각에 적은 기록은 알리지 않는다)
      if (remindIds.has(e.id)) {
        const lead = fullLead % 1440
        const at = clock - lead
        const made = stamp(e.createdAt || e.updatedAt)
        if (nowMin < at || nowMin >= at + REMIND_WINDOW_MIN || !(made > 0 && made < atToday(now, Math.max(0, at))) || sent.has(id)) continue
        const rest = withoutClock(e.content) || '할 일'
        const name = e.clientId ? (names.get(e.clientId) ?? '') : ''
        const who = name && !squash(rest).includes(squash(name)) ? ` · ${name}` : ''
        due.push({ id, title: dayOff ? `${dayOff === 1 ? '내일' : '모레'} · ${clockLabel(clock)}` : lead > 0 ? `${Math.max(1, clock - nowMin)}분 뒤 · ${clockLabel(clock)}` : `알려 달라고 하신 시각 · ${clockLabel(clock)}`, body: lockSafe(`${rest}${who}`).slice(0, 80), url: '/', tag: `axmvp-todo-${e.id}`, clock })
        continue
      }
      if (ahead <= 0 || !inWindow(clock) || fresh(stamp(e.updatedAt || e.createdAt), clock)) continue
      if (sent.has(id)) continue
      const rest = withoutClock(e.content) || '할 일'
      const name = e.clientId ? (names.get(e.clientId) ?? '') : ''
      const who = name && !squash(rest).includes(squash(name)) ? ` · ${name}` : ''
      due.push({ id, title: `${clock - nowMin}분 뒤 · ${clockLabel(clock)}`, body: lockSafe(`${rest}${who}`).slice(0, 80), url: '/', tag: `axmvp-todo-${e.id}`, clock })
    }
    for (const c of ahead > 0 ? inp.clients : []) {
      if (c.archivedAt || !c.nextAction || c.nextActionDueDate !== today) continue
      const meet = meetClock(c.nextAction)
      if (!meet || taken.has(`${c.id}:${meet.clock}`)) continue
      if (!inWindow(meet.clock) || fresh(stamp(c.updatedAt), meet.clock)) continue
      const id = `meet:${c.id}:${today}:${meet.clock}`
      if (sent.has(id)) continue
      due.push({ id, title: `${meet.clock - nowMin}분 뒤 · ${clockLabel(meet.clock)}`, body: lockSafe(`${c.companyName}${meet.base ? ` · ${meet.base}` : ''}`).slice(0, 80), url: `/ops/clients/${encodeURIComponent(c.id)}`, tag: `axmvp-meet-${c.id}`, clock: meet.clock })
    }
    due.sort((a, b) => a.clock - b.clock)
    for (const d of due) {
      const { clock: _clock, ...item } = d
      void _clock
      out.push(item)
    }
  }
  // ②′ D-961 저녁 한 장 — 남은 할 일 · 늦은 것 · 안 보낸 안내가 있는 날만(숫자만 · 이름 0 — 잠금 화면에 뜬다)
  const evening = hhmmMin(pref.evening ?? '')
  const eveningId = `evening:${today}`
  if (evening !== null && inp.wrap && !inp.wrap.quiet && nowMin >= evening && nowMin < evening + EVENING_WINDOW_MIN && !sent.has(eveningId)) {
    out.push({ id: eveningId, title: '오늘 마무리 한 장', body: inp.wrap.title, url: EVENING_URL, tag: 'axmvp-evening' })
  }
  // ③ D-909 다 된 맡긴 일 — 끝낸다고 표시할 때까지 하루 한 번(아침 한 장 · 약속 다음 차례)
  for (const g of inp.goalsDone ?? []) {
    const id = `goal:${g.entryId}:${today}`
    if (sent.has(id)) continue
    out.push({ id, title: '맡긴 일이 끝났어요', body: lockSafe(`${g.name} — ${g.text}`).slice(0, 80), url: GOALS_URL, tag: `axmvp-goal-${g.entryId}` })
  }
  return out.slice(0, NOTIFY_MAX_AT_ONCE)
}
