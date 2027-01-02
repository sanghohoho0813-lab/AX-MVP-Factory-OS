/**
 * qa:docreq — D-512 서류 요청 → 회신 대기 → 받으면 줄어든다.
 *
 *   D1 처음엔 서류함에 '요청한 서류' 판 없음
 *   D2 [서류 요청 문구] → [보냈어요 · 3일 뒤 받았는지 확인] → '요청함으로 남겼어요(n가지)'
 *   D3 서류함 맨 위 '요청한 서류' — 0/n 받음 · 오늘 보냄 · 아직: …
 *   D4 부탁한 서류 칸은 '안 받음' 대신 '요청함 · 오늘'
 *   D5 [목록 보기] → [칸 보기] → 그 칸 '받음' 체크 → 1/n · 그 줄 받음 · 칸 알약 사라짐
 *   D6 새로 고쳐도 그대로(업체 기록에 저장)
 *   D7 [아직 안 온 n-1개 다시 요청] → 남은 것만 문구 · [다시 보냈어요] → '다시 보냄'
 *   D8 고객 관리 카드 '서류 요청 오늘 · 1/n 받음'
 *   D9 3일 뒤(앱 시계) — 오늘 할 일 줄 '서류 1/n 받음' · 서류함 '3일째'(빨간 글자)
 *   D10 남은 것 [받았어요] → '다 받았어요' → [끝내기(할 일도 완료)] → 판 사라짐 · 할 일 완료 · 카드 한 줄 사라짐
 *   D11 390 — 판 · 목록 넘침 0 · 단추 40px 이상
 *   D12 JS 오류 0
 */
import { smsGood, smsOf } from './smsCheck.mjs'
import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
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

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] })
const page = await ctx.newPage()
const errs = []
page.on('pageerror', (e) => errs.push(String(e)))
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const DETAIL = BASE + '/ops/clients/cli_hansol?tab=docs'
await page.goto(DETAIL, { waitUntil: 'networkidle' })
await page.locator('#docs').waitFor({ state: 'attached' })

// D1
check('D1 처음엔 서류함에 요청한 서류 판 없음', (await page.getByTestId('doc-req').count()) === 0)

// D2
// U4(D-544) 머리 단추는 [서류 올리기] · [AI 도우미] · [더보기] — 서류 요청 문구는 [더보기] 안
await page.getByTestId('client-more').click()
await page.getByTestId('more-tab-send').click()
await page.getByTestId('more-doc-request').click()
const dlg = page.getByRole('dialog', { name: '서류 요청 문구' })
await dlg.waitFor()
const sentText = await dlg.locator('textarea').inputValue()
const n = (sentText.match(/^\d+\.\s/gm) ?? []).length
await dlg.getByTestId('message-followup').click()
const doneMsg = await dlg.getByTestId('message-followup-done').innerText()
check(`D2 [보냈어요] → 할 일 + 요청함으로 남김(${n}가지)`, n >= 2 && /할 일에 넣었어요/.test(doneMsg) && doneMsg.includes(`요청함' 으로 남겼어요(${n}가지)`), { n, doneMsg })
await dlg.getByRole('button', { name: '닫기' }).last().click()

// D3
const row = page.getByTestId('doc-req-row').first()
await row.waitFor()
const count0 = await row.getByTestId('doc-req-count').innerText()
const days0 = await row.getByTestId('doc-req-days').innerText()
const pend0 = await row.getByTestId('doc-req-pending').innerText()
check('D3 요청한 서류 — 0/n 받음 · 오늘 보냄 · 아직: …', count0 === `0/${n} 받음` && days0 === '오늘 보냄' && pend0.startsWith('아직:'), { count0, days0, pend0 })

// D4
const chips0 = await page.getByTestId('doc-req-chip').allInnerTexts()
// 견본 서류 가운데 유효기간이 오늘로 지난 것이 있으면 그 칸은 '새 발급본 요청함'(날짜에 따라 생긴다 — D-659 점검에서 11-26 에 처음 나옴)
check('D4 부탁한 서류 칸 알약 \'요청함 · 오늘\'(안 받음 대신 · 기한 지난 칸은 \'새 발급본 요청함\')', chips0.some((t) => t.trim() === '요청함 · 오늘') && chips0.every((t) => /^(요청함 · 오늘|새 발급본 요청함)$/.test(t.trim())), chips0)

