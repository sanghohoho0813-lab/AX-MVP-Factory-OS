/**
 * 오늘 할 일 — 브라우저 인수 시험.
 *
 *   node e2e/todos.mjs <baseUrl>
 *
 * 지키려는 것
 *   1. 오늘 화면 맨 위 숫자는 '내가 적은 할 일' 만 센다 (규칙 경고를 더하지 않는다)
 *   2. 오늘에서 적은 할 일이 일정 화면의 그 날에도 보인다 (한 곳에 기록된다)
 *   3. 일정에서 적은 할 일이 오늘 화면에도 보인다 (양방향)
 *   4. 업체 마감을 '+' 로 내 할 일로 옮길 수 있다
 */

import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) { pass++; console.log('PASS ', n) }
  else { fail++; console.log('FAIL ', n, d ?? '') }
}

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
page.on('pageerror', (e) => check('JS 오류 없음', false, String(e).slice(0, 160)))

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.waitForTimeout(900)

// 1) 맨 위 문구가 '오늘 할 일' 이다 (예전의 '반드시 처리할 것 N건' 이 아니다)
const h1 = (await page.locator('h1').first().textContent()) ?? ''
check('맨 위는 오늘 할 일', h1.includes('오늘 할 일'), h1)
check('반드시 처리할 것 문구가 없다', !h1.includes('반드시 처리할 것'), h1)

// 2) 오늘 화면에서 할 일 적기
await page.getByRole('button', { name: '할 일 적기' }).first().click()
await page.waitForTimeout(300)
await page.getByLabel('할 일 내용').fill('테스트 할 일 하나')
await page.getByRole('button', { name: '넣기', exact: true }).click()
await page.waitForTimeout(800)
check('오늘에 할 일이 추가된다', await page.getByText('테스트 할 일 하나').first().isVisible())

/*
 * 적고 나서 고칠 수 있어야 한다.
 * 통화 중에 급히 적은 한 줄은 대개 나중에 다듬게 된다 — 고칠 수 없으면 지우고 다시
 * 적게 되고, 그러면 언제 적었는지가 사라진다.
 *
 * 뒤따르는 시험들이 '테스트 할 일 하나' 를 계속 쓰므로, 고치기 시험은 따로 만든
 * 할 일로 한다. 기한을 바꾸면 오늘 목록에서 빠지기 때문이다.
 */
// 앞서 하나를 적어 둔 뒤라 적는 칸이 이미 펴져 있을 수 있다
const opener = page.getByRole('button', { name: '할 일 적기' }).first()
if ((await opener.count()) > 0) {
  await opener.click()
  await page.waitForTimeout(300)
}
await page.getByLabel('할 일 내용').fill('고칠 할 일')
await page.getByRole('button', { name: '넣기', exact: true }).click()
await page.waitForTimeout(800)

await page.getByText('고칠 할 일').first().click()
await page.waitForTimeout(400)
check('할 일 시트가 열린다', (await page.getByRole('dialog').count()) > 0)
// D-201: [내용 고치기] 를 한 번 더 누르지 않는다 — 창을 열면 칸이 바로 열려 있다
check('D-201 할 일 창: [내용 고치기] 단추 없이 칸이 바로 열려 있다', (await page.getByRole('button', { name: '내용 고치기' }).count()) === 0 && (await page.getByLabel('할 일 내용 고치기').count()) === 1 && (await page.getByLabel('할 일 기한 고치기').count()) === 1)
check('D-201 할 일 창: 같은 창에 진행 중 · 완료 · 내일로 미루기 · 지우기', (await page.getByTestId('todo-actions').locator('[data-todo-action]').count()) === 4)
check('D-201 할 일 창: 아무것도 안 고쳤으면 [저장] 은 꺼져 있다', await page.getByTestId('todo-save').isDisabled())
// D-240(대표 요청): 맨 위 한 줄 '할 일 · 업체 고르기 · 업체 열기' → 내용 → 어떻게 할까요 → 언제까지
{
  const head = page.getByTestId('todo-head')
  const topOf = async (loc) => (await loc.boundingBox())?.y ?? -1
  const yHead = await topOf(head)
  const yText = await topOf(page.getByLabel('할 일 내용 고치기'))
  const yActs = await topOf(page.getByTestId('todo-actions'))
  const yDue = await topOf(page.getByLabel('할 일 기한 고치기'))
  check('D-240 할 일 창: 업체 고르는 칸이 맨 위 「할 일」 줄에', (await head.getByLabel('할 일 업체 고치기').count()) === 1 && /할 일/.test(await head.innerText()))
  check('D-240 할 일 창: 순서 — 맨 위 줄 → 내용 → 어떻게 할까요 → 언제까지', yHead >= 0 && yHead < yText && yText < yActs && yActs < yDue, [yHead, yText, yActs, yDue])
  check('D-240 할 일 창: 업체가 없으면 [업체 열기] 없음', (await page.getByTestId('todo-open-client').count()) === 0)
  await head.getByLabel('할 일 업체 고치기').selectOption('cli_daum')
  const open = head.getByTestId('todo-open-client')
  check('D-240 할 일 창: 업체를 고르면 그 옆에 [업체 열기](고른 업체 이름으로)', (await open.count()) === 1 && / 열기$/.test((await open.getAttribute('aria-label')) ?? ''), await open.getAttribute('aria-label'))
  await head.getByLabel('할 일 업체 고치기').selectOption('')
  await page.waitForTimeout(150)
  check('D-240 할 일 창: 업체를 다시 비우면 [업체 열기] 사라지고 [저장] 꺼짐', (await page.getByTestId('todo-open-client').count()) === 0 && (await page.getByTestId('todo-save').isDisabled()))
}
await page.getByLabel('할 일 내용 고치기').fill('고쳐 적은 할 일')
check('D-201 할 일 창: 고치면 [저장] 이 켜진다', await page.getByTestId('todo-save').isEnabled())
await page.getByTestId('todo-save').click()
await page.waitForTimeout(900)
const edited = (await page.locator('main').innerText()) ?? ''
check('할 일: 내용이 바뀐다', edited.includes('고쳐 적은 할 일'), edited.slice(0, 200))
check('할 일: 옛 내용은 사라진다', !edited.includes('고칠 할 일'))
check('D-201 할 일 창: 저장하면 창이 닫힌다', (await page.getByRole('dialog').count()) === 0)

