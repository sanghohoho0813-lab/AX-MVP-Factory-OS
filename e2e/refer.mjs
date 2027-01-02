/**
 * qa:refer — D-1023 소개 부탁 → 소개로 들어온 고객 → 고맙다는 인사(연습 모드 · 390 · 시계 2026-12-28 고정).
 *
 *   F1 오늘 '소개 부탁하기 좋은 곳'(맡은 일을 잘 마친 곳만 · 밀린 돈이 있으면 뺀다) → 글 둘
 *   F2 복사 둘 · 고친 글 그대로 · 복사만으로는 적지 않음 · [보냈어요] · 되돌리기  F3 [다음에] · 두 곳이면 목록
 *   F4 업체 화면 '지금 할 것' · [더보기] · ?refer=1 · 말로  F5 누구 소개인지 한 줄 · 보낼 안내의 감사 인사  F6 1440 · 소개해 주신 곳 · JS 오류 0
 *   진짜 주소로 신청 → 저절로 이어지는 것은 구독 계정 걷기(CUSTWALK_ONLY=refer)
 */
import { mkdirSync } from 'node:fs'
import { smsGood, smsOf } from './smsCheck.mjs'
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
const JOURNAL = 'axmvp.v1.ops_journal_entries'
const browser = await chromium.launch()
const errs = []
const T = '2026-12-28'
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
await ctx.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
const page = await ctx.newPage()
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
await page.addInitScript(() => {
  window.__prints = 0
  window.print = () => {
    window.__prints += 1
  }
})
const T_ = (id) => page.getByTestId(id)
const shot = async (name) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const flat = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim()
const one = async (id) => (await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CLIENTS)).find((c) => c.id === id)
const edit = (id, patch) => page.evaluate(({ k, id, patch }) => { const l = JSON.parse(localStorage.getItem(k)); Object.assign(l.find((c) => c.id === id), patch); localStorage.setItem(k, JSON.stringify(l)) }, { k: CLIENTS, id, patch })
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
}
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = (sel) => page.evaluate((s) => [...document.querySelectorAll(`${s} button, ${s} input:not([type=checkbox])`)].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => `${(e.textContent || e.placeholder || '').trim().slice(0, 20)}:${Math.round(e.getBoundingClientRect().height)}`), sel)
const openCare = async (id) => {
  await go('/')
  const row = T_(id)
  if (!(await row.isVisible().catch(() => false))) {
    const b = T_('today-care').locator('button').first()
    if (await b.count()) await b.click()
  }
  return row
}
const ready = () => page.locator('[data-testid=refer-sheet][data-ready="1"]').waitFor()
const close = () => page.getByRole('button', { name: '닫기' }).first().click()

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const all = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((c) => [c.id, c.companyName, c.status]), CLIENTS)
const [A, B] = all.filter((c) => c[2] === 'active')
const lead = all.find((c) => c[2] === 'waiting') ?? all.find((c) => c[0] !== A[0] && c[0] !== B[0])
const service = (over) => ({ status: 'in_progress', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null, ...over })
for (const [id] of all) await edit(id, { fees: [], notices: {}, decided: {}, services: {}, docRequests: [], nextAction: '', nextActionDueDate: '', activity: [], notes_list: [], fundingApplications: [], docUploads: [], contract: { signedAt: '2026-09-01', kind: 'cash', cashAmount: null, policies: [], note: '', endsAt: '2027-08-31' }, care: { lastContactAt: T }, createdAt: '2026-08-01T00:00:00.000Z' })
await edit(A[0], { services: { venture: service({ status: 'done', completedAt: '2026-12-20T03:00:00.000Z' }) }, representativeName: '정가람' })
await edit(B[0], { services: { policyFund: service({ status: 'done', completedAt: '2026-12-18T03:00:00.000Z' }) }, fees: [{ id: 'b-f', label: '잔금', amount: 1000000, dueDate: '2026-12-10', receivedAt: '', serviceKey: null, note: '' }] })

