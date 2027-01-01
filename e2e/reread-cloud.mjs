/**
 * D-1085 오래 쓴 계정도 느려지지 않게 — 클라우드 모드(Supabase 응답 흉내)로 진짜 화면을 연다. 업체 60곳 · 업무 일기 3,200줄.
 *
 *   L1 앱을 열면 업체는 한 번 · 일기는 끝까지(1,000줄에서 끊기지 않음) · 등급과 작업공간을 나란히 묻는다
 *   L2 업체 · 일정 · 오늘로 옮겨 다녀도 처음부터 다시 받지 않는다(그 뒤 바뀐 줄만)
 *   L3 할 일을 하나 적으면 바로 보이고 · 일기 전체를 다시 받지 않는다
 *   L4 다른 기기에서 고친 업체 이름 · 적은 할 일이 다음 화면에 보인다
 *   L5 다른 기기에서 지운 업체 · 할 일은 사라진다(수가 안 맞으면 처음부터)
 *   L6 못 읽으면 들고 있던 것으로 답하지 않고 그렇다고 한다 → [다시 불러오기]
 *   L7 업체 기록을 고쳐 저장 → 다른 화면에서도 고친 값
 *   L8 화면 오류 0
 *
 *   node e2e/reread-cloud.mjs     (dist-qa-reread 로 따로 빌드하고 4552 에 띄운다)
 */
import { chromium } from 'playwright'
import { spawn, execSync } from 'node:child_process'

