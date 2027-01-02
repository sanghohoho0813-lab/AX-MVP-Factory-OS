/**
 * qa:review — D-1058 고객 후기(연습 모드 · 390 · 시계 2026-12-28 고정).
 *
 *   V1 오늘 '소개 부탁하기 좋은 곳' 창에서 [후기 부탁] 으로 바꾸기 → 글(물어볼 셋 · 써도 될지) · 복사 · [보냈어요] → 오늘 줄도 빠짐(부탁은 한 번에 하나) · 되돌리기
 *   V2 업체 화면 [더보기] → 받은 후기 적기: 고르기 전 저장 꺼짐 · 이름 가림 · 금액 문장 꺼 둠 · 창을 닫아도 적던 글 남음 → 저장 → 고치기 → 지우기/되돌리기
 *   V3 글 쓰기 사례 판 [받은 후기도 넣기] → 이름 가린 한 줄  V4 '아직 안 여쭤봤어요' 는 글 쓰기에 안 나온다 · 말로 여는 길 · 1440 · JS 오류 0
 *   제안서에 넣는 길은 구독 계정 걷기(qa:offersheet)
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
const browser = await chromium.launch()
const errs = []
const T = '2026-12-28'
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
await ctx.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
const page = await ctx.newPage()
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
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
const small = (sel) => page.evaluate((s) => [...document.querySelectorAll(`${s} button, ${s} input:not([type=checkbox])`)].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => (e.innerText || e.getAttribute('aria-label') || '').trim()), sel)

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const all = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((c) => [c.id, c.companyName, c.status]), CLIENTS)
const [A] = all.filter((c) => c[2] === 'active')
const service = (over) => ({ status: 'in_progress', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null, ...over })
for (const [id] of all) await edit(id, { fees: [], notices: {}, decided: {}, services: {}, docRequests: [], nextAction: '', nextActionDueDate: '', activity: [], notes_list: [], fundingApplications: [] })
await edit(A[0], { services: { venture: service({ status: 'done', completedAt: '2026-12-20T03:00:00.000Z' }), policyFund: service({}) }, representativeName: '정가람', contactPhone: '010-1111-2222', businessAddress: '경기 안산시 1', industry: '제조업' })
const core = A[1].replace(/\(주\)|㈜|주식회사/g, '').trim()

/* V1 부탁 */
await go('/')
if (!(await T_('care-refer').isVisible().catch(() => false))) await T_('today-care').locator('button').first().click()
await T_('care-refer').click()
await page.locator('[data-testid=refer-sheet][data-ready="1"]').waitFor()
await T_('ask-mode-review').click()
await T_('review-sheet').waitFor()
await page.waitForTimeout(300)
await shot('rv-01-ask')
const ask = await T_('review-ask').inputValue()
check('V1a 부탁 글 — 정가람 대표님 · 맡겨 주신 일 · 물어볼 셋 · 써도 될지', ask.includes('정가람 대표님') && /벤처/.test(ask) && ask.includes('3. ') && ask.includes('써도 될지') && !/수수료|할인|만원|가능성/.test(ask), ask)
check('V1b 390 넘침 0 · 단추 40px', (await wide()) <= 0 && (await small('[role=dialog]')).length === 0, await small('[role=dialog]'))
const sm = await smsOf(page, 'review-sms')
check('V1c [문자로 열기] 에 그 글 그대로', smsGood(sm, ask), sm)
await T_('review-copy').click()
await page.waitForTimeout(250)
check('V1d 복사 = 보이는 글 · 복사만으로는 적지 않는다', (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '') === ask && !Object.keys((await one(A[0])).notices ?? {}).length)
await T_('review-sent').click()
await T_('review-sheet').waitFor({ state: 'detached' })
await page.waitForTimeout(500)
let a = await one(A[0])
check('V1e [보냈어요] — 날짜 · 활동 한 줄 · 소개 부탁 줄도 조용', a.notices?.[`review:${T}`] === T && a.activity.filter((x) => x.text.includes('후기 부탁')).length === 1 && !(await T_('care-refer').count()), { n: a.notices, a: a.activity?.[0] })
await page.getByRole('button', { name: '되돌리기' }).first().click()
await page.waitForTimeout(500)
check('V1f 되돌리기 — 다시 보인다', (await T_('care-refer').count()) === 1 && !Object.keys((await one(A[0])).notices ?? {}).length)

