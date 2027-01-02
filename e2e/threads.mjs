/**
 * D-273 마케팅 · 브랜딩 › 스레드 — 실측 공식 글쓰기 · 규칙 검사 · 기록표 · 틀 23가지 · 하루 10분.
 * 브라우저 → /api/ai-assist 는 진짜 서버 함수(api/ai-assist.js)를 이 프로세스에서 부른다(qa:mkpack 과 같은 방식). 밖으로 나가는 것만 가짜.
 *
 *   N  목차 — 마케팅 목차에 [스레드] · 이 화면에서 켜짐 · 안쪽 칸 4개 · 다른 마케팅 칸으로 이동
 *   W  반응 → 맞는 틀(답글 = P 먼저) → 틀 뼈대 · 예시 글로 시작 → 글자 수 · 규칙 검사 고칠 것 0 · 태그 자동
 *      링크 · 상담 안내 · 500자 넘김 → 고칠 것 · 빈 틀로 시작 → [대괄호] 알림
 *   A  [AI로 글 3개 쓰기] → threads.write(스레드 규칙 · 스레드 공식 · 사실 목록 · 고른 틀 · 참고 글 줄) → 글 3개 · [이 글로 고치기] → 확인할 것 · 본인 댓글
 *   S  저장 → 쓰다 둔 글 · [올렸어요] → 기록표 · 숫자 적기 → 점수 · 틀별 평균 · 새로고침해도 남음 · V 같은 달 두 번 → 고칠 것 · 지우기는 한 번 더 묻기
 *   K  쓰던 글은 새로고침해도 남음(참고 글은 안 남음)
 *   L  틀 23가지 — 반응으로 거르기 · [이 틀로 쓰기] → 쓰기 칸에 그 틀
 *   R  하루 10분 — 체크가 오늘 동안 남음 · 태그 검색은 새 창 주소 · 전문가 답글 틀
 *   M  360 · 390 · 430 · 큰 글자 — 네 칸 모두 가로 넘침 0 · 안쪽 칸 44px · JS 오류 0
 */
import { chromium } from 'playwright'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import { seedScript } from './seed.mjs'
import { visibleText } from './support/mkOpen.mjs'
import { openTools } from './pageTools.mjs'

const fromRoot = (p) => import(pathToFileURL(path.resolve(p)).href)
const { default: handler, __resetAiAssistState } = await fromRoot('api/ai-assist.js')

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.env.THREADS_SHOTS ?? ''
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
const shot = async (page, name, full = true) => {
  if (!SHOTS) return
  fs.mkdirSync(SHOTS, { recursive: true })
  await page.waitForTimeout(300)
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: full })
}

const OWNER = 'Bearer owner-e2e-token-aaaaaaaaaaaa'
for (const k of Object.keys(process.env)) if (/^(AI_|OPENAI_|SUPABASE_|GEMINI_|GOOGLE_API|ANTHROPIC_API|CLAUDE_API)/.test(k)) delete process.env[k]
Object.assign(process.env, { SUPABASE_URL: 'https://qa.supabase.test', SUPABASE_ANON_KEY: 'qa-anon', GEMINI_API_KEY: 'gem-e2e-SECRET-1', ANTHROPIC_API_KEY: 'ant-e2e-SECRET-2', AI_ASSIST_RATE_PER_MIN: '100', AI_ASSIST_RATE_PER_HOUR: '500' })
__resetAiAssistState()

const llm = []
const ANSWER = {
  headline: '창업 3년 안 벤처확인 세금',
  items: [
    { title: '창업 3년 안 된 대표님,', tag: 'B', body: '창업 3년 안 된 대표님,\n세금 더 내고 계실 수 있어요.\n\n벤처기업확인을 창업 3년 안에 받으면\n요건 충족 시 법인세·소득세 5년간 50% 감면.\n\n(결과는 확인기관이 정하고, 회사마다 달라요)\n\n창업 몇 년 차예요? 1년 / 2년 / 3년', when: '고르기 쉬운 질문', detail: '3분 진단은 프로필 링크에서', outline: ['[한 해 이익 1억 계산 다시 확인]', '고지 괄호 확인'] },
    { title: '컨설턴트인 내 밥줄인데, 그냥 풀게.', tag: 'U', body: '컨설턴트인 내 밥줄인데, 그냥 풀게.\n\n1. 업종 제한\n2. 유형\n3. 기술 근거\n\n저장해 두고 1번부터 체크해 봐.', when: '그냥 끝', detail: '', outline: [] },
    { title: '벤처기업확인 준비가 막막한 대표님.', tag: 'P', body: '벤처기업확인 준비가 막막한 대표님.\n\n필요한 대표님은 댓글에 "점검표" 남겨 줘.\nDM으로 보내 줄게.\n\n(결과는 확인기관이 정하고, 회사마다 달라)', when: '자료 나눔', detail: '', outline: [] },
  ],
  next: ['주제 태그: 벤처기업확인', '오전에 올리기'],
}
// D-561 차례대로 다른 답(비어 있으면 ANSWER) — 낮은 점수 답 → 자동 다듬기 답
const QUEUE = []
const LOW = {
  headline: '벤처확인',
  items: [
    { title: '오늘은 벤처기업확인에 대해 알아보겠습니다.', tag: 'U', body: '오늘은 벤처기업확인에 대해 알아보겠습니다.\n결론적으로 다양한 방법이 있습니다.\n여러분 [실제 사례]\n[숫자]\n[확인 기관]', when: '그냥 끝', detail: '', outline: [] },
    { title: '창업 3년 안 대표님, 알아보겠습니다.', tag: 'B', body: '창업 3년 안 대표님, 알아보겠습니다.\n\n벤처기업확인을 받으면\n요건 충족 시 5년간 50% 감면.\n\n[실제 사례]\n[확인 기관]', when: '질문', detail: '3분 진단은 프로필 링크에서', outline: [] },
  ],
  next: ['주제 태그: 벤처기업확인'],
}
const WORSE = { ...LOW, items: [LOW.items[0]] }
const nextAnswer = () => (QUEUE.length ? QUEUE.shift() : ANSWER)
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
    llm.push({ sys, user, provider: 'gemini', model: /models\/([^:]+):/.exec(url)?.[1] ?? '' })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(nextAnswer()) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 2100, candidatesTokenCount: 320 } }), { status: 200 })
  }
  if (url.includes('api.anthropic.com/v1/messages')) {
    const body = JSON.parse(String(init.body ?? '{}'))
    const sys = String(body.system ?? '')
    llm.push({ sys, user: String(body.messages?.[0]?.content ?? ''), provider: 'anthropic', model: body.model })
    return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(nextAnswer()) }], usage: { input_tokens: 1500, output_tokens: 200 }, stop_reason: 'end_turn', model: body.model }), { status: 200 })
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
const overflowX = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const lintKeys = (p, level) => p.locator(`[data-testid="thr-lint"] li${level ? `[data-level="${level}"]` : ''}`).evaluateAll((xs) => xs.map((x) => x.getAttribute('data-key')))
const open = async (p, q = '') => {
  await p.goto(`${BASE}/marketing/threads${q}`, { waitUntil: 'networkidle' })
  await p.getByTestId('thr-page').waitFor({ timeout: 15000 })
  // MUX-2 반응 · 틀 · 태그 고르기는 '형식 직접 고르기' 안(접힘) — 이 시험은 그 안을 보므로 펼친다(펼친 상태는 기억됨)
  const fold = p.getByTestId('thr-choose')
  if ((await fold.count()) && (await fold.getAttribute('data-open')) === '0') await fold.getByTestId('fold-toggle').click()
}

// D-602 '내 맞춤' 은 화면을 열 때마다 접힌 채(기억 안 함) — 탭을 바꾸거나 새로 고친 뒤 그 안을 보면 다시 펼친다
const openChoose = async (p) => {
  const f = p.getByTestId('thr-choose')
  await f.waitFor({ timeout: 8000 }).catch(() => {})
  if ((await f.count()) && (await f.getAttribute('data-open')) === '0') await f.getByTestId('fold-toggle').click()
}
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('dialog', (d) => void d.accept())
await wire(page)
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.evaluate(seedScript())
await page.evaluate(() => {
  localStorage.removeItem('mirae.threads.draft.v1')
  localStorage.removeItem('mirae.threads.routine.v1')
})

