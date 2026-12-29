/**
 * D-1027 못 닿은 약속 — 전화를 안 받으셨거나 · 뵙기로 했는데 뵙지 못한 것.
 *
 * 예전에는 적을 곳이 없었다. 약속 결과 창에 했어요 · 옮겼어요 · 취소됐어요뿐이라, 안 받으신 전화는 '옮겼어요'(이야기해서 옮긴 것으로 남음)로 적거나
 * 그대로 두어 'n일 지남' 으로 쌓였다. 몇 번 걸었는지도 남지 않았다.
 *  - 활동 기록 한 줄만 남긴다 — 통화한 것 · 연락한 것으로 세지 않는다(다시 연락할 때 · 안부 챙길 때를 세는 곳이 이 줄을 읽지 않는다).
 *  - 남길 문자는 아는 것만 — 문구만 만들고 보내지 않는다. '보냈다' 고 적지 않는다.
 * 새 표 · 새 칸 0 · 규칙 계산(AI 아님) · 외부 발송 0.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { localDateOf } from '../lib/appClock'
import { isCallAppt, isMeetingAppt } from './apptKind'
import { customerWho, type WhoRecord } from './customerWho'
import { KR_PUBLIC_HOLIDAYS } from './krHolidays'
import { cameByLink, isFirstCall } from './leftWords'

const YMD = /^\d{4}-\d{2}-\d{2}$/
/** 활동 기록의 앞머리 — 전화는 '연락 안 됨' · 만남은 '못 만남' */
export const MISS_CALL_LOG = '연락 안 됨'
export const MISS_MEET_LOG = '못 만남'
const MISS_LINE = new RegExp(`^(?:${MISS_CALL_LOG}|${MISS_MEET_LOG}) · `)
/** 그 뒤에 실제로 이야기한 기록 — 여기서 횟수를 처음부터 다시 센다 */
const REACHED_KINDS = new Set(['appt', 'care'])
const REACHED_TEXT = /^(?:약속 옮김|\d차 미팅 기록)/

export type MissKind = 'call' | 'meet'

/** 이 약속은 못 닿을 수 있는 일인가 — 통화 · 만남만(혼자 하는 일 '견적서 보내기' 는 아니다) */
export function missKindOf(name: string): MissKind | null {
  if (isFirstCall(name) || isCallAppt(name) || /연락(?!처)/.test(name)) return 'call'
  return isMeetingAppt(name) ? 'meet' : null
}

export interface Misses {
  n: number
  /** 가장 최근에 못 닿은 날 */
  day: string
}

/**
 * 마지막으로 이야기한 뒤 못 닿은 횟수 — since 를 알면(업무 일기까지 본 마지막 이야기한 날) 그 뒤 것만.
 * kind 를 주면 그 갈래만('뵙지 못함' 한 번을 '한 번 안 받으셨어요' 로 세지 않게).
 */
export function missesOf(record: Pick<ClientOpsRecord, 'activity'>, since = '', kind?: MissKind): Misses {
  const out: Misses = { n: 0, day: '' }
  for (const a of record.activity ?? []) {
    if (MISS_LINE.test(a.text)) {
      const day = localDateOf(a.at)
      if (since && day <= since) break
      if (kind && !a.text.startsWith(kind === 'call' ? MISS_CALL_LOG : MISS_MEET_LOG)) continue
      out.n += 1
      if (day > out.day) out.day = day
    } else if (REACHED_KINDS.has(a.kind) || REACHED_TEXT.test(a.text)) break
  }
  return out
}

/** 가장 최근에 못 닿았다고 적은 줄(없으면 '') — 답을 못 받고 다시 누른 저장이 두 번 적히지 않게 */
export const lastMissId = (record: Pick<ClientOpsRecord, 'activity'>): string => (record.activity ?? []).find((a) => MISS_LINE.test(a.text))?.id ?? ''

/** 화면 한 마디 — '앞서 2번 안 받으셨어요' */
export const missWord = (n: number, kind: MissKind = 'call'): string => (n > 0 ? `앞서 ${n}번 ${kind === 'call' ? '안 받으셨어요' : '못 만났어요'}` : '')

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const isOff = (day: string): boolean => {
  const w = new Date(`${day}T00:00:00Z`).getUTCDay()
  return w === 0 || w === 6 || (KR_PUBLIC_HOLIDAYS[Number(day.slice(0, 4))] ?? []).some((h) => h.date === day)
}
/** 이 날 또는 그 뒤 첫 평일(주말 · 공휴일은 건너뛴다) */
export function workdayFrom(day: string): string {
  let d = day
  for (let i = 0; i < 20 && isOff(d); i += 1) d = addDays(d, 1)
  return d
}

/** 다시 걸 날로 내미는 것 — 다음 평일 · 그다음 평일 · 일주일 뒤 */
export function retryDays(today: string): [string, string, string] {
  const first = workdayFrom(addDays(today, 1))
  const second = workdayFrom(addDays(first, 1))
  const week = workdayFrom(addDays(today, 7))
  return [first, second, week > second ? week : workdayFrom(addDays(second, 1))]
}
/** 처음 골라 두는 날 — 앞서 못 닿은 횟수가 많을수록 띄운다(사람이 바꿀 수 있다) */
export const retryDefault = (today: string, before: number): string => retryDays(today)[Math.min(Math.max(before, 0), 2)]

/** 다음에 할 일 글 — 전화는 그 이름 그대로 · 만남은 다시 날을 잡는 전화 */
export const missNextText = (name: string, kind: MissKind): string => (kind === 'call' ? name : `전화해서 ${name} 다시 잡기`)

/** 남길 문자 — 아는 것만(누구 · 내 이름 · 전화했거나 뵙기로 한 날) */
export function missText(record: WhoRecord, sender: string, o: { kind: MissKind; name: string; date: string; today: string; before: number }): string {
  const me = sender.trim()
  const day = YMD.test(o.date) && o.date < o.today ? `${Number(o.date.slice(5, 7))}월 ${Number(o.date.slice(8, 10))}일에` : '오늘'
  const body =
    o.kind === 'meet'
      ? [`${day} 뵙기로 했는데 뵙지 못해 연락드립니다.`, '편하신 날을 알려 주시면 다시 시간을 맞추겠습니다. 감사합니다.']
      : [
          `${isFirstCall(o.name) && cameByLink(record) ? '상담 신청해 주셔서 ' : ''}${o.before > 0 ? '다시 ' : ''}전화드렸는데 연결이 되지 않아 문자 남깁니다.`,
          '편하신 시간을 알려 주시면 그때 전화드리겠습니다. 감사합니다.',
        ]
  return [`안녕하세요, ${customerWho(record)}.${me ? ` ${me}입니다.` : ''}`, ...body].join('\n')
}
