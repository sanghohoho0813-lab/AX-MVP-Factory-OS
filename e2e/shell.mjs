/**
 * 껍데기 시험 — 메뉴 재분류(D-86) · 최상단 시계 · 로고 · 검색 자리(D-87).
 *
 * 사이드바는 1024px 이상에서만 보이고 휴대폰에서는 서랍으로 열린다. 그래서 두 폭에서 본다.
 *   node e2e/shell.mjs http://localhost:4390
 */
import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
let pass = 0
let fail = 0
function check(name, ok, detail) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' ' + detail}`)
}

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })

/* ---------------- 데스크톱 1440 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)

  const nav = page.getByRole('navigation', { name: '주 메뉴' })
  const navText = (await nav.innerText()) ?? ''
  const at = (t) => navText.indexOf(t)
  check('메뉴: 오늘과 일정이 한 묶음', at('오늘') >= 0 && at('일정') > at('오늘') && at('일정') < at('고객 관리'), navText.slice(0, 160))
  check('메뉴: 이름 — 고객 관리 · 잠재고객 상담신청 (D-104)', at('고객 관리') > 0 && at('잠재고객 상담신청') > at('고객 관리') && at('고객 운영') === -1 && at('이벤트함') === -1, navText.slice(0, 200))
  check('메뉴: 영업이 고객 다음, 전문 모듈(구 컨설팅 작업실)이 영업 다음 (D-127)', at('영업자 정산') > at('잠재고객 상담신청') && at('전문 모듈') > at('영업자 정산') && at('도구함') === -1 && at('컨설팅 작업실') === -1, navText.slice(0, 320))
  check('메뉴: 영업 묶음에 1차 미팅 체크리스트(준비 중)', at('1차 미팅 체크리스트') > at('영업자 정산') && navText.includes('준비 중'), navText.slice(0, 360))
  check('메뉴: 가끔 쓰는 것 묶음이 없다 (D-104)', at('가끔 쓰는 것') === -1)
  // D-127: 전문 모듈은 분야 여섯 줄 + 모듈 전체 — 도구는 분야 줄 아래에 접혀 있다(모듈이 늘어도 줄이 늘지 않는다)
  // D-136: 자주 쓰는 분야 셋 + 모듈 전체, 그 아래 접힌 '잘 안 쓰는 기능'(기술사업화 · AX 스튜디오 · 웹 스튜디오)
  // D-163: 전문 모듈은 기업성장 · 절세·재무 둘(정부지원사업은 기업성장 안)
  const cats = ['기업성장', '절세·재무', '모듈 전체', '잘 안 쓰는 기능']
  check('메뉴: 정부지원사업 줄 없음(D-163)', at('정부지원사업') === -1, navText.slice(0, 700))
  check('메뉴: 분야 둘 · 모듈 전체 · 잘 안 쓰는 기능 순서', cats.every((c, i) => at(c) > at('전문 모듈') && (i === 0 || at(c) > at(cats[i - 1]))), navText.slice(0, 700))
  check('메뉴: 잘 안 쓰는 기능은 처음에 접혀 있다(기술사업화 · AX 스튜디오 · 웹 스튜디오 안 보임)', at('기술사업화') === -1 && at('AX 스튜디오') === -1 && at('웹 스튜디오') === -1, navText.slice(0, 700))
  await nav.getByRole('button', { name: /잘 안 쓰는 기능/ }).click()
  await page.waitForTimeout(200)
  const navRare = (await nav.innerText()) ?? ''
  const atR = (t) => navRare.indexOf(t)
  check('메뉴: 잘 안 쓰는 기능을 펴면 기술사업화 · AX 스튜디오 · 웹 스튜디오', ['기술사업화', 'AX 스튜디오', '웹 스튜디오'].every((t, i, a) => atR(t) > atR('잘 안 쓰는 기능') && (i === 0 || atR(t) > atR(a[i - 1]))), navRare.slice(0, 900))
  // D-178: 예전 '특허+벤처' → '특허·MVP'(벤처기업 확인은 기업인증). 기술사업화를 펴면 새 이름만
  await nav.getByRole('button', { name: /기술사업화/ }).click()
  await page.waitForTimeout(200)
  const navTech = (await nav.innerText()) ?? ''
  check('메뉴: 기술사업화 › 특허·MVP(예전 이름 특허+벤처 없음)', navTech.includes('특허·MVP') && !/특허\s*\+\s*벤처/.test(navTech), navTech.slice(0, 900))
  await nav.getByRole('button', { name: /기술사업화/ }).click()
  await page.waitForTimeout(200)
  await nav.getByRole('button', { name: /잘 안 쓰는 기능/ }).click()
  await page.waitForTimeout(200)
  check('메뉴: 처음에는 도구 줄이 접혀 있다', at('세금 계산기') === -1 && at('정책자금 진단') === -1, navText.slice(0, 700))
  await nav.getByRole('button', { name: /절세·재무/ }).click()
  await page.waitForTimeout(200)
  const navOpen = (await nav.innerText()) ?? ''
  check('메뉴: 절세·재무를 누르면 세금 계산기 · 창업감면 · 크레탑이 펼쳐진다', ['세금 계산기', '창업감면 판정기', '크레탑 분석기'].every((t) => navOpen.includes(t)) && navOpen.includes('절세·재무 살펴보기'), navOpen.slice(0, 700))
  await nav.getByRole('button', { name: /절세·재무/ }).click()
  // D-120: 'AX STUDIO' → 'AX 스튜디오'(쉬운 말)
  check('메뉴: 설정이 맨 아래', at('설정') > at('이 시스템'))
  check('메뉴: 기록 셋은 사이드바에 따로 없다 (일정 안 탭, D-103)', !['오늘 기록', '주간 돌아보기', '전체 기록'].some((t) => navText.includes(t)))

  // 시계 — 날짜 + 초, 1초마다 움직인다
  const clock = page.locator('header [aria-label^="지금 "]:visible').first()
  const label = await clock.getAttribute('aria-label')
  check('시계: 날짜와 초까지', /^지금 \d{4}년 \d{1,2}월 \d{1,2}일 \([일월화수목금토]\) \d{2}:\d{2}:\d{2}$/.test(label ?? ''), String(label))
  const t1 = (await clock.innerText()) ?? ''
  check('시계: 화면에 초가 보인다', /\d{2}:\d{2}:\d{2}/.test(t1), t1)
  await page.waitForTimeout(1400)
  check('시계: 1초마다 움직인다', ((await clock.innerText()) ?? '') !== t1, t1)

  // 시계는 머리줄 오른쪽 묶음의 맨 앞 — D-296 뒤로 고객 플랫폼 단추는 설정 › 계정 · 보기로 옮겼다(아래 D-290 확인). 이제 설정 아이콘 왼쪽 · 머리줄에 고객 플랫폼 단추 없음
  const clockBox = await clock.boundingBox()
  const settingsBox = await page.locator('header').getByRole('link', { name: '설정' }).first().boundingBox()
  check('시계: 설정 아이콘 왼쪽에 있다 · 머리줄에 고객 플랫폼 단추 없음(D-296)', clockBox && settingsBox && clockBox.x < settingsBox.x && (await page.locator('header').getByRole('link', { name: /고객 플랫폼/ }).count()) === 0, JSON.stringify({ clockBox, settingsBox }))
  check('시계: 글자가 크다(16px 이상)', (await clock.locator('span').last().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))) >= 16)

  // 로고 1.5배 (32 → 48px)
  const logoH = await page.locator('aside img').first().evaluate((el) => el.getBoundingClientRect().height)
  check('로고: 48px 로 커졌다', Math.round(logoH) === 48, String(logoH))

  // 검색 — 왼쪽, 좁게
  const search = page.getByRole('button', { name: /찾기/ }).first()
  const sBox = await search.boundingBox()
  const hBox = await page.locator('header').boundingBox()
  // 머리띠는 사이드바 오른쪽에서 시작하므로 가운데는 hBox.x + hBox.width / 2 다 (x 를 빼먹으면 늘 실패한다)
  check('검색: 머리띠 왼쪽 절반에 있다',
    sBox && hBox && sBox.x + sBox.width / 2 < hBox.x + hBox.width / 2,
    JSON.stringify({ search: sBox, headerMid: hBox && Math.round(hBox.x + hBox.width / 2) }))
  check('검색: 폭이 352px 이하', sBox && sBox.width <= 352, String(sBox?.width))

  /* ---- D-104: 메뉴 숫자 — 고객사 수(차분) · 상담신청(빨강 · 0 이면 없음) · 늘고 줄면 따라감 ---- */
  {
    const badge = (k) => page.locator(`aside [data-nav-badge="${k}"]`)
    check('숫자: 빈 저장소 — 고객 관리 0 · 상담신청 숫자 없음', ((await badge('clients').innerText()) ?? '').trim() === '0' && (await badge('requests').count()) === 0)
    await page.evaluate(seedScript())
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    const stored = await page.evaluate(() => ({
      // D-114: 계약 고객만 — 계약 전(status 'waiting')인 잠재고객은 빼고 센다
      clients: JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').filter((c) => !c.archivedAt && c.status !== 'waiting').length,
      prospects: JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').filter((c) => !c.archivedAt && c.status === 'waiting').length,
      open: JSON.parse(localStorage.getItem('axmvp.v1.customer_events') ?? '[]').filter((e) => ['new', 'linked', 'in_progress'].includes(e.status)).length,
    }))
    const c1 = ((await badge('clients').innerText()) ?? '').trim()
    const r1 = ((await badge('requests').innerText()) ?? '').trim()
    check('숫자: 고객 관리 옆 = 계약 고객 수 (잠재고객 빼고)', c1 === String(stored.clients) && stored.clients > 0 && stored.prospects > 0, `${c1} / 계약 ${stored.clients} · 잠재 ${stored.prospects}`)
    check('숫자: 상담신청 옆 = 처리 안 한 신청 수', r1 === String(stored.open) && stored.open > 0, `${r1} / ${stored.open}`)
    const colors = await badge('requests').evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color }))
    const [rr, gg, bb] = (colors.bg.match(/\d+/g) ?? []).map(Number)
    check('숫자: 상담신청은 빨간 바탕 · 흰 숫자', rr > 150 && gg < 110 && bb < 110 && colors.fg === 'rgb(255, 255, 255)', JSON.stringify(colors))
    const quiet = await badge('clients').evaluate((el) => getComputedStyle(el).backgroundColor)
    check('숫자: 고객사 수는 튀지 않게(바탕 없음)', quiet === 'rgba(0, 0, 0, 0)', quiet)
    // 업체 하나를 지우면(보관) 화면을 옮길 때 줄어든다 · 다시 늘리면 늘어난다
    await page.evaluate(() => { const k = 'axmvp.v1.operations_clients'; const l = JSON.parse(localStorage.getItem(k)); l.find((c) => c.status !== 'waiting').archivedAt = '2026-09-24T00:00:00.000Z'; localStorage.setItem(k, JSON.stringify(l)) })
    await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: /^일정/ }).click()
    await page.waitForTimeout(500)
    check('숫자: 줄면 같이 준다', ((await badge('clients').innerText()) ?? '').trim() === String(stored.clients - 1), (await badge('clients').innerText()) ?? '')
    await page.evaluate(() => { const k = 'axmvp.v1.operations_clients'; const l = JSON.parse(localStorage.getItem(k)); l.forEach((c) => { c.archivedAt = null }); localStorage.setItem(k, JSON.stringify(l)) })
    await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: /^오늘/ }).first().click()
    await page.waitForTimeout(500)
    check('숫자: 늘면 같이 는다', ((await badge('clients').innerText()) ?? '').trim() === String(stored.clients), (await badge('clients').innerText()) ?? '')
    check('숫자: 1차 미팅은 아직 프로그램이 없어 숫자 없음(0 이면 안 단다)', (await badge('first-meetings').count()) === 0)
  }

  /* ---- D-103 · D-290: 사이드바 아래는 이름(+ 로그인 모드면 로그아웃)만 · 고객 플랫폼 · 보기 방식은 설정 › 계정 · 보기 · 글자 크기는 설정에만 ---- */
  const account = page.getByTestId('sidebar-account')
  check('사이드바 아래: 김상호 대표', ((await account.innerText()) ?? '').replace(/\s+/g, ' ').includes('김상호 대표'), await account.innerText())
  check('사이드바 아래(D-290): 고객 플랫폼 아이콘 · 피드백 · 접기 줄 없음 — [사이드바 접기] 는 로고 옆', (await page.getByTestId('sidebar-portal-link').count()) === 0 && (await page.locator('aside [data-testid="sidebar-account"] + *').getByText('사이드바 접기').count()) === 0 && (await page.getByTestId('sidebar-collapse').count()) === 1)
  {
    const s0 = page.url()
    await page.goto(BASE + '/settings', { waitUntil: 'networkidle' })
    const portalLink = page.getByTestId('settings-portal-link')
    check('설정 › 계정 · 보기(D-290): 고객 플랫폼 열기(새 창) · 보기 방식 세 칸', (await portalLink.getAttribute('target')) === '_blank' && (await page.locator('[data-testid="settings-device"] [data-mode]').count()) === 3)
    await page.goto(s0, { waitUntil: 'networkidle' })
  }
  check('사이드바: 글자 크기 조절이 없다', (await page.locator('aside').getByText('글자 크기').count()) === 0)
  await page.getByRole('button', { name: '사용자 메뉴' }).click()
  await page.waitForTimeout(200)
  check('사용자 메뉴: 글자 크기 조절이 없다 (설정으로 옮김)', (await page.locator('header').getByText('글자 크기').count()) === 0)
  check('사용자 메뉴: 김상호 · 대표', ((await page.locator('header').innerText()) ?? '').includes('김상호'))
  await page.keyboard.press('Escape')
  await page.goto(BASE + '/settings', { waitUntil: 'networkidle' })
  check('설정: 글자 크기는 여기', (await page.getByRole('main').getByText('글자 크기').count()) >= 1)

  /* ---- D-103: 향후 확장 — 이동하지 않고 펼침 → 가운데 안내창 → 끄기 ---- */
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  const nav2 = page.getByRole('navigation', { name: '주 메뉴' })
  await nav2.getByRole('button', { name: /이 시스템/ }).click()
  await page.waitForTimeout(200)
  const sys = (await nav2.innerText()) ?? ''
  check('이 시스템(D-185): 처음 사용 가이드는 없다 · 기획의도가 맨 위', !sys.includes('처음 사용 가이드') && sys.indexOf('기획의도') > sys.indexOf('이 시스템'), sys.slice(-300))
  check('머리줄(D-185): 처음 사용 가이드 단추 없음', (await page.locator('header').getByText('처음 사용 가이드').count()) === 0)
  const before = page.url()
  const roadmapBtn = nav2.getByRole('button', { name: /향후 확장/ })
  await roadmapBtn.click()
  await page.waitForTimeout(250)
  check('향후 확장: 눌러도 화면이 옮겨 가지 않는다', page.url() === before, page.url())
  check('향후 확장: 메뉴 안에서 펼쳐진다', (await roadmapBtn.getAttribute('aria-expanded')) === 'true' && (await nav2.locator('[data-future]').count()) >= 5)
  await nav2.locator('[data-future="notify"]').click()
  await page.waitForTimeout(300)
  const dlg = page.getByTestId('future-dialog')
  const box = await page.getByRole('dialog').boundingBox()
  const vp = page.viewportSize()
  check('향후 확장: 안내창이 뜬다 — 돌아가는 순서 · 예시', (await dlg.count()) === 1 && ((await dlg.innerText()) ?? '').includes('이렇게 돌아갈 수 있습니다') && ((await dlg.innerText()) ?? '').includes('예시'))
  check('향후 확장: 안내창이 화면 가운데', box && Math.abs(box.x + box.width / 2 - vp.width / 2) < 12 /* 세로 스크롤 막대 폭만큼 */ && Math.abs(box.y + box.height / 2 - vp.height / 2) < 40, JSON.stringify(box))
  await page.getByRole('dialog').getByRole('button', { name: /다음/ }).click()
  await page.waitForTimeout(150)
  check('향후 확장: 다음으로 넘겨 본다', ((await dlg.innerText()) ?? '').includes('하루 정리'))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  check('향후 확장: Esc 로 꺼진다', (await dlg.count()) === 0 && page.url() === before)
  await nav2.locator('[data-future="saas"]').click()
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).last().click()
  await page.waitForTimeout(150)
  check('향후 확장: 닫기 단추로도 꺼진다', (await dlg.count()) === 0)

  /* ---- D-103: 영업 · 1차 미팅 체크리스트 자리 ---- */
  await nav2.getByRole('link', { name: /1차 미팅 체크리스트/ }).click()
  await page.waitForURL(/\/sales\/first-meeting/)
  await page.getByRole('heading', { name: /1차 미팅 체크리스트/ }).first().waitFor().catch(() => {})
  check('1차 미팅 체크리스트: 준비 중 자리 화면', ((await page.getByRole('main').innerText()) ?? '').includes('준비 중'))

  /* ---- D-103: 기록은 일정 안의 탭 ---- */
  for (const [path, label] of [['/ops/calendar', '달력'], ['/journal', '오늘 기록'], ['/journal/week', '주간 돌아보기'], ['/journal/all', '전체 기록']]) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
    const tabs = page.getByTestId('schedule-tabs')
    const cur = tabs.locator('[aria-current="page"]')
    check(`일정 탭 ${path}: 네 칸 · '${label}' 이 켜짐`, (await tabs.getByRole('link').count()) === 4 && ((await cur.innerText()) ?? '').includes(label), (await cur.innerText().catch(() => '')) ?? '')
    check(`일정 탭 ${path}: 사이드바는 '일정' 에 불`, ((await page.getByRole('navigation', { name: '주 메뉴' }).locator('a[aria-current="page"]').innerText()) ?? '').includes('일정'))
  }

  // 도구함
  await page.goto(BASE + '/tools', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  check('모듈 전체: 모듈 카드 다섯(정부지원사업은 기업성장 안, D-163)', (await page.getByTestId('module-cards').locator('[data-module-card]').count()) === 5)
  // D-627 카드는 처음엔 한 줄(기능 목록은 [기능 n] 을 누르면) — 다 펼쳐서 본다
  for (const b of await page.getByTestId('module-card-more').all()) await b.click()
  const tools = (await page.locator('main').innerText()) ?? ''
  check('모듈 전체: 세금 계산기는 절세·재무 카드 안', ((await page.locator('[data-module-card="tax-finance"]').innerText()) ?? '').includes('세금 계산기'))
  // D-170: 기업인증이 들어와 '준비 중' 카드가 없어졌다(cert 브랜치) — 이제 누르는 카드
  check('모듈 전체: 기업인증 · 크레탑 분석기가 들어와 있다(준비 중 카드 없음)', tools.includes('기업인증') && !tools.includes('기업인증 검토') && tools.includes('크레탑 분석기'))
  check('도구함: 기업인증은 누를 수 있다(D-170)', (await page.getByRole('link', { name: /기업인증/ }).count()) >= 1)
  await page.getByRole('link', { name: /세금 계산기/ }).first().click()
  await page.waitForTimeout(700)
  check('도구함: 세금 계산기로 간다', page.url().includes('/tools/tax'), page.url())
  await ctx.close()
}

/* ---------------- 휴대폰 390 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)

  const clock = page.locator('header [aria-label^="지금 "]:visible').first()
  check('휴대폰 시계: 머리띠에 보인다', (await clock.count()) === 1)
  // D-96: 휴대폰에서도 오늘 날짜가 늘 보인다 (짧게 — '9월 24일 (목)' 위 · 시각 아래)
  check('휴대폰 시계: 오늘 날짜와 시각(시:분 — D-166 초는 PC 만)이 보인다', /^\d{1,2}월 \d{1,2}일 \([일월화수목금토]\)\s+\d{2}:\d{2}$/.test(((await clock.innerText()) ?? '').trim()), (await clock.innerText()) ?? '')
  const title = (await page.locator('header').innerText()) ?? ''
  check('휴대폰: 화면 이름이 여전히 보인다', title.includes('오늘'), title)

  await page.getByRole('button', { name: '메뉴 열기' }).click()
  await page.waitForTimeout(500)
  const drawer = (await page.getByRole('navigation', { name: '주 메뉴' }).innerText()) ?? ''
  check('휴대폰 서랍: 같은 순서', drawer.indexOf('전문 모듈') > drawer.indexOf('고객 관리') && drawer.indexOf('잘 안 쓰는 기능') > drawer.indexOf('전문 모듈'), drawer.slice(0, 260))
  const logoH = await page.locator('img[alt]:visible').first().evaluate((el) => el.getBoundingClientRect().height)
  check('휴대폰 서랍: 로고도 48px', Math.round(logoH) === 48, String(logoH))
  // D-103: 예전 '이 기기 · 계정' 칸(고객 플랫폼 열기 · 처음 사용 가이드) 없음 — 아래는 이름 한 줄 + 아이콘
  // D-120: 글자 크기만 서랍으로 되돌렸다 — 휴대폰 머리줄에 자리가 없고, 50~60대가 설정까지 찾아가지 않는다
  const whole = (await page.locator('.fixed.inset-0.z-50').first().innerText()) ?? ''
  check('휴대폰 서랍: 이 기기 · 계정 칸 없음 · 글자 크기도 없다(D-158 — 설정에 있다)', !whole.includes('이 기기') && !whole.includes('글자 크기') && !whole.includes('고객 플랫폼 열기'), whole.slice(-200))
  check('휴대폰 서랍: 아래에 김상호 대표', whole.replace(/\s+/g, ' ').includes('김상호 대표'))
  await page.keyboard.press('Escape').catch(() => {})
  await page.goto(BASE + '/journal', { waitUntil: 'networkidle' })
  const tabBoxes = await page.getByTestId('schedule-tabs').getByRole('link').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)] }))
  check('휴대폰 일정 탭: 네 칸이 모두 화면 안 (옆으로 밀지 않아도)', tabBoxes.length === 4 && tabBoxes.every(([l, r]) => l >= 0 && r <= 390), JSON.stringify(tabBoxes))
  await ctx.close()
}

/* D-695 왼쪽 메뉴에서 펼친 분야 · 묶음은 새로 고침 · 다른 화면에 다녀오면 다시 접힌다(누구 계정이든) */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  // 예전 판이 저장해 둔 '펼침' 은 읽지 않는다
  await page.evaluate(() => localStorage.setItem('axmvp.ui.nav.collapsed', JSON.stringify(['open:cat:growth', 'open:cat:tax-finance'])))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  const cat = page.locator('aside nav button[data-nav-category="growth"]').first()
  const expanded = async () => (await cat.getAttribute('aria-expanded')) === 'true'
  check('D-695 예전에 저장된 펼침은 읽지 않음 — 처음엔 접힘', (await cat.count()) === 1 && !(await expanded()))
  await cat.click()
  await page.waitForTimeout(200)
  check('D-695 누르면 펼침', await expanded())
  await page.reload({ waitUntil: 'networkidle' })
  check('D-695 새로 고치면 다시 접힘', !(await expanded()))
  await cat.click()
  await page.waitForTimeout(200)
  // 펼친 분야 안의 기능으로 가면 그 분야는 펼친 채(지금 화면)
  const child = page.locator('#nav-cat-' + (await cat.getAttribute('aria-controls')).replace('nav-cat-', '') + ' a').first()
  const before = page.url()
  await child.click()
  await page.waitForURL((u) => u.toString() !== before)
  await page.waitForTimeout(400)
  check('D-695 그 분야 안 기능으로 옮기면 펼친 채(지금 위치)', await expanded(), page.url())
  await page.locator('aside nav a[href="/marketing"]').first().click()
  await page.waitForURL(/\/marketing/)
  await page.waitForTimeout(400)
  check('D-695 마케팅 · 브랜딩에 다녀오면 접힘', !(await expanded()), page.url())
  await page.waitForTimeout(800)
  await cat.click()
  await page.waitForTimeout(300)
  const openedAgain = await expanded()
  await page.locator('aside nav a[href="/"]').first().click()
  await page.waitForURL((u) => new URL(u).pathname === '/')
  await page.waitForTimeout(400)
  check('D-695 펼쳐 둔 채 다른 화면(오늘)으로 옮기면 접힘', openedAgain && !(await expanded()), { openedAgain, url: page.url() })
  const stored = await page.evaluate(() => localStorage.getItem('axmvp.ui.nav.collapsed') ?? '')
  check('D-695 펼침은 기기에 저장하지 않음', !stored.includes('open:'), stored)
  await ctx.close()
}

await browser.close()
console.log(`\n껍데기(메뉴·시계·로고·검색): ${pass} passed, ${fail} failed`)
process.exit(fail > 0 ? 1 : 0)
