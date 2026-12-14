/**
 * qa:perf — D-912 성과 한 장 · D-911 빈 곳 메우기(미팅 잡아 줘 · 안부 문자 돌려 줘 · 아침 한 장에 다 된 맡긴 일).
 *
 *  390   오늘 대화창
 *          F1 '이번 달 성과 알려 줘' → '12월 성과 — …' 한 장(들어온 돈 · 계약 · 새 고객 · 끝낸 할 일 · 업체 기록 · 받은 서류) · AI 0
 *          F2 '다음 주에 다움에너지 미팅 잡아 줘' → 넣을 할 일 판(바로 넣지 않음) '다움에너지 미팅 날짜 잡기 — 다음 주'
 *          F3 '고객들한테 안부 문자 돌려 줘' → 보내지 않고 보낼 글 만드는 길 한 장
 *          F4 다 된 맡긴 일이 있으면 '오늘 브리핑해 줘' 에 '맡긴 일 다 됨 1개' 한 줄
 *  1440  AI 비서 '지난달 성과 보여 줘' → 대화에 '11월 성과 — …' 한 장 · AI 0
 *
 *   node e2e/perf.mjs http://localhost:4390 [사진 폴더]
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { seedScript } from './seed.mjs'

process.env.TZ = 'Asia/Seoul'
const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true })
const NOW = new Date('2026-12-14T10:00:00+09:00')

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

/** 마지막 결과 한 장(결과 칸 · 빠른 판 어느 쪽이든) */
async function lastCard(page, q) {
  await until(
    page,
    (q) => {
      const box = document.querySelector('[data-testid="home-quick"]')
      if (box && (box.innerText ?? '').includes(q) && box.querySelector('[data-testid="home-quick-card"]') && box.getAttribute('data-busy') === '0') return true
      const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
      const last = runs[runs.length - 1]
      return !!last && (last.querySelector('[data-testid="home-ask-run-q"]')?.textContent ?? '').includes(q) && !!last.querySelector('[data-testid="cmd-result"]')
    },
    q,
  )
  return page.evaluate((q) => {
    const box = document.querySelector('[data-testid="home-quick"]')
    let card = box && (box.innerText ?? '').includes(q) ? box.querySelector('[data-testid="home-quick-card"]') : null
    if (!card) {
      const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
      card = runs[runs.length - 1]?.querySelector('[data-testid="cmd-result"]') ?? null
    }
    return { title: card?.querySelector('[data-testid="cmd-title"]')?.textContent ?? '', kind: card?.getAttribute('data-kind') ?? '', text: card?.innerText ?? '' }
  }, q)
}
async function say(page, q) {
  await page.getByTestId('home-ask-input').fill(q)
  await page.getByTestId('home-ask-send').click()
}

const DONE_GOAL = `(() => {
  const c = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
  for (const x of c) if (x.id === 'cli_daum') x.fees = (x.fees || []).map((f) => ({ ...f, amount: f.amount ?? 1000000, receivedAt: f.receivedAt || '2026-12-12' }))
  localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(c))
  const j = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
  j.push({ id: 'jn_goal_done', workspaceId: null, ownerId: null, entryDate: '2026-12-10', entryType: 'follow_up', content: '맡긴 일 · 다움에너지 받을 돈 다 받기', clientId: 'cli_daum', projectId: null, serviceKey: 'goal:money', dueDate: '2026-12-24', pinned: false, completed: false, completedAt: null, createdAt: '2026-12-10T01:00:00.000Z', updatedAt: '2026-12-10T01:00:00.000Z' })
  localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(j))
  for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask')) localStorage.removeItem(k)
})()`

const browser = await chromium.launch()
try {
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    await ctx.clock.install({ time: NOW })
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
    await page.evaluate(DONE_GOAL)
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()

    await say(page, '이번 달 성과 알려 줘')
    const f1 = await lastCard(page, '이번 달 성과 알려 줘')
    check(
      "F1 '이번 달 성과 알려 줘' → '12월 성과 — …' 한 장 · 들어온 돈 · 계약 · 새 고객 · 끝낸 할 일 · 업체 기록 · 받은 서류 · AI 0",
      /^12월 성과 — /.test(f1.title) && ['들어온 돈', '계약', '새 고객', '끝낸 할 일', '업체 기록', '받은 서류'].every((l) => f1.text.includes(l)) && ai === 0,
      f1,
    )
    if (SHOTS) {
      await page.evaluate(() => document.querySelectorAll('[role="status"], [data-testid="toast-stack"]').forEach((e) => (e.style.display = 'none')))
      const runs = page.locator('[data-testid="home-ask-run"]')
      await runs.last().screenshot({ path: path.join(SHOTS, 'perf-month-390.png') })
    }

    await say(page, '다음 주에 다움에너지 미팅 잡아 줘')
    await page.getByTestId('home-ask-cmd').waitFor({ timeout: 8000 })
    await page.waitForTimeout(300)
    const lines = await page.getByTestId('home-ask-cmd-text').evaluateAll((els) => els.map((e) => e.value))
    check("F2 '다음 주에 다움에너지 미팅 잡아 줘' → 넣을 할 일 판(바로 넣지 않음) '다움에너지 미팅 날짜 잡기 — 다음 주'", lines.length === 1 && lines[0] === '다움에너지 미팅 날짜 잡기 — 다음 주' && (await page.getByTestId('home-ask-cmd').getAttribute('data-saved')) === '0', lines)

    await say(page, '고객들한테 안부 문자 돌려 줘')
    const f3 = await lastCard(page, '고객들한테 안부 문자 돌려 줘')
    check("F3 '고객들한테 안부 문자 돌려 줘' → 보내지 않고 보낼 글 만드는 길 한 장(외부 발송 0)", f3.kind === 'refuse' && /보내/.test(f3.title), f3)

    await say(page, '오늘 브리핑해 줘')
    const f4 = await lastCard(page, '오늘 브리핑해 줘')
    check("F4 다 된 맡긴 일이 있으면 '오늘 브리핑해 줘' 에 '맡긴 일 다 됨 1개 · 다움에너지 받을 돈을 다 받았어요' · 머리 글은 숫자만", /맡긴 일 다 됨 1개/.test(f4.text) && /다움에너지 받을 돈을 다 받았어요/.test(f4.text) && /맡긴 일 다 됨 1개/.test(f4.title) && !/다움에너지/.test(f4.title), f4)
    check('F5 390 넘침 0 · 화면 오류 0 · AI 0', (await overflowX(page)) <= 0 && errors.length === 0 && ai === 0, { errors, ai })
    await ctx.close()
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 1 })
    await ctx.clock.install({ time: NOW })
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
    await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
    await page.getByTestId('assistant-page').waitFor({ timeout: 10000 })
    await page.getByTestId('as-input').fill('지난달 성과 보여 줘')
    await page.getByTestId('as-send').click()
    const ok = await until(page, () => [...document.querySelectorAll('[data-testid="as-cmd"], [data-testid="cmd-result"]')].some((x) => /11월 성과 — /.test(x.textContent ?? '')), undefined, 10000)
    check("A1 AI 비서 '지난달 성과 보여 줘' → 대화에 '11월 성과 — …' 한 장 · AI 0", ok && ai === 0, { ok, ai })
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'perf-assistant-1440.png') })
    check('A2 1440 넘침 0 · 화면 오류 0', (await overflowX(page)) <= 0 && errors.length === 0, errors)
    await ctx.close()
  }
} finally {
  await browser.close()
}
console.log(`\nqa:perf: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