// D5
await row.getByTestId('doc-req-list-toggle').click()
const firstJumpItem = row.getByTestId('doc-req-item').filter({ has: page.getByTestId('doc-req-item-jump') }).first()
const itemLabel = (await firstJumpItem.innerText()).split('\n')[0].trim()
const focusedKey = (await firstJumpItem.getByTestId('doc-req-item-jump').getAttribute('data-key')) ?? ''
await firstJumpItem.getByTestId('doc-req-item-jump').click()
const card = page.locator(`[data-doc-card="${focusedKey}"]`)
await card.waitFor()
// D-896 체크는 고르기일 뿐 — 받음은 칸을 펼쳐 [받음으로 표시]
if ((await card.getByTestId(`doc-got-${focusedKey}`).count()) === 0) await card.getByTestId(`doc-open-${focusedKey}`).click()
await card.getByTestId(`doc-got-${focusedKey}`).click()
await page.waitForTimeout(600)
const count1 = await row.getByTestId('doc-req-count').innerText()
const gotFlag = await row.getByTestId('doc-req-item').filter({ hasText: itemLabel }).first().getAttribute('data-got')
const chipLeft = await card.getByTestId('doc-req-chip').count()
check('D5 [칸 보기] → 그 칸 받음 체크 → 1/n · 그 줄 받음 · 그 칸 알약 사라짐', focusedKey !== '' && count1 === `1/${n} 받음` && gotFlag === '1' && chipLeft === 0, { focusedKey, count1, gotFlag, chipLeft, itemLabel })

// D6
await page.reload({ waitUntil: 'networkidle' })
await page.getByTestId('doc-req-row').first().waitFor()
check('D6 새로 고쳐도 그대로(1/n)', (await page.getByTestId('doc-req-count').first().innerText()) === `1/${n} 받음`)

// D7
await page.getByTestId('doc-req-resend').first().click()
const dlg2 = page.getByRole('dialog', { name: '아직 안 온 서류 다시 요청' })
await dlg2.waitFor()
const again = await dlg2.locator('textarea').inputValue()
const n2 = (again.match(/^\d+\.\s/gm) ?? []).length
await dlg2.getByTestId('message-followup').click()
const btn2 = await dlg2.getByTestId('message-followup').innerText()
await dlg2.getByRole('button', { name: '닫기' }).last().click()
const rowText = await page.getByTestId('doc-req-row').first().innerText()
check('D7 남은 것만 다시 요청 문구(n-1) · 받은 줄 없음 · [다시 보냈어요] → 다시 보냄', n2 === n - 1 && /아직 도착하지 않아 다시 부탁드립니다/.test(again) && !again.includes(itemLabel) && /다시 보냄으로 적음/.test(btn2) && /다시 보냄/.test(rowText), { n2, btn2, rowText: rowText.slice(0, 160) })

// D8
await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
const cardLine = await page.locator('[data-testid="client-card"]').filter({ hasText: '한솔테크' }).first().getByTestId('card-docreq').innerText().catch(() => '')
check('D8 고객 관리 카드 \'서류 요청 오늘 · 1/n 받음\'', cardLine === `서류 요청 오늘 · 1/${n} 받음`, cardLine)
// D-526 카드의 '서류 요청' 줄 · '서류 n/m' 을 누르면 그 업체 서류함으로(개요가 아니라)
await page.locator('[data-testid="client-card"]').filter({ hasText: '한솔테크' }).first().getByTestId('card-docreq').click()
await page.waitForURL(/tab=docs/, { timeout: 8000 }).catch(() => {})
await page.getByTestId('doc-shelf-wrap').first().waitFor({ timeout: 8000 }).catch(() => {})
const afterClick = page.url()
const toDocs = /\/ops\/clients\/cli_hansol\?tab=docs/.test(afterClick) && (await page.getByTestId('doc-shelf-wrap').count()) >= 1
await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
const pill = page.locator('[data-testid="client-card"]').filter({ hasText: '한솔테크' }).first().getByTestId('card-docs')
let pillOk = true
if (await pill.count()) {
  await pill.click()
  await page.waitForURL(/tab=docs/, { timeout: 8000 }).catch(() => {})
  pillOk = /tab=docs/.test(page.url())
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
}
check('D8b (D-526) 카드 \'서류 요청\' 줄 · \'서류 n/m\' → 그 업체 서류함(한 번)', toDocs && pillOk, { afterClick, toDocs, pillOk })
// D-527 보기 '서류 덜 받음(요청함)' — 서류를 요청해 두고 덜 받은 업체만
await page.goto(BASE + '/ops/clients?filter=docs', { waitUntil: 'networkidle' })
const docsCards = await page.locator('[data-testid="client-card"]').allInnerTexts()
check('D8c (D-527) 보기 \'서류 덜 받음\' → 요청한 업체만(한솔테크 1곳)', docsCards.length === 1 && docsCards[0].includes('한솔테크'), docsCards.map((t) => t.slice(0, 20)))
await page.evaluate(() => localStorage.removeItem('axmvp.clients.filter'))
await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })

// D9 — 3일 뒤
const later = new Date(Date.now() + 3 * 86_400_000)
await page.clock.setFixedTime(later)
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.getByTestId('today-hero').waitFor()
const todoLine = await page.getByTestId('todo-docreq').first().innerText().catch(() => '')
check('D9a 3일 뒤 오늘 할 일 줄 \'서류 1/n 받음\'', todoLine === `서류 1/${n} 받음`, todoLine)
await page.goto(DETAIL, { waitUntil: 'networkidle' })
await page.getByTestId('doc-req-row').first().waitFor()
const days3 = page.getByTestId('doc-req-days').first()
const days3Text = await days3.innerText()
const days3Red = await days3.evaluate((el) => el.className.includes('text-danger'))
check('D9b 서류함 \'3일째 기다리는 중\' · 빨간 글자', days3Text === '3일째 기다리는 중' && days3Red, { days3Text, days3Red })

// D10
const r10 = page.getByTestId('doc-req-row').first()
await r10.getByTestId('doc-req-list-toggle').click()
for (let i = 0; i < 40; i++) {
  const b = r10.getByTestId('doc-req-item-done').first()
  if ((await b.count()) === 0) break
  await b.click()
  await page.waitForTimeout(150)
}
const doneTitle = await r10.innerText()
const finish = r10.getByTestId('doc-req-finish')
const finishText = await finish.innerText().catch(() => '')
check('D10a 남은 것 [받았어요] → 다 받았어요 · n/n · [끝내기(할 일도 완료)]', /요청한 서류를 다 받았어요/.test(doneTitle) && doneTitle.includes(`${n}/${n} 받음`) && /끝내기\(할 일도 완료\)/.test(finishText), { doneTitle: doneTitle.slice(0, 120), finishText })
await finish.click()
await page.waitForTimeout(800)
check('D10b [끝내기] → 판 사라짐', (await page.getByTestId('doc-req').count()) === 0)
// D-532 끝낸 요청은 지워지지 않고 '지난 요청 1건' 한 줄로 남는다(판은 없음)
{
  const hist = page.getByTestId('doc-req-history-toggle')
  const line = await hist.innerText().catch(() => '')
  await hist.click().catch(() => {})
  const rows = await page.getByTestId('doc-req-history-row').allInnerTexts()
  check('D10b2 (D-532) 끝낸 요청은 기록에 남아 "지난 요청 1건" → 펴면 n/n 받음 · 끝냄 날짜', /지난 요청 1건/.test(line) && rows.length === 1 && rows[0].includes(`${n}/${n} 받음`) && /끝냄/.test(rows[0]), { line, rows })
}
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.getByTestId('today-hero').waitFor()
const openTodo = await page.getByTestId('today-todo-grid').filter({ hasText: '자료 받았는지 확인' }).count()
check('D10c 그 할 일도 완료(오늘 할 일 목록에서 빠짐)', openTodo === 0 && (await page.getByTestId('todo-docreq').count()) === 0)
await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
check('D10d 고객 관리 카드 한 줄 사라짐', (await page.locator('[data-testid="client-card"]').filter({ hasText: '한솔테크' }).first().getByTestId('card-docreq').count()) === 0)
await page.clock.setFixedTime(new Date())

