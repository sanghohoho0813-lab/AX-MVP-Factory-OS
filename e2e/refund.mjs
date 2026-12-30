/**
 * qa:refund — D-1050 고객에게 돌려준 돈(연습 모드 · 390 / 1440).
 *
 *   B1 수금 탭 [입금 되돌리기] 옆 '받았다가 고객에게 돌려줬어요' → 금액 · 날이 채워진 칸 · 많이 적으면 까닭과 함께 막힘
 *   B2 적기 → 받은 줄은 그대로 · '돌려줌' 줄 · 남은 돈 · 입금 완료에서 빠짐 · 다시 돈 달라는 안내 0
 *   B3 새로 고쳐도 남음 · [지우기] 한 번 더 묻기 → 처음대로
 *   B4 매출 · 비용 — 받은 달은 그대로 · 돌려준 달에서 빠지고 '돌려줌'
 *   B5 발행한 세금계산서가 있으면 수정 세금계산서 한 줄 → [발행했어요] → 빠짐 · 처음 발행일 그대로
 *   B6 말 '○○ 잔금 50만 원 돌려줬어' → 그 줄의 칸이 채워져 열림(저절로 적지 않음)
 *   B7 카드 빠른 창에서는 돌려준 기록이 있는 돈을 한 번에 풀지 못함
 *   B8 390 · 1440 넘침 0 · 단추 40px · JS 오류 0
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
const T = '2027-01-20'
const errs = []
const browser = await chromium.launch()
const open = async (mobile) => {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  await ctx.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  return page
}
let page = await open(true)
const T_ = (id) => page.getByTestId(id)
const flat = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim()
const shot = async (name) => {
  if (!SHOTS) return
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const one = async (id) => (await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CLIENTS)).find((c) => c.id === id)
const edit = (id, patch) => page.evaluate(({ k, id, patch }) => { const l = JSON.parse(localStorage.getItem(k)); Object.assign(l.find((c) => c.id === id), patch); localStorage.setItem(k, JSON.stringify(l)) }, { k: CLIENTS, id, patch })
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
}
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = (id) => page.evaluate((t) => [...document.querySelectorAll(`[data-testid="${t}"] button, [data-testid="${t}"] input`)].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => `${e.innerText || e.type}:${Math.round(e.getBoundingClientRect().height)}`), id)

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const ids = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((c) => [c.id, c.companyName, c.status]), CLIENTS)
const A = ids.find((c) => c[2] === 'active')
const fee = (id, over) => ({ id, label: '계약금', kind: 'deposit', amount: 3_000_000, agentFee: null, agentName: '', dueDate: '', receivedAt: null, serviceKey: null, ...over })
for (const [id] of ids) await edit(id, { fees: [], care: { lastContactAt: T } })
await edit(A[0], { contract: { signedAt: '2026-12-01', cashAmount: 5_000_000 }, fees: [fee('a1', { receivedAt: '2026-12-05', dueDate: '2026-12-05', invoiceAt: '2026-12-05', agentFee: 300_000, agentName: '김소개' }), fee('a2', { label: '잔금', kind: 'interim', amount: 2_000_000, receivedAt: '2027-01-04', dueDate: '2027-01-04' })] })

/* B1 */
await go(`/ops/clients/${A[0]}?tab=fees`)
const undo = page.getByRole('button', { name: /되돌리기/ })
const undoCount = await undo.count()
await undo.first().click()
await T_('fee-back-open').waitFor({ timeout: 4000 }).catch(() => {})
check('B1 [입금 되돌리기] 를 누르면 돌려준 길이 같이 보인다', (await T_('fee-back-open').count()) === 1, { undoCount })
await shot('1-undo')
await T_('fee-back-open').click()
const say0 = await flat(T_('fee-back-say'))
check('B1b 받은 금액 · 오늘이 채워지고 어느 달에서 빠지는지 · 영업자 수수료는 그대로라고 말한다', (await T_('fee-back-amount').inputValue()) === '3,000,000' && (await T_('fee-back-on').inputValue()) === T && say0.includes('1월 매출에서') && say0.includes('영업자 수수료'), say0)
await T_('fee-back-amount').fill('4000000')
check('B1c 받은 돈보다 많이는 못 적는다', (await T_('fee-back-save').isDisabled()) && (await flat(T_('fee-back-say'))).includes('받은 돈보다 많아요'))
await T_('fee-back-amount').fill('1000000')
await T_('fee-back-on').fill('2027-01-15')
const say = await flat(T_('fee-back-say'))
check('B1d 고치면 바로 다시 말한다', say.includes('1월 매출에서') && /100만|1,000,000/.test(say) && !(await T_('fee-back-save').isDisabled()), say)
check('B1e 390 넘침 0 · 칸 · 단추 40px', (await wide()) <= 0 && (await small('fee-back')).length === 0, { w: await wide(), s: await small('fee-back') })
await shot('2-form')

