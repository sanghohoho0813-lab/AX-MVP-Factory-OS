/**
 * qa:saytodo — D-907 대표가 겪은 것(2026-12-14): 말로 일정 여러 개를 한꺼번에 · AI 비서에서 규칙으로 한 일도 대화에 쌓이기.
 *
 * 대표가 마이크에 한 말(받아 적힌 꼴 그대로)을 질문칸에 넣는다(받아 적기 뒤는 같은 길잡이 · 같은 판).
 *  390   오늘 대화창: "오늘 일정 좀 넣어줘. 일단 오후 5시 반에 회사 전체 회의 갈 거고, 그다음에 뭐였더라? …"
 *          → 넣을 할 일 3줄(오후 5시 반 회사 전체 회의 · 오후 7시 교육 · 오후 9시 운동 · 모두 개인 일정 · 오늘) → 바로 넣기(기본) →
 *          업무 일기에 그 세 줄만(받아 적힌 말 한 줄 · '볼래' 0 · service_key personal)
 *        받아 적힌 꼴(쉼표 · 물음표 없이) 한 번 더 → 같은 세 줄
 *        D-908 '매주 월요일 아침에 미수금 정리하라고 알려 줘' → 매주 12번 → [되돌리기] → '매주 4번' 으로 4줄 · '서류 유효기간 끝나가는 거' 가 마케팅으로 안 감
 *        D-913 '견적서 보내기 계약서 검토 세금계산서 발행 넣어 줘' → 3줄(판에서 한 번 누르게)
 *  1440  AI 비서: 같은 말 → 같은 판 · 대화에 내 말 + '할 일 3개를 넣었어요' 한 장 · 새로 고쳐도 남음 · 지난 대화 목록에 그 대화
 *        '택시비 2만 원 비용으로 적어 줘'(돈 적기) · '회사 전체 회의 내일로 미뤄 줘'(할 일 옮기기)도 대화에 한 장씩 · 누르는 단추 0(읽기만)
 *
 *   node e2e/saytodo.mjs http://localhost:4390 [사진 폴더]
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { seedScript } from './seed.mjs'

process.env.TZ = 'Asia/Seoul'
const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true })
const NOW = new Date('2026-12-14T15:10:00+09:00')
const TODAY = '2026-12-14'

let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c || d === undefined ? '' : ' ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700)}`)
}
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

const SAID = '오늘 일정 좀 넣어줘. 일단 오후 5시 반에 회사 전체 회의 갈 거고, 그다음에 뭐였더라? 오후 7시에 교육이고, 9시에는 그 저걸로 갈 거야. 저 운동하러 갈 거야. 이거 3개 다 개인 일정이니까 개인 일정 넣어줘'
const SAID_RAW = '오늘 일정 좀 넣어 줘 일단 오후 5시 반이고 회사 전체 회의 가야 되는 거고 그다음에 뭐 있고 있지 저녁 7시부터 교육 있고 9시 운동 갈 거야 3개 다 개인 일정이야 한번 넣어 볼래'
const WANT = ['오후 5시 반 회사 전체 회의', '오후 7시 교육', '오후 9시 운동']

/** 오늘 넣은 할 일(이 시험이 넣은 것만 — 시험 앞에 있던 줄은 뺀다) */
const todaysTodos = (page, before) =>
  page.evaluate(
    ({ before, today }) =>
      JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
        .filter((e) => (e.entryType || e.entry_type) === 'follow_up' && !before.includes(e.id) && (e.dueDate || e.due_date) === today)
        .map((e) => ({ content: e.content, kind: e.serviceKey ?? e.service_key ?? null })),
    { before, today: TODAY },
  )
const ids = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').map((e) => e.id))

