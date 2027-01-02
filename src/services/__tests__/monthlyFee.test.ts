/** D-1019 매달 받는 돈 — 달마다 줄 · 말일 · 계약 끝까지 · 그만 받기 · 아직 안 온 달은 못 받은 돈이 아니다 */
import { withNewFee, withFee, normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import { countUntil, dueIn, askableFees, monthlyEnding, monthlyIncome, monthlySeries, nextFirst, renewalMonthly, withMonthly, withMonthlyAmount, withMonthlyMore, withoutMonthlyFrom, type MonthlyDraft } from '../monthlyFee'
import { feeStateOf, fundingFactsOf, lateTogether, moneyPlanOf, quietMonth } from '../feeStatus'
import { goalState } from '../goalProgress'
import { feeTotals } from '../feeMath'
import { buildClientAlerts } from '../clientOpsAlerts'
import { buildDecisions } from '../decisions'
import { normalizeNotices, outboundNotices, withNoticeSent } from '../outbound'
import { buildMoneySignals } from '../dailyBriefService'
import { revenueInMonth } from '../finance/financeCore'
import { contractCloseDraft, contractGap, withContractClose } from '../salesContract'
import { contractStageOf } from '../../types/clientOps'
import { withOfferSheet, savedOfferLine, buildOfferDoc, offerKakao } from '../offerSheet'
import { feeCommand, matchFees } from '../command/feeCommand'
import { planCommand } from '../command/router'
import { normalizeSpoken } from '../command/spoken'
import { editOutcome } from '../command/clientEditResult'
import { bulkExtrasLine, guessColumns, monthlyIn, planBulk, readTable, rowGist, rowsFromTable } from '../clientBulkPaste'
import { withPasteRow } from '../clientBulkMore'
import { duePayments, receivePayments, undoReceive } from '../duePayments'
import { buildRenewDoc, careWord, newRenew, priceText, renewNotice, renewSentOn, renewText, savedRenew, termWord, withRenewDeal, withRenewOffer } from '../renewOffer'
import { careItemFor } from '../clientCare'
import { mergeClientEdits } from '../clientMerge'
import { renewCases } from './renewCases'
import { everyCases } from './everyCases'

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log('FAIL ', name, got === undefined ? '' : JSON.stringify(got).slice(0, 900))
  }
}
const T = '2027-01-10'
const base = (over: Partial<ClientOpsRecord> = {}): ClientOpsRecord => ({ ...normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '김한솔', status: 'active' } as never), ...over })
const D: MonthlyDraft = { id: 'm1', name: '자문료', amount: 300_000, day: 25, first: '2027-01', count: 12 }

/* 날짜 */
check('말일 — 2월은 28일 · 4월은 30일', dueIn('2027-02', 31) === '2027-02-28' && dueIn('2027-04', 31) === '2027-04-30' && dueIn('2028-02', 31) === '2028-02-29' && dueIn('2027-02', 30) === '2027-02-28')
check('처음 받는 달 — 이번 달 받는 날이 지났으면 다음 달', nextFirst('2027-01-10', 25) === '2027-01' && nextFirst('2027-01-26', 25) === '2027-02' && nextFirst('2027-01-25', 25) === '2027-01' && nextFirst('2027-12-31', 5) === '2028-01')
check('계약 끝까지 몇 번 — 끝나는 날이 받는 날보다 앞이면 그 달은 빼고', countUntil('2027-01', 25, '2027-12-31') === 12 && countUntil('2027-01', 25, '2027-12-20') === 11 && countUntil('2027-01', 25, '') === 0 && countUntil('2027-01', 25, '2026-12-31') === 0)
check('지난달 치 — 12월분은 다음 해 1월에 받는다', countUntil('2027-02', 10, '2027-12-31', true) === 12)

/* 넣기 */
const r0 = base()
const r1 = withMonthly(r0, D)
check('달마다 한 줄 — 열두 번 · 이름에 달 · 받는 날 · 되풀이 저장에 남음', r1.fees.length === 12 && r1.fees[0].label === '자문료 1월분' && r1.fees[0].dueDate === '2027-01-25' && r1.fees[11].label === '자문료 12월분' && normalizeClientOps(r1 as never).fees.every((f) => f.monthly === 'm1'))
check('두 번 눌러도 한 벌', withMonthly(r1, D) === r1 && withMonthly(withMonthly(r0, D), D).fees.length === 12)
check('이름에 이미 달이 있어도 한 번만', withMonthly(r0, { ...D, name: '기장료 3월분' }).fees[0].label === '기장료 1월분')
check('금액 0 · 횟수 0 이면 그대로', withMonthly(r0, { ...D, amount: 0 }) === r0 && withMonthly(r0, { ...D, count: 0 }) === r0)
check('지난달 치 이름', withMonthly(r0, { ...D, prev: true }).fees[0].label === '자문료 12월분')
check('활동 기록 한 줄', r1.activity.filter((a) => a.text.includes('매달 받는 돈')).length === 1)

/* 아직 안 온 달 */
const funding = fundingFactsOf([])
check('1월 10일 — 못 받은 돈 0 · 미수금 0 · 예정 360만', feeTotals(r1.fees, funding, T).unpaidGross === 0 && moneyPlanOf(r1, T).now === 0 && moneyPlanOf(r1, T).scheduled === 3_600_000)
check('오늘 화면 돈 — 아직 안 온 달은 받을 돈에 안 셈', buildMoneySignals([r1], T).scheduled.count === 0 && buildMoneySignals([r1], '2027-01-25').scheduled.count === 1 && buildMoneySignals([r1], '2027-01-26').overdue.count === 1)
const plain = withNewFee(base(), { kind: 'interim', label: '중도금', amount: 1_000_000, dueDate: '2027-03-01' })
check('한 번 받는 돈은 예전 그대로(앞날이어도 못 받은 계약금액)', feeTotals(plain.fees, funding, T).unpaidGross === 1_000_000 && buildMoneySignals([plain], T).scheduled.count === 1)
check('매출 예상 — 1월 30만 · 2월 30만', revenueInMonth([r1], '2027-01', T).expected === 300_000 && revenueInMonth([r1], '2027-02', T).expected === 300_000)

