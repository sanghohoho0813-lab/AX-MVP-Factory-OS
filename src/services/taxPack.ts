/**
 * D-1046 세무사에게 보낼 자료 — 부가세 · 종합소득세 신고 앞에 매출 · 비용 · 영업자 수수료를 엑셀 하나로.
 *
 * 컨설턴트는 신고 때마다 여섯 달 치를 달마다 내려받아 붙이고, 세금계산서 없이 받은 돈 · 아직 못 받은 돈을 따로 떠올려야 했다.
 *  - 새 장부를 만들지 않는다 — 매출은 수금 탭 · 직접 적은 매출, 비용은 매출 · 비용 화면의 줄(costInMonth) 그대로 모은다.
 *  - **세금을 계산하지 않는다**(얼마를 내는지 · 공제가 되는지는 세무사가 본다). 부가세를 나눠 보이는 것은 사람이 별도 · 포함을 고른 돈만.
 *  - 받은 날과 계산서를 발행한 날을 같이 적는다 — 어느 신고에 넣을지는 세무사가 정한다. 일을 마쳤는데 못 받은 돈은 따로 한 장.
 *  - 내부 글(업체 메모 · 판정)은 싣지 않는다. 비용에 적은 메모는 내가 쓴 것이라 싣는다.
 *  - 보내는 것은 사람이다 — [보냈어요] 를 눌러야 보낸 것으로 적는다.
 * 규칙 계산이다(AI 아님).
 *
 * 근거(2026-12-30 확인) — 국세청 '부가가치세 · 신고납부기한': 1기 확정(1.1~6.30) 7.25 · 2기 확정(7.1~12.31) 다음 해 1.25
 *  https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2273&cntntsId=7693
 */
import { refundsOf } from './feeRefund'
import { closed, invoiceSplit } from './taxInvoice'
import { bareFeeLabel } from './feeParts'
import { feeStateOf, fundingFactsOf } from './feeStatus'
import { COST_CATEGORY_LABEL, INCOME_CATEGORY_LABEL, PAY_METHOD_LABEL, addMonths, costInMonth, type CostLine, type Expense, type FinanceSettings, type Income, type PayMethod, type Subscription } from './finance/financeCore'
import type { ClientOpsRecord } from '../types/clientOps'
import type { XCell, XSheet } from '../lib/xlsxWrite'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
const lastDay = (ym: string) => `${ym}-${String(new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate()).padStart(2, '0')}`
export const taxMd = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/* ------------------------------------------------------------------ */
/* 어느 기간                                                             */
/* ------------------------------------------------------------------ */

export interface TaxTerm {
  /** '2026-h2' · '2026-q4' · '2026-year' — 보냈다고 적는 열쇠 */
  id: string
  /** '2026년 2기(7~12월)' */
  label: string
  from: string
  to: string
  /** 부가세 확정신고 기한(반기만) — 없으면 '' */
  due: string
}

/** 과세기간이 끝난 뒤 25일 — 쉬는 날이면 다음 영업일(세금계산서 기한과 같은 달력) */
function vatDue(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month - 1, 25))
  while (closed(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

const half = (y: number, n: 1 | 2): TaxTerm =>
  n === 1
    ? { id: `${y}-h1`, label: `${y}년 1기(1~6월)`, from: `${y}-01-01`, to: `${y}-06-30`, due: vatDue(y, 7) }
    : { id: `${y}-h2`, label: `${y}년 2기(7~12월)`, from: `${y}-07-01`, to: `${y}-12-31`, due: vatDue(y + 1, 1) }
const quarter = (y: number, q: number): TaxTerm => {
  const from = `${y}-${String(q * 3 - 2).padStart(2, '0')}-01`
  return { id: `${y}-q${q}`, label: `${y}년 ${q}분기(${q * 3 - 2}~${q * 3}월)`, from, to: lastDay(`${y}-${String(q * 3).padStart(2, '0')}`), due: '' }
}
const year = (y: number): TaxTerm => ({ id: `${y}-year`, label: `${y}년 한 해`, from: `${y}-01-01`, to: `${y}-12-31`, due: '' })

/** 고를 수 있는 기간 — 맨 앞이 지금 챙길 것(신고 기한이 아직 안 지난 지난 반기, 없으면 이번 반기) */
export function taxTerms(today: string): TaxTerm[] {
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7))
  const first = m <= 6
  const past = first ? half(y - 1, 2) : half(y, 1)
  const cur = first ? half(y, 1) : half(y, 2)
  const q = Math.ceil(m / 3)
  const lastQ = q === 1 ? quarter(y - 1, 4) : quarter(y, q - 1)
  // 한 해 — 5월(종합소득세)까지는 작년, 12월은 올해
  const whole = m === 12 ? year(y) : year(y - 1)
  return today <= past.due ? [past, lastQ, whole, cur] : [cur, past, lastQ, whole]
}
export const termById = (id: string, today: string): TaxTerm | undefined => taxTerms(today).find((t) => t.id === id)

