/**
 * qa:start — D-1028 계약하면 고객에게 보낼 첫 안내 한 통(연습 모드 · 외부 발송 0).
 *
 *   ST1 계약 완료 창 저장 → 알림 [첫 안내 보기] → 그 업체의 보낼 안내 판 · 맡겨 주신 일 · 비용과 내는 때 · 보내 주실 서류
 *   ST2 받을 계좌를 안 적었으면 글에 계좌 0 · [받을 계좌를 적어 두면 …] → 내 정보 '내 회사' 창 → 저장 → 글에 계좌
 *   ST3 [카톡 문구 복사] = 보이는 글 · [보냈어요] → 빠짐 · 활동 기록 · 서류도 오늘 다시 부탁한 것으로 · [되돌리기]
 *   ST4 다른 업체의 입금 안내에도 계좌 한 줄 · 영업자 수수료 0
 *   ST5 말 — '한솔테크 계약 첫 안내 문구 보여 줘'
 *   ST6 390 — 넘침 0 · 단추 40px 이상 · ST7 화면 오류 0
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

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
const TODAY = '2026-12-29'
const NOW = new Date(`${TODAY}T10:00:00+09:00`)
const ago = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
const at = (n) => `${ago(n)}T03:00:00.000Z`
const BANK = '새봄은행 110-123-456789 (예금주 김상호)'
const base = (id, name, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: '박한솔', status: 'waiting', nextAction: '', nextActionDueDate: '',
  services: {}, documents: {}, fees: [], activity: [], createdAt: at(40), updatedAt: at(0), ...over,
})
const CLIENTS = [
  base('c_new', '한솔테크', {
    sales: {
      stage: 'closing', source: '소개', referrer: '', interests: ['벤처'], concern: '깎아 달라고 함', expectedFee: 3_000_000, movedAt: at(3), history: [{ at: at(20), from: null, to: 'lead' }, { at: at(3), from: 'lead', to: 'closing' }],
      proposal: { packages: ['벤처기업인증 패키지'], feeManwon: 300, status: '계약 예정', at: ago(3) },
    },
    docRequests: [{ id: 'dq1', title: '서류 요청', items: [{ label: '법인등기부등본', where: '' }, { label: '주주명부', where: '' }], sentAt: ago(5), sentAtIso: at(5) }],
  }),
  base('c_due', '가람정밀', { representativeName: '정가람', status: 'active', contract: { signedAt: ago(60), kind: 'service', agentName: '박영업', agentRatePct: 20 }, fees: [{ id: 'f1', kind: 'contract', label: '잔금', amount: 1_000_000, agentFee: 200_000, dueDate: ago(3), receivedAt: null, note: '' }] }),
]
const seed = `
  localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
  localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
  localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
`
const browser = await chromium.launch()
const errs = []
const open = async (viewport, path, touch = false) => {
  const ctx = await browser.newContext({ viewport, ...(touch ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.clock.install({ time: NOW })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seed)
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  return { ctx, page }
}
const stored = (page, id) => page.evaluate((x) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((c) => c.id === x), id)
const small = (loc) => loc.locator('button, a').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40).map((e) => `${e.textContent.trim().slice(0, 14)}:${Math.round(e.getBoundingClientRect().height)}`))
const over = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const startRow = (page) => page.locator('[data-testid="notice-row"][data-kind="start"]')
const textOf = async (row) => {
  if (!(await row.getByTestId('notice-text').count())) await row.getByTestId('notice-peek').click()
  return row.getByTestId('notice-text').innerText()
}

for (const [name, viewport, touch] of [['390', { width: 390, height: 844 }, true], ['1440', { width: 1440, height: 900 }, false]]) {
  const { ctx, page } = await open(viewport, '/sales/board?close=c_new', touch)
  const shot = (n) => (SHOTS ? page.screenshot({ path: join(SHOTS, `start-${n}-${name}.png`) }) : null)
  await page.getByTestId('contract-close').waitFor({ timeout: 10_000 })
  await page.getByTestId('contract-close-save').click()
  const go = page.getByTestId('toast-stack').getByRole('button', { name: '첫 안내 보기' })
  await go.waitFor({ timeout: 8000 }).catch(() => {})
  await shot('toast')
  check(`ST1a ${name} 계약을 저장하면 알림에 [첫 안내 보기]`, (await go.count()) === 1, await page.getByTestId('toast-stack').innerText().catch(() => '없음'))
  await go.click()
  await startRow(page).waitFor({ timeout: 10_000 })
  await page.waitForTimeout(500)
  check(`ST1b ${name} 그 업체 화면의 보낼 안내 판 — 주소 값은 지움`, page.url().includes('/ops/clients/c_new') && !page.url().includes('notices='), page.url())
  const t1 = await textOf(startRow(page))
  check(`ST1c ${name} 맡겨 주신 일 · 비용과 내는 때 · 보내 주실 서류 · 내부 말 0`, t1.includes('박한솔 대표님') && t1.includes('■ 맡겨 주신 일') && /■ 비용[\s\S]*300만원/.test(t1) && t1.includes('■ 보내 주실 서류\n- 법인등기부등본\n- 주주명부') && !/깎아|수수료|undefined|null/.test(t1), t1)
  check(`ST2a ${name} 계좌를 안 적었으면 글에 없다 · 적으러 가는 한 줄`, !t1.includes('계좌') && (await page.getByTestId('notice-bank').count()) === 1, t1)
  await shot('first')
  if (touch) check('ST6a 390 보낼 안내 판 — 넘침 0 · 단추 40px 이상', (await over(page)) <= 0 && (await small(page.getByTestId('notice-sheet'))).length === 0, [await over(page), await small(page.getByTestId('notice-sheet'))])
  await page.getByTestId('notice-bank').click()
  await page.getByTestId('me-sheet').waitFor({ timeout: 10_000 })
  check(`ST2b ${name} 내 정보 › 내 회사 창이 바로 열린다`, (await page.getByTestId('me-sheet').getAttribute('data-group')) === 'company' && !page.url().includes('open='), page.url())
  const bank = page.getByTestId('me-bank')
  check(`ST2b2 ${name} 받을 계좌 칸에 커서`, await bank.evaluate((e) => e === document.activeElement))
  await bank.fill(BANK)
  await shot('bank')
  if (touch) check('ST6b 390 내 회사 창 — 넘침 0', (await over(page)) <= 0)
  await page.getByTestId('me-save').click()
  const back = page.getByTestId('toast-stack').getByRole('button', { name: '보낼 안내 보기' })
  await back.waitFor({ timeout: 8000 }).catch(() => {})
  const said = await page.getByTestId('toast-stack').innerText().catch(() => '')
  check(`ST2b3 ${name} 저장 → 'AI' 이야기 없이 · [보낼 안내 보기]`, said.includes('입금 안내 문구에') && !said.includes('AI') && (await back.count()) === 1, said)
  await back.click()
  await page.getByTestId('notice-sheet').waitFor({ timeout: 10_000 })
  await page.goto(BASE + '/ops/clients/c_new?notices=1', { waitUntil: 'networkidle' })
  await startRow(page).waitFor({ timeout: 10_000 })
  await page.waitForTimeout(500)
  const t2 = await textOf(startRow(page))
  check(`ST2c ${name} 적은 계좌가 글에 · 적으라는 줄은 사라짐`, t2.includes(`■ 입금 계좌\n${BANK}`) && (await page.getByTestId('notice-bank').count()) === 0, t2)
  await shot('withbank')
  await startRow(page).getByTestId('notice-copy').click()
  await page.waitForTimeout(300)
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  check(`ST3a ${name} 복사되는 글 = 보이는 글`, clip.replace(/\r/g, '').trim() === t2.replace(/\r/g, '').trim(), clip)
  await startRow(page).getByTestId('notice-sent').click()
  await startRow(page).waitFor({ state: 'detached', timeout: 8000 })
  const s1 = await stored(page, 'c_new')
  check(`ST3b ${name} [보냈어요] → 빠짐 · 활동 기록 · 서류는 오늘 다시 부탁한 것으로 · 계좌는 업체 기록에 남지 않는다`, Object.keys(s1.notices ?? {}).some((k) => k.startsWith('start:')) && /계약 첫 안내/.test(s1.activity?.[0]?.text ?? '') && s1.docRequests?.[0]?.resentAt === TODAY && !JSON.stringify(s1).includes('110-123'), [s1.notices, s1.activity?.[0]])
  await page.getByTestId('toast-stack').getByRole('button', { name: '되돌리기' }).last().click()
  await page.waitForTimeout(800)
  const s2 = await stored(page, 'c_new')
  check(`ST3c ${name} [되돌리기] → 다시 · 다시 부탁한 날도 비움`, !Object.keys(s2.notices ?? {}).some((k) => k.startsWith('start:')) && !s2.docRequests?.[0]?.resentAt, [s2.notices, s2.docRequests?.[0]])
  await page.goto(BASE + '/?notices=1', { waitUntil: 'networkidle' })
  await page.getByTestId('notice-sheet').waitFor({ timeout: 10_000 })
  await page.waitForTimeout(500)
  const kinds = await page.getByTestId('notice-row').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-kind')}:${e.getAttribute('data-client')}`))
  check(`ST4a ${name} 오늘 보낼 안내 — 새 계약 한 줄(같은 업체의 서류 독촉은 따로 없음) · 밀린 돈`, kinds.join('|') === 'start:c_new|fee:c_due', kinds)
  const t3 = await textOf(page.locator('[data-testid="notice-row"][data-kind="fee"]'))
  check(`ST4b ${name} 입금 안내에도 계좌 한 줄 · 수수료 0`, t3.includes(`입금 계좌: ${BANK}`) && !/수수료|박영업|20만/.test(t3), t3)
  await shot('today')
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  const input = page.getByTestId('home-ask-input')
  if (!(await input.isVisible().catch(() => false))) await page.getByTestId('home-ask').click()
  await input.fill('한솔테크 계약 첫 안내 문구 보여 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForTimeout(1800)
  const a = await page.getByTestId('home-ask').innerText()
  check(`ST5 ${name} 말로도 같은 글`, a.includes('맡겨 주신 일') && a.includes(BANK), a.slice(-500))
  await ctx.close()
}
check('ST7 화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nstart: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
