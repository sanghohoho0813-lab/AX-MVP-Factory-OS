/**
 * D-1104 해마다의 결산 숫자 — 새 재무제표가 오면 지난해와 견준다.
 *
 * 회사 정보의 매출 · 이익 · 자산 · 부채는 '가장 최근 한 해' 만 남아, 새 결산이 들어오는 순간 지난해 숫자가 사라졌다.
 * 여기서는 해마다 한 줄을 남긴다 — 직접 만든 칸 '결산 2026년' 하나에 글로(새 표 · 새 칸 0):
 *   '매출 52억 3,400만원 · 영업이익 3억원 · 순이익 2억 1,000만원 · 자산 40억원 · 부채 25억원 — 재무제표'
 * 읽는 곳은 finYearsOf 하나 — 이 줄 + 붙어 있는 크레탑 결과의 해마다 숫자 + 회사 정보의 지금 값(그 해).
 * 숫자는 서류에 적힌 그대로다. 못 읽은 것은 비워 둔다(짐작하지 않는다). 가결산 · 반년 치는 한 해로 쓰지 않는다.
 */
import type { ClientOpsRecord, DocumentKey } from '../types/clientOps'
import { formatWon, parseWonInput, readFact, usableFactValue, wonOf } from './customerFacts'
import { withCustomField } from './clientOpsService'
import { FIN_LABEL_RE, finLabel } from './finLight'
import { settleMonthOf } from './fiscalMonth'
import { parseFinancialStatements, type FinStatementValues } from './finStatementParser'
import { looksLikeFinancialStatementText } from './docFacts'
import { looksLikeIncomeCert, readIncomeCert } from './incomeDoc'
import { looksLikeVatCert, readVatCert } from './vatDoc'

export type FinKey = 'revenue' | 'costOfSales' | 'sga' | 'operatingProfit' | 'interest' | 'netIncome' | 'totalAssets' | 'totalLiabilities' | 'loanBalance' | 'retainedEarnings'

/** 줄에 적는 차례 · 이름 */
export const FIN_FIELDS: readonly (readonly [FinKey, string])[] = [
  ['revenue', '매출'],
  ['costOfSales', '매출원가'],
  ['sga', '판매관리비'],
  ['operatingProfit', '영업이익'],
  ['interest', '이자비용'],
  ['netIncome', '순이익'],
  ['totalAssets', '자산'],
  ['totalLiabilities', '부채'],
  ['loanBalance', '가지급금'],
  ['retainedEarnings', '미처분이익잉여금'],
]

export type FinValues = Partial<Record<FinKey, number>>

export interface FinYear {
  /** 결산이 끝난 해 */
  year: number
  values: FinValues
  /** 어디서 온 숫자인가 — '재무제표' · '크레탑' */
  source: string
  /** 첫해 · 사업연도를 바꾼 해처럼 열두 달이 아닌 해 */
  months?: number
  /** 이 숫자가 나온 파일 이름(서류에서 읽을 때만) */
  files?: string[]
  /** 크레탑이 셈해 둔 이자보상배율(이자비용 칸이 없을 때) */
  coverage?: number
}

/** 같은 해 숫자가 둘이면 높은 쪽 — 그해 재무제표 > 다음 해 재무제표의 전기 칸 > 크레탑 · 소득금액증명 > 부가세 증명 */
const RANK: Readonly<Record<string, number>> = { 재무제표: 5, 세무조정계산서: 5, '다음 해 재무제표': 4, 크레탑: 3, 소득금액증명: 3, '부가세 증명': 1 }
const rankOf = (source: string): number => RANK[source] ?? 4


/** 한 해 → 한 줄 */
export function finLine(v: FinValues, source: string, months?: number): string {
  const parts = FIN_FIELDS.flatMap(([k, name]) => (typeof v[k] === 'number' ? [`${name} ${formatWon(v[k])}`] : []))
  return parts.length ? `${parts.join(' · ')} — ${source}${months ? `(${months}개월)` : ''}` : ''
}

/** 올린 뒤 요약에 보일 짧은 글 — '매출 52억 3,400만원 · 매출원가 38억 2,000만원 외 8가지' */
export function shortFin(line: string): string {
  const parts = line.slice(0, line.lastIndexOf(' — ') < 0 ? undefined : line.lastIndexOf(' — ')).split(' · ')
  return parts.length > 3 ? `${parts.slice(0, 2).join(' · ')} 외 ${parts.length - 2}가지` : parts.join(' · ')
}

