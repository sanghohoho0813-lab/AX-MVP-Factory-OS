/**
 * qa:progress — D-1054 진행 상황 알리기 '지금 어디까지 됐어요?'(연습 모드 · 390 · 시계 2027-01-20 고정).
 *
 *   P1 오늘 '안부 챙길 계약 고객' 안 '진행 상황 알릴 때 · 2곳' — 맡은 일이 진행 중인데 2주 넘게 소식 없음 · 통화한 곳 · 매달 받는 곳은 없음
 *   P2 창 — 몇 단계까지 · 보통 순서 걸음은 켠 채 · 내가 적은 글은 꺼 둔 채 · 돈 · '시작 전' 업무 0 · 달 고르기 없음
 *   P3 글 보기 → 문자 · 복사 → [보냈어요] → 1곳 · 활동 기록 · 되돌리기 · 2주 뒤에 다시
 *   P4 업체 화면 — '지금 할 것' · [더보기] · 말로 · 시작한 업무가 없으면 업무 탭으로
 *   P5 390 · 1440 넘침 0 · 단추 40px · JS 오류 0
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
const T = '2027-01-20'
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
const small = (sel) => page.evaluate((s) => [...document.querySelectorAll(`${s} button, ${s} input:not([type=checkbox])`)].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => `${(e.textContent || e.placeholder || '').trim().slice(0, 20)}:${Math.round(e.getBoundingClientRect().height)}`), sel)
const openCare = async () => {
  await go('/')
  const row = T_('care-progress')
  if (!(await row.isVisible().catch(() => false))) {
    const b = T_('today-care').locator('button').first()
    if (await b.count()) await b.click()
    await page.waitForTimeout(300)
  }
  return row
}
const ready = () => page.locator('[data-testid=news-sheet][data-ready="1"]').waitFor()
const undo = async () => {
  await page.getByRole('button', { name: '되돌리기' }).first().click()
  await page.waitForTimeout(500)
}

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const ids = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((c) => [c.id, c.companyName]), CLIENTS)
const [A, B, C, D, E] = ids
const service = (over) => ({ status: 'in_progress', dueDate: '', nextStep: '', note: '', startedAt: '2026-12-10T03:00:00.000Z', completedAt: null, waitingSince: null, ...over })
const base = { status: 'active', archivedAt: null, fees: [], notices: {}, decided: {}, services: {}, docRequests: [], nextAction: '', nextActionDueDate: '', activity: [{ id: 'x', at: '2027-01-15T03:00:00.000Z', kind: 'service_status', text: '업무 진행', serviceKey: null }], notes_list: [], fundingApplications: [], docUploads: [], contract: { signedAt: '2026-12-08', kind: 'cash', cashAmount: null, policies: [], note: '', endsAt: '' }, care: { lastContactAt: '' }, sales: undefined }
for (const [id] of ids) await edit(id, base)
const steps = ['서류 받기', '신청서 쓰기', '신청하기', '보완 · 심사 챙기기', '확인서 받아 드리기'].map((text, i) => ({ id: `s${i}`, text, ...(i < 2 ? { doneOn: i ? '2027-01-04' : '2026-12-20' } : {}) }))
await edit(A[0], { services: { venture: service({ dueDate: '2027-02-15', nextStep: '신청하기', steps }), policyFund: service({ nextStep: '이사회 설득하기' }) }, contactPhone: '010-1234-5678' })
await edit(B[0], { services: { patent: service({}) } })
await edit(C[0], { services: { patent: service({}) } }) // 어제 통화
await edit(D[0], { services: { patent: service({}) }, fees: [{ id: 'm', label: '자문료 1월분', amount: 300000, dueDate: '2027-01-31', receivedAt: '', serviceKey: null, note: '', monthly: 'g', monthlyDay: 31 }] }) // 매달 받는 고객
const entry = (id, over) => ({ id, workspaceId: null, ownerId: null, entryDate: '2027-01-19', entryType: 'call', content: '대표님 통화 — 일정 안내', clientId: C[0], projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: '2027-01-19T00:00:00.000Z', updatedAt: '2027-01-19T00:00:00.000Z', ...over })
await page.evaluate(({ k, list }) => localStorage.setItem(k, JSON.stringify(list)), { k: JOURNAL, list: [entry('c1', {})] })

/* P1 */
let row = await openCare()
await row.waitFor()
check('P1a 오늘 — 진행 상황 알릴 때 · 2곳(어제 통화한 곳 · 매달 받는 곳은 없음)', (await flat(row)) === '진행 상황 알릴 때 · 2곳', await flat(row))
check('P1b 업무 기록만 고친 것은 소식이 아니다 — 안부 줄에는 없다(한 곳을 두 번 띄우지 않음)', (await page.locator('[data-testid^=care-row]').count()) === 0)
await row.scrollIntoViewIfNeeded()
await shot('pr-01-today')
await row.click()
await T_('news-list').waitFor()
await page.waitForTimeout(300)
await shot('pr-02-list')
const list = await flat(page.getByRole('dialog').last())
check('P1c 여러 곳이면 목록부터 — 왜 떴는지 한 줄', (await T_('news-list-row').count()) === 2 && list.includes('진행 상황 알리기') && list.includes('2주 넘게 소식을 전하지 않은'), list)

