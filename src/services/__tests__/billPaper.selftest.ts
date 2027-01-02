/** D-1124 견적서 · 청구서 한 장 — 숫자 · 글자 금액 · 가져올 줄 · 종이 안전 · 보낸 표시 */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord, FeeItem } from '../../types/clientOps'
import { BILL_LINES_MAX, billSvg, billText, buildBill, feeLines, quoteLines, termsVat, textWidth, wonKorean, wrapText, type BillInput, type BillMe } from '../billPaper'
import { billNotices, withBillMade } from '../billSent'
import { withNoticeSent } from '../outbound'

let passed = 0
let failed = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) passed += 1
  else {
    failed += 1
    console.log('FAIL', name, got === undefined ? '' : `— ${JSON.stringify(got)}`)
  }
}
const T = '2027-01-05'
const AT = '2027-01-05T01:00:00.000Z'
const rec = (over: Record<string, unknown> = {}): ClientOpsRecord => normalizeClientOps({ id: 'c1', companyName: '(주)한빛정밀', contactName: '김한빛 대표', contactPhone: '010-1111-2222', status: 'active', createdAt: AT, updatedAt: AT, ...over } as never) as ClientOpsRecord
const fee = (o: Partial<FeeItem>): FeeItem => ({ id: 'f', label: '계약금', kind: 'deposit', amount: 1_650_000, status: 'unpaid', dueDate: '', createdAt: AT, ...o }) as FeeItem
const me: BillMe = { company: '미래성장컨설팅', ceo: '홍길동', bizNo: '220-81-62517', address: '충북 청주시 흥덕구 직지대로 123', kind: '서비스업 · 경영컨설팅', phone: '010-1234-5678', bank: '기업은행 123-456789-01-011 홍길동' }
const input = (o: Partial<BillInput>): BillInput => ({ kind: 'quote', no: '20270105-1000', on: T, until: '2027-02-04', lines: [], vat: 'none', terms: '', ...o })

/* 글자 금액 */
const K: [number, string][] = [[1_100_000, '일백일십만'], [3_300_000, '삼백삼십만'], [363_000, '삼십육만삼천'], [10_000, '일만'], [100_000_000, '일억'], [123_456_789, '일억이천삼백사십오만육천칠백팔십구'], [1_000_500, '일백만오백'], [20_010_000, '이천일만'], [0, '영']]
check('글자 금액', K.every(([n, w]) => wonKorean(n) === w), K.map(([n]) => wonKorean(n)))

/* 부가세 */
const line = (o: Record<string, unknown>) => ({ id: 'x', name: '자문', note: '', won: 1_000_000, every: 0 as const, on: true, ...o })
const ex = buildBill(rec(), input({ vat: 'excl', lines: [line({}), line({ id: 'y', won: 333_333 })] }), me)
check('따로 받음 — 줄 합 = 합계 · 공급가액 + 부가세 = 합계', ex.sums[0].supply === 1_333_333 && ex.sums[0].tax === ex.rows[0].tax! + ex.rows[1].tax! && ex.sums[0].total === ex.sums[0].supply + ex.sums[0].tax, ex.sums)
const inc = buildBill(rec(), input({ vat: 'incl', lines: [line({ won: 1_650_000 }), line({ id: 'y', won: 100 })] }), me)
check('금액에 들어 있음 — 적은 금액이 합계 그대로', inc.sums[0].total === 1_650_100 && inc.rows[0].supply === 1_500_000 && inc.rows[0].tax === 150_000, inc.rows)
const no = buildBill(rec(), input({ lines: [line({})] }), me)
check('안 나눔 — 부가세 칸 · 말이 없다', !no.split && !billSvg(no).includes('부가세') && !billText(no, rec(), '').includes('부가세') && no.sums[0].total === 1_000_000)
check('돈마다 적어 둔 부가세가 먼저', (() => { const d = buildBill(rec(), input({ vat: 'excl', lines: [line({ vat: 'incl', won: 1_100_000 })] }), me); return d.sums[0].total === 1_100_000 && d.sums[0].tax === 100_000 })())
check('비용 조건의 부가세 말 — 읽고, 나눠 적은 종이에는 또 적지 않는다', termsVat('계약할 때 절반, 부가세 별도') === 'excl' && termsVat('부가가치세 포함') === 'incl' && termsVat('매달 말일') === null && buildBill(rec(), input({ vat: 'excl', terms: '계약할 때 절반 · 마칠 때 절반, 부가세 별도', lines: [line({})] }), me).terms === '계약할 때 절반 · 마칠 때 절반' && buildBill(rec(), input({ vat: 'excl', terms: '부가세 별도 · 매달 말일', lines: [line({})] }), me).terms === '매달 말일' && buildBill(rec(), input({ vat: 'none', terms: '부가세 별도', lines: [line({})] }), me).terms === '부가세 별도')

