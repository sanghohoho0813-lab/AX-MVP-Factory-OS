/**
 * qa:paste — D-910 붙여 넣은 글 → 할 일 · 업체 기록(ChatGPT · Claude 답 · 회의 정리를 그대로 붙여 넣기).
 *
 *  390   오늘 대화창
 *          P1 'ChatGPT 답' 번호 목록 + '아래 내용 할 일로 넣어 줘' → 넣을 할 일 판 3줄(바로 넣지 않음 — 한 번 누르게) · 말끝 '준비하세요' → '준비하기' · 괄호 속 마감 → 12/20
 *          P2 [3개 넣기] → 업무 일기에 그 세 줄
 *          P3 '한솔테크 미팅 정리' 여러 줄 + '이거 기록해 줘' → 할 일 판(사업계획서 초안 보내기) + 기록 판 '한솔테크(주) 기록에 남길까요?'
 *             (매출 52억 · 직원 18명 · 청년 채용 계획 있음 · 다음 약속 12/22) — 누르기 전에는 바뀐 것 0
 *          P4 [기록에 남기기] → 업무 일기 메모(그 업체) · 업체 다음 할 일 · 직원 수 → [되돌리기] → 메모 지움 · 업체 칸 그 전 값
 *          P5 이야기 글(할 일 꼴이 아님)은 붙여 넣기로 가로채지 않음 · 390 넘침 0
 *  1440  AI 비서: 체크 칸 목록('- [ ] …' 둘 · '- [x]' 하나) → 넣을 할 일 판 2줄(한 것 빼고) → [2개 넣기] → 대화에 '할 일 2개를 넣었어요'
 *
 *   node e2e/paste.mjs http://localhost:4390 [사진 폴더]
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
const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const journal = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]'))
const ids = async (page) => (await journal(page)).map((e) => e.id)
const client = (page, id) => page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((c) => c.id === id), id)
const hideToasts = (page) => page.evaluate(() => document.querySelectorAll('[role="status"], [data-testid="toast-stack"]').forEach((e) => (e.style.display = 'none')))

const GPT = '아래 내용 할 일로 넣어 줘\n1. **서류 준비**: 사업자등록증, 재무제표 3년치를 준비하세요.\n2. **정책자금 신청**: 중진공 온라인 신청 (마감 12월 20일)\n3. 대표님과 2차 미팅 일정 잡기'
const MEET = '한솔테크 미팅 정리\n- 작년 매출 52억, 직원 18명\n- 내년에 청년 2명 뽑을 계획\n- 다음 주 화요일 오후 2시 2차 미팅\n- 사업계획서 초안 보내기\n이거 기록해 줘'
const CHECK = '- [ ] 다움에너지 잔금 청구\n- [ ] 한솔테크 서류 요청\n- [x] 홈페이지 수정'

const browser = await chromium.launch()
try {
  // ───────────────────────────── 390 오늘 대화창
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
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask') || k === 'axmvp.voiceTodo.mode') localStorage.removeItem(k)
    })
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()

    const before = await ids(page)
    await page.getByTestId('home-ask-input').fill(GPT)
    await page.getByTestId('home-ask-send').click()
    await page.getByTestId('home-ask-cmd').waitFor({ timeout: 8000 })
    await page.waitForTimeout(400)
    const lines = await page.getByTestId('home-ask-cmd-text').evaluateAll((els) => els.map((e) => e.value))
    const days = await page.getByTestId('home-ask-cmd-item').evaluateAll((els) => els.map((e) => e.getAttribute('data-date')))
    const notYet = (await ids(page)).length === before.length
    check(
      "P1 ChatGPT 번호 목록 + '아래 내용 할 일로 넣어 줘' → 넣을 할 일 판 3줄(바로 넣지 않음) · '준비하세요' → '준비하기' · 괄호 속 마감 → 12/20",
      lines.length === 3 && /서류 준비 — 사업자등록증, 재무제표 3년치 준비하기/.test(lines[0]) && /정책자금 신청 — 중진공 온라인 신청/.test(lines[1]) && days[1] === '2026-12-20' && (await page.getByTestId('home-ask-cmd').getAttribute('data-saved')) === '0' && notYet,
      { lines, days, notYet },
    )
    if (SHOTS) {
      await hideToasts(page)
      await page.getByTestId('home-ask-cmd').screenshot({ path: path.join(SHOTS, 'paste-gpt-390.png') })
    }
    await page.getByTestId('home-ask-cmd-save').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1', null, { timeout: 8000 })
    const made = (await journal(page)).filter((e) => !before.includes(e.id))
    check('P2 [3개 넣기] → 업무 일기에 그 세 줄(정책자금 신청은 12/20) · AI 0', made.length === 3 && made.some((e) => /정책자금 신청/.test(e.content) && e.dueDate === '2026-12-20') && ai === 0, { made: made.map((e) => [e.content, e.dueDate]), ai })

    // 회의 정리 + 기록해 줘
    const hansol0 = await client(page, 'cli_hansol')
    const before3 = await ids(page)
    await page.getByTestId('home-ask-input').fill(MEET)
    await page.getByTestId('home-ask-send').click()
    await page.getByTestId('home-quick-card').waitFor({ timeout: 8000 })
    await page.waitForFunction(() => /기록에 남길까요/.test(document.querySelector('[data-testid="home-quick-card"]')?.textContent ?? ''), null, { timeout: 8000 })
    const card = await page.getByTestId('home-quick-card').innerText()
    const todoLines = await page.getByTestId('home-ask-cmd-text').evaluateAll((els) => els.map((e) => e.value))
    check(
      "P3 회의 정리 + '이거 기록해 줘' → 할 일 판(사업계획서 초안 보내기 하나 — 다음 약속 줄은 할 일로 안 넣음) + 기록 판 '한솔테크(주) 기록에 남길까요?' · 매출 52억 · 직원 18명 · 청년 채용 계획 있음 · 다음 약속 12/22 · 누르기 전 바뀐 것 0",
      /한솔테크\(주\) 기록에 남길까요/.test(card) && /52억/.test(card) && /18명/.test(card) && /청년/.test(card) && /12\/22/.test(card) && todoLines.length === 1 && /사업계획서 초안 보내기/.test(todoLines[0]) && (await ids(page)).length === before3.length,
      { card, todoLines },
    )
    if (SHOTS) {
      await hideToasts(page)
      await page.getByTestId('home-quick').screenshot({ path: path.join(SHOTS, 'paste-note-390.png') })
    }
    await page.locator('[data-testid="home-quick-card"] [data-testid="cmd-action"]').first().click()
    await page.waitForFunction(() => /기록에 남겼어요/.test(document.querySelector('[data-testid="home-quick-card"]')?.textContent ?? ''), null, { timeout: 8000 })
    const note = (await journal(page)).find((e) => !before3.includes(e.id) && e.entryType === 'note')
    const hansol1 = await client(page, 'cli_hansol')
    check(
      "P4 [기록에 남기기] → 업무 일기 메모(한솔테크 · 원문) · 업체 다음 할 일 12/22 · 칸이 바뀜",
      !!note && note.clientId === 'cli_hansol' && /사업계획서 초안 보내기/.test(note.content) && hansol1.nextActionDueDate === '2026-12-22' && JSON.stringify(hansol1) !== JSON.stringify(hansol0),
      { note: note?.content?.slice(0, 40), next: [hansol1.nextAction, hansol1.nextActionDueDate] },
    )
    await page.locator('[data-testid="home-quick-card"] [data-testid="cmd-undo"]').click()
    await page.waitForFunction((id) => !JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').some((e) => e.id === id), note?.id, { timeout: 8000 })
    await page.waitForTimeout(500)
    const hansol2 = await client(page, 'cli_hansol')
    check(
      "P4b [되돌리기] → 메모 지움 · 업체 다음 할 일 · 상황 답이 그 전 값으로",
      hansol2.nextAction === hansol0.nextAction && hansol2.nextActionDueDate === hansol0.nextActionDueDate && JSON.stringify(hansol2.decided ?? {}) === JSON.stringify(hansol0.decided ?? {}),
      { was: [hansol0.nextAction, hansol0.nextActionDueDate], now: [hansol2.nextAction, hansol2.nextActionDueDate] },
    )
    // 이야기 글은 가로채지 않는다(보통 물음 — AI)
    await page.getByTestId('home-ask-input').fill('오늘 회의에서 나온 이야기\n대표님이 요즘 매출이 줄어서 걱정이 많으시다.\n정책자금은 내년 초에 다시 보자고 하셨다.')
    const beforeAi = ai
    await page.getByTestId('home-ask-send').click()
    await page.waitForTimeout(1500)
    check('P5 이야기 글은 붙여 넣기로 가로채지 않음(보통 물음 — AI 로) · 390 넘침 0 · 화면 오류 0', ai > beforeAi && (await overflowX(page)) <= 0 && errors.length === 0, { ai, beforeAi, errors })
    // D-919 미팅 · 통화 뒤 한 마디 → 그 업체 기록 판(AI 0 · 한 번 누르게)
    const daum0 = await client(page, 'cli_daum')
    const before6 = await ids(page)
    const ai6 = ai
    await page.getByTestId('home-ask-input').fill('다움에너지 대표님이랑 통화했는데 직원 32명이래 다음 주 화요일 2차 미팅 하기로 했어')
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction(() => /기록에 남길까요/.test(document.querySelector('[data-testid="home-quick-card"]')?.textContent ?? ''), null, { timeout: 8000 })
    const card6 = await page.getByTestId('home-quick-card').innerText()
    check("P6 D-919 '다움에너지 대표님이랑 통화했는데 직원 32명이래 다음 주 화요일 2차 미팅 하기로 했어' → '다움에너지 기록에 남길까요?' · 직원 32명 · 다음 약속 12/22 · 누르기 전 바뀐 것 0 · AI 0",
      /다움에너지 기록에 남길까요/.test(card6) && /32명/.test(card6) && /12\/22/.test(card6) && (await ids(page)).length === before6.length && ai === ai6, { card6, ai, ai6 })
    if (SHOTS) {
      await hideToasts(page)
      await page.getByTestId('home-quick').screenshot({ path: path.join(SHOTS, 'debrief-390.png') })
    }
    await page.locator('[data-testid="home-quick-card"] [data-testid="cmd-action"]').first().click()
    await page.waitForFunction(() => /기록에 남겼어요/.test(document.querySelector('[data-testid="home-quick-card"]')?.textContent ?? ''), null, { timeout: 8000 })
    const note6 = (await journal(page)).find((e) => !before6.includes(e.id) && e.entryType === 'note')
    const daum1 = await client(page, 'cli_daum')
    check("P7 D-919 [기록에 남기기] → 업무 일기 메모(다움에너지 · 한 말 그대로) · 다음 할 일 12/22 · 칸이 바뀜",
      !!note6 && note6.clientId === 'cli_daum' && /통화했는데 직원 32명이래/.test(note6.content) && daum1.nextActionDueDate === '2026-12-22' && JSON.stringify(daum1) !== JSON.stringify(daum0),
      { note: note6?.content, next: [daum1.nextAction, daum1.nextActionDueDate] })
    // '○○ 통화했어' 만은 예전처럼 할 일 끝내기 쪽(기록 판 0)
    await page.getByTestId('home-ask-input').fill('다움에너지 통화했어')
    await page.getByTestId('home-ask-send').click()
    await page.waitForTimeout(1200)
    const quick8a = await page.locator('[data-testid="home-quick"]').innerText().catch(() => '')
    // D-923 만나고 온 말 속 약속 → 할 일 판(한 번 누르게) + 기록 판
    await page.getByTestId('home-ask-input').fill('한솔테크 미팅했는데 재무제표 금요일까지 보내 주기로 했어')
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction(() => /기록에 남길까요/.test(document.querySelector('[data-testid="home-quick-card"]')?.textContent ?? '') && !!document.querySelector('[data-testid="home-ask-cmd-text"]'), null, { timeout: 8000 })
    const p9lines = await page.getByTestId('home-ask-cmd-text').evaluateAll((els) => els.map((e) => e.value))
    const p9days = await page.getByTestId('home-ask-cmd-item').evaluateAll((els) => els.map((e) => e.getAttribute('data-date')))
    check("P9 D-923 '한솔테크 미팅했는데 재무제표 금요일까지 보내 주기로 했어' → 할 일 판 '한솔테크 재무제표 받기'(12/18 · 그쪽이 주는 것 → 받기) + 기록 판 · 바로 넣지 않음",
      p9lines.length === 1 && p9lines[0] === '한솔테크 재무제표 받기' && p9days[0] === '2026-12-18' && (await page.getByTestId('home-ask-cmd').getAttribute('data-saved')) === '0', { p9lines, p9days })
    if (SHOTS) {
      await hideToasts(page)
      await page.screenshot({ path: path.join(SHOTS, 'debrief-promise-390.png'), fullPage: false })
    }
    const quick8 = await page.locator('[data-testid="home-quick"]').innerText().catch(() => '')
    check("P8 D-919 '다움에너지 통화했어' 만은 기록 판으로 가로채지 않음(예전 그대로) · 390 넘침 0 · 화면 오류 0", !/기록에 남길까요/.test(quick8a) && !!quick8 && (await overflowX(page)) <= 0 && errors.length === 0, { quick8: quick8.slice(0, 120), errors })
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
    await page.getByTestId('as-input').fill(CHECK)
    await page.getByTestId('as-send').click()
    await page.locator('[data-testid="as-todo-cmd"] [data-testid="home-ask-cmd"]').waitFor({ timeout: 8000 })
    const lines = await page.locator('[data-testid="as-todo-cmd"] [data-testid="home-ask-cmd-text"]').evaluateAll((els) => els.map((e) => e.value))
    check("A1 AI 비서에 체크 칸 목록 → 넣을 할 일 판 2줄(한 것 '[x] 홈페이지 수정' 빼고) · 업체 붙음 · 바로 넣지 않음 · AI 0", lines.length === 2 && /다움에너지 잔금 청구/.test(lines[0]) && /한솔테크 서류 요청/.test(lines[1]) && (await ids(page)).length === before.length && ai === 0, { lines, ai })
    await page.locator('[data-testid="as-todo-cmd"] [data-testid="home-ask-cmd-save"]').click()
    const logged = await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="as-cmd"]')].some((x) => /할 일 2개를 넣었어요/.test(x.textContent ?? '')), null, { timeout: 8000 }).then(() => true, () => false)
    const made = (await journal(page)).filter((e) => !before.includes(e.id))
    check("A2 [2개 넣기] → 업무 일기 두 줄(다움에너지 · 한솔테크) · 대화에 '할 일 2개를 넣었어요' 한 장", logged && made.length === 2 && made.some((e) => e.clientId === 'cli_daum') && made.some((e) => e.clientId === 'cli_hansol'), { made: made.map((e) => [e.content, e.clientId]) })
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'paste-assistant-1440.png') })
    check('A3 1440 넘침 0 · 화면 오류 0', (await overflowX(page)) <= 0 && errors.length === 0, errors)
    await ctx.close()
  }
} finally {
  await browser.close()
}
console.log(`\nqa:paste: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
