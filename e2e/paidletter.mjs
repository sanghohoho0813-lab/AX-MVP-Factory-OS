/**
 * qa:paid — D-1139 입금 확인 글(연습 모드)
 *   A 업체 수금 탭 [입금 확인] → '지금 할 것' 에 입금 확인 → 글(금액 · 수수료 0) · 복사 · [보냈어요] → 빠짐 · 되돌리기(390/1440)
 *   B 오늘 '보낼 안내' 에도 같은 줄 · 사흘이 지나면 없음 · 매달 받는 돈은 늦었던 것만
 *   C 말로 '○○ 입금 확인 문자 보여 줘'
 *   D 넘침 0 · JS 오류 0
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
  console.log(c ? 'PASS ' : 'FAIL ', n, c || d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700))
}
const K = 'axmvp.v1.operations_clients'
const ID = 'cli_hansol'
const errs = []
const browser = await chromium.launch()
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const rec = (p) => p.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i), [K, ID])
const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${name}.png` }) } }
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const fee = (o) => ({ id: 'f1', serviceKey: null, kind: 'deposit', label: '계약금', amount: 1000000, agentFee: 200000, agentName: '김영업', agentPaidAt: null, dueDate: '2027-01-12', receivedAt: null, note: '', ...o })

async function open({ width = 390, height = 844, day = '2027-01-12', fees, notices = {}, path }) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'], deviceScaleFactor: 2, ...(width < 1000 ? { isMobile: true, hasTouch: true } : {}) })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)))
  await page.clock.install({ time: new Date(`${day}T09:30:00+09:00`) })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(
    ([k, id, fees, notices]) => {
      const l = JSON.parse(localStorage.getItem(k))
      for (const c of l) {
        c.nextAction = ''
        c.nextActionDueDate = ''
        c.notices = {}
        c.docRequests = []
        c.fees = []
        if (c.id !== id) c.archivedAt = '2027-01-01T00:00:00Z'
      }
      const h = l.find((c) => c.id === id)
      h.status = 'active'
      h.fees = fees
      h.notices = notices
      for (const s of Object.values(h.services)) Object.assign(s, { status: s.status === 'in_progress' ? 'in_progress' : s.status === 'done' ? 'not_started' : s.status, completedAt: null })
      localStorage.setItem(k, JSON.stringify(l))
    },
    [K, ID, fees, notices],
  )
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  return page
}

try {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const p = await open({ width: w, height: h, fees: [fee({})], path: `/ops/clients/${ID}?tab=fees` })
    await p.getByRole('button', { name: '계약금 입금', exact: true }).first().click()
    await p.getByRole('button', { name: '네, 입금 완료' }).click()
    await p.waitForFunction(([k, i]) => !!JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).fees[0].receivedAt, [K, ID])
    await p.waitForTimeout(300)
    const now = p.getByTestId('client-now')
    await now.waitFor({ timeout: 5000 }).catch(() => {})
    await shot(p, `a-now-${w}`)
    check(`A1 입금을 확인하면 그 자리 '지금 할 것' 에 보낼 안내(${w})`, (await now.count()) > 0 && /보낼 안내/.test(await now.getAttribute('aria-label')), (await now.count()) ? await now.innerText() : '없음')
    await now.click()
    const list = p.getByTestId('client-now-sheet')
    if ((await now.getAttribute('data-kind')) === 'many') await list.getByText('보낼 안내').first().click()
    const row = p.locator('[data-testid="notice-row"][data-kind="paid"]')
    await row.waitFor({ timeout: 5000 })
    await row.getByTestId('notice-peek').click()
    const text = await row.getByTestId('notice-text').innerText()
    await shot(p, `a-letter-${w}`)
    check(`A2 글 — 오늘 보내 주신 계약금 입금 확인 · 금액 · 수수료 · 영업자 0(${w})`, text.includes('오늘 보내 주신 계약금 입금 확인했습니다') && !/만원|원 |김영업|수수료/.test(text), text)
    check(`A3 제목에는 금액 · 오늘(${w})`, /계약금 100만원 · 오늘 들어옴/.test(flat(await row.innerText())), flat(await row.innerText()))
    await row.getByTestId('notice-copy').click()
    await p.waitForTimeout(200)
    check(`A4 복사한 글 = 보이는 글(${w})`, (await p.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '') === text.replace(/\r/g, ''))
    check(`A5 넘침 0(${w})`, (await wide(p)) <= 0, await wide(p))
    await row.getByTestId('notice-sent').click()
    await p.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).notices['paid:f1'] === '2027-01-12', [K, ID])
    check(`A6 [보냈어요] → 빠지고 활동 기록 한 줄(${w})`, (await row.count()) === 0 && /안내 보냄 — 계약금 100만원/.test((await rec(p)).activity[0].text), (await rec(p)).activity[0].text)
    await p.getByRole('button', { name: '되돌리기', exact: true }).first().click()
    await p.waitForFunction(([k, i]) => !JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).notices?.['paid:f1'], [K, ID])
    check(`A7 되돌리면 보낸 표시가 지워진다(${w})`, true)
    await p.context().close()
  }

  /* B */
  {
    const p = await open({ fees: [fee({ receivedAt: '2027-01-11' })], path: '/' })
    await p.getByTestId('today-notices-open').waitFor({ timeout: 8000 }).catch(() => {})
    await p.getByTestId('today-notices-open').click()
    const row = p.locator('[data-testid="notice-row"][data-kind="paid"]')
    await row.waitFor({ timeout: 5000 })
    await shot(p, 'b-today-390')
    check("B1 오늘 '보낼 안내' 에도 — 작은 머리 글 '입금 확인' · 어제", /입금 확인/.test(flat(await row.innerText())) && /어제 들어옴/.test(flat(await row.innerText())), flat(await row.innerText()))
    await p.context().close()
    const q = await open({ fees: [fee({ receivedAt: '2027-01-06' })], path: '/' })
    await q.waitForTimeout(500)
    check('B2 사흘이 지나면 없다', (await q.getByTestId('today-notices-open').count()) === 0)
    await q.context().close()
    const m = (o) => fee({ kind: 'success', label: '자문료 1월분', monthly: 'm_a', amount: 330000, dueDate: '2027-01-05', receivedAt: '2027-01-12', agentFee: null, agentName: '', ...o })
    const r = await open({ fees: [m({})], path: '/' })
    await r.waitForTimeout(500)
    check('B3 매달 받는 돈은 달마다 알리지 않는다', (await r.getByTestId('today-notices-open').count()) === 0)
    await r.context().close()
    const s = await open({ fees: [m({})], notices: { 'fee:f1': '2027-01-09' }, path: '/' })
    await s.getByTestId('today-notices-open').waitFor({ timeout: 8000 }).catch(() => {})
    check('B4 늦어서 안내를 보냈던 돈이면 답한다', (await s.getByTestId('today-notices-open').count()) === 1)
    await s.context().close()
  }

  /* C */
  {
    const p = await open({ fees: [fee({ receivedAt: '2027-01-12' })], path: `/?ask=${encodeURIComponent('한솔테크 입금 확인 문자 보여 줘')}` })
    const said = p.getByText('오늘 보내 주신 계약금 입금 확인했습니다').first()
    await said.waitFor({ timeout: 10000 }).catch(() => {})
    await shot(p, 'c-say-390')
    check('C1 말로도 같은 글', (await said.count()) > 0)
    await p.context().close()
  }
  check('D JS 오류 0', errs.length === 0, errs)
} catch (e) {
  check('도는 중 멈춤 없음', false, String(e.stack ?? e).slice(0, 900))
}
await browser.close()
console.log(`\n입금 확인 글 화면 ${pass} passed · ${fail} failed`)
process.exit(fail ? 1 : 0)
