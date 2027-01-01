/** D-1020 통장 내역 — 읽기 · 받을 돈과 견주기 · 이미 적은 것 빼기 · 저장 · 되돌리기 */
import { readTableFile } from '../clientBulkFile'
import { BANK_FILE_ROWS, readBank, matchIns, matchOuts, nameHit, fitOf, bankId, learnable, type BankIn, type BankInput, type BankRow } from '../bankStatement'
import { saveIns, saveOuts, undoBank } from '../bankSave'
import { DEFAULT_SETTINGS, monthSummary, type Expense, type Income, type Subscription } from '../finance/financeCore'
import { createClient, editClient, listClients } from '../clientOpsService'
import { listExpenses, listIncomes, saveExpense, saveIncome } from '../finance/financeStore'
import type { ClientOpsRecord, FeeItem } from '../../types/clientOps'
import { receiptAsk } from '../command/registerCommand'
import { fileAsk, receiptSaid } from '../assistant/vault'
import { readReceipt } from '../finance/receiptRead'
import { RECEIPT_CASES, RECEIPT_TODAY } from './receiptCases'

const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: unknown }).localStorage ??= {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size },
}
let pass = 0
let fail = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) pass++
  else {
    fail++
    console.log('FAIL', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 900))
  }
}
const T = '2026-12-29'
const fee = (id: string, label: string, amount: number, dueDate: string | null, over: Partial<FeeItem> = {}): FeeItem => ({ id, label, amount, dueDate, receivedAt: null, linkedService: null, note: '', ...over }) as FeeItem
const rec = (id: string, companyName: string, over: Partial<ClientOpsRecord> = {}): ClientOpsRecord => ({ id, companyName, representativeName: '', contactName: '', status: 'active', fees: [], services: {}, archivedAt: null, ...over }) as unknown as ClientOpsRecord
const tab = (rows: string[][]) => rows.map((r) => r.join('\t')).join('\n')
const input = (records: ClientOpsRecord[], over: Partial<BankInput> = {}): BankInput => ({ records, subscriptions: [], expenses: [], incomes: [], settings: DEFAULT_SETTINGS, own: [], workspaceId: null, ...over })

/* ── 읽기: 은행마다 다른 꼴(견본) ── */
const KB = tab([
  ['거래내역조회', '', '', '', '', '', ''],
  ['조회기간 : 2026.12.01 ~ 2026.12.29', '', '', '', '', '', ''],
  ['거래일시', '적요', '보낸분/받는분', '송금메모', '출금액', '입금액', '잔액', '거래점'],
  ['2026.12.24 10:31:22', '타행이체', '한솔테크(주)', '', '0', '300,000', '5,300,000', '강남'],
  ['2026.12.26 09:00:01', '체크카드', '스타벅스강남', '', '12,500', '0', '5,287,500', ''],
  ['합계', '', '', '', '12,500', '300,000', '', ''],
])
const k = readBank(KB)
check('국민 꼴 — 위의 제목 줄 · 합계 줄은 빼고 두 줄 · 날짜 · 들어온/나간 돈 · 이름', k.rows.length === 2 && k.rows[0].date === '2026-12-24' && k.rows[0].dir === 'in' && k.rows[0].amount === 300_000 && k.rows[0].who === '한솔테크(주)' && k.rows[1].dir === 'out' && k.rows[1].amount === 12_500, k)
check('기간 · 카드 내역 아님', k.from === '2026-12-24' && k.to === '2026-12-26' && !k.card)
const SH = tab([['거래일자', '거래시간', '적요', '출금(원)', '입금(원)', '내용', '잔액(원)', '거래점'], ['2026-12-24', '10:31:22', '이체', '', '300,000', '김한솔', '1,000,000', '인터넷'], ['2026-12-25', '11:00:00', '카드', '45,000', '', 'GS칼텍스', '955,000', '']])
check('신한 꼴 — 출금(원) · 입금(원) · 내용', readBank(SH).rows.map((r) => `${r.date}${r.dir}${r.amount}${r.who}`).join(' ') === '2026-12-24in300000김한솔 2026-12-25out45000GS칼텍스', readBank(SH).rows)
const WR = tab([['No.', '거래일시', '적요', '기재내용', '찾으신금액', '맡기신금액', '거래후 잔액', '취급기관', '메모'], ['1', '2026.12.24 10:31', '인터넷', '주식회사다움에너지', '0', '1,100,000', '9', '우리', '컨설팅비']])
check('우리 꼴 — 찾으신/맡기신금액 · 메모는 덧붙임', readBank(WR).rows[0]?.who === '주식회사다움에너지' && readBank(WR).rows[0]?.note === '컨설팅비' && readBank(WR).rows[0]?.amount === 1_100_000, readBank(WR))
const KKO = tab([['거래일시', '구분', '거래금액', '거래 후 잔액', '거래구분', '내용', '메모'], ['2026.12.24 10:31:22', '입금', '300,000', '1', '일반입금', '김한솔', ''], ['2026.12.25 10:31:22', '출금', '-5,500', '1', '체크카드결제', '씨유역삼점', '']])
check('카카오뱅크 꼴 — 부호로 들어온/나간 돈', readBank(KKO).rows.map((r) => r.dir + r.amount).join() === 'in300000,out5500', readBank(KKO))
const SIGNLESS = tab([['거래일시', '거래구분', '거래금액', '내용'], ['2026-12-24', '입금', '300,000', '가'], ['2026-12-25', '출금', '5,500', '나']])
check('부호가 없고 구분 칸만 있는 꼴', readBank(SIGNLESS).rows.map((r) => r.dir).join() === 'in,out')
const NH = '거래일자,출금금액,입금금액,거래후잔액,거래내용,거래기록사항,거래점\n20261224,0,"300,000","1,000",타행이체,한솔테크,강남'
check('농협 꼴(쉼표 파일) — 여덟 자리 날짜 · 타행이체는 이름이 아니다', readBank(NH).rows[0]?.who === '한솔테크' && readBank(NH).rows[0]?.date === '2026-12-24', readBank(NH))
const CARD = tab([['이용일자', '승인번호', '가맹점명', '이용금액', '취소여부'], ['2026.12.20', '123', '네이버파이낸셜', '33,000', 'N'], ['2026.12.21', '124', '쿠팡', '20,000', '취소'], ['2026.12.22', '125', '주유소', '-50,000', 'N']])
check('카드 내역 — 모두 나간 돈 · 취소한 결제는 빼기', readBank(CARD).card && readBank(CARD).rows.length === 1 && readBank(CARD).canceled === 2 && readBank(CARD).rows[0].dir === 'out' && readBank(CARD).rows[0].amount === 33_000, readBank(CARD))
check('제목 줄이 없으면 · 돈 칸이 없으면 그렇다고', readBank('한솔테크\t300,000\n다움\t200,000').problem === 'nohead' && readBank('거래일시\t내용\n2026-12-24\t가').problem === 'noamount' && readBank('').problem === 'empty')
const TWICE = tab([['거래일시', '입금액', '출금액', '내용', '잔액'], ['2026-12-24 10:00', '300,000', '', '김한솔', '1'], ['2026-12-24 10:00', '300,000', '', '김한솔', '2'], ['2026-12-24 10:00', '300,000', '', '김한솔', '2']])
const tw = readBank(TWICE).rows
check('같은 날 같은 사람이 같은 금액을 여러 번 보내도 줄마다 다른 이름 · 다시 읽으면 같은 이름', new Set(tw.map((r) => r.key)).size === 3 && readBank(TWICE).rows.map((r) => r.key).join() === tw.map((r) => r.key).join())
check('줄 이름에 사람 이름 · 금액이 남지 않는다', tw.every((r) => /^[0-9a-z]{6,14}$/.test(r.key)), tw[0]?.key)

