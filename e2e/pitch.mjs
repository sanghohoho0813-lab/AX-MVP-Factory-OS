/**
 * qa:pitch — D-971 기존 고객에게 다음 제안 → 후속 실행 → 다음 방문에 상태(연습 모드 · 견본 자료 · AI 0 · 외부 발송 0).
 *
 *   오늘 '먼저 제안할 것' 줄: 아직 제안 전(왜 지금 · 확인할 것 · [근거 보고 제안 준비])
 *     → 업체 › 맞춤 추천 › [맞춤 진단서] → [카톡 요약] = 복사한 기록 + 3일 뒤 '전달 · 반응 확인' 할 일 한 줄(두 번 · 인쇄를 눌러도 한 줄)
 *     → 업체 화면 한 줄 '오늘 진단서 인쇄 — ○/○ 에 전달 · 반응 확인'(D-974 '드림' 이라고 쓰지 않는다 — 기록이 아는 것은 인쇄 · 복사)
 *     → 오늘: 그 업체는 줄에서 내려가고 '확인 날을 기다리는 곳 1'
 *     → 기한이 되면: '전달 · 반응 확인할 때' 줄 · [반응 적으러 가기] · [확인했어요] → 할 일 끝 · '확인을 마친 곳 1' · 업체 화면 '전달 · 반응 확인함'
 *     → 뽑은 뒤 판정이 좋아지면: 맨 앞 '다시 드릴 때' → 다시 뽑으면 새 확인 할 일 한 줄
 *   390: 넘침 0 · 줄 단추 높이 40px 이상.
 *   개요 탭에서 뽑아도 같은 길 · 빠르게 두 번 · 밀린 채 다시 뽑으면 기한 옮김 · 할 일을 못 넣으면 '확인 기록이 없어요' 로 남음.
 *   D-974 확인 할 일이 없는 예전 진단서: 한 달 동안 줄에('… 전달 · 반응 확인 기록이 없어요') · [확인했어요] = 확인한 기록 한 줄 · 한 달 넘으면 따로 셈.
 *   (D-972 · D-974) 고객 보고서 초안 '끝낸 일' 의 '맞춤 진단서 전달' 줄은 꺼 둔 채('드렸으면 켜기') — 켜야 고객에게 가는 줄에 든다.
 */
import { chromium } from 'playwright'
import path from 'node:path'
import fs from 'node:fs'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.env.PITCH_SHOTS ?? ''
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
const shot = async (target, name) => {
  if (!SHOTS) return
  fs.mkdirSync(SHOTS, { recursive: true })
  await target.screenshot({ path: path.join(SHOTS, `${name}.png`) }).catch(() => {})
}
const flat = (s) => (s ?? '').replace(/\s+/g, ' ').trim()
const overflowX = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 })
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin }).catch(() => {})
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
await page.addInitScript(() => {
  window.print = () => {
    window.__printed = (window.__printed ?? 0) + 1
  }
})
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
await page.evaluate(() => localStorage.removeItem('axmvp.fold.all'))
// 견본에는 제안할 업체가 한 곳뿐이라 — 같은 기록을 이름만 바꿔 한 곳 더(줄 차례를 보려고 · 견본 자료)
await page.evaluate(() => {
  const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
  const h = all.find((x) => x.id === 'cli_hansol')
  all.push({ ...JSON.parse(JSON.stringify(h)), id: 'cli_pitch_b', companyName: '새벽정밀(주)', businessNumber: '', corporateNumber: '' })
  localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(all))
})

