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
 *   - 같은 지원금의 입금을 지원사업 신청 건으로도 적어 두었으면 두 번 세지 않는다 — **그 보고서에 실제로 실린 입금 줄**과 이름이 같을 때만 이쪽을 뺀다
 *     (신청 건에 입금일이 비었거나 다른 기간이면 그 줄은 실리지 않으므로, 이쪽을 빼면 받은 돈이 통째로 사라진다).
 */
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

/** '고용지원금 · 고용장려금' — 어느 지원금인지 적지 않은 이름. 그 회사의 어떤 고용지원금과도 같은 돈일 수 있다 */
const ANY_HIRE = /^(?:20\d{2}년?도?)?(?:고용노동부|고용부)?고용(?:지원금|장려금)(?:신청|입금)?$/
/** 고용노동부 지원금 이름인가 — 정부 지원사업 선정과 섞어 세지 않게 */
export const isHireSubsidy = (name: string): boolean => /고용(?:지원금|장려금|촉진|유지|안정)|일자리도약|계속고용|대체인력|육아휴직|육아기|업무분담|워라밸|유연근무|정규직전환/.test(plain(name))

/** 같은 지원금 이름인가(신청 건에 적은 이름, 받은 지원금 이름) — 한쪽이 다른 쪽을 담고 있으면('2026 청년일자리도약장려금' ⊃ '청년일자리도약장려금') */
export function sameSubsidy(applied: string, b: string): boolean {
  const [x, y] = [plain(applied), plain(b)]
  // 신청 건에 '고용지원금' 이라고만 적었으면 받은 지원금 어느 것이든 그 돈이다(거꾸로 — 이름을 모르는 입금 — 는 다른 지원금일 수 있어 그대로 센다)
  if (ANY_HIRE.test(x) && isHireSubsidy(b)) return true
  return x.length >= 4 && y.length >= 4 && (x.includes(y) || y.includes(x))
}

/** 그 기간에 받은 것 — 지원금마다 한 줄 · paidNames(그 보고서에 이미 입금으로 실린 신청 건)와 겹치는 이름은 뺀다 */
export function subsidyLines(book: SubsidyBook, paidNames: readonly string[], inRange: (day: string) => boolean): { lines: SubsidyLine[]; overlap: string[] } {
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
    if (paidNames.some((n) => sameSubsidy(n, l.name))) overlap.push(l.name)
    else lines.push({ ...l, people: ids.size })
  }
  return { lines, overlap }
}

/** '직원 3명 · 4번 입금' */
export const subsidyNote = (l: Pick<SubsidyLine, 'people' | 'times'>) => `직원 ${l.people}명 · ${l.times}번 입금`

/** 신청 건의 선정 금액보다 덜 받은 지원금 — 종이에는 받은 금액만 실린다 */
export interface SubsidyShort {
  name: string
  selected: number
  received: number
}

const manwon = (n: number) => `${Math.round(n / 10_000).toLocaleString('ko-KR')}만원`

/** 화면에만 — 종이에 넣지 못한 것(없으면 빈 글) */
export function subsidyLeftText(book: SubsidyBook, overlap: readonly string[], short: readonly SubsidyShort[] = []): string {
  const out: string[] = []
  if (book.unclear > 0) out.push(`받은 날이나 금액이 비어 있는 고용지원금 ${book.unclear}건은 넣지 않았어요.`)
  if (overlap.length) out.push(`${overlap.join(' · ')} — 지원사업 신청 건에도 같은 이름의 입금이 있어 그쪽 금액만 넣었어요.`)
  // 남은 금액이 더 들어올지는 모른다 — 종이에 '받을 돈' 으로 쓰지 않고 컨설턴트에게만 알린다
  for (const x of short) out.push(`${x.name} — 선정 ${manwon(x.selected)} 가운데 받은 ${manwon(x.received)}만 넣었어요.`)
  return out.join(' ')
}

/** 직접 만든 지원금 이름까지 — 원본 화면의 표(orig/programs) · 그 앞 방식(programs › custom) */
async function programNames(workspaceId: string | null): Promise<(id: string) => string> {
  const [{ DEFAULT_PROGRAMS }, orig, old] = await Promise.all([
    import('../tools/employment/lib/programs'),
    listRows(workspaceId, 'employment', 'orig'),
    listRows(workspaceId, 'employment', 'programs'),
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
  const want = [...new Set(clientIds)]
  // 주소 길이를 넘지 않게 80곳씩
  const parts: string[][] = []
  for (let i = 0; i < want.length; i += 80) parts.push(want.slice(i, i + 80))
  const rows = (await Promise.all(parts.map((ids) => listRows(workspaceId, 'employment', 'employees', ids)))).flat()
  if (!rows.length) return out
  const nameOf = await programNames(workspaceId)
  for (const id of want) out.set(id, subsidyBookOf(rows, id, nameOf))
  return out
}
