/**
 * qa:greet — 새해 · 명절 인사(D-1044 · 연습 모드 · 외부 발송 0 · 문자 앱은 열지 않고 주소만 본다).
 *
 *   GR1 오늘 '새해 인사 n분'(12/30) → 창: 계약 고객 · 이야기 나눈 분은 켠 채 · 그 밖에는 접힌 채 꺼 둠 · 같은 분의 두 업체는 한 줄 · 한마디 · 광고 경고
 *   GR2 한 분씩 — 분마다 다른 글(올해 함께 끝낸 일) · 금액 0 · 고치기 · [처음 글로] · [복사] = 보이는 글 · 휴대폰은 [문자로 열기](번호 + 글)
 *   GR3 [보냈어요] → 두 기록 모두에 적힘 · 다음 분 · [되돌리기] → 앞 분으로 다시 · [건너뛰기] · 끝나면 남은 분 수
 *   GR4 새로 고쳐도 보낸 분은 ✓ · 고친 글 · 켜고 끈 것 그대로 · 칩 숫자 줄어듦 · [이번엔 안 보내기] → 칩 사라짐 → 되돌리기
 *   GR5 말로 '고객들한테 새해 인사 보내 줘' · '설 인사 보내자'(때가 아니어도 그 인사로) · 때가 아니면(3/20) 칩 0
 *   GR6 인사한 잠재고객을 다음 날 '다시 연락' 으로 또 권하지 않음 · 390/1440 넘침 0 · 단추 40px · 화면 오류 0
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
const TODAY = '2026-12-30'
const ago = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
const at = (n) => `${ago(n)}T03:00:00.000Z`
const base = (id, name, who, phone, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: phone, representativeName: who, status: 'active', nextAction: '', nextActionDueDate: '',
  contract: { signedAt: '2026-03-02', kind: 'service' }, services: {}, documents: {}, fees: [], activity: [], createdAt: at(300), updatedAt: at(0), ...over,
})
const met = (n) => ({ stage: 'm1done', movedAt: at(n), history: [{ at: at(n), from: 'lead', to: 'm1done' }] })
const CLIENTS = [
  base('c_a', '한솔테크(주)', '박한솔', '010-1111-2222', { services: { venture: { status: 'done', completedAt: at(60) } }, fees: [{ id: 'f1', serviceKey: null, kind: 'balance', label: '잔금', amount: 3000000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: ago(-20), receivedAt: null, note: '' }] }),
  base('c_b', '한솔물산', '박한솔', '010-1111-2222'),
  base('c_c', '가람정밀 주식회사 화성 제2공장', '이가람', '031-222-3333', { contract: { signedAt: '2024-05-01', kind: 'service' } }),
  base('c_l', '새빛상사', '최새빛', '010-3333-4444', { status: 'waiting', contract: {}, sales: met(40) }),
  base('c_x', '다온상회', '정다온', '010-5555-6666', { status: 'waiting', contract: {}, createdAt: at(50) }),
]
const seedOf = (clients) => `
  if (!localStorage.getItem('greet.seeded')) {
    localStorage.setItem('greet.seeded', '1');
    localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
    localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(clients))});
    localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
  }
`
const browser = await chromium.launch()
const errs = []
const shot = async (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) })
const over = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const stored = (page, id) => page.evaluate((x) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((c) => c.id === x), id)
const small = (loc) => loc.locator('button, a').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40).map((e) => `${e.textContent.trim().slice(0, 14)}:${Math.round(e.getBoundingClientRect().height)}`))
const until = async (fn, ms = 6000) => {
  const end = Date.now() + ms
  for (;;) {
    if (await fn()) return true
    if (Date.now() > end) return false
    await new Promise((r) => setTimeout(r, 80))
  }
}
const open = async (width, day = TODAY, clients = CLIENTS) => {
  const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, deviceScaleFactor: 2, isMobile: width < 600, hasTouch: width < 600, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx.addInitScript(seedOf(clients))
  const page = await ctx.newPage()
  await page.clock.setFixedTime(new Date(`${day}T10:00:00+09:00`))
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.goto(`${BASE}/`)
  return { ctx, page }
}
const sheet = (page) => page.getByTestId('greet-sheet')
const dialog = (page) => page.locator('[role=dialog]').filter({ has: sheet(page) })
const text = (page) => page.getByTestId('greet-text').inputValue()

/* ---------------- 휴대폰 390 ---------------- */
{
  const { ctx, page } = await open(390)
  const chip = page.getByTestId('today-greet').first()
  await chip.waitFor({ timeout: 15_000 })
  check("GR1 오늘 '새해 인사 3분'(같은 분의 두 업체는 한 분 · 연락한 적 없는 곳은 빼고)", (await chip.getAttribute('data-count')) === '3' && /새해 인사\s*3분/.test(await chip.innerText()), await chip.innerText())
  check('GR1 오늘 화면 넘침 0(390)', (await over(page)) <= 0, await over(page))
  await shot(page, '390-01-today')
  await chip.click()
  await sheet(page).waitFor()
  const row = (id) => sheet(page).locator(`[data-testid=greet-row][data-client=${id}]`)
  check('GR1 계약 고객 2 · 이야기 나눈 분 1 · 켠 채', (await page.getByTestId('greet-group-client').getAttribute('data-count')) === '2' && (await page.getByTestId('greet-group-talk').getAttribute('data-count')) === '1' && (await row('c_l').getAttribute('data-on')) === '1')
  const twinRow = sheet(page).locator('[data-testid=greet-row]').filter({ hasText: '한솔물산' })
  check('GR1 같은 분의 두 업체는 한 줄', (await twinRow.count()) === 1 && /한솔테크/.test(await twinRow.innerText()), await twinRow.allInnerTexts())
  check("GR1 '그 밖에' 는 접힌 채 · 펼치면 꺼 둔 채 까닭", (await row('c_x').count()) === 0)
  await page.getByTestId('greet-other').click()
  check('GR1 … 까닭 · 꺼짐', (await row('c_x').getAttribute('data-on')) === '0' && /아직 연락한 적 없음/.test(await row('c_x').innerText()), await row('c_x').innerText())
  await page.getByTestId('greet-extra').fill('무료 상담 이벤트 신청하세요')
  check('GR1 상품 이야기를 넣으면 광고 문자가 된다고 알림', await page.getByTestId('greet-ad').isVisible())
  await page.getByTestId('greet-extra').fill('')
  await page.getByTestId('greet-back-line').click()
  check("GR1 [+ 1월 4일(월)부터 …] 한 번에", (await page.getByTestId('greet-extra').inputValue()) === '1월 4일(월)부터 다시 연락드리겠습니다.' && !(await page.getByTestId('greet-ad').isVisible()), await page.getByTestId('greet-extra').inputValue())
  check('GR6 목록 단추 · 줄 40px 이상', (await small(dialog(page))).length === 0, await small(dialog(page)))
  await shot(page, '390-02-list')
  check('GR2 시작 단추에 몇 분인지', /3분께 한 분씩 보내기/.test(await page.getByTestId('greet-start').innerText()))
  await page.getByTestId('greet-start').click()
  // 한솔 → 순서와 상관없이 차례대로 넘기며 찾는다
  const seen = {}
  for (let i = 0; i < 3; i += 1) {
    const who = await page.getByTestId('greet-who').innerText()
    seen[who] = await text(page)
    if (i < 2) await page.getByTestId('greet-next').click()
  }
  const all = Object.values(seen)
  check('GR2 분마다 다른 글 · 올해 함께 끝낸 일 · 한마디가 맨 끝에', new Set(all).size === 3 && /올해 벤처인증 일을 함께 마무리할 수 있어 감사했습니다/.test(seen['박한솔 대표님']) && /하시는 사업에/.test(seen['박한솔 대표님']) && all.every((t) => t.endsWith('다시 연락드리겠습니다.')), seen)
  check('GR2 금액 · 받을 돈 이야기 0 · 이야기 나눈 분께 맡겨 주셨다고 하지 않음', all.every((t) => !/만원|입금|잔금/.test(t)) && !/맡겨/.test(seen['최새빛 대표님']) && /시간 내어 말씀 나눠/.test(seen['최새빛 대표님']), seen['최새빛 대표님'])
  await page.getByTestId('greet-prev').click()
  await page.getByTestId('greet-prev').click()
  // 박한솔까지
  const goTo = async (name) => {
    for (let i = 0; i < 4; i += 1) {
      if ((await page.getByTestId('greet-who').innerText()) === name) return true
      await page.getByTestId('greet-next').click()
    }
    return false
  }
  await goTo('박한솔 대표님')
  const before = await text(page)
  await page.getByTestId('greet-text').fill(`${before}\n늘 응원합니다.`)
  check('GR2 고치면 [처음 글로]', await page.getByTestId('greet-reset').isVisible())
  const href = await page.getByTestId('greet-sms').getAttribute('href')
  check('GR2 [문자로 열기] = 번호 + 고친 글 그대로', href === `sms:01011112222?&body=${encodeURIComponent(`${before}\n늘 응원합니다.`)}`, href)
  check('GR6 한 분 화면 단추 40px 이상 · 넘침 0', (await small(dialog(page))).length === 0 && (await over(page)) <= 0, await small(dialog(page)))
  await shot(page, '390-03-one')
  await page.getByTestId('greet-copy').click()
  check('GR2 [복사] = 보이는 글', (await page.evaluate(() => navigator.clipboard.readText())) === `${before}\n늘 응원합니다.`)
  const where = await page.getByTestId('greet-at').innerText()
  await page.getByTestId('greet-sent').click()
  check('GR3 [보냈어요] → 두 기록 모두에', await until(async () => (await stored(page, 'c_a')).notices?.['greet:2027-year'] === TODAY && (await stored(page, 'c_b')).notices?.['greet:2027-year'] === TODAY), [(await stored(page, 'c_a')).notices, (await stored(page, 'c_b')).notices])
  check('GR3 활동 기록 한 줄', (await stored(page, 'c_a')).activity.some((a) => /고객에게 안내 보냄 — 새해 인사/.test(a.text)))
  check('GR3 다음 분으로', await until(async () => !(await page.getByTestId('greet-at').isVisible().catch(() => false)) || (await page.getByTestId('greet-at').innerText()) !== where))
  await page.getByRole('button', { name: '되돌리기' }).first().click()
  check('GR3 [되돌리기] → 두 기록 모두 안 보낸 것으로', await until(async () => !(await stored(page, 'c_a')).notices?.['greet:2027-year'] && !(await stored(page, 'c_b')).notices?.['greet:2027-year']))
  // 되돌린 뒤 다시 — 고친 글이 남아 있다
  while (!(await page.getByTestId('greet-at').isVisible().catch(() => false)) || !/^1 /.test(await page.getByTestId('greet-at').innerText())) {
    if (await page.getByTestId('greet-prev').isVisible().catch(() => false)) await page.getByTestId('greet-prev').click()
    else {
      await page.getByTestId('greet-done').click()
      await page.getByTestId('greet-start').click()
    }
  }
  await goTo('박한솔 대표님')
  check('GR3 고친 글이 그대로 남음', /늘 응원합니다/.test(await text(page)))
  await page.getByTestId('greet-sent').click()
  await until(async () => !!(await stored(page, 'c_b')).notices?.['greet:2027-year'])
  // 남은 분은 건너뛴다
  for (let i = 0; i < 3 && (await page.getByTestId('greet-next').isVisible().catch(() => false)); i += 1) await page.getByTestId('greet-next').click()
  check('GR3 끝까지 넘기면 남은 분 수', /아직 안 보낸 분이 2분/.test(await page.getByTestId('greet-over').innerText()), await page.getByTestId('greet-over').innerText())
  await shot(page, '390-04-over')
  await page.reload()
  await page.getByTestId('today-greet').first().waitFor()
  check('GR4 새로 고친 뒤 칩은 2분', (await page.getByTestId('today-greet').first().getAttribute('data-count')) === '2')
  await page.getByTestId('today-greet').first().click()
  check('GR4 보낸 분은 ✓ 12/30 보냄 · 한마디 그대로', /12\/30 보냄/.test(await sheet(page).locator('[data-testid=greet-row]').filter({ hasText: '한솔물산' }).innerText()) && /다시 연락드리겠습니다/.test(await page.getByTestId('greet-extra').inputValue()))
  await shot(page, '390-05-list-after')
  await page.getByTestId('greet-skip').click()
  check('GR4 [이번엔 안 보내기] → 칩 사라짐', await until(async () => (await page.getByTestId('today-greet').count()) === 0))
  await page.getByRole('button', { name: '되돌리기' }).first().click()
  check('GR4 … 되돌리기 → 다시 보임', await until(async () => (await page.getByTestId('today-greet').count()) >= 1))
  await ctx.close()
}
/* ---------------- PC 1440 · 말 ---------------- */
{
  const { ctx, page } = await open(1440)
  await page.getByTestId('today-greet').first().waitFor({ timeout: 15_000 })
  await shot(page, '1440-01-today')
  await page.goto(`${BASE}/?ask=${encodeURIComponent('고객들한테 새해 인사 보내 줘')}`)
  check("GR5 말로 '고객들한테 새해 인사 보내 줘' → 창", await sheet(page).waitFor({ timeout: 15_000 }).then(() => true, () => false))
  check('GR5 주소에 여는 값이 남지 않음', !/greet=/.test(page.url()), page.url())
  await page.getByTestId('greet-start').click()
  check('GR2 PC 에는 [문자로 열기] 없이 [복사]', (await page.getByTestId('greet-sms').count()) === 0 && (await page.getByTestId('greet-copy').isVisible()))
  await shot(page, '1440-02-one')
  await page.keyboard.press('Escape')
  await page.goto(`${BASE}/?ask=${encodeURIComponent('설 인사 보내자')}`)
  await sheet(page).waitFor({ timeout: 15_000 })
  check('GR5 때가 아니어도 그 인사로', (await sheet(page).getAttribute('data-season')) === 'greet:2027-seol' && (await page.getByTestId('greet-skip').count()) === 0, await sheet(page).getAttribute('data-season'))
  await page.getByTestId('greet-start').click()
  check('GR5 설 인사 글', /설 명절/.test(await text(page)), await text(page))
  check('GR6 넘침 0(1440)', (await over(page)) <= 0)
  await ctx.close()
}
/* ---------------- 때가 아닐 때 · 다음 날 다시 연락 ---------------- */
{
  const a = await open(390, '2027-03-20')
  await a.page.getByTestId('home-ask').first().waitFor({ timeout: 15_000 }).catch(() => undefined)
  await a.page.waitForTimeout(800)
  check('GR5 때가 아니면 칩 0', (await a.page.getByTestId('today-greet').count()) === 0)
  await a.ctx.close()
  const greeted = CLIENTS.map((c) => (c.id === 'c_l' ? { ...c, notices: { 'greet:2027-year': '2026-12-30' }, activity: [{ id: 'a1', at: '2026-12-30T03:00:00.000Z', type: 'notice', text: '고객에게 안내 보냄 — 새해 인사', serviceKey: null }] } : c))
  const list = async (clients, day) => {
    const b = await open(390, day, clients)
    await b.page.goto(`${BASE}/?notices=1`)
    await b.page.waitForTimeout(1200)
    const t = await b.page.locator('[role=dialog]').allInnerTexts()
    await b.ctx.close()
    return t.join('\n')
  }
  check('GR6 인사 전에는 다시 연락할 곳으로 권함', /새빛상사/.test(await list(CLIENTS, '2026-12-31')))
  check('GR6 인사한 다음 날은 또 권하지 않음', !/새빛상사/.test(await list(greeted, '2026-12-31')))
}
check('화면 오류 0', errs.length === 0, errs.slice(0, 3))
await browser.close()
console.log(`qa:greet — 통과 ${pass} · 실패 ${fail}`)
process.exit(fail ? 1 : 0)