/** 한 줄 → 한 해(사람이 고친 글도 — 못 읽은 마디는 버린다) */
export function readFinLine(text: string): { values: FinValues; source: string; months?: number } {
  const at = text.lastIndexOf(' — ')
  const tail = at >= 0 ? text.slice(at + 3).trim() : ''
  const short = /^(.*?)\s*\((\d{1,2})\s*개월\)$/.exec(tail)
  const values: FinValues = {}
  for (const piece of (at >= 0 ? text.slice(0, at) : text).split(/\s*[·/\n]\s*|,\s+(?=\D)/)) {
    const m = /^(\D+?)\s*([-△]?\s*[\d].*)$/.exec(piece.trim())
    if (!m) continue
    const name = m[1].replace(/\s/g, '')
    const key = FIN_FIELDS.find(([, n]) => n === name)?.[0] ?? (name === '매출액' ? 'revenue' : name === '당기순이익' ? 'netIncome' : name === '자산총계' ? 'totalAssets' : name === '부채총계' ? 'totalLiabilities' : undefined)
    const won = parseWonInput(m[2].replace(/^△\s*/, '-').replace(/^-\s+/, '-'))
    if (key && won !== null) values[key] = won
  }
  return { values, source: short ? short[1] : tail, ...(short && Number(short[2]) < 12 ? { months: Number(short[2]) } : {}) }
}

const hasBody = (v: FinValues): boolean => typeof v.revenue === 'number' || typeof v.netIncome === 'number' || typeof v.totalAssets === 'number'

/* ── 서류에서 ── */

const FS_KEYS: readonly (keyof FinStatementValues & FinKey)[] = ['revenue', 'costOfSales', 'sga', 'operatingProfit', 'interest', 'netIncome', 'totalAssets', 'totalLiabilities', 'loanBalance', 'retainedEarnings']
/** 셈이 맞은 것으로 확인되는 칸 — 스캔 글자는 이것만 쓴다 */
const PROOF: Partial<Record<FinKey, string>> = { revenue: 'revenue', costOfSales: 'revenue', sga: 'operatingProfit', operatingProfit: 'operatingProfit', netIncome: 'netIncome', totalAssets: 'totalAssets', totalLiabilities: 'totalLiabilities' }

const INTERIM = /(?:^|[^가-힣])가\s*결\s*산/
const monthOf = (d: string): number => Number(d.slice(5, 7))

/** 설립한 해의 결산이 몇 달 치인가 — 열두 달이면 undefined. 결산월을 모르면 12월로 본다 */
export function firstYearMonths(founded: string, year: number, settle: number): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(founded)) return undefined
  const end = year * 12 + settle
  const start = Number(founded.slice(0, 4)) * 12 + monthOf(founded)
  const months = end - start + 1
  return months >= 1 && months < 12 ? months : undefined
}

export interface FinDocLike {
  key: DocumentKey
  text: string
  fileName: string
  method?: string
}

/** 재무제표가 든 서류면 그 부분의 글(세무조정계산서 묶음은 표준재무제표부터) — 아니면 '' */
function statementPart(d: Pick<FinDocLike, 'key' | 'text'>): { text: string; isReturn: boolean } {
  // 세무조정계산서 묶음은 표준재무제표가 시작되는 곳부터(앞쪽 명세서의 '매출액' 은 아니다)
  const isReturn = d.key !== 'financialStatements' && /세\s*무\s*조\s*정\s*계\s*산\s*서|과\s*세\s*표\s*준\s*(?:및|신\s*고)/.test(d.text.slice(0, 4000))
  const at = isReturn ? d.text.search(/표\s*준\s*(?:재\s*무\s*상\s*태\s*표|대\s*차\s*대\s*조\s*표|손\s*익\s*계\s*산\s*서)/) : 0
  const ok = at >= 0 && (isReturn || d.key === 'financialStatements' || looksLikeFinancialStatementText(d.text))
  return { text: ok ? d.text.slice(at) : '', isReturn }
}

/** 한 해 결산이 아닌 재무제표 — 가결산 · 반년 치('2026년 6월까지의 숫자' · upTo '2026-06'). 한 해 결산이거나 설립한 해면 text '' */
export function interimOf(d: Pick<FinDocLike, 'key' | 'text' | 'fileName'>, ctx: { founded: string; settle: number | null }): { text: string; upTo: string } {
  const part = statementPart(d).text
  if (!part) return { text: '', upTo: '' }
  const [f] = parseFinancialStatements(part)
  const upTo = f?.endsOn?.slice(0, 7) ?? ''
  if (INTERIM.test(`${d.fileName} ${part.slice(0, 1500)}`)) return { text: '가결산', upTo }
  return f && notFullYear(f, ctx) && f.endsOn ? { text: `${Number(f.endsOn.slice(0, 4))}년 ${monthOf(f.endsOn)}월까지의 숫자`, upTo } : { text: '', upTo: '' }
}

