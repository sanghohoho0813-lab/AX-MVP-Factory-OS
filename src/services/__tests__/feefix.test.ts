/** D-1051 실수했을 때 스스로 바로잡기 — 수금 줄 · 정기 결제 금액 · 되돌린 계약 · [보냈어요] 거꾸로 · 매달 받는 날 */
const store = new Map<string, string>()
const ls = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: () => null, length: 0 }
Object.assign(globalThis, { localStorage: ls, sessionStorage: ls, window: { location: { search: '', pathname: '/', href: 'http://x/' }, localStorage: ls, sessionStorage: ls, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true } })

import type { ClientOpsRecord, FeeItem } from '../../types/clientOps'
import type { OutboundNotice } from '../outbound'
const { normalizeClientOps, withFee, withService } = await import('../clientOpsService')
const { followAmount, restOfPart, unreceive, withCashFloor } = await import('../feeFix')
const { withPartialFee } = await import('../partialFee')
const { DEFAULT_SETTINGS, chargedBefore, costInMonth, normalizeSubscription, priceIn, pricesAfter, upcomingCharges } = await import('../finance/financeCore')
const { contractCloseDraft, withContractClose } = await import('../salesContract')
const { leftToast, leftWorkOf, withLeftDropped } = await import('../leftClient')
const { withDecisionAnswer, buildDecisions } = await import('../decisions')
const { withSalesStage } = await import('../salesPipeline')
const { withNoticeSent, withNoticeUnsent } = await import('../outbound')
const { monthlySeries, withMonthly, withMonthlyDay } = await import('../monthlyFee')
const { sentNear } = await import('../outboundLog')

let pass = 0
let fail = 0
const check = (n: string, c: boolean, d?: unknown) => {
  if (c) pass++
  else {
    fail++
    console.log('✗', n, d === undefined ? '' : JSON.stringify(d).slice(0, 700))
  }
}
const T = '2027-01-20'
const AT = `${T}T03:00:00.000Z`
const fee = (over: Partial<FeeItem>): FeeItem => ({ id: 'f1', serviceKey: null, kind: 'deposit', label: '계약금', amount: 5_500_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '2027-01-10', receivedAt: null, note: '', ...over })
const rec = (fees: FeeItem[], over: Partial<ClientOpsRecord> = {}): ClientOpsRecord => normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '박한솔', status: 'active', contract: { signedAt: '2026-12-01', cashAmount: 5_500_000 }, fees, ...over } as never)
const sum = (r: ClientOpsRecord) => r.fees.reduce((n, f) => n + (f.amount ?? 0), 0)

/* 1. 일부 받은 금액을 잘못 적었다 */
const part = withPartialFee(rec([fee({})]), 'f1', 3_000_000, T)
const partRec = part!.record
const got = partRec.fees.find((f) => f.receivedAt)!
check('F1 일부 받음 — 두 줄 · 나머지 짝을 찾는다', partRec.fees.length === 2 && restOfPart(partRec, got)?.amount === 2_500_000, partRec.fees)
const fixed = followAmount(withFee(partRec, got.id, { amount: 3_500_000 }), got.id, 3_000_000)!
check('F1b 300 → 350만으로 고치면 나머지는 200만(합계 그대로)', fixed.rest === 2_000_000 && sum(fixed.record) === 5_500_000 && fixed.cash === undefined, fixed)
const all = followAmount(withFee(partRec, got.id, { amount: 5_500_000 }), got.id, 3_000_000)!
check('F1c 다 받은 것이었으면 한 줄 · 이름도 원래대로', all.record.fees.length === 1 && all.record.fees[0].label === '계약금' && all.record.fees[0].amount === 5_500_000, all.record.fees)
const back = unreceive({ ...partRec, fees: partRec.fees.map((f) => (f.id === got.id ? { ...f, note: "통장 '박영희'" } : f)) }, got.id)
check('F1d 되돌리면 처음 한 줄 · 통장에서 배운 이름도 지운다', back.joined && back.record.fees.length === 1 && back.record.fees[0].amount === 5_500_000 && back.record.fees[0].label === '계약금' && back.record.fees[0].receivedAt === null && !/박영희/.test(back.record.fees[0].note), back.record.fees)
const plain = unreceive(rec([fee({ receivedAt: '2027-01-09', note: '현금으로' })]), 'f1')
check('F1e 온전히 받은 줄은 그 줄만 · 손으로 적은 메모는 그대로', !plain.joined && plain.record.fees[0].receivedAt === null && plain.record.fees[0].note === '현금으로')

