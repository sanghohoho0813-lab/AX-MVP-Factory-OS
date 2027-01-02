/**
 * 영업 관리 (D-114) — 브라우저 인수 시험.
 *
 *   node e2e/sales.mjs <baseUrl>
 *
 * 지키려는 것
 *   1. 사이드바 영업 묶음은 '영업 관리' 한 줄만 늘었다 (영업 관리 · 영업자 정산 · 1차 미팅 체크리스트 자리)
 *   2. 영업 도구 모음에 쌓인 영업 기록이 한 번 옮겨 온다 (원본 줄은 그대로)
 *   3. 새 잠재고객 → '잠재 고객' 칸 · 고객 관리 '잠재고객' 에 보인다 · 메뉴 숫자(계약 고객)는 그대로
 *   4. '계약 완료' 로 옮기면 계약 고객이 되고 메뉴 숫자가 하나 는다
 *   5. 상담신청 → 새 고객사로 만들기 = 잠재고객(유입 '홈페이지 상담신청')
 *   6. 업체 상세 '영업' 칸 — 잠재고객이면 펼쳐져 있다
 *   7. 휴대폰 — 칸 고르기로 한 칸씩, 옆으로 넘치지 않는다
 *   8. 테마를 바꾸면 보드 강조색도 따라간다 (따로 칠한 색이 없다)
 */

import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) { pass++; console.log('PASS ', n) }
  else { fail++; console.log('FAIL ', n, d ?? '') }
}

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })

/** 옛 영업 도구 모음 기록 — 한솔테크(계약 고객)는 제안 발송, 새로 넣는 계약 전 업체는 자료 요청 */
const legacyScript = () => {
  const k = 'axmvp.v1.operations_clients'
  const list = JSON.parse(localStorage.getItem(k) ?? '[]')
  const now = new Date().toISOString()
  list.push({ id: 'cli_legacy_lead', workspaceId: null, companyName: '옛영업상사', contactName: '정대표', status: 'waiting', createdAt: now, updatedAt: now })
  localStorage.setItem(k, JSON.stringify(list))
  localStorage.setItem('axmvp.module.sales-kit.accounts', JSON.stringify([
    { id: 'row1', clientId: 'cli_legacy_lead', data: { stage: 'docs_requested', dbSource: '소개', referrer: '박소개', interests: ['가지급금', '정관정비'], concern: '가지급금 정리', expectedFee: 600, memo: '옛 메모' }, createdAt: now, updatedAt: now },
  ]))
}

const clientsBadge = async (page) => ((await page.locator('aside [data-nav-badge="clients"]').innerText().catch(() => '')) ?? '').trim()

