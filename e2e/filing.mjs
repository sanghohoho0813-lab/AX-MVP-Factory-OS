/**
 * qa:filing — 세금 신고 전 확인(D-1101 · 연습 모드 · 외부 발송 0 · 문자 앱은 열지 않는다).
 *
 *   FL1 2/20 오늘 '세금 신고 전 확인 n분' — 법인만(개인은 5월) · 근거 있는 고객만 → 창: 왜 이 고객인지 한 줄 · 세무사께 전할 글 · '나만 보기' 는 글 밖에 · 글에 금액 · 판정 0
 *   FL2 [복사] = 보이는 글 · [문자로 열기] · [보냈어요] → 그 업체에 신고서가 다루는 해로 적힘 → [되돌리기] → 다시
 *   FL3 [이번엔 안 보내기] → 칩이 다음 것으로 · 5/3 에는 개인이 다시(3월에 넘긴 것이 5월을 숨기지 않는다)
 *   FL4 업체 1년 일정표의 신고 줄 [열기] → 그 업체 글만 · 말로 '세금 신고 전에 확인할 고객 누구야' → 창
 *   FL5 보낸 곳은 신고가 끝난 4월 '지난해 서류 부탁' 에 신고서가 더해진다
 *   FL6 390/1440 넘침 0 · 단추 40px · 화면 오류 0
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
const TODAY = '2027-02-20'
const at = (d) => `${d}T03:00:00.000Z`
const base = (id, name, who, phone, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: phone, representativeName: who, status: 'active', notices: { 'greet:2026-agm': '2027-02-01' }, nextAction: '', nextActionDueDate: '',
  contract: { signedAt: '2026-03-02', kind: 'service' }, services: {}, documents: {}, fees: [], activity: [], createdAt: at('2026-03-02'), updatedAt: at('2027-02-01'), industry: '제조업', businessAddress: '충청북도 청주시 흥덕구 1', ...over,
})
const roster = (prev, cur) => ({
  id: 'tr-emp', toolKey: 'employment', title: '4대보험 명부 진단', verdict: 'none', verdictLabel: '', summary: '', deadlines: [], createdAt: at('2027-01-15'), publishedUpdateId: null,
  data: { tab: 'roster', headcountPast: { asOf: '2027-01-15', prev: { year: 2025, total: prev, youth: 1, actualMonths: 12 }, cur: { year: 2026, total: cur, youth: 2, actualMonths: 12 }, basis: 'history', counted: cur, excluded: { rel: 0, noEi: 0, noHire: 0, lostNoDate: 0 } } },
})
const CLIENTS = [
  base('c_a', '한빛정밀(주)', '김한빛', '010-1111-2222', { establishedAt: '2024-03-02', representativeBirth: '1992-05-05', customFields: [{ id: 'lab', group: 'growth', label: '기업부설연구소', value: '2025-03-10 인정' }], toolResults: [roster(6, 9)] }),
  base('c_b', '나래푸드', '이나래', '010-3333-4444', { businessNumber: '123-45-67890', establishedAt: '2024-06-01', representativeBirth: '1990-01-01', industry: '음식점업 · 한식' }),
  base('c_c', '가람상사(주)', '박가람', '031-222-3333'),
]
const seedOf = (clients) => `
  if (!localStorage.getItem('filing.seeded')) {
    localStorage.setItem('filing.seeded', '1');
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
const dialog = (page) => page.locator('[role=dialog]').filter({ has: page.getByTestId('greet-sheet') })
const text = (page) => page.getByTestId('greet-text').inputValue()
const chip = (page) => page.getByTestId('today-greet').first()

/* ---------------- 휴대폰 390 ---------------- */
{
  const { ctx, page } = await open(390)
  await chip(page).waitFor({ timeout: 15_000 })
  check("FL1 오늘 칩 '세금 신고 전 확인 1분' — 법인만 · 근거 있는 고객만", /세금 신고 전 확인\s*1분/.test((await chip(page).innerText()).replace(/\n/g, ' ')), await chip(page).innerText())
  await shot(page, '390-01-today')
  await chip(page).click()
  await sheet(page).waitFor()
  const row = sheet(page).locator('[data-testid=greet-row]')
  check('FL1 왜 이 고객인지 — 직원 늘어남 · 연구소 · 창업감면 · 3/31까지', (await row.count()) === 1 && /한빛정밀/.test(await row.innerText()) && /직원 늘어남 · 연구소 · 창업감면 · 3\/31까지/.test((await row.innerText()).replace(/\n/g, ' ')), await row.allInnerTexts())
  check('FL6 목록 단추 40px 이상 · 넘침 0', (await small(dialog(page))).length === 0 && (await over(page)) <= 0, await small(dialog(page)))
  await shot(page, '390-02-list')
  await page.getByTestId('greet-start').click()
  const t = await text(page)
  check('FL1 세무사께 그대로 전할 글', /\[세무사님께\] 한빛정밀\(주\) 2026년분 법인세 신고 때 확인 부탁드립니다/.test(t) && /6명에서 2026년 평균 9명으로 늘었습니다/.test(t) && /기업부설연구소가 있습니다\(2025년 인정\)/.test(t) && /2024년 3월에 사업을 시작했습니다/.test(t), t)
  check('FL1 글에 금액 · 감면율 · 된다는 말 0', !/만\s*원|%|가능성|대상입니다|환급/.test(t) && /세무사님 판단이 기준입니다/.test(t), t)
  const inner = await page.getByTestId('greet-inner').innerText()
  check("FL1 '나만 보기' — 우리가 센 금액은 글 밖에", /글에는 들어가지 않아요/.test(inner) && /약 [\d,]+만원/.test(inner), inner)
  const care = (await page.getByTestId('greet-care').innerText().catch(() => '')) ?? ''
  check('FL1b 보내기 전에 내가 볼 것 — 글 밖에 · 화면 말 없이', /연구노트/.test(care) && !care.split('\n').some((l) => l.trim() && t.includes(l.trim())), care)
  check('FL6 한 분 화면 단추 40px 이상 · 넘침 0', (await small(dialog(page))).length === 0 && (await over(page)) <= 0, await small(dialog(page)))
  await shot(page, '390-03-one')
  const href = await page.getByTestId('greet-sms').getAttribute('href')
  check('FL2 [문자로 열기] = 번호 + 보이는 글', href === `sms:01011112222?&body=${encodeURIComponent(t)}`, href)
  await page.getByTestId('greet-copy').click()
  check('FL2 [복사] = 보이는 글', (await page.evaluate(() => navigator.clipboard.readText())) === t)
  await page.getByTestId('greet-sent').click()
  check('FL2 [보냈어요] → 신고서가 다루는 해로 적힘', await until(async () => (await stored(page, 'c_a')).notices?.['greet:2026-tax'] === TODAY), (await stored(page, 'c_a')).notices)
  check('FL2 활동 기록 한 줄', (await stored(page, 'c_a')).activity.some((a) => /고객에게 안내 보냄 — 세금 신고 전 확인/.test(a.text)), (await stored(page, 'c_a')).activity)
  check('FL2 다 보낸 뒤 글', /세금 신고 전 확인을 다 보냈어요/.test(await page.getByTestId('greet-over').innerText()), await page.getByTestId('greet-over').innerText())
  await page.getByRole('button', { name: '되돌리기' }).first().click()
  check('FL2 [되돌리기] → 안 보낸 것으로', await until(async () => !(await stored(page, 'c_a')).notices?.['greet:2026-tax']))
  await page.keyboard.press('Escape')
  await until(async () => (await sheet(page).count()) === 0)
  await chip(page).click()
  await page.getByTestId('greet-skip').click()
  check("FL3 [이번엔 안 보내기] → 그 칩이 물러남", await until(async () => !/세금 신고/.test((await chip(page).innerText().catch(() => '')) ?? '')))
  await page.clock.setFixedTime(new Date('2027-05-03T10:00:00+09:00'))
  await page.reload()
  check('FL3 5월에는 개인 고객으로 다시 — 3월에 넘긴 것이 숨기지 않는다', await until(async () => /세금 신고 전 확인\s*1분/.test(((await chip(page).innerText().catch(() => '')) ?? '').replace(/\n/g, ' ')), 15_000), await chip(page).innerText().catch(() => ''))
  await chip(page).click()
  await page.getByTestId('greet-start').click()
  check('FL3 개인은 종합소득세 · 성실신고 6월 30일도', /2026년분 종합소득세 신고/.test(await text(page)) && /6월 30일까지/.test(await text(page)), await text(page))
  await ctx.close()
}