/* 알림 — 쏟아지지 않게 */
const notesOn = (r: ClientOpsRecord, d: string) => outboundNotices([r], d).filter((n) => n.kind === 'fee')
const alertsOn = (r: ClientOpsRecord, d: string) => buildClientAlerts(r, d).filter((a) => a.kind === 'payment_overdue' || a.kind === 'payment_due_soon')
check('받는 날 앞뒤 며칠은 조용 — 문구 · 경고 · 확인할 것 0', ['2027-01-23', '2027-01-25', '2027-01-27'].every((d) => notesOn(r1, d).length === 0 && alertsOn(r1, d).length === 0 && buildDecisions(r1, d, []).every((x) => x.kind !== 'money')))
check('사흘 지나도 안 들어오면 한 줄', notesOn(r1, '2027-01-28').length === 1 && alertsOn(r1, '2027-01-28').length === 1 && buildDecisions(r1, '2027-01-28', []).filter((x) => x.kind === 'money').length === 1, { n: notesOn(r1, '2027-01-28'), a: alertsOn(r1, '2027-01-28') })
const feb = '2027-03-01'
const late = notesOn(r1, feb)
check('두 달 밀려도 한 줄 — 1월분 · 2월분 60만원', late.length === 1 && late[0].title.startsWith('자문료 1월분 · 2월분 60만원') && late[0].text.includes('자문료 1월분 · 2월분 60만원') && alertsOn(r1, feb).length === 1 && alertsOn(r1, feb)[0].title.includes('1월분 · 2월분'), { late, a: alertsOn(r1, feb) })
const five = notesOn(r1, '2027-05-30')
check('다섯 달이면 묶어서', five.length === 1 && five[0].title.startsWith('자문료 1월분 ~ 5월분 5번 150만원'), five)
check('한 달 받으면 다음 달부터', notesOn(withFee(r1, r1.fees[0].id, { receivedAt: '2027-02-02' }), feb)[0]?.title.startsWith('자문료 2월분 30만원'))
check('조용한 며칠 — 한 번 받는 돈은 아님', !quietMonth({ dueDate: '2027-01-25', receivedAt: null }, '2027-01-26'))

/* 묶음 */
const s1 = monthlySeries(r1, T)[0]
check('묶음 — 이름 · 금액 · 받는 날 · 다음', s1.name === '자문료' && s1.amount === 300_000 && s1.day === 25 && s1.got === 0 && s1.due.length === 0 && s1.next?.dueDate === '2027-01-25' && s1.last === '2027-12-25')
check('말일 묶음은 말일로 읽음', monthlySeries(withMonthly(r0, { ...D, day: 31 }), T)[0].day === 31 && monthlySeries(withMonthly(r0, { ...D, day: 30 }), T)[0].day === 30)
check('지난달 치 묶음', monthlySeries(withMonthly(r0, { ...D, prev: true }), T)[0].prev === true && s1.prev === false)

/* 고치기 */
const up = withMonthlyAmount(withFee(r1, r1.fees[0].id, { receivedAt: '2027-01-25' }), 'm1', '2027-03', 400_000)
check('3월부터 금액 — 받은 달 · 2월은 그대로', up.fees[0].amount === 300_000 && up.fees[1].amount === 300_000 && up.fees[2].amount === 400_000 && up.fees[11].amount === 400_000 && monthlySeries(up, '2027-03-01')[0].amount === 400_000)
const stop = withoutMonthlyFrom(withFee(r1, r1.fees[4].id, { receivedAt: '2027-01-05' }), 'm1', '2027-04')
check('4월부터 그만 — 앞의 못 받은 달 · 미리 받은 5월은 남음', stop.fees.length === 4 && stop.fees.some((f) => f.label === '자문료 5월분'), stop.fees.map((f) => f.label))
const more = withMonthlyMore(r1, 'm1', 12, T)
check('이어 넣기 — 다음 해 1월분부터 · 두 번 눌러도 이어서', more.fees.length === 24 && more.fees[12].dueDate === '2028-01-25' && more.fees[23].dueDate === '2028-12-25')
check('미리 고친 달이 있어도 이어 넣기는 마지막 날 다음부터', withMonthlyMore(withFee(r1, r1.fees[11].id, { dueDate: '2027-12-28' }), 'm1', 1, T).fees[12].dueDate.startsWith('2028-01'))

/* 계약 금액 칸 */
const cash = (n: number | null, r = base()) => ({ ...r, contract: { ...r.contract, cashAmount: n } })
check('계약 금액 칸 — 안 적었으면 그대로 · 넘치면 합계로 · 그만 받으면 뺀 만큼', withMonthly(cash(null), D).contract.cashAmount === null && withMonthly(cash(1_000_000), D).contract.cashAmount === 3_600_000 && contractGap(withoutMonthlyFrom(withMonthly(cash(1_000_000), D), 'm1', '2027-04')) === null)

