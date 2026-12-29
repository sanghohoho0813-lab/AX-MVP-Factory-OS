/**
 * D-1019 받을 날이 된 돈을 한 번에 확인 — 통장을 한 번 열어 놓고 여러 업체 입금을 체크로 적는다.
 *
 * 매달 자문료를 받는 곳이 스무 곳이면 예전에는 업체를 스무 번 열어야 했다.
 * 목록은 받을 날이 된(오늘까지) 돈만 — 조건 대기 · 아직 안 온 달 · 날을 안 정한 돈은 없다. 금액은 실제로 받을 금액(수수료 뺀 것이 아니라 적힌 금액).
 * 저장은 업체마다 따로(누른 순간 저장된 기록 위에) — 한 곳이 안 돼도 나머지는 들어가고, 안 된 곳은 이름으로 알린다.
 */
import type { ClientOpsRecord, FeeItem } from '../types/clientOps'
import { payerNote, withoutPayer } from './payerNote'
import { editClient, withFee } from './clientOpsService'
import { feeStateOf, fundingFactsOf } from './feeStatus'
import { undoPartialFee, withPartialFee } from './partialFee'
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
  /** D-1020 통장에 적힌 이름 — 업체 이름과 달라 사람이 맞다고 한 것만(다음부터 알아보게 그 돈의 메모에) */
  payer?: string
  /** D-1039 받을 돈의 일부 — amount 만큼만 받은 것으로, 나머지는 받을 돈으로 남긴다 */
  part?: boolean
}
export interface ReceiveDone {
  records: ClientOpsRecord[]
  /** 이번에 적은 것 — 되돌리기용 */
  wrote: { clientId: string; feeId: string; on: string; activityIds: string[]; /** 메모에 새로 남긴 통장 이름 */ payer?: string; /** 일부만 받아 나눈 줄 — 되돌릴 때 한 줄로 */ split?: { before: FeeItem; restId: string } }[]
  total: number
  /** 그 사이 이미 입금으로 적혀 있던 것(건드리지 않음) */
  already: number
  /** 그 사이 지워진 것 */
  gone: number
  /** 저장하지 못한 업체 — 이름 · 까닭 */
  failed: { clientName: string; why: string }[]
}

type EditFn = typeof editClient

/** 고른 것을 입금으로 — 업체마다 한 번 저장. 이미 입금인 줄 · 지워진 줄은 그대로 둔다 */
export async function receivePayments(workspaceId: string | null, picks: readonly ReceivePick[], onStep?: (n: number) => void, edit: EditFn = editClient): Promise<ReceiveDone> {
  const done: ReceiveDone = { records: [], wrote: [], total: 0, already: 0, gone: 0, failed: [] }
  const byClient = new Map<string, ReceivePick[]>()
  for (const p of picks) byClient.set(p.clientId, [...(byClient.get(p.clientId) ?? []), p])
  let step = 0
  for (const [clientId, list] of byClient) {
    let wrote: ReceiveDone['wrote'] = []
    let already = 0
    let gone = 0
    let total = 0
    try {
      const saved = await edit(workspaceId, clientId, (fresh) => {
        wrote = []
        already = 0
        gone = 0
        total = 0
        let next = fresh
        for (const p of list) {
          const f = next.fees.find((x) => x.id === p.feeId)
          if (!f) {
            gone += 1
            continue
          }
          if (f.receivedAt) {
            already += 1
            continue
          }
          const had = new Set(next.activity.map((a) => a.id))
          const note = p.payer ? payerNote(f.note ?? '', p.payer) : f.note
          // 고른 뒤 다른 기기에서 금액이 바뀌었으면 나누지 않는다 — 지워진 것과 같이 그대로 둔다
          const split = p.part ? withPartialFee(next, p.feeId, p.amount, p.on) : null
          if (p.part && !split) {
            gone += 1
            continue
          }
          next = withFee(split?.record ?? next, p.feeId, { receivedAt: p.on, ...(note !== f.note ? { note } : {}) })
          wrote.push({ clientId, feeId: p.feeId, on: p.on, activityIds: next.activity.filter((a) => !had.has(a.id)).map((a) => a.id), ...(note !== f.note && p.payer ? { payer: p.payer } : {}), ...(split ? { split: { before: f, restId: split.restId } } : {}) })
          total += p.part ? p.amount : (f.amount ?? 0)
        }
        return wrote.length > 0 ? next : null
      })
      done.records.push(saved)
      done.wrote.push(...wrote)
      done.already += already
      done.gone += gone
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
        // 메모에서는 우리가 붙인 통장 이름만 뺀다 — 그 사이 고친 글은 남긴다
        const names = new Map(back.flatMap((w) => (w.payer ? [[w.feeId, w.payer] as const] : [])))
        const acts = new Set(back.flatMap((w) => w.activityIds))
        // 일부만 받아 나눈 줄은 한 줄로 합친다 — 그 사이 나머지를 받았거나 고쳤으면 나눈 채로 '안 받음' 만
        const joined = back.reduce((r, w) => (w.split ? (undoPartialFee(r, w.split.before, w.split.restId) ?? r) : r), fresh)
        return { ...joined, fees: joined.fees.map((f) => (ids.has(f.id) ? { ...f, receivedAt: null, ...(names.has(f.id) ? { note: withoutPayer(f.note ?? '', names.get(f.id)) } : {}) } : f)), activity: joined.activity.filter((a) => !acts.has(a.id)) }
      }),
    )
  }
  return out
}
