/** D-1046 세무사에게 보낼 자료 — 어느 기간 · 무엇을 모으나 · 확인할 것 · 엑셀 파일 · 말로 여는 길 */
const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
} as Storage
;(globalThis as unknown as { window: unknown }).window = { localStorage: globalThis.localStorage, location: { search: '', href: 'http://localhost/', pathname: '/' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true }

import type { ClientOpsRecord } from '../../types/clientOps'
const P = await import('../taxPack')
const { normalizeClientOps } = await import('../clientOpsService')
const { DEFAULT_SETTINGS, normalizeSettings } = await import('../finance/financeCore')
const { xlsxBytes } = await import('../../lib/xlsxWrite')
const { unzip } = await import('../patent/zip')
const { planCommand } = await import('../command/router')
const { taxPackAsk } = await import('../command/taxPackCommand')
const { withPartialFee } = await import('../partialFee')

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log(`FAIL  ${name}`, got === undefined ? '' : JSON.stringify(got)?.slice(0, 900))
  }
}

/* 1. 기간 */
const first = (d: string) => P.taxTerms(d)[0]
check('1월 — 지난해 2기가 맨 앞 · 1/25', first('2027-01-05').id === '2026-h2' && first('2027-01-05').due === '2027-01-25' && first('2027-01-05').from === '2026-07-01', first('2027-01-05'))
check('신고 기한 당일까지 · 다음 날부터는 이번 반기', first('2027-01-25').id === '2026-h2' && first('2027-01-26').id === '2027-h1')
check('7월 25일이 일요일이면 월요일까지', first('2027-07-26').id === '2027-h1' && first('2027-07-26').due === '2027-07-26' && first('2027-07-27').id === '2027-h2', first('2027-07-26'))
check('12월 — 아직 안 끝난 2기 · 지난 1기 · 지난 분기 · 올해', P.taxTerms('2026-12-30').map((t) => t.id).join() === '2026-h2,2026-h1,2026-q3,2026-year', P.taxTerms('2026-12-30').map((t) => t.id))
check('1월 — 지난 2기 · 4분기 · 작년 한 해 · 이번 1기', P.taxTerms('2027-01-05').map((t) => t.id).join() === '2026-h2,2026-q4,2026-year,2027-h1')
check('이름 · 끝날', P.taxTerms('2027-01-05').map((t) => `${t.label}|${t.from}|${t.to}`).join(' / ') === '2026년 2기(7~12월)|2026-07-01|2026-12-31 / 2026년 4분기(10~12월)|2026-10-01|2026-12-31 / 2026년 한 해|2026-01-01|2026-12-31 / 2027년 1기(1~6월)|2027-01-01|2027-06-30')
check('오늘 챙길 신고 — 끝난 다음 날부터 기한까지만', P.taxTermDue('2026-12-31') === null && P.taxTermDue('2027-01-01')?.id === '2026-h2' && P.taxTermDue('2027-01-25')?.id === '2026-h2' && P.taxTermDue('2027-01-26') === null && P.taxTermDue('2027-07-10')?.id === '2027-h1')

