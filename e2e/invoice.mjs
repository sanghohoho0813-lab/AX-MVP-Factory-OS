/**
 * qa:invoice — D-1029 세금계산서 챙기기(연습 모드 · 390 / 1440).
 *
 *   V1 처음 한 번만 묻는다 → [네, 챙겨 주세요] · 묻기 전에는 업체 수금 탭 · 오늘에 아무것도 없음
 *   V2 받은 돈만 · 켠 달부터 · 언제까지(다음 달 10일 · 쉬는 날이면 다음 영업일) · 처음엔 아무것도 안 골라 둠
 *   V3 펼치면 상대 회사 정보 · 부가세 별도/포함 → 공급가액 · 세액 · [정보 복사] · 모자란 정보 부탁 글
 *   V4 [n건 발행했어요] → 목록에서 빠짐 · [되돌리기] → 그대로 · [발행 안 하는 돈]
 *   V5 업체 수금 탭 한 줄 → 그 업체 것만 · 발행한 날을 손으로 적기 · 적힌 날 표시
 *   V6 오늘 — 기한이 닷새 안일 때만 한 줄 · 지나면 '기한 지남'
 *   V7 말 — '세금계산서 발행할 거 있어' 한 장
 *   V8 [발행하지 않아요] · [그만 챙기기] → 다시는 안 띄움 · [적기] 에서 다시 켤 수 있음
 *   V9 390 · 1440 넘침 0 · 단추 40px · JS 오류 0
 */
import { mkdirSync } from 'node:fs'
import { smsGood, smsOf } from './smsCheck.mjs'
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
const T = '2026-12-30'
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
await ctx.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
const page = await ctx.newPage()
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
const T_ = (id) => page.getByTestId(id)
const shot = async (name) => {
  if (!SHOTS) return
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const flat = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim()
const one = async (id) => (await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CLIENTS)).find((c) => c.id === id)
const edit = (id, patch) => page.evaluate(({ k, id, patch }) => { const l = JSON.parse(localStorage.getItem(k)); Object.assign(l.find((c) => c.id === id), patch); localStorage.setItem(k, JSON.stringify(l)) }, { k: CLIENTS, id, patch })
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
}
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = (sel) => page.evaluate((s) => [...document.querySelectorAll(`${s} button, ${s} select, ${s} a, ${s} input:not([type=checkbox])`)].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => `${e.innerText || e.ariaLabel}:${Math.round(e.getBoundingClientRect().height)}`), sel)
const clip = () => page.evaluate(() => navigator.clipboard.readText())

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const ids = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((c) => [c.id, c.companyName, c.status]), CLIENTS)
const [A, B] = ids.filter((c) => c[2] === 'active')
const fee = (id, over) => ({ id, label: '계약금', kind: 'deposit', amount: 1_000_000, agentFee: null, agentName: '', dueDate: '', receivedAt: null, serviceKey: null, ...over })
for (const [id] of ids) await edit(id, { fees: [], care: { lastContactAt: T } })
await edit(A[0], { businessNumber: '123-45-67890', representativeName: '김한솔', businessAddress: '서울 강남구 테헤란로 1', contactEmail: 'tax@hansol.example', fees: [fee('a1', { amount: 3_000_000, receivedAt: '2026-12-05', dueDate: '2026-12-05' }), fee('a2', { label: '잔금', amount: 3_000_000, dueDate: '2026-12-20' }), fee('a0', { label: '예전 계약금', receivedAt: '2026-10-05', dueDate: '2026-10-05' })] })
await edit(B[0], { businessNumber: '', contactEmail: '', fees: [fee('b1', { label: '자문료 12월분', amount: 330_000, monthly: 'm1', dueDate: '2026-12-25' })] })

/* V1 처음 한 번 */
await go(`/ops/clients/${A[0]}?tab=fees`)
const clientBefore = await T_('invoice-open').count()
await go('/')
const todayBefore = await T_('today-invoice').count()
await go('/money')
await T_('invoice-open').waitFor()
const askLine = await flat(T_('invoice-open'))
await T_('invoice-open').click()
await T_('invoice-ask').waitFor()
await shot('iv-01-ask')
const askSmall = await small('[role=dialog]')
await T_('invoice-on').click()
await T_('invoice-sheet').waitFor()
check('V1 묻기 전엔 업체 · 오늘에 0 → 매출 · 비용에서 한 번 묻고 → 켜면 바로 목록', clientBefore === 0 && todayBefore === 0 && askLine.includes('세금계산서도 챙겨 드릴까요?') && askSmall.length === 0, { clientBefore, todayBefore, askLine, askSmall })

