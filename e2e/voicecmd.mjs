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
 *  390   D-764 '잔금 청구 내일로 미뤄 줘'(말) → 바로 옮김 · [되돌리기] · '…통화했어요' → 끝냄 · 상관없는 '했어' 는 보통 물음 · AI 비서도 같은 판
 *        D-765 '새 업체 미래상사 등록해 줘 대표는 김민수 전화 …' → 등록 창 칸이 채워진 채(저장은 사람이) · D-766 지난번 안 본 끝난 작업 → 종 → 그 화면
 *
 *  390   D-767 '○○ 전화번호 뭐야' → 업체 한 줄 · [전화 걸기] · '○○ 받을 돈' · D-768 '이번 달 남는 돈' 돈 한 장 · '오늘 보낼 안내' · '뭐라고 말하면 돼?' → 보기 누르면 질문칸
 *        D-769 '○○ 메모해 줘 …' → 메모 · [되돌리기] · 말 '주유비 육만 원 비용으로 적어 줘' → 쓴 돈 한 줄 · '방금 거 취소해 줘' · '글자 크게 해 줘'
 *        D-770 '답은 소리로 읽어 줘' → 결과 한 줄을 소리로(번호는 안 읽음) · 설정 › 계정 · 보기 '답 소리로 듣기'
 *        D-771 '○○ 성공보수 받았어' → 지금 상태 + [오늘 입금으로 적기] → 적힘 · [되돌리기] · '○○ 계약금 입금 처리해 줘' → 바로 · '방금 거 취소해 줘'
 *        D-772 '오늘 브리핑해 줘' → 할 일 · 약속 · 보낼 안내 · 받을 날 지난 돈 한 장 · 켜 두면 소리로
 *        D-773 '○○ 입금 안내 문자 보여 줘' → 보낼 안내 판과 같은 글 한 장([복사]) · 보낼 것이 없으면 그렇게 말함 · '감사 문자 써 줘' 는 보통 물음
 *        D-774 '○○ 말하기 대본 보여 줘' · '○○ 진단서 뽑아 줘' → 그 업체 화면에서 바로 열림
 *        D-775 '○○ 2차 미팅으로 옮겨 줘' → 영업 단계 바로 · [되돌리기] · 계약한 업체는 막힘 · D-776 '○○ 전화번호 …로 바꿔 줘' · 방금 거 취소
 *        D-777 '○○ 삭제해 줘' → 지우지 않고 안내 · D-778 '택시비 2만 원 썼어' → [쓴 돈으로 적기] 한 번
 *        D-779 '○○ 계약 완료로 옮겨 줘' → 영업 보드 계약 완료 창 · D-780 업체를 골라 두면 '전화번호 뭐야' 가 그 업체 한 줄
 *        D-781 '가지급금 3억이면 손실 얼마야' · '퇴직금 5억 근속 20년 세금' → 세금 계산기 식 그대로 한 장 · [계산기에서 보기] 같은 값
 *        D-786 '놓치면 끝나는 기한 뭐 있어' · '챙길 고객 누구야' · '○○ 계약 언제 끝나' · D-787 '○○에 맞는 지원사업 뭐 있어' · D-788 소리 켠 채 보통 물음의 답 머리도 읽음
 *        D-797 '○○ 입금 안내 보냈어' → [보냈어요] 한 번 → 보낼 안내 판과 같은 기록 · [되돌리기] · D-798 '○○ 사업자등록증 받았어' → [받음으로 표시] 한 번 → 서류함 받음 · [되돌리기]
 *        D-799 '스레드 열어 줘'(초안이 아니라 화면) · '상담신청함 열어 줘' · '내 정보 열어 줘' · '업무 일기 열어 줘' · AI 비서 '홈으로 가 줘'
 *        D-905 '택시비 2만 원 비용으로 적어 줘' → '아니 3만 원' → 고칠지 묻는 한 장 → '응' → 같은 줄 30,000원 · 아직 안 누른 판 '아니 8천 원' · 할 일을 넣은 뒤 '아니 다움에너지' → 업체
 *        D-904 할 일을 넣은 뒤 '그거 4시로 바꿔 줘' → 방금 넣은 할 일 한 줄 '이 할 일이 맞나요?' → '응' · '그 업체 매출 30억으로 적어 줘' · '그 업체 메모해 줘 …' → 한 번 누르는 판(내 장부 0)
 *        D-800 '○○ 매출 31억으로 적어 줘' → 내 장부가 아니라 그 회사 매출 칸 · [되돌리기] · D-900 '○○ 벤처 인증 있다고 적어 줘' → 보유 인증 칸에 보탬 · D-903 '그 업체 할 일 뭐 있어'(앞 말의 업체로) · '거기 미팅 내일 3시로 잡아 줘' → 한 번 누르게 · D-801 '오늘 뭐 했지' → 오늘 기록 한 장 · D-802 '맨 아래로 내려 줘' · 모듈 대화창 '뒤로 가 줘' · D-803 '○○ 언제 계약했어' · '백업 받아 줘' · D-804 · D-807 '○○ 2차 미팅으로 옮기지 마 · 옮겨도 돼' → 옮기지 않음
 *        D-808 '○○ 계약했어' → 영업 보드 계약 완료 창(저장은 사람이) · D-809 '알림 뭐 있어' → 지금 챙길 것 한 장
 *        D-810 '테마 초록으로 바꿔 줘' → 화면 테마 · [되돌리기] · '다크 모드' 는 없다고 안내 · D-811 '밀린 일 뭐야' · '○○ 할 일 뭐 있어' · D-812 '○○ 영업 단계 뭐야'
 *        D-793 '○○ 최근에 뭐 했어' → 그 업체 기록 한 장 · D-794 '새 상담 신청 있어' · '고객이 올린 서류 뭐 있어' · D-795 '지금 돌아가는 일 뭐 있어' · '지금 몇 시야' · D-796 '○○한테 전화해 줘' · '이번 주 뜨는 주제 뭐야' · '○○ 서류 올리기 링크 줘'
 *        D-789 '○○ 정책자금 열어 줘' → 그 모듈이 그 업체로 · D-790 '일정 화면은 뭐 하는 곳이야' → 화면 안내 한 장 · D-791 '이번 주 한 일 정리해 줘' · D-792 '○○ 직원 몇 명이야' · '정기 결제 뭐 있어'
 *        D-783 '○○ 청년 2명 뽑으면 얼마 받아' → 상황별 설계서 한 장 · [설계서에서 보기] 그 상황 · 사람 수로 · D-784 '받을 돈 있는 업체 어디야' → 목록 한 장 · 고객 관리 그 보기로 · D-785 '영업 현황 알려 줘'
 *  1440  AI 비서 '○○ 뭐부터 제안해?' → 판정 한 장 → AI 설명 · 업체 한 줄은 AI 0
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

// 화면(브라우저)은 한국 시간으로 돈다 — 시험이 셈하는 날짜도 같은 시계로
// (시험 기계 시계가 UTC 면 한국 0시 ~ 9시에 하루 어긋나 날짜 시험 T3d · T3f · DW1 이 빨갛게 나왔다 — 제품이 아니라 시험 쪽 시계)
process.env.TZ = 'Asia/Seoul'

// 시계를 못 박는다(D-905 — qa:chars D-876 과 같은 까닭) — 견본(e2e/seed.mjs)의 날짜는 2026-09-04 에 묶여 있어 진짜 오늘로 돌리면 날마다 늙는다.
//   2026-12-13 에 선한식품 중도금(9/13)이 받을 날 지난 지 91일이 되어 보낼 안내(지난 돈 90일까지)에서 빠지자 BR1 · BR2 · X1 · 서류 받음 장면이 빨갛게 나왔다(제품은 그대로).
//   브라우저마다 마지막으로 녹색이던 때에서 시계를 시작한다(시간은 그대로 흐르고 타이머도 돈다 — clock.install) · 시험이 셈하는 날짜도 같은 시계로(nowDate).
const VOICE_NOW = process.env.VOICECMD_NOW ?? '2026-12-12T17:30:00+09:00'
const CLOCK0 = Date.parse(VOICE_NOW)
const REAL0 = Date.now()
const nowDate = () => new Date(CLOCK0 + (Date.now() - REAL0))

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
  await ctx.clock.install({ time: nowDate() })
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

