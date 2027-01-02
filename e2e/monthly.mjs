/**
 * qa:monthly — D-1019 매달 받는 돈(자문료 · 기장료)이 계약부터 입금 확인 · 이어 받기 · 그만 받기까지 한 묶음으로(연습 모드 · 390).
 *
 *   M1 수금 탭 [매달 받는 돈] → 금액 · 매달 며칠 → 미리 보기 한 줄 → [넣기] → 한 묶음(열두 줄을 늘어놓지 않음)
 *   M2 아직 안 온 달은 '못 받은 돈' 0 · 두 달 지난 묶음은 받을 달만 줄로 · [입금] 하면 줄어듦
 *   M3 [고치기] 어느 달부터 금액 · 이어 넣기 · 그만 받기(받은 달은 그대로)
 *   M4 매출 · 비용 '받을 날이 된 돈 n건' → 들어온 줄만 골라 한 번에 입금(업체 여럿) → [되돌리기]
 *   M5 계약 완료 창 — [매달 받아요] · 받는 날을 안 고르면 저장하지 않고 말해 줌 → 저장 → 계약 기간 끝까지
 *   M6 오늘 — 두 달 밀려도 보낼 안내 한 줄 · 말로 '자문료 받았어'
 *   M7 재계약 — 새 계약 끝까지 이어 받기(끄면 안 넣음)
 *   M8 390 넘침 0 · 단추 40px 이상 · 1440 에서도 · JS 오류 0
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
// 달 끝에 돌려도 같은 결과가 나오게 날을 고정한다
const T = '2027-03-10'
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
await ctx.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
const page = await ctx.newPage()
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
const T_ = (id) => page.getByTestId(id)
const shot = async (name, full = false) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full })
}
const flat = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim()
const one = async (id) => (await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CLIENTS)).find((c) => c.id === id)
const edit = (id, patch) => page.evaluate(({ k, id, patch }) => { const l = JSON.parse(localStorage.getItem(k)); Object.assign(l.find((c) => c.id === id), patch); localStorage.setItem(k, JSON.stringify(l)) }, { k: CLIENTS, id, patch })
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
}
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = (sel) => page.evaluate((s) => [...document.querySelectorAll(`${s} button, ${s} select, ${s} input:not([type=checkbox])`)].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => `${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 20)}:${Math.round(e.getBoundingClientRect().height)}`), sel)

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const ids = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((c) => [c.id, c.companyName, c.status]), CLIENTS)
const [A, B] = ids.filter((c) => c[2] === 'active')
const W = ids.find((c) => c[2] === 'waiting')
for (const [id] of ids) await edit(id, { fees: [], contract: { signedAt: '', kind: 'cash', cashAmount: null, policies: [], note: '' }, care: { lastContactAt: T } })
await edit(A[0], { contract: { signedAt: '2026-04-01', kind: 'cash', cashAmount: null, policies: [], note: '', endsAt: '2027-12-31' } })

/* M1 넣기 */
await go(`/ops/clients/${A[0]}?tab=fees`)
await T_('monthly-open').click()
await T_('monthly-sheet').waitFor()
const before = await flat(T_('monthly-save'))
await page.locator('#monthly-amount').fill('300000')
await T_('monthly-day').selectOption('25')
const pv = await flat(T_('monthly-preview'))
const smallAdd = await small('[role=dialog]')
await page.waitForTimeout(500)
await shot('mo-01-add')
check('M1a 금액 · 받는 날을 고르기 전에는 [넣기] 꺼짐 → 고르면 미리 보기(3월분부터 계약 끝까지 10번 · 모두 300만)', before.includes('한 달 금액') && pv.includes('자문료 3월분') && pv.includes('3월 25일') && pv.includes('12월 25일') && pv.includes('10번') && pv.includes('300만'), { before, pv })
await T_('monthly-save').click()
await T_('monthly-block').waitFor()
const a1 = await one(A[0])
const blk = await flat(T_('monthly-block'))
await shot('mo-02-block', true)
check('M1b 한 묶음 — 이름 · 매달 30만 · 25일 · 10번 중 0번 · 다음 3월 25일 · 줄은 늘어놓지 않음', a1.fees.length === 10 && blk.includes('자문료') && blk.includes('매달 30만') && blk.includes('매달 25일') && blk.includes('10번 중 0번 받음') && blk.includes('다음 3월 25일') && (await T_('fee-row').count()) === 0, { n: a1.fees.length, blk })
await T_('monthly-all').click()
const allN = await T_('monthly-block').locator('li').count()
await T_('monthly-all').click()
check('M1c [달마다 보기] 열 줄 → [받을 달만] 접힘', allN === 10 && (await T_('monthly-block').locator('li').count()) === 0, allN)