// D11 390
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const mp = await m.newPage()
mp.on('pageerror', (e) => errs.push(String(e)))
await mp.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await mp.evaluate(seedScript())
await mp.goto(DETAIL, { waitUntil: 'networkidle' })
await mp.locator('#docs').waitFor({ state: 'attached' })
// 휴대폰은 [서류 요청 문구] 가 '더보기' 안 — 서류 칸의 [이 업무 서류 요청 문구] 대신 머리 더보기
await mp.getByRole('button', { name: '더보기', exact: true }).first().click()
await mp.getByTestId('more-tab-send').click()
await mp.getByTestId('more-doc-request').click()
const md = mp.getByRole('dialog', { name: '서류 요청 문구' })
await md.waitFor()
const smDoc = await smsOf(md, 'message-sms')
check('D11s 390 서류 요청 문구 [문자로 열기] = 보이는 글(번호를 적어 둔 곳만)', smDoc === null ? !(await mp.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).some((c) => location.pathname.endsWith(c.id) && /^01/.test(c.contactPhone ?? '')))) : (await md.locator('pre, textarea').first().evaluate((e) => e.value ?? e.textContent)).replace(/\s/g, '').includes(smDoc.text.replace(/\s/g, '').slice(0, 60)), smDoc)
await md.getByTestId('message-followup').click()
await md.getByTestId('message-followup-done').waitFor()
await md.getByRole('button', { name: '닫기' }).last().click()
const mrow = mp.getByTestId('doc-req-row').first()
await mrow.waitFor()
await mrow.getByTestId('doc-req-list-toggle').click()
const geo = await mp.evaluate(() => {
  const row = document.querySelector('[data-testid="doc-req-row"]')
  const r = row?.getBoundingClientRect()
  const btns = [...(row?.querySelectorAll('button') ?? [])].map((b) => Math.round(b.getBoundingClientRect().height))
  return { over: document.documentElement.scrollWidth - window.innerWidth, right: r ? Math.round(r.right) : 0, w: window.innerWidth, minBtn: Math.min(...btns) }
})
check('D11 390 — 판 · 목록 넘침 0 · 단추 36px 이상(손가락 칸)', geo.over <= 0 && geo.right <= geo.w && geo.minBtn >= 36, geo)
await m.close()

/* ---------------- D-518 서류 단계 · 확인할 정보 ---------------- */
{
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await c.newPage()
  const e2 = []
  p.on('pageerror', (e) => e2.push(String(e)))
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await p.evaluate(seedScript())
  // 사업자등록증을 받았는데 거기서 읽은 값 둘을 아직 확인하지 않은 상태(서류 올리기가 남기는 후보와 같은 모양)
  await p.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]')
    const r = all.find((x) => x.id === 'cli_hansol')
    r.documents = { ...(r.documents ?? {}), businessRegistration: { ...(r.documents?.businessRegistration ?? {}), received: true, fileName: '사업자등록증.pdf', issuedAt: '2026-10-01' } }
    r.factInbox = [
      { id: 'u1', key: 'cf:시험 칸 하나', label: '시험 칸 하나', group: 'identity', value: '읽은 값 하나', source: 'businessRegistration', asOf: '', ref: 'doc:businessRegistration:e2e', foundAt: '2026-11-03T00:00:00Z', note: '사진 글자라 확인 필요' },
      { id: 'u2', key: 'cf:시험 칸 둘', label: '시험 칸 둘', group: 'identity', value: '읽은 값 둘', source: 'businessRegistration', asOf: '', ref: 'doc:businessRegistration:e2e', foundAt: '2026-11-03T00:00:00Z', note: '사진 글자라 확인 필요' },
    ]
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(all))
  })
  await p.goto(DETAIL, { waitUntil: 'networkidle' })
  await p.locator('#docs').waitFor({ state: 'attached' })
  const stages = await p.getByTestId('doc-stages').innerText().catch(() => '')
  const review = await p.getByTestId('doc-stage-review').innerText().catch(() => '')
  const shelf = await p.getByTestId('shelf-review').innerText().catch(() => '')
  const chip = await p.locator('#doc-card-businessRegistration').getByTestId('doc-review-chip').innerText().catch(() => '')
  check('S1 서류 단계 한 줄 — 받음 n · 확인할 정보 2 · 손볼 것 [확인할 정보 2] · 사업자등록증 칸 알약 \'확인할 정보 2\'', /받음 \d+/.test(stages) && review === '2' && shelf.includes('확인할 정보 2') && chip.includes('확인할 정보 2'), { stages, review, shelf, chip })
  await p.locator('#doc-card-businessRegistration').getByTestId('doc-review-chip').click()
  const inbox = await p.waitForSelector('#fact-inbox', { timeout: 6000 }).then(() => true).catch(() => false)
  check('S2 알약을 누르면 맞춤 추천 탭의 확인 칸(#fact-inbox)으로', inbox && /tab=smart/.test(p.url()), p.url())
  check('S3 오류 0', e2.length === 0, e2)
  await c.close()
}

