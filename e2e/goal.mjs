/**
 * qa:goal — D-909 맡기기: '○○ 서류 다 받을 때까지 챙겨 줘' → 맡긴 일 한 줄 → '맡긴 일 어떻게 돼 가' → 다 되면 먼저 알림 → '○○ 맡긴 일 끝내 줘'.
 *
 * 시계는 2026-12-14 오전 10시(한국)에 못 박는다(clock.install — 시간은 흐르고 타이머도 돈다).
 *  390   오늘 대화창(한솔테크(주)에 서류 요청 2개 — 하나는 받음)
 *          G1 '한솔테크 서류 다 받을 때까지 챙겨 줘' → '맡았어요 — 한솔테크(주) 서류 다 받기' · 지금 '요청한 서류 1/2 받음' · 남은 것 '임대차 계약 사본' ·
 *             업무 일기에 맡긴 일 한 줄(service_key goal:docs · 기한 2주 뒤 12/28) · AI 0
 *          G2 같은 말 한 번 더 → '이미 맡겨 두셨어요' · 줄 그대로 하나
 *          G3 '맡긴 일 어떻게 돼 가' → '맡긴 일 1개 — 모두 진행 중' · 1/2
 *          G4 '다움에너지 끝까지 챙겨 줘'(다움에너지에도 서류 요청) → [되돌리기] → 그 줄 지움
 *          G5 남은 서류를 받음(서류 요청 줄 [받았어요] · 업무에 필요한 서류 칸) → 알림을 켜 두면 '맡긴 일이 끝났어요 · 한솔테크(주) — 서류를 다 받았어요' · 누르면 '맡긴 일 어떻게 돼 가'
 *          G6 '맡긴 일 어떻게 돼 가' → '1개는 다 됐어요' · '다 됐어요 — 서류를 다 받았어요'
 *          G7 '한솔테크 맡긴 일 끝내 줘' → 그 할 일 끝냄 → 다시 물으면 '맡긴 일이 아직 없어요'
 *  1440  AI 비서: '다움에너지 서류 다 받을 때까지 챙겨 줘' → 같은 한 장 · 대화에 내 말 + '맡았어요' 한 장(읽기만) · AI 0
 *        D-915 새 대화 '오늘 먼저' 에 '맡긴 일 1개 — 어디까지 왔나' → 누르면 맡긴 일 한 장
 *
 *   node e2e/goal.mjs http://localhost:4390 [사진 폴더]
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { seedScript } from './seed.mjs'

process.env.TZ = 'Asia/Seoul'
const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true })
const START = new Date('2026-12-14T10:00:00+09:00')
const MIN = 60_000

let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c || d === undefined ? '' : ' ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700)}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(page, fn, arg, ms = 8000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await page.evaluate(fn, arg).catch(() => false)) return true
    await sleep(150)
  }
  return false
}
const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

const SPY = `(() => {
  window.__shown = []
  const P = window.ServiceWorkerRegistration && window.ServiceWorkerRegistration.prototype
  if (P && P.showNotification) {
    const orig = P.showNotification
    P.showNotification = function (title, opts) {
      window.__shown.push({ title, body: (opts && opts.body) || '', tag: (opts && opts.tag) || '', url: (opts && opts.data && opts.data.url) || '' })
      return orig.call(this, title, opts).catch(() => undefined)
    }
  }
  navigator.setAppBadge = () => Promise.resolve()
  navigator.clearAppBadge = () => Promise.resolve()
})()`

/** 서류 요청 — 한솔테크(주) 2개(하나 받음) · 다움에너지 1개 */
const REQ = `(() => {
  const c = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
  for (const x of c) {
    if (x.id === 'cli_hansol') x.docRequests = [{ id: 'rq_goal_1', sentAt: '2026-12-10', sentAtIso: '2026-12-10T01:00:00.000Z', title: '서류 요청', items: [{ label: '대표님 생년월일', where: '', doneAt: '2026-12-11' }, { label: '임대차 계약 사본', where: '' }] }]
    if (x.id === 'cli_daum') x.docRequests = [{ id: 'rq_goal_2', sentAt: '2026-12-12', sentAtIso: '2026-12-12T01:00:00.000Z', title: '서류 요청', items: [{ label: '주주 명단', where: '' }] }]
  }
  localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(c))
  for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask') || k.startsWith('axmvp.notify')) localStorage.removeItem(k)
})()`
/** 남은 서류를 받음으로(서류함 요청 줄의 [받았어요] 와 같은 칸) */
const GOT_ALL = `(() => {
  const c = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
  for (const x of c) {
    if (x.id !== 'cli_hansol') continue
    x.docRequests = x.docRequests.map((r) => ({ ...r, items: r.items.map((it) => ({ ...it, doneAt: it.doneAt || '2026-12-14' })) }))
    // 진행 중 업무에 필요한 서류도 받음(서류함 칸)
    x.documents = { ...x.documents, corporateRegistry: { received: true, issuedAt: '2026-12-14' }, smeCertificate: { received: true, issuedAt: '2026-12-14' } }
  }
  localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(c))
})()`
const goals = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').filter((e) => String(e.serviceKey ?? e.service_key ?? '').startsWith('goal:')).map((e) => ({ id: e.id, key: e.serviceKey ?? e.service_key, clientId: e.clientId ?? e.client_id, due: e.dueDate ?? e.due_date, content: e.content, completed: !!e.completed })))

