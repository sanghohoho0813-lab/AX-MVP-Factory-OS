/**
 * qa:callback — D-1136 전화하고 돌아오면 바로 적기(연습 모드 · 날짜 고정 · 실제로 걸지 않는다).
 *
 *   A 업체 화면 [전화] → 전화 앱에 다녀오면 '통화하셨어요?' → [들은 말 적기] → 통화 결과 창 → 저장 → 적어 둔 방문 약속은 그대로 · 들은 숫자 · 업무 일기 · 만난 뒤 글
 *   B 안 받으셨어요 — 약속은 그대로 · 못 닿은 것만 · 약속이 없던 업체면 다시 걸 날
 *   C 들은 말에 날이 있어도 앞날 약속을 저절로 바꾸지 않는다 → [이 날로 바꾸기]
 *   D 닫으면(안 걸었으면) 기록 0 · 다시 묻지 않는다 · 잘못 눌러 바로 돌아오면 묻지 않는다 · 두 시간이 지나면 묻지 않는다
 *   E 앱이 꺼졌다 켜져도 묻는다 · 잡아 둔 통화 약속이면 그 약속의 결과 창
 *   F 오늘 · 고객 관리 · 영업 보드의 전화 단추도 같은 길 · 창이 열려 있어도 눌린다
 *   G 저장이 실패하면 적은 말이 남는다 · 되돌리기 · 390/1440 넘침 0 · 단추 40px · 오류 0
 */
import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(c ? 'PASS ' : 'FAIL ', n, c || d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))
}
const K = 'axmvp.v1.operations_clients'
const J = 'axmvp.v1.ops_journal_entries'
const ID = 'cli_hansol'
const browser = await chromium.launch()
const errs = []
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

const open = async (over = {}, phone = true) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date('2027-02-10T10:00:00+09:00') })
  // 시험 브라우저에는 전화 앱이 없다 — 번호 링크는 아무 데도 가지 않게
  await page.addInitScript(() => {
    document.addEventListener('click', (e) => e.target.closest?.('a[href^="tel:"]') && e.preventDefault())
  })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(
    ([k, id, more]) => {
      const l = JSON.parse(localStorage.getItem(k) ?? '[]')
      localStorage.setItem(k, JSON.stringify(l.map((c) => (c.id === id ? { ...c, contactPhone: '010-2222-3333', ...more } : c))))
      localStorage.removeItem('axmvp.call')
      localStorage.removeItem('axmvp.metLetter.later')
    },
    [K, ID, over],
  )
  return page
}
const rec = (p) => p.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i), [K, ID])
const calls = (p) => p.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k) ?? '[]').filter((e) => e.clientId === i && /^통화 — 했어요/.test(e.content)), [J, ID])
/** 전화 앱에 다녀온다 — 화면이 가려졌다가(hidden) 몇 분 뒤 돌아온다(visible) */
const away = async (p, minutes = 4) => {
  const set = (v) => p.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }, v)
  await set('hidden')
  await p.clock.fastForward(Math.round(minutes * 60_000))
  await set('visible')
  await p.waitForTimeout(700)
}
const bar = (p) => p.getByTestId('call-back')
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = (loc) => loc.evaluate((el) => [...el.querySelectorAll('button, a, select, input:not([type=checkbox])')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 39.5 }).map((b) => `${(b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 20)} ${Math.round(b.getBoundingClientRect().height)}`))
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const phoneLink = (p) => p.locator('a[href="tel:01022223333"]:visible').first()
const VISIT = { nextAction: '중간 점검 방문 · 오후 2시', nextActionDueDate: '2027-02-17', employeeCount: '18' }

