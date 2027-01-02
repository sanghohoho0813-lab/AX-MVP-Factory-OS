/**
 * qa:hireplan — D-1107 뽑기 전에 챙기기(연습 모드 · 날짜 고정).
 *
 *   H1 약속 결과에 '청년 2명 3월에 뽑으신대요' → 들은 것에 때 · 사람 수 → 저장하면 채용 계획 한 줄 → 되돌리기
 *   H2 그달 한 달 전부터 오늘 '보낼 안내' 한 줄 — 먼저 신청할 것 · 금액 0 · [보냈어요] → 그 계획은 조용 → 되돌리기
 *   H3 채용 계획 창 — 안내 문구 · 고치기(달 · 날짜) · 안 해요 → 되돌리기 · 계획 더하기
 *   H4 두 주 전 '참여 신청은 하셨나요' · 그달이 지나면 '뽑으셨나요' → 날짜 적기 → 신청 마감(석 달) · [서류 부탁하기] → 요청한 서류 · [신청했어요]
 *   H5 일정 달력 · 1년 일정표에 그달
 *   H6 상황 예시에서 '예' → [언제 · 몇 명 적기] → 그 갈래로 열림
 *   H7 말로 — 채용 계획 있는 업체 · ○○ 채용 계획
 *   H8 390 — 넘침 0 · 단추 40px
 *   H9 저장이 실패하면 적던 것 그대로
 *   H10 말로 '3월에 청년 2명 채용 계획 적어 줘' → 들은 것을 채워 연다 · 지난 날은 계획으로 적지 않는다
 *   H11 '이미 뽑으셨대' → 뽑은 날을 묻는다 · 3명 가운데 1명만 뽑으면 2명은 계획에 남는다
 *   H12 '청년 채용은 보류하신대' → 계획을 바꾸지 않고 안내를 멈춘 뒤 '그대로인가요?' → [그대로예요] 면 안내가 다시(들은 말을 같이 보인다)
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
  if (c) pass++
  else fail++
  console.log(c ? 'PASS ' : 'FAIL ', n, c || d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))
}
const K = 'axmvp.v1.operations_clients'
const ID = 'cli_hansol'
const browser = await chromium.launch()
const errs = []
const open = async (day, phone = false, over = {}) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date(`${day}T10:00:00+09:00`) })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(
    ([k, id, more]) => {
      const list = JSON.parse(localStorage.getItem(k))
      for (const c of list) c.notes_list = []
      const h = list.find((c) => c.id === id)
      Object.assign(h, { contactPhone: '010-2222-3333', businessAddress: '충북 청주시 흥덕구 1', employeeCount: '12명', decided: {} }, more)
      localStorage.setItem(k, JSON.stringify(list))
    },
    [K, ID, over],
  )
  return page
}
const rec = (p) => p.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i), [K, ID])
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const flat = (s) => String(s).replace(/\s+/g, ' ').trim()
const small = (loc) => loc.evaluate((el) => [...el.querySelectorAll('button, a, select, input')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 39.5 }).map((b) => `${(b.textContent || b.getAttribute('data-testid') || b.tagName).trim().slice(0, 20)}:${Math.round(b.getBoundingClientRect().height)}`))
const toast = (p, name) => p.getByRole('button', { name }).last()
const PLAN = (over = {}) => ({ id: 'hp_1', kind: 'youth', count: 2, when: '2027-03', status: 'planned', at: '2027-01-13T03:00:00.000Z', updatedAt: '2027-01-13T03:00:00.000Z', ...over })
const YES = { 'scn.hireYouth': { a: 'yes', at: '2027-01-13T03:00:00.000Z' } }

/* ── H1 약속 결과에서 들은 말 ── */
{
  const page = await open('2027-02-10', false, { nextAction: '2차 미팅', nextActionDueDate: '2027-02-09', nextActionTime: '14:00' })
  await page.goto(`${BASE}/ops/clients/${ID}?appt=1`, { waitUntil: 'networkidle' })
  await page.locator('[data-testid=appt-outcome][data-outcome=done]').click()
  await page.getByTestId('appt-memo').fill('청년 2명 3월에 뽑으신대요. 가지급금은 없다고 하심')
  const heard = flat(await page.getByTestId('appt-heard').locator('..').innerText())
  check('H1a 들은 것에 때 · 사람 수까지', /채용 계획\(3월 · 2명\) 있음/.test(heard), heard)
  await shot(page, '01-heard')
  await page.getByTestId('appt-save').click()
  await page.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).hirePlans?.length === 1, [K, ID])
  const r = await rec(page)
  check('H1b 저장하면 채용 계획 한 줄', r.hirePlans[0].kind === 'youth' && r.hirePlans[0].when === '2027-03' && r.hirePlans[0].count === 2 && r.hirePlans[0].status === 'planned', r.hirePlans)
  await toast(page, '되돌리기').click()
  await page.waitForFunction(([k, i]) => !(JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).hirePlans ?? []).length, [K, ID])
  check('H1c 되돌리면 계획도 사라진다', true)
  await page.context().close()
}