/* 2. 모으기 */
const fee = (id: string, over: Record<string, unknown>) => ({ id, serviceKey: null, kind: 'balance', label: '잔금', amount: 1_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '', ...over })
const rec = (id: string, over: Record<string, unknown>): ClientOpsRecord => normalizeClientOps({ id, companyName: `${id}상사`, businessNumber: '123-45-67890', status: 'active', createdAt: '2026-01-02T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z', ...over } as unknown as ClientOpsRecord)
const base = rec('가', {
  fees: [
    fee('f1', { label: '계약금', receivedAt: '2026-08-03', invoiceAt: '2026-08-05', invoiceVat: 'excl', agentFee: 100_000, agentName: '박영업', agentPaidAt: '2026-08-20' }),
    fee('f2', { label: '중도금', receivedAt: '2026-06-30' }), // 1기 돈
    fee('f3', { label: '잔금', receivedAt: '2026-12-20', amount: 2_000_000 }), // 계산서 표시 없음
    fee('f4', { label: '추가금', dueDate: '2026-11-10', amount: 700_000 }), // 못 받음
    fee('f5', { label: '자문료', dueDate: '2027-03-10' }), // 아직 먼 돈
    fee('f6', { label: '교육비', dueDate: '2026-12-28', invoiceAt: '2026-12-28', amount: 500_000 }), // 계산서만
    fee('f7', { label: '무료', amount: 0, receivedAt: '2026-10-01' }),
  ],
})
const gone = rec('나', { archivedAt: '2026-12-01T00:00:00Z', fees: [fee('g1', { receivedAt: '2026-09-01', amount: 300_000, invoiceAt: 'none' }), fee('g2', { dueDate: '2026-09-10' })] })
const split = withPartialFee(rec('다', { fees: [fee('h1', { label: '컨설팅비', dueDate: '2026-10-10', amount: 1_000_000 })] }), 'h1', 400_000, '2026-10-10')!.record
const input = {
  records: [base, gone, split],
  subscriptions: [{ id: 's1', name: '챗GPT', category: 'ai', amount: 20, currency: 'USD', cycle: 'monthly', billingDay: 15, billingMonth: 1, startDate: '2026-10-01', endDate: '', payMethod: 'corp_card', memo: '', createdAt: '', updatedAt: '' }],
  expenses: [
    { id: 'e1', date: '2026-07-01', name: '=택시비', category: 'travel', amount: 12_000, currency: 'KRW', payMethod: '', clientId: '', memo: '강남 <방문> & 점심', createdAt: '', updatedAt: '' },
    { id: 'e2', date: '2026-06-30', name: '복사지', category: 'office', amount: 9_000, currency: 'KRW', payMethod: 'cash', clientId: '', memo: '', createdAt: '', updatedAt: '' },
  ],
  incomes: [
    { id: 'i1', date: '2026-12-01', name: '특강', category: 'lecture', amount: 400_000, received: true, clientId: '', memo: '', createdAt: '', updatedAt: '' },
    { id: 'i2', date: '2026-12-02', name: '아직', category: 'lecture', amount: 400_000, received: false, clientId: '', memo: '', createdAt: '', updatedAt: '' },
  ],
  settings: { ...DEFAULT_SETTINGS, invoice: { on: true, from: '2026-07' } },
} as unknown as Parameters<typeof P.buildTaxPack>[0]
const term = first('2027-01-05')
const pack = P.buildTaxPack(input, term, '2027-01-05')
check('매출 — 이 기간에 받은 돈 + 이 기간에 계산서를 발행한 돈 · 보관한 업체도 · 직접 적은 매출도', pack.sales.map((s) => `${s.what}:${s.amount}`).join() === '계약금:1000000,잔금:300000,컨설팅비:400000,특강:400000,잔금:2000000,교육비:500000', pack.sales)
check('앞 기간 · 아직 안 받은 매출 · 0원은 빼고', !pack.sales.some((s) => ['중도금', '아직', '무료', '자문료'].includes(s.what)))
check('아직 못 받은 돈 — 받을 날이 이 기간에 있던 것만(보관한 업체 · 계산서 발행한 것 빼고 · 나머지도)', pack.owed.map((o) => `${o.what}:${o.amount}`).join() === '컨설팅비:600000,추가금:700000', pack.owed)
check("이름에 '(일부) · (나머지)' 가 붙지 않는다", ![...pack.sales, ...pack.owed].some((x) => /일부|나머지/.test(x.what)))
check('비용 — 정기 결제 세 달 + 쓴 돈 · 앞 기간 빼고 · 수수료는 따로', pack.costs.length === 4 && pack.costs[0].name === '=택시비' && pack.costs.filter((c) => c.source === 'subscription').length === 3 && !pack.costs.some((c) => c.source === 'agent'), pack.costs.map((c) => [c.date, c.name]))
check('영업자 수수료 — 보낸 날로', pack.agents.length === 1 && pack.agents[0].amount === 100_000 && pack.agents[0].on === '2026-08-20')
const tot = P.taxTotals(pack)
check('합계 — 받은 돈에 계산서만 발행한 돈을 더하지 않는다', tot.received === 4_100_000 && tot.receivedCount === 5 && tot.billedOnly === 500_000 && tot.cost === 12_000 + 28_000 * 3 && tot.owed === 1_300_000, tot)
const now = P.buildTaxPack(input, P.taxTerms('2026-12-10')[0], '2026-12-10')
check('아직 안 끝난 기간 — 오늘까지만(앞으로 나갈 정기 결제 · 앞날 돈 0)', now.until === '2026-12-10' && now.costs.filter((c) => c.source === 'subscription').length === 2 && !now.sales.some((s) => s.amount === 2_000_000), now.costs.map((c) => c.date))
const early = P.buildTaxPack({ ...input, records: [rec('라', { fees: [fee('k1', { receivedAt: '2026-07-02', invoiceAt: '2026-06-29' })] })] }, term, '2027-01-05')
check('앞 기간에 계산서를 발행하고 이번에 받은 돈 — 발행한 날을 그대로 보인다', early.sales[0].invoiceOn === '2026-06-29' && early.sales[0].paidOn === '2026-07-02')

