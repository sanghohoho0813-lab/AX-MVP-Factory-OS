/**
 * qa:renewoffer — D-1105 재계약 제안서 한 장(연습 모드 · 2027-02-10 고정).
 *
 *   R1 오늘 재계약 줄 — [재계약 제안서] 가 먼저 · 문구 · 보고서는 [다른 자료] 에 접힘
 *   R2 제안서 창 — 지금과 같은 1년 · 지금 금액에서 시작 · 함께한 일 · 앞으로 할 일은 골라 둔 채 접힘(판정 · 금액 지어냄 0)
 *   R3 금액 고치기 · 한 번 받는 비용 · 줄 켜고 끄기 · 직접 적기 → 보낼 글에 그대로(내부 글 · 수수료 0) · 닫았다 열어도 적던 것 남음
 *   R4 [카톡 글] = 보이는 글 · 저장됨 → [보냈어요] → 오늘 줄이 7일 쉼 · 되돌리기
 *   R5 7일 뒤 '재계약 제안서 보냄 — 어떻게 하기로 하셨는지'
 *   R6 [재계약했어요] — 제안의 기간 · 새 금액 · 한 번 받는 비용으로 열림 → 저장 → 달마다 받을 돈이 새 금액으로 · 지난 달 그대로 · 제안 지움
 *   R7 끝나는 날을 모르면 그 한 가지만 먼저 묻는다 · 계약 칸의 [재계약 제안서] · 말로
 *   R8 저장이 실패하면 적은 것 그대로 · 인쇄 종이에 화면 말 0
 *   R9 390 — 넘침 0 · 단추 40px · [문자로 열기]
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'
import { smsGood, smsOf } from './smsCheck.mjs'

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
const browser = await chromium.launch()
const errs = []
const open = async (day, phone = false) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.setFixedTime(new Date(`${day}T10:00:00+09:00`))
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate((k) => {
    const list = JSON.parse(localStorage.getItem(k))
    for (const c of list) {
      c.activity = [{ id: `a-${c.id}`, kind: 'document', text: '서류 받음', serviceKey: null, at: '2027-02-09T01:00:00Z' }]
      c.notes_list = []
      delete c.care
    }
    const h = list.find((c) => c.id === 'cli_hansol')
    h.notes = '수수료 300만원 협의(내부)'
    h.contactPhone = '010-2222-3333'
    h.contract = { signedAt: '2026-03-02', kind: 'cash', cashAmount: 3_300_000, policies: [], note: '', endsAt: '2027-03-01' }
    h.fees = Array.from({ length: 12 }, (_, i) => {
      const y = i < 10 ? 2026 : 2027
      const m = ((i + 2) % 12) + 1
      const ym = `${y}-${String(m).padStart(2, '0')}`
      return { id: `fee_g1_${ym.replace('-', '')}`, serviceKey: null, kind: 'interim', label: `자문료 ${m}월분`, amount: 330_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: `${ym}-25`, receivedAt: i < 11 ? `${ym}-25` : null, note: '', addedAt: '2026-03-02T00:00:00Z', monthly: 'g1' }
    })
    h.services = { ...h.services, venture: { ...(h.services?.venture ?? {}), status: 'done', completedAt: '2026-09-10T00:00:00Z' } }
    localStorage.setItem(k, JSON.stringify(list))
  }, K)
  return page
}
const rec = (p, id = 'cli_hansol') => p.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i), [K, id])
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const careRow = async (p) => {
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })
  const row = p.locator('[data-testid="care-row"][data-client="cli_hansol"]')
  if (!(await row.isVisible().catch(() => false))) await p.getByTestId('today-care').getByRole('button').first().click({ timeout: 4000 }).catch(() => {})
  return row
}
const T = (p) => (id) => p.getByTestId(id)

/* ── 1440 ── */
const page = await open('2027-02-10')
const $ = T(page)
const row = await careRow(page)
await row.waitFor()
check('R1a 재계약 줄 — [재계약 제안서] · [재계약했어요] · [연락했어요] 가 먼저', (await row.getByTestId('care-offer').count()) === 1 && (await row.getByTestId('care-renewed').count()) === 1 && (await row.getByTestId('care-kakao').count()) === 0)
await row.getByTestId('care-more').click()
check('R1b 문구 · 성과 보고서 · 1년 일정표는 [다른 자료] 안에', (await row.getByTestId('care-kakao').count()) === 1 && (await row.getByTestId('care-report').count()) === 1)
await shot(page, '01-row')
await row.getByTestId('care-offer').click()
await $('renew-offer').waitFor()
check('R2a 새 계약은 끝나는 다음 날부터 · 지금과 같은 1년', (await $('renew-offer').getAttribute('data-from')) === '2027-03-02' && (await $('renew-offer').getAttribute('data-end')) === '2028-03-01' && !page.url().includes('renew='))
check('R2b 지금 받는 금액에서 시작', (await $('renew-monthly-amount').inputValue()).replace(/\D/g, '') === '330000' || /33만/.test(await $('renew-monthly-amount').inputValue()), await $('renew-monthly-amount').inputValue())
check('R2c 함께한 일 · 앞으로 할 일은 접힌 채 몇 줄 넣었는지만', (await $('renew-line').count()) === 0 && /줄 넣음/.test(await $('renew-group-done').innerText()) && /줄 넣음/.test(await $('renew-group-next').innerText()), [await $('renew-group-done').innerText(), await $('renew-group-next').innerText()])
await shot(page, '02-sheet')
await $('renew-monthly-amount').fill('40만')
await $('renew-monthly-amount').blur()
await $('renew-once-add').click()
await page.getByLabel('비용 이름 1').fill('가업승계 계획 세우기')
await page.getByLabel('금액 1', { exact: true }).fill('500만')
await page.getByLabel('금액 1', { exact: true }).blur()
await $('renew-open-done').click()
const doneLines = await $('renew-group-done').getByTestId('renew-line').allInnerTexts()
check('R3a 함께한 일 — 기록에서(벤처인증 마무리)', doneLines.some((x) => /벤처인증.* 마무리 \(2026년 9월\)/.test(x)), doneLines)
await $('renew-add-done').fill('대표님 은행 상담에 같이 다녀옴')
await $('renew-add-done-go').click()
await $('renew-open-next').click()
const nextLines = await $('renew-group-next').getByTestId('renew-line').evaluateAll((l) => l.map((e) => `${e.dataset.on} ${e.textContent}`))
console.log('   앞으로 할 일:', nextLines.slice(0, 14).join(' / '))
check('R3b2 세금 신고 · 자금 신청을 우리가 해 드린다고 읽히지 않는다', !nextLines.some((x) => /(신고|신청)$/.test(x)), nextLines)
check('R3b 앞으로 할 일 — 새 계약 기간 안의 것만 · 켠 것 8줄 안', nextLines.filter((x) => x.startsWith('1')).length <= 8 && !nextLines.some((x) => /2027년 2월/.test(x)))
await $('renew-peek-toggle').click()
const text = await $('renew-text').innerText()
check('R3c 보낼 글 — 기간 · 새 금액 · 한 번 받는 비용 · 직접 적은 줄', /2027년 3월 2일 ~ 2028년 3월 1일 \(1년\)/.test(text) && /자문료: 매달 40만원/.test(text) && /가업승계 계획 세우기: 500만원/.test(text) && text.includes('- 대표님 은행 상담에 같이 다녀옴'), text)
check('R3d 글에 내부 글 · 수수료 · 가능성 · 화면 말 0', !/수수료|협의\(내부\)|가능성|눌러|모듈|판정|받을 수 있/.test(text), text)
await shot(page, '03-filled')
await page.keyboard.press('Escape')
await $('renew-offer').waitFor({ state: 'detached' })
await page.goto(BASE + '/ops/clients/cli_hansol?renew=1', { waitUntil: 'networkidle' })
await $('renew-offer').waitFor()
await $('renew-peek-toggle').click()
check('R3e 닫았다 열어도 적던 것이 남는다', (await $('renew-text').innerText()) === text, await $('renew-text').innerText())
await $('renew-copy').click()
await page.waitForTimeout(500)
check('R4a [카톡 글] = 보이는 글', (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '') === text)
const r4 = await rec(page)
check('R4b 기간 · 금액이 업체 기록에', r4.contract.renewal?.monthly?.[0]?.amount === 400000 && r4.contract.renewal?.once?.[0]?.amount === 5000000 && r4.contract.renewal?.end === '2028-03-01' && !(r4.notices ?? {})['renew:2027-03-01'], r4.contract.renewal)
await $('renew-sent').click()
await $('renew-offer').waitFor({ state: 'detached' })
check('R4c [보냈어요] → 그 계약의 재계약 제안으로 기록', (await rec(page)).notices?.['renew:2027-03-01'] === '2027-02-10')
const gone = await careRow(page)
check('R4d 오늘 줄은 7일 쉰다', (await gone.count()) === 0)
// 인쇄 종이
await page.goto(BASE + '/ops/clients/cli_hansol?renew=1', { waitUntil: 'networkidle' })
await $('renew-offer').waitFor()
const paper = await page.locator('[data-testid="renew-paper"]').evaluate((e) => e.textContent)
check('R8a 종이 — 제목 · 새 기간 · 비용 · 화면 말 0', /재계약 제안서/.test(paper) && /매달 40만원/.test(paper) && !/펼쳐|눌러|켜기|줄 넣음|수수료/.test(paper), paper)
if (SHOTS) {
  await page.emulateMedia({ media: 'print' })
  await page.screenshot({ path: `${SHOTS}/04-paper.png`, fullPage: true })
  await page.emulateMedia({ media: 'screen' })
}
// 저장 실패
await page.evaluate(() => { const o = Storage.prototype.setItem; window.__o = o; Storage.prototype.setItem = function (k, v) { if (k === 'axmvp.v1.operations_clients') throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v) } })
await $('renew-words').fill('저장이 안 될 때 적은 말')
await $('renew-copy').click()
await page.waitForTimeout(500)
check('R8b 저장이 실패하면 알리고 적은 것은 그대로', (await $('renew-words').inputValue()) === '저장이 안 될 때 적은 말' && (await page.getByText(/저장하지 못했|저장 공간/).count()) > 0)
await page.evaluate(() => { Storage.prototype.setItem = window.__o })
await page.keyboard.press('Escape')

