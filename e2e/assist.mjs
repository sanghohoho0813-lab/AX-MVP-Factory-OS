/**
 * qa:assist — D-239 AI 도우미(화면마다 질문 단추) 끝까지 이어 보기.
 *
 * 브라우저 → /api/ai-assist 는 진짜 서버 함수(api/ai-assist.js)를 이 프로세스에서 부른다(Playwright route).
 * 밖으로 나가는 것만 가짜: Supabase 로그인 확인 · 권한 RPC · AI 공급자 세 곳(Gemini · GPT · Claude).
 *
 *   0  키 없음 → '키가 아직 없어요' + 넣을 이름(GEMINI_API_KEY) · 공급자 안 부름
 *   A  오늘 → [오늘 제일 중요한 것 3개만] 한 번 → 답 · 기본은 Gemini 가장 싼 모델 · 보낸 자료에 사람 이름 · 전화 없음 · [열어 보기] → 업체
 *   B  모델 바꾸기 → Claude Haiku → 다음 질문은 Claude 로 · 새로고침해도 기억 · 지난 답 · [자동으로 되돌리기]
 *   M  D-629 자동 모델 — 처음부터 [모델 · 자동] · 단순 질문은 가장 싼 모델 · "기획 시작해 줘 …" 는 좋은 모델 · 판에 '방금: 좋은 모델로 답함' ·
 *      [가장 싼 모델] · [좋은 모델] 한 번에 고르기(직접 고르면 그 모델 그대로 · 바로 다음 질문부터) · 팀장 계정은 끝까지 가장 싼 모델
 *   C  화면마다 띠: 영업 · 고객 관리 · 정산 · 매출비용 · 일정 · 고용지원금(고객 전체) · 기업성장 모듈 · 업체 상세 맞춤 추천 · 내 콘텐츠
 *   D  블로그 · 플레이스 홍보 글: 이름 · '미래AI랩으로 만들기' → 같은 자리 · 블로그 글 한 번에(규칙집이 같이 감) → 보관함에 저장 → 보관함에 쌓임
 *   F  D-241 답 → 다음 단계: 번호 단추 이름(업체 열기) · [할 일로 넣기] → 오늘 목록 · 마케팅 TOP5 기획에 채널 설계 기준 · 내 채널이 감 ·
 *      [내 콘텐츠에 담기] → 그 줄 펼쳐 보기 · [이 기획으로 대본 끝까지] → [더 잘 쓰는 모델로 다시] → [내 콘텐츠에 저장] → 대본 칸 · 기준 고치면 다음 기획에
 *   G  D-288 직접 질문 — 띠의 [직접 묻기] · 판의 질문 칸(늘 보임 · 기본 '직접 질문')에 적은 말이 단추에 묶이지 않고 그 화면의 '직접 물어본 것에 답'
 *      으로 감(화면마다) · 일정에서 "이번 달 메모가 가장 많았던 업체" → 이번 달 업체별 기록 수가 같이 감 · 단추에 덧붙이기도 그대로
 *   H  D-289 AI 단추 두 번 — 띠 단추 · 판 단추 · 다시 만들기를 한 번 누르면 고르기만(공급자 호출 0) · [취소] 하면 그대로 · [이대로 질문하기] 를 눌러야 1번 ·
 *      다른 화면 AI 단추(대화창 [AI로 더 자세히])도 한 번 누르면 '이대로 질문하기' 로 바뀌기만 · 두 번째에 부름
 *   E  360/390 넘침 0 · 판 열어도 넘침 0 · JS 오류 0 · 키 노출 0
 */
import { chromium } from 'playwright'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import { seedScript } from './seed.mjs'
import { openChat, openTools } from './pageTools.mjs'

const fromRoot = (p) => import(pathToFileURL(path.resolve(p)).href)
const { default: handler, __resetAiAssistState } = await fromRoot('api/ai-assist.js')

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.env.ASSIST_SHOTS ?? ''
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) {
    pass++
    console.log('PASS ', n)
  } else {
    fail++
    console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 600))
  }
}
// D-634 답 항목(1 · 2 · 3)은 접힌 채 온다 — 항목 안 단추를 누르기 전에 [모두 펼치기]
const expandAll = async (page) => {
  const b = page.getByTestId('ai-assist-expand-all')
  if ((await b.count()) && (await b.getAttribute('aria-expanded')) !== 'true') await b.click()
}
// D-634 지난 답은 머리 [지난 대화 n] 단추 — 수는 단추의 data-count
const historyCount = async (page) => Number((await page.getByTestId('ai-assist-history-open').getAttribute('data-count').catch(() => '0')) ?? 0)
const shot = async (page, name) => {
  if (!SHOTS) return
  fs.mkdirSync(SHOTS, { recursive: true })
  await page.waitForTimeout(500) // 판 열림(0.38초) · 색 바뀜이 끝난 뒤에 찍는다
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}

const OWNER = 'Bearer owner-e2e-token-aaaaaaaaaaaa'
const PILOT = 'Bearer pilot-e2e-token-bbbbbbbbbbbb'
const G_KEY = 'gem-e2e-SECRET-445566'
const A_KEY = 'ant-e2e-SECRET-778899'
function setEnv(over = {}) {
  for (const k of Object.keys(process.env)) if (/^(AI_|OPENAI_|SUPABASE_|GEMINI_|GOOGLE_API|ANTHROPIC_API|CLAUDE_API)/.test(k)) delete process.env[k]
  for (const [k, v] of Object.entries({ SUPABASE_URL: 'https://qa.supabase.test', SUPABASE_ANON_KEY: 'qa-anon', GEMINI_API_KEY: G_KEY, ANTHROPIC_API_KEY: A_KEY, AI_ASSIST_RATE_PER_MIN: '100', AI_ASSIST_RATE_PER_HOUR: '500', ...over })) if (v !== undefined) process.env[k] = v
  __resetAiAssistState()
}

/** 공급자에 간 요청 */
const llm = []
const answerFor = (sys, user = '') => {
  // D-899 AI 가 알아들은 '시킬 말'(tag "시키기") — 지금 물은 말로만 고른다(앞선 대화에 남은 낱말에 끌려가지 않게)
  const askedNow = user.split('[대표가 더 묻는 것]').at(-1) ?? ''
  if (askedNow.includes('시킬말쓰기')) return { headline: '일정은 제가 직접 넣지 못해요. 아래 [바로 하기] 를 누르면 돼요.', items: [{ title: '내일 3시 한솔테크 미팅 일정에 넣어 줘', tag: '시키기' }, { title: '근거 한 줄', detail: '자료에 있어요' }], next: [] }
  if (askedNow.includes('시킬말엉뚱')) return { headline: '축하 선물은 화환이나 난이 무난해요.', items: [{ title: '한솔테크 대표님께 축하 화환 주문해 줘', tag: '시키기' }], next: [] }
  // D-888 하지 않은 일을 했다고 답하는 AI — 화면이 그 답 아래에 '실제로는 바뀌지 않았어요' 를 붙이는지 본다
  if (user.includes('클레임시험')) return { headline: '벤처기업확인서를 한솔테크 서류함에 넣었습니다.', items: [], next: [] }
  // D-241 마케팅 — TOP5 기획(후보 번호 o1 · o2 · 번호 없는 것 하나) · 고른 기획 대본
  if (sys.includes('(radar.script')) return { headline: '고용지원금, 이것 하나 놓쳐서 1,200만원 못 받습니다', items: [{ title: '0:00 오프닝', body: '대표님, 고용지원금은 신청 기한 하나 때문에 통째로 놓치는 경우가 많습니다.', outline: ['자막: 기한 하나로 놓친 지원금'] }, { title: '1:00 실제 상담 사례', body: '지난달 상담한 제조업 대표님 이야기입니다. 직원을 뽑고 석 달이 지나 신청하셨는데…', outline: ['화면: 기한 표'] }, { title: '제목 후보', outline: ['고용지원금 놓치는 회사의 공통점', '직원 뽑고 이 날짜 넘기면 끝', '고용지원금 기한 체크리스트'] }], next: ['상담 사례 숫자 확인'], caution: '' }
  if (sys.includes('(radar.top5')) return { headline: '이번 주는 지원금 기한 실수부터', items: [{ title: '정책자금 거절된 회사의 공통점 3가지', tag: '롱폼', ref: 'o1', detail: '상담에서 자주 본 실수', outline: ['0:00 오프닝', '1:00 실제 상담 사례', '4:00 확인 순서'], body: '대표님, 정책자금이 거절되는 회사에는 공통점이 있습니다.' }, { title: '고용지원금 놓치는 회사 — 이 날짜 하나', tag: '쇼츠', ref: 'o2', detail: '기한 실수', outline: ['0:00 질문', '0:15 기한', '0:40 마무리'], body: '직원 뽑고 이 날짜 넘기면 지원금은 끝입니다.' }, { title: '번호 없는 기획', tag: '롱폼', detail: '참고' }], next: [], caution: '' }
  if (sys.includes('content.blog')) return { headline: '블로그 글 1편을 만들었어요', items: [{ title: '정책자금, 신청 전에 이것부터 확인하세요', tag: '실패 · 손해 피하기', outline: ['왜 떨어질까', '확인할 3가지', '정리'], body: '정책자금은 서류보다 순서가 먼저입니다.\n\n1. 업력과 매출을 먼저 봅니다.\n2. 신용과 체납을 확인합니다.\n3. 사업계획을 숫자로 씁니다.' }], next: ['제목 후보: 정책자금 떨어지는 이유 3가지'], caution: '후기 출처가 비어 있어요' }
  if (sys.includes('money.')) return { headline: '가장 큰 비용은 정기 결제입니다', items: [{ title: '노션 팀 요금', amount: '월 3만원', detail: '1년이면 36만원' }], next: [], caution: '' }
  return { headline: '오늘은 서류 마감부터', items: [{ title: '서류 받기', ref: 'c1', tag: '마감', detail: '내일까지 받아야 신청할 수 있어요' }, { title: '미수금 확인', tag: '돈', detail: '받을 날이 지났어요' }], next: ['오전에 전화'], caution: '' }
}
const realFetch = globalThis.fetch
globalThis.fetch = async (input, init = {}) => {
  const url = String(input)
  const h = init.headers ?? {}
  if (url.startsWith('https://qa.supabase.test/auth/v1/user')) return new Response(JSON.stringify({ id: h.Authorization === OWNER ? 'owner-1' : h.Authorization === PILOT ? 'pilot-1' : 'x' }), { status: h.Authorization === OWNER || h.Authorization === PILOT ? 200 : 401 })
  if (url.startsWith('https://qa.supabase.test/rest/v1/rpc/has_capability')) return new Response(JSON.stringify(h.Authorization === OWNER), { status: 200 })
  // D-629 팀장(내부) 계정 — 서버가 등급을 묻는 길: 접근 등급 pilot · 사용량 장부(0022) 없음 · 고객 구분 칸(0024) 없음 = 지금 운영의 내부 팀장
  if (url.startsWith('https://qa.supabase.test/rest/v1/rpc/my_os_access')) return new Response(JSON.stringify(h.Authorization === PILOT ? 'pilot' : h.Authorization === OWNER ? 'full' : 'none'), { status: 200 })
  if (url.startsWith('https://qa.supabase.test/rest/v1/rpc/my_ai_access')) return new Response(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.my_ai_access' }), { status: 404 })
  if (url.startsWith('https://qa.supabase.test/rest/v1/os_access?select=audience')) return new Response(JSON.stringify({ code: '42703', message: 'column os_access.audience does not exist' }), { status: 400 })
  if (url.includes('generativelanguage.googleapis.com') && url.includes(':generateContent')) {
    const body = JSON.parse(String(init.body ?? '{}'))
    const sys = String(body.systemInstruction?.parts?.[0]?.text ?? '')
    llm.push({ provider: 'gemini', url, sys, user: String(body.contents?.[0]?.parts?.[0]?.text ?? ''), key: h['x-goog-api-key'] })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answerFor(sys, String(body.contents?.[0]?.parts?.[0]?.text ?? ''))) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 2100, candidatesTokenCount: 320 } }), { status: 200 })
  }
  if (url.includes('api.anthropic.com/v1/messages')) {
    const body = JSON.parse(String(init.body ?? '{}'))
    llm.push({ provider: 'anthropic', url, model: body.model, sys: String(body.system ?? ''), user: String(body.messages?.[0]?.content ?? ''), key: h['x-api-key'] })
    return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(answerFor(String(body.system ?? ''), String(body.messages?.[0]?.content ?? ''))) }], usage: { input_tokens: 1500, output_tokens: 200 }, stop_reason: 'end_turn', model: body.model }), { status: 200 })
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

