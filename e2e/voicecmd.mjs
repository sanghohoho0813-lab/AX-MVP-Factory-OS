/**
 * qa:voicecmd — D-761 말 한 마디로 일 시키기(명령 길잡이) · D-762 작업판(여러 일 동시에 · 돌아가는 일은 어디서나).
 *
 * 받아 적기는 가짜(window.webkitSpeechRecognition 흉내) · /api/ai-assist 는 진짜 서버 함수(api/ai-assist.js) + 가짜 Gemini.
 *
 *  390   오늘 대화창: 마이크 → "대표님 월급 팔백 정도인데 세금은 이십 퍼센트 안으로 맞춰 줘"(한글 숫자) → ✓ → 보내기
 *        → '도우미' 결과 한 장(추천 월급 7,467,000원 · 절세 설계 링크) · AI 부름 0
 *        → [절세 설계에서 보기] → 절세 설계가 그 목표로 열림('알아들은 것' 줄)
 *        → "오늘 콘텐츠 3개 뽑아 줘 제일 잘 터지는 걸로" → 초안 3개(제목 · 본문 · 복사) · 자료 한 줄
 *        → "오늘 일정 뭐 있어" → 일정 한 장(할 일 · 업체 약속) · 넘침 0 · 단추 40px
 *  1440  AI 비서: 마이크 → 급여 말 → 결과 한 장(as-cmd) → 그 숫자로 AI 설명(보낸 자료에 '모듈 계산 결과' · 7,467,000)
 *        → 동시에 두 일: 대화 1 '콘텐츠 3개'(느린 AI) 쓰는 중에 [새 대화] → 대화 2 '직원 월급 300' 도 보냄 → 작업판 '작업 2개 하는 중'
 *        → 오늘 화면으로 가도 작업판이 그대로(돌아가는 중) → 끝나면 '끝난 작업' → 목록 [보기] → 그 대화(답 있음)
 *        → '오늘 일정 뭐 있어' 는 AI 0(기록 그대로) · '일정 열어 줘' → 일정 화면
 *        → 찾기(Ctrl K): '오늘 콘텐츠 3개 뽑아 줘' → 맨 위 '바로 하기' → Enter → AI 비서에서 결과 · 찾기 마이크 → '급여 계산기 열어 줘' ✓ → 계산기
 *        → 오른쪽 AI 도우미 '급여 계산기 열어 줘' → 계산기 · 모듈 대화창 '오늘 콘텐츠 3개 뽑아 줘' → AI 비서로 넘어가 결과
 *
 *   node e2e/voicecmd.mjs http://localhost:4390 [사진 폴더]
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { seedScript } from './seed.mjs'
import { openChat, openTools } from './pageTools.mjs'

const fromRoot = (p) => import(pathToFileURL(path.resolve(p)).href)
const { default: handler, __resetAiAssistState } = await fromRoot('api/ai-assist.js')

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true })
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c || d === undefined ? '' : ' ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 500)}`)
}
const shot = async (loc, name) => {
  if (SHOTS) await loc.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}

/* 가짜 받아 적기 — voicetodo 와 같은 흉내(8초 조용하면 스스로 끝 · stop 은 듣던 말을 굳힘) */
const FAKE_SPEECH = `
  window.__sr = { starts: 0, current: null }
  class FakeSR {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.onresult = null; this.onend = null; this.onerror = null; this.onspeechstart = null; this._r = []; this._on = false }
    start() { if (this._on) throw new Error('InvalidStateError'); this._on = true; window.__sr.starts++; window.__sr.current = this; this._quiet() }
    _quiet() { clearTimeout(this._t); this._t = setTimeout(() => { if (!this._on) return; this.onerror && this.onerror({ error: 'no-speech' }); this._end() }, 8000) }
    _end() { if (!this._on) return; this._on = false; clearTimeout(this._t); setTimeout(() => this.onend && this.onend(), 0) }
    _emit() { const results = this._r.map((r) => Object.assign([{ transcript: r.t }], { isFinal: r.f })); this.onresult && this.onresult({ results, resultIndex: 0 }) }
    stop() { const last = this._r[this._r.length - 1]; if (last && !last.f) { last.f = true; this._emit() } this._end() }
    abort() { this._on = false; clearTimeout(this._t); setTimeout(() => this.onend && this.onend(), 0) }
    say(t, f) { this.onspeechstart && this.onspeechstart(); const last = this._r[this._r.length - 1]; if (last && !last.f) { last.t = t; last.f = f } else this._r.push({ t, f }); this._emit(); this._quiet() }
  }
  window.webkitSpeechRecognition = FakeSR
  window.SpeechRecognition = FakeSR
  window.__say = (t, f = true) => window.__sr.current && window.__sr.current._on && window.__sr.current.say(t, f)
`

