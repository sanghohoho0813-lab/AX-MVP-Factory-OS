/**
 * 매출 · 비용 시험 (D-142).
 *  - 매출은 계약 수금 항목에서: 입금일 달 = 들어온 돈 · 받기로 한 날 달 = 들어올 예정 · 이번 달엔 미수금 · 날짜 없는 청구 가능도
 *  - 조건 대기 · 날짜 없는 예전 항목 · 아직 안 나눈 계약금액 = 시기 미정(달에 안 넣음)
 *  - 정기 결제: 매월 N일(31일 → 그 달 마지막 날) · 연 결제 · 시작 전 · 해지 뒤 · 달러 환산 · 다음 결제일 · 3일 안 결제
 *  - 비용: 그 달 쓴 돈 · 영업자 수수료(준 날) · 분류별 · CSV · 금액 글 읽기
 * 실행: npm run test:finance
 */
import { normalizeClientOps } from '../clientOpsService'
import {
  DEFAULT_SETTINGS,
  isActiveSub,
  addMonths,
  chargeDateIn,
  costCsv,
  costInMonth,
  krwShort,
  monthSummary,
  monthlyEquivalent,
  moneyText,
  nextCharge,
  normalizeExpense,
  normalizeIncome,
  normalizeSettings,
  normalizeSubscription,
  outlook,
  parseAmount,
  rateFor,
  withRate,
  revenueInMonth,
  toKrw,
  undatedRevenue,
  upcomingCharges,
  type Expense,
  type Subscription,
} from '../finance/financeCore'

let pass = 0
let fail = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) pass += 1
  else {
    fail += 1
    console.log('FAIL', name, detail === undefined ? '' : JSON.stringify(detail))
  }
}

const TODAY = '2026-10-02'
const S = { usdKrw: 1400, rateSet: true }

const sub = (p: Partial<Subscription>): Subscription => ({
  id: 's',
  name: 'Claude',
  category: 'ai',
  amount: 20,
  currency: 'USD',
  cycle: 'monthly',
  billingDay: 5,
  billingMonth: 1,
  startDate: '',
  endDate: '',
  payMethod: 'corp_card',
  memo: '',
  createdAt: '',
  updatedAt: '',
  ...p,
})
const exp = (p: Partial<Expense>): Expense => ({ id: 'e', date: '2026-10-01', name: '택시', category: 'travel', amount: 12000, currency: 'KRW', payMethod: 'corp_card', memo: '', clientId: '', createdAt: '', updatedAt: '', ...p })

/* ---------------- 날짜 ---------------- */
{
  check('결제일: 매월 5일', chargeDateIn(sub({}), '2026-10') === '2026-10-05')
  check('결제일: 31일 → 9월 30일 · 2월 28일', chargeDateIn(sub({ billingDay: 31 }), '2026-09') === '2026-09-30' && chargeDateIn(sub({ billingDay: 31 }), '2027-02') === '2027-02-28')
  check('결제일: 연 결제는 그 달에만', chargeDateIn(sub({ cycle: 'yearly', billingMonth: 3, billingDay: 10 }), '2027-03') === '2027-03-10' && chargeDateIn(sub({ cycle: 'yearly', billingMonth: 3 }), '2026-10') === '')
  check('결제일: 시작 전 달은 없음', chargeDateIn(sub({ startDate: '2026-10-10' }), '2026-10') === '' && chargeDateIn(sub({ startDate: '2026-10-10' }), '2026-11') === '2026-11-05')
  check('결제일: 해지 뒤 없음', chargeDateIn(sub({ endDate: '2026-10-31' }), '2026-11') === '' && chargeDateIn(sub({ endDate: '2026-10-31' }), '2026-10') === '2026-10-05')
  check('다음 결제: 오늘 이후 첫 날', nextCharge(sub({ billingDay: 1 }), TODAY) === '2026-11-01' && nextCharge(sub({ billingDay: 2 }), TODAY) === '2026-10-02')
  check('쓰는 중: 오늘 해지하면 해지한 것 · 내일 해지면 아직 쓰는 중', !isActiveSub(sub({ endDate: TODAY }), TODAY) && isActiveSub(sub({ endDate: '2026-10-03' }), TODAY))
  check('다음 결제: 해지했으면 없음', nextCharge(sub({ endDate: '2026-10-01' }), TODAY) === '')
  check('달 넘기기: 12월 + 1 = 다음 해 1월 · 1월 − 1', addMonths('2026-12', 1) === '2027-01' && addMonths('2026-01', -1) === '2025-12')
  const up = upcomingCharges([sub({ id: 'a', billingDay: 2 }), sub({ id: 'b', billingDay: 5 }), sub({ id: 'c', billingDay: 6 }), sub({ id: 'd', billingDay: 3, endDate: '2026-10-01' }), sub({ id: 'z', amount: 0, billingDay: 3 })], TODAY)
  check('3일 안 결제: 오늘 · 5일 (6일 · 해지 · 금액 0 빠짐)', up.map((x) => `${x.sub.id}${x.inDays}`).join() === 'a0,b3', up.map((x) => x.sub.id))
}

