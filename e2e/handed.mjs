/**
 * qa:handed — D-1120 전문가에게 넘긴 일(연습 모드 · 날짜 고정).
 *
 *   H1 업체 › 업무 카드 [변리사에게 넘기기] → 이름을 가린 첫 문의 → [물어봤어요] → 업무 카드에 한 줄
 *   H2 여쭤본 뒤 회사 정보를 넣은 글 → 저장 → 소식 적기 → 답 받기로 한 날이 일정에 · 되돌리기
 *   H3 7일 조용하면 확인할 것 '받은 것이 있나요?' → 여쭤볼 글 복사 → 여쭌 날이 적힘
 *   H4 만나기 전 한 장 · 이번 달 한 일(꺼 둔 채) 에도
 *   H5 말 '○○ 세무사님께 기장 맡겼어' → 적는 창 · '세무사한테 넘긴 일 뭐 있어' → 목록 한 장
 *   H6 [끝났어요] → [업무 보기] · 끝난 일 다시 열기 · 저장 실패하면 적은 것 그대로 · 390/1440 넘침 0 · 40px · JS 오류 0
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
      const h = list.find((c) => c.id === id)
      Object.assign(h, { contactPhone: '010-2222-3333', businessAddress: '충북 청주시 흥덕구 1', decided: {}, notes_list: [] }, more)
      h.services = { ...h.services, patent: { status: 'in_progress', nextAction: '', dueDate: '', note: '', updatedAt: '2027-01-05T01:00:00.000Z' } }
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
const clip = (p) => p.evaluate(() => navigator.clipboard.readText())
const small = (loc) => loc.evaluate((el) => [...el.querySelectorAll('button, a, select, input')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 39.5 }).map((b) => `${(b.textContent || b.getAttribute('data-testid') || b.tagName).trim().slice(0, 20)}:${Math.round(b.getBoundingClientRect().height)}`))
const toast = (p, name) => p.getByRole('button', { name }).last()
const handed = async (p) => (await rec(p)).handed ?? []
const until = (p, fn) => p.waitForFunction(([k, i, f]) => new Function('h', 'r', `return ${f}`)(JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).handed ?? [], JSON.parse(localStorage.getItem(k)).find((c) => c.id === i)), [K, ID, fn])

for (const phone of [false, true]) {
  const w = phone ? 390 : 1440
  /* ── H1 ── */
  const page = await open('2027-01-12', phone)
  await page.goto(`${BASE}/ops/clients/${ID}?tab=work`, { waitUntil: 'networkidle' })
  const hand = page.getByTestId('work-hand').filter({ hasText: '변리사' }).first()
  const card = page.getByRole('button', { name: /특허/, expanded: false }).first()
  if (!(await hand.count()) && (await card.count())) await card.click()
  await hand.waitFor({ timeout: 8000 })
  await hand.scrollIntoViewIfNeeded()
  await shot(page, `h1-card-${w}`)
  await hand.click()
  const sheet = page.getByTestId('handed-sheet')
  await sheet.waitFor()
  check(`H1a 업무 카드에서 열면 무슨 일 · 어떤 분이 채워져 있다(${w})`, /특허/.test(await page.getByTestId('handed-what').inputValue()) && (await page.locator('[data-testid="handed-role"][data-role="patent"]').getAttribute('aria-pressed')) === 'true', await page.getByTestId('handed-what').inputValue())
  await page.getByTestId('handed-name').fill('김정훈 변리사')
  check(`H1b 처음 화면 짧게 · 넘침 0(${w})`, (await over(page)) <= 0, await over(page))
  check(`H1c 창 안 단추 40px(${w})`, !(await small(page.locator('[role=dialog]'))).length, await small(page.locator('[role=dialog]')))
  await shot(page, `h1-form-${w}`)
  await page.getByTestId('handed-next').click()
  const blind = await page.getByTestId('handed-letter').evaluate((el) => el.value ?? el.textContent)
  check(`H1d 첫 문의 글 — 회사 이름 · 전화 · 주소 · 번호 0(${w})`, /김정훈 변리사님/.test(blind) && /특허/.test(blind) && !/한솔|010-2222|흥덕구|\d{3}-\d{2}-\d{5}/.test(blind), blind)
  await shot(page, `h1-letter-${w}`)
  await page.getByTestId('handed-copy').click()
  check(`H1e 복사한 글 = 보이는 글(${w})`, flat(await clip(page)) === flat(blind), await clip(page))
  check(`H1f 복사만으로는 적히지 않는다(${w})`, (await handed(page)).length === 0)
  await page.getByTestId('handed-done').click()
  await until(page, 'h.length === 1')
  const h1 = (await handed(page))[0]
  check(`H1g 누구에게 · 언제 · 무엇(${w})`, h1.role === 'patent' && h1.name.startsWith('김정훈') && h1.on === '2027-01-12' && !h1.okOn && !!h1.workKey && h1.status === 'open', h1)
  await page.keyboard.press('Escape')
  await page.getByTestId('work-handed').first().waitFor()
  check(`H1h 업무 카드에 한 줄(${w})`, /김정훈 변리사님께 넘긴 일/.test(flat(await page.getByTestId('work-handed').first().innerText())), flat(await page.getByTestId('work-handed').first().innerText()))

  /* ── H2 ── */
  await page.goto(`${BASE}/ops/clients/${ID}?handed=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('handed-row').first().waitFor()
  await shot(page, `h2-list-${w}`)
  await page.getByTestId('handed-edit').first().click()
  await page.getByTestId('handed-next').click()
  await page.getByTestId('handed-ok').click()
  const named = await page.getByTestId('handed-letter').evaluate((el) => el.value ?? el.textContent)
  check(`H2a 여쭤본 뒤에는 회사 정보가 들어간다(${w})`, /한솔테크/.test(named) && /010-2222-3333/.test(named), named)
  check(`H2b 사업자등록번호는 켜야 들어간다(${w})`, !/\d{3}-\d{2}-\d{5}/.test(named), named)
  await shot(page, `h2-named-${w}`)
  await page.getByTestId('handed-done').click()
  await until(page, '!!h[0].okOn')
  await page.getByTestId('handed-news').first().click()
  await page.getByTestId('handed-news-text').fill('선행 조사 먼저 하신대요')
  await page.locator('[data-testid="handed-news-due"], [aria-label="답을 받기로 한 날"]').first().fill('2027-01-19')
  await shot(page, `h2-news-${w}`)
  await page.getByTestId('handed-news-save').click()
  await until(page, 'h[0].news?.length === 1')
  check(`H2c 소식과 답 받기로 한 날(${w})`, (await handed(page))[0].due === '2027-01-19', await handed(page))
  await toast(page, '되돌리기').click()
  await until(page, '!(h[0].news?.length)')
  check(`H2d 되돌리면 그 소식만 빠진다(${w})`, !!(await handed(page))[0].okOn && !(await handed(page))[0].due, await handed(page))
  await page.getByTestId('handed-news').first().click()
  await page.getByTestId('handed-news-text').fill('선행 조사 먼저 하신대요')
  await page.locator('[data-testid="handed-news-due"], [aria-label="답을 받기로 한 날"]').first().fill('2027-01-19')
  await page.getByTestId('handed-news-save').click()
  await until(page, 'h[0].news?.length === 1')
  await page.goto(`${BASE}/ops/calendar`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /^(?:1월\s*)?19(?!\d)/ }).first().click()
  check(`H2e 답 받기로 한 날이 일정에(${w})`, /변리사 답 받는 날/.test(flat(await page.locator('main').innerText())), flat(await page.locator('main').innerText()).slice(0, 900))

  /* ── H3 ── 답 받기로 한 날이 지났다 */
  await page.clock.setSystemTime(new Date('2027-01-21T10:00:00+09:00'))
  await page.goto(`${BASE}/ops/decide`, { waitUntil: 'networkidle' })
  const d = page.locator('[data-testid="decision"][data-kind="handed"]')
  const all = page.getByTestId('decision-show-all')
  if (!(await d.count()) && (await all.count())) await all.click()
  await d.first().waitFor({ timeout: 8000 })
  if ((await d.first().getAttribute('data-open')) === '0') await d.first().getByTestId('decision-toggle').click()
  const dt = flat(await d.first().innerText())
  check(`H3a 답 받기로 한 날이 지나면 확인할 것에(${w})`, /김정훈 변리사/.test(dt) && /특허/.test(dt), dt)
  await d.first().scrollIntoViewIfNeeded()
  await shot(page, `h3-decide-${w}`)
  const cp = d.first().getByRole('button', { name: /복사/ }).first()
  await cp.click()
  await until(page, "h[0].askedOn === '2027-01-21' || (h[0].asked ?? []).includes?.('2027-01-21') || JSON.stringify(h[0]).includes('2027-01-21')")
  const ask = await clip(page)
  check(`H3b 여쭤볼 글 — 재촉하는 말 0(${w})`, /김정훈 변리사님/.test(ask) && !/빨리|독촉|늦/.test(ask), ask)

  /* ── H4 ── */
  await page.evaluate(([k, i]) => { const l = JSON.parse(localStorage.getItem(k)); const r = l.find((c) => c.id === i); r.status = 'active'; r.contract = { ...r.contract, signedAt: '2026-11-01' }; r.nextAction = '현장 방문'; r.nextActionDueDate = '2027-01-28'; localStorage.setItem(k, JSON.stringify(l)) }, [K, ID])
  await page.clock.setSystemTime(new Date('2027-01-28T10:00:00+09:00'))
  await page.goto(`${BASE}/sales/meeting?client=${ID}`, { waitUntil: 'networkidle' })
  const care = page.getByTestId('care-todos')
  await care.waitFor({ timeout: 8000 })
  const head = care.getByRole('button', { name: /만나기 전에 끝낼 일/ })
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click()
  check(`H4a 만나기 전에 끝낼 일에 넘긴 일(${w})`, /김정훈 변리사/.test(flat(await page.getByTestId('care-handed').innerText())), flat(await care.innerText()))
  await shot(page, `h4-care-${w}`)
  await page.goto(`${BASE}/ops/clients/${ID}?news=1`, { waitUntil: 'networkidle' })
  const news = page.locator('[role=dialog]').first()
  if (await news.waitFor({ timeout: 6000 }).then(() => true, () => false)) {
    const on = await news.evaluate((el) => [...el.querySelectorAll('textarea, pre')].map((x) => x.value ?? x.textContent).join('\n'))
    check(`H4b 이번 달 한 일 글에는 켜기 전까지 안 들어간다(${w})`, !/변리사|선행 조사/.test(on), on)
    await page.keyboard.press('Escape')
  } else check(`H4b 이번 달 한 일 창(${w})`, false)

  /* ── H6 ── */
  await page.goto(`${BASE}/ops/clients/${ID}?handed=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('handed-row').first().waitFor()
  await page.getByTestId('handed-finish').first().click()
  await until(page, "h[0].status === 'done'")
  const go = toast(page, '업무 보기')
  check(`H6a 끝내면 그 업무도 완료로 바꿀지 묻는다(${w})`, (await go.count()) === 1)
  check(`H6b 업무는 저절로 바뀌지 않는다(${w})`, (await rec(page)).services.patent.status === 'in_progress', (await rec(page)).services.patent)
  await page.getByTestId('handed-ended').click()
  await shot(page, `h6-ended-${w}`)
  check(`H6c 끝난 일 목록 · 넘침 0(${w})`, (await page.getByTestId('handed-ended-row').count()) === 1 && (await over(page)) <= 0, await over(page))
  await page.getByTestId('handed-ended-row').getByRole('button', { name: '다시 열기' }).click()
  await until(page, "h[0].status === 'open'")
  check(`H6d 다시 열면 기다리는 일로(${w})`, await page.getByTestId('handed-row').first().waitFor({ timeout: 4000 }).then(() => true, () => false), flat(await page.locator('[role=dialog]').innerText().catch(() => '창 없음')))
  await page.context().close()
}

