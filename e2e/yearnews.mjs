/**
 * qa:yearnews — 올해 달라진 것(D-1079 · 연습 모드 · 외부 발송 0 · AI 는 진짜 서버 함수 대신 보낸 자료만 본다).
 *
 *   YN1 오늘(1/12) '올해 달라진 것 안내 n분' → 창: 무엇을 알릴지 칩(곳 수) · 처음에는 육아휴직 · 청년 AI 채용만 꺼진 채 · 해당되는 것이 없는 분은 목록에 없음
 *   YN2 한 분씩 — 22명 제조업은 중소기업 정책자금 · 3명 음식점은 소상공인 정책자금 · 직원 0명은 최저임금 없음 · 판정 · 예상 금액 0
 *   YN3 칩을 끄면 글에서 빠지고 새로 고쳐도 그대로 · [보냈어요] → 업체 기록 · 활동 기록 → [되돌리기]
 *   YN4 새해 인사가 남아 있으면(1/5) 인사가 먼저 · 다 보냈으면 제도 안내 · 3월에는 칩 0
 *   YN5 말 — '올해 최저임금 얼마야' 숫자 · 출처 한 장(AI 0) · '한솔테크에 해당되는 올해 달라진 거 뭐야' → 그 업체 문구 · '고객들한테 올해 달라진 거 알려 주자' → 창
 *   YN6 스레드 · 릴스 주제 칩에 '올해 …' 하나 → 사실 한 줄 · 출처 · AI 에 보낸 자료에 그 숫자 · 390/1440 넘침 0 · 40px · 화면 오류 0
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
const ago = (n) => new Date(Date.parse('2027-01-12T00:00:00Z') - n * 86_400_000).toISOString().slice(0, 10)
const at = (n) => `${ago(n)}T03:00:00.000Z`
const base = (id, name, who, phone, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: phone, representativeName: who, status: 'active', nextAction: '', nextActionDueDate: '',
  contract: { signedAt: '2026-03-02', kind: 'service' }, services: {}, documents: {}, fees: [], activity: [], createdAt: at(300), updatedAt: at(0), ...over,
})
const CLIENTS = [
  base('c_a', '한솔테크(주)', '박한솔', '010-1111-2222', { industry: '금속가공 제조업', employeeCount: '22', businessAddress: '경남 창원시 성산구 공단로 1', representativeBirth: '1962-05-01', establishedAt: '2011-03-02' }),
  base('c_b', '두리분식', '김두리', '010-2222-3333', { industry: '음식점업', employeeCount: '3', businessAddress: '서울 마포구 1' }),
  base('c_c', '혼자상사', '이혼자', '010-3333-4444', { industry: '도소매업', employeeCount: '0' }),
  base('c_d', '새봄약국', '정새봄', '010-4444-5555', { industry: '약국', employeeCount: '2' }),
]
const DAY = '2027-01-12'
const seedOf = (clients) => `
  if (!localStorage.getItem('yn.seeded')) {
    localStorage.setItem('yn.seeded', '1');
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
const open = async (width, day = DAY, clients = CLIENTS) => {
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
/** 모든 분의 글 — 처음부터 끝까지 넘기며 읽는다 */
const allTexts = async (page) => {
  const out = {}
  await page.getByTestId('greet-start').click()
  while (await page.getByTestId('greet-who').isVisible().catch(() => false)) {
    out[await page.getByTestId('greet-who').innerText()] = await text(page)
    await page.getByTestId('greet-next').click()
  }
  return out
}