/* ---------------- 돈 ---------------- */
{
  check('달러 환산', toKrw(20, 'USD', S) === 28000 && toKrw(28000, 'KRW', S) === 28000)
  check('연 결제 한 달 치', monthlyEquivalent(sub({ cycle: 'yearly', amount: 120000, currency: 'KRW' }), S) === 10000)
  check('글자: $20 · 28,000원', moneyText(20, 'USD') === '$20' && moneyText(28000, 'KRW') === '28,000원')
  check('짧게: 1억 2,000만원 · 850만원 · 28,000원 · 100만 아래는 정확히 336,000원', krwShort(120_000_000) === '1억 2,000만원' && krwShort(8_500_000) === '850만원' && krwShort(28000) === '28,000원' && krwShort(336000) === '336,000원', [krwShort(120_000_000), krwShort(8_500_000)])
  check('금액 읽기: 2.8만 · 1억2천 · 15,000원 · $20 · 20달러', parseAmount('2.8만')?.amount === 28000 && parseAmount('1억2천')?.amount === 120_000_000 && parseAmount('15,000원')?.amount === 15000 && parseAmount('$20')?.currency === 'USD' && parseAmount('20달러')?.amount === 20)
  check('금액 읽기: 3천만 · 500만원', parseAmount('3천만')?.amount === 30_000_000 && parseAmount('500만원')?.amount === 5_000_000, [parseAmount('3천만'), parseAmount('500만원')])
  check('금액 읽기: 1억2천만 · 숫자만', parseAmount('1억2천만')?.amount === 120_000_000 && parseAmount('120000000')?.amount === 120_000_000)
  check('금액 읽기: 순서 틀린 단위(만억)는 못 읽음', parseAmount('3만2억') === null)
  check('금액 읽기: 글자 · 0 은 못 읽음', parseAmount('abc') === null && parseAmount('0') === null && parseAmount('') === null)
  check('환율 설정: 이상한 값은 기본', normalizeSettings({ usdKrw: 5 }).usdKrw === DEFAULT_SETTINGS.usdKrw && normalizeSettings({ usdKrw: 1385.5, rateSet: true }).usdKrw === 1385.5)
}