/* ── H5 말 ── */
{
  const page = await open('2027-01-12', true)
  await page.goto(`${BASE}/?ask=${encodeURIComponent('한솔테크 이영희 세무사님께 기장 맡겼어')}`, { waitUntil: 'networkidle' })
  const went = await page.getByTestId('handed-sheet').waitFor({ timeout: 8000 }).then(() => true, () => false)
  if (!went) {
    const b = page.getByRole('button', { name: /넘긴 일|적기/ }).first()
    if (await b.count()) await b.click()
    await page.getByTestId('handed-sheet').waitFor({ timeout: 6000 }).catch(() => {})
  }
  check('H5a 맡겼다고 말하면 채워진 창', (await page.getByTestId('handed-what').inputValue().catch(() => '')).includes('기장') && (await page.getByTestId('handed-name').inputValue().catch(() => '')).includes('이영희'), page.url())
  check('H5b 말만으로는 적지 않는다', (await handed(page)).length === 0)
  await shot(page, 'h5-say-390')
  await page.getByTestId('handed-already').click()
  await until(page, 'h.length === 1')
  check('H5b2 [이미 넘겼어요] — 전할 글을 거치지 않고 적힌다 · 회사 정보는 드린 것으로', !!(await handed(page))[0].okOn && (await handed(page))[0].name.includes('이영희'), await handed(page))
  await page.goto(`${BASE}/?ask=${encodeURIComponent('세무사한테 넘긴 일 뭐 있어')}`, { waitUntil: 'networkidle' })
  const res = page.getByTestId('cmd-result').last()
  await res.waitFor({ timeout: 8000 })
  check('H5c 넘긴 일 목록 한 장', /한솔테크/.test(flat(await res.innerText())) && /기장/.test(flat(await res.innerText())), flat(await res.innerText()))
  await shot(page, 'h5-list-390')
  await page.context().close()
}