/* ---------------- N 목차 ---------------- */
await open(page)
const mkThreads = page.getByTestId('mk-tab-threads')
check('N1 마케팅 목차에 [스레드] · 이 화면에서 켜짐(aria-current)', (await mkThreads.count()) === 1 && (await mkThreads.getAttribute('aria-current')) === 'page')
check('N2 안쪽 칸 4개(오늘 쓸 글 · 기록표 · 틀 23가지 · 하루 10분) · 처음은 쓰기', (await page.locator('[role="tab"][data-testid^="thr-tab-"]').count()) === 4 && (await page.getByTestId('thr-tab-write').getAttribute('aria-selected')) === 'true')
const crumbs = await page.locator('nav[aria-label*="경로"], [data-testid="breadcrumbs"]').first().innerText().catch(() => '')
check('N3 경로 줄 — 마케팅 · 브랜딩 › 스레드', !crumbs || /스레드/.test(crumbs), crumbs)
await shot(page, 'pc-write-empty', false)

/* ---------------- H D-298 마우스를 올리면 바로 설명 · 색 ---------------- */
// 대표 "기록표 · 틀 23가지 · 하루 10분 — 뭘 위한 칸인지 모르겠다 · 마우스를 올리자마자 어떤 작업을 하는 곳인지" · "T 닿아라 · 판 깔기 — 확 안 와닿는다"
const inView = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= document.documentElement.clientWidth && r.top >= 0 && r.bottom <= innerHeight })
await page.getByTestId('thr-tab-records').hover()
await page.waitForTimeout(150)
const tabTip = page.getByTestId('thr-tabtip')
check('H1 안쪽 칸 [기록표] 에 마우스 → 바로 "조회 · 좋아요 숫자를 적는 곳" · 화면 안', (await tabTip.count()) === 1 && /조회 · 좋아요/.test(await tabTip.innerText()) && (await inView(tabTip)))
for (const [k, re] of [['library', /글의 모양 23가지/], ['routine', /매일 10분/], ['write', /글을 써 주는 곳/]]) {
  await page.getByTestId(`thr-tab-${k}`).hover()
  await page.waitForTimeout(120)
  check(`H1 ${k} 칸에 마우스 → 무엇을 하는 곳인지`, re.test(await page.getByTestId('thr-tabtip').innerText().catch(() => '')))
}
await page.mouse.move(5, 700)
await page.waitForTimeout(120)
// D-630 '지금 칸' 한 줄은 설명만(칸 이름은 바로 위 고른 칸 '쓰기' 가 말한다 · 화면 읽기에는 '오늘 쓸 글 — ' 그대로) · 칸 줄은 PC 도 짧은 이름 네 개
const tabNames = (await page.locator('[role="tab"][data-testid^="thr-tab-"]').allInnerTexts()).map((t) => t.trim())
check('H2 마우스를 떼면 설명 닫힘 · 지금 칸 한 줄(휴대폰도 보임) "주제만 고르면 글을 써 줘요" · 고른 칸 = 쓰기 · 칸 줄 = 쓰기 · 기록표 · 글 틀 · 매일(D-630)', (await page.getByTestId('thr-tabtip').count()) === 0 && /^주제만 고르면 글을 써 줘요/.test(await visibleText(page.getByTestId('thr-about'))) && /오늘 쓸 글 — 주제만 고르면/.test(((await page.getByTestId('thr-about').textContent()) ?? '').replace(/\s+/g, ' ')) && (await page.locator('[data-testid="thr-tab-write"][aria-selected="true"]').innerText()).trim() === '쓰기' && tabNames.join('|') === '쓰기|기록표|글 틀|매일', { about: await visibleText(page.getByTestId('thr-about')), tabNames })
const tabColors = await page.locator('[role="tab"][data-testid^="thr-tab-"] svg').evaluateAll((xs) => xs.map((x) => getComputedStyle(x).color))
// D-370 대표 '박스 · 단추 색은 하나로' — 예전(D-298) 칸마다 다른 색 대신 같은 색, 고른 칸만 강조
check('H3 안쪽 칸 그림 색은 하나(고른 칸만 다를 수 있음) — D-370', new Set(tabColors).size <= 2, tabColors)
// D-627 '늘 그대로예요' 는 이름표 옆 ? 설명 안으로(글자 수 한도) — 이름표는 '우리 분야 주제' 한 마디
check('H4 "우리 분야 주제" · ? 설명에 "늘 그대로예요" — 매주 바뀌는지 바로 앎', /우리 분야 주제/.test(await page.getByTestId('thr-qs-ours-label').innerText()) && /늘 그대로예요/.test((await page.getByTestId('thr-qs-ours').getByTestId('hint-tip').first().textContent()) ?? ''))

