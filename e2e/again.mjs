/**
 * qa:again — D-1026 상담 · 제안 뒤 조용해진 잠재고객에게 다시 연락(연습 모드 · 외부 발송 0).
 *
 *   G1 오늘 '보낼 안내' — 하루 세 곳(제안 뒤 → 이야기한 지 얼마 안 된 순) · 어제 통화한 곳 · 약속 잡아 둔 곳 · 할 일이 남은 곳 · 계약 고객은 없음
 *   G2 문구 — 드린 제안(이름은 화면 줄에만) · 말씀하신 것(청년 채용) · 확인 안 한 말 · 금액 · 가지급금 0 / 화면에는 '말씀하신 것'
 *   G3 [보냈어요] → 그 줄만 빠지고 오늘은 더 채우지 않음 · 업체 활동 기록 · [되돌리기] 그대로
 *   G4 [이번엔 넘기기] → 다음 곳이 올라옴 · 보낸 기록 0 · [되돌리기]
 *   G5 영업 보드 '다시 연락할 곳' — 모두(연락한 적 없는 곳 · 이탈까지) · 같은 글 · [보냈어요]
 *   G6 업체 화면 '지금 할 것' · 어제 통화한 업체에는 없음
 *   G7 말 — '연락 끊긴 잠재고객 누구야' · '한솔테크 다시 연락 문구 줘'
 *   G8 390 — 넘침 0 · 단추 40px 이상 · G9 화면 오류 0
 */
