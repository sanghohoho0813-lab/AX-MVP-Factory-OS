/**
 * qa:panelcloud — D-743 오른쪽 AI 도우미 대화를 모든 기기에 · 파일 넣기(클라우드 흉내 — 서버 한 벌을 PC · 휴대폰이 같이 쓴다).
 *
 *   P1 PC 고객 관리에서 AI 도우미에 물으면 → 서버 한 줄(assistant / panel · aip_<작업공간>_<사람>_<달>)에 그 물음 · 답
 *   P2 휴대폰(빈 브라우저)에서 같은 화면 AI 도우미를 열면 → [지난 대화] 에 PC 물음(AI 다시 안 부름)
 *   P3 휴대폰에서 이어 물으면 → '앞선 대화' 에 PC 에서 물은 것이 같이 감(기기를 바꿔도 이어서 묻기)
 *   P4 PC 를 새로 열면 → 휴대폰에서 물은 것도 [지난 대화] 에
 *   P5 📎 파일 넣기 → 칩 · 보내면 '넣은 파일' 칸이 맨 앞(연락처 가림 · 줄바꿈 남김) · 내 말풍선 아래 파일 이름 · 서버 기록엔 이름만(글 0)
 *   P6 서버(대화 기록 줄)가 끊긴 채 물으면 답은 보이고 → 다시 되면(새로 열기) 이 기기에만 있던 답이 서버로 올라감
 *   P7 휴대폰 390 — 📎 단추 40px 이상 · 칩 · 질문칸 옆 넘침 0 · JS 오류 0
 *
 *   node e2e/panel-cloud.mjs            (dist-qa-panel 로 따로 빌드하고 4541 에 띄운다)
 */
import { chromium } from 'playwright'
import { spawn, execSync } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'
import { openTools } from './pageTools.mjs'

const REF = 'qaproject'
const SHOTS = process.env.SHOTS ?? ''
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {})
}
const PORT = 4541
const BASE = `http://localhost:${PORT}`
const OUT = 'dist-qa-panel'
let pass = 0
let fail = 0
function check(name, ok, detail) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`)
}

if (!process.env.SKIP_BUILD) {
  execSync(`npx vite build --outDir ${OUT} --emptyOutDir`, {
    stdio: 'ignore',
    env: { ...process.env, VITE_DATA_MODE: 'supabase', VITE_SUPABASE_URL: `https://${REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'qa-anon' },
  })
}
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
const OWNER = '00000000-0000-4000-8000-000000000001'
const MONTH = new Date().toISOString().slice(0, 7)
const ROW_ID = `aip_${WS}_${OWNER}_${MONTH}`
const session = {
  access_token: 'qa.' + Buffer.from(JSON.stringify({ sub: OWNER, role: 'authenticated', exp: 4102444800 })).toString('base64url') + '.sig',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4102444800,
  refresh_token: 'qa-refresh',
  user: { id: OWNER, aud: 'authenticated', role: 'authenticated', email: 'owner-test@miraeailab.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
}
const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

/** 서버 한 벌 — 두 기기가 같이 쓴다. down 이면 module_data 읽기 · 쓰기 모두 500 */
const cloud = { rows: new Map(), down: false, writes: [] }
const panelItems = () => cloud.rows.get(ROW_ID)?.payload?.items ?? []

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })

async function device(name, vp, mobile) {
  const ctx = await browser.newContext({ viewport: vp, locale: 'ko-KR', timezoneId: 'Asia/Seoul', isMobile: mobile, hasTouch: mobile })
  await ctx.addInitScript(([ref, s, ws]) => {
    if (!localStorage.getItem(`sb-${ref}-auth-token`)) localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s))
    localStorage.setItem('axmvp.active_workspace', ws)
    localStorage.setItem('axmvp.onboarding.prefs', '{"tutorialVersion":1,"autoShowEnabled":false,"firstSeenAt":"2026-01-01T00:00:00.000Z","lastShownDate":"2099-01-01","snoozedUntilDate":"2099-12-31","completedChapterIds":["system"],"lastOpenedChapterId":"system","selectedLearningPath":"ax","guideMode":"core","updatedAt":"2026-01-01T00:00:00.000Z"}')
  }, [REF, session, WS])
  const ai = []
  await ctx.route('**/api/ai-assist**', async (route) => {
    if (route.request().method() !== 'POST') return route.fulfill(json({ ok: true, providers: [], defaultChoice: null }))
    const body = route.request().postDataJSON() ?? {}
    ai.push(body)
    const a = { headline: `${name} 답 — ${String(body.ask ?? '').slice(0, 20)}`, items: [{ title: '한 줄', detail: `${name} 에서 받은 답` }], next: [], caution: '' }
    const run = { requestId: body.requestId, assistId: body.assistId, page: body.page, provider: 'gemini', model: 'gemini-qa', status: 'succeeded', structured: a, raw: '', usage: { input: 1, output: 1, total: 2 }, estimatedCostUsd: null, ms: 5, sent: { userChars: 1, rows: 0, rowsCut: 0 }, createdAt: new Date().toISOString() }
    await route.fulfill(json({ ok: true, run }))
  })
  await ctx.route(`https://${REF}.supabase.co/**`, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = decodeURIComponent(url.pathname)
    const method = req.method()
    if (path.endsWith('/auth/v1/token')) return route.fulfill(json(session))
    if (path.endsWith('/auth/v1/user')) return route.fulfill(json(session.user))
    if (path.endsWith('/rest/v1/rpc/my_os_access')) return route.fulfill(json('full'))
    if (path.endsWith('/rest/v1/rpc/my_capabilities')) return route.fulfill(json(['can_use_owner_ai_workspace']))
    if (path.includes('/rest/v1/workspace_members')) return route.fulfill(json([{ workspace_id: WS, user_id: OWNER, role: 'owner', workspaces: { id: WS, name: '미래AI랩', owner_id: OWNER, created_at: '2026-01-01T00:00:00Z' } }]))
    if (path.includes('/rest/v1/workspaces')) return route.fulfill(json([{ id: WS, name: '미래AI랩', owner_id: OWNER, created_at: '2026-01-01T00:00:00Z' }]))
    if (path.includes('/rest/v1/operations_clients')) {
      if (cloud.clientsDown) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'upstream connect error' }) })
      if (cloud.slow) await new Promise((r) => setTimeout(r, cloud.slow))
      return route.fulfill(json(cloud.clients ?? []))
    }
    if (path.includes('/rest/v1/module_data')) {
      const bucket = (url.searchParams.get('bucket') ?? '').replace(/^eq\./, '')
      const id = (url.searchParams.get('id') ?? '').replace(/^eq\./, '')
      // 끊김은 대화 기록 줄(assistant / panel)만 — 화면 자료는 그대로 읽혀야 AI 를 부를 수 있다
      const postId = method === 'POST' ? (() => { try { const b = JSON.parse(req.postData() ?? '{}'); return (Array.isArray(b) ? b[0] : b)?.id ?? '' } catch { return '' } })() : ''
      if (cloud.down && (bucket === 'panel' || id.startsWith('aip_') || String(postId).startsWith('aip_'))) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'upstream connect error' }) })
      const single = /object/.test(req.headers().accept ?? '')
      if (method === 'GET') {
        const rows = [...cloud.rows.values()].filter((r) => (!bucket || r.bucket === bucket) && (!id || r.id === id))
        if (single) return rows[0] ? route.fulfill(json(rows[0])) : route.fulfill({ status: 406, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST116', message: 'no rows' }) })
        return route.fulfill(json(rows))
      }
      if (method === 'POST') {
        const body = JSON.parse(req.postData() ?? '{}')
        const row = Array.isArray(body) ? body[0] : body
        const one = { ...row, created_at: row.updated_at }
        cloud.rows.set(row.id, one)
        cloud.writes.push({ bucket: row.bucket, id: row.id, device: name })
        return route.fulfill(json(single ? one : [one]))
      }
      return route.fulfill(json([]))
    }
    return route.fulfill(json([]))
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  return { ctx, page, errors, ai }
}

const waitFor = async (fn, ms = 8000) => {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await fn()) return true
    await new Promise((r) => setTimeout(r, 150))
  }
  return false
}