/**
 * 열두 달이 아닌 것은 첫해일 때만 한 해로 본다 — 첫해는 '제1(당)기' 이거나 설립한 해이고, 결산하는 달에 끝난 것(첫해의 6월까지 숫자는 아니다).
 * 설립일만 보지 않는다 — 사업자등록증과 같이 올린 첫날이거나, 개인에서 법인으로 바꾼 회사는 설립일 칸이 비었거나 옛 개업일이다.
 * 기간을 못 읽었으면 끝나는 달이 결산월과 같은지로.
 */
function notFullYear(f: FinStatementValues, ctx: { founded: string; settle: number | null }): boolean {
  const first = f.term === 1 || firstYearMonths(ctx.founded, Number(f.year) || 0, ctx.settle ?? 12) !== undefined
  if (f.months !== undefined) return f.months < 12 && !(first && !!f.endsOn && monthOf(f.endsOn) === (ctx.settle ?? 12))
  // 결산월을 모르면 12월 · 3월(3월 결산 법인)은 한 해 결산으로 본다
  return !!f.endsOn && (ctx.settle ? monthOf(f.endsOn) !== ctx.settle : ![12, 3].includes(monthOf(f.endsOn)))
}

/** 서류 한 장에서 읽은 해마다 숫자 */
export function finRowsOfDoc(d: FinDocLike, ctx: { founded: string; settle: number | null }): FinYear[] {
  const scanned = d.method === 'ocr'
  if (looksLikeIncomeCert(d.text, d.fileName)) {
    const inc = readIncomeCert(d.text)
    return inc?.sure ? inc.years.map((y) => ({ year: y.year, values: { revenue: y.revenue, netIncome: y.income }, source: '소득금액증명', files: [d.fileName] })) : []
  }
  if (looksLikeVatCert(d.text, d.fileName)) {
    const vat = scanned ? null : readVatCert(d.text)
    return (vat?.years ?? []).filter((y) => y.full && !y.overlap && y.total > 0).map((y) => ({ year: y.year, values: { revenue: y.total }, source: '부가세 증명', files: [d.fileName] }))
  }
  const { text: part, isReturn } = statementPart(d)
  // 가결산은 아직 바뀌는 숫자다
  if (!part || INTERIM.test(`${d.fileName} ${part.slice(0, 1500)}`)) return []
  const source = isReturn ? '세무조정계산서' : '재무제표'
  const out: FinYear[] = []
  for (const f of parseFinancialStatements(part)) {
    const year = Number(f.year) || 0
    if (!year) continue
    if (notFullYear(f, ctx)) continue
    const proved = new Set(f.verified ?? [])
    const ok = (k: FinKey, prev: boolean) => !scanned || (PROOF[k] !== undefined && proved.has(`${PROOF[k]}${prev ? 'Prev' : ''}`))
    const pick = (prev: boolean): FinValues =>
      Object.fromEntries(FS_KEYS.flatMap((k) => {
        const v = f[(prev ? `${k}Prev` : k) as keyof FinStatementValues]
        return typeof v === 'number' && ok(k, prev) ? [[k, v]] : []
      }))
    const cur = pick(false)
    const shortOf = (n: number | undefined) => (n !== undefined && n < 12 ? { months: n } : {})
    if (hasBody(cur)) out.push({ year, values: cur, source, files: [d.fileName], ...shortOf(f.months) })
    const before = pick(true)
    if (hasBody(before)) out.push({ year: year - 1, values: before, source: '다음 해 재무제표', files: [d.fileName], ...shortOf(f.monthsPrev) })
  }
  return out
}

/** 같은 해 둘을 합친다 — 높은 쪽 숫자가 먼저, 빈 칸만 낮은 쪽으로 */
function joined(a: FinYear | undefined, b: FinYear): FinYear {
  if (!a) return b
  const bWins = rankOf(b.source) >= rankOf(a.source)
  const [hi, lo] = bWins ? [b, a] : [a, b]
  const files = [...new Set([...(hi.files ?? []), ...(lo.files ?? [])])]
  return { ...lo, ...hi, values: { ...lo.values, ...hi.values }, source: hi.source, ...(files.length ? { files } : {}), ...(hi.coverage === undefined && lo.coverage !== undefined ? { coverage: lo.coverage } : {}) }
}

