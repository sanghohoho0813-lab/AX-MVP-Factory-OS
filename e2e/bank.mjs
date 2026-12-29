/**
 * qa:bank — D-1020 통장 내역(은행 엑셀 · 붙여넣기)으로 받을 돈 입금 · 그 밖 매출 · 비용을 한 번에(연습 모드 · 390).
 *
 *   B1 매출 · 비용 [적기] → [통장 내역으로 한 번에] · 엉뚱한 글은 까닭 한 줄
 *   B2 이름만 .xls 인 은행 파일 → 이름 · 금액이 맞는 줄만 켠 채 · 헷갈리는 줄 · 금액 다른 줄 · 그 밖 매출은 끈 채
 *   B3 적기 → 받을 돈에 통장의 그날로 · 그 밖은 매출로 · 업체 화면에도 → [되돌리기] → 그 전 그대로
 *   B4 같은 파일을 또 넣어도 모두 '이미 적은 것' · 다른 이름으로 보낸 곳은 다음 달부터 알아봄
 *   B5 나간 돈 — 분류를 미리 고르고 끈 채 · 정기 결제는 '이미 적은 것' → 비용으로 → 비용 탭
 *   B6 [받을 날이 된 돈] 창에서도 · 말로 '통장 내역 열어 줘'
 *   B7 390 · 1440 넘침 0 · 단추 40px 이상 · 파일 글이 저장소에 남지 않음 · JS 오류 0
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) {
    pass++
    console.log('PASS ', n)
  } else {
    fail++
    console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))
  }
}
const CLIENTS = 'axmvp.v1.operations_clients'
const browser = await chromium.launch()
const errs = []
const T = '2027-03-28'
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
await ctx.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
const page = await ctx.newPage()
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
const T_ = (id) => page.getByTestId(id)
const shot = async (name) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const flat = async (l) => ((await l.count()) ? (await l.first().innerText()).replace(/\s+/g, ' ').trim() : '')
const all = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CLIENTS)
const one = async (id) => (await all()).find((c) => c.id === id)
const edit = (id, patch) => page.evaluate(({ k, id, patch }) => { const l = JSON.parse(localStorage.getItem(k)); Object.assign(l.find((c) => c.id === id), patch); localStorage.setItem(k, JSON.stringify(l)) }, { k: CLIENTS, id, patch })
/** 이 브라우저에 남은 재무 줄(매출 · 비용) */
const fin = (type) => page.evaluate((t) => Object.keys(localStorage).filter((k) => k.startsWith('axmvp.module.finance')).flatMap((k) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v.filter((r) => String(r?.id).startsWith(`${t}_bank_`)) : [] } catch { return [] } }), type === 'income' ? 'inc' : 'exp')
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
}
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = () => page.evaluate(() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] select, [role=dialog] a')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => `${e.innerText.slice(0, 20)} ${Math.round(e.getBoundingClientRect().height)}`))
const rowsOf = async (id) => ((await T_(id).count()) ? (await T_(id).getByTestId('bank-row').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()) : [])
const onOf = async (id) => ((await T_(id).count()) ? T_(id).locator('input[type=checkbox]:checked').count() : 0)

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const ids = (await all()).filter((c) => c.status === 'active' || c.status === 'waiting' || c.status === 'completed').map((c) => c.id)
const [A, B, C, D] = ids
const fee = (id, label, amount, dueDate, over = {}) => ({ id, label, amount, dueDate, receivedAt: null, note: '', ...over })
for (const id of ids) await edit(id, { fees: [], companyName: `시험업체${ids.indexOf(id)}`, representativeName: '', contactName: '' })
await edit(A, { companyName: '한솔테크(주)', representativeName: '정한솔', status: 'active', fees: [fee('a1', '자문료 2월분', 300000, '2027-02-25'), fee('a2', '자문료 3월분', 300000, '2027-03-25')] })
await edit(B, { companyName: '다움에너지', representativeName: '박다움', status: 'active', fees: [fee('b1', '계약금', 2000000, '2027-03-20')] })
await edit(C, { companyName: '미르정밀', representativeName: '최미르', status: 'active', fees: [fee('c1', '컨설팅 잔금', 1500000, '2027-03-15')] })
await edit(D, { companyName: '가온식품', representativeName: '윤가온', status: 'active', fees: [fee('d1', '기장료 3월분', 150000, '2027-03-25')] })
await go('/')