const REF = 'qaproject'
const PORT = 4552
const BASE = `http://localhost:${PORT}`
const OUT = 'dist-qa-reread'
let pass = 0
let fail = 0
const check = (name, ok, detail) => {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`.slice(0, 600)}`)
}
if (!process.env.REREAD_KEEP)
  execSync(`npx vite build --outDir ${OUT} --emptyOutDir`, { stdio: 'ignore', env: { ...process.env, VITE_DATA_MODE: 'supabase', VITE_SUPABASE_URL: `https://${REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'qa-anon-key' } })
const server = spawn('npx', ['vite', 'preview', '--outDir', OUT, '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true })
const stop = () => {
  try {
    process.kill(-server.pid)
  } catch {
    /* 이미 꺼짐 */
  }
}
for (let i = 0; i < 60; i += 1) {
  try {
    if ((await fetch(BASE)).ok) break
  } catch {
    /* 아직 */
  }
  await new Promise((r) => setTimeout(r, 250))
}

const WS = '11111111-1111-4111-8111-111111111111'
const OWNER = '00000000-0000-4000-8000-000000000001'
const session = {
  access_token: 'qa.' + Buffer.from(JSON.stringify({ sub: OWNER, role: 'authenticated', exp: 4102444800 })).toString('base64url') + '.sig',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4102444800,
  refresh_token: 'qa-refresh',
  user: { id: OWNER, aud: 'authenticated', role: 'authenticated', email: 'owner-test@miraeailab.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
}
const TODAY = '2027-01-04'
/** 서버 시계 — 쓸 때마다 조금씩 */
let tick = Date.parse('2027-01-04T00:30:00Z')
const now = () => new Date((tick += 1000)).toISOString()
const day = (n) => new Date(Date.parse('2026-01-02T01:00:00Z') + n * 86_400_000).toISOString()
const PAD = '업무 메모 '.repeat(120)
const clients = Array.from({ length: 60 }, (_, i) => ({
  id: `cli_${i}`,
  workspace_id: WS,
  company_name: `${['한솔', '두리', '가온', '나래', '다움', '라온'][i % 6]}산업 ${i}호`,
  status: 'active',
  next_action: '',
  next_action_due_date: null,
  created_at: day(i),
  updated_at: day(i),
  payload: { representativeName: '김대표', contractStage: 'signed', notes: [{ id: `n${i}`, text: PAD, pinned: false, createdAt: day(i), updatedAt: day(i) }] },
}))
let journal = Array.from({ length: 3200 }, (_, i) => ({
  id: `00000000-0000-4000-9000-${String((i * 7919) % 3200).padStart(12, '0')}`,
  workspace_id: WS,
  owner_id: OWNER,
  entry_date: day(Math.floor(i / 9)).slice(0, 10),
  entry_type: 'call',
  content: i === 0 ? '가장 오래된 통화 기록 도라지' : `통화 ${i} — 다음 달에 다시 이야기하기로 함`,
  client_id: i === 0 ? 'cli_7' : `cli_${i % 60}`,
  project_id: null,
  service_key: null,
  due_date: null,
  pinned: false,
  completed: false,
  completed_at: null,
  created_at: day(Math.floor(i / 9)),
  updated_at: day(Math.floor(i / 9)),
}))
const TABLES = { operations_clients: () => clients, ops_journal_entries: () => journal }
/** [표, 방법, 돌려준 글자 수, 때] */
let log = []
let broken = false
const browser = await chromium.launch()
const errors = []
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', hasTouch: true, isMobile: true })
await ctx.addInitScript(([ref, s, ws]) => {
  localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s))
  localStorage.setItem('axmvp.active_workspace', ws)
  localStorage.setItem('axmvp.onboarding.prefs', '{"tutorialVersion":99,"autoShowEnabled":false,"snoozedUntilDate":"2099-12-31"}')
}, [REF, session, WS])
await ctx.route(`https://${REF}.supabase.co/**`, async (route) => {
  const req = route.request()
  const url = new URL(req.url())
  const name = url.pathname.replace('/rest/v1/', '')
  const m = req.method()
  const q = url.searchParams
  const began = Date.now()
  const head = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' }
  const answer = (body, more = {}, status = 200) => {
    const text = JSON.stringify(body)
    log.push([name, m, text.length, began])
    return route.fulfill({ status, contentType: 'application/json', body: text, headers: { ...head, ...more } })
  }
  await new Promise((r) => setTimeout(r, 40))
  if (url.pathname.endsWith('/auth/v1/token')) return answer(session)
  if (url.pathname.endsWith('/auth/v1/user')) return answer(session.user)
  if (name === 'rpc/my_os_access') return answer('full')
  if (name === 'workspace_members') return answer([{ workspace_id: WS, user_id: OWNER, role: 'owner', workspaces: { id: WS, name: '미래AI랩', owner_id: OWNER, created_at: '2026-01-01T00:00:00Z' } }])
  const table = TABLES[name]
  if (!table) return answer([])
  if (broken) return route.abort('connectionfailed')
  const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
  const eq = (k) => q.get(k)?.replace(/^eq\./, '')
  let list = table()
  for (const k of ['id', 'client_id']) if (q.get(k)?.startsWith('eq.')) list = list.filter((r) => r[k] === eq(k))
  if (m === 'POST') {
    const made = [].concat(JSON.parse(req.postData())).map((r) => ({ created_at: now(), completed_at: null, ...r, updated_at: now() }))
    journal = [...made, ...journal]
    return answer(single ? made[0] : made, {}, 201)
  }
  if (m === 'PATCH') {
    const at = eq('updated_at')
    if (at) list = list.filter((r) => Date.parse(r.updated_at) === Date.parse(at))
    for (const r of list) Object.assign(r, JSON.parse(req.postData()), { updated_at: now() })
    return answer(single ? (list[0] ?? null) : list)
  }
  const since = q.get('updated_at')?.replace(/^gte\./, '')
  if (since) list = list.filter((r) => Date.parse(r.updated_at) >= Date.parse(since))
  if ((q.get('order') ?? '').startsWith('id')) list = [...list].sort((a, b) => (a.id < b.id ? -1 : 1))
  if (q.get('id')?.startsWith('gt.')) list = list.filter((r) => r.id > q.get('id').slice(3))
  const total = list.length
  const from = Number(q.get('offset') ?? 0)
  list = list.slice(from, from + Math.min(Number(q.get('limit') ?? 1000), 1000))
  return answer(single ? (list[0] ?? null) : m === 'HEAD' ? [] : list, { 'content-range': `${from}-${from + list.length - 1}/${total}` })
})
const page = await ctx.newPage()
page.setDefaultTimeout(15000)
page.on('pageerror', (e) => errors.push(String(e)))
await page.clock.setSystemTime(new Date(`${TODAY}T09:40:00+09:00`))
/** 그 일이 끝나고 요청이 멎을 때까지 */
const after = async (fn, seen) => {
  log = []
  await fn()
  if (seen) await page.getByText(seen).first().waitFor({ timeout: 30000 })
  for (let n = -1; n !== log.length; ) {
    n = log.length
    await page.waitForTimeout(500)
  }
  const of = (t) => log.filter((x) => x[0] === t && /GET|HEAD/.test(x[1]))
  const kb = (t) => Math.round(of(t).reduce((a, x) => a + x[2], 0) / 1024)
  return { clients: of('operations_clients').length, clientsKb: kb('operations_clients'), journalKb: kb('ops_journal_entries'), journal: of('ops_journal_entries').length }
}
const go = (to) =>
  page.evaluate((h) => {
    history.pushState({}, '', h)
    dispatchEvent(new PopStateEvent('popstate'))
  }, to)
const main = () => page.locator('main').innerText()

try {
  const allClients = Math.round(JSON.stringify(clients).length / 1024)
  const allJournal = Math.round(JSON.stringify(journal).length / 1024)
  let r = await after(() => page.goto(BASE, { waitUntil: 'commit' }), /오늘 할 일/)
  const began = (n) => log.find((x) => x[0] === n)?.[3] ?? 0
  check('L1 앱을 열면 업체는 한 번 · 일기는 끝까지 한 벌 · 등급과 작업공간을 나란히', r.clients === 1 && r.journalKb >= allJournal * 0.98 && r.journalKb < allJournal * 1.1 && Math.abs(began('rpc/my_os_access') - began('workspace_members')) < 35, [r, allClients, allJournal])
  r = await after(() => go('/ops/clients/cli_7'))
  check(`L2 업체 열기 — 업체 전체(${allClients}KB)를 다시 받지 않는다`, (await main()).includes('나래산업') === false && (await main()).includes('두리산업 7호') && r.clientsKb < allClients * 0.1, r)
  r = await after(() => go('/ops/clients/cli_7?tab=journal'))
  check(`L2b 업무 일기 탭 — 일기 전체(${allJournal}KB)를 다시 받지 않는다 · 1년 전 기록도 있다`, r.journalKb < allJournal * 0.1, r)
  r = await after(() => go('/ops/calendar'))
  check('L2c 일정', r.clientsKb < allClients * 0.1 && r.journalKb < allJournal * 0.1, r)
  await after(() => go('/'))

  // L3 할 일 하나
  await page.getByRole('button', { name: '할 일 적기' }).first().click()
  await page.getByLabel('할 일 내용', { exact: true }).first().fill('도라지 견적서 보내기')
  r = await after(() => page.keyboard.press('Enter'))
  check('L3 할 일을 적으면 바로 보이고 · 일기 전체를 다시 받지 않는다', (await main()).includes('도라지 견적서 보내기') && journal.length === 3201 && r.journalKb < allJournal * 0.1, [r, journal.length])

  // L4 다른 기기
  Object.assign(clients[3], { company_name: '휴대폰에서 바꾼 이름', updated_at: now() })
  journal.push({ ...journal[5], id: 'ffffffff-0000-4000-9000-000000000001', entry_type: 'follow_up', entry_date: TODAY, due_date: TODAY, content: '휴대폰에서 적은 할 일', client_id: null, completed: false, created_at: now(), updated_at: now() })
  await after(() => go('/ops/clients'))
  const hub = await main()
  await after(() => go('/'))
  check('L4 다른 기기에서 고친 업체 이름 · 적은 할 일이 다음 화면에', hub.includes('휴대폰에서 바꾼 이름') && (await main()).includes('휴대폰에서 적은 할 일'))

  // L5 다른 기기에서 지움
  clients.splice(3, 1)
  journal = journal.filter((e) => !e.content.includes('휴대폰에서 적은'))
  await after(() => go('/ops/clients'))
  const hub2 = await main()
  await after(() => go('/'))
  check('L5 다른 기기에서 지운 업체 · 할 일은 사라진다', !hub2.includes('휴대폰에서 바꾼 이름') && !(await main()).includes('휴대폰에서 적은 할 일'))

  // L7 이 창에서 고친 업체
  const openInfo = async () => {
    await after(() => go('/ops/clients/cli_9?tab=overview'), '나래산업 9호')
    const toggle = page.getByRole('button', { name: /업체 정보 수정/ }).first()
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
    return page.getByLabel('담당자 이름')
  }
  const field = await openInfo()
  const before = clients.find((c) => c.id === 'cli_9').updated_at
  await after(async () => {
    await field.fill('고친 담당자')
    await page.waitForTimeout(1200)
  })
  const row = clients.find((c) => c.id === 'cli_9')
  await after(() => go('/ops/clients'))
  const back = await (await openInfo()).inputValue()
  check('L7 업체 기록을 고치면 저장되고 · 다른 화면에 갔다 와도 고친 값', row.updated_at !== before && row.payload.contactName === '고친 담당자' && back === '고친 담당자', [row.updated_at !== before, row.payload.contactName, back])

  // L6 못 읽음
  broken = true
  await go('/ops/calendar')
  // 읽기 도구가 몇 번 더 물어본 뒤에야 못 읽었다고 한다
  await page.getByText(/불러오지 못했/).first().waitFor({ timeout: 40000 }).catch(() => undefined)
  const cal = await main()
  broken = false
  check('L6 못 읽으면 그렇다고 한다', /불러오지 못했|다시 불러오기/.test(cal), cal.replace(/\s+/g, ' ').slice(0, 300))
  const again = page.getByRole('button', { name: /다시 불러오기/ }).first()
  if (await again.count()) await after(() => again.click())
  check('L6b 다시 부르면 돌아온다', !/불러오지 못했/.test(await main()))
  check('L8 화면 오류 0', errors.length === 0, errors)
} catch (e) {
  fail += 1
  console.log('FAIL  도는 중 멈춤 —', String(e).slice(0, 600))
  await page.screenshot({ path: 'e2e/.tmp/reread-fail.png' }).catch(() => undefined)
} finally {
  await browser.close()
  stop()
}
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
