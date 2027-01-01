/**
 * qa:agm — D-1109 정기 주주총회 준비(연습 모드 · 날짜 고정 · 외부 발송 0).
 *
 *   A1 2/10 오늘 '주주총회 준비 안내 n분' — 주식회사만(개인 · 유한회사 0) → 창: 왜 이 고객인지 · 그 회사 임원 임기 · 정하실 것 · 나만 보기는 글 밖에
 *   A2 [복사] = 보이는 글 · [보냈어요] → 결산한 해로 적힘 → [되돌리기] → [이번엔 안 보내기]
 *   A3 1년 일정표의 총회 줄 [열기] → 그 업체 글만 · 말로 '주주총회 준비할 고객 누구야' → 창 · '한솔테크 임원 임기 언제 끝나' → 한 장
 *   A4 미팅 준비 › 3월 주주총회에서 정하실 것 · 말하기 대본에도
 *   A5 총회가 지난 뒤 4/5 오늘 '보낼 안내' — 등기를 마치셨는지 한 통 → [보냈어요] → 조용
 *   A6 감사 임기 — 업체 일정에 3월 31일로(취임일 + 3년인 5월 10일이 아니다)
 *   A7 390/1440 넘침 0 · 단추 40px · JS 오류 0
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
const at = (d) => `${d}T03:00:00.000Z`
const client = (id, name, who, phone, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: phone, representativeName: who, status: 'active', nextAction: '', nextActionDueDate: '', notices: { 'greet:2027-year': '2027-01-04', 'greet:2027-law': '2027-01-10', 'greet:2027-seol': '2027-02-05' },
  contract: { status: 'signed', signedAt: '2026-06-02', kind: 'service' }, sales: { stage: 'contracted' }, services: {}, documents: {}, fees: [], activity: [], createdAt: at('2026-06-02'), updatedAt: at('2027-01-20'), industry: '제조업 / 금속가공', businessAddress: '충북 청주시 흥덕구 1', ...over,
})
const field = (label, value, group = 'company') => ({ id: `f_${label}`, group, label, value })
const CLIENTS = [
  client('c_a', '주식회사 한솔테크', '김한솔', '010-1111-2222', { businessType: 'corporation', corporateRegistrationNumber: '110111-1234567', customFields: [field('임원 임기', '대표이사 김한솔 2024-03-10 중임 · 3년이면 2027-03-10 만료 / 감사 이감사 2024-05-10 취임 · 3년이면 2027-05-10 만료', 'people'), field('자본금', '1억원'), field('결산월', '12월'), field('결산 2026년', '매출액 10억원 · 미처분이익잉여금 5억원')] }),
  client('c_b', '나래식당', '이나래', '010-3333-4444', { businessType: 'individual', businessNumber: '123-45-67890', industry: '음식점업 · 한식' }),
  client('c_c', '유한회사 가람', '박가람', '010-5555-6666', { businessType: 'corporation', corporateRegistrationNumber: '110114-7654321' }),
]
const browser = await chromium.launch()
const errs = []
const open = async (day, phone = false, clients = CLIENTS) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx.addInitScript(`if (!localStorage.getItem('agm.seeded')) { localStorage.setItem('agm.seeded', '1'); localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))}); localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(clients))}); localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' })); }`)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date(`${day}T10:00:00+09:00`) })
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  return page
}
const rec = (p, id) => p.evaluate((i) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === i), id)
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const flat = (s) => String(s).replace(/\s+/g, ' ').trim()
const small = (loc) => loc.evaluate((el) => [...el.querySelectorAll('button, a')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 39.5 }).map((b) => `${(b.textContent || '').trim().slice(0, 16)} ${Math.round(b.getBoundingClientRect().height)}`))
const until = async (fn, ms = 8000) => {
  const end = Date.now() + ms
  for (;;) {
    if (await fn()) return true
    if (Date.now() > end) return false
    await new Promise((r) => setTimeout(r, 80))
  }
}
const dialog = (p) => p.locator('[role=dialog]').filter({ has: p.getByTestId('greet-sheet') })

/* ── A1 · A2 ── */
for (const phone of [true, false]) {
  const w = phone ? 390 : 1440
  const page = await open('2027-02-10', phone)
  const chip = page.getByTestId('today-greet').first()
  await chip.waitFor({ timeout: 15_000 })
  check(`A1 오늘 칩 '주주총회 준비 안내 1분' — 주식회사만(${w})`, /주주총회 준비 안내\s*1분/.test(flat(await chip.innerText())), await chip.innerText())
  await shot(page, `${w}-01-today`)
  await chip.click()
  await page.getByTestId('greet-sheet').waitFor()
  const row = page.locator('[data-testid=greet-row]')
  check(`A1b 왜 이 고객인지(${w})`, (await row.count()) === 1 && /한솔테크/.test(await row.innerText()) && /임원 임기 2명 · 3월 총회/.test(flat(await row.innerText())), await row.allInnerTexts())
  check(`A7 목록 넘침 0 · 단추(${w})`, (await over(page)) <= 0 && (!phone || (await small(dialog(page))).length === 0), phone ? await small(dialog(page)) : '')
  await shot(page, `${w}-02-list`)
  await page.getByTestId('greet-start').click()
  const text = await page.getByTestId('greet-text').inputValue()
  check(`A1c 그 회사 임원 임기 · 정하실 것 · 알리는 날(${w})`, /대표이사 김한솔님 임기가 2027년 3월 10일에 끝납니다/.test(text) && /감사 이감사님 임기가 이번 총회로 끝납니다/.test(text) && /임원 보수/.test(text) && /배당/.test(text) && /임원 퇴직금/.test(text) && /10일 전까지/.test(text) && /2주 안에 등기/.test(text), text)
  check(`A1d 글에 금액 · 내부 이야기 · 해 드린다는 말 0(${w})`, !/억|만원|잉여금|절세|저희가|과태료/.test(text.replace('자본금 10억 원', '')), text)
  const inner = await page.getByTestId('greet-inner').innerText()
  check(`A1e 나만 보기 — 쌓아 둔 이익 · 퇴직금 규정(${w})`, /5억/.test(inner) && /퇴직금 규정/.test(inner), inner)
  check(`A7b 한 분 화면 넘침 0 · 단추(${w})`, (await over(page)) <= 0 && (!phone || (await small(dialog(page))).length === 0), phone ? await small(dialog(page)) : '')
  await shot(page, `${w}-03-one`)
  await page.getByTestId('greet-copy').click()
  check(`A2 [복사] = 보이는 글(${w})`, (await page.evaluate(() => navigator.clipboard.readText())) === text)
  await page.getByTestId('greet-sent').click()
  check(`A2b [보냈어요] → 결산한 해로 적힘(${w})`, await until(async () => (await rec(page, 'c_a')).notices?.['greet:2026-agm'] === '2027-02-10'), (await rec(page, 'c_a')).notices)
  await page.getByRole('button', { name: '되돌리기' }).first().click()
  check(`A2c [되돌리기](${w})`, await until(async () => !(await rec(page, 'c_a')).notices?.['greet:2026-agm']))
  await page.keyboard.press('Escape')
  await until(async () => (await page.getByTestId('greet-sheet').count()) === 0)
  await page.getByTestId('today-greet').first().click()
  await page.getByTestId('greet-skip').click()
  check(`A2d [이번엔 안 보내기] → 칩이 물러남(${w})`, await until(async () => !/주주총회/.test(flat((await page.getByTestId('today-greet').first().innerText({ timeout: 300 }).catch(() => '')) ?? ''))))
  await page.context().close()
}

