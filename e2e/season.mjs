/**
 * qa:season — D-1092 미리 준비할 사업(연습 모드 · 외부 발송 0).
 *
 *   G1 오늘 — 마감이 2주 안인 사업을 아직 말씀드리지 않은 계약 고객 칩 → 지원사업 화면의 목록 창
 *   G2 지원사업 화면 — '미리 준비할 사업 · n곳' 한 줄 → 목록(5줄 + 더 보기) → 사업 → 맞는 업체 · 준비할 것 · 안 되는 경우
 *   G3 업체 화면 — 작년에 떨어진 사업이 맨 앞 · 까닭 펼치기 · [안내 문구 복사] = 글 · 보낸 기록 · 3일 뒤 할 일 · [신청 준비] → 낼 서류
 *   G4 진짜 공고가 올라오면 '공고가 나왔어요 — 이을까요?' → [이 공고 맞아요] → 그 건에 마감 · 주소(두 건이 되지 않음)
 *   G5 1년 일정표에 그 달 · 말로 '곧 열리는 지원사업 뭐 있어' · '○○ 미리 준비할 지원사업'
 *   G6 카페 · 정보가 없는 업체에는 엉뚱한 사업 0 · 정부 계획이 나오기 전 날짜에는 칸 0
 *   G7 390 넘침 0 · 단추 40px · 화면 오류 0
 *   G8 만나서 — 말하기 대본 '곧 열리는 정부 사업' · 1차 미팅 준비의 이야기할 지원사업(D-1095)
 *   G9 가망고객 찾기 화면(로그인 없음) — 조건을 고르면 '미리 준비할 사업 n개' · 390(D-1095)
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
const C = (id, name, over = {}) => ({
  id, companyName: name, contactName: '', contactPhone: '010-1111-2222', representativeName: '김대표', status: 'active', nextAction: '', nextActionDueDate: '', services: {}, documents: {}, fees: [], activity: [], fundingApplications: [], memo: '', archivedAt: null,
  createdAt: at('2026-06-01'), updatedAt: at('2026-12-01'), ...over,
})
const CLIENTS = [
  C('mk', '다움에너지', { representativeName: '이다움', industry: '태양광 설비 제조', businessAddress: '전라남도 나주시 빛가람로 1', establishedAt: '2022-05-10', employeeCount: '6', fundingApplications: [{ id: 'f1', programName: '2026년 창업도약패키지 창업기업 모집', institution: '창업진흥원', status: 'rejected', createdAt: at('2026-02-01'), applyDueDate: '2026-02-20' }] }),
  C('cf', '봄날카페', { representativeName: '박봄', industry: '음식점 · 카페', businessAddress: '부산광역시 수영구 1', establishedAt: '2024-09-10', employeeCount: '2' }),
  C('no', '빈칸상사', {}),
]
const seed = `
  if (!localStorage.getItem('axmvp.v1.operations_clients')) {
  localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
  localStorage.setItem('axmvp.v1.operations_clients', ${JSON.stringify(JSON.stringify(CLIENTS))});
  localStorage.setItem('axmvp.v1.ops_journal_entries', '[]');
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
  await page.waitForTimeout(500)
}
const shot = async (page, n, full = true) => {
  if (!SHOTS) return
  await page.waitForTimeout(500)
  await page.screenshot({ path: path.join(SHOTS, `${n}.png`), fullPage: full })
}
const text = async (loc) => ((await loc.count()) ? (await loc.first().innerText()).replace(/\s+/g, ' ').trim() : '')
const store = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), key)
const clientOf = async (page, id) => (await store(page, 'axmvp.v1.operations_clients')).find((c) => c.id === id)
const clip = (page) => page.evaluate(() => navigator.clipboard.readText())
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const small = (page, sel) => page.locator(sel).evaluateAll((els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 40).map((e) => `${e.innerText.trim()}:${Math.round(e.getBoundingClientRect().height)}`))
const say = async (page, t) => {
  const box = page.getByTestId('home-ask').locator('textarea').first()
  await box.click()
  await box.fill(t)
  await box.press('Enter')
  await page.waitForTimeout(1200)
}
/** 업체 화면 › 맞춤 추천 › 맞는 지원사업 펼치기 */
const grants = async (page, id) => {
  await go(page, `/ops/clients/${id}?tab=smart`)
  const body = page.getByTestId('detail-grants')
  const more = page.getByTestId('fold-smart-more').locator('button[aria-expanded=false]').first()
  if (!(await body.isVisible().catch(() => false)) && !(await page.getByRole('button', { name: /맞는 지원사업/ }).count())) await more.click()
  await page.waitForTimeout(300)
  if (!(await body.isVisible().catch(() => false))) await page.getByRole('button', { name: /맞는 지원사업/ }).first().click()
  await body.waitFor({ timeout: 8000 }).catch(() => undefined)
  await page.waitForTimeout(300)
}
const notice = (over = {}) => ({
  id: 'n_real', clientId: '', createdAt: at('2027-01-18'), updatedAt: at('2027-01-18'), data: {
  title: '2027년 창업도약패키지 창업기업 모집 공고', agency: '중소벤처기업부', operator: '창업진흥원', category: 'startup', applyStart: '2027-01-18', applyEnd: '2027-02-09', applyEndTime: '16:00', deadlineKind: 'date', amountText: '', target: '', summary: '', url: 'https://www.bizinfo.go.kr/real', source: 'paste', published: false, postedAt: '2027-01-18',
  rules: { regions: [], cities: [], industries: [], excludeIndustries: [], minYears: null, withinYears: null, preStartupOnly: false, minEmployees: null, maxEmployees: null, minRevenueM: null, maxRevenueM: null, youthCeo: false, womenCeo: false, certs: [], sizes: [] },
  ...over,
  },
})
const KEY = process.env.GRANT_KEY ?? 'axmvp.module.grants.notices'

