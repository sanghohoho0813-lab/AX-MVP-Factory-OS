/**
 * qa:assistant — D-711 AI 비서(Claude 처럼 대화 · 모든 대화가 같이 쓰는 기억 · 업체 자료를 보고 답).
 *
 * 브라우저 → /api/ai-assist 는 진짜 서버 함수(api/ai-assist.js)를 이 프로세스에서 부른다(Playwright route) · 공급자(Gemini)는 가짜.
 *
 *  1440  왼쪽 메뉴 'AI 비서' · 빈 화면(인사 · 한 줄 · 질문 세 개) · 빈 칸이면 보내기 꺼짐
 *        → "한솔테크 정책자금 … 기억해 줘: …" → assistant.chat · 보낸 자료에 그 업체 판정 · 할 일 · 대표 이름 0 · 휴대폰 0
 *        → 진행 단계(질문 읽기 · 기억/할 일 같이 보냄 · 답 쓰는 중 n초) → 답 본문 · 모델 꼬리표
 *        → 문서 카드 → 오른쪽 판이 저절로 열림(제목 · 표 · 굵은 글) · 복사 · 고치기 → 저장 · 새로 고쳐도 고친 글
 *        → '기억했어요' 두 줄(답이 고른 것 + 직접 말한 것) · [취소] → 기억 창고에서 빠짐
 *        → 할 일 [할 일로] → '넣었어요' · 일정(업무 일기)에 그 업체 · 기한
 *        → 답 아래 '… 같이 보고 답했어요' · 이어서 누를 말 → 누르면 바로 다음 질문
 *        → 같은 대화 다음 질문 → 보낸 자료에 '앞선 대화'
 *        → [새 대화] → 다른 대화에서도 '내 기억'(직접 말한 것) · 앞선 대화 없음
 *        → 새로 고침 → 왼쪽 목록에 두 대화(오늘) · 누르면 그대로 · 지우기 한 번 더 묻기
 *        → 기억 창고(직접 넣기 · 고정 · 고치기 · 지우기)
 *        → 글 파일 넣기(녹취록 .txt) → 칩 · 보낸 자료 '첨부' 에 녹취 글(줄바꿈째) · 이름 가림 · '배운 것' 기억
 *        → 업체 묶기(한솔테크) → 이름 없이 물어도 그 업체 자료 · 목록에 업체 이름
 *        → AI 키 없음 → 오류 말풍선 [다시 보내기] → 키 되살리고 누르면 답
 *        → 느린 답 [멈추기] → 쓰는 중 사라짐 · 오류 말풍선 0
 *        → Enter 보내기 · Shift+Enter 줄바꿈
 *  390   넘침 0 · 보내기 44px · 목록 · 문서 판이 화면을 덮고 닫기 · 질문칸 보임
 *
 *   node e2e/assistant.mjs http://localhost:4390        (ASSISTANT_SHOTS=<폴더> 면 사진)
 */
import { chromium } from 'playwright'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { seedScript } from './seed.mjs'
import { makeDocx } from './fixtures/office.mjs'
import { openTools } from './pageTools.mjs'

const fromRoot = (p) => import(pathToFileURL(path.resolve(p)).href)
const { default: handler, __resetAiAssistState } = await fromRoot('api/ai-assist.js')

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.env.ASSISTANT_SHOTS ?? ''
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c || d === undefined ? '' : ' ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 600)}`)
}

const OWNER = 'Bearer owner-e2e-token-aaaaaaaaaaaa'
const G_KEY = 'gem-e2e-SECRET-778899'
function setEnv(over = {}) {
  for (const k of Object.keys(process.env)) if (/^(AI_|OPENAI_|SUPABASE_|GEMINI_|GOOGLE_API|ANTHROPIC_API|CLAUDE_API)/.test(k)) delete process.env[k]
  for (const [k, v] of Object.entries({ SUPABASE_URL: 'https://qa.supabase.test', SUPABASE_ANON_KEY: 'qa-anon', GEMINI_API_KEY: G_KEY, AI_ASSIST_RATE_PER_MIN: '200', AI_ASSIST_RATE_PER_HOUR: '900', ...over })) if (v !== undefined) process.env[k] = v
  __resetAiAssistState()
}

const DOC_BODY = ['## 한솔테크 정책자금 진행 순서', '', '| 단계 | 할 일 |', '| --- | --- |', '| 1 | **재무제표 3년** 받기 |', '| 2 | 지역신용보증재단 상담 |', '', '- 운전자금 1억 목표', '- 신청은 다음 주'].join('\n')
const ANSWER_MAIN = {
  headline: '한솔테크는 **정책자금부터** 보는 게 좋아요.\n\n- 업력 · 직원 수로 보면 지역신용보증재단이 먼저예요\n- 진행 순서는 문서로 정리해 뒀어요',
  items: [
    { title: '한솔테크 정책자금 계획', tag: '문서', body: DOC_BODY },
    { title: '한솔테크는 운전자금 1억이 급함', tag: '기억', ref: 'c1' },
    { title: '재무제표 3년 받기', tag: '할 일', when: '내일', ref: 'c1' },
    { title: '판정 근거', detail: '업력 7년 · 직원 12명(일반 설명 — 공식 확인 필요)' },
  ],
  next: ['신청 서류 목록 뽑아 줘', '대표님께 보낼 문자 써 줘'],
  caution: '',
}
const ANSWER_ATT = {
  headline: '강의 녹취를 정리했어요 — 핵심은 세 가지예요.\n\n1. 가지급금은 먼저 정리\n2. 배당은 이익잉여금 안에서\n3. 기록은 꼭 남기기',
  items: [
    { title: '가지급금은 결산 전에 먼저 정리한다', tag: '기억' },
    { title: '배당은 이익잉여금 안에서만 가능', tag: '기억' },
  ],
  next: ['고객 설명용으로 바꿔 줘'],
}
// D-712 스레드 가운데 [AI로 바로 쓰기] 답(1안 · 2안 · 3안)
const ANSWER_THREADS = {
  headline: '고용지원금',
  items: [
    { title: '직원 뽑기 전에 이것부터.', tag: 'A', body: '직원 뽑기 전에 이것부터.\n고용지원금은 채용 뒤엔 못 받는 게 있어.\n\n쓸 사람?', when: '쓸 사람?', detail: '', outline: ['[신청 시기 원문 확인]'] },
    { title: '2안 첫 줄', tag: 'G', body: '2안 첫 줄\n둘째 줄\n\n1년 / 2년 / 3년', when: '고르기 쉬운 질문', detail: '', outline: [] },
    { title: '3안 첫 줄', tag: 'P', body: '3안 첫 줄\n둘째 줄', when: '자료 나눔', detail: '', outline: [] },
  ],
  next: [],
}
// D-728 업체 화면 오른쪽 AI 도우미 직접 물음의 답
const ANSWER_CLIENT_ASK = { headline: '한솔테크는 다음 달 고용지원금 신청부터 보세요.', items: [], next: [] }
// D-883 하지 않은 일을 했다고 말하는 답(실제로 겪은 것) — 화면이 그 답 아래에 '실제로는 바뀌지 않았어요' 를 붙이는지
// D-897 AI 가 알아들은 '시킬 말'(tag "시키기") — 읽기만 하는 말 · 쓰는 말 · 길잡이가 못 읽는 말
const ANSWER_DO_READ = { headline: '한솔테크 대표님 번호는 아래에서 바로 볼 수 있어요.', items: [{ title: '한솔테크 전화번호 뭐야', tag: '시키기' }], next: ['한솔테크 전화번호 뭐야', '한솔테크 할 일 뭐 있어'] }
const ANSWER_DO_WRITE = { headline: '일정은 제가 직접 넣지 못해요 — 아래 [바로 하기] 를 누르면 OS 가 넣어요.', items: [{ title: '“내일 3시 한솔테크 미팅 일정에 넣어 줘.”', tag: '시키기' }], next: ['내일 3시 한솔테크 미팅 일정에 넣어 줘', '다른 날로 잡아 줘'] }
// D-901 여러 걸음 — 읽기 · 쓰기 · (쓴 뒤에 볼) 읽기
const ANSWER_DO_MULTI = { headline: '세 가지를 차례대로 할 수 있어요 — 번호는 아래에 바로 나오고, 나머지는 [바로 하기] 를 차례대로 눌러 주세요.', items: [{ title: '한솔테크 전화번호 뭐야', tag: '시키기' }, { title: '“내일 3시 한솔테크 미팅 일정에 넣어 줘.”', tag: '시키기' }, { title: '내일 일정 뭐 있어', tag: '시키기' }], next: ['내일 일정 뭐 있어', '다른 날로 잡아 줘'] }
const ANSWER_DO_NONE = { headline: '축하 선물은 화환이나 난이 무난해요.', items: [{ title: '한솔테크 대표님께 축하 화환 주문해 줘', tag: '시키기' }], next: [] }
const ANSWER_CLAIM = { headline: '벤처기업확인서를 한솔테크 서류함으로 이동했습니다.', items: [], next: [] }
const ANSWER_PLAIN = { headline: '네, 기억하고 있어요 — 첫 상담은 무료로 하신다고 하셨죠.', items: [], next: [] }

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
    // D-717 녹음 조각(소리가 글 앞에 inlineData) — 몇 번째 조각인지로 받아 적은 말을 돌려준다
    const audioPart = body.contents?.[0]?.parts?.[0]?.inlineData
    if (audioPart && sys.includes('(assistant.transcribe')) {
      const t = String(body.contents?.[0]?.parts?.[1]?.text ?? '')
      llm.push({ sys, user: t, model: /models\/([^:]+):generateContent/.exec(url)?.[1] ?? '', audio: audioPart.mimeType })
      const n = /(\d+)번째 조각/.exec(t)?.[1] ?? '?'
      const ans = { headline: '강의 조각', items: [{ title: '0:03', tag: '강사', body: n === '1' ? '가지급금은 결산 전에 먼저 정리합니다' : '배당은 이익잉여금 안에서만 가능합니다' }], next: [] }
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ans) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 2600, candidatesTokenCount: 120 } }), { status: 200 })
    }
    const user = String(body.contents?.[0]?.parts?.[0]?.text ?? '')
    llm.push({ sys, user, model: /models\/([^:]+):generateContent/.exec(url)?.[1] ?? '' })
    if (slow) await new Promise((r) => setTimeout(r, slow))
    // 지금 물은 말([대표가 더 묻는 것] 뒤)로만 답을 고른다 — 앞선 대화에 나온 말에 끌려가지 않게
    const asked = user.split('[대표가 더 묻는 것]').at(-1) ?? ''
    const ans = sys.includes('(threads.write') ? ANSWER_THREADS : sys.includes('(client.ask') ? ANSWER_CLIENT_ASK : !sys.includes('(assistant.chat') ? { headline: '다른 단추', items: [] } : asked.includes('어떻게 됐어') ? ANSWER_CLAIM : asked.includes('시킬말여럿') ? ANSWER_DO_MULTI : asked.includes('시킬말읽기') ? ANSWER_DO_READ : asked.includes('시킬말쓰기') ? ANSWER_DO_WRITE : asked.includes('시킬말엉뚱') ? ANSWER_DO_NONE : asked.includes('할일제안') ? { headline: '통화 내용을 정리했어요. 다음 주 미팅을 할 일로 넣을까요?', items: [], next: ['할 일로 넣어 줘'] } : asked.includes('녹취') ? ANSWER_ATT : asked.includes('정책자금') ? ANSWER_MAIN : ANSWER_PLAIN
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ans) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 3100, candidatesTokenCount: 420 } }), { status: 200 })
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
    try {
      await route.fulfill({ status: res.statusCode, headers: { 'content-type': 'application/json' }, body: res.raw })
    } catch {
      /* 멈추기로 브라우저가 이미 끊은 요청 */
    }
  })
}

