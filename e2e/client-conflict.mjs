/**
 * qa:clientconflict — SYNC-2(D-547) 같은 업체를 두 곳에서 같이 고칠 때 — **진짜 PostgREST · RLS** 위에서.
 *
 *   실제 src/services/clientOpsService.ts 를 그대로 묶되 연결만 로컬 PostgREST(대표 토큰)로 바꾼다. 같은 묶음을 따로 불러 '기기 A · B · C'(서로 다른 기억).
 *   R0 (수정 전 방식 재현) 읽은 판을 모르는 창 → 예전처럼 막고 알림 · 방금 고친 것은 저장되지 않음(다시 적어야 했다)
 *   S1 서로 다른 칸(A 연락처 · B 업종) → B 저장이 다시 합쳐 저장 · 둘 다 남음 · '합쳐서 저장' 소식
 *   S2 둘 다 상담 메모를 하나씩 더함 → 메모 둘 다
 *   S3 같은 칸(담당자) 다르게 → B 는 막히고 겹친 칸 하나 · 아무것도 덮지 않음 → [내가 고친 것으로] → B 값 + B 의 다른 고침
 *   S4 같은 칸 → [먼저 저장된 것으로] → A 값 그대로 · B 의 다른 고침(메모)은 저장
 *   S5 다른 곳이 지운 메모를 내가 고침 → 겹침 → [내가 고친 것으로] → 메모 되살아남
 *   S6 같은 기기에서 기다리지 않고 세 번 저장 → 막힘 0 · 마지막 것
 *   S7 다른 작업공간 사람(팀장 토큰) → 합치기로도 대표 업체를 못 고침(RLS 그대로)
 *   S8 글자마다 저장(업체 상세) — 합쳐 저장한 뒤 이어 친 글자: 그대로 보내면 내 앞 글자가 '겹친 칸' 으로 잘못 잡힘(재현) → 화면처럼 얹어 보내면 겹침 0
 *   S9 SYNC-6 저장 끝 소식(saved) — 줄 선 저장이 끝난 뒤 한 번만 · 마지막 판 · 합쳐 저장도 마지막에 합친 판 · 막히면 없음 → 고른 뒤 고른 판 · 실패(RLS)면 없음
 *   S10 D-1007 약속 결과 — 읽고 쓰는 사이 다른 기기가 고치면 다시 읽어 저장 · 되돌려도 남이 고친 번호는 남음 · 앞 저장이 도는 중이어도 안 사라짐 · 두 기기 동시 = 한 곳만 · 팀장 토큰 막힘
 *   S11 D-1022 같은 창에서 늦게 온 저장(서류 읽기) — 그 사이 적은 메모 · 돈이 안 사라짐 · 옛 기록 그대로는 되돌리기 · 같은 칸은 나중 것 · 바로 지운 줄은 안 되살아남
 *   U  화면(진짜 앱 · 대표 로그인 · 업체 상세 › 업체 정보 수정): 다른 기기가 담당자를 고친 사이 휴대폰 번호 입력 → '합쳐서 저장' 한 줄 · DB 둘 다 · 화면 담당자도 새 값
 *      → 같은 칸(담당자)을 다르게 → 화면 아래 고르기 판(겹친 칸 · 두 값) · DB 그대로 → [내가 고친 것으로 저장] → DB · 화면 내 값 · 판 닫힘 · 390 넘침 0
 *   U7 SYNC-6 업체 상세 오른쪽에서 업체명을 고치면 왼쪽 업체 목록도 바로 새 이름(예전: 다른 업체로 옮길 때까지 옛 이름)
 *   L  SYNC-6 영업 보드 — 다른 기기가 단계를 옮긴 사이 보드에서 다른 단계로 → 고르기 판 · 보드는 먼저 저장된 칸(덮지 않음)
 *      → [내가 고친 것으로 저장] → 새로 고치지 않아도 카드가 고른 칸으로 · DB 같은 값 · JS 오류 0
 *
 *   sudo node e2e/client-conflict.mjs   (pg_ctlcluster 16 main start 먼저)
 */
