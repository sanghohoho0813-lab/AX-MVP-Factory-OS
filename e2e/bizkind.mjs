/**
 * qa:bizkind — D-1100 업종 바로 읽기(연습 모드 · 외부 발송 0).
 *
 *   B1 사업자등록증의 업태 · 종목만 있는 업체를 창업감면으로 열면 업종이 채워져 있다 — 카페는 카페로 · 미용실 · 실내건축 · 방문요양 · 통신판매는 대상으로
 *   B2 대상이 아닌 업종(카페)은 대상이라고 하지 않고 까닭을 말한다 · 대상 업종은 막지 않는다 · 맞춤 추천 카드도 같은 글
 *   B3 대상인 것과 아닌 것이 섞였으면 묻는다 · [다른 업종 보기] → 모두 · 고르면 그대로 남는다
 *   B4 예전에 '음식점업' 으로 저장된 카페 → 카페로 · 사람이 고른 것은 건드리지 않는다
 *   B6 서울 청년 창업(법인세 50% 감면) — 취득세가 안 된다고 종합이 '어려워 보입니다' 가 되지 않는다 · 카드도 같은 글 · 음식점 · 미용실은 취득세 목록에 없다고 따로
 *   B5 390 · 1440 넘침 0 · 화면 오류 0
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
  console.log(`${c ? 'PASS ' : 'FAIL '} ${n}${c || d === undefined ? '' : ` ${String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900)}`}`)
}
const at = (d) => `${d}T03:00:00.000Z`
const C = (id, name, category, item, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: '김대표', status: 'active', nextAction: '', nextActionDueDate: '', services: {}, documents: {}, fees: [], activity: [], fundingApplications: [],
  createdAt: at('2026-06-01'), updatedAt: at('2026-12-01'), businessAddress: '충청남도 천안시 서북구 1', businessCategory: category, businessItem: item, industry: '', businessNumber: '123-45-67890', representativeBirth: '1985-03-02', establishedAt: '2025-05-10', employeeCount: '3명', ...over,
})
const CLIENTS = [
  C('k1', '모퉁이커피', '음식점업', '커피전문점'),
  C('k2', '하루미용실', '서비스업', '미용실'),
  C('k3', '바른인테리어', '건설업', '실내건축공사업'),
  C('k4', '온누리방문요양', '보건업 및 사회복지 서비스업', '방문요양서비스'),
  C('k5', '담다마켓', '소매업', '전자상거래업'),
  C('k6', '우리정밀임대', '제조업, 부동산업', '금속부품, 임대'),
  C('k7', '성수금속공방', '제조업', '금속제품', { businessAddress: '서울특별시 성동구 성수동 1', representativeBirth: '1995-03-02' }),
]
const seed = `
  if (!localStorage.getItem('axmvp.v1.operations_clients')) {
  localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
  localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
  localStorage.setItem('axmvp.v1.ops_journal_entries', '[]');
  localStorage.setItem('axmvp.fold.all', 'open');
  localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
  }
`
const browser = await chromium.launch()
const errs = []
const open = async (w) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: w > 900 ? 1000 : 800 }, ...(w < 900 ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.clock.setFixedTime(new Date('2027-03-02T09:00:00+09:00'))
  await page.addInitScript(seed)
  return { ctx, page }
}
const go = async (page, p) => {
  await page.goto(BASE + p, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
}
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const shot = async (page, name) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }))
const industry = (page) => page.locator('[data-testid="startup-answered"][data-key="industry"]')
const allQ = async (page) => {
  const b = page.getByTestId('startup-show-all')
  if (await b.count()) await b.click()
}
const judge = async (page) => {
  await allQ(page)
  const form = page.getByRole('button', { name: '완전 신규 창업', exact: true }).first()
  if (await form.count()) await form.click()
  await page.getByRole('button', { name: '1분 판정하기' }).first().click()
  await page.getByTestId('startup-tax-oneline').waitFor({ timeout: 8000 }).catch(() => undefined)
  return flat(await page.getByTestId('startup-tax-oneline').innerText().catch(() => ''))
}

for (const [w, tag] of [[390, '390'], [1440, '1440']]) {
  const { ctx, page } = await open(w)
  for (const [id, value, label] of [['k1', 'cafe_bar', '카페 · 주점'], ['k2', 'beauty', '미용실'], ['k3', 'construction', '건설'], ['k4', 'welfare', '요양'], ['k5', 'online_sales', '온라인 판매']]) {
    await go(page, `/tools/startup-tax/judge?client=${id}`)
    const got = { v: await industry(page).getAttribute('data-value').catch(() => ''), t: flat(await industry(page).innerText().catch(() => '')) }
    check(`B1 ${tag} ${label} — 업태 · 종목만으로 업종이 채워져 있다`, got.v === value && got.t.includes(label), got)
  }
  await go(page, '/tools/startup-tax/judge?client=k1')
  const cafe = await judge(page)
  const body = flat(await page.locator('main').innerText())
  check(`B2 ${tag} 카페 — 대상이라고 하지 않고 까닭을 말한다`, /커피전문점/.test(body) && !/가능성 높음/.test(cafe), { cafe, body: body.slice(0, 600) })
  check(`B5 ${tag} 넘침 0`, (await wide(page)) <= 1, await wide(page))
  await shot(page, `B2-cafe-${tag}`)
  await go(page, '/tools/startup-tax/judge?client=k2')
  const hair = await judge(page)
  check(`B2b ${tag} 미용실 — 업종 때문에 막지 않는다`, hair.length > 5 && !/업종이 아니|대상 업종이 아|업종 확인/.test(hair), hair)
  await shot(page, `B2-hair-${tag}`)
  check(`B6 ${tag} 미용실 — 취득세 · 재산세 목록에는 없다고 따로 알린다`, /취득세 · 재산세 창업감면 업종 목록/.test(flat(await page.getByTestId('startup-tax-alerts').innerText().catch(() => ''))))
  await go(page, '/tools/startup-tax/judge?client=k7')
  const seoul = await judge(page)
  const rate = flat(await page.getByTestId('startup-tax-rate').innerText().catch(() => ''))
  check(`B6b ${tag} 서울 청년 창업 — 감면율 50% · 종합은 '어려워 보입니다' 가 아니다`, /50%/.test(rate) && seoul.length > 5 && !/어려워/.test(seoul), { seoul, rate })
  await shot(page, `B6-seoul-${tag}`)
  for (const [id, line] of [['k1', cafe], ['k2', hair], ['k7', seoul]]) {
    await go(page, `/ops/clients/${id}?tab=smart`)
    await page.waitForTimeout(900)
    const card = flat(await page.locator('[data-testid="smart-insight"][data-key="startup-tax"]').first().innerText().catch(() => ''))
    check(`B2c ${tag} ${id} 맞춤 추천 카드 = 판정기의 한 줄`, line.length > 5 && card.includes(line), { line, card: card.slice(0, 300) })
  }

  await go(page, '/tools/startup-tax/judge?client=k6')
  check(`B3 ${tag} 섞인 업종은 채우지 않는다`, (await industry(page).count()) === 0)
  await allQ(page)
  const start = page.getByRole('button', { name: '완전 신규 창업', exact: true }).first()
  if (await start.count()) await start.click()
  const group = page.getByTestId('startup-more-industry')
  await group.scrollIntoViewIfNeeded()
  const before = await page.locator('form section, form > div').filter({ has: group }).first().getByRole('button').count()
  await shot(page, `B3-first-${tag}`)
  await group.click()
  const sec = page.locator('form section, form > div').filter({ has: page.getByRole('button', { name: 'PC방 · 노래방', exact: true }) }).first()
  check(`B3b ${tag} 처음엔 여덟 가지 · [다른 업종 보기] 로 모두`, before === 9 && (await sec.getByRole('button').count()) > 25, { before, all: await sec.getByRole('button').count() })
  check(`B5b ${tag} 모두 편 채 넘침 0`, (await wide(page)) <= 1, await wide(page))
  await shot(page, `B3-all-${tag}`)
  await page.getByRole('button', { name: '장비 · 차량 임대', exact: true }).click()
  await page.waitForTimeout(300)
  await go(page, '/tools/startup-tax/judge?client=k6')
  check(`B3c ${tag} 고른 업종은 다시 열어도 그대로`, (await industry(page).getAttribute('data-value').catch(() => '')) === 'rental')

  // 예전 판에서 저장된 답
  await page.evaluate(() => {
    const key = 'axmvp.tools.startupTax.client.'
    const old = JSON.parse(localStorage.getItem(`${key}k1`))
    delete old.industryPicked
    localStorage.setItem(`${key}k1`, JSON.stringify({ ...old, industry: 'restaurant' }))
    localStorage.setItem(`${key}k3`, JSON.stringify({ ...old, industry: 'manufacturing', industryPicked: true }))
  })
  await go(page, '/tools/startup-tax/judge?client=k1')
  check(`B4 ${tag} 예전에 음식점업으로 저장된 카페 → 카페로`, (await industry(page).getAttribute('data-value').catch(() => '')) === 'cafe_bar', flat(await industry(page).innerText().catch(() => '')))
  await go(page, '/tools/startup-tax/judge?client=k3')
  check(`B4b ${tag} 사람이 고른 것은 건드리지 않는다`, (await industry(page).getAttribute('data-value').catch(() => '')) === 'manufacturing')
  await ctx.close()
}
check('B5c 화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nbizkind: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
