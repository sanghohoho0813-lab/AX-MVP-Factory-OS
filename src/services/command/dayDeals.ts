/**
 * D-1063 그 기간에 계약한 곳 · 들어온 돈 — '오늘 뭐 했지 · 하루 마무리' 가 업무 일기만 세서, 계약을 맺고 돈을 받은 날도 '남긴 기록 1건' 으로 끝났다.
 * 계약일 · 입금일은 업체 기록 그대로(들어온 돈은 매출 · 비용 화면과 같은 줄) — 새 계산은 없다. 순수 함수.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { revenueInMonth } from '../finance/financeCore'
import { isContractClient } from '../salesPipeline'
import { won, type CommandRow } from './types'

const nextYm = (ym: string): string => {
  const [y, m] = ym.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

export interface DayDeals {
  signed: string[]
  money: { sum: number; lines: { who: string; label: string; amount: number }[] }
}

export function dayDeals(records: readonly ClientOpsRecord[], from: string, to: string, today: string): DayDeals {
  const signed = records.filter((r) => isContractClient(r) && (r.contract.signedAt ?? '') >= from && (r.contract.signedAt ?? '') <= to).map((r) => r.companyName)
  const lines: DayDeals['money']['lines'] = []
  let sum = 0
  // 한 해 넘게는 세지 않는다(기간을 잘못 읽어도 멈추게)
  for (let ym = from.slice(0, 7), i = 0; ym <= to.slice(0, 7) && i < 13; ym = nextYm(ym), i += 1)
    for (const l of revenueInMonth(records, ym, today).lines)
      if (l.kind === 'received' && l.date >= from && l.date <= to && l.amount) {
        sum += l.amount
        lines.push({ who: l.clientName, label: l.label, amount: l.amount })
      }
  return { signed, money: { sum, lines } }
}

/** 한 장의 줄 — 없으면 빈 목록 */
export function dayDealRows(d: DayDeals, label: string): CommandRow[] {
  const more = (n: number, unit: string) => (n > 1 ? ` 외 ${n - 1}${unit}` : '')
  const first = d.money.lines[0]
  return [
    ...(d.signed.length ? [{ label: `${label} 계약 ${d.signed.length}곳`, value: `${d.signed[0]}${more(d.signed.length, '곳')}`, strong: true }] : []),
    ...(first ? [{ label: `${label} 들어온 돈`, value: `${won(d.money.sum)} — ${[first.who, first.label].filter(Boolean).join(' ')}${more(d.money.lines.length, '건')}`, strong: true }] : []),
  ]
}