/* M2 밀린 달 */
const mk = (id, from, n, amount, sid, name = '자문료') => Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1 + i, +from.slice(8, 10))).toISOString().slice(0, 10); return { ...a1.fees[0], id: `fee_${sid}_${d.slice(0, 7).replace('-', '')}`, monthly: sid, label: `${name} ${+d.slice(5, 7)}월분`, amount, dueDate: d, receivedAt: null } })
await edit(A[0], { fees: mk(A[0], '2027-01-25', 12, 300000, 'sA') })
await edit(B[0], { fees: mk(B[0], '2027-03-05', 6, 500000, 'sB', '기장료'), contract: { ...a1.contract, signedAt: '2027-03-01', endsAt: '' } })
await go(`/ops/clients/${A[0]}?tab=fees`)
const due = await T_('monthly-block').locator('li').count()
const head = await flat(page.locator('main'))
await shot('mo-03-late', true)
check('M2a 두 달 밀린 묶음 — 1월분 · 2월분 두 줄만 보임 · 못 받은 돈 60만(앞으로 받을 열 달은 세지 않음)', due === 2 && head.includes('1월분') && head.includes('2월분') && !head.includes('4월분') && head.includes('지금 받을 돈 60만원') && head.includes('날짜 예정 300만원'), { due, head: head.slice(0, 900) })
check('M2b 휴대폰 넘침 0', (await wide()) <= 0, await wide())

/* M3 고치기 */
await T_('monthly-edit-open').click()
await T_('monthly-edit').waitFor()
const smallEdit = await small('[role=dialog]')
await page.waitForTimeout(500)
await shot('mo-04-edit')
await page.locator('#monthly-edit-amount').fill('400000')
await T_('monthly-amount-from').selectOption('2027-06')
await T_('monthly-amount-save').click()
await T_('monthly-edit').waitFor({ state: 'detached' })
const a2 = await one(A[0])
check('M3a 6월부터 40만 — 5월까지는 그대로', a2.fees.filter((f) => f.amount === 400000).length === 7 && a2.fees.find((f) => f.dueDate === '2027-05-25').amount === 300000)
await T_('monthly-edit-open').click()
await T_('monthly-more-count').selectOption('6')
await T_('monthly-more-save').click()
await T_('monthly-edit').waitFor({ state: 'detached' })
const a3 = await one(A[0])
check('M3b 이어 넣기 6번 — 2028년 1월분부터 · 금액은 마지막 달 금액', a3.fees.length === 18 && a3.fees.some((f) => f.dueDate === '2028-06-25' && f.amount === 400000 && f.label === '자문료 6월분'), a3.fees.length)
await T_('monthly-edit-open').click()
await T_('monthly-stop-from').selectOption('2027-04')
await T_('monthly-stop').click()
await page.getByRole('button', { name: '네, 뺍니다' }).click()
await T_('monthly-edit').waitFor({ state: 'detached' })
const a4 = await one(A[0])
check('M3c 4월부터 그만 받기 — 한 번 더 묻고 · 1 · 2 · 3월만 남음', a4.fees.length === 3 && a4.fees.every((f) => f.dueDate < '2027-04-01'), a4.fees.map((f) => f.label))