/* ---------------- 서버 함수 + 가짜 Gemini ---------------- */
const OWNER = 'Bearer owner-e2e-token-aaaaaaaaaaaa'
function setEnv() {
  for (const k of Object.keys(process.env)) if (/^(AI_|OPENAI_|SUPABASE_|GEMINI_|GOOGLE_API|ANTHROPIC_API|CLAUDE_API)/.test(k)) delete process.env[k]
  Object.assign(process.env, { SUPABASE_URL: 'https://qa.supabase.test', SUPABASE_ANON_KEY: 'qa-anon', GEMINI_API_KEY: 'gem-e2e-voicecmd', AI_ASSIST_RATE_PER_MIN: '200', AI_ASSIST_RATE_PER_HOUR: '900' })
  __resetAiAssistState()
}
const llm = []
let slow = 0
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
    llm.push({ sys, user })
    const asked = user.split('[대표가 더 묻는 것]').at(-1) ?? ''
    if (slow && sys.includes('(assistant.chat')) await new Promise((r) => setTimeout(r, slow))
    const headline = /콘텐츠/.test(asked) ? '1위 주제부터 올리세요 — 첫 문장을 짧게 바꾸면 더 잘 읽혀요.' : /월급|급여/.test(asked) ? '모듈 계산대로 추천 월급이면 세금이 목표 안으로 들어와요.' : '네, 확인했어요.'
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ headline, items: [], next: [] }) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 80 } }), { status: 200 })
  }
  if (/\/models(\?|$)/.test(url)) return new Response(JSON.stringify({ models: [], data: [] }), { status: 200 })
  return realFetch(input, init)
}
async function wireAi(page) {
  await page.route('**/api/ai-assist**', async (route) => {
    const req = route.request()
    const u = new URL(req.url())
    const res = { statusCode: 200, headers: {}, raw: '', setHeader(k, v) { this.headers[k] = v }, end(b) { this.raw = b ?? '' } }
    await handler({ method: req.method(), url: u.pathname + u.search, headers: { authorization: OWNER }, body: req.postData() ?? undefined }, res)
    try {
      await route.fulfill({ status: res.statusCode, headers: { 'content-type': 'application/json' }, body: res.raw })
    } catch {
      /* 이미 끊긴 요청 */
    }
  })
}
const chatCalls = () => llm.filter((x) => x.sys.includes('(assistant.chat'))
const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
setEnv()

