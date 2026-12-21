/**
 * 계약 → 받은 돈 → 남은 돈 (D-140) — 대표 완료 기준 CASE 1 ~ 4 를 실제 화면에서.
 *
 *  CASE 1 (1440 · 390)  500만 → 전액 선금(추천) → 500만 입금 → 미수금 0 · 계약 중
 *  CASE 2 (1440 · 390)  1,500만 → 선금 500만 입금 → 잔금 1,000만 정책자금 1억원 이상 → 미수금 0 · 조건부 1,000만
 *                        → 정책자금 선정만으로는 조건 대기 · 실제 입금 1.2억 적으면 청구 가능 · 입금 확인(한 번 더 묻기) · 되돌리기
 *  CASE 3 (1440)        3,000만 → 직접 나누기(계약금 입금 · 중도금 날짜 · 성공보수 조건) → 입금 완료 · 받을 예정 · 조건 대기
 *  CASE 4 (1440)        예전 기록(한솔) — 입금 완료 그대로 · 날짜 지난 성공보수만 미수금 · 숫자 그대로
 *  회사명 옆 계약 상태 배지 → 계약 완료로 바꾸기 · 오른쪽 계약 단계 선택기 없음 · 가로 넘침 0 · 오류 0
 *
 *   node e2e/contract.mjs http://localhost:4390 [스크린샷 폴더]
 */