/** 오늘 챙길 신고 — 과세기간이 끝난 다음 날부터 신고 기한까지만 */
export function taxTermDue(today: string): TaxTerm | null {
  const t = taxTerms(today)[0]
  return t.due && today > t.to && today <= t.due ? t : null
}

/* ------------------------------------------------------------------ */
/* 모으기                                                                */
/* ------------------------------------------------------------------ */

export interface TaxInput {
  records: readonly ClientOpsRecord[]
  subscriptions: readonly Subscription[]
  expenses: readonly Expense[]
  incomes: readonly Income[]
  settings: FinanceSettings
}

export interface SaleRow {
  /** 받은 날('' = 아직) */
  paidOn: string
  /** 계산서 발행한 날('' = 표시 없음 · 'none' = 발행 안 하는 돈) */
  invoiceOn: string
  client: string
  bizNo: string
  what: string
  kind: string
  amount: number
  vat: 'excl' | 'incl' | ''
  /** D-1050 고객에게 돌려준 돈 — 금액이 음수다 */
  refund?: true
}
export interface OwedRow {
  due: string
  client: string
  bizNo: string
  what: string
  amount: number
}
export interface AgentRow {
  on: string
  name: string
  amount: number
  client: string
  what: string
}
export interface TaxPack {
  term: TaxTerm
  /** 아직 끝나지 않은 기간이면 오늘까지 */
  until: string
  sales: SaleRow[]
  owed: OwedRow[]
  costs: CostLine[]
  agents: AgentRow[]
}