/* 2. 계약 금액 */
const cashFix = followAmount(withFee(rec([fee({})]), 'f1', { amount: 5_000_000 }), 'f1', 5_500_000)!
check("F2 계약금액 = 받을 돈 합계였으면 같이 바뀐다('아직 안 나눈 돈' 이 안 생김)", cashFix.cash === 5_000_000 && cashFix.record.contract.cashAmount === 5_000_000)
check('F2b 일부러 다르게 적어 둔 계약금액은 그대로', followAmount(withFee(rec([fee({})], { contract: { signedAt: '2026-12-01', cashAmount: 9_000_000 } as never }), 'f1', { amount: 5_000_000 }), 'f1', 5_500_000) === null)
check('F2c 줄을 더해 합계가 넘으면 계약금액도 합계로', withCashFloor(rec([fee({}), fee({ id: 'f2', amount: 1_000_000 })])).contract.cashAmount === 6_500_000)

/* 3. 정기 결제 금액이 오른 때 */
const sub = normalizeSubscription({ name: 'ChatGPT', category: 'ai', amount: 29_000, currency: 'KRW', cycle: 'monthly', billingDay: 5, startDate: '2026-10-01', createdAt: '2026-10-01T00:00:00Z' }, 's1', AT)!
const up = { ...sub, amount: 35_000, prices: pricesAfter(sub, '2027-01') }
const cost = (s: typeof sub, ym: string) => costInMonth({ subscriptions: [s], expenses: [], records: [], settings: DEFAULT_SETTINGS }, ym).total
check('F3 이번 달부터 — 지난달까지는 예전 금액', cost(up, '2026-12') === 29_000 && cost(up, '2027-01') === 35_000 && cost(up, '2027-02') === 35_000, [cost(up, '2026-12'), cost(up, '2027-01')])
const next = { ...sub, amount: 35_000, prices: pricesAfter(sub, '2027-02') }
check('F3b 다음 달부터 — 이번 달은 예전 금액', cost(next, '2027-01') === 29_000 && cost(next, '2027-02') === 35_000)
check('F3c 다가오는 결제도 그 달 금액으로', upcomingCharges([next], '2027-01-04')[0]?.sub.amount === 29_000 && upcomingCharges([next], '2027-02-04')[0]?.sub.amount === 35_000)
const twice = { ...up, amount: 40_000, prices: pricesAfter(up, '2027-03') }
check('F3d 두 번 올라도 달마다 제 금액', cost(twice, '2026-12') === 29_000 && cost(twice, '2027-02') === 35_000 && cost(twice, '2027-03') === 40_000, twice.prices)
const sameMonth = { ...up, amount: 36_000, prices: pricesAfter(up, '2027-01') }
check('F3e 같은 달에 다시 고쳐도 지난달은 처음 금액', cost(sameMonth, '2026-12') === 29_000 && cost(sameMonth, '2027-01') === 36_000 && sameMonth.prices.length === 1, sameMonth.prices)
check('F3f 잘못 적은 것이면 지난달도 새 금액 · 앞서 오른 기록은 그대로', pricesAfter(sub, '').length === 0 && pricesAfter(up, '').length === 1)
check('F3g 저장했다 읽어도 남는다 · 모르는 꼴은 버린다', normalizeSubscription(JSON.parse(JSON.stringify(up)), 's1', AT)!.prices!.length === 1 && normalizeSubscription({ ...sub, prices: [{ until: 'x', amount: 1 }, { until: '2026-12', amount: 0 }, null] }, 's1', AT)!.prices === undefined)
check('F3h 앞서 결제한 적이 있을 때만 묻는다', chargedBefore(sub, '2027-01') && !chargedBefore({ ...sub, startDate: '2027-01-01' }, '2027-01') && priceIn(sub, '2020-01').amount === 29_000)

