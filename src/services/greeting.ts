/**
 * D-1044 새해 · 설 · 추석 인사 — 언제 · 누구에게 · 뭐라고를 한 곳에서.
 *
 * 컨설턴트가 해마다 세 번 고객 모두에게 하는 일이다. 예전에는 업체를 하나씩 찾아 번호를 옮기고, 같은 글을 붙여 넣고,
 * 누구에게 보냈는지는 기억에만 남았다. 여기서는 사람마다 부르는 말과 '올해 함께 끝낸 일' 한 줄이 다른 글을 만들어 한 분씩 넘긴다.
 *
 *  - 때: 새해 12/29 ~ 1/7 · 설 · 추석은 연휴 첫날 닷새 전 ~ 그날(공휴일 표 — 표에 없는 해는 띄우지 않는다)
 *  - 누구: 계약 고객 · 이야기를 나눈 잠재고객(켠 채) / 연락한 적 없는 곳 · 이탈한 곳은 '그 밖에'(꺼 둔 채)
 *    같은 번호 · 같은 이름이면 업체가 둘이어도 한 통(두 통 받지 않게)
 *  - 글: 기록에 있는 것만 — 끝낸 일 이름은 남이 봐도 되는 것만(가지급금 · 승계 같은 이름은 '맡겨 주신 일') · 금액 · 새 제안 0(제안을 넣으면 인사가 아니라 광고다)
 * 보내는 것은 사람이다. 규칙 글(AI 아님) · 순수 함수.
 */
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import { serviceCallName } from '../content/clientOpsCatalog'
import { PRIVATE_WORK } from './sayName'
import { localDateOf } from '../lib/appClock'
import { phoneDigits } from './clientTwin'
import { customerWho } from './customerWho'
import { GREET_PREFIX, GREET_WORD, greetWordOf, type GreetKind } from './greetMark'
import { KR_PUBLIC_HOLIDAYS } from './krHolidays'
import { leftAs } from './leftClient'
import { NOTICE_KIND_WORD, type NoticeKind, type OutboundNotice } from './outbound'
import { lastContact, talkedOn, type ContactTouch } from './recontact'
import { salesStageOf } from './salesPipeline'
import { docSeason, yearDocRows } from './yearDocs'
import { agmRows, agmSeason } from './agm'
import { filingRows, filingSeason } from './filingCheck'
import { newsForClient } from './fundNews'
import { NEWS_YEAR, TELL_OFF, TELL_ORDER, newsInYear, tellBody, type TellId } from './yearNews'

