/**
 * qa:staffsteps — D-1108 직원 수가 5 · 10 · 30 · 50명이 될 때 새로 챙길 것(연습 모드 · 날짜 고정).
 *
 *   S1 약속에서 들은 '직원이 6명으로 늘었대요' → 오늘 '보낼 안내' 한 줄(수당 · 연차 · 공휴일) → [보냈어요] → 조용 → 되돌리기
 *   S2 미팅 준비 › 직원 수에 따라 챙길 것 — 곧 넘는 문턱 · 나만 보기 · 할 말 복사 · [이미 챙기고 계세요] → 다시 꺼내지 않는다
 *   S3 말하기 대본에도 · 채용 계획 창 · 안내 문구에 '뽑으시면 직원이 5명이 됩니다'
 *   S4 말로 '직원 10명 되면 뭐 챙겨야 돼' → 표 그대로 한 장
 *   S5 예전부터 12명인 업체에는 안내가 뜨지 않는다 · 390 넘침 0 · 단추 40px · JS 오류 0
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
      Object.assign(h, { contactPhone: '010-2222-3333', businessAddress: '충북 청주시 흥덕구 1', employeeCount: '4명', decided: {} }, more)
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

/* ── S1 ── */
for (const phone of [false, true]) {
  const w = phone ? 390 : 1440
  const page = await open('2027-02-10', phone, { nextAction: '2차 미팅', nextActionDueDate: '2027-02-09', nextActionTime: '14:00' })
  await page.goto(`${BASE}/ops/clients/${ID}?appt=1`, { waitUntil: 'networkidle' })
  await page.locator('[data-testid=appt-outcome][data-outcome=done]').click()
  await page.getByTestId('appt-memo').fill('직원이 6명으로 늘었대요')
  await page.getByTestId('appt-save').click()
  await page.waitForFunction(([k, i]) => /6/.test(JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).employeeCount), [K, ID])
  const r = await rec(page)
  check(`S1a 직원 수를 적으면 앞의 수도 남는다(${w})`, r.factMeta?.employeeCount?.was?.value === '4', r.factMeta?.employeeCount)
  await page.goto(`${BASE}/?notices=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('notice-sheet').waitFor()
  check(`S1a2 만나고 온 날에는 만난 뒤 인사 하나 — 직원 수 안내는 며칠 뒤에(${w})`, (await page.locator(`[data-testid="notice-row"][data-client="${ID}"][data-kind="met"]`).count()) === 1 && (await page.locator('[data-testid="notice-row"][data-kind="staff"]').count()) === 0)
  await page.clock.setSystemTime(new Date('2027-02-13T10:00:00+09:00'))
  await page.goto(`${BASE}/?notices=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('notice-sheet').waitFor()
  const more = page.getByTestId('notice-more')
  if (await more.count()) await more.click().catch(() => {})
  const row = page.locator('[data-testid="notice-row"][data-kind="staff"]')
  check(`S1b 오늘 보낼 안내에 한 줄(${w})`, (await row.count()) === 1, flat(await page.getByTestId('notice-sheet').innerText()).slice(0, 600))
  if (!(await row.getByTestId('notice-text').count())) await row.getByTestId('notice-peek').click()
  const text = await row.getByTestId('notice-text').innerText()
  check(`S1c 글 — 6명 · 수당 · 연차 · 공휴일 · 세는 법 · 공인노무사 · 대신 해 드린다는 말 0(${w})`, /직원이 6명이신 것으로/.test(text) && /50% 이상을 더/.test(text) && /연차 15일/.test(text) && /공휴일/.test(text) && /공인노무사와 확인/.test(text) && !/저희가|벌금|과태료|늘었/.test(text), text)
  check(`S5a 안내 넘침 0(${w})`, (await over(page)) <= 0, await over(page))
  await shot(page, `${w}-01-notice`)
  await row.getByTestId('notice-sent').click()
  await page.waitForFunction(([k, i]) => 'staff:5' in (JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).notices ?? {}), [K, ID])
  await page.waitForTimeout(300)
  check(`S1d [보냈어요] → 조용(${w})`, (await page.locator('[data-testid="notice-row"][data-kind="staff"]').count()) === 0)
  await toast(page, '되돌리기').click()
  await page.waitForFunction(([k, i]) => !('staff:5' in (JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).notices ?? {})), [K, ID])
  check(`S1e 되돌리기(${w})`, true)
  await page.context().close()
}

