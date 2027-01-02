/**
 * qa:monthnews — D-1021 이번 달 한 일 알리기(연습 모드 · 390 · 시계 2026-12-28 고정).
 *
 *   N1 오늘 '안부 챙길 계약 고객' 맨 위 '12월 한 일 알리기 · 2곳' → 목록 → 창 — 기록에서 뽑은 줄(업무 · 통화 · 만난 날 · 서류) · 내부 글은 '더 넣을 수 있는 것' 에 꺼 둔 채
 *   N2 켜고 끄기 · 고치기 · 직접 적기 → 닫았다 다시 열어도 그대로
 *   N3 글 보기 → [문구 복사] = 보이는 글 → 복사만으로는 '보냄' 이 아니다 → [보냈어요] → 1곳 · 되돌리기 → 2곳
 *   N4 이번 달은 넘기기 → 줄에서 빠짐 · 되돌리기
 *   N5 업체 화면 — '지금 할 것' · [더보기] · ?news=1 · 말로 · 달 바꾸기 · 기록이 없으면 지어내지 않음
 *   N6 종이 — 고객에게 보일 것만 · N7 390/1440 넘침 0 · 단추 40px · JS 오류 0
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
const openCare = async () => {
  await go('/')
  const row = T_('care-news')
  if (!(await row.isVisible().catch(() => false))) {
    const b = T_('today-care').locator('button').first()
    if (await b.count()) await b.click()
  }
  return row
}
const ready = () => page.locator('[data-testid=news-sheet][data-ready="1"]').waitFor()
const lineOn = (text) => T_('news-line').filter({ hasText: text }).first().getAttribute('data-on')

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(seedScript())
const ids = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((c) => [c.id, c.companyName, c.status]), CLIENTS)
const [A, B] = ids.filter((c) => c[2] === 'active')
const fee = (id, day) => ({ id: `${id}-f`, label: '자문료 12월분', amount: 300000, dueDate: `2026-12-${day}`, receivedAt: '', serviceKey: null, note: '', monthly: `${id}-m`, monthlyDay: Number(day) })
const service = (over) => ({ status: 'in_progress', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null, ...over })
for (const [id] of ids) await edit(id, { fees: [], notices: {}, services: {}, docRequests: [], nextAction: '', nextActionDueDate: '', activity: [], notes_list: [], fundingApplications: [], docUploads: [], contract: { signedAt: '2026-09-01', kind: 'cash', cashAmount: null, policies: [], note: '', endsAt: '2027-08-31' }, care: { lastContactAt: T } })
await edit(A[0], { fees: [fee('a', '31')], services: { venture: service({ status: 'done', completedAt: '2026-12-14T03:00:00.000Z' }), policyFund: service({ startedAt: '2026-12-10T03:00:00.000Z', dueDate: '2027-01-20', nextStep: '이사회 설득하기' }) }, nextAction: '중간 점검 미팅 · 오후 2시', nextActionDueDate: '2027-01-07' })
await edit(B[0], { fees: [fee('b', '30')] })
const entry = (id, over) => ({ id, workspaceId: null, ownerId: null, entryDate: '2026-12-10', entryType: 'follow_up', content: '', clientId: A[0], projectId: null, serviceKey: null, dueDate: '2026-12-10', pinned: false, completed: true, completedAt: '2026-12-10T03:00:00.000Z', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-10T03:00:00.000Z', ...over })
await page.evaluate(({ k, list }) => localStorage.setItem(k, JSON.stringify(list)), {
  k: JOURNAL,
  list: [
    entry('n1', { entryType: 'call', entryDate: '2026-12-03', content: '대출 이자 부담된다고 하심' }),
    entry('n2', { content: '오후 3시 방문', completedAt: '2026-12-11T06:00:00.000Z' }),
    entry('n3', { content: '사업계획서 초안 쓰기', completedAt: '2026-12-15T06:00:00.000Z' }),
    entry('n4', { content: '잔금 독촉', completedAt: '2026-12-16T06:00:00.000Z' }),
    entry('n5', { entryType: 'note', content: '대표님 성격이 급하심', completed: false, completedAt: null }),
  ],
})

/* N1 */
let row = await openCare()
await row.waitFor()
check('N1a 오늘 — 12월 한 일 알리기 · 2곳', (await flat(row)).includes('12월 한 일 알리기 · 2곳'), await flat(row))
await row.scrollIntoViewIfNeeded()
await shot('mn-01-today')
await row.click()
await T_('news-list').waitFor()
await page.waitForTimeout(400)
await shot('mn-02-list')
check('N1b 여러 곳이면 목록부터', (await T_('news-list-row').count()) === 2 && !(await T_('news-sheet').count()))
await page.locator(`[data-testid=news-list-row][data-client="${A[0]}"]`).click()
await ready()
await page.waitForTimeout(400)
await shot('mn-03-pick')
const did = await flat(T_('news-group-did'))
check('N1c 기록에서 뽑은 줄 — 끝낸 업무 · 만난 날 · 통화한 날', did.includes('마무리 (12/14)') && did.includes('만나 뵌 날 — 12/11') && did.includes('통화드린 날 — 12/3'), did)
check('N1d 진행 중 · 앞으로 — 목표일 · 다음 약속', (await flat(T_('news-group-doing'))).includes('시작 (목표 1/20)') && (await flat(T_('news-group-next'))).includes('1/7 오후 2시 중간 점검 미팅'), await flat(T_('news-sheet')))
const first = await flat(T_('news-sheet'))
check('N1e 업무 일기에 적은 말 · 돈 · 내 메모는 보이지 않는다', !/대출|성격|독촉|이사회|초안/.test(first), first)
await T_('news-more').click()
const extra = await flat(T_('news-sheet'))
check('N1f 내가 끝낸 할 일 · 업무의 다음 할 일 · 자문료는 꺼 둔 채 까닭과 함께', extra.includes('사업계획서 초안 쓰기') && extra.includes('내가 끝낸 할 일이에요') && extra.includes('이사회') && (await lineOn('초안 쓰기')) === '0' && (await lineOn('이사회')) === '0' && (await lineOn('자문료')) === '0' && !/독촉|대출|성격/.test(extra), extra)
await shot('mn-04-more')
check('N1g 창 — 390 넘침 0 · 단추 40px', (await wide()) <= 0 && (await small('[role=dialog]')).length === 0, await small('[role=dialog]'))