/* ---------------- 매출 ---------------- */
const recs = [
  normalizeClientOps({
    id: 'c1',
    companyName: '한솔',
    status: 'active',
    contract: { kind: 'cash', cashAmount: 30_000_000, signedAt: '2026-09-01' },
    fees: [
      { id: 'f1', kind: 'deposit', label: '계약금', amount: 5_000_000, dueDate: '', receivedAt: '2026-10-01', agentFee: 500_000, agentName: '김영업', agentPaidAt: '2026-10-02' },
      { id: 'f2', kind: 'interim', label: '중도금', amount: 10_000_000, dueDate: '2026-10-20', receivedAt: null },
      { id: 'f3', kind: 'interim', label: '잔금', amount: 5_000_000, dueDate: '2026-11-10', receivedAt: null },
      { id: 'f4', kind: 'success', label: '성공보수', amount: 7_000_000, dueDate: '', receivedAt: null, conditionKind: 'funding_100m' },
      { id: 'f5', kind: 'deposit', label: '9월 입금', amount: 1_000_000, dueDate: '', receivedAt: '2026-09-15' },
    ],
  } as never),
  normalizeClientOps({
    id: 'c2',
    companyName: '선한',
    status: 'active',
    fees: [
      { id: 'g1', kind: 'deposit', label: '밀린 돈', amount: 2_000_000, dueDate: '2026-09-20', receivedAt: null },
      { id: 'g2', kind: 'deposit', label: '계약 시', amount: 3_000_000, dueDate: '', receivedAt: null, conditionKind: 'on_contract' },
      { id: 'g3', kind: 'etc', label: '옛 항목', amount: 900_000, dueDate: '', receivedAt: null },
    ],
  } as never),
  normalizeClientOps({ id: 'c3', companyName: '보관', status: 'active', archivedAt: '2026-09-01T00:00:00Z', fees: [{ id: 'h1', kind: 'deposit', label: '보관 미수', amount: 4_000_000, dueDate: '2026-10-25', receivedAt: null }, { id: 'h2', kind: 'deposit', label: '보관 입금', amount: 600_000, dueDate: '', receivedAt: '2026-10-01' }] } as never),
]
{
  const oct = revenueInMonth(recs, '2026-10', TODAY)
  check('10월 들어온 돈 = 계약금 500만 + 보관 업체 입금 60만', oct.received === 5_600_000, oct.received)
  check('10월 들어올 예정 = 중도금 1,000만 + 밀린 200만 + 계약 시 300만 (조건 대기 · 옛 항목 · 보관 미수 빠짐)', oct.expected === 15_000_000, oct.lines.map((l) => `${l.label}:${l.kind}`))
  check('10월 그중 미수금 200만', oct.overdue === 2_000_000)
  const nov = revenueInMonth(recs, '2026-11', TODAY)
  check('11월 들어올 예정 = 잔금 500만만(미수금은 이번 달에만)', nov.expected === 5_000_000 && nov.received === 0, nov.lines.map((l) => l.label))
  const sep = revenueInMonth(recs, '2026-09', TODAY)
  check('지난달 9월: 들어온 돈 100만 · 예정 0', sep.received === 1_000_000 && sep.expected === 0)
  const und = undatedRevenue(recs, TODAY)
  check('시기 미정: 조건 대기 700만 · 날짜 없는 옛 항목 90만 · 안 나눈 계약 200만(3,000만 − 항목 2,800만)', und.waiting === 7_000_000 && und.undated === 900_000 && und.unplanned === 2_000_000, und)
  check('시기 미정: 업체별 큰 순', und.byClient[0].clientId === 'c1' && /조건 대기/.test(und.byClient[0].why) && /안 나눈 계약금액/.test(und.byClient[0].why))
  check('매출 계산이 기록을 바꾸지 않음', recs[0].fees[1].receivedAt === null && recs[0].fees.length === 5)
}

