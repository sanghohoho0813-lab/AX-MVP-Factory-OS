/**
 * qa:go — 약속 나서기(D-1043 · 연습 모드 · 외부 발송 0 · 지도/달력 사이트는 열지 않고 주소만 본다).
 *
 *   GO1 오늘 '업체 약속' 내일 방문 줄 [길찾기 · 달력] → 때 · 회사 주소 · 카카오맵/네이버지도 주소(층 · 호 빼고) · 받아 올 서류 · 통화 약속 줄에는 길찾기 0
 *   GO2 [다른 곳에서 만나요] → 그 약속에만 적힘(회사 주소 그대로) → 오늘 '보낼 안내' 약속 문구에 장소 한 줄
 *   GO3 구글 달력 주소(한국 오후 2시 = 세계시 05시) · 달력 파일 내려받기(시작 · 알림 둘 · 장소) → 업체 기록에 연 때
 *   GO4 업체 화면에서 시각을 고치면 '달력에는 …로 남아 있을 수 있어요' · 알림의 [달력에 넣기] → 창에도 예전 것을 지우라고
 *   GO5 회사 주소가 빈 업체 — 주소를 적으면 '회사 주소에도 적기' → 회사 정보에 들어감 · 가게 이름이면 묻지 않음
 *   GO6 말로 '한솔테크 길찾기 열어 줘' · 지난 약속이면 결과부터 · 일정 화면 줄에서도 · 약속이 옮겨지면 지난번 곳은 한 번 누르게
 *   GO7 390 — 넘침 0 · 단추 40px 이상 · 화면 오류 0
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync } from 'node:fs'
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
const NOW = new Date(`${TODAY}T10:00:00+09:00`)
const ago = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
const at = (n) => `${ago(n)}T03:00:00.000Z`
const fee = (id, label, amount, dueDate, over = {}) => ({ id, serviceKey: null, kind: 'deposit', label, amount, agentFee: null, agentName: '', agentPaidAt: null, dueDate, receivedAt: null, note: '', ...over })
const base = (id, name, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: '박한솔', status: 'active', nextAction: '', nextActionDueDate: '',
  contract: { signedAt: ago(30), kind: 'service' }, services: {}, documents: {}, fees: [], activity: [], createdAt: at(60), updatedAt: at(0), ...over,
})
const CLIENTS = [
  base('c_go', '한솔테크(주)', { businessAddress: '서울특별시 강남구 테헤란로 123, 4층 401호 (역삼동)', nextAction: '중간 점검 방문 · 오후 2시', nextActionDueDate: ago(-1),
    docRequests: [{ id: 'r1', sentAt: ago(1), sentAtIso: at(1), title: '서류 요청', items: [{ label: '사업자등록증', where: '' }, { label: '주주명부', where: '' }] }] }),
  base('c_call', '다움에너지', { businessAddress: '서울 중구 세종대로 110', nextAction: '전화 상담 · 오전 11시', nextActionDueDate: ago(-1) }),
  base('c_none', '가람정밀', { nextAction: '2차 미팅 · 오전 10시', nextActionDueDate: ago(-2) }),
  base('c_past', '새빛상사', { nextAction: '1차 미팅 · 오전 10시', nextActionDueDate: ago(2), businessAddress: '부산 해운대구 센텀중앙로 97' }),
]
const seed = `
  localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
  localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
  localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
`
const browser = await chromium.launch()
const errs = []
const stored = (page, id) => page.evaluate((x) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((c) => c.id === x), id)
const small = (loc) => loc.locator('button, a').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40).map((e) => `${e.textContent.trim().slice(0, 14)}:${Math.round(e.getBoundingClientRect().height)}`))
const over = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const shot = async (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) })
const until = async (fn, ms = 6000) => {
  const end = Date.now() + ms
  for (;;) {
    if (await fn()) return true
    if (Date.now() > end) return false
    await new Promise((r) => setTimeout(r, 100))
  }
}

const run = async (name, viewport, touch) => {
  const ctx = await browser.newContext({ viewport, ...(touch ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'], locale: 'ko-KR', timezoneId: 'Asia/Seoul', acceptDownloads: true })
  // 지도 · 달력 사이트로는 나가지 않는다 — 누르면 어떤 주소를 여는지만 적는다
  const opened = []
  await ctx.route(/calendar\.google\.com|map\.kakao\.com|map\.naver\.com/, (r) => {
    opened.push(r.request().url())
    return r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' })
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.clock.install({ time: NOW })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seed)
  const t = (id) => page.getByTestId(id)
  const closeSheet = async () => {
    await page.keyboard.press('Escape')
    await t('go-sheet').waitFor({ state: 'hidden' })
  }

  /* GO1 */
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  const more = t('today-appointments-more')
  if (await more.count()) await more.click()
  const row = page.locator('[data-testid="today-appointments"] li', { hasText: '한솔테크' })
  const callRow = page.locator('[data-testid="today-appointments"] li', { hasText: '다움에너지' })
  check(`${name} GO1 내일 방문 줄에 [길찾기 · 달력] · 통화 약속 줄에는 없음`, (await row.getByTestId('today-appt-go').count()) === 1 && (await callRow.getByTestId('today-appt-go').count()) === 0)
  await row.scrollIntoViewIfNeeded()
  await shot(page, `GO1-${name}-row`)
  const inside = await row.evaluate((li) => {
    const r = li.getBoundingClientRect()
    return [...li.querySelectorAll('a, button')].every((e) => e.getBoundingClientRect().right <= r.right + 0.5)
  })
  check(`${name} GO7 약속 줄의 단추가 칸 밖으로 나가지 않음`, inside)
  await row.getByTestId('today-appt-go').click()
  await t('go-sheet').waitFor()
  const sheet = await t('go-sheet').innerText()
  const kakao = decodeURIComponent((await t('go-kakao').getAttribute('href')) ?? '')
  const naver = decodeURIComponent((await t('go-naver').getAttribute('href')) ?? '')
  check(`${name} GO1 창 — 내일 때 · 회사 주소 · 받아 올 서류 둘`, /12월 31일\(목\) 오후 2시/.test(sheet) && sheet.includes('내일') && sheet.includes('테헤란로 123, 4층') && sheet.includes('회사 주소') && /받아 올 서류 2/.test(sheet) && sheet.includes('주주명부'), sheet)
  check(`${name} GO1 지도 주소는 도로명까지만(층 · 호 0)`, kakao.endsWith('/link/search/서울특별시 강남구 테헤란로 123') && naver.endsWith('/p/search/서울특별시 강남구 테헤란로 123'), [kakao, naver])
  await shot(page, `GO1-${name}-sheet`)
  if (touch) check(`${name} GO7 창 넘침 0 · 단추 40px 이상`, (await over(page)) <= 0 && (await small(t('go-sheet'))).length === 0, [await over(page), await small(t('go-sheet'))])
  await t('go-copy').click()
  check(`${name} GO1 [주소 복사] 는 적힌 주소 그대로`, await until(async () => (await page.evaluate(() => navigator.clipboard.readText())) === '서울특별시 강남구 테헤란로 123, 4층 401호 (역삼동)'))

  /* GO2 */
  await t('go-other').click()
  await t('go-place-input').fill('강남역 11번 출구 스타벅스')
  check(`${name} GO2 가게 이름이면 회사 주소에 적을지 묻지 않음`, (await t('go-to-company').count()) === 0)
  await t('go-place-save').click()
  check(`${name} GO2 이번 약속에만 적힘 · 회사 주소 그대로`, await until(async () => (await stored(page, 'c_go')).apptGo?.place === '강남역 11번 출구 스타벅스') && (await stored(page, 'c_go')).businessAddress.includes('테헤란로') && (await t('go-place').innerText()).includes('이번 약속에만'), (await stored(page, 'c_go')).apptGo)

  /* GO3 */
  const g = new URL((await t('go-google').getAttribute('href')) ?? 'http://x')
  check(`${name} GO3 구글 달력 — 오후 2시 = 세계시 05시 · 만나는 곳 · 업체 화면 주소 · 전화 0`, g.searchParams.get('dates') === '20261231T050000Z/20261231T060000Z' && g.searchParams.get('location') === '강남역 11번 출구 스타벅스' && (g.searchParams.get('details') ?? '').endsWith('/ops/clients/c_go') && !g.href.includes('1111'), g.href)
  const [dl] = await Promise.all([page.waitForEvent('download'), t('go-ics').click()])
  const ics = readFileSync(await dl.path(), 'utf8').replace(/\r\n /g, '')
  check(`${name} GO3 달력 파일 — 이름 · 시작 · 장소 · 알림 둘`, dl.suggestedFilename() === 'appointment-2026-12-31.ics' && ics.includes('DTSTART:20261231T050000Z') && ics.includes('LOCATION:강남역 11번 출구 스타벅스') && (ics.match(/BEGIN:VALARM/g) ?? []).length === 2, [dl.suggestedFilename(), ics])
  check(`${name} GO3 업체 기록에 연 때가 남음('넣었어요' 라고 하지 않음)`, await until(async () => (await stored(page, 'c_go')).apptGo?.cal?.text === '중간 점검 방문 · 오후 2시') && !(await t('go-sheet').innerText()).includes('넣었어요'), (await stored(page, 'c_go')).apptGo)
  const [pop] = await Promise.all([ctx.waitForEvent('page'), t('go-google').click()])
  await pop.close()
  check(`${name} GO3 [구글 달력] 은 새 창으로`, opened.some((u) => u.startsWith('https://calendar.google.com/calendar/render')), opened)
  await closeSheet()

  /* GO2 끝 — 보낼 안내 */
  await page.goto(`${BASE}/ops/clients/c_go?notices=1`, { waitUntil: 'networkidle' })
  const notice = page.locator('[data-testid="notice-row"][data-kind="meet"]')
  await notice.waitFor()
  if (!(await notice.getByTestId('notice-text').count())) await notice.getByText('문구 보기').click()
  check(`${name} GO2 약속 안내 문구에 장소 한 줄`, await until(async () => (await notice.innerText()).includes('장소: 강남역 11번 출구 스타벅스')), await notice.innerText())
  await shot(page, `GO2-${name}-notice`)
  await page.keyboard.press('Escape')

  /* GO4 */
  await page.goto(`${BASE}/ops/clients/c_go`, { waitUntil: 'networkidle' })
  const step = t('next-step')
  check(`${name} GO4 고치기 전 — 달력 말 없음 · [길찾기 · 달력]`, (await t('next-step-stale').count()) === 0 && (await t('next-step-go').innerText()) === '길찾기 · 달력')
  await step.scrollIntoViewIfNeeded()
  await shot(page, `GO4-${name}-line`)
  await t('next-step-edit').click()
  await t('next-step-time').selectOption('오후 4시')
  await t('next-step-save').click()
  await t('next-step-stale').waitFor()
  check(`${name} GO4 시각을 고치면 달력에 남은 예전 때를 알림`, (await t('next-step-stale').innerText()).includes('12월 31일(목) 오후 2시로'), await t('next-step-stale').innerText())
  await shot(page, `GO4-${name}-stale`)
  await page.getByRole('button', { name: '달력에 넣기', exact: true }).last().click()
  await t('go-sheet').waitFor()
  check(`${name} GO4 저장 알림의 [달력에 넣기] → 고친 때로 열림 · 예전 것은 지우라고`, (await t('go-when').innerText()).includes('오후 4시') && (await t('go-stale').innerText()).includes('오후 2시') && new URL(await t('go-google').getAttribute('href')).searchParams.get('dates')?.startsWith('20261231T070000Z'), await t('go-sheet').innerText())
  await shot(page, `GO4-${name}-sheet`)
  await closeSheet()

  /* GO6 약속이 옮겨지면 */
  await t('next-step-edit').click()
  await step.locator('input[type="date"]').fill(ago(-5))
  await t('next-step-save').click()
  await until(async () => (await stored(page, 'c_go')).nextActionDueDate === ago(-5))
  await t('next-step-go').click()
  await t('go-sheet').waitFor()
  const back = await t('go-place').innerText()
  await t('go-other').click()
  check(`${name} GO6 약속 날이 바뀌면 다시 회사 주소 · 지난번 곳은 한 번 누르게`, back.includes('테헤란로') && (await t('go-last').innerText()).includes('강남역 11번 출구 스타벅스'), back)
  await closeSheet()

  /* GO5 */
  await page.goto(`${BASE}/ops/clients/c_none?go=1`, { waitUntil: 'networkidle' })
  await t('go-sheet').waitFor()
  check(`${name} GO5 주소를 모르면 바로 묻는다 · 주소 값은 지움(?go)`, (await t('go-place-input').count()) === 1 && (await t('go-kakao').count()) === 0 && !page.url().includes('go=1'), page.url())
  await t('go-place-input').fill('경기 화성시 동탄대로 636-3 B동 1204호')
  await t('go-to-company').waitFor()
  await shot(page, `GO5-${name}-ask`)
  await t('go-place-save').click()
  check(`${name} GO5 '회사 주소에도 적기' → 회사 정보에`, await until(async () => (await stored(page, 'c_none')).businessAddress === '경기 화성시 동탄대로 636-3 B동 1204호') && !(await stored(page, 'c_none')).apptGo?.place && (await t('go-sheet').getAttribute('data-place')) === 'company', await stored(page, 'c_none').then((c) => [c.businessAddress, c.apptGo]))
  await closeSheet()

  /* GO6 */
  await page.goto(`${BASE}/ops/clients/c_past?go=1`, { waitUntil: 'networkidle' })
  check(`${name} GO6 지난 약속이면 창 대신 결과부터 · 단추도 없음`, await until(async () => (await page.locator('body').innerText()).includes('지난 약속이에요')) && (await t('go-sheet').count()) === 0 && (await t('next-step-go').count()) === 0)
  await page.goto(`${BASE}/ops/calendar`, { waitUntil: 'networkidle' })
  const cal = t('calendar-appt-go').first()
  if (!(await cal.count())) {
    const dayCell = page.locator(`[data-date="${ago(-1)}"]`).first()
    if (await dayCell.count()) await dayCell.click()
  }
  if (await cal.count()) {
    await cal.scrollIntoViewIfNeeded()
    await shot(page, `GO6-${name}-calendar`)
    await cal.click()
    await t('go-sheet').waitFor()
    check(`${name} GO6 일정 화면 약속 줄에서도 같은 창`, true)
    await closeSheet()
  } else check(`${name} GO6 일정 화면 약속 줄에서도 같은 창`, false, '단추를 못 찾음')
  await page.goto(BASE + '/?ask=' + encodeURIComponent('한솔테크 길찾기 열어 줘'), { waitUntil: 'networkidle' })
  check(`${name} GO6 말로 '한솔테크 길찾기 열어 줘' → 그 업체 창`, await until(async () => (await t('go-sheet').count()) === 1 && page.url().includes('/ops/clients/c_go')), page.url())
  await ctx.close()
}

await run('PC', { width: 1440, height: 900 }, false)
await run('390', { width: 390, height: 844 }, true)
check('GO7 화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\n약속 나서기: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
