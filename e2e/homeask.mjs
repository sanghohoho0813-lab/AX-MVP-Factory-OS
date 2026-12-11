/**
 * qa:homeask — D-497 오늘 맨 위 대화창(미니 LLM).
 *
 * 브라우저 → /api/ai-assist 는 진짜 서버 함수(api/ai-assist.js)를 이 프로세스에서 부른다(Playwright route) · 공급자(Gemini)는 가짜.
 *
 *  1440  맨 위(숫자 칸보다 위) · 큰 글 · 안내 · 질문 세 줄 · 모델 고르기 · 빈 칸이면 보내기 막힘
 *        → "한솔테크 1차 미팅 정책자금" → home.chat 으로 · 보낸 자료에 그 업체 OS 모듈 판정 · 서류함 · 대표 이름 · 전화 0 → AI 답 · [열기] → 그 업체
 *        → D-506 일정 기록 · 오늘 '할 일 적기'(업체 고른 메모)도 같은 카드
 *        → D-505 업체 상세 업무 일기에 적은 메모도 같은 카드 → [기록]
 *        → D-504 말한 다음 약속(다음 주 화요일 오후 2시 2차 미팅) → 다음 할 일 · 들은 말은 업무 일기 상담 메모
 *        → D-503 말한 숫자(작년 매출 52억 · 직원 18명) → [기록] → 회사 정보(상담 메모) · 달라지는 판정
 *        → D-502 말한 업체 사정(청년 뽑는대 · 가지급금 있대) → [업체에 기록] 한 번 → 새로 열린 상황 맨 앞
 *        → D-501 답 아래 '상황 예시로 바로 설계'(맞는 상황 · 질문의 모듈 먼저) → 누르면 그 업체 숫자로 모듈
 *        → D-499 답에서 한 번에: [서류 요청 문구 복사] · [이 글 복사] · 다음에 할 일 [할 일로](그 업체 · 내일)
 *        → 질문 세 줄 한 번 누르면 바로 답 · 👎 너무 길어요 → 다음 요청 [규칙집] 에 '너무 길다' · 👍 → 예시
 *        → [+] 업체 고르기 → 이름 없이 물어도 그 업체 자료 · 질문 속 이름 조각을 별명으로 배움 → 다음엔 고르지 않아도 그 업체
 *        → 새로 고쳐도 대화 그대로 · [대화 지우기] → 되돌리기
 *        → AI 키가 없으면 '자료로 바로 정리했어요(규칙)' + 먼저 제안할 것(AI 라는 말 없음)
 *        → D-498 서류 올리기: 등록된 업체 사업자등록증 → 임시 판정 · 답(대표 이름 · 번호 0) → [서류함에 넣기] → 그 업체 서류함 저장
 *          · 등록 안 된 회사 → [새 업체로 등록] → 등록 창에 서류 · 업체명 · AI 없으면 규칙 정리에 '이 서류에서 읽은 것'
 *        → 화면 꾸미기로 숨김 → 새로 고쳐도 숨김 → 다시 보이기
 *        → D-621 AI 가 답했을 때도 답 위 '이 업체 판정' 줄(규칙 계산) = 그 업체 맞춤 추천 카드 글 · 모듈을 묻지 않으면 없음
 *  390   넘침 0 · 빈 입력 한 줄 · 보내기 40px · 답 넘침 0 · AI 답 위 판정 줄
 *
 *   node e2e/homeask.mjs http://localhost:4390
 */
import { chromium } from 'playwright'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { seedScript } from './seed.mjs'
import { openTools } from './pageTools.mjs'

const fromRoot = (p) => import(pathToFileURL(path.resolve(p)).href)
const { default: handler, __resetAiAssistState } = await fromRoot('api/ai-assist.js')

const BASE = process.argv[2] ?? 'http://localhost:4390'
// HOMEASK_SHOTS=<폴더> 면 첫 화면 · AI 답 · 휴대폰을 찍어 둔다(눈 확인용)
const SHOTS = process.env.HOMEASK_SHOTS ?? ''
const shot = async (loc, name) => { if (SHOTS) await loc.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c || d === undefined ? '' : ' ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 500)}`)
}

const OWNER = 'Bearer owner-e2e-token-aaaaaaaaaaaa'
const G_KEY = 'gem-e2e-SECRET-445566'
function setEnv(over = {}) {
  for (const k of Object.keys(process.env)) if (/^(AI_|OPENAI_|SUPABASE_|GEMINI_|GOOGLE_API|ANTHROPIC_API|CLAUDE_API)/.test(k)) delete process.env[k]
  for (const [k, v] of Object.entries({ SUPABASE_URL: 'https://qa.supabase.test', SUPABASE_ANON_KEY: 'qa-anon', GEMINI_API_KEY: G_KEY, AI_ASSIST_RATE_PER_MIN: '100', AI_ASSIST_RATE_PER_HOUR: '500', ...over })) if (v !== undefined) process.env[k] = v
  __resetAiAssistState()
}

const llm = []
const HOME_ANSWER = {
  headline: '한솔테크는 정책자금부터 — 매출 자료만 받으면 바로 신청 순서를 잡을 수 있어요.',
  items: [
    { title: '정책자금 — 검토해 볼 만함', tag: '정책자금', ref: 'c1', detail: '업력 7년 · 직원 12명이라 지역신용보증재단부터 맞아요' },
    { title: '첫마디', body: '대표님, 운전자금이 필요하신 시기부터 여쭤봐도 될까요?' },
    { title: '받아 올 서류', outline: ['재무제표 3년', '국세 납세증명서'] },
  ],
  next: ['맞춤 진단서 한 장 드리기'],
  caution: '',
}
const realFetch = globalThis.fetch
globalThis.fetch = async (input, init = {}) => {
  const url = String(input)
  const h = init.headers ?? {}
  if (url.startsWith('https://qa.supabase.test/auth/v1/user')) return new Response(JSON.stringify({ id: h.Authorization === OWNER ? 'owner-1' : 'x' }), { status: h.Authorization === OWNER ? 200 : 401 })
  if (url.startsWith('https://qa.supabase.test/rest/v1/rpc/has_capability')) return new Response(JSON.stringify(h.Authorization === OWNER), { status: 200 })
  if (url.includes('generativelanguage.googleapis.com') && url.includes(':generateContent')) {
    const body = JSON.parse(String(init.body ?? '{}'))
    const sys = String(body.systemInstruction?.parts?.[0]?.text ?? '')
    const user = String(body.contents?.[0]?.parts?.[0]?.text ?? '')
    llm.push({ sys, user, model: /models\/([^:]+):generateContent/.exec(url)?.[1] ?? '' })
    // D-888 하지 않은 일을 했다고 답하는 AI
    // D-899 AI 가 알아들은 '시킬 말' — 지금 물은 말로만 고른다(앞선 대화에 남은 낱말에 끌려가지 않게)
    const askedNow = user.split('[대표가 더 묻는 것]').at(-1) ?? ''
    // D-902 여러 걸음 — 읽기 · 쓰기 · (쓴 뒤에 볼) 읽기
    const manyAns = askedNow.includes('시킬말여럿')
      ? { headline: '세 가지를 차례대로 할 수 있어요.', items: [{ title: '한솔테크 전화번호 뭐야', tag: '시키기' }, { title: '“내일 3시 한솔테크 미팅 일정에 넣어 줘.”', tag: '시키기' }, { title: '내일 일정 뭐 있어', tag: '시키기' }], next: [] }
      : null
    const doAns = askedNow.includes('시킬말읽기')
      ? { headline: '한솔테크 대표님 번호는 아래에서 바로 볼 수 있어요.', items: [{ title: '한솔테크 전화번호 뭐야', tag: '시키기' }, { title: '근거 한 줄', detail: '자료에 있어요' }], next: [] }
      : askedNow.includes('시킬말쓰기')
        ? { headline: '일정은 제가 직접 넣지 못해요. 아래 [바로 하기] 를 누르면 돼요.', items: [{ title: '“내일 3시 한솔테크 미팅 일정에 넣어 줘.”', tag: '시키기' }], next: [] }
        : askedNow.includes('시킬말엉뚱')
          ? { headline: '축하 선물은 화환이나 난이 무난해요.', items: [{ title: '한솔테크 대표님께 축하 화환 주문해 줘', tag: '시키기' }], next: [] }
          : null
    const ans = manyAns ?? doAns ?? (user.includes('클레임시험') ? { headline: '벤처기업확인서를 한솔테크 서류함에 넣었습니다.', items: [], next: [] } : sys.includes('(home.chat') ? HOME_ANSWER : { headline: '오늘은 서류 마감부터', items: [], next: [] })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ans) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 2100, candidatesTokenCount: 320 } }), { status: 200 })
  }
  if (/\/models(\?|$)/.test(url)) return new Response(JSON.stringify({ models: [], data: [] }), { status: 200 })
  return realFetch(input, init)
}