import { smsGood, smsOf } from './smsCheck.mjs'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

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
    console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700))
  }
}
const TODAY = '2026-12-29'
const NOW = new Date(`${TODAY}T10:00:00+09:00`)
const ago = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
const at = (n) => `${ago(n)}T03:00:00.000Z`
const sales = (stage, moved, over = {}) => ({
  stage, source: '', referrer: '', interests: [], concern: '', expectedFee: null, movedAt: at(moved),
  history: stage === 'lead' ? [{ at: at(moved), from: null, to: 'lead' }] : [{ at: at(moved + 5), from: null, to: 'lead' }, { at: at(moved), from: 'lead', to: stage }],
  ...over,
})
const lead = (id, name, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: '김대표', status: 'waiting', nextAction: '', nextActionDueDate: '',
  services: {}, documents: {}, fees: [], activity: [], createdAt: at(120), updatedAt: at(0), ...over,
})
const CLIENTS = [
  lead('c_talk', '한솔테크', { representativeName: '박한솔', sales: sales('m1done', 31), decided: { 'scn.hireYouth': { a: 'yes', at: at(31) }, 'scn.loan': { a: 'yes', at: at(31) } } }),
  lead('c_offer', '가람정밀', { representativeName: '정가람', sales: sales('m2', 16, { proposal: { packages: ['연구소 설립', '정책자금 준비'], feeManwon: 500, status: '제안 완료', at: ago(16) } }) }),
  lead('c_talk2', '나래상사', { sales: sales('m1done', 40) }),
  lead('c_talk3', '다온건설', { sales: sales('hold', 45) }),
  lead('c_called', '어제통화', { sales: sales('m1done', 60) }),
  lead('c_appt', '약속있음', { sales: sales('m1done', 60), nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: ago(-6) }),
  lead('c_todo', '할일있음', { sales: sales('m1done', 60) }),
  lead('c_never', '등록만', { sales: sales('lead', 80), createdAt: at(80) }),
  lead('c_lost', '이탈상사', { sales: sales('lost', 100) }),
  lead('c_won', '계약상사', { status: 'active', sales: sales('contracted', 60) }),
]
const jr = (id, over) => ({ id, workspaceId: null, ownerId: 'local', entryDate: TODAY, entryType: 'note', content: '', clientId: null, projectId: null, serviceKey: null, dueDate: '', completed: false, completedAt: null, pinned: false, createdAt: at(0), updatedAt: at(0), ...over })
const JOURNAL = [
  jr('j1', { clientId: 'c_called', entryType: 'call', entryDate: ago(1), content: '김대표님 통화 — 다음 달에 보자고 함' }),
  jr('j2', { clientId: 'c_todo', entryType: 'follow_up', dueDate: ago(-3), content: '견적 다시 보내기' }),
]
const seed = `
  localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
  localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
  localStorage.setItem('axmvp.v1.ops_journal_entries', ${JSON.stringify(JSON.stringify(JOURNAL))});
  localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
`
const browser = await chromium.launch()
const errs = []
const open = async (viewport, path, touch = false) => {
  const ctx = await browser.newContext({ viewport, ...(touch ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.clock.setFixedTime(NOW)
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seed)
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  return { ctx, page }
}
const stored = (page, id) => page.evaluate((x) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((c) => c.id === x), id)
const kindsOf = (sheet) => sheet.getByTestId('notice-row').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-kind')}:${e.getAttribute('data-client')}`))
const undo = async (page) => {
  await page.getByTestId('toast-stack').getByRole('button', { name: '되돌리기' }).last().click()
  await page.waitForTimeout(700)
}

/* ------------------------------------------------------------ PC 오늘 */
{
  const { ctx, page } = await open({ width: 1440, height: 900 }, '/')
  const btn = page.getByTestId('today-notices-open')
  await btn.waitFor({ timeout: 10_000 })
  await btn.click()
  const sheet = page.getByTestId('notice-sheet')
  await sheet.waitFor()
  await page.waitForTimeout(600)
  const k0 = await kindsOf(sheet)
  check('G1 하루 세 곳 · 제안 뒤 → 이야기한 지 얼마 안 된 순 · 어제 통화 · 약속 · 할 일 · 이탈 · 등록만 한 곳 · 계약 고객은 없음', k0.join('|') === 'again:c_offer|again:c_talk|again:c_talk2', k0)
  const row = (id) => sheet.locator(`[data-testid="notice-row"][data-client="${id}"]`)
  await row('c_offer').getByTestId('notice-peek').click()
  const t1 = await row('c_offer').getByTestId('notice-text').innerText()
  await row('c_talk').getByTestId('notice-peek').click()
  const t2 = await row('c_talk').getByTestId('notice-text').innerText()
  check('G2a 제안 뒤 — 제목에 며칠 · 제안 이름은 화면 줄에만 · 고객 글에 이름 · 금액 0', (await row('c_offer').getByTestId('notice-title').innerText()) === '연구소 설립 외 1 제안 뒤 16일 · 연락 없음' && t1.startsWith('안녕하세요, 정가람 대표님.') && t1.includes('지난번에 말씀드린 제안은 살펴보셨는지') && !/500|만원|연구소|정책자금/.test(t1), t1)
  check('G2b 상담 뒤 — 말씀하신 청년 채용만 · 가지급금은 화면에만', t2.includes('지난번에 말씀하신 청년 채용은 어떻게 되어 가시는지') && !t2.includes('가지급금') && (await row('c_talk').innerText()).includes('가지급금'), [t2, await row('c_talk').innerText()])
  check('G2c 확인 안 한 말 0(새로 나온 · 달라진 · 한도 · 일정)', !/새로 나온|달라진|한도|일정이|보증|금리/.test(t1 + t2))
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'again-today-pc.png') })
  await row('c_offer').getByTestId('notice-sent').click()
  await row('c_offer').waitFor({ state: 'detached', timeout: 8000 })
  const k1 = await kindsOf(sheet)
  const s1 = await stored(page, 'c_offer')
  check('G3a [보냈어요] → 그 줄만 빠지고 오늘은 더 채우지 않음 · 업체 기록 · 활동 기록', k1.join('|') === 'again:c_talk|again:c_talk2' && s1.notices?.[`again:${TODAY}`] === TODAY && /다시 연락/.test(s1.activity?.[0]?.text ?? ''), [k1, s1.notices, s1.activity?.[0]])
  await undo(page)
  const s2 = await stored(page, 'c_offer')
  check('G3b [되돌리기] → 다시 세 곳 · 보낸 기록 지움', (await kindsOf(sheet)).length === 3 && !s2.notices?.[`again:${TODAY}`], s2.notices)
  await row('c_talk').getByTestId('notice-skip').click()
  await row('c_talk').waitFor({ state: 'detached', timeout: 8000 })
  const k2 = await kindsOf(sheet)
  const s3 = await stored(page, 'c_talk')
  check('G4a [이번엔 넘기기] → 다음 곳이 올라옴 · 보낸 것으로 적지 않음', k2.join('|') === 'again:c_offer|again:c_talk2|again:c_talk3' && !Object.keys(s3.notices ?? {}).length && !!s3.decided?.['again:skip'], [k2, s3.notices])
  await undo(page)
  const s4 = await stored(page, 'c_talk')
  check('G4b [되돌리기] → 그대로 · 다른 답(청년 채용)은 남음', (await kindsOf(sheet)).includes('again:c_talk') && !s4.decided?.['again:skip'] && s4.decided?.['scn.hireYouth']?.a === 'yes', s4.decided)

  /* ---------------------------------------------------------- 영업 보드 */
  await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
  const sig = page.getByTestId('sales-signals')
  await sig.getByRole('button', { name: /다시 연락할 곳/ }).click()
  await sig.getByTestId('again-list').waitFor()
  const more = sig.getByTestId('again-more')
  if (await more.count()) await more.click()
  const ids = await sig.getByTestId('again-row').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-client')}:${e.getAttribute('data-why')}`))
  check('G5a 영업 보드 — 모두(이탈 · 연락한 적 없는 곳까지) · 어제 통화 · 약속 · 할 일 있는 곳은 없음', ids.join('|') === 'c_offer:offer|c_talk:talk|c_talk2:talk|c_talk3:hold|c_lost:lost|c_never:never', ids)
  const b1 = sig.locator('[data-testid="again-row"][data-client="c_offer"]')
  await b1.getByTestId('again-copy').click()
  await page.waitForTimeout(300)
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  check('G5b 복사되는 글 = 오늘 보낼 안내의 글', clip.replace(/\r/g, '') === t1.replace(/\r/g, ''), clip)
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'again-board-pc.png'), fullPage: true })
  await b1.getByTestId('again-sent').click()
  await b1.waitFor({ state: 'detached', timeout: 8000 })
  await page.goto(BASE + '/?notices=1', { waitUntil: 'networkidle' })
  await page.getByTestId('notice-sheet').waitFor()
  await page.waitForTimeout(500)
  const k3 = await kindsOf(page.getByTestId('notice-sheet'))
  check('G5c 보드에서 [보냈어요] → 오늘 보낼 안내에서도 빠짐(오늘 남은 자리 둘)', k3.join('|') === 'again:c_talk|again:c_talk2', k3)

  /* ---------------------------------------------------------- 업체 화면 */
  await page.goto(BASE + '/ops/clients/c_talk2', { waitUntil: 'networkidle' })
  const now = page.getByTestId('client-now')
  await now.waitFor({ timeout: 8000 }).catch(() => {})
  check('G6a 업체 화면 — 보낼 안내 한 줄', /보낼 안내/.test(await now.innerText().catch(() => '')), await now.innerText().catch(() => '없음'))
  await now.click()
  await page.waitForTimeout(600)
  check('G6b 누르면 그 업체의 다시 연락 글', (await page.locator('[data-testid="notice-row"][data-client="c_talk2"][data-kind="again"]').count()) === 1)
  await page.goto(BASE + '/ops/clients/c_called', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  check('G6c 어제 통화한 업체에는 없음', !/보낼 안내/.test(await page.getByTestId('client-now').innerText().catch(() => '')))

  /* ---------------------------------------------------------- 말 */
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  const ask = async (q) => {
    const input = page.getByTestId('home-ask-input')
    if (!(await input.isVisible().catch(() => false))) await page.getByTestId('home-ask').click()
    await input.fill(q)
    await page.getByTestId('home-ask-send').click()
    await page.waitForTimeout(1500)
    return page.getByTestId('home-ask').innerText()
  }
  const a1 = await ask('연락 끊긴 잠재고객 누구야')
  check('G7a 말 — 계약 고객이 아니라 다시 연락할 잠재고객 목록', a1.includes('다시 연락할') && a1.includes('나래상사') && !a1.includes('어제통화') && !a1.includes('계약상사'), a1.slice(-600))
  const a2 = await ask('한솔테크 다시 연락 문구 줘')
  check('G7b 말 — 그 업체 문구', a2.includes('지난번에 말씀하신 청년 채용은'), a2.slice(-600))
  await ctx.close()
}