/* ---------------- W 쓰기 ---------------- */
await page.getByTestId('thr-goal-follow').hover()
await page.waitForTimeout(150)
check('H5 원하는 반응 [팔로워 모으기] 에 마우스 → 쉬운 설명(팔로우)', /팔로우/.test(await page.getByTestId('hover-tip').innerText().catch(() => '')))
await page.getByTestId('thr-goal-reply').click()
await page.getByTestId('thr-tpl-T').hover()
await page.waitForTimeout(150)
const tplTip = page.getByTestId('thr-tpltip')
check('H6 틀 [T 닿아라] 에 마우스 → 무슨 뜻인지 + 예시(데려다줘) · 화면 안', /T 닿아라/.test(await tplTip.innerText().catch(() => '')) && /내 손님을 부르는 글/.test(await tplTip.innerText()) && /예시\n?[\s\S]*데려다줘/.test(await tplTip.innerText()) && (await inView(tplTip)))
await page.mouse.move(5, 700)
// 마우스를 뗀 뒤 테두리 색이 바뀌는 동안(전환 효과) 읽으면 중간색이 잡힌다 — 다 바뀐 뒤에 잰다
await page.waitForTimeout(400)
const goalBg = await page.locator('[data-testid^="thr-goal-"]').evaluateAll((xs) => xs.map((x) => getComputedStyle(x).borderColor))
check('H7 원하는 반응 4개 — 같은 테두리(고른 것만 강조) · 뜻 색은 작은 점에만 — D-370', new Set(goalBg).size <= 2, goalBg)
// D-299 대표 "틀 3개가 고정이라 별로 — 먼저 추천 · 23개가 조그맣게라도 다 나열 · 마우스를 올리면 정의 · 예시"
const minis = page.getByTestId('thr-all-tpls').locator('[data-testid^="thr-mini-"]')
const recMinis = await page.getByTestId('thr-all-tpls').locator('[data-rec="1"]').evaluateAll((xs) => xs.map((x) => x.dataset.testid))
check('T1 추천 틀(큰 단추) 아래 틀 전부 작은 단추 24개(A~X) · 추천 표시(★) = 위 추천 6개', (await minis.count()) === 24 && recMinis.length === 6 && /★ 추천/.test(await page.getByTestId('thr-picks-why').innerText()), recMinis)
await page.getByTestId('thr-mini-M').hover()
await page.waitForTimeout(150)
check('T2 작은 단추 [M] 에 마우스 → 쉽게 말하면 + 예시 · 화면 안', /이름을 붙여 주는 글/.test(await page.getByTestId('thr-tpltip').innerText().catch(() => '')) && /예시/.test(await page.getByTestId('thr-tpltip').innerText()) && (await inView(page.getByTestId('thr-tpltip'))))
await page.getByTestId('thr-mini-M').click()
await page.mouse.move(5, 700)
await page.waitForTimeout(150)
check('T3 추천에 없던 틀(M 개념 · 이름 붙이기)도 바로 고름 → 작은 단추 · 위 추천 단추 모두 골라짐 · 반응도 그 틀에 맞게(공유) · 아래 상자에 쉽게 말하면', (await page.getByTestId('thr-mini-M').getAttribute('aria-pressed')) === 'true' && (await page.getByTestId('thr-tpl-M').getAttribute('aria-pressed')) === 'true' && (await page.getByTestId('thr-goal-share').getAttribute('aria-checked')) === 'true' && /개념 · 이름 붙이기/.test(await page.getByTestId('thr-tpl-detail').innerText()))
await page.getByTestId('thr-goal-reply').click()
// D-299 대표 "반응을 고르면 틀이 색별로 나뉘는데 가끔 하나씩 다른 색이 섞여 있다" — 추천 칸은 고른 반응 색 하나 · 두 반응 틀은 딱지 둘
await page.getByTestId('thr-goal-follow').click()
await page.waitForTimeout(150)
const badgeBg = await page.locator('[data-testid="thr-picks"] button > span:first-child > span:first-child').evaluateAll((xs) => xs.map((x) => getComputedStyle(x).backgroundColor))
check('T4 [팔로워 모으기] 추천 4개 번호 딱지가 모두 같은 색 — 두 반응에 다 좋은 I 판 깔기도 · I 에 딱지 답글 · 팔로워 둘', badgeBg.length === 4 && new Set(badgeBg).size === 1 && /답글[\s\S]*팔로워/.test(await page.getByTestId('thr-tpl-I').getByTestId('thr-goaltags').innerText()), badgeBg)
const fitsNow = await page.getByTestId('thr-all-tpls').locator('[data-fits="1"]').evaluateAll((xs) => xs.map((x) => x.dataset.testid.replace('thr-mini-', '')))
const dimOp = await page.getByTestId('thr-mini-A').evaluate((e) => getComputedStyle(e).opacity)
check('T5 틀 전부 — 팔로워에 맞는 틀(F · I · R · T · X)만 진하게 · 나머지는 흐리게(그래도 누를 수 있음) · 색 읽는 법 한 줄', fitsNow.join() === 'F,I,R,T,X' && Number(dimOp) < 1 && /색 = 잘 되는 반응/.test(await page.getByTestId('thr-color-legend').innerText()), { fitsNow, dimOp })
await page.getByTestId('thr-goal-reply').click()
const picks = await page.locator('[data-testid="thr-picks"] [data-testid^="thr-tpl-"]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-testid')))
check('W1 답글 · 문의 → 맞는 틀 6개 · P(자료 나눔 조건) 먼저', picks.length === 6 && picks[0] === 'thr-tpl-P', picks)
await page.getByTestId('thr-tpl-P').click()
const detail = await page.getByTestId('thr-tpl-detail').innerText()
check('H8 고른 틀 상자 맨 위 — 쉽게 말하면 · 예시(휴대폰도 여기서)', /쉽게 말하면/.test(await page.getByTestId('thr-tpl-plain').innerText()) && /예시/.test(await page.getByTestId('thr-tpl-sample').innerText()))
check('W2 틀 뼈대 · 왜 되나 · 우리가 쓰면 · 주의(자료를 실제로 만든 뒤에만)', /막막한 사람 부르기/.test(detail) && /왜 되나/.test(detail) && /우리가 쓰면/.test(detail) && /실제로 만든 뒤에만/.test(detail), detail)
await page.getByTestId('thr-use-example').click()
await page.waitForTimeout(200)
const body1 = await page.getByTestId('thr-body').inputValue()
check('W3 [예시 글로 시작] → 글 칸에 우리 버전 예시 · 글자 수 표시 · 태그 자동(벤처기업확인)', /점검표/.test(body1) && /\d+ \/ 500자/.test(await page.getByTestId('thr-count').innerText()) && (await page.getByTestId('thr-tag-벤처기업확인').getAttribute('aria-checked')) === 'true')
// D-558 주제 태그는 계정마다 — 내 본업(채널 설계 기준) · 내가 쓴 태그 · 직접 적기 / 고른 틀에서 [이 틀로 완성 글 쓰기]
{
  const tags = await page.getByTestId('thr-tags').locator('[data-tag]').evaluateAll((els) => els.map((e) => e.getAttribute('data-tag')))
  await page.getByTestId('thr-tag-input').fill('#세무 사무소')
  await page.getByTestId('thr-tag-add').click()
  await page.waitForTimeout(150)
  check('Q558-3 내 주제 태그 — 본업(정책자금 · 벤처기업확인)이 들어 있음 · 직접 적은 태그(#세무 사무소 → 세무사무소)가 골라짐 · 고른 틀에 [이 틀로 완성 글 쓰기]', tags.includes('정책자금') && tags.includes('벤처기업확인') && (await page.getByTestId('thr-tag-세무사무소').getAttribute('aria-checked')) === 'true' && (await page.getByTestId('thr-tpl-ai').count()) === 1, tags)
  await page.getByTestId('thr-tag-세무사무소').click()
  await page.getByTestId('thr-tag-벤처기업확인').click()
}
check('W4 예시 글 규칙 검사 — 고칠 것 0 · 끝: 자료 나눔 조건', (await lintKeys(page, 'bad')).length === 0 && /끝: 자료 나눔 조건/.test(await page.getByTestId('thr-lint').innerText()))
// D-274 나눠 줄 자료 — P 틀이면 체크리스트 카드 6장(그림이 실제로 받아짐)
const cardRes = await page.request.get(BASE + '/sns/venture-check-01.png')
check('W4b P 틀 → 나눠 줄 자료(체크리스트 카드 6장 · 그림 받아짐 · 모두 내려받기 단추)', (await page.getByTestId('thr-share-card').count()) === 6 && cardRes.ok() && /image\/png/.test(cardRes.headers()['content-type'] ?? '') && (await page.getByTestId('thr-share-all').count()) === 1)
await page.getByTestId('thr-facts-box').locator('summary').click()
check('W4c 사실 목록(이것만 씀)이 화면에 · 1,650만 원 · 100억+ 포함', (await page.locator('[data-testid="thr-kim-facts"] li').count()) >= 8 && /1,650만 원/.test(await page.getByTestId('thr-kim-facts').innerText()) && /100억\+/.test(await page.getByTestId('thr-kim-facts').innerText()))
await page.getByTestId('thr-body').fill('AX 는 큰 가점 요소예요, 대표님.\n합격률 30% 올리는 법\n쓸 사람?')
await page.waitForTimeout(150)
check('W4d 대표 운영 원칙 — "큰 가점" 고칠 것 · 사실 목록에 없는 숫자(30%) 알림', (await lintKeys(page, 'bad')).includes('gajeom') && (await lintKeys(page, 'warn')).includes('numbers') && /30%/.test(await page.getByTestId('thr-lint').innerText()))
await page.getByTestId('thr-facts').fill('합격률 30%')
await page.waitForTimeout(150)
check('W4e 더 쓸 사실에 적으면 숫자 알림이 사라짐', !(await lintKeys(page, 'warn')).includes('numbers'))
await page.getByTestId('thr-facts').fill('')
await shot(page, 'pc-write-example')
await page.getByTestId('thr-body').fill(body1 + '\n자세한 건 https://litt.ly/kimteamjang\n상담 신청은 프로필에서')
await page.waitForTimeout(150)
const bad1 = await lintKeys(page, 'bad')
check('W5 본문 링크 · 상담 안내 → 고칠 것(link · sell)', bad1.includes('link') && bad1.includes('sell'), bad1)
await page.getByTestId('thr-body').fill('가'.repeat(510))
await page.waitForTimeout(150)
check('W6 500자 넘김 → 고칠 것 · 글자 수 빨간색', (await lintKeys(page, 'bad')).includes('len') && /510 \/ 500자/.test(await page.getByTestId('thr-count').innerText()) && /danger/.test((await page.getByTestId('thr-count').getAttribute('class')) ?? ''))
await page.getByTestId('thr-use-skeleton').click()
await page.waitForTimeout(150)
check('W7 [빈 틀로 시작] → 뼈대 [대괄호] 칸 · 대괄호 알림', /\[막막한 사람 부르기\]/.test(await page.getByTestId('thr-body').inputValue()) && (await lintKeys(page, 'warn')).includes('brackets'))

