/**
 * D-795 지금을 말로 — "지금 돌아가는 일 뭐 있어?" · "아까 시킨 거 끝났어?" · "지금 몇 시야" · "오늘 며칠이야"
 *
 * 작업판(화면 아래 · jobBus)에 보이는 줄을 한 장으로 — 운전 중 · 걸으면서 시켜 둔 일이 끝났는지 말로 물을 수 있게.
 * 날짜 · 시각은 이 기기 시계 그대로. 규칙 글이다(AI 아님) — 작업 이름에 업체 이름이 들어갈 수 있어 머리 글에는 수만 쓴다.
 */
import { particle } from '../../lib/josa'
import { dateOfTalk } from '../homeAsk/homeTalk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { KR_PUBLIC_HOLIDAYS } from '../krHolidays'
import { elapsedText, type Job } from '../jobs/jobBus'
import type { CommandResult, CommandRow } from './types'

export type NowAsk =
  | { what: 'jobs' }
  | { what: 'clock' }
  /** D-861 날짜를 묻는 말 — iso = 그 날 · said = 물은 말('이번 주 금요일') · until = '…까지 며칠 남았어' · name = 공휴일 이름 */
  | { what: 'date'; iso: string; said: string; until?: boolean; name?: string; rest?: boolean }
  /** D-862 그 기간의 공휴일 — '이번 달 공휴일 뭐 있어 · 이번 주에 쉬는 날 있어'(공휴일 표 그대로) */
  | { what: 'holidays'; from: string; to: string; label: string }

const JOBS = /(작업판|돌아가는\s*(?:일|작업|거|것)|(?:하고|돌리고|쓰고)\s*있는\s*(?:일|작업|거|것)|진행\s*중인\s*(?:일|작업|거|것)|(?:아까|방금|좀\s*전에)?\s*시킨\s*(?:일|거|것|작업))/
const JOBS_ASK = /(뭐|있어|있나|보여|알려|열어|끝났|다\s*됐|됐어|됐나|어떻게|얼마나|어디까지|몇\s*개)/
const JOBS_NOT = /(취소|되돌려|멈춰|지워|삭제|다시\s*해)/
const CLOCK = /^(?:지금|현재)?\s*몇\s*시(?:야|예요|에요|지|인가|니|인지)?\s*\??$|^(?:오늘|지금)\s*(?:이\s*)?(?:며칠|몇\s*일|무슨\s*요일|몇\s*월\s*(?:며칠|몇\s*일))(?:이야|이지|이에요|인가|이니|인지|야)?\s*\??$/

export function nowAsk(text: string): NowAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 4 || t.length > 30) return null
  if (CLOCK.test(t)) return { what: 'clock' }
  if (JOBS.test(t) && JOBS_ASK.test(t) && !JOBS_NOT.test(t)) return { what: 'jobs' }
  return null
}

/* ---------------------------------------------------------------- */
/* D-861 날짜를 묻는 말 — '이번 주 금요일이 며칠이야 · 크리스마스가 무슨 요일이야 · 설날 언제야 · 월말까지 며칠 남았어' */
/* 날짜 말 읽기(dateOfTalk) · 공휴일 표(krHolidays)를 그대로 쓴다 — 새 날짜 규칙 · 새 사실을 만들지 않는다.           */
/* (전에는 규칙 답이 없어 AI 로만 갔다 — 날짜 셈은 AI 가 자주 틀린다)                                                 */
/* ---------------------------------------------------------------- */

const DATE_Q = /^(.{1,16}?)\s*(?:이|가|은|는)?\s*(?:(?:몇\s*월\s*)?(?:며칠|몇\s*일)|무슨\s*요일|언제)(?:이야|야|이지|지|인가|이에요|예요|이니|니|더라|였지|이었지)?\s*\??$/
const UNTIL_Q = /^(.{1,16}?)\s*까지\s*(?:며칠|몇\s*일|얼마나)\s*(?:남았|남아|남은)/
// '이번 달 얼마나 남았어' 는 돈을 묻는 말일 수도 있다 — 날 수를 짚은 말('며칠 · 몇 일')만 받는다('…까지 얼마나 남았어' 는 UNTIL_Q)
const LEFT_Q = /^(올해|이번\s*달|이번\s*주)\s*(?:가|이|은|는)?\s*(?:며칠|몇\s*일)\s*남았/
/** D-862 쉬는 날인지 묻는 말 — '내일 쉬는 날이야 · 25일 빨간 날이야 · 크리스마스 쉬어 · 오늘 무슨 날이야' */
const REST_Q =
  /^(.{1,16}?)\s*(?:이|가|은|는|도|에|에는|에도)?\s*(?:(?:쉬는\s*날|공휴일|빨간\s*날|휴일)(?:이야|야|이지|지|인가|이에요|예요|이니|니|맞아|맞지|인지)?|쉬어|쉬나|쉬니|쉬지|쉬는\s*거야|쉬는\s*거지|쉬는지|무슨\s*날(?:이야|이지|인가|이에요|이니|인지)?)(?:\s*(?:알려|말해)\s*(?:줘|줄래))?\s*\??$/
