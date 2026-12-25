/**
 * 받은 고용지원금 → 성과 보고서 (D-1008).
 *
 * 고용지원금 모듈에서 [수령 확인] 한 회차(받은 날 · 실제 수령액)는 그 모듈 안에만 있었다 — 고객에게 드리는 성과 보고서의
 * '확보한 자금' 은 지원사업 신청 건만 읽어, 실제로 받게 해 드린 고용지원금이 0원으로 보였다.
 * 여기서는 그 기록을 **읽어서 옮기기만** 한다(새 표 · 새 칸 0 · 회차 · 금액은 모듈이 원본).
 *
 * 지키는 것
 *   - 실제로 받았다고 적은 것만 — 예상액 · 신청 전 · 받은 날이나 금액을 모르는 회차는 넣지 않고 몇 건인지만 화면에 알린다.
 *   - 고객 종이에 직원 이름 · 생년월일 · 메모는 싣지 않는다(지원금 이름 · 직원 수 · 입금 횟수만).
 *   - 직원에게 바로 주는 돈(출산전후휴가 급여 · 육아휴직 급여 …)은 이 모듈의 회차에 없다 — 회사가 받는 지원금만.
 *   - 같은 지원금을 지원사업 신청 건으로도 적어 두었으면 두 번 세지 않는다(신청 건을 남기고 이쪽을 뺀다).
 */
import type { ClientOpsRecord } from '../types/clientOps'
import type { ModuleRow } from './moduleData'
import { listRows } from './moduleData'

/** 받은 회차 하나 */
export interface SubsidyPaid {
  programName: string
  /** 직원 기록의 id — 사람 수를 세는 데만 쓴다(이름은 싣지 않는다) */
  who: string
  /** 받은 날 YYYY-MM-DD */
  date: string
  amount: number
}

export interface SubsidyBook {
  paid: SubsidyPaid[]
  /** 받았다고 적었지만 받은 날이나 금액을 몰라 넣지 못한 회차 */
  unclear: number
}

export interface SubsidyLine {
  name: string
  amount: number
  /** 그 기간의 마지막 입금일 */
  date: string
  people: number
  times: number
}

export const EMPTY_SUBSIDY: SubsidyBook = { paid: [], unclear: 0 }

const DAY = /^\d{4}-\d{2}-\d{2}$/
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** 한 업체의 직원 기록 → 받은 회차 */
export function subsidyBookOf(rows: readonly Pick<ModuleRow, 'id' | 'clientId' | 'data'>[], clientId: string, nameOf: (programId: string) => string): SubsidyBook {
  const paid: SubsidyPaid[] = []
  let unclear = 0
  for (const row of rows) {
    if (row.clientId !== clientId) continue
    const rounds = Array.isArray(row.data?.rounds) ? (row.data.rounds as Record<string, unknown>[]) : []
    for (const r of rounds) {
      if (!r || r.isPaid !== true) continue
      const amount = Number(r.received)
      const date = text(r.paidDate).slice(0, 10)
      if (!(amount > 0) || !DAY.test(date)) {
        unclear++
        continue
      }
      paid.push({ programName: nameOf(text(row.data.programId)) || '고용지원금', who: row.id, date, amount })
    }
  }
  return { paid, unclear }
}

/** 이름 견주기 — 띄어쓰기 · 괄호 · 가운뎃점을 뺀다('육아휴직 지원금(사업주)' = '육아휴직지원금') */
const plain = (s: string) => s.replace(/\([^)]*\)/g, '').replace(/[\s·ㆍ・,]/g, '')

/** 지원사업 신청 건에 같은 이름으로 돈을 적어 둔 지원금인가 */
function inFunding(record: Pick<ClientOpsRecord, 'fundingApplications'>, name: string): boolean {
  const key = plain(name)
  if (key.length < 4) return false
  return record.fundingApplications.some((a) => {
    if (!((a.executedAmount ?? 0) > 0) && !(a.status === 'selected' && (a.approvedAmount ?? 0) > 0)) return false
    const other = plain(a.programName ?? '')
    return other.length >= 4 && (other.includes(key) || key.includes(other))
  })
}