/* ---------------- 비용 ---------------- */
{
  const subs = [sub({ id: 'a' }), sub({ id: 'b', name: 'Vercel', category: 'software', billingDay: 31 }), sub({ id: 'y', name: '도메인', amount: 33000, currency: 'KRW', cycle: 'yearly', billingMonth: 11, billingDay: 3 })]
  const exps = [exp({ id: 'e1' }), exp({ id: 'e2', date: '2026-10-15', name: '광고', category: 'marketing', amount: 300000, clientId: 'c1' }), exp({ id: 'e3', date: '2026-09-30', amount: 5000 })]
  const oct = costInMonth({ subscriptions: subs, expenses: exps, records: recs, settings: S }, '2026-10')
  check('10월 정기 결제 = $20 + $20 → 56,000원 (연 결제 빠짐)', oct.subscriptions === 56000, oct.subscriptions)
  check('10월 쓴 돈 = 12,000 + 300,000 (9월 것 빠짐)', oct.expenses === 312000)
  check('10월 영업자 수수료(준 날) = 50만', oct.agent === 500_000)
  check('10월 합계', oct.total === 56000 + 312000 + 500000)
  check('Vercel 31일 → 10월 31일', oct.lines.find((l) => l.name === 'Vercel')?.date === '2026-10-31')
  check('분류별: 수수료 > 광고 > AI 순', oct.byCategory.map((c) => c.category).slice(0, 3).join() === 'fee,marketing,ai', oct.byCategory)
  const nov = costInMonth({ subscriptions: subs, expenses: exps, records: recs, settings: S }, '2026-11')
  check('11월: 연 결제 도메인 33,000 들어감', nov.lines.some((l) => l.name === '도메인' && l.krw === 33000))
  const csv = costCsv(oct, (id) => (id === 'c1' ? '한솔' : ''))
  check('CSV: 머리줄 · 줄 수 · 업체 이름 · 엑셀 한글(BOM)', csv.startsWith('﻿날짜,항목,분류') && csv.split('\r\n').length === 1 + oct.lines.length && csv.includes(',한솔,'), csv.slice(0, 200))
  check('CSV: 쉼표 들어간 글은 따옴표', costCsv({ ...oct, lines: [{ ...oct.lines[0], name: 'A, B' }] }).includes('"A, B"'))

  const sum = monthSummary({ records: recs, subscriptions: subs, expenses: exps, settings: S }, '2026-10', TODAY)
  check('10월 남는 돈(지금) = 들어온 돈 − 나간 돈', sum.netSoFar === 5_600_000 - sum.costSoFar && sum.costSoFar === oct.lines.filter((l) => l.date <= TODAY).reduce((n, l) => n + l.krw, 0) && sum.costSoFar < oct.total)
  check('10월 남는 돈(예상) = 들어온 + 들어올 − 나간', sum.netExpected === 5_600_000 + 15_000_000 - oct.total)
  const o = outlook({ records: recs, subscriptions: subs, expenses: exps, settings: S }, TODAY, 6)
  check('앞으로 6달: 10월부터 3월', o.length === 6 && o[0].ym === '2026-10' && o[5].ym === '2027-03')
  check('앞으로: 정기 결제는 해마다 · 매달 들어감', o[3].cost.subscriptions === 56000 && o[1].cost.subscriptions === 56000 + 33000)
}

/* ---------------- 다듬기 ---------------- */
{
  check('정기 결제: 이름 없으면 null', normalizeSubscription({ name: ' ' }, 'x', 'now') === null)
  const s = normalizeSubscription({ name: 'X', amount: -3, billingDay: 40, currency: 'EUR', category: '??', cycle: 'weekly', startDate: '2026/10/01', payMethod: '1234-5678' }, 'x', 'now')
  check('정기 결제: 이상한 값 다듬기', s?.amount === 0 && s?.billingDay === 1 && s?.currency === 'KRW' && s?.category === 'etc' && s?.cycle === 'monthly' && s?.startDate === '' && s?.payMethod === '', s)
  check('비용: 금액 · 날짜 없으면 null', normalizeExpense({ amount: 0, date: '2026-10-01' }, 'x', 'now') === null && normalizeExpense({ amount: 10, date: '10/1' }, 'x', 'now') === null)
  check('비용: 이름 없으면 분류 이름', normalizeExpense({ amount: 10, date: '2026-10-01', category: 'meal' }, 'x', 'now')?.name === '식대 · 접대')
  check('카드번호 같은 칸 없음', !Object.keys(normalizeExpense({ amount: 10, date: '2026-10-01', cardNumber: '1234' }, 'x', 'now') ?? {}).includes('cardNumber'))
}

