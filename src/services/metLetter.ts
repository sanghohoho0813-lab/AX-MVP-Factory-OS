/**
 * D-1134 만난 뒤 한 통 — 약속 결과를 '했어요' 로 남기면, 그 자리에서 고객께 드릴 글이 나온다.
 *
 * 만나고 나서 바로 보내는 '오늘 감사했습니다 · 보내 주실 서류 · 다음에 뵐 날' 이 한 통이면 서류도 약속도 서로 다르게 기억하지 않는다.
 * 예전에는 말하기 대본을 쓰는 계정에만 정리 문자가 있었고, 구독 고객이 결과를 남긴 자리에서는 저장하고 끝이었다 — 부탁한 서류는 사흘 뒤 재촉으로 처음 글이 되었다.
 *
 *  - 기록에 있는 것만: 만난 날 · 그 만남에서 보내 주시기로 한 서류(주시기로 한 날과 함께) · 다음에 뵐 날. 들은 말은 싣지 않는다('접으셨다' 는 계획을 '적어 두었습니다' 라고 보낼 수 있다).
 *  - 금액 · 판정 · 반응 · 내 메모 0. 세무사 · 은행과 만난 것, 혼자 한 일에는 내지 않는다.
 *  - 통화는 남길 것(서류 · 다음 약속)이 있을 때만. 만난 날부터 사흘까지.
 * 순수 함수 · 규칙(AI 아님) · 보내는 것은 사람이다.
 */
import { localDateOf } from '../lib/appClock'
import type { ClientOpsRecord, DocRequest } from '../types/clientOps'
import { apptName, isCallAppt, isMeetingAppt, typedPlaceOf } from './apptKind'
import { friendlyDate, splitNextTime } from './clientOpsNextAction'
import { openRequests, requestProgress } from './docRequests'
import { metThem } from './metDays'
import { apptSayName, sayName } from './sayName'
import { uploadHintLines } from './uploadHint'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const gap = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
const dayOf = (v: string | null | undefined): string => (!v ? '' : DAY.test(v) ? v : localDateOf(v))
/** 며칠까지 내밀까 — 금요일에 만나고 월요일에 보내는 것까지 */
export const MET_DAYS = 3
/** 그 만남에서 보내 주시기로 한 서류의 요청 이름(promisedDocs 가 붙인다) */
const PROMISED = /보내 주시기로 한 서류$/
/** 한 글에 이름으로 적는 서류 — 넘으면 '외 n가지' */
const SHOWN = 8
/** 서류 이름 — 메모를 떼고도 남는 것이 없으면 괄호 안만 뺀다 */
export const docSay = (label: string): string => (sayName(label) || label).replace(/\s*\([^)]*(?:싫|모르|몰래|숨|안\s*주|확인용|하심|하셨|음)\)/g, '').trim() || label

/**
 * 대표님과의 약속이라고 볼 수 있는 이름인가 — 아는 말을 모두 떼고 남는 것이 없을 때만.
 * '농협 방문 · 노무법인 미팅 · 주간 회의 · 조문 방문' 처럼 모르는 말이 남으면 고객께 감사 글을 내지 않는다
 * (상대를 하나씩 막는 낱말 목록으로는 새는 것이 끝이 없었다 — 놓치는 것이 엉뚱한 분께 내는 것보다 낫다).
 */
const TIME = /(?:오전|오후|아침|저녁|낮|밤)\s*\d{1,2}\s*시(?:\s*(?:반|\d{1,2}\s*분))?|\d{1,2}\s*[:시]\s*(?:\d{1,2}\s*분?|반)?|시간\s*(?:확인\s*중|미정|조율\s*중)|(?:오전|오후|저녁|아침)(?:에)?/g
const KNOWN =
  /\d+\s*차|첫|두\s*번째|세\s*번째|마지막|본사|공장|사무실|현장|매장|회사|온라인|화상|대면|내방|대표(?:님|자님)?|사장님|중간|점검|정기|착수|시작|킥오프|결과|진행|상황|보고|설명|제안서?|견적서?|재계약|계약|서류|자료|결산|재무제표|현황|진단|추가|클로징|후속|사후\s*관리|안부|인사|정책\s*자금|고용\s*지원금|지원금|지원\s*사업|벤처(?:\s*(?:기업\s*)?(?:인증|확인))?|인증|(?:기업\s*부설\s*)?연구소|특허|이노비즈|메인비즈|정관|주주\s*명부|법인\s*전환|창업\s*감면|세액\s*공제|절세|컨설팅|미팅|방문|상담|면담|만남|회의|찾아\s*뵙기|뵙기|예정|약속|일정|하기|관련|논의|및|겸|(?:에|의|과|와|으?로)(?=\s|$)/g