/* ── 이름 ── */
const R = rec('a', '한솔테크놀로지(주)', { representativeName: '김한솔', contactName: '이과장' })
check('이름 — 회사 · 잘린 회사 이름 · 대표 · 직함 붙은 대표', ['㈜한솔테크놀로지', '한솔테크놀', '한솔테크놀로지김', '김한솔', '김한솔 대표', '김한솔(한솔)'].every((w) => nameHit(R, w) !== ''), ['㈜한솔테크놀로지', '한솔테크놀', '한솔테크놀로지김', '김한솔', '김한솔 대표', '김한솔(한솔)'].map((w) => nameHit(R, w)))
check('이름 — 비슷할 뿐인 것은 아니다', ['한솔', '한솔제지', '김한솔길', '김한', '이과', '스타벅스', ''].every((w) => nameHit(R, w) === ''), ['한솔', '한솔제지', '김한솔길', '김한', '이과', '스타벅스', ''].map((w) => nameHit(R, w)))
check('두 글자 회사는 똑같을 때만', nameHit(rec('b', '가온'), '가온') === 'company' && nameHit(rec('b', '가온'), '가온정밀') === '')
// D-1077 2027.1.1 지급분부터 사업소득 원천징수 3% → 2%(지방소득세까지 2.2%) — 2026년 입금은 3.3% 로만 · 보험 모집 등은 2027년에도 3.3%
check('금액 — 2.2%(2027년 1월 1일 입금부터) · 3.3% 는 그 뒤에도', fitOf(293_400, 300_000, '2027-01-04') === 'withheld22' && fitOf(293_400, 300_000, '2026-12-31') === null && fitOf(290_100, 300_000, '2027-01-04') === 'withheld' && fitOf(293_400, 300_000) === 'withheld22' && fitOf(3_911_999, 4_000_000, '2027-02-10') === 'withheld22')
check('금액 — 그대로 · 부가세 · 3.3%', fitOf(300_000, 300_000) === 'same' && fitOf(330_000, 300_000) === 'vat' && fitOf(290_100, 300_000) === 'withheld' && fitOf(310_000, 300_000) === null && fitOf(100, 0) === null)

/* ── 받을 돈과 견주기 ── */
const inRow = (date: string, who: string, amount: number, note = '') => ({ key: `${date}${who}${amount}`, date, dir: 'in' as const, amount, who, note })
const outRow = (date: string, who: string, amount: number, note = '') => ({ key: `${date}${who}${amount}`, date, dir: 'out' as const, amount, who, note })
const A = rec('a', '한솔테크(주)', { representativeName: '김한솔', fees: [fee('a1', '자문료 11월분', 300_000, '2026-11-25', { monthly: 's' }), fee('a2', '자문료 12월분', 300_000, '2026-12-25', { monthly: 's' }), fee('a3', '자문료 1월분', 300_000, '2027-01-25', { monthly: 's' })] })
const B = rec('b', '다움에너지', { representativeName: '박다움', fees: [fee('b1', '계약금', 1_000_000, '2026-12-20')] })
const C = rec('c', '선한식품', { representativeName: '이선한', fees: [fee('c1', '잔금', 500_000, '2026-12-22')] })
const ids = (x: BankIn) => (x.pick ? [x.pick] : x.options).map((o) => (o.income ? o.income.id : o.fees.map((f) => f.feeId).join('+'))).join('/')
const m1 = matchIns([inRow('2026-12-24', '김한솔', 300_000), inRow('2026-12-26', '한솔테크', 300_000), inRow('2026-12-21', '다움에너지', 1_100_000), inRow('2026-12-23', '홍길동', 500_000), inRow('2026-12-23', '이자', 1_234)], input([A, B, C]))
check('밀린 달부터 하나씩 · 부가세 붙은 금액 · 금액만 같으면 묻기 · 나머지', m1.map((x) => `${x.kind}:${ids(x)}`).join(' ') === 'match:b1 maybe:c1 other: match:a1 match:a2' && m1[0].fit === 'vat' && m1[0].why.includes('부가세'), m1.map((x) => [x.kind, x.why, ids(x)]))
const m2 = matchIns([inRow('2026-12-26', '한솔테크', 600_000)], input([A]))
check('두 달을 한 번에 보낸 돈 → 두 달 다', m2[0].kind === 'match' && ids(m2[0]) === 'a1+a2', m2)
const m3 = matchIns([inRow('2026-12-26', '한솔테크', 250_000)], input([A]))
check('이름은 맞는데 금액이 다르면 넣지 않고 알린다', m3[0].kind === 'differ' && !m3[0].pick && m3[0].why.includes('300,000원'), m3)
const m4 = matchIns([inRow('2026-11-25', '한솔테크', 300_000), inRow('2026-12-25', '한솔테크', 300_000)], input([{ ...A, fees: A.fees.map((f) => (f.id === 'a1' ? { ...f, receivedAt: '2026-11-26' } : f)) }]))
check('이미 입금으로 적은 달은 이미 적은 것 · 다음 달만 남는다', m4[0].kind === 'done' && m4[1].kind === 'match' && ids(m4[1]) === 'a2', m4.map((x) => [x.kind, x.why, ids(x)]))
const D1 = rec('d1', '새봄상사', { representativeName: '강하람', fees: [fee('d1f', '자문료', 200_000, '2026-12-25')] })
const D2 = rec('d2', '새봄물류', { representativeName: '강하람', fees: [fee('d2f', '자문료', 200_000, '2026-12-25')] })
const m5 = matchIns([inRow('2026-12-26', '강하람', 200_000)], input([D1, D2]))
check('한 대표의 회사가 둘이고 금액도 같으면 고르게 한다(저절로 고르지 않음)', m5[0].kind === 'maybe' && m5[0].options.length === 2, m5)
const m5b = matchIns([inRow('2026-12-26', '강하람', 200_000)], input([D1, { ...D2, fees: [fee('d2f', '자문료', 250_000, '2026-12-25')] }]))
check('금액으로 갈리면 그 회사', m5b[0].kind === 'match' && ids(m5b[0]) === 'd1f')
const inc = (id: string, name: string, amount: number, date: string, clientId = ''): Income => ({ id, name, amount, date, category: 'lecture', received: true, clientId, memo: '', createdAt: '', updatedAt: '' })
const m6 = matchIns([inRow('2026-12-24', '한솔테크', 300_000), inRow('2026-12-25', '중소기업지원센터', 300_000)], input([{ ...A, fees: A.fees.slice(1) }], { incomes: [inc('i1', '강의료', 300_000, '2026-12-25')] }))
check('이미 적은 매출은 이름이 맞는 업체의 입금을 가로채지 않는다 · 이름이 다르면 숨기지 않고 같은 돈일 수 있다고 알린다', m6[0].kind === 'match' && m6[1].kind === 'maybe' && m6[1].doubt && m6[1].why.includes('강의료'), m6.map((x) => [x.kind, x.why]))
const m7 = matchIns([inRow('2026-12-24', '홍마케', 3_000_000)], input([A], { own: ['홍마케', '한빛컨설팅'] }))
check('내 이름으로 들어온 돈은 따로 묻는다', m7[0].kind === 'own')
const m8 = matchIns([inRow('2026-10-01', '한솔테크', 300_000)], input([{ ...A, fees: [A.fees[2]] }]))
check('받을 날보다 한참 앞선 돈은 그 달 것으로 보지 않는다', m8[0].kind === 'differ' || m8[0].kind === 'other', m8)
check('보관한 업체는 보지 않는다', matchIns([inRow('2026-12-24', '한솔테크', 300_000)], input([{ ...A, archivedAt: '2026-12-01' } as ClientOpsRecord]))[0].kind === 'other')

