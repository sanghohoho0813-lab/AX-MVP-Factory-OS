/** D-1050 돌려준 돈(환불) — 받은 달은 그대로 · 돌려준 달에서 빠짐 · 세무사 자료 · 수정 세금계산서 · 통장 · 말 */
const store = new Map<string, string>()
const ls = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: () => null, length: 0 }
Object.assign(globalThis, { localStorage: ls, sessionStorage: ls, window: { location: { search: '', pathname: '/', href: 'http://x/' }, localStorage: ls, sessionStorage: ls, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true } })

import type { ClientOpsRecord, FeeItem } from '../../types/clientOps'
const { normalizeClientOps, withFee } = await import('../clientOpsService')
const { cleanRefunds, keptOf, refundedOf, refundProblem, refundsOf, withRefund, withoutRefund } = await import('../feeRefund')
const { feeMathOf, feeTotals, netAmountOf } = await import('../feeMath')
const { moneyPlanOf } = await import('../feeStatus')
const { DEFAULT_SETTINGS, revenueInMonth, undatedRevenue } = await import('../finance/financeCore')
const { buildTaxPack, taxChecks, taxPackSheets, taxPackText, taxTerms, taxTotals } = await import('../taxPack')
const { invoiceCopyText, invoiceRows, invoiceSplit, invoiceWhyText, markInvoiced, undoInvoiced } = await import('../taxInvoice')
const { matchOuts } = await import('../bankStatement')
const { refundSaid, refundTarget } = await import('../command/feeCommand')
const { planCommand } = await import('../command/router')
const { incomeResult } = await import('../command/askCommand')

let pass = 0
let fail = 0
const check = (n: string, c: boolean, d?: unknown) => {
  if (c) pass++
  else {
    fail++
    console.log('✗', n, d === undefined ? '' : JSON.stringify(d).slice(0, 600))
  }
}
const TODAY = '2027-01-20'
const fee = (over: Partial<FeeItem>): FeeItem => ({ id: 'f1', serviceKey: null, kind: 'deposit', label: '계약금', amount: 3_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: '2026-12-05', note: '', ...over })
const rec = (fees: FeeItem[], over: Partial<ClientOpsRecord> = {}): ClientOpsRecord => normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '박한솔', status: 'active', contract: { signedAt: '2026-12-01', cashAmount: 5_000_000 }, fees, ...over } as never)

/* 1. 적기 · 지우기 */
const base = rec([fee({}), fee({ id: 'f2', label: '잔금', kind: 'balance' as never, amount: 2_000_000, receivedAt: null, dueDate: '2027-02-10' })])
const r1 = withRefund(base, 'f1', 1_000_000, '2027-01-15', TODAY)!
check('R1 받은 줄은 그대로 · 돌려준 기록이 붙는다', r1.record.fees[0].receivedAt === '2026-12-05' && r1.record.fees[0].amount === 3_000_000 && refundedOf(r1.record.fees[0]) === 1_000_000 && keptOf(r1.record.fees[0]) === 2_000_000)
check('R1b 활동 기록 한 줄', r1.record.activity[0].text === '돌려줌 1/15 · 계약금 1,000,000원', r1.record.activity[0])
check('R1c 저장했다 읽어도 남는다 · 모르는 꼴은 버린다', refundedOf(normalizeClientOps(JSON.parse(JSON.stringify(r1.record))).fees[0]) === 1_000_000 && cleanRefunds([{ id: 'a', on: 'x', amount: 1 }, { id: 'b', on: '2027-01-01', amount: -5 }, null, { id: 'c', on: '2027-01-01', amount: 5 }]).length === 1 && cleanRefunds('x').length === 0)
check('R1d 나눠 돌려주기 · 받은 돈보다 많이는 못 적는다', withRefund(r1.record, 'f1', 2_000_000, '2027-01-18', TODAY) !== null && withRefund(r1.record, 'f1', 2_000_001, '2027-01-18', TODAY) === null)
check('R1e 안 받은 돈 · 받기 전 날 · 앞날은 못 적는다', refundProblem(base.fees[1], 1000, TODAY, TODAY) === 'not-received' && refundProblem(base.fees[0], 1000, '2026-12-04', TODAY) === 'day' && refundProblem(base.fees[0], 1000, '2027-01-21', TODAY) === 'day' && refundProblem(base.fees[0], 0, TODAY, TODAY) === 'amount')
const gone = withoutRefund(r1.record, 'f1', r1.refundId)
check('R1f 지우면 처음대로', refundsOf(gone.fees[0]).length === 0 && keptOf(gone.fees[0]) === 3_000_000 && gone.activity[0].text.startsWith('돌려준 기록 지움'))
const undone = withFee(r1.record, 'f1', { receivedAt: null })
check('R1g 입금을 되돌리면 돌려준 기록도 사라진다 — 다시 받아도 되살아나지 않는다', refundedOf(undone.fees[0]) === 0 && refundedOf(withFee(undone, 'f1', { receivedAt: '2027-01-19' }).fees[0]) === 0)

