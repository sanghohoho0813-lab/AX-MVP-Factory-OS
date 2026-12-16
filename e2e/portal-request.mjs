/**
 * qa:portalreq — D-976 고객 문의 → 답변 → 닫힘을 한 길로(연습 모드). 진짜 DB · 고객 계정 쪽은 qa:growthportal W7.
 *
 *   A1 업체 › 고객 플랫폼 탭 — 연결 → [샘플 요청] → 문의 한 줄(답변 대기) · 상담신청함 카드 한 장(열림)
 *   A2 상담신청함 카드 — [답변하러 가기](주 단추) · [처리 완료] 를 누르면 '고객 화면에는 아직 답변이 없어요' 한 번 더 묻기 · [취소] = 변화 0
 *   A3 [답변하러 가기] → 그 업체 고객 플랫폼 탭의 그 문의로(강조 · 답변 칸에 커서 · 주소 값 지움)
 *   A3b 탭을 다시 읽어도 그 문의로 다시 끌려가지 않음 · A3c 탭 아래 카드의 [답변하러 가기] 도 같은 답변 칸으로
 *   A4 빈 답변으로 [답변] → 안내만 · 상태 그대로
 *   A5 답변을 적고 [답변] → 문의 '답변함' · 상담신청함 카드도 같이 닫힘(처리 완료) · 열린 카드 목록에서 빠짐
 *   A6 하루 넘게 답 안 한 문의 → 탭의 문의 줄 '답변 대기 · n일째' · 챙길 것 줄 '문의 … n일째 답 전 — 답변해 주세요'
 *   A7 상담신청함 [처리 완료] → [답변 없이 완료] → 문의 '해결'(답변 글 없음) · 카드 닫힘 — 두 곳이 같이
 *   A8 오늘 '상담신청' 칸의 문의 카드에도 [답변하러 가기]
 *   A9 연결 계정이 둘이면 둘째 계정의 문의도 이 탭에 · 누가 보냈는지 · 답하면 그 카드만 닫힘
 *   A9c 끊은 연결의 문의도 탭에('끊은 연결') · A9d 탭 아래 카드 [답변 없이 완료] 는 쓰다 만 글을 내보내지 않음 · A9e 없는 문의 주소는 한 줄 알림
 *   A10 문의가 아닌 카드(견본 요청 · 주문 · 서류 올림 · 상담 신청)는 예전 그대로([처리 완료] 한 번에 · [답변하러 가기] 없음)
 *   A11 390 — 카드 · 묻는 줄 · 문의 줄 넘침 0 · 단추 40px 이상
 *   A11c 답 없는 문의 카드 [보류] = 카드만 보류 · 문의는 답변 대기 그대로
 *   A12 JS 오류 0
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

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
const K = { req: 'axmvp.v1.portal_requests', ev: 'axmvp.v1.customer_events', links: 'axmvp.v1.portal_client_links' }
const read = (p, k) => p.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]'), k)
const askCards = async (p) => (await read(p, K.ev)).filter((e) => e.sourceType === 'portal_request')
const isOpen = (e) => ['new', 'linked', 'in_progress'].includes(e.status)
const toastText = async (p) => (await p.getByTestId('toast-stack').innerText().catch(() => '')).replace(/\s+/g, ' ')
const CLIENT = 'cli_hansol'

const browser = await chromium.launch()
const errs = []
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
const page = await ctx.newPage()
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
const shot = async (p, name, full = false) => {
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full })
}
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())

// ---------------- A1 연결 → 샘플 문의 ----------------
const openPortal = async (p = page, extra = '') => {
  await p.goto(`${BASE}/ops/clients/${CLIENT}?tab=portal${extra}`, { waitUntil: 'networkidle' })
  await p.waitForTimeout(300)
}
await openPortal()
await page.getByPlaceholder('customer@example.com').fill('ceo@hansol.example')
await page.getByRole('button', { name: '연결', exact: true }).click()
await page.getByTestId('portal-usage').waitFor({ timeout: 10000 })
const seedAsk = async () => {
  await page.getByRole('button', { name: /샘플 요청/ }).click()
  await page.waitForTimeout(500)
}
await seedAsk()
const rows1 = await page.getByTestId('portal-request').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-status')}|${e.querySelector('[data-testid="portal-request-state"]')?.textContent?.trim()}`))
const cards1 = await askCards(page)
const Q1 = (await read(page, K.req))[0]?.id ?? ''
check('A1 샘플 문의 — 탭에 한 줄(답변 대기) · 상담신청함 카드 한 장(열림 · 그 문의 id · 이 업체)', rows1.join() === 'open|답변 대기' && cards1.length === 1 && isOpen(cards1[0]) && cards1[0].sourceId === Q1 && cards1[0].operationsClientId === CLIENT, { rows1, cards1: cards1.map((c) => c.status) })

// ---------------- A2 상담신청함 카드 ----------------
const openInboxCard = async (p = page) => {
  await p.goto(BASE + '/ops/inbox', { waitUntil: 'networkidle' })
  await p.waitForTimeout(400)
  const card = p.locator('article').filter({ hasText: '궁금합니다 (샘플)' }).first()
  await card.waitFor({ timeout: 10000 })
  const toggle = card.getByTestId('event-toggle')
  if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
  await p.waitForTimeout(300)
  return card
}
let card = await openInboxCard()
const go = card.getByTestId('event-answer-go')
await go.waitFor({ timeout: 8000 }).catch(() => {})
const href = (await go.getAttribute('href').catch(() => '')) ?? ''
const goFilled = await go.evaluate((el) => getComputedStyle(el).backgroundColor).catch(() => '')
const resolveBg = await card.getByTestId('event-resolve').evaluate((el) => getComputedStyle(el).backgroundColor).catch(() => '')
const whiteish = (c) => /rgba?\(255, 255, 255/.test(c) || c === 'rgba(0, 0, 0, 0)' || c === 'transparent'
check('A2a 문의 카드 — [답변하러 가기] 가 주 단추(칠한 단추는 이것 하나 · [처리 완료] 는 흰 단추로 내려감) · 그 문의의 답변 칸 주소', (await go.count()) === 1 && href.includes(`/ops/clients/${CLIENT}`) && href.includes('tab=portal') && href.includes(`req=${Q1}`) && !whiteish(goFilled) && whiteish(resolveBg), { href, goFilled, resolveBg })
await card.getByTestId('event-resolve').click()
const askRow = card.getByTestId('event-close-ask')
await askRow.waitFor({ timeout: 5000 }).catch(() => {})
const askText = (await askRow.innerText().catch(() => '')).replace(/\s+/g, ' ')
const afterAsk = await askCards(page)
check("A2b [처리 완료] → 바로 닫지 않고 '고객 화면에는 아직 답변이 없어요' + 답변하러 가기 · 답변 없이 완료 · 취소", askText.includes('고객 화면에는 아직 답변이 없어요') && askText.includes('답변하러 가기') && askText.includes('답변 없이 완료') && askText.includes('취소') && isOpen(afterAsk[0]), askText)
await shot(page, '1-inbox-ask-1440')
await askRow.getByRole('button', { name: '취소' }).click()
await page.waitForTimeout(200)
check('A2c [취소] — 묻는 줄 닫힘 · 카드 · 문의 그대로', (await card.getByTestId('event-close-ask').count()) === 0 && isOpen((await askCards(page))[0]) && (await read(page, K.req))[0].status === 'open')

// ---------------- A3 답변 칸으로 ----------------
await card.getByTestId('event-answer-go').click()
await page.waitForURL(new RegExp(`/ops/clients/${CLIENT}`), { timeout: 10000 })
const focusRow = page.locator('[data-testid="portal-request"][data-focus="1"]')
await focusRow.waitFor({ timeout: 10000 }).catch(() => {})
await page.waitForTimeout(400)
const focused = await page.evaluate(() => {
  const a = document.activeElement
  const row = a?.closest('[data-testid="portal-request"]')
  return { tag: a?.tagName ?? '', inRow: !!row, focus: row?.getAttribute('data-focus') ?? '', inView: row ? row.getBoundingClientRect().top >= 0 && row.getBoundingClientRect().bottom <= window.innerHeight : false }
})
check('A3 [답변하러 가기] → 그 문의가 강조 · 답변 칸에 커서 · 화면 안 · 주소 값(req)은 지움', (await focusRow.count()) === 1 && focused.tag === 'INPUT' && focused.inRow && focused.focus === '1' && focused.inView && !page.url().includes('req=') && page.url().includes('tab=portal'), { focused, url: page.url() })
await shot(page, '2-portal-answer-1440')
// A3b 이 탭을 다시 읽어도(아래 카드의 [확인 · 처리 중]) 그 문의로 다시 끌려가지 않는다 — 내려가는 것은 들어온 그때 한 번만
const tabCard = page.locator('article').filter({ hasText: '궁금합니다 (샘플)' }).first()
await tabCard.getByRole('button', { name: '확인 · 처리 중' }).click()
await page.waitForTimeout(900)
const after3b = await page.evaluate(() => ({ inRow: !!document.activeElement?.closest('[data-testid="portal-request"]'), cardTop: Math.round([...document.querySelectorAll('article')].find((a) => a.textContent?.includes('궁금합니다 (샘플)'))?.getBoundingClientRect().top ?? -1) }))
check('A3b 탭을 다시 읽어도 답변 칸으로 다시 끌려가지 않음(커서 · 화면 그대로) · 카드는 처리 중', !after3b.inRow && after3b.cardTop >= 0 && after3b.cardTop < 900 && (await askCards(page))[0].status === 'in_progress', after3b)
// A3c 이 탭 아래 카드에도 같은 길 — [답변하러 가기] 는 같은 화면의 그 문의 답변 칸으로
await tabCard.getByTestId('event-answer-go').click()
await page.waitForTimeout(600)
const after3c = await page.evaluate(() => ({ tag: document.activeElement?.tagName ?? '', inRow: !!document.activeElement?.closest('[data-testid="portal-request"][data-focus="1"]') }))
check('A3c 탭 아래 문의 카드 [답변하러 가기] → 같은 화면의 그 답변 칸에 커서 · 주소 값 지움', after3c.tag === 'INPUT' && after3c.inRow && !page.url().includes('req='), { after3c, url: page.url() })

// ---------------- A4 빈 답변 ----------------
await focusRow.getByTestId('portal-request-answer').click()
await page.waitForTimeout(400)
const t4 = await toastText(page)
check('A4 빈 답변으로 [답변] → 안내만 · 문의 · 카드 그대로(답 없는 답변함 0)', t4.includes('답변을 적어 주세요') && (await read(page, K.req))[0].status === 'open' && isOpen((await askCards(page))[0]), t4)

// ---------------- A5 답변 → 두 곳이 같이 닫힘 ----------------
await focusRow.locator('input').fill('다음 주 화요일까지 검토 결과를 정리해 드릴게요.')
await focusRow.getByTestId('portal-request-answer').click()
await page.waitForTimeout(900)
const req5 = (await read(page, K.req)).find((r) => r.id === Q1)
const card5 = (await askCards(page)).find((e) => e.sourceId === Q1)
const t5 = await toastText(page)
check('A5a 답변 → 문의 답변함(답변 글 · 답한 때) · 상담신청함 카드도 처리 완료(닫은 때)', req5?.status === 'answered' && req5.answer.includes('검토 결과') && !!req5.answeredAt && card5?.status === 'resolved' && !!card5.handledAt && t5.includes('답변을 보냈습니다') && !t5.includes('닫지 못했어요'), { req: req5?.status, card: card5?.status, t5 })
await page.goto(BASE + '/ops/inbox', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
check('A5b 상담신청함 열린 목록에서 그 카드가 빠짐(같은 일이 두 곳에 남지 않음)', (await page.locator('article').filter({ hasText: '궁금합니다 (샘플)' }).count()) === 0)

// ---------------- A6 하루 넘게 답 안 한 문의 ----------------
await openPortal()
await seedAsk()
const Q2 = (await read(page, K.req))[0].id
await page.evaluate(({ K, id }) => {
  const back = new Date(Date.now() - 2 * 86_400_000).toISOString()
  const rs = JSON.parse(localStorage.getItem(K.req))
  for (const r of rs) if (r.id === id) r.createdAt = back
  localStorage.setItem(K.req, JSON.stringify(rs))
  const es = JSON.parse(localStorage.getItem(K.ev))
  for (const e of es) if (e.sourceId === id) e.occurredAt = back
  localStorage.setItem(K.ev, JSON.stringify(es))
}, { K, id: Q2 })
await openPortal()
const state6 = (await page.locator(`#portal-request-${Q2} [data-testid="portal-request-state"]`).innerText().catch(() => '')).replace(/\s+/g, ' ')
const fus6 = await page.getByTestId('portal-followup').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-rule')}|${e.textContent}`))
check("A6 이틀 된 문의 — 문의 줄 '답변 대기 · 2일째' · 챙길 것 줄 '문의 … 2일째 답 전 — 답변해 주세요'", state6 === '답변 대기 · 2일째' && fus6.some((f) => f.startsWith('request_open|') && f.includes('2일째 답 전') && f.includes('답변해 주세요')), { state6, fus6 })
await shot(page, '3-portal-waiting-1440')

// ---------------- A7 답변 없이 완료 ----------------
card = await openInboxCard()
await card.getByTestId('event-resolve').click()
await card.getByTestId('event-close-without').click()
await page.waitForTimeout(900)
const req7 = (await read(page, K.req)).find((r) => r.id === Q2)
const card7 = (await askCards(page)).find((e) => e.sourceId === Q2)
const t7 = await toastText(page)
check('A7 [답변 없이 완료] → 문의 해결(답변 글 없음 · 해결한 때) · 카드 처리 완료 — 두 곳이 같이 · 알림에 고객 화면 표시', req7?.status === 'resolved' && req7.answer === '' && !!req7.resolvedAt && card7?.status === 'resolved' && t7.includes('답변 없이 완료') && t7.includes('해결'), { req: req7?.status, card: card7?.status, t7 })
await openPortal()
check('A7b 닫은 뒤 탭의 챙길 것 줄에서 문의 줄이 빠짐', !(await page.getByTestId('portal-followup').evaluateAll((els) => els.map((e) => e.getAttribute('data-rule')))).includes('request_open'))

// ---------------- A8 오늘 화면 ----------------
await seedAsk()
const Q3 = (await read(page, K.req))[0].id
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const todayGo = page.locator(`a[data-testid="event-answer-go"][href*="req=${Q3}"]`)
if ((await todayGo.count()) === 0) {
  // 접혀 있으면 '상담신청' 칸을 편다
  const head = page.locator('#events').first()
  if (await head.count()) await head.click().catch(() => {})
  await page.waitForTimeout(500)
}
check("A8 오늘 '상담신청' 칸의 문의 카드에도 [답변하러 가기](같은 주소)", (await todayGo.count()) >= 1, await page.locator('[data-testid="event-answer-go"]').count())

// ---------------- A9 둘째 계정의 문의 ----------------
const Q4 = await page.evaluate(({ K, client }) => {
  const links = JSON.parse(localStorage.getItem(K.links))
  const first = links.find((l) => l.operationsClientId === client)
  const second = { ...first, id: `${first.id}-b`, profileId: 'demo-profile:staff@hansol.example', profileEmail: 'staff@hansol.example' }
  localStorage.setItem(K.links, JSON.stringify([...links, second]))
  const rs = JSON.parse(localStorage.getItem(K.req))
  const now = new Date().toISOString()
  const q = { ...rs[0], id: `${rs[0].id}-b`, portalClientLinkId: second.id, title: '세금계산서 발행일이 궁금합니다', body: '', status: 'open', answer: '', answeredAt: null, resolvedAt: null, createdAt: now, updatedAt: now }
  localStorage.setItem(K.req, JSON.stringify([q, ...rs]))
  const es = JSON.parse(localStorage.getItem(K.ev))
  const base = es.find((e) => e.sourceType === 'portal_request')
  const e = { ...base, id: `${base.id}-b`, portalClientLinkId: second.id, sourceId: q.id, dedupeKey: `portal_request:${q.id}:customer_request_created`, status: 'linked', handledAt: null, occurredAt: now, payload: { ...base.payload, title: q.title, body: '' } }
  localStorage.setItem(K.ev, JSON.stringify([e, ...es]))
  return q.id
}, { K, client: CLIENT })
await openPortal(page, `&req=${Q4}`)
const row9 = page.locator(`#portal-request-${Q4}`)
await row9.waitFor({ timeout: 10000 }).catch(() => {})
const who9 = await page.getByTestId('portal-request-who').evaluateAll((els) => els.map((e) => e.textContent?.trim()))
check('A9a 둘째 계정이 보낸 문의도 이 탭에(예전에는 첫 계정 것만) · 누가 보냈는지 · 그 문의로 바로', (await row9.count()) === 1 && (await row9.getAttribute('data-focus')) === '1' && who9.includes('staff@hansol.example') && who9.includes('ceo@hansol.example'), who9)
await row9.locator('input').fill('이번 달 25일에 발행해 드려요.')
await row9.getByTestId('portal-request-answer').click()
await page.waitForTimeout(900)
const cards9 = await askCards(page)
check('A9b 그 문의에 답하면 그 카드만 닫힘 — 다른 문의(Q3) 카드는 그대로 열림', cards9.find((e) => e.sourceId === Q4)?.status === 'resolved' && isOpen(cards9.find((e) => e.sourceId === Q3)), cards9.map((e) => `${e.sourceId.slice(-6)}:${e.status}`))

// ---------------- A9c~e 끊은 연결의 문의 · 쓰다 만 글 · 없는 문의 ----------------
const Q5 = await page.evaluate(({ K, client }) => {
  const links = JSON.parse(localStorage.getItem(K.links))
  const second = links.find((l) => l.operationsClientId === client && l.profileEmail === 'staff@hansol.example')
  const rs = JSON.parse(localStorage.getItem(K.req))
  const now = new Date().toISOString()
  const q = { ...rs[0], id: `${second.id}-q5`, portalClientLinkId: second.id, title: '계약서 사본을 받을 수 있을까요', body: '', status: 'open', answer: '', answeredAt: null, resolvedAt: null, createdAt: now, updatedAt: now }
  localStorage.setItem(K.req, JSON.stringify([q, ...rs]))
  const es = JSON.parse(localStorage.getItem(K.ev))
  const base = es.find((e) => e.sourceType === 'portal_request')
  const e = { ...base, id: `${base.id}-q5`, portalClientLinkId: second.id, sourceId: q.id, dedupeKey: `portal_request:${q.id}:customer_request_created`, status: 'linked', handledAt: null, occurredAt: now, payload: { ...base.payload, title: q.title, body: '' } }
  localStorage.setItem(K.ev, JSON.stringify([e, ...es]))
  // 그 계정의 연결을 끊는다
  localStorage.setItem(K.links, JSON.stringify(links.map((l) => (l.id === second.id ? { ...l, status: 'revoked' } : l))))
  return q.id
}, { K, client: CLIENT })
await openPortal(page, `&req=${Q5}`)
const row5 = page.locator(`#portal-request-${Q5}`)
await row5.waitFor({ timeout: 10000 }).catch(() => {})
const who5 = (await row5.getByTestId('portal-request-who').innerText().catch(() => '')).replace(/\s+/g, ' ')
check("A9c 끊은 연결이 보낸 문의도 이 탭에 — [답변하러 가기] 가 막다른 길이 아님 · '… · 끊은 연결' 표시", (await row5.count()) === 1 && (await row5.getAttribute('data-focus')) === '1' && who5.includes('staff@hansol.example') && who5.includes('끊은 연결'), who5)
await row5.locator('input').fill('쓰다 만 글 — 아직 보내면 안 됨')
const card5b = page.locator('article').filter({ hasText: '계약서 사본을 받을 수 있을까요' }).first()
await card5b.getByTestId('event-resolve').click()
await card5b.getByTestId('event-close-without').waitFor({ timeout: 5000 }).catch(() => {})
await card5b.getByTestId('event-close-without').click()
await page.waitForTimeout(900)
const req5d = (await read(page, K.req)).find((r) => r.id === Q5)
const card5d = (await askCards(page)).find((e) => e.sourceId === Q5)
const t5d = await toastText(page)
check('A9d 탭 아래 카드 [답변 없이 완료] — 쓰다 만 글은 고객에게 나가지 않음(답변 글 없음) · 문의 해결 · 카드 닫힘', req5d?.status === 'resolved' && req5d.answer === '' && card5d?.status === 'resolved' && t5d.includes('답변 없이 해결'), { status: req5d?.status, answer: req5d?.answer, card: card5d?.status, t5d })
await openPortal(page, '&req=no-such-request')
await page.waitForTimeout(600)
const t5e = await toastText(page)
check('A9e 없는 문의 주소 — 조용히 넘기지 않고 한 줄 알림 · 주소 값 지움 · 강조 0', t5e.includes('찾지 못했어요') && !page.url().includes('req=') && (await page.locator('[data-testid="portal-request"][data-focus="1"]').count()) === 0, t5e)

// ---------------- A10 문의가 아닌 카드는 예전 그대로 ----------------
await page.goto(BASE + '/ops/inbox', { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
const demoBtn = page.getByRole('button', { name: /샘플 이벤트 만들기/ })
if (await demoBtn.count()) await demoBtn.click()
await page.waitForTimeout(600)
const other = await page.evaluate(({ K, client }) => {
  const es = JSON.parse(localStorage.getItem(K.ev))
  const now = new Date().toISOString()
  const e = { ...es.find((x) => x.sourceType === 'portal_request'), id: 'ev-order-976', eventType: 'consultation_requested', sourceType: 'consult_lead', sourceId: 'lead-976', dedupeKey: 'consult_lead:lead-976:consultation_requested', status: 'linked', handledAt: null, occurredAt: now, operationsClientId: client, payload: { company_name: '한솔 상담 시험', message: '상담 부탁드립니다' } }
  localStorage.setItem(K.ev, JSON.stringify([e, ...es.filter((x) => x.id !== e.id)]))
  return e.id
}, { K, client: CLIENT })
await page.goto(BASE + '/ops/inbox', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
const plain = page.locator('article').filter({ hasText: '한솔 상담 시험' }).first()
const pt = plain.getByTestId('event-toggle')
if ((await pt.count()) && (await pt.getAttribute('aria-expanded')) !== 'true') await pt.click()
await page.waitForTimeout(300)
const plainGo = await plain.getByTestId('event-answer-go').count()
// 열린 카드를 모두 펴고 센다 — [답변하러 가기] 는 답 없는 문의 카드(Q3)에만(견본 요청 · 주문 · 서류 올림 카드에는 없다)
for (const t of await page.getByTestId('event-toggle').all()) if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click()
await page.waitForTimeout(300)
const allGo = await page.getByTestId('event-answer-go').evaluateAll((els) => els.map((e) => e.getAttribute('href')))
const openCards = await page.locator('article').count()
await plain.getByTestId('event-resolve').click()
await page.waitForTimeout(700)
const plainAfter = (await read(page, K.ev)).find((e) => e.id === other)
check('A10 문의가 아닌 카드는 예전 그대로 — 열린 카드 여러 장 가운데 [답변하러 가기] 는 답 없는 문의(Q3) 한 장뿐 · 상담 신청 카드 [처리 완료] 는 한 번에 닫힘(묻는 줄 없음)', plainGo === 0 && openCards >= 4 && allGo.length === 1 && allGo[0].includes(`req=${Q3}`) && plainAfter?.status === 'resolved', { plainGo, openCards, allGo, status: plainAfter?.status })

// ---------------- A11 390 ----------------
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', storageState: await ctx.storageState() })
const mp = await phone.newPage()
mp.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
const mcard = await openInboxCard(mp)
await mcard.getByTestId('event-resolve').click()
await mcard.getByTestId('event-close-ask').waitFor({ timeout: 5000 }).catch(() => {})
await mcard.scrollIntoViewIfNeeded()
const m1 = await mp.evaluate(() => {
  const over = document.documentElement.scrollWidth - window.innerWidth
  const card = [...document.querySelectorAll('article')].find((a) => a.textContent?.includes('궁금합니다 (샘플)'))
  const btns = card ? [...card.querySelectorAll('a[data-testid="event-answer-go"], button[data-testid="event-resolve"], [data-testid="event-close-ask"] a, [data-testid="event-close-ask"] button')] : []
  return { over, n: btns.length, minH: Math.min(...btns.map((b) => Math.round(b.getBoundingClientRect().height))), wide: btns.filter((b) => b.getBoundingClientRect().right > window.innerWidth + 1).length }
})
check('A11a 390 상담신청함 문의 카드 · 묻는 줄 — 옆 넘침 0 · 단추 40px 이상 · 화면 밖 단추 0', m1.over <= 0 && m1.n >= 5 && m1.minH >= 40 && m1.wide === 0, m1)
await shot(mp, '4-inbox-ask-390')
await mp.goto(`${BASE}/ops/clients/${CLIENT}?tab=portal&req=${Q3}`, { waitUntil: 'networkidle' })
await mp.locator('[data-testid="portal-request"][data-focus="1"]').waitFor({ timeout: 10000 }).catch(() => {})
await mp.waitForTimeout(500)
const m2 = await mp.evaluate(() => {
  const over = document.documentElement.scrollWidth - window.innerWidth
  const row = document.querySelector('[data-testid="portal-request"][data-focus="1"]')
  const r = row?.getBoundingClientRect()
  const btns = row ? [...row.querySelectorAll('button')] : []
  return { over, found: !!row, right: r ? Math.round(r.right) : 0, wide: btns.filter((b) => b.getBoundingClientRect().right > window.innerWidth + 1).length, url: location.search }
})
check('A11b 390 고객 플랫폼 탭의 그 문의 — 옆 넘침 0 · 단추가 화면 안 · 주소 값 지움', m2.over <= 0 && m2.found && m2.right <= 391 && m2.wide === 0 && !m2.url.includes('req='), m2)
await shot(mp, '5-portal-answer-390')
await phone.close()

// ---------------- A11c 답 없는 문의 카드의 [보류] ----------------
card = await openInboxCard()
await card.getByRole('button', { name: '보류', exact: true }).click()
await page.waitForTimeout(700)
const hold = { card: (await askCards(page)).find((e) => e.sourceId === Q3)?.status, req: (await read(page, K.req)).find((r) => r.id === Q3)?.status }
check("A11c 답 없는 문의 카드 [보류] — 카드만 보류 · 문의는 '답변 대기' 그대로(다음 날 오늘 줄이 다시 알린다 — 조용히 닫지 않음)", hold.card === 'ignored' && hold.req === 'open', hold)

check('A12 JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\n고객 문의 → 답변 → 닫힘: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