/* 4. 계약 완료를 잘못 눌렀다 */
const lead = normalizeClientOps({ id: 'c2', companyName: '다움에너지', status: 'waiting', sales: { stage: 'closing', history: [] }, services: {} } as never)
const draft = contractCloseDraft(lead, { today: '2027-01-15', products: [{ name: '정책자금', fee: 300 }] })
const signed = withContractClose(lead, { ...draft, termYears: 1, services: ['policyFund' as never] }, '2027-01-15T03:00:00.000Z')
const started = Object.entries(signed.services).filter(([, v]) => v?.status === 'in_progress').map(([k]) => k)
const undone = withSalesStage({ ...signed, status: 'waiting' }, 'closing', '2027-01-16T03:00:00.000Z')
const w = leftWorkOf(undone)
check('F4 되돌리면 남은 돈 · 시작한 업무를 같이 묻는다', !!w && w.as === 'undone' && w.total === 3_000_000 && w.works.length === started.length && started.length > 0, { w, started })
check('F4b 알림 한 줄에도 업무 수', leftToast(undone).includes(`시작한 업무 ${started.length}개`), leftToast(undone))
const q = buildDecisions(undone, '2027-01-16', []).find((d) => d.effect.type === 'left-drop')
const cleaned = q ? withDecisionAnswer(undone, q, 'yes', [], '2027-01-16T04:00:00.000Z') : undone
check('F4c [네] 한 번에 — 돈 0 · 업무 시작 전 · 계약일 · 끝나는 날 지움', cleaned.fees.length === 0 && started.every((k) => cleaned.services[k]?.status === 'not_started' && !cleaned.services[k]?.startedAt) && !cleaned.contract.signedAt && !cleaned.contract.endsAt && !cleaned.contract.start && !cleaned.contract.cashAmount, { c: cleaned.contract, s: started.map((k) => cleaned.services[k]) })
check('F4d 무엇을 했는지 활동 기록에', cleaned.activity.some((a) => /받지 않기로 함/.test(a.text) && /시작 전으로/.test(a.text) && /계약일\(2027-01-15\) 지움/.test(a.text)), cleaned.activity.slice(0, 2))
check('F4e 다시 계약하면 오늘 날짜로(되돌린 계약의 날이 아니라)', contractCloseDraft(undone, { today: '2027-01-18' }).signedAt === '2027-01-18' && contractCloseDraft(undone, { today: '2027-01-18' }).endsAt === undefined)
const paid = { ...undone, fees: undone.fees.map((f) => ({ ...f, receivedAt: '2027-01-15' })) }
const w2 = leftWorkOf(paid)!
const kept = withLeftDropped(paid, { id: w2.id, feeIds: [], reqIds: [], works: w2.works }, '2027-01-16')
check('F4f 이미 받은 돈이 있는 계약은 계약한 날을 지우지 않는다', kept.contract.signedAt === '2027-01-15' && kept.fees.length === undone.fees.length && kept.services[started[0]]?.status === 'not_started')
const mine = withService(undone, started[0], { status: 'done' })
check('F4g 그 사이 끝낸 업무는 그대로', !leftWorkOf(mine)!.works.includes(started[0]))