/* V2 목록 */
const list = await T_('invoice-row').allInnerTexts()
const flatList = list.map((x) => x.replace(/\s+/g, ' '))
await shot('iv-02-list')
check('V2 받은 계약금 · 매달 받는 돈만(안 받은 잔금 · 10월 돈 0) · 1/11까지 · 아무것도 안 골라 둠', flatList.length === 2 && flatList.some((x) => x.includes('계약금 · 12/5 받음') && x.includes('1/11까지') && x.includes('3,000,000')) && flatList.some((x) => x.includes('12/25 받기로 한 날 · 아직 안 받음')) && (await T_('invoice-save').isDisabled()), flatList)

/* V3 발행 정보 */
const rowOf = (id) => page.locator(`[data-testid=invoice-row][data-client="${id}"]`)
await rowOf(A[0]).getByTestId('invoice-more').click()
await T_('invoice-vat-excl').click()
await page.waitForFunction(() => document.querySelector('[data-testid=invoice-vat-excl]')?.getAttribute('aria-pressed') === 'true')
const info = await flat(T_('invoice-info'))
await T_('invoice-copy').click()
const copied = await clip()
await shot('iv-03-info')
const infoSmall = await small('[role=dialog]')
check('V3a 상대 정보 · 부가세 별도 → 공급가액 3,000,000 · 세액 300,000 · 합계 3,300,000 · 복사 글도 같음', info.includes('123-45-67890') && info.includes('3,300,000') && copied.includes('세액: 300,000원') && copied.includes('받을 이메일: tax@hansol.example') && !(await T_('invoice-missing').count()), { info, copied })
await T_('invoice-vat-incl').click()
await page.waitForFunction(() => document.querySelector('[data-testid=invoice-vat-incl]')?.getAttribute('aria-pressed') === 'true')
check('V3b 부가세 포함으로 바꾸면 합계는 그대로 3,000,000', (await flat(T_('invoice-info'))).includes('2,727,273') && (await flat(T_('invoice-info'))).includes('272,727'))
const vatKept = { a: (await one(A[0])).fees.find((f) => f.id === 'a1').invoiceVat, b: (await one(B[0])).fees[0].invoiceVat }
check('V3e 작성일자는 오늘이 아니라 받은 날 — 창 · 복사 글 · 부가세는 그 돈에만 적힘', info.includes('작성일자 2026-12-05') && info.includes('오늘이 아니라 12/5') && copied.startsWith('작성일자: 2026-12-05') && vatKept.a === 'incl' && !vatKept.b, { info, copied, vatKept })
await rowOf(B[0]).getByTestId('invoice-more').click()
check('V3f 다른 돈은 처음 고른 값(따로) 그대로 — 한 곳을 바꿔도 다른 곳 금액이 안 바뀜', (await T_('invoice-vat-excl').getAttribute('aria-pressed')) === 'true' && (await flat(T_('invoice-info'))).includes('363,000'), await flat(T_('invoice-info')))
const miss = await flat(T_('invoice-missing'))
await T_('invoice-ask-copy').click()
const askText = await clip()
await shot('iv-04-missing')
const smAsk = await smsOf(page, 'invoice-ask-sms')
check('V3g 부탁할 글 [문자로 열기] = 복사 글(휴대폰 번호가 없는 곳은 단추 0)', smAsk === null || smsGood(smAsk, askText), smAsk)
check('V3c 모자란 정보 — 짚어 주고 · 고객에게 부탁할 글(사업자등록증 · 이메일 · 금액 0)', miss.includes('사업자등록번호') && miss.includes('받을 이메일') && askText.includes('사업자등록증') && askText.includes('이메일 주소') && !askText.includes('원'), { miss, askText })
check('V3d 창 단추 40px · 넘침 0', infoSmall.length === 0 && (await wide()) <= 0, infoSmall)

