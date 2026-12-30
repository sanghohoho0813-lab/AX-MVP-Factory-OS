/**
 * qa:uxhome — D-282 UI/UX 고도화(기능 · 데이터 · 권한 그대로, 보이는 모양만).
 *
 *   K  오늘 KPI 다섯 칸 — 화면이 센 숫자 그대로(오늘 할 일 = 제목 숫자 · 진행 중 고객사 = 보관 안 한 업체) · 누르면 그 목록
 *   L  바로가기 — 메뉴 줄 순서 · 주소 그대로 · 고객 관리 옆 계약 고객 수 · 누르면 그 화면
 *   S  사이드바 — 기능 색 아이콘 칸 · 지금 화면 강조 · 접으면 손을 올렸을 때 이름표(읽는 기계용 이름도)
 *   M  휴대폰 390 · 360 아주 큰 글자 — 큰 아이콘 바로가기가 KPI 위 · 아래 메뉴 5칸 + 더보기 그대로 · 넘침 0
 *   A  AI 전략실 — 회사 한눈에 '확인 필요 n칸' 접힘 → 펼치면 13칸 · 기억 · 자료 · 기록 탭 · 목적 카드 아이콘
 *   P  특허 · 벤처 — 회사 전 다섯 단계(회사 고르기가 지금) · 회사 고르면 준비 현황 안 다섯 단계(명세서 · 점검 · 사업계획서 칸 이름 · 상태 그대로)
 *   G  마케팅 — 목차 두 줄(콘텐츠 레이더 · 만들기) · 한 번에 나오는 형식 4 · 390 넘침 0
 *   T  화면 제목 아이콘 — 메뉴 이름인 화면(고객 관리)에는 있고, 업체 상세(업체 이름)에는 없음
 *   U  UXS-1 화면 문법 — AI 전략실 · 업체 작업실 · 특허 · 벤처 · 영업 보드가 같은 순서(머리 → 요약 → 지금 할 일 → 본문 판) ·
 *      머리 배경 그림 · '지금 할 일' 은 한 화면에 하나 · 요약 숫자 칸은 한 판(칸마다 상자 없음) · 휴대폰은 머리 → 지금 할 일 → 요약 · 넘침 0
 *   R  D-287 화면 꾸미기 — 오늘: 기본 순서 그대로 · 메모 칸 맨 위로 · 오늘만 숨기기(다음 날 다시 보임) · 계속 숨기기 · 새로 고쳐도 유지 ·
 *      처음대로 · 휴대폰 · 다른 화면 8곳에 [화면 꾸미기] · 꾸밀 칸 없는 화면에는 없음 · 영업 보드 AI 도우미 숨기기
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { seedScript } from './seed.mjs'
import { openMkHomeMore } from './support/mkOpen.mjs'
import { openChat, openTools } from './pageTools.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.env.UXHOME_SHOTS ?? ''
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) {
    pass++
    console.log('PASS ', n)
  } else {
    fail++
    console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 600))
  }
}
const shot = async (page, name) => {
  if (!SHOTS) return
  fs.mkdirSync(SHOTS, { recursive: true })
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const num = (t) => Number((/(\d+)/.exec(t ?? '') ?? [])[1] ?? NaN)

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await page.evaluate(seedScript())
await page.evaluate(() => localStorage.removeItem('axmvp.fold.all'))
const clientsLs = () => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]'))

/* ---- K KPI ---- */
{
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('today-kpis').waitFor({ timeout: 10000 })
  await page.waitForTimeout(600)
  const ids = await page.getByTestId('today-kpis').locator('[data-testid^="kpi-"]').evaluateAll((els) => els.map((e) => e.dataset.testid))
  check('K1 숫자 줄 네 칩(진행 중 고객사 · 확인 필요 항목 · 최근 AI 작업 · 상담 · 후속) — D-541 오늘 처리할 업무 칩은 뺌', JSON.stringify(ids) === '["kpi-clients","kpi-decide","kpi-ai","kpi-follow"]', ids)
  const h1 = await page.locator('main h1').first().innerText()
  const kText = await page.getByTestId('today-kpis').innerText()
  check("K2 D-541 같은 숫자 두 번 0 — 제목에만 '오늘 할 일 n건' · 숫자 줄엔 '오늘 처리할 업무' 없음", /오늘 할 일 \d+건/.test(h1) && !kText.includes('오늘 처리할 업무') && (await page.getByTestId('kpi-todo').count()) === 0, { h1, kText })
  const live = (await clientsLs()).filter((c) => !c.archivedAt).length
  const kc = num(await page.getByTestId('kpi-clients').locator('strong').innerText())
  // U2(2026-11-05) 숫자 칸 → 한 줄 요약 칩 — 설명은 칩에 마우스를 올리면(title)
  const tipOf = (id) => page.getByTestId(id).getAttribute('title')
  check(`K3 진행 중 고객사 = 보관 안 한 업체 수(${live}) · 계약 · 잠재로 나눠 적음`, kc === live && /계약 \d+곳 · 잠재 \d+곳/.test(await tipOf('kpi-clients')), kc)
  check("K4 최근 AI 작업 — 기록 없으면 '0건 · 지난 7일 실행 없음'(지어낸 숫자 없음)", (await page.getByTestId('kpi-ai').innerText()).includes('0건') && (await tipOf('kpi-ai')).includes('지난 7일 실행 없음'))
  check('K5 상담 · 후속 — 새 상담신청 · 업체 약속 수를 함께 적음', /새 상담신청 \d+ · 업체 약속 \d+/.test(await tipOf('kpi-follow')), await tipOf('kpi-follow'))
  const kH = (await page.getByTestId('today-kpis').boundingBox())?.height ?? 999
  check('K5b U2 숫자 칩은 한 줄(높이 ≤ 56px)', kH <= 56, kH)
  const yK = (await page.getByTestId('today-kpis').boundingBox())?.y ?? 9e9
  const yTodo = (await page.locator('#today-todo-card').boundingBox())?.y ?? 0
  check('K6 KPI 는 할 일 칸보다 위(첫 화면에)', yK < yTodo && yK < 1000, { yK, yTodo })
  await shot(page, 'K-today-1440')
  await page.getByTestId('kpi-decide').click()
  await page.waitForURL(/\/ops\/decide/, { timeout: 8000 }).catch(() => {})
  check('K7 확인 필요 항목 → 확인할 것 화면', page.url().includes('/ops/decide'), page.url())
}