/* P2 */
await page.locator(`[data-testid=news-list-row][data-client="${A[0]}"]`).click()
await ready()
await page.waitForTimeout(400)
await shot('pr-03-pick')
const first = await flat(T_('news-sheet'))
check('P2a 몇 단계까지 왔는지 · 목표일', /5단계 중 2단계까지 마침 \(목표 2\/15\)/.test(first), first)
check('P2b 보통 순서 그대로인 걸음은 켠 채 — 끝낸 날 · 다음 할 일', /신청서 쓰기 \(1\/4\)/.test(first) && /— 신청하기/.test(first), first)
check('P2c 내가 적은 다음 할 일 · 시작 안 한 업무 · 돈은 처음에 보이지 않는다', !/이사회|시작 전|자문료|입금/.test(first), first)
check('P2d 달 고르기 단추 없음 · 제목은 진행 상황', (await T_('news-month').count()) === 0 && (await flat(page.getByRole('dialog').last())).includes(`${A[1]} 진행 상황`))
await T_('news-more').click()
const more = await flat(T_('news-extra').first())
check('P2e 내가 적은 글은 꺼 둔 채 까닭과 함께', /고객이 봐도 되면 켜세요/.test(more) && /이사회/.test(await flat(T_('news-sheet'))) && (await T_('news-line').filter({ hasText: '이사회' }).getAttribute('data-on')) === '0', more)
check('P2f 창 — 390 넘침 0 · 단추 40px', (await wide()) <= 0 && (await small('[role=dialog]')).length === 0, await small('[role=dialog]'))