/* V4 발행했어요 */
const dayHidden = await T_('invoice-day').count()
await rowOf(A[0]).getByRole('checkbox').check()
await T_('invoice-day').fill('2026-12-28')
await shot('iv-04b-day')
await T_('invoice-save').click()
await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).some((c) => c.fees.some((f) => f.id === 'a1' && f.invoiceAt)), CLIENTS)
const after = await one(A[0])
const leftN = await T_('invoice-row').count()
await shot('iv-05-done')
await page.getByRole('button', { name: '되돌리기' }).first().click()
await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).every((c) => c.fees.every((f) => !f.invoiceAt)), CLIENTS)
await page.waitForTimeout(200)
check('V4a [발행했어요] → 고른 날(처음엔 오늘)로 적힘 · 활동 기록 · 목록에서 빠짐 → [되돌리기] 그대로', dayHidden === 0 && after.fees.find((f) => f.id === 'a1').invoiceAt === '2026-12-28' && after.activity.some((a) => a.text.includes('세금계산서 발행')) && leftN === 1 && (await T_('invoice-row').count()) === 2 && !(await one(A[0])).activity.some((a) => a.text.includes('세금계산서 발행')))
if (!(await rowOf(B[0]).getByTestId('invoice-info').count())) await rowOf(B[0]).getByTestId('invoice-more').click()
await T_('invoice-none').click()
await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).some((c) => c.fees.some((f) => f.id === 'b1' && f.invoiceAt === 'none')), CLIENTS)
check('V4b [발행 안 하는 돈] → 다시 안 뜸', (await T_('invoice-row').count()) === 1)

/* V5 업체 수금 탭 */
await go(`/ops/clients/${A[0]}?tab=fees`)
await T_('invoice-open').waitFor()
const line = await flat(T_('invoice-open'))
await shot('iv-06-client')
await T_('invoice-open').click()
await T_('invoice-sheet').waitFor()
await rowOf(A[0]).getByRole('checkbox').check()
await T_('invoice-save').click()
await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).some((c) => c.fees.some((f) => f.id === 'a1' && f.invoiceAt)), CLIENTS)
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
check('V5a 업체 수금 탭 한 줄 → 그 업체 것 → 적으면 줄이 사라짐', line.includes('세금계산서 1건') && line.includes('1/11까지') && (await T_('invoice-open').count()) === 0 && (await T_('invoice-sheet').count()) === 0, line)
await shot('iv-06b-after')
if (await T_('fees-detail').count()) await T_('fees-detail').click()
const said = (await T_('fee-invoiced').count()) ? await flat(T_('fee-invoiced').first()) : ''
check('V5b [자세히] 에서 그 돈에 발행한 날', said.includes('세금계산서 12월 30일'), said)
// 치는 도중의 날짜는 저장하지 않는다 — 칸을 떠날 때 한 번 · 지우기는 단추로
const row1 = page.getByLabel('계약금 세금계산서 발행한 날')
if (!(await row1.count())) await page.getByRole('button', { name: /계약금.*고치기|고치기/ }).first().click().catch(() => {})
if (await row1.count()) {
  await row1.fill('2026-12-12')
  const mid = (await one(A[0])).fees.find((f) => f.id === 'a1').invoiceAt
  await row1.fill('')
  await row1.blur()
  await page.waitForTimeout(300)
  const kept = (await one(A[0])).fees.find((f) => f.id === 'a1').invoiceAt
  await row1.fill('2026-12-29')
  await row1.blur()
  await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).some((c) => c.fees.some((f) => f.id === 'a1' && f.invoiceAt === '2026-12-29')), CLIENTS)
  await shot('iv-06c-day')
  await T_('fee-invoice-clear').click()
  await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).some((c) => c.fees.some((f) => f.id === 'a1' && !f.invoiceAt)), CLIENTS)
  const notes = (await one(A[0])).activity.filter((a) => a.text.includes('세금계산서 발행')).length
  check('V5c 발행한 날 칸 — 치는 도중 저장 0 · 비워도 그대로 · 떠날 때 한 번 · [지우기]', mid === T && kept === T && notes <= 4, { mid, kept, notes })
} else check('V5c 발행한 날 칸을 찾음', false)

