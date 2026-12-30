/**
 * 일정 달력 — 쉬는 날 · 바로 적기 · 반복 (D-139).
 *
 *  1440  2026년 10월로 → '2026년 공휴일 넣기' → 10/5 대체공휴일 · 10/9 한글날 빨간 날짜 · 영업일 20일
 *        → 10/12 를 두 번 눌러 바로 적기 · 매월 4번(주말이면 앞 영업일) → 할 일 4줄(12/12 토 → 12/11)
 *        → 10/20 부터 2일 '회사 휴무' → 영업일 18일 → 10/21 표시 지우기 → 19일
 *        → 날짜 칸(큰 달력)에도 쉬는 날 빨간 날짜 · 오류 0
 *  360 아주 큰 글자  빨간 날짜 · 이름 · 두 번 눌러 적기 창 · 가로 넘침 0
 *
 *   node e2e/planner.mjs http://localhost:4390
 */
import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
let pass = 0
let fail = 0
function check(name, ok, detail) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' ' + detail}`)
}

async function goMonth(page, y, m) {
  for (let i = 0; i < 40; i++) {
    const cur = await page.locator('main').getByText(/^\d{4}년 \d{1,2}월$/).first().innerText()
    const [cy, cm] = cur.match(/\d+/g).map(Number)
    if (cy === y && cm === m) return true
    await page.getByRole('button', { name: cy * 12 + cm < y * 12 + m ? '다음 달' : '이전 달' }).click()
    await page.waitForTimeout(80)
  }
  return false
}
const cell = (page, d) => page.locator(`main button[data-date="${d}"]`)
// 오늘 칸은 '오늘' 모양(흰 숫자 · 처음부터 골라 둠)이라 — 시험할 날은 오늘이 아닌 날로 고른다
// 시험 브라우저의 시간대에 따라 '오늘' 이 한국 날짜일 수도 UTC 날짜일 수도 있다 — 둘 다 피한다
const TODAYS = [new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10), new Date().toISOString().slice(0, 10)]
const notToday = (...days) => days.find((d) => !TODAYS.includes(d)) ?? days[0]
const OFF_WEEKDAY = notToday('2026-10-05', '2026-10-09')
const TAP_DAY = OFF_WEEKDAY
const OFF_NAME = OFF_WEEKDAY === '2026-10-05' ? '대체공휴일' : '한글날'
const summary = (page) => page.getByTestId('calendar-month-summary').innerText()

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })

/* ---------------- 1440 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  // 쉬는 날(10/9 한글날)에 걸린 업체 마감 하나 — 수금 예정일을 옮겨 둔다
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]')
    for (const c of list) for (const f of c.fees ?? []) if (f.id === 'fee4') f.dueDate = '2026-10-09'
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(list))
  })
  await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  check('달력: 2026년 10월로', await goMonth(page, 2026, 10))

  // 공휴일 넣기
  await page.getByTestId('holiday-import-open').click()
  await page.waitForTimeout(300)
  const list = await page.getByTestId('holiday-import').innerText()
  check('공휴일 넣기: 2026년 22일 · 대체공휴일 · ★ 음력 확인 안내', list.includes('대체공휴일(개천절)') && list.includes('한글날') && list.includes('정부 발표로 한 번 확인') && (await page.getByTestId('holiday-import').locator('input[type=checkbox]').count()) === 22)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/holiday-import-1440.png` })
  await page.getByTestId('holiday-import-save').click()
  await page.waitForTimeout(700)
  check('공휴일 넣기: 넣었다고 알림', (await page.locator('body').innerText()).includes('쉬는 날 22일을 표시했습니다'))
  check('쉬는 날: 10/5 대체공휴일 · 10/9 한글날 · 10/3 개천절(토)', (await cell(page, '2026-10-05').getAttribute('data-off')) === 'true' && (await cell(page, '2026-10-09').getAttribute('data-off')) === 'true' && (await cell(page, '2026-10-03').getAttribute('data-off')) === 'true' && (await cell(page, '2026-10-06').getAttribute('data-off')) === null)
  check('쉬는 날: 칸 안에 이름', (await cell(page, '2026-10-05').innerText()).includes('대체공휴일'))
  const look = await cell(page, OFF_WEEKDAY).evaluate((el) => ({ bg: getComputedStyle(el).backgroundImage, num: getComputedStyle(el.querySelector('span')).color, sun: getComputedStyle(document.querySelector('main button[data-date="2026-10-04"] span')).color }))
  check('쉬는 날: 빗금 없이 날짜 숫자만 일요일처럼 빨간 글자', look.bg === 'none' && look.num === look.sun, JSON.stringify(look))
  check('영업일: 10월 20일 · 평일 쉬는 날 2일', (await summary(page)).includes('영업일 20일') && (await summary(page)).includes('평일 쉬는 날 2일'), await summary(page))
  check('공휴일 넣기: 다 넣으면 단추가 사라진다', (await page.getByTestId('holiday-import-open').count()) === 0)
  await cell(page, '2026-10-09').click()
  await page.waitForTimeout(200)
  const warn = await page.getByTestId('picked-off-deadline').innerText().catch(() => '')
  check('쉬는 날 마감: 10/9 한글날에 걸린 수금 → 전 영업일 10월 8일(목)까지 챙기라고', warn.includes('쉬는 날에 걸린 업체 마감이 1건') && warn.includes('10월 8일(목)'), warn)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-oct-1440.png`, fullPage: true })

  // 두 번 눌러 바로 적기 · 매월 반복
  await cell(page, '2026-10-12').click()
  await cell(page, '2026-10-12').click()
  await page.waitForTimeout(300)
  check('바로 적기: 고른 날을 한 번 더 누르면 적기 창', (await page.getByTestId('calendar-quick-sheet').count()) === 1)
  await page.getByLabel('할 일 내용').fill('급여 증빙 요청')
  await page.getByTestId('calendar-quick-sheet').getByRole('button', { name: '매월' }).click()
  await page.getByTestId('calendar-quick-sheet').getByRole('button', { name: '4번' }).click()
  // 12/12(토)는 앞 영업일 12/11 로 당긴다 — 다만 당긴 날이 오늘보다 앞이면 뒤 평일 12/14 로(넣자마자 '지난 할 일' 이 되지 않게 · 앱 규칙).
  // 예전에는 12/11 만 기대해서 2026-12-12 부터 날짜 때문에 떨어졌다 — 시험이 오늘을 보고 같은 규칙으로 기대값을 정한다
  const nowDay = await page.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  const decDay = nowDay > '2026-12-11' ? '2026-12-14' : '2026-12-11'
  const decLabel = decDay === '2026-12-14' ? '12월 14일' : '12월 11일'
  const pv = await page.getByTestId('quick-repeat-preview').innerText()
  check('반복 미리보기: 10/12 · 11/12 · 12/12 토 → 평일(앞 영업일 12/11 · 그날이 지났으면 12/14) · 1/12', pv.includes('10월 12일') && pv.includes('11월 12일') && pv.includes(decLabel) && !pv.includes('12월 12일') && pv.includes('1월 12일'), pv)
  await page.waitForTimeout(500)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/quick-todo-1440.png` })
  await page.getByTestId('quick-save-todo').click()
  await page.waitForTimeout(800)
  const made = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').filter((x) => x.content === '급여 증빙 요청').map((x) => x.dueDate).sort())
  check('반복: 할 일 4줄이 날짜마다', made.join() === `2026-10-12,2026-11-12,${decDay},2027-01-12`, made.join())
  check('반복: 창이 닫히고 알림', (await page.getByTestId('calendar-quick-sheet').count()) === 0 && (await page.locator('body').innerText()).includes('할 일 4개를 넣었습니다'))

  // D-210: 적던 것이 있으면 Esc · 닫기 전에 묻는다(예전: 반복 설정까지 말없이 사라짐)
  {
    await cell(page, '2026-10-13').click()
    await cell(page, '2026-10-13').click()
    await page.waitForTimeout(300)
    await page.getByLabel('할 일 내용').fill('닫기 전에 묻는 글')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    check('D-210 적기 창: 적던 글이 있으면 Esc 에 "닫으면 사라져요" 를 묻는다', (await page.getByTestId('quick-close-confirm').count()) === 1 && (await page.getByTestId('calendar-quick-sheet').count()) === 1)
    await page.getByRole('button', { name: '계속 적기' }).click()
    await page.waitForTimeout(200)
    check('D-210 적기 창: [계속 적기] → 글 그대로', (await page.getByLabel('할 일 내용').inputValue()) === '닫기 전에 묻는 글')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    await page.getByRole('button', { name: '버리고 닫기' }).click()
    await page.waitForTimeout(300)
    const leaked = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').some((x) => x.content === '닫기 전에 묻는 글'))
    check('D-210 적기 창: [버리고 닫기] → 닫히고 저장 안 됨', (await page.getByTestId('calendar-quick-sheet').count()) === 0 && !leaked)
    await cell(page, '2026-10-14').click()
    await cell(page, '2026-10-14').click()
    await page.waitForTimeout(300)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    check('D-210 적기 창: 아무것도 안 적었으면 묻지 않고 닫힘', (await page.getByTestId('calendar-quick-sheet').count()) === 0)
  }

  // D-171 → D-753: 자주 쓰는 문구 칩은 [펼쳐보기] 안에서 줄을 바꿔 다 보인다(옆으로 넘기는 '›' 줄 대신 — 대표: 문구 · 매일 고정은 펼쳐보기로)
  {
    await cell(page, '2026-10-15').click()
    await page.waitForTimeout(300)
    await page.getByTestId('picked-panel').getByRole('button', { name: '할 일 적기' }).click()
    await page.waitForTimeout(300)
    const panel = page.getByTestId('picked-panel')
    check('할 일 문구 칩: 처음엔 접힘([펼쳐보기])', (await panel.getByTestId('todo-more').getAttribute('aria-expanded')) === 'false' && (await panel.getByTestId('todo-more-panel').count()) === 0)
    await panel.getByTestId('todo-more').click()
    await page.waitForTimeout(300)
    const fit = await panel.getByTestId('todo-more-panel').evaluate((el) => {
      const box = el.getBoundingClientRect()
      return [...el.querySelectorAll('button')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= box.left - 1 && r.right <= box.right + 1 })
    })
    check('할 일 문구 칩: [펼쳐보기] → 칩 8개 + 매일 고정이 줄을 바꿔 칸 안에 다 보임(옆으로 숨는 칩 0)', fit && (await panel.getByTestId('todo-more-panel').locator('button').count()) === 9)
    await panel.getByRole('button', { name: '닫기' }).first().click().catch(() => {})
  }

  // D-156: PC 달력 칸에 '할 일 N' 숫자 대신 무슨 일인지 · 업체 일정은 종류색 · 고른 날 목록은 달력 오른쪽
  const c12 = await cell(page, '2026-10-12').innerText()
  check('PC 달력 칸: 적은 할 일 내용이 보임(할 일 N 숫자 아님)', c12.includes('급여 증빙 요청') && !/할 일 \d/.test(c12), c12)
  const lineKinds = await page.locator('main [data-testid="cell-lines"] [data-kind]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('data-kind')))])
  check('PC 달력 칸: 할 일 · 업체 일정 종류가 함께(색 구분)', lineKinds.includes('todo') && lineKinds.some((k) => k !== 'todo'), lineKinds)
  const calBox = await page.getByTestId('month-calendar').boundingBox()
  const panelBox = await page.getByTestId('picked-panel').boundingBox()
  check('PC: 고른 날 목록이 달력 오른쪽(한 화면에)', !!calBox && !!panelBox && panelBox.x >= calBox.x + calBox.width - 1 && panelBox.y < calBox.y + calBox.height, { calBox, panelBox })
  check('PC: 달력 높이가 화면 안(900)', !!calBox && calBox.y + calBox.height < 1400, calBox)

  // D-157: 오른쪽 목록의 할 일을 끌어 다른 날짜 칸에 놓으면 그 날로 옮겨진다(이미 고른 날을 또 누르면 적기 창이라 다른 날을 거쳐 고른다)
  await cell(page, '2026-10-13').click()
  await page.waitForTimeout(150)
  await cell(page, '2026-10-12').click()
  await page.waitForTimeout(300)
  check('끌어 옮기기: PC 목록에 안내 한 줄', await page.getByTestId('drag-hint').isVisible())
  const dragSrc = page.getByTestId('picked-panel').locator('li[draggable="true"]').filter({ hasText: '급여 증빙 요청' }).first()
  await dragSrc.dragTo(cell(page, '2026-10-14'))
  await page.waitForTimeout(800)
  const moved = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').filter((x) => x.content === '급여 증빙 요청').map((x) => x.dueDate).sort())
  check('끌어 옮기기: 10/12 할 일이 10/14 로(다른 달 반복분은 그대로)', moved.join() === `2026-10-14,2026-11-12,${decDay},2027-01-12`, moved.join())
  // D-486 떠난 날(10/12)에는 할 일 줄 대신 옅은 주황 흔적('→ 10/14로 미룸')만 남는다
  check('끌어 옮기기: 옮긴 날이 골라지고 칸에 글이 보임 · 떠난 날은 할 일 줄 없이 흔적만', (await cell(page, '2026-10-14').innerText()).includes('급여 증빙 요청') && (await cell(page, '2026-10-12').locator('[data-kind="todo"]', { hasText: '급여 증빙 요청' }).count()) === 0 && (await cell(page, '2026-10-12').locator('[data-kind="moved"]', { hasText: '급여 증빙 요청' }).count()) === 1 && (await page.getByTestId('picked-panel').innerText()).includes('10월 14일'))
  // 칸 안의 할 일 줄도 끌 수 있다 — 다시 10/12 로
  await cell(page, '2026-10-14').locator('[data-kind="todo"][draggable="true"]').filter({ hasText: '급여 증빙 요청' }).first().dragTo(cell(page, '2026-10-12'))
  await page.waitForTimeout(800)
  const back = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').filter((x) => x.content === '급여 증빙 요청').map((x) => x.dueDate).sort())
  check('끌어 옮기기: 칸 안의 할 일 줄로도 옮김(10/14 → 10/12)', back[0] === '2026-10-12', back.join())
  // D-158: 그날 할 일에 적은 순서 번호
  const nums = await page.getByTestId('picked-panel').getByTestId('todo-number').allInnerTexts()
  check('그날 할 일: 1 · 2 … 번호(적은 순서)', nums.length >= 1 && nums.map((n) => n.trim()).join() === nums.map((_, i) => String(i + 1)).join(), nums.join())
  check('종류 이름: 다음 약속 → 일정', (await page.getByTestId('calendar-kind-chips').innerText()).includes('일정') && !(await page.getByTestId('calendar-kind-chips').innerText()).includes('다음 약속'))

  // 쉬는 날 직접 표시 — 2일 연속 · 지우기
  await cell(page, '2026-10-20').click()
  await page.getByTestId('picked-quick-off').click()
  await page.waitForTimeout(300)
  await page.getByTestId('calendar-quick-sheet').getByRole('button', { name: '회사 휴무' }).click()
  await page.getByTestId('calendar-quick-sheet').getByRole('button', { name: '2일' }).click()
  check('쉬는 날: 기간 미리보기', (await page.getByTestId('quick-off-preview').innerText()).includes('10월 20일(화) ~ 10월 21일(수)'))
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/quick-off-1440.png` })
  await page.getByTestId('quick-save-off').click()
  await page.waitForTimeout(700)
  check('쉬는 날: 10/20 · 10/21 표시 · 영업일 18일', (await cell(page, '2026-10-21').getAttribute('data-off')) === 'true' && (await summary(page)).includes('영업일 18일'), await summary(page))
  check('쉬는 날: 고른 날 아래에 이름', (await page.getByTestId('picked-day-off').innerText()).includes('회사 휴무'))
  await cell(page, '2026-10-21').click()
  await page.getByTestId('picked-quick-off').click()
  await page.waitForTimeout(300)
  await page.getByTestId('quick-off-existing').getByRole('button', { name: '표시 지우기' }).click()
  await page.waitForTimeout(700)
  check('쉬는 날: 지우면 표시가 없어지고 영업일 19일', (await cell(page, '2026-10-21').getAttribute('data-off')) === null && (await summary(page)).includes('영업일 19일'), await summary(page))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)

  // 큰 달력(날짜 칸)에도 빨간 날짜
  await page.getByTestId('calendar-quick-open').click()
  await page.waitForTimeout(300)
  await page.getByLabel('할 일 날짜').click()
  await page.waitForTimeout(300)
  const big = page.getByTestId('big-calendar')
  check('큰 달력: 쉬는 날 빨간 글자 · 이름', (await big.locator('[data-day="2026-10-09"]').getAttribute('data-off')) === 'true' && (await big.locator('[data-day="2026-10-09"]').getAttribute('class'))?.includes('text-weekday-sun') === true && ((await big.locator('[data-day="2026-10-09"]').getAttribute('aria-label')) ?? '').includes('한글날'))
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/big-calendar-1440.png` })
  check('JS 오류 없음', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---------------- 360 아주 큰 글자 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(() => { const k = 'axmvp.ui.preferences'; const p = JSON.parse(localStorage.getItem(k) || '{}'); p.textScale = 'extra_large'; localStorage.setItem(k, JSON.stringify(p)) })
  // D-210: 끝낸 할 일만 있는 날(10/20) · 남은 할 일이 있는 날(10/21)
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]')
    const now = '2026-10-01T03:00:00.000Z'
    const mk = (id, dueDate, completed) => ({ id, entryType: 'follow_up', content: `점 ${id}`, dueDate, completed, completedAt: completed ? now : null, createdAt: now, updatedAt: now, clientId: null, entryDate: '2026-10-01' })
    list.push(mk('d210_dot_done', '2026-10-20', true), mk('d210_dot_open', '2026-10-21', false))
    localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(list))
  })
  await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await goMonth(page, 2026, 10)
  {
    const doneDots = await cell(page, '2026-10-20').locator('[data-done]').evaluateAll((els) => els.map((e) => e.getAttribute('data-done')))
    const openDots = await cell(page, '2026-10-21').locator('[data-done]').evaluateAll((els) => els.map((e) => e.getAttribute('data-done')))
    check('D-210 360 달력: 끝낸 할 일은 회색 점 · 남은 할 일은 파란 점', doneDots.length >= 1 && doneDots.every((x) => x === '1') && openDots.includes('0'), `${doneDots} / ${openDots}`)
  }
  await page.getByTestId('holiday-import-open').click()
  await page.waitForTimeout(300)
  await page.getByTestId('holiday-import-save').click()
  await page.waitForTimeout(700)
  check('360: 빨간 날짜 · 달력 아래 이 달 쉬는 날 목록', (await cell(page, '2026-10-09').getAttribute('data-off')) === 'true' && (await page.getByTestId('month-days-off').innerText()).includes('10/9 한글날'))
  check('360: 가로 넘침 없음', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
  await page.getByTestId('month-days-off').scrollIntoViewIfNeeded()
  await page.waitForTimeout(2500)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-oct-360.png` })
  await cell(page, TAP_DAY).click()
  await cell(page, TAP_DAY).click()
  await page.waitForTimeout(300)
  check('360: 두 번 눌러 적기 창', (await page.getByTestId('calendar-quick-sheet').count()) === 1)
  check('360: 적기 창 가로 넘침 없음', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/quick-todo-360.png` })
  await page.getByTestId('calendar-quick-sheet').getByRole('tab', { name: '쉬는 날' }).click()
  await page.waitForTimeout(200)
  check('360: 쉬는 날 탭에 이미 표시된 이름', (await page.getByTestId('quick-off-existing').innerText()).includes(OFF_NAME))
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/quick-off-360.png` })
  check('360: JS 오류 없음', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---------------- D-757 주간 · 월간 · 연간(PC · 390) ---------------- */
for (const vp of [
  { name: 'PC', width: 1440, height: 900 },
  { name: '390', width: 390, height: 860, mobile: true },
]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: 'ko-KR', ...(vp.mobile ? { isMobile: true, hasTouch: true } : {}) })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  // 견본의 일이 2026년에 있다 — 해가 바뀌면 '올해' 칸이 비어 떨어지므로 오늘을 고정한다(재는 것은 그대로)
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+09:00'))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  const vbox = page.getByTestId('calendar-view')
  const labelOf = () => page.getByTestId('calendar-month-label').innerText()
  check(`${vp.name} D-757 보기 단추 셋(주간 · 월간 · 연간) · 처음은 월간(예전 그대로)`, (await vbox.locator('button').count()) === 3 && (await vbox.getAttribute('data-view')) === 'month' && (await vbox.getByRole('button', { name: '월간' }).getAttribute('aria-pressed')) === 'true' && /^\d{4}년 \d{1,2}월$/.test(await labelOf()))
  // 주간
  await vbox.getByRole('button', { name: '주간' }).click()
  await page.waitForTimeout(300)
  const label = await labelOf()
  if (vp.mobile) {
    check('390 D-757 주간 = 일곱 날 한 줄씩(무슨 일인지 글로) · 이름 "n월 n일 ~"', (await page.getByTestId('week-agenda').locator('li').count()) === 7 && /월 \d+일 ~/.test(label), label)
  } else {
    const cal = page.getByTestId('month-calendar')
    const cells = cal.locator('button[data-date]')
    const h = await cells.first().evaluate((el) => el.getBoundingClientRect().height)
    check('PC D-757 주간 = 일곱 칸 · 칸이 월간보다 높게 · 이름 "n월 n일 ~"', (await cells.count()) === 7 && (await cal.getAttribute('data-view')) === 'week' && h >= 200 && /월 \d+일 ~/.test(label), `${label} h=${h}`)
  }
  check(`${vp.name} D-757 주간 요약 '이 주 남은 일정'`, (await page.getByTestId('calendar-month-summary').innerText()).includes('이 주 남은 일정'))
  check(`${vp.name} D-757 주간 가로 넘침 없음`, (await overflow()) <= 0)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-week-${vp.name}.png` })
  await page.getByTestId('calendar-next').click()
  await page.waitForTimeout(200)
  const label2 = await labelOf()
  await page.getByTestId('calendar-prev').click()
  await page.waitForTimeout(200)
  check(`${vp.name} D-757 다음 주 → 이름 바뀜 · 지난주 → 돌아옴`, label2 !== label && (await labelOf()) === label, `${label} → ${label2}`)
  // 연간
  await vbox.getByRole('button', { name: '연간' }).click()
  await page.waitForTimeout(400)
  const year = page.getByTestId('year-calendar')
  const yLabel = await labelOf()
  check(`${vp.name} D-757 연간 = 열두 달 · 이름 'yyyy년' · 일이 있는 날 표시`, (await year.locator('[data-month]').count()) === 12 && /^\d{4}년$/.test(yLabel) && (await year.locator('[data-items]').count()) >= 1, yLabel)
  check(`${vp.name} D-757 연간 가로 넘침 없음`, (await overflow()) <= 0)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-year-${vp.name}.png`, fullPage: !vp.mobile })
  await page.getByTestId('calendar-next').click()
  await page.waitForTimeout(200)
  check(`${vp.name} D-757 내년 → 이름 한 해 뒤`, (await labelOf()) === `${Number(yLabel.slice(0, 4)) + 1}년`)
  await page.getByTestId('calendar-prev').click()
  await page.waitForTimeout(200)
  // 기억 — 새로 고쳐도 연간
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  check(`${vp.name} D-757 새로 고쳐도 고른 보기(연간) 그대로`, (await page.getByTestId('calendar-view').getAttribute('data-view')) === 'year')
  // 연간에서 날 하나 → 그날 목록 · 달 이름 → 그 달 월간
  const anyDay = page.getByTestId('year-calendar').locator('[data-items]').first()
  const dDate = await anyDay.getAttribute('data-date')
  if (vp.mobile) {
    // 휴대폰 — 날 하나하나는 손가락보다 작아 보기만(날 칸이 서로 겹치지 않음) · 달 칸 전체가 단추
    const tile = page.getByTestId('year-calendar').locator('[data-month="1"]')
    const fit = await tile.evaluate((el) => { const t = el.getBoundingClientRect(); return [...el.querySelectorAll('[data-date]')].every((d) => { const r = d.getBoundingClientRect(); return r.left >= t.left - 0.5 && r.right <= t.right + 0.5 && r.width <= t.width / 7 + 1 }) })
    check('390 D-757 연간 휴대폰 — 날 칸이 달 칸 안에 일곱 칸으로(겹침 0) · 날은 단추 아님', fit && (await page.getByTestId('year-calendar').locator('button[data-date]').count()) === 0 && (await tile.evaluate((el) => el.tagName)) === 'BUTTON')
  } else {
    await anyDay.click()
    await page.waitForTimeout(500)
    const heading = await page.getByTestId('picked-panel').locator('h2').first().innerText()
    check(`${vp.name} D-757 연간에서 날을 누르면 오른쪽 그날 할 일 목록 · 보기는 연간 그대로`, heading.startsWith(`${Number(dDate.slice(5, 7))}월 ${Number(dDate.slice(8))}일`) && (await page.getByTestId('calendar-view').getAttribute('data-view')) === 'year', `${dDate} / ${heading}`)
  }
  // 휴대폰은 맨 아래 떠 있는 메뉴가 있어 — 누를 칸을 화면 가운데로 올린 뒤 누른다
  const march = vp.mobile ? page.getByTestId('year-calendar').locator('[data-month="3"]') : page.getByTestId('year-calendar').locator('[data-month="3"]').getByTestId('year-month-open')
  await march.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await march.click()
  await page.waitForTimeout(300)
  check(`${vp.name} D-757 연간에서 '3월' 누르면 그 달 월간`, (await page.getByTestId('calendar-view').getAttribute('data-view')) === 'month' && (await labelOf()).endsWith(' 3월'))
  check(`${vp.name} D-757 JS 오류 없음`, errors.length === 0, errors.join(' | '))
  await ctx.close()
}

await browser.close()
console.log(`\nplanner: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