export function buildTaxPack(input: TaxInput, term: TaxTerm, today: string): TaxPack {
  const until = term.to < today ? term.to : today
  const inTerm = (d: string | null | undefined): d is string => !!d && DAY.test(d) && d >= term.from && d <= until
  const sales: SaleRow[] = []
  const owed: OwedRow[] = []
  const agents: AgentRow[] = []
  const name = (r: ClientOpsRecord) => r.companyName || '(이름 없음)'
  for (const r of input.records) {
    const funding = fundingFactsOf(r.fundingApplications)
    for (const f of r.fees ?? []) {
      if (f.agentFee && f.agentFee > 0 && inTerm(f.agentPaidAt)) agents.push({ on: f.agentPaidAt, name: f.agentName || '영업자', amount: f.agentFee, client: name(r), what: bareFeeLabel(f.label) || '대금' })
      if (!f.amount || f.amount <= 0) continue
      const what = bareFeeLabel(f.label) || '대금'
      const bizNo = r.businessNumber ?? ''
      // D-1050 이 기간에 돌려준 돈 — 받은 기간의 줄은 그대로 두고 돌려준 기간에서 뺀다
      for (const x of refundsOf(f)) {
        if (inTerm(x.on)) sales.push({ paidOn: x.on, invoiceOn: x.invoiceAt ?? '', client: name(r), bizNo, what: `${what} 돌려줌`, kind: '환불', amount: -x.amount, vat: f.invoiceVat ?? input.settings.invoice?.vat ?? '', refund: true })
      }
      // 이 기간에 받았거나, 이 기간에 계산서를 발행한 돈(발행만 하고 아직 못 받은 돈도 이번 매출일 수 있다)
      if (inTerm(f.receivedAt) || inTerm(f.invoiceAt)) {
        sales.push({ paidOn: f.receivedAt && f.receivedAt <= today ? f.receivedAt : '', invoiceOn: f.invoiceAt ?? '', client: name(r), bizNo, what, kind: '계약', amount: f.amount, vat: f.invoiceVat ?? input.settings.invoice?.vat ?? '' })
        continue
      }
      if (f.receivedAt || f.invoiceAt || r.archivedAt) continue
      // 이 기간에 받기로 했거나 조건이 된 날이 있는데 아직 — 일을 마쳤으면 이번 신고에 들어갈 수 있다
      const due = inTerm(f.dueDate) ? f.dueDate : inTerm(f.conditionMetAt) ? f.conditionMetAt : ''
      const st = feeStateOf(f, today, funding)
      if (due && (st === 'overdue' || st === 'claimable')) owed.push({ due, client: name(r), bizNo, what, amount: f.amount })
    }
  }
  const byId = new Map(input.records.map((r) => [r.id, r]))
  for (const i of input.incomes) {
    if (!(i.amount > 0) || !i.received || !inTerm(i.date)) continue
    const r = byId.get(i.clientId)
    sales.push({ paidOn: i.date, invoiceOn: '', client: r ? name(r) : '', bizNo: r?.businessNumber ?? '', what: i.name, kind: INCOME_CATEGORY_LABEL[i.category] ?? '기타', amount: i.amount, vat: '' })
  }
  const costs: CostLine[] = []
  for (let ym = term.from.slice(0, 7); ym <= until.slice(0, 7); ym = addMonths(ym, 1)) {
    costs.push(...costInMonth(input, ym).lines.filter((l) => l.source !== 'agent' && l.date <= until))
  }
  const when = (s: SaleRow) => s.paidOn || s.invoiceOn
  return {
    term,
    until,
    sales: sales.sort((a, b) => when(a).localeCompare(when(b)) || a.client.localeCompare(b.client)),
    owed: owed.sort((a, b) => a.due.localeCompare(b.due)),
    costs: costs.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)),
    agents: agents.sort((a, b) => a.name.localeCompare(b.name) || a.on.localeCompare(b.on)),
  }
}

const sum = <T,>(l: readonly T[], f: (x: T) => number) => l.reduce((n, x) => n + f(x), 0)
export const packEmpty = (p: TaxPack): boolean => !p.sales.length && !p.costs.length && !p.agents.length && !p.owed.length

export interface TaxTotals {
  /** 들어온 돈 — 돌려준 돈은 따로(refund) */
  received: number
  receivedCount: number
  /** D-1050 이 기간에 돌려준 돈(양수) */
  refund: number
  refundCount: number
  /** 계산서는 이 기간에 발행했고 이 기간에 받지는 않은 돈 */
  billedOnly: number
  billedOnlyCount: number
  cost: number
  agent: number
  owed: number
}
export function taxTotals(p: TaxPack): TaxTotals {
  const got = (s: SaleRow) => !!s.paidOn && s.paidOn >= p.term.from && s.paidOn <= p.until
  const back = p.sales.filter((s) => s.refund)
  const paid = p.sales.filter((s) => !s.refund && got(s))
  const billed = p.sales.filter((s) => !s.refund && !got(s))
  return { refund: -sum(back, (s) => s.amount), refundCount: back.length, received: sum(paid, (s) => s.amount), receivedCount: paid.length, billedOnly: sum(billed, (s) => s.amount), billedOnlyCount: billed.length, cost: sum(p.costs, (c) => c.krw), agent: sum(p.agents, (a) => a.amount), owed: sum(p.owed, (o) => o.amount) }
}