/* 5. [보냈어요] 를 잘못 눌렀다 — 나중에 활동 기록에서 */
const doc = { id: 'q1', items: [{ key: 'businessRegistration', label: '사업자등록증' }], sentAt: '2027-01-10', dueOn: '' } as never
const r5 = rec([], { docRequests: [doc], notices: { 'fee:a': '2027-01-01' }, nextAction: '다시 연락', nextActionDueDate: '2027-01-20' })
const n5 = { kind: 'got', title: '받은 서류', todoId: 't1', mark: { type: 'notice', id: 'got:x', closeReqId: 'q1', closeNext: { text: '다시 연락', date: '2027-01-20' } } } as unknown as OutboundNotice
const sent = withNoticeSent(r5, n5, T, AT).record
const saved = normalizeClientOps(JSON.parse(JSON.stringify(sent)))
const line = saved.activity[0]
check('F5 활동 기록 줄에 그때 바꾼 것이 남는다(저장했다 읽어도)', line.sent?.on === T && line.sent.closed?.[0] === 'q1' && line.sent.todos?.[0] === 't1' && line.sent.next?.text === '다시 연락', line)
const later = { ...saved, phone: '010-0000-0000', notices: { ...saved.notices, 'meet:z': '2027-01-21' } } as ClientOpsRecord
const undo5 = withNoticeUnsent(later, line.id)
check('F5b [안 보냈어요] — 그 한 번만 거꾸로 · 그 뒤 고친 것은 그대로', !undo5.notices?.['got:x'] && undo5.notices?.['meet:z'] === '2027-01-21' && undo5.notices?.['fee:a'] === '2027-01-01' && !undo5.docRequests![0].closedAt && undo5.nextAction === '다시 연락' && (undo5 as { phone?: string }).phone === '010-0000-0000' && !undo5.activity.some((a) => a.id === line.id), undo5)
const againSent = { ...saved, notices: { ...saved.notices, 'got:x': '2027-01-25' }, nextAction: '새 약속' } as ClientOpsRecord
const undo6 = withNoticeUnsent(againSent, line.id)
check('F5c 그 뒤 또 보낸 안내 · 새 약속은 건드리지 않는다', undo6.notices?.['got:x'] === '2027-01-25' && undo6.nextAction === '새 약속')
check('F5d 모르는 줄이면 그대로', withNoticeUnsent(saved, 'nope') === saved)
const log = [{ id: 'a', at: AT, clientId: 'c1', companyName: '', title: '', text: '글', kind: 'got' }, { id: 'b', at: `${T}T05:00:00.000Z`, clientId: 'c1', companyName: '', title: '', text: '다른 글', kind: 'fee' }]
check('F5e 그때 보낸 글을 찾는다(다른 때 · 다른 업체 것은 아님)', sentNear(log, 'c1', AT)?.text === '글' && sentNear(log, 'c2', AT) === null && sentNear(log, 'c1', `${T}T04:00:00.000Z`) === null)

/* 6. 매달 받는 날 바꾸기 */
const m = withMonthly(rec([]), { id: 'm1', name: '자문료', amount: 500_000, day: 10, first: '2027-01', count: 4, prev: false })
const paidM = { ...m, fees: m.fees.map((f, i) => (i === 0 ? { ...f, receivedAt: '2027-01-10' } : f)) }
const moved = withMonthlyDay(paidM, 'm1', '2027-03', 25)
check('F6 고른 달부터만 · 받은 달은 그대로', moved.fees.map((f) => f.dueDate).join() === '2027-01-10,2027-02-10,2027-03-25,2027-04-25', moved.fees.map((f) => f.dueDate))
check('F6b 말일 · 짧은 달', withMonthlyDay(paidM, 'm1', '2027-02', 31).fees.map((f) => f.dueDate).join() === '2027-01-10,2027-02-28,2027-03-31,2027-04-30')
check('F6c 달 이름 · 묶음은 그대로 · 바꿀 것이 없으면 그대로', monthlySeries(moved, T)[0].fees.length === 4 && moved.fees[2].label === '자문료 3월분' && withMonthlyDay(paidM, 'm1', '2027-01', 10) === paidM)

/* D-1057 돌려준 기록이 있는 일부 입금을 되돌리면 */
{
  const part = rec([{ id: 'x-part', label: '계약금 (일부)', amount: 1_000_000, receivedAt: '2027-01-05', refunds: [{ id: 'rf1', on: '2027-01-10', amount: 500_000 }] }, { id: 'x-part-rest', label: '계약금 (나머지)', amount: 2_000_000, partOf: 'x-part' }] as never)
  const whole = unreceive(part, 'x-part')
  check('F7 돌려준 기록까지 지우고 나머지와 한 줄로 합친다(고객에게 두 줄로 안내하지 않게)', whole.joined === (restOfPart(part, part.fees[0]) !== null) && !whole.record.fees[0].refunds && (whole.joined ? whole.record.fees.length === 1 && whole.record.fees[0].amount === 3_000_000 : true), whole)
  check('F7b 합쳐진다', whole.joined, whole.record.fees)
}
console.log(`feefix: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