/* 끝나 갈 때 */
const signed = (end: string) => { const r = withMonthly(base(), D); return { ...r, contract: { ...r.contract, signedAt: '2027-01-02', endsAt: end } } }
check('마지막 달이 30일 안 · 계약 끝을 모르면 이어 받을지 묻는다', monthlyEnding(signed(''), '2027-12-01').length === 1 && monthlyEnding(signed(''), '2027-11-01').length === 0 && monthlyEnding(signed(''), '2028-03-10').length === 0)
check('계약이 같이 끝나면 재계약 줄이 묻는다', monthlyEnding(signed('2027-12-31'), '2027-12-10').length === 0 && renewalMonthly(signed('2027-12-31'), '2028-12-31', '2027-12-10')[0]?.count === 12)
check('끝난 · 보관한 업체는 안 물음', monthlyEnding({ ...signed(''), status: 'completed' }, '2027-12-10').length === 0 && monthlyEnding({ ...signed(''), archivedAt: '2027-02-01' }, '2027-12-10').length === 0)
check('매달 들어오는 돈 합', monthlyIncome([r1, withMonthly(base({ id: 'c2' }), { ...D, id: 'm2', amount: 500_000 }), { ...r1, status: 'completed' }], T).amount === 800_000)

/* 물어볼 돈 */
check("'받았어' — 받을 날이 된 달 · 없으면 다음 달 하나", askableFees(r1, T).length === 1 && askableFees(r1, feb).length === 2)
const cl = [{ id: 'c1', companyName: '한솔테크(주)' }]
const say = (t: string, d: string) => { const c = feeCommand(t, cl); return c ? matchFees(c, r1, d) : null }
check('말로 — 자문료 받았어 → 1월분 하나', say('한솔테크 자문료 받았어', '2027-01-26')?.picked?.label === '자문료 1월분' && say('한솔테크 자문료 입금 처리해 줘', '2027-01-26')?.exact === true)
check('말로 — 두 달 밀렸으면 고르게 · 2월분이라고 하면 그 달', (say('한솔테크 자문료 받았어', feb)?.choices.length ?? 0) === 2 && say('한솔테크 자문료 2월분 받았어', feb)?.picked?.label === '자문료 2월분')
const withRest = withNewFee(r1, { kind: 'interim', label: '잔금', amount: 5_000_000, dueDate: '2027-01-20' })
const rest = feeCommand('한솔테크 잔금 받았어', cl)
check('말로 — 잔금은 매달 돈이 아니라 잔금', !!rest && matchFees(rest, withRest, '2027-01-26').picked?.label === '잔금')

/* 제안서 → 계약 */
const pre = base({ status: 'waiting' })
const offered = withOfferSheet(pre, { heard: [], lines: [{ name: '정책자금 컨설팅', scope: '', fee: 350 }, { name: '월 자문', scope: '달마다 방문', fee: 30, monthly: true }], terms: '계약할 때 절반 · 마칠 때 절반' })
const doc = buildOfferDoc(offered, { heard: [], lines: offered.sales!.proposal!.lines!, terms: '' }, T, { line: '한빛', phone: '', intro: '' })
check('제안서 — 매달 30만원은 합계에 더하지 않고 따로', offerKakao(doc).includes('월 자문 — 달마다 방문 (매달 30만원)') && offerKakao(doc).includes('합계 350만원 + 매달 30만원') && savedOfferLine(offered).includes('350만원 + 매달 30만원'), offerKakao(doc))
check('저장된 제안을 다시 읽어도 매달', normalizeClientOps(offered as never).sales?.proposal?.lines?.[1].monthly === true)
const dr = contractCloseDraft(offered, { today: T })
const ml = dr.lines.find((l) => l.monthly)
check('계약 완료 창 — 절반 나누기는 한 번 받는 돈만 · 매달 줄은 받는 날을 비워 둠', dr.lines.filter((l) => !l.monthly).length === 2 && ml?.label === '월 자문' && ml.amount === 300_000 && ml.monthly?.day === null, dr.lines)
const ready = { ...dr, termYears: 1, lines: dr.lines.map((l) => (l.monthly ? { ...l, monthly: { ...l.monthly, day: 25 } } : l)) }
const closed = withContractClose(offered, ready)
const mon = closed.fees.filter((f) => f.monthly)
check('저장 — 계약 기간(1년) 끝까지 열두 줄 · 계약 금액 = 받을 돈 합', contractStageOf(closed.status) === 'signed' && mon.length === 12 && mon[0].label === '월 자문 1월분' && mon[11].dueDate === '2027-12-25' && closed.contract.cashAmount === 3_500_000 + 3_600_000 && contractGap(closed) === null, { n: mon.length, c: closed.contract, last: mon[11] })
const twice = withContractClose(closed, ready)
check('답을 못 받고 다시 눌러도 한 벌', twice.fees.length === closed.fees.length && contractGap(twice) === null, twice.fees.map((f) => f.label))
const reDraft = contractCloseDraft({ ...closed, status: 'waiting' }, { today: T })
const reopened = withContractClose({ ...closed, status: 'waiting' }, { ...reDraft, lines: [{ label: '월 자문', amount: 300_000, monthly: { id: 'other', day: 25 } }] })
check('계약을 되돌렸다 다시 저장해도 같은 매달 돈은 또 안 들어감', reopened.fees.filter((f) => f.monthly).length === 12 && (reDraft.notes ?? []).some((n) => n.includes('월 자문 매달')), reDraft.notes)
const second = withContractClose(withFee(closed, mon[0].id, { receivedAt: '2027-01-25' }), { ...contractCloseDraft(closed, { today: '2027-02-01', products: [{ name: '기장', fee: 10, monthly: true }] }), lines: [{ label: '기장', amount: 100_000, monthly: { id: 'm9', day: 5 } }] })
check('추가 계약의 매달 돈 — 앞 계약 금액에 더한 만큼만', second.fees.filter((f) => f.monthly === 'm9').length === 12 && contractGap(second) === null, { n: second.fees.filter((f) => f.monthly === 'm9').length, g: contractGap(second), e: second.contract.endsAt })
check('기간을 모르면 열두 번', withContractClose(offered, { ...ready, termYears: 0 }).fees.filter((f) => f.monthly).length === 12)
check('받는 날을 안 고른 매달 줄은 넣지 않는다', withContractClose(offered, dr).fees.every((f) => !f.monthly))
check('영업자 수수료 — 달마다도', withContractClose(offered, { ...ready, agentName: '최영업', agentRatePct: 10 }).fees.filter((f) => f.monthly).every((f) => f.agentFee === 30_000 && f.agentName === '최영업'))
check('상태 읽기 — 아직 안 온 달은 예정', feeStateOf(mon[3], T, funding) === 'scheduled')