/* A */
for (const phone of [true, false]) {
  const w = phone ? 390 : 1440
  const p = await open(VISIT, phone)
  await p.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await phoneLink(p).click()
  await p.waitForTimeout(200)
  check(`A1 걸기 전에는 묻지 않는다(${w})`, (await bar(p).count()) === 0)
  await away(p)
  check(`A2 돌아오면 어느 업체인지와 함께 묻는다(${w})`, /한솔테크.*통화하셨어요\?/.test(flat(await bar(p).innerText().catch(() => ''))), await bar(p).count())
  check(`A3 넘침 0 · 단추 40px(${w})`, (await over(p)) <= 0 && (await small(bar(p))).length === 0, [await over(p), await small(bar(p))])
  await shot(p, `${w}-01-bar`)
  await p.getByTestId('call-back-done').click()
  await p.getByTestId('appt-sheet').waitFor()
  check(`A4 통화 결과 창 — 통화했어요가 골라진 채 · 지금 약속 그대로(${w})`, (await p.locator('[data-testid=appt-outcome][data-outcome=done]').getAttribute('aria-checked')) === 'true' && (await p.locator('[data-testid=appt-outcome]').count()) === 2 && /2월 17일.*중간 점검 방문/.test(flat(await p.getByTestId('appt-kept').innerText())), flat(await p.getByTestId('appt-sheet').innerText()))
  await p.getByTestId('appt-memo').fill('직원이 21명으로 늘었대요. 재무제표는 2월 15일까지 보내 주신대요')
  await p.waitForTimeout(150)
  check(`A5 창 넘침 0 · 단추 40px(${w})`, (await over(p)) <= 0 && (!phone || (await small(p.getByTestId('appt-sheet'))).length === 0), [await over(p), await small(p.getByTestId('appt-sheet'))])
  await shot(p, `${w}-02-sheet`)
  await p.getByTestId('appt-save').click()
  await p.waitForFunction(([k, i]) => /21/.test(JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).employeeCount), [K, ID])
  const r = await rec(p)
  check(`A6 방문 약속은 그대로 · 통화로 한 줄 · 서류 요청(${w})`, r.nextAction === VISIT.nextAction && r.nextActionDueDate === '2027-02-17' && r.activity.filter((a) => /^약속 · 2\/10 통화 — 했어요/.test(a.text)).length === 1 && (r.docRequests ?? []).some((d) => d.dueOn === '2027-02-15'), [r.nextAction, r.activity?.slice(0, 3), r.docRequests])
  check(`A7 업무 일기에 통화 한 줄(${w})`, (await calls(p)).length === 1)
  await p.getByTestId('met-letter').waitFor({ timeout: 6000 }).catch(() => {})
  const letter = await p.getByTestId('met-letter-text').inputValue().catch(() => '')
  check(`A8 바로 드릴 글 — 통화 감사 · 보내 주실 서류(${w})`, /오늘 통화로 말씀 나눠 주셔서 감사합니다/.test(letter) && /재무제표 \(2월 15일\(월\)까지\)/.test(letter), letter)
  await p.getByTestId('met-letter-later').click().catch(() => {})
  await p.waitForTimeout(300)
  await p.getByRole('tab', { name: /서류/ }).first().click()
  await p.waitForTimeout(500)
  check(`A9 뒤의 업체 화면도 새 기록으로 — 새로 고치지 않아도 요청한 서류가 보인다(${w})`, /재무제표/.test(flat(await p.getByTestId('doc-requests').first().innerText().catch(async () => p.locator('main').innerText()))) && /2\/15/.test(flat(await p.locator('main').innerText())))
  await away(p)
  check(`A10 적은 통화는 다시 묻지 않는다(${w})`, (await bar(p).count()) === 0)
  await p.context().close()
}

/* B */
{
  const p = await open(VISIT)
  await p.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await phoneLink(p).click()
  await away(p, 1)
  await p.getByTestId('call-back-missed').click()
  await p.getByTestId('appt-missed').waitFor()
  check('B1 약속이 있으면 다시 걸 날 대신 그대로 둔다고', /그대로 둬요/.test(flat(await p.getByTestId('appt-missed').innerText())) && (await p.getByTestId('appt-retry').count()) === 0)
  check('B2 남길 문자', /연결이 되지 않아/.test(await p.getByTestId('appt-missed-text').innerText()))
  await shot(p, '390-03-missed')
  await p.getByTestId('appt-save').click()
  await p.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).activity?.some((a) => /^연락 안 됨 · 통화/.test(a.text)), [K, ID])
  const r = await rec(p)
  check('B3 약속 그대로 · 통화했다고 적지 않는다', r.nextActionDueDate === '2027-02-17' && (await calls(p)).length === 0 && !r.activity.some((a) => /통화 — 했어요/.test(a.text)), r.activity?.slice(0, 2))
  await p.context().close()

  const q = await open({ nextAction: '', nextActionDueDate: '' })
  await q.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await phoneLink(q).click()
  await away(q, 1)
  await q.getByTestId('call-back-missed').click()
  await q.getByTestId('appt-save').click()
  await q.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).nextAction === '다시 전화', [K, ID])
  check('B4 약속이 없던 업체면 다시 걸 날이 잡힌다', (await rec(q)).nextActionDueDate > '2027-02-10', (await rec(q)).nextActionDueDate)
  await q.context().close()
}