/** 로컬 미리보기에는 유튜브 함수가 없다 — 레이더는 [예시로 보기] 를 눌러야 후보가 생긴다 */
async function openRadar(p) {
  await p.goto(BASE + '/marketing?view=plan', { waitUntil: 'networkidle' })
  await p.waitForTimeout(600)
  const sample = p.getByTestId('yt-sample')
  if (await sample.count()) {
    await sample.first().click()
    await p.waitForTimeout(900)
  }
}

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
await wire(page)
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.evaluate(seedScript())
await page.evaluate(() => localStorage.removeItem('axmvp.ai.choice.v1'))

/* ---------------- 0 키 없음 ---------------- */
setEnv({ GEMINI_API_KEY: undefined, ANTHROPIC_API_KEY: undefined })
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
check('0 오늘: AI 도우미 띠(대표 계정)', (await page.getByTestId('ai-assist-bar').count()) === 1)
await openTools(page)
await page.getByTestId('ai-assist-chip').first().click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
await page.getByTestId('ai-assist-error').waitFor({ timeout: 8000 })
const err0 = await page.getByTestId('ai-assist-error').innerText()
// D-628 PC — 판이 화면을 덮지 않고 오른쪽 판의 [대화] 자리에 뜬다(뒤판 없음 · 가운데 화면은 그대로 굴러간다)
{
  // 본문이 판만큼 비키는 움직임(0.2초)이 끝난 뒤에 잰다
  await page.waitForTimeout(500)
  const where = await page.evaluate(() => {
    const panel = document.querySelector('[data-testid="ai-assist-panel"]')
    const dock = document.querySelector('[data-testid="side-dock"]')
    const main = document.querySelector('main').getBoundingClientRect()
    const r = panel.getBoundingClientRect()
    return { inDock: !!dock && dock.contains(panel), docked: panel.getAttribute('data-docked'), modal: panel.getAttribute('aria-modal'), left: Math.round(r.left), mainRight: Math.round(main.right), bodyLock: document.body.style.overflow, mode: dock?.getAttribute('data-mode') }
  })
  check('0 D-628 PC 에서 AI 도우미 판은 오른쪽 판 안(화면을 덮는 창 아님 · 본문 오른쪽 · 뒤 화면 굴리기 안 막음)', where.inDock && where.docked === '1' && where.modal === null && where.left >= where.mainRight - 1 && where.bodyLock !== 'hidden' && where.mode === 'dock', where)
}
check("0 키 없음 → '키가 아직' + 넣을 이름 GEMINI_API_KEY · 공급자 안 부름", /키가 아직/.test(err0) && err0.includes('GEMINI_API_KEY') && llm.length === 0, err0)
await page.keyboard.press('Escape')