/* 말로 넣기 */
const names = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c2', companyName: '한빛세무법인' }, { id: 'c3', companyName: '미래상사' }]
const plan = (q: string) => {
  const p = planCommand(normalizeSpoken(q), { today: T, clients: names })
  if (!p) return 'null'
  if (p.kind !== 'client-edit') return p.kind
  const m = p.cmd.monthly
  return p.cmd.field === 'monthlyFee' && m ? `${p.cmd.clientId}|${m.name}|${m.amount}|${m.day}|${m.months ?? '-'}|${p.cmd.ask ? '한 번' : '바로'}` : `client-edit:${p.cmd.field}`
}
const SAYS: [string, string | RegExp][] = [
  ['한솔테크 자문료 매달 25일 30만 원 받기로 했어', 'c1|자문료|300000|25|-|한 번'],
  ['미래상사 기장료 매달 말일에 15만원 넣어 줘', 'c3|기장료|150000|31|-|한 번'],
  ['미래상사 월 자문 매월 10일 50만원씩 받기로 했어요', 'c3|자문료|500000|10|-|한 번'],
  ['한솔테크 자문료 매달 5일에 330,000원 들어오기로 했어', 'c1|자문료|330000|5|-|한 번'],
  ['한솔테크 자문료 6개월 동안 매달 25일 30만원 받기로 했어', 'c1|자문료|300000|25|6|한 번'],
  ['한솔테크 자문료 매달 25일 30만원 1년 계약했어', 'c1|자문료|300000|25|12|한 번'],
  ['한빛세무법인 기장료 매달 20일 20만원 받기로 했어', 'c2|기장료|200000|20|-|한 번'],
  ['한솔테크 자문료 매달 30만원 받기로 했어', 'c1|자문료|300000|null|-|한 번'],
  // 이 일이 아닌 말 — 예전 그대로
  ['한솔테크 자문료 매달 얼마 받아?', /^(?!c1)/],
  ['한솔테크 자문료 매달 25일에 청구하라고 알려 줘', 'todo'],
  ['매달 25일 한솔테크 자문료 입금 확인 일정에 넣어 줘', 'todo'],
  ['한솔테크 자문료 받았어', 'fee'],
  ['기장료 매달 10만원 나가', /^(?!c)/],
  ['한솔테크 계약금 300만원 받기로 했어', /^(?!c1\|)/],
  ['한솔테크 매달 25일 미팅 넣어 줘', 'todo'],
]
for (const [q, want] of SAYS) {
  const got = plan(q)
  check(`말 — ${q}`, typeof want === 'string' ? got === want : want.test(got), got)
}
const cmdOf = (q: string) => { const p = planCommand(normalizeSpoken(q), { today: T, clients: names }); return p?.kind === 'client-edit' ? p.cmd : null }
const out = editOutcome(cmdOf('한솔테크 자문료 매달 25일 30만 원 6개월 동안 받기로 했어')!, r0)
check('말로 넣기 — 달마다 여섯 줄 · 되돌리면 0', out.type === 'write' && out.next.fees.length === 6 && out.next.fees.every((f) => f.monthly) && out.revert(out.next).fees.length === 0, out)
const ask0 = editOutcome(cmdOf('한솔테크 자문료 매달 30만 원 받기로 했어')!, r0)
check('말로 — 며칠인지 모르면 넣지 않고 물어본다', ask0.type === 'info' && ask0.result.title.includes('며칠'))
const dup = editOutcome(cmdOf('한솔테크 자문료 매달 25일 30만 원 받기로 했어')!, { ...r1, fees: r1.fees.map((f) => ({ ...f, dueDate: f.dueDate.replace('2027', '2099') })) })
check('말로 — 이미 매달 받고 있으면 또 넣지 않는다', dup.type === 'info' && dup.result.title.includes('이미'))

