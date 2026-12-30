/**
 * 서류 파일 — 클라우드 모드 시험 (D-129). 브라우저 저장 모드에는 파일 보관이 없어서
 * Supabase 를 흉내 낸 응답으로 진짜 화면의 단추를 누른다.
 *
 *   [미리보기]  PDF → OS 안 iframe · 사진 → OS 안 img(실제로 그려짐)
 *   [새 창에서 열기]  새 창이 서명 주소(5분짜리)로 간다
 *   [내려받기]  원래 한글 이름 그대로 저장된다(저장소 download= 에 맡기지 않는다 — 라이브러리가 한글을 두 번 인코딩)
 *   HWP  미리보기 단추가 없고 '새 창 · 내려받기' 안내
 *   [파일 교체]  저장소에 올리고 업체 기록(payload)을 고친다 → 사업자등록증 글자에서 회사 정보 후보(확정 아님)
 *   저장소는 비공개 — 파일 주소는 늘 /object/sign/ (공개 주소 /object/public/ 을 쓰지 않는다)
 *
 *   node e2e/files-cloud.mjs            (dist-qa-cloud 로 따로 빌드하고 4535 에 띄운다)
 */
import { chromium } from 'playwright'
import { spawn, execSync } from 'node:child_process'

const REF = 'qaproject'
const PORT = 4535
const BASE = `http://localhost:${PORT}`
const OUT = 'dist-qa-cloud'
let pass = 0
let fail = 0
function check(name, ok, detail) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' ' + detail}`)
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
const OWNER = '00000000-0000-4000-8000-000000000001'
const CID = 'cli_cloud'
const session = {
  access_token: 'qa.' + Buffer.from(JSON.stringify({ sub: OWNER, role: 'authenticated', exp: 4102444800 })).toString('base64url') + '.sig',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4102444800,
  refresh_token: 'qa-refresh',
  user: { id: OWNER, aud: 'authenticated', role: 'authenticated', email: 'owner-test@miraeailab.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
}
const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

// 1×1 PNG · 가장 작은 PDF
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF')

let row = {
  id: CID,
  workspace_id: WS,
  company_name: '클라우드정밀(주)',
  status: 'active',
  next_action: '',
  next_action_due_date: null,
  created_at: '2026-09-01T00:00:00Z',
  updated_at: '2026-09-20T00:00:00Z',
  payload: {
    businessNumber: '123-45-67890',
    representativeName: '이대표',
    documents: {
      businessRegistration: { received: true, issuedAt: '2026-09-01', fileName: '사업자등록증.pdf', fileSize: PDF.length, storagePath: `${WS}/${CID}/businessRegistration/a-biz.pdf` },
      customdoc_photo: { received: true, issuedAt: '', fileName: '현장사진.png', fileSize: PNG.length, storagePath: `${WS}/${CID}/customdoc_photo/b-site.png` },
      customdoc_hwp: { received: true, issuedAt: '', fileName: '용역계약서.hwp', fileSize: 2048, storagePath: `${WS}/${CID}/customdoc_hwp/c-contract.hwp` },
      // D-146/147: 예전 판별이 중소기업 확인서 칸에 넣은 졸업증명서 — 파일 이름으로는 모르고 글자를 읽어야 안다
      smeCertificate: { received: true, issuedAt: '2020-02-01', fileName: '스캔0001.txt', fileSize: 120, storagePath: `${WS}/${CID}/smeCertificate/d-scan0001.txt` },
    },
    customDocuments: [
      { id: 'cd1', key: 'customdoc_photo', label: '현장 사진', validMonths: null, sensitive: false },
      { id: 'cd2', key: 'customdoc_hwp', label: '용역 계약서', validMonths: null, sensitive: false },
    ],
  },
}
const TXT = { 'd-scan0001.txt': '졸 업 증 명 서\n성명 : 이대표\n위 사람은 본교 기계공학과를 졸업하였음을 증명합니다.\n2020년 2월 1일' }
const deletes = []
let portalRows = [
  { id: 'pd1', workspace_id: WS, portal_client_link_id: 'lnk1', operations_client_id: CID, document_type: 'etc', title: '고객이 올린 재무제표', storage_path: `${WS}/portal/lnk1/123-fin.png`, file_name: '2025 재무제표.png', file_size: PNG.length, mime_type: 'image/png', source: 'customer', visibility: 'customer', status: 'verified', uploaded_at: '2026-09-20T00:00:00Z', created_at: '2026-09-20T00:00:00Z', updated_at: '2026-09-20T00:00:00Z' },
  // D-148: 고객이 사업자등록증 요청에 올린 새 파일 — 확인 완료하면 서류함 칸을 덮지 않고 '(2)' 칸으로
  { id: 'pd2', workspace_id: WS, portal_client_link_id: 'lnk1', operations_client_id: CID, document_type: 'businessRegistration', title: '사업자등록증', storage_path: `${WS}/portal/lnk1/456-biz.pdf`, file_name: '사업자등록증_고객.pdf', file_size: PDF.length, mime_type: 'application/pdf', source: 'customer', visibility: 'customer', status: 'uploaded', uploaded_at: '2026-09-28T00:00:00Z', created_at: '2026-09-28T00:00:00Z', updated_at: '2026-09-28T00:00:00Z' },
]
const signed = []
const uploads = []
const patches = []
const publicHits = []
const fetched = []
/** D-209: 이 이름이 든 파일은 저장소가 거절(용량 초과) — 자동 올리기에서 못 올린 파일이 말없이 사라지지 않는지 */
let failBig = false
/** D-212: 이 이름이 든 파일은 처음 한 번만 저장소가 503(잠깐 멈춤) — 알아서 한 번 더 올리는지 */
const flakyHits = {}
const shared = []

// 컨테이너에 로캘이 없으면 크롬이 한글 파일 이름을 'download' 로 바꾼다 — 사용자 PC 와 같게 UTF-8 로 띄운다
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', acceptDownloads: true })
await ctx.addInitScript(([ref, s, ws]) => {
  localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s))
  localStorage.setItem('axmvp.active_workspace', ws)
  // D-627 서류함 '직접 만든 칸' · 전체 목록은 접힌 채 시작 — 다른 e2e 시드처럼 모두 펼쳐 두고 본다
  localStorage.setItem('axmvp.fold.all', 'open')
  localStorage.setItem('axmvp.onboarding.prefs', '{"tutorialVersion":1,"autoShowEnabled":false,"firstSeenAt":"2026-01-01T00:00:00.000Z","lastShownDate":"2099-01-01","snoozedUntilDate":"2099-12-31","completedChapterIds":["system"],"lastOpenedChapterId":"system","selectedLearningPath":"ax","guideMode":"core","updatedAt":"2026-01-01T00:00:00.000Z"}')
}, [REF, session, WS])

await ctx.route(`https://${REF}.supabase.co/**`, async (route) => {
  const req = route.request()
  const url = new URL(req.url())
  const path = decodeURIComponent(url.pathname)
  const method = req.method()
  if (path.endsWith('/auth/v1/token')) return route.fulfill(json(session))
  if (path.endsWith('/auth/v1/user')) return route.fulfill(json(session.user))
  // D-162: 내부 OS 접근 등급 — 대표(full)
  if (path.endsWith('/rest/v1/rpc/my_os_access')) return route.fulfill(json('full'))
  // D-889 AI 비서(대표 권한) — 붙인 파일을 서류함에 넣는 길을 클라우드 모드에서도 본다
  if (path.endsWith('/rest/v1/rpc/my_capabilities')) return route.fulfill(json(['can_use_owner_ai_workspace']))
  if (path.includes('/storage/v1/object/public/')) {
    publicHits.push(path)
    return route.fulfill({ status: 400, body: 'private bucket' })
  }
  // 서명 주소 만들기
  if (method === 'POST' && path.startsWith('/storage/v1/object/sign/client-documents/')) {
    const key = path.slice('/storage/v1/object/sign/client-documents/'.length)
    signed.push(key)
    return route.fulfill(json({ signedURL: `/object/sign/client-documents/${encodeURI(key)}?token=qa-${signed.length}` }))
  }
  // 서명 주소로 파일 받기
  if (method === 'GET' && path.startsWith('/storage/v1/object/sign/client-documents/')) {
    const key = path.slice('/storage/v1/object/sign/client-documents/'.length)
    const txt = TXT[key.split('/').pop()]
    const body = txt ? Buffer.from(txt, 'utf8') : key.endsWith('.png') ? PNG : key.endsWith('.pdf') ? PDF : Buffer.from('HWP-BYTES')
    const type = txt ? 'text/plain; charset=utf-8' : key.endsWith('.png') ? 'image/png' : key.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream'
    const dl = url.searchParams.get('download')
    fetched.push({ key, dl })
    const headers = { 'content-type': type, 'access-control-allow-origin': '*' }
    if (dl !== null) headers['content-disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(dl || key.split('/').pop())}`
    return route.fulfill({ status: 200, headers, body })
  }
  // 지우기 — 서류함에서 빼도 보관함 파일은 지우지 않는다(D-146)
  if (method === 'DELETE' && path.startsWith('/storage/v1/object/')) {
    deletes.push(path)
    return route.fulfill(json([]))
  }
  // 올리기
  if (method === 'POST' && path.startsWith('/storage/v1/object/client-documents/')) {
    if (failBig && path.includes('TOO-BIG')) return route.fulfill({ status: 413, contentType: 'application/json', body: JSON.stringify({ statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' }) })
    const flaky = path.match(/FLAKY[\w.-]*/)?.[0]
    if (flaky) {
      flakyHits[flaky] = (flakyHits[flaky] ?? 0) + 1
      if (flakyHits[flaky] === 1) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ statusCode: '503', error: 'Service Unavailable', message: 'Service Unavailable' }) })
    }
    uploads.push(path.slice('/storage/v1/object/client-documents/'.length))
    return route.fulfill(json({ Key: path.slice('/storage/v1/object/'.length) }))
  }
  if (path.includes('/rest/v1/portal_client_links')) {
    return route.fulfill(json([{ id: 'lnk1', workspace_id: WS, operations_client_id: CID, profile_id: 'p1', status: 'active', customer_stage: 'contracted', display_name: '', consultant_name: '', linked_at: '2026-09-01T00:00:00Z', created_at: '2026-09-01T00:00:00Z', updated_at: '2026-09-01T00:00:00Z', profiles: { email: 'c@x.kr', name: '고객' } }]))
  }
  if (path.includes('/rest/v1/portal_documents')) {
    // D-212: 내 서류함 파일을 고객에게 공유 — 고객 화면에 보일 제목
    if (method === 'POST') {
      const body = JSON.parse(req.postData() ?? '{}')
      shared.push(Array.isArray(body) ? body[0] : body)
      return route.fulfill(json(Array.isArray(body) ? body : { id: 'pd-new', ...body }))
    }
    // D-148: 확인 완료(PATCH) → 그 한 줄을 돌려준다(.single())
    if (method === 'PATCH') {
      const body = JSON.parse(req.postData() ?? '{}')
      portalRows = portalRows.map((r) => (url.searchParams.get('id') === `eq.${r.id}` ? { ...r, ...body } : r))
      const hit = portalRows.find((r) => url.searchParams.get('id') === `eq.${r.id}`) ?? portalRows[0]
      return route.fulfill(json(hit))
    }
    return route.fulfill(json(portalRows))
  }
  if (path.includes('/rest/v1/workspace_members')) {
    return route.fulfill(json([{ workspace_id: WS, user_id: OWNER, role: 'owner', workspaces: { id: WS, name: '미래AI랩', owner_id: OWNER, created_at: '2026-01-01T00:00:00Z' } }]))
  }
  if (path.includes('/rest/v1/workspaces')) return route.fulfill(json([{ id: WS, name: '미래AI랩', owner_id: OWNER, created_at: '2026-01-01T00:00:00Z' }]))
  if (path.includes('/rest/v1/operations_clients')) {
    if (method === 'PATCH') {
      const body = JSON.parse(req.postData() ?? '{}')
      patches.push(body)
      row = { ...row, ...body, updated_at: new Date().toISOString() }
      const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      return route.fulfill(json(single ? row : [row]))
    }
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    return route.fulfill(json(single ? row : [row]))
  }
  return route.fulfill(json([]))
})

