/**
 * D-1019 받을 날이 된 돈을 한 번에 확인 — 통장을 한 번 열어 놓고 여러 업체 입금을 체크로 적는다.
 *
 * 매달 자문료를 받는 곳이 스무 곳이면 예전에는 업체를 스무 번 열어야 했다.
 * 목록은 받을 날이 된(오늘까지) 돈만 — 조건 대기 · 아직 안 온 달 · 날을 안 정한 돈은 없다. 금액은 실제로 받을 금액(수수료 뺀 것이 아니라 적힌 금액).
 * 저장은 업체마다 따로(누른 순간 저장된 기록 위에) — 한 곳이 안 돼도 나머지는 들어가고, 안 된 곳은 이름으로 알린다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { editClient, withFee } from './clientOpsService'
import { feeStateOf, fundingFactsOf } from './feeStatus'
import { daysBetween } from './finance/financeCore'

export interface DuePayment {
  key: string
  clientId: string
  clientName: string
  feeId: string
  label: string
  amount: number
  dueDate: string
  /** 며칠 지났나 — 오늘이면 0 */
  late: number
  monthly: boolean
}

/** 받을 날이 된 돈 — 먼저 받을 날 · 같은 날이면 업체 이름 */
export function duePayments(records: readonly ClientOpsRecord[], today: string): DuePayment[] {
  const out: DuePayment[] = []
  for (const r of records) {
    if (r.archivedAt) continue
    const funding = fundingFactsOf(r.fundingApplications)
    for (const f of r.fees) {
      if (f.receivedAt || !f.amount || !f.dueDate || f.dueDate > today) continue
      const s = feeStateOf(f, today, funding)
      if (s === 'waiting' || s === 'received') continue
      out.push({ key: `${r.id}:${f.id}`, clientId: r.id, clientName: r.companyName, feeId: f.id, label: f.label, amount: f.amount, dueDate: f.dueDate, late: daysBetween(f.dueDate, today), monthly: !!f.monthly })
    }
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.clientName.localeCompare(b.clientName, 'ko'))
}

export interface ReceivePick {
  clientId: string
  clientName: string
  feeId: string
  amount: number
  /** 입금한 날 */
  on: string
}
export interface ReceiveDone {
  records: ClientOpsRecord[]
  /** 이번에 적은 것 — 되돌리기용 */
  wrote: { clientId: string; feeId: string; on: string; activityIds: string[] }[]
  total: number
  /** 그 사이 이미 입금으로 적혀 있던 것(건드리지 않음) */
  already: number
  /** 저장하지 못한 업체 — 이름 · 까닭 */
  failed: { clientName: string; why: string }[]
}

type EditFn = typeof editClient

/** 고른 것을 입금으로 — 업체마다 한 번 저장. 이미 입금인 줄 · 지워진 줄은 그대로 둔다 */
export async function receivePayments(workspaceId: string | null, picks: readonly ReceivePick[], onStep?: (n: number) => void, edit: EditFn = editClient): Promise<ReceiveDone> {
  const done: ReceiveDone = { records: [], wrote: [], total: 0, already: 0, failed: [] }
  const byClient = new Map<string, ReceivePick[]>()
  for (const p of picks) byClient.set(p.clientId, [...(byClient.get(p.clientId) ?? []), p])
  let step = 0
  for (const [clientId, list] of byClient) {
    let wrote: ReceiveDone['wrote'] = []
    let already = 0
    let total = 0
    try {
      const saved = await edit(workspaceId, clientId, (fresh) => {
        wrote = []
        already = 0
        total = 0
        let next = fresh
        for (const p of list) {
          const f = next.fees.find((x) => x.id === p.feeId)
          if (!f) continue
          if (f.receivedAt) {
            already += 1
            continue
          }
          const had = new Set(next.activity.map((a) => a.id))
          next = withFee(next, p.feeId, { receivedAt: p.on })
          wrote.push({ clientId, feeId: p.feeId, on: p.on, activityIds: next.activity.filter((a) => !had.has(a.id)).map((a) => a.id) })
          total += f.amount ?? 0
        }
        return wrote.length > 0 ? next : null
      })
      done.records.push(saved)
      done.wrote.push(...wrote)
      done.already += already
      done.total += total
    } catch (cause) {
      done.failed.push({ clientName: list[0].clientName, why: cause instanceof Error ? cause.message : '저장하지 못했습니다' })
    }
    onStep?.((step += list.length))
  }
  return done
}

/** 되돌리기 — 우리가 적은 날 그대로일 때만 '안 받음' 으로(그 뒤 사람이 고친 날은 둔다) */
export async function undoReceive(workspaceId: string | null, d: Pick<ReceiveDone, 'wrote'>, edit: EditFn = editClient): Promise<ClientOpsRecord[]> {
  const out: ClientOpsRecord[] = []
  for (const clientId of new Set(d.wrote.map((w) => w.clientId))) {
    const mine = d.wrote.filter((w) => w.clientId === clientId)
    out.push(
      await edit(workspaceId, clientId, (fresh) => {
        const back = mine.filter((w) => fresh.fees.some((f) => f.id === w.feeId && f.receivedAt === w.on))
        if (back.length === 0) return null
        const ids = new Set(back.map((w) => w.feeId))
        const acts = new Set(back.flatMap((w) => w.activityIds))
        return { ...fresh, fees: fresh.fees.map((f) => (ids.has(f.id) ? { ...f, receivedAt: null } : f)), activity: fresh.activity.filter((a) => !acts.has(a.id)) }
      }),
    )
  }
  return out
}