check('… 앞뒤 기간에 걸친 돈은 두 번 들어가지 않게 짚는다', P.taxChecks(early, input.settings).some((c) => c.key === 'cross' && /1건/.test(c.text)) && !P.taxChecks(pack, input.settings).some((c) => c.key === 'cross'))
const later = P.buildTaxPack({ ...input, records: [rec('마', { fees: [fee('m1', { receivedAt: '2027-01-03', invoiceAt: '2026-12-20' })] })] }, term, '2027-01-05')
check('이 기간에 발행하고 다음 기간에 받은 돈 — 들어온 돈으로 세지 않고 따로', P.taxTotals(later).received === 400_000 && P.taxTotals(later).billedOnly === 1_000_000 && P.taxTotals(later).billedOnlyCount === 1, P.taxTotals(later))

/* 3. 확인할 것 · 보낼 글 */
const ck = P.taxChecks(pack, input.settings)
check('확인할 것 — 계산서 표시 없는 돈 · 못 받은 돈 · 결제 수단 · 정기 결제 · 수수료', ck.map((c) => c.key).join() === 'invoice,owed,pay,subs,agent', ck.map((c) => [c.key, c.text]))
check("… '발행 안 하는 돈' 은 세지 않는다(3건)", /3건 · 2,800,000원/.test(ck[0].text), ck[0])
check('결제 수단을 안 적은 비용은 그 비용이 있는 달로', ck.find((c) => c.key === 'pay')?.path === '/money?tab=cost&m=2026-07', ck)
check('계산서 챙기기를 안 켰으면 그 화면으로 보내지 않는다', !P.taxChecks(pack, DEFAULT_SETTINGS)[0].path)
const letter = P.taxPackText(pack, ck, '미래AI랩 이상호')
check('보낼 글 — 기간 · 합계 · 확인 부탁 · 내부 안내(넣기 · 챙기기) 0', /^안녕하세요\. 미래AI랩 이상호입니다\.\n2026년 2기\(7~12월\) 매출 · 비용 자료를 보내드립니다\.\n- 들어온 돈 5건 4,100,000원/.test(letter) && letter.includes('원천징수') && !/챙기기|넣기/.test(letter), letter)
check('아직 안 끝난 기간이면 언제까지인지', P.taxPackText(now, [], 'x').includes('(12/10까지)'))
check('비었을 때', P.packEmpty(P.buildTaxPack({ ...input, records: [], subscriptions: [], expenses: [], incomes: [] }, term, '2027-01-05')))

