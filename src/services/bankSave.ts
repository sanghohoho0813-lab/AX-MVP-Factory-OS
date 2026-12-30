/** D-1020 통장 내역에서 고른 줄을 적는다 — 받을 돈은 입금으로(duePayments), 나머지는 매출 · 비용으로(finance). 되돌리기까지 */
import type { ClientOpsRecord } from '../types/clientOps'
import { bankId, learnable, type BankFee, type BankRow } from './bankStatement'
import { receivePayments, undoReceive, type ReceiveDone } from './duePayments'
import type { CostCategory, Expense, Income, IncomeCategory, PayMethod } from './finance/financeCore'
import { listExpenses, listIncomes, removeExpense, removeIncome, saveExpense, saveIncome } from './finance/financeStore'

export interface InPick {
  row: BankRow
  /** 입금으로 적을 받을 돈(비면 매출로) */
  fees: BankFee[]
  /** '받을 돈' 으로 적어 둔 매출 — 새 줄을 만들지 않고 그 줄을 받음으로 */
  income?: Income
  clientId: string
  category: IncomeCategory
  /** 이름이 달라 사람이 고른 줄 — 통장 이름을 남겨 다음부터 알아본다 */
  learn?: boolean
}
export interface OutPick {
  row: BankRow
  category: CostCategory
  /** D-1071 영수증으로 적을 때 — 메모 · 결제 수단 · 어느 업체 일인지(비우면 통장 · 카드 내역 그대로) */
  as?: { memo: string; payMethod: PayMethod; clientId: string }
}
export interface BankDone {
  /** 적은 줄 — 다시 고르지 않게 */
  keys: string[]
  /** 줄마다 무엇으로 적었나(받을 돈 · 매출) — 다시 맞출 때 그 돈을 다른 줄이 가져가지 않게 */
  parts: Record<string, string[]>
  records: ClientOpsRecord[]
  received: ReceiveDone | null
  incomes: Income[]
  /** 받음으로 바꾸기 전의 매출 — 되돌리기용 */
  before: Income[]
  expenses: Expense[]
  /** 다른 기기에서 먼저 바뀐 매출 — 화면을 새 값으로 */
  seen: Income[]
  /** 적지 못한 것 — 이름 */
  failed: string[]
  /** 그 사이 이미 적혔거나 지워져 그대로 둔 것 */
  kept: number
}

const nameOf = (row: BankRow) => row.who || row.note || (row.dir === 'in' ? '들어온 돈' : '나간 돈')
const blank = (): BankDone => ({ keys: [], parts: {}, records: [], received: null, incomes: [], before: [], expenses: [], seen: [], failed: [], kept: 0 })

export async function saveIns(workspaceId: string | null, picks: readonly InPick[], onStep?: (n: number) => void): Promise<BankDone> {
  const done = blank()
  const due = picks.filter((p) => p.fees.length > 0)
  const fees = due.flatMap((p) => p.fees.map((f) => ({ clientId: f.clientId, clientName: f.clientName, feeId: f.feeId, amount: f.amount, on: p.row.date, ...(f.part ? { part: true } : {}), ...(p.learn && learnable(p.row) ? { payer: learnable(p.row) } : {}) })))
  if (fees.length > 0) {
    done.received = await receivePayments(workspaceId, fees, onStep)
    done.records = done.received.records
    done.kept += done.received.already + done.received.gone
    done.failed.push(...done.received.failed.map((f) => f.clientName))
    const wrote = new Set(done.received.wrote.map((w) => `${w.clientId}:${w.feeId}`))
    for (const p of due) {
      const parts = p.fees.map((f) => `${f.clientId}:${f.feeId}`).filter((k) => wrote.has(k))
      if (parts.length === 0) continue
      done.keys.push(p.row.key)
      done.parts[p.row.key] = parts
    }
  }
  const rest = picks.filter((p) => p.fees.length === 0)
  if (rest.length === 0) return done
  // 다른 기기에서 먼저 적고 고친 줄을 처음 값으로 덮지 않게 — 저장 직전에 다시 읽는다
  let now: Map<string, Income>
  try {
    now = new Map((await listIncomes(workspaceId)).map((x) => [x.id, x]))
  } catch {
    done.failed.push(...rest.map((p) => nameOf(p.row)))
    return done
  }
  let n = fees.length
  for (const p of rest) {
    try {
      if (p.income) {
        const was = now.get(p.income.id)
        if (!was || was.received) {
          done.kept += 1
          if (was) done.seen.push(was)
        } else {
          done.incomes.push(await saveIncome(workspaceId, { ...was, received: true, date: p.row.date }))
          done.before.push(was)
          done.keys.push(p.row.key)
          done.parts[p.row.key] = [`inc:${was.id}`]
        }
      } else {
        const id = bankId('inc', workspaceId, p.row)
        if (now.has(id)) done.kept += 1
        else done.incomes.push(await saveIncome(workspaceId, { id, date: p.row.date, name: nameOf(p.row), category: p.category, amount: p.row.amount, received: true, clientId: p.clientId, memo: '통장 내역' }))
        done.keys.push(p.row.key)
        done.parts[p.row.key] = [`inc:${id}`]
      }
    } catch {
      done.failed.push(nameOf(p.row))
    }
    onStep?.((n += 1))
  }
  return done
}