/** 오늘 대화창에 말하고 결과 한 장(빠른 판 · 결과 칸 어느 쪽이든) */
async function sayAt(page, text) {
  await page.getByTestId('home-ask-input').fill(text)
  await page.getByTestId('home-ask-send').click()
  const ok = await until(
    page,
    (q) => {
      const box = document.querySelector('[data-testid="home-quick"]')
      if (box && (box.innerText ?? '').includes(q) && box.getAttribute('data-busy') === '0' && box.querySelector('[data-testid="home-quick-card"]')) return true
      const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
      const last = runs[runs.length - 1]
      if (!!last && (last.querySelector('[data-testid="home-ask-run-q"]')?.textContent ?? '').includes(q) && !!last.querySelector('[data-testid="cmd-result"]')) return true
      // 할 일 끝내기 판
      const edit = document.querySelector('[data-testid="home-ask-edit"]')
      return !!edit && (edit.innerText ?? '').includes(q) && /끝냈어요|끝냈/.test(edit.innerText ?? '')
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
      const last = runs[runs.length - 1]
      if (last && (last.querySelector('[data-testid="home-ask-run-q"]')?.textContent ?? '').includes(q)) card = last.querySelector('[data-testid="cmd-result"]')
    }
    if (!card) {
      const edit = document.querySelector('[data-testid="home-ask-edit"]')
      return { title: edit?.innerText?.split('\n').find((l) => /끝냈/.test(l)) ?? '', kind: 'todo-edit', text: edit?.innerText ?? '' }
    }
    return { title: card?.querySelector('[data-testid="cmd-title"]')?.textContent ?? '', kind: card?.getAttribute('data-kind') ?? '', text: card?.innerText ?? '' }
  }, text)
}