/* M4 한 번에 확인 */
await edit(A[0], { fees: mk(A[0], '2027-01-25', 12, 300000, 'sA') })
await go('/money')
const row = await flat(T_('receive-open'))
await shot('mo-05-money', true)
await T_('receive-open').click()
await T_('receive-sheet').waitFor()
const rows = T_('receive-row')
const none = await flat(T_('receive-save'))
await rows.nth(0).locator('input[type=checkbox]').click()
await rows.nth(2).locator('input[type=checkbox]').click()
await page.waitForTimeout(200)
const smallRec = await small('[role=dialog]')
const btn = await flat(T_('receive-save'))
await shot('mo-06-receive')
check('M4a 받을 날이 된 돈 3건 — 처음엔 아무것도 안 골라짐 · 두 업체에서 한 줄씩 고르면 80만', row.includes('받을 날이 된 돈 3건') && (await rows.count()) === 3 && none.includes('들어온 돈을 고르세요') && btn.includes('2건 800,000원'), { row, none, btn })
await T_('receive-save').click()
await T_('receive-sheet').waitFor({ state: 'detached' })
const a5 = await one(A[0])
const b5 = await one(B[0])
const row2 = await flat(T_('receive-open'))
check('M4b 저장 — 업체마다 그 줄만 입금(받기로 한 날) · 활동 기록 · 남은 1건', a5.fees[0].receivedAt === '2027-01-25' && a5.fees[1].receivedAt === null && b5.fees[0].receivedAt === '2027-03-05' && a5.activity[0].text.includes('1월분') && row2.includes('1건'), { a: a5.fees.slice(0, 2), row2 })
await page.getByRole('button', { name: '되돌리기' }).click()
await page.waitForTimeout(700)
const a6 = await one(A[0])
const b6 = await one(B[0])
check('M4c [되돌리기] — 둘 다 안 받음으로 · 활동 기록도 거둠', a6.fees[0].receivedAt === null && b6.fees[0].receivedAt === null && !(a6.activity[0]?.text ?? '').includes('1월분') && (await flat(T_('receive-open'))).includes('3건'))

/* M6 오늘 */
await go('/')
await T_('today-notices-open').click()
await T_('notice-sheet').waitFor()
await page.waitForTimeout(500)
const ob = await flat(T_('notice-sheet'))
await shot('mo-07-outbound')
check('M6a 보낼 안내 — 두 달 밀려도 한 줄(자문료 1월분 · 2월분 60만원)', ob.includes('자문료 1월분 · 2월분 60만원'), ob.slice(0, 700))
await go(`/?ask=${encodeURIComponent(`${A[1]} 자문료 2월분 받았어`)}`)
await page.waitForTimeout(1200)
const said = await flat(page.locator('main'))
await shot('mo-08-voice')
check("M6b 말로 '자문료 2월분 받았어' → 그 달 하나를 짚어 한 번 누르게", said.includes('자문료 2월분') && /입금으로 적기/.test(said) && !said.includes('자문료 1월분 30'), said.slice(0, 900))