/* ================= 390 오늘 대화창 ================= */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  let homeAi = 0
  // 이 칸은 규칙(모듈) 결과만 본다 — AI 로 가면 세어 둔다
  await page.route('**/api/ai-assist**', (r) => {
    homeAi++
    return r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"off"}' })
  })
  await page.addInitScript(FAKE_SPEECH)
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask')) localStorage.removeItem(k)
  })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  const input = page.getByTestId('home-ask-input')
  const mic = page.getByTestId('home-ask-mic')
  const lastRun = () => page.getByTestId('home-ask-run').last()

  await mic.click()
  await page.getByTestId('home-ask-listening').waitFor({ timeout: 3000 })
  await page.evaluate(() => window.__say('대표님 월급 팔백 정도인데 세금은 이십 퍼센트 안으로 맞춰 줘', true))
  await page.waitForTimeout(150)
  await mic.click()
  await page.waitForTimeout(150)
  check('V1 말한 그대로 칸에(한글 숫자 그대로 받아 적음)', (await input.inputValue()).includes('팔백'), await input.inputValue())
  await page.getByTestId('home-ask-send').click()
  await lastRun().getByTestId('cmd-result').waitFor({ timeout: 8000 })
  const card = lastRun().getByTestId('cmd-result')
  const rows = await card.getByTestId('cmd-row').allInnerTexts()
  const cardTitle = await card.getByTestId('cmd-title').innerText()
  check("V2 급여 → '도우미' 결과 한 장 — 추천 월급 7,467,000원 · 실효 20.0% · 지금(20.5%)은 목표 넘음", rows.some((r) => r.includes('7,467,000')) && rows.join(' ').includes('20.0%') && `${cardTitle} ${rows.join(' ')}`.includes('20.5%') && (await card.getAttribute('data-ok')) === '1', { cardTitle, rows })
  check('V3 AI 부르지 않음 · 대화 줄 0(모듈이 바로 답)', homeAi === 0 && (await page.getByTestId('home-ask-turn').count()) === 0, { homeAi })
  check('V4 결과 한 장 넘침 0 · 링크 단추 40px', (await overflowX(page)) <= 0 && ((await card.getByTestId('cmd-link').first().boundingBox())?.height ?? 0) >= 39.5)
  await shot(card, 'home-salary-390')
  const planLink = card.locator('[data-testid="cmd-link"][data-path^="/tools/tax?m=plan"]')
  check('V5 [절세 설계] 링크 = 말한 목표 그대로(goal=)', (await planLink.count()) === 1 && decodeURIComponent((await planLink.getAttribute('data-path')) ?? '').includes('20'), await planLink.getAttribute('data-path'))
  await planLink.click()
  await page.waitForURL(/\/tools\/tax/, { timeout: 8000 })
  await page.getByTestId('plan-heard').waitFor({ timeout: 8000 }).catch(() => {})
  const heard = await page.getByTestId('plan-heard').innerText().catch(() => '')
  check("V6 절세 설계가 그 목표로 열림('알아들은 것' 줄) · 주소에서 goal 지움", heard.length > 0 && !page.url().includes('goal='), { heard, url: page.url() })

  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  await input.fill('오늘 콘텐츠 3개 뽑아 줘 제일 잘 터지는 걸로')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => {
    const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
    return runs.length && runs[runs.length - 1].querySelector('[data-testid="cmd-result"]')
  }, null, { timeout: 15000 })
  const cc = lastRun().getByTestId('cmd-result')
  const titles = await cc.getByTestId('cmd-text').allInnerTexts()
  check('V7 "콘텐츠 3개 · 잘 터지는" → 초안 3개(1 · 2 · 3)', titles.length === 3 && /^1\./.test(titles[0].trim()) && /^3\./.test(titles[2].trim()), titles.map((t) => t.slice(0, 40)))
  await cc.getByTestId('cmd-text').first().click()
  const body = await cc.getByTestId('cmd-text-body').first().innerText().catch(() => '')
  check('V8 펼치면 본문(제목 후보 · 첫 문장 · 릴스 대본) · [복사]', body.length > 40 && (await cc.getByTestId('cmd-text-copy').count()) >= 1, body.slice(0, 120))
  check('V9 어떤 자료로 골랐는지 한 줄(견본이면 견본이라고)', ((await cc.getByTestId('cmd-notes').innerText().catch(() => '')) || '').length > 5)
  check('V10 390 넘침 0', (await overflowX(page)) <= 0, await overflowX(page))
  await shot(cc, 'home-content-390')

  const runsBefore = await page.getByTestId('home-ask-run').count()
  await input.fill('오늘 일정 뭐 있어')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction((n) => {
    const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
    return runs.length > n && runs[runs.length - 1].querySelector('[data-testid="cmd-result"]')
  }, runsBefore, { timeout: 8000 })
  const sc = lastRun().getByTestId('cmd-result')
  check("V11 '오늘 일정 뭐 있어' → 일정 한 장(제목에 '오늘') · [일정에서 보기]", (await sc.getAttribute('data-kind')) === 'schedule' && (await sc.getByTestId('cmd-title').innerText()).includes('오늘') && (await sc.locator('[data-testid="cmd-link"][data-path="/ops/calendar"]').count()) === 1, await sc.getByTestId('cmd-title').innerText())
  check('V12 보고 있는 동안 끝난 일은 작업판에 남지 않음', (await page.getByTestId('job-pill').count()) === 0)
  check('V13 AI 는 끝까지 0 · JS 오류 0', homeAi === 0 && errors.length === 0, { homeAi, errors })
  await ctx.close()
}