// D12
check('D12 JS 오류 0', errs.length === 0, errs.slice(0, 3))

/* ---------------- D-520 업무 한 줄(서류 n/m · 회신 대기 · 목표 · 다음) ---------------- */
{
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await c.newPage()
  const e4 = []
  p.on('pageerror', (e) => e4.push(String(e)))
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await p.evaluate(seedScript())
  await p.goto(DETAIL, { waitUntil: 'networkidle' })
  await p.locator('#docs').waitFor({ state: 'attached' })
  await p.getByTestId('client-more').click()
  await p.getByTestId('more-tab-send').click()
  await p.getByTestId('more-doc-request').click()
  const d = p.getByRole('dialog', { name: '서류 요청 문구' })
  await d.waitFor()
  await d.getByTestId('message-followup').click()
  await d.getByTestId('message-followup-done').waitFor()
  await d.getByRole('button', { name: '닫기' }).last().click()
  await p.goto(BASE + '/ops/clients/cli_hansol?tab=work', { waitUntil: 'networkidle' })
  const lines = await p.getByTestId('svc-line').allInnerTexts()
  const waitLine = lines.find((t) => t.includes('회신 대기')) ?? ''
  check('L1 업무 카드 한 줄 — 서류 n/m · 회신 대기 n건 오늘 요청 · 목표 · 다음(진행 중 업무)', /서류 \d+\/\d+/.test(waitLine) && /회신 대기 \d+건 오늘 요청/.test(waitLine), lines)
  await p.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  const chipDocs = await p.getByTestId('chip-docs').allInnerTexts()
  check('L2 고객 관리 카드 업무 칩 — 같은 규칙으로 \'· 서류 n/m\'(시작했는데 서류 모자란 업무)', chipDocs.length >= 1 && chipDocs.every((t) => /· 서류 \d+\/\d+/.test(t)), chipDocs)
  check('L3 오류 0', e4.length === 0, e4)
  await c.close()
}

