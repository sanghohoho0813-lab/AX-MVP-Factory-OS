/** D-1029 세금계산서 챙기기 — 언제까지 · 발행할 때가 된 돈만 · 발행 정보 · 했다고 적기 · 되돌리기 */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord, FeeItem } from '../../types/clientOps'
import { normalizeSettings, DEFAULT_SETTINGS, withRate, type InvoiceSettings } from '../finance/financeCore'
import { invoiceDateLabel, invoiceAskText, invoiceBuyer, invoiceCopyText, invoiceDeadline, invoiceFrom, invoiceRows, invoiceSoon, invoiceSplit, invoiceSummary, invoiceWhenText, invoiceWhyText, markInvoiced, saveFeeVat, undoInvoiced, withInvoice } from '../taxInvoice'

import { invoiceAsk } from '../command/askCommand'
import { invoiceResult } from '../command/invoiceRun'
import { planCommand } from '../command/router'

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log('FAIL ', name, got === undefined ? '' : JSON.stringify(got).slice(0, 900))
  }
}
const T = '2026-12-30'
const ON: InvoiceSettings = { on: true, from: '2026-12' }
const fee = (over: Partial<FeeItem>): FeeItem => ({ id: 'f1', label: '계약금', kind: 'deposit', amount: 5_000_000, dueDate: '', receivedAt: null, serviceKey: null, agentFee: null, agentName: '', ...over }) as FeeItem
const base = (over: Partial<ClientOpsRecord> = {}): ClientOpsRecord => ({ ...normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '김한솔', status: 'active' } as never), ...over })
const rowsOf = (f: Partial<FeeItem>, rec: Partial<ClientOpsRecord> = {}, s: InvoiceSettings | undefined = ON, t = T) => invoiceRows([base({ fees: [fee(f)], ...rec })], s, t)

/* 언제까지 */
check('D1 다음 달 10일 — 12월에 받은 돈은 1/10(일) 대신 1/11(월)', invoiceDeadline('2026-12-05') === '2027-01-11' && invoiceDeadline('2026-12-31') === '2027-01-11', invoiceDeadline('2026-12-05'))
check('D2 평일이면 그날 · 토요일이면 월요일', invoiceDeadline('2027-01-31') === '2027-02-10' && invoiceDeadline('2027-03-02') === '2027-04-12', [invoiceDeadline('2027-01-31'), invoiceDeadline('2027-03-02')])
check('D3 공휴일(연휴)이면 그다음 영업일 — 2026.9월분은 10/10(토) → 10/12', invoiceDeadline('2026-09-15') === '2026-10-12', invoiceDeadline('2026-09-15'))
check('D4 켤 때 — 지난달 기한이 지났으면 이번 달부터 · 안 지났으면 지난달부터', invoiceFrom('2026-12-30') === '2026-12' && invoiceFrom('2027-01-05') === '2026-12' && invoiceFrom('2027-01-11') === '2026-12' && invoiceFrom('2027-01-12') === '2027-01')

/* 켜지 않았으면 아무것도 */
check('S1 안 물었거나 끈 작업공간은 빈 목록', invoiceRows([base({ fees: [fee({ receivedAt: '2026-12-05' })] })], undefined, T).length === 0 && rowsOf({ receivedAt: '2026-12-05' }, {}, { on: false, from: '2026-12' }).length === 0)
check('S2 설정 읽기 — 모르는 꼴은 버리고 · 환율을 바꿔도 남는다', (() => {
  const s = normalizeSettings({ usdKrw: 1400, rateSet: true, invoice: { on: true, from: '2026-12', vat: 'excl' } })
  const bad = normalizeSettings({ usdKrw: 1400, invoice: { on: 'yes', from: '12월' } })
  return s.invoice?.vat === 'excl' && !bad.invoice && !DEFAULT_SETTINGS.invoice && withRate(s, 1450, '2026-12').invoice?.on === true
})())