/* ================= 1440 AI 비서 · 작업판 · 찾기 · 오른쪽 판 · 모듈 대화창 ================= */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await wireAi(page)
  await page.addInitScript(FAKE_SPEECH)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.includes('assistant') || k === 'axmvp.ai.choice.v1') localStorage.removeItem(k)
  })
  await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  const waitIdle = (n) => page.waitForFunction((k) => document.querySelectorAll('[data-testid="as-bot"], [data-testid="as-bot-error"]').length >= k && !document.querySelector('[data-testid="as-busy"]'), n, { timeout: 20000 })

  // A. 마이크 → 급여 → 결과 한 장 → AI 설명
  await page.getByTestId('as-mic').click()
  await page.getByTestId('as-listening').waitFor({ timeout: 3000 })
  await page.evaluate(() => window.__say('대표 월급 800 정도인데 세금은 20% 안으로 맞춰 줘', true))
  await page.waitForTimeout(150)
  await page.getByTestId('as-mic').click()
  await page.waitForTimeout(150)
  const before = chatCalls().length
  await page.getByTestId('as-send').click()
  await page.getByTestId('as-cmd').first().waitFor({ timeout: 8000 })
  const cmdRows = await page.getByTestId('as-cmd').first().getByTestId('cmd-row').allInnerTexts()
  check("A1 AI 비서 — 말한 급여 → 모듈 결과 한 장(추천 7,467,000원 · '도우미')", cmdRows.some((r) => r.includes('7,467,000')), cmdRows)
  await waitIdle(1)
  await page.waitForTimeout(300)
  const sent = chatCalls().at(-1)?.user ?? ''
  check("A2 그 결과로 AI 가 설명 — 보낸 자료에 '모듈 계산 결과' · 숫자 그대로", chatCalls().length === before + 1 && sent.includes('모듈 계산 결과') && sent.includes('7,467,000'), sent.slice(0, 300))
  check('A3 결과 한 장 다음에 AI 답(같은 대화 · 순서대로)', (await page.getByTestId('as-bot').count()) >= 1 && (await page.getByTestId('as-bot').last().innerText()).includes('추천 월급') && (await page.evaluate(() => { const c = document.querySelector('[data-testid="as-cmd"]'); const b = document.querySelector('[data-testid="as-bot"]'); return !!c && !!b && !!(c.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) })))
  await shot(page, 'assistant-salary-1440')

  // B. 동시에 두 일 — 작업판
  slow = 2500
  await page.getByTestId('as-input').fill('오늘 콘텐츠 3개 뽑아 줘 제일 잘 터지는 걸로')
  await page.getByTestId('as-send').click()
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="as-cmd"]').length >= 2, null, { timeout: 15000 })
  await page.getByTestId('as-new').click()
  await page.waitForTimeout(200)
  await page.getByTestId('as-input').fill('직원 월급 300이면 실수령 얼마야')
  await page.getByTestId('as-send').click()
  await page.getByTestId('job-pill').waitFor({ timeout: 5000 })
  await page.waitForFunction(() => Number(document.querySelector('[data-testid="job-pill"]')?.getAttribute('data-running') ?? 0) >= 2, null, { timeout: 5000 }).catch(() => {})
  const running = Number(await page.getByTestId('job-pill').getAttribute('data-running'))
  const pillText = await page.getByTestId('job-pill').innerText()
  check("B1 앞 일이 도는 중에 다른 대화에서 또 시킴 → 작업판 '작업 2개 하는 중 · n초'", running >= 2 && /작업 2개 하는 중 · \d+초/.test(pillText), { running, pillText })
  const noCover = async () => {
    const pb = await page.getByTestId('job-pill').boundingBox()
    const fb = await page.locator('form').filter({ has: page.getByTestId('as-input') }).boundingBox()
    return !!pb && !!fb && pb.y + pb.height <= fb.y + 1
  }
  check('B1b 작업판이 AI 비서 질문칸(모델 · 파일 단추)을 가리지 않음', await noCover())
  await page.getByTestId('job-pill').click()
  const rowsSrc = await page.getByTestId('job-row').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-source')}:${e.getAttribute('data-state')}`))
  check('B2 작업판 목록 — AI 비서 일 둘 · 돌아가는 중 · [멈추기]', rowsSrc.filter((x) => x === 'assistant:running').length >= 2 && (await page.getByTestId('job-stop').count()) >= 2, rowsSrc)
  await shot(page, 'jobs-two-1440')
  await page.keyboard.press('Escape')
  // 다른 화면으로 가도 작업판은 그대로
  await page.locator('a[href="/"]').first().click()
  await page.waitForURL(BASE + '/', { timeout: 5000 }).catch(() => {})
  const stillRunning = Number((await page.getByTestId('job-pill').getAttribute('data-running').catch(() => '0')) ?? 0)
  check('B3 오늘 화면으로 가도 작업판이 보임(돌아가는 중)', stillRunning >= 1, stillRunning)
  await shot(page, 'jobs-away-1440')
  await page.waitForFunction(() => document.querySelector('[data-testid="job-pill"]')?.getAttribute('data-running') === '0', null, { timeout: 20000 })
  slow = 0
  const doneText = await page.getByTestId('job-pill').innerText()
  check("B4 다 끝나면 '끝난 작업 n개'(보고 있지 않던 일은 남김)", /끝난 작업 \d+개/.test(doneText), doneText)
  await page.getByTestId('job-pill').click()
  const doneRows = await page.getByTestId('job-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-state')))
  check('B5 목록 — 끝남 · [보기] · [닫기]', doneRows.length >= 2 && doneRows.every((s) => s === 'done') && (await page.getByTestId('job-view').count()) >= 2, doneRows)
  await page.getByTestId('job-view').last().click()
  await page.waitForURL(/\/assistant/, { timeout: 5000 })
  await page.waitForTimeout(500)
  check('B6 [보기] → 그 대화로(결과 한 장 · AI 답 있음)', (await page.getByTestId('as-cmd').count()) >= 1 && (await page.getByTestId('as-bot').count()) >= 1)

  // C. 일정 묻기는 AI 0 · 화면 이름 열기
  const c0 = chatCalls().length
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-input').fill('오늘 일정 뭐 있어')
  await page.getByTestId('as-send').click()
  await page.locator('[data-testid="as-cmd"][data-kind="schedule"]').waitFor({ timeout: 8000 })
  await page.waitForTimeout(400)
  check("C1 '오늘 일정 뭐 있어' → 기록 그대로 한 장 · AI 부르지 않음", chatCalls().length === c0)
  await page.getByTestId('as-input').fill('일정 열어 줘')
  await page.getByTestId('as-send').click()
  await page.waitForURL(/\/ops\/calendar/, { timeout: 8000 }).catch(() => {})
  check("C2 '일정 열어 줘' → 일정 화면(AI 0)", /\/ops\/calendar/.test(page.url()) && chatCalls().length === c0, page.url())

  // D. 찾기(Ctrl K) — 맨 위 '바로 하기' · 마이크
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.keyboard.press('Control+k')
  await page.getByTestId('search-input').waitFor({ timeout: 5000 })
  await page.getByTestId('search-input').fill('오늘 콘텐츠 3개 뽑아 줘')
  await page.waitForTimeout(300)
  const firstGroup = (await page.getByTestId('search-group').first().innerText()).trim()
  check("D1 찾기에 시킬 일을 쓰면 맨 위 '바로 하기'", firstGroup === '바로 하기', firstGroup)
  await shot(page, 'search-do-1440')
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/assistant/, { timeout: 5000 })
  await page.locator('[data-testid="as-cmd"][data-kind="content"]').waitFor({ timeout: 15000 }).catch(() => {})
  check('D2 Enter → AI 비서에서 바로 콘텐츠 초안(결과 한 장)', (await page.locator('[data-testid="as-cmd"][data-kind="content"]').count()) === 1)
  await waitIdle(1).catch(() => {})
  await page.keyboard.press('Control+k')
  await page.getByTestId('search-mic').click()
  await page.getByTestId('search-listening').waitFor({ timeout: 3000 })
  await page.evaluate(() => window.__say('급여 계산기 열어 줘', true))
  await page.waitForTimeout(150)
  await page.getByTestId('search-mic').click()
  await page.waitForURL(/\/tools\/tax\?m=calc&c=t2/, { timeout: 8000 }).catch(() => {})
  check("D3 찾기 마이크 '급여 계산기 열어 줘' → ✓ 한 번으로 그 계산기", /\/tools\/tax\?m=calc&c=t2/.test(page.url()), page.url())

  // E. 오른쪽 AI 도우미 · 모듈 대화창도 같은 길
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  await openTools(page)
  await page.getByTestId('ai-assist-open').first().click()
  await page.getByTestId('ai-assist-ask').waitFor({ timeout: 5000 })
  check('E1 오른쪽 AI 도우미에 마이크', (await page.getByTestId('ai-assist-mic').count()) === 1)
  await page.getByTestId('ai-assist-ask').fill('급여 계산기 열어 줘')
  await page.getByTestId('ai-assist-ask-send').click()
  await page.waitForURL(/\/tools\/tax\?m=calc&c=t2/, { timeout: 8000 }).catch(() => {})
  check("E2 오른쪽 AI 도우미 '급여 계산기 열어 줘' → 계산기(AI 0)", /\/tools\/tax\?m=calc&c=t2/.test(page.url()), page.url())
  await page.goto(BASE + '/tools/policy-funding', { waitUntil: 'networkidle' })
  await openChat(page)
  check('E3 모듈 대화창에 마이크', (await page.getByTestId('chat-mic').count()) === 1)
  await page.getByTestId('chat-input').fill('오늘 콘텐츠 3개 뽑아 줘')
  await page.getByTestId('chat-send').click()
  await page.waitForURL(/\/assistant/, { timeout: 8000 }).catch(() => {})
  await page.locator('[data-testid="as-cmd"][data-kind="content"]').waitFor({ timeout: 15000 }).catch(() => {})
  check('E4 모듈 대화창 일 시키기 → AI 비서에서 결과', /\/assistant/.test(page.url()) && (await page.locator('[data-testid="as-cmd"][data-kind="content"]').count()) === 1, page.url())
  await waitIdle(1).catch(() => {})
  check('E5 JS 오류 0', errors.length === 0, errors)
  await ctx.close()
}

/* ================= 390 AI 비서 — 작업판 자리 ================= */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await wireAi(page)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  slow = 3000
  await page.getByTestId('as-input').fill('대표 월급 800 세금 20% 안으로 맞춰 줘')
  await page.getByTestId('as-send').click()
  await page.getByTestId('as-cmd').first().waitFor({ timeout: 8000 })
  await page.getByTestId('job-pill').waitFor({ timeout: 5000 })
  const pb = await page.getByTestId('job-pill').boundingBox()
  const fb = await page.locator('form').filter({ has: page.getByTestId('as-input') }).boundingBox()
  check('M1 390 — 작업판이 질문칸 위(가리지 않음) · 넘침 0', !!pb && !!fb && pb.y + pb.height <= fb.y + 1 && (await overflowX(page)) <= 0, { pb, fb })
  await shot(page, 'assistant-jobs-390')
  await page.waitForFunction(() => !document.querySelector('[data-testid="as-busy"]'), null, { timeout: 20000 }).catch(() => {})
  slow = 0
  check('M2 390 결과 한 장 넘침 0 · JS 오류 0', (await overflowX(page)) <= 0 && errors.length === 0, errors)
  await ctx.close()
}

await browser.close()
console.log(`\nvoicecmd: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
