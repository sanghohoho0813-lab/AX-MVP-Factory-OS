/** D-1122 석 달 · 반년 · 한 해에 한 번 받는 돈 — 줄 · 이름 · 이어 받기 · 재계약 · 계약 창 · 고객 글 · 말 */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import { countUntil, monthlyEnding, monthlyIncome, monthlySeries, monthlyDues, moreCount, renewalMonthly, termMonths, withMonthly, withMonthlyAmount, withMonthlyDay, withMonthlyMore, withoutMonthlyFrom, type MonthlyDraft } from '../monthlyFee'
import { termGuess, everyOf, termOf, withEvery } from '../feeEvery'
import { quietMonth, lateTogether } from '../feeStatus'
import { contractCloseDraft, monthlyPlanOf, withContractClose, withOption } from '../salesContract'
import { buildOfferDoc, offerKakao, offerSums, savedOfferLine, sumText, withOfferSheet } from '../offerSheet'
import { startParts } from '../startNotice'
import { buildMonthNews, monthlyFeesFor, monthNewsDue, progressDue } from '../monthNews'
import { buildRenewDoc, newRenew, renewShort, renewText, withRenewDeal } from '../renewOffer'
import { promisedDays } from '../offerYear'
import { invoiceRows } from '../taxInvoice'
import { planCommand } from '../command/router'
import { feeCommand, matchFees } from '../command/feeCommand'
import { normalizeSpoken } from '../command/spoken'
import { askBeforeWrite, editOutcome } from '../command/clientEditResult'

