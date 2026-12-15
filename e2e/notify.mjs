/**
 * qa:notify — D-906 먼저 알려 주기(이 기기 알림 · 아침 한 장 · 약속 n분 전 · 앱 아이콘 숫자).
 *
 * 시계는 2026-12-13 오전 8시 20분(한국)에 못 박고(clock.install — 시간은 흐르고 타이머도 돈다) fastForward 로 아침 · 약속 때까지 건너뛴다.
 * 알림 허락은 Playwright 가 준다(grantPermissions) · 띄운 알림은 서비스 워커의 showNotification 을 엿들어 센다(진짜도 띄운다) ·
 * 앱 아이콘 숫자는 navigator.setAppBadge 를 엿든다.
 *
 *  390   A 설정 › 내 설정 '먼저 알려 주기'(?focus=notify — 화면 안에 보임) 끔 · 서비스 워커 0 → [켬] → 서비스 워커 /sw.js · 켜졌다는 알림
 *          → 8시 31분 '오늘 아침 한 장'(글 = 브리핑 머리 글 · 이름 0) · 아이콘 숫자 = 늦은 할 일 + 오늘 남은 할 일
 *          → 알림을 누르면(서비스 워커의 notificationclick → 열린 창에 알림) '/?ask=오늘 브리핑해 줘' → 오늘 대화창이 브리핑 한 장 — 머리 글 = 알림 글
 *          → 9시 1분 '오전 9시 30분 한솔테크 미팅' 29분 전 · 9시 31분 선한식품 약속(오전 10시) → 누르면 그 업체 화면 · 같은 알림 두 번 0
 *          → 말 '알림 꺼 줘'(끔 · 아이콘 숫자 지움) · '알림 켜 줘'(켬) · '알림 어떻게 켜'(설정 줄로) · '알림 뭐 있어'(예전 그대로) · 넘침 0
 *        B 막아 둔 브라우저 — [켬] → '막혀 있어요' · 말 '알림 켜 줘' → 푸는 곳 한 장 · 서비스 워커 0
 *        C 알림이 없는 브라우저 — '이 기기는 아직 안 돼요' · 말 → '받을 수 없어요'
 *        D 허락은 있지만 끈 채 — 아침이 지나도 알림 0 · 서비스 워커 0 · 알림 조각을 받지 않음
 *        E 탭 둘 — 아침 한 장은 한 번만
 *  1440  설정 줄(켠 채) 사진
 *
 *   node e2e/notify.mjs http://localhost:4390 [사진 폴더]
 */
import { chunkPattern } from '../scripts/chunkAlias.mjs'
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { seedScript } from './seed.mjs'

process.env.TZ = 'Asia/Seoul'
const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true })
const START = new Date('2026-12-13T08:20:00+09:00')
const TODAY = '2026-12-13'
const MIN = 60_000

let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c || d === undefined ? '' : ' ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 600)}`)
}
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
/** 조건이 맞을 때까지(진짜 시간으로) 기다린다 — 페이지 시계는 가짜라 waitForFunction 대신 */
async function until(page, fn, arg, ms = 8000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await page.evaluate(fn, arg).catch(() => false)) return true
    await sleep(150)
  }
  return false
}
const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/** 띄운 알림 · 아이콘 숫자 엿듣기(진짜 알림도 그대로 띄운다) */
const SPY = `(() => {
  window.__shown = []
  window.__badge = []
  const P = window.ServiceWorkerRegistration && window.ServiceWorkerRegistration.prototype
  if (P && P.showNotification) {
    const orig = P.showNotification
    P.showNotification = function (title, opts) {
      window.__shown.push({ title, body: (opts && opts.body) || '', tag: (opts && opts.tag) || '', url: (opts && opts.data && opts.data.url) || '' })
      return orig.call(this, title, opts).catch(() => undefined)
    }
  }
  navigator.setAppBadge = (n) => { window.__badge.push(n); return Promise.resolve() }
  navigator.clearAppBadge = () => { window.__badge.push(0); return Promise.resolve() }
})()`

