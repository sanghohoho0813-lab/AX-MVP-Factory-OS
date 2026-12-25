/**
 * qa:subreport — D-1008 받은 고용지원금 → 고객 성과 보고서(연습 모드 · 외부 발송 0).
 *   S1 고용지원금 업체 화면에서 회차 [수령 확인](받은 날 · 실제 수령액) → S2 그 업체 성과 보고서 '확보한 자금' 에 지원금마다 한 줄 · 머리 숫자 합계 ·
 *   S3 종이 · 카톡 요약에 직원 이름 0 · 받은 날 없는 회차는 화면에만 한 줄(종이 0) · [고용지원금에서 보기] · S4 신청 건에 같은 지원금이 있으면 두 번 0 ·
 *   S5 고객 보고서 초안에도 같은 줄 · S6 직원 기록이 없는 업체는 예전 그대로 · S7 390 넘침 0 · 40px
 */
import { chromium } from 'playwright'
import path from 'node:path'
import fs from 'node:fs'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.env.SUB_SHOTS ?? ''
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true })
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(c ? 'PASS ' : 'FAIL ', n, c || d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))
}
const flat = (s) => (s ?? '').replace(/\s+/g, ' ').trim()
const KEY = 'axmvp.module.employment.employees'
const DAY = '2026-12-10'

const browser = await chromium.launch()
async function open(w, h, touch) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, permissions: ['clipboard-read', 'clipboard-write'], locale: 'ko-KR', timezoneId: 'Asia/Seoul', hasTouch: touch, isMobile: touch, deviceScaleFactor: SHOTS ? 2 : 1 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
  await page.clock.setFixedTime(new Date('2026-12-25T10:00:00+09:00'))
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(
    ({ KEY }) => {
      const at = '2026-06-01T00:00:00.000Z'
      const round = (month, amount, label, more = {}) => ({ id: `r${month}`, month, amount, label, isPaid: false, received: 0, ...more })
      const emp = (id, clientId, name, programId, rounds) => ({ id, clientId, createdAt: at, updatedAt: at, data: { _v: 'orig', name, programId, startDate: '2026-06-01', hireDate: '2026-06-01', birthDate: '2000-05-05', status: 'inprogress', stage: 'inprogress', salary: '', memo: '내부 직원 메모', rounds, employeeDocs: [], totalExpected: 7_200_000 } })
      const three = (more) => [round(6, 3_600_000, '1차(6개월)', more), round(9, 1_800_000, '2차(9개월)'), round(12, 1_800_000, '3차(12개월)')]
      localStorage.setItem(
        KEY,
        JSON.stringify([
          emp('emp_a', 'cli_hansol', '김가나', 'youth_jump', three()),
          emp('emp_b', 'cli_hansol', '이다라', 'youth_jump', three({ isPaid: true, received: 3_600_000, paidDate: '2026-12-03' })),
          emp('emp_c', 'cli_hansol', '박마바', 'parental_leave', [round(3, 450_000, '1회차', { isPaid: true, received: 450_000, paidDate: '' })]),
        ]),
      )
    },
    { KEY },
  )
  return { ctx, page, errors }
}
const report = async (page, id, q = 'report=1&period=year') => {
  await page.goto(`${BASE}/ops/clients/${id}?${q}`, { waitUntil: 'networkidle' })
  await page.getByTestId('report-preview').waitFor()
  await page.waitForFunction(() => !document.querySelector('[data-testid="report-print-button"]')?.disabled)
  return flat(await page.getByTestId('report-preview').innerText())
}