/* ------------------------------------------------------------------ */
/* 보내기 전에 확인                                                      */
/* ------------------------------------------------------------------ */

export interface TaxCheck {
  key: 'invoice' | 'refund' | 'cross' | 'owed' | 'pay' | 'subs' | 'agent' | 'empty-cost'
  /** 화면 한 줄 */
  text: string
  /** 세무사에게 보낼 글의 한 줄 */
  say: string
  path?: string
  cta?: string
}

export function taxChecks(p: TaxPack, settings: FinanceSettings): TaxCheck[] {
  const out: TaxCheck[] = []
  const bare = p.sales.filter((s) => !s.refund && s.paidOn && !s.invoiceOn)
  if (bare.length)
    out.push({
      key: 'invoice',
      text: `세금계산서 표시가 없는 받은 돈 ${bare.length}건 · ${won(sum(bare, (s) => s.amount))}`,
      say: `세금계산서를 발행했다고 표시하지 않은 돈이 ${bare.length}건(${won(sum(bare, (s) => s.amount))}) 있습니다. 표에 '표시 없음' 으로 적어 두었습니다.`,
      ...(settings.invoice?.on ? { path: '/money?invoice=1', cta: '챙기기' } : {}),
    })
  const back = p.sales.filter((s) => s.refund)
  if (back.length) {
    const krw = won(-sum(back, (s) => s.amount))
    out.push({ key: 'refund', text: `고객에게 돌려준 돈 ${back.length}건 · ${krw} — 계산서를 발행했던 돈이면 수정 세금계산서 확인`, say: `고객에게 돌려준 돈이 ${back.length}건(${krw}) 있습니다. 매출 표에 음수로 적어 두었습니다. 수정 세금계산서가 필요한지 봐 주세요.` })
  }
  // 받은 날과 발행한 날이 다른 신고 기간인 돈 — 앞뒤 자료에 한 번씩 나오므로 두 번 신고되지 않게 짚는다
  const inTerm = (d: string) => d >= p.term.from && d <= p.term.to
  const cross = p.sales.filter((s) => !s.refund && s.paidOn && DAY.test(s.invoiceOn) && inTerm(s.paidOn) !== inTerm(s.invoiceOn))
  if (cross.length) out.push({ key: 'cross', text: `받은 날과 계산서를 발행한 날이 다른 기간인 돈 ${cross.length}건`, say: `받은 날과 계산서를 발행한 날이 서로 다른 기간인 돈이 ${cross.length}건 있습니다. 앞뒤 기간 자료에도 나오니 두 번 들어가지 않게 봐 주세요.` })
  if (p.owed.length)
    out.push({ key: 'owed', text: `받을 날이 지났는데 아직 못 받은 돈 ${p.owed.length}건 · ${won(sum(p.owed, (o) => o.amount))}`, say: `아직 못 받은 돈이 ${p.owed.length}건(${won(sum(p.owed, (o) => o.amount))}) 있습니다. 이번 신고에 넣어야 하는지 봐 주세요.` })
  if (!p.costs.length) out.push({ key: 'empty-cost', text: '쓴 돈이 하나도 적혀 있지 않아요 — 통장 · 카드 내역을 넣으면 한 번에 적혀요', say: '', path: '/money?bank=1', cta: '넣기' })
  const nopay = p.costs.filter((c) => !c.payMethod)
  if (nopay.length) out.push({ key: 'pay', text: `어떻게 냈는지 안 적은 비용 ${nopay.length}건`, say: `결제 수단을 적지 않은 비용이 ${nopay.length}건 있습니다.`, path: `/money?tab=cost&m=${nopay[0].date.slice(0, 7)}`, cta: '보기' })
  const subs = p.costs.filter((c) => c.source === 'subscription')
  if (subs.length) out.push({ key: 'subs', text: `정기 결제 ${subs.length}건은 적어 둔 금액이에요 — 카드 명세서와 다를 수 있어요`, say: '정기 결제는 적어 둔 금액이라 카드 명세서와 조금 다를 수 있습니다.' })
  if (p.agents.length) {
    const who = new Set(p.agents.map((a) => a.name)).size
    out.push({ key: 'agent', text: `영업자 수수료 ${who}명 · ${won(sum(p.agents, (a) => a.amount))} — 원천징수했는지 확인`, say: `소개 · 영업 수수료로 ${who}명에게 ${won(sum(p.agents, (a) => a.amount))}을 보냈습니다. 원천징수 · 지급명세서가 필요한지 봐 주세요.` })
  }
  return out
}