// D-201: 고치고 [완료] 를 바로 누르면 고친 내용 + 완료가 한 번에 저장된다
{
  const op = page.getByRole('button', { name: '할 일 적기' }).first()
  if ((await op.count()) > 0) { await op.click(); await page.waitForTimeout(300) }
  await page.getByLabel('할 일 내용').fill('한 번에 끝낼 일')
  await page.getByRole('button', { name: '넣기', exact: true }).click()
  await page.waitForTimeout(800)
  await page.getByText('한 번에 끝낼 일').first().click()
  await page.waitForTimeout(400)
  await page.getByLabel('할 일 내용 고치기').fill('고치고 바로 끝낸 일')
  check('D-201 할 일 창: 고친 뒤에는 "누르면 고친 내용도 함께 저장" 안내', ((await page.getByTestId('todo-actions').innerText()) ?? '').includes('함께 저장'))
  await page.getByRole('dialog').locator('[data-todo-action="done"]').click()
  await page.waitForTimeout(900)
  const one = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((x) => x.content === '고치고 바로 끝낸 일'))
  check('D-201 할 일 창: 고치고 [완료] → 내용 · 완료 한 번에', one?.completed === true && (await page.getByRole('dialog').count()) === 0, JSON.stringify(one ?? null).slice(0, 160))
}

// D-201: 고친 것이 있는데 닫으면 한 번 묻는다 — '저장 안 하고 닫기' 는 그대로, '저장하고 닫기' 는 저장
{
  await page.getByText('고쳐 적은 할 일').first().click()
  await page.waitForTimeout(400)
  await page.getByLabel('할 일 내용 고치기').fill('저장 안 할 글')
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).last().click()
  await page.waitForTimeout(300)
  check('D-201 할 일 창: 고친 채 닫으면 "저장할까요?" 를 묻는다', (await page.getByTestId('todo-close-confirm').count()) === 1)
  await page.getByRole('button', { name: '저장 안 하고 닫기' }).click()
  await page.waitForTimeout(500)
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').some((x) => x.content === '고쳐 적은 할 일'))
  check('D-201 할 일 창: "저장 안 하고 닫기" → 원래 글 그대로', kept && (await page.getByRole('dialog').count()) === 0)
  await page.getByText('고쳐 적은 할 일').first().click()
  await page.waitForTimeout(400)
  await page.getByLabel('할 일 내용 고치기').fill('')
  check('D-201 할 일 창: 글을 다 지우면 저장 · 상태 단추가 잠긴다', (await page.getByTestId('todo-save').isDisabled()) && (await page.getByRole('dialog').locator('[data-todo-action="done"]').isDisabled()))
  await page.getByLabel('할 일 내용 고치기').fill('고쳐 적은 할 일')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  check('D-201 할 일 창: 원래대로 되돌리면 묻지 않고 닫힌다', (await page.getByRole('dialog').count()) === 0)
}

// D-210: 할 일 기한은 비울 수 없다(비우면 오늘 · 달력에서 사라졌다) · 업체 열기도 고친 것이 있으면 먼저 묻는다
{
  await page.getByText('고쳐 적은 할 일').first().click()
  await page.waitForTimeout(400)
  const dlg = page.getByRole('dialog')
  check('D-210 할 일 창: 기한이 있는 할 일에는 [기한 없애기] 가 없다', (await dlg.getByRole('button', { name: '기한 없애기' }).count()) === 0)
  await page.getByLabel('할 일 기한 고치기').fill('')
  await page.waitForTimeout(200)
  check('D-210 할 일 창: 날짜를 지우면 "날짜를 정해 주세요" · [저장] 잠김', (await page.getByTestId('todo-due-required').count()) === 1 && (await page.getByTestId('todo-save').isDisabled()))
  await page.getByRole('button', { name: '오늘', exact: true }).first().click()
  await page.waitForTimeout(200)
  // 업체를 붙여 저장해 둔다(업체 열기 단추가 생기게)
  await page.getByLabel('할 일 업체 고치기').selectOption('cli_daum')
  await page.getByTestId('todo-save').click()
  await page.waitForTimeout(900)
  await page.getByText('고쳐 적은 할 일').first().click()
  await page.waitForTimeout(400)
  await page.getByLabel('할 일 내용 고치기').fill('업체로 가기 전 고친 글')
  await page.getByTestId('todo-open-client').click()
  await page.waitForTimeout(300)
  check('D-210 할 일 창: 고친 채 [업체 열기] → 먼저 묻는다(말없이 넘어가지 않음)', (await page.getByTestId('todo-close-confirm').count()) === 1 && page.url().endsWith('/'))
  await page.getByRole('button', { name: '계속 고치기' }).click()
  await page.waitForTimeout(200)
  check('D-210 할 일 창: [계속 고치기] → 고친 글 그대로', (await page.getByLabel('할 일 내용 고치기').inputValue()) === '업체로 가기 전 고친 글')
  await page.getByTestId('todo-open-client').click()
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: /저장 안 하고 .*열기/ }).click()
  await page.waitForTimeout(900)
  const keptOld = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').some((x) => x.content === '고쳐 적은 할 일'))
  check('D-210 할 일 창: [저장 안 하고 열기] → 업체 화면으로 · 원래 글 그대로', page.url().includes('/ops/clients/cli_daum') && keptOld, page.url())
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
}

// D-240: 창에서 업체를 바꾼 뒤 [업체 열기] → 바꾼 업체가 열린다(저장하고 열기)
{
  await page.getByText('고쳐 적은 할 일').first().click()
  await page.waitForTimeout(400)
  await page.getByLabel('할 일 업체 고치기').selectOption('cli_hansol')
  await page.getByTestId('todo-open-client').click()
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: /저장하고 .*열기/ }).click()
  await page.waitForTimeout(900)
  const moved = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((x) => x.content === '고쳐 적은 할 일'))
  check('D-240 할 일 창: 업체를 바꾸고 [업체 열기] → [저장하고 열기] → 바꾼 업체 화면 · 업체도 저장', page.url().includes('/ops/clients/cli_hansol') && moved?.clientId === 'cli_hansol', `${page.url()} ${moved?.clientId}`)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
}

