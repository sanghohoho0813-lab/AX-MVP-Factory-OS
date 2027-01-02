/**
 * qa:keep — D-1110 인증 · 확인서 · 특허가 끊기기 전에(연습 모드 · 날짜 고정 · 외부 발송 0).
 *
 *   K1 1/25 오늘 '보낼 안내' — 이노비즈 · 특허 연차료를 한 통으로(급하지 않은 것은 다른 안내가 없는 고객에게만) → [보냈어요] → 조용 → [되돌리기]
 *   K2 두 주 뒤 확인할 것 '다시 신청하셨나요?' · '연차료 내셨나요?' → [네] → 안내 · 물음이 멈추고 다음 해 몫으로
 *   K3 업체 [더보기] › 인증 · 특허 이어 가기 — 하나에 한 줄 · 날짜 적기 · 하나 더 적기 · [다시 신청하셨어요] · 되돌리기 · 저장 실패해도 남음
 *   K4 미팅 준비 · 말하기 대본 · 일정 달력 · 1년 일정표 · 말로
 *   K5 특허증 두 장 — 두 번째가 앞 특허를 밀어내지 않는다 · 상표등록증
 *   K6 390/1440 넘침 0 · 단추 40px · JS 오류 0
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
  client('c_a', '주식회사 한솔테크', '김한솔', '010-1111-2222', { businessType: 'corporation', customFields: [field('이노비즈', '확인번호 R1234-567 · 2027-04-30까지', 'credential'), field('특허', '등록번호 10-1234567 · 등록일 2024-03-05 · 출원일 2022-02-01', 'credential')] }),
  client('c_b', '나래식당', '이나래', '010-3333-4444', { businessType: 'individual', industry: '음식점업 · 한식', factValues: { certifications: '벤처' } }),
  client('c_c', '다움에너지', '박다움', '010-5555-6666', { businessType: 'corporation' }),
]
const browser = await chromium.launch()
const errs = []
const open = async (day, phone = false, clients = CLIENTS) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx.addInitScript(`if (!localStorage.getItem('keep.seeded')) { localStorage.setItem('keep.seeded', '1'); localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))}); localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(clients))}); localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' })); }`)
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
const dialog = (p) => p.locator('[role=dialog]').filter({ has: p.getByTestId('keep-sheet') })

const fields = async (p, id) => ((await rec(p, id)).customFields ?? []).map((f) => `${f.label}=${f.value}`)
const notice = async (page, kind) => {
  await page.goto(`${BASE}/?notices=1`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  if (await page.getByTestId('notice-more').count()) await page.getByTestId('notice-more').click().catch(() => {})
  return page.locator(`[data-testid="notice-row"][data-kind="${kind}"]`)
}

/* ── K1 보낼 안내 ── */
for (const phone of [true, false]) {
  const w = phone ? 390 : 1440
  const page = await open('2027-01-25', phone)
  const row = await notice(page, 'keep')
  check(`K1 한 분께 한 통(${w})`, (await row.count()) === 1 && /한솔테크/.test(await row.innerText()) && /특허 연차료 3\/5까지 외 1건/.test(await row.innerText()), flat(await page.getByTestId('notice-sheet').innerText()).slice(0, 600))
  if (!(await row.getByTestId('notice-text').count())) await row.getByTestId('notice-peek').click()
  const text = await row.getByTestId('notice-text').innerText()
  check(`K1b 글 — 연차료 · 다시 신청할 마지막 날 · 금액 0(${w})`, /특허 제10-1234567호 — 다음 1년 치 연차료\(4년차분\)를 3월 5일 전까지/.test(text) && /이노비즈 확인서 — 4월 30일까지입니다/.test(text) && /3월 26일까지 다시 신청/.test(text) && !/만원|%/.test(text), text)
  check(`K6 넘침 0 · 단추(${w})`, (await over(page)) <= 0 && (!phone || (await small(page.getByTestId('notice-sheet'))).length === 0), phone ? await small(page.getByTestId('notice-sheet')) : '')
  await shot(page, `${w}-01-notice`)
  await row.getByTestId('notice-sent').click()
  check(`K1c [보냈어요] → 둘 다 적힘(${w})`, await until(async () => Object.keys((await rec(page, 'c_a')).notices ?? {}).filter((k) => k.startsWith('keep:')).length === 2), (await rec(page, 'c_a')).notices)
  await page.getByRole('button', { name: '되돌리기' }).last().click()
  check(`K1d [되돌리기] → 다시(${w})`, await until(async () => !Object.keys((await rec(page, 'c_a')).notices ?? {}).some((k) => k.startsWith('keep:'))), (await rec(page, 'c_a')).notices)
  await page.context().close()
}