/* 발행할 때가 된 돈만 */
const got = rowsOf({ receivedAt: '2026-12-05' })
check('R1 받은 돈 — 받은 날 · 1/11까지', got.length === 1 && got[0].deadline === '2027-01-11' && got[0].paid && invoiceWhyText(got[0]) === '12/5 받음' && got[0].late === 0, got)
check('R2 켠 달보다 앞에 받은 돈은 들추지 않는다', rowsOf({ receivedAt: '2026-11-20' }).length === 0)
check('R3 아직 안 받은 계약금 · 받을 날이 지난 것도 발행하라고 하지 않는다', rowsOf({}).length === 0 && rowsOf({ dueDate: '2026-12-10' }).length === 0)
check('R4 매달 받기로 한 날이 지나면 안 받았어도 — 아직 안 온 달은 아니다', (() => {
  const l = rowsOf({ monthly: 'm1', label: '자문료 12월분', dueDate: '2026-12-25' })
  return l.length === 1 && invoiceWhyText(l[0]) === '12/25 받기로 한 날 · 아직 안 받음' && rowsOf({ monthly: 'm1', dueDate: '2027-01-25' }).length === 0
})())
const SVC = { venture: { ...(base().services.venture ?? {}), status: 'done', completedAt: '2026-12-20T03:00:00.000Z' } } as never
check('R5 일을 마쳤으면 잔금은 안 받았어도', (() => {
  const l = rowsOf({ label: '잔금', kind: 'interim', serviceKey: 'venture' }, { services: { ...base().services, ...(SVC as object) } as never })
  return l.length === 1 && l[0].why === 'done' && !l[0].paid && l[0].base === '2026-12-20'
})())
check('R6 입금 뒤 받기로 한 돈은 일이 끝났어도 조건을 채워야', (() => {
  const services = { ...base().services, ...(SVC as object) } as never
  return rowsOf({ label: '성공보수', serviceKey: 'venture', conditionKind: 'funding_executed' }, { services }).length === 0 && rowsOf({ label: '성공보수', serviceKey: 'venture', conditionKind: 'funding_executed', conditionMetAt: '2026-12-22' }, { services })[0]?.base === '2026-12-22'
})())
check("R7 켠 달 앞에 마친 일의 돈이 이제 들어오면 새 기한을 지어내지 않고 '이미 발행했는지 확인' · 맨 뒤 · 기한 지남으로 세지 않음", (() => {
  const services = { ...base().services, venture: { ...base().services.venture, status: 'done', completedAt: '2026-10-02T03:00:00.000Z' } } as never
  const none = rowsOf({ label: '잔금', kind: 'interim', serviceKey: 'venture' }, { services })
  const [x] = rowsOf({ label: '잔금', kind: 'interim', serviceKey: 'venture', receivedAt: '2026-12-15' }, { services })
  const month = rowsOf({ monthly: 'm1', kind: 'interim', label: '자문료 11월분', dueDate: '2026-11-25', receivedAt: '2026-12-30' })[0]
  const both = invoiceRows([base({ services, fees: [fee({ label: '잔금', kind: 'interim', serviceKey: 'venture', receivedAt: '2026-12-15' }), fee({ id: 'f2', receivedAt: '2026-12-20' })] })], ON, T)
  return none.length === 0 && x?.check && x.base === '2026-10-02' && x.late === 0 && invoiceWhenText(x).includes('이미 발행했는지') && month?.check === true && invoiceSoon([x], '2027-01-20').length === 0 && both[1].check && invoiceSummary(both).count === 1 && invoiceSummary(both).when === '1/11까지' && invoiceSummary([x]).when === '발행했는지 확인'
})())
check('R8 일을 먼저 마쳤으면 돈이 다음 달에 들어와도 마친 달 기준(늦게 말하지 않는다)', (() => {
  const services = { ...base().services, ...(SVC as object) } as never
  const l = rowsOf({ label: '잔금', kind: 'interim', serviceKey: 'venture', receivedAt: '2027-01-08' }, { services }, ON, '2027-01-09')
  return l[0]?.deadline === '2027-01-11' && l[0]?.paid === true
})())
check('R9 발행했거나 발행 안 하는 돈 · 금액 없는 돈은 없음', rowsOf({ receivedAt: '2026-12-05', invoiceAt: '2026-12-06' }).length === 0 && rowsOf({ receivedAt: '2026-12-05', invoiceAt: 'none' }).length === 0 && rowsOf({ receivedAt: '2026-12-05', amount: null }).length === 0)
check('R10 보관한 업체 — 이미 받은 돈은 그대로 챙기고 · 안 받은 돈만 뺀다', rowsOf({ receivedAt: '2026-12-05' }, { archivedAt: '2026-12-28T00:00:00Z' }).length === 1 && rowsOf({ monthly: 'm1', dueDate: '2026-12-25' }, { archivedAt: '2026-12-28T00:00:00Z' }).length === 0)
check('R11 켠 달보다 앞에 이미 받은 돈은 그 뒤에 무슨 일이 있어도 들추지 않는다(두 번 발행하지 않게)', (() => {
  const services = { ...base().services, ...(SVC as object) } as never
  const fund = [{ id: 'a1', executedAmount: 100_000_000, executedAt: '2026-12-20' }] as never
  return rowsOf({ monthly: 'm1', label: '자문료 12월분', dueDate: '2026-12-25', receivedAt: '2026-11-28' }).length === 0
    && rowsOf({ label: '잔금', kind: 'interim', serviceKey: 'venture', receivedAt: '2026-11-05' }, { services }).length === 0
    && rowsOf({ label: '성공보수', kind: 'success', conditionKind: 'funding_executed', receivedAt: '2026-11-05' }, { fundingApplications: fund }).length === 0
})())
check('R12 [조건 충족됨] 을 늦게 눌러도 기한이 뒤로 가지 않는다 — 일을 마친 날 · 자금이 들어온 날로 · 누르기 전에도 마친 일은 보인다', (() => {
  const services = { ...base().services, ...(SVC as object) } as never
  const fund = [{ id: 'a1', executedAmount: 100_000_000, executedAt: '2026-12-20' }] as never
  const L = '2027-01-16'
  const pressed = rowsOf({ label: '잔금', kind: 'interim', serviceKey: 'venture', conditionKind: 'project_done', conditionMetAt: '2027-01-15' }, { services }, ON, L)[0]
  const before = rowsOf({ label: '잔금', kind: 'interim', serviceKey: 'venture', conditionKind: 'project_done' }, { services }, ON, '2027-01-09')[0]
  const f1 = rowsOf({ label: '성공보수', kind: 'success', conditionKind: 'funding_executed' }, { fundingApplications: fund }, ON, L)[0]
  const f2 = rowsOf({ label: '성공보수', kind: 'success', conditionKind: 'funding_executed', conditionMetAt: '2027-01-15' }, { fundingApplications: fund }, ON, L)[0]
  const custom = rowsOf({ label: '잔금', kind: 'interim', serviceKey: 'venture', conditionKind: 'custom', conditionText: '확인서 나오면' }, { services })
  return pressed?.deadline === '2027-01-11' && before?.base === '2026-12-20' && f1?.deadline === '2027-01-11' && f2?.deadline === '2027-01-11' && custom.length === 0
})())
check('R13 예전 계약에서 끝낸 업무 · 계약금은 일을 마친 날로 세지 않는다', (() => {
  const services = { ...base().services, ...(SVC as object) } as never
  const again = { services, contract: { ...base().contract, signedAt: '2027-01-05' } }
  return rowsOf({ label: '잔금', kind: 'interim', serviceKey: 'venture', dueDate: '2027-01-20' }, again, ON, '2027-01-06').length === 0 && rowsOf({ label: '계약금', kind: 'deposit', serviceKey: 'venture', dueDate: '2027-01-20' }, { services }, ON, '2027-01-06').length === 0
})())