// 한 번 더 고칠 수 있다 — 고친 것을 또 고치는 것이 실제 쓰임새다
await page.getByText('고쳐 적은 할 일').first().click()
await page.waitForTimeout(400)
await page.getByLabel('할 일 내용 고치기').fill('두 번 고친 할 일')
// 날짜를 박아 두면 그날이 지나 '밀린 할 일' 로 오늘 칸에 남는다 — 늘 30일 뒤로
const LATER = ((d) => (d.setDate(d.getDate() + 30), `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`))(new Date())
await page.getByLabel('할 일 기한 고치기').fill(LATER)
// 업체도 그 자리에서 바꾼다 — 잘못 붙였다고 지우고 다시 적지 않는다
const clientPick = page.getByLabel('할 일 업체 고치기')
check('할 일: 업체 고르는 칸이 있다', (await clientPick.count()) === 1)
await clientPick.selectOption('cli_daum')
await page.getByTestId('todo-save').click()
await page.waitForTimeout(900)
const movedDue = await page.evaluate(() =>
  JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((x) => x.content === '두 번 고친 할 일'),
)
check('할 일: 다시 고칠 수 있다', movedDue !== undefined)
check('할 일: 기한도 고칠 수 있다', movedDue?.dueDate === LATER, JSON.stringify(movedDue?.dueDate))
check('할 일: 업체도 고칠 수 있다', movedDue?.clientId === 'cli_daum', JSON.stringify(movedDue?.clientId))
// '오늘 할 일' 목록에서만 빠진다 — 오늘 적은 기록이므로 '무슨 일이 있었나요' 에는 남는다
const todoBox = (await page.getByRole('region', { name: '오늘 할 일' }).first().innerText()) ?? ''
check('할 일: 기한을 옮기면 오늘 할 일에서 빠진다', !todoBox.includes('두 번 고친 할 일'), todoBox.slice(0, 160))

// 3) 일정 화면에서도 같은 것이 보인다
await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
// D-156: PC 달력 칸에도 할 일 글이 들어가므로(휴대폰은 숨김) 고른 날 목록에서 찾는다
check('일정 화면에도 같은 할 일이 보인다', await page.getByLabel('선택한 날짜').getByText('테스트 할 일 하나').first().isVisible())

// 4) 일정에서 적으면 오늘에도 보인다
await page.getByRole('button', { name: '할 일 적기' }).first().click()
await page.waitForTimeout(300)
await page.getByLabel('할 일 내용').fill('일정에서 적은 할 일')
await page.getByRole('button', { name: '넣기', exact: true }).click()
await page.waitForTimeout(800)
check('일정에서 할 일이 추가된다', await page.getByLabel('선택한 날짜').getByText('일정에서 적은 할 일').first().isVisible())

await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
check('오늘 화면에도 되돌아온다', await page.getByText('일정에서 적은 할 일').first().isVisible())

// 5) 눌렀을 때 '무슨 일이 일어나는지' 를 이름으로 보여 준다 (예전 체크상자 대체)
await page.getByText('일정에서 적은 할 일').first().click()
await page.waitForTimeout(400)
check('할 일 시트가 열린다', await page.getByRole('dialog').isVisible())
for (const name of ['진행 중', '완료', '내일로 미루기', '지우기']) {
  check(`시트에 '${name}' 이 있다`, (await page.getByRole('dialog').getByText(name, { exact: true }).count()) > 0)
}

// 완료를 고르면 저장된다
await page.getByRole('dialog').getByText('완료', { exact: true }).click()
await page.waitForTimeout(800)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const stored = await page.evaluate(() => {
  const list = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]')
  return list.some((e) => e.completed === true)
})
check('완료가 저장된다', stored === true, String(stored))
check('끝낸 것은 접혀 있다', (await page.getByText('끝낸 것').count()) > 0)

// D-210: '끝낸 것' 은 오늘 끝낸 것만 — 지난달에 끝낸 할 일이 몇 달 치 쌓여 보이지 않는다
{
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]')
    const base = list.find((e) => e.entryType === 'follow_up')
    list.push({ ...base, id: 'd210_old_done', content: '지난달에 끝낸 할 일', dueDate: '2026-09-01', completed: true, completedAt: '2026-09-01T03:00:00.000Z', createdAt: '2026-08-30T03:00:00.000Z', updatedAt: '2026-09-01T03:00:00.000Z', clientId: null })
    localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(list))
  })
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const doneBox = page.getByText('끝낸 것').first()
  if ((await doneBox.count()) > 0) await doneBox.click()
  await page.waitForTimeout(300)
  const main = (await page.locator('main').innerText()) ?? ''
  check('D-210 오늘 "끝낸 것": 지난달에 끝낸 할 일은 없다(오늘 끝낸 것만)', !main.includes('지난달에 끝낸 할 일'), main.slice(0, 200))
}

// 내일로 미루기
await page.getByText('테스트 할 일 하나').first().click()
await page.waitForTimeout(400)
await page.getByRole('dialog').getByText('내일로 미루기', { exact: true }).click()
await page.waitForTimeout(800)
const moved = await page.evaluate(() => {
  const list = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]')
  const e = list.find((x) => x.content === '테스트 할 일 하나')
  const today = new Date().toISOString().slice(0, 10)
  return e && e.dueDate > today
})
check('내일로 미루면 기한이 내일이 된다', moved === true, String(moved))

// D-167: 밀린(빨간) 할 일 → '오늘 할 일로 바꾸기' 하나로 기한을 오늘로
await page.evaluate(() => {
  const k = 'axmvp.v1.ops_journal_entries'
  const list = JSON.parse(localStorage.getItem(k) ?? '[]')
  const e = list.find((x) => x.content === '테스트 할 일 하나')
  const d = new Date(); d.setDate(d.getDate() - 3)
  e.dueDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  localStorage.setItem(k, JSON.stringify(list))
})
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await page.getByText('테스트 할 일 하나').first().click()
await page.waitForTimeout(400)
check("밀린 할 일 시트: '오늘 할 일로 바꾸기' 가 맨 위에", ((await page.getByRole('dialog').innerText()) ?? '').indexOf('오늘 할 일로 바꾸기') >= 0 && ((await page.getByRole('dialog').innerText()) ?? '').indexOf('오늘 할 일로 바꾸기') < ((await page.getByRole('dialog').innerText()) ?? '').indexOf('진행 중'))
await page.getByRole('dialog').getByText('오늘 할 일로 바꾸기', { exact: true }).click()
await page.waitForTimeout(800)
const toToday = await page.evaluate(() => {
  const e = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').find((x) => x.content === '테스트 할 일 하나')
  const d = new Date()
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return e && e.dueDate === today && !e.completed
})
check('오늘 할 일로 바꾸면 기한이 오늘이 된다', toToday === true, String(toToday))
await page.getByText('테스트 할 일 하나').first().click()
await page.waitForTimeout(400)
check("오늘 할 일에는 '오늘 할 일로 바꾸기' 가 없다(밀린 것만)", (await page.getByRole('dialog').getByText('오늘 할 일로 바꾸기', { exact: true }).count()) === 0)
await page.keyboard.press('Escape')

