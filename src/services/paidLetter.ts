/**
 * D-1139 입금 확인 글 — 고객이 돈을 보냈을 때 '받았습니다' 한마디.
 *
 * 늦으면 재촉하는 글은 여러 통 있는데, 보내셨을 때 답하는 글이 없었다(고객은 들어갔는지 몰라 다시 묻는다).
 * 수금 탭 · 통장 내역 · 여러 업체 입금 · 말 어느 길로 적었든 받은 날(receivedAt)만 보고 낸다 — 새 칸 0.
 *
 * - 사흘까지만. 계약 첫 안내(D-1028)가 아직이면 그 글이 '입금 확인했습니다' 까지 말하므로 띄우지 않는다.
 * - 매달 받는 돈은 달마다 알리지 않는다 — 늦어서 안내를 보냈던 돈이 들어왔을 때만(재촉만 하고 답이 없으면 안 된다).
 * - 금액은 적지 않는다: 부가세를 더해 보내시거나 원천세를 떼고 보내시면 적어 둔 금액과 실제로 보내신 금액이 다르다.
 *   일부만 받은 돈은 사람이 실제 받은 금액을 적은 것이라 그 금액과 남은 금액을 말한다.
 * - 같은 날 다른 돈을 부탁드리는 글이 있으면 따로 내지 않고 그 글 첫 줄에 얹는다(`short`).
 * - 돌려드린 돈이 있으면 내지 않는다(따로 이야기가 오간 돈이다).
 */
import type { ClientOpsRecord, FeeItem } from '../types/clientOps'
import { serviceCallName } from '../content/clientOpsCatalog'
import { friendlyDate } from './clientOpsNextAction'
import { wonShortText } from './feeAsk'
import { bareFeeLabel, familyAmount, feeFamily, feeSayName, lostRest } from './feeParts'
import { refundedOf } from './feeRefund'
import { publicName } from './sayName'
import { josa } from '../lib/josa'

/** 받은 날부터 이만큼까지 — 금요일에 받은 돈을 월요일에 알릴 수 있게 */
export const PAID_KEEP_DAYS = 3
const DAY = /^\d{4}-\d{2}-\d{2}$/
const between = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

export const paidKey = (feeId: string): string => `paid:${feeId}`

/** 매달 받는 돈 — 이 달 몫이 늦어 안내를 보낸 적이 있나(여러 달이 밀리면 표시는 그 묶음의 한 달에만 남는다 · 앞 달이 늦었던 것은 이 달과 상관없다) */
function nudged(record: ClientOpsRecord, fee: FeeItem): boolean {
  if (!DAY.test(fee.dueDate)) return false
  return record.fees.some((f) => {
    const told = f.monthly === fee.monthly ? (record.notices?.[`fee:${f.id}`] ?? '') : ''
    return told > fee.dueDate && told <= (fee.receivedAt as string)
  })
}

/** 지금 '받았습니다' 라고 답할 돈 */
export function paidFees(record: ClientOpsRecord, today: string): FeeItem[] {
  return (record.fees ?? []).filter((f) => {
    const on = f.receivedAt ?? ''
    if (!DAY.test(on) || on > today || between(on, today) > PAID_KEEP_DAYS) return false
    if (!(typeof f.amount === 'number' && f.amount > 0) || refundedOf(f) > 0) return false
    // 받은 날 뒤에 보낸 표시만 — 잘못 적은 입금을 되돌린 뒤 진짜로 들어왔으면 다시 답한다
    if ((record.notices?.[paidKey(f.id)] ?? '') >= on) return false
    return f.monthly ? nudged(record, f) : true
  })
}

/** 문자 알림에 뜨면 곤란한 이름('가지급금 정리 비용')은 부르지 않는다 */
const nameOf = (f: FeeItem): string => publicName(feeSayName(f.label)).replace(/\s*\(\d+\)$/, '').trim() || '대금'