const DAY = /^\d{4}-\d{2}-\d{2}/
const dayOf = (v: string | null | undefined): string => (v && DAY.test(v) ? (v.length > 10 ? localDateOf(v) : v) : '')
const addDays = (ymd: string, n: number): string => {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const between = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

/* ------------------------------------------------------------------ */
/* 언제                                                                 */
/* ------------------------------------------------------------------ */

export interface GreetSeason {
  kind: GreetKind
  /** 기록 열쇠 — 'greet:2027-year' */
  id: string
  /** '새해 인사' */
  word: string
  /** 오늘 화면에 띄우는 첫날 · 마지막 날 */
  from: string
  until: string
  /** 그날(1/1 · 설날 · 추석) */
  day: string
  /** 다시 일하는 첫날 */
  back: string
  /** D-1101 말로 미리 연 세금 신고 전 확인 — 아직 멀어도 가장 가까운 신고까지 */
  wide?: boolean
  /** D-1101 이 업체 것만(1년 일정표에서 연 것) */
  only?: string
}

/** 명절 며칠 전부터 띄울까(연휴 첫날에서 센다) */
const AHEAD = 5

const isOff = (ymd: string): boolean => {
  const dow = new Date(`${ymd}T00:00:00Z`).getUTCDay()
  return dow === 0 || dow === 6 || (KR_PUBLIC_HOLIDAYS[Number(ymd.slice(0, 4))] ?? []).some((h) => h.date === ymd)
}
const nextWork = (ymd: string): string => {
  let d = addDays(ymd, 1)
  while (isOff(d)) d = addDays(d, 1)
  return d
}

/** 그 해의 인사 때 — 새해는 늘 · 설 · 추석은 공휴일 표에 있을 때만 */
function seasonsOf(year: number): GreetSeason[] {
  const out: GreetSeason[] = []
  const add = (kind: GreetKind, day: string, from: string, until: string) => out.push({ kind, id: `${GREET_PREFIX}${year}-${kind}`, word: GREET_WORD[kind], from, until, day, back: nextWork(day) })
  add('year', `${year}-01-01`, `${year - 1}-12-29`, `${year}-01-07`)
  for (const [kind, name] of [['seol', '설날'], ['chuseok', '추석']] as const) {
    const day = (KR_PUBLIC_HOLIDAYS[year] ?? []).find((h) => h.name === name)?.date
    if (!day) continue
    // 연휴 첫날 — 주말과 이어지면 그 주말부터
    let first = day
    while (isOff(addDays(first, -1))) first = addDays(first, -1)
    add(kind, day, addDays(first, -AHEAD), day)
  }
  return out
}

/** 지금 인사할 때인가(아니면 null) */
export function greetSeasonNow(today: string): GreetSeason | null {
  return greetSeasons(today).find((s) => s.from <= today && today <= s.until) ?? null
}
/** 지금 · 아니면 다음에 올 때(말로 '설 인사 보낼래' 라고 했을 때) */
export function greetSeasonNext(today: string, kind?: GreetKind | 'holiday' | null, only = ''): GreetSeason | null {
  if (kind === 'law') return newsSeason(today)
  if (kind === 'docs') return docSeason(today)
  if (kind === 'tax') return { ...filingSeason(today, true), ...(only ? { only } : {}) }
  if (kind === 'agm') return { ...agmSeason(today, true), ...(only ? { only } : {}) }
  return greetSeasons(today).find((s) => today <= s.until && (!kind || s.kind === kind || (kind === 'holiday' && s.kind !== 'year'))) ?? null
}
/**
 * D-1079 '올해 달라진 것 안내' — 오늘 화면에는 1월 4일 ~ 29일(1월 급여 · 정책자금 첫 접수 앞), 말로는 그해 아무 때나 연다.
 * 새해 인사와 따로 센다 — 인사에 제도 이야기를 섞지 않는다.
 */
export function newsSeason(today: string): GreetSeason | null {
  return newsInYear(today) ? { kind: 'law', id: `${GREET_PREFIX}${NEWS_YEAR}-law`, word: GREET_WORD.law, from: `${NEWS_YEAR}-01-04`, until: `${NEWS_YEAR}-01-29`, day: `${NEWS_YEAR}-01-01`, back: '' } : null
}
/** 지금 오늘 화면에 띄울 차례 — 인사가 먼저, 다 보냈으면 제도 안내, 그다음 날이 있는 일(주주총회 준비 · 세금 신고 전 확인), 지난해 서류 부탁 */
export function seasonsNow(today: string): GreetSeason[] {
  return [greetSeasonNow(today), newsSeason(today), agmSeason(today), filingSeason(today), docSeason(today)].filter((s): s is GreetSeason => s !== null && s.from <= today && today <= s.until)
}
/** 제도 안내에 처음 켜 두는 것 */
export const TELL_DEFAULT: readonly TellId[] = TELL_ORDER.filter((id) => !TELL_OFF.has(id))

const greetSeasons = (today: string): GreetSeason[] => {
  const y = Number(today.slice(0, 4))
  return [...seasonsOf(y), ...seasonsOf(y + 1)].sort((a, b) => a.from.localeCompare(b.from))
}

/* ------------------------------------------------------------------ */
/* 누구에게                                                              */
/* ------------------------------------------------------------------ */

export type GreetGroup = 'client' | 'talk' | 'other'
export const GREET_GROUP_WORD: Readonly<Record<GreetGroup, string>> = { client: '계약 고객', talk: '이야기 나눈 분', other: '그 밖에' }

export interface GreetRow {
  /** 대표 기록의 업체 id */
  id: string
  /** 같은 분의 기록 모두(대표 기록이 맨 앞) */
  ids: string[]
  /** '한빛정밀 · 한빛테크' */
  name: string
  who: string
  phone: string
  group: GreetGroup
  /** '그 밖에' 인 까닭 — '아직 이야기 나눈 적 없음 · 이탈' */
  why: string
  text: string
  /** 이번 인사를 보낸 날(안 보냈으면 '') */
  sentOn: string
  /** 보낸 표시 열쇠가 철과 다를 때 — 세금 신고는 회사마다 신고서가 다루는 해가 다르다 */
  mark?: string
  /** 나만 보는 줄 — 고객에게 가지 않는다 */
  inner?: string[]
  /** D-1101 보내기 전에 볼 것(금액 아님) — 나만 보는 줄과 달리 구독 고객에게도 보인다 */
  care?: string[]
  /** 이 회사에 보낼 수 있는 마지막 날(세금 신고는 회사마다 다르다) — 쉬는 날이 여기를 넘으면 쉬지 않는다 */
  endsOn?: string
  /** D-1103 며칠 안에 다른 글이 간 분 — 그때까지 꺼 둔다('1/4 새해 인사 보냄 · 1/7부터') */
  rest?: string
}

/** D-1103 급하지 않은 안내(올해 달라진 것 · 지난해 서류 · 신고 전 확인)는 다른 글을 보낸 지 이만큼 지난 뒤에 */
export const GREET_REST_DAYS = 3

/** 이 분들께 마지막으로 보낸 글 — 그 날 · 무엇(이번 철 것은 빼고) */
export function lastTold(records: readonly ClientOpsRecord[], today: string, except = ''): { on: string; word: string } | null {
  let best: { on: string; word: string } | null = null
  const put = (on: string, word: string) => {
    if (DAY.test(on) && on <= today && (!best || on > best.on)) best = { on, word }
  }
  for (const r of records) {
    for (const [k, v] of Object.entries(r.notices ?? {})) {
      if (k === except) continue
      put(v, k.startsWith(GREET_PREFIX) ? greetWordOf(k) : (NOTICE_KIND_WORD[k.split(':')[0] as NoticeKind] ?? '안내'))
    }
    for (const q of r.docRequests ?? []) if (q.id !== except) put(q.resentAt ?? q.sentAt, '서류 부탁')
  }
  return best
}

const mdOf = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 아직 안 보낸 줄에 쉬는 표시 — 인사(새해 · 명절)와 사람이 일부러 연 것 · 곧 철이 끝나는 것은 쉬지 않는다 */
function withRest(rows: GreetRow[], records: readonly ClientOpsRecord[], season: GreetSeason, today: string): GreetRow[] {
  if (!(season.kind === 'law' || season.kind === 'docs' || season.kind === 'tax' || season.kind === 'agm') || season.only || today < season.from || today > season.until) return rows
  const by = new Map(records.map((r) => [r.id, r]))
  return rows.map((row) => {
    if (row.sentOn) return row
    const told = lastTold(row.ids.flatMap((id) => by.get(id) ?? []), today, row.mark ?? season.id)
    const back = told ? addDays(told.on, GREET_REST_DAYS) : ''
    if (!told || back <= today || back > (row.endsOn ?? season.until)) return row
    return { ...row, rest: `${told.on === today ? '오늘' : mdOf(told.on)} ${told.word} 보냄 · ${mdOf(back)}부터` }
  })
}

function groupOf(r: ClientOpsRecord, today: string, touch?: ContactTouch): { group: GreetGroup; why: string } {
  if (leftAs(r)) return { group: 'other', why: '이탈' }
  if (contractStageOf(r.status) !== 'pre' || salesStageOf(r) === 'contracted') return { group: 'client', why: '' }
  if (talkedOn(r, touch)) return { group: 'talk', why: '' }
  const last = lastContact(r, touch)
  return { group: 'other', why: last && last <= today ? '아직 답을 받은 적 없음' : '아직 연락한 적 없음' }
}

const ORDER: Readonly<Record<GreetGroup, number>> = { client: 0, talk: 1, other: 2 }

/** 인사 드릴 분들 — 계약 고객 → 이야기 나눈 분 → 그 밖에(보관한 업체는 뺀다) */
export function greetRows(records: readonly ClientOpsRecord[], season: GreetSeason, today: string, sender = '', touch?: ReadonlyMap<string, ContactTouch> | null, extra = '', tell: readonly TellId[] = TELL_DEFAULT): GreetRow[] {
  if (season.kind === 'docs') return withRest(yearDocRows(records, season, today, sender, extra), records, season, today)
  if (season.kind === 'agm') return withRest(agmRows(records, season, today, sender, extra, touch), records, season, today)
  if (season.kind === 'tax') return withRest(filingRows(records, season, today, sender, extra, touch), records, season, today)
  const on = new Set(tell)
  const people = new Map<string, { r: ClientOpsRecord; group: GreetGroup; why: string; who: string }[]>()
  for (const r of records) {
    if (r.archivedAt) continue
    const near = groupOf(r, today, touch?.get(r.id))
    // 제도 안내는 지금 맡은 고객부터 — 계약이 끝난 고객은 꺼 둔 채(지난해 서류 부탁과 같은 기준)
    const g = season.kind === 'law' && near.group === 'client' && contractStageOf(r.status) === 'closed' ? { group: 'other' as const, why: '계약 끝남' } : near
    const who = customerWho(r)
    const digits = phoneDigits(r.contactPhone ?? '')
    // 번호만 같고 부르는 말이 다르면 다른 분이다(세무사 사무실 번호를 여러 업체에 적어 둔 것)
    const key = digits.length >= 9 && who !== '대표님' ? `${digits}|${who.replace(/\s/g, '')}` : r.id
    const list = people.get(key) ?? []
    list.push({ r, who, ...g })
    people.set(key, list)
  }
  const out: GreetRow[] = []
  for (const list of people.values()) {
    // 한 분의 기록이 여럿이면 가장 가까운 사이(계약 고객)로
    list.sort((a, b) => ORDER[a.group] - ORDER[b.group])
    const main = list[0]
    // 제도 안내 — 해당되는 것이 하나도 없는 분께는 보낼 글이 없다
    const law = season.kind === 'law' ? lawText(list.map((x) => x.r), on, today, sender, extra) : null
    if (law === '') continue
    out.push({
      id: main.r.id,
      ids: list.map((x) => x.r.id),
      name: list.map((x) => x.r.companyName || '(이름 없음)').join(' · '),
      who: main.who,
      phone: main.r.contactPhone ?? '',
      group: main.group,
      why: main.why,
      text: law ?? greetText(list.map((x) => x.r), main.group, season, today, sender, touch, extra),
      sentOn: list.map((x) => x.r.notices?.[season.id] ?? '').filter(Boolean).sort().at(-1) ?? '',
    })
  }
  return withRest(out, records, season, today).sort((a, b) => ORDER[a.group] - ORDER[b.group] || a.name.localeCompare(b.name, 'ko'))
}

/* ------------------------------------------------------------------ */
/* 뭐라고                                                                */
/* ------------------------------------------------------------------ */

/** 그 해에 끝낸 일의 이름(남이 봐도 되는 것만) — hidden 은 끝냈지만 이름을 숨긴 일이 있나 */
function doneIn(records: readonly ClientOpsRecord[], year: string): { names: string[]; hidden: boolean } {
  const names: string[] = []
  let hidden = false
  for (const r of records)
    for (const [key, v] of Object.entries(r.services ?? {})) {
      if (v?.status !== 'done' || dayOf(v.completedAt).slice(0, 4) !== year) continue
      const n = serviceCallName(key).trim()
      if (!n || PRIVATE_WORK.test(n)) hidden = true
      else if (!names.includes(n)) names.push(n)
    }
  return { names: names.slice(0, 2), hidden: hidden || names.length > 0 }
}

/** '○○에 좋은 일이 가득하시기를' 에 넣을 회사 이름 — 사람 이름을 업체 이름으로 적어 둔 곳은 '하시는 일' */
function companyOf(records: readonly ClientOpsRecord[]): string {
  if (records.length > 1) return '하시는 사업'
  const r = records[0]
  const name = (r.companyName ?? '').replace(/\(주\)|㈜|주식회사|\(유\)|유한회사|농업회사법인/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()
  const people = [r.representativeName, r.contactName].map((v) => (v ?? '').replace(/\s/g, '')).filter(Boolean)
  if (!name || name.length > 20 || /이름\s*없음|미정|님$|대표$|상담|신청/.test(name) || people.some((p) => name.replace(/\s/g, '').startsWith(p))) return '하시는 일'
  return name
}

function thanks(records: readonly ClientOpsRecord[], group: GreetGroup, season: GreetSeason, today: string, touch?: ReadonlyMap<string, ContactTouch> | null): string {
  const talked = records.map((r) => talkedOn(r, touch?.get(r.id))).sort().at(-1) ?? ''
  if (season.kind !== 'year') {
    if (group === 'client') return '늘 믿고 맡겨 주셔서 감사합니다.'
    return group === 'talk' && talked && between(talked, today) <= 180 ? '지난번 시간 내어 말씀 나눠 주셔서 감사했습니다.' : '그동안 평안하셨는지요.'
  }
  const year = addDays(season.day, -1).slice(0, 4)
  const before = today < season.day
  const said = before ? '올해' : '지난해'
  if (group === 'client') {
    const done = doneIn(records, year)
    if (done.names.length) return `${said} ${done.names.join(' · ')} 일을 함께 마무리할 수 있어 감사했습니다.`
    if (done.hidden) return `${said} 맡겨 주신 일을 함께 마무리할 수 있어 감사했습니다.`
    const signed = records.map((r) => dayOf(r.contract?.signedAt)).filter(Boolean).sort()
    const ended = records.map((r) => dayOf(r.contract?.endsAt)).filter(Boolean).sort().at(-1) ?? ''
    // 지난해 이전에 끝난 계약 — '올 한 해 맡겨 주셔서' 는 맞지 않는다
    if (ended && ended < `${year}-01-01`) return '그동안 믿고 맡겨 주셔서 늘 감사한 마음입니다.'
    if (!signed.length || signed[0] >= season.day) return '믿고 맡겨 주셔서 감사합니다.'
    if (signed[0] >= `${year}-01-01`) return `${said} 저를 믿고 맡겨 주셔서 감사합니다.`
    return `${before ? '올' : '지난'} 한 해도 믿고 맡겨 주셔서 감사합니다.`
  }
  if (group === 'talk' && talked.slice(0, 4) === year) return `${said} 시간 내어 말씀 나눠 주셔서 감사했습니다.`
  return before ? '올 한 해도 고생 많으셨습니다.' : '그동안 평안하셨는지요.'
}

function wish(records: readonly ClientOpsRecord[], season: GreetSeason, today: string): string {
  if (season.kind === 'seol') return '설 명절 가족분들과 편안하게 보내시고, 새해 복 많이 받으세요.'
  if (season.kind === 'chuseok') return '추석 명절 가족분들과 넉넉하고 편안하게 보내시기를 바랍니다.'
  return `${today < season.day ? '다가오는 새해에도' : '새해에도'} 건강하시고, ${companyOf(records)}에 좋은 일이 가득하시기를 바랍니다. 새해 복 많이 받으세요.`
}

function greetText(records: readonly ClientOpsRecord[], group: GreetGroup, season: GreetSeason, today: string, sender: string, touch?: ReadonlyMap<string, ContactTouch> | null, extra = ''): string {
  const me = sender.trim()
  return [
    `안녕하세요, ${customerWho(records[0])}.${me ? ` ${me}입니다.` : ''}`,
    thanks(records, group, season, today, touch),
    wish(records, season, today),
    ...(extra.trim() ? [extra.trim()] : []),
  ].join('\n')
}

/** 제도 안내 한 통 — 업체가 둘인 분께는 두 곳에 해당되는 것을 모아 한 번씩만(같은 줄은 겹치지 않게) */
function lawText(records: readonly ClientOpsRecord[], on: ReadonlySet<TellId>, today: string, sender: string, extra: string): string {
  const body = tellBody(records, on, today, (r) => newsForClient(r, today))
  if (!body) return ''
  const me = sender.trim()
  return [
    `안녕하세요, ${customerWho(records[0])}.${me ? ` ${me}입니다.` : ''}`,
    '올해 달라진 것 가운데 챙기실 것만 간단히 알려 드립니다.',
    '',
    body,
    '',
    ...(extra.trim() ? [extra.trim()] : []),
    '궁금하신 점은 편하게 말씀해 주세요.',
  ].join('\n')
}

const DOW = ['일', '월', '화', '수', '목', '금', '토']
/** 모두에게 넣을 한마디 보기 — '1월 4일(월)부터 다시 연락드리겠습니다.' */
export const backLine = (season: GreetSeason): string =>
  `${Number(season.back.slice(5, 7))}월 ${Number(season.back.slice(8, 10))}일(${DOW[new Date(`${season.back}T00:00:00Z`).getUTCDay()]})부터 다시 연락드리겠습니다.`

/** 상품 · 신청 권유가 든 글 — 인사가 아니라 광고가 된다 */
export const soundsAd = (text: string): boolean => /할인|이벤트|특가|무료\s*(?:상담|진단|체험)|선착순|신청\s*(?:하세요|해\s*주세요|받습니다|링크)|상담\s*받|가입|혜택/.test(text)

/** [보냈어요] 에 쓸 안내 — 저장 · 되돌리기는 '보낼 안내' 와 같은 길(noticeSend) */
export function greetNotice(row: GreetRow, season: GreetSeason, text: string, clientId = row.id): OutboundNotice {
  return { key: `${clientId}|${season.id}`, kind: 'greet', clientId, companyName: row.name, title: season.word, text, phone: row.phone, mark: { type: 'notice', id: row.mark ?? season.id }, rank: 9 }
}
