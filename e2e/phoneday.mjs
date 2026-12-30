/**
 * qa:phoneday — D-1063 휴대폰으로 보내는 하루(연습 모드 · 390 · AI 0 · 외부 발송 0).
 *
 *   H1 오늘 약속은 시각순으로 맨 앞 · 지난 약속이 앞을 가리지 않는다
 *   H2 약속 결과를 적다가 새로 고쳐도 적던 말이 남는다 · 첫 화면에서 뒤로가기를 누르면 앱이 아니라 창만 닫힌다
 *   H3 시각이 지난 오늘 약속은 '확인 안내' 를 보내라고 하지 않는다
 *   H4 '300만 원에 계약하기로 했어' → 기록 판에 계약 이야기 → [계약 완료 창 열기] 에 금액 · 절반
 *   H5 약속 결과 창에 적은 계약 이야기 → 체크 → 저장하면 계약 완료 창
 *   H6 계약 완료 창에서 고치던 금액 — 닫았다 열어도 남는다
 *   H7 서류에서 찾은 값이 지금 값과 다르면 [모두 확인] 에 섞이지 않고 하나씩
 *   H8 몇 시간 지난 대화는 접어 두고 · 하루 마무리에 오늘 계약한 곳 · 들어온 돈
 *   H9 다음 약속이 이미 있으면 그대로라고 말한다 · 넘침 0 · JS 오류 0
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
const T = '2026-12-30'
const errs = []
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
await ctx.clock.install({ time: new Date(`${T}T13:00:00+09:00`) })
await ctx.route('**/api/ai-assist**', (r) => r.fulfill({ status: 500, body: '{}' }))
let page = await ctx.newPage()
const wire = (p) => {
  p.setDefaultTimeout(9000)
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
}
wire(page)
const T_ = (id) => page.getByTestId(id)
const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
const shot = async (name) => {
  if (!SHOTS) return
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const one = async (id) => (await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CLIENTS)).find((c) => c.id === id)
const edit = (id, patch) => page.evaluate(({ k, id, patch }) => { const l = JSON.parse(localStorage.getItem(k)); Object.assign(l.find((c) => c.id === id), patch); localStorage.setItem(k, JSON.stringify(l)) }, { k: CLIENTS, id, patch })
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
}
const ask = async (q) => {
  await T_('home-ask-input').fill(q)
  await T_('home-ask-send').click()
  await page.waitForTimeout(900)
}
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const LEAD = { stage: 'm1sched', source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: '' }

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
await page.evaluate((k) => {
  for (const x of Object.keys(localStorage)) if (x.startsWith('axmvp.home.ask')) localStorage.removeItem(x)
  const l = JSON.parse(localStorage.getItem(k))
  for (const c of l) Object.assign(c, { nextAction: '', nextActionDueDate: '' })
  const set = (id, p) => Object.assign(l.find((x) => x.id === id), p)
  set('cli_wooil', { nextAction: '점검 방문 · 오후 2시', nextActionDueDate: '2026-12-26', representativeName: '정우일', contactPhone: '010-1111-2222' })
  set('cli_seon', { nextAction: '점검 방문 · 오후 2시', nextActionDueDate: '2026-12-27' })
  set('cli_hansol', { nextAction: '중간 점검 방문 · 오후 4시', nextActionDueDate: '2026-12-30' })
  set('cli_mirae', { nextAction: '1차 미팅 · 오전 11시', nextActionDueDate: '2026-12-30', status: 'waiting', representativeName: '이미래', contactPhone: '010-3333-4444', sales: { stage: 'm1sched', source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: '' } })
  localStorage.setItem(k, JSON.stringify(l))
}, CLIENTS)