const lastUser = () => llm.filter((x) => x.sys.includes('(assistant.chat')).at(-1)?.user ?? ''
const botCount = (page) => page.getByTestId('as-bot').count()
async function send(page, text) {
  const before = await page.locator('[data-testid="as-bot"], [data-testid="as-bot-error"]').count()
  await page.getByTestId('as-input').fill(text)
  await page.getByTestId('as-send').click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-bot"], [data-testid="as-bot-error"]').length > n && !document.querySelector('[data-testid="as-busy"]'), before, { timeout: 20000 })
  await page.waitForTimeout(250)
}
/** D-883 대화 목록 — PC 는 처음부터 펼쳐져 있다(닫으면 기억) · 닫혀 있을 때만 단추를 누른다 */
async function openList(page) {
  if (!(await page.getByTestId('as-list').count())) await page.getByTestId('as-list-toggle').click()
  await page.getByTestId('as-list').waitFor()
}
const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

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
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.includes('assistant') || k === 'axmvp.ai.choice.v1') localStorage.removeItem(k)
  })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  const nav = page.locator('a[href="/assistant"]').first()
  check('A1 왼쪽 메뉴에 \'AI 비서\'', (await nav.count()) === 1 && (await nav.innerText()).includes('AI 비서'))
  await nav.click()
  await page.waitForURL(/\/assistant$/)
  await page.getByTestId('assistant-page').waitFor()
  await page.waitForTimeout(400)
  check('A1b PC 는 대화 목록이 처음부터 펼쳐져 있음(D-883) · 아직 대화 없음', (await page.getByTestId('as-list').count()) === 1 && (await page.getByTestId('as-list').innerText()).includes('아직 대화가 없어요'))
  // 견본 할 일은 9월 날짜라 오늘(12월) 보면 '늦은 할 일' — 그 줄이 있으면 같은 물음 단추('오늘 뭐부터 할까?')는 빠진다(D-716)
  const a2Todo = await page.locator('[data-testid="as-brief-chip"][data-kind="todo"]').count()
  const a2Sug = await page.getByTestId('as-suggest').count()
  check('A2 빈 화면 — 인사 · 한 줄 · 질문(할 일 줄이 있으면 둘 · 없으면 셋)', (await page.getByTestId('as-empty').isVisible()) && ((a2Todo === 1 && a2Sug === 2) || (a2Todo === 0 && a2Sug === 3)) && (await page.getByTestId('as-empty').innerText()).includes('무엇을 도와드릴까요'), { a2Todo, a2Sug })
  check('A3 빈 칸이면 보내기 꺼짐', await page.getByTestId('as-send').isDisabled())
  await shot(page, 'pc-empty')

  // B. 첫 질문 — 업체 자료 · 기억 · 문서 · 할 일
  slow = 1500
  await page.getByTestId('as-input').fill('한솔테크 정책자금 어떻게 진행하면 좋을까? 기억해 줘: 나는 첫 상담을 무료로 해')
  await page.getByTestId('as-send').click()
  await page.getByTestId('as-steps').waitFor({ timeout: 5000 })
  const stepsText = await page.getByTestId('as-steps').innerText()
  check('B1 진행 단계 — 질문 읽기 · 답 쓰는 중 n초 · [멈추기]', stepsText.includes('질문 읽기') && /답 쓰는 중 · \d+초/.test(stepsText) && (await page.getByTestId('as-stop').isVisible()), stepsText)
  await shot(page, 'pc-busy')
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="as-bot"]').length > 0 && !document.querySelector('[data-testid="as-busy"]'), null, { timeout: 20000 })
  slow = 0
  await page.waitForTimeout(400)
  const u1 = lastUser()
  check('B2 서버 단추 assistant.chat · 업체(한솔테크) 자료 · 할 일 같이 보냄', u1.includes('한솔테크') && /업체 · 한솔테크/.test(u1) && u1.includes('내 할 일'), u1.slice(0, 400))
  check('B3 대표 이름(김대표) · 휴대폰 번호는 보내지 않음', !u1.includes('김대표') && !/01[016789]-?\d{3,4}-?\d{4}/.test(u1))
  check('B4 앞선 대화 없음(첫 질문)', !u1.includes('앞선 대화'))
  check('B5 답 본문(굵은 글 · 목록) · 모델 꼬리표', (await page.getByTestId('as-bot-body').first().locator('strong').count()) >= 1 && (await page.getByTestId('as-bot-body').first().locator('li').count()) === 2 && (await page.getByTestId('as-bot').first().innerText()).includes('Gemini'))
  check('B6 문서 카드 하나 · 오른쪽 판이 저절로 열림(제목 · 표 · 굵은 글)', (await page.getByTestId('as-doc-card').count()) === 1 && (await page.getByTestId('as-doc-panel').isVisible()) && (await page.getByTestId('as-doc-title').innerText()) === '한솔테크 정책자금 계획' && (await page.getByTestId('as-doc-body').locator('table').count()) === 1 && (await page.getByTestId('as-doc-body').locator('strong').count()) >= 1)
  const saved = await page.getByTestId('as-mem-saved').innerText()
  check('B7 기억했어요 두 줄 — 답이 고른 것 + 직접 말한 것', saved.includes('운전자금 1억') && saved.includes('첫 상담을 무료') && (await page.getByTestId('as-mem-undo').count()) === 2, saved)
  check('B8 머리 \'기억 2\'', (await page.getByTestId('as-mem-toggle').innerText()).includes('2'))
  check('B9 답 아래 \'같이 보고 답했어요\' · 이어서 누를 말 둘', (await page.getByTestId('as-sent-note').innerText()).includes('같이 보고 답했어요') && (await page.getByTestId('as-next-chip').count()) === 2)
  check('B10 근거 · 참고는 접힘', (await page.getByTestId('as-more').count()) === 1 && !(await page.getByText('업력 7년 · 직원 12명').isVisible()))
  await shot(page, 'pc-answer')

  // C. 문서 고치기 → 저장
  await page.getByTestId('as-doc-copy').click()
  await page.waitForTimeout(200)
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  check('C1 문서 [복사] = 문서 글 그대로', clip.includes('## 한솔테크 정책자금 진행 순서') && clip.includes('| 1 | **재무제표 3년** 받기 |'))
  await page.getByTestId('as-doc-edit').click()
  await page.getByTestId('as-doc-editor').fill(DOC_BODY + '\n- 고친 줄: 보증 한도 확인')
  await page.getByTestId('as-doc-save').click()
  await page.waitForTimeout(300)
  check('C2 고치기 → 저장 → 판에 고친 줄', (await page.getByTestId('as-doc-body').innerText()).includes('고친 줄: 보증 한도 확인'))
  // D-883 목록은 펼쳐 둔 채 — 문서 판이 열려 있고 칸이 좁으면(1440) 그동안만 비킨다 · 판을 닫으면 다시 보인다
  const listWhilePanel = await page.getByTestId('as-list').count()
  const threadW = (await page.getByTestId('as-thread').boundingBox())?.width ?? 0
  await page.getByTestId('as-doc-close').click()
  check('C3 [닫기] → 판 사라짐 · 카드 누르면 다시', (await page.getByTestId('as-side').count()) === 0)
  check('C3b 문서 판이 열린 동안 목록은 비킴(대화 칸 480px 이상) · 닫으면 목록이 다시 보임', listWhilePanel === 0 && threadW >= 480 && (await page.getByTestId('as-list').count()) === 1, { listWhilePanel, threadW })

  // D. 기억 [취소] · 할 일로
  await page.getByTestId('as-mem-undo').first().click()
  await page.waitForTimeout(300)
  check('D1 기억 [취소] → 한 줄만 남고 \'기억 1\'', (await page.getByTestId('as-mem-undo').count()) === 1 && (await page.getByTestId('as-mem-toggle').innerText()).includes('1'))
  await page.getByTestId('as-todo-add').click()
  await page.waitForTimeout(500)
  check('D2 [할 일로] → \'넣었어요\'(다시 못 누름)', (await page.getByTestId('as-todo-add').innerText()).includes('넣었어요') && (await page.getByTestId('as-todo-add').isDisabled()))
  const journal = await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (/journal/i.test(k)) {
      try {
        const v = JSON.parse(localStorage.getItem(k) ?? '[]')
        const arr = Array.isArray(v) ? v : v.entries ?? []
        const hit = arr.find((e) => String(e.content ?? '').includes('재무제표 3년 받기'))
        if (hit) return hit
      } catch { /* */ }
    }
    return null
  })
  check('D3 업무 일기에 할 일 한 줄 · 기한 있음', !!journal && journal.entryType === 'follow_up' && !!journal.dueDate, journal)

  // E. 같은 대화 다음 질문 → 앞선 대화 · 이어서 누를 말
  await page.getByTestId('as-next-chip').first().click()
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="as-bot"]').length >= 2 && !document.querySelector('[data-testid="as-busy"]'), null, { timeout: 20000 })
  await page.waitForTimeout(300)
  const u2 = lastUser()
  check('E1 이어서 누를 말 → 바로 다음 질문 · 보낸 자료에 \'앞선 대화\'', u2.includes('신청 서류 목록 뽑아 줘') && u2.includes('앞선 대화'), u2.slice(0, 300))
  check('E2 \'앞선 대화\' 의 내 말도 대표 이름 가림', !u2.includes('김대표'))

  // F. 새 대화 → 다른 대화에서도 기억
  await page.getByTestId('as-new').click()
  await page.waitForTimeout(300)
  check('F1 [새 대화] → 빈 화면', await page.getByTestId('as-empty').isVisible())
  // D-716 '오늘 먼저' — 방금 하던 대화가 한 줄로(누르면 그 대화)
  const briefConv = page.locator('[data-testid="as-brief-chip"][data-kind="conv"]')
  check('F1b 빈 화면 \'오늘 먼저\' 에 이어 할 대화 한 줄', (await briefConv.count()) === 1 && (await briefConv.innerText()).includes('이어서'), await page.getByTestId('as-empty').innerText())
  await send(page, '지난번에 내가 말한 거 기억해?')
  const u3 = lastUser()
  check('F2 새 대화에서도 \'내 기억\'(첫 상담 무료) · 앞선 대화 없음', u3.includes('내 기억') && u3.includes('첫 상담을 무료') && !u3.includes('앞선 대화'), u3.slice(0, 400))
  check('F3 [취소] 한 기억은 안 보냄', !u3.includes('운전자금 1억이 급함'))
  // D-720 마지막 답 [다시 쓰기] · 마지막 물음 [고쳐서 다시 묻기]
  const chatCalls = () => llm.filter((x) => x.sys.includes('(assistant.chat')).length
  const c0 = chatCalls()
  check('F4 마지막 답에 [다시 쓰기] · 마지막 물음에 [고쳐서 다시 묻기]', (await page.getByTestId('as-regen').count()) === 1 && (await page.getByTestId('as-me-edit').count()) === 1)
  await page.getByTestId('as-regen').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="as-busy"]') && document.querySelectorAll('[data-testid="as-bot"]').length === 2, null, { timeout: 20000 })
  // D-883 예전 물음 · 답은 지우지 않는다 — '다시 묻기 전' 으로 남고(흐리게) · AI 에는 앞선 대화로 안 간다
  check('F5 [다시 쓰기] → AI 한 번 더 · 새 물음 · 답이 아래에 · 예전 물음 · 답은 \'다시 묻기 전\' 으로 남음 · 앞선 대화로는 안 감', chatCalls() === c0 + 1 && (await page.getByTestId('as-me').count()) === 2 && (await page.locator('[data-testid="as-me"][data-old="1"]').count()) === 1 && (await botCount(page)) === 2 && (await page.getByTestId('as-bot-old').count()) === 1 && !lastUser().includes('앞선 대화'))
  check('F5b [다시 쓰기] · [고쳐서 다시 묻기] 는 맨 끝 말에만 하나씩', (await page.getByTestId('as-regen').count()) === 1 && (await page.getByTestId('as-me-edit').count()) === 1)
  await page.getByTestId('as-me-edit').click()
  check('F6 [고쳐서 다시 묻기] → 질문칸에 그 물음 · \'고친 물음으로 다시 물어요\' 한 줄', (await page.getByTestId('as-input').inputValue()) === '지난번에 내가 말한 거 기억해?' && (await page.getByTestId('as-editing').isVisible()))
  await page.getByTestId('as-input').fill('지난번에 내가 말한 거 다시 알려 줘')
  await page.getByTestId('as-input').press('Enter')
  await page.waitForFunction(() => !document.querySelector('[data-testid="as-busy"]') && document.querySelectorAll('[data-testid="as-bot"]').length === 3 && ([...document.querySelectorAll('[data-testid="as-me"]')].at(-1)?.textContent ?? '').includes('다시 알려'), null, { timeout: 20000 })
  check('F7 고친 물음으로 다시 — 맨 끝에 고친 물음 · 새 답 · 예전 것은 남음(물음 3 · 답 3 · 다시 묻기 전 2쌍) · 예전 물음은 앞선 대화로도 안 감 · 고치는 줄 사라짐', (await page.getByTestId('as-me').count()) === 3 && (await page.locator('[data-testid="as-me"][data-old="1"]').count()) === 2 && (await page.getByTestId('as-bot-old').count()) === 2 && (await page.getByTestId('as-me').last().innerText()).includes('다시 알려 줘') && !lastUser().includes('기억해?') && (await page.getByTestId('as-editing').count()) === 0)
  // D-883 말한 때 — 말풍선마다 'n월 n일 오전/오후 h:mm'(전에는 시각만)
  const whenMe = await page.getByTestId('as-me').last().innerText()
  const whenBot = await page.getByTestId('as-bot').last().innerText()
  check('F7b 내 말 · 답에 말한 날짜와 시각(n월 n일 오전/오후 h:mm)', /\d+월 \d+일 오(전|후) \d+:\d\d/.test(whenMe) && /\d+월 \d+일 오(전|후) \d+:\d\d/.test(whenBot), { whenMe: whenMe.slice(-40), whenBot: whenBot.slice(0, 60) })
  await shot(page, 'pc-regen')

  // D-721 대화 이름 바꾸기(제목을 누르면 그 자리에서) · 대화 내려받기(.md)
  await page.getByTestId('as-rename').click()
  await page.getByTestId('as-title-input').fill('기억 확인 대화')
  await page.getByTestId('as-title-input').press('Enter')
  await page.waitForTimeout(200)
  check('F8 제목을 눌러 이름 바꾸기 → 머리에 새 이름', (await page.getByTestId('as-title').innerText()).includes('기억 확인 대화'))
  // 이 시험 브라우저는 한글 파일 이름을 'download' 로 바꿔 알려 준다 — 화면이 링크에 단 이름(a.download)을 따로 적어 둔다
  await page.evaluate(() => {
    const orig = HTMLAnchorElement.prototype.click
    window.__dlNames = []
    HTMLAnchorElement.prototype.click = function () {
      window.__dlNames.push(this.download)
      return orig.call(this)
    }
  })
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('as-export').click()])
  const dlName = await page.evaluate(() => window.__dlNames.at(-1) ?? '')
  const dlPath = await dl.path()
  const md = dlPath ? (await import('node:fs')).readFileSync(dlPath, 'utf8') : ''
  check('F9 대화 내려받기 — 파일 이름 = 대화 이름.md · 제목 · 나 · AI 비서 · 고친 물음', dlName === '기억 확인 대화.md' && md.startsWith('# 기억 확인 대화') && md.includes('## 나 · ') && md.includes('다시 알려 줘') && md.includes('## AI 비서 · '), { name: dlName, md: md.slice(0, 300) })

  // G. 새로 고침 → 목록 두 대화 · 그대로
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  await page.waitForTimeout(500)
  await openList(page)
  const rows = await page.getByTestId('as-list-row').allInnerTexts()
  check('G1 새로 고쳐도 왼쪽 목록에 두 대화(오늘)', rows.length === 2 && (await page.getByTestId('as-list').innerText()).includes('오늘'), rows)
  const whens = await page.getByTestId('as-list-when').allInnerTexts()
  check('G1a 목록 줄마다 마지막으로 말한 때(n월 n일 오전/오후 h:mm) · 오간 말 수(D-883)', whens.length === 2 && whens.every((t) => /\d+월 \d+일 오(전|후) \d+:\d\d · 말 \d+개/.test(t)), whens)
  // D-725 대화 고정 — 맨 위 '고정' 묶음 · 새로 고쳐도 그대로 · 풀면 날짜 묶음으로
  const secondTitle = (await page.getByTestId('as-list-row').nth(1).innerText()).split('\n')[0]
  await page.getByTestId('as-list-pin').nth(1).click()
  await page.waitForTimeout(300)
  check('G1b 고정 → 맨 위 \'고정\' 묶음에 그 대화', (await page.getByTestId('as-list').innerText()).includes('고정') && (await page.getByTestId('as-list-row').first().innerText()).startsWith(secondTitle), secondTitle)
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  await page.waitForTimeout(500)
  await openList(page)
  check('G1c 새로 고쳐도 고정 그대로', (await page.getByTestId('as-list-row').first().innerText()).startsWith(secondTitle) && (await page.getByTestId('as-list-pin').first().getAttribute('aria-pressed')) === 'true')
  await page.getByTestId('as-list-pin').first().click()
  await page.waitForTimeout(300)
  check('G1d 고정 풀면 \'고정\' 묶음 없음', !(await page.getByTestId('as-list').innerText()).includes('고정'))
  await page.getByTestId('as-list-row').filter({ hasText: '한솔테크' }).first().click()
  await page.waitForTimeout(400)
  check('G2 누르면 그 대화 그대로(답 2 · 문서 카드)', (await botCount(page)) === 2 && (await page.getByTestId('as-doc-card').count()) === 1)
  await page.getByTestId('as-doc-card').click()
  await page.waitForTimeout(200)
  check('G3 고친 문서도 그대로', (await page.getByTestId('as-doc-body').innerText()).includes('고친 줄: 보증 한도 확인'))
  await page.getByTestId('as-doc-close').click()
  check('G4 할 일 \'넣었어요\' 도 그대로', (await page.getByTestId('as-todo-add').innerText()).includes('넣었어요'))
  await page.getByTestId('as-list-remove').nth(1).click()
  check('G5 지우기 → 한 번 더 묻기', (await page.getByTestId('as-list-remove-yes').count()) === 1)
  await page.getByTestId('as-list-remove-yes').click()
  await page.waitForTimeout(300)
  check('G6 지운 뒤 목록 한 줄', (await page.getByTestId('as-list-row').count()) === 1)
  await shot(page, 'pc-list')
  await page.getByTestId('as-list-close').click()

  // H. 기억 창고
  await page.getByTestId('as-mem-toggle').click()
  await page.getByTestId('as-mem-panel').waitFor()
  await page.getByTestId('as-mem-input').fill('제안서는 늘 4장 안으로')
  await page.getByTestId('as-mem-add').click()
  await page.waitForTimeout(200)
  check('H1 직접 넣기 → 기억 창고 맨 위', (await page.getByTestId('as-mem-row').first().innerText()).includes('제안서는 늘 4장') && (await page.getByTestId('as-mem-row').first().innerText()).includes('직접 넣음'))
  await page.getByTestId('as-mem-pin').nth(1).click()
  await page.waitForTimeout(200)
  await page.getByTestId('as-mem-edit').first().click()
  await page.getByTestId('as-mem-edit-input').fill('제안서는 늘 4장 안으로(표지 빼고)')
  await page.getByTestId('as-mem-edit-input').press('Enter')
  await page.waitForTimeout(200)
  const memText = await page.getByTestId('as-mem-list').innerText()
  check('H2 고정 · 고치기', memText.includes('고정') && memText.includes('(표지 빼고)'), memText)
  await shot(page, 'pc-memory')
  const nMem = await page.getByTestId('as-mem-row').count()
  await page.getByTestId('as-mem-remove').last().click()
  await page.waitForTimeout(200)
  check('H3 지우기 → 한 줄 줄어듦', (await page.getByTestId('as-mem-row').count()) === nMem - 1)
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  await page.waitForTimeout(400)
  await page.getByTestId('as-mem-toggle').click()
  check('H4 새로 고쳐도 기억 창고 그대로(고친 글 · 고정 · 지움)', (await page.getByTestId('as-mem-row').count()) === nMem - 1 && (await page.getByTestId('as-mem-list').innerText()).includes('(표지 빼고)'))
  await page.getByTestId('as-mem-close').click()

  // I. 글 파일 넣기(녹취록)
  await page.getByTestId('as-new').click()
  // 한글 이름 파일 — 경로로 넘기면 Playwright 가 change 를 안 내는 경우가 있어 내용으로 넘긴다(사람이 고르는 것과 같은 File)
  await page.getByTestId('as-file-input').setInputFiles({ name: '세무 강의 녹취.txt', mimeType: 'text/plain', buffer: Buffer.from('오늘 강의는 가지급금 정리입니다.\n김대표 사례를 보면\n배당은 이익잉여금 안에서만 가능합니다.\n연락처 010-9876-5432', 'utf8') })
  await page.waitForTimeout(300)
  check('I1 글 파일 칩(이름 · 글자 수)', (await page.getByTestId('as-files').innerText()).includes('세무 강의 녹취.txt'))
  check('I2 파일만 있어도 보내기 켜짐', !(await page.getByTestId('as-send').isDisabled()))
  await send(page, '강의 녹취 정리해 줘')
  const u4 = lastUser()
  check('I3 보낸 자료 \'첨부\' 에 녹취 글(줄바꿈째)', u4.includes('첨부') && u4.includes('가지급금 정리입니다') && u4.includes('이익잉여금'), u4.slice(0, 500))
  check('I4 녹취 속 등록 업체 대표 이름 · 휴대폰은 가림', !u4.includes('김대표') && !u4.includes('9876-5432'))
  check('I5 내 말 위에 첨부 칩 · 답이 고른 \'배운 것\' 기억 두 줄', (await page.getByTestId('as-me-attach').count()) === 1 && (await page.getByTestId('as-mem-saved').last().locator('p').count()) === 2)
  await page.getByTestId('as-mem-toggle').click()
  check('I6 기억 창고에 \'배운 것\'', (await page.getByTestId('as-mem-list').innerText()).includes('배운 것'))
  // D-723 묶음 칩(기억이 5개 넘을 때) · 기억이 나온 대화 링크
  if (await page.getByTestId('as-mem-kinds').count()) {
    await page.locator('[data-testid="as-mem-kind"][data-kind="knowledge"]').click()
    const metas = await page.getByTestId('as-mem-row').allInnerTexts()
    check('I6b [배운 것] 칩 → 배운 것만', metas.length >= 2 && metas.every((t) => t.includes('배운 것')), metas.map((t) => t.slice(0, 40)))
  }
  const srcLink = page.getByTestId('as-mem-row').filter({ hasText: '배운 것' }).first().getByTestId('as-mem-source')
  check('I6c 배운 것 줄에 나온 대화 이름 링크', (await srcLink.count()) === 1 && (await srcLink.innerText()).includes('녹취'), await srcLink.innerText().catch(() => ''))
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-mem-toggle').click()
  await page.getByTestId('as-mem-row').filter({ hasText: '배운 것' }).first().getByTestId('as-mem-source').click()
  await page.waitForTimeout(300)
  check('I6d 링크 → 기억 창고 닫히고 그 대화가 열림', (await page.getByTestId('as-mem-panel').count()) === 0 && (await page.getByTestId('as-me').first().innerText()).includes('강의 녹취 정리해 줘'))

  // D-883 붙인 파일을 '서류함에 넣어 줘' — AI 가 아니라 규칙이 받는다: 서류 속 회사 이름으로 업체를 찾아 그 업체 '서류 올리기' 창을 이 화면에서 열고,
  //        저장이 끝난 뒤에만 '넣었어요' 를 적는다(전에는 AI 가 아무 일도 안 하고 "옮겼습니다" 라고 답했다)
  await page.getByTestId('as-new').click()
  const cV = chatCalls()
  await page.getByTestId('as-file-input').setInputFiles({ name: '벤처기업확인서_261210.txt', mimeType: 'text/plain', buffer: Buffer.from('벤처기업확인서\n기업명: 한솔테크(주)\n확인유형: 벤처투자유형\n유효기간: 2026-12-10 ~ 2029-12-09', 'utf8') })
  await page.waitForTimeout(300)
  await page.getByTestId('as-input').fill('서류함에 넣어줘 해당회사')
  await page.getByTestId('as-send').click()
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((e) => (e.textContent ?? '').includes('서류 올리기를 열었어요')), null, { timeout: 15000 })
  const v1 = await page.getByTestId('as-cmd').first().innerText()
  check('V1 파일 + "서류함에 넣어줘 해당회사" → 규칙 한 장(서류 속 이름으로 한솔테크) · AI 부름 0', v1.includes('한솔테크(주) 서류 올리기를 열었어요') && v1.includes('벤처기업확인서_261210.txt') && v1.includes('서류 속 회사로 찾음') && chatCalls() === cV, v1)
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((e) => (e.textContent ?? '').includes('서류함에 넣었어요')), null, { timeout: 40000 })
  await page.waitForTimeout(400)
  const v2 = await page.getByTestId('as-cmd').last().innerText()
  check('V2 저장이 끝난 뒤 \'한솔테크(주) 서류함에 넣었어요 — 서류 1건\' · 어느 칸에 넣었는지 · [서류함 열기] · 화면은 그대로 AI 비서 · AI 부름 0', v2.includes('한솔테크(주) 서류함에 넣었어요 — 서류 1건') && v2.includes('벤처기업확인서_261210.txt') && v2.includes('칸') && v2.includes('서류함 열기') && /\/assistant/.test(page.url()) && chatCalls() === cV, v2)
  check('V2b 규칙 답에도 말한 때(도우미 · n월 n일 오전/오후 h:mm)', /도우미\s*\d+월 \d+일 오(전|후) \d+:\d\d/.test(await page.getByTestId('as-cmd-wrap').last().innerText()), (await page.getByTestId('as-cmd-wrap').last().innerText()).slice(0, 60))
  await shot(page, 'pc-vault')
  const vaultUrl = page.url()
  await page.getByTestId('as-cmd').last().getByText('서류함 열기').click()
  await page.waitForURL(/\/ops\/clients\/cli_hansol/)
  // 파일 이름은 AI 비서 카드에도 있다 — 업체 화면으로 바뀐 뒤(AI 비서 화면이 사라진 뒤)에 본다
  await page.waitForFunction(() => !document.querySelector('[data-testid="assistant-page"]') && document.body.innerText.includes('벤처기업확인서_261210.txt'), null, { timeout: 15000 }).catch(() => undefined)
  check('V3 [서류함 열기] → 그 업체 서류함에 실제로 그 파일이 있음', (await page.locator('body').innerText()).includes('벤처기업확인서_261210.txt'), page.url())
  // D-895 대표(2026-12-11): "넣었는데 서류 탭엔 네 개만 보여 '또 안 들어갔네' 했다 — [더 보기] 를 누르니 그제야 있었다" → [더 보기] 를 안 눌러도 그 칸이 보인다
  await page.waitForTimeout(1200) // 그 칸으로 부드럽게 옮겨 가는 동안은 재지 않는다
  const v3card = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[id^="doc-card-"]')]
    const i = cards.findIndex((c) => (c.textContent ?? '').includes('벤처기업확인서_261210.txt'))
    const r = i >= 0 ? cards[i].getBoundingClientRect() : null
    return { i, n: cards.length, inView: !!r && r.top >= 0 && r.top < window.innerHeight - 40, top: r ? Math.round(r.top) : -1, h: window.innerHeight, url: location.search }
  })
  check('V3b [더 보기] 를 누르지 않아도 넣은 칸이 펼쳐진 채 화면 안에(처음 다섯 칸 자리) · 주소의 doc 값은 지워짐', v3card.i >= 0 && v3card.i < 5 && v3card.inView && !v3card.url.includes('doc='), JSON.stringify(v3card))
  await shot(page, 'pc-vault-docs')
  // 나중에 그냥 서류 탭을 열어도(주소 값 없이) 처음 보이는 칸 안에 '오늘 받음'
  await page.goto(BASE + '/ops/clients/cli_hansol?tab=docs', { waitUntil: 'networkidle' })
  await page.locator('[id^="doc-card-"]').first().waitFor()
  await page.waitForTimeout(300)
  const v3day = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[id^="doc-card-"]')]
    const i = cards.findIndex((c) => !!c.querySelector('[data-testid^="doc-put-day-"]'))
    return { i, n: cards.length, text: i >= 0 ? (cards[i].querySelector('[data-testid^="doc-put-day-"]')?.textContent ?? '') : '', label: i >= 0 ? (cards[i].textContent ?? '').slice(0, 30) : '' }
  })
  check('V3c 서류 탭을 다시 열어도 그 칸이 처음 다섯 칸 안 · \'오늘 받음\'', v3day.i >= 0 && v3day.i < 5 && v3day.text === '오늘 받음', JSON.stringify(v3day))
  await shot(page, 'pc-vault-docs-again')
  // 새로 고치면 원본은 없다(글자만 남는다) — 넣었다고 하지 않고 다시 붙여 달라고 한다
  await page.goto(vaultUrl.includes('?c=') ? vaultUrl : BASE + '/assistant', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  await page.waitForTimeout(500)
  await openList(page)
  await page.getByTestId('as-list-row').filter({ hasText: '서류함' }).first().click()
  await page.waitForTimeout(400)
  const nCmd = await page.getByTestId('as-cmd').count()
  await page.getByTestId('as-input').fill('서류함에 넣어 줘')
  await page.getByTestId('as-send').click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, nCmd, { timeout: 15000 })
  await page.waitForTimeout(500)
  const v4 = await page.getByTestId('as-cmd').last().innerText()
  // D-889 원본이 없어도 어느 업체인지 알면(이 대화에 묶인 한솔테크) '다시 붙여 주세요' 로 돌려보내지 않고 그 업체 서류 올리기 창을 바로 연다
  check("V4 새로 고친 뒤(원본 없음) 다시 시키면 — 그 업체 서류 올리기 창을 바로 연다('창에서 파일을 골라 주세요' · 넣었다고 하지 않음) · AI 부름 0", v4.includes('한솔테크(주) 서류 올리기를 열었어요 — 창에서 파일을 골라 주세요') && !v4.includes('넣었어요') && (await page.getByTestId('bulk-drop').count()) === 1 && chatCalls() === cV, v4)
  check('V4b 새로 고쳐도 앞의 두 장(열었어요 · 넣었어요)이 대화에 그대로', nCmd === 2 && (await page.getByTestId('as-thread').innerText()).includes('서류함에 넣었어요'))
  // 열린 창에서 파일을 고르면 저장까지 — 끝난 뒤에만 '넣었어요'
  const nCmd4 = await page.getByTestId('as-cmd').count()
  await page.getByLabel('서류 파일 고르기').setInputFiles({ name: '벤처기업확인서_261210.txt', mimeType: 'text/plain', buffer: Buffer.from('벤처기업확인서\n기업명: 한솔테크(주)\n확인유형: 벤처투자유형\n유효기간: 2026-12-10 ~ 2029-12-09', 'utf8') })
  // D-1069 앞에서 넣은 것과 같은 파일 — 말없이 두 벌 넣지 않고 묻는다 → [그래도 올리기]
  await page.getByTestId('bulk-known').waitFor({ timeout: 20000 }).catch(() => {})
  check("V4b2 앞에서 이미 넣은 파일을 또 고르면 '이미 있어요' 로 묻는다", (await page.getByTestId('bulk-known').count()) === 1 && (await page.getByTestId('as-cmd').count()) === nCmd4)
  await page.getByTestId('bulk-known-again').click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n && [...document.querySelectorAll('[data-testid="as-cmd"]')].at(-1)?.textContent?.includes('서류함에 넣었어요'), nCmd4, { timeout: 40000 }).catch(() => undefined)
  await page.waitForTimeout(400)
  const v4c = await page.getByTestId('as-cmd').last().innerText()
  check("V4c 열린 창에서 파일을 고르면 저장 → '한솔테크(주) 서류함에 넣었어요' 한 장 · 창 닫힘 · AI 부름 0", v4c.includes('한솔테크(주) 서류함에 넣었어요') && (await page.getByTestId('bulk-drop').count()) === 0 && chatCalls() === cV, v4c.slice(0, 160))
  // D-889 대표가 실제로 친 말 — "넣어줘"(앞 이야기가 서류함) · "그래 넣어달라니까 해당 업체 서류에. 왜 입력이 안되는거야" · AI 가 내민 말 "… 서류 올리기 창 열어 줘": 모두 AI 로 가지 않고 그 업체 창을 연다
  for (const [said, tag] of [['넣어줘', 'V4d'], ['그래 넣어달라니까 해당 업체 서류에. 왜 입력이 안되는거야', 'V4e'], ['한솔테크 서류 올리기 창 열어 줘', 'V4f']]) {
    const n0 = await page.getByTestId('as-cmd').count()
    await page.getByTestId('as-input').fill(said)
    await page.getByTestId('as-send').click()
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, n0, { timeout: 15000 }).catch(() => undefined)
    await page.getByTestId('bulk-drop').waitFor({ timeout: 8000 }).catch(() => undefined)
    const card = await page.getByTestId('as-cmd').last().innerText().catch(() => '')
    check(`${tag} "${said}" → AI 로 가지 않고 한솔테크 서류 올리기 창이 열림(AI 부름 0)`, card.includes('한솔테크(주) 서류 올리기를 열었어요') && (await page.getByTestId('bulk-drop').count()) === 1 && chatCalls() === cV, { card: card.slice(0, 120), calls: chatCalls() - cV })
    if (tag === 'V4e') await shot(page, 'pc-vault-demand')
    await page.getByTestId('bulk-close').click()
    await page.waitForFunction(() => !document.querySelector('[data-testid="bulk-drop"]'), null, { timeout: 8000 }).catch(() => undefined)
    await page.waitForTimeout(300)
  }
  // AI 가 하지 않은 일을 했다고 답하면 — 그 답 아래에 '실제로는 바뀌지 않았어요'
  await send(page, '아까 그 파일 어떻게 됐어?')
  check('V5 AI 답이 "서류함으로 이동했습니다" 라고 하면 바로 아래 \'실제로는 바뀌지 않았어요\' 한 줄', (await page.getByTestId('as-bot').last().innerText()).includes('이동했습니다') && (await page.getByTestId('as-bot-claim').count()) === 1 && (await page.getByTestId('as-bot-claim').innerText()).includes('실제로는 바뀌지 않았어요'))
  check('V5b AI 지시문에 \'자료를 직접 바꾸지 못한다 · 했다고 말하지 않는다\'', llm.filter((x) => x.sys.includes('(assistant.chat')).at(-1)?.sys.includes('직접 바꾸지 못한다') === true)
  await shot(page, 'pc-claim')
  // D-887 서류를 넣은 대화는 그 업체에 묶인다 — 이름 없이 '만료되는 서류 뭐 있어' 라고 물어도 그 업체 한 장(규칙 · AI 0)
  const bound = await page.getByTestId('as-client').innerText()
  const nCmdB = await page.getByTestId('as-cmd').count()
  const cB = chatCalls()
  await page.getByTestId('as-input').fill('만료되는 서류 뭐 있어')
  await page.getByTestId('as-send').click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, nCmdB, { timeout: 15000 }).catch(() => undefined)
  await page.waitForFunction(() => !document.querySelector('[data-testid="as-busy"]'), null, { timeout: 20000 }).catch(() => undefined)
  const vB = await page.getByTestId('as-cmd').last().innerText().catch(() => '')
  check('V5c 서류를 넣은 대화는 그 업체에 묶임(머리 단추 · 결과 한 장에 한 줄) → 이름 없이 "만료되는 서류 뭐 있어" → 한솔테크 서류 유효기간 한 장 · AI 부름 0', bound.includes('한솔테크') && (await page.getByTestId('as-thread').innerText()).includes('이 대화를 한솔테크(주)에 묶었어요') && /^한솔테크\(주\) — /.test(vB.trim()) && /(유효기간|만료)/.test(vB) && chatCalls() === cB, { bound, vB: vB.slice(0, 160), calls: chatCalls() - cB })
  // 파일 없이 시키면 — 붙여 달라고 · 등록된 업체에서 못 찾으면 새 업체 등록 창으로
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-input').fill('이거 서류함에 넣어 줘')
  await page.getByTestId('as-send').click()
  await page.getByTestId('as-cmd').first().waitFor({ timeout: 15000 })
  check('V6 파일 없이 "서류함에 넣어 줘" → \'넣을 파일이 이 대화에 없어요\' · AI 부름은 V5 의 한 번뿐', (await page.getByTestId('as-cmd').first().innerText()).includes('넣을 파일이 이 대화에 없어요') && chatCalls() === cV + 1)
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-file-input').setInputFiles({ name: '사업자등록증.txt', mimeType: 'text/plain', buffer: Buffer.from('사업자등록증\n상호: 처음보는상사\n대표자: 홍길동\n사업자등록번호: 555-66-77777', 'utf8') })
  await page.waitForTimeout(300)
  await page.getByTestId('as-input').fill('서류함에 넣어 줘')
  await page.getByTestId('as-send').click()
  await page.waitForURL(/\/ops\/clients\?new=1/, { timeout: 15000 }).catch(() => undefined)
  check('V7 등록된 업체에서 못 찾은 서류 → 새 업체 등록 창으로(서류를 들고) · AI 부름 0', /\/ops\/clients\?new=1/.test(page.url()) && chatCalls() === cV + 1, page.url())
  await page.waitForTimeout(600)
  await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  await page.waitForTimeout(400)
  // D-884 어느 회사 서류인지 서류에서도 못 읽으면(회사 이름 · 번호가 없는 글) — 새 업체 등록 창으로 넘기지 않고 묻는다
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-file-input').setInputFiles({ name: '회의메모.txt', mimeType: 'text/plain', buffer: Buffer.from('회의 메모\n다음 주에 다시 이야기하기로 함. 준비물은 따로 없음.', 'utf8') })
  await page.waitForTimeout(300)
  await page.getByTestId('as-input').fill('올려줘')
  await page.getByTestId('as-send').click()
  await page.getByTestId('as-cmd').first().waitFor({ timeout: 15000 })
  await page.waitForTimeout(500)
  const v7b = await page.getByTestId('as-cmd').first().innerText()
  check("V7b 회사를 알 수 없는 파일 + \"올려줘\" → '어느 업체 서류인지 찾지 못했어요'(화면 그대로 · 창 0 · 넘기지 않음) · AI 부름 0", v7b.includes('어느 업체 서류인지 찾지 못했어요') && v7b.includes('회의메모.txt') && /\/assistant/.test(page.url()) && (await page.getByTestId('bulk-drop').count().catch(() => 0)) === 0 && chatCalls() === cV + 1, { v7b: v7b.slice(0, 120), url: page.url() })

  // D-884 진짜 PDF(글자 층) + 말끝만 — "올려줘" · 서류의 회사는 사업자등록번호로(서류 속 이름은 등록된 이름과 다름) → 우일산업 서류함
  const pdfOf = async (html) => {
    const pp = await ctx.newPage()
    await pp.setContent(`<html><body style="font-family:'Noto Sans KR',sans-serif;font-size:14px;line-height:1.8">${html}</body></html>`)
    const buf = await pp.pdf({ format: 'A4' })
    await pp.close()
    return buf
  }
  const VENTURE_PDF = await pdfOf('<h2>벤처기업확인서</h2><div>기업명 : 주식회사 우일</div><div>사업자등록번호 : 313-81-12508</div><div>대표자 : 정대표</div><div>확인유형 : 벤처투자유형</div><div>유효기간 : 2026년 12월 10일 ~ 2029년 12월 09일</div><div>벤처기업확인기관의 장</div>')
  await page.getByTestId('as-new').click()
  const cP = chatCalls()
  await page.getByTestId('as-file-input').setInputFiles({ name: '벤처기업확인서_261210.pdf', mimeType: 'application/pdf', buffer: VENTURE_PDF })
  await page.waitForFunction(() => /벤처기업확인서_261210\.pdf/.test(document.querySelector('[data-testid="as-files"]')?.textContent ?? '') && /\d+자/.test(document.querySelector('[data-testid="as-files"]')?.textContent ?? ''), null, { timeout: 30000 })
  const chipPdf = await page.getByTestId('as-files').innerText()
  await page.getByTestId('as-input').fill('올려줘')
  await page.getByTestId('as-send').click()
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((e) => (e.textContent ?? '').includes('서류함에 넣었어요')), null, { timeout: 60000 })
  await page.waitForTimeout(400)
  const p1 = await page.getByTestId('as-cmd').first().innerText()
  const p2 = await page.getByTestId('as-cmd').last().innerText()
  const pdfSaved = await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((x) => x.id === 'cli_wooil'); return Object.entries(r?.documents ?? {}).filter(([, d]) => d && d.received && /벤처기업확인서_261210\.pdf/.test(d.fileName ?? '')).map(([k, d]) => `${k}:${d.validUntil ?? ''}`) })
  check('V8 진짜 PDF(글자 층) + "올려줘" → 번호로 찾은 우일산업(서류 속 이름 \'주식회사 우일\' 은 등록 이름과 다름) 서류 올리기 → 저장 뒤 \'넣었어요\' · 업체 기록에 그 파일 · AI 부름 0', /\d+자/.test(chipPdf) && p1.includes('우일산업 서류 올리기를 열었어요') && p1.includes('서류 속 회사로 찾음') && p2.includes('우일산업 서류함에 넣었어요 — 서류 1건') && pdfSaved.length === 1 && chatCalls() === cP, { chipPdf, p1: p1.slice(0, 120), p2: p2.slice(0, 160), pdfSaved })
  check('V8b 벤처기업확인서 칸에 들어가고 유효기간(2029-12-09)까지 읽힘', p2.includes('벤처') && pdfSaved.some((x) => x.endsWith(':2029-12-09')), { p2: p2.slice(0, 200), pdfSaved })
  await shot(page, 'pc-vault-pdf')
  // "이 서류로 업체 등록해줘" — 이미 있는 업체면 두 번 등록하지 않고 알려 준다 · 없는 회사면 새 업체 등록 창으로
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-file-input').setInputFiles({ name: '벤처기업확인서_사본.pdf', mimeType: 'application/pdf', buffer: VENTURE_PDF })
  await page.waitForFunction(() => /\d+자/.test(document.querySelector('[data-testid="as-files"]')?.textContent ?? ''), null, { timeout: 30000 })
  await page.getByTestId('as-input').fill('이 서류로 업체 등록해줘')
  await page.getByTestId('as-send').click()
  await page.getByTestId('as-cmd').first().waitFor({ timeout: 15000 })
  const p3 = await page.getByTestId('as-cmd').first().innerText()
  check('V9 "이 서류로 업체 등록해줘" — 이미 등록된 업체(우일산업)면 새로 등록하지 않고 알려 줌 · [우일산업 서류함에 넣어 줘] 한 마디 · 화면 그대로 · AI 부름 0', p3.includes('우일산업은 이미 등록된 업체예요') && p3.includes('우일산업 서류함에 넣어 줘') && /\/assistant/.test(page.url()) && chatCalls() === cP, p3)
  const NEWCO_PDF = await pdfOf('<h2>사업자등록증</h2><div>( 법인사업자 )</div><div>등록번호 : 214-86-12303</div><div>법인명(단체명) : 주식회사 새봄정밀</div><div>대표자 : 박새봄</div><div>개업연월일 : 2021 년 03 월 02 일</div><div>사업장 소재지 : 경기도 화성시 동탄대로 10</div><div>업태 : 제조업</div><div>종목 : 금속가공</div>')
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-file-input').setInputFiles({ name: '새봄정밀 사업자등록증.pdf', mimeType: 'application/pdf', buffer: NEWCO_PDF })
  await page.waitForFunction(() => /\d+자/.test(document.querySelector('[data-testid="as-files"]')?.textContent ?? ''), null, { timeout: 30000 })
  await page.getByTestId('as-input').fill('새 업체로 등록해줘')
  await page.getByTestId('as-send').click()
  await page.waitForURL(/\/ops\/clients\?new=1/, { timeout: 15000 }).catch(() => undefined)
  await page.getByTestId('new-client-docs').waitFor({ timeout: 10000 }).catch(() => undefined)
  const regNameV = await page.waitForFunction(() => [...document.querySelectorAll('label')].find((l) => l.innerText.trim().startsWith('업체명'))?.querySelector('input')?.value ?? '', null, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => '')
  check('V10 PDF + "새 업체로 등록해줘" → 새 업체 등록 창(서류를 들고 — 업체명이 서류로 채워짐) · AI 부름 0', /\/ops\/clients\?new=1/.test(page.url()) && /새봄정밀/.test(regNameV) && chatCalls() === cP, { url: page.url(), regNameV })
  await shot(page, 'pc-vault-new')
  await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  await page.waitForTimeout(400)
  await openList(page)
  const rowNew = page.getByTestId('as-list-row').filter({ hasText: '새 업체로 등록' }).first()
  await rowNew.click()
  await page.waitForTimeout(300)
  const p4 = await page.getByTestId('as-cmd').first().innerText().catch(() => '')
  check('V10b 대화에는 \'새 업체 등록 창으로 넘겼어요 — 아직 등록되지 않았어요\' 가 남아 있음(등록했다고 하지 않음)', p4.includes('새 업체 등록 창으로 넘겼어요') && p4.includes('아직 등록되지 않았어요') && p4.includes('새봄정밀'), p4)

  // D-889 "서류함에 넣어 줘"(파일 없음 · 업체 모름) → '넣을 파일이 없어요' → 파일을 붙이기만 하면(말 · 보내기 없이) 이어서 그 업체 서류 올리기 → 저장
  await page.getByTestId('as-new').click()
  const cW = chatCalls()
  await page.getByTestId('as-input').fill('이거 서류함에 넣어 줘')
  await page.getByTestId('as-send').click()
  await page.getByTestId('as-cmd').first().waitFor({ timeout: 15000 })
  const w1 = await page.getByTestId('as-cmd').first().innerText()
  await page.getByTestId('as-file-input').setInputFiles({ name: '벤처기업확인서_재발급.txt', mimeType: 'text/plain', buffer: Buffer.from('벤처기업확인서\n기업명: 한솔테크(주)\n확인유형: 벤처투자유형\n유효기간: 2026-12-10 ~ 2029-12-09', 'utf8') })
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((e) => (e.textContent ?? '').includes('서류함에 넣었어요')), null, { timeout: 40000 }).catch(() => undefined)
  await page.waitForTimeout(400)
  const wAll = await page.getByTestId('as-thread').innerText()
  check("W1 파일 없이 \"서류함에 넣어 줘\" → '넣을 파일이 이 대화에 없어요 · 붙이기만 하면 이어서 넣어요'", w1.includes('넣을 파일이 이 대화에 없어요') && w1.includes('붙이기만 하면 이어서'), w1.slice(0, 160))
  check("W2 그 뒤 파일을 붙이기만 하면(말 · 보내기 없이) → 서류 속 회사(한솔테크) 서류 올리기 → '서류함에 넣었어요' · AI 부름 0", wAll.includes('한솔테크(주) 서류 올리기를 열었어요') && wAll.includes('한솔테크(주) 서류함에 넣었어요') && wAll.includes('벤처기업확인서_재발급.txt') && chatCalls() === cW, { calls: chatCalls() - cW, tail: wAll.slice(-200) })
  await shot(page, 'pc-vault-reattach')

  // D-890 글을 못 읽은 파일(깨진 · 암호 PDF · 스캔)도 붙여 둔다 — 내용을 물으면 AI 로 보내지 않고(지어내지 않게) · 서류함에는 넣을 수 있다
  await page.getByTestId('as-new').click()
  const cX = chatCalls()
  await page.getByTestId('as-file-input').setInputFiles({ name: '스캔_확인서.pdf', mimeType: 'application/pdf', buffer: Buffer.from('이것은 PDF 가 아닙니다 — 받다가 끊긴 파일', 'utf8') })
  await page.waitForFunction(() => /스캔_확인서\.pdf/.test(document.querySelector('[data-testid="as-files"]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => undefined)
  const xChip = await page.getByTestId('as-files').innerText().catch(() => '')
  const xToast = await page.getByTestId('toast-stack').innerText().catch(() => '')
  check("X1 글을 못 읽은 PDF 도 칩으로 붙음('글 못 읽음') · 알림에 '서류함에는 넣을 수 있어요'", xChip.includes('스캔_확인서.pdf') && xChip.includes('글 못 읽음') && xToast.includes('서류함에는 넣을 수 있어요'), { xChip, xToast: xToast.slice(0, 160) })
  await page.getByTestId('as-input').fill('이거 요약해줘')
  await page.getByTestId('as-send').click()
  await page.getByTestId('as-cmd').first().waitFor({ timeout: 15000 })
  const x2 = await page.getByTestId('as-cmd').first().innerText()
  check("X2 못 읽은 파일 + \"이거 요약해줘\" → '글을 읽지 못했어요 — 내용으로는 답할 수 없어요'(AI 로 보내지 않음 · AI 부름 0)", x2.includes('이 파일은 글을 읽지 못했어요') && x2.includes('서류함에는 넣을 수 있어요') && chatCalls() === cX, x2.slice(0, 200))
  await page.getByTestId('as-input').fill('한솔테크 서류함에 넣어 줘')
  await page.getByTestId('as-send').click()
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((e) => (e.textContent ?? '').includes('서류함에 넣었어요')), null, { timeout: 60000 }).catch(() => undefined)
  await page.waitForTimeout(400)
  const x3 = await page.getByTestId('as-thread').innerText()
  check("X3 이어서 \"한솔테크 서류함에 넣어 줘\" → 그 파일 원본이 한솔테크 서류함에('넣었어요 · 어느 칸') · AI 부름 0", x3.includes('한솔테크(주) 서류 올리기를 열었어요 — 파일 1개') && x3.includes('한솔테크(주) 서류함에 넣었어요') && chatCalls() === cX, { calls: chatCalls() - cX, tail: x3.slice(-260) })
  await shot(page, 'pc-vault-unread')
  // 빈 창을 열어 줬는데 닫고 대화에 파일을 붙이면 — 이어서 그 업체 서류함으로
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-input').fill('한솔테크 서류 올리기 창 열어 줘')
  await page.getByTestId('as-send').click()
  await page.getByTestId('bulk-drop').waitFor({ timeout: 15000 }).catch(() => undefined)
  const x4open = (await page.getByTestId('bulk-drop').count()) === 1
  await page.getByTestId('bulk-close').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="bulk-drop"]'), null, { timeout: 8000 }).catch(() => undefined)
  await page.getByTestId('as-file-input').setInputFiles({ name: '납세증명서_한솔.txt', mimeType: 'text/plain', buffer: Buffer.from('납세증명서\n상호: 한솔테크(주)\n유효기간: 2026-12-31', 'utf8') })
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((e) => (e.textContent ?? '').includes('서류함에 넣었어요')), null, { timeout: 40000 }).catch(() => undefined)
  await page.waitForTimeout(400)
  const x4 = await page.getByTestId('as-thread').innerText()
  check("X4 파일 없이 \"한솔테크 서류 올리기 창 열어 줘\" → 빈 창 → 닫고 대화에 파일을 붙이기만 하면 이어서 '넣었어요' · AI 부름 0", x4open && x4.includes('서류함에 넣지 않았어요') && x4.includes('한솔테크(주) 서류함에 넣었어요') && x4.includes('납세증명서_한솔.txt') && chatCalls() === cX, { x4open, calls: chatCalls() - cX, tail: x4.slice(-240) })

  // D-889 대표가 겪은 그대로 — 파일을 붙여 물어본 대화(어느 업체에도 묶이지 않음)를 나중에 다시 열어(원본 없음) "넣어줘" 한 마디:
  //   AI 로 가지 않고, 서류 글 속 회사(한솔테크)로 그 업체 서류 올리기 창을 바로 연다 → 창에서 파일을 고르면 저장
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-file-input').setInputFiles({ name: '벤처기업확인서_오후.txt', mimeType: 'text/plain', buffer: Buffer.from('벤처기업확인서\n기업명: 한솔테크(주)\n확인유형: 혁신성장유형\n유효기간: 2026-12-10 ~ 2029-12-09', 'utf8') })
  await page.waitForFunction(() => /벤처기업확인서_오후/.test(document.querySelector('[data-testid="as-files"]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => undefined)
  await send(page, '이 확인서 유효기간이 어떻게 돼')
  const yUrl = page.url()
  await page.goto(yUrl.includes('?c=') ? yUrl : BASE + '/assistant', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  await page.waitForTimeout(500)
  await openList(page)
  await page.getByTestId('as-list-row').filter({ hasText: '유효기간이 어떻게' }).first().click()
  await page.waitForTimeout(400)
  const cY = chatCalls()
  const nY = await page.getByTestId('as-cmd').count()
  await page.getByTestId('as-input').fill('넣어줘')
  await page.getByTestId('as-send').click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, nY, { timeout: 15000 }).catch(() => undefined)
  await page.getByTestId('bulk-drop').waitFor({ timeout: 8000 }).catch(() => undefined)
  const y1 = await page.getByTestId('as-cmd').last().innerText().catch(() => '')
  check('Y1 파일을 붙여 물어본 대화를 다시 열어(원본 없음 · 묶인 업체 없음) "넣어줘" → 서류 글 속 회사(한솔테크)의 서류 올리기 창이 바로 열림 · AI 부름 0', y1.includes('한솔테크(주) 서류 올리기를 열었어요 — 창에서 파일을 골라 주세요') && y1.includes('서류 속 회사로 찾음') && (await page.getByTestId('bulk-drop').count()) === 1 && chatCalls() === cY, { y1: y1.slice(0, 200), calls: chatCalls() - cY })
  await page.getByLabel('서류 파일 고르기').setInputFiles({ name: '벤처기업확인서_오후.txt', mimeType: 'text/plain', buffer: Buffer.from('벤처기업확인서\n기업명: 한솔테크(주)\n확인유형: 혁신성장유형\n유효기간: 2026-12-10 ~ 2029-12-09', 'utf8') })
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].at(-1)?.textContent?.includes('서류함에 넣었어요'), null, { timeout: 40000 }).catch(() => undefined)
  await page.waitForTimeout(400)
  const y2 = await page.getByTestId('as-cmd').last().innerText().catch(() => '')
  check("Y2 열린 창에서 파일을 고르면 '한솔테크(주) 서류함에 넣었어요' · 이 대화가 그 업체에 묶임 · AI 부름 0", y2.includes('한솔테크(주) 서류함에 넣었어요') && y2.includes('벤처기업확인서_오후.txt') && (await page.getByTestId('as-client').innerText()).includes('한솔테크') && chatCalls() === cY, y2.slice(0, 200))
  await shot(page, 'pc-vault-later')
  // 앞 답이 '할 일로 넣을까요' 였으면 "넣어줘" 는 그 이야기다 — 파일을 붙인 대화여도 서류함으로 읽지 않는다(예전처럼 대화로)
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-file-input').setInputFiles({ name: '통화메모.txt', mimeType: 'text/plain', buffer: Buffer.from('통화 메모\n다음 주 화요일에 다시 미팅하기로 함.', 'utf8') })
  await page.waitForFunction(() => /통화메모/.test(document.querySelector('[data-testid="as-files"]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => undefined)
  await send(page, '할일제안 정리해줘')
  const cZ = chatCalls()
  const nZ = await page.getByTestId('as-cmd').count()
  await send(page, '넣어줘').catch(() => undefined)
  const zThread = await page.getByTestId('as-thread').innerText()
  check('Y3 앞 답이 "할 일로 넣을까요" 였으면 "넣어줘" 는 서류함이 아님 — 서류 올리기 창 0 · 서류함 카드 0 · 대화가 받음', (await page.getByTestId('bulk-drop').count()) === 0 && (await page.getByTestId('as-cmd').count()) === nZ && !zThread.includes('어느 업체 서류인지') && chatCalls() === cZ + 1, { calls: chatCalls() - cZ, cmds: (await page.getByTestId('as-cmd').count()) - nZ })

  // D-897 대표(2026-12-11): "AI 비서가 막힘없이 다 척척" — 규칙이 못 알아들은 말이 AI 로 가도 "직접 못 해요" 로 끝나지 않는다.
  //   AI 가 길잡이가 알아듣는 한 문장(tag "시키기")으로 고쳐 말하면: 읽기만 하는 한 장은 그 자리에서 바로 · 쓰는 일은 [바로 하기] 한 번 · 못 읽는 말은 버림
  await page.getByTestId('as-new').click()
  const cD = chatCalls()
  const nD = await page.getByTestId('as-cmd').count()
  await send(page, '시킬말읽기 뭐였더라 그거 있잖아 좀 찾아봐')
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, nD, { timeout: 15000 }).catch(() => undefined)
  const d1 = await page.getByTestId('as-cmd').last().innerText().catch(() => '')
  const d1auto = await page.getByTestId('as-do-auto').last().innerText().catch(() => '')
  check('Z1 규칙이 못 읽은 말 → AI 가 알아들은 말 "한솔테크 전화번호 뭐야" → 그 자리에서 업체 한 줄(전화) · \'이렇게 알아들었어요\' · [바로 하기] 단추 없음 · AI 부름 1', d1.includes('010-2345-6789') && d1auto.includes('한솔테크 전화번호 뭐야') && (await page.getByTestId('as-do').count()) === 0 && chatCalls() === cD + 1, { d1: d1.slice(0, 160), d1auto, calls: chatCalls() - cD })
  const zOrder = await page.evaluate(() => {
    const auto = document.querySelector('[data-testid="as-do-auto"]')
    const cards = [...document.querySelectorAll('[data-testid="as-cmd-wrap"]')]
    const card = cards[cards.length - 1]
    return { bots: document.querySelectorAll('[data-testid="as-bot"]').length, after: !!auto && !!card && !!(auto.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING) }
  })
  check('Z1b AI 답(이렇게 알아들었어요)이 그대로 남고 · 결과 한 장은 그 바로 아래', zOrder.bots === 1 && zOrder.after, JSON.stringify(zOrder))
  await shot(page, 'pc-do-auto')
  // 이어 묻기 — 알아들은 말을 이어받는다('주소는?' → 한솔테크 주소 · AI 부름 0)
  const cD2 = chatCalls()
  await send(page, '주소는?').catch(() => undefined)
  await page.waitForTimeout(600)
  check('Z1c 이어 묻는 "주소는?" 은 알아들은 말을 이어받아 그 업체 한 줄(AI 부름 0)', chatCalls() === cD2 && (await page.getByTestId('as-cmd').last().innerText()).includes('한솔테크'), (await page.getByTestId('as-cmd').last().innerText()).slice(0, 120))
  // 쓰는 일 — 바로 하지 않고 [바로 하기] 한 번 → 길잡이가 받아 '넣을 할 일' 판
  await page.getByTestId('as-new').click()
  const journalBefore = await page.evaluate(() => (JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]')).length)
  await send(page, '시킬말쓰기 아까 말한 그거 알아서 좀 해놔')
  await page.getByTestId('as-do').waitFor({ timeout: 15000 }).catch(() => undefined)
  const d2 = await page.getByTestId('as-do').innerText().catch(() => '')
  const d2next = await page.getByTestId('as-next').innerText().catch(() => '')
  const journalMid = await page.evaluate(() => (JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]')).length)
  check('Z2 쓰는 일은 [바로 하기 — 내일 3시 한솔테크 미팅 일정에 넣어 줘] 한 번(따옴표 · 마침표 뗌) · 아직 아무것도 안 넣음 · 같은 말은 다음에 누를 말에서 빠짐', d2.includes('바로 하기') && d2.includes('내일 3시 한솔테크 미팅 일정에 넣어 줘') && !d2.includes('“') && journalMid === journalBefore && !d2next.includes('내일 3시 한솔테크 미팅 일정에 넣어 줘') && d2next.includes('다른 날로 잡아 줘'), { d2, d2next, journalBefore, journalMid })
  await shot(page, 'pc-do-button')
  const cD3 = chatCalls()
  await page.getByTestId('as-do').click()
  await page.getByTestId('home-ask-cmd').waitFor({ timeout: 8000 }).catch(() => undefined)
  const d3 = await page.getByTestId('home-ask-cmd').innerText().catch(() => '')
  check('Z3 [바로 하기] → 길잡이가 받아 넣을 할 일 판(한솔테크 미팅 · 내일) · AI 부름 0', d3.includes('한솔테크 미팅') && chatCalls() === cD3, d3.slice(0, 160))
  await shot(page, 'pc-do-run')
  // 길잡이가 못 읽는 시킬 말은 버린다 — 단추 0 · 한 장 0(없는 일을 시키지 않는다)
  await page.getByTestId('as-new').click()
  const nD4 = await page.getByTestId('as-cmd').count()
  await send(page, '시킬말엉뚱 개업 축하로는 뭐가 무난할까')
  await page.waitForTimeout(500)
  check('Z4 길잡이가 못 읽는 시킬 말은 버림 — [바로 하기] 0 · 결과 한 장 0 · 답 글은 그대로', (await page.getByTestId('as-do').count()) === 0 && (await page.getByTestId('as-do-auto').count()) === 0 && (await page.getByTestId('as-cmd').count()) === nD4 && (await page.getByTestId('as-thread').innerText()).includes('화환이나 난이 무난해요'))

  // D-901 여러 걸음 이어 하기 — 한꺼번에 시킨 일을 AI 가 차례대로 고쳐 주면: 앞쪽 읽기는 그 자리에서 한 장 · 쓰는 일부터는 [바로 하기 1 · 2] 한 번씩(누른 걸음은 사라진다)
  await page.getByTestId('as-new').click()
  const cM = chatCalls()
  const nM = await page.getByTestId('as-cmd').count()
  const jM0 = await page.evaluate(() => (JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]')).length)
  await send(page, '시킬말여럿 아까 말한 것들 순서대로 알아서 좀 해놔')
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, nM, { timeout: 15000 }).catch(() => undefined)
  const m1card = await page.getByTestId('as-cmd').last().innerText().catch(() => '')
  const m1auto = await page.getByTestId('as-do-auto').last().innerText().catch(() => '')
  const m1btns = await page.getByTestId('as-do').allInnerTexts()
  const jM1 = await page.evaluate(() => (JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]')).length)
  check('ZM1 세 걸음 — 첫 읽기(전화번호)는 그 자리에서 한 장 · 쓰는 일부터는 [바로 하기 1 — 일정 넣기] · [바로 하기 2 — 내일 일정](쓴 뒤에 볼 읽기도 단추) · 아직 아무것도 안 넣음 · AI 부름 1', m1card.includes('010-2345-6789') && m1auto.includes('한솔테크 전화번호 뭐야') && m1auto.includes('차례대로') && m1btns.length === 2 && /바로 하기 1 — 내일 3시 한솔테크 미팅 일정에 넣어 줘/.test(m1btns[0]) && /바로 하기 2 — 내일 일정 뭐 있어/.test(m1btns[1]) && jM1 === jM0 && (await page.getByTestId('as-cmd').count()) === nM + 1 && chatCalls() === cM + 1, { m1auto, m1btns, cards: (await page.getByTestId('as-cmd').count()) - nM, calls: chatCalls() - cM })
  const m1next = await page.getByTestId('as-next').innerText().catch(() => '')
  check('ZM1b 걸음으로 내민 말은 다음에 누를 말에서 빠짐 · 옆 넘침 0', !m1next.includes('내일 일정 뭐 있어') && (await overflowX(page)) <= 0, m1next)
  await shot(page, 'pc-do-steps')
  // 1번(쓰는 일) → 넣을 할 일 판 → [넣기] → 할 일 한 줄 · 1번 단추는 사라지고 2번만 남는다
  await page.getByTestId('as-do').first().click()
  await page.getByTestId('home-ask-cmd').waitFor({ timeout: 8000 }).catch(() => undefined)
  if (await page.getByTestId('home-ask-cmd-save').count()) await page.getByTestId('home-ask-cmd-save').click()
  await page.waitForFunction((n) => (JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]')).length > n, jM0, { timeout: 8000 }).catch(() => undefined)
  const jM2 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]'))
  const m2btns = await page.getByTestId('as-do').allInnerTexts()
  check('ZM2 [바로 하기 1] → 길잡이가 받아 할 일 한 줄(한솔테크 미팅) · 누른 걸음은 사라지고 [바로 하기 2] 만 남음 · AI 부름 0', jM2.length === jM0 + 1 && jM2.some((e) => String(e.content ?? '').includes('한솔테크 미팅')) && m2btns.length === 1 && /바로 하기 2 — 내일 일정 뭐 있어/.test(m2btns[0]) && chatCalls() === cM + 1, { added: jM2.length - jM0, m2btns, calls: chatCalls() - cM })
  // 2번(읽기) → 내일 일정 한 장에 방금 넣은 미팅이 보인다 · 단추 0
  const nM2 = await page.getByTestId('as-cmd').count()
  await page.getByTestId('as-do').first().click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, nM2, { timeout: 15000 }).catch(() => undefined)
  const m3card = await page.getByTestId('as-cmd').last().innerText().catch(() => '')
  check('ZM3 [바로 하기 2] → 내일 일정 한 장에 방금 넣은 한솔테크 미팅(넣은 뒤에 봐서 맞는 한 장) · 남은 단추 0 · AI 부름 0', m3card.includes('한솔테크 미팅') && (await page.getByTestId('as-do').count()) === 0 && chatCalls() === cM + 1, { m3: m3card.slice(0, 200), left: await page.getByTestId('as-do').count(), calls: chatCalls() - cM })
  await shot(page, 'pc-do-steps-done')
  // 새로 고쳐도 누른 걸음은 다시 나오지 않는다(그 답에 적어 둔다)
  const mUrl = page.url()
  await page.goto(mUrl.includes('?c=') ? mUrl : BASE + '/assistant', { waitUntil: 'networkidle' })
  if (!mUrl.includes('?c=')) {
    await openList(page)
    await page.getByTestId('as-list-row').first().click()
  }
  await page.getByTestId('as-thread').waitFor({ timeout: 15000 }).catch(() => undefined)
  check('ZM4 새로 고쳐도 누른 걸음의 단추는 다시 나오지 않음', (await page.getByTestId('as-do').count()) === 0 && (await page.getByTestId('as-thread').innerText()).includes('세 가지를 차례대로'), await page.getByTestId('as-do').count())

  // D-715 녹취록 · 서류 아무 형식이나 — 워드(서류함과 같은 읽기 부품) · 자막(번호 · 시각 줄 빼고) · 녹음 파일은 안내 한 줄
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-file-input').setInputFiles([
    { name: '정책자금 강의 요약.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from(makeDocx({ lines: ['정책자금 강의 요약', '운전자금은 매출의 4분의 1 안에서 봅니다.'] })) },
    { name: '세미나 자막.srt', mimeType: 'application/x-subrip', buffer: Buffer.from('1\n00:00:01,000 --> 00:00:03,000\n고용지원금은 채용 전에 신청\n\n2\n00:00:03,500 --> 00:00:06,000\n늦으면 못 받습니다', 'utf8') },
    { name: '현장 녹음.m4a', mimeType: 'audio/mp4', buffer: Buffer.from([0, 0, 0, 24, 102, 116, 121, 112]) },
  ])
  await page.getByTestId('as-files').waitFor({ timeout: 15000 })
  await page.waitForFunction(() => (document.querySelector('[data-testid="as-files"]')?.textContent ?? '').includes('자막'), null, { timeout: 15000 })
  const chips = await page.getByTestId('as-files').innerText()
  const toasts = await page.getByTestId('toast-stack').innerText().catch(() => '')
  // D-717 대표 계정은 녹음 파일을 칩 대신 '받아 적기' 확인 줄로(팀장 계정은 안내 한 줄 — 서버도 403 · test:assist RA9)
  const audioRow = await page.getByTestId('as-audio-confirm').innerText().catch(() => '')
  check('I7 워드 · 자막은 칩으로 · 녹음 파일은 칩 없이 \'받아 적기\' 확인 줄(아직 부르지 않음)', chips.includes('정책자금 강의 요약.docx') && chips.includes('세미나 자막.srt') && !chips.includes('m4a') && audioRow.includes('현장 녹음.m4a') && !toasts.includes('m4a'), { chips, toasts, audioRow })
  await page.getByTestId('as-audio-cancel').click()
  await send(page, '두 자료 핵심만 정리해 줘')
  const u5 = lastUser()
  check('I8 워드 본문 · 자막 말이 보낸 자료에(자막 시각 줄 0)', u5.includes('4분의 1') && u5.includes('채용 전에 신청') && u5.includes('늦으면 못 받습니다') && !u5.includes('-->'), u5.slice(0, 600))

  // D-717 녹음 파일(대표만) — 길이 · AI 부를 수 먼저 → [받아 적기] → 80초 조각마다 받아 적음 → '[m:ss] 강사: 말' 첨부 → 보내면 정리
  await page.getByTestId('as-new').click()
  const wavSec = 100
  const rate = 8000
  const pcm = Buffer.alloc(44 + rate * wavSec * 2)
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + rate * wavSec * 2, 4); pcm.write('WAVE', 8); pcm.write('fmt ', 12); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22)
  pcm.writeUInt32LE(rate, 24); pcm.writeUInt32LE(rate * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(rate * wavSec * 2, 40)
  for (let i = 0; i < rate * wavSec; i++) pcm.writeInt16LE(Math.round(6000 * Math.sin((2 * Math.PI * 220 * i) / rate) * (0.6 + 0.4 * Math.sin(i / 900))), 44 + i * 2)
  const llmBefore = llm.length
  await page.getByTestId('as-file-input').setInputFiles({ name: '세무 강의 녹음.wav', mimeType: 'audio/wav', buffer: pcm })
  await page.getByTestId('as-audio-confirm').waitFor({ timeout: 10000 })
  const confirmText = await page.getByTestId('as-audio-confirm').innerText()
  check('I9 녹음 파일 → 바로 부르지 않고 길이 · AI 부를 수 먼저(2분 · AI 2번) · [받아 적기] · [취소]', confirmText.includes('세무 강의 녹음.wav') && confirmText.includes('2분') && confirmText.includes('AI 2번') && llm.length === llmBefore && (await page.getByTestId('as-files').count()) === 0, confirmText)
  await shot(page, 'pc-audio-confirm')
  await page.getByTestId('as-audio-go').click()
  await page.waitForFunction(() => (document.querySelector('[data-testid="as-files"]')?.textContent ?? '').includes('받아 적음'), null, { timeout: 30000 })
  const heardCalls = llm.slice(llmBefore).filter((x) => x.sys.includes('(assistant.transcribe'))
  check('I10 80초씩 두 조각 · 서버 단추 assistant.transcribe · 소리는 audio/wav · 조각 번호 · 시각(1:20)', heardCalls.length === 2 && heardCalls.every((x) => x.audio === 'audio/wav') && heardCalls[1].user.includes('2번째 조각') && heardCalls[1].user.includes('1:20'), heardCalls.map((x) => x.user.slice(-80)))
  check('I11 받아 적은 글이 첨부 칩으로 · 질문칸에 \'정리하고 기억해 줘\' · 화면에서 한 일로는 안 셈', (await page.getByTestId('as-files').innerText()).includes('세무 강의 녹음.wav · 받아 적음') && (await page.getByTestId('as-input').inputValue()).includes('기억해 줘') && (await page.getByTestId('as-act-toggle').count()) === 0)
  await page.getByTestId('as-send').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="as-busy"]') && document.querySelectorAll('[data-testid="as-bot"]').length > 0, null, { timeout: 20000 })
  const u6 = lastUser()
  check('I12 보내면 받아 적은 글이 \'첨부\' 로 — [0:03] 강사 · [1:23] 강사 줄', u6.includes('[0:03] 강사: 가지급금은 결산 전에 먼저 정리합니다') && u6.includes('[1:23] 강사: 배당은 이익잉여금 안에서만'), u6.slice(0, 600))

  // D-724 끌어다 놓기 · 붙여 넣기(Ctrl V) — [파일 넣기] 와 같은 길
  await page.getByTestId('as-new').click()
  const dropDt = await page.evaluateHandle(() => {
    const d = new DataTransfer()
    d.items.add(new File(['드롭으로 넣은 강의 메모 — 경정청구는 5년 안'], '드롭 메모.txt', { type: 'text/plain' }))
    return d
  })
  await page.getByTestId('assistant-page').dispatchEvent('dragover', { dataTransfer: dropDt })
  await page.getByTestId('as-drop').waitFor({ timeout: 3000 }).catch(() => {}) // 화면 갱신을 기다림(기계가 바쁠 때)
  check('I13 파일을 끌어 오면 \'여기에 놓으면 대화에 넣어요\' 판', await page.getByTestId('as-drop').isVisible())
  await page.getByTestId('assistant-page').dispatchEvent('drop', { dataTransfer: dropDt })
  await page.waitForFunction(() => (document.querySelector('[data-testid="as-files"]')?.textContent ?? '').includes('드롭 메모.txt'), null, { timeout: 8000 })
  check('I14 놓으면 첨부 칩 · 판 사라짐', (await page.getByTestId('as-drop').count()) === 0)
  await page.evaluate(() => {
    const d = new DataTransfer()
    d.items.add(new File(['붙여 넣은 메모 — 고용지원금은 채용 전 신청'], '붙여넣은 메모.txt', { type: 'text/plain' }))
    const ta = document.querySelector('[data-testid="as-input"]')
    ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))
  })
  await page.waitForFunction(() => (document.querySelector('[data-testid="as-files"]')?.textContent ?? '').includes('붙여넣은 메모.txt'), null, { timeout: 8000 })
  check('I15 파일을 붙여 넣으면(Ctrl V) 첨부 칩 · 질문칸 글은 그대로 빈 칸', (await page.getByTestId('as-input').inputValue()) === '')
  for (const name of ['드롭 메모.txt', '붙여넣은 메모.txt']) await page.getByRole('button', { name: `${name} 빼기` }).click()

  // J. 업체 묶기
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-client').click()
  await page.getByTestId('as-client-pick').waitFor()
  await page.getByTestId('as-client-pick').getByRole('textbox').fill('한솔')
  await page.getByTestId('as-client-row').first().click()
  check('J1 업체 묶기 → 단추에 업체 이름', (await page.getByTestId('as-client').innerText()).includes('한솔테크'))
  await send(page, '이 업체 다음에 뭐 하면 돼?')
  check('J2 이름 없이 물어도 그 업체 자료를 보냄', /업체 · 한솔테크/.test(lastUser()))
  await openList(page)
  check('J3 목록 줄에 업체 이름', (await page.getByTestId('as-list').innerText()).includes('한솔테크(주)'))
  await page.getByTestId('as-list-close').click()

  // K. 오류 → 다시 보내기
  setEnv({ GEMINI_API_KEY: undefined })
  await send(page, '오류 나도 괜찮아?')
  check('K1 AI 키 없음 → 오류 말풍선 · [다시 보내기]', (await page.getByTestId('as-bot-error').count()) === 1 && (await page.getByTestId('as-retry').isVisible()))
  setEnv()
  const nBefore = await botCount(page)
  await page.getByTestId('as-retry').click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-bot"]').length > n && !document.querySelector('[data-testid="as-busy"]'), nBefore, { timeout: 20000 })
  await page.waitForTimeout(200)
  check('K2 키 되살리고 [다시 보내기] → 답 · 오류 말풍선 사라짐 · 내 말은 한 번만', (await page.getByTestId('as-bot-error').count()) === 0 && (await page.getByTestId('as-me').filter({ hasText: '오류 나도 괜찮아?' }).count()) === 1)

  // L. 멈추기
  slow = 6000
  await page.getByTestId('as-input').fill('느린 답 시험')
  await page.getByTestId('as-send').click()
  await page.getByTestId('as-stop').waitFor()
  await page.waitForTimeout(400)
  await page.getByTestId('as-stop').click()
  await page.waitForTimeout(600)
  check('L1 [멈추기] → 쓰는 중 사라짐 · 오류 말풍선 0 · 내 말은 남음', (await page.getByTestId('as-busy').count()) === 0 && (await page.getByTestId('as-bot-error').count()) === 0 && (await page.getByTestId('as-me').filter({ hasText: '느린 답 시험' }).count()) === 1)
  slow = 0
  await page.waitForTimeout(6000)

  // M. Enter · Shift+Enter
  await page.getByTestId('as-input').click()
  await page.keyboard.type('첫 줄')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('둘째 줄')
  check('M1 Shift+Enter 는 줄바꿈(안 보냄)', (await page.getByTestId('as-input').inputValue()) === '첫 줄\n둘째 줄')
  const nb = await botCount(page)
  await page.keyboard.press('Enter')
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-bot"]').length > n && !document.querySelector('[data-testid="as-busy"]'), nb, { timeout: 20000 })
  check('M2 Enter 는 보내기 · 칸 비움', (await page.getByTestId('as-input').inputValue()) === '' && lastUser().includes('첫 줄'))

  // D-726 입력칸 밑 모델 고르기 — 다른 AI 단추와 같은 선택 · 판은 단추 위로(화면 안) · Esc 로 닫힘
  const modelBtn = page.getByTestId('as-model')
  const inputBox = await page.getByTestId('as-input').boundingBox()
  const mBox = await modelBtn.boundingBox()
  check('M3 입력칸 밑에 [모델 · …] 단추(자동이 기본)', !!mBox && !!inputBox && mBox.y >= inputBox.y + inputBox.height - 1 && /모델 · /.test(await modelBtn.innerText()), await modelBtn.innerText().catch(() => ''))
  await modelBtn.click()
  await page.getByTestId('model-pick-panel').waitFor({ timeout: 5000 })
  await page.waitForTimeout(400)
  const pBox = await page.getByTestId('model-pick-panel').boundingBox()
  check('M4 판이 단추 위로 열림 · 화면 안', !!pBox && !!mBox && pBox.y + pBox.height <= mBox.y + 1 && pBox.y >= 0, { pBox, mBox })
  await shot(page, 'pc-model')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  check('M5 Esc 로 닫힘', (await page.getByTestId('model-pick-panel').count()) === 0)

  check('N1 화면 오류 0', errors.length === 0, errors)
  await ctx.close()
}