/* ---------------- A AI 글 3개 ---------------- */
await page.getByTestId('thr-qs-topic').fill('창업 3년 안 벤처기업확인 세금')
// D-558 '잘 된 남의 글' 은 1단계 상자 안(형식 고르기 맨 아래 4번에 숨어 있지 않음) · 요청 한 줄
check('Q558-1 1단계 상자 안에 [더 바라는 점] 한 줄 · [잘 된 남의 글 붙여넣기] · 주 단추 [AI로 완성 글 쓰기]', (await page.getByTestId('thr-qs-box').getByTestId('thr-qs-request').count()) === 1 && (await page.getByTestId('thr-qs-box').getByTestId('thr-ref-box').count()) === 1 && (await page.getByTestId('thr-qs-ai').innerText()).includes('AI로 완성 글 쓰기'))
await page.getByTestId('thr-qs-request').fill('50대 사장님께 말하듯 사례 하나')
await page.getByTestId('thr-ref-box').locator('summary').click()
await page.getByTestId('thr-ref').fill('남의 글 첫 줄입니다\n남의 글 둘째 줄')
{ const l289 = page.getByTestId('thr-qs-ai'); await l289.click(); await l289.page().waitForTimeout(450); await l289.click() } // D-289 AI 단추 두 번
await page.getByTestId('thr-ai-drafts').waitFor({ timeout: 20000 })
const call = llm.find((x) => x.sys.includes('(threads.write'))
check('A1 AI 글 3개 · 틀 표시 · 글자 수 · 고칠 것 수', (await page.getByTestId('thr-ai-draft').count()) === 3 && /B 손해 \+ 숫자/.test(await page.getByTestId('thr-ai-draft').first().innerText()))
// D-633 성공 공식 먼저 → 스레드 공식 → 꼭 지킬 것(대표 AX 문구 포함) → 기준 문서(스레드 공식 → 사실 목록)
check('A2 서버 지시 — 성공 공식 먼저 · 스레드 공식 · 꼭 지킬 것(AX 문구) · 스레드 공식 묶음(틀 라이브러리) · 사실 목록 · 유튜브 공식 · 운영 원칙 블록 없음', !!call && call.sys.includes('[성공 공식 먼저') && call.sys.indexOf('[성공 공식 먼저') < call.sys.indexOf('[성공 공식 요약 — 스레드]') && call.sys.includes('[꼭 지킬 것') && /AX 뜻 =/.test(call.sys) && call.sys.includes('[기준 문서 — 성공 공식]') && /자료 나눔 조건/.test(call.sys) && /김팀장 사실 목록/.test(call.sys) && !call.sys.includes('[성공 공식 요약 — 유튜브') && !call.sys.includes('[대표 운영 원칙'))
check('A3 보낸 자료 — 고른 틀 P · 소재 · 참고 글 줄 · 최근 올린 글 칸', !!call && /고른틀: P 자료 나눔 조건/.test(call.user) && /소재: 창업 3년 안 벤처기업확인 세금/.test(call.user) && /참고 글/.test(call.user) && /남의 글 첫 줄입니다/.test(call.user) && /최근 올린 글/.test(call.user), call?.user.slice(0, 500))
check('Q558-2 보낸 자료 — [자료 · 채널 설계 기준] 맨 앞 · [자료 · 요청] 그 한 줄 · 내태그 · 지시문에 "1안은 그대로 올리는 글" · [꼭 지킬 것](바로 올릴 수 있는 글 · D-633)', !!call && call.user.includes('[자료 · 채널 설계 기준') && call.user.indexOf('[자료 · 채널 설계 기준') < call.user.indexOf('[자료 · 쓸 글') && /\[자료 · 요청[^\]]*\][\s\S]*50대 사장님께 말하듯 사례 하나/.test(call.user) && /내태그: /.test(call.user) && call.sys.includes('그대로 올리는 글') && call.sys.includes('[꼭 지킬 것') && call.sys.includes('바로 올릴 수 있는 글'), { heads: [...(call?.user ?? '').matchAll(/\[자료 · [^\]]+\]/g)].map((m) => m[0]), tag: /내태그: [^|\n]*/.exec(call?.user ?? '')?.[0], req: /50대 사장님께/.test(call?.user ?? ''), done: call?.sys.includes('바로 올리는 완성 글'), q: call?.sys.includes('[완성도 규칙') })
check('A4 열쇠 · 비밀 글자가 화면에 없음', !/SECRET/.test(await page.locator('body').innerText()))
await shot(page, 'pc-ai-drafts')
await page.getByTestId('thr-ai-use').first().click()
await page.waitForTimeout(200)
check('A5 [이 글로 고치기] → 글 칸 · 본인 댓글 · 확인할 것 · 틀 B 로', /세금 더 내고/.test(await page.getByTestId('thr-body').inputValue()) && (await page.getByTestId('thr-comment').inputValue()) === '3분 진단은 프로필 링크에서' && /이익 1억/.test(await page.getByTestId('thr-checks').innerText()) && (await page.getByTestId('thr-tpl-B').count()) <= 1)
check('A6 AI 글 규칙 검사 — 고칠 것 0 · 끝 고르기 쉬운 질문', (await lintKeys(page, 'bad')).length === 0 && /고르기 쉬운 질문/.test(await page.getByTestId('thr-lint').innerText()))

