/**
 * qa:weekback — D-1072 눌러도 '준비 중' 이던 AI 단추 넷이 하는 일(연습 모드 · 진짜 서버 함수 + 가짜 공급자 · 외부 발송 0).
 *
 *   W1 주간 돌아보기 — 월요일 아침: 이번 주가 비면 지난주부터 · 한 일 수 · 이야기했는데 다음이 비어 있는 곳(약속 · 할 일 · 보류는 빠짐)
 *   W2 [다음 잡기] → 그 자리에서 무엇을 · 언제 · 몇 시에 → 업체 다음 약속으로(일정에 뜸) · 두 번 눌러도 한 번 · 목록에서 빠짐
 *   W3 [안 잡아도 돼요] → 이번 달 다시 안 물음(새로 고쳐도) · 그 사이 다른 창에서 잡은 약속은 덮지 않음
 *   W4 [AI로 정리하기] — 두 번 눌러야 나감 · 보내는 글에 사람 이름 · 전화 0 · 답 그대로 · 주를 바꾸면 그 주 것만
 *   W5 지원사업 [골라서 보내기] › [AI로 의견 쓰기] — 빈 칸에만 · 적어 둔 의견 그대로 · 장담 · 공고에 없는 금액은 비움 · 보내는 글에 회사 이름 0
 *   W6 정책자금 [AI로 사업계획서 초안] — 업체를 안 골랐으면 고르기 창 · 고르면 AI 비서 새 대화(그 업체로 묶임) · 뒤로 갔다 와도 다시 시작 0
 *   W7 상품·제안 [AI로 문장 다듬기] — 화면의 글이 첨부로 · 대표 이름 0
 *   W8 말 — '다음 약속 안 잡은 업체 어디야' 한 장 · W9 390 넘침 0 · 단추 40px · 화면 오류 0
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const { default: handler, __resetAiAssistState } = await import(pathToFileURL(path.resolve('api/ai-assist.js')).href)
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
const OWNER = 'Bearer owner-e2e-token-aaaaaaaaaaaa'
for (const k of Object.keys(process.env)) if (/^(AI_|OPENAI_|SUPABASE_|GEMINI_|GOOGLE_API|ANTHROPIC_API|CLAUDE_API)/.test(k)) delete process.env[k]
Object.assign(process.env, { SUPABASE_URL: 'https://qa.supabase.test', SUPABASE_ANON_KEY: 'qa-anon', GEMINI_API_KEY: 'gem-e2e-SECRET-112233', AI_ASSIST_RATE_PER_MIN: '200', AI_ASSIST_RATE_PER_HOUR: '900' })
__resetAiAssistState()

const llm = []
const ANSWERS = {
  'calendar.ask': { headline: '지난주는 상담 세 건이 중심이었어요.', items: [{ title: '한솔테크', detail: '통화 — 재무제표를 받기로 함' }, { title: '가람정밀', detail: '방문 — 다음 약속이 적혀 있지 않음' }], next: ['한솔테크에 재무제표 확인 전화'] },
  'grants.ask': {
    headline: '대표님, 이번 달에 볼 만한 공고를 골라 보내 드립니다.',
    items: [
      { ref: 'g1', title: '제조기업 설비 개선 지원', detail: '설비를 바꾸실 계획이면 함께 살펴보면 좋겠습니다.' },
      { ref: 'g2', title: '수출 판로 개척 지원', detail: '무조건 선정됩니다. 최대 9억원을 받으실 수 있습니다.' },
    ],
  },
  'assistant.chat': { headline: '초안을 문서로 써 뒀어요.', items: [{ title: '사업계획서 초안', tag: '문서', body: '## 회사 소개\n\n[직접 적기: 주요 제품]' }] },
}
const realFetch = globalThis.fetch
globalThis.fetch = async (input, init = {}) => {
  const url = String(input)
  const h = init.headers ?? {}
  if (url.startsWith('https://qa.supabase.test/auth/v1/user')) return new Response(JSON.stringify({ id: 'owner-1' }), { status: h.Authorization === OWNER ? 200 : 401 })
  if (url.startsWith('https://qa.supabase.test/rest/v1/rpc/has_capability')) return new Response(JSON.stringify(h.Authorization === OWNER), { status: 200 })
  if (url.includes('generativelanguage.googleapis.com') && url.includes(':generateContent')) {
    const body = JSON.parse(String(init.body ?? '{}'))
    const sys = String(body.systemInstruction?.parts?.[0]?.text ?? '')
    const user = String(body.contents?.[0]?.parts?.[0]?.text ?? '')
    const id = Object.keys(ANSWERS).find((k) => sys.includes(`(${k}`)) ?? ''
    llm.push({ id, user })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ANSWERS[id] ?? { headline: '모르는 단추', items: [] }) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50, totalTokenCount: 150 } }), { status: 200 })
  }
  if (/\/models(\?|$)/.test(url)) return new Response(JSON.stringify({ models: [], data: [] }), { status: 200 })
  return realFetch(input, init)
}
const sentOf = (id) => llm.filter((x) => x.id === id)

const TODAY = '2026-12-28' // 월요일
const NOW = new Date(`${TODAY}T09:00:00+09:00`)
const ago = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
const at = (n) => `${ago(n)}T03:00:00.000Z`
const sales = (stage, moved) => ({ stage, source: '', referrer: '', interests: [], concern: '', expectedFee: null, movedAt: at(moved), history: [{ at: at(moved + 5), from: null, to: 'lead' }, { at: at(moved), from: 'lead', to: stage }] })
const biz = { businessAddress: '경기도 화성시 동탄대로 1', industry: '제조업', businessCategory: '제조업', establishedAt: '2019-03-02', employeeCount: '12' }
const C = (id, name, rep, over = {}) => ({ id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: rep, status: 'waiting', nextAction: '', nextActionDueDate: '', services: {}, documents: {}, fees: [], activity: [], createdAt: at(120), updatedAt: at(1), ...biz, ...over })
const CLIENTS = [
  C('c1', '한솔테크', '박한솔', { sales: sales('m1done', 10) }),
  C('c2', '가람정밀', '정가람', { sales: sales('m2', 10) }),
  C('c3', '나래상사', '김나래', { sales: sales('m1done', 10), nextAction: '2차 미팅', nextActionDueDate: ago(-3) }),
  C('c4', '다온건설', '이다온', { sales: sales('m1done', 10) }),
  C('c5', '라라푸드', '최라라', { sales: sales('hold', 10) }),
  C('c6', '마루산업', '한마루', { status: 'active' }),
]
const jr = (id, over) => ({ id, workspaceId: null, ownerId: 'local', entryDate: ago(4), entryType: 'note', content: '', clientId: null, projectId: null, serviceKey: null, dueDate: '', completed: false, completedAt: null, pinned: false, createdAt: at(4), updatedAt: at(4), ...over })
const JOURNAL = [
  jr('j1', { clientId: 'c1', entryType: 'call', entryDate: ago(5), content: '박한솔 대표님 통화 — 재무제표 보내 주시기로 010-1111-2222' }),
  jr('j2', { clientId: 'c2', entryDate: ago(4), content: '사무실 방문 — 설비 교체 이야기' }),
  jr('j3', { clientId: 'c3', entryType: 'call', content: '김나래 대표님 통화' }),
  jr('j4', { clientId: 'c4', entryType: 'call', content: '이다온 대표님 통화' }),
  jr('j5', { clientId: 'c4', entryType: 'follow_up', dueDate: ago(-1), content: '견적 보내기' }),
  jr('j6', { clientId: 'c5', entryType: 'call', content: '최라라 대표님 통화' }),
  jr('j7', { clientId: 'c6', entryType: 'call', entryDate: ago(3), content: '한마루 대표님 통화 — 연말 인사' }),
  jr('j8', { clientId: 'c1', entryType: 'follow_up', dueDate: ago(5), content: '회사 소개서 보내기', completed: true, completedAt: at(5) }),
]
const seed = `
  if (!localStorage.getItem('axmvp.v1.operations_clients')) {
  localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
  localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
  localStorage.setItem('axmvp.v1.ops_journal_entries', ${JSON.stringify(JSON.stringify(JOURNAL))});
  localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
  }
`
const browser = await chromium.launch()
const errs = []
const open = async (viewport, touch = false) => {
  const ctx = await browser.newContext({ viewport, ...(touch ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.clock.setFixedTime(NOW)
  await page.addInitScript(seed)
  await page.route('**/api/ai-assist**', async (route) => {
    const req = route.request()
    const u = new URL(req.url())
    const res = { statusCode: 200, headers: {}, raw: '', setHeader(k, v) { this.headers[k] = v }, end(b) { this.raw = b ?? '' } }
    await handler({ method: req.method(), url: u.pathname + u.search, headers: { authorization: OWNER }, body: req.postData() ?? undefined }, res)
    await route.fulfill({ status: res.statusCode, headers: { 'content-type': 'application/json' }, body: res.raw }).catch(() => undefined)
  })
  return { ctx, page }
}
const go = async (page, p) => {
  await page.goto(BASE + p, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
}
const shot = async (page, n) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${n}.png`), fullPage: true })
const clients = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')))
const names = (page) => page.getByTestId('review-loose').evaluateAll((els) => els.map((e) => e.dataset.client))
/** AI 단추 — 한 번 누르면 '이대로 …' 로, 0.4초 뒤 한 번 더 */
const twice = async (page, id) => {
  await page.clock.setFixedTime(NOW)
  await page.getByTestId(id).click()
  await page.clock.setFixedTime(new Date(NOW.getTime() + 2000))
  await page.getByTestId(id).click()
}

/* ---- W1 ~ W4 주간 돌아보기 ---- */
{
  const { ctx, page } = await open({ width: 1440, height: 1000 })
  await go(page, '/journal/week')
  const box = page.getByTestId('journal-review')
  check('W1 월요일 아침 — 이번 주가 비어 지난주부터 · 날짜', (await box.getAttribute('data-week')) === 'last' && /지난주\s*12\/21 ~ 12\/27/.test(await box.innerText()), await box.innerText())
  check('W1 한 일 — 이야기한 업체 6곳 · 끝낸 할 일 1개 · 기록 6건', (await page.getByTestId('review-counts').innerText()) === '이야기한 업체 6곳 · 끝낸 할 일 1개 · 기록 6건', await page.getByTestId('review-counts').innerText())
  check('W1 다음이 비어 있는 곳 — 약속 · 할 일 있는 곳과 보류는 빠지고 오래된 것부터', JSON.stringify(await names(page)) === JSON.stringify(['c1', 'c2', 'c6']), await names(page))
  check('W1 아래 목록도 지난주 기록', (await page.locator('main').innerText()).includes('설비 교체 이야기') && !(await page.locator('main').innerText()).includes('이 기간에 적은'))
  await shot(page, 'W1-1440')
  // W2
  const row = page.locator('[data-testid="review-loose"][data-client="c2"]')
  await row.getByTestId('review-loose-open').click()
  check('W2 미리 채운 말 · 3일 뒤', (await row.locator('input[type="date"]').inputValue()) === ago(-3) && (await row.getByLabel('무엇을').inputValue()).length > 1)
  await row.getByLabel('무엇을').fill('설비 견적 같이 보기')
  await row.getByTestId('next-step-time').selectOption('오후 2시')
  await shot(page, 'W2-1440')
  await row.getByTestId('review-loose-save').dblclick()
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="review-loose"]').length === 2)
  let now = await clients(page)
  const c2 = now.find((c) => c.id === 'c2')
  check('W2 그 업체 다음 약속으로 저장 · 두 번 눌러도 활동 기록 한 줄 · 목록에서 빠짐', c2.nextAction === '설비 견적 같이 보기 · 오후 2시' && c2.nextActionDueDate === ago(-3) && c2.activity.filter((a) => /설비 견적/.test(a.text ?? a.summary ?? JSON.stringify(a))).length === 1, c2.activity)
  // W3 — 다른 창에서 먼저 잡은 약속
  const other = await ctx.newPage()
  await other.clock.setFixedTime(NOW)
  await page.locator('[data-testid="review-loose"][data-client="c6"]').getByTestId('review-loose-open').click()
  await other.goto(BASE + '/help', { waitUntil: 'domcontentloaded' })
  await other.evaluate((d) => {
    const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients'))
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(all.map((c) => (c.id === 'c6' ? { ...c, nextAction: '신년 방문', nextActionDueDate: d, updatedAt: new Date().toISOString() } : c))))
  }, ago(-9))
  await other.close()
  const six = page.locator('[data-testid="review-loose"][data-client="c6"]')
  if (await six.count()) {
    await six.getByTestId('review-loose-save').click()
    await page.waitForTimeout(500)
  }
  now = await clients(page)
  check('W3 그 사이 다른 창에서 잡은 약속은 덮지 않는다', now.find((c) => c.id === 'c6').nextAction === '신년 방문', now.find((c) => c.id === 'c6').nextAction)
  const one = page.locator('[data-testid="review-loose"][data-client="c1"]')
  await one.getByTestId('review-loose-open').click()
  await one.getByTestId('review-loose-skip').click()
  await page.getByTestId('review-loose-none').waitFor()
  await go(page, '/journal/week')
  check('W3 [안 잡아도 돼요] — 새로 고쳐도 다시 묻지 않는다', (await page.getByTestId('review-loose').count()) === 0 && /모두 다음이 정해져/.test(await page.getByTestId('journal-review').innerText()))
  // W4
  await page.getByTestId('review-ai').click()
  await page.waitForTimeout(300)
  check('W4 한 번 누른 것만으로는 나가지 않는다', sentOf('calendar.ask').length === 0)
  await page.clock.setFixedTime(new Date(NOW.getTime() + 2000))
  await page.getByTestId('review-ai').click()
  await page.getByTestId('review-ai-answer').waitFor({ timeout: 10000 })
  const sent = sentOf('calendar.ask').at(-1)?.user ?? ''
  check('W4 보내는 글 — 업체 이름 · 그 주 기록 · 사람 이름 · 전화 0', sent.includes('한솔테크') && sent.includes('설비 교체') && !/박한솔|정가람|010-1111/.test(sent), sent.slice(0, 900))
  check('W4 답을 그대로 · 바로 할 일도', /상담 세 건이 중심/.test(await page.getByTestId('review-ai-answer').innerText()) && /재무제표 확인 전화/.test(await page.getByTestId('review-ai-answer').innerText()))
  await shot(page, 'W4-1440')
  await page.getByTestId('review-ai-copy').click()
  check('W4 [복사] = 보이는 글', /가람정밀/.test(await page.evaluate(() => navigator.clipboard.readText())))
  await page.getByTestId('review-week-this').click()
  check('W4 이번 주로 바꾸면 그 답은 안 보이고 아래 목록도 이번 주', (await page.getByTestId('review-ai-answer').count()) === 0 && !(await page.locator('main').innerText()).includes('설비 교체 이야기'))
  // W8
  await go(page, '/')
  await page.getByTestId('home-ask-input').fill('다음 약속 안 잡은 업체 어디야').catch(() => undefined)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(900)
  check('W8 말로 물어도 같은 답(지금은 다 정해짐)', /모두 다음이 정해져 있어요/.test(await page.locator('main').innerText()), (await page.locator('main').innerText()).slice(0, 400))
  await ctx.close()
}

/* ---- W5 지원사업 의견 ---- */
{
  const { ctx, page } = await open({ width: 1440, height: 1000 })
  const dot = (d) => d.replaceAll('-', '.')
  for (const [name, days, money] of [['제조기업 설비 개선 지원', 10, '3,000만원'], ['수출 판로 개척 지원', 20, '2,000만원'], ['디자인 개발 지원', 30, '1,000만원']]) {
    await go(page, '/grants')
    await page.getByTestId('grant-add-open').click()
    await page.locator('#grant-paste').fill(`[경기] 2026년 ${name} 공고\n소관부처·지자체 경기도\n신청기간 ${dot(ago(5))} ~ ${dot(ago(-days))}\n사업개요 기업당 최대 ${money} 이내\n지원대상 경기도 소재 제조업 중소기업\nhttps://www.bizinfo.go.kr/web/view.do?pblancId=PBLN_${days}`)
    await page.getByTestId('grant-read').click()
    await page.getByTestId('grant-read-done').waitFor()
    await page.getByTestId('grant-save').click()
    await page.waitForTimeout(400)
  }
  await go(page, '/grants?view=clients')
  await page.locator('[data-testid="grant-client-row"][data-client="c1"]').click()
  await page.getByTestId('client-grants-digest').click()
  await page.getByTestId('grant-digest').waitFor()
  const inputs = page.getByTestId('grant-digest-comment')
  const n = await inputs.count()
  await inputs.nth(n - 1).fill('제가 직접 적은 의견')
  await twice(page, 'grant-digest-ai')
  await page.getByTestId('grant-digest-ai-line').waitFor({ timeout: 10000 })
  const vals = await inputs.evaluateAll((els) => els.map((e) => e.value))
  check('W5 빈 칸에만 · 적어 둔 의견 그대로 · 장담 · 없는 금액은 비움', n === 3 && vals[0] === '설비를 바꾸실 계획이면 함께 살펴보면 좋겠습니다.' && vals[1] === '' && vals[2] === '제가 직접 적은 의견', vals)
  check('W5 몇 개를 적고 몇 개를 비웠는지 · 읽고 고쳐 달라고', /의견 1개를 적었어요/.test(await page.getByTestId('grant-digest-ai-line').innerText()) && /1개는 확실하지 않아/.test(await page.getByTestId('grant-digest-ai-line').innerText()), await page.getByTestId('grant-digest-ai-line').innerText())
  check('W5 맨 위 한마디 초안', /볼 만한 공고를 골라/.test(await page.getByTestId('grant-digest-note').inputValue()))
  const sent = sentOf('grants.ask').at(-1)?.user ?? ''
  check('W5 보내는 글 — 공고 · 지역 · 업종 · 회사 이름 · 사람 이름 · 적어 둔 의견의 공고 0', sent.includes('화성시') && sent.includes('설비 개선') && !/한솔테크|박한솔|010-1111/.test(sent), sent.slice(0, 900))
  await shot(page, 'W5-1440')
  await ctx.close()
}