/** 은행 '엑셀 내려받기' — 이름만 .xls 이고 속은 웹 표 */
const HEAD = ['거래일시', '적요', '보낸분/받는분', '출금액(원)', '입금액(원)', '잔액(원)', '거래점']
const LINES = [
  ['2027.03.26 14:20:11', '타행이체', '(주)한솔테크', '0', '600,000', '9,876,543', '국민'],
  ['2027.03.22 09:11:02', '타행이체', '박다움', '0', '2,200,000', '9,276,543', '신한'],
  ['2027.03.16 11:00:45', '인터넷', '김경리', '0', '1,500,000', '7,076,543', '우리'],
  ['2027.03.25 10:05:00', '타행이체', '가온식품', '0', '100,000', '5,576,543', '농협'],
  ['2027.03.12 16:42:30', '타행이체', '한국강사협회', '0', '483,500', '5,476,543', '국민'],
  ['2027.03.18 12:31:09', '체크카드', '스타벅스 강남점', '12,800', '0', '4,993,043', ''],
  ['2027.03.10 08:00:00', '자동이체', 'KT통신요금', '55,000', '0', '5,005,843', ''],
  ['2027.03.05 19:12:44', '체크카드', '카카오T택시', '18,400', '0', '5,060,843', ''],
]
const xls = (lines) => Buffer.from(`<html><head><meta charset="utf-8"></head><body><table><tr><td colspan="7">거래내역조회 · 계좌번호 123-456-789012</td></tr><tr>${HEAD.map((h) => `<th>${h}</th>`).join('')}</tr>${lines.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></body></html>`, 'utf8')
const put = (lines, name = '거래내역.xls') => T_('bank-file').setInputFiles({ name, mimeType: 'application/vnd.ms-excel', buffer: xls(lines) })

/* B1 */
await go('/money')
await T_('money-write').click()
const row = await flat(T_('bank-open'))
await shot('bk-01-choose')
await T_('bank-open').click()
await T_('bank-start').waitFor()
const startChars = (await flat(page.getByRole('dialog'))).replace(/\s/g, '').length
await T_('bank-text').fill('안녕하세요 이건 통장이 아니에요')
await T_('bank-read').click()
const e1 = await flat(T_('bank-error'))
await page.waitForTimeout(400)
await shot('bk-02-start')
check('B1 [적기] 에 통장 내역 줄 · 첫 창 글자 150 안 · 표가 아닌 글은 까닭을 말함(저장 0)', row.includes('통장 내역으로 한 번에') && startChars <= 150 && e1.includes('제목 줄'), { row, startChars, e1 })

/* B2 */
await T_('bank-text').fill('')
await put(LINES)
await T_('bank-result').waitFor()
const [m, mb, df, ot] = await Promise.all(['bank-match', 'bank-maybe', 'bank-differ', 'bank-other'].map(rowsOf))
const save1 = await flat(T_('bank-save'))
await page.waitForTimeout(400)
await shot('bk-03-in')
check('B2a 이름 · 금액이 맞는 줄 둘만 켬 — 두 달치를 한 번에 보낸 것도 두 달로 · 부가세 더한 금액도', m.length === 2 && m[1].includes('한솔테크(주)') && m[1].includes('자문료 2월분 · 자문료 3월분') && m[0].includes('다움에너지') && m[0].includes('부가세 10%') && (await onOf('bank-match')) === 2, m)
check('B2b 이름이 다른 줄은 물어봄(끈 채) · 금액이 다른 줄은 알리기만 · 모르는 입금은 매출로 적을지(끈 채)', mb.length === 1 && mb[0].includes('김경리') && mb[0].includes('미르정밀') && (await onOf('bank-maybe')) === 0 && df.length === 1 && df[0].includes('가온식품') && df[0].includes('150,000') && (await onOf('bank-differ')) === 0 && ot.length === 1 && ot[0].includes('한국강사협회') && (await onOf('bank-other')) === 0, { mb, df, ot })
check('B2c 단추에 몇 건 · 얼마', save1.includes('2건') && save1.includes('2,800,000'), save1)
const smallIn = await small()
const wIn = await wide()

