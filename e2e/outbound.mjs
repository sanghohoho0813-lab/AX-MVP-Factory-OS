/**
 * qa:outbound — D-653 오늘 고객에게 보낼 안내(알림톡 전 단계 · 외부 발송 0).
 *
 *   O1 오늘 머리 줄 '보낼 안내 6건'(내일 미팅 · 지난 돈 · 서류 4일째 · 오늘 돈 · 곧 돈 둘) — 내부 할 일(견적서 보내기)은 안 셈
 *   O2 누르면 아래 판 — 처음 5줄 + [1건 더 보기] · 순서(약속 → 지난 돈 → 서류 → 오늘 돈 → 곧 돈)
 *   O3 [문구 보기] — '김내일 대표님' · 내일 날짜(요일) · 오후 2시 · 2차 미팅
 *   O4 [문구 복사] — 복사된 글 = 보이는 글 · 알림 한 줄
 *   O5 입금 안내 문구에 영업자 이름 · 수수료 0 · 지난 돈은 빨간 글자
 *   O6 약속 [보냈어요] → 그 줄 빠짐(5건) · 업체 기록 notices · 활동 기록 '고객에게 안내 보냄'
 *   O7 [되돌리기] → 그 줄 다시(6건) · 기록 지움
 *   O8 서류 [보냈어요] → 그 요청의 다시 부탁한 날 = 오늘(서류함과 같은 기록) · 줄 빠짐
 *   O9 새로 고쳐도 그대로(업체 기록에 저장)
 *   O10 보낼 것이 없는 계정 — 단추 0
 *   O11 390 — 머리 줄에 단추 · 판 넘침 0 · 단추 40px 이상
 *   O12 JS 오류 0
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
    console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700))
  }
}

const NOW = new Date('2026-11-24T09:00:00+09:00')
const base = (id, name, over = {}) => ({
  id,
  companyName: name,
  contactName: '',
  contactPhone: '010-1111-2222',
  representativeName: '',
  status: 'active',
  nextAction: '',
  nextActionDueDate: '',
  services: {},
  documents: {},
  fees: [],
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  ...over,
})
const fee = (id, over) => ({ id, serviceKey: null, kind: 'deposit', label: '착수금', amount: 3_300_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '', ...over })
const CLIENTS = [
  base('c_meet', '(주)내일미팅', { representativeName: '김내일', nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: '2026-11-25' }),
  base('c_fee', '(주)입금지남', { representativeName: '박지남', fees: [fee('f_over', { dueDate: '2026-11-20', agentFee: 500_000, agentName: '최영업' })] }),
  base('c_docs', '(주)서류기다림', {
    representativeName: '이서류',
    docRequests: [{ id: 'r1', sentAt: '2026-11-20', sentAtIso: '2026-11-20T01:00:00.000Z', title: '서류 요청', items: [{ label: '대표님 생년월일', where: '' }, { label: '주주 구성 메모', where: '' }] }],
  }),
  base('c_today', '(주)오늘입금', { fees: [fee('f_today', { dueDate: '2026-11-24', label: '잔금', amount: 1_100_000 })] }),
  base('c_soon1', '(주)곧입금가', { fees: [fee('f_s1', { dueDate: '2026-11-25', label: '중도금' })] }),
  base('c_soon2', '(주)곧입금나', { fees: [fee('f_s2', { dueDate: '2026-11-26', label: '중도금' })] }),
  base('c_internal', '(주)내부할일', { nextAction: '견적서 보내기', nextActionDueDate: '2026-11-25' }),
]
const seed = (clients) => `
  localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
  localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(clients))});
  localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
`
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]'))

const browser = await chromium.launch()
const errs = []
const open = async (viewport, clients) => {
  const ctx = await browser.newContext({ viewport, permissions: ['clipboard-read', 'clipboard-write'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.clock.setFixedTime(NOW)
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seed(clients))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('today-hero-line').waitFor()
  return { ctx, page }
}

// ---------------------------------------------------------------- PC
const { ctx, page } = await open({ width: 1440, height: 900 }, CLIENTS)
const btn = page.getByTestId('today-notices-open')
await btn.waitFor({ timeout: 10_000 })
check("O1 오늘 머리 줄 '보낼 안내 6건' — 내부 할 일은 안 셈", (await btn.innerText()).trim() === '보낼 안내 6건' && (await btn.getAttribute('data-count')) === '6', await btn.innerText())
await btn.click()
const sheet = page.getByTestId('notice-sheet')
await sheet.waitFor()
await page.waitForTimeout(800)
const rows = sheet.getByTestId('notice-row')
const kinds = await rows.evaluateAll((els) => els.map((e) => `${e.getAttribute('data-kind')}:${e.getAttribute('data-client')}`))
check(
  'O2 판 — 처음 5줄 + [1건 더 보기] · 순서 약속 → 지난 돈 → 서류 → 오늘 돈 → 곧 돈',
  kinds.join('|') === 'meet:c_meet|fee:c_fee|docs:c_docs|fee:c_today|fee:c_soon1' && (await sheet.getByTestId('notice-more').innerText()).trim() === '1건 더 보기',
  kinds,
)
if (SHOTS) await page.screenshot({ path: join(SHOTS, 'outbound-sheet-pc.png') })
const meetRow = rows.filter({ has: page.locator('[data-client="c_meet"]') }).first()
const meet = sheet.locator('[data-testid="notice-row"][data-client="c_meet"]')
await meet.getByTestId('notice-peek').click()
const meetText = await meet.getByTestId('notice-text').innerText()
check(
  "O3 [문구 보기] — '김내일 대표님' · 내일 11월 25일(수) 오후 2시 2차 미팅",
  meetText.startsWith('안녕하세요, 김내일 대표님.') && meetText.includes('내일 11월 25일(수) 오후 2시 2차 미팅 일정 확인차') && (await meet.getByTestId('notice-title').innerText()) === '내일 2차 미팅 · 오후 2시',
  meetText,
)
void meetRow
await meet.getByTestId('notice-copy').click()
await page.waitForTimeout(300)
const clip = await page.evaluate(() => navigator.clipboard.readText())
const toast1 = await page.getByTestId('toast-stack').innerText().catch(() => '')
check('O4 [문구 복사] — 복사된 글 = 보이는 글 · 알림', clip.replace(/\r/g, '') === meetText.replace(/\r/g, '') && /문구를 복사했어요/.test(toast1), { clip: clip.slice(0, 80), toast1 })
const feeRow = sheet.locator('[data-testid="notice-row"][data-client="c_fee"]')
await feeRow.getByTestId('notice-peek').click()
const feeText = await feeRow.getByTestId('notice-text').innerText()
const feeColor = await feeRow.getByTestId('notice-title').evaluate((e) => getComputedStyle(e).color)
check(
  'O5 입금 안내 — 지난 날 · 330만원 · 영업자 이름 · 수수료 0 · 지난 돈은 빨간 글자',
  feeText.includes('11월 20일(금) 입금 예정이었던 착수금 330만원 건이') && !feeText.includes('최영업') && !feeText.includes('50만원') &&
    (await feeRow.getByTestId('notice-title').innerText()) === '착수금 330만원 · 예정일 4일 지남' && /rgb\((1[5-9]\d|2\d\d), (\d|[1-7]\d), (\d|[1-7]\d)\)/.test(feeColor),
  { feeText, feeColor },
)
await meet.getByTestId('notice-sent').click()
await page.waitForFunction(() => !document.querySelector('[data-testid="notice-row"][data-client="c_meet"]'), null, { timeout: 8000 })
const afterMeet = await stored(page)
const recMeet = afterMeet.find((c) => c.id === 'c_meet')
check(
  "O6 약속 [보냈어요] → 그 줄 빠짐 · 업체 기록 notices['meet:2026-11-25'] · 활동 기록 '고객에게 안내 보냄' · 머리 줄 5건",
  recMeet?.notices?.['meet:2026-11-25'] === '2026-11-24' && recMeet.activity?.[0]?.kind === 'notice' && /고객에게 안내 보냄 — 내일 2차 미팅/.test(recMeet.activity[0].text) &&
    (await page.getByTestId('today-notices-open').innerText()).trim() === '보낼 안내 5건',
  { notices: recMeet?.notices, act: recMeet?.activity?.[0] },
)
await page.getByTestId('toast-action').filter({ hasText: '되돌리기' }).last().click()
await page.waitForFunction(() => !!document.querySelector('[data-testid="notice-row"][data-client="c_meet"]'), null, { timeout: 8000 })
const undone = (await stored(page)).find((c) => c.id === 'c_meet')
check(
  "O7 [되돌리기] → 그 줄 다시 · notices 지움 · 활동 기록 지움 · 6건",
  !undone?.notices?.['meet:2026-11-25'] && !(undone?.activity ?? []).some((a) => a.kind === 'notice') && (await page.getByTestId('today-notices-open').innerText()).trim() === '보낼 안내 6건',
  { notices: undone?.notices },
)
const docsRow = sheet.locator('[data-testid="notice-row"][data-client="c_docs"]')
await docsRow.getByTestId('notice-peek').click()
const docsText = await docsRow.getByTestId('notice-text').innerText()
await docsRow.getByTestId('notice-sent').click()
await page.waitForFunction(() => !document.querySelector('[data-testid="notice-row"][data-client="c_docs"]'), null, { timeout: 8000 })
const recDocs = (await stored(page)).find((c) => c.id === 'c_docs')
check(
  "O8 서류 [보냈어요] → 그 요청의 다시 부탁한 날 = 오늘(서류함과 같은 기록) · 남은 것만 다시 부탁하는 글",
  recDocs?.docRequests?.[0]?.resentAt === '2026-11-24' && docsText.includes('아래 2가지가 아직 도착하지 않아 다시 부탁드립니다') && docsText.includes('1. 대표님 생년월일'),
  { req: recDocs?.docRequests?.[0], docsText: docsText.slice(0, 160) },
)
await page.keyboard.press('Escape')
await page.reload({ waitUntil: 'networkidle' })
await page.getByTestId('today-notices-open').waitFor()
check('O9 새로 고쳐도 그대로 — 5건(서류 보낸 것 빠짐)', (await page.getByTestId('today-notices-open').innerText()).trim() === '보낼 안내 5건')
// D-747 보낸 글은 Ctrl K 에서 다시 찾는다 — 보낸 글의 낱말로 '보낸 안내' 묶음 → 누르면 그 업체 · 되돌린 것(O7 약속)은 안 나옴
{
  await page.keyboard.press('Control+k')
  const dlg = page.getByRole('dialog', { name: '빠른 이동 검색' })
  await dlg.getByRole('textbox').fill('2차 미팅 일정')
  await page.waitForTimeout(800)
  const undone = await dlg.getByTestId('search-group').allInnerTexts()
  await dlg.getByRole('textbox').fill('주주 구성 메모')
  await page.waitForTimeout(800)
  const groups = await dlg.getByTestId('search-group').allInnerTexts()
  const hit = dlg.locator('button', { hasText: '서류 2가지 · 4일째 안 옴' }).first()
  const sub = await hit.innerText().catch(() => '')
  check("O9b D-747 보낸 안내 찾기 — 보낸 글 낱말로 Ctrl K '보낸 안내' 묶음 · 업체 · 제목 · '11/24 보냄' · 되돌린 약속 안내는 안 나옴", groups.includes('보낸 안내') && sub.includes('(주)서류기다림') && sub.includes('11/24 보냄') && !undone.includes('보낸 안내'), { groups, undone, sub })
  await hit.click().catch(() => {})
  await page.waitForURL(/\/ops\/clients\/c_docs/, { timeout: 8000 }).catch(() => {})
  check('O9c 누르면 그 업체 화면', page.url().includes('/ops/clients/c_docs'), page.url())
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
}
await ctx.close()

// ---------------------------------------------------------------- 보낼 것 없음
{
  const { ctx: c2, page: p2 } = await open({ width: 1440, height: 900 }, [CLIENTS[6]])
  await p2.waitForTimeout(800)
  check('O10 보낼 것이 없는 계정 — 단추 0', (await p2.getByTestId('today-notices-open').count()) === 0)
  await c2.close()
}

// ---------------------------------------------------------------- 휴대폰 390
{
  const { ctx: c3, page: p3 } = await open({ width: 390, height: 844 }, CLIENTS)
  const b3 = p3.getByTestId('today-notices-open')
  await b3.waitFor({ timeout: 10_000 })
  const hb = await b3.boundingBox()
  await b3.click()
  await p3.getByTestId('notice-sheet').waitFor()
  await p3.waitForTimeout(900)
  const over = await p3.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  const small = await p3.getByTestId('notice-sheet').locator('button').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40 && e.getAttribute('data-testid') !== 'notice-peek' && e.getAttribute('data-testid') !== 'notice-more').map((e) => e.textContent?.trim()))
  check('O11 390 — 머리 줄 단추가 첫 화면 안 · 판 옆 넘침 0 · 판 안 단추 40px 이상', !!hb && hb.y < 844 && over <= 0 && small.length === 0, { hb, over, small })
  if (SHOTS) await p3.screenshot({ path: join(SHOTS, 'outbound-sheet-390.png') })
  await p3.keyboard.press('Escape')
  await p3.waitForTimeout(400)
  if (SHOTS) await p3.screenshot({ path: join(SHOTS, 'outbound-today-390.png') })
  await c3.close()
}

// ---------------------------------------------------------------- D-658 새 상담 신청 첫 인사 · D-660 업체 머리 '지금 할 것'
{
  // D-1018 다른 업체들과 번호가 같으면 '같은 분의 기록' 줄이 뜬다 — 이 분은 제 번호로
  const lead = base('c_lead', '홍길동', { contactName: '홍길동', contactPhone: '010-9999-1111', representativeName: '', nextAction: '상담 신청 — 연락드리기', nextActionDueDate: '2026-11-24', status: 'waiting' })
  const { ctx: c4, page: p4 } = await open({ width: 1440, height: 900 }, [CLIENTS[0], CLIENTS[2], lead])
  const chip = p4.getByTestId('today-notices-open')
  await chip.waitFor({ timeout: 10_000 })
  // D-673 새 상담 신청은 종에도 — '새 상담 신청 · 홍길동 · 첫 인사 보내기' → 오늘 보낼 안내 판이 바로(주소 값은 지워짐)
  {
    await p4.getByRole('button', { name: /챙길 것/ }).click()
    const bellHello = p4.getByTestId('bell-hello')
    await bellHello.waitFor({ timeout: 8000 }).catch(() => {})
    const bellText = ((await bellHello.innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
    await bellHello.click().catch(() => {})
    const opened = p4.getByTestId('notice-sheet')
    await opened.waitFor({ timeout: 5000 }).catch(() => {})
    await p4.waitForTimeout(300)
    check(
      "N0 D-673 종에 '새 상담 신청 · 홍길동 · 첫 인사 보내기' → 누르면 오늘 보낼 안내 판이 열린 채(맨 위가 첫 인사) · 주소의 notices 값은 지워짐",
      /새 상담 신청/.test(bellText) && /홍길동 · 첫 인사 보내기/.test(bellText) && (await opened.getByTestId('notice-row').first().getAttribute('data-kind').catch(() => '')) === 'hello' && !new URL(p4.url()).searchParams.has('notices'),
      `${bellText} | ${p4.url()}`,
    )
    if (SHOTS) { await p4.waitForTimeout(600); await p4.screenshot({ path: join(SHOTS, 'bell-hello-pc.png') }) }
    await p4.keyboard.press('Escape')
    await p4.waitForTimeout(400)
  }
  await chip.click()
  const sheet4 = p4.getByTestId('notice-sheet')
  await sheet4.waitFor()
  const first = sheet4.getByTestId('notice-row').first()
  await first.getByTestId('notice-peek').click()
  const helloText = await first.getByTestId('notice-text').innerText()
  check(
    "N1 D-658 상담 신청 링크로 들어온 곳 — 맨 위 '첫 인사' · '새 상담 신청 · 오늘 들어옴' · 감사 · 통화 편한 시간 · 3건",
    (await chip.innerText()).trim() === '보낼 안내 3건' && (await first.getAttribute('data-kind')) === 'hello' && /첫 인사/.test(await first.innerText()) && /새 상담 신청 · 오늘 들어옴/.test(await first.innerText()) &&
      helloText.startsWith('안녕하세요, 홍길동님.') && /상담 신청해 주셔서 감사합니다/.test(helloText) && /통화 편하신 시간/.test(helloText),
    helloText,
  )
  const call = first.getByTestId('call-button')
  check('N1b D-671 줄마다 전화 단추 — 글 대신 바로 통화(tel: 번호 · 44px) · 문구 · 수수료가 주소에 실리지 않음', (await call.getAttribute('href')) === 'tel:01099991111' && ((await call.boundingBox())?.height ?? 0) >= 44 && (await sheet4.getByTestId('call-button').count()) === 3, await call.getAttribute('href'))
  if (SHOTS) await p4.screenshot({ path: join(SHOTS, 'outbound-hello-pc.png') })
  await first.getByTestId('notice-sent').click()
  await p4.waitForTimeout(700)
  const leadRec = (await stored(p4)).find((c) => c.id === 'c_lead')
  check("N2 [보냈어요] → 'hello:날짜' 로 남고 목록에서 빠짐 · 할 일('상담 신청 — 연락드리기')은 그대로(통화는 사람이 끝낸다)", leadRec?.notices?.['hello:2026-11-24'] === '2026-11-24' && leadRec.nextAction === '상담 신청 — 연락드리기' && (await sheet4.getByTestId('notice-row').count()) === 2, leadRec?.notices)
  await p4.keyboard.press('Escape')
  // 업체 화면 — D-667 알약 하나('일 순서 안내' 줄 자리 · 글자 수 그대로). 여럿이면 '지금 할 것 n' → 목록 판
  await p4.goto(BASE + '/ops/clients/c_docs?tab=overview', { waitUntil: 'networkidle' })
  const now = p4.getByTestId('client-now')
  await now.waitFor({ timeout: 8000 }).catch(() => {})
  const nowText = (await now.innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
  const guideText = (await p4.getByTestId('step-guide').innerText().catch(() => '')).replace(/\s+/g, ' ')
  check(
    "N3 D-660 · D-667 업체 '지금 할 것' — 알약 하나 '지금 할 것 2'(3일 넘은 요청이 있어 빨간 글자) · '일 순서 안내' 줄 자리에(그 글은 화면 읽기 전용으로)",
    nowText === '지금 할 것 2' && (await now.getAttribute('data-kind')) === 'many' && /text-danger-700/.test((await now.locator('span').first().getAttribute('class')) ?? '') &&
      (await p4.getByTestId('step-guide').getByTestId('client-now').count()) === 1 && /sr-only/.test((await p4.getByTestId('step-count').getAttribute('class')) ?? ''),
    `${nowText} | ${guideText}`,
  )
  if (SHOTS) await p4.screenshot({ path: join(SHOTS, 'client-now-pc.png') })
  await now.click()
  const nowSheet = p4.getByTestId('client-now-sheet')
  await nowSheet.waitFor({ timeout: 5000 }).catch(() => {})
  const sheetText = (await nowSheet.innerText().catch(() => '')).replace(/\s+/g, ' ')
  check("N3b 누르면 판 — 보낼 안내 1건 [문구 보기] · 서류 요청 4일째 0/2 [서류함에서 보기]", /보낼 안내 1건 문구 보기/.test(sheetText) && /서류 요청 4일째 0\/2 서류함에서 보기/.test(sheetText), sheetText)
  if (SHOTS) { await p4.waitForTimeout(600); await p4.screenshot({ path: join(SHOTS, 'client-now-sheet-pc.png') }) }
  await nowSheet.getByTestId('now-docreq').click()
  await p4.waitForTimeout(500)
  const pill4 = p4.getByTestId('client-now')
  check(
    "N4 [서류 요청 …] → 서류 탭 · 그 탭에서는 서류 두 가지를 세지 않음(요청한 서류 판이 같은 줄) → 알약은 '보낼 안내 1' 하나",
    new URL(p4.url()).searchParams.get('tab') === 'docs' && (await p4.getByTestId('client-now-sheet').count()) === 0 && (await p4.getByTestId('doc-req-row').count()) === 1 &&
      (await pill4.innerText().catch(() => '')).replace(/\s+/g, ' ').trim() === '보낼 안내 1' && (await pill4.getAttribute('data-kind')) === 'notices',
    await pill4.innerText().catch(() => ''),
  )
  // 하나뿐이면 누르자마자 그 판(목록 판을 거치지 않음)
  await pill4.click()
  const s5 = p4.getByTestId('notice-sheet')
  await s5.waitFor()
  const rows5 = await s5.getByTestId('notice-row').count()
  await s5.getByTestId('notice-sent').first().click()
  await p4.waitForTimeout(800)
  const emptyLine = await s5.getByTestId('notice-empty').count()
  await p4.keyboard.press('Escape')
  await p4.waitForTimeout(300)
  const docsRec = (await stored(p4)).find((c) => c.id === 'c_docs')
  check(
    "N5 하나뿐인 알약 → 바로 문구 판(이 업체 것만 1줄) · [보냈어요] → 다시 부탁한 날이 서류함 요청에 · 판은 '다 보냈어요' 로 남고 · 알약은 사라지고 그 자리는 다시 '일 순서 안내'",
    rows5 === 1 && emptyLine === 1 && docsRec?.docRequests?.[0]?.resentAt === '2026-11-24' && (await p4.getByTestId('client-now').count()) === 0 && !/sr-only/.test((await p4.getByTestId('step-count').getAttribute('class')) ?? '') &&
      /일 순서 안내/.test(await p4.getByTestId('step-count').innerText()) && /오늘 다시|다시 보냄|오늘/.test(await p4.getByTestId('doc-req-row').innerText()),
    { rows5, emptyLine, req: docsRec?.docRequests?.[0], row: await p4.getByTestId('doc-req-row').innerText().catch(() => '') },
  )
  await p4.goto(BASE + '/ops/clients/c_meet', { waitUntil: 'networkidle' })
  await p4.waitForTimeout(600)
  check("N6 다른 업체(내일 미팅) — '보낼 안내 1' 알약 하나", (await p4.getByTestId('client-now').innerText().catch(() => '')).replace(/\s+/g, ' ').trim() === '보낼 안내 1' && (await p4.getByTestId('client-now').getAttribute('data-kind')) === 'notices')
  await p4.goto(BASE + '/ops/clients/c_lead', { waitUntil: 'networkidle' })
  await p4.waitForTimeout(600)
  check("N7 첫 인사를 보낸 잠재고객 — 알약 없음 · 그 자리는 '일 순서 안내'", (await p4.getByTestId('client-now').count()) === 0 && /일 순서 안내/.test(await p4.getByTestId('step-count').innerText().catch(() => '')))
  // 390 — 줄이 옆으로 넘치지 않음
  await p4.setViewportSize({ width: 390, height: 844 })
  await p4.goto(BASE + '/ops/clients/c_meet?tab=overview', { waitUntil: 'networkidle' })
  await p4.waitForTimeout(600)
  const over4 = await p4.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('N8 390 — 옆 넘침 0 · 알약 높이 36px 이상', over4 <= 0 && ((await p4.getByTestId('client-now').boundingBox())?.height ?? 0) >= 36, String(over4))
  if (SHOTS) await p4.screenshot({ path: join(SHOTS, 'client-now-390.png') })
  await c4.close()
}

// ---------------------------------------------------------------- D-666 서류 받았다고 알리기(받은 것 · 남은 것 한 줄 — 사흘째 독촉과 겹치지 않음)
{
  const slug = 'abcdefghij0123456789'
  const got = base('c_got', '(주)서류도착', {
    representativeName: '정도착',
    uploadHint: { slug, until: '2026-12-08' },
    docRequests: [{ id: 'r5', sentAt: '2026-11-20', sentAtIso: '2026-11-20T01:00:00.000Z', title: '서류 요청', items: [{ label: '대표님 생년월일', where: '', doneAt: '2026-11-24' }, { label: '주주 구성 메모', where: '' }] }],
  })
  const { ctx: c5, page: p5 } = await open({ width: 390, height: 844 }, [got])
  const chip = p5.getByTestId('today-notices-open')
  await chip.waitFor({ timeout: 10_000 })
  await chip.click()
  const sheet = p5.getByTestId('notice-sheet')
  await sheet.waitFor()
  const rows = sheet.getByTestId('notice-row')
  const row = rows.first()
  await row.getByTestId('notice-peek').click()
  const text = await row.getByTestId('notice-text').innerText()
  check(
    "N9 D-666 부탁한 서류 하나가 들어온 날 — 한 줄만('받았다고 알리기' · 4일째 독촉 줄은 따로 안 뜸) · '서류 1가지 받음 · 남은 1가지'",
    (await rows.count()) === 1 && (await row.getAttribute('data-kind')) === 'got' && /받았다고 알리기/.test(await row.innerText()) && /서류 1가지 받음 · 남은 1가지/.test(await row.getByTestId('notice-title').innerText()),
    await row.innerText(),
  )
  check(
    'N10 문구 — 잘 받았습니다 · 받은 서류 · 아직 남은 서류 · 올리기 주소(끝인사 앞) · 수수료 · OS 이름 0',
    text.startsWith('안녕하세요, 정도착 대표님.') && /보내 주신 서류 잘 받았습니다/.test(text) && /받은 서류\n1\. 대표님 생년월일/.test(text) && /아직 남은 서류\n1\. 주주 구성 메모/.test(text) &&
      text.includes(`/up/${slug}`) && text.indexOf(`/up/${slug}`) < text.indexOf('편하실 때 보내 주세요') && !/MIRAE|수수료/.test(text),
    text,
  )
  const over5 = await p5.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('N11 390 — 문구를 펼친 판 옆 넘침 0', over5 <= 0, String(over5))
  if (SHOTS) { await p5.waitForTimeout(700); await p5.screenshot({ path: join(SHOTS, 'outbound-got-390.png') }) }
  await row.getByTestId('notice-sent').click()
  await p5.waitForTimeout(800)
  const rec5 = (await stored(p5)).find((c) => c.id === 'c_got')
  check(
    "N12 [보냈어요] → 'got:요청:받은 수' 로 남고 · 남은 것을 같이 부탁했으니 그 요청의 다시 부탁한 날도 오늘 · 목록에서 빠짐",
    rec5?.notices?.['got:r5:1'] === '2026-11-24' && rec5.docRequests?.[0]?.resentAt === '2026-11-24' && (await sheet.getByTestId('notice-row').count()) === 0,
    JSON.stringify({ n: rec5?.notices, r: rec5?.docRequests?.[0]?.resentAt }),
  )
  await p5.keyboard.press('Escape')
  await p5.goto(BASE + '/ops/clients/c_got?tab=overview', { waitUntil: 'networkidle' })
  await p5.waitForTimeout(600)
  const now5 = (await p5.getByTestId('client-now').innerText().catch(() => '')).replace(/\s+/g, ' ')
  check("N13 업체 화면 — 보낼 안내는 없고 알약 하나 '서류 요청함'(기다린 날을 오늘부터 다시 셈 · 1/2 는 누르면 서류함에)", now5.trim() === '서류 요청함' && (await p5.getByTestId('client-now').getAttribute('data-kind')) === 'docreq', now5)
  await c5.close()
}

// ---------------------------------------------------------------- D-668 다 받았다고 알리면 그 요청은 끝(요청 끝내기 + 3일 뒤 할 일 완료까지 한 번에)
{
  const done = base('c_done', '(주)다받음', {
    representativeName: '한다받',
    docRequests: [{ id: 'r7', sentAt: '2026-11-20', sentAtIso: '2026-11-20T01:00:00.000Z', title: '서류 요청', todoId: 'j_r7', items: [{ label: '대표님 생년월일', where: '', doneAt: '2026-11-23' }, { label: '주주 구성 메모', where: '', doneAt: '2026-11-24' }] }],
  })
  const { ctx: c6, page: p6 } = await open({ width: 1440, height: 900 }, [done])
  await p6.evaluate(() => {
    const now = '2026-11-20T01:00:00.000Z'
    localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify([{ id: 'j_r7', workspaceId: null, ownerId: null, entryDate: '2026-11-20', entryType: 'follow_up', content: '자료 받았는지 확인 — 대표님 생년월일 외 1건', clientId: 'c_done', projectId: null, serviceKey: null, dueDate: '2026-11-23', pinned: false, completed: false, completedAt: null, createdAt: now, updatedAt: now }]))
  })
  await p6.reload({ waitUntil: 'networkidle' })
  await p6.getByTestId('today-hero-line').waitFor()
  const journal = () => p6.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]'))
  await p6.getByTestId('today-notices-open').click()
  const sheet6 = p6.getByTestId('notice-sheet')
  await sheet6.waitFor()
  const row6 = sheet6.getByTestId('notice-row').first()
  await row6.getByTestId('notice-peek').click()
  const text6 = await row6.getByTestId('notice-text').innerText()
  check(
    "N14 D-668 부탁한 서류를 다 받은 날 — '부탁한 서류 2가지 다 받음' · '모두 잘 받았습니다' · 남은 서류 줄 없음",
    (await row6.getAttribute('data-kind')) === 'got' && /부탁한 서류 2가지 다 받음/.test(await row6.getByTestId('notice-title').innerText()) && /부탁드린 서류를 모두 잘 받았습니다/.test(text6) && !/아직 남은 서류/.test(text6),
    text6,
  )
  await row6.getByTestId('notice-sent').click()
  await p6.waitForTimeout(900)
  const rec6 = (await stored(p6)).find((c) => c.id === 'c_done')
  const j6 = (await journal()).find((e) => e.id === 'j_r7')
  const toast6 = (await p6.getByRole('status').allInnerTexts()).join(' | ')
  check(
    "N15 [보냈어요] → 그 요청 끝낸 날 · 그 요청의 '받았는지 확인' 할 일 완료 · 알림 '서류 요청을 끝냈어요(할 일도 완료)'",
    rec6?.docRequests?.[0]?.closedAt === '2026-11-24' && rec6.notices?.['got:r7:2'] === '2026-11-24' && j6?.completed === true && /서류 요청을 끝냈어요\(할 일도 완료\)/.test(toast6),
    JSON.stringify({ closedAt: rec6?.docRequests?.[0]?.closedAt, completed: j6?.completed, toast6 }),
  )
  await p6.getByRole('button', { name: '되돌리기' }).last().click()
  await p6.waitForTimeout(900)
  const rec7 = (await stored(p6)).find((c) => c.id === 'c_done')
  const j7 = (await journal()).find((e) => e.id === 'j_r7')
  check('N16 [되돌리기] → 요청 다시 열림 · 할 일 다시 열림 · 보낼 안내에 다시', !rec7?.docRequests?.[0]?.closedAt && j7?.completed === false && (await sheet6.getByTestId('notice-row').count()) === 1, JSON.stringify({ closedAt: rec7?.docRequests?.[0]?.closedAt, completed: j7?.completed }))
  await c6.close()
}

// ---------------------------------------------------------------- D-994 업무를 끝냈다고 알리기 — 14일 안에 끝낸 업무 · [보냈어요] 뒤 빠짐 · 계약 전은 없음
{
  const svc = (day) => ({ status: 'done', completedAt: `${day}T03:00:00.000Z`, startedAt: '2026-10-01T00:00:00.000Z', nextStep: '', dueDate: '', note: '' })
  const doneC = base('c_fin', '(주)마무리', { representativeName: '정마무', services: { venture: svc('2026-11-21') } })
  const preC = base('c_pre', '(주)계약전', { status: 'waiting', services: { venture: svc('2026-11-21') } })
  const { ctx: c7, page: p7 } = await open({ width: 1440, height: 900 }, [doneC, preC])
  await p7.getByTestId('today-notices-open').click()
  const sheet7 = p7.getByTestId('notice-sheet')
  await sheet7.waitFor()
  const rows7 = sheet7.locator('[data-testid="notice-row"][data-kind="done"]')
  const title7 = (await rows7.first().getByTestId('notice-title').innerText().catch(() => '')).trim()
  await rows7.first().getByTestId('notice-peek').click().catch(() => {})
  const text7 = await rows7.first().getByTestId('notice-text').innerText().catch(() => '')
  check("N17 D-994 업무를 끝낸 업체 — 보낼 안내 '벤처인증 마무리 · 알려 드릴 때' · '정마무 대표님' · '맡겨 주신 벤처인증 일을 마무리했습니다' · 계약 전 업체는 없음",
    (await rows7.count()) === 1 && (await rows7.first().getAttribute('data-client')) === 'c_fin' && title7 === '벤처인증 마무리 · 알려 드릴 때' && text7.includes('정마무 대표님') && text7.includes('맡겨 주신 벤처인증 일을 마무리했습니다.'), { n: await rows7.count(), title7, text7 })
  await rows7.first().getByTestId('notice-sent').click()
  await p7.waitForTimeout(800)
  const rec8 = (await stored(p7)).find((c) => c.id === 'c_fin')
  check("N18 D-994 [보냈어요] → 업체 기록 'done:2026-11-21@venture' · 그 줄 빠짐 · 업무 상태는 그대로(완료)", rec8?.notices?.['done:2026-11-21@venture'] === '2026-11-24' && (await sheet7.locator('[data-testid="notice-row"][data-kind="done"]').count()) === 0 && rec8?.services?.venture?.status === 'done', JSON.stringify({ notices: rec8?.notices }))
  await c7.close()
}

// ---------------------------------------------------------------- D-997 회신 부탁 — 업무를 '회신 대기' 로 둔 지 7일 넘음 · [보냈어요] 뒤 빠짐 · 6일째는 없음
{
  const wait = (day) => ({ status: 'waiting_client', waitingSince: `${day}T03:00:00.000Z`, completedAt: null, startedAt: '2026-10-01T00:00:00.000Z', nextStep: '대표님 사업계획 확인 답 기다림', dueDate: '', note: '' })
  const waitC = base('c_wait', '(주)회신대기', { representativeName: '한회신', services: { venture: wait('2026-11-14') } })
  const freshC = base('c_fresh', '(주)엿새째', { services: { venture: wait('2026-11-18') } })
  const { ctx: c9, page: p9 } = await open({ width: 1440, height: 900 }, [waitC, freshC])
  await p9.getByTestId('today-notices-open').click()
  const sheet9 = p9.getByTestId('notice-sheet')
  await sheet9.waitFor()
  const rows9 = sheet9.locator('[data-testid="notice-row"][data-kind="reply"]')
  const title9 = (await rows9.first().getByTestId('notice-title').innerText().catch(() => '')).trim()
  await rows9.first().getByTestId('notice-peek').click().catch(() => {})
  const text9 = await rows9.first().getByTestId('notice-text').innerText().catch(() => '')
  check("N19 D-997 회신 대기 10일째 업체 — 보낼 안내 '벤처인증 회신 · 10일째 기다림' · '한회신 대표님' · '벤처인증 진행을 위해 여쭤본 내용을 아직 받지 못해' · 업무 탭의 '다음 할 일'(내부 글) 0 · 6일째 업체는 없음",
    (await rows9.count()) === 1 && (await rows9.first().getAttribute('data-client')) === 'c_wait' && title9 === '벤처인증 회신 · 10일째 기다림' && text9.includes('한회신 대표님') && text9.includes('벤처인증 진행을 위해 여쭤본 내용을 아직 받지 못해') && !text9.includes('사업계획 확인 답'), { n: await rows9.count(), title9, text9 })
  await rows9.first().getByTestId('notice-sent').click()
  await p9.waitForTimeout(800)
  const rec9 = (await stored(p9)).find((c) => c.id === 'c_wait')
  check("N20 D-997 [보냈어요] → 업체 기록 'reply:2026-11-14' · 그 줄 빠짐 · 업무 상태는 그대로(회신 대기)", rec9?.notices?.['reply:2026-11-14'] === '2026-11-24' && (await sheet9.locator('[data-testid="notice-row"][data-kind="reply"]').count()) === 0 && rec9?.services?.venture?.status === 'waiting_client', JSON.stringify({ notices: rec9?.notices }))
  await c9.close()
}

// ---------------------------------------------------------------- D-1070 한 고객에게 갈 안내가 여럿이면 한 통으로
{
  const many = base('c_many', '(주)여러통', {
    representativeName: '오여럿',
    nextAction: '2차 미팅 · 오후 3시',
    nextActionDueDate: '2026-11-25',
    docRequests: [{ id: 'rm', sentAt: '2026-11-19', sentAtIso: '2026-11-19T01:00:00.000Z', title: '서류 요청', items: [{ label: '정관', where: '' }, { label: '주주명부', where: '' }] }],
    fees: [fee('f_m', { dueDate: '2026-11-20', label: '잔금', amount: 2_000_000 })],
  })
  const solo = base('c_solo', '(주)하나만', { fees: [fee('f_s', { dueDate: '2026-11-24', label: '잔금', amount: 1_000_000 })] })
  for (const [tag, viewport] of [['PC', { width: 1440, height: 900 }], ['390', { width: 390, height: 844 }]]) {
    const { ctx: cb, page: pb } = await open(viewport, [many, solo])
    await pb.getByTestId('today-notices-open').first().click()
    const sb = pb.getByTestId('notice-sheet')
    await sb.waitFor()
    const joinBtn = sb.getByTestId('notice-join')
    const before = await sb.getByTestId('notice-row').count()
    check(`N21 ${tag} 안내가 셋인 업체에만 '한 통으로 묶기' 한 줄 — 하나뿐인 업체에는 없음 · 묶기 전에는 네 줄 그대로`, (await joinBtn.count()) === 1 && /안내 3건 — 한 통으로 묶기/.test(await joinBtn.innerText()) && before === 4, { n: await joinBtn.count(), before })
    await joinBtn.click()
    await pb.waitForTimeout(400)
    const row = sb.locator('[data-testid="notice-row"][data-kind="bundle"]')
    const text = await row.getByTestId('notice-text').innerText()
    const parts = row.getByTestId('notice-parts').locator('button[aria-pressed]')
    const box = await parts.first().boundingBox()
    check(
      `N22 ${tag} 묶으면 한 줄 · 글이 펼쳐진 채(일정 → 서류 → 입금) · 칩 셋 켜짐 · 높이 40px`,
      (await sb.getByTestId('notice-row').count()) === 2 && text.indexOf('[일정]') > 0 && text.indexOf('[일정]') < text.indexOf('[서류]') && text.indexOf('[서류]') < text.indexOf('[입금]') &&
        text.includes('정관') && text.includes('잔금 200만원') && (text.match(/감사합니다/g) ?? []).length === 1 && (await parts.count()) === 3 && (box?.height ?? 0) >= 40,
      { text, box },
    )
    if (SHOTS) await sb.screenshot({ path: join(SHOTS, `outbound-bundle-${tag}.png`) })
    await parts.filter({ hasText: '입금' }).click()
    await pb.waitForTimeout(300)
    const less = await row.getByTestId('notice-text').innerText()
    check(`N23 ${tag} 입금 칩을 끄면 돈 이야기가 빠지고 그 안내는 따로 한 줄`, !less.includes('잔금') && less.includes('정관') && (await sb.locator('[data-testid="notice-row"][data-kind="fee"][data-client="c_many"]').count()) === 1, less)
    await row.getByTestId('notice-parts').locator('button[aria-pressed]').filter({ hasText: '입금' }).click()
    await pb.waitForTimeout(200)
    const over = await pb.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    await row.getByTestId('notice-sent').click()
    await pb.waitForTimeout(900)
    const saved = (await stored(pb)).find((c) => c.id === 'c_many')
    check(
      `N24 ${tag} [보냈어요] 한 번 → 약속 · 서류 · 돈 모두 보낸 기록 · 그 업체 줄 0 · 옆 넘침 0`,
      saved?.notices?.['meet:2026-11-25'] === '2026-11-24' && saved?.notices?.['fee:f_m'] === '2026-11-24' && saved?.docRequests?.[0]?.resentAt === '2026-11-24' && (await sb.locator('[data-client="c_many"]').count()) === 0 && over <= 0,
      { notices: saved?.notices, req: saved?.docRequests?.[0], over },
    )
    await pb.getByTestId('toast-stack').getByRole('button', { name: '되돌리기' }).first().click()
    await pb.waitForTimeout(900)
    const back = (await stored(pb)).find((c) => c.id === 'c_many')
    check(`N25 ${tag} [되돌리기] 한 번 → 셋 다 되돌아옴 · 활동 기록에도 남지 않음`, !back?.notices?.['meet:2026-11-25'] && !back?.notices?.['fee:f_m'] && !back?.docRequests?.[0]?.resentAt && (await sb.locator('[data-testid="notice-row"][data-client="c_many"]').count()) === 3 && !(back?.activity ?? []).some((a) => /안내 보냄/.test(a.text ?? a.message ?? '')), { notices: back?.notices, req: back?.docRequests?.[0] })
    if (await sb.getByTestId('notice-split').count()) await sb.getByTestId('notice-split').click()
    await cb.close()
  }
}

check('O12 JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\noutbound: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
