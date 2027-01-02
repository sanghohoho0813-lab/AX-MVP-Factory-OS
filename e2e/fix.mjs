/**
 * qa:fix — D-1051 실수했을 때 스스로 바로잡기(연습 모드 · 390 / 1440).
 *
 *   M1 일부 입금을 잘못 적음 — 금액을 고치면 나머지도 같이 · ↩ 하면 한 줄로
 *   M2 정기 결제 — 처음 값은 원 · 월세는 '사무실' · 저장 알림에 금액 · 금액이 오르면 '언제부터' → 지난달은 그대로
 *   M3 계약 완료를 잘못 눌러 되돌림 → [같이 빼기] → 돈 · 시작한 업무 · 계약일 · 계약 금액이 처음대로
 *   M4 [보냈어요] 를 잘못 누름 — 알림이 사라진 뒤에도 활동 기록 [보낸 글 보기] → [안 보냈어요] → 보낼 안내에 다시
 *   M5 매달 받는 날 바꾸기 — 고른 달부터 · 받은 달은 그대로
 *   M6 업체 삭제 창 — 받은 돈이 매출에서 빠진다고 먼저 · [대신 보관하기] · 지우면 남은 할 일은 끝낸 것으로
 *   M8 보관 · 이탈한 업체의 남은 할 일 — 한 번 묻고 [정리하기] · [되돌리기] · 보류에는 묻지 않음
 *   M7 넘침 0 · 단추 40px · JS 오류 0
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
const all = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((c) => [c.id, c.companyName, c.status]), CLIENTS)
const seed = async () => {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.evaluate(seedScript())
}
const fee = (id, over) => ({ id, label: '계약금', kind: 'deposit', amount: 3_000_000, agentFee: null, agentName: '', dueDate: '', receivedAt: null, serviceKey: null, ...over })
const toast = async () => (await page.locator('[role="status"], [data-testid="toast"]').allInnerTexts()).join(' ').replace(/\s+/g, ' ')

for (const mobile of [true, false]) {
  const tag = mobile ? '390' : '1440'
  if (!mobile) {
    await page.context().close()
    page = await open(false)
  }
  await seed()
  const ids = await all()
  const A = ids.find((c) => c[2] === 'active')
  for (const [id] of ids) await edit(id, { fees: [], care: { lastContactAt: T }, notices: {}, docRequests: [] })

  /* M1 */
  await edit(A[0], { contract: { signedAt: '2026-12-01', cashAmount: 5_500_000 }, fees: [fee('p1', { label: '계약금 (일부)', amount: 3_000_000, receivedAt: '2027-01-18', dueDate: '2027-01-10', note: "통장 '박영희'" }), fee('p1-rest', { label: '계약금 (나머지)', amount: 2_500_000, dueDate: '2027-01-25', partOf: 'p1' })] })
  await go(`/ops/clients/${A[0]}?tab=fees`)
  await page.getByTestId('fees-open').first().click({ timeout: 1500 }).catch(() => {})
  const editBtn = page.getByRole('button', { name: /고치기/ })
  if (await editBtn.count()) await editBtn.first().click()
  await page.waitForTimeout(300)
  const amt = page.locator('input[inputmode="numeric"]').first()
  await amt.fill('3500000')
  await amt.blur()
  await page.waitForTimeout(500)
  let c = await one(A[0])
  check(`${tag} M1 일부 받은 금액을 고치면 나머지도 같이(합계 550만 그대로)`, c.fees.length === 2 && c.fees.reduce((n, f) => n + f.amount, 0) === 5_500_000 && c.fees.some((f) => f.amount === 2_000_000), c.fees.map((f) => [f.label, f.amount]))
  check(`${tag} M1b 같이 바꿨다고 알린다`, (await T_('fee-followed').count()) >= 1 && /200만|2,000,000/.test(await flat(T_('fee-followed').first())), await T_('fee-followed').allInnerTexts())
  await shot(`fix-${tag}-1-part`)
  await go(`/ops/clients/${A[0]}?tab=fees`)
  await page.getByRole('button', { name: /되돌리기/ }).first().click()
  await page.waitForTimeout(250)
  await page.getByRole('button', { name: /^(네|되돌리기)/ }).last().click()
  await page.waitForTimeout(500)
  c = await one(A[0])
  check(`${tag} M1c ↩ 하면 처음 한 줄 550만 · 통장에서 배운 이름도 지워짐`, c.fees.length === 1 && c.fees[0].amount === 5_500_000 && !c.fees[0].receivedAt && !/박영희/.test(c.fees[0].note ?? ''), c.fees)

  /* M2 */
  await go('/money?tab=subs')
  await T_('money-write').click({ timeout: 1500 }).catch(() => {})
  await T_('sub-open').first().click()
  await T_('sub-sheet').waitFor()
  await page.locator('#sub-name').fill('사무실 월세')
  await T_('sub-amount').fill('300000')
  check(`${tag} M2 처음 값은 원 — 30만이 달러로 읽히지 않는다`, /300,000원/.test(await flat(T_('sub-amount-read'))) && !/\$/.test(await flat(T_('sub-amount-read'))), await flat(T_('sub-amount-read')))
  await T_('sub-day').selectOption('5')
  await T_('sub-save').click()
  await page.waitForTimeout(400)
  const t2 = await page.locator('body').innerText()
  check(`${tag} M2b 저장 알림에 금액`, /사무실 월세 300,000원 — 다음 결제 2월 5일/.test(t2.replace(/\s+/g, ' ')), t2.slice(-200))
  const subKey = await page.evaluate(() => Object.keys(localStorage).find((k) => /module\.finance\.subscriptions/.test(k)))
  const subs = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), subKey)
  let s0 = (await subs())[0]
  check(`${tag} M2c 분류는 이름으로`, s0.data.category === 'office' && s0.data.currency === 'KRW', s0.data)
  await page.evaluate((k) => { const l = JSON.parse(localStorage.getItem(k)); l[0].createdAt = '2026-10-02T00:00:00.000Z'; l[0].data.createdAt = '2026-10-02T00:00:00.000Z'; l[0].data.startDate = ''; localStorage.setItem(k, JSON.stringify(l)) }, subKey)
  await go('/money?tab=subs')
  await T_('sub-row').first().locator('button').first().click()
  await T_('sub-sheet').waitFor()
  check(`${tag} M2d 금액을 안 고치면 묻지 않는다`, (await T_('sub-from').count()) === 0)
  await T_('sub-amount').fill('350000')
  check(`${tag} M2e 금액이 오르면 '언제부터' — 이번 달부터가 켜진 채 · 지난달은 그대로라고 알린다`, /지난달까지는 300,000원 그대로/.test(await flat(T_('sub-from-say'))), await T_('sub-from').innerText().catch(() => ''))
  check(`${tag} M7 정기 결제 창 — 넘침 0 · 단추 40px`, (await wide()) <= 0 && (!mobile || (await small('sub-from')).length === 0), [await wide(), await small('sub-from')])
  await shot(`fix-${tag}-2-sub`)
  await T_('sub-save').click()
  await page.waitForTimeout(400)
  s0 = (await subs())[0]
  check(`${tag} M2f 지난달까지의 금액이 남는다`, s0.data.amount === 350_000 && s0.data.prices?.length === 1 && s0.data.prices[0].until === '2026-12' && s0.data.prices[0].amount === 300_000, s0.data.prices)

  /* M3 */
  const work = await page.evaluate(({ k, id }) => { const c = JSON.parse(localStorage.getItem(k)).find((x) => x.id === id); return Object.keys(c.services).find((s) => c.services[s].status === 'not_started') ?? Object.keys(c.services)[0] }, { k: CLIENTS, id: A[0] })
  const before = await one(A[0])
  await edit(A[0], {
    status: 'active',
    sales: { ...(before.sales ?? {}), stage: 'contracted', history: [], movedAt: `${T}T00:30:00.000Z` },
    services: { ...before.services, [work]: { status: 'in_progress', dueDate: '', nextStep: '진행 준비 — 서류 · 일정 잡기', note: '', startedAt: `${T}T00:30:00.000Z`, completedAt: null, waitingSince: null } },
    fees: [fee('n1', { amount: 2_000_000, dueDate: '2027-01-27', note: '계약 완료에서' })],
    contract: { ...before.contract, signedAt: T, endsAt: '2028-01-19', cashAmount: 2_000_000, start: { id: 'st1', on: T, fees: ['n1'], monthly: [], works: [work], offer: true } },
  })
  await go(`/ops/clients/${A[0]}`)
  await T_('stage-badge').click()
  await T_('stage-menu').getByRole('menuitemradio', { name: '계약 전' }).click()
  await page.waitForTimeout(500)
  const t3 = await toast()
  check(`${tag} M3 되돌리면 남은 돈 · 시작한 업무를 알리고 [같이 빼기]`, /남은 받을 돈 2,000,000원 · 시작한 업무 1개/.test(t3) && (await page.getByRole('button', { name: '같이 빼기' }).count()) === 1, t3)
  await shot(`fix-${tag}-3-undo-contract`)
  await page.getByRole('button', { name: '같이 빼기' }).click()
  await page.waitForTimeout(600)
  c = await one(A[0])
  check(`${tag} M3b 한 번에 처음대로 — 돈 0 · 업무 시작 전 · 계약일 · 끝나는 날 · 계약 금액 지움`, c.fees.length === 0 && c.services[work].status === 'not_started' && !c.contract.signedAt && !c.contract.endsAt && !c.contract.cashAmount && c.status === 'waiting', { f: c.fees, s: c.services[work], c: c.contract })

  /* M4 */
  await edit(A[0], { status: 'active', sales: { ...c.sales, stage: 'contracted', history: [] }, contract: { ...c.contract, signedAt: '2026-12-01' }, fees: [fee('d1', { label: '잔금', amount: 1_000_000, dueDate: '2027-01-15' })], activity: [] })
  await go(`/ops/clients/${A[0]}?notices=1`)
  const row = T_('notice-row').filter({ hasText: '잔금' }).first()
  await row.waitFor({ timeout: 5000 }).catch(() => {})
  await row.getByTestId('notice-peek').click().catch(() => {})
  const said = await row.getByTestId('notice-text').innerText().catch(() => '')
  await row.getByTestId('notice-sent').click()
  await page.waitForTimeout(500)
  await go(`/ops/clients/${A[0]}`)
  const log = page.getByRole('button', { name: /활동 기록/ }).first()
  await log.scrollIntoViewIfNeeded()
  if ((await T_('sent-notice').count()) === 0) await log.click()
  await T_('sent-notice-open').first().click()
  await page.waitForTimeout(500)
  check(`${tag} M4 활동 기록에서 그때 보낸 글을 다시 본다`, said.length > 20 && (await T_('sent-notice-text').first().innerText()).trim() === said.trim(), { said, got: await T_('sent-notice-text').first().innerText() })
  await shot(`fix-${tag}-4-unsend`)
  check(`${tag} M7b 활동 기록 — 넘침 0 · 단추 40px`, (await wide()) <= 0 && (!mobile || (await small('sent-notice')).length === 0), [await wide(), await small('sent-notice')])
  await T_('sent-notice-undo').first().click()
  await page.waitForTimeout(500)
  c = await one(A[0])
  check(`${tag} M4b [안 보냈어요] → 보낸 기록 · 활동 한 줄이 빠진다`, Object.keys(c.notices ?? {}).length === 0 && !c.activity.some((a) => /안내 보냄/.test(a.text)), { n: c.notices, a: c.activity.slice(0, 3) })
  await go(`/ops/clients/${A[0]}?notices=1`)
  check(`${tag} M4c 보낼 안내에 다시 뜬다`, (await T_('notice-row').filter({ hasText: '잔금' }).count()) === 1)

  /* M5 */
  const months = ['2027-01', '2027-02', '2027-03'].map((ym, i) => fee(`mo1_${ym.replace('-', '')}`, { label: `자문료 ${i + 1}월분`, kind: 'monthly', monthly: 'mo1', amount: 500_000, dueDate: `${ym}-10`, receivedAt: i === 0 ? '2027-01-10' : null }))
  await edit(A[0], { fees: months, contract: { ...c.contract, cashAmount: 1_500_000 } })
  await go(`/ops/clients/${A[0]}?tab=fees`)
  await T_('monthly-edit-open').first().click()
  const sheet = T_('monthly-edit')
  await sheet.waitFor()
  await sheet.getByTestId('monthly-day').selectOption('25')
  await T_('monthly-day-save').scrollIntoViewIfNeeded()
  await shot(`fix-${tag}-5-day`)
  check(`${tag} M7c 매달 고치기 창 — 넘침 0 · 단추 40px`, (await wide()) <= 0 && (!mobile || (await small('monthly-edit')).length === 0), [await wide(), await small('monthly-edit')])
  await T_('monthly-day-save').click()
  await page.waitForTimeout(500)
  c = await one(A[0])
  check(`${tag} M5 받은 1월은 그대로 · 2월부터 25일`, c.fees.map((f) => f.dueDate).join() === '2027-01-10,2027-02-25,2027-03-25', c.fees.map((f) => f.dueDate))

  /* M6 */
  await page.evaluate(({ id, at }) => { const k = 'axmvp.v1.ops_journal_entries'; const l = JSON.parse(localStorage.getItem(k) || '[]'); l.push({ id: 'todo_del', workspaceId: null, authorId: null, entryType: 'follow_up', entryDate: '2027-01-20', content: '서류 받기', clientId: id, projectId: null, serviceKey: null, dueDate: '2027-01-21', completed: false, completedAt: null, pinned: false, createdAt: at, updatedAt: at }); localStorage.setItem(k, JSON.stringify(l)) }, { id: A[0], at: `${T}T00:00:00.000Z` })
  await go(`/ops/clients/${A[0]}`)
  await page.getByRole('button', { name: '더보기' }).first().click()
  await T_('more-tab-admin').click()
  await page.getByRole('button', { name: '업체 삭제' }).click()
  await T_('delete-money').waitFor({ timeout: 4000 }).catch(() => {})
  check(`${tag} M6 삭제 창 — 받은 돈 50만 원이 매출에서 빠진다고 먼저 · 대신 보관하기`, /500,000원/.test(await flat(T_('delete-money')).catch(() => '')) && (await T_('delete-archive-instead').count()) === 1)
  await shot(`fix-${tag}-6-delete`)
  await page.getByRole('button', { name: '네, 다음으로' }).click()
  await T_('delete-confirm-check').check()
  await page.getByRole('button', { name: '이 업체 영구 삭제' }).click()
  await page.waitForTimeout(900)
  const left = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').find((e) => e.id === 'todo_del'))
  check(`${tag} M6b 지운 업체의 남은 할 일은 끝낸 것으로`, !(await one(A[0])) && left?.completed === true, left)

  /* M8 D-1061 떠난 업체의 남은 할 일 — 한 번 묻고 · 정리 · 되돌리기 */
  const B = ids.find((c) => c[0] !== A[0] && c[2] === 'active') ?? ids.find((c) => c[0] !== A[0])
  const jk = 'axmvp.v1.ops_journal_entries'
  const putTodos = (id) => page.evaluate(({ k, id, at }) => {
    const base = { workspaceId: null, authorId: null, entryType: 'follow_up', entryDate: '2027-01-20', clientId: id, projectId: null, dueDate: '2027-01-21', completed: false, completedAt: null, pinned: false, createdAt: at, updatedAt: at }
    const l = JSON.parse(localStorage.getItem(k) || '[]').filter((e) => e.clientId !== id)
    l.push({ ...base, id: 'lt1', content: '주주명부 받기', serviceKey: null }, { ...base, id: 'lt2', content: '다시 전화', serviceKey: null }, { ...base, id: 'lt3', content: '점심 약속', serviceKey: 'personal' })
    localStorage.setItem(k, JSON.stringify(l))
  }, { k: jk, id, at: `${T}T00:00:00.000Z` })
  const todoDone = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]').filter((e) => /^lt\d/.test(e.id)).map((e) => `${e.id}:${e.completed}`).join(), jk)
  await putTodos(B[0])
  await go(`/ops/clients/${B[0]}`)
  await page.getByRole('button', { name: '더보기' }).first().click()
  await T_('more-tab-admin').click()
  await page.getByRole('button', { name: '보관하기' }).click()
  await page.getByRole('button', { name: '정리하기' }).waitFor({ timeout: 5000 }).catch(() => {})
  const t8 = await toast()
  check(`${tag} M8 보관하면 남은 할 일 2개(개인 일정 빼고)를 정리할지 묻는다 — 누르기 전에는 그대로`, /남은 할 일 2개\('[^']+' 외\)도 끝낸 것으로 정리할까요\?/.test(t8) && (await todoDone()) === 'lt1:false,lt2:false,lt3:false', [t8, await todoDone()])
  check(`${tag} M8a 알림 — 넘침 0`, (await wide()) <= 0)
  await shot(`fix-${tag}-8-left`)
  await page.getByRole('button', { name: '정리하기' }).click()
  await page.getByRole('button', { name: '되돌리기' }).waitFor({ timeout: 5000 }).catch(() => {})
  check(`${tag} M8b 정리하면 업무 할 일만 끝낸 것으로`, (await todoDone()) === 'lt1:true,lt2:true,lt3:false', await todoDone())
  await page.getByRole('button', { name: '되돌리기' }).click()
  await page.waitForTimeout(500)
  check(`${tag} M8c 되돌리면 다시 열린다`, (await todoDone()) === 'lt1:false,lt2:false,lt3:false', await todoDone())
  // 영업 보드에서 이탈로
  await edit(B[0], { archivedAt: null, status: 'waiting', sales: { ...((await one(B[0])).sales ?? {}), stage: 'm1', history: [], movedAt: `${T}T00:30:00.000Z` } })
  const pick = () => page.locator(`select[aria-label="${B[1]} 영업 단계"]`).filter({ visible: true }).first()
  await go('/sales/board')
  await pick().selectOption('hold')
  await page.getByTestId('stop-skip').click() // D-1118 왜 멈췄는지 — 건너뛰기
  await page.waitForTimeout(900)
  check(`${tag} M8d 보류(잠깐 멈춤)에는 묻지 않는다`, (await page.getByRole('button', { name: '정리하기' }).count()) === 0 && (await one(B[0])).sales.stage === 'hold')
  await edit(B[0], { sales: { ...(await one(B[0])).sales, stage: 'm1' } })
  await go('/sales/board')
  await pick().selectOption('lost')
  await page.getByTestId('stop-skip').click()
  await page.getByRole('button', { name: '정리하기' }).waitFor({ timeout: 5000 }).catch(() => {})
  check(`${tag} M8e 이탈로 옮기면 묻는다 · 단계 되돌리기도 같이`, (await page.getByRole('button', { name: '정리하기' }).count()) === 1 && (await page.getByRole('button', { name: '되돌리기' }).count()) === 1, await toast())
  await shot(`fix-${tag}-8-lost`)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: '정리하기' }).click()
  await page.waitForTimeout(700)
  check(`${tag} M8f 단계를 되돌린 뒤 누르면 할 일은 그대로 둔다`, (await todoDone()) === 'lt1:false,lt2:false,lt3:false' && /그대로 두었어요/.test(await toast()), [await todoDone(), await toast()])
}
check('M7 JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nfix: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