/** 오늘(12/13) 시각을 적은 할 일 하나 · 오늘 업체 약속 하나 */
const TODAY_DATA = `(() => {
  const j = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
  j.push({ id: 'jn_notify_1', workspaceId: null, ownerId: null, entryDate: '2026-12-12', entryType: 'follow_up', content: '오전 9시 30분 한솔테크 미팅', clientId: 'cli_hansol', projectId: null, serviceKey: null, dueDate: '2026-12-13', pinned: false, completed: false, completedAt: null, createdAt: '2026-12-12T09:00:00.000Z', updatedAt: '2026-12-12T09:00:00.000Z' })
  localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(j))
  const c = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
  for (const x of c) if (x.id === 'cli_seon') { x.nextAction = '계약서 설명 · 오전 10시'; x.nextActionDueDate = '2026-12-13'; x.updatedAt = '2026-12-12T09:00:00.000Z' }
  localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(c))
  for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask') || k.startsWith('axmvp.notify')) localStorage.removeItem(k)
})()`

/** 늦은 할 일 + 오늘 남은 할 일(매일 하는 일 빼고) — 앱과 같은 셈을 시험 쪽에서 한 번 더 */
const BADGE_EXPECT = `(() => {
  const j = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
  return j.filter((e) => (e.entryType || 'follow_up') === 'follow_up' && !e.completed && !(e.pinned && !e.dueDate) && e.dueDate && e.dueDate <= '${TODAY}').length
})()`

async function newCtx(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...opts })
  await ctx.clock.install({ time: START })
  return ctx
}
async function seeded(ctx, extra = '') {
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.addInitScript(SPY)
  if (extra) await page.addInitScript(extra)
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(TODAY_DATA)
  return { page, errors }
}
const hasSw = (page) => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration('/')))
const shown = (page) => page.evaluate(() => window.__shown ?? [])
const pref = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.notify') || '{}'))

/** 오늘 대화창에 말하고 결과 한 장(빠른 판 · 결과 칸 어느 쪽이든)의 머리 글 */
async function sayAt(page, text) {
  const input = page.getByTestId('home-ask-input')
  await input.fill(text)
  await page.getByTestId('home-ask-send').click()
  const ok = await until(
    page,
    (q) => {
      const box = document.querySelector('[data-testid="home-quick"]')
      if (box && (box.innerText ?? '').includes(q) && box.getAttribute('data-busy') === '0' && box.querySelector('[data-testid="home-quick-card"]')) return true
      const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
      const last = runs[runs.length - 1]
      return !!last && (last.querySelector('[data-testid="home-ask-run-q"]')?.textContent ?? '').includes(q) && !!last.querySelector('[data-testid="cmd-result"]')
    },
    text,
  )
  if (!ok) return { title: '', kind: '', text: '' }
  return page.evaluate((q) => {
    const box = document.querySelector('[data-testid="home-quick"]')
    let card = null
    if (box && (box.innerText ?? '').includes(q)) card = box.querySelector('[data-testid="home-quick-card"]')
    if (!card) {
      const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
      card = runs[runs.length - 1]?.querySelector('[data-testid="cmd-result"]') ?? null
    }
    return { title: card?.querySelector('[data-testid="cmd-title"]')?.textContent ?? '', kind: card?.getAttribute('data-kind') ?? '', text: card?.innerText ?? '' }
  }, text)
}