/* ---------------- 안 보내기 — 그때 본 업체만 ---------------- */
{
  const late = base('c_d', '새봄테크(주)', '최새봄', '010-7777-8888', { establishedAt: '2023-09-01', representativeBirth: '1991-02-02', customFields: [{ id: 'lab', group: 'growth', label: '기업부설연구소', value: '2024-06-01 인정' }] })
  const { ctx, page } = await open(390)
  await chip(page).waitFor({ timeout: 15_000 })
  await chip(page).click()
  await page.getByTestId('greet-skip').click()
  await until(async () => !/세금 신고/.test((await chip(page).innerText().catch(() => '')) ?? ''))
  await page.evaluate((c) => {
    const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify([...all, c]))
  }, late)
  await page.reload()
  check('FL3b 넘긴 뒤 새로 확인할 것이 생긴 업체는 다시 알린다 — 넘긴 업체는 빼고', await until(async () => /세금 신고 전 확인\s*1분/.test(((await chip(page).innerText().catch(() => '')) ?? '').replace(/\n/g, ' ')), 15_000), await chip(page).innerText().catch(() => ''))
  await ctx.close()
}

/* ---------------- 방금 다른 글을 드린 분 — 며칠 쉬었다가 ---------------- */
{
  const { ctx, page } = await open(390, TODAY, CLIENTS.map((c) => (c.id === 'c_a' ? { ...c, notices: { 'greet:2027-docs': '2027-02-19' } } : c)))
  await page.goto(`${BASE}/?greet=tax`)
  await sheet(page).waitFor({ timeout: 15_000 })
  const r = sheet(page).locator('[data-testid=greet-row][data-client=c_a]')
  const other = sheet(page).getByTestId('greet-group-other')
  if ((await r.count()) === 0 && (await other.count())) await other.locator('button').first().click()
  check('FL7 어제 서류를 부탁드린 분은 꺼 둔 채 · 언제부터인지', (await r.getAttribute('data-on')) === '0' && /2\/19 .*보냄 · 2\/22부터/.test((await r.innerText()).replace(/\n/g, ' ')), await r.innerText().catch(() => ''))
  await shot(page, '390-05-rest')
  await ctx.close()
}