/* B3 */
await T_('bank-maybe').locator('input').check()
await T_('bank-other').locator('input').check()
await page.waitForTimeout(200)
await shot('bk-04-picked')
const catIn = await T_('bank-other').locator('select').inputValue()
await T_('bank-save').click()
await page.getByText('입금 4건 · 매출 1건 적었어요').waitFor({ timeout: 6000 }).catch(() => undefined)
const said = await flat(page.locator('[role=status], [data-testid=toast]').filter({ hasText: '적었어요' }))
const [a, b, c, d] = [await one(A), await one(B), await one(C), await one(D)]
const inc = await fin('income')
check('B3a 받을 돈에 통장의 그날로(한솔 두 달 3/26 · 다움 3/22 · 미르 3/16) · 금액이 다른 가온은 그대로 · 모르는 입금은 매출 한 줄', a.fees.every((f) => f.receivedAt === '2027-03-26') && b.fees[0].receivedAt === '2027-03-22' && c.fees[0].receivedAt === '2027-03-16' && d.fees[0].receivedAt === null && inc.length === 1, { said, a: a.fees, b: b.fees, c: c.fees, d: d.fees, inc })
check("B3b 다른 이름으로 보낸 곳은 그 이름을 남김 · 분류는 강의", c.fees[0].note.includes("통장 '김경리'") && catIn === 'lecture', { note: c.fees[0].note, catIn })
await page.waitForTimeout(300)
await shot('bk-05-after')
const next = await flat(T_('bank-next'))
const doneN = await T_('bank-in-done').getAttribute('data-count').catch(() => '')
await page.getByRole('button', { name: '되돌리기' }).first().click()
await page.getByText('되돌렸어요').first().waitFor({ timeout: 6000 }).catch(() => undefined)
const back = [await one(A), await one(C)]
const inc2 = await fin('income')
check('B3c 적고 나면 그 줄은 이미 적은 것으로 · [되돌리기] → 입금 · 매출 · 이름 메모까지 그 전 그대로', doneN === '4' && next === '나간 돈 3건 보기' && back[0].fees.every((f) => !f.receivedAt) && !back[1].fees[0].receivedAt && back[1].fees[0].note === '' && inc2.length === 0 && (await rowsOf('bank-match')).length === 2, { doneN, back: back.map((x) => x.fees), inc2 })

/* B3d 끈 줄은 다른 줄을 적은 뒤에도 끈 채 */
await T_('bank-match').locator('input').nth(1).uncheck()
await T_('bank-other').locator('input').check()
await T_('bank-save').click()
await page.waitForTimeout(900)
const kept = { on: await onOf('bank-match'), rows: (await rowsOf('bank-match')).length, a: (await one(A)).fees.every((f) => !f.receivedAt), save: await flat(T_('bank-save')) }
await page.getByRole('button', { name: '되돌리기' }).first().click()
await page.waitForTimeout(900)
check('B3d 사람이 끈 줄은 다른 줄을 적은 뒤에도 끈 채(저절로 다시 켜지지 않음)', kept.on === 0 && kept.rows === 1 && kept.a && kept.save === '적을 줄을 고르세요', kept)
await T_('bank-match').locator('input').nth(1).check()

/* B4 */
await T_('bank-maybe').locator('input').check()
await T_('bank-other').locator('input').check()
await T_('bank-save').click()
await page.waitForTimeout(900)
await go('/money?bank=1')
await put(LINES)
await T_('bank-result').waitFor()
const again = { done: await T_('bank-in-done').getAttribute('data-count'), match: await rowsOf('bank-match'), maybe: await rowsOf('bank-maybe'), other: await rowsOf('bank-other'), save: await T_('bank-save').count(), next: await flat(T_('bank-next')) }
check('B4a 새로 고치고 같은 파일을 또 넣어도 적을 것 0(모두 이미 적은 것)', again.done === '4' && !again.match.length && !again.maybe.length && !again.other.length && !again.save && again.next.includes('나간 돈'), again)
await edit(C, { fees: [...(await one(C)).fees, fee('c2', '자문료 4월분', 400000, '2027-04-05')] })
await go('/money?bank=1')
await put([['2027.03.27 10:00:00', '타행이체', '김경리', '0', '400,000', '1', '우리']])
await T_('bank-result').waitFor()
const learned = await rowsOf('bank-match')
check('B4b 한 번 맞다고 한 이름(김경리 = 미르정밀)은 다음부터 알아본다', learned.length === 1 && learned[0].includes('미르정밀') && learned[0].includes('자문료 4월분'), learned)

