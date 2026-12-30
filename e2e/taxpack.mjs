/**
 * qa:taxpack — 세무사에게 보낼 자료(D-1046 · 연습 모드 · 외부로 보내지 않음).
 *
 *   TP1 1/5 오늘 '세무 자료 1/25까지' → 창: 지난해 2기가 골라진 채 · 들어온 돈 · 쓴 돈 · 수수료 = 적어 둔 줄의 합 · 확인할 것
 *   TP2 PC [엑셀 내려받기] = 진짜 엑셀(장 다섯 · 금액은 숫자) · [보낼 글 복사] = 합계가 같은 글 · 받기 전에는 '보냈다' 고 적히지 않음
 *   TP3 기간을 바꾸면 숫자도 바뀜 · 4분기에는 3분기 돈 0 · 빈 기간은 통장 내역으로 가는 길
 *   TP4 [보냈어요] → 오늘 칩 사라짐 · 새로 고쳐도 · [되돌리기] → 다시 · [이번엔 안 보내요] → 사라짐
 *   TP5 휴대폰 [보내기] — 파일을 넘기는 창으로(파일 이름 · 글) · 닫으면 보낸 것 아님 · 못 넘기는 기기는 내려받기
 *   TP6 [적기] › '세무사에게 보낼 자료' · 말로 '부가세 신고 자료 뽑아 줘' · 1/26 에는 칩 0 · 390/1440 넘침 0 · 단추 40px · 화면 오류 0
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync } from 'node:fs'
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
const fee = (id, over) => ({ id, serviceKey: null, kind: 'balance', label: '잔금', amount: 1000000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '', ...over })
const base = (id, name, fees) => ({
  id, companyName: name, businessNumber: '123-45-67890', contactName: '', contactPhone: '010-1111-2222', representativeName: '박대표', status: 'active', nextAction: '', nextActionDueDate: '',
  contract: { signedAt: '2026-03-02', kind: 'service' }, services: {}, documents: {}, fees, activity: [], createdAt: '2026-03-02T03:00:00Z', updatedAt: '2026-12-01T03:00:00Z',
})
const CLIENTS = [
  base('t_a', '한솔테크(주)', [
    fee('f1', { label: '계약금', receivedAt: '2026-08-03', invoiceAt: '2026-08-05', invoiceVat: 'excl', agentFee: 100000, agentName: '박영업', agentPaidAt: '2026-08-20' }),
    fee('f2', { label: '잔금', amount: 2000000, receivedAt: '2026-11-20' }),
    fee('f3', { label: '추가금', amount: 700000, dueDate: '2026-12-10' }),
  ]),
  base('t_b', '가람정밀 주식회사 화성 제2공장', [fee('g1', { label: '월 자문료', amount: 300000, receivedAt: '2026-05-10' })]),
]
const EXPENSES = [
  { id: 'e1', date: '2026-07-15', name: '사무실 의자', category: 'office', amount: 150000, currency: 'KRW', payMethod: '', clientId: '', memo: '', createdAt: '', updatedAt: '' },
  { id: 'e2', date: '2026-12-02', name: '택시비', category: 'travel', amount: 12000, currency: 'KRW', payMethod: 'corp_card', clientId: '', memo: '', createdAt: '', updatedAt: '' },
]
const seedOf = (costs) => `
  if (!localStorage.getItem('tax.seeded')) {
    localStorage.setItem('tax.seeded', '1');
    localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
    localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
    localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
    localStorage.setItem('axmvp.module.finance.expenses', ${JSON.stringify(JSON.stringify(costs.map((e) => ({ id: e.id, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', data: e }))))});
  }
`
const browser = await chromium.launch()
const errs = []
const shot = async (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) })
const over = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = (loc) => loc.locator('button, a').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40).map((e) => `${e.textContent.trim().slice(0, 14)}:${Math.round(e.getBoundingClientRect().height)}`))
async function open(width, day, { extra = '', costs = EXPENSES } = {}) {
  const phone = width < 600
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, deviceScaleFactor: 2, acceptDownloads: true, ...(phone ? { isMobile: true, hasTouch: true } : {}) })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => undefined)
  await ctx.addInitScript(seedOf(costs))
  if (extra) await ctx.addInitScript(extra)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.clock.setFixedTime(new Date(`${day}T10:00:00+09:00`))
  return { ctx, page }
}
const rowOf = async (sheet, key) => (await sheet.locator(`[data-row="${key}"]`).innerText()).replace(/\s+/g, ' ')

/* PC ------------------------------------------------------------------ */
{
  const { ctx, page } = await open(1440, '2027-01-05')
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const chip = page.getByTestId('today-tax')
  await chip.waitFor({ timeout: 8000 })
  check("TP1 오늘 '세무 자료 1/25까지'", /세무 자료.*1\/25까지/s.test(await chip.innerText()), await chip.innerText())
  await shot(page, 'tp1-today-1440')
  await chip.click()
  const sheet = page.getByTestId('tax-sheet')
  await sheet.waitFor()
  await page.waitForTimeout(400)
  check('TP1 지난해 2기가 골라진 채', (await sheet.getAttribute('data-term')) === '2026-h2')
  check('TP1 들어온 돈 2건 300만', /2건.*3,000,000|2건.*300만/.test(await rowOf(sheet, 'in')), await rowOf(sheet, 'in'))
  check('TP1 쓴 돈 2건 16만 2천', /2건.*162,000|2건.*16만/.test(await rowOf(sheet, 'cost')), await rowOf(sheet, 'cost'))
  check('TP1 영업자 수수료 1건', /1건.*(100,000|10만)/.test(await rowOf(sheet, 'agent')))
  const keys = await sheet.getByTestId('tax-check').evaluateAll((els) => els.map((e) => e.dataset.check))
  check('TP1 확인할 것 — 계산서 · 못 받은 돈 · 결제 수단 · 수수료 · 내 사업자번호', ['invoice', 'owed', 'pay', 'agent', 'me'].every((k) => keys.includes(k)), keys)
  await shot(page, 'tp1-sheet-1440')
  check('TP1 1440 넘침 0 · 단추 40px', (await over(page)) <= 0 && (await small(sheet)).length === 0, await small(sheet))

  const [dl] = await Promise.all([page.waitForEvent('download'), sheet.getByTestId('tax-download').click()])
  const bytes = readFileSync(await dl.path())
  const raw = bytes.toString('utf8')
  check('TP2 진짜 엑셀 파일 · 이름 영문', dl.suggestedFilename() === 'tax-2026-h2.xlsx' && bytes[0] === 0x50 && bytes[1] === 0x4b, dl.suggestedFilename())
  check('TP2 장 다섯 · 업체 이름 · 금액은 숫자', ['요약', '매출', '비용', '아직 못 받은 돈', '영업자 수수료'].every((n) => raw.includes(`name="${n}"`)) && raw.includes('한솔테크(주)') && raw.includes('<v>2000000</v>'))
  check('TP2 앞 기간 돈은 없다', !raw.includes('가람정밀'))
  await sheet.getByTestId('tax-copy').click()
  await page.waitForTimeout(300)
  const text = await page.evaluate(() => navigator.clipboard.readText())
  check('TP2 보낼 글 — 합계가 화면과 같다 · 내부 안내 0', text.includes('들어온 돈 2건 3,000,000원') && text.includes('쓴 돈 2건 162,000원') && !/챙기기|눌러/.test(text), text)
  check('TP2 내려받기만으로 보냈다고 적히지 않는다', (await sheet.getByTestId('tax-sent-on').count()) === 0)

  await sheet.locator('[data-term="2026-q4"]').click()
  check('TP3 4분기 — 8월 계약금은 빠진다', /1건.*(2,000,000|200만)/.test(await rowOf(sheet, 'in')), await rowOf(sheet, 'in'))
  await sheet.locator('[data-term="2027-h1"]').click()
  check('TP3 빈 기간 — 통장 내역으로 가는 길', (await sheet.getByTestId('tax-empty').count()) === 1 && (await sheet.getByRole('link', { name: '통장 내역 넣기' }).count()) === 1)
  await sheet.locator('[data-term="2026-year"]').click()
  check('TP3 한 해 — 5월 자문료도', /3건/.test(await rowOf(sheet, 'in')), await rowOf(sheet, 'in'))

  await sheet.locator('[data-term="2026-h2"]').click()
  await sheet.getByTestId('tax-sent').click()
  await sheet.getByTestId('tax-sent-on').waitFor()
  check('TP4 보낸 날이 적힌다', /1\/5에 보낸 것으로/.test(await sheet.getByTestId('tax-sent-on').innerText()))
  await page.getByRole('button', { name: '되돌리기' }).click()
  await sheet.getByTestId('tax-sent-on').waitFor({ state: 'detached' })
  await sheet.getByTestId('tax-sent').click()
  await sheet.getByTestId('tax-sent-on').waitFor()
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  check('TP4 보낸 뒤 오늘 칩 0(새로 고쳐도)', (await page.getByTestId('today-tax').count()) === 0)
  await page.goto(`${BASE}/money?tax=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('tax-sent-on').getByRole('button', { name: '지우기' }).click()
  await page.getByTestId('tax-sent-on').waitFor({ state: 'detached' })
  await page.getByTestId('tax-skip').click()
  await page.getByTestId('tax-sheet').waitFor({ state: 'detached' })
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  check("TP4 '이번엔 안 보내요' → 칩 0", (await page.getByTestId('today-tax').count()) === 0)

  await page.goto(`${BASE}/money`, { waitUntil: 'networkidle' })
  await page.getByTestId('money-write').click()
  await page.getByTestId('tax-open').click()
  await page.getByTestId('tax-sheet').waitFor()
  check("TP6 [적기] › '세무사에게 보낼 자료'", true)
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.clock.setFixedTime(new Date('2027-01-05T10:05:00+09:00'))
  await page.getByTestId('home-ask-input').fill('부가세 신고 자료 뽑아 줘')
  await page.getByTestId('home-ask-send').click()
  await page.getByTestId('tax-sheet').waitFor({ timeout: 8000 })
  check("TP6 말로 '부가세 신고 자료 뽑아 줘' → 그 창", new URL(page.url()).pathname === '/money')
  await ctx.close()
}

/* 휴대폰 --------------------------------------------------------------- */
{
  const share = `
    window.__shared = [];
    window.__cancel = true;
    navigator.canShare = (d) => !!(d && d.files && d.files.length);
    navigator.share = async (d) => { if (window.__cancel) throw new DOMException('닫음', 'AbortError'); window.__shared.push({ name: d.files[0].name, type: d.files[0].type, size: d.files[0].size, text: d.text }); };
  `
  const { ctx, page } = await open(390, '2027-01-05', { extra: share, costs: [] })
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.getByTestId('today-tax').first().waitFor({ timeout: 8000 })
  await shot(page, 'tp5-today-390')
  check('TP5 390 오늘 넘침 0', (await over(page)) <= 0)
  await page.getByTestId('today-tax').first().click()
  const sheet = page.getByTestId('tax-sheet')
  await sheet.waitFor()
  await page.waitForTimeout(500)
  await shot(page, 'tp5-sheet-390')
  check('TP5 390 넘침 0 · 단추 40px', (await over(page)) <= 0 && (await small(sheet)).length === 0, await small(sheet))
  check('TP5 쓴 돈이 없으면 통장 내역 넣기를 권한다', (await sheet.locator('[data-check="empty-cost"]').count()) === 1)
  await sheet.getByTestId('tax-share').click()
  await page.waitForTimeout(300)
  check('TP5 넘기는 창을 닫으면 아무 일도 없다', (await page.evaluate(() => window.__shared.length)) === 0 && (await sheet.getByTestId('tax-sent-on').count()) === 0)
  await page.evaluate(() => { window.__cancel = false })
  await sheet.getByTestId('tax-share').click()
  await page.waitForTimeout(300)
  const got = await page.evaluate(() => window.__shared[0])
  check('TP5 파일과 글을 같이 넘긴다', got?.name === 'tax-2026-h2.xlsx' && /spreadsheetml/.test(got.type) && got.size > 2000 && got.text.includes('2026년 2기'), got)
  await shot(page, 'tp5-shared-390')
  await page.evaluate(() => { navigator.canShare = () => false })
  const [dl] = await Promise.all([page.waitForEvent('download'), sheet.getByTestId('tax-share').click()])
  check('TP5 못 넘기는 기기는 내려받기', dl.suggestedFilename() === 'tax-2026-h2.xlsx')
  await ctx.close()

  const late = await open(390, '2027-01-26')
  await late.page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await late.page.waitForTimeout(800)
  check('TP6 1/26 에는 칩 0', (await late.page.getByTestId('today-tax').count()) === 0)
  await late.ctx.close()
}
check('화면 오류 0', errs.length === 0, errs)
console.log(`\ntaxpack: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