/* 4. 엑셀 */
const sheets = P.taxPackSheets(pack, ck, { company: '미래AI랩', bizNo: '999-88-77777', ceo: '이상호' })
check('장 — 요약 · 매출 · 비용 · 아직 못 받은 돈 · 영업자 수수료', sheets.map((s) => s.name).join() === '요약,매출,비용,아직 못 받은 돈,영업자 수수료')
const saleRow = sheets[1].rows[1]
check('부가세를 나누는 것은 고른 돈만(별도 100만 → 세액 10만 · 합계 110만)', saleRow[7] === '별도' && saleRow[8] === 1_000_000 && saleRow[9] === 100_000 && saleRow[10] === 1_100_000 && sheets[1].rows.find((r) => r[4] === '특강')?.[8] === null, saleRow)
check('모든 줄의 칸 수가 제목 줄을 넘지 않는다', sheets.slice(1).every((s) => s.rows.every((r) => r.length <= s.rows[0].length) && s.widths.length === s.rows[0].length))
const bytes = xlsxBytes(sheets)
// 진짜 엑셀 · 리브레오피스로 열어 보려고 파일로 남긴다(XLSX_OUT 을 줬을 때만)
const out = process.env.XLSX_OUT
if (out) (process as unknown as { getBuiltinModule: (n: string) => { writeFileSync: (p: string, b: Uint8Array) => void } }).getBuiltinModule('node:fs').writeFileSync(out, bytes)
const files = await unzip(bytes)
const read = (n: string) => new TextDecoder().decode(files.get(n))
check('엑셀 파일 — 장마다 하나 · 금액은 숫자 · 글은 글자(=로 시작해도 수식이 아니다) · 특수 글자', files.size === 10 && read('xl/worksheets/sheet3.xml').includes('<t xml:space="preserve">=택시비</t>') && !read('xl/worksheets/sheet3.xml').includes('<f>') && read('xl/worksheets/sheet3.xml').includes('강남 &lt;방문&gt; &amp; 점심') && /<c r="G2" s="2"><v>1000000<\/v>/.test(read('xl/worksheets/sheet2.xml')), [files.size, read('xl/worksheets/sheet2.xml').slice(0, 400)])
check('엑셀이 못 여는 글자는 뺀다 · 같은 이름의 장은 (2)', (() => { const b = xlsxBytes([{ name: 'a/b', widths: [1], rows: [['가\u0001나\uD800']] }, { name: 'a:b', widths: [1], rows: [] }]); const t = new TextDecoder().decode(b); return t.includes('>가나<') && t.includes('name="a b"') && t.includes('name="a b (2)"') })())
check('파일 이름은 영문', P.taxFileName(term) === 'tax-2026-h2.xlsx')

/* 5. 보낸 표시 */
const kept = normalizeSettings({ usdKrw: 1400, rateSet: false, taxSent: { '2026-h2': '2027-01-05', '2026-q4': 'skip', x: '2027-01-05', '2026-h1': '언제' } })
check('보낸 표시 — 꼴이 맞는 것만 남는다', JSON.stringify(kept.taxSent) === '{"2026-h2":"2027-01-05","2026-q4":"skip"}' && !('taxSent' in normalizeSettings({})), kept)

/* 6. 말로 */
const YES = ['세무사한테 보낼 자료 만들어 줘', '세무사에게 줄 엑셀 뽑아 줘', '부가세 신고 자료 정리해 줘', '부가세 자료 뽑아 줘', '종합소득세 신고 자료 만들어 줘', '세무 자료 모아 줘', '이번 분기 부가세 자료 뽑아 줘', '세무사님께 드릴 자료 준비해 줘']
const NO = ['세무사 미팅 잡아 줘', '부가세 얼마야', '세무사한테 전화하라고 알려 줘', '내일 세무사 자료 보내기 넣어 줘', '부가세 신고 언제야', '세금 계산기 열어 줘', '세무사한테 자료 보냈어', '정책자금 자료 보여 줘']
for (const q of YES) check(`말 '${q}'`, taxPackAsk(q) && (planCommand(q, { today: '2027-01-05', clients: [] } as never) as { path?: string } | null)?.path === '/money?tax=1', planCommand(q, { today: '2027-01-05', clients: [] } as never))
for (const q of NO) check(`말(아님) '${q}'`, !taxPackAsk(q))

console.log(`taxPack: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