/* M5 계약 완료 창 */
await go(`/sales/board?close=${W[0]}`)
await T_('contract-close-monthly').first().waitFor({ timeout: 10000 })
const lab = page.getByLabel('수금 항목 1 이름')
if (await lab.count()) await lab.fill('월 자문')
await page.getByLabel(/수금 항목 1.*금액/).first().fill('300000').catch(async () => { await page.locator('input[inputmode=numeric]').first().fill('300000') })
await T_('contract-close-monthly').first().getByRole('button', { name: '매달 받아요' }).click()
const saveBtn = page.getByRole('button', { name: /계약 완료로 저장|계약 저장|저장/ }).last()
await saveBtn.click()
await page.waitForTimeout(400)
const err = await flat(page.locator('[role=dialog]').last())
const w0 = await one(W[0])
await shot('mo-09-close-need-day')
check('M5a 받는 날을 안 고르고 저장 → 저장하지 않고 무엇이 모자란지 말함', err.includes('받는 날을 정해 주세요') && w0.status === 'waiting', err.slice(0, 700))
await page.getByLabel('수금 항목 1 매달 받는 날').selectOption('31')
const y1 = page.locator('[role=dialog]').last().getByRole('button', { name: '1년', exact: true })
if (await y1.count()) await y1.first().click()
await page.waitForTimeout(200)
const planTxt = await flat(T_('contract-close-monthly-plan').first())
await shot('mo-10-close-ready')
check('M5b 고르면 언제부터 몇 번인지 한 줄(말일 · 계약 기간 끝까지)', planTxt.includes('3월 31일부터') && planTxt.includes('말일') && /1[12]번/.test(planTxt), planTxt)
// D-1122 해마다 · 석 달마다로 바꾸면 처음 받는 달을 고른다 — 그 달이 저장된다(여기서는 매달로 되돌려 놓는다)
await page.getByLabel('수금 항목 1 얼마마다').selectOption('3')
const firsts = await page.getByLabel('수금 항목 1 처음 받는 달').locator('option').evaluateAll((os) => os.map((o) => o.value))
const qm = firsts.find((v) => v.endsWith('-06')) ?? firsts[0]
await page.getByLabel('수금 항목 1 처음 받는 달').selectOption(qm)
await page.waitForTimeout(200)
const planQ = await flat(T_('contract-close-monthly-plan').first())
await shot('mo-11-close-quarter')
check('M5e 석 달마다 — 처음 받는 달을 고르면 그 달 말일 · 4~6월분부터', firsts.length === 18 && planQ.includes('6월 30일(4~6월분)부터 석 달마다') && (await wide()) <= 0, planQ)
await page.getByLabel('수금 항목 1 얼마마다').selectOption('1')
await page.waitForTimeout(150)
check('M5c 계약 창 넘침 0', (await wide()) <= 0, await wide())
await saveBtn.click()
await page.waitForTimeout(900)
const w1 = await one(W[0])
check('M5d 저장 — 계약 고객 · 달마다 줄 · 2월은 28일 · 계약 금액 = 합계', w1.status === 'active' && w1.fees.length >= 11 && w1.fees.every((f) => f.monthly) && w1.fees.some((f) => f.dueDate === '2028-02-29') && w1.contract.cashAmount === w1.fees.length * 300000, { s: w1.status, n: w1.fees.length, c: w1.contract, d: w1.fees.map((f) => f.dueDate) })

/* M7 재계약 */
await edit(B[0], { fees: mk(B[0], '2026-04-05', 12, 500000, 'sB', '기장료').map((f) => ({ ...f, receivedAt: f.dueDate })), contract: { signedAt: '2026-04-01', kind: 'cash', cashAmount: null, policies: [], note: '', endsAt: '2027-03-31' }, care: undefined })
await go(`/ops/clients/${B[0]}`)
await go('/')
const careRow = page.locator(`[data-testid="care-row"][data-client="${B[0]}"]`)
if (!(await careRow.count())) await T_('today-care').locator('button, summary').first().click().catch(() => {})
await careRow.getByTestId('care-renewed').click()
await T_('renew-sheet').waitFor()
const rn = await flat(T_('renew-monthly'))
await page.waitForTimeout(500)
await shot('mo-11-renew')
await T_('renew-save').click()
await page.waitForTimeout(900)
const b7 = await one(B[0])
check('M7 재계약 — 기장료를 새 계약 끝까지 12번 이어 받기', rn.includes('기장료 매달 5일') && rn.includes('12번 이어 받기') && b7.contract.endsAt === '2028-03-31' && b7.fees.length === 24 && b7.fees[23].dueDate === '2028-03-05', { rn, n: b7.fees.length, e: b7.contract.endsAt })

/* M9 매달 받는 항목이 든 제안서 → 계약(제안서 창 자체는 구독 계정 — qa:custwalk) */
const C9 = ids.find((c) => c[2] === 'active' && c[0] !== A[0] && c[0] !== B[0]) ?? W
await edit(C9[0], {
  status: 'waiting',
  fees: [],
  contract: { signedAt: '', kind: 'cash', cashAmount: null, policies: [], note: '' },
  sales: { stage: 'closing', interests: [], needs: [], objections: [], proposal: { packages: ['정관 정비', '세무 자문'], feeManwon: 180, status: '견적 전달', at: T, lines: [{ name: '정관 정비', scope: '', fee: 150 }, { name: '세무 자문', scope: '', fee: 30, monthly: true }], terms: '계약하고 한 번에', heard: [] } },
})
await go(`/ops/clients/${C9[0]}?contract=1`)
const c9 = page.getByRole('dialog').last()
await c9.waitFor()
const day9 = await page.getByLabel(/매달 받는 날$/).count()
await page.waitForTimeout(400)
await shot('mo-13-offer-contract')
const t9 = await flat(c9)
check('M9 제안서의 [매달] 항목이 계약 완료 창에 매달로 — 한 번 받는 정관 정비는 그대로 · 고를 것은 받는 날 하나', day9 === 1 && t9.includes('매달'), { day9, t9: t9.slice(0, 500) })
await page.keyboard.press('Escape')

