/**
 * qa:steps — D-1052 업무 하는 순서(연습 모드 · 390 / 1440).
 *
 *   S1 업무 카드 → [하는 순서 적기] → 보통 순서가 적혀 있다 → 고쳐서 넣기
 *   S2 걸음을 누르면 끝낸 날 · 다음 걸음이 다음 할 일 · 다시 누르면 거두기
 *   S3 언제까지 → 업무 한 줄 · 일정에
 *   S4 다른 고객의 같은 업무 → 지난번 고객의 순서가 먼저 적혀 있다 · 적다 닫아도 남는다
 *   S5 고객 관리 카드에서 바로 [끝냈어요] → 모두 끝내면 [업무 완료로 바꾸기]
 *   S6 이번 달 한 일 알리기에 꺼 둔 채
 *   S8 계약 완료 창 — 고른 업무의 지난번 순서도 같이(보기 · 끄기 · 저장)
 *   S7 넘침 0 · 단추 40px · JS 오류 0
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
  if (c) {
    pass++
    console.log('PASS ', n)
  } else {
    fail++
    console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))
  }
}
const CLIENTS = 'axmvp.v1.operations_clients'
const T = '2027-01-20'
const errs = []
const browser = await chromium.launch()
const open = async (mobile) => {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  await ctx.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  return page
}
let page = await open(true)
const T_ = (id) => page.getByTestId(id)
const flat = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim()
const shot = async (name) => {
  if (!SHOTS) return
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const one = async (id) => (await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CLIENTS)).find((c) => c.id === id)
const edit = (id, patch) => page.evaluate(({ k, id, patch }) => { const l = JSON.parse(localStorage.getItem(k)); Object.assign(l.find((c) => c.id === id), patch); localStorage.setItem(k, JSON.stringify(l)) }, { k: CLIENTS, id, patch })
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
}
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = (id) => page.evaluate((t) => [...document.querySelectorAll(`[data-testid="${t}"] button, [data-testid="${t}"] input`)].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => `${e.innerText || e.type}:${Math.round(e.getBoundingClientRect().height)}`), id)


await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const all = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((c) => [c.id, c.companyName, c.status]), CLIENTS)
const seed = async () => {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.evaluate(seedScript())
}
const svcOf = async (id) => (await one(id)).services

for (const mobile of [true, false]) {
  const tag = mobile ? '390' : '1440'
  if (!mobile) {
    await page.context().close()
    page = await open(false)
  }
  await seed()
  const ids = await all()
  const A = ids.find((c) => c[2] === 'active')
  const B = ids.find((c) => c[0] !== A[0])
  const K = 'venture' in (await svcOf(A[0])) ? 'venture' : Object.keys(await svcOf(A[0])).find((k) => /vent|cert/i.test(k)) ?? Object.keys(await svcOf(A[0]))[0]
  for (const [id] of ids) {
    const c = await one(id)
    const clean = Object.fromEntries(Object.keys(c.services).map((k) => [k, { status: 'not_started', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null }]))
    await edit(id, { services: { ...clean, ...(id === A[0] || id === B[0] ? { [K]: { ...clean[K], status: 'in_progress', startedAt: '2027-01-05T00:00:00.000Z' } } : {}) }, notices: {}, docRequests: [], nextAction: '', nextActionDueDate: '' })
  }

  /* S1 */
  await go(`/ops/clients/${A[0]}?tab=work&svc=${K}`)
  await T_('work-steps-start').first().click()
  await T_('work-steps-text').waitFor()
  await page.waitForFunction(() => document.querySelector('[data-testid="work-steps-text"]')?.value.length > 5)
  check(`${tag} S1 처음엔 보통 순서가 적혀 있고 고쳐 쓰라고 한다`, /보통 이런 순서예요/.test(await flat(T_('work-steps-from'))) && (await T_('work-steps-text').inputValue()).split('\n').length >= 4, await T_('work-steps-text').inputValue())
  await T_('work-steps-text').fill('1. 서류 받기\n2. 사업계획서 쓰기\n3. 신청하기\n4. 실사 준비\n5. 확인서 전해 드리기')
  check(`${tag} S1b 단추에 몇 개인지`, /5개 넣기/.test(await flat(T_('work-steps-save'))))
  check(`${tag} S7 순서 창 — 넘침 0 · 단추 40px`, (await wide()) <= 0 && (!mobile || (await small('work-steps-sheet')).length === 0), [await wide(), await small('work-steps-sheet')])
  await shot(`steps-${tag}-1-sheet`)
  await T_('work-steps-save').click()
  await T_('work-steps').first().waitFor()
  check(`${tag} S1c 걸음 다섯 · 번호는 떼고`, (await T_('work-step').count()) === 5 && (await svcOf(A[0]))[K].nextStep === '서류 받기' && /5개 중 0개 끝/.test(await flat(T_('work-steps-count'))))

  /* S2 */
  await T_('work-step-done').first().click()
  await page.waitForTimeout(400)
  let st = (await svcOf(A[0]))[K]
  check(`${tag} S2 누르면 끝낸 날 · 다음 걸음이 다음 할 일`, st.steps[0].doneOn === T && st.nextStep === '사업계획서 쓰기' && /1\/20 끝/.test(await flat(T_('work-step').first())), st)
  await T_('work-step-done').first().click()
  await page.waitForTimeout(400)
  st = (await svcOf(A[0]))[K]
  check(`${tag} S2b 다시 누르면 거둔다`, !st.steps[0].doneOn && st.nextStep === '서류 받기')
  await T_('work-step-done').first().click()
  await page.waitForTimeout(400)

  /* S3 */
  await T_('work-step-due-open').first().click()
  await T_('work-step-due').locator('input[type="date"]').fill('2027-01-25')
  await page.waitForTimeout(400)
  st = (await svcOf(A[0]))[K]
  check(`${tag} S3 걸음에 언제까지`, st.steps[1].due === '2027-01-25' && /1\/25까지/.test(await flat(T_('work-step').nth(1))), st.steps[1])
  check(`${tag} S3b 업무 한 줄 — 몇 개 끝 · 다음 · 언제까지`, /5개 중 1개 끝/.test(await flat(page.locator(`#${K}`).getByTestId('svc-line'))) && /다음: 사업계획서 쓰기 1\/25까지/.test(await flat(page.locator(`#${K}`).getByTestId('svc-line'))), await flat(page.locator(`#${K}`).getByTestId('svc-line')))
  check(`${tag} S7b 걸음 목록 — 넘침 0 · 단추 40px`, (await wide()) <= 0 && (!mobile || (await small('work-steps')).length === 0), [await wide(), await small('work-steps')])
  await shot(`steps-${tag}-2-list`)
  await go('/ops/calendar')
  await page.waitForTimeout(400)
  await page.locator('main button[data-date="2027-01-25"]').first().click()
  await page.waitForTimeout(400)
  check(`${tag} S3c 일정에 그 걸음이 뜬다`, /사업계획서 쓰기/.test(await page.locator('body').innerText()))

  /* S4 */
  await go(`/ops/clients/${B[0]}?tab=work&svc=${K}`)
  await T_('work-steps-start').first().click()
  await page.waitForFunction(() => document.querySelector('[data-testid="work-steps-text"]')?.value.length > 5)
  check(`${tag} S4 다른 고객의 같은 업무 — 지난번 순서가 먼저 적혀 있다`, new RegExp(`지난번 .*하던 순서예요`).test(await flat(T_('work-steps-from'))) && (await T_('work-steps-text').inputValue()) === '서류 받기\n사업계획서 쓰기\n신청하기\n실사 준비\n확인서 전해 드리기' && (await T_('work-steps-usual').count()) === 1, await flat(T_('work-steps-from')))
  await shot(`steps-${tag}-3-carry`)
  await T_('work-steps-text').fill('서류 받기\n신청하기\n결과 알려 드리기')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await T_('work-steps-start').first().click()
  await T_('work-steps-text').waitFor()
  check(`${tag} S4b 적다 닫아도 남는다`, (await T_('work-steps-text').inputValue()) === '서류 받기\n신청하기\n결과 알려 드리기')
  await T_('work-steps-save').click()
  await page.waitForTimeout(400)
  check(`${tag} S4c 넣으면 그 고객 것만 · 앞 고객 순서는 그대로`, (await svcOf(B[0]))[K].steps.length === 3 && (await svcOf(A[0]))[K].steps.length === 5 && !(await svcOf(B[0]))[K].steps[0].doneOn)

  /* S5 */
  await edit(B[0], { services: { ...(await svcOf(B[0])), [K]: { ...(await svcOf(B[0]))[K], steps: (await svcOf(B[0]))[K].steps.map((s, i) => (i < 2 ? { ...s, doneOn: '2027-01-19' } : s)), nextStep: '결과 알려 드리기' } } })
  await go(`/ops/clients/${B[0]}?tab=work&svc=${K}`)
  await T_('work-step-done').nth(2).click()
  await T_('work-steps-finish').waitFor()
  await shot(`steps-${tag}-4-all`)
  await T_('work-steps-finish').click()
  await page.waitForTimeout(500)
  st = (await svcOf(B[0]))[K]
  check(`${tag} S5 모두 끝내면 묻고 → 업무 완료`, st.status === 'done' && !!st.completedAt && st.steps.every((s) => s.doneOn), st)

  /* S6 */
  await edit(A[0], { fees: ['2027-01', '2027-02'].map((ym) => ({ id: `mo1_${ym.replace('-', '')}`, label: '자문료', kind: 'monthly', monthly: 'mo1', amount: 500000, agentFee: null, agentName: '', serviceKey: null, dueDate: `${ym}-10`, receivedAt: null })) })
  await go(`/ops/clients/${A[0]}?news=1`)
  await page.locator('[data-testid="news-sheet"][data-ready="1"]').waitFor()
  await T_('news-more').click({ timeout: 1500 }).catch(() => {})
  await page.waitForTimeout(300)
  const line = T_('news-line').filter({ hasText: '서류 받기 (1/20)' }).first()
  check(`${tag} S6 이번 달 한 일 알리기에 끝낸 걸음 — 꺼 둔 채 · 까닭`, (await line.getAttribute('data-on')) === '0' && /업무 순서에서 끝낸 일이에요/.test(await page.locator('body').innerText()))
  await shot(`steps-${tag}-5-news`)

  /* S5b 고객 관리 카드 */
  await go('/ops/clients')
  for (const t of await T_('card-toggle').all()) if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click().catch(() => {})
  await page.locator('button[title*="사업계획서 쓰기"]').first().click()
  await page.waitForTimeout(400)
  if ((await T_('quick-step').count()) === 1) {
    await shot(`steps-${tag}-6-quick`)
    await T_('quick-step-done').click()
    await page.waitForTimeout(500)
    st = (await svcOf(A[0]))[K]
    check(`${tag} S5b 고객 관리 카드 창에서 바로 [끝냈어요] → 다음 걸음으로`, st.steps[1].doneOn === T && st.nextStep === '신청하기' && /신청하기/.test(await flat(T_('quick-step'))), st)
  } else check(`${tag} S5b 고객 관리 카드 창`, false, page.url())

  /* S8 계약하며 업무를 시작할 때 */
  const C = ids.find((c) => c[0] !== A[0] && c[0] !== B[0])
  await edit(C[0], { status: 'waiting', fees: [], contract: { signedAt: '', cashAmount: null, kind: '', policies: [], endsAt: '' }, sales: { ...((await one(C[0])).sales ?? {}), stage: 'closing', stageAt: T, interests: [], proposal: null } })
  for (const turnOff of [true, false]) {
    await go(`/sales/board?close=${C[0]}`)
    await T_('contract-close').waitFor({ timeout: 8000 }).catch(() => {})
    const chipK = T_('contract-close-works').locator('button[aria-pressed="false"]').filter({ hasText: /벤처|인증/ }).first()
    if (await chipK.count()) await chipK.click()
    await T_('last-order').waitFor({ timeout: 8000 }).catch(() => {})
    if (turnOff) {
      check(`${tag} S8 고른 업무에 지난번 순서가 있으면 켠 채 한 줄 — 몇 걸음 · 누구와 하던 것인지`, (await T_('last-order-on').isChecked().catch(() => false)) && /3걸음/.test(await flat(T_('last-order-text')).catch(() => '')) && /지난번 .+(과|와) 하던 순서/.test(await flat(T_('last-order-text')).catch(() => '')), await flat(T_('contract-close')).catch(() => page.url()))
      await T_('last-order-look').click({ timeout: 3000 }).catch(() => {})
      check(`${tag} S8b [보기] 로 무엇이 들어가는지 먼저 본다 · 넘침 0 · 단추 40px`, /신청하기/.test(await flat(T_('last-order-steps')).catch(() => '')) && (await wide()) <= 0 && (!mobile || (await T_('last-order-look').boundingBox())?.height >= 40))
      await T_('last-order').scrollIntoViewIfNeeded().catch(() => {})
      await shot(`steps-${tag}-8-contract`)
      const before = JSON.stringify((await svcOf(C[0]))[K])
      await page.getByRole('button', { name: '취소' }).last().click()
      check(`${tag} S8c 취소하면 아무것도 바뀌지 않는다`, JSON.stringify((await svcOf(C[0]))[K]) === before)
    } else {
      await T_('contract-close-save').click()
      await page.waitForTimeout(900)
      st = (await svcOf(C[0]))[K]
      check(`${tag} S8d 저장하면 진행 중 + 지난번 순서 그대로 · 다음 할 일 = 첫 걸음 · 끝낸 표시 · 날짜는 옮기지 않는다`, st.status === 'in_progress' && st.steps?.length === 3 && st.nextStep === '서류 받기' && st.steps.every((x) => !x.doneOn && !x.due), st)
    }
  }
}
check('S7 JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nsteps: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
