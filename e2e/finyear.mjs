/**
 * qa:finyear — 결산 한 장(D-1104 · 연습 모드 · 외부 발송 0).
 *
 *   FY1 재무제표 한 장을 올리면 두 해 숫자가 남고 → [지난해와 결산 견줘 보기] → 달라진 것 · 같이 확인할 것 · 표(숫자는 서류 그대로)
 *   FY2 줄을 끄면 카톡 글 · 종이에서 같이 빠진다 · 가지급금 · 판정이 달라진 것은 '나만 보기' 에만 · 금액 · 가능성 말 0
 *   FY3 [카톡 요약] → [보냈어요] → 업체 기록 notices · '지금 할 것' 에서 빠짐 → [되돌리기] → 다시
 *   FY4 여는 곳 — 지금 할 것 · 먼저 제안할 것 · 재무제표 칸 · 말 '작년이랑 결산 비교해 줘'
 *   FY5 한 해만 있는 업체 — 무엇을 올리면 되는지 · 가결산은 한 해로 쓰지 않음
 *   FY6 3년 연속 번 돈으로 이자를 못 낸 회사 — 정책자금 카드 · 진단 화면이 중진공 '한계기업' 제한을 안다(예전: 흑자라고만 봤다)
 *   FY7 같은 업종 중소기업과 나란히(D-1117 · 한국은행 공식 표) — 등록증 업종으로 · 끄면 글 · 종이에서 빠짐 · 두 가지 일이면 먼저 묻고 고르면 남는다 · 개인사업자 · 한 해뿐일 때
 *   390/1440 넘침 0 · 40px · 화면 오류 0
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
const base = (id, name, who, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: who, status: 'active', nextAction: '', nextActionDueDate: '',
  contract: { signedAt: '2026-03-02', kind: 'service' }, services: {}, documents: {}, fees: [], activity: [], createdAt: at('2026-02-10'), updatedAt: at('2026-04-02'),
  businessCategory: '제조업', businessItem: '자동차부품', employeeCount: '12명', businessAddress: '경남 창원시 성산구 공단로 1', establishedAt: '2018-03-02', ...over,
})
const line = (year, value) => ({ id: `fy${year}`, group: 'identity', label: `결산 ${year}년`, value })
const CLIENTS = [
  base('c_a', '한빛정밀(주)', '김한빛', { businessNumber: '123-81-67890' }),
  base('c_b', '가람상사(주)', '이가람', { factValues: { revenue: '900000000' }, factMeta: { revenue: fact('financialStatements', '2026') }, customFields: [line(2026, '매출 9억원 · 순이익 3,000만원 — 재무제표')] }),
  base('c_c', '다온테크(주)', '박다온', {
    factValues: { revenue: '1500000000', operatingProfit: '30000000', netIncome: '5000000', totalAssets: '1000000000', totalLiabilities: '700000000' },
    factMeta: Object.fromEntries(['revenue', 'operatingProfit', 'netIncome', 'totalAssets', 'totalLiabilities'].map((k) => [k, fact('financialStatements', '2026')])),
    customFields: [
      line(2026, '매출 15억원 · 영업이익 3,000만원 · 이자비용 4,500만원 · 순이익 500만원 · 자산 10억원 · 부채 7억원 — 재무제표'),
      line(2025, '매출 16억원 · 영업이익 2,000만원 · 이자비용 4,000만원 · 순이익 300만원 · 자산 10억원 · 부채 7억 1,000만원 — 재무제표'),
      line(2024, '매출 15억원 · 영업이익 1,000만원 · 이자비용 3,800만원 · 순이익 200만원 · 자산 10억원 · 부채 7억원 — 다음 해 재무제표'),
    ],
  }),
  base('c_d', '새롬산업(주)', '정새롬', {
    businessCategory: '제조업, 도매업', businessItem: '금속가공, 철물',
    customFields: [line(2025, '매출 20억원 · 영업이익 6,000만원 · 이자비용 3,000만원 · 순이익 2,000만원 · 자산 15억원 · 부채 9억원 — 재무제표'), line(2024, '매출 18억원 · 영업이익 5,000만원 · 이자비용 2,800만원 · 순이익 1,500만원 · 자산 14억원 · 부채 8억 8,000만원 — 재무제표')],
  }),
  base('c_e', '온누리식당', '강온유', {
    businessCategory: '음식점업', businessItem: '한식', businessNumber: '123-05-67890',
    customFields: [line(2026, '매출 3억원 · 영업이익 3,000만원 · 순이익 2,500만원 · 자산 1억원 · 부채 5,000만원 — 재무제표'), line(2025, '매출 2억 8,000만원 · 영업이익 2,500만원 · 순이익 2,000만원 · 자산 1억원 · 부채 5,500만원 — 재무제표')],
  }),
]
const won = (x) => (x < 0 ? `(${(-x).toLocaleString('en-US')})` : x.toLocaleString('en-US'))
/** 두 해가 나란한 재무제표 글 */
const fsText = (v, day = '12월 31일') => {
  const row = (f) => `${won(f(0))} ${won(f(1))}`
  const gp = (i) => v.rev[i] - v.cos[i]
  const op = (i) => gp(i) - v.sga[i]
  const pre = (i) => op(i) - v.int[i]
  return ['재 무 상 태 표', `제 9(당)기 2026년 ${day} 현재`, `제 8(전)기 2025년 ${day} 현재`, '회사명 : 한빛정밀(주)   (단위 : 원)', `자산총계 ${row((i) => v.ta[i])}`, `주임종단기채권 ${row((i) => v.loan[i])}`, `부채총계 ${row((i) => v.tl[i])}`,
    `미처분이익잉여금 ${row((i) => v.re[i])}`, `자본총계 ${row((i) => v.ta[i] - v.tl[i])}`, '손 익 계 산 서', `제 9(당)기 2026년 1월 1일부터 2026년 ${day}까지`, `제 8(전)기 2025년 1월 1일부터 2025년 ${day}까지`, `Ⅰ. 매출액 ${row((i) => v.rev[i])}`,
    `Ⅱ. 매출원가 ${row((i) => v.cos[i])}`, `Ⅲ. 매출총이익 ${row(gp)}`, `Ⅳ. 판매비와관리비 ${row((i) => v.sga[i])}`, `Ⅴ. 영업이익 ${row(op)}`, `이자비용 ${row((i) => v.int[i])}`, `Ⅷ. 법인세차감전순이익 ${row(pre)}`, `Ⅸ. 법인세비용 ${row((i) => v.tax[i])}`, `Ⅹ. 당기순이익 ${row((i) => pre(i) - v.tax[i])}`].join('\n')
}
const GROW = { ta: [4_120_000_000, 3_400_000_000], loan: [180_000_000, 120_000_000], tl: [2_900_000_000, 2_180_000_000], re: [900_000_000, 820_000_000], rev: [5_234_000_000, 4_712_000_000], cos: [3_820_000_000, 3_210_000_000], sga: [1_163_000_000, 1_120_000_000], int: [96_000_000, 61_000_000], tax: [20_000_000, 50_000_000] }
const file = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text, 'utf8') })