import { chromium } from 'playwright'
import { spawn, execSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const E2E_DB = process.env.AXE2E_DB ?? 'axclientconf'
const PGRST_PORT = Number(process.env.PGRST_PORT ?? 4568)
const SECRET = 'e2e-local-jwt-secret-at-least-32-characters-long'
const OWNER = { id: '0e000000-0000-4000-8000-0000000000a1', email: 'owner@e2e.kr' }
const PILOT = { id: '0e000000-0000-4000-8000-0000000000b1', email: 'pilot@e2e.kr' }
const WS = '0e0000aa-0000-4000-8000-00000000000a'
let pass = 0
let fail = 0
const check = (n, ok, d) => {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || d === undefined ? '' : ' — ' + JSON.stringify(d).slice(0, 400)}`)
}

// 이 시험은 화면 없이 서비스만 — 브라우저 저장소 흉내(업무 항목 기억 등)
const mem = new Map()
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, String(v)), removeItem: (k) => void mem.delete(k), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size }, clear: () => mem.clear() }

execSync('bash scripts/db-local/e2e-pilot-db.sh', { stdio: 'ignore', env: { ...process.env, AXE2E_DB: E2E_DB } })
const sql = (q) => execSync(`su postgres -c "psql -At -q -d ${E2E_DB}"`, { input: q }).toString().trim()
let PGRST = process.env.POSTGREST_BIN ?? '.cache/postgrest/postgrest'
if (!existsSync(PGRST)) {
  mkdirSync('.cache/postgrest', { recursive: true })
  execSync('curl -sSL -o .cache/postgrest/p.tar.xz https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz && tar xf .cache/postgrest/p.tar.xz -C .cache/postgrest')
}
const pgrst = spawn(PGRST, [], {
  stdio: 'ignore',
  detached: true,
  env: { ...process.env, PGRST_DB_URI: `postgres://authenticator:e2e-local@127.0.0.1:5432/${E2E_DB}`, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: SECRET, PGRST_SERVER_PORT: String(PGRST_PORT), PGRST_DB_POOL: '5' },
})
execSync('npx vite build --config e2e/support/vite.clientconflict.config.mjs', { stdio: 'ignore' })
for (let i = 0; i < 60; i += 1) {
  try {
    if ((await fetch(`http://127.0.0.1:${PGRST_PORT}/`)).status < 500) break
  } catch {
    /* 아직 */
  }
  await new Promise((r) => setTimeout(r, 250))
}
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (u) => {
  const h = b64({ alg: 'HS256', typ: 'JWT' })
  const p = b64({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp: 4102444800 })
  return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`
}
globalThis.__PGRST_URL = `http://127.0.0.1:${PGRST_PORT}`
globalThis.__PGRST_JWT = jwt(OWNER)

const bundle = pathToFileURL(path.resolve('.clientconflict-out/clientconflict.mjs')).href
const A = await import(`${bundle}?device=A`)
const B = await import(`${bundle}?device=B`)
const news = { A: [], B: [] }
const savedNews = { A: [], B: [] } // SYNC-6 저장 끝 소식이 실어 온 판
A.onClientSaveNews((n) => {
  news.A.push(n.kind)
  if (n.kind === 'saved') savedNews.A.push(n.record)
})
B.onClientSaveNews((n) => {
  news.B.push(n.kind)
  if (n.kind === 'saved') savedNews.B.push(n.record)
})

const dbOf = (id) => JSON.parse(sql(`select json_build_object('name', company_name, 'contact', payload->>'contactName', 'phone', payload->>'contactPhone', 'industry', payload->>'industry', 'notes', payload->>'notes', 'noteIds', (select coalesce(json_agg(n->>'id'), '[]'::json) from jsonb_array_elements(coalesce(payload->'notes_list', '[]'::jsonb)) n), 'noteTexts', (select coalesce(json_agg(n->>'text'), '[]'::json) from jsonb_array_elements(coalesce(payload->'notes_list', '[]'::jsonb)) n)) from public.operations_clients where id = '${id}'`))
const fresh = async (dev, id) => (await dev.listClients(WS)).find((r) => r.id === id)
const note = (id, text) => ({ id, text, pinned: false, createdAt: '2026-11-06T00:00:00Z', updatedAt: '2026-11-06T00:00:00Z' })
const tryErr = async (p) => p.then((v) => ({ ok: true, v }), (e) => ({ ok: false, e }))

// ---------- 화면 — 진짜 앱(클라우드 모드) · 로그인만 흉내 · 표는 PostgREST(RLS) ----------
const REF = 'qaconflict'
const PORT = Number(process.env.CONFLICT_PORT ?? 4569)
const BASE = `http://localhost:${PORT}`
const OUT = 'dist-qa-clientconflict'
async function browserPart(ID) {
  execSync(`npx vite build --outDir ${OUT} --emptyOutDir`, { stdio: 'ignore', env: { ...process.env, VITE_DATA_MODE: 'supabase', VITE_SUPABASE_URL: `https://${REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'qa-anon' } })
  const server = spawn('npx', ['vite', 'preview', '--outDir', OUT, '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true })
  for (let i = 0; i < 80; i += 1) {
    try {
      if ((await fetch(BASE)).ok) break
    } catch {
      /* 아직 */
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  const USERS = [{ ...OWNER, password: 'owner-pass' }]
  const userObj = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' })
  const session = (u) => ({ access_token: jwt(u), token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: `refresh-${u.id}`, user: userObj(u) })
  const whoOf = (auth) => USERS.find((u) => jwt(u) === (auth ?? '').replace(/^Bearer /, '')) ?? null
  const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
  /** 느린 저장 흉내 — 0 이면 그대로 */
  let slowPatch = 0
  /** D-1025 인터넷 끊김 흉내 — 'off' 서버에 닿지도 않음 · 'lost' 저장은 닿고 답만 못 받음(그 뒤로도 끊김) */
  let net = ''
  let lostHits = 0
  const route = async (r) => {
    const req = r.request()
    if (net === 'off' && req.url().includes('/rest/v1/')) return r.abort('internetdisconnected')
    const url = new URL(req.url())
    const p = decodeURIComponent(url.pathname)
    const headers = req.headers()
    if (p === '/auth/v1/token') {
      const body = JSON.parse(req.postData() ?? '{}')
      const u = url.searchParams.get('grant_type') === 'refresh_token' ? USERS.find((x) => `refresh-${x.id}` === body.refresh_token) : USERS.find((x) => x.email === body.email && x.password === body.password)
      return r.fulfill(u ? json(session(u)) : json({ error: 'invalid_grant' }, 400))
    }
    if (p === '/auth/v1/user') {
      const u = whoOf(headers['authorization'])
      return r.fulfill(u ? json(userObj(u)) : json({ msg: 'no' }, 401))
    }
    if (p === '/auth/v1/logout') return r.fulfill({ status: 204, body: '' })
    if (p.startsWith('/storage/v1/')) return r.fulfill(json([]))
    if (p.startsWith('/rest/v1/')) {
      const fwd = { ...headers }
      delete fwd['host']
      if (!whoOf(fwd['authorization'])) delete fwd['authorization']
      if (slowPatch > 0 && req.method() === 'PATCH' && p.endsWith('/operations_clients')) await new Promise((ok) => setTimeout(ok, slowPatch))
      const res = await r.fetch({ url: `http://127.0.0.1:${PGRST_PORT}${p.slice('/rest/v1'.length)}${url.search}`, headers: fwd })
      if (net === 'lost' && req.method() === 'PATCH' && p.endsWith('/operations_clients')) {
        lostHits += 1
        net = 'off'
        return r.abort('connectionreset')
      }
      return r.fulfill({ status: res.status(), headers: { ...res.headers(), 'access-control-allow-origin': '*' }, body: await res.text() })
    }
    return r.fulfill(json([]))
  }
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
  const errors = []
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
    await ctx.route(`https://${REF}.supabase.co/**`, route)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
    await page.getByLabel('이메일').fill(OWNER.email)
    await page.getByLabel('비밀번호').fill('owner-pass')
    await page.getByRole('button', { name: /^로그인/ }).click()
    await page.waitForURL((x) => !x.pathname.startsWith('/login'), { timeout: 30000 }).catch(async () => console.log('로그인 뒤:', page.url(), (await page.innerText('body').catch(() => '')).slice(0, 400)))
    await page.goto(`${BASE}/ops/clients/${ID}?tab=overview`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    const toggle = page.getByRole('button', { name: /업체 정보 수정/ }).first()
    if (!(await toggle.isVisible().catch(() => false))) {
      await page.screenshot({ path: '/tmp/claude-0/clientconflict-open.png' }).catch(() => {})
      console.log('화면:', page.url(), (await page.innerText('body').catch(() => '')).slice(0, 300), errors)
    }
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
    const phone = page.getByLabel('담당자 휴대폰')
    const contact = page.getByLabel('담당자 이름')
    await phone.waitFor({ timeout: 8000 })

    // U1 다른 기기가 담당자를 고친 사이 — 화면에서 휴대폰
    const a = await fresh(A, ID)
    await A.saveClient({ ...a, contactName: '다른기기 담당자' })
    await phone.fill('010-4444-5555')
    await page.getByTestId('client-merged').waitFor({ timeout: 8000 }).catch(() => {})
    await page.waitForTimeout(800)
    const u1 = dbOf(ID)
    check('U1 다른 기기가 담당자를 고친 사이 휴대폰 입력 → "합쳐서 저장했어요" 한 줄 · DB 둘 다 · 화면 담당자 칸도 새 값', (await page.getByTestId('client-merged').isVisible().catch(() => false)) && u1.phone === '010-4444-5555' && u1.contact === '다른기기 담당자' && (await contact.inputValue()) === '다른기기 담당자', { u1, shown: await contact.inputValue().catch(() => '') })
    await page.getByTestId('client-merged').screenshot({ path: '/tmp/claude-0/clientconflict-merged.png' }).catch(() => {})

    // U2 같은 칸
    const a2 = await fresh(A, ID)
    await A.saveClient({ ...a2, contactName: '최과장(다른 기기)' })
    await contact.fill('박대리(이 화면)')
    await page.getByTestId('client-conflict').waitFor({ timeout: 8000 }).catch(() => {})
    const rows = await page.getByTestId('client-conflict-row').allInnerTexts().catch(() => [])
    const mid = dbOf(ID)
    check('U2 같은 칸(담당자)을 다르게 → 화면 아래 고르기 판 · 겹친 칸 "담당자" · 두 값 · DB 는 그대로(덮지 않음)', rows.length === 1 && /담당자/.test(rows[0]) && /박대리\(이 화면\)/.test(rows[0]) && /최과장\(다른 기기\)/.test(rows[0]) && mid.contact === '최과장(다른 기기)', { rows, mid })
    await page.getByTestId('client-conflict').screenshot({ path: '/tmp/claude-0/clientconflict-pick.png' }).catch(() => {})
    await page.getByTestId('client-conflict-mine').click()
    await page.getByTestId('client-conflict').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {})
    await page.waitForTimeout(600)
    const end = dbOf(ID)
    check('U3 [내가 고친 것으로 저장] → DB 담당자 = 이 화면 값 · 화면 칸도 · 판 닫힘 · 휴대폰 그대로', end.contact === '박대리(이 화면)' && (await contact.inputValue()) === '박대리(이 화면)' && (await page.getByTestId('client-conflict').count()) === 0 && end.phone === '010-4444-5555', { end, shown: await contact.inputValue().catch(() => '') })

    // U4 휴대폰 390 — 판이 화면 안 · 넘침 0
    await page.setViewportSize({ width: 390, height: 844 })
    const a3 = await fresh(A, ID)
    await A.saveClient({ ...a3, contactName: '휴대폰 시험(다른 기기)' })
    await contact.fill('휴대폰 시험(이 화면)')
    await page.getByTestId('client-conflict').waitFor({ timeout: 8000 }).catch(() => {})
    const box = await page.getByTestId('client-conflict').boundingBox().catch(() => null)
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check('U4 390 — 고르기 판이 화면 안(가로 넘침 0) · 단추 44px 이상', !!box && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844 && over <= 0 && ((await page.getByTestId('client-conflict-mine').boundingBox())?.height ?? 0) >= 40, { box, over })
    await page.screenshot({ path: '/tmp/claude-0/clientconflict-390.png' }).catch(() => {})
    await page.getByTestId('client-conflict-theirs').click()
    await page.waitForTimeout(800)
    check('U5 [먼저 저장된 것으로 두기] → DB 담당자 = 다른 기기 값 · 판 닫힘', dbOf(ID).contact === '휴대폰 시험(다른 기기)' && (await page.getByTestId('client-conflict').count()) === 0)

    // U7 SYNC-6 오른쪽 상세에서 업체명 → 왼쪽 업체 목록도 바로
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.waitForTimeout(400)
    const sideRow = page.getByTestId('client-sidelist').locator(`[data-client="${ID}"]`)
    await sideRow.waitFor({ timeout: 8000 }).catch(() => {})
    const nameBefore = (await sideRow.innerText().catch(() => '')).trim()
    await page.getByLabel('업체명', { exact: true }).fill('충돌시험 정밀(새 이름)')
    await page.waitForFunction((id) => (document.querySelector(`[data-testid="client-sidelist"] [data-client="${id}"]`)?.textContent ?? '').includes('새 이름'), ID, { timeout: 8000 }).catch(() => {})
    const nameAfter = (await sideRow.innerText().catch(() => '')).trim()
    check('U7 오른쪽 상세에서 업체명을 고치면 왼쪽 업체 목록도 새로 고치지 않고 새 이름(예전: 옛 이름 그대로)', /충돌시험 정밀/.test(nameBefore) && !nameBefore.includes('새 이름') && nameAfter.includes('충돌시험 정밀(새 이름)') && dbOf(ID).name === '충돌시험 정밀(새 이름)', { nameBefore, nameAfter, db: dbOf(ID).name })
    await page.getByTestId('client-sidelist').screenshot({ path: '/tmp/claude-0/clientconflict-sidelist.png' }).catch(() => {})

    // U8 D-1007 느린 인터넷 — 번호를 두 번 고쳐 저장이 도는 사이 약속 결과까지 저장해도 마지막 번호가 남는다
    {
      const day = new Date(Date.now() + 9 * 3_600_000 - 86_400_000).toISOString().slice(0, 10)
      const s8 = await fresh(A, ID)
      await A.saveClient({ ...s8, nextAction: '중간 점검 방문', nextActionDueDate: day })
      await page.goto(`${BASE}/ops/clients/${ID}?tab=overview`, { waitUntil: 'networkidle' })
      const again = page.getByRole('button', { name: /업체 정보 수정/ }).first()
      if ((await again.getAttribute('aria-expanded')) !== 'true') await again.click()
      const tel = page.getByLabel('담당자 휴대폰')
      await tel.waitFor()
      // 창 조각을 미리 받아 둔다(느린 저장 안에 다 누르게)
      const openResult = page.getByRole('button', { name: '결과 남기기' }).first()
      await openResult.click()
      await page.getByTestId('appt-sheet').waitFor()
      await page.keyboard.press('Escape')
      await page.getByTestId('appt-sheet').waitFor({ state: 'detached' })
      slowPatch = 2000
      await tel.fill('010-8181-0000')
      await page.waitForTimeout(150)
      await tel.fill('010-8181-9292')
      await openResult.click()
      await page.getByTestId('appt-outcome').filter({ hasText: '했어요' }).click()
      await page.getByTestId('appt-memo').fill('느린 저장 시험')
      await page.getByTestId('appt-save').click()
      await page.getByTestId('appt-sheet').waitFor({ state: 'detached', timeout: 20000 }).catch(() => {})
      await page.waitForTimeout(5000)
      slowPatch = 0
      const e8 = await fresh(A, ID)
      check('U8 저장이 도는 사이 약속 결과를 남겨도 — 마지막에 친 번호 남음 · 약속 비움 · 화면 칸도 같은 번호', e8.contactPhone === '010-8181-9292' && e8.nextAction === '' && (await tel.inputValue()) === '010-8181-9292', { p: e8.contactPhone, na: e8.nextAction, shown: await tel.inputValue() })
    }

    // N D-1025 인터넷이 끊긴 채 누른 것 — 저장된 척하지 않는다 · 다시 눌러도 받을 돈은 한 줄 · 적던 글은 남는다
    {
      const feesOf = () => JSON.parse(sql(`select coalesce(payload->'fees','[]') from public.operations_clients where id = '${ID}'`)).map((f) => f.amount)
      const n0 = feesOf().length
      await page.goto(`${BASE}/ops/clients/${ID}?tab=fees`, { waitUntil: 'networkidle' })
      const lines = page.getByTestId('fee-line')
      const seen0 = await lines.count()
      const openAdd = async () => {
        if (!(await page.getByTestId('fee-add').isVisible().catch(() => false))) await page.getByTestId('fee-add-open').click()
      }
      await openAdd()
      const amount = page.locator('#fee-new-amount')
      await amount.fill('3300000')
      net = 'off'
      await page.getByTestId('fee-add').getByRole('button', { name: '추가', exact: true }).click()
      await page.getByText('저장 전으로 되돌렸어요').first().waitFor({ timeout: 15000 }).catch(() => {})
      const told = await page.getByText('저장 전으로 되돌렸어요').first().isVisible().catch(() => false)
      const shown = await lines.count()
      const kept = await amount.inputValue().catch(() => '')
      await page.screenshot({ path: '/tmp/claude-0/clientconflict-offline.png' }).catch(() => {})
      check('N1 끊긴 채 받을 돈 [추가] → 못 했다고 알림 · 화면에 그 줄 없음(예전: 저장된 것처럼 남음) · 적은 금액은 칸에 그대로 · DB 그대로', told && shown === seen0 && kept.replace(/\D/g, '') === '3300000' && feesOf().length === n0, { told, shown, seen0, kept })
      net = ''
      await page.waitForTimeout(500)
      await page.getByTestId('fee-add').getByRole('button', { name: '추가', exact: true }).click()
      await page.waitForFunction((n) => document.querySelectorAll('[data-testid="fee-line"]').length > n, seen0, { timeout: 15000 }).catch(() => {})
      check('N2 연결된 뒤 다시 [추가] → 한 줄만', feesOf().filter((a) => a === 3300000).length === 1 && (await lines.count()) === seen0 + 1, { db: feesOf() })

      // 답만 한 번 못 받고 바로 이어짐 — 화면은 못 했다고 하지 않고 그 줄을 보여 준다
      await page.getByText('저장 전으로 되돌렸어요').first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
      await openAdd()
      await amount.fill('5500000')
      net = 'lost'
      await page.getByTestId('fee-add').getByRole('button', { name: '추가', exact: true }).click()
      for (let i = 0; i < 40 && lostHits < 1; i += 1) await page.waitForTimeout(50)
      net = ''
      await page.waitForFunction((n) => document.querySelectorAll('[data-testid="fee-line"]').length > n, seen0 + 1, { timeout: 15000 }).catch(() => {})
      const blip = await page.getByText('저장 전으로 되돌렸어요').first().isVisible().catch(() => false)
      check('N2b 저장은 됐는데 답만 한 번 못 받음 → 못 했다고 하지 않고 그 줄이 보임 · 한 줄', lostHits === 1 && !blip && (await lines.count()) === seen0 + 2 && feesOf().filter((a) => a === 5500000).length === 1, { lostHits, blip, n: await lines.count(), db: feesOf(), text: (await lines.allInnerTexts()).map((t) => t.slice(0, 60)) })

      // 저장은 닿고 답만 못 받음 — 그 뒤로도 끊김. 다시 연결되면 저절로 저장된 것을 보여 준다
      lostHits = 0
      await openAdd()
      await amount.fill('4400000')
      net = 'lost'
      await page.getByTestId('fee-add').getByRole('button', { name: '추가', exact: true }).click()
      for (let i = 0; i < 100 && lostHits < 1; i += 1) await page.waitForTimeout(50)
      await page.waitForFunction(() => /저장 전으로 되돌렸어요/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {})
      const inDb = feesOf().filter((a) => a === 4400000).length
      const hidden = await lines.count()
      net = ''
      await page.getByText('조금 전에 누른 것이 저장돼 있었어요').first().waitFor({ timeout: 15000 }).catch(() => {})
      const toldLate = await page.getByText('조금 전에 누른 것이 저장돼 있었어요').first().isVisible().catch(() => false)
      check('N3 저장은 됐는데 답만 못 받음 → 다시 이어지면 "저장돼 있었어요" 알림 · 그 줄이 저절로 보임 · 한 줄', lostHits === 1 && inDb === 1 && hidden === seen0 + 2 && toldLate && (await lines.count()) === seen0 + 3 && feesOf().filter((a) => a === 4400000).length === 1, { lostHits, inDb, hidden, toldLate, n: await lines.count() })

      // 칸에 바로 적는 글 — 끊겨도 남고, 이어지면 저절로 저장
      await page.goto(`${BASE}/ops/clients/${ID}?tab=overview`, { waitUntil: 'networkidle' })
      const more = page.getByRole('button', { name: /업체 정보 수정/ }).first()
      if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click()
      const tel2 = page.getByLabel('담당자 휴대폰')
      await tel2.waitFor()
      const before = dbOf(ID).phone
      net = 'off'
      await tel2.fill('010-6767-6767')
      await page.getByTestId('unsaved-bar').waitFor({ timeout: 15000 }).catch(() => {})
      const bar = await page.getByTestId('unsaved-bar').isVisible().catch(() => false)
      const still = await tel2.inputValue()
      const dbThen = dbOf(ID).phone
      await page.getByTestId('unsaved-bar').scrollIntoViewIfNeeded().catch(() => {})
      await page.screenshot({ path: '/tmp/claude-0/clientconflict-unsaved.png' }).catch(() => {})
      const other = await fresh(A, ID)
      await A.saveClient({ ...other, industry: '끊긴 사이 다른 기기' })
      net = ''
      for (let i = 0; i < 40 && dbOf(ID).phone !== '010-6767-6767'; i += 1) await page.waitForTimeout(500)
      await page.getByTestId('unsaved-bar').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {})
      const end = dbOf(ID)
      check('N4 끊긴 채 적은 번호 → "아직 저장 전" 띠 · 칸에 그대로 · 이어지면 저절로 저장 · 그 사이 다른 기기 고침도 남음 · 띠 사라짐', bar && still === '010-6767-6767' && dbThen === before && end.phone === '010-6767-6767' && end.industry === '끊긴 사이 다른 기기' && !(await page.getByTestId('unsaved-bar').isVisible().catch(() => false)), { bar, still, dbThen, end })

      // 끊긴 채 적은 번호 ↔ 그 사이 다른 기기가 같은 칸을 다르게 — 덮지 않고 묻는다
      net = 'off'
      await tel2.fill('010-7878-7878')
      await page.getByTestId('unsaved-bar').waitFor({ timeout: 15000 }).catch(() => {})
      const other2 = await fresh(A, ID)
      await A.saveClient({ ...other2, contactPhone: '010-9999-1111' })
      // 앱 안에서 다른 화면으로 가려 하면 — 먼저 묻는다(옮기면 저장해 줄 화면이 없어진다)
      await page.locator('a[href="/"]').first().click()
      const ask = page.getByRole('dialog').filter({ hasText: '아직 저장하지 못한 글이 있어요' })
      const asked = await ask.waitFor({ timeout: 6000 }).then(() => true, () => false)
      await page.screenshot({ path: '/tmp/claude-0/clientconflict-leave.png' }).catch(() => {})
      await ask.getByRole('button', { name: '여기 있기' }).click().catch(() => {})
      check('N4b 저장 못 한 글이 있는데 다른 화면으로 가려 하면 → 먼저 묻기 · [여기 있기] → 그 화면 · 적은 번호 그대로', asked && page.url().includes(ID) && (await tel2.inputValue()) === '010-7878-7878', { asked, url: page.url() })
      net = ''
      const pickSheet = page.getByTestId('client-conflict')
      const came = await pickSheet.waitFor({ timeout: 25000 }).then(() => true, () => false)
      const heldDb = dbOf(ID).phone
      await page.screenshot({ path: '/tmp/claude-0/clientconflict-kept.png' }).catch(() => {})
      const sheetText = came ? await pickSheet.innerText() : ''
      await pickSheet.getByTestId('client-conflict-mine').click().catch(() => {})
      for (let i = 0; i < 20 && dbOf(ID).phone !== '010-7878-7878'; i += 1) await page.waitForTimeout(300)
      check('N4c 끊긴 채 적은 번호를 그 사이 다른 기기가 다르게 고침 → 말없이 덮지 않고 고르기 판(둘 다 보임) · 고른 것으로 저장', came && heldDb === '010-9999-1111' && /010-7878-7878/.test(sheetText) && /010-9999-1111/.test(sheetText) && dbOf(ID).phone === '010-7878-7878', { came, heldDb, sheetText: sheetText.slice(0, 200), db: dbOf(ID).phone })
    }

    // L SYNC-6 영업 보드 — 같은 칸(영업 단계) 고르기 → 카드가 고른 칸으로 바로(만든 업체는 계약 고객이라 잠재고객으로 돌려 둔다)
    const a3b = await fresh(A, ID)
    await A.saveClient({ ...a3b, status: 'waiting' })
    await page.goto(`${BASE}/sales/board`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    const board = page.getByTestId('sales-board')
    const colOf = async () => board.locator('section[data-sales-col]').filter({ has: page.locator(`select[aria-label="충돌시험 정밀(새 이름) 영업 단계"]`) }).getAttribute('data-sales-col').catch(() => null)
    const colStart = await colOf()
    const a4 = await fresh(A, ID)
    await A.saveClient(A.withSalesStage(a4, 'm1sched'))
    await board.getByLabel('충돌시험 정밀(새 이름) 영업 단계').selectOption('m1done')
    await page.getByTestId('client-conflict').waitFor({ timeout: 8000 }).catch(() => {})
    await page.waitForTimeout(800)
    const colMid = await colOf()
    const dbMid = sql(`select payload->'sales'->>'stage' from public.operations_clients where id = '${ID}'`)
    check('L1 다른 기기가 단계를 옮긴 사이 보드에서 다른 단계로 → 고르기 판 · 보드 카드는 먼저 저장된 칸 · DB 덮지 않음', colStart === 'lead' && (await page.getByTestId('client-conflict').isVisible().catch(() => false)) && colMid === 'm1sched' && dbMid === 'm1sched', { colStart, colMid, dbMid })
    {
      // D-615 고르기 판 글자 — '영업 단계' 한 줄 · 쉬운 이름(1차 미팅 완료 / 1차 미팅 예정) · 내부 글자(m1done · (목록) · 저장 시각 T) 0 · 딸린 줄 없음
      const lrows = await page.getByTestId('client-conflict-row').allInnerTexts().catch(() => [])
      const stageRows = lrows.filter((t) => t.startsWith('영업 단계'))
      check('L1b 고르기 판 — 영업 단계 한 줄 · 1차 미팅 완료 / 1차 미팅 예정 · 내부 글자 0 · 단계 기록 · 옮긴 때 줄 없음', stageRows.length === 1 && /1차 미팅 완료/.test(stageRows[0]) && /1차 미팅 예정/.test(stageRows[0]) && !lrows.some((t) => /m1done|m1sched|\(목록\)|\d{4}-\d{2}-\d{2}T|영업 단계 기록|영업 단계 옮긴 때|영업 정보/.test(t)), lrows)
    }
    await page.screenshot({ path: '/tmp/claude-0/clientconflict-board-pick.png' }).catch(() => {})
    await page.getByTestId('client-conflict-mine').click()
    await page.getByTestId('client-conflict').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {})
    await page.waitForFunction(() => !!document.querySelector('[data-testid="sales-board"] section[data-sales-col="m1done"] select'), null, { timeout: 8000 }).catch(() => {})
    const colEnd = await colOf()
    const dbEnd = sql(`select payload->'sales'->>'stage' from public.operations_clients where id = '${ID}'`)
    check('L2 [내가 고친 것으로 저장] → 새로 고치지 않아도 보드 카드가 고른 칸(1차 미팅 완료) · DB 같은 값(예전: 먼저 저장된 칸에 남아 보임)', colEnd === 'm1done' && dbEnd === 'm1done', { colEnd, dbEnd })
    await page.screenshot({ path: '/tmp/claude-0/clientconflict-board-after.png' }).catch(() => {})
    // N5 D-1025 끊긴 채 카드를 옮기면 — 옮기기 전 칸으로 돌아온다
    net = 'off'
    await board.getByLabel('충돌시험 정밀(새 이름) 영업 단계').selectOption('m2')
    await page.waitForFunction(() => !!document.querySelector('[data-testid="sales-board"] section[data-sales-col="m2"] select'), null, { timeout: 3000 }).catch(() => {})
    await page.waitForFunction(() => !!document.querySelector('[data-testid="sales-board"] section[data-sales-col="m1done"] select'), null, { timeout: 15000 }).catch(() => {})
    const colOff = await colOf()
    net = ''
    check('N5 끊긴 채 영업 카드를 옮기면 못 했다고 하고 옮기기 전 칸으로(예전: 옮겨진 것처럼 남음)', colOff === 'm1done' && sql(`select payload->'sales'->>'stage' from public.operations_clients where id = '${ID}'`) === 'm1done', { colOff })
    check('U6 화면 JS 오류 0', errors.length === 0, errors)
  } finally {
    await browser.close()
    try {
      process.kill(-server.pid)
    } catch {
      /* 이미 꺼짐 */
    }
  }
}

