/**
 * D-1083 잘못 온 서류를 맞는 업체로 — 클라우드 모드(Supabase 응답 흉내)로 진짜 화면을 누른다.
 *
 *   X1 다른 회사 재무제표를 올리면 — 매출 · 절세 현황을 넣지 않고 · 서류함 맨 위 '다른 업체 서류 같아요' 한 줄 · 이 업체 명부는 예전처럼
 *   X2 서류에 적힌 회사가 등록돼 있으면 [○○로 옮기기] 한 번 → 창에 그 업체가 이미 골라져 있다
 *   X3 [옮기기] → 받는 업체 칸 · 회사 정보 · 이 업체에서는 파일 · 물음이 빠짐 · 보관함 파일은 그대로(올리기 · 지우기 0)
 *   X4 [되돌리기] → 두 업체 모두 처음 그대로
 *   X5 받는 업체에만 저장되고 끊기면 그렇다고 알리고 → 다시 누르면 이어서(두 벌 0)
 *   X6 이 업체 이름으로 잘못 읽혀 들어간 서류도 — 펼친 칸 [다른 업체로 옮기기] → 업체 찾기 → 들어간 매출을 그 전 값으로
 *   X7 '이 업체 것이 맞아요' → 그 이름을 기억하고 값을 넣는다 · 같은 이름의 서류를 또 올려도 묻지 않는다
 *   X8 부탁한 서류 — 다른 회사 것이 오면 '받음' 으로 세지 않는다
 *   X10 예전에 말없이 들어간 서류 — [다시 분류] 가 다른 회사 이름을 찾아 표시 → 옮기면 그때 들어간 매출도 빠짐
 *   X9 390 · 1440 넘침 0 · 단추 40px · 화면 오류 0
 *
 *   node e2e/doctransfer-cloud.mjs [사진 폴더]     (dist-qa-transfer 로 따로 빌드하고 4541 에 띄운다)
 */
import { chromium } from 'playwright'
import { spawn, execSync } from 'node:child_process'