/* 요약 · 미리 알리기 */
const late = rowsOf({ receivedAt: '2026-12-05' }, {}, ON, '2027-01-20')
check('N1 기한이 지나면 지난 날 수', late[0].late === 9 && invoiceSummary(late).when === '1건 기한 지남' && invoiceSummary(got).when === '1/11까지', late)
check('N2 오늘 화면은 닷새 안에 든 것만', invoiceSoon(got, '2026-12-30').length === 0 && invoiceSoon(got, '2027-01-06').length === 1 && invoiceSoon(late, '2027-01-20').length === 1)

/* 옮겨 적을 것 */
const full = base({ businessNumber: '123-45-67890', businessAddress: '서울 강남구 1', businessCategory: '제조업', businessItem: '금형', contactEmail: 'a@b.co', fees: [fee({ receivedAt: '2026-12-05' })] })
check('I1 다 있으면 모자란 것 0 · 비면 짚는다(주소 · 업태는 없어도 발행된다)', invoiceBuyer(full).missing.length === 0 && invoiceBuyer(base()).missing.join() === '사업자등록번호,받을 이메일', invoiceBuyer(base()))
check('I2 부가세 — 별도면 더하고 · 포함이면 나눠도 합계는 그대로 · 안 골랐으면 나누지 않는다', JSON.stringify(invoiceSplit(5_000_000, 'excl')) === '{"supply":5000000,"tax":500000,"total":5500000}' && JSON.stringify(invoiceSplit(1_000_000, 'incl')) === '{"supply":909091,"tax":90909,"total":1000000}' && invoiceSplit(1000, undefined) === null, invoiceSplit(1_000_000, 'incl'))
const text = invoiceCopyText(full, { label: '계약금', amount: 5_000_000, base: '2026-12-05' }, 'excl')
check('I3 복사 글 — 상대 정보 · 품목 · 공급가액 · 세액', text.includes('사업자등록번호: 123-45-67890') && text.includes('공급가액: 5,000,000원') && text.includes('세액: 500,000원') && invoiceCopyText(full, { label: '계약금', amount: 5_000_000, base: '' }, undefined).includes('금액: 5,000,000원'), text)
check('I3b 작성일자는 받은 날(발행하는 날이 아니다) — 맨 앞 줄', text.startsWith('작성일자: 2026-12-05'), text)
check('I3b2 2027-07-01 부터는 그 칸 이름이 공급 연월일(적는 날짜는 그대로)', invoiceDateLabel('2027-06-30') === '작성일자' && invoiceDateLabel('2027-07-01') === '공급 연월일')
check('I4 부탁 글 — 없는 것만', invoiceAskText('김한솔 대표님', '상상 컨설팅', ['받을 이메일']).includes('세금계산서를 받으실 이메일 주소를 보내') && !invoiceAskText('김한솔 대표님', '상상 컨설팅', ['받을 이메일']).includes('사업자등록증') && invoiceAskText('김한솔 대표님', '상상 컨설팅', ['사업자등록번호']).includes('사업자등록증 사본을 보내'), invoiceAskText('김한솔 대표님', '상상 컨설팅', ['사업자등록번호', '받을 이메일']))