/** 매출 · 비용 화면(자료가 없어도 AI 도우미가 있는 화면) → [⋯] → AI 도우미 판 */
async function openPanel(page) {
  await page.goto(`${BASE}/money`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  if (!(await page.getByTestId('ai-assist-panel').first().isVisible().catch(() => false))) {
    await openTools(page)
    await page.getByTestId('ai-assist-open').first().click()
  }
  await page.getByTestId('ai-assist-panel').first().waitFor({ timeout: 8000 })
  await page.waitForTimeout(500)
}
async function ask(page, q) {
  await page.getByTestId('ai-assist-ask').fill(q)
  await page.getByTestId('ai-assist-ask-send').click()
  await page.waitForFunction((t) => [...document.querySelectorAll('[data-testid="ai-assist-asked"]')].some((el) => el.textContent?.includes(t)), q, { timeout: 10000 }).catch(() => {})
  await page.waitForTimeout(400)
}
async function historyTexts(page) {
  const btn = page.getByTestId('ai-assist-history-open').first()
  if (!(await btn.count())) return ''
  await btn.click().catch(() => {})
  await page.waitForTimeout(300)
  const t = await page.getByTestId('ai-assist-history').first().innerText().catch(() => '')
  await page.getByTestId('ai-assist-history-close').first().click().catch(() => {})
  await page.waitForTimeout(200)
  return t
}

const Q_PC = 'PC에서 물은 것 — 이번 달 손 안 댄 업체'
const Q_PHONE = '휴대폰에서 이어서 — 그중 제일 급한 곳은?'
const pc = await device('PC', { width: 1440, height: 900 }, false)
const phone = await device('휴대폰', { width: 390, height: 844 }, true)
try {
  // P1
  await openPanel(pc.page)
  await ask(pc.page, Q_PC)
  await waitFor(() => panelItems().length >= 1)
  const it = panelItems()[0]
  check('P1 PC 매출 · 비용 화면에서 물으면 서버 한 줄(assistant / panel · 그 달 · 그 사람)에 그 물음 · 답', !!it && it.scope === 'money' && it.ask === Q_PC && it.run?.structured?.headline?.includes('PC 답') && cloud.rows.get(ROW_ID)?.bucket === 'panel' && cloud.rows.get(ROW_ID)?.payload?.owner === OWNER, { rows: [...cloud.rows.keys()], it })

  // P2
  await openPanel(phone.page)
  await waitFor(async () => (await phone.page.getByTestId('ai-assist-history-open').count()) > 0, 6000)
  const hist = await historyTexts(phone.page)
  check('P2 휴대폰(빈 브라우저)에서 같은 화면 AI 도우미 → [지난 대화] 에 PC 물음 · AI 다시 안 부름', hist.includes('PC에서 물은 것') && phone.ai.length === 0, { hist: hist.slice(0, 200), ai: phone.ai.length })

  // P3
  await ask(phone.page, Q_PHONE)
  const sent = phone.ai.at(-1)
  const carry = sent?.context?.sections?.find((s) => s.name === '앞선 대화')
  check("P3 휴대폰에서 이어 물으면 '앞선 대화' 에 PC 에서 물은 것이 같이 감", !!carry && JSON.stringify(carry.rows).includes('PC에서 물은 것'), sent?.context?.sections?.map((s) => s.name))
  await waitFor(() => panelItems().length >= 2)

  // P4
  await openPanel(pc.page)
  await waitFor(async () => (await historyTexts(pc.page)).includes('휴대폰에서 이어서'), 6000)
  const hist2 = await historyTexts(pc.page)
  check('P4 PC 를 새로 열면 휴대폰에서 물은 것도 [지난 대화] 에', hist2.includes('휴대폰에서 이어서') && hist2.includes('PC에서 물은 것'), hist2.slice(0, 300))

  // P5 파일 넣기
  mkdirSync('/tmp/claude-0', { recursive: true })
  const fpath = '/tmp/claude-0/qa-panel-견적메모.txt'
  writeFileSync(fpath, '견적 메모\n금액 3,000,000원\n담당 010-1234-5678\n\n\n\n다음 주 회신')
  const FILE = { name: '견적메모.txt', mimeType: 'text/plain', buffer: Buffer.from('견적 메모\n금액 3,000,000원\n담당 010-1234-5678\n\n\n\n다음 주 회신') }
  await pc.page.getByTestId('ai-assist-file-input').setInputFiles(FILE)
  await pc.page.getByTestId('ai-assist-file').first().waitFor({ timeout: 6000 }).catch(() => {})
  const chip = await pc.page.getByTestId('ai-assist-file').first().innerText().catch(() => '')
  const n5 = pc.ai.length
  await pc.page.getByTestId('ai-assist-ask').fill('이 견적 메모 요약해 줘')
  await pc.page.getByTestId('ai-assist-ask-send').click()
  await waitFor(() => pc.ai.length > n5)
  await pc.page.waitForTimeout(800)
  const fsent = pc.ai.at(-1)
  const sec0 = fsent?.context?.sections?.[0]
  const fileRow = JSON.stringify(sec0?.rows ?? [])
  const chipsAfter = await pc.page.getByTestId('ai-assist-file').count()
  const bubbleFiles = await pc.page.getByTestId('ai-assist-asked-files').last().innerText().catch(() => '')
  await waitFor(() => panelItems().some((e) => e.ask === '이 견적 메모 요약해 줘'))
  const saved = panelItems().find((e) => e.ask === '이 견적 메모 요약해 줘')
  check(
    "P5 📎 파일 → 칩 · 보내면 '넣은 파일' 칸이 맨 앞(연락처 가림 · 줄바꿈 남김) · 보낸 뒤 칩 비움 · 내 말풍선 아래 파일 이름 · 서버 기록엔 이름만",
    chip.includes('견적메모') && sec0?.name === '넣은 파일' && fileRow.includes('3,000,000') && !fileRow.includes('1234-5678') && fileRow.includes('\\n') && chipsAfter === 0 && bubbleFiles.includes('견적메모') && saved?.files?.[0]?.includes('견적메모') && !JSON.stringify(saved).includes('3,000,000'),
    { chip, sec0: sec0?.name, fileRow: fileRow.slice(0, 200), chipsAfter, bubbleFiles, saved: saved?.files },
  )
  // 파일만 넣고 보내기
  await pc.page.getByTestId('ai-assist-file-input').setInputFiles(FILE)
  await pc.page.getByTestId('ai-assist-file').first().waitFor({ timeout: 6000 }).catch(() => {})
  const sendOn = await pc.page.getByTestId('ai-assist-ask-send').isEnabled()
  check('P5b 질문 없이 파일만 넣어도 보내기 단추가 켜짐', sendOn)
  await pc.page.getByTestId('ai-assist-file-remove').first().click()
  check('P5c 칩 ✕ → 파일 빠짐', (await pc.page.getByTestId('ai-assist-file').count()) === 0)
  await shot(pc.page, 'P5-pc')

  // P6 끊긴 채 물음 → 다시 되면 올라감
  cloud.down = true
  const Q_OFF = '끊긴 사이 물은 것'
  await pc.page.evaluate(() => { window.__qaMark = 1 })
  await ask(pc.page, Q_OFF)
  const noReload = await pc.page.evaluate(() => window.__qaMark === 1)
  const shownOff = await pc.page.getByTestId('ai-assist-asked').last().innerText().catch(() => '')
  const notUp = !panelItems().some((e) => e.ask === Q_OFF)
  cloud.down = false
  await openPanel(pc.page)
  await waitFor(() => panelItems().some((e) => e.ask === Q_OFF), 8000)
  check('P6 서버(대화 기록 줄)가 끊긴 채 물어도 답은 보이고 · 화면이 새로 고쳐지지 않음 → 다시 되면(새로 열기) 이 기기에만 있던 답이 서버로', noReload && shownOff.includes(Q_OFF) && notUp && panelItems().some((e) => e.ask === Q_OFF), { noReload, shownOff, notUp, n: panelItems().length })

  // P7 휴대폰 390
  await openPanel(phone.page)
  await phone.page.getByTestId('ai-assist-file-input').setInputFiles(FILE)
  await phone.page.getByTestId('ai-assist-file').first().waitFor({ timeout: 6000 }).catch(() => {})
  const m = await phone.page.evaluate(() => {
    const b = document.querySelector('[data-testid="ai-assist-attach"]')?.getBoundingClientRect()
    const box = document.querySelector('[data-testid="ai-assist-ask-box"]')
    const over = box ? box.scrollWidth - box.clientWidth : -1
    return { w: b?.width ?? 0, h: b?.height ?? 0, over, page: document.documentElement.scrollWidth - window.innerWidth }
  })
  await shot(phone.page, 'P7-phone')
  check('P7 휴대폰 390 — 📎 단추 40px 이상 · 칩 · 질문칸 옆 넘침 0 · 화면 옆 넘침 0', m.w >= 40 && m.h >= 40 && m.over <= 1 && m.page <= 1, m)
  // P9 · P10 D-1069 업체 목록을 못 읽은 채로 — 빈 자료로 묻지 않는다 · 이름을 가릴 표가 없으면 기억도 싣지 않는다
  {
    const NAME = '김비밀'
    cloud.clients = [{ id: 'c_secret', workspace_id: WS, company_name: '비밀정밀(주)', client_ops_status: 'active', payload: { representativeName: NAME, services: {} }, archived_at: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }]
    cloud.rows.set('aim_1', { id: 'aim_1', workspace_id: WS, module_key: 'assistant', bucket: 'memory', client_id: '', payload: { v: 1, text: `${NAME} 대표님은 릴스 대본을 짧게 쓰는 것을 좋아한다`, clientId: '', owner: OWNER, kind: 'note', source: '직접', pinned: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' })
    const at = async (path, q) => {
      await pc.page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
      await pc.page.waitForTimeout(500)
      if (!(await pc.page.getByTestId('ai-assist-panel').first().isVisible().catch(() => false))) {
        // 마케팅 글 쓰기는 오른쪽 판(시작 카드 → [대화 시작]), 모듈 소개는 화면 안 단추
        const start = pc.page.getByTestId('chat-start').first()
        const open = pc.page.getByTestId('ai-assist-open').first()
        await waitFor(async () => (await start.isVisible().catch(() => false)) || (await open.isVisible().catch(() => false)), 2500)
        if (!(await start.isVisible().catch(() => false)) && !(await open.isVisible().catch(() => false))) await openTools(pc.page)
        await ((await start.isVisible().catch(() => false)) ? start : open).click({ timeout: 8000 })
      }
      await pc.page.getByTestId('ai-assist-panel').first().waitFor({ timeout: 8000 })
      const n = pc.ai.length
      await pc.page.getByTestId('ai-assist-ask').fill(q)
      await pc.page.getByTestId('ai-assist-ask-send').click()
      await waitFor(async () => pc.ai.length > n || (await pc.page.getByTestId('ai-assist-error').count()) > 0, 10000)
      await pc.page.waitForTimeout(300)
      return pc.ai.slice(n)
    }
    const good = JSON.stringify(await at('/marketing/shorts', '릴스 대본 짧게 쓰는 법'))
    cloud.clientsDown = true
    const bad = JSON.stringify(await at('/marketing/shorts', '릴스 대본 짧게 쓰는 법 하나 더'))
    check('P9 업체를 못 읽었으면 그 물음에 기억을 싣지 않음(이름을 가릴 표가 없다) · 읽었을 때는 이름을 가린 채 실음', good.includes('릴스 대본을 짧게') && !good.includes(NAME) && bad.length > 10 && !bad.includes(NAME) && !bad.includes('릴스 대본을 짧게'), { good: good.match(/.{30}릴스 대본을 짧게.{20}/)?.[0] ?? good.slice(0, 300), bad: bad.match(/.{0,40}김비밀.{20}/)?.[0] ?? '' })
    const none = await at('/modules/growth', '이번 달 손 안 댄 업체는?').catch((e) => String(e))
    const said = await pc.page.getByTestId('ai-assist-error').first().innerText().catch(() => '')
    check("P10 업체를 못 읽은 화면에서 물으면 AI 를 부르지 않고 '지금은 읽지 못해 묻지 않았어요'", Array.isArray(none) && none.length === 0 && /지금은 읽지 못해 묻지 않았어요/.test(said) && !/문의 번호/.test(said), { none, said })
    cloud.clientsDown = false
    // P11 오늘 대화창 — 업체 목록을 읽는 동안 물으면 '0곳' 이라고 하지 않고 들고 있다가, 다 읽히면 그 말에 답한다
    cloud.slow = 5000
    await pc.page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
    const box = pc.page.getByTestId('home-ask-input')
    await box.waitFor({ timeout: 12000 })
    await box.fill('우리 고객 몇 곳이야')
    await box.press('Enter')
    const held = await pc.page.getByTestId('home-ask-held').waitFor({ timeout: 3000 }).then(() => true, () => false)
    const early = await pc.page.locator('main').first().innerText()
    await pc.page.getByTestId('home-ask-held').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
    await pc.page.waitForTimeout(900)
    const later = (await pc.page.locator('main').first().innerText()).replace(/\s+/g, ' ')
    check("P11 오늘 대화창 — 읽는 동안 물으면 '읽는 중' · 다 읽히면 그 말에 답함(1곳)", held && !/0곳/.test(early) && /1곳/.test(later), { held, early: /.{20}0곳.{20}/s.exec(early)?.[0], later: later.slice(0, 500) })
    cloud.slow = 0
  }
  check('P8 JS 오류 0(두 기기)', pc.errors.length === 0 && phone.errors.length === 0, [...pc.errors, ...phone.errors].slice(0, 3))
} catch (e) {
  check('실행 중 오류', false, String(e?.stack ?? e).slice(0, 500))
} finally {
  await browser.close()
  stop()
}
console.log(`\nqa:panelcloud: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
