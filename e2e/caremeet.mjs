/**
 * qa:caremeet — D-1112 계약한 고객을 만나기 전 한 장(연습 모드 · 날짜 고정 · 외부 발송 0).
 *
 *   C1 오늘 · 내일 만날 약속 줄 [미팅 준비 →] → '만나서 여쭐 것'(클로징 · 1차 미팅 · 2차 미팅 전에 제안서 0)
 *   C2 여쭐 말 — 안 온 서류(며칠째) · 진단서 반응 · 들은 계획 · 더 보기 · [여쭐 말 복사] 에 돈 · 나만 볼 글 0
 *   C3 접힌 줄 — 만나기 전에 끝낼 일 · 지난 만남 뒤 한 일(그 전 일은 빠짐 · 내가 끝낸 할 일은 나만 보기) · 지난번 이야기 · 돈 → [드릴 한 장] = 진행 상황 창
 *   C4 업체 화면 '다음 약속' [미팅 준비] → 같은 화면 → 뒤로
 *   C5 [추가 계약이면 …] → 차수 화면 → [계약한 고객 만나기 준비로]
 *   C6 만난 뒤 [결과 남기기] 로 적은 말이 다음 준비의 '지난번 이야기' 로
 *   C7 계약 전 업체는 예전 그대로(차수 · 기록 칸)
 *   C8 390/1440 넘침 0 · 단추 40px · 처음 보이는 글자 · JS 오류 0
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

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
const at = (d) => `${d}T03:00:00.000Z`
const svc = (status, startedAt, completedAt = null, over = {}) => ({ status, startedAt: at(startedAt), completedAt: completedAt ? at(completedAt) : null, waitingSince: null, dueDate: '', nextStep: '', memo: '', ...over })
const fee = (id, label, amount, dueDate) => ({ id, serviceKey: null, kind: 'etc', label, amount, agentFee: null, agentName: '', agentPaidAt: null, dueDate, receivedAt: null, note: '' })
const client = (id, name, who, phone, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: phone, representativeName: who, status: 'active', businessType: 'corporation', nextAction: '', nextActionDueDate: '', notices: { 'greet:2027-year': '2027-01-04', 'greet:2027-seol': '2027-02-04' }, decided: {},
  contract: { status: 'signed', signedAt: '2026-06-02', kind: 'service' }, sales: { stage: 'contracted' }, services: {}, documents: {}, fees: [], activity: [], createdAt: at('2026-06-02'), updatedAt: at('2027-03-10'), ...over,
})
const CLIENTS = [
  client('c_s', '주식회사 세종정밀', '정세종', '010-1111-2222', {
    nextAction: '정책자금 서류 확인 미팅 · 오후 2시', nextActionDueDate: '2027-03-17', employeeCount: '12명', establishedAt: '2015-03-02', businessAddress: '경기 화성시 팔탄면 공단로 12',
    factMeta: { employeeCount: { source: 'manual', status: 'confirmed', asOf: '', confirmedAt: at('2026-10-02'), updatedAt: at('2026-10-02') } },
    services: { venture: svc('done', '2026-10-01', '2027-01-15'), patent: svc('done', '2026-12-01', '2027-03-02'), policyFund: svc('in_progress', '2027-02-11') },
    docRequests: [{ id: 'rq', sentAt: '2027-03-02', sentAtIso: at('2027-03-02'), title: '정책자금 서류', items: [{ label: '재무제표', where: '' }, { label: '4대보험 가입자명부', where: '' }] }],
    hirePlans: [{ id: 'p1', kind: 'youth', when: '2027-05', count: 2, saidAt: at('2027-03-01'), at: at('2027-03-01') }],
    fees: [fee('f1', '잔금', 3_000_000, '2027-03-01')],
  }),
  client('c_n', '나래푸드', '이나래', '010-3333-4444', { nextAction: '견적 회신 받기', nextActionDueDate: '2027-03-17' }),
  client('c_p', '미래상사', '이미래', '010-5555-6666', { status: 'waiting', contract: {}, sales: { stage: 'm1sched' }, nextAction: '1차 미팅 · 오전 11시', nextActionDueDate: '2027-03-17' }),
]
const j = (id, entryDate, entryType, content, over = {}) => ({ id, workspaceId: null, ownerId: 'local', clientId: 'c_s', entryDate, entryType, content, dueDate: '', completed: false, completedAt: '', serviceKey: '', pinned: false, createdAt: at(entryDate), updatedAt: at(entryDate), ...over })
const JOURNAL = [
  j('j1', '2027-02-10', 'note', '정책자금 상담 미팅 — 했어요\n설비 2대 더 들이신대요. 5월에 결정하신다고', { serviceKey: 'appt:done' }),
  j('j2', '2027-03-05', 'call', '재무제표 관련 통화\n세무사에게 받아 주신다고 함'),
  j('j3', '2027-03-06', 'follow_up', '세종정밀 견적서 보내기', { dueDate: '2027-03-15' }),
  j('j4', '2027-03-03', 'follow_up', '공장 사진 정리', { completed: true, completedAt: at('2027-03-04') }),
  j('j5', '2027-03-10', 'follow_up', '맞춤 진단서 전달 · 반응 확인 — 정책자금', { serviceKey: 'pitch:follow', dueDate: '2027-03-13' }),
]
const browser = await chromium.launch()
const errs = []
const open = async (day, phone, hour = '10') => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx.addInitScript(`if (!localStorage.getItem('cm.seeded')) { localStorage.setItem('cm.seeded', '1'); localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))}); localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))}); localStorage.setItem('axmvp.v1.ops_journal_entries', ${JSON.stringify(JSON.stringify(JOURNAL))}) }`)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date(`${day}T${hour}:00:00+09:00`) })
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  return page
}
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) }
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const flat = (s) => String(s).replace(/\s+/g, ' ').trim()
const small = (loc) => loc.evaluate((el) => [...el.querySelectorAll('button, a, summary')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 39.5 }).map((b) => `${b.textContent.trim().slice(0, 20)} ${Math.round(b.getBoundingClientRect().height)}`))
const fold = async (p, id) => {
  const box = p.getByTestId(id)
  await box.getByRole('button').first().click()
  return box
}

for (const phone of [true, false]) {
  const w = phone ? 390 : 1440
  const page = await open('2027-03-16', phone)
  /* C1 */
  const row = page.getByTestId('today-appt-open')
  await row.first().waitFor({ timeout: 15_000 })
  const all = (await row.allInnerTexts()).map(flat)
  check(`C1 내일 만나는 약속은 [미팅 준비 →] · 만남이 아닌 약속은 업체로(${w})`, all.includes('미팅 준비 →') && all.includes('업체 열기 →'), all)
  await shot(page, `${w}-00-today`)
  await row.filter({ hasText: '미팅 준비' }).first().click()
  const care = page.getByTestId('care-meeting')
  await care.waitFor({ timeout: 15_000 })
  const main = flat(await page.locator('main').innerText())
  check(`C1b 계약한 고객에게 클로징 · 차수 · 제안서 재촉 0(${w})`, /만나서 여쭐 것/.test(main) && !/클로징하나요|1차 미팅|2차 미팅 전에|영업 순서|길게 보기/.test(main), main.slice(0, 700))
  /* C2 */
  const asks = (await page.getByTestId('care-ask').allInnerTexts()).map(flat)
  check(`C2 안 온 서류가 맨 먼저 · 며칠째 · 세 개까지(${w})`, asks.length === 3 && /부탁드린 재무제표 · 4대보험 가입자명부는 언제쯤 받을 수 있을까요\? 14일째 기다리는 중/.test(asks[0]), asks)
  // 재는 법은 qa:chars 와 같다 — 눈에 보이는 글자만(경로 줄 · 안 보이는 글자 · 창 제외)
  const chars = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT)
    let all = 0
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent.replace(/\s+/g, '')
      const el = n.parentElement
      if (!t || !el?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest('[aria-hidden="true"],.sr-only,[data-testid="crumbs"],option')) continue
      const r = document.createRange()
      r.selectNodeContents(n)
      if ([...r.getClientRects()].some((x) => x.width > 1 && x.height > 1)) all += t.length
    }
    return all
  })
  check(`C8 처음 보이는 글자가 많지 않다(${w})`, chars <= 330, chars)
  await shot(page, `${w}-01-care`)
  await page.getByTestId('care-asks-more').click()
  const more = (await page.getByTestId('care-ask').allInnerTexts()).map(flat)
  check(`C2b 나머지 — 진단서 반응 · 채용 계획 · 직원 수(${w})`, more.length > 3 && more.some((x) => /진단서는 받아 보셨어요/.test(x)) && more.some((x) => /5월에 청년 2명/.test(x)) && more.some((x) => /직원은 그대로 12분이세요\? 10월에 적은 수예요/.test(x)), more)
  await page.getByTestId('care-copy').click()
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  check(`C2c 복사한 말에는 돈 · 나만 볼 글 0(${w})`, clip.split('\n').length === more.length && !/만원|기다리는 중|적은 수예요|맞춤 진단서 전달/.test(clip), clip)
  /* C3 */
  const todos = flat(await (await fold(page, 'care-todos')).innerText())
  check(`C3 만나기 전에 끝낼 일 — 밀린 것 · 반응 확인은 두 번 안 나옴(${w})`, /견적서 보내기 3\/15 지남/.test(todos) && !/진단서/.test(todos), todos)
  const did = flat(await (await fold(page, 'care-did')).innerText())
  check(`C3b 지난 만남(2/10) 뒤 한 일 — 1월 일은 빠짐 · 내가 끝낸 할 일은 나만 보기(${w})`, /지난 만남\(2\/10\) 뒤 한 일/.test(did) && /마무리 \(3\/2\)/.test(did) && !/1\/15/.test(did) && /나만 보기 — 내가 끝낸 할 일 · 공장 사진 정리/.test(did) && /정책자금 · 정부지원금 진행 중/.test(did), did)
  const talks = flat(await (await fold(page, 'care-talks')).innerText())
  check(`C3c 지난번 이야기 — 새것부터 들은 말 그대로(${w})`, /3\/5 · 통화 재무제표 관련 통화 세무사에게 받아/.test(talks) && /2\/10 · 정책자금 상담 미팅 설비 2대 더/.test(talks), talks)
  const money = flat(await (await fold(page, 'care-money')).innerText())
  check(`C3d 돈은 나만 보기 — 지난 잔금(${w})`, /나만 보기/.test(money) && /잔금 300만원 — 받기로 한 날이 15일 지났어요/.test(money), money)
  const stories = await fold(page, 'care-stories')
  const inside = flat(await stories.innerText())
  check(`C3f 꺼내기 좋은 이야기 — 올해 달라진 것 · 주주총회 · 직원 수가 한 줄 안에(${w})`, /올해 달라진 것 \d가지/.test(inside) && /직원 수에 따라 챙길 것/.test(inside) && (await page.getByTestId('prep-news').count()) === 1, inside)
  check(`C8b 펼쳐도 넘침 0 · 단추 40px(${w})`, (await over(page)) <= 0 && (!phone || (await small(care)).length === 0), phone ? await small(care) : await over(page))
  await shot(page, `${w}-02-open`)
  await page.getByTestId('care-news').click()
  const sheet = page.getByRole('dialog').filter({ hasText: '진행 상황' })
  await sheet.waitFor({ timeout: 10_000 })
  check(`C3e [드릴 한 장] → 진행 상황 알리기 창(${w})`, /나만|켜/.test(flat(await sheet.innerText())), flat(await sheet.innerText()).slice(0, 200))
  /* C4 */
  await page.goto(`${BASE}/ops/clients/c_s`, { waitUntil: 'networkidle' })
  await page.getByTestId('next-step-prep').click()
  await page.getByTestId('care-meeting').waitFor()
  await page.goBack()
  await page.getByTestId('next-step-prep').waitFor()
  check(`C4 업체 화면 '다음 약속' [미팅 준비] → 뒤로(${w})`, new URL(page.url()).pathname === '/ops/clients/c_s', page.url())
  await page.goto(`${BASE}/ops/clients/c_n`, { waitUntil: 'networkidle' })
  await page.getByTestId('next-step').waitFor()
  check(`C4b 만나는 약속이 아니면 단추가 없다(${w})`, (await page.getByTestId('next-step-prep').count()) === 0)
  /* C5 */
  await page.goto(`${BASE}/sales/meeting?client=c_s`, { waitUntil: 'networkidle' })
  await page.getByTestId('care-rounds').click()
  await page.getByTestId('meeting-rounds').waitFor()
  check(`C5 추가 계약이면 차수 화면으로(${w})`, (await page.getByTestId('care-meeting').count()) === 0 && (await page.getByTestId('meeting-recorder').count()) === 1)
  await page.getByTestId('care-back').click()
  await page.getByTestId('care-meeting').waitFor()
  check(`C5b 다시 계약한 고객 준비로(${w})`, !page.url().includes('round='), page.url())
  /* C7 */
  await page.goto(`${BASE}/sales/meeting?client=c_p`, { waitUntil: 'networkidle' })
  await page.getByTestId('meeting-rounds').waitFor()
  check(`C7 계약 전 업체는 예전 그대로(${w})`, (await page.getByTestId('care-meeting').count()) === 0 && (await page.getByTestId('meeting-recorder').count()) === 1 && (await page.getByTestId('care-back').count()) === 0)
  await page.context().close()
}

/* C6 만난 뒤 */
{
  const page = await open('2027-03-17', true, '15')
  await page.goto(`${BASE}/sales/meeting?client=c_s`, { waitUntil: 'networkidle' })
  await page.getByTestId('care-meeting').waitFor()
  await page.getByTestId('next-step-result').click()
  await page.locator('[data-testid=appt-outcome][data-outcome=done]').click()
  await page.getByTestId('appt-memo').fill('재무제표는 다음 주에 세무사가 보내 주신대요. 5월 채용은 한 명으로 줄이신다고')
  await page.getByTestId('appt-save').click()
  await page.getByTestId('appt-sheet').waitFor({ state: 'hidden', timeout: 10_000 })
  await page.goto(`${BASE}/sales/meeting?client=c_s`, { waitUntil: 'networkidle' })
  const talks = flat(await (await fold(page, 'care-talks')).innerText())
  check('C6 만난 뒤 적은 말이 다음 준비의 지난번 이야기 맨 위로', /3\/17 · 정책자금 서류 확인 미팅 재무제표는 다음 주에/.test(talks), talks)
  await shot(page, '390-06-after')
  await page.context().close()
}
check('JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\n${pass} pass · ${fail} fail`)
process.exit(fail ? 1 : 0)
