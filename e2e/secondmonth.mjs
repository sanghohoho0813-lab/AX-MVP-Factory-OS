/**
 * qa:secondmonth — D-1048 두 번째 달에 걸리던 것(연습 모드 · 시계 2026-12-30 고정).
 *
 *   K1 인터넷이 끊긴 채 다른 화면을 눌러도 새로 고치지 않는다(적던 글 · 화면 그대로) → 다시 되면 그 화면이 열린다
 *   K2 적다 만 다섯 곳 — 할 일 적기 · 업체 화면 할 일 · 업무 일기 고치기 · 새 잠재고객 · 문의하기(이 화면이 있는 계정만)
 *   K3 같은 할 일을 두 탭에서 — 한쪽에서 글을, 다른 쪽에서 날짜를 고쳐도 둘 다 남는다 · 글을 둘 다 고쳤으면 먼저 알린다
 *   K4 글 기록 숫자를 이어서 적어도 앞의 숫자가 남는다 · '1.2만' = 12000 · 못 읽으면 저장하지 않았다고 알린다
 *   K5 찾은 업체가 보관함 · 다른 영업 단계에 있으면 거기 있다고 알린다
 *   K6 약속 시각 — '공장 방문 오후 2시 45분' 을 시각으로 읽는다(오늘 약속 줄) · 390 넘침 0 · 오류 0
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
  if (c) { pass++; console.log('PASS ', n) } else { fail++; console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700)) }
}
const T = '2026-12-30'
const CLIENTS = 'axmvp.v1.operations_clients'
const JOURNAL = 'axmvp.v1.ops_journal_entries'
const browser = await chromium.launch()
const errs = []
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', hasTouch: true, isMobile: true })
await ctx.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
const newPage = async () => {
  const p = await ctx.newPage()
  p.setDefaultTimeout(8000)
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  p.on('dialog', (d) => void d.accept())
  return p
}
const page = await newPage()
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const T_ = (id, p = page) => p.getByTestId(id)
const go = async (u, p = page) => { await p.goto(BASE + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(300) }
const shot = async (n, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` }).catch(() => {})
const over = (p = page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const read = (k, p = page) => p.evaluate((x) => JSON.parse(localStorage.getItem(x) ?? '[]'), k)
const put = (k, v, p = page) => p.evaluate(({ k, v }) => localStorage.setItem(k, JSON.stringify(v)), { k, v })
const row = (id, data) => ({ id, createdAt: `${T}T00:00:00Z`, updatedAt: `${T}T00:00:00Z`, data })
const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
const spa = (u, p = page) => p.evaluate((x) => { window.history.pushState({}, '', x); window.dispatchEvent(new PopStateEvent('popstate', { state: {} })) }, u)

/* 씨앗 — 두 탭에서 고칠 할 일 · 보관한 업체 · 다른 단계 업체 · 시각이 글 속에 있는 약속 */
const clients = await read(CLIENTS)
const base = clients.find((c) => c.id === 'cli_hansol')
await put(CLIENTS, [
  ...clients.map((c) => (c.id === 'cli_hansol' ? { ...c, nextAction: '공장 방문 오후 2시 45분', nextActionDueDate: T } : c)),
  { ...base, id: 'cli_old', companyName: '가온상사', archivedAt: '2026-10-01T00:00:00Z', fees: [], services: {}, documents: {}, nextAction: '', nextActionDueDate: '' },
  { ...base, id: 'cli_step', companyName: '나루테크', status: 'waiting', fees: [], services: {}, documents: {}, nextAction: '', nextActionDueDate: '', sales: { stage: 'm2', history: [], movedAt: '2026-12-20T00:00:00Z' } },
])
const seedJournal = await read(JOURNAL)
const todo = { ...seedJournal.find((j) => j.entryType === 'follow_up'), id: 'jr_two', content: '견적서 보내기', dueDate: T, completed: false, completedAt: null, clientId: 'cli_hansol' }
const note = { ...todo, id: 'jr_note', entryType: 'note', content: '통화 메모 — 견적은 다음 주에', dueDate: '', entryDate: T }
await put(JOURNAL, [todo, note, ...seedJournal.filter((j) => j.entryType !== 'follow_up')])

/* K1 끊긴 채 다른 화면 */
await go('/')
let loads = 0
page.on('load', () => { loads += 1 })
await ctx.setOffline(true)
await spa('/marketing/threads')
await page.waitForTimeout(1500)
const cutText = await flat(page.locator('body'))
check('K1 끊긴 채 다른 화면을 눌러도 새로 고치지 않고 사람 말로 알린다', loads === 0 && /인터넷이 끊겨 이 화면을 열지 못했어요/.test(cutText) && !/Failed to fetch|ERR_|dynamically/.test(cutText), { loads, cutText: cutText.slice(0, 200) })
await shot('k1-offline')
await ctx.setOffline(false)
await page.evaluate(() => window.dispatchEvent(new Event('online'))).catch(() => {}) // 브라우저가 먼저 'online' 을 알려 이미 다시 여는 중일 수 있다
await T_('thr-hand').or(T_('thr-body')).first().waitFor({ timeout: 15000 }).catch(() => {})
check('K1b 다시 되면 그 화면이 저절로 열린다', (await T_('thr-hand').count()) + (await T_('thr-body').count()) > 0, (await flat(page.locator('body'))).slice(0, 200))

