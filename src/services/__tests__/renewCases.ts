/** D-1105 재계약 제안서 — 독립 검토에서 나온 경우들(돈 · 기간 · 고객 글 · 두 기기 · 되돌리기) */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord, RenewOffer } from '../../types/clientOps'
import { countUntil, monthlySeries, renewalMonthly, withMonthly, withMonthlyAmount, withoutMonthlyFrom } from '../monthlyFee'
import { buildRenewDoc, careWord, keepRenew, newRenew, renewDone, renewLeftOut, renewNext, renewText, savedRenew, withRenewDeal, withRenewOffer } from '../renewOffer'
import { undoEdits } from '../clientMerge'
import { buildYearPlan } from '../yearPlan'

type Check = (name: string, ok: boolean, got?: unknown) => void
const round = (r: ClientOpsRecord): ClientOpsRecord => normalizeClientOps(JSON.parse(JSON.stringify(r)))
const rec = (from: string, end: string, over: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '김한솔', status: 'active', businessType: 'corporation', createdAt: `${from}T00:00:00Z`, contract: { signedAt: from, kind: 'cash', cashAmount: null, policies: [], note: '', endsAt: end }, ...over } as never)
const pay = (r: ClientOpsRecord, before: string): ClientOpsRecord => ({ ...r, fees: r.fees.map((f) => (f.dueDate < before ? { ...f, receivedAt: f.dueDate } : f)) })
const amounts = (r: ClientOpsRecord, id = 'm1') => r.fees.filter((f) => f.monthly === id).map((f) => `${f.dueDate.slice(2, 7)}=${(f.amount ?? 0) / 10_000}`)