async function pc() {
  const { ctx, page, errors } = await open(1440, 900, false)
  const before = await report(page, 'cli_hansol')
  check('S0 처음 — 이미 받은 이다라 360만은 보고서에(직원 1명 · 1번 입금)', /청년일자리도약장려금 직원 1명 · 1번 입금 3,600,000원/.test(before), before)
  // S1 고용지원금 화면에서 받은 것을 적는다(원본 화면 그대로)
  await page.goto(`${BASE}/tools/employment/companies?client=cli_hansol`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /직원 \(/ }).first().click()
  await page.getByText('김가나').first().click()
  await page.getByRole('button', { name: /1차\(6개월\)/ }).first().click()
  const modal = page.locator('#hr-orig-portal')
  await modal.getByText('실제 수령액(원)').waitFor()
  await modal.locator('input[type=number]').first().fill('3500000')
  await modal.locator('input[type=date]').first().fill(DAY)
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 's1-round.png') })
  await modal.getByRole('button', { name: /수령|저장/ }).last().click()
  await page.waitForTimeout(500)
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).find((r) => r.id === 'emp_a').data.rounds[0], KEY)
  check('S1 고용지원금 화면에서 [수령 확인] → 받은 날 · 실제 수령액이 그 회차에', saved.isPaid === true && Number(saved.received) === 3_500_000 && saved.paidDate === DAY, saved)
  // S2 성과 보고서
  const after = await report(page, 'cli_hansol')
  const tile = flat(await page.getByTestId('report-preview').getByTestId('report-tile-확보한 자금').innerText())
  check('S2 성과 보고서 — 지원금마다 한 줄(직원 2명 · 2번 입금 · 710만 · 마지막 입금일 12/10) · 머리 숫자 710만원', /12\/10 청년일자리도약장려금 직원 2명 · 2번 입금 7,100,000원/.test(after) && tile === '710만원', { after, tile })
  const left = flat(await page.getByTestId('report-subsidy-left').innerText())
  const print = await page.getByTestId('report-print').first().textContent()
  check('S3a 받은 날이 빈 회차는 화면에만 한 줄 — 종이에는 없음', /1건은 넣지 않았어요/.test(left) && !/넣지 않았어요/.test(print) && !/육아휴직/.test(print), { left, print })
  await page.getByTestId('report-kakao').click()
  await page.waitForTimeout(200)
  const k = await page.evaluate(() => navigator.clipboard.readText())
  check('S3b 카톡 요약 710만원 · 종이 · 요약에 직원 이름 · 생년 · 메모 0', k.includes('확보한 자금(입금): 710만원') && !/김가나|이다라|박마바|2000|내부 직원/.test(k + print), k)
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 's2-report-pc.png') })
  const href = await page.getByTestId('report-subsidy-left').getByRole('link').getAttribute('href')
  check('S3c [고용지원금에서 보기] 는 그 업체의 직원 화면으로', href === '/tools/employment/companies?client=cli_hansol', href)
  // S5 고객 보고서 초안
  await page.goto(`${BASE}/ops/clients/cli_hansol?tab=portal`, { waitUntil: 'networkidle' })
  await page.getByTestId('report-create').click()
  await page.locator('[data-testid="report-period"][data-period="year"]').click()
  await page.getByTestId('report-make-draft').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="report-sheet"]')?.getAttribute('data-step') === 'edit')
  const lines = await page.getByTestId('report-sheet').locator('textarea, input[type=text]').evaluateAll((l) => l.map((x) => x.value).join(' | '))
  const sheet = lines + ' ' + flat(await page.getByTestId('report-sheet').innerText())
  check("S5 고객 보고서 초안 '확보한 자금' 에도 같은 줄(이름 0)", sheet.includes('청년일자리도약장려금 — 입금 확인 710만원 (직원 2명 · 2번 입금)') && !/김가나|이다라/.test(sheet), sheet)
  check('S5b 초안을 만들 때도 넣지 못한 회차를 화면에 알린다(고객에게 가는 글은 아님)', /1건은 넣지 않았어요/.test(flat(await page.getByTestId('report-left-out').innerText().catch(() => ''))) && !lines.includes('넣지 않았어요'), sheet.slice(0, 200))
  // S4 신청 건에 같은 지원금
  await page.evaluate(() => {
    const K = 'axmvp.v1.operations_clients'
    const l = JSON.parse(localStorage.getItem(K))
    const c = l.find((x) => x.id === 'cli_hansol')
    c.fundingApplications = [{ id: 'dup', programName: '2026 청년일자리도약장려금', institution: '고용노동부', status: 'selected', applyDueDate: '', submittedAt: '', resultAt: '2026-11-01', resultDueDate: '', approvedAmount: 7_200_000, executedAmount: 7_100_000, executedAt: '2026-12-10', serviceKey: '', note: '', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z' }]
    localStorage.setItem(K, JSON.stringify(l))
  })
  await report(page, 'cli_hansol')
  const tile2 = flat(await page.getByTestId('report-preview').getByTestId('report-tile-확보한 자금').innerText())
  check('S4 신청 건에 같은 지원금을 적어 두었으면 두 번 세지 않고 그렇다고 알린다', tile2 === '710만원' && /같은 이름/.test(await page.getByTestId('report-subsidy-left').innerText()), tile2)
  // S8 다른 사업의 선정 금액 — 받은 돈에 가려지지 않는다
  await page.evaluate(() => {
    const K = 'axmvp.v1.operations_clients'
    const l = JSON.parse(localStorage.getItem(K))
    const c = l.find((x) => x.id === 'cli_hansol')
    c.fundingApplications = [{ ...c.fundingApplications[0], id: 'sf', programName: '스마트공장 구축 지원', approvedAmount: 50000000, executedAmount: null, executedAt: '' }]
    localStorage.setItem(K, JSON.stringify(l))
  })
  await report(page, 'cli_hansol')
  await page.getByTestId('report-kakao').click()
  await page.waitForTimeout(200)
  const k8 = await page.evaluate(() => navigator.clipboard.readText())
  check('S8 카톡 요약 — 받은 710만원과 선정(입금 전) 5,000만원을 따로 두 줄', k8.includes('확보한 자금(입금): 710만원') && k8.includes('선정된 지원금(입금 전): 5,000만원'), k8)
  // S6 기록 없는 업체
  const none = await report(page, 'cli_wooil')
  check('S6 직원 기록이 없는 업체 — 예전 그대로 · 안내 줄 없음', !/고용|도약/.test(none) && (await page.getByTestId('report-subsidy-left').count()) === 0, none.slice(0, 300))
  check('화면 오류 0(PC)', errors.length === 0, errors)
  await ctx.close()
}

async function phone() {
  const { ctx, page, errors } = await open(390, 844, true)
  await report(page, 'cli_hansol')
  const m = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="report-subsidy-left"]')
    const a = el?.querySelector('a')?.getBoundingClientRect()
    return { over: document.documentElement.scrollWidth - innerWidth, link: a?.height ?? 0, left: el ? el.scrollWidth - el.clientWidth : 99 }
  })
  check('S7 390 — 옆 넘침 0 · 링크 40px 이상', m.over <= 0 && m.link >= 40 && m.left <= 0, m)
  if (SHOTS) {
    await page.getByTestId('report-subsidy-left').scrollIntoViewIfNeeded()
    await page.screenshot({ path: path.join(SHOTS, 's7-report-390.png') })
  }
  check('화면 오류 0(390)', errors.length === 0, errors)
  await ctx.close()
}

const run = (n, f) => f().catch((e) => check(`${n} 끝까지 돌기`, false, String(e).slice(0, 600)))
await Promise.all([run('PC', pc), run('390', phone)])
await browser.close()
console.log(`\nqa:subreport — ${pass} 통과 · ${fail} 실패`)
process.exit(fail ? 1 : 0)