/* ---------------- A 오늘 ---------------- */
setEnv()
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await openTools(page)
await page.getByTestId('ai-assist-chip').filter({ hasText: '오늘 제일 중요한 것 3개만' }).click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
await page.getByTestId('ai-assist-result').waitFor({ timeout: 10000 })
const call = llm.at(-1)
check('A1 한 번 누르면 답 — 한 줄 결론 · 항목 2개 · 바로 할 일', (await page.getByTestId('ai-assist-headline').innerText()).includes('서류 마감') && (await page.getByTestId('ai-assist-item').count()) === 2)
check('A2 기본 = Gemini 가장 싼 모델(gemini-3.1-flash-lite) · 키는 머리줄로', call?.provider === 'gemini' && call.url.includes('/models/gemini-3.1-flash-lite:generateContent') && call.key === G_KEY, call?.url)
check('A3 보낸 자료 — 오늘 화면 자료(할 일 · 기한 · 약속)가 감 · 대표자 이름 · 휴대폰 없음', call.user.includes('[화면] 오늘 할 일') && !/김대표|장정순|010-2345-6789|010-9876-5432/.test(call.user), call.user.slice(0, 500))
check('A4 단추 지시문 · 공통 규칙이 system 에', call.sys.includes('오늘 꼭 해야 하는 것 3개만') && call.sys.includes('[자료] 에 있는 것만 사실로'))
const meta = await page.getByTestId('ai-assist-meta').innerText()
check('A5 답 아래 — 회사 · 모델 · 걸린 시간 · 토큰 · 비용(원) · 보낸 줄', /Gemini · gemini-3\.1-flash-lite/.test(meta) && /토큰 2,420/.test(meta) && /보낸 줄 \d+/.test(meta), meta)
await shot(page, 'A-today-answer')
check('A1b D-634 답 항목은 접힌 채(2개 → 둘 다 접힘) · [모두 펼치기]', (await page.locator('[data-testid="ai-assist-item"][data-open="0"]').count()) === 2 && (await page.getByTestId('ai-assist-expand-all').count()) === 1)
await expandAll(page)
check('A1c D-634 [모두 펼치기] → 둘 다 펼침', (await page.locator('[data-testid="ai-assist-item"][data-open="1"]').count()) === 2)
const refLink = page.getByTestId('ai-assist-ref').first()
if (await refLink.count()) {
  await refLink.click()
  await page.waitForTimeout(600)
  check('A6 [열어 보기] → 그 업체 화면 · 판 닫힘', /\/ops\/clients\//.test(page.url()) && (await page.getByTestId('ai-assist-panel').count()) === 0, page.url())
} else check('A6 [열어 보기] 링크(ref c1 → 업체)', false)
check('A7 화면 · 저장소에 키 없음', !(await page.content()).includes(G_KEY) && !(await page.evaluate(() => JSON.stringify(localStorage))).includes(G_KEY))

/* ---------------- B 모델 바꾸기 · 기억 · 지난 답 ---------------- */
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
await openTools(page)
await page.getByTestId('ai-assist-open').first().click()
await page.getByTestId('ai-assist-model-toggle').click()
await page.getByTestId('ai-assist-settings').locator('[data-provider="anthropic"]').click()
await page.getByTestId('ai-assist-model-option').filter({ hasText: 'Claude Haiku 5.5' }).click()
await shot(page, 'B-model-settings')
check('B1 모델 줄 — Claude Haiku 5.5 로 바뀜 · 기본으로 단추', (await page.getByTestId('ai-assist-model-label').innerText()).includes('Claude Haiku 5.5') && (await page.getByTestId('ai-assist-model-reset').count()) === 1)
check('B2 GPT 는 키 없음 표시 · 고를 수 없음', /키 없음/.test(await page.getByTestId('ai-assist-settings').locator('[data-provider="openai"]').innerText()))
await page.getByTestId('ai-assist-preset').filter({ hasText: '놓치면 끝나는 것만' }).click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
await page.waitForFunction(() => document.querySelector('[data-testid="ai-assist-result"]')?.getAttribute('data-assist') === 'today.deadline', null, { timeout: 10000 })
check('B3 다음 질문은 Claude 로(claude-haiku-5-5)', llm.at(-1)?.provider === 'anthropic' && llm.at(-1)?.model === 'claude-haiku-5-5' && llm.at(-1)?.key === A_KEY)
await page.keyboard.press('Escape')
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(400)
await openTools(page)
await page.getByTestId('ai-assist-open').first().click()
await page.waitForTimeout(400)
check('B4a D-634 판을 새로 열면 새 대화(지난 답은 대화에 안 쌓임) · 머리 [지난 대화 n]', (await page.getByTestId('ai-assist-result').count()) === 0 && (await historyCount(page)) >= 2, await historyCount(page))
await page.getByTestId('ai-assist-history-open').click()
check('B4 새로고침해도 고른 모델 기억 · 지난 답 2개', (await page.getByTestId('ai-assist-model-label').innerText()).includes('Claude Haiku 5.5') && (await page.getByTestId('ai-assist-history').locator('li').count()) >= 2)
await page.getByTestId('ai-assist-history').locator('li button').first().click()
await page.getByTestId('ai-assist-result').waitFor({ timeout: 5000 }).catch(() => {})
check('B4b D-634 지난 대화에서 하나 누르면 판이 닫히고 그 답이 대화에(내 말풍선 + AI 말풍선)', (await page.getByTestId('ai-assist-history').count()) === 0 && (await page.getByTestId('ai-assist-result').count()) === 1 && (await page.getByTestId('ai-assist-result').locator('[data-chat="me"]').count()) === 1 && (await page.getByTestId('ai-assist-result').locator('[data-chat="bot"]').count()) === 1)
await shot(page, 'B-history-reopen')
await page.getByTestId('ai-assist-model-toggle').click()
await page.getByTestId('ai-assist-model-reset').click()
// D-629 고른 모델을 되돌리면 '자동' — 물음에는 예전 기본(가장 싼 Gemini) · 일에는 한 단계 위 모델
const autoLine = await page.getByTestId('ai-model-auto-status').innerText()
check('B5 [자동으로 되돌리기] → 쓰는 모델 자동 · 물음은 가장 싼 Gemini(3.1 Flash-Lite) · 일은 Gemini 3.8 Flash', (await page.getByTestId('ai-assist-model-label').innerText()).includes('자동') && (await page.getByTestId('ai-assist-model-label').getAttribute('data-mode')) === 'auto' && (await page.getByTestId('ai-model-auto').getAttribute('aria-pressed')) === 'true' && /물음 Gemini 3\.1 Flash-Lite · 일 Gemini 3\.8 Flash/.test(autoLine), autoLine)
await page.keyboard.press('Escape')

/* ---------------- M D-629 자동 모델 — 물음은 가장 싼 모델 · 일을 시킬 때는 좋은 모델 ---------------- */
{
  const modelOf = (c) => /models\/([^:]+):generateContent/.exec(c?.url ?? '')?.[1] ?? c?.model ?? ''
  /** 직접 물어보기 칸에 적어 보낸 뒤 공급자에 간 요청 */
  const askDirect = async (q) => {
    const n = llm.length
    await page.getByTestId('ai-assist-ask').fill(q)
    await page.getByTestId('ai-assist-ask-send').click()
    for (let i = 0; i < 100 && llm.length <= n; i++) await page.waitForTimeout(100)
    await page.getByTestId('ai-assist-running').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(300)
    return llm.length > n ? llm.at(-1) : null
  }
  // 한 번도 고르지 않은 브라우저 — 처음부터 자동
  await page.evaluate(() => localStorage.removeItem('axmvp.ai.choice.v1'))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  await openTools(page)
  const chip = page.getByTestId('ai-assist-model-chip').first()
  const chipText = (await chip.innerText()).trim()
  check('M1 한 번도 고르지 않은 계정 — 모델 단추가 [모델 · 자동] · 가리키는 모델은 가장 싼 Gemini', chipText === '모델 · 자동' && (await chip.getAttribute('data-mode')) === 'auto' && (await chip.getAttribute('data-model')) === 'gemini-3.1-flash-lite', chipText)
  await chip.click()
  await page.getByTestId('model-pick-panel').waitFor()
  await page.waitForFunction(() => /물음 Gemini 3\.1 Flash-Lite/.test(document.querySelector('[data-testid="model-pick-panel"] [data-testid="ai-model-auto-status"]')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => {})
  const popText = await page.getByTestId('model-pick-panel').innerText()
  const quickTexts = await page.getByTestId('model-pick-panel').getByTestId('ai-model-quick').allInnerTexts()
  const firstRow = await page.getByTestId('model-pick-panel').locator('button[data-testid="ai-model-auto"], button[data-testid="ai-assist-model-option"]').first().getAttribute('data-testid')
  check("M2 모델 판 맨 위 — '자동 — 물음은 가장 싼 모델 · 일을 시킬 때는 좋은 모델'(골라져 있음) · 그 아래 모델 목록 · 한 번에 고르기 [가장 싼 모델] [좋은 모델] · 목록의 어느 모델도 고른 것으로 표시되지 않음",
    popText.includes('자동 — 물음은 가장 싼 모델 · 일을 시킬 때는 좋은 모델') && firstRow === 'ai-model-auto' && (await page.getByTestId('model-pick-panel').getByTestId('ai-model-auto').getAttribute('aria-pressed')) === 'true' && quickTexts.join('|') === '가장 싼 모델|좋은 모델' && (await page.getByTestId('model-pick-panel').locator('[data-testid="ai-assist-model-option"].border-violet-500').count()) === 0 && (await page.getByTestId('model-pick-panel').getByTestId('ai-assist-model-option').count()) >= 3, { firstRow, quickTexts })
  await shot(page, 'M-auto-popover')
  await page.keyboard.press('Escape')
  await openTools(page)
  await page.getByTestId('ai-assist-open').first().click()
  await page.getByTestId('ai-assist-panel').waitFor()
  const easy = await askDirect('사업자등록증 들어가 있나?')
  const easyMeta = await page.getByTestId('ai-assist-meta').innerText()
  check('M3 자동 · 단순 질문("사업자등록증 들어가 있나?") → 가장 싼 모델로 보냄 · 답 아래에도 그 모델', modelOf(easy) === 'gemini-3.1-flash-lite' && /Gemini · gemini-3\.1-flash-lite/.test(easyMeta), `${modelOf(easy)} / ${easyMeta}`)
  const work = await askDirect('기획 시작해 줘 — 한솔정밀 정책자금 제안서')
  const workMeta = await page.getByTestId('ai-assist-meta').innerText()
  check('M4 자동 · "기획 시작해 줘 …" → 좋은 모델(Gemini 3.8 Flash — 가장 비싼 모델 아님)로 보냄 · 답 아래에도 그 모델', modelOf(work) === 'gemini-3.8-flash' && /Gemini · gemini-3\.8-flash/.test(workMeta), `${modelOf(work)} / ${workMeta}`)
  await page.getByTestId('ai-assist-model-toggle').click()
  const last = page.getByTestId('ai-assist-settings').getByTestId('ai-model-auto-last')
  check("M5 모델 판 '자동' 줄에 방금 어느 쪽으로 답했는지 — '방금: 좋은 모델로 답함'(화면에 새 띠 없음)", (await last.count()) === 1 && /방금: 좋은 모델로 답함/.test(await last.innerText()) && (await last.getAttribute('data-model')) === 'gemini-3.8-flash', (await last.count()) ? await last.innerText() : '없음')
  await shot(page, 'M-auto-last')
  // 단추를 고르면 [이대로 질문하기] 전에 어느 모델로 물을지 — 목록 단추는 가장 싼 모델
  await page.getByTestId('ai-assist-preset').filter({ hasText: '오늘 제일 중요한 것 3개만' }).click()
  const confirmModel = await page.getByTestId('ai-assist-confirm-model').innerText()
  await page.getByTestId('ai-assist-confirm-cancel').click()
  check('M6 단추를 고르면 확인 줄에 "자동 · Gemini 3.1 Flash-Lite 로"(목록 단추 = 가장 싼 모델)', /자동 · Gemini 3\.1 Flash-Lite 로/.test(confirmModel), confirmModel)
  // 한 번에 고르기 — 직접 고른 모델은 물어도 일을 시켜도 그 모델 그대로 · 다시 읽지 않고 바로 다음 질문부터
  await page.locator('[data-testid="ai-assist-settings"] [data-testid="ai-model-quick"][data-pick="cheap"]').click()
  const cheapLabel = await page.getByTestId('ai-assist-model-label').innerText()
  const work2 = await askDirect('기획 시작해 줘 — 한솔정밀 정책자금 제안서')
  check('M7 [가장 싼 모델] → 쓰는 모델 Gemini 3.1 Flash-Lite(직접 고름) · "기획 시작해 줘" 도 그 모델로 · "방금" 줄 없음', cheapLabel.includes('Gemini 3.1 Flash-Lite') && (await page.getByTestId('ai-assist-model-label').getAttribute('data-mode')) === 'manual' && modelOf(work2) === 'gemini-3.1-flash-lite' && (await page.getByTestId('ai-model-auto-last').count()) === 0, `${cheapLabel} / ${modelOf(work2)}`)
  await page.locator('[data-testid="ai-assist-settings"] [data-testid="ai-model-quick"][data-pick="good"]').click()
  const goodLabel = await page.getByTestId('ai-assist-model-label').innerText()
  const easy2 = await askDirect('사업자등록증 들어가 있나?')
  const savedGood = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.ai.choice.v1') ?? 'null'))
  check('M8 [좋은 모델] → 쓰는 모델 Gemini 3.8 Flash · 단순 질문도 고른 모델로(직접 고른 것은 그대로) · 저장에 방식(직접)과 모델이 함께', goodLabel.includes('Gemini 3.8 Flash') && modelOf(easy2) === 'gemini-3.8-flash' && savedGood?.mode === 'manual' && savedGood?.provider === 'gemini' && savedGood?.model === 'gemini-3.8-flash', `${goodLabel} / ${modelOf(easy2)} / ${JSON.stringify(savedGood)}`)
  await page.getByTestId('ai-assist-settings').getByTestId('ai-model-auto').click()
  const easy3 = await askDirect('사업자등록증 들어가 있나?')
  const savedAuto = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.ai.choice.v1') ?? 'null'))
  check('M9 [자동] 을 다시 누르면 바로 다음 질문부터 — 단순 질문은 가장 싼 모델 · 저장은 { mode: auto }', modelOf(easy3) === 'gemini-3.1-flash-lite' && savedAuto?.mode === 'auto' && (await page.getByTestId('ai-assist-model-label').innerText()).includes('자동'), `${modelOf(easy3)} / ${JSON.stringify(savedAuto)}`)
  await page.keyboard.press('Escape')

  // 팀장 계정 — 화면이 좋은 모델을 보내도(자동이 일로 판단한 것처럼) 서버가 가장 싼 모델로 부른다 · 모델 목록도 회사마다 하나
  const direct = async (method, url, body) => {
    const res = { statusCode: 200, headers: {}, raw: '', setHeader(k, v) { this.headers[k] = v }, end(b) { this.raw = b ?? '' } }
    await handler({ method, url, headers: { authorization: PILOT }, body: body ? JSON.stringify(body) : undefined }, res)
    return { status: res.statusCode, body: JSON.parse(res.raw || '{}') }
  }
  const pst = await direct('GET', '/api/ai-assist?status=1')
  const nP = llm.length
  const pr = await direct('POST', '/api/ai-assist', { requestId: 'pilot-auto-heavy-000001', assistId: 'today.ask', page: 'today', choice: { provider: 'gemini', model: 'gemini-3.8-flash' }, context: { title: '오늘', today: '2026-11-18', sections: [] }, ask: '기획 시작해 줘 — 한솔정밀 정책자금 제안서' })
  const pn = await direct('POST', '/api/ai-assist', { requestId: 'pilot-auto-heavy-000002', assistId: 'today.ask', page: 'today', choice: null, context: { title: '오늘', today: '2026-11-18', sections: [] }, ask: '기획 시작해 줘 — 한솔정밀 정책자금 제안서' })
  check('M10 팀장 계정 — 모델 목록은 회사마다 가장 싼 모델 하나(올려 쓸 모델 없음) · "기획 시작해 줘" 에 좋은 모델을 보내도 · 고른 것 없이 보내도 끝은 가장 싼 Gemini',
    pst.status === 200 && pst.body.role === 'pilot' && pst.body.providers.every((p) => p.models.length === 1) && pr.status === 200 && pr.body.run?.model === 'gemini-3.1-flash-lite' && pn.status === 200 && pn.body.run?.model === 'gemini-3.1-flash-lite' && llm.length === nP + 2 && llm.slice(nP).every((c) => modelOf(c) === 'gemini-3.1-flash-lite'),
    { role: pst.body.role, models: pst.body.providers?.map((p) => p.models.map((x) => x.id).join('+')), sent: [pr.body.run?.model, pn.body.run?.model], urls: llm.slice(nP).map(modelOf) })
}

/* ---------------- C 화면마다 띠 ---------------- */
const pages = [
  // UIX-1(D-548) 영업 관리는 띠 대신 머리 [AI 도우미] 단추 — 아래 일정 · 고객 관리 묶음에서 본다
  ['/ops/agents', '영업자 정산', 'agents.soon'],
  ['/money', '매출 · 비용', 'money.top'],
  ['/tools/employment', '고용지원금 · 고객 전체', 'module.all'],
  ['/modules/growth', '기업성장 모듈', 'module.all'],
  // MK-SIMPLE(D-553) 마케팅 · 내 콘텐츠는 띠 대신 머리 [AI 도우미] — 아래 일정 · 고객 관리 묶음에서 본다
]
for (const [p, label, first] of pages) {
  await page.goto(BASE + p, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const bar = page.getByTestId('ai-assist-bar').first()
  const ok = (await bar.count()) === 1 && (!first || (await bar.getByTestId('ai-assist-chip').first().getAttribute('data-assist')) === first)
  check(`C ${label}: 띠 · 첫 질문 ${first ?? '(구분에 따라)'}`, ok, await bar.count())
  await shot(page, `C-bar-${p.replace(/[^a-z]+/g, '-')}`)
  if (p === '/tools/employment') {
    // 대표 예시 화면 — 원래 대시보드가 길어서 띠가 아래에 있으면 안 보인다
    // D-627 AI 도우미는 [⋯] 안 — 열면 화면 맨 위(경로 줄 아래)
    await openTools(page)
    const y = (await bar.boundingBox())?.y ?? 9999
    check('C 고용지원금 › 한눈에 보기: AI 도우미가 화면 맨 위 [⋯] 안(첫 화면 안)', y < 500, y)
    await page.keyboard.press('Escape')
  }
}
{
  // U5(D-542) 일정 — 띠 대신 머리 오른쪽 [AI 도우미] 단추 하나 · 질문 단추(이번 주 한눈에 · 빡빡한 날 · 꼭 지킬 마감)는 판 안에 그대로
  await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const open = page.getByTestId('ai-assist-open')
  await openTools(page)
  const y = (await open.first().boundingBox())?.y ?? 9999
  const cal = (await page.getByTestId('month-calendar').boundingBox())?.y ?? 0
  await open.first().click()
  await page.getByTestId('ai-assist-panel').waitFor({ timeout: 5000 })
  const ids = await page.getByTestId('ai-assist-preset').evaluateAll((els) => els.map((e) => e.getAttribute('data-assist')))
  check('C 일정(U5): 띠 없음 · 머리 오른쪽 [AI 도우미] 하나(달력 위) → 판에 이번 주 한눈에 · 빡빡한 날 · 꼭 지킬 마감', (await page.getByTestId('ai-assist-bar').count()) === 0 && (await open.count()) === 1 && y < cal && ids.join() === 'calendar.week,calendar.busy,calendar.month', { y, cal, ids })
  await shot(page, 'C-calendar-button')
  await page.keyboard.press('Escape')
  // U3(D-543) 고객 관리도 띠 대신 머리 [AI 도우미] — 판 안 질문은 고른 구분(전체) 그대로
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const cOpen = page.getByTestId('ai-assist-open')
  await openTools(page)
  const cY = (await cOpen.first().boundingBox())?.y ?? 9999
  const cCard = (await page.getByTestId('client-card').first().boundingBox())?.y ?? 0
  await cOpen.first().click()
  await page.getByTestId('ai-assist-panel').waitFor({ timeout: 5000 })
  const cIds = await page.getByTestId('ai-assist-preset').evaluateAll((els) => els.map((e) => e.getAttribute('data-assist')))
  check('C 고객 관리(U3): 띠 없음 · 머리 [AI 도우미] 하나(업체 카드 위) → 판에 여러 달 연락 안 된 곳 · 계약 가능성 · 추천 · 챙길 곳', (await page.getByTestId('ai-assist-bar').count()) === 0 && (await cOpen.count()) === 1 && cY < cCard && cIds.join() === 'clients.quiet,clients.convert,clients.reco,clients.care', { cY, cCard, cIds })
  await page.keyboard.press('Escape')
  // UIX-1(D-548) 영업 관리도 띠 대신 머리 [AI 도우미] — 판 안 질문(건마다 특징 · 밀어붙일 건 · 멈춘 건 · 계약 가능 금액) 그대로 · 영업 보드 위
  await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const sOpen = page.getByTestId('ai-assist-open')
  await openTools(page)
  const sY = (await sOpen.first().boundingBox())?.y ?? 9999
  const sBoard = (await page.getByTestId('sales-board-panel').boundingBox())?.y ?? 0
  await sOpen.first().click()
  await page.getByTestId('ai-assist-panel').waitFor({ timeout: 5000 })
  const sIds = await page.getByTestId('ai-assist-preset').evaluateAll((els) => els.map((e) => e.getAttribute('data-assist')))
  check('C 영업 관리(UIX-1): 띠 없음 · 머리 [AI 도우미] 하나(영업 보드 위) → 판에 건마다 특징 · 밀어붙일 건 · 멈춘 건 · 계약 가능 금액', (await page.getByTestId('ai-assist-bar').count()) === 0 && (await sOpen.count()) === 1 && sY < sBoard && sIds.join() === 'sales.brief,sales.push,sales.stuck,sales.money', { sY, sBoard, sIds })
  await shot(page, 'C-sales-button')
  await page.keyboard.press('Escape')
  // MK-SIMPLE(D-553) 마케팅(내 콘텐츠 · 인기 영상 · 참고 채널 · 올리는 때)도 띠 대신 머리 [AI 도우미] — 판 안 질문(만든 것 자세히 정리 …) 그대로 · 목차 바로 위
  await page.goto(BASE + '/marketing?view=make', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const mOpen = page.getByTestId('ai-assist-open')
  await openTools(page)
  const mY = (await mOpen.first().boundingBox())?.y ?? 9999
  const mTabs = (await page.getByTestId('mk-tabs').boundingBox())?.y ?? 0
  await mOpen.first().click()
  await page.getByTestId('ai-assist-panel').waitFor({ timeout: 5000 })
  const mIds = await page.getByTestId('ai-assist-preset').evaluateAll((els) => els.map((e) => e.getAttribute('data-assist')))
  check('C 마케팅 · 내 콘텐츠(D-553): 띠 없음 · 머리 [AI 도우미] 하나(목차 위) → 판 첫 질문 만든 것 자세히 정리(mine.detail)', (await page.getByTestId('ai-assist-bar').count()) === 0 && (await mOpen.count()) === 1 && mY < mTabs && mIds[0] === 'mine.detail', { mY, mTabs, mIds })
  await shot(page, 'C-marketing-button')
  await page.keyboard.press('Escape')
}
await page.goto(BASE + '/money', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
check("C 매출 · 비용: 예전 '준비 중' 단추 대신 실제 단추", (await page.getByTestId('ai-soon').filter({ hasText: '이 달 비용 정리해 보기' }).count()) === 0)
await openTools(page)
await page.getByTestId('ai-assist-chip').filter({ hasText: '가장 큰 비용 TOP5' }).click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
await page.getByTestId('ai-assist-result').waitFor({ timeout: 10000 })
check('C 매출 · 비용 [가장 큰 비용 TOP5] → 정기 결제 · 비용 자료가 감', llm.at(-1)?.user.includes('[자료 · 정기 결제') && llm.at(-1)?.sys.includes('money.top'))
await page.keyboard.press('Escape')
// 업체 상세 맞춤 추천
await page.goto(BASE + '/ops/clients/cli_hansol', { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
check('C 업체 상세: 머리줄 [AI 도우미](어느 탭에서나)', (await page.getByTestId('ai-assist-open').count()) >= 1)
await openTools(page)
await page.getByTestId('ai-assist-open').first().click()
await page.waitForTimeout(400)
check('C 업체 상세 AI 판 — 한 장 요약 · 다음 할 일 · 미팅 질문 10개 · 제안 순서', (await page.getByTestId('ai-assist-preset').evaluateAll((els) => els.map((e) => e.getAttribute('data-assist')))).join() === 'client.brief,client.next,client.meeting,client.pitch')
await page.getByTestId('ai-assist-preset').first().click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
await page.getByTestId('ai-assist-result').waitFor({ timeout: 10000 })
await shot(page, 'C-client-answer')
check('C 업체 상세 [한 장 요약] → 이 업체 자료 · OS 모듈 판정이 감 · 대표 이름 · 전화 없음', llm.at(-1)?.user.includes('[자료 · OS 모듈 판정') && llm.at(-1)?.user.includes('한솔') && !/김대표|010-2345-6789/.test(llm.at(-1)?.user ?? ''), (llm.at(-1)?.user ?? '').slice(0, 400))
await page.keyboard.press('Escape')

/* ---------------- G D-288 직접 질문 — 단추에 묶이지 않고 이 화면 자료로 ---------------- */
{
  // 대표: "이번 달 메모가 가장 많았던 업체는? 이라고 물었는데 '이번 주 일정 한눈에' 를 뗄 방법이 없어 그 답만 나왔다"
  const ASK_SCREENS = [
    ['/', 'today', '오늘'],
    ['/sales/board', 'sales', '영업 관리'],
    ['/ops/clients', 'clients', '고객 관리'],
    ['/ops/inbox', 'inbox', '상담신청'],
    ['/ops/agents', 'agents', '영업자 정산'],
    ['/money', 'money', '매출 · 비용'],
    ['/ops/calendar', 'calendar', '일정'],
    ['/tools/employment', 'module', '모듈'],
    ['/marketing?view=make', 'radar', '마케팅'],
  ]
  for (const [p, pg, title] of ASK_SCREENS) {
    await page.goto(BASE + p, { waitUntil: 'networkidle' })
    await page.waitForTimeout(700)
    const bar = page.getByTestId('ai-assist-bar').first()
    // U5(D-542) 일정 · U3(D-543) 고객 관리 · UIX-1(D-548) 영업 관리는 띠 대신 머리 [AI 도우미] 단추 — 판을 열고 질문 칸을 누른다
    const viaButton = pg === 'calendar' || pg === 'clients' || pg === 'sales' || pg === 'radar'
    if (!viaButton && !(await bar.count())) {
      check(`G ${title}: AI 도우미 띠`, false, '띠 없음')
      continue
    }
    await openTools(page) // D-627 AI 도우미(띠 · 머리 단추)는 경로 줄 오른쪽 [⋯] 안
    if (viaButton) await page.getByTestId('ai-assist-open').first().click()
    else await bar.getByTestId('ai-assist-ask-chip').click()
    await page.getByTestId('ai-assist-panel').waitFor({ timeout: 5000 })
    await page.waitForTimeout(250)
    if (viaButton) await page.getByTestId('ai-assist-ask').click()
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))
    const mode = await page.getByTestId('ai-assist-ask-preset').inputValue()
    const q = pg === 'calendar' ? '이번 달에 메모가 가장 많았던 업체는?' : `${title} 화면에서 단추에 없는 것 하나 — 지금 제일 오래 손 안 댄 건 뭐야?`
    await page.getByTestId('ai-assist-ask').fill(q)
    const before = llm.length
    await page.keyboard.press('Enter')
    await page.waitForFunction((id) => document.querySelector('[data-testid="ai-assist-result"]')?.getAttribute('data-assist') === id, `${pg}.ask`, { timeout: 10000 }).catch(() => {})
    const sent = llm.length > before ? llm.at(-1) : null
    const asked = await page.getByTestId('ai-assist-asked').innerText().catch(() => '')
    check(
      `G ${title}: [직접 묻기] → 질문 칸에 바로(기본 '직접 질문') · Enter 로 보냄 → '${pg}.ask' 로 감 · 적은 말 그대로 · 단추 주제 없음 · 답 위에 물어본 것`,
      focused === 'ai-assist-ask' && mode === '__direct' && !!sent && sent.user.includes(`[대표가 더 묻는 것] ${q}`) && sent.user.includes(`[요청] ${title} — 직접 물어본 것에 답`) && sent.sys.includes('물어본 것에만 답') && asked.includes(q),
      { focused, mode, req: sent?.user.slice(-160), asked },
    )
    if (pg === 'calendar') {
      check('G 일정: "이번 달 메모가 가장 많았던 업체" — 이번 달 업체별 기록 수(OS 가 센 값) · 최근 30일 기록이 같이 감', !!sent && /\[자료 · 이번 달\(\d{4}-\d{2}\) 업체별 기록 수/.test(sent.user) && sent.user.includes('[자료 · 최근 30일 기록'), sent?.user.slice(0, 300))
      await shot(page, 'G-calendar-direct')
      // 단추에 덧붙이기도 그대로(고르면 '같이 보내기')
      await page.getByTestId('ai-assist-ask').fill('금요일 것만')
      await page.getByTestId('ai-assist-ask-preset').selectOption('calendar.busy')
      const sendLabel = await page.getByTestId('ai-assist-ask-send').innerText()
      await page.getByTestId('ai-assist-ask-send').click()
      await page.waitForFunction(() => document.querySelector('[data-testid="ai-assist-result"]')?.getAttribute('data-assist') === 'calendar.busy', null, { timeout: 10000 }).catch(() => {})
      const att = llm.at(-1)
      check("G 일정: 단추를 고르면 '같이 보내기' → 그 단추 + 적은 말(덧붙이기)", sendLabel.includes('같이 보내기') && !!att && att.user.includes('[요청] 빡빡한 날 · 겹치는 날') && att.user.includes('[대표가 더 묻는 것] 금요일 것만'), { sendLabel, req: att?.user.slice(-120) })
    }
    check(`G ${title}: 예전 '단추에 없는 것 물어보기(선택)' 접힌 줄 없음 · 질문 칸이 처음부터 보임`, (await page.getByText('단추에 없는 것 물어보기(선택)').count()) === 0 && (await page.getByTestId('ai-assist-ask-box').isVisible()), '')
    await page.keyboard.press('Escape')
  }
  // 업체 상세 — 머리줄 [AI 도우미](띠 없음) 판에서도
  await page.goto(BASE + '/ops/clients/cli_hansol', { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  await openTools(page)
  await page.getByTestId('ai-assist-open').first().click()
  await page.getByTestId('ai-assist-ask').fill('이 업체 지난달에 뭐 했어?')
  await page.getByTestId('ai-assist-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="ai-assist-result"]')?.getAttribute('data-assist') === 'client.ask', null, { timeout: 10000 }).catch(() => {})
  check("G 업체 상세: 판의 질문 칸 → 'client.ask'(이 업체 자료로)", (llm.at(-1)?.user ?? '').includes('[대표가 더 묻는 것] 이 업체 지난달에 뭐 했어?') && (llm.at(-1)?.user ?? '').includes('[요청] 업체 — 직접 물어본 것에 답'), (llm.at(-1)?.user ?? '').slice(-160))
  // D-618 모듈(연구소)을 물으면 — 답 위에 그 모듈 판정 줄(맞춤 추천 카드 · 모듈 화면과 같은 글) · AI 에도 같은 줄이 가고 '그대로 옮긴다' 지시가 붙는다
  check('G 업체 상세: 모듈을 묻지 않은 질문 — 답 위 판정 줄 없음', (await page.getByTestId('ask-verdict-pin').count()) === 0, '')
  {
    const n0 = llm.length
    await page.getByTestId('ai-assist-ask').fill('연구소 3년 내 법인인데 설립 가능한지')
    await page.getByTestId('ai-assist-ask-send').click()
    await page.getByTestId('ask-verdict-pin').waitFor({ timeout: 10000 }).catch(() => {})
    for (let i = 0; i < 40 && llm.length === n0; i++) await page.waitForTimeout(250)
    const pinHead = ((await page.getByTestId('ask-verdict-headline').first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
    const pinKey = await page.getByTestId('ask-verdict-row').first().getAttribute('data-key').catch(() => '')
    const sent = `${llm.at(-1)?.sys ?? ''}\n${llm.at(-1)?.user ?? ''}`
    check('G 업체 상세: 연구소를 물으면 답 위에 "이 업체 판정"(연구소 · 모듈과 같은 글)', llm.length > n0 && pinKey === 'labcare' && pinHead.length > 5, { pinKey, pinHead })
    check('G 업체 상세: AI 에 간 자료에도 같은 판정 줄 · 지시문에 "판정 줄 그대로 · 짧게"', sent.includes(pinHead.slice(0, 40)) && sent.includes('글자 그대로 옮긴다') && sent.includes('headline 은 2문장 안'), { has: sent.includes(pinHead.slice(0, 40)), rule: sent.includes('글자 그대로 옮긴다') })
    await shot(page, 'G-client-ask-pin')
    // D-626 직접 물어보기는 이어서 — 방금 물은 것 · 답이 '앞선 대화' 로 같이 가고, 질문칸 아래에 그렇게 알린다 · [새로 묻기] 로 끊는다
    const user2 = llm.at(-1)?.user ?? ''
    check('G D-626 이어서 묻기: 둘째 질문에 [앞선 대화] 로 첫 질문 · 답이 같이 감', user2.includes('[자료 · 앞선 대화') && user2.includes('이 업체 지난달에 뭐 했어?') && llm.at(-1)?.sys.includes('앞선 대화] 가 있으면 그 대화에 이어지는 질문'), user2.slice(0, 500))
    const carry = page.getByTestId('ai-assist-carry')
    check("G D-626 질문칸 아래 '이어서 묻기 — 방금 주고받은 n개를 같이 보내요'", (await carry.count()) === 1 && /방금 주고받은 [1-5]개/.test(await carry.innerText()), await carry.innerText().catch(() => ''))
    await shot(page, 'G-ask-carry')
    await page.getByTestId('ai-assist-carry-reset').click()
    check('G D-626 [새로 묻기] → 이어받기 줄이 사라짐', (await page.getByTestId('ai-assist-carry').count()) === 0)
    {
      const n1 = llm.length
      await page.getByTestId('ai-assist-ask').fill('새 이야기 — 이 업체 다음 약속이 언제야')
      await page.getByTestId('ai-assist-ask-send').click()
      for (let i = 0; i < 40 && llm.length === n1; i++) await page.waitForTimeout(250)
      check('G D-626 [새로 묻기] 뒤 질문에는 앞 질문이 안 감', llm.length > n1 && !(llm.at(-1)?.user ?? '').includes('[자료 · 앞선 대화'), (llm.at(-1)?.user ?? '').slice(0, 300))
      // D-888 AI 가 '서류함에 넣었습니다' 라고 답하면 — 그 답 아래에 '실제로는 바뀌지 않았어요'(AI 비서 · 오늘 대화창과 같은 판정 · 같은 글) · 지시문에도 한 줄
      const n2 = llm.length
      await page.getByTestId('ai-assist-ask').fill('클레임시험 이야기 하나 해 줘')
      await page.getByTestId('ai-assist-ask-send').click()
      for (let i = 0; i < 40 && llm.length === n2; i++) await page.waitForTimeout(250)
      await page.getByTestId('ai-assist-claim').first().waitFor({ timeout: 10000 }).catch(() => {})
      const claimTxt = await page.getByTestId('ai-assist-claim').last().innerText().catch(() => '')
      check("G D-888 직접 물어본 것에 AI 가 '서류함에 넣었습니다' 라고 답하면 바로 아래 '실제로는 바뀌지 않았어요' · 지시문에 '직접 바꾸지 못한다'", llm.length > n2 && claimTxt.includes('실제로는 바뀌지 않았어요') && (llm.at(-1)?.sys ?? '').includes('직접 바꾸지 못한다'), { claimTxt, sys: (llm.at(-1)?.sys ?? '').includes('직접 바꾸지 못한다') })
      await shot(page, 'G-ask-claim')
      // D-893 업체 화면의 AI 도우미에 파일을 붙이고 "서류함에 넣어줘" → AI 로 가지 않고(자료를 못 바꾼다) 그 자리에서 이 업체 서류 올리기 → 서류함에 그 파일
      const n3 = llm.length
      const urlBefore = page.url()
      await page.getByTestId('ai-assist-file-input').setInputFiles({ name: '납세증명서_도우미.txt', mimeType: 'text/plain', buffer: Buffer.from('납세증명서\n상호: 한솔테크(주)\n유효기간: 2026-12-31', 'utf8') })
      await page.waitForFunction(() => /납세증명서_도우미/.test(document.querySelector('[data-testid="ai-assist-files"]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {})
      await page.getByTestId('ai-assist-ask').fill('서류함에 넣어줘')
      await page.getByTestId('ai-assist-ask-send').click()
      const inVault = () => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((r) => r.id === 'cli_hansol')?.documents ?? {}).includes('납세증명서_도우미.txt'))
      for (let i = 0; i < 120 && !(await inVault()); i++) await page.waitForTimeout(250)
      await page.waitForTimeout(400)
      check('G D-893 업체 화면 AI 도우미: 파일 + "서류함에 넣어줘" → AI 부름 0 · 이 업체 화면 그대로(올린 뒤 맞춤 추천 탭으로 — 서류 올리기의 원래 동작) · 이 업체 서류함에 그 파일 · 붙인 칩은 비워짐', llm.length === n3 && (await inVault()) && page.url().includes('/ops/clients/cli_hansol') && urlBefore.includes('/ops/clients/cli_hansol') && (await page.getByTestId('ai-assist-files').count()) === 0, { calls: llm.length - n3, inVault: await inVault(), url: page.url(), chips: await page.getByTestId('ai-assist-files').count() })
      await shot(page, 'G-ask-vault')
      // (D-899 는 이 묶음 맨 끝에 — [바로 하기] 가 화면을 옮긴다)
      await page.goto(BASE + '/ops/clients/cli_hansol', { waitUntil: 'networkidle' })
      await page.waitForTimeout(600)
      await openTools(page)
      if ((await page.getByTestId('ai-assist-ask').count()) === 0) await page.getByTestId('ai-assist-open').first().click()
      await page.getByTestId('ai-assist-ask').waitFor({ timeout: 8000 }).catch(() => {})
      // D-899 직접 물어본 답에 '시킬 말' 이 오면 — 규칙이 받을 수 있는 말만 답 아래 [바로 하기] · 항목 목록에는 안 섞임 · 못 읽는 말은 버림
      const d3n = llm.length
      await page.getByTestId('ai-assist-ask').fill('시킬말엉뚱 개업 축하로는 뭐가 무난할까')
      await page.getByTestId('ai-assist-ask-send').click()
      for (let i = 0; i < 40 && llm.length === d3n; i++) await page.waitForTimeout(250)
      await page.waitForFunction(() => (document.querySelector('[data-testid="ai-assist-headline"]')?.textContent ?? '').includes('화환이나 난'), null, { timeout: 10000 }).catch(() => {})
      const noneBtn = await page.getByTestId('ai-assist-do').count()
      const d4n = llm.length
      await page.getByTestId('ai-assist-ask').fill('시킬말쓰기 아까 말한 그거 알아서 좀 해놔')
      await page.getByTestId('ai-assist-ask-send').click()
      for (let i = 0; i < 40 && llm.length === d4n; i++) await page.waitForTimeout(250)
      await page.getByTestId('ai-assist-do').first().waitFor({ timeout: 10000 }).catch(() => {})
      const doTxt = await page.getByTestId('ai-assist-do').last().innerText().catch(() => '')
      const itemsTxt = (await page.getByTestId('ai-assist-result').last().innerText().catch(() => '')) ?? ''
      check("G D-899 직접 물어본 답의 '시킬 말' → 규칙이 받는 말만 [바로 하기 — 내일 3시 한솔테크 미팅 일정에 넣어 줘] · 항목 목록에는 '근거 한 줄' 만 · 못 읽는 말(화환 주문)은 단추 0 · 지시문에 [시킬 수 있는 말]", noneBtn === 0 && doTxt.includes('바로 하기') && doTxt.includes('내일 3시 한솔테크 미팅 일정에 넣어 줘') && itemsTxt.includes('근거 한 줄') && (itemsTxt.match(/내일 3시 한솔테크 미팅 일정에 넣어 줘/g) ?? []).length === 1 && (llm.at(-1)?.sys ?? '').includes('[시킬 수 있는 말]'), { noneBtn, doTxt, items: itemsTxt.slice(0, 200) })
      await shot(page, 'G-ask-do')
      const d5n = llm.length
      await page.getByTestId('ai-assist-do').last().click()
      await page.waitForURL(/\/assistant/, { timeout: 10000 }).catch(() => {})
      await page.waitForTimeout(800)
      check('G D-899 [바로 하기] → 그 말이 명령 길잡이로 넘어감(AI 비서 · 넣을 할 일 판 · AI 부름 0)', /\/assistant/.test(page.url()) && llm.length === d5n && ((await page.locator('body').innerText()) ?? '').includes('한솔테크 미팅'), { url: page.url(), calls: llm.length - d5n })
    }
  }
  await page.keyboard.press('Escape')
}

/* ---------------- H D-289 AI 단추 두 번 ---------------- */
{
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const n0 = llm.length
  await openTools(page)
  await page.getByTestId('ai-assist-chip').first().click()
  await page.getByTestId('ai-assist-panel').waitFor()
  await page.waitForTimeout(1200)
  const confirm = page.getByTestId('ai-assist-confirm')
  check('H1 띠 단추 한 번 → 판이 열리고 고른 단추 확인 줄만(AI 호출 0) · [이대로 질문하기]', llm.length === n0 && (await confirm.isVisible()) && (await page.getByTestId('ai-assist-result').count()) === 0 && (await page.getByTestId('ai-assist-confirm-go').innerText()).includes('이대로 질문하기'), { calls: llm.length - n0 })
  await page.getByTestId('ai-assist-confirm-cancel').click()
  await page.getByTestId('ai-assist-preset').nth(1).click()
  await page.waitForTimeout(800)
  check('H2 [취소] → 확인 줄 사라짐 · 판 단추 한 번 → 다시 확인 줄만(AI 호출 0) · 고른 단추 표시', llm.length === n0 && (await confirm.count()) === 1 && (await page.getByTestId('ai-assist-preset').nth(1).getAttribute('aria-pressed')) === 'true', { calls: llm.length - n0 })
  await page.getByTestId('ai-assist-confirm-go').click()
  await page.getByTestId('ai-assist-result').waitFor({ timeout: 10000 })
  check('H3 [이대로 질문하기] → 그때 1번 부름 · 확인 줄 닫힘', llm.length === n0 + 1 && (await confirm.count()) === 0, { calls: llm.length - n0 })
  await page.getByTestId('ai-assist-rerun').click()
  await page.waitForTimeout(800)
  const reLabel = await confirm.innerText().catch(() => '')
  check("H4 [다시 만들기] 한 번 → '— 다시 만들기' 확인 줄만(AI 호출 그대로)", llm.length === n0 + 1 && reLabel.includes('다시 만들기'), reLabel)
  await page.getByTestId('ai-assist-confirm-go').click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="ai-assist-running"]').length === 0, null, { timeout: 10000 }).catch(() => {})
  await page.waitForTimeout(600)
  check('H5 [이대로 질문하기] → 다시 만들기 1번', llm.length === n0 + 2, { calls: llm.length - n0 })
  await page.keyboard.press('Escape')
  // 다른 화면 — 특허 · 벤처 대화창 [AI로 더 자세히](공통 두 번 누르기 부품)
  await page.goto(BASE + '/patent-venture?client=cli_hansol', { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  // D-628 대화창은 오른쪽 판 — [대화] 로 연다
  await openChat(page)
  await page.getByTestId('chat-starter').first().click().catch(() => {})
  await page.waitForTimeout(800)
  const more = page.getByTestId('chat-ai-more').first()
  if (await more.count()) {
    const n1 = llm.length
    await more.click()
    await page.waitForTimeout(900)
    const armedText = await more.innerText()
    check("H6 대화창 [AI로 더 자세히] 한 번 → '이대로 질문하기' 로 바뀌기만(AI 호출 0)", llm.length === n1 && armedText.includes('이대로 질문하기') && (await more.getAttribute('data-armed')) === 'true', { calls: llm.length - n1, armedText })
    await more.click()
    await page.waitForFunction(() => !document.querySelector('[data-testid="chat-ai-more"][data-armed="true"]'), null, { timeout: 5000 }).catch(() => {})
    await page.waitForTimeout(2500)
    check('H7 한 번 더 누르면 그때 부름', llm.length === n1 + 1, { calls: llm.length - n1 })
  } else check('H6 대화창 [AI로 더 자세히] 단추', false, '없음')
}

/* ---------------- D 블로그 · 플레이스 홍보 글 ---------------- */
// MK-SIMPLE(D-553) 긴 이름 · 설명은 마케팅 첫 화면 큰 목록에 — 홍보 글 화면 안 얇은 목차는 짧은 이름(블로그 · 플레이스) · 켜짐
await page.goto(BASE + '/marketing', { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
const tab = await page.getByTestId('mk-tab-content').innerText()
const tabGuide = await page.getByTestId('mk-tab-content').getAttribute('data-guide')
await page.goto(BASE + '/tools/content', { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
const slimTab = page.getByTestId('mk-tab-content')
// D-627 글자 수 한도 — 첫 화면 칸도 짧은 이름 하나(긴 이름 · 설명은 마우스를 올리면 뜨는 안내 카드 mk-content) · 홍보 글 화면 안은 [다른 화면] 안 같은 이름 · 켜짐
const slimText = (await slimTab.textContent()) ?? ''
check("D1 목차 이름 '블로그 · 플레이스'(첫 화면 · 설명은 안내 카드) · 홍보 글 화면 안도 '블로그 · 플레이스' · 켜짐", tab.includes('블로그 · 플레이스') && !tab.includes('(키워드') && tabGuide === 'mk-content' && slimText.includes('블로그 · 플레이스') && (await slimTab.getAttribute('aria-current')) === 'page', { tab, slimText, tabGuide })
await page.getByTestId('trial-start-open').click() // D-627 '고객 관리에 없는 곳으로 만들기' 는 접힌 한 줄
await page.getByTestId('trial-mirae').click()
await page.waitForURL(/trial=trial_miraeailab/, { timeout: 8000 })
await page.waitForTimeout(800)
check("D2 '미래AI랩으로 만들기' → 늘 같은 자리(trial_miraeailab)", page.url().includes('trial=trial_miraeailab'))
await openTools(page)
await page.getByTestId('ai-assist-chip').filter({ hasText: '블로그 글 한 번에' }).click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
await page.getByTestId('ai-assist-result').waitFor({ timeout: 10000 })
await expandAll(page)
await page.getByTestId('ai-assist-body').first().waitFor({ timeout: 10000 })
await shot(page, 'D-blog-answer')
const blogCall = llm.at(-1)
check('D3 블로그 글 한 번에 — 규칙집(요청문 · 제목 각도 17 · 쓰지 말 말)이 같이 감 · 미래AI랩 소개', blogCall.user.includes('[규칙집]') && blogCall.user.includes('제목 각도 17개') && blogCall.user.includes('쓰지 말 말') && blogCall.user.includes('미래AI랩:'), blogCall.user.slice(-800))
await page.getByTestId('ai-assist-save').first().click()
await page.waitForTimeout(800)
check('D4 [보관함에 저장] → 저장됨', /저장됨/.test(await page.getByTestId('ai-assist-save').first().innerText()))
await page.keyboard.press('Escape')
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const body = await page.locator('main').innerText()
check('D5 새로고침 뒤 보관함에 그 글이 쌓여 있음(미래AI랩 자리)', body.includes('정책자금, 신청 전에 이것부터 확인하세요'), body.slice(0, 300))
await page.goto(BASE + '/tools/content', { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await page.getByTestId('trial-start-open').click() // D-627 접힌 한 줄
await page.getByTestId('trial-mirae').click()
await page.waitForTimeout(800)
check("D6 다시 '미래AI랩으로 만들기' → 새로 만들지 않고 같은 자리(글 그대로)", (await page.locator('main').innerText()).includes('정책자금, 신청 전에 이것부터 확인하세요'))

/* ---------------- F D-241 답 → 다음 단계 ---------------- */
// F1~F4 오늘: 번호 단추 이름 · [할 일로 넣기]
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await openTools(page)
await page.getByTestId('ai-assist-chip').filter({ hasText: '오늘 제일 중요한 것 3개만' }).click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
await page.getByTestId('ai-assist-result').waitFor({ timeout: 10000 })
await expandAll(page)
const refText = await page.getByTestId('ai-assist-ref').first().innerText()
check("F1 번호 단추는 무엇이 열리는지 — c1 → '업체 열기'(예전 '열어 보기')", refText.includes('업체 열기') && !refText.includes('열어 보기'), refText)
const item1 = page.getByTestId('ai-assist-item').first()
check('F2 일하는 화면 답 한 줄마다 [할 일로 넣기] · 바로 할 일에도 [할 일로]', (await page.locator('[data-testid="ai-assist-item"] [data-action="todo"]').count()) === 2 && (await page.locator('[data-testid="ai-assist-next"] [data-action="todo-next"]').count()) === 1)
await item1.locator('[data-action="todo"]').click()
await item1.getByTestId('ai-assist-action-go').waitFor({ timeout: 8000 })
const todo = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((x) => String(x.content).startsWith('서류 받기')))
check('F3 [할 일로 넣기] → 업무 일기 할 일(답의 업체 c1 에 붙음 · 기한 오늘 · 제목 + 설명 첫 문장)', !!todo && todo.entryType === 'follow_up' && !!todo.clientId && todo.dueDate === todo.entryDate && todo.content === '서류 받기 — 내일까지 받아야 신청할 수 있어요', todo)
check("F4 한 번 누르면 '할 일에 넣음'(다시 안 눌림) · 옆에 [오늘 할 일에서 보기]", (await item1.locator('[data-action="todo"]').isDisabled()) && /할 일에 넣음/.test(await item1.locator('[data-action="todo"]').innerText()) && /오늘 할 일에서 보기/.test(await item1.getByTestId('ai-assist-action-go').innerText()))
await shot(page, 'F-today-todo')
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
check('F5 판을 닫으면 오늘 목록에 그 할 일이 바로 있음(새로고침 없이)', (await page.locator('main').innerText()).includes('서류 받기 — 내일까지 받아야'))

// F6~ 마케팅: TOP5 기획 → 담기 · 대본
await openRadar(page)
await openTools(page)
await page.getByTestId('ai-assist-chip').filter({ hasText: '이번 주 기획' }).click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
await page.waitForFunction(() => document.querySelector('[data-testid="ai-assist-result"]')?.getAttribute('data-assist') === 'radar.top5', null, { timeout: 10000 })
const plan5 = llm.at(-1)
// D-633 성공 공식 먼저 · 채널 설계 기준은 업 이해용 · 꼭 지킬 것(상투어 금지 포함) · 숫자 할당 규칙 없음
check('F6 TOP5 기획 지시문 — [성공 공식 먼저](채널 설계 기준 = 업 이해용) · [성공 공식 요약] · [꼭 지킬 것](상투어 금지) · 운영 원칙 · 완성도 규칙 블록 없음', plan5.sys.includes('[성공 공식 먼저') && plan5.sys.includes('[성공 공식 요약 — 유튜브') && plan5.sys.includes('채널 설계 기준') && plan5.sys.includes('꿀팁') && plan5.sys.includes('[꼭 지킬 것') && !plan5.sys.includes('[완성도 규칙') && !plan5.sys.includes('[대표 운영 원칙') && !plan5.sys.includes('N분 컷'), plan5.sys.slice(0, 300))
check('F7 보낸 자료 맨 앞 — 채널 설계 기준(김팀장의 경영노트) · 내 채널 최근 영상 · 후보 번호 o1 · 찍기 키트', plan5.user.includes('[자료 · 채널 설계 기준') && plan5.user.includes('김팀장의 경영노트') && plan5.user.includes('[자료 · 내 채널 최근 영상') && /o1/.test(plan5.user) && plan5.user.includes('첫문장_규칙'), plan5.user.slice(0, 600))
check("F8 마케팅 답에는 판만 닫던 '열어 보기' 가 없음 · 할 일 단추 대신 [내 콘텐츠에 담기] · [이 기획으로 대본 끝까지] 가 줄마다", (await page.getByTestId('ai-assist-ref').count()) === 0 && (await page.locator('[data-testid="ai-assist-item"] [data-action="take"]').count()) === 3 && (await page.locator('[data-testid="ai-assist-item"] [data-action="script"]').count()) === 3 && (await page.locator('[data-testid="ai-assist-item"] [data-action="todo"]').count()) === 0)
await expandAll(page)
await shot(page, 'F-radar-top5-actions')
const take1 = page.getByTestId('ai-assist-item').first()
await take1.locator('[data-action="take"]').click()
await take1.getByTestId('ai-assist-action-go').waitFor({ timeout: 8000 })
check("F9 [내 콘텐츠에 담기] → '내 콘텐츠에 담음' · [내 콘텐츠에서 보기]", /내 콘텐츠에 담음/.test(await take1.locator('[data-action="take"]').innerText()) && /내 콘텐츠에서 보기/.test(await take1.getByTestId('ai-assist-action-go').innerText()))
await take1.getByTestId('ai-assist-action-go').click()
await page.waitForTimeout(1200)
const focusRow = page.locator('[data-testid="radar-idea"][data-focus="1"]')
const focusText = (await focusRow.count()) ? await focusRow.innerText() : ''
const memoVal = (await focusRow.count()) ? await focusRow.getByTestId('radar-idea-memo').inputValue() : ''
check('F10 내 콘텐츠로 와서 그 줄이 펼쳐져 있음 — 제목 후보 맨 앞에 AI 제목 · 메모에 [AI 기획] 구성 · 제작 예정', page.url().includes('view=make') && page.url().includes('idea=') && (await focusRow.count()) === 1 && focusText.includes('정책자금 거절된 회사의 공통점 3가지') && memoVal.includes('[AI 기획') && memoVal.includes('- 1:00 실제 상담 사례') && (await focusRow.getAttribute('data-status')) !== 'idea', { url: page.url(), memoVal })
await shot(page, 'F-make-focus')

// 대본 끝까지 → 더 잘 쓰는 모델로 다시 → 저장
await openRadar(page)
await openTools(page)
await page.getByTestId('ai-assist-chip').filter({ hasText: '이번 주 기획' }).click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
await page.waitForFunction(() => document.querySelector('[data-testid="ai-assist-result"]')?.getAttribute('data-assist') === 'radar.top5', null, { timeout: 10000 })
await expandAll(page)
await page.getByTestId('ai-assist-item').nth(1).locator('[data-action="script"]').click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 이어 쓰기 · 다시도 [이대로 질문하기]
await page.waitForFunction(() => document.querySelector('[data-testid="ai-assist-result"]')?.getAttribute('data-assist') === 'radar.script', null, { timeout: 10000 })
const scr = llm.at(-1)
check('F11 [이 기획으로 대본 끝까지] → 같은 판에서 대본 단추 · 고른 기획이 자료 맨 앞(제목 · 구성 · 후보 찍기 키트)', scr.sys.includes('(radar.script') && scr.user.indexOf('[자료 · 고른 기획') >= 0 && scr.user.indexOf('[자료 · 고른 기획') < scr.user.indexOf('[자료 · 채널 설계 기준') && scr.user.includes('고용지원금 놓치는 회사 — 이 날짜 하나') && scr.user.includes('구성_규칙'), scr.user.slice(0, 500))
check('F12 대본 답 — 구간별 대사(0:00 오프닝 · 1:00 사례) · 제목 후보 · 판 제목에 고른 기획', (await page.getByTestId('ai-assist-body').count()) >= 2 && (await page.getByTestId('ai-assist-result').innerText()).includes('대본 끝까지 쓰기 · 고용지원금 놓치는 회사'))
await shot(page, 'F-script-answer')
const better = page.getByTestId('ai-assist-better')
// D-629 자동 — 대본 쓰기(쓰기 단추)는 처음부터 좋은 모델(Gemini 3.8 Flash)로 쓴다 → [더 잘 쓰는 모델로 다시] 는 그 한 단계 위(Gemini 4 Argon)
check('F13a 자동 · 대본 끝까지 쓰기(쓰기 단추)는 좋은 모델 Gemini 3.8 Flash 로 씀', scr.url.includes('/models/gemini-3.8-flash:generateContent'), scr.url)
check('F13 [더 잘 쓰는 모델로 다시] — 지금(Gemini 3.8 Flash) 한 단계 위 Gemini 4 Argon', (await better.count()) === 1 && (await better.getAttribute('data-model')) === 'gemini-4-argon', await better.count())
const nBefore = llm.length
await better.click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 이어 쓰기 · 다시도 [이대로 질문하기]
await page.waitForFunction((n) => Number(document.querySelector('[data-testid="ai-assist-history-open"]')?.getAttribute('data-count') ?? 0) >= n, 4, { timeout: 10000 })
await page.waitForTimeout(400)
const re = llm.at(-1)
check('F14 다시 만든 대본은 그 한 단계 위 모델로(이번 한 번만) · 같은 고른 기획 그대로 · 고른 모델 설정은 안 바뀜(자동 그대로)', llm.length === nBefore + 1 && re.url.includes('/models/gemini-4-argon:generateContent') && re.user.includes('[자료 · 고른 기획') && (await page.getByTestId('ai-assist-model-label').innerText()).includes('자동') && (await page.getByTestId('ai-assist-model-label').getAttribute('data-mode')) === 'auto', re.url)
await page.getByTestId('ai-assist-result-actions').locator('[data-action="save-script"]').click()
await page.getByTestId('ai-assist-result-actions').getByTestId('ai-assist-action-go').waitFor({ timeout: 8000 })
await page.getByTestId('ai-assist-result-actions').getByTestId('ai-assist-action-go').click()
await page.waitForTimeout(1200)
const sRow = page.locator('[data-testid="radar-idea"][data-focus="1"]')
const sText = (await sRow.count()) ? await sRow.getByTestId('make-script').innerText() : ''
check("F15 [이 대본을 내 콘텐츠에 저장] → 그 기획 줄 · 단계 '대본 준비' · 대본 칸에 대사 · 체크 '대본 · 첫 문장'", (await sRow.count()) === 1 && (await sRow.getAttribute('data-status')) === 'script' && sText.includes('고용지원금은 신청 기한 하나 때문에') && (await sRow.locator('[data-testid="make-check"][data-id="script"]').getAttribute('data-on')) === '1', sText.slice(0, 200))
await shot(page, 'F-make-script')

// 채널 설계 기준 고치기 → 다음 기획에
await openRadar(page)
const brief = page.getByTestId('radar-brief')
if ((await brief.getAttribute('data-open')) !== '1') await brief.getByTestId('fold-toggle').click()
// D-633 AI 는 '내가 하는 일' 칸만 읽는다 — 다루는 것(AI 칸)은 다음 기획 자료에, 말투(규칙 초안 칸)는 안 감
await brief.locator('textarea[data-brief="covers"]').fill('가업승계 · 정책자금 이야기(코인 · 주식 종목 추천 · 연예 이야기는 다루지 않는다)')
await brief.locator('textarea[data-brief="tone"]').fill('말투 시험 문장 — 이 칸은 AI 에 안 간다')
await page.getByTestId('radar-brief-save').click()
await page.waitForTimeout(800)
await brief.scrollIntoViewIfNeeded()
await shot(page, 'F-brief')
await openTools(page)
await page.getByTestId('ai-assist-chip').filter({ hasText: '이번 주 기획' }).click()
await page.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
await page.getByTestId('ai-assist-result').waitFor({ timeout: 10000 })
check('F16 채널 설계 기준을 고치면 다음 기획 자료에 그대로(새로고침 없이)', llm.at(-1).user.includes('코인 · 주식 종목 추천 · 연예 이야기는 다루지 않는다'))
check("F16b D-633 AI 에는 '내가 하는 일' 칸만 — 말투 칸은 안 감 · 설계 기준 이름 '이해용' · 지시문 [성공 공식 먼저]", !llm.at(-1).user.includes('말투 시험 문장') && llm.at(-1).user.includes('채널 설계 기준(이 사람의 업') && !llm.at(-1).user.includes('반드시 따름') && llm.at(-1).sys.includes('[성공 공식 먼저') && (await brief.locator('[data-brief-group="ai"] textarea').count()) === 7)
await page.keyboard.press('Escape')
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(800)
// D-295 채널 설계 기준은 열 때마다 접힌 채(가끔 고치는 칸) — 펼쳐서 본다
if ((await page.getByTestId('radar-brief').getAttribute('data-open')) !== '1') await page.getByTestId('radar-brief').getByTestId('fold-toggle').click()
check("F17 새로고침해도 고친 기준 그대로 · '직접 고친 기준'", (await page.getByTestId('radar-brief').locator('textarea[data-brief="covers"]').inputValue()).includes('코인') || (await page.getByTestId('radar-brief').innerText()).includes('직접 고친 기준'))

/* ---------------- E 휴대폰 ---------------- */
for (const w of [360, 390]) {
  const m = await browser.newContext({ viewport: { width: w, height: 800 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', isMobile: true, hasTouch: true })
  const mp = await m.newPage()
  mp.on('pageerror', (e) => errors.push(String(e)))
  await wire(mp)
  await mp.goto(BASE + '/', { waitUntil: 'networkidle' })
  await mp.evaluate(seedScript())
  for (const p of ['/', '/money', '/ops/clients', '/ops/agents']) {
    await mp.goto(BASE + p, { waitUntil: 'networkidle' })
    await mp.waitForTimeout(500)
    const over = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    // U3(D-543) 고객 관리는 띠 대신 머리 [AI 도우미] 단추
    const entry = p === '/ops/clients' ? (await mp.getByTestId('ai-assist-open').count()) === 1 : (await mp.getByTestId('ai-assist-bar').count()) === 1
    check(`E ${w} ${p}: ${p === '/ops/clients' ? '머리 [AI 도우미] 단추' : '띠'} 있음 · 넘침 0`, entry && over <= 0, over)
  }
  await mp.goto(BASE + '/', { waitUntil: 'networkidle' })
  await mp.waitForTimeout(400)
  await openTools(mp)
  await mp.getByTestId('ai-assist-chip').first().click()
  await mp.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
  await mp.getByTestId('ai-assist-result').waitFor({ timeout: 10000 })
  await mp.waitForTimeout(800)
  const wide = await mp.evaluate(() => [...document.querySelectorAll('[data-testid="ai-assist-panel"] *')].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).length)
  check(`E ${w} 판 열고 답까지 — 화면 밖으로 나간 칸 0`, wide === 0, wide)
  // D-628 휴대폰은 예전처럼 아래에서 올라오는 판(오른쪽 판 없음)
  const sheet = await mp.evaluate(() => ({ modal: document.querySelector('[data-testid="ai-assist-panel"]')?.getAttribute('aria-modal'), dock: document.querySelectorAll('[data-testid="side-dock"]').length }))
  check(`E ${w} D-628 휴대폰 AI 도우미는 아래에서 올라오는 판 그대로(오른쪽 판 없음)`, sheet.modal === 'true' && sheet.dock === 0, sheet)
  if (w === 390) await shot(mp, 'E-390-panel')
  // D-629 휴대폰은 판 안 '쓰는 모델' 줄에서 고른다 — 자동 줄 · [가장 싼 모델] · [좋은 모델] 을 펼쳐도 폭 안에 · 손가락으로 누를 높이
  await mp.getByTestId('ai-assist-model-toggle').click()
  await mp.getByTestId('ai-model-auto').waitFor({ timeout: 5000 })
  await mp.getByTestId('ai-model-auto').scrollIntoViewIfNeeded()
  const wideM = await mp.evaluate(() => [...document.querySelectorAll('[data-testid="ai-assist-panel"] *')].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).length)
  const quickH = await mp.getByTestId('ai-model-quick').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)))
  check(`E ${w} 모델 고르기 펼침(자동 · 가장 싼 모델 · 좋은 모델) — 화면 밖으로 나간 칸 0 · 단추 높이 40px 이상`, wideM === 0 && quickH.length === 2 && quickH.every((h) => h >= 40) && /자동/.test(await mp.getByTestId('ai-assist-model-label').innerText()), { wideM, quickH })
  if (w === 390) await shot(mp, 'E-390-model')
  await mp.getByTestId('ai-assist-model-toggle').click()
  // D-241 마케팅 답(줄마다 담기 · 대본 단추)도 휴대폰 폭 안에
  await mp.keyboard.press('Escape')
  await openRadar(mp)
  await openTools(mp)
  await mp.getByTestId('ai-assist-chip').first().click()
  await mp.getByTestId('ai-assist-confirm-go').click() // D-289 고른 뒤 [이대로 질문하기]
  await mp.getByTestId('ai-assist-result').waitFor({ timeout: 10000 })
  await mp.waitForTimeout(800)
  const wideR = await mp.evaluate(() => [...document.querySelectorAll('[data-testid="ai-assist-panel"] *')].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).length)
  check(`E ${w} 마케팅 답 + 다음 단계 단추 — 화면 밖으로 나간 칸 0`, wideR === 0, wideR)
  if (w === 390) await shot(mp, 'E-390-radar')
  await m.close()
}
check('E JS 오류 0', errors.length === 0, errors.join(' | '))

await browser.close()
console.log(`\nqa:assist: ${pass} passed, ${fail} failed`)
process.exit(fail > 0 ? 1 : 0)