const rest = (name: string, drop: RegExp): string => name.replace(/\([^)]*\)/g, ' ').replace(TIME, ' ').replace(drop, ' ').replace(KNOWN, ' ').replace(/[\s·,/()~\-–—]+/g, '')
/** 회사 · 대표님 이름은 적혀 있어도 그 고객이다 */
const own = (record: Pick<ClientOpsRecord, 'companyName' | 'representativeName'>): RegExp => {
  const words = [record.companyName?.replace(/주식\s*회사|유한\s*회사|\((?:주|유)\)|㈜/g, '').trim(), record.representativeName?.trim()].filter((x): x is string => !!x && x.length >= 2)
  return words.length ? new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g') : /$^/g
}
type Who = Pick<ClientOpsRecord, 'companyName' | 'representativeName'>
const plainMeet = (name: string, r: Who): boolean => isMeetingAppt(name) && !isCallAppt(name) && metThem(name) && (rest(name, own(r)) === '' || /대표(?:님|자님)(?:과|와|이랑|을|를|\s*모시고)/.test(name))
/** 통화로 하는 상담인가 — '미수금 전화 · 다시 전화 · 경리 통화' 는 내 할 일이다 */
const plainCall = (name: string, r: Who): boolean => isCallAppt(name) && metThem(name) && rest(name.replace(/통화|전화/g, ' '), own(r)) === ''

/** 고객께 말하는 약속 이름 — 아는 말로만 된 것만 그대로, 아니면 '미팅 · 방문' 까지만 */
const visitSay = (name: string, r: Who): string => (rest(name, own(r)) === '' ? apptSayName(name.replace(/\s*·?\s*시간\s*(?:확인\s*중|미정|조율\s*중)/g, '')) : /방문|찾아/.test(name) ? '방문' : '미팅')

export interface LastMet {
  on: string
  /** 통화로 한 것인가 */
  call: boolean
  /** 적은 때 — 그 전에 보낸 글은 이 만남을 말한 것이 아니다 */
  at: string
}