/* M10 엑셀 옮겨 오기 */
await go('/ops/clients?bulk=1')
await T_('bulk-paste-text').fill(['회사명\t대표\t연락처\t월 기장료(만원)\t결제일', '가온정밀\t강가온\t010-7000-0001\t15\t25일', '나래푸드\t남나래\t010-7000-0002\t20\t말일', '다솜테크\t도다솜\t010-7000-0003\t10\t'].join('\n'))
await page.waitForTimeout(600)
await page.getByTestId('bulk-paste').getByRole('button', { name: /계약 고객/ }).first().click()
await page.waitForTimeout(300)
const mo10 = await flat(T_('bulk-paste-monthly'))
await T_('bulk-paste-monthly').scrollIntoViewIfNeeded()
await shot('mo-16-import')
await T_('bulk-paste-submit').click()
await T_('bulk-done-line').waitFor({ timeout: 8000 })
const l10 = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).filter((c) => /가온정밀|나래푸드|다솜테크/.test(c.companyName)).map((c) => [c.companyName, c.fees.length, c.fees[0]?.label ?? '', c.fees[0]?.dueDate ?? '']), CLIENTS)
check('M10 엑셀의 월 기장료 · 결제일 → 두 곳은 달마다 받을 돈 · 받는 날이 없는 곳은 메모로', mo10.includes('매달 받는 돈 2곳') && mo10.includes('350,000원') && mo10.includes('1곳은 메모') && l10.map((x) => x.slice(1).join('/')).sort().join(' ') === ['0//', '12/기장료 3월분/2027-03-25', '12/기장료 3월분/2027-03-31'].sort().join(' '), { mo10, l10 })

/* M11 말로 */
await go('/')
await T_('home-ask-input').click()
await T_('home-ask-input').fill(`${B[1]} 자문료 매달 10일 20만 원 받기로 했어`)
await T_('home-ask-send').click()
const card11 = T_('home-act')
await card11.waitFor({ timeout: 8000 })
const t11 = await flat(card11)
const n11 = (await one(B[0])).fees.length
await shot('mo-17-say')
await card11.getByRole('button', { name: '넣기', exact: true }).click()
await page.waitForTimeout(900)
const b11 = await one(B[0])
check("M11 말로 '자문료 매달 10일 20만 원 받기로 했어' → 바로 넣지 않고 한 번 묻고 → 달마다 줄", t11.includes('매달 받는 돈으로 넣을까요') && n11 === 24 && b11.fees.length > 24 && b11.fees.filter((f) => f.label.includes('자문료')).every((f) => f.amount === 200000 && f.dueDate.endsWith('-10')), { t11: t11.slice(0, 300), n11, n: b11.fees.length })