const lineOf = (record: Pick<ClientOpsRecord, 'customFields'>, year: number) => record.customFields.find((f) => FIN_LABEL_RE.exec(f.label.trim())?.[1] === String(year))

/** 읽은 해마다 숫자를 업체 기록에 — 바뀐 줄만 돌려준다(없으면 그 기록 그대로). 사람이 고친 줄은 그 글을 덮지 않고 빈 칸만 채운다 */
export function withFinRows(record: ClientOpsRecord, rows: readonly FinYear[]): { record: ClientOpsRecord; put: { year: number; text: string }[] } {
  let rec = record
  const put: { year: number; text: string }[] = []
  const byYear = new Map<number, FinYear>()
  for (const r of rows) byYear.set(r.year, joined(byYear.get(r.year), r))
  for (const r of [...byYear.values()].sort((a, b) => b.year - a.year)) {
    const cur = lineOf(rec, r.year)
    const old = cur ? readFinLine(cur.value) : null
    const mine = !cur || cur.auto === cur.value
    const next: FinYear = !old
      ? r
      : mine
        ? joined({ year: r.year, ...old, source: old.source || '재무제표', files: cur?.autoFrom ?? [] }, r)
        : { ...r, values: { ...r.values, ...old.values }, source: old.source || '직접 적음', files: [] }
    const text = finLine(next.values, next.source, next.months)
    if (!text || (text === cur?.value && (!mine || (next.files ?? []).every((f) => cur?.autoFrom?.includes(f))))) continue
    rec = withCustomField(rec, { ...(cur ? { id: cur.id } : { newId: `fin-${r.year}` }), group: cur?.group ?? 'identity', label: finLabel(r.year), value: text, ...(mine ? { auto: text, autoFrom: next.files ?? [] } : {}) })
    if (text !== cur?.value) put.push({ year: r.year, text })
  }
  return { record: rec, put }
}

/* ── 읽기 ── */

/** 크레탑 결과에 남은 해마다 숫자(최근 결과 하나) — 값 · 해의 수가 맞고 단위를 아는 칸만 */
const UNIT: Readonly<Record<string, number>> = { 원: 1, 천원: 1e3, 천: 1e3, 만원: 1e4, 만: 1e4, 백만원: 1e6, 백만: 1e6, 억원: 1e8, 억: 1e8 }
function cretopYears(record: Pick<ClientOpsRecord, 'toolResults'>): FinYear[] {
  const data = record.toolResults.find((t) => t.toolKey === 'cretop')?.data as { corePreview?: Record<string, unknown> } | null | undefined
  const cp = data?.corePreview
  if (!cp || typeof cp !== 'object') return []
  const by = new Map<number, FinYear>()
  const at = (y: number) => by.get(y) ?? by.set(y, { year: y, values: {}, source: '크레탑' }).get(y)!
  const series = (key: string, use: (y: FinYear, v: number) => void, mult?: number) => {
    const c = cp[key] as { series?: unknown; years?: unknown; unit?: unknown; absent?: unknown; needsCheck?: unknown } | null | undefined
    if (!c || c.absent || c.needsCheck === true || !Array.isArray(c.series) || !Array.isArray(c.years) || c.series.length !== c.years.length) return
    const m = mult ?? UNIT[String(c.unit ?? '').trim()]
    if (!m) return
    c.years.forEach((y, i) => {
      const v = (c.series as unknown[])[i]
      if (/^20\d{2}$/.test(String(y)) && typeof v === 'number' && Number.isFinite(v)) use(at(Number(y)), v * m)
    })
  }
  for (const k of ['revenue', 'operatingProfit', 'netIncome', 'totalAssets', 'totalLiabilities', 'retainedEarnings'] as const) series(k, (y, v) => { y.values[k] = Math.round(v) })
  series('interestCoverageRatio', (y, v) => { y.coverage = v }, 1)
  return [...by.values()].filter((y) => hasBody(y.values))
}

const FACT_SOURCE_NAME: Readonly<Record<string, string>> = { financialStatements: '재무제표', taxReturn: '세무조정계산서', incomeCertificate: '소득금액증명', vatCertificate: '부가세 증명', cretop: '크레탑' }