// D-149: 돈 검토로 찾은 것
{
  check('금액: 1억5000 → 1억 5천만 · 3천5백만 · 3천5백 · 1억2천', parseAmount('1억5000')?.amount === 150_000_000 && parseAmount('3천5백만')?.amount === 35_000_000 && parseAmount('3천5백')?.amount === 3_500 && parseAmount('1억2천')?.amount === 120_000_000, JSON.stringify([parseAmount('1억5000'), parseAmount('3천5백만'), parseAmount('3천5백'), parseAmount('1억2천')]))
  check('금액: 2.8만 · 천만 · 15,000원 · 1억 (그대로)', parseAmount('2.8만')?.amount === 28_000 && parseAmount('천만')?.amount === 10_000_000 && parseAmount('15,000원')?.amount === 15_000 && parseAmount('1억')?.amount === 100_000_000)
  check('짧은 금액: 199,995,000 → 2억원(10,000만 아님) · 99,995,000 → 1억원', krwShort(199_995_000) === '2억원' && krwShort(99_995_000) === '1억원', [krwShort(199_995_000), krwShort(99_995_000)])
  const usd = normalizeExpense({ date: '2026-03-10', name: 'AWS', category: 'software', amount: 100, currency: 'USD', usdKrw: 1300 }, 'e1', '2026-03-10T00:00:00Z')!
  const later = { ...DEFAULT_SETTINGS, usdKrw: 1450, rateSet: true }
  const mc = costInMonth({ subscriptions: [], expenses: [usd], records: [], settings: later }, '2026-03')
  check('달러 비용: 적을 때 환율(1,300원)로 — 나중에 환율을 1,450으로 바꿔도 13만원 그대로', mc.lines[0]?.krw === 130_000, mc.lines[0]?.krw)
  const old = normalizeExpense({ date: '2026-03-10', name: 'AWS', category: 'software', amount: 100, currency: 'USD' }, 'e2', '2026-03-10T00:00:00Z')!
  check('달러 비용: 환율 없는 예전 기록만 지금 환율', costInMonth({ subscriptions: [], expenses: [old], records: [], settings: later }, '2026-03').lines[0]?.krw === 145_000)
  const csv = costCsv(costInMonth({ subscriptions: [], expenses: [normalizeExpense({ date: '2026-03-11', name: '=HYPERLINK("x")', category: 'etc', amount: 1000, currency: 'KRW', memo: '+추가결제\r줄' }, 'e3', '2026-03-11T00:00:00Z')!], records: [], settings: DEFAULT_SETTINGS }, '2026-03'))
  check("CSV: 수식처럼 보이는 글은 ' 를 붙여 글자로 · \\r 이 든 칸은 따옴표", csv.includes(`"'=HYPERLINK(""x"")"`) && csv.includes(`"'+추가결제\r줄"`), csv.split('\r\n')[1])
  // 지난 달 — 그 달에 받기로 했는데 못 받은 돈
  const rec = normalizeClientOps({ id: 'm1', companyName: '샤인', fees: [{ id: 'f1', kind: 'deposit', label: '착수금', amount: 10_000_000, dueDate: '2026-08-15', receivedAt: null }] } as never)
  const aug = revenueInMonth([rec], '2026-08', '2026-10-03')
  check('지난 달: 8월에 받기로 한 1,000만원 못 받음 → 8월 화면 미수금 1,000만', aug.overdue === 10_000_000, JSON.stringify(aug))
  // 조건부 수금 — 숨은 날짜를 두지 않는다
  const cond = normalizeClientOps({ id: 'm2', companyName: '샤인', fees: [{ id: 'f2', kind: 'success', label: '성공보수', amount: 5_000_000, dueDate: '2026-09-10', receivedAt: null, conditionKind: 'funding_50m' }], fundingApplications: [] } as never)
  check('조건부 수금: 예전 날짜(9-10)가 남아 있지 않음', cond.fees[0].dueDate === '', cond.fees[0].dueDate)
}