/* P3 */
await T_('news-next').click()
await T_('news-text').waitFor()
await page.waitForTimeout(600)
await shot('pr-04-text')
const shown = (await T_('news-text').innerText()).trim()
check('P3a 글 — 어디까지 왔는지 · 묶음 · 사람이 읽는 날짜 · 내부 글 0', shown.includes('맡겨 주신 일이 지금 어디까지 왔는지 알려 드립니다.') && shown.includes('[그동안 한 일]') && shown.includes('[지금 하고 있는 일]') && !/이사회|시작 전|\d{4}-\d{2}/.test(shown), shown)
const sms = await smsOf(page, 'news-sms')
check('P3b 휴대폰 [문자로 열기] = 보이는 글', smsGood(sms, shown), sms)
await T_('news-copy').click()
await page.waitForTimeout(300)
check('P3c 복사만으로 보낸 것으로 적지 않는다', (await page.evaluate(() => navigator.clipboard.readText())).trim() === shown && !Object.keys((await one(A[0])).notices ?? {}).length)
await page.emulateMedia({ media: 'print' })
const paper = await flat(page.locator('.print-document').last())
check('P3d 종이 — 진행 상황 · 켠 줄만', paper.includes('진행 상황') && /5단계 중 2단계까지/.test(paper) && !/이사회|now/.test(paper), paper)
await page.emulateMedia({ media: null })
await T_('news-sent').click()
await T_('news-sheet').waitFor({ state: 'detached' })
await page.waitForTimeout(500)
const saved = await one(A[0])
check('P3e [보냈어요] — 보낸 날로 남음 · 활동 기록 한 줄', saved.notices?.[`news:now:${T}`] === T && saved.activity.filter((a) => a.text.includes('진행 상황 알리기')).length === 1, { n: saved.notices, a: saved.activity })
check('P3f 남은 곳 1', (await T_('news-list-row').count()) === 1)
await undo()
check('P3g 되돌리기 — 그 전 그대로', !Object.keys((await one(A[0])).notices ?? {}).length && (await T_('news-list-row').count()) === 2, (await one(A[0])).notices)
await page.locator(`[data-testid=news-list-row][data-client="${B[0]}"]`).click()
await ready()
check('P3h 단추는 2주 뒤에 다시', (await flat(T_('news-skip'))) === '2주 뒤에 다시')
await T_('news-skip').click()
await page.waitForTimeout(500)
check('P3i 넘기면 빠짐 · 말은 2주 뒤', (await T_('news-list-row').count()) === 1 && (await one(B[0])).decided?.['news:now']?.a === 'no' && (await flat(page.locator('body'))).includes('2주 뒤에 다시 알려 드릴게요'), (await one(B[0])).decided)
await undo()
check('P3j 되돌리기', (await T_('news-list-row').count()) === 2)

/* P4 */
await go(`/ops/clients/${B[0]}`)
const pill = page.locator('[data-testid^=client-now]').first()
check("P4a 업체 화면 '지금 할 것' — 진행 상황 알리기", (await flat(pill).catch(() => '')).includes('진행 상황 알리기'), await flat(page.locator('main')).then((t) => t.slice(0, 400)))
await shot('pr-05-client')
await pill.click()
await ready()
check('P4b 누르면 그 창 — 진행 상황', (await T_('news-sheet').getAttribute('data-ym')) === 'now')
await go(`/ops/clients/${C[0]}`)
check('P4c 어제 통화한 곳에는 뜨지 않는다', !(await flat(page.locator('main'))).includes('진행 상황 알리기'))
await T_('client-more').click()
await page.waitForTimeout(200)
await shot('pr-06-more')
await T_('more-tab-send').click()
await T_('more-status-report').click()
await ready()
check('P4d [더보기] 로는 언제든', (await T_('news-sheet').getAttribute('data-ym')) === 'now' && !(await T_('news-skip').count()))
await go(`/ops/clients/${E[0]}`)
await T_('client-more').click()
await T_('more-tab-send').click()
await T_('more-status-report').click()
await page.waitForTimeout(500)
check('P4e 시작한 업무가 없으면 빈 창 대신 업무 탭으로', page.url().includes('tab=work') && !(await T_('news-sheet').count()) && (await flat(page.locator('body'))).includes('아직 시작한 업무가 없어요'), page.url())
await go('/')
await T_('home-ask-input').click()
await T_('home-ask-input').fill(`${A[1].replace(/\(주\)|㈜|주식회사/g, '').trim()} 진행 상황 고객에게 보낼 문구 만들어 줘`)
await T_('home-ask-send').click()
await ready().catch(() => {})
check('P4f 말로 — 그 업체 창', page.url().includes(`/ops/clients/${A[0]}`) && (await T_('news-sheet').getAttribute('data-ym').catch(() => '')) === 'now', page.url())