/* 적기 · 되돌리기 */
const store = new Map<string, ClientOpsRecord>([
  ['c1', full],
  ['c2', { ...base({ id: 'c2', companyName: '다움' }), fees: [fee({ id: 'g1', receivedAt: '2026-12-06' }), fee({ id: 'g2', receivedAt: '2026-12-07', invoiceAt: '2026-12-08' })] }],
])
const edit = (async (_w: string | null, id: string, fn: (r: ClientOpsRecord) => ClientOpsRecord | null) => {
  if (id === 'bad') throw new Error('x')
  const now = store.get(id)!
  const next = fn(now) ?? now
  // 저장했다 다시 읽은 것처럼
  const kept = normalizeClientOps(JSON.parse(JSON.stringify(next)))
  store.set(id, kept)
  return kept
}) as never
const done = await markInvoiced(null, [{ clientId: 'c1', clientName: 'A', feeId: 'f1' }, { clientId: 'c2', clientName: 'B', feeId: 'g1' }, { clientId: 'c2', clientName: 'B', feeId: 'g2' }, { clientId: 'bad', clientName: '못한곳', feeId: 'z' }], '2026-12-30', edit)
check('W1 고른 것만 적고 · 이미 적힌 것은 건드리지 않고 · 안 된 곳은 이름으로', done.wrote.length === 2 && done.already === 1 && done.failed.join() === '못한곳' && store.get('c1')!.fees[0].invoiceAt === '2026-12-30' && store.get('c2')!.fees[1].invoiceAt === '2026-12-08', done)
check('W2 활동 기록 한 줄 · 다시 눌러도 한 번', store.get('c1')!.activity.filter((a) => a.text.includes('세금계산서 발행')).length === 1 && (await markInvoiced(null, [{ clientId: 'c1', clientName: 'A', feeId: 'f1' }], '2026-12-30', edit)).wrote.length === 0)
store.set('c2', { ...store.get('c2')!, fees: store.get('c2')!.fees.map((f) => (f.id === 'g1' ? { ...f, invoiceAt: '2026-12-29' } : f)) })
await undoInvoiced(null, done, edit)
check('W3 되돌리기 — 우리가 적은 값만(그 사이 고친 날은 둔다) · 활동 기록도', !store.get('c1')!.fees[0].invoiceAt && store.get('c2')!.fees[0].invoiceAt === '2026-12-29' && store.get('c1')!.activity.every((a) => !a.text.includes('세금계산서')))
check('W3b 한 곳이 되돌려지지 않아도 나머지는 되돌리고 몇 곳인지 알린다', await (async () => {
  store.set('c1', withInvoice(store.get('c1')!, 'f1', '2026-12-30'))
  const back = await undoInvoiced(null, { wrote: [{ clientId: 'bad', feeId: 'z', at: '2026-12-30', activityIds: [] }, { clientId: 'c1', feeId: 'f1', at: '2026-12-30', activityIds: [] }] }, edit)
  return back.failed === 1 && back.records.length === 1 && !store.get('c1')!.fees[0].invoiceAt
})())
check('W5 부가세는 그 돈에만 — 다른 돈은 처음 고른 값 그대로 · 저장했다 읽어도 남는다', await (async () => {
  const s: InvoiceSettings = { ...ON, vat: 'excl' }
  const saved = await saveFeeVat(null, { clientId: 'c1', feeId: 'f1' }, 'incl', edit)
  const rows = invoiceRows([saved, { ...base({ id: 'c9', companyName: '둘째' }), fees: [fee({ id: 'h', receivedAt: '2026-12-09' })] }], s, T)
  return saved.fees[0].invoiceVat === 'incl' && rows.find((x) => x.clientId === 'c1')?.vat === 'incl' && rows.find((x) => x.clientId === 'c9')?.vat === 'excl'
})())
check('W4 손으로 날짜 적기 · 지우기 · 모르는 값은 읽을 때 버림', withInvoice(full, 'f1', '2026-12-30').fees[0].invoiceAt === '2026-12-30' && !withInvoice(withInvoice(full, 'f1', 'none'), 'f1', '').fees[0].invoiceAt && !normalizeClientOps({ ...full, fees: [{ ...full.fees[0], invoiceAt: '언젠가' }] } as never).fees[0].invoiceAt)