const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))

await page.goto(`${BASE}/ops/clients/${CID}?tab=docs`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
// D-896 서류 칸은 모두 한 줄(상태 · 이름 · 파일 단추 · [펼쳐보기]) — 파일 이름 · 안내 글 · 지우기는 펼친 뒤에 보인다
const openAllDocs = async () => {
  if (await page.getByTestId('docs-show-all').count()) await page.getByTestId('docs-show-all').click()
  for (;;) {
    const b = page.locator('[data-testid^="doc-open-"][aria-expanded="false"]').first()
    if ((await b.count()) === 0) break
    await b.click()
  }
  await page.waitForTimeout(200)
}
const cardHeights = await page.locator('[data-doc-card]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)))
check('D-896 한 줄 칸: 높이가 모두 같다 · 받은 칸은 접힌 채로도 [미리보기] 단추 · 초록 \'받음\'', cardHeights.length >= 3 && new Set(cardHeights).size === 1 && (await page.getByRole('button', { name: '사업자등록증 미리보기' }).count()) >= 1 && (await page.locator('[data-doc-card="businessRegistration"] [data-state="got"]').count()) === 1, cardHeights.join(','))
await openAllDocs()
const text = (await page.locator('main').innerText().catch(() => '')) ?? ''
check('클라우드 모드: 업체 서류 탭이 열린다', text.includes('사업자등록증.pdf') && text.includes('현장사진.png') && text.includes('용역계약서.hwp'), text.slice(0, 300))

// PDF 미리보기
await page.getByRole('button', { name: '사업자등록증 미리보기' }).first().click()
const pv = page.getByTestId('file-preview')
await pv.waitFor({ timeout: 8000 })
const iframeSrc = await pv.locator('iframe').getAttribute('src')
check('PDF 미리보기: OS 안 iframe · 서명 주소', (await pv.getAttribute('data-kind')) === 'pdf' && /\/object\/sign\/client-documents\/.+a-biz\.pdf\?token=/.test(iframeSrc ?? ''), iframeSrc ?? '')
check('PDF 미리보기: 창을 옮기지 않는다', page.url().includes(`/ops/clients/${CID}`))
await page.getByRole('dialog').getByRole('button', { name: '닫기' }).last().click()
await page.waitForTimeout(300)

// 사진 미리보기 — 실제로 그려졌는지
await page.getByRole('button', { name: '현장 사진 미리보기' }).first().click()
await pv.waitFor({ timeout: 8000 })
await page.waitForTimeout(500)
const img = await pv.locator('img').evaluate((el) => ({ w: el.naturalWidth, src: el.getAttribute('src') }))
check('사진 미리보기: OS 안 img 가 그려진다', (await pv.getAttribute('data-kind')) === 'image' && img.w > 0, JSON.stringify(img))
await page.getByRole('dialog').getByRole('button', { name: '닫기' }).last().click()
await page.waitForTimeout(300)

// HWP — 미리보기 없음 · 안내
const hwp = page.locator('[data-file-actions="용역 계약서"]').first()
check('HWP: 미리보기 단추가 없다(억지로 열지 않음)', (await hwp.getByRole('button', { name: /미리보기/ }).count()) === 0 && (await hwp.getByRole('button', { name: '용역 계약서 새 창에서 열기' }).count()) === 1)
check('HWP: 새 창 · 내려받기 안내', text.includes('여기서 미리 볼 수 없습니다'))

// 고객이 올린 파일도 서류 탭에서 — 같은 단추
const portal = page.locator('[data-portal-file="pd1"]')
check('고객이 올린 파일: 서류 탭 안에 보인다', ((await portal.innerText().catch(() => '')) ?? '').includes('2025 재무제표.png'))
await portal.getByRole('button', { name: '고객이 올린 재무제표 미리보기' }).click()
await pv.waitFor({ timeout: 8000 })
await page.waitForTimeout(400)
const pimg = await pv.locator('img').evaluate((el) => el.naturalWidth)
check('고객이 올린 파일: OS 안 미리보기(사진)', pimg > 0 && signed.at(-1) === `${WS}/portal/lnk1/123-fin.png`, String(signed.at(-1)))
await page.getByRole('dialog').getByRole('button', { name: '닫기' }).last().click()
await page.waitForTimeout(300)

// 새 창
const [popup] = await Promise.all([ctx.waitForEvent('page'), page.getByRole('button', { name: '사업자등록증 새 창에서 열기' }).first().click()])
await popup.waitForURL(/object\/sign\/client-documents/, { timeout: 8000 }).catch(() => {})
check('새 창에서 열기: 새 창이 서명 주소로 간다', /\/object\/sign\/client-documents\/.+a-biz\.pdf/.test(decodeURIComponent(popup.url())), popup.url())
await popup.close()

// 내려받기
const [download] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.getByRole('button', { name: '용역 계약서 내려받기' }).first().click()])
check('내려받기: 원래 한글 이름(용역계약서.hwp) 그대로 저장된다', download.suggestedFilename() === '용역계약서.hwp', download.suggestedFilename())
check('내려받기: 파일 내용이 저장소 파일 그대로', (await import('node:fs')).readFileSync(await download.path(), 'utf8') === 'HWP-BYTES')
void fetched

