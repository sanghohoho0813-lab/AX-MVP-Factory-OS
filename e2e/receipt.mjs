/**
 * qa:receipt — D-1071 영수증으로 비용 적기(연습 모드 · 390 / 1440 · 그려서 찍은 영수증 그림을 이 기기에서 읽는다 — 글자 인식 부품을 받느라 인터넷 필요).
 *
 *   R1 390 매출 · 비용 › [적기] › 비용 적기 › [영수증 사진으로 적기] → 한 장 → 낸 금액 · 날짜 · 가게 · 분류 → 적기 → 비용 목록 · 메모 '영수증'
 *   R2 여러 장 한 번에 — 할인한 영수증은 낸 돈 · 아래가 잘린 것은 금액 빈칸(꺼짐) · 취소 전표 · 달러는 끄고 까닭 · 같은 영수증 두 장은 한 장만
 *   R3 이미 적은 돈 — 방금 적은 영수증을 또 넣으면 꺼진 채 '이미 적었어요' · 켜면 적힘 · 카드 내역을 뒤에 넣어도 두 번 세지 않음
 *   R4 저장이 끊기면 적은 것만 빠지고 남은 것은 그대로 → 다시 눌러 한 벌 → [되돌리기] 전부
 *   R5 말 '영수증 찍어서 비용으로 적을래' · 오늘 대화창에 사진 + '이 영수증 비용으로 적어 줘' → 같은 창에 그 사진(서류함 · AI 로 안 감)
 *   R6 분류가 적은 이름을 따라간다('미팅 택시' → 교통 · 고른 뒤에는 그대로)
 *   R7 닫기 전 묻기 · 넘침 0 · 단추 40px · JS 오류 0 · 사진을 밖으로 보내지 않음 · 사진이 저장소에 남지 않음
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'
import { RECEIPTS, drawReceipt } from './fixtures/receipts.mjs'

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
    console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1100))
  }
}
const T = '2026-12-30'
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined
const browser = await chromium.launch({ proxy })
const maker = await (await browser.newContext({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 2 })).newPage()
await maker.goto(BASE + '/privacy', { waitUntil: 'networkidle' })
const IMG = {}
for (const k of Object.keys(RECEIPTS)) IMG[k] = await drawReceipt(maker, k)
await maker.context().close()

const errs = []
const posts = []
const open = async (phone) => {
  const ctx = await browser.newContext({ ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } }), deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', ignoreHTTPSErrors: true })
  await ctx.clock.install({ time: new Date(`${T}T18:00:00+09:00`) })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  p.on('request', (r) => { if (r.method() !== 'GET') posts.push(`${r.method()} ${r.url().slice(0, 90)}`) })
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await p.evaluate(seedScript())
  return p
}
/** 세 갈래(휴대폰 한 장 · 여러 장과 저장 · 말과 대화창)를 나란히 — 한 갈래의 화면 도구 */
const kit = (page) => {
const T_ = (id) => page.getByTestId(id)
const shot = async (name) => {
  if (!SHOTS) return
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
}
const receipts = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('axmvp.module.finance')).flatMap((k) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v.filter((r) => /_receipt_/.test(String(r?.id))) : [] } catch { return [] } }).map((r) => ({ ...r, ...(r.data ?? {}) })))
const wide = () => page.evaluate(() => Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, ...[...document.querySelectorAll('[role=dialog]')].map((d) => d.scrollWidth - d.clientWidth)))
const small = () => page.evaluate(() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] input[type=date], [role=dialog] select')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => `${e.innerText?.slice(0, 20)} ${Math.round(e.getBoundingClientRect().height)}`))
const read = (n = 1, ms = 90000) => page.waitForFunction((k) => { const r = [...document.querySelectorAll('[data-testid=receipt-row]')]; return r.length === k && r.every((x) => x.dataset.status === 'done') }, n, { timeout: ms })
const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-testid=receipt-row]')].map((r) => { const t = (id) => r.querySelector(`[data-testid=${id}]`)?.innerText.trim() ?? ''; return { on: r.dataset.on, name: t('receipt-name'), sub: t('receipt-sub'), won: t('receipt-won'), why: t('receipt-why') } }))
const put = (...files) => T_('receipt-file').setInputFiles(files)
const toast = async (re) => { try { await page.getByText(re).first().waitFor({ timeout: 6000 }); return true } catch { return false } }
const closed = () => T_('receipt-sheet').waitFor({ state: 'detached', timeout: 5000 }).then(() => true, () => false)
const local = () => page.evaluate(() => Object.values(localStorage).some((v) => /data:image|blob:/.test(v)))
return { T_, shot, go, receipts, wide, small, read, rows, put, toast, closed, local }
}

