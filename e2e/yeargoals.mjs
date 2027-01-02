/**
 * qa:yeargoals — D-1128 올해 함께 이룰 것(연습 모드 · 날짜 고정).
 *
 *   G1 업체 › 더보기 › 챙기기 [올해 목표] → 무엇을 정할까요 다섯 가지 → 직원 수는 지금 숫자에서 시작 → 저장 → 셋까지
 *   G2 고객께 드릴 한 장(글 복사 · 인쇄 종이) — 정한 것만 · 들은 이야기 0 · 약속이 아니라는 말
 *   G3 들은 이야기 · 기록으로 이룬 것 같으면 알림 · [이뤘어요] → 되돌리기 → 개요 한 줄
 *   G4 미팅 준비에 여쭐 말(정한 목표 · 아직 없으면 무엇을 이루고 싶으신지 → [2027년은 여쭙지 않기])
 *   G5 이룬 목표가 성과 보고서 · 이번 달 한 일에
 *   G6 해가 바뀌면 지난 목표를 어떻게 할지 — [올해도 이어서] · 말로 '○○ 올해 목표 보여 줘' · 저장 실패해도 적은 것 그대로 · 390/1440
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(c ? 'PASS ' : 'FAIL ', n, c || d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))
}
const browser = await chromium.launch()
const errs = []
const KEY = 'axmvp.v1.operations_clients'
const open = async (phone, at = '2027-01-06T10:00:00+09:00') => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date(at) })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate((k) => {
    localStorage.setItem(k, JSON.stringify(JSON.parse(localStorage.getItem(k)).map((c) => (c.id === 'cli_hansol' ? { ...c, representativeName: '김한솔', contactName: '김한솔', status: 'active', employeeCount: '8명', factMeta: { ...(c.factMeta ?? {}), employeeCount: { status: 'confirmed', source: 'user', updatedAt: '2027-01-05T02:00:00.000Z' } } } : c))))
  }, KEY)
  return page
}
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = (loc) => loc.evaluate((el) => [...el.querySelectorAll('button, a, input, textarea')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height < 39.5 }).map((b) => `${b.textContent.trim().slice(0, 20)} ${Math.round(b.getBoundingClientRect().height)}`))
const rec = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === 'cli_hansol'), KEY)
const flat = (s) => String(s).replace(/\s+/g, ' ').trim()
const sheet = (p) => p.getByTestId('goal-sheet')
const kind = (p, k) => p.locator(`[data-testid="goal-kind"][data-kind="${k}"]`).click()

for (const phone of [false, true]) {
  const w = phone ? 390 : 1440
  const p = await open(phone)
  /* ── G4 아직 없을 때 미팅 준비 ── */
  await p.goto(`${BASE}/sales/meeting?client=cli_hansol`, { waitUntil: 'networkidle' })
  await p.getByTestId('care-asks').waitFor()
  if (await p.getByTestId('care-asks-more').count()) await p.getByTestId('care-asks-more').click()
  const first = p.locator('[data-testid="care-ask"][data-kind="goal"]')
  check(`G4a 아직 없으면 무엇을 이루고 싶으신지 여쭙는다(${w})`, /세 가지만 꼽으면/.test(await first.innerText().catch(() => '')), await p.getByTestId('care-asks').innerText())
  await first.getByTestId('care-goal-open').click()
  await sheet(p).waitFor()
  check(`G4b [들은 목표 적기] 가 그 창을 연다(${w})`, (await p.getByTestId('goal-kind').count()) === 5 && !p.url().includes('goals='))

  /* ── G1 ── */
  await p.goto(`${BASE}/ops/clients/cli_hansol`, { waitUntil: 'networkidle' })
  check(`G1a 목표가 없으면 개요에 줄이 없다(${w})`, (await p.getByTestId('overview-goals').count()) === 0)
  await p.getByRole('button', { name: /더보기|더 보기/ }).first().click()
  await p.getByTestId('more-tab-care').click()
  await p.getByTestId('more-goals').click()
  await sheet(p).waitFor()
  await shot(p, `g1-${w}`)
  check(`G1b 처음엔 무엇을 정할지만(${w})`, (await p.getByTestId('goal-row').count()) === 0 && (await p.getByTestId('goal-open-paper').count()) === 0 && (await over(p)) <= 0 && (await small(sheet(p))).length === 0, await small(sheet(p)))
  await kind(p, 'staff')
  check(`G1c 지금 숫자에서 시작한다(${w})`, /지금은 8명이에요 \(1월 5일\)/.test(flat(await p.getByTestId('goal-base').innerText())), await p.getByTestId('goal-base').innerText())
  await p.getByTestId('goal-count').fill('10')
  await p.getByTestId('goal-how').fill('상반기에 한 명, 하반기에 한 명')
  await shot(p, `g1c-${w}`)
  await p.evaluate(() => { const s = Storage.prototype.setItem; window.__s = s; Storage.prototype.setItem = function (k, v) { if (String(k).includes('operations_clients')) throw new DOMException('full', 'QuotaExceededError'); return s.call(this, k, v) } })
  await p.getByTestId('goal-save').click()
  await p.waitForTimeout(500)
  check(`G6a 저장이 안 되면 적은 것 그대로(${w})`, (await sheet(p).getAttribute('data-view')) === 'form' && (await p.getByTestId('goal-count').inputValue()) === '10')
  await p.evaluate(() => { Storage.prototype.setItem = window.__s })
  await p.getByTestId('goal-save').click()
  await p.getByTestId('goal-row').waitFor()
  /* ── G7 적던 것 · 단위 ── */
  await kind(p, 'sales')
  check(`G7a 첫 칸에 커서(${w})`, await p.getByTestId('goal-won').evaluate((el) => el === document.activeElement || el.contains(document.activeElement)))
  await p.getByTestId('goal-won').fill('15')
  check(`G7b 억 · 만원을 빠뜨리면 묻고 저장은 막는다(${w})`, (await p.getByTestId('goal-small').count()) === 1 && (await p.getByTestId('goal-save').isDisabled()))
  await p.getByTestId('goal-won').fill('20억')
  await p.getByTestId('goal-how').fill('새 거래처 두 곳')
  await p.keyboard.press('Escape')
  await p.getByTestId('goal-kept').waitFor()
  check(`G7c Esc 는 목록으로 · 적던 것이 남는다(${w})`, (await sheet(p).getAttribute('data-view')) === 'list' && /매출/.test(await p.getByTestId('goal-kept').innerText()))
  await p.goto(`${BASE}/ops/clients/cli_hansol?goals=1`, { waitUntil: 'networkidle' })
  await p.getByTestId('goal-kept').getByRole('button').first().click()
  check(`G7d 새로 고쳐도 이어 쓴다(${w})`, (await p.getByTestId('goal-how').inputValue()) === '새 거래처 두 곳' && /^2,000,000,000$/.test(await p.getByTestId('goal-won').inputValue()), await p.getByTestId('goal-won').inputValue())
  await p.getByTestId('goal-back').click()
  await p.getByTestId('goal-kept').getByRole('button', { name: '지우기' }).click()
  check(`G7e 적던 것 지우기(${w})`, (await p.getByTestId('goal-kept').count()) === 0)
  await kind(p, 'cert')
  await p.getByTestId('goal-cert').filter({ hasText: '이노비즈' }).click()
  await p.getByTestId('goal-save').click()
  await p.getByTestId('goal-row').nth(1).waitFor()
  await kind(p, 'sales')
  await p.getByTestId('goal-won').fill('15억')
  await p.getByTestId('goal-save').click()
  await p.getByTestId('goal-row').nth(2).waitFor()
  const rows = await p.getByTestId('goal-row').allInnerTexts()
  check(`G1d 셋을 정하면 더 고르는 칸이 없다(${w})`, rows.length === 3 && /직원 8명 → 10명/.test(rows[0]) && /이노비즈 인증 받기/.test(rows[1]) && /15억/.test(rows[2]) && (await p.getByTestId('goal-kinds').count()) === 0, rows)
  check(`G1e 한 벌만 저장(${w})`, (await rec(p)).yearGoals.length === 3, (await rec(p)).yearGoals)
  await shot(p, `g1d-${w}`)
  check(`G1f 넘침 0 · 단추 40px(${w})`, (await over(p)) <= 0 && (await small(sheet(p))).length === 0, await small(sheet(p)))

  /* ── G3 들은 이야기 · 이룸 ── */
  await p.getByTestId('goal-check').first().click()
  await p.getByTestId('goal-check-text').fill('한 명은 뽑았고 자금이 막혀 한 명은 9월에')
  await p.getByTestId('goal-check-save').click()
  await p.getByTestId('goal-last').waitFor()
  check(`G3a 들은 이야기가 그 줄에(${w})`, /9월에/.test(await p.getByTestId('goal-last').innerText()))

  /* ── G2 종이 ── */
  await p.getByTestId('goal-open-paper').click()
  const letter = await p.getByTestId('goal-letter').inputValue()
  check(`G2a 정한 것만 · 들은 이야기 0 · 약속이 아니라는 말(${w})`, letter.startsWith('김한솔 대표님, 2027년에') && letter.includes('직원 8명 → 10명') && letter.includes('상반기에 한 명') && !letter.includes('막혀') && letter.includes('약속드리는 것은 아닙니다'), letter)
  await p.getByTestId('goal-copy').click()
  check(`G2b 글 복사(${w})`, (await p.evaluate(() => navigator.clipboard.readText())) === letter)
  await p.emulateMedia({ media: 'print' })
  const paper = flat(await p.getByTestId('goal-paper').innerText())
  check(`G2c 인쇄 종이(${w})`, /2027년, 함께 이룰 것/.test(paper) && /한솔테크/.test(paper) && !/막혀|메모|예상/.test(paper), paper)
  await shot(p, `g2c-${w}`)
  await p.emulateMedia({ media: 'screen' })
  await shot(p, `g2-${w}`)
  await p.getByTestId('goal-letter').fill(`${letter}\n다음에 뵐 때 말씀드리겠습니다.`)
  await p.getByTestId('goal-back').click()
  await p.getByTestId('goal-open-paper').click()
  check(`G2d 고친 글이 남고 · 종이에는 안 들어간다고 알린다(${w})`, (await p.getByTestId('goal-letter').inputValue()).endsWith('말씀드리겠습니다.') && (await p.getByTestId('goal-letter-edited').count()) === 1)
  await p.getByTestId('goal-letter-edited').getByRole('button').click()
  check(`G2e [처음 글로](${w})`, (await p.getByTestId('goal-letter').inputValue()) === letter)
  await p.getByTestId('goal-back').click()
  await p.getByTestId('goal-done').first().click()
  await p.getByTestId('goal-done-save').waitFor()
  await shot(p, `g3-${w}`)
  check(`G3b-1 이룬 날을 고른다 — 올해 것은 오늘부터(${w})`, (await sheet(p).getAttribute('data-view')) === 'done' && (await p.getByTestId('goal-done-day').inputValue()) === '2027-01-06' && (await small(sheet(p))).length === 0, await small(sheet(p)))
  await p.getByTestId('goal-done-day').fill('2027-01-04')
  await p.getByTestId('goal-done-save').click()
  await p.locator('[data-testid="goal-row"][data-status="done"]').waitFor()
  check(`G3b [이뤘어요] — 누른 날이 아니라 이룬 날(${w})`, (await rec(p)).yearGoals[0].doneOn === '2027-01-04', (await rec(p)).yearGoals[0])
  await p.getByRole('button', { name: '되돌리기' }).first().click()
  await p.waitForFunction(() => document.querySelectorAll('[data-testid="goal-row"][data-status="done"]').length === 0)
  check(`G3c 되돌리면 그 전으로 · 들은 이야기는 남는다(${w})`, (await rec(p)).yearGoals[0].status === 'open' && (await rec(p)).yearGoals[0].checks.length === 1, (await rec(p)).yearGoals[0])
  await p.getByTestId('goal-done').first().click()
  await p.getByTestId('goal-done-save').click()
  await p.locator('[data-testid="goal-row"][data-status="done"]').waitFor()
  await p.keyboard.press('Escape')
  await p.getByTestId('overview-goals').waitFor()
  check(`G3d 개요에 한 줄(${w})`, /2027년 목표 3개 중 1개 이룸/.test(await p.getByTestId('overview-goals').innerText()), await p.getByTestId('overview-goals').innerText())
  await shot(p, `g3d-${w}`)

  /* ── G5 ── */
  await p.goto(`${BASE}/ops/clients/cli_hansol?report=1`, { waitUntil: 'networkidle' })
  await p.getByRole('dialog').first().waitFor()
  await p.getByTestId('report-period-year').click()
  check(`G5a 성과 보고서에(${w})`, /직원 8명 → 10명/.test(await p.getByRole('dialog').first().innerText()), await p.getByRole('dialog').first().innerText())
  await p.goto(`${BASE}/ops/clients/cli_hansol?news=2027-01`, { waitUntil: 'networkidle' })
  await p.getByRole('dialog').first().waitFor()
  check(`G5b 이번 달 한 일에(${w})`, /함께 정한 목표를 이룸 — 직원 8명 → 10명/.test(flat(await p.getByRole('dialog').first().innerText())) || /함께 정한 목표를 이룸 — 직원 8명 → 10명/.test((await p.locator('textarea').allInnerTexts()).join(' ')), await p.getByRole('dialog').first().innerText())

  /* ── G4 정한 뒤 미팅 준비 ── */
  await p.goto(`${BASE}/sales/meeting?client=cli_hansol`, { waitUntil: 'networkidle' })
  await p.getByTestId('care-asks').waitFor()
  if (await p.getByTestId('care-asks-more').count()) await p.getByTestId('care-asks-more').click()
  const ask = flat(await p.locator('[data-testid="care-ask"][data-kind="goal"]').innerText().catch(() => ''))
  check(`G4c 만나서 여쭐 말 — 아직 하는 중인 것만(${w})`, /올해 함께 정한 목표\(이노비즈 · 매출 15억/.test(ask) && !/직원 10명/.test(ask), ask)
  await shot(p, `g4-${w}`)

  /* ── G6 해가 바뀌면 ── */
  await p.evaluate((k) => localStorage.setItem(k, JSON.stringify(JSON.parse(localStorage.getItem(k)).map((c) => (c.id === 'cli_hansol' ? { ...c, yearGoals: c.yearGoals.map((g) => ({ ...g, year: 2026 })) } : c)))), KEY)
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await p.getByTestId('home-ask').waitFor()
  await p.getByTestId('home-ask').getByRole('textbox').first().fill('한솔테크 올해 목표 보여 줘')
  await p.getByTestId('home-ask-send').click()
  const voice = await sheet(p).waitFor({ timeout: 8000 }).then(() => true, () => false)
  check(`G6b 말로 연다(${w})`, voice, p.url())
  check(`G6c 지난 목표 — 어떻게 됐는지(이룬 것은 안 묻는다)(${w})`, (await p.getByTestId('goal-past-row').count()) === 2, await sheet(p).innerText())
  await shot(p, `g6-${w}`)
  await p.getByTestId('goal-past-done').first().click()
  check(`G6f 지난해 목표는 이룬 날을 비워 두고 묻는다(${w})`, (await p.getByTestId('goal-done-day').inputValue()) === '' && /2026년에 이룬 것으로만/.test(await sheet(p).innerText()), await sheet(p).innerText())
  await p.getByTestId('goal-back').click()
  await p.getByTestId('goal-carry').first().click()
  await p.getByTestId('goal-row').first().waitFor()
  const after = (await rec(p)).yearGoals
  check(`G6d [이어서] → 올해 것이 새로 · 지난해 것은 접힘(${w})`, after.length === 4 && after.filter((g) => g.year === 2027 && g.status === 'open').length === 1 && after.filter((g) => g.year === 2026 && g.status === 'off').length === 1, after)
  check(`G6e 넘침 0(${w})`, (await over(p)) <= 0)
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await p.getByTestId('home-ask').getByRole('textbox').first().fill('한솔테크 올해 목표 매출 15억으로 적어 줘')
  await p.getByTestId('home-ask-send').click()
  await p.getByTestId('goal-won').waitFor({ timeout: 8000 }).catch(() => undefined)
  check(`G6g 말로 들은 목표는 채워 두고 저장은 사람이(${w})`, /^1,500,000,000$/.test(await p.getByTestId('goal-won').inputValue().catch(() => '')) && !(await rec(p)).yearGoals.some((g) => g.year === 2027 && g.kind === 'sales') && !p.url().includes('gk='), p.url())
  await shot(p, `g6g-${w}`)
  /* ── G7 두 번째 검토 ── */
  const say = async (t) => {
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    await p.getByTestId('home-ask').getByRole('textbox').first().fill(t)
    await p.getByTestId('home-ask-send').click()
    await sheet(p).waitFor({ timeout: 8000 }).catch(() => undefined)
  }
  const had = (await rec(p)).employeeCount
  const nowGoals = (await rec(p)).yearGoals.filter((g) => g.year === 2027 && g.status === 'open')
  await say('한솔테크 올해 목표 직원 두 명 더 뽑기로 적어 줘')
  const more = await p.getByTestId('goal-count').inputValue().catch(() => '')
  check(`G7a '두 명 더' 는 지금 수에 더하고 회사 직원 수는 그대로(${w})`, more === String(Number.parseInt(had, 10) + 2) && (await rec(p)).employeeCount === had, { more, had, nowGoals })
  check(`G7b 말씀하신 것을 채웠다고 알린다(${w})`, /채워 두었어요|바꿔 두었어요/.test(await p.getByTestId('goal-heard').innerText().catch(() => '')))
  await shot(p, `g7-${w}`)
  await p.getByTestId('goal-save').click()
  await p.getByTestId('goal-row').first().waitFor()
  const one = (await rec(p)).yearGoals.filter((g) => g.year === 2027 && g.status === 'open' && g.kind === 'staff')
  await say('한솔테크 올해 직원 목표 15명으로 바꿔 줘')
  await p.getByTestId('goal-save').click()
  await p.getByTestId('goal-row').first().waitFor()
  const two = (await rec(p)).yearGoals.filter((g) => g.year === 2027 && g.status === 'open' && g.kind === 'staff')
  check(`G7c 같은 종류 목표는 더하지 않고 고친다(${w})`, one.length === 1 && two.length === 1 && two[0].target === 15, [one, two])
  await p.evaluate((k) => localStorage.setItem(k, JSON.stringify(JSON.parse(localStorage.getItem(k)).map((c) => (c.id === 'cli_hansol' ? { ...c, yearGoals: ['하나', '둘', '셋'].map((t, i) => ({ id: `f${i}`, year: 2027, kind: 'etc', text: `${t} 목표`, status: 'open', at: '', updatedAt: '' })) } : c)))), KEY)
  await say('한솔테크 올해 목표 매출 15억으로 적어 줘')
  check(`G7d 이미 세 가지면 그렇다고 알린다(${w})`, /이미 세 가지예요/.test(await p.getByTestId('goal-full').innerText().catch(() => '')) && (await over(p)) <= 0)
  await shot(p, `g7d-${w}`)
  await p.context().close()
}
/* ── G4 더 여쭙지 않기 ── */
{
  const p = await open(true)
  await p.goto(`${BASE}/sales/meeting?client=cli_hansol`, { waitUntil: 'networkidle' })
  await p.getByTestId('care-asks').waitFor()
  if (await p.getByTestId('care-asks-more').count()) await p.getByTestId('care-asks-more').click()
  await p.locator('[data-testid="care-ask"][data-kind="goal"]').getByTestId('care-option-no').click()
  await p.waitForFunction(() => !document.querySelector('[data-testid="care-ask"][data-kind="goal"]'))
  check('G4d [올해는 여쭙지 않기]', (await rec(p)).decided['goals:2027']?.a === 'no')
  await p.context().close()
}
check('J JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\n올해 목표: 통과 ${pass} / 실패 ${fail}`)
process.exit(fail ? 1 : 0)