/* 견적서 줄 */
const offer = rec({ status: 'waiting', sales: { stage: 'm2', proposal: { packages: ['벤처', '자문'], feeManwon: 300, status: '제안 완료', at: T, monthly: null, terms: '부가세 별도', lines: [{ name: '벤처기업 확인 준비', scope: '사업계획서 점검', fee: 300 }, { name: '월간 자문', scope: '', fee: 33, monthly: true }, { name: '세무조정 챙기기', scope: '', fee: 50, monthly: true, every: 12 }, { name: '특허 준비', scope: '', fee: 150, opt: true }, { name: '교육', scope: '', fee: null }] } } })
const q = quoteLines(offer)
check('제안서의 줄 그대로 · 원하시면은 꺼 둔 채 · 매달 · 해마다', q.length === 5 && q[0].won === 3_000_000 && q[1].every === 1 && q[2].every === 12 && !q[3].on && q[4].won === null, q)
const qd = buildBill(offer, input({ vat: 'excl', lines: q }), me)
check('한 번 · 매달 · 해마다 합계를 섞지 않는다', qd.sums.map((s) => `${s.every}:${s.total}`).join() === '0:3300000,1:363000,12:550000', qd.sums)
check('금액을 비운 줄은 협의 · 합계에 없다고 알린다', qd.open && billSvg(qd).includes('협의') && billText(qd, offer, '').includes('교육 — 금액 협의'))
const old = quoteLines(rec({ sales: { stage: 'm2', proposal: { packages: ['정책자금', '벤처'], feeManwon: 550, status: '제안 완료', at: T, monthly: null } } }))
check('상품표로 만든 제안 — 항목마다 금액을 지어내지 않고 한 줄', old.length === 1 && old[0].won === 5_500_000 && old[0].name === '정책자금 · 벤처', old)
check('제안이 없으면 빈 목록', quoteLines(rec()).length === 0)

/* 청구서 줄 */
const owed = rec({ fees: [fee({ id: 'a', dueDate: '2027-01-02' }), fee({ id: 'b', label: '중도금', dueDate: '2027-01-15', amount: 500_000 }), fee({ id: 'c', label: '잔금', dueDate: '2027-04-30' }), fee({ id: 'd', label: '받은 돈', status: 'received', receivedAt: '2027-01-03', dueDate: '2027-01-03' }), fee({ id: 'e', label: '성공보수', amount: null as never })] })
const b = feeLines(owed, T)
check('안 받은 돈만 · 지났거나 2주 안인 것만 켠 채', b.map((l) => `${l.id}${l.on ? '+' : '-'}`).join() === 'a+,b+,c-', b)
check('며칠 지났는지는 화면에만', b[0].hint?.includes('3일 지남') === true && !billSvg(buildBill(owed, input({ kind: 'bill', lines: b }), me)).includes('지남'))