/* ---- 1440 ---- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(legacyScript)
  await page.goto(BASE + '/sales', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)

  check('주소: /sales → /sales/board', page.url().endsWith('/sales/board'), page.url())
  const salesGroup = await page.locator('aside nav').innerText()
  const i1 = salesGroup.indexOf('영업 관리')
  const i2 = salesGroup.indexOf('영업자 정산')
  const i3 = salesGroup.indexOf('1차 미팅 체크리스트')
  check('사이드바: 영업 묶음 = 영업 관리 · 영업자 정산 · 1차 미팅 체크리스트', i1 > 0 && i1 < i2 && i2 < i3, `${i1} ${i2} ${i3}`)
  check('사이드바: 영업 관리에 불이 켜진다', ((await page.locator('aside a[aria-current="page"]').innerText()) ?? '').includes('영업 관리'))
  check('사이드바: 영업 보드 · 미팅 준비 같은 줄을 따로 만들지 않았다', !salesGroup.includes('영업 보드') && !salesGroup.includes('미팅 준비'))

  // 옛 기록 옮기기
  const board = page.getByTestId('sales-board')
  const m1done = board.locator('[data-sales-col="m1done"]')
  check('옮기기: 옛 기록이 1차 미팅 완료 칸에 (자료 요청 → 1차 미팅 완료)', ((await m1done.innerText()) ?? '').includes('옛영업상사'), await m1done.innerText())
  check('옮기기: 유입 · 소개자 · 관심사 · 수임료가 카드에', /소개/.test(await m1done.innerText()) && (await m1done.innerText()).includes('박소개') && (await m1done.innerText()).includes('가지급금') && (await m1done.innerText()).includes('600만'), await m1done.innerText())
  const rows = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.module.sales-kit.accounts') ?? '[]').length)
  check('옮기기: 원본 줄은 그대로', rows === 1)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const dupCount = await page.getByTestId('sales-board').getByText('옛영업상사').count()
  check('옮기기: 새로고침해도 한 번만 (두 번 옮기지 않는다)', dupCount === 1, String(dupCount))
  const act = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'cli_legacy_lead').activity.filter((a) => a.text.includes('영업 도구 모음 기록 옮김')).length)
  check('옮기기: 활동 기록도 한 줄만', act === 1, String(act))

  // 계약 고객은 계약 완료 칸
  check('보드: 영업 칸 없던 계약 고객은 계약 완료 칸', ((await board.locator('[data-sales-col="contracted"]').innerText()) ?? '').includes('한솔테크'))
  check('보드: 여섯 칸 + 보류 · 이탈', (await page.locator('[data-sales-col]').count()) >= 8)

  // 새 잠재고객
  const before = await clientsBadge(page)
  await page.getByRole('button', { name: /새 잠재고객/ }).click()
  const dlg = page.getByRole('dialog', { name: '새 잠재고객' })
  await dlg.getByLabel('회사명 *').fill('보드시험테크')
  await dlg.getByLabel('대표자·담당자').fill('한시험')
  await dlg.getByLabel('유입 경로').selectOption('소개')
  await dlg.getByLabel('예상 수임료 (만원)').fill('300')
  check('새 잠재고객: 관심사는 1차 미팅 뒤에 — 등록 창에는 고르는 칸이 없다', (await dlg.getByRole('button', { name: '절세' }).count()) === 0 && ((await dlg.innerText()) ?? '').includes('1차 미팅을 마친 뒤'))
  await dlg.getByRole('button', { name: '잠재고객 등록' }).click()
  await page.waitForTimeout(700)
  const leadCol = board.locator('[data-sales-col="lead"]')
  check('새 잠재고객: 잠재 고객 칸에 뜬다', ((await leadCol.innerText()) ?? '').includes('보드시험테크'), await leadCol.innerText())
  check('새 잠재고객: 메뉴 숫자(계약 고객)는 그대로', (await clientsBadge(page)) === before, `${before} → ${await clientsBadge(page)}`)
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.companyName === '보드시험테크'))
  check('새 잠재고객: 계약 전 · 영업 칸 · 수임료 원 단위', stored?.status === 'waiting' && stored?.sales?.stage === 'lead' && stored.sales.expectedFee === 3_000_000 && stored.sales.interests.length === 0, JSON.stringify(stored?.sales))

  // 고객 관리 — 잠재고객 보기
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: /^고객 관리/ }).click()
  await page.waitForTimeout(600)
  const seg = page.getByTestId('client-segment')
  check('고객 관리: 계약 고객 · 잠재고객 · 전체', ((await seg.innerText()) ?? '').replace(/\s+/g, ' ').includes('계약 고객') && (await seg.innerText()).includes('잠재고객'))
  await seg.getByRole('button', { name: /잠재고객/ }).click()
  await page.waitForTimeout(300)
  const mainText = (await page.locator('main').innerText()) ?? ''
  check('고객 관리: 잠재고객 보기에 새 업체 · 옛 업체 · 단계 표시', mainText.includes('보드시험테크') && mainText.includes('옛영업상사') && mainText.includes('잠재 · 잠재 고객') && !mainText.includes('한솔테크'), mainText.slice(0, 400))
  await seg.getByRole('button', { name: /계약 고객/ }).click()
  await page.waitForTimeout(300)
  const contractText = (await page.locator('main').innerText()) ?? ''
  const contractNum = Number(((await seg.getByRole('button', { name: /계약 고객/ }).innerText()) ?? '').replace(/\D/g, ''))
  check('고객 관리: 계약 고객 보기 = 메뉴 숫자', contractNum === Number(await clientsBadge(page)) && !contractText.includes('보드시험테크'), `${contractNum} vs ${await clientsBadge(page)}`)
  await seg.getByRole('button', { name: /전체/ }).click()

  // 업체 상세 — 영업 칸 (잠재고객은 펼쳐져 있다)
  await page.goto(BASE + `/ops/clients/${stored.id}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const card = page.getByTestId('client-sales-card')
  check('업체 상세: 영업 칸이 펼쳐져 있다(잠재고객)', await card.getByLabel('영업 단계').isVisible())
  await card.getByLabel('소개한 사람').fill('김소개')
  await card.getByRole('button', { name: '영업 정보 저장' }).click()
  await page.waitForTimeout(500)
  const saved = await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === id), stored.id)
  check('업체 상세: 영업 정보 저장', saved.sales.referrer === '김소개' && saved.activity[0].text.includes('소개자'), JSON.stringify(saved.sales))
  await card.getByLabel('영업 단계').selectOption('m1sched')
  await page.waitForTimeout(500)
  const s2 = await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === id), stored.id)
  check('업체 상세: 단계 옮김 → 이력', s2.sales.stage === 'm1sched' && s2.sales.history.length === 2)

  // 보드에서 계약 완료로
  await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const before2 = Number(await clientsBadge(page))
  await page.getByTestId('sales-board').getByLabel('보드시험테크 영업 단계').selectOption('contracted')
  // D-122: 계약 완료는 확인 시트 — 받을 날 · 영업자 · 계약 방식까지 한 번에
  const sheet = page.getByTestId('contract-close')
  await sheet.waitFor()
  check('계약 완료: 확인 시트가 뜬다(바로 옮기지 않음)', (await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === id).sales.stage, stored.id)) !== 'contracted')
  await page.getByTestId('contract-close-save').click()
  await page.waitForTimeout(900)
  const s3 = await page.evaluate((id) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === id), stored.id)
  check('계약 완료: 계약함(진행 중) · 계약일 채움', s3.status === 'active' && /^\d{4}-\d{2}-\d{2}$/.test(s3.contract.signedAt), JSON.stringify({ st: s3.status, c: s3.contract.signedAt }))
  check('계약 완료: 수금 항목이 받을 날(계약 7일 뒤)과 함께 생긴다', s3.fees.length >= 1 && s3.fees.every((f) => /^\d{4}-\d{2}-\d{2}$/.test(f.dueDate)), JSON.stringify(s3.fees.map((f) => [f.label, f.amount, f.dueDate])))
  check('계약 완료: 계약 완료 칸으로', ((await page.getByTestId('sales-board').locator('[data-sales-col="contracted"]').innerText()) ?? '').includes('보드시험테크'))
  // D-210: 계약한 업체를 보드에서 계약 전 단계로 옮기지 못한다(머리줄 '계약 완료' · 보드 '진행 중' 두 상태가 되던 것)
  {
    const sel = page.getByTestId('sales-board').getByLabel('보드시험테크 영업 단계')
    const dis = await sel.locator('option').evaluateAll((els) => els.filter((o) => o.disabled).map((o) => o.value))
    check('D-210 보드: 계약한 업체는 계약 전 단계(클로징 · 이탈 등)를 고를 수 없다 · 계약 완료는 그대로', dis.includes('closing') && dis.includes('lost') && !dis.includes('contracted'), dis.join(','))
  }
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: /^일정/ }).click()
  await page.waitForTimeout(700)
  check('계약 완료: 메뉴 숫자(계약 고객)가 하나 는다', Number(await clientsBadge(page)) === before2 + 1, `${before2} → ${await clientsBadge(page)}`)

  // 상담신청 → 새 고객사 = 잠재고객
  await page.goto(BASE + '/ops/inbox', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const ev = page.locator('article', { hasText: '새길바이오' }).first()
  await ev.getByRole('button', { name: /새 업체로 만들기/ }).click()
  await page.waitForTimeout(300)
  const linkDlg = page.getByRole('dialog')
  check('상담신청: 잠재고객으로 등록된다는 안내', ((await linkDlg.innerText()) ?? '').includes('잠재고객'))
  await linkDlg.getByRole('button', { name: '만들고 연결' }).click()
  await page.waitForTimeout(900)
  const fromInbox = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.companyName === '새길바이오'))
  check('상담신청: 새 고객사 = 계약 전 · 잠재 고객 · 유입 홈페이지 상담신청', fromInbox?.status === 'waiting' && fromInbox?.sales?.stage === 'lead' && fromInbox.sales.source === '홈페이지 상담신청', JSON.stringify({ st: fromInbox?.status, s: fromInbox?.sales }))

  // 테마 — 보드의 강조색(고른 칸 · 버튼)은 테마 brand 색을 따른다
  await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
  // D-119: 보드의 주 단추는 '크레탑으로 등록'(새 잠재고객은 흰 단추로)
  const btnColor = async () => page.getByTestId('board-cretop-intake').evaluate((el) => getComputedStyle(el).backgroundColor)
  const c1 = await btnColor()
  const cur = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), cur === 'forest-sage' ? 'burgundy' : 'forest-sage')
  await page.waitForTimeout(250)
  const c2 = await btnColor()
  check('테마: 테마를 바꾸면 보드 버튼 색도 바뀐다', c1 !== c2, `${c1} → ${c2}`)

  check('JS 오류 없음 (1440)', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---- 390 휴대폰 ---- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(legacyScript)
  await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const picker = page.getByTestId('sales-stage-picker')
  check('휴대폰: 칸 고르기 8개', (await picker.getByRole('button').count()) === 8)
  await picker.getByRole('button', { name: /1차 미팅 완료/ }).click()
  await page.waitForTimeout(200)
  check('휴대폰: 고른 칸의 업체만', ((await page.locator('main').innerText()) ?? '').includes('옛영업상사'))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('휴대폰: 옆으로 넘치지 않는다', overflow <= 1, String(overflow))
  const eyebrow = ((await page.locator('header').innerText()) ?? '').replace(/\s+/g, ' ')
  check('휴대폰: 머리줄 영업 › 영업 관리', eyebrow.includes('영업') && eyebrow.includes('영업 관리'), eyebrow.slice(0, 120))
  check('JS 오류 없음 (390)', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---- D-114 2단계: 미팅 준비 (1440) ---- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    const k = 'axmvp.v1.operations_clients'
    const list = JSON.parse(localStorage.getItem(k) ?? '[]')
    const now = new Date().toISOString()
    list.push({ id: 'cli_meet', workspaceId: null, companyName: '미팅정밀', contactName: '김대표', industry: '금속 제조', employeeCount: '26', establishedAt: '2008-03-02', status: 'waiting', createdAt: now, updatedAt: now,
      sales: { stage: 'm1sched', source: '소개', referrer: '', interests: ['가업승계'], concern: '장남 승계', expectedFee: null, history: [{ at: now, from: null, to: 'm1sched' }], movedAt: now, ceoAge: 58, revenueM: 3500 } })
    localStorage.setItem(k, JSON.stringify(list))
  })
  await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
  const tabs = page.getByTestId('sales-tabs')
  check('미팅 준비: 영업 관리 안의 탭 — 영업 보드 · 미팅 준비', ((await tabs.innerText()) ?? '').includes('영업 보드') && (await tabs.innerText()).includes('미팅 준비'))
  await page.getByTestId('sales-board').getByRole('link', { name: '미팅정밀 미팅 준비' }).click()
  await page.waitForTimeout(600)
  check('미팅 준비: 보드 카드에서 그 고객으로 열린다', page.url().includes('/sales/meeting?client=cli_meet') && (await page.getByLabel('미팅 준비할 고객').inputValue()) === 'cli_meet', page.url())
  check('미팅 준비: 사이드바는 그대로 영업 관리 (탭은 목차에 없다)', ((await page.locator('aside a[aria-current="page"]').innerText()) ?? '').includes('영업 관리') && !((await page.locator('aside nav').innerText()) ?? '').includes('미팅 준비'))
  // D-123: 점수는 화면에 없다 — 중요도 5단계 색(숫자는 data-score 에만)
  const lvl = page.getByTestId('lead-score')
  const score1 = Number((await lvl.getAttribute('data-score')) ?? '0')
  const level1 = Number((await lvl.getAttribute('data-level')) ?? '0')
  check('미팅 준비: 중요도 5단계(점수 숫자는 안 보임) · 계산은 20~88', level1 >= 1 && level1 <= 5 && !/\d+점/.test((await lvl.innerText()) ?? '') && score1 >= 20 && score1 <= 88, `${level1} / ${score1}`)
  // D-121: 1차 탭 = 크레탑 분석기 · 엔진 대본(오프닝 · 질문 · 전략 TOP3)은 '영업 대본' 으로 접혀 있다
  check('미팅 준비: 1차는 크레탑 분석기 · 1차 포인트는 접힘', (await page.getByTestId('meeting-cretop').count()) === 1 && (await page.getByTestId('meeting-plan').count()) === 0)
  // D-167: 영업 흐름 카드 · 첫 연락 차수 · 카톡 문구 묶음은 숨김 — 1차 · 2차 · 3차 세 칸
  check('미팅 준비(D-167): 영업 흐름 · 첫 연락 · 카톡 문구 없음 · 차수 세 칸', (await page.getByTestId('sales-journey').count()) === 0 && (await page.getByTestId('meeting-kakao').count()) === 0 && (await page.getByTestId('meeting-rounds').getByRole('button').count()) === 3 && (await page.getByTestId('meeting-rounds').getByRole('button', { name: '첫 연락' }).count()) === 0)
  await page.getByRole('button', { name: /1차 포인트 —/ }).click()
  const main1 = (await page.locator('main').innerText()) ?? ''
  check('미팅 준비: 전략 TOP3 — 가업승계 먼저', main1.includes('먼저 볼 전략 3가지') && main1.indexOf('가업승계') > 0)
  check('미팅 준비(D-167): 1차는 포인트만 — 질문 · 요청할 자료(오프닝 멘트 없음)', ((await page.getByTestId('meeting-rounds').getByRole('button', { name: '1차 미팅' }).getAttribute('aria-pressed')) === 'true') && !((await page.getByTestId('meeting-plan').innerText()) ?? '').includes('오프닝') && /질문 \d+개/.test(main1) && main1.includes('요청할 자료') && main1.includes('미팅정밀'))
  // D-167: 크레탑 없이 항목만 바로 고르기 — 고르면 업체 기록에 남는다
  await page.getByTestId('prep-mode').getByRole('radio', { name: '항목만 바로 고르기' }).click()
  await page.getByTestId('direct-pick-cat').first().waitFor({ timeout: 8000 }).catch(() => {})
  // D-651 분야 7개만 보이고 누른 분야만 펼친다 — '승계·리스크' 를 눌러 '가업승계'
  check('미팅 준비(D-651): 처음엔 분야 7개 단추만 · 항목 칩 0', (await page.getByTestId('direct-pick-cat').count()) === 7 && (await page.getByTestId('direct-pick-items').count()) === 0)
  await page.locator('[data-testid="direct-pick-cat"][data-cat="승계·리스크"]').click()
  await page.getByTestId('direct-pick').getByRole('button', { name: '가업승계', exact: true }).click()
  await page.waitForTimeout(500)
  const picked = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'cli_meet').sales.picks)
  check('미팅 준비(D-167): 항목 바로 고르기 → 업체 기록(sales.picks) · 고른 항목 포인트', Array.isArray(picked) && picked.includes('가업승계') && (await page.getByTestId('meeting-cretop').count()) === 0 && ((await page.getByTestId('direct-pick-points').innerText()) ?? '').includes('가업승계'), JSON.stringify(picked))
  await page.getByTestId('prep-mode').getByRole('radio', { name: '크레탑 분석기로' }).click()
  for (const [name, word, gone] of [['2차 미팅', '핵심 이슈 3가지', '마무리 말'], ['3차 클로징', '계약 준비', '가격 이야기']]) {
    await page.getByTestId('meeting-rounds').getByRole('button', { name }).click()
    await page.waitForTimeout(150)
    const t = (await page.getByTestId('meeting-plan').innerText()) ?? ''
    check(`미팅 준비: ${name} — 포인트만(멘트 '${gone}' 없음)`, t.includes(word) && !t.includes(gone), t.slice(0, 160))
  }
  // D-124: 아직 오지 않은 차수(1차 미팅 예정인데 3차)는 미리 보기만 — 기록 · 회사 사정 칸이 없다
  await page.getByTestId('meeting-rounds').getByRole('button', { name: '3차 클로징' }).click()
  await page.waitForTimeout(150)
  check('미팅 준비: 아직 오지 않은 3차는 미리 보기 — 기록 칸 없음', (await page.getByTestId('round-ahead').count()) === 1 && (await page.getByTestId('meeting-recorder').count()) === 0 && (await page.getByTestId('meeting-rounds').getByRole('button', { name: '3차 클로징' }).getAttribute('data-ahead')) === '1')
  // D-171: 클로징이 3차가 아닐 수도 — 4 · 5차를 한 번 눌러 고른다(차수 단추 이름 · 업체 기록 · 활동 기록)
  await page.getByTestId('closing-round').getByRole('radio', { name: '4차' }).click()
  await page.waitForTimeout(500)
  const cr = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'cli_meet'))
  check('미팅 준비(D-171): 클로징 4차로 고르면 차수 단추 "4차 클로징" · 업체 기록 · 활동 기록', (await page.getByTestId('meeting-rounds').getByRole('button', { name: '4차 클로징' }).count()) === 1 && cr.sales.closingRound === 4 && cr.activity.some((a) => a.text.includes('클로징 차수 — 4차')) && ((await page.getByTestId('round-ahead').innerText()) ?? '').includes('4차 미팅은'), JSON.stringify({ btn: await page.getByTestId('meeting-rounds').innerText(), cr: cr.sales.closingRound, act: cr.activity?.[0]?.text, ahead: await page.getByTestId('round-ahead').innerText().catch(() => '') }))
  await page.getByTestId('closing-round').getByRole('radio', { name: '3차' }).click()
  await page.waitForTimeout(400)
  check('미팅 준비(D-171): 다시 3차로', (await page.getByTestId('meeting-rounds').getByRole('button', { name: '3차 클로징' }).count()) === 1)
  await page.getByTestId('meeting-rounds').getByRole('button', { name: '1차 미팅' }).click()
  await page.waitForTimeout(150)
  const recBox = await page.getByTestId('meeting-recorder').boundingBox()
  const profBox = await page.getByRole('button', { name: /미팅에서 알게 된 회사 사정/ }).boundingBox()
  check('미팅 준비: 회사 사정 칸은 미팅 기록 아래', !!recBox && !!profBox && profBox.y > recBox.y)
  await page.getByRole('button', { name: /미팅에서 알게 된 회사 사정/ }).click()
  await page.getByRole('button', { name: '가지급금 있음' }).click()
  await page.getByTestId('profile-save').click()
  await page.waitForTimeout(500)
  const score2 = Number((await page.getByTestId('lead-score').getAttribute('data-score')) ?? '0')
  check('미팅 준비: 체크를 켜고 저장하면 중요도 계산이 오른다', score2 > score1, `${score1} → ${score2}`)
  // 미팅 기록 — 1차
  await page.getByTestId('meeting-rounds').getByRole('button', { name: '1차 미팅' }).click()
  // 차수를 바꾸면 기록 칸이 새로 그려진다 — 새 칸이 뜬 뒤에 적는다(옛 칸에 적으면 사라진다)
  await page.getByRole('heading', { name: '1차 미팅 기록' }).waitFor()
  const rec = page.getByTestId('meeting-recorder')
  await rec.getByLabel('미팅에서 나온 말 · 메모').fill('가지급금 정리는 관심 있는데 비용이 부담되고 세무사랑 상의해볼게요')
  await rec.getByRole('button', { name: '메모 정리하기' }).click()
  const an = (await page.getByTestId('meeting-analysis').innerText()) ?? ''
  check('미팅 기록: 반응 · 망설임 · 주제를 나눈다', an.includes('신중·부담 반응 추정') && an.includes('비용/수임료 부담') && an.includes('가지급금'), an.slice(0, 200))
  await rec.getByRole('button', { name: '기록 저장' }).click()
  await page.waitForTimeout(700)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'cli_meet'))
  check('미팅 기록: 저장 — 미팅 목록 · 1차 미팅 완료로 · 다음 할 일 · 체크 유지', saved.sales.meetings?.length === 1 && saved.sales.stage === 'm1done' && saved.nextAction.startsWith('2차 미팅 준비') && saved.sales.flags?.gajigeup === true, JSON.stringify({ st: saved.sales.stage, n: saved.nextAction }))
  // D-125: 저장하면 마무리 카드 — 감사 카톡(+ 받을 자료)을 한 덩어리로 · 보내기 · 전화 · 다음 차수는 누를 때
  const wrap = page.getByTestId('meeting-wrapup')
  const wrapText = (await wrap.innerText().catch(() => '')) ?? ''
  // D-167: 감사 카톡은 숨김 — 받기로 한 자료가 있으면 '요청 자료' 만
  check('미팅 기록: 저장 뒤 마무리 카드 — 다음 약속 · 카톡 인사 없음(요청 자료만)', (await wrap.count()) === 1 && wrapText.includes('다음 약속') && !wrapText.includes('보낼 카톡') && ((await page.getByTestId('wrapup-kakao').count()) === 0 || wrapText.includes('요청 자료')), wrapText.slice(0, 200))
  await page.getByTestId('wrapup-next').click()
  await page.waitForTimeout(400)
  check('미팅 기록: 마무리 카드에서 누르면 2차 준비로', ((await page.getByTestId('meeting-rounds').getByRole('button', { name: '2차 미팅' }).getAttribute('aria-pressed')) === 'true'))
  const prevPts = (await page.getByTestId('meeting-prev-points').innerText().catch(() => '')) ?? ''
  check('미팅 준비(D-167): 2차에 1차 메모가 올라온다(앞 미팅에서 적은 것)', prevPts.includes('1차') && prevPts.includes('가지급금'), prevPts.slice(0, 200))
  // 업체 상세 → 미팅 준비 링크
  await page.goto(BASE + '/ops/clients/cli_meet', { waitUntil: 'networkidle' })
  await page.getByTestId('client-sales-card').getByRole('link', { name: '미팅 준비' }).click()
  await page.waitForTimeout(500)
  check('업체 상세 영업 칸 → 미팅 준비 (그 고객)', page.url().includes('client=cli_meet'))
  const act = saved.activity.map((a) => a.text).join(' | ')
  check('활동 기록: 고객 정보 수정 · 미팅 기록 · 단계 옮김', act.includes('영업 고객 정보 수정') && act.includes('1차 미팅 기록') && act.includes('1차 미팅 예정 → 1차 미팅 완료'), act.slice(0, 300))
  check('JS 오류 없음 (미팅 준비)', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---- 미팅 준비 390 ---- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR' })
  const page = await ctx.newPage()
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.goto(BASE + '/sales/meeting', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('미팅 준비 390: 옆으로 넘치지 않는다', overflow <= 1, String(overflow))
  check('미팅 준비 390: 차수 세 칸이 한 줄(D-167 첫 연락 숨김)', (await page.getByTestId('meeting-rounds').getByRole('button').count()) === 3)
  await ctx.close()
}

/* ---- D-218 미팅 준비 — 마무리 카드 · 클로징 기록 · 받은 자료 · 저장 실패 · 다음 약속 창 · 배너 · 보류 차수 · 클로징 이름 (1440) ---- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
  // 저장 실패 흉내 — 이 키에 쓰는 것만 막는다(qa:steady 와 같은 방법)
  await ctx.addInitScript(() => {
    const orig = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      if (window.__failKey && k === window.__failKey) throw new Error('저장 실패(시험)')
      return orig.call(this, k, v)
    }
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
  const CK = 'axmvp.v1.operations_clients'
  const failOn = (k) => page.evaluate((x) => { window.__failKey = x }, k)
  const rec = (id) => page.evaluate(([k, x]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === x), [CK, id])
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  const today = await page.evaluate(() => { const d = new Date(); const p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` })
  await page.evaluate(([k, today]) => {
    const list = JSON.parse(localStorage.getItem(k) ?? '[]')
    const now = new Date().toISOString()
    const base = { workspaceId: null, contactName: '박대표', industry: '금속 제조', employeeCount: '12', establishedAt: '2015-03-02', status: 'waiting', createdAt: now, updatedAt: now }
    const sales = (stage) => ({ stage, source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, history: [{ at: now, from: null, to: stage }], movedAt: now })
    list.push({ ...base, id: 'cli_d218', companyName: '마무리정밀', documents: { financialStatements: { received: true, issuedAt: today, fileName: '' } }, sales: sales('m1sched') })
    list.push({ ...base, id: 'cli_d218b', companyName: '첫연락상사', nextAction: '첫 연락', nextActionDueDate: today, sales: sales('lead') })
    list.push({ ...base, id: 'cli_d218c', companyName: '보류기공', sales: sales('hold') })
    localStorage.setItem(k, JSON.stringify(list))
  }, [CK, today])

  // 1) 영업 보드 · 오늘 약속처럼 주소에 차수 없이 열고 1차를 기록해도 마무리 카드가 보인다
  await page.goto(BASE + '/sales/meeting?client=cli_d218', { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: '1차 미팅 기록' }).waitFor()
  const r1 = page.getByTestId('meeting-recorder')
  await r1.getByLabel('미팅에서 나온 말 · 메모').fill('가지급금 정리에 관심. 재무제표는 지난주에 보냈다고 하심. 주주명부 보내 주기로 함')
  await r1.getByRole('button', { name: '메모 정리하기' }).click()
  const nextDocs = (await page.getByTestId('meeting-analysis').locator('dt', { hasText: '다음에 받을 자료' }).locator('xpath=following-sibling::dd[1]').innerText()) ?? ''
  check('D-218 받은 자료: 서류함에서 받은 재무제표는 다음에 받을 자료에서 빠지고 "이미 받은 자료" 로 알린다', !nextDocs.includes('재무제표') && nextDocs.includes('주주명부') && (await page.getByTestId('meeting-docs-had').count()) === 1 && ((await page.getByTestId('meeting-docs-had').innerText()) ?? '').includes('재무제표'), nextDocs.slice(0, 200))
  check('D-218 받은 자료: 다음 약속 문구에도 재무제표 없음', !(await r1.getByLabel('다음 약속').inputValue()).includes('재무제표'), await r1.getByLabel('다음 약속').inputValue())
  await r1.getByRole('button', { name: '기록 저장' }).click()
  await page.waitForTimeout(800)
  const wrap1 = page.getByTestId('meeting-wrapup')
  check('D-218 1차 기록(주소에 차수 없음): 저장 뒤 마무리 카드가 보인다(예전: 2차 기록 칸으로 넘어가 사라짐)', (await wrap1.count()) === 1 && ((await wrap1.innerText()) ?? '').includes('1차 미팅을 기록했습니다'), `${await wrap1.count()} ${page.url()}`)
  const kakao1 = (await page.getByTestId('wrapup-kakao').innerText().catch(() => '')) ?? ''
  check('D-218 받은 자료: 요청 자료 카톡에 재무제표 없음 · 주주명부는 있음', kakao1 !== '' && !kakao1.includes('재무제표') && kakao1.includes('주주명부'), kakao1.slice(0, 200))
  check('D-218 마무리 카드: 다음 약속 고치는 곳 이름이 실제 단추와 같다([고치기])', ((await wrap1.innerText()) ?? '').includes('[고치기]'))

  // 2) 2차를 기록하면 다음은 클로징 — 클로징 미팅도 이 화면에서 기록하고 단계를 옮긴다
  await page.getByTestId('wrapup-next').click()
  await page.getByRole('heading', { name: '2차 미팅 기록' }).waitFor()
  const r2 = page.getByTestId('meeting-recorder')
  await r2.getByLabel('미팅에서 나온 말 · 메모').fill('제안서 보고 긍정적. 비용은 나눠 내고 싶다고 함')
  await r2.getByRole('button', { name: '메모 정리하기' }).click()
  await r2.getByRole('button', { name: '기록 저장' }).click()
  await page.waitForTimeout(800)
  check('D-218 2차 기록: 저장 · 2차 미팅 단계 · 마무리 카드', (await rec('cli_d218')).sales.stage === 'm2' && (await page.getByTestId('meeting-wrapup').count()) === 1)
  await page.getByTestId('wrapup-next').click()
  await page.waitForTimeout(300)
  check('D-218 클로징: 2차를 기록한 뒤 3차는 미리 보기가 아니라 기록 칸 + 단계 옮기기(예전: "아직 2차 미팅 단계" 로 막힘)', (await page.getByTestId('round-ahead').count()) === 0 && (await page.getByTestId('meeting-recorder').count()) === 1, ((await page.getByTestId('round-ahead').innerText().catch(() => '')) ?? '').slice(0, 80))
  const r3 = page.getByTestId('meeting-recorder')
  await r3.getByLabel('미팅에서 나온 말 · 메모').fill('계약 조건 회신 주기로 함. 다음 주 계약서 검토')
  await r3.getByRole('button', { name: '메모 정리하기' }).click()
  const r3t = ((await r3.innerText()) ?? '').replace(/\s+/g, ' ').replace(/ (으로|로) 옮기기/, '$1 옮기기')
  check('D-218 클로징: 정리하면 "영업 단계를 3차 클로징으로 옮기기" 가 켜져 있다(조사도 바르게)', r3t.includes('3차 클로징으로 옮기기') && (await r3.locator('label', { hasText: '옮기기' }).locator('input[type=checkbox]').isChecked()), r3t.slice(-300))
  await r3.getByRole('button', { name: '기록 저장' }).click()
  await page.waitForTimeout(800)
  const c3 = await rec('cli_d218')
  check('D-218 클로징: 3차 기록 저장 → 3차 클로징 단계 · 미팅 기록 3건', c3.sales.stage === 'closing' && c3.sales.meetings.length === 3, JSON.stringify({ st: c3.sales.stage, n: c3.sales.meetings?.length }))

  // 3) 클로징을 4차로 고르면 단계 표시도 4차 클로징(예전: 단계 표시 '3차 클로징' · 차수 단추 '4차 클로징' 이 함께)
  await page.getByTestId('closing-round').getByRole('radio', { name: '4차' }).click()
  await page.waitForTimeout(500)
  const badge = (await page.getByTestId('meeting-summary').locator('[data-stage-badge]').innerText()) ?? ''
  check('D-218 클로징 4차: 단계 표시 "4차 클로징" (차수 단추와 같다)', badge.includes('4차 클로징'), badge)

  // 4) 미팅 기록 저장 실패 — 화면은 저장 전으로(미팅 기록 수 · 단계 그대로) · 다시 누르면 한 건만
  await page.getByTestId('meeting-wrapup').getByRole('button', { name: '기록 하나 더' }).click().catch(() => {})
  const r4 = page.getByTestId('meeting-recorder')
  await r4.getByLabel('미팅에서 나온 말 · 메모').fill('계약서 문구 한 줄 고쳐 달라고 함')
  await r4.getByRole('button', { name: '메모 정리하기' }).click()
  await failOn(CK)
  await r4.getByRole('button', { name: '기록 저장' }).click()
  await page.waitForTimeout(800)
  const pastBtn = (await page.getByRole('button', { name: /지난 미팅 기록/ }).innerText()) ?? ''
  check('D-218 저장 실패: 지난 미팅 기록이 저장 안 된 건까지 세지 않는다(4건 아님) · 적은 메모 그대로', !pastBtn.includes('4건') && pastBtn.includes('3건') && (await r4.getByLabel('미팅에서 나온 말 · 메모').inputValue()).includes('한 줄'), pastBtn)
  await failOn(null)
  await r4.getByRole('button', { name: '메모 정리하기' }).click().catch(() => {})
  await r4.getByRole('button', { name: '기록 저장' }).click()
  await page.waitForTimeout(800)
  check('D-218 저장 실패 뒤 다시 저장: 미팅 기록은 한 건만 더해진다(4건)', (await rec('cli_d218')).sales.meetings.length === 4, String((await rec('cli_d218')).sales.meetings.length))

  // 5) 회사 사정 저장 실패 — 적은 메모가 사라지지 않는다
  {
    // STAB(D-548) 화면 아래쪽 소제목에 마우스를 올려 두면 설명 상자가 문서 끝을 늘였다 줄였다 해서 화면이 떨렸다(시험이 30초 멈춤) — 이제 위로 열리고 문서 길이 그대로
    const ctxBtn = page.getByRole('button', { name: /미팅에서 알게 된 회사 사정/ })
    await ctxBtn.scrollIntoViewIfNeeded()
    const bb = await ctxBtn.boundingBox()
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2)
    const jitter = await page.evaluate(() => new Promise((res) => { const seen = new Set(); let n = 0; const tick = () => { seen.add(`${document.documentElement.scrollHeight}/${Math.round(scrollY)}`); if (++n < 40) requestAnimationFrame(tick); else res([...seen]) }; tick() }))
    const place = await page.locator('[data-testid="hint-tip"]:visible').first().getAttribute('data-place').catch(() => null)
    check('STAB 화면 아래 소제목에 마우스 — 문서 길이 · 스크롤이 떨리지 않음(설명 상자는 위로)', jitter.length === 1 && place === 'above', { jitter, place })
  }
  await page.getByRole('button', { name: /미팅에서 알게 된 회사 사정/ }).click()
  const memoBox = page.getByLabel('상담 메모')
  await memoBox.fill('가지급금 2억 · 자녀 1명 근무')
  await failOn(CK)
  await page.getByTestId('profile-save').click()
  await page.waitForTimeout(800)
  check('D-218 회사 사정 저장 실패: 적은 상담 메모가 그대로 남는다(예전: 옛 값으로 비워짐)', (await memoBox.inputValue()) === '가지급금 2억 · 자녀 1명 근무', await memoBox.inputValue())
  await failOn(null)
  await page.getByTestId('profile-save').click()
  await page.waitForTimeout(800)
  check('D-218 회사 사정: 다시 누르면 저장된다', (await rec('cli_d218')).sales.memo === '가지급금 2억 · 자녀 1명 근무')

  // 6) 다음 약속 고치기 창 — 업체를 바꾸면 앞 업체 글이 따라오지 않는다
  await page.getByTestId('next-step-edit').click()
  await page.getByTestId('next-step').locator('input').first().fill('마무리정밀 계약서 회신')
  await page.getByLabel('미팅 준비할 고객').selectOption('cli_d218b')
  await page.waitForTimeout(500)
  const ns = page.getByTestId('next-step')
  const leaked = (await ns.getAttribute('data-open')) === '1' && (await ns.locator('input').first().inputValue()).includes('마무리정밀')
  check('D-218 다음 약속: 고치던 글이 다른 업체로 넘어가지 않는다', !leaked)

  // 7) '오늘 1차 미팅' 안내는 1차 미팅 예정일 때만(첫 연락 약속에는 안 뜬다)
  await page.goto(BASE + '/sales/meeting?client=cli_d218b&round=1', { waitUntil: 'networkidle' })
  await page.getByTestId('meeting-rounds').waitFor()
  check("D-218 안내: 잠재고객의 '첫 연락' 약속 날에는 '오늘 1차 미팅' 안내가 없다", (await page.getByTestId('meeting-jump-record').count()) === 0)

  // 8) 미팅 전에 보류한 업체는 1차로 열린다(예전: 3차 클로징)
  await page.goto(BASE + '/sales/meeting?client=cli_d218c', { waitUntil: 'networkidle' })
  await page.getByTestId('meeting-rounds').waitFor()
  check('D-218 보류: 미팅 기록이 없으면 1차 미팅으로 열린다', (await page.getByTestId('meeting-rounds').getByRole('button', { name: '1차 미팅' }).getAttribute('aria-pressed')) === 'true')

  check('JS 오류 없음 (D-218)', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---- D-114 3단계: 상품·제안 (1440) ---- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    const k = 'axmvp.v1.operations_clients'
    const list = JSON.parse(localStorage.getItem(k) ?? '[]')
    const now = new Date().toISOString()
    list.push({ id: 'cli_prop', workspaceId: null, companyName: '제안정밀', contactName: '김대표', industry: '금속 제조', employeeCount: '26', establishedAt: '2008-03-02', status: 'waiting', createdAt: now, updatedAt: now,
      sales: { stage: 'closing', source: '소개', referrer: '', interests: ['가업승계', '미처분이익잉여금'], concern: '', expectedFee: null, history: [{ at: now, from: null, to: 'closing' }], movedAt: now, ceoAge: 58, revenueM: 3500 } })
    localStorage.setItem(k, JSON.stringify(list))
  })
  await page.goto(BASE + '/sales/proposal?client=cli_prop', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  check('상품·제안: 탭 세 개', ((await page.getByTestId('sales-tabs').innerText()) ?? '').includes('상품·제안'))
  const rec = page.getByTestId('recommended')
  check('상품·제안: 추천 3이 골라진 채 시작 — 가업승계 사전점검 먼저', (await rec.getByRole('button', { pressed: true }).count()) === 3 && ((await rec.innerText()) ?? '').indexOf('가업승계 사전점검') >= 0)
  check('상품·제안: 합계 = 원본 가격 합 (500 + 200 + 200 = 900만원)', ((await page.getByTestId('proposal-sum').innerText()) ?? '').includes('900만원'), await page.getByTestId('proposal-sum').innerText())
  // D-1010: 추천은 맞춤 추천과 같은 판정 — 상품 까닭이 그 업체 맞춤 추천 카드의 머리글 그대로
  {
    const why = /맞춤 추천 — (.+)/.exec((await rec.innerText()) ?? '')?.[1]?.trim() ?? ''
    const p2 = await ctx.newPage()
    await p2.goto(BASE + '/ops/clients/cli_prop?tab=smart', { waitUntil: 'networkidle' })
    await p2.waitForTimeout(1200)
    for (const b of await p2.getByRole('button', { name: /모두 보기|모두 펼치기|더 보기|나머지/ }).all()) await b.click().catch(() => {})
    await p2.waitForTimeout(300)
    const cards = ((await p2.locator('main').innerText()) ?? '').replace(/\s+/g, ' ')
    check('상품·제안(D-1010): 추천 까닭 = 그 업체 맞춤 추천 카드 글 그대로', why.length > 5 && cards.includes(why.replace(/\s+/g, ' ')), why)
    await p2.close()
  }
  const doc1 = (await page.getByTestId('proposal-doc').innerText()) ?? ''
  // D-167: 문서는 방문 리포트 · 필요 서류(요청 자료) 둘 — 제안서 · 업무범위서 · 견적 카톡 · 상황별 카톡은 숨김
  check('상품·제안(D-167): 문서 두 가지 — 방문 리포트가 먼저', (await page.getByTestId('proposal-docs').getByRole('button').count()) === 2 && doc1.includes('[법인컨설팅 사전 점검 리포트]') && doc1.includes('제안정밀'), doc1.slice(0, 120))
  check('상품·제안(D-167): 추천 기준 보기', ((await page.getByTestId('recommend-basis').innerText()) ?? '').includes('추천 기준'))
  await page.getByRole('button', { name: '상품 더 고르기 (40종)' }).click()
  await page.getByRole('button', { name: /^정관정비 패키지 · 150만/ }).click()
  check('상품·제안: 더 고르면 합계가 는다 (1,050만원)', ((await page.getByTestId('proposal-sum').innerText()) ?? '').includes('1,050만원'))
  for (const [name, word] of [['필요 서류 · 요청 자료', '확인하면 좋겠습니다']]) {
    await page.getByTestId('proposal-docs').getByRole('button', { name }).click()
    check(`상품·제안: ${name}`, ((await page.getByTestId('proposal-doc').innerText()) ?? '').includes(word))
  }
  // 월납
  await page.getByLabel('월납 (만원)').fill('300')
  await page.getByLabel('직전년도 순이익 (만원)').fill('31000')
  const mr = (await page.getByTestId('monthly-result').innerText()) ?? ''
  check('월납: 84개월 2억 5,200만원 · 초록', mr.includes('2억 5,200만원') && mr.includes('초록'), mr.slice(0, 200))
  // D-167: 월납 시뮬레이션 — 후보 금액 표 · 지금 금액 줄이 눌린 채 · 다른 줄을 누르면 그 금액으로
  const simTbl = page.getByTestId('monthly-sim')
  check('월납 시뮬레이션(D-167): 후보 표 · 300만원 줄 선택 · 적정성', (await simTbl.getByRole('button', { name: /^300만원/, pressed: true }).count()) === 1 && ((await simTbl.innerText()) ?? '').includes('2억 5,200만원') && ((await simTbl.innerText()) ?? '').includes('초록'))
  // D-213: 적정 상한 = 순이익 3.1억 × 1억당 300만 = 930만원 — 예전에는 12로 한 번 더 나눠 '80만원 · 적정 상한' 이었다
  check('D-213 월납 시뮬레이션: 적정 상한 930만원(순이익 3.1억 × 1억당 300만) · 80만원 줄 없음', (await simTbl.getByRole('button', { name: /^930만원\s*적정 상한/ }).count()) === 1 && (await simTbl.getByRole('button', { name: /^80만원/ }).count()) === 0, ((await simTbl.innerText()) ?? '').slice(0, 300))
  await simTbl.getByRole('button', { name: /^500만원/ }).click()
  check('월납 시뮬레이션: 줄을 누르면 그 금액으로', (await page.getByLabel('월납 (만원)').inputValue()) === '500')
  await page.getByLabel('월납 (만원)').fill('300')
  await page.getByLabel('제안 상태').selectOption('견적 전달')
  await page.getByRole('button', { name: '제안 저장' }).click()
  await page.waitForTimeout(600)
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'cli_prop'))
  check('제안 저장: 상품 4 · 1,050만원 · 견적 전달 · 월납 · 예상 수임료', saved.sales.proposal?.packages.length === 4 && saved.sales.proposal.feeManwon === 1050 && saved.sales.proposal.status === '견적 전달' && saved.sales.proposal.monthly?.premium === 300 && saved.sales.expectedFee === 10_500_000, JSON.stringify(saved.sales.proposal))
  // 계약 준비 — 체크해도 고른 상품은 그대로
  const prep = page.getByTestId('contract-prep')
  await prep.getByLabel('제안 범위 확인').check()
  await page.waitForTimeout(400)
  check('계약 준비: 체크 저장 · 고른 상품 유지', ((await page.getByTestId('proposal-sum').innerText()) ?? '').includes('1,050만원'))
  const before = Number(((await page.locator('aside [data-nav-badge="clients"]').innerText()) ?? '0').trim())
  await prep.getByRole('button', { name: '계약 완료로' }).click()
  const closeSheet = page.getByTestId('contract-close')
  await closeSheet.waitFor()
  check('계약 완료 시트: 제안 상품 4줄 · 합계 1,050만원 · 월납 보험료 칸(보험 포함)', (await closeSheet.getByLabel(/수금 항목 \d+ 이름/).count()) === 4 && ((await closeSheet.innerText()) ?? '').includes('10,500,000') && (await closeSheet.getByLabel('월납 보험료').inputValue()) === '3,000,000')
  await page.getByTestId('contract-close-save').click()
  await page.waitForTimeout(800)
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'cli_prop'))
  check('계약 완료: 계약함 · 영업 단계 · 수금 항목 4개(상품표 가격)', saved.status === 'active' && saved.sales.stage === 'contracted' && saved.fees.length === 4 && saved.fees.some((f) => f.label === '정관정비 패키지' && f.amount === 1_500_000), JSON.stringify(saved.fees.map((f) => [f.label, f.amount])))
  check('계약 완료: 계약 정보도 — 방식 · 현금 금액 · 월납 보험 한 줄 · 받을 날', saved.contract.kind !== '' && saved.contract.cashAmount === 10_500_000 && saved.contract.policies.some((p) => p.monthlyPremium === 3_000_000) && saved.fees.every((f) => f.dueDate !== ''), JSON.stringify(saved.contract))
  check('계약 완료: 제안 준비 체크 유지', saved.sales.contractPrep?.includes('제안 범위 확인'))
  // D-213: 계약 고객이 되면 이미 계약한 상품만 골라진 채로 '추가 계약' 을 누를 수 없다(같은 돈이 두 번 잡히던 것)
  const addBtn = page.getByTestId('proposal-contract')
  check('D-213 추가 계약: 이미 계약한 4개만 골라져 있으면 단추 꺼짐 · 안내', (await addBtn.isDisabled()) && ((await page.getByTestId('contract-prep').innerText()) ?? '').includes('이미 계약한 상품만'), ((await page.getByTestId('contract-prep').innerText()) ?? '').slice(-200))
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: /^일정/ }).click()
  await page.waitForTimeout(600)
  check('계약 완료: 메뉴 숫자(계약 고객) +1', Number(((await page.locator('aside [data-nav-badge="clients"]').innerText()) ?? '0').trim()) === before + 1)
  // 상품표 — 가격 고치기 · 되돌리기
  await page.goto(BASE + '/sales/proposal?view=catalog', { waitUntil: 'networkidle' })
  const cat = page.getByTestId('catalog')
  check('상품표: 40종 · 8분류', (await cat.locator('li').count()) === 40 && (await page.getByRole('group', { name: '상품 분류' }).getByRole('button').count()) === 9)
  // D-167: 기본값 표시 · 수수료/보험 고르기
  check('상품표(D-167): 가격은 임의 기본값이라고 알림 · 상품마다 기본값 표시', (await page.getByTestId('catalog-default-note').count()) === 1 && (await cat.getByTestId('catalog-default-badge').count()) === 40)
  // D-168: 기본은 보험 — 금액은 '월납 200만원'. 수수료로 바꾼 것만 저장
  check('상품표(D-168): 기본은 보험 — 금액 앞에 월납', ((await cat.getByRole('button', { name: '법인보험/대표 퇴직금 플랜 검토 패키지 가격 고치기' }).innerText()) ?? '').startsWith('월납 200만원'))
  await cat.getByRole('radiogroup', { name: '정관정비 패키지 금액 종류' }).getByRole('radio', { name: '수수료' }).click()
  await page.waitForTimeout(400)
  check('상품표(D-168): 수수료로 바꾸면 금액 앞에 수수료 · 저장', ((await cat.getByRole('button', { name: '정관정비 패키지 가격 고치기' }).innerText()) ?? '').startsWith('수수료') && (await page.evaluate(() => localStorage.getItem('axmvp.module.sales-os.catalog') ?? '')).includes('"fee"'))
  await cat.getByRole('button', { name: '정관정비 패키지 가격 고치기' }).click()
  await cat.getByLabel('정관정비 패키지 가격(만원)').fill('180')
  await cat.getByRole('button', { name: '저장' }).click()
  await page.waitForTimeout(400)
  check('상품표: 가격 고침 → 표에 반영 · 저장', ((await cat.innerText()) ?? '').includes('180만원') && ((await cat.innerText()) ?? '').includes('·고침') && (await page.evaluate(() => JSON.stringify(localStorage.getItem('axmvp.module.sales-os.catalog') ?? ''))).includes('180'))
  await page.goto(BASE + '/sales/proposal?client=cli_prop', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '상품 더 고르기 (40종)' }).click()
  check('상품표: 고친 가격이 제안에도', await page.getByRole('button', { name: /^정관정비 패키지 · 180만/ }).count() === 1)
  await page.goto(BASE + '/sales/proposal?view=catalog', { waitUntil: 'networkidle' })
  await page.getByTestId('catalog').getByRole('button', { name: '원본 가격으로 되돌리기' }).click()
  await page.waitForTimeout(300)
  check('상품표: 원본 가격으로 되돌리기', ((await page.getByTestId('catalog').innerText()) ?? '').includes('150만원') && !((await page.getByTestId('catalog').innerText()) ?? '').includes('·고침'))
  check('JS 오류 없음 (상품·제안)', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---- 상품·제안 390 ---- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR' })
  const page = await ctx.newPage()
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  for (const path of ['/sales/proposal', '/sales/proposal?view=catalog']) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    check(`상품·제안 390: 옆으로 넘치지 않는다 (${path})`, overflow <= 1, String(overflow))
  }
  await ctx.close()
}

/* ---- D-114 4단계: 전략 라이브러리 · 영업 신호 · 성과 지표 · 방문 리포트 ---- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    const k = 'axmvp.v1.operations_clients'
    const list = JSON.parse(localStorage.getItem(k) ?? '[]')
    const now = Date.now()
    const iso = (d) => new Date(now - d * 86400000).toISOString()
    const s = (stage, more = {}) => ({ stage, source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [{ at: iso(80), from: null, to: stage }], movedAt: iso(80), ...more })
    list.push(
      { id: 'sig_overdue', workspaceId: null, companyName: '날짜지남상사', status: 'waiting', nextAction: '자료 받기', nextActionDueDate: new Date(now - 5 * 86400000).toISOString().slice(0, 10), createdAt: iso(80), updatedAt: iso(80), sales: s('m1done', { interests: ['연구소'] }) },
      { id: 'sig_quiet', workspaceId: null, companyName: '조용한정밀', industry: '금속 제조', status: 'waiting', createdAt: iso(80), updatedAt: iso(80), sales: s('hold') },
    )
    localStorage.setItem(k, JSON.stringify(list))
  })
  await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const sig = page.getByTestId('sales-signals')
  check('보드: 지금 챙길 영업 · 다시 연락할 곳 두 칸', ((await sig.innerText()) ?? '').includes('지금 챙길 영업') && (await sig.innerText()).includes('다시 연락할 곳'))
  // D-126: '지금 챙길 영업' 은 처음부터 펼쳐져 있다 — 접혀 있을 때만 연다
  const riskBtn = sig.getByRole('button', { name: /지금 챙길 영업/ })
  if ((await riskBtn.getAttribute('aria-expanded')) !== 'true') await riskBtn.click()
  check('보드: 지금 챙길 영업은 처음부터 펼쳐져 있다', (await riskBtn.getAttribute('aria-expanded')) === 'true')
  check('보드: 날짜 지난 곳이 이유와 함께', /날짜지남상사[\s\S]*다음 약속 5일 지남/.test((await sig.innerText()) ?? ''))
  await sig.getByRole('button', { name: /다시 연락할 곳/ }).click()
  check('보드: 보류가 길어진 곳 · 연락 문구 복사', ((await sig.innerText()) ?? '').includes('조용한정밀') && (await sig.getByRole('button', { name: '연락 문구' }).count()) >= 1)

  await page.goto(BASE + '/sales/strategy', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  check('전략: 영업 관리 안의 네 번째 탭', ((await page.getByTestId('sales-tabs').innerText()) ?? '').includes('전략') && ((await page.locator('aside a[aria-current="page"]').innerText()) ?? '').includes('영업 관리'))
  // D-167: 영업 전략 17 · 크레탑 무기 34 · 절세 전략 25(76) → 같은 주제는 하나로
  const libN = Number(((await page.getByTestId('library-count').innerText()) ?? '').replace(/\D/g, ''))
  check('전략(D-167): 세 목록을 주제 하나로 합쳤다(76보다 적다 · 종류 고르기 없음)', libN > 30 && libN < 76 && (await page.getByTestId('library-source').count()) === 0, String(libN))
  await page.getByLabel('전략 찾기').fill('가지급금')
  const n = Number(((await page.getByTestId('library-count').innerText()) ?? '').replace(/\D/g, ''))
  check('전략: 찾기로 좁힌다', n > 0 && n < libN, String(n))
  const firstEntry = page.getByTestId('library-list').locator('li').first()
  check('전략(D-167): 가지급금은 영업 · 절세 · 크레탑이 한 줄로', ((await firstEntry.getAttribute('data-sources')) ?? '').split(',').length >= 2, await firstEntry.getAttribute('data-sources'))
  await firstEntry.getByRole('button').first().click()
  const opened = (await firstEntry.innerText()) ?? ''
  check('전략(D-167): 펼치면 포인트만(물어볼 것 · 받을 자료) · 멘트 없음', opened.includes('물어볼 것') && opened.includes('받을 자료') && !opened.includes('이렇게 꺼낸다') && !opened.includes('마무리 말') && !opened.includes('연락 멘트'), opened.slice(0, 200))
  const topics = (await page.getByTestId('topic-list').innerText()) ?? ''
  check('전략: 주제별 연락할 고객 — 연구소 관심 · 제조 업종', /연구소\/인증[\s\S]*날짜지남상사/.test(topics) && topics.includes('조용한정밀'), topics.slice(0, 300))

  await page.goto(BASE + '/kpi', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const kpiText = (await page.locator('main').innerText()) ?? ''
  check('성과 지표: 영업 묶음 — 진행 중인 영업 · 전환 · 걸린 날', kpiText.includes('진행 중인 영업') && kpiText.includes('잠재고객 → 계약 전환') && kpiText.includes('계약까지 걸린 날'))

  await page.goto(BASE + '/sales/proposal?client=sig_overdue', { waitUntil: 'networkidle' })
  await page.getByTestId('proposal-docs').getByRole('button', { name: '방문 리포트' }).click()
  check('방문 리포트: 사전 점검 리포트 · 담당자 = 로그인한 사람', /\[법인컨설팅 사전 점검 리포트\][\s\S]*담당: 김상호 대표/.test((await page.getByTestId('proposal-doc').innerText()) ?? ''))
  check('JS 오류 없음 (4단계)', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---- D-118: 구분색(테마를 따라감) · 오늘의 영업 · 영업 도구 모음 목차에서 내림 ---- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    const k = 'axmvp.v1.operations_clients'
    const list = JSON.parse(localStorage.getItem(k) ?? '[]')
    const now = Date.now()
    const iso = (d) => new Date(now - d * 86400000).toISOString()
    const s = (stage) => ({ stage, source: '', referrer: '', interests: [], concern: '', expectedFee: 4000000, history: [{ at: iso(3), from: null, to: stage }], movedAt: iso(3) })
    list.push(
      { id: 'c_lead', workspaceId: null, companyName: '색시험리드', status: 'waiting', nextAction: '전화', nextActionDueDate: new Date(now - 2 * 86400000).toISOString().slice(0, 10), createdAt: iso(3), updatedAt: iso(3), sales: s('lead') },
      { id: 'c_m2', workspaceId: null, companyName: '색시험이차', status: 'waiting', createdAt: iso(3), updatedAt: iso(3), sales: s('m2') },
    )
    localStorage.setItem(k, JSON.stringify(list))
  })
  await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const bars = async () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-testid="sales-board"] [data-sales-col]')].map((c) => [c.getAttribute('data-sales-col'), getComputedStyle(c.querySelector('[data-stage-bar]')).borderTopColor])))
  const b1 = await bars()
  const vals = Object.values(b1)
  check('색: 칸 머리 박스 6개 테두리가 모두 칠해져 있다(D-483 네 변)', vals.length === 6 && vals.every((v) => v && v !== 'rgba(0, 0, 0, 0)' && v !== 'rgb(226, 232, 240)'), JSON.stringify(b1))
  check('색: 단계마다 조금씩 다르다(잠재 ≠ 2차 ≠ 클로징)', new Set([b1.lead, b1.m2, b1.closing]).size === 3, JSON.stringify(b1))
  const t1 = await page.getByTestId('sales-tabs').locator('a:not([aria-current]) svg').first().evaluate((el) => getComputedStyle(el).color)
  check('색: 안 고른 탭 아이콘은 회색이 아니다', t1 !== 'rgb(71, 85, 105)', t1)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'burgundy'))
  await page.waitForTimeout(250)
  const b2 = await bars()
  check('색: 테마를 바꾸면 띠 색도 바뀐다', b2.lead !== b1.lead && b2.m2 !== b1.m2, `${b1.lead} → ${b2.lead}`)
  check('색: 계약 완료 띠는 테마와 상관없이 성공색', b2.contracted === b1.contracted)
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'))
  await page.goto(BASE + '/sales/meeting?client=c_m2', { waitUntil: 'networkidle' })
  check('색: 미팅 준비의 단계 배지(점 + 옅은 바탕)', (await page.locator('[data-stage-badge="m2"]').count()) === 1)

  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const ts = (await page.getByTestId('today-sales').innerText()) ?? ''
  // 3곳 = 색시험 2곳 + 영업 칸 없는 계약 전 시드(미래바이오랩) — 보드와 같은 기준
  check('오늘: 영업 묶음 — 진행 중 · 예상 수임료 · 챙길 곳(날짜 지남)', /진행 중\s*3곳/.test(ts) && ts.includes('800만') && /색시험리드[\s\S]*다음 약속 2일 지남/.test(ts), ts.slice(0, 300))
  await page.getByTestId('today-sales').getByRole('link', { name: '모두 보기' }).click()
  await page.waitForURL(/\/sales\/board/)
  check('오늘: 모두 보기 → 영업 보드', page.url().includes('/sales/board'))
  await page.getByTestId('sales-board').waitFor()
  // D-627 머리 한 줄의 '진행 중 n곳' 은 빠졌다 — 같은 숫자는 요약 칩 '진행 중'
  const boardSub = ((await page.getByTestId('sales-kpi-flow').innerText().catch(() => '')) ?? '').match(/(\d+)곳/)?.[1]
  check('오늘 · 보드: 진행 중 숫자가 같다', boardSub !== undefined && new RegExp(`진행 중\\s*${boardSub}곳`).test(ts), `board ${boardSub} / today ${ts.match(/진행 중\s*\d+곳/)?.[0]}`)

  const nav = (await page.getByRole('navigation', { name: '주 메뉴' }).innerText()) ?? ''
  check('목차: 도입 검토중 줄이 없다', !nav.includes('도입 검토중'))
  await page.goto(BASE + '/tools/sales-kit/briefing', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  check('옛 주소: 영업 도구 모음은 그대로 열리고 옮겨 갔다는 안내', ((await page.getByTestId('sales-kit-moving').innerText()) ?? '').includes('영업 › 영업 관리로 옮겼습니다'))
  check('옛 주소: 사이드바는 영업 관리에 불', ((await page.locator('aside a[aria-current="page"]').innerText()) ?? '').includes('영업 관리'))
  await page.goto(BASE + '/tools', { waitUntil: 'networkidle' })
  check('작업실 전체: 옮겨 간 것 한 줄', ((await page.getByTestId('tools-moved').innerText()) ?? '').includes('영업 도구 모음'))
  check('JS 오류 없음 (D-118)', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---------------- D-169: 출시 예정 · 마케팅 · 브랜딩 · AI 비서 자리 ---------------- */
