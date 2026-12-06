/**
 * qa:billing — 구독 결제(D-749) 통합 시험 — 진짜 DB(0040) · 진짜 PostgREST · 진짜 서버 함수(api/billing.js) · 브라우저.
 *   밖에서 흉내 내는 것: 토스페이먼츠 API(결제 키 발급 · 결제 · 조회)와 토스 카드 등록 창(스크립트 — 누르면 성공/실패 주소로 보냄) · 로그인.
 *
 *   BE1  준비 — 0040 · 고객 계정(customer_provision.sql) 무료 3일 남음 · 서버 비밀값 해시(billing_secret_set.sql 그대로)
 *   BE2  결제 꺼짐 → 고객 설정에 '요금제 · 결제' 칸 없음
 *   BE3  대표 설정 › 작업공간 → 칸 · 서버 준비 있음 · [결제 받기 켜기] → 한 번 더 묻기 → 켜짐(DB)
 *   BE4  내부 팀장 → 고객 칸 · 대표 칸 둘 다 없음
 *   BE5  고객 → '무료 기간 · M월 D일까지(3일 남음)' · [카드 등록하고 결제하기] · '시험 결제'
 *   BE6  누름 → 토스 창(공개 키 · 손님 번호 · CARD · 돌아올 주소) → /billing/done → '결제됐어요' · 무료 끝 + 1달 · 주소에서 인증 값 지움
 *   BE7  DB — 결제 1줄 39000 · 요금제 basic · 이용 기간 = 무료 끝 + 1달 · 카드 이름 · 토스 결제 1번
 *   BE8  같은 화면 새로 고침 · 뒤로 가기 → 두 번 결제 0
 *   BE9  설정 — '기본 요금제 · 월 39,000원 · 다음 결제 …' · 결제 내역 1건 · 영수증
 *   BE10 해지 예약 → 묻기 → '해지 예약됨'(DB) → [해지 취소하고 계속 쓰기] → active
 *   BE11 기간 끝 + 카드사 거절 → [지금 결제하기] → 한국어 글 · 원문 0 · DB 실패 1줄 · 기간 안 늘어남
 *   BE12 대표 '읽기만 켜기' → 바로 읽기만이 될 고객 수 → 켜짐 → 고객 오늘 화면 '읽기만' 한 줄 · REST 쓰기 막힘 · 읽기 됨
 *   BE13 결제 성공 → 한 줄 사라짐 · REST 쓰기 다시 됨
 *   BE14 토스 창 그만둠 → /billing/fail → '그만두셨어요' · [다시 해 보기]
 *   BE15 대표 [지금 정기 결제 돌리기] → 차례 1 · 결제 1 · renew 1줄 · 기간 늘어남
 *   BE16 390 휴대폰 — 고객 칸 넘침 0 · 단추 40px 이상
 *   BE17 브라우저로 간 응답에 토스 비밀 키 · 서버 비밀값 · 결제 키 0 · JS 오류 0
 *   D-750 무료 기간 설문(0041)
 *   BE2b 결제 꺼짐 · 무료 기간 고객 → 설정에 '설문 5개에 답하면 무료 7일 더' 따로 한 줄(결제 칸이 없어도)
 *   BE5b 결제 켜짐 → 그 한 줄이 요금제 · 결제 칸 안으로(따로 한 줄은 없음)
 *   BE18 기간이 끝나 읽기만이 된 무료 기간 고객(390) → 오늘 맨 위 한 줄 [설문 답하고 7일 더 쓰기] → 설문 1/5
 *   BE19 한 화면 한 질문 — 고르면 다음 · [← 이전] · 5/5 자유 글 · 넘침 0 · 단추 40px
 *   BE20 보내면 '무료 기간이 M월 D일까지로 늘었어요' · DB 이용 기간 = 지금 + 7일 · 답 정리(줄바꿈 → 한 칸)
 *   BE21 [오늘 화면으로] → 읽기만 한 줄 사라짐 · REST 쓰기 다시 됨 · 설정 설문 줄 0 · 설문 주소 다시 열면 '이미 답하셨어요'
 *   BE22 대표 설정 › 요금제 · 결제(구독 고객) › 무료 기간 설문 — 답 1개 · 이메일 · 고른 것 · 바라는 점 · 업체 자료 0
 *
 *   node e2e/billing.mjs [사진 폴더]   (pg_ctlcluster 16 main start 먼저 · root)
 */
