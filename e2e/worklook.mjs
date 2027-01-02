/**
 * qa:worklook — D-1129 무슨 일로 벌었나(연습 모드 · 날짜 고정).
 *
 *   W1 매출 화면 한 줄 → 창 — 최근 1년 · 일마다 많은 차례 · 며칠 걸렸나 · 모르는 돈은 맨 아래 · 눌러서 업체
 *   W2 기간 바꾸기(2026년 · 2027년 · 모두)
 *   W3 이어서 하신 일 — 몇 곳 가운데 몇 곳 · 아직 안 하신 곳 → 업체 화면
 *   W4 말로 '무슨 일로 제일 많이 벌었어' · '작년에 …' 도 같은 숫자 · 같은 기간으로 열림
 *   W5 아무것도 받은 적이 없으면 줄이 없다 · 390/1440 넘침 0 · 단추 40px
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
const browser = await chromium.launch()
const errs = []
const KEY = 'axmvp.v1.operations_clients'
const fee = (id, label, amount, on, more = {}) => ({ id, serviceKey: null, kind: 'deposit', label, amount, agentFee: null, agentName: '', agentPaidAt: null, dueDate: on, receivedAt: on, note: '', ...more })
const svc = (status, from, to) => ({ status, dueDate: '', nextStep: '', note: '', startedAt: `${from}T01:00:00.000Z`, completedAt: to ? `${to}T01:00:00.000Z` : null, waitingSince: null })
const open = async (phone, over) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date('2027-01-06T10:00:00+09:00') })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(([k, o]) => {
    const list = JSON.parse(localStorage.getItem(k))
    const base = { ...list[0], fees: [], services: {}, fundingApplications: [], sales: null, activity: [], contract: { ...list[0].contract, signedAt: '2026-01-10', policies: [], start: undefined } }
    localStorage.setItem(k, JSON.stringify(o.map((x, i) => ({ ...base, id: `w${i}`, companyName: `견본업체${i + 1}`, status: 'active', archivedAt: null, ...x }))))
  }, [KEY, over])
  return page
}
const LIST = [
  { fees: [fee('a1', '벤처인증 계약금', 1_000_000, '2026-03-02'), fee('a2', '벤처인증 잔금', 2_000_000, '2026-05-02'), fee('a3', '자문료 12월분', 300_000, '2026-12-25', { monthly: 'm_abc' })], services: { policyFund: svc('done', '2026-01-10', '2026-02-20'), venture: svc('done', '2026-03-02', '2026-04-21') } },
  { fees: [fee('b1', '정책자금 성공보수', 5_000_000, '2026-09-01')], services: { policyFund: svc('done', '2026-05-01', '2026-08-01'), venture: svc('in_progress', '2026-09-10') } },
  { fees: [fee('c1', '계약금', 900_000, '2026-06-01')], services: { policyFund: svc('done', '2026-06-01', '2026-10-01') } },
  { fees: [fee('d1', '특허 출원 잔금', 700_000, '2025-03-01')], services: { policyFund: svc('done', '2025-01-01', '2025-02-20') } },
]
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = (loc) => loc.evaluate((el) => [...el.querySelectorAll('button, a')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height < 39.5 }).map((b) => `${b.textContent.trim().slice(0, 20)} ${Math.round(b.getBoundingClientRect().height)}`))
const flat = (s) => String(s).replace(/\s+/g, ' ').trim()

for (const phone of [true, false]) {
  const w = phone ? 390 : 1440
  const p = await open(phone, LIST)
  await p.goto(`${BASE}/money`, { waitUntil: 'networkidle' })
  await p.getByTestId('work-look-open').click()
  const sheet = p.getByTestId('work-look')
  await sheet.waitFor()
  await shot(p, `w1-${w}`)
  const rows = (await p.getByTestId('work-row').allInnerTexts()).map(flat)
  check(`W1a 1년 · 많은 차례 · 모르는 돈은 맨 아래(${w})`, /920만원 받았어요 — 3곳/.test(flat(await p.getByTestId('work-title').innerText())) && rows.length === 4 && /^정책자금/.test(rows[0]) && /^벤처인증/.test(rows[1]) && /^자문료/.test(rows[2]) && /^여러 일을 묶은 돈/.test(rows[3]), [await p.getByTestId('work-title').innerText(), rows])
  check(`W1b 며칠 걸렸나(${w})`, /1곳 · 끝낸 4곳은 \d+일 ~ \d+일\(가운데 \d+일\)/.test(rows[0]) && /끝낸 1곳은 50일/.test(rows[1]), rows)
  check(`W1c 한 곳에 몰렸는지 · 때마다 받는 돈(${w})`, /500만원이 견본업체2 한 곳에서/.test(flat(await p.getByTestId('work-top').innerText())) && /30만원이에요/.test(await p.getByTestId('work-regular').innerText()))
  await p.getByTestId('work-row').nth(3).getByRole('button').click()
  check(`W1d 모르는 돈 — 어떻게 하면 나뉘는지(${w})`, /‘무슨 일의 돈’ 을 고르면/.test(await p.getByTestId('work-clients').innerText()) && /견본업체3/.test(await p.getByTestId('work-clients').innerText()))
  check(`W5a 넘침 0 · 단추 40px(${w})`, (await over(p)) <= 0 && (await small(sheet)).length === 0, await small(sheet))
  await p.locator('[data-testid="work-period"][data-key="this"]').click()
  check(`W2a 2027년은 아직(${w})`, /2027년 받은 돈이 없어요/.test(await p.getByTestId('work-empty').innerText()))
  await p.locator('[data-testid="work-period"][data-key="all"]').click()
  check(`W2b 모두(${w})`, /990만원 받았어요 — 4곳/.test(flat(await p.getByTestId('work-title').innerText())), await p.getByTestId('work-title').innerText())
  await p.locator('[data-testid="work-tab"][data-tab="next"]').click()
  const next = flat(await p.getByTestId('next-row').first().innerText())
  check(`W3a 이어서 하신 일(${w})`, /정책자금 · 정부지원금 → 벤처인증 \(혁신성장유형\) 마친 4곳 가운데 2곳이 이어서/.test(next) && (await p.getByTestId('next-row').count()) === 1, next)
  await p.getByTestId('next-open').click()
  const names = flat(await p.getByTestId('next-clients').innerText())
  check(`W3b 아직 안 하신 곳 — 최근에 마친 차례(${w})`, /견본업체3 2026\. 10\. 1\. 마침 견본업체4 2025\. 2\. 20\. 마침/.test(names), names)
  await shot(p, `w3-${w}`)
  await p.getByTestId('next-clients').getByRole('link').first().click()
  await p.waitForURL(/\/ops\/clients\/w2/)
  check(`W3c 누르면 그 업체(${w})`, true)

  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const ask = async (t) => {
    await p.getByTestId('home-ask').getByRole('textbox').first().fill(t)
    await p.getByTestId('home-ask-send').click()
    await p.waitForTimeout(900)
    return flat(await p.getByTestId('home-ask').innerText())
  }
  await p.getByTestId('home-ask').waitFor()
  const a = await ask('무슨 일로 제일 많이 벌었어')
  check(`W4a 말로(${w})`, /최근 1년 동안 정책자금 · 정부지원금으로 가장 많이 받았어요 — 500만원/.test(a), a.slice(-500))
  await shot(p, `w4-${w}`)
  const b = await ask('작년에 무슨 일로 제일 많이 벌었어')
  check(`W4b 기간을 말하면 그 기간(${w})`, /작년.{0,8}정책자금 · 정부지원금으로 가장 많이/.test(b.slice(a.length - 200)) || /2026년.{0,8}정책자금/.test(b), b.slice(-500))
  await p.getByTestId('home-ask').getByRole('link', { name: '무슨 일로 벌었나 열기' }).last().click().catch(async () => p.getByTestId('home-ask').getByRole('button', { name: '무슨 일로 벌었나 열기' }).last().click())
  await p.getByTestId('work-look').waitFor()
  check(`W4c 그 기간으로 열린다(${w})`, (await p.getByTestId('work-look').getAttribute('data-from')) === '2026-01-01' && (await p.getByTestId('work-look').getAttribute('data-to')) === '2026-12-31')
  /* W6 모르는 돈에 일을 고르면 나뉜다 */
  await p.goto(`${BASE}/ops/clients/w2?tab=fees`, { waitUntil: 'networkidle' })
  await p.getByRole('button', { name: '계약금 고치기' }).first().click()
  const pickWork = p.getByTestId('fee-work')
  await pickWork.waitFor()
  await pickWork.scrollIntoViewIfNeeded()
  await shot(p, `w6-${w}`)
  await pickWork.selectOption('policyFund')
  await p.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === 'w2').fees[0].serviceKey === 'policyFund', KEY, { timeout: 6000 }).catch(() => undefined)
  check(`W6a 수금 줄에서 무슨 일의 돈인지 고른다 · 넘침 0(${w})`, (await over(p)) <= 0)
  await p.goto(`${BASE}/money?look=1`, { waitUntil: 'networkidle' })
  await p.getByTestId('work-row').first().waitFor()
  const again = (await p.getByTestId('work-row').allInnerTexts()).map(flat)
  check(`W6b 그러면 그 일로 나뉜다(${w})`, again.length === 3 && /^정책자금.*590만원/.test(again[0]), again)
  check(`W5b 넘침 0 · 단추 40px(${w})`, (await over(p)) <= 0 && (await small(sheet)).length === 0, await small(sheet))
  await p.context().close()
}
{
  const p = await open(true, [{}])
  await p.goto(`${BASE}/money`, { waitUntil: 'networkidle' })
  check('W5c 받은 돈이 없으면 줄이 없다', (await p.getByTestId('work-look-open').count()) === 0)
  await p.goto(`${BASE}/money?look=1`, { waitUntil: 'networkidle' })
  check('W5d 그래도 열면 없다고', /받은 돈이 없어요/.test(await p.getByTestId('work-look').innerText()))
  await p.context().close()
}
check('J JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\n무슨 일로 벌었나: 통과 ${pass} / 실패 ${fail}`)
process.exit(fail ? 1 : 0)