/* ── H8 때를 모르게 말했으면 넘긴 날을 묻는다 ── */
{
  const page = await open('2027-01-12')
  await page.goto(`${BASE}/ops/clients/${ID}?handed=new&hr=tax&ht=${encodeURIComponent('기장')}&hd=ask`, { waitUntil: 'networkidle' })
  await page.getByTestId('handed-sheet').waitFor()
  check('H8a 언제 넘기셨는지 묻는다', /언제 넘기셨나요/.test(flat(await page.getByTestId('handed-sheet').innerText())), flat(await page.getByTestId('handed-sheet').innerText()).slice(0, 300))
  await page.context().close()
}

/* ── H7 저장이 실패하면 적은 것 그대로 ── */
{
  const page = await open('2027-01-12')
  await page.goto(`${BASE}/ops/clients/${ID}?handed=new`, { waitUntil: 'networkidle' })
  await page.getByTestId('handed-sheet').waitFor()
  // D-1120 독립 검토 — 적은 칸에 회사 이름 · 메모 · 번호가 섞여도 가린 글에는 없다
  await page.getByTestId('handed-what').fill('한솔테크 취업규칙 신고 (영업자 박철수 20%)')
  await page.getByTestId('handed-next').click()
  await page.getByTestId('handed-note').fill('대표님 번호 010-2222-3333 급하대요')
  const hid = flat(await page.getByTestId('handed-letter').innerText())
  check('H7b 가린 글 — 적은 칸의 회사 이름 · 메모 · 번호 0 · 뺐다고 알린다', /취업규칙 신고를/.test(hid) && !/한솔|박철수|20%|3333/.test(hid) && (await page.getByTestId('handed-hid').isVisible()), hid)
  await shot(page, 'h7-hid')
  await page.getByRole('button', { name: '이전' }).click()
  await page.getByTestId('handed-what').fill('취업규칙 신고')
  await page.getByTestId('handed-name').fill('박노무')
  await page.getByTestId('handed-next').click()
  await page.evaluate(() => { const s = Storage.prototype.setItem; window.__s = s; Storage.prototype.setItem = function (k, v) { if (String(k).includes('operations_clients')) throw new DOMException('full', 'QuotaExceededError'); return s.call(this, k, v) } })
  await page.getByTestId('handed-done').click()
  await page.waitForTimeout(700)
  check('H7a 저장이 실패하면 창이 열린 채', (await page.getByTestId('handed-sheet').getAttribute('data-view')) === 'letter')
  await page.evaluate(() => { Storage.prototype.setItem = window.__s })
  await page.getByTestId('handed-done').click()
  await until(page, 'h.length === 1')
  const h = (await handed(page))[0]
  check('H7b 다시 누르면 한 건만 · 노무사로', h.what === '취업규칙 신고' && h.role === 'labor', h)
  await page.context().close()
}
check('JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`handed: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