export function renewCases(check: Check): void {
  const T = '2027-02-20'
  /* ① 비운 금액은 비운 채로 */
  {
    const r = withMonthly(rec('2026-03-02', '2027-03-01'), { id: 'm1', name: '자문료', amount: 300_000, day: 25, first: '2026-03', count: 12 })
    const o: RenewOffer = { ...newRenew(r, T), monthly: [{ id: 'm1', name: '자문료', amount: 0 }] }
    const kept = round(withRenewOffer(r, o, T))
    check('금액 협의 — 저장하고 다시 열어도 옛 금액으로 돌아가지 않는다', savedRenew(kept)?.monthly[0]?.amount === 0 && newRenew(kept, T).monthly[0]?.amount === 0 && renewText(buildRenewDoc(kept, newRenew(kept, T), T, '')).includes('- 자문료: 금액 협의'), kept.contract.renewal)
    const out = round(withRenewOffer(r, { ...o, monthly: [] }, T))
    check('제안에서 뺀 매달 돈 — 다시 열어도 빠진 채 · [넣기] 로 돌아온다', newRenew(out, T).monthly.length === 0 && renewLeftOut(out, newRenew(out, T), T)[0]?.row.amount === 300_000 && !renewLeftOut(out, newRenew(out, T), T)[0]?.stopped)
  }
  /* ② 새 금액은 새 계약의 첫 달부터 */
  {
    // 미리 열다섯 번 넣어 둔 묶음 — 새 계약의 석 달이 이미 들어 있다
    const r = pay(withMonthly(rec('2026-03-02', '2027-03-01'), { id: 'm1', name: '자문료', amount: 300_000, day: 25, first: '2026-03', count: 15 }), '2027-02-01')
    const m = renewalMonthly(r, '2028-03-01', T)[0]
    const made = withRenewDeal(r, { end: '2028-03-01', monthly: [{ id: 'm1', amount: 400_000 }], once: [] }, T)
    const a = amounts(made)
    check('미리 넣어 둔 새 계약의 달도 새 금액 · 앞 계약의 못 받은 달은 그대로', m.from === '2027-03' && m.ahead === 3 && m.count === 9 && a.length === 24 && a[11] === '27-02=30' && a[12] === '27-03=40' && a[23] === '28-02=40', [m, a])
    const all = withMonthly(rec('2026-03-02', '2027-03-01'), { id: 'm1', name: '자문료', amount: 300_000, day: 25, first: '2026-03', count: 24 })
    const mm = renewalMonthly(all, '2028-03-01', T)
    const two = amounts(withRenewDeal(all, { end: '2028-03-01', monthly: [{ id: 'm1', amount: 400_000 }], once: [] }, T))
    check('새 계약 끝까지 이미 들어 있는 묶음도 제안 · 금액 바꾸기에 남는다', mm.length === 1 && mm[0].count === 0 && newRenew(all, T).monthly.length === 1 && two.length === 24 && two[11] === '27-02=30' && two[12] === '27-03=40', two)
    // 지난달 치를 받고 달 초에 끝나는 계약
    const late = withMonthly(rec('2026-03-02', '2027-03-01'), { id: 'm1', name: '자문료', amount: 300_000, day: 10, first: '2026-04', count: 12, prev: true })
    const l = amounts(withRenewDeal(late, { end: '2028-03-01', monthly: [{ id: 'm1', amount: 400_000 }], once: [] }, T))
    check('지난달 치 — 3월분(4월 10일)부터 새 금액 · 한 해 열두 번', l.length === 24 && l[11] === '27-03=30' && l[12] === '27-04=40' && l[23] === '28-03=40', l)
    check('지난달 치 — 달 초에 끝나는 계약은 그 달을 세지 않는다', countUntil('2026-04', 10, '2027-03-01', true) === 12 && countUntil('2027-02', 10, '2027-12-31', true) === 12)
    // 받는 날이 계약 끝보다 앞인 달 — 열두 번 받은 뒤가 새 계약
    const mid = withMonthly(rec('2026-01-15', '2027-01-14'), { id: 'm1', name: '자문료', amount: 300_000, day: 10, first: '2026-02', count: 12 })
    const mm2 = renewalMonthly(mid, '2028-01-14', '2027-01-10')[0]
    const early = renewalMonthly(withMonthly(rec('2026-01-15', '2027-01-14'), { id: 'm1', name: '자문료', amount: 300_000, day: 10, first: '2026-01', count: 12 }), '2028-01-14', '2027-01-08')[0]
    check('받는 날과 계약 끝이 어긋나도 한 해 열두 번 · 끊김 없이', mm2.from === '2027-02' && mm2.count === 12 && !mm2.stopped && early.from === '2027-01' && early.count === 12 && !early.stopped, [mm2, early].map((x) => [x.from, x.count, x.stopped]))
    const from11 = renewalMonthly(withMonthly(rec('2026-01-01', '2026-12-31'), { id: 'm1', name: '자문료', amount: 300_000, day: 25, first: '2026-02', count: 11 }), '2027-12-31', '2026-12-20')[0]
    check('한 달 늦게 시작해 계약 끝까지 받은 묶음은 그만 받은 것이 아니다', !from11.stopped && from11.from === '2027-01' && from11.count === 12, from11)
    // 두 번째 재계약
    const again = withRenewDeal(withRenewDeal(mid, { end: '2028-01-14', monthly: [{ id: 'm1', amount: 400_000 }], once: [] }, '2027-01-10'), { end: '2029-01-14', monthly: [{ id: 'm1', amount: 500_000 }], once: [] }, '2028-01-05')
    const g = amounts(again)
    check('다음 해 재계약도 같은 달부터', g.length === 36 && g[11] === '27-01=30' && g[12] === '27-02=40' && g[23] === '28-01=40' && g[24] === '28-02=50' && g[35] === '29-01=50', g)
    // 여섯 달 계약
    const half = withRenewDeal(mid, { end: '2027-07-14', monthly: [{ id: 'm1', amount: 400_000 }], once: [] }, '2027-01-10')
    check('여섯 달만 재계약 — 그 안의 달만', amounts(half).slice(12).join() === '27-02=40,27-03=40,27-04=40,27-05=40,27-06=40,27-07=40', amounts(half))
  }
  /* ③ 그만 받기로 한 묶음 */
  {
    const r = withoutMonthlyFrom(withMonthly(rec('2026-03-02', '2027-03-01'), { id: 'm1', name: '자문료', amount: 300_000, day: 25, first: '2026-03', count: 12 }), 'm1', '2027-01')
    const m = renewalMonthly(r, '2028-03-01', T)[0]
    check('그만 받은 묶음은 저절로 잇지 않고 묻는다', m.stopped && newRenew(r, T).monthly.length === 0 && renewLeftOut(r, newRenew(r, T), T)[0]?.stopped, m)
    const on = amounts(withRenewDeal(r, { end: '2028-03-01', monthly: [{ id: 'm1', amount: 400_000 }], once: [] }, T))
    check('다시 받기로 하면 새 계약 첫 달부터 — 쉬었던 1 · 2월을 새로 만들지 않는다', on.length === 22 && on[9] === '26-12=30' && on[10] === '27-03=40' && on[21] === '28-02=40', on)
  }
  /* 금액 칸 · 영업자 몫 · 일부 받은 달 */
  {
    const r0 = withMonthly(rec('2026-03-02', '2027-03-01'), { id: 'm1', name: '자문료', amount: 300_000, day: 25, first: '2026-03', count: 12 })
    const r = { ...r0, contract: { ...r0.contract, cashAmount: 6_000_000 }, fees: r0.fees.map((f) => ({ ...f, agentName: '박영업', agentFee: 30_000 })) }
    const made = withRenewDeal(r, { end: '2028-03-01', monthly: [{ id: 'm1', amount: 150_000 }], once: [] }, T)
    check('금액을 내려도 적어 둔 계약 금액보다 줄지 않는다 · 영업자 몫은 같은 비율', made.contract.cashAmount === 6_000_000 && made.fees[12].agentFee === 15_000 && made.fees[12].amount === 150_000 && made.fees[11].agentFee === 30_000, [made.contract.cashAmount, made.fees[12]])
    const back = undoEdits(r, made, made)
    check('[되돌리기] — 기간 · 받을 달 · 제안이 그 전으로', back.contract.endsAt === '2027-03-01' && (back.contract.termFrom ?? '') === (r.contract.termFrom ?? '') && back.fees.length === 12 && back.activity.length === r.activity.length, [back.contract, back.fees.length])
    const paid = { ...made, fees: made.fees.map((f, i) => (i === 12 ? { ...f, receivedAt: '2027-03-25' } : f)) }
    const part = undoEdits(r, made, paid)
    check('되돌리기 전에 새 달을 받았으면 그 달은 남는다', part.fees.some((f) => f.receivedAt === '2027-03-25'), part.fees.length)
    const split = { ...r0, fees: [...r0.fees.slice(0, 11), { ...r0.fees[11], amount: 100_000, receivedAt: '2027-02-25', label: '자문료 2월분 (일부)' }, { ...r0.fees[11], id: 'rest1', partOf: r0.fees[11].id, label: '자문료 2월분 (나머지)', amount: 200_000 }] }
    check('일부만 받은 달의 나머지는 금액 바꾸기에도 그대로', withMonthlyAmount(split, 'm1', '2027-02', 500_000).fees[12].amount === 200_000, [monthlySeries(split, T)[0].lastAmount, withMonthlyAmount(split, 'm1', '2027-02', 500_000).fees.slice(11)])
  }
  /* ④ ⑤ ⑪ 고객 글 */
  {
    for (const [from, want] of [
      ['법인세 신고', '법인세 신고 전에 빠진 것 확인'],
      ['법인세 신고 — 반영 확인', '법인세 신고 — 반영 확인'],
      ['청년일자리도약장려금 신청 마감', '청년일자리도약장려금 신청 마감 전에 미리 준비'],
      ['연구개발활동조사표 제출', '연구개발활동조사표 제출 전에 미리 준비'],
      ['벤처기업확인서 갱신 신청', '벤처기업확인서 갱신 신청 전에 미리 준비'],
      ['2026년분 경정청구 마감', '2026년분 경정청구 마감 전에 미리 준비'],
      ['창업감면', '창업감면 — 같이 확인'],
      ['고용지원금', '고용지원금 — 같이 확인'],
      ['연구소 점검', '연구소 점검'],
      ['정기 주주총회', '정기 주주총회 준비'],
      ['벤처기업확인서 만료', '벤처기업확인서 만료 — 새로 받을 때 확인'],
      ['결과 발표', '결과 발표 확인'],
      ['협약 마감', '협약 마감 전에 미리 준비'],
    ] as const)
      check(`챙겨 드릴 일 — ${from}`, careWord(from) === want, careWord(from))
    const at = '2026-10-01T00:00:00Z'
    const app = (o: Record<string, unknown>) => ({ id: String(o.programName), institution: '중기부', applyDueDate: '', submittedAt: null, resultAt: null, requestedAmount: null, approvedAmount: null, note: '', createdAt: at, updatedAt: at, ...o })
    const r = rec('2026-03-02', '2027-03-01', {
      fundingApplications: [
        app({ programName: '초기창업패키지 (가능성 낮음)', status: 'preparing', applyDueDate: '2027-03-20' }),
        app({ programName: '수출바우처', status: 'watching', applyDueDate: '2027-04-02' }),
        app({ programName: '혁신성장바우처', status: 'reviewing', resultDueDate: '2027-03-30' }),
        app({ programName: '스마트공장', status: 'reviewing', resultDueDate: '2027-03-30' }),
        app({ programName: '제조혁신바우처', status: 'selected', resultAt: '2026-11-02', approvedAmount: 40_000_000, after: { agreeBy: '2027-03-10', endOn: '2027-10-31', reportBy: '2027-11-30' } }),
      ],
      services: { venture: { status: 'done', nextStep: '', dueDate: '', completedAt: '2026-08-10T02:00:00Z', startedAt: at } },
    })
    const day = '2027-02-10'
    const plan = buildYearPlan(r, [], [], day)
    const lines = renewNext(r, plan, day)
    const has = (t: string) => lines.some((l) => l.text === t)
    check('날짜가 무엇의 날인지 — 사업 이름 + 무엇', has('3월 30일 혁신성장바우처 결과 발표 확인') && has('3월 30일 스마트공장 결과 발표 확인') && has('3월 20일 초기창업패키지 신청 마감 전에 미리 준비') && has('4월 2일 수출바우처 신청할지 정하기') && has('3월 10일 제조혁신바우처 협약 마감 전에 미리 준비'), lines.map((l) => l.text))
    check('고객 글에 메모 · 이름만 있는 줄 0', lines.every((l) => !/가능성|김한솔/.test(l.text) && /(확인|준비|정하기|챙기기|진행|검토|진단|점검|드리기)$/.test(l.text)), lines.map((l) => l.text))
    const short = renewNext(r, plan, day, '2027-08-31')
    check('여섯 달로 줄이면 그 뒤의 날은 빠진다(저장하기 전에도)', lines.some((l) => l.text.includes('10월 31일')) && !short.some((l) => /(?:9|10|11|12)월 \d+일/.test(l.text)) && short.length > 0, short.map((l) => l.text))
    check('우리끼리 하는 말이 섞인 업무 이름은 꺼 둔 채', renewDone(r, day).some((l) => l.key.startsWith('done:') && l.on))
  }
  /* ⑧ ⑨ 두 기기 */
  {
    const r = withMonthly(rec('2026-03-02', '2027-03-01'), { id: 'm1', name: '자문료', amount: 300_000, day: 25, first: '2026-03', count: 12 })
    const o = newRenew(r, T)
    const mine = { ...o, monthly: [{ ...o.monthly[0], amount: 400_000 }] }
    const theirs = round(withRenewOffer(r, { ...o, monthly: [{ ...o.monthly[0], amount: 450_000 }] }, T))
    const k = keepRenew(theirs, mine, null, T)
    check('다른 기기에서 먼저 만든 제안을 말없이 덮지 않는다', k.state === 'other' && k.record === theirs && k.other?.monthly[0].amount === 450_000)
    check('지금 것으로 저장을 고르면 덮는다 · 내가 본 그 제안이면 묻지 않는다', savedRenew(keepRenew(theirs, mine, null, T, true).record)?.monthly[0].amount === 400_000 && keepRenew(theirs, mine, savedRenew(theirs), T).state === 'saved' && keepRenew(theirs, savedRenew(theirs)!, null, T).state === 'same')
    const gone = keepRenew(withRenewDeal(r, { end: '2028-03-01', monthly: [], once: [] }, T), mine, null, T)
    check('그 사이 재계약했으면 저장하지 않고 알린다', gone.state === 'gone' && !gone.record.contract.renewal)
  }
}