const known = { ...C, fees: [fee('c0', '계약금', 500_000, '2026-11-20', { receivedAt: '2026-11-21', note: "계약 완료에서 · 통장 '홍길동'" }), ...C.fees] }
const m9 = matchIns([inRow('2026-12-23', '홍길동', 500_000)], input([known]))
check('전에 맞다고 한 이름은 다음부터 알아본다', m9[0].kind === 'match' && ids(m9[0]) === 'c1', m9)
{
  const many = Array.from({ length: 300 }, (_, i) => rec(`k${i}`, `시험업체${i}호`, { representativeName: `대표${i}`, fees: [fee(`k${i}f`, '자문료', 100_000 + i, '2026-12-25')] }))
  const lots = Array.from({ length: 2000 }, (_, i) => inRow('2026-12-26', `보낸분${i}`, 10_000 + i))
  const t0 = Date.now()
  matchIns(lots, input(many))
  check('업체 300곳 · 2,000줄도 2초 안', Date.now() - t0 < 2_000, Date.now() - t0)
}

{
  // 은행 '엑셀 내려받기' 는 이름만 .xls 이고 속은 웹 표인 곳이 많다
  const html = `<html><head><meta charset="utf-8"></head><body><table><tr><td colspan="4">거래내역 조회</td></tr><tr><th>거래일시</th><th>적요</th><th>보낸분/받는분</th><th>출금액(원)</th><th>입금액(원)</th></tr>
<tr><td>2026.12.24 10:21:33</td><td>타행이체</td><td>한솔테크&amp;파트너</td><td>0</td><td style="mso-number-format:'\\@'">500,000</td></tr></table></body></html>`
  const bytes = new TextEncoder().encode(html)
  const got = await readTableFile({ name: '거래내역.xls', type: 'application/vnd.ms-excel', size: bytes.length, arrayBuffer: async () => bytes.buffer as ArrayBuffer }, '통장 내역')
  const r = got.ok ? readBank(got.raw) : null
  check('이름만 .xls 인 은행 파일(웹 표)도 읽는다', r?.rows.length === 1 && r.rows[0].amount === 500_000 && r.rows[0].dir === 'in' && r.rows[0].who === '한솔테크&파트너' && r.rows[0].date === '2026-12-24', got.ok ? { raw: got.raw, r } : got)
}

{
  const two = rec('two', '두달상사', { fees: [fee('t1', '자문료 11월분', 300_000, '2026-11-25', { receivedAt: '2026-12-26' }), fee('t2', '자문료 12월분', 300_000, '2026-12-25', { receivedAt: '2026-12-26' }), fee('t3', '자문료 1월분', 300_000, '2027-01-25')] })
  const r = matchIns([inRow('2026-12-26', '두달상사', 600_000)], input([two]))
  check('두 달치를 한 번에 받아 적은 뒤 같은 내역을 또 넣으면 — 이미 적은 것(새 받을 돈에 맞추지 않는다)', r[0].kind === 'done' && r[0].why.includes('11월분 · 자문료 12월분'), r)
}

/* ── 나간 돈 ── */
const sub: Subscription = { id: 's1', name: '넷플릭스', category: 'software', amount: 17_000, currency: 'KRW', cycle: 'monthly', billingDay: 20, billingMonth: 1, startDate: '', endDate: '', payMethod: '', memo: '', createdAt: '', updatedAt: '' }
const exp: Expense = { id: 'e1', name: '택시비', category: 'travel', amount: 12_000, currency: 'KRW', date: '2026-12-23', payMethod: '', memo: '', clientId: '', createdAt: '', updatedAt: '' }
const o1 = matchOuts([outRow('2026-12-21', 'NETFLIX', 17_000), outRow('2026-12-23', '카카오T택시', 12_000), outRow('2026-12-23', '카카오T택시', 12_001), outRow('2026-12-25', '신한카드대금', 900_000), outRow('2026-12-26', '건강보험료', 210_000), outRow('2026-12-26', '홍마케', 1_000_000), outRow('2026-12-27', '박영업', 100_000)], input([rec('z', '가', { fees: [fee('z1', '계약금', 1_000_000, '2026-12-01', { agentFee: 100_000, agentName: '박영업', agentPaidAt: '2026-12-20' } as Partial<FeeItem>)] })], { subscriptions: [sub], expenses: [exp], own: ['홍마케'] }))
check('나간 돈 — 정기 결제 · 적은 비용 · 영업자 수수료는 이미 적은 것 · 카드값 · 내 돈 옮기기는 따로 · 분류', o1.map((x) => `${x.kind}:${x.category}`).join(' ') === 'done:etc done:travel cost:travel card:etc cost:tax own:etc done:etc', o1.map((x) => [x.row.who, x.kind, x.category, x.why]))

/* ── 저장 · 되돌리기 · 다시 넣기 ── */
{
  const made = await createClient(null, { companyName: '한솔테크(주)', status: 'active' })
  await editClient(null, made.id, (r) => ({ ...r, representativeName: '김한솔', fees: A.fees.slice(1, 3) }))
  const readAll = async () => input(await listClients(null), { incomes: await listIncomes(null), expenses: await listExpenses(null) })
  const st = readBank(tab([['거래일시', '입금액', '출금액', '내용', '잔액'], ['2026-12-24 10:00', '300,000', '', '김한솔', '1'], ['2026-12-25 11:00', '200,000', '', '서울교육센터', '2'], ['2026-12-26 11:00', '', '33,000', 'GS주유소', '3']])).rows
  const before = JSON.stringify((await listClients(null)).map((r) => [r.fees, r.activity]))
  const i1 = matchIns(st, await readAll())
  const d1 = await saveIns(null, i1.map((x) => ({ row: x.row, fees: x.pick?.fees ?? [], clientId: x.clientId, category: x.category, learn: true })))
  const d2 = await saveOuts(null, matchOuts(st, await readAll()).map((x) => ({ row: x.row, category: x.category })), false)
  const after = await readAll()
  const s = monthSummary({ records: [...after.records], subscriptions: [], expenses: [...after.expenses], incomes: [...after.incomes], settings: DEFAULT_SETTINGS }, '2026-12', T)
  check('저장 — 받을 돈은 통장 날로 입금 · 나머지는 매출 · 비용 · 그 달 합계에 한 번씩', after.records[0].fees[0].receivedAt === '2026-12-24' && after.records[0].fees[0].note === "통장 '김한솔'" && after.incomes.length === 1 && after.expenses.length === 1 && s.revenue.received === 500_000 && s.cost.total === 33_000, { s: s.revenue, c: s.cost.total })
  const again = matchIns(st, after)
  const againO = matchOuts(st, after)
  check('같은 내역을 또 넣으면 모두 이미 적은 것', again.every((x) => x.kind === 'done') && againO.every((x) => x.kind === 'done'), [again.map((x) => x.kind), againO.map((x) => x.kind)])
  check('매출 · 비용 줄 이름은 정해진 이름 하나', after.incomes[0].id === bankId('inc', null, st[1]) && after.expenses[0].id === bankId('exp', null, st[2]))
  await undoBank(null, d1)
  await undoBank(null, d2)
  const back = await readAll()
  check('되돌리기 — 입금 · 활동 기록 · 매출 · 비용이 처음대로', back.incomes.length === 0 && back.expenses.length === 0 && JSON.stringify(back.records.map((r) => [r.fees, r.activity])) === before)
}