/* C */
{
  const p = await open(VISIT)
  await p.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await phoneLink(p).click()
  await away(p)
  await p.getByTestId('call-back-done').click()
  await p.getByTestId('appt-memo').fill('2월 24일 오후 3시에 방문하기로 했어요')
  await p.waitForTimeout(150)
  check('C1 들은 날은 보여 주되 저절로 바꾸지 않는다', /2월 24일/.test(flat(await p.getByTestId('appt-next-read').innerText())) && (await p.getByTestId('appt-next-off').getAttribute('aria-pressed')) === 'true')
  await shot(p, '390-04-change')
  await p.getByTestId('appt-next-fix').click()
  await p.getByTestId('appt-save').click()
  await p.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).nextActionDueDate === '2027-02-24', [K, ID])
  check('C2 [이 날로 바꾸기] 를 누르면 바뀐다', /오후 3시/.test((await rec(p)).nextAction), (await rec(p)).nextAction)
  await p.context().close()
}

/* D */
{
  const p = await open(VISIT)
  await p.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  const before = JSON.stringify(await rec(p))
  await phoneLink(p).click()
  await away(p, 0.05)
  check('D1 잘못 눌러 바로 돌아오면 묻지 않는다', (await bar(p).count()) === 0)
  await away(p, 10)
  check('D1b 그 뒤 다른 앱에 다녀와도 묻지 않는다', (await bar(p).count()) === 0)
  await phoneLink(p).click()
  await away(p)
  await p.getByTestId('call-back-close').click()
  await p.waitForTimeout(200)
  await away(p)
  check('D2 닫으면 기록 0 · 다시 묻지 않는다', (await bar(p).count()) === 0 && JSON.stringify(await rec(p)) === before)
  await phoneLink(p).click()
  await away(p, 130)
  check('D3 두 시간이 지난 전화는 묻지 않는다', (await bar(p).count()) === 0)
  await p.context().close()
}

/* E */
{
  const p = await open(VISIT)
  await p.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await phoneLink(p).click()
  await p.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await p.clock.fastForward(180_000)
  await p.goto(`${BASE}/ops/clients`, { waitUntil: 'networkidle' })
  await bar(p).waitFor({ timeout: 5000 }).catch(() => {})
  check('E1 통화하는 사이 앱이 꺼졌다 켜져도 묻는다', (await bar(p).count()) === 1)
  await p.context().close()

  const q = await open({ nextAction: '다시 전화 · 오전 11시', nextActionDueDate: '2027-02-09' })
  await q.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await phoneLink(q).click()
  await away(q)
  await q.getByTestId('call-back-done').click()
  await q.getByTestId('appt-sheet').waitFor()
  check('E2 잡아 둔 통화 약속이면 그 약속의 결과 창', /다시 전화/.test(flat(await q.getByTestId('appt-what').innerText())) && (await q.locator('[data-testid=appt-outcome]').count()) === 4, flat(await q.getByTestId('appt-what').innerText()))
  await q.getByTestId('appt-save').click()
  await q.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).nextAction === '', [K, ID])
  check('E3 그 약속이 닫힌다', (await rec(q)).activity.some((a) => /다시 전화 — 했어요/.test(a.text)))
  await q.context().close()
}