for (const width of [390, 1440]) {
  const { ctx, page } = await open(width)
  const chip = page.getByTestId('today-greet').first()
  await chip.waitFor({ timeout: 15_000 })
  check(`YN1 오늘 '올해 달라진 것 안내 4분'(${width})`, /올해 달라진 것 안내\s*4분/.test(await chip.innerText()), await chip.innerText())
  check(`YN6 오늘 넘침 0(${width})`, (await over(page)) <= 0)
  await shot(page, `${width}-01-today`)
  await chip.click()
  await sheet(page).waitFor()
  const chips = (await page.getByTestId('greet-tell').innerText()).replace(/\s+/g, ' ')
  check(`YN1 알릴 것 칩 · 곳 수(${width})`, /최저임금 3곳/.test(chips) && /프리랜서 원천징수 4곳/.test(chips) && /중소기업 정책자금 1곳/.test(chips) && /소상공인 정책자금 2곳/.test(chips), chips)
  check(`YN1 육아휴직 · 청년 AI 채용 · 두루누리만 꺼진 채(${width})`, (await page.getByTestId('greet-tell').locator('[aria-pressed=false]').count()) === 3 && (await page.getByTestId('greet-tell-duru').getAttribute('aria-pressed')) === 'false' && (await page.getByTestId('greet-tell-childcare').getAttribute('aria-pressed')) === 'false' && (await page.getByTestId('greet-tell-aijob').getAttribute('aria-pressed')) === 'false')
  check(`YN6 창 넘침 0 · 작은 단추 0(${width})`, (await over(page)) <= 0 && (await small(dialog(page))).length === 0, await small(dialog(page)))
  await shot(page, `${width}-02-list`)
  const t = await allTexts(page)
  const of = (who) => t[Object.keys(t).find((k) => k.includes(who)) ?? ''] ?? ''
  check(`YN2 22명 제조업 — 최저임금 · 4대보험 · 2.2% · 중소기업 정책자금(${width})`, ['10,700원', '5.0%', '2.2%', '중소기업 정책자금', '매월 초'].every((x) => of('박한솔').includes(x)) && !/소상공인|육아휴직/.test(of('박한솔')), of('박한솔'))
  check(`YN2 3명 음식점 — 소상공인 정책자금 1월 26일(${width})`, of('김두리').includes('소상공인 정책자금') && of('김두리').includes('1월 26일') && !of('김두리').includes('중소기업 정책자금'), of('김두리'))
  check(`YN2 직원 없는 곳 — 최저임금 · 4대보험 없음(${width})`, !/최저임금|4대보험/.test(of('이혼자')) && of('이혼자').includes('2.2%'), of('이혼자'))
  check(`YN2 공고가 빼는 업종 — 정책자금 없음(${width})`, !of('정새봄').includes('정책자금') && of('정새봄').includes('10,700원'), of('정새봄'))
  check(`YN2 판정 · 예상 · 상품 말 0(${width})`, !/가능성|예상|추천|무료|할인|undefined|NaN/.test(Object.values(t).join('\n')))
  if (width === 390) {
    await page.getByTestId('greet-done').click()
    await page.getByTestId('greet-tell-insure').click()
    await page.getByTestId('greet-tell-childcare').click()
    await page.getByTestId('greet-start').click()
    check('YN3 끄면 빠지고 켜면 들어간다', !(await text(page)).includes('4대보험') && (await text(page)).includes('육아휴직'), await text(page))
    await shot(page, '390-03-one')
    const who = await page.getByTestId('greet-who').innerText()
    const id = CLIENTS.find((c) => who.includes(c.representativeName))?.id
    await page.getByTestId('greet-sent').click()
    check('YN3 [보냈어요] → 업체 기록 · 활동 기록', await until(async () => (await stored(page, id)).notices?.['greet:2027-law'] === DAY && /올해 달라진 것 안내/.test(JSON.stringify((await stored(page, id)).activity))), (await stored(page, id)).notices)
    await page.getByRole('button', { name: '되돌리기' }).first().click()
    check('YN3 [되돌리기] → 안 보낸 것으로', await until(async () => !(await stored(page, id)).notices?.['greet:2027-law']))
    await page.goto(`${BASE}/`)
    await page.getByTestId('today-greet').first().click()
    check('YN3 새로 고쳐도 켜고 끈 것 그대로', (await page.getByTestId('greet-tell-insure').getAttribute('aria-pressed')) === 'false' && (await page.getByTestId('greet-tell-childcare').getAttribute('aria-pressed')) === 'true')
  }
  await ctx.close()
}

