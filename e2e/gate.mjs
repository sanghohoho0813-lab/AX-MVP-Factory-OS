/**
 * qa:gate — D-1053 오늘 화면은 대화창을 기다리지 않는다(연습 모드 · 390 / 1440).
 *
 *   G1 대화창 묶음이 안 와도 오늘 할 일 · 약속이 먼저 보인다
 *   G2 그 사이에 적은 글은 그대로 이어받고 · [보내기] 를 눌러 두었으면 붙자마자 한 번만 한다
 *   G3 붙을 때 아래 칸이 움직이지 않는다(높이 같음)
 *   G4 못 받았으면 적은 글을 둔 채 [다시 불러오기]
 *   G5 휴대폰에서 적는 중이면 칸을 바꾸지 않는다 · 한글 조합 중에도
 *   G6 다시 들어오면 바로 · 대화가 남아 있으면 그 높이를 지킨다
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { chunkPattern } from '../scripts/chunkAlias.mjs'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) {
    pass++
    console.log('PASS ', n)
  } else {
    fail++
    console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))
  }
}
const errs = []
const JOURNAL = 'axmvp.v1.ops_journal_entries'
const browser = await chromium.launch()

/** 대화창 묶음을 붙들어 두는 페이지 — hold.go() 를 부르면 보낸다 · hold.mode = 'fail' 이면 끊긴 것처럼 */
async function open(mobile) {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  await ctx.clock.install({ time: new Date('2026-12-14T10:00:00+09:00') })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask') || k === 'axmvp.ui.home_ask_h') localStorage.removeItem(k)
  })
  const hold = { mode: 'hold', waiting: [], seen: 0 }
  hold.go = async () => {
    hold.mode = 'pass'
    for (const r of hold.waiting.splice(0)) await r.continue()
  }
  await page.route((u) => chunkPattern('HomeAsk').test(u.pathname), async (route) => {
    hold.seen++
    if (hold.mode === 'pass') return route.continue()
    if (hold.mode === 'fail') return route.abort('internetdisconnected')
    hold.waiting.push(route)
  })
  const start = async () => {
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
    if (hold.mode !== 'pass') await page.getByTestId('home-ask-wait').waitFor()
  }
  return { ctx, page, hold, start }
}
const box = (l) => l.evaluate((e) => {
  const r = e.getBoundingClientRect()
  return { top: Math.round(r.top + window.scrollY), h: Math.round(r.height) }
})
const todos = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]').map((e) => e.content), JOURNAL)
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