import { chromium } from 'playwright'
import { spawn, execSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import billing from '../api/billing.js'

const DB = process.env.AXBILL_DB ?? 'axbill'
const SHOTS = process.argv[2] ?? ''
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const REF = 'qabill'
const OS_PORT = 4572
const OS = `http://localhost:${OS_PORT}`
const OS_OUT = 'dist-qa-bill'
const PGRST_PORT = 4571
const SECRET = 'e2e-local-jwt-secret-at-least-32-characters-long'
let pass = 0
let fail = 0
function check(name, ok, detail) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : ' — ' + (typeof detail === 'object' ? JSON.stringify(detail) : String(detail)).slice(0, 600)}`)
}

const OWNER = { id: '0e000000-0000-4000-8000-0000000000a1', email: 'owner@e2e.kr', password: 'owner-pass' }
const PILOT = { id: '0e000000-0000-4000-8000-0000000000b1', email: 'pilot@e2e.kr', password: 'pilot-pass' }
const CUSTOMER = { id: '0e000000-0000-4000-8000-0000000000d1', email: 'customer@e2e.kr', password: 'customer-pass' }
const TRIAL = { id: '0e000000-0000-4000-8000-0000000000e1', email: 'trial@e2e.kr', password: 'trial-pass' }
const USERS = [OWNER, PILOT, CUSTOMER, TRIAL]

// ---------- DB ----------
execSync('bash scripts/db-local/e2e-pilot-db.sh', { stdio: 'ignore', env: { ...process.env, AXE2E_DB: DB } })
const sql = (q) => execSync(`su postgres -c "psql -At -q -v ON_ERROR_STOP=1 -d ${DB}"`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim()
sql(`insert into auth.users (id, email, raw_user_meta_data) values ('${CUSTOMER.id}', '${CUSTOMER.email}', '{"display_name":"김시범"}') on conflict do nothing;
insert into public.profiles (id, email, display_name) values ('${CUSTOMER.id}', '${CUSTOMER.email}', '김시범') on conflict (id) do nothing;`)
sql(readFileSync('supabase/manual/customer_provision.sql', 'utf8').replace('여기에_고객_이메일@example.com', CUSTOMER.email).replace("'고객 작업공간'", "'시범 고객'"))
// 무료 기간(시험) 3일 남음 — 0028/0029 로 열린 것과 같은 모양
sql(`update public.ai_entitlements set plan = 'trial', active_until = now() + interval '3 days' where user_id = '${CUSTOMER.id}';`)
const CWS = sql(`select id from public.workspaces where owner_id = '${CUSTOMER.id}'`)
// D-750 설문 시험용 두 번째 무료 기간 고객 — 기간이 이미 끝남(읽기만을 켜면 잠김)
sql(`insert into auth.users (id, email, raw_user_meta_data) values ('${TRIAL.id}', '${TRIAL.email}', '{"display_name":"이설문"}') on conflict do nothing;
insert into public.profiles (id, email, display_name) values ('${TRIAL.id}', '${TRIAL.email}', '이설문') on conflict (id) do nothing;`)
sql(readFileSync('supabase/manual/customer_provision.sql', 'utf8').replace('여기에_고객_이메일@example.com', TRIAL.email).replace("'고객 작업공간'", "'설문 고객'"))
sql(`update public.ai_entitlements set plan = 'trial', active_until = now() - interval '1 day' where user_id = '${TRIAL.id}';`)
const TWS = sql(`select id from public.workspaces where owner_id = '${TRIAL.id}'`)
const SERVER_SECRET = 'qa-billing-server-secret-0123456789-abcdef'
const hash = execSync(`printf '%s' '${SERVER_SECRET}' | sha256sum | cut -c1-64`).toString().trim()
sql(readFileSync('supabase/manual/billing_secret_set.sql', 'utf8').replaceAll('여기에_64자리_해시', hash))
check(
  'BE1 준비 — 0040 · 결제 꺼짐 · 무료 7일 기본 · 고객(customer) 무료 3일 남음 · 서버 비밀값 해시만',
  sql(`select concat_ws(' ', enabled, enforce, price_krw, secret_hash = sha256(convert_to('${SERVER_SECRET}', 'UTF8'))) from public.billing_config`) === 'f f 39000 t' &&
    sql(`select audience from public.os_access where user_id = '${CUSTOMER.id}'`) === 'customer' &&
    sql(`select (active_until between now() + interval '2 days 23 hours' and now() + interval '3 days 1 minute')::text from public.ai_entitlements where user_id = '${CUSTOMER.id}'`) === 'true' &&
    CWS.length === 36,
)

// ---------- PostgREST ----------
let PGRST = process.env.POSTGREST_BIN ?? '.cache/postgrest/postgrest'
if (!existsSync(PGRST)) {
  mkdirSync('.cache/postgrest', { recursive: true })
  execSync('curl -sSL -o .cache/postgrest/p.tar.xz https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz && tar xf .cache/postgrest/p.tar.xz -C .cache/postgrest')
  PGRST = '.cache/postgrest/postgrest'
}
const pgrst = spawn(PGRST, [], {
  stdio: 'ignore',
  detached: true,
  env: { ...process.env, PGRST_DB_URI: `postgres://authenticator:e2e-local@127.0.0.1:5432/${DB}`, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: SECRET, PGRST_SERVER_PORT: String(PGRST_PORT), PGRST_DB_POOL: '5' },
})
const killGroup = (p) => {
  try {
    process.kill(-p.pid)
  } catch {
    /* 이미 꺼짐 */
  }
}
for (let i = 0; i < 80; i += 1) {
  try {
    if ((await fetch(`http://127.0.0.1:${PGRST_PORT}/`)).status < 500) break
  } catch {
    /* 아직 */
  }
  await new Promise((r) => setTimeout(r, 250))
}
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const sign = (p) => {
  const h = b64({ alg: 'HS256', typ: 'JWT' })
  const body = b64(p)
  return `${h}.${body}.${createHmac('sha256', SECRET).update(`${h}.${body}`).digest('base64url')}`
}
const jwt = (u) => sign({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp: 4102444800 })
const ANON = sign({ role: 'anon', exp: 4102444800 })
const BASE = 'https://bill.supabase.local'

// ---------- 토스 흉내 ----------
const TOSS_SECRET = 'test_sk_qa_billing_000000000000'
const TOSS_CLIENT = 'test_ck_qa_billing_000000000000'
let tossLog = []
let chargeMode = 'ok' // ok · reject
const serverFetch = async (url, init = {}) => {
  if (url.startsWith(BASE)) return fetch(url.replace(`${BASE}/rest/v1`, `http://127.0.0.1:${PGRST_PORT}`), init)
  if (url.startsWith('https://api.tosspayments.com')) {
    const p = url.slice('https://api.tosspayments.com'.length)
    const body = init.body ? JSON.parse(init.body) : null
    tossLog.push({ p, body, auth: init.headers?.Authorization ?? '' })
    const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } })
    if (p === '/v1/billing/authorizations/issue') return json({ billingKey: `bk_qa_${tossLog.length}`, customerKey: body.customerKey, card: { number: '53101234****001*', cardType: '신용', issuerCode: '11' } })
    if (p.startsWith('/v1/billing/')) {
      if (chargeMode === 'reject') return json({ code: 'REJECT_CARD_COMPANY', message: '카드사 거절 원문 메시지' }, 400)
      return json({ status: 'DONE', paymentKey: `pay_qa_${tossLog.length}`, approvedAt: new Date().toISOString(), totalAmount: body.amount, receipt: { url: `https://dashboard.tosspayments.com/receipt/qa-${tossLog.length}` } })
    }
    if (p.startsWith('/v1/payments/orders/')) return json({ code: 'NOT_FOUND_PAYMENT', message: 'x' }, 404)
    return json({ code: 'NOT_FOUND' }, 404)
  }
  throw new Error('모르는 주소 ' + url)
}
const ENV = { SUPABASE_URL: BASE, SUPABASE_ANON_KEY: ANON, TOSS_SECRET_KEY: TOSS_SECRET, TOSS_CLIENT_KEY: TOSS_CLIENT, BILLING_SERVER_SECRET: SERVER_SECRET, CRON_SECRET: 'qa-cron-secret-0123456789' }
function mkRes() {
  const r = { code: 0, body: null, headers: {} }
  r.status = (c) => ((r.code = c), r)
  r.json = (b) => ((r.body = b), r)
  r.setHeader = (k, v) => (r.headers[k.toLowerCase()] = v)
  return r
}
const toBrowser = []