/* M12 해마다 · 석 달마다(D-1122) — 얼마마다 받는지 고르면 그때마다 한 줄 */
await edit(A[0], { fees: [], contract: { signedAt: '2026-04-01', kind: 'cash', cashAmount: null, policies: [], note: '', endsAt: '2028-12-31' } })
await go(`/ops/clients/${A[0]}?tab=fees`)
await T_('monthly-open').click()
await T_('monthly-sheet').waitFor()
await T_('monthly-every').getByRole('button', { name: '해마다', exact: true }).click()
await page.locator('#monthly-amount').fill('2000000')
await T_('monthly-day').selectOption('31')
const pv12 = await flat(T_('monthly-preview'))
const sm12 = await small('[role=dialog]')
await page.waitForTimeout(400)
await shot('mo-20-every')
const n12 = await flat(T_('monthly-sheet'))
check('M12a 해마다를 고르면 — 이름 보기 · 몇 해분 · 미리 보기가 해마다로', /해마다/.test(n12) && /2027년분/.test(pv12) && !/3월분/.test(pv12), { pv12, n12: n12.slice(0, 500) })
check('M12b 창 넘침 0 · 40px', (await wide()) <= 0 && sm12.length === 0, { w: await wide(), sm12 })
await T_('monthly-save').click()
await T_('monthly-block').waitFor()
const a12 = await one(A[0])
const bl12 = await flat(T_('monthly-block'))
await shot('mo-21-every-block', true)
check('M12c 해마다 한 줄 · 이름에 몇 년분 · 간격은 묶음 열쇠에', a12.fees.length >= 1 && a12.fees.every((f) => /20\d\d년분/.test(f.label) && f.amount === 2000000) && new Set(a12.fees.map((f) => f.dueDate.slice(0, 4))).size === a12.fees.length && /해마다 200만/.test(bl12), { l: a12.fees.map((f) => [f.label, f.dueDate]), bl12 })
// 석 달마다 한 묶음 더 — 두 묶음이 섞이지 않는다
await T_('monthly-open').click()
await T_('monthly-sheet').waitFor()
await T_('monthly-every').getByRole('button', { name: '석 달마다', exact: true }).click()
await page.locator('#monthly-amount').fill('900000')
await T_('monthly-day').selectOption('10')
const here = T_('monthly-sheet').getByRole('group', { name: '어느 때 치' })
const sides = await here.getByRole('button').allInnerTexts()
await here.getByRole('button').nth(1).click()
const pvHere = await flat(T_('monthly-preview'))
await here.getByRole('button').nth(0).click()
const pv12b = await flat(T_('monthly-preview'))
await page.waitForTimeout(300)
await shot('mo-22-quarter')
await T_('monthly-save').click()
await page.waitForTimeout(700)
const q12 = (await one(A[0])).fees.filter((f) => f.amount === 900000)
const gaps = q12.slice(1).map((f, i) => (Number(f.dueDate.slice(0, 4)) - Number(q12[i].dueDate.slice(0, 4))) * 12 + Number(f.dueDate.slice(5, 7)) - Number(q12[i].dueDate.slice(5, 7)))
check('M12d 석 달마다 — 석 달 간격 · 이름에 몇 월분부터 몇 월분까지', q12.length >= 2 && gaps.every((g) => g === 3) && q12.every((f) => /\d+~\d+월분/.test(f.label)) && /3~5월분/.test(pv12b), { l: q12.map((f) => [f.label, f.dueDate]), pv12b })
check('M12f 어느 때 치인지를 달로 보고 고른다 — 받는 달까지의 석 달 치도', sides.length === 3 && sides.join('|') === '3~5월 치를 받아요|1~3월 치를 받아요|12~2월 치를 받아요' && /1~3월분/.test(pvHere), { sides, pvHere })
await shot('mo-23-two-blocks', true)
// 말로
await go('/')
await T_('home-ask-input').click()
await T_('home-ask-input').fill(`${B[1]} 세무조정료 해마다 3월 31일 150만 원 받기로 했어`)
await T_('home-ask-send').click()
const card12 = T_('home-act')
await card12.waitFor({ timeout: 8000 })
const t12 = await flat(card12)
await page.waitForTimeout(300)
await shot('mo-24-say')
await card12.getByRole('button', { name: '넣기', exact: true }).click()
await page.waitForTimeout(900)
const b12 = (await one(B[0])).fees.filter((f) => f.label.includes('조정료'))
check('M12e 말로 — 해마다로 한 번 묻고 넣는다', /해마다/.test(t12) && b12.length >= 1 && b12.every((f) => f.amount === 1500000 && f.dueDate.slice(5) === '03-31'), { t12, l: b12.map((f) => [f.label, f.dueDate]) })

/* M8 */
check('M8a 창 안 단추 · 칸 40px 이상', smallAdd.length === 0 && smallEdit.length === 0 && smallRec.length === 0, { smallAdd, smallEdit, smallRec })
await page.setViewportSize({ width: 1440, height: 900 })
await go(`/ops/clients/${A[0]}?tab=fees`)
await shot('mo-12-wide')
check('M8b 1440 넘침 0', (await wide()) <= 0)
check('M8c JS 오류 0', errs.length === 0, errs)

console.log(`monthly: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
