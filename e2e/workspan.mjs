/**
 * qa:workspan — D-1126 '얼마나 걸려요?'(연습 모드 · 날짜 고정).
 *
 *   W2 계약 완료 창 [언제쯤 끝날까요] — 제안서의 기간 · 앞서 끝낸 세 곳의 날 수 → 저장하면 업무의 목표일 · 첫 안내에도(제안서 쪽은 qa:offersheet)
 *   W3 업무 카드 — 시작한 지 며칠째 · 앞선 기록 · 고객에게 말한 날 · 목표일이 비었으면 한 번에 잡기
 *   W4 목표일을 늦추면 '보낼 안내' 에 늦어진다는 글 → [보냈어요] → 조용 → 되돌리기
 *   W5 말 '벤처인증 보통 얼마나 걸렸어' → 내 기록 한 장
 *   390/1440 넘침 0 · 40px · JS 오류 0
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
const K = 'axmvp.v1.operations_clients'
const ID = 'cli_hansol'
const browser = await chromium.launch()
const errs = []
const done = (from, to) => ({ status: 'done', startedAt: `${from}T03:00:00.000Z`, completedAt: `${to}T03:00:00.000Z`, dueDate: '', nextStep: '', note: '' })
const open = async (day, phone = false, over = {}) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date(`${day}T10:00:00+09:00`) })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(
    ([k, id, past, more]) => {
      const list = JSON.parse(localStorage.getItem(k))
      const h = list.find((c) => c.id === id)
      Object.assign(h, { contactPhone: '010-2222-3333', contactName: '김한솔', decided: {}, notices: {}, notes_list: [], fees: [], docRequests: [], nextAction: '', nextActionDueDate: '' }, more)
      // 앞서 끝낸 벤처인증 세 곳 — 21일 · 42일 · 63일
      const others = list.filter((c) => c.id !== id).slice(0, 2)
      others.forEach((c, i) => (c.services = { ...c.services, venture: past[i] }))
      list.push({ ...structuredClone(others[0]), id: 'cli_old', companyName: '오래된정밀', businessNumber: '', contactPhone: '', services: { venture: past[2] }, fees: [], notices: {} })
      localStorage.setItem(k, JSON.stringify(list))
    },
    [K, ID, [done('2026-08-03', '2026-09-14'), done('2026-09-01', '2026-09-22'), done('2026-06-01', '2026-08-03')], over],
  )
  return page
}
const rec = (p) => p.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i), [K, ID])
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const flat = (s) => String(s).replace(/\s+/g, ' ').trim()
const small = (loc) => loc.evaluate((el) => [...el.querySelectorAll('button, a, select, input')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 39 && b.type !== 'checkbox' }).map((b) => `${b.textContent || b.ariaLabel}:${Math.round(b.getBoundingClientRect().height)}`))
const waitRec = (p, f) => p.waitForFunction(([k, i, body]) => new Function('r', `return ${body}`)(JSON.parse(localStorage.getItem(k)).find((c) => c.id === i)), [K, ID, f], { timeout: 8000 }).catch(() => null)

const openWork = async (p) => {
  const card = p.getByRole('button', { name: /벤처인증/, expanded: false }).first()
  await p.getByRole('button', { name: /벤처인증/ }).first().waitFor({ timeout: 20000 })
  if (!(await p.getByTestId('work-span').count()) && (await card.count())) await card.click()
}

const PRE = { status: 'waiting', services: {}, sales: { stage: 'm2', proposal: { packages: [], feeManwon: 0, status: '제안 완료', at: '2027-01-04', monthly: null, note: '', lines: [{ name: '벤처인증', scope: '확인서 발급까지', fee: 300, span: '6주' }] } }, contract: { signedAt: '', kind: '', cashAmount: null, policies: [], note: '' } }

for (const phone of [false, true]) {
  const w = phone ? 390 : 1440
  const p = await open('2027-01-04', phone, PRE)
  /* ── W2 계약 완료 창 ── */
  await p.goto(`${BASE}/sales/board?close=${ID}`, { waitUntil: 'domcontentloaded' })
  await p.getByTestId('contract-close-goals').waitFor({ timeout: 20000 }).catch(() => null)
  const goals = flat(await p.getByTestId('contract-close-goals').innerText().catch(() => ''))
  check(`W2a 계약 창에 잡힐 목표일(${w})`, goals === '언제쯤 끝날까요벤처인증 2월 15일(월) 고치기' || goals === '언제쯤 끝날까요 벤처인증 2월 15일(월) 고치기', goals)
  await p.getByTestId('contract-close-goals-open').click()
  check(`W2a2 앞서 끝낸 세 곳이 며칠 걸렸는지 · 눌러 넣기(${w})`, flat(await p.getByTestId('contract-close-goal').first().innerText()).includes('앞서 3곳은 21일 ~ 63일(가운데 42일) 걸렸어요'), await p.getByTestId('contract-close-goal').first().innerText())
  await p.getByTestId('contract-close-span').first().fill('두 달')
  check(`W2a3 고치면 날도 바뀐다(${w})`, flat(await p.getByTestId('contract-close-goal').first().innerText()).includes('3월 4일(목)쯤'), await p.getByTestId('contract-close-goal').first().innerText())
  await p.getByTestId('contract-close-span-past').first().click()
  check(`W2a4 [약 6주 넣기](${w})`, (await p.getByTestId('contract-close-span').first().inputValue()) === '약 6주')
  check(`W2a5 넘침 0 · 단추 40px(${w})`, (await wide(p)) <= 0 && (await small(p.getByTestId('contract-close-goals'))).length === 0, await small(p.getByTestId('contract-close-goals')))
  await p.getByTestId('contract-close-goals').scrollIntoViewIfNeeded().catch(() => null)
  await shot(p, `w2-close-${w}`)
  await p.getByTestId('contract-close-save').click()
  await waitRec(p, "r.contract.start && r.contract.start.works.length === 1")
  const made = await rec(p)
  const v = made.services[made.contract.start?.works[0]]
  check(`W2b 저장하면 그 업무의 목표일이 된다(${w})`, v?.dueDate === '2027-02-15' && v?.told === '2027-02-15', v)
  await p.goto(`${BASE}/?notices=1`, { waitUntil: 'domcontentloaded' })
  await p.getByText('문구 보기').first().waitFor({ timeout: 20000 }).catch(() => null)
  await p.getByRole('button', { name: '문구 보기' }).first().click().catch(() => null)
  await p.waitForTimeout(300)
  const first = flat(await p.locator('body').innerText()) + flat((await p.locator('textarea').evaluateAll((l) => l.map((x) => x.value))).join(' '))
  await shot(p, `w2-first-${w}`)
  check(`W2c 첫 안내 글에도 언제쯤 끝나는지(${w})`, first.includes('2월 15일(월)쯤 마무리 예정') && first.includes('제때 모였을 때'), first.slice(first.indexOf('계약 첫 안내'), first.indexOf('계약 첫 안내') + 700))
  await p.context().close()

  /* ── W3 업무 카드 ── */
  const RUN = { status: 'active', services: { venture: { status: 'in_progress', startedAt: '2027-01-04T03:00:00.000Z', completedAt: null, dueDate: '2027-02-15', told: '2027-02-15', nextStep: '', note: '' }, patent: { status: 'in_progress', startedAt: '2027-01-04T03:00:00.000Z', completedAt: null, dueDate: '', nextStep: '', note: '' } }, contract: { signedAt: '2027-01-04', kind: 'cash', cashAmount: 3000000, policies: [], note: '' } }
  const q = await open('2027-02-08', phone, RUN)
  await q.goto(`${BASE}/ops/clients/${ID}?tab=work`, { waitUntil: 'domcontentloaded' })
  await openWork(q)
  await q.getByTestId('work-span').first().waitFor({ timeout: 8000 })
  await q.waitForTimeout(400)
  const line = flat(await q.getByTestId('work-span').first().innerText())
  check(`W3a 며칠째 · 앞선 기록(${w})`, line.includes('시작한 지 36일째') && line.includes('앞서 3곳은 21일 ~ 63일(가운데 42일)'), line)
  await q.getByTestId('work-span').first().scrollIntoViewIfNeeded()
  await shot(q, `w3-card-${w}`)
  check(`W3b 넘침 0(${w})`, (await wide(q)) <= 0)

  /* ── W4 늦어질 때 ── */
  await q.evaluate(([k, id]) => {
    const list = JSON.parse(localStorage.getItem(k))
    const c = list.find((x) => x.id === id)
    c.services.venture.dueDate = '2027-03-02'
    localStorage.setItem(k, JSON.stringify(list))
  }, [K, ID])
  await q.goto(`${BASE}/?notices=1`, { waitUntil: 'domcontentloaded' })
  const row = q.getByText(/벤처인증 마무리 · 2월 15일\(월\) → 3월 2일\(화\)/).first()
  await row.waitFor({ timeout: 20000 }).catch(() => null)
  check(`W4a 목표일을 늦추면 '보낼 안내' 에(${w})`, (await row.count()) === 1)
  await q.getByRole('button', { name: '문구 보기' }).first().click()
  await q.waitForTimeout(300)
  const body = flat(await q.locator('body').innerText()) + (await q.locator('textarea').evaluateAll((l) => l.map((x) => x.value).join(' ')))
  check(`W4b 고객이 받을 글(${w})`, /2월 15일\(월\)쯤 마무리할 예정이었는데, 조금 더 걸려 3월 2일\(화\)쯤 마무리할 것 같습니다/.test(body), body.slice(0, 400))
  await shot(q, `w4-late-${w}`)
  await q.getByRole('button', { name: '보냈어요' }).first().click()
  await waitRec(q, "Object.keys(r.notices || {}).some((k) => k.startsWith('late:'))")
  const sent = await rec(q)
  check(`W4c [보냈어요] → 그 날로 알린 것으로(${w})`, sent.notices['late:2027-03-02@venture'] === '2027-02-08', sent.notices)
  await q.waitForTimeout(400)
  check(`W4d 그 줄은 빠진다(${w})`, (await q.getByText(/벤처인증 마무리 · 2월 15일/).count()) === 0)
  await q.getByRole('button', { name: '되돌리기' }).last().click()
  await waitRec(q, "!Object.keys(r.notices || {}).some((k) => k.startsWith('late:'))")
  check(`W4e [되돌리기](${w})`, !Object.keys((await rec(q)).notices ?? {}).some((k) => k.startsWith('late:')), (await rec(q)).notices)
  await q.context().close()

  /* ── W3c 목표일이 비었으면 한 번에 ── */
  const e = await open('2027-01-20', phone, { ...RUN, services: { venture: { ...RUN.services.venture, dueDate: '', told: '' } } })
  await e.goto(`${BASE}/ops/clients/${ID}?tab=work`, { waitUntil: 'domcontentloaded' })
  await openWork(e)
  const due = e.getByTestId('work-span-due')
  await due.waitFor({ timeout: 8000 }).catch(() => null)
  check(`W3c 목표일이 비었으면 앞선 기록으로 한 번에(${w})`, flat(await due.innerText().catch(() => '')) === '목표일 2월 15일(월)로 잡기', await due.innerText().catch(() => ''))
  await due.click()
  await waitRec(e, "r.services.venture.dueDate === '2027-02-15'")
  check(`W3d 눌러야 잡힌다(${w})`, (await rec(e)).services.venture.dueDate === '2027-02-15' && !(await rec(e)).services.venture.told)

  /* ── W5 말로 ── */
  await e.goto(`${BASE}/?ask=${encodeURIComponent('벤처인증 보통 얼마나 걸렸어')}`, { waitUntil: 'domcontentloaded' })
  const said = await e.getByText(/벤처인증 — 앞서 3곳은 21일 ~ 63일\(가운데 42일\) 걸렸어요/).first().waitFor({ timeout: 15000 }).then(() => true, () => false)
  check(`W5 말로 물으면 내 기록 한 장(${w})`, said)
  await e.waitForTimeout(900)
  const at = await e.getByText(/벤처인증 — 앞서 3곳은/).first().boundingBox()
  check(`W5b 아래로 내려 본 업체 화면에서 와도 답이 화면 안에(${w})`, !!at && at.y > 0 && at.y < (phone ? 844 : 900), at)
  await shot(e, `w5-say-${w}`)
  await e.context().close()
}
check('오류 0', errs.length === 0, errs)
console.log(`\nworkspan: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