import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
let pass = 0
let fail = 0
function check(name, ok, detail) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' ' + detail}`)
}
const rec = (page, id) => page.evaluate((cid) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((r) => r.id === cid), id)
const tiles = async (page) => (await page.getByTestId('money-tiles').innerText()).replace(/\s+/g, ' ')
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })

async function fresh(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  return { ctx, page, errors }
}

async function openPlan(page, id) {
  await page.goto(`${BASE}/ops/clients/${id}?tab=fees`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await page.getByTestId('plan-open').first().click()
  await page.waitForTimeout(300)
  return page.getByTestId('contract-plan')
}

for (const [w, h, tag] of [
  [1440, 900, 'PC'],
  [390, 844, '390'],
]) {
  /* ---------- CASE 1 ---------- */
  {
    const { ctx, page, errors } = await fresh(w, h)
    const t0 = Date.now()
    let clicks = 0
    const sheet = await openPlan(page, 'cli_wooil')
    clicks += 1
    check(`${tag} CASE 1: 수금 항목이 없으면 '계약금액 · 받은 돈 · 남은 돈 정하기' 하나`, (await page.getByTestId('plan-empty').count()) === 1)
    await sheet.getByTestId('plan-total').getByRole('button', { name: '500만원', exact: true }).click()
    clicks += 1
    const rec1 = await sheet.getByTestId('plan-method').getByRole('button', { name: /전액 선금/ }).getAttribute('aria-pressed')
    check(`${tag} CASE 1: 500만원은 '전액 선금' 이 추천으로 골라져 있다`, rec1 === 'true' && (await sheet.getByTestId('plan-method').innerText()).includes('추천'))
    await sheet.getByTestId('plan-paid').getByRole('button', { name: /^전액 500만원/ }).click()
    clicks += 1
    const pv = await page.getByTestId('plan-preview').innerText()
    check(`${tag} CASE 1: 미리보기 — 계약금(전액) 500만원 ✓ 오늘 입금`, pv.includes('계약금(전액)') && pv.includes('500만원') && pv.includes('오늘 입금'), pv)
    await page.waitForTimeout(600)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/case1-sheet-${tag}.png` })
    await page.getByTestId('plan-save').click()
    clicks += 1
    await page.waitForTimeout(700)
    const t = await tiles(page)
    check(`${tag} CASE 1: 계약금액 500만 · 입금 완료 500만 · 지금 받을 돈 0원 · 미수금 없음`, /계약금액 500만원/.test(t) && /입금 완료 500만원/.test(t) && /지금 받을 돈 0원 미수금 없음/.test(t), t)
    const r1 = await rec(page, 'cli_wooil')
    check(`${tag} CASE 1: 저장 — 계약 현금 500만 · 수금 1줄 입금 완료`, r1.contract.cashAmount === 5_000_000 && r1.fees.length === 1 && typeof r1.fees[0].receivedAt === 'string')
    check(`${tag} CASE 1: ${clicks}번 누르고 ${((Date.now() - t0) / 1000).toFixed(1)}초에 끝 (1분 안)`, clicks <= 6 && Date.now() - t0 < 60_000)
    check(`${tag} CASE 1: 가로 넘침 0`, (await overflow(page)) <= 0)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/case1-fees-${tag}.png`, fullPage: true })
    check(`${tag} CASE 1: 오류 0`, errors.length === 0, errors.join(' | '))
    await ctx.close()
  }

  /* ---------- CASE 2 ---------- */
  {
    const { ctx, page, errors } = await fresh(w, h)
    const t0 = Date.now()
    const sheet = await openPlan(page, 'cli_wooil')
    await sheet.getByTestId('plan-total').getByRole('button', { name: '1,500만원', exact: true }).click()
    check(`${tag} CASE 2: 1,500만원은 '선금 + 나머지 나중' 추천`, (await sheet.getByTestId('plan-method').getByRole('button', { name: /선금 \+ 나머지 나중/ }).getAttribute('aria-pressed')) === 'true')
    await sheet.getByTestId('plan-paid').getByRole('button', { name: '500만원', exact: true }).click()
    await sheet.getByTestId('plan-when').getByRole('button', { name: '정책자금 조달 후' }).click()
    await sheet.getByTestId('plan-when').getByRole('button', { name: '1억원 이상' }).click()
    const pv = await page.getByTestId('plan-preview').innerText()
    check(`${tag} CASE 2: 미리보기 — 계약금 500만 오늘 입금 · 잔금 1,000만 정책자금 1억원 이상 조달 시 · 조건 대기`, pv.includes('계약금') && pv.includes('오늘 입금') && pv.includes('잔금') && pv.includes('1,000만원') && pv.includes('정책자금 1억원 이상 조달 시') && pv.includes('조건 대기'), pv)
    await page.waitForTimeout(600)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/case2-sheet-${tag}.png` })
    await page.getByTestId('plan-save').click()
    await page.waitForTimeout(700)
    const t = await tiles(page)
    check(`${tag} CASE 2: 입금 500만 · 지금 받을 돈 0원 · 미수금 없음 · 조건부 1,000만(조건 대기)`, /입금 완료 500만원/.test(t) && /지금 받을 돈 0원 미수금 없음/.test(t) && /조건부 · 예정 1,000만원 조건 대기 1,000만원/.test(t), t)
    check(`${tag} CASE 2: 1분 안 (${((Date.now() - t0) / 1000).toFixed(1)}초)`, Date.now() - t0 < 60_000)
    const rest = page.locator('[data-testid="fee-line"]', { hasText: '잔금' })
    check(`${tag} CASE 2: 잔금 줄 — 정책자금 1억원 이상 조달 시 · [조건 대기]`, (await rest.innerText()).includes('정책자금 1억원 이상 조달 시') && (await rest.getByTestId('fee-state').getAttribute('data-state')) === 'waiting')
    const r2 = await rec(page, 'cli_wooil')
    const restFee = r2.fees.find((f) => f.label === '잔금')
    check(`${tag} CASE 2: 잔금에 날짜를 지어내지 않았다 · 계약금만 입금`, restFee.dueDate === '' && restFee.receivedAt === null && r2.fees.find((f) => f.label === '계약금').receivedAt !== null)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/case2-fees-${tag}.png`, fullPage: true })

    // 오늘 · 목록에서도 미수금이 아니다
    await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    const card = await page.locator('[data-testid="client-card"][data-client-id="cli_wooil"]').innerText()
    check(`${tag} CASE 2: 고객 목록 카드에 '못 받은 내 돈' 이 없다(조건 대기는 못 받은 돈 아님)`, !card.includes('못 받은 내 돈'), card.slice(0, 200))

    // 정책자금: 선정만 → 그대로 조건 대기 · 실제 입금 1.2억 → 청구 가능
    const setFunding = (exec) =>
      page.evaluate((e) => {
        const list = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]')
        const c = list.find((x) => x.id === 'cli_wooil')
        c.fundingApplications = [{ id: 'fx', programName: '중진공 운전자금', institution: '', status: 'selected', applyDueDate: '', submittedAt: null, resultAt: null, requestedAmount: 200000000, approvedAmount: 150000000, note: '', createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z', ...(e ? { executedAmount: e } : {}) }]
        localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(list))
      }, exec)
    await setFunding(null)
    await page.goto(BASE + '/ops/clients/cli_wooil?tab=fees', { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    check(`${tag} CASE 2: 정책자금 '선정 · 확정 1.5억' 만으로는 여전히 조건 대기`, (await page.locator('[data-testid="fee-line"]', { hasText: '잔금' }).getByTestId('fee-state').getAttribute('data-state')) === 'waiting')
    await setFunding(120_000_000)
    await page.goto(BASE + '/ops/clients/cli_wooil?tab=fees', { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    check(`${tag} CASE 2: 실제 입금 1.2억 적으면 잔금 청구 가능 · 지금 받을 돈 1,000만`, (await page.locator('[data-testid="fee-line"]', { hasText: '잔금' }).getByTestId('fee-state').getAttribute('data-state')) === 'claimable' && /지금 받을 돈 1,000만원 청구 가능/.test(await tiles(page)), await tiles(page))

    // 입금 확인 — 한 번 더 묻는다 · 되돌리기
    const line = page.locator('[data-testid="fee-line"]', { hasText: '잔금' })
    await line.getByRole('button', { name: '잔금 입금' }).click()
    const ask = await line.getByTestId('fee-confirm').innerText()
    check(`${tag} 입금 확인: '오늘(…) 10,000,000원 입금으로 처리할까요?' 한 번 더`, ask.includes('10,000,000원 입금으로 처리할까요'), ask)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/confirm-${tag}.png` })
    await line.getByRole('button', { name: '네, 입금 완료' }).click()
    await page.waitForTimeout(600)
    check(`${tag} 입금 확인: ✓ 입금 완료 · 입금 1,500만`, (await line.getByTestId('fee-received').count()) === 1 && /입금 완료 1,500만원/.test(await tiles(page)))
    await line.getByRole('button', { name: '잔금 입금 되돌리기' }).click()
    await line.getByRole('button', { name: '네, 지우기' }).click()
    await page.waitForTimeout(600)
    check(`${tag} 되돌리기: 입금 표시가 지워진다`, (await rec(page, 'cli_wooil')).fees.find((f) => f.label === '잔금').receivedAt === null)
    check(`${tag} CASE 2: 가로 넘침 0`, (await overflow(page)) <= 0)
    check(`${tag} CASE 2: 오류 0`, errors.length === 0, errors.join(' | '))
    await ctx.close()
  }
}