/** D-862 기간의 공휴일을 묻는 말 — '이번 달 공휴일 뭐 있어 · 이번 주에 쉬는 날 있어 · 올해 남은 공휴일 알려 줘' */
const HOLIDAYS_Q =
  /^(이번\s*주|다음\s*주|이번\s*달|이달|다음\s*달|올해|내년)(?:에는|에|은|는)?\s*(?:남은\s*)?(?:공휴일|쉬는\s*날|빨간\s*날|휴일)\s*(?:은|는|이|가)?\s*(?:뭐\s*있|뭐가\s*있|있어|있나|있지|있니|언제|며칠|몇\s*(?:개|번|일)|알려|보여|\??$)/
const NEXT_HOLIDAY = /^(?:다음|다가오는|이번\s*달|가장\s*가까운)?\s*(?:공휴일|쉬는\s*날|빨간\s*날)\s*(?:은|는|이|가)?\s*(?:언제|며칠|뭐\s*있)/
/** 날짜가 아니라 일을 묻는 말 — 일정 · 업체 · 돈 길잡이가 받는다 */
/** 날짜 말 낱말 — 한 낱말이 이것들만으로 이루어졌을 때('다음주 · 12월 · 25일 · 금요일 · 사흘 · 뒤') */
const DATE_WORD =
  /^(?:오늘|내일|모레|글피|어제|그제|그저께|엊그제|이번|다음|다다음|지난|저번|올해|내년|작년|주말|월말|연말|연초|월초|말일|중순|마지막|첫째|둘째|셋째|넷째|[월화수목금토일]요일|\d{1,4}(?:년|월|일|주|달|개월)?|하루|이틀|사흘|나흘|닷새|엿새|이레|열흘|보름|일주일|한|주|달|월|해|말|초|첫|날|째|뒤|후|전)+$/
const NOT_DATE = /(일정|할\s*일|미팅|약속|마감|계약|결제|신고|납부|기한|입금|서류|회의|통화|출장|휴가|보고|제출|만기|생일|기념일|월급|급여)/

const isoOf = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const holidayName = (iso: string): string => KR_PUBLIC_HOLIDAYS[Number(iso.slice(0, 4))]?.find((h) => h.date === iso)?.name ?? ''