/* 말로 */
const kind = (q: string) => {
  const p = planCommand(q, { today: T, clients: [{ id: 'c1', companyName: '한솔테크(주)' }] } as never)
  return p?.kind === 'money' ? `money:${p.ask.focus}` : p?.kind === 'how' ? `how:${p.ask.key}` : (p?.kind ?? null)
}
for (const q of ['세금계산서 발행할 거 있어', '세금계산서 발행할 거 뭐 있어?', '세금계산서 언제까지 끊어야 돼', '이번 달 세금계산서 발행할 곳 알려 줘', '안 끊은 세금계산서 있어', '세금계산서 안 끊은 거 있어', '세금계산서 몇 건 남았어', '전자세금계산서 발행해야 할 업체 어디야', '세금계산서 끊을 거 있나', '세금계산서 발행 안 한 거 있어']) check(`A1 ${q}`, kind(q) === 'money:invoice', kind(q))
for (const q of ['세금계산서 발행했어', '한솔테크 세금계산서 발행했어', '내일 세금계산서 발행 넣어 줘', '세금계산서 발행해야 돼', '세금계산서 가산세 얼마야', '세금계산서 발행 부탁 글 써 줘', '한솔테크 세금계산서 발행해야 돼']) check(`A2 ${q}`, kind(q) !== 'money:invoice' && invoiceAsk(q, T) === null, kind(q))
for (const q of ['세금계산서 발행한 거 뭐 있어', '세금계산서 끊은 거 몇 건이야', '세금계산서 발행한 업체 어디야', '세금계산서 발행하라고 내일 알려 줘', '세금계산서 끊으라고 금요일에 알려 줘', '세금계산서 언제까지 받아야 돼', '세금계산서 언제까지 보관해야 돼', '세금계산서 발행 대행 업체 알려 줘', '세금계산서 발행 안 하면 얼마야', '세금계산서 발행 안내 문구 보여 줘']) check(`A2b 다른 뜻 — ${q}`, kind(q) !== 'money:invoice', kind(q))
for (const q of ['세금계산서 잘못 끊었는데 어떻게 해', '세금계산서 수정 발행 방법', '세금계산서 늦게 발행하면 어떻게 돼', '세금계산서 안 끊어도 돼?', '간이과세자도 세금계산서 발행할 수 있어', '계약금만 받아도 세금계산서 발행해야 되나', '세금계산서 끊었는데 돈을 못 받으면 어떻게 해', '세금계산서 비용으로 어떻게 적어']) check(`A3b 챙기는 법이 아닌 물음 — ${q}`, kind(q) !== 'how:fn-invoice', kind(q))
check('A3 하는 법', kind('세금계산서는 어떻게 챙겨') === 'how:fn-invoice' && kind('세금계산서 발행은 어떻게 해') === 'how:fn-invoice', [kind('세금계산서는 어떻게 챙겨'), kind('세금계산서 발행은 어떻게 해')])
const card = invoiceResult([base({ fees: [fee({ receivedAt: '2026-12-05' })] })], ON, T)
check('A4 한 장 — 건수 · 언제까지 · 못 읽음 · 안 켬은 다르게', card.title === '세금계산서 발행할 것 1건 — 1/11까지' && card.rows[0].value.includes('1/11까지') && !invoiceResult(null, ON, T).ok && invoiceResult([], undefined, T).title.includes('챙기지 않고') && invoiceResult([], ON, T).title.includes('없어요'), card)

console.log(`taxInvoice: ${pass} passed · ${fail} failed`)
if (fail) process.exit(1)