/* 2. 업체 숫자 */
const plan = moneyPlanOf(r1.record, TODAY)
check('R2 계약금액은 그대로 · 받은 돈에서 빠짐 · 안 나눈 돈이 새로 생기지 않는다', plan.contract === 5_000_000 && plan.received === 2_000_000 && plan.refunded === 1_000_000 && plan.unplanned === 0, plan)
check('R2b 내 몫 · 합계도 뺀다', netAmountOf(r1.record.fees[0]) === 2_000_000 && feeMathOf({ amount: 3_000_000, agentFee: 300_000, receivedAt: '2026-12-05', refunds: r1.record.fees[0].refunds }).net === 1_700_000 && feeTotals(r1.record.fees, undefined, TODAY).receivedNet === 2_000_000)
check('R2c 받을 돈(잔금)은 그대로', plan.scheduled === 2_000_000)

/* 3. 매출 */
const dec = revenueInMonth([r1.record], '2026-12', TODAY)
const jan = revenueInMonth([r1.record], '2027-01', TODAY)
check('R3 받은 달(12월)은 300만 그대로 · 돌려준 달(1월)은 -100만', dec.received === 3_000_000 && jan.received === -1_000_000 && jan.lines[0].refund === true && jan.lines[0].label === '계약금', { dec: dec.received, jan: jan.received })
check('R3b 시기 미정인 돈이 생기지 않는다', undatedRevenue([r1.record], TODAY).total === 0, undatedRevenue([r1.record], TODAY))
const said = incomeResult({ from: '2027-01-01', to: TODAY, label: '이번 달' } as never, [...jan.lines, { kind: 'received', date: '2027-01-10', clientName: '다움', label: '자문료', amount: 500_000 }])
check("R3c 말 '이번 달 얼마 들어왔어' — 돌려준 것도 줄로", said.title.includes('-500,000원') && said.title.includes('받은 것 1건 · 돌려준 것 1건') && said.rows!.some((x) => x.value.includes('돌려줌 -1,000,000원')), said)

/* 4. 세무사 자료 */
const settings = { ...DEFAULT_SETTINGS, invoice: { on: true, from: '2026-12', vat: 'excl' as const } }
const input = { records: [withFee(r1.record, 'f1', { invoiceAt: '2026-12-10' })], subscriptions: [], expenses: [], incomes: [], settings }
const terms = taxTerms(TODAY)
const h1 = { ...terms[0], id: '2027-h1', from: '2027-01-01', to: '2027-06-30' }
const h2 = { ...terms[0], from: '2026-07-01', to: '2026-12-31' }
const p2 = buildTaxPack(input as never, h2, TODAY)
const p1 = buildTaxPack(input as never, h1, TODAY)
check('R4 지난 기간 자료는 그대로(300만 · 돌려준 것 0)', taxTotals(p2).received === 3_000_000 && taxTotals(p2).refund === 0, taxTotals(p2))
check('R4b 이번 기간에 돌려준 돈 한 건 — 들어온 돈과 따로', taxTotals(p1).received === 0 && taxTotals(p1).refund === 1_000_000 && taxTotals(p1).refundCount === 1, taxTotals(p1))
const ck = taxChecks(p1, settings)
check('R4c 확인할 것 · 보낼 글 · 엑셀(음수 · 합계)', ck.some((c) => c.key === 'refund' && c.say.includes('수정 세금계산서')) && !ck.some((c) => c.key === 'invoice') && taxPackText(p1, ck, '홍길동').includes('- 돌려준 돈 1건 1,000,000원') && JSON.stringify(taxPackSheets(p1, ck, { company: '', bizNo: '', ceo: '' })).includes('-1000000'), ck)

