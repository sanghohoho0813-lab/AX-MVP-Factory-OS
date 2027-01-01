/**
 * 절세 설계 시험 (D-130) — 원하는 결과를 적으면 계산기 식으로 거꾸로 찾는다.
 *  - 찾은 값을 계산기에 다시 넣으면 목표가 나온다(되돌려 확인)
 *  - 증여세 · 가지급금 · 주식가치는 계산기 밖의 숫자 함수로 따로 계산해 같은지 본다
 *  - 문장 읽기 · 주주 글 읽기 · 예전 기록(새 칸 없음)
 * 실행: npm run test:taxplan
 */

import { normalizeClientOps } from '../clientOpsService'
import { holdersLine, looksLikeShareholderRegister, readShareholderDoc } from '../shareholderDoc'
import { readRegistryTax, readRetireMultiple } from '../registryTax'
import { calculatorOf, cleanNum, computeSalary, defaultValues, inheritGiftTax, koreanWon, pct, unlistedShareValuation, type RowValues, type Values } from '../taxCalc'
import {
  ASSUMPTIONS,
  calcDefault,
  checkProof,
  type Proof,
  cashPlan,
  giftPlan,
  holdersFromText,
  inheritancePlan,
  lineWon,
  loanPlan,
  parseGoalText,
  profileSuggestions,
  retirePlan,
  salaryPlan,
  shareValueOf,
  splitPlan,
  SPLIT_YEARS,
  successionLimit,
  successionSpecialTax,
  viewProfile,
  wonOf,
  type TaxProfile,
} from '../taxPlan'
import type { ClientOpsRecord, ShareholderRow } from '../../types/clientOps'
import { parseTypedDate } from '../../lib/typedDate'
import { ZERO_NOTE, calcPrefill } from '../taxCalcPrefill'