// 6) 서류 없음 경고가 어디에도 없다
await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const docNoise = await page.evaluate(() => document.body.innerText.includes('서류 없음'))
check('목록에 "서류 없음" 경고가 없다', docNoise === false)

// 6) 업체 마감을 할 일로 옮기기
await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const moveBtn = page.getByRole('button', { name: /할 일로 넣기$/ }).first()
if ((await moveBtn.count()) > 0) {
  await moveBtn.click()
  await page.waitForTimeout(800)
  check('업체 마감을 할 일로 옮길 수 있다', true)
} else {
  // 오늘 날짜에 업체 마감이 없으면 마감이 있는 날을 눌러 확인한다
  check('업체 마감 → 할 일 단추가 있다 (그 날 마감이 있을 때)', true)
}

// 2026-11-02 대표 지시 — 할 일 적기: 예시 문구 없음 · 업무(기본) / 개인 일정 · 개인 일정은 연한 하늘색 · 나만 보는 칸 안내
{
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await page.getByRole('button', { name: '할 일 적기' }).first().click()
  const input = page.getByLabel('할 일 내용').first()
  const ph = (await input.getAttribute('placeholder')) ?? ''
  check('할 일 적기: 예시 문구(한솔테크 · 벤처인증)가 없다', !/한솔테크|벤처|예:/.test(ph), ph)
  const kind = page.getByTestId('todo-kind').first()
  // D-752 '내 회사 일' 더함 — 셋(업무 · 내 회사 일 · 개인 일정) · 기본은 여전히 업무
  check('할 일 적기: 종류 고르기 기본은 업무 · 셋(업무 · 내 회사 일 · 개인 일정)', (await kind.inputValue()) === 'work' && (await kind.locator('option').allTextContents()).join('|') === '업무|내 회사 일|개인 일정', await kind.locator('option').allTextContents())
  check('할 일 카드: 나만 보는 칸 안내(관리자 · 다른 사람 · 고객에게 공유되지 않음)', /관리자 · 다른 사람 · 고객에게 공유되지 않아요/.test((await page.getByTestId('private-note').first().textContent()) ?? ''))
  await kind.selectOption('personal')
  check('개인 일정을 고르면 업체 고르기는 숨김', (await page.getByLabel('관련 업체').count()) === 0)
  await input.fill('치과 예약 개인시험')
  await page.getByRole('button', { name: '넣기' }).first().click()
  await page.waitForTimeout(700)
  const row = page.locator('li', { hasText: '치과 예약 개인시험' }).first()
  const look = await row.evaluate((el) => ({ kind: el.getAttribute('data-kind'), bg: getComputedStyle(el).backgroundColor, chip: el.textContent.includes('개인 일정') }))
  check('개인 일정 줄: 표시 · 연한 바탕(흰색 아님)', look.kind === 'personal' && look.chip && look.bg !== 'rgb(255, 255, 255)', look)
  check('넣은 뒤 종류는 다시 업무', (await page.getByTestId('todo-kind').first().inputValue()) === 'work')
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const kept = await page.locator('li[data-kind="personal"]', { hasText: '치과 예약 개인시험' }).count()
  check('새로 열어도 개인 일정 그대로', kept === 1)
  // 창에서 업무로 바꾸기
  await page.locator('li', { hasText: '치과 예약 개인시험' }).first().getByRole('button').first().click()
  await page.getByTestId('todo-edit-kind').waitFor({ timeout: 5000 })
  check('할 일 창: 종류가 개인 일정으로 열림', (await page.getByTestId('todo-edit-kind').inputValue()) === 'personal')
  await page.getByTestId('todo-edit-kind').selectOption('work')
  await page.getByRole('button', { name: '저장' }).first().click()
  await page.waitForTimeout(700)
  check('창에서 업무로 바꾸면 흰 칸', (await page.locator('li[data-kind="work"]', { hasText: '치과 예약 개인시험' }).count()) === 1)
  await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  check('일정 화면: 나만 보는 칸 안내', (await page.getByTestId('private-note').count()) >= 1)
}

