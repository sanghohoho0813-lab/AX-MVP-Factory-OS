/**
 * qa:offer — D-1011 영업 화면에서 고객에게 나간 제안 → 3일 뒤 '영업 제안 반응 확인' → [반응 남기기] → 계약으로(연습 모드 · 견본 자료 · AI 0 · 외부 발송 0).
 *
 *   상품 · 제안: '제안서 작성' 저장 = 할 일 0 → '견적 전달' 저장 = 할 일 한 줄(3일 뒤 · 상품 이름 · 금액 0) · 같은 저장 두 번 = 한 줄
 *     → 상품을 더해 다시 저장 = 그 줄의 글만 · 오늘 '먼저 제안할 것' 이 '아직 제안 전' 이라고 하지 않음
 *     → 기한이 되면 오늘 할 일 → [반응 남기기](무엇을 제안했는지 · 관심 있음) → 반응 메모 · 다음 할 일 · 확인 끝 → 계약으로 잇는 창(다음 단계 · 계약 완료 창)
 *     → 들은 반응에 맞춰 상태만 '계약 예정' 으로 = 다음 연락이 잡혀 있어 겹쳐 넣지 않음 → 상품을 바꾸면 다시 넣음 → 계약 완료 = 열린 확인 할 일 끝
 *   390: 반응 창 넘침 0 · 단추 40px.
 */