/* ---------------- D-712 가운데 화면 AI → 오른쪽 대화 · AI 비서 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('dialog', (d) => void d.accept())
  await wire(page)
  setEnv()
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.includes('assistant') || k.includes('ai.history') || /mirae\.(threads|shorts)\.draft/.test(k)) localStorage.removeItem(k)
  })
  await page.goto(BASE + '/marketing/threads', { waitUntil: 'networkidle' })
  await page.getByTestId('thr-qs').waitFor({ timeout: 15000 })
  await page.getByTestId('thr-qs-topic').fill('고용지원금')
  await page.waitForTimeout(300)
  slow = 2500
  const clickAi = async () => {
    const n0 = llm.length
    const b = page.getByTestId('thr-qs-ai')
    await b.click()
    await page.waitForTimeout(450)
    if (llm.length === n0) await b.click() // D-289 두 번 누르는 단추(처음 한 번은 고르기)
  }
  await clickAi()
  const launch = page.getByTestId('page-chat-launch')
  await page.waitForFunction(() => document.querySelector('[data-testid="page-chat-launch"]')?.getAttribute('data-ai') === 'running', null, { timeout: 8000 }).catch(() => undefined)
  check('S1 판이 닫혀 있으면 오른쪽 [대화] 단추가 \'쓰는 중\'(돌아가는 표시)', (await launch.getAttribute('data-ai')) === 'running' && /쓰는 중/.test(await launch.innerText()))
  await shot(page, 'pc-threads-running')
  await page.getByTestId('thr-ai-drafts').waitFor({ timeout: 20000 })
  slow = 0
  await page.waitForFunction(() => document.querySelector('[data-testid="page-chat-launch"]')?.getAttribute('data-ai') === 'fresh', null, { timeout: 8000 }).catch(() => undefined)
  check('S1b 끝나면 \'새 답\' 표시', (await launch.getAttribute('data-ai')) === 'fresh' && /새 답/.test(await launch.innerText()))
  await launch.click()
  await page.getByTestId('ai-assist-screen-turn').first().waitFor({ timeout: 8000 }).catch(() => undefined)
  const turn = page.locator('[data-chat="turn"]').filter({ has: page.getByTestId('ai-assist-screen-turn') }).last()
  check('S2 [새 답] 을 누르면 오른쪽 판에 같은 대화로 — \'가운데 화면에서 · 스레드 글 쓰기\' 한 줄(내 말 풍선 아님) · 답', (await page.getByTestId('ai-assist-screen-turn').count()) === 1 && /가운데 화면에서 · 스레드/.test(await page.getByTestId('ai-assist-screen-turn').first().innerText()) && (await turn.count()) === 1)
  check('S3 그 턴에 답 항목 단추(글 칸에 넣기)가 그대로', (await turn.getByText('글 칸에 넣기').count()) >= 1)
  await shot(page, 'pc-threads-turn')
  // 판이 열린 채로 한 번 더 — 판 안에 '가운데 화면에서 … 쓰는 중 · n초' → 같은 대화에 두 번째 턴
  slow = 2500
  await clickAi()
  await page.getByTestId('ai-assist-screen-running').waitFor({ timeout: 8000 }).catch(() => undefined)
  const runText = (await page.getByTestId('ai-assist-screen-running').count()) ? await page.getByTestId('ai-assist-screen-running').innerText() : ''
  check('S3b 판이 열려 있으면 판 안에 \'가운데 화면에서 … 쓰는 중 · n초\'', /가운데 화면에서/.test(runText) && /쓰는 중 · \d+초/.test(runText), runText)
  await shot(page, 'pc-threads-running-dock')
  await page.waitForFunction(() => document.querySelectorAll('[data-chat="turn"][data-from="screen"]').length >= 2 && !document.querySelector('[data-testid="ai-assist-screen-running"]'), null, { timeout: 20000 }).catch(() => undefined)
  slow = 0
  const screenTurns = await page.locator('[data-chat="turn"][data-from="screen"]').count()
  check('S3c 끝나면 같은 대화에 두 번째 턴 · 쓰는 중 사라짐', screenTurns === 2 && (await page.getByTestId('ai-assist-screen-running').count()) === 0, screenTurns)
  check('S3d 가운데에서 온 턴에는 \'화면 자료가 바뀌었어요\' 를 띄우지 않음', !/자료가 바뀌었어요/.test(await page.locator('[data-chat="turn"]').last().innerText()))
  check('S4 가운데 글 칸에도 1안 그대로(예전 동작 유지)', /직원 뽑기 전에 이것부터/.test(await page.getByTestId('thr-body').inputValue()))
  await shot(page, 'pc-threads-turn')
  // 새로 고쳐도 그 화면 대화 기록에 남음(오른쪽 판 [지난 대화])
  const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.ai.history.v1') ?? '[]').filter((e) => e.scope === 'threads' && String(e.label).startsWith('가운데에서')).length)
  check('S5 그 화면 대화 기록(지난 대화 · 이어 묻기)에 두 턴', hist === 2, hist)

  // AI 비서 — 화면에서 한 일
  await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  await page.getByTestId('as-act-toggle').waitFor({ timeout: 8000 }).catch(() => undefined)
  check('S6 AI 비서 머리에 \'한 일 2\'', (await page.getByTestId('as-act-toggle').count()) === 1 && /한 일 2/.test(await page.getByTestId('as-act-toggle').innerText()))
  await page.getByTestId('as-act-toggle').click()
  await page.getByTestId('as-act-panel').waitFor()
  const row = await page.getByTestId('as-act-row').first().innerText()
  check('S7 화면에서 한 일 판 — 제목(본문 첫 줄) · 스레드 글 쓰기 · 시각', /직원 뽑기 전에 이것부터/.test(row) && /스레드/.test(row), row)
  await page.getByTestId('as-act-row').first().click()
  await page.getByTestId('as-doc-panel').waitFor()
  check('S8 누르면 오른쪽에 그 글(읽기만 — 고치기 없음) · [이 글로 대화]', /고용지원금은 채용 뒤엔/.test(await page.getByTestId('as-doc-body').innerText()) && (await page.getByTestId('as-doc-edit').count()) === 0 && (await page.getByTestId('as-doc-use').count()) === 1)
  await shot(page, 'pc-assistant-activity')
  await page.getByTestId('as-doc-use').click()
  await page.waitForTimeout(300)
  check('S9 [이 글로 대화] → 새 대화 · 그 글이 첨부 칩으로', (await page.getByTestId('as-empty').isVisible()) && /직원 뽑기 전에 이것부터/.test(await page.getByTestId('as-files').innerText()))
  await send(page, '이 글 더 짧게 다듬어 줘')
  const u = lastUser()
  check('S10 보낸 자료 — 첨부(그 글) + \'화면에서 한 AI 일\' 칸', u.includes('첨부') && u.includes('고용지원금은 채용 뒤엔') && u.includes('화면에서 한 AI 일'), u.slice(0, 500))
  check('S11 답 아래 \'화면에서 한 일 2개\' 를 같이 봄', /화면에서 한 일 2개/.test(await page.getByTestId('as-sent-note').last().innerText()))
  // 새 대화에서 첨부 없이 물어도 한 일을 안다
  await page.getByTestId('as-new').click()
  await send(page, '아까 스레드에 쓴 글 기억나?')
  check('S12 첨부 없이 새 대화에서 물어도 \'화면에서 한 AI 일\' 을 같이 보냄', lastUser().includes('화면에서 한 AI 일') && lastUser().includes('직원 뽑기 전에 이것부터'))
  // D-713 업체 화면 'AI 로 한 일' — 이 업체로 만든 글(주소 꼬리표) · 이 업체에 묶은 대화 → 누르면 AI 비서에서 그대로
  await page.evaluate(() => {
    const key = 'axmvp.module.assistant.activity'
    const rows = JSON.parse(localStorage.getItem(key) ?? '[]')
    const now = new Date().toISOString()
    const row = rows[0]
    const item = { id: 'rq_hansol_1', at: now, page: 'module', assistId: 'module.ask', label: '정책자금 진단', title: '한솔테크 정책자금 설명 글', body: '한솔테크는 운전자금 1억을 지역신용보증재단으로 먼저 봅니다.', path: '/tools/policy-funding?client=cli_hansol', clientId: 'cli_hansol', model: 'gemini' }
    row.data.items = [item, ...row.data.items]
    localStorage.setItem(key, JSON.stringify(rows))
  })
  await page.goto(BASE + '/assistant?client=cli_hansol', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  await page.waitForTimeout(500)
  check('T1 ?client= 로 열면 그 업체에 묶인 새 대화 · 주소 값은 지움', (await page.getByTestId('as-client').innerText()).includes('한솔테크') && (await page.getByTestId('as-empty').isVisible()) && !page.url().includes('client='), page.url())
  await send(page, '이 업체 다음에 뭐 하면 돼?')
  // D-719 이 업체에 묶인 대화에서 만든 문서 → [한솔테크(주) 기록에 붙이기] → 업체 화면 '도구 결과' 에 'AI 비서 문서'
  await send(page, '정책자금 계획 문서로 정리해 줘')
  await page.getByTestId('as-doc-panel').waitFor({ timeout: 8000 })
  const attachBtn = page.getByTestId('as-doc-attach')
  check('T1b 문서 판에 [한솔테크(주) 기록에 붙이기]', (await attachBtn.count()) === 1 && (await attachBtn.innerText()).includes('한솔테크'), await attachBtn.innerText().catch(() => ''))
  await attachBtn.click()
  await page.waitForFunction(() => (document.querySelector('[data-testid="toast-stack"]')?.textContent ?? '').includes('기록에 붙였어요'), null, { timeout: 8000 })
  await page.goto(BASE + '/ops/clients/cli_hansol', { waitUntil: 'networkidle' })
  // '더 보기' 접기는 열린 채로 기억될 수 있다 — 'AI 로 한 일' 단추가 보일 때까지만 연다(이미 열렸으면 누르지 않는다)
  const openMore = async () => {
    const t = page.getByTestId('fold-overview-more').getByTestId('fold-toggle').first()
    await t.waitFor()
    const btn = page.getByRole('button', { name: /AI 로 한 일/ })
    for (let i = 0; i < 4; i++) {
      await page.waitForTimeout(300)
      if ((await btn.count()) && (await btn.first().isVisible())) return
      if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click()
    }
  }
  await openMore()
  await page.getByRole('button', { name: /AI 로 한 일/ }).click()
  await page.getByTestId('client-ai-work').waitFor({ timeout: 8000 })
  const kinds = await page.getByTestId('client-ai-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-kind')))
  const workText = await page.getByTestId('client-ai-work').innerText()
  check('T2 업체 화면 \'AI 로 한 일\' — 이 업체로 만든 글(화면에서 한 일) · 이 업체에 묶은 대화 · 다른 업체 것 0', kinds.includes('act') && kinds.includes('conv') && workText.includes('한솔테크 정책자금 설명 글') && workText.includes('이 업체 다음에 뭐 하면 돼?') && !workText.includes('직원 뽑기 전에'), { kinds, workText: workText.slice(0, 300) })
  await shot(page, 'pc-client-ai-work')
  await page.locator('[data-testid="client-ai-row"][data-kind="conv"]').first().click()
  await page.waitForURL(/\/assistant/)
  await page.getByTestId('as-me').first().waitFor({ timeout: 8000 })
  check('T3 대화 줄 → AI 비서에서 그 대화가 열림', (await page.getByTestId('as-me').first().innerText()).includes('이 업체 다음에 뭐 하면 돼?') && !page.url().includes('c='))
  await page.goto(BASE + '/ops/clients/cli_hansol', { waitUntil: 'networkidle' })
  await openMore()
  if (!(await page.getByTestId('client-ai-work').count())) await page.getByRole('button', { name: /AI 로 한 일/ }).click()
  await page.getByTestId('client-ai-work').waitFor({ timeout: 8000 })
  await page.locator('[data-testid="client-ai-row"][data-kind="act"]').first().click()
  await page.waitForURL(/\/assistant/)
  await page.getByTestId('as-doc-panel').waitFor({ timeout: 8000 })
  check('T4 글 줄 → AI 비서 오른쪽에 그 글 · [이 글로 대화]', (await page.getByTestId('as-doc-body').innerText()).includes('지역신용보증재단') && (await page.getByTestId('as-doc-use').count()) === 1)
  await page.goto(BASE + '/ops/clients/cli_hansol', { waitUntil: 'networkidle' })
  await openMore()
  if (!(await page.getByTestId('client-ai-work').count())) await page.getByRole('button', { name: /AI 로 한 일/ }).click()
  await page.getByTestId('client-ai-ask').click()
  await page.waitForURL(/\/assistant/)
  await page.waitForTimeout(500)
  check('T5 [이 업체로 AI 비서에게 묻기] → 그 업체에 묶인 새 대화', (await page.getByTestId('as-client').innerText()).includes('한솔테크') && (await page.getByTestId('as-empty').isVisible()))
  await page.goto(BASE + '/ops/clients/cli_hansol#tool-results', { waitUntil: 'networkidle' })
  await openMore()
  await page.locator('[data-tool-result="assistant"]').first().waitFor({ timeout: 8000 })
  const attached = await page.locator('[data-tool-result="assistant"]').first().innerText()
  const openHref = await page.locator('[data-tool-result="assistant"]').first().getByTestId('tool-result-open').getAttribute('href')
  check('T6 업체 화면 \'도구 결과\' 에 AI 비서 문서(제목 · 이름표) · [만든 화면 다시 열기] = 그 대화', attached.includes('한솔테크 정책자금 계획') && attached.includes('AI 비서 문서') && /^\/assistant\?c=aic_/.test(openHref ?? ''), { attached: attached.slice(0, 200), openHref })
  await page.locator('[data-tool-result="assistant"]').first().getByRole('button', { name: /요약 보기/ }).click()
  const summaryText = await page.locator('[data-tool-result="assistant"]').first().innerText()
  check('T7 요약은 마크다운 표시 없이(# · ** · 표 줄 0) · 본문 내용', summaryText.includes('재무제표 3년') && !summaryText.includes('**') && !summaryText.includes('| ---'), summaryText.slice(0, 300))
  // D-728 업체 화면 오른쪽 AI 도우미에서 물은 답 → 업체 'AI 로 한 일' 에 'AI 도우미 · 직접 물어본 것' 한 줄 → 누르면 AI 비서에서 그 글
  await page.goto(BASE + '/ops/clients/cli_hansol', { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  await openTools(page)
  await page.getByTestId('ai-assist-open').first().click()
  await page.getByTestId('ai-assist-ask').fill('이 업체 다음 달에 뭐부터 하면 돼?')
  await page.getByTestId('ai-assist-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="ai-assist-result"]')?.getAttribute('data-assist') === 'client.ask', null, { timeout: 10000 }).catch(() => {})
  await page.waitForFunction(() => (localStorage.getItem('axmvp.module.assistant.activity') ?? '').includes('rq_') && (localStorage.getItem('axmvp.module.assistant.activity') ?? '').includes('client.ask'), null, { timeout: 8000 }).catch(() => {})
  // D-729 기억은 어디서나 — 오른쪽 판도 AI 비서 기억 창고에서 이 업체 기억을 같이 보냄 · "기억해 줘: …" 는 기억 창고에 바로
  const panelSent = llm.filter((x) => x.sys.includes('(client.ask')).at(-1)?.user ?? ''
  check("W1 D-729 업체 화면 AI 도우미 물음에 '내 기억(AI 비서 기억 창고 …)' 칸 — 이 업체 기억(운전자금 1억)", panelSent.includes('[자료 · 내 기억(AI 비서 기억 창고') && panelSent.includes('운전자금 1억'), panelSent.slice(0, 500))
  const memLine = page.getByTestId('ai-assist-mem').last()
  check("W1b D-732 답 아래 'AI 비서 기억 n개를 같이 봤어요 · 기억 창고'", (await memLine.count()) === 1 && /AI 비서 기억 \d+개를 같이 봤어요/.test(await memLine.innerText()) && (await page.getByTestId('ai-assist-mem-open').last().getAttribute('href')) === '/assistant?mem=', await memLine.innerText().catch(() => ''))
  await shot(page, 'pc-panel-mem')
  await page.getByTestId('ai-assist-ask').fill('기억해 줘: 한솔테크는 세금계산서를 월말에 받음')
  await page.getByTestId('ai-assist-ask-send').click()
  await page.waitForFunction(() => (document.querySelector('[data-testid="toast-stack"]')?.textContent ?? '').includes('기억 창고에 넣었어요'), null, { timeout: 10000 }).catch(() => {})
  const memStore = await page.evaluate(() => localStorage.getItem('axmvp.module.assistant.memory') ?? '')
  check("W2 '기억해 줘: …' → '기억했어요' 알림 · 기억 창고에 이 업체 꼬리표로", memStore.includes('한솔테크는 세금계산서를 월말에 받음') && /세금계산서를 월말에 받음[^}]*cli_hansol|cli_hansol[^}]*세금계산서를 월말에 받음/.test(memStore), memStore.slice(0, 300))
  await page.waitForTimeout(600)
  await page.goto(BASE + '/ops/clients/cli_hansol', { waitUntil: 'networkidle' })
  await openMore()
  if (!(await page.getByTestId('client-ai-work').count())) await page.getByRole('button', { name: /AI 로 한 일/ }).click()
  await page.getByTestId('client-ai-work').waitFor({ timeout: 8000 })
  // 물음 두 번(D-729 '기억해 줘' 도 답을 받는다) → 두 줄
  const panelRow = page.locator('[data-testid="client-ai-row"][data-kind="act"]').filter({ hasText: 'AI 도우미' }).first()
  check("V1 D-728 업체 화면 AI 도우미에서 물은 답 → 'AI 로 한 일' 에 'AI 도우미 · 직접 물어본 것' 줄(답 첫 줄) · 물은 만큼", (await page.locator('[data-testid="client-ai-row"][data-kind="act"]').filter({ hasText: 'AI 도우미' }).count()) === 2 && (await panelRow.innerText()).includes('고용지원금 신청부터'), await page.getByTestId('client-ai-work').innerText())
  const stored = await page.evaluate(() => localStorage.getItem('axmvp.module.assistant.activity') ?? '')
  check('V2 모듈 기록(모든 기기)에 업체 꼬리표 · 물음 · 답이 남음', stored.includes('cli_hansol') && stored.includes('물음 · 이 업체 다음 달에 뭐부터 하면 돼?') && stored.includes('고용지원금 신청부터'))
  await shot(page, 'pc-client-ai-panel')
  await panelRow.click()
  await page.waitForURL(/\/assistant/)
  await page.getByTestId('as-doc-panel').waitFor({ timeout: 8000 })
  check('V3 누르면 AI 비서 오른쪽에 그 글(물음 · 답) · [이 글로 대화]', (await page.getByTestId('as-doc-body').innerText()).includes('고용지원금 신청부터') && (await page.getByTestId('as-doc-use').count()) === 1)
  await page.getByTestId('as-mem-toggle').click()
  await page.getByTestId('as-mem-panel').waitFor({ timeout: 8000 })
  const memRow = page.getByTestId('as-mem-row').filter({ hasText: '한솔테크는 세금계산서를 월말에 받음' })
  check("W3 AI 비서 기억 창고에 업체 화면에서 넣은 기억이 그대로(다른 화면 · 다른 기기 같은 창고) · D-735 '오른쪽 AI 도우미에서'", (await memRow.count()) === 1 && (await memRow.getByTestId('as-mem-where').innerText()).includes('오른쪽 AI 도우미에서'), await memRow.innerText().catch(() => ''))
  // D-731 찾기(Ctrl K) '내가 쓴 글' — 스레드 기록표의 글을 낱말로 → 누르면 스레드 글 칸에 그 글
  await page.evaluate(() => {
    const key = 'axmvp.module.marketing.threads'
    const rows = JSON.parse(localStorage.getItem(key) ?? '[]')
    const now = new Date().toISOString()
    rows.push({ id: 'thr_search_1', clientId: '', createdAt: now, updatedAt: now, data: { topic: '가지급금 정리법', body: '가지급금은 결산 전에 먼저 정리하세요.\n세 가지 방법이 있어요.', status: 'posted', postedOn: '2026-11-20', savedAt: now, source: 'hand' } })
    localStorage.setItem(key, JSON.stringify(rows))
    // D-733 긴 영상 기획(내 콘텐츠 줄)
    const ik = 'axmvp.module.marketing.ideas'
    const ideas = JSON.parse(localStorage.getItem(ik) ?? '[]')
    ideas.push({ id: 'idea_search_1', clientId: '', createdAt: now, updatedAt: now, data: { topic: '대표 퇴직금 절세 3단계', angle: '퇴직금 규정부터', hook: '대표님 퇴직금, 규정 없으면 0원', status: 'script', savedAt: now, source: 'custom', type: 'market', titleCandidates: [] } })
    localStorage.setItem(ik, JSON.stringify(ideas))
  })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.keyboard.press('Control+k')
  const pdlg = page.getByRole('dialog', { name: '빠른 이동 검색' })
  await pdlg.getByRole('textbox').fill('가지급금 정리')
  await page.waitForTimeout(800)
  const pgroups = await pdlg.getByTestId('search-group').allInnerTexts()
  check("X1 D-731 찾기에 '내가 쓴 글' 묶음 — 스레드 글 · 올린 날", pgroups.includes('내가 쓴 글') && (await pdlg.getByText('스레드 글 · 올림 11/20').count()) >= 1, pgroups)
  await shot(page, 'pc-search-posts')
  await pdlg.locator('button', { hasText: '스레드 글 · 올림 11/20' }).first().click()
  await page.waitForURL(/\/marketing\/threads/)
  await page.getByTestId('thr-body').waitFor({ timeout: 10000 }).catch(() => {})
  // 칸이 먼저 그려지고 글은 보관함을 읽은 뒤에 들어온다
  await page.waitForFunction(() => (document.querySelector('[data-testid="thr-body"]')?.value ?? '').length > 0, null, { timeout: 8000 }).catch(() => {})
  check('X2 누르면 스레드 화면 글 칸에 그 글', ((await page.getByTestId('thr-body').inputValue().catch(() => '')) || '').includes('결산 전에 먼저 정리'))
  await page.keyboard.press('Control+k')
  const ldlg = page.getByRole('dialog', { name: '빠른 이동 검색' })
  await ldlg.getByRole('textbox').fill('퇴직금 절세')
  await page.waitForTimeout(800)
  const longRow = ldlg.locator('button', { hasText: '긴 영상 기획 · 대본 준비' }).first()
  check("X3 D-733 긴 영상 기획도 '내가 쓴 글' 에 — '긴 영상 기획 · 대본 준비'", (await longRow.count()) === 1 && (await longRow.innerText()).includes('대표 퇴직금 절세 3단계'))
  await longRow.click()
  await page.waitForURL(/\/marketing\?/)
  await page.waitForTimeout(1200)
  check('X4 누르면 내 콘텐츠의 그 줄(대본 준비 단계)로', /\/marketing/.test(page.url()) && (await page.getByText('대표 퇴직금 절세 3단계').count()) >= 1, page.url())
  // D-714 찾기(Ctrl K) — AI 기록 묶음(대화 · 화면에서 한 일 · 기억) → 누르면 AI 비서에서 그것
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.keyboard.press('Control+k')
  const dlg = page.getByRole('dialog', { name: '빠른 이동 검색' })
  await dlg.getByRole('textbox').fill('다음에 뭐 하면')
  await page.waitForTimeout(800)
  const groups = await dlg.getByTestId('search-group').allInnerTexts()
  check('U1 찾기에 \'AI 기록\' 묶음 — 대화 속 말로 찾음', groups.includes('AI 기록') && (await dlg.getByText('AI 비서 대화').count()) >= 1, groups)
  await dlg.locator('button', { hasText: 'AI 비서 대화' }).first().click()
  await page.waitForURL(/\/assistant/)
  await page.getByTestId('as-me').first().waitFor({ timeout: 8000 })
  check('U2 누르면 AI 비서에서 그 대화', (await page.getByTestId('as-me').first().innerText()).includes('다음에 뭐 하면'))
  await page.keyboard.press('Control+k')
  await page.getByRole('dialog', { name: '빠른 이동 검색' }).getByRole('textbox').fill('한솔테크')
  await page.waitForTimeout(800)
  const aiHits = await page.getByRole('dialog', { name: '빠른 이동 검색' }).locator('button', { hasText: /AI 비서 대화|정책자금 진단/ }).count()
  check('U3 업체 이름으로 찾으면 그 업체에 묶인 대화 · 글도', aiHits >= 2, aiHits)

  // D-718 물음을 적으면 맨 위 'AI 비서에게 묻기' → Enter 한 번 → AI 비서가 새 대화로 바로 답
  await page.keyboard.press('Escape').catch(() => undefined)
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  await page.keyboard.press('Control+k')
  const dlg2 = page.getByRole('dialog', { name: '빠른 이동 검색' })
  await dlg2.waitFor()
  await dlg2.locator('input').fill('정책자금 신청 조건 알려줘')
  await page.waitForTimeout(400)
  const firstGroup = await dlg2.getByTestId('search-group').first().innerText()
  const dlgText = await dlg2.innerText()
  check('U4 물음처럼 적으면 찾기 창 맨 위 \'AI 비서에게 이대로 묻기\' · 적은 말은 결과 줄에 되풀이 안 함', firstGroup === 'AI 비서' && dlgText.includes('AI 비서에게 이대로 묻기') && !dlgText.includes('조건 알려줘'), firstGroup)
  const nBefore = llm.filter((x) => x.sys.includes('(assistant.chat')).length
  await dlg2.locator('input').press('Enter')
  await page.waitForURL(/\/assistant/)
  await page.waitForFunction(() => !document.querySelector('[data-testid="as-busy"]') && document.querySelectorAll('[data-testid="as-bot"]').length > 0, null, { timeout: 20000 })
  check('U5 Enter 한 번 → AI 비서 새 대화에 그 물음 · 답 · 주소 값 지움 · AI 한 번만', (await page.getByTestId('as-me').first().innerText()).includes('정책자금 신청 조건 알려줘') && !page.url().includes('ask=') && llm.filter((x) => x.sys.includes('(assistant.chat')).length === nBefore + 1, page.url())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  check('U6 새로 고쳐도 다시 묻지 않음', llm.filter((x) => x.sys.includes('(assistant.chat')).length === nBefore + 1)
  await page.keyboard.press('Escape')
  check('S13 화면 오류 0', errors.length === 0, errors)
  await ctx.close()
}

/* ---------------- 390 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await wire(page)
  setEnv()
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.includes('assistant')) localStorage.removeItem(k)
    // D-716 늦은 할 일 하나 · 오늘 할 일 하나(끝낸 것 · 개인 일정은 안 셈)
    const key = 'axmvp.v1.ops_journal_entries'
    const list = JSON.parse(localStorage.getItem(key) ?? '[]')
    const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
    for (const j of list) delete j.dueDate // 견본(9월) 기한은 빼고 — 오늘 기준 늦은 1 · 오늘 1 만 남게
    list.push({ id: 'jl1', entryDate: day(-3), entryType: 'follow_up', content: '한솔테크 서류 회신 확인', clientId: 'cli_hansol', dueDate: day(-1) })
    list.push({ id: 'jl2', entryDate: day(0), entryType: 'follow_up', content: '다움에너지 전화', clientId: 'cli_daum', dueDate: day(0) })
    list.push({ id: 'jl3', entryDate: day(-3), entryType: 'follow_up', content: '끝낸 일', dueDate: day(-2), completed: true })
    localStorage.setItem(key, JSON.stringify(list))
    // D-727 내일 업체 약속 하나 — 오늘 [보낼 안내] 에 '내일 2차 미팅' 안내가 생긴다(다른 업체 약속 · 돈 안내는 지워 하나만)
    const ck = 'axmvp.v1.operations_clients'
    const cl = JSON.parse(localStorage.getItem(ck) ?? '[]')
    for (const c of cl) { c.nextAction = ''; c.nextActionDueDate = ''; c.fees = []; c.docRequests = [] }
    const h = cl.find((c) => c.id === 'cli_hansol')
    if (h) { h.nextAction = '2차 미팅 · 오후 2시'; h.nextActionDueDate = day(1) }
    localStorage.setItem(ck, JSON.stringify(cl))
  })
  await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor()
  await page.waitForTimeout(400)
  check('P1 390 빈 화면 넘침 0 · 질문칸 보임', (await overflowX(page)) <= 0 && (await page.getByTestId('as-input').isVisible()))
  const briefTodo = page.locator('[data-testid="as-brief-chip"][data-kind="todo"]')
  check('P1b \'오늘 먼저\' — 늦은 할 일 1 · 오늘 1(끝낸 것 빼고) · 같은 물음 단추는 빠짐', (await briefTodo.count()) === 1 && /늦은 할 일 1 · 오늘 1/.test(await briefTodo.innerText()) && (await page.getByTestId('as-suggest').count()) === 2, await page.getByTestId('as-empty').innerText())
  await shot(page, 'm-empty')
  const briefLabel = await briefTodo.innerText()
  await briefTodo.click()
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="as-bot"]').length > 0 && !document.querySelector('[data-testid="as-busy"]'), null, { timeout: 20000 })
  const ub = lastUser()
  check('P1c 누르면 할 일 순서 물음 · 늦은 할 일이 보낸 자료에', ub.includes('무엇부터 하면 좋을지') && ub.includes('한솔테크 서류 회신 확인') && ub.includes('늦음'), ub.slice(0, 300))
  check("P1d D-727 '오늘 먼저' 줄에 '보낼 안내 1' · 누르면 보낸 자료에 '오늘 고객에게 보낼 안내 — 내일 2차 미팅'(안내 문구 · 전화 0)", /보낼 안내 1/.test(briefLabel) && ub.includes('오늘 고객에게 보낼 안내') && ub.includes('2차 미팅') && !ub.includes('안녕하세요,') && !/010-\d{3,4}-\d{4}/.test(ub), { briefLabel, ub: ub.slice(0, 600) })
  await page.waitForTimeout(300)
  if (await page.getByTestId('as-doc-close').isVisible().catch(() => false)) await page.getByTestId('as-doc-close').click()
  await page.getByTestId('as-new').click()
  await page.waitForTimeout(300)
  // D-736 "이번 주 한 일 정리해 줘" — 이번 주 업무 일기 · 끝낸 할 일이 보낸 자료에 · 답 아래 '그 주 기록 n건'
  await send(page, '이번 주 한 일 정리해 줘')
  const wk = lastUser()
  const wkNote = await page.getByTestId('as-sent-note').last().innerText().catch(() => '')
  check("P1e D-736 '이번 주 한 일' — 보낸 자료에 '이번 주 기록(… · 업무 일기 · 끝낸 할 일)' · 이번 주에 적은 일 · 답 아래 '그 주 기록 n건'", wk.includes('[자료 · 이번 주 기록(') && wk.includes('다움에너지 전화') && /그 주 기록 \d+건/.test(wkNote), { note: wkNote, wk: wk.slice(0, 400) })
  // D-748 "우리 고객 중 …" · "이번 달 매출 …" — 고객 관리 · 매출 · 비용 화면의 AI 도우미 묶음을 그대로 같이 · 답 아래 '고객 전체 n곳' · '이번 달 돈'
  await page.getByTestId('as-new').click()
  await page.waitForTimeout(300)
  await send(page, '우리 고객 중 어디부터 연락하면 좋을까?')
  const ovc = lastUser()
  const ovcNote = await page.getByTestId('as-sent-note').last().innerText().catch(() => '')
  check("P1f D-748 '우리 고객 중' — 보낸 자료에 '고객 전체 · 업체(오래 조용한 순)'(등록 업체 · OS 추천) · 메모 · 전화 0 · 답 아래 '고객 전체 n곳'", ovc.includes('[자료 · 고객 전체 · 업체(오래 조용한 순)') && ovc.includes('한솔테크') && ovc.includes('다움에너지') && !/010-\d{3,4}-\d{4}/.test(ovc) && !ovc.includes('메모:') && /고객 전체 \d+곳/.test(ovcNote), { note: ovcNote, ovc: ovc.slice(0, 500) })
  await page.getByTestId('as-new').click()
  await page.waitForTimeout(300)
  await send(page, '이번 달 매출 얼마나 들어와?')
  const ovm = lastUser()
  const ovmNote = await page.getByTestId('as-sent-note').last().innerText().catch(() => '')
  check("P1g D-748 '이번 달 매출' — 보낸 자료에 '돈 · 앞으로 6달'(매출 · 비용 화면과 같은 숫자 · 이 시험은 받을 돈을 비워 이번 달 줄은 없음) · 고객 목록은 안 실음 · 답 아래 '이번 달 돈'", ovm.includes('[자료 · 돈 · 앞으로 6달(달마다)') && !ovm.includes('[자료 · 고객 전체') && ovmNote.includes('이번 달 돈'), { note: ovmNote, ovm: ovm.slice(0, 500) })
  await shot(page, 'm-overview')
  // D-1114 제도를 물으면 — 확인해 둔 기준이 같이 가고, 답 아래에 어느 문서인지 · 펼치면 문서 이름과 확인한 날 · 새로 고쳐도 남음
  await page.getByTestId('as-new').click()
  await page.waitForTimeout(300)
  await send(page, '특허 연차료를 못 내면 권리가 바로 없어지나?')
  const rf = lastUser()
  const basis = page.getByTestId('as-basis').last()
  check("P1h D-1114 제도 물음 — 보낸 자료에 확인한 기준(특허법 · 6개월)과 '이 기준을 먼저' 지시 · 답 아래 '확인해 둔 기준 n건을 같이 봤어요'", rf.includes('연차료') && /6개월/.test(rf) && /확인한 기준/.test(rf) && /확인해 둔 기준 \d건을 같이 봤어요/.test(await basis.innerText().catch(() => '')), [rf.slice(0, 1200), await basis.innerText().catch(() => '')])
  const bBox = await page.getByTestId('as-basis-open').last().boundingBox()
  await page.getByTestId('as-basis-open').last().click()
  const bText = await basis.innerText()
  check('P1i D-1114 펼치면 문서 이름 · 확인한 날 · 나머지는 AI 가 아는 범위라고 · 단추 40px · 넘침 0', /특허/.test(bText) && /20\d\d\.\d+\.\d+ 확인/.test(bText) && bText.includes('고객에게 말하기 전에 확인') && (bBox?.height ?? 0) >= 40 && (await overflowX(page)) <= 0, [bText, bBox])
  await shot(page, 'm-basis')
  await page.getByTestId('as-new').click()
  await page.waitForTimeout(300)
  await send(page, '거래처 대표님 생일 선물 추천해 줘')
  check('P1j D-1114 제도 이야기가 아니면 그 줄도 · 기준도 없음', (await page.getByTestId('as-basis').count()) === 0 && !/확인한 기준/.test(lastUser()), lastUser().slice(0, 400))
  await page.getByTestId('as-new').click()
  await page.waitForTimeout(300)
  await send(page, '한솔테크 정책자금 어떻게 해?')
  const boxW = (await page.getByTestId('assistant-page').boundingBox())?.width ?? 0
  check('P2 390 문서 판이 대화 칸을 다 덮음', ((await page.getByTestId('as-side').boundingBox())?.width ?? 0) >= boxW - 2 && boxW >= 350, boxW)
  await shot(page, 'm-doc')
  await page.getByTestId('as-doc-close').click()
  check('P3 닫으면 대화 · 넘침 0', (await page.getByTestId('as-bot').count()) === 1 && (await overflowX(page)) <= 0)
  const sendBox = await page.getByTestId('as-send').boundingBox()
  check('P4 보내기 단추 40px 이상', (sendBox?.height ?? 0) >= 40 && (sendBox?.width ?? 0) >= 40, sendBox)
  const wide = await page.evaluate(() => [...document.querySelectorAll('[data-testid="as-thread"] *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length)
  check('P5 대화 안 넘침 0', wide === 0, wide)
  await shot(page, 'm-answer')
  await page.getByTestId('as-list-toggle').click()
  check('P6 목록은 대화 칸을 다 덮는 판 · 닫기', ((await page.getByTestId('as-list').boundingBox())?.width ?? 0) >= boxW - 2 && (await page.getByTestId('as-list-close').isVisible()))
  const navTop = await page.evaluate(() => { const n = document.querySelector('nav[aria-label*="아래"], [data-testid="mobile-nav"]'); return n ? n.getBoundingClientRect().top : window.innerHeight })
  const boxBottom = await page.evaluate(() => document.querySelector('[data-testid="assistant-page"]').getBoundingClientRect().bottom)
  check('P8 대화 칸이 아래 메뉴에 가리지 않음(질문칸 보임)', boxBottom <= navTop + 1, { boxBottom, navTop })
  await page.getByTestId('as-list-close').click()
  // D-726 휴대폰에서도 모델 단추 · 판이 화면 안(옆 넘침 0)
  await page.getByTestId('as-model').click()
  await page.getByTestId('model-pick-panel').waitFor({ timeout: 5000 })
  await page.waitForTimeout(400)
  const mp = await page.getByTestId('model-pick-panel').boundingBox()
  check('P9 390 모델 판이 화면 안 · 넘침 0', !!mp && mp.x >= 0 && mp.x + mp.width <= 391 && mp.y >= 0 && (await overflowX(page)) <= 0, mp)
  await shot(page, 'm-model')
  await page.keyboard.press('Escape')
  // D-883 휴대폰에서도 — 파일 + "서류함에 넣어 줘" → 서류 올리기 창 → 저장 뒤 '넣었어요' · 넘침 0 · 말한 날짜와 시각
  await page.getByTestId('as-new').click()
  await page.getByTestId('as-file-input').setInputFiles({ name: '중소기업확인서_2026.txt', mimeType: 'text/plain', buffer: Buffer.from('중소기업 확인서\n기업명: 한솔테크(주)\n유효기간: 2026-04-01 ~ 2027-03-31', 'utf8') })
  await page.waitForTimeout(300)
  await page.getByTestId('as-input').fill('한솔테크 서류함에 넣어 줘')
  await page.getByTestId('as-send').click()
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((e) => (e.textContent ?? '').includes('서류함에 넣었어요')), null, { timeout: 40000 })
  await page.waitForTimeout(500)
  const mv = await page.getByTestId('as-cmd').last().innerText()
  const mvWide = await page.evaluate(() => [...document.querySelectorAll('[data-testid="as-thread"] *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length)
  check('P10 390 파일 + "한솔테크 서류함에 넣어 줘"(말한 이름) → 저장 뒤 \'넣었어요\' 한 장 · 대화 안 넘침 0 · 옆 넘침 0', mv.includes('한솔테크(주) 서류함에 넣었어요') && mv.includes('중소기업확인서_2026.txt') && mvWide === 0 && (await overflowX(page)) <= 0, { mv: mv.slice(0, 200), mvWide })
  check('P11 390 내 말 · 규칙 답에 날짜와 시각', /\d+월 \d+일 오(전|후) \d+:\d\d/.test(await page.getByTestId('as-me').last().innerText()) && /\d+월 \d+일 오(전|후) \d+:\d\d/.test(await page.getByTestId('as-cmd-wrap').last().innerText()))
  await shot(page, 'm-vault')
  await page.getByTestId('as-list-toggle').click()
  await page.getByTestId('as-list').waitFor()
  check('P12 390 목록 줄에 말한 때 · 말 수 · 넘침 0', /\d+월 \d+일 오(전|후) \d+:\d\d · 말 \d+개/.test(await page.getByTestId('as-list-when').first().innerText()) && (await overflowX(page)) <= 0)
  await shot(page, 'm-list')
  await page.getByTestId('as-list-close').click()
  check('P7 390 화면 오류 0', errors.length === 0, errors)
  await ctx.close()
}

await browser.close()
console.log(`\nqa:assistant: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