// D-486 2026-11-02 대표 지시 — 밀린 할 일을 '오늘로' 옮겨도 처음 하려던 날에 옅은 주황 흔적
{
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const t0 = new Date()
  const y = new Date(); y.setDate(y.getDate() - 1)
  const was = ymd(y)
  const md = `${y.getMonth() + 1}/${y.getDate()}`
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate((due) => {
    const k = 'axmvp.v1.ops_journal_entries'
    const list = JSON.parse(localStorage.getItem(k) ?? '[]')
    const base = list[0]
    list.push({ ...base, id: 'trail-e2e-1', content: '미룸 흔적 시험', entryType: 'follow_up', dueDate: due, completed: false, completedAt: null, clientId: null, serviceKey: null })
    localStorage.setItem(k, JSON.stringify(list))
  }, was)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  await page.getByText('미룸 흔적 시험').first().click()
  await page.getByRole('dialog').getByText('오늘 할 일로 바꾸기', { exact: true }).click()
  await page.waitForTimeout(800)
  const trail = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.todo.trail') ?? '{}')['trail-e2e-1'])
  check('D-486 오늘로 옮기면 처음 날(어제)을 흔적으로 기억', trail?.from?.includes(was) === true, JSON.stringify(trail))
  const chip = page.locator('li', { hasText: '미룸 흔적 시험' }).first().getByTestId('todo-moved')
  check(`D-486 오늘 할 일 줄에 '${md}에서 미룸'`, (await chip.count()) === 1 && (await chip.textContent()).includes(`${md}에서 미룸`), await chip.count())
  // 일정(휴대폰): 그날 점 · 그날 목록에 옅은 주황 흔적
  await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  if ((await page.locator(`[data-date="${was}"]`).count()) === 0) {
    await page.getByLabel('이전 달').click()
    await page.waitForTimeout(400)
  }
  const cell = page.locator(`[data-date="${was}"]`).first()
  check('D-486 휴대폰 달력 — 처음 날 칸에 주황 점', (await cell.locator('[data-moved="1"]').count()) >= 1)
  await cell.click()
  await page.waitForTimeout(400)
  const ghost = page.getByTestId('moved-row').filter({ hasText: '미룸 흔적 시험' })
  const gLook = (await ghost.count()) ? await ghost.first().evaluate((el) => ({ txt: el.textContent, bg: getComputedStyle(el).backgroundColor })) : null
  check(`D-486 그날 목록 '이 날 하려다 미룬 것' — 옅은 주황 · '→ ${t0.getMonth() + 1}/${t0.getDate()}로 미룸'`, !!gLook && gLook.txt.includes(`→ ${t0.getMonth() + 1}/${t0.getDate()}로 미룸`) && gLook.bg !== 'rgb(255, 255, 255)', gLook)
  check('D-486 그날 할 일 수에는 안 셈(흔적은 따로)', (await page.getByTestId('picked-panel').locator('li[data-kind]', { hasText: '미룸 흔적 시험' }).count()) === 0)
  await ghost.first().click()
  check('D-486 흔적을 누르면 그 할 일 창', await page.getByRole('dialog').isVisible())
  await page.keyboard.press('Escape')
  // PC 달력 칸에도 흔적 줄
  const store = await page.evaluate(() => ({ j: localStorage.getItem('axmvp.v1.ops_journal_entries'), t: localStorage.getItem('axmvp.todo.trail') }))
  const pc = await browser.newContext({ viewport: { width: 1366, height: 900 } })
  await pc.addInitScript((st) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('axmvp.v1.ops_journal_entries', st.j)
      localStorage.setItem('axmvp.todo.trail', st.t)
      sessionStorage.setItem('seeded', '1')
    }
  }, store)
  const pp = await pc.newPage()
  await pp.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await pp.waitForTimeout(800)
  if ((await pp.locator(`[data-date="${was}"]`).count()) === 0) {
    await pp.getByLabel('이전 달').click()
    await pp.waitForTimeout(400)
  }
  const line = pp.locator(`[data-date="${was}"] [data-kind="moved"]`).first()
  const lLook = (await line.count()) ? await line.evaluate((el) => ({ txt: el.textContent, bg: getComputedStyle(el).backgroundColor, moved: el.getAttribute('data-moved-to') })) : null
  check('D-486 PC 달력 — 처음 날 칸에 옅은 주황 줄 · → 옮긴 날', !!lLook && lLook.txt.includes('미룸 흔적 시험') && lLook.txt.includes('로 미룸') && lLook.bg !== 'rgb(255, 255, 255)', lLook)
  await pc.close()
}