/** 이 업체의 해마다 결산 — 새 해부터. 같은 해 숫자는 높은 쪽(그해 재무제표)으로 합친다 */
export function finYearsOf(record: ClientOpsRecord): FinYear[] {
  const by = new Map<number, FinYear>()
  const add = (y: FinYear) => by.set(y.year, joined(by.get(y.year), y))
  for (const y of cretopYears(record)) add(y)
  for (const f of record.customFields) {
    const year = Number(FIN_LABEL_RE.exec(f.label.trim())?.[1] ?? 0)
    if (!year) continue
    const r = readFinLine(f.value)
    if (hasBody(r.values)) add({ year, values: r.values, source: r.source || '직접 적음', ...(r.months ? { months: r.months } : {}) })
  }
  // 회사 정보에 적힌 지금 값 — 그 해 칸이 비어 있을 때만 채운다. 상담에서 들은 숫자('작년 50억쯤')는 결산이 아니다 —
  // 서류 숫자를 밀어내면 '재무제표에 적힌 그대로' 라는 종이에 어림한 숫자가 실린다
  for (const k of ['revenue', 'operatingProfit', 'netIncome', 'totalAssets', 'totalLiabilities'] as const) {
    const f = readFact(record, k)
    const year = Number(/^(20\d{2})(?:-12(?:-31)?)?$/.exec(f?.asOf ?? '')?.[1] ?? 0)
    // 반년 치를 '맞아요' 한 값('2026-06')은 한 해가 아니다 — 위 정규식에서 걸린다. 가결산의 12월('2026-12')도 결산 서류에서 온 것이면 뺀다
    const draft = /^\d{4}-\d{2}$/.test(f?.asOf ?? '') && (f?.source === 'financialStatements' || f?.source === 'taxReturn')
    const won = f && !draft && f.source !== 'meeting' && f.status !== 'missing' && f.status !== 'estimated' ? wonOf(f.value) : null
    if (!year || won === null || !f) continue
    const cur = by.get(year)
    if (!cur) by.set(year, { year, values: { [k]: won }, source: FACT_SOURCE_NAME[f.source ?? ''] ?? '직접 적음' })
    else if (cur.values[k] === undefined) cur.values = { ...cur.values, [k]: won }
  }
  const founded = usableFactValue(record, 'establishedAt')
  const settle = settleMonthOf(record) ?? 12
  return [...by.values()]
    .filter((y) => hasBody(y.values))
    .map((y) => {
      const months = y.months ?? firstYearMonths(founded, y.year, settle)
      return months ? { ...y, months } : y
    })
    .sort((a, b) => b.year - a.year)
}

/** 이 해의 결산이 아직 이야깃거리인가 — 지난해 · 올해에 끝난 결산(4월까지는 그 앞 해도) */
export const finIsRecent = (year: number, today: string): boolean => year >= Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) <= 4 ? 2 : 1)

/** 자본 — 자산에서 부채를 뺀 것 */
export const equityOf = (v: FinValues): number | null => (v.totalAssets !== undefined && v.totalLiabilities !== undefined ? v.totalAssets - v.totalLiabilities : null)

/** 이자보상배율 — 영업이익 ÷ 이자비용. 이자가 없으면 null(영업손실이면 0 — 공고가 그렇게 본다) */
export function coverageOf(y: FinYear): number | null {
  const op = y.values.operatingProfit
  if (op !== undefined && op < 0) return 0
  const i = y.values.interest
  if (op !== undefined && i !== undefined) return i > 0 ? op / i : null
  return y.coverage ?? null
}

export interface FinSignals {
  /** 최근 두 해 모두 순손실 · 한 해라도 이익이면 false · 모르면 null */
  lossTwoYears: boolean | null
  /** 최근 세 해 모두 이자보상배율 1 미만 · 한 해라도 1 이상이면 false · 모르면 null */
  lowCoverage3y: boolean | null
}

/** 잇달은 두 해 · 세 해를 모두 아는 만큼만 — 정책자금 '한계기업' 기준이 읽는다 */
export function finSignals(years: readonly FinYear[]): FinSignals {
  const last = years[0]?.year ?? 0
  const at = (n: number) => years.find((y) => y.year === last - n)
  const loss = [0, 1].map((n) => at(n)?.values.netIncome).map((v) => (v === undefined ? null : v < 0))
  const low = [0, 1, 2].map((n) => at(n)).map((y) => {
    if (!y) return null
    const c = coverageOf(y)
    // 이자비용 칸이 0 · 이자 없이 이익이면 1 미만이 아니다
    if (c === null) return y.values.operatingProfit !== undefined && y.values.operatingProfit >= 0 && y.values.interest === 0 ? false : null
    return c < 1
  })
  const every = (list: (boolean | null)[]) => (list.some((v) => v === false) ? false : list.every((v) => v === true) ? true : null)
  return { lossTwoYears: every(loss), lowCoverage3y: every(low) }
}