/* ---------------- 인사가 먼저 · 2월 ---------------- */
{
  const a = await open(390, '2027-01-05')
  await a.page.getByTestId('today-greet').first().waitFor({ timeout: 15_000 })
  check('YN4 새해 인사가 남아 있으면 인사가 먼저', /새해 인사/.test(await a.page.getByTestId('today-greet').first().innerText()), await a.page.getByTestId('today-greet').first().innerText())
  await a.ctx.close()
  const done = CLIENTS.map((c) => ({ ...c, notices: { 'greet:2027-year': '2027-01-02' } }))
  const b = await open(390, '2027-01-05', done)
  await b.page.getByTestId('today-greet').first().waitFor({ timeout: 15_000 })
  check('YN4 다 보냈으면 제도 안내', /올해 달라진 것 안내\s*4분/.test(await b.page.getByTestId('today-greet').first().innerText()))
  await b.ctx.close()
  const c = await open(390, '2027-03-15')
  await c.page.waitForTimeout(1500)
  check('YN4 3월에는 제도 안내 칩 0(주주총회 준비가 뜰 수 있다)', !/올해 달라진/.test(await c.page.getByTestId('today-greet').first().innerText({ timeout: 300 }).catch(() => '')))
  await c.page.goto(`${BASE}/?greet=law`)
  check('YN4 2월에도 말 · 주소로는 열림', await sheet(c.page).waitFor({ timeout: 15_000 }).then(() => true, () => false))
  await c.ctx.close()
}

/* ---------------- 말 ---------------- */
for (const width of [390, 1440]) {
  const { ctx, page } = await open(width)
  let asked = 0
  await page.route('**/api/ai-assist', (r) => {
    asked += 1
    return r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":{"code":"off"}}' })
  })
  const ask = async (q) => {
    await page.goto(`${BASE}/?ask=${encodeURIComponent(q)}`)
    const card = page.locator('[data-kind][data-ok]').last()
    await page.getByTestId('cmd-title').last().waitFor({ timeout: 15_000 }).catch(() => undefined)
    await page.waitForTimeout(400)
    return card.innerText().catch(() => '')
  }
  const one = await ask('올해 최저임금 얼마야')
  check(`YN5 최저임금 한 장 — 숫자 · 출처(${width})`, ['10,700원', '2,236,300원', '제2026-60호'].every((x) => one.includes(x)), one)
  await shot(page, `${width}-04-ask`)
  const list = await ask('올해 뭐 달라졌어')
  check(`YN5 올해 달라진 것 모두(${width})`, /11가지/.test(list) && /가업승계/.test(list) && /프리랜서/.test(list), list)
  await shot(page, `${width}-05-list`)
  const mine = await ask('한솔테크에 해당되는 올해 달라진 거 뭐야')
  check(`YN5 그 업체 문구(${width})`, mine.includes('한솔테크') && mine.includes('10,700원') && /복사/.test(mine), mine)
  check(`YN5 AI 를 부르지 않는다(${width})`, asked === 0, asked)
  check(`YN6 말 화면 넘침 0(${width})`, (await over(page)) <= 0)
  await page.goto(`${BASE}/?ask=${encodeURIComponent('고객들한테 올해 달라진 거 알려 주자')}`)
  check(`YN5 고객에게 알리자 → 창(${width})`, await sheet(page).waitFor({ timeout: 15_000 }).then(() => true, () => false))
  await ctx.close()
}

