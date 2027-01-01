/**
 * qa:yeardocs — 해마다 새 서류 받기(D-1082 · 연습 모드 · 외부 발송 0).
 *
 *   YD1 오늘(1/20) '지난해 서류 부탁 n분' → 창: 계약 중인 고객마다 없는 서류만 · 끝난 고객은 '그 밖에' 접힘 · 상담 전 업체는 없음
 *   YD2 한 분씩 — 글에 무엇을 · 어디서 · 언제까지 · 금액 · 판정 0 · [보냈어요] → 서류함 '요청한 서류 0/2' · [되돌리기] · 두 번 적히지 않음
 *   YD3 업체 서류함 [지난해 서류 n가지 부탁하기] → 같은 글 · 보내면 사라지고 오늘 창에도 '받은 것 0/2'
 *   YD4 2월에 서류 두 장이 들어오면 — 요청 2/2 · 직원 수 · 매출이 2026년 숫자로 · 맞춤 추천이 새 숫자로 다시
 *   YD5 1월 12일(달라진 것 안내가 먼저) · 3월에는 칩 0 · 말 '작년 서류 안 받은 업체 어디야' → 창 · 390/1440 넘침 0 · 40px · 화면 오류 0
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
const at = (d) => `${d}T03:00:00.000Z`
const fact = (source, asOf) => ({ source, status: 'confirmed', asOf, confirmedAt: at('2026-04-02'), updatedAt: at('2026-04-02') })
const got = (issuedAt, uploadedAt, fileName) => ({ received: true, issuedAt, note: '', updatedAt: at(uploadedAt), uploadedAt: at(uploadedAt), fileName })
const base = (id, name, who, phone, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: phone, representativeName: who, status: 'active', nextAction: '', nextActionDueDate: '',
  contract: { signedAt: '2026-03-02', kind: 'service' }, services: {}, documents: {}, fees: [], activity: [], createdAt: at('2026-02-10'), updatedAt: at('2026-04-02'), ...over,
})
const CLIENTS = [
  base('c_a', '한솔테크(주)', '박한솔', '010-1111-2222', {
    industry: '금속가공 제조업', employeeCount: '12명', businessAddress: '경남 창원시 성산구 공단로 1', businessNumber: '123-81-67890', establishedAt: '2018-03-02',
    factValues: { revenue: '3000000000', netIncome: '120000000' },
    factMeta: { employeeCount: fact('payrollRoster', '2026-02-10'), revenue: fact('financialStatements', '2025'), netIncome: fact('financialStatements', '2025') },
    documents: { payrollRoster: got('2026-02-10', '2026-02-10', '가입자명부.txt') },
  }),
  base('c_b', '두리분식', '김두리', '010-2222-3333', { industry: '음식점업', employeeCount: '3명', businessNumber: '123-12-67890', businessAddress: '서울 마포구 1' }),
  base('c_c', '옛고객상사', '이옛날', '010-3333-4444', { status: 'completed', businessNumber: '123-15-67890' }),
  base('c_d', '상담중바이오', '정상담', '010-4444-5555', { status: 'waiting', contract: null }),
]
const seedOf = (skipLaw) => `
  if (!localStorage.getItem('yd.seeded')) {
    localStorage.setItem('yd.seeded', '1');
    localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
    localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
    localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
    ${skipLaw ? `localStorage.setItem('axmvp.greet.local.greet:2027-law', JSON.stringify({ on: [], off: [], extra: '', skip: true }));` : ''}
  }
`
const browser = await chromium.launch()
const errs = []
const shot = async (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) })
const over = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const stored = (page, id) => page.evaluate((x) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((c) => c.id === x), id)
const small = (loc) => loc.locator('button, a').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40).map((e) => `${e.textContent.trim().slice(0, 20)}:${Math.round(e.getBoundingClientRect().height)}`))
const until = async (fn, ms = 8000) => {
  const end = Date.now() + ms
  for (;;) {
    if (await fn()) return true
    if (Date.now() > end) return false
    await new Promise((r) => setTimeout(r, 120))
  }
}
async function open(vp, day, { skipLaw = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', hasTouch: vp.w < 500, isMobile: vp.w < 500, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(`${vp.tag} ${String(e)}`))
  await page.clock.install({ time: new Date(`${day}T09:00:00+09:00`) })
  await page.addInitScript(seedOf(skipLaw))
  return { ctx, page, goDay: (d) => page.clock.setFixedTime(new Date(`${d}T09:00:00+09:00`)) }
}

const VAT = {
  name: 'scan_301.txt', mimeType: 'text/plain',
  buffer: Buffer.from(['부가가치세 과세표준증명', '상호(법인명) 한솔테크(주) 사업자등록번호 123-81-67890', '과세기간 2025년 01월 01일 ~ 2026년 12월 31일', '과세기간 신고구분 신고일 과세표준 납부할세액',
    '2025.01.01~2025.06.30 확정 2025.07.25 1,400,000,000 5,000,000', '2025.07.01~2025.12.31 확정 2026.01.25 1,600,000,000 7,000,000', '2026.01.01~2026.06.30 확정 2026.07.25 1,900,000,000 6,500,000', '2026.07.01~2026.12.31 확정 2027.01.25 2,200,000,000 7,700,000',
    '위와 같이 증명합니다.', '2027년 02월 12일', '창원세무서장'].join('\n'), 'utf8'),
}
const people = Array.from({ length: 16 }, (_, i) => `직원${String.fromCharCode(0xac00 + i * 30)} ${80 + (i % 15)}0${1 + (i % 9)}1${i % 9}-1****** 2024-0${1 + (i % 9)}-01 2024-0${1 + (i % 9)}-01 2024-0${1 + (i % 9)}-01 2024-0${1 + (i % 9)}-01`)
const ROSTER = { name: '가입자명부_2026말.txt', mimeType: 'text/plain', buffer: Buffer.from(['4대보험 사업장 가입자 명부', '사업장명: 한솔테크(주)', '발급일시 2027.02.10', '성명 주민등록번호 국민연금 건강보험 산재보험 고용보험', ...people].join('\n'), 'utf8') }

for (const vp of [{ tag: '390', w: 390, h: 844 }, { tag: '1440', w: 1440, h: 1000 }]) {
  const { ctx, page, goDay } = await open(vp, '2027-01-20')
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const chip = page.getByTestId('today-greet')
  await chip.waitFor({ timeout: 15000 }).catch(() => undefined)
  check(`YD1 ${vp.tag} 오늘 — '지난해 서류 부탁 2분'`, /지난해 서류 부탁/.test(await chip.innerText().catch(() => '')) && (await chip.getAttribute('data-count').catch(() => '')) === '2', await chip.innerText().catch(() => ''))
  await shot(page, `1-today-${vp.tag}`)
  await chip.click()
  const sheet = page.getByTestId('greet-sheet')
  await sheet.waitFor()
  const list = (await sheet.innerText()).replace(/\s+/g, ' ')
  check(`YD1 ${vp.tag} 창 — 업체마다 없는 서류 · 끝난 고객은 접힌 채 · 상담 전 업체 없음`, /한솔테크\(주\) 박한솔 대표님 · 명부 · 부가세 증명/.test(list) && /두리분식 김두리 대표님 · 명부 · 부가세 증명/.test(list) && /그 밖에 1곳/.test(list) && !/옛고객상사|상담중바이오/.test(list), list)
  await shot(page, `2-list-${vp.tag}`)
  check(`YD1 ${vp.tag} 창 넘침 0 · 단추 40px`, (await over(page)) <= 0 && (await small(page.locator('[role="dialog"]'))).length === 0, await small(page.locator('[role="dialog"]')))

  await page.getByTestId('greet-start').click()
  const text = page.getByTestId('greet-text')
  await text.waitFor()
  const first = await text.inputValue()
  check(`YD2 ${vp.tag} 글 — 무엇을 · 어디서 · 2월 15일까지 · 금액 · 판정 0`, /2월 15일까지/.test(first) && /가입자 명부 — 2026년 12월 말 기준/.test(first) && /과세표준증명 — 2026년 1월 ~ 12월/.test(first) && !/만원|후보|판정|받을 수/.test(first), first)
  await shot(page, `3-one-${vp.tag}`)
  check(`YD2 ${vp.tag} 한 분 창 넘침 0 · 단추 40px`, (await over(page)) <= 0 && (await small(page.locator('[role="dialog"]'))).length === 0, await small(page.locator('[role="dialog"]')))
  const firstId = /김두리/.test(first) ? 'c_b' : 'c_a'
  await page.getByTestId('greet-copy').click()
  await page.getByTestId('greet-sent').click()
  check(`YD2 ${vp.tag} [보냈어요] → 서류함 요청 한 줄(2월 15일까지)`, await until(async () => {
    const r = (await stored(page, firstId))?.docRequests ?? []
    return r.length === 1 && r[0].items.length === 2 && r[0].dueOn === '2027-02-15'
  }), (await stored(page, firstId))?.docRequests)
  await page.getByRole('button', { name: '되돌리기' }).last().click()
  check(`YD2 ${vp.tag} [되돌리기] → 요청 0 · 활동 기록 0`, await until(async () => {
    const r = await stored(page, firstId)
    return (r?.docRequests ?? []).length === 0 && !(r?.activity ?? []).some((a) => /서류/.test(a.text))
  }), await stored(page, firstId))
  await page.keyboard.press('Escape')
  await sheet.waitFor({ state: 'detached' })

  // 업체 서류함에서
  await page.goto(`${BASE}/ops/clients/c_a?tab=docs`, { waitUntil: 'networkidle' })
  const ask = page.getByTestId('year-docs-ask')
  await ask.waitFor({ timeout: 15000 }).catch(() => undefined)
  check(`YD3 ${vp.tag} 서류함 — '지난해 서류 2가지 부탁하기'`, /지난해 서류 2가지 부탁하기/.test(await ask.innerText().catch(() => '')))
  await shot(page, `4-docs-${vp.tag}`)
  await ask.click()
  const box = page.locator('[role="dialog"]').last()
  await box.waitFor()
  check(`YD3 ${vp.tag} 같은 글`, /가입자 명부 — 2026년 12월 말 기준/.test((await box.locator('textarea, pre').first().inputValue().catch(async () => box.innerText()))))
  await box.getByRole('button', { name: '보냈어요' }).click()
  check(`YD3 ${vp.tag} 보내면 요청 한 줄`, await until(async () => ((await stored(page, 'c_a'))?.docRequests ?? []).length === 1), (await stored(page, 'c_a'))?.docRequests)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  const docs = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
  check(`YD3 ${vp.tag} 줄은 사라지고 '요청한 서류' 에 0/2`, (await ask.count()) === 0 && /0\s*\/\s*2/.test(docs), docs.slice(0, 700))
  await shot(page, `5-asked-${vp.tag}`)
  await page.goto(`${BASE}/?greet=docs`, { waitUntil: 'networkidle' })
  await sheet.waitFor()
  const again = (await sheet.innerText()).replace(/\s+/g, ' ')
  check(`YD3 ${vp.tag} 오늘 창에도 '받은 것 0/2 · 1/20 보냄'`, /한솔테크\(주\) 박한솔 대표님 · 받은 것 0\/2 · 1\/20 보냄/.test(again) && /1분께 한 분씩 보내기/.test(await page.getByTestId('greet-start').innerText()), again)

  // 2월 — 서류 두 장이 들어온다
  await goDay('2027-02-16')
  await page.goto(`${BASE}/ops/clients/c_a?tab=smart`, { waitUntil: 'networkidle' })
  await page.getByTestId('client-upload').click()
  await page.getByLabel('서류 파일 고르기').setInputFiles([VAT, ROSTER])
  await page.getByTestId('smart-placed').waitFor({ timeout: 25000 }).catch(() => undefined)
  await page.waitForTimeout(800)
  await page.keyboard.press('Escape')
  await until(async () => (await stored(page, 'c_a'))?.factValues?.revenue === '4100000000')
  const now = await stored(page, 'c_a')
  check(`YD4 ${vp.tag} 매출 · 직원 수가 2026년 숫자로`, now?.factValues?.revenue === '4100000000' && now?.factMeta?.revenue?.asOf === '2026' && /16/.test(now?.employeeCount ?? ''), { rev: now?.factValues?.revenue, at: now?.factMeta?.revenue, emp: now?.employeeCount, empMeta: now?.factMeta?.employeeCount, facts: now?.factInbox ?? now?.factCandidates })
  await shot(page, `6-smart-${vp.tag}`)
  await page.goto(`${BASE}/ops/clients/c_a?tab=docs`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const full = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
  check(`YD4 ${vp.tag} 요청 2/2`, /2\s*\/\s*2/.test(full), full.slice(0, 700))
  await shot(page, `7-full-${vp.tag}`)
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const today = (await page.locator('main').innerText()).replace(/\n+/g, ' | ')
  const i = today.indexOf('먼저 제안할 것')
  console.log('오늘:', today.slice(i, i + 500))
  await shot(page, `8-today-feb-${vp.tag}`)
  await ctx.close()
}

{
  const { ctx, page, goDay } = await open({ tag: '390', w: 390, h: 844 }, '2027-01-12', { skipLaw: false })
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const chip = page.getByTestId('today-greet')
  await chip.waitFor({ timeout: 15000 }).catch(() => undefined)
  check("YD5 1월 12일 — '올해 달라진 것 안내' 가 먼저(칩 하나)", (await chip.count()) === 1 && /올해 달라진 것/.test(await chip.innerText().catch(() => '')))
  await goDay('2027-03-15')
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  check('YD5 3월 15일 — 지난해 서류 칩 0(주주총회 준비가 뜰 수 있다)', !/지난해 서류/.test(await chip.innerText({ timeout: 300 }).catch(() => '')))
  await page.getByTestId('home-ask').getByRole('textbox').first().click().catch(() => undefined)
  const box = page.getByRole('textbox', { name: /질문|물어|말/ }).first()
  await box.fill('작년 서류 안 받은 업체 어디야')
  await box.press('Enter')
  check("YD5 말 '작년 서류 안 받은 업체 어디야' → 창", await page.getByTestId('greet-sheet').waitFor({ timeout: 8000 }).then(() => true, () => false))
  await ctx.close()
}
check('화면 오류 0', errs.length === 0, errs.slice(0, 4))
await browser.close()
console.log(`\nyeardocs: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
