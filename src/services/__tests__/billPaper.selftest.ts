/** D-1124 견적서 · 청구서 한 장 — 숫자 · 글자 금액 · 가져올 줄 · 종이 안전 · 보낸 표시 */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord, FeeItem } from '../../types/clientOps'
import { BILL_LINES_MAX, billSvg, billText, buildBill, feeLines, freshLines, quoteLines, readVatTerms, termsVat, textWidth, wonKorean, wrapText, type BillInput, type BillMe } from '../billPaper'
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
check('안 받은 돈만 · 지났거나 2주 안인 것만 켠 채', b.map((l) => `${l.id}${l.on ? '+' : '-'}`).join() === 'a+,b+,c-,e-' && b[3].won === null, b)
check('며칠 지났는지는 화면에만', b[0].hint?.includes('3일 지남') === true && !billSvg(buildBill(owed, input({ kind: 'bill', lines: b }), me)).includes('지남'))

/* 종이 */
const svg = billSvg(buildBill(rec({ companyName: '<script>&"한빛' }), input({ vat: 'excl', lines: [line({ name: '<b>자문</b>', note: 'a & b' })], terms: '<x>' }), { ...me, company: 'A & B <Co>' }))
check('어떤 이름이 와도 그림이 깨지지 않는다', !/<script|<b>|<x>|<Co>/.test(svg) && svg.includes('&lt;b&gt;자문') && svg.startsWith('<svg') && svg.trim().endsWith('</svg>'))
const long = buildBill(rec({ companyName: '주식회사 대한민국에서이름이가장긴회사를만들어보자는마음으로지은상호의회사' }), input({ kind: 'bill', vat: 'excl', terms: '가'.repeat(200), lines: Array.from({ length: 19 }, (_x, i) => line({ id: `l${i}`, name: '아주 긴 이름의 경영 컨설팅 업무와 그 뒤에 이어지는 여러 가지 일들', note: '설명이 두 줄을 넘어갈 만큼 길게 적혀 있을 때에도 표가 종이 밖으로 나가지 않아야 한다는 것을 보는 줄' })) }), me)
const lsvg = billSvg(long)
const shrink = Number(/scale\(([\d.]+)\)/.exec(lsvg)?.[1] ?? 1)
const low = Math.max(...[...lsvg.matchAll(/ y="([\d.]+)"/g)].map((m) => Number(m[1]))) * shrink
check('줄이 가득 차도 종이(A4) 안 — 한 장에 맞게 줄인다 · 못 들어간 줄은 몇 줄인지 알린다', long.rows.length === BILL_LINES_MAX && long.dropped === 4 && low < 1123 - 20 && shrink > 0.5, [low, shrink, long.dropped])
const year = buildBill(rec(), input({ kind: 'bill', vat: 'excl', lines: Array.from({ length: 12 }, (_x, i) => line({ id: `m${i}`, name: `${i + 1}월 자문료`, won: 330_000 })) }), me)
check('밀린 열두 달 — 모두 들어가고 합계도 맞는다', year.rows.length === 12 && year.dropped === 0 && year.sums[0].supply === 3_960_000 && !/scale\(/.test(billSvg(year)), year.sums)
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

/* 독립 검토에서 나온 것(D-1124) */
const doneOffer = { stage: 'contracted', proposal: { packages: ['벤처', '자문'], feeManwon: 333, status: '계약 완료', at: T, monthly: null, terms: '부가세 별도', lines: [{ name: '벤처', scope: '', fee: 300 }, { name: '자문', scope: '', fee: 33, monthly: true }] } }
check('계약까지 끝난 제안은 새 견적으로 내밀지 않는다', quoteLines(rec({ sales: doneOffer })).length === 0)
const renewed = quoteLines(rec({ sales: doneOffer, contract: { signedAt: '2026-02-01', termFrom: '2026-02-01', endsAt: '2027-01-31', renewal: { at: T, from: '2027-02-01', end: '2028-01-31', monthly: [{ id: 'm_1', name: '자문료', amount: 440_000 }, { id: 'm12_2', name: '조정료', amount: 0 }], once: [{ id: 'o1', name: '진단', amount: null }], terms: '', words: '', done: [], next: [] } } }))
check('재계약 제안이 있으면 그 새 금액', renewed.map((l) => `${l.name}:${l.won}:${l.every}`).join() === '자문료:440000:1,조정료:null:12,진단:null:0', renewed)
check('보류한 제안은 꺼 둔 채', quoteLines(rec({ sales: { ...doneOffer, stage: 'hold', proposal: { ...doneOffer.proposal, status: '보류' } } })).every((l) => !l.on && l.hint === '보류한 제안'))
const four = quoteLines(rec({ sales: { stage: 'm2', proposal: { packages: ['정책자금 컨설팅 패키지', '벤처기업 확인 지원', '기업부설연구소 설립 지원', 'ISO 9001 인증 지원'], feeManwon: 990, status: '제안 완료', at: T, monthly: { premium: 200, months: 24, rate: 0, netIncome: null } } } }))[0]
check('상품이 여럿이면 이름을 자르지 않는다 · 월 보험료는 넣지 않았다고', four.name === '정책자금 컨설팅 패키지 외 3건' && four.note.includes('ISO 9001 인증 지원') && four.hint === '월 보험료 200만원은 넣지 않았어요', four)
/** [글, 읽은 것, 뺀 뒤 남는 글] */
const TERMS: [string, string | null, string][] = [
  ['부가세 별도', 'excl', ''], ['VAT 별도', 'excl', ''], ['vat 포함', 'incl', ''], ['부가세는 별도입니다', 'excl', ''], ['부가세(10%) 별도', 'excl', ''], ['부가가치세 10% 별도', 'excl', ''],
  ['계약할 때 절반 · 마칠 때 절반, 부가세 별도', 'excl', '계약할 때 절반 · 마칠 때 절반'], ['부가세 별도 · 매달 말일', 'excl', '매달 말일'], ['부가세 별도로 받습니다', 'excl', ''],
  ['총액 330만원(부가세 포함, 출장비 별도)', 'incl', '총액 330만원(출장비 별도)'], ['총액 330만원 (부가세 포함)', 'incl', '총액 330만원'], ['300만원 부가세 별도', 'excl', '300만원'], ['총액에 부가세 포함', 'incl', '총액에 부가세 포함'],
  ['부가세 포함하지 않은 금액입니다', null, '부가세 포함하지 않은 금액입니다'], ['부가세 별도이며 계약일에 절반', null, '부가세 별도이며 계약일에 절반'], ['부가세 별도 없음', null, '부가세 별도 없음'], ['부가세 포함 여부는 협의', null, '부가세 포함 여부는 협의'], ['착수금은 부가세 포함, 잔금은 부가세 별도', null, '착수금은 부가세 포함, 잔금은 부가세 별도'],
  ['계약금 50%, 잔금 50%', null, '계약금 50%, 잔금 50%'], ['월 1.5회 방문. 부가세 별도.', 'excl', '월 1.5회 방문.'],
]
const termBad = TERMS.filter(([s, v, rest]) => { const r = readVatTerms(s); return r.vat !== v || r.rest !== rest }).map(([s]) => [s, readVatTerms(s)])
check('비용 조건의 부가세 — 또렷할 때만 읽고 남은 글을 깨지 않는다', termBad.length === 0, termBad)
const mix = (vat: 'excl' | 'incl' | 'none') => buildBill(rec(), input({ kind: 'bill', vat, lines: [line({ id: 'a', won: 1_100_000, vat: 'incl' }), line({ id: 'b', won: 1_000_000 })] }), me)
check('돈마다 부가세가 섞여도 적어 둔 돈은 그대로', mix('excl').sums[0].total === 2_200_000 && mix('incl').sums[0].total === 2_100_000 && !mix('none').split && mix('none').sums[0].total === 2_100_000, [mix('excl').sums, mix('none').sums])
const paidOne = { ...owed, fees: owed.fees.map((f) => (f.id === 'a' ? { ...f, status: 'received' as const, receivedAt: '2027-01-05' } : f.id === 'b' ? { ...f, amount: 700_000 } : f)) }
const fr = freshLines(b, paidOne, T)
check('창을 연 뒤 입금된 돈은 빠지고 바뀐 금액은 새로', fr.gone.join() === '계약금' && fr.changed.join() === '중도금' && fr.lines.map((l) => `${l.id}:${l.won}`).join() === 'b:700000,c:1650000,e:null', fr)
check('그대로면 아무것도 안 바꾼다 · 사람이 고친 금액은 지킨다', freshLines(b, owed, T).gone.length === 0 && freshLines(b.map((l) => (l.id === 'b' ? { ...l, won: 100 } : l)), paidOne, T).lines.find((l) => l.id === 'b')?.won === 100)
const undone = rec({ status: 'waiting', sales: { stage: 'm2', history: [{ at: '2026-12-20T00:00:00Z', from: 'closing', to: 'contracted' }, { at: '2027-01-03T00:00:00Z', from: 'contracted', to: 'm2' }] }, fees: owed.fees })
check('계약을 되돌린 곳 · 이탈한 고객의 돈은 꺼 둔 채', feeLines(undone, T).every((l) => !l.on && l.hint === '되돌린 계약의 돈') && feeLines(rec({ status: 'paused', sales: { stage: 'lost' }, fees: owed.fees }), T).every((l) => !l.on), feeLines(undone, T))
const two = rec({ fees: [fee({ id: 'a', dueDate: '2027-01-02' }), fee({ id: 'z', label: '잔금', dueDate: '2027-01-03', amount: 500_000 })] })
const only = billNotices(two, ['a'], T, '미래성장', '')
check('청구서에 없는 돈은 안내한 것으로 적지 않는다', only.length === 1 && (() => { const r = withNoticeSent(two, only[0], T, AT).record; return !!r.notices?.['fee:a'] && !r.notices?.['fee:z'] })(), only.map((n) => n.mark))

/* 두 번째 독립 검토에서 나온 것(D-1124) */
const SAY2: [string, string | null][] = [
  ['부과세 별도', 'excl'], ['V.A.T 별도', 'excl'], ['세금 별도', 'excl'], ['부가 별도', 'excl'], ['부가세 미포함', 'excl'], ['VAT 불포함', 'excl'], ['부가세 제외', 'excl'], ['300만원 + VAT', 'excl'], ['부가세 포함가', 'incl'], ['부가세 포함 금액입니다', 'incl'], ['[부가세 별도]', 'excl'], ['부가세 별도!', 'excl'],
  ['성공보수 부가세 별도', null], ['성공보수는 부가세 별도', null], ['착수금 부가세 포함 · 잔금 현금', null], ['착수금 100만원(부가세 별도) 성공보수 3%', null],
]
const say2Bad = SAY2.filter(([s, v]) => { const x = readVatTerms(s); return x.vat !== v || (v === null && !x.talk) }).map(([s]) => [s, readVatTerms(s)])
check('흔히 쓰는 부가세 말은 읽고 · 한 가지 돈만의 이야기는 묻는다', say2Bad.length === 0, say2Bad)
check('세금계산서 이야기는 부가세 말이 아니다', readVatTerms('세금계산서는 입금 뒤 발행').vat === null && !readVatTerms('세금계산서는 입금 뒤 발행').talk)
const clash = buildBill(rec(), input({ kind: 'bill', vat: 'incl', terms: '부가세 별도', lines: [line({})] }), me)
check("조건 글과 반대로 나누면 말없이 지우지 않고 알린다", clash.vatClash === 'excl' && clash.terms === '부가세 별도', [clash.vatClash, clash.terms])
check('같게 나누면 그 말만 뺀다 · 안 나누면 적은 그대로', buildBill(rec(), input({ vat: 'excl', terms: '부가세 별도', lines: [line({})] }), me).terms === '' && buildBill(rec(), input({ vat: 'none', terms: '부가세 별도', lines: [line({})] }), me).vatClash === null)
check('금액이 모두 협의면 부가세 말을 남긴다', buildBill(rec(), input({ vat: 'excl', terms: '부가세 별도', lines: [line({ won: null })] }), me).terms === '부가세 별도')
const moved2 = { ...owed, fees: owed.fees.map((f) => (f.id === 'a' ? { ...f, invoiceVat: 'excl' as const } : f.id === 'b' ? { ...f, dueDate: '2027-02-15', label: '중도금(2차)' } : f)) }
const fr2 = freshLines(b, moved2, T)
check('다른 기기에서 부가세 · 이름 · 받을 날을 고쳐도 안다', fr2.changed.length === 2 && fr2.lines[0].vat === 'excl' && fr2.lines[1].due === '2027-02-15' && /2차/.test(fr2.lines[1].name), fr2)
check('사람이 고쳐 적은 이름은 그대로', freshLines(b.map((l) => (l.id === 'b' ? { ...l, name: '내가 고친 이름' } : l)), moved2, T).lines[1].name === '내가 고친 이름')
check('이탈한 곳의 제안은 꺼 둔 채', quoteLines(rec({ sales: { stage: 'lost', proposal: { ...doneOffer.proposal, status: '제안 완료' } } })).every((l) => !l.on && /이탈/.test(l.hint ?? '')))
const scope = '기업부설연구소 설립 신고서 작성 점검과 현장 확인 준비, 연구노트 쓰는 법 안내, 인력 요건 확인, 그리고 세액공제 신고는 포함하지 않으며 세무사와 따로 진행합니다'
const wide = buildBill(rec(), input({ lines: [line({ note: scope })] }), me)
check('해 드리는 범위를 적은 글이 끊기지 않는다', wide.rows[0].note === scope && /진행합니다/.test(billSvg(wide)) && !billSvg(wide).includes('…'), wide.rows[0].note)

console.log(`bill: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