// 알림은 온전한 Chromium 으로(기본 headless shell 은 허락을 줘도 Notification.permission 이 늘 'denied' — 알림을 못 띄우는 껍데기)
const browser = await chromium.launch({ channel: 'chromium' })
try {
  // ───────────────────────────── A 켜고 · 아침 한 장 · 약속 전 · 누르면 그 화면 · 말
  {
    const ctx = await newCtx(browser)
    await ctx.grantPermissions(['notifications'], { origin: BASE })
    const { page, errors } = await seeded(ctx)
    await page.goto(BASE + '/settings?focus=notify', { waitUntil: 'networkidle' })
    const row = page.getByTestId('settings-notify')
    await row.waitFor()
    const inView = await row.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return r.top >= 0 && r.bottom <= window.innerHeight
    })
    check("A1 설정 › 내 설정 '먼저 알려 주기' — ?focus=notify 로 오면 화면 안에 · 처음엔 끔 · 서비스 워커 0 · 알림 0", inView && (await row.getAttribute('data-state')) === 'off' && !(await hasSw(page)) && (await shown(page)).length === 0, { inView, state: await row.getAttribute('data-state') })
    await shot(page, 'notify-off-390')

    await row.locator('[data-testid="settings-notify-option"][data-value="on"]').click()
    const onOk = await until(page, () => document.querySelector('[data-testid="settings-notify"]')?.getAttribute('data-state') === 'on')
    const swOk = await until(page, async () => {
      const r = await navigator.serviceWorker.getRegistration('/')
      return !!r && !!(r.active || r.waiting || r.installing) && String((r.active || r.waiting || r.installing).scriptURL).endsWith('/sw.js')
    })
    const helloOk = await until(page, () => (window.__shown ?? []).some((x) => x.title === '이제 먼저 알려 드려요'))
    const hello = (await shown(page)).find((x) => x.title === '이제 먼저 알려 드려요')
    check("A2 [켬] → 켜짐 · 서비스 워커 /sw.js · 켜졌다는 알림 한 장('아침 8:30 오늘 한 장 · 시각 적은 할 일 · 약속 30분 전') · 이 기기에 기억",
      onOk && swOk && helloOk && /아침 8:30 오늘 한 장/.test(hello?.body ?? '') && /30분 전/.test(hello?.body ?? '') && (await pref(page)).on === true,
      { onOk, swOk, hello, pref: await pref(page) })
    const more = page.getByTestId('settings-notify-more')
    check('A3 켠 뒤 아침 시각 · 몇 분 전 고르개 · [시험 알림] · 넘침 0 · 단추 40px', (await more.isVisible()) && (await page.getByTestId('settings-notify-morning').inputValue()) === '08:30' && (await page.getByTestId('settings-notify-ahead').inputValue()) === '30' && (await overflowX(page)) <= 0 && ((await page.getByTestId('settings-notify-test').boundingBox())?.height ?? 0) >= 39.5)
    await shot(page, 'notify-on-390')

    // 아침 8시 31분 — 아침 한 장
    await page.clock.fastForward(11 * MIN)
    const mOk = await until(page, () => (window.__shown ?? []).some((x) => x.title === '오늘 아침 한 장'))
    const morning = (await shown(page)).find((x) => x.title === '오늘 아침 한 장')
    check("A4 8시 31분 '오늘 아침 한 장' — 글은 '오늘 — …' 숫자만(업체 · 사람 이름 0) · 누르면 '오늘 브리핑해 줘' · 켜졌다는 알림과 같은 자리(tag)",
      mOk && /^오늘 — /.test(morning?.body ?? '') && !/(한솔|다움|선한|우일|미래바이오|김대표|최대표)/.test(morning?.body ?? '') && decodeURIComponent(morning?.url ?? '') === '/?ask=오늘 브리핑해 줘' && morning?.tag === hello?.tag,
      morning)
    const badgeWant = await page.evaluate(BADGE_EXPECT)
    const badges = await page.evaluate(() => window.__badge ?? [])
    check('A5 앱 아이콘 숫자 = 늦은 할 일 + 오늘 남은 할 일(매일 하는 일 빼고)', badges.length > 0 && badges.at(-1) === badgeWant && badgeWant > 0, { badges, badgeWant })

    // 알림을 누르면 — 서비스 워커의 notificationclick 이 열린 창에 '이 주소로' → 앱이 그 화면으로
    const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker', { timeout: 5000 }).catch(() => null))
    let clicked = false
    if (sw) {
      clicked = await sw
        .evaluate(async () => {
          const list = await self.registration.getNotifications({ tag: 'axmvp-morning' })
          const n = list[0]
          if (!n) return false
          self.dispatchEvent(new NotificationEvent('notificationclick', { notification: n }))
          return true
        })
        .catch(() => false)
    }
    if (!clicked) {
      // 진짜 알림을 못 띄우는 기계 — 서비스 워커가 창에 보내는 말을 그대로 흉내 낸다(같은 받는 곳)
      await page.evaluate((url) => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'axmvp-notify-open', url } })), morning?.url ?? '/')
    }
    const homeOk = await until(page, () => location.pathname === '/' && !!document.querySelector('[data-testid="home-ask"]'), undefined, 10000)
    const briefOk = await until(page, () => !!document.querySelector('[data-testid="home-ask-run"] [data-testid="cmd-result"][data-kind="brief"]'), undefined, 10000)
    const briefTitle = await page.evaluate(() => document.querySelector('[data-testid="home-ask-run"] [data-testid="cmd-result"][data-kind="brief"] [data-testid="cmd-title"]')?.textContent ?? '')
    check(`A6 아침 한 장을 누르면(${clicked ? '서비스 워커 notificationclick' : '서비스 워커가 보내는 말'}) → 오늘 화면 · 오늘 대화창이 '오늘 브리핑해 줘' 한 장 — 머리 글 = 알림 글`, homeOk && briefOk && briefTitle === morning?.body && !(await page.evaluate(() => location.search.includes('ask='))), { clicked, briefTitle, body: morning?.body })
    await shot(page, 'notify-brief-390')

    // 9시 1분 — 오전 9시 30분 한솔테크 미팅 29분 전
    await page.clock.fastForward(30 * MIN)
    const tOk = await until(page, () => (window.__shown ?? []).some((x) => /오전 9시 30분/.test(x.title)))
    const todo = (await shown(page)).find((x) => /오전 9시 30분/.test(x.title))
    check("A7 9시 1분 — 시각을 적은 오늘 할 일 '오전 9시 30분 한솔테크 미팅' 30분 전 알림(제목 'n분 뒤 · 오전 9시 30분' · 글 '한솔테크 미팅' — 업체 이름 겹침 0) · 누르면 오늘",
      tOk && /^\d+분 뒤 · 오전 9시 30분$/.test(todo?.title ?? '') && todo?.body === '한솔테크 미팅' && todo?.url === '/', todo)
    // 9시 31분 — 선한식품 약속(오전 10시)
    await page.clock.fastForward(30 * MIN)
    const sOk = await until(page, () => (window.__shown ?? []).some((x) => /선한식품/.test(x.body)))
    const meet = (await shown(page)).find((x) => /선한식품/.test(x.body))
    check("A8 9시 31분 — 업체 약속 '계약서 설명 · 오전 10시'(다음 할 일 칸) 30분 전 · 글 '선한식품 · 계약서 설명' · 누르면 그 업체 화면", sOk && /오전 10시$/.test(meet?.title ?? '') && meet?.body === '선한식품 · 계약서 설명' && meet?.url === '/ops/clients/cli_seon', meet)
    await page.evaluate((url) => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'axmvp-notify-open', url } })), meet?.url ?? '/')
    const clientOk = await until(page, () => location.pathname === '/ops/clients/cli_seon')
    await page.clock.fastForward(2 * MIN)
    await sleep(1200)
    const all = await shown(page)
    const keys = all.map((x) => `${x.title}|${x.body}`)
    check('A9 누르면 그 업체 화면 · 같은 알림 두 번 0(시간이 더 가도)', clientOk && keys.length === new Set(keys).size && all.filter((x) => x.title === '오늘 아침 한 장').length === 1, keys)

    // 말 — 끄기 · 켜기 · 하는 법 · 예전 '알림 뭐 있어'
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()
    const off = await sayAt(page, '알림 꺼 줘')
    const offPref = await pref(page)
    const badgeAfterOff = await page.evaluate(() => (window.__badge ?? []).at(-1))
    check("A10 말 '알림 꺼 줘' → '먼저 알려 주기를 껐어요' · 이 기기 설정 끔 · 아이콘 숫자 지움", /먼저 알려 주기를 껐어요/.test(off.title) && offPref.on === false && badgeAfterOff === 0, { off, offPref, badgeAfterOff })
    const on = await sayAt(page, '알림 켜 줘')
    const onPref = await pref(page)
    check("A11 말 '알림 켜 줘'(이미 허락한 브라우저) → '이제 먼저 알려 드려요' · 아침 시각 · 몇 분 전 줄 · 켬", /이제 먼저 알려 드려요/.test(on.title) && /아침 8:30/.test(on.text) && /30분 전/.test(on.text) && onPref.on === true, { on, onPref })
    const how = await sayAt(page, '알림 어떻게 켜')
    await page.getByTestId('home-ask-run').last().getByText('먼저 알려 주기 열기', { exact: true }).click()
    const howGo = await until(page, () => location.pathname === '/settings' && location.search.includes('focus=notify') && !!document.querySelector('[data-testid="settings-notify"]'))
    check("A12 '알림 어떻게 켜' → 하는 법 한 장(기능 안내 글 그대로 · 말 보기 두 개) · [먼저 알려 주기 열기] → 설정 줄", how.kind === 'guide' && /먼저 알려 주기 켜는 법/.test(how.text) && /알림 켜 줘/.test(how.text) && howGo, { how, howGo })
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()
    const inbox = await sayAt(page, '알림 뭐 있어')
    check("A13 '알림 뭐 있어' 는 예전 그대로(지금 챙길 것 한 장) · 넘침 0 · 화면 오류 0", inbox.kind === 'inbox' && (await overflowX(page)) <= 0 && errors.length === 0, { inbox: inbox.kind, errors })
    await shot(page, 'notify-say-390')
    // D-918 '30분 뒤에 한솔테크 전화하라고 알려 줘' → 할 일 '오전 h시 m분 한솔테크 전화' · 판 '그 시각에 알림' → 그 시각 전에는 알림 0 → 그 시각에 '알려 달라고 하신 시각'
    await page.getByTestId('home-ask-input').fill('30분 뒤에 한솔테크 전화하라고 알려 줘')
    await page.getByTestId('home-ask-send').click()
    const rOk = await until(page, () => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1')
    const rText = rOk ? await page.locator('[data-testid="home-ask-cmd"]').evaluate((el) => [...el.querySelectorAll('input, textarea')].map((x) => x.value).join(' | ') + ' | ' + el.innerText) : ''
    const rHead = rOk ? await page.getByTestId('home-ask-cmd-head').innerText() : ''
    const rStore = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.notify.remindAt') || '[]').length)
    check("A14 D-918 '30분 뒤에 한솔테크 전화하라고 알려 줘' → 할 일 '오전 h시 m분 한솔테크 전화'(지금 + 30분) · 판 '그 시각에 알림' · 이 기기에 표시 1",
      rOk && /오전 10시(?: \d+분)? 한솔테크 전화/.test(rText) && /그 시각에 알림/.test(rHead) && rStore === 1, { rText, rHead, rStore })
    const before = (await shown(page)).length
    await page.clock.fastForward(20 * MIN)
    await sleep(1500)
    const early = (await shown(page)).slice(before).filter((x) => /알려 달라고/.test(x.title))
    await page.clock.fastForward(11 * MIN)
    const atOk = await until(page, () => (window.__shown ?? []).some((x) => /알려 달라고 하신 시각/.test(x.title)))
    const at = (await shown(page)).find((x) => /알려 달라고 하신 시각/.test(x.title))
    check("A15 D-918 20분 뒤에는 알림 0(30분 전 알림처럼 일찍 뜨지 않음) → 30분이 되면 '알려 달라고 하신 시각 · 오전 10시 m분' · 글 '한솔테크 전화' · 한 번",
      early.length === 0 && atOk && /^알려 달라고 하신 시각 · 오전 10시(?: \d+분)?$/.test(at?.title ?? '') && at?.body === '한솔테크 전화' && (await shown(page)).filter((x) => /알려 달라고/.test(x.title)).length === 1, { early, at })
    // D-927 '알려 달라고 한 거 뭐 있어' → 걸어 둔 알림 한 장(안 끝난 것 · 오늘 · 그 글)
    const rl = await sayAt(page, '알려 달라고 한 거 뭐 있어')
    check("A16 D-927 '알려 달라고 한 거 뭐 있어' → '알려 달라고 하신 일 1개' · 오늘 · '오전 10시 m분 한솔테크 전화' · AI 0", rl.kind === 'reminders' && /알려 달라고 하신 일 1개/.test(rl.title) && /오늘/.test(rl.text) && /한솔테크 전화/.test(rl.text), rl)
    // D-931 이미 넣은 할 일에 알림 달기 — '오후 3시 세무사 통화 넣어 줘' → '세무사 통화 30분 전에 알려 줘' → 2시 30분에 '30분 뒤 · 오후 3시'
    await page.getByTestId('home-ask-input').fill('오후 3시 세무사 통화 넣어 줘')
    await page.getByTestId('home-ask-send').click()
    await until(page, () => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1')
    await page.getByTestId('home-ask-input').fill('세무사 통화 30분 전에 알려 줘')
    await page.getByTestId('home-ask-send').click()
    const reOk = await until(page, () => document.querySelector('[data-testid="home-todo-edit"]')?.getAttribute('data-phase') === 'done')
    const reHead = reOk ? await page.getByTestId('home-todo-edit-head').innerText() : ''
    const reStore = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.notify.remindAt') || '[]').filter((x) => /\|30$/.test(x)).length)
    const nowM = await page.evaluate(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })
    await page.clock.fastForward((14 * 60 + 31 - nowM) * MIN)
    const leadOk = await until(page, () => (window.__shown ?? []).some((x) => /세무사 통화/.test(x.body)))
    const lead = (await shown(page)).find((x) => /세무사 통화/.test(x.body))
    check("A17 D-931 '세무사 통화 30분 전에 알려 줘' → '할 일 1개에 30분 전 알림을 걸었어요' · 이 기기 표시 'id|30' → 2시 31분 '29분 뒤 · 오후 3시' · 글 '세무사 통화'",
      reOk && /30분 전 알림을 걸었어요/.test(reHead) && reStore === 1 && leadOk && /분 뒤 · 오후 3시$/.test(lead?.title ?? '') && lead?.body === '세무사 통화', { reHead, reStore, lead })
    // D-932 '내일 오후 4시 한솔테크 방문 하루 전에 알려 줘' → 판 '하루 전에 알림' → 오늘 오후 4시에 '내일 · 오후 4시'
    await page.getByTestId('home-ask-input').fill('내일 오후 4시 한솔테크 방문 하루 전에 알려 줘')
    await page.getByTestId('home-ask-send').click()
    const dOk = await until(page, () => /하루 전에 알림/.test(document.querySelector('[data-testid="home-ask-cmd-remind"]')?.textContent ?? '') && document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1')
    const nowM2 = await page.evaluate(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })
    await page.clock.fastForward((16 * 60 + 1 - nowM2) * MIN)
    const dayOk = await until(page, () => (window.__shown ?? []).some((x) => /한솔테크 방문/.test(x.body)))
    const day = (await shown(page)).find((x) => /한솔테크 방문/.test(x.body))
    check("A18 D-932 '내일 오후 4시 한솔테크 방문 하루 전에 알려 줘' → 판 '하루 전에 알림' → 오늘 오후 4시에 '내일 · 오후 4시' · 글 '한솔테크 방문'", dOk && dayOk && day?.title === '내일 · 오후 4시' && day?.body === '한솔테크 방문', { dOk, day })
    // D-933 '한솔테크 방문 알림 빼 줘' → '할 일 1개의 알림을 뺐어요' · 이 기기 표시에서 빠짐
    const before33 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.notify.remindAt') || '[]').length)
    await page.getByTestId('home-ask-input').fill('한솔테크 방문 알림 빼 줘')
    await page.getByTestId('home-ask-send').click()
    const offOk = await until(page, () => /알림을 뺐어요/.test(document.querySelector('[data-testid="home-todo-edit-head"]')?.textContent ?? ''))
    const after33 = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.notify.remindAt') || '[]').length)
    check("A19 D-933 '한솔테크 방문 알림 빼 줘' → '할 일 1개의 알림을 뺐어요' · 이 기기 표시 하나 줄어듦", offOk && after33 === before33 - 1, { offOk, before33, after33 })
    // D-961 저녁 한 장 — 6시 31분 '오늘 마무리 한 장'(하루 마무리 한 장과 같은 글 · 숫자만) · 누르면 '오늘 마무리해 줘'
    const nowM3 = await page.evaluate(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })
    await page.clock.fastForward((18 * 60 + 31 - nowM3) * MIN)
    const evOk = await until(page, () => (window.__shown ?? []).some((x) => x.title === '오늘 마무리 한 장'))
    const ev = (await shown(page)).find((x) => x.title === '오늘 마무리 한 장')
    check("A20 D-961 6시 31분 '오늘 마무리 한 장' — 글 '오늘 마무리 — …'(남은 할 일 · 늦은 것 숫자만 · 업체 · 사람 이름 0) · 누르면 '오늘 마무리해 줘' · 한 번", evOk && /^오늘 마무리 — /.test(ev?.body ?? '') && !/한솔|선한|한빛|다움|미래|김|이대표/.test(ev?.body ?? '') && decodeURIComponent(ev?.url ?? '').includes('오늘 마무리해 줘') && (await shown(page)).filter((x) => x.title === '오늘 마무리 한 장').length === 1, ev)
    await ctx.close()
  }

  // ───────────────────────────── B 막아 둔 브라우저
  {
    const ctx = await newCtx(browser)
    const DENY = `(() => { try { Object.defineProperty(window.Notification, 'permission', { get: () => 'denied', configurable: true }); window.Notification.requestPermission = () => Promise.resolve('denied') } catch {} })()`
    const { page } = await seeded(ctx, DENY)
    await page.goto(BASE + '/settings?focus=notify', { waitUntil: 'networkidle' })
    const row = page.getByTestId('settings-notify')
    await row.locator('[data-testid="settings-notify-option"][data-value="on"]').click()
    const noteOk = await until(page, () => /막혀 있어요/.test(document.querySelector('[data-testid="settings-notify-note"]')?.textContent ?? ''))
    check("B1 막아 둔 브라우저 — [켬] → '브라우저에서 알림이 막혀 있어요 — 주소창 왼쪽 자물쇠 …' · 그대로 끔 · 서비스 워커 0", noteOk && (await row.getAttribute('data-state')) === 'off' && !(await hasSw(page)) && (await pref(page)).on !== true)
    await shot(page, 'notify-denied-390')
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()
    const r = await sayAt(page, '알림 켜 줘')
    check("B2 말 '알림 켜 줘' → '이 브라우저에서 알림이 막혀 있어요' · 푸는 곳 한 줄 · 설정 줄로", /막혀 있어요/.test(r.title) && /자물쇠/.test(r.text), r)
    await ctx.close()
  }

  // ───────────────────────────── C 알림이 없는 브라우저(아이폰 사파리 탭 · 앱 안 브라우저)
  {
    const ctx = await newCtx(browser)
    const NONE = `(() => { try { Object.defineProperty(window, 'Notification', { value: undefined, configurable: true, writable: true }) } catch {} })()`
    const { page } = await seeded(ctx, NONE)
    await page.goto(BASE + '/settings?focus=notify', { waitUntil: 'networkidle' })
    const row = page.getByTestId('settings-notify')
    check("C1 알림이 없는 브라우저 — '먼저 알려 주기 · 이 기기는 아직 안 돼요'(단추 0)", (await row.getAttribute('data-state')) === 'unsupported' && /아직 안 돼요/.test(await row.innerText()) && (await row.locator('button[role="radio"]').count()) === 0)
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()
    const r = await sayAt(page, '알림 켜 줘')
    check("C2 말 '알림 켜 줘' → '이 브라우저는 알림을 받을 수 없어요' · 되는 브라우저 안내", /받을 수 없어요/.test(r.title) && /크롬/.test(r.text), r)
    await ctx.close()
  }

  // ───────────────────────────── D 허락은 있지만 끈 채 — 아무것도 안 함
  {
    const ctx = await newCtx(browser)
    await ctx.grantPermissions(['notifications'], { origin: BASE })
    const { page } = await seeded(ctx)
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.clock.fastForward(15 * MIN)
    await sleep(1500)
    // D-957 조각 이름은 별명 — 같은 함수로 알림 조각 이름을 바꿔 찾는다
    const chunk = await page.evaluate((re) => performance.getEntriesByType('resource').some((e) => new RegExp(re).test(e.name)), chunkPattern('notifier').source)
    check('D1 끈 채면 아침이 지나도 알림 0 · 서비스 워커 0 · 알림 조각을 받지 않음', (await shown(page)).length === 0 && !(await hasSw(page)) && !chunk, { shown: await shown(page), chunk })
    await ctx.close()
  }

  // ───────────────────────────── E 탭 둘 — 아침 한 장은 한 번만
  {
    const ctx = await newCtx(browser)
    await ctx.grantPermissions(['notifications'], { origin: BASE })
    const { page: p1 } = await seeded(ctx)
    await p1.evaluate(() => localStorage.setItem('axmvp.notify', JSON.stringify({ on: true, morning: '08:30', ahead: 30 })))
    await p1.goto(BASE + '/', { waitUntil: 'networkidle' })
    const p2 = await ctx.newPage()
    await p2.addInitScript(SPY)
    await p2.goto(BASE + '/', { waitUntil: 'networkidle' })
    await sleep(1500)
    await p1.clock.fastForward(11 * MIN)
    await until(p1, () => (window.__shown ?? []).some((x) => x.title === '오늘 아침 한 장'))
    await sleep(2500)
    const n1 = (await shown(p1)).filter((x) => x.title === '오늘 아침 한 장').length
    const n2 = (await shown(p2)).filter((x) => x.title === '오늘 아침 한 장').length
    check('E1 탭 둘이 열려 있어도 아침 한 장은 한 번(이 브라우저의 보낸 것 기억)', n1 + n2 === 1, { n1, n2 })
    await ctx.close()
  }

  // ───────────────────────────── 1440 설정 줄 사진
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 1 })
    await ctx.clock.install({ time: START })
    await ctx.grantPermissions(['notifications'], { origin: BASE })
    const { page } = await seeded(ctx)
    await page.evaluate(() => localStorage.setItem('axmvp.notify', JSON.stringify({ on: true, morning: '08:30', ahead: 30 })))
    await page.goto(BASE + '/settings?focus=notify', { waitUntil: 'networkidle' })
    await page.getByTestId('settings-notify-more').waitFor()
    check('W1 PC 설정 줄 — 켠 채 고르개 보임 · 넘침 0', (await overflowX(page)) <= 0)
    await shot(page, 'notify-on-1440')
    await ctx.close()
  }
} finally {
  await browser.close()
}
console.log(`\nqa:notify: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