export function everyCases(check: (name: string, ok: boolean, got?: unknown) => void): void {
  const T = '2027-01-10'
  const base = (over: Partial<ClientOpsRecord> = {}): ClientOpsRecord => ({ ...normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '김한솔', status: 'active' } as never), ...over })
  const Q: MonthlyDraft = { id: 'm3_a', name: '자문료', amount: 900_000, day: 25, first: '2027-01', count: 4 }
  const H: MonthlyDraft = { id: 'm6_b', name: '사후관리비', amount: 1_200_000, day: 31, first: '2027-02', count: 4 }
  const Y: MonthlyDraft = { id: 'm12_c', name: '조정료', amount: 1_500_000, day: 31, first: '2027-03', count: 3 }
  const labels = (r: ClientOpsRecord) => r.fees.map((f) => `${f.label} ${f.dueDate}`).join(' | ')
  const signed = (r: ClientOpsRecord, signedAt: string, endsAt: string): ClientOpsRecord => ({ ...r, contract: { ...r.contract, signedAt, startsAt: signedAt, endsAt } as never })

  /* 열쇠 · 이름 */
  check('간격 — 예전 묶음은 매달 · 열쇠에서 읽음 · 바꿔도 뒤쪽은 그대로', everyOf('m_1_2') === 1 && everyOf('m1') === 1 && everyOf('m_say_3') === 1 && everyOf('m3_x') === 3 && everyOf('m12_x') === 12 && everyOf('m36_x') === 1 && withEvery('m_1_2', 6) === 'm6_1_2' && withEvery('m6_1_2', 12) === 'm12_1_2' && withEvery('m12_1_2', 1) === 'm_1_2')
  const q = withMonthly(base(), Q)
  const h = withMonthly(base(), H)
  const y = withMonthly(base(), Y)
  check('석 달마다 — 네 줄 · 1~3월분', labels(q) === '자문료 1~3월분 2027-01-25 | 자문료 4~6월분 2027-04-25 | 자문료 7~9월분 2027-07-25 | 자문료 10~12월분 2027-10-25', labels(q))
  check('반년마다 — 말일 · 해를 넘는 여섯 달', labels(h) === '사후관리비 2~7월분 2027-02-28 | 사후관리비 8~1월분 2027-08-31 | 사후관리비 2~7월분 2028-02-29 | 사후관리비 8~1월분 2028-08-31', labels(h))
  check('해마다 — 2027년분', labels(y) === '조정료 2027년분 2027-03-31 | 조정료 2028년분 2028-03-31 | 조정료 2029년분 2029-03-31', labels(y))
  const qp = withMonthly(base(), { ...Q, prev: true })
  const yp = withMonthly(base(), { ...Y, prev: true })
  check('지난 치를 받는 묶음 — 10~12월분 · 2026년분', qp.fees[0].label === '자문료 10~12월분' && qp.fees[1].label === '자문료 1~3월분' && yp.fees[0].label === '조정료 2026년분', [labels(qp), labels(yp)])
  check('묶음으로 다시 읽어도 — 간격 · 이름 · 날 · 지난 치인지', [[q, 3, false, 25, '자문료'], [qp, 3, true, 25, '자문료'], [h, 6, false, 31, '사후관리비'], [y, 12, false, 31, '조정료'], [yp, 12, true, 31, '조정료']].every(([r, e, p, d, n]) => { const s = monthlySeries(r as ClientOpsRecord, T)[0]; return s.every === e && s.prev === p && s.day === d && s.name === n }), [q, qp, h, y, yp].map((r) => monthlySeries(r, T)[0]).map((s) => [s.every, s.prev, s.day, s.name]))
  check('되풀이 저장에도 간격이 남음', everyOf(normalizeClientOps(q as never).fees[0].monthly) === 3)
  check('한 번에 넣는 횟수 — 해마다는 다섯 번까지', monthlyDues({ ...Y, count: 40 }).length === 5 && monthlyDues({ ...Q, count: 40 }).length === 20)
  check('덮는 달', termMonths(q.fees[0]).join() === '2027-01,2027-03' && termMonths(qp.fees[0]).join() === '2026-10,2026-12' && termMonths(h.fees[1]).join() === '2027-08,2028-01' && termMonths(yp.fees[0]).join() === '2026-03,2027-02' && termMonths(y.fees[0]).join() === '2027-03,2028-02', [q.fees[0], qp.fees[0], h.fees[1], yp.fees[0], y.fees[0]].map(termMonths))

  /* 고치기 */
  const up = withMonthlyAmount(q, 'm3_a', '2027-07', 1_000_000)
  check('금액 바꾸기 — 고른 때부터', up.fees.map((f) => f.amount).join() === '900000,900000,1000000,1000000' && up.activity[0].text.includes('석 달마다 받는 돈 금액 — 자문료 7월부터 한 번에'), [up.fees.map((f) => f.amount), up.activity[0].text])
  const dd = withMonthlyDay(q, 'm3_a', '2027-04', 31)
  check('받는 날 바꾸기 — 달은 그대로', dd.fees.map((f) => f.dueDate).join() === '2027-01-25,2027-04-30,2027-07-31,2027-10-31', dd.fees.map((f) => f.dueDate))
  const more = withMonthlyMore(y, 'm12_c', 2, T)
  check('이어 넣기 — 한 해씩', more.fees.slice(3).map((f) => `${f.label} ${f.dueDate}`).join() === '조정료 2030년분 2030-03-31,조정료 2031년분 2031-03-31', labels(more))
  check('이어 넣기 — 석 달씩 · 지난 치도', withMonthlyMore(qp, 'm3_a', 1, T).fees[4].label === '자문료 10~12월분' && withMonthlyMore(qp, 'm3_a', 1, T).fees[4].dueDate === '2028-01-25')
  check('그만 받기 — 고른 때부터', withoutMonthlyFrom(q, 'm3_a', '2027-07').fees.length === 2)

  /* 이어 받을지 · 재계약 */
  const s = (r: ClientOpsRecord) => monthlySeries(r, T)[0]
  check('끝나는 날까지 몇 번 더', moreCount(s(q), '2028-12-31') === 4 && moreCount(s(q), '2028-06-30') === 2 && moreCount(s(y), '2031-12-31') === 2 && moreCount(s(y), '') === 3 && moreCount(s(q), '') === 4, [moreCount(s(q), '2028-12-31'), moreCount(s(q), '2028-06-30'), moreCount(s(y), '2031-12-31')])
  check('끝나는 날을 모르면 — 마지막 줄이 지나도 다음 때까지 묻는다', monthlyEnding(y, '2029-03-10').length === 1 && monthlyEnding(y, '2030-01-10').length === 1 && monthlyEnding(y, '2030-08-10').length === 0 && monthlyEnding(q, '2027-11-20').length === 1 && monthlyEnding(y, '2028-06-01').length === 0)
  const q1 = signed(q, '2027-01-04', '2028-01-03')
  const rq = renewalMonthly(q1, '2029-01-03', '2027-12-20')[0]
  check('재계약 — 석 달마다 네 번 · 2028년 1월부터', rq?.count === 4 && rq.first === '2028-01' && rq.from === '2028-01' && !rq.stopped, rq && { c: rq.count, f: rq.first, from: rq.from, st: rq.stopped })
  const q2 = signed(withMonthly(base(), { ...Q, first: '2027-02', day: 10 }), '2027-01-15', '2028-01-14')
  const rq2 = renewalMonthly(q2, '2029-01-14', '2028-01-05')[0]
  check('재계약 — 2 · 5 · 8 · 11월에 받던 것은 새 계약에서도 그 달', rq2?.count === 4 && rq2.first === '2028-02' && !rq2.stopped, rq2 && { c: rq2.count, f: rq2.first, from: rq2.from, st: rq2.stopped })
  const y1 = signed(withMonthly(base(), { ...Y, count: 1 }), '2027-03-02', '2028-03-01')
  const ry = renewalMonthly(y1, '2029-03-01', '2028-02-10')[0]
  check('재계약 — 한 해에 한 번 받는 돈은 받은 지 열 달이 지나도 이어 받을지 묻는다', ry?.count === 1 && ry.first === '2028-03' && !ry.stopped, ry && { c: ry.count, f: ry.first })
  const y2 = signed(withMonthly(base(), { ...Y, count: 1 }), '2026-05-01', '2027-04-30')
  const ry2 = renewalMonthly(y2, '2028-04-30', '2027-04-10')[0]
  check('재계약 — 3월에 받던 조정료 · 5월에 시작하는 새 계약에서도 3월', ry2?.count === 1 && ry2.first === '2028-03', ry2 && { c: ry2.count, f: ry2.first })
  const stop = signed(withoutMonthlyFrom(q, 'm3_a', '2027-07'), '2027-01-04', '2028-01-03')
  check('일찍 그만 받은 묶음은 저절로 잇지 않는다', renewalMonthly(stop, '2029-01-03', '2027-07-10')[0]?.stopped === true)
  const offer = newRenew(q1, '2027-12-20')
  const text = renewText(buildRenewDoc(q1, offer, '2027-12-20', '한빛'))
  check('재계약 제안서 — 석 달마다 90만원(매달이라고 하지 않음)', /자문료: 석 달마다 90만원/.test(text) && !/매달 90/.test(text) && renewShort(offer).includes('석 달마다 90만원'), [text.slice(0, 400), renewShort(offer)])
  const dealt = withRenewDeal(q1, { end: '2029-01-03', monthly: [{ id: 'm3_a', amount: 1_000_000 }], once: [] } as never, '2027-12-20', '2027-12-20T00:00:00Z')
  const added = dealt.fees.filter((f) => f.dueDate >= '2028-01-01')
  check('재계약 — 새 금액으로 네 줄 · 지난 줄은 그대로', added.length === 4 && added.every((f) => f.amount === 1_000_000) && dealt.fees.filter((f) => f.dueDate < '2028-01-01').every((f) => f.amount === 900_000), labels(dealt))

  /* 매달 들어오는 돈 · 밀린 돈 */
  check('매달 들어오는 돈에 석 달 · 해마다 받는 돈을 섞지 않는다', monthlyIncome([q, y], T).amount === 0 && monthlyIncome([withMonthly(q, { ...Q, id: 'm_z', name: '기장료', amount: 100_000, count: 12 })], T).amount === 100_000)
  check('두 번 밀리면 한 줄로', lateTogether(q.fees[0], q.fees, '2027-05-20').label === '자문료 1~3월분 · 4~6월분' && lateTogether(q.fees[0], q.fees, '2027-05-20').amount === 1_800_000 && lateTogether(y.fees[0], y.fees, '2028-05-20').label === '조정료 2027년분 · 2028년분', lateTogether(q.fees[0], q.fees, '2027-05-20'))
  check('이름 끝의 때', termOf('자문료 1~3월분') === '1~3월분' && termOf('조정료 2027년분') === '2027년분' && termOf('자문료 1월분') === '1월분' && termOf('계약금') === '계약금')

  /* 제안서 → 계약 */
  const lines = [{ name: '정관 정비', scope: '', fee: 200 }, { name: '분기 자문', scope: '', fee: 90, monthly: true as const, every: 3 as const }, { name: '월 자문', scope: '', fee: 30, monthly: true as const }, { name: '세무조정', scope: '', fee: 150, monthly: true as const, every: 12 as const, opt: true as const }]
  const offered = withOfferSheet(base({ status: 'waiting' }), { heard: [], lines, terms: '' })
  const kakao = offerKakao(buildOfferDoc(offered, { heard: [], lines: offered.sales!.proposal!.lines!, terms: '' }, T, { line: '한빛', phone: '', intro: '' }))
  check('제안서 — 간격마다 따로 · 원하시면은 합계 밖', kakao.includes('합계 200만원 + 매달 30만원 + 석 달마다 90만원') && kakao.includes('분기 자문 (석 달마다 90만원)') && kakao.includes('- 세무조정 (해마다 150만원)') && savedOfferLine(offered).includes('200만원 + 매달 30만원 + 석 달마다 90만원'), [kakao, savedOfferLine(offered)])
  const again = normalizeClientOps(offered as never).sales?.proposal?.lines ?? []
  check('저장된 제안을 다시 읽어도 간격이 남음 · 매달은 예전 모양 그대로', again[1]?.every === 3 && again[2]?.monthly === true && !('every' in again[2]) && again[3]?.every === 12 && sumText(offerSums(again)) === '200만원 + 매달 30만원 + 석 달마다 90만원', again)
  const dr = withOption(offered, contractCloseDraft(offered, { today: T }), '세무조정')
  check('계약 완료 창 — 줄마다 간격 · 켠 것도', dr.lines.map((l) => (l.monthly ? everyOf(l.monthly.id) : 0)).join() === '0,3,1,12', dr.lines)
  const ready = { ...dr, termYears: 1 as const, lines: dr.lines.map((l) => (l.monthly ? { ...l, monthly: { ...l.monthly, day: 25 } } : l)) }
  check('계약 기간 안에서 몇 번 — 석 달 네 번 · 매달 열두 번 · 해마다 한 번', ready.lines.map((l) => monthlyPlanOf(ready as never, l, T)?.count ?? 0).join() === '0,4,12,1', ready.lines.map((l) => monthlyPlanOf(ready as never, l, T)))
  check('기간을 모르면 — 네 번 · 열두 번 · 세 번', ready.lines.map((l) => monthlyPlanOf({ ...ready, termYears: 0 } as never, l, T)?.count ?? 0).join() === '0,4,12,3')
  const closed = withContractClose(offered, ready as never)
  const count = (e: number) => closed.fees.filter((f) => f.monthly && everyOf(f.monthly) === e).length
  check('저장 — 줄 수 · 계약 금액 = 받을 돈 합', count(3) === 4 && count(1) === 12 && count(12) === 1 && closed.contract.cashAmount === 2_000_000 + 900_000 * 4 + 300_000 * 12 + 1_500_000, [count(3), count(1), count(12), closed.contract.cashAmount])
  const start = startParts(closed, T, (n) => `${n / 10_000}만원`)
  check('첫 안내 — 석 달마다 · 해마다', !!start && start.costs.some((c) => /^분기 자문 석 달마다 90만원 · .*부터 석 달마다/.test(c)) && start.costs.some((c) => /^세무조정 해마다 150만원/.test(c)) && start.costs.some((c) => /^월 자문 매달 30만원 · .*부터 매달 25일/.test(c)), start?.costs)

  /* 월간 알림 · 진행 상황 */
  const g = (r: ClientOpsRecord, ym: string) => monthlyFeesFor(r, ym).length
  check('한 일 알리기 — 석 달 치가 덮는 달마다 · 반년 · 해마다 내는 분께는 달마다 보내지 않음', g(q, '2027-01') === 1 && g(q, '2027-02') === 1 && g(q, '2027-03') === 1 && g(q, '2027-04') === 1 && g(q, '2028-01') === 0 && g(h, '2027-03') === 0 && g(y, '2027-03') === 0 && monthNewsDue([q], '2027-02-26').clients.length === 1)
  const news = (r: ClientOpsRecord, ym: string, today: string) => buildMonthNews(r, [], today, ym).lines.filter((l) => l.group === 'fee').map((l) => l.text)
  let ok = true
  let got: unknown = null
  try {
    got = [news(q, '2027-04', '2027-04-26'), news(q, '2027-02', '2027-02-26'), news(qp, '2027-01', '2027-01-26')]
    const [a, b, c] = got as string[][]
    ok = a.length === 1 && a[0].startsWith('자문료 4~6월분 90만원') && !b.some((x) => x.includes('4~6월분')) && c.length === 0
  } catch (e) {
    ok = false
    got = String(e)
  }
  check('한 일 알리기의 입금 줄 — 어느 때 치인지 그대로 · 한참 남은 것은 아직 부탁하지 않음', ok, got)
  const work = (r: ClientOpsRecord): ClientOpsRecord => ({ ...signed(r, '2026-12-01', ''), services: { ...r.services, venture: { status: 'in_progress', startedAt: '2026-12-02', completedAt: null, dueDate: '', memo: '', nextAction: '', waitingSince: null } as never } })
  const touch = new Map() as never
  check('진행 상황 — 석 달마다 내는 분은 한 일 알리기가 챙기고 · 해마다 내는 분은 여기서 챙긴다', progressDue([work(q)], T, touch).length === 0 && progressDue([work(y)], T, touch).length === 1, [progressDue([work(q)], T, touch).length, progressDue([work(y)], T, touch).length])

  /* 세금계산서 — 받기로 한 날 */
  const inv = invoiceRows([q], { on: true, vat: 'excl', from: '2027-01' } as never, '2027-02-01')
  check('세금계산서 — 받기로 한 날이 속한 달의 다음 달 10일(석 달 치도 한 장)', inv.length === 1 && inv[0].base === '2027-01-25' && inv[0].deadline === '2027-02-10', inv)

  /* 앞으로 1년 약속 — 한 해 치를 먼저 받았으면 그해 동안 */
  const yr = (r: ClientOpsRecord): ClientOpsRecord => ({ ...signed(r, '2027-01-04', ''), sales: { ...(offered.sales as object), stage: 'contracted', proposal: { ...offered.sales!.proposal!, status: '계약 완료', lines: [{ name: '자문료', scope: '', fee: 360, monthly: true, every: 12 }], year: [{ key: 'agm', on: '2027-12', text: '정기 주주총회' }], yearFrom: '2027-01-04', yearOn: ['m12_p'] } } as never })
  const paidYear = yr(withMonthly(base(), { ...Y, id: 'm12_p', name: '자문료', first: '2027-01', count: 1 }))
  check('앞으로 1년 — 1월에 한 해 치를 받았으면 12월 약속도 살아 있다', promisedDays(paidYear, '2027-06-01').some((d) => d.on === '2027-12'), promisedDays(paidYear, '2027-06-01'))

  /* 말로 */
  const names = [{ id: 'c1', companyName: '한솔테크(주)' }, { id: 'c3', companyName: '미래상사' }]
  const cmd = (t: string) => {
    const p = planCommand(normalizeSpoken(t), { today: T, clients: names })
    check(`말 · 늘 한 번 묻는다 — ${t}`, p?.kind === 'client-edit' && p.cmd.ask === true, p)
    return p?.kind === 'client-edit' ? p.cmd : null
  }
  const say = (t: string) => {
    const p = planCommand(normalizeSpoken(t), { today: T, clients: names })
    const m = p?.kind === 'client-edit' ? p.cmd.monthly : undefined
    return m ? `${m.name}|${m.amount}|${m.day}|${m.every ?? 1}|${m.from ?? '-'}` : (p?.kind ?? 'null')
  }
  const SAYS: [string, string | RegExp][] = [
    ['한솔테크 자문료 3월 25일부터 석 달마다 90만 원 받기로 했어', '자문료|900000|25|3|3'],
    ['한솔테크 조정료 매년 3월 31일에 150만 원 받기로 했어', '조정료|1500000|31|12|3'],
    ['미래상사 세무조정료 해마다 3월 말일에 150만원 받기로 했어', '세무조정료|1500000|31|12|3'],
    ['미래상사 사후관리비 반년마다 다음 달 10일부터 120만 원 받기로 했어', '사후관리비|1200000|10|6|next'],
    ['한솔테크 자문료 분기마다 90만 원 받기로 했어', '자문료|900000|null|3|-'],
    ['한솔테크 자문료 분기마다 25일에 90만 원 받기로 했어', '자문료|900000|null|3|-'],
    ['한솔테크 자문료 1년에 한 번 600만 원 받기로 했어', '자문료|6000000|null|12|-'],
    // 헷갈리면 읽지 않는다
    ['한솔테크 자문료 매달 30만원 분기마다 90만원 받기로 했어', /^(?!자문료)/],
    ['한솔테크 자문료 분기마다 90만 원 4번 받기로 했어', /^(?!자문료)/],
    ['한솔테크 자문료 석 달마다 얼마 받아?', /^(?!자문료)/],
    ['기장료 해마다 100만원 나가', /^(?!기장료)/],
    ['한솔테크 분기마다 미팅하기로 했어', /^(?!자문료)/],
  ]
  for (const [t, want] of SAYS) check(`말 — ${t}`, typeof want === 'string' ? say(t) === want : want.test(say(t)), say(t))
  const out = editOutcome(cmd('한솔테크 조정료 매년 3월 31일에 150만 원 받기로 했어')!, base())
  check('말로 넣기 — 해마다 세 줄 · 묻는 글도 해마다 · 되돌리면 0', out.type === 'write' && out.next.fees.length === 3 && out.next.fees[0].dueDate === '2027-03-31' && askBeforeWrite(out, '한솔테크').title.includes('해마다 받는 돈으로 넣을까요') && out.revert(out.next).fees.length === 0, out.type === 'write' ? [labels(out.next), askBeforeWrite(out, '한솔테크').title] : out)
  const askDay = editOutcome(cmd('한솔테크 자문료 분기마다 90만 원 받기로 했어')!, base())
  check('말로 — 처음 받는 달을 모르면 넣지 않고 되묻는다', askDay.type === 'info' && askDay.result.title.includes('몇 월 며칠') && (askDay.result.notes ?? []).join().includes('석 달마다'), askDay)

  /* 독립 검토에서 나온 것 */
  const L = (r: ClientOpsRecord) => r.fees.map((f) => f.label.replace(/^\S+ /, '')).join()
  const ends = (from: string, to: string) => signed(base(), from, to)
  const here = withMonthly(base(), { ...Q, first: '2027-03', day: 31, prev: 'here' })
  check('분기 말에 그 분기 치 — 1~3월분 · 다시 읽어도 · 덮는 달', L(here) === '1~3월분,4~6월분,7~9월분,10~12월분' && monthlySeries(here, T)[0].prev === 'here' && termMonths(here.fees[0]).join() === '2027-01,2027-03' && withMonthlyMore(here, 'm3_a', 1, T).fees[4].label === '자문료 1~3월분', L(here))
  check('분기 말 짐작 — 3월 31일은 받는 달까지 · 1월 25일 · 3월 5일은 앞으로', termGuess('2027-03', 31, 3) === 'here' && termGuess('2027-06', 30, 6) === 'here' && termGuess('2027-01', 25, 3) === false && termGuess('2027-03', 5, 3) === false && termGuess('2027-12', 31, 12) === false)
  check('분기 말 — 계약 끝까지 네 번 · 재계약도 3월부터', countUntil('2027-03', 31, '2027-12-31', 'here', 3) === 4 && renewalMonthly(signed(here, '2027-01-01', '2027-12-31'), '2028-12-31', '2027-12-20').map((x) => `${x.first}/${x.count}`).join() === '2028-03/4')
  const years: [string, string, string, number][] = [
    ['2027-01-01', '2027-12-31', '2028-03', 1], ['2027-01-01', '2028-12-31', '2028-03', 2], ['2027-03-02', '2028-03-01', '2027-03', 1], ['2027-01-01', '2027-12-31', '2027-03', 1],
    ['2027-07-01', '2028-06-30', '2028-03', 1], ['2025-01-01', '2027-12-31', '2027-03', 2], ['2027-10-01', '2028-09-30', '2029-03', 1],
  ]
  for (const [a, b, f, n] of years) check(`지난해 치 — ${a} ~ ${b} · 첫 ${f} → ${n}번`, countUntil(f, 31, b, true, 12, a) === n, countUntil(f, 31, b, true, 12, a))
  const late = withMonthly(ends('2027-01-01', '2027-12-31'), { ...Y, first: '2028-03', count: 1, prev: true })
  check('지난해 치를 다음 해에 — 이어 받을지 따로 묻지 않고 · 재계약하면 한 번 더', late.fees[0].label === '조정료 2027년분' && monthlyEnding(late, '2028-03-05').length === 0 && renewalMonthly(late, '2028-12-31', '2027-12-20').map((x) => `${x.first}/${x.count}`).join() === '2029-03/1', renewalMonthly(late, '2028-12-31', '2027-12-20'))
  const settle = withMonthly(base(), { id: 'm_s', name: '9월 결산 자문료', amount: 300_000, day: 10, first: '2027-06', count: 2 })
  check("이름에 '9월 결산' 이 있어도 그 줄의 때로", termMonths(settle.fees[0]).join() === '2027-06,2027-06' && termMonths(settle.fees[1]).join() === '2027-07,2027-07')
  check('석 달 · 한 해에 한 번 받는 돈은 미리 · 당일에도 알린다(매달은 조용)', !quietMonth(y.fees[0], '2027-03-31') && quietMonth(withMonthly(base(), { ...Q, id: 'm_q' }).fees[0], '2027-01-25'))

  const reads: [string, string][] = [
    ['한솔테크 자문료 3달마다 3월 25일부터 90만 원 받기로 했어', '3'], ['한솔테크 자문료 6달마다 6월 30일부터 90만 원 받기로 했어', '6'], ['한솔테크 조정료 12달마다 3월 31일부터 150만 원 넣어 줘', '12'],
    ['한솔테크 자문료 달마다 25일 30만 원 받기로 했어', '1'], ['한솔테크 자문료 두 달마다 25일 90만 원 넣어 줘', '-'], ['한솔테크 자문료 2달마다 25일 90만 원 넣어 줘', '-'], ['한솔테크 자문료 4개월마다 25일 30만 원 넣어 줘', '-'],
    ['한솔테크 자문료 월 30만 원씩 석 달마다 3월 25일부터 받기로 했어', '-'],
  ]
  for (const [said, want] of reads) {
    const c = cmd(said)
    const got = c?.monthly ? String(c.monthly.every ?? 1) : '-'
    const shown = c ? editOutcome(c, base()) : null
    check(`말 · ${said}`, got === want && (want !== '-' || (shown?.type === 'info' && !shown.result.ok)), shown)
  }
  const noRepeat = planCommand(normalizeSpoken('한솔테크 자문료 두 달마다 25일 90만 원 넣어 줘'), { clients: [{ id: 'c1', companyName: '한솔테크(주)' }], today: T } as never)
  check("'두 달마다' 가 매달 되풀이 할 일이 되지 않는다", !JSON.stringify(noRepeat ?? '').includes('"every":"monthly"'), noRepeat)

  /* 말로 한 입금 — 말한 이름의 돈이 없으면 다른 돈에 바로 적지 않는다 */
  const cl = [{ id: 'c1', companyName: '한솔테크(주)' }] as never
  const owes = withMonthly(base(), { id: 'm_k', name: '기장료', amount: 150_000, day: 25, first: '2027-03', count: 3 })
  const pay = (said: string, rec = owes) => { const c = feeCommand(said, cl); const m = c && matchFees(c, rec, '2027-04-02'); return m ? `${m.picked?.label ?? '-'}/${m.exact}` : 'x' }
  for (const [said, want] of [['한솔테크 세무조정료 입금 처리해 줘', false], ['한솔테크 조정료 받았어', false], ['한솔테크 측량비 입금 처리해 줘', false], ['한솔테크 기장료 입금 처리해 줘', true], ['한솔테크 입금 처리해 줘', true], ['한솔테크 컨설팅비 입금 처리해 줘', true]] as const) check(`입금 · ${said}`, pay(said) === `기장료 3월분/${want}`, pay(said))
  check('입금 — 조정료 줄이 있으면 그 돈', pay('한솔테크 조정료 입금 처리해 줘', withMonthly(owes, { ...Y, first: '2027-03' })) === '조정료 2027년분/true')

  /* 계약 완료 창 — 처음 받는 달 */
  const close = contractCloseDraft(base({ status: 'prospect' as never }), T)
  const planOf = (m: { id: string; day: number; first?: string }, termYears: 1 | 0 = 1) => monthlyPlanOf({ ...close, signedAt: T, termYears } as never, { label: '세무조정', amount: 1_500_000, monthly: m }, T)
  check('계약 창 — 해마다 3월부터 · 안 고르면 첫 받는 날 · 계약 앞달은 고를 수 없다', planOf({ id: 'm12_z', day: 31, first: '2027-03' })?.first === '2027-03' && planOf({ id: 'm12_z', day: 31 })?.first === '2027-01' && planOf({ id: 'm12_z', day: 31, first: '2026-03' })?.first === '2027-01' && planOf({ id: 'm_z', day: 31, first: '2027-03' })?.first === '2027-01', planOf({ id: 'm12_z', day: 31, first: '2027-03' }))
  check('계약 창 — 석 달마다 3월 31일부터면 1~3월분', planOf({ id: 'm3_z', day: 31, first: '2027-03' })?.prev === 'here' && planOf({ id: 'm3_z', day: 31, first: '2027-03' })?.count === 4)
}