// D-150: 달러 정기 결제 — 그 달 환율
{
  const sub150 = normalizeSubscription({ name: 'Figma', category: 'software', amount: 100, currency: 'USD', cycle: 'monthly', billingDay: 5, startDate: '2026-01-05' }, 's150', '2026-01-01T00:00:00Z')!
  const s0 = { ...DEFAULT_SETTINGS, usdKrw: 1300, rateSet: true }
  const s1 = withRate(s0, 1450, '2026-10')
  check('환율 바꾸기: 10월부터 1,450 · 9월은 1,300 그대로', rateFor(s1, '2026-10') === 1450 && rateFor(s1, '2026-09') === 1300 && s1.usdKrw === 1450, JSON.stringify(s1))
  const sep = costInMonth({ subscriptions: [sub150], expenses: [], records: [], settings: s1 }, '2026-09')
  const oct = costInMonth({ subscriptions: [sub150], expenses: [], records: [], settings: s1 }, '2026-10')
  check('달러 정기 결제: 9월 13만원 · 10월 14.5만원', sep.lines[0]?.krw === 130_000 && oct.lines[0]?.krw === 145_000, [sep.lines[0]?.krw, oct.lines[0]?.krw])
  check('환율 기록: 저장했다 읽어도 남음', normalizeSettings(JSON.parse(JSON.stringify(s1))).rateHistory?.length === 2)
  // D-211: 아직 정하지 않은(1,400 가정) 환율은 지난 달에 박지 않는다 — 처음 정한 환율이 지난 달에도
  const first = withRate({ ...DEFAULT_SETTINGS, rateSet: false }, 1380, '2026-10')
  check('D211 처음 정한 환율은 지난 달에도 그 환율(예전: 9월은 1,400 가정 그대로)', rateFor(first, '2026-09') === 1380 && rateFor(first, '2026-10') === 1380 && first.rateSet === true, JSON.stringify(first))
  const second = withRate(first, 1450, '2026-11')
  check('D211 그 뒤에 바꾸면 그 달부터(10월 1,380 · 11월 1,450)', rateFor(second, '2026-10') === 1380 && rateFor(second, '2026-11') === 1450)
}

// D-496 직접 적는 매출 — 받았어요 · 받을 예정 · 미수금(계약 수금과 같은 규칙)
{
  const T = '2026-10-15'
  const inc = (id: string, date: string, amount: number, received: boolean) => normalizeIncome({ date, name: id, category: 'lecture', amount, received }, id, '2026-10-01T00:00:00Z')!
  const list = [inc('강의', '2026-10-03', 1_100_000, true), inc('자문', '2026-10-20', 300_000, false), inc('밀린', '2026-09-28', 200_000, false), inc('지난달 받은', '2026-09-10', 500_000, true)]
  const oct = revenueInMonth([], '2026-10', T, list)
  check('D-496 10월: 받은 110만 → 들어온 돈 · 20일 받을 30만 → 예정 · 9월에 못 받은 20만 → 이번 달 미수금', oct.received === 1_100_000 && oct.expected === 500_000 && oct.overdue === 200_000, JSON.stringify(oct))
  check('D-496 직접 적은 줄 표시(source manual · incomeId)', oct.lines.every((l) => l.source === 'manual' && !!l.incomeId) && oct.lines[0].kind === 'received')
  const sep = revenueInMonth([], '2026-09', T, list)
  check('D-496 9월 화면: 받은 50만 · 못 받고 지난 20만', sep.received === 500_000 && sep.overdue === 200_000 && sep.expected === 0, JSON.stringify(sep))
  const sum = monthSummary({ records: [], subscriptions: [], expenses: [], settings: DEFAULT_SETTINGS, incomes: list }, '2026-10', T)
  check('D-496 한 달 요약에 들어감(남는 돈 예상 = 110만 + 50만)', sum.netExpected === 1_600_000, sum.netExpected)
  check('D-496 다듬기: 금액 · 날짜 없으면 버림 · 받았는지 빠지면 받은 것으로 · 모르는 분류는 기타', normalizeIncome({ date: '2026-10-01' }, 'x', T) === null && normalizeIncome({ amount: 1000 }, 'y', T) === null && normalizeIncome({ date: '2026-10-01', amount: 1000 }, 'z', T)?.received === true && normalizeIncome({ date: '2026-10-01', amount: 1000, category: 'xx' }, 'w', T)?.category === 'etc')
  check('D-496 예전처럼 부르면(직접 적은 매출 없이) 그대로', revenueInMonth([], '2026-10', T).lines.length === 0)
}

console.log(`\nfinance: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
