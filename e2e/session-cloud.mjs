/**
 * 로그인 · 작업공간 — 클라우드 시험 (D-223). Supabase 응답을 흉내 내고 진짜 화면을 연다.
 *
 *   1 탭을 다시 볼 때(라이브러리가 '로그인됨' 신호를 다시 보냄) — 다른 탭이 고른 작업공간(팀장)으로 이 탭이 옮겨 가지 않는다 ·
 *     그 사이 권한 확인이 실패해도 쓰던 화면이 '연결에 실패했습니다' 로 덮이지 않는다
 *   2 [최은혜 팀장] 을 눌렀다가 '이 페이지를 나가시겠습니까?' 에서 취소 → 화면도 저장도 대표 작업공간 그대로
 *   3 팀장 화면 — 팀장님이 이름을 저장하지 않았으면(서버 'Pilot') 사이드바 · 머리줄에 'Pilot' 대신 '팀장님'
 *   4 초대 링크(/join/코드)로 왔다가 로그인한 사람 → 그 초대 화면으로(예전: 홈)
 *
 *   node e2e/session-cloud.mjs            (dist-qa-session 으로 따로 빌드하고 4537 에 띄운다)
 */
import { chromium } from 'playwright'
import { spawn, execSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const REF = 'qaproject'
const PORT = 4537
const BASE = `http://localhost:${PORT}`
const OUT = 'dist-qa-session'
const CRETOP = readFileSync(new URL('./fixtures/cretop-company.txt', import.meta.url), 'utf8')
const SHOTS = process.env.SHOTS ?? join(tmpdir(), 'shots-session-cloud')
mkdirSync(SHOTS, { recursive: true })
let pass = 0
let fail = 0
function check(name, ok, detail) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail)}`)
}

execSync(`npx vite build --outDir ${OUT} --emptyOutDir`, {
  stdio: 'ignore',
  env: { ...process.env, VITE_DATA_MODE: 'supabase', VITE_SUPABASE_URL: `https://${REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'qa-anon' },
})
const server = spawn('npx', ['vite', 'preview', '--outDir', OUT, '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true })
const stop = () => {
  try {
    process.kill(-server.pid)
  } catch {
    /* 이미 꺼짐 */
  }
}
for (let i = 0; i < 40; i += 1) {
  try {
    const r = await fetch(BASE)
    if (r.ok) break
  } catch {
    /* 아직 */
  }
  await new Promise((r) => setTimeout(r, 250))
}

const WS = '11111111-1111-4111-8111-111111111111'
const WS2 = '22222222-2222-4222-8222-222222222222'
const OWNER = '00000000-0000-4000-8000-000000000001'
const PILOT = '00000000-0000-4000-8000-000000000002'
const C1 = '33333333-3333-4333-8333-333333333333'
const clientRow = () => ({ id: C1, workspace_id: WS, company_name: '한솔테크', status: 'active', next_action: '', next_action_due_date: null, payload: { representativeName: '박정민' }, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' })
const session = {
  access_token: 'qa.' + Buffer.from(JSON.stringify({ sub: OWNER, role: 'authenticated', exp: 4102444800 })).toString('base64url') + '.sig',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4102444800,
  refresh_token: 'qa-refresh',
  user: { id: OWNER, aud: 'authenticated', role: 'authenticated', email: 'owner-test@miraeailab.com', app_metadata: {}, user_metadata: { name: '김상호' }, created_at: '2026-01-01T00:00:00Z' },
}
const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
const ONBOARD = '{"tutorialVersion":1,"autoShowEnabled":false,"firstSeenAt":"2026-01-01T00:00:00.000Z","lastShownDate":"2099-01-01","snoozedUntilDate":"2099-12-31","completedChapterIds":["system"],"lastOpenedChapterId":"system","selectedLearningPath":"ax","guideMode":"core","updatedAt":"2026-01-01T00:00:00.000Z"}'

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })

/** o.ws: 처음 고른 작업공간 · o.accessDown: true 인 동안 권한 확인 500 */
async function open(o) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
  await ctx.addInitScript(([ref, s, ws, onboard]) => {
    if (!sessionStorage.getItem('qa.inited')) {
      localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s))
      localStorage.setItem('axmvp.active_workspace', ws)
      localStorage.setItem('axmvp.onboarding.prefs', onboard)
      sessionStorage.setItem('qa.inited', '1')
    }
  }, [REF, session, o.ws, ONBOARD])
  const seen = { access: 0, user: 0, ws: [] }
  await ctx.route(`https://${REF}.supabase.co/**`, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = decodeURIComponent(url.pathname)
    // 어느 작업공간을 읽는지 — 표 이름과 상관없이 workspace_id=eq.… 를 모은다
    const w = (url.searchParams.get('workspace_id') ?? '').replace(/^eq\./, '')
    if (path.includes('/rest/v1/') && w) seen.ws.push(w)
    if (path.endsWith('/auth/v1/token')) return route.fulfill(json(session))
    if (path.endsWith('/auth/v1/user')) {
      seen.user += 1
      return route.fulfill(json(session.user))
    }
    if (path.endsWith('/rest/v1/rpc/my_os_access')) {
      seen.access += 1
      if (o.accessDown) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'upstream connect error' }) })
      return route.fulfill(json('full'))
    }
    if (path.endsWith('/rest/v1/rpc/my_pilot_views')) return route.fulfill(json([{ workspace_id: WS2, workspace_name: '팀장 작업공간', person_name: 'Pilot', person_title: '' }]))
    if (path.endsWith('/rest/v1/rpc/my_capabilities')) return route.fulfill(json([]))
    if (path.includes('/rest/v1/workspace_members')) {
      return route.fulfill(json([
        { workspace_id: WS, user_id: OWNER, role: 'owner', workspaces: { id: WS, name: '미래AI랩', owner_id: OWNER, created_at: '2026-01-01T00:00:00Z' } },
        { workspace_id: WS2, user_id: OWNER, role: 'admin', workspaces: { id: WS2, name: '팀장 작업공간', owner_id: PILOT, created_at: '2026-02-01T00:00:00Z' } },
      ]))
    }
    if (path.includes('/rest/v1/workspaces')) return route.fulfill(json([{ id: WS, name: '미래AI랩', owner_id: OWNER, created_at: '2026-01-01T00:00:00Z' }]))
    if (path.includes('/rest/v1/operations_clients') && req.method() === 'POST') seen.made = (seen.made ?? 0) + 1
    if (path.includes('/rest/v1/operations_clients') && o.slow) await new Promise((r) => setTimeout(r, o.slow))
    if (path.includes('/rest/v1/module_data') && o.rowsDown) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'boom' }) })
    if (path.includes('/rest/v1/ops_journal_entries') && o.journalDown) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'boom' }) })
    if (path.includes('/rest/v1/operations_clients') && o.dataDown) return route.fulfill({ status: o.downStatus ?? 503, contentType: 'application/json', body: JSON.stringify({ message: 'upstream connect error' }) })
    if (path.includes('/rest/v1/operations_clients') && req.method() === 'GET' && o.clients) return route.fulfill(json(o.clients))
    if (path.endsWith('/rest/v1/rpc/upload_link_inbox')) return route.fulfill(json(o.uploads ?? []))
    return route.fulfill(json([]))
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  return { ctx, page, errors, seen }
}
const toggleVisibility = (page) =>
  page.evaluate(async () => {
    const set = (v) => {
      Object.defineProperty(document, 'visibilityState', { value: v, configurable: true })
      Object.defineProperty(document, 'hidden', { value: v === 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    set('hidden')
    await new Promise((r) => setTimeout(r, 300))
    set('visible')
  })
/** 새로 열지 않고 이 탭 안에서 다른 화면으로 */
const go = async (page, path) => {
  await page.evaluate((p) => {
    history.pushState({}, '', p)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
  await page.waitForTimeout(1200)
}
const ready = (page) => page.locator('aside').first().waitFor({ timeout: 20000 }).catch(() => {})

try {
  /* ---------- 1 탭을 다시 볼 때 ---------- */
  {
    const o = { ws: WS, accessDown: false }
    const { ctx, page, errors, seen } = await open(o)
    await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
    await ready(page)
    await page.waitForTimeout(800)
    const accessBefore = seen.access
    // 다른 탭에서 [최은혜 팀장] 을 누른 것처럼 — 고른 작업공간이 팀장 쪽으로 바뀌고, 권한 확인도 잠깐 끊긴다
    await page.evaluate((ws2) => localStorage.setItem('axmvp.active_workspace', ws2), WS2)
    o.accessDown = true
    await toggleVisibility(page)
    // 다른 탭이 열리거나 토큰을 새로 받으면 라이브러리가 탭끼리 '로그인됨' 을 알린다 — 그 알림을 그대로 흉내
    await page.evaluate(([ref, s]) => new BroadcastChannel(`sb-${ref}-auth-token`).postMessage({ event: 'SIGNED_IN', session: s }), [REF, session])
    await page.waitForTimeout(2500)
    const body = (await page.locator('body').innerText()) ?? ''
    check('D-223 1 다시 볼 때 시작 확인을 처음부터 다시 돌리지 않음(권한 확인 요청 늘지 않음)', seen.access === accessBefore, { accessBefore, after: seen.access })
    check('D-223 1 권한 확인이 끊겨도 쓰던 화면 그대로(연결 실패 화면으로 덮이지 않음 · 사이드바 있음)', !body.includes('연결에 실패') && !body.includes('작업공간 정보를 불러오지 못했습니다') && (await page.locator('aside').count()) > 0, body.slice(0, 160))
    await page.screenshot({ path: join(SHOTS, 'd223-after-signal.png') })
    check('D-223 1 다른 탭이 팀장 작업공간을 골라도 이 탭은 대표 화면(팀장 화면 띠 없음)', (await page.getByTestId('viewing-pilot').count()) === 0)
    // 이 탭 안에서 다른 화면으로 갔다 오면 → 읽는 작업공간도 그대로
    seen.ws.length = 0
    await go(page, '/money')
    await go(page, '/ops/clients/new')
    check('D-223 1 그 뒤 이 탭에서 읽는 자료도 대표 작업공간(팀장 작업공간을 읽지 않음)', seen.ws.length > 0 && seen.ws.every((w) => w === WS), [...new Set(seen.ws)])
    check('D-223 1 JS 오류 없음', errors.length === 0, errors)
    await ctx.close()
  }

  /* ---------- 1b 처음 읽기에 실패한 화면 — '업체가 없습니다 · 0원' 이라고 하지 않는다(D-1068) ---------- */
  {
    const EMPTY = /등록된 업체가 없습니다|첫 업체 등록|아직 영업 중인 업체가 없습니다|지금 확인할 것이 없습니다|새 고객 요청이 없습니다|기록된 업무가 없습니다|남는 돈|업체를 찾을 수 없습니다|삭제된 업체|미팅을 준비할 업체가 없습니다|제안할 업체가 없습니다/
    const PAGES = [['/ops/calendar', '일정'], ['/', '오늘'], ['/ops/clients', '고객 관리'], ['/sales/board', '영업 관리'], ['/money', '매출 · 비용'], ['/ops/decide', '확인할 것'], ['/ops/inbox', '잠재고객 상담신청'], ['/journal', '업무 일기'], ['/sales/meeting', '미팅 준비'], ['/sales/proposal', '상품 · 제안'], [`/ops/clients/${C1}`, '업체 화면']]
    for (const [path, name] of PAGES) {
      const o = { ws: WS, accessDown: false, dataDown: true, clients: [clientRow()] }
      const { ctx, page, errors } = await open(o)
      await page.goto(BASE + path, { waitUntil: 'networkidle' })
      await ready(page)
      const panel = page.getByTestId('load-failed')
      await panel.waitFor({ timeout: 25000 }).catch(() => {})
      const t = (await page.locator('main').first().innerText()).replace(/\s+/g, ' ')
      check(`못 읽음 ${name} — '지금은 불러오지 못했어요 · 지워진 게 아니에요' · 없다고 하지 않음`, (await panel.count()) === 1 && t.includes('지워진 게 아니에요') && !EMPTY.test(t), t.slice(0, 200))
      if (path === '/' || path === '/ops/clients') await page.screenshot({ path: join(SHOTS, `load-failed-${path === '/' ? 'today' : 'clients'}.png`) })
      o.dataDown = false
      await page.getByTestId('load-failed-retry').click()
      await panel.waitFor({ state: 'detached', timeout: 25000 }).catch(() => {})
      await page.waitForTimeout(800)
      const after = (await page.locator('main').first().innerText()).replace(/\s+/g, ' ')
      check(`못 읽음 ${name} — [다시 불러오기] → 원래 화면(업체가 있으니 '없습니다' 0)`, (await panel.count()) === 0 && !/등록된 업체가 없습니다|업체를 찾을 수 없습니다/.test(after) && (!['/ops/clients', `/ops/clients/${C1}`].includes(path) || after.includes('한솔테크')), after.slice(0, 200))
      check(`못 읽음 ${name} — JS 오류 없음`, errors.length === 0, errors)
      await ctx.close()
    }
    // 휴대폰 · 인터넷이 돌아오면 저절로
    const o = { ws: WS, accessDown: false, dataDown: true, clients: [clientRow()] }
    const { ctx, page } = await open(o)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
    await page.getByTestId('load-failed').waitFor({ timeout: 25000 }).catch(() => {})
    const box = await page.getByTestId('load-failed-retry').boundingBox()
    check('못 읽음 390 — 넘침 0 · 단추 40px 이상', Boolean(box && box.height >= 40) && (await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)), box)
    await page.screenshot({ path: join(SHOTS, 'load-failed-390.png') })
    o.dataDown = false
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await page.getByTestId('load-failed').waitFor({ state: 'detached', timeout: 25000 }).catch(() => {})
    check('못 읽음 — 인터넷이 돌아오면 누르지 않아도 다시 읽음', (await page.getByTestId('load-failed').count()) === 0 && (await page.locator('main').first().innerText()).includes('한솔테크'))
    await ctx.close()
  }

  /* ---------- 1b-2 모듈 · 옆 목록 · 읽는 중(D-1069) — 못 읽은 것도, 아직 읽는 중인 것도 '없음' 이 아니다 ---------- */
  {
    const NONE = /아직 업체가 없습니다|등록한 업체가 없어요|(?<!상담 중인 )업체가 없어요|등록된 업체가 없습니다|연락할 곳이 없는 주제|이 업체에 대한 기록이 없습니다|0건/
    const small = async (path, name, opt = {}) => {
      const o = { ws: WS, accessDown: false, dataDown: true, downStatus: 500, clients: [clientRow()], ...opt }
      const { ctx, page, errors } = await open(o)
      await page.goto(BASE + path, { waitUntil: 'networkidle' })
      await ready(page)
      const any = page.locator('[data-testid="clients-missed"], [data-testid="load-failed"]')
      await any.first().waitFor({ timeout: 20000 }).catch(() => {})
      const t = (await page.locator('main').first().innerText()).replace(/\s+/g, ' ')
      check(`못 읽음 ${name} — 불러오지 못했다고 말함 · '업체가 없다' 고 하지 않음`, (await any.count()) >= 1 && !NONE.test(t), t.slice(0, 220))
      if (opt.shot) await page.screenshot({ path: join(SHOTS, `missed-${opt.shot}.png`) })
      Object.assign(o, { dataDown: false, rowsDown: false, journalDown: false })
      await page.locator('[data-testid="clients-missed-retry"], [data-testid="load-failed-retry"]').first().click().catch(() => {})
      await any.first().waitFor({ state: 'detached', timeout: 20000 }).catch(() => {})
      await page.waitForTimeout(500)
      check(`못 읽음 ${name} — [다시 불러오기] 한 번으로 모두 읽힘 · 오류 0`, (await any.count()) === 0 && errors.length === 0, [await any.count(), errors])
      await ctx.close()
    }
    const jobs = [
      () => small('/tools/policy-funding', '정책자금 첫 화면', { shot: 'policy' }),
      () => small('/tools/employment', '고용지원금 첫 화면'),
      () => small('/tools/employment/companies', '고용지원금 직원 목록 · 모듈 기록', { dataDown: false, rowsDown: true }),
      () => small('/tools/policy-funding/customers', '정책자금 상담 명단 · 모듈 기록', { dataDown: false, rowsDown: true, shot: 'rows' }),
      () => small('/tools/labcare', '연구소 · 모듈 기록', { dataDown: false, rowsDown: true }),
      () => small('/tools/content', '홍보 글 첫 화면'),
      () => small('/tools/cert-os', '기업인증 첫 화면'),
      () => small('/patent-venture/plan', '벤처 사업계획서 고르기'),
      () => small('/sales/strategy', '영업 전략'),
      () => small(`/ops/clients/${C1}?tab=journal`, '업체 화면 업무 일기', { dataDown: false, journalDown: true, shot: 'journal-tab' }),
    ]
    const lane = async () => {
      while (jobs.length) await jobs.shift()()
    }
    await Promise.all([lane(), lane(), lane()])

    // 크레탑 → 잠재고객 등록 — 업체 목록을 못 읽은 채로 '없는 업체' 라고 보고 한 벌 더 만들지 않는다
    {
      const o = { ws: WS, accessDown: false, dataDown: true, downStatus: 500, clients: [clientRow()] }
      const { ctx, page, seen } = await open(o)
      await page.goto(BASE + '/tools/cretop/analyze', { waitUntil: 'networkidle' })
      await ready(page)
      await page.getByRole('button', { name: '텍스트 붙여넣기' }).click()
      await page.getByLabel('크레탑 원문').fill(CRETOP)
      await page.getByTestId('cretop-run').click()
      await page.getByTestId('cretop-to-sales').waitFor({ timeout: 20000 })
      await page.getByTestId('cretop-to-sales').click()
      await page.getByText('업체 목록을 지금은 읽지 못해 멈췄어요').first().waitFor({ timeout: 20000 }).catch(() => {})
      const said = await page.getByText('업체 목록을 지금은 읽지 못해 멈췄어요').count()
      check('크레탑 → 잠재고객 — 업체 목록을 못 읽었으면 멈추고 까닭을 말함 · 새 업체 0', said >= 1 && !seen.made, { said, made: seen.made })
      Object.assign(o, { dataDown: false })
      await page.getByTestId('cretop-to-sales').click()
      for (let i = 0; i < 60 && !seen.made; i += 1) await page.waitForTimeout(250)
      check('크레탑 → 잠재고객 — 다시 읽히면 그때 한 번만 등록', seen.made === 1, seen.made)
      await ctx.close()
    }

    // 느린 인터넷 — 읽는 동안 '첫 업체 등록' 을 먼저 보이지 않는다
    const slow = async (path, name, bad) => {
      const o = { ws: WS, accessDown: false, slow: 12000, clients: [clientRow()] }
      const { ctx, page } = await open(o)
      await page.goto(BASE + path, { waitUntil: 'domcontentloaded' })
      await ready(page)
      await page.locator('main h1').first().waitFor({ timeout: 8000 }).catch(() => {})
      await page.waitForTimeout(700)
      const t = (await page.locator('main').first().innerText()).replace(/\s+/g, ' ')
      check(`읽는 중 ${name} — 없다고 먼저 말하지 않음`, t.includes('불러오는 중') && !bad.test(t), t.slice(0, 260))
      await ctx.close()
    }
    // 오늘 대화창 — 읽는 동안 물으면 '없다' 고 답하지 않고 들고 있다가, 다 읽히면 그 말에 답한다
    const askEarly = async () => {
      const o = { ws: WS, accessDown: false, slow: 7000, clients: [clientRow()] }
      const { ctx, page } = await open(o)
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
      await ready(page)
      const box = page.getByTestId('home-ask-input')
      await box.waitFor({ timeout: 8000 })
      await box.fill('우리 고객 몇 곳이야')
      await box.press('Enter')
      const heldShown = await page.getByTestId('home-ask-held').waitFor({ timeout: 4000 }).then(() => true, () => false)
      const early = await page.locator('main').first().innerText()
      await page.getByTestId('home-ask-held').waitFor({ state: 'detached', timeout: 20000 }).catch(() => {})
      await page.waitForTimeout(900)
      const later = (await page.locator('main').first().innerText()).replace(/\s+/g, ' ')
      check("오늘 대화창 — 읽는 동안 물으면 '읽는 중' · 다 읽히면 그 말에 바로 답함(1곳)", heldShown && !/0곳/.test(early) && /1곳/.test(later) && (await box.inputValue()) === '', { heldShown, early: early.match(/.{20}0곳.{20}/)?.[0], later: later.match(/.{0,40}고객 전체.{40}|.{20}1곳.{20}/)?.[0] })
      await ctx.close()
    }
    await Promise.all([
      askEarly(),
      slow('/ops/clients', '고객 관리', /등록된 업체가 없습니다|첫 업체 등록/),
      slow('/', '오늘', /2주 안에 잡힌 마감 · 약속 없음/),
      slow('/money', '매출 · 비용', /받을 돈이 아직 없어요|0원/),
      slow('/sales/strategy', '영업 전략', /연락할 곳이 없는 주제/),
    ])
  }

  /* ---------- 1c 종 — 못 읽은 것을 '없음' 이라고 하지 않는다 · 열 때 새로 센다 ---------- */
  {
    const o = { ws: WS, accessDown: false, dataDown: true }
    const { ctx, page, errors } = await open(o)
    await page.goto(BASE + '/marketing', { waitUntil: 'networkidle' })
    await ready(page)
    const bell = page.locator('header button[aria-expanded]').filter({ has: page.locator('svg.lucide-bell') })
    await page.getByRole('button', { name: '챙길 것을 확인하지 못했어요' }).waitFor({ timeout: 40000 }).catch(() => {})
    await bell.click()
    const down = await page.locator('header').innerText()
    check("종 1 업체를 못 읽었으면 '지금은 다 확인하지 못했어요' — '없습니다' 라고 하지 않음", down.includes('지금은 다 확인하지 못했어요') && !down.includes('없습니다'), down.slice(-160))
    await page.screenshot({ path: join(SHOTS, 'bell-missed.png') })
    o.dataDown = false
    await page.getByTestId('bell-missed').getByRole('button', { name: '다시 보기' }).click()
    await page.getByText('급한 경고와 새 상담신청이 없습니다.').waitFor({ timeout: 10000 }).catch(() => {})
    check('종 2 [다시 보기] → 읽히면 없다고 말함 · 못 읽었다는 줄은 사라짐', (await page.getByText('급한 경고와 새 상담신청이 없습니다.').count()) === 1 && (await page.getByTestId('bell-missed').count()) === 0)
    await bell.click()
    o.uploads = [{ clientId: 'c1', waiting: 2 }]
    await page.waitForTimeout(5300)
    await bell.click()
    await page.getByTestId('bell-uploads').waitFor({ timeout: 8000 }).catch(() => {})
    check('종 3 창을 켜 둔 채 그 사이 올라온 서류 → 종을 열면 보임(창을 떠났다 오지 않아도)', (await page.getByTestId('bell-uploads').count()) === 1)
    check('종 4 JS 오류 없음', errors.length === 0, errors)
    // 오른쪽 대화 판이 열린 화면(마케팅)에서 머리줄 목록이 판 밑으로 들어가지 않는다
    await page.keyboard.press('Escape')
    const hidden = []
    let opened = 0
    const menus = page.locator('header button[aria-expanded]:visible')
    for (let i = 0; i < (await menus.count()); i += 1) {
      const name = (await menus.nth(i).getAttribute('aria-label')) || (await menus.nth(i).innerText()).slice(0, 20)
      await menus.nth(i).click()
      await page.waitForTimeout(150)
      const r = await menus.nth(i).evaluate((b) => {
        const box = [...b.parentElement.querySelectorAll('div')].find((d) => getComputedStyle(d).position === 'absolute' && d.offsetHeight > 40)
        if (!box) return null
        const q = box.getBoundingClientRect()
        return [0.05, 0.5, 0.95].every((x) => [0.1, 0.5, 0.9].every((y) => box.contains(document.elementFromPoint(q.left + q.width * x, q.top + q.height * y))))
      })
      if (r !== null) opened += 1
      if (r === false) hidden.push(name)
      if (i === 0 || /챙길/.test(name)) await page.screenshot({ path: join(SHOTS, `header-menu-${i}.png`) })
      await page.keyboard.press('Escape')
      await page.waitForTimeout(100)
    }
    check('머리줄 목록 — 오른쪽 대화 판이 열려 있어도 모두 판 위에(종 · 이름 · 보기 · 작업공간)', opened >= 3 && hidden.length === 0 && (await page.getByTestId('side-dock').count()) === 1, { opened, hidden })
    await ctx.close()
  }

  /* ---------- 1b 권한 확인이 멀쩡해도 — 다른 탭이 고른 팀장 작업공간으로 조용히 옮겨 가지 않는다 ---------- */
  {
    const { ctx, page, errors, seen } = await open({ ws: WS, accessDown: false })
    await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
    await ready(page)
    await page.waitForTimeout(800)
    await page.evaluate((ws2) => localStorage.setItem('axmvp.active_workspace', ws2), WS2)
    await page.evaluate(([ref, s]) => new BroadcastChannel(`sb-${ref}-auth-token`).postMessage({ event: 'SIGNED_IN', session: s }), [REF, session])
    await page.waitForTimeout(2000)
    seen.ws.length = 0
    await go(page, '/money')
    check('D-223 1b 다른 탭이 팀장 작업공간을 고른 뒤 신호가 와도 — 팀장 화면 띠 없음 · 이 탭은 대표 자료만 읽음(예전: 새로 열지 않은 채 팀장 작업공간으로)', (await page.getByTestId('viewing-pilot').count()) === 0 && seen.ws.length > 0 && seen.ws.every((w) => w === WS), [...new Set(seen.ws)])
    check('D-223 1b JS 오류 없음', errors.length === 0, errors)
    await ctx.close()
  }

  /* ---------- 2 [최은혜 팀장] → '나가시겠습니까?' 에서 취소 ---------- */
  {
    const { ctx, page, errors, seen } = await open({ ws: WS })
    // D-296 대표 ↔ 팀장 전환은 설정 › 계정 · 보기에서만(머리줄 단추는 없앴다)
    await page.goto(BASE + '/settings', { waitUntil: 'networkidle' })
    await ready(page)
    await page.waitForTimeout(800)
    // 저장하지 않은 글이 있는 화면처럼
    await page.evaluate(() => window.addEventListener('beforeunload', (e) => { e.preventDefault(); e.returnValue = '' }))
    await page.locator('body').click({ position: { x: 700, y: 400 } })
    let asked = 0
    page.on('dialog', (d) => {
      asked += 1
      void d.dismiss()
    })
    if ((await page.getByTestId('settings-view-as').first().getAttribute('data-open')) !== '1') await page.getByTestId('settings-view-as-toggle').first().click() // D-692 보는 화면 줄이 접혀 있으면 펼친다
    await page.locator('[data-testid="settings-view-as"] [data-testid="view-as-switch"] [data-view="pilot"]').first().click()
    await page.waitForTimeout(1500)
    seen.ws.length = 0
    await go(page, '/money')
    await go(page, '/ops/clients/new')
    check('D-223 2 [최은혜 팀장] → 나가기 확인 창이 떴고 [취소]', asked >= 1, asked)
    check('D-223 2 취소하면 이 화면은 대표 작업공간 그대로(팀장 화면 띠 없음 · 읽는 자료도 대표 쪽)', (await page.getByTestId('viewing-pilot').count()) === 0 && seen.ws.length > 0 && seen.ws.every((w) => w === WS), [...new Set(seen.ws)])
    check('D-223 2 JS 오류 없음', errors.length === 0, errors)
    await ctx.close()
  }

  /* ---------- 3 팀장 화면 — 이름을 저장하지 않은 팀장 ---------- */
  {
    const { ctx, page, errors } = await open({ ws: WS2 })
    await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
    await ready(page)
    await page.waitForTimeout(800)
    await page.screenshot({ path: join(SHOTS, 'd223-pilot-view-name.png') })
    const side = (await page.locator('aside').first().innerText()) ?? ''
    const head = (await page.locator('header').first().innerText()) ?? ''
    check('D-223 3 팀장 화면 — 사이드바 · 머리줄에 "Pilot" 대신 "팀장님"', !/\bPilot\b/.test(side) && !/\bPilot\b/.test(head) && (side + head).includes('팀장님'), { side: side.slice(-80), head: head.slice(0, 160) })
    check('D-223 3 JS 오류 없음', errors.length === 0, errors)
    await ctx.close()
  }

  /* ---------- 4 초대 링크로 왔다가 로그인 ---------- */
  {
    const { ctx, page, errors } = await open({ ws: WS })
    await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
    await ready(page)
    await page.evaluate(() => sessionStorage.setItem('axmvp.pending_invite', 'qa-invite-123'))
    await page.goto(BASE + '/login', { waitUntil: 'networkidle' })
    await page.waitForTimeout(1200)
    const body = (await page.locator('body').innerText()) ?? ''
    check('D-223 4 초대 링크로 왔던 사람이 로그인 화면에 오면 → 그 초대 화면(/join/코드)', page.url().endsWith('/join/qa-invite-123') && body.includes('작업공간 초대'), page.url())
    check('D-223 4 JS 오류 없음', errors.length === 0, errors)
    await ctx.close()
  }
} finally {
  await browser.close()
  stop()
}
console.log(`\nsession-cloud: ${pass} passed, ${fail} failed  (스크린샷: ${SHOTS})`)
process.exit(fail ? 1 : 0)