/* K2 적다 만 글 */
await go('/')
const openTodo = async (p = page) => { const b = p.getByRole('button', { name: '할 일 적기' }).first(); if (await b.count()) await b.click() }
await openTodo()
await page.getByLabel('할 일 내용', { exact: true }).first().fill('부가세 자료 챙기기')
await go('/calendar')
await go('/')
if (!(await page.getByLabel('할 일 내용', { exact: true }).count())) await openTodo()
check('K2 오늘 할 일 칸 — 다른 화면을 다녀와도 적던 글이 남는다', (await page.getByLabel('할 일 내용', { exact: true }).first().inputValue()) === '부가세 자료 챙기기')
await page.getByLabel('할 일 내용', { exact: true }).first().press('Enter')
await page.waitForTimeout(500)
const added = (await read(JOURNAL)).filter((j) => j.content === '부가세 자료 챙기기')
await go('/')
await openTodo()
check('K2b 넣고 나면 칸이 비고 할 일은 한 줄', added.length === 1 && (await page.getByLabel('할 일 내용', { exact: true }).first().inputValue()) === '', added.length)

await go('/ops/clients/cli_hansol?tab=journal')
const edit = page.locator('[data-journal-row="jr_note"]')
await edit.locator('button[aria-haspopup]').first().click()
await page.getByRole('menuitem', { name: '고치기' }).or(page.getByRole('button', { name: '고치기' })).first().click()
await edit.getByLabel('기록 수정').fill('통화 메모 — 견적은 1월 첫 주에 달라고 하심')
await go('/')
await go('/ops/clients/cli_hansol?tab=journal')
check('K2c 업무 일기 고치던 글도 그대로', (await edit.getByLabel('기록 수정').inputValue().catch(() => '')) === '통화 메모 — 견적은 1월 첫 주에 달라고 하심')
await edit.getByRole('button', { name: '저장' }).click()
await page.waitForTimeout(400)
check('K2d 저장하면 고친 글 · 초안은 지워짐', (await read(JOURNAL)).find((j) => j.id === 'jr_note')?.content === '통화 메모 — 견적은 1월 첫 주에 달라고 하심' && (await edit.getByLabel('기록 수정').count()) === 0, [(await read(JOURNAL)).find((j) => j.id === 'jr_note')?.content, await flat(edit)])

await go('/sales/board')
await page.getByRole('button', { name: /새 잠재고객/ }).first().click()
await page.getByRole('dialog').getByLabel(/회사 이름|업체 이름|회사명/).first().fill('다솔식품')
await page.keyboard.press('Escape')
await go('/')
await go('/sales/board')
await page.getByRole('button', { name: /새 잠재고객/ }).first().click()
await T_('prospect-resumed').waitFor().catch(() => {})
check('K2e 새 잠재고객 — 닫혀도 이어서', (await T_('prospect-resumed').count()) === 1 && (await page.getByRole('dialog').getByLabel(/회사 이름|업체 이름|회사명/).first().inputValue()) === '다솔식품')
await shot('k2-prospect')
await page.getByRole('button', { name: '새로 적기' }).click()
check('K2f [새로 적기] 면 빈 칸', (await page.getByRole('dialog').getByLabel(/회사 이름|업체 이름|회사명/).first().inputValue()) === '')
await page.keyboard.press('Escape')

/* K3 같은 할 일 두 탭 */
const other = await newPage()
await go('/')
await go('/', other)
const openRow = async (p) => {
  await p.getByRole('button', { name: /견적서 보내기/ }).first().click()
  await T_('todo-actions', p).waitFor()
}
await openRow(page)
await openRow(other)
await page.getByLabel('할 일 내용 고치기').fill('견적서 보내기 — 수정본으로')
await T_('todo-save').click()
await page.waitForTimeout(500)
const due = other.locator('[role="dialog"] input[type="date"]').first()
await due.fill('2027-01-04')
await T_('todo-save', other).click()
await other.waitForTimeout(600)
const two = (await read(JOURNAL)).find((j) => j.id === 'jr_two')
check('K3 한쪽은 글 · 다른 쪽은 날짜 — 둘 다 남는다', two?.content === '견적서 보내기 — 수정본으로' && two?.dueDate === '2027-01-04', [two?.content, two?.dueDate])
await put(JOURNAL, (await read(JOURNAL)).map((j) => (j.id === 'jr_two' ? { ...j, content: '견적서 보내기', dueDate: T } : j)))
await go('/')
await go('/', other)
await openRow(page)
await openRow(other)
await page.getByLabel('할 일 내용 고치기').fill('견적서 보내기 A')
await T_('todo-save').click()
await page.waitForTimeout(400)
await other.getByLabel('할 일 내용 고치기').fill('견적서 보내기 B')
await T_('todo-save', other).click()
await other.waitForTimeout(500)
check('K3b 글을 둘 다 고쳤으면 덮기 전에 알린다', (await T_('todo-other', other).count()) === 1 && (await read(JOURNAL)).find((j) => j.id === 'jr_two')?.content === '견적서 보내기 A', await flat(other.getByRole('dialog')))
await shot('k3-other', other)
await T_('todo-save', other).click()
await other.waitForTimeout(500)
check('K3c 한 번 더 누르면 내가 적은 글로', (await read(JOURNAL)).find((j) => j.id === 'jr_two')?.content === '견적서 보내기 B')
await other.close()