/* ── S2 미팅 준비 ── */
for (const phone of [false, true]) {
  const w = phone ? 390 : 1440
  const page = await open('2027-02-10', phone, {})
  await page.goto(`${BASE}/sales/meeting?client=${ID}&round=1`, { waitUntil: 'networkidle' })
  const box = page.getByTestId('prep-staff')
  await box.waitFor({ timeout: 20_000 })
  check(`S2a 접힌 한 줄(${w})`, /직원 수에 따라 챙길 것/.test(flat(await box.innerText())) && (await page.getByTestId('prep-staff-line').count()) === 0 || (await page.getByTestId('prep-staff-line').first().isVisible()) === false, flat(await box.innerText()))
  await box.getByText('직원 수에 따라 챙길 것').click()
  await page.getByTestId('prep-staff-line').first().waitFor()
  const t = flat(await box.innerText())
  check(`S2b 한 분만 더 오시면 5명 · 나만 보기(${w})`, /한 분만 더 오시면 직원이 5명이/.test(t) && /나만 보기.*소상공인 기준/.test(t), t)
  check(`S5b 미팅 준비 넘침 0 · 단추 40px(${w})`, (await over(page)) <= 0 && (!phone || (await small(box)).length === 0), [await over(page), await small(box)])
  await box.scrollIntoViewIfNeeded()
  await shot(page, `${w}-02-prep`)
  await page.getByTestId('prep-staff-known').first().click()
  await page.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).decided?.['staff:5']?.a === 'yes', [K, ID])
  await page.waitForTimeout(300)
  check(`S2c [이미 챙기고 계세요] → 다시 꺼내지 않는다(${w})`, (await page.getByTestId('prep-staff-line').count()) === 0)
  await page.context().close()
}

/* ── S3 대본 · 채용 계획 ── */
{
  const plan = { id: 'hp_1', kind: 'youth', count: 1, when: '2027-03', status: 'planned', at: '2027-01-13T03:00:00.000Z', updatedAt: '2027-01-13T03:00:00.000Z' }
  const page = await open('2027-02-10', false, { hirePlans: [plan] })
  await page.goto(`${BASE}/ops/clients/${ID}?tab=smart&talk=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('talk-sheet').waitFor()
  const t = flat(await page.getByTestId('talk-sheet').innerText())
  check('S3a 말하기 대본에도 — 들은 계획대로면', /직원 수에 따라 챙길 것/.test(t) && /3월에 1명을 더 뽑으시면 직원이 5명이 되시는데/.test(t), t.slice(0, 900))
  await page.goto(`${BASE}/ops/clients/${ID}?hire=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('hire-list').waitFor()
  check('S3b 채용 계획 창에 한 줄', /뽑으시면 직원이 5명이 됩니다/.test(flat(await page.getByTestId('hire-staff').innerText())))
  await shot(page, '03-plan')
  await page.getByTestId('hire-letter-open').click()
  check('S3c 보내는 글에도', /뽑으시면 직원이 5명이 됩니다/.test(await page.getByTestId('hire-letter').innerText()))
  await page.context().close()
}

/* ── S4 말로 ── */
{
  const page = await open('2027-02-10', true, {})
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const say = async (t) => {
    const n = await page.getByTestId('cmd-result').count()
    await page.getByTestId('home-ask-input').click()
    await page.getByTestId('home-ask-input').fill(t)
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction((m) => document.querySelectorAll('[data-testid=cmd-result]').length > m, n)
    return flat(await page.getByTestId('cmd-result').last().innerText())
  }
  const a = await say('직원 10명 되면 뭐 챙겨야 돼')
  check('S4a 표 그대로 한 장 · 출처', /취업규칙/.test(a) && /고용노동부에 신고/.test(a) && /근로기준법 제93조/.test(a), a)
  await shot(page, '390-04-say')
  const b = await say('한솔테크 직원 늘면 뭐 챙겨야 돼')
  check('S4b 업체를 짚으면 그 회사 수로', /지금 직원 4명/.test(b) && /연차/.test(b), b)
  check('S5c 말 넘침 0(390)', (await over(page)) <= 0, await over(page))
  await page.context().close()
}

/* ── S5 예전부터 12명 ── */
{
  const page = await open('2027-02-10', false, { employeeCount: '12명' })
  await page.goto(`${BASE}/?notices=1`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  check('S5d 예전부터 12명인 업체에는 안내가 뜨지 않는다', (await page.locator('[data-testid="notice-row"][data-kind="staff"]').count()) === 0)
  await page.context().close()
}

check('JS 오류 0', errs.length === 0, errs)
console.log(`qa:staffsteps — 통과 ${pass} · 실패 ${fail}`)
await browser.close()
process.exit(fail ? 1 : 0)