/* 한 번에 확인 */
const store = new Map<string, ClientOpsRecord>()
const rA = withMonthly(base({ id: 'a', companyName: '가나' }), { ...D, id: 'ma' })
const rB = withNewFee(withMonthly(base({ id: 'b', companyName: '나다' }), { ...D, id: 'mb', amount: 500_000, day: 5 }), { kind: 'deposit', label: '계약금', amount: 1_000_000, dueDate: '2027-01-20' })
const rC = { ...withMonthly(base({ id: 'c', companyName: '다라' }), { ...D, id: 'mc' }), archivedAt: '2027-02-01' }
for (const r of [rA, rB, rC]) store.set(r.id, r)
const fakeEdit = (async (_w: string | null, id: string, f: (r: ClientOpsRecord) => ClientOpsRecord | null) => {
  if (id === 'zz') throw new Error('끊겼어요')
  const cur = store.get(id)!
  const nx = f(cur) ?? cur
  store.set(id, nx)
  return nx
}) as never
const list = duePayments([rA, rB, rC], '2027-02-06')
check('한 번에 확인 — 받을 날이 된 것만 · 먼저 받을 날 차례 · 보관한 업체는 없음', list.map((x) => `${x.clientId}:${x.label}`).join(' ') === 'b:자문료 1월분 b:계약금 a:자문료 1월분 b:자문료 2월분', list.map((x) => `${x.clientId}:${x.label}`))
await (async () => {
  const picks = [...list.map((x) => ({ clientId: x.clientId, clientName: x.clientName, feeId: x.feeId, amount: x.amount, on: x.dueDate })), { clientId: 'zz', clientName: '못 읽는 곳', feeId: 'f', amount: 1, on: T }]
  const d = await receivePayments(null, picks, undefined, fakeEdit)
  check('한 번에 확인 — 업체마다 저장 · 합계 · 안 된 곳은 이름으로', d.wrote.length === 4 && d.total === 2_300_000 && d.failed.length === 1 && d.failed[0].clientName === '못 읽는 곳' && store.get('b')!.fees.filter((f) => f.receivedAt).length === 3, d)
  const again = await receivePayments(null, picks.slice(0, 4), undefined, fakeEdit)
  check('다시 눌러도 — 이미 적힌 것은 그대로(활동 기록도 한 번)', again.wrote.length === 0 && again.already === 4 && store.get('b')!.activity.filter((a) => a.kind === 'fee_received').length === 3)
  // 그 사이 사람이 날을 고친 줄은 되돌리지 않는다
  const b = store.get('b')!
  store.set('b', { ...b, fees: b.fees.map((f) => (f.label === '계약금' ? { ...f, receivedAt: '2027-01-22' } : f)) })
  await undoReceive(null, d, fakeEdit)
  check('되돌리기 — 우리가 적은 것만(그 사이 고친 날은 둔다)', store.get('a')!.fees.every((f) => !f.receivedAt) && store.get('b')!.fees.filter((f) => f.receivedAt).map((f) => f.label).join() === '계약금')
})()

{
  const sender = { line: '', phone: '', intro: '' }
  const only = buildOfferDoc(base({ status: 'waiting' }), { heard: [], lines: [{ name: '세무 자문', scope: '', fee: 30, monthly: true }], terms: '' }, T, sender)
  const both = buildOfferDoc(base({ status: 'waiting' }), { heard: [], lines: [{ name: '정관 정비', scope: '', fee: 150 }, { name: '세무 자문', scope: '', fee: 30, monthly: true }], terms: '' }, T, sender)
  check("제안서 — 매달 받는 일만 있으면 '마치면 …' 줄 없음 · 섞이면 그대로", only.steps.length === 3 && !only.steps.some((x) => x.includes('마치면')) && both.steps.length === 4)
}

/* 엑셀 옮겨 오기 */
const table = (rows: string[][]) => {
  const t = readTable(rows.map((r) => r.join('\t')).join('\n'))
  const g = guessColumns(t.cells, null)
  return rowsFromTable(t.cells, { ...g, units: [], tableUnit: t.unit }, T)
}
const LIST = [
  ['회사명', '대표', '연락처', '구분', '계약일', '월 자문료(만원)', '결제일', '미수금(만원)'],
  ['가온정밀', '강가온', '010-1000-0001', '계약', '2026.7.1', '30', '25일', '60'],
  ['나래푸드', '남나래', '010-1000-0002', '계약', '2026.7.1', '50', '매월 말일', ''],
  ['다솜테크', '도다솜', '010-1000-0003', '계약', '2026.7.1', '20', '', ''],
  ['라온물류', '류라온', '010-1000-0004', '가망', '', '30', '10일', ''],
  ['마루건설', '문마루', '010-1000-0005', '종료', '2024.1.5', '30', '10일', ''],
]
const got = table(LIST)
check('옮겨 오기 — 월 자문료 · 결제일(25일 · 말일)을 매달 받는 돈으로 읽음', got.rows.map((r) => `${r.more.monthly}/${r.more.monthlyLabel}/${r.more.payDay}`).join(' ') === '300000/자문료/25 500000/자문료/31 200000/자문료/null 300000/자문료/10 300000/자문료/10', got.rows.map((r) => `${r.more.monthly}/${r.more.monthlyLabel}/${r.more.payDay}`))
const pb = planBulk(got.rows, [], T)
const mi = monthlyIn(pb.add, null)
check('옮겨 오기 미리 보기 — 계약 고객만 · 받는 날이 없는 곳은 따로', mi.day === 2 && mi.noDay === 1 && mi.amount === 800_000 && rowGist(got.rows[0]).includes('자문료 매달 25일 300,000원') && bulkExtrasLine(got.rows).includes('매달 받는 돈 5곳'), { mi, g: rowGist(got.rows[0]) })
const put = (i: number, over: Partial<ClientOpsRecord> = {}, monthly = true) => withPasteRow(base({ id: `p${i}`, contactPhone: '', representativeName: '', ...over }), got.rows[i], { today: T, at: '2027-01-10T01:00:00Z', created: true, monthly }).record
const p0 = put(0)
check('옮겨 오기 — 다음 받는 날부터 열두 줄 + 미수금 한 줄(두 번 세지 않음)', p0.fees.filter((f) => f.monthly).length === 12 && p0.fees.find((f) => f.monthly)?.dueDate === '2027-01-25' && p0.fees.filter((f) => !f.monthly).length === 1 && p0.fees.find((f) => !f.monthly)?.amount === 600_000, p0.fees.map((f) => f.label))
const memoOf = (r: ClientOpsRecord) => JSON.stringify(r)
check('옮겨 오기 — 받는 날을 모르면 · 끄면 메모로', !put(2).fees.length && memoOf(put(2)).includes('매달 200,000원') && put(0, {}, false).fees.every((f) => !f.monthly) && memoOf(put(0, {}, false)).includes('매달 25일 300,000원'))
check('옮겨 오기 — 잠재고객 · 끝난 고객은 메모로만', !put(3, { status: 'waiting' }).fees.length && !put(4, { status: 'completed' }).fees.length && memoOf(put(3, { status: 'waiting' })).includes('매달 10일 300,000원'))
const againP = withPasteRow(p0, got.rows[0], { today: T, at: '2027-01-11T01:00:00Z', monthly: true })
check('옮겨 오기 — 같은 목록을 또 넣어도 한 벌', againP.record.fees.length === p0.fees.length && againP.filled.length === 0, { n: againP.record.fees.length, f: againP.filled })