/* 종이 */
const svg = billSvg(buildBill(rec({ companyName: '<script>&"한빛' }), input({ vat: 'excl', lines: [line({ name: '<b>자문</b>', note: 'a & b' })], terms: '<x>' }), { ...me, company: 'A & B <Co>' }))
check('어떤 이름이 와도 그림이 깨지지 않는다', !/<script|<b>|<x>|<Co>/.test(svg) && svg.includes('&lt;b&gt;자문') && svg.startsWith('<svg') && svg.trim().endsWith('</svg>'))
const long = buildBill(rec({ companyName: '주식회사 대한민국에서이름이가장긴회사를만들어보자는마음으로지은상호의회사' }), input({ kind: 'bill', vat: 'excl', terms: '가'.repeat(200), lines: Array.from({ length: 14 }, (_x, i) => line({ id: `l${i}`, name: '아주 긴 이름의 경영 컨설팅 업무와 그 뒤에 이어지는 여러 가지 일들', note: '설명이 두 줄을 넘어갈 만큼 길게 적혀 있을 때에도 표가 종이 밖으로 나가지 않아야 한다는 것을 보는 줄' })) }), me)
const lsvg = billSvg(long)
const shrink = Number(/scale\(([\d.]+)\)/.exec(lsvg)?.[1] ?? 1)
const low = Math.max(...[...lsvg.matchAll(/ y="([\d.]+)"/g)].map((m) => Number(m[1]))) * shrink
check('줄이 가득 차도 종이(A4) 안 — 한 장에 맞게 줄인다', long.rows.length === BILL_LINES_MAX && low < 1123 - 20 && shrink > 0.6, [low, shrink])
check('폭에 맞춰 나눈다', wrapText('충북 청주시 흥덕구 직지대로 123', 13, 120, 3).every((l) => textWidth(l, 13) <= 120) && wrapText('가'.repeat(100), 13, 100, 2).at(-1)!.endsWith('…'))
check('회사면 귀중 · 사람 이름이면 귀하', svg.includes('귀중') && billSvg(buildBill(rec({ companyName: '김민수', contactName: '김민수 대표' }), input({ lines: [line({})] }), me)).includes('귀하') && billSvg(buildBill(rec({ companyName: '다온' }), input({ lines: [line({})] }), me)).includes('귀중'))
check('내 정보의 빈 칸은 줄을 그리지 않는다', !billSvg(buildBill(rec(), input({ lines: [line({})] }), { ...me, ceo: '', address: '', kind: '' })).includes('업태'))

/* 글 */
const t = billText(buildBill(owed, input({ kind: 'bill', vat: 'incl', until: '2027-01-10', lines: b }), me), owed, '미래성장컨설팅 홍길동')
check('카톡 글 — 부르는 말 · 금액 · 내실 날 · 계좌', t.startsWith('안녕하세요, 김한빛 대표님. 미래성장컨설팅 홍길동입니다.') && t.includes('합계 2,150,000원 (부가세 포함)') && t.includes('2027년 1월 10일까지') && t.includes('입금 계좌: 기업은행'), t)
check('고객 글에 안 보일 것 0 — 지남 · 미수 · 영업자', !/지남|미수|영업자|수수료/.test(t))

/* 보낸 표시 */
const bd = buildBill(owed, input({ kind: 'bill', vat: 'incl', lines: b }), me)
const made = withBillMade(owed, bd, AT)!
check('활동 기록 한 줄 · 같은 종이는 한 번', made.activity.length === owed.activity.length + 1 && made.activity.some((a) => a.text.startsWith('청구서 20270105-1000')) && withBillMade(made, bd, AT) === null, made.activity[0])
const ns = billNotices(owed, ['a'], T, '미래성장', '')
check('[보냈어요] 는 그 돈의 입금 안내를 보낸 것으로', ns.length === 1 && ns[0].kind === 'fee' && (() => { const r = withNoticeSent(owed, ns[0], T, AT).record; return billNotices(r, ['a'], T, '미래성장', '').length === 0 })(), ns.map((n) => n.key))
check('고르지 않은 돈의 안내는 건드리지 않는다', billNotices(owed, ['c'], T, '미래성장', '').length === 0)

console.log(`bill: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