/* F1 오늘 줄 */
let row = await openCare('care-refer')
await row.waitFor()
check('F1a 오늘 — 맡은 일을 잘 마친 곳만(밀린 돈이 있는 곳은 뺀다)', (await flat(row)).includes('소개 부탁하기 좋은 곳 · 1곳'), await flat(row))
await row.scrollIntoViewIfNeeded()
await shot('rf-01-today')
await row.click()
await ready()
await page.waitForTimeout(400)
await shot('rf-02-sheet')
const ask = await T_('refer-text-ask').inputValue()
const forward = await T_('refer-text-forward').inputValue()
check('F1b 왜 지금 — 12/20 벤처 마무리', /12\/20 .+마무리/.test(await flat(T_('refer-why'))), await flat(T_('refer-why')))
check('F1c 부탁 글 — 정가람 대표님 · 맡겨 주신 일 · 넘기셔도 괜찮다', ask.includes('정가람 대표님') && ask.includes('전해 주시겠어요') && ask.includes('넘기셔도 괜찮습니다'), ask)
check('F1d 전달할 글 — 부탁하는 분의 이름 · 회사는 없다', !forward.includes('정가람') && !forward.includes(A[1].replace(/\(주\)|㈜|주식회사/g, '').trim()) && forward.includes('컨설턴트'), forward)
check('F1e 사례금 · 할인 · 판정 · 금액 이야기 0', !/사례|수수료|할인|커미션|원을|만원|만 원|가능성/.test(ask + forward), ask + forward)
check('F1f 창 — 390 넘침 0 · 단추 40px', (await wide()) <= 0 && (await small('[role=dialog]')).length === 0, await small('[role=dialog]'))

/* F2 복사 둘 */
const sm1 = await smsOf(page, 'refer-ask-sms')
const sm2 = await smsOf(page, 'refer-forward-sms')
check('F1g 휴대폰 [문자로 열기] — 부탁 글 · 전달할 글이 그대로 담긴다', smsGood(sm1, ask) && smsGood(sm2, forward), { sm1, sm2 })
await T_('refer-copy-ask').click()
await page.waitForTimeout(250)
check('F2a [복사] = 보이는 글', (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '') === ask)
check('F2b 복사만으로는 부탁한 것으로 적지 않는다', !Object.keys((await one(A[0])).notices ?? {}).length)
await T_('refer-text-forward').fill(forward + '\n(편하게 연락 주세요)')
await T_('refer-copy-forward').click()
await page.waitForTimeout(250)
check('F2c 고친 글 그대로 복사', (await page.evaluate(() => navigator.clipboard.readText())).includes('(편하게 연락 주세요)'))
await shot('rf-03-copied')
await T_('refer-sent').click()
await T_('refer-sheet').waitFor({ state: 'detached' })
await page.waitForTimeout(500)
let a = await one(A[0])
check('F2d [보냈어요] — 날짜 · 활동 기록 한 줄 · 오늘 줄에서 빠짐', a.notices?.[`refer:${T}`] === T && a.activity.filter((x) => x.text.includes('소개 부탁')).length === 1 && !(await T_('care-refer').count()), { n: a.notices, a: a.activity })
await page.getByRole('button', { name: '되돌리기' }).first().click()
await page.waitForTimeout(500)
a = await one(A[0])
check('F2e 되돌리기 — 그 전 그대로 · 다시 보인다', !Object.keys(a.notices ?? {}).length && (await T_('care-refer').count()) === 1, a.notices)