/* P5 */
await page.setViewportSize({ width: 1440, height: 900 })
row = await openCare()
await row.click()
await T_('news-list').waitFor()
await page.locator(`[data-testid=news-list-row][data-client="${A[0]}"]`).click()
await ready()
await page.waitForTimeout(300)
await shot('pr-07-wide')
/* P6 D-1057 — 내부 글이 모르는 새 고객에게 나가지 않게 */
await page.setViewportSize({ width: 390, height: 844 })
await page.evaluate(() => sessionStorage.clear())
const own = (doneTo) => ['서류 받기', '실사 준비', '매출 부풀린 것 고치기', '신청하기'].map((text, i) => ({ id: `w${i}`, text, ...(i < doneTo ? { doneOn: '2027-01-10' } : {}) }))
await edit(A[0], { notices: {}, services: { venture: service({ dueDate: '2027-02-10', nextStep: '실사 준비', steps: own(1) }) } })
await go(`/ops/clients/${A[0]}?news=now`)
await ready()
await T_('news-more').click()
const ask = T_('news-line').filter({ hasText: '실사 준비' })
await ask.locator('input[type=checkbox]').check()
await T_('news-own').fill('취업규칙 초안 검토 중')
await go(`/ops/clients/${A[0]}?news=now`)
await ready()
check('P6a 켜 둔 줄은 다시 열어도 그대로 — 접힌 칸에 숨지 않는다 · 직접 적던 글도 남는다', (await ask.getAttribute('data-on').catch(() => '')) === '1' && (await ask.isVisible()) && (await T_('news-own').inputValue()) === '취업규칙 초안 검토 중')
await T_('news-own').fill('')
await edit(A[0], { services: { venture: service({ dueDate: '2027-02-10', nextStep: '매출 부풀린 것 고치기', steps: own(2) }) } })
await go(`/ops/clients/${A[0]}?news=now`)
await ready()
await T_('news-next').click()
await T_('news-text').waitFor()
const moved = await flat(T_('news-text'))
check('P6b 다음 걸음으로 넘어가면 앞서 켠 것이 옮겨 붙지 않는다', !/부풀린/.test(moved) && /4단계 중 2단계까지/.test(moved), moved)
await go(`/ops/clients/${A[0]}?report=1`)
await T_('report-preview').waitFor()
const paper2 = await flat(T_('report-preview'))
const box = T_('report-own-steps')
check('P6c 성과 보고서 — 내가 적은 다음 할 일은 종이에서 빼 두고 묻는다', !/부풀린/.test(paper2) && /부풀린/.test(await flat(box)) && !(await box.locator('input').isChecked()), paper2)
await shot('pr-10-report')
await box.locator('input').check()
check('P6d 켜면 들어간다 · 390 넘침 0', /다음: 매출 부풀린 것 고치기/.test(await flat(T_('report-preview'))) && (await wide()) <= 0)
await edit(A[0], { services: { venture: service({ status: 'done', completedAt: '2026-11-20T03:00:00.000Z', nextStep: '', steps: own(4).map((x) => ({ ...x, doneOn: '2026-11-19' })) }) } })
await go(`/ops/clients/${A[0]}?tab=work&svc=venture`)
const sel = page.locator('#venture select').first()
await sel.selectOption('in_progress')
await page.waitForTimeout(600)
let v = (await one(A[0])).services.venture
check('P6e 두 달 전에 끝낸 업무를 다시 시작하면 첫 걸음부터 — 알림', v.status === 'in_progress' && v.steps.every((x) => !x.doneOn) && v.nextStep === '서류 받기' && (await flat(page.locator('body'))).includes('첫 걸음부터 다시 시작해요'), v)
await undo()
v = (await one(A[0])).services.venture
check('P6f 되돌리기 — 끝낸 날 · 끝낸 걸음 그대로', v.status === 'done' && v.completedAt === '2026-11-20T03:00:00.000Z' && v.steps.every((x) => x.doneOn), v)
await page.setViewportSize({ width: 1440, height: 900 })
check('P5 1440 넘침 0 · JS 오류 0', (await wide()) <= 0 && errs.length === 0, errs)

console.log(`progress: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