/* H1 */
await go('/')
const list = page.locator('p', { hasText: '업체 약속' }).locator('xpath=following-sibling::ul').first()
await list.scrollIntoViewIfNeeded()
const rows = (await list.locator('li').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
await shot('today-order')
check('H1 오늘 약속이 시각순으로 맨 앞(오전 11시 → 오후 4시) · 지난 것은 그다음', /오늘.*오전 11시/.test(rows[0] ?? '') && /오늘.*오후 4시/.test(rows[1] ?? '') && /지남/.test(rows[2] ?? ''), rows)
/* H3 */
const notices = async () => {
  if (!(await T_('today-notices-open').count())) return []
  await T_('today-notices-open').click()
  await T_('notice-sheet').waitFor()
  if (await T_('notice-more').count()) await T_('notice-more').click()
  const out = await T_('notice-sheet').locator('[data-testid=notice-row]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-client')}|${e.innerText.replace(/\s+/g, ' ')}`))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  return out
}
const n1 = await notices()
check("H3 오전 11시 약속(지금 오후 1시)은 '약속 확인' 을 보내라고 하지 않는다 · 오후 4시 것은 보낸다", !n1.some((x) => x.startsWith('cli_mirae|') && /오전 11시|약속 확인|미팅/.test(x)) && n1.some((x) => x.startsWith('cli_hansol|') && /방문|약속/.test(x)), n1)

/* H2 — 새 탭으로 첫 화면을 열고(앞 기록 없음) 창 → 뒤로가기 */
await page.close()
page = await ctx.newPage()
wire(page)
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
const openResult = async () => {
  const b = page.locator('[data-testid=today-appt-result][data-client=cli_mirae]')
  await b.scrollIntoViewIfNeeded()
  await b.click()
  await T_('appt-sheet').waitFor()
}
await openResult()
await page.locator('[data-testid=appt-outcome][data-outcome=done]').click()
await T_('appt-memo').fill('대표님이 연구소를 궁금해하심')
await page.waitForTimeout(500)
await page.goBack().catch(() => {})
await page.waitForTimeout(600)
check('H2 앱을 막 연 첫 화면에서도 뒤로가기는 창만 닫는다', page.url().replace(/\/$/, '') === BASE.replace(/\/$/, '') && (await T_('appt-sheet').count()) === 0 && (await T_('home-ask').count()) === 1, page.url())
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(400)
await openResult()
const memo = await T_('appt-memo').inputValue().catch(() => '')
check('H2b 새로 고쳐도 적던 말이 남아 있다', memo === '대표님이 연구소를 궁금해하심', memo)

/* H5 */
await T_('appt-memo').fill('300만 원에 계약하기로 했어요. 계약할 때 절반 마칠 때 절반')
await page.waitForTimeout(500)
const deal = T_('appt-contract')
const dealText = await flat(deal.locator('xpath=ancestor-or-self::label').first())
if (!(await deal.isChecked().catch(() => false))) await deal.click().catch(() => {})
await deal.scrollIntoViewIfNeeded().catch(() => {})
await shot('appt-contract')
await T_('appt-save').click()
await page.waitForTimeout(1500)
const amt = await page.getByLabel(/수금 항목 \d+ 금액/).evaluateAll((els) => els.map((e) => e.value))
await shot('contract-from-appt')
check('H5 약속 결과에 적은 계약 이야기 → 저장하면 계약 완료 창이 그 금액 · 절반으로 열린다', /계약 완료 창 열기/.test(dealText) && page.url().includes('/sales/board') && !page.url().includes('amt=') && amt.join() === '1,500,000,1,500,000', { dealText, url: page.url(), amt })

/* H6 */
await page.getByLabel('수금 항목 1 금액').fill('2,000,000')
await page.waitForTimeout(400)
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
const closed = (await T_('contract-close-save').count()) === 0
await go('/sales/board?close=cli_mirae&amt=3000000&half=1')
await T_('contract-close-save').waitFor()
const again = await page.getByLabel('수금 항목 1 금액').inputValue()
check('H6 고치던 계약 금액은 닫았다 다시 열어도 남는다 · 처음 것으로 돌아갈 수 있다', closed && again === '2,000,000' && (await T_('contract-close-resumed').count()) === 1 && (await T_('contract-close-restart').count()) === 1, { closed, again })
check('H9 영업 보드 넘침 0', (await wide()) <= 0, await wide())

/* H4 */
await edit('cli_mirae', { nextAction: '', nextActionDueDate: '', status: 'waiting', sales: LEAD })
await page.evaluate(() => { for (const x of Object.keys(localStorage)) if (x.startsWith('axmvp.draft.') || x.startsWith('axmvp.home.ask')) localStorage.removeItem(x); for (const x of Object.keys(sessionStorage)) if (x.startsWith('axmvp.draft.')) sessionStorage.removeItem(x) })
await go('/')
await ask('미래바이오랩 500만 원에 계약하기로 했어')
const panel = await flat(T_('home-quick'))
await T_('home-quick').scrollIntoViewIfNeeded().catch(() => {})
await shot('said-contract')
await T_('home-quick').getByRole('button', { name: '기록에 남기기' }).click()
await page.waitForTimeout(900)
await shot('said-contract-done')
const stillLead = (await one('cli_mirae')).sales.stage === 'm1sched'
await T_('home-quick').getByRole('link', { name: /계약 완료 창/ }).or(T_('home-quick').getByRole('button', { name: /계약 완료 창/ })).first().click().catch(() => {})
await page.waitForTimeout(1200)
const amt2 = await page.getByLabel(/수금 항목 \d+ 금액/).evaluateAll((els) => els.map((e) => e.value)).catch(() => [])
check("H4 '500만 원에 계약하기로 했어' → 저절로 계약으로 바꾸지 않고 · 계약 완료 창에 그 금액", /계약/.test(panel) && /500만/.test(panel) && stillLead && amt2.join() === '5,000,000', { panel, stillLead, amt2, url: page.url() })

/* H7 */
await page.evaluate((k) => {
  const l = JSON.parse(localStorage.getItem(k))
  const c = l.find((x) => x.id === 'cli_hansol')
  c.toolResults = [{ id: 'pd1', toolKey: 'cretop', title: '크레탑 분석', verdict: null, verdictLabel: '', summary: '', deadlines: [], createdAt: new Date().toISOString(), publishedUpdateId: null, data: { companyInfo: { companyName: '한솔테크(주)', ceoName: '박대표', address: '서울특별시 강남구 테헤란로 1' }, corePreview: { revenue: { value: 1234, unit: '백만원', eok: 12.34, year: 2025 } } } }]
  localStorage.setItem(k, JSON.stringify(l))
}, CLIENTS)
await go('/ops/clients/cli_hansol?tab=smart')
const inbox = T_('fact-inbox')
await inbox.waitFor()
const was = (await one('cli_hansol')).representativeName
await inbox.scrollIntoViewIfNeeded()
await shot('fact-clash')
await inbox.getByRole('button', { name: /확인/ }).filter({ hasNotText: '나중' }).first().click()
await page.waitForTimeout(900)
const mid = (await one('cli_hansol')).representativeName
const clash = await flat(T_('fact-inbox'))
await T_('fact-take').first().click()
await page.waitForTimeout(700)
check('H7 지금 값과 다른 것은 한 번에 덮지 않고 하나씩 고른다', mid === was && /지금 적힌 값/.test(clash) && (await one('cli_hansol')).representativeName === '박대표', { was, mid, clash: clash.slice(0, 200) })

/* H8 */
await edit('cli_mirae', { status: 'active', contract: { signedAt: T, cashAmount: 5_000_000 }, sales: { ...LEAD, stage: 'contracted' } })
await edit('cli_wooil', { fees: [{ id: 'fp', serviceKey: null, kind: 'deposit', label: '계약금', amount: 2_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: T, note: '' }] })
await page.evaluate(() => localStorage.setItem('axmvp.home.ask.v1', JSON.stringify([{ id: 'old1', at: '2026-12-29T01:00:00.000Z', q: '어제 물은 것', status: 'rule', answer: { headline: '어제 답', items: [] } }])))
await go('/')
const stale = await flat(T_('home-ask-stale'))
const hidden = !(await flat(T_('home-ask'))).includes('어제 답')
await ask('오늘 마무리해 줘')
const wrap = await flat(T_('home-ask'))
await shot('wrap')
check('H8 하루가 지난 대화는 접어 둔다(누르면 나온다)', /지난 대화 1개/.test(stale) && hidden, { stale, hidden })
check('H8b 하루 마무리에 오늘 계약한 곳 · 들어온 돈', /계약 1곳/.test(wrap) && /미래바이오랩/.test(wrap) && /200만|2,000,000/.test(wrap), wrap.slice(0, 700))
check('H9 오늘 화면 넘침 0', (await wide()) <= 0, await wide())

/* H9 다음 약속은 그대로 */
await edit('cli_wooil', { nextAction: '점검 방문 · 오후 2시', nextActionDueDate: '2027-01-08' })
await go('/')
await ask('1월 6일 오후 3시 우일산업 방문 넣어 줘')
if (await T_('home-ask-cmd-save').count()) await T_('home-ask-cmd-save').click()
await page.waitForTimeout(900)
const kept = await flat(T_('home-ask-cmd-kept'))
check('H9b 다음 약속이 이미 있으면 그대로라고 말한다', /다음 약속은 그대로/.test(kept) && (await one('cli_wooil')).nextActionDueDate === '2027-01-08', { kept, d: (await one('cli_wooil')).nextActionDueDate, t: (await flat(T_('home-ask'))).slice(-300) })
check('H9c JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nqa:phoneday — ${pass} 통과 · ${fail} 실패`)
process.exit(fail ? 1 : 0)