for (const [w, h, tag] of [[1440, 900, 'PC'], [390, 844, '390']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.goto(BASE + '/upcoming', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  // D-627 글자 수 한도 — 처음엔 5줄(이름 · 기간 한 줄씩) + [10개 더 보기] · 설명은 마우스를 올리면(title) · 누르면 그 상품 화면에 설명 그대로
  const first5 = await page.getByTestId('upcoming-card').count()
  await page.getByTestId('upcoming-more').click()
  await page.waitForTimeout(200)
  const titles = await page.getByTestId('upcoming-card').locator('span.font-bold').allInnerTexts()
  const descTitles = await page.getByTestId('upcoming-card').evaluateAll((els) => els.filter((e) => (e.getAttribute('title') ?? '').length > 10).length)
  check(`출시 예정(${tag}): 처음 5줄 · [더 보기] → 15가지 · 가나다 순 · 카드마다 기간 · 설명(마우스)`, first5 === 5 && titles.length === 15 && titles.join() === [...titles].sort((a, b) => a.localeCompare(b, 'ko')).join() && (await page.getByTestId('upcoming-period').count()) === 15 && descTitles === 15, { first5, n: titles.length, descTitles })
  await page.getByTestId('upcoming-card').filter({ hasText: '직무발명보상제도' }).click()
  await page.waitForTimeout(300)
  check(`출시 예정(${tag}): 누르면 그 상품의 기간 · 상품표 설명`, page.url().endsWith('/upcoming/job-invention') && /임직원 발명에 대한 보상 규정/.test(await page.getByTestId('upcoming-desc').innerText()))
  await page.goto(BASE + '/marketing/more', { waitUntil: 'networkidle' })
  check(`마케팅 · 브랜딩(${tag}): 맨 위 '유튜브 벤치마킹' 바로 쓰기(D-193)`, (await page.getByTestId('marketing-youtube').count()) === 1 && ((await page.getByTestId('marketing-youtube').getAttribute('href')) ?? '').endsWith('/marketing/youtube'))
  // D-206: 홍보 글 · 홈페이지도 마케팅 · 브랜딩에서 바로
  check(`마케팅 · 브랜딩(${tag}): 바로 쓰기에 홍보 글 만들기 · 홈페이지 만들기(D-206)`, ((await page.getByTestId('marketing-content').getAttribute('href')) ?? '').endsWith('/tools/content') && ((await page.getByTestId('marketing-homepage').getAttribute('href')) ?? '').endsWith('/tools/homepage'))
  check(`마케팅 · 브랜딩(${tag}): 도입 예정 안내`, (await page.getByTestId('marketing-planned').locator('li').count()) === 5 && (await page.getByTestId('marketing-planned').innerText()).includes('릴스 · 쇼츠 (세로 영상)') && (await page.getByTestId('marketing-planned').innerText()).includes('유튜브 (가로 영상)'))
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  // D-239: 예전 'AI 비서 · 준비 중' 자리 → 실제 AI 도우미 띠(누르기 전에는 아무것도 보내지 않음)
  // U3(D-543) 띠 → 머리 [AI 도우미] 단추 하나(질문은 판 안)
  await page.getByTestId('ai-assist-open').first().waitFor({ timeout: 8000 }).catch(() => {})
  check(`고객 관리(${tag}): AI 도우미 머리 단추 — 예전 준비 중 단추 없음`, (await page.getByTestId('ai-assist-open').count()) === 1 && (await page.getByTestId('ai-assist-bar').count()) === 0 && (await page.getByTestId('ai-client-assistant').count()) === 0)
  check(`D-169(${tag}): 가로 넘침 0 · JS 오류 없음`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0 && errors.length === 0, errors.join(' | '))
  if (tag === 'PC') {
    await page.keyboard.press('Escape')
    const nav = page.locator('aside nav')
    // D-193: 유튜브 벤치마킹이 들어와 '준비 중' 을 뗐다
    check('메뉴: 영업 묶음에 마케팅 · 브랜딩(준비 중 아님 — D-193)', !/준비 중/.test(await nav.getByRole('link', { name: /마케팅 · 브랜딩/ }).innerText()))
    // D-233 대표 "마케팅 브랜딩 안에 3개 목차 나누지 말고 그냥 마케팅 · 브랜딩으로 통일" — 사이드바에는 한 줄만 · 세 화면 모두 그 줄에 불 · 머리줄 이름 하나
    check('메뉴(D-233): 마케팅 · 브랜딩 아래 펼친 줄 없음 — 콘텐츠 레이더 · 홍보 글 만들기 · 홈페이지 만들기 줄 0', (await nav.locator('[data-nav-children="marketing"]').count()) === 0 && (await nav.getByRole('link', { name: /콘텐츠 레이더|홍보 글 만들기/ }).count()) === 0)
    // 레이더 칸은 그 자리에서 바뀌는 단추(yt-view-* · aria-selected) · 홍보 글 · 홈페이지는 주소 링크(mk-tab-* · aria-current)
    const tabOn = async (tab) => (tab.startsWith('yt-') ? (await page.getByTestId(tab).getAttribute('aria-selected')) === 'true' : (await page.getByTestId(tab).getAttribute('aria-current')) === 'page')
    for (const [path, tab] of [['/marketing?view=plan', 'yt-view-plan'], ['/tools/content', 'mk-tab-content'], ['/tools/homepage', 'mk-tab-homepage']]) {
      await page.goto(BASE + path, { waitUntil: 'networkidle' })
      await page.waitForTimeout(300)
      const lit = await nav.locator('a[aria-current="page"]').allInnerTexts()
      const h1 = await page.locator('main h1').allInnerTexts()
      check(`메뉴(D-233): ${path} — 사이드바 불은 마케팅 · 브랜딩 한 줄 · 제목 '마케팅 · 브랜딩' · 목차 탭이 지금 화면`, lit.length === 1 && lit[0].includes('마케팅 · 브랜딩') && h1.some((t) => t.includes('마케팅 · 브랜딩')) && (await tabOn(tab)), `${lit.join('|')} / ${h1.join('|')}`)
    }
    check('메뉴(D-233): 홍보 글 · 홈페이지 화면에서 잘 안 쓰는 기능 묶음이 저절로 펼쳐지지 않음', (await nav.locator('a[href="/tools/content"]').count()) === 0)
    const up = nav.getByRole('button', { name: /출시 예정/ }).first()
    if ((await up.getAttribute('aria-expanded')) !== 'true') await up.click()
    await page.waitForTimeout(200)
    check('메뉴: 전문 모듈 › 출시 예정 펼치면 15줄', (await nav.locator('a[href^="/upcoming/"]').count()) === 15)
  }
  await ctx.close()
}

/* ---------------- D-181: 컨설턴트 고객 따로 보기(대표만) ---------------- */
for (const [w, h, tag] of [[1440, 900, 'PC'], [390, 844, '390']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(() => localStorage.removeItem('axmvp.clients.type'))
  const stored = (id) => page.evaluate((cid) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((c) => c.id === cid) ?? null, id)
  const tabCount = async (t) => Number((await page.getByTestId(`client-type-${t}`).innerText()).replace(/\D/g, ''))
  const cardNames = () => page.locator('ul li').allInnerTexts().then((a) => a.join('\n'))
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const sme0 = await tabCount('sme')
  check(`컨설턴트(${tag}): 고객 관리 위에 '중소기업 고객 · 컨설턴트 고객' — 처음엔 지금까지 고객이 전부 중소기업 쪽`, (await page.getByTestId('client-type-tabs').count()) === 1 && sme0 === 5 && (await tabCount('consultant')) === 0 && (await page.getByTestId('client-type-sme').getAttribute('aria-selected')) === 'true', `${sme0}`)
  await page.getByTestId('client-type-consultant').click()
  await page.waitForTimeout(300)
  check(`컨설턴트(${tag}): 아직 없으면 빈 화면 · 등록 단추 · 옮기는 길 안내`, (await page.getByTestId('clients-empty-consultant').count()) === 1 && /컨설턴트 고객으로 옮기기/.test(await page.getByTestId('clients-empty-consultant').innerText()))
  check(`컨설턴트(${tag}): 가로 넘침 0`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0)
  if (tag === 'PC') {
    // 새 컨설턴트 고객 — 보고 있던 쪽(컨설턴트)이 기본
    await page.getByTestId('clients-empty-consultant-add').click()
    await page.waitForTimeout(200)
    check('컨설턴트: 등록 창 — 고객 종류가 컨설턴트로 골라져 있고 칸 이름이 이름(회사명)', (await page.getByTestId('new-client-type-consultant').getAttribute('aria-pressed')) === 'true' && (await page.getByLabel('이름(회사명)').count()) === 1)
    await page.getByLabel('이름(회사명)').fill('김컨설 파트너스')
    await page.getByRole('button', { name: '등록하고 열기' }).click()
    await page.waitForURL(/\/ops\/clients\/[^/?]+/)
    await page.waitForTimeout(500)
    const newId = page.url().split('/ops/clients/')[1].split('?')[0]
    check('컨설턴트: 등록하면 그 고객 화면 · 이름 옆 "컨설턴트 고객" 표시 · 기록에 clientType', (await page.getByTestId('client-type-badge').count()) === 1 && (await stored(newId))?.clientType === 'consultant')
    await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    check('컨설턴트: 고객 관리로 돌아오면 컨설턴트 쪽 · 1명 · 목록에 보임', (await page.getByTestId('client-type-consultant').getAttribute('aria-selected')) === 'true' && (await tabCount('consultant')) === 1 && (await cardNames()).includes('김컨설 파트너스'))
    await page.getByTestId('client-type-sme').click()
    await page.waitForTimeout(300)
    check('컨설턴트: 중소기업 쪽에는 섞이지 않음 · 숫자 그대로 5', !(await cardNames()).includes('김컨설 파트너스') && (await tabCount('sme')) === 5)
    // 이미 있는 고객 옮기기 → 되돌리기
    await page.goto(BASE + '/ops/clients/cli_wooil', { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    check('컨설턴트: 중소기업 고객은 표시 없음', (await page.getByTestId('client-type-badge').count()) === 0)
    await page.getByRole('button', { name: '더보기' }).first().click()
    await page.getByTestId('more-tab-admin').click()
    await page.getByTestId('more-client-type').click()
    await page.waitForTimeout(600)
    check('컨설턴트: 더보기 › 컨설턴트 고객으로 옮기기 → 표시 · 저장 · 활동 기록', (await page.getByTestId('client-type-badge').count()) === 1 && (await stored('cli_wooil'))?.clientType === 'consultant' && /고객 종류 → 컨설턴트 고객/.test(JSON.stringify((await stored('cli_wooil'))?.activity ?? [])))
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    check('컨설턴트: 새로 열어도 그대로', (await page.getByTestId('client-type-badge').count()) === 1)
    await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    check('컨설턴트: 옮긴 업체는 컨설턴트 쪽(2) · 중소기업 쪽은 4', (await page.getByTestId('client-type-consultant').getAttribute('aria-selected')) === 'true' && (await tabCount('consultant')) === 2 && (await tabCount('sme')) === 4 && (await cardNames()).includes('우일산업'))
    await page.goto(BASE + '/ops/clients/cli_wooil', { waitUntil: 'networkidle' })
    await page.waitForTimeout(300)
    await page.getByRole('button', { name: '더보기' }).first().click()
    await page.getByTestId('more-tab-admin').click()
    check('컨설턴트: 컨설턴트 고객이면 더보기 단추가 "중소기업 고객으로 되돌리기"', /중소기업 고객으로 되돌리기/.test(await page.getByTestId('more-client-type').innerText()))
    await page.getByTestId('more-tab-admin').click()
    await page.getByTestId('more-client-type').click()
    await page.waitForTimeout(600)
    const back = await stored('cli_wooil')
    check('컨설턴트: 되돌리면 표시가 지워진다(예전 기록과 같은 모양)', (await page.getByTestId('client-type-badge').count()) === 0 && back !== null && !('clientType' in back))
  }
  check(`컨설턴트(${tag}): JS 오류 없음`, errors.length === 0, errors.join(' | '))
  await ctx.close()
}

/* ---------------- D-182: 새 업체 만드는 곳마다 '어디로 분류할까요?' (대표만) ---------------- */
for (const [w, h, tag] of [[1440, 900, 'PC'], [390, 844, '390']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    localStorage.removeItem('axmvp.clients.type')
    const k = 'axmvp.v1.customer_events'
    const all = JSON.parse(localStorage.getItem(k) ?? '[]')
    const at = new Date().toISOString()
    // 컨설턴트가 홈페이지 상담신청 — 직업 칸에 컨설턴트, 연락처 칸에 메일과 전화를 같이 적었다(대표가 보낸 화면 그대로)
    all.unshift({
      id: 'ev_c1', eventType: 'consultation_requested', sourceType: 'homepage_consult', sourceId: 'c1', dedupeKey: 'homepage_consult:c1:consultation_requested',
      priority: 'high', status: 'new', payload: { company_name: '알에이비즈파트너스', representative_name: '김지만', phone: 'rabiz020701@gmail.com / 01054991067', job: '경영 컨설턴트', message: '협업 상담 원합니다' },
      occurredAt: at, receivedAt: at,
    })
    // 아무 표시 없는 보통 상담신청 — 중소기업이 기본
    all.unshift({
      id: 'ev_c2', eventType: 'consultation_requested', sourceType: 'homepage_consult', sourceId: 'c2', dedupeKey: 'homepage_consult:c2:consultation_requested',
      priority: 'medium', status: 'new', payload: { company_name: '평범제조', representative_name: '박대표', phone: '01011112222', message: '정책자금 상담' },
      occurredAt: at, receivedAt: at,
    })
    localStorage.setItem(k, JSON.stringify(all))
  })
  const byName = (name) => page.evaluate((n) => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').find((c) => c.companyName === n) ?? null, name)
  await page.goto(BASE + '/ops/inbox', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)

  // 보통 신청 — 고르는 칸은 보이고 중소기업이 골라져 있다(만들지는 않음)
  await page.locator('article', { hasText: '평범제조' }).first().getByRole('button', { name: /새 업체로 만들기/ }).click()
  let dlg = page.getByRole('dialog')
  await dlg.waitFor()
  check(`분류(${tag}): 상담신청 › 새 업체 만들기 — '어디로 분류할까요?' 가 보이고 보통 신청은 중소기업`, (await dlg.getByTestId('link-client-type').count()) === 1 && (await dlg.getByTestId('link-client-type-sme').getAttribute('aria-pressed')) === 'true' && (await dlg.getByTestId('link-client-type-hint').count()) === 0)
  check(`분류(${tag}): 전화만 적힌 칸은 010-1111-2222 로`, (await dlg.getByLabel('휴대폰번호', { exact: true }).inputValue()) === '010-1111-2222')
  await dlg.getByRole('button', { name: '취소' }).click()
  await page.waitForTimeout(300)

  // 컨설턴트 신청 — 컨설턴트로 골라 두고 이유를 보여 준다 · 메일/전화를 나눠 채운다
  await page.locator('article', { hasText: '알에이비즈파트너스' }).first().getByRole('button', { name: /새 업체로 만들기/ }).click()
  dlg = page.getByRole('dialog')
  await dlg.waitFor()
  await page.waitForTimeout(300)
  check(`분류(${tag}): 신청서 직업 칸 '경영 컨설턴트' → 컨설턴트로 골라 두고 이유 한 줄`, (await dlg.getByTestId('link-client-type-consultant').getAttribute('aria-pressed')) === 'true' && /경영 컨설턴트/.test(await dlg.getByTestId('link-client-type-hint').innerText()))
  check(`분류(${tag}): '메일 / 전화' 한 칸 → 휴대폰 010-5499-1067 · 이메일 따로`, (await dlg.getByLabel('휴대폰번호', { exact: true }).inputValue()) === '010-5499-1067' && (await dlg.getByLabel('이메일', { exact: true }).inputValue()) === 'rabiz020701@gmail.com')
  check(`분류(${tag}): 컨설턴트면 칸 이름 '이름(회사명)' · 어디로 들어가는지 안내`, (await dlg.getByLabel('이름(회사명) *').count()) === 1 && /'컨설턴트 고객' 쪽/.test(await dlg.innerText()))
  check(`분류(${tag}): 창 안 가로 넘침 0`, (await dlg.evaluate((el) => el.scrollWidth - el.clientWidth)) <= 1 && (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0)
  if (tag === 'PC') {
    await dlg.getByTestId('link-client-type-sme').click()
    check('분류: 중소기업으로 바꾸면 이유 줄은 사라지고 칸 이름도 회사명', (await dlg.getByTestId('link-client-type-hint').count()) === 0 && (await dlg.getByLabel('회사명 *').count()) === 1)
    await dlg.getByTestId('link-client-type-consultant').click()
  }
  await dlg.getByRole('button', { name: '만들고 연결' }).click()
  await page.waitForTimeout(900)
  const made = await byName('알에이비즈파트너스')
  check(`분류(${tag}): 만들면 컨설턴트 고객 · 잠재고객 · 연락처 나뉘어 저장 · 활동 기록에 종류`, made?.clientType === 'consultant' && made?.status === 'waiting' && made?.sales?.stage === 'lead' && made?.contactPhone === '010-5499-1067' && made?.contactEmail === 'rabiz020701@gmail.com' && /컨설턴트 고객/.test(JSON.stringify(made?.activity ?? [])), JSON.stringify({ t: made?.clientType, p: made?.contactPhone, e: made?.contactEmail }))
  const toast = page.getByTestId('toast-stack')
  check(`분류(${tag}): 알림이 어디로 갔는지 말한다 · '컨설턴트 고객 보기'`, /컨설턴트 고객으로 등록/.test(await toast.innerText()) && (await toast.getByTestId('toast-action').innerText()).includes('컨설턴트 고객 보기'))
  check(`분류(${tag}): 상담신청 카드에도 '컨설턴트 고객'`, (await page.locator('article', { hasText: '알에이비즈파트너스' }).first().getByTestId('event-client-type').innerText()) === '컨설턴트 고객')
  await toast.getByTestId('toast-action').click()
  await page.waitForURL(/\/ops\/clients\?type=consultant/)
  await page.waitForTimeout(500)
  check(`분류(${tag}): 누르면 고객 관리 › 컨설턴트 고객 쪽 · 방금 만든 업체가 보인다`, (await page.getByTestId('client-type-consultant').getAttribute('aria-selected')) === 'true' && (await page.locator('main').innerText()).includes('알에이비즈파트너스'))

  if (tag === 'PC') {
    // 영업 보드 › 새 잠재고객 — 같은 고르기, 고른 쪽으로
    await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    await page.getByRole('button', { name: /새 잠재고객/ }).click()
    const pd = page.getByRole('dialog', { name: '새 잠재고객' })
    check('분류: 영업 보드 새 잠재고객 — 고르는 칸 · 기본 중소기업', (await pd.getByTestId('prospect-client-type-sme').getAttribute('aria-pressed')) === 'true')
    await pd.getByTestId('prospect-client-type-consultant').click()
    await pd.getByLabel('이름(회사명) *').fill('보드컨설팅')
    await pd.getByRole('button', { name: '잠재고객 등록' }).click()
    await page.waitForTimeout(700)
    const bc = await byName('보드컨설팅')
    check('분류: 보드에서 만든 것도 컨설턴트 고객 · 잠재 고객 칸', bc?.clientType === 'consultant' && bc?.sales?.stage === 'lead')
    check('분류: 보드 카드에 "컨설턴트" 표시(중소기업 카드는 없음)', (await page.locator('[data-testid="sales-card"]', { hasText: '보드컨설팅' }).getByTestId('sales-card-consultant').count()) >= 1 && (await page.locator('[data-testid="sales-card"]', { hasText: '한솔테크' }).getByTestId('sales-card-consultant').count()) === 0)
    // 크레탑 등록 화면 — 새로 만들 때만 고르는 칸(붙이기에는 없음)은 qa:journey 의 크레탑 흐름이 그대로 지나가는지로 본다
  }
  check(`분류(${tag}): JS 오류 없음`, errors.length === 0, errors.join(' | '))
  await ctx.close()
}

await browser.close()
console.log(`\nsales: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