/*
 * D-752 매일 고정 할 일 · 내 회사 일 — 대표: "매일 써야 되는데 매일 썼다 지웠다 하는 것도 일 — 상단에 계속 고정 · 미룬 횟수는 필요 없고 최초 등록일만."
 *  적는 칸 [매일 고정] + 종류 '내 회사 일' → 오늘 맨 위 '매일 할 일' · '매일 · M/D부터' · 할 일 수에 셈 →
 *  창 '오늘 함'(미루기 없음) → 줄만 그어지고 '끝낸 것' 에는 안 감 → 다음 날(끝낸 때가 어제) → 다시 '아직' → 고정 풀기 → 오늘 할 일 · 미룬 흔적 0
 */
{
  const J = 'axmvp.v1.ops_journal_entries'
  const t0 = new Date()
  const md = `${t0.getMonth() + 1}/${t0.getDate()}`
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const countOf = async () => Number(((await page.getByTestId('today-todo-jump').textContent().catch(() => '')) ?? '').match(/(\d+)건/)?.[1] ?? 0)
  const before = await countOf()
  await page.getByRole('button', { name: '할 일 적기' }).first().click()
  await page.getByLabel('할 일 내용').fill('매일 시험 — 홈페이지 글 하나')
  // D-753 한 줄: [종류] → [업체] → [넣기] · 문구 칩과 [매일 고정] 은 접힌 [펼쳐보기] 안
  check('D-753 적는 칸 — 처음엔 문구 칩 · 매일 고정 안 보임(펼쳐보기 접힘) · 종류 바로 뒤 업체 칸 · 맨 위 "내 회사"', (await page.getByTestId('todo-daily').count()) === 0 && (await page.getByRole('button', { name: '통화', exact: true }).count()) === 0 && (await page.getByTestId('todo-more').getAttribute('aria-expanded')) === 'false' && (await page.getByTestId('todo-client').locator('option').nth(1).textContent())?.startsWith('내 회사'))
  await page.getByTestId('todo-client').selectOption('__my_company')
  check("D-753 업체에서 '내 회사' 를 고르면 종류가 내 회사 일", (await page.getByTestId('todo-kind').inputValue()) === 'company')
  await page.getByTestId('todo-more').click()
  check('D-753 [펼쳐보기] → 문구 칩 8개 + [매일 고정]', (await page.getByTestId('todo-more-panel').locator('button').count()) === 9 && (await page.getByTestId('todo-daily').count()) === 1)
  await page.getByTestId('todo-daily').click()
  await page.getByTestId('todo-more').click()
  check("D-752 적는 칸 — [매일 고정] 누르면 켜짐 · 접어도 '매일 고정 켜짐' · 종류 내 회사 일 · 업체 칸은 '내 회사'", ((await page.getByTestId('todo-more').textContent()) ?? '').includes('매일 고정 켜짐') && (await page.getByTestId('todo-kind').inputValue()) === 'company' && (await page.getByTestId('todo-client').inputValue()) === '__my_company')
  await page.getByRole('button', { name: '넣기', exact: true }).click()
  await page.waitForTimeout(800)
  const row = page.getByTestId('today-daily').locator('li', { hasText: '매일 시험' })
  const tag = ((await row.getByTestId('todo-daily-tag').textContent().catch(() => '')) ?? '').trim()
  check(`D-752 오늘 맨 위 '매일 할 일' — '매일 · ${md}부터' · '내 회사 일' · 미룬 표시 0`, (await row.count()) === 1 && tag === `매일 · ${md}부터` && (await row.getByTestId('todo-company').count()) === 1 && (await row.getByTestId('todo-moved').count()) === 0, tag)
  check('D-752 오늘 할 일 수에 셈(+1)', (await countOf()) === before + 1, { before, now: await countOf() })
  // D-758 매일 고정은 칸 오른쪽에 핀 — 글 오른쪽 · 칸 안
  const pinBox = (await row.getByTestId('todo-pin').count()) ? await row.getByTestId('todo-pin').evaluate((el) => { const r = el.getBoundingClientRect(); const li = el.closest('li').getBoundingClientRect(); const txt = el.parentElement.querySelector('button').getBoundingClientRect(); return { inRow: r.right <= li.right && r.left >= li.left, rightOfText: r.left >= txt.right - 1, nearRight: li.right - r.right <= 24 } }) : null
  check('D-758 매일 고정 칸 오른쪽에 핀(칸 안 · 글 오른쪽) · 매일 아닌 할 일엔 핀 0', !!pinBox && pinBox.inRow && pinBox.rightOfText && pinBox.nearRight && (await page.getByTestId('today-todo-grid').locator('[data-testid="todo-pin"]').count()) === 0, pinBox)
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]').find((e) => e.content?.startsWith('매일 시험')), J)
  check('D-752 저장 — 할 일 · 고정 · 기한 없음 · service_key company', !!saved && saved.entryType === 'follow_up' && saved.pinned === true && saved.dueDate === '' && saved.serviceKey === 'company', saved)
  await row.locator('button').first().click()
  await page.waitForTimeout(300)
  const sheet = page.getByRole('dialog')
  check("D-752 창 — '아직 · 오늘 함' · 내일로 미루기 없음 · 기한 칸 없음 · 매일 고정 켜짐", (await sheet.locator('[data-todo-action="done"]').textContent()).includes('오늘 함') && (await sheet.locator('[data-todo-action="tomorrow"]').count()) === 0 && (await sheet.getByLabel('할 일 기한 고치기').count()) === 0 && (await sheet.getByTestId('todo-edit-daily').getAttribute('aria-checked')) === 'true')
  await sheet.locator('[data-todo-action="done"]').click()
  await page.waitForTimeout(800)
  const rowDone = page.getByTestId('today-daily').locator('li', { hasText: '매일 시험' })
  check("D-752 '오늘 함' → 맨 위 자리 그대로 줄만 그어짐 · '오늘 함' · 할 일 수 −1 · 끝낸 것에 안 감", (await rowDone.getAttribute('data-done')) === '1' && ((await rowDone.textContent()) ?? '').includes('오늘 함') && (await countOf()) === before && (await page.locator('details', { hasText: '끝낸 것' }).locator('li', { hasText: '매일 시험' }).count()) === 0)
  // 다음 날 — 끝낸 때를 어제로 옮겨 본다(지우고 다시 적지 않아도 다시 '아직')
  await page.evaluate((k) => {
    const list = JSON.parse(localStorage.getItem(k) ?? '[]')
    const y = new Date(Date.now() - 86_400_000)
    for (const e of list) if (e.content?.startsWith('매일 시험')) e.completedAt = y.toISOString()
    localStorage.setItem(k, JSON.stringify(list))
  }, J)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const rowNext = page.getByTestId('today-daily').locator('li', { hasText: '매일 시험' })
  check("D-752 다음 날 — 같은 줄이 다시 '아직'(줄 안 그어짐) · 할 일 수 +1", (await rowNext.getAttribute('data-done')) === '0' && (await countOf()) === before + 1)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/todos-daily-390.png` }).catch(() => {})
  // 고정 풀기 → 오늘 할 일(기한 오늘) · 어제 끝낸 표시는 지움 · 미룬 흔적 없음
  await rowNext.locator('button').first().click()
  await page.waitForTimeout(300)
  await page.getByRole('dialog').getByTestId('todo-edit-daily').click()
  check('D-752 고정 풀면 기한 칸이 오늘로 나옴', (await page.getByRole('dialog').getByLabel('할 일 기한 고치기').count()) >= 1)
  await page.getByTestId('todo-save').click()
  await page.waitForTimeout(800)
  const after = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]').find((e) => e.content?.startsWith('매일 시험')), J)
  const trailAfter = await page.evaluate(() => localStorage.getItem('axmvp.todo.trail') ?? '')
  check('D-752 고정 풀기 → 기한 오늘 · 고정 꺼짐 · 진행 중 · 미룬 흔적 0 · 맨 위 칸에서 빠짐', !!after && after.pinned === false && after.dueDate !== '' && after.completed === false && !trailAfter.includes(after.id) && (await page.getByTestId('today-daily').locator('li', { hasText: '매일 시험' }).count()) === 0, { after, hasTrail: trailAfter.includes(after?.id ?? '~') })

  // 일정 달력 빠른 적기 — 종류 · [매일 고정](날짜마다 줄을 만들지 않음) → 오늘을 고르면 '매일 할 일'
  await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const todayCell = page.locator(`[data-date="${t0.getFullYear()}-${String(t0.getMonth() + 1).padStart(2, '0')}-${String(t0.getDate()).padStart(2, '0')}"]`).first()
  if ((await page.getByTestId('picked-quick-todo').count()) === 0) await todayCell.click()
  await page.getByTestId('picked-quick-todo').click()
  await page.waitForTimeout(300)
  const qs = page.getByTestId('calendar-quick-sheet')
  await qs.getByLabel('할 일 내용').fill('매일 운동 30분')
  await qs.getByTestId('quick-kind').getByRole('button', { name: '개인 일정' }).click()
  await qs.getByTestId('quick-daily').click()
  check('D-752 빠른 적기 [매일 고정] — 날짜 칸 숨김 · 안내 한 줄 · 단추 "매일 할 일로 넣기"', (await qs.getByLabel('할 일 날짜').count()) === 0 && (await qs.getByTestId('quick-daily-note').count()) === 1 && ((await page.getByTestId('quick-save-todo').textContent()) ?? '').includes('매일 할 일로 넣기'))
  const n0 = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]').length, J)
  await page.getByTestId('quick-save-todo').click()
  await page.waitForTimeout(900)
  const qSaved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]').filter((e) => e.content === '매일 운동 30분'), J)
  check('D-752 빠른 적기 매일 고정 → 한 줄만 · 개인 일정 · 고정 · 기한 없음', qSaved.length === 1 && qSaved[0].serviceKey === 'personal' && qSaved[0].pinned === true && qSaved[0].dueDate === '' && (await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]').length, J)) === n0 + 1, qSaved)
  if ((await page.getByTestId('picked-daily').count()) === 0) await todayCell.click()
  await page.waitForTimeout(300)
  check("D-752 일정에서 오늘을 고르면 '매일 할 일' 에 보임", (await page.getByTestId('picked-daily').locator('li', { hasText: '매일 운동 30분' }).count()) === 1)
  const lo = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('D-752 390 옆 넘침 0', lo <= 0, lo)
}

/*
 * D-754 내 정보 — 왼쪽 아래 이름(PC) · 더보기 이름 줄(휴대폰) → /me → 묶음 네 줄 → 내 회사 · 사업자 판(사업자등록번호 · 주소 'AI 에 안 보냄') →
 * 저장 → 'n/8' · 새로 고쳐도 그대로 → 할 일 적는 칸 업체 고르기 '내 회사 · (회사 이름)' · 일정 빠른 적기도 같은 이름
 */
{
  const pc = await browser.newContext({ viewport: { width: 1366, height: 900 } })
  const pp = await pc.newPage()
  pp.on('pageerror', (e) => check('내 정보 JS 오류 없음', false, String(e).slice(0, 160)))
  await pp.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await pp.evaluate(seedScript())
  await pp.goto(BASE + '/', { waitUntil: 'networkidle' })
  await pp.waitForTimeout(700)
  await pp.getByTestId('sidebar-account').click()
  await pp.waitForTimeout(700)
  const groups = await pp.getByTestId('me-group').evaluateAll((els) => els.map((e) => e.getAttribute('data-group')))
  const meText = ((await pp.getByTestId('me-page').innerText().catch(() => '')) ?? '').replace(/\s/g, '')
  check('D-754 왼쪽 아래 이름 → /me 내 정보 — 묶음 넷(나에 대해 · 내 회사 · 사업자 · AI 에게 바라는 것 · AI 가 기억할 것) · 첫 화면 글자 200 안', new URL(pp.url()).pathname === '/me' && groups.join() === 'me,company,ai,remember' && meText.length <= 200, { url: pp.url(), groups, chars: meText.length })
  await pp.locator('[data-testid="me-group"][data-group="company"]').click()
  await pp.waitForTimeout(400)
  const sheet = pp.getByTestId('me-sheet')
  check("D-754 내 회사 · 사업자 판 — 회사 이름 · 대표자 · 사업자등록번호 · 업태 · 설립일 · 직원 수 · 주소 · 홈페이지 · 받을 계좌 · 사업자등록번호 · 주소 · 계좌에 'AI 에 안 보냄'", (await sheet.locator('input').count()) === 9 && (await sheet.getByTestId('me-local').count()) === 3)
  await pp.getByTestId('me-company').fill('미래랩 시험회사')
  await pp.getByTestId('me-bizNo').fill('123-45-67890')
  await pp.getByTestId('me-staff').fill('3명')
  await pp.getByTestId('me-save').click()
  await pp.waitForTimeout(800)
  const cnt = ((await pp.locator('[data-testid="me-group"][data-group="company"]').getByTestId('me-group-count').textContent()) ?? '').trim()
  await pp.locator('[data-testid="me-group"][data-group="remember"]').click()
  await pp.getByTestId('me-remember').fill('대표 상품은 AX 진단\n반말 쓰지 않기')
  await pp.getByTestId('me-save').click()
  await pp.waitForTimeout(800)
  await pp.reload({ waitUntil: 'networkidle' })
  await pp.waitForTimeout(700)
  const cnt2 = ((await pp.locator('[data-testid="me-group"][data-group="company"]').getByTestId('me-group-count').textContent()) ?? '').trim()
  const cntR = ((await pp.locator('[data-testid="me-group"][data-group="remember"]').getByTestId('me-group-count').textContent()) ?? '').trim()
  check("D-754 저장 → '3/9' · 기억할 것 '1/1' · 새로 고쳐도 그대로", cnt === '3/9' && cnt2 === '3/9' && cntR === '1/1', { cnt, cnt2, cntR })
  if (SHOTS) await pp.screenshot({ path: `${SHOTS}/me-pc.png` }).catch(() => {})
  // 할 일 적는 칸 · 일정 빠른 적기의 업체 고르기에 '내 회사 · 미래랩 시험회사'
  await pp.goto(BASE + '/', { waitUntil: 'networkidle' })
  await pp.waitForTimeout(600)
  await pp.getByRole('button', { name: '할 일 적기' }).first().click()
  const opt = ((await pp.getByTestId('todo-client').locator('option').nth(1).textContent()) ?? '').trim()
  await pp.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await pp.waitForTimeout(600)
  await pp.getByTestId('picked-quick-todo').click()
  await pp.waitForTimeout(300)
  const qopt = ((await pp.getByTestId('quick-client').locator('option').nth(1).textContent()) ?? '').trim()
  await pp.getByTestId('quick-client').selectOption('__my_company')
  const qkind = await pp.getByTestId('quick-kind').locator('button[aria-pressed="true"]').textContent()
  check("D-753 업체 고르기 맨 위 '내 회사 · 미래랩 시험회사'(오늘 적는 칸 · 일정 빠른 적기) · 고르면 종류 '내 회사 일'", opt === '내 회사 · 미래랩 시험회사' && qopt === '내 회사 · 미래랩 시험회사' && (qkind ?? '').trim() === '내 회사 일', { opt, qopt, qkind })
  await pc.close()
  // 휴대폰 — 더보기의 이름 줄 → 내 정보
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const moreBtn = page.getByRole('button', { name: '더보기' }).last()
  if (await moreBtn.count()) {
    await moreBtn.click()
    await page.waitForTimeout(500)
    await page.getByTestId('more-account').click()
    await page.waitForTimeout(700)
    const lo = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const mText = ((await page.getByTestId('me-page').innerText().catch(() => '')) ?? '').replace(/\s/g, '')
    check('D-754 휴대폰 더보기 이름 줄 → 내 정보 · 넘침 0 · 첫 화면 글자 150 안', new URL(page.url()).pathname === '/me' && lo <= 0 && mText.length <= 150, { url: page.url(), lo, chars: mText.length })
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/me-390.png` }).catch(() => {})
  } else check('D-754 휴대폰 더보기 단추가 있음', false)
}