// R5 7일 뒤
await page.clock.setFixedTime(new Date('2027-02-17T10:00:00+09:00'))
const again = await careRow(page)
await again.waitFor()
const againText = await again.innerText()
check("R5 7일 뒤 '2/10 재계약 제안서 보냄 — 어떻게 하기로 하셨는지' · 만들어 둔 제안 한 줄", /2\/10 재계약 제안서 보냄 — 어떻게 하기로 하셨는지/.test(againText) && /만들어 둔 제안 — 1년 · 매달 40만원 \+ 500만원/.test(againText), againText)
await shot(page, '05-again')
// R6 재계약했어요
await again.getByTestId('care-renewed').click()
await $('renew-sheet').waitFor()
check('R6a 재계약 창이 제안의 기간 · 새 금액 · 한 번 받는 비용으로', (await $('renew-end').inputValue()) === '2028-03-01' && /40만|400,?000/.test(await $('renew-price').inputValue()) && /지금은 33만원/.test(await $('renew-sheet').innerText()) && (await $('renew-once').count()) === 1, await $('renew-sheet').innerText())
await $('renew-once-due').fill('2027-03-10')
await shot(page, '06-renewed')
await $('renew-save').click()
await $('renew-sheet').waitFor({ state: 'detached' })
const done = await rec(page)
const months = done.fees.filter((f) => f.monthly === 'g1')
const by = (ym) => months.find((f) => f.id.endsWith(ym.replace('-', '')))
check('R6b 새 기간 · 새 금액은 새 계약의 달부터 · 지난 달은 그대로 · 한 벌', done.contract.endsAt === '2028-03-01' && by('2027-02')?.amount === 330000 && by('2027-03')?.amount === 400000 && by('2028-02')?.amount === 400000 && months.length === 24, [done.contract, months.map((f) => `${f.id}:${f.amount}`)])
check('R6c 한 번 받는 비용은 받을 돈 한 줄 · 제안은 지움', done.fees.filter((f) => f.label === '가업승계 계획 세우기' && f.amount === 5000000 && f.dueDate === '2027-03-10').length === 1 && !done.contract.renewal, done.fees.slice(-2))
check('R6d 오늘 줄은 빠진다', (await (await careRow(page)).count()) === 0)
// R7 끝나는 날 모름 · 계약 칸 · 말로
await page.goto(BASE + '/ops/clients/cli_daum?renew=1', { waitUntil: 'networkidle' })
await $('renew-need-end').waitFor()
check('R7a 끝나는 날을 모르면 그 한 가지만 묻는다', (await $('renew-offer').count()) === 0)
await page.getByLabel('지금 계약이 끝나는 날').fill('2027-03-31')
await $('renew-end-save').click()
await $('renew-offer').waitFor()
check('R7b 적으면 계약 칸에 들어가고 이어서 제안서로', (await $('renew-offer').getAttribute('data-from')) === '2027-04-01' && (await rec(page, 'cli_daum')).contract.endsAt === '2027-03-31')
await page.keyboard.press('Escape')
await page.goto(BASE + '/ops/clients/cli_daum?tab=overview', { waitUntil: 'networkidle' })
if (!(await $('contract-card').first().isVisible().catch(() => false))) await $('fold-contract').locator('button, summary').first().click()
await $('contract-renew-offer').first().click()
await $('renew-offer').waitFor()
check('R7c 계약 칸의 [재계약 제안서] 도 같은 창', (await $('renew-offer').count()) === 1)
await page.keyboard.press('Escape')
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
const box = page.getByTestId('home-ask').getByRole('textbox').first()
await page.getByTestId('home-ask').click().catch(() => undefined)
await box.fill('다움에너지 재계약 제안서 만들어 줘')
await box.press('Enter')
await $('renew-offer').waitFor({ timeout: 8000 }).catch(() => {})
check("R7d '다움에너지 재계약 제안서 만들어 줘' → 그 창", (await $('renew-offer').count()) === 1 && /cli_daum/.test(page.url()), page.url())