/* V2 받은 후기 적기 */
await edit(A[0], { notices: { [`review:${T}`]: T } })
await go(`/ops/clients/${A[0]}`)
await T_('client-more').click().catch(async () => page.getByRole('button', { name: /더보기/ }).first().click())
await T_('more-tab-send').click()
await T_('more-review').click()
await T_('review-sheet').waitFor()
check('V2a 부탁한 날이 보인다', /12\/28에 부탁드렸어요/.test(await flat(T_('review-sheet'))), await flat(T_('review-sheet')))
await T_('review-write').click()
await T_('review-form').waitFor()
check('V2b 받은 글을 넣기 전에는 저장 못 함', (await T_('review-save').isDisabled()) && /받은 글/.test(await flat(T_('review-save'))))
const SAID = `처음에는 뭘 준비해야 할지 막막했어요. ${core} 직원들도 많이 배웠습니다!\n지원금 3천만원 받았어요\n정가람 대표가 적극 추천합니다`
await T_('review-text').fill(SAID)
check('V2c 써도 되는지 고르기 전에도 저장 못 함', (await T_('review-save').isDisabled()) && /써도 되는지/.test(await flat(T_('review-save'))))
await page.getByRole('button', { name: '닫기' }).first().click()
await page.waitForTimeout(300)
await go(`/ops/clients/${A[0]}?refer=got`)
await T_('review-form').waitFor()
check('V2d 창을 닫았다 와도 붙여 넣은 글이 남아 있다 · 주소 값은 지움', (await T_('review-text').inputValue()) === SAID && !page.url().includes('refer='), page.url())
await page.locator('[data-testid=review-use][data-use=hidden]').click()
await page.waitForTimeout(200)
const prev = await flat(T_('review-preview'))
check('V2e 이름 가린 채 · 금액 문장은 꺼 둔 채', !prev.includes(core) && !prev.includes('정가람') && !/3천/.test(prev) && /막막했어요/.test(prev) && /경기 제조업 회사 대표님/.test(prev), prev)
check('V2f 문장 넷 · 꺼진 것 하나', (await T_('review-sentence').count()) === 4 && (await page.locator('[data-testid=review-sentence]:checked').count()) === 3)
await shot('rv-02-form')
await T_('review-preview').scrollIntoViewIfNeeded()
await shot('rv-03-preview')
await page.locator('[data-testid=review-hide][data-part=region]').click()
check('V2g 지역 빼기', /- 제조업 회사 대표님/.test(await flat(T_('review-preview'))), await flat(T_('review-preview')))
check('V2h 390 넘침 0 · 단추 40px', (await wide()) <= 0 && (await small('[role=dialog]')).length === 0, await small('[role=dialog]'))
await T_('review-save').click()
await T_('review-list').waitFor()
a = await one(A[0])
check('V2i 저장 — 받은 글 그대로 · 허락 · 받은 날 · 활동 기록', a.reviews?.length === 1 && a.reviews[0].text === SAID && a.reviews[0].use === 'hidden' && a.reviews[0].at === T && a.reviews[0].off?.length === 1 && /후기 받음/.test(a.activity[0].text), a.reviews)
await page.waitForTimeout(300)
await shot('rv-04-list')
await T_('review-copy-one').click()
await page.waitForTimeout(200)
const clip = await page.evaluate(() => navigator.clipboard.readText())
check('V2j [복사] = 이름 가린 말', !clip.includes(core) && !clip.includes('정가람') && /- 제조업 회사 대표님/.test(clip), clip)
await T_('review-remove').click()
await page.waitForTimeout(500)
check('V2k 지우기', !(await one(A[0])).reviews?.length)
await page.getByRole('button', { name: '되돌리기' }).last().click()
await page.waitForTimeout(500)
check('V2l 되돌리기 — 그대로 돌아온다', (await one(A[0])).reviews?.[0]?.text === SAID && (await T_('review-row').count()) === 1)