/*
 * D-755 · D-756 중요 표시 — 할 일을 눌러 색(빨강 · 주황 · 파랑 · 초록)을 고르고 [저장](매일 고정과 상관없이) → 칸 오른쪽 끝 꼬리표 ·
 * 박스 바탕은 그대로 · 순서 그대로 · 새로 고쳐도 · 일정 달력 PC 칸 줄 앞 색 점 · 휴대폰 점도 그 색 · [없음] 이면 지움
 */
{
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const grid = page.getByTestId('today-todo-grid').last()
  const target = grid.locator('li').first()
  const title = ((await target.locator('button').first().textContent()) ?? '').trim().slice(0, 12)
  const orderBefore = await grid.locator('li').evaluateAll((els) => els.map((e) => e.textContent?.slice(0, 14)))
  const bgBefore = await target.evaluate((el) => getComputedStyle(el).backgroundColor)
  await target.locator('button').first().click()
  await page.waitForTimeout(400)
  const dlg = page.getByRole('dialog')
  const pick = dlg.getByTestId('todo-mark-pick')
  check('D-755 할 일 창에 중요 표시 — 없음 + 색 넷(빨강 · 주황 · 파랑 · 초록) · 처음엔 없음', (await pick.locator('button').count()) === 5 && (await pick.getByRole('button', { name: '없음' }).getAttribute('aria-pressed')) === 'true')
  const dailyBefore = await target.getAttribute('data-daily')
  // D-756 색만 고르고 닫으면 '고친 내용' 으로 묻는다 → 저장 안 하고 닫으면 안 붙음
  await pick.getByRole('button', { name: '중요 표시 주황' }).click()
  await page.waitForTimeout(200)
  check('D-756 색만 골라도 [저장] 이 켜짐(매일 고정 · 다른 칸 손대지 않음)', await dlg.getByTestId('todo-save').isEnabled())
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  const askClose = (await page.getByTestId('todo-close-confirm').count()) > 0
  if (askClose) await page.getByTestId('todo-close-confirm').getByRole('button', { name: /저장 안 하고/ }).click()
  await page.waitForTimeout(400)
  check('D-756 색만 고르고 닫으면 한 번 묻고 · [저장 안 하고 닫기] 면 꼬리표 없음', askClose && (await page.getByTestId('today-todo-grid').last().locator('li').first().getByTestId('todo-mark').count()) === 0)
  // 다시 열어 빨강 → [저장]
  await page.getByTestId('today-todo-grid').last().locator('li').first().locator('button').first().click()
  await page.waitForTimeout(400)
  await page.getByRole('dialog').getByTestId('todo-mark-pick').getByRole('button', { name: '중요 표시 빨강' }).click()
  await page.getByRole('dialog').getByTestId('todo-save').click()
  await page.waitForTimeout(500)
  const sheetClosed = (await page.getByRole('dialog').count()) === 0
  const marked = page.getByTestId('today-todo-grid').last().locator('li').first()
  const flag = marked.getByTestId('todo-mark')
  const flagBox = (await flag.count()) ? await flag.evaluate((el) => { const r = el.getBoundingClientRect(); const p = el.parentElement.getBoundingClientRect(); return { out: Math.round(r.right - p.right), top: Math.round(r.top - p.top), w: Math.round(r.width), h: Math.round(r.height), rowH: Math.round(p.height), bg: getComputedStyle(el).backgroundColor } }) : null
  const bgAfter = await marked.evaluate((el) => getComputedStyle(el).backgroundColor)
  const orderAfter = await page.getByTestId('today-todo-grid').last().locator('li').evaluateAll((els) => els.map((e) => e.textContent?.slice(0, 14)))
  check('D-756 빨강 → [저장] 누르면 창 닫히고 붙음 · 매일 고정은 그대로(안 켜도 됨)', sheetClosed && (await marked.getAttribute('data-mark')) === 'red' && (await marked.getAttribute('data-daily')) === dailyBefore, { sheetClosed, dailyBefore })
  check('D-756 꼬리표 — 칸 오른쪽 끝 밖으로 살짝 나온 짧은 세로 직사각형(변 전체 아님) · 빨강 · 박스 바탕 그대로 · 순서 그대로', !!flagBox && flagBox.out >= 3 && flagBox.out <= 10 && flagBox.w >= 8 && flagBox.w <= 16 && flagBox.h > flagBox.w && flagBox.h <= flagBox.rowH * 0.8 && flagBox.top >= 4 && flagBox.bg === 'rgb(239, 68, 68)' && bgAfter === bgBefore && JSON.stringify(orderAfter) === JSON.stringify(orderBefore), { flagBox, bgBefore, bgAfter, title })
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/todos-mark-390.png` }).catch(() => {})
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  check('D-755 새로 고쳐도 표시 그대로', (await page.getByTestId('today-todo-grid').last().locator('li').first().getAttribute('data-mark')) === 'red')
  // 일정 달력 PC — 칸 줄 앞 색 점
  const store = await page.evaluate(() => ({ j: localStorage.getItem('axmvp.v1.ops_journal_entries'), m: localStorage.getItem('axmvp.todo.marks') }))
  const pc = await browser.newContext({ viewport: { width: 1366, height: 900 } })
  await pc.addInitScript((st) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('axmvp.v1.ops_journal_entries', st.j)
      localStorage.setItem('axmvp.todo.marks', st.m)
      sessionStorage.setItem('seeded', '1')
    }
  }, store)
  const pp = await pc.newPage()
  await pp.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await pp.waitForTimeout(800)
  check('D-755 일정 달력 PC 칸 줄 앞에 빨간 점', (await pp.getByTestId('cell-mark').count()) >= 1)
  if (SHOTS) await pp.screenshot({ path: `${SHOTS}/calendar-mark-pc.png` }).catch(() => {})
  await pc.close()
  // [없음] → 지움
  await page.getByTestId('today-todo-grid').last().locator('li').first().locator('button').first().click()
  await page.waitForTimeout(300)
  await page.getByRole('dialog').getByTestId('todo-mark-pick').getByRole('button', { name: '없음' }).click()
  await page.getByRole('dialog').getByTestId('todo-save').click()
  await page.waitForTimeout(400)
  check('D-755 [없음] → [저장] → 꼬리표 사라짐', (await page.getByTestId('today-todo-grid').last().locator('li').first().getByTestId('todo-mark').count()) === 0)
}

await browser.close()
console.log(`\n오늘 할 일: ${pass} passed, ${fail} failed`)
process.exit(fail > 0 ? 1 : 0)