try {
  for (const mobile of [true, false]) {
    const w = mobile ? 390 : 1440
    // ── G1 · G3 · G2(적어만 둠)
    {
      const { ctx, page, hold, start } = await open(mobile)
      await start()
      await page.getByTestId('todo-number').first().waitFor({ timeout: 8000 }).catch(() => undefined)
      const rows = await page.getByTestId('todo-number').count()
      check(`G1 ${w} 대화창 묶음이 안 와도 오늘 할 일이 보인다`, hold.seen === 1 && rows > 0 && (await page.getByTestId('home-ask').count()) === 0, { seen: hold.seen, rows })
      await page.waitForTimeout(600)
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/wait-${w}.png` })
      const before = await box(page.getByTestId('home-ask-wait'))
      const nextBefore = await box(page.getByTestId('todo-number').first())
      check(`G1b ${w} 넘침 0`, (await wide(page)) <= 0)
      if (!mobile) {
        await page.getByTestId('home-ask-wait-input').click()
        await page.keyboard.type('한솔테크 서류 뭐')
      }
      await hold.go()
      await page.getByTestId('home-ask-input').waitFor({ timeout: 8000 })
      if (!mobile) {
        const v = await page.getByTestId('home-ask-input').inputValue()
        const focus = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))
        await page.keyboard.type(' 남았어')
        check(`G2 ${w} 적던 글 · 커서를 이어받는다`, v === '한솔테크 서류 뭐' && focus === 'home-ask-input' && (await page.getByTestId('home-ask-input').inputValue()) === '한솔테크 서류 뭐 남았어', { v, focus })
      } else {
        await page.waitForTimeout(500)
        const after = await box(page.getByTestId('home-ask'))
        const nextAfter = await box(page.getByTestId('todo-number').first())
        check(`G3 ${w} 붙어도 아래 칸이 움직이지 않는다`, Math.abs(after.h - before.h) <= 1 && Math.abs(nextAfter.top - nextBefore.top) <= 1, { before, after, nextBefore, nextAfter })
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/ready-${w}.png` })
      }
      await ctx.close()
    }
    if (!mobile) {
      const { ctx, page, hold, start } = await open(mobile)
      await start()
      await page.getByTestId('todo-number').first().waitFor({ timeout: 8000 })
      await page.waitForTimeout(600)
      const before = await box(page.getByTestId('home-ask-wait'))
      const nextBefore = await box(page.getByTestId('todo-number').first())
      await hold.go()
      await page.getByTestId('home-ask-input').waitFor()
      await page.waitForTimeout(500)
      const after = await box(page.getByTestId('home-ask'))
      const nextAfter = await box(page.getByTestId('todo-number').first())
      check(`G3 ${w} 붙어도 아래 칸이 움직이지 않는다`, Math.abs(after.h - before.h) <= 1 && Math.abs(nextAfter.top - nextBefore.top) <= 1, { before, after, nextBefore, nextAfter })
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/ready-${w}.png` })
      await ctx.close()
    }
    // ── G2 보내기를 눌러 두면 붙자마자 한 번 · G6
    {
      const { ctx, page, hold, start } = await open(mobile)
      await start()
      await page.getByTestId('home-ask-wait-input').fill('내일 오후 3시 치과 예약 개인 일정에 넣어 줘')
      await page.getByTestId('home-ask-wait-send').click()
      await page.waitForTimeout(400)
      check(`G2b ${w} 보내 두면 기다리는 동안 두 번 못 누른다`, await page.getByTestId('home-ask-wait-send').isDisabled())
      await hold.go()
      await page.getByTestId('home-ask-cmd').waitFor({ timeout: 8000 })
      await page.waitForTimeout(700)
      const made = (await todos(page)).filter((t) => t.includes('치과'))
      check(`G2c ${w} 붙자마자 그 말을 한 번만 한다`, made.length === 1, made)
      // 다른 화면에 갔다 오면 바로
      await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
      await page.goBack({ waitUntil: 'networkidle' })
      await page.getByTestId('home-ask-input').waitFor()
      check(`G6 ${w} 돌아와도 그 말을 다시 하지 않는다`, (await todos(page)).filter((t) => t.includes('치과')).length === 1)
      await ctx.close()
    }
    if (!mobile) {
      // 아래 질문을 눌러도 붙자마자 그 질문을
      const { ctx, page, hold, start } = await open(mobile)
      await start()
      await page.getByTestId('home-ask-wait-chip').first().waitFor()
      await page.waitForTimeout(500)
      const chip = page.getByTestId('home-ask-wait-chip').first()
      const q = (await chip.innerText()).trim()
      await chip.click()
      await hold.go()
      await page.locator('[data-testid="home-ask-run-q"], [data-testid="home-ask-q"], [data-testid="home-ask-thread"]').first().waitFor({ timeout: 8000 }).catch(() => undefined)
      const t = await page.getByTestId('home-ask').innerText()
      check('G2d 1440 기다리는 동안 누른 질문도 이어받는다', t.includes(q.slice(0, 10)), { q, t: t.slice(0, 300) })
      await ctx.close()
    }
    // ── G4 끊김
    {
      const { ctx, page, hold, start } = await open(mobile)
      hold.mode = 'fail'
      await start()
      await page.getByTestId('home-ask-wait-failed').waitFor({ timeout: 8000 })
      await page.getByTestId('home-ask-wait-input').fill('오늘 일정 뭐 있어')
      const h = await page.getByTestId('home-ask-wait-retry').evaluate((e) => Math.round(e.getBoundingClientRect().height))
      check(`G4 ${w} 못 받으면 까닭 한 줄 · [다시 불러오기] · 화면은 그대로`, h >= 40 && (await page.getByTestId('todo-number').count()) > 0 && !(await page.getByTestId('home-ask-wait-failed').innerText()).match(/fetch|TypeError|import/i), h)
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/failed-${w}.png` })
      check(`G4b ${w} 넘침 0`, (await wide(page)) <= 0)
      hold.mode = 'pass'
      await page.getByTestId('home-ask-wait-retry').click()
      await page.getByTestId('home-ask-input').waitFor({ timeout: 8000 })
      check(`G4c ${w} 다시 불러오면 적은 글 그대로`, (await page.getByTestId('home-ask-input').inputValue()) === '오늘 일정 뭐 있어', await page.getByTestId('home-ask-input').inputValue())
      await ctx.close()
    }
  }
  // ── G5 휴대폰 — 적는 중에는 바꾸지 않는다
  {
    const { ctx, page, hold, start } = await open(true)
    await start()
    await page.getByTestId('home-ask-wait-input').tap()
    await page.keyboard.type('한솔')
    await hold.go()
    await page.waitForTimeout(1200)
    const still = (await page.getByTestId('home-ask-wait-input').count()) === 1 && (await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))) === 'home-ask-wait-input'
    await page.keyboard.type('테크 전화번호 뭐야')
    await page.keyboard.press('Enter')
    await page.getByTestId('home-ask-run').first().waitFor({ timeout: 8000 })
    check('G5 390 적는 중에는 자판이 닫히지 않게 두었다가 · Enter 로 보내면 답이 나온다', still && (await page.getByTestId('home-ask-run').first().innerText()).includes('한솔테크'), { still, t: await page.getByTestId('home-ask-run').first().innerText() })
    await ctx.close()
  }
  {
    // 한글 조합 중 — 조합이 끝난 뒤에 바뀐다
    const { ctx, page, hold, start } = await open(false)
    await start()
    const input = page.getByTestId('home-ask-wait-input')
    await input.click()
    await input.evaluate((e) => e.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })))
    await page.keyboard.type('한')
    await hold.go()
    await page.waitForTimeout(900)
    const still = (await input.count()) === 1
    await input.evaluate((e) => e.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '한' })))
    await page.getByTestId('home-ask-input').waitFor({ timeout: 8000 })
    check('G5b 1440 한글을 조합하는 중이면 글자가 끝난 뒤에 바꾼다', still && (await page.getByTestId('home-ask-input').inputValue()) === '한', { still })
    await ctx.close()
  }
  // ── G6 대화가 남아 있을 때 — 지난 높이
  {
    const { ctx, page, hold, start } = await open(true)
    await hold.go()
    await start()
    await page.getByTestId('home-ask-input').waitFor()
    await page.getByTestId('home-ask-input').fill('요즘 고객이 망설이면 뭐라고 하면 좋을까')
    await page.getByTestId('home-ask-send').click()
    await page.getByTestId('home-ask-thread').waitFor({ timeout: 10000 })
    await page.waitForTimeout(2500)
    await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
    hold.mode = 'hold'
    await start()
    await page.waitForTimeout(500)
    const before = await box(page.getByTestId('home-ask-wait'))
    await hold.go()
    await page.getByTestId('home-ask-thread').waitFor()
    await page.waitForTimeout(500)
    const after = await box(page.getByTestId('home-ask'))
    check('G6b 390 지난 대화가 있으면 그 높이를 비워 두어 아래 칸이 밀리지 않는다', Math.abs(after.h - before.h) <= 20, { before, after })
    await ctx.close()
  }
  // ── G8 적던 글은 다른 화면에 다녀와도 남는다(D-1057)
  {
    const { ctx, page, hold, start } = await open(true)
    await hold.go()
    await start()
    await page.getByTestId('home-ask-input').waitFor()
    await page.getByTestId('home-ask-input').fill('한솔테크 통화했는데 매출 30억이고 직원 12명 다음 주에')
    await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask-input').waitFor()
    check('G8 적다가 다른 화면에 다녀와도 그대로', (await page.getByTestId('home-ask-input').inputValue()) === '한솔테크 통화했는데 매출 30억이고 직원 12명 다음 주에')
    await page.getByTestId('home-ask-input').fill('요즘 고객이 망설이면 뭐라고 하면 좋을까')
    await page.getByTestId('home-ask-send').click()
    await page.getByTestId('home-ask-thread').waitFor({ timeout: 10000 })
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask-input').waitFor()
    check('G8b 보낸 글은 다시 채우지 않는다', (await page.getByTestId('home-ask-input').inputValue()) === '')
    await ctx.close()
  }
  check('G7 JS 오류 0', errs.length === 0, errs)
} catch (e) {
  check('도중에 멈춤', false, String(e).slice(0, 600))
}
await browser.close()
console.log(`\ngate: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