/* N2 */
await T_('news-line').filter({ hasText: '초안 쓰기' }).locator('input[type=checkbox]').check()
await T_('news-line').filter({ hasText: '초안 쓰기' }).getByTestId('news-line-edit').click()
await T_('news-line-input').fill('사업계획서 초안 작성')
await T_('news-line-input').press('Enter')
await T_('news-line').filter({ hasText: '통화드린 날' }).locator('input[type=checkbox]').uncheck()
await T_('news-own-next').click()
await T_('news-own').fill('정책자금 신청 서류 점검')
await T_('news-own-add').click()
await page.getByRole('button', { name: '닫기' }).first().click()
await T_('news-list').waitFor()
await page.locator(`[data-testid=news-list-row][data-client="${A[0]}"]`).click()
await ready()
if (!(await T_('news-extra').count())) await T_('news-more').click()
check('N2 켜고 끄기 · 고친 글 · 직접 적은 줄이 닫았다 열어도 그대로', (await lineOn('사업계획서 초안 작성')) === '1' && (await lineOn('통화드린 날')) === '0' && (await lineOn('정책자금 신청 서류 점검')) === '1', await flat(T_('news-sheet')))

/* N3 */
await T_('news-next').click()
await T_('news-text').waitFor()
await page.waitForTimeout(600)
await shot('mn-05-text')
const shown = (await T_('news-text').innerText()).trim()
check('N3a 글 — 인사 · 묶음 · 켠 줄만', /^안녕하세요, .+님\. /.test(shown) && shown.includes('[12월에 한 일]') && shown.includes('· 사업계획서 초안 작성') && shown.includes('· 정책자금 신청 서류 점검') && !/통화드린|이사회|자문료|독촉/.test(shown), shown)
const smNews = await smsOf(page, 'news-sms')
check('N3s 휴대폰 [문자로 열기] = 보이는 글', smsGood(smNews, shown), smNews)
await T_('news-copy').click()
await page.waitForTimeout(300)
const clip = (await page.evaluate(() => navigator.clipboard.readText())).trim()
check('N3b 복사 = 보이는 글 · 복사만으로 보낸 것으로 적지 않는다', clip === shown && !(await one(A[0])).notices?.['news:2026-12'], clip)
await page.emulateMedia({ media: 'print' })
const paper = page.locator('.print-document').last()
const paperText = await flat(paper)
check('N6 종이 — 회사 · 12월 한 일 · 켠 줄만 · 내부 글 0', (await paper.isVisible()) && paperText.includes('12월 한 일') && paperText.includes('사업계획서 초안 작성') && !/이사회|독촉|대출|성격|통화드린/.test(paperText), paperText)
if (SHOTS) await page.screenshot({ path: `${SHOTS}/mn-06-paper.png` })
await page.emulateMedia({ media: null })
await T_('news-print').click()
check('N6b [인쇄] 한 번', (await page.evaluate(() => window.__prints)) === 1)
await T_('news-sent').click()
await T_('news-sheet').waitFor({ state: 'detached' })
await page.waitForTimeout(500)
const saved = await one(A[0])
check('N3c [보냈어요] — 그 달 한 번 · 활동 기록 한 줄', saved.notices?.['news:2026-12'] === T && saved.activity.filter((a) => a.text.includes('12월 한 일 알리기')).length === 1, { n: saved.notices, a: saved.activity })
check('N3d 남은 곳 1 — 목록에서 빠짐', (await T_('news-list-row').count()) === 1)
await page.getByRole('button', { name: '되돌리기' }).first().click()
await page.waitForTimeout(500)
check('N3e 되돌리기 — 그 전 그대로', !(await one(A[0])).notices?.['news:2026-12'] && (await T_('news-list-row').count()) === 2, (await one(A[0])).notices)