/* H — 적어 둔 약속을 덮지 않는다 · 적던 말을 잃지 않는다 */
{
  // 내일로 잡은 '다시 전화' — 오늘 통화가 됐으면 끝난 것(켜 둔 채) · 다음 주 정기 통화는 꺼 둔 채
  const p = await open({ nextAction: '다시 전화 · 오전 11시', nextActionDueDate: '2027-02-11' })
  await p.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await phoneLink(p).click()
  await away(p)
  await p.getByTestId('call-back-done').click()
  await p.getByTestId('appt-was-it').waitFor()
  check("H1 내일 '다시 전화' 는 켜 둔 채 보여 준다", (await p.getByTestId('appt-was-it').isChecked()) && /다시 전화/.test(flat(await p.getByTestId('appt-next').innerText())), flat(await p.getByTestId('appt-next').innerText()))
  await shot(p, '390-06-was-it')
  await p.getByTestId('appt-save').click()
  await p.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).nextAction === '', [K, ID])
  check('H2 저장하면 그 약속이 끝난다', (await rec(p)).nextActionDueDate === '')
  await p.context().close()

  const q = await open({ nextAction: '정기 통화 · 오전 10시', nextActionDueDate: '2027-02-16' })
  await q.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await phoneLink(q).click()
  await away(q)
  await q.getByTestId('call-back-done').click()
  await q.getByTestId('appt-was-it').waitFor()
  check('H3 다음 주 정기 통화는 꺼 둔 채', !(await q.getByTestId('appt-was-it').isChecked()))
  await q.getByTestId('appt-memo').fill('급하게 여쭤보신 것만 말씀드림')
  await q.getByTestId('appt-save').click()
  await q.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).activity?.some((a) => /통화 — 했어요/.test(a.text)), [K, ID])
  check('H4 정기 통화 약속은 그대로', (await rec(q)).nextActionDueDate === '2027-02-16')
  await q.context().close()
}
{
  const p = await open({ nextAction: '', nextActionDueDate: '' })
  await p.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await phoneLink(p).click()
  await away(p)
  await p.getByTestId('call-back-done').click()
  await p.getByTestId('appt-memo').fill('올해는 설비를 바꾸고 싶으시대요')
  await p.keyboard.press('Escape')
  await bar(p).waitFor({ timeout: 3000 }).catch(() => {})
  check('H5 적다 닫으면 줄이 다시 뜬다 · [이어서 적기]', /적다 마셨어요/.test(flat(await bar(p).innerText().catch(() => ''))) && /이어서 적기/.test(flat(await bar(p).innerText().catch(() => ''))), flat(await bar(p).innerText().catch(() => '')))
  await shot(p, '390-07-again')
  await p.getByTestId('call-back-close').click()
  check('H6 적던 말이 있으면 닫기 전에 한 번 더', (await p.getByTestId('call-back-sure').count()) === 1 && (await bar(p).count()) === 1)
  await p.getByTestId('call-back-done').click()
  check('H7 적던 말 그대로', (await p.getByTestId('appt-memo').inputValue()) === '올해는 설비를 바꾸고 싶으시대요')
  await p.keyboard.press('Escape')
  await bar(p).waitFor()
  // 줄이 떠 있는 사이 다른 곳에서 약속이 잡혔다(다른 기기 · 다른 탭)
  await p.evaluate(([k, i]) => {
    const l = JSON.parse(localStorage.getItem(k))
    localStorage.setItem(k, JSON.stringify(l.map((c) => (c.id === i ? { ...c, nextAction: '공장 방문 · 오후 2시', nextActionDueDate: '2027-02-19' } : c))))
  }, [K, ID])
  await p.getByTestId('call-back-missed').click()
  await p.getByTestId('appt-missed').waitFor()
  check('H8 그사이 잡힌 약속을 그대로 둔다고 알린다', /2월 19일.*그대로 둬요/.test(flat(await p.getByTestId('appt-missed').innerText())), flat(await p.getByTestId('appt-missed').innerText()))
  await p.getByTestId('appt-save').click()
  await p.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).activity?.some((a) => /^연락 안 됨/.test(a.text)), [K, ID])
  check('H9 덮지 않는다', (await rec(p)).nextAction === '공장 방문 · 오후 2시' && (await rec(p)).nextActionDueDate === '2027-02-19', (await rec(p)).nextAction)
  await p.waitForTimeout(400)
  check('H10 안 받으셨다고 적어도 앞 통화에서 적던 말은 남는다 — [이어서 적기]', (await bar(p).count()) === 1 && /적다 마셨어요/.test(flat(await bar(p).innerText())), flat(await bar(p).innerText().catch(() => '')))
  await p.getByTestId('call-back-done').click()
  check('H10b 그 글 그대로', (await p.getByTestId('appt-memo').inputValue()) === '올해는 설비를 바꾸고 싶으시대요', await p.getByTestId('appt-memo').inputValue())
  await p.getByTestId('appt-save').click()
  await p.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).activity?.some((a) => /통화 — 했어요/.test(a.text)), [K, ID])
  await p.waitForTimeout(400)
  check('H10c 적고 나면 줄이 내려간다', (await bar(p).count()) === 0)
  await p.context().close()
}
{
  // 창을 연 뒤에 약속이 바뀌었다 · 두 업체에 이어서 걸었다
  const p = await open({ nextAction: '', nextActionDueDate: '' })
  await p.evaluate((k) => {
    const l = JSON.parse(localStorage.getItem(k))
    localStorage.setItem(k, JSON.stringify(l.map((c) => (c.id === 'cli_daum' ? { ...c, contactPhone: '010-7777-8888' } : c))))
  }, K)
  await p.goto(`${BASE}/ops/clients`, { waitUntil: 'networkidle' })
  await p.locator('a[href="tel:01077778888"]:visible').first().click()
  await away(p, 2)
  await phoneLink(p).click({ force: true })
  await away(p, 2)
  check('H11 방금 건 곳부터 묻는다', /한솔테크/.test(flat(await bar(p).innerText().catch(() => ''))), flat(await bar(p).innerText().catch(() => '')))
  await p.getByTestId('call-back-done').click()
  await p.getByTestId('appt-memo').fill('2월 24일 오후 3시에 방문하기로 했어요')
  await p.waitForTimeout(150)
  await p.evaluate(([k, i]) => {
    const l = JSON.parse(localStorage.getItem(k))
    localStorage.setItem(k, JSON.stringify(l.map((c) => (c.id === i ? { ...c, nextAction: '공장 방문 · 오후 2시', nextActionDueDate: '2027-02-19' } : c))))
  }, [K, ID])
  await p.getByTestId('appt-save').click()
  await p.waitForTimeout(600)
  check('H12 그사이 생긴 약속이 있으면 저장하지 않고 보여 준다 · 적은 말 그대로', (await rec(p)).nextActionDueDate === '2027-02-19' && (await p.getByTestId('appt-memo').inputValue()) === '2월 24일 오후 3시에 방문하기로 했어요' && /2월 19일/.test(flat(await p.getByTestId('appt-kept').innerText().catch(() => ''))), flat(await p.getByTestId('appt-next').innerText().catch(() => '')))
  await p.getByTestId('appt-next-fix').click()
  await p.getByTestId('appt-save').click()
  await p.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).nextActionDueDate === '2027-02-24', [K, ID])
  check('H13 보고 바꾸겠다고 하면 바뀐다', /방문/.test((await rec(p)).nextAction))
  await p.getByTestId('met-letter-later').click({ timeout: 4000 }).catch(() => {})
  await bar(p).waitFor({ timeout: 3000 }).catch(() => {})
  check('H14 하나를 적으면 앞서 건 곳을 묻는다', /다움에너지/.test(flat(await bar(p).innerText().catch(() => ''))), flat(await bar(p).innerText().catch(() => '')))
  await p.context().close()
}