export async function saveOuts(workspaceId: string | null, picks: readonly OutPick[], card: boolean, onStep?: (n: number) => void): Promise<BankDone> {
  const done = blank()
  let now: Set<string>
  try {
    now = new Set((await listExpenses(workspaceId)).map((x) => x.id))
  } catch {
    return { ...done, failed: picks.map((p) => nameOf(p.row)) }
  }
  let n = 0
  for (const p of picks) {
    // 영수증은 손으로 적은 비용처럼 — 뒤에 넣는 통장 · 카드 내역이 '이미 적은 돈' 으로 알아본다
    const id = p.as ? bankId('exp', workspaceId, p.row).replace('_bank_', '_receipt_') : bankId('exp', workspaceId, p.row)
    try {
      if (now.has(id)) done.kept += 1
      else
        done.expenses.push(await saveExpense(workspaceId, { id, date: p.row.date, name: nameOf(p.row), category: p.category, amount: p.row.amount, currency: 'KRW', payMethod: p.as ? p.as.payMethod : card || p.row.byCard ? '' : 'transfer', memo: p.as ? p.as.memo : card ? '카드 내역' : p.row.byCard ? '통장 내역 · 카드로 씀' : '통장 내역', clientId: p.as?.clientId ?? '' }))
      done.keys.push(p.row.key)
    } catch {
      done.failed.push(nameOf(p.row))
    }
    onStep?.((n += 1))
  }
  return done
}

export interface BankUndone {
  records: ClientOpsRecord[]
  /** 다시 '받을 돈' 으로 돌린 매출 */
  incomes: Income[]
  removed: { incomes: string[]; expenses: string[] }
  /** 되돌리지 못한 수 */
  failed: number
}

/** 되돌리기 — 이번에 적은 것만. 한 줄이 안 돼도 나머지는 되돌린다 */
export async function undoBank(workspaceId: string | null, d: BankDone): Promise<BankUndone> {
  const out: BankUndone = { records: [], incomes: [], removed: { incomes: [], expenses: [] }, failed: 0 }
  const one = async (work: () => Promise<void>) => {
    try {
      await work()
    } catch {
      out.failed += 1
    }
  }
  const before = new Map(d.before.map((x) => [x.id, x]))
  for (const x of d.incomes)
    await one(async () => {
      const was = before.get(x.id)
      if (was) out.incomes.push(await saveIncome(workspaceId, was))
      else {
        await removeIncome(workspaceId, x.id)
        out.removed.incomes.push(x.id)
      }
    })
  for (const x of d.expenses)
    await one(async () => {
      await removeExpense(workspaceId, x.id)
      out.removed.expenses.push(x.id)
    })
  const got = d.received
  if (got) for (const clientId of new Set(got.wrote.map((w) => w.clientId))) await one(async () => void out.records.push(...(await undoReceive(workspaceId, { wrote: got.wrote.filter((w) => w.clientId === clientId) }))))
  return out
}
