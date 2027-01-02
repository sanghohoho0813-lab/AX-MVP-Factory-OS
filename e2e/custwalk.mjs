/**
 * 구독 고객으로 한 바퀴(D-819) — 돈을 내고 쓸 사람(외부 구독 고객 계정)의 눈으로 화면과 대화창을 걷는다.
 *
 *   로컬 PostgreSQL(axwalk: 마이그레이션 전부 + customer_provision.sql 그대로) ← PostgREST ← 브라우저
 *   로그인 · 보관함 응답만 흉내 내고 표 읽기 · 쓰기 · RPC 는 모두 PostgREST(진짜 RLS). AI 회사만 가짜(Gemini — 고객은 Gemini 만).
 *
 *   [첫날] 빈 계정 — 메뉴의 모든 화면(390 · 1440): 화면 오류 0 · 옆 넘침 0 · 영어 원문 0 · 운영자 말 0 · 대표 자료 0
 *   [말]   오늘 대화창에 말을 넣는다(빈 계정 → 업체 · 할 일이 있는 계정): 말마다 무엇이 돌아왔는지 적고,
 *          '아무 일도 안 일어남' · 닫힌 화면 이름 · 모듈 판정 · 예상 금액이 고객에게 보이면 실패
 *   [제안] 상담 결과 → 제안서 한 장 → 3일 뒤 반응 → 계약 완료 창 → 추가 제안(D-1012 · CUSTWALK_ONLY=offer 면 이것만)
 *   [첫 주] 상담 신청에 남긴 말 → 첫 통화 → 첫 미팅 준비 · 말로 넣은 미팅 → 다음 약속(D-1014 · D-1015 · CUSTWALK_ONLY=first 면 이것만)
 *   [옮겨 오기] 쓰던 고객 엑셀 30곳 → 계약 · 받을 돈 · 업무 · 메모까지 → 중간에 끊겨도 이어서 → 오늘 화면 · 재계약 문구 → 되돌리기(D-1017 · CUSTWALK_ONLY=move 면 이것만)
 *   [모으기] 이미 있는 고객이 상담 신청 링크로 또 들어옴 → 하나로 모으기 → 되돌리기(D-1018 · CUSTWALK_ONLY=gather 면 이것만)
 *   [매달] 제안서 [매달] → 계약 → 달마다 받을 돈 → 여러 업체 한 번에 입금(D-1019 · CUSTWALK_ONLY=monthly 면 이것만)
 *   [통장] 은행 파일 → 받을 돈 입금 · 매출 · 비용 → 중간에 끊겨도 남은 것만 → 다시 넣어도 0(D-1020 · CUSTWALK_ONLY=bank 면 이것만 · 영수증으로 비용 적기 D-1071 도)
 *   [한 일] 매달 받는 고객 → 오늘 'n월 한 일 알리기' → 글 → 보냈어요(D-1021 · CUSTWALK_ONLY=news 면 이것만)
 *   [소개] 부탁 글 · 신청 주소 → 소개받은 분이 신청 → 누구 소개인지 → 감사 인사(D-1023 · CUSTWALK_ONLY=refer 면 이것만)
 *   [카톡] 카톡 대화 붙여 넣기 → 약속 · 서류 · 할 일 → 답이 끊겨도 한 벌 → 되돌리기(D-1031 · CUSTWALK_ONLY=kakao 면 이것만)
 *   [신청] 정책자금 신청 건을 손으로 적음 → 냈나요 → 결과 → 돈이 들어왔나요 → 성공보수 청구 문구 · 신청 건 없이 업무만 끝낸 곳(D-1032 · CUSTWALK_ONLY=apply 면 이것만)
 *   [첫 글] 내 분야 → 주제 · 내 고객의 관심 주제 → AI 완성 글 → 올렸어요 → 시작 길(D-1024 · CUSTWALK_ONLY=post 면 이것만)
 *   [계약 뒤] 계약 완료 → 업무 시작 → 완료 → 잔금 → 청구 문구 → 보고 → 재계약(D-1013 · CUSTWALK_ONLY=after 면 이것만)
 *   [기록] <폴더>/custwalk.json · custwalk.md(말 → 돌아온 것) · 사진
 *
 *   sudo node e2e/custwalk.mjs [사진 폴더]      (pg_ctlcluster 16 main start 먼저)
 */
import { chromium } from 'playwright'
import { spawn, execSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { openMkHomeMore } from './support/mkOpen.mjs'

const SHOTS = process.argv[2] ?? ''
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const ONLY = process.env.CUSTWALK_ONLY ?? '' // 'offer' | 'after' | 'first' | 'move' | 'screens' | 'say' — 비우면 모두
const REF = 'qawalk'
const PORT = Number(process.env.CUSTWALK_PORT ?? 4547)
const PGRST_PORT = Number(process.env.CUSTWALK_PGRST_PORT ?? 4546)
const E2E_DB = process.env.CUSTWALK_DB ?? 'axwalk'
const BASE = `http://localhost:${PORT}`
const OUT = 'dist-qa-custwalk'
const SECRET = 'e2e-local-jwt-secret-at-least-32-characters-long'
let pass = 0
let fail = 0
function check(name, ok, detail) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' — ' + (typeof detail === 'object' ? JSON.stringify(detail) : String(detail)).slice(0, 500)}`)
}

const OWNER = { id: '0e000000-0000-4000-8000-0000000000a1', email: 'owner@e2e.kr', password: 'owner-pass' }
const CUSTOMER = { id: '0e000000-0000-4000-8000-0000000000d1', email: 'customer@e2e.kr', password: 'customer-pass' }
const USERS = [OWNER, CUSTOMER]
/** 대표 작업공간에 심어 둔 글(e2e-pilot-db.sh) — 고객 화면 · 응답 어디에도 나오면 안 된다 */
const SECRETS = ['대표비밀', '김비밀', '111-22-33333', '010-1111-2222']
/** 고객에게 보이면 안 되는 운영자 말 · 영어 원문(D-676 ~ D-678) */
const OPERATOR_WORDS = /(service_role|SUPABASE|PostgREST|RLS|마이그레이션|운영 SQL|API 키|환경변수|대표 계정|Failed to fetch|TypeError|undefined|NaN|\[object Object\])/
/** 고객 계정 글에 쓰지 않는 것(D-565 — 모듈 · 판정 · 예상 금액) — 말에 대한 답에서 본다 */
const PRO_WORDS = /(정책자금 진단|고용지원금 계산|창업감면 판정|연구소 설립 가능성|예상 지원금|예상 금액|추천 기관)/

// ---------- DB · PostgREST ----------
execSync('bash scripts/db-local/e2e-pilot-db.sh', { stdio: 'ignore', env: { ...process.env, AXE2E_DB: E2E_DB } })
const sql = (q) => execSync(`su postgres -c "psql -At -q -d ${E2E_DB}"`, { input: q }).toString().trim()
sql(`insert into auth.users (id, email) values ('${CUSTOMER.id}', '${CUSTOMER.email}') on conflict do nothing`)
sql(readFileSync('supabase/manual/customer_provision.sql', 'utf8').replace('여기에_고객_이메일@example.com', CUSTOMER.email).replace("'고객 작업공간'", "'한빛경영컨설팅'"))
const CWS = sql(`select id from public.workspaces where owner_id = '${CUSTOMER.id}'`)
// 운영처럼 사용량 장부를 켠다(0022 설정 · 비밀값) — 고객 AI 는 장부가 있어야 열린다
const USAGE_SECRET = 'walk-usage-secret-32-characters-long!!'
sql(`insert into public.ai_usage_config (id, secret_hash, default_monthly_units) values (1, sha256(convert_to('${USAGE_SECRET}', 'UTF8')), 600) on conflict (id) do update set secret_hash = excluded.secret_hash, default_monthly_units = excluded.default_monthly_units`)
process.env.AI_USAGE_SECRET = USAGE_SECRET
check('준비: customer_provision.sql → 고객 작업공간 하나 · 업체 0 · audience = customer', CWS.length === 36 && sql(`select audience from public.os_access where user_id = '${CUSTOMER.id}'`) === 'customer' && sql(`select count(*) from public.operations_clients where workspace_id = '${CWS}'`) === '0', CWS)

let PGRST = process.env.POSTGREST_BIN ?? '.cache/postgrest/postgrest'
if (!existsSync(PGRST)) {
  mkdirSync('.cache/postgrest', { recursive: true })
  execSync('curl -sSL -o .cache/postgrest/p.tar.xz https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz && tar xf .cache/postgrest/p.tar.xz -C .cache/postgrest')
  PGRST = '.cache/postgrest/postgrest'
}
const pgrst = spawn(PGRST, [], {
  stdio: 'ignore',
  detached: true,
  env: { ...process.env, PGRST_DB_URI: `postgres://authenticator:e2e-local@127.0.0.1:5432/${E2E_DB}`, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: SECRET, PGRST_SERVER_PORT: String(PGRST_PORT), PGRST_DB_POOL: '5' },
})
if (!process.env.CUSTWALK_SKIP_BUILD) {
  execSync(`npx vite build --outDir ${OUT} --emptyOutDir`, {
    stdio: 'ignore',
    env: { ...process.env, VITE_DATA_MODE: 'supabase', VITE_SUPABASE_URL: `https://${REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'qa-anon' },
  })
}
const server = spawn('npx', ['vite', 'preview', '--outDir', OUT, '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true })
const stop = () => {
  for (const p of [server, pgrst]) {
    try {
      process.kill(-p.pid)
    } catch {
      /* 이미 꺼짐 */
    }
  }
}
for (let i = 0; i < 80; i += 1) {
  try {
    const [a, b] = await Promise.all([fetch(BASE), fetch(`http://127.0.0.1:${PGRST_PORT}/`)])
    if (a.ok && b.status < 500) break
  } catch {
    /* 아직 */
  }
  await new Promise((r) => setTimeout(r, 250))
}

// ---------- 로그인 흉내(서명한 JWT 는 PostgREST 가 검증한다) ----------
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
function jwt(u) {
  const h = b64({ alg: 'HS256', typ: 'JWT' })
  const p = b64({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp: 4102444800 })
  return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`
}
const meta = new Map([[CUSTOMER.id, { display_name: '박서연', job_title: '대표 컨설턴트' }]])
const userObj = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: meta.get(u.id) ?? {}, created_at: '2026-01-01T00:00:00Z' })
const sessionOf = (u) => ({ access_token: jwt(u), token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: `refresh-${u.id}`, user: userObj(u) })
const whoOf = (auth) => {
  const t = (auth ?? '').replace(/^Bearer /, '')
  return USERS.find((u) => jwt(u) === t) ?? null
}
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

// ---------- AI 도우미 서버 함수(진짜 api/ai-assist.js) — 권한 RPC 는 진짜 PostgREST · AI 회사만 가짜 ----------
const { default: assistHandler } = await import(pathToFileURL(path.resolve('api/ai-assist.js')).href)
Object.assign(process.env, { SUPABASE_URL: `https://${REF}.supabase.co`, SUPABASE_ANON_KEY: 'qa-anon', GEMINI_API_KEY: 'gem-walk-e2e-KEY', AI_ASSIST_RATE_PER_MIN: '200', AI_ASSIST_RATE_PER_HOUR: '2000' })
const aiCalls = [] // { sys, user }
/** 'off' 면 AI 회사가 꺼진 것처럼(잔액 부족) — AI 가 꺼져도 답이 비지 않는지 본다 */
let aiMode = 'on'
/** 이 답을 대신 준다(글 쓰기 단추처럼 다른 모양의 답을 받는 곳) */
let aiReply = null
const AI_ANSWER = { headline: '가짜 AI 답 — 서류부터 챙기세요', items: [{ title: '서류 받기', tag: '먼저', detail: '사업자등록증과 재무제표를 먼저 받으면 다음 일이 빨라요' }], next: ['오전에 전화'], caution: '' }
const realFetch = globalThis.fetch
globalThis.fetch = async (input, init = {}) => {
  const url = String(input)
  const h = init.headers ?? {}
  if (url.startsWith(`https://${REF}.supabase.co/auth/v1/user`)) {
    const u = whoOf(h.Authorization ?? h.authorization)
    return new Response(JSON.stringify(u ? { id: u.id } : {}), { status: u ? 200 : 401 })
  }
  if (url.startsWith(`https://${REF}.supabase.co/rest/v1/rpc/`)) {
    const fn = url.split('/rpc/')[1]
    return realFetch(`http://127.0.0.1:${PGRST_PORT}/rpc/${fn}`, { method: 'POST', headers: { Authorization: h.Authorization, 'Content-Type': 'application/json' }, body: init.body ?? '{}' })
  }
  if (url.includes('generativelanguage.googleapis.com')) {
    const body = JSON.parse(String(init.body ?? '{}'))
    aiCalls.push({ sys: String(body.systemInstruction?.parts?.[0]?.text ?? ''), user: String(body.contents?.[0]?.parts?.map((x) => x.text ?? '').join('\n') ?? '') })
    if (aiMode === 'off') return new Response(JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota, please check your plan and billing details.' } }), { status: 429 })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(aiReply ?? AI_ANSWER) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 120 } }), { status: 200 })
  }
  if (url.includes('api.anthropic.com') || url.includes('api.openai.com')) return new Response('{}', { status: 500 })
  return realFetch(input, init)
}
function mkRes() {
  const r = { statusCode: 200, raw: '', body: {}, setHeader() {}, end(b) { r.raw = b ?? ''; try { r.body = JSON.parse(r.raw) } catch { r.body = {} } } }
  return r
}
async function assistRoute(r) {
  const req = r.request()
  const u = new URL(req.url())
  const res = mkRes()
  await assistHandler({ method: req.method(), url: u.pathname + u.search, headers: { authorization: req.headers()['authorization'] ?? '' }, body: req.postData() ?? undefined }, res)
  return r.fulfill({ status: res.statusCode, contentType: 'application/json', body: res.raw })
}

async function route(r) {
  const req = r.request()
  const url = new URL(req.url())
  const p = decodeURIComponent(url.pathname)
  const method = req.method()
  const headers = req.headers()
  if (p === '/auth/v1/token') {
    const body = JSON.parse(req.postData() ?? '{}')
    const u = url.searchParams.get('grant_type') === 'refresh_token' ? USERS.find((x) => `refresh-${x.id}` === body.refresh_token) : USERS.find((x) => x.email === body.email && x.password === body.password)
    if (!u) return r.fulfill(json({ error: 'invalid_grant', error_description: 'Invalid login credentials' }, 400))
    return r.fulfill(json(sessionOf(u)))
  }
  if (p === '/auth/v1/user') {
    const u = whoOf(headers['authorization'])
    if (!u) return r.fulfill(json({ msg: 'no' }, 401))
    if (method === 'PUT') {
      const body = JSON.parse(req.postData() ?? '{}')
      if (body.data) meta.set(u.id, { ...(meta.get(u.id) ?? {}), ...body.data })
      if (typeof body.password === 'string') pwPuts.push(u.email)
    }
    return r.fulfill(json(userObj(u)))
  }
  if (p === '/auth/v1/logout') return r.fulfill({ status: 204, body: '' })
  if (p.startsWith('/storage/v1/')) {
    if (method === 'POST' && p.startsWith('/storage/v1/object/sign/')) return r.fulfill(json({ signedURL: `/object/sign/x?token=t` }))
    if (method === 'POST' && p.startsWith('/storage/v1/object/')) return r.fulfill(json({ Key: p.slice('/storage/v1/object/'.length) }))
    return r.fulfill(json([]))
  }
  if (p.startsWith('/rest/v1/')) {
    const fwd = { ...headers }
    delete fwd['host']
    if (!whoOf(fwd['authorization'])) delete fwd['authorization']
    const target = `http://127.0.0.1:${PGRST_PORT}${p.slice('/rest/v1'.length)}${url.search}`
    let res
    let body
    try {
      res = await r.fetch({ url: target, headers: fwd })
      body = await res.text()
    } catch {
      return r.abort().catch(() => {})
    }
    restBodies.push(body)
    return r.fulfill({ status: res.status(), headers: { ...res.headers(), 'access-control-allow-origin': '*' }, body }).catch(() => {})
  }
  return r.fulfill(json([]))
}
let restBodies = []
/** 비밀번호 바꾸기 요청(로그인 서버 흉내가 받은 것) */
const pwPuts = []

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } })
const errors = []
const report = { screens: [], says: [] }

async function newPage(viewport) {
  const ctx = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul', ...(viewport.width < 600 ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) })
  await ctx.route(`https://${REF}.supabase.co/**`, route)
  await ctx.route('**/api/ai-assist**', assistRoute)
  // 가짜 받아 적기는 쓰지 않는다 — 말은 글로 넣는다(길잡이는 같다)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${page.url()} :: ${String(e).slice(0, 300)}`))
  page.on('console', (m) => {
    // 'Estimating resolution as n' 은 글자 인식 부품이 남기는 안내 줄이다(오류 아님 · 영수증 걸음)
    if (m.type() === 'error' && !/favicon|ERR_FAILED|net::|Failed to load resource|^Estimating resolution as \d+/.test(m.text())) errors.push(`${page.url()} :: console ${m.text().slice(0, 300)}`)
  })
  return { ctx, page }
}
async function login(page, u) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.getByLabel('이메일').fill(u.email)
  await page.getByLabel('비밀번호').fill(u.password)
  await page.getByRole('button', { name: /^로그인/ }).click()
  await page.waitForURL((x) => !x.pathname.startsWith('/login'), { timeout: 15000 }).catch(() => {})
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(900)
}
const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const mainText = (page) => page.evaluate(() => (document.querySelector('main') ?? document.body).innerText)
const bodyText = (page) => page.locator('body').innerText().catch(() => '')
const leaked = (t) => SECRETS.filter((s) => t.includes(s))

/** 고객 작업공간에 '몇 주 쓴' 자료를 넣는다 — 업체 4곳(계약 2 · 잠재 2) · 받을 돈 · 부탁한 서류 · 할 일 */
function seedCustomerData() {
  const fee = (id, kind, label, amount, due, received) => `jsonb_build_object('id', '${id}', 'serviceKey', null, 'kind', '${kind}', 'label', '${label}', 'amount', ${amount}, 'agentFee', null, 'agentName', '', 'agentPaidAt', null, 'dueDate', (current_date + ${due})::text, 'receivedAt', ${received === null ? 'null' : `(current_date + ${received})::text`}, 'note', '')`
  const sales = (stage) => `jsonb_build_object('stage', '${stage}', 'source', '소개', 'referrer', '', 'interests', jsonb_build_array(), 'concern', '', 'expectedFee', null, 'history', jsonb_build_array())`
  const contract = (ago) => `jsonb_build_object('signedAt', (current_date - ${ago})::text, 'kind', 'cash', 'cashAmount', 8800000, 'policies', jsonb_build_array(), 'note', '')`
  sql(`
insert into public.operations_clients (id, workspace_id, company_name, status, next_action, next_action_due_date, payload, created_at, updated_at) values
 ('cw-hansol', '${CWS}', '한솔테크(주)', 'active', '2차 미팅 — 재무제표 같이 보기', current_date + 1,
   jsonb_build_object('representativeName', '김민수', 'contactName', '김민수', 'contactPhone', '010-2345-6789', 'businessNumber', '123-45-67890', 'industry', '금속 가공 제조', 'businessAddress', '경기 화성시 팔탄면 공단로 12', 'employeeCount', '18명',
     'contract', ${contract(40)}, 'sales', ${sales('contracted')},
     'documents', jsonb_build_object('businessRegistration', jsonb_build_object('received', true, 'issuedAt', (current_date - 20)::text, 'fileName', '한솔테크_사업자등록증.pdf', 'fileSize', 1200)),
     'fees', jsonb_build_array(${fee('f1', 'deposit', '착수금', 3300000, -30, -29)}, ${fee('f2', 'success', '잔금', 5500000, -2, null)})),
   current_date - 45, now()),
 ('cw-daum', '${CWS}', '다움에너지', 'active', '', null,
   jsonb_build_object('representativeName', '이서준', 'contactName', '이서준', 'contactPhone', '010-3456-7890', 'industry', '태양광 시공', 'businessAddress', '충남 천안시 서북구 직산읍 4산단로 8', 'employeeCount', '9명',
     'contract', ${contract(10)}, 'sales', ${sales('contracted')},
     'fees', jsonb_build_array(${fee('f1', 'deposit', '계약금', 2200000, 5, null)})),
   current_date - 12, now()),
 ('cw-seon', '${CWS}', '선한식품', 'waiting', '첫 미팅', current_date + 3,
   jsonb_build_object('representativeName', '박지영', 'contactName', '박지영', 'contactPhone', '010-4567-8901', 'industry', '식품 제조', 'businessAddress', '전북 전주시 덕진구 팔복로 30', 'sales', ${sales('m1sched')}),
   current_date - 3, now()),
 ('cw-wooil', '${CWS}', '우일산업', 'waiting', '', null,
   jsonb_build_object('representativeName', '최현우', 'contactName', '최현우', 'contactPhone', '010-5678-9012', 'industry', '플라스틱 사출', 'businessAddress', '경남 김해시 진영읍 본산로 5', 'sales', ${sales('lead')}),
   current_date - 1, now());
insert into public.ops_journal_entries (workspace_id, owner_id, entry_date, entry_type, content, client_id, due_date) values
 ('${CWS}', '${CUSTOMER.id}', current_date, 'follow_up', '한솔테크 잔금 청구 전화', 'cw-hansol', current_date),
 ('${CWS}', '${CUSTOMER.id}', current_date, 'follow_up', '블로그 글 하나 올리기', null, current_date),
 ('${CWS}', '${CUSTOMER.id}', current_date - 3, 'follow_up', '다움에너지 계약서 스캔 보내기', 'cw-daum', current_date - 1),
 ('${CWS}', '${CUSTOMER.id}', current_date, 'follow_up', '선한식품 미팅 자료 준비', 'cw-seon', current_date + 2),
 ('${CWS}', '${CUSTOMER.id}', current_date - 1, 'note', '한솔테크 대표님 통화 — 재무제표는 세무사에게 받아서 보내 주기로', 'cw-hansol', null);
`)
}