/* F */
for (const [path, name] of [['/ops/clients', '고객 관리'], ['/sales/board', '영업 보드']]) {
  const p = await open(path === '/sales/board' ? { status: 'waiting', nextAction: '', nextActionDueDate: '', sales: { stage: 'm1done', source: '', referrer: '', interests: [], meetings: [], history: [], concern: '', movedAt: '2027-02-01T00:00:00.000Z' } } : VISIT)
  await p.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
  if (path === '/sales/board') await p.getByTestId('sales-stage-picker').getByRole('button').filter({ hasText: /1차/ }).last().click()
  const link = phoneLink(p)
  await link.waitFor({ timeout: 4000 }).catch(() => {})
  if (!(await link.count())) {
    check(`F1 ${name} 에 전화 단추`, false)
  } else {
    await link.click()
    await away(p)
    check(`F1 ${name} 의 전화 단추도 같은 길`, (await bar(p).count()) === 1)
  }
  await p.context().close()
}
{
  // 오늘 '보낼 안내' 판이 열린 채 — 판의 단추를 가리지 않고 비켜 있다가, 판을 닫으면 묻는다
  const p = await open({ nextAction: '중간 점검 방문 · 오후 2시', nextActionDueDate: '2027-02-11' })
  await p.goto(`${BASE}/?notices=1`, { waitUntil: 'networkidle' })
  await p.getByTestId('notice-sheet').waitFor()
  await p.getByTestId('notice-sheet').locator('a[href="tel:01022223333"]').first().click()
  await away(p)
  await shot(p, '390-05-over-sheet')
  check("F2 '보낼 안내' 판이 열려 있으면 그 위에 겹치지 않는다", (await bar(p).count()) === 0)
  await p.keyboard.press('Escape')
  await bar(p).waitFor({ timeout: 3000 }).catch(() => {})
  check('F2b 판을 닫으면 묻는다', (await bar(p).count()) === 1)
  await p.getByTestId('call-back-done').click({ timeout: 3000 }).catch(() => {})
  await p.getByTestId('appt-sheet').waitFor({ timeout: 3000 }).catch(() => {})
  check('F2c 결과 창이 열린다', await p.getByTestId('appt-memo').click({ timeout: 2000 }).then(() => true, () => false))
  await p.context().close()
}