/* ---------------- SC D-559 올리기 전 점수 · [AI로 고칠 곳만 고쳐 쓰기] · 되돌리기 ---------------- */
{
  const sc = page.getByTestId('thr-score')
  check('SC1 AI 1안 — 올리기 전 점수가 글 칸 위에 · 90점 이상이면 "바로 올려도 돼요" · 고쳐 쓰기 단추 없음', Number(await sc.getAttribute('data-score')) >= 90 && (await sc.getAttribute('data-pass')) === '1' && /바로 올려도 돼요/.test(await sc.innerText()) && (await page.getByTestId('thr-score-fix').count()) === 0, await sc.innerText())
  const cards = await page.getByTestId('thr-ai-draft-score').evaluateAll((xs) => xs.map((x) => Number(x.getAttribute('data-score'))))
  check('SC2 AI 1~3안 카드마다 점수', cards.length === 3 && cards.every((n) => n >= 0 && n <= 100), cards)
  const poor = '오늘은 정책자금에 대해 알아보겠습니다\n결론적으로 다양한 방법이 있습니다.\n[실제 사례]\n자세한 건 https://example.kr 에서 상담 신청하세요'
  await page.getByTestId('thr-body').fill(poor)
  await page.waitForTimeout(200)
  const s1 = Number(await sc.getAttribute('data-score'))
  check('SC3 손볼 글 — 90점 아래 · 고칠 곳 수 · 기계 같은 말 · 첫 줄 숫자 줄이 규칙 검사에 더해짐', s1 < 90 && (await sc.getAttribute('data-pass')) === '0' && /고칠 곳 \d+/.test(await sc.innerText()) && (await lintKeys(page, 'warn')).includes('ai-tone') && (await lintKeys(page, 'warn')).includes('first-num'), { s1, warn: await lintKeys(page, 'warn') })
  const n0 = llm.length
  const fixBtn = page.getByTestId('thr-score-fix')
  check('SC4 보라 단추 [AI로 고칠 곳만 고쳐 쓰기 (n곳)]', (await fixBtn.count()) === 1 && /AI로 고칠 곳만 고쳐 쓰기 \(\d+곳\)/.test(await fixBtn.innerText()))
  await fixBtn.click()
  await page.waitForTimeout(450)
  await fixBtn.click() // D-289 AI 단추 두 번
  await page.waitForFunction(() => /세금 더 내고/.test(document.querySelector('[data-testid="thr-body"]')?.value ?? ''), null, { timeout: 10000 }).catch(() => {})
  const fcall = llm.slice(n0).find((x) => x.sys.includes('(threads.write'))
  check('SC5 한 번만 부름 · 보낸 자료에 [자료 · 고칠 글](지금 글 한 줄씩) · [자료 · 고칠 곳](감점 항목) · 지시문에 고칠 곳만', llm.length - n0 === 1 && !!fcall && /\[자료 · 고칠 글[^\]]*\][\s\S]*줄: 오늘은 정책자금에 대해 알아보겠습니다/.test(fcall.user) && /\[자료 · 고칠 곳[^\]]*\][\s\S]*고칠곳: 1\)/.test(fcall.user) && /본문에 링크/.test(fcall.user) && fcall.sys.includes('[자료 · 고칠 곳] 만 고친 글'), { n: llm.length - n0, heads: [...(fcall?.user ?? '').matchAll(/\[자료 · [^\]]+\]/g)].map((m) => m[0]) })
  const s2 = Number(await sc.getAttribute('data-score'))
  check('SC6 고친 글이 글 칸에 · 점수가 올라감 · [고치기 전으로] 보임', /세금 더 내고/.test(await page.getByTestId('thr-body').inputValue()) && s2 > s1 && (await page.getByTestId('thr-score-undo').count()) === 1, { s1, s2 })
  await page.getByTestId('thr-score-undo').click()
  await page.waitForTimeout(150)
  check('SC7 [고치기 전으로] → 예전 글 · 단추 사라짐', (await page.getByTestId('thr-body').inputValue()) === poor && (await page.getByTestId('thr-score-undo').count()) === 0)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('thr-score').scrollIntoViewIfNeeded()
  await page.waitForTimeout(200)
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'score-390.png') })
  check('SC8 390 — 점수 줄 · 단추 넘침 0', (await overflowX(page)) <= 0)
  await page.setViewportSize({ width: 1440, height: 1000 })
  // ---------- D-561 한 번 누르면 90점까지 — 점수 높은 안 먼저 · 90 아래면 자동으로 한 번 더 · 내려가면 원래 글 ----------
  const toasts = async () => (await page.getByTestId('toast-stack').allInnerTexts().catch(() => [])).join(' | ')
  const clickAi = async () => {
    const b = page.getByTestId('thr-qs-ai')
    await b.scrollIntoViewIfNeeded()
    await b.click()
    await page.waitForTimeout(450)
    await b.click() // D-289 AI 단추 두 번
  }
  QUEUE.push(LOW, ANSWER)
  const p0 = llm.length
  await clickAi()
  await page.waitForFunction(() => /세금 더 내고/.test(document.querySelector('[data-testid="thr-body"]')?.value ?? ''), null, { timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(300)
  const pcalls = llm.slice(p0).filter((x) => x.sys.includes('(threads.write'))
  const polishCall = pcalls[1]
  check('SC9 D-561 [완성 글 쓰기] 한 번 → AI 두 번(쓰기 + 90점 아래라 자동 다듬기) · 다듬기 자료 = 점수 높은 안(B)의 글 한 줄씩 + 고칠 곳', pcalls.length === 2 && !!polishCall && /\[자료 · 고칠 글[^\]]*\][\s\S]*줄: 창업 3년 안 대표님, 알아보겠습니다\./.test(polishCall.user) && !/줄: 오늘은 벤처기업확인에 대해/.test(polishCall.user) && /고칠곳:/.test(polishCall.user), { n: pcalls.length })
  const s9 = Number(await sc.getAttribute('data-score'))
  check('SC10 다듬은 글이 글 칸에 · 90점 이상 · 알림 "한 번 더 다듬었어요 — a점 → b점"', /세금 더 내고/.test(await page.getByTestId('thr-body').inputValue()) && s9 >= 90 && /한 번 더 다듬었어요 — \d+점 → \d+점/.test(await toasts()), { s9, t: await toasts() })
  await page.getByTestId('thr-score').scrollIntoViewIfNeeded().catch(() => {})
  await shot(page, 'pc-auto-polish', false)
  const alt = await page.getByTestId('thr-alt-btn').allInnerTexts()
  check('SC11 글 칸 위 다른 안 — 1안이 다듬은 글(지금) · 2안은 남음 · [이전 글로 되돌리기] → 누르기 전 글', alt.length === 2 && /\(지금\)/.test(alt[0]) && /이전 글로 되돌리기/.test(await page.getByTestId('thr-score-undo').innerText().catch(() => '')), alt)
  await page.getByTestId('thr-score-undo').click()
  await page.waitForTimeout(150)
  check('SC12 되돌리면 누르기 전 글(SC7 글)', (await page.getByTestId('thr-body').inputValue()) === poor)
  // 다듬었는데 점수가 내려가면 — 처음 쓴(가장 높은) 안 그대로 · 그 말 알림
  QUEUE.push(LOW, WORSE)
  const p1 = llm.length
  await clickAi()
  await page.waitForFunction(() => /점수가 오르지 않아/.test(document.querySelector('[data-testid="toast-stack"]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {})
  const qcalls = llm.slice(p1).filter((x) => x.sys.includes('(threads.write')).length
  check('SC13 다듬은 글 점수가 더 낮으면 처음 안(B · 점수 높은 안) 그대로 · "점수가 오르지 않아" · AI 두 번에서 멈춤', qcalls === 2 && /^창업 3년 안 대표님, 알아보겠습니다\./.test(await page.getByTestId('thr-body').inputValue()) && /점수가 오르지 않아/.test(await toasts()), { qcalls, t: await toasts() })
  await page.waitForTimeout(1500)
  check('SC14 다시 부르지 않음(한 번만 다듬음)', llm.length - p1 === qcalls)
  // 다음 시험(저장)을 위해 보통 답(ANSWER · 100점 → 다듬지 않음)으로 다시 쓴다
  await clickAi()
  await page.waitForFunction(() => /세금 더 내고/.test(document.querySelector('[data-testid="thr-body"]')?.value ?? ''), null, { timeout: 15000 }).catch(() => {})
  // 다음 시험(저장)을 위해 AI 1안으로 되돌린다
  await page.getByTestId('thr-ai-use').first().click()
  await page.waitForTimeout(200)
}

/* ---------------- S 저장 · 기록표 ---------------- */
await page.getByTestId('thr-save').click()
await page.waitForTimeout(400)
await page.getByTestId('thr-tab-records').click()
await page.getByTestId('thr-records').waitFor()
await page.locator('[data-testid="thr-rec-drafts"] [data-testid="thr-rec-item"]').first().waitFor({ timeout: 5000 }).catch(() => {})
check('S1 [저장] → 기록표의 쓰다 둔 글 1', (await page.locator('[data-testid="thr-rec-drafts"] [data-testid="thr-rec-item"]').count()) === 1)
await page.getByTestId('thr-rec-open').first().click()
check('S2 [열어서 고치기] → 쓰기 칸에 그 글', /세금 더 내고/.test(await page.getByTestId('thr-body').inputValue()))
await page.getByTestId('thr-posted').click()
await page.getByTestId('thr-records').waitFor()
await page.waitForTimeout(300)
const item = page.locator('[data-testid="thr-rec-list"] [data-testid="thr-rec-item"]').first()
check('S3 [올렸어요] → 기록표(올린 글 1 · 쓰다 둔 글 0 · 오늘 날짜 · 쓰기 칸 비움)', (await page.locator('[data-testid="thr-rec-list"] [data-testid="thr-rec-item"]').count()) === 1 && (await page.locator('[data-testid="thr-rec-drafts"]').count()) === 0 && /올림/.test(await item.innerText()))
for (const [k, v] of [['views', '2400'], ['likes', '9'], ['replies', '4'], ['reposts', '1'], ['shares', '7'], ['inquiries', '1']]) {
  await item.getByTestId(`thr-stat-${k}`).fill(v)
  await item.getByTestId(`thr-stat-${k}`).blur()
  await page.waitForTimeout(120)
}
await page.waitForTimeout(300)
check('S4 숫자 적기 → 점수 44(9 + 4×3 + 1×2 + 7×3) · 틀별 평균 B 44 · 문의 1', /점수 44/.test(await page.getByTestId('thr-rec-score').first().innerText()) && /평균 44/.test(await page.locator('[data-testid="thr-rec-template"][data-key="B"]').innerText()) && /문의 1/.test(await page.getByTestId('thr-rec-templates').innerText()))
await shot(page, 'pc-records')
await page.reload({ waitUntil: 'networkidle' })
await page.getByTestId('thr-records').waitFor()
check('S5 새로고침해도 기록 · 숫자 남음', (await page.locator('[data-testid="thr-stat-likes"]').first().inputValue()) === '9' && /점수 44/.test(await page.getByTestId('thr-rec-score').first().innerText()))
await page.getByTestId('thr-tab-write').click()
await openChoose(page)
check('S6 올린 뒤 쓰기 칸은 비어 있음', (await page.getByTestId('thr-body').inputValue()) === '')
// V 같은 달 두 번
await page.getByTestId('thr-goal-reply').click()
await page.getByTestId('thr-tpl-V').click()
await page.getByTestId('thr-use-example').click()
await page.waitForTimeout(150)
check('S7 V(대놓고 영업) 예시 — 판매 검사 빼고 고칠 것 0', (await lintKeys(page, 'bad')).length === 0)
await page.getByTestId('thr-posted').click()
await page.getByTestId('thr-records').waitFor()
await page.getByTestId('thr-tab-write').click()
await openChoose(page)
await page.getByTestId('thr-goal-reply').click()
await page.getByTestId('thr-tpl-V').click()
await page.getByTestId('thr-use-example').click()
await page.waitForTimeout(150)
check('S8 같은 달 V 두 번째 → 고칠 것(한 달에 한 번)', (await lintKeys(page, 'bad')).includes('v-month'))
await page.getByTestId('thr-new').click()
await page.getByTestId('thr-tab-records').click()
// 칸을 바꾼 직후 세면 0 이 나올 수 있다(게이트에서 S9 · S10 이 흔들린 까닭) — 기록표 줄이 그려진 뒤에 센다
await page.getByTestId('thr-records').waitFor()
await page.locator('[data-testid="thr-rec-item"]').first().waitFor()
const before = await page.locator('[data-testid="thr-rec-item"]').count()
await page.getByTestId('thr-rec-del').first().click()
await page.getByTestId('thr-rec-del-confirm').waitFor({ timeout: 5000 }).catch(() => {})
check(`S9 지우기 → 한 번 더 묻기(아직 안 지워짐 · ${before}줄)`, before >= 2 && (await page.getByTestId('thr-rec-del-confirm').count()) === 1 && (await page.locator('[data-testid="thr-rec-item"]').count()) === before, before)
await page.getByTestId('thr-rec-del-yes').click()
await page.waitForFunction((n) => document.querySelectorAll('[data-testid="thr-rec-item"]').length === n, before - 1, { timeout: 5000 }).catch(() => {})
check('S10 [지우기] 확인 → 한 줄 줄어듦', (await page.locator('[data-testid="thr-rec-item"]').count()) === before - 1)

/* ---------------- K 쓰던 글 남기기 ---------------- */
await page.getByTestId('thr-tab-write').click()
await openChoose(page)
await page.getByTestId('thr-body').fill('솔직히 말하면, 나도 처음엔 몰랐어.\n쓰다 만 글')
await page.getByTestId('thr-ref-box').locator('summary').click()
await page.getByTestId('thr-ref').fill('남의 글')
await page.waitForTimeout(150)
await page.reload({ waitUntil: 'networkidle' })
await page.getByTestId('thr-write').waitFor()
check('K1 쓰던 글은 새로고침해도 남음 · 참고 글(남의 글)은 안 남음', /쓰다 만 글/.test(await page.getByTestId('thr-body').inputValue()) && (await page.getByTestId('thr-ref').inputValue()) === '')

/* ---------------- L 틀 23가지 ---------------- */
await page.getByTestId('thr-tab-library').click()
await page.getByTestId('thr-library').waitFor()
await page.waitForFunction(() => document.querySelectorAll('[data-testid="thr-lib-card"]').length === 24, null, { timeout: 5000 }).catch(() => {})
check('L1 틀 카드 24장(A~X) + 쓰지 않는 Z · 첫 줄 10가지 · 끝 방식', (await page.getByTestId('thr-lib-card').count()) === 24 && /남의 말 얹기/.test(await page.getByTestId('thr-library').innerText()) && (await page.locator('[data-testid="thr-first-lines"] li').count()) === 10 && (await page.locator('[data-testid="thr-endings"] li').count()) === 8)
await shot(page, 'pc-library', false)
await page.getByTestId('thr-lib-filter-share').click()
await page.waitForFunction(() => document.querySelectorAll('[data-testid="thr-lib-card"]').length === 7, null, { timeout: 5000 }).catch(() => {})
const shareKeys = await page.getByTestId('thr-lib-card').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-key')).join(''))
check('L2 공유 · 저장으로 거르기 → B · E · H · M · O · Q · U', shareKeys === 'BEHMOQU', shareKeys)
await page.locator('[data-testid="thr-lib-card"][data-key="U"]').locator('xpath=ancestor::article').getByTestId('thr-lib-use').click()
await page.getByTestId('thr-write').waitFor()
// D-602 '내 맞춤' 은 접힌 채 — 고른 틀은 ① 판 '고른 형식' 줄에 바로 보이고, 펼치면 틀 설명에도
const l3rec = await page.getByTestId('thr-qs-rec').innerText()
await openChoose(page)
check('L3 [이 틀로 쓰기] → 쓰기 칸 · ① 판에 "고른 형식 … U 밥줄 공개" · 펼치면 틀 설명도 U', /고른 형식/.test(l3rec) && l3rec.includes('U 밥줄 공개') && (await page.getByTestId('thr-tpl-detail').innerText()).includes('U 밥줄 공개'), l3rec)
await page.getByTestId('thr-tab-library').click()
await page.getByTestId('thr-library').waitFor()
check('L4 이렇게 말고 → 이렇게 표(가점 · 성공 약속 · 숙제 …)', (await page.locator('[data-testid="thr-rewrites"] li').count()) >= 10 && /눈에 띄게 해 주는 좋은 자료/.test(await page.getByTestId('thr-rewrites').innerText()))
await page.getByTestId('thr-tab-write').click()
await openChoose(page)
await page.getByTestId('thr-qs-topic').fill('창업 3년 안 벤처확인 세금')
await page.getByTestId('thr-to-shorts').click()
await page.getByTestId('sht-page').waitFor()
check('L5 [같은 소재로 릴스 · 틱톡] → 릴스 · 틱톡 화면 · 소재가 채워짐 · 주소의 소재는 지움', (await page.getByTestId('sht-qs-topic').inputValue()) === '창업 3년 안 벤처확인 세금' && !page.url().includes('topic='))
await page.goBack({ waitUntil: 'networkidle' }).catch(() => {})
await page.goto(BASE + '/marketing/threads', { waitUntil: 'networkidle' })
await page.getByTestId('thr-page').waitFor()

/* ---------------- R 하루 10분 ---------------- */
await page.getByTestId('thr-tab-routine').click()
await page.getByTestId('thr-routine').waitFor()
await page.getByTestId('thr-routine-weekref').check()
await page.waitForTimeout(100)
await page.reload({ waitUntil: 'networkidle' })
await page.getByTestId('thr-routine').waitFor()
const href = await page.getByTestId('thr-search-link').first().getAttribute('href')
check('R1 체크가 오늘 동안 남음 · 태그 검색은 새 창 스레드 검색 주소 · 전문가 답글 틀', (await page.getByTestId('thr-routine-weekref').isChecked()) && /^https:\/\/www\.threads\.com\/search\?q=/.test(href ?? '') && (await page.getByTestId('thr-search-link').first().getAttribute('target')) === '_blank' && /현장에서 보면/.test(await page.getByTestId('thr-expert').innerText()))
// D-275 인기 글은 매일 모으지 않는다 — 월요일 한 번 '이번 주 잘 터진 형식'(원문 없이 틀 · 첫 줄 · 끝)만
check('R1b 할 일 — 매일 훑기 없음 · 월요일 이번 주 형식 · 금요일 기록표', (await page.getByTestId('thr-routine-scan').count()) === 0 && /월요일/.test(await page.getByTestId('thr-routine-list').innerText()) && (await page.getByTestId('thr-weekref-item').count()) === 0)
await page.getByTestId('thr-weekref-add').click()
await page.getByTestId('thr-weekref-template').first().selectOption('P')
await page.getByTestId('thr-weekref-first').first().selectOption('대상 부르기')
await page.getByTestId('thr-weekref-ending').first().selectOption('material')
await page.getByTestId('thr-weekref-note').first().fill('자금 태그 · 답글이 많음')
await page.getByTestId('thr-weekref-save').click()
await page.waitForTimeout(400)
await page.reload({ waitUntil: 'networkidle' })
await page.getByTestId('thr-routine').waitFor()
await page.locator('[data-testid="thr-weekref-item"]').first().waitFor({ timeout: 5000 }).catch(() => {})
check('R1c 이번 주 형식 저장 → 새로고침해도 남음(틀 P · 대상 부르기 · 자료 나눔 · 메모)', (await page.getByTestId('thr-weekref-item').count()) === 1 && (await page.getByTestId('thr-weekref-template').first().inputValue()) === 'P' && (await page.getByTestId('thr-weekref-ending').first().inputValue()) === 'material' && (await page.getByTestId('thr-weekref-note').first().inputValue()) === '자금 태그 · 답글이 많음')
await page.getByTestId('thr-tab-write').click()
await openChoose(page)
await page.getByTestId('thr-write').waitFor()
await page.getByTestId('thr-goal-reply').click()
// D-650 틀 이름은 기호(P) 없이 이름만 — '자료 나눔 조건'
check('R1d 쓰기 칸 — 이번 주 잘 터진 형식(참고) 한 줄(틀 기호 없이 이름만) · P 틀에 "이번 주 잘 됨"', /자료 나눔 조건/.test(await page.getByTestId('thr-week-hint').innerText()) && !/P 자료 나눔 조건/.test(await page.getByTestId('thr-week-hint').innerText()) && /이번 주 잘 됨/.test(await page.getByTestId('thr-tpl-P').innerText()) && !/이번 주 잘 됨/.test(await page.getByTestId('thr-tpl-A').innerText()))
const before2 = llm.length
{ const l289 = page.getByTestId('thr-qs-ai'); await l289.click(); await l289.page().waitForTimeout(450); await l289.click() } // D-289 AI 단추 두 번
await page.getByTestId('thr-ai-drafts').waitFor({ timeout: 20000 })
const wcall = llm.slice(before2).find((x) => x.sys.includes('(threads.write'))
check('R1e AI 에 이번 주 형식은 참고로만 — 자료 칸 이름 · 지시에 "기본은 이 공식"', !!wcall && /이번 주 잘 터진 형식\(참고만 — 기본은 우리 공식\)/.test(wcall.user) && /P 자료 나눔 조건/.test(wcall.user) && /기본은 이 공식/.test(wcall.sys), wcall?.user.slice(0, 400))
await page.getByTestId('thr-tab-routine').click()
await page.getByTestId('thr-routine').waitFor()
await shot(page, 'pc-routine', false)
/* ---------------- L D-299 마케팅 어디서든 모델 고르기 · AI 도우미 판 ---------------- */
// 대표 "마케팅 · 브랜딩 쪽에서 어디서든 LLM 모델을 선택해서 적용해 요청할 수 있어야 하는데 없다"
await page.evaluate(() => localStorage.removeItem('mirae.threads.draft.v1'))
await open(page)
await page.getByTestId('thr-qs-topic').fill('정책자금 신청 전에 볼 것')
const bar = page.getByTestId('ai-assist-bar')
check('L1 [AI로 바로 쓰기] 바로 옆 [모델 · ○○] · 이 화면에도 AI 도우미 판(직접 묻기 · 모델) — 띠에 단추를 늘어놓지 않음', (await page.getByTestId('thr-qs-model').count()) === 1 && (await bar.count()) === 1 && (await bar.getByTestId('ai-assist-ask-chip').count()) === 1 && (await bar.getByTestId('ai-assist-model-chip').count()) === 1 && (await bar.getByTestId('ai-assist-chip').count()) === 0)
await page.getByTestId('thr-qs-model').click()
await page.getByTestId('model-pick-panel').locator('[data-provider="anthropic"]').click()
await page.getByTestId('model-pick-panel').getByTestId('ai-assist-model-option').filter({ hasText: 'Claude Haiku 5.5' }).click()
await page.waitForTimeout(200)
check('L2 모델을 Claude Haiku 5.5 로 → AI 도우미 판 모델 칩도 같이 바뀜', /Claude Haiku 5\.5/.test(await page.getByTestId('thr-qs-model').innerText()) && /Claude Haiku 5\.5/.test(await bar.getByTestId('ai-assist-model-chip').innerText()))
await page.keyboard.press('Escape')
{
  const before = llm.length
  const l289 = page.getByTestId('thr-qs-ai')
  await l289.click()
  await page.waitForTimeout(450)
  await l289.click()
  await page.getByTestId('thr-ai-drafts').waitFor({ timeout: 20000 })
  check('L3 [AI로 바로 쓰기] 는 고른 모델로(claude-haiku-5-5) · 한 번', llm.length - before === 1 && llm.at(-1)?.provider === 'anthropic' && llm.at(-1)?.model === 'claude-haiku-5-5', llm.at(-1)?.model)
}
await openTools(bar)
await bar.getByTestId('ai-assist-ask-chip').click()
await page.getByTestId('ai-assist-panel').waitFor({ timeout: 5000 })
{
  const before = llm.length
  const q = '이번 주에 팔로워 모으기로 쓸 만한 소재 하나만'
  await page.getByTestId('ai-assist-ask').fill(q)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelector('[data-testid="ai-assist-result"]')?.getAttribute('data-assist') === 'threads.ask', null, { timeout: 10000 }).catch(() => {})
  const sent = llm.length > before ? llm.at(-1) : null
  check('L4 [직접 묻기] → threads.ask · 고른 모델 · 적은 말 그대로 · 스레드 공식(기준 문서)과 이 화면 소재를 같이 보냄', !!sent && sent.provider === 'anthropic' && sent.user.includes(`[대표가 더 묻는 것] ${q}`) && sent.user.includes('스레드 — 직접 물어본 것에 답') && sent.user.includes('정책자금 신청 전에 볼 것'), sent?.user.slice(0, 200))
}
await page.keyboard.press('Escape')
await page.waitForTimeout(200)
// 판에서 [스레드 글 3개 쓰기] → 답 항목의 [글 칸에 넣기]
await page.getByTestId('thr-new').click()
await openTools(bar)
await bar.getByTestId('ai-assist-open').click()
await page.getByTestId('ai-assist-preset').filter({ hasText: '스레드 글 3개 쓰기' }).click()
await page.getByTestId('ai-assist-confirm-go').click()
await page.waitForFunction(() => document.querySelector('[data-testid="ai-assist-result"]')?.getAttribute('data-assist') === 'threads.write', null, { timeout: 10000 }).catch(() => {})
// D-634 답 항목은 접힌 채 — [모두 펼치기] 뒤 항목 안 단추
if (await page.getByTestId('ai-assist-expand-all').count()) await page.getByTestId('ai-assist-expand-all').click()
const useBtn = page.locator('[data-testid="ai-assist-action"][data-action="thr-use"]').first()
check('L5 판에서 [스레드 글 3개 쓰기] → 답마다 [글 칸에 넣기]', (await page.locator('[data-testid="ai-assist-action"][data-action="thr-use"]').count()) >= 1)
await useBtn.click()
await page.waitForTimeout(300)
check('L6 [글 칸에 넣기] → 그 글이 글 칸에', /창업 3년 안 된 대표님/.test(await page.getByTestId('thr-body').inputValue()), (await page.getByTestId('thr-body').inputValue()).slice(0, 40))
await page.keyboard.press('Escape')
// 다음 시험에 남지 않게 기본 모델로
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (/ai.*choice|choice.*ai/i.test(k)) localStorage.removeItem(k) })