const browser = await chromium.launch({ channel: 'chromium' })
try {
  // ───────────────────────────── 390 오늘 대화창
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    await ctx.clock.install({ time: START })
    await ctx.grantPermissions(['notifications'], { origin: BASE })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    let ai = 0
    await page.route('**/api/ai-assist**', (r) => {
      ai += 1
      return r.fulfill({ status: 500, body: '{}' })
    })
    await page.addInitScript(SPY)
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
    await page.evaluate(seedScript())
    await page.evaluate(REQ)
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()

    const g1 = await sayAt(page, '한솔테크 서류 다 받을 때까지 챙겨 줘')
    const saved1 = await goals(page)
    check(
      "G1 '한솔테크 서류 다 받을 때까지 챙겨 줘' → '맡았어요 — 한솔테크(주) 서류 다 받기' · 지금 '요청한 서류 1/2 받음 · 4일째 · 업무에 필요한 서류 2개 더' · 남은 것 '임대차 계약 사본 …' · [되돌리기]",
      /맡았어요 — 한솔테크\(주\) 서류 다 받기/.test(g1.title) && /요청한 서류 1\/2 받음 · 4일째 · 업무에 필요한 서류 2개 더/.test(g1.text) && /임대차 계약 사본/.test(g1.text) && (await page.locator('[data-testid="home-quick-card"] [data-testid="cmd-undo"]').count()) === 1,
      g1,
    )
    check(
      "G1b 업무 일기에 맡긴 일 한 줄 — service_key 'goal:docs' · 한솔테크(주) · 기한 2주 뒤(12/28) · 글 '맡긴 일 · 한솔테크(주) 서류 다 받기' · AI 0",
      saved1.length === 1 && saved1[0].key === 'goal:docs' && saved1[0].clientId === 'cli_hansol' && saved1[0].due === '2026-12-28' && saved1[0].content === '맡긴 일 · 한솔테크(주) 서류 다 받기' && ai === 0,
      { saved1, ai },
    )
    if (SHOTS) {
      await page.evaluate(() => document.querySelectorAll('[role="status"], [data-testid="toast-stack"]').forEach((e) => (e.style.display = 'none')))
      await page.getByTestId('home-quick').screenshot({ path: path.join(SHOTS, 'goal-set-390.png') })
    }
    const g2 = await sayAt(page, '한솔테크 서류 다 받을 때까지 좀 챙겨 줘')
    check("G2 같은 말 한 번 더 → '이미 맡겨 두셨어요' · 맡긴 일은 그대로 하나", /이미 맡겨 두셨어요/.test(g2.title) && (await goals(page)).length === 1, g2.title)
    const g3 = await sayAt(page, '맡긴 일 어떻게 돼 가')
    check("G3 '맡긴 일 어떻게 돼 가' → '맡긴 일 1개 — 모두 진행 중' · 한솔테크(주) 서류 다 받기 · 1/2", /맡긴 일 1개 — 모두 진행 중/.test(g3.title) && /한솔테크\(주\) 서류 다 받기/.test(g3.text) && /1\/2/.test(g3.text), g3)

    // 되돌리기
    const g4 = await sayAt(page, '다움에너지 끝까지 챙겨 줘')
    const before4 = (await goals(page)).length
    await page.locator('[data-testid="home-quick-card"] [data-testid="cmd-undo"]').click()
    const undone = await until(page, () => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').filter((e) => String(e.serviceKey ?? '').startsWith('goal:')).length === 1)
    check("G4 '다움에너지 끝까지 챙겨 줘' → 맡았어요 → [되돌리기] → 그 줄 지움(한솔테크 것만 남음)", /맡았어요 — 다움에너지/.test(g4.title) && before4 === 2 && undone, { g4: g4.title, before4 })

    // 서류를 다 받으면 — 알림(켜 둔 기기) · 한 장
    await page.evaluate(GOT_ALL)
    await page.goto(BASE + '/settings?focus=notify', { waitUntil: 'networkidle' })
    const row = page.getByTestId('settings-notify')
    await row.waitFor()
    await row.locator('[data-testid="settings-notify-option"][data-value="on"]').click()
    await until(page, () => document.querySelector('[data-testid="settings-notify"]')?.getAttribute('data-state') === 'on')
    await page.clock.fastForward(1 * MIN)
    const gotNote = await until(page, () => (window.__shown ?? []).some((x) => x.title === '맡긴 일이 끝났어요'), undefined, 10000)
    const note = (await page.evaluate(() => window.__shown ?? [])).find((x) => x.title === '맡긴 일이 끝났어요')
    check(
      "G5 남은 서류를 받으면 → 알림 '맡긴 일이 끝났어요 · 한솔테크(주) — 서류를 다 받았어요' · 누르면 오늘 대화창 '맡긴 일 어떻게 돼 가'",
      gotNote && note?.body === '한솔테크(주) — 서류를 다 받았어요' && decodeURIComponent(note?.url ?? '').includes('맡긴 일 어떻게 돼 가'),
      { note, shown: await page.evaluate(() => (window.__shown ?? []).map((x) => x.title)) },
    )
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()
    const g6 = await sayAt(page, '맡긴 일 어떻게 돼 가')
    check("G6 '맡긴 일 어떻게 돼 가' → '맡긴 일 1개 — 1개는 다 됐어요' · '다 됐어요 — 서류를 다 받았어요' · 끝내는 말 안내", /1개는 다 됐어요/.test(g6.title) && /다 됐어요 — 서류를 다 받았어요/.test(g6.text) && /맡긴 일 끝내 줘/.test(g6.text), g6)
    if (SHOTS) {
      await page.evaluate(() => document.querySelectorAll('[role="status"], [data-testid="toast-stack"]').forEach((e) => (e.style.display = 'none')))
      const runs = page.locator('[data-testid="home-ask-run"]')
      await runs.last().screenshot({ path: path.join(SHOTS, 'goal-list-390.png') })
    }
    await sayAt(page, '한솔테크 맡긴 일 끝내 줘')
    const closed = await until(page, () => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').some((e) => e.serviceKey === 'goal:docs' && e.completed))
    const g7 = await sayAt(page, '맡긴 일 뭐 있어')
    check("G7 '한솔테크 맡긴 일 끝내 줘' → 그 할 일 끝냄 → '맡긴 일 뭐 있어' → '맡긴 일이 아직 없어요'", closed && /맡긴 일이 아직 없어요/.test(g7.title), { closed, g7: g7.title })
    check('G8 390 넘침 0 · 화면 오류 0 · AI 0', (await overflowX(page)) <= 0 && errors.length === 0 && ai === 0, { errors, ai })
    await ctx.close()
  }

  // ───────────────────────────── 1440 AI 비서
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 1 })
    await ctx.clock.install({ time: START })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    let ai = 0
    await page.route('**/api/ai-assist**', (r) => {
      ai += 1
      return r.fulfill({ status: 500, body: '{}' })
    })
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
    await page.evaluate(seedScript())
    await page.evaluate(REQ)
    await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
    await page.getByTestId('assistant-page').waitFor({ timeout: 10000 })
    await page.getByTestId('as-input').fill('다움에너지 서류 다 받을 때까지 챙겨 줘')
    await page.getByTestId('as-send').click()
    const logged = await until(page, () => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((x) => /맡았어요 — 다움에너지 서류 다 받기/.test(x.textContent ?? '')), undefined, 10000)
    const saved = await goals(page)
    const card = logged ? await page.locator('[data-testid="as-cmd"]').last().innerText() : ''
    check(
      "A1 AI 비서 '다움에너지 서류 다 받을 때까지 챙겨 줘' → 대화에 '맡았어요 — 다움에너지 서류 다 받기' 한 장(요청한 서류 0/1 · 주주 명단) · 맡긴 일 한 줄 · AI 0",
      logged && /0\/1/.test(card) && /주주 명단/.test(card) && saved.length === 1 && saved[0].clientId === 'cli_daum' && ai === 0,
      { card, saved, ai },
    )
    check('A2 대화에 남은 한 장은 읽기만(누르는 단추 0) · 질문칸 위 판에는 [되돌리기]', (await page.locator('[data-testid="as-cmd"]').last().locator('[data-testid="cmd-action"], [data-testid="cmd-undo"]').count()) === 0 && (await page.locator('[data-testid="home-quick-card"] [data-testid="cmd-undo"]').count()) === 1)
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'goal-assistant-1440.png') })
    // D-915 새 대화 빈 화면 '오늘 먼저' 에 맡긴 일 줄 → 누르면 맡긴 일 한 장
    await page.getByTestId('as-new').first().click()
    const chipOk = await until(page, () => [...document.querySelectorAll('[data-testid="as-brief-chip"]')].some((x) => x.getAttribute('data-kind') === 'goal' && /맡긴 일 1개 — 어디까지 왔나/.test(x.textContent ?? '')), undefined, 8000)
    if (chipOk) await page.locator('[data-testid="as-brief-chip"][data-kind="goal"]').click()
    const listOk = chipOk && (await until(page, () => [...document.querySelectorAll('[data-testid="as-cmd"], [data-testid="cmd-result"]')].some((x) => /맡긴 일 1개 — 모두 진행 중/.test(x.textContent ?? '')), undefined, 8000))
    check("A3 D-915 새 대화 '오늘 먼저' 에 '맡긴 일 1개 — 어디까지 왔나' → 누르면 '맡긴 일 1개 — 모두 진행 중' 한 장 · AI 0", chipOk && listOk && ai === 0, { chipOk, listOk, ai })
    check('A4 1440 넘침 0 · 화면 오류 0', (await overflowX(page)) <= 0 && errors.length === 0, errors)
    await ctx.close()
  }
} finally {
  await browser.close()
}
console.log(`\nqa:goal: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