// 파일 교체 — 사업자등록증 글자 파일로
const beforePatches = patches.length
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: '사업자등록증 파일 교체' }).first().click()])
await chooser.setFiles({ name: '사업자등록증_새.txt', mimeType: 'text/plain', buffer: Buffer.from('사업자등록증 (법인사업자)\n등록번호 : 214-88-01232\n법인명(단체명) : 클라우드정밀(주)\n대표자 : 이대표', 'utf8') })
await page.waitForTimeout(2500)
const lastUpload = uploads[uploads.length - 1] ?? ''
check('파일 교체: 비공개 저장소 client-documents 에 올린다', lastUpload.startsWith(`${WS}/${CID}/businessRegistration/`) && lastUpload.endsWith('.txt'), lastUpload)
const saved = row.payload?.documents?.businessRegistration ?? {}
check('파일 교체: 업체 기록의 파일 이름 · 경로가 바뀐다', patches.length > beforePatches && saved.fileName === '사업자등록증_새.txt' && saved.storagePath === lastUpload, JSON.stringify(saved))
const inbox = row.payload?.factInbox ?? []
check('파일 교체: 글자에서 회사 정보 후보(사업자등록번호) — 확정하지 않는다', inbox.some((c) => c.key === 'businessNumber' && c.value === '214-88-01232') && row.payload.businessNumber === '123-45-67890', JSON.stringify(inbox).slice(0, 300))
const shown = (await page.locator('main').innerText()) ?? ''
check('파일 교체: 화면에 새 파일 이름', shown.includes('사업자등록증_새.txt'))
check('D-209 파일 교체: 옛 발급일(2026-09-01)을 물려받지 않음 · 올린 때 기록', !saved.issuedAt && !saved.validUntil && !!saved.uploadedAt, JSON.stringify(saved))

