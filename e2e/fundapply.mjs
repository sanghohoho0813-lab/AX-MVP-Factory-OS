/**
 * qa:fundapply — D-1080 정책자금 신청 준비(연습 모드 · 외부 발송 0).
 *
 *   F1 공고에 맞는 내 업체 › [준비] 한 번 → '진행 · 받음' 으로 · [되돌리기]
 *   F2 신청 탭 — 신청하는 날 · 흔히 내는 서류 · 서류 부탁 글(신청하는 날 · 어디서 떼는지) · [보냈어요] → 서류함에 남음
 *   F3 진단 결과 칸의 [신청 준비 시작] → 그 자리에서 '신청 준비 중' 한 줄 · [신청 건 보기] · 자금마다 단추는 사라짐
 *   F4 오늘 '보낼 안내' — 신청하는 날 안내(날 · 누리집 · 직접 내신다) → [보냈어요] → 다시 안 뜸 · 일정에 '신청 시작'
 *   F5 마지막 날이 지나면 '냈나요?' → [못 냈어요] → 준비 중 그대로 → 다음 달 초 '2월 신청에 낼까요?' → 날짜 적기 → 안내가 다시
 *   F6 말로 '○○ 중진공 신청 준비해 줘' · '신청 준비 중인 업체 어디야' · '○○ 중진공 접수했어'(한 번 누르게)
 *   F7 390 넘침 0 · 단추 40px · 화면 오류 0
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
const C = (id, name, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: '김대표', status: 'active', nextAction: '', nextActionDueDate: '', services: {}, documents: {}, fees: [], activity: [], fundingApplications: [],
  createdAt: at('2026-06-01'), updatedAt: at('2026-12-01'), businessAddress: '경기도 화성시 동탄대로 1', industry: '금속가공 제조업', businessCategory: '제조업', establishedAt: '2022-03-02', employeeCount: '12', businessType: 'corporation', businessNumber: '123-81-00001', ...over,
})
const CLIENTS = [
  C('m1', '한솔금속', { representativeName: '정한솔' }),
  C('m2', '가람기계', { representativeName: '이가람', businessAddress: '충남 천안시 서북구 1' }),
  C('s1', '두리분식', { industry: '분식점', businessCategory: '음식점업', businessType: 'individual', businessNumber: '123-05-00001', employeeCount: '2', businessAddress: '서울특별시 마포구 월드컵로 1' }),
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
const open = async (viewport, touch = false, day = '2027-01-03') => {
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
const day = async (page, d) => page.clock.setFixedTime(new Date(`${d}T09:00:00+09:00`))
const shot = async (page, n, full = true) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${n}.png`), fullPage: full })
const text = async (loc) => ((await loc.count()) ? (await loc.first().innerText()).replace(/\s+/g, ' ').trim() : '')
const clientOf = (page, id) => page.evaluate((x) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((c) => c.id === x), id)
const appOf = async (page, id) => (await clientOf(page, id)).fundingApplications[0]
const clip = (page) => page.evaluate(() => navigator.clipboard.readText())
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const small = (page, sel) => page.locator(sel).evaluateAll((els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 40).map((e) => `${e.innerText.trim()}:${Math.round(e.getBoundingClientRect().height)}`))
const say = async (page, t) => {
  const box = page.getByTestId('home-ask').locator('textarea').first()
  await box.click()
  await box.fill(t)
  await box.press('Enter')
  await page.waitForTimeout(900)
}
const diag = async (page, id) => {
  await go(page, `/tools/policy-funding/diagnosis?client=${id}`)
  const run = page.getByRole('button', { name: /진단 (결과 보기|하기|시작)|결과 보기/ })
  if (!(await page.getByTestId('kosme-card').count()) && (await run.count())) await run.first().click()
  await page.getByTestId('kosme-card').waitFor({ timeout: 8000 }).catch(() => undefined)
}

{
  const { ctx, page } = await open({ width: 1440, height: 1000 })
  await go(page, '/tools/policy-funding/notice')
  const row = page.getByTestId('kosme-clients').locator('li', { hasText: '한솔금속' })
  await row.waitFor()
  await shot(page, 'F1-list-1440')
  check('F1 신청할 곳 줄마다 [준비] — 화성은 1/6 ~ 1/7', (await row.getByTestId('kosme-client-start').count()) === 1 && /1\/6 ~ 1\/7/.test(await text(row)), await text(row))
  await row.getByTestId('kosme-client-start').click()
  await page.getByTestId('kosme-group-busy').waitFor({ timeout: 6000 }).catch(() => undefined)
  const a = await appOf(page, 'm1')
  check('F1 한 번 누르면 신청 건 하나 — 이름 · 기관 · 신청하는 날', a?.programName === '중진공 창업기업지원융자' && a.status === 'preparing' && a.applyOpenDate === '2027-01-06' && a.applyDueDate === '2027-01-07', a)
  check('F1 그 업체는 진행 중으로 옮겨 간다', (await text(page.getByTestId('kosme-group-busy'))) === '진행 · 받음 1' && !(await page.getByTestId('kosme-clients').locator('li', { hasText: '한솔금속' }).count()))
  await page.getByTestId('toast-action').filter({ hasText: '되돌리기' }).last().click()
  await page.waitForTimeout(500)
  check('F1 되돌리기 — 신청 건이 사라지고 다시 신청할 곳', !(await appOf(page, 'm1')) && (await page.getByTestId('kosme-clients').locator('li', { hasText: '한솔금속' }).count()) === 1)
  await row.getByTestId('kosme-client-start').click()
  await page.getByTestId('kosme-group-busy').click()
  const busy = page.getByTestId('kosme-client-row').first()
  check('F1 진행 중 줄 — 지금 어디까지인지 · 신청하는 날', /한솔금속.*신청 준비하는 중이에요 · 신청 1\/6 ~ 1\/7/.test(await text(busy)), await text(busy))
  await busy.click()
  await page.waitForURL(/tab=funding/)

  // F2
  const list = page.getByTestId('apply-checklist')
  await list.waitFor()
  await shot(page, 'F2-tab-1440')
  check('F2 신청 탭 — 신청 시작 · 마지막 날 칸', (await page.getByTestId('fund-open-day').inputValue()) === '2027-01-06' && (await page.getByText('신청 마지막 날').count()) >= 1)
  check('F2 흔히 내는 서류라고 밝힌다', /흔히 내는 서류/.test(await text(page.getByTestId('apply-fund-note'))), await text(list))
  await list.getByTestId('apply-copy').click()
  await page.waitForTimeout(300)
  const doc = await clip(page)
  check('F2 서류 부탁 글 — 받는 분 · 신청하는 날 · 어디서 떼는지 · 마감이라는 말 0', doc.startsWith('안녕하세요, 정한솔 대표님.') && doc.includes('신청하는 날: 1월 6일(수) ~ 1월 7일(목)') && doc.includes('부가세과세표준증명원 (발급: 홈택스)') && doc.includes('1월 5일(화)까지') && !/마감|판정|한도|가능성/.test(doc), doc)
  await list.getByTestId('apply-asked').click()
  await page.waitForTimeout(700)
  const asked = (await clientOf(page, 'm1')).docRequests ?? []
  check('F2 보냈어요 — 서류함 요청한 서류에 남는다', asked.length === 1 && /중진공 창업기업지원융자 신청 서류/.test(asked[0].title) && asked[0].items.length >= 5, asked)

  // F3
  await diag(page, 'm2')
  const card = page.getByTestId('kosme-card')
  check('F3 진단 결과 칸 — 주 단추 하나 · 어느 자금인지', (await card.getByTestId('kosme-start').count()) === 1 && /창업기업지원융자.* — 신청하는 날과 낼 서류를 챙겨요/.test(await text(card)), await text(card))
  await card.getByTestId('kosme-fit-startup').click()
  check('F3 주 단추가 말하는 자금을 펼쳐도 같은 단추를 두 번 내밀지 않는다', (await card.getByTestId('fund-row-start').count()) === 0)
  if (SHOTS) await card.screenshot({ path: path.join(SHOTS, 'F3-card-1440.png') })
  await card.getByTestId('kosme-start').click()
  await card.getByTestId('kosme-running').waitFor({ timeout: 6000 }).catch(() => undefined)
  check('F3 누르면 그 자리에서 지금 상태 한 줄 — 천안은 1/4 ~ 1/5', /신청 준비 중 · 신청 1\/4 ~ 1\/5 · 서류 \d+\/\d+/.test(await text(card.getByTestId('kosme-running-text'))) && (await card.getByTestId('kosme-start').count()) === 0 && (await card.getByTestId('fund-row-start').count()) === 0, await text(card))
  if (SHOTS) await card.screenshot({ path: path.join(SHOTS, 'F3-running-1440.png') })
  await card.getByTestId('kosme-running-open').click()
  await page.waitForURL(/clients\/m2\?tab=funding/).catch(() => undefined)
  await page.getByTestId('apply-checklist').waitFor({ timeout: 8000 }).catch(() => undefined)
  check('F3 [신청 건 보기] → 그 업체 신청 탭', /clients\/m2\?tab=funding/.test(page.url()) && (await page.getByTestId('apply-checklist').count()) === 1, page.url())
  await diag(page, 's1')
  const semas = page.getByTestId('semas-card')
  if (await semas.getByTestId('semas-start').count()) await semas.getByTestId('semas-start').click()
  else {
    await semas.locator('button[aria-expanded]').first().click()
    await semas.getByTestId('fund-row-start').click()
  }
  await semas.getByTestId('semas-running').waitFor({ timeout: 6000 }).catch(() => undefined)
  const sa = await appOf(page, 's1')
  check('F3 소상공인 자금 — 여는 날만(마감 없음)', sa?.fund?.org === 'semas' && !!sa.applyOpenDate && sa.applyDueDate === '' && /신청 \d+\/\d+부터/.test(await text(semas.getByTestId('semas-running-text'))), { sa, t: await text(semas) })

  // F4
  await go(page, '/')
  await page.getByTestId('today-notices-open').click()
  const sheet = page.getByTestId('notice-sheet')
  await sheet.waitFor()
  const more = sheet.getByTestId('notice-more')
  if (await more.count()) await more.click()
  const mine = sheet.locator('[data-testid="notice-row"]', { hasText: '가람기계' }).filter({ hasText: '신청하는 날 안내' }).first()
  check('F4 오늘 보낼 안내 — 내일부터', /중진공 창업기업지원융자 신청 · 내일부터/.test(await text(mine)), await text(sheet))
  await mine.getByTestId('notice-peek').click()
  const letter = await text(mine.getByTestId('notice-text'))
  check('F4 글 — 날 · 누리집 · 직접 내신다', letter.includes('신청하는 날: 1월 4일(월) ~ 1월 5일(화)') && letter.includes('www.kosmes.or.kr') && letter.includes('직접 내셔야') && !/금액|한도|가능성/.test(letter), letter)
  await shot(page, 'F4-notices-1440', false)
  await mine.getByTestId('notice-sent').click()
  await page.waitForTimeout(700)
  const n2 = (await clientOf(page, 'm2')).notices ?? {}
  check('F4 보냈어요 → 그 줄이 빠지고 기록', Object.keys(n2).some((k) => k.startsWith('apply:2027-01-04@')) && (await sheet.locator('[data-testid="notice-row"]', { hasText: '가람기계' }).filter({ hasText: '신청하는 날 안내' }).count()) === 0, n2)
  await go(page, '/ops/calendar')
  check('F4 일정에 신청 시작', /신청 시작/.test(await text(page.locator('main'))), (await text(page.locator('main'))).slice(0, 400))

  // F5
  await day(page, '2027-01-08')
  await go(page, '/ops/decide')
  const box = page.getByTestId('decision-list').first()
  await box.waitFor({ timeout: 8000 }).catch(() => undefined)
  const q1 = page.locator('[data-testid="decision"][data-kind="apply"][data-client="m1"]').first()
  if ((await q1.count()) && (await q1.getAttribute('data-open')) === '0') await q1.getByTestId('decision-toggle').click()
  check("F5 마지막 날 다음 — '냈나요?' · 못 냈어도 그만두지 않음", /신청서를 냈나요/.test(await text(q1)) && /못 냈어요 — 다음에/.test(await text(q1)), await text(box))
  await shot(page, 'F5-ask-1440')
  await q1.getByTestId('decision-no').click()
  await page.waitForTimeout(700)
  const kept = await appOf(page, 'm1')
  check('F5 못 냈어요 → 준비 중 그대로 · 지난 날짜는 비움', kept.status === 'preparing' && kept.applyDueDate === '' && !kept.applyOpenDate, kept)
  await day(page, '2027-02-01')
  await go(page, '/ops/decide')
  const q2 = page.locator('[data-testid="decision"][data-kind="apply"][data-client="m1"]').first()
  await q2.waitFor({ timeout: 8000 }).catch(() => undefined)
  if ((await q2.count()) && (await q2.getAttribute('data-open')) === '0') await q2.getByTestId('decision-toggle').click()
  check('F5 다음 달 초 — 이번 달에 낼지', /2월 신청에 낼까요/.test(await text(q2)), await text(box))
  await q2.getByTestId('decision-yes').click()
  await page.waitForURL(/tab=funding/).catch(() => undefined)
  await page.getByTestId('fund-open-day').fill('2027-02-03')
  await page.waitForTimeout(600)
  await go(page, '/')
  await page.getByTestId('today-notices-open').click()
  await sheet.waitFor()
  if (await more.count()) await more.click()
  check('F5 날짜를 적으면 안내가 새로', /중진공 창업기업지원융자 신청 · 2일 뒤부터/.test(await text(sheet)), await text(sheet))
  await ctx.close()
}

{
  const { ctx, page } = await open({ width: 390, height: 844 }, true)
  await go(page, '/')
  await say(page, '가람기계 중진공 신청 준비해 줘')
  await page.waitForTimeout(900)
  const made = await appOf(page, 'm2')
  check('F6 말로 신청 준비 — 바로 만들고 되돌리기', made?.fund?.org === 'kosme' && /신청 준비에 넣었어요/.test(await text(page.getByTestId('home-ask'))), { made, t: await text(page.getByTestId('home-ask')) })
  await shot(page, 'F6-say-390', false)
  await say(page, '신청 준비 중인 업체 어디야')
  check('F6 준비 중인 곳 목록', /가람기계.*신청 준비 중 · 신청 1\/4 ~ 1\/5/.test(await text(page.getByTestId('home-ask'))), await text(page.getByTestId('home-ask')))
  await say(page, '가람기계 중진공 접수했어')
  check('F6 접수했다는 말은 한 번 누르게', (await appOf(page, 'm2')).status === 'preparing' && /접수/.test(await text(page.getByTestId('home-ask'))), await text(page.getByTestId('home-ask')))
  await page.getByTestId('home-ask').getByRole('button', { name: '이렇게 바꾸기' }).click()
  await page.waitForTimeout(800)
  check('F6 누르면 접수', (await appOf(page, 'm2')).status === 'submitted' && !!(await appOf(page, 'm2')).submittedAt, await appOf(page, 'm2'))
  for (const [n, p] of [['F7-list-390', '/tools/policy-funding/notice'], ['F7-tab-390', '/ops/clients/m2?tab=funding']]) {
    await go(page, p)
    await shot(page, n)
    check(`F7 390 옆 넘침 0 — ${n}`, (await wide(page)) <= 0, await wide(page))
  }
  await go(page, '/tools/policy-funding/notice')
  await page.getByTestId('kosme-client-start').first().click()
  await page.waitForTimeout(500)
  check('F7 단추 40px 이상', (await small(page, '[data-testid="kosme-clients"] button')).length === 0, await small(page, '[data-testid="kosme-clients"] button'))
  check('F7 묶음이 넷이 돼도 390 옆 넘침 0', (await page.getByTestId('kosme-clients').getByRole('group').locator('button').count()) === 4 && (await wide(page)) <= 0, await wide(page))
  await shot(page, 'F7-list2-390')
  await diag(page, 'm1')
  if (SHOTS) await page.getByTestId('kosme-card').screenshot({ path: path.join(SHOTS, 'F7-card-390.png') })
  check('F7 390 진단 칸 넘침 0 · 단추 40px', (await wide(page)) <= 0 && (await small(page, '[data-testid="kosme-card"] button, [data-testid="kosme-running-open"]')).length === 0, [await wide(page), await small(page, '[data-testid="kosme-card"] button, [data-testid="kosme-running-open"]')])
  await ctx.close()
}
check('화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nqa:fundapply ${pass} PASS / ${fail} FAIL`)
process.exit(fail ? 1 : 0)