/* ------------------------------------------------------------------ */
/* 보낼 글 · 엑셀                                                        */
/* ------------------------------------------------------------------ */

export function taxPackText(p: TaxPack, checks: readonly TaxCheck[], sender: string): string {
  const t = taxTotals(p)
  const open = p.until < p.term.to
  return [
    `안녕하세요. ${sender}입니다.`,
    `${p.term.label} 매출 · 비용 자료를 보내드립니다${open ? `(${taxMd(p.until)}까지)` : ''}.`,
    `- 들어온 돈 ${t.receivedCount}건 ${won(t.received)}`,
    ...(t.refund ? [`- 돌려준 돈 ${t.refundCount}건 ${won(t.refund)}`] : []),
    ...(t.billedOnly ? [`- 계산서는 발행했고 이 기간에 받지 않은 돈 ${t.billedOnlyCount}건 ${won(t.billedOnly)}`] : []),
    `- 쓴 돈 ${p.costs.length}건 ${won(t.cost)}`,
    ...(checks.some((c) => c.say) ? ['', '확인 부탁드릴 것', ...checks.flatMap((c) => (c.say ? [`- ${c.say}`] : []))] : []),
    '',
    '제가 적어 둔 기록이라 홈택스 · 카드 명세서와 다른 것이 있으면 말씀해 주세요. 감사합니다.',
  ].join('\n')
}

const VAT_WORD: Record<SaleRow['vat'], string> = { excl: '별도', incl: '포함', '': '안 적음' }
const invoiceWord = (v: string) => (v === 'none' ? '발행 안 함' : v || '표시 없음')

export interface TaxMe {
  company: string
  bizNo: string
  ceo: string
}