{
  const { ctx, page } = await open({ width: 1440, height: 1000 })
  await go(page, '/')
  const chip = page.getByTestId('today-season')
  await chip.waitFor({ timeout: 8000 }).catch(() => undefined)
  check('G1 오늘 — 마감 가까운 사업 칩(계약 고객 한 곳)', (await chip.getAttribute('data-count').catch(() => '')) === '1' && /마감 가까운 사업/.test(await text(chip)), await text(chip))
  await shot(page, 'G1-today-1440', false)
  await chip.click()
  await page.waitForURL(/\/grants\?season=1/)
  const sheet = page.getByTestId('season-sheet')
  await sheet.waitFor({ timeout: 8000 })
  check('G1 누르면 지원사업 화면의 목록 창', (await sheet.getByTestId('season-row').count()) === 5)
  const rows = await sheet.getByTestId('season-row').allInnerTexts()
  check('G2 맞는 업체가 있는 사업 먼저 · 곳수', rows.every((t) => /곳/.test(t) && !/맞는 업체 없음/.test(t)), rows)
  await shot(page, 'G2-list-1440', false)
  await sheet.getByTestId('season-more').click()
  const all = await sheet.getByTestId('season-row').allInnerTexts()
  check('G2 더 보기 — 서른 개가 넘는 사업', all.length > 30, all.length)
  check('G2 달만 정해진 사업은 달만 말한다', all.some((t) => /4월 접수 예정/.test(t)) && all.some((t) => /1 ~ 2월 공고 예정/.test(t)))
  await sheet.getByTestId('season-row').filter({ hasText: '로봇활용 제조혁신' }).click()
  const ns = page.getByTestId('notice-sheet')
  await ns.waitFor()
  const body = await text(ns)
  check('G2 사업 창 — 대상 · 미리 준비할 것 · 안 되는 경우 · 어느 공고인지', /미리 준비할 것/.test(body) && /안 되는 경우/.test(body) && /제2026-662호/.test(body) && /다움에너지/.test(body), body)
  check('G2 남의 공고처럼 고치기 · 지우기 단추 · 기업마당 안내가 없다', !(await ns.getByTestId('notice-edit').count()) && !(await ns.getByTestId('notice-feed-note').count()))
  await shot(page, 'G2-notice-1440', false)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  check('G2 창을 닫으면 목록으로 돌아온다', await page.getByTestId('season-sheet').isVisible())
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  check('G2 한 줄 단추 — 맞는 업체 수', /미리 준비할 사업 · 2곳/.test(await text(page.getByTestId('season-open'))), await text(page.getByTestId('season-open')))

  await grants(page, 'mk')
  const card = page.getByTestId('season-client')
  const first = card.getByTestId('season-item').first()
  check('G3 업체 화면 — 세 줄 · 작년에 떨어진 사업이 맨 앞', (await card.getByTestId('season-item').count()) === 3 && /창업도약패키지/.test(await text(first)) && /작년에 도전했던 사업/.test(await text(first)), await text(card))
  await first.getByTestId('season-item-open').click()
  check('G3 펼치면 까닭 · 준비할 것 · 금액이 아직이면 빈 줄 0', !/지원 ·\s/.test(await text(first.getByTestId('season-item-body'))) && /업력/.test(await text(first.getByTestId('season-item-body'))) && /미리 준비할 것 · 사업계획서\(대표님이 직접\)/.test(await text(first.getByTestId('season-item-body'))), await text(first))
  await shot(page, 'G3-client-1440')
  await first.getByTestId('season-copy').click()
  await page.waitForTimeout(600)
  const t = await clip(page)
  check('G3 문구 — 곧 열리는 · 날짜는 공고가 나오면 · 받는 분 · 장담 · 금액 지어내기 0', /다움에너지 대표님/.test(t) && !/금액은/.test(t) && /곧 접수가 열리는 지원사업/.test(t) && /이번 달 공고 예정\(정확한 날짜는 공고가 나오면/.test(t) && !/선정|가능성|조건 맞음/.test(t), t)
  const todos = (await store(page, 'axmvp.v1.ops_journal_entries')).filter((j) => j.clientId === 'mk')
  check('G3 알린 뒤 3일 뒤 반응 확인 할 일 한 줄', todos.length === 1 && /창업도약패키지/.test(todos[0].content), todos.map((j) => j.content))
  await first.getByTestId('season-prepare').click()
  await page.waitForTimeout(700)
  const made = (await clientOf(page, 'mk')).fundingApplications.filter((a) => a.status === 'preparing')
  check('G3 [신청 준비] — 건 하나 · 낼 서류 · 마감은 비움 · 작년 건에 이음', made.length === 1 && made[0].noticeId === 'season:startup-jump' && made[0].docs.length > 0 && !made[0].applyDueDate && made[0].retryOf === 'f1', made)
  check('G3 그 줄은 준비 중으로', /준비 중 · 서류/.test(await text(card.getByTestId('season-applied'))), await text(card))

  // G5 일정표
  await page.getByRole('button', { name: /1년 (자금 )?일정/ }).first().click().catch(() => undefined)
  await page.waitForTimeout(600)
  const plan = page.getByRole('dialog')
  const planText = await text(plan)
  check('G5 1년 일정표가 열린다', /1년/.test(planText), planText.slice(0, 300))
  const jan = plan.getByRole('button', { name: /1월/ }).first()
  if (await jan.count()) await jan.click()
  await page.waitForTimeout(300)
  check('G5 이번 달에 곧 열리는 사업이 들어 있다', /소공인 스마트제조지원 접수 예정|수출성장패키지 1차 마감/.test(await text(plan)), (await text(plan)).slice(0, 900))
  await page.keyboard.press('Escape')

  // G4 진짜 공고
  await page.evaluate(([k, n]) => localStorage.setItem(k, JSON.stringify([n])), [KEY, notice()])
  await page.clock.setFixedTime(new Date('2027-01-19T09:00:00+09:00'))
  await go(page, '/ops/decide')
  const join = page.getByTestId('decision').filter({ hasText: '공고가 나왔어요' }).first()
  await join.waitFor({ timeout: 8000 }).catch(() => undefined)
  await join.getByTestId('decision-toggle').click()
  check('G4 확인할 것 — 준비하던 사업의 공고가 나왔어요', /준비하던 '창업도약패키지' 공고가 나왔어요/.test(await text(join)) && /2\/9까지/.test(await text(join)), await text(page.locator('main')))
  await shot(page, 'G4-decide-1440', false)
  await join.getByRole('button', { name: '이 공고 맞아요' }).click()
  await page.waitForTimeout(800)
  const now = (await clientOf(page, 'mk')).fundingApplications.filter((a) => a.status === 'preparing')
  check('G4 그 건에 마감 · 주소 · 공고 이름 — 두 건이 되지 않는다', now.length === 1 && now[0].noticeId === 'n_real' && now[0].applyDueDate === '2027-02-09' && /real$/.test(now[0].noticeUrl) && now[0].docs.length === made[0].docs.length, now)
  await page.reload({ waitUntil: 'networkidle' })
  check('G4 다시 묻지 않는다', (await page.locator('li', { hasText: '공고가 나왔어요' }).count()) === 0)

  // G5 말
  await go(page, '/')
  await say(page, '곧 열리는 지원사업 뭐 있어')
  const ask = page.getByTestId('home-ask')
  check('G5 말 — 곧 열리는 지원사업', /미리 준비할 사업 \d+개 — 말씀드릴 업체 2곳/.test(await text(ask)), await text(ask))
  await say(page, '다움에너지 미리 준비할 지원사업 뭐 있어')
  check('G5 말 — 업체 한 곳', /다움에너지 — 미리 준비할 사업 \d+개/.test(await text(ask)), await text(ask))

  // G6
  await grants(page, 'cf')
  const cafe = await text(page.getByTestId('season-client'))
  check('G6 카페에 연구 · 수출 · 공장 사업 0', cafe.length > 0 && !/연구|수출|공장|로봇|기술개발/.test(cafe), cafe)
  await grants(page, 'no')
  check('G6 정보가 없는 업체에는 칸이 없다', (await page.getByTestId('season-client').count()) === 0)
  await ctx.close()
}
{
  const { ctx, page } = await open({ width: 1440, height: 1000 }, false, '2026-11-10')
  await go(page, '/grants')
  check('G6 정부 계획이 나오기 전 날짜에는 아무것도 없다', (await page.getByTestId('season-open').count()) === 0)
  await ctx.close()
}
{
  const { ctx, page } = await open({ width: 390, height: 844 }, true)
  await go(page, '/')
  await page.getByTestId('today-season').waitFor({ timeout: 8000 }).catch(() => undefined)
  check('G7 390 오늘 — 칩 · 넘침 0', (await page.getByTestId('today-season').count()) === 1 && (await wide(page)) <= 0, await wide(page))
  await shot(page, 'G7-today-390', false)
  await go(page, '/grants?season=1')
  await page.getByTestId('season-sheet').waitFor({ timeout: 8000 })
  check('G7 390 목록 창 — 넘침 0 · 줄 40px', (await wide(page)) <= 0 && (await small(page, '[data-testid=season-sheet] button')).length === 0, await small(page, '[data-testid=season-sheet] button'))
  await shot(page, 'G7-list-390', false)
  await page.getByTestId('season-row').first().click()
  await page.getByTestId('notice-sheet').waitFor()
  check('G7 390 사업 창 — 넘침 0', (await wide(page)) <= 0)
  await shot(page, 'G7-notice-390', false)
  await grants(page, 'mk')
  await page.getByTestId('season-item-open').nth(1).click()
  await page.getByTestId('season-client').scrollIntoViewIfNeeded()
  check('G7 390 업체 화면 — 넘침 0 · 단추 40px', (await wide(page)) <= 0 && (await small(page, '[data-testid=season-client] button')).length === 0, await small(page, '[data-testid=season-client] button'))
  await shot(page, 'G7-client-390')
  await ctx.close()
}
{
  const { ctx, page } = await open({ width: 1440, height: 1000 })
  await go(page, '/ops/clients/mk?tab=smart&talk=1')
  const talk = page.getByRole('dialog').filter({ hasText: '미팅 순서' })
  await talk.waitFor({ timeout: 8000 }).catch(() => undefined)
  const t = await text(talk)
  check('G8 말하기 대본 — 곧 열리는 정부 사업(작년에 떨어진 사업 먼저 · 받는다는 말 0)', /곧 열리는 정부 사업/.test(t) && /'창업도약패키지'가 이번 달에 공고가 나올 예정이에요\. 지난해에 도전하셨던 사업이라/.test(t) && !/선정됩니다|받으실 수 있/.test(t), t.slice(0, 1500))
  await shot(page, 'G8-talk-1440', false)
  await go(page, '/sales/meeting?client=mk&round=1')
  const meet = page.getByTestId('meeting-grants')
  await meet.waitFor({ timeout: 8000 }).catch(() => undefined)
  check('G8 1차 미팅 준비 — 접수 중 공고가 없어도 이야기할 사업', /이야기할 지원사업/.test(await text(meet)), await text(meet))
  await meet.getByRole('button').first().click()
  await page.waitForTimeout(300)
  check('G8 펼치면 업체 화면과 같은 줄', /창업도약패키지/.test(await text(meet.getByTestId('season-client'))), await text(meet))
  await go(page, '/ops/clients/cf?tab=smart&talk=1')
  check('G8 카페 — 그 회사에 맞는 사업으로', /곧 열리는 정부 사업/.test(await text(page.getByRole('dialog'))) && !/연구|공장/.test((await text(page.getByRole('dialog'))).split('곧 열리는 정부 사업')[1]?.slice(0, 200) ?? '연구'))
  await ctx.close()
}
{
  const { ctx, page } = await open({ width: 390, height: 844 }, true)
  await go(page, '/grants/find?r=경기&i=제조&y=3-6')
  const soon = page.getByTestId('finder-soon-toggle')
  await soon.waitFor({ timeout: 8000 }).catch(() => undefined)
  check('G9 찾기 화면 — 공고가 없어도 미리 준비할 사업을 보여 준다', /미리 준비할 사업 \d+개 보기/.test(await text(soon)), await text(page.locator('main')))
  await soon.click()
  const rows = await page.getByTestId('finder-soon-list').getByTestId('finder-row').allInnerTexts()
  check('G9 제조업 · 업력 3 ~ 7년에 맞는 것만 · 비수도권 전용 사업 0', rows.length > 2 && rows.some((x) => /창업도약패키지/.test(x)) && !rows.some((x) => /5극3특|청년창업사관학교|백년가게|재도전/.test(x)), rows)
  await page.getByTestId('finder-soon-list').getByTestId('finder-row').filter({ hasText: '로봇활용' }).getByRole('button').first().click()
  check('G9 펼치면 지원 · 확인할 것 · 준비할 것 · 공고 주소', /최대 2억 5천만원/.test(await text(page.getByTestId('finder-detail'))) && /미리 준비할 것/.test(await text(page.getByTestId('finder-detail'))), await text(page.getByTestId('finder-detail')))
  check('G9 390 넘침 0 · 펼침 단추 40px', (await wide(page)) <= 0 && ((await soon.boundingBox())?.height ?? 0) >= 40, [await wide(page), (await soon.boundingBox())?.height])
  await shot(page, 'G9-finder-390')
  await go(page, '/grants/find')
  check('G9 조건을 고르기 전에는 늘어놓지 않는다', (await page.getByTestId('finder-soon').count()) === 0)
  await ctx.close()
}
check('화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nseason: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
