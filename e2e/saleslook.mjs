/**
 * qa:saleslook — D-1118 영업 돌아보기 · 안 된 까닭(연습 모드 · 날짜 고정 · 외부 발송 0).
 *
 *   L1 영업 보드에서 이탈로 → '왜 안 됐나요?' → 고르고 적기 → 업체 기록 · 활동 기록 · 두 번 눌러도 한 줄
 *   L2 보류로 → '언제 다시 연락할까요?' 석 달 뒤 → 다음 할 일 · [잘못 옮겼어요] 는 원래 단계로
 *   L3 [돌아보기] → 새로 옴 · 만남 · 제안 · 계약 · 탭 셋 · 까닭 안 적은 곳 [적기] → 숫자가 바뀐다 · 기간 바꾸기
 *   L4 업체 화면 영업 칸 '안 된 까닭' [고치기] · 단계 고르기로 옮겨도 묻는다 · 다시 진행하면 미팅 준비에 '지난번에 멈춘 까닭'
 *   L5 말 — '왜 계약이 안 됐지' 같은 숫자 → [영업 돌아보기 열기] · '○○ 이탈로 옮겨 줘' → [왜인지 적어 두기]
 *   L6 두 번 건너뛰면 저절로 묻지 않는다 · 저장이 안 되면 고른 것 그대로
 *   L8 다시 진행했다가 또 멈춘 곳 · 까닭 지우기 · 이미 다음 약속이 있는 곳
 *   L7 390/1440 넘침 0 · 단추 40px · JS 오류 0
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(c ? 'PASS ' : 'FAIL ', n, c || d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))
}
const at = (d, t = '03:00') => `${d}T${t}:00.000Z`
const lead = (id, name, made, stage, movedAt, over = {}, sales = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1234-5678', representativeName: '김하늘', status: 'waiting', nextAction: '', nextActionDueDate: '', notices: {}, contract: {}, services: {}, documents: {}, fees: [], activity: [],
  createdAt: at(made), updatedAt: at(made),
  sales: { stage, source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, history: [{ at: at(made), from: null, to: 'lead' }, ...(stage === 'lead' ? [] : [{ at: at(movedAt), from: 'lead', to: stage }])], movedAt: at(movedAt), ...sales },
  ...over,
})
const CLIENTS = [
  lead('k_won', '가람정밀', '2026-12-01', 'contracted', '2026-12-15', { status: 'active', contract: { status: 'signed', signedAt: '2026-12-15', kind: 'service' }, fees: [{ id: 'f1', serviceKey: null, kind: 'retainer', label: '착수금', amount: 3_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '2026-12-15', receivedAt: at('2026-12-15'), note: '' }] }),
  lead('k_a', '나래식품', '2026-12-10', 'm1done', '2026-12-14'),
  lead('k_b', '다온기계', '2027-01-04', 'lead', '2027-01-04', {}, { source: '상담 링크' }),
  lead('k_c', '라온산업', '2026-12-20', 'lost', '2026-12-28', {}, { source: '스레드' }),
  lead('k_d', '마루건설', '2026-12-22', 'lost', '2026-12-29'),
  lead('k_e', '바다물류', '2027-01-06', 'm1done', '2027-01-08'),
]
const browser = await chromium.launch()
const errs = []
const open = async (phone) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  await ctx.addInitScript(
    `if (!localStorage.getItem('sl.seeded')) { localStorage.setItem('sl.seeded', '1'); localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 9, tutorialStatus: 'skipped', businessType: 'operator' }))}); localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))}); localStorage.setItem('axmvp.v1.ops_journal_entries', '[]') }`,
  )
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date('2027-01-20T10:00:00+09:00') })
  await page.goto(`${BASE}/sales/board`, { waitUntil: 'networkidle' })
  return page
}
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const flat = async (loc) => ((await loc.innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
const small = (p) => p.locator('[role="dialog"]').last().evaluate((el) => [...el.querySelectorAll('button, a, input')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 39.5 }).map((b) => (b.textContent || b.getAttribute('aria-label') || b.tagName).trim().slice(0, 30)))
const one = (p, id) => p.evaluate((k) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === k), id)
const until = async (fn, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 120)) } return false }
const mover = (p, name) => p.locator(`select[aria-label="${name} 영업 단계"]`).filter({ visible: true }).first()
/** 휴대폰 보드는 단계 하나씩 — 그 업체가 있는 칸을 연다 */
const show = async (p, name, col) => {
  if (await mover(p, name).count()) return
  await p.getByTestId('sales-stage-picker').getByRole('button', { name: col }).click()
  await p.waitForTimeout(250)
}
const look = (p) => p.getByTestId('sales-look')
const nums = async (p) => flat(p.getByTestId('look-steps'))

