/**
 * D-1126 처음 잡은 날을 지킨다 — 제안서 · 계약할 때 적은 기간 → 업무의 목표일 → 늦어지면 고객이 묻기 전에 먼저 알린다.
 *
 * 예전에는 제안서에 기간을 적을 칸이 없었고, 계약해도 업무의 목표일이 비어 있어 아무도 늦는 것을 알려 주지 않았다.
 *  - 처음 잡은 날은 업무 칸 `told`(계약할 때) — 목표일(dueDate)은 사람이 마음대로 옮긴다. 둘이 벌어지면 그때 알린다.
 *  - 고객이 그 날을 들었는지는 모른다(첫 안내를 보냈는지 · 종이를 드렸는지) — 글은 '마무리할 예정이었는데' 까지만 쓴다.
 *  - 다시 알린 날은 보낸 안내 열쇠 `late:<새 목표일>@<업무>` 에 남는다(새 칸 0) — 옮긴 목표일을 적어 보낸 첫 안내도 같은 표시를 남긴다.
 */
import type { ClientOpsRecord, ServiceKey } from '../types/clientOps'
import { serviceStateOf } from '../types/clientOps'
import { serviceCallName } from '../content/clientOpsCatalog'
import { localDateOf } from '../lib/appClock'
import { friendlyDate } from './clientOpsNextAction'
import { workNameKey } from './contractWork'
import { publicName } from './sayName'
import { SPAN_MAX, spanEnd } from './workSpan'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const gap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
/** 이만큼은 늦어도 따로 알리지 않는다(주말 · 하루 이틀) */
export const LATE_MIN_DAYS = 4
const LATE_REST_DAYS = 3

export interface WorkPromise {
  name: string
  /** 적은 기간 — 안 적었으면 '' */
  span: string
  /** 마무리할 날 — 기간을 못 읽거나 이미 지난 날이면 ''(목표일을 넣지 않는다) */
  on: string
}
/** 계약할 일마다 언제쯤 끝날지 — 창에서 적은 것(spans), 없으면 제안서에 적은 것 */
export function promiseDates(record: Pick<ClientOpsRecord, 'sales'>, names: readonly string[], start: string, today: string, spans?: Readonly<Record<string, string>>): WorkPromise[] {
  const p = record.sales?.proposal
  const lines = p && p.status !== '계약 완료' ? (p.lines ?? []) : []
  return [...new Set(names)].filter((n) => workNameKey(n)).map((name) => {
    const key = workNameKey(name)
    const span = (spans?.[key] ?? lines.find((x) => !x.monthly && workNameKey(x.name) === key)?.span ?? '').slice(0, SPAN_MAX)
    const on = spanEnd(start, span)
    return { name, span, on: on > today ? on : '' }
  })
}

/** 그 업무의 마무리 날을 고객에게 알린 적 — 늦어진다고 알린 글 · 그 날을 적어 보낸 첫 안내 */
function toldAgain(record: Pick<ClientOpsRecord, 'services' | 'notices'>, key: ServiceKey): string {
  const st = serviceStateOf(record.services, key)
  const from = st.startedAt ? localDateOf(st.startedAt) : ''
  return ( Object.entries(record.notices ?? {})
    .flatMap(([k, sent]) => {
      const m = /^late:(\d{4}-\d{2}-\d{2})@(.+)$/.exec(k)
      return m && m[2] === key && DAY.test(sent) && sent >= from ? [{ on: m[1], sent }] : []
    })
    .sort((a, b) => a.sent.localeCompare(b.sent) || a.on.localeCompare(b.on))
    .at(-1)?.on ?? ''
  )
}
/** 처음 잡은(그 뒤 다시 알렸으면 마지막으로 알린) 마무리 날 — 계약할 때 안 정했으면 '' */
export function toldDate(record: Pick<ClientOpsRecord, 'services' | 'notices'>, key: ServiceKey): string {
  const told = serviceStateOf(record.services, key).told ?? ''
  return toldAgain(record, key) || (DAY.test(told) ? told : '')
}
/** 그 날을 어떻게 잡았나 — '계약할 때 3/4쯤으로 잡았어요 · 지난번에 3/20쯤이라고 알렸어요' */
export function toldWord(record: Pick<ClientOpsRecord, 'services' | 'notices'>, key: ServiceKey, day: (date: string) => string): string {
  const on = toldDate(record, key)
  return !on ? '' : toldAgain(record, key) ? `지난번에 ${day(on)}쯤이라고 알렸어요` : `계약할 때 ${day(on)}쯤으로 잡았어요`
}
/** 첫 안내가 옮긴 목표일로 말했으면 그 날이 고객이 들은 날이다 — 처음 잡은 날로 '늦어진다' 는 글을 또 보내지 않게 같이 남길 표시 */
export const saidInStart = (key: ServiceKey, told: string, due: string): string[] => (told && due && told !== due ? [`late:${due}@${key}`] : [])

export interface LateWork {
  key: ServiceKey
  name: string
  told: string
  due: string
}
/** 처음 잡은 날보다 늦게 잡은 업무 — 새 날짜가 앞날일 때만(그것도 지났으면 새 날짜부터 정해야 한다). 고객 답을 기다리는 중이면 회신 부탁이 맡는다 */
export function lateWorks(record: Pick<ClientOpsRecord, 'services' | 'notices'>, today: string): LateWork[] {
  return Object.entries(record.services ?? {}).flatMap(([key, st]) => {
    if (st?.status !== 'in_progress' || !DAY.test(st.dueDate) || st.dueDate < today) return []
    const told = toldDate(record, key)
    return told && gap(told, st.dueDate) >= LATE_MIN_DAYS ? [{ key, name: serviceCallName(key), told, due: st.dueDate }] : []
  })
}

/** 처음 잡은 날이 지났는데 목표일도 그대로인 업무 — 새 날짜를 먼저 정한다 */
export const overPromised = (record: Pick<ClientOpsRecord, 'services' | 'notices'>, key: ServiceKey, today: string): boolean => {
  const told = toldDate(record, key)
  const st = serviceStateOf(record.services, key)
  return !!told && told < today && (st.status === 'in_progress' || st.status === 'waiting_client') && DAY.test(st.dueDate) && st.dueDate < today
}

/** 늦어진다고 알리는 글 — 하나씩(가장 먼저 말한 날부터). 까닭은 사람이 적는다(지어내지 않는다) */
export function lateLetter(record: Pick<ClientOpsRecord, 'services' | 'notices'>, today: string): { id: string; title: string; line: string } | null {
  const w = lateWorks(record, today).sort((a, b) => a.told.localeCompare(b.told))[0]
  if (!w) return null
  // 늦는 일이 둘이면 사흘은 띄운다 — 하나를 보내자마자 한 통이 또 나가지 않게
  if (Object.entries(record.notices ?? {}).some(([k, sent]) => k.startsWith('late:') && DAY.test(sent) && gap(sent, today) >= 0 && gap(sent, today) < LATE_REST_DAYS)) return null
  const id = `late:${w.due}@${w.key}`
  if (id.length > 120 || record.notices?.[id]) return null
  const said = publicName(w.name)
  return {
    id,
    title: `${w.name || '업무'} 마무리 · ${friendlyDate(w.told)} → ${friendlyDate(w.due)}`,
    line: `맡겨 주신 ${said ? `${said} ` : ''}일을 ${friendlyDate(w.told)}쯤 마무리할 예정이었는데, 조금 더 걸려 ${friendlyDate(w.due)}쯤 마무리할 것 같습니다.`,
  }
}