/* ---- L 바로가기 ---- */
{
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  // U2(2026-11-05) 바로가기는 처음엔 접힘 — 접힌 줄에도 이름 링크(한 번 눌러 바로) · 펼치면 큰 칸
  await page.getByTestId('today-launcher').waitFor({ timeout: 10000 })
  const minis = await page.getByTestId('app-mini').evaluateAll((els) => els.map((e) => e.dataset.key))
  check('L0 U2 바로가기 접힘 · 접힌 줄 이름 링크 8개(같은 순서)', (await page.getByTestId('app-launcher').count()) === 0 && minis.join() === 'client-ops,ai-workspace,patent-venture,cat-growth,sales,marketing,calendar,tools', minis)
  await page.getByTestId('today-launcher').getByTestId('fold-toggle').click()
  await page.getByTestId('app-launcher').waitFor({ timeout: 10000 })
  const tiles = await page.getByTestId('app-tile').evaluateAll((els) => els.map((e) => ({ k: e.dataset.key, h: e.getAttribute('href'), t: e.innerText })))
  check('L1 바로가기 8칸 — 고객 관리 · AI 전략실 · 특허 · 벤처 · 자금 · 지원사업 · 영업 관리 · 마케팅 · 브랜딩 · 일정 · 전체 도구', tiles.map((x) => x.k).join() === 'client-ops,ai-workspace,patent-venture,cat-growth,sales,marketing,calendar,tools', tiles.map((x) => x.k))
  check('L2 주소는 메뉴와 같음', tiles.map((x) => x.h).join() === '/ops/clients,/ai,/patent-venture,/modules/growth,/sales/board,/marketing,/ops/calendar,/tools', tiles.map((x) => x.h))
  const contract = (await clientsLs()).filter((c) => !c.archivedAt && c.status !== 'waiting').length
  check(`L3 고객 관리 칸에 계약 고객 수(${contract}) — 메뉴 숫자와 같음`, tiles[0].t.includes(String(contract)) && (await page.locator('aside [data-nav-badge="clients"]').first().innerText()).trim() === String(contract), tiles[0].t)
  await page.locator('[data-testid="app-tile"][data-key="cat-growth"]').click()
  await page.waitForURL(/\/modules\/growth/, { timeout: 8000 }).catch(() => {})
  check('L4 자금 · 지원사업 → 기업성장 모듈(정책자금 · 고용 · 연구소 · 공고)', page.url().includes('/modules/growth'), page.url())
}

/* ---- S 사이드바 ---- */
{
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  const link = page.locator('aside nav a[href="/ops/clients"]').first()
  const tileCls = await link.locator('span.size-8').first().getAttribute('class')
  check('S1 메뉴 줄 아이콘 칸(32px) · 지금 화면 강조(aria-current) · 흰 칸', (tileCls ?? '').includes('size-8') && (await link.getAttribute('aria-current')) === 'page' && (tileCls ?? '').includes('bg-white/20'), tileCls)
  const other = await page.locator('aside nav a[href="/ops/calendar"] span.size-8').first().getAttribute('class')
  check('S2 다른 줄은 기능 색 옅은 칸(일정 = 청록)', (other ?? '').includes('bg-teal-400/15') && (other ?? '').includes('text-teal-300'), other)
  await page.getByRole('button', { name: '사이드바 접기' }).click()
  await page.waitForTimeout(400)
  const cLink = page.locator('aside nav a[href="/ops/calendar"]').first()
  await cLink.hover()
  await page.waitForTimeout(250)
  const tip = page.getByTestId('nav-tip')
  check("S3 접은 메뉴에 손을 올리면 이름표 '일정' · 링크 이름도 '일정'", (await tip.isVisible()) && (await tip.innerText()).trim() === '일정' && (await cLink.getAttribute('aria-label')) === '일정')
  await shot(page, 'S-collapsed-tip')
  await page.getByRole('button', { name: '사이드바 펼치기' }).click()
  await page.waitForTimeout(300)
}