/* V6 오늘 */
await page.evaluate(({ k, id }) => { const l = JSON.parse(localStorage.getItem(k)); const c = l.find((x) => x.id === id); c.fees = c.fees.map((f) => (f.id === 'a1' ? { ...f, invoiceAt: undefined } : f)); localStorage.setItem(k, JSON.stringify(l)) }, { k: CLIENTS, id: A[0] })
await go('/')
// 처음 상태 그대로 — 시험 시드가 모든 칸을 펼쳐 두므로 접힌 채로 본다(놓치면 늦는 일이라 접힌 칸 안에 두지 않는다)
await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('axmvp.fold')).forEach((k) => localStorage.removeItem(k)))
await go('/')
const quiet = await T_('today-invoice').count()
await ctx.clock.setFixedTime(new Date('2027-01-08T09:00:00+09:00'))
await go('/')
const soon = (await T_('today-invoice').count()) ? await T_('today-invoice').first().textContent() : ''
await ctx.clock.setFixedTime(new Date('2027-01-14T09:00:00+09:00'))
await go('/')
await shot('iv-06d-today')
const late = (await T_('today-invoice').count()) ? await T_('today-invoice').first().textContent() : ''
check('V6 오늘 — 12/30 에는 조용 · 1/8 에는 1/11까지 · 1/14 에는 기한 지남', quiet === 0 && soon.replace(/\s/g, '').includes('세금계산서1건·1/11까지') && late.includes('1건 기한 지남'), { quiet, soon, late })
await go('/money?invoice=1')
await T_('invoice-sheet').waitFor()
const lateRow = await flat(T_('invoice-row').first())
await shot('iv-07-late')
check('V6b 지난 것 — 며칠 지났는지 · 세무사와 확인', lateRow.includes('1/11까지였어요 · 3일 지남') && (await flat(T_('invoice-sheet'))).includes('세무사와 확인'), lateRow)

/* V7 말 */
await ctx.clock.setFixedTime(new Date(`${T}T11:00:00+09:00`))
await go('/?ask=' + encodeURIComponent('세금계산서 발행할 거 있어'))
await page.getByText('세금계산서 발행할 것 1건').first().waitFor({ timeout: 8000 }).catch(() => {})
await shot('iv-08-say')
check('V7 말 한마디 → 한 장', (await page.getByText('세금계산서 발행할 것 1건').count()) > 0)

/* V9 넓은 화면 */
await page.setViewportSize({ width: 1440, height: 900 })
await go('/money')
await T_('invoice-open').waitFor()
await shot('iv-09-pc')
const pcWide = await wide()
await T_('invoice-open').click()
await T_('invoice-sheet').waitFor()
await shot('iv-10-pc-sheet')
check('V9a 1440 넘침 0', pcWide <= 0 && (await wide()) <= 0)

/* V8 그만 */
await T_('invoice-stop').click()
await T_('invoice-sheet').waitFor({ state: 'detached' })
await page.getByRole('button', { name: '되돌리기' }).first().click()
await T_('invoice-open').waitFor()
const undoStop = await flat(T_('invoice-open'))
await T_('invoice-open').click()
await T_('invoice-stop').click()
await T_('invoice-sheet').waitFor({ state: 'detached' })
await go('/money')
const gone = await T_('invoice-open').count()
await page.getByTestId('money-write').click()
await T_('invoice-choice').click()
await T_('invoice-ask').waitFor()
await T_('invoice-off').click()
await T_('invoice-ask').waitFor({ state: 'detached' })
await go('/money')
check('V8a [그만 챙기기] 를 잘못 눌러도 [되돌리기] → 그대로', undoStop.includes('세금계산서'), undoStop)
check('V8 [그만 챙기기] · [발행하지 않아요] → 다시 묻지 않음 · [적기] 에서는 다시 켤 수 있음', gone === 0 && (await T_('invoice-open').count()) === 0)
check('V9b JS 오류 0', errs.length === 0, errs)

await browser.close()
console.log(`\ninvoice: ${pass} passed · ${fail} failed`)
process.exit(fail ? 1 : 0)