/* ── 독립 검토에서 나온 것 ── */
{
  const cl = [{ id: 'c1', companyName: '한솔테크' }]
  const say = (t: string) => {
    const c = planCommand(normalizeSpoken(t), { today: T, clients: cl } as never)
    const cmd = (c as { cmd?: { monthly?: { amount: number; day: number | null; months?: number; from?: number | 'next'; until?: number } } } | null)?.cmd?.monthly
    return cmd ? [cmd.amount, cmd.day, cmd.months ?? '', cmd.from ?? '', cmd.until ?? ''].join('/') : ''
  }
  const TABLE: [string, string][] = [
    ['한솔테크 1월 25일에 자문료 300만 원 받기로 했어', ''],
    ['한솔테크 3월 5일 컨설팅 계약 500만 원 받기로 했어', ''],
    ['한솔테크 자문료 1월 25일 30만 원 넣어 줘', ''],
    ['한솔테크 자문료 연 360만 원 매달 25일 받기로 했어', ''],
    ['한솔테크 자문료 1년에 360만 원 매달 25일 받기로 했어', ''],
    ['한솔테크 계약금 300만 원 받고 자문료 매달 25일 30만 원 받기로 했어', ''],
    ['한솔테크 3개월 뒤부터 자문료 매달 25일 30만 원 받기로 했어', ''],
    ['한솔테크 자문료 두 달에 한 번 30만 원 받기로 했어', ''],
    ['한솔테크 자문료 매달 25일 30만 원 받기로 했어', '300000/25///'],
    ['한솔테크 3월부터 자문료 매달 25일 30만 원 받기로 했어', '300000/25//3/'],
    ['한솔테크 자문료 1월 5일부터 매달 25일 30만 원 받기로 했어', '300000/25//1/'],
    ['한솔테크 자문료 1월 5일부터 매달 30만 원 받기로 했어', '300000///1/'],
    ['한솔테크 다음 달부터 자문료 매달 말일 30만 원 받기로 했어', '300000/31//next/'],
    ['한솔테크 자문료 매달 25일 30만 원 6월까지 받기로 했어', '300000/25///6'],
    ['한솔테크 자문료 매달 25일 30만 원 6번 받기로 했어', '300000/25/6//'],
    ['한솔테크 자문료 매달 25일 30만 1년 계약했어', '300000/25/12//'],
    ['한솔테크 자문료 한 달에 30만 원 25일에 받기로 했어', '300000/25///'],
    ['한솔테크 기장료 월 15만 5천 원 말일에 받기로 했어', '155000/31///'],
    ['한솔테크 자문료 월 30만 원 25일에 받기로 했어', '300000/25///'],
  ]
  for (const [t, want] of TABLE) check(`말 — ${t}`, say(t) === want, say(t))

  const cmdOf = (t: string) => (planCommand(normalizeSpoken(t), { today: T, clients: cl } as never) as unknown as { cmd: never }).cmd
  const r0 = { ...base({ companyName: '한솔테크' }), contract: { ...base().contract, cashAmount: 5_000_000 } }
  const out = editOutcome(cmdOf('한솔테크 3월부터 자문료 매달 25일 30만 원 6월까지 받기로 했어'), r0)
  const w = out.type === 'write' ? out : null
  check('3월부터 6월까지 → 네 번', !!w && w.next.fees.length === 4 && w.next.fees[0].dueDate === '2027-03-25' && w.next.fees[3].dueDate === '2027-06-25', out)
  const back = w ? w.revert(w.next) : r0
  check('되돌리면 계약 금액 · 활동 기록까지 처음대로', JSON.stringify([back.fees, back.activity, back.contract]) === JSON.stringify([r0.fees, r0.activity, r0.contract]), [back.contract.cashAmount, back.activity.length])
  const got = w ? withFee(w.next, w.next.fees[0].id, { receivedAt: '2027-03-25' }) : r0
  check('그 사이 받은 달이 있으면 그 줄은 남긴다', !!w && w.revert(got).fees.length === 1)
  const twice = editOutcome(cmdOf('한솔테크 3월부터 자문료 매달 25일 30만 원 6월까지 받기로 했어'), r0)
  check('답을 못 받고 다시 말해도 같은 줄(한 벌)', !!w && twice.type === 'write' && twice.next.fees.map((f) => f.id).join() === w.next.fees.map((f) => f.id).join())
  const ended = editOutcome(cmdOf('한솔테크 자문료 매달 25일 30만 원 받기로 했어'), { ...r0, contract: { ...r0.contract, endsAt: '2027-01-19' } as never })
  check('계약이 첫 받는 날 전에 끝나면 넣지 않고 묻는다', ended.type === 'info' && /끝나서/.test(ended.result.title), ended)

  const s12 = withMonthly(base(), D)
  const paid1 = withFee(s12, s12.fees[0].id, { receivedAt: '2027-01-25' })
  const m1 = matchFees({ words: ['자문료'], amount: null }, paid1, '2027-01-27')
  const m2 = matchFees({ words: ['자문료'], amount: null, month: 1 }, paid1, '2027-01-27')
  check('이미 받은 달을 또 말해도 다음 달을 바로 적지 않는다(한 번 누르게)', !m1.exact && !m2.exact, [m1.exact, m2.exact])
  check('받는 날 당일도 한 번에 확인 목록에 나온다', duePayments([s12], '2027-01-25').length === 1 && duePayments([s12], '2027-01-24').length === 0)
  const late = lateTogether(s12.fees[0], s12.fees, '2027-02-25')
  check('막 받는 날이 된 달은 밀렸다고 같이 말하지 않는다', late.amount === 300_000 && lateTogether(s12.fees[0], s12.fees, '2027-02-28').amount === 600_000, late)
  const moved = { ...s12, fees: s12.fees.map((f, i) => (i === 5 ? { ...f, dueDate: '2027-06-28' } : i === 11 ? { ...f, dueDate: '2028-01-05' } : f)) }
  const sm = monthlySeries(moved, T)[0]
  const ext = withMonthlyMore(moved, 'm1', 2, T)
  check('한 달의 날만 옮겨도 묶음은 25일 그대로 · 이어 넣기는 다음 달부터', sm.day === 25 && !sm.prev && ext.fees.slice(-2).map((f) => `${f.label}=${f.dueDate}`).join() === '자문료 1월분=2028-01-25,자문료 2월분=2028-02-25', [sm.day, sm.prev, ext.fees.slice(-2).map((f) => [f.label, f.dueDate])])
  const d30 = monthlySeries(withMonthly(base(), { ...D, day: 30 }), T)[0]
  check('30일에 받는 묶음은 2월이 28일이어도 30일', d30.day === 30, d30.day)
  const ag = { ...s12, fees: s12.fees.map((f) => ({ ...f, agentFee: 30_000, agentName: '최영업' })) }
  check('이어 넣는 달에도 영업자 몫 · 금액을 올리면 같은 비율로(이미 준 달은 그대로)', withMonthlyMore(ag, 'm1', 1, T).fees.slice(-1)[0].agentFee === 30_000 && withMonthlyAmount(ag, 'm1', '2027-06', 400_000).fees[5].agentFee === 40_000 && withMonthlyAmount({ ...ag, fees: ag.fees.map((f) => ({ ...f, agentPaidAt: '2027-01-02' })) }, 'm1', '2027-06', 400_000).fees[5].agentFee === 30_000)
  const mg = withMonthly(base({ companyName: '한솔테크' }), { ...D, name: '관리 수수료' })
  const dueSay = editOutcome(cmdOf('한솔테크 관리 수수료 3월분 3월 28일에 들어온대'), mg)
  check('받기로 한 날 — 말한 달만 바꾼다', dueSay.type === 'write' && dueSay.next.fees[2].dueDate === '2027-03-28' && dueSay.next.fees[0].dueDate === '2027-01-25', dueSay)
  const two = { ...s12, fees: s12.fees.map((f, i) => (i < 2 ? { ...f, receivedAt: f.dueDate } : f)) }
  check('맡긴 일(돈) — 아직 안 온 달은 남은 돈이 아니다 · 한 번도 안 받았으면 끝난 것이 아니다', goalState({ what: 'money' } as never, two, '2027-02-26').done && !goalState({ what: 'money' } as never, s12, T).done, [goalState({ what: 'money' } as never, two, '2027-02-26'), goalState({ what: 'money' } as never, s12, T)])
  const bill = guessColumns([['업체명', '잔금', '청구일'], ['한솔테크', '3,000,000', '2026-12-05']]).columns
  const both = guessColumns([['업체명', '청구일', '입금일', '잔금'], ['한솔테크', '2026-12-01', '2026-12-05', '3,000,000']]).columns
  check('엑셀 — 청구일은 입금한 날이 아니다 · 입금일 칸이 따로 있으면 그 칸', bill[2] !== 'paid' && both[2] === 'paid' && both[1] !== 'paid', [bill, both])
}