/* ---- M 휴대폰 ---- */
for (const [w, scale] of [[390, ''], [360, 'extra_large']]) {
  const m = await ctx.newPage()
  await m.setViewportSize({ width: w, height: 844 })
  await m.goto(BASE + '/', { waitUntil: 'networkidle' })
  await m.evaluate((s) => {
    const k = 'axmvp.ui.preferences'
    const p = JSON.parse(localStorage.getItem(k) || '{}')
    if (s) p.textScale = s
    else delete p.textScale
    localStorage.setItem(k, JSON.stringify(p))
    // U2 위 L 에서 펼친 바로가기 기억을 지운다(처음 여는 모습 그대로)
    localStorage.removeItem('axmvp.fold.today.launcher')
  }, scale)
  await m.goto(BASE + '/', { waitUntil: 'networkidle' })
  await m.getByTestId('today-kpis').waitFor({ timeout: 10000 }).catch(() => {})
  const over = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  const yL = (await m.getByTestId('today-launcher').boundingBox())?.y ?? 9e9
  const yK = (await m.getByTestId('today-kpis').boundingBox())?.y ?? 0
  const n = await m.getByTestId('app-mini').count()
  const bottom = await m.locator('nav[aria-label="주요 화면"]').locator('a, button').count()
  check(`M ${w}${scale ? ' 아주 큰 글자' : ''} — 바로가기(접힌 줄 링크 ${n}개)가 KPI 위 · 아래 메뉴 6칸(5 + 더보기) 그대로 · 넘침 0`, over <= 0 && yL < yK && n === 8 && bottom === 6, { over, yL, yK, n, bottom })
  await shot(m, `M-today-${w}${scale ? '-xl' : ''}`)
  await m.evaluate(() => {
    const k = 'axmvp.ui.preferences'
    const p = JSON.parse(localStorage.getItem(k) || '{}')
    delete p.textScale
    localStorage.setItem(k, JSON.stringify(p))
  })
  await m.close()
}