/* ---------------- D-1115 주제에 걸린 확인한 기준 — 한 줄로 알리고 · AI 사실 칸에 같이 ---------------- */
await page.evaluate(() => localStorage.removeItem('mirae.threads.draft.v1'))
await open(page)
await page.getByTestId('thr-qs-topic').fill('이노비즈 인증 받아 둔 회사가 놓치는 것')
await page.getByTestId('thr-qs-asked').filter({ hasText: '확인해 둔 기준도 글에 써요' }).waitFor({ timeout: 8000 }).catch(() => {})
{
  const line = (await page.getByTestId('thr-qs-asked').count()) ? await page.getByTestId('thr-qs-asked').innerText() : ''
  await shot(page, 'pc-rule-line', false)
  const before = llm.length
  await page.getByTestId('thr-qs-ai').click()
  await page.waitForTimeout(450)
  await page.getByTestId('thr-qs-ai').click()
  await page.getByTestId('thr-ai-drafts').waitFor({ timeout: 20000 })
  const sent = llm.slice(before).map((x) => x.user).join('\n')
  check('D1115 이노비즈 주제 — 어느 기준을 쓰는지 한 줄 · AI 사실 칸에 유효기간과 다시 신청할 날', /확인해 둔 기준도 글에 써요 — /.test(line) && /이노비즈 확인서: 유효기간 3년/.test(sent) && /90일 전/.test(sent), { line, sent: sent.slice(0, 900) })
  await page.getByTestId('thr-new').click().catch(() => {})
  await page.getByTestId('thr-qs-topic').fill('사장님이 아침에 하는 일')
  await page.waitForTimeout(700)
  check('D1115 상관없는 주제에는 그 줄이 없다', !/확인해 둔 기준/.test((await page.getByTestId('thr-qs-asked').count()) ? await page.getByTestId('thr-qs-asked').innerText() : ''))
}