/* K4 기록표 숫자 */
await put('axmvp.module.marketing.threads', [row('thr_p1', { savedAt: '2026-12-20T00:00:00Z', template: 'A', goal: 'reach', topic: '퇴직금', tag: '', body: '퇴직금, 미리 준비하면 달라집니다', selfComment: '', checks: [], status: 'posted', postedOn: '2026-12-27', stats: { views: null, likes: null, replies: null, reposts: null, shares: null, inquiries: null }, source: 'hand' })])
await go('/marketing/threads')
await T_('thr-tab-records').click()
await T_('thr-records').waitFor()
const stat = (k) => page.locator(`[data-testid$="-stat-${k}"]`).first()
if (!(await stat('views').count())) await T_('thr-rec-list').locator('button, summary').first().click()
await stat('views').fill('1.2만')
await stat('likes').fill('35')
await stat('replies').fill('4')
await stat('replies').blur()
await page.waitForTimeout(600)
const st = () => read('axmvp.module.marketing.threads').then((r) => r[0].data.stats)
const s1 = await st()
check('K4 이어서 적은 숫자가 모두 남는다 · 1.2만 = 12000', s1.views === 12000 && s1.likes === 35 && s1.replies === 4, s1)
await stat('likes').fill('많음')
await stat('likes').blur()
await page.waitForTimeout(300)
check('K4b 못 읽은 숫자는 저장하지 않고 알린다', (await page.locator('[data-testid$="-stat-bad"]').count()) === 1 && (await st()).likes === 35)
await shot('k4-stats')

/* K5 찾기 */
await go('/ops/clients')
await page.getByRole('searchbox').or(page.getByPlaceholder(/찾기|검색/)).first().fill('가온')
await page.waitForTimeout(400)
check('K5 보관한 업체를 찾으면 보관함에 있다고', /보관함에 있어요 — 가온상사/.test(await flat(T_('clients-elsewhere'))), await flat(page.locator('main')))
await shot('k5-archived')
await T_('clients-elsewhere').getByRole('button').click()
await page.waitForTimeout(300)
check('K5b [보관함에서 보기] → 그 업체', /가온상사/.test(await flat(page.locator('main'))) && (await T_('clients-elsewhere').count()) === 0)
await go('/sales/board')
await T_('sales-stage-picker').getByRole('button', { name: /잠재 고객/ }).click()
await page.locator('main').getByRole('searchbox').or(page.locator('main').getByPlaceholder(/찾기|검색/)).first().fill('나루')
await page.waitForTimeout(400)
check('K5c 다른 단계에 있는 업체 — 어느 단계인지', /나루테크/.test(await flat(T_('sales-found-in').first())), await flat(page.locator('main')))
await shot('k5-stage')
if (await T_('sales-found-in').count()) await T_('sales-found-in').first().click()
await page.waitForTimeout(300)
check('K5d 누르면 그 단계의 카드', (await page.locator('main').getByText('나루테크').count()) > 0 && (await T_('sales-found-in').count()) === 0)

/* K6 약속 시각 */
await go('/')
const more = page.locator('main').getByRole('button', { name: /업체 약속 \d+건 더 보기/ })
if (await more.count()) await more.first().click()
await page.waitForTimeout(300)
const line = await page.evaluate(() => {
  const leaf = [...document.querySelectorAll('main *')].find((e) => e.children.length === 0 && /공장 방문/.test(e.textContent ?? ''))
  return (leaf?.closest('li') ?? leaf?.parentElement?.parentElement)?.textContent ?? ''
})
check("K6 '공장 방문 오후 2시 45분' — 아직 시각 전이라 결과를 묻지 않는다", /공장 방문/.test(line) && !/결과 남기기|지남/.test(line), line || (await flat(page.locator('main'))).slice(0, 500))
check('K6b 390 넘침 0', (await over()) <= 0, await over())
check('오류 0', errs.length === 0, errs)

console.log(`\nsecondmonth: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