/* B4c 모르는 이름 두 줄이 같은 금액 — 하나를 적은 뒤 남은 줄이 저절로 다른 업체로 켜지지 않는다 */
await edit(B, { fees: [...(await one(B)).fees, fee('b2', '추가 자문', 700000, '2027-03-24')] })
await edit(D, { fees: [...(await one(D)).fees, fee('d2', '진단비', 700000, '2027-03-24')] })
await go('/money?bank=1')
await put([['2027.03.23 10:00:00', '타행이체', '홍길동', '0', '700,000', '1', '우리'], ['2027.03.24 10:00:00', '타행이체', '김길동', '0', '700,000', '1', '우리']])
await T_('bank-result').waitFor()
const sel = T_('bank-maybe').getByTestId('bank-which')
await sel.nth(0).selectOption({ label: '다움에너지 추가 자문 · 3/24' })
await sel.nth(1).selectOption({ label: '다움에너지 추가 자문 · 3/24' })
const both = (await rowsOf('bank-maybe')).join(' / ')
await page.waitForTimeout(500)
await T_('bank-save').click()
await page.waitForTimeout(900)
const stay = { on: await onOf('bank-maybe'), rows: await rowsOf('bank-maybe'), save: await flat(T_('bank-save')), d: (await one(D)).fees.find((f) => f.id === 'd2').receivedAt, b: (await one(B)).fees.find((f) => f.id === 'b2').receivedAt }
await shot('bk-05b-left')
check('B4c 같은 돈을 두 줄이 고르면 알리고 한 줄만 적는다 · 남은 줄은 다른 업체(가온식품)로 저절로 켜지지 않는다', both.includes('위의 다른 줄이 고른 돈') && stay.b === '2027-03-23' && !stay.d && stay.on === 0 && stay.rows.length === 1 && stay.rows[0].includes('가온식품') && stay.save === '적을 줄을 고르세요', { both, stay })

/* B5 나간 돈 */
await T_('bank-again').click()
await put(LINES)
await T_('bank-tab-out').click()
const cost = await rowsOf('bank-cost')
const offOut = await onOf('bank-cost')
await T_('bank-cost').getByRole('button', { name: '모두 고르기' }).click()
const cats = await T_('bank-cost').locator('select').evaluateAll((l) => l.map((s) => s.selectedOptions[0].textContent))
const saveOut = await flat(T_('bank-save'))
await page.waitForTimeout(300)
await shot('bk-06-out')
const smallOut = await small()
const wOut = await wide()
await T_('bank-save').click()
await page.waitForTimeout(900)
const exp = await fin('expense')
check('B5a 나간 돈 셋 — 처음엔 하나도 안 켬 · [모두 고르기] · 분류 미리 고름(식대 · 통신 · 교통)', cost.length === 3 && offOut === 0 && /식/.test(cats.join()) && /통신/.test(cats.join()) && /교통/.test(cats.join()) && saveOut.includes('3건'), { cost, offOut, cats, saveOut })
await page.keyboard.press('Escape')
await go('/money?tab=cost')
const costTab = await page.locator('main').innerText()
check('B5b 비용 탭에 그 줄(카드로 적힘) · 86,200원', exp.length === 3 && costTab.includes('스타벅스 강남점') && costTab.replace(/,/g, '').includes('86200'), { exp: exp.length, t: costTab.slice(0, 500) })

/* B6 */
await go('/money?receive=1')
await T_('receive-bank').click()
await T_('bank-start').waitFor()
const viaReceive = (await page.getByTestId('receive-sheet').count()) === 0
await go('/')
const box = page.getByTestId('home-ask-input')
if (!(await box.count())) await page.getByTestId('home-ask-open').first().click().catch(() => undefined)
await box.first().fill('통장 내역 열어 줘')
await box.first().press('Enter')
await page.waitForTimeout(1200)
const viaSay = page.url()
check("B6 [받을 날이 된 돈] 창에서도 · 말로 '통장 내역 열어 줘' 도 같은 창", viaReceive && viaSay.includes('bank=1') && (await T_('bank-start').count()) === 1, { viaReceive, viaSay })

/* B7 */
const left = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
check('B7a 계좌번호 · 잔액은 이 기기에 남지 않는다', !left.includes('123-456-789012') && !left.includes('9,876,543') && !left.includes('9876543'), '')
await page.setViewportSize({ width: 1440, height: 900 })
await go('/money?bank=1')
await put(LINES)
await T_('bank-result').waitFor()
await page.waitForTimeout(300)
await shot('bk-07-pc')
const wPc = await wide()
check('B7b 390 · 1440 넘침 0 · 단추 40px 이상 · JS 오류 0', wIn <= 0 && wOut <= 0 && wPc <= 0 && smallIn.length === 0 && smallOut.length === 0 && errs.length === 0, { wIn, wOut, wPc, smallIn, smallOut, errs })

await browser.close()
console.log(`\nbank: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