check('R2 PC — JS 오류 0', errors.length === 0, errors)

/* ---------------- D-364 한 단계씩 — 글이 없으면 2단계는 한 줄([모두 펼치기] 를 지운 처음 그대로) ---------------- */
await page.evaluate(() => {
  localStorage.removeItem('axmvp.fold.all')
  localStorage.removeItem('axmvp.fold.thr.editor')
  localStorage.removeItem('axmvp.fold.sht.editor')
  // D-630 앞 시험에서 쓰다 둔 글 · 대본을 비운다 — 글이 없을 때 모양부터 본다(쓰던 글이 남았을 때는 E3b · E5b)
  localStorage.removeItem('mirae.threads.draft.v1')
  localStorage.removeItem('mirae.shorts.draft.v1')
})
await page.goto(`${BASE}/marketing/threads`, { waitUntil: 'networkidle' })
await page.getByTestId('thr-page').waitFor({ timeout: 15000 })
if ((await page.getByTestId('thr-body').count()) && (await page.getByTestId('thr-body').inputValue()).trim()) await page.getByTestId('thr-new').click()
await page.waitForTimeout(300)
// D-630 대표 "'2 고치기' 부터는 안 보이는 게 낫다" — 글을 열기 전에는 2단계가 아예 없다(제목 줄도 0) · [직접 쓰기] 는 1단계 큰 단추 옆 · 뼈대 · 첫마디 10개는 [더 보기] 안
const e1 = {
  step2: await page.locator('#thr-editor, [data-testid="thr-editor"], [data-testid="thr-editor-closed"]').count(),
  body: await page.getByTestId('thr-body').count(),
  hand: await page.getByTestId('thr-qs-box').getByTestId('thr-hand').count(),
  text: await page.locator('main').innerText(),
  moreOpen: await page.getByTestId('thr-qs-more').getAttribute('data-open'),
  rule: await page.getByTestId('thr-qs-rule').count(),
  hooks: await page.getByTestId('thr-hooks-open').count(),
}
check('E1 스레드(D-630) — 글이 없으면 2단계 "고치기 · 규칙 검사" 는 아예 없음(제목 · 글 칸 · 규칙 검사 0) · [직접 쓰기] 는 1단계 안 하나 · [뼈대만 받기] · [첫마디 10개] 는 접힌 [더 보기] 안', e1.step2 === 0 && e1.body === 0 && e1.hand === 1 && !/고치기 · 규칙 검사/.test(e1.text) && e1.moreOpen === '0' && e1.rule === 0 && e1.hooks === 0, { ...e1, text: e1.text.slice(0, 200) })
await page.getByTestId('thr-qs-more').getByTestId('fold-toggle').first().click()
await page.waitForTimeout(200)
check('E1b [더 보기] 한 번 → [뼈대만 받기] · [첫마디 10개 보기] · 추천 형식 · 내 맞춤이 그 안에(지운 것 없음)', (await page.getByTestId('thr-qs-rule').count()) === 1 && (await page.getByTestId('thr-hooks-open').count()) === 1 && (await page.getByTestId('thr-qs-rec').count()) === 1 && (await page.getByTestId('thr-choose').count()) === 1)
await page.getByTestId('thr-hand').click()
await page.waitForTimeout(700)
const e2top = await page.locator('#thr-editor').evaluate((e) => Math.round(e.getBoundingClientRect().top)).catch(() => -9999)
check('E2 [직접 쓰기] → 2단계(글 칸)가 1단계 아래에 나타나고 화면 안으로 · 바로 적을 수 있음(커서) · [직접 쓰기] 단추는 사라짐', (await page.getByTestId('thr-body').count()) === 1 && (await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))) === 'thr-body' && e2top >= -10 && e2top < 700 && (await page.getByTestId('thr-hand').count()) === 0, { e2top })
await page.getByTestId('thr-body').fill('잠깐 적었다가')
await page.getByTestId('thr-body').fill('')
await page.waitForTimeout(200)
check('E3 쓰다가 다 지워도 글 칸은 그대로(갑자기 접히지 않음)', (await page.getByTestId('thr-body').count()) === 1)
// D-630 쓰던 글을 두고 나갔다 다시 들어오면 — 글 칸을 펼쳐 놓지 않고 맨 위 한 줄 '쓰던 글 [이어서 쓰기]' · 누르면 그 글이 글 칸에(화면 안)
await page.getByTestId('thr-body').fill('쓰다가 둔 글 첫 줄\n둘째 줄')
await page.waitForTimeout(200)
await page.goto(`${BASE}/marketing/threads`, { waitUntil: 'networkidle' })
await page.getByTestId('thr-page').waitFor({ timeout: 15000 })
await page.waitForTimeout(300)
const e3b = { body: await page.getByTestId('thr-body').count(), line: (await page.getByTestId('thr-resume-line').innerText().catch(() => '')).trim(), kind: await page.getByTestId('thr-resume').getAttribute('data-kind').catch(() => '') }
await page.getByTestId('thr-resume-go').click()
await page.waitForTimeout(700)
const e3top = await page.locator('#thr-editor').evaluate((e) => Math.round(e.getBoundingClientRect().top)).catch(() => -9999)
check('E3b(D-630) 쓰던 글이 남아 있어도 들어오면 1단계만 — 맨 위 "쓰던 글 · 첫 줄 [이어서 쓰기]" → 누르면 그 글이 글 칸에 · 화면 안 · 그 줄은 사라짐', e3b.body === 0 && e3b.line === '쓰다가 둔 글 첫 줄' && e3b.kind === 'local' && (await page.getByTestId('thr-body').inputValue()) === '쓰다가 둔 글 첫 줄\n둘째 줄' && e3top >= -10 && e3top < 700 && (await page.getByTestId('thr-resume').count()) === 0, { ...e3b, e3top })
await page.getByTestId('thr-new').click()
await page.waitForTimeout(300)
check('E3c [새 글] → 글 칸이 닫히고 다시 1단계만', (await page.getByTestId('thr-body').count()) === 0 && (await page.getByTestId('thr-hand').count()) === 1)
await page.goto(`${BASE}/marketing/shorts`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
if ((await page.getByTestId('sht-script').count()) && (await page.getByTestId('sht-script').inputValue()).trim()) await page.getByTestId('sht-new').click()
await page.waitForTimeout(300)
check('E4 릴스 · 틱톡도(D-630) — 대본이 없으면 2단계 "고치고 확인하기" 는 아예 없음 · [직접 쓰기] 는 1단계 안 하나', (await page.locator('#sht-editor, [data-testid="sht-editor"], [data-testid="sht-editor-closed"]').count()) === 0 && (await page.getByTestId('sht-script').count()) === 0 && (await page.getByTestId('sht-qs-box').getByTestId('sht-hand').count()) === 1 && !/고치고 확인하기/.test(await page.locator('main').innerText()))
await page.getByTestId('sht-hand').click()
await page.waitForTimeout(700)
const e5top = await page.locator('#sht-editor').evaluate((e) => Math.round(e.getBoundingClientRect().top)).catch(() => -9999)
check('E5 [직접 쓰기] → 대본 칸이 1단계 아래에 · 화면 안 · 커서', (await page.getByTestId('sht-script').count()) === 1 && (await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))) === 'sht-script' && e5top >= -10 && e5top < 700, { e5top })
await page.getByTestId('sht-script').fill('[0:00] 쓰다가 둔 대본')
await page.waitForTimeout(200)
await page.goto(`${BASE}/marketing/shorts`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
const e5b = { script: await page.getByTestId('sht-script').count(), kind: await page.getByTestId('sht-resume').getAttribute('data-kind').catch(() => '') }
await page.getByTestId('sht-resume-go').click()
await page.waitForTimeout(500)
check('E5b(D-630) 쓰던 대본이 남아 있어도 들어오면 1단계만 — 맨 위 "쓰던 대본 [이어서 쓰기]" → 그 대본이 칸에', e5b.script === 0 && e5b.kind === 'local' && (await page.getByTestId('sht-script').inputValue()) === '[0:00] 쓰다가 둔 대본', e5b)
await page.getByTestId('sht-new').click()
await page.waitForTimeout(200)
await page.evaluate(() => localStorage.setItem('axmvp.fold.all', 'open'))
check('E6 JS 오류 0', errors.length === 0, errors)

/* ---------------- M 휴대폰 ---------------- */
for (const [w, scale] of [[360, ''], [390, ''], [430, ''], [360, 'extra_large']]) {
  const tag = `${w}${scale ? '-large' : ''}`
  const m = await browser.newContext({ viewport: { width: w, height: 820 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', isMobile: true, hasTouch: true })
  const mp = await m.newPage()
  const errs = []
  mp.on('pageerror', (e) => errs.push(String(e)))
  mp.on('dialog', (d) => void d.accept())
  await wire(mp)
  await mp.goto(BASE + '/', { waitUntil: 'networkidle' })
  await mp.evaluate(seedScript())
  if (scale) await mp.evaluate((s) => localStorage.setItem('axmvp.ui.preferences', JSON.stringify({ ...JSON.parse(localStorage.getItem('axmvp.ui.preferences') ?? '{}'), textScale: s })), scale)
  await open(mp)
  await mp.getByTestId('thr-goal-reply').click()
  await mp.getByTestId('thr-tpl-P').click()
  await mp.getByTestId('thr-use-example').click()
  await mp.waitForTimeout(250)
  const tabsH = await mp.locator('[role="tab"][data-testid^="thr-tab-"]').evaluateAll((xs) => xs.map((x) => Math.round(x.getBoundingClientRect().height)))
  check(`M ${tag}: 쓰기 — 넘침 0 · 안쪽 칸 44px 이상`, (await overflowX(mp)) <= 0 && tabsH.every((h) => h >= 44), { over: await overflowX(mp), tabsH })
  if (w === 390 && !scale) await shot(mp, 'm390-write')
  if (scale) await shot(mp, 'm360-large-write')
  await mp.getByTestId('thr-posted').click()
  await mp.getByTestId('thr-records').waitFor()
  await mp.waitForTimeout(250)
  check(`M ${tag}: 기록표 — 넘침 0 · 숫자 칸 6개`, (await overflowX(mp)) <= 0 && (await mp.locator('[data-testid^="thr-stat-"]').count()) === 6, await overflowX(mp))
  if (w === 390 && !scale) await shot(mp, 'm390-records')
  await mp.getByTestId('thr-tab-library').click()
  await mp.waitForTimeout(200)
  // D-298 휴대폰은 마우스가 없어 눌러도 설명 상자가 뜨지 않는다(가리지 않게) — 대신 칸 줄 아래 '지금 칸' 한 줄 · 카드마다 쉽게 말하면
  check(`M ${tag}: 틀 23가지 — 넘침 0 · 눌러도 설명 상자 안 뜸 · 지금 칸 한 줄 · 카드마다 쉽게 말하면`, (await overflowX(mp)) <= 0 && (await mp.locator('[role="tooltip"][data-testid="thr-tabtip"]').count()) === 0 && /^잘 된 글의 모양 23가지/.test(await visibleText(mp.getByTestId('thr-about'))) && /틀 23가지 — 잘 된 글의 모양/.test(((await mp.getByTestId('thr-about').textContent()) ?? '').replace(/\s+/g, ' ')) && (await mp.getByTestId('thr-lib-plain').count()) === (await mp.getByTestId('thr-lib-card').count()), await overflowX(mp))
  await mp.getByTestId('thr-tab-routine').click()
  await mp.waitForTimeout(200)
  check(`M ${tag}: 하루 10분 — 넘침 0 · JS 오류 0`, (await overflowX(mp)) <= 0 && errs.length === 0, { over: await overflowX(mp), errs })
  if (w === 390 && !scale) await shot(mp, 'm390-routine')
  await m.close()
}

await browser.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