/* D-1105 재계약 제안서 */
{
  const DAY = '2027-02-10'
  // 2026.3.2 ~ 2027.3.1 계약 · 매달 33만원 25일(2026-03 ~ 2027-02) · 2월 것만 아직
  let r = base({ contract: { signedAt: '2026-03-02', kind: 'cash', cashAmount: 3_960_000, policies: [], note: '', endsAt: '2027-03-01' } as never, contactPhone: '010-1111-2222' })
  r = withMonthly(r, { ...D, amount: 330_000, first: '2026-03', count: 12 })
  r = { ...r, fees: r.fees.map((f) => (f.dueDate < DAY ? { ...f, receivedAt: f.dueDate } : f)) }
  const o = newRenew(r, DAY)
  check('재계약 제안 — 끝나는 다음 날부터 · 같은 1년 · 지금 금액에서', o.from === '2027-03-02' && o.end === '2028-03-01' && o.monthly.length === 1 && o.monthly[0].amount === 330_000 && termWord(o.from, o.end) === '1년', o)
  const want = { ...o, monthly: [{ ...o.monthly[0], amount: 400_000 }], once: [{ id: 'c1', name: ' 가업승계 계획 ', amount: 5_000_000 }, { id: 'c2', name: '', amount: 100 }], done: ['벤처인증 마무리'], next: ['법인세 신고 전에 빠진 것 확인'] }
  const kept = normalizeClientOps(JSON.parse(JSON.stringify(withRenewOffer(r, want, DAY))))
  check('재계약 제안 — 저장하고 다시 읽어도 그대로(이름 없는 비용은 뺀다)', savedRenew(kept)?.monthly[0].amount === 400_000 && savedRenew(kept)?.once.length === 1 && savedRenew(kept)?.once[0].name === '가업승계 계획' && savedRenew(kept)?.done[0] === '벤처인증 마무리' && savedRenew(kept)?.at === DAY, kept.contract.renewal)
  check('재계약 제안 — 같은 것을 또 저장하면 기록 그대로', withRenewOffer(kept, { ...savedRenew(kept)! }, '2027-02-11') === kept)
  check('재계약 제안 — 그 사이 끝나는 날이 바뀌었으면 지난 것', savedRenew({ contract: { ...kept.contract, endsAt: '2027-06-30' } }) === null && withRenewOffer({ ...kept, contract: { ...kept.contract, endsAt: '2027-06-30' } }, want, DAY).contract.renewal === kept.contract.renewal)
  const doc = buildRenewDoc(r, want, DAY, '박서연')
  const text = renewText(doc)
  check('재계약 제안 글 — 매달 · 한 번 · 반올림 0', text.includes('- 자문료: 매달 40만원') && text.includes('- 가업승계 계획: 500만원') && renewText(buildRenewDoc(r, { ...want, monthly: [{ ...want.monthly[0], amount: 335_500 }] }, DAY, '')).includes('매달 335,500원'), text)
  check("재계약 제안 글 — 금액을 비우면 '금액 협의' · 적은 것이 없어도", renewText(buildRenewDoc(r, { ...want, monthly: [], once: [] }, DAY, '')).includes('- 금액 협의') && priceText(null) === '금액 협의')
  check('재계약 제안 글 — 신고 · 신청을 우리가 해 드린다고 하지 않는다', careWord('법인세 신고') === '법인세 신고 전에 빠진 것 확인' && careWord('중진공 신성장기반자금 첫 신청(1/4 ~ 1/5)').endsWith('— 미리 준비') && careWord('새 재무제표로 다시 진단') === '새 재무제표로 다시 진단')
  // 보냄 → 7일 쉬었다가 '어떻게 하기로' → 연락했어요로도 미뤄짐
  const care = (x: ClientOpsRecord, t: string) => careItemFor(x, t)
  check('재계약 줄 — 보내기 전', care(kept, DAY)?.reason === 'renewal' && !care(kept, DAY)?.text.includes('보냄'))
  const sent = withNoticeSent(kept, renewNotice(kept, text), DAY)
  check('재계약 제안서를 보내면 7일 쉰다 · 그 뒤 어떻게 하기로 하셨는지', renewSentOn(sent.record) === DAY && care(sent.record, '2027-02-16') === null && !!care(sent.record, '2027-02-17')?.text.startsWith('2/10 재계약 제안서 보냄'), care(sent.record, '2027-02-17'))
  check('재계약 제안서 — 되돌리면 다시 · 저장을 다듬어도 기록이 남는다', renewSentOn(sent.undo(sent.record)) === '' && normalizeNotices(sent.record.notices).notices?.['renew:2027-03-01'] === DAY)
  const late = withNoticeSent(kept, renewNotice(kept, text), '2027-03-28')
  check('끝난 뒤 늦게 보냈어도 목록에서 빠지는 날(끝나고 30일)을 넘겨 쉬지 않는다', care(late.record, '2027-03-30') === null && !!care(late.record, '2027-03-31'), care(late.record, '2027-03-31'))
  // 재계약
  const deal = { end: '2028-03-01', monthly: [{ id: 'm1', amount: 400_000 }], once: [{ id: 'c1', name: '가업승계 계획', amount: 5_000_000, due: '2027-03-10' }] }
  const made = withRenewDeal(kept, deal, '2027-02-20')
  const of = (x: ClientOpsRecord, ym: string) => x.fees.find((f) => f.monthly === 'm1' && f.id.endsWith(ym.replace('-', '')))
  check('재계약 — 새 금액은 새 계약 달부터 · 못 받은 2월은 그대로 · 한 번 받는 비용 한 줄 · 제안은 지움', made.contract.endsAt === '2028-03-01' && of(made, '2027-02')?.amount === 330_000 && !of(made, '2027-02')?.receivedAt && of(made, '2027-03')?.amount === 400_000 && of(made, '2028-02')?.amount === 400_000 && made.fees.filter((f) => f.monthly).length === 24 && made.fees.filter((f) => f.label === '가업승계 계획' && f.dueDate === '2027-03-10').length === 1 && !made.contract.renewal, made.fees.map((f) => [f.id, f.amount]))
  const twice = withRenewDeal(made, deal, '2027-02-20')
  check('재계약 — 두 번 눌러도 한 벌', twice.fees.length === made.fees.length && twice.contract.endsAt === made.contract.endsAt)
  check('재계약 — 이어 받지 않기로 한 것은 늘리지 않는다', withRenewDeal(kept, { ...deal, monthly: [], once: [] }, '2027-02-20').fees.length === kept.fees.length)
  // 두 기기에서 제안을 다르게 고치면 섞지 않고 묻는다
  const a = withRenewOffer(kept, { ...want, monthly: [{ ...want.monthly[0], amount: 450_000 }] }, DAY)
  const b = withRenewOffer(kept, { ...want, end: '2029-03-01' }, DAY)
  const m = mergeClientEdits(kept, a, b)
  check('두 기기에서 고친 제안은 한쪽을 통째로 — 기간과 금액이 섞이지 않는다', m.conflicts.length === 1 && m.conflicts[0].path === 'contract.renewal' && m.merged.contract.renewal?.end === '2029-03-01' && m.merged.contract.renewal?.monthly[0].amount === 400_000, m.conflicts.map((c) => c.path))
}

renewCases(check)
everyCases(check)

console.log(`monthlyfee: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