for (const phone of [true, false]) {
  const t = phone ? '390' : '1440'
  const page = await open(phone)
  const sheet = page.getByTestId('stop-sheet')
  /* L1 이탈 */
  await show(page, '나래식품', /1차 미팅 완료/)
  await mover(page, '나래식품').selectOption('lost')
  await sheet.waitFor({ timeout: 6000 }).catch(() => {})
  check(`L1 ${t} 이탈로 옮기면 '왜 안 됐나요?' — 나만 본다고 · 여덟 가지 · 고르기 전에는 [적어 두기] 꺼짐`, /나래식품 — 왜 안 됐나요\?/.test(await flat(page.locator('[role="dialog"]').last())) && /나만 봐요/.test(await flat(sheet)) && (await page.getByTestId('stop-pick').count()) === 8 && (await page.getByTestId('stop-save').isDisabled()), await flat(sheet))
  await shot(page, `1-stop-${t}`)
  check(`L7 ${t} 까닭 창 — 넘침 0 · 단추 40px`, (await over(page)) <= 0 && (await small(page)).length === 0, [await over(page), await small(page)])
  await page.locator('[data-testid="stop-pick"][data-why="cost"]').click()
  await page.locator('[data-testid="stop-pick"][data-why="other"]').click()
  check(`L1 ${t} 알림 띠가 창의 단추를 덮지 않는다`, await page.evaluate(() => { const b = document.querySelector('[data-testid="stop-save"]'); const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!top && b.contains(top) }))
  await page.getByTestId('stop-save').dblclick()
  await sheet.waitFor({ state: 'detached', timeout: 6000 }).catch(() => {})
  const a = await one(page, 'k_a')
  check(`L1 ${t} 업체 기록에 까닭 둘 · 활동 기록 한 줄(두 번 눌러도) · 단계는 이탈`, a.sales.stage === 'lost' && a.sales.stopWhy?.picks.join() === 'cost,other' && a.activity.filter((x) => x.text === '이탈 까닭 — 비용 부담 · 다른 곳과 함').length === 1, [a.sales, a.activity.slice(0, 3)])
  /* L2 보류 */
  await show(page, '바다물류', /1차 미팅 완료/)
  await mover(page, '바다물류').selectOption('hold')
  await sheet.waitFor({ timeout: 6000 }).catch(() => {})
  check(`L2 ${t} 보류면 '왜 멈췄나요?' + 언제 다시 연락할지`, /왜 멈췄나요\?/.test(await flat(page.locator('[role="dialog"]').last())) && /언제 다시 연락할까요/.test(await flat(sheet)), await flat(sheet))
  await page.getByTestId('stop-undo').click()
  check(`L2 ${t} [잘못 옮겼어요] → 원래 단계로 · 까닭 0`, (await until(async () => (await one(page, 'k_e')).sales.stage === 'm1done')) && !(await one(page, 'k_e')).sales.stopWhy, (await one(page, 'k_e')).sales)
  await show(page, '바다물류', /1차 미팅 완료/)
  await mover(page, '바다물류').selectOption('hold')
  await sheet.waitFor({ timeout: 6000 }).catch(() => {})
  await page.locator('[data-testid="stop-pick"][data-why="later"]').click()
  await sheet.getByRole('button', { name: /석 달 뒤/ }).click()
  await shot(page, `2-hold-${t}`)
  await page.getByTestId('stop-save').click()
  await sheet.waitFor({ state: 'detached', timeout: 6000 }).catch(() => {})
  const e = await one(page, 'k_e')
  check(`L2 ${t} 석 달 뒤 → 그날 할 일로`, e.nextAction === '다시 연락드리기' && e.nextActionDueDate === '2027-04-20' && e.sales.stopWhy.picks.join() === 'later', [e.nextAction, e.nextActionDueDate])
  /* L3 돌아보기 */
  await page.getByTestId('sales-look-open').click()
  await look(page).waitFor()
  await until(async () => (await page.getByTestId('look-steps').count()) === 1)
  check(`L3 ${t} 한 줄 제목 · 네 숫자`, (await flat(page.getByTestId('look-title'))) === '석 달 동안 새로 온 6곳 가운데 1곳이 계약했어요' && (await nums(page)) === '6 새로 옴 3 만남 1 제안 1 계약' && /이야기 중 1곳 · 보류 1곳 · 안 됨 3곳/.test(await flat(look(page))), await flat(look(page)))
  check(`L3 ${t} 처음에는 자세한 목록이 없다`, (await page.getByTestId('look-from').count()) + (await page.getByTestId('look-stop').count()) + (await page.getByTestId('look-why').count()) === 0)
  await shot(page, `3-look-${t}`)
  await page.locator('[data-testid="look-tab"][data-tab="from"]').click()
  check(`L3 ${t} 어디서 왔나 — 소개 4곳 가운데 1곳 계약 · 300만원`, /소개 4곳 가운데 1곳 계약 · 300만원/.test(await flat(page.getByTestId('look-from'))) && /스레드 1곳/.test(await flat(page.getByTestId('look-from'))), await flat(page.getByTestId('look-from')))
  await page.locator('[data-testid="look-tab"][data-tab="stop"]').click()
  check(`L3 ${t} 어디서 멈췄나 — 만나기 전 2곳 · 만난 뒤 2곳`, /만나기 전 2곳/.test(await flat(page.getByTestId('look-stop'))) && /만난 뒤, 제안 전 2곳/.test(await flat(page.getByTestId('look-stop'))), await flat(page.getByTestId('look-stop')))
  await page.locator('[data-testid="look-tab"][data-tab="why"]').click()
  check(`L3 ${t} 왜 안 됐나 — 적은 것 · 안 적은 곳 두 곳`, /비용 부담 1곳/.test(await flat(page.getByTestId('look-why'))) && /까닭을 안 적은 곳 2곳/.test(await flat(page.getByTestId('look-blank'))), await flat(page.getByTestId('look-why')))
  await shot(page, `4-why-${t}`)
  check(`L7 ${t} 돌아보기 창 — 넘침 0 · 단추 40px`, (await over(page)) <= 0 && (await small(page)).length === 0, [await over(page), await small(page)])
  await page.getByTestId('look-why-add').first().click()
  await sheet.waitFor({ timeout: 6000 }).catch(() => {})
  await page.locator('[data-testid="stop-pick"][data-why="cost"]').click()
  await page.getByTestId('stop-save').click()
  await sheet.waitFor({ state: 'detached', timeout: 6000 }).catch(() => {})
  check(`L3 ${t} 그 자리에서 적으면 바로 셈에 들어간다 · 돌아보기 창은 그대로`, await until(async () => /비용 부담 2곳/.test(await flat(page.getByTestId('look-why'))) && /까닭을 안 적은 곳 1곳/.test(await flat(page.getByTestId('look-blank')))), await flat(look(page)))
  await page.getByTestId('look-period').nth(1).click()
  check(`L3 ${t} 기간을 바꾸면 제목도`, /^1년 동안 새로 온 6곳/.test(await flat(page.getByTestId('look-title'))))
  /* L4 업체 화면 */
  await page.goto(`${BASE}/ops/clients/k_a?tab=overview`, { waitUntil: 'networkidle' })
  const line = page.getByTestId('stop-line')
  /** 영업 칸은 접혀 있을 수 있다 */
  const openSales = async () => {
    const card = page.getByTestId('client-sales-card')
    // 개요 탭의 아래쪽은 [더 보기] 안에 있다
    if (!(await card.count())) await page.getByRole('button', { name: '더 보기', exact: true }).first().click().catch(() => {})
    await card.first().waitFor({ timeout: 8000 }).catch(() => {})
    if (!(await page.getByLabel('영업 단계', { exact: true }).isVisible().catch(() => false))) await card.first().getByRole('button').first().click().catch(() => {})
  }
  await openSales()
  await line.first().waitFor({ timeout: 6000 }).catch(() => {})
  check(`L4 ${t} 업체 화면 영업 칸 — 안 된 까닭 · [고치기]`, /안 된 까닭 비용 부담 · 다른 곳과 함 고치기/.test(await flat(line.first())), await flat(line.first()))
  await page.getByTestId('stop-edit').click()
  await sheet.waitFor()
  check(`L4 ${t} 고치기 — 고른 것이 켜져 있다`, (await page.locator('[data-testid="stop-pick"][aria-pressed="true"]').count()) === 2)
  await page.locator('[data-testid="stop-pick"][data-why="other"]').click()
  await page.getByTestId('stop-save').click()
  await sheet.waitFor({ state: 'detached', timeout: 6000 }).catch(() => {})
  check(`L4 ${t} 고친 것이 남는다`, (await until(async () => (await one(page, 'k_a')).sales.stopWhy.picks.join() === 'cost')) && /안 된 까닭 비용 부담 고치기/.test(await flat(line.first())), (await one(page, 'k_a')).sales)
  await shot(page, `5-client-${t}`)
  await page.getByLabel('영업 단계', { exact: true }).selectOption('m2')
  await until(async () => (await one(page, 'k_a')).sales.stage === 'm2')
  await page.goto(`${BASE}/sales/meeting?client=k_a`, { waitUntil: 'networkidle' })
  await line.first().waitFor({ timeout: 6000 }).catch(() => {})
  check(`L4 ${t} 다시 진행하면 미팅 준비에 '지난번에 멈춘 까닭'`, /지난번에 멈춘 까닭 비용 부담$/.test(await flat(line.first())), await flat(line.first()))
  await page.goto(`${BASE}/ops/clients/k_b?tab=overview`, { waitUntil: 'networkidle' })
  await openSales()
  await page.getByLabel('영업 단계', { exact: true }).selectOption('lost')
  await sheet.waitFor({ timeout: 6000 }).catch(() => {})
  check(`L4 ${t} 업체 화면에서 옮겨도 묻는다`, (await sheet.count()) === 1)
  /* L6 저장이 안 되면 고른 것 그대로 */
  await page.locator('[data-testid="stop-pick"][data-why="quiet"]').click()
  await page.evaluate(() => { const real = Storage.prototype.setItem; window.__real = real; Storage.prototype.setItem = function (k, v) { if (k === 'axmvp.v1.operations_clients') throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v) } })
  await page.getByTestId('stop-save').click()
  await page.waitForTimeout(900)
  const keptOpen = (await sheet.count()) === 1 && (await page.locator('[data-testid="stop-pick"][data-why="quiet"]').getAttribute('aria-pressed')) === 'true'
  await page.evaluate(() => { Storage.prototype.setItem = window.__real })
  await page.getByTestId('stop-save').click()
  await sheet.waitFor({ state: 'detached', timeout: 6000 }).catch(() => {})
  check(`L6 ${t} 저장이 안 되면 고른 것 그대로 → 다시 누르면 남는다(한 줄)`, keptOpen && (await until(async () => (await one(page, 'k_b')).sales.stopWhy?.picks.join() === 'quiet')) && (await one(page, 'k_b')).activity.filter((x) => x.text.includes('까닭 —')).length === 1, [keptOpen, (await one(page, 'k_b')).sales])
  /* L5 말 */
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const say = async (q) => {
    const n = await page.getByTestId('cmd-result').count()
    await page.getByTestId('home-ask-input').click()
    await page.getByTestId('home-ask-input').fill(q)
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction((m) => document.querySelectorAll('[data-testid=cmd-result]').length > m, n, { timeout: 8000 }).catch(() => {})
    await page.waitForTimeout(400)
    return page.getByTestId('cmd-result').last()
  }
  const r1 = await say('왜 계약이 안 됐지')
  check(`L5 ${t} '왜 계약이 안 됐지' → 화면과 같은 한 장 · 돌아보기로 가는 길`, /석 달 동안 새로 온 6곳 가운데 1곳이 계약했어요/.test(await flat(r1)) && (await r1.getByText('영업 돌아보기 열기').count()) === 1, await flat(r1))
  await shot(page, `6-say-${t}`)
  const r12 = await say('12월에 왜 계약이 안 됐지')
  const said12 = await flat(r12)
  await r12.getByText('영업 돌아보기 열기').click()
  await look(page).waitFor({ timeout: 8000 }).catch(() => {})
  await until(async () => (await page.getByTestId('look-steps').count()) === 1)
  check(`L5 ${t} 달을 짚어 물으면 그 달로 · 화면도 그 달로 열린다`, /^작년 12월에 새로 온 4곳/.test(await flat(page.getByTestId('look-title'))) && said12.includes(await flat(page.getByTestId('look-title'))) && (await flat(page.getByTestId('look-said'))) === '작년 12월' && !/from=|span=/.test(page.url()), [page.url(), await flat(page.getByTestId('look-said')), await flat(page.getByTestId('look-title')), said12.slice(0, 120)])
  await page.locator('[data-testid="look-tab"][data-tab="stop"]').click()
  await page.getByTestId('look-period').first().click()
  check(`L5 ${t} 다른 기간을 누르면 그 기간으로`, /^석 달 동안/.test(await flat(page.getByTestId('look-title'))) && (await page.getByTestId('look-said').count()) === 0, await flat(page.getByTestId('look-title')))
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await say('왜 안 됐어')
  check(`L5 ${t} '왜 안 됐어' 만으로는 영업 숫자를 내밀지 않는다`, !/새로 온 \d곳/.test(await flat(page.locator('main'))))
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await say('라온산업 보류로 옮겨 줘')
  const r2 = page.getByTestId('home-act')
  await r2.waitFor({ timeout: 6000 }).catch(() => {})
  check(`L5 ${t} 말로 옮기면 [왜인지 적어 두기]`, (await r2.getByText('왜인지 적어 두기').count()) === 1, await flat(r2))
  await r2.getByText('왜인지 적어 두기').click()
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  check(`L5 ${t} 누르면 그 업체의 까닭 창 · 주소 값은 지운다`, (await sheet.count()) === 1 && !page.url().includes('stop='), page.url())
  await page.getByTestId('stop-skip').click()
  await page.goto(`${BASE}/sales/board?look=1`, { waitUntil: 'networkidle' })
  check(`L5 ${t} 돌아보기 주소로 바로`, await until(async () => (await look(page).count()) === 1))
  await page.close()
}
/* L8 다시 진행했다가 또 멈춘 곳 · 까닭 지우기 · 이미 다음 약속이 있는 곳 · 직접 연 창은 건너뛰어도 세지 않는다 */
for (const phone of [true, false]) {
  const t = phone ? '390' : '1440'
  const page = await open(phone)
  const sheet = page.getByTestId('stop-sheet')
  const move = async (name, col, to) => { await show(page, name, col); await mover(page, name).selectOption(to); await sheet.waitFor({ timeout: 6000 }).catch(() => {}) }
  await move('나래식품', /1차 미팅 완료/, 'hold')
  await page.locator('[data-testid="stop-pick"][data-why="later"]').click()
  await page.getByTestId('stop-save').click()
  await sheet.waitFor({ state: 'detached', timeout: 6000 }).catch(() => {})
  await page.clock.fastForward(60_000)
  await show(page, '나래식품', /보류/)
  await mover(page, '나래식품').selectOption('m2')
  await until(async () => (await one(page, 'k_a')).sales.stage === 'm2')
  await page.clock.fastForward(60_000)
  await move('나래식품', /2차 미팅/, 'lost')
  check(`L8 ${t} 또 멈췄을 때 지난번 까닭을 미리 켜 두지 않는다`, (await page.locator('[data-testid="stop-pick"][aria-pressed="true"]').count()) === 0)
  await page.getByTestId('stop-skip').click()
  await sheet.waitFor({ state: 'detached', timeout: 6000 }).catch(() => {})
  await page.getByTestId('sales-look-open').click()
  await until(async () => (await page.getByTestId('look-steps').count()) === 1)
  await page.locator('[data-testid="look-tab"][data-tab="why"]').click()
  check(`L8 ${t} 돌아보기는 이번 까닭만 센다 — 안 적은 곳에`, !/때가 아님 1곳/.test(await flat(page.getByTestId('sales-look'))) && /나래식품/.test(await flat(page.getByTestId('look-blank'))), await flat(page.getByTestId('sales-look')))
  await page.getByTestId('look-why-add').first().click()
  await sheet.waitFor({ timeout: 6000 }).catch(() => {})
  await page.getByTestId('stop-skip').click()
  await page.getByTestId('look-why-add').first().click()
  await sheet.waitFor({ timeout: 6000 }).catch(() => {})
  await page.getByTestId('stop-skip').click()
  await sheet.waitFor({ state: 'detached', timeout: 6000 }).catch(() => {})
  await page.keyboard.press('Escape')
  await page.goto(`${BASE}/sales/board`, { waitUntil: 'networkidle' })
  await move('바다물류', /1차 미팅 완료/, 'hold')
  // 창을 연 사이 다른 창에서 약속을 잡았다
  await page.evaluate(() => { const k = 'axmvp.v1.operations_clients'; const l = JSON.parse(localStorage.getItem(k)); const c = l.find((x) => x.id === 'k_e'); c.nextAction = '공장 방문'; c.nextActionDueDate = '2027-02-02'; localStorage.setItem(k, JSON.stringify(l)) })
  await page.locator('[data-testid="stop-pick"][data-why="later"]').click()
  await sheet.getByRole('button', { name: /석 달 뒤/ }).click()
  await page.getByTestId('stop-save').click()
  await sheet.waitFor({ state: 'detached', timeout: 6000 }).catch(() => {})
  check(`L8 ${t} 다음 약속이 이미 있으면 그대로 두었다고 말한다`, /이미 잡아 둔 다음 약속이 있어 날짜는 그대로/.test(await flat(page.getByTestId('toast-stack'))) && (await one(page, 'k_e')).nextActionDueDate === '2027-02-02', [await flat(page.getByTestId('toast-stack')), (await one(page, 'k_e')).nextActionDueDate])
  await page.goto(`${BASE}/ops/clients/k_e?stop=1`, { waitUntil: 'networkidle' })
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  check(`L8 ${t} 다음 할 일이 있는 곳은 그대로 둔다고 보인다`, (await flat(page.getByTestId('stop-next'))) === '다음 할 일은 그대로 둬요 — 2/2 공장 방문', await flat(page.getByTestId('stop-next')))
  await page.getByTestId('stop-skip').click()
  /* 까닭 지우기 */
  await page.goto(`${BASE}/ops/clients/k_e?stop=1`, { waitUntil: 'networkidle' })
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  await page.locator('[data-testid="stop-pick"][data-why="later"]').click()
  check(`L8 ${t} 적어 둔 것을 모두 끄면 [까닭 지우기]`, /까닭 지우기/.test(await flat(page.getByTestId('stop-save'))) && !(await page.getByTestId('stop-save').isDisabled()), await flat(page.getByTestId('stop-save')))
  await page.getByTestId('stop-save').click()
  check(`L8 ${t} 지우면 기록에서도 사라진다`, await until(async () => !(await one(page, 'k_e')).sales.stopWhy), (await one(page, 'k_e')).sales)
  await page.close()
}
/* L6 두 번 건너뛰면 */
{
  const page = await open(false)
  const sheet = page.getByTestId('stop-sheet')
  for (const name of ['나래식품', '다온기계']) {
    await mover(page, name).selectOption('hold')
    await sheet.waitFor({ timeout: 6000 }).catch(() => {})
    await page.getByTestId('stop-skip').click()
    await page.waitForTimeout(300)
  }
  await mover(page, '바다물류').selectOption('lost')
  await page.waitForTimeout(900)
  check('L6 두 번 건너뛰면 이 탭에서는 저절로 묻지 않는다 · 옮기기는 그대로', (await sheet.count()) === 0 && (await one(page, 'k_e')).sales.stage === 'lost')
  await page.close()
}
check('L7 JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nsaleslook: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