const browser = await chromium.launch()
try {
  // ───────────────────────────── 390 오늘 대화창
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    await ctx.clock.install({ time: NOW })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
    await page.evaluate(seedScript())
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask') || k === 'axmvp.voiceTodo.mode') localStorage.removeItem(k)
    })
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()
    const before = await ids(page)
    await page.getByTestId('home-ask-input').fill(SAID)
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1', null, { timeout: 10000 })
    const lines = await page.getByTestId('home-ask-cmd-item').allInnerTexts()
    const saved = await todaysTodos(page, before)
    check(
      "H1 대표가 한 말 그대로 → 넣을 할 일 3줄(오후 5시 반 회사 전체 회의 · 오후 7시 교육 · 오후 9시 운동) · 바로 넣기",
      lines.length === 3 && WANT.every((w, i) => lines[i].includes(w)),
      lines,
    )
    check(
      "H2 업무 일기에는 그 세 줄만 — 받아 적힌 말 한 줄 · '볼래' 0 · 모두 개인 일정(personal) · 오늘",
      saved.length === 3 && WANT.every((w) => saved.some((s) => s.content === w)) && saved.every((s) => s.kind === 'personal') && !saved.some((s) => /볼래|거고|뭐였더라/.test(s.content)),
      saved,
    )
    await shot(page, 'saytodo-home-390')
    check('H3 390 넘침 0', (await overflowX(page)) <= 0)

    // 받아 적힌 꼴(쉼표 · 물음표 없음) — 같은 세 줄(이번에는 '저녁 7시' 로 말했으니 저녁)
    const before2 = await ids(page)
    await page.getByTestId('home-ask-input').fill(SAID_RAW)
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction((n) => {
      const all = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
      return all.length >= n + 3
    }, before2.length, { timeout: 10000 })
    const saved2 = await todaysTodos(page, before2)
    check("H4 받아 적힌 꼴 그대로(쉼표 · 물음표 없음)도 같은 세 줄 · 개인 일정", saved2.length === 3 && saved2.map((s) => s.content).sort().join('|') === ['오후 5시 반 회사 전체 회의', '저녁 7시 교육', '저녁 9시 운동'].sort().join('|') && saved2.every((s) => s.kind === 'personal'), saved2)

    // D-908 반복 할 일 — '매주 월요일 아침에 미수금 정리하라고 알려 줘' → 매주 12번 바로 넣기 → [되돌리기] → '매주 4번' 으로 고쳐 넣기
    const allTodos = (page, before) =>
      page.evaluate(
        (before) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').filter((e) => (e.entryType || e.entry_type) === 'follow_up' && !before.includes(e.id)).map((e) => ({ content: e.content, due: e.dueDate || e.due_date })),
        before,
      )
    const before3 = await ids(page)
    await page.getByTestId('home-ask-input').fill('매주 월요일 아침에 미수금 정리하라고 알려 줘')
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1', null, { timeout: 10000 })
    const rep12 = await allTodos(page, before3)
    const repText = await page.getByTestId('home-ask-cmd-repeat').innerText()
    check(
      "R1 '매주 월요일 아침에 미수금 정리하라고 알려 줘' → 매주 12번(오늘 월요일부터 7일마다 · 글 '아침 미수금 정리' — '매주' 가 글에 안 남음) · 판에 '매주 · 12번'",
      rep12.length === 12 && rep12.every((t) => t.content === '아침 미수금 정리') && rep12.map((t) => t.due).sort()[0] === TODAY && rep12.map((t) => t.due).sort()[11] === '2027-03-01' && /매주 · 12번/.test(repText),
      { n: rep12.length, first: rep12.map((t) => t.due).sort().slice(0, 3), repText },
    )
    await page.getByTestId('home-ask-cmd-undo').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '0', null, { timeout: 10000 })
    check('R2 [되돌리기] → 12줄 모두 지움 · 판이 돌아옴(반복 고르는 칸)', (await allTodos(page, before3)).length === 0 && (await page.getByTestId('home-ask-cmd-repeat').evaluate((el) => el.tagName)) === 'SELECT')
    await page.getByTestId('home-ask-cmd-repeat').selectOption('4')
    const head = await page.getByTestId('home-ask-cmd-head').innerText()
    await page.evaluate(() => document.querySelectorAll('[role="status"], [data-testid="toast"], [data-testid="toast-stack"]').forEach((e) => (e.style.display = 'none')))
    if (SHOTS) await page.getByTestId('home-ask-cmd').screenshot({ path: path.join(SHOTS, 'saytodo-repeat-390.png') })
    await page.getByTestId('home-ask-cmd-save').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1', null, { timeout: 10000 })
    const rep4 = (await allTodos(page, before3)).map((t) => t.due).sort()
    check("R3 '매주 4번' 으로 고쳐 넣기 → 4줄(12/14 · 12/21 · 12/28 · 1/4) · 머리 '매주 4번'", rep4.join(',') === '2026-12-14,2026-12-21,2026-12-28,2027-01-04' && /매주 4번/.test(head), { rep4, head })
    check('R4 390 반복 판 넘침 0', (await overflowX(page)) <= 0)
    // D-913 쉼표 없이 이어 말한 목록 — 일마다 한 줄 · 판에서 한 번 누르게
    const before6 = await ids(page)
    await page.getByTestId('home-ask-input').fill('견적서 보내기 계약서 검토 세금계산서 발행 넣어 줘')
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="home-ask-cmd-text"]').length === 3, null, { timeout: 8000 }).catch(() => undefined)
    const list6 = await page.getByTestId('home-ask-cmd-text').evaluateAll((els) => els.map((e) => e.value))
    check("R6 '견적서 보내기 계약서 검토 세금계산서 발행 넣어 줘' → 3줄(견적서 보내기 · 계약서 검토 · 세금계산서 발행) · 바로 넣지 않음(나눈 자리를 보고 한 번)", list6.join('|') === '견적서 보내기|계약서 검토|세금계산서 발행' && (await page.getByTestId('home-ask-cmd').getAttribute('data-saved')) === '0' && (await ids(page)).length === before6.length, list6)
    await page.getByTestId('home-ask-cmd-cancel').click()
    // 길잡이 버그 — '서류 끝나가는 거 뭐 있어' 가 마케팅 화면을 열던 것
    await page.getByTestId('home-ask-input').fill('서류 유효기간 끝나가는 거 알려 줘')
    await page.getByTestId('home-ask-send').click()
    await page.waitForTimeout(1200)
    check("R5 '서류 유효기간 끝나가는 거 알려 줘' → 마케팅 화면으로 가지 않음(곧 만료되는 서류 한 장)", !/marketing/.test(page.url()) && /만료/.test(await page.getByTestId('home-ask').innerText()), page.url())
    check('H5 화면 오류 0', errors.length === 0, errors)
    await ctx.close()
  }

  // ───────────────────────────── 1440 AI 비서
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
    const before = await ids(page)
    await page.getByTestId('as-input').fill(SAID)
    await page.getByTestId('as-send').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="as-todo-cmd"] [data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1', null, { timeout: 10000 })
    const saved = await todaysTodos(page, before)
    check('A1 AI 비서에서 같은 말 → 같은 세 줄 · 개인 일정 · AI 0', saved.length === 3 && WANT.every((w) => saved.some((s) => s.content === w)) && saved.every((s) => s.kind === 'personal') && ai === 0, { saved, ai })
    // 대화에 쌓였나 — 내 말 + '할 일 3개를 넣었어요' 한 장
    await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((x) => /할 일 3개를 넣었어요/.test(x.textContent ?? '')), null, { timeout: 8000 })
    const me = await page.locator('[data-testid="as-me"]').allInnerTexts().catch(() => [])
    const cardText = await page.locator('[data-testid="as-cmd"]').last().innerText()
    check(
      "A2 대화에 내 말 + '할 일 3개를 넣었어요' 한 장(세 줄 · 개인 일정) — 예전에는 질문칸 위 판에만 보이고 대화에는 안 남았다",
      me.some((t) => t.includes('회사 전체 회의')) && WANT.every((w) => cardText.includes(w)) && /개인 일정/.test(cardText),
      { me: me.slice(-1), cardText },
    )
    const echo = await page.locator('[data-testid="as-todo-cmd"] [data-testid="home-ask-cmd-q"]').count()
    const mine = (await page.locator('[data-testid="as-me"]').allInnerTexts()).filter((t) => t.includes('회사 전체 회의')).length
    check('A2b 내 말은 대화에 한 번만(질문칸 위 판에 되풀이 0) · 판에는 [되돌리기] 가 그대로', echo === 0 && mine === 1 && (await page.locator('[data-testid="as-todo-cmd"] [data-testid="home-ask-cmd-undo"]').count()) === 1, { echo, mine })
    check('A3 대화에 남은 한 장은 읽기만(누르는 단추 0)', (await page.locator('[data-testid="as-cmd"]').last().locator('[data-testid="cmd-action"]').count()) === 0)
    await shot(page, 'saytodo-assistant-1440')

    // 돈 적기 · 할 일 옮기기도 대화에
    await page.getByTestId('as-input').fill('택시비 2만 원 비용으로 적어 줘')
    await page.getByTestId('as-send').click()
    await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((x) => /택시비/.test(x.textContent ?? '') && /적었어요/.test(x.textContent ?? '')), null, { timeout: 8000 })
    await page.getByTestId('as-input').fill('회사 전체 회의 내일로 미뤄 줘')
    await page.getByTestId('as-send').click()
    await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((x) => /회사 전체 회의/.test(x.textContent ?? '') && /옮겼어요|미뤘어요/.test(x.textContent ?? '')), null, { timeout: 8000 }).catch(() => undefined)
    const cards = await page.locator('[data-testid="as-cmd"]').allInnerTexts()
    check("A4 '택시비 2만 원 비용으로 적어 줘'(돈 적기) · '회사 전체 회의 내일로 미뤄 줘'(할 일 옮기기)도 대화에 한 장씩", cards.some((t) => /택시비/.test(t) && /적었어요/.test(t)) && cards.some((t) => /회사 전체 회의/.test(t) && /(옮겼어요|미뤘어요)/.test(t)), cards.map((t) => t.split('\n')[0]))

    // 새로 고쳐도 남는다(저장)
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByTestId('assistant-page').waitFor({ timeout: 10000 })
    const list = await page.locator('[data-testid="as-list-row"]').allInnerTexts().catch(() => [])
    const firstConv = page.locator('[data-testid="as-list-row"]').first()
    if (await firstConv.count()) await firstConv.click()
    await page.waitForTimeout(800)
    const cardsAfter = await page.locator('[data-testid="as-cmd"]').allInnerTexts()
    check("A5 새로 고쳐도 그 대화에 세 장이 그대로(지난 대화 목록에도)", cardsAfter.some((t) => /할 일 3개를 넣었어요/.test(t)) && cardsAfter.some((t) => /택시비/.test(t)) && list.length >= 1, { list: list.slice(0, 3), cards: cardsAfter.map((t) => t.split('\n')[0]) })
    check('A6 1440 넘침 0 · 화면 오류 0', (await overflowX(page)) <= 0 && errors.length === 0, errors)
    await ctx.close()
  }
} finally {
  await browser.close()
}
console.log(`\nqa:saytodo: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