const stored = []
async function phone() {
const page = await open(true)
const { T_, shot, go, receipts, wide, small, read, rows, put, toast, closed, local } = kit(page)
void [receipts, wide, small, rows, put, toast, closed]
/* R1 휴대폰 한 장 */
await go('/money')
await T_('money-write').click()
await T_('expense-open').click()
await T_('expense-sheet').waitFor()
await shot('r1-expense')
await T_('expense-receipt').click()
await T_('receipt-sheet').waitFor()
check('R1a 비용 적기의 [영수증 사진으로 적기] → 그 창 하나 · 휴대폰은 [영수증 찍기] 가 먼저', (await page.getByRole('dialog').count()) === 1 && (await T_('receipt-camera').isVisible()) && (await T_('receipt-album').isVisible()))
await shot('r1-first')
await put(IMG.slip)
await page.waitForTimeout(500)
await shot('r1-reading')
await read()
const f = async () => ({ amount: await T_('receipt-amount').inputValue(), date: await T_('receipt-date').inputValue(), shop: await T_('receipt-shop').inputValue(), cat: await T_('receipt-category').inputValue() })
const one = await f()
check('R1b 카드 전표 한 장 → 낸 금액 · 쓴 날 · 가게 · 분류(회의비 · 식대) · 사진이 나란히', /^86,?000/.test(one.amount) && one.date === '2026-12-18' && /정담한우/.test(one.shop) && one.cat === 'meal' && (await T_('receipt-photo').isVisible()), one)
await T_('receipt-zoom').click()
check('R1c [크게 보기] — 사진 칸 안에서만 밀어 본다', (await page.evaluate(() => { const i = document.querySelector('[data-testid=receipt-photo]'); return i.width > i.parentElement.clientWidth * 2 })) && (await wide()) <= 0)
await T_('receipt-zoom').click()
check('R1d 390 넘침 0 · 단추 40px', (await wide()) <= 0 && (await small()).length === 0, [await wide(), await small()])
await shot('r1-read')
const wasShop = one.shop
await T_('receipt-shop').fill('미팅 택시')
const follow = (await f()).cat
await T_('receipt-category').selectOption('meal')
await T_('receipt-shop').fill('택시 왕복')
const stay = (await f()).cat
await T_('receipt-shop').fill(wasShop)
check('R1h 가게 이름을 고치면 분류도 따라간다 · 사람이 고른 뒤에는 그대로', follow === 'travel' && stay === 'meal', [follow, stay])
await T_('receipt-save').dblclick()
check('R1e 적기 → 알림 · 창 닫힘', (await toast(/비용 1건 86,000원 적었어요/)) && (await closed()))
await page.waitForTimeout(400)
let saved = await receipts()
check('R1f 두 번 눌러도 비용 한 줄 — 금액 · 날짜 · 분류 · 메모', saved.length === 1 && saved[0].amount === 86000 && saved[0].date === '2026-12-18' && saved[0].category === 'meal', saved)
check('R1g 적은 뒤에는 그 달 비용 목록이 보인다', /tab=cost/.test(page.url()) && (await page.getByText('정담한우 선릉점').first().isVisible()), page.url())
await shot('r1-list')

/* R6 분류가 이름을 따라간다 */
await go('/money')
await T_('money-write').click()
await T_('expense-open').click()
await T_('expense-sheet').waitFor()
const nameBox = page.locator('#expense-name')
await nameBox.fill('미팅 택시')
const pressed = (id) => T_(id).evaluate((e) => e.getAttribute('aria-pressed') ?? e.getAttribute('aria-checked') ?? e.className)
const auto = await pressed('expense-cat-travel')
await T_('expense-cat-etc').click()
await nameBox.fill('미팅 택시 왕복')
const kept = await pressed('expense-cat-etc')
check("R6 '미팅 택시' → 교통 · 사람이 고른 뒤에는 그대로", auto === 'true' && kept === 'true', [auto, kept])


stored.push(await local())
await page.context().close()
}
async function many() {
const page = await open(false)
const { T_, shot, go, receipts, wide, small, read, rows, put, toast, closed, local } = kit(page)
void [receipts, wide, small, rows, put, toast, closed]
/* R2 여러 장 한 번에(PC) */
await go('/money?receipt=1')
await T_('receipt-sheet').waitFor()
check('R2a PC 는 [영수증 사진 고르기] 하나(찍기 단추 없음)', (await T_('receipt-camera').count()) === 0)
await put(IMG.sale, IMG.taxi, IMG.cut, IMG.cancel, IMG.usd, { ...IMG.sale, name: '또찍음.jpg' }, IMG.park)
await read(7)
const seven = await rows()
await shot('r2-many')
const [sale, taxi, cut, cancel, usd, twin, park] = seven
check('R2b 할인한 영수증은 낸 돈(합계가 아니라 결제 금액) · 켜짐', sale.on === '1' && /17,?100|1만 ?7,?100/.test(sale.won), sale)
check('R2c 택시 · 주차 → 교통 · 출장 · 켜짐', [taxi, park].every((r) => r.on === '1' && /교통/.test(r.sub)), [taxi, park])
check('R2d 합계가 잘린 사진 — 금액을 지어내지 않고 꺼 둔다', cut.on === '0' && /금액 없음/.test(cut.won) && /사진을 보고 적어/.test(cut.why), cut)
check('R2e 취소 전표 · 달러는 끄고 까닭', cancel.on === '0' && /취소한 전표/.test(cancel.why) && usd.on === '0' && /달러/.test(usd.why), [cancel, usd])
check('R2f 같은 영수증을 두 번 찍은 것은 한 장만', twin.on === '0' && /위의 영수증과 같아/.test(twin.why), twin)
check('R2g 켠 것만 합계(3건)', /^3건 /.test(await T_('receipt-save').innerText()), await T_('receipt-save').innerText())
check('R2h 손볼 것이 있는 첫 장이 펼쳐져 있다 → 금액을 적으면 켜진다', (await T_('receipt-amount').count()) === 1)
await T_('receipt-amount').fill('2.3만')
await T_('receipt-amount').blur()
await page.waitForTimeout(150)
const after = await rows()
check("R2i '2.3만' → 23,000원 · 켜짐 · 4건", after[2].on === '1' && /2만 ?3,?000|23,000/.test(after[2].won) && /^4건 /.test(await T_('receipt-save').innerText()), after[2])
await page.keyboard.press('Escape')
check('R7a 닫기 전에 묻는다', await T_('receipt-leave').isVisible())
await page.getByRole('button', { name: '계속하기' }).click()

/* R4 저장이 끊김 — 두 번째 것부터 막는다 */
const block = (on) => page.evaluate((on) => {
  const P = Storage.prototype
  if (on && !P.__set) {
    P.__set = P.setItem
    P.__n = 0
    P.setItem = function (k, v) { if (String(k).startsWith('axmvp.module.finance') && (P.__n += 1) > 1) throw new DOMException('QuotaExceededError', 'QuotaExceededError'); return P.__set.call(this, k, v) }
  } else if (!on && P.__set) { P.setItem = P.__set; delete P.__set }
}, on)
await block(true)
await T_('receipt-save').click()
await T_('receipt-msg').waitFor({ timeout: 8000 }).catch(() => {})
const left = await rows()
await shot('r4-failed')
const half = await receipts()
check('R4a 끊긴 저장 — 적은 것만 빠지고 남은 것은 켠 채 · 까닭 한 줄', left.length === 7 - half.length && half.length < 4 && left.filter((r) => r.on === '1').length === 4 - half.length && (await T_('receipt-msg').isVisible()) && (await page.evaluate(() => { const b = document.querySelector('[data-testid=receipt-msg]').getBoundingClientRect(); return b.top > 0 && b.bottom < innerHeight })), { half: half.length, left })
await block(false)
await T_('receipt-save').click()
await page.waitForTimeout(700)
const saved = await receipts()
check('R4b 다시 누르면 모두 한 벌', saved.length === 4 && new Set(saved.map((x) => x.name)).size === 4, saved.map((x) => [x.name, x.amount]))
check('R4c 적지 않은 것(취소 · 달러 · 같은 것)은 창에 남는다', (await rows()).length === 3)
await page.keyboard.press('Escape')
await T_('receipt-leave-yes').click()
check('R7b [닫기] → 창 · 주소 값 없음', (await closed()) && !/receipt=/.test(page.url()), page.url())

/* R3 이미 적은 돈 */
await go('/money?receipt=1')
await put(IMG.sale, IMG.mart)
await read(2)
const again = await rows()
check("R3a 이미 적은 영수증을 또 넣으면 꺼진 채 '이미 적었어요'", again[0].on === '0' && /이미 적었어요/.test(again[0].why) && again[1].on === '1', again)
await shot('r3-again')
await T_('receipt-save').click()
await toast(/비용 1건/)
await page.waitForTimeout(400)
check('R3b 켠 것만 적힌다', (await receipts()).length === 5, (await receipts()).map((x) => x.name))
await page.getByRole('button', { name: '되돌리기' }).click()
check('R3c [되돌리기] → 방금 것만', (await toast(/되돌렸어요/)) && (await receipts()).length === 4)
await page.keyboard.press('Escape')
if (await T_('receipt-leave-yes').count()) await T_('receipt-leave-yes').click()
await go('/money?bank=1')
await page.getByRole('dialog').locator('textarea').first().waitFor({ timeout: 6000 }).catch(() => {})
const area = page.getByRole('dialog').locator('textarea').first()
if (await area.count()) {
  await area.fill(['이용일\t가맹점명\t이용금액', '2026-12-09\t모모커피 강남대로점\t17,100', '2026-12-10\t새로운식당\t31,000'].join('\n'))
  await page.getByRole('dialog').getByRole('button', { name: /^읽기/ }).click()
  await page.waitForTimeout(900)
  const text = (await page.getByRole('dialog').innerText()).replace(/\s+/g, ' ')
  check('R3d 뒤에 카드 내역을 넣어도 두 번 세지 않는다', /이미 적/.test(text) && /31,000|3만 ?1,?000/.test(text), text.slice(0, 700))
  await shot('r3-card')
} else check('R3d 카드 내역 붙여넣는 칸', false, (await page.getByRole('dialog').innerText()).slice(0, 300))


stored.push(await local())
await page.context().close()
}
async function said() {
const page = await open(true)
const { T_, shot, go, receipts, wide, small, read, rows, put, toast, closed, local } = kit(page)
void [receipts, wide, small, rows, put, toast, closed]
/* R5 말 · 대화창 */
await go('/')
const box = T_('home-ask-input')
await box.waitFor({ timeout: 12000 })
await box.fill('영수증 찍어서 비용으로 적을래')
await box.press('Enter')
check('R5a 말 한마디 → 영수증 창', await T_('receipt-sheet').waitFor({ timeout: 8000 }).then(() => true, () => false), page.url())
await go('/')
await box.waitFor({ timeout: 12000 })
await page.locator('input[type=file][data-testid=home-ask-file]').setInputFiles([IMG.fuel])
await page.waitForFunction(() => { const c = [...document.querySelectorAll('[data-testid=home-ask-doc]')]; return c.length === 1 && !/읽는 중/.test(c[0].innerText) }, null, { timeout: 60000 }).catch(() => {})
await box.fill('이 영수증 비용으로 적어 줘')
await box.press('Enter')
const handed = await T_('receipt-sheet').waitFor({ timeout: 12000 }).then(() => true, () => false)
if (handed) await read(1)
const oil = handed ? await rows() : []
check('R5b 대화창에 붙인 사진 + 한 마디 → 같은 창에 그 사진 그대로(주유 5만 원)', handed && oil[0]?.on === '1' && /대로주유소/.test(oil[0].name) && /5만|50,000/.test(oil[0].won) && (await page.evaluate(() => (document.querySelector('[data-testid=receipt-photo]')?.naturalWidth ?? 0) > 100)), oil)
await shot('r5-handed')


stored.push(await local())
await page.context().close()
}
await Promise.all([phone(), many(), said()])
check('R7c 사진을 보내지도 남기지도 않는다', posts.filter((x) => !/^POST data:/.test(x)).length === 0 && !stored.some(Boolean), posts)
check('R7d JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nreceipt: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