let pass = 0
let fail = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail)}`)
}

const TODAY = '2026-09-28'
const reg: ShareholderRow[] = [
  { id: 'a', name: '김대표', relation: 'ceo', shares: 60000, acquirePrice: 5000 },
  { id: 'b', name: '이배우', relation: 'spouse', shares: 25000, acquirePrice: 5000 },
  { id: 'c', name: '김자녀', relation: 'child', shares: 0, acquirePrice: 0 },
  { id: 'd', name: '박이사', relation: 'executive', shares: 15000, acquirePrice: 5000 },
]
const raw: TaxProfile = {
  monthlySalary: '800만',
  ceoStartDate: '2015-03-02',
  loanBalance: '3억',
  retainedEarnings: '20억',
  corpBand: '2억 이하',
  par: '5000',
  vRate: '10',
  vAsset: '50억',
  vDebt: '20억',
  vInc0: '4억',
  vInc1: '5억',
  vInc2: '6억',
  estateRealEstate: '15억',
  estateFinancial: '3억',
  children: '2',
}
const p = viewProfile(raw)

/* ---- 현황 ---- */
check('금액 글 읽기: 800만 · 1억 2천만 · 300백만 · 1,500,000', wonOf('800만') === 8e6 && wonOf('1억 2천만') === 1.2e8 && wonOf('300백만') === 3e8 && wonOf('1,500,000') === 1.5e6)
check('현황: 모르는 순이익은 null(0 으로 짐작하지 않음)', viewProfile({ vInc2: '6억' }).vInc[0] === null && viewProfile({ vInc2: '6억' }).vInc[2] === 6e8)
const sv = shareValueOf(p, reg)
const direct = unlistedShareValuation({ shares: 100000, ratePct: 10, asset: 5e9, debt: 2e9, reBook: 0, reFair: 0, severance: 0, goodwill: 0, corpType: '일반법인', income: [4e8, 5e8, 6e8], months: [0, 0, 0], caps: [0, 0, 0] })
check('주식가치: 09 식과 같다(발행주식 = 주주명부 합계 100,000주)', sv.source === '09' && sv.totalShares === 100000 && sv.perShare === Math.round(direct.finalPerShare), { sv: sv.perShare, direct: direct.finalPerShare })
check('D211 주식 수: \'10만\' · \'10만주\' · \'1만 5천주\' · \'100,000\' 은 10만 · 1만5천 주(예전: 10주 · 1주 가치 1만 배)', viewProfile({ totalShares: '10만' }).totalShares === 100000 && viewProfile({ totalShares: '10만주' }).totalShares === 100000 && viewProfile({ totalShares: '1만 5천주' }).totalShares === 15000 && viewProfile({ totalShares: '100,000' }).totalShares === 100000)
check('D211 세금 계산기 칸: \'1억\' · \'3억 5천만\' · \'8000만원\' · \'-3억\' 은 그 금액(예전: 1 · 3 · 8000 · -3)', cleanNum('1억') === 1e8 && cleanNum('3억 5천만') === 3.5e8 && cleanNum('8000만원') === 8e7 && cleanNum('-3억') === -3e8 && cleanNum('120,000,000') === 1.2e8 && cleanNum('25') === 25 && cleanNum('') === 0)
check('D211 나이 · 해는 그대로(62세 · 15년)', viewProfile({ ceoAge: '62세' }).ceoAge === 62 && viewProfile({ bizYears: '15년' }).bizYears === 15)
check('주식가치: 직접 적으면 그 값', shareValueOf(viewProfile({ ...raw, perShareManual: '12만' }), reg).perShare === 120000)
const noInc = shareValueOf(viewProfile({ vAsset: '50억', vDebt: '20억', vInc2: '6억' }), reg)
check('주식가치: 없는 연도 순이익은 0원 + 알림', noInc.notes.some((n) => n.includes('2년 전 · 직전 연도')), noInc.notes)
check('주식가치: 재료가 없으면 계산하지 않는다', shareValueOf(viewProfile({}), reg).source === 'none')

/* ---- 급여 ---- */
const s20 = salaryPlan(p, { mode: 'rate', ratePct: 20 })
check('급여 · 실효 20%: 찾은 급여는 20% 이하', s20.ok && computeSalary(s20.monthly).effRate <= 0.2, s20.monthly)
check('급여 · 실효 20%: 1천원만 더 받아도 20% 넘음(가장 많이)', computeSalary(s20.monthly + 1000).effRate > 0.2, computeSalary(s20.monthly + 1000).effRate)
const net = salaryPlan(p, { mode: 'net', netMonthly: 8e6 })
check('급여 · 세후 월 800만: 찾은 급여로 세후 800만 이상', net.ok && computeSalary(net.monthly).afterTax / 12 >= 8e6, net.monthly)
check('급여 · 세후 월 800만: 1천원 적으면 모자람', computeSalary(net.monthly - 1000).afterTax / 12 < 8e6)
check('급여 · 너무 낮은 실효율은 안 된다고 말한다', !salaryPlan(p, { mode: 'rate', ratePct: 3 }).ok)
const mn = salaryPlan(p, { mode: 'min' })
check('급여 · 순유출 최소: 01 계산기 표의 노란 줄(100만~2,000만 중 최소)', mn.ok && mn.monthly === mn.best.low.m)

/* ---- 현금 1억 ---- */
const cash = cashPlan(p, reg, sv, 1e8, TODAY)
const ok = cash.routes.filter((r) => r.ok)
check('현금 1억: 되는 방법이 둘 이상', ok.length >= 2, cash.routes.map((r) => [r.key, r.ok, r.reason]))
for (const r of ok) {
  const slack = r.key === 'shareSale' ? sv.perShare : 20000
  check(`현금 1억 · ${r.label}: 손에 1억 이상 · 넘친 것은 작다`, r.net >= 1e8 - 1 && r.net - 1e8 < slack, { net: r.net })
  check(`현금 1억 · ${r.label}: 순부담 = 세금 − 법인세 절감`, Math.abs(r.netBurden - (r.personalTax - r.corpSaving)) < 1)
}
check('현금 1억: 추천은 되는 것 중 순부담이 가장 적은 것(퇴직금 · ★다툼 있는 방법 제외)', !!cash.best && ok.filter((r) => r.key !== 'retire' && !r.unsafe).every((r) => cash.best!.netBurden <= r.netBurden + 1))
const div = cash.routes.find((r) => r.key === 'dividend')!
check('현금 1억 · 배당: 지분 60% 라 회사 전체 배당은 대표 몫 ÷ 0.6', div.ok && Math.abs(div.companyOut - (div.net + div.personalTax) / 0.6) < 2, div)
const sal = cash.routes.find((r) => r.key === 'salary')!
const r0 = computeSalary(8e6)
const m1 = Number(sal.open?.values.s_monthly)
check('현금 1억 · 급여: 늘어난 세금 = 01 계산기 개인부담 차이', sal.ok && Math.abs(sal.personalTax - (computeSalary(m1).personalTotal - r0.personalTotal)) < 1 && sal.companyOut === (m1 - 8e6) * 12, { m1 })
const poor = cashPlan(viewProfile({ ...raw, retainedEarnings: '5천만' }), reg, sv, 1e8, TODAY)
check('현금 1억 · 배당: 잉여금 5천만이면 안 된다고 한다', poor.routes.find((r) => r.key === 'dividend')?.ok === false)
check('현금: 대표 주식이 없으면 주식 팔기는 까닭을 댄다', cashPlan(p, [], sv, 1e8, TODAY).routes.find((r) => r.key === 'shareSale')?.reason.includes('대표 주식') === true)
check('현금: 취임일이 없으면 퇴직금은 까닭을 댄다', cashPlan(viewProfile({ ...raw, ceoStartDate: '' }), reg, sv, 1e8, TODAY).routes.find((r) => r.key === 'retire')?.reason.includes('취임일') === true)

/* ---- 증여 ---- */
const g10 = giftPlan(p, reg, sv, { recipientId: 'c', mode: 'pct', amount: 10 }, TODAY)
const expectTax = inheritGiftTax(Math.max(10000 * sv.perShare - 5e7, 0))
check('증여 10%: 1만주 · 성년 자녀 공제 5천만 · 세금은 세율표 그대로', g10.ok && g10.qty === 10000 && g10.deduction === 5e7 && Math.abs(g10.tax - expectTax) < 1, { tax: g10.tax, expectTax })
check('증여 10%: 대표 60% → 50% · 자녀 0% → 10%', Math.abs(g10.ceoAfterPct - 50) < 1e-9 && Math.abs(g10.recipientAfterPct - 10) < 1e-9)
const free = giftPlan(p, reg, sv, { recipientId: 'c', mode: 'free', amount: 0 }, TODAY)
check('증여 · 세금 없이: 공제 5천만 안의 주식 수 · 세금 0', free.tax === 0 && free.qty === Math.floor(5e7 / sv.perShare))
const budget = giftPlan(p, reg, sv, { recipientId: 'c', mode: 'budget', amount: 1e8 }, TODAY)
const nextTax = giftPlan(p, reg, sv, { recipientId: 'c', mode: 'shares', amount: budget.qty + 1 }, TODAY).tax
check('증여 · 세금 1억 이하 최대: 한 주 더 주면 1억 넘음', budget.tax <= 1e8 && nextTax > 1e8, { q: budget.qty, tax: budget.tax, nextTax })
const minor = giftPlan(p, [...reg.slice(0, 2), { id: 'm', name: '막내', relation: 'minor_child', shares: 0, acquirePrice: 0 }], sv, { recipientId: 'm', mode: 'free', amount: 0 }, TODAY)
check('증여 · 미성년 자녀 공제 2천만', minor.deduction === 2e7)
check('증여 · 받는 사람 없으면 묻는다', !giftPlan(p, reg, sv, { recipientId: 'zz', mode: 'pct', amount: 10 }, TODAY).ok)

/* ---- D-131: 자사주 소각 · 배우자 증여 후 소각 ---- */
const burn = cash.routes.find((r) => r.key === 'shareBurn')!
check('자사주 소각: 손에 1억 이상 · 넘친 것은 1주 값 미만', burn.ok && burn.net >= 1e8 - 1 && burn.net - 1e8 < sv.perShare, { net: burn.net })
check('자사주 소각: 의제배당 = 받은 돈 − 취득가(5,000원) · ★ 표시', burn.lines[1].includes('의제배당') && burn.verify.length > 0)
check('자사주 양도에도 ★(목적 판정)', (cash.routes.find((r) => r.key === 'shareSale')?.verify.length ?? 0) > 0)
const spouse = cash.routes.find((r) => r.key === 'spouseBurn')!
check('배우자 증여 후 소각: 계산은 하되 추천하지 않고 맨 뒤 · ★ · 돈은 배우자에게', spouse.unsafe === true && cash.best?.key !== 'spouseBurn' && cash.routes[cash.routes.length - 1].key === 'spouseBurn' && spouse.receiver === '배우자' && spouse.verify.length >= 2)
check('배우자 증여 후 소각: 1억어치는 배우자 공제 6억 안이라 증여세 0', spouse.personalTax === 0, spouse.personalTax)

/* ---- D-1077: 2027년 — 회사가 자기주식을 사면 배당(의제배당) ---- */
{
  const c27 = cashPlan(p, reg, sv, 1e8, '2027-01-04')
  const sale27 = c27.routes.find((r) => r.key === 'shareSale')!
  const burn27 = c27.routes.find((r) => r.key === 'shareBurn')!
  check('2027 주식 팔기는 회사가 아닌 사람에게만 — 회사에서 나가는 돈 0 · 추천하지 않음 · 세금 식은 그대로', sale27.needsBuyer === true && sale27.companyOut === 0 && sale27.fromEarnings === undefined && c27.best?.key !== 'shareSale' && sale27.label.includes('회사가 아닌') && sale27.conditions.join().includes('회사가 사들이면 보유 목적이어도 배당'), sale27)
  check('2027 자사주 — 보유든 소각이든 의제배당 · 세금은 소각과 같은 값(식 그대로)', burn27.ok && burn27.personalTax === burn.personalTax && burn27.label === '자사주 — 회사가 사기(의제배당)' && burn27.conditions.join().includes('양도소득세(20~25%)로 낼 수 없습니다') && burn27.basis.join().includes('§17②1의2'), burn27)
  check('2026년까지는 예전 그대로(양도 길이 추천될 수 있음)', cash.routes.find((r) => r.key === 'shareSale')!.companyOut > 0 && !cash.routes.find((r) => r.key === 'shareSale')!.needsBuyer)
  const sp27 = splitPlan(p, reg, sv, 2e8, '2027-01-04')
  check('2027 나눠 가져오기에도 주식 팔기를 고르지 않는다', sp27.rows.every((r) => r.steps.every((x) => x.key !== 'shareSale')))
}

/* ---- D-1077: 가업승계 — 2027.6.30 증여까지 예전 기준 · 7.1 부터 20년 · 연수 × 20억 ---- */
check('특례 한도 2027.7.1: 19년 0 · 20년 400억 · 25년 500억 · 40년 800억 · 50년 1,000억 · 6/30 까지는 예전', successionLimit(19, '2027-07-01') === 0 && successionLimit(20, '2027-07-01') === 4e10 && successionLimit(25, '2027-07-01') === 5e10 && successionLimit(40, '2027-07-01') === 8e10 && successionLimit(50, '2027-07-01') === 1e11 && successionLimit(12, '2027-06-30') === 3e10)
{
  const fifteen = viewProfile({ ...raw, ceoAge: '65', bizYears: '15' })
  const before = giftPlan(fifteen, reg, sv, { recipientId: 'c', mode: 'pct', amount: 10 }, '2027-06-30').succession!
  const later = giftPlan(fifteen, reg, sv, { recipientId: 'c', mode: 'pct', amount: 10 }, '2027-07-01').succession!
  check('경영 15년 — 6/30 까지는 요건 됨 · 기한을 말함 / 7/1 부터는 20년이 안 돼 안 됨 · 사후관리 10년', before.checks.find((x) => x.label.includes('경영'))!.state === 'ok' && before.lines.join().includes('2027년 6월 30일까지 증여') && later.state === 'no' && later.checks.find((x) => x.label.includes('경영'))!.label.includes('20년') && later.verify.join().includes('사후관리 10년') && before.verify.join().includes('사후관리 5년'), [before.lines, later.verify])
  check('D-1090 7/1 부터 요건에 기술 · 노하우 심사가 늘어 경영 25년이어도 확인 필요', giftPlan(viewProfile({ ...raw, ceoAge: '65', bizYears: '25' }), reg, sv, { recipientId: 'c', mode: 'pct', amount: 10 }, '2027-07-01').succession!.checks.some((x) => x.label.includes('심사') && x.state === 'unknown') && !before.checks.some((x) => x.label.includes('심사')))
  const old25 = giftPlan(viewProfile({ ...raw, ceoAge: '65', bizYears: '25' }), reg, sv, { recipientId: 'c', mode: 'pct', amount: 10 }, '2027-02-01').succession!
  check('경영 25년 — 7/1 부터 한도 500억(지금 400억) · 사후관리 10년을 같이 말함', old25.limit === 4e10 && old25.lines.join().includes('한도 500억원(지금 400억원)') && !old25.lines.join().includes('6월 30일까지 증여해야'), old25.lines)
  check('가업상속공제도 같은 날로 — 15년 회사는 7/1 상속부터 없음', inheritancePlan(fifteen, reg, sv, null, '2027-06-30').familyBiz !== null && inheritancePlan(fifteen, reg, sv, null, '2027-07-01').familyBiz === null)
}

/* ---- D-131: 가업승계 증여세 과세특례 ---- */
check('특례 세액: 50억 → (50억 − 10억) × 10% = 4억', successionSpecialTax(5e9) === 4e8)
check('특례 세액: 150억 → 120억 × 10% + 20억 × 20% = 16억', successionSpecialTax(1.5e10) === 1.2e9 + 2e9 * 0.2)
check('특례 세액: 10억 이하는 0', successionSpecialTax(1e9) === 0 && successionSpecialTax(3e8) === 0)
check('특례 한도: 10년 300억 · 20년 400억 · 30년 600억 · 10년 미만 0', successionLimit(10) === 3e10 && successionLimit(25) === 4e10 && successionLimit(31) === 6e10 && successionLimit(9) === 0 && successionLimit(null) === 0)
const pOld = viewProfile({ ...raw, ceoAge: '65', bizYears: '15' })
const big = giftPlan(pOld, reg, sv, { recipientId: 'c', mode: 'pct', amount: 50 }, TODAY)
check('특례: 요건(60세 · 18세 자녀 · 10년) 맞으면 · 업종은 확인 필요', !!big.succession && big.succession.checks[0].state === 'ok' && big.succession.checks[2].state === 'ok' && big.succession.state === 'unknown')
check('특례: 22억(5만주) → (22억 − 10억) × 10% = 1.2억 · 일반보다 적음', !!big.succession && big.succession.specialTax === (5e4 * sv.perShare - 1e9) * 0.1 && big.succession.total < big.tax, big.succession)
check('특례: 가업자산 비율을 안 적으면 ★', big.succession!.verify.some((v) => v.includes('가업자산 비율')))
const young = giftPlan(viewProfile({ ...raw, ceoAge: '52', bizYears: '15' }), reg, sv, { recipientId: 'c', mode: 'pct', amount: 10 }, TODAY)
check('특례: 대표 52세면 요건 안 됨', young.succession?.state === 'no' && young.succession.checks[0].state === 'no')
const half = giftPlan(viewProfile({ ...raw, ceoAge: '65', bizYears: '15', bizAssetRatio: '80' }), reg, sv, { recipientId: 'c', mode: 'pct', amount: 50 }, TODAY)
check('특례: 가업자산 80% → 20% 몫은 특례 밖(일반 증여세)', !!half.succession && Math.abs(half.succession.excessValue - 5e4 * sv.perShare * 0.2) < 1 && half.succession.excessTax > 0)
check('특례: 배우자에게는 특례 비교 없음', giftPlan(pOld, reg, sv, { recipientId: 'b', mode: 'shares', amount: 100 }, TODAY).succession === null)

/* ---- 상속 ---- */
const inh = inheritancePlan(p, reg, sv, g10, TODAY)
check('상속: 대표 재산 = 부동산 + 금융 + 주식(6만주 × 1주 가치)', inh.ok && inh.estate === 15e8 + 3e8 + 60000 * sv.perShare && inh.taxNow > 0, inh)
check('상속: 증여 뒤 10년 지나면 상속세가 준다', !!inh.withGift && inh.withGift.after10 < inh.taxNow)
check('상속: 10년 안이면 증여가 다시 더해진다(10년 뒤보다 많다)', !!inh.withGift && inh.withGift.within10 >= inh.withGift.after10)

const fb = inheritancePlan(viewProfile({ ...raw, bizYears: '15' }), reg, sv, null, TODAY)
check('가업상속공제 ★: 15년 경영 → 주식가치 전부 공제(한도 300억 안) · 상속세가 준다', !!fb.familyBiz && fb.familyBiz.deduction === 60000 * sv.perShare && fb.familyBiz.tax < fb.taxNow && fb.familyBiz.verify.length > 0)
check('가업상속공제: 경영 햇수를 모르면 계산하지 않는다', inheritancePlan(p, reg, sv, null, TODAY).familyBiz === null)

/* ---- 가지급금 · 퇴직금 ---- */
const loan = loanPlan(p)
const a = computeSalary(8e6)
const b = computeSalary(8.1e6)
const marginal = (b.finalTax + b.localTax - (a.finalTax + a.localTax)) / 1.2e6
const expectLoss = 3e8 * 0.046 * (0.11 + Math.round(marginal * 1000) / 1000 + 0.09)
check('가지급금 3억: 1년 손실 = 인정이자 × (법인세 + 대표 한계세율 + 4대보험)', loan.ok && Math.abs(loan.yearLoss - expectLoss) < 2, { got: loan.yearLoss, expectLoss })
check('가지급금: 10년 = 1년 × 10', Math.abs(loan.tenYear - loan.yearLoss * 10) < 11)
const ret = retirePlan(p, TODAY)
check('퇴직금: 한도 · 세금 · 세후', ret.ok && ret.limit > 0 && ret.tax > 0 && Math.abs(ret.net - (ret.limit - ret.tax)) < 1, ret)

/* ---- 문장 읽기 ---- */
const q1 = parseGoalText('이번에 1억 현금화하고 싶어')
check('문장: 1억 현금화 → 현금 1억', q1.goals.includes('cash') && q1.cash === 1e8, q1)
const q2 = parseGoalText('급여를 실효세율 20%로 맞추고 싶어')
check('문장: 급여 실효 20%', q2.salary?.mode === 'rate' && q2.salary.ratePct === 20 && !q2.goals.includes('cash'), q2)
const q3 = parseGoalText('세후 월 800만원 받게 급여 정해줘')
check('문장: 세후 월 800만 급여', q3.salary?.mode === 'net' && q3.salary.netMonthly === 8e6 && !q3.goals.includes('cash'), q3)
const q4 = parseGoalText('자녀에게 지분 30% 증여')
check('문장: 자녀에게 30% 증여', q4.gift?.mode === 'pct' && q4.gift.amount === 30, q4)
const q5 = parseGoalText('가지급금 3억 정리')
check('문장: 가지급금 3억 → 손실 + 갚을 돈 가져오기', q5.goals.includes('loan') && q5.loan === 3e8 && q5.cash === 3e8, q5)
const q6 = parseGoalText('가업승계 준비')
check('문장: 가업승계 → 증여 + 상속', q6.goals.includes('gift') && q6.goals.includes('inherit'), q6)
check('문장: 1억 5천만원', parseGoalText('1억 5천만원 필요해').cash === 1.5e8)
// D-216: 억 뒤 'N천' 은 N천만 — 예전에는 '1억 5' 에서 끊겨 1억 5원
check('D-216 문장: 1억 5천 → 1억 5천만', parseGoalText('1억 5천 정도 가져가고 싶어요').cash === 1.5e8, parseGoalText('1억 5천 정도 가져가고 싶어요'))
check('D-216 문장: 가지급금 2억 5천 정리 → 2억 5천만', parseGoalText('가지급금 2억 5천 정리').loan === 2.5e8, parseGoalText('가지급금 2억 5천 정리'))
check('문장: 퇴직', parseGoalText('퇴직금 얼마까지 되나').goals.includes('retire'))
const q7 = parseGoalText('자사주 소각으로 1억 가져오기')
check('문장: 자사주 소각 1억 → 현금 1억(양도 · 소각 비교)', q7.goals.includes('cash') && q7.cash === 1e8, q7)
const q8 = parseGoalText('자사주 소각으로 1억, 가업승계 특례로 자녀에게 지분 30%')
check('문장: 1억 현금 + 지분 30% 증여를 함께', q8.cash === 1e8 && q8.gift?.mode === 'pct' && q8.gift.amount === 30, q8)
check('문장: 가업승계 특례', parseGoalText('가업승계 특례 알려줘').goals.includes('gift'))
check('문장: 아무 말 없으면 아무 목표도 없음', parseGoalText('   ').goals.length === 0)

/* ---- 주주 글 · 예전 기록 ---- */
const hs = holdersFromText('대표 60% · 배우자 25% · 김이사 15% / 등기임원 2명', '김대표')
check('주주 글: 대표 · 배우자 · 이사 — 지분율만(주식 수 짐작 없음)', hs.length === 3 && hs[0].relation === 'ceo' && hs[0].name === '김대표' && hs[1].relation === 'spouse' && hs[2].relation === 'executive' && hs[2].pct === 15, hs)
const old = normalizeClientOps({ id: 'x', companyName: 'x' } as Partial<ClientOpsRecord>)
check('예전 기록: 주주명부 [] · 절세 현황 {}', Array.isArray(old.shareholderRegister) && old.shareholderRegister.length === 0 && Object.keys(old.taxProfile).length === 0)
const cleaned = normalizeClientOps({ id: 'y', companyName: 'y', shareholderRegister: [{ id: '', name: '갑', relation: 'weird', shares: -3, acquirePrice: '5,000' }] } as unknown as Partial<ClientOpsRecord>)
check('주주명부 정리: 모르는 관계 → 기타 · 음수 → 0 · 글자 숫자 읽기', cleaned.shareholderRegister[0].relation === 'other' && cleaned.shareholderRegister[0].shares === 0 && cleaned.shareholderRegister[0].acquirePrice === 5000 && cleaned.shareholderRegister[0].id !== '')
const withFacts = normalizeClientOps({ id: 'z', companyName: 'z', establishedAt: '2019-03-02', factValues: { totalAssets: '5000000000', netIncome: '600000000' } } as Partial<ClientOpsRecord>)
const sug = profileSuggestions(withFacts, {}, '2026-09-28')
check('업체 기록에서 채우기: 자산 · 순이익(결산 연도) · 설립일 — 빈 칸에만', sug.some((x) => x.key === 'vAsset' && x.value === '5000000000') && sug.some((x) => x.key === 'vInc2') && sug.some((x) => x.key === 'ceoStartDate') && profileSuggestions(withFacts, { vAsset: '1억' }).every((x) => x.key !== 'vAsset') && sug.some((x) => x.key === 'bizYears' && x.value === '7'))

/* ---- D-131: 큰 달력 직접 적기 ---- */
check('날짜 적기: 20150302 · 2015-03-02 · 2015.3.2 · 2015/3/2 · 2015년 3월 2일', ['20150302', '2015-03-02', '2015.3.2', '2015/3/2', '2015년 3월 2일'].every((t) => parseTypedDate(t) === '2015-03-02'))
check('날짜 적기: 없는 날짜(2월 30일 · 13월) · 글은 null', parseTypedDate('20260230') === null && parseTypedDate('2026.13.1') === null && parseTypedDate('내일') === null)
check('날짜 적기: 윤년 2월 29일', parseTypedDate('2024.2.29') === '2024-02-29' && parseTypedDate('2025.2.29') === null)

/* ---- D-132: 원본 식 지킴이 ---- */
const dv = (c: string, f: string) => defaultValues(calculatorOf(c)!)[f]
check('가정 = 계산기 기본값: 03 인적공제 · 07 인정이자 · 4대보험 · 차입이자 · 기간 · 02 지급배수 · 09 환원율',
  ASSUMPTIONS.personalDed === dv('t9', 'inc_a_personalDed') && ASSUMPTIONS.loanRate === dv('t1', 'g_rate') && ASSUMPTIONS.loanIns === dv('t1', 'g_ins') &&
  ASSUMPTIONS.loanBorrow === dv('t1', 'g_borrow') && ASSUMPTIONS.loanYears === dv('t1', 'g_years') && ASSUMPTIONS.retireMultPre === dv('t6', 'r_mult_pre') &&
  ASSUMPTIONS.retireMultPost === dv('t6', 'r_mult_post') && ASSUMPTIONS.valuationRate === dv('t3', 'v_rate'), ASSUMPTIONS)
check('법인세 절감률 = 01 계산기 식(과표 2억 이하 · 초과)', Math.abs(ASSUMPTIONS.corpRateLow - computeSalary(5e6).corpSaveLow / 6e7) < 1e-12 && Math.abs(ASSUMPTIONS.corpRateHigh - computeSalary(5e6).corpSaveHigh / 6e7) < 1e-12)
let threw = false
try {
  calcDefault('t1', '없는칸')
} catch {
  threw = true
}
check('계산기에 없는 칸을 가정으로 쓰려 하면 멈춘다(짐작하지 않음)', threw)

const proofsOf = (): (Proof | null | undefined)[] => [
  ...cash.routes.map((r) => r.proof),
  salaryPlan(p, { mode: 'rate', ratePct: 20 }).proof,
  g10.proof,
  inh.proof,
  fb.familyBiz?.proof,
  loan.proof,
  ret.proof,
]
const proofs = proofsOf().filter((x): x is Proof => !!x)
const bad = proofs.filter((pf) => !checkProof(pf).ok)
check(`대조: 결과 ${proofs.length}개가 모두 같은 값으로 계산기를 열었을 때와 같다`, proofs.length >= 10 && bad.length === 0, bad.map((b) => [b.calc, b.k, b.expect, checkProof(b).got]))
check('대조: 계산기 밖 식에는 표시(특례 · 섞기 · 배우자 소각 · 퇴직금 법인세 절감)', !!big.succession?.outside && cash.routes.filter((r) => r.outside).length >= 2)
check('대조: 틀린 숫자는 잡아낸다', !checkProof({ ...proofs[0], expect: proofs[0].expect + 1000 }).ok)

check('금액: "1억 5천" = 1억 5천만 · "5천" 은 5천원인지 5천만원인지 몰라 읽지 않음 · 음수 급여는 0', wonOf('1억 5천') === 1.5e8 && wonOf('1억5천') === 1.5e8 && wonOf('5천') === 0 && viewProfile({ monthlySalary: '-300만' }).monthlySalary === 0)

// 무작위 현황 — 어떤 값이 들어와도 멈추거나 NaN 이 나오지 않고, 목표를 채우고, 계산기와 같다
{
  let seed = 20260928
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]
  let cases = 0
  let broken: string[] = []
  for (let i = 0; i < 40; i++) {
    const total = pick([1000, 10000, 100000, 1000000])
    const ceoPct = pick([0.3, 0.51, 0.8, 1])
    const regR: ShareholderRow[] = [
      { id: 'a', name: '대표', relation: 'ceo', shares: Math.round(total * ceoPct), acquirePrice: pick([0, 500, 5000, 10000]) },
      { id: 'b', name: '자녀', relation: pick(['child', 'minor_child'] as const), shares: Math.round(total * (1 - ceoPct)), acquirePrice: 0 },
    ]
    const prof: TaxProfile = {
      monthlySalary: String(pick([0, 2e6, 8e6, 3e7])),
      ceoStartDate: pick(['', '2005-01-10', '2019-12-31', '2024-06-01']),
      retainedEarnings: String(pick([0, 5e7, 3e9])),
      corpBand: pick(['2억 이하', '2억 초과']),
      par: String(pick([0, 500, 5000])),
      vAsset: String(pick([0, 3e8, 5e9, 8e10])),
      vDebt: String(pick([0, 1e8, 2e9])),
      vInc0: pick(['', '-2억', '1억']),
      vInc1: pick(['', '0', '3억']),
      vInc2: pick(['', '-5000만', '6억', '30억']),
      loanBalance: String(pick([0, 5e7, 1e9])),
      estateRealEstate: String(pick([0, 1e9])),
      children: pick(['', '0', '2']),
      ceoAge: pick(['', '45', '65']),
      bizYears: pick(['', '5', '12', '35']),
    }
    const pv = viewProfile(prof)
    const svR = shareValueOf(pv, regR)
    const target = pick([1e7, 1e8, 5e8, 2e9])
    try {
      const cp = cashPlan(pv, regR, svR, target, TODAY)
      const sp = salaryPlan(pv, { mode: pick(['rate', 'net', 'min'] as const), ratePct: pick([12, 20, 35]), netMonthly: pick([3e6, 8e6, 3e7]) })
      const gp = giftPlan(pv, regR, svR, { recipientId: 'b', mode: pick(['pct', 'free', 'budget', 'value'] as const), amount: pick([10, 1e8, 5e8]) }, TODAY)
      const ip = inheritancePlan(pv, regR, svR, gp, TODAY)
      const lp = loanPlan(pv)
      const rp = retirePlan(pv, TODAY)
      const nums = [
        ...cp.routes.flatMap((r) => [r.companyOut, r.personalTax, r.corpSaving, r.netBurden, r.net]),
        gp.tax, gp.value, ip.taxNow, lp.yearLoss, rp.limit, rp.tax, sp.monthly,
        ...(gp.succession ? [gp.succession.total, gp.succession.general] : []),
      ]
      if (nums.some((n) => !Number.isFinite(n))) broken.push(`${i}: NaN/Infinity`)
      for (const r of cp.routes) if (r.ok && !r.unsafe && r.key !== 'mix' && r.net < target - 1) broken.push(`${i}: ${r.key} 손에 ${r.net} < ${target}`)
      if (cp.best?.unsafe) broken.push(`${i}: 다툼 있는 방법이 추천됨`)
      if (i < 10) {
        const spR = splitPlan(pv, regR, svR, target, TODAY)
        for (const r of spR.rows) {
          if (!Number.isFinite(r.total)) broken.push(`${i}: 나눠 ${r.years}년 NaN`)
          if (r.ok && r.steps.some((x) => x.unsafe || x.key === 'retire')) broken.push(`${i}: 나눠 ${r.years}년에 다툼 · 퇴직금`)
          for (const pf of r.proofs) if (!checkProof(pf).ok) broken.push(`${i}: 나눠 ${r.years}년 대조 ${pf.k}`)
        }
        if (spR.rows[0]?.ok !== !!cp.best) broken.push(`${i}: 나눠 1년 ≠ 추천`)
      }
      const pfs = [...cp.routes.map((r) => r.proof), sp.proof, gp.proof, ip.proof, ip.familyBiz?.proof, lp.proof, rp.proof].filter((x): x is Proof => !!x)
      for (const pf of pfs) if (!checkProof(pf).ok) broken.push(`${i}: ${pf.calc} ${pf.k} ${pf.expect} ≠ ${checkProof(pf).got}`)
      cases += 1
    } catch (e) {
      broken.push(`${i}: 멈춤 ${String(e)}`)
    }
  }
  broken = broken.slice(0, 8)
  check(`무작위 현황 ${cases}벌: 멈춤 · NaN 0 · 목표 채움 · 계산기 대조 전부 일치 · 다툼 방법 추천 0 · 나눠 가져오기 10벌`, cases === 40 && broken.length === 0, broken)
}


/* ---------------- D-133 나눠 가져오기 ---------------- */
{
  const t0 = Date.now()
  const sp = splitPlan(p, reg, sv, 1e8, TODAY)
  const ms = Date.now() - t0
  check(`나눠: 1 · 2 · 3 · 5년 네 줄 (${ms}ms)`, sp.rows.map((r) => r.years).join(',') === SPLIT_YEARS.join(','), sp.rows.map((r) => r.years))
  const one = sp.rows[0]
  check('나눠: 1년 줄 = 현금 가져오기 추천과 같은 방법 · 같은 순부담', one.ok && one.steps[0].key === cash.best?.key && Math.abs(one.total - (cash.best?.netBurden ?? -1)) < 1, [one.total, cash.best?.netBurden])
  check('나눠: 해마다 목표만큼 손에(합이 목표 이상)', sp.rows.filter((r) => r.ok).every((r) => r.steps.length === r.years && r.steps.reduce((a, x) => a + x.net, 0) >= 1e8 - r.years * 2), sp.rows.map((r) => [r.years, Math.round(r.steps.reduce((a, x) => a + x.net, 0))]))
  check('나눠: 가장 싼 줄 ≤ 1년에 다 · 아끼는 돈 = 차이', !!sp.best && sp.best.total <= one.total + 1 && Math.abs(sp.saving - (one.total - sp.best.total)) < 1, [sp.best?.years, sp.best?.total, one.total, sp.saving])
  check('나눠: 해마다 결과도 계산기로 다시 맞춰 보면 같다', sp.rows.flatMap((r) => r.proofs).length >= 5 && sp.rows.flatMap((r) => r.proofs).every((pf) => checkProof(pf).ok))
  check('나눠: 계산기 밖(더하기 · 해마다 같다고 봄) 표시', sp.outside.includes('해마다') && sp.outside.includes('더한'))
  const soldAll = sp.rows.map((r) => r.steps.reduce((a, x) => a + (x.soldShares ?? 0), 0))
  check('나눠: 해마다 판 주식의 합 ≤ 대표 주식', soldAll.every((n) => n <= 60000), soldAll)
  // 배당가능이익 1억 · 주식가치 모름(주식 방법 안 됨) → 급여 · 배당만. 배당으로 쓴 이익의 합은 1억을 넘지 않는다
  const tight = viewProfile({ ...raw, retainedEarnings: '1억', vAsset: '', vDebt: '', vInc0: '', vInc1: '', vInc2: '' })
  const spT = splitPlan(tight, reg, shareValueOf(tight, reg), 1.5e8, TODAY)
  const used = spT.rows.map((r) => r.steps.filter((x) => x.key === 'dividend' || x.key === 'shareBurn' || x.key === 'mix').reduce((a, x) => a + (x.fromEarnings ?? 0), 0))
  check('나눠: 배당가능이익은 해마다 줄어든다(배당으로 쓴 합 ≤ 1억)', spT.rows.some((r) => r.ok && r.years > 1) && used.every((u) => u <= 1e8 + 1), spT.rows.map((r, k) => [r.years, r.ok, Math.round(used[k]), r.steps.map((x) => x.key).join(',')]))
  const sale = cashPlan(viewProfile({ ...raw, retainedEarnings: '1억' }), reg, sv, 3e8, TODAY).routes.find((r) => r.key === 'shareSale')
  check('주식 팔기: 회사가 사기에 이익이 모자라면 그렇다고 적는다', sale?.conditions.some((x) => x.includes('다른 사람에게 팔아야')) === true, sale?.conditions)
  check('나눠: 금액이 없으면 줄 없음', splitPlan(p, reg, sv, 0, TODAY).rows.length === 0)
  const sp5 = splitPlan(p, reg, sv, 5e8, TODAY)
  check('나눠: 5억도 오류 없이 · 합 NaN 0', sp5.rows.every((r) => Number.isFinite(r.total) && Number.isFinite(r.totalTax)), sp5.rows.map((r) => r.total))
  if (process.env.SHOW) for (const x of [sp, spT, sp5]) console.log(x.target, x.rows.map((r) => `${r.years}년 ${r.ok ? Math.round(r.total) : r.reason} [${r.steps.map((s) => s.key).join(',')}]`).join(' | '), 'best', x.best?.years, 'save', Math.round(x.saving))
}


/* ---------------- D-134 계산기 미리 채움 ---------------- */
{
  const rec = { companyName: '한솔테크(주)', taxProfile: raw as Record<string, string>, shareholderRegister: reg }
  const t2 = calcPrefill('t2', rec)
  check('미리 채움: 01 급여 = 대표 월 급여', t2.values.s_monthly === '8000000' && t2.names.includes('대표 월 급여'), t2)
  const t3 = calcPrefill('t3', rec)
  check('미리 채움: 09 주식가치 = 회사 이름 · 발행주식 · 자산 · 부채 · 순손익', t3.values.v_name === '한솔테크(주)' && t3.values.v_shares === String(sv.totalShares) && t3.values.v_asset === '5000000000' && t3.values.v_debt === '2000000000' && t3.values.v_inc0 === '400000000', t3.values)
  const t9p = calcPrefill('t9', rec)
  check('미리 채움: 03 소득세 = 연봉 · 대표 주식 · 취득가 · 1주 가치(09 식)', t9p.values.inc_a_salary === '96000000' && t9p.values.inc_a_heldShares === '60000' && t9p.values.inc_a_acquirePrice === '5000' && t9p.values.inc_a_transferPrice === String(sv.perShare), t9p.values)
  const allKeys = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9'].flatMap((k) => Object.keys(calcPrefill(k, rec).values))
  check('미리 채움: 이율 · 공제 · 배수 같은 계산기 기본값은 건드리지 않는다', !allKeys.some((k) => /rate|_ins|_borrow|_years|_mult|personalDed|basicDed|_corp$|_inc$/.test(k) && k !== 'v_rate'), allKeys)
  check('미리 채움: 환원율은 대표가 적었을 때만(적었으니 그 값)', calcPrefill('t3', rec).values.v_rate === '10' && calcPrefill('t3', { ...rec, taxProfile: { ...rec.taxProfile, vRate: '' } }).values.v_rate === undefined)
  check('미리 채움: 모르는 값은 채우지 않는다(0 · 빈 칸)', calcPrefill('t1', { ...rec, taxProfile: { ...rec.taxProfile, loanBalance: '' } }).names.length === 0)
  check('미리 채움: 업체 없음은 비움 · D-243 05 · 06 은 주주명부가 없으면 비움', calcPrefill('t2', null).names.length === 0 && calcPrefill('t7', { ...rec, shareholderRegister: [] }).names.length === 0 && calcPrefill('t8', { ...rec, shareholderRegister: [] }).names.length === 0)
  // 같은 업체를 계산기로 열면 절세 설계와 같은 숫자 — 채운 값으로 계산기 식을 그대로 돌려 본다
  const runWith = (c: string, sub: string, v: Values) => {
    const calc = calculatorOf(c)!
    return (calc.subs.find((x) => x.key === sub) ?? calc.subs[0]).compute({ ...defaultValues(calc), ...v })
  }
  const t3out = runWith('t3', 'v', calcPrefill('t3', rec).values)
  const t3per = lineWon(t3out, 'v_out', '1주당 평가액 (Max A,B)')
  check('미리 채움: 09 계산기 1주 가치 = 절세 설계 1주 가치(예시 부동산 · 유상증자 값이 안 남음)', Math.abs(t3per - sv.perShare) <= 1, [t3per, sv.perShare])
  const recEstate = { ...rec, taxProfile: { ...rec.taxProfile, estateRealEstate: '15억', estateFinancial: '3억', children: '2' } }
  const pE = viewProfile(recEstate.taxProfile)
  const t4out = runWith('t4', 'i1', calcPrefill('t4', recEstate).values)
  const inhNow = inheritancePlan(pE, reg, shareValueOf(pE, reg), null, TODAY)
  check('미리 채움: 08 상속세 계산기 = 절세 설계 "지금 상속되면"', inhNow.ok && Math.abs(lineWon(t4out, 'h_out', '납부할 상속세') - inhNow.taxNow) <= 1, [lineWon(t4out, 'h_out', '납부할 상속세'), inhNow.taxNow])
  check('미리 채움: 모르는 칸을 0 으로 둔 것을 알린다', calcPrefill('t3', rec).names.includes('모르는 칸은 0(절세 설계와 같게)'))
  const calcIds = new Set<string>()
  for (const c of ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9']) for (const k of Object.keys(defaultValues(calculatorOf(c)!))) calcIds.add(k)
  check('미리 채움: 채우는 칸은 모두 계산기에 있는 칸', allKeys.every((k) => calcIds.has(k)), allKeys.filter((k) => !calcIds.has(k)))

  /* ---- D-243 05 특정법인 · 06 불균등 증자 · 감자 ---- */
  const t7 = calcPrefill('t7', rec)
  const rows7 = t7.values.w_share_rows as RowValues[]
  check(
    'D-243 05 주주 표 = 주주명부(주식 있는 3명 · 주식 0 인 자녀 빼고) · 10줄 · 대표 지배주주 · 배우자 친족 · 임원 대상 아님 · 빈 줄은 계산기 이름(D~J)',
    rows7.length === 10 && rows7[0].name === '김대표' && rows7[0].cat === '지배주주' && rows7[0].qty === '60000' && rows7[1].name === '이배우' && rows7[1].cat === '지배주주의 친족' && rows7[2].name === '박이사' && rows7[2].cat.startsWith('임원') && rows7[3].name === 'D' && rows7[3].qty === '0' && rows7[9].name === 'J',
    rows7.slice(0, 4),
  )
  check('D-243 05 소득금액 = 결산 연도 순손익(6억) — 무상대여 탭엔 없음 · 이율 4.6% 는 계산기 기본 그대로', t7.values.w2_income === '600000000' && t7.values.w3_income === '600000000' && t7.values.w4_income === '600000000' && t7.values.w1_rate === undefined && t7.values.w1_principal === undefined, t7.values)
  const t7fv = calcPrefill('t7', { ...rec, taxProfile: { ...rec.taxProfile, vInc2: '' }, factValues: { netIncome: '-1.2억' } })
  check('D-243 05 순손익이 절세 현황에 없으면 회사 정보 순이익(결손 -1.2억도 그대로) · 둘 다 없으면 0(모르는 칸 알림)', t7fv.values.w2_income === '-120000000' && t7fv.names.some((n) => n.includes('회사 정보 순이익')) && calcPrefill('t7', { ...rec, taxProfile: { ...rec.taxProfile, vInc2: '' } }).values.w2_income === '0' && calcPrefill('t7', { ...rec, taxProfile: { ...rec.taxProfile, vInc2: '' } }).names.includes(ZERO_NOTE), t7fv)
  const out7 = runWith('t7', 'w1', { ...t7.values, w1_principal: '1000000000' })
  const tab7 = (out7.tables ?? [])[0]
  check('D-243 05 채운 표로 계산기 식 그대로 — 지분율 60% · 이익 4,600만원 · 주주 3줄(대상 아님도 지분율엔 들어감)', lineWon(out7, 'w1_out', '특정법인의 이익(대여원금×적정이자율)') === 46_000_000 && tab7.rows.length === 3 && tab7.rows[0].cells[2] === '60.0%' && tab7.rows[2].cells[2] === '15.0%', tab7.rows.map((r) => r.cells.join('/')))
  const many = Array.from({ length: 13 }, (_, i) => ({ id: `m${i}`, name: `주주${i + 1}`, relation: (i === 0 ? 'ceo' : i < 4 ? 'child' : 'other') as ShareholderRow['relation'], shares: 1000 + i * 10, acquirePrice: 0 }))
  const rowsMany = calcPrefill('t7', { ...rec, shareholderRegister: many }).values.w_share_rows as RowValues[]
  check('D-243 05 주주가 10명 넘으면 9명 + "그 외 n명"(주식 수 합은 그대로)', rowsMany.length === 10 && rowsMany[9].name === '그 외 4명' && rowsMany.reduce((a, r) => a + Number(r.qty), 0) === many.reduce((a, r) => a + r.shares, 0), rowsMany.map((r) => `${r.name}:${r.qty}`))
  const t8 = calcPrefill('t8', rec)
  const rows8 = t8.values.x1_rows as RowValues[]
  check('D-243 06 증자 · 감자 표 = 주주명부 기존 주식 수(인수 · 감자 주식은 0) · 1주 시가 = 09 식 · 인수가 · 감자대가는 상황 값이라 안 채움', rows8.length === 3 && rows8.every((r) => r.extra === '0' && r.cat === '개인') && rows8[0].qty === '60000' && JSON.stringify(t8.values.x2_rows) === JSON.stringify(rows8) && t8.values.x1_fair === String(sv.perShare) && t8.values.x2_fair === String(sv.perShare) && t8.values.x1_issue === undefined && t8.values.x2_redeem === undefined, t8.values)
  const t8corp = calcPrefill('t8', { ...rec, shareholderRegister: [...reg, { id: 'e', name: '(주)홀딩스', relation: 'corp', shares: 5000, acquirePrice: 0 }] }).values.x1_rows as RowValues[]
  check('D-243 06 법인 주주는 구분 "법인"(계산기가 법인세상당액을 뺀다)', t8corp[3].cat === '법인', t8corp)
  const t8none = calcPrefill('t8', { ...rec, taxProfile: { par: '5000' } })
  check('D-243 06 1주 가치를 모르면 시가 0 + 모르는 칸 알림(남의 회사 예시 시가 220,000원을 남기지 않음)', t8none.values.x1_fair === '0' && t8none.names.includes(ZERO_NOTE), t8none)
}

if (process.env.SHOW) {
  console.log('주식', sv.perShare, sv.total)
  for (const r of cash.routes) console.log(r.label, r.ok, r.reason, 'out', Math.round(r.companyOut), 'tax', Math.round(r.personalTax), 'save', Math.round(r.corpSaving), 'burden', Math.round(r.netBurden), r.lines.join(' / '))
  console.log('best', cash.best?.label, cash.notes)
  console.log('gift10', g10.tax, g10.lines, 'inh', inh.taxNow, inh.withGift)
  console.log('loan', loan.yearLoss, loan.tenYear, 'retire', ret.limit, ret.tax, 's20', s20.monthly, 'net800', net.monthly, 'min', mn.monthly)
}
/* ---- D-165 안정화 ---- */
{
  const u = viewProfile({ ...raw, ceoAge: '62세', bizYears: '15년', totalShares: '10,000주', children: '2명' })
  check('D-165 단위 붙여 적기: 62세 · 15년 · 10,000주 · 2명', u.ceoAge === 62 && u.bizYears === 15 && u.totalShares === 10000 && u.children === 2, [u.ceoAge, u.bizYears, u.totalShares, u.children])
  check('D-165 숫자 없는 나이는 모름(0 이 아님)', viewProfile({ ceoAge: '모름' }).ceoAge === null && viewProfile({ bizYears: '잘 모름' }).bizYears === null)
  const reg0: ShareholderRow[] = [
    { id: 'a', name: '김대표', relation: 'ceo', shares: 0, acquirePrice: 5000 },
    { id: 'b', name: '이배우', relation: 'spouse', shares: 10000, acquirePrice: 5000 },
  ]
  const c0 = cashPlan(p, reg0, shareValueOf(p, reg0), 1e8, TODAY)
  const d0 = c0.routes.find((r) => r.key === 'dividend')
  check('D-165 대표 0주: 배당은 안 됨(대표가 받을 몫이 없다)', !!d0 && !d0.ok && d0.reason.includes('0주'), d0?.reason)
  check('D-165 대표 0주: 섞기(급여 + 배당)도 추천하지 않는다', !c0.routes.some((r) => r.key === 'mix' && r.ok))
  const pf6 = calcPrefill('t6', { companyName: '가', taxProfile: raw, shareholderRegister: reg }, '2026-09-28')
  check('D-165 퇴직급여(02): 끝나는 날 = 오늘 · 최근 3년 연 급여 = 월 급여 × 12', pf6.values.r_end === '2026-09-28' && pf6.values.t_end === '2026-09-28' && pf6.values.r_avg1 === String(8e6 * 12) && pf6.values.r_avg3 === String(8e6 * 12), pf6.values)
  const pf6none = calcPrefill('t6', { companyName: '가', taxProfile: {}, shareholderRegister: [] }, '2026-09-28')
  check('D-165 퇴직급여(02): 취임일 · 급여를 모르면 끝나는 날도 채우지 않는다', pf6none.values.r_end === undefined && pf6none.values.r_avg1 === undefined)
}

/* ---- D-225 점검 고침 ---- */
{
  // 금액 읽기 한 벌 — 예전 계산기 칸: '3억5천' → 3 · '5백만' → 5 · '1억2천3백만' → 1 · '△2억' → 0
  const cases: [string, number][] = [
    ['3억5천', 3.5e8], ['3억 5천', 3.5e8], ['5백만', 5e6], ['1억2천3백만', 1.23e8], ['1천5백만', 1.5e7],
    ['△250,000,000', -2.5e8], ['(1,234)', -1234], ['-3억', -3e8], ['1.2억', 1.2e8], ['300백만', 3e8], ['120,000,000원', 1.2e8], ['8000만', 8e7],
  ]
  const bad = cases.filter(([t, want]) => cleanNum(t) !== want).map(([t, want]) => `${t}: ${cleanNum(t)} ≠ ${want}`)
  check('D-225 계산기 금액 읽기: 3억5천 · 5백만 · 1억2천3백만 · 1천5백만 · △ · (괄호) 음수', bad.length === 0, bad)
  check('D-225 계산기 금액 읽기: 그냥 숫자 · 비율은 그대로(9.9 · 12.5% · 빈 칸 0)', cleanNum('9.9') === 9.9 && cleanNum('12.5%') === 12.5 && cleanNum('') === 0 && cleanNum('abc') === 0)
  check('D-225 절세 설계 금액 칸도 같은 읽기: 1천5백만 · △2억 · 그냥 5천은 모름(0)', wonOf('1천5백만') === 1.5e7 && wonOf('△2억') === -2e8 && wonOf('5천') === 0 && wonOf('1억 5천') === 1.5e8)
  check('D-225 koreanWon: 못 읽는 글은 null', koreanWon('일억') === null && koreanWon('') === null && koreanWon('억억') === null)

  // 임원 퇴직금 한도 — 2020년 뒤 취임이면 취임한 달부터 센다(원본은 늘 2020년 1월부터 → 82개월)
  const t6 = calculatorOf('t6')!
  const p2 = t6.subs.find((x) => x.key === 'p2')!
  const run6 = (start: string, end: string) => p2.compute({ ...defaultValues(t6), r_start: start, r_end: end, r_avg1: '120000000', r_avg2: '120000000', r_avg3: '120000000', r_mult_post: '2' })
  const lineOf = (o: ReturnType<typeof run6>, k: string) => o.blocks[0].lines.find((l) => l.k === k)?.v
  const late = run6('2024-06-01', '2026-10-17')
  check('D-225 퇴직 한도: 2024-06 취임 → 2020년 이후 29개월(예전 82개월)', lineOf(late, '근속월수 (2020.1.1~)') === '29개월', lineOf(late, '근속월수 (2020.1.1~)'))
  check('D-225 퇴직 한도: 2024-06 취임 · 연 1.2억 · 2배 → 58,000,000원(예전 164,000,000원)', lineOf(late, '정관 규정 있을 시 퇴직소득한도') === '58,000,000원', lineOf(late, '정관 규정 있을 시 퇴직소득한도'))
  const early = run6('2015-03-01', '2026-10-17')
  check('D-225 퇴직 한도: 2019년 전 취임은 그대로(2020-01 ~ 2026-10 = 82개월 · 원본과 같음)', lineOf(early, '근속월수 (2020.1.1~)') === '82개월', lineOf(early, '근속월수 (2020.1.1~)'))
  const empty = run6('', '')
  check('D-225 퇴직 한도: 날짜를 비우면 NaN 대신 0개월', !JSON.stringify(empty).includes('NaN'), lineOf(empty, '근속월수 (~2019.12.31)'))
  check('D-225 비율: 급여 0 → Infinity% 대신 -', pct(Infinity) === '-' && pct(-Infinity) === '-' && pct(0.123) === '12.3%')
  const t6p1 = t6.subs.find((x) => x.key === 'p1')!
  check('D-225 급여 0 이면 부담률 줄에 Infinity 없음', !JSON.stringify(t6p1.compute({ ...defaultValues(t6), q_pay: '0', q_corptax_base: '0' })).includes('Infinity'))
  const t6p3 = t6.subs.find((x) => x.key === 'p3')!
  check('D-225 퇴직소득세: 날짜를 비우면 NaN년 대신 -', !JSON.stringify(t6p3.compute({ ...defaultValues(t6), t_start: '', t_end: '' })).includes('NaN년'))

  // 절세 설계도 같은 한도 — 젊은 회사 대표의 한도가 부풀지 않는다
  const young = viewProfile({ ...raw, monthlySalary: '1000만', ceoStartDate: '2024-06-01' })
  const rYoung = retirePlan(young, '2026-10-17')
  check('D-225 절세 설계 퇴직금: 2024-06 취임 · 월 1천만 → 한도 58,000,000원', rYoung.ok && Math.round(rYoung.limit) === 58000000, rYoung.limit)
  const over = cashPlan(young, reg, shareValueOf(young, reg), 1e8, '2026-10-17').routes.find((r) => r.key === 'retire')
  check('D-225 퇴직금으로 1억 가져오기: 한도를 넘는다고 알림 · 조사 \'을\'', !!over && !over.ok && over.reason.includes('58,000,000원을 넘습니다'), over?.reason)
}

// D-303 주주명부 서류 → 주주표 (표 · PDF 줄 · 지분율만) — 검산이 맞을 때만 sure · 주민번호 · 주소는 남기지 않음
{
  const T = '\t'
  const tab = [
    '주 주 명 부',
    '회사명: 주식회사 미래바이오랩',
    '기준일: 2026년 3월 31일',
    '발행주식의 총수: 10,000주 / 1주의 금액: 5,000원',
    ['번호', '주주명', '주민등록번호', '주소', '주식의 종류', '주식수', '금액', '지분율', '비고'].join(T),
    ['1', '이대표', '750101-1234567', '서울특별시 강남구 테헤란로 123', '보통주', '6,000', '30,000,000', '60%', '대표이사'].join(T),
    ['2', '김배우', '780202-2345678', '서울특별시 강남구 테헤란로 123', '보통주', '2,500', '12,500,000', '25%', '배우자'].join(T),
    ['3', '박친구', '800303-1456789', '경기도 성남시 분당구 45', '보통주', '1,500', '7,500,000', '15%', ''].join(T),
    ['합계', '', '', '', '', '10,000', '50,000,000', '100%', ''].join(T),
  ].join('\n')
  check('D-303 주주명부 알아보기: 제목 + 주식수', looksLikeShareholderRegister({ fileName: 'scan.pdf', text: tab }) && !looksLikeShareholderRegister({ fileName: '사업자등록증.pdf', text: '사업자등록증 등록번호 124-81-00998' }))
  const r = readShareholderDoc(tab, '이대표')
  check('D-303 표: 주주 3명 · 주식 수 · 지분율', r.holders.length === 3 && r.holders.map((h) => `${h.name}:${h.shares}:${h.pct}`).join(',') === '이대표:6000:60,김배우:2500:25,박친구:1500:15', JSON.stringify(r.holders))
  check('D-303 표: 발행주식 총수 10,000 · 1주의 금액 5,000원 · 기준일 · 합계로 검산(sure)', r.totalShares === 10000 && r.par === 5000 && r.baseDate === '2026-03-31' && r.check === 'sum' && r.sure, JSON.stringify({ t: r.totalShares, p: r.par, d: r.baseDate, c: r.check }))
  check('D-303 표: 관계 — 대표(이름 · 대표이사) · 배우자(비고) · 모르면 기타(확인할 것)', r.holders.map((h) => `${h.relation}:${h.relationSure}`).join(',') === 'ceo:true,spouse:true,other:false', JSON.stringify(r.holders.map((h) => h.relation)))
  check('D-303 표: 주민번호 · 주소는 결과에 없음', !JSON.stringify(r).includes('1234567') && !JSON.stringify(r).includes('테헤란로'))
  check('D-303 지분 한 줄', holdersLine(r) === '이대표 60% · 김배우 25% · 박친구 15%', holdersLine(r))

  // PDF 처럼 한 줄에 띄어 쓴 글 — 주소 번지(123)가 주식 수로 읽히지 않게(1주의 금액 × 주식 수 = 금액으로 찾음)
  const pdf = ['주주명부', '발행주식총수 10,000주 1주의 금액 5,000원', '번호 주주명 주민등록번호 주소 주식의종류 주식수 금액 지분율 비고', '1 이대표 750101-1****** 서울특별시 강남구 테헤란로 123 보통주 6,000 30,000,000 60.00 대표이사', '2 (주)미래홀딩스 110111-1234569 서울특별시 중구 세종대로 9 보통주 4,000 20,000,000 40.00', '합계 10,000 50,000,000 100.00'].join('\n')
  const p2 = readShareholderDoc(pdf, '')
  check('D-303 PDF 줄: 주소 번지가 아니라 주식 수 · 법인 주주 · 소수 지분율 · 검산', p2.sure && p2.holders.map((h) => `${h.name}:${h.shares}:${h.pct}:${h.relation}`).join(',') === '이대표:6000:60:ceo,(주)미래홀딩스:4000:40:corp', JSON.stringify(p2.holders))
  // 1주의 금액 없이 — 쉼표 숫자를 주식 수로, 틀리면 검산에서 걸린다
  const noPar = ['주주명부', '번호 주주명 주소 주식수 지분율', '1 이대표 서울 강남구 77 6,000주 60%', '2 김배우 서울 강남구 77 4,000주 40%'].join('\n')
  const p3 = readShareholderDoc(noPar, '이대표')
  check('D-303 PDF 줄: "6,000주" · 지분율 합 100%로 검산(pct)', p3.sure && p3.check === 'pct' && p3.holders.map((h) => h.shares).join(',') === '6000,4000', JSON.stringify(p3))
  const bad = ['주주명부', '발행주식총수 10,000주', '번호 주주명 주소 주식수', '1 이대표 서울 강남구 77 6,000', '2 김배우 서울 강남구 77 3,000'].join('\n')
  const p4 = readShareholderDoc(bad, '이대표')
  check('D-303 검산이 안 맞으면(합 9,000 ≠ 총수 10,000) sure 아님 — 바로 넣지 않는다', !p4.sure && p4.check === 'none' && p4.holders.length === 2, JSON.stringify(p4))
  check('D-303 서명 줄 · 회사 이름 줄은 주주가 아님', !readShareholderDoc(pdf + '\n위와 같이 확인함 2026.03.31 주식회사 미래바이오랩 대표이사 이대표 (인)', '').holders.some((h) => h.name.includes('미래바이오랩')))
  const merge = readShareholderDoc(['주주명부', ['주주명', '주식의 종류', '주식수'].join(T), ['이대표', '보통주', '5,000'].join(T), ['이대표', '우선주', '1,000'].join(T), ['합계', '', '6,000'].join(T)].join('\n'), '이대표')
  check('D-303 같은 사람 두 줄(보통주 · 우선주)은 합침 · 1명 회사', merge.sure && merge.holders.length === 1 && merge.holders[0].shares === 6000, JSON.stringify(merge))
}

// D-304 등기부등본 → 대표 취임일 · 1주의 금액 · 발행주식 총수(자본금 검산) / 정관 · 규정 → 대표이사 지급배수
{
  const full = [
    '등기사항전부증명서(말소사항 포함)',
    '등기번호 131114',
    '상호 주식회사 가나테크',
    '본점 경기도 성남시 분당구 판교로 255번길 9-22',
    '1주의 금액 금 5,000 원',
    '발행할 주식의 총수 100,000 주',
    '발행주식의 총수와 그 종류 및 각각의 수 자본금의 액 변경연월일 등기연월일',
    '발행주식의 총수 10,000 주',
    '보통주식 10,000 주 금 50,000,000 원',
    '발행주식의 총수 20,000 주',
    '보통주식 20,000 주 금 100,000,000 원 2022.05.10 변경 2022.05.12 등기',
    '임원에 관한 사항',
    '사내이사 박지훈 801231-1******',
    '2015 년 07 월 21 일 취임 2015 년 07 월 23 일 등기',
    '대표이사 박지훈 801231-1****** 경기도 성남시 분당구 판교로 1',
    '2015 년 07 월 21 일 취임 2015 년 07 월 23 일 등기',
    '2018 년 07 월 21 일 중임 2018 년 07 월 25 일 등기',
    '2021 년 07 월 21 일 중임 2021 년 07 월 26 일 등기',
    '사내이사 이수민 850505-2******',
    '2019 년 03 월 02 일 취임 2019 년 03 월 05 일 등기',
    '2022 년 03 월 02 일 사임 2022 년 03 월 04 일 등기',
    '회사성립연월일 2015 년 07 월 21 일',
  ].join('\n')
  const r = readRegistryTax(full, '박지훈')
  check('D-304 등기부: 1주의 금액 5,000 · 발행주식 총수는 마지막(증자 뒤) 20,000 — "발행할 주식의 총수 100,000" 아님', r?.par === 5000 && r?.totalShares === 20000, JSON.stringify(r))
  check('D-304 등기부: 자본금 1억 = 5,000 × 20,000 검산(확실)', r?.capital === 100_000_000 && r?.sharesSure === true && r?.parSure === true, JSON.stringify(r))
  check('D-304 등기부: 대표 처음 취임 2015-07-21(중임으로 이어짐) · 확실 · 근거', r?.ceoStart === '2015-07-21' && r?.ceoStartSure === true && !!r?.ceoStartNote.includes('2018-07-21 중임'), JSON.stringify(r))
  check('D-304 등기부: 대표 이름을 몰라도 대표이사 줄의 사람', readRegistryTax(full, '')?.ceoStart === '2015-07-21')
  check('D-304 등기부: 주민번호는 결과에 없음', !JSON.stringify(r).includes('801231'))
  const now = ['등기사항일부증명서(현재 유효사항)', '1주의 금액 금 5,000 원', '발행주식의 총수 20,000 주', '임원에 관한 사항', '대표이사 박지훈 801231-1******', '2024 년 07 월 21 일 중임 2024 년 07 월 25 일 등기'].join('\n')
  const r2 = readRegistryTax(now, '박지훈')
  check('D-304 현재 유효사항(중임만): 처음 취임일을 모른다 — 확실하지 않음 · 까닭', r2?.ceoStart === '2024-07-21' && r2?.ceoStartSure === false && !!r2?.ceoStartNote.includes('말소사항 포함'), JSON.stringify(r2))
  check('D-304 자본금이 없으면 총수는 확실하지 않음(액면가는 한 가지라 확실)', r2?.sharesSure === false && r2?.parSure === true)
  const gap = [...full.split('\n').slice(0, 12), '대표이사 박지훈', '2015 년 07 월 21 일 취임', '2018 년 07 월 21 일 퇴임', '2020 년 01 월 10 일 취임'].join('\n')
  check('D-304 퇴임 뒤 한 달 넘게 비었다가 다시 취임 → 다시 취임한 날부터', readRegistryTax(gap, '박지훈')?.ceoStart === '2020-01-10', JSON.stringify(readRegistryTax(gap, '박지훈')))
  check('D-304 등기부가 아닌 글은 null', readRegistryTax('사업자등록증 등록번호 124-81-00998', '') === null)

  check('D-304 퇴직금 규정 표: 직위 · 지급배수 칸 → 대표이사 3', readRetireMultiple(['임원퇴직금지급규정', '제3조(지급배수) 임원의 퇴직금은 아래 배수로 한다', ['직위', '지급배수'].join('\t'), ['대표이사', '3'].join('\t'), ['이사', '2'].join('\t')].join('\n')) === 3)
  check('D-304 정관 글: "대표이사 3배, 이사 2배"', readRetireMultiple('정관 제40조(임원의 퇴직금) 임원의 퇴직금은 퇴직 전 3년 평균 연봉의 10분의 1에 근속연수와 다음 배수를 곱한다. 대표이사 3배, 이사 2배') === 3)
  check('D-304 배수가 없는 정관은 null(대표이사 3인 이내 같은 말을 배수로 읽지 않음)', readRetireMultiple('정관 제30조 대표이사는 이사회 결의로 3인 이내로 둔다. 제40조 임원의 퇴직금은 주주총회 결의로 정한다.') === null)
  check('D-304 대표이사 배수가 둘로 갈리면 고르지 않음', readRetireMultiple('퇴직금 지급규정 대표이사 3배 … 개정 전 대표이사 2배') === null)
}

console.log(`\ntax-plan: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