/* ---------------- D-1087 만나서 할 말 ---------------- */
for (const width of [390, 1440]) {
  const lead = (id, name, who, extra) => base(id, name, who, '010-7777-8888', { contract: {}, status: 'lead', sales: { stage: 'meeting1', leadSource: '', meetings: [] }, ...extra })
  const { ctx, page } = await open(width, DAY, [
    lead('c_m', '한솔정밀(주)', '박한솔', { industry: '금속가공 제조업', employeeCount: '22', businessAddress: '경남 창원시 1', representativeBirth: '1962-05-01', establishedAt: '2011-03-02', decided: { 'scn.loan': { a: 'yes', at: at(3) } } }),
    lead('c_n', '새싹상사', '이새싹', { industry: '도소매업', employeeCount: '0' }),
  ])
  await page.goto(`${BASE}/sales/meeting?client=c_m&round=1`)
  const box = page.getByTestId('prep-news')
  await box.waitFor({ timeout: 15_000 })
  const head = (await box.innerText()).replace(/\s+/g, ' ')
  check(`YN7 미팅 준비 — 접힌 한 줄(${width})`, /올해 달라진 것 4가지/.test(head) && !/6월 30일/.test(head), head)
  await box.getByRole('button').first().click()
  await page.waitForTimeout(250)
  const body = (await box.innerText()).replace(/\s+/g, ' ')
  check(`YN7 펼치면 읽을 말 — 승계 갈림길 · 자기주식 · 청년 AI 채용 1/21 · 정책자금(${width})`, ['6월 30일이 갈림길', '배당으로 보고 과세', '1월 21일 오후 6시까지', '매월 초'].every((x) => body.includes(x)) && !/습니다|가능성|예상/.test(body), body)
  check(`YN7 넘침 0 · 작은 단추 0(${width})`, (await over(page)) <= 0 && (await small(box)).length === 0, await small(box))
  await box.scrollIntoViewIfNeeded()
  await shot(page, `${width}-07-prep`)
  await page.getByTestId('prep-news-copy').click()
  check(`YN7 [할 말 복사] = 보이는 말(${width})`, await until(async () => (await page.evaluate(() => navigator.clipboard.readText())).split('\n').filter((l) => l.startsWith('· ')).length === 4))
  await page.goto(`${BASE}/ops/clients/c_m?tab=smart&talk=1`)
  const sec = page.locator('[data-testid="talk-script-section"][data-id="news"]')
  await sec.waitFor({ timeout: 15_000 })
  check(`YN7 말하기 대본 — 같은 네 줄 · 여쭤볼 것 다음(${width})`, (await sec.locator('li').count()) === 4 && (await page.locator('[data-testid="talk-script-section"]').nth(2).getAttribute('data-id')) === 'news', await sec.innerText())
  await sec.scrollIntoViewIfNeeded()
  await shot(page, `${width}-08-talk`)
  await page.goto(`${BASE}/sales/meeting?client=c_n&round=1`)
  await page.getByTestId('prep-news').waitFor({ timeout: 15_000 })
  const small1 = (await page.getByTestId('prep-news').innerText()).replace(/\s+/g, ' ')
  check(`YN7 직원 없는 개인 — 급여 · 승계 이야기 0(${width})`, !/가업승계|급여|자기주식|청년/.test(small1) && /프리랜서/.test(small1), small1)
  await ctx.close()
}

/* ---------------- 글 주제 ---------------- */
for (const [path, p] of [['/marketing/threads', 'thr'], ['/marketing/shorts', 'sht']]) {
  const { ctx, page } = await open(390)
  await page.goto(`${BASE}${path}`)
  const chips = page.getByTestId(`${p}-qs-ours`)
  await chips.waitFor({ timeout: 15_000 })
  const news = chips.getByRole('button', { name: /^올해/ })
  check(`YN6 처음 셋 안에 '올해 …' 하나(${p})`, (await news.count()) === 1, await chips.innerText())
  await news.first().click()
  const note = await page.getByTestId(`${p}-qs-asked`).innerText().catch(() => '')
  check(`YN6 고르면 확인한 사실 한 줄 · 출처(${p})`, /\d/.test(note) && /제\d{4}-\d+호|법률/.test(note), note)
  check(`YN6 마케팅 화면 넘침 0(${p})`, (await over(page)) <= 0)
  await shot(page, `390-06-${p}`)
  await ctx.close()
}
check('화면 오류 0', errs.length === 0, errs.slice(0, 3))
await browser.close()
console.log(`qa:yearnews — 통과 ${pass} · 실패 ${fail}`)
process.exit(fail ? 1 : 0)
