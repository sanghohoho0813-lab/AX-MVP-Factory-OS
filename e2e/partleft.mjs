/**
 * qa:partleft — 일부만 받은 돈 · 멈춘 계약 · 연락 받는 길(연습 모드 · 외부 발송 0).
 *
 *   PL1 수금 탭 [입금 확인] → [일부만 받았어요] → 받은 만큼만 입금 · 나머지는 받을 돈으로(받을 날 그대로)
 *   PL2 말 — '잔금 50만원만 들어왔어' → 전부 받은 것으로 적지 않고 [500,000원만 …] 한 번 → [되돌리기]
 *   PL3 계약 전으로 되돌리면 알림 한 줄 · 보낼 안내에 돈 재촉 0 → '받지 않기로 했나요?' [네] → 받은 돈은 그대로 · [되돌리기]
 *   PL4 내 정보에 적어 둔 상담 주소 → 짧은 글 뼈대의 '본인 댓글' 에 들어감 · [댓글 복사] · 비운 뒤 [연락 받는 길 넣기]
 *   PL5 390 — 넘침 0 · 단추 40px 이상 · PL6 화면 오류 0
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { openQsMore } from './support/mkOpen.mjs'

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
const TODAY = '2026-12-30'
const NOW = new Date(`${TODAY}T10:00:00+09:00`)
const ago = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
const at = (n) => `${ago(n)}T03:00:00.000Z`
const fee = (id, label, amount, dueDate, over = {}) => ({ id, serviceKey: null, kind: 'deposit', label, amount, agentFee: null, agentName: '', agentPaidAt: null, dueDate, receivedAt: null, note: '', ...over })
const base = (id, name, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: '박한솔', status: 'active', nextAction: '', nextActionDueDate: '',
  contract: { signedAt: ago(30), kind: 'service' }, services: {}, documents: {}, fees: [], activity: [], createdAt: at(60), updatedAt: at(0), ...over,
})
const CLIENTS = [
  base('c_part', '한솔테크', { fees: [fee('f1', '계약금', 1_000_000, ago(1)), fee('f2', '잔금', 2_000_000, ago(3))] }),
  base('c_left', '가람정밀', { representativeName: '정가람', fees: [fee('g1', '계약금', 1_000_000, ago(20), { receivedAt: ago(20) }), fee('g2', '잔금', 3_000_000, ago(4))] }),
]
const ASK = '상담 신청은 여기로 → https://os.example.com/ask/0a1b2c3d4e5f'
const seed = `
  localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
  localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
  localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
`
const browser = await chromium.launch()
const errs = []
const T = (page) => (id) => page.getByTestId(id)
const stored = (page, id) => page.evaluate((x) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((c) => c.id === x), id)
const small = (loc) => loc.locator('button, a').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40).map((e) => `${e.textContent.trim().slice(0, 14)}:${Math.round(e.getBoundingClientRect().height)}`))
const over = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const shot = async (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) })
const undo = (page) => page.getByRole('button', { name: '되돌리기' }).last().click()

const run = async (name, viewport, touch) => {
  const ctx = await browser.newContext({ viewport, ...(touch ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.clock.install({ time: NOW })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seed)
  const t = T(page)

  /* PL1 */
  await page.goto(`${BASE}/ops/clients/c_part?tab=fees`, { waitUntil: 'networkidle' })
  const line = page.locator('[data-testid="fee-line"][data-fee-id="f1"]')
  await line.getByRole('button', { name: '계약금 입금', exact: true }).click()
  await line.getByTestId('fee-part-open').click()
  await line.getByTestId('fee-part-got').fill('300000')
  const say = await line.getByTestId('fee-part-say').innerText()
  await shot(page, `PL1-${name}-form`)
  if (touch) check(`${name} PL5 일부 입금 칸 — 넘침 0 · 단추 40px 이상`, (await over(page)) <= 0 && (await small(line.getByTestId('fee-part'))).length === 0, [await over(page), await small(line.getByTestId('fee-part'))])
  await line.getByTestId('fee-part-save').click()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'c_part').fees.length === 3, null, { timeout: 8000 })
  const a = await stored(page, 'c_part')
  check(`${name} PL1 일부만 받았어요 — 30만 원 입금 · 남은 70만 원은 받을 돈(받을 날 그대로) · 합계 그대로`, /700,000원/.test(say) && a.fees[0].receivedAt === TODAY && a.fees[0].amount === 300_000 && a.fees[1].amount === 700_000 && !a.fees[1].receivedAt && a.fees[1].dueDate === ago(1), { say, f: a.fees })
  await shot(page, `PL1-${name}-after`)

  /* PL2 */
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await t('home-ask-input').fill('한솔테크 잔금 50만원만 들어왔어')
  await t('home-ask-input').press('Enter')
  const card = page.getByTestId('cmd-action').first()
  await card.waitFor({ timeout: 10000 })
  const label = await card.innerText()
  const before = await stored(page, 'c_part')
  await shot(page, `PL2-${name}`)
  await card.click()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'c_part').fees.length === 4, null, { timeout: 8000 })
  const b = await stored(page, 'c_part')
  const got = b.fees.filter((f) => /잔금/.test(f.label))
  check(`${name} PL2 '잔금 50만원만 들어왔어' — 누르기 전엔 그대로 · [500,000원만 …] · 150만 원은 받을 돈`, /500,000원만/.test(label) && before.fees.length === 3 && got.length === 2 && got[0].amount === 500_000 && got[0].receivedAt === TODAY && got[1].amount === 1_500_000 && !got[1].receivedAt, { label, got })
  await undo(page)
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'c_part').fees.length === 3, null, { timeout: 8000 })
  const back = (await stored(page, 'c_part')).fees.find((f) => f.id === 'f2')
  check(`${name} PL2 [되돌리기] → 잔금 한 줄 200만 원 그대로`, back.amount === 2_000_000 && !back.receivedAt && back.label === '잔금', back)

  /* PL3 */
  await page.goto(`${BASE}/ops/clients/c_left`, { waitUntil: 'networkidle' })
  await t('stage-badge').click()
  await t('stage-menu').getByRole('menuitemradio', { name: '계약 전' }).click()
  await page.getByText('남은 받을 돈 3,000,000원').first().waitFor({ timeout: 8000 })
  await shot(page, `PL3-${name}-toast`)
  await page.goto(`${BASE}/?notices=1`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const rows = await page.locator('[data-testid="notice-row"]').allInnerTexts()
  await page.goto(`${BASE}/ops/decide`, { waitUntil: 'networkidle' })
  const row = page.locator('[data-testid="decision"]').filter({ hasText: '받지 않기로 했나요?' })
  await row.first().waitFor({ timeout: 10000 })
  if ((await row.first().getByTestId('decision-yes').count()) === 0) await row.first().getByTestId('decision-toggle').click()
  const q = (await row.first().innerText()).replace(/\s+/g, ' ')
  await shot(page, `PL3-${name}-ask`)
  check(`${name} PL3 계약 전으로 되돌린 곳 — 돈 재촉 안내 0 · 한 번 묻는다(까닭 · 무슨 돈)`, !rows.some((r) => /가람정밀/.test(r)) && /남은 받을 돈 3,000,000원/.test(q) && /계약 전으로 되돌린 곳/.test(q) && /잔금/.test(q), { rows, q })
  if (touch) check(`${name} PL5 확인할 것 — 넘침 0 · 단추 40px 이상`, (await over(page)) <= 0 && (await small(row.first())).filter((x) => !/자세히/.test(x)).length === 0, [await over(page), await small(row.first())])
  await row.first().getByTestId('decision-yes').click()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'c_left').fees.length === 1, null, { timeout: 8000 })
  const c = await stored(page, 'c_left')
  check(`${name} PL3 [네, 빼 주세요] — 받은 계약금은 그대로 · 무엇을 뺐는지 활동 기록`, c.fees[0].id === 'g1' && !!c.fees[0].receivedAt && /받지 않기로 함 · 잔금 3,000,000원/.test(c.activity[0].text), c.activity[0])
  await undo(page)
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((x) => x.id === 'c_left').fees.length === 2, null, { timeout: 8000 })
  check(`${name} PL3 [되돌리기] → 잔금이 돌아오고 다시 묻는다`, (await stored(page, 'c_left')).fees[1].id === 'g2' && (await row.count()) >= 1)

  /* PL4 */
  await page.goto(`${BASE}/me`, { waitUntil: 'networkidle' })
  const openAi = page.getByRole('button', { name: /AI 에게 바라는 것/ }).first()
  await openAi.click()
  const ending = page.getByLabel(/끝인사/).first()
  await ending.waitFor({ timeout: 8000 })
  await ending.fill(ASK)
  await page.getByRole('button', { name: /^저장/ }).last().click()
  await page.waitForTimeout(700)
  await page.goto(`${BASE}/marketing/threads`, { waitUntil: 'networkidle' })
  await t('thr-qs-topic').fill('정책자금 받기 전에 확인할 세 가지')
  if (!(await t('thr-qs-rule').isVisible().catch(() => false))) await openQsMore(page, 'thr')
  await t('thr-qs-rule').click()
  const cm = t('thr-comment')
  await cm.waitFor({ timeout: 8000 })
  check(`${name} PL4 짧은 글 뼈대 → 본인 댓글에 상담 주소(스레드에서 왔다는 표시) · 본문에는 0`, /\/ask\/0a1b2c3d4e5f\?from=threads(&p=[a-z0-9]{7})?$/.test(await cm.inputValue()) && !/ask\//.test(await t('thr-body').inputValue()), await cm.inputValue())
  await t('thr-comment-copy').click()
  check(`${name} PL4 [댓글 복사] = 댓글 칸 글`, (await page.evaluate(() => navigator.clipboard.readText())) === (await cm.inputValue()))
  await cm.fill('')
  await t('thr-comment-route').click()
  check(`${name} PL4 비운 뒤 [연락 받는 길 넣기] → 다시 들어가고 단추는 사라진다`, /\/ask\//.test(await cm.inputValue()) && (await t('thr-comment-route').count()) === 0)
  await cm.scrollIntoViewIfNeeded()
  await shot(page, `PL4-${name}`)
  if (touch) check(`${name} PL5 스레드 글 칸 넘침 0`, (await over(page)) <= 0, await over(page))
  await ctx.close()
}
try {
  await Promise.all([run('390', { width: 390, height: 844 }, true), run('1440', { width: 1440, height: 900 }, false)])
} catch (e) {
  check('끝까지 걸었다', false, String(e))
}
check('PL6 화면 오류 0', errs.length === 0, errs.join(' | '))
await browser.close()
console.log(`qa:partleft — ${pass} PASS · ${fail} FAIL`)
process.exit(fail ? 1 : 0)