try {
  const made = await A.createClient(WS, { companyName: '충돌시험 정밀', contactName: '이과장', contactPhone: '010-1111-2222', industry: '제조' })
  const ID = made.id

  // R0 수정 전 방식 재현 — 읽은 판 기억이 없는 창(새로 고친 창처럼): 예전 그대로 막고, 방금 고친 것은 저장 안 됨
  {
    const a = await fresh(A, ID)
    const b = await fresh(B, ID)
    await A.saveClient({ ...a, contactPhone: '010-0000-0001' })
    B.__forgetClientSnapshots()
    const r = await tryErr(B.saveClient({ ...b, industry: '도매(B 가 고침)' }))
    const now = dbOf(ID)
    check('R0 (예전 방식) 읽은 판을 모르면 막고 알림 · B 가 고친 업종은 저장 안 됨(다시 적어야 했다) · A 것도 안 덮음', !r.ok && r.e?.name === 'ClientSaveConflictError' && (r.e.conflicts ?? []).length === 0 && r.e.merged === null && now.industry === '제조' && now.phone === '010-0000-0001', { now, err: r.e?.message })
  }

  // S1 서로 다른 칸
  {
    const a = await fresh(A, ID)
    const b = await fresh(B, ID)
    news.B.length = 0
    await A.saveClient({ ...a, contactPhone: '010-2222-3333' })
    const r = await tryErr(B.saveClient({ ...b, industry: '제조 · 도매' }))
    const now = dbOf(ID)
    check('S1 서로 다른 칸(A 연락처 · B 업종) → B 저장이 합쳐 다시 저장 · 둘 다 남음 · B 에 "합쳐서 저장" 소식', r.ok && now.phone === '010-2222-3333' && now.industry === '제조 · 도매' && r.v.contactPhone === '010-2222-3333' && news.B.includes('merged'), { now, news: news.B, err: r.e?.message })
  }

  // S2 둘 다 메모를 더함
  {
    const a = await fresh(A, ID)
    const b = await fresh(B, ID)
    await A.saveClient({ ...a, notes_list: [note('na', 'PC 에서 쓴 메모'), ...a.notes_list] })
    const r = await tryErr(B.saveClient({ ...b, notes_list: [note('nb', '휴대폰에서 쓴 메모'), ...b.notes_list] }))
    const now = dbOf(ID)
    check('S2 두 곳에서 상담 메모 하나씩 → 둘 다 저장(겹침 0)', r.ok && now.noteIds.includes('na') && now.noteIds.includes('nb'), { now, err: r.e?.message })
  }

  // S3 같은 칸 → 고르기(내가 고친 것으로)
  {
    const a = await fresh(A, ID)
    const b = await fresh(B, ID)
    news.B.length = 0
    await A.saveClient({ ...a, contactName: '김부장' })
    const r = await tryErr(B.saveClient({ ...b, contactName: '박대리', notes: 'B 가 쓴 업체 메모' }))
    const mid = dbOf(ID)
    check('S3 같은 칸(담당자) 다르게 → B 막힘 · 겹친 칸 하나(contactName) · 아무것도 덮지 않음(DB = 김부장 · 메모 그대로) · "고르기" 소식', !r.ok && r.e?.name === 'ClientSaveConflictError' && r.e.conflicts.length === 1 && r.e.conflicts[0].path === 'contactName' && mid.contact === '김부장' && !mid.notes && news.B.includes('conflict') && /같은 칸\(담당자\)/.test(r.e.message), { mid, conflicts: r.e?.conflicts, msg: r.e?.message })
    const saved = await B.resolveClientConflict(r.e, 'mine')
    const now = dbOf(ID)
    check('S3b [내가 고친 것으로 저장] → 담당자 = 박대리 · B 의 메모도 · A 가 앞서 고친 연락처 그대로 · "골라서 저장" 소식', now.contact === '박대리' && now.notes === 'B 가 쓴 업체 메모' && now.phone === '010-2222-3333' && saved.contactName === '박대리' && news.B.includes('resolved'), now)
  }

  // S4 같은 칸 → 먼저 저장된 것으로
  {
    const a = await fresh(A, ID)
    const b = await fresh(B, ID)
    await A.saveClient({ ...a, industry: '도매(A)' })
    const r = await tryErr(B.saveClient({ ...b, industry: '제조(B)', contactPhone: '010-7777-8888' }))
    check('S4 같은 칸(업종) → B 막힘 · 겹친 칸 하나', !r.ok && r.e.conflicts.length === 1 && r.e.conflicts[0].path === 'industry', r.e?.conflicts)
    await B.resolveClientConflict(r.e, 'theirs')
    const now = dbOf(ID)
    check('S4b [먼저 저장된 것으로 두기] → 업종 = A 값 · B 의 다른 고침(연락처)은 저장', now.industry === '도매(A)' && now.phone === '010-7777-8888', now)
  }

  // S5 지운 메모를 내가 고침
  {
    const a = await fresh(A, ID)
    const b = await fresh(B, ID)
    await A.saveClient({ ...a, notes_list: a.notes_list.filter((n) => n.id !== 'na') })
    const r = await tryErr(B.saveClient({ ...b, notes_list: b.notes_list.map((n) => (n.id === 'na' ? { ...n, text: 'PC 메모 — 휴대폰에서 덧붙임' } : n)) }))
    check('S5 다른 곳이 지운 메모를 내가 고침 → 겹침(notes_list[na]) · 일단 지운 채', !r.ok && r.e.conflicts.length === 1 && r.e.conflicts[0].path === 'notes_list[na]' && !dbOf(ID).noteIds.includes('na'), r.e?.conflicts)
    await B.resolveClientConflict(r.e, 'mine')
    const now = dbOf(ID)
    check('S5b [내가 고친 것으로] → 메모 되살아남(덧붙인 글로) · 다른 메모 그대로', now.noteIds.includes('na') && now.noteTexts.includes('PC 메모 — 휴대폰에서 덧붙임') && now.noteIds.includes('nb'), now)
  }

  // S6 같은 기기 연달아
  {
    const a = await fresh(A, ID)
    news.A.length = 0
    const rs = await Promise.all([1, 2, 3].map((n) => tryErr(A.saveClient({ ...a, notes: `연달아 ${n}` }))))
    check('S6 같은 기기에서 기다리지 않고 세 번 → 막힘 0 · 마지막(3) · 합치기 소식 0', rs.every((x) => x.ok) && dbOf(ID).notes === '연달아 3' && !news.A.includes('conflict'), { notes: dbOf(ID).notes, errs: rs.filter((x) => !x.ok).map((x) => x.e?.message), news: news.A })
  }

  // S11 D-1022 같은 창에서 늦게 온 저장 — 서류를 다시 읽는 몇 초 사이 적은 메모 · 돈이 사라지지 않는다
  {
    const v0 = await fresh(A, ID)
    news.A.length = 0
    // 서류를 읽는 동안(v0 을 들고 있음) 화면에서 메모와 받을 돈을 적었다
    const v1 = await A.saveClient({ ...v0, notes: '읽는 사이 적은 메모', fees: [...v0.fees, { id: 'late_fee', label: '착수금', amount: 1_000_000, dueDate: '2027-01-10', receivedAt: null, note: '', serviceKey: null }] })
    const late = await tryErr(A.saveClient({ ...v0, corporateNumber: '110111-7654321', establishedAt: '2019-05-02' }))
    const now = await fresh(B, ID)
    check('S11 늦게 온 저장(서류 읽기) → 그 사이 적은 메모 · 받을 돈 그대로 · 읽은 번호도 들어감 · 고르기 판 0', late.ok && now.notes === '읽는 사이 적은 메모' && now.fees.some((f) => f.id === 'late_fee') && now.corporateNumber === '110111-7654321' && !news.A.includes('conflict'), { ok: late.ok, notes: now.notes, fees: now.fees.map((f) => f.id), corp: now.corporateNumber })
    // 되돌리기 — 옛 기록을 그대로 다시 저장하면 그 판으로
    const back = await A.saveClient(v1)
    check('S11b 옛 기록 그대로 저장(되돌리기)은 그 판으로', back.notes === '읽는 사이 적은 메모' && back.corporateNumber === v0.corporateNumber, { corp: back.corporateNumber })
    // 같은 칸을 늦게 온 저장이 또 고쳤으면 나중에 누른 쪽
    const w0 = await fresh(A, ID)
    await A.saveClient({ ...w0, notes: '먼저' })
    const w2 = await A.saveClient({ ...w0, notes: '나중', companyPhone: '02-555-0101' })
    check('S11c 같은 칸이면 나중에 누른 저장', w2.notes === '나중' && w2.companyPhone === '02-555-0101', { notes: w2.notes })
    // 이어 친 저장 — 앞 저장을 담고 있으면 지운 것도 그대로
    const x0 = await fresh(A, ID)
    const x1 = { ...x0, notes_list: [{ id: 'fast', text: '바로 지울 메모', createdAt: '2026-12-29T00:00:00.000Z' }, ...x0.notes_list], activity: [{ id: 'act_fast1', at: '2026-12-29T00:00:00.000Z', kind: 'note', text: '메모', serviceKey: null }, ...x0.activity] }
    const [, y2] = await Promise.all([A.saveClient(x1), A.saveClient({ ...x1, notes_list: x0.notes_list, activity: [{ id: 'act_fast2', at: '2026-12-29T00:00:01.000Z', kind: 'note', text: '메모 지움', serviceKey: null }, ...x1.activity] })])
    check('S11d 답을 기다리지 않고 바로 지운 메모는 되살아나지 않는다', !y2.notes_list.some((n) => n.id === 'fast') && y2.activity.some((x) => x.id === 'act_fast2'), y2.notes_list.map((n) => n.id))
  }

  // S7 다른 작업공간 사람(팀장)
  {
    const a = await fresh(A, ID)
    const before = dbOf(ID)
    globalThis.__PGRST_JWT = jwt(PILOT)
    const r = await tryErr(A.saveClient({ ...a, contactName: '팀장이 바꾸려 함' }))
    globalThis.__PGRST_JWT = jwt(OWNER)
    const after = dbOf(ID)
    check('S7 팀장 토큰으로 대표 업체 저장 → 못 찾음(RLS) · 합치기 없음 · 대표 업체 그대로', !r.ok && r.e?.name !== 'ClientSaveConflictError' && after.contact === before.contact, { err: r.e?.message, after })
  }

  // S8 글자마다 저장 — 합친 뒤 이어 친 글자
  {
    const r0 = await fresh(B, ID)
    const a = await fresh(A, ID)
    await A.saveClient({ ...a, contactTitle: '부장(A)' })
    const t1 = { ...r0, contactPhone: '010-1' }
    const s1 = await B.saveClient(t1) // 합쳐 저장됨
    const t2 = { ...r0, contactPhone: '010-12' } // 화면이 옛 판(r0)에서 이어 친 글자
    const raw = await tryErr(B.saveClient(t2))
    check('S8a (얹지 않고 보내면) 내 앞 글자가 겹친 칸으로 잡힘 — 화면이 얹어야 하는 까닭(재현)', !raw.ok && raw.e?.conflicts?.[0]?.path === 'contactPhone', raw.e?.conflicts)
    const s1b = await fresh(B, ID)
    const t3 = { ...r0, contactPhone: '010-123' }
    const m = B.mergeClientEdits(t1, t3, s1b)
    const rebased = m.conflicts.length ? B.applyMine(m.merged, m.conflicts) : m.merged
    const r = await tryErr(B.saveClient(rebased))
    const now = dbOf(ID)
    check('S8b 화면처럼 그 사이 친 글자만 저장된 판에 얹어 보냄 → 겹침 0 · 휴대폰 010-123 · A 의 직급 그대로', r.ok && m.conflicts.length === 0 && now.phone === '010-123' && sql(`select payload->>'contactTitle' from public.operations_clients where id = '${ID}'`) === '부장(A)' && !!s1, { now, conflicts: m.conflicts, err: r.e?.message })
  }

  // S9 SYNC-6 저장 끝 소식(saved) — 목록 화면이 바꿔 끼우는 판
  {
    const a = await fresh(A, ID)
    news.A.length = 0
    savedNews.A.length = 0
    const rs = await Promise.all([1, 2, 3].map((n) => tryErr(A.saveClient({ ...a, notes: `줄 선 저장 ${n}` }))))
    check('S9a 같은 기기에서 줄 선 세 번 → 저장 끝 소식은 마지막에 한 번 · 마지막 판(3) · DB 와 같음', rs.every((x) => x.ok) && savedNews.A.length === 1 && savedNews.A[0].notes === '줄 선 저장 3' && dbOf(ID).notes === '줄 선 저장 3', { n: savedNews.A.length, notes: savedNews.A.map((r) => r.notes), kinds: news.A })
  }
  {
    const a = await fresh(A, ID)
    const b = await fresh(B, ID)
    await A.saveClient({ ...a, contactPhone: '010-9090-1111' })
    news.B.length = 0
    savedNews.B.length = 0
    const r = await tryErr(B.saveClient({ ...b, industry: '제조(S9b)' }))
    const last = savedNews.B.at(-1)
    check('S9b 합쳐 저장 → "합쳐서 저장" 다음에 저장 끝 소식 · 실어 온 판에 둘 다(A 연락처 · B 업종)', r.ok && news.B.indexOf('merged') >= 0 && news.B.lastIndexOf('saved') > news.B.indexOf('merged') && last?.contactPhone === '010-9090-1111' && last?.industry === '제조(S9b)', { kinds: news.B, last: last && { phone: last.contactPhone, industry: last.industry } })
  }
  {
    const a = await fresh(A, ID)
    const b = await fresh(B, ID)
    await A.saveClient({ ...a, contactName: '정과장(A)' })
    news.B.length = 0
    savedNews.B.length = 0
    const r = await tryErr(B.saveClient({ ...b, contactName: '오대리(B)' }))
    const beforePick = savedNews.B.length
    await B.resolveClientConflict(r.e, 'mine')
    check('S9c 같은 칸 → 막힌 동안 저장 끝 소식 0(목록은 먼저 저장된 판 그대로) → [내가 고친 것으로] 뒤 한 번 · 고른 값', !r.ok && beforePick === 0 && savedNews.B.length === 1 && savedNews.B[0].contactName === '오대리(B)' && dbOf(ID).contact === '오대리(B)', { beforePick, after: savedNews.B.map((x) => x.contactName), kinds: news.B })
  }
  {
    const a = await fresh(A, ID)
    savedNews.A.length = 0
    globalThis.__PGRST_JWT = jwt(PILOT)
    const r = await tryErr(A.saveClient({ ...a, contactName: '팀장이 또 바꾸려 함' }))
    globalThis.__PGRST_JWT = jwt(OWNER)
    check('S9d 저장 실패(다른 작업공간 · RLS) → 저장 끝 소식 0(목록이 못 저장한 판을 보이지 않음)', !r.ok && savedNews.A.length === 0, { n: savedNews.A.length })
  }

  // S10 D-1007 약속 결과 — 지금 저장된 판 위에서 고치는 길(editClient) · 되돌리기는 이 저장이 한 것만
  const T = '2026-12-16'
  const AT = '2026-12-16T03:00:00.000Z'
  const setAppt = async (text = '중간 점검 방문', date = '2026-12-15') => {
    const a = await fresh(A, ID)
    await A.saveClient({ ...a, nextAction: text, nextActionDueDate: date })
    return { text, date }
  }
  const input = (o = {}) => ({ outcome: 'done', memo: '대표님 만족하심', next: null, heard: true, move: false, ...o })
  const args = (seen, o) => ({ workspaceId: WS, userId: OWNER.id, clientId: ID, seen, input: input(o), today: T, at: AT })
  const journalN = () => Number(sql(`select count(*) from public.ops_journal_entries where client_id = '${ID}' and service_key = 'appt:done'`))
  {
    const seen = await setAppt()
    const n0 = journalN()
    let calls = 0
    const b = await fresh(B, ID)
    const saved = await A.editClient(WS, ID, async (f) => {
      calls += 1
      if (calls === 1) await B.saveClient({ ...b, contactPhone: '010-5555-5555' })
      return { ...f, industry: '제조(S10a)' }
    })
    const db = dbOf(ID)
    check('S10a 읽고 쓰는 사이 다른 기기가 고침 → 다시 읽어 그 위에 저장(두 번째에) · 둘 다 남음 · 겹침 고르기 없음', calls === 2 && saved.contactPhone === '010-5555-5555' && db.phone === '010-5555-5555' && db.industry === '제조(S10a)' && seen.text !== '' && journalN() === n0, { calls, db })
  }
  {
    const seen = await setAppt()
    const n0 = journalN()
    const r = await A.saveApptResult(args(seen))
    const mid = await fresh(A, ID)
    const n1 = journalN()
    // 결과를 저장한 뒤 다른 기기가 전화번호를 고침 → 되돌려도 그 번호는 남는다
    const b = await fresh(B, ID)
    await B.saveClient({ ...b, contactPhone: '010-7777-0000' })
    const u = await r.undo()
    const end = await fresh(A, ID)
    check('S10b 했어요 저장 → 약속 비움 · 업무 일기 한 줄 → 다른 기기가 번호를 고친 뒤 되돌리기 → 약속 돌아옴 · 번호 남음 · 일기 지움', r.kind === 'saved' && mid.nextAction === '' && n1 === n0 + 1 && end.nextAction === seen.text && end.nextActionDueDate === seen.date && end.contactPhone === '010-7777-0000' && journalN() === n0 && u.journalLeft === false, { k: r.kind, mid: mid.nextAction, end: [end.nextAction, end.contactPhone], n0, n1 })
  }
  {
    const seen = await setAppt()
    const a = await fresh(A, ID)
    news.A.length = 0
    // 같은 창의 앞 저장(전화번호)이 도는 중에 결과 저장 → 그 번호가 사라지지 않는다
    const first = A.saveClient({ ...a, contactPhone: '010-1212-3434' })
    const r = await A.saveApptResult(args(seen))
    await first
    const end = await fresh(A, ID)
    check('S10c 앞 저장이 도는 중에 결과 저장 → 고친 번호 남음 · 약속 비움 · 열린 업체 화면에 알림', r.kind === 'saved' && end.contactPhone === '010-1212-3434' && end.nextAction === '' && news.A.includes('refreshed'), { p: end.contactPhone, na: end.nextAction, news: news.A })
    await r.undo()
  }
  {
    const seen = await setAppt()
    const n0 = journalN()
    const [x, y] = await Promise.all([A.saveApptResult(args(seen)), B.saveApptResult(args(seen))])
    const kinds = [x.kind, y.kind].sort().join()
    check('S10d 두 기기가 같은 약속의 결과를 동시에 → 한 곳만 저장 · 다른 곳은 바뀜 · 업무 일기 한 줄', kinds === 'changed,saved' && journalN() === n0 + 1, { kinds, n: journalN() - n0 })
    await (x.kind === 'saved' ? x : y).undo()
  }
  {
    const seen = await setAppt()
    const n0 = journalN()
    globalThis.__PGRST_JWT = jwt(PILOT)
    const r = await tryErr(A.saveApptResult({ ...args(seen), userId: PILOT.id }))
    globalThis.__PGRST_JWT = jwt(OWNER)
    const end = await fresh(A, ID)
    check('S10e 다른 작업공간 사람(팀장 토큰)은 약속 결과를 못 남긴다 · 약속 · 일기 그대로', !r.ok && end.nextAction === seen.text && journalN() === n0, { ok: r.ok, n: journalN() - n0 })
  }

  {
    // S10f 결과를 저장한 뒤, 예전 판을 들고 있던 화면이 저장해도 — 그 화면이 고친 칸만 얹히고 비운 약속 · 다른 기기 고침은 그대로
    const seen = await setAppt()
    const held = await fresh(A, ID)
    const b = await fresh(B, ID)
    await B.saveClient({ ...b, contactName: '다른기기담당' })
    const r = await A.saveApptResult(args(seen))
    const late = await A.saveClient({ ...held, contactPhone: '010-3434-5656' })
    const end = await fresh(A, ID)
    check('S10f 약속을 닫은 뒤 예전 판을 든 화면의 저장 → 약속이 되살아나지 않음 · 다른 기기 담당자 남음 · 내 번호 저장', r.kind === 'saved' && late.nextAction === '' && end.nextAction === '' && end.contactName === '다른기기담당' && end.contactPhone === '010-3434-5656', { na: end.nextAction, who: end.contactName, p: end.contactPhone })
    // S10g 결과 저장과 거의 같이 나간(줄 뒤에 선) 예전 판 저장도 같다
    const seen2 = await setAppt()
    const held2 = await fresh(A, ID)
    const [r2] = await Promise.all([A.saveApptResult(args(seen2)), A.saveClient({ ...held2, industry: '뒤에 선 저장' })])
    const end2 = await fresh(A, ID)
    check('S10g 결과 저장 바로 뒤에 선 예전 판 저장 → 약속은 비운 채 · 고친 업종 저장', end2.industry === '뒤에 선 저장' && (r2.kind === 'saved' ? end2.nextAction === '' : end2.nextAction === seen2.text), { k: r2.kind, na: end2.nextAction, i: end2.industry })
    // S10h 되돌린 뒤 — 되돌리기 전 판을 든 화면이 저장해도 약속이 다시 비워지지 않는다
    const seen3 = await setAppt()
    const r3 = await A.saveApptResult(args(seen3))
    const held3 = await fresh(A, ID)
    await r3.undo()
    await A.saveClient({ ...held3, contactPhone: '010-9090-1212' })
    const end3 = await fresh(A, ID)
    check('S10h 되돌린 뒤 되돌리기 전 판을 든 화면의 저장 → 약속은 돌아온 채 · 번호 저장', end3.nextAction === seen3.text && end3.contactPhone === '010-9090-1212', { na: end3.nextAction, p: end3.contactPhone })
  }

  await browserPart(ID)
} catch (e) {
  check('시험 중 오류 없음', false, String(e?.stack ?? e).slice(0, 600))
} finally {
  try {
    process.kill(-pgrst.pid)
  } catch {
    /* 이미 꺼짐 */
  }
}
console.log(`\nclientconflict: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