/* ── 독립 검토에서 나온 것 — 켜 두는 것은 확실한 것만 · 숨기는 것은 분명한 것만 ── */
{
  // 받기로 한 날 그대로 적어 둔 12월분(실제 입금 12/20) — 1월분에 켠 채로 맞추지 않는다
  const r = rec('x', '한빛상사', { fees: [fee('x12', '자문료 12월분', 300_000, '2026-12-10', { receivedAt: '2026-12-10', monthly: 's' }), fee('x1', '자문료 1월분', 300_000, '2027-01-10', { monthly: 's' })] })
  const v = matchIns([inRow('2026-12-20', '한빛상사', 300_000)], input([r]))[0]
  check('이미 적은 달 돈을 다음 달 돈에 켜 두지 않는다 — 까닭과 함께 묻는다', v.kind === 'maybe' && v.doubt && v.why.includes('12/10') && ids(v) === 'x1', v)
  const n = matchIns([inRow('2026-12-12', '한빛상사', 300_000)], input([r]))[0]
  check('며칠 다르게 적은 입금은 이미 적은 것', n.kind === 'done', n)
  const late = rec('y', '늦은상사', { fees: [fee('y11', '자문료 11월분', 300_000, '2026-11-10', { receivedAt: '2026-12-01' }), fee('y12', '자문료 12월분', 300_000, '2026-12-10')] })
  const l = matchIns([inRow('2026-12-05', '늦은상사', 300_000)], input([late]))[0]
  check('며칠 전에 늦은 달을 받았고 이번 달 돈도 곧이면 — 숨기지 않고 묻는다', l.kind === 'maybe' && ids(l) === 'y12', l)
  const ahead = matchIns([inRow('2026-12-15', '앞선상사', 300_000)], input([rec('z', '앞선상사', { fees: [fee('z1', '자문료 1월분', 300_000, '2027-01-10')] })]))[0]
  check('아직 받을 날이 먼 돈은 켜 두지 않는다', ahead.kind === 'maybe' && ahead.why.includes('1/10'), ahead)
}
{
  const two = (id: string, name: string) => rec(id, name, { representativeName: '강하람', fees: [fee(`${id}11`, '자문료 11월분', 200_000, '2026-11-25'), fee(`${id}12`, '자문료 12월분', 200_000, '2026-12-25')] })
  const v = matchIns([inRow('2026-12-26', '강하람', 400_000)], input([two('p', '새봄상사'), two('q', '새봄물류')]))[0]
  check('회사가 둘인 대표가 두 달치를 한 번에 — 고르는 것도 두 달 묶음', v.kind === 'maybe' && ids(v) === 'p11+p12/q11+q12', ids(v))
}
{
  const A1 = rec('n1', '한솔테크', { fees: [fee('n1f', '자문료', 300_000, '2026-12-25')] })
  const A2 = rec('n2', '한솔테크놀로지', { fees: [fee('n2f', '자문료', 500_000, '2026-12-25')] })
  const v = matchIns([inRow('2026-12-26', '한솔테크놀로지', 300_000)], input([A1, A2]))[0]
  check('이름이 그대로인 업체가 있으면 비슷한 업체에 맞추지 않는다', v.kind === 'differ' && v.clientId === 'n2', v)
  const w = matchIns([inRow('2026-12-26', '한솔테크놀로지', 300_000)], input([A1]))[0]
  check('이름이 섞여 있을 뿐이면 켜 두지 않고 묻는다', w.kind === 'maybe' && w.why.includes('이름이 조금 달라요'), w)
  check('회사 이름 뒤에 숫자 · 띄어쓰기로 붙은 글은 그대로 맞는 것', ['한솔테크 12월 자문료', '한솔테크12월분', '주식회사 한솔테크 김대표'].every((x) => matchIns([inRow('2026-12-26', x, 300_000)], input([A1]))[0].kind === 'match'))
}
{
  const r = rec('s', '선한식품', { representativeName: '이선한', fees: [fee('s1', '잔금', 500_000, '2026-12-22', { receivedAt: '2026-12-23' })] })
  const v = matchIns([inRow('2026-12-23', '홍길동', 500_000)], input([r]))[0]
  check('보낸 이름이 달라도 이미 손으로 입금 적은 돈이면 알린다(모두 고르기에 안 들어감)', v.kind === 'other' && v.doubt && v.why.includes('선한식품 잔금'), v)
  const arch = matchIns([inRow('2026-12-23', '선한식품', 500_000)], input([{ ...r, archivedAt: '2026-12-24' } as ClientOpsRecord]))[0]
  check('보관한 업체에 적어 둔 입금도 이미 적은 것', arch.kind === 'done', arch)
}
{
  const owe = { ...inc('w1', '서울교육센터 강의료', 500_000, '2026-12-20'), received: false }
  const v = matchIns([inRow('2026-12-26', '서울교육센터', 500_000)], input([], { incomes: [owe] }))[0]
  check('받을 돈으로 적어 둔 매출이면 그 줄을 받음으로', v.kind === 'match' && v.pick?.income?.id === 'w1', v)
  const u = matchIns([inRow('2026-12-26', '김아무개', 500_000)], input([], { incomes: [owe] }))[0]
  check('이름이 다르면 그 매출인지 묻는다', u.kind === 'maybe' && u.options[0].income?.id === 'w1', u)
}
{
  const cost = (id: string, name: string, amount: number, date: string): Expense => ({ ...exp, id, name, amount, date })
  const o = matchOuts([outRow('2026-12-16', '스타벅스', 4_500), outRow('2026-12-16', '국밥집', 17_000), outRow('2026-12-20', 'NETFLIX', 17_000)], input([], { subscriptions: [sub], expenses: [cost('exp_bank_zz', '스타벅스', 4_500, '2026-12-15')] }))
  check('앞 파일에서 적은 어제 커피 때문에 오늘 커피가 숨지 않는다 · 정기 결제는 이름이 맞는 줄만', o.map((x) => `${x.kind}${x.doubt ? '?' : ''}`).join(' ') === 'cost cost done', o.map((x) => [x.row.who, x.kind, x.why]))
  const usd: Subscription = { ...sub, id: 'g', name: '챗GPT', amount: 20, currency: 'USD', billingDay: 14 }
  const g = matchOuts([outRow('2026-12-15', 'OPENAI *CHATGPT SUBSCR', 29_870), outRow('2027-01-01', '카카오택시', 23_000)], input([], { subscriptions: [usd], expenses: [cost('e9', '택시비', 23_000, '2026-12-31')] }))
  check('달러 정기 결제(환율 차이)는 이미 적은 것 · 달이 바뀌는 무렵의 비용도 알린다', g.map((x) => `${x.kind}${x.doubt ? '?' : ''}`).join(' ') === 'done cost?', g.map((x) => [x.kind, x.why]))
  const same = matchOuts([outRow('2026-12-15', '점심식당', 9_000), outRow('2026-12-15', '서점', 9_000)], input([], { expenses: [cost(bankId('exp', null, outRow('2026-12-15', '서점', 9_000)), '서점', 9_000, '2026-12-15')] }))
  check('같은 파일에서 뒤 줄만 적어도 앞 줄이 숨지 않는다', same.map((x) => x.kind).join(' ') === 'cost done', same.map((x) => [x.kind, x.why]))
  const hand = matchOuts([outRow('2026-12-23', '김밥천국', 9_000)], input([], { expenses: [cost('e8', '점심', 9_000, '2026-12-23')] }))[0]
  check('손으로 적은 비용과 이름이 다르면 숨기지 않고 알린다', hand.kind === 'cost' && hand.doubt && hand.why.includes('점심'), hand)
  const card = matchOuts(['농협비씨카드', 'NH농협카드', 'IBK카드출금', '기업BC카드', '카카오뱅크카드', '신한카드'].map((w, i) => outRow('2026-12-25', w, 100_000 + i)), input([]))
  check('카드값 — 은행 이름이 붙은 꼴도', card.every((x) => x.kind === 'card'), card.map((x) => [x.row.who, x.kind]))
  check('체크카드로 쓴 돈은 카드값이 아니다', matchOuts([{ ...outRow('2026-12-25', '스타벅스', 4_500, '체크카드결제'), byCard: true }], input([]))[0].kind === 'cost')
}
{
  const E = tab([['거래일자', '내용', '입금액', '출금액'], ['2.0261224E7', '한솔테크', '1.0E7', '0'], ['20261224103122', '다움', '16500000.0', '0'], ['2026/12/24 오후 3:20', '가온', '1.65E7', '0']])
  check('엑셀이 1.0E7 로 적은 천만 원 넘는 금액 · 붙여 쓴 날짜도 읽는다', readBank(E).rows.map((r) => `${r.date.slice(5)}:${r.amount}`).join() === '12-24:10000000,12-24:16500000,12-24:16500000' && readBank(E).skipped === 0, readBank(E))
  check('출금 칸에 - 를 붙여 적어도 나간 돈', readBank(tab([['거래일자', '내용', '입금액', '출금액'], ['2026-12-24', '가', '0', '-5,500']])).rows[0]?.dir === 'out')
  const K2 = tab([['거래일시', '거래금액', '거래구분', '내용'], ['2026-12-24', '-15,500', '체크카드결제', '씨유'], ['2026-12-25', '15,500', '체크카드결제취소', '씨유']])
  check('부호를 적는 통장은 구분 글로 부호를 뒤집지 않는다(결제취소 = 돌려받은 돈)', readBank(K2).rows.map((r) => r.dir).join() === 'out,in', readBank(K2).rows)
  const C1 = tab([['이용일자', '이용가맹점', '이용금액', '상태'], ['2026-12-01', '가게', '50,000', '승인취소'], ['2026-12-02', '나게', '20,000', '정상매입'], ['2026-12-03', '다게', '10,000', '승인']])
  check('카드 — 취소가 상태 칸에 적힌 꼴 · 정상매입 · 승인은 그대로', readBank(C1).rows.map((r) => r.who).join() === '나게,다게' && readBank(C1).canceled === 1, readBank(C1))
  const C2 = tab([['이용일자', '가맹점명', '이용금액'], ['2026-12-01', '가게', '33,000'], ['2026-12-02', '나게', '20,000'], ['2026-12-03', '가게', '-33,000']])
  check('취소가 - 줄로 오면 원래 결제와 함께 지운다', readBank(C2).rows.map((r) => r.who).join() === '나게', readBank(C2).rows)
  const N2 = tab([['거래일자', '입금금액', '출금금액', '거래내용', '거래기록사항'], ['2026-12-24', '300,000', '0', '스마트당행', '김한솔']])
  check('이체 방법(스마트당행)은 이름이 아니다', readBank(N2).rows[0]?.who === '김한솔', readBank(N2).rows)
  const H2 = tab([['거래일자', '거래금액', '', '내용'], ['', '출금', '입금', ''], ['2026-12-24', '5,000', '', '가'], ['2026-12-25', '', '300,000', '나']])
  check('두 줄 제목(거래금액 아래 출금 · 입금)', readBank(H2).rows.map((r) => r.dir + r.amount).join() === 'out5000,in300000', readBank(H2))
  const DD = tab([['결제일자', '이용일자', '가맹점명', '이용금액'], ['2027-01-14', '2026-12-10', '가게', '5,000']])
  check('카드값 빠지는 날이 아니라 쓴 날', readBank(DD).rows[0]?.date === '2026-12-10', readBank(DD).rows)
  check('쉼표 파일 — 따옴표 안의 탭 · ="날짜" 꼴', readBank('거래일시,내용,입금액,출금액\n"2026-12-24 10:00\t","한솔테크","300,000","0"\n="20261225","다움","200,000","0"').rows.map((r) => r.date).join() === '2026-12-24,2026-12-25', readBank('거래일시,내용,입금액,출금액\n"2026-12-24 10:00\t","한솔테크","300,000","0"\n="20261225","다움","200,000","0"'))
  const HD = tab([['거래일자', '구분', '거래구분', '내용', '거래금액'], ['2026-12-24', '입금', '입금', '입금', '300,000']])
  check('칸마다 은행 말만 적힌 줄을 제목 줄로 버리지 않는다', readBank(HD).rows.length === 1, readBank(HD))
  const long = tab([['거래일자', '내용', '입금액', '출금액'], ...Array.from({ length: 5_200 }, (_, i) => ['2026-12-24', `가${i}`, '1,000', '0'])])
  check('너무 길면 잘랐다고 알린다', readBank(long).rows.length === 5_000 && readBank(long).cut === 200)
}
{
  // 엑셀 2003 XML · 이름만 .xls 인 탭 글 · PDF
  const file = (name: string, text: string) => { const b = new TextEncoder().encode(text); return { name, type: '', size: b.length, arrayBuffer: async () => b.buffer as ArrayBuffer } }
  const xml = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="거래내역"><Table><Row><Cell><Data ss:Type="String">거래일자</Data></Cell><Cell><Data ss:Type="String">내용</Data></Cell><Cell><Data ss:Type="String">입금액</Data></Cell></Row><Row><Cell><Data ss:Type="String">2026-12-24</Data></Cell><Cell><Data ss:Type="String">가</Data></Cell><Cell><Data ss:Type="Number">300000</Data></Cell></Row></Table></Worksheet></Workbook>`
  const x = await readTableFile(file('a.xls', xml), '통장 내역')
  check('엑셀 2003 XML(.xls)', x.ok && readBank(x.raw).rows.length === 1, x)
  const t = await readTableFile(file('b.xls', '거래일자\t내용\t입금액\n2026-12-24\t가\t300,000'), '통장 내역')
  check('이름만 .xls 인 탭 글', t.ok && readBank(t.raw).rows.length === 1, t)
  const pdf = await readTableFile(file('c.xls', '%PDF-1.4\n1 0 obj << /A, /B >>'), '통장 내역')
  check('이름만 .xls 인 PDF 는 읽었다고 하지 않는다', !pdf.ok, pdf)
}
{
  // 저장 — 받을 돈 매출 · 두 기기 · 은행 말은 배우지 않기 · 되돌리기는 우리 것만
  const made = await createClient(null, { companyName: '배움상사', status: 'active' })
  await editClient(null, made.id, (r) => ({ ...r, fees: [fee('l1', '잔금', 700_000, '2026-12-22', { note: '계약 완료에서' })] }))
  const f = { clientId: made.id, clientName: '배움상사', feeId: 'l1', label: '잔금', amount: 700_000, dueDate: '2026-12-22' }
  const feeNow = async () => (await listClients(null)).find((c) => c.id === made.id)?.fees[0]
  const d1 = await saveIns(null, [{ row: inRow('2026-12-23', '현금입금', 700_000), fees: [f], clientId: made.id, category: 'etc', learn: true }])
  check('은행 말(현금입금)은 업체 이름으로 배우지 않는다', (await feeNow())?.note === '계약 완료에서' && d1.keys.length === 1, await feeNow())
  await undoBank(null, d1)
  const d2 = await saveIns(null, [{ row: inRow('2026-12-23', '홍길동', 700_000), fees: [f], clientId: made.id, category: 'etc', learn: true }])
  await editClient(null, made.id, (r) => ({ ...r, fees: r.fees.map((x) => ({ ...x, note: `${x.note} · 세금계산서 발행` })) }))
  await undoBank(null, d2)
  check('되돌리면 통장 이름만 빠지고 그 사이 적은 메모는 남는다', (await feeNow())?.note === '계약 완료에서 · 세금계산서 발행' && !(await feeNow())?.receivedAt, await feeNow())
  const d3 = await saveIns(null, [{ row: inRow('2026-12-24', '홍길동', 700_000), fees: [{ ...f, feeId: 'none' }], clientId: made.id, category: 'etc' }])
  check('그 사이 지워진 돈이면 적었다고 하지 않는다', d3.keys.length === 0 && d3.kept === 1 && d3.received?.wrote.length === 0, d3)
  const row = outRow('2026-12-27', '문구점', 8_000)
  const e1 = await saveOuts(null, [{ row, category: 'office' }], false)
  await saveExpense(null, { ...e1.expenses[0], name: '토너', memo: '직접 고침' })
  const e2 = await saveOuts(null, [{ row, category: 'etc' }], false)
  check('다른 기기에서 고친 줄을 처음 값으로 덮지 않는다', e2.kept === 1 && e2.expenses.length === 0 && (await listExpenses(null)).find((x) => x.id === e1.expenses[0].id)?.name === '토너')
  const owe = await saveIncome(null, { name: '서울교육센터 강의료', amount: 900_000, date: '2026-12-20', category: 'lecture', received: false, clientId: '', memo: '메모' })
  const g1 = await saveIns(null, [{ row: inRow('2026-12-26', '서울교육센터', 900_000), fees: [], income: owe, clientId: '', category: 'lecture' }])
  const g = (await listIncomes(null)).filter((x) => x.amount === 900_000)
  check('받을 돈으로 적어 둔 매출은 새 줄 없이 받음으로', g.length === 1 && g[0].received && g[0].date === '2026-12-26' && g[0].memo === '메모', g)
  await undoBank(null, g1)
  const h = (await listIncomes(null)).filter((x) => x.amount === 900_000)
  check('되돌리면 다시 받을 돈으로', h.length === 1 && !h[0].received && h[0].date === '2026-12-20', h)
}

/* ── 두 번째 검토 — 틀린 달 · 틀린 업체에 켜 두지 않기 ── */
{
  const months = (id: string, name: string, list: [string, string][], over: Partial<ClientOpsRecord> = {}) => rec(id, name, { fees: list.map(([m, due]) => fee(`${id}${m}`, `자문료 ${m}월분`, 300_000, due, { monthly: 's' })), ...over })
  const four = months('h', '한솔테크', [['9', '2026-09-25'], ['10', '2026-10-25'], ['11', '2026-11-25'], ['12', '2026-12-25']])
  const a = matchIns([inRow('2026-12-26', '한솔테크', 300_000)], input([four]))[0]
  check('넉 달이 밀렸는데 한 줄이면 어느 달인지 묻는다 — 가까운 달부터', a.kind === 'maybe' && ids(a) === 'h12/h11/h10/h9', ids(a))
  const b = matchIns(['09-26', '10-26', '11-26', '12-26'].map((d) => inRow(`2026-${d}`, '한솔테크', 300_000)), input([four]))
  check('밀린 달만큼 줄이 다 있으면 앞 달부터 하나씩', b.map((x) => `${x.kind}:${ids(x)}`).join(' ') === 'match:h9 match:h10 match:h11 match:h12', b.map((x) => [x.kind, ids(x)]))
  const c = matchIns([inRow('2026-12-10', '한솔테크', 300_000), inRow('2027-01-25', '한솔테크', 300_000)], input([months('h', '한솔테크', [['12', '2026-12-25'], ['1', '2027-01-25']])]))
  check('미리 낸 달은 묻고, 뒤 줄이 그 달을 가로채지 않는다', c.map((x) => `${x.kind}:${ids(x)}`).join(' ') === 'maybe:h12 match:h1', c.map((x) => [x.kind, x.why, ids(x)]))
  const d = matchIns([inRow('2026-12-23', '홍길동', 300_000)], input([months('h', '한솔테크', [['11', '2026-11-25'], ['12', '2026-12-25']])]))[0]
  check('이름을 몰라도 두 달 다 고를 수 있다', d.kind === 'maybe' && ids(d) === 'h12/h11', ids(d))
  const e = matchIns([inRow('2026-12-26', '한솔테크', 600_000)], input([four]))[0]
  check('두 달치를 한 번에 보냈는데 넉 달이 밀렸으면 어느 두 달인지 묻는다', e.kind === 'maybe' && ids(e) === 'h11+h12/h10+h11/h9+h10', ids(e))
  const mix = rec('mx', '섞인상사', { fees: [fee('m1', '자문료 11월분', 300_000, '2026-11-25', { monthly: 's' }), fee('m2', '잔금', 2_000_000, '2026-12-10'), fee('m3', '자문료 12월분', 300_000, '2026-12-25', { monthly: 's' })] })
  const f = matchIns([inRow('2026-12-26', '섞인상사', 600_000)], input([mix]))[0]
  check('사이에 다른 돈이 끼어 있어도 매달 받는 돈 두 달치', f.kind === 'match' && ids(f) === 'm1+m3', f)
}
{
  const owe = (id: string, name: string, date: string, clientId = ''): Income => ({ ...inc(id, name, 500_000, date), received: false, clientId })
  const H = rec('h', '한솔테크')
  const ask = (row: BankRow, records: ClientOpsRecord[], incomes: Income[]) => matchIns([row], input(records, { incomes }))[0]
  const v1 = ask(inRow('2026-12-26', '서울교육센터', 500_000), [], [inc('g1', '서울교육센터 12월 강의료', 500_000, '2026-12-20'), owe('g2', '서울교육센터 1월 강의료', '2027-01-05')])
  check('받을 돈으로 적어 둔 매출 — 며칠 전 같은 돈을 이미 받았으면 묻는다', v1.kind === 'maybe' && v1.doubt, v1)
  const v2 = ask(inRow('2026-12-26', '한솔테크놀로지', 500_000), [H], [owe('g3', '추가 자문', '2026-12-26', 'h')])
  const v3 = ask(inRow('2026-12-26', '한국컨설팅협회', 500_000), [], [owe('g4', '컨설팅', '2026-12-26')])
  const v4 = ask(inRow('2026-12-26', '서울교육센터', 500_000), [], [owe('g5', '서울교육센터 강의료', '2027-01-30')])
  check('이름이 비슷할 뿐 · 흔한 이름 · 받을 날이 먼 매출은 켜 두지 않는다', [v2, v3, v4].every((x) => x.kind === 'maybe'), [v2, v3, v4].map((x) => [x.kind, x.why]))
}
{
  // 적고 난 뒤 다시 맞출 때 — 방금 적은 줄은 자기 돈만 갖는다
  const S = rec('s', '선한식품', { fees: [fee('s11', '자문료 11월분', 300_000, '2026-11-25'), fee('s12', '자문료 12월분', 300_000, '2026-12-25', { receivedAt: '2026-12-25' })] })
  const D = rec('d', '다움에너지', { fees: [fee('d12', '자문료 12월분', 300_000, '2026-12-25', { receivedAt: '2026-12-25' })] })
  const [r1, r2] = [inRow('2026-12-25', '현금입금', 300_000), inRow('2026-12-25', '선한식품', 300_000)]
  const v = matchIns([r1, r2], input([S, D], { wrote: new Map([[r1.key, ['d:d12']]]) }))
  check('이미 적은 것이던 다른 업체 줄이 밀린 달로 풀리지 않는다', v.map((x) => x.kind).join(' ') === 'done done' && v[1].clientId === 's', v.map((x) => [x.kind, x.why]))
}
{
  const paidOnly = rec('p', '한빛상사', { fees: [fee('p1', '잔금', 300_000, '2026-12-10', { receivedAt: '2026-12-10' })] })
  const v = matchIns([inRow('2026-12-20', '한빛상사', 300_000)], input([paidOnly]))[0]
  check('받을 날로 적어 둔 돈이 열흘 늦게 들어왔으면 알린다(매출로 두 번 세지 않게)', v.kind === 'other' && v.doubt && v.why.includes('12/10'), v)
  const two = rec('q', '두달상사', { fees: [fee('q1', '자문료 11월분', 300_000, '2026-11-25', { receivedAt: '2026-12-25' }), fee('q2', '자문료 12월분', 300_000, '2026-12-25', { receivedAt: '2026-12-25' }), fee('q3', '자문료 1월분', 300_000, '2027-01-25')] })
  const w = matchIns([inRow('2026-12-26', '두달상사', 600_000)], input([two]))[0]
  check('두 달치를 하루 다르게 적었어도 이미 적은 것', w.kind === 'done', w)
  const S = rec('s', '선한식품', { fees: [fee('s1', '잔금', 500_000, '2026-12-28', { receivedAt: '2026-12-28' }), fee('s2', '자문료 1월분', 500_000, '2027-01-25')] })
  const y = matchIns([inRow('2027-01-02', '선한식품', 500_000), inRow('2027-01-20', '이자', 10)], input([S]))[0]
  check('지난달 파일에서 적은 돈 때문에 이달 줄이 숨지 않는다', y.kind === 'maybe' && ids(y) === 's2', y)
  const z = matchIns([inRow('2026-12-26', '한솔테크', 300_000)], input([rec('h', '한솔테크', { fees: [fee('h12', '자문료 12월분', 300_000, '2026-12-25')] })], { incomes: [{ ...inc('t1', '한솔테크 특강', 300_000, '2026-12-23'), clientId: 'h' }] }))[0]
  check('손으로 적은 매출이 받을 돈 입금을 숨기지 않는다', z.kind === 'maybe' && ids(z) === 'h12' && z.why.includes('특강'), z)
}
{
  const made = (name: string, date: string): Income => ({ ...inc('inc_bank_zz', name, 300_000, date) })
  const v = matchIns([inRow('2026-12-26', '김한솔', 300_000)], input([], { incomes: [made('한솔테크', '2026-12-26')] }))[0]
  check('다른 파일에서 적은 같은 날 같은 금액의 매출이면 알린다', v.kind === 'other' && v.doubt, v)
  const e: Expense = { ...exp, id: 'exp_bank_zz', name: '스타벅스강남', amount: 12_500, date: '2026-12-26' }
  const o = matchOuts([outRow('2026-12-26', '스타벅스 강남R점', 12_500)], input([], { expenses: [e] }))[0]
  check('통장에서 적은 체크카드 줄을 카드 내역으로 또 넣으면 알린다', o.kind === 'cost' && o.doubt && o.why.includes('스타벅스강남'), o)
  const agent = rec('ag', '가나상사', { fees: [fee('ag1', '계약금', 1_000_000, '2026-12-01', { receivedAt: '2026-12-01', agentName: '박영업', agentFee: 100_000, agentPaidAt: '2026-12-20' })] })
  const g = matchOuts([outRow('2026-12-18', '특허수수료', 100_000), outRow('2026-12-20', '박영업', 100_000)], input([agent]))
  check('영업자 수수료는 그 사람 이름으로만', g.map((x) => x.kind).join(' ') === 'cost done', g.map((x) => [x.kind, x.why]))
  const f = matchOuts([outRow('2026-12-24', '강남면옥', 12_000)], input([], { expenses: [{ ...exp, name: '강남 택시', amount: 12_000, date: '2026-12-22' }] }))[0]
  check('두 글자 겹침만으로 비용을 숨기지 않는다', f.kind === 'cost' && f.doubt, f)
}
{
  const H = (over: Partial<FeeItem> = {}) => rec('h', '한솔테크', { fees: [fee('h1', '자문료', 300_000, '2027-01-25', over)] })
  check('여럿이 같이 쓰는 이름(카카오페이 · 토스 · 무통장입금 · 국민은행)은 배우지도 알아보지도 않는다', ['카카오페이', '토스', '무통장입금', '국민은행', 'KG이니시스'].every((n) => learnable({ who: n }) === '' && nameHit(H({ note: `통장 '${n}'` }), n) === '') && learnable({ who: '김경리' }) === '김경리')
  const G = rec('g', '가온', { fees: [fee('g1', '자문료', 300_000, '2026-12-25')] })
  const kinds = (who: string, note = '') => matchIns([inRow('2026-12-26', who, 300_000, note)], input([G, rec('h', '한솔테크', { fees: [fee('h1', '자문료', 300_000, '2026-12-25')] })]))[0]
  check("두 글자 회사 — '가온 정밀' 은 묻고 '가온 12월 자문료' 는 그대로", kinds('가온 정밀').kind === 'maybe' && kinds('가온').kind === 'match' && kinds('가온 12월 자문료').kind === 'match', [kinds('가온 정밀').why, kinds('가온 12월 자문료').why])
  check('보낸 사람이 따로 있고 메모에만 업체 이름이면 묻는다', kinds('박소개', '한솔테크 소개비').kind === 'maybe', kinds('박소개', '한솔테크 소개비'))
  const far = matchIns([inRow('2026-12-26', '한솔테크놀로지', 1_000_000)], input([rec('h', '한솔테크')]))[0]
  check('비슷한 이름의 업체에 매출을 붙이지 않는다', far.kind === 'other' && far.clientId === '', far)
}
{
  const P = tab([['이용일자', '가맹점명', '이용금액', '취소여부', '취소금액'], ['2026-12-01', '가게', '50,000', '부분취소', '20,000'], ['2026-12-02', '나게', '9,000', 'N', '0']])
  check('부분 취소는 그만큼만 뺀다', readBank(P).rows.map((r) => r.amount).join() === '30000,9000', readBank(P))
  const Q = tab([['이용일자', '가맹점명', '이용금액', '상태'], ['2026-12-01', '스타벅스', '5,000', '정상'], ['2026-12-03', '스타벅스', '5,000', '승인취소'], ['2026-12-03', '스타벅스', '-5,000', '승인취소'], ['2026-12-04', '나게', '7,000', '정상']])
  check('취소 두 줄(취소 표시 + 반대 부호)이 다른 날 진짜 결제를 지우지 않는다', readBank(Q).rows.map((r) => r.date.slice(8)).join() === '01,04' && readBank(Q).canceled === 1, readBank(Q))
  const CC = tab([['거래일자', '적요', '내용', '입금액', '출금액'], ['2026-12-25', '신용카드', '삼성카드', '0', '900,000'], ['2026-12-26', '체크카드', '스타벅스', '0', '4,500']])
  check('통장의 신용카드 대금은 카드값(체크카드만 쓴 돈)', matchOuts(readBank(CC).rows, input([])).map((x) => x.kind).join() === 'card,cost', matchOuts(readBank(CC).rows, input([])).map((x) => [x.row.who, x.kind]))
  const R2 = tab([['거래일자', '거래금액', '내용', '잔액'], ['출금', '입금'], ['2026-12-24', '5,000', '', '가', '1'], ['2026-12-25', '', '300,000', '나', '2']])
  check('두 줄 제목 — 합친 칸을 채우지 않은 표', readBank(R2).rows.map((r) => r.dir + r.amount + r.who).join() === 'out5000가,in300000나', readBank(R2))
  const html = `<table><tr><th>거래일자</th><th>내용</th><th>입금액</th></tr>${Array.from({ length: 5_300 }, (_, i) => `<tr><td>2026-12-24</td><td>가${i}</td><td>1,000</td></tr>`).join('')}</table>`
  const bytes = new TextEncoder().encode(html)
  const got = await readTableFile({ name: 'big.xls', type: '', size: bytes.length, arrayBuffer: async () => bytes.buffer as ArrayBuffer }, '통장 내역', BANK_FILE_ROWS)
  check('긴 파일도 몇 줄을 못 읽었는지 말한다', got.ok && readBank(got.raw).rows.length === 5_000 && readBank(got.raw).cut === 300, got.ok ? [readBank(got.raw).rows.length, readBank(got.raw).cut] : got)
}

/* ── D-1071 영수증 — 사진에서 읽힌 글 → 낸 돈 · 쓴 날 · 가게 ── */
for (const c of RECEIPT_CASES) {
  const r = readReceipt(c.rows, c.loose, RECEIPT_TODAY)
  const got = [r.shop, r.amount, r.date, r.category, [...r.unsure].sort().join('+'), r.canceled, r.dollar]
  const want = [c.shop, c.amount, c.date, c.category, [...c.unsure].sort().join('+'), !!c.canceled, !!c.dollar]
  check(`영수증: ${c.name}`, JSON.stringify(got) === JSON.stringify(want), { got, want })
}

/* ── D-1071 영수증 → 저장 · 이미 적은 돈 · 뒤에 넣는 카드 내역 ── */
{
  const row = (date: string, amount: number, who: string, mark = ''): BankRow => ({ key: `receipt|${date}|${amount}|${who}|${mark}`, date, dir: 'out', amount, who, note: '', byCard: true })
  const as = { memo: '영수증', payMethod: '' as const, clientId: 'cli_x' }
  const coffee = row('2026-12-14', 4_500, '모모커피', '09:10')
  const d = await saveOuts('ws_r', [{ row: coffee, category: 'meal', as }], false)
  const again = await saveOuts('ws_r', [{ row: coffee, category: 'meal', as }], false)
  const mine = (await listExpenses('ws_r')).filter((x) => x.name === '모모커피')
  check('영수증 저장 — 메모 · 업체 · 두 번 눌러도 한 줄', d.expenses.length === 1 && again.expenses.length === 0 && again.kept === 1 && mine.length === 1 && mine[0].memo === '영수증' && mine[0].clientId === 'cli_x' && mine[0].id.includes('_receipt_'), mine)
  const next = matchOuts([row('2026-12-15', 4_500, '모모커피', '09:12')], input([], { expenses: mine, workspaceId: 'ws_r' }))
  check('다음 날 같은 커피값 영수증은 다른 돈', next[0].kind === 'cost' && !next[0].doubt, next)
  const same = matchOuts([row('2026-12-14', 4_500, '모모커피', '18:40')], input([], { expenses: mine, workspaceId: 'ws_r' }))
  check('같은 날 같은 가게 같은 금액은 이미 적은 돈으로 알린다', same[0].kind === 'done', same)
  const card = matchOuts(readBank(tab([['이용일', '가맹점명', '이용금액'], ['2026-12-15', '모모커피', '4,500'], ['2026-12-15', '다른식당', '9,000']])).rows, input([], { expenses: mine, workspaceId: 'ws_r' }))
  check('영수증으로 적은 돈은 뒤에 넣은 카드 내역(하루 뒤 날짜)에서 두 번 세지 않는다', card.map((x) => x.kind).join() === 'done,cost', card)
  const gpt: Subscription = { ...sub, id: 'gpt', name: 'ChatGPT', amount: 29_000, currency: 'KRW', billingDay: 12 }
  const ai = matchOuts([row('2026-12-12', 29_000, 'OPENAI CHATGPT')], input([], { subscriptions: [gpt] }))
  check('정기 결제로 세고 있는 영수증', ai[0].kind === 'done' && /정기 결제/.test(ai[0].why), ai)
  const back = await undoBank('ws_r', d)
  check('영수증 되돌리기', back.removed.expenses.length === 1 && (await listExpenses('ws_r')).every((x) => x.name !== '모모커피'), back)
}
/* 말로 — 영수증 창을 여는 말과 아닌 말 */
for (const t of ['영수증 찍어서 비용으로 적을래', '영수증 3장 비용으로 적어 줘', '영수증 등록해 줘', '영수증 사진 넣을게', '밀린 영수증 정리할래']) check(`말: ${t}`, receiptAsk(t), t)
for (const t of ['영수증 어떻게 넣어', '내일 영수증 정리하기 넣어 줘', '영수증 보내 달라고 문자 써 줘', '현금영수증 발행해 줘', '영수증 챙기라고 알려 줘', '한솔테크 영수증 받기 추가해 줘', '영수증 몇 년 보관해야 돼?']) check(`아닌 말: ${t}`, !receiptAsk(t), t)
for (const [t, want] of [['이 영수증 비용으로 적어 줘', true], ['영수증 등록해줘', true], ['이 영수증 서류함에 넣어 줘', false], ['이 영수증 얼마야', false]] as const) check(`붙인 사진: ${t}`, (fileAsk(t, { hasFile: true }) === 'new' && receiptSaid(t)) === want, fileAsk(t, { hasFile: true }))

console.log(`bank: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