/* ---------------- PC 1440 — 일정표 · 말 ---------------- */
{
  const { ctx, page } = await open(1440)
  await chip(page).waitFor({ timeout: 15_000 })
  await shot(page, '1440-01-today')
  await page.goto(`${BASE}/ops/clients/c_a?tab=smart&year=1`)
  await page.getByTestId('year-plan').waitFor({ timeout: 15_000 })
  await page.getByTestId('year-plan').locator('button, summary').filter({ hasText: /^\s*3월/ }).first().click()
  const line = page.locator("[data-testid=year-item]").filter({ hasText: /법인세 신고.*반영 확인/ }).first()
  const go = line.getByTestId('year-item-open').first()
  check('FL4 1년 일정표 신고 줄에 여는 단추', await until(async () => (await go.count()) > 0 && /greet=tax/.test((await go.getAttribute('href')) ?? ''), 8000), await go.getAttribute('href').catch(() => ''))
  await shot(page, '1440-02-yearplan')
  await go.click()
  check('FL4 그 업체 글만 열림', await sheet(page).waitFor({ timeout: 15_000 }).then(async () => (await sheet(page).locator('[data-testid=greet-row]').count()) === 1, () => false))
  check('FL4 주소에 여는 값이 남지 않음', !/greet=|only=/.test(page.url()), page.url())
  await page.getByTestId('greet-start').click()
  await shot(page, '1440-03-one')
  await page.keyboard.press('Escape')
  await page.goto(`${BASE}/?ask=${encodeURIComponent('세금 신고 전에 확인할 고객 누구야')}`)
  check('FL4 말로도 같은 창', await sheet(page).waitFor({ timeout: 15_000 }).then(() => true, () => false))
  await page.goto(`${BASE}/?ask=${encodeURIComponent('한빛정밀 법인세 신고 전에 세무사한테 전할 글 줘')}`)
  check('FL4 업체를 말하면 그 업체 것만', await sheet(page).waitFor({ timeout: 15_000 }).then(async () => until(async () => (await sheet(page).locator('[data-testid=greet-row]').count()) === 1 && /한빛정밀/.test(await sheet(page).innerText())), () => false))
  check('FL6 넘침 0(1440)', (await over(page)) <= 0)
  await ctx.close()
}

/* ---------------- 신고가 끝난 뒤 — 신고서 ---------------- */
{
  const told = CLIENTS.map((c) => (c.id === 'c_a' ? { ...c, notices: { 'greet:2026-tax': TODAY } } : c))
  const { ctx, page } = await open(390, '2027-04-12', told)
  await page.goto(`${BASE}/?greet=docs`)
  await sheet(page).waitFor({ timeout: 15_000 })
  const row = sheet(page).locator('[data-testid=greet-row][data-client=c_a]')
  check('FL5 지난해 서류 부탁에 신고서가 더해짐', /신고서/.test(await row.innerText()), await row.innerText())
  check('FL5 안 보낸 곳에는 신고서를 부탁하지 않는다', !/신고서/.test(await sheet(page).locator('[data-testid=greet-row][data-client=c_c]').innerText().catch(() => '')))
  await page.getByTestId('greet-start').click()
  for (let i = 0; i < 3 && !/한빛정밀/.test(await dialog(page).innerText()); i += 1) await page.getByTestId('greet-next').click()
  check('FL5 글 — 세무사 사무실에 무엇이라고 말하면 되는지', /세무조정계산서 — 2026년 결산/.test(await text(page)) && /법인세 신고서\(세무조정계산서\) 사본/.test(await text(page)), await text(page))
  await shot(page, '390-04-return')
  await ctx.close()
}
check('화면 오류 0', errs.length === 0, errs.slice(0, 3))
await browser.close()
console.log(`qa:filing — 통과 ${pass} · 실패 ${fail}`)
process.exit(fail ? 1 : 0)
