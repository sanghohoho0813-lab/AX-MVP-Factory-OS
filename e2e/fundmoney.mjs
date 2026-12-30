/**
 * qa:fundmoney — D-1064 지원사업 · 정책자금의 돈(연습 모드 · 390 / 1440).
 *
 *   F1 '1.5억' · '1억 5천' 을 한 글자씩 쳐도 그 금액 그대로 — 신청 · 확정 · 실제 입금액 · 계약 완료 창 · 수금 항목
 *   F2 위 칸에 실제 입금액을 적으면 걸어 둔 성공보수가 지금 받을 돈 · 입금일을 고치면 같이 · 비우면 다시 조건 대기
 *   F3 확정 금액을 고치면 아래 '선정 금액' 도 · 요율로 센 성공보수도 같이
 *   F4 떨어지면 남은 성공보수 [수금에서 빼기] · 지울 때는 같이 빠진다고 먼저 말한다
 *   F5 공고 마감이 바뀌면 [공고대로 맞추기] → 서류 부탁 문구의 마감도 새 날
 *   F6 계약 완료 창의 '정책자금 성공보수' 는 자금이 들어온 뒤 받을 돈으로
 *   F7 넘침 0 · 단추 40px · JS 오류 0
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
const T = '2026-12-30'
const errs = []
const browser = await chromium.launch()
const open = async (mobile) => {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
  const page = await ctx.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  return page
}
const APP = { institution: '', status: 'selected', applyDueDate: '', submittedAt: '2026-11-01', resultAt: '2026-12-01', requestedAmount: null, approvedAmount: null, note: '', createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-01T00:00:00.000Z' }
const FEE = { serviceKey: null, kind: 'success', agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '' }

for (const mobile of [true, false]) {
  const w = mobile ? '390' : '1440'
  const page = await open(mobile)
  const T_ = (id) => page.getByTestId(id)
  const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
  const shot = async (name) => {
    if (!SHOTS) return
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${SHOTS}/${w}-${name}.png` })
  }
  const one = async (id = 'cli_wooil') => (await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CLIENTS)).find((c) => c.id === id)
  const edit = (id, patch) => page.evaluate(({ k, id, patch }) => { const l = JSON.parse(localStorage.getItem(k)); Object.assign(l.find((c) => c.id === id), patch); localStorage.setItem(k, JSON.stringify(l)) }, { k: CLIENTS, id, patch })
  const go = async (path) => {
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
  }
  /** 사람처럼 한 글자씩 */
  const type = async (box, text) => {
    await box.click()
    await box.fill('')
    await box.pressSequentially(text, { delay: 40 })
  }
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

  // F1 · F2 손으로 적은 정책자금 + 공고로 만든 지원사업(성공보수 걸림)
  await edit('cli_wooil', {
    status: 'active',
    fundingApplications: [
      { ...APP, id: 'loan', programName: '중진공 운전자금' },
      { ...APP, id: 'grant', programName: '수출바우처', noticeId: 'n-old', docs: [], approvedAmount: 30_000_000, successFeeId: 'sf' },
    ],
    fees: [{ ...FEE, id: 'sf', label: '수출바우처 성공보수', amount: 3_000_000, note: '선정 금액 30,000,000원 × 10%', conditionKind: 'custom', conditionText: '지원사업 협약 · 지원금 입금 뒤' }],
    notices: {},
    decided: {},
  })
  await go('/ops/clients/cli_wooil?tab=funding')
  const card = (name) => page.locator('li').filter({ has: page.getByLabel(`${name} 상태`) }).first()
  const req = card('중진공 운전자금').getByLabel('신청 금액(원)')
  await type(req, '1.5억')
  const read = await flat(card('중진공 운전자금').getByTestId('won-read').first())
  await req.blur()
  await page.waitForTimeout(500)
  const v1 = (await one()).fundingApplications.find((a) => a.id === 'loan').requestedAmount
  await type(card('중진공 운전자금').getByLabel('확정 금액(원)'), '1억 5천')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  const v2 = (await one()).fundingApplications.find((a) => a.id === 'loan').approvedAmount
  check(`F1 ${w} '1.5억' · '1억 5천' 을 한 글자씩 쳐도 그 금액 그대로 · 읽은 금액을 칸 아래에`, v1 === 150_000_000 && v2 === 150_000_000 && read === '150,000,000원' && (await req.inputValue()) === '150,000,000', { v1, v2, read, box: await req.inputValue() })

  const got = card('수출바우처').getByLabel('수출바우처 실제 입금액')
  await type(got, '3천만')
  await got.blur()
  await page.waitForTimeout(700)
  let r = await one()
  const line = await flat(card('수출바우처').locator('[data-testid=apply-stage]'))
  check(`F2 ${w} 위 칸에 실제 입금액 → 성공보수가 지금 받을 돈`, r.fees[0].conditionMetAt === T && r.fundingApplications.find((a) => a.id === 'grant').executedAt === T && line.includes('지금 받을 돈'), { fee: r.fees[0], line })
  await card('수출바우처').scrollIntoViewIfNeeded()
  await shot('fund-paid')
  await card('수출바우처').getByTestId('fund-paid-on').fill('2026-12-22')
  await page.waitForTimeout(500)
  r = await one()
  check(`F2b ${w} 입금일을 고치면 받을 때도 그 날로`, r.fees[0].conditionMetAt === '2026-12-22' && r.fundingApplications.find((a) => a.id === 'grant').executedAt === '2026-12-22', r.fees[0])
  await got.fill('')
  await got.blur()
  await page.waitForTimeout(600)
  r = await one()
  check(`F2c ${w} 잘못 적은 입금을 비우면 다시 조건 대기`, !r.fees[0].conditionMetAt && !r.fundingApplications.find((a) => a.id === 'grant').executedAmount, r.fees[0])

  // F3 확정 금액 고치기
  await type(card('수출바우처').getByLabel('확정 금액(원)'), '5천만')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(600)
  r = await one()
  const toast = await flat(page.locator('body'))
  check(`F3 ${w} 확정 금액을 고치면 요율로 센 성공보수도 같이 · 알려 준다 · 입금 칸도 새 금액`, r.fees[0].amount === 5_000_000 && toast.includes('5,000,000원으로 맞췄어요') && (await card('수출바우처').getByLabel('지원금 실제 입금액').inputValue()) === '50,000,000', { a: r.fees[0].amount, in: await card('수출바우처').getByLabel('지원금 실제 입금액').inputValue().catch(() => '') })

  // F4 탈락 · 지우기
  await card('수출바우처').getByLabel('수출바우처 상태').selectOption('rejected')
  await page.waitForTimeout(400)
  const left = await flat(T_('fund-stranded'))
  await T_('fund-stranded').scrollIntoViewIfNeeded()
  await shot('fund-stranded')
  await T_('fund-stranded-off').click()
  await page.waitForTimeout(500)
  check(`F4 ${w} 떨어진 건에 남은 성공보수 → [수금에서 빼기]`, /성공보수 500만원이 아직 수금에 남아 있어요/.test(left) && (await one()).fees.length === 0 && (await T_('fund-stranded').count()) === 0, { left, n: (await one()).fees.length })
  await edit('cli_wooil', { fundingApplications: [{ ...APP, id: 'grant', programName: '수출바우처', noticeId: 'n-old', docs: [], approvedAmount: 30_000_000, successFeeId: 'sf' }], fees: [{ ...FEE, id: 'sf', label: '수출바우처 성공보수', amount: 3_000_000, conditionKind: 'custom', conditionText: '입금 뒤' }] })
  await go('/ops/clients/cli_wooil?tab=funding')
  await card('수출바우처').getByRole('button', { name: /지우기|삭제/ }).first().click()
  const ask = await flat(card('수출바우처').getByRole('alertdialog'))
  await shot('fund-remove')
  await card('수출바우처').getByRole('alertdialog').getByRole('button', { name: /지우기|네|예|삭제/ }).first().click()
  await page.waitForTimeout(500)
  r = await one()
  check(`F4b ${w} 지울 때 성공보수도 같이 빠진다고 먼저 말하고 · 둘 다 빠진다`, ask.includes('성공보수 300만원도 같이 빠져요') && r.fundingApplications.length === 0 && r.fees.length === 0, { ask, n: r.fees.length })

  // F5 공고 마감이 바뀜 — 1월 10일로 준비를 걸어 뒀는데 공고는 1월 20일로
  {
    const n0 = { id: 'nt1', title: '[경기] 스마트 설비 지원사업 모집 공고' }
    await page.evaluate((n) => localStorage.setItem('axmvp.module.grants.notices', JSON.stringify([{ id: n.id, clientId: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), data: { title: n.title, agency: '경기도', operator: '', category: 'money', applyStart: '2026-12-01', applyEnd: '2027-01-20', deadlineKind: 'date', amountText: '기업당 최대 3,000만원', target: '경기도 소재 중소기업', summary: '', url: '', documents: ['지방세 납세증명서'], rules: {}, source: 'manual' } }])), n0)
    await edit('cli_wooil', { fundingApplications: [{ ...APP, id: 'prep', programName: n0.title, noticeId: n0.id, status: 'preparing', submittedAt: null, resultAt: null, applyDueDate: '2027-01-10', docs: [{ label: '지방세 납세증명서' }] }], fees: [] })
    await go('/ops/clients/cli_wooil?tab=funding')
    const due = await flat(T_('fund-notice-due'))
    await T_('fund-notice-due').scrollIntoViewIfNeeded().catch(() => {})
    await shot('fund-notice-due')
    await T_('fund-notice-due-fix').click()
    await page.waitForTimeout(500)
    r = await one()
    await page.getByRole('button', { name: /카톡 문구|요청 문구/ }).first().click()
    await page.waitForTimeout(300)
    const text = await page.evaluate(() => navigator.clipboard.readText())
    check(`F5 ${w} 공고 마감이 바뀌면 알려 주고 → [공고대로 맞추기] → 서류 부탁 문구도 새 마감`, due.includes('공고에는 마감이 1월 20일') && due.includes('1월 10일') && r.fundingApplications[0].applyDueDate === '2027-01-20' && text.includes('1월 20일') && !text.includes('1월 10일') && (await T_('fund-notice-due').count()) === 0, { due, d: r.fundingApplications[0].applyDueDate, text })
  }
  check(`F7 ${w} 자금 화면 넘침 0`, (await wide()) <= 0, await wide())
  if (mobile) {
    const small = await page.evaluate(() => [...document.querySelectorAll('[data-testid="apply-stage"] button, [data-testid="fund-notice-due"] button, [data-testid="apply-checklist"] button')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 40).map((e) => e.innerText.trim()))
    check('F7b 390 단추 40px', small.length === 0, small)
  }

  // F6 계약 완료 창
  await edit('cli_mirae', { status: 'waiting', fees: [], fundingApplications: [], contract: {}, sales: { stage: 'closing', source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: '' } })
  await go('/sales/board?close=cli_mirae')
  const amt = page.getByLabel('수금 항목 1 금액')
  await amt.waitFor()
  await page.getByLabel('수금 항목 1 이름').fill('착수금')
  await type(amt, '1.5백만')
  await page.getByRole('button', { name: '항목 더하기' }).click()
  await page.getByLabel('수금 항목 2 이름').fill('정책자금 성공보수')
  await type(page.getByLabel('수금 항목 2 금액'), '3백만')
  await page.getByLabel('수금 항목 2 금액').blur()
  const fundedChip = T_('contract-close-funded').getByRole('button')
  const on = await fundedChip.getAttribute('aria-pressed')
  await fundedChip.scrollIntoViewIfNeeded()
  await shot('contract-funded')
  await T_('contract-close-save').click()
  await page.waitForTimeout(900)
  r = await one('cli_mirae')
  const a = r.fees.find((f) => f.label === '착수금')
  const b = r.fees.find((f) => f.label === '정책자금 성공보수')
  check(`F6 ${w} 계약 완료 — 정책자금 성공보수는 자금이 들어온 뒤 · 착수금은 받을 날에`, on === 'true' && a?.amount === 1_500_000 && b?.amount === 3_000_000 && b.conditionKind === 'funding_executed' && !b.dueDate && b.kind === 'success' && !a.conditionKind, { on, a, b })
  check(`F7 ${w} 영업 보드 넘침 0`, (await wide()) <= 0, await wide())
  await page.context().close()
}
check('F7 JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nqa:fundmoney — ${pass} 통과 · ${fail} 실패`)
process.exit(fail ? 1 : 0)