/* 5. 세금계산서 */
const inv = invoiceRows([input.records[0]], settings.invoice, TODAY)
check('R5 발행한 뒤 돌려준 돈 — 수정 세금계산서 한 줄(음수 · 다음 달 10일)', inv.length === 1 && inv[0].amount === -1_000_000 && inv[0].why === 'refund' && inv[0].deadline === '2027-02-10' && invoiceWhyText(inv[0]) === '1/15 돌려줌 · 수정 세금계산서', inv)
const txt = invoiceCopyText(input.records[0], inv[0], 'excl')
check('R5b 옮겨 적을 글 — 종류 · 음수 금액 · 비고 처음 발행일', txt.includes('종류: 수정 세금계산서') && txt.includes('공급가액: -1,000,000원') && txt.includes('세액: -100,000원') && txt.includes('비고: 처음 세금계산서 2026-12-10'), txt)
check('R5c 음수 나누기 = 양수의 부호만', invoiceSplit(-330_000, 'incl')!.supply === -300_000 && invoiceSplit(-330_000, 'incl')!.tax === -30_000)
const before = invoiceRows([r1.record], settings.invoice, TODAY)
check('R5d 발행 전에 돌려준 돈 — 남은 금액으로만', before.length === 1 && before[0].amount === 2_000_000 && !before[0].refundId, before)
const all = withRefund(base, 'f1', 3_000_000, '2027-01-15', TODAY)!.record
check('R5e 발행 전에 다 돌려줬으면 발행할 것이 없다', invoiceRows([all], settings.invoice, TODAY).length === 0)
{
  let saved = input.records[0]
  const edit = (async (_w: string | null, _id: string, fn: (r: ClientOpsRecord) => ClientOpsRecord | null) => (saved = fn(saved) ?? saved)) as never
  const done = await markInvoiced(null, inv, '2027-01-20', edit)
  check('R5f [발행했어요] — 돌려준 줄에만 적힌다 · 처음 발행일은 그대로', saved.fees[0].invoiceAt === '2026-12-10' && saved.fees[0].refunds![0].invoiceAt === '2027-01-20' && invoiceRows([saved], settings.invoice, TODAY).length === 0 && done.wrote.length === 1, saved.fees[0])
  const again = await markInvoiced(null, inv, '2027-01-20', edit)
  check('R5g 두 번 눌러도 한 번', again.already === 1 && again.wrote.length === 0)
  await undoInvoiced(null, done, edit)
  check('R5h [되돌리기]', !saved.fees[0].refunds![0].invoiceAt && saved.fees[0].invoiceAt === '2026-12-10' && !saved.activity.some((a) => a.text.startsWith('수정 세금계산서 발행 1/20')))
}

/* 6. 통장 */
const row = (who: string, amount: number, date: string) => ({ key: `${who}${amount}${date}`, dir: 'out' as const, date, amount, who, note: '', byCard: false })
const bank = (records: ClientOpsRecord[], rows: unknown[]) => matchOuts(rows as never, { records, subscriptions: [], expenses: [], incomes: [], settings: DEFAULT_SETTINGS, workspaceId: null, own: [] } as never)
const b1 = bank([r1.record], [row('한솔테크(주)', 1_000_000, '2027-01-15')])[0]
check('R6 이미 [돌려줬어요] 로 적은 돈 — 비용으로 두 번 세지 않는다', b1.kind === 'done' && b1.why.includes('돌려준 돈으로 이미 적었어요'), b1)
const b2 = bank([base], [row('한솔테크', 1_000_000, '2027-01-15')])[0]
check('R6b 고객 이름으로 나간 돈 — 비용으로 켜 두지 않고 알린다', b2.kind === 'cost' && b2.doubt && b2.why.includes('돌려줬어요'), b2)
const b3 = bank([r1.record], [row('김밥천국', 1_000_000, '2027-01-15')])[0]
check('R6c 이름이 다르고 금액 · 날이 같으면 묻는다', b3.kind === 'cost' && b3.doubt && b3.why.includes('돌려준 돈'), b3)
const b4 = bank([base], [row('오피스디포', 55_000, '2027-01-15')])[0]
check('R6d 다른 돈은 예전 그대로 켠 채', b4.kind === 'cost' && !b4.doubt && b4.why === '', b4)

/* 7. 말 */
const clients = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '다움에너지' }]
const YES: [string, string, number | null][] = [
  ['한솔테크 계약금 환불해 줬어', '계약금', null],
  ['한솔테크 계약금 돌려줬어', '계약금', null],
  ['한솔테크에 50만원 돌려줬어', '', 500_000],
  ['한솔테크 계약금 100만 원 환불했어', '계약금', 1_000_000],
  ['한솔테크 환불 처리해 줘', '', null],
  ['한솔테크 자문료 반환했어', '자문료', null],
]
for (const [q, w, a] of YES) {
  const s = refundSaid(q, clients)
  const p = planCommand(q, { clients, today: TODAY, nowMin: 600 })
  check(`R7 '${q}' → 그 업체 수금 탭의 돌려준 돈 칸`, s?.clientId === 'c1' && s.word === w && s.amount === a && p?.kind === 'open' && p.path.startsWith('/ops/clients/c1?tab=fees&refund='), { s, p })
}
for (const q of ['한솔테크가 계약금 돌려 달래', '한솔테크 계약금 환불해야 해', '한솔테크 계약금 환불해 줘야 할까', '한솔테크 서류 돌려줬어', '한솔테크 계약금 환불했어?', '한솔테크에서 돈 돌려받았어', '한솔테크 전화 돌려줬어', '환불했어', '한솔테크 지원금 반환했어'])
  check(`R7n '${q}' 는 받지 않는다`, refundSaid(q, clients) === null)
check('R7b 어느 줄인지 — 말한 이름 · 하나뿐일 때만', refundTarget(base.fees, '계약금', null)?.id === 'f1' && refundTarget(base.fees, '', null)?.id === 'f1' && refundTarget(base.fees, '잔금', null) === null && refundTarget([fee({}), fee({ id: 'x' })], '', null) === null && refundTarget(base.fees, '', 9_000_000) === null)

console.log(`refund: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