async function wire(page) {
  await page.route('**/api/ai-assist**', async (route) => {
    const req = route.request()
    const u = new URL(req.url())
    const res = { statusCode: 200, headers: {}, raw: '', setHeader(k, v) { this.headers[k] = v }, end(b) { this.raw = b ?? '' } }
    await handler({ method: req.method(), url: u.pathname + u.search, headers: { authorization: OWNER }, body: req.postData() ?? undefined }, res)
    await route.fulfill({ status: res.statusCode, headers: { 'content-type': 'application/json' }, body: res.raw })
  })
}
const lastTurn = (page) => page.getByTestId('home-ask-turn').last()
const flat = (t) => (t ?? '').replace(/\s+/g, ' ').trim()
// 화면에는 최근 2개만 보이므로(지난 대화는 접힘) 개수 대신 '마지막 질문 = 방금 물은 것 · 답이 옴' 으로 기다린다
async function ask(page, q) {
  await page.getByTestId('home-ask-input').fill(q)
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction((text) => {
    const t = [...document.querySelectorAll('[data-testid="home-ask-turn"]')].at(-1)
    return !!t && t.querySelector('[data-testid="home-ask-q"]')?.textContent?.trim() === text && t.getAttribute('data-status') !== 'pending'
  }, q, { timeout: 20000 })
  await page.waitForTimeout(200)
}

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })

/* ---------------- 1440 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await wire(page)
  setEnv()
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask') || k === 'axmvp.ai.choice.v1') localStorage.removeItem(k) })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)

  const box = page.getByTestId('home-ask')
  check('맨 위 대화창 하나', (await box.count()) === 1)
  const order = await page.evaluate(() => [...document.querySelectorAll('[data-arrange-item]')].map((e) => e.getAttribute('data-arrange-item')))
  check('화면 꾸미기 칸 중 맨 처음(숫자 칸 · AI 도우미보다 위)', order[0] === 'ask' && order.indexOf('assist') > 0, order)
  // D-638 대표(2026-11-19) "홈 화면에서도 LLM 초기 화면처럼" — 처음엔 큰 대화창(인사 · 입력칸 · 질문 한 줄) · [한 줄로] 는 예전 U2 한 줄(기억)
  const bigH = (await box.boundingBox())?.height ?? 0
  check('D-638 처음엔 큰 대화창 — 인사 · 입력칸 · 질문 한 줄(3개까지) · 긴 안내 글은 누를 때 · 높이 ≤ 260px', (await box.getAttribute('data-big')) === '1' && (await box.getAttribute('data-open')) === '1' && (await page.getByTestId('home-ask-title').isVisible()) && (await page.getByTestId('home-ask-guide').count()) === 0 && (await page.getByTestId('home-ask-chip').count()) >= 1 && (await page.getByTestId('home-ask-chip').count()) <= 3 && bigH > 120 && bigH <= 260, bigH)
  await page.getByTestId('home-ask-size-toggle').click()
  await page.waitForTimeout(200)
  const compactH = (await box.boundingBox())?.height ?? 999
  check('U2 [한 줄로] → 입력칸 한 줄(큰 글 · 질문 없음 · 높이 ≤ 70px)', (await box.getAttribute('data-open')) === '0' && (await page.getByTestId('home-ask-title').count()) === 0 && (await page.getByTestId('home-ask-chip').count()) === 0 && compactH <= 70, compactH)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  check('D-638 [한 줄로] 는 이 기기에 기억(새로 고쳐도 한 줄)', (await box.getAttribute('data-open')) === '0' && (await box.getAttribute('data-big')) === '0')
  await page.getByTestId('home-ask-input').click()
  await page.waitForTimeout(200)
  check('U2 입력칸을 누르면 펼침(지금처럼)', (await box.getAttribute('data-open')) === '1')
  await page.getByTestId('home-ask-size-toggle').click()
  await page.waitForTimeout(150)
  check('D-638 펼친 판의 [늘 크게] → 다시 큰 대화창(기억)', (await box.getAttribute('data-big')) === '1' && (await page.evaluate(() => localStorage.getItem('axmvp.ui.home_ask_big'))) === '1')
  await page.getByTestId('home-ask-input').click()
  await page.waitForTimeout(150)
  // D-638 화면 · 기능 이름 → 바로 가기 · '○○ 열어 줘' → 묻지 않고 그 화면
  await page.getByTestId('home-ask-input').fill('일정')
  await page.waitForTimeout(250)
  const jumpPaths = await page.getByTestId('home-ask-jump').evaluateAll((els) => els.map((e) => e.getAttribute('data-path')))
  check('D-638 "일정" 을 치면 바로 가기 칩(그 화면 주소)', jumpPaths.length >= 1 && jumpPaths.some((p) => /calendar|planner|일정/.test(String(p))), jumpPaths)
  const llmBefore = llm.length
  await page.getByTestId('home-ask-input').fill('일정 열어 줘')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  check('D-638 "일정 열어 줘" → 묻지 않고 일정 화면으로(AI 0)', !new URL(page.url()).pathname.match(/^\/$/) && llm.length === llmBefore, page.url())
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  await page.getByTestId('home-ask-input').click()
  await page.waitForTimeout(200)
  check('큰 글 · 안내 글', /무엇을 도와드릴까요/.test(await box.innerText()) && /업체 이름과 함께 물어보거나 서류를 올리면/.test(await page.getByTestId('home-ask-guide').innerText()))
  const chips = await page.getByTestId('home-ask-chip').allInnerTexts()
  check('지금 자료에 맞춘 질문 세 줄(아이콘)', chips.length === 3 && (await page.getByTestId('home-ask-chip').first().getAttribute('data-icon')) !== null, chips)
  check('빈 칸이면 보내기 막힘 · PC 는 모델 고르기 · [+]', (await page.getByTestId('home-ask-send').isDisabled()) && (await page.getByTestId('home-ask-model').isVisible()) && (await page.getByTestId('home-ask-plus').isVisible()))

  // 업체 이름과 함께 묻기 → home.chat · 그 업체 자료
  await ask(page, '한솔테크 1차 미팅 가는데 정책자금 어떻게 제안할까?')
  const call = llm.at(-1)
  check('home.chat 지시문으로 공급자 한 번', llm.length === 1 && call.sys.includes('(home.chat'), llm.length)
  check('보낸 자료: 물어본 업체 · 회사 · OS 모듈 판정 · 서류함 + 오늘', call.user.includes('[자료 · 물어본 업체 · 회사') && call.user.includes('[자료 · 물어본 업체 · OS 모듈 판정(규칙 계산)') && call.user.includes('한솔테크') && call.user.includes('[자료 · 오늘 ·'), call.user.slice(0, 600))
  check('보낸 자료에 대표 이름 · 휴대폰 번호 0', !call.user.includes('김대표') && !call.user.includes('010-2345-6789') && !call.user.includes('010-9876-5432'))
  check('보낸 자료: 업체를 물었으면 고객 전체 목록은 안 보냄', !call.user.includes('[자료 · 고객 ·'))
  const t1 = lastTurn(page)
  check('AI 답 · 모델 이름 · 헤드라인 · 첫마디 글', (await t1.getAttribute('data-status')) === 'ai' && /AI 답/.test(await t1.getByTestId('home-ask-source').innerText()) && /정책자금부터/.test(await t1.getByTestId('home-ask-headline').innerText()) && /운전자금이 필요하신/.test(await t1.innerText()))
  check('이 업체 자료로: 한솔테크(주)', /한솔테크/.test(await t1.getByTestId('home-ask-clients').innerText()))
  // D-621 AI 가 답했어도 판정은 모듈 것 그대로 — 답 위 '이 업체 판정' 줄(규칙 계산) = 그 업체 맞춤 추천 카드 글(아래 [열기] 때 대조)
  await t1.getByTestId('ask-verdict-pin').waitFor({ timeout: 10000 }).catch(() => {})
  const pinKeys = await t1.getByTestId('ask-verdict-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))
  const pinHead = flat(await t1.locator('[data-testid="ask-verdict-row"][data-key="policy-funding"]').getByTestId('ask-verdict-headline').innerText().catch(() => ''))
  check('D-621 AI 답 위 이 업체 판정 줄 — 정책자금(AI 헤드라인보다 위)', pinKeys.includes('policy-funding') && pinHead.length > 5 && (await t1.evaluate((el) => {
    const pin = el.querySelector('[data-testid="ask-verdict-pin"]')
    const head = el.querySelector('[data-testid="home-ask-headline"]')
    return !!pin && !!head && pin.getBoundingClientRect().bottom <= head.getBoundingClientRect().top + 1
  })), { pinKeys, pinHead })
  await shot(page.getByTestId('home-ask'), 'pc-ai-answer')
  check('질문 세 줄은 대화가 생기면 접힘', (await page.getByTestId('home-ask-suggest').count()) === 0)
  // D-499 답에서 한 번에 — 받아 올 서류 → 요청 문구 복사 · 다음에 할 일 → 할 일로
  await t1.getByTestId('home-ask-docreq').click()
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '')
  check('D-499 [서류 요청 문구 복사] — 업체 이름 · 서류 목록이 든 카톡 문구', /한솔테크/.test(clip) && /- 재무제표 3년/.test(clip) && /- 국세 납세증명서/.test(clip), clip)
  await t1.getByTestId('home-ask-body-copy').first().click()
  check('D-499 [이 글 복사] — 첫마디 그대로', /운전자금이 필요하신/.test(await page.evaluate(() => navigator.clipboard.readText()).catch(() => '')))
  const todoBtn = t1.getByTestId('home-ask-todo').first()
  await todoBtn.click()
  await page.waitForTimeout(400)
  const todo = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((j) => /맞춤 진단서 한 장 드리기/.test(j.content)))
  const tomorrow = new Date(Date.now() + 9 * 3600_000 + 86_400_000).toISOString().slice(0, 10)
  check('D-499 [할 일로] → 할 일(그 업체 · 내일 기한 · 업체 이름 붙음) · 단추는 할 일에 넣음', !!todo && todo.clientId === 'cli_hansol' && todo.dueDate === tomorrow && /한솔테크/.test(todo.content) && (await todoBtn.innerText()).includes('할 일에 넣음') && (await todoBtn.isDisabled()), todo)
  await t1.getByTestId('home-ask-diag').click()
  await page.waitForURL(/\/ops\/clients\/cli_hansol/)
  const diagOpen = await page.getByTestId('diagnosis-snapshot').first().waitFor({ timeout: 10000 }).then(() => true).catch(() => false)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  check('D-499 [맞춤 진단서] 한 번 → 그 업체 진단서가 바로 열림 · 닫으면 주소에서 diag 빠짐', diagOpen && !page.url().includes('diag='), page.url())
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  // D-508 [말하기 대본] 한 번 → 그 업체 판정 그대로 미팅 순서 · 고객에게 이렇게 말하세요
  await t1.getByTestId('home-ask-talkscript').click()
  await page.waitForURL(/\/ops\/clients\/cli_hansol/)
  const talkOpen = await page.getByTestId('talk-sheet').waitFor({ timeout: 10000 }).then(() => true).catch(() => false)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  check('D-508 [말하기 대본] 한 번 → 그 업체 말하기 대본이 바로 열림 · 닫으면 주소에서 talk 빠짐', talkOpen && !page.url().includes('talk='), page.url())
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  await t1.getByTestId('home-ask-ref').first().click()
  await page.waitForURL(/\/ops\/clients\/cli_hansol/)
  check('[열기] → 그 업체', page.url().includes('/ops/clients/cli_hansol'))
  await page.goto(BASE + '/ops/clients/cli_hansol?tab=smart', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  const pfCard = flat(await page.locator('[data-testid="smart-insight"][data-key="policy-funding"]').first().innerText().catch(() => ''))
  check('D-621 대화창 판정 줄 = 그 업체 맞춤 추천 카드 글(정책자금)', pinHead.length > 5 && pfCard.includes(pinHead), { pinHead, pfCard: pfCard.slice(0, 200) })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  check('다른 화면에 다녀와도 대화 그대로', (await page.getByTestId('home-ask-turn').count()) === 1)
  // D-501 답 아래 '상황 예시로 바로 설계' — 이 업체에 맞는 상황(최대 3) · 정책자금을 물었으면 정책자금 먼저 · 누르면 그 업체 숫자로 모듈
  const plans = t1.getByTestId('home-ask-plan')
  const planMods = await plans.evaluateAll((els) => els.map((e) => e.getAttribute('data-module')))
  check('D-501 상황 예시 단추 1~3개(새로 고쳐도 남음)', planMods.length >= 1 && planMods.length <= 3, planMods)
  check('D-501 정책자금을 물으면 정책자금 상황이 먼저(있으면)', !planMods.includes('policy-funding') || planMods[0] === 'policy-funding', planMods)
  check('D-501 AI 에도 같은 상황(금액은 엔진 값)', call.user.includes('맞는 상황 예시'), call.user.slice(0, 300))
  const planHref = await plans.first().getAttribute('href')
  await plans.first().click()
  await page.waitForURL(/preset=/)
  const presetShown = await page.getByTestId('preset-chip').first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false)
  check('D-501 누르면 그 업체 · 그 가정으로 모듈이 열림(넣은 가정 칩)', presetShown && page.url().includes('client=cli_hansol') && !!planHref && page.url().includes(planHref.split('?')[0]), page.url())
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)

  // 👎 너무 길어요 → 다음 요청에 말하기 규칙 · 👍 → 예시
  await lastTurn(page).getByTestId('home-ask-down').click()
  await lastTurn(page).locator('[data-testid="home-ask-reason"][data-reason="tooLong"]').click()
  await ask(page, '오늘 제일 중요한 것 3개만')
  const call2 = llm.at(-1)
  check('👎 너무 길어요 → 다음 요청 [규칙집] 에 짧게', call2.user.includes('[규칙집]') && call2.user.includes('너무 길다'), call2.user.slice(-800))
  check('업체 없는 질문 → 오늘 · 고객 전체 자료', call2.user.includes('[자료 · 오늘 · 밀린 할 일') || call2.user.includes('[자료 · 오늘 · 오늘 할 일'))
  check('D-621 업체 · 모듈을 묻지 않은 질문에는 판정 줄 없음', (await lastTurn(page).getByTestId('ask-verdict-pin').count()) === 0)
  check('이어지는 질문 — 앞선 대화도 보냄', call2.user.includes('[자료 · 앞선 대화'))
  await lastTurn(page).getByTestId('home-ask-up').click()
  await ask(page, '그럼 다움에너지는?')
  check('👍 → 다음 요청에 좋다고 한 답의 예', llm.at(-1).user.includes('좋다고 한 답의 예'))

  // [+] 업체 고르기 → 이름 없이 물어도 그 업체 · 이름 조각을 별명으로
  await page.getByTestId('home-ask-plus').click()
  await page.getByTestId('home-ask-pick-open').click()
  await page.getByTestId('home-ask-pick').selectOption('cli_daum')
  check('고른 업체 칩', /다움에너지/.test(await page.getByTestId('home-ask-pinned').innerText()))
  await ask(page, '에너지 회사 미팅 뭐 준비해?')
  check('고른 업체 자료로 물음(이름이 질문에 없어도)', llm.at(-1).user.includes('[자료 · 물어본 업체 · 회사') && llm.at(-1).user.includes('다움에너지'))
  await page.getByTestId('home-ask-pinned').getByRole('button', { name: '업체 빼기' }).click()
  await ask(page, '에너지 쪽 서류 뭐 받아야 해?')
  check('배운 별명 — 고르지 않아도 "에너지" → 다움에너지', /다움에너지/.test(await lastTurn(page).getByTestId('home-ask-clients').innerText().catch(() => '')), await lastTurn(page).innerText())

  // 새로 고쳐도 · 지우기 · 되돌리기
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const olderText = await page.getByTestId('home-ask-older').innerText().catch(() => '')
  const older = Number(/지난 대화 (\d+)개 보기/.exec(olderText)?.[1] ?? 0)
  check('새로 고쳐도 대화 그대로(최근 2개 + 지난 대화 보기)', (await page.getByTestId('home-ask-turn').count()) === 2 && older >= 3, olderText)
  await page.getByTestId('home-ask-older').click()
  check('지난 대화 펼치기 → 전부', (await page.getByTestId('home-ask-turn').count()) === older + 2)
  await page.getByTestId('home-ask-clear').click()
  await page.waitForTimeout(200)
  check('대화 지우기 → 질문 세 줄로', (await page.getByTestId('home-ask-turn').count()) === 0 && (await page.getByTestId('home-ask-suggest').count()) === 1)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await page.waitForTimeout(200)
  check('되돌리기 → 대화가 돌아옴', (await page.getByTestId('home-ask-turn').count()) >= 2)

  // 질문 세 줄 한 번 누르면 바로
  await page.getByTestId('home-ask-clear').click()
  const before = llm.length
  await page.getByTestId('home-ask-chip').first().click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-turn"]')?.getAttribute('data-status') === 'ai', null, { timeout: 20000 })
  check('질문 세 줄 — 한 번 누르면 바로 답', llm.length === before + 1)

  // AI 키가 없으면 규칙으로 정리
  setEnv({ GEMINI_API_KEY: undefined })
  await ask(page, '다움에너지 미팅 준비 — 무엇을 먼저 제안할까?')
  const rt = lastTurn(page)
  const rtext = await rt.innerText()
  check("AI 키 없음 → '자료로 바로 정리했어요(규칙)' · 까닭 · 먼저 제안할 것", (await rt.getAttribute('data-status')) === 'rule' && /자료로 바로 정리했어요/.test(rtext) && /AI 연결/.test(rtext) && /다움에너지/.test(await rt.getByTestId('home-ask-headline').innerText()), rtext.slice(0, 400))
  check("규칙 답 본문에는 'AI' 라는 말 없음(출처 줄 빼고)", !/AI/.test(await rt.getByTestId('home-ask-headline').innerText()) && (await rt.getByTestId('home-ask-item').count()) >= 1)
  setEnv()

  // D-498 서류 올리기 — 등록된 업체(미래바이오랩) 사업자등록증 → 임시 판정 · 답 → [서류함에 넣기] → 그 업체 서류함
  const txt = (name, lines) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(lines.join('\n'), 'utf8') })
  const BIZ_OLD = txt('사업자등록증.txt', ['사업자등록증', '(법인사업자)', '등록번호 : 124-81-00998', '법인명(단체명) : 미래바이오랩', '대표자 : 이대표', '개업연월일 : 2023 년 01 월 10 일', '법인등록번호 : 110111-1234569', '사업장 소재지 : 경기도 파주시 탄현면 평화로 3', '업태 : 제조업', '종목 : 바이오 시약'])
  const BIZ_NEW = txt('새봄 사업자등록증.txt', ['사업자등록증', '(개인사업자)', '등록번호 : 214-86-12303', '상호 : 새봄식품', '대표자 : 박새봄', '개업연월일 : 2024 년 03 월 02 일', '사업장 소재지 : 강원특별자치도 춘천시 중앙로 10', '업태 : 제조업', '종목 : 떡류 제조'])
  await page.getByTestId('home-ask-clear').click()
  await page.getByTestId('home-ask-file').setInputFiles([BIZ_OLD])
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-doc"]')?.getAttribute('data-status') === 'done', null, { timeout: 15000 })
  check('D-498 서류 칩 — 읽고 나면 종류(사업자등록증)', /사업자등록증/.test(await page.getByTestId('home-ask-doc').innerText()), await page.getByTestId('home-ask-doc').innerText())
  check('D-498 질문 없이 서류만으로도 보내기 가능', !(await page.getByTestId('home-ask-send').isDisabled()))
  await shot(page.getByTestId('home-ask'), 'pc-doc-chip')
  const before498 = llm.length
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => { const t = [...document.querySelectorAll('[data-testid="home-ask-turn"]')].at(-1); return !!t && t.getAttribute('data-status') !== 'pending' }, null, { timeout: 30000 })
  await page.waitForTimeout(300)
  const dcall = llm.at(-1)
  check('D-498 서류만 보내면 묻는 말을 대신(사업자등록증 받았어 …)', /사업자등록증 받았어/.test(await lastTurn(page).getByTestId('home-ask-q').innerText()))
  check('D-498 보낸 자료: 방금 올린 서류(임시 판정) · 읽은 것 · 그 업체(미래바이오랩)', llm.length === before498 + 1 && dcall.user.includes('[자료 · 방금 올린 서류(아직 저장 전 · 임시 판정)') && dcall.user.includes('[자료 · 방금 올린 서류에서 읽은 것') && dcall.user.includes('미래바이오랩') && dcall.user.includes('[자료 · 물어본 업체 · OS 모듈 판정'), dcall.user.slice(0, 900))
  check('D-498 보낸 자료에 서류 속 대표 이름 · 사업자번호 · 법인번호 0', !dcall.user.includes('이대표') && !dcall.user.includes('124-81-00998') && !dcall.user.includes('1240100998') && !dcall.user.includes('110111-1234569'))
  check('D-498 질문 아래 올린 서류 줄', /사업자등록증/.test(await lastTurn(page).getByTestId('home-ask-turn-docs').innerText()))
  const save1 = lastTurn(page).getByTestId('home-ask-docsave-go')
  check('D-498 답 아래 [미래바이오랩 서류함에 넣기](등록된 업체)', (await save1.getAttribute('data-target')) === 'client' && /미래바이오랩 서류함에 넣기/.test(await save1.innerText()), await save1.innerText().catch(() => ''))
  await save1.click()
  await page.waitForURL(/\/ops\/clients\/cli_mirae/)
  const savedOk = await page.waitForFunction(() => { const r = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((x) => x.id === 'cli_mirae'); return !!r && Object.values(r.documents ?? {}).some((d) => d && d.received && /사업자등록증/.test(d.fileName ?? '')) }, null, { timeout: 20000 }).then(() => true).catch(() => false)
  check('D-498 → 그 업체 화면에서 서류함에 저장(사업자등록증 받음)', savedOk)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  check('D-498 돌아오면 [넘겼어요] 로(두 번 넘기지 않게)', /서류함으로 넘겼어요/.test(await lastTurn(page).getByTestId('home-ask-docsave').innerText()) && (await lastTurn(page).getByTestId('home-ask-docsave-go').count()) === 0)

  // 새 업체(새봄식품) → [새 업체로 등록] → 등록 창에 서류 · 업체명이 채워진 채
  await page.getByTestId('home-ask-file').setInputFiles([BIZ_NEW])
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-doc"]')?.getAttribute('data-status') === 'done', null, { timeout: 15000 })
  await ask(page, '이 업체 정책자금 어떻게 제안할까?')
  const save2 = lastTurn(page).getByTestId('home-ask-docsave-go')
  check('D-498 등록 안 된 회사 → [새 업체로 등록 — 새봄식품]', (await save2.getAttribute('data-target')) === 'new' && /새 업체로 등록 — 새봄식품/.test(await save2.innerText()), await save2.innerText().catch(() => ''))
  await shot(page.getByTestId('home-ask'), 'pc-doc-answer')
  check('D-498 새 업체 자료도 보냄(임시 판정 · 등록된업체 아니요)', llm.at(-1).user.includes('새봄식품') && llm.at(-1).user.includes('아니요(새 업체)') && !llm.at(-1).user.includes('박새봄'))
  check('D-498 없는 업체 화면으로 가는 [열기] 없음', (await lastTurn(page).locator('[data-testid="home-ask-ref"][href*="chat_new"]').count()) === 0)
  await save2.click()
  await page.waitForURL(/\/ops\/clients\?new=1/)
  await page.getByTestId('new-client-docs').waitFor({ timeout: 10000 })
  // 넘긴 서류를 등록 창이 읽어 칸을 채울 때까지
  const regName = await page.waitForFunction(() => [...document.querySelectorAll('label')].find((l) => l.innerText.trim().startsWith('업체명'))?.querySelector('input')?.value ?? '', null, { timeout: 10000 }).then((h) => h.jsonValue()).catch(() => '')
  const modalText = await page.getByTestId('new-client-docs').innerText().catch(() => '')
  check('D-498 → 새 업체 등록 창: 넘긴 서류가 들어 있고 업체명이 채워짐', /새봄 사업자등록증/.test(modalText) && /새봄식품/.test(regName), { regName, modalText: modalText.slice(0, 200), labels: await page.evaluate(() => [...document.querySelectorAll('label')].map((l) => l.innerText.trim().split('\n')[0]).slice(0, 8)) })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)

  // D-884 올린 서류를 말로 — "올려줘" 한 마디면 AI 답을 기다리지 않고 그 업체 서류 올리기로(사업자등록번호로 업체를 찾는다 · AI 0)
  // 어느 회사 서류인지 못 읽은 파일(회의 메모) + "올려줘" → 새 업체 등록 창으로 넘기지 않고 묻는다(화면 그대로 · 칩 그대로 · AI 0)
  await page.getByTestId('home-ask-file').setInputFiles([txt('회의메모.txt', ['회의 메모', '다음 주에 다시 이야기하기로 함. 준비물은 따로 없음.'])])
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-doc"]')?.getAttribute('data-status') === 'done', null, { timeout: 15000 })
  const llm884u = llm.length
  const url884u = page.url()
  await page.getByTestId('home-ask-input').fill('올려줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => (document.querySelector('[data-testid="toast-stack"]')?.textContent ?? '').includes('어느 업체 서류인지'), null, { timeout: 8000 }).catch(() => undefined)
  check('D-884 회사를 알 수 없는 파일 + "올려줘" → \'어느 업체 서류인지 찾지 못했어요\'(화면 · 올려 둔 서류 그대로 · AI 부름 0)', ((await page.getByTestId('toast-stack').innerText().catch(() => '')) ?? '').includes('어느 업체 서류인지 찾지 못했어요') && page.url() === url884u && (await page.getByTestId('home-ask-doc').count()) === 1 && llm.length === llm884u, { url: page.url(), toast: await page.getByTestId('toast-stack').innerText().catch(() => '') })
  await page.getByRole('button', { name: '회의메모.txt 빼기' }).click()
  await page.getByTestId('home-ask-input').fill('')
  await page.waitForTimeout(200)
  const WOOIL = txt('납세증명서_12월.txt', ['납세증명서', '상호(법인명) : (주)우일', '사업자등록번호 : 313-81-12508', '발급일 : 2026-12-01', '유효기간 : 2026-12-31', '체납액 없음'])
  await page.getByTestId('home-ask-file').setInputFiles([WOOIL])
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-doc"]')?.getAttribute('data-status') === 'done', null, { timeout: 15000 })
  const llm884 = llm.length
  const turns884 = await page.getByTestId('home-ask-turn').count()
  await page.getByTestId('home-ask-input').fill('올려줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/ops\/clients\/cli_wooil/, { timeout: 15000 }).catch(() => undefined)
  const saved884 = await page.waitForFunction(() => { const r = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((x) => x.id === 'cli_wooil'); return !!r && Object.values(r.documents ?? {}).some((d) => d && d.received && /납세증명서_12월/.test(d.fileName ?? '')) }, null, { timeout: 20000 }).then(() => true).catch(() => false)
  check('D-884 서류 + "올려줘" → 그 업체(번호로 찾은 우일산업 — 서류의 이름은 다름) 서류함에 저장 · AI 부름 0 · 새 대화 줄 0', /cli_wooil/.test(page.url()) && saved884 && llm.length === llm884, { url: page.url(), saved884, calls: llm.length - llm884 })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  check('D-884 돌아오면 올려 둔 서류 칩은 비어 있고 대화 줄은 그대로', (await page.getByTestId('home-ask-doc').count()) === 0 && (await page.getByTestId('home-ask-turn').count()) === turns884)
  // 답을 본 뒤에 말로 — 앞서 올리고 아직 저장하지 않은 서류(답 아래 단추가 남은 것)를 "방금 올린 파일 서류함에 넣어줘"
  await page.getByTestId('home-ask-file').setInputFiles([txt('우일 지방세 납세증명서.txt', ['지방세 납세증명서', '상호 : 우일산업', '사업자등록번호 : 313-81-12508', '발급일 : 2026-12-02'])])
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-doc"]')?.getAttribute('data-status') === 'done', null, { timeout: 15000 })
  await ask(page, '이 서류 뭐야?')
  const llm884b = llm.length
  await page.getByTestId('home-ask-input').fill('방금 올린 파일 서류함에 넣어줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/ops\/clients\/cli_wooil/, { timeout: 15000 }).catch(() => undefined)
  const saved884b = await page.waitForFunction(() => { const r = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((x) => x.id === 'cli_wooil'); return !!r && Object.values(r.documents ?? {}).some((d) => d && d.received && /우일 지방세/.test(d.fileName ?? '')) }, null, { timeout: 20000 }).then(() => true).catch(() => false)
  check('D-884 답을 본 뒤 "방금 올린 파일 서류함에 넣어줘" → 답 아래 단추와 같은 길(그 업체 서류함 저장) · AI 부름 0', saved884b && llm.length === llm884b, { url: page.url(), saved884b, calls: llm.length - llm884b })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  check('D-884 돌아오면 그 줄은 [넘겼어요](두 번 넘기지 않게)', /서류함으로 넘겼어요/.test(await lastTurn(page).getByTestId('home-ask-docsave').innerText()))

  // AI 키가 없을 때 서류 → 규칙 정리에도 '이 서류에서 읽은 것'
  setEnv({ GEMINI_API_KEY: undefined })
  await page.getByTestId('home-ask-file').setInputFiles([BIZ_NEW])
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-doc"]')?.getAttribute('data-status') === 'done', null, { timeout: 15000 })
  await ask(page, '새봄식품 무엇을 먼저 제안할까?')
  const rt2 = await lastTurn(page).innerText()
  check("D-498 AI 없이도 — 규칙 정리 맨 위 '이 서류에서 읽은 것'(업태 · 개업일 등)", (await lastTurn(page).getAttribute('data-status')) === 'rule' && /이 서류에서 읽은 것/.test(rt2) && /(개업|설립|업태|업종)/.test(rt2), rt2.slice(0, 500))
  setEnv()

  // 화면 꾸미기로 숨김
  await openTools(page)
  await page.getByTestId('arrange-open').click()
  await page.getByTestId('arrange-list').waitFor()
  await page.locator('[data-arrange-row="ask"] [data-vis="off"]').click()
  await page.getByTestId('arrange-done').click()
  await page.waitForTimeout(300)
  check('화면 꾸미기 → 대화창 숨김', (await page.getByTestId('home-ask').count()) === 0)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  check('새로 고쳐도 숨김 그대로', (await page.getByTestId('home-ask').count()) === 0)
  await openTools(page)
  await page.getByTestId('arrange-open').click()
  await page.getByTestId('arrange-list').waitFor()
  await page.locator('[data-arrange-row="ask"] [data-vis="show"]').click()
  await page.getByTestId('arrange-done').click()
  await page.waitForTimeout(300)
  check('다시 보이기', (await page.getByTestId('home-ask').count()) === 1)

  // D-502 말한 업체 사정 → 상황 질문의 답 → [업체에 기록] 한 번 → 새로 열린 상황이 단추 맨 앞
  await ask(page, '한솔테크 대표님이 내년에 청년 2명 뽑는대, 가지급금도 좀 있대')
  const tcall = llm.at(-1)
  const tt = lastTurn(page)
  const talkKeys = await tt.getByTestId('home-ask-talk-item').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-key')}:${e.getAttribute('data-a')}`))
  check('D-502 이 말에서 알게 된 사정 — 청년 채용 계획 있음 · 가지급금 있음', talkKeys.includes('hireYouth:yes') && talkKeys.includes('loan:yes'), talkKeys)
  check('D-502 AI 에도 같은 사정(아직 기록 전)', tcall.user.includes('대화에서 알게 된 사정'), tcall.user.slice(0, 400))
  const firstTag = await tt.getByTestId('home-ask-plan').first().getByTestId('home-ask-plan-tag').innerText().catch(() => '')
  check('D-502 새로 맞게 된 상황이 단추 맨 앞(방금 말한 것)', firstTag.includes('방금 말한 것'), firstTag)
  const scnBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((c) => c.id === 'cli_hansol')?.decided?.['scn.hireYouth'] ?? null)
  check('D-502 누르기 전에는 업체에 안 적힘(최종 확인 한 번)', scnBefore === null, scnBefore)
  await shot(tt, 'pc-talk')
  await tt.getByTestId('home-ask-talk-save').click()
  await tt.locator('[data-testid="home-ask-talk"][data-saved="1"]').waitFor({ timeout: 8000 })
  const decided = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((c) => c.id === 'cli_hansol')?.decided ?? {})
  check('D-502 [한솔테크(주)에 기록] → 업체에 답이 남음(청년 채용 예 · 가지급금 예)', decided['scn.hireYouth']?.a === 'yes' && decided['scn.loan']?.a === 'yes', decided)
  // (D-783 '청년 2명 채용하면 얼마 받아?' 는 이제 설계서 한 장 — 금액 · 사람 수를 묻지 않는 가정 물음으로 본다)
  await ask(page, '한솔테크 청년 채용하면 뭐부터 챙겨야 해?')
  const tt2 = lastTurn(page)
  check('D-502 이미 기록한 사정 · 가정 질문은 다시 기록하자고 안 함', (await tt2.getByTestId('home-ask-talk').count()) === 0)

  // D-503 말한 숫자 → 회사 정보(출처 '상담 메모') — 작년 매출 · 직원 수
  await ask(page, '한솔테크 작년 매출 52억이고 직원 18명이래')
  const tn = lastTurn(page)
  const numKeys = await tn.getByTestId('home-ask-talk-num').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-key')}=${e.getAttribute('data-value')}`))
  check('D-503 이 말에서 읽은 숫자 — 매출 52억 · 직원 18명', numKeys.includes('revenue=5200000000') && numKeys.includes('employeeCount=18명'), numKeys)
  check('D-503 AI 에도 같은 숫자(말한 숫자)', llm.at(-1).user.includes('말한 숫자'), llm.at(-1).user.slice(0, 300))
  await shot(tn, 'pc-talk-num')
  await tn.getByTestId('home-ask-talk-save').click()
  await tn.locator('[data-testid="home-ask-talk"][data-saved="1"]').waitFor({ timeout: 8000 })
  const hs = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((c) => c.id === 'cli_hansol') ?? {})
  check('D-503 [기록] → 회사 정보: 매출 52억(2025 · 상담 메모) · 직원 18명', hs.factValues?.revenue === '5200000000' && hs.factMeta?.revenue?.source === 'meeting' && hs.factMeta?.revenue?.asOf === String(Number(new Date().getFullYear()) - 1) && hs.employeeCount === '18명', { v: hs.factValues?.revenue, m: hs.factMeta?.revenue, e: hs.employeeCount })
  await ask(page, '한솔테크 직원 18명이고 작년 매출 52억')
  check('D-503 같은 숫자를 다시 말하면 다시 기록하자고 안 함', (await lastTurn(page).getByTestId('home-ask-talk').count()) === 0)

  // D-504 말한 다음 약속 → 업체 다음 할 일(날짜 · 무엇) + 들은 말은 업무 일기 '상담 메모'
  await ask(page, '한솔테크 다음 주 화요일 오후 2시에 2차 미팅 하기로 했어')
  const tx = lastTurn(page)
  const nxDate = await tx.getByTestId('home-ask-talk-next').getAttribute('data-date').catch(() => null)
  const nxText = await tx.getByTestId('home-ask-talk-next').innerText().catch(() => '')
  const todayIso = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
  check('D-504 다음 약속 — 다음 주 화요일 · 2차 미팅 · 오후 2시', !!nxDate && nxDate > todayIso && new Date(`${nxDate}T00:00:00Z`).getUTCDay() === 2 && /2차 미팅 · 오후 2시/.test(nxText), { nxDate, nxText })
  await tx.getByTestId('home-ask-talk-save').click()
  await tx.locator('[data-testid="home-ask-talk"][data-saved="1"]').waitFor({ timeout: 8000 })
  await page.waitForTimeout(400)
  const hx = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((c) => c.id === 'cli_hansol') ?? {})
  check('D-504 [기록] → 한솔테크 다음 할 일 = 2차 미팅 · 오후 2시 · 그 날짜', hx.nextAction === '2차 미팅 · 오후 2시' && hx.nextActionDueDate === nxDate, { a: hx.nextAction, d: hx.nextActionDueDate })
  const memo = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((j) => j.entryType === 'note' && /^상담 메모 — 한솔테크 다음 주 화요일/.test(j.content)))
  check('D-504 들은 말은 업무 일기에 상담 메모(그 업체 · 할 일 아님)', !!memo && memo.clientId === 'cli_hansol' && !memo.dueDate, memo)

  // D-505 업체 상세 › 업무 일기에 적은 메모도 같은 카드 → [기록] 한 번
  await page.goto(BASE + '/ops/clients/cli_mirae?tab=journal', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await page.locator('textarea[aria-label="기록 내용"]').first().fill('대표님이 장애인 1명 채용할 계획이래, 직원 9명이고 모레 방문하기로 했어')
  await page.getByRole('button', { name: '기록', exact: true }).first().click()
  const jt = page.getByTestId('journal-talk')
  const jtShown = await jt.waitFor({ timeout: 8000 }).then(() => true).catch(() => false)
  const jtKeys = jtShown ? await jt.locator('[data-key]').evaluateAll((els) => els.map((e) => e.getAttribute('data-key'))) : []
  check('D-505 업무 일기 메모 → 카드(장애인 채용 · 직원 9명 · 다음 약속)', jtShown && jtKeys.includes('hireDisabled') && jtKeys.includes('employeeCount') && (await jt.getByTestId('home-ask-talk-next').count()) === 1, jtKeys)
  await shot(jt, 'pc-journal-talk')
  await jt.getByTestId('home-ask-talk-save').click()
  await page.locator('[data-testid="journal-talk"][data-saved="1"]').waitFor({ timeout: 8000 })
  await page.waitForTimeout(400)
  const mr = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((c) => c.id === 'cli_mirae') ?? {})
  check('D-505 [미래바이오랩에 기록] → 상황 답 · 직원 수 · 다음 할 일(방문)', mr.decided?.['scn.hireDisabled']?.a === 'yes' && mr.employeeCount === '9명' && mr.nextAction === '방문' && !!mr.nextActionDueDate, { d: mr.decided?.['scn.hireDisabled'], e: mr.employeeCount, n: mr.nextAction })

  // D-506 일정 기록(빠른 기록)에서 업체를 골라 적은 메모도 같은 카드 → [기록]
  await page.goto(BASE + '/journal', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await page.locator('textarea[aria-label="기록 내용"]').first().fill('대표님이 계약직 직원이 2명 있대, 다음 달 5일에 통화하기로 했어')
  await page.locator('select[aria-label="연결할 업체"]').first().selectOption('cli_wooil')
  await page.getByRole('button', { name: '기록', exact: true }).first().click()
  const ct = page.getByTestId('capture-talk')
  const ctShown = await ct.waitFor({ timeout: 8000 }).then(() => true).catch(() => false)
  check('D-506 일정 기록 메모(업체 고름) → 카드(계약직 · 다음 약속)', ctShown && (await ct.locator('[data-key="contract"]').count()) === 1 && (await ct.getByTestId('home-ask-talk-next').count()) === 1)
  await ct.getByTestId('home-ask-talk-save').click()
  await page.locator('[data-testid="capture-talk"][data-saved="1"]').waitFor({ timeout: 8000 })
  await page.waitForTimeout(300)
  const wr = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((c) => c.id === 'cli_wooil') ?? {})
  check('D-506 [우일산업에 기록] → 상황 답(계약직) · 다음 할 일(통화)', wr.decided?.['scn.contract']?.a === 'yes' && wr.nextAction === '통화' && /^\d{4}-\d{2}-05$/.test(wr.nextActionDueDate ?? ''), { d: wr.decided?.['scn.contract'], n: wr.nextAction, dd: wr.nextActionDueDate })
  await page.locator('textarea[aria-label="기록 내용"]').first().fill('통화했고 서류 보내 드렸어')
  await page.locator('select[aria-label="연결할 업체"]').first().selectOption('cli_wooil')
  await page.getByRole('button', { name: '기록', exact: true }).first().click()
  await page.waitForTimeout(600)
  check('D-506 읽을 것이 없는 메모는 카드 없음(메모만)', (await page.getByTestId('capture-talk').count()) === 0)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  // D-629 자동 모델 — 대화창도 물음은 가장 싼 모델 · 일을 시키면 좋은 모델. 답 아래 'AI 답 · 모델' 은 실제로 답한 모델
  {
    await page.getByTestId('home-ask-input').click()
    const chip = page.getByTestId('home-ask-model')
    const chipText = (await chip.innerText()).trim()
    await ask(page, '사업자등록증 들어가 있나?')
    const easy = llm.at(-1)
    const easySrc = await lastTurn(page).getByTestId('home-ask-source').innerText()
    check('D-629 대화창 [모델 · 자동] · 단순 질문("사업자등록증 들어가 있나?")은 가장 싼 모델 · 답 아래 "AI 답 · gemini-3.1-flash-lite"', chipText === '모델 · 자동' && (await chip.getAttribute('data-mode')) === 'auto' && easy.model === 'gemini-3.1-flash-lite' && /AI 답 · gemini-3\.1-flash-lite/.test(easySrc), `${chipText} / ${easy.model} / ${easySrc}`)
    await ask(page, '기획 시작해 줘 — 한솔테크 정책자금 제안')
    const work = llm.at(-1)
    const workSrc = await lastTurn(page).getByTestId('home-ask-source').innerText()
    check('D-629 대화창 "기획 시작해 줘 …" 는 좋은 모델(Gemini 3.8 Flash) · 답 아래 "AI 답 · gemini-3.8-flash" · 모델 단추는 그대로 자동', work.model === 'gemini-3.8-flash' && /AI 답 · gemini-3\.8-flash/.test(workSrc) && (await chip.innerText()).trim() === '모델 · 자동', `${work.model} / ${workSrc}`)
  }
  // D-734 [AI 비서에서 이어서] — 이 물음 · 답이 AI 비서 새 대화로(AI 다시 안 부름) · 그 업체에 묶임
  {
    await ask(page, '한솔테크 정책자금 서류 뭐 받아야 해?')
    const n0 = llm.length
    await lastTurn(page).getByTestId('home-ask-continue').click()
    await page.waitForURL(/\/assistant/)
    await page.getByTestId('as-me').first().waitFor({ timeout: 10000 }).catch(() => {})
    const me = await page.getByTestId('as-me').first().innerText().catch(() => '')
    const bot = await page.getByTestId('as-bot').first().innerText().catch(() => '')
    check("D-734 [AI 비서에서 이어서] → AI 비서 새 대화(내 말 · 답 그대로 · '오늘 화면 대화창에서 이어 왔어요') · 한솔테크에 묶임 · AI 다시 안 부름 · 주소 값 지움", me.includes('한솔테크 정책자금 서류 뭐 받아야 해?') && bot.includes('정책자금부터') && bot.includes('오늘 화면 대화창에서 이어 왔어요') && (await page.getByTestId('as-client').innerText()).includes('한솔테크') && llm.length === n0 && !page.url().includes('seed='), { me: me.slice(0, 80), bot: bot.slice(0, 160), url: page.url() })
    await shot(page, 'pc-continue-assistant')
  }
  check('1440: 오류 0', errors.length === 0, errors)
  await ctx.close()
}

/* ---------------- 390 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await wire(page)
  setEnv()
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  const ox = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('390: 대화창 보임 · 넘침 0', (await page.getByTestId('home-ask').count()) === 1 && (await ox()) <= 0, await ox())
  const ib = await page.getByTestId('home-ask-input').boundingBox()
  const sb = await page.getByTestId('home-ask-send').boundingBox()
  check('390: 빈 입력은 한 줄(안내 글이 칸을 키우지 않음) · 보내기 40px', ib && ib.height <= 48 && sb && sb.width >= 39.5 && sb.height >= 39.5, { ib, sb })
  check('390: D-692 누르기 전에는 질문 예시 줄 숨김(옆으로 잘리던 줄) · 칩은 DOM 에 그대로', (await page.getByTestId('home-ask-chip').count()) >= 1 && !(await page.getByTestId('home-ask-chip').first().isVisible()))
  await page.getByTestId('home-ask-input').click()
  await page.waitForTimeout(200)
  check('390: 질문 줄 누르기 높이 40px 이상', (await page.getByTestId('home-ask-chip').first().boundingBox()).height >= 39.5)
  // D-498 휴대폰에서도 서류 넣기 — 칩 · 넘침 0
  await page.getByTestId('home-ask-file').setInputFiles([{ name: '아주긴파일이름_사업자등록증_2026년_최신본_스캔.txt', mimeType: 'text/plain', buffer: Buffer.from('사업자등록증\n등록번호 : 214-86-12303\n상호 : 새봄식품\n개업연월일 : 2024 년 03 월 02 일', 'utf8') }])
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-doc"]')?.getAttribute('data-status') === 'done', null, { timeout: 15000 })
  check('390: 서류 칩(긴 파일 이름) · 넘침 0', (await ox()) <= 0 && (await page.getByTestId('home-ask-doc').boundingBox()).width <= 360, await ox())
  await shot(page.getByTestId('home-ask'), 'phone-doc-chip')
  await page.getByTestId('home-ask-doc').getByRole('button').click()
  await ask(page, '한솔테크 미팅 준비')
  check('390: 답 · 넘침 0', (await page.getByTestId('home-ask-answer').count()) === 1 && (await ox()) <= 0, await ox())
  await shot(page, 'phone-ai-answer')
  // D-502 · D-503 휴대폰 — 말한 사정 · 숫자 카드 · 상황 단추 넘침 0 · [기록] 단추 누르기 높이
  await ask(page, '한솔테크 작년 매출 52억이고 직원 18명이래, 청년 2명 더 뽑는대, 다음 주 금요일 오후 3시에 방문하기로 했어')
  const pt = lastTurn(page)
  const ptCard = pt.getByTestId('home-ask-talk')
  check('390: 말한 사정 · 숫자 · 다음 약속 카드(사정 1 · 숫자 2 · 약속 1) · 넘침 0', (await ptCard.count()) === 1 && (await pt.getByTestId('home-ask-talk-item').count()) === 1 && (await pt.getByTestId('home-ask-talk-num').count()) === 2 && (await pt.getByTestId('home-ask-talk-next').count()) === 1 && (await ox()) <= 0, await ox())
  check('390: [기록] 단추 누르기 높이 40px 이상', (await pt.getByTestId('home-ask-talk-save').boundingBox()).height >= 39.5)
  await ptCard.scrollIntoViewIfNeeded()
  await shot(ptCard, 'phone-talk')
  // D-621 휴대폰 — AI 답 위 '이 업체 판정' 줄 · 넘침 0 · [모듈 열기] 누르기 높이
  await ask(page, '한솔테크 정책자금 받을 수 있어?')
  const pp = lastTurn(page)
  await pp.getByTestId('ask-verdict-pin').waitFor({ timeout: 10000 }).catch(() => {})
  await pp.getByTestId('ask-verdict-pin').scrollIntoViewIfNeeded().catch(() => {})
  const openBox = await pp.getByTestId('ask-verdict-open').first().boundingBox().catch(() => null)
  check('390: D-621 AI 답 위 이 업체 판정 줄(정책자금) · 넘침 0 · [열기] 40px 이상', (await pp.getByTestId('ask-verdict-pin').count()) === 1 && (await pp.getByTestId('ask-verdict-row').first().getAttribute('data-key')) === 'policy-funding' && (await ox()) <= 0 && !!openBox && openBox.height >= 39.5, { ox: await ox(), openBox })
  await shot(pp, 'phone-verdict-pin')
  // D-730 기억은 어디서나 — "기억해 줘: …" → 답 아래 '기억했어요 — AI 비서 기억 창고' · 기억 창고(모듈 기록)에 그 업체로 → 다음 물음에 '내 기억' 칸
  await ask(page, '기억해 줘: 한솔테크는 세금계산서를 월말에 받음')
  const rm = lastTurn(page)
  await rm.getByTestId('home-ask-remembered').waitFor({ timeout: 8000 }).catch(() => {})
  const memRaw = await page.evaluate(() => localStorage.getItem('axmvp.module.assistant.memory') ?? '')
  check("390: D-730 '기억해 줘: …' → 답 아래 '기억했어요 — AI 비서 기억 창고' · 기억 창고에 한솔테크로 · 넘침 0", (await rm.getByTestId('home-ask-remembered').count()) === 1 && memRaw.includes('세금계산서를 월말에 받음') && memRaw.includes('cli_hansol') && (await ox()) <= 0, memRaw.slice(0, 200))
  await shot(rm, 'phone-remembered')
  await ask(page, '한솔테크 세금계산서 언제 받아?')
  const sentMem = llm.filter((x) => x.sys.includes('(home.chat')).at(-1)?.user ?? ''
  check("390: D-730 다음 물음에 '내 기억(AI 비서 기억 창고 …)' 칸 — 방금 넣은 기억", sentMem.includes('[자료 · 내 기억(AI 비서 기억 창고') && sentMem.includes('세금계산서를 월말에 받음'), sentMem.slice(0, 400))
  // D-888 AI 가 '서류함에 넣었습니다' 라고 답하면 — 답 아래 '실제로는 바뀌지 않았어요'(AI 비서와 같은 판정) · 지시문에도 한 줄 · 평소 답에는 없음
  const claimBefore = await page.getByTestId('home-ask-claim').count()
  await ask(page, '클레임시험 이야기 하나 해 줘')
  const cl = lastTurn(page)
  await cl.getByTestId('home-ask-claim').waitFor({ timeout: 8000 }).catch(() => {})
  const clTxt = await cl.getByTestId('home-ask-claim').innerText().catch(() => '')
  const clOver = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check("390: D-888 AI 가 '서류함에 넣었습니다' 라고 답하면 답 아래 '실제로는 바뀌지 않았어요'(평소 답에는 0) · 지시문에 '직접 바꾸지 못한다' · 넘침 0", claimBefore === 0 && clTxt.includes('실제로는 바뀌지 않았어요') && (llm.filter((x) => x.sys.includes('(home.chat')).at(-1)?.sys ?? '').includes('직접 바꾸지 못한다') && clOver <= 1, { claimBefore, clTxt, clOver })
  await shot(cl, 'phone-claim')
  // D-899 오늘 대화창에도 — AI 가 알아들은 '시킬 말' 을 규칙이 읽어: 읽기만 하는 한 장은 그 자리에서 · 쓰는 일은 [바로 하기] 한 번 · 못 읽는 말은 버림
  const runsBefore = await page.getByTestId('home-ask-run').count()
  await ask(page, '시킬말읽기 뭐였더라 그거 있잖아 좀 찾아봐')
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="home-ask-run"]').length > n, runsBefore, { timeout: 10000 }).catch(() => {})
  await page.waitForTimeout(500)
  const d1 = lastTurn(page)
  const d1auto = await d1.getByTestId('home-ask-do-auto').innerText().catch(() => '')
  const d1run = (await page.getByTestId('home-ask-run').last().innerText().catch(() => '')) ?? ''
  const d1items = (await d1.innerText().catch(() => '')) ?? ''
  check("390: D-899 AI 가 알아들은 말 '한솔테크 전화번호 뭐야' → 그 자리에서 업체 한 줄(전화) · '이렇게 알아들었어요' · [바로 하기] 0 · 답 항목에는 '근거 한 줄' 만", d1auto.includes('한솔테크 전화번호 뭐야') && d1run.includes('010-2345-6789') && (await d1.getByTestId('home-ask-do').count()) === 0 && d1items.includes('근거 한 줄') && (d1items.match(/한솔테크 전화번호 뭐야/g) ?? []).length === 1, { d1auto, d1run: d1run.slice(0, 120), items: d1items.slice(0, 200) })
  await shot(page.getByTestId('home-ask'), 'phone-do-auto')
  const jBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)
  await ask(page, '시킬말쓰기 아까 말한 그거 알아서 좀 해놔')
  const d2 = lastTurn(page)
  await d2.getByTestId('home-ask-do').waitFor({ timeout: 8000 }).catch(() => {})
  const d2txt = await d2.getByTestId('home-ask-do').innerText().catch(() => '')
  const jMid = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)
  const d2over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('390: D-899 쓰는 일은 [바로 하기 — 내일 3시 한솔테크 미팅 일정에 넣어 줘] 한 번(따옴표 · 마침표 뗌) · 아직 아무것도 안 넣음 · 넘침 0', d2txt.includes('바로 하기') && d2txt.includes('내일 3시 한솔테크 미팅 일정에 넣어 줘') && !d2txt.includes('“') && jMid === jBefore && d2over <= 1, { d2txt, jBefore, jMid, d2over })
  await shot(d2, 'phone-do-button')
  const llmBefore = llm.length
  await d2.getByTestId('home-ask-do').click()
  await page.getByTestId('home-ask-cmd').waitFor({ timeout: 8000 }).catch(() => {})
  const d3 = (await page.getByTestId('home-ask-cmd').innerText().catch(() => '')) ?? ''
  check('390: D-899 [바로 하기] → 길잡이가 받아 넣을 할 일 판(한솔테크 미팅) · AI 부름 0', d3.includes('한솔테크 미팅') && llm.length === llmBefore, { d3: d3.slice(0, 160), calls: llm.length - llmBefore })
  await ask(page, '시킬말엉뚱 개업 축하로는 뭐가 무난할까')
  const d4 = lastTurn(page)
  check('390: D-899 길잡이가 못 읽는 시킬 말은 버림 — [바로 하기] 0 · 알아들었어요 줄 0 · 답 글은 그대로', (await d4.getByTestId('home-ask-do').count()) === 0 && (await d4.getByTestId('home-ask-do-auto').count()) === 0 && ((await d4.innerText()) ?? '').includes('화환이나 난'))
  // D-902 여러 걸음 이어 하기 — AI 비서(D-901)와 같은 차례: 앞쪽 읽기는 그 자리에서 한 장 · 쓰는 일부터는 [바로 하기 1 · 2] 한 번씩(누른 걸음은 사라진다)
  const mRuns = await page.getByTestId('home-ask-run').count()
  const mJ0 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)
  const mLlm = llm.length
  await ask(page, '시킬말여럿 아까 말한 것들 순서대로 알아서 좀 해놔')
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="home-ask-run"]').length > n, mRuns, { timeout: 10000 }).catch(() => {})
  const m1 = lastTurn(page)
  await m1.getByTestId('home-ask-do').first().waitFor({ timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(400)
  const m1auto = await m1.getByTestId('home-ask-do-auto').innerText().catch(() => '')
  const m1btns = await m1.getByTestId('home-ask-do').allInnerTexts()
  const m1run = (await page.getByTestId('home-ask-run').last().innerText().catch(() => '')) ?? ''
  const mJ1 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)
  const m1over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check("390: D-902 세 걸음 — 첫 읽기(전화번호)는 그 자리에서 한 장 · [바로 하기 1 — 일정 넣기] · [바로 하기 2 — 내일 일정](쓴 뒤에 볼 읽기도 단추) · 아직 아무것도 안 넣음 · AI 부름 1 · 넘침 0", m1auto.includes('한솔테크 전화번호 뭐야') && m1auto.includes('차례대로') && m1run.includes('010-2345-6789') && m1btns.length === 2 && /바로 하기 1 — 내일 3시 한솔테크 미팅 일정에 넣어 줘/.test(m1btns[0]) && /바로 하기 2 — 내일 일정 뭐 있어/.test(m1btns[1]) && mJ1 === mJ0 && llm.length === mLlm + 1 && m1over <= 1, { m1auto, m1btns, m1run: m1run.slice(0, 80), calls: llm.length - mLlm, m1over })
  await shot(page.getByTestId('home-ask'), 'phone-do-steps')
  await m1.getByTestId('home-ask-do').first().click()
  await page.getByTestId('home-ask-cmd').waitFor({ timeout: 8000 }).catch(() => {})
  if (await page.getByTestId('home-ask-cmd-save').count()) await page.getByTestId('home-ask-cmd-save').click()
  await page.waitForFunction((n) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length > n, mJ0, { timeout: 8000 }).catch(() => {})
  const mJ2 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]'))
  const m2btns = await lastTurn(page).getByTestId('home-ask-do').allInnerTexts()
  check('390: D-902 [바로 하기 1] → 할 일 한 줄(한솔테크 미팅) · 누른 걸음은 사라지고 [바로 하기 2] 만 남음 · AI 부름 0', mJ2.length === mJ0 + 1 && mJ2.some((e) => String(e.content ?? '').includes('한솔테크 미팅')) && m2btns.length === 1 && /바로 하기 2 — 내일 일정 뭐 있어/.test(m2btns[0]) && llm.length === mLlm + 1, { added: mJ2.length - mJ0, m2btns, calls: llm.length - mLlm })
  const mRuns2 = await page.getByTestId('home-ask-run').count()
  const m2before = (await page.getByTestId('home-ask-run').allInnerTexts()).join('|')
  await lastTurn(page).getByTestId('home-ask-do').first().click()
  await page.waitForFunction((b) => [...document.querySelectorAll('[data-testid="home-ask-run"]')].map((x) => x.textContent).join('|') !== b && [...document.querySelectorAll('[data-testid="home-ask-run"]')].some((x) => (x.textContent ?? '').includes('내일')), m2before, { timeout: 10000 }).catch(() => {})
  await page.waitForTimeout(500)
  const m3run = (await page.getByTestId('home-ask-run').last().innerText().catch(() => '')) ?? ''
  check('390: D-902 [바로 하기 2] → 내일 일정 한 장에 방금 넣은 한솔테크 미팅 · 남은 단추 0 · AI 부름 0', m3run.includes('한솔테크 미팅') && (await lastTurn(page).getByTestId('home-ask-do').count()) === 0 && llm.length === mLlm + 1, { m3: m3run.slice(0, 200), runs: (await page.getByTestId('home-ask-run').count()) - mRuns2, calls: llm.length - mLlm })
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  await page.waitForTimeout(600)
  check('390: D-902 새로 고쳐도 누른 걸음의 단추는 다시 나오지 않고 · 읽기만 하는 걸음도 다시 실행되지 않음(AI 부름 0)', (await page.getByTestId('home-ask-do').count()) === 0 && llm.length === mLlm + 1, { left: await page.getByTestId('home-ask-do').count(), calls: llm.length - mLlm })
  check('390: 오류 0', errors.length === 0, errors)
  await ctx.close()
}

await browser.close()
console.log(`\nqa:homeask: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