// ---------- 화면 ----------
execSync(`npx vite build --outDir ${OS_OUT} --emptyOutDir`, { stdio: 'ignore', env: { ...process.env, VITE_SUPABASE_URL: `https://${REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'qa-anon', VITE_DATA_MODE: 'supabase' } })
const osServer = spawn('npx', ['vite', 'preview', '--outDir', OS_OUT, '--port', String(OS_PORT), '--strictPort'], { stdio: 'ignore', detached: true })
for (let i = 0; i < 80; i += 1) {
  try {
    if ((await fetch(OS)).ok) break
  } catch {
    /* 아직 */
  }
  await new Promise((r) => setTimeout(r, 250))
}
const userObj = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' })
const sessionOf = (u) => ({ access_token: jwt(u), token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: `refresh-${u.id}`, user: userObj(u) })
const whoOf = (auth) => USERS.find((u) => jwt(u) === (auth ?? '').replace(/^Bearer /, '')) ?? null
const jr = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const supaRoute = async (r) => {
  const req = r.request()
  const url = new URL(req.url())
  const p = decodeURIComponent(url.pathname)
  const headers = req.headers()
  if (p === '/auth/v1/token') {
    const body = JSON.parse(req.postData() ?? '{}')
    const u = url.searchParams.get('grant_type') === 'refresh_token' ? USERS.find((x) => `refresh-${x.id}` === body.refresh_token) : USERS.find((x) => x.email === body.email && x.password === body.password)
    return u ? r.fulfill(jr(sessionOf(u))) : r.fulfill(jr({ error: 'invalid_grant' }, 400))
  }
  if (p === '/auth/v1/user') {
    const u = whoOf(headers['authorization'])
    return u ? r.fulfill(jr(userObj(u))) : r.fulfill(jr({ msg: 'no' }, 401))
  }
  if (p === '/auth/v1/logout') return r.fulfill({ status: 204, body: '' })
  if (p.startsWith('/storage/v1/')) return r.fulfill(jr([]))
  if (p.startsWith('/rest/v1/')) {
    const fwd = { ...headers }
    delete fwd['host']
    if (!whoOf(fwd['authorization'])) delete fwd['authorization']
    // 화면을 옮기는 사이 끊긴 요청은 조용히 버린다(받은 응답이 이미 치워져도 시험 전체가 멈추지 않게)
    try {
      const res = await r.fetch({ url: `http://127.0.0.1:${PGRST_PORT}${p.slice('/rest/v1'.length)}${url.search}`, headers: fwd })
      const text = await res.text()
      toBrowser.push(text)
      return await r.fulfill({ status: res.status(), headers: { ...res.headers(), 'access-control-allow-origin': '*' }, body: text })
    } catch {
      return r.abort().catch(() => {})
    }
  }
  return r.fulfill(jr([]))
}
const billRoute = async (r) => {
  const req = r.request()
  const u = new URL(req.url())
  const res = mkRes()
  await billing({ method: req.method(), url: u.pathname + u.search, headers: req.headers(), body: req.postData() ?? undefined }, res, { env: ENV, fetch: serverFetch, now: () => Date.now() })
  toBrowser.push(JSON.stringify(res.body))
  return r.fulfill(jr(res.body, res.code))
}
// 토스 카드 등록 창 흉내 — 받은 값을 적어 두고, 성공(또는 그만둠) 주소로 보낸다
let sdkCalls = []
let sdkMode = 'ok'
const sdkScript = () => `window.TossPayments = function (clientKey) {
  return { payment: function (o) { return { requestBillingAuth: function (opts) {
    window.__tossSeen = { clientKey: clientKey, customerKey: o.customerKey, method: opts.method, successUrl: opts.successUrl, failUrl: opts.failUrl, email: opts.customerEmail || '' };
    fetch('/__toss_seen', { method: 'POST', body: JSON.stringify(window.__tossSeen) }).catch(function () {});
    var mode = ${JSON.stringify(sdkMode)};
    setTimeout(function () {
      location.href = mode === 'cancel' ? opts.failUrl + '?code=PAY_PROCESS_CANCELED&message=x' : opts.successUrl + '?customerKey=' + encodeURIComponent(o.customerKey) + '&authKey=auth_qa_' + Date.now();
    }, 50);
    return new Promise(function () {});
  } } } };
};`
const launch = () => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } })
const browser = await launch()
const errors = []
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false })
}
async function login(u, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  await ctx.route(`https://${REF}.supabase.co/**`, supaRoute)
  await ctx.route(`${OS}/api/billing**`, billRoute)
  await ctx.route('https://js.tosspayments.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: sdkScript() }))
  await ctx.route(`${OS}/__toss_seen`, async (r) => {
    sdkCalls.push(JSON.parse(r.request().postData() ?? '{}'))
    return r.fulfill({ status: 204, body: '' })
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${u.email}: ${String(e)}`))
  await page.goto(`${OS}/login`, { waitUntil: 'networkidle' })
  await page.getByLabel('이메일').fill(u.email)
  await page.getByLabel('비밀번호').fill(u.password)
  await page.getByRole('button', { name: /^로그인/ }).click()
  await page.waitForURL((x) => !x.pathname.startsWith('/login'), { timeout: 15000 }).catch(() => {})
  await page.waitForLoadState('networkidle')
  return { ctx, page }
}
// 로그인 직후 앱이 늦게 오늘 화면(/)으로 옮기는 일이 있다(휴대폰에서 드물게 — BE16 이 두 번 겪음) — 도착한 주소가 다르면 한 번 더
async function gotoStable(page, url) {
  const want = new URL(url).pathname
  for (let i = 0; i < 3; i += 1) {
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    if (new URL(page.url()).pathname === want) return
  }
}
const restAs = async (u, method, path, body) => {
  const r = await fetch(`http://127.0.0.1:${PGRST_PORT}${path}`, { method, headers: { authorization: `Bearer ${jwt(u)}`, 'content-type': 'application/json', Prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, text: await r.text() }
}
const kday = (iso) => {
  const d = new Date(Date.parse(iso) + 9 * 3600_000)
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`
}

try {
  // BE2 결제 꺼짐 → 고객 설정에 칸 없음
  {
    const { ctx, page } = await login(CUSTOMER)
    await page.goto(`${OS}/settings`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    check('BE2 결제 꺼짐 → 고객 설정에 요금제 · 결제 칸 없음(설정 화면은 그대로)', (await page.getByTestId('billing').count()) === 0 && (await page.getByTestId('settings-pilot').count()) === 1)
    await page.getByTestId('survey-offer-box').waitFor({ timeout: 8000 }).catch(() => {})
    const box2 = await page.getByTestId('survey-offer-box').count()
    const t2 = box2 ? await page.getByTestId('survey-offer').innerText() : ''
    check('BE2b 결제 꺼짐이어도 무료 기간 고객 설정에 "설문 5개에 답하면 무료 7일 더 →" 따로 한 줄', box2 === 1 && t2 === '설문 5개에 답하면 무료 7일 더 →', { box2, t2 })
    await shot(page, 'be2b-survey-line')
    await ctx.close()
  }

  // BE3 대표 — 켜기
  {
    const { ctx, page } = await login(OWNER)
    await page.goto(`${OS}/settings?tab=workspace&focus=billing-admin`, { waitUntil: 'networkidle' })
    const panel = page.getByTestId('billing-admin')
    await panel.waitFor({ timeout: 10000 })
    const server = await page.getByTestId('billing-admin-server').innerText()
    check('BE3a 대표 칸 — 꺼짐 · 서버 준비 토스 키 있음 · 해시 있음 · 시험 키', (await page.getByTestId('billing-admin-summary').innerText()).includes('결제 받기 꺼짐') && /토스 키 있음/.test(server) && /해시\(DB\) 있음/.test(server) && (await panel.innerText()).includes('시험 키'), server)
    await page.getByTestId('billing-admin-enforce').locator('summary').click()
    const needs = await page.getByTestId('billing-admin-enforce-needs').count()
    const offDisabled = await page.getByTestId('billing-admin-enforce-toggle').isDisabled()
    check('BE3c 결제 받기 꺼짐 → 읽기만 켜기 단추 꺼짐 · "결제 받기를 먼저" 한 줄(결제할 길 없이 잠그지 않음)', needs === 1 && offDisabled, { needs, offDisabled })
    await shot(page, 'be3-owner-off')
    await page.getByTestId('billing-admin-enforce').locator('summary').click()
    await page.getByTestId('billing-admin-toggle').click()
    const dlg = page.getByRole('dialog')
    await dlg.waitFor()
    const dt = await dlg.innerText()
    await dlg.getByRole('button', { name: '켜기' }).click()
    await page.waitForFunction(() => document.querySelector('[data-testid="billing-admin"]')?.getAttribute('data-enabled') === '1', null, { timeout: 8000 }).catch(() => {})
    check('BE3b [결제 받기 켜기] → 한 번 더 묻기(월 39,000원 · 시험 키) → DB 켜짐', dt.includes('39,000원') && dt.includes('시험 키') && sql('select enabled from public.billing_config') === 't', dt.slice(0, 200))
    await ctx.close()
  }

  // BE4 내부 팀장 — 둘 다 없음
  {
    const { ctx, page } = await login(PILOT)
    await page.goto(`${OS}/settings`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    check('BE4 내부 팀장 → 고객 칸 · 대표 칸 둘 다 없음', (await page.getByTestId('billing').count()) === 0 && (await page.getByTestId('billing-admin').count()) === 0)
    await ctx.close()
  }

  // BE5 ~ BE10 고객
  const trialEnd = sql(`select active_until from public.ai_entitlements where user_id = '${CUSTOMER.id}'`)
  {
    const { ctx, page } = await login(CUSTOMER)
    await page.goto(`${OS}/settings?focus=billing`, { waitUntil: 'networkidle' })
    const panel = page.getByTestId('billing')
    await panel.waitFor({ timeout: 10000 })
    const title = await page.getByTestId('billing-title').innerText()
    check('BE5 고객 → 무료 기간 · M월 D일까지(3일 남음) · [카드 등록하고 결제하기] · 시험 결제', title === `무료 기간 · ${kday(trialEnd)}까지(3일 남음)` && (await page.getByTestId('billing-start').isEnabled()) && (await page.getByTestId('billing-test-mode').count()) === 1, title)
    await shot(page, 'be5-customer-trial')
    const inPanel = await page.getByTestId('billing').getByTestId('survey-offer').count()
    check('BE5b 결제 켜짐 → 설문 줄은 요금제 · 결제 칸 안(따로 한 줄은 없음)', inPanel === 1 && (await page.getByTestId('survey-offer-box').count()) === 0, { inPanel })
    await page.getByTestId('billing-start').click()
    await page.waitForURL(/\/billing\/done/, { timeout: 15000 })
    await page.getByTestId('billing-return').waitFor()
    await page.waitForFunction(() => document.querySelector('[data-testid="billing-return"]')?.getAttribute('data-state') !== 'working', null, { timeout: 15000 })
    const seen = sdkCalls.at(-1) ?? {}
    const ckey = sql(`select customer_key from public.billing_customers where user_id = '${CUSTOMER.id}'`)
    const newEnd = sql(`select active_until from public.ai_entitlements where user_id = '${CUSTOMER.id}'`)
    const rt = await page.getByTestId('billing-return-title').innerText()
    const rd = await page.getByTestId('billing-return-detail').innerText()
    check('BE6a 토스 창 — 서버가 준 공개 키 · 그 사람 손님 번호(64자) · CARD · 돌아올 주소 /billing/done · /billing/fail', seen.clientKey === TOSS_CLIENT && seen.customerKey === ckey && ckey.length === 64 && seen.method === 'CARD' && seen.successUrl === `${OS}/billing/done` && seen.failUrl === `${OS}/billing/fail` && seen.email === CUSTOMER.email, seen)
    check('BE6b 돌아오면 → 결제됐어요 · 무료 끝 + 1달 날짜 · 카드 이름 · 주소에서 인증 값 지움', rt === '결제됐어요' && rd.includes(`${kday(newEnd)}까지`) && rd.includes('신용 53101234****001*') && !page.url().includes('authKey'), { rt, rd, url: page.url() })
    await shot(page, 'be6-done')
    const pays = sql(`select string_agg(kind || ':' || status || ':' || amount, ',') from public.billing_payments where user_id = '${CUSTOMER.id}'`)
    const endOk = sql(`select (active_until = (('${trialEnd}'::timestamptz at time zone 'Asia/Seoul') + interval '1 month') at time zone 'Asia/Seoul')::text from public.ai_entitlements where user_id = '${CUSTOMER.id}'`)
    check('BE7 DB — 결제 1줄(first · done · 39000) · basic · 기간 = 무료 끝 + 1달 · active · 카드 이름 · 토스 발급 1 · 결제 1 · Basic 인증', pays === 'first:done:39000' && endOk === 'true' && sql(`select plan from public.ai_entitlements where user_id = '${CUSTOMER.id}'`) === 'basic' && sql(`select status || '|' || card_label from public.billing_customers where user_id = '${CUSTOMER.id}'`) === 'active|신용 53101234****001*' && tossLog.filter((t) => t.p.includes('/issue')).length === 1 && tossLog.filter((t) => /^\/v1\/billing\/bk_/.test(t.p)).length === 1 && tossLog[0].auth === 'Basic ' + Buffer.from(TOSS_SECRET + ':').toString('base64'), { pays, endOk, toss: tossLog.map((t) => t.p) })
    // BE8 새로 고침 · 뒤로 가기
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForFunction(() => /^check-/.test(document.querySelector('[data-testid="billing-return"]')?.getAttribute('data-state') ?? ''), null, { timeout: 10000 }).catch(() => {})
    const st8 = await page.getByTestId('billing-return').getAttribute('data-state')
    const t8 = await page.getByTestId('billing-return-title').innerText()
    const red8 = await page.getByTestId('billing-return-title').evaluate((el) => el.className.includes('danger'))
    await shot(page, 'be8-reload')
    await page.goBack({ waitUntil: 'networkidle' }).catch(() => {})
    await page.waitForTimeout(800)
    check('BE8 새로 고침 → 빨간 "등록 안 됨" 대신 서버 상태로 "결제됐어요" · 뒤로 가기 → 결제 그대로 1줄 · 토스 결제 1번', st8 === 'check-done' && t8 === '결제됐어요' && !red8 && sql(`select count(*) from public.billing_payments where user_id = '${CUSTOMER.id}'`) === '1' && tossLog.filter((t) => /^\/v1\/billing\/bk_/.test(t.p)).length === 1, { st8, t8, red8 })
    // BE9 설정
    await page.goto(`${OS}/settings?focus=billing`, { waitUntil: 'networkidle' })
    await panel.waitFor()
    await page.waitForFunction(() => document.querySelector('[data-testid="billing"]')?.getAttribute('data-key') === 'paid', null, { timeout: 8000 }).catch(() => {})
    await page.getByTestId('billing-history').locator('summary').click()
    const t9 = await page.getByTestId('billing-title').innerText()
    const d9 = await page.getByTestId('billing-detail').innerText()
    const rows9 = await page.getByTestId('billing-payment').allInnerTexts()
    check('BE9 설정 — 기본 요금제 · 월 39,000원 · 다음 결제 날 · 카드 · 결제 내역 1건 · 영수증', t9 === '기본 요금제 · 월 39,000원' && d9.startsWith(`다음 결제 ${kday(newEnd)}`) && rows9.length === 1 && rows9[0].includes('39,000원') && rows9[0].includes('영수증'), { t9, d9, rows9 })
    await shot(page, 'be9-paid')
    // BE10 해지 예약 → 취소
    await page.getByTestId('billing-cancel').click()
    const dlg = page.getByRole('dialog')
    await dlg.waitFor()
    await dlg.getByRole('button', { name: '해지 예약' }).click()
    await page.waitForFunction(() => document.querySelector('[data-testid="billing"]')?.getAttribute('data-key') === 'canceled', null, { timeout: 8000 }).catch(() => {})
    const c10 = sql(`select status || '|' || cancel_at_period_end from public.billing_customers where user_id = '${CUSTOMER.id}'`)
    const t10 = await page.getByTestId('billing-title').innerText()
    await page.getByTestId('billing-resume').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="billing"]')?.getAttribute('data-key') === 'paid', null, { timeout: 8000 }).catch(() => {})
    check('BE10 해지 예약 → 해지 예약됨(DB canceled) → [해지 취소하고 계속 쓰기] → active', c10 === 'canceled|true' && t10 === '해지 예약됨' && sql(`select status || '|' || cancel_at_period_end from public.billing_customers where user_id = '${CUSTOMER.id}'`) === 'active|false', { c10, t10 })

    // BE11 기간 끝 + 거절
    sql(`update public.ai_entitlements set active_until = now() - interval '1 day' where user_id = '${CUSTOMER.id}';`)
    chargeMode = 'reject'
    await page.goto(`${OS}/settings?focus=billing`, { waitUntil: 'networkidle' })
    await page.getByTestId('billing-pay').waitFor({ timeout: 8000 })
    await page.getByTestId('billing-pay').click()
    await page.getByTestId('billing-note').waitFor({ timeout: 10000 })
    const note = await page.getByTestId('billing-note').innerText()
    check('BE11 기간 끝 → [지금 결제하기] → 카드사 거절 → 한국어 글 · 원문 0 · DB 실패 1줄 · 기간 그대로(끝남)', note.startsWith('카드사에서 결제를 받지 않았어요') && !note.includes('원문') && sql(`select count(*) from public.billing_payments where user_id = '${CUSTOMER.id}' and status = 'failed'`) === '1' && sql(`select (active_until < now())::text from public.ai_entitlements where user_id = '${CUSTOMER.id}'`) === 'true', note)
    await shot(page, 'be11-declined')
    // BE11b 결과를 모르는 결제가 남아 있으면 — '확인하고 있어요' · 결제 단추를 또 내밀지 않음
    sql(`insert into public.billing_payments (user_id, order_id, kind, amount, status, period_start, period_end) values ('${CUSTOMER.id}', 'axqa-pending-be11b', 'first', 39000, 'pending', now(), now() + interval '1 month');`)
    await page.goto(`${OS}/settings?focus=billing`, { waitUntil: 'networkidle' })
    await page.waitForFunction(() => document.querySelector('[data-testid="billing"]')?.getAttribute('data-key') === 'checking', null, { timeout: 8000 }).catch(() => {})
    const k11 = await page.getByTestId('billing').getAttribute('data-key')
    const t11 = await page.getByTestId('billing-title').innerText()
    const pay11 = (await page.getByTestId('billing-pay').count()) + (await page.getByTestId('billing-start').count())
    check('BE11b 확인 중인 결제 → "결제를 확인하고 있어요" · 결제 단추 0(두 번 결제 걱정 없게)', k11 === 'checking' && t11 === '결제를 확인하고 있어요' && pay11 === 0, { k11, t11, pay11 })
    await shot(page, 'be11b-checking')
    sql(`update public.billing_payments set status = 'failed', fail_code = 'NOT_FOUND_AFTER_WAIT' where order_id = 'axqa-pending-be11b';`)
    await ctx.close()
  }

  // BE12 대표 — 읽기만 켜기(잠기기 전 고객 업체 하나 — 고치기 · 지우기 시험용)
  sql(`insert into public.operations_clients (id, workspace_id, company_name, payload) values ('cust-bill-0', '${CWS}', '잠기기 전 업체', '{}') on conflict (id) do nothing;`)
  {
    const { ctx, page } = await login(OWNER)
    await page.goto(`${OS}/settings?tab=workspace&focus=billing-admin`, { waitUntil: 'networkidle' })
    await page.getByTestId('billing-admin').waitFor()
    await page.getByTestId('billing-admin-enforce').locator('summary').click()
    await page.getByTestId('billing-admin-enforce-toggle').click()
    const dlg = page.getByRole('dialog')
    await dlg.waitFor()
    const dt = await dlg.innerText()
    await dlg.getByRole('button', { name: '읽기만 켜기' }).click()
    await page.waitForFunction(() => document.querySelector('[data-testid="billing-admin"]')?.getAttribute('data-enforce') === '1', null, { timeout: 8000 }).catch(() => {})
    await page.getByTestId('billing-admin-customers').locator('summary').click()
    const line = (await page.getByTestId('billing-admin-customer').allInnerTexts()).join(' / ')
    check('BE12a 대표 — 바로 읽기만이 될 고객 2명 안내(기간 끝난 CUSTOMER · 설문 시험 TRIAL) → 켜짐(DB) · 고객 목록 한 줄(이메일 · 상태 · 받은 돈) · 업체 자료 0', dt.includes('2명') && sql('select enforce from public.billing_config') === 't' && line.includes(CUSTOMER.email) && line.includes('받은 돈 39,000원') && !line.includes('업체'), { dt: dt.slice(0, 120), line })
    await shot(page, 'be12-owner-enforce')
    await ctx.close()
  }
  {
    const { ctx, page } = await login(CUSTOMER)
    await page.goto(`${OS}/`, { waitUntil: 'networkidle' })
    await page.getByTestId('billing-lock-line').waitFor({ timeout: 10000 }).catch(() => {})
    const lineN = await page.getByTestId('billing-lock-line').count()
    const w = await restAs(CUSTOMER, 'POST', '/operations_clients', { id: 'cust-bill-1', workspace_id: CWS, company_name: '읽기만 시험', payload: {} })
    const r = await restAs(CUSTOMER, 'GET', `/operations_clients?workspace_id=eq.${CWS}&select=id`)
    check('BE12b 고객 오늘 화면 — 읽기만 한 줄 · REST 넣기 막힘(billing_locked) · 읽기는 됨', lineN === 1 && w.status >= 400 && /billing_locked/.test(w.text) && r.status === 200, { lineN, w: w.status, r: r.status, t: w.text.slice(0, 120) })
    // 고치기 · 지우기도 '조용히 0줄' 이 아니라 분명한 오류(화면이 '저장됐어요' · '누가 먼저 고쳤어요' 로 잘못 알리지 않게)
    const u = await restAs(CUSTOMER, 'PATCH', '/operations_clients?id=eq.cust-bill-0', { company_name: '읽기만인데 고침' })
    const del = await restAs(CUSTOMER, 'DELETE', '/operations_clients?id=eq.cust-bill-0')
    check('BE12c REST 고치기 · 지우기 → 403 billing_locked(조용히 0줄 아님) · 업체 그대로', u.status === 403 && /billing_locked/.test(u.text) && del.status === 403 && sql(`select company_name from public.operations_clients where id = 'cust-bill-0'`) === '잠기기 전 업체', { u: u.status, d: del.status, ut: u.text.slice(0, 120) })
    await shot(page, 'be12-customer-locked')
    // BE13 결제(성공) → 풀림
    chargeMode = 'ok'
    await page.getByTestId('billing-lock-pay').click()
    await page.getByTestId('billing-pay').waitFor({ timeout: 8000 })
    await page.getByTestId('billing-pay').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="billing"]')?.getAttribute('data-key') === 'paid', null, { timeout: 15000 }).catch(() => {})
    await page.goto(`${OS}/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    const w2 = await restAs(CUSTOMER, 'POST', '/operations_clients', { id: 'cust-bill-2', workspace_id: CWS, company_name: '결제 뒤 시험', payload: {} })
    check('BE13 결제 성공 → 읽기만 한 줄 사라짐 · REST 쓰기 다시 됨 · 기간 = 지금부터 1달', (await page.getByTestId('billing-lock-line').count()) === 0 && w2.status === 201 && sql(`select (active_until between now() + interval '27 days' and now() + interval '32 days')::text from public.ai_entitlements where user_id = '${CUSTOMER.id}'`) === 'true', { w2: w2.status })
    // BE14 그만둠
    sdkMode = 'cancel'
    await page.goto(`${OS}/settings?focus=billing`, { waitUntil: 'networkidle' })
    await page.getByTestId('billing-card').click()
    await page.waitForURL(/\/billing\/fail/, { timeout: 15000 })
    await page.getByTestId('billing-return').waitFor()
    const ft = await page.getByTestId('billing-return-detail').innerText()
    check('BE14 토스 창 그만둠 → /billing/fail · 그만두셨어요 · [다시 해 보기] · 결제 그대로', ft.includes('그만두셨어요') && (await page.getByTestId('billing-return-next').innerText()) === '다시 해 보기' && sql(`select count(*) from public.billing_payments where user_id = '${CUSTOMER.id}' and status = 'done'`) === '2', ft)
    sdkMode = 'ok'
    await ctx.close()
  }

  // BE15 대표 — 지금 정기 결제 돌리기
  sql(`update public.ai_entitlements set active_until = now() + interval '30 minutes' where user_id = '${CUSTOMER.id}';`)
  {
    const { ctx, page } = await login(OWNER)
    await page.goto(`${OS}/settings?tab=workspace&focus=billing-admin`, { waitUntil: 'networkidle' })
    await page.getByTestId('billing-admin').waitFor()
    await page.getByTestId('billing-admin-customers').locator('summary').click()
    await page.getByTestId('billing-admin-renew').click()
    await page.getByTestId('billing-admin-renew-result').waitFor({ timeout: 15000 })
    const rr = await page.getByTestId('billing-admin-renew-result').innerText()
    check('BE15 [지금 정기 결제 돌리기] → 차례 1 · 결제 1 · renew 1줄 · 기간 = 예전 끝 + 1달', rr.startsWith('차례 1명 · 결제 1') && sql(`select count(*) from public.billing_payments where user_id = '${CUSTOMER.id}' and kind = 'renew' and status = 'done'`) === '1' && sql(`select (active_until > now() + interval '27 days')::text from public.ai_entitlements where user_id = '${CUSTOMER.id}'`) === 'true', rr)
    await ctx.close()
  }

  // BE16 390
  {
    const { ctx, page } = await login(CUSTOMER, { width: 390, height: 844 })
    await gotoStable(page, `${OS}/settings?focus=billing`)
    await page.getByTestId('billing').waitFor({ timeout: 15000 }).catch(async (e) => {
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/be16-missing.png` })
      console.log('BE16 칸 없음 — 주소', page.url(), '글', (await page.locator('main').innerText().catch(() => '')).slice(0, 300).replace(/\n/g, ' / '))
      throw e
    })
    const m = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="billing"]')
      const over = document.documentElement.scrollWidth - window.innerWidth
      const btns = [...root.querySelectorAll('button')].filter((b) => b.offsetParent && !b.closest('details:not([open])')).map((b) => Math.round(b.getBoundingClientRect().height))
      const wide = [...root.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length
      return { over, btns, wide }
    })
    check('BE16 390 — 옆 넘침 0 · 칸 밖으로 나간 글자 0 · 큰 단추 40px 이상', m.over <= 0 && m.wide === 0 && m.btns.length > 0 && Math.max(...m.btns) >= 40, m)
    await shot(page, 'be16-phone')
    await ctx.close()
  }

  // BE18 ~ BE21 D-750 무료 기간 설문 — 기간이 끝나 읽기만이 된 무료 기간 고객(휴대폰 390)
  {
    const { ctx, page } = await login(TRIAL, { width: 390, height: 844 })
    await gotoStable(page, `${OS}/`)
    await page.getByTestId('billing-lock-survey').waitFor({ timeout: 10000 }).catch(() => {})
    const lockT = await page.getByTestId('billing-lock-line').innerText().catch(() => '')
    const before = await restAs(TRIAL, 'POST', '/operations_clients', { id: 'trial-bill-1', workspace_id: TWS, company_name: '설문 전', payload: {} })
    check('BE18 읽기만이 된 무료 기간 고객 — 오늘 맨 위 한 줄에 [설문 답하고 7일 더 쓰기] · REST 쓰기 막힘', /설문 답하고 7일 더 쓰기/.test(lockT) && before.status === 403, { lockT, s: before.status })
    await shot(page, 'be18-lock-survey')
    await page.getByTestId('billing-lock-survey').click()
    await page.waitForURL(/\/billing\/survey/, { timeout: 10000 })
    await page.waitForFunction(() => document.querySelector('[data-testid="survey"]')?.getAttribute('data-view') === 'ask', null, { timeout: 10000 }).catch(() => {})
    const p1 = await page.getByTestId('survey-progress').innerText()
    const q1 = await page.getByTestId('survey-question').innerText()
    const m = await page.evaluate(() => {
      const over = document.documentElement.scrollWidth - window.innerWidth
      const hs = [...document.querySelectorAll('[data-testid="survey-choice"]')].map((b) => Math.round(b.getBoundingClientRect().height))
      return { over, hs }
    })
    check('BE19 설문 1/5 "어떤 일을 하세요?" · 고르는 단추 6개 모두 40px 이상 · 옆 넘침 0', p1 === '1 / 5' && q1 === '어떤 일을 하세요?' && m.hs.length === 6 && Math.min(...m.hs) >= 40 && m.over <= 0, { p1, q1, m })
    await shot(page, 'be19-survey-q1')
    await page.locator('[data-testid="survey-choice"][data-value="consulting"]').click()
    await page.locator('[data-testid="survey-choice"][data-value="20to50"]').click()
    await page.getByTestId('survey-back').click()
    const pBack = await page.getByTestId('survey-progress').innerText()
    await page.locator('[data-testid="survey-choice"][data-value="5to20"]').click()
    await page.locator('[data-testid="survey-choice"][data-value="assistant"]').click()
    const q4 = await page.getByTestId('survey-question').innerText()
    await page.locator('[data-testid="survey-choice"][data-value="pricey"]').click()
    const p5 = await page.getByTestId('survey-progress').innerText()
    await page.getByTestId('survey-wish').fill('카톡 알림도 있으면\n좋겠어요')
    const over5 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    const sendH = await page.getByTestId('survey-send').evaluate((b) => Math.round(b.getBoundingClientRect().height))
    check('BE19b [← 이전] 으로 2/5 다시 · 4/5 "월 39,000원이면 어떠세요?" · 5/5 자유 글 · 넘침 0 · 보내기 단추 40px 이상', pBack === '2 / 5' && q4 === '월 39,000원이면 어떠세요?' && p5 === '5 / 5' && over5 <= 0 && sendH >= 40, { pBack, q4, p5, over5, sendH })
    await shot(page, 'be19b-survey-q5')
    await page.getByTestId('survey-send').click()
    await page.getByTestId('survey-done').waitFor({ timeout: 10000 }).catch(() => {})
    const doneT = await page.getByTestId('survey-done').innerText().catch(() => '')
    const until = sql(`select active_until from public.ai_entitlements where user_id = '${TRIAL.id}'`)
    const ok20 = sql(`select concat_ws('|', (abs(extract(epoch from (e.active_until - (now() + interval '7 days')))) < 120)::text, s.answers->>'work', s.answers->>'clients', s.answers->>'wish', s.days) from public.ai_entitlements e join public.trial_surveys s on s.user_id = e.user_id where e.user_id = '${TRIAL.id}'`)
    check('BE20 보내면 "무료 기간이 M월 D일까지로 늘었어요" · DB 기간 = 지금 + 7일 · 답(이전으로 고친 값) · 줄바꿈 → 한 칸', doneT === `무료 기간이 ${kday(until)}까지로 늘었어요` && ok20 === 'true|consulting|5to20|카톡 알림도 있으면 좋겠어요|7', { doneT, ok20 })
    await shot(page, 'be20-survey-done')
    await page.getByTestId('survey-home').click()
    await page.waitForURL((x) => x.pathname === '/', { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(800)
    const lockAfter = await page.getByTestId('billing-lock-line').count()
    const after = await restAs(TRIAL, 'POST', '/operations_clients', { id: 'trial-bill-2', workspace_id: TWS, company_name: '설문 뒤', payload: {} })
    await page.goto(`${OS}/settings?focus=billing`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    const offerAfter = (await page.getByTestId('survey-offer').count()) + (await page.getByTestId('survey-offer-box').count())
    await page.goto(`${OS}/billing/survey`, { waitUntil: 'networkidle' })
    await page.getByTestId('survey-closed').waitFor({ timeout: 8000 }).catch(() => {})
    const closedT = await page.getByTestId('survey-closed').innerText().catch(() => '')
    check('BE21 오늘 화면 — 읽기만 한 줄 사라짐 · REST 쓰기 다시 됨 · 설정 설문 줄 0 · 다시 열면 "이미 설문에 답하셨어요"', lockAfter === 0 && after.status === 201 && offerAfter === 0 && closedT.startsWith('이미 설문에 답하셨어요'), { lockAfter, s: after.status, offerAfter, closedT })
    await ctx.close()
  }
  // BE22 대표 — 설문 판
  {
    const { ctx, page } = await login(OWNER)
    await page.goto(`${OS}/settings?tab=workspace&focus=billing-admin`, { waitUntil: 'networkidle' })
    await page.getByTestId('survey-admin').waitFor({ timeout: 10000 })
    await page.getByTestId('survey-admin').locator('summary').click()
    const sum22 = await page.getByTestId('survey-admin').locator('summary').innerText()
    const items = await page.getByTestId('survey-admin-item').allInnerTexts()
    check('BE22 대표 설문 판 — "답하면 7일 더 · 답 1개" · 이메일 · 고른 것 한 줄 · 바라는 점 · 업체 · 작업공간 이름 0',
      /답하면 7일 더 · 답 1개/.test(sum22) && items.length === 1 && items[0].includes(TRIAL.email) && items[0].includes('경영 컨설팅 · 5~20곳 · AI 비서 · 조금 비싸요') && items[0].includes('카톡 알림도 있으면 좋겠어요') && !items[0].includes('설문 고객'), { sum22, items })
    await shot(page, 'be22-owner-survey')
    await ctx.close()
  }

  // BE17 새는 것 0 · JS 오류 0
  const all = toBrowser.join('\n')
  check('BE17 브라우저로 간 응답에 토스 비밀 키 · 서버 비밀값 · 결제 키(bk_) 0 · JS 오류 0', !all.includes(TOSS_SECRET) && !all.includes(SERVER_SECRET) && !/bk_qa_/.test(all) && errors.length === 0, errors.slice(0, 3))
} catch (e) {
  check('시험이 끝까지 돌았나', false, String(e?.stack ?? e).slice(0, 800))
} finally {
  await browser.close().catch(() => {})
  killGroup(osServer)
  killGroup(pgrst)
}
console.log(`\n통과 ${pass} · 실패 ${fail}`)
process.exit(fail ? 1 : 0)