/** 그 기간에 받은 것 — 지원금마다 한 줄 · 신청 건과 겹치는 이름은 뺀다 */
export function subsidyLines(book: SubsidyBook, record: Pick<ClientOpsRecord, 'fundingApplications'>, inRange: (day: string) => boolean): { lines: SubsidyLine[]; overlap: string[] } {
  const by = new Map<string, SubsidyLine & { ids: Set<string> }>()
  for (const p of book.paid) {
    if (!inRange(p.date)) continue
    const cur = by.get(p.programName) ?? { name: p.programName, amount: 0, date: '', people: 0, times: 0, ids: new Set<string>() }
    cur.amount += p.amount
    cur.times += 1
    cur.ids.add(p.who)
    if (p.date > cur.date) cur.date = p.date
    by.set(p.programName, cur)
  }
  const lines: SubsidyLine[] = []
  const overlap: string[] = []
  for (const { ids, ...l } of by.values()) {
    if (inFunding(record, l.name)) overlap.push(l.name)
    else lines.push({ ...l, people: ids.size })
  }
  return { lines, overlap }
}

/** '직원 3명 · 4번 입금' */
export const subsidyNote = (l: Pick<SubsidyLine, 'people' | 'times'>) => `직원 ${l.people}명 · ${l.times}번 입금`

/** 화면에만 — 종이에 넣지 못한 것(없으면 빈 글) */
export function subsidyLeftText(book: SubsidyBook, overlap: readonly string[]): string {
  const out: string[] = []
  if (book.unclear > 0) out.push(`받은 날이나 금액이 비어 있는 고용지원금 ${book.unclear}건은 넣지 않았어요.`)
  if (overlap.length) out.push(`${overlap.join(' · ')} — 지원사업 신청 건에 같은 이름이 있어 그쪽 금액만 넣었어요.`)
  return out.join(' ')
}

/** 직접 만든 지원금 이름까지 — 원본 화면의 표(orig/programs) · 그 앞 방식(programs › custom) */
async function programNames(workspaceId: string | null): Promise<(id: string) => string> {
  const [{ DEFAULT_PROGRAMS }, orig, old] = await Promise.all([
    import('../tools/employment/lib/programs'),
    listRows(workspaceId, 'employment', 'orig').catch(() => []),
    listRows(workspaceId, 'employment', 'programs').catch(() => []),
  ])
  const saved = orig.find((r) => r.data.key === 'programs')?.data.value as Record<string, { name?: unknown }> | undefined
  const custom = new Map<string, string>()
  for (const r of old) {
    const c = r.data.custom as { id?: unknown; name?: unknown } | undefined
    if (c && text(c.id)) custom.set(text(c.id), text(c.name))
  }
  return (id) => text(saved?.[id]?.name) || custom.get(id) || text((DEFAULT_PROGRAMS as Record<string, { name?: string }>)[id]?.name)
}

/** 업체마다 받은 고용지원금 — 직원 기록이 없으면 이름 표를 읽지 않는다. 못 읽으면 그대로 던진다(부르는 쪽이 알린다) */
export async function loadSubsidyBooks(workspaceId: string | null, clientIds: readonly string[]): Promise<Map<string, SubsidyBook>> {
  const out = new Map<string, SubsidyBook>()
  if (!clientIds.length) return out
  const want = new Set(clientIds)
  const rows = (await listRows(workspaceId, 'employment', 'employees')).filter((r) => want.has(r.clientId))
  if (!rows.length) return out
  const nameOf = await programNames(workspaceId)
  for (const id of want) out.set(id, subsidyBookOf(rows, id, nameOf))
  return out
}