/* N4 */
await page.locator(`[data-testid=news-list-row][data-client="${B[0]}"]`).click()
await ready()
check('N5e 기록이 없으면 지어내지 않고 적어 달라고 — [글 보기] 꺼짐', (await T_('news-empty').count()) === 1 && (await T_('news-next').isDisabled()), await flat(T_('news-sheet')))
await shot('mn-07-empty')
await T_('news-skip').click()
await page.waitForTimeout(600)
check('N4a 이번 달은 넘기기 — 빠짐', (await T_('news-list-row').count()) === 1 && (await one(B[0])).decided?.['news:2026-12']?.a === 'no', (await one(B[0])).decided)
await page.getByRole('button', { name: '되돌리기' }).first().click()
await page.waitForTimeout(500)
check('N4b 되돌리기 — 다시', (await T_('news-list-row').count()) === 2 && !(await one(B[0])).decided?.['news:2026-12'])

/* N5 */
await go(`/ops/clients/${B[0]}`)
const pill = page.locator('[data-testid^=client-now]').first()
check("N5a 업체 화면 '지금 할 것' 에 12월 한 일 알리기", (await flat(page.locator('main'))).includes('한 일 알리기'), await pill.innerText().catch(() => ''))
await shot('mn-08-client')
await T_('client-more').click()
await T_('more-tab-send').click()
await T_('more-month-news').click()
await ready()
await T_('news-month').click()
await page.waitForTimeout(300)
check('N5b [더보기] → 창 · 지난달 것으로 바꾸면 11월', (await T_('news-sheet').getAttribute('data-ym')) === '2026-11')
await T_('news-own').fill('취업규칙 검토')
check('N5b2 직접 적기만 해도 [글 보기] 켜짐', await T_('news-next').isEnabled())
await T_('news-next').click()
check('N5b3 넣기를 안 눌러도 적던 줄이 글에', (await T_('news-text').innerText()).includes('[11월에 한 일]\n· 취업규칙 검토'), await T_('news-text').innerText())
await go(`/ops/clients/${B[0]}?news=1`)
await ready()
check('N5c ?news=1 → 창 · 주소 값 지움', !page.url().includes('news=1'))
await go('/')
await T_('home-ask-input').click()
await T_('home-ask-input').fill(`${A[1].replace(/\(주\)|㈜|주식회사/g, '').trim()} 이번 달 한 일 보낼 글 써 줘`)
await T_('home-ask-send').click()
await ready().catch(() => {})
check('N5d 말로 — 그 업체 창', page.url().includes(`/ops/clients/${A[0]}`) && (await T_('news-sheet').count()) === 1, page.url())
await ctx.clock.setFixedTime(new Date('2027-01-15T10:00:00+09:00'))
await go(`/ops/clients/${A[0]}`)
check('N5f 10일이 지나면 먼저 챙기지 않는다', !(await flat(page.locator('main'))).includes('한 일 알리기'))
await go('/')
check('N5g 오늘에도 없다', !(await T_('care-news').count()))

/* N7 */
await ctx.clock.setFixedTime(new Date(`${T}T10:00:00+09:00`))
await page.setViewportSize({ width: 1440, height: 900 })
await go(`/ops/clients/${A[0]}?news=1`)
await ready()
await page.waitForTimeout(300)
await shot('mn-09-wide')
check('N7a 1440 넘침 0', (await wide()) <= 0)
check('N7b JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nmonthnews: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