// D-148: 고객 플랫폼 '확인 완료' — 서류함 사업자등록증 칸(이미 파일 있음)을 덮지 않고 '사업자등록증 (2)' 칸으로
const bizBefore = row.payload?.documents?.businessRegistration?.storagePath
await page.goto(`${BASE}/ops/clients/${CID}?tab=portal`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
await page.getByRole('button', { name: '확인 완료' }).first().click()
await page.waitForTimeout(1500)
const afterVerify = row.payload ?? {}
const biz2 = (afterVerify.customDocuments ?? []).find((d) => d.label === '사업자등록증 (2)')
check('확인 완료: 사업자등록증 칸의 기존 파일은 그대로(덮지 않음)', !!bizBefore && afterVerify.documents?.businessRegistration?.storagePath === bizBefore, `${bizBefore} → ${afterVerify.documents?.businessRegistration?.storagePath}`)
check("확인 완료: 고객 파일은 '사업자등록증 (2)' 칸에", !!biz2 && afterVerify.documents?.[biz2.key]?.storagePath === `${WS}/portal/lnk1/456-biz.pdf`, JSON.stringify(biz2))

// D-148: 고객과 주고받은 파일 → [서류함에 넣기] (종류 '기타' · 파일 이름 '2025 재무제표.png' → 재무제표 칸)
await page.goto(`${BASE}/ops/clients/${CID}?tab=docs`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
await page.getByTestId('portal-file-pd1').click()
await page.waitForFunction(() => !!document.querySelector('[data-testid="portal-filed-pd1"]'), null, { timeout: 30000 })
// 화면은 먼저 바뀌고 저장(PATCH)은 조금 뒤 — 저장이 닿을 때까지 기다린다(최대 10초 · 뒤에서 여럿 돌 때 늦던 것)
for (let i = 0; i < 100 && !row.payload?.documents?.financialStatements?.storagePath; i++) await page.waitForTimeout(100)
const fin = row.payload?.documents?.financialStatements ?? {}
check('서류함에 넣기: 고객 파일이 재무제표 칸에(같은 보관함 경로)', fin.storagePath === `${WS}/portal/lnk1/123-fin.png` && fin.fileName === '2025 재무제표.png', JSON.stringify(fin))
check("서류함에 넣기: '서류함 … 칸에 있음' 으로 바뀜", ((await page.getByTestId('portal-filed-pd1').innerText()) ?? '').includes('재무제표'))

// D-146/147: 서류 다시 분류 — 보관함 파일을 서명 주소로 받아 글자를 읽고 제목으로 옮긴다
await page.goto(`${BASE}/ops/clients/${CID}?tab=docs`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
check('다시 분류 전: 중소기업 확인서 만료(엉뚱한 서류)', ((await page.locator('main').innerText()) ?? '').includes('만료됨'))
const fetchedBefore = fetched.length
await page.getByTestId('doc-resort').click()
await page.getByTestId('resort-sheet').waitFor()
await page.waitForFunction(() => !document.querySelector('[data-testid="resort-reading"]'), null, { timeout: 30000 })
const rmoves = await page.getByTestId('resort-move').allInnerTexts()
check('다시 분류: 보관함에서 파일을 받아 읽었다', fetched.slice(fetchedBefore).some((f) => f.key.endsWith('d-scan0001.txt')), JSON.stringify(fetched.slice(fetchedBefore)))
check('다시 분류: 글자 제목으로 — 스캔0001.txt 를 중소기업 확인서 → 졸업증명서', rmoves.length === 1 && rmoves[0].includes('스캔0001.txt') && rmoves[0].includes('졸업증명서') && rmoves[0].includes('서류 제목'), rmoves.join(' || '))
await page.getByTestId('resort-apply').click()
await page.waitForTimeout(1500)
const rdocs = row.payload?.documents ?? {}
const gradCell = (row.payload?.customDocuments ?? []).find((d) => d.label === '졸업증명서')
check('다시 분류 후: 졸업증명서 새 칸에 같은 보관함 경로 · 중소기업 확인서 칸은 비움', !!gradCell && rdocs[gradCell.key]?.storagePath === `${WS}/${CID}/smeCertificate/d-scan0001.txt` && !rdocs.smeCertificate?.storagePath, JSON.stringify({ gradCell, sme: rdocs.smeCertificate }))
check('다시 분류 후: 만료됨 사라짐', !((await page.locator('main').innerText()) ?? '').includes('만료됨'))

// 파일 지우기 — 서류함에서만 빠지고 보관함 파일은 그대로
await openAllDocs()
await page.getByTestId(`doc-remove-${gradCell?.key}`).click()
await page.getByTestId(`doc-remove-${gradCell?.key}-yes`).click()
await page.waitForTimeout(1200)
check('파일 지우기: 졸업증명서 칸이 서류함에서 빠짐', !(row.payload?.customDocuments ?? []).some((d) => d.key === gradCell?.key))
check('파일 지우기: 보관함 파일은 지우지 않음(되돌릴 수 없는 삭제 0)', deletes.length === 0, deletes.join(' | '))

/* ---- D-209 ---- */
// Esc — 폴더 보기 파일 창 위의 미리보기에서 Esc 는 미리보기만 닫는다
await page.goto(`${BASE}/ops/clients/${CID}?tab=docs`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
await page.getByTestId('doc-view-folder').click()
await page.locator('[data-testid="folder-file"]', { hasText: '현장사진.png' }).first().click()
await page.getByTestId('folder-file-sheet').waitFor()
await page.getByTestId('folder-file-sheet').getByRole('button', { name: /미리보기/ }).first().click()
await pv.waitFor({ timeout: 8000 })
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
check('D-209 Esc — 미리보기만 닫히고 아래 파일 창은 남음(예전: 둘 다 닫힘)', (await pv.count()) === 0 && (await page.getByTestId('folder-file-sheet').count()) === 1)
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
check('D-209 Esc 한 번 더 → 파일 창 닫힘', (await page.getByTestId('folder-file-sheet').count()) === 0)
await page.getByTestId('doc-view-list').click()
// 자동 올리기 — 한 파일을 저장소가 거절해도 창이 남고 빨간 줄 · [다시 올리기]
failBig = true
await page.getByTestId('client-upload').click()
await page.getByLabel('서류 파일 고르기').last().setInputFiles([
  { name: 'ok-memo.txt', mimeType: 'text/plain', buffer: Buffer.from('회의 메모', 'utf8') },
  { name: 'TOO-BIG-scan.txt', mimeType: 'text/plain', buffer: Buffer.from('큰 스캔', 'utf8') },
])
await page.waitForFunction(() => !!document.querySelector('[data-testid="bulk-item"][data-status="error"]'), null, { timeout: 30000 })
await page.waitForTimeout(800)
const bodyText = (await page.locator('body').innerText()) ?? ''
const failRows = await page.locator('[data-testid="bulk-item"][data-status="error"]').count()
check('D-209 자동 올리기: 못 올린 1건은 창에 빨간 줄로 남음(창이 닫히지 않음) · 알림에 "못 올린 1건" · 업체 이름', failRows === 1 && (await page.getByTestId('bulk-retry').count()) === 1 && bodyText.includes('못 올린 1건') && bodyText.includes('클라우드정밀(주) —'), JSON.stringify({ failRows, has: bodyText.includes('못 올린 1건') }))
// D-212: 못 올린 파일이 업체 올리기 기록에도 남는다(창을 닫아도 맞춤 추천에서 다시 올리기)
const failedLog = row.payload?.docUploads?.[0]?.failed ?? []
check('D-212 못 올린 파일이 올리기 기록에 남음(이름 · 까닭)', failedLog.length === 1 && failedLog[0].fileName === 'TOO-BIG-scan.txt' && /너무 큽니다/.test(failedLog[0].reason), JSON.stringify(failedLog))
failBig = false
await page.getByTestId('bulk-retry').click()
await page.waitForFunction(() => !document.querySelector('[data-testid="bulk-item"][data-status="error"]') && !document.querySelector('[data-testid="bulk-item"][data-status="uploading"]'), null, { timeout: 30000 })
await page.waitForTimeout(800)
const big = Object.values(row.payload?.documents ?? {}).find((d) => d?.fileName === 'TOO-BIG-scan.txt')
check('D-209 [다시 올리기] → 그 파일도 서류함에 들어감', !!big?.storagePath, JSON.stringify(big))
check('D-212 다시 올려 성공하면 최신 올리기 기록에 못 올린 파일 없음', !(row.payload?.docUploads?.[0]?.failed?.length), JSON.stringify(row.payload?.docUploads?.[0]?.failed))
// D-212: 저장소가 잠깐 멈춰도(503) 알아서 한 번 더 — 빨간 줄 없이 들어간다
await page.goto(`${BASE}/ops/clients/${CID}?tab=docs`, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await page.getByTestId('client-upload').click()
await page.getByLabel('서류 파일 고르기').last().setInputFiles([{ name: 'FLAKY-memo.txt', mimeType: 'text/plain', buffer: Buffer.from('회의 메모 두 번째', 'utf8') }])
for (let i = 0; i < 80 && !Object.values(row.payload?.documents ?? {}).some((d) => d?.fileName === 'FLAKY-memo.txt'); i += 1) await page.waitForTimeout(250)
await page.waitForTimeout(500)
const flakyKey = Object.keys(flakyHits)[0] ?? ''
const flakyDoc = Object.values(row.payload?.documents ?? {}).find((d) => d?.fileName === 'FLAKY-memo.txt')
const flakyErr = await page.locator('[data-testid="bulk-item"][data-status="error"]').count()
check('D-212 저장소가 처음 한 번 503 → 알아서 한 번 더 올려 서류함에 들어감 · 빨간 줄 0', flakyHits[flakyKey] === 2 && !!flakyDoc?.storagePath && flakyErr === 0, JSON.stringify({ flakyHits, flakyErr, flakyDoc }))

// D-1069: 서류함에 이미 있는 파일을 또 올리면 '(2)' 칸을 조용히 만들지 않는다 — 어느 칸에 있는지 말하고, 그래도 올리기는 사람이 누를 때만
{
  const FLAKY = { name: 'FLAKY-memo.txt', mimeType: 'text/plain', buffer: Buffer.from('회의 메모 두 번째', 'utf8') }
  const holding = () => Object.values(row.payload?.documents ?? {}).filter((d) => d?.fileName === 'FLAKY-memo.txt').length
  await page.goto(`${BASE}/ops/clients/${CID}?tab=docs`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const cells = Object.keys(row.payload?.documents ?? {}).length
  await page.getByTestId('client-upload').click()
  await page.getByLabel('서류 파일 고르기').last().setInputFiles([FLAKY])
  const known = page.getByTestId('bulk-known')
  await known.waitFor({ timeout: 8000 })
  await page.waitForTimeout(1500)
  const said = await known.innerText()
  if (process.env.SHOT_KNOWN) await page.screenshot({ path: process.env.SHOT_KNOWN })
  check("D-1069 이미 있는 파일을 또 올리면 — '이미 서류함에 있는 파일 1개' + 어느 칸인지 · 새 칸 0 · 올리기 0", /이미 서류함에 있는 파일 1개/.test(said) && said.includes('FLAKY-memo.txt →') && holding() === 1 && Object.keys(row.payload?.documents ?? {}).length === cells && (await page.getByTestId('bulk-item').count()) === 0, JSON.stringify({ said, n: holding() }))
  await page.getByTestId('bulk-known-again').click()
  for (let i = 0; i < 60 && holding() < 2; i += 1) await page.waitForTimeout(250)
  check('D-1069 [그래도 올리기] → 그때만 한 칸 더 들어감', holding() === 2, String(holding()))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
}

// D-212: 직접 만든 칸을 고객에게 공유하면 제목이 그 칸 이름(예전: 'customdoc_photo')
await page.goto(`${BASE}/ops/clients/${CID}?tab=portal`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
const shareBtn = page.getByRole('button', { name: '현장 사진 공유' })
const mainText = (await page.locator('main').innerText().catch(() => '')) ?? ''
check('D-212 고객에게 공유: 단추 이름이 칸 이름(현장 사진) · customdoc_ 글자 없음', (await shareBtn.count()) === 1 && !mainText.includes('customdoc_'), mainText.match(/내 서류함 파일을 고객에게 공유[\s\S]{0,200}/)?.[0] ?? mainText.slice(0, 200))
if (await shareBtn.count()) {
  await shareBtn.click()
  await page.getByRole('alertdialog').getByRole('button', { name: '공유' }).click()
  await page.waitForTimeout(800)
}
check('D-212 고객에게 공유: 고객 화면 제목 = 현장 사진', shared.length === 1 && shared[0]?.title === '현장 사진', JSON.stringify(shared))

// D-889 · D-883 AI 비서에 붙인 파일 → "서류함에 넣어줘 해당회사" — 클라우드 모드에서 원본이 실제로 저장소에 올라가고 업체 기록(payload)에 칸이 생기는지
//   (대표가 겪은 것: AI 비서가 "옮겼습니다" 라고만 하고 서류함에는 없었다 — 이 길은 AI 를 부르지 않는다)
{
  const pa = await ctx.newPage()
  const paErrors = []
  pa.on('pageerror', (e) => paErrors.push(String(e)))
  const upBefore = uploads.length
  const patchBefore = patches.length
  await pa.goto(`${BASE}/assistant`, { waitUntil: 'networkidle' })
  await pa.getByTestId('assistant-page').waitFor({ timeout: 15000 }).catch(() => {})
  await pa.waitForTimeout(600)
  await pa.getByTestId('as-file-input').setInputFiles({ name: '벤처기업확인서_클라우드.txt', mimeType: 'text/plain', buffer: Buffer.from('벤처기업확인서\n기업명: 주식회사 클라우드정밀\n사업자등록번호: 123-45-67890\n확인유형: 혁신성장유형\n유효기간: 2026-12-10 ~ 2029-12-09', 'utf8') })
  await pa.waitForFunction(() => /벤처기업확인서_클라우드/.test(document.querySelector('[data-testid="as-files"]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {})
  await pa.getByTestId('as-input').fill('서류함에 넣어줘 해당회사')
  await pa.getByTestId('as-send').click()
  await pa.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((e) => (e.textContent ?? '').includes('서류함에 넣었어요')), null, { timeout: 60000 }).catch(() => {})
  await pa.waitForTimeout(500)
  const thread = (await pa.getByTestId('as-thread').innerText().catch(() => '')) ?? ''
  const upNew = uploads.slice(upBefore)
  const savedDoc = Object.entries(row.payload?.documents ?? {}).find(([, d]) => d?.fileName === '벤처기업확인서_클라우드.txt')
  check('D-889 클라우드: AI 비서 파일 + "서류함에 넣어줘 해당회사" → 서류 속 회사(클라우드정밀)로 서류 올리기 → 저장 뒤 \'넣었어요\'', thread.includes('클라우드정밀(주) 서류 올리기를 열었어요') && thread.includes('클라우드정밀(주) 서류함에 넣었어요'), thread.slice(-300))
  check('D-889 클라우드: 원본이 저장소에 실제로 올라감(그 업체 폴더) · 업체 기록에 그 칸 · 저장 경로', upNew.length === 1 && upNew[0].startsWith(`${WS}/${CID}/`) && patches.length > patchBefore && !!savedDoc?.[1]?.storagePath && savedDoc[1].received === true, JSON.stringify({ upNew, savedDoc }))
  check("D-889 클라우드: '원본은 클라우드 연결 뒤에 보관' 안내가 없음(실제로 보관했으므로) · 화면은 AI 비서 그대로", !thread.includes('클라우드 연결 뒤에 보관') && pa.url().includes('/assistant'), pa.url())
  // 파일 없이 "○○ 서류 올리기 창 열어 줘"(AI 가 내미는 말) → 그 업체 서류 올리기 창이 그 자리에서 열리고, 창에서 고른 파일이 저장소에 올라간다
  //   (원본이 사라진 대화에서 "넣어줘" 라고 했을 때 열리는 창과 같은 창이다 — e2e/assistant.mjs V4 · V4c)
  await pa.getByTestId('as-new').click()
  const up2 = uploads.length
  await pa.getByTestId('as-input').fill('클라우드정밀 서류 올리기 창 열어 줘')
  await pa.getByTestId('as-send').click()
  await pa.getByTestId('bulk-drop').waitFor({ timeout: 15000 }).catch(() => {})
  const opened = (await pa.getByTestId('bulk-drop').count()) === 1
  await pa.getByLabel('서류 파일 고르기').setInputFiles({ name: '납세증명서_클라우드.txt', mimeType: 'text/plain', buffer: Buffer.from('납세증명서\n상호: 주식회사 클라우드정밀\n유효기간: 2026-12-31', 'utf8') }).catch(() => {})
  await pa.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((e) => (e.textContent ?? '').includes('서류함에 넣었어요')), null, { timeout: 60000 }).catch(() => {})
  await pa.waitForTimeout(500)
  const t2 = (await pa.getByTestId('as-thread').innerText().catch(() => '')) ?? ''
  check("D-889 클라우드: \"클라우드정밀 서류 올리기 창 열어 줘\" → 빈 창이 그 자리에서 열림 → 창에서 고른 파일이 저장소에 올라감 · '넣었어요'", opened && uploads.length === up2 + 1 && t2.includes('클라우드정밀(주) 서류함에 넣었어요') && t2.includes('납세증명서_클라우드.txt'), JSON.stringify({ opened, n: uploads.length - up2, tail: t2.slice(-200) }))
  const paReal = paErrors.filter((e) => !/tesseract\.js@.*worker\.min\.js/.test(e))
  check('D-889 클라우드: AI 비서 화면 JS 오류 0', paReal.length === 0, paReal.join(' | '))
  await pa.close()
}

check('비공개 저장소: 공개 주소를 한 번도 쓰지 않았다', publicHits.length === 0, publicHits.join(' | '))
// 이 시험 환경은 바깥 CDN 에 못 나간다 — 사진 글자 인식(tesseract) 일꾼을 못 받아 생기는 오류만 뺀다(실제 사용자 PC 는 받는다).
// 그래도 다시 분류는 멈추지 않고 끝나야 한다(위에서 확인).
const realErrors = errors.filter((e) => !/tesseract\.js@.*worker\.min\.js/.test(e))
check('JS 오류 없음(CDN 못 받는 글자 인식 일꾼 제외)', realErrors.length === 0, realErrors.join(' | '))

await browser.close()
stop()
console.log(`\n서류 파일(클라우드): ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