/* ---- A AI 전략실 ---- */
let caseUrl = ''
{
  await page.goto(BASE + '/ai', { waitUntil: 'networkidle' })
  await page.getByTestId('case-quick').waitFor()
  await page.getByTestId('case-quick-client').first().click()
  await page.waitForURL(/\/ai\/cases\//, { timeout: 10000 })
  await page.getByTestId('case-workspace').waitFor()
  caseUrl = new URL(page.url()).pathname
  await page.waitForTimeout(500)
  const missing = page.getByTestId('snapshot-missing')
  const hiddenBefore = await page.locator('[data-snapshot][data-missing]').evaluateAll((els) => els.filter((e) => e.offsetParent === null).length)
  check("A1 회사 한눈에 — 모르는 칸은 '확인 필요 n칸(미확인)' 한 줄로 접힘 · 13칸은 그대로 있음", (await missing.isVisible()) && /확인 필요 \d+칸/.test(await missing.innerText()) && hiddenBefore > 0 && (await page.locator('[data-snapshot]').count()) === 13, { hiddenBefore })
  await missing.click()
  const hiddenAfter = await page.locator('[data-snapshot]').evaluateAll((els) => els.filter((e) => e.offsetParent === null).length)
  check('A2 펼치면 13칸 모두 보임', hiddenAfter === 0, hiddenAfter)
  const tabs = await page.locator('[data-side-tab]').evaluateAll((els) => els.map((e) => e.dataset.sideTab))
  check('A3 오른쪽 칸 탭 — 기억 · 자료 · 기록(처음은 기억)', tabs.join() === 'memory,materials,timeline' && (await page.locator('#case-side-memory').isVisible()) && !(await page.locator('#case-side-materials').isVisible()))
  await page.locator('[data-side-tab="materials"]').click()
  check('A4 자료 탭 → 자료 칸(파일 · 홈페이지 · 붙여넣기 · 메모) 보임 · 기억 칸 숨김', (await page.getByTestId('material-memo').isVisible()) && !(await page.locator('#case-side-memory').isVisible()))
  await page.locator('[data-side-tab="timeline"]').click()
  check('A5 기록 탭 → 타임라인', await page.getByTestId('case-timeline').isVisible())
  const purposeIcons = await page.getByTestId('case-purpose').evaluateAll((els) => els.map((e) => !!e.querySelector('svg')))
  check('A6 목적 카드 3개 — 각각 아이콘', purposeIcons.length === 3 && purposeIcons.every(Boolean), purposeIcons)
  await shot(page, 'A-case-1440')
}

/* ---- P 특허 · 벤처 ---- */
{
  await page.goto(BASE + '/patent-venture', { waitUntil: 'networkidle' })
  await page.getByTestId('pv-steps').waitFor({ timeout: 10000 })
  // D-628 대화창은 오른쪽 판으로 — 회사 고르기 전 가운데는 머리 + 다섯 단계 도식(머리 바로 아래 · 첫 화면 안) · 가운데에 대화창 없음
  //       (D-511 때는 대화창이 가운데라 단계 판을 접어 두었다)
  const headBox = await page.getByTestId('page-head').boundingBox()
  const headBottom = (headBox?.y ?? 0) + (headBox?.height ?? 0)
  const stepsTop = (await page.getByTestId('pv-steps').boundingBox())?.y ?? 9999
  const stepN = await page.getByTestId('pv-steps').locator('li[data-step]').count()
  check('P1 회사 고르기 전 — 머리 바로 아래 다섯 단계(첫 화면 안) · 가운데에 대화창 없음 · 오른쪽 끝 [대화]', stepN === 5 && stepsTop >= headBottom && stepsTop < 900 && (await page.locator('main [data-testid="chat-panel"], main [data-testid="chat-input"]').count()) === 0 && (await page.getByTestId('page-chat-launch').count()) === 1, { stepsTop, headBottom, stepN })
  await page.goto(BASE + '/patent-venture?client=cli_hansol', { waitUntil: 'networkidle' })
  await page.getByTestId('pv-brief').waitFor({ timeout: 10000 })
  const li = await page.getByTestId('pv-brief-steps').locator('li[data-step]').count()
  const brief = await page.getByTestId('pv-brief-step').evaluateAll((els) => els.map((e) => `${e.dataset.key}:${e.dataset.state}`))
  check('P2 회사를 고르면 준비 현황 안 다섯 단계 · 명세서 · 점검 · 사업계획서 칸 이름 · 상태 낱말 그대로 · 위 단계 줄은 없음', li === 5 && brief.join() === 'spec:todo,check:todo,plan:todo' && (await page.getByTestId('pv-steps').count()) === 0, { li, brief })
  await shot(page, 'P-brief-1440')
}

/* ---- G 마케팅 ---- */
{
  await page.goto(BASE + '/marketing', { waitUntil: 'networkidle' })
  await page.getByTestId('mk-tabs').waitFor({ timeout: 10000 })
  const t = await page.getByTestId('mk-tabs').innerText()
  // D-628 한 줄 대화창(무엇을 만들까요?)은 오른쪽 판으로 — 가운데는 목차 두 줄, 대화창은 오른쪽 끝 [대화] 를 누르면
  const askInMain = await page.locator('main [data-testid="mk-ask"]').count()
  await openChat(page)
  check("G1 마케팅 첫 화면 — 가운데 목차 두 줄 '살펴보기' · '만들기'(D-511) · 대화창(무엇을 만들까요?)은 오른쪽 판에(D-628)", t.includes('살펴보기') && t.includes('만들기') && askInMain === 0 && (await page.locator('[data-testid="side-dock"] [data-testid="mk-ask"]').count()) === 1 && (await page.getByTestId('mk-ask-input').isVisible()))
  // D-511 1 → 2 → 3 · 키워드 판은 [이번 주 찍을 것] 안
  await page.goto(BASE + '/marketing?view=plan', { waitUntil: 'networkidle' })
  // D-507 1 → 2 → 3, 한 번에 나오는 형식 넷은 [사용 방법] 안 · D-630 [사용 방법] 은 판 맨 아래 접힌 [더 보기] 안(들어오면 '이번 주 뜨는 주제' + 한 줄만)
  const about = ((await page.getByTestId('mk-home-about').innerText().catch(() => '')) ?? '').trim()
  await openMkHomeMore(page)
  if (await page.getByTestId('mk-howto-toggle').count()) await page.getByTestId('mk-howto-toggle').click()
  const steps = await page.getByTestId('mk-steps').locator('li').count().catch(() => 0)
  check('G2 유튜브 화면 한 줄(무엇을 누르면 어떻게) · [더 보기] › [사용 방법] 안에 1 → 2 → 3 · 한 번에 나오는 형식 4(유튜브 대본 · 릴스 · 블로그 · 카드뉴스)', about.length > 0 && steps === 3 && (await page.getByTestId('mk-formats').locator('li').count()) === 4, { about, steps })
  const m = await ctx.newPage()
  await m.setViewportSize({ width: 390, height: 844 })
  await m.goto(BASE + '/marketing', { waitUntil: 'networkidle' })
  await m.waitForTimeout(600)
  const over = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('G3 390 — 넘침 0', over <= 0, over)
  await shot(m, 'G-marketing-390')
  await m.close()
}

/* ---- T 화면 제목 아이콘 ---- */
{
  const tileNextToH1 = () => page.evaluate(() => {
    const h = document.querySelector('main h1')
    let box = h?.parentElement
    for (let i = 0; i < 3 && box; i++, box = box.parentElement) {
      if (box.querySelector(':scope > span > span.size-12, :scope > span.size-12')) return true
    }
    return false
  })
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const a = await tileNextToH1()
  await page.goto(BASE + '/ops/clients/cli_hansol', { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  const b = await tileNextToH1()
  check('T1 고객 관리 제목 앞 기능 아이콘 · 업체 상세(업체 이름 제목)에는 없음', a && !b, { a, b })
}

/* ---- U UXS-1 화면 문법 ---- */
{
  // [이름, 주소, 머리 그림, 요약, 지금 할 일, 본문 판, 요약이 숫자 칸(KpiCard) 줄인가]
  const screens = [
    ['AI 전략실', '/ai', 'ai', 'ai-summary', 'ai-next', 'case-list-panel', true],
    ['업체 작업실', caseUrl, 'ai', 'snapshot-fields', 'case-next', 'case-purposes', false],
    // D-628 특허 · 벤처 — 대화창이 오른쪽 판으로 가서 다른 화면과 같은 순서(머리 → 요약 → 지금 할 일 → 보조 '주의')
    ['특허 · 벤처', '/patent-venture?client=cli_hansol', 'patent-venture', 'pv-brief', 'pv-next', 'pv-brief-cautions', false],
    // D-548 영업 보드 요약은 한 줄 칩(SummaryChip — 칩마다 얇은 테두리)이라 '한 판(칸 테두리 0)' 숫자 칸 규칙 밖
    ['영업 보드', '/sales/board', 'sales', 'sales-summary', 'sales-next', 'sales-board-panel', false],
  ]
  const layout = (pg, ids) =>
    pg.evaluate((ids) => {
      const top = (id) => {
        const el = document.querySelector(`[data-testid="${id}"]`)
        return el ? Math.round(el.getBoundingClientRect().top + scrollY) : null
      }
      const hero = document.querySelector('main [data-hero]')
      const art = hero?.querySelector('[data-hero-art]')
      const kpi = document.querySelector(`[data-testid="${ids[1]}"] > *`)
      return {
        hero: hero ? Math.round(hero.getBoundingClientRect().top + scrollY) : null,
        heroArt: hero?.dataset.hero ?? null,
        artShown: !!art && art.offsetWidth > 100 && /url\(/.test(getComputedStyle(art).backgroundImage),
        summary: top(ids[1]),
        next: top(ids[2]),
        panel: top(ids[3]),
        nextBars: document.querySelectorAll('main [data-frame="next"]').length,
        kpiBorder: kpi ? getComputedStyle(kpi).borderTopWidth : null,
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }
    }, ids)
  for (const [name, url, art, summary, next, panel, kpis, chatFirst] of screens) {
    await page.goto(BASE + url, { waitUntil: 'networkidle' })
    await page.getByTestId(next).waitFor({ timeout: 10000 })
    await page.waitForTimeout(400)
    const L = await layout(page, [art, summary, next, panel])
    const order = chatFirst ? L.hero < L.panel && L.panel < L.next && L.next < L.summary : L.hero < L.summary && L.summary < L.next && L.next < L.panel
    check(
      `U ${name} 1440 — 머리(그림 '${art}') → ${chatFirst ? '대화창 → 지금 할 일 → 요약' : '요약 → 지금 할 일 → 본문 판'} 순서 · 지금 할 일 하나${kpis ? ' · 숫자 칸은 한 판(칸 테두리 0)' : ''}`,
      L.heroArt === art && L.artShown && order && L.nextBars === 1 && (!kpis || L.kpiBorder === '0px') && L.over <= 0,
      L,
    )
  }
  const m = await ctx.newPage()
  await m.setViewportSize({ width: 390, height: 844 })
  for (const [name, url, art, summary, next, panel, , chatFirst] of screens) {
    await m.goto(BASE + url, { waitUntil: 'networkidle' })
    await m.getByTestId(next).waitFor({ timeout: 10000 })
    await m.waitForTimeout(400)
    const L = await layout(m, [art, summary, next, panel])
    const order = chatFirst ? L.hero < L.next && L.next < L.panel && L.panel < L.summary : L.hero < L.next && L.next < L.summary && L.summary < L.panel
    check(`U ${name} 390 — 머리 → 지금 할 일 → ${chatFirst ? '대화창 → 요약' : '요약 → 본문 판'} · 그림 대신 옅은 빛 · 넘침 0`, order && !L.artShown && L.over <= 0, L)
  }
  await m.close()
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('today-kpis').waitFor({ timeout: 10000 })
  const home = await page.evaluate(() => {
    const hero = document.querySelector('[data-testid="today-hero"]')
    const art = hero?.querySelector('[data-hero-art]')
    return { art: hero?.dataset.hero ?? null, shown: !!art && art.offsetWidth > 100 }
  })
  check("U 오늘 — 웰컴 띠에 머리 그림 'home'", home.art === 'home' && home.shown, home)
}

/* ---- R D-287 화면 꾸미기 ---- */
{
  const order = (pg) => pg.evaluate(() => [...document.querySelectorAll('[data-arrange-item]')].map((e) => e.getAttribute('data-arrange-item')))
  const top = (pg, id) => pg.evaluate((id) => Math.round(document.querySelector(`[data-arrange-item="${id}"]`)?.getBoundingClientRect().top ?? -1), id)
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('axmvp.ui.layout.')).forEach((k) => localStorage.removeItem(k)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('today-kpis').waitFor({ timeout: 10000 })
  const def = await order(page)
  check('R1 오늘 — [화면 꾸미기] 단추 · 기본 순서(D-498 맨 위 대화창 → 숫자 → 바로가기 → D-541 할 일 → 제안 → AI → 확인할 것 → 마감 · 메모 → 상담 · 영업 · 돌봄)', (await page.getByTestId('arrange-open').count()) === 1 && def.join() === 'ask,kpis,launcher,todos,picks,assist,decisions,agenda,capture,events,sales,care', def)
  // D-541 기본 순서를 바꿔도 순서를 꾸며 둔 사람은 그 순서 그대로(저장된 순서가 이긴다)
  {
    const saved = ['ask', 'kpis', 'launcher', 'picks', 'assist', 'todos', 'decisions', 'agenda', 'capture', 'events', 'sales', 'care']
    await page.evaluate((order) => localStorage.setItem('axmvp.ui.layout.today', JSON.stringify({ order, off: [], today: {} })), saved)
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByTestId('today-kpis').waitFor({ timeout: 10000 })
    const kept = await order(page)
    check('R1b D-541 예전 순서를 저장해 둔 사람 → 제안 · AI 도우미가 할 일보다 위 그대로', kept.indexOf('picks') < kept.indexOf('todos') && kept.indexOf('assist') < kept.indexOf('todos'), kept)
    await page.evaluate(() => localStorage.removeItem('axmvp.ui.layout.today'))
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByTestId('today-kpis').waitFor({ timeout: 10000 })
  }
  await openTools(page)
  await page.getByTestId('arrange-open').click()
  await page.getByTestId('arrange-list').waitFor()
  const rows = await page.locator('[data-arrange-row]').count()
  await page.locator('[data-arrange-row="capture"]').getByTestId('arrange-top').click()
  await page.locator('[data-arrange-row="sales"] [data-vis="today"]').click()
  await page.locator('[data-arrange-row="kpis"] [data-vis="off"]').click()
  await shot(page, 'R-sheet-1440')
  await page.getByTestId('arrange-done').click()
  await page.waitForTimeout(300)
  const after = await order(page)
  const hiddenLine = await page.getByTestId('arrange-hidden').innerText().catch(() => '')
  check(`R2 꾸미기 창 칸 ${rows}개 — 메모(무슨 일이 있었나요?) 맨 위로 · 영업 오늘만 숨김 · 숫자 칸 계속 숨김 → 화면에 바로 · 맨 아래 '숨긴 칸 2개'`, rows === 12 && after[0] === 'capture' && !after.includes('sales') && !after.includes('kpis') && (await top(page, 'capture')) < (await top(page, 'todos')) && hiddenLine.includes('숨긴 칸 2개'), { after, hiddenLine })
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const again = await order(page)
  check('R3 새로 고쳐도 그대로(이 기기에 기억)', again[0] === 'capture' && !again.includes('sales') && !again.includes('kpis'), again)
  // 다음 날 — '오늘만' 은 저절로 다시 보인다(숨긴 날짜를 어제로 바꿔 흉내)
  await page.evaluate(() => {
    const k = 'axmvp.ui.layout.today'
    const v = JSON.parse(localStorage.getItem(k) || '{}')
    v.today = { sales: '2000-01-01' }
    localStorage.setItem(k, JSON.stringify(v))
  })
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const next = await order(page)
  check("R4 '오늘만 숨기기' 는 다음 날 다시 보임 · '계속 숨기기' 는 그대로 숨김", next.includes('sales') && !next.includes('kpis'), next)
  await page.getByTestId('arrange-hidden-open').click()
  await page.getByTestId('arrange-reset').click()
  await page.getByTestId('arrange-done').click()
  await page.waitForTimeout(300)
  check('R5 [처음대로] — 기본 순서 · 숨긴 칸 없음', (await order(page)).join() === def.join() && (await page.getByTestId('arrange-hidden').count()) === 0)
  // 다른 화면 — [화면 꾸미기] 가 있는 곳 · 없는 곳
  const withBtn = []
  for (const u of ['/ai', '/sales/board', '/ops/clients', '/ops/inbox', '/ops/agents', '/money', '/grants', '/ops/calendar']) {
    await page.goto(BASE + u, { waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    withBtn.push(`${u}:${await page.getByTestId('arrange-open').count()}:${await page.locator('[data-arrange-item]').count()}`)
  }
  await page.goto(BASE + '/ops/decide', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const none = await page.getByTestId('arrange-open').count()
  check('R6 다른 화면 8곳에 [화면 꾸미기](칸 2개 이상) · 꾸밀 칸이 없는 화면(확인할 것)에는 없음', withBtn.every((x) => /:1:([2-9]|\d\d)$/.test(x)) && none === 0, { withBtn, none })
  // 영업 보드 — AI 도우미 숨기기(D-548 띠 → 머리 [AI 도우미] 단추 하나)
  await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const btnBefore = await page.getByTestId('ai-assist-open').count()
  await openTools(page)
  await page.getByTestId('arrange-open').click()
  await page.locator('[data-arrange-row="assist"] [data-vis="off"]').click()
  await page.getByTestId('arrange-done').click()
  await page.waitForTimeout(300)
  check('R7 영업 보드 — AI 도우미 계속 숨기기 → 머리 단추 없음 · 띠 없음 · 보드 · 요약은 그대로', btnBefore === 1 && (await page.getByTestId('ai-assist-open').count()) === 0 && (await page.getByTestId('ai-assist-bar').count()) === 0 && (await page.getByTestId('sales-board-panel').count()) === 1 && (await page.getByTestId('sales-summary').count()) === 1, { btnBefore })
  await page.evaluate(() => localStorage.removeItem('axmvp.ui.layout.sales-board'))
  // D-542 일정 — AI 도우미는 머리 단추 하나 · 꾸미기의 'AI 도우미' 줄(calendar:assist)을 계속 숨기면 단추도 숨고 맨 아래 '숨긴 칸' 줄
  await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const calBtn = await page.getByTestId('ai-assist-open').count()
  await openTools(page)
  await page.getByTestId('arrange-open').click()
  await page.locator('[data-arrange-row="assist"] [data-vis="off"]').click()
  await page.getByTestId('arrange-done').click()
  await page.waitForTimeout(300)
  const calHidden = await page.getByTestId('arrange-hidden').innerText().catch(() => '')
  check("R7b 일정 — 머리 [AI 도우미] 하나 · 꾸미기 'AI 도우미' 계속 숨기기 → 단추 없음 · 달력 그대로 · '숨긴 칸' 줄", calBtn === 1 && (await page.getByTestId('ai-assist-open').count()) === 0 && (await page.getByTestId('ai-assist-bar').count()) === 0 && (await page.getByTestId('month-calendar').count()) === 1 && calHidden.includes('AI 도우미'), { calBtn, calHidden })
  await page.evaluate(() => localStorage.removeItem('axmvp.ui.layout.calendar'))
  // 휴대폰 390
  const m = await ctx.newPage()
  await m.setViewportSize({ width: 390, height: 844 })
  await m.goto(BASE + '/', { waitUntil: 'networkidle' })
  await m.waitForTimeout(600)
  const mDef = await order(m)
  await openTools(m)
  await m.getByTestId('arrange-open').click()
  await m.getByTestId('arrange-list').waitFor()
  const wide = await m.evaluate(() => [...document.querySelectorAll('[role="dialog"] *')].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).length)
  await m.locator('[data-arrange-row="capture"]').getByTestId('arrange-top').click()
  await shot(m, 'R-sheet-390')
  await m.getByTestId('arrange-done').click()
  await m.waitForTimeout(300)
  const mAfter = await order(m)
  const over = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('R8 휴대폰 390 — 기본은 바로가기가 숫자 위 · [꾸미기] 창 넘침 0 · 메모 맨 위로 · 화면 넘침 0', mDef[0] === 'ask' && mDef[1] === 'launcher' && mDef[2] === 'kpis' && wide === 0 && mAfter[0] === 'capture' && over <= 0, { mDef, wide, mAfter, over })
  await m.evaluate(() => localStorage.removeItem('axmvp.ui.layout.today'))
  await m.close()
}

/* ---- U3 · U4 · U7 (D-543 ~ D-545 · 2026-11-05 대표 승인 '셋 다 진행') ---- */
{
  // U3 고객 관리 — 머리 [AI 도우미] · 고르개 한 줄 · 숫자 칩 넷(잠재고객 칸은 고르개와 같은 숫자라 뺌)
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const top = async (pg, sel) => Math.round((await pg.locator(sel).first().boundingBox())?.y ?? -1)
  const chips = await page.getByTestId('clients-summary').locator('[data-testid^="clients-kpi-"]').evaluateAll((els) => els.map((e) => e.dataset.testid))
  const sumText = await page.getByTestId('clients-summary').innerText()
  const tyTop = await top(page, '[data-testid="client-type-tabs"]')
  const sgTop = await top(page, '[data-testid="client-segment"]')
  check('U3-1 PC — 띠 없음 · 머리 [AI 도우미] · 종류 · 계약 구분이 한 줄 · 숫자 칩 셋(D-627 — 관리 중 · 잠재고객 칸 없음)', (await page.getByTestId('ai-assist-bar').count()) === 0 && (await page.getByTestId('ai-assist-open').count()) === 1 && Math.abs(tyTop - sgTop) <= 6 && chips.join() === 'clients-kpi-critical,clients-kpi-warning,clients-kpi-unpaid' && !/잠재고객 \d+곳/.test(sumText), { tyTop, sgTop, chips, sumText })
  await page.getByTestId('clients-kpi-unpaid').click()
  await page.waitForTimeout(300)
  check('U3-2 못 받은 내 돈 칩을 누르면 받을 돈 남은 곳으로 거름', (await page.getByLabel('업체 보기 조건').inputValue()) === 'unpaid')
  // D-627 보기 조건은 [거르기] 안 — 닫혀 있으면 열고 고른다
  if (!(await page.getByLabel('업체 보기 조건').isVisible())) await page.getByTestId('client-filters-toggle').click()
  await page.getByLabel('업체 보기 조건').selectOption('all')
  const m3 = await ctx.newPage()
  await m3.setViewportSize({ width: 390, height: 844 })
  await m3.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  await m3.waitForTimeout(600)
  // D-627 AI 도우미는 [⋯] 안 — 머리 줄은 [등록] · [더보기]
  const hdr = await Promise.all(['[data-testid="clients-add"]', '[data-testid="clients-add"]'].map((sel) => top(m3, sel)))
  const card = await top(m3, '[data-testid="client-card"]')
  const filt = await top(m3, '[data-testid="client-filters-toggle"]')
  const ty3 = await top(m3, '[data-testid="client-type-tabs"]')
  const over3 = await m3.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('U3-3 휴대폰 390 — 머리 단추 한 줄 · 종류는 거르기 줄 오른쪽 · 첫 업체 카드 ≤ 600px · 넘침 0', Math.abs(hdr[0] - hdr[1]) <= 6 && Math.abs(filt - ty3) <= 8 && card > 0 && card <= 600 && over3 <= 0, { hdr, filt, ty3, card, over3 })
  await shot(m3, 'U3-clients-390')

  // U4 업체 상세 — 머리 단추 [서류 올리기] · [AI 도우미] · [더보기] · 고객 관리에서 열면 돌아가는 단추 없음(경로 줄) · 안내판 한 줄
  await m3.goto(BASE + '/ops/clients/cli_hansol?tab=docs', { waitUntil: 'networkidle' })
  await m3.waitForTimeout(700)
  // D-627 AI 도우미는 [⋯] 안 — 머리 단추는 [서류 올리기] · [더보기]
  const btnTops = await Promise.all(['[data-testid="client-upload"]', '[data-testid="client-more"]'].map((sel) => top(m3, sel)))
  const shelf = await top(m3, '[data-testid="doc-shelf"]')
  check('U4-1 휴대폰 — 머리 단추 셋 한 줄 · 돌아가는 단추 없음 · 안내판 한 줄(접힘) · 서류 칸 시작 ≤ 760px(로컬 저장 안내 한 줄 포함)', btnTops.every((t) => Math.abs(t - btnTops[0]) <= 6) && (await m3.getByTestId('client-back').count()) === 0 && (await m3.getByTestId('step-guide').getAttribute('data-min')) === '1' && shelf > 0 && shelf <= 760, { btnTops, shelf })
  await m3.getByTestId('client-more').click()
  await m3.waitForTimeout(300)
  check('U4-2 [더보기] 맨 위 — AI 전략실 · 서류 요청 문구 · 진행 상황 알리기(머리에서 옮긴 것)', (await m3.getByTestId('client-open-ai').count()) === 1 && (await m3.getByTestId('more-doc-request').isVisible()) && (await m3.getByTestId('more-status-report').isVisible()))
  await m3.keyboard.press('Escape')
  await shot(m3, 'U4-docs-390')
  // U7 휴대폰은 목록 없음
  check('U7-0 휴대폰 — 업체 상세 왼쪽 목록 없음(예전 그대로)', !(await m3.getByTestId('client-sidelist').isVisible().catch(() => false)))
  await m3.close()

  // U7 PC — 업체 상세 왼쪽 업체 목록 · 누르면 같은 탭 그대로 · 목록 스크롤 자리 그대로 · 접기 기억
  await page.goto(BASE + '/ops/clients/cli_hansol?tab=docs', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const side = page.getByTestId('client-sidelist')
  const rows = side.getByTestId('client-sidelist-row')
  const cur = await side.locator('[aria-current="page"]').getAttribute('data-client')
  const other = (await rows.evaluateAll((els) => els.map((e) => e.dataset.client))).find((id) => id !== 'cli_hansol')
  await side.locator('ul').evaluate((ul) => { ul.scrollTop = 0 })
  await side.locator(`[data-client="${other}"]`).click()
  await page.waitForURL(new RegExp(`/ops/clients/${other}\\?tab=docs`))
  await page.waitForTimeout(600)
  check('U7-1 PC — 왼쪽 업체 목록 · 지금 업체 표시 · 다른 업체 한 번 누르면 같은 탭(서류) 그대로 · 목록은 그대로', (await side.isVisible()) && cur === 'cli_hansol' && (await side.locator('[aria-current="page"]').getAttribute('data-client')) === other && (await page.locator('#docs').count()) === 1, { cur, other, url: page.url() })
  await side.getByTestId('client-sidelist-search').fill('한솔')
  check('U7-2 목록 찾기 — 이름으로 거름', (await rows.count()) === 1 && (await rows.first().innerText()).includes('한솔'))
  await page.getByTestId('client-sidelist-close').click()
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const closedKept = (await page.getByTestId('client-sidelist').count()) === 0 && (await page.getByTestId('client-sidelist-open').isVisible())
  await page.getByTestId('client-sidelist-open').click()
  check('U7-3 [목록 접기] → 새로 고쳐도 접힌 채 · [업체 목록 펴기] → 다시 보임', closedKept && (await page.getByTestId('client-sidelist').isVisible()))
  await shot(page, 'U7-detail-1440')
  const over7 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('U7-4 목록과 함께 화면 넘침 0', over7 <= 0, over7)
}

check('오류 0', errors.length === 0, errors)
await browser.close()
console.log(`\nuxhome: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