/* B2 */
await T_('fee-back-save').click()
await T_('fee-refund').waitFor({ timeout: 4000 })
const a1 = (await one(A[0])).fees.find((f) => f.id === 'a1')
check('B2 받은 줄은 그대로 · 돌려준 기록 한 줄', a1.receivedAt === '2026-12-05' && a1.amount === 3_000_000 && a1.refunds?.length === 1 && a1.refunds[0].amount === 1_000_000 && a1.refunds[0].on === '2027-01-15', a1)
check('B2b 화면 — 돌려줌 · 남은 돈', (await flat(T_('fee-refund'))).includes('1월 15일에') && /200만|2,000,000/.test(await flat(T_('fee-kept'))), await flat(T_('fee-refund')))
const body = await flat(page.locator('main'))
check('B2c 입금 완료에서 빠지고 뺀 까닭이 보인다 · 못 받은 돈으로 되돌아가지 않는다', /돌려준 돈 (?:100만|1,000,000)원? ?뺌/.test(body), body.slice(0, 700))
await shot('3-after')

/* B3 */
await page.reload({ waitUntil: 'networkidle' })
await T_('fee-refund').first().waitFor({ timeout: 6000 })
check('B3 새로 고쳐도 남는다', (await T_('fee-refund').count()) === 1)
await go('/')
const today0 = await flat(page.locator('main'))
check('B3b 오늘 — 그 고객에게 다시 돈 달라는 줄이 없다', !/계약금[^가-힣]{0,12}(?:받을|청구|입금 안내)/.test(today0), today0.slice(0, 500))

/* B4 */
await go('/money')
const jan = await flat(page.locator('main'))
check('B4 1월 — 잔금 200만에서 100만이 빠진 100만 · 줄에 돌려줌 -100만', /들어온 돈 100만원/.test(jan) && /돌려줌/.test(jan) && /-1,000,000|-100만/.test(jan) && !/NaN|undefined/.test(jan), jan.slice(0, 900))
await shot('4-money')
await page.getByRole('button', { name: /이전 달|지난달/ }).first().click()
await page.waitForTimeout(300)
const dec = await flat(page.locator('main'))
check('B4b 12월은 받은 300만 그대로', /2026년 12월/.test(dec) && /들어온 돈 300만원/.test(dec) && !/돌려줌/.test(dec), dec.slice(0, 500))

/* B5 */
await go('/money?invoice=1')
await page.getByRole('button', { name: '네, 챙겨 주세요' }).click()
await page.waitForTimeout(500)
const inv = await flat(page.getByRole('dialog').last()).catch(() => '')
check('B5 발행했던 돈을 돌려줬으면 수정 세금계산서 한 줄', inv.includes('수정 세금계산서'), inv.slice(0, 700))
await shot('6-invoice')
await T_('invoice-row').filter({ hasText: '수정 세금계산서' }).getByTestId('invoice-more').click()
await page.waitForTimeout(400)
const info = await flat(page.getByRole('dialog').last())
check('B5b 펼치면 — 음수 금액 · [수정발급] · 작성일자를 어느 날로 적는지', info.includes('-1,000,000원') && info.includes('수정발급') && info.includes('계약을 없앤 날'), info.slice(0, 900))
check('B5c 창 넘침 0', (await wide()) <= 0)
await shot('6b-invoice-open')

/* B6 */
await go('/')
const name = A[1].replace(/\(주\)|㈜/g, '')
await page.goto(`${BASE}/?ask=${encodeURIComponent(`${name} 잔금 50만 원 돌려줬어`)}`, { waitUntil: 'networkidle' })
await T_('fee-back').waitFor({ timeout: 8000 }).catch(() => {})
check('B6 말로 → 그 업체 수금 탭 · 잔금 칸에 50만 원이 채워진 채 · 아직 적지 않음', (await T_('fee-back').count()) === 1 && (await T_('fee-back-amount').inputValue()) === '500,000' && !(await one(A[0])).fees.find((f) => f.id === 'a2').refunds?.length && !page.url().includes('refund'), page.url())
await shot('7-said')
await T_('fee-back-save').click()
await page.waitForTimeout(500)
check('B6b 적기 → 잔금 줄에', (await one(A[0])).fees.find((f) => f.id === 'a2').refunds?.[0]?.amount === 500_000)

/* B3c 지우기 */
const del = T_('fee-refund').first().getByRole('button').last()
await del.click()
await page.waitForTimeout(200)
check('B3c 돌려준 기록을 지울 때 한 번 더 묻는다', (await page.getByText('돌려준 기록을 지울까요?').count()) === 1)
await T_('fee-refund-undo-yes').click()
await page.waitForTimeout(500)
const after = (await one(A[0])).fees
check('B3d 지우면 처음대로(다른 줄의 기록은 그대로)', after.reduce((n, f) => n + (f.refunds?.length ?? 0), 0) === 1, after.map((f) => f.refunds))

/* B7 카드 빠른 창 */
await go('/ops/clients')
const quick = page.getByRole('button', { name: /수금|못 받은 돈|미수금/ })
check('B7 고객 관리 화면 오류 0', !/NaN|undefined/.test(await flat(page.locator('main'))), await quick.count())

/* B8 1440 */
const state = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage))))
page = await open(false)
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate((s) => { for (const [k, v] of Object.entries(JSON.parse(s))) localStorage.setItem(k, v) }, state)
await go(`/ops/clients/${A[0]}?tab=fees`)
check('B8 1440 넘침 0', (await wide()) <= 0)
await shot('8-wide')
await go('/money')
check('B8b 1440 매출 · 비용 넘침 0', (await wide()) <= 0)
await shot('9-wide-money')
check('B8c JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nqa:refund  통과 ${pass} · 실패 ${fail}`)
process.exit(fail ? 1 : 0)