/* ── K2 알려 드린 뒤 묻기 ── */
{
  const told = CLIENTS.map((c) => (c.id === 'c_a' ? { ...c, notices: { ...c.notices, 'keep:innobiz@2027-04-30': '2027-01-25', 'keep:patent-10-1234567@2027-03-05': '2027-01-25' } } : c))
  const page = await open('2027-02-10', true, told)
  check('K2 이미 보낸 것은 조용하다', (await (await notice(page, 'keep')).count()) === 0)
  await page.goto(`${BASE}/ops/decide`, { waitUntil: 'networkidle' })
  const ask = (t) => page.locator('[data-testid=decision][data-client=c_a]').filter({ hasText: t }).first()
  for (let i = 0; i < 6 && !(await ask('연차료 내셨나요').count()); i += 1) await page.getByTestId('decision-more-list').click().catch(() => {})
  const a = ask('연차료 내셨나요')
  check('K2b 확인할 것 — 연차료 · 다시 신청', (await a.count()) === 1 && (await ask('다시 신청하셨나요').count()) === 1, flat(await page.locator('main').innerText()).slice(0, 700))
  if (!(await a.getByTestId('decision-yes').count())) await a.getByTestId('decision-toggle').click()
  await shot(page, '390-02-decision')
  await a.getByTestId('decision-yes').click()
  check('K2c [네, 냈어요] → 다음 해 몫으로', await until(async () => (await rec(page, 'c_a')).decided?.['ask:keep:patent-10-1234567@2027-03-05']?.a === 'yes'), (await rec(page, 'c_a')).decided)
  await page.goto(`${BASE}/ops/clients/c_a?keep=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('keep-sheet').waitFor()
  check('K2d 창에도 2028년 5년차', /2028년 3월 5일 전까지 5년차 연차료/.test(await page.getByTestId('keep-sheet').innerText()), flat(await page.getByTestId('keep-sheet').innerText()))
  await page.context().close()
}

/* ── K3 이어 가기 창 ── */
for (const phone of [true, false]) {
  const w = phone ? 390 : 1440
  const page = await open('2027-01-25', phone)
  await page.goto(`${BASE}/ops/clients/c_a`, { waitUntil: 'networkidle' })
  await page.getByTestId('client-more').first().click()
  await page.getByTestId('more-tab-care').click()
  await page.getByTestId('more-keep').click()
  const sheet = page.getByTestId('keep-sheet')
  await sheet.waitFor()
  check(`K3 하나에 한 줄 — 급한 것부터(${w})`, (await page.getByTestId('keep-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')).join())) === 'patent-10-1234567,innobiz' && /3월 26일까지 다시 신청해야 이어져요/.test(await sheet.innerText()), flat(await sheet.innerText()))
  await shot(page, `${w}-03-sheet`)
  const inno = page.locator('[data-testid=keep-row][data-kind=innobiz]')
  await inno.getByRole('button').first().click()
  check(`K3b 날짜 · 기준 글이 펼쳐짐(${w})`, (await inno.getByTestId('keep-day').inputValue()) === '2027-04-30' && /운영규정 제15조/.test(await inno.innerText()), await inno.innerText())
  await inno.getByTestId('keep-done').click()
  check(`K3c [다시 신청하셨어요] → 적힘(${w})`, await until(async () => (await rec(page, 'c_a')).decided?.['ask:keep:innobiz@2027-04-30']?.a === 'yes') && (await until(async () => /다시 신청하셨어요/.test(await inno.getByTestId('keep-state').innerText()))), (await rec(page, 'c_a')).decided)
  await page.getByRole('button', { name: '되돌리기' }).last().click()
  check(`K3d [되돌리기](${w})`, await until(async () => !(await rec(page, 'c_a')).decided?.['ask:keep:innobiz@2027-04-30']))
  if (!(await inno.getByTestId('keep-day').count())) await inno.getByRole('button').first().click()
  await inno.getByTestId('keep-day').fill('2030-04-30')
  await inno.getByTestId('keep-day-save').click()
  check(`K3e 새 확인서 날짜 — 번호는 그대로(${w})`, await until(async () => (await fields(page, 'c_a')).some((x) => x === '이노비즈=확인번호 R1234-567 · 2030-04-30까지')), await fields(page, 'c_a'))
  check(`K6b 창 넘침 0 · 단추(${w})`, (await over(page)) <= 0 && (!phone || (await small(sheet)).length === 0), phone ? await small(sheet) : '')
  // 저장이 안 되면 적던 것 그대로
  await page.getByTestId('keep-add').click()
  await page.getByTestId('keep-add-kind').selectOption('trademark')
  await page.getByTestId('keep-add-no').fill('40-7654321')
  await page.getByTestId('keep-add-day').fill('2027-09-10')
  await page.evaluate(() => { const real = Storage.prototype.setItem; window.__real = real; Storage.prototype.setItem = function (k, v) { if (k.includes('operations_clients')) throw new DOMException('QuotaExceededError', 'QuotaExceededError'); return real.call(this, k, v) } })
  await page.getByTestId('keep-add-save').click()
  await page.waitForTimeout(500)
  check(`K3f 저장이 안 되면 적던 것 그대로(${w})`, (await page.getByTestId('keep-add-no').inputValue()) === '40-7654321' && (await page.getByTestId('keep-add-day').inputValue()) === '2027-09-10')
  await page.evaluate(() => { Storage.prototype.setItem = window.__real })
  await page.getByTestId('keep-add-save').click()
  check(`K3g 다시 누르면 한 줄(${w})`, await until(async () => (await fields(page, 'c_a')).filter((x) => /40-7654321/.test(x)).length === 1) && (await page.locator('[data-testid=keep-row][data-kind=trademark]').count()) === 1, await fields(page, 'c_a'))
  // 번호를 모르는 특허를 하나 더 — 있던 특허의 등록일을 덮지 않는다
  await page.getByTestId('keep-add').click()
  await page.getByTestId('keep-add-kind').selectOption('patent')
  await page.getByTestId('keep-add-day').fill('2025-06-07')
  const wasPatent = (await fields(page, 'c_a')).filter((x) => /10-1234567/.test(x)).join()
  await page.getByTestId('keep-add-save').click()
  check(`K3h 번호를 모르는 특허는 새 칸에(${w})`, await until(async () => (await fields(page, 'c_a')).some((x) => /^특허 2=등록일 2025-06-07$/.test(x))) && (await fields(page, 'c_a')).filter((x) => /10-1234567/.test(x)).join() === wasPatent, await fields(page, 'c_a'))
  await shot(page, `${w}-04-added`)
  await page.context().close()
}
{
  const page = await open('2027-01-25', true)
  await page.goto(`${BASE}/ops/clients/c_b?keep=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('keep-sheet').waitFor()
  const v = page.locator('[data-testid=keep-row][data-kind=venture]')
  check('K3h 글로만 적힌 벤처 — 끝나는 날부터', /끝나는 날을 적어 두세요/.test(await v.innerText()), flat(await page.getByTestId('keep-sheet').innerText()))
  await v.getByRole('button').first().click()
  await v.getByTestId('keep-day').fill('2027-07-10')
  await v.getByTestId('keep-day-save').click()
  check('K3i 적으면 회사 정보 칸 · 바로 챙길 날', await until(async () => (await fields(page, 'c_b')).includes('벤처기업=2027-07-10까지')) && (await until(async () => /2월 20일까지 다시 신청해야 이어져요/.test(await v.innerText()))), [await fields(page, 'c_b'), await v.innerText()])
  check('K3j 적은 뒤 [고객 안내 보기] 가 생긴다', (await page.getByTestId('keep-letter').count()) === 1)
  await page.goto(`${BASE}/ops/clients/c_c?keep=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('keep-add-form').waitFor()
  check('K3k 아무것도 없으면 바로 적는 칸', /적어 둔 인증 · 특허가 없어요/.test(await page.getByTestId('keep-sheet').innerText()) && (await page.getByTestId('keep-add-save').isDisabled()))
  await shot(page, '390-05-empty')
  await page.context().close()
}

/* ── K4 미팅 준비 · 대본 · 일정 · 말 ── */
{
  const page = await open('2027-01-25', true)
  await page.goto(`${BASE}/sales/meeting?client=c_a&round=1`, { waitUntil: 'networkidle' })
  const prep = page.getByTestId('prep-keep')
  await prep.waitFor()
  check('K4 미팅 준비 한 줄 — 접힌 채', (await page.getByTestId('prep-keep-line').count()) === 0)
  await prep.getByRole('button').first().click()
  check('K4b 여쭤볼 말', /이노비즈 확인서가 4월 30일까지예요/.test(await prep.innerText()), await prep.innerText())
  check('K4c 홀로 찍힌 0 이 없다', (await page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT); let n; let c = 0; while ((n = w.nextNode())) if (n.data.trim() === '0' && n.parentElement.childNodes.length > 1) c += 1; return c })) === 0)
  await prep.scrollIntoViewIfNeeded()
  await shot(page, '390-06-prep')
  await page.goto(`${BASE}/ops/clients/c_a?tab=smart&talk=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('talk-sheet').waitFor()
  check('K4d 말하기 대본에도', /끊기기 전에 챙길 인증 · 특허/.test(await page.getByTestId('talk-sheet').innerText()))
  await page.goto(`${BASE}/?ask=${encodeURIComponent('연차료 낼 업체 어디야')}`, { waitUntil: 'networkidle' })
  const card = page.getByTestId('cmd-result').last()
  await card.waitFor()
  check('K4e 말로 — 여섯 달 안에 챙길 것', /여섯 달 안에 챙길 인증 · 특허 1건\(1곳\)/.test(flat(await card.innerText())) && /특허 제10-1234567호/.test(await card.innerText()) && !/이노비즈/.test(await card.innerText()), flat(await card.innerText()))
  await page.goto(`${BASE}/?ask=${encodeURIComponent('인증 갱신할 업체 어디야')}`, { waitUntil: 'networkidle' })
  await card.waitFor()
  check('K4e2 이름 없이 물으면 모두 · 날짜를 모르는 곳은 그렇다고', /2건\(1곳\)/.test(flat(await card.innerText())) && /이노비즈/.test(await card.innerText()) && /날짜를 몰라 못 본 업체 1곳/.test(await card.innerText()), flat(await card.innerText()))
  await shot(page, '390-07-say')
  await page.goto(`${BASE}/?ask=${encodeURIComponent('한솔테크 이노비즈 갱신 언제야')}`, { waitUntil: 'networkidle' })
  await page.getByTestId('cmd-result').last().waitFor()
  check('K4f 업체 한 곳 — 언제까지', /3월 26일까지 다시 신청해야/.test(flat(await page.getByTestId('cmd-result').last().innerText())), flat(await page.getByTestId('cmd-result').last().innerText()))
  await page.context().close()
}
{
  const page = await open('2027-03-02', false)
  await page.goto(`${BASE}/ops/calendar`, { waitUntil: 'networkidle' })
  const body = await page.evaluate(() => document.body.innerText)
  check('K4g 일정 달력에 그날', /연차료|이노비즈/.test(body), body.slice(0, 400))
  await page.context().close()
}

/* ── K5 특허증 두 장 ── */
{
  const page = await open('2027-01-25', false)
  const doc = (no, on) => `특 허 증\n특허번호 제 ${no} 호\n출원번호 제 10-2021-0012345 호\n출 원 일 2021년 02월 03일\n등 록 일 ${on}\n발명의 명칭 자동 포장 장치\n특허권자 다움에너지\n특허청장`
  const file = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text, 'utf8') })
  for (const [i, [no, on]] of [['10-1111111', '2024년 03월 05일'], ['10-2222222', '2025년 06월 07일']].entries()) {
    await page.goto(`${BASE}/ops/clients/c_c?tab=docs`, { waitUntil: 'networkidle' })
    await page.getByTestId('client-upload').click()
    await page.getByLabel('서류 파일 고르기').setInputFiles([file(`특허증_${i + 1}.txt`, doc(no, on))])
    const save = page.getByRole('button', { name: /(올리기|넣기|저장)/ }).last()
    await until(async () => (await rec(page, 'c_c')).docUploads?.length === i + 1 || (await save.isEnabled().catch(() => false)))
    if ((await rec(page, 'c_c')).docUploads?.length !== i + 1) await save.click().catch(() => undefined)
    await until(async () => (await rec(page, 'c_c')).docUploads?.length === i + 1)
    await page.waitForTimeout(500)
  }
  const r = await rec(page, 'c_c')
  const all = [...(r.customFields ?? []).map((f) => `${f.label}=${f.value}`), ...(r.factInbox ?? []).map((f) => `${f.key}=${f.value}(${f.note ?? '까닭 없음'})`)]
  check('K5 두 특허가 따로 남는다', all.some((x) => /10-1111111/.test(x)) && all.some((x) => /10-2222222/.test(x)), all)
  await page.goto(`${BASE}/ops/clients/c_c?keep=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('keep-sheet').waitFor()
  check('K5b 창에도 두 줄', (await page.locator('[data-testid=keep-row][data-kind=patent]').count()) === 2, [flat(await page.getByTestId('keep-sheet').innerText()), all])
  await shot(page, '1440-08-two')
  // 새 확인서를 받으면 적힌 날짜가 저절로 새것으로 — 안내가 멈춘다
  await page.goto(`${BASE}/ops/clients/c_a?tab=docs`, { waitUntil: 'networkidle' })
  await page.getByTestId('client-upload').click()
  await page.getByLabel('서류 파일 고르기').setInputFiles([file('이노비즈.txt', '기술혁신형 중소기업(INNO-BIZ) 확인서\n업체명 주식회사 한솔테크\n확인번호 제 R7654-321 호\n유효기간 : 2027.05.01 ~ 2030.04.30\n중소벤처기업부')])
  const save2 = page.getByRole('button', { name: /(올리기|넣기|저장)/ }).last()
  await until(async () => (await rec(page, 'c_a')).docUploads?.length === 1 || (await save2.isEnabled().catch(() => false)))
  if ((await rec(page, 'c_a')).docUploads?.length !== 1) await save2.click().catch(() => undefined)
  check('K5c 새 확인서를 올리면 끝나는 날이 저절로 새것으로', await until(async () => (await fields(page, 'c_a')).some((x) => /^이노비즈=.*2030-04-30까지/.test(x))), [await fields(page, 'c_a'), (await rec(page, 'c_a')).factInbox])
  await page.goto(`${BASE}/?notices=1`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  check('K5d 그 뒤 안내에는 특허 연차료만', /특허 연차료 3\/5까지(?! 외)/.test(flat(await page.locator('[data-testid="notice-row"][data-kind="keep"][data-client="c_a"]').innerText())), flat(await page.getByTestId('notice-sheet').innerText()))
  await page.context().close()
}

/* ── K7 또렷하지 않은 글 — 사라지지 않고 여쭌다 ── */
for (const w of [390, 1440]) {
  const page = await open('2027-01-25', w === 390, [client('c_d', '주식회사 라온정밀', '최라온', '010-7777-8888', { businessType: 'corporation', customFields: [field('벤처기업', '2027년 2월까지 · 재확인 여부 답 주시기로', 'credential'), field('특허', '10-3333333 (2012.3.5 등록) · 연차료는 특허사무소', 'credential'), field('이노비즈', '중소벤처기업부 · 2028-06-30', 'credential')] })])
  await page.goto(`${BASE}/ops/clients/c_d?keep=1`, { waitUntil: 'networkidle' })
  const sheet = page.getByTestId('keep-sheet')
  await sheet.waitFor()
  const t = flat(await sheet.innerText())
  check(`K7 적힌 글 그대로 보이고 확인을 부탁한다(${w})`, /적힌 날짜를 확인해 주세요 — '2027년 2월까지 · 재확인 여부 답 주시기로'/.test(t) && /이노비즈/.test(t) && /2028년/.test(t), t)
  check(`K7b 옆 넘침 0 · 단추 40px(${w})`, (await over(page)) <= 0 && !(await small(sheet)).length, [await over(page), await small(sheet)])
  await shot(page, `${w}-09-ask`)
  const row = page.locator('[data-testid=keep-row][data-kind=venture]')
  await row.getByRole('button').first().click()
  await row.getByTestId('keep-day').fill('2029-02-10')
  await row.getByTestId('keep-day-save').click()
  check(`K7c 적으면 그날로 · 적혀 있던 메모는 남는다(${w})`, await until(async () => (await fields(page, 'c_d')).some((x) => /^벤처기업=.*답 주시기로.*2029-02-10까지/.test(x))), await fields(page, 'c_d'))
  check(`K7d 줄도 바뀐다(${w})`, await until(async () => /2029년|2028년/.test(flat(await row.innerText())) && !/확인해 주세요/.test(await row.innerText())), flat(await row.innerText()))
  await page.context().close()
}

check('K6c 화면 오류 0', errs.length === 0, errs)
console.log(`\nkeep: ${pass} 통과 · ${fail} 실패`)
await browser.close()
process.exit(fail ? 1 : 0)