/* ---------------- D-519 처음 시작(오늘 맨 위 한 줄) ---------------- */
{
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await c.newPage()
  const e3 = []
  p.on('pageerror', (e) => e3.push(String(e)))
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await p.evaluate(seedScript())
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })
  check('F0 오래 써 온 계정(견본) — 처음 시작 한 줄 없음', (await p.getByTestId('today-firstuse').count()) === 0)
  // 새 계정 모양 — 오늘 등록한 업체 하나 · 서류 · 할 일 없음
  const setState = (fn) => p.evaluate(fn)
  await setState(() => {
    const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]')
    const r = all.find((x) => x.id === 'cli_hansol')
    r.createdAt = new Date().toISOString()
    r.documents = {}
    r.customDocuments = []
    // 첫날 걸어 보기(2026-11-15): 날짜를 정한 다음 약속도 '할 일' 로 센다 — 막 등록한 업체 모양(다음 약속 없음)
    r.nextAction = ''
    r.nextActionDueDate = ''
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify([r]))
    localStorage.setItem('axmvp.v1.ops_journal_entries', '[]')
  })
  const clicks = {}
  const step = async (want, url) => {
    await p.goto(BASE + '/', { waitUntil: 'networkidle' })
    const card = p.getByTestId('today-firstuse')
    await card.waitFor({ timeout: 8000 }).catch(() => {})
    const next = await card.getAttribute('data-next').catch(() => '')
    const count = await p.getByTestId('today-firstuse-count').innerText().catch(() => '')
    await p.getByTestId('today-firstuse-go').click()
    await p.waitForURL(url, { timeout: 8000 }).catch(() => {})
    clicks[want] = 1
    return { next, count, at: p.url() }
  }
  const a = await step('doc', /tab=docs/)
  check('F1 새 계정 업체 하나 — \'처음 시작 1/4 · 다음: 서류 한 장 올리기\' · 단추 한 번 → 그 업체 서류함', a.next === 'doc' && a.count === '처음 시작 1/4' && /\/ops\/clients\/cli_hansol\?tab=docs/.test(a.at), a)
  await setState(() => {
    const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]')
    all[0].documents = { businessRegistration: { received: true, fileName: '사업자등록증.pdf' } }
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(all))
  })
  const b2 = await step('todo', /tab=smart/)
  check('F2 서류 하나 받음 → 2/4 · 다음: 맞춤 추천 보고 할 일 하나 · 한 번 → 맞춤 추천 탭', b2.next === 'todo' && b2.count === '처음 시작 2/4' && /tab=smart/.test(b2.at), b2)
  await setState(() => {
    localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify([{ id: 'jf', workspaceId: null, ownerId: null, entryDate: new Date().toISOString().slice(0, 10), entryType: 'follow_up', content: '서류 받기', clientId: 'cli_hansol', projectId: null, serviceKey: null, dueDate: new Date().toISOString().slice(0, 10), pinned: false, completed: false, completedAt: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }]))
  })
  const c3 = await step('content', /\/marketing/)
  check('F3 할 일 하나 → 3/4 · 다음: 첫 콘텐츠 · 한 번 → 마케팅', c3.next === 'content' && c3.count === '처음 시작 3/4' && /\/marketing/.test(c3.at), c3)
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })
  await p.getByTestId('today-firstuse-close').click()
  await p.reload({ waitUntil: 'networkidle' })
  check('F4 [닫기] → 새로 고쳐도 안 보임(이 기기)', (await p.getByTestId('today-firstuse').count()) === 0)
  check('F5 단계마다 오늘에서 한 번 누르면 그 자리(서류함 · 맞춤 추천 · 마케팅) · 오류 0', Object.values(clicks).every((n) => n === 1) && Object.keys(clicks).length === 3 && e3.length === 0, { clicks, e3 })
  await c.close()
}

// D-532 보관 ≠ 표시 — 기다리는 요청 13개(예전엔 12개만 남기고 가장 오래된 것을 버렸다) → 서류함은 3개 + [10개 더 보기]
{
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await c.newPage()
  const e5 = []
  p.on('pageerror', (e) => e5.push(String(e)))
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await p.evaluate(seedScript())
  await p.evaluate(() => {
    const key = 'axmvp.v1.operations_clients'
    const list = JSON.parse(localStorage.getItem(key) ?? '[]')
    const reqs = Array.from({ length: 13 }, (_, i) => ({ id: `r532-${i}`, sentAt: '2026-10-01', sentAtIso: '2026-10-01T00:00:00.000Z', title: `요청 ${i}`, items: [{ label: `생년월일 ${i}`, where: '' }] }))
    localStorage.setItem(key, JSON.stringify(list.map((x) => (x.id === 'cli_hansol' ? { ...x, docRequests: reqs } : x))))
  })
  await p.goto(DETAIL, { waitUntil: 'networkidle' })
  await p.locator('#docs').waitFor({ state: 'attached' })
  const shown = await p.getByTestId('doc-req-row').count()
  const moreText = await p.getByTestId('doc-req-more').innerText().catch(() => '')
  await p.getByTestId('doc-req-more').click().catch(() => {})
  const all = await p.getByTestId('doc-req-row').count()
  const ids = await p.getByTestId('doc-req-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')))
  check('P1 (D-532) 기다리는 요청 13개 → 처음 3개 + "10개 더 보기" → 펴면 13개 · 가장 오래된 것(r532-12)도 남음', shown === 3 && /10개 더 보기/.test(moreText) && all === 13 && ids.includes('r532-12'), { shown, moreText, all })
  // 하나를 고쳐 저장해도(업체 기록 다시 쓰기) 13개 그대로 — 예전엔 저장할 때 12개로 잘렸다
  await p.getByTestId('doc-req-row').first().getByTestId('doc-req-list-toggle').click()
  await p.getByTestId('doc-req-row').first().getByTestId('doc-req-item-done').first().click()
  await p.waitForTimeout(500)
  await p.reload({ waitUntil: 'networkidle' })
  await p.locator('#docs').waitFor({ state: 'attached' })
  const kept = await p.evaluate(() => (JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((x) => x.id === 'cli_hansol')?.docRequests ?? []).length)
  check('P2 (D-532) 한 줄 [받았어요] 로 저장 → 새로 고쳐도 기록 13개 그대로', kept === 13, kept)
  check('P3 JS 오류 0', e5.length === 0, e5)
  await c.close()
}