/** '했어요' 로 닫은 마지막 약속(만남 · 통화) — 다른 분과의 약속 · 혼자 한 일은 아니다 */
export function lastMet(record: Pick<ClientOpsRecord, 'sales' | 'activity' | 'companyName' | 'representativeName'>, today: string): LastMet | null {
  const all: LastMet[] = []
  for (const a of (record.activity ?? []).slice(0, 60)) {
    const m = a.kind === 'appt' ? /^약속 · (\d{1,2})\/(\d{1,2}) (.+) — 했어요$/.exec(a.text) : null
    const at = m ? dayOf(a.at) : ''
    if (!m || !at) continue
    const call = plainCall(m[3], record) || /^첫 통화$/.test(m[3])
    if (!call && !plainMeet(m[3], record)) continue
    const day = `${at.slice(0, 4)}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
    all.push({ on: day > at ? `${Number(at.slice(0, 4)) - 1}${day.slice(4)}` : day, call, at: a.at })
  }
  // 미팅 준비 화면에 적은 미팅 — 같은 만남을 결과 창에서 먼저 닫고 다음 날 메모만 적은 것이면 새 만남이 아니다
  for (const m of (record.sales?.meetings ?? []).slice(0, 3)) {
    const on = dayOf(m.at)
    if (DAY.test(on) && !all.some((x) => x.on <= on && gap(x.on, on) <= 2)) all.push({ on, call: false, at: m.at })
  }
  // 같은 날 통화하고 만났으면 만남으로
  return all.filter((x) => DAY.test(x.on) && x.on <= today).sort((a, b) => b.on.localeCompare(a.on) || Number(a.call) - Number(b.call))[0] ?? null
}

export interface MetLetter {
  id: string
  title: string
  /** 인사 · 끝인사를 뺀 줄 */
  lines: string[]
  /** 이 글이 같이 말한 다른 안내의 열쇠(내일 약속 안내) */
  told: string[]
}

/** 그 만남에서 보내 주시기로 한 서류 요청 — 이 글이 처음 말하는 서류라, 이 글이 나가기 전에는 재촉하지 않는다. 전에 부탁한 서류의 날을 그 자리에서 말씀하신 것도 */
export const promisedAt = (record: ClientOpsRecord, on: string): DocRequest[] =>
  openRequests(record).filter((r) => !r.resentAt && ((PROMISED.test(r.title) && r.sentAt === on) || (!!r.dueOn && !!r.dueSaidOn && r.dueSaidOn >= on)))

/** 장소에 덧붙인 메모('스타벅스(사모님 모르게)')는 빼고 — 층 · 호 · 지점은 둔다 */
const placeSay = (v: string): string => v.replace(/\s*[([]([^()[\]]*)[)\]]/g, (all, inside: string) => (/^[\s0-9A-Za-z가-힣-]{0,12}(?:층|호|동|관|점|역|출구|입구|본사|지점|로|길)\s*$/.test(inside) ? all : '')).trim()

/** 이 글에 같이 담는 것 */
export interface MetWith {
  /** 전에 부탁했는데 아직 안 온 서류(오늘 다시 부탁할 때가 된 요청) — 감사 인사와 재촉이 같은 날 두 통으로 나가지 않게 */
  older?: readonly string[]
  /** 이미 올리셨는데 우리가 아직 안 넣은 서류가 있다 — 또 보내 달라고 하지 않는다 */
  uploaded?: boolean
  /** '보내 주신 서류 잘 받았습니다 …' 글의 몸 — 받은 것 · 남은 것이 다 들어 있다 */
  got?: readonly string[]
}

/** 만난 뒤 드릴 글 — 낼 것이 없으면 null */
export function metLetter(record: ClientOpsRecord, today: string, o: MetWith = {}): MetLetter | null {
  const met = lastMet(record, today)
  if (!met || gap(met.on, today) > MET_DAYS) return null
  const id = `met:${met.on}`
  if (record.notices?.[id]) return null
  // 그날 만난 뒤에 서류 요청 글을 보냈으면(말하기 대본의 정리 문자 · 요청 문구) 또 내지 않는다 — 만나기 전 아침에 보낸 요청은 상관없다
  const sameDay = dayOf(met.at) === met.on
  if ((record.activity ?? []).slice(0, 60).some((a) => a.kind === 'notice' && /^서류 요청 보냄/.test(a.text) && dayOf(a.at) === met.on && !(sameDay && a.at < met.at))) return null

  const got = o.got ?? []
  const docs = (o.uploaded || got.length ? [] : promisedAt(record, met.on)).flatMap((r) => {
    const p = requestProgress(record, r, today)
    return p.pending.map((x) => ({ name: docSay(x.item.label), where: x.item.where, due: p.due }))
  })
  const waiting = got.length ? [] : (o.older ?? []).filter((n) => !docs.some((d) => d.name === n))
  const at = record.nextActionDueDate
  const name = apptName(record.nextAction ?? '')
  const ahead = DAY.test(at ?? '') && at >= today && !!(record.nextAction ?? '').trim()
  const visit = ahead && plainMeet(name, record)
  const call = ahead && !visit && plainCall(name, record)
  const next = visit || call ? { ...splitNextTime(record.nextAction), date: at } : null
  if (met.call && !docs.length && !waiting.length && !got.length && !next) return null

  const ago = gap(met.on, today)
  const when = ago === 0 ? '오늘' : ago === 1 ? '어제' : `${friendlyDate(met.on)}에`
  const lines = [met.call ? `${when} 통화로 말씀 나눠 주셔서 감사합니다.` : `${when} 시간 내어 말씀 나눠 주셔서 감사합니다.`]
  if (got.length) lines.push('', ...got)
  const rows = <T,>(list: readonly T[], say: (x: T, i: number) => string): string[] => [...list.slice(0, SHOWN).map(say), ...(list.length > SHOWN ? [`외 ${list.length - SHOWN}가지`] : [])]
  if (docs.length) lines.push('', '[보내 주시기로 하신 서류]', ...rows(docs, (d, i) => `${i + 1}. ${d.name}${d.due ? ` (${friendlyDate(d.due)}까지)` : ''}${d.where ? ` — ${d.where}` : ''}`))
  if (waiting.length) lines.push('', '[앞서 부탁드린 서류]', ...rows(waiting, (n, i) => `${i + 1}. ${n}`), '준비되는 것부터 보내 주시면 됩니다.')
  if (docs.length || waiting.length) lines.push(...uploadHintLines(record, today))
  const soon = !!next && gap(today, next.date) <= 1
  if (next) {
    const place = visit ? placeSay(typedPlaceOf(record)) : ''
    lines.push('', visit ? '[다음에 뵐 날]' : '[다음 통화]', `${friendlyDate(next.date)}${next.time ? ` ${next.time}` : ''}${visit ? ` · ${visitSay(next.base || name, record)}` : ''}`, ...(place ? [`장소: ${place}`] : []))
  }
  const count = docs.length + waiting.length
  const bits = [count ? `서류 ${count}가지` : got.length ? '받은 서류' : '', next ? `${visit ? '다음' : '다음 통화'} ${Number(next.date.slice(5, 7))}/${Number(next.date.slice(8, 10))}` : ''].filter(Boolean)
  return {
    id,
    title: `${ago === 0 ? '오늘' : ago === 1 ? '어제' : friendlyDate(met.on)} ${met.call ? '통화' : '만남'} · 감사 인사${bits.length ? ` · ${bits.join(' · ')}` : ''}`,
    lines,
    told: visit && soon && next ? [`meet:${next.date}`] : [],
  }
}
