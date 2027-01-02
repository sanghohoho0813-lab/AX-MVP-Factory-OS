/**
 * D-1134 만난 뒤 한 통 — 약속 결과를 '했어요' 로 남기면, 그 자리에서 고객께 드릴 글이 나온다.
 *
 * 만나고 나서 바로 보내는 '오늘 감사했습니다 · 보내 주실 서류 · 다음에 뵐 날' 이 한 통이면 서류도 약속도 서로 다르게 기억하지 않는다.
 * 예전에는 말하기 대본을 쓰는 계정에만 정리 문자가 있었고, 구독 고객이 결과를 남긴 자리에서는 저장하고 끝이었다 — 부탁한 서류는 사흘 뒤 재촉으로 처음 글이 되었다.
 *
 *  - 기록에 있는 것만: 만난 날 · 그 만남에서 보내 주시기로 한 서류(주시기로 한 날과 함께) · 다음에 뵐 날. 들은 말은 남이 봐도 되는 계획(채용 · 설비)만 '잘 적어 두었습니다' 까지.
 *  - 금액 · 판정 · 반응 · 내 메모 0. 세무사 · 은행과 만난 것, 혼자 한 일에는 내지 않는다.
 *  - 통화는 남길 것(서류 · 다음 약속)이 있을 때만. 만난 날부터 사흘까지.
 * 순수 함수 · 규칙(AI 아님) · 보내는 것은 사람이다.
 */
import { localDateOf } from '../lib/appClock'
import type { ClientOpsRecord, DocRequest } from '../types/clientOps'
import { apptName, isCallAppt, isMeetingAppt, isPlainMeet, typedPlaceOf } from './apptKind'
import { friendlyDate, splitNextTime } from './clientOpsNextAction'
import { openRequests, requestProgress } from './docRequests'
import { metThem } from './metDays'
import { plansSaid } from './recontact'
import { apptSayName, sayName } from './sayName'
import { uploadHintLines } from './uploadHint'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const gap = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
const dayOf = (v: string | null | undefined): string => (!v ? '' : DAY.test(v) ? v : localDateOf(v))
/** 며칠까지 내밀까 — 금요일에 만나고 월요일에 보내는 것까지 */
export const MET_DAYS = 3
/** 그 만남에서 보내 주시기로 한 서류의 요청 이름(promisedDocs 가 붙인다) */
const PROMISED = /보내 주시기로 한 서류$/

const CHORE = /독촉|재촉|안내|(?:입금|수금|서류|견적서?|자료)\s*(?:확인|요청|부탁)/

export interface LastMet {
  on: string
  /** 통화로 한 것인가 */
  call: boolean
}