/* ── A3 일정표 · 말 ── */
{
  const page = await open('2027-02-10', true)
  await page.goto(`${BASE}/ops/clients/c_a?tab=smart&plan=1`, { waitUntil: 'networkidle' })
  await page.goto(`${BASE}/?greet=agm&only=c_a`, { waitUntil: 'networkidle' })
  await page.getByTestId('greet-sheet').waitFor()
  check('A3 그 업체 글만', (await page.locator('[data-testid=greet-row]').count()) === 1)
  await page.goto(`${BASE}/?ask=${encodeURIComponent('주주총회 준비할 고객 누구야')}`, { waitUntil: 'networkidle' })
  check('A3b 말로 창 열기', await until(async () => (await page.getByTestId('greet-sheet').count()) === 1))
  await page.goto(`${BASE}/?ask=${encodeURIComponent('한솔테크 임원 임기 언제 끝나')}`, { waitUntil: 'networkidle' })
  const card = page.getByTestId('cmd-result').last()
  await card.waitFor()
  check('A3c 말로 물으면 한 장 — 누가 언제까지 · 법 조문', /임원 임기 — 대표이사 2027\.3\.10까지/.test(flat(await card.innerText())) && /2027\.3\.31까지/.test(await card.innerText()) && /김한솔/.test(await card.innerText()) && /상법/.test(await card.innerText()), flat(await card.innerText()).slice(0, 700))
  check('A7c 답 넘침 0', (await over(page)) <= 0)
  await shot(page, '390-04-say')
  await page.context().close()
}

