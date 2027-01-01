/**
 * qa:award — D-1098 선정된 뒤 챙기기(연습 모드 · 외부 발송 0).
 *
 *   A1 선정된 지원사업 — 신청 탭에 한 줄 → 누르면 협약 · 회사 부담금 · 사업기간 · 결과보고 칸 → 적으면 한 줄이 그날로
 *   A2 일정 · 오늘 '보낼 안내' · 확인할 것에 같은 날 → [보냈어요] → 빠짐 · [맺었어요] → 협약 줄이 내려간다 · 되돌리기
 *   A3 정산까지 마치면 [이어서 낼 사업 보기] · 되돌리기
 *   A4 융자 — 나온 날 + 공고의 거치 기간 단추 → 원금 갚기 시작하는 날 · 손으로 적은 건은 어떤 돈인지 먼저
 *   A5 390 · 360 · 1440 넘침 0 · 단추 40px · 화면 오류 0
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
const APP = (id, programName, over = {}) => ({ id, programName, institution: '창업진흥원', status: 'selected', applyDueDate: '2027-01-20', submittedAt: '2027-01-19', resultAt: '2027-02-25', requestedAmount: null, approvedAmount: 50000000, executedAmount: null, executedAt: null, note: '', createdAt: at('2026-12-20'), updatedAt: at('2027-02-25'), ...over })
const C = (id, name, apps, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: '김대표', status: 'active', nextAction: '', nextActionDueDate: '', services: {}, documents: {}, fees: [], activity: [], fundingApplications: apps,
  createdAt: at('2026-06-01'), updatedAt: at('2026-12-01'), businessAddress: '경기도 화성시 동탄대로 1', industry: '금속가공 제조업', businessItem: '정밀 부품', establishedAt: '2022-05-10', employeeCount: '18명', ...over,
})
const CLIENTS = [
  C('w1', '한솔테크', [APP('a1', '2027년 초기창업패키지', { noticeId: 'n1', docs: [] })], { representativeName: '정한솔' }),
  C('w2', '다움에너지', [
    APP('b1', '중진공 창업기업지원융자', { institution: '중소벤처기업진흥공단', fund: { org: 'kosme', key: 'startup', year: 2027 }, executedAmount: 100000000, executedAt: '2027-02-26' }),
    APP('b2', '기업은행 상담 건', { institution: '' }),
  ], { representativeName: '이다움', employeeCount: '24명' }),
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
const open = async (viewport, touch = false, day = '2027-03-02') => {
  const ctx = await browser.newContext({ viewport, ...(touch ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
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
const shot = async (page, n, full = false) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${n}.png`), fullPage: full })
const text = async (loc) => ((await loc.count()) ? (await loc.first().innerText()).replace(/\s+/g, ' ').trim() : '')
const clients = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')))
const appOf = async (page, cid, aid) => (await clients(page)).find((c) => c.id === cid).fundingApplications.find((a) => a.id === aid)
const row = (page, n = 0) => page.getByTestId('after-award').nth(n)
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const small = (page) => page.getByTestId('after-award').locator('button, a').evaluateAll((els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 40).map((e) => `${e.innerText.trim()}:${Math.round(e.getBoundingClientRect().height)}`))

for (const [w, tag] of [[1440, '1440'], [390, '390']]) {
  const { ctx, page } = await open({ width: w, height: w > 900 ? 1000 : 800 }, w < 900)
  await go(page, '/ops/clients/w1?tab=funding')
  await row(page).waitFor()
  check(`A1 ${tag} 평소에는 한 줄 — 날짜를 적어 두라고`, /선정된 뒤 · 협약 · 결과보고 날짜를 적어 두세요/.test(await text(row(page))) && (await page.getByTestId('after-steps').count()) === 0, await text(row(page)))
  await page.getByTestId('after-open').click()
  check(`A1b ${tag} 누르면 세 걸음 · 끝날 때까지 지킬 것`, (await page.getByTestId('after-step').count()) === 3 && /바꾸기 전에 담당 기관에 먼저 묻기/.test(await text(page.getByTestId('after-keep'))), await text(row(page)))
  await page.getByLabel('2027년 초기창업패키지 협약 마감').fill('2027-03-08')
  await page.getByLabel('2027년 초기창업패키지 회사 부담금').fill('2027-03-10')
  await page.getByLabel('2027년 초기창업패키지 사업기간 끝').fill('2027-11-30')
  await page.getByLabel('2027년 초기창업패키지 결과보고 마감').fill('2027-12-30')
  await page.waitForTimeout(500)
  check(`A1c ${tag} 한 줄이 가장 가까운 날로 — 협약 마감 3월 8일`, /선정된 뒤 · 협약 마감 3월 8일/.test(await text(row(page))), await text(row(page)))
  const a = await appOf(page, 'w1', 'a1')
  check(`A1d ${tag} 네 날이 저장됐다`, a.after?.agreeBy === '2027-03-08' && a.after.ownBy === '2027-03-10' && a.after.endOn === '2027-11-30' && a.after.reportBy === '2027-12-30', a.after)
  {
    // 적어 둔 날의 해만 손으로 고치기 — 치는 동안 지워지지 않는다 · 정말 지우면 지워진다
    const day = page.getByLabel('2027년 초기창업패키지 사업기간 끝')
    await day.focus()
    for (const k of '11302028') await page.keyboard.press(k)
    const typing = await day.inputValue()
    await page.evaluate(() => document.activeElement?.blur())
    await page.waitForTimeout(400)
    check(`A1e ${tag} 해를 손으로 고쳐도 그 날이 남는다`, typing === '2028-11-30' && (await appOf(page, 'w1', 'a1')).after?.endOn === '2028-11-30', { typing, saved: (await appOf(page, 'w1', 'a1')).after })
    await day.focus()
    await page.keyboard.press('Backspace')
    await page.evaluate(() => document.activeElement?.blur())
    await page.waitForTimeout(300)
    check(`A1f ${tag} 한 토막만 지우다 만 것은 지운 것이 아니다`, (await appOf(page, 'w1', 'a1')).after?.endOn === '2028-11-30' && (await day.inputValue()) === '2028-11-30', await day.inputValue())
    await day.fill('')
    await page.waitForTimeout(300)
    check(`A1g ${tag} 칸을 비우면 지워진다`, !('endOn' in ((await appOf(page, 'w1', 'a1')).after ?? {})), (await appOf(page, 'w1', 'a1')).after)
    await day.fill('2027-11-30')
    await page.waitForTimeout(300)
  }
  check(`A5 ${tag} 넘침 0 · 40px 아래 단추 0`, (await wide(page)) <= 1 && (await small(page)).length === 0, { w: await wide(page), s: await small(page) })
  await row(page).scrollIntoViewIfNeeded()
  await shot(page, `A1-steps-${tag}`)

  await go(page, '/')
  await page.getByTestId('today-notices-open').first().click()
  await page.waitForTimeout(500)
  const sheet = page.getByTestId('notice-row').filter({ hasText: '협약 마감' })
  check(`A2 ${tag} 오늘 '보낼 안내' — 협약 마감 · 6일 뒤`, (await sheet.count()) === 1 && /선정된 뒤 안내/.test(await text(sheet)), await text(page.getByTestId('notice-row')))
  await shot(page, `A2-notice-${tag}`)
  if (!(await page.getByTestId('notice-text').count())) await sheet.getByTestId('notice-peek').click()
  await page.waitForTimeout(300)
  const body = await text(page.getByTestId('notice-text'))
  check(`A2b ${tag} 글 — 정한솔 대표님 · 3월 8일 · 금액 0`, /정한솔 대표님/.test(body) && /협약은 3월 8일/.test(body) && !/5,000만|5천만/.test(body), body)
  await sheet.getByTestId('notice-sent').click()
  await page.waitForTimeout(600)
  check(`A2c ${tag} [보냈어요] → 그 줄이 빠지고 업체 기록에`, Object.keys((await clients(page)).find((c) => c.id === 'w1').notices ?? {}).some((k) => k.startsWith('apply:2027-03-08@agree')), (await clients(page)).find((c) => c.id === 'w1').notices)

  await go(page, '/ops/clients/w1?tab=funding')
  await page.getByTestId('after-open').click()
  await page.getByTestId('after-agree').click()
  await page.getByTestId('after-own-none').click()
  await page.waitForTimeout(500)
  check(`A2d ${tag} 협약 · 낼 돈 없음 → 한 줄은 사업기간 끝으로`, /사업기간 끝 11월 30일/.test(await text(row(page))) && /3\/2 맺음/.test(await text(row(page))) && /내는 돈 없음/.test(await text(row(page))), await text(row(page)))
  await page.getByTestId('after-agreed').getByRole('button').click()
  await page.waitForTimeout(400)
  check(`A2e ${tag} 되돌리기 → 협약 마감이 다시`, /협약 마감 3월 8일/.test(await text(row(page))), await text(row(page)))
  await page.getByTestId('after-agree').click()
  await page.waitForTimeout(300)
  await page.getByTestId('after-close').click()
  await page.waitForTimeout(500)
  check(`A3 ${tag} 정산까지 마치면 [이어서 낼 사업 보기]`, /정산까지 마쳤어요/.test(await text(row(page))) && /\/grants\?view=clients&client=w1/.test((await page.getByTestId('after-next').getAttribute('href')) ?? ''), await text(row(page)))
  await shot(page, `A3-closed-${tag}`)
  await ctx.close()
}

{
  // 확인할 것 · 일정 — 협약 마감이 지나면 묻는다
  const { ctx, page } = await open({ width: 1440, height: 1000 }, false, '2027-03-10')
  await go(page, '/')
  await page.evaluate(() => {
    const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients'))
    cs[0].fundingApplications[0].after = { agreeBy: '2027-03-08', endOn: '2027-11-30', reportBy: '2027-12-30' }
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
  })
  await go(page, '/ops/decide')
  const ask = page.locator('[data-testid="decision"][data-kind="apply"][data-client="w1"]').first()
  await ask.waitFor({ timeout: 8000 }).catch(() => undefined)
  if ((await ask.count()) && (await ask.getAttribute('data-open')) === '0') await ask.getByTestId('decision-toggle').click()
  check('A2f 확인할 것 — 협약을 맺었는지', /협약 마감\(3\/8\)이 2일 지났어요/.test(await text(ask)), await text(ask))
  await ask.getByTestId('decision-yes').click()
  await page.waitForTimeout(700)
  check('A2g [맺었어요] → 협약 날이 적힌다 · 다른 날 그대로', (await appOf(page, 'w1', 'a1')).after?.agreedOn === '2027-03-08' && (await appOf(page, 'w1', 'a1')).after?.reportBy === '2027-12-30', (await appOf(page, 'w1', 'a1')).after)
  await ctx.close()

  // 성공보수를 걸고 입금까지 적어도 신청 탭은 남는다(예전에는 사라졌다)
  const kept = await open({ width: 1440, height: 1000 }, false, '2027-03-09')
  await go(kept.page, '/')
  await kept.page.evaluate(() => {
    const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients'))
    Object.assign(cs[0].fundingApplications[0], { successFeeId: 'f1', executedAmount: 50000000, executedAt: '2027-03-05' })
    cs[0].fees = [{ id: 'f1', label: '성공보수', amount: 5000000, dueDate: '2027-03-05', receivedAt: '2027-03-06', note: '' }]
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
  })
  await go(kept.page, '/ops/clients/w1')
  check('A2j 입금까지 적은 뒤에도 [지원사업 신청] 탭이 있다', (await kept.page.getByRole('tab', { name: /지원사업 신청/ }).count()) === 1 || (await kept.page.getByRole('button', { name: /^지원사업 신청/ }).count()) >= 1)
  await kept.ctx.close()

  // 선정된 지 열흘 — 사업기간을 묻고, [날짜 적기] 는 그 칸을 펼친 채로
  const two = await open({ width: 390, height: 800 }, true, '2027-03-09')
  await go(two.page, '/ops/decide')
  const day = two.page.locator('[data-testid="decision"][data-kind="apply"][data-client="w1"]').filter({ hasText: '사업기간이 언제 끝나나요' }).first()
  await day.waitFor({ timeout: 8000 }).catch(() => undefined)
  if ((await day.count()) && (await day.getAttribute('data-open')) === '0') await day.getByTestId('decision-toggle').click()
  check('A2h 선정된 지 열흘 — 사업기간을 묻는다', /선정된 지 12일 됐어요/.test(await text(day)), await text(two.page.getByTestId('decision-list')))
  await day.getByTestId('decision-yes').click()
  await two.page.getByTestId('after-steps').waitFor({ timeout: 8000 }).catch(() => undefined)
  const seen = await two.page.getByTestId('after-award').first().boundingBox()
  check('A2i [날짜 적기] → 그 칸이 펼친 채 화면 안에', (await two.page.getByTestId('after-steps').count()) === 1 && !!seen && seen.y < 800 && seen.y + seen.height > 0, seen)
  await shot(two.page, 'A2-dates-390')
  await two.ctx.close()
}

for (const [w, tag] of [[390, '390'], [360, '360']]) {
  const { ctx, page } = await open({ width: w, height: 800 }, true)
  await go(page, '/ops/clients/w2?tab=funding')
  const loan = page.locator('[data-testid="after-award"][data-kind="loan"]')
  await loan.waitFor()
  check(`A4 ${tag} 융자 — 원금은 언제부터`, /나온 뒤 · 원금은 언제부터 갚나요\?/.test(await text(loan)), await text(loan))
  await loan.getByTestId('after-open').click()
  const grace = await loan.getByTestId('after-grace').allInnerTexts()
  check(`A4b ${tag} 공고의 거치 기간 단추(나온 날부터)`, grace.length === 3 && /거치 2년이면 2029년 2월 26일/.test(grace[0].replace(/\s+/g, ' ')), grace)
  check(`A4f ${tag} 나온 뒤 지킬 것 · 1년 뒤 이자 낮추기`, /신청할 때 적은 용도로만/.test(await text(loan)) && /이자 낮추기 — 2028년 2월 26일부터 확인/.test(await text(loan)), await text(loan))
  await shot(page, `A4-loan-${tag}`)
  await loan.getByTestId('after-grace').first().click()
  await page.waitForTimeout(500)
  check(`A4c ${tag} 누르면 그날로`, (await appOf(page, 'w2', 'b1')).after?.repayFrom === '2029-02-26' && /원금 갚기 시작 2029년 2월 26일/.test(await text(loan)), await text(loan))
  const which = page.locator('[data-testid="after-award"][data-kind="ask"]')
  check(`A4d ${tag} 손으로 적은 건 — 어떤 돈인지 먼저`, (await which.count()) === 1, await text(which))
  await which.getByTestId('after-is-loan').click()
  await page.waitForTimeout(500)
  check(`A4e ${tag} 갚는 돈으로 → 원금 칸`, (await page.locator('[data-testid="after-award"][data-kind="loan"]').count()) === 2 && (await appOf(page, 'w2', 'b2')).after?.loan === true)
  check(`A5 ${tag} 넘침 0 · 40px 아래 단추 0`, (await wide(page)) <= 1 && (await small(page)).length === 0, { w: await wide(page), s: await small(page) })
  await ctx.close()
}

check('A5 화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\naward: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