/** '했어요' 로 닫은 마지막 약속(만남 · 통화) — 다른 분과의 약속 · 혼자 한 일은 아니다 */
export function lastMet(record: Pick<ClientOpsRecord, 'sales' | 'activity'>, today: string): LastMet | null {
  const all: LastMet[] = (record.sales?.meetings ?? []).slice(0, 3).map((m) => ({ on: dayOf(m.at), call: false }))
  for (const a of (record.activity ?? []).slice(0, 60)) {
    const m = a.kind === 'appt' ? /^약속 · (\d{1,2})\/(\d{1,2}) (.+) — 했어요$/.exec(a.text) : null
    const at = m ? dayOf(a.at) : ''
    if (!m || !at) continue
    // '서류 독촉 전화하기 · 견적서 확인 전화' 는 말씀을 나눈 자리라기보다 내 할 일이다
    const call = (isCallAppt(m[3]) && !CHORE.test(m[3])) || /^첫 통화$/.test(m[3])
    if (!(call || isMeetingAppt(m[3])) || !metThem(m[3])) continue
    const day = `${at.slice(0, 4)}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
    all.push({ on: day > at ? `${Number(at.slice(0, 4)) - 1}${day.slice(4)}` : day, call })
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

/** 그 만남에서 보내 주시기로 한 서류 요청 — 이 글이 처음 말하는 서류라, 이 글이 나가기 전에는 재촉하지 않는다 */
export const promisedAt = (record: ClientOpsRecord, on: string): DocRequest[] => openRequests(record).filter((r) => PROMISED.test(r.title) && r.sentAt === on && !r.resentAt)

/**
 * 만난 뒤 드릴 글 — 낼 것이 없으면 null.
 * older 는 전에 부탁했는데 아직 안 온 서류(오늘 다시 부탁할 때가 된 요청) — 감사 인사와 재촉이 같은 날 두 통으로 나가지 않게 여기에 한 줄로.
 */
export function metLetter(record: ClientOpsRecord, today: string, older: readonly string[] = [], /** 이미 올리셨는데 우리가 아직 안 넣은 서류가 있다 — 또 보내 달라고 하지 않는다 */ uploaded = false): MetLetter | null {
  const met = lastMet(record, today)
  if (!met || gap(met.on, today) > MET_DAYS) return null
  const id = `met:${met.on}`
  if (record.notices?.[id]) return null
  // 같은 날 서류 요청 글을 이미 보냈으면(말하기 대본의 정리 문자 · 요청 문구) 또 내지 않는다
  if ((record.activity ?? []).slice(0, 60).some((a) => a.kind === 'notice' && /^서류 요청 보냄/.test(a.text) && dayOf(a.at) >= met.on)) return null

  const docs = (uploaded ? [] : promisedAt(record, met.on)).flatMap((r) => {
    const p = requestProgress(record, r, today)
    return p.pending.map((x) => ({ name: sayName(x.item.label) || x.item.label, where: x.item.where, due: p.due }))
  })
  const waiting = older.filter((n) => !docs.some((d) => d.name === n))
  const at = record.nextActionDueDate
  const name = apptName(record.nextAction ?? '')
  const ahead = DAY.test(at ?? '') && at >= today && !!(record.nextAction ?? '').trim()
  const visit = ahead && isPlainMeet(name) && metThem(name)
  const call = ahead && !visit && isCallAppt(name) && metThem(name)
  const next = visit || call ? { ...splitNextTime(record.nextAction), date: at } : null
  if (met.call && !docs.length && !waiting.length && !next) return null

  const ago = gap(met.on, today)
  const when = ago === 0 ? '오늘' : ago === 1 ? '어제' : `${friendlyDate(met.on)}에`
  const lines = [met.call ? `${when} 통화로 말씀 나눠 주셔서 감사합니다.` : `${when} 시간 내어 말씀 나눠 주셔서 감사합니다.`]
  const plan = plansSaid(record, met.on)[0]
  if (plan) lines.push(`말씀해 주신 ${plan} 계획은 잘 적어 두었습니다.`)
  if (docs.length) {
    lines.push('', '[보내 주시기로 하신 서류]')
    docs.slice(0, 8).forEach((d, i) => lines.push(`${i + 1}. ${d.name}${d.due ? ` (${friendlyDate(d.due)}까지)` : ''}${d.where ? ` — ${d.where}` : ''}`))
  }
  if (waiting.length) lines.push('', '[앞서 부탁드린 서류]', ...waiting.slice(0, 8).map((n, i) => `${i + 1}. ${n}`), '준비되는 것부터 보내 주시면 됩니다.')
  if (docs.length || waiting.length) lines.push(...uploadHintLines(record, today))
  const soon = !!next && gap(today, next.date) <= 1
  if (next) {
    const place = visit ? typedPlaceOf(record) : ''
    lines.push('', visit ? '[다음에 뵐 날]' : '[다음 통화]', `${friendlyDate(next.date)}${next.time ? ` ${next.time}` : ''}${visit ? ` · ${apptSayName(next.base || name)}` : ''}`, ...(place ? [`장소: ${place}`] : []))
  }
  const count = docs.length + waiting.length
  const bits = [count ? `서류 ${count}가지` : '', next ? `${visit ? '다음' : '다음 통화'} ${Number(next.date.slice(5, 7))}/${Number(next.date.slice(8, 10))}` : ''].filter(Boolean)
  return {
    id,
    title: `${ago === 0 ? '오늘' : ago === 1 ? '어제' : friendlyDate(met.on)} ${met.call ? '통화' : '만남'} · 감사 인사${bits.length ? ` · ${bits.join(' · ')}` : ''}`,
    lines,
    told: visit && soon && next ? [`meet:${next.date}`] : [],
  }
}