/* ================= 390 D-764 할 일 끝내기 · 미루기 · D-765 업체 등록 · D-766 끝난 작업 → 종 ================= */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await ctx.clock.install({ time: nowDate() })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  let homeAi = 0
  await page.route('**/api/ai-assist**', (r) => {
    homeAi++
    return r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"off"}' })
  })
  await page.addInitScript(FAKE_SPEECH)
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  // 오늘 할 일 셋(기기 날짜 기준) + 지난번에 안 본 끝난 작업 한 줄(새로 고쳐도 종에 남는지)
  const today = await page.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  const tomorrow = await page.evaluate(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  await page.evaluate(({ today }) => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask')) localStorage.removeItem(k)
    const base = { workspaceId: null, ownerId: null, entryDate: today, entryType: 'follow_up', projectId: null, serviceKey: null, pinned: false, completed: false, completedAt: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
    const add = [
      { ...base, id: 'vt1', content: '잔금 청구 — 다움에너지', clientId: 'cli_daum', dueDate: today },
      { ...base, id: 'vt2', content: '한솔테크 김대표 통화', clientId: 'cli_hansol', dueDate: today },
      { ...base, id: 'vt3', content: '저녁 운동', clientId: null, serviceKey: 'personal', dueDate: today },
      // D-849 '방금 넣은 거' — 가장 나중에 넣은 할 일(만든 때가 가장 늦다)
      { ...base, id: 'vt4', content: '오후 3시 세무사 미팅', clientId: null, dueDate: today, createdAt: new Date(Date.now() + 60000).toISOString() },
    ]
    const cur = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]')
    localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify([...cur, ...add]))
    localStorage.setItem('axmvp.jobs.unseen', JSON.stringify([{ id: 'job_prev_1', label: 'AI 비서 · 다움에너지 정책자금 정리', detail: '다 했어요', state: 'done', startedAt: Date.now() - 60000, endedAt: Date.now() - 30000, path: '/assistant', source: 'assistant' }]))
  }, { today })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  const input = page.getByTestId('home-ask-input')
  const mic = page.getByTestId('home-ask-mic')
  const entry = (id) => page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((e) => e.id === id), id)
  const card = page.getByTestId('home-todo-edit')

  // E1 말로 미루기 — 마이크 → ✓ → 보내기 → 묻지 않고 바로 · 넣은 판
  await mic.click()
  await page.getByTestId('home-ask-listening').waitFor({ timeout: 3000 })
  await page.evaluate(() => window.__say('어 잔금 청구 내일로 미뤄 줘', true))
  await page.waitForTimeout(150)
  await mic.click()
  await page.waitForTimeout(150)
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done', null, { timeout: 8000 })
  const head1 = await page.getByTestId('home-todo-edit-head').innerText()
  const e1 = await entry('vt1')
  check("T1 '잔금 청구 내일로 미뤄 줘'(말) → 묻지 않고 바로 · '할 일 1개를 내일로 옮겼어요' · 기한 = 내일", head1.includes('내일로 옮겼어요') && e1.dueDate === tomorrow && !e1.completed, { head1, due: e1.dueDate, tomorrow })
  check('T2 판 — 바꾼 줄 · 오늘 → 내일 · [되돌리기] · [일정에서 보기] · 넘침 0 · 단추 40px', (await page.getByTestId('home-todo-edit-row').count()) === 1 && (await page.getByTestId('home-todo-edit-row').innerText()).includes('오늘 → 내일') && ((await page.getByTestId('home-todo-edit-undo').boundingBox())?.height ?? 0) >= 39.5 && (await overflowX(page)) <= 0)
  await shot(card, 'todo-edit-move-390')
  await page.getByTestId('home-todo-edit-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-todo-edit"]'), null, { timeout: 5000 })
  check('T3 [되돌리기] → 기한이 다시 오늘 · 판 닫힘', (await entry('vt1')).dueDate === today)

  // T3b ~ T3e D-848 말로 약속 시각 바꾸기 · 날 수로 미루기 — 시각만 바꾸면 날짜는 그대로 · '일주일 미뤄 줘' 는 7일 뒤(전에는 내일)
  await input.fill('세무사 미팅 4시로 바꿔 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done' && /바꿨어요/.test(document.querySelector('[data-testid="home-todo-edit-head"]')?.textContent ?? ''), null, { timeout: 8000 })
  const e4 = await entry('vt4')
  check("T3b '세무사 미팅 4시로 바꿔 줘' → '할 일 1개를 4시로 바꿨어요' · 글 맨 앞 시각만 바뀜('4시 세무사 미팅') · 날짜는 그대로(오늘)", (await page.getByTestId('home-todo-edit-head').innerText()).includes('4시로 바꿨어요') && e4.content === '4시 세무사 미팅' && e4.dueDate === today && /전에: 오후 3시 세무사 미팅/.test(await page.getByTestId('home-todo-edit-row').innerText()), { content: e4.content, due: e4.dueDate })
  await shot(card, 'todo-edit-time-390')
  await page.getByTestId('home-todo-edit-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-todo-edit"]'), null, { timeout: 5000 })
  check('T3c [되돌리기] → 글이 그때로(오후 3시 세무사 미팅)', (await entry('vt4')).content === '오후 3시 세무사 미팅')
  const in7 = (() => { const d = nowDate(); d.setDate(d.getDate() + 7); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
  await input.fill('세무사 미팅 일주일 미뤄 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done', null, { timeout: 8000 })
  check(`T3d '세무사 미팅 일주일 미뤄 줘' → 7일 뒤(${in7}) — 내일이 아님`, (await entry('vt4')).dueDate === in7, (await entry('vt4')).dueDate)
  await page.getByTestId('home-todo-edit-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-todo-edit"]'), null, { timeout: 5000 })
  // D-940 '30분 미뤄 줘' 는 이제 날짜가 아니라 글 맨 앞 시각만 그만큼(D-848 때는 받지 않았다 — 날짜를 옮기지 않는 것은 그대로)
  await input.fill('세무사 미팅 30분 미뤄 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done' && /미뤘어요/.test(document.querySelector('[data-testid="home-todo-edit-head"]')?.textContent ?? ''), null, { timeout: 8000 })
  const e3e = await entry('vt4')
  check("T3e D-940 '세무사 미팅 30분 미뤄 줘' → 날짜는 그대로(오늘 · 전에는 내일로 옮겼다) · 시각만 30분('오후 3시 30분 세무사 미팅') · '30분 미뤘어요'", e3e.dueDate === today && e3e.content === '오후 3시 30분 세무사 미팅' && (await page.getByTestId('home-todo-edit-head').innerText()).includes('30분 미뤘어요'), { content: e3e.content, due: e3e.dueDate })
  await page.getByTestId('home-todo-edit-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-todo-edit"]'), null, { timeout: 5000 })

  // T3f D-849 '방금 넣은 거 내일로 옮겨 줘' — 낱말 없이도 가장 최근에 넣은 할 일을 옮긴다(전에는 '방금 넣은' 이라는 글자를 찾다 못 찾음)
  await input.fill('방금 넣은 거 내일로 옮겨 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done', null, { timeout: 8000 })
  const tomorrow849 = (() => { const d = nowDate(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
  check("T3f '방금 넣은 거 내일로 옮겨 줘' → 가장 최근에 넣은 할 일(세무사 미팅)이 내일로 · '내일로 옮겼어요' · 다른 할 일은 그대로", (await entry('vt4')).dueDate === tomorrow849 && (await entry('vt1')).dueDate === today && (await page.getByTestId('home-todo-edit-head').innerText()).includes('내일로 옮겼어요'), (await entry('vt4')).dueDate)
  await page.getByTestId('home-todo-edit-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-todo-edit"]'), null, { timeout: 5000 })

  // E4 끝냈다고 말하기(흔한 말) — 맞는 할 일이 하나라 바로 끝냄
  await input.fill('한솔테크 김대표 통화했어요')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done', null, { timeout: 8000 })
  const e2 = await entry('vt2')
  check("T4 '한솔테크 김대표 통화했어요' → 그 할 일 끝냄(완료 · 끝낸 때) · '할 일 1개를 끝냈어요'", e2.completed === true && !!e2.completedAt && (await page.getByTestId('home-todo-edit-head').innerText()).includes('끝냈어요'), e2)
  await shot(card, 'todo-edit-done-390')
  // T4b D-849 끝낸 할 일 다시 열기 — '○○ 완료 취소해 줘'(전에는 못 알아들음) → 남은 할 일로 · [되돌리기] 는 다시 끝낸 것으로
  await input.fill('한솔테크 김대표 통화 완료 취소해 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done' && /다시 열었어요/.test(document.querySelector('[data-testid="home-todo-edit-head"]')?.textContent ?? ''), null, { timeout: 8000 })
  const e2b = await entry('vt2')
  check("T4b '한솔테크 김대표 통화 완료 취소해 줘' → 끝낸 그 할 일이 다시 남은 할 일로(완료 풀림 · 끝낸 때 지움) · '할 일 1개를 다시 열었어요'", e2b.completed === false && !e2b.completedAt, e2b)
  await shot(card, 'todo-edit-reopen-390')
  await page.getByTestId('home-todo-edit-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-todo-edit"]'), null, { timeout: 5000 })
  check('T4c [되돌리기] → 다시 끝낸 것으로', (await entry('vt2')).completed === true)

  // E5 할 일과 상관없는 흔한 말 — 판 없이 보통 물음(규칙 답)
  const turns0 = await page.getByTestId('home-ask-turn').count()
  await input.fill('대표님한테 그 얘기 했어')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="home-ask-turn"]').length > n, turns0, { timeout: 8000 })
  check("T5 '대표님한테 그 얘기 했어'(맞는 할 일 없음) → 끝내기 판 0 · 보통 물음으로 답(AI 꺼져 있으면 규칙 답)", (await card.count()) === 0 && (await page.getByTestId('home-ask-turn').count()) === turns0 + 1)
  check('T6 저녁 운동은 그대로(다른 할 일은 안 건드림)', (await entry('vt3')).completed === false && (await entry('vt3')).dueDate === today)

  // T7 D-850 말로 중요 표시(꼬리표) — '○○ 중요 표시해 줘' → 그 할 일에 빨강 표시(할 일 창의 색 고르기와 같은 창고) · [되돌리기] · '파란색으로 표시해 줘' · '표시 빼 줘'
  const markOf = (id) => page.evaluate((id) => { for (const k of Object.keys(localStorage)) { if (!k.includes('todo.marks')) continue; try { const v = JSON.parse(localStorage.getItem(k) ?? '{}'); if (v && v[id]) return v[id].color ?? null } catch { /* 다음 키 */ } } return null }, id)
  const sayEdit = async (text, re) => {
    await input.fill(text)
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction((src) => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done' && new RegExp(src).test(document.querySelector('[data-testid="home-todo-edit-head"]')?.textContent ?? ''), re.source, { timeout: 8000 })
  }
  await sayEdit('저녁 운동 중요 표시해 줘', /빨강 표시를 달았어요/)
  check("T7 '저녁 운동 중요 표시해 줘' → 그 할 일에 빨강 표시 · '할 일 1개에 빨강 표시를 달았어요' · 할 일 글 · 기한 · 완료는 그대로", (await markOf('vt3')) === 'red' && (await entry('vt3')).completed === false && (await entry('vt3')).dueDate === today && (await entry('vt3')).content === '저녁 운동', await markOf('vt3'))
  await shot(card, 'todo-edit-mark-390')
  await page.getByTestId('home-todo-edit-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-todo-edit"]'), null, { timeout: 5000 })
  check('T7b [되돌리기] → 표시가 다시 없음', (await markOf('vt3')) === null, await markOf('vt3'))
  await sayEdit('저녁 운동 파란색으로 표시해 줘', /파랑 표시를 달았어요/)
  const blue = await markOf('vt3')
  await sayEdit('저녁 운동 표시 빼 줘', /표시를 뺐어요/)
  check("T7c '저녁 운동 파란색으로 표시해 줘' → 파랑 · '저녁 운동 표시 빼 줘' → 표시 없음", blue === 'blue' && (await markOf('vt3')) === null, [blue, await markOf('vt3')])
  await page.getByTestId('home-todo-edit-close').click()

  // E7 종 — 지난번에 안 본 끝난 작업이 새로 고쳐도 남아 있음 → 누르면 그 화면 · 종에서 빠짐
  await page.locator('button[aria-label^="챙길 것"]').first().click()
  await page.getByTestId('bell-job').first().waitFor({ timeout: 5000 })
  const bellText = await page.getByTestId('bell-job').first().innerText()
  check("T7 종 '끝난 작업' — 지난번 안 본 일(새로 고쳐도 남음) · 이름 · 끝난 말", bellText.includes('끝난 작업') && bellText.includes('다움에너지 정책자금'), bellText)
  await shot(page, 'bell-job-390')
  await page.getByTestId('bell-job').first().click()
  await page.waitForURL(/\/assistant/, { timeout: 8000 })
  const left = await page.evaluate(() => localStorage.getItem('axmvp.jobs.unseen'))
  check('T8 누르면 그 결과 화면(AI 비서) · 본 줄은 지움', !left || !left.includes('job_prev_1'), left)

  // T9 AI 비서에서도 같은 길 — '저녁 운동 완료해 줘'
  await page.getByTestId('assistant-page').waitFor({ timeout: 8000 })
  const aiBefore = homeAi
  await page.getByTestId('as-input').fill('저녁 운동 완료해 줘')
  await page.getByTestId('as-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="as-todo-edit"] [data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done', null, { timeout: 8000 })
  check("T9 AI 비서 '저녁 운동 완료해 줘' → 같은 판 · 끝냄 · AI 0", (await entry('vt3')).completed === true && homeAi === aiBefore, { homeAi, aiBefore })

  // E10 업체 등록 — 말 한 마디 → 등록 창이 채워진 채로(주소에서는 지움)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  await input.fill('새 업체 미래상사 등록해 줘 대표는 김민수 전화 010-1234-5678')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/ops\/clients/, { timeout: 8000 })
  await page.waitForTimeout(1200)
  const values = await page.locator('input').evaluateAll((els) => els.map((e) => e.value))
  check("T10 '새 업체 미래상사 등록해 줘 대표는 김민수 전화 …' → 등록 창 · 이름 · 대표 · 전화 채움 · 주소에 값 0", values.includes('미래상사') && values.includes('김민수') && values.includes('010-1234-5678') && !page.url().includes('name='), { values: values.filter(Boolean).slice(0, 6), url: page.url() })
  check('T11 저장은 아직 0(사람이 [등록] 한 번 — 업체 수 그대로)', await page.evaluate(() => !JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').some((c) => c.companyName === '미래상사')))
  await shot(page, 'register-voice-390')
  check('T12 390 넘침 0 · JS 오류 0', (await overflowX(page)) <= 0 && errors.length === 0, errors)
  await ctx.close()
}

/* ================= 390 D-767 ~ D-770 말로 묻기 · 말로 쓰기 · 설정 말 · 소리로 ================= */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await ctx.clock.install({ time: nowDate() })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  let homeAi = 0
  const aiBodies = []
  await page.route('**/api/ai-assist**', (r) => {
    homeAi++
    aiBodies.push(r.request().postData() ?? '')
    return r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"off"}' })
  })
  await page.addInitScript(FAKE_SPEECH)
  // 소리로 읽기 흉내 — 읽은 글을 모아 둔다(진짜 소리 0)
  await page.addInitScript(`
    window.__spoken = []
    window.SpeechSynthesisUtterance = function (t) { this.text = t; this.lang = ''; this.rate = 1 }
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak: (u) => window.__spoken.push(u.text), cancel: () => {} } })
  `)
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask') || k === 'axmvp.speak.mode') localStorage.removeItem(k)
  })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  const input = page.getByTestId('home-ask-input')
  const mic = page.getByTestId('home-ask-mic')
  const lastRun = () => page.getByTestId('home-ask-run').last()
  // 결과 칸은 최근 네 개만 남는다 — 개수가 아니라 '마지막 칸의 물음 = 방금 보낸 말' 로 기다린다
  const say = async (text) => {
    await input.fill(text)
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction((t) => {
      const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
      const last = runs[runs.length - 1]
      return !!last && (last.querySelector('[data-testid="home-ask-run-q"]')?.textContent ?? '').includes(t) && !!last.querySelector('[data-testid="cmd-result"]')
    }, text, { timeout: 10000 })
    return lastRun().getByTestId('cmd-result')
  }
  const quickSay = async (text) => {
    await input.fill(text)
    await page.getByTestId('home-ask-send').click()
    // 앞 말의 결과 판이 아직 떠 있을 수 있다 — 지금 보낸 말의 판(내 말풍선에 그 글)이 뜰 때까지 기다린다(느린 기계에서 앞 판을 읽던 것)
    await page.waitForFunction((q) => { const box = document.querySelector('[data-testid="home-quick"]'); return !!box && (box.innerText ?? '').includes(q) && box.getAttribute('data-busy') === '0' && !!box.querySelector('[data-testid="home-quick-card"]') }, text, { timeout: 10000 })
    return page.getByTestId('home-quick-card')
  }
  const stored = (word) => page.evaluate((w) => Object.keys(localStorage).some((k) => (localStorage.getItem(k) ?? '').includes(w)), word)

  // Q1 업체 한 줄 — 전화
  const c1 = await say('한솔테크 전화번호 뭐야')
  const rows1 = await c1.getByTestId('cmd-row').allInnerTexts()
  const callHref = await c1.getByTestId('cmd-call').getAttribute('href')
  check("Q1 '한솔테크 전화번호 뭐야' → 업체 한 줄(전화 010-2345-6789) · [전화 걸기] tel: · 머리 글에 번호 0 · AI 0", rows1.some((r) => r.includes('010-2345-6789')) && callHref === 'tel:01023456789' && !/\d{3}-\d{4}/.test(await c1.getByTestId('cmd-title').innerText()) && homeAi === 0, { rows1, callHref })
  check('Q2 카드 넘침 0 · [전화 걸기] 40px', (await overflowX(page)) <= 0 && ((await c1.getByTestId('cmd-call').boundingBox())?.height ?? 0) >= 39.5)
  await shot(c1, 'client-phone-390')
  const c2 = await say('다움에너지 받을 돈 얼마야')
  check("Q3 '다움에너지 받을 돈 얼마야' → 지금 받을 돈 · [돈 탭 열기](수금 탭과 같은 계산)", (await c2.getAttribute('data-kind')) === 'client-info' && (await c2.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('지금 받을 돈')) && (await c2.locator('[data-testid="cmd-link"][data-path="/ops/clients/cli_daum?tab=fees"]').count()) === 1, await c2.getByTestId('cmd-row').allInnerTexts())
  // Q4 돈 한 장
  const c3 = await say('이번 달 남는 돈 얼마야')
  const rows3 = await c3.getByTestId('cmd-row').allInnerTexts()
  check("Q4 '이번 달 남는 돈 얼마야' → 돈 한 장(들어온 돈 · 들어올 예정 · 나간 돈 · 남는 돈) · [매출 · 비용 열기]", (await c3.getAttribute('data-kind')) === 'money' && ['들어온 돈', '들어올 예정', '나간 돈', '남는 돈'].every((w) => rows3.some((r) => r.includes(w))) && (await c3.locator('[data-testid="cmd-link"][data-path="/money"]').count()) === 1, rows3)
  await shot(c3, 'money-ask-390')
  // Q5 보낼 안내
  const c4 = await say('오늘 보낼 안내 뭐 있어')
  check("Q5 '오늘 보낼 안내 뭐 있어' → 보낼 안내 한 장(판과 같은 목록 · 전화 0) · [보낼 안내 판 열기]", (await c4.getAttribute('data-kind')) === 'notices' && !/010-\d{4}/.test(await c4.innerText()) && (await c4.getByTestId('cmd-link').count()) >= 1, await c4.innerText())
  // Q6 도움말 — 누르면 질문칸에
  const c5 = await say('뭐라고 말하면 돼?')
  const saysFirst = await c5.getByTestId('cmd-say').count()
  const moreText = (await c5.getByTestId('cmd-says-more').innerText().catch(() => '')).trim()
  await c5.getByTestId('cmd-says-more').click()
  const says = await c5.getByTestId('cmd-say').allInnerTexts()
  await c5.getByTestId('cmd-say').first().click()
  const filled = await input.inputValue()
  check("Q6 '뭐라고 말하면 돼?' → 이렇게 말해 보세요 처음 5개 · [n개 더 보기] → 8개 넘게 · 누르면 질문칸에 그 말 · 단추 40px", saysFirst === 5 && /개 더 보기/.test(moreText) && says.length >= 8 && filled.length > 4 && says[0].includes(filled) && ((await c5.getByTestId('cmd-say').first().boundingBox())?.height ?? 0) >= 39.5, { says: says.length, filled })
  await shot(c5, 'help-says-390')
  check('Q7 묻기 다섯 번 동안 AI 0 · 넘침 0', homeAi === 0 && (await overflowX(page)) <= 0, { homeAi })

  // W1 메모 — 그 업체 업무 일기에 · 되돌리기
  const m1 = await quickSay('한솔테크 메모해 줘 대표님이 내년에 공장 옮긴대')
  const note = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((e) => e.content === '대표님이 내년에 공장 옮긴대'))
  check("W1 '한솔테크 메모해 줘 …' → 묻지 않고 업무 일기 메모(그 업체 · 내용만) · 한 장에 [되돌리기]", !!note && note.entryType === 'note' && note.clientId === 'cli_hansol' && (await m1.getByTestId('cmd-title').innerText()).includes('메모를 남겼어요') && (await m1.getByTestId('cmd-undo').count()) === 1, note)
  await shot(page.getByTestId('home-quick'), 'memo-390')
  await m1.getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-quick"]'), null, { timeout: 5000 })
  check('W2 [되돌리기] → 메모 지워짐 · 판 닫힘', await page.evaluate(() => !JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').some((e) => e.content === '대표님이 내년에 공장 옮긴대')))

  // W3 비용 — 말(한글 숫자)로 · 방금 거 취소
  await mic.click()
  await page.getByTestId('home-ask-listening').waitFor({ timeout: 3000 })
  await page.evaluate(() => window.__say('오늘 주유비 육만 원 비용으로 적어 줘', true))
  await page.waitForTimeout(150)
  await mic.click()
  await page.waitForTimeout(150)
  await page.getByTestId('home-ask-send').click()
  await page.getByTestId('home-quick-card').waitFor({ timeout: 10000 })
  await page.waitForFunction(() => document.querySelector('[data-testid="home-quick"]')?.getAttribute('data-busy') === '0', null, { timeout: 10000 })
  const w3 = page.getByTestId('home-quick-card')
  const w3rows = await w3.getByTestId('cmd-row').allInnerTexts()
  check("W3 말 '오늘 주유비 육만 원 비용으로 적어 줘' → 할 일이 아니라 쓴 돈 한 줄(주유비 · 60,000원 · 출장 · 교통 분류) · 저장됨", w3rows.some((r) => r.includes('60,000원')) && w3rows.some((r) => r.includes('주유비')) && (await stored('주유비')) && (await page.getByTestId('home-ask-cmd').count()) === 0, w3rows)
  await shot(page.getByTestId('home-quick'), 'expense-390')
  const u1 = await quickSay('방금 거 취소해 줘')
  check("W4 '방금 거 취소해 줘' → '되돌렸어요 — 비용 적기 — 주유비' · 저장된 줄 지워짐", (await u1.getByTestId('cmd-title').innerText()).includes('되돌렸어요') && !(await stored('"name":"주유비"')), await u1.getByTestId('cmd-title').innerText())
  const u2 = await quickSay('방금 거 취소해 줘')
  check('W5 한 번 더 말하면 되돌릴 것이 없다고(두 번 되돌리지 않음)', (await u2.getByTestId('cmd-title').innerText()).includes('되돌릴 것이 없어요'))

  // S1 설정 말 — 글자 크기 · 소리로
  const s1 = await quickSay('글자 크게 해 줘')
  check("S1 '글자 크게 해 줘' → 글자 한 단계 크게(html data-text-scale=large) · 넘침 0", (await page.evaluate(() => document.documentElement.getAttribute('data-text-scale'))) === 'large' && (await s1.getByTestId('cmd-title').innerText()).includes("'크게'") && (await overflowX(page)) <= 0)
  await quickSay('글자 기본으로 바꿔 줘')
  check("S2 '글자 기본으로 바꿔 줘' → 기본", (await page.evaluate(() => document.documentElement.getAttribute('data-text-scale'))) === 'default')
  // ST1 ~ ST3 D-810 설정 말 넓히기 — 화면 테마 · 없는 설정(다크 모드)은 없다고
  const theme0 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  const st1 = await quickSay('테마 초록으로 바꿔 줘')
  check("ST1 '테마 초록으로 바꿔 줘' → 화면 테마 에메랄드 골드(html data-theme) · [되돌리기] · 넘침 0", (await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'emerald-gold' && (await st1.getByTestId('cmd-title').innerText()).includes('에메랄드 골드') && (await st1.getByTestId('cmd-undo').count()) === 1 && (await overflowX(page)) <= 0, theme0)
  await shot(st1, 'theme-390')
  await st1.getByTestId('cmd-undo').click()
  await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') !== 'emerald-gold', null, { timeout: 10000 }).catch(() => {})
  const themeBack = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  check('ST2 [되돌리기] → 바꾸기 전 테마로', themeBack !== 'emerald-gold' && (theme0 === null || themeBack === theme0), `${theme0} → ${themeBack}`)
  const st3 = await quickSay('다크 모드로 바꿔 줘')
  check("ST3 '다크 모드로 바꿔 줘' → 없다고 알려 주고 테마 아홉 가지 안내(테마는 그대로) · 넘침 0", (await st3.getByTestId('cmd-title').innerText()).includes('아직 없어요') && (await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === themeBack && (await overflowX(page)) <= 0)
  const spoken0 = await page.evaluate(() => window.__spoken.length)
  await quickSay('답은 소리로 읽어 줘')
  check("S3 '답은 소리로 읽어 줘' → 켬(이 브라우저에 기억) · 켜기 전에는 한 번도 안 읽음", spoken0 === 0 && (await page.evaluate(() => localStorage.getItem('axmvp.speak.mode'))) === 'on')
  await say('오늘 일정 뭐 있어')
  const spoken = await page.evaluate(() => window.__spoken)
  check('S4 켠 뒤 시킨 일의 결과 한 줄을 소리로(오늘 일정) — 읽은 글에 전화 · 기호 0', spoken.some((t) => t.includes('오늘')) && !spoken.some((t) => /010-|—|·/.test(t)), spoken)
  await say('한솔테크 전화번호 뭐야')
  check('S5 업체 전화를 물어도 읽는 글에는 번호 0(머리 글만 읽는다)', !(await page.evaluate(() => window.__spoken)).some((t) => /\d{3,4}-\d{4}|2345/.test(t)), await page.evaluate(() => window.__spoken.slice(-1)))
  // S5b D-788 답도 소리로 — 보통 물음의 답(AI 가 꺼져 있으면 규칙 정리) 머리 한 줄도 읽는다
  {
    const turns0 = await page.getByTestId('home-ask-turn').count()
    const spoken1 = await page.evaluate(() => window.__spoken.length)
    await input.fill('한솔테크 미팅 준비 어떻게 하면 좋을까')
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction((n) => {
      const t = [...document.querySelectorAll('[data-testid="home-ask-turn"]')]
      return t.length > n && t.at(-1)?.getAttribute('data-status') !== 'pending'
    }, turns0, { timeout: 15000 })
    await page.waitForTimeout(200)
    const head = (await page.getByTestId('home-ask-turn').last().getByTestId('home-ask-headline').innerText().catch(() => '')).replace(/[^가-힣a-zA-Z0-9]/g, '')
    const said = (await page.evaluate((n) => window.__spoken.slice(n), spoken1)).map((t) => t.replace(/[^가-힣a-zA-Z0-9]/g, ''))
    check('S5b 소리 켠 채 보통 물음 → 답 머리 한 줄을 읽음(읽은 글 = 화면의 답 머리 앞부분 · 전화 0)', head.length >= 6 && said.some((t) => t.length >= 6 && head.startsWith(t.slice(0, 12))) && !said.some((t) => /010\d{7,8}/.test(t)), { head: head.slice(0, 40), said })
  }
  await quickSay('답 소리 꺼 줘')
  check("S6 '답 소리 꺼 줘' → 끔", (await page.evaluate(() => localStorage.getItem('axmvp.speak.mode'))) === null)
  // F1 ~ F6 D-771 말로 수금 확인 — '받았어' 는 한 번 누르기 · '입금 처리해 줘' 는 바로 · 되돌리기 · 방금 거 취소
  const feeOf = (cid, fid) => page.evaluate(([c, f]) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((r) => r.id === c)?.fees.find((x) => x.id === f) ?? null, [cid, fid])
  const feeSay = async (text) => {
    await input.fill(text)
    await page.getByTestId('home-ask-send').click()
    await page.getByTestId('home-act-card').waitFor({ timeout: 10000 })
    await page.waitForFunction(() => document.querySelector('[data-testid="home-act"]')?.getAttribute('data-busy') === '0', null, { timeout: 10000 })
    return page.getByTestId('home-act-card')
  }
  const todayIso = await page.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  const aiF1 = homeAi
  const f1 = await feeSay('한솔테크 성공보수 받았어')
  const f1text = await f1.innerText()
  check("F1 '한솔테크 성공보수 받았어' → 묻는 말일 수도 있어 바로 적지 않고 지금 상태 + [오늘 입금으로 적기] 하나 · 영업자 이름 · 수수료 0 · AI 0", (await feeOf('cli_hansol', 'fee2'))?.receivedAt == null && (await f1.getByTestId('cmd-action').count()) === 1 && /입금으로 적기/.test(await f1.getByTestId('cmd-action').innerText()) && /5,500,000원/.test(f1text) && !/최영업|1,500,000/.test(f1text) && homeAi === aiF1, f1text)
  check('F2 단추 40px · 넘침 0', ((await f1.getByTestId('cmd-action').boundingBox())?.height ?? 0) >= 39.5 && (await overflowX(page)) <= 0)
  await shot(page.getByTestId('home-act'), 'fee-ask-390')
  await f1.getByTestId('cmd-action').click()
  await page.waitForFunction(() => !!document.querySelector('[data-testid="home-act-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 })
  const paid = await feeOf('cli_hansol', 'fee2')
  const act = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((r) => r.id === 'cli_hansol')?.activity?.[0] ?? null)
  check('F3 누르면 → 오늘 입금으로 적힘(돈 탭과 같은 기록) · 활동 기록 한 줄 · [되돌리기] · 단추는 사라짐', paid?.receivedAt === todayIso && act?.kind === 'fee_received' && (await page.getByTestId('home-act-card').getByTestId('cmd-title').innerText()).includes('오늘 입금으로 적었어요') && (await page.getByTestId('home-act-card').getByTestId('cmd-action').count()) === 0, { paid, act })
  await shot(page.getByTestId('home-act'), 'fee-done-390')
  await page.getByTestId('home-act-card').getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-act"]'), null, { timeout: 10000 })
  check('F4 [되돌리기] → 다시 안 받은 돈 · 판 닫힘', (await feeOf('cli_hansol', 'fee2'))?.receivedAt == null)
  const f5 = await feeSay('다움에너지 계약금 입금 처리해 줘')
  check("F5 '다움에너지 계약금 입금 처리해 줘'(분명히 시킨 말) → 묻지 않고 바로 적음 · [되돌리기]", (await feeOf('cli_daum', 'fee3'))?.receivedAt === todayIso && (await f5.getByTestId('cmd-undo').count()) === 1 && (await f5.getByTestId('cmd-title').innerText()).includes('2,000,000원'), await f5.getByTestId('cmd-title').innerText())
  const u3 = await quickSay('방금 거 취소해 줘')
  check("F6 '방금 거 취소해 줘' → 입금 확인도 되돌림(다시 안 받은 돈) · 수금 판은 접힘", (await u3.getByTestId('cmd-title').innerText()).includes('입금 확인') && (await feeOf('cli_daum', 'fee3'))?.receivedAt == null && (await page.getByTestId('home-act').count()) === 0, await u3.getByTestId('cmd-title').innerText())
  await input.fill('미래바이오랩 잔금 받았어')
  await page.getByTestId('home-ask-send').click()
  // 대화 줄 수가 아니라 그 물음의 줄이 생겼나로(앞에서 한 보통 물음 수에 기대지 않게)
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="home-ask-turn"]')].some((t) => (t.textContent ?? '').includes('미래바이오랩 잔금 받았어')), null, { timeout: 10000 }).catch(() => {})
  check("F7 안 받은 돈이 없는 업체에 '잔금 받았어' → 수금 판 0 · 보통 물음으로", (await page.getByTestId('home-act').count()) === 0)

  // BR1 ~ BR2 D-772 오늘 브리핑 — 할 일 · 약속 · 보낼 안내 · 지난 돈을 한 장으로 · 소리로
  const b1 = await say('오늘 브리핑해 줘')
  const b1rows = await b1.getByTestId('cmd-row').allInnerTexts()
  const b1title = await b1.getByTestId('cmd-title').innerText()
  check("BR1 '오늘 브리핑해 줘' → 한 장(머리 '오늘 — …' 0개인 것은 빼고 · 보낼 안내 · 받을 날 지난 돈 줄) · [일정에서 보기] · 전화 0 · AI 0", (await b1.getAttribute('data-kind')) === 'brief' && /^오늘 — /.test(b1title) && !/할 일 0개/.test(b1title) && b1rows.some((r) => r.includes('보낼 안내')) && b1rows.some((r) => r.includes('받을 날 지난 돈')) && (await b1.locator('[data-testid="cmd-link"][data-path="/ops/calendar"]').count()) === 1 && !/010-\d{4}/.test(await b1.innerText()) && !aiBodies.some((b) => b.includes('브리핑')) && (await overflowX(page)) <= 0, { b1title, b1rows, ai: aiBodies.filter((b) => b.includes('브리핑')).length, over: await overflowX(page) })
  await shot(b1, 'brief-390')
  await quickSay('답은 소리로 읽어 줘')
  await say('오늘 뭐 있어')
  check("BR2 소리 켠 채 '오늘 뭐 있어' → 브리핑 머리 한 줄을 읽음(기호 0)", (await page.evaluate(() => window.__spoken)).some((t) => /^오늘, /.test(t) && /보낼 안내 \d+건/.test(t)), await page.evaluate(() => window.__spoken.slice(-2)))
  await quickSay('답 소리 꺼 줘')

  // X1 ~ X3 D-773 보낼 문구 — 보낼 안내 판과 같은 글을 그 업체 것만 · 복사 · 새로 써야 하는 글은 AI 로
  const x1 = await say('선한식품 입금 안내 문자 보여 줘')
  const x1texts = await x1.getByTestId('cmd-text').count()
  const x1body = await x1.innerText()
  check("X1 '선한식품 입금 안내 문자 보여 줘' → 업체 화면이 열리지 않고 보낼 문구 한 장(입금 안내 글 · [복사]) · [보낼 안내 판 열기]", (await x1.getAttribute('data-kind')) === 'client-text' && x1texts >= 1 && /입금/.test(x1body) && (await x1.locator('[data-testid="cmd-link"][data-path="/?notices=1"]').count()) === 1 && new URL(page.url()).pathname === '/' && (await overflowX(page)) <= 0, x1body.slice(0, 300))
  await shot(x1, 'notice-text-390')
  const x2 = await say('미래바이오랩 보낼 문구 줘')
  check("X2 보낼 안내가 없는 업체 → '지금 보낼 안내가 없어요'(지어내지 않음)", (await x2.getAttribute('data-ok')) === '0' && /보낼 안내가 없어요/.test(await x2.getByTestId('cmd-title').innerText()), await x2.getByTestId('cmd-title').innerText())
  // 앞에서 보통 물음을 한 번 했을 수 있다(S5b) — 줄 수가 아니라 '그 물음의 대화 줄이 생겼나' 로 본다(대화는 최근 것만 보인다 · D-634)
  const runsX = await page.getByTestId('home-ask-run').count()
  await input.fill('한솔테크 미팅 후 감사 문자 써 줘')
  await page.getByTestId('home-ask-send').click()
  const hasThanksTurn = () => [...document.querySelectorAll('[data-testid="home-ask-turn"]')].some((t) => (t.textContent ?? '').includes('감사 문자 써 줘'))
  await page.waitForFunction(hasThanksTurn, null, { timeout: 10000 }).catch(() => {})
  check("X3 새로 써야 하는 글('감사 문자 써 줘')은 가로채지 않음 — 보통 물음으로(대화 줄 · 결과 한 장은 안 늘어남)", (await page.evaluate(hasThanksTurn)) && (await page.getByTestId('home-ask-run').count()) === runsX)

  // G1 ~ G6 D-775 영업 단계 · D-776 업체 정보 고치기 · D-777 지우기 안내 · D-778 '썼어' 한 번 누르기
  const clientOf = (cid) => page.evaluate((c) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((r) => r.id === c) ?? null, cid)
  const actSay = async (text) => {
    await input.fill(text)
    await page.getByTestId('home-ask-send').click()
    await page.getByTestId('home-act-card').waitFor({ timeout: 10000 })
    await page.waitForFunction(() => document.querySelector('[data-testid="home-act"]')?.getAttribute('data-busy') === '0', null, { timeout: 10000 })
    return page.getByTestId('home-act-card')
  }
  const g1 = await actSay('미래바이오랩 2차 미팅으로 옮겨 줘')
  const g1rec = await clientOf('cli_mirae')
  check("G1 '미래바이오랩 2차 미팅으로 옮겨 줘' → 영업 단계가 바로 2차 미팅(보드와 같은 기록 · 활동 기록 한 줄) · [되돌리기]", g1rec?.sales?.stage === 'm2' && g1rec?.activity?.[0]?.kind === 'sales' && (await g1.getByTestId('cmd-title').innerText()).includes("'2차 미팅'으로 옮겼어요") && (await g1.getByTestId('cmd-undo').count()) === 1 && (await overflowX(page)) <= 0, { stage: g1rec?.sales?.stage, title: await g1.getByTestId('cmd-title').innerText() })
  await shot(page.getByTestId('home-act'), 'stage-move-390')
  await g1.getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-act"]'), null, { timeout: 10000 })
  const g1back = await clientOf('cli_mirae')
  check('G2 [되돌리기] → 영업 단계가 그때로(2차 미팅 아님)', (g1back?.sales?.stage ?? 'lead') !== 'm2', g1back?.sales?.stage)
  const hansolBefore = (await clientOf('cli_hansol'))?.sales?.stage ?? ''
  const g3 = await actSay('한솔테크 2차 미팅으로 옮겨 줘')
  check('G3 계약한 업체는 말로도 계약 전 단계로 안 옮김 — 까닭 한 장 · 기록 그대로', (await g3.getAttribute('data-ok')) === '0' && /계약 완료 업체/.test(await g3.getByTestId('cmd-title').innerText()) && ((await clientOf('cli_hansol'))?.sales?.stage ?? '') === hansolBefore, await g3.getByTestId('cmd-title').innerText())
  const phoneBefore = (await clientOf('cli_mirae'))?.contactPhone ?? ''
  const g4 = await actSay('미래바이오랩 전화번호 010-1111-2222로 바꿔 줘')
  const g4title = await g4.getByTestId('cmd-title').innerText()
  check("G4 '미래바이오랩 전화번호 010-1111-2222로 바꿔 줘' → 그 칸만 바뀜 · 전에/지금 두 줄 · 머리 글에 번호 0", (await clientOf('cli_mirae'))?.contactPhone === '010-1111-2222' && !/\d{3,4}-\d{4}/.test(g4title) && (await g4.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('010-1111-2222')), g4title)
  await shot(page.getByTestId('home-act'), 'client-edit-390')
  const u4 = await quickSay('방금 거 취소해 줘')
  check("G5 '방금 거 취소해 줘' → 전화가 그때 값으로", (await u4.getByTestId('cmd-title').innerText()).includes('되돌렸어요') && ((await clientOf('cli_mirae'))?.contactPhone ?? '') === phoneBefore, { now: (await clientOf('cli_mirae'))?.contactPhone, phoneBefore })
  // D-839 업체 기본 정보도 말로 — 주소는 회사 정보 칸(출처 상담 메모) · 머리 글에 주소 0 · '방금 거 취소' 로 그때 값
  const addrBefore = (await clientOf('cli_mirae'))?.businessAddress ?? ''
  const g5b = await actSay('미래바이오랩 주소 서울시 강남구 테헤란로 123으로 바꿔 줘')
  const g5bTitle = await g5b.getByTestId('cmd-title').innerText()
  const g5bRec = await clientOf('cli_mirae')
  check("G5b '미래바이오랩 주소 서울시 강남구 테헤란로 123으로 바꿔 줘' → 주소 칸만 바뀜(출처 상담 메모) · 전에/지금 두 줄 · 머리 글에 주소 0", g5bRec?.businessAddress === '서울시 강남구 테헤란로 123' && g5bRec?.factMeta?.businessAddress?.source === 'meeting' && !g5bTitle.includes('테헤란') && g5bTitle.includes('주소를 바꿨어요') && (await g5b.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('테헤란로 123')), { g5bTitle, addr: g5bRec?.businessAddress, meta: g5bRec?.factMeta?.businessAddress })
  await shot(page.getByTestId('home-act'), 'client-address-390')
  const u5b = await quickSay('방금 거 취소해 줘')
  check("G5c '방금 거 취소해 줘' → 주소가 그때 값으로", (await u5b.getByTestId('cmd-title').innerText()).includes('되돌렸어요') && ((await clientOf('cli_mirae'))?.businessAddress ?? '') === addrBefore, { now: (await clientOf('cli_mirae'))?.businessAddress, addrBefore })
  const stageBefore5 = (await clientOf('cli_mirae'))?.sales?.stage ?? 'lead'
  const g5d = await actSay('미래바이오랩 1차 미팅으로 옮겨 줘')
  const g5dStage = (await clientOf('cli_mirae'))?.sales?.stage
  check("G5d '미래바이오랩 1차 미팅으로 옮겨 줘' → 영업 단계 '1차 미팅 예정'(전에는 못 알아들음) · [되돌리기]", g5dStage === 'm1sched' && (await g5d.getByTestId('cmd-title').innerText()).includes('1차 미팅 예정') && (await g5d.getByTestId('cmd-undo').count()) === 1, { g5dStage, title: await g5d.getByTestId('cmd-title').innerText() })
  await g5d.getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-act"]'), null, { timeout: 10000 })
  check('G5e [되돌리기] → 영업 단계가 그때로', ((await clientOf('cli_mirae'))?.sales?.stage ?? 'lead') === stageBefore5, { now: (await clientOf('cli_mirae'))?.sales?.stage, stageBefore5 })
  // D-988 업무 상태를 말로 — 시킨 말은 바로(업무 탭과 같은 칸 · 활동 기록) · [되돌리기] / 한 일을 말한 것은 한 번 누르게
  const svcBefore = (await clientOf('cli_mirae'))?.services?.policyFund?.status ?? 'not_started'
  const g5f = await actSay('미래바이오랩 정책자금 업무 보류해 줘')
  const g5fRec = await clientOf('cli_mirae')
  check("G5f '미래바이오랩 정책자금 업무 보류해 줘' → 업무 탭 정책자금 칸 '보류'(영업 단계는 그대로) · 활동 기록 한 줄 · 머리 '… 정책자금 업무를 '보류' 로 바꿨어요' · [되돌리기]", g5fRec?.services?.policyFund?.status === 'on_hold' && g5fRec?.activity?.[0]?.kind === 'service_status' && (await g5f.getByTestId('cmd-title').innerText()).includes("정책자금 업무를 '보류' 로 바꿨어요") && (await g5f.getByTestId('cmd-undo').count()) === 1, { st: g5fRec?.services?.policyFund?.status, title: await g5f.getByTestId('cmd-title').innerText() })
  await g5f.getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-act"]'), null, { timeout: 10000 })
  check('G5g [되돌리기] → 정책자금 업무가 그때 상태로', ((await clientOf('cli_mirae'))?.services?.policyFund?.status ?? 'not_started') === svcBefore, { now: (await clientOf('cli_mirae'))?.services?.policyFund?.status, svcBefore })
  const g5h = await actSay('미래바이오랩 벤처인증 끝났어')
  const g5hSt = (await clientOf('cli_mirae'))?.services?.venture?.status
  check("G5h '미래바이오랩 벤처인증 끝났어'(한 일을 말함) → 바로 바꾸지 않고 '업무 상태를 이렇게 바꿀까요?' + 단추 하나", g5hSt !== 'done' && (await g5h.getByTestId('cmd-title').innerText()).includes('업무 상태를 이렇게 바꿀까요?') && (await g5h.getByTestId('cmd-action').count()) === 1, { g5hSt, title: await g5h.getByTestId('cmd-title').innerText() })
  await shot(page.getByTestId('home-act'), 'service-status-ask-390')
  await g5h.getByTestId('cmd-action').click()
  await page.waitForFunction(() => /바꿨어요/.test(document.querySelector('[data-testid="home-act-card"] [data-testid="cmd-title"]')?.textContent ?? ''), null, { timeout: 10000 }).catch(() => {})
  const ventureNow = (await clientOf('cli_mirae'))?.services?.venture?.status
  check("G5i 누르면 → 벤처인증 '완료' · [되돌리기] → 그때로", ventureNow === 'done' && (await page.getByTestId('home-act-card').getByTestId('cmd-undo').count()) === 1, ventureNow)
  await page.getByTestId('home-act-card').getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-act"]'), null, { timeout: 10000 }).catch(() => {})
  check('G5j [되돌리기] 뒤 벤처인증은 완료가 아님', ((await clientOf('cli_mirae'))?.services?.venture?.status ?? '') !== 'done')
  const g6 = await quickSay('한솔테크 삭제해 줘')
  check("G6 '한솔테크 삭제해 줘' → 지우지 않고 '지우기는 말로 하지 않아요' · 어디서 지우는지 · 업체는 그대로", (await g6.getAttribute('data-kind')) === 'refuse' && /말로 하지 않아요/.test(await g6.getByTestId('cmd-title').innerText()) && !!(await clientOf('cli_hansol')) && (await g6.locator('[data-testid="cmd-link"][data-path="/ops/clients/cli_hansol"]').count()) === 1, await g6.innerText())
  await shot(page.getByTestId('home-quick'), 'refuse-390')
  // G6b D-817 '마지막 할 일 지워 줘' — 방금 한 일(다른 종류일 수 있다)을 되돌리지 않고 지우는 곳만 알려 준다
  const g6b = await quickSay('마지막 할 일 지워 줘')
  check("G6b '마지막 할 일 지워 줘' → 방금 한 일 되돌리기가 아니라 '지우기는 말로 하지 않아요' 안내(되돌렸어요 0)", (await g6b.getAttribute('data-kind')) === 'refuse' && /말로 하지 않아요/.test(await g6b.getByTestId('cmd-title').innerText()) && !/되돌렸어요/.test(await g6b.innerText()), await g6b.innerText())
  // G6c ~ G6e D-843 '어떻게 해 · 어디서 해' — 있는 기능 안내 글 한 장 · 지우는 법은 지우는 곳 안내 · 해도 되냐는 말은 바꾸지 않음
  const g6c = await quickSay('할 일은 어떻게 지워')
  check("G6c '할 일은 어떻게 지워' → 지우는 곳 안내 한 장('할 일을 눌러 연 창에서 해요' · [일정에서 보기])", (await g6c.getAttribute('data-kind')) === 'refuse' && /할 일을 눌러 연 창에서 해요/.test(await g6c.getByTestId('cmd-title').innerText()) && (await g6c.locator('[data-testid="cmd-link"][data-path="/ops/calendar"]').count()) === 1, await g6c.innerText())
  const g6d = await say('매출은 어떻게 적어')
  const g6dText = await g6d.innerText()
  check("G6d '매출은 어떻게 적어' → 매출 안내 글 한 장(기능 안내 글 그대로 · [매출 열기] · 말로 하는 길 '강의료 50만 원 매출로 적어 줘')", (await g6d.getAttribute('data-kind')) === 'guide' && (await g6d.getByTestId('cmd-title').innerText()).startsWith('매출 — ') && (await g6d.locator('[data-testid="cmd-link"][data-path="/money"]').count()) === 1 && /강의료 50만 원 매출로 적어 줘/.test(g6dText), g6dText)
  await shot(lastRun(), 'how-money-390')
  const scaleBefore = await page.evaluate(() => document.documentElement.style.fontSize || getComputedStyle(document.documentElement).fontSize)
  const g6e = await say('글자 크기는 어떻게 바꿔')
  const scaleAfter = await page.evaluate(() => document.documentElement.style.fontSize || getComputedStyle(document.documentElement).fontSize)
  check("G6e '글자 크기는 어떻게 바꿔' → 글자 크기 안내 한 장(글자는 그대로 · 말로 하는 길 '글자 크게 해 줘')", (await g6e.getAttribute('data-kind')) === 'guide' && (await g6e.getByTestId('cmd-title').innerText()).startsWith('글자 크기 — ') && scaleBefore === scaleAfter && /글자 크게 해 줘/.test(await g6e.innerText()), { scaleBefore, scaleAfter, text: await g6e.innerText() })
  const g7 = await quickSay('어제 택시비 2만 원 썼어')
  const g7stored0 = await stored('"name":"택시비"')
  check("G7 '어제 택시비 2만 원 썼어'(시킨 말 아님) → 바로 적지 않고 알아들은 것 + [쓴 돈으로 적기] 하나", !g7stored0 && (await g7.getByTestId('cmd-action').count()) === 1 && /쓴 돈으로 적기/.test(await g7.getByTestId('cmd-action').innerText()) && (await g7.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('20,000원')), await g7.innerText())
  await g7.getByTestId('cmd-action').click()
  await page.waitForFunction(() => !!document.querySelector('[data-testid="home-quick-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 })
  check('G8 누르면 → 쓴 돈 한 줄(택시비 · 20,000원) · [되돌리기]', (await stored('"name":"택시비"')) && (await page.getByTestId('home-quick-card').getByTestId('cmd-title').innerText()).includes('쓴 돈으로 적었어요'))
  // G8a D-849 '방금 넣은 할 일 지워 줘' — 방금 한 일은 비용 적기다 → 그 비용을 되돌리지 않고 무엇인지 알려 준다(전에는 택시비 줄이 지워졌다)
  const g8a = await quickSay('방금 넣은 할 일 지워 줘')
  check("G8a '방금 넣은 할 일 지워 줘'(방금 한 일은 비용 적기) → 택시비 줄 그대로 · \"방금 한 일은 '비용 적기 — 택시비' 예요\" 안내", (await stored('"name":"택시비"')) && /방금 한 일은 '비용 적기 — 택시비' 예요/.test(await g8a.getByTestId('cmd-title').innerText()), await g8a.getByTestId('cmd-title').innerText())
  // G8b D-845 쓴 돈을 기간 · 이름으로 묻기 — 방금 적은 택시비가 '어제 택시비' 한 장에(전에는 이번 달 전체 나간 돈)
  const g8b = await say('어제 택시비 얼마 썼어')
  const g8bTitle = await g8b.getByTestId('cmd-title').innerText()
  check("G8b '어제 택시비 얼마 썼어' → '어제 택시비 20,000원 — 1건' 한 장(그 줄 한 줄 · [매출 · 비용 열기]) — 이번 달 전체 숫자가 아님", (await g8b.getAttribute('data-kind')) === 'money' && /어제 택시비 20,000원 — 1건/.test(g8bTitle) && (await g8b.getByTestId('cmd-row').count()) === 1 && (await g8b.locator('[data-testid="cmd-link"][data-path="/money"]').count()) === 1, g8bTitle)
  await shot(lastRun(), 'spend-word-390')
  // 묻는 말을 사이에 넣으면 앞 판([되돌리기])은 접힌다 — 되돌리기는 말로('방금 거 취소해 줘' · 읽기만 한 물음은 방금 한 일이 아니다)
  const g9 = await quickSay('방금 거 취소해 줘')
  check("G9 묻는 말 뒤 '방금 거 취소해 줘' → 그 쓴 돈 줄이 지워짐(읽기만 한 물음은 되돌릴 일이 아니다)", (await g9.getByTestId('cmd-title').innerText()).includes('되돌렸어요') && !(await stored('"name":"택시비"')), await g9.getByTestId('cmd-title').innerText())
  // D-840 지난 날 — '지난주 금요일 회식비 20만 원 썼어' 는 오늘이 아니라 그 금요일 · 날짜 말이 이름에 남지 않는다
  const lastFri = (() => { const d = nowDate(); const day = new Date(d); day.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 3); return `${day.getMonth() + 1}/${day.getDate()}` })()
  const g9b = await quickSay('지난주 금요일 회식비 20만 원 썼어')
  const g9bRows = (await g9b.getByTestId('cmd-row').allInnerTexts()).map((r) => r.replace(/\s+/g, ' ').trim())
  check(`G9b '지난주 금요일 회식비 20만 원 썼어' → 이름은 '회식비' 만 · 날짜는 그 금요일(${lastFri} — 오늘이 아님) · 분류 식대`, g9bRows.includes('이름 회식비') && g9bRows.some((r) => r.includes(`${lastFri} ·`) && r.includes('식대')) && !(await stored('"name":"회식비"')), g9bRows)
  await shot(page.getByTestId('home-quick'), 'money-past-date-390')
  // D-840 돈 두 가지를 이어 말하면 — 한 가지씩(첫 판 + '이어서 할 말' 하나)
  await input.fill('택시비 2만 원이랑 점심값 만 원 썼어')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => { const box = document.querySelector('[data-testid="home-quick"]'); return !!box && (box.innerText ?? '').includes('택시비 2만 원 썼어') && box.getAttribute('data-busy') === '0' && !!box.querySelector('[data-testid="cmd-action"]') }, null, { timeout: 10000 })
  const queue = page.getByTestId('home-ask-queue-say')
  const g9cRows = (await page.getByTestId('home-quick-card').getByTestId('cmd-row').allInnerTexts()).map((r) => r.replace(/\s+/g, ' ').trim())
  check("G9c '택시비 2만 원이랑 점심값 만 원 썼어' → 첫 판은 택시비 20,000원만(이름이 뒤섞이지 않음) · '이어서 할 말' 에 점심값 한 줄", g9cRows.includes('이름 택시비') && g9cRows.some((r) => r.includes('20,000원')) && (await queue.count()) === 1 && /점심값/.test(await queue.first().innerText()), { g9cRows, queue: await queue.allInnerTexts() })
  await shot(page.getByTestId('home-ask'), 'money-two-390')
  await queue.first().click()
  await page.waitForFunction(() => { const box = document.querySelector('[data-testid="home-quick"]'); return !!box && (box.innerText ?? '').includes('점심값') && box.getAttribute('data-busy') === '0' && !!box.querySelector('[data-testid="cmd-action"]') }, null, { timeout: 10000 })
  const g9dRows = (await page.getByTestId('home-quick-card').getByTestId('cmd-row').allInnerTexts()).map((r) => r.replace(/\s+/g, ' ').trim())
  check('G9d [이어서 할 말] 을 누르면 → 점심값 10,000원 판 · 아무것도 아직 적히지 않음(둘 다 한 번 눌러야 적힌다)', g9dRows.includes('이름 점심값') && g9dRows.some((r) => r.includes('10,000원')) && (await queue.count()) === 0 && !(await stored('"name":"점심값"')) && !(await stored('"name":"택시비"')), g9dRows)
  // G10 D-818 '커피값 5천 원 적어 줘' — '비용으로' 를 안 붙여도 쓴 돈으로 알아듣고 한 번 누르게(바로 적지 않음)
  const g10 = await quickSay('커피값 5천 원 적어 줘')
  const g10stored0 = await stored('"name":"커피값"')
  check("G10 '커피값 5천 원 적어 줘' → 바로 적지 않고 [쓴 돈으로 적기] 하나 · 5,000원", !g10stored0 && (await g10.getByTestId('cmd-action').count()) === 1 && /쓴 돈으로 적기/.test(await g10.getByTestId('cmd-action').innerText()) && (await g10.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('5,000원')), await g10.innerText())
  await g10.getByTestId('cmd-action').click()
  await page.waitForFunction(() => !!document.querySelector('[data-testid="home-quick-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 })
  const g10stored1 = await stored('"name":"커피값"')
  await page.getByTestId('home-quick-card').getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-quick"]'), null, { timeout: 10000 })
  check('G11 누르면 적힘 → [되돌리기] → 그 줄 지워짐', g10stored1 && !(await stored('"name":"커피값"')))

  // CP1 ~ CP5 D-831 한 마디에 두 가지 일 — 마디마다 같은 길로 차례로(판이 다르면 같이 보이고 · 같은 판을 또 쓰는 마디는 '이어서 할 말' 로 한 번 누르게)
  await input.fill('주차비 3천 원 비용으로 적고 내일 오전 10시 세무사 통화 일정에 넣어 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => {
    const quick = document.querySelector('[data-testid="home-quick"]')
    const cmd = document.querySelector('[data-testid="home-ask-cmd"]')
    return !!quick && quick.getAttribute('data-busy') === '0' && !!quick.querySelector('[data-testid="cmd-undo"]') && !!cmd
  }, null, { timeout: 10000 })
  const cpQuick = await page.getByTestId('home-quick').innerText()
  const cpTodo = await page.getByTestId('home-ask-cmd').innerText()
  check(
    "CP1 '주차비 3천 원 비용으로 적고 내일 오전 10시 세무사 통화 일정에 넣어 줘' → 두 판이 같이: 쓴 돈 판(주차비 · 3,000원 · [되돌리기]) + 넣을 할 일 판(세무사 통화) — 할 일에 '주차비' 가 섞이지 않음",
    cpQuick.includes('주차비 3천 원 비용으로 적어 줘') && cpQuick.includes('3,000원') && (await stored('"name":"주차비"')) && cpTodo.includes('세무사 통화') && !cpTodo.includes('주차비') && (await page.getByTestId('home-ask-queue').count()) === 0,
    { parts: [cpQuick.includes('주차비 3천 원 비용으로 적어 줘'), cpQuick.includes('3,000원'), await stored('"name":"주차비"'), cpTodo.includes('세무사 통화'), !cpTodo.includes('주차비'), await page.getByTestId('home-ask-queue').count()], cpTodo },
  )
  check('CP2 두 판이 떠도 넘침 0', (await overflowX(page)) <= 0)
  await page.getByTestId('home-quick-card').getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-quick"]'), null, { timeout: 10000 })
  if (await page.getByTestId('home-ask-cmd-undo').count()) await page.getByTestId('home-ask-cmd-undo').click()
  else if (await page.getByTestId('home-ask-cmd-cancel').count()) await page.getByTestId('home-ask-cmd-cancel').click()
  await page.waitForTimeout(300)
  // 묻는 말 둘 — 결과 한 장이 두 장
  const runs0 = await page.getByTestId('home-ask-run').count()
  await input.fill('오늘 일정 알려 주고 한솔테크 전화번호도 알려 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction((n) => {
    const runs = [...document.querySelectorAll('[data-testid="home-ask-run"]')]
    return runs.length >= Math.min(4, n + 2) && runs.slice(-2).every((r) => !!r.querySelector('[data-testid="cmd-result"]'))
  }, runs0, { timeout: 10000 })
  const cpRuns = await page.getByTestId('home-ask-run').allInnerTexts()
  const cpLast2 = cpRuns.slice(-2)
  check(
    "CP3 '오늘 일정 알려 주고 한솔테크 전화번호도 알려 줘' → 결과 두 장(일정 한 장 + 업체 한 줄 010-2345-6789) · 내 말풍선은 마디마다",
    cpLast2[0].includes('오늘 일정 알려 줘') && cpLast2[1].includes('한솔테크 전화번호') && cpLast2[1].includes('010-2345-6789'),
    cpLast2.map((x) => x.slice(0, 80)),
  )
  // 같은 판을 두 번 써야 하는 말 — 첫 마디만 하고 나머지는 '이어서 할 말'
  await input.fill('주차비 3천 원 비용으로 적고 통행료 2천 원 비용으로 적어 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => { const q = document.querySelector('[data-testid="home-quick"]'); return !!q && q.getAttribute('data-busy') === '0' && !!q.querySelector('[data-testid="cmd-undo"]') && !!document.querySelector('[data-testid="home-ask-queue-say"]') }, null, { timeout: 10000 })
  const nextSay = await page.getByTestId('home-ask-queue-say').innerText()
  check("CP4 같은 판을 또 쓰는 마디는 '이어서 할 말' 로 남음(주차비는 적힘 · 통행료는 아직)", (await stored('"name":"주차비"')) && !(await stored('"name":"통행료"')) && nextSay.includes('통행료 2천 원 비용으로 적어 줘') && ((await page.getByTestId('home-ask-queue-say').boundingBox())?.height ?? 0) >= 39.5, nextSay)
  await page.getByTestId('home-ask-queue-say').click()
  await page.waitForFunction(() => { const q = document.querySelector('[data-testid="home-quick"]'); return !!q && (q.innerText ?? '').includes('통행료') && q.getAttribute('data-busy') === '0' && !!q.querySelector('[data-testid="cmd-undo"]') }, null, { timeout: 10000 })
  check("CP5 '이어서 할 말' 을 누르면 그 말을 함(통행료 적힘) · 줄은 사라짐", (await stored('"name":"통행료"')) && (await page.getByTestId('home-ask-queue').count()) === 0, { stored: await stored('"name":"통행료"'), next: await page.getByTestId('home-ask-queue').count(), quick: (await page.getByTestId('home-quick').innerText()).slice(0, 200) })
  await page.getByTestId('home-quick-card').getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-quick"]'), null, { timeout: 10000 })

  // YN1 ~ YN3 D-834 말로 끝까지 — 한 번 누르는 판에 '응'(그 단추) · '아니'(판 닫기) · 판이 없으면 '취소' 는 예전처럼 되돌리기
  const ynAi = homeAi
  await quickSay('커피값 5천 원 적어 줘')
  const ynBefore = await stored('"name":"커피값"')
  await input.fill('응')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => !!document.querySelector('[data-testid="home-quick-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 })
  check("YN1 '커피값 5천 원 적어 줘' → [쓴 돈으로 적기] 판 → '응' 이라고 말하면 적힘(누르지 않아도) · AI 0", !ynBefore && (await stored('"name":"커피값"')) && homeAi === ynAi)
  await page.getByTestId('home-quick-card').getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-quick"]'), null, { timeout: 10000 })
  await quickSay('커피값 5천 원 적어 줘')
  await input.fill('아니')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-quick"]'), null, { timeout: 10000 })
  check("YN2 그 판에 '아니' → 적지 않고 판만 닫힘 · AI 0", !(await stored('"name":"커피값"')) && homeAi === ynAi)
  await input.fill('금요일 변리사 상담')
  await page.getByTestId('home-ask-send').click()
  await page.getByTestId('home-ask-cmd-save').waitFor({ timeout: 10000 })
  await input.fill('넣어 줘')
  await page.getByTestId('home-ask-send').click()
  await page.getByTestId('home-ask-cmd-undo').waitFor({ timeout: 10000 })
  check("YN3 말끝 없는 약속('금요일 변리사 상담') 판 → '넣어 줘' → 일정에 들어감", (await stored('변리사 상담')) && homeAi === ynAi)
  await page.getByTestId('home-ask-cmd-undo').click()
  await page.waitForTimeout(400)
  if (await page.getByTestId('home-ask-cmd-cancel').count()) await page.getByTestId('home-ask-cmd-cancel').click()

  // FU1 ~ FU3 D-833 이어 묻기 — 앞 말의 업체 · 때를 이어받는다(내 말풍선에 온전한 말로 보인다)
  await say('한솔테크 전화번호 뭐야')
  const fu1 = await say('주소는?')
  check("FU1 '한솔테크 전화번호 뭐야' 다음 '주소는?' → 내 말풍선 '한솔테크(주) 주소는?' · 그 업체 주소 한 줄", (await lastRun().getByTestId('home-ask-run-q').innerText()).includes('한솔테크(주) 주소는?') && (await fu1.getByTestId('cmd-title').innerText()).includes('한솔테크') && (await fu1.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('주소')), await fu1.innerText())
  await say('오늘 일정 뭐 있어')
  await input.fill('내일은?')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => { const runs = document.querySelectorAll('[data-testid="home-ask-run"]'); const last = runs[runs.length - 1]; return !!last && (last.querySelector('[data-testid="home-ask-run-q"]')?.textContent ?? '').includes('내일 일정 뭐 있어') && !!last.querySelector('[data-testid="cmd-result"]') }, null, { timeout: 10000 })
  check("FU2 '오늘 일정 뭐 있어' 다음 '내일은?' → '내일 일정 뭐 있어' 로 일정 한 장", (await lastRun().getByTestId('cmd-result').getAttribute('data-kind')) === 'schedule' && /내일/.test(await lastRun().getByTestId('cmd-title').innerText()), await lastRun().innerText())
  // 바꾸는 말은 이어받지 않는다 — '한솔테크 전화번호 뭐야' 다음 '메모해 줘 …' 는 업체 없는 메모
  await say('한솔테크 전화번호 뭐야')
  const fu3 = await quickSay('메모해 줘 내일 은행 가기')
  check("FU3 묻는 말 다음의 '메모해 줘 …' 는 그 업체에 적지 않는다(업체 없는 메모)", !(await fu3.innerText()).includes('한솔테크'), await fu3.innerText())
  await page.getByTestId('home-quick-card').getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-quick"]'), null, { timeout: 10000 })

  // FU4 ~ FU6 D-857 이어 묻기 넓히기 — 갈래만 · 낱말만 물은 업체 일 · 메뉴 화면을 여는 말은 업체 화면으로 끌고 가지 않는다
  const fuAi = homeAi
  // 이어 묻는 말은 내 말풍선에 고친 말로 보인다 — 그 말을 기다린다
  const sayAs = async (text, shown) => {
    await input.fill(text)
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction((t) => { const runs = document.querySelectorAll('[data-testid="home-ask-run"]'); const last = runs[runs.length - 1]; return !!last && (last.querySelector('[data-testid="home-ask-run-q"]')?.textContent ?? '').includes(t) && !!last.querySelector('[data-testid="cmd-result"]') }, shown, { timeout: 10000 })
    return lastRun().getByTestId('cmd-result')
  }
  await say('이번 달 식비 얼마 썼어')
  const fu4 = await sayAs('교통비는?', '이번 달 교통비 얼마 썼어')
  check("FU4 '이번 달 식비 얼마 썼어' 다음 '교통비는?' → 내 말풍선 '이번 달 교통비 얼마 썼어' · 돈 한 장(AI 0)", (await lastRun().getByTestId('home-ask-run-q').innerText()).includes('이번 달 교통비 얼마 썼어') && (await fu4.getAttribute('data-kind')) === 'money' && homeAi === fuAi, await lastRun().innerText())
  await say('한솔테크 전화번호 뭐야')
  const fu5 = await sayAs('돈은?', '한솔테크(주) 받을 돈')
  check("FU5 '한솔테크 전화번호 뭐야' 다음 '돈은?' → 그 업체 받을 돈 한 줄(AI 0)", (await lastRun().getByTestId('home-ask-run-q').innerText()).includes('한솔테크(주) 받을 돈') && /한솔테크.*받을 돈/.test(await fu5.getByTestId('cmd-title').innerText()) && homeAi === fuAi, await lastRun().innerText())
  await say('한솔테크 전화번호 뭐야')
  await input.fill('설정 열어 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/settings/, { timeout: 10000 }).catch(() => {})
  const fu6 = page.url()
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  check("FU6 업체를 물은 뒤 '설정 열어 줘' → 그 업체 화면이 아니라 설정 화면", /\/settings/.test(fu6) && !/\/ops\/clients\//.test(fu6), fu6)

  // FU7 ~ FU9 D-863 고쳐 말하기 — '아니 다움에너지 · 오늘 말고 내일 · 식비 말고 교통비' 는 앞 물음에서 그것만 고친 말 · '아니 그 번호가 아니야' 는 이어받지 않는다
  const fxAi = homeAi
  await say('한솔테크 전화번호 뭐야')
  const fu7 = await sayAs('아니 다움에너지', '다움에너지 전화번호 뭐야')
  const fu7Title = await fu7.getByTestId('cmd-title').innerText()
  check("FU7 '한솔테크 전화번호 뭐야' 다음 '아니 다움에너지' → 내 말풍선 '다움에너지 전화번호 뭐야' · 그 업체 한 줄(AI 0)", fu7Title.includes('다움에너지') && !fu7Title.includes('한솔테크') && homeAi === fxAi, fu7Title)
  await shot(page, 'fu7-fix-client-390')
  await say('오늘 일정 뭐 있어')
  const fu8 = await sayAs('오늘 말고 내일', '내일 일정 뭐 있어')
  const fu8Kind = await fu8.getAttribute('data-kind')
  const fu8Title = await fu8.getByTestId('cmd-title').innerText()
  await say('이번 달 식비 얼마 썼어')
  const fu8b = await sayAs('식비 말고 교통비', '이번 달 교통비 얼마 썼어')
  const fu8bKind = await fu8b.getAttribute('data-kind')
  check("FU8 '오늘 일정 뭐 있어' 다음 '오늘 말고 내일' → 내일 일정 한 장 · '식비 얼마 썼어' 다음 '식비 말고 교통비' → 교통비 돈 한 장(AI 0)", fu8Kind === 'schedule' && /내일/.test(fu8Title) && fu8bKind === 'money' && homeAi === fxAi, `${fu8Kind} · ${fu8Title} · ${fu8bKind}`)
  // 따지는 말은 고친 말이 아니다 — 앞 업체에 붙여 업체 한 줄을 다시 내지 않는다(전에는 '한솔테크(주) 아니 그 번호가 아니야' 로 이어받았다)
  await say('한솔테크 전화번호 뭐야')
  //   규칙 한 장이 아니라 보통 물음으로 간다 — 보낸 물음에 앞 업체 이름이 붙지 않았는지 본다
  const fu9Sent = aiBodies.length
  await input.fill('아니 그 번호가 아니야')
  await page.getByTestId('home-ask-send').click()
  const fu9Deadline = Date.now() + 15000
  while (aiBodies.length === fu9Sent && Date.now() < fu9Deadline) await page.waitForTimeout(200)
  const fu9Body = aiBodies.length > fu9Sent ? aiBodies[aiBodies.length - 1] : ''
  check("FU9 '아니 그 번호가 아니야' 는 이어받지 않는다 — 한 말 그대로 보통 물음으로(앞 업체 이름을 붙여 업체 한 줄을 다시 내지 않음)", fu9Body.includes('아니 그 번호가 아니야') && !fu9Body.includes('한솔테크(주) 아니'), fu9Body.slice(0, 200) || '보통 물음으로 가지 않음')
  await page.waitForTimeout(800)

  // PL1 ~ PL3 D-835 존댓말도 반말과 똑같이 — '알려 주시겠어요 · 얼마인가요' 는 같은 한 장 · '썼습니다' → 판 → '네 적어 주세요' → 적힘 · '끝났나요?'(묻는 말)는 끝내지 않는다
  const plAi = homeAi
  const pl1Kind = await (await say('오늘 일정 좀 알려 주시겠어요?')).getAttribute('data-kind')
  const pl1b = await say('한솔테크 전화번호가 뭔가요')
  check("PL1 '오늘 일정 좀 알려 주시겠어요?' → 일정 한 장 · '한솔테크 전화번호가 뭔가요' → 그 업체 한 줄(AI 0)", pl1Kind === 'schedule' && (await pl1b.getByTestId('cmd-title').innerText()).includes('한솔테크') && homeAi === plAi, `${pl1Kind} · ${await pl1b.innerText()}`)
  await quickSay('세차비 만 오천 원 썼습니다')
  const plBefore = await stored('"name":"세차비"')
  await input.fill('네 적어 주세요')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => !!document.querySelector('[data-testid="home-quick-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 })
  check("PL2 '세차비 만 오천 원 썼습니다' → [쓴 돈으로 적기] 판 → '네 적어 주세요' → 15,000원 적힘(AI 0)", !plBefore && (await stored('"name":"세차비"')) && (await stored('"amount":15000')) && homeAi === plAi)
  await page.getByTestId('home-quick-card').getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-quick"]'), null, { timeout: 10000 })
  const plTodos = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => /journal/i.test(k)).map((k) => localStorage.getItem(k))))
  const plTurns = await page.getByTestId('home-ask-turn').count()
  await input.fill('잔금 청구 끝났나요?')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="home-ask-turn"]').length > n, plTurns, { timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(600)
  const plTodosAfter = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => /journal/i.test(k)).map((k) => localStorage.getItem(k))))
  check("PL3 '잔금 청구 끝났나요?'(묻는 말) → 할 일을 끝내지 않는다(기록 그대로 · 끝냄 판 0)", plTodos === plTodosAfter && (await page.getByTestId('todo-edit-card').count()) === 0, plTodosAfter.slice(0, 200))

  // DW1 · DW2 D-837 말로 넣은 할 일이 맞는 날짜로 — '사흘 뒤 …' · '20일(다음 달일 수도) …' 이 오늘이 아니라 그날로
  {
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const nowD = nowDate()
    const in3 = iso(new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate() + 3))
    const d17 = nowD.getDate() <= 17 ? new Date(nowD.getFullYear(), nowD.getMonth(), 17) : new Date(nowD.getFullYear(), nowD.getMonth() + 1, 17)
    const dueOf = (word) => page.evaluate((w) => (JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((e) => String(e.content ?? '').includes(w)) ?? {}).dueDate ?? '', word)
    const putTodo = async (text) => {
      await input.fill(text)
      await page.getByTestId('home-ask-send').click()
      await page.waitForFunction(() => !!document.querySelector('[data-testid="home-ask-cmd-save"], [data-testid="home-ask-cmd-undo"]'), null, { timeout: 10000 })
      if (await page.getByTestId('home-ask-cmd-save').count()) await page.getByTestId('home-ask-cmd-save').click()
      await page.getByTestId('home-ask-cmd-undo').waitFor({ timeout: 10000 })
    }
    await putTodo('사흘 뒤 은행 다녀오기 일정에 넣어 줘')
    const due1 = await dueOf('은행 다녀오기')
    check(`DW1 '사흘 뒤 은행 다녀오기 일정에 넣어 줘' → 기한 = 사흘 뒤(${in3}) · 오늘로 들어가지 않는다 · 내용에 '사흘 뒤' 가 남지 않는다`, due1 === in3 && !(await stored('사흘 뒤 은행')), due1)
    await page.getByTestId('home-ask-cmd-undo').click()
    await page.waitForTimeout(400)
    await putTodo('17일에 보험 서류 내기 넣어 줘')
    const due2 = await dueOf('보험 서류 내기')
    check(`DW2 '17일에 보험 서류 내기 넣어 줘' → 기한 = 다가오는 17일(${iso(d17)})`, due2 === iso(d17), due2)
    await page.getByTestId('home-ask-cmd-undo').click()
    await page.waitForTimeout(400)
    // DW3 D-844 이름으로 부르는 날 · 달 끝 — '크리스마스에 …' · '다음 달 말에 …' 이 오늘이 아니라 그날로(날짜 말은 내용에 안 남음)
    const xmas = nowD.getMonth() === 11 && nowD.getDate() > 25 ? `${nowD.getFullYear() + 1}-12-25` : `${nowD.getFullYear()}-12-25`
    await putTodo('크리스마스에 가족 모임 일정에 넣어 줘')
    const due3 = await dueOf('가족 모임')
    check(`DW3 '크리스마스에 가족 모임 일정에 넣어 줘' → 기한 = 다가오는 12월 25일(${xmas}) · 내용에 '크리스마스' 가 남지 않는다(전에는 오늘로 들어감)`, due3 === xmas && !(await stored('크리스마스 가족 모임')), due3)
    await page.getByTestId('home-ask-cmd-undo').click()
    await page.waitForTimeout(400)
    const nextEnd = iso(new Date(nowD.getFullYear(), nowD.getMonth() + 2, 0))
    await putTodo('다음 달 말에 분기 결산 일정에 넣어 줘')
    const due4 = await dueOf('분기 결산')
    check(`DW4 '다음 달 말에 분기 결산 일정에 넣어 줘' → 기한 = 다음 달 마지막 날(${nextEnd})`, due4 === nextEnd, due4)
    await page.getByTestId('home-ask-cmd-undo').click()
    await page.waitForTimeout(400)
    if (await page.getByTestId('home-ask-cmd-cancel').count()) await page.getByTestId('home-ask-cmd-cancel').click()
  }

  // CT1 · SC1 D-844 세금 낱말이 주제인 콘텐츠 → 절세 설계 화면이 아니라 그 주제의 초안 · '이번 달 일정' → 이번 달(오늘만이 아님)
  {
    const ct1 = await say('퇴직금 절세 릴스 대본 써 줘')
    const ct1text = await ct1.innerText()
    check("CT1 '퇴직금 절세 릴스 대본 써 줘' → 절세 설계 화면으로 가지 않고 그 주제의 초안 한 장(알아들은 것에 주제 '퇴직금 절세')", (await ct1.getAttribute('data-kind')) === 'content' && /퇴직금 절세/.test(ct1text) && !/\/tools\/tax/.test(page.url()), ct1text.slice(0, 200))
    await shot(lastRun(), 'content-taxtopic-390')
    const sc1 = await say('이번 달 일정 보여 줘')
    check("SC1 '이번 달 일정 보여 줘' → 일정 한 장(제목에 '이번 달' — 전에는 오늘 일정)", (await sc1.getAttribute('data-kind')) === 'schedule' && (await sc1.getByTestId('cmd-title').innerText()).includes('이번 달'), await sc1.getByTestId('cmd-title').innerText())
  }

  // K1 ~ K3 D-781 말로 세금 계산기 돌리기 — 계산기 자신의 식 · 같은 값으로 계산기 열기
  const k1 = await say('가지급금 3억이면 손실 얼마야')
  const k1rows = await k1.getByTestId('cmd-row').allInnerTexts()
  check("K1 '가지급금 3억이면 손실 얼마야' → 가지급금 손실 한 장(연간 손실 · 누적손실 줄 · 기본 가정 한 줄) · AI 0", (await k1.getAttribute('data-kind')) === 'calc-loan' && (await k1.getByTestId('cmd-title').innerText()).startsWith('가지급금 3억원') && k1rows.some((r) => r.includes('누적손실')) && k1rows.some((r) => r.includes('62,652,000원')) && /인정이자율/.test(await k1.getByTestId('cmd-notes').innerText()) && !aiBodies.some((b) => b.includes('가지급금')) && (await overflowX(page)) <= 0, k1rows)
  await shot(k1, 'calc-loan-390')
  const k2 = await say('퇴직금 5억 근속 20년이면 세금 얼마야')
  check("K2 '퇴직금 5억 근속 20년이면 세금 얼마야' → 퇴직소득세 한 장(근속연수 20년 · 납부 세액 · 실세율)", (await k2.getAttribute('data-kind')) === 'calc-retire' && (await k2.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('근속연수') && r.includes('20년')) && /납부 세액/.test(await k2.getByTestId('cmd-title').innerText()), await k2.getByTestId('cmd-title').innerText())
  await page.getByTestId('home-ask-run').nth(-2).locator('[data-testid="cmd-link"][data-path="/tools/tax?m=calc&c=t1"]').click()
  await page.waitForURL(/\/tools\/tax/, { timeout: 10000 })
  const principal = await page.locator('#g_principal').inputValue({ timeout: 10000 }).catch(() => '')
  check('K3 [가지급금 손실계산기에서 보기] → 계산기가 말한 원금(3억)으로 열림 — 화면 숫자 = 결과 한 장', principal.replace(/\D/g, '') === '300000000' && (await page.locator('body').innerText()).includes('62,652,000'), principal)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()

  // G10 D-779 '계약 완료로 옮겨 줘' → 저장하지 않고 영업 보드의 계약 완료 창
  const miraeStatus = (await clientOf('cli_mirae'))?.status
  await input.fill('미래바이오랩 계약 완료로 옮겨 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/sales\/board/, { timeout: 10000 })
  const closeOk = await page.getByTestId('contract-close').waitFor({ timeout: 10000 }).then(() => true).catch(() => false)
  check("G10 '미래바이오랩 계약 완료로 옮겨 줘' → 영업 보드에서 그 업체 계약 완료 창이 바로(저장은 사람이 — 아직 계약 전 그대로) · 주소 값은 지워짐", closeOk && (await clientOf('cli_mirae'))?.status === miraeStatus && !page.url().includes('close='), page.url())
  await shot(page, 'contract-close-390')
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  // G11 D-780 [+] 로 업체를 골라 두면 이름을 말하지 않아도 그 업체 일
  await page.getByTestId('home-ask-plus').click()
  await page.getByTestId('home-ask-pick-open').click()
  await page.getByTestId('home-ask-pick').selectOption('cli_hansol')
  await page.getByTestId('home-ask-pinned').waitFor({ timeout: 5000 })
  const g11 = await say('전화번호 뭐야')
  const g11b = await say('이번 달 매출 얼마야')
  check("G11 업체를 골라 둔 채 '전화번호 뭐야' → 그 업체 전화 한 줄 · '이번 달 매출 얼마야' 는 그대로 돈 한 장", (await page.getByTestId('home-ask-run').nth(-2).getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('010-2345-6789')) && (await g11b.getAttribute('data-kind')) === 'money' && !!g11, await g11b.getByTestId('cmd-title').innerText())
  await page.getByTestId('home-ask-pinned').getByRole('button').click()

  // DS1 ~ DS6 D-783 말로 설계서 · D-784 고객 목록 묻기 · D-785 영업 현황
  const aiBefore = aiBodies.length
  const d1 = await say('한솔테크 청년 2명 뽑으면 얼마 받아')
  const d1title = await d1.getByTestId('cmd-title').innerText()
  const d1rows = await d1.getByTestId('cmd-row').allInnerTexts()
  const d1amount = /약 [\d,]+만원/.exec(d1title)?.[0] ?? ''
  check("DS1 '한솔테크 청년 2명 뽑으면 얼마 받아' → 설계서 한 장(1년 안에 받을 수 있는 돈 · 고용지원금 · 통합고용세액공제 · 진행 순서) · AI 0 · 넘침 0", (await d1.getAttribute('data-kind')) === 'design' && /청년 2명 채용 — 1년 안에 받을 수 있는 돈 약 [\d,]+만원/.test(d1title) && d1rows.some((r) => r.includes('고용지원금')) && d1rows.some((r) => r.includes('통합고용세액공제')) && d1rows.some((r) => /^1\. /.test(r.trim())) && aiBodies.length === aiBefore && (await overflowX(page)) <= 0, { d1title, d1rows })
  await shot(d1, 'design-390')
  await d1.locator('[data-testid="cmd-link"][data-path="/ops/clients/cli_hansol?tab=smart&plan=hire-youth&n=2"]').click()
  await page.waitForURL(/\/ops\/clients\/cli_hansol/, { timeout: 10000 })
  const planBody = page.locator('[data-testid="plan-body"][data-plan="hire-youth"][data-count="2"]')
  const planOk = await planBody.waitFor({ timeout: 10000 }).then(() => true).catch(() => false)
  await page.waitForFunction(() => !location.search.includes('plan='), null, { timeout: 5000 }).catch(() => {})
  check('DS2 [설계서에서 보기] → 그 업체 화면에서 청년 채용 · 2명 설계서가 펼쳐진 채 · 한 장의 금액 = 화면의 금액 · 주소 값은 지워짐', planOk && d1amount !== '' && (await page.getByTestId('situation-plan').innerText()).includes(d1amount) && !page.url().includes('plan='), { url: page.url(), d1amount })
  await shot(page, 'design-open-390')
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  const d3 = await say('받을 돈 있는 업체 어디야')
  const d3title = await d3.getByTestId('cmd-title').innerText()
  const d3rows = await d3.getByTestId('cmd-row').allInnerTexts()
  check("DS3 '받을 돈 있는 업체 어디야' → 업체 목록 한 장(업체 이름 · 금액 · 합계) · 돈 한 장이 아님 · 사람 이름 · 전화 0", (await d3.getAttribute('data-kind')) === 'client-list' && /받을 돈이 있는 업체 \d+곳 · 모두 [\d,]+원/.test(d3title) && d3rows.length >= 1 && d3rows.every((r) => /원/.test(r)) && !/010-|김대표/.test(await d3.innerText()) && (await overflowX(page)) <= 0, { d3title, d3rows })
  await shot(d3, 'list-unpaid-390')
  const d3count = Number(/업체 (\d+)곳/.exec(d3title)?.[1] ?? 0)
  await d3.locator('[data-testid="cmd-link"][data-path="/ops/clients?filter=unpaid"]').click()
  await page.waitForURL(/\/ops\/clients\?filter=unpaid/, { timeout: 10000 })
  await page.waitForFunction(() => document.querySelector('select[aria-label="업체 보기 조건"]')?.value === 'unpaid', null, { timeout: 10000 }).catch(() => {})
  const viewValue = await page.evaluate(() => document.querySelector('select[aria-label="업체 보기 조건"]')?.value ?? '')
  const shownCards = await page.getByTestId('client-card').count()
  check('DS4 [고객 관리에서 보기] → 고객 관리가 그 보기(못 받은 돈 있음)로 열림 · 보이는 업체 수 = 한 장의 수', viewValue === 'unpaid' && (shownCards === 0 || shownCards === d3count), { viewValue, shownCards, d3count })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  const d5 = await say('영업 현황 알려 줘')
  const d5title = await d5.getByTestId('cmd-title').innerText()
  check("DS5 '영업 현황 알려 줘' → 진행 중 n곳 · 칸마다 몇 곳 · 이번 달 계약 · [영업 보드 열기]", (await d5.getAttribute('data-kind')) === 'client-list' && /진행 중인 영업 \d+곳 · 이번 달 계약 \d+곳/.test(d5title) && (await d5.locator('[data-testid="cmd-link"][data-path="/sales/board"]').count()) === 1 && (await overflowX(page)) <= 0, d5title)
  await shot(d5, 'sales-status-390')
  const d6 = await say('서류 덜 받은 업체 어디야')
  const d6title = await d6.getByTestId('cmd-title').innerText()
  check("DS6 '서류 덜 받은 업체 어디야' → 목록 한 장(있으면 '받은 n/m · k일째' · 없으면 없다고 — 지어내지 않음) · [고객 관리에서 보기] 는 '서류 덜 받음' 보기", (await d6.getAttribute('data-kind')) === 'client-list' && (/서류를 덜 받은 업체 \d+곳/.test(d6title) || /없어요/.test(d6title)) && (await d6.locator('[data-testid="cmd-link"][data-path="/ops/clients?filter=docs"]').count()) === 1, d6title)

  // DT1 ~ DT4 D-786 말로 기한 · 챙길 고객 · 계약 기간 · D-787 지원사업
  const t1 = await say('놓치면 끝나는 기한 뭐 있어')
  const t1title = await t1.getByTestId('cmd-title').innerText()
  check("DT1 '놓치면 끝나는 기한 뭐 있어' → 마감 · 기한 한 장(14일 안 n건 또는 없다고 — 지어내지 않음) · [일정 열기] · AI 0", (await t1.getAttribute('data-kind')) === 'client-list' && (/14일 안 마감 · 기한 \d+건/.test(t1title) || /없어요/.test(t1title)) && (await t1.locator('[data-testid="cmd-link"][data-path="/ops/calendar"]').count()) === 1 && (await overflowX(page)) <= 0, t1title)
  await shot(t1, 'deadline-390')
  const t2 = await say('챙길 고객 누구야')
  const t2title = await t2.getByTestId('cmd-title').innerText()
  check("DT2 '챙길 고객 누구야' → 오늘 화면 안부 칸과 같은 목록 한 장(n곳 또는 없다고)", (await t2.getAttribute('data-kind')) === 'client-list' && (/챙길 계약 고객 \d+곳/.test(t2title) || /없어요/.test(t2title)), t2title)
  const t3 = await say('한솔테크 계약 언제 끝나')
  check("DT3 '한솔테크 계약 언제 끝나' → 업체 한 줄(계약 끝나는 날 — 계약 칸과 같은 글 또는 '안 적었어요')", (await t3.getAttribute('data-kind')) === 'client-info' && (await t3.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('계약 끝나는 날')), await t3.getByTestId('cmd-row').allInnerTexts())
  const t4 = await say('한솔테크에 맞는 지원사업 뭐 있어')
  const t4title = await t4.getByTestId('cmd-title').innerText()
  check("DT4 '한솔테크에 맞는 지원사업 뭐 있어' → 지원사업 한 장(맞는 공고 n건 · 없으면 없다고 · 공고를 안 받아 왔으면 그렇게) · 지원사업 화면으로 · 금액 0", (await t4.getAttribute('data-kind')) === 'grants' && (/맞는 공고 — 조건 맞음 \d+건/.test(t4title) || /없어요/.test(t4title)) && (await t4.locator('[data-testid="cmd-link"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-path') ?? ''))).some((p) => p.startsWith('/grants')) && !/만원|억원/.test((await t4.getByTestId('cmd-row').allInnerTexts()).join(' ')) && (await overflowX(page)) <= 0, t4title)
  await shot(t4, 'grants-390')

  // FN1 ~ FN6 D-789 모듈을 그 업체로 · D-790 화면 안내를 말로 · D-791 한 일 한 장 · D-792 회사 정보 · 정기 결제
  const aiFn = aiBodies.length
  const fn1 = await say('일정 화면은 뭐 하는 곳이야')
  const fn1title = await fn1.getByTestId('cmd-title').innerText()
  check("FN1 '일정 화면은 뭐 하는 곳이야' → 일정 목록이 아니라 화면 안내 한 장(메뉴 안내 글 · 왜 · 쓰면) · [일정 열기] · [사용법 안내에서 보기] · AI 0", (await fn1.getAttribute('data-kind')) === 'guide' && fn1title.startsWith('일정 — ') && (await fn1.getByTestId('cmd-row').count()) === 2 && (await fn1.locator('[data-testid="cmd-link"][data-path="/ops/calendar"]').count()) === 1 && (await fn1.locator('[data-testid="cmd-link"][data-path="/guide?m=calendar"]').count()) === 1 && aiBodies.length === aiFn && (await overflowX(page)) <= 0, fn1title)
  await shot(fn1, 'guide-390')
  const fn2 = await say('이번 주 한 일 정리해 줘')
  const fn2title = await fn2.getByTestId('cmd-title').innerText()
  check("FN2 '이번 주 한 일 정리해 줘' → 그 주 기록 한 장(n건 · 끝낸 할 일 수 또는 '아직 없어요') · AI 0", (await fn2.getAttribute('data-kind')) === 'week' && (/이번 주 기록 \d+건 — 끝낸 할 일 \d+건/.test(fn2title) || /아직 없어요/.test(fn2title)) && aiBodies.length === aiFn, fn2title)
  const fn3 = await say('한솔테크 직원 몇 명이야')
  check("FN3 '한솔테크 직원 몇 명이야' → 업체 한 줄(직원 수 — 모듈이 쓰는 값 또는 '안 적었어요')", (await fn3.getAttribute('data-kind')) === 'client-info' && (await fn3.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('직원 수')), await fn3.getByTestId('cmd-row').allInnerTexts())
  const fn4 = await say('정기 결제 뭐 있어')
  const fn4title = await fn4.getByTestId('cmd-title').innerText()
  check("FN4 '정기 결제 뭐 있어' → 정기 결제 한 장(n개 · 한 달 합계 또는 '없어요') · [매출 · 비용 열기]", (await fn4.getAttribute('data-kind')) === 'money' && (/정기 결제 \d+개 — 한 달 약 [\d,]+원/.test(fn4title) || /없어요/.test(fn4title)) && (await fn4.locator('[data-testid="cmd-link"][data-path="/money"]').count()) === 1, fn4title)
  await shot(fn4, 'subs-390')
  await input.fill('한솔테크 정책자금 열어 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/tools\/policy-funding\?client=cli_hansol/, { timeout: 10000 }).catch(() => {})
  await page.waitForTimeout(800)
  check("FN5 '한솔테크 정책자금 열어 줘' → 업체 화면이 아니라 정책자금 모듈이 그 업체로(등록 · 고르기 창 0 · 업체 이름 보임)", /\/tools\/policy-funding\?client=cli_hansol/.test(page.url()) && (await page.locator('body').innerText()).includes('한솔테크') && (await page.locator('[role="dialog"]').count()) === 0, page.url())
  await shot(page, 'module-open-390')
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  await page.getByTestId('home-ask-input').fill('미래바이오랩 미팅 준비 열어 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/sales\/meeting\?client=cli_mirae/, { timeout: 10000 }).catch(() => {})
  check("FN6 '미래바이오랩 미팅 준비 열어 줘' → 영업 › 미팅 준비가 그 업체로", /\/sales\/meeting\?client=cli_mirae/.test(page.url()), page.url())
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()

  // GN1 ~ GN7 D-793 업체 최근 기록 · D-794 받은 것 · D-795 지금 · D-796 말투 넓히기 · 뜨는 주제 · 올리기 링크
  const aiGn = aiBodies.length
  await quickSay('한솔테크 메모해 줘 대표님과 통화했고 재무제표는 금요일까지 주기로 함')
  const gn1 = await say('한솔테크 최근에 뭐 했어')
  const gn1title = await gn1.getByTestId('cmd-title').innerText()
  const gn1rows = await gn1.getByTestId('cmd-row').allInnerTexts()
  check("GN1 '한솔테크 최근에 뭐 했어' → 할 일 끝내기가 아니라 그 업체 기록 한 장(방금 남긴 메모가 맨 위 · 마지막은 오늘) · [업무 일기 열기] · AI 0", (await gn1.getAttribute('data-kind')) === 'client-history' && /기록 \d+건 — 마지막은 \d+\/\d+\(오늘\)/.test(gn1title) && gn1rows[0].includes('재무제표는 금요일까지') && (await gn1.locator('[data-testid="cmd-link"][data-path="/ops/clients/cli_hansol?tab=journal"]').count()) === 1 && aiBodies.length === aiGn && (await overflowX(page)) <= 0, { gn1title, first: gn1rows[0] })
  await shot(gn1, 'history-390')
  const gnUndo = await quickSay('방금 거 취소해 줘')
  check('GN1b 그 메모는 방금 거 취소로 되돌림(기록을 묻는 말은 되돌릴 것을 바꾸지 않는다)', (await gnUndo.getByTestId('cmd-title').innerText()).includes('되돌렸어요') && !(await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').some((e) => String(e.content).includes('재무제표는 금요일까지')))), await gnUndo.getByTestId('cmd-title').innerText())
  const gn2 = await say('새 상담 신청 있어')
  const gn2title = await gn2.getByTestId('cmd-title').innerText()
  check("GN2 '새 상담 신청 있어' → 첫 인사를 기다리는 곳 한 장(n건 또는 없다고) · [상담신청함 열기]", (await gn2.getAttribute('data-kind')) === 'inbox' && (/새 상담 신청 \d+건/.test(gn2title) || /없어요/.test(gn2title)) && (await gn2.locator('[data-testid="cmd-link"][data-path="/ops/inbox"]').count()) === 1, gn2title)
  const gn3 = await say('고객이 올린 서류 뭐 있어')
  const gn3title = await gn3.getByTestId('cmd-title').innerText()
  check("GN3 '고객이 올린 서류 뭐 있어' → 받은 서류 한 장(연습 모드는 올린 것이 없다고 — 지어내지 않음)", (await gn3.getAttribute('data-kind')) === 'inbox' && (/고객이 올린 서류 \d+개/.test(gn3title) || /없어요/.test(gn3title)), gn3title)
  const gn4 = await say('지금 돌아가는 일 뭐 있어')
  const gn4title = await gn4.getByTestId('cmd-title').innerText()
  const gn4b = await say('지금 몇 시야')
  const gn4btitle = await gn4b.getByTestId('cmd-title').innerText()
  check("GN4 '지금 돌아가는 일 뭐 있어' → 작업판 줄 한 장 · '지금 몇 시야' → 날짜 · 요일 · 시각(이 기기 시계) · AI 0", (await gn4.getAttribute('data-kind')) === 'now' && /(지금 하는 일 \d+개|방금 끝난 일 \d+개|없어요)/.test(gn4title) && /^\d+월 \d+일 .요일 · 오[전후] \d+시/.test(gn4btitle) && aiBodies.length === aiGn, { gn4title, gn4btitle })
  await shot(gn4b, 'now-390')
  // GN4d D-861 날짜를 묻는 말 — 날짜 말 읽기 · 공휴일 표 그대로 한 장(AI 0)
  const gnDateAi = homeAi
  const gnDate = await say('이번 주 금요일이 며칠이야')
  const gnDateTitle = await gnDate.getByTestId('cmd-title').innerText()
  const gnUntil = await say('크리스마스까지 며칠 남았어')
  const gnUntilTitle = await gnUntil.getByTestId('cmd-title').innerText()
  check("GN4d '이번 주 금요일이 며칠이야' → 'n월 n일 금요일 — …' 한 장 · '크리스마스까지 며칠 남았어' → 'n일 남았어요 · 성탄절'(AI 0)", (await gnDate.getAttribute('data-kind')) === 'now' && /\d+월 \d+일 금요일 — /.test(gnDateTitle) && /(\d+일 남았어요|오늘이에요|지났어요).*성탄절/.test(gnUntilTitle) && homeAi === gnDateAi, `${gnDateTitle} / ${gnUntilTitle}`)
  // GN4e D-862 쉬는 날 묻기(공휴일 표 그대로) · '이번 달 얼마 남았어' → 남는 돈 한 장 · '세탁비 5천 원 나왔어' → 한 번 눌러 적기(AI 0)
  const gnRest = await say('이번 달 공휴일 뭐 있어')
  const gnRestKind = await gnRest.getAttribute('data-kind')
  const gnRestTitle = await gnRest.getByTestId('cmd-title').innerText()
  const gnRest2 = await say('크리스마스 쉬는 날이야')
  const gnRest2Title = await gnRest2.getByTestId('cmd-title').innerText()
  await shot(gnRest2, 'rest-day-390')
  const gnLeft = await say('이번 달 얼마 남았어')
  const gnLeftKind = await gnLeft.getAttribute('data-kind')
  const gnBill = await quickSay('세탁비 5천 원 나왔어')
  const gnBillAct = (await gnBill.getByTestId('cmd-action').count()) === 1 ? await gnBill.getByTestId('cmd-action').innerText() : ''
  // 적지 않고 판만 닫는다('아니' — 뒤 시험의 돈 숫자가 바뀌지 않게)
  await input.fill('아니')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-quick"]'), null, { timeout: 10000 })
  check("GN4e '이번 달 공휴일 뭐 있어' → 그 달 공휴일 한 장 · '크리스마스 쉬는 날이야' → '…성탄절 — 공휴일이에요' · '이번 달 얼마 남았어' → 돈 한 장 · '세탁비 5천 원 나왔어' → [쓴 돈으로 적기] 하나(AI 0)", gnRestKind === 'now' && /이번 달 공휴일/.test(gnRestTitle) && /성탄절 — 공휴일이에요/.test(gnRest2Title) && gnLeftKind === 'money' && /쓴 돈으로 적기/.test(gnBillAct) && !(await stored('"name":"세탁비"')) && homeAi === gnDateAi, `${gnRestTitle} / ${gnRest2Title} / ${gnLeftKind} / ${gnBillAct}`)
  // CM1 · CM2 D-865 견주어 묻기 · 가장 많이 쓴 곳 — 매출 · 비용 화면의 달 요약을 두 번 읽어 나란히(전에는 규칙 답이 없거나 지난달 숫자 한 장만)
  const cmAi = homeAi
  const cm1 = await say('지난달보다 매출 늘었어')
  const cm1Kind = await cm1.getAttribute('data-kind')
  const cm1Title = await cm1.getByTestId('cmd-title').innerText()
  const cm1Rows = await cm1.getByTestId('cmd-row').allInnerTexts()
  await shot(cm1, 'money-compare-390')
  const cm1Over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check("CM1 '지난달보다 매출 늘었어' → 견준 한 장(지난달 → 이번 달 들어온 돈 · 늘었는지/줄었는지 · 나간 돈 · 남는 돈 줄) · AI 0 · 넘침 0", cm1Kind === 'money' && /지난달\(\d+월\).*→.*이번 달\(\d+월\)/.test(cm1Title) && /(늘었어요|줄었어요|같아요|둘 다 0원이에요|견줄 숫자가 없어요)/.test(cm1Title) && (cm1Rows.length === 3 || /견줄 숫자가 없어요/.test(cm1Title)) && homeAi === cmAi && cm1Over <= 0, `${cm1Kind} · ${cm1Title} · ${cm1Rows.length} · ${cm1Over}`)
  const cm2 = await say('이번 달 어디에 제일 많이 썼어')
  const cm2Title = await cm2.getByTestId('cmd-title').innerText()
  await shot(cm2, 'money-top-390')
  check("CM2 '이번 달 어디에 제일 많이 썼어' → 갈래를 큰 순서로 한 장(없으면 없다고) · AI 0", (await cm2.getAttribute('data-kind')) === 'money' && /(가장 많이 쓴 곳 — .+원|나간 돈으로 적힌 것이 없어요)/.test(cm2Title) && homeAi === cmAi, cm2Title)
  // WR1 D-866 하루 마무리 — '오늘 마무리해 줘' 는 할 일 끝내기가 아니라 보기만 하는 한 장(전에는 하나 남은 할 일을 끝내 버릴 수 있었다)
  const wrEdits = await page.getByTestId('home-todo-edit').count()
  const wr1 = await say('오늘 마무리해 줘')
  const wr1Kind = await wr1.getAttribute('data-kind')
  const wr1Title = await wr1.getByTestId('cmd-title').innerText()
  const wr1Says = await wr1.getByTestId('cmd-say').allInnerTexts()
  await shot(wr1, 'day-wrap-390')
  const wr1Over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check("WR1 '오늘 마무리해 줘' → 하루 마무리 한 장(남은 것 · 오늘 한 것 · 내일) · 할 일 끝내기 판 0 · 누르는 말에 '내일 일정 뭐 있어' · AI 0 · 넘침 0", wr1Kind === 'wrap' && /(오늘 마무리 — |오늘 할 일은 다 끝냈어요|편히 마무리하세요)/.test(wr1Title) && (await page.getByTestId('home-todo-edit').count()) === wrEdits && wr1Says.some((x) => x.includes('내일 일정 뭐 있어')) && homeAi === cmAi && wr1Over <= 1, { wr1Kind, wr1Title, wr1Says, wr1Over })
  // PR1 D-867 그날 준비 — '내일 준비해 줘' → 그날 약속 · 할 일 + 약속 있는 업체의 챙길 것 한 장(전에는 규칙 답 없음 · 대화로 넘어감)
  const pr1 = await say('내일 준비해 줘')
  const pr1Kind = await pr1.getAttribute('data-kind')
  const pr1Title = await pr1.getByTestId('cmd-title').innerText()
  await shot(pr1, 'day-prep-390')
  const pr1Over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check("PR1 '내일 준비해 줘' → 그날 준비 한 장(약속 · 할 일 · 챙길 것 — 없으면 없다고) · AI 0 · 넘침 0", pr1Kind === 'prep' && /(내일 준비 — |내일은 잡힌 약속 · 할 일이 없어요)/.test(pr1Title) && homeAi === cmAi && pr1Over <= 1, { pr1Kind, pr1Title, pr1Over })
  // RK1 · RK2 D-868 순위 · 최고 — '제일 큰 고객 누구야'(돈 탭의 계약 금액 순서) · '올해 매출 제일 많은 달 언제야'(그 해 달 순위) — 전에는 규칙 답 없음
  const rk1 = await say('제일 큰 고객 누구야')
  const rk1Kind = await rk1.getAttribute('data-kind')
  const rk1Title = await rk1.getByTestId('cmd-title').innerText()
  await shot(rk1, 'rank-client-390')
  const rk1Over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check("RK1 '제일 큰 고객 누구야' → 계약 금액 순서 한 장(없으면 무엇을 적으면 되는지) · AI 0 · 넘침 0", rk1Kind === 'client-list' && /(계약 금액이 큰 업체 — .+\(계약 [\d,]+원\)|돈 탭에 적으면)/.test(rk1Title) && homeAi === cmAi && rk1Over <= 1, { rk1Kind, rk1Title, rk1Over })
  const rk2 = await say('올해 매출 제일 많은 달 언제야')
  const rk2Title = await rk2.getByTestId('cmd-title').innerText()
  await shot(rk2, 'rank-month-390')
  check("RK2 '올해 매출 제일 많은 달 언제야' → 달 순위 한 장(없으면 없다고) · AI 0", (await rk2.getAttribute('data-kind')) === 'money' && /(올해 들어온 돈이 가장 많은 달 — \d+월 [\d,]+원|아직 적힌 돈이 없어요)/.test(rk2Title) && homeAi === cmAi, rk2Title)
  // QT1 ~ QT3 D-871 분기 돈 한 장 · 그 기간 계약한 업체 · '오늘 누구 만나' — 전에는 규칙 답 없음(또는 고객 수 전체)
  const qt1 = await say('이번 분기 매출 얼마야')
  const qt1Title = await qt1.getByTestId('cmd-title').innerText()
  await shot(qt1, 'quarter-money-390')
  const qt1Over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check("QT1 '이번 분기 매출 얼마야' → 분기 한 장(달 요약 석 달을 더함 · '○월 ○일까지') · AI 0 · 넘침 0", (await qt1.getAttribute('data-kind')) === 'money' && /^이번 분기\(\d분기\) · \d+월 \d+일까지 — 들어온 돈 [\d,]+원$/.test(qt1Title) && homeAi === cmAi && qt1Over <= 1, { qt1Title, qt1Over })
  const qt2 = await say('올해 계약 몇 건이야')
  const qt2Title = await qt2.getByTestId('cmd-title').innerText()
  await shot(qt2, 'signed-year-390')
  check("QT2 '올해 계약 몇 건이야' → 올해 계약한 업체 한 장(계약일로 거름 · 없으면 없다고) · AI 0", (await qt2.getAttribute('data-kind')) === 'client-list' && /^올해 계약한 업체(?: \d+곳|가 없어요 \(1\/1 ~ \d+\/\d+\))$/.test(qt2Title) && homeAi === cmAi, qt2Title)
  const qt3 = await say('오늘 누구 만나')
  check("QT3 '오늘 누구 만나' → 오늘 일정 한 장 · AI 0", (await qt3.getAttribute('data-kind')) === 'schedule' && homeAi === cmAi, await qt3.getByTestId('cmd-title').innerText())
  // IN1 · IN2 D-872 짧은 기간에 들어온 · 들어올 돈 — '이번 주 매출 얼마야'(입금한 날로) · '다음 주 들어올 돈 얼마야'(받기로 한 날로) — 전에는 규칙 답 없음 · 이번 달 숫자
  const in1 = await say('이번 주 매출 얼마야')
  const in1Title = await in1.getByTestId('cmd-title').innerText()
  await shot(in1, 'income-week-390')
  const in1Over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check("IN1 '이번 주 매출 얼마야' → 이번 주 들어온 돈 한 장(없으면 없다고) · AI 0 · 넘침 0", (await in1.getAttribute('data-kind')) === 'money' && /^이번 주 들어온 돈(?: [\d,]+원 — \d+건|이 없어요)$/.test(in1Title) && homeAi === cmAi && in1Over <= 1, { in1Title, in1Over })
  const in2 = await say('다음 주 들어올 돈 얼마야')
  const in2Title = await in2.getByTestId('cmd-title').innerText()
  check("IN2 '다음 주 들어올 돈 얼마야' → 다음 주 들어올 돈 한 장(이번 달 숫자가 아님) · AI 0", (await in2.getAttribute('data-kind')) === 'money' && /^다음 주 들어올 (?:돈 [\d,]+원 — \d+건|예정인 돈이 없어요)$/.test(in2Title) && homeAi === cmAi, in2Title)
  // SG1 · SG2 D-873 조건으로 업체 찾기 — '직원 10명 넘는 업체 어디야' · '전화번호 없는 업체 어디야'(회사 정보의 값 · 빈 칸으로 거름) — 전에는 규칙 답 없음
  const sg1 = await say('직원 10명 넘는 업체 어디야')
  const sg1Title = await sg1.getByTestId('cmd-title').innerText()
  await shot(sg1, 'seg-staff-390')
  const sg1Over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check("SG1 '직원 10명 넘는 업체 어디야' → 조건으로 거른 한 장(없으면 없다고) · AI 0 · 넘침 0", (await sg1.getAttribute('data-kind')) === 'client-list' && /^직원 10명 넘는 업체(?: \d+곳|가 없어요)$/.test(sg1Title) && homeAi === cmAi && sg1Over <= 1, { sg1Title, sg1Over })
  const sg2 = await say('전화번호 없는 업체 어디야')
  const sg2Title = await sg2.getByTestId('cmd-title').innerText()
  await shot(sg2, 'seg-missing-390')
  check("SG2 '전화번호 없는 업체 어디야' → 빈 칸 목록 한 장 · AI 0", (await sg2.getAttribute('data-kind')) === 'client-list' && /^전화번호가 없는 업체(?: \d+곳|가 없어요 — 모두 채워져 있어요)$/.test(sg2Title) && homeAi === cmAi, sg2Title)
  // WK1 · WK2 D-875 업체 한 줄 넓히기 — '한솔테크 업무 뭐 하고 있어'(업무 탭의 칸 그대로 · 전에는 그 업체 할 일로 읽힘) · '한솔테크 법인이야?'
  const wk1 = await say('한솔테크 업무 뭐 하고 있어')
  const wk1Title = await wk1.getByTestId('cmd-title').innerText()
  await shot(wk1, 'client-work-390')
  const wk1Over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check("WK1 '한솔테크 업무 뭐 하고 있어' → 업무 진행 한 장(업무 n개 · 진행 · 완료 — 없으면 없다고) · 일정 한 장이 아님 · AI 0 · 넘침 0", (await wk1.getAttribute('data-kind')) === 'client-info' && /— (?:업무 \d+개 · 진행 \d+ · 완료 \d+|적어 둔 업무 없음)$/.test(wk1Title) && homeAi === cmAi && wk1Over <= 1, { wk1Title, wk1Over })
  const wk2 = await say('한솔테크 법인이야?')
  const wk2Title = await wk2.getByTestId('cmd-title').innerText()
  check("WK2 '한솔테크 법인이야?' → 사업자 형태 한 줄 · AI 0", (await wk2.getAttribute('data-kind')) === 'client-info' && /— (?:법인|개인사업자|사업자 형태 모름)$/.test(wk2Title) && homeAi === cmAi, wk2Title)
  // 이어받은 말은 말풍선이 고쳐 쓴 말로 바뀐다 — 그 말로 기다린다
  const sayThen = async (text, becomes) => {
    await input.fill(text)
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction((t) => { const runs = document.querySelectorAll('[data-testid="home-ask-run"]'); const last = runs[runs.length - 1]; return !!last && (last.querySelector('[data-testid="home-ask-run-q"]')?.textContent ?? '').includes(t) && !!last.querySelector('[data-testid="cmd-result"]') }, becomes, { timeout: 10000 })
    return lastRun().getByTestId('cmd-result')
  }
  // WL1 · WL2 D-878 업무로 여러 업체 묻기 — '정책자금 진행 중인 업체 어디야'(업무 탭의 상태로 거름 · 전에는 규칙 답 없음)
  //   바로 앞에서 한솔테크를 물었으니 '진행 중인 업무 뭐 있어' 는 그 업체 업무로 이어진다(업체들을 물은 말은 목록 그대로)
  const wl2 = await sayThen('진행 중인 업무 뭐 있어', '한솔테크(주) 진행 중인 업무 뭐 있어')
  check("WL2 '한솔테크 법인이야?' ▶ '진행 중인 업무 뭐 있어' → 그 업체 업무 한 장(여러 업체 목록이 아님)", (await wl2.getAttribute('data-kind')) === 'client-info' && /^한솔테크\(주\) — /.test(await wl2.getByTestId('cmd-title').innerText()))
  const wl1 = await say('정책자금 진행 중인 업체 어디야')
  const wl1Title = await wl1.getByTestId('cmd-title').innerText()
  await shot(wl1, 'work-list-390')
  const wl1Over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check("WL1 '정책자금 진행 중인 업체 어디야' → 여러 업체의 진행 중인 업무 한 장(n건 · 업체 n곳 — 없으면 없다고) · AI 0 · 넘침 0", (await wl1.getAttribute('data-kind')) === 'client-list' && /^정책자금 진행 중인 업무(?: \d+건 · 업체 \d+곳|가 없어요)/.test(wl1Title) && homeAi === cmAi && wl1Over <= 1, { wl1Title, wl1Over })
  // FQ1 · FQ2 D-876 · D-877 이어 묻기 — '이번 분기 매출 얼마야' ▶ '비용은?'(그 분기의 나간 돈 — 전에는 이번 달) · '제조업 고객 몇 곳이야' ▶ '건설업은?'
  //   이어받은 말은 말풍선이 고쳐 쓴 말로 바뀐다 — 그 말로 기다린다
  await say('이번 분기 매출 얼마야')
  const fq1 = await sayThen('비용은?', '이번 분기 비용 얼마야')
  const fq1Title = await fq1.getByTestId('cmd-title').innerText()
  check("FQ1 '이번 분기 매출 얼마야' ▶ '비용은?' → 그 분기의 나간 돈 한 장(이번 달이 아님) · AI 0", (await fq1.getAttribute('data-kind')) === 'money' && /^이번 분기\(\d분기\) · \d+월 \d+일까지 — 나간 돈 [\d,]+원$/.test(fq1Title) && homeAi === cmAi, fq1Title)
  await say('제조업 고객 몇 곳이야')
  const fq2 = await sayThen('건설업은?', '건설업 고객 몇 곳이야')
  const fq2Title = await fq2.getByTestId('cmd-title').innerText()
  check("FQ2 '제조업 고객 몇 곳이야' ▶ '건설업은?' → 건설업 업체 한 장 · AI 0", (await fq2.getAttribute('data-kind')) === 'client-list' && /^건설업 업체(?: \d+곳|가 없어요)$/.test(fq2Title) && homeAi === cmAi, fq2Title)
  // DQ1 ~ DQ5 D-885 서류 · 인증으로 묻는 말 — 서류함의 받음 · 유효기간 · 보유 인증으로(전에는 규칙 답이 없거나 '다가오는 마감')
  const dq1 = await say('한솔테크 사업자등록증 있어')
  const dq1Rows = await dq1.innerText()
  check("DQ1 '한솔테크 사업자등록증 있어' → 그 서류부터 한 줄(받았어요 / 아직 받지 않았어요) · AI 0", (await dq1.getAttribute('data-kind')) === 'client-info' && /사업자등록증/.test(dq1Rows) && /(받았어요|아직 받지 않았어요)/.test(dq1Rows) && homeAi === cmAi, dq1Rows.slice(0, 200))
  const dq2 = await say('서류 만료된 업체 어디야')
  const dq2Title = await dq2.getByTestId('cmd-title').innerText()
  check("DQ2 '서류 만료된 업체 어디야' → 유효기간이 지난 서류 한 장(n건 · 업체 n곳 — 없으면 없다고 · 전에는 14일 안 마감 목록) · AI 0", (await dq2.getAttribute('data-kind')) === 'client-list' && /^유효기간이 지난 서류(?: \d+건 · 업체 \d+곳|가 지금은 없어요)$/.test(dq2Title) && homeAi === cmAi, dq2Title)
  const dq3 = await say('벤처 인증 있는 업체 어디야')
  const dq3Title = await dq3.getByTestId('cmd-title').innerText()
  check("DQ3 '벤처 인증 있는 업체 어디야' → 보유 인증으로 거른 한 장 · AI 0", (await dq3.getAttribute('data-kind')) === 'client-list' && /^벤처기업 있는 업체(?: \d+곳\(모두 \d+곳 가운데\)|가 지금은 없어요)$/.test(dq3Title) && homeAi === cmAi, dq3Title)
  const dq4 = await sayThen('연구소는?', '연구소 인증 있는 업체 어디야')
  const dq4Title = await dq4.getByTestId('cmd-title').innerText()
  check("DQ4 ▶ '연구소는?' → 연구소 · 전담부서 있는 업체 한 장(이어 묻기) · AI 0", /^연구소 · 전담부서 있는 업체/.test(dq4Title) && homeAi === cmAi, dq4Title)
  const dq5 = await say('재무제표 안 받은 업체 어디야')
  const dq5Title = await dq5.getByTestId('cmd-title').innerText()
  check("DQ5 '재무제표 안 받은 업체 어디야' → 그 서류가 없는 업체 한 장 · 넘침 0", (await dq5.getAttribute('data-kind')) === 'client-list' && /^재무제표 없는 업체(?: \d+곳\(모두 \d+곳 가운데\)|가 지금은 없어요)$/.test(dq5Title) && (await overflowX(page)) <= 0 && homeAi === cmAi, dq5Title)
  // MK1 D-886 중요 표시한 할 일만 — 전에는 표시를 버리고 오늘 일정 전체를 냈다
  const mk1 = await say('중요 표시한 할 일 뭐 있어')
  const mk1Title = await mk1.getByTestId('cmd-title').innerText()
  check("MK1 '중요 표시한 할 일 뭐 있어' → 꼬리표 단 할 일만 한 장(n개 — 없으면 없다고 + 표시하는 법) · AI 0 · 넘침 0", (await mk1.getAttribute('data-kind')) === 'schedule' && /^중요 표시한 할 일(?: \d+개(?: · 늦은 것 \d+개)?|이 없어요)$/.test(mk1Title) && (await overflowX(page)) <= 0 && homeAi === cmAi, mk1Title)
  // RC1 D-887 받은 날로 서류 — 전에는 '고객이 올린 서류'(넣기 전 대기 목록)로 답했다
  const rc1 = await say('이번 주에 받은 서류 뭐야')
  const rc1Title = await rc1.getByTestId('cmd-title').innerText()
  check("RC1 '이번 주에 받은 서류 뭐야' → 서류함에 넣은 기록 한 장(n건 · 업체 n곳 — 없으면 없다고) · AI 0", (await rc1.getAttribute('data-kind')) === 'client-list' && /^이번 주 받은 서류(?: \d+건 · 업체 \d+곳|가 없어요)$/.test(rc1Title) && homeAi === cmAi, rc1Title)
  // GN4c D-851 띄어쓰기 없이 적은 말 — '몇시야 · 오늘일정알려줘 · 한솔테크전화번호뭐야' 도 띄어 쓴 말과 같은 한 장(전에는 '몇시야' 를 못 알아들음)
  const gn4c = await say('몇시야')
  const gn4cTitle = await gn4c.getByTestId('cmd-title').innerText()
  const gn4d = await say('오늘일정알려줘')
  const gn4dKind = await gn4d.getAttribute('data-kind')
  const gn4e = await say('한솔테크전화번호뭐야')
  check("GN4c 붙여 쓴 말: '몇시야' → 날짜 · 요일 · 시각 한 장 · '오늘일정알려줘' → 일정 한 장 · '한솔테크전화번호뭐야' → 그 업체 한 줄 · AI 0", /^\d+월 \d+일 .요일 · 오[전후] \d+시/.test(gn4cTitle) && gn4dKind === 'schedule' && (await gn4e.getAttribute('data-kind')) === 'client-info' && aiBodies.length === aiGn, { gn4cTitle, gn4dKind, e: await gn4e.getAttribute('data-kind') })
  // GN4f D-853 채팅체 말끝 — '오늘 일정 알려 줄 수 있어?ㅎㅎ · 이번 달 매출 알려주삼' 도 '알려 줘' 와 같은 한 장(전에는 못 알아들음 · 물음표가 붙어도 시킨 말)
  const gn4f = await say('오늘 일정 알려 줄 수 있어?ㅎㅎ')
  const gn4fKind = await gn4f.getAttribute('data-kind')
  const gn4g = await say('이번 달 매출 알려주삼')
  check("GN4f 채팅체 말끝: '오늘 일정 알려 줄 수 있어?ㅎㅎ' → 일정 한 장 · '이번 달 매출 알려주삼' → 돈 한 장 · AI 0", gn4fKind === 'schedule' && (await gn4g.getAttribute('data-kind')) === 'money' && aiBodies.length === aiGn, { gn4fKind, g: await gn4g.getAttribute('data-kind') })
  const gn5 = await say('한솔테크한테 전화해 줘')
  check("GN5 '한솔테크한테 전화해 줘' → 업체 한 줄 + [전화 걸기](tel:)", (await gn5.getAttribute('data-kind')) === 'client-info' && /^tel:\d/.test((await gn5.getByTestId('cmd-call').getAttribute('href')) ?? ''), await gn5.getByTestId('cmd-row').allInnerTexts())
  await input.fill('이번 주 뜨는 주제 뭐야')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/marketing\/youtube/, { timeout: 10000 }).catch(() => {})
  check("GN6 '이번 주 뜨는 주제 뭐야' → 유튜브 '이번 주 뜨는 주제' 화면", /\/marketing\/youtube/.test(page.url()), page.url())
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  await page.getByTestId('home-ask-input').fill('한솔테크 서류 올리기 링크 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/ops\/clients\/cli_hansol\?tab=docs/, { timeout: 10000 }).catch(() => {})
  await page.waitForFunction(() => !/uplink=/.test(location.search), null, { timeout: 8000 }).catch(() => {})
  check("GN7 '한솔테크 서류 올리기 링크 줘' → 그 업체 서류함(연습 모드는 링크 판 없이 조용히 · 주소 값은 지워짐)", /\/ops\/clients\/cli_hansol/.test(page.url()) && /tab=docs/.test(page.url()) && !/uplink=/.test(page.url()), page.url())
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()

  // HT1 ~ HT6 D-798 말로 서류 받음 · D-797 말로 [보냈어요] — 묻는 말일 수도 있어 한 번 누르게 · 그 화면과 같은 기록 · [되돌리기]
  const tickSay = async (text) => {
    await input.fill(text)
    await page.getByTestId('home-ask-send').click()
    await page.locator('[data-testid="home-act-card"][data-kind="tick"]').waitFor({ timeout: 10000 })
    await page.waitForFunction(() => document.querySelector('[data-testid="home-act"]')?.getAttribute('data-busy') === '0', null, { timeout: 10000 })
    return page.getByTestId('home-act-card')
  }
  const docPick = await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((r) => r.id === 'cli_hansol')
    const names = { corporateRegistry: '등기부등본', smeCertificate: '중소기업 확인서', representativeId: '신분증 사본', healthInsurance: '건강보험 득실확인서', businessRegistration: '사업자등록증' }
    const key = Object.keys(names).find((k) => !c?.documents?.[k]?.received)
    return key ? { key, say: names[key] } : null
  })
  check('HT0 견본 업체에 아직 안 받은 기본 서류 칸이 하나는 있다(시험 준비)', !!docPick, docPick)
  if (docPick) {
    const docState = async () => { const c = await clientOf('cli_hansol'); return JSON.stringify({ d: c?.documents?.[docPick.key]?.received ?? false, q: (c?.docRequests ?? []).map((r) => r.items.map((i) => i.doneAt ?? '')) }) }
    const before = await docState()
    const h1 = await tickSay(`한솔테크 ${docPick.say} 받았어`)
    const h1title = await h1.getByTestId('cmd-title').innerText()
    check("HT1 '한솔테크 ○○ 받았어' → 바로 적지 않고 지금 상태 + [받음으로 표시](아직 저장 0 · AI 0)", /아직 안 받은 서류/.test(h1title) && (await h1.getByTestId('cmd-action').count()) >= 1 && (await docState()) === before && (await overflowX(page)) <= 0, h1title)
    check('HT1b 단추 40px', ((await h1.getByTestId('cmd-action').first().boundingBox())?.height ?? 0) >= 39.5)
    await shot(page.getByTestId('home-act'), 'doc-tick-ask-390')
    await h1.getByTestId('cmd-action').first().click()
    await page.waitForFunction(() => !!document.querySelector('[data-testid="home-act-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 })
    const h2title = await page.getByTestId('home-act-card').getByTestId('cmd-title').innerText()
    const docAct = (await clientOf('cli_hansol'))?.activity?.[0] ?? null
    check('HT2 누르면 → 서류함에 받음으로(그 칸 또는 부탁한 줄) · [되돌리기]', /받음으로 표시했어요/.test(h2title) && (await docState()) !== before, { h2title, docAct })
    await shot(page.getByTestId('home-act'), 'doc-tick-done-390')
    await page.getByTestId('home-act-card').getByTestId('cmd-undo').click()
    await page.waitForFunction(() => !document.querySelector('[data-testid="home-act"]'), null, { timeout: 10000 })
    check('HT3 [되돌리기] → 다시 안 받은 서류', (await docState()) === before, await docState())
  }
  const noticeKeys = async (id) => Object.keys((await clientOf(id))?.notices ?? {})
  const nBefore = await noticeKeys('cli_seon')
  const h4 = await tickSay('선한식품 입금 안내 보냈어')
  const h4title = await h4.getByTestId('cmd-title').innerText()
  check("HT4 '선한식품 입금 안내 보냈어' → 바로 적지 않고 그 안내 한 줄 + [보냈어요](문구 · 전화는 싣지 않음 · 아직 저장 0)", /입금 안내 — 아직 안 보낸 안내/.test(h4title) && (await h4.getByTestId('cmd-action').count()) === 1 && (await h4.getByTestId('cmd-action').innerText()).includes('보냈어요') && !/010-|안녕하세요/.test(await h4.innerText()) && (await noticeKeys('cli_seon')).length === nBefore.length, h4title)
  await shot(page.getByTestId('home-act'), 'sent-tick-ask-390')
  await h4.getByTestId('cmd-action').click()
  await page.waitForFunction(() => !!document.querySelector('[data-testid="home-act-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 })
  const seonAfter = await clientOf('cli_seon')
  const h5title = await page.getByTestId('home-act-card').getByTestId('cmd-title').innerText()
  check('HT5 누르면 → 보낼 안내 판의 [보냈어요] 와 같은 기록(보낸 날 · 활동 기록 한 줄) · [되돌리기]', /보낸 것으로 적었어요/.test(h5title) && Object.keys(seonAfter?.notices ?? {}).some((k) => k.startsWith('fee:') && !nBefore.includes(k)) && String(seonAfter?.activity?.[0]?.text ?? '').startsWith('고객에게 안내 보냄'), { h5title, notices: seonAfter?.notices })
  await page.getByTestId('home-act-card').getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-act"]'), null, { timeout: 10000 })
  check('HT6 [되돌리기] → 보낼 안내에 다시 · 보낼 안내가 없는 업체의 같은 말은 가로채지 않음(판 0)', (await noticeKeys('cli_seon')).join() === nBefore.join(), await noticeKeys('cli_seon'))
  await input.fill('미래바이오랩 입금 안내 보냈어')
  await page.getByTestId('home-ask-send').click()
  await page.waitForTimeout(1500)
  check("HT6b '미래바이오랩 입금 안내 보냈어'(보낼 안내 없음) → 보냈어요 판을 띄우지 않음", (await page.locator('[data-testid="home-act-card"][data-kind="tick"]').count()) === 0)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()

  // DD1 ~ DD4 D-891 말로 서류 날짜 적기 — 전에는 이 말이 할 일 넣기로 읽혀 엉뚱한 날(그 달 · 그 날의 다음 해)에 깨진 글의 할 일이 생겼다
  {
    const docOf = async () => (await clientOf('cli_hansol'))?.documents?.businessRegistration ?? {}
    const jCount = () => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)
    const d0 = await docOf()
    const j0 = await jCount()
    const dd1 = await tickSay('한솔테크 사업자등록증 유효기간 2029년 12월 9일로 적어 줘')
    await page.waitForFunction(() => !!document.querySelector('[data-testid="home-act-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 })
    const dd1title = await page.getByTestId('home-act-card').getByTestId('cmd-title').innerText()
    const d1 = await docOf()
    check("DD1 '한솔테크 사업자등록증 유효기간 2029년 12월 9일로 적어 줘' → 서류함 그 칸의 유효기간이 바뀜 · 받음 표시는 그대로 · 할 일은 안 생김 · [되돌리기] · 넘침 0", /사업자등록증 유효기간 — 2029년 12월 9일로 적었어요/.test(dd1title) && d1.validUntil === '2029-12-09' && !!d1.received === !!d0.received && (await jCount()) === j0 && (await overflowX(page)) <= 0, { dd1title, d1: { v: d1.validUntil, r: d1.received }, todos: (await jCount()) - j0 })
    await shot(page.getByTestId('home-act'), 'doc-date-390')
    await page.getByTestId('home-act-card').getByTestId('cmd-undo').click()
    await page.waitForFunction(() => !document.querySelector('[data-testid="home-act"]'), null, { timeout: 10000 })
    const d2 = await docOf()
    check('DD2 [되돌리기] → 그 칸의 유효기간이 예전 값으로', (d2.validUntil ?? '') === (d0.validUntil ?? '') && (d2.issuedAt ?? '') === (d0.issuedAt ?? ''), { before: d0.validUntil ?? '', after: d2.validUntil ?? '' })
    // 해를 말하지 않으면 짐작한 날짜라 한 번 누르게 — 누르기 전에는 저장 0
    const dd3 = await tickSay('한솔테크 사업자등록증 발급일 12월 1일로 적어 줘')
    const dd3title = await dd3.getByTestId('cmd-title').innerText()
    const d3 = await docOf()
    check("DD3 '… 발급일 12월 1일로 적어 줘'(해 없음) → 바로 적지 않고 '2026년 12월 1일로 적을까요?' + [발급일 적기](아직 저장 0)", /발급일 — 2026년 12월 1일로 적을까요/.test(dd3title) && (await dd3.getByTestId('cmd-action').count()) === 1 && (d3.issuedAt ?? '') === (d0.issuedAt ?? ''), { dd3title, issuedAt: d3.issuedAt })
    await dd3.getByTestId('cmd-action').first().click()
    await page.waitForFunction(() => !!document.querySelector('[data-testid="home-act-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 })
    const d4 = await docOf()
    check('DD4 누르면 → 발급일이 그 날짜로 · 할 일은 여전히 안 생김 · [되돌리기] 로 예전 값', d4.issuedAt === '2026-12-01' && (await jCount()) === j0, { issuedAt: d4.issuedAt, todos: (await jCount()) - j0 })
    await page.getByTestId('home-act-card').getByTestId('cmd-undo').click()
    await page.waitForFunction(() => !document.querySelector('[data-testid="home-act"]'), null, { timeout: 10000 })
    const d5 = await docOf()
    check('DD4b 되돌린 뒤 발급일 · 유효기간이 처음 그대로', (d5.issuedAt ?? '') === (d0.issuedAt ?? '') && (d5.validUntil ?? '') === (d0.validUntil ?? ''), { issuedAt: d5.issuedAt, validUntil: d5.validUntil })
  }
  // YD1 ~ YD2 D-898 해까지 말한 날짜 — 전에는 '2028년 3월 2일 …' 이 2027-03-02 로 · '2027.3.2 …' 는 할 일 두 줄('2027' · '2 세무사 미팅')로 들어갔다
  {
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()
    const todosOf = (text) => page.evaluate((t) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').filter((e) => e.entryType === 'follow_up' && String(e.content ?? '').includes(t)).map((e) => ({ content: e.content, due: e.followUpDate ?? e.dueDate ?? e.date ?? '' })), text)
    const count = () => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)
    const c0 = await count()
    await input.fill('2028년 3월 2일 변리사 상담 일정에 넣어 줘')
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction((n) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length > n, c0, { timeout: 10000 }).catch(() => undefined)
    const y1 = await todosOf('변리사 상담')
    check("YD1 '2028년 3월 2일 변리사 상담 일정에 넣어 줘' → 할 일 한 줄 · 2028-03-02(전에는 2027-03-02) · 글에 '2028년' 이 남지 않음", y1.length === 1 && y1[0].due === '2028-03-02' && y1[0].content === '변리사 상담', y1)
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()
    const c1 = await count()
    await page.getByTestId('home-ask-input').fill('2027.3.2 노무사 상담 일정에 넣어 줘')
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction((n) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length > n, c1, { timeout: 10000 }).catch(() => undefined)
    const y2 = await todosOf('노무사 상담')
    check("YD2 '2027.3.2 노무사 상담 일정에 넣어 줘' → 할 일 한 줄(전에는 두 줄) · 2027-03-02", y2.length === 1 && y2[0].due === '2027-03-02' && (await count()) === c1 + 1, { y2, added: (await count()) - c1 })
  }
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()

  // OP1 ~ OP3 D-799 말로 여는 화면 넓히기 — 초안이 아니라 화면 · 부르는 다른 이름 · 메뉴에 없는 화면
  const openSay = async (text, re) => {
    await page.getByTestId('home-ask-input').fill(text)
    await page.getByTestId('home-ask-send').click()
    await page.waitForURL(re, { timeout: 10000 }).catch(() => {})
    const url = page.url()
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()
    return url
  }
  const aiOp = aiBodies.length
  const op1 = await openSay('스레드 열어 줘', /\/marketing\/threads/)
  check("OP1 '스레드 열어 줘' → 콘텐츠 초안이 아니라 스레드 화면(AI 0)", /\/marketing\/threads/.test(op1) && aiBodies.length === aiOp, op1)
  const op2 = await openSay('상담신청함 열어 줘', /\/ops\/inbox/)
  check("OP2 '상담신청함 열어 줘'(메뉴 이름과 다르게 부른 말) → 상담신청함", /\/ops\/inbox/.test(op2), op2)
  const op3 = await openSay('내 정보 열어 줘', /\/me(?:\?|$)/)
  check("OP3 '내 정보 열어 줘'(메뉴에 없는 화면) → 내 정보", /\/me(?:\?|$)/.test(op3), op3)
  const op3b = await openSay('업무 일기 열어 줘', /\/journal/)
  check("OP3b '업무 일기 열어 줘' → 업무 일기", /\/journal/.test(op3b), op3b)

  // JN1 ~ JN4 D-800 회사 숫자 말로 고치기 · D-801 하루 돌아보기 · D-802 화면 손짓 · D-803 말투 넓히기
  const elsewhere = (word) => page.evaluate((w) => Object.keys(localStorage).filter((k) => k !== 'axmvp.v1.operations_clients').some((k) => (localStorage.getItem(k) ?? '').includes(w)), word)
  const aiJn = aiBodies.length
  const jn1 = await actSay('미래바이오랩 매출 31억으로 적어 줘')
  const jn1rec = await clientOf('cli_mirae')
  const jn1title = await jn1.getByTestId('cmd-title').innerText()
  check("JN1 '미래바이오랩 매출 31억으로 적어 줘' → 내 장부(들어온 돈)가 아니라 그 회사 매출 칸에(상담 메모 출처) · 전에/지금 두 줄 · [되돌리기] · AI 0", /매출을 바꿨어요/.test(jn1title) && jn1rec?.factMeta?.revenue?.source === 'meeting' && JSON.stringify(jn1rec).includes('3100000000') && !(await elsewhere('3100000000')) && (await jn1.getByTestId('cmd-undo').count()) === 1 && (await jn1.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('31억')) && aiBodies.length === aiJn && (await overflowX(page)) <= 0, { jn1title, meta: jn1rec?.factMeta?.revenue })
  await shot(page.getByTestId('home-act'), 'fact-edit-390')
  await jn1.getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-act"]'), null, { timeout: 10000 })
  const jn2rec = await clientOf('cli_mirae')
  check('JN2 [되돌리기] → 매출 칸이 그때로(상담 메모 값 아님)', jn2rec?.factMeta?.revenue?.source !== 'meeting' && !JSON.stringify(jn2rec?.factValues ?? {}).includes('3100000000'), jn2rec?.factMeta?.revenue ?? null)
  // JN2b ~ JN2d D-900 보유 인증 말로 적기 — 전에는 AI 로 넘어가 '직접 못 합니다'
  const jc1 = await actSay('미래바이오랩 벤처 인증 있다고 적어 줘')
  const jc1rec = await clientOf('cli_mirae')
  const jc1title = await jc1.getByTestId('cmd-title').innerText()
  check("JN2b '미래바이오랩 벤처 인증 있다고 적어 줘' → 그 회사 '보유 인증' 칸에 벤처기업 · [되돌리기] · AI 0", /보유 인증을 바꿨어요/.test(jc1title) && /벤처기업/.test(jc1rec?.factValues?.certifications ?? '') && (await jc1.getByTestId('cmd-undo').count()) === 1 && (await jc1.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('벤처기업')) && aiBodies.length === aiJn && (await overflowX(page)) <= 0, { jc1title, certs: jc1rec?.factValues?.certifications })
  await shot(page.getByTestId('home-act'), 'cert-edit-390')
  const jc2 = await actSay('미래바이오랩 보유 인증에 이노비즈 추가해 줘')
  const jc2rec = await clientOf('cli_mirae')
  check("JN2c '… 보유 인증에 이노비즈 추가해 줘' → 있던 벤처기업은 그대로 · 뒤에 이노비즈(지우지 않고 보탠다)", /벤처기업.*이노비즈/.test(jc2rec?.factValues?.certifications ?? ''), jc2rec?.factValues?.certifications)
  const jc3 = await say('미래바이오랩 벤처 인증 있어?')
  const jc3rows = await jc3.getByTestId('cmd-row').allInnerTexts()
  check("JN2d 적은 뒤 '미래바이오랩 벤처 인증 있어?' → 업체 한 줄이 그 값으로(적은 칸 = 묻는 말이 읽는 칸)", (await jc3.getAttribute('data-kind')) === 'client-info' && jc3rows.some((r) => /벤처/.test(r)) && aiBodies.length === aiJn, jc3rows)
  // RF1 ~ RF3 D-903 가리키는 말('거기 · 그 업체') — 업체 하나를 가리켰는데 오늘 일정 전체로 답하거나 새 업체 등록 창을 열던 것
  const sayTo = async (text, expectQ) => {
    await input.fill(text)
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction((t) => {
      const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
      const last = runs[runs.length - 1]
      return !!last && (last.querySelector('[data-testid="home-ask-run-q"]')?.textContent ?? '').includes(t) && !!last.querySelector('[data-testid="cmd-result"]')
    }, expectQ, { timeout: 10000 }).catch(() => {})
    return lastRun().getByTestId('cmd-result')
  }
  await say('한솔테크 전화번호 뭐야')
  const refRun = await sayTo('그 업체 할 일 뭐 있어', '한솔테크(주) 할 일')
  const refQ = await lastRun().getByTestId('home-ask-run-q').innerText().catch(() => '')
  const refTxt = await refRun.innerText().catch(() => '')
  check("RF1 '한솔테크 전화번호 뭐야' 다음 '그 업체 할 일 뭐 있어' → 그 업체 할 일 한 장(전에는 오늘 일정 전체) · AI 0", refQ.includes('한솔테크(주) 할 일') && (await refRun.getAttribute('data-kind')) === 'schedule' && refTxt.includes('한솔테크') && aiBodies.length === aiJn, { refQ, refRun: refTxt.slice(0, 120) })
  const refJ0 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)
  await input.fill('거기 미팅 내일 3시로 잡아 줘')
  await page.getByTestId('home-ask-send').click()
  await page.getByTestId('home-ask-cmd').waitFor({ timeout: 10000 }).catch(() => {})
  const refTodoTxt = await page.getByTestId('home-ask-cmd').innerText().catch(() => '')
  const refJ1 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)
  check("RF2 '거기 미팅 내일 3시로 잡아 줘' → 그 업체 할 일로 읽되 바로 넣지 않고 넣을 할 일 판(한솔테크 미팅 · 한 번 누르게) · 아직 아무것도 안 넣음 · AI 0", refTodoTxt.includes('한솔테크') && refTodoTxt.includes('미팅') && (await page.getByTestId('home-ask-cmd-save').count()) === 1 && refJ1 === refJ0 && aiBodies.length === aiJn && (await overflowX(page)) <= 0, { pr2: refTodoTxt.slice(0, 160), added: refJ1 - refJ0 })
  await shot(page.getByTestId('home-ask-cmd'), 'refer-todo-390')
  await page.getByTestId('home-ask-cmd-save').click()
  await page.waitForFunction((n) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length > n, refJ0, { timeout: 8000 }).catch(() => {})
  const refAdded = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((e) => String(e.content ?? '').includes('한솔테크') && String(e.content ?? '').includes('3시') && String(e.content ?? '').includes('미팅') && e.status !== 'done') ?? null)
  check('RF3 [넣기] → 한솔테크 업체에 걸린 할 일 한 줄', !!refAdded && refAdded.clientId === 'cli_hansol', refAdded ? { content: refAdded.content, clientId: refAdded.clientId } : null)
  // RG1 ~ RG6 D-904 가리킨 뒤 적는 말 — '그거' 는 방금 넣은 할 일 · 가리킨 업체의 회사 숫자 · 메모는 한 번 누르는 판(전에는 30억이 내 장부에 들어온 돈으로 적혔다)
  const journalRow = (id) => page.evaluate((x) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((e) => e.id === x) ?? null, id)
  await input.fill('그거 4시로 바꿔 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'choose', null, { timeout: 10000 }).catch(() => {})
  const rgHead = await page.getByTestId('home-todo-edit-head').innerText().catch(() => '')
  const rgPicks = await page.getByTestId('home-todo-edit-pick').allInnerTexts().catch(() => [])
  const rgBefore = refAdded ? await journalRow(refAdded.id) : null
  check("RG1 할 일을 넣은 바로 뒤 '그거 4시로 바꿔 줘' → 방금 넣은 할 일 한 줄을 보여 주고 '이 할 일이 맞나요?'(바로 바꾸지 않음 · 전에는 남은 할 일에서 고르게 했다) · AI 0", /이 할 일이 맞나요/.test(rgHead) && rgPicks.length === 1 && /한솔테크/.test(rgPicks[0]) && /3시/.test(rgBefore?.content ?? '') && aiBodies.length === aiJn, { rgHead, rgPicks, before: rgBefore?.content })
  await shot(page.getByTestId('home-todo-edit'), 'refer-recent-390')
  await input.fill('응')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done', null, { timeout: 8000 }).catch(() => {})
  const rgAfter = refAdded ? await journalRow(refAdded.id) : null
  check("RG2 '응' → 그 할 일의 시각만 4시로(날짜 · 업체 그대로) · [되돌리기]", /^4시 /.test(rgAfter?.content ?? '') && rgAfter?.dueDate === rgBefore?.dueDate && rgAfter?.clientId === 'cli_hansol' && (await page.getByTestId('home-todo-edit-undo').count()) === 1, { after: rgAfter?.content, due: rgAfter?.dueDate })
  // 이 장면에서 넣은 할 일은 치운다(넣은 판은 접혀 [되돌리기] 가 없다 — 뒤 장면의 할 일 수에 섞이지 않게)
  await page.getByTestId('home-todo-edit-close').click().catch(() => {})
  if (refAdded) await page.evaluate((x) => localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').filter((e) => e.id !== x))), refAdded.id)
  await say('한솔테크 전화번호 뭐야')
  const rgRev0 = (await clientOf('cli_hansol'))?.factValues?.revenue ?? ''
  const rgAsk = await actSay('그 업체 매출 30억으로 적어 줘')
  const rgAskTitle = await rgAsk.getByTestId('cmd-title').innerText()
  const rgAskRows = await rgAsk.getByTestId('cmd-row').allInnerTexts()
  check("RG3 '한솔테크 전화번호 뭐야' 다음 '그 업체 매출 30억으로 적어 줘' → 그 회사 매출 칸을 바꿀지 묻는 한 장(전에 · 바꾼 뒤 30억원 · 단추 하나) · 아직 안 바뀜 · 내 장부에 들어온 돈 0(전에는 '업체' 30억이 적혔다) · AI 0",
    rgAskTitle === '한솔테크(주) — 이렇게 바꿀까요?' && rgAskRows.some((r) => /바꾼 뒤/.test(r) && /30억원/.test(r)) && (await rgAsk.getByTestId('cmd-action').count()) === 1 && (await rgAsk.getByTestId('cmd-undo').count()) === 0
    && ((await clientOf('cli_hansol'))?.factValues?.revenue ?? '') === rgRev0 && !(await stored('"name":"업체"')) && aiBodies.length === aiJn, { rgAskTitle, rgAskRows, rgRev0 })
  await shot(page.getByTestId('home-act'), 'refer-edit-390')
  await rgAsk.getByTestId('cmd-action').click()
  await page.waitForFunction(() => !!document.querySelector('[data-testid="home-act-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 }).catch(() => {})
  const rgRev1 = (await clientOf('cli_hansol'))?.factValues?.revenue ?? ''
  check('RG4 [이렇게 바꾸기] → 그 회사 매출 칸에 30억 · [되돌리기] · 내 장부(매출 · 비용)에는 아무것도 안 생김', rgRev1 === '3000000000' && /매출을 바꿨어요/.test(await page.getByTestId('home-act-card').getByTestId('cmd-title').innerText()) && !(await stored('"name":"업체"')) && !(await stored('"amount":3000000000')), { rgRev1 })
  await page.getByTestId('home-act-card').getByTestId('cmd-undo').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-act"]'), null, { timeout: 8000 }).catch(() => {})
  check('RG4b [되돌리기] → 매출 칸이 전 값으로', ((await clientOf('cli_hansol'))?.factValues?.revenue ?? '') === rgRev0, { now: (await clientOf('cli_hansol'))?.factValues?.revenue ?? '', rgRev0 })
  await say('한솔테크 전화번호 뭐야')
  const rgMemoN0 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)
  await input.fill('그 업체 메모해 줘 대표님이 다음 주에 연락 준다고 함')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => { const box = document.querySelector('[data-testid="home-quick"]'); return !!box && (box.innerText ?? '').includes('다음 주에 연락 준다고') && box.getAttribute('data-busy') === '0' && !!box.querySelector('[data-testid="home-quick-card"]') }, null, { timeout: 10000 }).catch(() => {})
  const rgMemo = (await page.getByTestId('home-quick-card').count()) ? page.getByTestId('home-quick-card') : null
  const rgMemoTitle = rgMemo ? await rgMemo.getByTestId('cmd-title').innerText() : ''
  check("RG5 '그 업체 메모해 줘 …' → 한솔테크 업무 일기에 남길지 묻는 한 장(업체 이름 · 메모 글 · 단추 하나) · 아직 안 적음(전에는 업체 없는 메모로 바로 적혔다)", /한솔테크\(주\) 업무 일기에 이 메모를 남길까요/.test(rgMemoTitle) && !!rgMemo && (await rgMemo.getByTestId('cmd-action').count()) === 1 && (await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)) === rgMemoN0, { rgMemoTitle })
  await input.fill('응')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => !!document.querySelector('[data-testid="home-quick-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 }).catch(() => {})
  const rgMemoRow = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((e) => e.entryType === 'note' && String(e.content ?? '').includes('다음 주에 연락 준다고')) ?? null)
  check("RG6 '응' → 그 메모가 한솔테크 업무 일기에(업체에 걸림) · [되돌리기]", !!rgMemoRow && rgMemoRow.clientId === 'cli_hansol' && rgMemoRow.content === '대표님이 다음 주에 연락 준다고 함', rgMemoRow ? { content: rgMemoRow.content, clientId: rgMemoRow.clientId } : null)
  if (await page.getByTestId('home-quick-card').getByTestId('cmd-undo').count()) await page.getByTestId('home-quick-card').getByTestId('cmd-undo').click()
  await page.waitForTimeout(300)
  // RG7 아직 [넣기] 를 안 누른 판이 떠 있을 때 '아니 4시로' — 넣은 할 일을 찾지 않고 그 판의 시각을 고쳐 다시 띄운다(아직 아무것도 안 넣음)
  const rgP0 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)
  await input.fill('내일 3시 다움에너지 미팅')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="home-ask-cmd-text"]')].some((e) => /3시/.test(e.value)), null, { timeout: 10000 }).catch(() => {})
  await input.fill('아니 4시로')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="home-ask-cmd-text"]')].some((e) => /4시/.test(e.value)), null, { timeout: 10000 }).catch(() => {})
  const rgPTexts = await page.getByTestId('home-ask-cmd-text').evaluateAll((els) => els.map((e) => e.value)).catch(() => [])
  check("RG7 '내일 3시 다움에너지 미팅'(넣을 할 일 판 · 아직 안 누름) 다음 '아니 4시로' → 같은 판이 4시로(다른 할 일을 찾지 않는다) · 아직 아무것도 안 넣음 · AI 0", rgPTexts.length === 1 && /4시/.test(rgPTexts[0]) && !/3시/.test(rgPTexts[0]) && /다움에너지/.test(rgPTexts[0]) && (await page.getByTestId('home-todo-edit').count()) === 0 && (await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').length)) === rgP0 && aiBodies.length === aiJn, { rgPTexts })
  await shot(page.getByTestId('home-ask-cmd'), 'pending-fix-390')
  await page.getByTestId('home-ask-cmd-cancel').click().catch(() => {})
  await page.waitForTimeout(300)
  // RH1 ~ RH7 D-905 말로 적은 것을 말로 고치기 — 방금 적은 돈 '아니 3만 원' · 아직 안 적은 판 · 방금 넣은 할 일의 업체 '아니 다움에너지'
  const finRows = (bucket) => page.evaluate((b) => { const k = Object.keys(localStorage).find((x) => x.startsWith(`axmvp.module.finance.${b}`)); return k ? JSON.parse(localStorage.getItem(k) ?? '[]') : [] }, bucket)
  const taxiRow = async () => (await finRows('expenses')).find((r) => r?.data?.name === '택시비' && /말로 적음/.test(r?.data?.memo ?? '')) ?? null
  const rh0 = await quickSay('택시비 2만 원 비용으로 적어 줘')
  const rhRow0 = await taxiRow()
  check("RH1 '택시비 2만 원 비용으로 적어 줘' → 쓴 돈 20,000원으로 바로 적힘(고칠 것 준비)", !!rhRow0 && rhRow0.data.amount === 20000 && (await rh0.getByTestId('cmd-title').innerText()).includes('쓴 돈으로 적었어요'), rhRow0?.data)
  await input.fill('아니 3만 원')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => { const box = document.querySelector('[data-testid="home-quick"]'); return !!box && (box.innerText ?? '').includes('이렇게 고칠까요') && box.getAttribute('data-busy') === '0' }, null, { timeout: 10000 }).catch(() => {})
  const rhAsk = page.getByTestId('home-quick-card')
  const rhAskRows = await rhAsk.getByTestId('cmd-row').allInnerTexts().catch(() => [])
  const rhRow1 = await taxiRow()
  check("RH2 이어서 '아니 3만 원' → 그 줄을 고칠지 묻는 한 장(금액 20,000원 → 30,000원 · 단추 하나) · 아직 그대로 · 새 줄 0 · AI 0", rhAskRows.some((r) => /20,000원/.test(r) && /30,000원/.test(r)) && (await rhAsk.getByTestId('cmd-action').count()) === 1 && rhRow1?.data?.amount === 20000 && (await finRows('expenses')).filter((r) => r?.data?.name === '택시비' && /말로 적음/.test(r?.data?.memo ?? '')).length === 1 && aiBodies.length === aiJn, { rhAskRows, amount: rhRow1?.data?.amount })
  await shot(page.getByTestId('home-quick'), 'money-fix-390')
  await input.fill('응')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => !!document.querySelector('[data-testid="home-quick-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 }).catch(() => {})
  const rhRow2 = await taxiRow()
  check("RH3 '응' → 같은 줄이 30,000원으로(새 줄 0 · 같은 id) · [되돌리기]", rhRow2?.data?.amount === 30000 && rhRow2?.id === rhRow0?.id && (await page.getByTestId('home-quick-card').getByTestId('cmd-title').innerText()).includes('고쳤어요'), rhRow2?.data)
  await page.getByTestId('home-quick-card').getByTestId('cmd-undo').click().catch(() => {})
  await page.waitForFunction(() => !document.querySelector('[data-testid="home-quick"]'), null, { timeout: 8000 }).catch(() => {})
  check('RH4 [되돌리기] → 다시 20,000원', (await taxiRow())?.data?.amount === 20000, (await taxiRow())?.data)
  // 이 장면에서 적은 택시비 줄은 치운다(뒤 장면의 '택시비' 찾기에 섞이지 않게)
  if (rhRow0) await page.evaluate((id) => { const k = Object.keys(localStorage).find((x) => x.startsWith('axmvp.module.finance.expenses')); if (k) localStorage.setItem(k, JSON.stringify(JSON.parse(localStorage.getItem(k) ?? '[]').filter((r) => r.id !== id))) }, rhRow0.id)
  // 아직 안 적은 판 — '주차비 5천 원 썼어'(한 번 누르는 판) 다음 '아니 8천 원'
  const parkN = async () => (await finRows('expenses')).filter((r) => r?.data?.name === '주차비').length
  // 앞 장면에서 적은 주차비 줄이 있을 수 있다 — 늘었나로 본다
  const parkN0 = await parkN()
  const rhP = await quickSay('주차비 5천 원 썼어')
  await input.fill('아니 8천 원')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => { const box = document.querySelector('[data-testid="home-quick"]'); return !!box && (box.innerText ?? '').includes('8,000원') && box.getAttribute('data-busy') === '0' }, null, { timeout: 10000 }).catch(() => {})
  const rhPTitle = await page.getByTestId('home-quick-card').getByTestId('cmd-title').innerText().catch(() => '')
  check("RH5 아직 안 누른 판('주차비 5,000원 — 쓴 돈으로 적을까요?') 다음 '아니 8천 원' → 같은 판이 8,000원으로(아직 아무것도 안 적음)", !!rhP && /주차비 8,000원 — 쓴 돈으로 적을까요/.test(rhPTitle) && (await parkN()) === parkN0, { rhPTitle, parkN0, now: await parkN() })
  await page.getByTestId('home-quick-card').getByTestId('cmd-action').click().catch(() => {})
  await page.waitForFunction(() => !!document.querySelector('[data-testid="home-quick-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 }).catch(() => {})
  check('RH5b [쓴 돈으로 적기] → 주차비 8,000원 한 줄', (await finRows('expenses')).some((r) => r?.data?.name === '주차비' && r?.data?.amount === 8000), null)
  if (await page.getByTestId('home-quick-card').getByTestId('cmd-undo').count()) await page.getByTestId('home-quick-card').getByTestId('cmd-undo').click()
  await page.waitForTimeout(300)
  // 방금 넣은 할 일의 업체 — '한솔테크 미팅 모레 2시로 잡아 줘'(바로 넣음) 다음 '아니 다움에너지'
  const rhJ0 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').map((e) => e.id))
  await input.fill('한솔테크 미팅 모레 2시로 잡아 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction((ids) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').some((e) => !ids.includes(e.id)), rhJ0, { timeout: 10000 }).catch(() => {})
  const rhNew = await page.evaluate((ids) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((e) => !ids.includes(e.id)) ?? null, rhJ0)
  await input.fill('아니 다움에너지')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'choose', null, { timeout: 10000 }).catch(() => {})
  const rhHead = await page.getByTestId('home-todo-edit-head').innerText().catch(() => '')
  check("RH6 할 일을 넣은 뒤 '아니 다움에너지' → 방금 넣은 할 일 한 줄 '이 할 일이 맞나요? — 누르면 업체를 다움에너지로 바꿔요'(아직 안 바뀜) · AI 0", !!rhNew && rhNew.clientId === 'cli_hansol' && /이 할 일이 맞나요/.test(rhHead) && /다움에너지로 바꿔요/.test(rhHead) && aiBodies.length === aiJn, { rhHead, rhNew: rhNew ? { content: rhNew.content, clientId: rhNew.clientId } : null })
  await shot(page.getByTestId('home-todo-edit'), 'todo-client-390')
  await input.fill('응')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done', null, { timeout: 8000 }).catch(() => {})
  const rhAfter = rhNew ? await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((e) => e.id === id) ?? null, rhNew.id) : null
  check("RH7 '응' → 그 할 일이 다움에너지 일로(업체 칸 · 글 속 이름) · 날짜 그대로 · [되돌리기]", rhAfter?.clientId === 'cli_daum' && /다움에너지/.test(rhAfter?.content ?? '') && !/한솔테크/.test(rhAfter?.content ?? '') && rhAfter?.dueDate === rhNew?.dueDate && (await page.getByTestId('home-todo-edit-undo').count()) === 1, rhAfter ? { content: rhAfter.content, clientId: rhAfter.clientId } : null)
  await page.getByTestId('home-todo-edit-close').click().catch(() => {})
  if (rhNew) await page.evaluate((id) => localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').filter((e) => e.id !== id))), rhNew.id)
  await page.waitForTimeout(300)
  // (가리킬 업체가 없을 때 — 전체 일정으로 답하지 않고 새 업체 등록 창을 열지 않는 것은 단위 시험 test:homeask D-903 이 잰다: 여기서 보내면 AI 를 부른다)
  const jn3 = await say('오늘 뭐 했지')
  const jn3title = await jn3.getByTestId('cmd-title').innerText()
  check("JN3 '오늘 뭐 했지' → 오늘 기록 한 장(n건 또는 아직 없다고 — 지어내지 않음) · AI 0", (await jn3.getAttribute('data-kind')) === 'week' && (/^오늘 기록 \d+건/.test(jn3title) || /오늘 남긴 기록이 아직 없어요/.test(jn3title)) && aiBodies.length === aiJn, jn3title)
  await shot(jn3, 'day-390')
  const jn3b = await say('한솔테크 언제 계약했어')
  check("JN3b '한솔테크 언제 계약했어' → 업체 한 줄(계약)", (await jn3b.getAttribute('data-kind')) === 'client-info' && (await jn3b.getByTestId('cmd-row').allInnerTexts()).some((r) => r.includes('계약')), await jn3b.getByTestId('cmd-row').allInnerTexts())
  const canScroll = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 200)
  await input.fill('맨 아래로 내려 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => window.scrollY > 100, null, { timeout: 5000 }).catch(() => {})
  const jn4y = await page.evaluate(() => window.scrollY)
  check("JN4 '맨 아래로 내려 줘' → 판 없이 바로 화면이 내려감 · 알림 한 줄(AI 0 · 질문칸 비움)", (!canScroll || jn4y > 100) && (await page.getByText('맨 아래로 내렸어요').count()) >= 1 && (await input.inputValue()) === '' && aiBodies.length === aiJn, { canScroll, jn4y })
  const jn4b = await openSay('백업 받아 줘', /\/settings\?tab=data/)
  check("JN4b '백업 받아 줘' → 설정 › 데이터(백업 내려받기가 있는 곳)", /\/settings\?tab=data/.test(jn4b), jn4b)
  // JN6 D-804 · D-807 하지 말라는 말 · 해도 되냐는 말은 아무것도 바꾸지 않는다(말한 것과 거꾸로 하지 않게)
  const jn6before = (await clientOf('cli_mirae'))?.sales?.stage ?? 'lead'
  for (const q of ['미래바이오랩 2차 미팅으로 옮기지 마', '미래바이오랩 2차 미팅으로 옮겨도 돼']) {
    await page.getByTestId('home-ask-input').fill(q)
    await page.getByTestId('home-ask-send').click()
    await page.waitForTimeout(1200)
  }
  check("JN6 '미래바이오랩 2차 미팅으로 옮기지 마' · '…옮겨도 돼' → 옮기지 않음(영업 단계 판 0 · 단계 그대로)", (await page.locator('[data-testid="home-act-card"][data-kind="stage"]').count()) === 0 && ((await clientOf('cli_mirae'))?.sales?.stage ?? 'lead') === jn6before, { before: jn6before, now: (await clientOf('cli_mirae'))?.sales?.stage ?? 'lead' })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()

  // SC1 ~ SC3 D-811 일정 묻기 넓히기(밀린 일 · 업체 한 곳) · D-812 영업 단계 한 줄
  const sc1 = await say('밀린 일 뭐야')
  const sc1title = await sc1.getByTestId('cmd-title').innerText()
  check("SC1 '밀린 일 뭐야' → 밀린 일 한 장(n개 또는 없다고) · 넘침 0", (await sc1.getAttribute('data-kind')) === 'schedule' && /밀린/.test(sc1title) && (await overflowX(page)) <= 0, sc1title)
  await shot(sc1, 'late-390')
  const sc2 = await say('선한식품 할 일 뭐 있어')
  const sc2title = await sc2.getByTestId('cmd-title').innerText()
  check("SC2 '선한식품 할 일 뭐 있어' → 그 업체에 걸린 할 일 · 약속만 · [업체 화면 열기] · 넘침 0", (await sc2.getAttribute('data-kind')) === 'schedule' && sc2title.startsWith('선한식품') && (await sc2.locator('[data-testid="cmd-link"][data-path="/ops/clients/cli_seon"]').count()) === 1 && (await overflowX(page)) <= 0, sc2title)
  // SC2b D-859 업체와 때를 같이 말하면 그 업체 것 가운데 그때 것만(전에는 업체를 잊고 그날 전체 일정)
  const sc2b = await say('내일 선한식품 할 일 뭐 있어')
  const sc2btitle = await sc2b.getByTestId('cmd-title').innerText()
  check("SC2b '내일 선한식품 할 일 뭐 있어' → '선한식품 — 내일 …' 한 장(그 업체 것만 · [업체 화면 열기])", (await sc2b.getAttribute('data-kind')) === 'schedule' && /^선한식품 — 내일/.test(sc2btitle) && (await sc2b.locator('[data-testid="cmd-link"][data-path="/ops/clients/cli_seon"]').count()) === 1 && (await overflowX(page)) <= 0, sc2btitle)
  const sc3 = await say('선한식품 영업 단계 뭐야')
  const sc3title = await sc3.getByTestId('cmd-title').innerText()
  check("SC3 '선한식품 영업 단계 뭐야' → 영업 보드의 그 칸 이름 한 줄", (await sc3.getAttribute('data-kind')) === 'client-info' && sc3title.includes('영업 단계'), sc3title)

  // OD1 ~ OD3 D-814 서류 요청 문구 · 매일 하는 일 · 하지 말라는 설정 말
  const od1 = await say('선한식품 서류 요청해 줘')
  const od1title = await od1.getByTestId('cmd-title').innerText()
  check("OD1 '선한식품 서류 요청해 줘' → 보낼 문구 한 장(보내는 것은 사람이 — 저장 · 발송 0) · 넘침 0", ((await od1.getAttribute('data-kind')) ?? '').startsWith('client') && od1title.includes('선한식품') && (await overflowX(page)) <= 0, od1title)
  const od2 = await say('매일 하는 일 뭐야')
  const od2title = await od2.getByTestId('cmd-title').innerText()
  check("OD2 '매일 하는 일 뭐야' → 매일 고정 할 일 한 장(n개 또는 없다고)", (await od2.getAttribute('data-kind')) === 'schedule' && /매일/.test(od2title), od2title)
  const od3theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  await input.fill('테마 초록으로 바꾸지 마')
  await page.getByTestId('home-ask-send').click()
  await page.waitForTimeout(1200)
  check("OD3 '테마 초록으로 바꾸지 마' → 테마를 바꾸지 않음(설정 판 0)", (await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === od3theme && (await page.getByTestId('home-quick-card').count()) === 0, od3theme)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()

  // MC1 ~ MC2 D-808 '○○ 계약했어' → 계약 완료 창 · D-809 '알림 뭐 있어' → 지금 챙길 것 한 장
  const mc2 = await say('알림 뭐 있어')
  const mc2title = await mc2.getByTestId('cmd-title').innerText()
  check("MC2 '알림 뭐 있어' → 지금 챙길 것 한 장(n건 또는 없다고) · [오늘 열기] · AI 0 · 넘침 0", (await mc2.getAttribute('data-kind')) === 'inbox' && (/^지금 챙길 것 \d+건/.test(mc2title) || /없어요/.test(mc2title)) && (await mc2.locator('[data-testid="cmd-link"][data-path="/"]').count()) === 1 && (await overflowX(page)) <= 0, mc2title)
  await shot(mc2, 'alerts-390')
  const mc1status = (await clientOf('cli_mirae'))?.status
  await input.fill('미래바이오랩 계약했어')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/sales\/board/, { timeout: 10000 }).catch(() => {})
  const mc1ok = await page.getByTestId('contract-close').waitFor({ timeout: 10000 }).then(() => true).catch(() => false)
  check("MC1 '미래바이오랩 계약했어' → 영업 보드에서 그 업체 계약 완료 창이 바로(말만으로는 저장하지 않음 — 아직 계약 전 그대로)", mc1ok && (await clientOf('cli_mirae'))?.status === mc1status, page.url())
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()

  // Y1 ~ Y2 D-774 업체 화면의 깊은 길 — 말하기 대본 · 진단서
  await input.fill('한솔테크 말하기 대본 보여 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/ops\/clients\/cli_hansol/, { timeout: 10000 })
  const talkOk = await page.getByTestId('talk-sheet').waitFor({ timeout: 10000 }).then(() => true).catch(() => false)
  check("Y1 '한솔테크 말하기 대본 보여 줘' → 그 업체 화면에서 말하기 대본이 바로 열림", talkOk, page.url())
  await shot(page, 'deep-talk-390')
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  await page.getByTestId('home-ask-input').fill('한솔테크 진단서 뽑아 줘')
  await page.getByTestId('home-ask-send').click()
  await page.waitForURL(/\/ops\/clients\/cli_hansol/, { timeout: 10000 })
  const diagOk = await page.getByTestId('diagnosis-preview').waitFor({ timeout: 10000 }).then(() => true).catch(() => false)
  check("Y2 '한솔테크 진단서 뽑아 줘' → 맞춤 진단서가 바로 열림", diagOk, page.url())

  // S7 설정 화면 칸
  await page.goto(BASE + '/settings', { waitUntil: 'networkidle' })
  await page.getByTestId('settings-speak').scrollIntoViewIfNeeded().catch(() => {})
  const speakRow = page.getByTestId('settings-speak')
  await speakRow.locator('[data-testid="settings-speak-option"][data-value="on"]').click()
  check("S7 설정 › 계정 · 보기 '답 소리로 듣기' [끔 · 켬] — 켜면 기억 · 켰다고 한 번 읽어 줌 · 단추 40px · 넘침 0", (await page.evaluate(() => localStorage.getItem('axmvp.speak.mode'))) === 'on' && (await page.evaluate(() => window.__spoken.length)) >= 1 && ((await speakRow.locator('[data-testid="settings-speak-option"]').first().boundingBox())?.height ?? 0) >= 39.5 && (await overflowX(page)) <= 0)
  await shot(speakRow, 'settings-speak-390')
  await speakRow.locator('[data-testid="settings-speak-option"][data-value="off"]').click()
  check('Q · W · S JS 오류 0', errors.length === 0, errors)
  await ctx.close()
}

/* ================= 1440 AI 비서 · 작업판 · 찾기 · 오른쪽 판 · 모듈 대화창 ================= */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  await ctx.clock.install({ time: nowDate() })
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
  // C1b D-864 AI 비서에서도 이어 묻기 · 고쳐 말하기 — '아니 내일' = '내일 일정 뭐 있어'(오늘 대화창과 같은 규칙 · 일정 한 장 · AI 0)
  {
    const cmdN = await page.getByTestId('as-cmd').count()
    await page.getByTestId('as-input').fill('아니 내일')
    await page.getByTestId('as-send').click()
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, cmdN, { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(400)
    const fixCard = page.getByTestId('as-cmd').last()
    const fixMe = await page.getByTestId('as-me').last().innerText()
    check("C1b AI 비서 '오늘 일정 뭐 있어' 다음 '아니 내일' → 내 말 '내일 일정 뭐 있어' · 내일 일정 한 장 · AI 0", (await page.getByTestId('as-cmd').count()) === cmdN + 1 && (await fixCard.getAttribute('data-kind')) === 'schedule' && /내일/.test(await fixCard.getByTestId('cmd-title').innerText()) && fixMe.includes('내일 일정 뭐 있어') && chatCalls().length === c0, `${fixMe} · ${await fixCard.innerText().catch(() => '')}`.slice(0, 200))
    await page.getByTestId('as-input').fill('모레는?')
    await page.getByTestId('as-send').click()
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, cmdN + 1, { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(400)
    // 모레 일정의 머리 글은 날짜('12/12은 …')로 나온다 — 내 말풍선의 온전한 말과 일정 한 장으로 본다
    const nextMe = (await page.getByTestId('as-me').last().innerText()).replace(/\s+/g, ' ')
    check("C1c 이어서 '모레는?' → 내 말 '모레 일정 뭐 있어' · 일정 한 장(AI 0)", (await page.getByTestId('as-cmd').count()) === cmdN + 2 && (await page.getByTestId('as-cmd').last().getAttribute('data-kind')) === 'schedule' && nextMe.includes('모레 일정 뭐 있어') && chatCalls().length === c0, nextMe)
    await shot(page, 'assistant-follow-1440')
  }
  // C1d ~ C1e D-904 AI 비서에서도 — 가리킨 업체의 정보 고치기는 한 번 누르는 판 · '응' 으로 끝까지(오늘 대화창과 같은 함수 · AI 0)
  {
    const hansol = () => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((r) => r.id === 'cli_hansol') ?? null)
    const emp0 = (await hansol())?.employeeCount ?? ''
    const cmdN = await page.getByTestId('as-cmd').count()
    await page.getByTestId('as-input').fill('한솔테크 전화번호 뭐야')
    await page.getByTestId('as-send').click()
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, cmdN, { timeout: 10000 }).catch(() => {})
    await page.getByTestId('as-input').fill('거기 직원 37명으로 고쳐 줘')
    await page.getByTestId('as-send').click()
    await page.getByTestId('home-act-card').waitFor({ timeout: 10000 }).catch(() => {})
    await page.waitForFunction(() => document.querySelector('[data-testid="as-act"]')?.getAttribute('data-busy') === '0', null, { timeout: 10000 }).catch(() => {})
    const askTitle = await page.getByTestId('home-act-card').getByTestId('cmd-title').innerText().catch(() => '')
    check("C1d AI 비서 '한솔테크 전화번호 뭐야' 다음 '거기 직원 37명으로 고쳐 줘' → 바꿀지 묻는 한 장(단추 하나) · 아직 안 바뀜 · AI 0", askTitle === '한솔테크(주) — 이렇게 바꿀까요?' && (await page.getByTestId('home-act-card').getByTestId('cmd-action').count()) === 1 && ((await hansol())?.employeeCount ?? '') === emp0 && chatCalls().length === c0, { askTitle, emp0 })
    await shot(page, 'assistant-refer-edit-1440')
    await page.getByTestId('as-input').fill('응')
    await page.getByTestId('as-send').click()
    await page.waitForFunction(() => !!document.querySelector('[data-testid="home-act-card"] [data-testid="cmd-undo"]'), null, { timeout: 10000 }).catch(() => {})
    const emp1 = (await hansol())?.employeeCount ?? ''
    check("C1e '응' → 그 회사 직원 수 칸이 37명 · [되돌리기] · AI 0", emp1 === '37명' && chatCalls().length === c0, { emp1 })
    if (await page.getByTestId('home-act-card').getByTestId('cmd-undo').count()) await page.getByTestId('home-act-card').getByTestId('cmd-undo').click()
    await page.waitForFunction(() => !document.querySelector('[data-testid="as-act"]'), null, { timeout: 8000 }).catch(() => {})
    check('C1f [되돌리기] → 직원 수 칸이 전 값으로', ((await hansol())?.employeeCount ?? '') === emp0, { now: (await hansol())?.employeeCount ?? '', emp0 })
  }
  await page.getByTestId('as-input').fill('일정 열어 줘')
  await page.getByTestId('as-send').click()
  await page.waitForURL(/\/ops\/calendar/, { timeout: 8000 }).catch(() => {})
  check("C2 '일정 열어 줘' → 일정 화면(AI 0)", /\/ops\/calendar/.test(page.url()) && chatCalls().length === c0, page.url())
  // OP4 D-799 '홈으로 가 줘' — 한 글자 이름이라 찾기가 못 잡던 말
  await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  await page.getByTestId('as-input').fill('홈으로 가 줘')
  await page.getByTestId('as-send').click()
  await page.waitForFunction(() => location.pathname === '/', null, { timeout: 8000 }).catch(() => {})
  check("OP4 AI 비서 '홈으로 가 줘' → 오늘 화면(AI 0)", new URL(page.url()).pathname === '/' && chatCalls().length === c0, page.url())
  // D-767 AI 비서 — 업체 판정 한 장(규칙) 먼저 → AI 가 이어서 설명 · 업체 한 줄은 AI 0
  await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  {
    const n0 = chatCalls().length
    const cmd0 = await page.getByTestId('as-cmd').count()
    await page.getByTestId('as-input').fill('한솔테크 뭐부터 제안해?')
    await page.getByTestId('as-send').click()
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, cmd0, { timeout: 10000 })
    const vc = page.getByTestId('as-cmd').last()
    const kind = await vc.getAttribute('data-kind')
    await page.waitForFunction(() => !document.querySelector('[data-testid="as-busy"]'), null, { timeout: 20000 }).catch(() => {})
    const sent = chatCalls().at(-1)?.user ?? ''
    check("P1 AI 비서 '한솔테크 뭐부터 제안해?' → 판정 한 장(맞춤 추천과 같은 줄 · '도우미') 먼저 → AI 가 이어서(판정 칸은 한 번만 보냄)", kind === 'client-verdict' && chatCalls().length === n0 + 1 && sent.includes('OS 모듈 판정') && !sent.includes('모듈 계산 결과'), { kind, calls: chatCalls().length - n0 })
    await shot(vc, 'assistant-verdict-1440')
    const n1 = chatCalls().length
    const cmd1 = await page.getByTestId('as-cmd').count()
    await page.getByTestId('as-input').fill('한솔테크 전화번호 뭐야')
    await page.getByTestId('as-send').click()
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, cmd1, { timeout: 10000 })
    await page.waitForTimeout(800)
    const ic = page.getByTestId('as-cmd').last()
    check('P2 AI 비서 업체 한 줄(전화) → 결과 한 장으로 끝 · AI 0(이름 · 전화를 AI 에 보내지 않음)', (await ic.getAttribute('data-kind')) === 'client-info' && (await ic.innerText()).includes('010-2345-6789') && chatCalls().length === n1 && !llm.some((x) => x.user.includes('010-2345-6789')))
    // P4 ~ P5 D-783 · D-784 AI 비서 — 설계서 · 목록 한 장 먼저 → 그 숫자로 AI 가 이어서
    {
      const n2 = chatCalls().length
      const cmd2 = await page.getByTestId('as-cmd').count()
      await page.getByTestId('as-input').fill('한솔테크 청년 2명 뽑으면 얼마 받아')
      await page.getByTestId('as-send').click()
      await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, cmd2, { timeout: 10000 })
      const dc = page.getByTestId('as-cmd').last()
      const dTitle = await dc.getByTestId('cmd-title').innerText()
      const amount = /약 [\d,]+만원/.exec(dTitle)?.[0] ?? ''
      await page.waitForFunction(() => !document.querySelector('[data-testid="as-busy"]'), null, { timeout: 20000 }).catch(() => {})
      const sentD = chatCalls().at(-1)?.user ?? ''
      check("P4 AI 비서 '한솔테크 청년 2명 뽑으면 얼마 받아' → 설계서 한 장('도우미') 먼저 → 그 숫자로 AI 설명(보낸 자료에 '모듈 계산 결과' · 같은 금액)", (await dc.getAttribute('data-kind')) === 'design' && amount !== '' && chatCalls().length === n2 + 1 && sentD.includes('모듈 계산 결과') && sentD.includes(amount.replace('약 ', '')), { dTitle, calls: chatCalls().length - n2 })
      await shot(dc, 'assistant-design-1440')
      const n3 = chatCalls().length
      const cmd3 = await page.getByTestId('as-cmd').count()
      await page.getByTestId('as-input').fill('우리 고객 몇 곳이야')
      await page.getByTestId('as-send').click()
      await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, cmd3, { timeout: 10000 })
      await page.waitForTimeout(800)
      const cc = page.getByTestId('as-cmd').last()
      check("P5 AI 비서 '우리 고객 몇 곳이야' → 계약 고객 · 잠재고객 수 한 장으로 끝 · AI 0", (await cc.getAttribute('data-kind')) === 'client-list' && /계약 고객 \d+곳 · 잠재고객 \d+곳/.test(await cc.getByTestId('cmd-title').innerText()) && chatCalls().length === n3, await cc.getByTestId('cmd-title').innerText())
    }
    const nSet = chatCalls().length
    await page.getByTestId('as-input').fill('글자 크게 해 줘')
    await page.getByTestId('as-send').click()
    await page.getByTestId('as-quick').waitFor({ timeout: 8000 })
    check("P3 AI 비서 '글자 크게 해 줘' → 그 자리에서 바뀜 · AI 0", (await page.evaluate(() => document.documentElement.getAttribute('data-text-scale'))) === 'large' && chatCalls().length === nSet)
    await page.getByTestId('as-input').fill('글자 기본으로 바꿔 줘')
    await page.getByTestId('as-send').click()
    await page.waitForFunction(() => document.documentElement.getAttribute('data-text-scale') === 'default', null, { timeout: 8000 }).catch(() => {})
    await page.getByTestId('as-quick').getByTestId('cmd-close').click().catch(() => {})
    // CP6 D-831 AI 비서 — 이어 말하면 첫 마디를 하고 나머지는 입력칸에(대화는 한 번에 한 턴)
    await page.getByTestId('as-input').fill('글자 크게 하고 테마 초록으로 바꿔 줘')
    await page.getByTestId('as-send').click()
    await page.waitForFunction(() => document.documentElement.getAttribute('data-text-scale') === 'large' && (document.querySelector('[data-testid="as-input"]')?.value ?? '').includes('테마'), null, { timeout: 8000 }).catch(() => {})
    const cp6 = await page.getByTestId('as-input').inputValue()
    check("CP6 AI 비서 '글자 크게 하고 테마 초록으로 바꿔 줘' → 글자는 바로 커지고 · 나머지('테마 초록으로 바꿔 줘')는 입력칸에 · AI 0", (await page.evaluate(() => document.documentElement.getAttribute('data-text-scale'))) === 'large' && cp6 === '테마 초록으로 바꿔 줘' && chatCalls().length === nSet, cp6)
    await page.getByTestId('as-input').fill('글자 기본으로 바꿔 줘')
    await page.getByTestId('as-send').click()
    await page.waitForFunction(() => document.documentElement.getAttribute('data-text-scale') === 'default', null, { timeout: 8000 }).catch(() => {})
    await page.getByTestId('as-quick').getByTestId('cmd-close').click().catch(() => {})
  }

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

  // D3b · D3c D-869 찾기에서도 이어 묻기 — '오늘 일정 뭐 있어' 를 넘긴 뒤 찾기에 '내일은?' → 맨 위 '바로 하기' 가 내일 일정 → Enter → AI 비서가 '내일 일정 뭐 있어' 로
  await page.keyboard.press('Control+k')
  await page.getByTestId('search-input').waitFor({ timeout: 5000 })
  await page.getByTestId('search-input').fill('오늘 일정 뭐 있어')
  await page.waitForTimeout(300)
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/assistant/, { timeout: 8000 })
  await page.locator('[data-testid="as-cmd"][data-kind="schedule"]').first().waitFor({ timeout: 15000 }).catch(() => {})
  await page.keyboard.press('Control+k')
  await page.getByTestId('search-input').waitFor({ timeout: 5000 })
  await page.getByTestId('search-input').fill('내일은?')
  await page.waitForTimeout(300)
  const d3bGroup = (await page.getByTestId('search-group').first().innerText()).trim()
  const d3bTop = await page.getByTestId('search-hit').first().innerText().catch(() => '')
  check("D3b 찾기 '오늘 일정 뭐 있어' 뒤 '내일은?' → 맨 위 '바로 하기' 가 내일 일정", d3bGroup === '바로 하기' && /내일 일정/.test(d3bTop), { d3bGroup, d3bTop })
  await shot(page, 'search-follow-1440')
  const d3bBefore = await page.getByTestId('as-me').count()
  await page.keyboard.press('Enter')
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-me"]').length !== n || /ask=/.test(location.search), d3bBefore, { timeout: 8000 }).catch(() => {})
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-me"]')].some((el) => (el.textContent ?? '').includes('내일 일정 뭐 있어')), null, { timeout: 15000 }).catch(() => {})
  const d3cMe = await page.getByTestId('as-me').allInnerTexts()
  check("D3c Enter → AI 비서가 '내일 일정 뭐 있어' 로 받음(이어받아 고친 온전한 말)", d3cMe.some((x) => x.includes('내일 일정 뭐 있어')), d3cMe.slice(-2))
  await waitIdle(1).catch(() => {})

  // D4 ~ D5 D-815 설정 말 · 방금 거 취소는 어느 대화창에서든 그 자리에서(찾기 → 테마 · 오른쪽 AI 도우미 → 되돌리기)
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  const d4theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  await page.keyboard.press('Control+k')
  await page.getByTestId('search-input').waitFor({ timeout: 5000 })
  await page.getByTestId('search-input').fill('테마 초록으로 바꿔 줘')
  await page.waitForTimeout(300)
  const d4group = (await page.getByTestId('search-group').first().innerText()).trim()
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'emerald-gold', null, { timeout: 5000 }).catch(() => {})
  check("D4 찾기 '테마 초록으로 바꿔 줘' → 맨 위 '바로 하기' → Enter → 그 자리에서 테마가 바뀜(화면은 그대로)", d4group === '바로 하기' && (await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'emerald-gold' && /\/ops\/clients/.test(page.url()), `${d4group} ${page.url()}`)
  if (!(await page.getByTestId('ai-assist-ask').isVisible().catch(() => false))) {
    await openTools(page)
    await page.getByTestId('ai-assist-open').first().click()
  }
  await page.getByTestId('ai-assist-ask').waitFor({ timeout: 5000 })
  await page.getByTestId('ai-assist-ask').fill('방금 거 취소해 줘')
  await page.getByTestId('ai-assist-ask-send').click()
  await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') !== 'emerald-gold', null, { timeout: 5000 }).catch(() => {})
  const d5theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  check("D5 오른쪽 AI 도우미 '방금 거 취소해 줘' → 그 자리에서 되돌림(테마가 바꾸기 전으로 · 화면 그대로 · AI 0)", d5theme !== 'emerald-gold' && (d4theme === null || d5theme === d4theme) && /\/ops\/clients/.test(page.url()), `${d4theme} → ${d5theme}`)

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
  // E2b D-1031 카톡 대화는 붙여 넣는 순간 골라 적는 창으로 — 오른쪽 판 · 모듈 대화창(2,000자에서 끊기지 않게 · AI 0)
  const talkLong = [...Array.from({ length: 60 }, (_, i) => `[${i % 2 ? '한솔테크 김한솔' : '이상호'}] [오전 9:0${i % 9}] ${i}번 안내입니다 천천히 보시고 궁금하신 점 적어 두시면 됩니다`), '[한솔테크 김한솔] [오전 9:30] 정관은 내일 보내드릴게요'].join('\n')
  const pasteTalk = (id) => page.getByTestId(id).evaluate((el, t) => {
    el.focus()
    const dt = new DataTransfer()
    dt.setData('text/plain', t)
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  }, talkLong)
  for (const [path, id, openIt] of [['/ops/clients', 'ai-assist-ask', async () => { await openTools(page); await page.getByTestId('ai-assist-open').first().click(); await page.getByTestId('ai-assist-ask').waitFor({ timeout: 5000 }) }], ['/tools/policy-funding', 'chat-input', () => openChat(page)]]) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
    await openIt()
    await pasteTalk(id)
    await page.getByTestId('kakao-sheet').waitFor({ timeout: 8000 }).catch(() => {})
    await page.getByTestId('kakao-docs').waitFor({ timeout: 4000 }).catch(() => {})
    check(`E2b ${path} 대화창에 긴 카톡 대화를 붙이면 골라 적는 창(맨 끝 말까지)`, (await page.getByTestId('kakao-sheet').count()) === 1 && (await page.getByTestId('kakao-sheet').innerText()).includes('정관') && !decodeURIComponent(page.url()).includes('안내입니다'), page.url())
    await page.keyboard.press('Escape')
  }
  await page.goto(BASE + '/tools/tax?m=calc&c=t2', { waitUntil: 'networkidle' })
  // JN5 D-802 화면 손짓 — 모듈 대화창에서도 그 자리에서('뒤로 가 줘' → 앞 화면 · AI 비서로 넘기지 않음)
  await page.goto(BASE + '/tools/policy-funding', { waitUntil: 'networkidle' })
  await openChat(page)
  await page.getByTestId('chat-input').fill('뒤로 가 줘')
  await page.getByTestId('chat-send').click()
  await page.waitForURL(/\/tools\/tax\?m=calc&c=t2/, { timeout: 8000 }).catch(() => {})
  check("JN5 모듈 대화창 '뒤로 가 줘' → 앞 화면(세금 계산기)으로 · AI 비서로 안 넘어감", /\/tools\/tax\?m=calc&c=t2/.test(page.url()) && !/\/assistant/.test(page.url()), page.url())
  await page.goto(BASE + '/tools/policy-funding', { waitUntil: 'networkidle' })
  await openChat(page)
  check('E3 모듈 대화창에 마이크', (await page.getByTestId('chat-mic').count()) === 1)
  await page.getByTestId('chat-input').fill('오늘 콘텐츠 3개 뽑아 줘')
  await page.getByTestId('chat-send').click()
  await page.waitForURL(/\/assistant/, { timeout: 8000 }).catch(() => {})
  await page.locator('[data-testid="as-cmd"][data-kind="content"]').waitFor({ timeout: 15000 }).catch(() => {})
  check('E4 모듈 대화창 일 시키기 → AI 비서에서 결과', /\/assistant/.test(page.url()) && (await page.locator('[data-testid="as-cmd"][data-kind="content"]').count()) === 1, page.url())
  await waitIdle(1).catch(() => {})
  // E6 D-782 업체 화면의 AI 도우미 — 이름을 말하지 않아도 그 업체 일(바꾸는 말은 이름을 붙여 AI 비서로 · 거기서 그 화면 함수로 저장)
  await page.goto(BASE + '/ops/clients/cli_mirae', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await openTools(page)
  await page.getByTestId('ai-assist-open').first().click()
  await page.getByTestId('ai-assist-ask').waitFor({ timeout: 5000 })
  await page.getByTestId('ai-assist-ask').fill('보류로 해 줘')
  await page.getByTestId('ai-assist-ask-send').click()
  await page.waitForURL(/\/assistant/, { timeout: 8000 }).catch(() => {})
  await page.getByTestId('as-act').waitFor({ timeout: 15000 }).catch(() => {})
  await page.waitForFunction(() => document.querySelector('[data-testid="as-act"]')?.getAttribute('data-busy') === '0', null, { timeout: 10000 }).catch(() => {})
  const e6 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((r) => r.id === 'cli_mirae')?.sales?.stage ?? '')
  check("E6 업체 화면 AI 도우미 '보류로 해 줘'(이름 없이) → AI 비서가 그 업체 영업 단계를 보류로 · [되돌리기]", /\/assistant/.test(page.url()) && e6 === 'hold' && (await page.getByTestId('as-act').getByTestId('cmd-undo').count()) === 1, { url: page.url(), e6 })
  await page.getByTestId('as-act').getByTestId('cmd-undo').click().catch(() => {})
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((r) => r.id === 'cli_mirae')?.sales?.stage ?? '') !== 'hold', null, { timeout: 10000 }).catch(() => {})
  // E7 D-790 오른쪽 AI 도우미 — 화면 쓰는 법을 물으면 사용법 안내의 그 메뉴 글로
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  await openTools(page)
  await page.getByTestId('ai-assist-open').first().click()
  await page.getByTestId('ai-assist-ask').waitFor({ timeout: 5000 })
  await page.getByTestId('ai-assist-ask').fill('일정 화면은 뭐 하는 곳이야')
  await page.getByTestId('ai-assist-ask-send').click()
  await page.waitForURL(/\/guide\?m=calendar/, { timeout: 8000 }).catch(() => {})
  check("E7 오른쪽 AI 도우미 '일정 화면은 뭐 하는 곳이야' → 사용법 안내의 일정 글(AI 0)", /\/guide\?m=calendar/.test(page.url()), page.url())
  check('E5 JS 오류 0', errors.length === 0, errors)
  await ctx.close()
}

/* ================= 390 AI 비서 — 작업판 자리 ================= */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await ctx.clock.install({ time: nowDate() })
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