/* ── 390 ── */
const m = await open('2027-02-10', true)
const $m = T(m)
const mrow = await careRow(m)
await mrow.waitFor()
await mrow.scrollIntoViewIfNeeded()
const h = (loc) => loc.evaluateAll((l) => l.filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().height)))
check('R9a 390 오늘 줄 — 넘침 0 · 단추 40px', (await over(m)) <= 0 && (await h(mrow.locator('button, a'))).every((x) => x >= 40), await h(mrow.locator('button, a')))
await shot(m, 'm1-row')
await mrow.getByTestId('care-offer').click()
await $m('renew-offer').waitFor()
await m.waitForTimeout(400)
await shot(m, 'm2-sheet')
await $m('renew-open-done').click()
await $m('renew-open-next').click()
await $m('renew-once-add').click()
await m.waitForTimeout(200)
check('R9b 390 제안서 창 — 넘침 0 · 단추 40px', (await over(m)) <= 0 && (await $m('renew-offer').evaluate((e) => e.scrollWidth - e.clientWidth)) <= 0 && (await h($m('renew-offer').locator('button'))).every((x) => x >= 40), await h($m('renew-offer').locator('button')))
await shot(m, 'm3-open')
await $m('renew-peek-toggle').click()
const mtext = await $m('renew-text').innerText()
const sms = await smsOf(m, 'renew-sms')
check('R9c [문자로 열기] = 보이는 글', smsGood(sms, mtext) && sms.to === '01022223333', sms)
check('R9 JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nqa:renewoffer ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
