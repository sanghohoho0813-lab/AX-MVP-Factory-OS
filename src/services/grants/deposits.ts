/**
 * D-1065 지원금 · 자금이 나눠 들어올 때 — 한 신청 건의 입금 줄(선금 · 잔금 · 시설자금 회차).
 *
 * 예전에는 입금 칸이 하나뿐이라 두 번째 입금을 적으려면 합계로 고쳐야 했고, 날짜는 첫날 그대로라
 * 고객 보고서가 첫날에 전액이 들어온 것으로 · 이번 달 한 일이 '적어 둔 것이 없어요' 로 나갔다.
 *
 * 저장 모양: executedAmount = 모두 더한 돈 · executedAt = 첫 입금일(예전 그대로 — 한 번에 받은 건은 바뀌는 것이 없다) ·
 *           moreDeposits = 두 번째부터. 첫 입금액은 늘 '모두 - 나머지' 로 센다(두 곳에 적지 않는다).
 * 순수 함수.
 */
import type { FundingApplication, FundingDeposit } from '../../types/clientOps'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const dayOf = (v: string | null | undefined): string => (DAY.test(String(v ?? '').slice(0, 10)) ? String(v).slice(0, 10) : '')
const ok = (d: FundingDeposit): boolean => !!d && typeof d.amount === 'number' && Number.isFinite(d.amount) && d.amount > 0 && DAY.test(d.on)

type WithMoney = Pick<FundingApplication, 'executedAmount' | 'executedAt' | 'moreDeposits'>

/** 줄마다 다른 열쇠 — 'first' 는 첫 줄만 쓴다(더 이른 입금을 끼워 넣으면 옛 첫 줄이 뒤로 밀려나며 열쇠를 들고 왔다 → 하나를 빼면 둘 다 지워졌다) */
function ownIds(list: readonly FundingDeposit[]): FundingDeposit[] {
  const used = new Set(['first'])
  return list.map((d) => {
    let id = typeof d.id === 'string' ? d.id.slice(0, 60) : ''
    for (let n = 2; !id || used.has(id); n += 1) id = `d${n}`
    used.add(id)
    return { id, on: d.on, amount: d.amount }
  })
}

/** 저장된 값 다듬기 — 못 읽는 줄은 버린다(최대 12번) */
export function normalizeDeposits(value: unknown): FundingDeposit[] {
  if (!Array.isArray(value)) return []
  return ownIds((value as FundingDeposit[]).filter(ok).slice(0, 12))
}

/** 입금 줄 — 이른 날부터. 입금액이 없으면 [] · 첫 줄의 날을 모르면 on 이 '' */
export function depositsOf(app: WithMoney): FundingDeposit[] {
  const total = app.executedAmount ?? 0
  if (!Number.isFinite(total) || total <= 0) return []
  const more = normalizeDeposits(app.moreDeposits)
  const rest = more.reduce((n, d) => n + d.amount, 0)
  const first = { id: 'first', on: dayOf(app.executedAt) }
  // 합계가 나머지보다 작으면(다른 곳에서 합계만 고친 것) 나눈 줄을 믿지 않는다
  if (!more.length || rest >= total) return [{ ...first, amount: total }]
  return [{ ...first, amount: total - rest }, ...more].sort((a, b) => a.on.localeCompare(b.on))
}

/** 입금 줄 → 저장할 칸(이른 날이 첫 입금). 줄이 없으면 입금을 비운다 */
export function depositPatch(list: readonly FundingDeposit[]): Pick<FundingApplication, 'executedAmount' | 'executedAt' | 'moreDeposits'> {
  // 예전에 날짜 없이 적은 첫 입금은 날짜 없이 그대로 맨 앞(버리면 그 돈이 합계에서 빠진다)
  const rows = list.filter((d) => ok(d) || (d.on === '' && d.amount > 0)).sort((a, b) => a.on.localeCompare(b.on))
  if (!rows.length) return { executedAmount: null, executedAt: null, moreDeposits: undefined }
  return { executedAmount: rows.reduce((n, d) => n + d.amount, 0), executedAt: rows[0].on || null, moreDeposits: rows.length > 1 ? ownIds(rows.slice(1)) : undefined }
}