const journalLs = () => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]'))
const follows = async () => (await journalLs()).filter((e) => (e.serviceKey ?? e.service_key) === 'pitch:follow')
const keyed = async (key, clientId) => (await journalLs()).filter((e) => (e.serviceKey ?? e.service_key) === key && (!clientId || (e.clientId ?? e.client_id) === clientId))
const rows = (p = page) => p.getByTestId('today-pick').evaluateAll((els) => els.map((e) => ({ id: e.dataset.client, stage: e.dataset.stage, text: e.innerText.replace(/\s+/g, ' ').trim() })))
const openToday = async (p = page) => {
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })
  await p.getByTestId('today-picks').waitFor({ timeout: 10000 }).catch(() => {})
  await p.waitForTimeout(700)
}
const toastText = async () => flat((await page.locator('[role="status"], [data-testid="toast"]').allInnerTexts().catch(() => [])).join(' | '))
const localToday = () => page.evaluate(() => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
})
const addDays = (day, n) => new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10) + n)).toISOString().slice(0, 10)
const md = (day) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`

/* ---- 1. 오늘: 아직 제안 전 ---- */
await openToday()
const today = await localToday()
const first = await rows()
check("P1 오늘 '먼저 제안할 것' — 두 곳 · 줄마다 단계 '아직 제안 전' · 왜 지금 한 줄 · 다음 행동 하나", first.length === 2 && first.every((r) => r.stage === 'new' && r.text.includes('아직 제안 전') && r.text.includes('근거 보고 제안 준비')), first)
const needTexts = await page.getByTestId('today-pick-need').allInnerTexts()
check("P2 확인할 것 — 판정에 더 필요한 서류 · 정보가 줄에 보인다('확인할 것:' · 이름만 짧게 셋까지)", needTexts.length >= 1 && needTexts.every((t) => t.startsWith('확인할 것:') && t.length > 8 && !t.includes(' — ') && t.split(' · ').length <= 3), needTexts)
check("P3 아직 드린 곳이 없으면 '기다리는 곳' 줄은 없다", (await page.getByTestId('today-picks-rest').count()) === 0)
await page.getByTestId('today-picks').scrollIntoViewIfNeeded()
await shot(page.getByTestId('today-picks'), '1-today-new-1440')
const target = first[0].id
const second = first[1]?.id ?? ''
check('P1b 줄 차례 — 판정이 같으면 이름 순', first[0]?.id === 'cli_pitch_b' && second === 'cli_hansol', first.map((r) => r.id))
{
  // D-995 맡은 일을 마친 업체 — 왜 지금 '○/○ 벤처인증 일을 마쳤어요 — 다음 제안할 때' · 줄 차례는 그대로 · 40일 지난 것은 안 씀
  const setDone = (at) => page.evaluate(([id, when]) => {
    const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
    const c = all.find((x) => x.id === id)
    c.__keepServices = JSON.stringify(c.services ?? {})
    c.services = { ...(c.services ?? {}), venture: { ...(c.services?.venture ?? {}), status: 'done', completedAt: when } }
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(all))
  }, ['cli_hansol', at])
  const unsetDone = () => page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
    const c = all.find((x) => x.id === 'cli_hansol')
    if (c.__keepServices !== undefined) {
      c.services = JSON.parse(c.__keepServices)
      delete c.__keepServices
    }
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(all))
  })
  const doneDay = addDays(today, -2)
  await setDone(`${doneDay}T03:00:00.000Z`)
  await openToday()
  const withDone = await rows()
  const hansol = withDone.find((r) => r.id === 'cli_hansol')
  check("P1c 최근에 업무를 끝낸 업체 — 왜 지금 '○/○ 벤처인증 일을 마쳤어요 — 다음 제안할 때' · 단계 · 줄 차례 그대로", !!hansol && hansol.stage === 'new' && hansol.text.includes(`${md(doneDay)} 벤처인증 일을 마쳤어요 — 다음 제안할 때`) && withDone.map((r) => r.id).join() === first.map((r) => r.id).join(), withDone)
  await unsetDone()
  await setDone(`${addDays(today, -40)}T03:00:00.000Z`)
  await openToday()
  const oldDone = (await rows()).find((r) => r.id === 'cli_hansol')
  check('P1d 40일 전에 끝낸 업무는 왜 지금에 쓰지 않는다', !!oldDone && !oldDone.text.includes('마쳤어요'), oldDone)
  await unsetDone()
  await openToday()
}

/* ---- 2. 근거 → 제안(진단서 드림) → 반응 확인 할 일 ---- */
await page.locator(`[data-testid="today-pick"][data-client="${target}"] [data-testid="today-pick-go"]`).click()
await page.waitForURL(new RegExp(`/ops/clients/${target}`), { timeout: 10000 })
await page.getByTestId('top-picks').waitFor({ timeout: 10000 })
check('P4 [근거 보고 제안 준비] → 그 업체 맞춤 추천(먼저 제안할 것 · 판정 근거) · 드린 적 없으면 상태 줄 없음', page.url().includes('tab=smart') && (await page.getByTestId('top-pick').count()) >= 1 && (await page.getByTestId('top-picks-pitch').count()) === 0, page.url())
await page.getByTestId('top-picks-diagnosis').click()
await page.getByTestId('diagnosis-kakao').waitFor({ timeout: 8000 })
const firstNote = flat(await page.getByTestId('diagnosis-given-note').innerText())
check("P5 진단서 창 — 처음이면 '3일 뒤 전달 · 반응 확인이 할 일에 들어가요' 를 미리 알린다('드리는 · 드린' 이라고 단정하지 않음)", firstNote.includes("3일 뒤 '전달 · 반응 확인' 이 할 일에 들어가요") && firstNote.startsWith('처음 만드는 진단서예요') && !/드린|드렸/.test(firstNote), firstNote)
await page.getByTestId('diagnosis-kakao').click()
await page.waitForTimeout(900)
const t1 = await toastText()
const f1 = await follows()
const due = addDays(today, 3)
check("P6 [카톡 요약] — '복사한 기록'(드렸다고 적지 않음) + '○/○ 전달 · 반응 확인을 할 일에 넣었어요' 알림", t1.includes('복사한 기록도 남겼어요') && !/드린|드렸|드림/.test(t1) && t1.includes(`${md(due)} '전달 · 반응 확인' 을 할 일에 넣었어요`), t1)
check("P7 업무 일기에 '반응 확인' 할 일 한 줄 — 그 업체 · 기한 = 오늘 + 3일 · 제안한 모듈 이름 · 금액 0", f1.length === 1 && (f1[0].clientId ?? f1[0].client_id) === target && (f1[0].dueDate ?? f1[0].due_date) === due && /^맞춤 진단서 전달 · 반응 확인( — 제안: .+)?$/.test(f1[0].content) && !/원|%/.test(f1[0].content) && f1[0].completed !== true, f1)
await page.getByTestId('diagnosis-kakao').click()
await page.waitForTimeout(700)
await page.getByTestId('diagnosis-print-button').click()
await page.waitForTimeout(900)
const f2 = await follows()
check("P8 다시 누르고 인쇄까지 눌러도 '반응 확인' 은 한 줄(중복 0) · 인쇄는 그대로 됨", f2.length === 1 && (await page.evaluate(() => window.__printed ?? 0)) === 1, f2.length)
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
const line = page.getByTestId('top-picks-pitch')
const lineText = flat(await line.innerText().catch(() => ''))
check("P9 업체 화면 한 줄 — '오늘 진단서 인쇄 — ○/○ 에 전달 · 반응 확인'(한 일로 적는다 · 단계 waiting)", (await line.getAttribute('data-stage').catch(() => '')) === 'waiting' && lineText === `오늘 진단서 인쇄 — ${md(due)} 에 전달 · 반응 확인`, lineText)
check('P9c 확인 날을 기다리는 동안에도 상태 줄 옆에 [반응 남기기](고객이 먼저 답하면 바로 남길 수 있게)', (await page.getByTestId('top-picks-reply').count()) === 1 && (await page.getByTestId('top-picks-reply').evaluate((e) => Math.round(e.getBoundingClientRect().height))) >= 40)
// 활동 기록 · 지난번 견준 한 줄에도 '드림' 이라고 쓰지 않는다(기록이 아는 것은 인쇄 · 복사)
{
  const acts = await page.evaluate((id) => (JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((x) => x.id === id)?.activity ?? []).map((a) => String(a.text)).filter((t) => t.startsWith('맞춤 진단서')), target)
  check("P9b 활동 기록 — '맞춤 진단서 카톡 요약 복사 …' · '맞춤 진단서 인쇄 · PDF …'('드림' 0)", acts.length === 2 && acts.some((t) => t.startsWith('맞춤 진단서 카톡 요약 복사')) && acts.some((t) => t.startsWith('맞춤 진단서 인쇄 · PDF')) && !acts.some((t) => t.includes('드림')), acts)
}
await shot(page.getByTestId('top-picks'), '2-client-waiting-1440')

/* ---- 3. 오늘: 드린 곳은 줄에서 내려간다 ---- */
await openToday()
const afterGiven = await rows()
const rest1 = flat(await page.getByTestId('today-picks-rest').innerText().catch(() => ''))
check("P10 오늘 — 방금 뽑은 업체는 줄에서 내려가고(같은 업체가 되풀이되지 않음) '확인 날을 기다리는 곳 1'", !afterGiven.some((r) => r.id === target) && rest1.startsWith('확인 날을 기다리는 곳 1') && afterGiven.length === 1 && afterGiven[0]?.id === second, { afterGiven, rest1 })
const head1 = flat(await page.getByTestId('today-picks').innerText())
check("P10b 머리 숫자 · 기준은 예전 그대로 — 추천이 있는 업체 전부(드린 곳 포함 2곳)", head1.includes('모듈이 있는 업체 2곳'), head1.slice(0, 120))
await page.getByTestId('today-picks').scrollIntoViewIfNeeded()
await shot(page.getByTestId('today-picks'), '3-today-waiting-1440')

// 말로 물어도 같은 상태 — AI 비서 '○○ 뭐부터 제안해?' 의 판정 한 장(규칙)에 '제안 상태' 한 줄(읽기만 · 이 시험은 AI 를 붙이지 않는다)
{
  await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
  await page.getByTestId('assistant-page').waitFor({ timeout: 10000 })
  const cmd0 = await page.getByTestId('as-cmd').count()
  await page.getByTestId('as-input').fill('새벽정밀 뭐부터 제안해?')
  await page.getByTestId('as-send').click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, cmd0, { timeout: 10000 }).catch(() => {})
  const cardEl = page.getByTestId('as-cmd').last()
  const cardText = flat(await cardEl.innerText().catch(() => ''))
  check("P10c AI 비서 '새벽정밀 뭐부터 제안해?' — 판정 한 장에 '제안 상태 — 오늘 진단서 인쇄 — ○/○ 에 전달 · 반응 확인'(오늘 줄 · 업체 화면과 같은 글)", (await cardEl.getAttribute('data-kind').catch(() => '')) === 'client-verdict' && cardText.includes(`제안 상태 — 오늘 진단서 인쇄 — ${md(due)} 에 전달 · 반응 확인`), cardText.slice(0, 300))
  await shot(cardEl, '3b-assistant-verdict-1440')
  // 드린 적 없는 업체는 예전 한 장 그대로(상태 줄 없음)
  const cmd1 = await page.getByTestId('as-cmd').count()
  await page.waitForFunction(() => !document.querySelector('[data-testid="as-busy"]'), null, { timeout: 20000 }).catch(() => {})
  await page.getByTestId('as-input').fill('한솔테크 뭐부터 제안해?')
  await page.getByTestId('as-send').click()
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, cmd1, { timeout: 10000 }).catch(() => {})
  const plain = flat(await page.getByTestId('as-cmd').last().innerText().catch(() => ''))
  check("P10d 드린 적 없는 업체의 한 장에는 '제안 상태' 줄이 없다(예전 그대로)", plain.includes('한솔테크') && !plain.includes('제안 상태'), plain.slice(0, 200))
  await page.waitForFunction(() => !document.querySelector('[data-testid="as-busy"]'), null, { timeout: 20000 }).catch(() => {})
}

/* ---- 4. 기한이 됨 → 반응 확인할 때 ---- */
await page.evaluate((day) => {
  const all = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
  for (const e of all) if ((e.serviceKey ?? e.service_key) === 'pitch:follow') e.dueDate = day
  localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(all))
}, today)
await openToday()
const dueRows = await rows()
const mine = dueRows.find((r) => r.id === target)
check("P11 기한이 되면 — 그 업체가 줄 맨 앞 · '전달 · 반응 확인할 때' · [반응 남기기] · [기록 보기]", dueRows[0]?.id === target && mine?.stage === 'follow' && mine.text.includes('오늘 진단서 인쇄 — 전달 · 반응 확인할 때') && mine.text.includes('반응 남기기') && mine.text.includes('기록 보기'), dueRows)
const goHref = await page.locator(`[data-testid="today-pick"][data-client="${target}"] [data-testid="today-pick-go"]`).getAttribute('href')
check('P12 [기록 보기] 는 그 업체 업무 일기로', (goHref ?? '').includes(`/ops/clients/${target}?tab=journal`), goHref)
const todoTexts = flat(await page.locator('#today-todo-card').innerText().catch(() => ''))
check("P13 같은 할 일이 오늘 할 일 목록에도 있다(따로 만든 목록이 아니라 업무 일기 한 줄)", todoTexts.includes('맞춤 진단서 전달 · 반응 확인'), todoTexts.slice(0, 200))
{
  // D-975 그 할 일을 눌러 뜨는 창에도 [반응 남기기] — 할 일 목록에서 끝낼 때도 반응을 남기는 길이 있다
  await page.locator('#today-todo-card').getByText('맞춤 진단서 전달 · 반응 확인').first().click()
  await page.getByTestId('todo-actions').waitFor({ timeout: 8000 }).catch(() => {})
  check('P13b 할 일 창에 [반응 남기기](56px 이상 · 다른 단추 넷은 그대로)', (await page.getByTestId('todo-reply').count()) === 1 && (await page.getByTestId('todo-reply').evaluate((e) => Math.round(e.getBoundingClientRect().height))) >= 56 && (await page.getByTestId('todo-actions').locator('[data-todo-action]').count()) === 4)
  // 독립 검토: 고친 칸이 있는 채 [반응 남기기] 를 누르면 고친 것이 조용히 사라졌다 — 다른 나가는 길처럼 먼저 묻는다
  await page.getByLabel('할 일 내용 고치기').fill('맞춤 진단서 전달 · 반응 확인 — 고쳐 적은 글')
  await page.getByTestId('todo-reply').click()
  await page.waitForTimeout(300)
  check('P13c 고친 칸이 있으면 [반응 남기기] 가 바로 넘어가지 않고 먼저 묻는다(고친 글이 조용히 버려지지 않음)', (await page.getByTestId('todo-close-confirm').count()) === 1 && (await page.getByTestId('pitch-reply-sheet').count()) === 0)
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByTestId('today-picks').waitFor({ timeout: 10000 }).catch(() => {})
  await page.waitForTimeout(600)
}
await page.getByTestId('today-picks').scrollIntoViewIfNeeded()
await shot(page.getByTestId('today-picks'), '4-today-follow-1440')
// D-975 [반응 남기기] — 들은 반응을 그 자리에서: 관심 있음 → 다음 할 일(내일) + 들은 말 → 기록하고 끝내기
await page.locator(`[data-testid="today-pick"][data-client="${target}"] [data-testid="today-pick-reply"]`).click()
await page.getByTestId('pitch-reply-sheet').waitFor({ timeout: 8000 })
const what = flat(await page.getByTestId('pitch-reply-what').innerText())
check("P14 [반응 남기기] 창 — 무엇에 대한 반응인지 한 줄('오늘 진단서 인쇄 · 제안: …') · 고르기 넷 · 고르기 전에는 저장 꺼짐", what.startsWith('오늘 진단서 인쇄') && what.includes('제안: ') && (await page.getByTestId('pitch-reply-choice').count()) === 4 && (await page.getByTestId('pitch-reply-save').isDisabled()) && (await page.getByTestId('pitch-reply-next').count()) === 0, what)
{
  // 넷 중 하나 고르기 — 화살표 키로 옮겨 고를 수 있고 Tab 은 한 칸에만 선다
  await page.locator('[data-testid="pitch-reply-choice"][data-reply="yes"]').focus()
  await page.keyboard.press('ArrowRight')
  const k1 = await page.locator('[data-testid="pitch-reply-choice"][aria-checked="true"]').getAttribute('data-reply')
  await page.keyboard.press('ArrowRight')
  const k2 = await page.locator('[data-testid="pitch-reply-choice"][aria-checked="true"]').getAttribute('data-reply')
  const tabStops = await page.locator('[data-testid="pitch-reply-choice"][tabindex="0"]').count()
  check('P14k 화살표 키로 고르기(관심 있음 → 보류) · Tab 이 서는 칸은 하나', k1 === 'yes' && k2 === 'later' && tabStops === 1, { k1, k2, tabStops })
}
await page.locator('[data-testid="pitch-reply-choice"][data-reply="yes"]').click()
const nextText = await page.getByTestId('pitch-reply-next-text').inputValue()
const dayOn = await page.locator('[data-testid="pitch-reply-day"][aria-pressed="true"]').getAttribute('data-days')
check("P14a '관심 있음' 을 고르면 — 다음 할 일 '… 진행 준비 — 서류 · 일정 잡기' 가 채워지고 날은 내일(고칠 수 있음 · 넣지 않음도)", /진행 준비 — 서류 · 일정 잡기$/.test(nextText) && dayOn === '1' && (await page.getByTestId('pitch-reply-day').count()) === 3 && (await page.getByTestId('pitch-reply-day-none').count()) === 1, { nextText, dayOn })
await page.getByTestId('pitch-reply-memo').fill('결산 끝나고 1월에 바로 진행하자고 하심')
await shot(page.getByTestId('pitch-reply-sheet'), '4b-reply-sheet-1440')
await page.getByTestId('pitch-reply-save').click()
await page.waitForTimeout(1100)
const t2 = await toastText()
const f3 = await follows()
const doneRows = await rows()
const rest2 = flat(await page.getByTestId('today-picks-rest').innerText().catch(() => ''))
const notes3 = await keyed('pitch:reply', target)
const next3 = await keyed('pitch:next', target)
const tomorrow = addDays(today, 1)
check("P14b 저장 — 확인 할 일 끝(끝낸 때 남음) · 알림 '반응을 기록했어요 — 관심 있음 · ○/○ 할 일에 넣었어요' · 줄에서 내려가고 '확인을 마친 곳 1'", f3.length === 1 && f3[0].completed === true && !!(f3[0].completedAt ?? f3[0].completed_at) && t2.includes(`반응을 기록했어요 — 관심 있음 · ${md(tomorrow)} 할 일에 넣었어요`) && !doneRows.some((r) => r.id === target) && rest2.startsWith('확인을 마친 곳 1') && (await page.getByTestId('pitch-reply-sheet').count()) === 0, { t2, rest2, doneRows })
check("P14c 반응은 업무 일기 메모 한 줄('맞춤 진단서 반응 — 관심 있음 · 제안: … · 들은 말: …' · 금액 0) · 다음 할 일 한 줄(그 업체 · 내일 · 열림)", notes3.length === 1 && (notes3[0].entryType ?? notes3[0].entry_type) === 'note' && /^맞춤 진단서 반응 — 관심 있음 · 제안: .+ · 들은 말: 결산 끝나고 1월에 바로 진행하자고 하심$/.test(notes3[0].content) && !/\d\s*(?:만|억)\s*원/.test(notes3[0].content) && next3.length === 1 && (next3[0].entryType ?? next3[0].entry_type) === 'follow_up' && (next3[0].dueDate ?? next3[0].due_date) === tomorrow && next3[0].completed !== true && next3[0].content === nextText, { notes3: notes3.map((e) => e.content), next3: next3.map((e) => [e.content, e.dueDate]) })
// D-987 오늘 화면에서 남긴 '관심 있음' 도 업체 화면과 같은 이어 하기 창 — 계약 중인 업체 · 시작 전인 업무 · 서류 문구는 업체 화면으로
{
  const ys = page.getByTestId('pitch-yes-sheet')
  await ys.waitFor({ timeout: 5000 }).catch(() => {})
  const recT = await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((x) => x.id === id), target)
  const yChips = await page.getByTestId('pitch-yes-service').evaluateAll((els) => els.map((e) => ({ key: e.getAttribute('data-key'), on: e.getAttribute('aria-pressed') === 'true' })))
  const notYet = Object.entries(recT.services).filter(([, v]) => v.status === 'not_started').map(([k]) => k)
  check("P14i 오늘 화면 '관심 있음' 저장 뒤 — 같은 이어 하기 창 · 시작 전인 업무만 칩 · 서류 문구 단추 대신 [업체 화면 열기] 한 줄", (await ys.count()) === 1 && yChips.length > 0 && yChips.every((c) => notYet.includes(c.key)) && (await page.getByTestId('pitch-yes-open-client').count()) === 1 && (await page.getByTestId('pitch-yes-request').count()) === 0, { yChips, notYet })
  await shot(ys, '4c-yes-sheet-today-1440')
  const pick = yChips.find((c) => c.on)?.key ?? yChips[0]?.key
  if (pick && !yChips.some((c) => c.on)) await page.locator(`[data-testid="pitch-yes-service"][data-key="${pick}"]`).click()
  await page.getByTestId('pitch-yes-start').click()
  await page.waitForTimeout(1000)
  const tY = await toastText()
  const recY = await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((x) => x.id === id), target)
  const othersSame = Object.keys(recT.services).filter((k) => k !== pick).every((k) => recY.services[k].status === recT.services[k].status)
  check("P14j [업무 1개 시작](오늘 화면) → 그 칸만 '진행 중' · 다른 칸 그대로 · 알림 '… 시작했어요 — 업체 업무 탭' · 창 닫힘", recY.services[pick]?.status === 'in_progress' && othersSame && tY.includes("'진행 중' 으로 시작했어요") && (await ys.count()) === 0, { pick, st: recY.services[pick], tY })
  // 뒤의 업체 화면 시험(P24)이 같은 업체의 시작 전 업무로 다시 보게 — 그 칸만 시작 전으로 되돌린다(시험 자료)
  await page.evaluate(({ id, key, prev }) => {
    const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
    const r = cs.find((x) => x.id === id)
    if (r && key) r.services[key] = prev
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
  }, { id: target, key: pick, prev: recT.services[pick] })
}
{
  await page.goto(`${BASE}/ops/clients/${target}?tab=smart`, { waitUntil: 'networkidle' })
  await page.getByTestId('top-picks').waitFor({ timeout: 10000 })
  await page.waitForTimeout(500)
  const doneLine = flat(await page.getByTestId('top-picks-pitch').innerText().catch(() => ''))
  check("P14d 업체 화면 한 줄 — '오늘 진단서 전달 · 반응 확인함 · 관심 있음 — 그 뒤 새로 제안할 것 없음'(단계 settled) · 확인이 끝났으니 [반응 남기기] 없음", doneLine === '오늘 진단서 전달 · 반응 확인함 · 관심 있음 — 그 뒤 새로 제안할 것 없음' && (await page.getByTestId('top-picks-pitch').getAttribute('data-stage').catch(() => '')) === 'settled' && (await page.getByTestId('top-picks-reply').count()) === 0, doneLine)
  // D-983 지난 반응을 다음 제안 준비 때 한 줄로 — 상태 줄 밑 · 진단서 창 · 말하기 대본(화면에만 · 고객 종이 · 복사 글 0)
  const lastLine = flat(await page.getByTestId('top-picks-last-reply').innerText().catch(() => ''))
  check("P14f 상태 줄 밑 '지난 반응 오늘 관심 있음(진단서) — 들은 말: …'(들은 말이 있으니 상태 줄과 겹쳐도 보임)", lastLine === '지난 반응 오늘 관심 있음(진단서) — 들은 말: 결산 끝나고 1월에 바로 진행하자고 하심', lastLine)
  await page.getByTestId('top-picks-diagnosis').click()
  await page.getByTestId('diagnosis-last-reply').waitFor({ timeout: 8000 }).catch(() => {})
  const diagLast = flat(await page.getByTestId('diagnosis-last-reply').innerText().catch(() => ''))
  const diagPaper = flat(await page.locator('.print-solo').innerText().catch(() => ''))
  check('P14g 진단서 창에 지난 반응 한 줄 · "종이에는 들어가지 않아요" · 인쇄 종이에는 들은 말 0(카톡 요약 글은 이 줄을 받지 않는다 — diagnosisKakao 입력에 없음)', diagLast.startsWith('지난 반응 오늘 관심 있음(진단서) — 들은 말: 결산') && diagLast.endsWith('종이에는 들어가지 않아요') && !diagPaper.includes('결산 끝나고') && !diagPaper.includes('들은 말'), diagLast)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await page.getByTestId('top-picks-talk').click()
  await page.getByTestId('talk-last-reply').waitFor({ timeout: 8000 }).catch(() => {})
  const talkLast = flat(await page.getByTestId('talk-last-reply').innerText().catch(() => ''))
  const talkPaper = await page.evaluate(() => document.querySelector('.print-solo')?.textContent ?? '')
  check('P14h 말하기 대본에도 같은 한 줄 · 대본 인쇄 종이에는 0', talkLast === lastLine && !talkPaper.includes('결산 끝나고'), talkLast)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await page.goto(`${BASE}/ops/clients/${target}?tab=journal`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const jr = flat(await page.locator('main').innerText().catch(() => ''))
  check('P14e 그 업체 업무 일기에 반응 메모가 보인다(다음 미팅 전에 읽는 곳)', jr.includes('맞춤 진단서 반응 — 관심 있음'), jr.slice(0, 300))
  // D-989 AI 비서 '○○ 뭐부터 제안해?' 한 장에도 지난 반응(반응 이름 · 날만) — 들은 말은 화면 · AI 로 가는 글 모두 0
  {
    const sent = []
    const onReq = (r) => { if (r.url().includes('/api/ai-assist')) sent.push(r.postData() ?? '') }
    page.on('request', onReq)
    await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
    await page.getByTestId('assistant-page').waitFor({ timeout: 10000 })
    const c0 = await page.getByTestId('as-cmd').count()
    await page.getByTestId('as-input').fill('새벽정밀 뭐부터 제안해?')
    await page.getByTestId('as-send').click()
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="as-cmd"]').length > n, c0, { timeout: 10000 }).catch(() => {})
    await page.waitForFunction(() => !document.querySelector('[data-testid="as-busy"]'), null, { timeout: 20000 }).catch(() => {})
    const card = flat(await page.getByTestId('as-cmd').last().innerText().catch(() => ''))
    page.off('request', onReq)
    check("P14l AI 비서 '새벽정밀 뭐부터 제안해?' 한 장 — '지난 반응 오늘 관심 있음(진단서) — 들은 말은 업체 화면에서 봐요' · 들은 말은 한 장에도 AI 로 가는 글에도 0", card.includes('지난 반응 오늘 관심 있음(진단서) — 들은 말은 업체 화면에서 봐요') && !card.includes('결산 끝나고') && sent.length > 0 && sent.every((b) => !b.includes('결산 끝나고')), { card: card.slice(0, 400), sent: sent.length })
    await shot(page.getByTestId('as-cmd').last(), '4c-assistant-last-reply-1440')
  }
}

/* ---- 5. 드린 뒤 판정이 좋아짐 → 다시 드릴 때 ---- */
await page.evaluate((id) => {
  const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
  const r = all.find((x) => x.id === id)
  const g = r.diagnosisGiven[0]
  const key = g.lines.find((l) => l.pick)?.key
  r.diagnosisGiven = [{ ...g, at: new Date(Date.now() - 10 * 86400000).toISOString(), lines: g.lines.map((l) => (l.key === key ? { ...l, tone: 'need' } : l)) }]
  localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(all))
}, target)
await openToday()
const freshRows = await rows()
const fr = freshRows.find((r) => r.id === target)
check("P15 뽑은 뒤 판정이 좋아진 모듈이 있으면 — 맨 앞 · '다시 드릴 때' · '진단서 뒤 새 추천: …' · [달라진 것 보고 다시 드리기]", freshRows[0]?.id === target && fr?.stage === 'fresh' && fr.text.includes('다시 드릴 때') && fr.text.includes('진단서 뒤 새 추천:') && fr.text.includes('달라진 것 보고 다시 드리기'), freshRows)
await page.getByTestId('today-picks').scrollIntoViewIfNeeded()
await shot(page.getByTestId('today-picks'), '5-today-fresh-1440')
await page.locator(`[data-testid="today-pick"][data-client="${target}"] [data-testid="today-pick-go"]`).click()
await page.getByTestId('top-picks').waitFor({ timeout: 10000 })
await page.getByTestId('top-picks-diagnosis').click()
await page.getByTestId('diagnosis-kakao').waitFor({ timeout: 8000 })
await page.getByTestId('diagnosis-kakao').click()
await page.waitForTimeout(900)
const f4 = await follows()
check("P16 다시 드리면 — 새 '반응 확인' 한 줄(끝낸 것 1 + 열린 것 1)", f4.length === 2 && f4.filter((e) => e.completed === true).length === 1 && f4.filter((e) => e.completed !== true).length === 1, f4.map((e) => [e.completed, e.dueDate]))
// 빠르게 두 번 눌러도(진행 중 잠금 · 합류) 한 줄 그대로
await page.getByTestId('diagnosis-kakao').dblclick()
await page.waitForTimeout(900)
const f4b = await follows()
check("P16b 빠르게 두 번 눌러도 열린 '반응 확인' 은 한 줄", f4b.filter((e) => e.completed !== true).length === 1 && f4b.length === 2, f4b.length)
// 밀린 채(기한이 지난 열린 할 일) 다시 드리면 — 새 줄이 아니라 그 줄의 기한을 드린 날 + 3일로
await page.evaluate((day) => {
  const all = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
  for (const e of all) if ((e.serviceKey ?? e.service_key) === 'pitch:follow' && e.completed !== true) e.dueDate = day
  localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(all))
}, addDays(today, -5))
await page.getByTestId('diagnosis-print-button').click()
await page.waitForTimeout(900)
const t3 = await toastText()
const f5 = await follows()
const open5 = f5.filter((e) => e.completed !== true)
check("P16c 밀린 채 다시 드리면 — 새 줄 0 · 그 줄의 기한이 오늘 + 3일로 · '○/○ 로 옮겼어요' 알림(드린 날 바로 '반응 확인할 때' 로 뜨지 않게)", f5.length === 2 && open5.length === 1 && (open5[0].dueDate ?? open5[0].due_date) === due && t3.includes(`'전달 · 반응 확인' 할 일을 ${md(due)} 로 옮겼어요`), { t3, due: open5.map((e) => e.dueDate) })
await page.keyboard.press('Escape')

/* ---- 6. 390 ---- */
await page.evaluate((day) => {
  const all = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
  for (const e of all) if ((e.serviceKey ?? e.service_key) === 'pitch:follow' && e.completed !== true) e.dueDate = day
  localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(all))
}, today)
const state = await page.evaluate(() => ({ c: localStorage.getItem('axmvp.v1.operations_clients'), j: localStorage.getItem('axmvp.v1.ops_journal_entries') }))
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true })
const m = await mctx.newPage()
m.on('pageerror', (e) => errors.push(String(e)))
await m.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await m.evaluate(seedScript())
await m.evaluate((s) => {
  localStorage.setItem('axmvp.v1.operations_clients', s.c)
  localStorage.setItem('axmvp.v1.ops_journal_entries', s.j)
}, state)
await openToday(m)
await m.getByTestId('today-picks').scrollIntoViewIfNeeded().catch(() => {})
const mRows = await rows(m)
const btns = await m.locator('[data-testid="today-pick-go"], [data-testid="today-pick-reply"]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)))
const cardBox = await m.getByTestId('today-picks').boundingBox()
check('P17 390 — 두 줄 · 옆 넘침 0 · 칸이 화면 폭 안 · 줄 단추 40px 이상', mRows.length === 2 && (await overflowX(m)) <= 0 && (cardBox?.width ?? 999) <= 390 && btns.length >= 2 && btns.every((h) => h >= 40), { mRows: mRows.length, o: await overflowX(m), w: cardBox?.width, btns })
check("P18 390 — 맨 앞 줄이 '반응 확인할 때'(다시 드린 뒤 기한이 됨) · 확인할 것 줄이 칸을 넘지 않음", mRows[0]?.stage === 'follow' && (await m.getByTestId('today-pick-why').first().evaluate((e) => e.scrollWidth <= e.clientWidth + 1)), mRows)
await shot(m.getByTestId('today-picks'), '6-today-390')
{
  // D-975 390 — 반응 남기기 창: 옆 넘침 0 · 고르기 · 날짜 칩 · 저장 단추 40px 이상 · 저장 단추가 화면 안 · 닫기만 하면 아무것도 안 바뀜
  const before = (await m.evaluate(() => localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '')).length
  await m.getByTestId('today-pick-reply').first().click()
  await m.getByTestId('pitch-reply-sheet').waitFor({ timeout: 8000 })
  await m.locator('[data-testid="pitch-reply-choice"][data-reply="later"]').click()
  const hs = await m.locator('[data-testid="pitch-reply-choice"], [data-testid="pitch-reply-day"], [data-testid="pitch-reply-day-none"], [data-testid="pitch-reply-save"]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)))
  const saveBox = await m.getByTestId('pitch-reply-save').boundingBox()
  const laterText = await m.getByTestId('pitch-reply-next-text').inputValue()
  const laterDay = await m.locator('[data-testid="pitch-reply-day"][aria-pressed="true"]').getAttribute('data-days')
  check("P18c 390 반응 남기기 창 — 옆 넘침 0 · 누르는 것 40px 이상 · 저장 단추가 화면 안 · '보류' 는 '제안 다시 연락 — …' · 1달 뒤", (await overflowX(m)) <= 0 && hs.length >= 9 && hs.every((h) => h >= 40) && !!saveBox && saveBox.y + saveBox.height <= 844 && saveBox.x + saveBox.width <= 390 && laterText.startsWith('제안 다시 연락') && laterDay === '30', { hs, saveBox, laterText, laterDay })
  await shot(m, '6b-reply-sheet-390')
  await m.keyboard.press('Escape')
  await m.waitForTimeout(400)
  check('P18d 저장하지 않고 닫으면 아무것도 안 바뀐다', (await m.getByTestId('pitch-reply-sheet').count()) === 0 && (await m.evaluate(() => localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '')).length === before)
}
await mctx.close()

/* ---- 7. 개요 탭(기본 탭)의 [맞춤 진단서] 로 드려도 같은 길 ---- */
await page.goto(`${BASE}/ops/clients/${second}`, { waitUntil: 'networkidle' })
await page.waitForTimeout(700)
const foldLine = page.getByTestId('top-picks-line')
if (await foldLine.count()) await foldLine.click()
await page.getByTestId('top-picks-diagnosis').first().click()
await page.getByTestId('diagnosis-kakao').waitFor({ timeout: 8000 })
const note7 = flat(await page.getByTestId('diagnosis-given-note').innerText())
// 할 일을 못 넣으면(업무 일기 저장이 막힘) — 성공처럼 보이지 않는다: 드린 기록은 남고 '넣지 못했어요' 를 알린다 · 다시 누르면 이어서 들어간다
await page.evaluate(() => {
  const orig = Storage.prototype.setItem
  window.__origSetItem = orig
  Storage.prototype.setItem = function (k, v) {
    if (k === 'axmvp.v1.ops_journal_entries') throw new Error('시험: 업무 일기 저장 막음')
    return orig.call(this, k, v)
  }
})
await page.getByTestId('diagnosis-kakao').click()
await page.waitForTimeout(900)
const tFail = await toastText()
const fFail = (await follows()).filter((e) => (e.clientId ?? e.client_id) === second)
const givenFail = await page.evaluate((id) => (JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((x) => x.id === id)?.diagnosisGiven ?? []).length, second)
check("P18b 할 일 저장이 막히면 — 복사한 기록은 남고 \"'전달 · 반응 확인' 할 일은 넣지 못했어요\" 알림 · 할 일 0(성공으로 보이지 않음)", tFail.includes('복사한 기록도 남겼어요') && tFail.includes("'전달 · 반응 확인' 할 일은 넣지 못했어요") && !tFail.includes("을 할 일에 넣었어요") && fFail.length === 0 && givenFail === 1, { tFail, n: fFail.length, givenFail })
await page.evaluate(() => {
  Storage.prototype.setItem = window.__origSetItem
})
{
  // 예전에는 할 일이 없으면 조용히 '끝난 곳' 으로 내려갔다 — 이제는 '확인 기록이 없어요' 로 남는다
  const failLine = flat(await page.getByTestId('top-picks-pitch').first().innerText().catch(() => ''))
  check("P18c 할 일을 못 넣은 진단서 — 업체 화면 한 줄이 '오늘 진단서 요약 복사 — 전달 · 반응 확인 기록이 없어요'(조용히 끝난 것으로 보이지 않음)", failLine === '오늘 진단서 요약 복사 — 전달 · 반응 확인 기록이 없어요', failLine)
}
await page.waitForTimeout(4500) // 앞 알림이 사라진 뒤에 — 아래 '넣었어요' 알림만 읽게
await page.getByTestId('diagnosis-kakao').click()
await page.waitForTimeout(900)
const t7 = await toastText()
const f7 = (await follows()).filter((e) => (e.clientId ?? e.client_id) === second)
check("P19 개요 탭에서 드려도 — '3일 뒤 반응 확인' 안내 · 할 일 한 줄 · 알림(맞춤 추천 탭과 같은 훅)", !page.url().includes('tab=smart') && note7.includes("3일 뒤 '전달 · 반응 확인' 이 할 일에 들어가요") && f7.length === 1 && f7[0].completed !== true && (f7[0].dueDate ?? f7[0].due_date) === due && t7.includes(`${md(due)} '전달 · 반응 확인' 을 할 일에 넣었어요`), { url: page.url(), note7, f7: f7.length, t7 })
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
const line7 = flat(await page.getByTestId('top-picks-pitch').first().innerText().catch(() => ''))
check("P20 개요 탭에도 상태 한 줄 — '오늘 진단서 요약 복사 — ○/○ 에 전달 · 반응 확인'", line7 === `오늘 진단서 요약 복사 — ${md(due)} 에 전달 · 반응 확인`, line7)
await openToday()
const endRows = await rows()
const restEnd = flat(await page.getByTestId('today-picks-rest').innerText().catch(() => ''))
check("P21 오늘 — 개요에서 뽑은 업체도 '확인 날을 기다리는 곳' 으로 내려감(조용히 사라지지 않음)", !endRows.some((r) => r.id === second) && restEnd.includes('확인 날을 기다리는 곳 1'), { endRows, restEnd })

/* ---- 7b. D-974 확인 기록이 없는 진단서(이 기능 전에 뽑은 것) — 조용히 내리지 않고 줄에 올린다 · D-975 [반응 남기기] 로 끝 ---- */
{
  // target: 6일 전에 인쇄했고 확인 할 일이 하나도 없는 업체로 바꾼다(지금 판정 그대로 · 새 추천 없음)
  await page.evaluate((id) => {
    const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
    const r = cs.find((x) => x.id === id)
    const g = r.diagnosisGiven[0]
    r.diagnosisGiven = [{ ...g, how: 'print', at: new Date(Date.now() - 6 * 86400000).toISOString() }]
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
    const js = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').filter((e) => !((e.serviceKey ?? e.service_key) === 'pitch:follow' && (e.clientId ?? e.client_id) === id))
    localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(js))
  }, target)
  await openToday()
  const oldRows = await rows()
  const oldRow = oldRows.find((r) => r.id === target)
  check("P21b 확인 할 일이 없는 6일 전 진단서 — 줄에 올라온다('… 진단서 인쇄 · 6일째 — 전달 · 반응 확인 기록이 없어요' · [반응 남기기] · [기록 보기])", oldRow?.stage === 'follow' && /진단서 인쇄 · 6일째 — 전달 · 반응 확인 기록이 없어요/.test(oldRow.text) && oldRow.text.includes('반응 남기기') && oldRow.text.includes('기록 보기'), oldRows)
  await page.getByTestId('today-picks').scrollIntoViewIfNeeded()
  await shot(page.getByTestId('today-picks'), '7b-today-unchecked-1440')
  // 확인 할 일이 없던 진단서도 같은 창으로 — '보류' · 1달 뒤 다시 연락 · 저장을 빠르게 두 번 눌러도 메모 · 다음 할 일 · 확인한 기록이 한 줄씩
  await page.locator(`[data-testid="today-pick"][data-client="${target}"] [data-testid="today-pick-reply"]`).click()
  await page.getByTestId('pitch-reply-sheet').waitFor({ timeout: 8000 })
  await page.locator('[data-testid="pitch-reply-choice"][data-reply="later"]').click()
  await page.getByTestId('pitch-reply-save').dblclick()
  await page.waitForTimeout(1300)
  const tOld = await toastText()
  const fOld = (await follows()).filter((e) => (e.clientId ?? e.client_id) === target)
  const laterNotes = (await keyed('pitch:reply', target)).filter((e) => e.content.startsWith('맞춤 진단서 반응 — 보류'))
  const laterNext = (await keyed('pitch:next', target)).filter((e) => e.content.startsWith('제안 다시 연락'))
  const rowsAfterOld = await rows()
  const restOld = flat(await page.getByTestId('today-picks-rest').innerText().catch(() => ''))
  check("P21c '보류'(저장 빠르게 두 번) — 확인한 기록으로 끝낸 할 일 한 줄 · 반응 메모 한 줄 · '제안 다시 연락' 할 일 한 줄(1달 뒤) · 줄에서 내려가 '확인을 마친 곳' 으로", fOld.length === 1 && fOld[0].completed === true && !!(fOld[0].completedAt ?? fOld[0].completed_at) && /^맞춤 진단서 전달 · 반응 확인/.test(fOld[0].content) && laterNotes.length === 1 && laterNext.length === 1 && (laterNext[0].dueDate ?? laterNext[0].due_date) === addDays(today, 30) && tOld.includes(`반응을 기록했어요 — 보류 · ${md(addDays(today, 30))} 할 일에 넣었어요`) && !rowsAfterOld.some((r) => r.id === target) && restOld.includes('확인을 마친 곳 1'), { tOld, restOld, fOld: fOld.map((e) => [e.completed, e.content]), n: laterNotes.length, x: laterNext.map((e) => e.dueDate) })
  // '아직 전달 전' — 확인한 것으로 적지 않는다: 메모 0 · 확인 할 일이 3일 뒤로(없으면 새로) · 줄에서는 '확인 날을 기다리는 곳' 으로
  await page.evaluate((id) => {
    const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
    const r = cs.find((x) => x.id === id)
    r.diagnosisGiven = [{ ...r.diagnosisGiven[0], at: new Date(Date.now() - 2 * 86400000).toISOString() }]
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
    const js = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').filter((e) => !((e.serviceKey ?? e.service_key) === 'pitch:follow' && (e.clientId ?? e.client_id) === id))
    localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(js))
  }, target)
  await openToday()
  const notesBefore = (await keyed('pitch:reply', target)).length
  await page.locator(`[data-testid="today-pick"][data-client="${target}"] [data-testid="today-pick-reply"]`).click()
  await page.getByTestId('pitch-reply-sheet').waitFor({ timeout: 8000 })
  await page.locator('[data-testid="pitch-reply-choice"][data-reply="unsent"]').click()
  const unsentHint = flat(await page.getByTestId('pitch-reply-hint').innerText())
  const unsentUi = { memo: await page.getByTestId('pitch-reply-memo').count(), text: await page.getByTestId('pitch-reply-next-text').count(), none: await page.getByTestId('pitch-reply-day-none').count(), day: await page.locator('[data-testid="pitch-reply-day"][aria-pressed="true"]').getAttribute('data-days'), save: flat(await page.getByTestId('pitch-reply-save').innerText()) }
  await page.getByTestId('pitch-reply-save').click()
  await page.waitForTimeout(1100)
  const tUn = await toastText()
  const fUn = (await follows()).filter((e) => (e.clientId ?? e.client_id) === target)
  const rowsUn = await rows()
  const restUn = flat(await page.getByTestId('today-picks-rest').innerText().catch(() => ''))
  check("P21e '아직 전달 전' — 창: '확인한 것으로 적지 않아요' · 들은 말 · 다음 할 일 칸 없음 · 3일 뒤 · [확인 날 옮기기]", unsentHint.includes('확인한 것으로 적지 않아요') && unsentUi.memo === 0 && unsentUi.text === 0 && unsentUi.none === 0 && unsentUi.day === '3' && unsentUi.save === '확인 날 옮기기', { unsentHint, unsentUi })
  check("P21f 저장 — 반응 메모 0 · 확인 할 일이 3일 뒤로 한 줄(열린 채 · 확인함 아님) · 알림 '확인 날을 ○/○ 로 옮겼어요 — 확인한 것으로는 적지 않았어요' · 줄에서 '확인 날을 기다리는 곳' 으로", (await keyed('pitch:reply', target)).length === notesBefore && fUn.length === 1 && fUn[0].completed !== true && (fUn[0].dueDate ?? fUn[0].due_date) === addDays(today, 3) && tUn.includes(`확인 날을 ${md(addDays(today, 3))} 로 옮겼어요 — 확인한 것으로는 적지 않았어요`) && !rowsUn.some((r) => r.id === target) && restUn.includes('확인 날을 기다리는 곳'), { tUn, restUn, fUn: fUn.map((e) => [e.completed, e.dueDate]) })
  // 확인 날을 기다리는 동안 고객이 먼저 답했다 — 업체 화면 상태 줄 옆 [반응 남기기] 로 바로: '필요 없음' 은 다음 할 일이 없다
  await page.goto(`${BASE}/ops/clients/${target}?tab=smart`, { waitUntil: 'networkidle' })
  await page.getByTestId('top-picks-reply').waitFor({ timeout: 10000 }).catch(() => {})
  const nextBefore = (await keyed('pitch:next', target)).length
  await page.getByTestId('top-picks-reply').click()
  await page.getByTestId('pitch-reply-sheet').waitFor({ timeout: 8000 })
  await page.locator('[data-testid="pitch-reply-choice"][data-reply="no"]').click()
  const noNext = await page.getByTestId('pitch-reply-next').count()
  await page.getByTestId('pitch-reply-save').click()
  await page.waitForTimeout(1100)
  const tNo = await toastText()
  const lineNo = flat(await page.getByTestId('top-picks-pitch').innerText().catch(() => ''))
  const fNo = (await follows()).filter((e) => (e.clientId ?? e.client_id) === target)
  // D-983 상태 줄 끝에 이미 '· 필요 없음' 이 보이고 들은 말이 없으면 '지난 반응' 줄을 겹쳐 그리지 않는다
  check("P21i 들은 말 없는 반응은 상태 줄과 겹쳐 그리지 않음('지난 반응' 줄 0)", (await page.getByTestId('top-picks-last-reply').count()) === 0)
  check("P21g 업체 화면 [반응 남기기](확인 날 전) → '필요 없음' — 다음 할 일 칸 없음 · 다음 할 일 0줄 더 · 확인 할 일 끝 · 줄 '… 전달 · 반응 확인함 · 필요 없음 — …' · 단추 사라짐", noNext === 0 && (await keyed('pitch:next', target)).length === nextBefore && fNo.length === 1 && fNo[0].completed === true && tNo.includes('반응을 기록했어요 — 필요 없음') && !tNo.includes('할 일에 넣었어요') && /진단서 전달 · 반응 확인함 · 필요 없음 — 그 뒤 새로 제안할 것 없음$/.test(lineNo) && (await page.getByTestId('top-picks-reply').count()) === 0, { tNo, lineNo, noNext })
  // 독립 검토: 다음 할 일 글을 비우고 저장하면 할 일은 안 생기는데 알림은 '할 일에 넣었어요' 라고 했다 — 비우면 넣지 않고 그렇게 알린다
  {
    await page.evaluate((id) => {
      const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
      const r = cs.find((x) => x.id === id)
      r.diagnosisGiven = [{ ...r.diagnosisGiven[0], at: new Date(Date.now() - 86400000).toISOString() }]
      localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
      const js = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').filter((e) => !((e.serviceKey ?? e.service_key) === 'pitch:follow' && (e.clientId ?? e.client_id) === id))
      localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(js))
    }, target)
    await page.goto(`${BASE}/ops/clients/${target}?tab=smart`, { waitUntil: 'networkidle' })
    await page.getByTestId('top-picks-reply').waitFor({ timeout: 10000 }).catch(() => {})
    const nextBefore2 = (await keyed('pitch:next', target)).length
    const recPre = await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((x) => x.id === id), target)
    await page.getByTestId('top-picks-reply').click()
    await page.getByTestId('pitch-reply-sheet').waitFor({ timeout: 8000 })
    await page.locator('[data-testid="pitch-reply-choice"][data-reply="yes"]').click()
    await page.getByTestId('pitch-reply-next-text').fill('고쳐 적은 다음 할 일')
    await page.locator('[data-testid="pitch-reply-choice"][data-reply="yes"]').click()
    const kept = await page.getByTestId('pitch-reply-next-text').inputValue()
    await page.getByTestId('pitch-reply-next-text').fill('   ')
    await page.getByTestId('pitch-reply-save').click()
    await page.waitForTimeout(1100)
    const tEmpty = await toastText()
    check("P21h 같은 반응을 다시 눌러도 고쳐 적은 다음 할 일이 그대로 · 글을 비우고 저장하면 다음 할 일 0줄 더 · 알림에 '할 일에 넣었어요' 없음", kept === '고쳐 적은 다음 할 일' && (await keyed('pitch:next', target)).length === nextBefore2 && tEmpty.includes('반응을 기록했어요 — 관심 있음') && !tEmpty.includes('할 일에 넣었어요'), { kept, tEmpty })
    // D-984 '관심 있음' 을 남기면 이어 하기 창 — 계약 중인 업체는 업무로 시작(계약 완료 창과 같은 목록 · 고른 것만 '진행 중') · 서류 요청 문구
    const yesSheet = page.getByTestId('pitch-yes-sheet')
    await yesSheet.waitFor({ timeout: 5000 }).catch(() => {})
    const recBefore = await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((x) => x.id === id), target)
    const contractedNow = recBefore.status !== 'waiting' && recBefore.status !== 'completed'
    const chips = await page.getByTestId('pitch-yes-service').evaluateAll((els) => els.map((e) => ({ key: e.getAttribute('data-key'), on: e.getAttribute('aria-pressed') === 'true', label: e.textContent?.trim() })))
    const notStarted = Object.entries(recBefore.services).filter(([, v]) => v.status === 'not_started').map(([k]) => k)
    const untouched = Object.keys(recPre.services).every((k) => recBefore.services[k]?.status === recPre.services[k].status && recBefore.services[k]?.nextStep === recPre.services[k].nextStep)
    check("P24 '관심 있음' 저장 뒤 이어 하기 창 — 계약 중인 업체 · 시작 전인 업무만 칩(시작한 업무 0) · 고르기 전 업무 칸 아무것도 안 바뀜", (await yesSheet.count()) === 1 && contractedNow && chips.length > 0 && chips.every((c) => notStarted.includes(c.key)) && untouched, { contractedNow, chips, notStarted, untouched })
    const policyChip = chips.find((c) => c.key === 'policyFund')
    const pitchedPolicy = (recBefore.diagnosisGiven?.[0]?.lines ?? []).some((l) => l.pick && l.label === '정책자금')
    check("P24b 제안한 이름이 그대로 맞는 칸만 미리 고름(정책자금 → 정책자금) · 다른 칸은 고르지 않음", (!policyChip || policyChip.on === pitchedPolicy) && chips.filter((c) => c.on).every((c) => c.key === 'policyFund'), { chips, pitchedPolicy })
    await shot(page, 'p24-yes-sheet')
    // 하나도 안 골랐으면 첫 칩을 고른다
    const want = chips.find((c) => c.on)?.key ?? chips[0].key
    if (!chips.some((c) => c.on)) await page.locator(`[data-testid="pitch-yes-service"][data-key="${want}"]`).click()
    const startLabel = flat(await page.getByTestId('pitch-yes-start').innerText())
    // 저장이 한 번 실패하면 — 창은 열린 채 · 칩 그대로 · 저장된 칸 그대로 · 다시 누르면 실제로 저장된다('이미 시작' 으로 닫히지 않는다)
    await page.evaluate(() => {
      window.__pitchSet = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, v) {
        if (k === 'axmvp.v1.operations_clients') throw new DOMException('가득 참', 'QuotaExceededError')
        return window.__pitchSet.call(this, k, v)
      }
    })
    await page.getByTestId('pitch-yes-start').click()
    await page.waitForTimeout(900)
    const tFail = await toastText()
    const failChips = await page.getByTestId('pitch-yes-service').evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))
    await page.evaluate(() => {
      Storage.prototype.setItem = window.__pitchSet
    })
    await page.waitForTimeout(600)
    const recFail = await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((x) => x.id === id), target)
    check("P24e 저장이 실패하면 창은 열린 채 · 칩 그대로 · 저장된 업무 칸 그대로(시작 전) · '시작했어요' 라고 말하지 않음", (await yesSheet.count()) === 1 && failChips.join() === chips.map((c) => c.key).join() && recFail.services[want].status === 'not_started' && !tFail.includes('시작했어요') && (await page.getByTestId('pitch-yes-start').isEnabled()), { tFail, failChips, st: recFail.services[want].status })
    await page.getByTestId('pitch-yes-start').click()
    await page.waitForTimeout(900)
    const tStart = await toastText()
    const recAfter = await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((x) => x.id === id), target)
    const others = Object.keys(recBefore.services).filter((k) => k !== want).every((k) => recAfter.services[k].status === recBefore.services[k].status)
    check("P24c [업무 1개 시작] → 그 칸만 '진행 중' · 비어 있던 다음 단계 = '진행 준비 — 서류 · 일정 잡기' · 다른 칸 그대로 · 알림 '… 업무를 진행 중으로 시작했어요' · 창 닫힘", startLabel === '업무 1개 시작' && recAfter.services[want].status === 'in_progress' && (recBefore.services[want].nextStep.trim() ? recAfter.services[want].nextStep === recBefore.services[want].nextStep : recAfter.services[want].nextStep === '진행 준비 — 서류 · 일정 잡기') && others && tStart.includes("업무를 '진행 중' 으로 시작했어요") && (await yesSheet.count()) === 0, { startLabel, want, st: recAfter.services[want], tStart })
    const act0 = (recAfter.activity ?? [])[0]
    check("P24d 업무 탭 활동 기록 맨 위에 그 업무의 상태 바뀜 한 줄('… → 진행 중' — 업무 탭과 같은 저장 길)", !!act0 && act0.kind === 'service_status' && act0.serviceKey === want && act0.text.endsWith('→ 진행 중') && (recAfter.activity ?? []).filter((a) => a.kind === 'service_status' && a.serviceKey === want && !(recPre.activity ?? []).some((p) => p.id === a.id)).length === 1, act0)
  }
  // D-990 계약 전(잠재고객)에서 '관심 있음' — 이어 하기 창 '계약으로': 지금 영업 단계 · [다음 단계로 옮기기] 한 번 · [계약 완료 창 열기]
  {
    const snap = await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((x) => x.id === id), target)
    const asProspect = (stage) => page.evaluate(([id, st]) => {
      const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
      const r = cs.find((x) => x.id === id)
      r.status = 'waiting'
      r.sales = { ...(r.sales ?? { source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [], picks: [] }), stage: st, movedAt: new Date(Date.now() - 3 * 86400000).toISOString() }
      r.diagnosisGiven = [{ ...r.diagnosisGiven[0], at: new Date(Date.now() - 86400000).toISOString() }]
      localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
      const js = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').filter((e) => !((e.serviceKey ?? e.service_key) === 'pitch:follow' && (e.clientId ?? e.client_id) === id))
      localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(js))
    }, [target, stage])
    const replyYes = async () => {
      await page.goto(`${BASE}/ops/clients/${target}?tab=smart`, { waitUntil: 'networkidle' })
      await page.getByTestId('top-picks-reply').waitFor({ timeout: 10000 }).catch(() => {})
      await page.getByTestId('top-picks-reply').click()
      await page.getByTestId('pitch-reply-sheet').waitFor({ timeout: 8000 })
      await page.locator('[data-testid="pitch-reply-choice"][data-reply="yes"]').click()
      await page.getByTestId('pitch-reply-save').click()
      await page.getByTestId('pitch-yes-sheet').waitFor({ timeout: 6000 }).catch(() => {})
    }
    await asProspect('m1done')
    await replyYes()
    const ys = page.getByTestId('pitch-yes-sheet')
    const nowLine = flat(await page.getByTestId('pitch-yes-sales-now').innerText().catch(() => ''))
    const advLabel = flat(await page.getByTestId('pitch-yes-advance').innerText().catch(() => ''))
    check("P25 계약 전 업체 '관심 있음' → 이어 하기 창 '계약으로' — '영업 단계 지금 '1차 미팅 완료'' · ['2차 미팅'으로 옮기기] · [계약 완료 창 열기] · 업무 칩 · 업무 시작 단추 0", (await ys.count()) === 1 && nowLine === "영업 단계 지금 '1차 미팅 완료'" && advLabel === "'2차 미팅'으로 옮기기" && (await page.getByTestId('pitch-yes-open-close').count()) === 1 && (await page.getByTestId('pitch-yes-service').count()) === 0 && (await page.getByTestId('pitch-yes-start').count()) === 0, { nowLine, advLabel })
    await shot(ys, '7c-yes-prospect-1440')
    await page.getByTestId('pitch-yes-advance').click()
    await page.waitForTimeout(900)
    const tAdv = await toastText()
    const recAdv = await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((x) => x.id === id), target)
    check("P25b ['2차 미팅'으로 옮기기] → 영업 단계 2차 미팅 · 이력 한 줄 · 활동 '영업 단계 1차 미팅 완료 → 2차 미팅' · 계약 상태 그대로(계약 전) · 알림 · 창 닫힘", recAdv.sales.stage === 'm2' && recAdv.status === 'waiting' && recAdv.sales.history.at(-1)?.to === 'm2' && (recAdv.activity ?? []).some((a) => a.text === '영업 단계 1차 미팅 완료 → 2차 미팅') && tAdv.includes("영업 단계를 '2차 미팅'으로 옮겼어요") && (await ys.count()) === 0, { st: recAdv.sales.stage, tAdv })
    // 클로징 단계면 옮길 단계가 없다(계약은 계약 완료 창에서) — [계약 완료 창 열기] → 영업 관리의 그 업체 계약 완료 창
    await asProspect('closing')
    await replyYes()
    const nowClosing = flat(await page.getByTestId('pitch-yes-sales-now').innerText().catch(() => ''))
    check("P25c 3차 클로징 업체 — 옮기기 단추 없음 · [계약 완료 창 열기] 만", /^영업 단계 지금 '\d차 클로징'$/.test(nowClosing) && (await page.getByTestId('pitch-yes-advance').count()) === 0 && (await page.getByTestId('pitch-yes-open-close').count()) === 1, nowClosing)
    await page.getByTestId('pitch-yes-open-close').click()
    const closeOpen = await page.getByTestId('contract-close').waitFor({ timeout: 10000 }).then(() => true).catch(() => false)
    const closeText = flat(await page.getByRole('dialog').filter({ has: page.getByTestId('contract-close') }).innerText().catch(() => ''))
    check('P25d [계약 완료 창 열기] → 영업 관리 · 그 업체 계약 완료 창이 열림(주소 값은 지움 · 계약은 아직 아님)', closeOpen && page.url().includes('/sales/board') && !page.url().includes('close=') && closeText.includes('새벽정밀') && closeText.includes('계약 완료') && (await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((x) => x.id === id).status, target)) === 'waiting', { url: page.url(), closeText: closeText.slice(0, 80) })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    // 보류한 잠재고객은 계약으로 잇지 않는다(영업 보드에서 다시 연다) — '계약으로' 칸 0
    await asProspect('hold')
    await replyYes()
    check("P25e 보류(장기관리) 잠재고객의 '관심 있음' — '계약으로' 칸 · 옮기기 · 계약 완료 창 단추 0", (await page.getByTestId('pitch-yes-sales').count()) === 0 && (await page.getByTestId('pitch-yes-advance').count()) === 0 && (await page.getByTestId('pitch-yes-open-close').count()) === 0)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    // 뒤 시험이 예전 그대로의 업체로 보게 — 이 블록 전의 업체 기록으로 되돌린다(시험 자료)
    await page.evaluate(([id, rec]) => {
      const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
      localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs.map((x) => (x.id === id ? rec : x))))
    }, [target, snap])
  }
  // 한 달이 넘은 확인 기록 없는 진단서 — 줄에서는 내리되 '확인을 마친 곳' 이 아니라 따로 센다
  await page.evaluate((id) => {
    const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
    const r = cs.find((x) => x.id === id)
    r.diagnosisGiven = [{ ...r.diagnosisGiven[0], at: new Date(Date.now() - 45 * 86400000).toISOString() }]
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
    const js = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').filter((e) => !((e.serviceKey ?? e.service_key) === 'pitch:follow' && (e.clientId ?? e.client_id) === id))
    localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(js))
  }, target)
  await openToday()
  const staleRows = await rows()
  const restStale = flat(await page.getByTestId('today-picks-rest').innerText().catch(() => ''))
  check("P21d 확인 기록 없이 한 달 넘은 진단서 — 줄에서 내리되 '확인 기록 없이 한 달 넘은 곳 1'(확인을 마친 곳으로 세지 않음)", !staleRows.some((r) => r.id === target) && restStale.includes('확인 기록 없이 한 달 넘은 곳 1') && !restStale.includes('확인을 마친 곳'), { restStale })
}

/* ---- 8. D-972 뽑은 진단서가 고객 보고서 초안 '끝낸 일' 에(담당자가 켜고 끄는 줄 · 발행은 사람이) ---- */
await page.goto(`${BASE}/ops/clients/${second}?tab=portal`, { waitUntil: 'networkidle' })
await page.getByTestId('portal-reports').waitFor({ timeout: 10000 })
await page.getByTestId('report-create').click()
await page.getByTestId('report-sheet').waitFor()
await page.getByTestId('report-make-draft').click()
await page.waitForFunction(() => document.querySelector('[data-testid="report-sheet"]')?.getAttribute('data-step') === 'edit')
const doneLines = await page.locator('[data-testid="report-section"][data-key="done"] [data-testid="report-line"]').evaluateAll((els) =>
  els.map((e) => ({ text: e.querySelector('[data-testid="report-line-text"]')?.value ?? '', on: e.getAttribute('data-on') === '1', hint: e.querySelector('[data-testid="report-line-confirm"]')?.textContent?.trim() ?? '' })),
)
const doneTexts = doneLines.map((l) => l.text)
const diagLine = doneLines.filter((l) => l.text.startsWith('맞춤 진단서 전달'))
check("P22 보고서 초안 '끝낸 일' — '맞춤 진단서 전달 — 먼저 살펴볼 것: …' 한 줄(판정 말 · 금액 없음)", diagLine.length === 1 && /^맞춤 진단서 전달( — 먼저 살펴볼 것: .+)?$/.test(diagLine[0].text) && !/가능성|검토해|\d\s*(?:만|억)?\s*원/.test(diagLine[0].text), doneTexts)
// D-974 인쇄 · 복사만으로 고객 보고서에 '전달' 이라고 나가지 않는다 — 그 줄은 꺼 둔 채 · '드렸으면 켜기' 표시(담당자가 실제로 드렸으면 켠다)
const lineCount0 = Number((flat(await page.getByTestId('report-line-count').innerText().catch(() => '')).match(/(\d+)개/) ?? [])[1] ?? -1)
check("P22b 그 줄은 꺼 둔 채 · '드렸으면 켜기' 표시 — 켜기 전에는 고객에게 가는 줄 수에 들어가지 않는다", diagLine[0]?.on === false && diagLine[0]?.hint === '드렸으면 켜기' && lineCount0 === doneLines.filter((l) => l.on).length + (await page.locator('[data-testid="report-section"]:not([data-key="done"]) [data-testid="report-line"][data-on="1"]').count()), { diagLine, lineCount0 })
await shot(page.locator('[data-testid="report-section"][data-key="done"]'), '8-report-draft-1440')
await page.locator('[data-testid="report-section"][data-key="done"] [data-testid="report-line"]').filter({ has: page.getByTestId('report-line-confirm') }).getByTestId('report-line-on').check()
await page.waitForTimeout(300)
const lineCount1 = Number((flat(await page.getByTestId('report-line-count').innerText().catch(() => '')).match(/(\d+)개/) ?? [])[1] ?? -1)
check('P22c 담당자가 켜면 — 고객에게 가는 줄이 하나 늘고 표시가 사라진다', lineCount1 === lineCount0 + 1 && (await page.getByTestId('report-line-confirm').count()) === 0, { lineCount0, lineCount1 })
const reportsBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.portal_reports') || '[]').length)
check('P23 초안을 열어 본 것만으로는 발행 0(공유는 사람이 눌러야)', reportsBefore === 0, reportsBefore)
await page.keyboard.press('Escape')

/* ---- 9. D-999 곧 넘는 문턱 — 업력 7년이 50일 뒤인 업체: 오늘 줄 '왜 지금' · 맞춤 추천 정책자금 카드 같은 값 ---- */
{
  const ctx9 = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const p9 = await ctx9.newPage()
  p9.on('pageerror', (e) => errors.push(String(e)))
  await p9.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await p9.evaluate(seedScript())
  const today9 = await p9.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  // 7년 되는 날 = 오늘 + 50일 → 설립일 = 그날의 7년 전
  const cliffDay = addDays(today9, 50)
  const est = `${Number(cliffDay.slice(0, 4)) - 7}${cliffDay.slice(4)}`
  await p9.evaluate((est) => {
    const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
    const h = all.find((x) => x.id === 'cli_hansol')
    const c = JSON.parse(JSON.stringify(h))
    c.id = 'cli_cliff'
    c.companyName = '문턱정밀(주)'
    c.businessNumber = ''
    c.corporateNumber = ''
    c.establishedAt = est
    if (c.factValues && typeof c.factValues === 'object') c.factValues.establishedAt = est
    delete c.diagnosisGiven
    all.push(c)
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(all))
  }, est)
  await openToday(p9)
  const r9 = await rows(p9)
  const cliffRow = r9.find((r) => r.id === 'cli_cliff')
  const label = cliffDay.slice(0, 4) === today9.slice(0, 4) ? md(cliffDay) : `${cliffDay.slice(0, 4)}.${Number(cliffDay.slice(5, 7))}.${Number(cliffDay.slice(8, 10))}`
  check(`P24 D-999 업력 7년이 50일 뒤인 업체 — 오늘 줄 '아직 제안 전 · ${label} 업력 7년 — 그 전에 … 볼 때'(문턱이 지난 한솔테크는 없음)`,
    !!cliffRow && cliffRow.stage === 'new' && (cliffRow.text.includes(`아직 제안 전 · ${label} 업력 7년 — 그 전에 `) && / 볼 때/.test(cliffRow.text) || (/아직 제안 전 · 중진공 \S+ 신청 /.test(cliffRow.text) && cliffRow.text.includes(` · ${label} 업력 7년 되기 전`))) && !(r9.find((r) => r.id === 'cli_hansol')?.text ?? '').includes('업력'), { r9, est })
  // D-1002 이미 진단서를 드리고 반응까지 확인한 업체라도 — 문턱이 두 달 안이면 다시 줄 맨 앞('다시 드릴 때')
  await p9.evaluate((today) => {
    const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
    const c = all.find((x) => x.id === 'cli_cliff')
    // 문턱이 두 달 창에 들어오기 전(70일 전)에 드린 진단서 — 문턱 때문에 다시 올린다(창 안에서 다시 드렸으면 올리지 않는다 · 단위 시험)
    const at = new Date(Date.now() - 70 * 86400000).toISOString()
    c.diagnosisGiven = [{ id: 'dg_cliff', at, how: 'print', lines: [{ key: 'policy-funding', label: '정책자금', tone: 'maybe', pick: true }], requests: [] }]
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(all))
    const js = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
    js.push({ id: 'j_cliff_follow', entryDate: today, entryType: 'follow_up', serviceKey: 'pitch:follow', content: '문턱정밀(주) 맞춤 진단서 전달 · 반응 확인', clientId: 'cli_cliff', dueDate: today, completed: true, completedAt: new Date(Date.now() - 2 * 86400000).toISOString() })
    localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(js))
  }, today9)
  await openToday(p9)
  const r9b = await rows(p9)
  const again = r9b.find((r) => r.id === 'cli_cliff')
  check(`P24b D-1002 진단서 · 반응 확인까지 마친 업체도 문턱이 두 달 안이면 맨 앞 '다시 드릴 때' — '… 진단서 전달 · 반응 확인함 — ${label} 업력 7년 — 그 전에 …'`,
    !!again && again.stage === 'fresh' && r9b[0]?.id === 'cli_cliff' && again.text.includes('진단서 전달 · 반응 확인함 — ') && again.text.includes(`${label} 업력 7년 — 그 전에 `), r9b)
  await p9.goto(`${BASE}/ops/clients/cli_cliff?tab=smart`, { waitUntil: 'networkidle' })
  await p9.waitForTimeout(1200)
  const body9 = flat(await p9.locator('main').innerText())
  check(`P25 D-999 맞춤 추천 정책자금 카드 — '${label} 업력 7년 — 그 뒤엔 … 후보에서 빠져요'`, body9.includes(`${label} 업력 7년 — 그 뒤엔 `) && body9.includes('후보에서 빠져요'), body9.slice(0, 400))
  // D-1000 창업 3년 특례가 60일 뒤 끝나는 업체(연구소 없음) — 맞춤 추천 연구소 카드 '…까지 창업 3년 — 그 뒤엔 … 연구전담요원 3명(지금 2명)'
  const labEnd = addDays(today9, 60)
  const labEst = `${Number(labEnd.slice(0, 4)) - 3}${labEnd.slice(4)}`
  await p9.evaluate((est) => {
    const all = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
    const c = JSON.parse(JSON.stringify(all.find((x) => x.id === 'cli_cliff')))
    c.id = 'cli_labsoon'
    c.companyName = '특례기술(주)'
    c.establishedAt = est
    if (c.factValues && typeof c.factValues === 'object') c.factValues.establishedAt = est
    all.push(c)
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(all))
  }, labEst)
  await p9.goto(`${BASE}/ops/clients/cli_labsoon?tab=smart`, { waitUntil: 'networkidle' })
  await p9.waitForTimeout(1200)
  const labLabel = labEnd.slice(0, 4) === today9.slice(0, 4) ? md(labEnd) : `${labEnd.slice(0, 4)}.${Number(labEnd.slice(5, 7))}.${Number(labEnd.slice(8, 10))}`
  const body10 = flat(await p9.locator('main').innerText())
  check(`P27 D-1000 연구소 카드 — '${labLabel}까지 창업 3년 — 그 뒤엔 … 연구전담요원 3명(지금 2명)'(연구소가 있거나 규모가 중기업이면 없음)`, body10.includes(`${labLabel}까지 창업 3년 — 그 뒤엔 `) && body10.includes('연구전담요원 3명(지금 2명)'), body10.slice(0, 500))
  await p9.setViewportSize({ width: 390, height: 844 })
  await openToday(p9)
  check('P26 D-999 390 — 오늘 줄 넘침 0', (await overflowX(p9)) <= 1, await overflowX(p9))
  await shot(p9.getByTestId('today-picks'), '9-cliff-390')
  await ctx9.close()
}

check('화면 오류(pageerror) 0', errors.length === 0, errors.slice(0, 3))
await browser.close()
console.log(`\n제안 → 후속 흐름: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