/* ------------------------------------------------------------ 390 */
{
  const { ctx, page } = await open({ width: 390, height: 844 }, '/?notices=1', true)
  const sheet = page.getByTestId('notice-sheet')
  await sheet.waitFor()
  await page.waitForTimeout(700)
  await sheet.getByTestId('notice-peek').first().click()
  await page.waitForTimeout(300)
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'again-today-390.png') })
  const small = await sheet.locator('button').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40).map((e) => `${e.textContent.trim().slice(0, 14)}:${Math.round(e.getBoundingClientRect().height)}`))
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('G8a 390 보낼 안내 — 넘침 0 · 단추 40px 이상', small.length === 0 && over <= 0, { small, over })
  await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
  const sig = page.getByTestId('sales-signals')
  await sig.getByRole('button', { name: /다시 연락할 곳/ }).click()
  await sig.getByTestId('again-list').waitFor()
  await sig.getByTestId('again-list').scrollIntoViewIfNeeded()
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'again-board-390.png') })
  const smAgain = await smsOf(sig.locator('[data-testid="again-row"]').first(), 'again-sms')
  check('G8s 390 [문자로 열기] — 받는 분 번호 · 글이 담긴다', /^01\d{8,9}$/.test(smAgain?.to ?? '') && smAgain.text.length > 30, smAgain)
  const small2 = await sig.getByTestId('again-list').locator('button').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 40).map((e) => `${e.textContent.trim().slice(0, 14)}:${Math.round(e.getBoundingClientRect().height)}`))
  const over2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('G8b 390 영업 보드 — 넘침 0 · 단추 40px 이상 · 처음 다섯 줄', small2.length === 0 && over2 <= 0 && (await sig.getByTestId('again-row').count()) === 5, { small2, over2 })
  await ctx.close()
}
check('G9 화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nagain: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