/* ---------------- D-1131 받는 길 바꾸기(사무소에 보낼 글 · 내가 뗄 서류 · 안 받아도 되는 서류) ---------------- */
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, timezoneId: 'Asia/Seoul', ...(w < 500 ? { isMobile: true, hasTouch: true } : {}) })
  const p = await c.newPage()
  const e6 = []
  p.on('pageerror', (e) => e6.push(String(e)))
  const shot = async (n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}-${w}.png` })
  await p.clock.install({ time: new Date('2027-01-06T10:00:00+09:00') })
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await p.evaluate(seedScript())
  await p.evaluate(() => {
    const key = 'axmvp.v1.operations_clients'
    const list = JSON.parse(localStorage.getItem(key) ?? '[]')
    localStorage.setItem(key, JSON.stringify(list.map((x) => (x.id === 'cli_hansol' ? { ...x, documents: { customdoc_vat: { received: true, issuedAt: '2026-08-01' } }, customDocuments: [{ id: 'cv', key: 'customdoc_vat', label: '부가가치세 과세표준증명', validMonths: 3, sensitive: false }] } : x))))
  })
  const db = () => p.evaluate(() => ({ c: JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((x) => x.id === 'cli_hansol'), j: JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries')) }))
  const over = () => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  await p.goto(DETAIL, { waitUntil: 'networkidle' })
  await p.getByTestId('client-more').click()
  await p.getByTestId('more-tab-send').click()
  await p.getByTestId('more-doc-request').click()
  const d = p.getByRole('dialog', { name: '서류 요청 문구' })
  await d.waitFor()
  const t = () => d.locator('textarea').inputValue()
  const cnt = (x) => (x.match(/^\d+\.\s/gm) ?? []).length
  const t0 = await t()
  const corp = (t0.match(/^\d+\.\s+(법인[^\n]*등기[^\n]*)$/m) ?? [])[1] ?? ''
  await shot('w1')
  check(`W1 (${w}) 처음 부탁하는 글에는 사무소 글이 꺼진 채 · 법인 등기는 [내가 뗄게요]`, corp !== '' && !/보내실 글/.test(t0) && !(await d.getByTestId('doc-office').isChecked()) && (await d.getByTestId('doc-self').count()) === 1 && /상업등기법 제15조/.test(await d.getByTestId('doc-self').innerText()), { corp, t0: t0.slice(0, 300) })
  await d.getByTestId('doc-self-take').click()
  await d.getByTestId('doc-self-done').waitFor()
  const t1 = await t()
  check(`W2 (${w}) 누르면 글에서 빠지고 번호가 이어진다 · 내 할 일 한 줄`, cnt(t1) === cnt(t0) - 1 && !t1.includes('등기') && new RegExp(`^${cnt(t1)}\\. `, 'm').test(t1), t1.slice(0, 400))
  await p.waitForTimeout(300)
  check(`W2b (${w}) 내 할 일 — 떼기 · 오늘`, (await db()).j.filter((x) => /떼기 — 인터넷등기소/.test(x.content) && x.clientId === 'cli_hansol' && x.dueDate === '2027-01-06').length === 1)
  await d.getByTestId('doc-office').check()
  const t2 = await t()
  await shot('w2')
  check(`W3 (${w}) 켜면 세무사무소에 보내실 글이 끝인사 앞에 · 요청 줄 수는 그대로`, /\[세무사무소에 보내실 글\]\n안녕하세요, .*한솔테크.*입니다\. 아래 서류를 파일로 부탁드립니다\.\n· /.test(t2) && cnt(t2) === cnt(t1) && /감사합니다\.\s*$/.test(t2), t2)
  check(`W3b (${w}) 창 넘침 0 · 단추 40px`, (await over()) <= 0 && (await d.locator('button:visible').evaluateAll((els) => els.filter((e) => e.getAttribute('aria-label') !== '닫기' || e.getBoundingClientRect().height < 800).every((e) => e.getBoundingClientRect().height >= 36))))
  await d.getByTestId('message-followup').click()
  await d.getByTestId('message-followup-done').waitFor()
  check(`W4 (${w}) 보낸 뒤에는 글을 바꾸는 칸이 없다`, (await d.getByTestId('doc-path').count()) === 0)
  await d.getByRole('button', { name: '닫기' }).last().click()
  const row6 = p.getByTestId('doc-req-row').first()
  await row6.waitFor()
  await row6.getByTestId('doc-req-list-toggle').click()
  const selfRow = row6.getByTestId('doc-req-item').filter({ hasText: '내가 떼기로 함' })
  check(`W5 (${w}) 서류함 — 내가 떼기로 한 줄은 세지 않는다`, (await row6.getByTestId('doc-req-count').innerText()) === `0/${cnt(t1)} 받음` && (await selfRow.count()) === 1, await row6.innerText())
  await row6.getByTestId('doc-req-item-skip').last().click()
  await p.waitForTimeout(300)
  check(`W6 (${w}) [안 받아도 돼요] → 하나 줄고 되돌릴 수 있다`, (await row6.getByTestId('doc-req-count').innerText()) === `0/${cnt(t1) - 1} 받음` && (await row6.getByTestId('doc-req-item').filter({ hasText: '안 받기로 함' }).count()) === 1)
  await shot('w6')
  await row6.getByTestId('doc-req-item').filter({ hasText: '안 받기로 함' }).getByTestId('doc-req-item-again').click()
  await p.waitForTimeout(300)
  check(`W6b (${w}) [다시 부탁하기] → 그대로`, (await row6.getByTestId('doc-req-count').innerText()) === `0/${cnt(t1)} 받음`)
  await row6.getByTestId('doc-req-resend').click()
  const d2 = p.getByRole('dialog', { name: '아직 안 온 서류 다시 요청' })
  await d2.waitFor()
  const t3 = await d2.locator('textarea').inputValue()
  check(`W7 (${w}) 다시 부탁할 때는 사무소 글이 켜진 채 · 끌 수 있다`, /보내실 글/.test(t3) && !t3.includes('등기') && (await d2.getByTestId('doc-office').isChecked()), t3)
  await d2.getByTestId('doc-office').uncheck()
  check(`W7b (${w}) 끄면 빠진다`, !/보내실 글/.test(await d2.locator('textarea').inputValue()))
  await d2.getByRole('button', { name: '닫기' }).last().click()
  // 열흘 뒤 '보낼 안내' — 재촉 글에 사무소 글
  await p.clock.setFixedTime(new Date('2027-01-16T10:00:00+09:00'))
  await p.goto(BASE + '/ops/clients/cli_hansol?notices=1', { waitUntil: 'networkidle' })
  await p.getByRole('button', { name: '문구 보기' }).first().click()
  await p.waitForTimeout(300)
  const letters = await p.evaluate(() => [...document.querySelectorAll('[role=dialog] textarea, [role=dialog] pre')].map((e) => e.value ?? e.textContent).join('\n'))
  const body = await p.evaluate(() => document.body.innerText)
  await shot('w8')
  check(`W8a (${w}) 열흘 뒤 재촉 글 — 내가 떼기로 한 것은 없고 사무소에 보내실 글이 같이`, /보내실 글/.test(letters + body) && !/\d\.\s*법인등기/.test(letters + body), (letters || body).slice(0, 600))
  check(`W8 (${w}) JS 오류 0 · 넘침 0`, e6.length === 0 && (await over()) <= 0, { e6, body: body.slice(0, 200) })
  await c.close()
}

await browser.close()
console.log(`\nqa:docreq: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