export function dateAsk(text: string, today: string): NowAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 4 || t.length > 30 || NOT_DATE.test(t)) return null
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7))
  const span = HOLIDAYS_Q.exec(t)
  if (span) {
    const w = span[1].replace(/\s+/g, '')
    const day0 = new Date(`${today}T00:00:00Z`)
    const iso = (d: Date) => isoOf(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
    if (w === '이번주' || w === '다음주') {
      // 월요일 ~ 일요일(날짜 말 읽기와 같은 주)
      const mon = new Date(day0)
      mon.setUTCDate(mon.getUTCDate() - ((mon.getUTCDay() + 6) % 7) + (w === '다음주' ? 7 : 0))
      const sun = new Date(mon)
      sun.setUTCDate(sun.getUTCDate() + 6)
      return { what: 'holidays', from: iso(mon), to: iso(sun), label: w === '다음주' ? '다음 주' : '이번 주' }
    }
    if (w === '올해' || w === '내년') {
      const yy = w === '내년' ? y + 1 : y
      if (!KR_PUBLIC_HOLIDAYS[yy]) return null
      // '올해' 는 오늘부터 남은 것만
      return { what: 'holidays', from: w === '올해' ? today : `${yy}-01-01`, to: `${yy}-12-31`, label: w === '올해' ? '올해 남은' : '내년' }
    }
    const next = w === '다음달'
    const my = next && m === 12 ? y + 1 : y
    const mm = next ? (m % 12) + 1 : m
    if (!KR_PUBLIC_HOLIDAYS[my]) return null
    return { what: 'holidays', from: isoOf(my, mm, 1), to: isoOf(my, mm, new Date(Date.UTC(my, mm, 0)).getUTCDate()), label: next ? '다음 달' : '이번 달' }
  }
  if (NEXT_HOLIDAY.test(t)) {
    const next = [...(KR_PUBLIC_HOLIDAYS[y] ?? []), ...(KR_PUBLIC_HOLIDAYS[y + 1] ?? [])].find((h) => h.date >= today)
    return next ? { what: 'date', iso: next.date, said: '다음 공휴일', name: next.name } : null
  }
  const left = LEFT_Q.exec(t)
  if (left) {
    if (/올해/.test(left[1])) return { what: 'date', iso: `${y}-12-31`, said: '올해 말', until: true }
    if (/달/.test(left[1])) return { what: 'date', iso: isoOf(y, m, new Date(Date.UTC(y, m, 0)).getUTCDate()), said: '이번 달 말', until: true }
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay()
    const sun = new Date(`${today}T00:00:00Z`)
    sun.setUTCDate(sun.getUTCDate() + ((7 - dow) % 7))
    return { what: 'date', iso: isoOf(sun.getUTCFullYear(), sun.getUTCMonth() + 1, sun.getUTCDate()), said: '이번 주 일요일', until: true }
  }
  const until = UNTIL_Q.exec(t)
  const rest = until ? null : REST_Q.exec(t)
  const hit = until ?? rest ?? DATE_Q.exec(t)
  if (!hit) return null
  const said = hit[1].trim()
  // '오늘 며칠이야 · 지금 몇 시야' 는 시계 한 장이 받는다(쉬는 날인지는 오늘도 답한다)
  if (!rest && /^(?:오늘|지금|현재)$/.test(said)) return null
  const year = /내년/.test(said) ? y + 1 : /올해/.test(said) ? y : 0
  const bare = said.replace(/^(?:올해|내년|이번)\s*/, '')
  // 날짜 말만으로 된 것만 — '금요일 회식 언제야 · 내일 병원 언제야' 는 날짜가 아니라 그 일을 묻는 말이다
  const extra = said.split(' ').filter((w) => !DATE_WORD.test(w)).join(' ')
  // 명절 · 공휴일 이름은 '…에' 를 붙여야 날짜 말로 읽힌다(D-844 — 다가오는 그날)
  let iso = dateOfTalk(said, today) || dateOfTalk(`${bare}에`, today)
  if (!iso) return null
  const name = holidayName(iso)
  if (extra && !(name && !extra.includes(' ') && holidayName(dateOfTalk(`${extra}에`, today) || '') === name)) return null
  // '올해 설날 · 내년 추석' 처럼 해를 짚었으면 그해의 같은 공휴일로
  if (year && name) iso = KR_PUBLIC_HOLIDAYS[year]?.find((h) => h.name === name)?.date ?? iso
  // 쉬는 날인지는 공휴일 표가 있는 해만 답한다(표에 없는 해를 '평일' 이라고 하지 않게)
  if (rest && !KR_PUBLIC_HOLIDAYS[Number(iso.slice(0, 4))]) return null
  // '내일 쉬어' 는 묻는 말이 아닐 수 있다(쉰다는 말) — 물음표가 있거나 공휴일 이름을 짚었을 때만
  if (rest && /쉬어\s*$/.test(t) && !name) return null
  return { what: 'date', iso, said, ...(until ? { until: true } : {}), ...(rest ? { rest: true } : {}), ...(name ? { name } : {}) }
}

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토']
const STATE_WORD: Record<Job['state'], string> = { running: '하는 중', done: '끝남', failed: '못 했어요', stopped: '멈춤' }
/** 끝난 지 이만큼 지난 줄은 '방금 끝난 일' 에서 뺀다 */
const RECENT_MS = 30 * 60 * 1000

