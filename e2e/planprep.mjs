/**
 * qa:planprep — D-1096 신청서 준비(연습 모드 · 외부 발송 0). 신청서는 대표님이 직접 쓴다.
 *
 *   P1 신청 건 › [신청서에 쓸 것 여쭙기 · 점검] → 창: 심사 항목 네 줄 · 직접 쓰셔야 하는 까닭(눌러서) · 작년 공고 기준이라고
 *   P2 항목을 펼치면 심사에서 보는 것 · 우리 기록 · 여쭐 것 → [여쭐 문구 복사] = 번호 매긴 글(선정 · 금액 약속 0) · [보냈어요] → '답 받기' 할 일 한 줄(두 번 눌러도)
 *   P3 답장 붙여 넣기 → 번호대로 나눠 담음 → 저장 → 닫았다 열어도 그대로 · 이미 적은 답은 덮지 않음 · [모은 것 복사]
 *   P4 쓰신 글 점검 — 기록과 다른 매출 · 빈 자리 · 다른 업체 글과 같은 문장 · 빠진 항목 · [대표님께 알릴 글] 에 다른 업체 이름 0
 *   P5 저장하지 않고 닫아도 적던 것 남음 · 답이 다 모이면 '답 받기' 할 일 끝 · 접수하면 끝
 *   P6 정책자금 신청 건 — 심사표가 없다고 밝힘 · 지난번 떨어진 건의 답 가져오기
 *   P8 ?plan=1(말로) → 그 창이 바로
 *   P9 D-1097 공고의 심사 항목 붙여 넣기 → 읽은 줄 고치기 → 그 항목대로 여쭙기 · 앞서 받은 답 0 잃음 · 정해 둔 항목으로 되돌리기
 *   P10 발표 준비 — 흔히 나오는 질문 · 먼저 맞출 숫자 · [연습 질문 복사] · 접수한 건의 [발표 · 현장 확인 준비] · ?plan=talk
 *   P11 다른 기기에서 저장한 답 · 글을 이 탭의 옛 글이 되돌리지 않는다 · [보냈어요] 되돌리기 · 번호는 그대로
 *   P7 390 · 360 넘침 0 · 단추 40px · 화면 오류 0
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS ' : 'FAIL '} ${n}${c || d === undefined ? '' : ` ${String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900)}`}`)
}
const at = (d) => `${d}T03:00:00.000Z`
const APP = (id, programName, over = {}) => ({ id, programName, institution: '창업진흥원', status: 'preparing', applyDueDate: '2027-02-20', requestedAmount: null, approvedAmount: null, executedAmount: null, note: '', createdAt: at('2026-12-20'), updatedAt: at('2026-12-20'), docs: [{ label: '사업자등록증', done: false }, { label: '신청서 · 사업계획서', done: false }], ...over })
const C = (id, name, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: '김대표', status: 'active', nextAction: '', nextActionDueDate: '', services: {}, documents: {}, fees: [], activity: [], fundingApplications: [],
  createdAt: at('2026-06-01'), updatedAt: at('2026-12-01'), businessAddress: '경기도 화성시 동탄대로 1', industry: '금속가공 제조업', businessItem: '정밀 부품', establishedAt: '2022-05-10', employeeCount: '18명', ...over,
})
const CLIENTS = [
  C('m1', '한솔테크', { representativeName: '정한솔', factValues: { revenue: '5200000000' }, factMeta: { revenue: { source: 'doc', status: 'confirmed', asOf: '2025', confirmedAt: '', updatedAt: '' } }, fundingApplications: [APP('a1', '2027년 초기창업패키지')] }),
  C('m2', '다움에너지', { representativeName: '이다움', fundingApplications: [APP('b1', '2027년 로봇활용 제조혁신 지원사업'), APP('b0', '중진공 창업기업지원융자', { fund: { org: 'kosme', key: 'startup', year: 2027 }, applyOpenDate: '2027-01-06' })] }),
]
const PEER = '납품처에서 불량이 나면 하루 4시간씩 손으로 검사해야 하는 불편이 있어 개발을 시작했습니다.'
const seed = `
  if (!localStorage.getItem('axmvp.v1.operations_clients')) {
  localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
  localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
  localStorage.setItem('axmvp.v1.ops_journal_entries', '[]');
  localStorage.setItem('axmvp.module.grants.plans', ${JSON.stringify(JSON.stringify([{ id: 'plan_b1', clientId: 'm2', data: { appId: 'b1', answers: {}, draft: `${PEER} 그리고 다른 이야기를 씁니다.` }, createdAt: at('2026-12-21'), updatedAt: at('2026-12-21') }]))});
  localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
  }
`
const browser = await chromium.launch()
const errs = []
const open = async (viewport, touch = false, day = '2027-01-04') => {
  const ctx = await browser.newContext({ viewport, ...(touch ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.clock.setFixedTime(new Date(`${day}T09:00:00+09:00`))
  await page.addInitScript(seed)
  return { ctx, page }
}
const go = async (page, p) => {
  await page.goto(BASE + p, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
}
const shot = async (page, n, full = false) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${n}.png`), fullPage: full })
const text = async (loc) => ((await loc.count()) ? (await loc.first().innerText()).replace(/\s+/g, ' ').trim() : '')
const clip = (page) => page.evaluate(() => navigator.clipboard.readText())
const plans = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.module.grants.plans') ?? '[]'))
const planOf = async (page, id) => (await plans(page)).find((r) => r.id === `plan_${id}`)?.data
const todos = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').filter((e) => String(e.serviceKey ?? '').startsWith('grant:plan:')))
const openPlan = async (page, client, appId) => {
  await go(page, `/ops/clients/${client}?tab=funding`)
  const row = page.locator(`[data-testid="apply-checklist"][data-app="${appId}"]`)
  await row.waitFor()
  await row.getByTestId('apply-plan').click()
  await page.getByTestId('plan-item').first().waitFor({ timeout: 8000 })
  return row
}
const item = (page, id) => page.locator(`[data-testid="plan-item"][data-item="${id}"]`)
const inSheet = (page) => page.getByTestId('sheet-backdrop')
const wide = (page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('[data-testid="sheet-backdrop"] *')].map((e) => Math.round(e.getBoundingClientRect().right - innerWidth))))
const small = (page) => inSheet(page).locator('button, a').evaluateAll((els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 40).map((e) => `${e.innerText.trim()}:${Math.round(e.getBoundingClientRect().height)}`))

{
  const { ctx, page } = await open({ width: 1440, height: 1000 })
  const row = await openPlan(page, 'm1', 'a1')
  check('P1 낼 서류 — 신청서는 대표님이 직접 쓰고 내신다고', /대표님이 직접 쓰고 내세요/.test(await text(row)), await text(row))
  const sheet = await text(inSheet(page))
  check('P1b 심사 항목 네 줄 · 답 0/8 · 글을 대신 쓴다는 말 0', (await page.getByTestId('plan-item').count()) === 4 && /답 0\/\d+/.test(sheet) && /신청서는 대표님이 직접 쓰고 내세요/.test(sheet) && !/써 드려|저희가 씁니다|함께 씁니다/.test(sheet), sheet)
  check('P1c 처음 열었을 때 글이 짧다(200자 안)', sheet.replace(/\s/g, '').length <= 200, sheet.replace(/\s/g, '').length)
  await shot(page, 'P1-sheet-1440')
  await page.getByTestId('plan-why').click()
  const why = await text(page.getByTestId('plan-why-body'))
  check('P1d 까닭 — 공고 이름 · 작년 공고 기준이라고 · 60점', /제2026-38호/.test(why) && /올해 공고가 나오면/.test(why) && /60점/.test(why), why)
  await page.getByTestId('plan-why').click()

  await item(page, 'grow').getByRole('button').first().click()
  const grow = await text(item(page, 'grow'))
  check('P2 항목 — 심사에서 보는 것 · 우리 기록(매출 2025년) · 여쭐 것 셋', /차별성, 수익모델, 자금조달 방안/.test(grow) && /매출 52억원\(2025년\)/.test(grow) && (await item(page, 'grow').locator('textarea').count()) === 3, grow)
  await shot(page, 'P2-item-1440')
  await page.getByTestId('plan-copy').click()
  await page.waitForTimeout(400)
  const msg = await clip(page)
  const numbered = msg.match(/^\d+\. /gm) ?? []
  check('P2b 여쭐 문구 — 정한솔 대표님 · 번호 · 약속하는 말 0', /정한솔 대표님/.test(msg) && numbered.length === 9 && !/선정되|받을 수 있|AI|만원/.test(msg), msg)
  await page.getByTestId('plan-asked').click()
  await page.waitForTimeout(700)
  let t = await todos(page)
  check('P2c [보냈어요] → 3일 뒤 답 받기 할 일 한 줄 · 여쭌 날 · 단추는 사라짐', t.length === 1 && t[0].dueDate === '2027-01-07' && /신청서에 쓸 답 받기 — 2027년 초기창업패키지/.test(t[0].content) && /1\/4 여쭘/.test(await text(inSheet(page))) && (await page.getByTestId('plan-asked').count()) === 0, t)

  await item(page, 'why').getByRole('button').first().click()
  await page.getByTestId('plan-answer-why-start').fill('거래처 사장님 말씀을 듣고')
  await page.getByTestId('plan-paste').click()
  await page.getByTestId('plan-reply').fill('네 대표입니다\n1. 불량 때문에 밤새 고치는 걸 보고요\n2) 손으로 검사합니다. 하루 4시간\n3. 시제품까지 만들었습니다\n6. 공장 세 곳, 대당 3천만원')
  await page.getByTestId('plan-reply-take').click()
  await page.waitForTimeout(300)
  check('P3 번호대로 나눠 담고 · 먼저 적은 답은 그대로 두고 잇는다', /거래처 사장님 말씀을 듣고\n불량 때문에/.test(await page.getByTestId('plan-answer-why-start').inputValue()) && /하루 4시간/.test(await page.getByTestId('plan-answer-why-now').inputValue()), await page.getByTestId('plan-answer-why-start').inputValue())
  await page.getByTestId('plan-save').click()
  await page.waitForTimeout(600)
  const d1 = await planOf(page, 'a1')
  check('P3b 저장 — 답 넷 · 6번은 여섯째 물음으로 · [저장] 은 사라짐', Object.keys(d1.answers).length === 4 && /공장 세 곳/.test(d1.answers['grow-sell'] ?? '') && (await page.getByTestId('plan-save').count()) === 0, d1)
  await shot(page, 'P3-answers-1440')
  await page.getByTestId('plan-notes').click()
  await page.waitForTimeout(300)
  const notes = await clip(page)
  check('P3c 모은 것 — 항목 차례 · 대표님 말씀 그대로 · 아직인 것 표시 · 직접 내신다', /■ 문제인식/.test(notes) && /→ 거래처 사장님/.test(notes) && /\(아직\)/.test(notes) && /직접 쓰시고 직접 내셔야/.test(notes), notes)
  await page.getByTestId('plan-copy').click()
  await page.waitForTimeout(400)
  const left = await clip(page)
  check('P11c 남은 것만 다시 여쭤도 번호 그대로(4번부터 · 6번 없음)', /^4\. /m.test(left) && !/^[1236]\. /m.test(left) && /번호는 앞서 보내 드린 그대로/.test(left), left)
  await openPlan(page, 'm1', 'a1')
  check('P3d 닫았다 열어도 그대로', /답 4\/9/.test(await text(inSheet(page))), await text(inSheet(page)))

  await page.getByTestId('plan-tab-check').click()
  check('P4 글이 없으면 점검할 수 없다고', await page.getByTestId('plan-check').isDisabled())
  await page.getByTestId('plan-draft').fill(`저희는 정밀 부품을 만듭니다. ${PEER} 2025년 매출은 80억원입니다. 주요 고객은 [직접 적기: 거래처]입니다. 국내 최초 기술로 시장에서 경쟁하겠습니다.`)
  await page.getByTestId('plan-check').click()
  await page.getByTestId('plan-found').waitFor()
  const kinds = await page.getByTestId('plan-finding').evaluateAll((l) => l.map((e) => e.dataset.kind))
  check('P4b 다른 업체와 같은 문장(맨 위) · 빈 자리 · 다른 매출 · 빠진 항목 · 근거', kinds[0] === 'same' && ['blank', 'number', 'missing', 'claim'].every((k) => kinds.includes(k)), kinds)
  await shot(page, 'P4-check-1440')
  await page.getByTestId('plan-fix-copy').click()
  await page.waitForTimeout(300)
  const fix = await clip(page)
  check('P4c 대표님께 알릴 글 — 다른 업체 이름 0 · 대표님이 고치신다고', !/다움에너지|우리 기록/.test(fix) && /대표님께서 고치신 뒤/.test(fix) && /매출이 글에는 80억원/.test(fix), fix)
  await page.getByRole('button', { name: '닫기' }).last().click()
  await page.waitForTimeout(300)
  await openPlan(page, 'm1', 'a1')
  await page.getByTestId('plan-tab-check').click()
  check('P5 저장하지 않고 닫아도 적던 글이 남는다 · 서버에는 아직', /80억원/.test(await page.getByTestId('plan-draft').inputValue()) && !(await planOf(page, 'a1')).draft)
  await page.getByTestId('plan-save').click()
  await page.waitForTimeout(500)
  check('P5b 저장 → 남는다', /80억원/.test((await planOf(page, 'a1')).draft))
  await page.getByTestId('plan-tab-ask').click()
  for (const id of ['why', 'do', 'grow', 'team']) {
    if ((await item(page, id).getByRole('button').first().getAttribute('aria-expanded')) !== 'true') await item(page, id).getByRole('button').first().click()
    for (const box of await item(page, id).locator('textarea').all()) if (!(await box.inputValue())) await box.fill('네, 그렇게 하고 있습니다')
  }
  await page.getByTestId('plan-save').click()
  await page.waitForTimeout(900)
  t = await todos(page)
  check('P5c 답이 다 모이면 답 받기 할 일이 끝난다 · 여쭐 문구는 사라짐', t.length === 1 && t[0].completed === true && (await page.getByTestId('plan-copy').count()) === 0, t)
  await ctx.close()
}

for (const [w, tag] of [[390, '390'], [360, '360']]) {
  const { ctx, page } = await open({ width: w, height: 780 }, true)
  await openPlan(page, 'm2', 'b0')
  const s = await text(inSheet(page))
  check(`P6 ${tag} 정책자금 — 다섯 줄 · 여쭐 것`, (await page.getByTestId('plan-item').count()) === 5 && /갚을 계획/.test(s), s)
  await page.getByTestId('plan-why').click()
  check(`P6b ${tag} 공고에 심사표가 없다고 밝힌다`, /심사 항목표가 없어/.test(await text(page.getByTestId('plan-why-body'))), await text(page.getByTestId('plan-why-body')))
  await shot(page, `P6-fund-${tag}`)
  check(`P7 ${tag} 넘침 0 · 40px 아래 단추 0`, (await wide(page)) <= 1 && (await small(page)).length === 0, { w: await wide(page), s: await small(page) })
  await openPlan(page, 'm2', 'b1')
  await item(page, 'build').getByRole('button').first().click()
  const sms = await page.getByTestId('plan-sms').getAttribute('href')
  check(`P7b ${tag} 로봇 — 배점 · [문자로 열기] 에 글 · 넘침 0`, /30점/.test(await text(item(page, 'goal'))) && /sms:/.test(sms ?? '') && decodeURIComponent(sms ?? '').includes('이다움 대표님') && (await wide(page)) <= 1 && (await small(page)).length === 0, { sms: (sms ?? '').slice(0, 80), w: await wide(page), s: await small(page) })
  await shot(page, `P7-robot-${tag}`)
  await page.getByTestId('plan-tab-check').click()
  await page.waitForTimeout(200)
  check(`P7c ${tag} 점검 칸 넘침 0`, (await wide(page)) <= 1 && (await small(page)).length === 0)
  await shot(page, `P7-check-${tag}`)
  await ctx.close()
}

{
  // 떨어진 건 → 다시 신청: 지난번 답
  const { ctx, page } = await open({ width: 1440, height: 1000 })
  await go(page, '/')
  await page.evaluate(() => {
    const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients'))
    const m = cs.find((c) => c.id === 'm1')
    const first = m.fundingApplications[0]
    m.fundingApplications = [{ ...first, id: 'a0', programName: '2026년 초기창업패키지', status: 'rejected' }, { ...first, id: 'a2', retryOf: 'a0' }]
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
    const rows = JSON.parse(localStorage.getItem('axmvp.module.grants.plans'))
    rows.push({ id: 'plan_a0', clientId: 'm1', data: { appId: 'a0', answers: { 'why-start': '작년에 하신 말씀' }, draft: '' }, createdAt: '2026-02-01T00:00:00.000Z', updatedAt: '2026-02-01T00:00:00.000Z' })
    localStorage.setItem('axmvp.module.grants.plans', JSON.stringify(rows))
  })
  await openPlan(page, 'm1', 'a2')
  check('P6c 다시 신청하는 건 — 지난번에 여쭌 답 1가지 가져오기', /지난번에 여쭌 답 1가지/.test(await text(page.getByTestId('plan-last'))))
  await page.getByTestId('plan-last').click()
  await page.getByTestId('plan-save').click()
  await page.waitForTimeout(500)
  check('P6d 가져와 저장 · 작년 기록은 그대로', (await planOf(page, 'a2')).answers['why-start'] === '작년에 하신 말씀' && (await planOf(page, 'a0')).answers['why-start'] === '작년에 하신 말씀')
  await ctx.close()
}

const TABLE = '평가항목\t평가내용\t배점\n사업의 필요성\t지금 겪는 문제와 지원의 필요성\t30\n기술의 우수성\t기술의 차별성 · 완성도\t40\n시장 진입 전략\t목표 시장 · 판로\t30\n합계\t\t100'
for (const [w, tag] of [[1440, '1440'], [390, '390']]) {
  const { ctx, page } = await open({ width: w, height: w > 900 ? 1000 : 780 }, w < 900)
  await openPlan(page, 'm1', 'a1')
  await item(page, 'why').getByRole('button').first().click()
  await page.getByTestId('plan-answer-why-start').fill('거래처 불량 때문에')
  await page.getByTestId('plan-own-open').click()
  await page.getByTestId('plan-own-text').fill(TABLE)
  await page.getByTestId('plan-own-read').click()
  await page.waitForTimeout(200)
  const rows = page.getByTestId('plan-own-row')
  check(`P9 ${tag} 붙인 평가표 → 항목 셋 · 배점을 더하면 100점`, (await rows.count()) === 3 && /100점이에요/.test(await text(page.getByTestId('plan-own-doubt'))), await text(page.getByTestId('plan-own')))
  check(`P9b ${tag} 넘침 0 · 40px`, (await wide(page)) <= 1 && (await small(page)).length === 0, { w: await wide(page), s: await small(page) })
  await shot(page, `P9-own-${tag}`)
  await rows.nth(2).locator('input').first().fill('시장 진입 계획')
  await page.getByTestId('plan-own-use').click()
  await page.waitForTimeout(200)
  const names = await page.getByTestId('plan-item').evaluateAll((l) => l.map((e) => e.innerText.split('\n')[0]))
  check(`P9c ${tag} 그 항목대로 · 고친 이름으로 · 앞서 적은 답은 남는다`, names.join('|') === '사업의 필요성|기술의 우수성|시장 진입 계획' && /1가지는 지금 항목에 없어/.test(await text(page.getByTestId('plan-rest'))), names)
  await page.getByTestId('plan-save').click()
  await page.waitForTimeout(500)
  const d = await planOf(page, 'a1')
  check(`P9d ${tag} 저장 — 항목 셋 · 답 그대로`, d.own?.length === 3 && d.own[1].points === 40 && d.answers['why-start'] === '거래처 불량 때문에', d)
  await page.getByTestId('plan-copy').click()
  await page.waitForTimeout(300)
  check(`P9e ${tag} 여쭐 문구도 그 항목의 물음`, /정한솔 대표님/.test(await clip(page)) && !/선정되|받을 수 있/.test(await clip(page)), await clip(page))
  await openPlan(page, 'm1', 'a1')
  check(`P9f ${tag} 다시 열어도 그 항목`, /시장 진입 계획/.test(await text(inSheet(page))))
  await shot(page, `P9-items-${tag}`)
  await page.getByTestId('plan-own-off').click()
  await page.waitForTimeout(200)
  check(`P9g ${tag} 정해 둔 항목으로 돌리면 앞서 적은 답이 제자리`, (await page.getByTestId('plan-item').count()) === 4 && /답 1\/9/.test(await text(inSheet(page))), await text(inSheet(page)))

  await page.getByTestId('plan-tab-check').click()
  await page.getByTestId('plan-draft').fill(`저희는 정밀 부품을 만듭니다. ${PEER} 매출은 2024년 41억원, 2025년 80억원입니다. 직원 18명이 일합니다. 사업기간 안에 시제품을 완성하고 9월에 출시할 계획입니다.`)
  await page.getByTestId('plan-tab-talk').click()
  const talk = await text(page.getByTestId('plan-talk'))
  check(`P10 ${tag} 발표 준비 — 항목마다 흔히 나오는 질문 · 공고에 적힌 것이 아니라고 · 먼저 맞출 숫자`, (await page.getByTestId('plan-talk-row').count()) >= 3 && /공고에 적힌 것은 아니에요/.test(talk) && /글에는 80억원\(2025년\), 우리 기록에는 52억원/.test(talk) && /기억해 두실 숫자/.test(talk), talk)
  check(`P10b ${tag} 넘침 0 · 40px`, (await wide(page)) <= 1 && (await small(page)).length === 0, { w: await wide(page), s: await small(page) })
  await shot(page, `P10-talk-${tag}`)
  await page.getByTestId('plan-talk-copy').click()
  await page.waitForTimeout(300)
  const say = await clip(page)
  check(`P10c ${tag} 연습 질문 글 — 부르는 말 · 실제 질문은 다를 수 있다 · 장담 0`, /정한솔 대표님/.test(say) && /실제 질문은 다를 수 있습니다/.test(say) && !/선정되|합격|우리 기록/.test(say), say)
  await ctx.close()
}

{
  const { ctx, page } = await open({ width: 390, height: 780 }, true)
  await go(page, '/')
  await page.evaluate(() => {
    const cs = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients'))
    const m = cs.find((c) => c.id === 'm1')
    m.fundingApplications = [{ ...m.fundingApplications[0], status: 'submitted', submittedAt: '2027-01-03' }]
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(cs))
  })
  await go(page, '/ops/clients/m1?tab=funding')
  await page.getByTestId('apply-talk').click()
  await page.getByTestId('plan-talk').waitFor()
  check('P10d 접수한 건 — [발표 · 현장 확인 준비] → 발표 준비 탭부터', (await page.getByTestId('plan-tab-talk').getAttribute('aria-selected')) === 'true')
  await go(page, '/ops/clients/m1?tab=funding&plan=talk')
  await page.getByTestId('plan-talk').waitFor({ timeout: 8000 }).catch(() => undefined)
  check('P10e ?plan=talk 로도 바로 · 주소 값은 지움', (await page.getByTestId('plan-talk').count()) === 1 && !/plan=/.test(page.url()), page.url())
  await ctx.close()
}

{
  const { ctx, page } = await open({ width: 1440, height: 1000 })
  await openPlan(page, 'm1', 'a1')
  await item(page, 'why').getByRole('button').first().click()
  await page.getByTestId('plan-answer-why-start').fill('옛 답')
  await page.getByTestId('plan-save').click()
  await page.waitForTimeout(500)
  await page.getByTestId('plan-answer-why-now').fill('여기서 적다 만 답')
  // 다른 기기에서 그 사이 다른 답 · 쓰신 글을 저장했다
  await page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('axmvp.module.grants.plans'))
    const r = rows.find((x) => x.id === 'plan_a1')
    r.data = { ...r.data, answers: { ...r.data.answers, 'why-start': '휴대폰에서 고친 새 답' }, draft: '휴대폰에서 붙인 글' }
    localStorage.setItem('axmvp.module.grants.plans', JSON.stringify(rows))
  })
  await openPlan(page, 'm1', 'a1')
  await item(page, 'why').getByRole('button').first().click()
  check('P11 다른 기기에서 고친 답은 그대로 · 여기서 적다 만 답은 남는다', (await page.getByTestId('plan-answer-why-start').inputValue()) === '휴대폰에서 고친 새 답' && (await page.getByTestId('plan-answer-why-now').inputValue()) === '여기서 적다 만 답' && (await page.getByTestId('plan-mine').count()) === 0)
  await page.getByTestId('plan-save').click()
  await page.waitForTimeout(500)
  const d = await planOf(page, 'a1')
  check('P11b 저장해도 다른 기기의 글이 사라지지 않는다', d.answers['why-start'] === '휴대폰에서 고친 새 답' && d.answers['why-now'] === '여기서 적다 만 답' && d.draft === '휴대폰에서 붙인 글', d)
  await page.getByTestId('plan-answer-why-now').fill('이 화면의 답')
  await page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('axmvp.module.grants.plans'))
    const r = rows.find((x) => x.id === 'plan_a1')
    r.data = { ...r.data, answers: { ...r.data.answers, 'why-now': '저 기기의 답' } }
    localStorage.setItem('axmvp.module.grants.plans', JSON.stringify(rows))
  })
  await openPlan(page, 'm1', 'a1')
  check('P11d 같은 칸을 둘 다 고쳤으면 저장된 것을 보이고 묻는다', (await page.getByTestId('plan-mine').count()) === 1)
  await page.getByTestId('plan-mine-use').click()
  await item(page, 'why').getByRole('button').first().click()
  check('P11e [적다 만 것으로 바꾸기]', (await page.getByTestId('plan-answer-why-now').inputValue()) === '이 화면의 답')
  await page.getByTestId('plan-save').click()
  await page.waitForTimeout(400)

  await page.getByTestId('plan-asked').click()
  await page.waitForTimeout(700)
  check('P11f [보냈어요] → 할 일 한 줄', (await todos(page)).length === 1)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await page.waitForTimeout(900)
  check('P11g 되돌리기 → 할 일 · 여쭌 날이 사라지고 단추가 다시', (await todos(page)).length === 0 && (await planOf(page, 'a1')).sentOn === '' && (await page.getByTestId('plan-asked').count()) === 1, await todos(page))
  await ctx.close()
}

{
  const { ctx, page } = await open({ width: 390, height: 780 }, true)
  await go(page, '/ops/clients/m1?tab=funding&plan=1')
  await page.getByTestId('plan-item').first().waitFor({ timeout: 8000 }).catch(() => undefined)
  check('P8 말로 · 주소로 들어오면 준비 중인 건의 창이 바로 · 주소 값은 지움', /2027년 초기창업패키지/.test(await text(inSheet(page))) && !/plan=1/.test(page.url()), page.url())
  await ctx.close()
}

check('P7 화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nplanprep: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