/* ---- W6 정책자금 · W7 제안서 ---- */
{
  const { ctx, page } = await open({ width: 1440, height: 1000 })
  await go(page, '/tools/policy-funding')
  await page.getByTestId('pf-ai-plan').click()
  await page.waitForTimeout(400)
  check('W6 업체를 안 골랐으면 고르기 창부터(AI 0)', /어느 업체/.test(await page.getByRole('dialog').innerText()) && sentOf('assistant.chat').length === 0)
  await go(page, '/tools/policy-funding?client=c1')
  await shot(page, 'W6-1440')
  await twice(page, 'pf-ai-plan')
  await page.waitForURL(/\/assistant/, { timeout: 10000 })
  await page.getByTestId('as-bot').first().waitFor({ timeout: 15000 })
  const sent = sentOf('assistant.chat').at(-1)?.user ?? ''
  check('W6 AI 비서 새 대화 — 그 업체 자료 · 지어내지 말라는 말 · 이름 · 전화 0', sent.includes('한솔테크') && sent.includes('직접 적기') && !/박한솔|010-1111/.test(sent), sent.slice(0, 900))
  check('W6 주소에 넘긴 표시가 남지 않는다', !/hand=/.test(page.url()), page.url())
  const before = sentOf('assistant.chat').length
  await page.waitForTimeout(700)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  check('W6 새로 고쳐도 다시 시작하지 않는다', sentOf('assistant.chat').length === before)
  await shot(page, 'W6-assistant-1440')
  await go(page, '/sales/proposal?client=c1')
  await page.getByTestId('proposal-doc').waitFor()
  const doc = await page.getByTestId('proposal-doc').innerText()
  await page.getByTestId('proposal-ai-polish').scrollIntoViewIfNeeded()
  await shot(page, 'W7-1440')
  await twice(page, 'proposal-ai-polish')
  await page.waitForURL(/\/assistant/, { timeout: 10000 })
  await page.waitForFunction((k) => k, true)
  await page.waitForTimeout(1500)
  const last = sentOf('assistant.chat').at(-1)?.user ?? ''
  const line = doc.split('\n').map((x) => x.trim()).filter((x) => x.length > 14 && !/박한솔|한솔테크|\d/.test(x))[0] ?? ''
  check('W7 화면의 글이 첨부로 · 바꾸지 말 것 · 대표 이름 0', sentOf('assistant.chat').length === before + 1 && !!line && last.includes(line) && /숫자 · 금액 · 날짜는 하나도 바꾸지/.test(last) && !/박한솔/.test(last), { line, last: last.slice(0, 700) })
  check('W7 화면에 붙인 글 이름표', /한솔테크 방문 리포트/.test(await page.locator('main').innerText()))
  await ctx.close()
}

/* ---- W9 휴대폰 ---- */
{
  const { ctx, page } = await open({ width: 390, height: 844 }, true)
  await go(page, '/journal/week')
  await page.getByTestId('review-loose-open').first().click()
  const m = await page.evaluate(() => {
    const box = document.querySelector('[data-testid="journal-review"]')
    const small = [...box.querySelectorAll('button, select, input')].filter((b) => b.getBoundingClientRect().height > 0 && b.getBoundingClientRect().height < 40).map((b) => b.textContent || b.getAttribute('aria-label'))
    return { over: document.documentElement.scrollWidth - innerWidth, small }
  })
  check('W9 390 — 옆 넘침 0 · 40px 아래 단추 0', m.over <= 0 && m.small.length === 0, m)
  await shot(page, 'W9-390')
  await ctx.close()
}
check('W9 화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nweekback: ${pass} 통과 · ${fail} 실패`)
process.exit(fail ? 1 : 0)