const seed = `
  if (!localStorage.getItem('fy.seeded')) {
    localStorage.setItem('fy.seeded', '1');
    localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
    localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
    localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
  }
  window.print = () => { window.__printed = (window.__printed || 0) + 1 };
`
const browser = await chromium.launch()
const errs = []
const shot = async (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) })
const over = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const stored = (page, id) => page.evaluate((x) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((c) => c.id === x), id)
const small = (loc) => loc.locator('button, a').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40).map((e) => e.textContent?.trim().slice(0, 30)))
const flat = async (loc) => ((await loc.innerText().catch(() => '')) || '').replace(/\s+/g, ' ')
const until = async (fn, ms = 10000) => {
  const end = Date.now() + ms
  for (;;) {
    if (await fn()) return true
    if (Date.now() > end) return false
    await new Promise((r) => setTimeout(r, 120))
  }
}

for (const vp of [{ tag: '390', w: 390, h: 844 }, { tag: '1440', w: 1440, h: 1000 }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', hasTouch: vp.w < 500, isMobile: vp.w < 500, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(`${vp.tag} ${String(e)}`))
  await page.clock.install({ time: new Date('2027-04-10T09:00:00+09:00') })
  await page.addInitScript(seed)
  const sheet = page.getByTestId('fin-sheet')
  const close = async () => {
    await page.keyboard.press('Escape')
    await sheet.waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined)
  }
  const clip = () => page.evaluate(() => navigator.clipboard.readText())

  /* FY1 올리기 → 두 해 */
  await page.goto(`${BASE}/ops/clients/c_a?tab=smart`, { waitUntil: 'networkidle' })
  check(`FY1 ${vp.tag} 올리기 전에는 결산 비교 단추가 없다`, (await page.getByTestId('top-picks-fin').count()) === 0)
  await page.getByTestId('client-upload').click()
  await page.getByLabel('서류 파일 고르기').setInputFiles([file('재무제표_2026.txt', fsText(GROW))])
  const save = page.getByRole('button', { name: /(올리기|넣기|저장)/ }).last()
  await until(async () => ((await stored(page, 'c_a')).customFields ?? []).some((f) => f.label === '결산 2025년') || (await save.isEnabled().catch(() => false)))
  if (!((await stored(page, 'c_a')).customFields ?? []).some((f) => f.label === '결산 2025년')) await save.click().catch(() => undefined)
  const got = await until(async () => ((await stored(page, 'c_a')).customFields ?? []).filter((f) => f.label.startsWith('결산 ')).length === 2)
  const a = await stored(page, 'c_a')
  check(`FY1 ${vp.tag} 서류 한 장에서 두 해가 남는다`, got && /^매출 47억 1,200만원 /.test(a.customFields.find((f) => f.label === '결산 2025년')?.value ?? ''), a.customFields)
  await page.getByTestId('client-now').waitFor({ timeout: 15000 }).catch(() => undefined)
  await shot(page, `1-after-upload-${vp.tag}`)
  const open = page.getByTestId('smart-batch-fin')
  if (!(await open.isVisible().catch(() => false))) await page.getByTestId('fold-smart-more').getByRole('button').first().click().catch(() => undefined)
  await open.waitFor({ timeout: 15000 }).catch(() => undefined)
  check(`FY1 ${vp.tag} 올린 뒤 요약 — 짧은 줄과 [지난해와 결산 견줘 보기]`, /결산 2026년 매출 52억 3,400만원 · 매출원가 38억 2,000만원 외 8가지/.test(await flat(page.getByTestId('smart-entered'))), await flat(page.getByTestId('smart-entered')))
  await open.click()
  await sheet.waitFor()
  const body = await flat(sheet)
  check(`FY1 ${vp.tag} 달라진 것 · 여쭤볼 것`, body.includes('매출이 5억 2,200만원(11%) 늘었습니다.') && body.includes('영업이익이 이자비용의 2.6배입니다(2025년 6.3배).') && body.includes('원재료 값 · 외주비 · 납품 단가'), body)
  const op = await flat(page.locator('[data-testid="fin-row"][data-key="operatingProfit"]'))
  check(`FY1 ${vp.tag} 표 — 서류 숫자 그대로`, op.includes('3억 8,200만원') && op.includes('2억 5,100만원') && /-1억 3,100만원 ?\(-34%\)/.test(op), op)
  check(`FY1 ${vp.tag} 창 넘침 0 · 단추 40px`, (await over(page)) <= 0 && (await small(page.locator('[role="dialog"]'))).length === 0, await small(page.locator('[role="dialog"]')))
  await shot(page, `2-sheet-${vp.tag}`)

  const wide = await page.locator('[role="dialog"]').evaluate((d) => [...d.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && !e.classList.contains('sr-only')).map((e) => e.className.slice(0, 60)))
  const t = await page.getByTestId('fin-table').evaluate((e) => [Math.round(e.getBoundingClientRect().width), Math.round(e.parentElement.getBoundingClientRect().width)])
  check(`FY1 ${vp.tag} 표가 창보다 넓지 않다`, wide.length === 0 && t[0] <= t[1] + 1, { wide, t })

  /* FY2 나만 보기 · 줄 끄기 */
  await page.getByTestId('fin-mine-toggle').click()
  const mine = await flat(page.getByTestId('fin-mine'))
  check(`FY2 ${vp.tag} 나만 보기 — 가지급금 · 잉여금`, mine.includes('가지급금 1억 2,000만원 → 1억 8,000만원 — 늘었어요') && mine.includes('미처분이익잉여금'), mine)
  await page.getByTestId('fin-mine').scrollIntoViewIfNeeded()
  await shot(page, `3-mine-${vp.tag}`)
  await page.getByTestId('fin-asks').getByTestId('fin-line').last().locator('input').uncheck()
  await page.getByTestId('fin-copy').click()
  const text = await clip()
  check(`FY2 ${vp.tag} 카톡 글 — 끈 줄 · 나만 보기 · 판정 말 0`, text.startsWith('김한빛 대표님, 한빛정밀(주) 2026년 결산을 2025년과 견주어 정리했습니다.') && !/늘어난 부채가 은행|가지급금|잉여금|가능성|정책자금|모듈|판정|undefined|NaN/.test(text) && text.includes('원재료 값'), text)
  const paper = ((await page.getByTestId('fin-paper').textContent()) ?? '').replace(/\s+/g, ' ')
  check(`FY2 ${vp.tag} 종이에도 같다`, paper.includes('2026년 결산 비교') && !/늘어난 부채가 은행|가지급금|잉여금/.test(paper) && paper.includes('담당 세무사님께 확인'), paper)
  if (SHOTS && vp.tag === '1440') {
    await page.emulateMedia({ media: 'print' })
    await page.screenshot({ path: join(SHOTS, '4-paper.png'), fullPage: true })
    await page.emulateMedia({ media: 'screen' })
  }

  /* FY3 보냈어요 → 되돌리기 */
  await page.getByTestId('fin-sent').click()
  await sheet.waitFor({ state: 'detached' })
  check(`FY3 ${vp.tag} [보냈어요] → 업체 기록에`, await until(async () => !!(await stored(page, 'c_a')).notices?.['fin:2026']))
  await page.getByRole('button', { name: '되돌리기' }).first().click()
  check(`FY3 ${vp.tag} [되돌리기] → 그 기록이 빠진다`, await until(async () => !(await stored(page, 'c_a')).notices?.['fin:2026']))

  /* FY4 여는 곳 */
  await page.goto(`${BASE}/ops/clients/c_a`, { waitUntil: 'networkidle' })
  const pill = page.getByTestId('client-now')
  await pill.waitFor({ timeout: 10000 }).catch(() => undefined)
  const pillText = await pill.getAttribute('aria-label').catch(() => '')
  check(`FY4 ${vp.tag} 지금 할 것 — 새 결산`, /새 결산 2025년 → 2026년/.test(pillText ?? ''), pillText)
  await shot(page, `5-client-${vp.tag}`)
  await pill.click()
  if (!(await sheet.isVisible().catch(() => false))) await page.getByText('무엇이 달라졌나 보기').first().click().catch(() => undefined)
  check(`FY4 ${vp.tag} 지금 할 것 → 그 창`, await until(() => sheet.isVisible()))
  await close()
  await page.goto(`${BASE}/ops/clients/c_a?tab=smart`, { waitUntil: 'networkidle' })
  await page.getByTestId('top-picks-fin').click()
  check(`FY4 ${vp.tag} 먼저 제안할 것 [결산 비교]`, await until(() => sheet.isVisible()))
  await close()
  await page.goto(`${BASE}/ops/clients/c_a?tab=docs&doc=financialStatements`, { waitUntil: 'networkidle' })
  const cell = page.getByTestId('doc-fin-financialStatements')
  await cell.waitFor({ timeout: 10000 }).catch(() => undefined)
  await shot(page, `7-cell-${vp.tag}`)
  await cell.click({ timeout: 3000 }).catch(() => undefined)
  check(`FY4 ${vp.tag} 재무제표 칸 [지난해와 견줘 보기]`, await until(() => sheet.isVisible()))
  await close()
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const box = page.getByTestId('home-ask').getByRole('textbox').first()
  await page.getByTestId('home-ask').click().catch(() => undefined)
  await box.fill('한빛정밀 작년이랑 결산 비교해 줘')
  await box.press('Enter')
  check(`FY4 ${vp.tag} 말로 → 그 업체의 그 창`, (await until(() => sheet.isVisible())) && /\/ops\/clients\/c_a/.test(page.url()) && !/fin=1/.test(page.url()), page.url())
  await close()

  await page.goto(`${BASE}/sales/meeting?client=c_a`, { waitUntil: 'networkidle' })
  await page.getByTestId('meeting-fin').waitFor({ timeout: 15000 }).catch(() => undefined)
  check(`FY4 ${vp.tag} 미팅 준비 — 새 결산 한 줄`, /^2026년 결산 — 지난해와 견줘 보기$/.test(await flat(page.getByTestId('meeting-fin'))), await flat(page.getByTestId('meeting-fin')))

  /* FY5 한 해만 · 가결산 */
  await page.goto(`${BASE}/ops/clients/c_b?fin=1`, { waitUntil: 'networkidle' })
  const empty = page.getByTestId('fin-empty')
  await empty.waitFor({ timeout: 10000 }).catch(() => undefined)
  check(`FY5 ${vp.tag} 한 해만 있으면 무엇을 올리면 되는지`, /2026년 결산 숫자만 있어요/.test(await flat(empty)), await flat(empty))
  await shot(page, `6-empty-${vp.tag}`)
  await page.getByTestId('fin-upload').click()
  await page.getByLabel('서류 파일 고르기').setInputFiles([file('가결산_재무제표.txt', fsText(GROW).replaceAll('한빛정밀(주)', '가람상사(주)'))])
  await page.waitForTimeout(2500)
  const more = page.getByRole('button', { name: /(올리기|넣기|저장)/ }).last()
  if (await more.isEnabled().catch(() => false)) await more.click().catch(() => undefined)
  await page.waitForTimeout(2500)
  const b = await stored(page, 'c_b')
  check(`FY5 ${vp.tag} 가결산은 한 해로 쓰지 않는다`, b.customFields.filter((f) => f.label.startsWith('결산 ')).length === 1 && b.factValues.revenue === '900000000', b.customFields)

  /* FY7 같은 업종 중소기업과 나란히 */
  await page.goto(`${BASE}/ops/clients/c_a?fin=1`, { waitUntil: 'networkidle' })
  const peer = page.getByTestId('peer-box')
  await peer.waitFor({ timeout: 10000 }).catch(() => undefined)
  const row = (k) => flat(peer.locator(`[data-testid="peer-row"][data-key="${k}"]`))
  check(`FY7 ${vp.tag} 자동차부품 제조 → 그 업종 · 우리 회사 2026년 · 같은 업종 2025년 · 숫자는 공식 표 그대로`, (await peer.getAttribute('data-code')) === 'C30' && (await row('margin')) === '영업이익률 4.8% 3.2%' && (await row('debt')) === '부채비율 238% 138%' && (await row('growth')) === '매출 증가율 11.1% 3.8%' && (await row('cover')) === '영업이익 ÷ 이자 2.6배 2.1배', [await peer.getAttribute('data-code'), await flat(peer.getByTestId('peer-table'))])
  check(`FY7 ${vp.tag} 어디 숫자인지 · 한 회사의 평균이 아니라고`, /한국은행 2025년 기업경영분석 — 자동차 · 부품 제조업 중소기업 8,289곳을 합쳐 셈한 비율이라 큰 회사 몫이 커요\./.test(await flat(peer)) && !/좋|나쁘|양호|위험|등급|가능성/.test(await flat(peer)), (await flat(peer)).slice(-200))
  await peer.scrollIntoViewIfNeeded()
  await shot(page, `9-peer-${vp.tag}`)
  // 등록증 글로 읽은 업종은 꺼 둔 채 — 맞는지 보고 켜야 고객에게 간다
  await page.getByTestId('fin-copy').click()
  const unasked = await clip()
  await page.getByTestId('peer-on').locator('input').check()
  await page.getByTestId('fin-copy').click()
  const withPeer = await clip()
  await page.getByTestId('peer-on').locator('input').uncheck()
  await page.getByTestId('fin-copy').click()
  const noPeer = await clip()
  const paper7 = ((await page.getByTestId('fin-paper').textContent()) ?? '').replace(/\s+/g, ' ')
  check(`FY7 ${vp.tag} 카톡 글에 나란히 — 켜야 들어가고 · 끄면 글 · 종이에서 같이 빠진다`, !/같은 업종|한국은행/.test(unasked) && withPeer.includes('- 영업이익률: 우리 회사 4.8% · 같은 업종 3.2%') && withPeer.includes('한국은행 2025년 기업경영분석의 2025년 중소기업 값') && !/같은 업종|한국은행/.test(noPeer + paper7), withPeer)
  check(`FY7 ${vp.tag} 창 넘침 0 · 단추 40px`, (await over(page)) <= 0 && (await small(page.locator('[role="dialog"]'))).length === 0, await small(page.locator('[role="dialog"]')))
  await close()
  await page.goto(`${BASE}/ops/clients/c_d?fin=1`, { waitUntil: 'networkidle' })
  await peer.waitFor({ timeout: 10000 }).catch(() => undefined)
  await peer.scrollIntoViewIfNeeded()
  check(`FY7 ${vp.tag} 제조 · 도매를 같이 하는 회사 — 숫자 대신 먼저 묻는다`, (await page.getByTestId('peer-table').count()) === 0 && (await page.getByTestId('peer-option').allInnerTexts()).join() === '금속가공제품 제조업,도매 · 소매업', await flat(peer))
  await shot(page, `10-peer-ask-${vp.tag}`)
  await page.getByTestId('peer-option').last().click()
  const kept = await until(async () => (await stored(page, 'c_d')).peerCode === 'G45-47')
  check(`FY7 ${vp.tag} 고르면 그 업종으로 · 업체 기록에 남는다 · 더는 묻지 않는다 · 사람이 골랐으니 종이에도`, kept && (await page.getByTestId('peer-on').getAttribute('data-on')) === '1' && /영업이익률 3\.0% 2\.4%/.test(await flat(page.getByTestId('peer-table'))) && (await page.getByTestId('peer-ask').count()) === 0, await flat(peer))
  await page.getByTestId('peer-select').selectOption('C25')
  check(`FY7 ${vp.tag} 견줄 업종은 언제든 바꾼다`, (await until(async () => (await stored(page, 'c_d')).peerCode === 'C25')) && /영업이익률 3\.0% 4\.1%/.test(await flat(page.getByTestId('peer-table'))), await flat(peer))
  await close()
  await page.goto(`${BASE}/ops/clients/c_e?fin=1`, { waitUntil: 'networkidle' })
  await sheet.waitFor()
  check(`FY7 ${vp.tag} 개인사업자 — 법인만 센 통계라 견주지 않는다`, (await peer.count()) === 0)
  await close()

  /* FY6 한계기업 — 예전에는 결산이 한 해뿐이라 '흑자' 로만 보고 지나갔다 */
  await page.goto(`${BASE}/ops/clients/c_c?tab=smart`, { waitUntil: 'networkidle' })
  await page.getByTestId('top-picks-fin').waitFor({ timeout: 15000 }).catch(() => undefined)
  await page.getByTestId('fold-smart-more').getByRole('button').first().click().catch(() => undefined)
  await page.getByTestId('top-picks-all').click().catch(() => undefined)
  const LIMIT = /3년 연속 번 돈\(영업이익\)으로 이자를 다 내지 못해 한계기업 제한에 걸려요/
  const card = await until(async () => LIMIT.test(await flat(page.locator('#module-verdicts'))), 8000)
  check(`FY6 ${vp.tag} 세 해 결산으로 3년 연속 이자를 못 번 것을 안다 — 정책자금 카드`, card, (await flat(page.locator('#module-verdicts'))).slice(0, 700))
  await shot(page, `8-limit-${vp.tag}`)
  await page.goto(`${BASE}/tools/policy-funding/diagnosis?client=c_c`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  await page.getByRole('button', { name: /결과|진단/ }).last().click().catch(() => undefined)
  const same = await until(async () => LIMIT.test(await flat(page.locator('main'))), 8000)
  check(`FY6 ${vp.tag} 진단 화면도 같은 글`, same, (await flat(page.locator('main'))).slice(-900))
  await ctx.close()
}
check('화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nfinyear: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