/* ── A4 미팅 준비 · 대본 ── */
for (const phone of [true, false]) {
  const w = phone ? 390 : 1440
  const page = await open('2027-02-10', phone)
  await page.goto(`${BASE}/sales/meeting?client=c_a&round=1`, { waitUntil: 'networkidle' })
  const prep = page.getByTestId('prep-agm')
  await prep.waitFor()
  check(`A4 미팅 준비 한 줄 — 접힌 채(${w})`, /3월 주주총회에서 정하실 것/.test(await prep.innerText()) && (await page.getByTestId('prep-agm-line').count()) === 0, await prep.innerText())
  await prep.getByRole('button').first().click()
  check(`A4b 만나서 여쭐 말 · 나만 보기(${w})`, (await page.getByTestId('prep-agm-line').count()) >= 3 && /나만 보기/.test(await prep.innerText()), await prep.innerText())
  check(`A7d 넘침 0 · 단추(${w})`, (await over(page)) <= 0 && (!phone || (await small(prep)).length === 0), phone ? await small(prep) : '')
  await prep.scrollIntoViewIfNeeded()
  await shot(page, `${w}-05-prep`)
  await page.getByTestId('prep-agm-copy').click()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  check(`A4c 복사한 글에 나만 보기 0(${w})`, copied.length > 30 && !/잉여금|나만/.test(copied), copied)
  await page.context().close()
}
{
  const page = await open('2027-02-10', true)
  await page.goto(`${BASE}/ops/clients/c_a?tab=smart&talk=1`, { waitUntil: 'networkidle' })
  const sheet = page.getByTestId('talk-sheet')
  await sheet.waitFor()
  check('A4d 말하기 대본에도', /이번 주주총회에서 정하실 것/.test(await sheet.innerText()), flat(await sheet.innerText()).slice(0, 500))
  await page.context().close()
}

/* ── A5 총회 뒤 등기 ── */
{
  const page = await open('2027-04-05', true)
  await page.goto(`${BASE}/?notices=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('notice-sheet').waitFor()
  const more = page.getByTestId('notice-more')
  if (await more.count()) await more.click().catch(() => {})
  const row = page.locator('[data-testid="notice-row"][data-kind="officer"]')
  check('A5 총회가 지난 뒤 등기 확인 한 줄', (await row.count()) === 1 && /끝남 · 등기 확인/.test(await row.innerText()), flat(await page.getByTestId('notice-sheet').innerText()).slice(0, 600))
  if (!(await row.getByTestId('notice-text').count())) await row.getByTestId('notice-peek').click()
  const text = await row.getByTestId('notice-text').innerText()
  check('A5b 글 — 대표이사 · 감사를 한 통으로 · 2주 안 등기 · 새 등기부등본', /김한솔님\(3월 10일\) · 감사 이감사님/.test(text) && /2주 안에 등기/.test(text) && /새 등기부등본/.test(text), text)
  await shot(page, '390-06-after')
  await row.getByTestId('notice-sent').click()
  check('A5c [보냈어요] → 둘 다 적힘', await until(async () => { const k = Object.keys((await rec(page, 'c_a')).notices ?? {}); return k.includes('officer:2027-03-10@done') && k.includes('officer:2027-03-31@done') }), (await rec(page, 'c_a')).notices)
  check('A7e 넘침 0', (await over(page)) <= 0)
  await page.context().close()
}

/* ── A6 일정 ── */
{
  const page = await open('2027-03-20', false)
  await page.goto(`${BASE}/ops/clients/c_a?tab=timeline`, { waitUntil: 'networkidle' })
  const body = flat(await page.locator('main').innerText())
  check('A6 화면 오류 없이 업체 화면', /한솔테크/.test(body), body.slice(0, 200))
  await page.goto(`${BASE}/ops/schedule`, { waitUntil: 'networkidle' })
  const all = await page.evaluate(() => document.body.innerText)
  check('A6b 감사 임기는 5월 10일이 아니다', !/5월 10일[^\n]*감사|5\/10[^\n]*감사/.test(all))
  await page.context().close()
}

check('A7f 화면 오류 0', errs.length === 0, errs)
console.log(`\nagm: ${pass} 통과 · ${fail} 실패`)
await browser.close()
process.exit(fail ? 1 : 0)