import { chromium } from 'playwright'
import path from 'node:path'
import fs from 'node:fs'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.env.OFFER_SHOTS ?? ''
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

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', deviceScaleFactor: SHOTS ? 2 : 1 })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const today = await page.evaluate(() => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
})
const addDays = (day, n) => new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10) + n)).toISOString().slice(0, 10)
const md = (day) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`
const ID = 'cli_offer'
await page.evaluate(({ id }) => {
  const k = 'axmvp.v1.operations_clients'
  const list = JSON.parse(localStorage.getItem(k) ?? '[]')
  const h = list.find((x) => x.id === 'cli_hansol')
  const now = new Date().toISOString()
  list.push({
    ...JSON.parse(JSON.stringify(h)), id, companyName: '제안정밀(주)', businessNumber: '', corporateNumber: '', status: 'waiting', nextAction: '', nextActionDueDate: '', diagnosisGiven: [], fees: [], contract: undefined,
    sales: { stage: 'm2', source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, history: [{ at: now, from: null, to: 'm2' }], movedAt: now },
  })
  localStorage.setItem(k, JSON.stringify(list))
}, { id: ID })

const journal = (key) => page.evaluate(({ id, key }) => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').filter((e) => (e.clientId ?? e.client_id) === id && (e.serviceKey ?? e.service_key) === key).map((e) => ({ type: e.entryType, content: e.content, due: e.dueDate, done: e.completed })), { id: ID, key })
const record = () => page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === id), ID)
const openOffer = async () => {
  await page.goto(`${BASE}/sales/proposal?client=${ID}`, { waitUntil: 'networkidle' })
  await page.getByTestId('recommended').waitFor({ timeout: 10000 })
}
const saveAs = async (status) => {
  await page.getByLabel('제안 상태').selectOption(status)
  await page.getByRole('button', { name: '제안 저장' }).click()
  await page.waitForTimeout(700)
}
const toastText = async () => flat(await page.locator('[role="status"], [role="alert"]').allInnerTexts().then((x) => x.join(' ')).catch(() => ''))

await openOffer()
if ((await page.getByTestId('recommended').getByRole('button', { pressed: true }).count()) === 0) await page.getByTestId('recommended').getByRole('button').first().click()
await saveAs('제안서 작성')
check("O1 '제안서 작성' 으로 저장 — 아직 우리 쪽 일이라 확인 할 일 0", (await journal('pitch:offer')).length === 0 && (await record()).sales.proposal?.status === '제안서 작성')
await saveAs('견적 전달')
const t2 = await toastText()
const j2 = await journal('pitch:offer')
const names = (await record()).sales.proposal.packages
check(`O2 '견적 전달' 로 저장 — 할 일 한 줄(${md(addDays(today, 3))} · 상품 이름 · 금액 0) · 알림에도`, j2.length === 1 && j2[0].due === addDays(today, 3) && j2[0].content.startsWith('영업 제안 반응 확인 — 제안: ') && j2[0].content.includes(names[0]) && !/\d+\s*만|원/.test(j2[0].content) && t2.includes(`${md(addDays(today, 3))} '영업 제안 반응 확인'`), { j2, t2 })
await page.getByRole('button', { name: '제안 저장' }).click()
await page.waitForTimeout(500)
check('O3 같은 제안을 또 저장해도 한 줄', (await journal('pitch:offer')).length === 1)
// 상품을 하나 더해 다시
await page.getByTestId('recommended').getByRole('button', { pressed: false }).first().click().catch(() => {})
await saveAs('견적 전달')
const j4 = await journal('pitch:offer')
const n4 = (await record()).sales.proposal.packages
check('O4 상품을 바꿔 다시 저장 — 새 줄이 아니라 그 줄의 글이 바뀜', j4.length === 1 && (n4.length === names.length || j4[0].content !== j2[0].content), { j4, n4 })

// 사람이 옮겨 둔 확인 날 · 상태만 고친 저장
const setDue = (day) => page.evaluate(({ id, day }) => {
  const all = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
  for (const e of all) if (e.clientId === id && e.serviceKey === 'pitch:offer' && !e.completed) e.dueDate = day
  localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(all))
}, { id: ID, day })
await setDue(addDays(today, 16))
await openOffer()
await saveAs('검토 중')
check("O4b 상태만 '검토 중' 으로 고쳐 저장 — 사람이 옮겨 둔 확인 날을 건드리지 않고 한 줄 그대로", (await journal('pitch:offer')).length === 1 && (await journal('pitch:offer'))[0].due === addDays(today, 16), await journal('pitch:offer'))
await saveAs('견적 전달')
check('O4c 견적을 건넸으면(견적 전달) 그날부터 다시 3일', (await journal('pitch:offer')).length === 1 && (await journal('pitch:offer'))[0].due === addDays(today, 3), await journal('pitch:offer'))
// 할 일 넣기에 실패했던 제안(또는 이 기능 전에 저장한 제안) — 그대로 다시 저장하면 넣는다
await page.evaluate((id) => localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').filter((e) => !(e.clientId === id && e.serviceKey === 'pitch:offer')))), ID)
await openOffer()
await page.getByRole('button', { name: '제안 저장' }).click()
await page.waitForTimeout(700)
check('O4d 확인 할 일이 없는 제안을 바뀐 것 없이 다시 저장 — 그때 넣는다', (await journal('pitch:offer')).length === 1, await journal('pitch:offer'))
// 영업 보드에서 보류로 → 끝 · [되돌리기] → 다시
await page.goto(`${BASE}/sales/board`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
const mover = page.getByLabel(/제안정밀.*(단계|옮기)/).first()
if ((await mover.count()) > 0) {
  await mover.selectOption('hold')
  await page.getByTestId('stop-skip').click() // D-1118 왜 멈췄는지 — 건너뛰기
  await page.waitForTimeout(700)
  const held = await journal('pitch:offer')
  await page.getByRole('button', { name: '되돌리기' }).click()
  await page.waitForTimeout(900)
  const back = await journal('pitch:offer')
  check("O4e 영업 보드에서 '보류' 로 옮기면 확인 할 일도 끝 · [되돌리기] 하면 다시 열림(두 줄 0)", held.length === 1 && held[0].done && back.length === 1 && !back[0].done, { held, back })
} else check('O4e 영업 보드에서 단계 고르는 칸을 찾음', false, await page.locator('select').evaluateAll((els) => els.slice(0, 8).map((e) => e.getAttribute('aria-label'))))
// 상태를 '보류' 로 저장했다가 다시 '검토 중' — 끝났던 줄이 옮겨 둔 확인 날 그대로 다시 열린다
await setDue(addDays(today, 9))
await openOffer()
await saveAs('보류')
const paused = await journal('pitch:offer')
await saveAs('검토 중')
const resumed = await journal('pitch:offer')
check("O4f 제안 상태 '보류' 로 저장하면 할 일 끝 · 다시 '검토 중' 이면 그 줄이 확인 날 그대로 다시 열림(두 줄 0)", paused.length === 1 && paused[0].done && resumed.length === 1 && !resumed[0].done && resumed[0].due === addDays(today, 9), { paused, resumed })
await saveAs('견적 전달')
// 그 뒤 새 초안을 '제안서 작성' 으로 저장해도 — 반응 창은 고객이 받은 것(할 일의 글)으로
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
const picksText = flat(await page.getByTestId('today-picks').innerText().catch(() => ''))
const row = page.locator(`[data-testid="today-pick"][data-client="${ID}"]`)
if ((await row.count()) > 0) check("O5 오늘 '먼저 제안할 것' — '아직 제안 전' 이 아니라 '영업 제안(견적 전달 · 오늘 저장) — 맞춤 진단서는 아직'", flat(await row.getByTestId('today-pick-why').innerText()).startsWith('영업 제안(견적 전달 · 오늘 저장) — 맞춤 진단서는 아직'), flat(await row.innerText()))
else check("O5 오늘 '먼저 제안할 것' 에 그 업체 줄이 있다", false, picksText.slice(0, 300))

// 새 초안(상품 하나 뺌)을 '제안서 작성' 으로 저장 — 반응 창은 초안이 아니라 고객이 받은 것(할 일의 글)으로
const sentOffer = (await record()).sales.proposal
const sentNames = sentOffer.packages
await openOffer()
await page.getByTestId('recommended').getByRole('button', { pressed: true }).first().click()
if ((await page.getByTestId('recommended').getByRole('button', { pressed: true }).count()) === 0) await page.getByTestId('recommended').getByRole('button').last().click()
await saveAs('제안서 작성')
const draftNames = (await record()).sales.proposal.packages
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
// 기한이 되면 오늘 할 일에서
await page.evaluate(({ id, day }) => {
  const all = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
  for (const e of all) if (e.clientId === id && e.serviceKey === 'pitch:offer') e.dueDate = day
  localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(all))
}, { id: ID, day: today })
await page.reload({ waitUntil: 'networkidle' })
await page.locator('#today-todo-card').getByText('영업 제안 반응 확인').first().click()
await page.getByTestId('todo-actions').waitFor({ timeout: 8000 }).catch(() => {})
check('O6 오늘 할 일의 그 줄 — 창에 [반응 남기기]', (await page.getByTestId('todo-reply').count()) === 1)
await page.getByTestId('todo-reply').click()
await page.getByTestId('pitch-reply-sheet').waitFor({ timeout: 8000 })
const what = flat(await page.getByTestId('pitch-reply-what').innerText())
check("O7 반응 창 — 그 뒤 저장한 초안이 아니라 고객이 받은 제안 이름으로('영업 제안 · 제안: …')", what.startsWith('영업 제안 · 제안: ') && sentNames.slice(0, 3).every((n) => what.includes(n)) && draftNames.join() !== sentNames.join(), { what, sentNames, draftNames })
await page.locator('[data-testid="pitch-reply-choice"][data-reply="yes"]').click()
await page.getByTestId('pitch-reply-memo').fill('계약서 초안 보내 달라고 하심')
await shot(page.getByRole('dialog'), '1-reply')
await page.getByTestId('pitch-reply-save').click()
await page.getByTestId('pitch-yes-sheet').waitFor({ timeout: 8000 }).catch(() => {})
const notes = await journal('pitch:reply')
const nexts = await journal('pitch:next')
check('O8 관심 있음 저장 — 반응 메모 한 줄(들은 말) · 다음 할 일 한 줄 · 확인 할 일 끝', notes.length === 1 && notes[0].content.startsWith('영업 제안 반응 — 관심 있음 · 제안: ') && notes[0].content.endsWith('들은 말: 계약서 초안 보내 달라고 하심') && nexts.length === 1 && !nexts[0].done && (await journal('pitch:offer')).every((e) => e.done), { notes, nexts })
check("O9 이어서 계약으로 — 지금 영업 단계 · [다음 단계로] · [계약 완료 창 열기]", (await page.getByTestId('pitch-yes-sales').count()) === 1 && (await page.getByTestId('pitch-yes-open-close').count()) === 1, flat(await page.getByTestId('pitch-yes-sheet').innerText().catch(() => '')))
await shot(page.getByRole('dialog'), '2-yes')
await page.getByTestId('pitch-yes-close').click()

// 받은 제안 그대로 되돌려 놓고(견본 기록) 들은 반응에 맞춰 상태만 고친다
await page.evaluate(({ id, offer }) => {
  const k = 'axmvp.v1.operations_clients'
  const all = JSON.parse(localStorage.getItem(k))
  const c = all.find((x) => x.id === id)
  c.sales.proposal = offer
  localStorage.setItem(k, JSON.stringify(all))
}, { id: ID, offer: sentOffer })
await openOffer()
await page.getByLabel('제안 상태').selectOption('계약 예정')
await page.getByRole('button', { name: '제안 저장' }).click()
await page.waitForTimeout(700)
check("O10 들은 반응에 맞춰 상태만 '계약 예정' 으로 — 이미 확인한 제안이라 다시 묻지 않는다", (await record()).sales.proposal.status === '계약 예정' && (await journal('pitch:offer')).filter((e) => !e.done).length === 0, { j: await journal('pitch:offer'), p: (await record()).sales.proposal })
await page.getByTestId('recommended').getByRole('button', { pressed: true }).last().click()
const left = await page.getByTestId('recommended').getByRole('button', { pressed: true }).count()
if (left === 0) await page.getByTestId('recommended').getByRole('button').first().click()
await saveAs('견적 전달')
check('O11 상품을 바꿔 새로 제안하면 다시 한 줄', (await journal('pitch:offer')).filter((e) => !e.done).length === 1, await journal('pitch:offer'))
await page.goto(`${BASE}/ops/clients/${ID}?tab=smart`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
const smart = flat(await page.locator('main').innerText())
check("O12 업체 화면 맞춤 추천 — '지난 반응 오늘 관심 있음(영업 제안) — 들은 말: …'", smart.includes('지난 반응 오늘 관심 있음(영업 제안) — 들은 말: 계약서 초안 보내 달라고 하심'), smart.slice(0, 500))
// 계약 완료 → 열린 확인 할 일 끝
await page.goto(`${BASE}/sales/board?close=${ID}`, { waitUntil: 'networkidle' })
await page.getByTestId('contract-close').waitFor({ timeout: 10000 })
await page.getByTestId('contract-close-save').click()
await page.waitForTimeout(900)
check("O13 계약 완료 — 열려 있던 '영업 제안 반응 확인' 도 끝", (await record()).sales.stage === 'contracted' && (await journal('pitch:offer')).every((e) => e.done), await journal('pitch:offer'))

// 390 — 일정 · 오늘에서 여는 반응 창
{
  await page.evaluate(({ id, day }) => {
    const all = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
    const e = all.find((x) => x.clientId === id && x.serviceKey === 'pitch:offer')
    all.push({ ...e, id: 'offer_390', completed: false, completedAt: null, dueDate: day })
    localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(all))
  }, { id: ID, day: today })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.locator('#today-todo-card').getByText('영업 제안 반응 확인').first().click()
  await page.getByTestId('todo-reply').click()
  await page.getByTestId('pitch-reply-sheet').waitFor({ timeout: 8000 })
  await page.locator('[data-testid="pitch-reply-choice"][data-reply="later"]').click()
  const box = await page.getByRole('dialog').last().evaluate((d) => ({ over: d.scrollWidth - d.clientWidth, doc: document.documentElement.scrollWidth - innerWidth, small: [...d.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height > 0 && b.getBoundingClientRect().height < 40).length }))
  check('O14 390 — 반응 창 넘침 0 · 단추 40px 이상', box.over <= 1 && box.doc <= 1 && box.small === 0, box)
  await shot(page, '3-reply-390')
}
check('화면 오류(pageerror) 0', errors.length === 0, errors.slice(0, 3))
await browser.close()
console.log(`\n영업 제안 → 반응 확인: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