export function taxPackSheets(p: TaxPack, checks: readonly TaxCheck[], me: TaxMe): XSheet[] {
  const t = taxTotals(p)
  const paySum = new Map<string, { n: number; krw: number }>()
  for (const c of p.costs) {
    const k = c.payMethod ? PAY_METHOD_LABEL[c.payMethod as Exclude<PayMethod, ''>] : '안 적음'
    const v = paySum.get(k) ?? { n: 0, krw: 0 }
    paySum.set(k, { n: v.n + 1, krw: v.krw + c.krw })
  }
  const summary: XCell[][] = [
    [`${p.term.label} 매출 · 비용 자료`],
    [],
    ...(me.company ? [['상호', me.company] as XCell[]] : []),
    ...(me.ceo ? [['대표자', me.ceo] as XCell[]] : []),
    ...(me.bizNo ? [['사업자등록번호', me.bizNo] as XCell[]] : []),
    ['기간', `${p.term.from} ~ ${p.until}`],
    [],
    ['구분', '건수', '금액(원)'],
    ['들어온 돈', t.receivedCount, t.received],
    ...(t.refund ? [['고객에게 돌려준 돈', t.refundCount, -t.refund] as XCell[]] : []),
    ...(t.billedOnly ? [['계산서만 발행(이 기간에 안 받음)', t.billedOnlyCount, t.billedOnly] as XCell[]] : []),
    ...(p.owed.length ? [['받을 날이 지났고 아직 못 받음', p.owed.length, t.owed] as XCell[]] : []),
    ['쓴 돈', p.costs.length, t.cost],
    ...[...paySum.entries()].sort((a, b) => b[1].krw - a[1].krw).map(([k, v]) => [`  ${k}`, v.n, v.krw] as XCell[]),
    ...(p.agents.length ? [['영업자 수수료', p.agents.length, t.agent] as XCell[]] : []),
    [],
    ...(checks.some((c) => c.say) ? [['확인 부탁드릴 것'] as XCell[], ...checks.flatMap((c) => (c.say ? [[c.say] as XCell[]] : [])), [] as XCell[]] : []),
    ['적어 둔 기록을 모은 표입니다. 세액을 계산한 것이 아닙니다.'],
  ]
  const headAt = summary.findIndex((r) => r[0] === '구분')
  const askAt = summary.findIndex((r) => r[0] === '확인 부탁드릴 것')
  const out: XSheet[] = [
    { name: '요약', widths: [34, 18, 18], rows: summary, bold: [0, headAt, ...(askAt > 0 ? [askAt] : [])] },
    {
      name: '매출',
      widths: [13, 15, 26, 16, 26, 14, 15, 10, 15, 14, 15],
      head: 0,
      bold: p.sales.length ? [p.sales.length + 1] : [],
      rows: [
        ['받은 날', '계산서 발행', '업체', '사업자등록번호', '내용', '구분', '적어 둔 금액', '부가세', '공급가액', '세액', '합계'],
        ...p.sales.map((s) => {
          const x = s.vat ? invoiceSplit(s.amount, s.vat) : null
          return [s.paidOn || '아직', s.kind === '계약' || s.refund ? invoiceWord(s.invoiceOn) : '표시 없음', s.client, s.bizNo, s.what, s.kind, s.amount, VAT_WORD[s.vat], x?.supply ?? null, x?.tax ?? null, x?.total ?? null] as XCell[]
        }),
        ...(p.sales.length ? [[t.billedOnly ? '합계(안 받은 돈 포함)' : '합계', null, null, null, null, null, sum(p.sales, (s) => s.amount)] as XCell[]] : []),
      ],
    },
    {
      name: '비용',
      widths: [13, 30, 14, 15, 13, 8, 14, 12, 34],
      head: 0,
      bold: p.costs.length ? [p.costs.length + 1] : [],
      rows: [
        ['날짜', '내용', '갈래', '금액(원)', '원래 금액', '통화', '결제 수단', '구분', '메모'],
        ...p.costs.map((c) => [c.date, c.name, COST_CATEGORY_LABEL[c.category], c.krw, c.amount, c.currency, c.payMethod ? PAY_METHOD_LABEL[c.payMethod as Exclude<PayMethod, ''>] : '', c.source === 'subscription' ? '정기 결제' : '쓴 돈', c.memo] as XCell[]),
        ...(p.costs.length ? [['합계', null, null, sum(p.costs, (c) => c.krw)] as XCell[]] : []),
      ],
    },
  ]
  if (p.owed.length)
    out.push({
      name: '아직 못 받은 돈',
      widths: [13, 26, 16, 26, 15],
      head: 0,
      bold: [p.owed.length + 1],
      rows: [['받기로 한 날', '업체', '사업자등록번호', '내용', '금액(원)'], ...p.owed.map((o) => [o.due, o.client, o.bizNo, o.what, o.amount] as XCell[]), ['합계', null, null, null, t.owed]],
    })
  if (p.agents.length)
    out.push({
      name: '영업자 수수료',
      widths: [13, 16, 15, 26, 26],
      head: 0,
      bold: [p.agents.length + 1],
      rows: [['보낸 날', '받은 분', '금액(원)', '어느 업체', '어느 돈'], ...p.agents.map((a) => [a.on, a.name, a.amount, a.client, a.what] as XCell[]), ['합계', null, t.agent]],
    })
  return out
}

/** 파일 이름 — 한글 이름은 'download' 로 바뀌는 브라우저가 있어 영문 */
export const taxFileName = (term: TaxTerm): string => `tax-${term.id}.xlsx`