const SHOT = process.argv[2] && !process.argv[2].startsWith('http') ? process.argv[2] : ''
const REF = 'qaproject'
const PORT = 4541
const BASE = `http://localhost:${PORT}`
const OUT = 'dist-qa-transfer'
let pass = 0
let fail = 0
const check = (name, ok, detail) => {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`.slice(0, 700)}`)
}
if (!process.env.TRANSFER_KEEP)
  execSync(`npx vite build --outDir ${OUT} --emptyOutDir`, { stdio: 'ignore', env: { ...process.env, VITE_DATA_MODE: 'supabase', VITE_SUPABASE_URL: `https://${REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'qa-anon' } })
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
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const FS = (name, sales) => `재 무 상 태 표\n제 9(당)기 2026년 12월 31일 현재\n제 8(전)기 2025년 12월 31일 현재\n회사명 : ${name} (단위 : 원)\n과목 제 9(당)기 제 8(전)기\n자산총계 2,400,000,000 2,000,000,000\n부채총계 900,000,000 800,000,000\n자본총계 1,500,000,000 1,200,000,000\n손 익 계 산 서\n제 9(당)기 2026년 1월 1일부터 2026년 12월 31일까지\n회사명 : ${name} (단위 : 원)\nⅠ. 매출액 ${sales} 3,000,000,000\nⅩ. 당기순이익 210,000,000 120,000,000`
const ROS = (name, count) => ['4대보험 사업장 가입자 명부', `사업장명: ${name}`, '발급일시 2027.02.10', '성명\t주민등록번호\t자격취득일', ...'가나다라마바사아자'.slice(0, count).split('').map((c, i) => `직원${c}\t8${i}010${1 + (i % 9)}-1234567\t2020-03-01`)].join('\n')
/** 올리는 파일 이름 → 글자(보관함에서 다시 읽을 때도 이 글자) */
const TXT = {
  'DURI-FS.txt': FS('두리식품 주식회사', '4,100,000,000'),
  'HANSOL-ROSTER.txt': ROS('주식회사 한솔테크', 7),
  'HANSOL-FS.txt': FS('주식회사 한솔테크', '5,200,000,000'),
  'HARAM-FS.txt': FS('하람유통 주식회사', '1,800,000,000'),
  'HARAM-ROSTER.txt': ROS('하람유통 주식회사', 5),
}
const file = (name) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(TXT[name], 'utf8') })
const rowOf = (id, name, payload = {}) => ({ id, workspace_id: WS, company_name: name, status: 'active', next_action: '', next_action_due_date: null, created_at: '2026-09-01T00:00:00Z', updated_at: '2026-09-20T00:00:00Z', payload })
const HAN = 'cli_han'
const DURI = 'cli_duri'
const SHOP = 'cli_shop'
const rows = {
  [HAN]: rowOf(HAN, '한솔테크(주)', {
    businessNumber: '124-81-00998',
    representativeName: '박한솔',
    factMeta: { revenue: { source: 'financialStatements', status: 'confirmed', asOf: '2025년', updatedAt: '2026-03-20T00:00:00Z' } },
    factValues: { revenue: '3000000000' },
    docRequests: [{ id: 'rq1', sentAt: '2027-02-10', sentAtIso: '2027-02-10T00:00:00Z', title: '결산 서류', items: [{ label: '최근 3개년 재무제표', where: '' }] }],
  }),
  [DURI]: rowOf(DURI, '두리식품(주)', { representativeName: '김두리' }),
  [SHOP]: rowOf(SHOP, '한솔가게', { representativeName: '박가게' }),
  // D-1083 전에 올린 서류 — 다른 회사 매출이 말없이 들어가 있고 올리기 기록도 없다
  cli_x1: rowOf('cli_x1', '(주)가온', {
    representativeName: '정가온',
    documents: { financialStatements: { received: true, fileName: 'DURI-FS.txt', fileSize: 500, storagePath: `${WS}/cli_x1/financialStatements/old-DURI-FS.txt`, issuedAt: '2026-12-31', note: '대표님이 메일로', uploadedAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' } },
    factValues: { revenue: '4100000000', totalAssets: '2400000000' },
    factMeta: { revenue: { source: 'financialStatements', status: 'entered', asOf: '2026년', updatedAt: '2026-11-01T00:00:03Z' }, totalAssets: { source: 'manual', status: 'entered', updatedAt: '2026-10-01T00:00:03Z' } },
  }),
  cli_x2: rowOf('cli_x2', '나래상사', { representativeName: '나래' }),
  cli_x3: rowOf('cli_x3', '다움에너지', { representativeName: '다움' }),
  cli_x4: rowOf('cli_x4', '아주아주긴이름을가진회사주식회사대전유성지점', { representativeName: '이긴이름' }),
  cli_x5: rowOf('cli_x5', '라온디자인', { representativeName: '라온' }),
}
const uploads = []
const deletes = []
/** 이 업체 저장을 한 번 막는다(끊김) */
let breakSave = ''
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } })
const errors = []
async function open(width) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, locale: 'ko-KR', deviceScaleFactor: 2, ...(width < 500 ? { hasTouch: true, isMobile: true } : {}) })
  await ctx.addInitScript(([ref, s, ws]) => {
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s))
    localStorage.setItem('axmvp.active_workspace', ws)
    localStorage.setItem('axmvp.onboarding.prefs', '{"tutorialVersion":1,"autoShowEnabled":false,"firstSeenAt":"2026-01-01T00:00:00.000Z","lastShownDate":"2099-01-01","snoozedUntilDate":"2099-12-31","completedAt":"2026-01-01T00:00:00.000Z"}')
  }, [REF, session, WS])
  await ctx.route(`https://${REF}.supabase.co/**`, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = decodeURIComponent(url.pathname)
    const method = req.method()
    if (path.endsWith('/auth/v1/token')) return route.fulfill(json(session))
    if (path.endsWith('/auth/v1/user')) return route.fulfill(json(session.user))
    if (path.endsWith('/rest/v1/rpc/my_os_access')) return route.fulfill(json('full'))
    if (method === 'POST' && path.startsWith('/storage/v1/object/sign/client-documents/')) return route.fulfill(json({ signedURL: `/object/sign/client-documents/${encodeURI(path.slice('/storage/v1/object/sign/client-documents/'.length))}?token=qa` }))
    if (method === 'GET' && path.startsWith('/storage/v1/object/sign/client-documents/')) {
      const name = Object.keys(TXT).find((k) => path.endsWith(k))
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' }, body: Buffer.from(name ? TXT[name] : '', 'utf8') })
    }
    if (method === 'DELETE' && path.startsWith('/storage/v1/object/')) {
      deletes.push(path)
      return route.fulfill(json([]))
    }
    if (method === 'POST' && path.startsWith('/storage/v1/object/client-documents/')) {
      uploads.push(path)
      return route.fulfill(json({ Key: path.slice('/storage/v1/object/'.length) }))
    }
    if (path.includes('/rest/v1/workspace_members')) return route.fulfill(json([{ workspace_id: WS, user_id: OWNER, role: 'owner', workspaces: { id: WS, name: '미래AI랩', owner_id: OWNER, created_at: '2026-01-01T00:00:00Z' } }]))
    if (path.includes('/rest/v1/workspaces')) return route.fulfill(json([{ id: WS, name: '미래AI랩', owner_id: OWNER, created_at: '2026-01-01T00:00:00Z' }]))
    if (path.includes('/rest/v1/operations_clients')) {
      const id = (url.searchParams.get('id') ?? '').replace(/^eq\./, '')
      const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      if (method === 'PATCH') {
        if (breakSave && breakSave === id) return route.abort('connectionfailed')
        const at = (url.searchParams.get('updated_at') ?? '').replace(/^eq\./, '')
        if (at && Date.parse(at) !== Date.parse(rows[id].updated_at)) return route.fulfill(json(single ? null : []))
        rows[id] = { ...rows[id], ...JSON.parse(req.postData() ?? '{}'), updated_at: new Date().toISOString() }
        return route.fulfill(json(single ? rows[id] : [rows[id]]))
      }
      const list = id && rows[id] ? [rows[id]] : id ? [] : Object.values(rows)
      return route.fulfill(json(single ? (list[0] ?? null) : list))
    }
    return route.fulfill(json([]))
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(`${BASE}/ops/clients/${HAN}?tab=docs`, { waitUntil: 'networkidle' })
  await page.clock?.setFixedTime?.(new Date('2027-02-16T02:00:00Z')).catch(() => undefined)
  return { ctx, page }
}
const P = (id) => rows[id].payload
const docsOf = (id) => Object.entries(P(id).documents ?? {}).filter(([, v]) => v?.fileName).map(([k, v]) => `${k}:${v.fileName}`)
const revenueOf = (id) => String(P(id).factValues?.revenue ?? '')
const shot = async (page, name) => SHOT && page.screenshot({ path: `${SHOT}/dt-${name}.png` })
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const small = (page, root) =>
  page.locator(`${root} button, ${root} a`).evaluateAll((els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => `${e.textContent?.trim()}:${Math.round(e.getBoundingClientRect().height)}`))

/** 이 업체 서류 올리기 창으로 — 다 끝나면 저절로 닫힌다 */
async function upload(page, names) {
  await page.getByTestId('client-upload').click()
  await page.getByLabel('서류 파일 고르기').last().setInputFiles(names.map(file))
  await page.locator('[data-testid="bulk-item"]').first().waitFor({ timeout: 8000 }).catch(() => undefined)
  await page.waitForFunction(() => !document.querySelector('[data-testid="bulk-item"]'), null, { timeout: 60000 })
  await page.waitForTimeout(900)
}

try {
  for (const W of [390, 1440]) {
    const keep = structuredClone(rows)
    const { ctx, page } = await open(W)
    const T = (id) => page.getByTestId(id)
    // X1
    await upload(page, ['DURI-FS.txt', 'HANSOL-ROSTER.txt'])
    await T('stranger-docs').waitFor()
    const row = (await T('stranger-docs').innerText()).replace(/\s+/g, ' ')
    check(`X1 ${W} 다른 회사 재무제표 — '다른 업체 서류 같아요' 한 줄(회사 이름 · 파일) · 값은 넣지 않음`, /다른 업체 서류 같아요 1개/.test(row) && row.includes('두리식품 주식회사') && row.includes('DURI-FS.txt') && row.includes('적힌 회사가 이 업체와 달라요'), row)
    check(`X1b ${W} 매출은 그대로(30억) · 절세 현황 0 · 이 업체 명부의 직원 수 7명은 들어감`, revenueOf(HAN) === '3000000000' && !Object.values(P(HAN).taxProfile ?? {}).some(Boolean) && /^7/.test(String(P(HAN).employeeCount)), [revenueOf(HAN), P(HAN).taxProfile, P(HAN).employeeCount])
    check(`X1c ${W} 올리고 나서 오는 맞춤 추천 맨 위에 바로 보인다`, /tab=smart|맞춤 추천/.test(page.url() + (await page.locator('[role="tab"][aria-selected="true"]').innerText().catch(() => ''))))
    await shot(page, `smart-${W}`)
    await page.goto(`${BASE}/ops/clients/${HAN}?tab=docs`, { waitUntil: 'networkidle' })
    await T('stranger-docs').waitFor()
    const req = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
    check(`X8 ${W} 부탁한 재무제표 — 아직 못 받음(0/1)`, /요청한 서류.{0,40}0\/1 받음/.test(req), req.match(/요청한 서류.{0,40}/)?.[0])
    await T('stranger-docs').scrollIntoViewIfNeeded()
    await shot(page, `panel-${W}`)
    check(`X9 ${W} 판 — 넘침 0 · 단추 40px`, (await fits(page)) && (await small(page, '[data-testid="stranger-docs"]')).length === 0, await small(page, '[data-testid="stranger-docs"]'))
    // X2
    const move = page.locator('[data-testid^="stranger-move-"]')
    check(`X2 ${W} [두리식품(주)로 옮기기] — 등록된 그 업체`, (await move.innerText()).trim() === '두리식품(주)로 옮기기', await move.innerText())
    await move.click()
    await T('doc-transfer-to').waitFor()
    check(`X2b ${W} 창에 그 업체가 골라져 있다`, (await T('doc-transfer-to').innerText()).trim() === '두리식품(주)')
    await page.waitForTimeout(300)
    await shot(page, `sheet-${W}`)
    check(`X9b ${W} 창 — 넘침 0 · 단추 40px`, (await fits(page)) && (await small(page, '[data-testid="doc-transfer"]')).length === 0, await small(page, '[data-testid="doc-transfer"]'))
    // X3
    const [up0, before] = [uploads.length, structuredClone({ a: rows[HAN].payload, b: rows[DURI].payload })]
    await T('doc-transfer-run').click()
    await T('doc-transfer-done').waitFor()
    const done = (await T('doc-transfer-done').innerText()).replace(/\s+/g, ' ')
    check(`X3 ${W} 옮겼어요 — 어느 업체 · 어느 칸 · 채운 수`, /두리식품\(주\) 서류함 '최근 3개년 재무제표' 칸에 넣었어요/.test(done) && /회사 정보 \d+개도 채웠어요/.test(done), done)
    const path = P(DURI).documents?.financialStatements?.storagePath ?? ''
    check(`X3b ${W} 받는 업체에 같은 파일 · 매출 41억 · 이 업체는 파일 · 물음 0 · 매출 그대로`, path === before.a.documents.financialStatements.storagePath && revenueOf(DURI) === '4100000000' && !docsOf(HAN).some((d) => d.includes('DURI')) && !(P(HAN).factInbox ?? []).length && revenueOf(HAN) === '3000000000', [path, revenueOf(DURI), docsOf(HAN), (P(HAN).factInbox ?? []).length, revenueOf(HAN)])
    check(`X3c ${W} 보관함 파일은 그대로 — 다시 올리기 · 지우기 0`, uploads.length === up0 && deletes.length === 0, [uploads.length - up0, deletes.length])
    await shot(page, `done-${W}`)
    // X4
    await T('doc-transfer-undo').click()
    await page.waitForFunction(() => /다시 있어요/.test(document.querySelector('[data-testid="doc-transfer-done"]')?.textContent ?? ''))
    check(`X4 ${W} 되돌리기 — 두 업체 처음 그대로`, P(HAN).documents.financialStatements.fileName === 'DURI-FS.txt' && P(HAN).documents.financialStatements.note === before.a.documents.financialStatements.note && (P(HAN).factInbox ?? []).length === (before.a.factInbox ?? []).length && !docsOf(DURI).length && !revenueOf(DURI), [docsOf(HAN), docsOf(DURI), revenueOf(DURI)])
    await T('doc-transfer-close').click()
    check(`X4b ${W} 판이 다시 보인다`, (await T('stranger-docs').count()) === 1)
    // X5 이 업체 저장이 끊긴다
    await page.locator('[data-testid^="stranger-move-"]').click()
    await T('doc-transfer-to').waitFor()
    breakSave = HAN
    await T('doc-transfer-run').click()
    await T('doc-transfer-error').waitFor({ timeout: 60000 })
    const err = await T('doc-transfer-error').innerText()
    check(`X5 ${W} 받는 업체에만 저장되고 끊기면 그렇다고 알린다`, err.includes('이 업체에서 아직 못 뺐어요') && docsOf(DURI).length === 1 && docsOf(HAN).some((d) => d.includes('DURI')), [err, docsOf(DURI), docsOf(HAN)])
    breakSave = ''
    await T('doc-transfer-run').click()
    await T('doc-transfer-done').waitFor()
    check(`X5b ${W} 다시 누르면 이어서 — 한 벌`, docsOf(DURI).filter((d) => d.includes('DURI-FS')).length === 1 && !docsOf(HAN).some((d) => d.includes('DURI')), [docsOf(DURI), docsOf(HAN)])
    await T('doc-transfer-close').click()
    check(`X5c ${W} 판이 사라진다`, (await T('stranger-docs').count()) === 0)
    // X6 이 업체 이름이 적혀 들어간 서류 — 사람이 보니 다른 업체 것
    await upload(page, ['HANSOL-FS.txt'])
    check(`X6 ${W} 이 업체 이름이면 예전처럼 매출이 바뀐다(30억 → 52억)`, revenueOf(HAN) === '5200000000', revenueOf(HAN))
    const entered = revenueOf(HAN) === '5200000000'
    await page.goto(`${BASE}/ops/clients/${HAN}?tab=docs&doc=financialStatements`, { waitUntil: 'networkidle' })
    const card = page.locator('#doc-card-financialStatements')
    await card.waitFor()
    if (await card.locator('[data-testid^="doc-open-"][aria-expanded="false"]').count()) await card.locator('[data-testid^="doc-open-"]').click()
    await T('doc-transfer-financialStatements').click()
    await T('doc-transfer-list').waitFor()
    check(`X6b ${W} 업체 고르기 — 다섯 줄까지 · 나머지는 찾기로`, (await T('doc-transfer-list').locator('li').count()) === 5 && /곳 더 있어요/.test(await T('doc-transfer').innerText()))
    await shot(page, `pick-${W}`)
    await T('doc-transfer-find').fill('유성')
    await T('doc-transfer-list').locator('button').first().click()
    await T('doc-transfer-to').waitFor()
    const facts = (await T('doc-transfer').innerText()).replace(/\s+/g, ' ')
    check(`X6c ${W} 이 서류로 들어간 것도 빼기 — 무엇을 · 되돌아갈 값`, /들어간 것도 빼기/.test(facts) && (!entered || /매출\(30억원?으로 되돌림\)/.test(facts)), facts)
    await shot(page, `facts-${W}`)
    check(`X9c ${W} 긴 이름도 넘침 0`, await fits(page))
    await T('doc-transfer-run').click()
    await T('doc-transfer-done').waitFor()
    check(`X6d ${W} 이 업체 매출은 그 전 값(30억 · 2025년 결산)으로 · 순이익 · 자산은 비움`, revenueOf(HAN) === '3000000000' && P(HAN).factMeta?.revenue?.asOf === '2025년' && !P(HAN).factValues?.netIncome, [revenueOf(HAN), P(HAN).factMeta?.revenue, P(HAN).factValues])
    check(`X6e ${W} 받는 업체와도 이름이 다르면 그렇다고`, /이름과도 달라요/.test(await T('doc-transfer-done').innerText()) && !String(rows.cli_x4.payload.factValues?.revenue ?? ''), await T('doc-transfer-done').innerText())
    await T('doc-transfer-open').click()
    await page.waitForURL(/cli_x4/)
    await page.locator('[data-testid="stranger-docs"]').waitFor()
    check(`X6f ${W} [그 업체 열기] → 그 업체 서류함`, (await page.locator('main').innerText()).includes('HANSOL-FS.txt'))
    // X7
    await page.goto(`${BASE}/ops/clients/${SHOP}?tab=docs`, { waitUntil: 'networkidle' })
    await upload(page, ['HARAM-FS.txt'])
    await T('stranger-docs').waitFor()
    check(`X7 ${W} 등록되지 않은 회사 이름 — [다른 업체로 옮기기] · [이 업체 것이 맞아요]`, (await page.locator('[data-testid^="stranger-move-"]').innerText()).trim() === '다른 업체로 옮기기' && !revenueOf(SHOP))
    await page.locator('[data-testid^="stranger-keep-"]').click()
    await page.waitForFunction(() => !document.querySelector('[data-testid="stranger-docs"]'))
    check(`X7b ${W} 그 이름을 기억하고 매출 18억을 넣는다`, revenueOf(SHOP) === '1800000000' && (P(SHOP).docNames ?? []).join() === '하람유통 주식회사' && !P(SHOP).documents.financialStatements.note, [revenueOf(SHOP), P(SHOP).docNames, P(SHOP).documents.financialStatements.note])
    await upload(page, ['HARAM-ROSTER.txt'])
    check(`X7c ${W} 다음 서류부터 묻지 않는다 — 직원 5명`, (await T('stranger-docs').count()) === 0 && /^5/.test(String(P(SHOP).employeeCount)), P(SHOP).employeeCount)
    // X10 예전에 말없이 들어간 서류
    await page.goto(`${BASE}/ops/clients/cli_x1?tab=docs`, { waitUntil: 'networkidle' })
    check(`X10 ${W} 예전 서류에는 표시가 없다`, (await T('stranger-docs').count()) === 0)
    await page.getByRole('button', { name: /다시 분류/ }).first().click()
    await T('resort-strangers').waitFor()
    await shot(page, `resort-${W}`)
    check(`X10b ${W} [다시 분류] 가 다른 회사 이름을 찾아 준다 — 1개 표시하기`, (await T('resort-strangers').innerText()).includes('두리식품 주식회사') && (await T('resort-apply').innerText()).trim() === '1개 표시하기', await T('resort-apply').innerText())
    await T('resort-apply').click()
    await T('stranger-docs').waitFor()
    await page.locator('[data-testid^="stranger-move-"]').click()
    await T('doc-transfer-to').waitFor()
    await T('doc-transfer-run').click()
    await T('doc-transfer-done').waitFor()
    check(`X10c ${W} 옮기면 그 서류로 들어간 매출만 빠지고 사람이 적은 자산은 그대로 · 적어 둔 메모는 따라간다`, !revenueOf('cli_x1') && P('cli_x1').factValues?.totalAssets === '2400000000' && Object.values(P(DURI).documents).some((d) => d?.storagePath?.endsWith('old-DURI-FS.txt') && d.note === '대표님이 메일로'), [P('cli_x1').factValues, Object.values(P(DURI).documents ?? {}).filter((d) => d?.fileName)])
    for (const id of Object.keys(rows)) rows[id] = keep[id]
    await ctx.close()
  }
} catch (e) {
  if (SHOT) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${SHOT}/dt-stop.png` }).catch(() => undefined)
  check('끝까지', false, String(e).slice(0, 600))
}
check('X9z 화면 오류(JS) 0', errors.length === 0, errors.slice(0, 3))
await browser.close()
stop()
console.log(`\ndoctransfer: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
