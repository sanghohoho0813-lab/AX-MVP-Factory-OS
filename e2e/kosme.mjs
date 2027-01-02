/**
 * qa:kosme — D-1075 중진공 정책자금 2027년 공고로(연습 모드 · 외부 발송 0).
 *
 *   K1 [중진공 공고] 첫 탭 '내 업체' — 신청할 곳 · 확인할 곳 · 안 되는 곳 수 · 지난해 떨어진 곳 먼저 · 진행 중 · 업종 모르는 곳은 따로
 *   K2 자금 13가지(처음엔 이름만 → 누르면 한도 · 금리 · 기간) · 제한 15가지 · 제외 업종
 *   K3 줄을 누르면 그 업체 진단 → '중진공 2027년 공고로 보면' 칸 = 맞춤 추천 카드와 같은 글(D-618)
 *   K4 공고에 걸리는 업체는 추천 기관 순서에서 중진공이 빠짐
 *   K5 오늘 '먼저 제안할 것' 의 왜 지금 — 지난해 떨어진 곳 · 올해 첫 신청
 *   K8 말로 '중진공 신청할 수 있는 업체 어디야' → 같은 목록 · K9 진단 결과는 결론 · 올해 공고 · 1순위 기관만 펼치고 나머지는 접힘(390)
 *   K10 소상공인 자금(D-1078) — [소상공인] 으로 바꾸면 그 공고로 · 접수하는 날 · 진단 칸이 중진공보다 위 · 카드 · 말이 같은 글 · 약국은 둘 다 안 됨
 *   K6 2028년에는 이 표로 말하지 않는다 · K7 390 넘침 0 · 단추 40px · 화면 오류 0
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS ' : 'FAIL '} ${n}${c || d === undefined ? '' : ` ${String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700)}`}`)
}
const TODAY = '2027-01-04'
const at = (d) => `${d}T03:00:00.000Z`
const C = (id, name, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: '김대표', status: 'active', nextAction: '', nextActionDueDate: '', services: {}, documents: {}, fees: [], activity: [],
  createdAt: at('2026-06-01'), updatedAt: at('2026-12-01'), businessAddress: '경기도 화성시 동탄대로 1', industry: '금속가공 제조업', businessCategory: '제조업', establishedAt: '2022-03-02', employeeCount: '12', businessType: '법인', ...over,
})
const app = (over) => ({ id: 'a1', programName: '중진공 창업기업자금', institution: '중소벤처기업진흥공단', status: 'rejected', applyDueDate: '', submittedAt: '2026-09-01', resultAt: '2026-10-20', requestedAmount: null, approvedAmount: null, note: '', createdAt: at('2026-09-01'), updatedAt: at('2026-10-20'), ...over })
const CLIENTS = [
  C('open1', '한솔금속'),
  C('open2', '가람기계', { fundingApplications: [app({})] }),
  C('closed1', '나래유통', { industry: '생활용품 도매업', businessCategory: '도소매업', employeeCount: '2' }),
  C('closed2', '다온개발', { industry: '부동산 임대업', businessCategory: '부동산업', employeeCount: '9' }),
  C('check1', '라라정밀', { establishedAt: '2012-05-02' }),
  // D-1078 소상공인 — 매출이 늘었고 신용 812점
  C('small1', '두리분식', { industry: '분식점', businessCategory: '음식점업', businessType: 'individual', employeeCount: '2', businessAddress: '서울특별시 마포구 월드컵로 1', customFields: [{ id: 'f1', label: '매출 추이', value: '2025년 2억 1,000만원 · 2024년보다 +12%(부가세 과세표준)' }, { id: 'f2', label: '대표 신용점수', value: 'NICE 812점 · 2026-12-20 조회' }] }),
  C('small2', '새봄약국', { industry: '약국', businessCategory: '도소매업', businessType: 'individual', employeeCount: '2' }),
  C('busy1', '마루산업', { fundingApplications: [app({ status: 'reviewing', submittedAt: '2026-12-20', resultAt: null })] }),
  C('none1', '바다상사', { industry: '', businessCategory: '', establishedAt: '' }),
]
const seed = `
  if (!localStorage.getItem('axmvp.v1.operations_clients')) {
  localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
  localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
  localStorage.setItem('axmvp.v1.ops_journal_entries', '[]');
  localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
  }
`
const browser = await chromium.launch()
const errs = []
const open = async (viewport, touch = false, day = TODAY) => {
  const ctx = await browser.newContext({ viewport, ...(touch ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.clock.setFixedTime(new Date(`${day}T09:00:00+09:00`))
  await page.addInitScript(seed)
  return { ctx, page }
}
const go = async (page, p) => {
  await page.goto(BASE + p, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
}
const shot = async (page, n) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${n}.png`), fullPage: true })
const rows = (page) => page.getByTestId('kosme-client-row').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()))
const text = async (loc) => ((await loc.count()) ? (await loc.first().innerText()).replace(/\s+/g, ' ').trim() : '')

{
  const { ctx, page } = await open({ width: 1440, height: 1000 })
  await go(page, '/tools/policy-funding/notice')
  await page.getByTestId('kosme-clients').waitFor()
  check('K1 수 — 신청할 곳 2 · 진행 중 1 · 확인할 곳 1 · 안 되는 곳 4', (await text(page.getByTestId('kosme-clients').getByRole('group'))) === '신청할 곳 2 진행 · 받음 1 확인할 곳 1 안 되는 곳 4', await text(page.getByTestId('kosme-clients').getByRole('group')))
  const first = await rows(page)
  check('K1 지난해 떨어진 곳이 먼저 · 올해 다시', first[0]?.startsWith('가람기계') && first[0].includes('지난해 떨어짐 · 올해 다시') && first[1]?.includes('창업기업지원융자'), first)
  await shot(page, 'K1-1440')
  await page.getByTestId('kosme-group-closed').click()
  const closed = await rows(page)
  check('K1 안 되는 곳은 까닭 — 소상공인 · 제외 업종', closed.length === 4 && closed.some((r) => /나래유통.*소상공인/.test(r)) && closed.some((r) => /다온개발.*빠지는 업종/.test(r)), closed)
  await page.getByTestId('kosme-group-check').click()
  check('K1 확인할 곳 — 업력 7년 넘은 제조업은 무엇을 확인할지', /라라정밀/.test((await rows(page))[0] ?? '') && /시설 투자/.test((await rows(page))[0] ?? ''), await rows(page))
  check('K1 진행 중 · 업종 모르는 곳은 목록에 없음', !(await text(page.locator('main'))).includes('마루산업') && !(await text(page.locator('main'))).includes('바다상사'))

  await page.getByTestId('kosme-tab-funds').click()
  check('K2 자금 4가지부터', (await page.getByTestId('kosme-funds').locator('> li').count()) === 4)
  await page.getByTestId('kosme-row-startup').click()
  check('K2 누르면 한도 · 금리 · 기간', /한도.*억.*금리.*기간/.test(await text(page.getByTestId('kosme-fund-open'))), await text(page.getByTestId('kosme-fund-open')))
  await page.getByTestId('kosme-more-btn').click()
  check('K2 더 보기 → 13가지 · 출처', (await page.getByTestId('kosme-funds').locator('> li').count()) === 13 && /제2026-686호/.test(await text(page.getByTestId('kosme-common'))), await text(page.getByTestId('kosme-common')))
  await shot(page, 'K2-funds-1440')
  await page.getByTestId('kosme-tab-rules').click()
  await page.getByTestId('kosme-more-btn').click()
  check('K2 제한 15가지 · 부채비율', (await page.getByTestId('kosme-rules').locator('> li').count()) === 15 && (await page.getByTestId('kosme-debt').count()) === 1, await page.getByTestId('kosme-rules').locator('> li').count())
  await page.getByTestId('kosme-tab-industry').click()
  check('K2 제외 업종', (await page.getByTestId('kosme-industries').locator('> li').count()) >= 5)

  // K3
  await page.getByTestId('kosme-tab-clients').click()
  await page.getByTestId('kosme-client-row').nth(1).click()
  await page.waitForURL(/diagnosis\?client=open1/)
  await page.waitForTimeout(600)
  const run = page.getByRole('button', { name: '진단 결과 보기' })
  if (!(await page.getByTestId('kosme-card').count()) && (await run.count())) await run.first().click()
  await page.getByTestId('kosme-card').waitFor({ timeout: 8000 }).catch(() => undefined)
  const line = await text(page.getByTestId('kosme-line'))
  check('K3 진단 결과에 공고 칸', line.includes('창업기업지원융자') && /맡는 곳 중진공/.test(await text(page.getByTestId('kosme-card'))), { line, card: await text(page.getByTestId('kosme-card')) })
  if (SHOTS) await page.getByTestId('kosme-card').screenshot({ path: path.join(SHOTS, 'K3-card-1440.png') })
  await go(page, '/ops/clients/open1?tab=smart')
  await page.getByRole('button', { name: /모듈별 판정/ }).first().click()
  const card = page.locator('[data-testid="smart-insight"][data-key="policy-funding"]')
  await card.waitFor({ timeout: 8000 }).catch(() => undefined)
  const smart = await text(card)
  check('K3 맞춤 추천 카드도 같은 글 · 맡는 곳', !!line && smart.includes(line) && smart.includes('맡는 곳'), { line, smart })
  if (SHOTS) await card.screenshot({ path: path.join(SHOTS, 'K3-smart-1440.png') })

  // K4
  await go(page, '/tools/policy-funding/diagnosis?client=closed1')
  if (!(await page.getByTestId('kosme-card').count()) && (await run.count())) await run.first().click()
  await page.getByTestId('kosme-card').waitFor({ timeout: 8000 }).catch(() => undefined)
  check('K4 걸리는 업체 — 대상이 아님 · 번호', (await page.getByTestId('kosme-card').getAttribute('data-state').catch(() => '')) === 'closed' && (await text(page.getByTestId('kosme-stops'))).includes('공고 제한 ⑨'), await text(page.getByTestId('kosme-card')))
  if (SHOTS) await page.getByTestId('kosme-card').screenshot({ path: path.join(SHOTS, 'K4-closed-1440.png') })

  // K10 소상공인 — 같은 화면의 [소상공인] · 진단 칸 · 카드 · 말이 같은 글
  await go(page, '/tools/policy-funding/notice')
  await page.getByTestId('notice-of-semas').click()
  await page.getByTestId('kosme-clients').waitFor()
  await page.getByTestId('kosme-clients').getByRole('group').waitFor()
  // 중진공 숫자가 잠깐 남아 있는 사이에 읽지 않게 — 소상공인 숫자로 바뀔 때까지
  for (let i = 0; i < 20 && !/신청할 곳 1/.test(await text(page.getByTestId('kosme-clients').getByRole('group'))); i++) await page.waitForTimeout(100)
  check('K10 소상공인 수 — 신청할 곳 1 · 확인할 곳 1 · 안 되는 곳 1(직원 9명 임대업은 소상공인이 아니라 빠짐)', (await text(page.getByTestId('kosme-clients').getByRole('group'))) === '신청할 곳 1 확인할 곳 1 안 되는 곳 1', await text(page.getByTestId('kosme-clients').getByRole('group')))
  const sm = await rows(page)
  check('K10 먼저 열리는 자금의 접수 날 · 주소에 남음', /두리분식.*신용취약소상공인자금.*1\/11부터/.test(sm[0] ?? '') && page.url().includes('of=semas'), sm)
  await shot(page, 'K10-semas-1440')
  await page.getByTestId('kosme-tab-funds').click()
  check('K10 자금 4가지부터 · 접수 날', (await page.getByTestId('kosme-funds').locator('> li').count()) === 4 && (await text(page.getByTestId('semas-row-growth'))).includes('1/26부터'))
  await page.getByTestId('semas-row-weak').click()
  check('K10 누르면 어디에 내는지까지', /한도.*3천만.*신청.*직접대출/.test(await text(page.getByTestId('kosme-fund-open'))), await text(page.getByTestId('kosme-fund-open')))
  await page.getByTestId('kosme-more-btn').click()
  check('K10 더 보기 → 7가지 · 출처', (await page.getByTestId('kosme-funds').locator('> li').count()) === 7 && /제2026-705호/.test(await text(page.getByTestId('semas-common'))))
  await shot(page, 'K10-semas-funds-1440')
  await page.getByTestId('kosme-tab-rules').click()
  check('K10 제한', /체납/.test(await text(page.getByTestId('kosme-rules'))))
  await page.getByTestId('kosme-tab-industry').click()
  check('K10 제외 업종 — 약국 · 건설업은 없음', /약국/.test(await text(page.getByTestId('kosme-industries'))) && !/건설업/.test(await text(page.getByTestId('kosme-industries'))))
  await go(page, '/tools/policy-funding/diagnosis?client=small1')
  if (!(await page.getByTestId('semas-card').count()) && (await run.count())) await run.first().click()
  await page.getByTestId('semas-card').waitFor({ timeout: 8000 }).catch(() => undefined)
  const sline = await text(page.getByTestId('semas-line'))
  const order = await page.evaluate(() => { const a = document.querySelector('[data-testid=semas-card]'); const b = document.querySelector('[data-testid=kosme-card]'); return !!a && !!b && a.getBoundingClientRect().top < b.getBoundingClientRect().top })
  check('K10 진단 — 소상공인 칸이 중진공 칸보다 위 · 맡는 지역센터', sline === '성장촉진자금 · 신용취약소상공인자금 조건에 맞아요' && order && (await text(page.getByTestId('semas-card'))).includes('서울서대문센터'), { sline, order, card: await text(page.getByTestId('semas-card')) })
  if (SHOTS) await page.getByTestId('semas-card').screenshot({ path: path.join(SHOTS, 'K10-card-1440.png') })
  await go(page, '/ops/clients/small1?tab=smart')
  await page.getByRole('button', { name: /모듈별 판정/ }).first().click()
  await card.waitFor({ timeout: 8000 }).catch(() => undefined)
  const ssmart = await text(card)
  check('K10 맞춤 추천 카드도 같은 글 · 접수 날', !!sline && ssmart.includes(sline) && ssmart.includes('서울서대문센터') && ssmart.includes('신용취약소상공인자금 접수 1/11부터'), { sline, ssmart })
  await go(page, '/tools/policy-funding/diagnosis?client=small2')
  if (!(await page.getByTestId('semas-card').count()) && (await run.count())) await run.first().click()
  await page.getByTestId('semas-card').waitFor({ timeout: 8000 }).catch(() => undefined)
  check('K10 약국 — 둘 다 대상이 아님 · 번호 ⑥', (await page.getByTestId('semas-card').getAttribute('data-state').catch(() => '')) === 'closed' && (await text(page.getByTestId('semas-stops'))).includes('공고 제한 ⑥'), await text(page.getByTestId('semas-card')))

  // K5
  await go(page, '/')
  await page.waitForTimeout(1200)
  const today = await text(page.locator('main'))
  check('K5 오늘 왜 지금 — 지난해 떨어진 곳 · 올해 첫 신청 날', today.includes('지난해 떨어진 중진공 자금, 올해 다시 낼 수 있어요') && /중진공 \S+ 신청 1\/\d/.test(today), today.slice(Math.max(0, today.indexOf('먼저 제안')), today.indexOf('먼저 제안') + 700))
  await shot(page, 'K5-today-1440')
  // K8 말로
  await go(page, '/')
  const box = page.getByTestId('home-ask').locator('textarea').first()
  await box.fill('중진공 신청할 수 있는 업체 어디야')
  await box.press('Enter')
  await page.waitForTimeout(1500)
  const said = await text(page.locator('main'))
  await box.fill('소진공 신청할 수 있는 업체 어디야')
  await box.press('Enter')
  await page.waitForTimeout(1500)
  const said2 = await text(page.locator('main'))
  check('K10 말로 — 소상공인 자금 목록', said2.includes('올해 소상공인 자금에 신청할 업체 1곳') && said2.includes('두리분식') && said2.includes('1/11부터'), said2.slice(0, 900))
  check('K8 말로 물어도 같은 목록', said.includes('올해 중진공에 신청할 업체 2곳') && said.includes('가람기계'), said.slice(0, 900))
  await ctx.close()
}
{
  const { ctx, page } = await open({ width: 1440, height: 1000 }, false, '2028-01-05')
  await go(page, '/ops/clients/open1?tab=smart')
  check('K6 2028년에는 2027년 공고로 말하지 않는다', !/중진공 창업기업지원융자(\([^)]*\))? 조건에 맞아요/.test(await text(page.locator('main'))))
  await go(page, '/tools/policy-funding/notice')
  check('K6 공고 화면은 지난해 것이라고', (await text(page.locator('main'))).includes('지난해 공고'), await text(page.locator('main')))
  await ctx.close()
}
{
  const { ctx, page } = await open({ width: 390, height: 844 }, true)
  await go(page, '/tools/policy-funding/notice')
  await page.getByTestId('kosme-clients').waitFor()
  const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  await shot(page, 'K7-clients-390')
  const o1 = await over()
  await page.getByTestId('notice-of-semas').click()
  await page.getByTestId('kosme-clients').waitFor()
  await shot(page, 'K10-semas-390')
  await page.getByTestId('kosme-tab-funds').click()
  await shot(page, 'K10-semas-funds-390')
  check('K10 390 소상공인 넘침 0', (await over()) <= 0, await over())
  await page.getByTestId('notice-of-kosme').click()
  for (const t of ['funds', 'rules', 'industry']) {
    await page.getByTestId(`kosme-tab-${t}`).click()
    await shot(page, `K7-${t}-390`)
  }
  check('K7 390 넘침 0', o1 <= 0 && (await over()) <= 0, [o1, await over()])
  await page.getByTestId('kosme-tab-clients').click()
  const small = await page.locator('[data-testid="kosme-notice"] button, [data-testid="kosme-notice"] a').evaluateAll((els) => els.map((e) => [e.innerText.slice(0, 20), Math.round(e.getBoundingClientRect().height)]).filter((x) => x[1] < 40))
  check('K7 단추 40px', small.length === 0, small)
  await go(page, '/tools/policy-funding/diagnosis?client=open2')
  const run = page.getByRole('button', { name: '진단 결과 보기' })
  if (!(await page.getByTestId('kosme-card').count()) && (await run.count())) await run.first().click()
  await page.getByTestId('kosme-card').waitFor({ timeout: 8000 }).catch(() => undefined)
  check('K7 지난해 떨어진 곳 — 진단 칸에도', (await text(page.getByTestId('kosme-again'))).includes('10/20'), await text(page.getByTestId('kosme-card')))
  check('K7 390 진단 넘침 0', (await over()) <= 0, await over())
  if (SHOTS) await page.getByTestId('kosme-card').screenshot({ path: path.join(SHOTS, 'K7-card-390.png') })
  const where = await page.evaluate(() => ({ card: Math.round(document.querySelector('[data-testid=kosme-card]').getBoundingClientRect().top + scrollY), all: document.documentElement.scrollHeight, heads: [...document.querySelectorAll('main h2, main h3')].map((h) => `${Math.round(h.getBoundingClientRect().top + scrollY)} ${h.innerText.slice(0, 40)}`) }))
  check('K9 진단 결과 — 공고 칸이 추천 기관보다 위 · 아래 묶음은 접힘(390 전체 높이 9,000px 안)', where.card < 4200 && where.all < 9000, { card: where.card, all: where.all })
  await page.getByTestId('pf-fold-talk').click()
  check('K9 접은 묶음은 누르면 그대로', (await text(page.getByTestId('pf-orig'))).includes('서류 요청 체크리스트'))
  await ctx.close()
}
check('화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nkosme: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