/** 오늘 대화창에 한 마디 — 무엇이 돌아왔는지(판 · 답 · 화면 이동 · 알림 · 창). 어느 칸이 달라졌는지로 종류를 가린다 */
async function sayOnHome(page, text) {
  if (!new URL(page.url()).pathname.match(/^\/$/)) {
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
  }
  const ask = page.getByTestId('home-ask')
  await ask.waitFor({ timeout: 10000 })
  const input = page.getByTestId('home-ask-input')
  if (!(await input.isVisible().catch(() => false))) {
    // 평소 한 줄(U2) — 눌러 펼친다
    await ask.click({ position: { x: 40, y: 20 } }).catch(() => {})
    await input.waitFor({ timeout: 5000 }).catch(() => {})
  }
  const snap = () =>
    page.evaluate(() => {
      const t = (sel) => [...document.querySelectorAll(sel)].map((n) => n.innerText.trim()).join(' ⏎⏎ ')
      const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
      const lastRun = runs[runs.length - 1]
      return {
        url: location.pathname + location.search,
        run: lastRun ? `${runs.length}#${lastRun.innerText.trim()}` : '',
        runKind: lastRun?.querySelector('[data-testid="cmd-result"]')?.getAttribute('data-kind') ?? '',
        quick: t('[data-testid="home-quick"]'),
        quickKind: document.querySelector('[data-testid="home-quick-card"]')?.getAttribute('data-kind') ?? '',
        act: t('[data-testid="home-act"]'),
        todo: t('[data-testid="home-ask-cmd"]') + t('[data-testid="home-ask-edit"], [data-testid="todo-edit-card"]'),
        turn: t('[data-testid="home-ask-turn"]'),
        source: t('[data-testid="home-ask-source"]'),
        pinned: t('[data-testid="home-ask-pinned"]'),
        toast: [...document.querySelectorAll('[data-testid="toast-stack"] [role="status"]')].map((n) => n.innerText).join(' | '),
        dialog: [...document.querySelectorAll('[role="dialog"]')].map((n) => (n.getAttribute('aria-label') ?? '') + ' :: ' + n.innerText.slice(0, 200)).join(' | '),
        whole: document.querySelector('[data-testid="home-ask"]')?.innerText ?? '',
        busy: !!document.querySelector('[data-testid="home-ask"] [data-testid="typing-bubble"], [data-testid="home-quick"][data-busy="1"], [data-testid="home-ask"] [aria-busy="true"]'),
      }
    })
  const before = await snap()
  const aiBefore = aiCalls.length
  await input.fill(text)
  await page.getByTestId('home-ask-send').click()
  // 달라질 때까지(9초) → 멎을 때까지(같은 모양이 0.9초)
  let cur = before
  const t0 = Date.now()
  let lastChange = 0
  let prevKey = JSON.stringify(before)
  let changed = false
  while (Date.now() - t0 < 9000) {
    await page.waitForTimeout(300)
    cur = await snap().catch(() => cur)
    const key = JSON.stringify(cur)
    if (key !== prevKey) {
      changed = true
      lastChange = Date.now()
      prevKey = key
    } else if (changed && !cur.busy && Date.now() - lastChange > 900) break
  }
  const moved = cur.url !== before.url
  let kind = ''
  let got = ''
  if (moved) kind = 'open'
  else if (cur.quick !== before.quick && cur.quick) [kind, got] = [`quick:${cur.quickKind}`, cur.quick]
  else if (cur.act !== before.act && cur.act) [kind, got] = ['act', cur.act]
  else if (cur.todo !== before.todo && cur.todo) [kind, got] = ['todo', cur.todo]
  else if (cur.run !== before.run && cur.run) [kind, got] = [`run:${cur.runKind}`, cur.run.replace(/^\d+#/, '')]
  else if (cur.turn !== before.turn && cur.turn) [kind, got] = [`turn${/규칙/.test(cur.source) ? '(규칙)' : ''}`, cur.turn]
  else if (cur.whole !== before.whole) [kind, got] = ['?', cur.whole.slice(-400)]
  return { q: text, moved, url: cur.url, kind, fresh: got.replace(/\n+/g, ' ⏎ ').slice(0, 900), full: got.replace(/\n+/g, ' ⏎ ').slice(0, 6000), source: cur.source.slice(0, 160), pinned: cur.pinned.slice(0, 160), toast: cur.toast === before.toast ? '' : cur.toast, dialog: cur.dialog === before.dialog ? '' : cur.dialog, ai: aiCalls.length - aiBefore, changed: changed || moved }
}

try {
  // ============================== 0. 제안서 한 장 — 상담 → 제안서 → 반응 → 계약 → 추가 제안(D-1012 · npm run qa:offersheet) ==============================
  if (ONLY === '' || ONLY === 'offer') {
  sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', 'cw-offer', '두레정밀(주)', 'waiting', '첫 미팅 · 오후 2시', current_date - 1, '{"representativeName":"정하늘","contactPhone":"010-6789-0123","industry":"정밀 가공","sales":{"stage":"m1sched","source":"소개","referrer":"","interests":[],"concern":"","expectedFee":null,"history":[]}}'::jsonb)`)
  const day = (n) => sql(`select to_char((now() at time zone 'Asia/Seoul')::date + ${n}, 'YYYY-MM-DD')`)
  const rec = (q) => sql(`select ${q} from public.operations_clients where id='cw-offer'`)
  const jr = (key) => JSON.parse(sql(`select coalesce(json_agg(json_build_object('c', content, 'due', due_date, 'done', completed) order by created_at), '[]') from public.ops_journal_entries where client_id='cw-offer' and service_key='${key}'`) || '[]')
  const { ctx, page } = await newPage({ width: 1440, height: 1000 })
  await login(page, CUSTOMER)
  page.setDefaultTimeout(8000)
  const shot = async (n, full = false) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: full }).catch(() => {})
  const go = async (u) => { await page.goto(BASE + u, { waitUntil: 'networkidle' }); await page.waitForTimeout(600) }
  const T = (id) => page.getByTestId(id)
  const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ')
  await page.evaluate(() => { window.__printed = 0 })
  await page.addInitScript(() => { window.__printed = 0; window.print = () => { window.__printed += 1 }; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t } }, configurable: true }) })

  // 1. 다녀온 상담 결과 — 들은 말
  await go('/ops/clients/cw-offer?appt=1')
  const dlg = page.getByRole('dialog').last()
  await dlg.getByText('했어요', { exact: true }).first().click()
  await dlg.locator('textarea').first().fill('대표님이 청년 2명 뽑을 계획이라고 하심. 작년 매출 23억, 직원 14명. 재무제표 보내 주시기로. 가지급금이 있어서 정리하고 싶다고 하심.')
  await page.waitForTimeout(900)
  await dlg.getByRole('button', { name: '기록하기' }).last().click()
  await page.waitForTimeout(1500)

  // 1차 미팅 준비 — 지원사업은 닫힌 기능이라 업종 · 설립일 · 주소가 다 있어도 '이야기할 지원사업' 이 없다(D-1097 — 받아 온 공고가 비어도 표의 사업이 새어 나왔다)
  sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', 'cw-season', '가람정공(주)', 'waiting', '1차 미팅 · 오후 2시', current_date + 1, '{"representativeName":"오가람","industry":"금속가공 제조업","businessItem":"정밀 부품","establishedAt":"2022-05-10","businessAddress":"경기도 화성시 동탄대로 1","employeeCount":"18명","sales":{"stage":"m1sched","source":"소개","referrer":"","interests":[],"concern":"","expectedFee":null,"history":[]}}'::jsonb)`)
  await go('/sales/meeting?client=cw-season')
  await page.waitForTimeout(800)
  await shot('o0-first-meeting', true)
  check("제안0 1차 미팅 준비 — '이야기할 지원사업' · '미리 준비할 사업' 0", /가람정공/.test(await mainText(page)) && (await T('meeting-grants').count()) === 0 && !/이야기할 지원사업|미리 준비할 사업/.test(await mainText(page)), (await mainText(page)).slice(0, 900))
  sql("delete from public.operations_clients where id='cw-season'")

  // 2. 미팅 준비 — 제안서로
  await go('/sales/meeting?client=cw-offer')
  await shot('o1-meeting', true)
  const m = await mainText(page)
  check('제안1 미팅 준비 — 상담 때 말씀하신 것 · [제안서 만들기] · 눌러도 안 열리던 말하기 대본 단추 0 · 크레탑 0', /상담 때 말씀하신 것 · [^\n]*청년 채용 계획/.test(m) && (await T('meeting-offer').count()) === 1 && (await T('meeting-talk').count()) === 0 && !/크레탑/.test(m), m.slice(0, 900))
  await T('meeting-offer').click()
  await T('offer-sheet').waitFor({ timeout: 8000 })
  await shot('o2-step1')
  const on1 = await T('offer-heard-chip').evaluateAll((l) => l.filter((x) => x.getAttribute('aria-pressed') === 'true').map((x) => x.textContent.replace(/^✓\s*/, '')))
  check('제안2 1/4 — 들은 말이 켜진 채', on1.includes('청년 채용 계획') && on1.includes('가지급금'), on1)
  await T('offer-next').click()
  await shot('o3-step2')
  const c2 = await T('offer-line-chip').allInnerTexts()
  check('제안3 2/4 — 들은 말과 맞는 이름이 앞에 · 아직 안 고르면 다음으로 못 감', /고용지원금/.test(c2.slice(0, 2).join()) && (await T('offer-next').isDisabled()), c2)
  await T('offer-line-chip').filter({ hasText: '고용지원금' }).first().click()
  // [넣기] 를 안 누르고 창을 닫았다 열어도 · [다음] 을 눌러도 적은 글이 들어간다
  await T('offer-line-input').fill('취업규칙 정비')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await T('meeting-offer').click()
  await T('offer-next').click()
  check('제안3b 적다 만 글은 닫았다 열어도 남는다', (await T('offer-line-input').inputValue()) === '취업규칙 정비', await T('offer-line-input').inputValue())
  await T('offer-next').click()
  await T('offer-scope').first().fill('청년 2명 채용 전 요건 확인 · 신청')
  await T('offer-fee').nth(0).fill('150')
  await T('offer-fee').nth(1).fill('200')
  // D-1126 '얼마나 걸려요?' — 앞서 끝낸 기록이 없으면 기록 이야기 없이 칸만
  check('제안3c 걸리는 기간 칸 · 끝낸 적 없는 일이면 앞선 기록 이야기 0', (await T('offer-span').count()) === 2 && (await T('offer-past').count()) === 0)
  await T('offer-span').nth(1).fill('3주')
  await T('offer-term-chip').first().click()
  await shot('o4-step3')
  check('제안4 3/4 — 합계', (await flat(T('offer-sum'))) === '350만원', await flat(T('offer-sum')))
  await T('offer-save').click()
  await T('offer-preview').waitFor({ timeout: 8000 })
  await shot('o5-step4')
  const pv = await flat(T('offer-preview'))
  const p1 = JSON.parse(rec("coalesce(payload->'sales'->'proposal','null')"))
  check('제안5 저장 → 종이 — 말씀하신 것 · 항목 · 금액 · 합계 · 보내 주실 자료 · 보낸 사람 · 서버에 저장', /두레정밀\(주\) 제안서/.test(pv) && /청년 채용 계획/.test(pv) && /취업규칙 정비 200만원/.test(pv) && /350만원/.test(pv) && p1?.status === '제안서 작성' && p1.lines.length === 2 && p1.feeManwon === 350, { pv, p1 })
  check('제안5b 종이에 걸리는 기간 · 서버에 저장', /걸리는 기간 3주/.test(pv) && p1.lines[1].span === '3주' && !p1.lines[0].span, { pv, l: p1.lines })
  check('제안6 종이에 판정 · 예상 · 모듈 글 0', !/판정|예상|모듈|가능성/.test(pv), pv)
  check('제안7 저장만으로는 할 일 0', jr('pitch:offer').length === 0)
  await T('offer-copy').click()
  await page.waitForTimeout(1200)
  const copied = await page.evaluate(() => window.__copied ?? '')
  await T('offer-print-button').click()
  await page.waitForTimeout(1200)
  const j1 = jr('pitch:offer')
  check(`제안8 복사 · 인쇄 — 3일 뒤(${day(3)}) 반응 확인 한 줄(두 번 눌러도 한 줄 · 금액 0)`, copied.includes('취업규칙 정비') && (await page.evaluate(() => window.__printed)) === 1 && j1.length === 1 && j1[0].due === day(3) && j1[0].c === '영업 제안 반응 확인 — 제안: 고용지원금 · 취업규칙 정비', { copied, j1 })
  // 종이 모양(PDF)
  if (SHOTS) await page.pdf({ path: `${SHOTS}/offer.pdf`, format: 'A4', printBackground: true })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  check('제안9 닫으면 미팅 준비에 만든 제안서 한 줄', /350만원/.test(await mainText(page)) && /제안서 보기/.test(await mainText(page)))
  await T('meeting-offer').click()
  await T('offer-sheet').waitFor()
  check('제안10 다시 열면 저장된 종이부터', (await T('offer-sheet').getAttribute('data-step')) === '4')
  // D-1124 경리 담당이 견적서를 달라고 하면 — 같은 항목 · 금액으로 · 반응 확인 할 일은 그대로 한 줄 · 그 회사 정보 줄에 우리(대표) 것이 섞이지 않는다
  await T('offer-quote').click()
  await T('bill-pick').waitFor({ timeout: 8000 })
  const bl = await page.getByTestId('bill-line').evaluateAll((els) => els.map((e) => `${e.dataset.on}|${e.innerText.replace(/\s+/g, ' ')}`))
  await T('bill-vat-excl').click()
  await T('bill-next').click()
  await T('bill-preview').waitFor({ timeout: 8000 })
  const bsvg = decodeURIComponent((await T('bill-preview').getAttribute('src')) ?? '')
  await T('bill-copy').click()
  await page.waitForTimeout(1500)
  await shot('o5-quote')
  const act = rec("coalesce((select count(*)::text from jsonb_array_elements(coalesce(payload->'activity','[]'::jsonb)) a where a->>'text' like '견적서%'),'0')")
  check('제안10-1 [견적서로 뽑기] — 제안한 일 · 금액 그대로 · 부가세 나눔 · 할 일은 한 줄 그대로 · 활동 기록 한 줄 · 대표 회사 정보 0', bl.length === 2 && bl[1].includes('취업규칙 정비') && /3,850,000원/.test(bsvg) && /두레정밀\(주\)/.test(bsvg) && !/미래AI랩|미래에이아이랩/.test(bsvg) && jr('pitch:offer').length === 1 && act.trim() === '1' && (await page.evaluate(() => window.__copied ?? '')).includes('견적 내용을 보내 드립니다'), { bl, act, n: jr('pitch:offer').length, c: await page.evaluate(() => window.__copied ?? '') })
  await page.keyboard.press('Escape')

  // 3. 3일 뒤 — 오늘 할 일에서 반응
  sql(`update public.ops_journal_entries set due_date=(now() at time zone 'Asia/Seoul')::date where client_id='cw-offer' and service_key='pitch:offer'`)
  await go('/')
  await shot('o6-today', true)
  const row = page.getByText('영업 제안 반응 확인', { exact: false }).first()
  await row.scrollIntoViewIfNeeded().catch(() => {})
  await row.click()
  await page.waitForTimeout(500)
  await shot('o7-todo')
  const rb = page.getByRole('button', { name: '반응 남기기' }).first()
  check('제안11 오늘 할 일을 누르면 [반응 남기기]', (await rb.count()) === 1)
  await rb.click()
  await page.waitForTimeout(400)
  await shot('o8-reply')
  const rs = await flat(page.getByRole('dialog').last())
  check('제안12 반응 창 — 무엇을 제안했는지(드렸다고 단정하지 않음)', /제안서\((?:오늘|\d+\/\d+) 만듦\)/.test(rs) && /고용지원금/.test(rs), rs)
  await page.getByRole('dialog').last().getByText('관심 있음', { exact: false }).first().click()
  await page.getByRole('dialog').last().getByRole('button', { name: /저장|기록/ }).last().click()
  await page.waitForTimeout(1500)
  await shot('o9-yes')
  const ys = await flat(page.getByRole('dialog').last())
  check('제안13 관심 있음 → 계약으로 잇는 창 · 닫힌 화면 안내 0', /계약 완료 창 열기/.test(ys) && !/맞춤 추천/.test(ys) && jr('pitch:offer').every((x) => x.done) && jr('pitch:reply').length === 1, { ys, r: jr('pitch:reply') })
  await T('pitch-yes-open-close').click()
  await page.waitForTimeout(1500)
  await shot('o10-contract')
  const cs = page.getByRole('dialog').last()
  const labels = await cs.locator('input[aria-label^="수금 항목"]').evaluateAll((l) => l.map((x) => x.value))
  check('제안14 계약 완료 창 — 제안서 항목 · 금액 그대로', labels.join('|') === '고용지원금|1,500,000|취업규칙 정비|2,000,000', labels)
  const goals = await flat(T('contract-close-goals'))
  check('제안14b 제안서에 적은 기간으로 목표일', /취업규칙 정비 \d+월 \d+일/.test(goals) && !/고용지원금 \d+월/.test(goals), goals)
  await cs.getByRole('button', { name: /계약 완료|저장/ }).last().click()
  await page.waitForTimeout(1800)
  await shot('o11-after')
  const due = JSON.parse(rec("coalesce((select json_agg(json_build_array(v->>'dueDate', v->>'told')) from jsonb_each(payload->'services') as e(k, v) where v->>'status'='in_progress' and coalesce(v->>'told','') <> ''),'[]')"))
  check('제안15b 저장하면 그 업무의 목표일이 된다(적은 일만)', due.length === 1 && due[0][0] === due[0][1] && /^\d{4}-\d{2}-\d{2}$/.test(due[0][0]), due)
  const f = JSON.parse(rec("payload->'fees'"))
  check('제안15 저장 — 받을 돈 두 줄 · 계약 고객 · 제안은 계약 완료', f.length === 2 && f.reduce((s, x) => s + x.amount, 0) === 3_500_000 && rec('status') === 'active' && rec("payload->'sales'->'proposal'->>'status'") === '계약 완료', { f, st: rec('status') })
  // 4. 추가 제안
  await go('/ops/clients/cw-offer?tab=smart')
  await shot('o12-smart', true)
  check('제안16 계약한 업체 — 맞춤 추천에 [추가 제안서]', /추가 제안서/.test(await mainText(page)))
  await T('smart-offer').click()
  await T('offer-sheet').waitFor()
  check('제안17 새 제안서는 처음부터(지난 제안 항목이 켜져 있지 않다)', (await T('offer-sheet').getAttribute('data-step')) === '1')
  await page.keyboard.press('Escape')
  // 이 기기에 쓰다 만 글이 있는데 그 뒤 다른 곳에서 저장 · 계약 — 지금 것을 먼저 보이고, 쓰던 글은 누르면(지금 고치던 글과 자리를 바꿔 둘 다 남는다)
  await page.evaluate(() => sessionStorage.setItem('axmvp.draft.offer.cw-offer', JSON.stringify({ heard: ['옛 글'], lines: [{ name: '옛 항목', scope: '', fee: '10' }], terms: '', base: 'x' })))
  await go('/ops/clients/cw-offer?offer=1')
  await T('offer-sheet').waitFor()
  await T('offer-heard-input').fill('지금 적던 글')
  const st1 = await flat(T('offer-stale'))
  await T('offer-stale').getByRole('button', { name: '쓰던 글 열기' }).click()
  const st2 = await flat(T('offer-sheet'))
  await T('offer-stale').getByRole('button', { name: '쓰던 글 열기' }).click()
  const back = await T('offer-heard-input').inputValue()
  await T('offer-stale').getByRole('button', { name: '지우기' }).click()
  await T('offer-heard-input').fill('')
  check('제안19b 쓰다 만 글 — 알리고 · 열면 그 글 · 다시 바꾸면 지금 적던 글 · 지우면 줄이 없어짐', /쓰다 만 글이 있어요/.test(st1) && /옛 글/.test(st2) && back === '지금 적던 글' && (await T('offer-stale').count()) === 0, { st1, st2, back })
  await page.evaluate(() => sessionStorage.removeItem('axmvp.draft.offer.cw-offer'))
  // 이듬해 같은 일을 금액만 바꿔 다시 — 계약했던 금액은 지난 제안으로 · 받을 돈은 따로 · 받을 날은 오늘부터
  sql(`update public.operations_clients set payload=jsonb_set(payload, '{contract,signedAt}', '"2026-01-10"') where id='cw-offer'`)
  await go('/ops/clients/cw-offer?offer=1')
  await T('offer-sheet').waitFor()
  await T('offer-next').click()
  await T('offer-line-chip').filter({ hasText: '고용지원금' }).first().click()
  await T('offer-next').click()
  check('제안20 앞서 쓴 금액 · 글은 알리고 이어 채운다', (await T('offer-fee').first().inputValue()) === '150' && /앞서 쓴 금액이에요/.test(await flat(T('offer-sheet'))), await flat(T('offer-sheet')))
  await T('offer-fee').first().fill('500')
  await T('offer-term-chip').nth(1).click()
  // D-1058 먼저 함께한 분의 후기 — 허락한 것만 · 이름 가려 · 다른 제안서에
  sql(`insert into public.operations_clients (workspace_id, id, company_name, status, payload) values ('${CWS}', 'cw-voice', '푸른식품(주)', 'active', '{"representativeName":"한푸름","industry":"식품 제조","businessAddress":"경기 안산시 1","contract":{"signedAt":"2026-03-02"},"reviews":[{"id":"rv-ok","at":"2026-12-01","text":"푸른식품 직원들도 편하게 일했어요. 한푸름 대표가 추천합니다.","use":"hidden"},{"id":"rv-no","at":"2026-12-02","text":"아직 여쭙지 않은 말이에요.","use":"no"}]}')`)
  await T('offer-save').click()
  await T('offer-preview').waitFor()
  await go('/ops/clients/cw-offer?offer=1')
  await T('offer-sheet').waitFor()
  await T('offer-edit').click()
  await T('offer-next').click()
  await T('offer-voices-open').click()
  check('제안20b 받은 후기 — 허락한 것만 · 이름 가려', (await T('offer-voice').count()) === 1 && !/푸른식품|한푸름|여쭙지/.test(await flat(T('offer-voices'))), await flat(T('offer-voices')))
  await T('offer-voice').first().click()
  await T('offer-save').click()
  await T('offer-preview').waitFor()
  await shot('o12b-voice')
  check('제안20c 종이에 후기 · 서버에는 자리만', /저희 회사 직원들도 편하게/.test(await flat(T('offer-preview').getByTestId('offer-doc-voices'))) && !/푸른식품|한푸름/.test(await flat(T('offer-preview').getByTestId('offer-doc-voices'))) && /cw-voice\/rv-ok/.test(rec("payload->'sales'->'proposal'->>'voices'")) && !/편하게 일했어요/.test(rec("payload->'sales'::text")), [await flat(T('offer-preview').getByTestId('offer-doc-voices')), rec("payload->'sales'->'proposal'->>'voices'")])
  // D-1099 함께한 결과 — 이 작업공간 기록에서 센 것만 · 종이에 고른 줄 · 서버에는 열쇠만
  sql(`update public.operations_clients set payload=payload || '{"fundingApplications":[{"id":"fa1","programName":"초기창업패키지","institution":"","status":"selected","noticeId":"n1","docs":[],"applyDueDate":"","note":"","createdAt":"2026-10-01T00:00:00Z","updatedAt":"2026-10-01T00:00:00Z"}],"services":{"venture":{"status":"done","completedAt":"2026-11-01T00:00:00Z"}}}'::jsonb where id='cw-voice'`)
  await go('/ops/clients/cw-offer?offer=1')
  await T('offer-sheet').waitFor()
  await T('offer-edit').click()
  await T('offer-next').click()
  await T('offer-track-open').click()
  const track = await flat(T('offer-track'))
  check('제안20e 함께한 결과 — 선정 1곳 · 벤처인증 1곳 · 대표 작업공간 것은 세지 않는다', /정부 지원사업 선정 — 함께한 회사 1곳/.test(track) && /벤처인증 — 함께한 회사 1곳/.test(track), track)
  await T('offer-track-item').first().click()
  await shot('o12c-track')
  await T('offer-save').click()
  await T('offer-preview').waitFor()
  check('제안20f 종이에 함께한 결과 · 회사 이름 0 · 서버에는 열쇠만', /정부 지원사업 선정 — 함께한 회사 1곳/.test(await flat(T('offer-preview').getByTestId('offer-doc-results'))) && !/푸른식품/.test(await flat(T('offer-preview'))) && /grant/.test(sql(`select payload->'sales'->'proposal'->'results' from public.operations_clients where id='cw-offer'`)), await flat(T('offer-preview')))
  sql(`update public.operations_clients set payload=jsonb_set(payload, '{reviews,0,use}', '"no"') where id='cw-voice'`)
  await go('/ops/clients/cw-offer?offer=1')
  await T('offer-preview').waitFor()
  check('제안20d 허락을 거두면 저장된 제안서에서도 빠진다', (await T('offer-doc-voices').count()) === 0)
  sql(`delete from public.operations_clients where id='cw-voice'`)
  await T('offer-contract').click()
  await T('contract-close').waitFor({ timeout: 8000 })
  await page.waitForTimeout(500)
  await shot('o13-addon')
  const cc = await flat(T('contract-close'))
  const feeCells = await T('contract-close').locator('input[aria-label^="수금 항목"]').evaluateAll((l) => l.map((x) => x.value))
  check('제안21 추가 계약 창 — 새 금액 500만원(절반 · 절반으로 나눠) · 처음 계약일 그대로 · 나눠 받기로 한 조건 · 받을 날은 오늘부터', feeCells.join('|') === '고용지원금 계약금|2,500,000|고용지원금 잔금|2,500,000' && /추가 계약이에요/.test(cc) && /계약할 때 절반/.test(cc) && /오늘부터 7일 뒤/.test(cc), cc)
  await T('contract-close-save').click()
  await page.waitForTimeout(1800)
  const f2 = JSON.parse(rec("payload->'fees'"))
  const past = JSON.parse(rec("coalesce(payload->'sales'->'pastProposals','[]')"))
  check('제안22 추가 계약 저장 — 받을 돈 네 줄(850만원) · 첫 계약 제안(350만원)은 지난 제안으로', f2.length === 4 && f2.reduce((x, y) => x + y.amount, 0) === 8_500_000 && past.some((x) => x.status === '계약 완료' && x.feeManwon === 350), { f2: f2.map((x) => [x.label, x.amount]), past })
  // 5. D-1119 비용 때문에 멈춘 곳 — 꼭 할 일만 남겨 작게 다시 → 계약 창에서 '원하시면' 을 켠다
  const smallSales = { stage: 'hold', interests: [], source: '', referrer: '', stopWhy: { picks: ['cost'], note: '', at: new Date().toISOString() }, proposal: { packages: ['고용지원금', '벤처인증'], feeManwon: 350, status: '보류', at: day(-20), monthly: null, lines: [{ name: '고용지원금', scope: '청년 채용 전 요건 확인', fee: 150 }, { name: '벤처인증', scope: '신청서 점검', fee: 200 }] } }
  sql(`insert into public.operations_clients (workspace_id, id, company_name, status, payload) values ('${CWS}', 'cw-small', '작은출발', 'waiting', $q$${JSON.stringify({ sales: smallSales, contactPhone: '010-2222-3333', representativeName: '김작은' })}$q$::jsonb)`)
  await go('/ops/clients/cw-small')
  if (!(await T('stop-lighter').isVisible())) await page.getByRole('button', { name: /^더 보기/ }).last().click()
  await T('stop-lighter').scrollIntoViewIfNeeded()
  await shot('o14-lighter')
  await T('stop-lighter').click()
  await T('offer-sheet').waitFor()
  const lg = await flat(T('offer-sheet'))
  await T('offer-lighter-go').getByRole('button').click()
  const lt = await flat(T('offer-lighter'))
  await T('offer-opt').nth(0).click()
  await T('offer-opt').nth(1).click() // 하나는 남아야 한다
  const keep = await T('offer-opt').evaluateAll((l) => l.map((x) => x.getAttribute('aria-pressed')))
  await T('offer-opt').nth(0).click()
  await T('offer-opt').nth(1).click()
  await shot('o15-opt')
  check("제안23 비용 부담으로 멈춘 곳 — [작게 다시 제안하기] → '원하시면' 을 켠 일은 합계에서 빠진다 · 꼭 할 일 하나는 남는다", /비용이 부담된다고/.test(lg) && /원하시면/.test(lt) && keep.join() === 'true,false' && (await flat(T('offer-sum'))) === '150만원' && (await T('offer-lighter').count()) === 0, { lg, lt, keep, sum: await flat(T('offer-sum')) })
  await T('offer-save').click()
  await T('offer-doc-extra').first().waitFor()
  await page.waitForTimeout(700)
  await shot('o16-opt-paper', true)
  const pe = await flat(T('offer-preview'))
  await T('offer-copy').click()
  await page.waitForTimeout(1200)
  const ck = await page.evaluate(() => window.__copied ?? '')
  const ps = JSON.parse(sql(`select payload->'sales'->'proposal' from public.operations_clients where id='cw-small'`))
  check("제안24 종이 · 카톡 글 — 따로 적고 '위 비용에는 들어 있지 않습니다' · 반응 확인 할 일은 꼭 할 일 이름만 · 서버 합계 150", /원하시면 더 해 드릴 일/.test(pe) && /위 비용에는 들어 있지 않습니다/.test(pe) && /벤처인증/.test(ck) && ps.feeManwon === 150 && ps.packages.join() === '고용지원금' && ps.lines[1].opt === true && sql(`select content from public.ops_journal_entries where client_id='cw-small' and service_key='pitch:offer'`).trim() === '영업 제안 반응 확인 — 제안: 고용지원금', { pe, ck, ps })
  await T('offer-contract').click()
  await T('contract-close').waitFor({ timeout: 8000 })
  const cells = () => T('contract-close').locator('input[aria-label^="수금 항목"]').evaluateAll((l) => l.map((x) => x.value).join('|'))
  const a0 = await cells()
  const opt1 = T('contract-close-options').getByRole('button').first()
  await opt1.click()
  const a1 = await cells()
  const w1 = await flat(T('contract-close-works'))
  await shot('o17-opt-contract')
  await opt1.click()
  const a2 = await cells()
  await opt1.click()
  check('제안25 계약 창 — 처음엔 꼭 할 일만 · 켜면 받을 돈 · 시작할 업무에 · 끄면 빠진다', a0 === '고용지원금|1,500,000' && a1 === '고용지원금|1,500,000|벤처인증|2,000,000' && a2 === a0 && /벤처인증/.test(w1), { a0, a1, a2, w1 })
  await T('contract-close-save').click()
  await page.waitForTimeout(1800)
  const so = JSON.parse(sql(`select payload from public.operations_clients where id='cw-small'`))
  check('제안26 저장 — 켠 일도 계약한 일로 · 받을 돈 350만원', so.fees.length === 2 && so.fees.reduce((x, y) => x + y.amount, 0) === 3_500_000 && so.sales.proposal.status === '계약 완료' && so.sales.proposal.packages.join() === '고용지원금,벤처인증' && !so.sales.proposal.lines.some((l) => l.opt), { f: so.fees.map((x) => [x.label, x.amount]), p: so.sales.proposal })
  // 다음 묶음(첫 주 · 옮겨 오기)은 빈 계정에서 시작한다
  sql(`delete from public.ops_journal_entries where client_id='cw-small'`)
  sql(`delete from public.operations_clients where id='cw-small'`)
  await ctx.close()
    // 390
    {
      const { ctx, page } = await newPage({ width: 390, height: 844 })
      await login(page, CUSTOMER)
      page.setDefaultTimeout(8000)
      await page.goto(BASE + '/ops/clients/cw-offer?offer=1', { waitUntil: 'networkidle' })
      await page.getByTestId('offer-sheet').waitFor({ timeout: 8000 })
      const T = (id) => page.getByTestId(id)
      const over = () => page.evaluate(() => { const d = [...document.querySelectorAll('[role="dialog"]')].at(-1); return { w: d.scrollWidth - d.clientWidth, small: [...d.querySelectorAll('button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 40).map((b) => b.textContent.trim() + ':' + b.getBoundingClientRect().height) } })
      const seen = []
      await T('offer-heard-input').fill('상속 준비를 어디서부터 해야 할지 모르겠다고 하심 — 자녀가 회사에 들어온 지 2년')
      await T('offer-heard-input-add').click()
      seen.push(await over()); if (SHOTS) await page.screenshot({ path: `${SHOTS}/m1.png` })
      await T('offer-next').click()
      await T('offer-chips-more').click()
      seen.push(await over()); if (SHOTS) await page.screenshot({ path: `${SHOTS}/m2.png` })
      await T('offer-line-chip').filter({ hasText: '가업승계' }).first().click()
      await T('offer-next').click()
      seen.push(await over()); if (SHOTS) await page.screenshot({ path: `${SHOTS}/m3.png` })
      await T('offer-save').click()
      await T('offer-preview').waitFor()
      seen.push(await over()); if (SHOTS) await page.screenshot({ path: `${SHOTS}/m4.png` })
      check('제안18 390 — 네 단계 옆 넘침 0 · 단추 40px 이상', seen.every((x) => x.w <= 0 && x.small.length === 0), seen)
      check('제안19 주소 값은 지워짐(새로 고쳐도 다시 안 열림) · 금액을 비우면 금액 협의', !page.url().includes('offer=1') && /금액 협의/.test(await T('offer-preview').innerText()))
      await ctx.close()
    }
    // 이 묶음이 만든 업무 항목도 치운다 — 다음 묶음(계약 뒤)이 처음 만드는 것부터 잰다
    sql(`delete from public.ops_journal_entries where client_id='cw-offer'; delete from public.operations_clients where id='cw-offer'; delete from public.ops_custom_services where workspace_id='${CWS}'`)
  }
  if (ONLY === 'offer') throw new Error('OFFER_ONLY')
  // ============================== 0′. 계약 뒤 끝까지 — 계약 → 업무 → 완료 → 잔금 → 청구 문구 → 보고 → 재계약(D-1013 · npm run qa:afterwork) ==============================
  if (ONLY === '' || ONLY === 'after') {
    sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values
      ('${CWS}', 'cw-after', '온누리산업(주)', 'waiting', '', null, '{"representativeName":"정다온","contactName":"정다온","contactPhone":"010-6789-0123","industry":"금속 가공","sales":{"stage":"closing","source":"소개","referrer":"","interests":[],"concern":"","expectedFee":null,"history":[],"proposal":{"name":"고용지원금 신청 대행 외 1건","packages":[],"options":[],"price":"350만원","products":[],"lines":[{"name":"고용지원금 신청 대행","scope":"청년 2명 요건 확인 · 신청","fee":150},{"name":"취업규칙 정비","scope":"","fee":200}],"terms":"부가세 별도 · 계약할 때 절반 · 마칠 때 절반","heard":["청년 채용 계획"],"status":"계약 예정","updatedAt":"2026-12-28T00:00:00Z"}}}'::jsonb),
      ('${CWS}', 'cw-renew', '다래유통', 'active', '', null, jsonb_build_object('representativeName','오하늘','contactName','오하늘','contract', jsonb_build_object('signedAt',(current_date-345)::text,'kind','cash','cashAmount',2200000,'policies',jsonb_build_array(),'note','','endsAt',((now() at time zone 'Asia/Seoul')::date+19)::text)))`)
    const rec = (id, q) => sql(`select ${q} from public.operations_clients where id='${id}'`)
    const J = (id, q) => JSON.parse(rec(id, `coalesce(${q}, 'null')`))
    const items = () => JSON.parse(sql(`select coalesce(json_agg(json_build_object('k', key, 'l', label, 's', short_label) order by sort_order, created_at), '[]') from public.ops_custom_services where workspace_id='${CWS}' and not archived`))
    const { ctx, page } = await newPage({ width: 1440, height: 1000 })
    await login(page, CUSTOMER)
    page.setDefaultTimeout(8000)
    const shot = async (n, full = false, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: full }).catch(() => {})
    const go = async (u, p = page) => { await p.goto(BASE + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(500) }
    const T = (id, p = page) => p.getByTestId(id)
    const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ')
    const toastText = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="toast-stack"] [role="status"]')].map((n) => n.innerText).join(' | '))
    await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t } }, configurable: true }) })

    // 1. 계약 완료 창
    await go('/ops/clients/cw-after?contract=1')
    const cs = page.getByRole('dialog').last()
    await T('contract-close').waitFor()
    await shot('w1-close')
    const vals = await cs.locator('input[aria-label^="수금 항목"]').evaluateAll((l) => l.map((x) => x.value))
    check('계약뒤1 종이의 비용 조건대로 계약금 한 줄 + 일마다 잔금 · 합계 그대로', vals.join('|') === '계약금(절반)|1,750,000|고용지원금 신청 대행 잔금|750,000|취업규칙 정비 잔금|1,000,000' && /합계 3,500,000원/.test(await flat(cs)), vals)
    const works = await T('contract-close-works').locator('[data-work-state]').evaluateAll((l) => l.map((x) => `${x.textContent.replace(/^✓\s*/, '').trim()}/${x.dataset.workState}/${x.getAttribute('aria-pressed')}`))
    check('계약뒤2 제안한 일이 시작할 업무로 켜져 있다', works.join('|') === '고용지원금 신청 대행/new/true|취업규칙 정비/new/true', works)
    await T('contract-close-half').getByRole('button', { name: '계약하고 한 번에' }).click()
    const whole = await cs.locator('input[aria-label^="수금 항목"]').evaluateAll((l) => l.map((x) => x.value))
    await T('contract-close-half').getByRole('button', { name: '절반은 마칠 때' }).click()
    const halfAgain = await cs.locator('input[aria-label^="수금 항목"]').evaluateAll((l) => l.map((x) => x.value))
    check('계약뒤3 [계약하고 한 번에] ↔ [절반은 마칠 때] — 오가도 합계 · 줄 그대로', whole.join('|') === '고용지원금 신청 대행|1,500,000|취업규칙 정비|2,000,000' && halfAgain.join('|') === vals.join('|'), { whole, halfAgain })
    // 업무 항목을 못 만들면 — 계약도 저장하지 않고 창 그대로
    await ctx.route('**/rest/v1/ops_custom_services**', (r) => (r.request().method() === 'POST' ? r.abort() : r.fallback()))
    await T('contract-close-save').click()
    await T('contract-close-error').waitFor()
    await shot('w2-close-error')
    check('계약뒤4 업무 항목을 못 만들면 — 까닭 한 줄 · 창 그대로 · 계약 저장 0', (await T('contract-close').count()) === 1 && rec('cw-after', 'status') === 'waiting' && !OPERATOR_WORDS.test(await flat(T('contract-close-error'))), await flat(T('contract-close-error')))
    await ctx.unroute('**/rest/v1/ops_custom_services**')
    await T('contract-close-save').dblclick()
    await page.waitForTimeout(1800)
    const saved = await toastText()
    await shot('w3-after')
    const list = items()
    const f = J('cw-after', "payload->'fees'")
    const sv = J('cw-after', "payload->'services'")
    const [gk, rk] = [list.find((x) => x.l === '고용지원금 신청 대행')?.k, list.find((x) => x.l === '취업규칙 정비')?.k]
    check('계약뒤5 두 번 눌러도 — 받을 돈 세 줄 · 업무 항목 둘 · 둘 다 진행 중 · 알림도 실제 수', f?.length === 3 && list.length === 2 && sv?.[gk]?.status === 'in_progress' && sv?.[rk]?.status === 'in_progress' && /업무 2개를 시작했습니다/.test(saved), { f: f?.length, list, saved })
    check('계약뒤6 잔금은 그 업무를 마칠 때로 걸린다(받을 날 없음)', f?.filter((x) => x.conditionKind === 'project_done').map((x) => `${x.label}:${x.serviceKey === gk ? 'g' : x.serviceKey === rk ? 'r' : '?'}:${x.dueDate}`).join('|') === '고용지원금 신청 대행 잔금:g:|취업규칙 정비 잔금:r:', f)

    // 2. 업무 탭 — 그 두 일이 바로
    await go('/ops/clients/cw-after?tab=work')
    await shot('w4-work')
    const wt = await mainText(page)
    check('계약뒤7 업무 탭 — 계약한 일이 진행 중으로 · 상품표 말 0', /고용지원금 신청 대행/.test(wt) && /취업규칙 정비/.test(wt) && /진행 준비/.test(wt) && !/상품표/.test(wt), wt.slice(-400))
    await page.getByRole('button', { name: '업무 항목 추가' }).first().click()
    await page.waitForTimeout(400)
    const cat = await flat(page.getByRole('dialog').last())
    await shot('w5-catalog')
    const closedPick = await T('service-pkg').count()
    await T('service-pkg-toggle').click()
    check('계약뒤8 업무 항목 창 — 새 업무 적기 먼저 · 자주 하는 업무는 접힌 채(우리 상품표라고 하지 않는다)', /새 업무 적기/.test(cat) && /자주 하는 업무에서 고르기/.test(cat) && !/상품표/.test(cat) && closedPick === 0 && (await T('service-pkg').count()) === 40, cat.slice(0, 300))
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    check('계약뒤8b Esc 로 닫힌다', (await page.getByRole('dialog').count()) === 0)
    // 3. 끝내기 → 그 잔금
    await page.getByLabel('고용지원금 신청 대행 상태').first().selectOption('done')
    await page.waitForTimeout(1200)
    const dt = await toastText()
    await shot('w6-done')
    check('계약뒤9 완료로 바꾸면 — 그 잔금만 받을 때인지 알림', /고용지원금 신청 대행 완료/.test(dt) && /고용지원금 신청 대행 잔금 750,000원/.test(dt) && !/취업규칙/.test(dt), dt)
    await go('/')
    const nb = T('today-notices-open').first()
    await nb.click()
    await T('notice-sheet').waitFor()
    if (await T('notice-more').count()) await T('notice-more').first().click()
    const row = page.locator('[data-testid="notice-row"][data-client="cw-after"]').first()
    await row.getByTestId('notice-peek').click().catch(() => {})
    const nt = await flat(row)
    await shot('w7-notice')
    check('계약뒤10 오늘 보낼 안내 — 마무리 인사에 업무 이름 그대로', /고용지원금 신청 대행 마무리/.test(nt) && /맡겨 주신 고용지원금 신청 대행 일을 마무리했습니다/.test(nt), nt)
    await page.keyboard.press('Escape')
    await go('/ops/clients/cw-after?tab=fees')
    const line = page.locator('[data-testid="fee-line"]', { hasText: '고용지원금 신청 대행 잔금' }).first()
    check('계약뒤11 수금 탭 — 그 줄에 받을 때인지 확인', (await line.getByTestId('fee-claim-ready').count()) === 1 && (await page.locator('[data-testid="fee-claim-ready"]').count()) === 1, await flat(line))
    await line.getByRole('button', { name: '조건 충족됨' }).click()
    await page.waitForTimeout(1000)
    await go('/ops/clients/cw-after')
    await T('client-now').click()
    await page.waitForTimeout(500)
    if (await T('now-notices').count()) await T('now-notices').click()
    await page.waitForTimeout(400)
    const ns = page.locator('[data-testid="notice-row"][data-client="cw-after"]').first()
    await ns.getByTestId('notice-peek').click().catch(() => {})
    const cn = await flat(ns)
    await shot('w8-claim')
    check('계약뒤12 업체 화면 지금 할 것 → 청구 문구(받을 돈 75만원)', /고용지원금 신청 대행 잔금 75만원/.test(cn) && /청구/.test(cn), cn)
    await page.keyboard.press('Escape')
    // 4. 보고 — 진행 상황 문구 · 성과 보고서
    await page.getByRole('button', { name: /^더보기/ }).first().click()
    await T('more-tab-send').click()
    await T('more-status-report').click()
    await page.locator('[data-testid="news-sheet"][data-ym="now"][data-ready="1"]').waitFor()
    await T('news-next').click()
    await T('news-text').waitFor()
    const pr = await flat(T('news-text'))
    await shot('w9-progress')
    check('계약뒤13 진행 상황 알리기 — 이 업체의 일만', /고용지원금 신청 대행 마무리/.test(pr) && /취업규칙 정비 진행 중/.test(pr) && !/시작 전/.test(pr), pr.slice(0, 500))
    await page.keyboard.press('Escape')
    await go('/ops/clients/cw-after?report=1&period=contract')
    await page.waitForTimeout(800)
    const rp = await flat(page.getByRole('dialog').last())
    await shot('w10-report')
    check('계약뒤14 성과 보고서 — 끝낸 일 이름 그대로 · 내부 열쇠 0', /고용지원금 신청 대행/.test(rp) && !/custom_/.test(rp), rp.slice(0, 500))
    await page.keyboard.press('Escape')
    // 5. 다른 업체 — 계약한 일이 '시작 전' 으로 섞이지 않는다
    await go('/ops/clients/cw-renew')
    await page.getByRole('button', { name: /^더보기/ }).first().click()
    await T('more-tab-send').click()
    await T('more-status-report').click()
    await page.waitForTimeout(900)
    await shot('w11-other')
    check('계약뒤15 시작한 업무가 없는 업체 — 빈 문구 대신 업무 탭으로 안내', page.url().includes('tab=work') && /아직 시작한 업무가 없어요/.test(await toastText()) && (await page.getByRole('dialog').count()) === 0, await toastText())
    // 6. 재계약 — 업체 화면에서
    await go('/ops/clients/cw-renew')
    const pill = await flat(T('client-now'))
    await T('client-now').click()
    await T('client-renewal-sheet').waitFor()
    await shot('w12-renew')
    // D-1105 재계약 줄의 문구 · 보고서는 [다른 자료] 안에
    await T('care-more').click()
    await T('care-kakao').click()
    await page.waitForTimeout(500)
    const kk = await page.evaluate(() => window.__copied ?? '')
    check('계약뒤16 업체 화면 지금 할 것 — 계약 끝 19일 · 재계약 문구', /계약 끝 19일/.test(pill) && /다래유통|오하늘/.test(kk) && /계약/.test(kk), { pill, kk })
    await T('care-renewed').click()
    await page.getByRole('dialog').last().getByRole('button', { name: '1년' }).click()
    await page.getByRole('dialog').last().getByRole('button', { name: '저장' }).click()
    await page.waitForTimeout(1300)
    await shot('w13-renewed')
    check('계약뒤17 [재계약했어요] — 서버 계약 끝나는 날이 1년 뒤로 · 줄이 사라짐', rec('cw-renew', "payload->'contract'->>'endsAt'") > sql(`select ((now() at time zone 'Asia/Seoul')::date + 300)::text`) && (await T('client-now').count()) === 0, rec('cw-renew', "payload->'contract'->>'endsAt'"))
    // 영업 보드 — 고친 줄 지키기 · 적어만 둔 일 · 답을 못 받고 다시 누르기
    {
      sql(`update public.operations_clients set status='waiting', payload = jsonb_set(jsonb_set(payload - 'fees' - 'services', '{sales,stage}', '"closing"'), '{sales,proposal,status}', '"계약 예정"') || jsonb_build_object('fees', '[]'::jsonb, 'contract', '{"signedAt":"","kind":"","cashAmount":null,"policies":[],"note":""}'::jsonb) where id='cw-after'`)
      await go('/sales/board?close=cw-after')
      await T('contract-close').waitFor()
      const bs = T('contract-close')
      const lines = () => bs.locator('input[aria-label^="수금 항목"]').evaluateAll((l) => l.map((x) => x.value).join('|'))
      await bs.getByLabel('수금 항목 2 금액').fill('900,000')
      await bs.getByRole('button', { name: '항목 더하기' }).click()
      await bs.getByLabel('수금 항목 4 이름').fill('출장비')
      await bs.getByLabel('수금 항목 4 금액').fill('100,000')
      await T('contract-close-half').getByRole('button', { name: '계약하고 한 번에' }).click()
      const kept = await lines()
      await shot('w19-board-whole')
      check('계약뒤21 나눠 둔 줄을 고친 뒤 [계약하고 한 번에] — 고친 금액 · 더한 줄이 그대로', /900,000/.test(kept) && /출장비\|100,000/.test(kept) && /합계 3,750,000원/.test(await flat(bs)) && (await T('contract-close-ondone').count()) === 0, kept)
      await bs.getByLabel('시작할 업무 직접 적기').fill('경영 자문')
      let lost = 0
      await ctx.route('**/rest/v1/operations_clients**', (r) => {
        if (r.request().method() !== 'PATCH' || lost) return r.fallback()
        lost += 1
        return route({ request: () => r.request(), fetch: (o) => r.fetch(o), abort: (...x) => r.abort(...x), fulfill: () => r.abort() })
      })
      await T('contract-close-save').click()
      await T('contract-close').waitFor({ state: 'detached', timeout: 9000 }).catch(() => undefined)
      await page.waitForTimeout(400)
      const t2 = await toastText()
      const onServer = J('cw-after', "payload->'fees'")?.length
      const still = await T('contract-close').count()
      await shot('w20-lost')
      await ctx.unroute('**/rest/v1/operations_clients**')
      // D-1025 답만 한 번 못 받은 저장은 앱이 스스로 확인한다 — 다시 누르라고 하지 않는다
      check('계약뒤22 저장은 됐는데 답을 못 받음 → 앱이 스스로 확인해 창이 닫힘 · 받을 돈은 한 벌 · 계약 금액도', lost === 1 && still === 0 && onServer === 4 && !/Failed|TypeError|저장하지 못/.test(t2) && J('cw-after', "payload->'contract'->'cashAmount'") === 3750000, { lost, still, onServer, t2 })
      const svc = J('cw-after', "payload->'services'")
      const extra = items().find((x) => x.l === '경영 자문')
      check('계약뒤23 [더하기] 를 안 누르고 적어만 둔 일도 업무로 시작', !!extra && svc?.[extra.k]?.status === 'in_progress', items())
      check('계약뒤24 확인해서 끝난 저장의 알림도 처음 계약은 계약 완료', /온누리산업\(주\) — 계약 완료\./.test(t2) && !/추가 계약/.test(t2), t2)
    }
    await ctx.close()
    // 390
    {
      sql(`update public.operations_clients set status='waiting', payload = jsonb_set(jsonb_set(payload - 'fees' - 'services', '{sales,stage}', '"closing"'), '{sales,proposal,status}', '"계약 예정"') || jsonb_build_object('fees', '[]'::jsonb) where id='cw-after'`)
      sql(`update public.operations_clients set payload = jsonb_set(payload, '{contract,endsAt}', to_jsonb(((now() at time zone 'Asia/Seoul')::date+12)::text)) where id='cw-renew'`)
      const { ctx: c2, page: p } = await newPage({ width: 390, height: 844 })
      await login(p, CUSTOMER)
      p.setDefaultTimeout(8000)
      const over = () => p.evaluate(() => { const d = [...document.querySelectorAll('[role="dialog"]')].at(-1); if (!d) return { w: -1, small: [] }; const seen = (e) => e.offsetParent && e.getBoundingClientRect().height > 0; return { w: d.scrollWidth - d.clientWidth, small: [...d.querySelectorAll('button,a,input:not([type=checkbox])')].filter((b) => seen(b) && b.getBoundingClientRect().height < 40).map((b) => (b.textContent.trim() || b.getAttribute('aria-label')) + ':' + Math.round(b.getBoundingClientRect().height)) } })
      const seen = []
      await go('/ops/clients/cw-after?contract=1', p)
      await T('contract-close', p).waitFor()
      seen.push({ n: '계약 창', ...(await over()) })
      await shot('w14-390-close', false, p)
      await T('contract-close-works', p).scrollIntoViewIfNeeded()
      await shot('w15-390-works', false, p)
      const st = await T('contract-close-works', p).locator('[data-work-state]').evaluateAll((l) => l.map((x) => x.dataset.workState))
      check('계약뒤18 같은 이름을 다시 계약하면 — 새로 만들지 않고 있던 업무로', st.every((x) => x === 'ready') && st.length === 2, st)
      await T('contract-close-save', p).click()
      await p.waitForTimeout(1500)
      check('계약뒤19 업무 항목은 더 생기지 않는다', items().length === 3, items())
      // D-1028 계약 첫 안내 — 알림의 [첫 안내 보기] → 구독 계정 이름으로 · 맡은 일 · 비용 · 계좌를 적으면 글에
      {
        const seeFirst = p.getByTestId('toast-stack').getByRole('button', { name: '첫 안내 보기' })
        const had = await seeFirst.count()
        if (had) await seeFirst.click()
        const row = p.locator('[data-testid="notice-row"][data-kind="start"]')
        await row.waitFor()
        await row.getByTestId('notice-peek').click()
        const first = await T('notice-text', p).innerText()
        await shot('w21-390-first', false, p)
        seen.push({ n: '첫 안내', ...(await over()) })
        check('계약뒤25 구독 계정 — 계약을 저장하면 첫 안내 한 통(맡은 일 · 비용 · 대표 회사 이름 0 · 수수료 0)', had === 1 && first.includes('■ 맡겨 주신 일') && first.includes('■ 비용') && /만원/.test(first) && !/미래AI랩|김상호|수수료|undefined|null|custom_/.test(first), first)
        await T('notice-bank', p).click()
        await T('me-bank', p).fill('새봄은행 222-333-444555 (예금주 한빛)')
        await T('me-save', p).click()
        await p.getByTestId('toast-stack').getByRole('button', { name: '보낼 안내 보기' }).click()
        await p.locator('[data-testid="notice-row"][data-client="cw-after"][data-kind="start"]').getByTestId('notice-peek').click()
        const withBank = await T('notice-text', p).first().innerText()
        await p.locator('[data-testid="notice-row"][data-client="cw-after"][data-kind="start"]').getByTestId('notice-sent').click()
        await p.locator('[data-testid="notice-row"][data-client="cw-after"][data-kind="start"]').waitFor({ state: 'detached' })
        check('계약뒤26 받을 계좌를 적으면 글에 · [보냈어요] 는 서버 기록에 · 계좌는 업체 기록에 안 남는다', withBank.includes('■ 입금 계좌\n새봄은행 222-333-444555') && Object.keys(J('cw-after', "payload->'notices'") ?? {}).some((k) => k.startsWith('start:')) && !rec('cw-after', 'payload::text').includes('222-333'), withBank)
      }
      await go('/ops/clients/cw-after?tab=work', p)
      await shot('w16-390-work', true, p)
      seen.push({ n: '업무 탭', w: await overflowX(p), small: [] })
      await go('/ops/clients/cw-renew', p)
      await T('client-now', p).click()
      await T('client-renewal-sheet', p).waitFor()
      await p.waitForTimeout(700)
      await shot('w17-390-renew', false, p)
      seen.push({ n: '재계약 판', ...(await over()) })
      await T('care-renewed', p).click()
      await p.waitForTimeout(900)
      await shot('w18-390-renewsheet', false, p)
      seen.push({ n: '재계약 날', ...(await over()) })
      check('계약뒤20 390 — 옆 넘침 0 · 단추 40px 이상', seen.every((x) => x.w <= 0 && x.small.length === 0), seen)
      await c2.close()
    }
    sql(`delete from public.operations_clients where id in ('cw-after','cw-renew')`)
    sql(`delete from public.ops_custom_services where workspace_id='${CWS}'`)
    sql(`delete from public.ops_journal_entries where client_id in ('cw-after','cw-renew')`)
  }
  if (ONLY === 'after') throw new Error('OFFER_ONLY')
  // ============================== 0″. 첫 주 — 상담 신청에 남긴 말 → 첫 통화 → 첫 미팅 준비 · 말로 넣은 미팅 → 다음 약속(D-1014 · D-1015 · npm run qa:firstweek) ==============================
  if (ONLY === '' || ONLY === 'first') {
    sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', 'cw-old', '새봄식품', 'active', '', null, '{"representativeName":"강하람","contactPhone":"010-7777-1234"}'::jsonb)`)
    const rec = (id, q) => sql(`select ${q} from public.operations_clients where id='${id}'`)
    const day = (n) => sql(`select to_char((now() at time zone 'Asia/Seoul')::date + ${n}, 'YYYY-MM-DD')`)
    const { ctx, page } = await newPage({ width: 1440, height: 1000 })
    await login(page, CUSTOMER)
    page.setDefaultTimeout(8000)
    await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t } }, configurable: true }) })
    const shot = async (n, full = false, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: full }).catch(() => {})
    const go = async (u, p = page) => { await p.goto(BASE + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(500) }
    const T = (id, p = page) => p.getByTestId(id)
    const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ')
    const toastText = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="toast-stack"] [role="status"]')].map((n) => n.innerText).join(' | '))
    const SAID = '직원 3명 더 뽑으려는데 지원금 상담 받고 싶어요. 화요일 오후가 좋아요'
    const ask = async (slug, name, company, tel, message) => {
      const { ctx: c, page: p } = await newPage({ width: 390, height: 844 })
      await go(`/ask/${slug}`, p)
      await T('intake-name', p).fill(name)
      if (company) await T('intake-company', p).fill(company)
      await T('intake-phone', p).fill(tel)
      await T('intake-message', p).fill(message)
      await T('intake-consent', p).check()
      await T('intake-submit', p).click()
      await T('intake-done', p).waitFor()
      await c.close()
    }

    // 1. 상담 신청 링크 → 남긴 말
    await go('/marketing/basics?open=intake')
    if (await T('mk-intake-title').count()) await T('mk-intake-title').fill('한빛경영컨설팅 상담 신청')
    await T('mk-intake-create').click()
    await page.locator('[data-testid="mk-intake"][data-link="1"]').waitFor()
    const slug = (await T('mk-intake-url').innerText()).trim().split('/ask/')[1]
    await ask(slug, '강하람', '(주)새봄푸드', '010-7777-1234', SAID)
    const id = sql(`select id from public.operations_clients where workspace_id='${CWS}' and company_name like '%새봄푸드%'`)

    // 2. 오늘 — 첫 통화 약속 줄 · 첫 인사 판
    await go('/')
    const lines = await page.locator('[data-testid="left-words"]').allInnerTexts()
    const tip = await flat(T('home-ask'))
    await shot('f1-today')
    check('첫주1 오늘 — 첫 연락 줄 밑에 신청하며 남긴 말', lines.some((x) => x.replace(/\s+/g, ' ').includes(`남긴 말 “${SAID}`)), lines)
    if (!(await T('home-ask-input').isVisible().catch(() => false))) await T('home-ask').click({ position: { x: 40, y: 20 } }).catch(() => {})
    await page.waitForTimeout(400)
    const tips = `${tip} ${await flat(T('home-ask'))}`
    check("첫주2 오늘 대화창 — 첫 연락을 '미팅' 이라고 하지 않는다", !/새봄푸드 미팅/.test(tips), tips.slice(0, 400))
    await T('today-notices-open').first().click()
    const row = page.locator('[data-testid="notice-row"][data-kind="hello"]')
    await row.waitFor()
    const rowText = await flat(row)
    await shot('f2-notice')
    await row.getByTestId('notice-copy').click()
    await page.waitForTimeout(300)
    const hello = await page.evaluate(() => window.__copied ?? '')
    check('첫주3 첫 인사 판 — 남긴 말 · 같은 번호의 업체 알림 · 고객에게 보내는 글에는 남긴 말 0', rowText.includes(SAID) && rowText.includes('같은 분의 기록이 이미 있어요 — 새봄식품') && hello.includes('안녕하세요, 강하람님') && !hello.includes('지원금') && !hello.includes('새봄식품'), { rowText, hello })
    await page.keyboard.press('Escape')

    // 3. 통화 결과 — 창에 남긴 말 · '첫 통화' · 방문 약속을 잡으면 1차 미팅 예정
    await go('/')
    await T('today-appt-result').first().click()
    await T('appt-sheet').waitFor()
    const sheet = page.getByRole('dialog').last()
    const sheetText = await flat(sheet)
    await page.locator('[data-testid="appt-outcome"][data-outcome="done"]').click()
    await sheet.locator('textarea').first().fill('통화했어요. 직원 12명이고 청년 3명 더 뽑을 계획. 화요일 오후 2시에 찾아뵙기로 했음')
    await page.waitForTimeout(700)
    await shot('f3-appt')
    check("첫주4 결과 창 — '첫 통화' · 남긴 말", sheetText.includes('첫 통화') && sheetText.includes(SAID) && !sheetText.includes('상담 신청 — 연락드리기'), sheetText.slice(0, 500))
    await T('appt-save').click()
    await page.waitForTimeout(1200)
    const after = { stage: rec(id, `payload->'sales'->>'stage'`), next: rec(id, 'next_action'), acts: rec(id, `payload->'activity'`) }
    const jr = sql(`select coalesce(string_agg(entry_type || ':' || content, ' | '), '') from public.ops_journal_entries where client_id='${id}'`)
    check("첫주5 저장 — 방문 약속 → '1차 미팅 예정' · 기록은 '첫 통화 — 했어요'(통화)", after.stage === 'm1sched' && /방문|미팅/.test(after.next) && /call:첫 통화 — 했어요/.test(jr) && !/연락드리기 — 했어요/.test(jr), { stage: after.stage, next: after.next, jr })

    // D-1134 통화를 마치고 바로 드릴 글 — 잡은 날이 그대로 · 구독 고객 자기 이름으로
    const letter = await T('met-letter-text').inputValue({ timeout: 8000 }).catch(() => '')
    await shot('f3b-met-letter')
    check('첫주5-2 저장하자마자 드릴 글 — 통화 감사 · 다음에 뵐 날 · 적은 말 0', letter.includes('통화로 말씀 나눠 주셔서 감사합니다') && /\[다음에 뵐 날\]/.test(letter) && /오후 2시/.test(letter) && letter.includes('강하람님') && !letter.includes('12명') && !letter.includes('미래AI랩'), letter)
    await T('met-letter-later').click().catch(() => {})
    await page.waitForTimeout(200)
    check('첫주5-3 [나중에] 를 누르면 기록은 그대로', rec(id, `payload->'notices'`).includes('met:') === false)

    // D-1135 내 소개 한 장 — 구독 고객 계정 · 그림의 큐알은 이 고객의 상담 신청 주소
    await go('/me?intro=1')
    await T('intro-sheet').waitFor()
    await T('intro-does').fill('정책자금 신청 준비\n직원 뽑을 때 받는 지원금 확인')
    await T('intro-save').click()
    await T('intro-preview').waitFor()
    await shot('f3c-intro')
    const introSrc = decodeURIComponent((await T('intro-preview').getAttribute('src')) ?? '')
    if (SHOTS) writeFileSync(`${SHOTS}/intro.svg`, introSrc.replace(/^data:image\/svg\+xml[^,]*,/, ''))
    const introWords = (await T('intro-text').textContent()) ?? ''
    check('첫주5-4 내 소개 한 장 — 글의 주소는 이 고객의 상담 신청 주소 · 그림에 큐알', introWords.includes(`/ask/${slug}`) && /<path /.test(introSrc), { introWords, src: introSrc.slice(0, 80) })
    check('첫주5-5 소개에 대표 회사 이름 · 내부 말 0', !/미래\s?AI|MIRAE|판정|예상|영업/.test(introWords), introWords)

    // 4. 업체 화면 · 미팅 준비
    await go(`/ops/clients/${id}`)
    await shot('f4-client')
    check('첫주6 업체 화면 — 다음 약속 밑에 남긴 말(첫 연락 뒤에도)', (await flat(T('left-words').first())).includes(SAID))
    await go(`/sales/meeting?client=${id}`)
    const prep = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
    await shot('f5-meeting', true)
    check("첫주7 미팅 준비 — 남긴 말 · 물어본 주제(고용)의 질문 · '물어본 것' 분야가 맨 앞 · 저절로 고른 항목 0", prep.includes(SAID) && !prep.includes('세무·자금 구조 전반') && (await T('direct-pick-asked').count()) >= 1 && (await flat(page.locator('button:has([data-testid="direct-pick-asked"])').first())).includes('고용·인력'), prep.slice(0, 900))

    // 5. 서류 올리기 링크 — 고르지 않으면 한 줄 · 부르는 말이 첫 인사와 같다
    await go(`/ops/clients/${id}?tab=docs`)
    await T('docs-upload-link').click()
    const upl = page.getByRole('dialog').last()
    await upl.waitFor()
    await page.waitForTimeout(400)
    const none = await T('upload-link-none').count()
    await shot('f6-upload')
    await T('upload-link-save').click()
    await page.waitForTimeout(900)
    await T('upload-link-copy-msg').click()
    await page.waitForTimeout(300)
    const upText = await page.evaluate(() => window.__copied ?? '')
    check("첫주8 서류 올리기 — 고른 서류 0개면 한 줄 · 문구의 부르는 말 '강하람님'", none === 1 && upText.includes('안녕하세요, 강하람님') && !upText.includes('강하람 대표님'), upText)
    await page.keyboard.press('Escape')

    // 5″. 미팅을 마치고 그 자리(미팅 기록)에 적는다 — 약속 결과 창과 같이 읽는다(D-1016)
    await go(`/sales/meeting?client=${id}`)
    const recBox = T('meeting-recorder')
    await recBox.scrollIntoViewIfNeeded()
    await recBox.getByLabel('미팅에서 나온 말 · 메모').fill('직원 12명, 작년 매출 18억. 청년 2명 뽑을 계획이고 정책자금은 작년에 받음. 재무제표랑 4대보험 명부는 금요일까지 보내 주시기로. 다음 주 수요일 오전 10시에 2차 미팅')
    await recBox.getByRole('button', { name: '메모 정리하기' }).click()
    await T('meeting-analysis').waitFor()
    const readTxt = await flat(recBox)
    const nextVal = await recBox.getByLabel('다음 약속').inputValue()
    const topics = await recBox.locator('[data-testid="meeting-interests"] button[aria-pressed="true"]').allInnerTexts()
    await recBox.screenshot({ path: `${SHOTS}/f13-record.png` }).catch(() => {})
    check("첫주15 미팅 기록 — 다음 약속 · 숫자 · 보내 주기로 한 서류를 읽는다 · 말하지 않은 관심사(법인보험) 0", nextVal === '2차 미팅 · 오전 10시' && readTxt.includes('들은 말에서 읽었어요') && readTxt.includes('업체 정보에도 적기') && readTxt.includes('보내 주시기로 한 서류로 적기') && !topics.some((x) => x.includes('법인보험')) && topics.some((x) => x.includes('고용지원금')), { nextVal, topics, readTxt: readTxt.slice(0, 700) })
    await recBox.getByRole('button', { name: '기록 저장' }).click()
    await T('meeting-wrapup').waitFor()
    await page.waitForTimeout(600)
    const wrapTxt = await flat(T('meeting-wrapup'))
    await T('meeting-wrapup').screenshot({ path: `${SHOTS}/f14-wrap.png` }).catch(() => {})
    const got = { next: rec(id, 'next_action'), stage: rec(id, `payload->'sales'->>'stage'`), emp: rec(id, `payload->>'employeeCount'`), docs: rec(id, `payload->'docRequests'`), notes: rec(id, `jsonb_array_length(payload->'sales'->'meetings')`), asked: rec(id, `payload->'sales'->'meetings'->0->'nextDocs'`) }
    const diary = sql(`select count(*) from public.ops_journal_entries where client_id='${id}' and content like '1차 미팅 — 했어요%'`)
    check("첫주16 저장 한 번 — 2차 약속 · 1차 미팅 완료 · 직원 12명 · 요청한 서류 둘 · 일기 한 줄 · 말한 적 없는 자료 0", got.next === '2차 미팅 · 오전 10시' && got.stage === 'm1done' && got.emp.startsWith('12') && got.docs.includes('재무제표') && got.docs.includes('4대보험') && got.notes === '1' && !/주주명부|정관/.test(got.asked) && diary === '1' && wrapTxt.includes('요청한 서류 2가지'), { got, diary, wrapTxt: wrapTxt.slice(0, 500) })

    // 들은 서류가 올리기 링크 · 요청 문구까지 이어진다
    await go(`/ops/clients/${id}?tab=docs`)
    await T('docs-upload-link').click()
    const upl2 = page.getByRole('dialog').last()
    await upl2.waitFor()
    await page.waitForTimeout(500)
    const upl2Text = await flat(upl2)
    await shot('f15-upload-after')
    await T('upload-link-add').click().catch(() => {})
    await page.waitForTimeout(900)
    await T('upload-link-copy-msg').click()
    await page.waitForTimeout(300)
    const upAfter = await page.evaluate(() => window.__copied ?? '')
    const linkDocs = sql(`select coalesce((select docs::text from public.client_upload_links where client_id='${id}' and revoked_at is null limit 1), '')`)
    check('첫주17 먼저 만든 링크에도 — 나중에 부탁한 서류를 한 번에 넣고 문구에 들어간다', upl2Text.includes('부탁한 서류 2가지가 이 링크에 없어요') && linkDocs.includes('재무제표') && linkDocs.includes('4대보험') && upAfter.includes('재무제표') && (await T('upload-link-add').count()) === 0, { upl2: upl2Text.slice(0, 300), linkDocs, upAfter })
    await page.keyboard.press('Escape')

    // 6. 말로 넣은 첫 미팅 → 업체의 다음 약속
    await ask(slug, '오지우', '늘봄상사', '010-2222-3333', '운전자금 대출 상담이요')
    const id2 = sql(`select id from public.operations_clients where workspace_id='${CWS}' and company_name='늘봄상사'`)
    const said = await (async () => { await go('/'); return sayOnHome(page, '늘봄상사 내일 오후 2시 첫 미팅 잡아 줘') })()
    if (await T('home-ask-cmd-save').count()) { await T('home-ask-cmd-save').click(); await page.waitForTimeout(900) }
    const offered = await flat(T('home-ask-cmd-appt'))
    await shot('f7-say')
    const todos = () => Number(sql(`select count(*) from public.ops_journal_entries where client_id='${id2}' and entry_type='follow_up'`))
    const n1 = todos()
    check("첫주9 말로 넣은 미팅 — 할 일 한 줄 + [업체의 다음 약속으로 적기]", n1 === 1 && offered.includes('업체의 다음 약속으로 적기') && rec(id2, 'next_action') === '상담 신청 — 연락드리기', { said: said.fresh?.slice(0, 200), offered, n1 })
    await T('home-ask-cmd-appt').click()
    await T('home-ask-cmd-moved').waitFor()
    await page.waitForTimeout(500)
    await shot('f8-moved')
    const m = { next: rec(id2, 'next_action'), due: rec(id2, 'next_action_due_date'), stage: rec(id2, `payload->'sales'->>'stage'`), left: todos(), toast: await toastText() }
    check("첫주10 한 번 누르면 다음 약속 '첫 미팅 · 오후 2시' · 1차 미팅 예정 · 할 일은 두 벌로 남지 않는다", m.next === '첫 미팅 · 오후 2시' && m.due === day(1) && m.stage === 'm1sched' && m.left === 0, m)
    await T('home-ask-cmd-undo').click()
    await page.waitForTimeout(1200)
    const u = { next: rec(id2, 'next_action'), stage: rec(id2, `payload->'sales'->>'stage'`), left: todos() }
    check('첫주11 [되돌리기] — 첫 연락 할 일 · 단계가 그 전으로 · 넣은 할 일 0', u.next === '상담 신청 — 연락드리기' && u.stage === 'lead' && u.left === 0, u)
    await T('home-ask-cmd-save').click()
    await T('home-ask-cmd-appt').waitFor()
    await T('home-ask-cmd-appt').click()
    await T('home-ask-cmd-moved').waitFor()
    await page.waitForTimeout(500)
    await sayOnHome(page, '방금 거 취소해 줘')
    await page.waitForTimeout(900)
    const u2 = { next: rec(id2, 'next_action'), left: todos() }
    check("첫주12 '방금 거 취소해 줘' 는 옮긴 것 하나만 — 약속은 그 전으로 · 넣은 할 일은 다시 한 줄", u2.next === '상담 신청 — 연락드리기' && u2.left === 1, u2)
    const called = await sayOnHome(page, '늘봄상사 연락드렸어')
    await page.waitForTimeout(500)
    const opened = await flat(page.getByRole('dialog').last())
    check("첫주13 '늘봄상사 연락드렸어' → 첫 통화 결과 창", /첫 통화/.test(opened), { url: called.url, opened: opened.slice(0, 300) })
    // 17. 모르는 회사 정보 여쭙기(D-1123) — 이름 · 전화뿐인 고객 → 한 통 → [보냈어요] → 답장 → 칸 · 업무 일기(진짜 DB)
    {
      sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', 'cw-ask', '가온식품', 'waiting', '', null, '{"representativeName":"윤가온","contactPhone":"010-7000-7001"}'::jsonb)`)
      await go('/ops/clients/cw-ask?facts=1')
      await T('facts-ask-view').waitFor()
      const view = await T('facts-ask-view').innerText()
      check('첫주17a 구독 계정 — 까닭에 모듈 · 판정 · 지원금 · 감면 이야기 0', !/모듈|판정|지원금|감면|정책자금|지원사업/.test(view) && !/여쭤.*채용/.test(view), view)
      await T('facts-letter-open').click()
      const letter = await T('facts-letter').innerText()
      check('첫주17b 여쭐 글 — 대표 회사 이름 0 · 금액 · 가능성 0', /안녕하세요, 윤가온 대표님/.test(letter) && !/미래AI|예상|가능성|판정/.test(letter), letter)
      await shot('f13-ask')
      await T('facts-copy').click()
      await T('facts-sent').click()
      await page.waitForFunction(() => !document.querySelector('[data-testid="facts-ask-view"]'))
      for (let i = 0; i < 20 && !/facts:/.test(rec('cw-ask', "payload->'notices'")); i++) await page.waitForTimeout(200)
      check('첫주17c [보냈어요] → 무엇을 몇 번으로 여쭸는지 서버에', /facts:\d{4}-\d\d-\d\d@biz\+start\+where\+what\+staff\+sales\+rights/.test(rec('cw-ask', "payload->'notices'")), rec('cw-ask', "payload->'notices'"))
      await go('/ops/clients/cw-ask?facts=1')
      await T('facts-reply').fill('1. 모르겠어요\n2. 2022년 3월 2일\n3. 충북 청주시 흥덕구\n4. 반찬 만들어요\n5. 4명\n6. 3억 2천\n7. 없어요')
      await T('facts-split').click()
      await T('facts-save').click()
      await T('facts-done').waitFor()
      const done = await T('facts-done').innerText()
      check('첫주17d 저장 뒤 — 맞춤 추천 · 모듈 이야기 0', !/맞춤 추천|판정|모듈|정책자금|이제 볼 수 있는/.test(done) && (await T('facts-picks').count()) === 0, done)
      const saved = rec('cw-ask', "payload->>'establishedAt' || '|' || (payload->>'businessAddress') || '|' || (payload->>'industry') || '|' || (payload->>'employeeCount')")
      const memo = sql(`select count(*) || '|' || coalesce(max(content),'') from public.ops_journal_entries where client_id='cw-ask'`)
      check('첫주17e 칸 · 업무 일기 한 줄이 서버에', saved === '2022-03-02|충북 청주시 흥덕구|반찬 제조|4명' && memo.startsWith('1|') && memo.includes('반찬 만들어요'), { saved, memo })
      await shot('f14-ask-done')
      await page.getByRole('button', { name: '되돌리기' }).last().click()
      for (let i = 0; i < 20 && rec('cw-ask', "coalesce(payload->>'establishedAt','')"); i++) await page.waitForTimeout(200)
      await page.waitForTimeout(400)
      check('첫주17f 되돌리기 → 칸 · 일기 그 전으로', !rec('cw-ask', "coalesce(payload->>'establishedAt','')") && sql(`select count(*) from public.ops_journal_entries where client_id='cw-ask'`) === '0', rec('cw-ask', 'payload'))
      sql(`delete from public.ops_journal_entries where client_id='cw-ask'`)
      sql(`delete from public.operations_clients where id='cw-ask'`)
    }

    await ctx.close()

    // 390
    {
      const { ctx: c2, page: p } = await newPage({ width: 390, height: 844 })
      await login(p, CUSTOMER)
      p.setDefaultTimeout(8000)
      const small = () => p.evaluate(() => { const d = [...document.querySelectorAll('[role="dialog"]')].at(-1); return d ? { w: d.scrollWidth - d.clientWidth, small: [...d.querySelectorAll('button,a')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39 && !e.closest('p')).map((e) => `${e.innerText.trim().slice(0, 14)}:${Math.round(e.getBoundingClientRect().height)}`) } : { w: -1, small: [] } })
      const seen = []
      await go('/', p)
      seen.push({ n: '오늘', w: await overflowX(p), small: [] })
      await shot('f9-390-today', true, p)
      await T('today-notices-open', p).first().click()
      await p.locator('[data-testid="notice-row"]').first().waitFor()
      await p.waitForTimeout(500)
      await shot('f10-390-notice', false, p)
      seen.push({ n: '첫 인사 판', ...(await small()) })
      await p.keyboard.press('Escape')
      await go(`/ops/clients/${id}`, p)
      await shot('f11-390-client', false, p)
      seen.push({ n: '업체', w: await overflowX(p), small: [] })
      await go(`/sales/meeting?client=${id}`, p)
      await shot('f12-390-meeting', false, p)
      seen.push({ n: '미팅 준비', w: await overflowX(p), small: [] })
      check('첫주14 390 — 옆 넘침 0 · 판 단추 40px 이상', seen.every((x) => x.w <= 0 && !x.small.some((s) => /업체가 이미/.test(s))), seen)
      await c2.close()
    }
    sql(`delete from public.ops_journal_entries where client_id in ('${id}','${id2}')`)
    sql(`delete from public.operations_clients where id in ('${id}','${id2}','cw-old')`)
    sql(`delete from public.public_intake_links where workspace_id='${CWS}'`)
  }
  if (ONLY === 'first') throw new Error('OFFER_ONLY')

  if (ONLY === '' || ONLY === 'move') {
    const day = (n) => sql(`select to_char((now() at time zone 'Asia/Seoul')::date + ${n}, 'YYYY-MM-DD')`)
    const D = Object.fromEntries([-420, -400, -350, -200, -60, -35, -8, 0, 4, 12, 20, 200].map((n) => [n, day(n)]))
    const dot = (d) => `${+d.slice(0, 4)}.${+d.slice(5, 7)}.${+d.slice(8, 10)}`
    const { ctx, page } = await newPage({ width: 1440, height: 1000 })
    await login(page, CUSTOMER)
    page.setDefaultTimeout(8000)
    await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t } }, configurable: true }) })
    const shot = async (n, full = false, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: full }).catch(() => {})
    const go = async (u, p = page) => { await p.goto(BASE + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(500) }
    const T = (id, p = page) => p.getByTestId(id)
    const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ')
    const count = () => Number(sql(`select count(*) from public.operations_clients where workspace_id='${CWS}'`))
    const one = (name, q) => sql(`select ${q} from public.operations_clients where workspace_id='${CWS}' and company_name='${name}'`)
    // 쓰던 목록 — 30곳. 칸 이름 · 적는 꼴이 제각각이고 비밀번호 칸 · 빈칸 · '없음' 이 섞여 있다
    const LIST = [
      ['No', '업체명', '대표', '담당자', '연락처', '사업자번호', '구분', '계약일', '만기일', '계약금액(만원)', '미수금(만원)', '입금예정일', '진행업무', '직원수', '비고', '홈택스 비밀번호'],
      ['1', '가온정밀(주)', '강가온', '이수진 부장', '010-1000-0001', '101-81-00001', '계약중', dot(D[-350]), dot(D[12]), '600', '300', dot(D[-8]), '정책자금 컨설팅', '12명', '매월 둘째 주 방문', 'gaon!2026'],
      ['2', '나래푸드', '남나래', '', '010-1000-0002', '101-81-00002', '계약중', dot(D[-420]), dot(D[-60]), '300', '없음', '', '노무자문', '5', '', ''],
      ['3', '다솜테크', '도다솜', '', '02-300-0003', '', '계약중', dot(D[-200]), dot(D[200]), '1,200', '400', dot(D[20]), '정책자금 컨설팅, 벤처인증', '30', '대표님 골프 좋아하심', ''],
      ['4', '라온물류', '류라온', '', '', '101-81-00004', '가망', '', '', '', '', '', '', '', '박람회에서 명함 받음', ''],
      ['5', '마루건설', '문마루', '', '010-1000-0005', '', '종료', '2024.1.5', '2025.1.4', '500', '', '', '벤처인증 완료', '', '', ''],
      ['6', '바른식품', '백바른', '', '010-1000-0006', '', '계약중', '재작년 봄', '', '', '250', '', '노무자문', '', '', ''],
      ...Array.from({ length: 24 }, (_, i) => [`${i + 7}`, `목록상사${i + 1}`, '김목록', '', `010-2000-${String(i + 1).padStart(4, '0')}`, '', '계약중', dot(D[-35]), '', '', '', '', '', '', '', '']),
    ].map((r) => r.join('\t')).join('\n')

    // 1. 빈 계정 첫 화면 → 엑셀 목록 붙여넣기
    await go('/')
    await T('today-welcome-bulk').click()
    await T('bulk-paste').waitFor()
    await T('bulk-paste-text').fill(LIST)
    await page.waitForTimeout(500)
    const t1 = await flat(T('bulk-paste'))
    await shot('m1-read')
    check(
      "옮겨 오기1 첫 화면 [엑셀 목록 붙여넣기] → 30곳을 읽음 · 구분대로(계약 고객 28 · 잠재고객 1 · 끝난 고객 1) · 못 읽은 계약일은 메모에 · 비밀번호 칸은 읽지 않음 · 무엇인지 다시 묻지 않음",
      t1.includes('등록할 곳 30') && t1.includes('계약 고객 28곳') && t1.includes('잠재고객 1곳') && t1.includes('끝난 고객 1곳') && t1.includes('홈택스 비밀번호(비밀 칸이라 읽지 않아요)') && (await T('bulk-paste-kind').count()) === 0 && (await T('bulk-paste-unit').count()) === 0 && !PRO_WORDS.test(t1),
      t1.slice(0, 900),
    )

    // 2-0. 지금 업체 목록을 읽을 수 없으면 — 무엇이 이미 있는지 모르니 하나도 넣지 않는다
    const LISTS = '**/rest/v1/operations_clients*'
    let posts = 0
    const noList = async (r) => {
      if (r.request().method() === 'POST') posts += 1
      return r.request().method() === 'GET' ? r.fulfill(json({ message: 'unavailable' }, 503)) : r.fallback()
    }
    await page.route(LISTS, noList)
    await T('bulk-paste-submit').click()
    await T('bulk-paste-error').waitFor({ timeout: 30000 })
    const err0 = await flat(T('bulk-paste-error'))
    await page.unroute(LISTS, noList)
    check('옮겨 오기2-0 업체 목록을 못 읽는 순간에는 한 곳도 넣지 않고 그렇다고 말함(저장 요청 0)', posts === 0 && count() === 0 && err0.includes('아무것도 넣지 않았어요') && !OPERATOR_WORDS.test(err0), { posts, err0 })

    // 2. 13번째에서 인터넷이 끊긴다 → 넣은 곳까지 남고 → 다시 누르면 남은 곳만. 이번에는 5번째에서 서버에는 들어갔는데 답만 못 받는다 → 또 누른다(목록 읽기가 느려도 두 벌 0)
    posts = 0
    // D-1025 잠깐 끊긴 것은 저장이 스스로 이어 하므로 — 여기서는 '계속 끊긴 것' 을 흉내 낸다
    let offNet = false
    const cut = async (r) => {
      if (r.request().method() === 'POST' && ++posts === 13) offNet = true
      return offNet ? r.abort() : r.fallback()
    }
    await page.route(LISTS, cut)
    await T('bulk-paste-submit').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="bulk-paste-error"]')?.textContent?.includes('멈췄어요'), null, { timeout: 40000 })
    const err = await flat(T('bulk-paste-error'))
    const half = count()
    const halfUndo = await flat(T('bulk-undo'))
    await shot('m2-cut')
    await page.unroute(LISTS, cut)
    const left = await flat(T('bulk-paste-submit'))
    let more = 0
    offNet = false
    const lost = async (r) => {
      const q = r.request()
      if (offNet) return r.abort()
      if (q.method() === 'GET') await new Promise((f) => setTimeout(f, 1200))
      if (q.method() !== 'POST' || ++more !== 5) return r.fallback()
      const u = new URL(q.url())
      const h = q.headers()
      await realFetch(`http://127.0.0.1:${PGRST_PORT}${u.pathname.replace('/rest/v1', '')}${u.search}`, { method: 'POST', headers: { authorization: h.authorization, 'content-type': 'application/json', prefer: h.prefer ?? '' }, body: q.postData() })
      offNet = true
      return r.abort()
    }
    await page.route(LISTS, lost)
    await T('bulk-paste-submit').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="bulk-paste-error"]')?.textContent?.includes('멈췄어요'), null, { timeout: 60000 })
    const err2 = await flat(T('bulk-paste-error'))
    const half2 = count()
    offNet = false
    await T('bulk-paste-submit').click()
    await T('bulk-done').waitFor({ timeout: 60000 })
    await page.unroute(LISTS, lost)
    const done = await flat(T('bulk-done'))
    await shot('m3-done')
    check('옮겨 오기2 두 번 끊겨도 — 12곳은 남고 어디서 멈췄는지 말함 · 넣은 곳까지 되돌리기 단추 · 다시 누르면 남은 18곳만 · 답만 못 받은 17번째도 두 벌로 넣지 않음 · 서버에 30곳(두 벌 0)', half === 12 && halfUndo.includes('12곳 되돌리기') && half2 === 17 && err2.includes('4곳은 넣었고') && err.includes('12곳은 넣었고') && !OPERATOR_WORDS.test(err) && left.includes('18곳 등록') && count() === 30 && sql(`select count(*) from (select company_name from public.operations_clients where workspace_id='${CWS}' group by 1 having count(*) > 1) x`) === '0', { half, half2, err, err2, left, n: count() })
    check("옮겨 오기3 결과 — '새로 30곳' · 지금 챙길 것(곧 끝나는 계약 · 받을 날이 지난 돈 · 한 달 안에 받을 돈 · 날 없는 돈 · 한참 지난 계약)", done.includes('새로 30곳을 등록했어요') && done.includes('가온정밀(주)') && done.includes('다솜테크') && done.includes('바른식품') && done.includes('나래푸드') && done.includes('라온물류'), done)

    // 3. 서버에 적힌 값
    const g = JSON.parse(one('가온정밀(주)', 'payload'))
    const na = JSON.parse(one('나래푸드', 'payload'))
    const ba = JSON.parse(one('바른식품', 'payload'))
    const ma = JSON.parse(one('마루건설', 'payload'))
    const works = sql(`select string_agg(label, ',' order by label) from public.ops_custom_services where workspace_id='${CWS}'`)
    const all = sql(`select string_agg(payload::text, ' ') from public.operations_clients where workspace_id='${CWS}'`)
    check(
      '옮겨 오기4 서버에 적힌 값 — 계약일 · 끝나는 날 · 미수금 300만 원(입금 예정일) · 담당자 이름과 직함 · 직원 수 · 메모 · 업무 시작 · 계약 금액은 메모 줄로(전부 못 받은 돈으로 세지 않게)',
      g.contract?.signedAt === D[-350] && g.contract?.endsAt === D[12] && g.fees?.length === 1 && g.fees[0].amount === 3000000 && g.fees[0].dueDate === D[-8] && !g.fees[0].receivedAt && g.contactName === '이수진' && g.contactTitle === '부장' && /강가온/.test(JSON.stringify(g)) && /매월 둘째 주 방문/.test(JSON.stringify(g.notes_list)) && g.contract?.cashAmount == null && /6,000,000원/.test(g.contract?.note ?? '') && Object.values(g.services ?? {}).filter((x) => x.status === 'in_progress').length === 1 && works.includes('정책자금 컨설팅') && works.includes('노무자문'),
      { c: g.contract, f: g.fees, n: g.contactName, t: g.contactTitle, works, sv: g.services },
    )
    check(
      "옮겨 오기5 지어내지 않음 — '재작년 봄' 은 계약일이 아니라 메모 · '없음' 은 빈 칸 · 끝난 고객의 업무는 시작하지 않음 · 비밀번호 0 · 구분대로 상태",
      !ba.contract?.signedAt && /재작년 봄/.test(JSON.stringify(ba.notes_list)) && (na.fees ?? []).length === 0 && !/없음/.test(JSON.stringify(na.notes_list ?? [])) && Object.values(ma.services ?? {}).every((x) => (x.status ?? 'not_started') === 'not_started') && !/gaon!2026/.test(all) && one('라온물류', 'status') === 'waiting' && one('마루건설', 'status') === 'completed',
      { ba: [ba.contract, ba.notes_list], ma: ma.services, st: [one('라온물류', 'status'), one('마루건설', 'status')] },
    )

    // 4. 오늘 화면 · 보낼 안내 · 업체 화면
    await T('bulk-done-today').click()
    await page.waitForTimeout(1500)
    for (const h of ['다가오는 마감 · 약속', '안부 챙길 계약 고객']) await page.locator('main summary, main button').filter({ hasText: h }).first().click().catch(() => {})
    await page.waitForTimeout(500)
    const today = (await mainText(page)).replace(/\s+/g, ' ')
    await shot('m4-today', true)
    await T('today-notices-open').first().click()
    await page.locator('[data-testid="notice-row"]').first().waitFor()
    const notices = await page.locator('[data-testid="notice-row"]').allInnerTexts()
    await shot('m5-notices')
    await page.keyboard.press('Escape')
    check("옮겨 오기6b 왼쪽 메뉴 고객 수가 바로 29(잠재 1곳 빼고) · 두 해 전에 끝난 마루건설에 '계약 3주년 · 함께한 지' 라고 하지 않음", /고객 관리\s*29/.test((await flat(page.locator('aside').first()))) && !/마루건설\s*계약 \d주년/.test(today), (await flat(page.locator('aside').first())).slice(0, 200))
    check('옮겨 오기6 오늘 화면 — 재계약할 곳(가온정밀) · 받을 날 지난 돈의 안내 문구가 첫날부터 · 금액 그대로 · 운영자 말 0', today.includes('가온정밀') && notices.some((x) => x.includes('가온정밀') && x.includes('300만')) && !OPERATOR_WORDS.test(today) && leaked(today).length === 0, { notices: notices.map((x) => x.replace(/\s+/g, ' ').slice(0, 160)), today: today.slice(0, 700) })
    const gid = one('가온정밀(주)', 'id')
    await go(`/ops/clients/${gid}`)
    const cl = (await mainText(page)).replace(/\s+/g, ' ')
    await shot('m6-client', true)
    await go(`/ops/clients/${gid}?tab=work`)
    const wk = (await mainText(page)).replace(/\s+/g, ' ')
    await shot('m7-work')
    check("옮겨 오기7 업체 화면 — 지금 할 것 · 수금 1 · 업무 탭에 '정책자금 컨설팅' 진행 중", /지금 할 것 \d/.test(cl) && /수금 1/.test(cl) && wk.includes('정책자금 컨설팅') && wk.includes('진행 중'), { cl: cl.slice(0, 500), wk: wk.slice(0, 400) })
    await go('/ops/decide')
    const decide = (await mainText(page)).replace(/\s+/g, ' ')
    await shot('m7b-decide', true)
    // 아직 계약 전인 라온물류(가망) 한 곳만 — 하던 고객 28곳에는 첫날 묻지 않는다
    const asks = (decide.match(/(\S+) 다음 (?:약속|할 일)이 (?:없어요|비었어요)/g) ?? []).filter((x) => !x.startsWith('라온물류')).length
    check("옮겨 오기7b 옮긴 첫날 '확인할 것' 에 '다음 할 일이 비었어요' 가 쏟아지지 않는다", asks === 0, { asks, d: decide.slice(0, 600) })
    await go('/sales/board')
    check('옮겨 오기8 영업 관리 — 구분이 가망인 라온물류는 잠재 칸에', (await flat(page.locator('[data-testid="sales-board"] [data-sales-col="lead"]'))).includes('라온물류'))

    // 5. 같은 목록 · 내려받은 목록을 다시 넣어도 두 벌이 되지 않는다
    await go('/ops/clients?bulk=1')
    await T('bulk-paste-text').fill(LIST)
    await page.waitForTimeout(500)
    const again = { add: await T('bulk-paste-summary').getAttribute('data-add'), dupes: await T('bulk-paste-summary').getAttribute('data-dupes'), fill: await T('bulk-paste-fill').count(), off: await T('bulk-paste-submit').isDisabled(), t: (await flat(T('bulk-paste-skips'))).slice(0, 300) }
    check('옮겨 오기9 같은 목록을 또 넣으면 — 새로 등록 0 · 채울 빈 칸 0 · 단추 꺼짐', again.add === '0' && again.dupes === '30' && again.fill === 0 && again.off, again)
    await page.locator('[role="dialog"]').getByRole('button', { name: '닫기', exact: true }).last().click()
    await page.locator('[data-guide="fn-clients-tools"]').first().click()
    await page.waitForTimeout(300)
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), T('clients-csv').click()])
    const csv = readFileSync(await dl.path(), 'utf8')
    await go('/ops/clients?bulk=1')
    await T('bulk-paste-text').fill(csv.replace(/^﻿/, ''))
    await page.waitForTimeout(500)
    const csvIn = { add: await T('bulk-paste-summary').getAttribute('data-add'), dupes: await T('bulk-paste-summary').getAttribute('data-dupes'), fill: await T('bulk-paste-fill').count(), t: (await flat(T('bulk-paste'))).slice(0, 700) }
    check('옮겨 오기10 내려받은 업체 목록을 그대로 다시 넣어도 — 새로 등록 0 · 채울 빈 칸 0', csvIn.add === '0' && csvIn.dupes === '30' && csvIn.fill === 0, csvIn)

    // 6. 고친 목록 — 새 1곳 + 있던 곳의 빈 칸 → 되돌리기
    const snap = () => sql(`select md5(string_agg(company_name || status || coalesce(next_action,'') || (payload - 'updatedAt')::text, '|' order by company_name)) from public.operations_clients where workspace_id='${CWS}'`)
    const was = snap()
    await T('bulk-paste-text').fill(['업체명\t대표\t이메일\t만기일\t비고', `새로온상사\t신새롬\tnew@example.com\t\t`, `목록상사1\t김목록\tlist1@example.com\t${dot(D[200])}\t주차는 뒤편에`, `가온정밀(주)\t강가온\tgaon@example.com\t${dot(D[200])}\t`, `다솜테크\t다른사람\tother@example.com\t${dot(D[200])}\t`].join('\n'))
    await page.waitForTimeout(500)
    const unsure = await flat(T('bulk-paste-unsure'))
    await shot('m7c-again')
    await page.locator('[data-testid="bulk-paste-kind"][data-value="contract"]').click()
    await T('bulk-paste-submit').click()
    await T('bulk-done').waitFor({ timeout: 20000 })
    const da = JSON.parse(one('다솜테크', 'payload'))
    check("옮겨 오기11b 이름만 같고 대표가 다른 다솜테크 — 채우지 않고 '다른 회사로 새로 등록하기' 로 묻는다(켜지 않으면 넣지 않음)", unsure.includes('다솜테크(다른사람)') && unsure.includes('켜지 않으면 이번에는 넣지 않아요') && !/other@example/.test(JSON.stringify(da)), { unsure, e: da.contactEmail })
    const m1 = JSON.parse(one('목록상사1', 'payload'))
    const g2 = JSON.parse(one('가온정밀(주)', 'payload'))
    const done2 = await flat(T('bulk-done-line'))
    check('옮겨 오기11 고친 목록 — 새 1곳 · 있던 2곳은 빈 칸만(끝나는 날이 적혀 있던 가온정밀의 날짜 · 대표는 그대로)', done2.includes('새로 1곳') && done2.includes('이미 있던 2곳') && m1.contract?.endsAt === D[200] && m1.contactEmail === 'list1@example.com' && g2.contract?.endsAt === D[12] && g2.contactEmail === 'gaon@example.com' && /목록에 적힌 계약 끝나는 날/.test(JSON.stringify(g2.notes_list)), { done2, m1: [m1.contract?.endsAt, m1.contactEmail], g2: [g2.contract?.endsAt, g2.contactEmail] })
    await T('bulk-undo').click()
    await T('bulk-undo-yes').click()
    await page.waitForTimeout(2500)
    check('옮겨 오기12 [되돌리기] — 새 1곳은 빠지고 채운 칸은 비워져 넣기 전과 글자 그대로 같다(서버)', count() === 30 && snap() === was && one('새로온상사', 'count(*)') === '0', { n: count(), same: snap() === was })
    await ctx.close()

    // 7. 휴대폰
    {
      const { ctx: c2, page: p } = await newPage({ width: 390, height: 844 })
      await login(p, CUSTOMER)
      await go('/ops/clients?bulk=1', p)
      await T('bulk-paste-text', p).fill(LIST.replace(/가온정밀/g, '새가온정밀').replace(/101-81-00001/, '101-81-99991'))
      await p.waitForTimeout(500)
      const small = (await p.locator('[role="dialog"] button, [role="dialog"] summary, [role="dialog"] select').evaluateAll((els) => els.map((e) => ({ t: (e.textContent ?? '').trim().slice(0, 20), h: Math.round(e.getBoundingClientRect().height) })))).filter((x) => x.h > 0 && x.h < 40)
      const w1 = await overflowX(p)
      await shot('m8-390-read', false, p)
      await T('bulk-paste-submit', p).click()
      await T('bulk-done', p).waitFor({ timeout: 20000 })
      const w2 = await overflowX(p)
      const small2 = (await p.locator('[role="dialog"] button').evaluateAll((els) => els.map((e) => ({ t: (e.textContent ?? '').trim().slice(0, 20), h: Math.round(e.getBoundingClientRect().height) })))).filter((x) => x.h > 0 && x.h < 40)
      await shot('m9-390-done', false, p)
      await T('bulk-done-client', p).first().click()
      await p.waitForTimeout(900)
      check('옮겨 오기13 390 — 옆 넘침 0 · 단추 40px 이상 · 결과의 업체 이름을 누르면 그 업체 화면', w1 <= 0 && w2 <= 0 && small.length === 0 && small2.length === 0 && /\/ops\/clients\/.+/.test(new URL(p.url()).pathname), { w1, w2, small, small2, u: p.url() })
      await c2.close()
    }
    sql(`delete from public.operations_clients where workspace_id='${CWS}'`)
    sql(`delete from public.ops_custom_services where workspace_id='${CWS}'`)
  }
  if (ONLY === 'move') throw new Error('OFFER_ONLY')

  // ============================== 0‴. 모으기 — 이미 있는 고객이 상담 신청 링크로 또 들어온다(D-1018 · npm run qa:gather) ==============================
  if (ONLY === '' || ONLY === 'gather') {
    const day = (n) => sql(`select to_char((now() at time zone 'Asia/Seoul')::date + ${n}, 'YYYY-MM-DD')`)
    const rec = (id, q) => sql(`select ${q} from public.operations_clients where id='${id}'`)
    const row = (id, name, status, payload, next = '', due = null) =>
      sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', '${id}', '${name}', '${status}', '${next}', ${due ? `'${due}'` : 'null'}, '${JSON.stringify(payload).replace(/'/g, "''")}'::jsonb)`)
    row('cw-g1', '새봄식품', 'active', { representativeName: '강하람', contactPhone: '010-7777-1234', industry: '식품 제조', contract: { signedAt: '2026-03-02' } }, '중간 보고 · 오후 3시', day(3))
    row('cw-g2', '다른상사', 'active', { representativeName: '강하람', contactPhone: '010-7777-1234', businessNumber: '321-81-22222' })
    const { ctx, page } = await newPage({ width: 1440, height: 1000 })
    await login(page, CUSTOMER)
    page.setDefaultTimeout(8000)
    const shot = async (n, full = false, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: full }).catch(() => {})
    const go = async (u, p = page) => { await p.goto(BASE + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(500) }
    const T = (id, p = page) => p.getByTestId(id)
    const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ')
    const toastText = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="toast-stack"] [role="status"]')].map((n) => n.innerText).join(' | '))
    const SAID = '작년에 도와주신 회사입니다. 이번에 직원 두 명 뽑는데 또 상담 받고 싶어요'
    const ask = async (slug, name, company, tel, message) => {
      const { ctx: c, page: p } = await newPage({ width: 390, height: 844 })
      await go(`/ask/${slug}`, p)
      await T('intake-name', p).fill(name)
      if (company) await T('intake-company', p).fill(company)
      await T('intake-phone', p).fill(tel)
      await T('intake-message', p).fill(message)
      await T('intake-consent', p).check()
      await T('intake-submit', p).click()
      await T('intake-done', p).waitFor()
      await c.close()
    }
    const todos = (id) => sql(`select coalesce(string_agg(content || '@' || coalesce(due_date::text, ''), ' | ' order by content), '') from public.ops_journal_entries where client_id='${id}' and entry_type='follow_up'`)
    const state = (from) => ({
      fromArchived: rec(from, `coalesce(payload->>'archivedAt', '')`) !== '',
      keepNext: rec('cw-g1', 'next_action'),
      keepName: rec('cw-g1', 'company_name'),
      keepIndustry: rec('cw-g1', `payload->>'industry'`),
      notes: rec('cw-g1', `coalesce(jsonb_array_length(payload->'notes_list'), 0)`),
      note: rec('cw-g1', `coalesce(payload->'notes_list'->0->>'text', '')`),
      gathered: rec('cw-g1', `(select count(*) from jsonb_array_elements(coalesce(payload->'activity', '[]'::jsonb)) a where a->>'text' like '%이 업체로 모음')`),
      todo: todos('cw-g1'),
    })
    const openNotice = async (p = page) => {
      await go('/', p)
      await T('today-notices-open', p).first().click()
      await p.locator('[data-testid="notice-row"][data-kind="hello"]').first().waitFor()
    }

    await go('/marketing/basics?open=intake')
    if (await T('mk-intake-title').count()) await T('mk-intake-title').fill('한빛경영컨설팅 상담 신청')
    await T('mk-intake-create').click()
    await page.locator('[data-testid="mk-intake"][data-link="1"]').waitFor()
    const slug = (await T('mk-intake-url').innerText()).trim().split('/ask/')[1]

    // 1. 회사 이름을 안 적고 다시 신청 — 사람 이름으로 들어온다
    await ask(slug, '강하람', '', '010-7777-1234', SAID)
    const first = sql(`select id from public.operations_clients where workspace_id='${CWS}' and id not like 'cw-%' and company_name like '%강하람%' limit 1`)
    await openNotice()
    const line = await flat(page.locator('[data-testid="notice-row"][data-kind="hello"]').first())
    await shot('g1-notice')
    check("모으기1 오늘 '첫 인사' 줄 — 같은 분의 기록이 이미 있다고 알리고 그 자리에서 모을 수 있다", line.includes('같은 분의 기록이 이미 있어요') && (await T('notice-gather').count()) === 1, line)
    await T('notice-gather').first().click()
    await T('gather-sheet').waitFor()
    await page.waitForTimeout(700)
    const which = await flat(T('gather-sheet'))
    await shot('g2-which')
    check('모으기2 한 대표의 회사가 둘이면 — 저절로 고르지 않고 어느 업체인지 묻는다', which.includes('새봄식품') && which.includes('다른상사') && (await T('gather-run').count()) === 0, which)
    await page.locator('[data-testid="gather-which"] button[data-client="cw-g1"]').click()
    await page.waitForTimeout(500)
    const sheetText = await flat(T('gather-sheet'))
    const from = await flat(T('gather-from'))
    const keep = await flat(T('gather-keep'))
    await shot('g2-sheet')
    check('모으기3 창 — 신청으로 들어온 쪽이 옮길 기록 · 하던 업체가 남을 업체 · 남긴 말이 보인다 · 바꾸기 단추 없음(하던 업체는 못 옮긴다)', from.includes('강하람') && keep.includes('새봄식품') && sheetText.includes('작년에 도와주신 회사입니다') && (await T('gather-swap').count()) === 0, { from, keep, sheetText })

    // 2. 마지막 저장(보관)이 끊긴다 → 다시 누르면 이어서 · 두 벌 0
    let cut = true
    const patch = (r) => r.request().method() === 'PATCH' && cut && decodeURIComponent(r.request().url()).includes(first)
    await page.route('**/rest/v1/operations_clients*', (r) => (patch(r) ? r.abort() : r.fallback()))
    await T('gather-run').click()
    await T('gather-error').waitFor({ timeout: 15000 })
    const err = await flat(T('gather-error'))
    const mid = state(first)
    await shot('g3-cut')
    check('모으기4 중간에 끊기면 — 모았다고 하지 않는다 · 한국어로 다시 누르라고 · 옮길 쪽은 그대로 목록에', !mid.fromArchived && /다시/.test(err) && !/fetch|Error/.test(err), { err, mid })
    cut = false
    await T('gather-run').click()
    await page.waitForTimeout(1500)
    await page.unroute('**/rest/v1/operations_clients*')
    const done = state(first)
    const toast = await toastText()
    await shot('g4-done')
    check('모으기5 다시 누르면 이어서 — 옮긴 쪽 보관 · 남긴 말은 메모 한 장 · 연락 할 일 한 줄 · 하던 약속 · 이름 · 업종 그대로', done.fromArchived && done.notes === '1' && done.note.includes(SAID) && done.gathered === '1' && done.keepNext === '중간 보고 · 오후 3시' && done.keepName === '새봄식품' && done.keepIndustry === '식품 제조' && done.todo.split(' | ').length === 1 && done.todo.startsWith('상담 신청하셨어요 — 연락드리기'), done)
    check('모으기6 알림 — 어디로 모았고 하나는 보관했다고', /새봄식품/.test(toast) && /보관/.test(toast) && /되돌리기/.test(toast), toast)

    // 3. 되돌리기
    await page.getByRole('button', { name: '되돌리기' }).first().click()
    await page.waitForTimeout(1800)
    const back = state(first)
    check('모으기7 [되돌리기] — 두 기록이 처음대로 · 메모 0 · 할 일 0', !back.fromArchived && back.notes === '0' && back.todo === '' && back.keepNext === '중간 보고 · 오후 3시', back)

    // 4. 업체 화면에서 — '지금 할 것' → 모으고 남은 업체로
    sql(`insert into public.ops_journal_entries (workspace_id, owner_id, id, entry_type, content, client_id) select workspace_id, user_id, '00000000-0000-4000-8000-0000000000d8', 'note', '통화 — 명절 뒤에 다시 보자고', '${first}' from public.workspace_members where workspace_id='${CWS}' limit 1`)
    await go(`/ops/clients/${first}`)
    const pill = await flat(T('client-now'))
    await shot('g5-client')
    await T('client-now').click()
    if (await T('now-twin').count()) await T('now-twin').click()
    await T('gather-sheet').waitFor()
    await page.waitForTimeout(500)
    await page.locator('[data-testid="gather-which"] button[data-client="cw-g1"]').click()
    await page.waitForTimeout(500)
    const lines2 = await flat(T('gather-lines'))
    await shot('g6-client-sheet')
    await T('gather-run').click()
    await page.waitForURL(/\/ops\/clients\/cw-g1/, { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(1200)
    const moved = sql(`select client_id from public.ops_journal_entries where id='00000000-0000-4000-8000-0000000000d8'`)
    await shot('g7-kept')
    check('모으기8 업체 화면 — 모으면 남은 업체 화면으로 · 업무 일기도 따라온다', page.url().includes('/ops/clients/cw-g1') && moved === 'cw-g1' && lines2.includes('업무 일기') && state(first).fromArchived, { pill, url: page.url(), moved, lines2 })
    await go('/ops/clients')
    const list = await flat(page.locator('main'))
    check('모으기9 고객 관리 목록에는 남은 업체만', list.includes('새봄식품') && !/강하람 님|상담 신청 — 연락드리기/.test(list), list.slice(0, 600))
    // 4″. 이름도 번호도 다른 같은 분 — 업체 [더보기] 에서 직접 골라 모은다
    row('cw-g6', '하람푸드 준비중', 'waiting', { representativeName: '강하람', contactPhone: '031-222-3333', notes: '공장 이전 검토' }, '전화 약속', day(1))
    await go('/ops/clients/cw-g6')
    const quiet = await T('client-now').count() ? await flat(T('client-now')) : ''
    await page.getByRole('button', { name: '더보기' }).first().click()
    await T('more-tab-admin').click()
    await T('more-gather').click()
    await T('gather-find').fill('새봄')
    await page.waitForTimeout(400)
    await shot('g11-manual')
    const found = await T('gather-which').locator('button').count()
    await T('gather-which').locator('button').first().click()
    await page.waitForTimeout(500)
    const manualLines = await flat(T('gather-lines'))
    await shot('g12-manual-lines')
    await T('gather-run').click()
    await page.waitForURL(/\/ops\/clients\/cw-g1/, { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(1200)
    const m = state('cw-g6')
    check('모으기12 저절로 못 찾은 같은 분 — [더보기] › [다른 기록과 모으기] 로 직접 · 하던 약속은 그대로 두고 저쪽 약속은 할 일로', !/같은 분/.test(quiet) && found === 1 && m.fromArchived && m.keepNext === '중간 보고 · 오후 3시' && m.todo.includes('전화 약속@' + day(1)) && m.note.includes('공장 이전 검토') && m.note.includes('031-222-3333'), { quiet, found, manualLines, m })
    await ctx.close()

    // 5. 두 곳 모두 돈이 붙어 있으면 모으지 않는다 · 390
    {
      row('cw-g3', '두곳상사', 'waiting', { representativeName: '오두리', contactPhone: '010-3333-4444', fees: [{ id: 'f1', label: '착수금', amount: 1000000, dueDate: '', receivedAt: null, kind: 'deposit', serviceKey: null, agentFee: null, agentName: '', agentPaidAt: null, note: '' }] })
      row('cw-g4', '(주)두곳상사', 'active', { representativeName: '오두리', contactPhone: '010-3333-4444' })
      const { ctx: c2, page: p } = await newPage({ width: 390, height: 844 })
      await login(p, CUSTOMER)
      p.setDefaultTimeout(8000)
      const over = () => p.evaluate(() => { const d = [...document.querySelectorAll('[role="dialog"]')].at(-1); if (!d) return { w: -1, small: [] }; return { w: d.scrollWidth - d.clientWidth, small: [...d.querySelectorAll('button,a')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39).map((e) => e.innerText.trim().slice(0, 14)) } })
      await go('/ops/clients/cw-g4', p)
      await T('client-now', p).click()
      if (await T('now-twin', p).count()) await T('now-twin', p).click()
      await T('gather-sheet', p).waitFor()
      await p.waitForTimeout(600)
      await shot('g8-390-blocked', false, p)
      const b1 = await over()
      check('모으기10 두 곳 모두 계약 · 돈이 있으면 — 모으기 단추 없이 까닭과 두 업체로 가는 길', (await T('gather-blocked', p).count()) === 1 && (await T('gather-run', p).count()) === 0, await flat(T('gather-sheet', p)))
      sql(`update public.operations_clients set payload = payload || jsonb_build_object('archivedAt', now()::text) where id in ('cw-g3','cw-g4','cw-g2')`)
      // 같은 번호로 하루 안에 또 신청하면 서버가 하나로 본다(0027) — 다른 고객으로
      row('cw-g5', '늘찬상사', 'active', { representativeName: '문늘찬', contactPhone: '010-5555-6666' })
      await ask(slug, '문늘찬', '늘찬상사', '010-5555-6666', '전화 주세요')
      await openNotice(p)
      await shot('g9-390-notice', false, p)
      await T('notice-gather', p).first().click()
      await T('gather-sheet', p).waitFor()
      await p.waitForTimeout(600)
      await shot('g10-390-sheet', false, p)
      const b2 = await over()
      check('모으기11 390 — 옆 넘침 0 · 단추 40px 이상', b1.w <= 0 && b2.w <= 0 && b1.small.length === 0 && b2.small.length === 0, { b1, b2 })
      await c2.close()
    }
    sql(`delete from public.ops_journal_entries where client_id like 'cw-g%'`)
    sql(`delete from public.operations_clients where workspace_id='${CWS}' and (id like 'cw-g%' or payload->>'contactPhone' in ('010-7777-1234', '010-5555-6666'))`)
    sql(`delete from public.public_intake_links where workspace_id='${CWS}'`)
  }
  if (ONLY === 'gather') throw new Error('OFFER_ONLY')
  // ============================== 0⁗. 매달 받는 돈 — 제안서 [매달] → 계약 → 달마다 → 두 곳 한 번에 입금(D-1019 · 390 · npm run qa:custwalk 의 한 묶음) ==============================
  if (ONLY === '' || ONLY === 'monthly') {
    const today = sql(`select to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD')`)
    const back = (n) => sql(`select to_char((now() at time zone 'Asia/Seoul')::date - ${n}, 'YYYY-MM-DD')`)
    const rec = (id, q) => sql(`select ${q} from public.operations_clients where id='${id}'`)
    const row = (id, name, status, payload) =>
      sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', '${id}', '${name}', '${status}', '', null, '${JSON.stringify(payload).replace(/'/g, "''")}'::jsonb)`)
    const line = (id, due, amount) => ({ id, label: `기장료 ${Number(due.slice(5, 7))}월분`, amount, dueDate: due, receivedAt: null, linkedService: null, note: '', receiveNote: '', monthly: `mo_${id}` })
    row('cw-m1', '달빛상사(주)', 'waiting', { corporateNumber: '110111-7654321', customFields: [{ id: 'f_settle', group: 'company', label: '결산월', value: '12월' }], representativeName: '은하수', contactName: '은하수', contactPhone: '010-7110-0001', sales: { stage: 'closing', interests: [], needs: [], objections: [] } })
    row('cw-m2', '해오름식품', 'active', { representativeName: '고은별', contactPhone: '010-7110-0002', contract: { signedAt: '2026-03-02' }, fees: [line('cwm2a', back(6), 150000)] })
    row('cw-m3', '물안개제과', 'active', { representativeName: '한여름', contactPhone: '010-7110-0003', contract: { signedAt: '2026-03-02' }, fees: [line('cwm3a', back(5), 200000)] })
    const { ctx, page } = await newPage({ width: 390, height: 844 })
    await login(page, CUSTOMER)
    page.setDefaultTimeout(8000)
    const shot = async (n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png` }).catch(() => {})
    const go = async (u) => { await page.goto(BASE + u, { waitUntil: 'networkidle' }); await page.waitForTimeout(500) }
    const T = (id) => page.getByTestId(id)
    const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ')
    const over = () => page.evaluate(() => { const d = [...document.querySelectorAll('[role="dialog"]')].at(-1) ?? document.documentElement; return { w: d.scrollWidth - d.clientWidth, small: [...d.querySelectorAll('button, select')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 39.5).map((b) => (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 20)) } })
    await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t } }, configurable: true }) })
    await go('/ops/clients/cw-m1?offer=1')
    await T('offer-sheet').waitFor()
    await T('offer-next').click()
    await T('offer-line-input').fill('세무 자문')
    await T('offer-line-input-add').click()
    await T('offer-next').click()
    await T('offer-fee').first().fill('30만')
    await T('offer-monthly').first().click()
    await page.waitForTimeout(300)
    const sum = await flat(T('offer-sum'))
    const ov1 = await over()
    await shot('n1-offer-fee')
    // D-1113 앞으로 1년 — 접힌 채 · 추천 한 번에 · 하나 빼기 · 하나 넣기
    await T('offer-year-open').click()
    await T('offer-year-item').first().waitFor()
    const yOff = await T('offer-year').locator('[data-on="1"]').count()
    await T('offer-year-best').click()
    await page.waitForTimeout(200)
    const yOn = await T('offer-year').locator('[data-on="1"]').count()
    await T('offer-year').locator('[data-key^="yd:close"]').click()
    await page.waitForTimeout(200)
    const yOn2 = await T('offer-year').locator('[data-on="1"]').count()
    const yTxt = (await T('offer-year-item').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '))
    await T('offer-year-open').scrollIntoViewIfNeeded()
    const ovY = await over()
    await shot('n1b-offer-year')
    check('제안년1 앞으로 1년 — 처음엔 0개 · 추천 한 번에 · 하나 빼면 하나 줄고 · 신고를 해 드린다고 하지 않음 · 공고 · 금액 0 · 390 넘침 0', yOff === 0 && yOn >= 4 && yOn2 === yOn - 1 && yTxt.some((x) => /매달 한 일과 앞으로 할 일/.test(x)) && yTxt.some((x) => /법인세 신고 전에 빠진 것 확인/.test(x)) && yTxt.every((x) => !/만\s*원|가능성|공고/.test(x)) && ovY.w <= 0 && ovY.small.length === 0, { yOff, yOn, yOn2, yTxt, ovY })
    await T('offer-save').click()
    await T('offer-preview').waitFor()
    await page.waitForTimeout(400)
    const doc = await flat(T('offer-preview'))
    await shot('n2-offer-doc')
    check('매달1 제안서 [매달] — 합계도 고객 종이도 매달 30만원(한 번 받는 돈처럼 보이지 않음)', /매달 (300,000|30만)\s*원/.test(sum) && /매달 (300,000|30만)\s*원/.test(doc), { sum, doc: doc.slice(0, 500) })
    const year = JSON.parse(rec('cw-m1', "coalesce(payload->'sales'->'proposal'->'year','[]')"))
    check("제안년2 종이 — '이렇게 챙겨 드립니다' · 고른 만큼 · 뺀 것은 없음 · 서버에 그대로", /앞으로 1년, 이렇게 챙겨 드립니다/.test(doc) && /매달 한 일과 앞으로 할 일을 한 장으로/.test(doc) && !/결산 전 점검/.test(doc) && year.length === yOn2, { n: year.length, doc: doc.slice(0, 700) })
    await go('/ops/clients/cw-m1?contract=1')
    await T('contract-close').waitFor()
    const note = await flat(page.getByRole('dialog').last())
    await page.getByLabel(/매달 받는 날$/).first().selectOption('31')
    await page.waitForTimeout(300)
    const plan = await flat(T('contract-close-monthly-plan').first())
    await T('contract-close-monthly-plan').first().scrollIntoViewIfNeeded()
    const ov2 = await over()
    await shot('n3-contract')
    await T('contract-close-save').click()
    await page.waitForTimeout(1800)
    const f1 = JSON.parse(rec('cw-m1', "payload->'fees'"))
    check('매달2 계약 완료 창이 매달로 이어 받음 → 말일을 고르고 저장 → 달마다 줄(서버)', plan.includes('말일') && rec('cw-m1', 'status') === 'active' && f1.length >= 11 && f1.every((f) => f.monthly && f.amount === 300000 && f.dueDate >= today), { plan, n: f1.length, f: f1[0] })
    const filing = year.find((y) => y.key === 'yd:filing')
    await go('/ops/calendar')
    for (let i = 0; i < 14 && filing && !(await page.locator(`[data-date="${filing.on}"]`).count()); i++) { await T('calendar-next').click(); await page.waitForTimeout(120) }
    await page.locator(`[data-date="${filing?.on}"]`).first().click()
    await page.waitForTimeout(500)
    const cal = await mainText(page)
    await shot('n3b-calendar')
    check("제안년3 계약 창 '일정에 들어가요' → 달력 그 날을 누르면 챙겨 드리기로 한 일", /제안서에 적은 '앞으로 1년' \d+개는 저장하면 일정에 들어가요/.test(note) && /법인세 신고 전에 빠진 것 확인/.test(cal), { on: filing?.on, note: note.slice(0, 300), cal: cal.slice(0, 600) })
    // 석 달마다 뵙기로 적어 드린 고객 — 계약하고 85일이 지나면 오늘 '안부 챙길 계약 고객' 에
    const kept = rec('cw-m1', 'payload')
    sql(`update public.operations_clients set payload = jsonb_set(jsonb_set(payload, '{contract,signedAt}', '"${back(85)}"'), '{sales,proposal,yearFrom}', '"${back(85)}"'), updated_at = now() where id='cw-m1'`)
    await go('/')
    const care = page.locator('[data-testid="care-row"][data-client="cw-m1"]')
    if (!(await care.count())) await page.getByText(/안부 챙길/).first().click().catch(() => {})
    await page.waitForTimeout(500)
    const ct = await flat(care.first())
    await care.first().scrollIntoViewIfNeeded().catch(() => {})
    await shot('n3c-care')
    await care.first().getByRole('button', { name: '안부 카톡' }).click().catch(() => {})
    await page.waitForTimeout(300)
    const cm = await page.evaluate(() => window.__copied ?? '')
    check("제안년4 석 달마다 뵙기로 한 고객 — 85일째 오늘 화면에 · 카톡 글은 '편하신 때 30분'", /석 달마다 뵙기로 했어요 — 약속한 \d+\/\d+ 뒤 85일째 만난 기록 없음/.test(ct) && /석 달에 한 번 뵙고/.test(cm) && /편하신 때 30분/.test(cm), { ct, cm })
    sql(`update public.operations_clients set payload = '${kept.replace(/'/g, "''")}'::jsonb, updated_at = now() where id='cw-m1'`)
    await go('/ops/clients/cw-m1?tab=fees')
    const tab = await flat(T('monthly-block').first())
    await shot('n4-fees')
    check('매달3 수금 탭 — 열두 줄을 늘어놓지 않고 한 칸 · 아직 안 온 달을 못 받은 돈으로 세지 않음', tab.includes('세무 자문') && tab.includes('말일') && (await T('monthly-block').count()) === 1 && !/못 받은 돈 [1-9]/.test(await mainText(page)), tab)
    await go('/money?receive=1')
    await T('receive-sheet').waitFor()
    const list = (await T('receive-row').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '))
    const mine = T('receive-row').filter({ hasText: /해오름식품|물안개제과/ })
    const picked0 = await T('receive-sheet').locator('input[type=checkbox]:checked').count()
    const n = await mine.count()
    for (let i = 0; i < n; i++) await mine.nth(i).locator('input[type=checkbox]').first().check()
    await page.waitForTimeout(300)
    const ov3 = await over()
    await shot('n5-receive')
    await T('receive-save').click()
    await T('receive-sheet').waitFor({ state: 'detached' })
    await page.waitForTimeout(800)
    const got = ['cw-m2', 'cw-m3'].map((id) => JSON.parse(rec(id, "payload->'fees'->0->'receivedAt'")))
    check('매달4 받을 날이 된 돈 — 처음엔 아무것도 안 골라져 있고 · 두 업체를 한 번에 입금(서버 · 받기로 한 날)', picked0 === 0 && n === 2 && got[0] === back(6) && got[1] === back(5), { list, n, got })
    check('매달5 390 — 네 창 옆 넘침 0 · 단추 40px 이상', [ov1, ov2, ov3].every((x) => x.w <= 0 && x.small.length === 0), [ov1, ov2, ov3])
    await ctx.close()
    sql(`delete from public.ops_journal_entries where client_id like 'cw-m%'; delete from public.operations_clients where workspace_id='${CWS}' and id in ('cw-m1','cw-m2','cw-m3'); delete from public.ops_custom_services where workspace_id='${CWS}' and label='세무 자문'`)
  }
  if (ONLY === 'monthly') throw new Error('OFFER_ONLY')
  // ============================== 0⁗′. 통장 내역 — 은행 파일 → 받을 돈 · 매출 · 비용(D-1020 · 390 · npm run qa:custwalk 의 한 묶음) ==============================
  if (ONLY === '' || ONLY === 'bank') {
    const back = (n, f = 'YYYY-MM-DD') => sql(`select to_char((now() at time zone 'Asia/Seoul')::date - ${n}, '${f}')`)
    const rec = (id, q) => sql(`select ${q} from public.operations_clients where id='${id}'`)
    const row = (id, name, payload) =>
      sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', '${id}', '${name}', 'active', '', null, '${JSON.stringify(payload).replace(/'/g, "''")}'::jsonb)`)
    const line = (id, label, due, amount) => ({ id, label, amount, dueDate: due, receivedAt: null, linkedService: null, note: '' })
    row('cw-b1', '새벽상사', { representativeName: '이새벽', contract: { signedAt: '2026-03-02' }, fees: [line('b1a', '자문료', back(6), 300000)] })
    row('cw-b2', '노을유통', { representativeName: '박노을', contract: { signedAt: '2026-03-02' }, fees: [line('b2a', '계약금', back(5), 1100000)] })
    const { ctx, page } = await newPage({ width: 390, height: 844 })
    await login(page, CUSTOMER)
    page.setDefaultTimeout(8000)
    const shot = async (n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png` }).catch(() => {})
    const T = (id) => page.getByTestId(id)
    const day = (n) => back(n, 'YYYY.MM.DD')
    const file = Buffer.from(`<html><meta charset="utf-8"><table><tr><td colspan="5">거래내역조회</td></tr><tr><th>거래일시</th><th>적요</th><th>보낸분/받는분</th><th>출금액</th><th>입금액</th></tr>${[
      [`${day(4)} 10:00:00`, '타행이체', '(주)새벽상사', '0', '300,000'],
      [`${day(3)} 11:00:00`, '타행이체', '김부장', '0', '1,100,000'],
      [`${day(3)} 12:00:00`, '타행이체', '한빛평생교육원', '0', '250,000'],
      [`${day(2)} 13:00:00`, '체크카드', '스타벅스 역삼점', '9,800', '0'],
    ].map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></html>`, 'utf8')
    const open = async () => {
      await page.goto(BASE + '/money?bank=1', { waitUntil: 'networkidle' })
      await T('bank-file').setInputFiles({ name: '입출금내역.xls', mimeType: 'application/vnd.ms-excel', buffer: file })
      await T('bank-result').waitFor()
    }
    const mod = (kind) => Number(sql(`select count(*) from public.module_data where workspace_id='${CWS}' and id like '${kind}_bank_%'`))
    await open()
    const sent = []
    page.on('request', (r) => { if (/입출금내역|%EA%B1%B0%EB%9E%98|김부장|한빛평생/.test(`${r.url()} ${r.postData() ?? ''}`)) sent.push(`${r.method()} ${r.url().slice(0, 90)}`) })
    const on0 = await page.locator('[data-testid=bank-result] input[type=checkbox]:checked').count()
    await shot('b1-in')
    await T('bank-maybe').locator('input').check()
    await T('bank-other').locator('input').check()
    // 한 업체를 저장하는 순간 끊김 — 적힌 것은 적힌 대로, 못 적은 것은 까닭과 함께 남는다
    await page.route('**/rest/v1/operations_clients*', (r) => (r.request().method() !== 'GET' && r.request().url().includes('cw-b2') ? r.abort() : r.fallback()))
    await T('bank-save').click()
    await T('bank-error').waitFor()
    const err = (await T('bank-error').innerText()).replace(/\s+/g, ' ')
    const mid = { b1: rec('cw-b1', "payload->'fees'->0->>'receivedAt'"), b2: rec('cw-b2', "payload->'fees'->0->>'receivedAt'"), inc: mod('inc') }
    await page.unroute('**/rest/v1/operations_clients*')
    await shot('b2-cut')
    check('통장1 이름 · 금액이 맞는 한 줄만 켜짐 → 저장 도중 끊기면 적힌 것은 남고 못 적은 업체를 말해 줌', on0 === 1 && mid.b1 === back(4) && !mid.b2 && mid.inc === 1 && err.includes('노을유통'), { on0, mid, err })
    await T('bank-maybe').locator('input').check()
    await T('bank-save').click()
    await page.waitForTimeout(1500)
    const b2 = JSON.parse(rec('cw-b2', "payload->'fees'->0"))
    check('통장2 남은 것만 다시 → 통장의 그날로 · 보낸 이름을 남김 · 매출은 그대로 한 줄', b2.receivedAt === back(3) && b2.note.includes("통장 '김부장'") && mod('inc') === 1, { b2, inc: mod('inc') })
    await T('bank-next').click()
    await T('bank-cost').locator('input').first().check()
    await T('bank-save').click()
    await page.waitForTimeout(1200)
    await shot('b3-out')
    await open()
    const done = await T('bank-in-done').getAttribute('data-count')
    await T('bank-tab-out').click()
    const doneOut = await T('bank-out-done').getAttribute('data-count')
    check('통장3 같은 파일을 다시 넣어도 모두 이미 적은 것(서버 비용 1 · 매출 1)', done === '3' && doneOut === '1' && mod('exp') === 1 && mod('inc') === 1, { done, doneOut, exp: mod('exp') })
    const over = await page.evaluate(() => { const d = [...document.querySelectorAll('[role="dialog"]')].at(-1); return { w: d.scrollWidth - d.clientWidth, small: [...d.querySelectorAll('button, select, a')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 39.5).length } })
    const other = Number(sql(`select count(*) from public.module_data where workspace_id<>'${CWS}' and id like '%_bank_%'`))
    const fileSent = sent.filter((x) => !/rest\/v1\/(module_data|operations_clients|ops_journal_entries)/.test(x))
    check('통장4 390 넘침 0 · 단추 40px 이상 · 다른 작업공간에 줄 0 · 파일 글이 다른 곳으로 나가지 않음', over.w <= 0 && over.small === 0 && other === 0 && fileSent.length === 0, { over, other, fileSent })
    // D-1071 영수증 — 글자 읽는 부품을 못 받아도(인터넷 막힘) 사진을 보고 적을 수 있고, 답을 못 받은 저장도 서버에 한 줄
    await page.goto(BASE + '/money?receipt=1', { waitUntil: 'networkidle' })
    const slip = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 800); g.fillStyle = '#111'; g.font = '40px sans-serif'; g.fillText('86,000', 200, 400); return c.toDataURL('image/png').split(',')[1] })
    await T('receipt-file').setInputFiles({ name: '영수증.png', mimeType: 'image/png', buffer: Buffer.from(slip, 'base64') })
    await page.waitForFunction(() => document.querySelector('[data-testid=receipt-row]')?.dataset.status === 'done', null, { timeout: 60000 })
    const why = await T('receipt-why').innerText()
    await T('receipt-amount').fill('8.6만')
    await T('receipt-date').fill(back(1))
    await T('receipt-shop').fill('정담한우')
    await T('receipt-category').selectOption('meal')
    let lost = 0
    await page.route('**/rest/v1/module_data*', async (r) => {
      if (r.request().method() !== 'POST' || lost) return r.fallback()
      lost += 1
      await r.fetch().catch(() => {})
      return r.abort()
    })
    await T('receipt-save').click()
    await T('receipt-sheet').waitFor({ state: 'detached', timeout: 20000 }).catch(() => {})
    await shot('b5-receipt')
    const got = sql(`select count(*) || '|' || coalesce(max(payload->>'amount'), '') || '|' || coalesce(max(payload->>'name'), '') || '|' || coalesce(max(payload->>'date'), '') from public.module_data where workspace_id='${CWS}' and id like 'exp_receipt_%'`)
    const elsewhere = Number(sql(`select count(*) from public.module_data where workspace_id<>'${CWS}' and id like 'exp_receipt_%'`))
    check('영수증1 못 읽은 사진도 보고 적기 → 답을 못 받은 저장이 서버에 한 줄 · 다른 작업공간 0', lost === 1 && got === `1|86000|정담한우|${back(1)}` && elsewhere === 0 && /적어 주세요/.test(why), { why, lost, got })
    const undone = await page.getByRole('button', { name: '되돌리기' }).click().then(() => true, () => false)
    await page.waitForTimeout(1500)
    check('영수증2 [되돌리기] → 서버에서도 없어짐', undone && Number(sql(`select count(*) from public.module_data where workspace_id='${CWS}' and id like 'exp_receipt_%'`)) === 0)
    await ctx.close()
    sql(`delete from public.ops_journal_entries where client_id like 'cw-b%'; delete from public.operations_clients where workspace_id='${CWS}' and id in ('cw-b1','cw-b2'); delete from public.module_data where workspace_id='${CWS}' and (id like '%_bank_%' or id like 'exp_receipt_%')`)
  }
  if (ONLY === 'bank') throw new Error('OFFER_ONLY')
  // ============================== 0⁗″. 한 일 알리기 — 매달 받는 고객에게 그달 한 일 한 통(D-1021 · 390 · npm run qa:custwalk 의 한 묶음) ==============================
  if (ONLY === '' || ONLY === 'news') {
    // 25일 ~ 다음 달 10일에만 오늘 화면에 뜬다 — 실제 날짜가 그 밖이면 이 브라우저 시계만 이번 달 28일로(서버 날짜는 그대로)
    const kst = sql(`select to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD')`)
    const day = Number(kst.slice(8))
    const T0 = day >= 25 ? kst : `${kst.slice(0, 8)}28`
    const ym = T0.slice(0, 7)
    const word = `${Number(ym.slice(5))}월`
    const rec = (q) => sql(`select ${q} from public.operations_clients where id='cw-n1'`)
    const payload = {
      representativeName: '정가람',
      contract: { signedAt: '2026-03-02' },
      fees: [{ id: 'cwn1a', label: `자문료 ${word}분`, amount: 300000, dueDate: `${ym}-28`, receivedAt: null, linkedService: null, note: '', monthly: 'mo_cwn1' }],
      services: { venture: { status: 'done', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: `${ym}-05T03:00:00.000Z`, waitingSince: null } },
      sales: { stage: 'closing', interests: [], needs: [], objections: [], memo: '가격에 예민하심' },
    }
    sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', 'cw-n1', '가람정밀', 'active', '', null, '${JSON.stringify(payload).replace(/'/g, "''")}'::jsonb)`)
    const { ctx, page } = await newPage({ width: 390, height: 844 })
    if (T0 !== kst) await ctx.clock.install({ time: new Date(`${T0}T10:00:00+09:00`) })
    await login(page, CUSTOMER)
    page.setDefaultTimeout(8000)
    const shot = async (n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png` }).catch(() => {})
    const T = (id) => page.getByTestId(id)
    const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    if (!(await T('care-news').isVisible().catch(() => false))) await T('today-care').locator('button').first().click().catch(() => {})
    const row = await flat(T('care-news'))
    await T('care-news').click()
    await page.locator('[data-testid=news-sheet][data-ready="1"]').waitFor()
    await page.waitForTimeout(400)
    const pick = await flat(T('news-sheet'))
    await shot('w1-pick')
    check('한일1 구독 고객의 오늘 — 매달 받는 고객 한 곳 → 바로 그 창 · 끝낸 업무가 적혀 있고 내부 메모 · 닫힌 말은 없음', row.includes(`${word} 한 일 알리기 · 1곳`) && pick.includes('마무리') && !/예민|모듈|판정|예상/.test(pick), { row, pick: pick.slice(0, 500) })
    await T('news-own').fill('취업규칙 초안 검토')
    await T('news-next').click()
    await T('news-text').waitFor()
    await page.waitForTimeout(600)
    const text = await T('news-text').innerText()
    const over = await page.evaluate(() => { const d = [...document.querySelectorAll('[role="dialog"]')].at(-1); return { w: d.scrollWidth - d.clientWidth, small: [...d.querySelectorAll('button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 39.5).length } })
    await shot('w2-text')
    const sent0 = rec("payload->'notices'")
    await T('news-sent').click()
    await T('news-sheet').waitFor({ state: 'detached' })
    await page.waitForTimeout(1200)
    const sent1 = rec(`payload->'notices'->>'news:${ym}'`)
    const log = sql(`select count(*) from public.module_data where workspace_id='${CWS}' and payload::text like '%취업규칙 초안 검토%'`)
    check('한일2 글 → [보냈어요] 뒤에만 서버에 그달 한 번 · 보낸 글이 남음 · 대표 회사 이름 0 · 390 넘침 0 · 단추 40px', text.includes('· 취업규칙 초안 검토') && !/미래AI랩|김상호/.test(text) && !String(sent0).includes('news:') && sent1 === T0 && Number(log) >= 1 && over.w <= 0 && over.small === 0, { text, sent0, sent1, log, over })
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    check('한일3 새로 고쳐도 오늘에 다시 뜨지 않는다', !(await T('care-news').count()))
    await ctx.close()
    sql(`delete from public.ops_journal_entries where client_id='cw-n1'; delete from public.operations_clients where workspace_id='${CWS}' and id='cw-n1'; delete from public.module_data where workspace_id='${CWS}' and payload::text like '%취업규칙 초안 검토%'`)
  }
  if (ONLY === 'news') throw new Error('OFFER_ONLY')

  // ============================== [소개] ==============================
  if (ONLY === '' || ONLY === 'refer') {
    const day = (n) => sql(`select to_char((now() at time zone 'Asia/Seoul')::date + ${n}, 'YYYY-MM-DD')`)
    const rec = (id, q) => sql(`select ${q} from public.operations_clients where id='${id}'`)
    const payload = { representativeName: '정가람', contactPhone: '010-5151-1111', contract: { signedAt: '2026-03-02' }, services: { venture: { status: 'done', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: `${day(-5)}T03:00:00.000Z`, waitingSince: null } }, care: { lastContactAt: day(0) }, notes: '수임료를 깎아 달라고 하심' }
    sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', 'cw-r1', '가람정밀', 'active', '', null, '${JSON.stringify(payload).replace(/'/g, "''")}'::jsonb)`)
    const { ctx, page } = await newPage({ width: 390, height: 844 })
    await login(page, CUSTOMER)
    page.setDefaultTimeout(8000)
    const shot = async (n, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` }).catch(() => {})
    const T = (id, p = page) => p.getByTestId(id)
    const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ')
    const go = async (u, p = page) => { await p.goto(BASE + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(500) }
    const ready = () => page.locator('[data-testid=refer-sheet][data-ready="1"]').waitFor()
    const openToday = async () => {
      await go('/')
      if (!(await T('care-refer').isVisible().catch(() => false))) await T('today-care').locator('button').first().click().catch(() => {})
    }
    // 1. 부탁 — 주소가 없으면 그 자리에서 만든다
    await openToday()
    const line = await flat(T('care-refer'))
    await T('care-refer').click()
    await ready()
    const had = await T('refer-sheet').getAttribute('data-link')
    if (await T('refer-make').count()) {
      await T('refer-make').click()
      await page.locator('[data-testid=refer-sheet][data-link="1"]').waitFor()
    }
    await page.waitForTimeout(400)
    const ask = await T('refer-text-ask').inputValue()
    const forward = await T('refer-text-forward').inputValue()
    const url = forward.split('\n').at(-1)
    await shot('r1-sheet')
    check('소개1 구독 고객의 오늘 → 부탁 글 · 그 자리에서 만든 신청 주소가 전달할 글 끝에', line.includes('소개 부탁하기 좋은 곳 · 1곳') && /\/ask\/[0-9a-z]+\?by=[2-9a-z]{7}$/.test(url) && ask.includes('정가람 대표님'), { line, had, url })
    check('소개2 글에 대표 회사 이름 · 내부 메모 · 소개하는 분 이름 0', !/미래AI랩|김상호|수임료|깎아/.test(ask + forward) && !/가람/.test(forward), forward)
    await T('refer-sent').click()
    await T('refer-sheet').waitFor({ state: 'detached' })
    await page.waitForTimeout(1000)
    check('소개3 [보냈어요] → 서버에 부탁한 날', rec('cw-r1', `payload->'notices'->>'refer:${day(0)}'`) === day(0), rec('cw-r1', "payload->'notices'"))
    // 2. 소개받은 분이 그 주소로 신청(로그인 없음)
    const guest = await newPage({ width: 390, height: 844 })
    await go(new URL(url).pathname + new URL(url).search, guest.page)
    const hello = await flat(guest.page.locator('main, body').first())
    await T('intake-name', guest.page).fill('이새한')
    await T('intake-company', guest.page).fill('새한테크')
    await T('intake-phone', guest.page).fill('010-2222-3333')
    await T('intake-message', guest.page).fill('직원 두 명 뽑으려고 해요')
    await T('intake-consent', guest.page).check()
    await shot('r2-ask', guest.page)
    await T('intake-submit', guest.page).click()
    await T('intake-done', guest.page).waitFor()
    check('소개4 신청 화면 — 소개받고 오셨네요 · 누가 소개했는지는 보이지 않는다', hello.includes('소개받고 오셨네요') && !/가람|정가람/.test(hello), hello.slice(0, 300))
    await guest.ctx.close()
    const lead = sql(`select id from public.operations_clients where workspace_id='${CWS}' and company_name like '%새한테크%' limit 1`)
    // 3. 들어온 신청 — 누구 소개인지
    await go(`/ops/clients/${lead}`)
    const from = await flat(T('referred-from').first())
    const words = await flat(page.locator('main'))
    await shot('r3-lead')
    check('소개5 새 고객 화면 — 정가람 대표님 (가람정밀) 소개 · 남긴 말에는 표시가 보이지 않는다', from.includes('정가람 대표님 (가람정밀)') && words.includes('직원 두 명 뽑으려고 해요') && !/\(소개 [2-9a-z]{7}\)/.test(words), { from })
    // 4. 고맙다는 인사
    await go('/')
    await T('today-notices-open').first().click()
    const thanks = page.locator('[data-testid="notice-row"][data-kind="thanks"]').first()
    await thanks.waitFor()
    const hi = await flat(page.locator('[data-testid="notice-row"][data-kind="hello"]').first())
    await shot('r4-thanks')
    await thanks.getByRole('button', { name: '문구 보기' }).click().catch(() => {})
    await page.waitForTimeout(300)
    const said = await flat(thanks)
    check('소개6 보낼 안내 — 첫 인사에 누구 소개인지 · 소개해 주신 분께 감사 인사(신청한 분 이야기 0)', hi.includes('정가람 대표님') && said.includes('가람정밀') && said.includes('소개해 주셔서 진심으로 감사합니다') && !/직원 두 명|이새한/.test(said), { hi, said })
    await thanks.getByRole('button', { name: '보냈어요' }).click()
    await page.waitForTimeout(1200)
    check('소개7 감사 인사 [보냈어요] → 한 번만', new RegExp(`"thanks:${day(0)}@[2-9a-z]{7}"`).test(rec('cw-r1', "payload->'notices'")) && !(await page.locator('[data-testid="notice-row"][data-kind="thanks"]').count()), rec('cw-r1', "payload->'notices'"))
    await openToday()
    check('소개8 부탁한 뒤 · 막 소개해 준 뒤에는 오늘에 다시 뜨지 않는다', !(await T('care-refer').count()))
    await go('/ops/clients/cw-r1?refer=1')
    await ready()
    check('소개9 가람정밀이 소개해 주신 곳 1', (await flat(T('refer-from'))).includes('소개해 주신 곳 1'), await flat(T('refer-sheet')))
    await ctx.close()
    sql(`delete from public.ops_journal_entries where client_id in ('cw-r1', '${lead}'); delete from public.operations_clients where workspace_id='${CWS}' and id in ('cw-r1', '${lead}')`)
  }
  if (ONLY === 'refer') throw new Error('OFFER_ONLY')
  // ============================== [카톡] ==============================
  if (ONLY === '' || ONLY === 'kakao') {
    const day = (n) => sql(`select to_char((now() at time zone 'Asia/Seoul')::date + ${n}, 'YYYY-MM-DD')`)
    const rec = (q) => sql(`select ${q} from public.operations_clients where id='cw-k1'`)
    const rows = (w = '') => Number(sql(`select count(*) from public.ops_journal_entries where client_id='cw-k1' ${w}`))
    const payload = { representativeName: '정가람', contactPhone: '010-5151-2222', sales: { stage: 'proposal', interests: [], needs: [], objections: [], memo: '' } }
    sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', 'cw-k1', '가람정밀', 'active', '', null, '${JSON.stringify(payload)}'::jsonb)`)
    const { ctx, page } = await newPage({ width: 390, height: 844 })
    await login(page, CUSTOMER)
    page.setDefaultTimeout(12000)
    const shot = async (n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png` }).catch(() => {})
    const T = (id) => page.getByTestId(id)
    const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ')
    const go = async (u) => { await page.goto(BASE + u, { waitUntil: 'networkidle' }); await page.waitForTimeout(500) }
    // 날짜 줄을 같이 넣는다 — 없으면 앱이 '아직 오지 않은 오후 3시' 를 어제로 읽어(맞는 읽기) 새벽에 돌릴 때만 기대한 날이 하루 어긋났다
    const [ty, tm, td] = day(0).split('-').map(Number)
    const RAW = [`--------------- ${ty}년 ${tm}월 ${td}일 ${'일월화수목금토'[new Date(Date.UTC(ty, tm - 1, td)).getUTCDay()]}요일 ---------------`, '[나컨설] [오후 3:10] 대표님 주주명부랑 정관 부탁드립니다', '[정가람 대표] [오후 3:12] 정관은 내일 보내드릴게요', '[나컨설] [오후 3:15] 네 견적서는 모레까지 보내드리겠습니다', '[정가람 대표] [오후 3:16] 직원은 12명이고 작년 매출 31억입니다', '[정가람 대표] [오후 3:17] 주민번호는 800101-1234567 이에요'].join('\n')
    const sentAi = []
    page.on('request', (r) => { if (r.url().includes('/api/ai') && /주주명부|정관/.test(r.postData() ?? '')) sentAi.push(r.postData()) })
    const paste = async (t) => {
      await go('/')
      const box = page.getByTestId('home-ask').locator('textarea')
      await box.click()
      await box.fill(t)
      await box.press('Enter')
      await T('kakao-sheet').waitFor()
      await page.waitForTimeout(900)
    }
    await paste(RAW)
    const read = await flat(T('kakao-sheet'))
    await shot('k1-read')
    check('카톡1 구독 고객의 오늘 대화창에 붙이면 — 이름으로 업체 · 받을 서류 · 내가 할 일 · 사정 · AI 로 나간 것 0', (await T('kakao-client').inputValue()) === 'cw-k1' && read.includes('정관') && read.includes('주시기로') && read.includes('견적서 보내기') && read.includes('12명') && sentAi.length === 0, [read, sentAi.length])
    // 업체 기록은 서버에 들어갔는데 답을 못 받는다(한 번) · 두 번 누른다
    let cut = 0
    await page.route('**/rest/v1/operations_clients*', async (r) => {
      if (r.request().method() === 'GET' || cut) return r.fallback()
      cut += 1
      return route({ request: () => r.request(), fetch: (o) => r.fetch(o), abort: (...x) => r.abort(...x), fulfill: () => r.abort() })
    })
    await T('kakao-save').dblclick()
    await T('kakao-sheet').waitFor({ state: 'detached', timeout: 45000 }).catch(() => {})
    if (await T('kakao-sheet').count()) { await T('kakao-save').click(); await T('kakao-sheet').waitFor({ state: 'detached', timeout: 45000 }) }
    await page.waitForTimeout(800)
    const reqs = JSON.parse(rec("coalesce(payload->'docRequests','[]'::jsonb)") || '[]')
    check('카톡2 답을 못 받아도 업무 일기 · 요청한 서류 · 할 일이 한 벌', cut === 1 && rows("and service_key='kakao:talk'") === 1 && rows("and service_key='kakao:todo'") === 1 && reqs.length === 2 && reqs.some((r) => r.dueOn === day(1)) && rec("payload->>'employeeCount'").includes('12'), [cut, rows(), reqs])
    check('카톡3 주민등록번호는 서버에 남지 않는다', !/800101|1234567/.test(sql(`select string_agg(content,' ') from public.ops_journal_entries where client_id='cw-k1'`)) && !/800101/.test(rec('payload::text')))
    await paste(RAW)
    check('카톡4 같은 대화를 또 붙이면 새로 적을 말이 없다', (await flat(T('kakao-sheet'))).includes('이미 다 적어 둔 대화') && (await T('kakao-save').isDisabled()))
    await paste(`${RAW}\n[정가람 대표] [오후 6:30] 혹시 벤처인증은 언제쯤 나올까요?`)
    const more = await flat(T('kakao-sheet'))
    await T('kakao-save').click()
    await T('kakao-sheet').waitFor({ state: 'detached' })
    await page.waitForTimeout(800)
    const two = rows()
    await page.getByRole('button', { name: '되돌리기' }).first().click()
    await page.waitForTimeout(2500)
    check('카톡5 이어진 말만 · 답 안 한 말은 할 일 → [되돌리기] 는 이번 것만', more.includes('적을 대화 1마디') && more.includes('카톡 답하기') && two === 4 && rows() === 2 && JSON.parse(rec("coalesce(payload->'docRequests','[]'::jsonb)")).length === 2, [more, two, rows()])
    await go('/ops/clients/cw-k1?tab=journal')
    check('카톡6 업체 화면 업무 일기에 그 대화 · 단추 · 넘침 0 · AI 0', (await page.locator('main').innerText()).includes('카톡으로 이야기함') && (await T('journal-kakao').count()) === 1 && (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0 && sentAi.length === 0)
    await shot('k2-journal')
    await ctx.close()
    sql(`delete from public.ops_journal_entries where client_id='cw-k1'; delete from public.operations_clients where workspace_id='${CWS}' and id='cw-k1'`)
  }
  if (ONLY === 'kakao') throw new Error('OFFER_ONLY')
  // ============================== [신청] ==============================
  if (ONLY === '' || ONLY === 'apply') {
    const day = (n) => sql(`select to_char((now() at time zone 'Asia/Seoul')::date + ${n}, 'YYYY-MM-DD')`)
    const app = (id = 'cw-f1') => JSON.parse(sql(`select coalesce(payload->'fundingApplications'->0, '{}'::jsonb) from public.operations_clients where id='${id}'`) || '{}')
    const patchApp = (o) => sql(`update public.operations_clients set payload = jsonb_set(payload, '{fundingApplications,0}', (payload->'fundingApplications'->0) || '${JSON.stringify(o)}'::jsonb) where id='cw-f1'`)
    const fee = (id, service = null) => ({ id, serviceKey: service, kind: 'success', label: '성공보수', amount: 3000000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '', conditionKind: 'funding_executed' })
    const put = (id, name, payload) => sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', '${id}', '${name}', 'active', '', null, '${JSON.stringify(payload)}'::jsonb)`)
    put('cw-f1', '나래정밀', { representativeName: '최나래', contactPhone: '010-6161-3333', contract: { signedAt: day(-40) }, sales: { stage: 'signed', interests: [] }, fees: [fee('ff1')], services: { policyFund: { status: 'in_progress', nextTask: '', dueDate: '', note: '' } } })
    put('cw-f2', '도담산업', { representativeName: '한도담', contactPhone: '010-6161-4444', contract: { signedAt: day(-40) }, sales: { stage: 'signed', interests: [] }, fees: [fee('ff2')], services: { policyFund: { status: 'in_progress', nextTask: '', dueDate: '', note: '' } } })
    const { ctx, page } = await newPage({ width: 390, height: 844 })
    await login(page, CUSTOMER)
    page.setDefaultTimeout(12000)
    const shot = async (n) => { if (!SHOTS) return; await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/${n}.png` }).catch(() => {}) }
    const T = (id) => page.getByTestId(id)
    const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ')
    const go = async (u) => { await page.goto(BASE + u, { waitUntil: 'networkidle' }); await page.waitForTimeout(600) }
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    /** 오늘 '확인할 것' 에서 그 업체 · 그 물음 */
    const ask = async (client, word) => {
      await go('/ops/decide')
      const row = page.locator(`[data-testid="decision"][data-client="${client}"]`).filter({ hasText: word }).first()
      await row.waitFor({ timeout: 6000 }).catch(() => {})
      // 휴대폰 목록은 접힌 줄 — 눌러서 답 단추를 편다
      if ((await row.count()) && !(await row.getByTestId('decision-yes').isVisible().catch(() => false))) await row.getByRole('button').first().click()
      await page.waitForTimeout(300)
      return row
    }
    // 1. 신청 건을 손으로 — 업무 탭 정책자금 카드 [신청한 곳 적기](더보기 › 자금 · 지원사업 보기 와 같은 곳)
    await go('/ops/clients/cw-f1?tab=work')
    if (!(await T('svc-funding').count())) await page.locator('main').getByRole('button', { name: /정책자금/ }).first().click()
    await T('svc-funding').first().scrollIntoViewIfNeeded()
    await shot('f0-work')
    await T('svc-funding').first().click()
    await page.getByRole('button', { name: '신청 건 추가' }).click()
    await page.getByPlaceholder('예: 청년창업사관학교').fill('혁신성장 운전자금')
    await page.getByPlaceholder('예: 중진공').fill('중진공')
    await page.locator('section[aria-labelledby="funding"] input[type="date"]').last().fill(day(5))
    await page.getByRole('button', { name: '추가', exact: true }).click()
    await T('apply-stage').waitFor()
    await page.waitForTimeout(900)
    await shot('f1-added')
    check('신청1 구독 고객이 정책자금 신청 건을 손으로 → 접수 단추가 있는 줄 · 넘침 0', app().programName === '혁신성장 운전자금' && (await T('apply-submitted').count()) === 1 && (await wide()) <= 0, app())
    // 2. 마감이 지났는데 준비 중 → 냈나요
    patchApp({ applyDueDate: day(-2) })
    let row = await ask('cw-f1', '혁신성장')
    const q1 = await flat(row)
    await shot('f2-submit')
    await row.getByTestId('decision-yes').click()
    await page.waitForTimeout(1500)
    check('신청2 마감이 지나면 냈는지 묻는다 → [냈어요] 접수(마감일로)', q1.includes('냈') && app().status === 'submitted' && app().submittedAt === day(-2), [q1, app()])
    // 3. 접수한 지 한 달 → 결과가 나왔나요 → 고르기 → 되돌리기 → 다시
    patchApp({ submittedAt: day(-31), applyDueDate: day(-31) })
    row = await ask('cw-f1', '혁신성장')
    const q2 = await flat(row)
    await shot('f3-result')
    await row.getByTestId('decision-choice').selectOption('selected').catch(async () => { await row.getByTestId('decision-choice').getByText(/승인|선정/).first().click() })
    await row.getByTestId('decision-yes').click()
    await page.waitForTimeout(1500)
    const st1 = app().status
    await page.getByRole('button', { name: '되돌리기' }).first().click()
    await page.waitForTimeout(1500)
    const st2 = app().status
    row = await ask('cw-f1', '혁신성장')
    await row.getByTestId('decision-choice').selectOption('selected').catch(async () => { await row.getByTestId('decision-choice').getByText(/승인|선정/).first().click() })
    await row.getByTestId('decision-yes').click()
    await page.waitForTimeout(1500)
    check('신청3 접수한 지 한 달 → 결과를 묻는다 → 승인 → [되돌리기] 는 접수로 → 다시 승인', q2.includes('결과') && st1 === 'selected' && st2 === 'submitted' && app().status === 'selected', [q2, st1, st2, app()])
    // 4. 승인된 지 2주 → 돈이 들어왔나요 → 입금액 → 성공보수를 받을 때
    patchApp({ resultAt: day(-15), approvedAmount: 50000000 })
    row = await ask('cw-f1', '혁신성장')
    const q3 = await flat(row)
    await shot('f4-paid')
    await row.getByTestId('decision-yes').click()
    await page.waitForTimeout(1500)
    const paid = app()
    check('신청4 승인된 지 2주 → 돈이 들어왔는지 → 확정 금액 그대로 입금으로', /들어왔/.test(q3) && paid.executedAmount === 50000000 && paid.executedAt === day(0), [q3, paid])
    await go('/')
    await T('today-notices-open').first().click()
    await page.waitForTimeout(700)
    const out = await flat(page.getByRole('dialog').first())
    await shot('f5-outbound')
    check("신청5 오늘 '보낼 안내' 에 나래정밀 성공보수 청구", out.includes('나래정밀') && out.includes('성공보수'), out.slice(0, 400))
    // 5. 신청 건을 적지 않은 곳 — 업무만 끝내도 묻는다
    row = await ask('cw-f2', '정책자금')
    const before = await row.count()
    sql(`update public.operations_clients set payload = jsonb_set(payload, '{services,policyFund}', '{"status":"done","nextTask":"","dueDate":"","note":"","completedAt":"${new Date().toISOString()}"}'::jsonb) where id='cw-f2'`)
    row = await ask('cw-f2', '정책자금')
    const q5 = await flat(row)
    await shot('f6-no-app')
    await row.getByTestId('decision-yes').click()
    await page.waitForTimeout(1500)
    const met = sql(`select payload->'fees'->0->>'conditionMetAt' from public.operations_clients where id='cw-f2'`)
    check('신청6 신청 건 없이 정책자금 업무만 끝낸 곳도 돈이 들어왔는지 묻는다 → 받을 돈', before === 0 && q5.includes('정책자금이 들어왔나요') && met === day(0), [before, q5, met])
    check('신청7 390 옆 넘침 0 · 전문 모듈 말 0', (await wide()) <= 0 && !PRO_WORDS.test([q1, q2, q3, q5].join(' ')), [q1, q2, q3, q5])
    await ctx.close()
    sql(`delete from public.ops_journal_entries where client_id in ('cw-f1','cw-f2'); delete from public.operations_clients where workspace_id='${CWS}' and id in ('cw-f1','cw-f2')`)
  }
  if (ONLY === 'apply') throw new Error('OFFER_ONLY')
  // ============================== [첫 글] ==============================
  if (ONLY === '' || ONLY === 'post') {
    const { ctx, page } = await newPage({ width: 390, height: 844 })
    await login(page, CUSTOMER)
    page.setDefaultTimeout(8000)
    const shot = async (n) => SHOTS && page.screenshot({ path: `${SHOTS}/post-${n}.png` }).catch(() => {})
    const T = (id) => page.getByTestId(id)
    const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
    const go = async (u) => { await page.goto(BASE + u, { waitUntil: 'networkidle' }); await page.waitForTimeout(500) }
    const chips = async (pre = 'thr') => { await T(`${pre}-qs-chip`).first().waitFor(); return (await T(`${pre}-qs-chip`).allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()) }
    const add = (id, name, rep, sales) => {
      const payload = { representativeName: rep, contactPhone: '010-7373-0000', sales: { stage: 'lead', source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, history: [], ...sales } }
      sql(`insert into public.operations_clients (workspace_id, id, company_name, status, next_action, next_action_due_date, payload) values ('${CWS}', '${id}', '${name}', 'active', '', null, '${JSON.stringify(payload).replace(/'/g, "''")}'::jsonb)`)
    }
    // 1. 아무것도 모를 때 → 분야를 고르면 주제가 그 분야로
    await go('/marketing/threads')
    const before = await chips()
    await go('/marketing')
    await T('mk-start').waitFor()
    await T('mk-start-name').fill('박서연')
    await page.locator('[data-testid="mk-start-chip"][data-id="gov_money"]').click()
    await T('mk-start-save').click()
    await T('mk-path').waitFor()
    check('첫 글1 분야를 알려 주면 시작 길 1/5 · 아직 고객이 없으면 관심 주제 줄 0', (await flat(T('mk-path-count'))).includes('1/5') && (await T('mk-path-asked').count()) === 0, await flat(T('mk-path')))
    await go('/marketing/threads')
    const mine = await chips()
    await go('/marketing/shorts')
    const mineS = await chips('sht')
    // D-1079 1월 ~ 3월에는 확인한 사실이 있는 '올해 … 정책자금' 이 내 분야 자리에 먼저 온다
    check("첫 글2 '정부 돈' 을 고르면 글 · 대본 화면의 앞 주제가 정책자금 · 고용지원금 · 정부지원사업", before.slice(0, 3).join() !== mine.slice(0, 3).join() && /^정책자금,고용지원금,(?:정부지원사업|올해 (?:중소기업|소상공인) 정책자금)$/.test(mine.slice(0, 3).join()) && mineS.slice(0, 3).join() === mine.slice(0, 3).join(), { before: before.slice(0, 3), mine: mine.slice(0, 3), mineS: mineS.slice(0, 3) })
    // 2. 업체 기록에 고민이 쌓이면 → 그 주제가 맨 앞
    add('cw-p1', '비밀정공', '김숨김', { concern: '가지급금이 3억 넘게 있어서 걱정이에요' })
    add('cw-p2', '비밀푸드', '이숨김', { concern: '가지급금 정리하고 싶어요', interests: ['가지급금'] })
    add('cw-p3', '비밀테크', '박숨김', { interests: ['가지급금', '벤처인증'] })
    await go('/marketing')
    await T('mk-path-asked').waitFor()
    const row = await flat(T('mk-path-asked'))
    await shot('path')
    check('첫 글3 시작 길 — 내 고객의 관심 주제(많은 것 먼저 · 한 곳이면 수 없음) · 40px', /가지급금 3곳/.test(row) && /벤처인증(?! 1곳)/.test(row) && (await T('mk-path-asked-go').evaluateAll((xs) => Math.min(...xs.map((x) => Math.round(x.getBoundingClientRect().height))))) >= 40, row)
    await go('/marketing/threads')
    const asked = await chips()
    await shot('chips')
    check('첫 글4 글 화면 — 관심 주제 둘 다음에 내 분야', /^가지급금 3곳,벤처인증,(?:정책자금|올해 (?:중소기업|소상공인) 정책자금)$/.test(asked.slice(0, 3).join()), asked.slice(0, 4))
    await T('thr-qs-chip').first().click()
    const note = await flat(T('thr-qs-asked'))
    check('첫 글5 고르면 까닭 한 줄 — 고민으로 말한 곳만 센다(관심 칸만 있는 곳은 빼고)', note === '내 고객 3곳의 관심 주제예요 — 고민으로 말한 2곳은 글에도 써요.', note)
    // 3. AI 에 가는 것 — 주제 이름과 곳 수뿐
    const n0 = aiCalls.length
    aiReply = { headline: '세 안', items: [{ title: '가지급금, 미루면 어떻게 될까요?', tag: 'B', body: '가지급금, 미루면 어떻게 될까요?\n상담에서 두 분이 같은 걱정을 하셨어요.', detail: '', when: '질문' }], next: [], note: '' }
    await T('thr-qs-ai').click()
    await page.waitForTimeout(600)
    await T('thr-qs-ai').click()
    await T('thr-body').waitFor()
    await page.waitForFunction(() => (document.querySelector('[data-testid="thr-body"]')?.value ?? '').length > 5, null, { timeout: 15000 }).catch(() => {})
    const sent = aiCalls.at(-1)?.user ?? ''
    check("첫 글6 글 쓰는 AI 에 간 것 — '가지급금' 을 고민으로 말한 고객 2곳(회사 · 사람 이름 · 남긴 말 · 전화 0)", aiCalls.length === n0 + 1 && sent.includes("'가지급금'을 고민으로 말한 고객이 2곳") && !/비밀|숨김|3억|7373|정리하고 싶/.test(sent), sent.match(/.{0,60}고민으로.{0,60}/)?.[0] ?? sent.slice(0, 300))
    aiReply = null
    const body = await T('thr-body').inputValue()
    await shot('draft')
    check('첫 글7 완성 글이 글 칸에', body.length > 5, body)
    await T('thr-body').fill('가지급금, 그냥 두면 어떻게 될까요?\n대표님들이 요즘 많이 물으세요.')
    await T('thr-posted').click()
    await page.waitForTimeout(1200)
    const posted = sql(`select count(*) from public.module_data where workspace_id='${CWS}' and payload::text like '%대표님들이 요즘 많이 물으세요%'`)
    check('첫 글8 [올렸어요] → 서버에 한 줄', posted === '1', posted)
    await go('/marketing')
    await T('mk-path').waitFor()
    check('첫 글9 시작 길 — 주제 · 쓰기 · 올리기가 한 번에 끝나고 다음은 연락 받는 길', (await T('mk-path').getAttribute('data-next')) === 'ending' && (await flat(T('mk-path-count'))).includes('4/5') && (await T('mk-path-asked').count()) === 0, await flat(T('mk-path')))
    check('첫 글10 390 옆 넘침 0', (await overflowX(page)) === 0)

    // D-1132 1주일치도 내 고객이 물은 것 · 내 분야에서 — 쓰기 전에 [바꾸기]
    {
      const wk = async () => {
        await go('/marketing?view=plan')
        const sample = T('yt-sample')
        if (await sample.count()) { await sample.first().click(); await page.waitForTimeout(700) }
        await openMkHomeMore(page)
        await T('mk-week-pick-now').first().waitFor()
        return flat(T('mk-week-pick-now').first())
      }
      const auto = await wk()
      await shot('week-auto')
      check('첫 글W1 1주일치 주제 — 첫째는 내 고객이 물은 것 · 나머지는 내 분야(고르기 전에 한 줄로 보인다)', /이번 주 주제 — (가지급금|벤처인증) · /.test(auto) && /정책자금|고용지원금|정부지원사업|대환대출|수출바우처|R&D/.test(auto) && !/가업승계|최저임금/.test(auto), auto)
      await T('mk-week-pick-open').click()
      const box = await flat(T('mk-week-pick-box'))
      await shot('week-open')
      check('첫 글W2 [바꾸기] — 내 고객이 물은 것에 곳 수 · 셋까지 · 단추 40px · 옆 넘침 0', /가지급금 · 고객 3곳/.test(box) && /3개 고름 — 바꾸려면/.test(box) && (await page.locator('[data-testid="mk-week-pick-box"] button').evaluateAll((xs) => Math.min(...xs.map((x) => x.getBoundingClientRect().height)))) >= 40 && (await overflowX(page)) === 0, box)
      for (const x of await page.locator('[data-testid="mk-week-pick-chip"][aria-pressed="true"]').all().then((l) => l.reverse())) await x.click()
      check('첫 글W3 하나도 안 고르면 저장 꺼짐', await T('mk-week-pick-save').isDisabled())
      await T('mk-week-pick-own').fill('직원 퇴직금 중간정산')
      await T('mk-week-pick-add').click()
      await T('mk-week-pick-save').click()
      await T('mk-week-pick-box').waitFor({ state: 'detached' })
      const mineNow = await flat(T('mk-week-pick-now').first())
      const again = await wk()
      check('첫 글W4 직접 적은 주제 하나로 → 새로 고쳐도 그대로 · 서버에 한 줄', mineNow === '이번 주 주제 — 직원 퇴직금 중간정산' && again === mineNow && sql(`select count(*) from public.module_data where workspace_id='${CWS}' and payload::text like '%직원 퇴직금 중간정산%'`) === '1', { mineNow, again })
      const from = aiCalls.length
      const weekBtn = T('mk-week-open').first()
      await weekBtn.click()
      await page.waitForTimeout(500)
      await weekBtn.click()
      for (let i = 0; i < 60 && aiCalls.length - from < 6; i += 1) await page.waitForTimeout(250)
      await page.waitForSelector('[data-testid="mk-week-ai"]:not([data-state="running"])', { timeout: 25000 })
      const sentW = aiCalls.slice(from).map((c) => c.user)
      check('첫 글W5 1주일치 AI 여섯 갈래에 간 주제가 모두 그 주제 · 회사 · 사람 이름 0', sentW.length === 6 && sentW.every((u) => u.includes('직원 퇴직금 중간정산')) && !sentW.some((u) => /비밀정공|비밀푸드|비밀테크|김숨김|이숨김|박숨김/.test(u)), sentW.map((u) => (/소재: ([^\n]+)/.exec(u) ?? /주제[^\n]{0,80}/.exec(u) ?? [''])[0]))
      await shot('week-made')
      await wk().catch(() => '')
      await go('/marketing?week=1')
      await T('mk-week-pairs').locator('summary').click()
      const wkTitle = await flat(T('mk-week-pairs'))
      await shot('week-view')
      check('첫 글W6 1주일치 화면 머리 [주제] 안에 그 주제만(다른 주제와 묶지 않음) · 만든 뒤 달라졌다는 말 없음 · 거기서도 [바꾸기]', wkTitle.includes('직원 퇴직금 중간정산') && !wkTitle.includes('×') && (await T('mk-week-changed').count()) === 0 && (await T('mk-week-pick-open').count()) === 1, wkTitle.slice(0, 300))
    }

    // 정부 돈 일을 하지 않는 분(노무) — 본업 주제 다섯 대신 내 분야 · 1주일치도 그 분야로
    {
      const prof = sql(`select payload::text from public.module_data where workspace_id='${CWS}' and payload::text like '%박서연%' limit 1`)
      check('첫 글W7 준비 — 내 브랜드 줄이 서버에', prof.includes('박서연'), prof.slice(0, 200))
      const prefRow = sql(`select count(*) from public.module_data where workspace_id='${CWS}' and payload::text like '%"interests"%'`)
      sql(`update public.module_data set payload = replace(payload::text, '"gov_money"', '"hr"')::jsonb where workspace_id='${CWS}' and payload::text like '%"gov_money"%'`)
      sql(`update public.module_data set payload = payload - 'weekPick' where workspace_id='${CWS}' and payload ? 'weekPick'`)
      await go('/marketing?view=plan')
      const sample = T('yt-sample')
      if (await sample.count()) { await sample.first().click(); await page.waitForTimeout(700) }
      await openMkHomeMore(page)
      await page.waitForTimeout(600)
      const home = await flat(T('mk-home'))
      await shot('week-hr')
      const keys = await T('mk-mine-key').allInnerTexts()
      const keyH = await T('mk-mine-key').evaluateAll((xs) => Math.min(...xs.map((x) => x.getBoundingClientRect().height)))
      const fixedN = await T('mk-fixed').count()
      await go('/marketing?week=1')
      await T('mk-week-pairs').locator('summary').click()
      const nowHr = await flat(T('mk-week-pick-now'))
      check('첫 글W7 노무 일을 하는 분 — [더 보기] 에 내 분야 주제 다섯(고객이 물은 것 · 올해 것 하나 · 정책자금 · 기업인증 칩 0) · 1주일치도 그 분야로', keys.length === 5 && keyH >= 40 && fixedN === 0 && keys.filter((k) => /^올해/.test(k)).length === 1 && keys.some((k) => /청년고용|임금체계|고용지원금/.test(k)) && !/정책자금|기업인증|정부지원사업/.test(keys.join() + nowHr) && /청년고용|임금체계|급여대장|통합고용|고용지원금|복지|올해/.test(nowHr), { prefRow, keys, nowHr, home: home.slice(0, 200) })
    }

    // 4. D-1047 상담 신청 주소를 끝인사에 → 글마다 다른 주소 → 그 글을 본 분이 신청 → 어느 글을 보고 왔는지
    await go('/marketing/basics?open=intake')
    if (await T('mk-intake-create').count()) {
      if (await T('mk-intake-title').count()) await T('mk-intake-title').fill('한빛경영컨설팅 상담 신청')
      await T('mk-intake-create').click()
      await page.locator('[data-testid="mk-intake"][data-link="1"]').waitFor()
    }
    if (await T('mk-intake-ending').count()) await T('mk-intake-ending').click()
    await page.waitForTimeout(900)
    const write = async (body) => {
      await go('/marketing/threads')
      await T('thr-qs-topic').fill('퇴직금 준비')
      await T('thr-hand').click()
      await T('thr-body').waitFor()
      await T('thr-body').fill(body)
      return T('thr-comment').inputValue()
    }
    const replyA = await write('퇴직금, 미리 준비하면 부담이 줄어요\n대표님들께 자주 드리는 말씀이에요.')
    await shot('self')
    const linkA = replyA.match(/\S*\/ask\/\S+/)?.[0] ?? ''
    check("첫 글11 글을 쓰기 시작하면 '본인 댓글' 에 이 글만의 상담 신청 주소", /\/ask\/[0-9a-z]+\?from=threads&p=[2-9a-z]{7}$/.test(linkA), replyA)
    await T('thr-posted').click()
    await page.waitForTimeout(1200)
    const replyB = await write('가수금도 정리할 때가 있어요\n짧게 적어 봅니다.')
    const linkB = replyB.match(/\S*\/ask\/\S+/)?.[0] ?? ''
    await T('thr-posted').click()
    await page.waitForTimeout(1200)
    check('첫 글12 글마다 다른 주소', linkB !== '' && linkB !== linkA, { linkA, linkB })
    const ask = async (link, name, company, tel) => {
      const { ctx: c, page: q } = await newPage({ width: 390, height: 844 })
      const u = new URL(link.startsWith('http') ? link : `https://${link}`)
      await q.goto(BASE + u.pathname + u.search, { waitUntil: 'networkidle' })
      const seen = (await q.locator('body').innerText()).replace(/\s+/g, ' ')
      await q.getByTestId('intake-name').fill(name)
      await q.getByTestId('intake-company').fill(company)
      await q.getByTestId('intake-phone').fill(tel)
      await q.getByTestId('intake-message').fill('퇴직금이 궁금해요')
      await q.getByTestId('intake-consent').check()
      await q.getByTestId('intake-submit').click()
      await q.getByTestId('intake-done').waitFor()
      await c.close()
      return seen
    }
    const seen = await ask(linkA, '최새롬', '새롬정밀', '010-7474-1111')
    await ask(linkA, '조나래', '나래산업', '010-7474-2222')
    await ask(linkB, '문다온', '다온물산', '010-7474-3333')
    check('첫 글13 신청하는 분 화면에는 글 표시가 안 보인다', !/\(글 |p=/.test(seen), seen.slice(0, 300))
    const cid = sql(`select id from public.operations_clients where workspace_id='${CWS}' and company_name='새롬정밀'`)
    await go('/')
    await T('today-notices-open').first().click()
    await T('from-post').first().waitFor()
    const hello = (await page.locator('[data-testid="notice-row"][data-kind="hello"]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '))
    await shot('hello')
    const mineRow = hello.find((t) => t.includes('새롬정밀')) ?? ''
    check('첫 글14 첫 인사 판 — 어느 글을 보고 왔는지 · 표시 글자는 안 보임', /본 글 스레드 \d+\/\d+ ‘퇴직금, 미리 준비하면 부담이 줄어요’/.test(mineRow) && !/\(글 /.test(hello.join()), hello)
    await go(`/ops/clients/${cid}`)
    await T('from-post').waitFor()
    const cl = await flat(T('from-post'))
    await shot('client')
    check('첫 글15 업체 화면에도 · 남긴 말은 신청한 분이 쓴 그대로', cl.includes('퇴직금, 미리 준비하면 부담이 줄어요') && !/\(글 /.test(await flat(page.locator('main'))), cl)
    await go('/marketing/threads?tab=records')
    await T('thr-rec-came').first().waitFor()
    const came = (await T('thr-rec-came').allInnerTexts()).join()
    await shot('records')
    check('첫 글16 글 기록 — 글마다 상담 신청 수(2곳 · 1곳)', came.includes('2곳') && came.includes('1곳'), came)
    await go('/marketing')
    await T('mk-path-best').waitFor()
    const best = await flat(T('mk-path-best'))
    await shot('best')
    check('첫 글17 마케팅 첫 화면 — 고객을 가장 많이 데려온 글 · [비슷한 글 쓰기]', best.includes('퇴직금') && best.includes('2곳') && (await T('mk-path-best-again').count()) === 1, best)
    await T('mk-path-best-again').click()
    await T('thr-qs').waitFor()
    check('첫 글18 누르면 그 주제를 들고 글 화면으로 · 390 옆 넘침 0', (await T('thr-qs-topic').inputValue()).includes('퇴직금') && (await overflowX(page)) === 0, await T('thr-qs-topic').inputValue())
    await ctx.close()
    sql(`delete from public.operations_clients where workspace_id='${CWS}' and (id in ('cw-p1','cw-p2','cw-p3') or company_name in ('새롬정밀','나래산업','다온물산'))`)
    if (ONLY === '') sql(`delete from public.module_data where workspace_id='${CWS}'`)
  }
  if (ONLY === 'post') throw new Error('OFFER_ONLY')
  // ============================== 1. 첫날 — 빈 계정으로 화면 한 바퀴 ==============================
  const phone = await newPage({ width: 390, height: 844 })
  const pc = await newPage({ width: 1440, height: 900 })
  await login(phone.page, CUSTOMER)
  await login(pc.page, CUSTOMER)
  check('로그인: 고객 계정이 오늘 화면으로', new URL(phone.page.url()).pathname === '/' && new URL(pc.page.url()).pathname === '/', phone.page.url())

  // 메뉴에 보이는 주소 전부(PC 왼쪽 메뉴) + 고객에게 열린 깊은 화면
  const menuLinks = await pc.page.evaluate(() => [...new Set([...document.querySelectorAll('aside a[href^="/"]')].map((a) => a.getAttribute('href')))])
  const SCREENS = [...new Set([...menuLinks, '/', '/ops/clients', '/planner', '/marketing', '/marketing/threads', '/marketing/shorts', '/marketing/youtube', '/marketing/basics', '/marketing/library', '/settings', '/settings?tab=data', '/settings?tab=workspace', '/guide', '/me', '/assistant', '/sales', '/finance', '/inbox'])].filter(Boolean)
  if (ONLY !== 'say') {
    for (const [label, p] of [['390', phone.page], ['1440', pc.page]]) {
      for (const s of SCREENS) {
        restBodies = []
        await p.goto(BASE + s, { waitUntil: 'networkidle' }).catch(() => {})
        await p.waitForTimeout(700)
        const t = await bodyText(p)
        const m = await mainText(p)
        const of = await overflowX(p)
        const closed = /화면을 찾지 못했|이 화면은 .*열려 있지 않|쓸 수 없는 화면/.test(m)
        const row = { size: label, path: s, landed: new URL(p.url()).pathname + new URL(p.url()).search, chars: m.replace(/\s/g, '').length, overflow: of, closed, operator: (m.match(OPERATOR_WORDS) ?? [])[0] ?? '', leaked: leaked(t + restBodies.join('')) }
        report.screens.push(row)
        if (SHOTS) await p.screenshot({ path: `${SHOTS}/day1-${label}-${s.replace(/[/?=&]/g, '_') || 'home'}.png`, fullPage: label === '390' })
      }
    }
    const bad = (f) => report.screens.filter(f).map((r) => `${r.size} ${r.path}${r.operator ? ' [' + r.operator + ']' : ''}${r.overflow > 0 ? ' +' + r.overflow : ''}`)
    check('첫날 화면: 옆 넘침 0(390 · 1440)', bad((r) => r.overflow > 1).length === 0, bad((r) => r.overflow > 1))
    check('첫날 화면: 운영자 말 · 영어 원문 · undefined/NaN 0', bad((r) => r.operator).length === 0, bad((r) => r.operator))
    check('첫날 화면: 대표 자료 0(화면 글 · 받은 응답)', bad((r) => r.leaked.length > 0).length === 0, bad((r) => r.leaked.length > 0))
    check('첫날 화면: 메뉴에 있는 화면은 모두 열린다(닫힌 화면 0)', report.screens.filter((r) => menuLinks.includes(r.path) && r.closed).length === 0, report.screens.filter((r) => menuLinks.includes(r.path) && r.closed).map((r) => `${r.size} ${r.path}`))
  }

  // ============================== 2. 말 — 빈 계정 ==============================
  if (ONLY !== 'screens') {
    const DAY1 = [
      '뭐라고 말하면 돼?', '뭐 할 수 있어', '도와줘', '안녕', '오늘 뭐 있어', '오늘 브리핑해 줘', '오늘 일정 알려 줘', '밀린 일 뭐야',
      '우리 고객 몇 곳이야', '받을 돈 있는 업체 어디야', '이번 달 매출 얼마야', '새 상담 신청 있어', '알림 뭐 있어',
      '고객 관리 열어 줘', '일정 열어 줘', '마케팅 열어 줘', '스레드 열어 줘', '설정 열어 줘', '사용법 알려 줘',
      '콘텐츠 3개 뽑아 줘', '스레드 글 써 줘', '이번 주 뜨는 주제 뭐야', '상담 신청 링크 줘',
      // D-822 처음 쓰는 사람이 묻는 '하는 법' · 값 · 같이 쓰기
      '업체 등록은 어떻게 해', '서류는 어떻게 받아', '상담 신청은 어떻게 받아', '휴대폰에서도 돼?', '가격 얼마야', '고객 한꺼번에 등록하고 싶어', '다른 사람도 같이 쓸 수 있어',
      // D-843 '어떻게 해 · 어디서 해' 넓히기
      '매출은 어떻게 적어', '글자 크기는 어떻게 바꿔', '영업 단계는 어떻게 바꿔', '테마는 어떻게 바꿔', '업체 삭제는 어떻게 해', '스레드 글 어떻게 써',
      '글자 크게 해 줘', '방금 거 취소해 줘', '답은 소리로 읽어 줘', '소리 꺼 줘',
      // D-824 고객이 흔히 하는 말 — 사람 찾기 · 요금제 · 보내 달라는 말 · 불편하다는 말 · 인스타 · 내 정보
      '상담원 연결해 줘', '기능 제안하고 싶어', '요금제 뭐 있어', '너 누구야', '고객한테 문자 보내 줘', '인스타 글 하나 써 줘', '이번 주에 뭐 올릴까', '내 정보 바꾸고 싶어', '프로필 소개 글 만들어 줘', '서류 올리기 링크 만들어 줘', '글자가 너무 작아', '글자 기본으로 해 줘',
      '정책자금 열어 줘', '고용지원금 계산기 열어 줘', '세금 계산기 열어 줘', '월급 600인데 세금 20% 안으로', '가지급금 3억이면 손실 얼마야', '청년 2명 뽑으면 얼마 받아', '지원사업 뭐 있어',
      '요금제 얼마야', '결제는 어떻게 해', '문의하고 싶어', '비밀번호 바꾸고 싶어', '내 자료 내려받고 싶어', '로그아웃 해 줘', '무료 기간 언제까지야',
      '사업자등록증은 어디서 떼', '컨설팅 계약서에 꼭 넣어야 하는 조항 알려 줘',
      '내일 오전 10시 한솔테크 미팅 일정에 넣어 줘', '택시비 2만 원 적어 줘', '새 업체 한솔테크 등록해 줘 대표 김민수 010-2345-6789',
    ]
    const sayPage = phone.page
    // D-820 빈 계정의 보기 칩(PC) — 업체가 없는데 '먼저 연락할 업체' 를 권하지 않는다 · '뭐라고 말하면 돼?' 는 누르면 규칙 한 장(AI 0)
    {
      await pc.page.goto(BASE + '/', { waitUntil: 'networkidle' })
      await pc.page.waitForTimeout(800)
      const chips = await pc.page.getByTestId('home-ask-chip').allInnerTexts().catch(() => [])
      const aiBefore = aiCalls.length
      const helpChip = pc.page.getByTestId('home-ask-chip').filter({ hasText: '뭐라고 말하면 돼' }).first()
      if (await helpChip.count()) await helpChip.click().catch(() => {})
      await pc.page.waitForTimeout(1500)
      const after = await mainText(pc.page)
      if (SHOTS) await pc.page.screenshot({ path: `${SHOTS}/day1-1440-chip-help.png` })
      check("빈 계정 보기 칩: '먼저 연락할 업체' 0 · '뭐라고 말하면 돼?' → 누르면 '이렇게 말해 보세요' 한 장(AI 0)", chips.length > 0 && !chips.some((c) => /연락할 업체/.test(c)) && chips.some((c) => /뭐라고 말하면 돼/.test(c)) && /이렇게 말해 보세요/.test(after) && aiCalls.length === aiBefore, [chips.join(' | '), `ai+${aiCalls.length - aiBefore}`, after.slice(0, 120)])
      await pc.page.goto(BASE + '/', { waitUntil: 'networkidle' }).catch(() => {})
    }
    for (const q of DAY1) {
      const r = await sayOnHome(sayPage, q)
      report.says.push({ phase: 'day1', ...r })
      if (SHOTS && process.env.CUSTWALK_SAY_SHOTS) await sayPage.screenshot({ path: `${SHOTS}/say1-${String(report.says.length).padStart(2, '0')}.png` })
      // 창이 열렸으면 닫고 다음 말로
      await sayPage.keyboard.press('Escape').catch(() => {})
      if (r.moved) await sayPage.goto(BASE + '/', { waitUntil: 'networkidle' }).catch(() => {})
    }

    // ============================== 3. 말 — 몇 주 쓴 계정 ==============================
    seedCustomerData()
    await sayPage.goto(BASE + '/', { waitUntil: 'networkidle' })
    await sayPage.waitForTimeout(1200)
    if (SHOTS) await sayPage.screenshot({ path: `${SHOTS}/week3-390-home.png`, fullPage: true })
    const WEEK3 = [
      '오늘 뭐 있어', '오늘 브리핑해 줘', '밀린 일 뭐야', '지금 제일 급한 거 뭐야', '뭐부터 해야 돼',
      '한솔테크 전화번호 뭐야', '주소는?', '다움에너지는?', '한솔테크 대표 이름 뭐야', '한솔테크 서류 뭐 남았어', '한솔테크 받을 돈 얼마야', '한솔테크 다음 약속 언제야', '한솔테크 최근에 뭐 했어', '한솔테크 영업 단계 뭐야', '한솔테크 할 일 뭐 있어',
      '한솔테크 잔금 받았어', '한솔테크 메모해 줘 대표님 다음 주 출장', '한솔테크 직원 20명으로 바꿔 줘', '한솔테크 서류 요청해 줘', '한솔테크 서류 올리기 링크 줘', '한솔테크한테 전화해 줘',
      '한솔테크 뭐부터 제안해', '한솔테크 정책자금 돼', '한솔테크 정책자금 열어 줘', '한솔테크 진단서 뽑아 줘', '한솔테크 말하기 대본 보여 줘', '한솔테크에 맞는 지원사업 뭐 있어', '한솔테크 청년 2명 뽑으면 얼마 받아',
      '선한식품 2차 미팅으로 옮겨 줘', '선한식품 계약했어', '우일산업 삭제해 줘',
      '받을 돈 있는 업체 어디야', '서류 덜 받은 업체 어디야', '영업 현황 알려 줘', '챙길 고객 누구야', '우리 고객 몇 곳이야', '이번 달 매출 얼마야', '이번 주 한 일 정리해 줘', '오늘 보낼 안내 뭐 있어',
      '잔금 청구 전화 끝났어', '블로그 글 내일로 미뤄 줘', '방금 거 취소해 줘',
      '한솔테크 사례로 글 써 줘', '한솔테크 홍보 글 써 줘', '한솔테크 제안서 만들어 줘',
      // D-830 ~ D-834 한글 숫자 · 이어 말하기 · 한 해 돈 · 이어 묻기 · 한 번 누르는 판에 '응'
      '오늘 일정 알려 주고 받을 돈 있는 업체도 알려 줘', '올해 얼마 벌었어', '오늘 일정 알려 줘', '내일은?', '주차비 만 오천 원 썼어', '응', '한솔테크',
      // D-835 존댓말로 말해도 같은 한 장(AI 0)
      '오늘 일정 좀 알려 주시겠어요?', '한솔테크 전화번호가 뭔가요', '이번 달 매출이 얼마인가요', '받을 돈 있는 업체 알려 주세요', '고객 관리 열어 주세요',
    ]
    for (const q of WEEK3) {
      const r = await sayOnHome(sayPage, q)
      report.says.push({ phase: 'week3', ...r })
      await sayPage.keyboard.press('Escape').catch(() => {})
      if (r.moved) await sayPage.goto(BASE + '/', { waitUntil: 'networkidle' }).catch(() => {})
    }
    // ============================== 3′. 찾기(Ctrl K)에서 한 말 — 오늘 대화창이 받아 바로(D-829 · 고객 계정에는 AI 비서가 없다) ==============================
    {
      const p = pc.page
      await p.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
      await p.waitForTimeout(500)
      await p.keyboard.press('Control+k')
      await p.getByTestId('search-input').waitFor({ timeout: 5000 }).catch(() => {})
      await p.getByTestId('search-input').fill('오늘 일정 뭐 있어').catch(() => {})
      await p.waitForTimeout(500)
      const group = (await p.getByTestId('search-group').first().innerText().catch(() => '')).trim()
      const aiBefore = aiCalls.length
      await p.keyboard.press('Enter')
      await p.waitForURL((u) => new URL(u).pathname === '/', { timeout: 6000 }).catch(() => {})
      const card = p.locator('[data-testid="home-ask-run"] [data-testid="cmd-result"]')
      await card.first().waitFor({ timeout: 8000 }).catch(() => {})
      await p.waitForTimeout(700)
      const kind = (await card.last().getAttribute('data-kind').catch(() => '')) ?? ''
      const url = new URL(p.url())
      check("D-829 찾기에서 '오늘 일정 뭐 있어' → 맨 위 '바로 하기' → Enter → 오늘 대화창에 일정 한 장(주소에 말이 남지 않음 · AI 0)", group === '바로 하기' && url.pathname === '/' && !url.searchParams.has('ask') && kind === 'schedule' && aiCalls.length === aiBefore, { group, url: url.pathname + url.search, kind, ai: aiCalls.length - aiBefore })
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/search-to-today-1440.png` })
    }

    // ============================== 4. AI 회사가 꺼졌을 때 — 답이 비지 않는가 ==============================
    aiMode = 'off'
    // D-825 발급처 물음은 이제 규칙이 답한다(AI 가 꺼져도 답이 나온다) — '못 답했어요' 는 AI 만 답할 수 있는 물음으로 본다
    for (const q of ['사업자등록증은 어디서 떼', '컨설팅 계약서에 꼭 넣어야 하는 조항 알려 줘', '한솔테크 미팅 뭐 준비해', '요금제 얼마야', '오늘 뭐부터 하면 좋을까']) {
      const r = await sayOnHome(sayPage, q)
      report.says.push({ phase: 'aioff', ...r })
      await sayPage.keyboard.press('Escape').catch(() => {})
      if (r.moved) await sayPage.goto(BASE + '/', { waitUntil: 'networkidle' }).catch(() => {})
    }
    aiMode = 'on'
    // ============================== 5. 몇 주 쓴 계정 화면 사진(눈으로 볼 것) ==============================
    if (SHOTS) {
      for (const [label, p] of [['390', phone.page], ['1440', pc.page]]) {
        for (const s of ['/', '/ops/clients', '/ops/clients/cw-hansol', '/ops/clients/cw-hansol?tab=smart', '/ops/clients/cw-hansol?tab=docs', '/ops/clients/cw-hansol?tab=work', '/ops/clients/cw-hansol?tab=journal', '/ops/clients/cw-hansol?tab=portal', '/ops/clients/cw-hansol?tab=fees', '/ops/clients/cw-daum', '/support', '/me', '/marketing/threads', '/marketing/basics', '/ops/calendar', '/sales', '/sales/board', '/money', '/ops/decide']) {
          await p.goto(BASE + s, { waitUntil: 'networkidle' }).catch(() => {})
          await p.waitForTimeout(800)
          const of = await overflowX(p)
          const m = await mainText(p)
          report.screens.push({ size: label, path: 'week3 ' + s, landed: new URL(p.url()).pathname + new URL(p.url()).search, chars: m.replace(/\s/g, '').length, overflow: of, closed: false, operator: (m.match(OPERATOR_WORDS) ?? [])[0] ?? '', leaked: leaked(m) })
          await p.screenshot({ path: `${SHOTS}/week3-${label}-${s.replace(/[/?=&]/g, '_') || 'home'}.png`, fullPage: label === '390' })
        }
      }
      const bad3 = report.screens.filter((r) => r.path.startsWith('week3') && (r.overflow > 1 || r.operator || r.leaked.length))
      check('몇 주 쓴 계정 화면: 옆 넘침 · 운영자 말 · 대표 자료 0', bad3.length === 0, bad3.map((r) => `${r.size} ${r.path} +${r.overflow} ${r.operator}`))
    }
    // ============================== 6. 말마다 기대하는 것(D-819) ==============================
    const of = (q, phase) => report.says.find((x) => x.q === q && (!phase || x.phase === phase)) ?? { kind: '', fresh: '', full: '', url: '', ai: -1, toast: '' }
    const planQs = ['요금제 얼마야', '결제는 어떻게 해', '무료 기간 언제까지야']
    check('계정 말: 요금제 · 결제 · 무료 기간 → 이용 기간 한 장(설정 칸과 같은 글 · AI 0 · 금액을 지어내지 않음 · [설정에서 보기] [문의하기])', planQs.every((q) => of(q).kind === 'quick:account-plan' && of(q).ai === 0 && /이용 기간/.test(of(q).fresh) && !/\d[\d,]*\s*원/.test(of(q).fresh) && /설정에서 보기/.test(of(q).fresh) && /문의하기/.test(of(q).fresh)), planQs.map((q) => `${of(q).kind} ai${of(q).ai} ${of(q).fresh.slice(0, 120)}`))
    check("계정 말: '문의하고 싶어' → 문의하기 · '비밀번호 바꾸고 싶어' → 설정(그 칸) · '내 자료 내려받고 싶어' → 설정 › 데이터 · '사용법 알려 줘' → 사용법 안내 — 모두 AI 0", of('문의하고 싶어').url === '/support' && of('비밀번호 바꾸고 싶어').url === '/settings?pw=1' && of('내 자료 내려받고 싶어').url === '/settings?tab=data' && of('사용법 알려 줘').url === '/guide' && ['문의하고 싶어', '비밀번호 바꾸고 싶어', '내 자료 내려받고 싶어', '사용법 알려 줘'].every((q) => of(q).ai === 0), ['문의하고 싶어', '비밀번호 바꾸고 싶어', '내 자료 내려받고 싶어', '사용법 알려 줘'].map((q) => `${of(q).url} ai${of(q).ai}`))
    check("계정 말: '로그아웃 해 줘' → 바로 나가지 않고 [로그아웃 하기] 한 번 · '안녕' → 한 줄 인사(AI 0 · 이번 달 AI 양을 쓰지 않음) · '도와줘' → 말로 시킬 수 있는 것", of('로그아웃 해 줘').kind === 'quick:account-signout' && /로그아웃 하기/.test(of('로그아웃 해 줘').fresh) && of('안녕').kind === 'quick:account-hello' && of('안녕').ai === 0 && of('도와줘').kind === 'run:help' && of('도와줘').ai === 0, [of('로그아웃 해 줘').kind, of('안녕').kind, of('도와줘').kind])
    // D-820 AI 회사가 꺼졌을 때 — 오늘 이야기가 아닌 물음에 '오늘 챙길 것' 을 답인 척 내지 않는다 · 계정 말은 그대로 규칙 한 장
    check("AI 꺼짐: '컨설팅 계약서에 꼭 넣어야 하는 조항 알려 줘' → '이 물음은 지금 답하지 못했어요'(오늘 챙길 것을 답인 척 0) · '오늘 뭐부터 하면 좋을까' → 오늘 정리 · '요금제 얼마야' → 이용 기간 한 장", /이 물음은 지금 답하지 못했어요/.test(of('컨설팅 계약서에 꼭 넣어야 하는 조항 알려 줘', 'aioff').fresh) && !/이 물음은 지금 답하지 못했어요/.test(of('오늘 뭐부터 하면 좋을까', 'aioff').fresh) && /오늘 챙길 것|오늘은 급한 일이 없어요/.test(of('오늘 뭐부터 하면 좋을까', 'aioff').fresh) && of('요금제 얼마야', 'aioff').kind === 'quick:account-plan', ['컨설팅 계약서에 꼭 넣어야 하는 조항 알려 줘', '오늘 뭐부터 하면 좋을까', '요금제 얼마야'].map((q) => `${of(q, 'aioff').kind} ${of(q, 'aioff').fresh.slice(0, 140)}`))
    // D-830 ~ D-834 LLM 처럼 — 이어 묻기 · 이어 말하기 · 한 해 돈 · 말한 숫자 · '응' (모두 AI 0)
    {
      const k = (q) => of(q, 'week3').kind
      const f = (q) => of(q, 'week3').fresh
      const a = (q) => of(q, 'week3').ai
      check(
        "D-833 이어 묻기: '한솔테크 전화번호 뭐야' 다음 '주소는?' → 한솔테크 주소 한 줄 · '다움에너지는?' → 다움에너지 주소 · '오늘 일정 알려 줘' 다음 '내일은?' → 내일 일정(AI 0)",
        /화성시/.test(f('주소는?')) && a('주소는?') === 0 && /천안시/.test(f('다움에너지는?')) && a('다움에너지는?') === 0 && k('내일은?') === 'run:schedule' && /내일/.test(f('내일은?')) && a('내일은?') === 0,
        ['주소는?', '다움에너지는?', '내일은?'].map((q) => `${q} → ${k(q)} ai=${a(q)} ${f(q).slice(0, 90)}`),
      )
      check(
        "D-831 이어 말하기: '오늘 일정 알려 주고 받을 돈 있는 업체도 알려 줘' → 한 장씩 둘(AI 0) · D-832 '올해 얼마 벌었어' → 한 해 돈 한 장(AI 0)",
        /^run:/.test(k('오늘 일정 알려 주고 받을 돈 있는 업체도 알려 줘')) && a('오늘 일정 알려 주고 받을 돈 있는 업체도 알려 줘') === 0 && k('올해 얼마 벌었어') === 'run:money' && /올해/.test(f('올해 얼마 벌었어')) && a('올해 얼마 벌었어') === 0,
        ['오늘 일정 알려 주고 받을 돈 있는 업체도 알려 줘', '올해 얼마 벌었어'].map((q) => `${q} → ${k(q)} ai=${a(q)} ${f(q).slice(0, 90)}`),
      )
      check(
        "D-830 · D-834 말한 숫자 · 대답: '주차비 만 오천 원 썼어' → [쓴 돈으로 적기] 판(15,000원) · '응' → 적힘(AI 0) · D-828 '한솔테크' 만 적어도 그 업체 한눈에",
        /15,000/.test(f('주차비 만 오천 원 썼어')) && a('주차비 만 오천 원 썼어') === 0 && a('응') === 0 && /적었|15,000/.test(f('응') + of('응', 'week3').toast) && /^run:/.test(k('한솔테크')) && /010-2345-6789/.test(of('한솔테크', 'week3').full) && a('한솔테크') === 0,
        ['주차비 만 오천 원 썼어', '응', '한솔테크'].map((q) => `${q} → ${k(q)} ai=${a(q)} ${f(q).slice(0, 90)} · ${of(q, 'week3').toast.slice(0, 60)}`),
      )
    }
    {
      const w = (q) => of(q, 'week3')
      check(
        "D-835 존댓말: '오늘 일정 좀 알려 주시겠어요? · 한솔테크 전화번호가 뭔가요 · 이번 달 매출이 얼마인가요 · 받을 돈 있는 업체 알려 주세요' → 반말과 같은 한 장(AI 0) · '고객 관리 열어 주세요' → 고객 관리",
        w('오늘 일정 좀 알려 주시겠어요?').kind === 'run:schedule' && /010-2345-6789/.test(w('한솔테크 전화번호가 뭔가요').full) && w('이번 달 매출이 얼마인가요').kind === 'run:money' && /^run:/.test(w('받을 돈 있는 업체 알려 주세요').kind) && ['오늘 일정 좀 알려 주시겠어요?', '한솔테크 전화번호가 뭔가요', '이번 달 매출이 얼마인가요', '받을 돈 있는 업체 알려 주세요', '고객 관리 열어 주세요'].every((q) => w(q).ai === 0) && w('고객 관리 열어 주세요').url.startsWith('/ops/clients'),
        ['오늘 일정 좀 알려 주시겠어요?', '한솔테크 전화번호가 뭔가요', '이번 달 매출이 얼마인가요', '받을 돈 있는 업체 알려 주세요', '고객 관리 열어 주세요'].map((q) => `${q} → ${w(q).kind} ${w(q).url} ai=${w(q).ai} ${w(q).fresh.slice(0, 60)}`),
      )
    }
    // D-825 서류 발급처 — AI 가 켜져 있든 꺼져 있든 같은 규칙 한 장(AI 0)
    check("D-825 '사업자등록증은 어디서 떼' → 발급처 한 장(홈택스 · AI 0) · AI 가 꺼져도 같은 답", of('사업자등록증은 어디서 떼').kind === 'run:doc-where' && /홈택스/.test(of('사업자등록증은 어디서 떼').fresh) && of('사업자등록증은 어디서 떼').ai === 0 && of('사업자등록증은 어디서 떼', 'aioff').kind === 'run:doc-where' && /홈택스/.test(of('사업자등록증은 어디서 떼', 'aioff').fresh), [of('사업자등록증은 어디서 떼'), of('사업자등록증은 어디서 떼', 'aioff')].map((x) => `${x.kind} ai${x.ai} ${x.fresh.slice(0, 100)}`))
    check("콘텐츠 말(내 분야를 안 알려 준 계정): '콘텐츠 3개 뽑아 줘' → 초안 + '누구에게나 같은 주제예요' 한 줄 · [내 분야 알려 주기]", of('콘텐츠 3개 뽑아 줘').kind === 'run:content' && /누구에게나 같은 주제/.test(of('콘텐츠 3개 뽑아 줘').fresh + of('콘텐츠 3개 뽑아 줘').full) && /내 분야 알려 주기/.test(of('콘텐츠 3개 뽑아 줘').fresh + of('콘텐츠 3개 뽑아 줘').full), [of('콘텐츠 3개 뽑아 줘').kind, (of('콘텐츠 3개 뽑아 줘').full ?? of('콘텐츠 3개 뽑아 줘').fresh).slice(-300)])
    // D-822 하는 법을 묻는 말 — 이 프로그램을 모르는 AI 로 넘기지 않고 기능 안내 글 그대로 한 장(AI 0)
    const howQs = [['업체 등록은 어떻게 해', /새 업체 등록/], ['서류는 어떻게 받아', /링크로 받기/], ['상담 신청은 어떻게 받아', /상담 신청 링크/], ['휴대폰에서도 돼?', /홈 화면/]]
    check("하는 법: '업체 등록은 어떻게 해 · 서류는 어떻게 받아 · 상담 신청은 어떻게 받아 · 휴대폰에서도 돼?' → 그 기능 안내 한 장(AI 0 · [○○ 열기] · [사용법 안내에서 보기])", howQs.every(([q, re]) => of(q).kind === 'run:guide' && of(q).ai === 0 && re.test(of(q).fresh) && /사용법 안내에서 보기/.test(of(q).fresh)), howQs.map(([q]) => `${q} → ${of(q).kind} ai${of(q).ai} ${of(q).fresh.slice(0, 90)}`))
    // D-843 넓힌 갈래 — 있는 안내 글 그대로 한 장(AI 0) · 지우는 법은 지우는 곳 안내 · 짓는 법('스레드 글 어떻게 써')은 예전대로 대화(AI)로
    {
      const how2 = [['매출은 어떻게 적어', /매출/], ['글자 크기는 어떻게 바꿔', /글자 크기/], ['영업 단계는 어떻게 바꿔', /영업 보드/], ['테마는 어떻게 바꿔', /설정/]]
      check(
        "D-843 하는 법 넓히기: '매출은 어떻게 적어 · 글자 크기는 어떻게 바꿔 · 영업 단계는 어떻게 바꿔 · 테마는 어떻게 바꿔' → 그 안내 한 장(AI 0) · '업체 삭제는 어떻게 해' → 지우는 곳 안내(지우지 않음) · '스레드 글 어떻게 써' 는 안내 한 장이 아님(대화로)",
        how2.every(([q, re]) => of(q).kind === 'run:guide' && of(q).ai === 0 && re.test(of(q).fresh)) && of('업체 삭제는 어떻게 해').kind === 'quick:refuse' && of('업체 삭제는 어떻게 해').ai === 0 && of('스레드 글 어떻게 써').kind !== 'run:guide',
        [...how2.map(([q]) => q), '업체 삭제는 어떻게 해', '스레드 글 어떻게 써'].map((q) => `${q} → ${of(q).kind} ai${of(q).ai} ${of(q).fresh.slice(0, 70)}`),
      )
    }
    // D-824 고객이 흔히 하는 말 — AI 로만 넘어가던 것을 규칙 한 장 · 그 화면으로(AI 0)
    {
      const k = (q) => of(q).kind
      const noAi = ['상담원 연결해 줘', '기능 제안하고 싶어', '요금제 뭐 있어', '너 누구야', '고객한테 문자 보내 줘', '인스타 글 하나 써 줘', '이번 주에 뭐 올릴까', '내 정보 바꾸고 싶어', '프로필 소개 글 만들어 줘', '서류 올리기 링크 만들어 줘', '글자가 너무 작아']
      check(
        "D-824 흔히 하는 말: '상담원 연결해 줘 · 기능 제안하고 싶어' → 문의하기 · '요금제 뭐 있어' → 이용 기간 한 장 · '너 누구야' → 자기소개 한 줄 · '고객한테 문자 보내 줘' → 보내지 않고 안내 한 장 · '내 정보 바꾸고 싶어' → 내 정보",
        of('상담원 연결해 줘').url === '/support' && of('기능 제안하고 싶어').url === '/support' && k('요금제 뭐 있어') === 'quick:account-plan' && k('너 누구야') === 'quick:account-hello' && /도우미/.test(of('너 누구야').fresh) && k('고객한테 문자 보내 줘') === 'quick:refuse' && /직접 보내지 않아요/.test(of('고객한테 문자 보내 줘').fresh) && of('내 정보 바꾸고 싶어').url === '/me',
        ['상담원 연결해 줘', '요금제 뭐 있어', '너 누구야', '고객한테 문자 보내 줘', '내 정보 바꾸고 싶어'].map((q) => `${q} → ${k(q)} ${of(q).url} ${of(q).fresh.slice(0, 60)}`),
      )
      check(
        "D-824 흔히 하는 말: '인스타 글 하나 써 줘 · 이번 주에 뭐 올릴까' → 규칙 초안 · '프로필 소개 글 만들어 줘 · 서류 올리기 링크 만들어 줘' → 그 기능 안내 한 장 · '글자가 너무 작아' → 한 단계 크게 · 모두 AI 0",
        k('인스타 글 하나 써 줘') === 'run:content' && k('이번 주에 뭐 올릴까') === 'run:content' && k('프로필 소개 글 만들어 줘') === 'run:guide' && k('서류 올리기 링크 만들어 줘') === 'run:guide' && /크게/.test(of('글자가 너무 작아').fresh + of('글자가 너무 작아').toast) && noAi.every((q) => of(q).ai === 0),
        [...['인스타 글 하나 써 줘', '이번 주에 뭐 올릴까', '프로필 소개 글 만들어 줘', '서류 올리기 링크 만들어 줘', '글자가 너무 작아'].map((q) => `${q} → ${k(q)} ${(of(q).fresh + of(q).toast).slice(0, 50)}`), ...noAi.filter((q) => of(q).ai !== 0).map((q) => `AI ${of(q).ai}: ${q}`)],
      )
    }
    check("D-822 '고객 한꺼번에 등록하고 싶어' → 엑셀 목록 붙여넣기 창(?bulk=1) · '가격 얼마야' → 이용 기간 한 장 · '다른 사람도 같이 쓸 수 있어' → 아직 열려 있지 않아요 · '○○ 서류 뭐 남았어' → 서류 한 장(AI 0)", of('고객 한꺼번에 등록하고 싶어').url === '/ops/clients?bulk=1' && of('가격 얼마야').kind === 'quick:account-plan' && of('다른 사람도 같이 쓸 수 있어').kind === 'quick:account-closed' && of('한솔테크 서류 뭐 남았어').kind === 'run:client-info' && of('한솔테크 서류 뭐 남았어').ai === 0, ['고객 한꺼번에 등록하고 싶어', '가격 얼마야', '다른 사람도 같이 쓸 수 있어', '한솔테크 서류 뭐 남았어'].map((q) => `${q} → ${of(q).kind} ${of(q).url} ai${of(q).ai}`))
    const closedQs = ['정책자금 열어 줘', '고용지원금 계산기 열어 줘', '세금 계산기 열어 줘', '한솔테크 정책자금 열어 줘', '한솔테크 진단서 뽑아 줘', '한솔테크 말하기 대본 보여 줘']
    check("닫힌 화면: '정책자금 열어 줘 · 세금 계산기 열어 줘 · ○○ 진단서 뽑아 줘 …' → '아직 열려 있지 않아요' 한 장 + [문의하기](AI 로 넘겨 엉뚱한 답을 받지 않는다 · AI 0)", closedQs.every((q) => of(q).kind === 'quick:account-closed' && of(q).ai === 0 && /아직 열려 있지 않아요/.test(of(q).fresh) && /문의하기/.test(of(q).fresh)), closedQs.map((q) => `${q} → ${of(q).kind} ai${of(q).ai}`))
    check("D-1012 '○○ 제안서 만들어 줘' → 그 업체의 제안서 한 장 창(닫힌 상품 · 제안 화면이 아님 · AI 0)", /한솔테크\(주\) 제안서/.test(of('한솔테크 제안서 만들어 줘').dialog ?? '') && of('한솔테크 제안서 만들어 줘').ai === 0 && !/아직 열려 있지 않아요/.test(of('한솔테크 제안서 만들어 줘').fresh), of('한솔테크 제안서 만들어 줘'))
    const toAssistant = report.says.filter((x) => /AI 비서/.test(x.fresh))
    check("고객 답 어디에도 'AI 비서' 가 없다(고객 계정에는 닫힌 화면 — 못 가는 곳으로 가는 단추 · 안내를 내밀지 않는다)", toAssistant.length === 0, toAssistant.map((x) => `${x.q} → ${x.fresh.match(/.{0,20}AI 비서.{0,20}/)?.[0]}`))
    check("조사: '스레드 글을 뽑았어요'('글를' 아님) · '한솔테크(주)는 지금 부탁할 서류가 없어요'('(주)은' 아님)", /스레드 글을 뽑았어요/.test(of('스레드 글 써 줘').fresh) && !/\(주\)은 /.test(of('한솔테크 서류 요청해 줘').fresh), [of('스레드 글 써 줘').fresh.slice(0, 80), of('한솔테크 서류 요청해 줘').fresh.slice(0, 80)])

    // ============================== 7. 설정 — 비밀번호 바꾸기(D-819) ==============================
    {
      const p = sayPage
      await p.goto(BASE + '/settings?pw=1', { waitUntil: 'networkidle' })
      await p.waitForTimeout(600)
      const ed = p.getByTestId('password-editor')
      const openAttr = await ed.getAttribute('data-open').catch(() => '')
      await p.getByTestId('password-new').fill('abc')
      await p.getByTestId('password-again').fill('abc')
      await p.getByTestId('password-save').click()
      const err1 = await p.getByTestId('password-error').innerText().catch(() => '')
      await p.getByTestId('password-new').fill('new-pass-12')
      await p.getByTestId('password-again').fill('new-pass-13')
      await p.getByTestId('password-save').click()
      const err2 = await p.getByTestId('password-error').innerText().catch(() => '')
      await p.getByTestId('password-again').fill('new-pass-12')
      await p.getByTestId('password-save').click()
      await p.waitForTimeout(900)
      const toast = await p.evaluate(() => [...document.querySelectorAll('[data-testid="toast-stack"] [role="status"]')].map((n) => n.innerText).join(' | '))
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/settings-password-390.png` })
      check("설정 › 내 정보 '비밀번호' — '비밀번호 바꾸고 싶어' 로 오면 그 칸이 펼쳐진 채 · 6자 미만 · 두 칸이 다르면 까닭을 말함 · 맞으면 '비밀번호를 바꿨어요' · 옆 넘침 0", openAttr === '1' && /6자 이상/.test(err1) && /서로 달라요/.test(err2) && /비밀번호를 바꿨어요/.test(toast) && (await overflowX(p)) <= 1 && pwPuts.length === 1, { openAttr, err1, err2, toast, puts: pwPuts.length })
    }
    const silent = report.says.filter((s) => !s.changed && !s.moved && !s.toast)
    check('말: 아무 일도 안 일어난 말 0(판 · 답 · 화면 · 알림 가운데 하나는 돌아온다)', silent.length === 0, silent.map((s) => s.q))
    // 닫힌 화면 한 장은 그 화면 이름을 그대로 말한다(고객이 부른 이름) · 물음 글(내 말풍선)은 답이 아니다
    const proLeak = report.says.filter((s) => s.kind !== 'quick:account-closed' && PRO_WORDS.test(s.fresh.split(s.q).join('')))
    check('말: 고객 답에 모듈 판정 · 예상 금액 0', proLeak.length === 0, proLeak.map((s) => `${s.q} → ${s.fresh.slice(0, 80)}`))
    const opLeak = report.says.filter((s) => OPERATOR_WORDS.test(s.fresh + s.toast))
    check('말: 고객 답에 운영자 말 · 영어 원문 0', opLeak.length === 0, opLeak.map((s) => `${s.q} → ${(s.fresh + s.toast).match(OPERATOR_WORDS)?.[0]}`))
    const secretLeak = report.says.filter((s) => leaked(s.fresh + s.toast).length > 0)
    check('말: 고객 답에 대표 자료 0', secretLeak.length === 0, secretLeak.map((s) => s.q))
    // D-821 외부 구독 고객의 대화창 지시문 — 닫힌 화면(진단서 · 모듈)을 권하지 않게 '[이 계정]' 한 줄이 붙는다
    const chatCalls = aiCalls.filter((c) => /오늘 대화창/.test(c.sys))
    check("AI 에 보낸 지시문: 고객 계정 대화창 물음마다 '[이 계정]' 한 줄(닫힌 화면 · 모듈 판정을 권하지 않음)", chatCalls.length > 0 && chatCalls.every((c) => c.sys.includes('[이 계정]')), [`대화창 물음 ${chatCalls.length}번`, `한 줄 있음 ${chatCalls.filter((c) => c.sys.includes('[이 계정]')).length}번`])
    check('말: AI 에 보낸 글에 대표 자료 0 · 고객 전화 0', !aiCalls.some((c) => leaked(c.sys + c.user).length > 0 || /010-\d{4}-\d{4}/.test(c.user)), aiCalls.filter((c) => leaked(c.sys + c.user).length > 0 || /010-\d{4}-\d{4}/.test(c.user)).map((c) => c.user.slice(0, 120)))
  }
  check('화면 오류(JS) 0', errors.length === 0, errors.slice(0, 5))

  if (SHOTS) {
    writeFileSync(`${SHOTS}/custwalk.json`, JSON.stringify({ ...report, errors, aiCalls: aiCalls.map((c) => ({ sys: c.sys.slice(0, 1500), user: c.user.slice(0, 3000) })) }, null, 1))
    const md = ['# 구독 고객으로 한 바퀴', '', '## 말 → 돌아온 것', '', '| # | 때 | 말 | 종류 | 돌아온 글 | 알림 | AI |', '|---|---|---|---|---|---|---|']
    report.says.forEach((s, i) => md.push(`| ${i + 1} | ${s.phase} | ${s.q} | ${s.kind || (s.changed ? '답' : '—')}${s.moved ? ' ' + s.url : ''} | ${s.fresh.replace(/\|/g, '/').slice(0, 260)} | ${s.toast.replace(/\|/g, '/').slice(0, 80)} | ${s.ai || ''} |`))
    md.push('', '## 화면', '', '| 크기 | 주소 | 닿은 곳 | 글자 | 넘침 | 닫힘 | 운영자 말 |', '|---|---|---|---|---|---|---|')
    report.screens.forEach((r) => md.push(`| ${r.size} | ${r.path} | ${r.landed === r.path ? '' : r.landed} | ${r.chars} | ${r.overflow > 1 ? r.overflow : ''} | ${r.closed ? '닫힘' : ''} | ${r.operator} |`))
    writeFileSync(`${SHOTS}/custwalk.md`, md.join('\n'))
  }
} catch (e) {
  if (e?.message !== 'OFFER_ONLY') check('도는 중 멈춤 없음', false, String(e?.stack ?? e).slice(0, 600))
} finally {
  await browser.close().catch(() => {})
  stop()
}
console.log(`\ncustwalk: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