/* ---------- CASE 3 (PC) ---------- */
{
  const { ctx, page, errors } = await fresh(1440, 900)
  const sheet = await openPlan(page, 'cli_wooil')
  await sheet.getByTestId('plan-total').getByRole('button', { name: '3,000만원', exact: true }).click()
  await sheet.getByTestId('plan-method').getByRole('button', { name: /직접 나누기/ }).click()
  const split = sheet.getByTestId('plan-split')
  check('CASE 3: 직접 나누기 — 계약금 · 중도금 · 성공보수 1,000만씩 채워져 합계가 맞다', (await sheet.getByTestId('plan-split-sum').innerText()).includes('30,000,000원 / 계약 30,000,000원'))
  await split.getByRole('button', { name: '지금 받음' }).first().click()
  await page.waitForTimeout(600)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/case3-sheet-PC.png` })
  await page.getByTestId('plan-save').click()
  await page.waitForTimeout(700)
  const states = await page.getByTestId('fee-state').evaluateAll((els) => els.map((e) => e.getAttribute('data-state')))
  const received = await page.getByTestId('fee-received').count()
  check('CASE 3: 계약금 입금 완료 · 중도금 받을 예정 · 성공보수 조건 대기', received === 1 && states.join() === 'scheduled,waiting', states.join())
  const t = await tiles(page)
  check('CASE 3: 입금 1,000만 · 지금 받을 돈 0 · 조건부 · 예정 2,000만(조건 대기 1,000만 · 날짜 예정 1,000만)', /입금 완료 1,000만원/.test(t) && /지금 받을 돈 0원/.test(t) && /조건부 · 예정 2,000만원 조건 대기 1,000만원 · 날짜 예정 1,000만원/.test(t), t)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/case3-fees-PC.png`, fullPage: true })
  check('CASE 3: 오류 0', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---------- CASE 4 + 계약 상태 배지 (PC · 390) ---------- */
for (const [w, h, tag] of [
  [1440, 900, 'PC'],
  [390, 844, '390'],
]) {
  const { ctx, page, errors } = await fresh(w, h)
  const before = await rec(page, 'cli_hansol')
  await page.goto(BASE + '/ops/clients/cli_hansol?tab=fees', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const lines = await page.getByTestId('fee-line').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ')))
  const byLabel = (l) => lines.find((x) => x.startsWith(l)) ?? ''
  check(`${tag} CASE 4: 예전 계약금 · 중도금은 입금 완료 그대로`, byLabel('계약금').includes('입금 완료') && byLabel('중도금').includes('입금 완료'), lines.join(' / '))
  check(`${tag} CASE 4: 받기로 한 날이 지난 성공보수는 미수금`, byLabel('성공보수').includes('미수금'), byLabel('성공보수'))
  const t = await tiles(page)
  check(`${tag} CASE 4: 숫자 — 입금 500만 · 지금 받을 돈 550만(그중 미수금 550만)`, /입금 완료 500만원/.test(t) && /지금 받을 돈 550만원/.test(t) && !/청구 가능|미수금 없음/.test(t), t)
  check(`${tag} CASE 4: 영업자 수수료는 값이 있을 때만 한 줄`, (await page.getByTestId('fees-agent').innerText()).includes('최영업'))
  const after = await rec(page, 'cli_hansol')
  check(`${tag} CASE 4: 화면을 열어도 예전 기록이 바뀌지 않는다`, JSON.stringify(after.fees) === JSON.stringify(before.fees))
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/case4-fees-${tag}.png`, fullPage: true })
  check(`${tag} CASE 4: 가로 넘침 0`, (await overflow(page)) <= 0)

  // 계약 상태 배지
  // D-157: 계약 고객은 '계약 완료'(계약 중이라는 말 없음)
  check(`${tag} 배지: 회사명 옆 '계약 완료'`, (await page.getByTestId('stage-badge').innerText()).includes('계약 완료') && !(await page.getByTestId('stage-badge').innerText()).includes('계약 중'))
  check(`${tag} 배지: 오른쪽에 두 번째 계약 단계 선택기가 없다`, (await page.locator('select').filter({ hasText: '계약 전' }).count()) === 0)
  await page.getByTestId('stage-badge').click()
  const opts = await page.getByTestId('stage-menu').getByRole('menuitemradio').allInnerTexts()
  check(`${tag} 배지: 계약 전 · 계약 완료 둘만`, opts.map((o) => o.trim()).join() === '계약 전,계약 완료', opts.join())
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/stage-menu-${tag}.png` })
  await page.getByTestId('stage-menu').getByRole('menuitemradio', { name: '계약 전' }).click()
  await page.waitForTimeout(600)
  check(`${tag} 배지: 계약 전으로 바꾸면 저장 값 waiting`, (await rec(page, 'cli_hansol')).status === 'waiting' && (await page.getByTestId('stage-badge').innerText()).includes('계약 전'))
  await page.getByTestId('stage-badge').click()
  await page.getByTestId('stage-menu').getByRole('menuitemradio', { name: '계약 완료' }).click()
  await page.waitForTimeout(600)
  // 계약 전 → 계약 완료 는 바로 옮기지 않고 계약 완료 확인 창(금액 · 받을 날)을 띄운다(D-122 그대로)
  check(`${tag} 배지: 계약 전 → 계약 완료는 확인 창부터`, (await page.getByTestId('contract-close').count()) === 1)
  check(`${tag} CASE 4: 오류 0`, errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---------- CASE 5 (D-985) 업무를 끝내면 '잔금 — 프로젝트 완료 후' 를 받을 때인지 묻는다 ---------- */
{
  const { ctx, page, errors } = await fresh(1440, 900)
  const id = 'cli_wooil'
  await page.evaluate((cid) => {
    const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]')
    const r = cs.find((x) => x.id === cid)
    r.status = 'active'
    for (const k of Object.keys(r.services)) r.services[k] = { ...r.services[k], status: 'not_started', completedAt: null }
    r.services.policyFund = { ...r.services.policyFund, status: 'in_progress', startedAt: '2026-11-01T00:00:00.000Z' }
    r.fees = [
      { id: 'd985a', serviceKey: null, kind: 'deposit', label: '계약금', amount: 5_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: '2026-11-01', note: '', conditionKind: 'on_contract' },
      { id: 'd985b', serviceKey: null, kind: 'interim', label: '잔금', amount: 10_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '', conditionKind: 'project_done' },
    ]
    r.decided = {}
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
  }, id)
  // 끝내기 전 — 수금 탭에 '업무를 끝냈어요' 없음 · 확인함에 그 줄 없음
  await page.goto(`${BASE}/ops/clients/${id}?tab=fees`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  check('CASE 5 (D-985): 업무가 진행 중이면 잔금은 조건 대기 · 받을 때 표시 없음', (await page.getByTestId('fee-claim-ready').count()) === 0 && (await page.locator('[data-testid="fee-line"][data-fee-id="d985b"] [data-testid="fee-state"]').getAttribute('data-state')) === 'waiting')
  // 업무 탭에서 정책자금을 '완료' 로 → 알림 '… 받을 때인지 확인해 주세요' + [수금 탭]
  await page.goto(`${BASE}/ops/clients/${id}?tab=work&svc=policyFund`, { waitUntil: "networkidle" })
  await page.waitForTimeout(600)
  await page.locator('select[aria-label$=" 상태"]').filter({ has: page.locator('option[value="done"]') }).first().waitFor({ timeout: 8000 })
  const pfLabel = await page.evaluate(() => [...document.querySelectorAll('select[aria-label$=" 상태"]')].map((x) => x.getAttribute('aria-label')).find((a) => a?.startsWith('정책자금')))
  await page.locator(`select[aria-label="${pfLabel}"]`).selectOption('done')
  await page.waitForTimeout(900)
  const toast = (await page.locator('[role="status"], [data-testid="toast"]').allInnerTexts().catch(() => [])).join(' | ').replace(/\s+/g, ' ')
  const afterDone = await rec(page, id)
  check("CASE 5: 업무를 '완료' 로 → 알림 '정책자금 완료 — 잔금 10,000,000원, 받을 때인지 확인해 주세요' · 잔금은 아직 조건 대기(저절로 바꾸지 않음)", toast.includes('정책자금 완료') && toast.includes('잔금') && toast.includes('받을 때인지 확인') && afterDone.services.policyFund.status === 'done' && !afterDone.fees.find((f) => f.id === 'd985b').conditionMetAt, toast)
  await page.getByRole('button', { name: '수금 탭' }).first().click()
  await page.waitForTimeout(700)
  check("CASE 5: [수금 탭] → 잔금 줄에 '업무를 끝냈어요 — 받을 때인지 확인' · [조건 충족됨] 단추 그대로", page.url().includes('tab=fees') && (await page.locator('[data-testid="fee-line"][data-fee-id="d985b"] [data-testid="fee-claim-ready"]').count()) === 1 && (await page.getByRole('button', { name: '잔금 조건 충족됨' }).count()) === 1, page.url())
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/case5-fees-ready.png`, fullPage: false })
  // 확인할 것 모두 보기 — '잔금 10,000,000원 — 받을 때가 됐나요?' → [네, 받을 때예요] → 청구 가능 · 입금 아님
  await page.goto(`${BASE}/ops/decide`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  const row = page.locator('[data-testid="decision"]').filter({ hasText: '받을 때가 됐나요?' })
  await row.first().waitFor({ timeout: 8000 }).catch(() => {})
  if ((await row.first().getByTestId('decision-yes').count()) === 0) await row.first().getByTestId('decision-toggle').click().catch(() => {})
  await page.waitForTimeout(200)
  const rowText = (await row.first().innerText().catch(() => '')).replace(/\s+/g, ' ')
  check("CASE 5: 확인함 — '잔금 10,000,000원 — 받을 때가 됐나요?' · 받을 돈 종류 · 까닭 '진행한 업무를 모두 끝냈어요(정책자금)' · 받는 조건", (await row.count()) === 1 && rowText.includes('잔금 10,000,000원 — 받을 때가 됐나요?') && rowText.includes('진행한 업무를 모두 끝냈어요(정책자금)') && rowText.includes('받는 조건: 프로젝트 완료 시') && (await row.first().getAttribute('data-kind')) === 'money', rowText)
  await row.first().getByTestId('decision-yes').click()
  await page.waitForTimeout(900)
  const yesToast = (await page.locator('[role="status"], [data-testid="toast"]').allInnerTexts().catch(() => [])).join(' | ').replace(/\s+/g, ' ')
  const afterYes = await rec(page, id)
  const rest = afterYes.fees.find((f) => f.id === 'd985b')
  check("CASE 5: [네, 받을 때예요] → 조건 충족(오늘) · 입금 아님 · 알림 '지금 받을 돈 으로 옮겼어요' · 활동 한 줄 · 줄이 사라짐", !!rest.conditionMetAt && rest.receivedAt === null && yesToast.includes('지금 받을 돈') && afterYes.activity.some((a) => a.text.includes('받을 때가 됨')) && (await page.locator('[data-testid="decision"]').filter({ hasText: '받을 때가 됐나요?' }).count()) === 0, { rest, yesToast })
  await page.goto(`${BASE}/ops/clients/${id}?tab=fees`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  check("CASE 5: 수금 탭 — 잔금 '청구 가능' · 받을 때 표시 사라짐 · 지금 받을 돈에 1,000만", (await page.locator('[data-testid="fee-line"][data-fee-id="d985b"] [data-testid="fee-state"]').getAttribute('data-state')) === 'claimable' && (await page.getByTestId('fee-claim-ready').count()) === 0 && /지금 받을 돈 1,000만원/.test(await tiles(page)), await tiles(page))
  // D-986 조건을 채운 돈(날짜 없음) → 오늘 '보낼 안내' 에 청구 문구 · [보냈어요] → 업체 기록 · 줄 빠짐
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.getByTestId('today-notices-open').waitFor({ timeout: 8000 }).catch(() => {})
  await page.getByTestId('today-notices-open').click()
  const nsheet = page.getByTestId('notice-sheet')
  await nsheet.waitFor({ timeout: 5000 })
  if ((await nsheet.getByTestId('notice-more').count()) > 0) await nsheet.getByTestId('notice-more').click()
  const claimRow = nsheet.locator(`[data-testid="notice-row"][data-client="${id}"]`).filter({ hasText: '청구할 때' })
  const claimTitle = (await claimRow.first().getByTestId('notice-title').innerText().catch(() => '')).trim()
  await claimRow.first().getByTestId('notice-peek').click().catch(() => {})
  const claimText = await claimRow.first().getByTestId('notice-text').innerText().catch(() => '')
  check("CASE 5 (D-986): 오늘 보낼 안내 — '잔금 1,000만원 · 청구할 때' · '맡겨 주신 일을 마무리해 잔금 1,000만원 청구드립니다'", claimTitle === '잔금 1,000만원 · 청구할 때' && claimText.includes('맡겨 주신 일을 마무리해 잔금 1,000만원 청구드립니다'), { claimTitle, claimText })
  await claimRow.first().getByTestId('notice-sent').click()
  await page.waitForTimeout(800)
  const sentRec = await rec(page, id)
  check('CASE 5 (D-986): [보냈어요] → 업체 기록에 보낸 날 · 그 줄 빠짐 · 입금은 아님', !!sentRec.notices?.['fee:d985b'] && (await nsheet.locator(`[data-testid="notice-row"][data-client="${id}"]`).filter({ hasText: '청구할 때' }).count()) === 0 && sentRec.fees.find((f) => f.id === 'd985b').receivedAt === null, sentRec.notices)
  check('CASE 5: 오류 0 · 가로 넘침 0', errors.length === 0 && (await overflow(page)) <= 0, errors.join(' | '))
  await ctx.close()
}
/* ---------- CASE 6 (D-991) 정책자금 실제 입금액을 적으면 그 조건의 성공보수 — 알림 · 오늘 보낼 안내 청구 문구 ---------- */
{
  const { ctx, page, errors } = await fresh(1440, 900)
  const id = 'cli_wooil'
  await page.evaluate((cid) => {
    const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]')
    const r = cs.find((x) => x.id === cid)
    r.status = 'active'
    r.fees = [{ id: 'd991s', serviceKey: 'policyFund', kind: 'success', label: '성공보수', amount: 5_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '', conditionKind: 'funding_executed' }]
    r.fundingApplications = [{ id: 'd991a', programName: '중진공 운전자금', institution: '중소벤처기업진흥공단', status: 'selected', applyDueDate: '', submittedAt: '2026-11-01', resultAt: '2026-12-01', requestedAmount: 100_000_000, approvedAmount: 100_000_000, executedAmount: null, executedAt: null, note: '' }]
    r.notices = {}
    r.decided = {}
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
  }, id)
  await page.goto(`${BASE}/ops/clients/${id}?tab=funding`, { waitUntil: 'networkidle' })
  await page.getByLabel('중진공 운전자금 실제 입금액').waitFor({ timeout: 8000 })
  check('CASE 6 (D-991): 입금 전 — 성공보수는 조건 대기 · 오늘 보낼 안내에 청구 줄 없음', (await rec(page, id)).fees[0].conditionMetAt == null)
  await page.getByLabel('중진공 운전자금 실제 입금액').fill('100000000')
  await page.waitForTimeout(900)
  const toast = (await page.locator('[role="status"], [data-testid="toast"]').allInnerTexts().catch(() => [])).join(' | ').replace(/\s+/g, ' ')
  const after = await rec(page, id)
  check("CASE 6: 실제 입금액을 적으면 알림 '성공보수 5,000,000원 — 받을 때가 됐어요. 청구 문구는 오늘 보낼 안내에' · 입금일 = 오늘 · 성공보수 칸은 그대로(사람이 채운 날 · 받은 날 0)", toast.includes("성공보수 5,000,000원 — 받을 때가 됐어요") && after.fundingApplications[0].executedAmount === 100_000_000 && /^\d{4}-\d{2}-\d{2}$/.test(after.fundingApplications[0].executedAt ?? '') && !after.fees[0].conditionMetAt && !after.fees[0].receivedAt, { toast, app: after.fundingApplications[0] })
  await page.getByRole('button', { name: '수금 탭' }).first().click()
  await page.waitForTimeout(700)
  check("CASE 6: [수금 탭] → 성공보수 '청구 가능'", page.url().includes('tab=fees') && (await page.locator('[data-testid="fee-line"][data-fee-id="d991s"] [data-testid="fee-state"]').getAttribute('data-state')) === 'claimable', page.url())
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.getByTestId('today-notices-open').waitFor({ timeout: 8000 }).catch(() => {})
  await page.getByTestId('today-notices-open').click()
  const nsheet = page.getByTestId('notice-sheet')
  await nsheet.waitFor({ timeout: 5000 })
  if ((await nsheet.getByTestId('notice-more').count()) > 0) await nsheet.getByTestId('notice-more').click()
  const row = nsheet.locator(`[data-testid="notice-row"][data-client="${id}"]`).filter({ hasText: '청구할 때' })
  const title = (await row.first().getByTestId('notice-title').innerText().catch(() => '')).trim()
  await row.first().getByTestId('notice-peek').click().catch(() => {})
  const text = await row.first().getByTestId('notice-text').innerText().catch(() => '')
  check("CASE 6: 오늘 보낼 안내 — '성공보수 500만원 · 청구할 때' · '정책자금이 입금되어 말씀드린 성공보수 500만원 청구드립니다'(영업자 · 수수료 0)", title === '성공보수 500만원 · 청구할 때' && text.includes('정책자금이 입금되어 말씀드린 성공보수 500만원 청구드립니다'), { title, text })
  if (SHOTS) await row.first().screenshot({ path: `${SHOTS}/case6-claim-row.png` }).catch(() => {})
  await row.first().getByTestId('notice-sent').click()
  await page.waitForTimeout(800)
  const sent = await rec(page, id)
  check('CASE 6: [보냈어요] → 업체 기록에 보낸 날 · 그 줄 빠짐 · 입금 처리는 아님 · 오류 0', !!sent.notices?.['fee:d991s'] && (await nsheet.locator(`[data-testid="notice-row"][data-client="${id}"]`).filter({ hasText: '청구할 때' }).count()) === 0 && !sent.fees[0].receivedAt && errors.length === 0, errors.join(' | '))
  await ctx.close()
}
/* CASE 5 휴대폰(390) — 늘어난 상태 줄 · 확인함 줄이 넘치지 않는다 */
{
  const { ctx, page, errors } = await fresh(390, 844)
  const id = 'cli_wooil'
  await page.evaluate((cid) => {
    const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]')
    const r = cs.find((x) => x.id === cid)
    r.status = 'active'
    for (const k of Object.keys(r.services)) r.services[k] = { ...r.services[k], status: 'not_started', completedAt: null }
    r.services.policyFund = { ...r.services.policyFund, status: 'done', completedAt: '2026-12-20T03:00:00.000Z' }
    r.fees = [{ id: 'd985b', serviceKey: null, kind: 'interim', label: '잔금', amount: 10_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '', conditionKind: 'project_done' }]
    r.decided = {}
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
  }, id)
  await page.goto(`${BASE}/ops/clients/${id}?tab=fees`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const line = page.locator('[data-fee-id="d985b"]')
  const lineBox = await line.boundingBox()
  const hintBox = await line.getByTestId('fee-claim-ready').boundingBox()
  check('CASE 5 (390): 수금 줄 표시가 줄 안에 · 가로 넘침 0', !!lineBox && !!hintBox && hintBox.x + hintBox.width <= lineBox.x + lineBox.width + 1 && (await overflow(page)) <= 0, { lineBox, hintBox })
  await page.goto(`${BASE}/ops/decide`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  check('CASE 5 (390): 확인함 줄 보임 · 가로 넘침 0 · 오류 0', (await page.locator('[data-testid="decision"]').filter({ hasText: '받을 때가 됐나요?' }).count()) === 1 && (await overflow(page)) <= 0 && errors.length === 0, errors.join(' | '))
  await ctx.close()
}

await browser.close()
console.log(`\ncontract: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