/* ── H2 오늘 보낼 안내 ── */
{
  const page = await open('2027-02-10', false, { hirePlans: [PLAN()], decided: YES })
  await page.goto(`${BASE}/?notices=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('notice-sheet').waitFor()
  const more = page.getByTestId('notice-more')
  if (await more.count()) await more.click().catch(() => {})
  const row = page.locator('[data-testid="notice-row"][data-kind="hire"]')
  check('H2a 오늘 보낼 안내에 한 줄', (await row.count()) === 1, flat(await page.getByTestId('notice-sheet').innerText()))
  if (!(await row.getByTestId('notice-text').count())) await row.getByTestId('notice-peek').click()
  const text = await row.getByTestId('notice-text').innerText()
  check('H2b 글 — 3월 · 2명 · 뽑기 전에 신청 · 금액 0 · 신청해 드린다는 말 0', text.includes('3월에 청년 2명을 새로 뽑으실 계획이라고 하셔서') && text.includes('뽑기 전에 고용24에서 참여 신청을') && !/\d+만\s*원|신청해 드|대행/.test(text), text)
  await shot(page, '02-notice')
  await row.getByTestId('notice-sent').click()
  await page.waitForFunction(([k, i]) => Object.keys(JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).notices ?? {}).some((x) => x.startsWith('hire:hp_1')), [K, ID])
  await page.waitForTimeout(300)
  check('H2c [보냈어요] → 그 계획은 조용', (await page.locator('[data-testid="notice-row"][data-kind="hire"]').count()) === 0)
  await toast(page, '되돌리기').click()
  await page.waitForFunction(([k, i]) => !Object.keys(JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).notices ?? {}).some((x) => x.startsWith('hire:')), [K, ID])
  check('H2d 되돌리면 안 보낸 것으로', true)
  await page.context().close()
}

/* ── H3 창 ── */
for (const phone of [false, true]) {
  const w = phone ? 390 : 1440
  const page = await open('2027-02-10', phone, { hirePlans: [PLAN()], decided: YES })
  await page.goto(`${BASE}/ops/clients/${ID}?hire=1`, { waitUntil: 'networkidle' })
  const list = page.getByTestId('hire-list')
  await list.waitFor()
  const dialog = page.getByRole('dialog')
  check(`H3a 목록 — 3월 · 청년 2명 채용(${w})`, /3월 · 청년 2명 채용/.test(flat(await list.innerText())) && !page.url().includes('hire='), flat(await list.innerText()))
  check(`H8a 목록 넘침 0 · 단추 40px(${w})`, (await over(page)) <= 0 && (!phone || (await small(dialog)).length === 0), [await over(page), await small(dialog)])
  await shot(page, `${w}-03-list`)
  await page.getByTestId('hire-letter-open').click()
  check(`H3b 안내 문구 — 보내는 글 그대로(${w})`, (await page.getByTestId('hire-letter').innerText()).includes('승인받은 뒤 뽑는 것이 원칙'))
  check(`H8b 문구 넘침 0 · 단추 40px(${w})`, (await over(page)) <= 0 && (!phone || (await small(dialog)).length === 0), [await over(page), await small(dialog)])
  await shot(page, `${w}-04-letter`)
  await page.getByTestId('hire-back').click()
  await page.getByTestId('hire-edit').click()
  await shot(page, `${w}-05-form`)
  check(`H8c 적는 칸 넘침 0 · 단추 40px(${w})`, (await over(page)) <= 0 && (!phone || (await small(dialog)).length === 0), [await over(page), await small(dialog)])
  await page.getByTestId('hire-month').selectOption('2027-04')
  await page.getByTestId('hire-count').fill('3')
  await page.getByTestId('hire-save').click()
  await list.waitFor()
  check(`H3c 고치면 4월 · 3명(${w})`, /4월 · 청년 3명 채용/.test(flat(await list.innerText())), flat(await list.innerText()))
  await page.getByTestId('hire-off').click()
  await page.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).hirePlans[0].status === 'off', [K, ID])
  const offRec = await rec(page)
  check(`H3d [안 해요] → 계획 내림 · '계획 있음' 답도 아니요(${w})`, /남은 계획이 없어요/.test(await list.innerText()) && offRec.decided['scn.hireYouth']?.a === 'no', offRec.decided)
  await toast(page, '되돌리기').click()
  await page.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).hirePlans[0].status === 'planned', [K, ID])
  check(`H3e 되돌리기(${w})`, true)
  await page.getByTestId('hire-add').click()
  await page.locator('[data-testid=hire-kind][data-kind=leave]').click()
  await page.getByTestId('hire-by-day').click()
  await page.getByTestId('hire-day').fill('2027-05-03')
  await page.getByTestId('hire-save').click()
  await list.waitFor()
  check(`H3f 계획 더하기 — 날짜까지(${w})`, /5월 3일 · 직원 육아휴직/.test(flat(await list.innerText())), flat(await list.innerText()))
  await page.context().close()
}

/* ── H4 묻고 → 뽑은 날 → 마감 · 서류 · 신청 ── */
{
  const page = await open('2027-02-20', false, { hirePlans: [PLAN()], decided: YES })
  await page.goto(`${BASE}/ops/decide`, { waitUntil: 'networkidle' })
  const find = async () => {
    for (let i = 0; i < 8 && !(await page.locator(`[data-testid=decision][data-client=${ID}]`).filter({ hasText: '청년' }).count()); i += 1) {
      const m = page.getByTestId('decision-more-list')
      if (!(await m.count())) break
      await m.click()
    }
    return page.locator(`[data-testid=decision][data-client=${ID}]`).filter({ hasText: '청년 2명' }).first()
  }
  let d = await find()
  check('H4a 두 주 전부터 참여 신청은 하셨는지', /참여 신청은 하셨나요/.test(flat(await d.innerText().catch(() => ''))), flat(await d.innerText().catch(() => '')))
  await page.context().close()

  const p2 = await open('2027-04-05', false, { hirePlans: [PLAN()], decided: YES })
  await p2.goto(`${BASE}/ops/decide`, { waitUntil: 'networkidle' })
  for (let i = 0; i < 8 && !(await p2.locator(`[data-testid=decision][data-client=${ID}]`).filter({ hasText: '뽑으셨나요' }).count()); i += 1) {
    const m = p2.getByTestId('decision-more-list')
    if (!(await m.count())) break
    await m.click()
  }
  d = p2.locator(`[data-testid=decision][data-client=${ID}]`).filter({ hasText: '뽑으셨나요' }).first()
  check('H4b 그달이 지나면 뽑으셨는지', (await d.count()) === 1)
  if (!(await d.getByTestId('decision-yes').count())) await d.getByTestId('decision-toggle').click()
  await shot(p2, '06-decision')
  await d.getByTestId('decision-yes').click()
  await p2.getByTestId('hire-done-form').waitFor()
  check('H4c 바로 뽑은 날 적는 칸', true)
  await shot(p2, '07-done')
  await p2.getByTestId('hire-done-day').fill('2027-03-15')
  await p2.getByTestId('hire-done-save').click()
  await p2.getByTestId('hire-until').waitFor()
  const until = flat(await p2.getByTestId('hire-until').innerText())
  check('H4d 참여 신청을 언제까지 할 수 있는지', /6\/1[345]까지예요/.test(until), until)
  await shot(p2, '08-after')
  await p2.getByTestId('hire-docs').click()
  const dlg = p2.getByRole('dialog')
  const ask = await dlg.locator('textarea').inputValue()
  check('H4e 서류 부탁 글 — 근로계약서', ask.includes('근로계약서') && ask.includes('3월 15일에 새로 오신 분이 계셔서'), ask)
  await shot(p2, '09-docs')
  await dlg.getByTestId('message-followup').click()
  await p2.waitForFunction(([k, i]) => (JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).docRequests ?? []).some((q) => JSON.stringify(q).includes('근로계약서')), [K, ID])
  check('H4f [보냈어요] → 요청한 서류로 남는다', true)
  await p2.goto(`${BASE}/ops/clients/${ID}?hire=hp_1`, { waitUntil: 'networkidle' })
  await p2.getByTestId('hire-list').waitFor()
  check('H4g 이미 부탁한 서류는 다시 부탁하지 않는다', (await p2.getByTestId('hire-docs').count()) === 0)
  await p2.getByTestId('hire-applied').click()
  await p2.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).hirePlans[0].appliedOn === '2027-04-05', [K, ID])
  check('H4h [신청했어요] → 신청한 날 · 마감 줄 사라짐', (await p2.getByTestId('hire-until').count()) === 0)
  await p2.context().close()
}

/* ── H5 일정 · 1년 일정표 ── */
{
  const page = await open('2027-02-10', false, { hirePlans: [PLAN()], decided: YES })
  await page.goto(`${BASE}/ops/calendar`, { waitUntil: 'networkidle' })
  const cell = page.locator('main button[data-date="2027-03-01"]').first()
  for (let i = 0; i < 4 && !(await cell.count()); i += 1) {
    await page.getByRole('button', { name: /다음 달/ }).first().click({ timeout: 4000 }).catch(() => {})
    await page.waitForTimeout(250)
  }
  await cell.click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(300)
  const body = await page.locator('main').innerText()
  check('H5a 일정에 그달 첫날', /청년 2명 채용 예정/.test(body), flat(body).slice(0, 400))
  await page.goto(`${BASE}/ops/clients/${ID}?tab=smart&year=1`, { waitUntil: 'networkidle' })
  await page.getByText('청년 2명 채용 예정').first().waitFor({ timeout: 15_000 }).catch(() => {})
  check('H5b 1년 일정표에도', (await page.getByText('청년 2명 채용 예정').count()) >= 1)
  await page.context().close()
}

/* ── H6 상황 예시에서 예 → 언제 · 몇 명 ── */
{
  const page = await open('2027-02-10')
  await page.goto(`${BASE}/ops/clients/${ID}?tab=smart`, { waitUntil: 'networkidle' })
  await page.getByTestId('scenario-questions').waitFor({ timeout: 20_000 })
  const q = page.locator('[data-testid=scenario-question][data-q=hireYouth]')
  if (!(await q.count())) await page.getByTestId('scenario-questions-more').click()
  await q.getByTestId('scenario-answer-yes').click()
  await toast(page, '언제 · 몇 명 적기').click()
  await page.getByTestId('hire-form').waitFor()
  check('H6 예 → [언제 · 몇 명 적기] → 청년 채용으로 열린다', (await page.locator('[data-testid=hire-kind][data-kind=youth]').getAttribute('aria-pressed')) === 'true')
  await page.getByTestId('hire-month').selectOption('2027-05')
  await page.getByTestId('hire-save').click()
  await page.getByTestId('hire-list').waitFor()
  check('H6b 답과 계획이 같이 남는다', (await rec(page)).hirePlans.length === 1 && (await rec(page)).decided['scn.hireYouth']?.a === 'yes')
  await page.context().close()
}

/* ── H7 말로 ── */
{
  const page = await open('2027-02-10', true, { hirePlans: [PLAN()], decided: YES })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask-input').click()
  await page.getByTestId('home-ask-input').fill('채용 계획 있는 업체 어디야')
  await page.getByTestId('home-ask-send').click()
  await page.getByTestId('cmd-result').last().waitFor({ timeout: 10_000 })
  const card = flat(await page.getByTestId('cmd-result').last().innerText())
  check('H7a 채용 계획 있는 업체 목록', /한솔테크/.test(card) && /3월 · 청년 2명 채용/.test(card), card)
  await shot(page, '390-10-voice')
  await page.getByTestId('home-ask-input').fill('한솔테크 채용 계획 보여 줘')
  await page.getByTestId('home-ask-send').click()
  await page.getByTestId('hire-list').waitFor({ timeout: 10_000 })
  check('H7b ○○ 채용 계획 → 그 업체 창', true)
  await page.context().close()
}

/* ── H9 저장이 안 될 때 ── */
{
  const page = await open('2027-02-10')
  await page.goto(`${BASE}/ops/clients/${ID}?hire=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('hire-form').waitFor()
  await page.getByTestId('hire-month').selectOption('2027-06')
  await page.getByTestId('hire-count').fill('2')
  await page.evaluate(() => {
    const real = Storage.prototype.setItem
    window.__real = real
    Storage.prototype.setItem = function (k, v) {
      if (k.includes('operations_clients')) throw new DOMException('QuotaExceededError', 'QuotaExceededError')
      return real.call(this, k, v)
    }
  })
  await page.getByTestId('hire-save').click()
  await page.waitForTimeout(600)
  check('H9a 저장이 안 되면 적던 것 그대로 · 창 그대로', (await page.getByTestId('hire-form').count()) === 1 && (await page.getByTestId('hire-month').inputValue()) === '2027-06' && (await page.getByTestId('hire-count').inputValue()) === '2')
  await page.evaluate(() => { Storage.prototype.setItem = window.__real })
  await page.getByTestId('hire-save').click()
  await page.getByTestId('hire-list').waitFor()
  check('H9b 다시 누르면 한 줄만', (await rec(page)).hirePlans.length === 1)
  await page.context().close()
}

/* ── H10 말로 적기 · 지난 날 ── */
{
  const page = await open('2027-02-10', true)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask-input').click()
  await page.getByTestId('home-ask-input').fill('한솔테크 3월에 청년 2명 채용 계획 적어 줘')
  await page.getByTestId('home-ask-send').click()
  await page.getByTestId('hire-form').waitFor({ timeout: 10_000 })
  const kind = await page.locator('[data-testid=hire-kind][data-kind=youth]').getAttribute('aria-pressed')
  check('H10a 말한 때 · 사람 수가 채워진 칸 · 저장은 사람이', kind === 'true' && (await page.getByTestId('hire-month').inputValue()) === '2027-03' && (await page.getByTestId('hire-count').inputValue()) === '2' && !(await rec(page)).hirePlans?.length, [kind, await page.getByTestId('hire-month').inputValue(), await page.getByTestId('hire-count').inputValue()])
  await shot(page, '390-11-say')
  await page.getByTestId('hire-month').selectOption('2027-02')
  await page.getByTestId('hire-by-day').click()
  const day = await page.getByTestId('hire-day').inputValue()
  check('H10b 이번 달을 날짜로 바꿔도 지난 날이 되지 않는다', day >= '2027-02-10', day)
  await page.getByTestId('hire-day').fill('2027-02-03')
  check('H10c 지난 날은 계획으로 적지 않는다', (await page.getByTestId('hire-past').count()) === 1 && (await page.getByTestId('hire-save').isDisabled()))
  await shot(page, '390-12-past')
  await page.getByTestId('hire-day').fill('2027-03-02')
  await page.getByTestId('hire-save').click()
  await page.getByTestId('hire-list').waitFor()
  check('H10d 앞날이면 저장', (await rec(page)).hirePlans[0].when === '2027-03-02')
  check('H10e 주소에 채운 값이 남지 않는다', !/h[kwc]=|hire=/.test(page.url()), page.url())
  await page.context().close()
}

/* ── H11 이미 뽑으셨대 · 일부만 ── */
{
  const page = await open('2027-02-10', true, { hirePlans: [PLAN({ count: 3 })], decided: YES, nextAction: '2차 미팅', nextActionDueDate: '2027-02-09', nextActionTime: '14:00' })
  await page.goto(`${BASE}/ops/clients/${ID}?appt=1`, { waitUntil: 'networkidle' })
  await page.locator('[data-testid=appt-outcome][data-outcome=done]').click()
  await page.getByTestId('appt-memo').fill('지난주에 청년 1명 뽑으셨대')
  const heard = flat(await page.getByTestId('appt-heard').locator('..').innerText())
  check('H11a 들은 것 — 이미 함', /채용 계획 이미 함/.test(heard), heard)
  await page.getByTestId('appt-save').click()
  await page.waitForFunction(([k, i]) => !!JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).hirePlans?.[0]?.toldDoneOn, [K, ID])
  await page.goto(`${BASE}/ops/clients/${ID}?hire=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('hire-list').waitFor()
  check('H11b 계획 줄이 뽑은 날을 묻는다', /이미 하셨다고 들었어요\(2\/10\)/.test(flat(await page.getByTestId('hire-list').innerText())), flat(await page.getByTestId('hire-list').innerText()))
  await shot(page, '390-13-told')
  await page.getByTestId('hire-done').first().click()
  await page.getByTestId('hire-done-day').fill('2027-02-03')
  await page.getByTestId('hire-done-count').fill('1')
  await page.getByTestId('hire-done-save').click()
  await page.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).hirePlans?.length === 2, [K, ID])
  const r = await rec(page)
  check('H11c 1명은 뽑은 것으로 · 2명은 계획에', r.hirePlans.some((p) => p.status === 'done' && p.count === 1 && p.doneOn === '2027-02-03') && r.hirePlans.some((p) => p.status === 'planned' && p.count === 2 && p.when === ''), r.hirePlans)
  await page.waitForTimeout(300)
  await shot(page, '390-14-part')
  check('H11d 넘침 0 · 단추 40px', (await over(page)) <= 0 && (await small(page.getByRole('dialog'))).length === 0, [await over(page), await small(page.getByRole('dialog'))])
  await page.context().close()
}

/* ── H12 달라졌을지 모르는 말 ── */
for (const phone of [false, true]) {
  const w = phone ? 390 : 1440
  const page = await open('2027-02-10', phone, { hirePlans: [PLAN({ said: '3월에 청년 2명 뽑으신대요' })], decided: YES, nextAction: '2차 미팅', nextActionDueDate: '2027-02-09', nextActionTime: '14:00' })
  await page.goto(`${BASE}/ops/clients/${ID}?appt=1`, { waitUntil: 'networkidle' })
  await page.locator('[data-testid=appt-outcome][data-outcome=done]').click()
  await page.getByTestId('appt-memo').fill('자금 사정으로 청년 채용은 보류하신대요')
  const heard = flat(await page.getByTestId('appt-heard').locator('..').innerText())
  check(`H12a 들은 것에 '그대로인지 확인'(${w})`, /그대로인지 확인/.test(heard), heard)
  await page.getByTestId('appt-save').click()
  await page.waitForFunction(([k, i]) => !!JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).hirePlans?.[0]?.recheck, [K, ID])
  const r = await rec(page)
  check(`H12b 계획은 그대로 · 확인할 표시만(${w})`, r.hirePlans.length === 1 && r.hirePlans[0].status === 'planned' && r.hirePlans[0].when === '2027-03' && r.hirePlans[0].recheck.said.includes('보류'), r.hirePlans)
  await page.goto(`${BASE}/?notices=1`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  check(`H12c 확인하기 전에는 보낼 안내에 없다(${w})`, (await page.locator('[data-testid="notice-row"][data-kind="hire"]').count()) === 0)
  await page.goto(`${BASE}/ops/clients/${ID}?hire=hp_1`, { waitUntil: 'networkidle' })
  const list = page.getByTestId('hire-list')
  await list.waitFor()
  check(`H12d 창에서 들은 말을 보이고 묻는다(${w})`, /2\/10에 이렇게 들었어요: “.*보류/.test(flat(await list.innerText())) && (await page.getByTestId('hire-still').count()) === 1 && (await page.getByTestId('hire-letter-open').count()) === 0, flat(await list.innerText()))
  check(`H12e 넘침 0 · 단추 40px(${w})`, (await over(page)) <= 0 && (!phone || (await small(page.getByRole('dialog'))).length === 0), [await over(page), await small(page.getByRole('dialog'))])
  await shot(page, `${w}-15-still`)
  await page.getByTestId('hire-still').click()
  await page.waitForFunction(([k, i]) => !JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).hirePlans?.[0]?.recheck, [K, ID])
  // 만나고 온 사흘은 만난 뒤 인사가 먼저 — 급하지 않은 채용 안내는 그 뒤에
  await page.clock.setSystemTime(new Date('2027-02-13T10:00:00+09:00'))
  await page.goto(`${BASE}/?notices=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('notice-sheet').waitFor()
  const more = page.getByTestId('notice-more')
  if (await more.count()) await more.click().catch(() => {})
  const row = page.locator('[data-testid="notice-row"][data-kind="hire"]')
  check(`H12f [그대로예요] 뒤에는 안내가 다시 뜬다(${w})`, (await row.count()) === 1)
  if (!(await row.getByTestId('notice-text').count())) await row.getByTestId('notice-peek').click()
  const told = flat(await row.innerText())
  check(`H12g 어떤 말을 듣고 만든 안내인지 화면에만(${w})`, /1\/13에 들은 말 — “3월에 청년 2명 뽑으신대요”/.test(told) && !(await row.getByTestId('notice-text').innerText()).includes('들은 말'), told.slice(0, 300))
  await shot(page, `${w}-16-heard`)
  await page.context().close()
}

check('JS 오류 0', errs.length === 0, errs)
console.log(`qa:hireplan — 통과 ${pass} · 실패 ${fail}`)
await browser.close()
process.exit(fail ? 1 : 0)