/* F3 — 적던 말 지키기(네 번째 독립 검토) */
{
  // 오전 급한 전화가 오늘 오후 3시로 잡아 둔 통화를 끝내지 않는다 · 적다 닫고 · 다시 걸고 · 다른 약속을 닫아도 적던 말은 남는다
  const p = await open({ nextAction: '정기 통화 · 오후 3시', nextActionDueDate: '2027-02-10' })
  await p.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await phoneLink(p).click()
  await away(p)
  await p.getByTestId('call-back-done').click()
  await p.getByTestId('appt-sheet').waitFor()
  check('F3 오후 3시 통화는 그대로 두고 적는다', /오후 3시/.test(flat(await p.getByTestId('appt-sheet').innerText())) && (await p.getByTestId('appt-was-it').count()) === 1, flat(await p.getByTestId('appt-sheet').innerText()).slice(0, 300))
  await p.getByTestId('appt-memo').fill('사무실을 옮길까 하신대요')
  await p.keyboard.press('Escape')
  await bar(p).waitFor({ timeout: 3000 }).catch(() => {})
  check('F3b 적다 닫으면 이어서 적기', /적다 마셨어요/.test(flat(await bar(p).innerText())))
  await phoneLink(p).click()
  await away(p, 2)
  await p.getByTestId('call-back-done').click()
  check('F3c 다시 걸고 와도 적던 말이 그대로', (await p.getByTestId('appt-memo').inputValue()) === '사무실을 옮길까 하신대요', await p.getByTestId('appt-memo').inputValue())
  await p.keyboard.press('Escape')
  // 그 사이 오늘 통화 약속을 업체 화면에서 닫는다
  await p.goto(`${BASE}/ops/clients/${ID}?appt=done`, { waitUntil: 'networkidle' })
  await p.getByTestId('appt-memo').fill('정기 통화는 잘 마쳤어요')
  await p.getByTestId('appt-save').click()
  await p.waitForTimeout(600)
  const later = p.getByTestId('met-letter')
  if (await later.count()) await p.keyboard.press('Escape')
  await bar(p).waitFor({ timeout: 4000 }).catch(() => {})
  check('F3d 다른 약속을 정리해도 적던 말은 잊지 않는다', (await bar(p).count()) === 1 && /적다 마셨어요/.test(flat(await bar(p).innerText())))
  await p.context().close()
}

/* G */
{
  const p = await open(VISIT)
  await p.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await phoneLink(p).click()
  await away(p)
  await p.getByTestId('call-back-done').click()
  await p.getByTestId('appt-memo').fill('올해는 설비를 바꾸고 싶으시대요')
  await p.evaluate((k) => {
    const real = Storage.prototype.setItem
    window.__real = real
    Storage.prototype.setItem = function (key, v) {
      if (key === k) throw new DOMException('full', 'QuotaExceededError')
      return real.call(this, key, v)
    }
  }, K)
  await p.getByTestId('appt-save').click()
  await p.waitForTimeout(500)
  check('G1 저장이 실패하면 창과 적은 말이 남는다', (await p.getByTestId('appt-memo').inputValue()) === '올해는 설비를 바꾸고 싶으시대요' && (await calls(p)).length === 0)
  await p.evaluate(() => { Storage.prototype.setItem = window.__real })
  await p.getByTestId('appt-save').click()
  await p.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).activity?.some((a) => /통화 — 했어요/.test(a.text)), [K, ID])
  check('G2 다시 누르면 한 줄', (await calls(p)).length === 1)
  await p.getByTestId('met-letter-later').click({ timeout: 2500 }).catch(() => {})
  await p.getByRole('button', { name: '되돌리기' }).last().click()
  await p.waitForFunction(([k, i]) => !JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).activity?.some((a) => /통화 — 했어요/.test(a.text)), [K, ID])
  check('G3 되돌리기 — 통화 줄과 일기가 같이 사라진다 · 약속은 그대로', (await calls(p)).length === 0 && (await rec(p)).nextActionDueDate === '2027-02-17')
  await p.context().close()
}

check('Z 화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nqa:callback — ${pass} pass · ${fail} fail`)
process.exit(fail ? 1 : 0)
