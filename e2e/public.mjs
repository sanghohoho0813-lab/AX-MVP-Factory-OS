/**
 * D-1062 손님이 여는 화면(/ask · /up) — 망이 끊기고 · 멈추고 · 주소가 잘린 채로 열어 본다(서버 함수 · 보관함은 흉내).
 *   node e2e/public.mjs [사진 폴더]     (dist-qa-public 으로 따로 빌드하고 4541 에 띄운다 · PUBLIC_NO_BUILD=1 이면 빌드 건너뜀)
 */
import { chromium } from 'playwright'
import { spawn, execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const PORT = Number(process.env.PUBLIC_PORT ?? 4541)
const BASE = `http://localhost:${PORT}`
const OUT = 'dist-qa-public'
const SHOTS = process.argv[2] || ''
let pass = 0
let fail = 0
const check = (name, ok, detail) => {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail)}`)
}
if (!process.env.PUBLIC_NO_BUILD) execSync(`npx vite build --outDir ${OUT} --emptyOutDir`, { stdio: 'ignore', env: { ...process.env, VITE_DATA_MODE: 'supabase', VITE_SUPABASE_URL: 'https://qaproject.supabase.co', VITE_SUPABASE_ANON_KEY: 'qa-anon' } })
const server = spawn('npx', ['vite', 'preview', '--outDir', OUT, '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true })
const stop = () => {
  try {
    process.kill(-server.pid)
  } catch {
    /* 이미 꺼짐 */
  }
}
process.on('exit', stop)
for (let i = 0; i < 40; i += 1) {
  if (await fetch(BASE).then((r) => r.ok, () => false)) break
  await new Promise((r) => setTimeout(r, 250))
}
const SLUG = 'a1b2c3d4e5f6a7b8c9d0'
const ASK = '0a1b2c3d4e5f'
const dir = join(tmpdir(), `qa-public-${process.pid}`)
mkdirSync(dir, { recursive: true })
const photo = (n, size = 2000) => {
  const p = join(dir, n)
  writeFileSync(p, Buffer.alloc(size, 7))
  return p
}
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } })
const json = (b, status = 200) => ({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(b) })

/** net.at(kind, n번째) → 'cut' 끊김 · 'lost' 서버에는 들어갔는데 답이 끊김 · 'closed' */
async function guest(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', ...opts })
  const net = { at: () => '', slow: 0, seen: {}, asks: [], ups: [], names: [], closed: false }
  await ctx.route('https://qaproject.supabase.co/**', async (route) => {
    const req = route.request()
    const path = decodeURIComponent(new URL(req.url()).pathname)
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
    const kind = path.includes('/storage/') ? 'put' : path.split('/rpc/')[1] ?? path
    net.seen[kind] = (net.seen[kind] ?? 0) + 1
    const how = net.at(kind, net.seen[kind])
    if (net.slow) await new Promise((r) => setTimeout(r, net.slow))
    try {
      if (how === 'cut') return await route.abort('internetdisconnected')
      const body = kind === 'put' ? {} : JSON.parse(req.postData() || '{}')
      if (kind === 'public_intake_form') return await route.fulfill(json({ title: '가람컨설팅 상담 신청', intro: '정책자금 · 인증 상담', again: false }))
      if (kind === 'public_intake_submit') {
        // 하루 안에 같은 연락처는 처음 글만 남는다(0027)
        const p = body.p_payload
        if (!net.asks.some((x) => x.phone.replace(/\D/g, '') === p.phone.replace(/\D/g, ''))) net.asks.push(p)
        return how === 'lost' ? await route.abort('connectionreset') : await route.fulfill(json('ok'))
      }
      if (kind === 'public_upload_form') return await route.fulfill(json(net.closed ? null : { title: '(주)한빛정밀', note: '', docs: [{ key: 'bizReg', label: '사업자등록증' }], expiresAt: '2027-01-20T00:00:00Z', sent: [] }))
      if (kind === 'public_upload_reserve') {
        if (net.closed || how === 'closed') return await route.fulfill(json({ status: 'closed' }))
        net.names.push(body.p_file_name)
        return await route.fulfill(json({ status: 'ok', id: String(net.names.length), path: `w/c/upload-link/l/${net.names.length}.jpg` }))
      }
      if (kind === 'put') return await route.fulfill(json({ Key: 'x' }))
      if (kind === 'public_upload_done') {
        if (!net.ups.includes(body.p_path)) net.ups.push(body.p_path)
        return how === 'lost' ? await route.abort('connectionreset') : await route.fulfill(json('ok'))
      }
      return await route.fulfill(json({}, 404))
    } catch {
      /* 창이 닫힘 */
    }
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  return { ctx, page, net, errors, T: (id) => page.getByTestId(id), text: async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ') }
}
const shot = async (page, name) => SHOTS && (mkdirSync(SHOTS, { recursive: true }), await page.screenshot({ path: join(SHOTS, `${name}.png`) }))
const over = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const pick = (g, files, i = 0) => g.page.locator('input[type=file]').nth(i).setInputFiles(files)

/* ---------- 서류 올리기 ---------- */
{
  const g = await guest()
  await g.page.goto(`${BASE}/up/${SLUG}`)
  await g.T('up-title').waitFor()
  g.net.slow = 700
  await pick(g, [1, 2, 3].map((n) => photo(`IMG_${n}.jpg`)))
  await g.page.waitForFunction(() => /2\/3/.test(document.body.innerText))
  const mid = await g.T('up-all-done').innerText()
  const asked = await g.page.evaluate(() => {
    const e = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(e)
    return e.defaultPrevented
  })
  await shot(g.page, 'up-올리는중')
  check('올리기1 한 장이 올라갔어도 남은 사진이 있으면 — "올리는 중이에요 — 창을 닫지 마세요"(다 올리셨어요 아님) · 창을 닫으려 하면 묻는다', /올리는 중이에요/.test(mid) && !/다 올리셨어요|닫으셔도/.test(mid) && asked, { mid, asked })
  await g.page.waitForFunction(() => /다 올리셨어요/.test(document.body.innerText), null, { timeout: 20000 })
  check('올리기2 셋 다 올라간 뒤에만 "다 올리셨어요"', g.net.ups.length === 3 && /닫으셔도 돼요/.test(await g.T('up-all-done').innerText()))
  await g.ctx.close()
}
{
  const g = await guest()
  await g.page.goto(`${BASE}/up/${SLUG}`)
  await g.T('up-title').waitFor()
  // 넷째부터 망이 끊긴다
  let down = true
  g.net.at = (k) => (down && k !== 'public_upload_form' && g.net.names.length >= 3 && g.net.ups.length >= 3 ? 'cut' : '')
  await pick(g, Array.from({ length: 10 }, (_, i) => photo(`IMG_${i + 11}.jpg`)))
  await g.T('up-retry').waitFor({ timeout: 40000 })
  const err = await g.text()
  await shot(g.page, 'up-못올린것')
  check('올리기3 3장만 올라가고 끊김 — 못 올린 수를 다 말함(7개) · "다 올리셨어요" 아님 · [못 올린 7개 다시 올리기] 48px 이상 · 넘침 0', /7개는 못 올렸어요/.test(err) && /외 4개/.test(err) && !/다 올리셨어요/.test(err) && /못 올린 7개 다시 올리기/.test(err) && (await g.T('up-retry').boundingBox()).height >= 48 && (await over(g.page)) <= 0, err.slice(0, 500))
  down = false
  await g.T('up-retry').click()
  await g.page.waitForFunction(() => /다 올리셨어요/.test(document.body.innerText), null, { timeout: 30000 })
  check('올리기4 다시 고르지 않고 단추 한 번으로 나머지 7장 · 앞서 간 3장은 다시 안 보냄', g.net.ups.length === 10 && (await g.T('up-retry').count()) === 0, g.net.ups.length)
  await g.ctx.close()
}
{
  const g = await guest()
  await g.page.goto(`${BASE}/up/${SLUG}`)
  await g.T('up-title').waitFor()
  g.net.at = (k, n) => (k === 'public_upload_done' && n === 1 ? 'lost' : '')
  await pick(g, { name: `${'긴이름'.repeat(45)}.pdf`, mimeType: 'application/pdf', buffer: Buffer.alloc(1500, 7) })
  await g.page.waitForFunction(() => /다 올리셨어요/.test(document.body.innerText), null, { timeout: 20000 })
  check('올리기5 파일은 갔는데 마지막 답만 끊김 → 스스로 다시 물어 "올렸어요"(두 벌 0) · 135자 이름도 확장자를 지켜 올라감', g.net.ups.length === 1 && g.net.names.length === 1 && g.net.names[0].endsWith('.pdf') && g.net.names[0].length <= 120, g.net.names)
  await pick(g, [photo('설치.exe')])
  await g.page.waitForFunction(() => /형식은 올릴 수 없어요/.test(document.body.innerText))
  const t = await g.text()
  check('올리기6 받을 수 없는 파일은 까닭을 말하고 — 다시 올리기 단추 없음 · "다 올리셨어요 · 닫으셔도 돼요" 로 덮지 않음', (await g.T('up-retry').count()) === 0 && /받지 못한 파일이 1개/.test(t) && !/다 올리셨어요/.test(t), t.slice(0, 400))
  await g.ctx.close()
}
{
  const g = await guest()
  await g.page.goto(`${BASE}/up/${SLUG}`)
  await g.T('up-title').waitFor()
  g.net.at = (k, n) => (k === 'public_upload_reserve' && n === 3 ? 'closed' : '')
  await pick(g, [1, 2, 3, 4].map((n) => photo(`DOC_${n}.jpg`)))
  await g.T('up-closed-sent').waitFor({ timeout: 20000 })
  const t = await g.text()
  await shot(g.page, 'up-도중닫힘')
  check('올리기7 올리는 도중 주소가 닫힘 — 이미 전달된 2개를 먼저 말하고 나머지 2개는 새 주소로', /이미 올리신 2개는 전달됐어요/.test(t) && /DOC_1\.jpg · DOC_2\.jpg/.test(t) && /나머지 2개/.test(t), t)
  await g.ctx.close()
}

/* ---------- 상담 신청 ---------- */
const fill = async (g, o = {}) => {
  await g.T('intake-name').fill(o.name ?? '한가람')
  await g.T('intake-phone').fill(o.phone ?? '010-7777-0001')
  await g.T('intake-message').fill(o.message ?? '정책자금이 궁금해요')
  await g.T('intake-consent').check()
}
{
  const g = await guest()
  await g.page.goto(`${BASE}/ask/${ASK}`)
  await g.T('intake-form').waitFor()
  await fill(g, { phone: '010-7777-001' })
  await g.T('intake-submit').click()
  const bad = await g.T('intake-problem').innerText()
  check('신청1 한 자리 빠진 번호 — 보내지 않고 다시 확인해 달라고', /한두 자리/.test(bad) && g.net.asks.length === 0, bad)
  await g.page.reload()
  await g.T('intake-form').waitFor()
  check('신청2 다시 열려도 적은 글이 남음 · 동의는 다시', (await g.T('intake-message').inputValue()) === '정책자금이 궁금해요' && (await g.T('intake-name').inputValue()) === '한가람' && !(await g.T('intake-consent').isChecked()))
  await g.T('intake-phone').fill('010.7777.0001')
  await g.T('intake-consent').check()
  g.net.at = (k, n) => (k === 'public_intake_submit' && n === 1 ? 'lost' : '')
  await g.T('intake-submit').click()
  await g.T('intake-problem').waitFor()
  const cut = await g.T('intake-problem').innerText()
  await g.T('intake-message').fill('특허도 같이 봐 주세요')
  await g.T('intake-submit').click()
  await g.T('intake-maybe').waitFor({ timeout: 8000 })
  const t = await g.text()
  await shot(g.page, 'ask-모름')
  check('신청3 답이 끊긴 뒤 글을 고쳐 다시 보냄 — 들어간 것은 처음 글 하나 · "고쳐 적으신 글까지 전달됐는지는 확인하지 못했어요" · 점을 찍은 번호도 숫자로', g.net.asks.length === 1 && g.net.asks[0].message.includes('정책자금') && g.net.asks[0].phone === '010-7777-0001' && /확인하지 못했어요/.test(t) && !/잘 전달됐어요/.test(t) && /연결|인터넷/.test(cut), { t, cut, asks: g.net.asks })
  await g.page.reload()
  await g.T('intake-form').waitFor()
  check('신청4 보낸 뒤에는 적던 글이 남지 않음', (await g.T('intake-message').inputValue()) === '' && (await g.T('intake-name').inputValue()) === '')
  await fill(g, { name: '나새벽', phone: '010-8888-0002', message: '' })
  await g.T('intake-submit').click()
  await g.T('intake-done').waitFor()
  check('신청5 보통 신청은 예전 그대로 "보냈어요 — 곧 연락드릴게요"', /잘 전달됐어요/.test(await g.text()) && g.net.asks.length === 2 && g.errors.length === 0, g.errors)
  await g.ctx.close()
}

/* ---------- D-1116 눌러서 답하는 칸 ---------- */
{
  const g = await guest()
  await g.page.goto(`${BASE}/ask/${ASK}?by=k7qm2pa`)
  await g.T('intake-form').waitFor()
  const chip = (name, v) => g.page.locator(`[data-testid="intake-${name}-pick"][data-pick="${v}"]`)
  const on = async (name) => g.page.locator(`[data-testid="intake-${name}-pick"][aria-pressed="true"]`).allInnerTexts()
  await shot(g.page, 'ask-누르기전')
  check('누르기1 처음 — 무엇이 궁금한지가 맨 위 · 직원 수는 회사 형태를 고르기 전에는 묻지 않음', (await g.T('intake-topics-pick').count()) === 6 && (await g.T('intake-staff').count()) === 0 && (await g.T('intake-topics').boundingBox()).y < (await g.T('intake-name').boundingBox()).y)
  await chip('topics', '잘 모르겠어요').click()
  await chip('topics', '직원 채용 지원금').click()
  await chip('topics', '사업 자금 · 대출').click()
  check("누르기2 '잘 모르겠어요' 는 다른 것을 고르면 저절로 빠짐 · 여러 개", JSON.stringify(await on('topics')) === JSON.stringify(['사업 자금 · 대출', '직원 채용 지원금']), await on('topics'))
  await chip('biz', '법인').click()
  await chip('staff', '직원 5~9명').click()
  await chip('call', '오전').click()
  await chip('call', '저녁').click()
  check('누르기3 한 개만 고르는 칸은 바꿔 누르면 바뀜', JSON.stringify([await on('biz'), await on('staff'), await on('call')]) === JSON.stringify([['법인'], ['직원 5~9명'], ['저녁']]))
  const small = await g.page.locator('form button').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 48).map((e) => e.textContent))
  const wide = await g.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('누르기4 단추 48px 이상 · 옆으로 넘침 0', small.length === 0 && wide <= 0, { small, wide })
  await g.page.reload()
  await g.T('intake-form').waitFor()
  check('누르기5 다시 열려도 누른 답이 남음', (await on('topics')).length === 2 && (await on('staff'))[0] === '직원 5~9명' && (await on('call'))[0] === '저녁')
  await shot(g.page, 'ask-누른뒤')
  await g.T('intake-name').fill('도하늘')
  await g.T('intake-phone').fill('010-7777-0009')
  await g.T('intake-consent').check()
  await g.T('intake-submit').click()
  await g.T('intake-done').waitFor({ timeout: 8000 })
  check('누르기6 글을 한 자도 안 적어도 — 소개 표시 뒤에 누른 답 한 줄이 실려 감', g.net.asks.at(-1)?.message === '(소개 k7qm2pa) (눌러 주신 답: 사업 자금 · 대출, 직원 채용 지원금 / 법인 / 직원 5~9명 / 전화는 저녁)', g.net.asks.at(-1))
  await g.page.reload()
  await g.T('intake-form').waitFor()
  check('누르기7 보낸 뒤에는 누른 답도 비어 있음 · JS 오류 0', (await on('topics')).length === 0 && g.errors.length === 0, g.errors)
  await g.ctx.close()
}

/* ---------- 주소 · 조각 ---------- */
{
  const g = await guest()
  for (const [p, id] of [[`/up/${SLUG}).`, 'up-title'], [`/up/${SLUG}%20`, 'up-title'], [`/ask/${ASK},`, 'intake-form'], [`/up/${SLUG.slice(0, 14)}`, 'link-broken'], ['/ask/0a1b', 'link-broken']]) {
    await g.page.goto(BASE + p)
    const ok = await g.T(id).waitFor({ timeout: 8000 }).then(() => true, () => false)
    const t = await g.text()
    check(`주소 — ${p} → ${id === 'link-broken' ? "'주소가 잘린 것 같아요'(로그인 화면 아님)" : '그대로 열림'}`, ok && !/로그인|비밀번호/.test(t.replace('로그인 없이', '')), t.slice(0, 160))
    if (id === 'link-broken') await shot(g.page, 'link-잘림')
  }
  await g.ctx.close()
}
for (const [p, re] of [[`/up/${SLUG}`, /UploadFormPage/], [`/ask/${ASK}`, /IntakeFormPage/]]) {
  const g = await guest()
  let cut = true
  // 화면 조각만 막는다 — index.html 이 적어 둔 맨 처음 조각은 온다
  const html = await (await fetch(BASE + p)).text()
  const entry = [...html.matchAll(/assets\/[^"']+\.js/g)].map((m) => m[0])
  await g.ctx.route(`${BASE}/assets/*.js`, (route) => (cut && !entry.some((e) => route.request().url().endsWith(e)) ? route.abort('internetdisconnected') : route.continue()))
  await g.page.goto(BASE + p)
  const shown = await g.T('page-not-loaded').waitFor({ timeout: 12000 }).then(() => true, () => false)
  const t = await g.text()
  await shot(g.page, `조각-${p.slice(1, 4).replace('/', '')}`)
  cut = false
  if (shown) await g.T('page-reopen').click()
  const back = await g.T(re.source.startsWith('Upload') ? 'up-title' : 'intake-form').waitFor({ timeout: 10000 }).then(() => true, () => false)
  check(`조각 — ${p.slice(0, 4)} 화면 조각을 못 받으면 흰 화면 대신 "잠깐 연결이 안 됐어요" [다시 열기] → 되돌아오면 열림 · OS 이름 0`, shown && /잠깐 연결이 안 됐어요/.test(t) && !/MIRAE|미래AI랩/.test(t) && back, { shown, back, t: t.slice(0, 200) })
  await g.ctx.close()
}

/* ---------- D-1088 오래된 휴대폰 ---------- */
// iOS 16.3 까지의 사파리는 뒤돌아보기 정규식이 하나만 있어도 그 조각을 통째로 못 읽는다 — 공개 화면이 받는 조각에는 없어야 한다
for (const p of [`/up/${SLUG}`, `/ask/${ASK}`]) {
  const g = await guest()
  const js = new Set()
  g.page.on('request', (r) => /\/assets\/[^?]+\.js/.test(r.url()) && js.add(r.url()))
  await g.page.goto(BASE + p)
  await g.T(p.startsWith('/up') ? 'up-title' : 'intake-form').waitFor()
  await g.page.waitForTimeout(300)
  const bad = []
  for (const u of js) {
    const t = await (await fetch(u)).text()
    const m = /.{0,40}\(\?<[=!].{0,30}/.exec(t)
    if (m) bad.push(`${u.split('/').pop()} ${m[0]}`)
  }
  check(`옛 휴대폰1 ${p.slice(0, 4)} — 받는 조각 ${js.size}개에 오래된 사파리가 못 읽는 글 0`, js.size > 5 && bad.length === 0, bad)
  await g.ctx.close()
}
// 그 사파리처럼 — 그 정규식을 만들면 오류
const OLD = () => {
  const R = RegExp
  const guard = (a) => {
    if (/\(\?<[=!]/.test(String(a[0]))) throw new SyntaxError('Invalid regular expression: invalid group specifier name')
  }
  window.RegExp = new Proxy(R, { construct: (t, a) => (guard(a), new t(...a)), apply: (t, th, a) => (guard(a), t(...a)) })
}
for (const [p, id] of [[`/up/${SLUG}`, 'up-title'], [`/ask/${ASK}`, 'intake-form']]) {
  const g = await guest()
  await g.page.addInitScript(OLD)
  await g.page.goto(BASE + p)
  const ok = await g.T(id).waitFor({ timeout: 8000 }).then(() => true, () => false)
  check(`옛 휴대폰2 ${p.slice(0, 4)} — 옛 사파리에서도 그대로 열림 · 안내 0`, ok && !/오래돼서/.test(await g.text()), (await g.text()).slice(0, 200))
  await g.ctx.close()
}
{
  const g = await guest({ permissions: ['clipboard-read', 'clipboard-write'] })
  await g.page.addInitScript(OLD)
  await g.page.goto(`${BASE}/login`)
  await g.page.waitForTimeout(1500)
  const t = await g.text()
  check('옛 휴대폰3 앱 — 끝없는 "불러오는 중" 대신 까닭과 길 · 로그인 칸까지 데려가지 않음', /인터넷 앱이 오래돼서 이 화면을 열 수 없어요/.test(t) && /소프트웨어 업데이트/.test(t) && !/불러오는 중|새로 고침해/.test(t) && !/비밀번호/.test(t), t)
  const btn = g.page.locator('#boot-old-copy')
  check('옛 휴대폰3 [주소 복사] 48px · 옆 넘침 0', (await btn.boundingBox()).height >= 48 && (await over(g.page)) <= 0)
  await shot(g.page, 'old-phone-앱')
  await btn.click()
  check('옛 휴대폰3 누르면 이 주소가 복사됨', /복사했어요/.test(await btn.innerText()) && (await g.page.evaluate(() => navigator.clipboard.readText())).endsWith('/login'), await btn.innerText())
  await g.ctx.close()
}
{
  // 공개 화면이 정말로 멈췄을 때(첫 조각을 못 읽음) — 부탁한 분께 보내라고
  const g = await guest()
  await g.ctx.route(`${BASE}/assets/*.js`, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: 'const a = /(?<x/' }))
  // 실제 배포에서는 /up/* 이 up.html 로 간다(vercel.json)
  const up = await (await fetch(`${BASE}/up.html`)).text()
  await g.ctx.route(`${BASE}/up/**`, (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: up }))
  await g.page.goto(`${BASE}/up/${SLUG}`)
  await g.page.waitForTimeout(1200)
  const t = await g.text()
  check('옛 휴대폰4 서류 올리기가 정말 멈췄으면 — 부탁하신 분께 카카오톡으로 · OS 이름 0', /오래돼서/.test(t) && /부탁하신 분께 카카오톡/.test(t) && !/MIRAE|미래AI랩/.test(t), t)
  await shot(g.page, 'old-phone-올리기')
  await g.ctx.close()
}

await browser.close()
stop()
console.log(`\npublic e2e: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