export function nowResult(ask: NowAsk, jobs: readonly Job[], now: Date): CommandResult {
  if (ask.what === 'holidays') {
    const dayText = (iso: string) => {
      const d = new Date(`${iso}T00:00:00`)
      return `${d.getFullYear() !== now.getFullYear() ? `${d.getFullYear()}년 ` : ''}${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEKDAY[d.getDay()]}요일`
    }
    const all = [...(KR_PUBLIC_HOLIDAYS[Number(ask.from.slice(0, 4))] ?? []), ...(ask.to.slice(0, 4) !== ask.from.slice(0, 4) ? (KR_PUBLIC_HOLIDAYS[Number(ask.to.slice(0, 4))] ?? []) : [])]
    const inSpan = all.filter((h) => h.date >= ask.from && h.date <= ask.to)
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const next = [...(KR_PUBLIC_HOLIDAYS[now.getFullYear()] ?? []), ...(KR_PUBLIC_HOLIDAYS[now.getFullYear() + 1] ?? [])].find((h) => h.date >= todayIso && h.date > ask.to)
    const rows: CommandRow[] = inSpan.slice(0, 20).map((h) => ({ label: dayText(h.date), value: h.name }))
    const title = inSpan.length
      ? `${ask.label} 공휴일 ${inSpan.length}일 — ${inSpan.length === 1 ? `${dayText(inSpan[0].date)} · ${inSpan[0].name}` : `${dayText(inSpan[0].date)}부터`}`
      : `${ask.label} 공휴일은 없어요${next ? ` — 다음은 ${dayText(next.date)} · ${next.name}` : ''}`
    return { kind: 'now', ok: true, title, heard: [`${ask.label} 공휴일`], rows, notes: ['법정 공휴일 표로 본 것이에요(주말 · 따로 정한 쉬는 날은 빼고)'], links: [{ label: '일정 열기', path: '/ops/calendar' }], aiText: '' }
  }
  if (ask.what === 'date' && ask.rest) {
    const d = new Date(`${ask.iso}T00:00:00`)
    const day = `${d.getFullYear() !== now.getFullYear() ? `${d.getFullYear()}년 ` : ''}${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEKDAY[d.getDay()]}요일`
    const weekend = d.getDay() === 0 || d.getDay() === 6
    const title = ask.name ? `${day} · ${ask.name} — 공휴일이에요(쉬는 날)` : weekend ? `${day} — 주말이에요` : `${day} — 평일이에요(공휴일 아님)`
    return { kind: 'now', ok: true, title, heard: [`${ask.said} 쉬는 날인지`], rows: [], notes: ['법정 공휴일 표 · 주말로 본 것이에요(따로 정한 쉬는 날은 일정 화면에)'], links: [{ label: '일정 열기', path: '/ops/calendar' }], aiText: '' }
  }
  if (ask.what === 'date') {
    const d = new Date(`${ask.iso}T00:00:00`)
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const diff = Math.round((d.getTime() - today0.getTime()) / 86400000)
    const when = diff === 0 ? '오늘' : diff === 1 ? '내일' : diff === 2 ? '모레' : diff > 0 ? `${diff}일 뒤` : `${-diff}일 전`
    const day = `${d.getFullYear() !== now.getFullYear() ? `${d.getFullYear()}년 ` : ''}${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEKDAY[d.getDay()]}요일${ask.name ? ` · ${ask.name}` : ''}`
    const title = ask.until
      ? diff > 0
        ? `${ask.said}까지 ${diff}일 남았어요 — ${day}`
        : diff === 0
          ? `${ask.said}${particle(ask.said, '은/는')} 오늘이에요 — ${day}`
          : `${ask.said}${particle(ask.said, '은/는')} ${-diff}일 전에 지났어요 — ${day}`
      : `${day} — ${when}`
    return { kind: 'now', ok: true, title, heard: [`${ask.said} 날짜`], rows: [], notes: ['이 기기의 날짜로 센 것이에요'], links: [{ label: '일정 열기', path: '/ops/calendar' }], aiText: '' }
  }
  if (ask.what === 'clock') {
    const h = now.getHours()
    const clock = `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}시${now.getMinutes() ? ` ${now.getMinutes()}분` : ''}`
    return {
      kind: 'now',
      ok: true,
      title: `${now.getMonth() + 1}월 ${now.getDate()}일 ${WEEKDAY[now.getDay()]}요일 · ${clock}`,
      heard: ['지금 날짜 · 시각'],
      rows: [],
      links: [{ label: '일정 열기', path: '/ops/calendar' }],
      aiText: '',
    }
  }
  const t = now.getTime()
  const running = jobs.filter((j) => j.state === 'running').sort((a, b) => a.startedAt - b.startedAt)
  const ended = jobs.filter((j) => j.state !== 'running' && t - (j.endedAt ?? j.startedAt) <= RECENT_MS).sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))
  if (!running.length && !ended.length) {
    return { kind: 'now', ok: true, title: '지금 돌아가는 일이 없어요', heard: ['지금 돌아가는 일'], rows: [], notes: ["일을 시키면 여기와 화면 아래 '작업판' 에 진행이 보여요"], links: [], aiText: '' }
  }
  const rows: CommandRow[] = [
    ...running.slice(0, 5).map((j) => ({ label: j.label, value: `${STATE_WORD.running} · ${elapsedText(t - j.startedAt)}${j.total ? ` · ${j.done ?? 0}/${j.total}` : ''}${j.detail ? ` · ${j.detail}` : ''}`, strong: true })),
    ...ended.slice(0, Math.max(0, 5 - running.length)).map((j) => ({ label: j.label, value: `${STATE_WORD[j.state]}${j.detail ? ` · ${j.detail}` : ''}` })),
  ]
  const first = running.find((j) => j.path) ?? ended.find((j) => j.path)
  return {
    kind: 'now',
    ok: true,
    title: running.length ? `지금 하는 일 ${running.length}개${ended.length ? ` · 방금 끝난 일 ${ended.length}개` : ''}` : `지금 돌아가는 일은 없어요 — 방금 끝난 일 ${ended.length}개`,
    heard: ['지금 돌아가는 일'],
    rows,
    notes: ["화면 아래 '작업판' 과 같은 줄이에요"],
    links: first?.path ? [{ label: '결과 보기', path: first.path }] : [],
    aiText: '',
  }
}
