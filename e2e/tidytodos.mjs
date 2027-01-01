/**
 * qa:tidy — D-1086 오래 쓴 분의 '오늘' — 묵은 할 일 · 지난 약속에 오늘 일이 덮이지 않게(연습 모드 · AI 0 · 외부 발송 0).
 *
 *   T1 한 달 넘게 밀린 것은 한 줄 · 그제 밀린 일이 첫 번째 · 제목의 수는 지금 볼 것만
 *   T2 한 창에서 정리 — 처음엔 아무것도 안 고름 · 오래된 것부터 · 고객 반응 확인은 체크가 아니라 [반응 적기]
 *   T3 [끝낸 것으로] → [되돌리기] 그 전 그대로 · [오늘로 옮기기] 도
 *   T4 한 줄만 [열기] → 할 일 창 → 닫아도 정리 창 그대로
 *   T5 말 — '밀린 일 정리해 줘' → [한 번에 정리] · '밀린 거 다 끝낸 걸로 해 줘' 에도 반응 확인은 남는다
 *   T6 업체 약속 — 오늘 것 모두 · 내일 것이 지난 약속에 가리지 않음 · 더 보기
 *   T9 전체 기록 — 한 해치여도 20줄부터 · [더 보기] · 낱말로 찾기 · 한 줄 끝내도 펼친 만큼 그대로 · 매출 · 비용도 앞부분만
 *   T7 둘뿐이면 접지 않는다 · 넘침 0 · 단추 40px · JS 오류 0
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
const T = '2027-01-04'
const day = (n) => new Date(Date.parse(T) + n * 86_400_000).toISOString().slice(0, 10)
const JOURNAL = 'axmvp.v1.ops_journal_entries'
const CLIENTS = 'axmvp.v1.operations_clients'
const IDS = ['cli_hansol', 'cli_mirae', 'cli_wooil', 'cli_seon']
const todo = (id, content, due, extra = {}) => ({ id, workspaceId: null, ownerId: 'local', entryDate: due, entryType: 'follow_up', content, clientId: null, projectId: null, serviceKey: '', dueDate: due, completed: false, completedAt: null, pinned: false, createdAt: `${due}T01:00:00.000Z`, updatedAt: `${due}T01:00:00.000Z`, ...extra })
const seedTodos = (oldN) => [
  ...Array.from({ length: oldN }, (_, i) => todo(`old${i}`, `묵은 일 ${i + 1} — 견적 보내기`, day(-367 + i * 12), { clientId: IDS[i % 4] })),
  todo('reply', '진단서 전달 · 반응 확인 — 정책자금', day(-50), { clientId: 'cli_hansol', serviceKey: 'pitch:follow' }),
  todo('late1', '그제 못 한 전화', day(-2), { clientId: 'cli_wooil' }),
  todo('late2', '어제 못 한 서류 확인', day(-1)),
  todo('now1', '오늘 견적 보내기', T),
]
const errs = []
const browser = await chromium.launch()
for (const w of [390, 1440]) {
  const phone = w < 500
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: phone, isMobile: phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  await ctx.clock.install({ time: new Date(`${T}T09:00:00+09:00`) })
  await ctx.route('**/api/ai-assist**', (r) => r.fulfill({ status: 500, body: '{}' }))
  const page = await ctx.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  const T_ = (id) => page.getByTestId(id)
  const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
  const shot = async (name) => {
    if (!SHOTS) return
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${SHOTS}/${name}-${w}.png` })
  }
  const todos = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), JOURNAL)
  const put = (rows) => page.evaluate(({ k, rows }) => localStorage.setItem(k, JSON.stringify(rows)), { k: JOURNAL, rows })
  const go = async (path) => {
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
  }
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  const P = `[${w}] `

  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate((k) => {
    for (const x of Object.keys(localStorage)) if (x.startsWith('axmvp.home.ask')) localStorage.removeItem(x)
    const l = JSON.parse(localStorage.getItem(k))
    for (const c of l) Object.assign(c, { nextAction: '', nextActionDueDate: '' })
    l.find((c) => c.id === 'cli_hansol').diagnosisGiven = [{ id: 'g1', at: '2026-11-12T01:00:00.000Z', how: 'print', lines: [{ key: 'policyFunding', label: '정책자금', tone: 'good', pick: true }], requests: [] }]
    localStorage.setItem(k, JSON.stringify(l))
  }, CLIENTS)
  await put(seedTodos(12))
  await go('/')

  /* T1 */
  const grid = T_('today-todo-grid').first()
  const line = T_('today-old-todos')
  check(`${P}T1a 밀린 것 첫 줄은 그제 것 · 한 달 넘은 줄은 목록에 없음`, /그제 못 한 전화/.test(await flat(grid.locator('li').first())) && !/묵은 일/.test(await flat(grid)), await flat(grid))
  check(`${P}T1b 한 줄로 '한 달 넘게 밀린 것 13건 · 한 번에 정리'`, /한 달 넘게 밀린 것 13건 한 번에 정리/.test(await flat(line)), await flat(line))
  check(`${P}T1c 제목은 지금 볼 것만 — 오늘 할 일 3건`, /오늘 할 일 3건/.test(await flat(T_('today-hero-line'))), await flat(T_('today-hero-line')))
  await line.scrollIntoViewIfNeeded()
  await shot('tidy-01-today')

  /* T2 */
  await line.click()
  await T_('tidy-sheet').waitFor()
  const rows = T_('tidy-row')
  const on = async () => page.locator('[data-testid="tidy-row"] input:checked').count()
  check(`${P}T2a 오래된 것부터 · 처음엔 아무것도 안 고름 · 단추 둘 다 꺼짐`, /묵은 일 1 — /.test(await flat(rows.first())) && /2026\.1\.2 · 367일 지남/.test(await flat(rows.first())) && (await on()) === 0 && (await T_('tidy-done').isDisabled()) && (await T_('tidy-today').isDisabled()), await flat(rows.first()))
  const reply = page.locator('[data-testid="tidy-row"][data-id="reply"]')
  check(`${P}T2b 고객 반응 확인은 체크가 없고 [반응 적기]`, (await reply.locator('input').count()) === 0 && /반응 적기/.test(await flat(reply)), await flat(reply))
  await shot('tidy-02-sheet')
  const small = await page.locator('[data-testid="tidy-sheet"] button, [data-testid="tidy-sheet"] label, [data-testid="tidy-done"], [data-testid="tidy-today"]').evaluateAll((els) => els.map((e) => [e.textContent?.slice(0, 20), Math.round(e.getBoundingClientRect().height)]).filter((x) => x[1] > 0 && x[1] < 40))
  check(`${P}T2c 누르는 곳 40px 이상 · 옆 넘침 0`, small.length === 0 && (await wide()) <= 0, { small, wide: await wide() })

  /* T3 */
  await T_('tidy-pick-old').click()
  check(`${P}T3a '한 달 넘은 것 12 고르기' — 그 12개만`, (await on()) === 12 && /12개 끝낸 것으로/.test(await flat(T_('tidy-done'))), { on: await on(), t: await flat(T_('tidy-done')) })
  await T_('tidy-done').click()
  await page.waitForTimeout(700)
  let j = await todos()
  check(`${P}T3b 고른 12개만 끝남 · 반응 확인 · 어제 것은 그대로`, j.filter((e) => e.completed).length === 12 && !j.find((e) => e.id === 'reply').completed && !j.find((e) => e.id === 'late1').completed, j.filter((e) => e.completed).map((e) => e.id))
  const undo = page.getByRole('button', { name: '되돌리기' }).first()
  await undo.click()
  await page.waitForTimeout(700)
  j = await todos()
  check(`${P}T3c [되돌리기] — 끝낸 때도 비고 기한도 그대로`, j.every((e) => !e.completed && !e.completedAt) && j.find((e) => e.id === 'old0').dueDate === day(-367), j.filter((e) => e.completed).length)
  await T_('tidy-row').nth(0).locator('input').check()
  await T_('tidy-row').nth(1).locator('input').check()
  await T_('tidy-today').click()
  await page.waitForTimeout(700)
  j = await todos()
  check(`${P}T3d 둘만 오늘로`, j.filter((e) => e.dueDate === T).map((e) => e.id).sort().join() === 'now1,old0,old1', j.filter((e) => e.dueDate === T).map((e) => e.id))
  await undo.click()
  await page.waitForTimeout(700)
  j = await todos()
  check(`${P}T3e [되돌리기] — 처음 기한으로`, j.find((e) => e.id === 'old0').dueDate === day(-367) && j.find((e) => e.id === 'old1').dueDate === day(-355))

  /* T4 */
  await T_('tidy-row').nth(2).getByTestId('tidy-open').click()
  await page.waitForTimeout(500)
  const sheets = await page.getByRole('dialog').count()
  const editing = await page.getByRole('dialog').last().innerText()
  check(`${P}T4a [열기] → 그 할 일 창이 위에`, sheets >= 2 && /완료|내일로/.test(editing), { sheets, t: editing.slice(0, 200) })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  check(`${P}T4b 닫아도 정리 창은 그대로`, (await T_('tidy-sheet').count()) === 1)
  await reply.locator('button').click()
  await page.waitForTimeout(500)
  check(`${P}T4c [반응 적기] → 반응 남기기 창`, /관심 있음/.test(await page.getByRole('dialog').last().innerText()), (await page.getByRole('dialog').last().innerText()).slice(0, 200))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  /* T5 */
  await go('/')
  const ask = async (q) => {
    await T_('home-ask-input').fill(q)
    await T_('home-ask-send').click()
    await page.waitForTimeout(1200)
  }
  await ask('밀린 일 정리해 줘')
  const btn = page.getByRole('link', { name: '한 번에 정리' }).or(page.getByRole('button', { name: '한 번에 정리', exact: true })).first()
  check(`${P}T5a '밀린 일 정리해 줘' → 한 장에 [한 번에 정리]`, await btn.isVisible().catch(() => false), (await page.locator('main').innerText()).slice(0, 500))
  await btn.click()
  await T_('tidy-sheet').waitFor()
  check(`${P}T5b 누르면 그 창 · 주소는 깨끗이`, (await rows.count()) === 15 && !page.url().includes('tidy'), { n: await rows.count(), url: page.url() })
  await page.keyboard.press('Escape')
  await ask('밀린 거 다 끝낸 걸로 해 줘')
  j = await todos()
  check(`${P}T5c '밀린 거 다 끝낸 걸로' 에도 반응 확인은 남는다`, j.filter((e) => e.completed).length === 14 && !j.find((e) => e.id === 'reply').completed && !j.find((e) => e.id === 'now1').completed, j.filter((e) => !e.completed).map((e) => e.id))

  /* T6 */
  await page.evaluate(({ k, days }) => {
    const l = JSON.parse(localStorage.getItem(k))
    const base = l[0]
    const more = days.map((d, i) => ({ ...JSON.parse(JSON.stringify(base)), id: `ap${i}`, companyName: `약속업체${i + 1}`, businessNumber: '', corporateNumber: '', contactPhone: '', fees: [], nextAction: '점검 방문 · 오후 2시', nextActionDueDate: d }))
    localStorage.setItem(k, JSON.stringify([...l, ...more]))
  }, { k: CLIENTS, days: [...Array.from({ length: 11 }, (_, i) => day(-1 - i)), T, day(1), day(1)] })
  await go('/')
  const appts = T_('today-appointments')
  const names = async () => appts.locator('li').evaluateAll((els) => els.map((e) => e.querySelector('a')?.textContent?.trim()))
  const first = await names()
  check(`${P}T6a 오늘 것 맨 앞 · 내일 것도 처음부터 보임`, first[0] === '약속업체12' && first.some((n) => n === '약속업체13' || n === '약속업체14') && first.length === (phone ? 3 : 8), first)
  check(`${P}T6b 머리는 전체 수 · 나머지는 [더 보기]`, /업체 약속 14건/.test(await flat(appts)) && new RegExp(`업체 약속 ${14 - first.length}건 더 보기`).test(await flat(appts)), (await flat(appts)).slice(-80))
  await appts.scrollIntoViewIfNeeded()
  await shot('tidy-03-appts')
  await T_('today-appointments-more').click()
  const allN = await names()
  check(`${P}T6c 펼치면 모두 · 차례 그대로(오늘 → 가까운 지난 것 → 내일)`, allN.length === 14 && allN[0] === '약속업체12' && allN[1] === '약속업체1' && allN[13].startsWith('약속업체1'), allN)

  /* T7 */
  await put([...seedTodos(1), todo('late3', '두 달 전 일', day(-60))].filter((e) => e.id !== 'reply'))
  await go('/')
  check(`${P}T7a 한 달 넘은 것이 둘뿐이면 접지 않는다`, (await T_('today-old-todos').count()) === 0 && (await grid.locator('li').count()) === 4, await grid.locator('li').count())
  check(`${P}T7b 옆 넘침 0`, (await wide()) <= 0, await wide())

  /* T9 */
  const notes = Array.from({ length: 300 }, (_, i) => ({ ...todo(`n${i}`, '', day(-(i % 200)), { completed: i % 9 !== 0, completedAt: i % 9 !== 0 ? `${day(-(i % 200))}T03:00:00.000Z` : null }), content: i === 250 ? '가지급금 정리하고 싶다고 하심' : `기록 ${i}`, entryType: i % 3 ? 'note' : 'follow_up' }))
  await put(notes)
  await go('/journal/all')
  const jr = page.locator('[data-journal-row]')
  const more = T_('journal-more')
  check(`${P}T9a 처음엔 20줄 · '280건 더 보기'`, (await jr.count()) === 20 && /280건 더 보기/.test(await flat(more)), { n: await jr.count(), t: await flat(more) })
  await more.click()
  await page.waitForTimeout(200)
  await page.locator('[data-testid="journal-done"][aria-pressed="false"]').nth(1).click()
  await page.waitForTimeout(700)
  check(`${P}T9b 한 줄 끝내도 펼친 80줄 그대로`, (await jr.count()) === 80, await jr.count())
  await page.getByRole('button', { name: '거르기' }).click()
  await T_('journal-find').fill('가지급금')
  await page.waitForTimeout(300)
  check(`${P}T9c 낱말로 찾기 — 뒤쪽 기록도`, (await jr.count()) === 1 && /가지급금/.test(await flat(jr.first())), await jr.count())
  await shot('tidy-04-find')
  await T_('journal-find').fill('없는낱말')
  await page.waitForTimeout(300)
  check(`${P}T9d 없으면 그렇다고`, (await jr.count()) === 0 && /찾는 낱말이 든 기록이 없습니다/.test(await page.locator('main').innerText()))
  check(`${P}T9e 옆 넘침 0`, (await wide()) <= 0, await wide())
  await page.evaluate(({ k, T }) => {
    const l = JSON.parse(localStorage.getItem(k))
    const c = l.find((x) => x.id === 'cli_hansol')
    c.fees = Array.from({ length: 24 }, (_, i) => ({ id: `mf${i}`, kind: 'etc', label: `받을 돈 ${i + 1}`, amount: 100000, dueDate: `2027-01-${String(1 + i).padStart(2, '0')}`, receivedAt: null, note: '', createdAt: `${T}T00:00:00.000Z`, serviceKey: null }))
    localStorage.setItem(k, JSON.stringify(l))
  }, { k: CLIENTS, T })
  await go('/money')
  const rl = T_('revenue-list').locator('li')
  const before = await rl.count()
  const moreM = await flat(T_('money-more'))
  await T_('money-more').click()
  await page.waitForTimeout(200)
  check(`${P}T9f 매출 줄도 8줄부터 · 누르면 모두`, before === 8 && /건 더 보기/.test(moreM) && (await rl.count()) >= 24 && (await T_('money-more').count()) === 0, { before, moreM, after: await rl.count() })
  await ctx.close()
}
check('T8 화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nqa:tidy ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