/** 일부만 들어온 돈 — 남은 금액까지. 나머지 줄을 지웠거나(깎아 준 돈) 금액을 모르면 null */
function partOf(record: ClientOpsRecord, f: FeeItem, today: string): { name: string; rest: string; left: string[] } | null {
  if (!/\(일부\)$/.test(f.label.trim())) return null
  const family = feeFamily(record.fees, f.id)
  const total = familyAmount(family)
  const left = family.filter((x) => !x.receivedAt)
  if (total === null || lostRest(family) || !left.length) return null
  const rest = left.reduce((n, x) => n + (x.amount ?? 0), 0)
  if (!(rest > 0)) return null
  const due = left.map((x) => x.dueDate).filter((d) => DAY.test(d) && d >= today).sort()[0] ?? ''
  const name = nameOf({ ...f, label: bareFeeLabel(f.label) })
  const amount = wonShortText(rest)
  return {
    name: `${name} ${wonShortText(total)} 가운데 ${wonShortText(f.amount as number)}`,
    left: left.map((x) => x.id),
    rest: due ? `남은 ${josa(amount, '은/는')} ${friendlyDate(due)}까지 보내 주시면 됩니다.` : `남은 금액은 ${amount}입니다.`,
  }
}

export interface PaidLetter {
  ids: string[]
  /** 목록 한 줄 — 금액은 나만 보는 줄에만 */
  title: string
  lines: string[]
  /** 같은 날 다른 돈을 부탁드리는 글이 있을 때 그 글에 얹는 한 줄 — 한 분께 돈 이야기 두 통을 보내지 않는다 */
  short: string
  /** 남은 금액 이야기 — 그 나머지(`left`)를 부탁드리는 글에 얹을 때는 빼고 쓴다(같은 금액을 두 번 말하지 않게) */
  rests: { left: string[]; text: string }[]
}

export function paidLetter(record: ClientOpsRecord, today: string): PaidLetter | null {
  const fees = paidFees(record, today)
  if (!fees.length) return null
  const say = fees.map((f) => {
    const part = partOf(record, f, today)
    return { f, name: part?.name ?? nameOf(f), rest: part?.rest ?? '', left: part?.left ?? [] }
  })
  const dayOf = (f: FeeItem) => (f.receivedAt === today ? '오늘' : friendlyDate(f.receivedAt as string))
  const one = say[0]
  const sameDay = say.every((x) => x.f.receivedAt === one.f.receivedAt)
  const lines: string[] = []
  if (say.length === 1) lines.push(`${dayOf(one.f)} 보내 주신 ${one.name} 입금 확인했습니다. 감사합니다.`)
  else if (sameDay) lines.push(`${dayOf(one.f)} 보내 주신 ${say.map((x) => x.name).join(' · ')} 입금 확인했습니다. 감사합니다.`)
  else lines.push('보내 주신 금액 입금 확인했습니다. 감사합니다.', '', ...say.map((x) => `· ${x.name} — ${friendlyDate(x.f.receivedAt as string)}`))
  // 이틀에 나눠 보내셨으면 남은 금액은 한 번만
  const rests = say.filter((x, i) => x.rest && say.findIndex((y) => y.rest === x.rest) === i).map((x) => ({ left: x.left, text: x.rest }))
  const short = `${sameDay ? dayOf(one.f) : '앞서'} 보내 주신 ${say.map((x) => x.name).join(' · ')} 잘 받았습니다.`
  for (const x of rests) lines.push(x.text)
  const inv = fees.map((f) => f.invoiceAt ?? '').filter((d) => DAY.test(d) && d <= today)
  if (inv.length === fees.length && new Set(inv).size === 1 && inv[0].slice(0, 4) === today.slice(0, 4) && !rests.length) lines.push(`세금계산서는 ${inv[0] === today ? '오늘' : friendlyDate(inv[0])} 발행해 드렸습니다.`)
  // 일을 시작하며 받은 돈이면 — 지금 진행 중인 일이 있을 때만
  if (fees.some((f) => f.kind === 'deposit' && !f.monthly)) {
    const works = Object.entries(record.services ?? {}).filter(([, s]) => s?.status === 'in_progress').map(([k]) => publicName(serviceCallName(k)))
    const known = works.every(Boolean) && works.length <= 2 ? works.join(' · ') : ''
    if (works.length) lines.push(`맡겨 주신 ${!known ? '일은' : /(?:업무|작업|일)$/.test(known) ? josa(known, '은/는') : `${known} 일은`} 이어서 진행하겠습니다.`)
  }
  const total = fees.reduce((n, f) => n + (f.amount as number), 0)
  const on = between(one.f.receivedAt as string, today)
  return {
    ids: fees.map((f) => paidKey(f.id)),
    title: `${say.length > 1 ? `입금 ${say.length}건` : nameOf(one.f)} ${wonShortText(total)} · ${sameDay ? (on === 0 ? '오늘' : on === 1 ? '어제' : `${on}일 전`) : '며칠 사이'} 들어옴`,
    lines,
    short,
    rests,
  }
}