/* V3 글 쓰기 */
await go(`/marketing/threads?case=${A[0]}`)
const said = page.locator('[data-testid$=-case-said]')
await said.waitFor({ timeout: 8000 }).catch(() => {})
check('V3a 사례 판에 [받은 후기도 넣기] — 꺼 둔 채', (await said.count()) === 1 && !(await said.isChecked()))
await said.check()
await page.waitForTimeout(200)
const dlg = await flat(page.locator('[data-testid$=-case-preview]'))
check('V3b 켜면 이름 가린 말이 붙는다', /고객이 한 말: "/.test(dlg) && !dlg.split('이름은 글에 들어가지 않아요')[1].includes(core), dlg)
await shot('rv-05-case')

/* V5 대표 · 팀장의 상품 · 제안 — 방문 리포트(대표님 공유용)에 허락받은 말(D-1066) */
const other = all.find((c) => c[0] !== A[0])
await edit(other[0], { status: 'waiting', sales: { stage: 'proposal', source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: '', proposal: { packages: ['연구소 설립'], feeManwon: 0, status: '제안 전', monthly: null, at: T } } })
await go(`/sales/proposal?client=${other[0]}`)
await page.waitForTimeout(400)
const docOf = async () => (await T_('proposal-doc').count()) ? (await T_('proposal-doc').innerText()) : ''
const plain = await docOf()
await T_('offer-voices-open').click()
await T_('offer-voice').first().click()
await page.waitForTimeout(300)
const withVoice = await docOf()
check('V5a 상품 · 제안 — 허락받은 후기를 고르면 방문 리포트에 이름 가려 들어간다', plain.length > 200 && !plain.includes('먼저 함께한 분의 말씀') && withVoice.includes('■ 먼저 함께한 분의 말씀') && !withVoice.includes(core) && withVoice.indexOf('먼저 함께한') < withVoice.indexOf('다음 미팅 제안'), { plain: plain.slice(0, 120), withVoice: withVoice.slice(-500) })
await T_('offer-voices').scrollIntoViewIfNeeded()
await shot('rv-05b-proposal')
check('V5b 필요 서류에는 고르기 칸이 없다 · 넘침 0', await (async () => { await page.getByTestId('proposal-docs').getByRole('button', { name: /필요 서류/ }).click(); await page.waitForTimeout(200); return (await T_('offer-voices').count()) === 0 && !(await docOf()).includes('먼저 함께한') && (await wide()) <= 0 })())
await edit(A[0], { reviews: [{ id: 'x', at: T, text: SAID, use: 'no' }] })
await go(`/sales/proposal?client=${other[0]}`)
check('V5c 허락이 없는 후기는 고르기 칸에 나오지 않는다', (await T_('offer-voices').count()) === 0 && !(await docOf()).includes('먼저 함께한'))

/* V6 함께한 결과(D-1099) — 기록에서 센 것만 · 고른 것만 · 이름 0 · 저장은 열쇠만 */
const grantApp = (id) => ({ id, programName: '초기창업패키지', institution: '', status: 'selected', applyDueDate: '', submittedAt: '2026-10-01', resultAt: '2026-11-01', requestedAmount: null, approvedAmount: 50000000, note: '', noticeId: 'n1', docs: [], createdAt: T, updatedAt: T })
await edit(A[0], { fundingApplications: [grantApp('g1'), grantApp('g2')] })
await go(`/sales/proposal?client=${other[0]}`)
await page.waitForTimeout(300)
check('V6a 함께한 결과 칸 — 처음엔 접힌 채 · 문서에는 없다', /함께한 결과 넣기\(선택\)$/.test(await flat(T_('offer-track-open'))) && !(await docOf()).includes('함께한 결과'), await flat(T_('offer-track-open')))
await T_('offer-track-open').click()
const trackText = await flat(T_('offer-track'))
check('V6b 선정 · 마친 일 — 기록에서 센 수', /정부 지원사업 선정 — 함께한 회사 1곳 · 2건/.test(trackText) && /벤처인증 — 함께한 회사 1곳/.test(trackText), trackText)
await page.locator('[data-testid="offer-track-item"][data-key="grant"]').click()
await page.waitForTimeout(300)
const withTrack = await docOf()
check('V6c 고르면 방문 리포트에 — 회사 이름 0', /■ 지금까지 함께한 결과\n· 정부 지원사업 선정 — 함께한 회사 1곳 · 2건/.test(withTrack) && !withTrack.split('■ 지금까지 함께한 결과')[1].slice(0, 120).includes(core), withTrack.slice(withTrack.indexOf('■ 지금까지'), withTrack.indexOf('■ 지금까지') + 200))
await T_('offer-track').scrollIntoViewIfNeeded()
await shot('rv-06-track')
check('V6d 넘침 0 · 40px 아래 단추 0', (await wide()) <= 1 && (await small('[data-testid="offer-track"]')).length === 0, [await wide(), await small('[data-testid="offer-track"]')])
await T_('recommended').getByRole('button').first().click()
await page.getByRole('button', { name: '제안 저장' }).click()
await page.waitForTimeout(600)
const savedOffer = (await one(other[0])).sales?.proposal
check('V6e 저장에는 열쇠만(숫자는 볼 때마다 다시 센다)', savedOffer?.results?.join() === 'grant' && !JSON.stringify(savedOffer).includes('2건'), savedOffer)
await edit(A[0], { fundingApplications: [grantApp('g1')] })
await go(`/sales/proposal?client=${other[0]}`)
await page.waitForTimeout(300)
check('V6f 기록이 바뀌면 그 숫자로', /정부 지원사업 선정 — 함께한 회사 1곳(?! · )/.test(await docOf()), (await docOf()).slice(-900))

/* V8 받은 고용지원금도 센다(D-1102) — 모듈에서 [수령 확인] 한 회차만 · 금액 · 직원 이름 0 */
await page.evaluate(({ client }) => {
  const key = 'axmvp.module.employment.employees'
  const at = '2026-12-01T00:00:00.000Z'
  const row = (id, name, rounds) => ({ id, clientId: client, createdAt: at, updatedAt: at, data: { _v: 'orig', name, programId: 'youth_jump', hireDate: '2026-02-02', rounds } })
  const rows = [row('re1', '김견본', [{ label: '1회차', isPaid: true, received: 3600000, paidDate: '2026-09-30' }, { label: '2회차', isPaid: false, received: 0, paidDate: '' }]), row('re2', '이견본', [{ label: '1회차', isPaid: false, received: 0, paidDate: '' }])]
  localStorage.setItem(key, JSON.stringify([...JSON.parse(localStorage.getItem(key) || '[]').filter((r) => !['re1', 're2'].includes(r.id)), ...rows]))
}, { client: A[0] })
await go(`/sales/proposal?client=${other[0]}`)
await page.waitForTimeout(300)
await T_('offer-track-open').click()
await page.locator('[data-testid="offer-track-item"][data-key="subsidy"]').click()
await page.waitForTimeout(300)
const hired = await docOf()
check('V8a 고용지원금을 받은 회사 수 — 문서에 · 금액 · 직원 이름 0', /· 고용지원금 — 함께한 회사 1곳/.test(hired) && !/견본|360만|3,600,000/.test(hired), hired.slice(hired.indexOf('■ 지금까지'), hired.indexOf('■ 지금까지') + 220))
await T_('offer-track').scrollIntoViewIfNeeded()
await shot('rv-08-hiring')
check('V8b 넘침 0', (await wide()) <= 1)

/* V7 내 정보 — 확인된 사실에 넣기 */
await go('/me?open=me')
await T_('track-fact-put').click()
await page.waitForTimeout(700)
const factText = await T_('me-facts').inputValue()
check('V7a 업체 기록에서 센 한 줄 — 오늘 기준 · 이름 0', /2026년 12월까지 기록 기준 — 정부 지원사업 선정 1곳, 고용지원금 1곳, 벤처인증 1곳/.test(factText) && !/견본|360/.test(factText) && !factText.includes(core), factText)
await T_('track-fact-put').click()
await page.waitForTimeout(500)
check('V7b 또 눌러도 한 줄', (await T_('me-facts').inputValue()) === factText)
await T_('track-fact').scrollIntoViewIfNeeded()
await shot('rv-07-me')
check('V7c 저장은 사람이 — 저장 전에는 그대로 · 넘침 0', (await T_('me-save').isEnabled()) && (await wide()) <= 1)

/* V4 아직 안 여쭌 후기 · 말 · 1440 */
await edit(A[0], { reviews: [{ id: 'x', at: T, text: SAID, use: 'no' }] })
await go(`/marketing/threads?case=${A[0]}`)
await page.locator('[data-testid$=-case-preview]').waitFor()
check('V4a 아직 안 여쭌 후기는 글 쓰기에 안 나온다', (await page.locator('[data-testid$=-case-said]').count()) === 0)
await go(`/ops/clients/${A[0]}?refer=review`)
await T_('review-sheet').waitFor()
check('V4b 업체 창에는 보이되 [복사] 없음', (await T_('review-row').count()) === 1 && (await T_('review-copy-one').count()) === 0 && /아직 안 씀/.test(await flat(T_('review-row'))))
await page.setViewportSize({ width: 1440, height: 900 })
await go(`/ops/clients/${A[0]}?refer=got`)
await T_('review-form').waitFor()
await shot('rv-06-wide')
check('V4c 1440 넘침 0 · JS 오류 0', (await wide()) <= 0 && errs.length === 0, errs)

console.log(`\nqa:review — ${pass} 통과 · ${fail} 실패`)
await browser.close()
process.exit(fail ? 1 : 0)