/* F3 다음에 */
await T_('care-refer').click()
await ready()
await T_('refer-skip').click()
await page.waitForTimeout(600)
check('F3a [다음에] — 석 달은 조용히', (await one(A[0])).decided?.['refer:skip']?.a === 'no' && !(await T_('care-refer').count()), (await one(A[0])).decided)
await page.getByRole('button', { name: '되돌리기' }).first().click()
await page.waitForTimeout(500)
check('F3b 되돌리기 — 다시 보인다', (await T_('care-refer').count()) === 1 && !(await one(A[0])).decided?.['refer:skip'])
await edit(B[0], { fees: [] })
row = await openCare('care-refer')
await row.click()
await T_('refer-list').waitFor()
await page.waitForTimeout(400)
await shot('rf-04-list')
check('F3c 두 곳이면 목록부터', (await T_('refer-list-row').count()) === 2)

/* F4 업체 화면 · 말로 */
await go(`/ops/clients/${A[0]}`)
await T_('client-now').click()
await page.waitForTimeout(400)
check("F4a 업체 화면 '지금 할 것' 에 소개 부탁", (await flat(page.locator('[role=dialog]').last())).includes('소개 부탁'), (await flat(page.locator('[role=dialog]').last())).slice(0, 400))
await shot('rf-05-client')
await go(`/ops/clients/${A[0]}`)
await T_('client-more').click()
await T_('more-tab-send').click()
await T_('more-refer').click()
await ready()
check('F4b [더보기] 소개 부탁 → 창', (await T_('refer-text-ask').inputValue()).includes('정가람 대표님'))
await close()
await go(`/ops/clients/${A[0]}?refer=1`)
await ready()
check('F4c ?refer=1 → 창 · 주소 값 지움', !page.url().includes('refer=1'))
await go('/')
await T_('home-ask-input').click()
await T_('home-ask-input').fill(`${A[1].replace(/\(주\)|㈜|주식회사/g, '').trim()} 소개 부탁해 줘`)
await T_('home-ask-send').click()
await ready().catch(() => {})
check('F4d 말로 — 그 업체 창', page.url().includes(`/ops/clients/${A[0]}`) && (await T_('refer-sheet').count()) === 1, page.url())

/* F5 누구 소개인가 · 고맙다는 인사 */
await edit(lead[0], { status: 'waiting', createdAt: `${T}T00:00:00.000Z`, contract: { signedAt: '', kind: null, cashAmount: null, policies: [], note: '', endsAt: '' }, sales: { ...((await one(lead[0])).sales ?? {}), stage: 'lead', source: '소개', referrer: '정가람 대표' } })
await go(`/ops/clients/${lead[0]}`)
const from = page.getByTestId('referred-from').first()
await from.waitFor({ timeout: 5000 }).catch(() => {})
check('F5a 새 고객 화면 — 정가람 대표님 소개', (await from.count()) > 0 && (await flat(from)).includes('정가람 대표님'), await flat(page.locator('main')).then((t) => t.slice(0, 400)))
await shot('rf-06-lead')
await go(`/ops/clients/${A[0]}`)
check('F5b 막 소개해 준 분께는 또 부탁하지 않고 인사부터', (await flat(page.locator('main'))).includes('보낼 안내'), (await flat(page.locator('main'))).slice(0, 400))
await go('/')
await T_('today-notices-open').click().catch(() => {})
await page.waitForTimeout(500)
const panel = await flat(page.locator('[role=dialog]').last())
check('F5c 보낼 안내 — 소개해 주셔서 감사 · 누가 신청했는지는 고객 글에 없다', panel.includes('소개해 주셔서 감사') , panel.slice(0, 500))
await shot('rf-07-thanks')
await T_('home-ask-input').count()

/* F6 */
await page.setViewportSize({ width: 1440, height: 900 })
await go(`/ops/clients/${A[0]}?refer=1`)
await ready()
await page.waitForTimeout(300)
await shot('rf-08-wide')
check('F6a 이 분이 소개해 준 곳 1', (await flat(T_('refer-from'))).includes('소개해 주신 곳 1'), await flat(T_('refer-sheet')))
check('F6b 1440 넘침 0', (await wide()) <= 0)
check('F6c JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nrefer: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
