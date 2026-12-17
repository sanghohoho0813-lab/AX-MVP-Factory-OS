// 내부 OS 인수 여정 (local 모드) — 실제 브라우저에서 라우트를 끝까지 돈다.
// 2026-11-29 지금 화면에 맞춤(기준은 그대로 — 화면 자리만 따라감):
//   오늘 = 인사 줄 + 숫자 칸 4(예전 '5칸') · 머리줄 고객 플랫폼 단추는 설정 › 계정 · 보기로(D-296) · 빠른 기록은 접힌 칸(D-192)을 펼쳐서 ·
//   상담신청 샘플은 4건 · '샘플' 표시(예전 'DEMO' 3건) · 카드를 펼쳐야 [새 업체로 만들기] · 업체 상세 탭 7개 · 개요 '지금' 칸 → '진행 중인 업무 n' 줄 + 더 보기 › 활동 기록
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const B = process.env.BASE ?? 'http://localhost:4531'
const OUT = process.env.OUT ?? './shots-internal'
mkdirSync(OUT, { recursive: true })

const results = []
const errs = []
function log(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}
async function step(name, fn) {
  try {
    const r = await fn()
    log(name, r !== false, typeof r === 'string' ? r : '')
  } catch (e) {
    log(name, false, String(e).split('\n')[0].slice(0, 200))
  }
}

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
const p = await ctx.newPage()
p.setDefaultTimeout(15000)
p.on('pageerror', (e) => errs.push(String(e)))
// 오류 줄에 주소도 남긴다 — 미리보기(vite preview)에는 서버 함수(/api/…)가 없어 404 가 나는데, 그것은 따로 센다
p.on('console', (m) => {
  if (m.type() !== 'error') return
  const url = m.location()?.url ?? ''
  errs.push(url ? `${m.text()} :: ${url.replace(B, '')}` : m.text())
})

async function dismiss() {
  for (let i = 0; i < 5; i += 1) {
    if (!(await p.locator('[role="dialog"]').count())) break
    await p.keyboard.press('Escape')
    await p.waitForTimeout(150)
  }
}
async function go(path) {
  await p.goto(`${B}${path}`, { waitUntil: 'networkidle' })
  await dismiss()
}

async function offenders() {
  return p.evaluate(() => {
    const cw = document.documentElement.clientWidth
    const out = []
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect()
      if (r.right > cw + 0.5 && r.width > 0) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 70)} right=${Math.round(r.right)} w=${Math.round(r.width)}`)
    }
    return out.slice(0, 12).join(' || ')
  })
}
async function shot(name) {
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: false })
}
const today = new Date()
const ymd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

// 1. 오늘
await go('/')
await step('홈 = 오늘(맨 위 한 장 · 오늘 날짜 · 인사 · 숫자 칸 4)', async () => {
  const hero = await p.getByTestId('today-hero-line').innerText()
  const tiles = await p.locator('section[aria-label="오늘 숫자"] a, section[aria-label="오늘 숫자"] button').count()
  await shot('01-today-1440')
  const dayText = `${today.getFullYear()}년 ${today.getMonth() + 1}월 ${today.getDate()}일`
  return hero.includes('입니다') && hero.includes(dayText) && tiles === 4 ? `tiles=${tiles}` : false
})
await step('브랜드: 사이드바에 Factory 문자열 없음, 로고 이미지 있음', async () => {
  const text = await p.locator('aside').innerText()
  const logo = await p.locator('aside img[alt="미래에이아이랩"]').count()
  return !/Factory/i.test(text) && logo >= 1
})
await step('고객 플랫폼 열기(새 탭) — 머리줄엔 없고 설정 › 계정 · 보기에(D-296)', async () => {
  const inHeader = await p.locator('header a[target="_blank"]:has-text("고객 플랫폼")').count()
  await go('/settings')
  const link = p.getByTestId('settings-portal-link')
  const ok = inHeader === 0 && (await link.count()) === 1 && (await link.getAttribute('target')) === '_blank'
  await go('/')
  return ok ? 'header 0 · settings 1' : false
})
// D-192 빠른 기록은 접힌 칸 — 눌러서 펼친 뒤 적는다
async function openCapture() {
  const cap = p.locator('section[data-tour="home-capture"]')
  if ((await cap.getAttribute('data-open')) !== '1') await cap.getByRole('button', { name: '무슨 일이 있었나요?' }).first().click()
  await cap.locator('textarea[aria-label="기록 내용"]').waitFor()
  return cap
}
await step('빠른 기록: 메모 저장', async () => {
  const cap = await openCapture()
  await cap.locator('textarea[aria-label="기록 내용"]').fill('E2E 통화 메모')
  await cap.getByRole('button', { name: '기록', exact: true }).click()
  await p.waitForTimeout(400)
  return (await p.getByText('E2E 통화 메모').count()) >= 1
})
await step('빠른 기록: 후속조치(오늘 기한) → 오늘 할 일에 등장', async () => {
  const cap = await openCapture()
  // 적고 나면 종류 칸이 접힌다 — 적는 칸을 누르면 다시 펼쳐진다
  await cap.locator('textarea[aria-label="기록 내용"]').click()
  await cap.getByRole('radio', { name: '할 일' }).click()
  await cap.locator('textarea[aria-label="기록 내용"]').fill('E2E 후속조치 오늘')
  await cap.locator('input[type="date"]').fill(ymd)
  await cap.getByRole('button', { name: '기록', exact: true }).click()
  await p.waitForTimeout(500)
  // D-143: '지금 이것부터' 를 없앴다 — 오늘 기한 할 일은 맨 위 '오늘 할 일' 칸에 뜬다
  const todo = await p.locator('[data-testid="today-todo-grid"]').first().innerText()
  return todo.includes('E2E 후속조치 오늘')
})
// D-692 오늘 적은 것 — 할 일은 줄 왼쪽 동그라미로 완료 · 아래에 '완료했어요 · 되돌리기' · 되돌리면 다시 열림 · 고치기/고정/지우기는 ⋯ 안에 글자로
await step('오늘 적은 것: 동그라미로 완료 → 되돌리기 → 다시 열림 · ⋯ 안 고치기/고정/지우기', async () => {
  const row = p.locator('[data-journal-row]', { hasText: 'E2E 후속조치 오늘' }).first()
  const done = row.getByTestId('journal-done')
  await done.click()
  const undo = p.getByTestId('toast-action').filter({ hasText: '되돌리기' })
  await undo.waitFor({ timeout: 5000 })
  const pressed1 = await done.getAttribute('aria-pressed')
  await undo.click()
  await p.waitForTimeout(500)
  const pressed2 = await row.getByTestId('journal-done').getAttribute('aria-pressed')
  const before = await row.getByRole('button').count()
  await row.getByRole('button', { name: '이 기록 관리' }).click()
  const items = (await row.getByRole('menuitem').allInnerTexts()).map((t) => t.trim()).join('|')
  await p.keyboard.press('Escape')
  if (!(pressed1 === 'true' && pressed2 === 'false' && before === 2 && items === '고치기|고정|지우기')) throw new Error(`pressed=${pressed1}→${pressed2} buttons=${before} items=${items}`)
  return 'done → undo · 줄 단추 2개'
})

// 2. 이벤트함
await go('/ops/inbox')
await step('이벤트함: 샘플 이벤트 만들기 (카드마다 샘플 표시)', async () => {
  await p.getByRole('button', { name: /샘플 이벤트 만들기/ }).click()
  await p.waitForTimeout(500)
  const cards = await p.locator('article').count()
  const demo = await p.locator('article:has-text("샘플")').count()
  await shot('02-inbox-1440')
  if (cards !== 4 || demo !== 4) throw new Error(`cards=${cards} demo=${demo}`)
  return `cards=${cards}`
})
let clientHref = ''
await step('이벤트 → 새 고객사로 만들기 → 연결됨', async () => {
  // 카드는 접힌 채 — 눌러 펼치면 [업체와 연결] · [새 업체로 만들기]
  const first = p.locator('article').first()
  if ((await first.getByTestId('event-toggle').getAttribute('aria-expanded')) !== 'true') await first.getByTestId('event-toggle').click()
  await first.getByRole('button', { name: '새 업체로 만들기' }).click()
  const dlg = p.locator('[role="dialog"]')
  await dlg.waitFor()
  const name = await dlg.locator('input').first().inputValue()
  await dlg.getByRole('button', { name: '만들고 연결' }).click()
  await p.waitForTimeout(800)
  // 연결된 이벤트는 정렬상 new 아래로 내려가므로 "연결됨" 카드를 찾는다
  const linked = p.locator('article').filter({ hasText: '연결됨' }).first()
  if (!(await linked.count())) return false
  if ((await linked.getByTestId('event-toggle').getAttribute('aria-expanded')) !== 'true') await linked.getByTestId('event-toggle').click()
  clientHref = (await linked.locator('a[href^="/ops/clients/"]').first().getAttribute('href')) ?? ''
  return clientHref !== '' ? `client=${name} href=${clientHref}` : false
})
await step('이벤트 처리 완료 → 열린 것에서 빠짐', async () => {
  await p.locator('article').filter({ hasText: '연결됨' }).first().getByRole('button', { name: '처리 완료' }).click()
  await p.waitForTimeout(400)
  return (await p.locator('article').count()) === 3
})

// 3. 업체 상세 V2
await go(clientHref)
const TABS = ['맞춤 추천', '개요', '서류', '업무', '업무 일기', '고객 플랫폼', '수금']
await step('업체 상세: 탭 7개(맞춤 추천 · 개요 · 서류 · 업무 · 업무 일기 · 고객 플랫폼 · 수금) + 개요 일 순서 안내', async () => {
  const tabs = (await p.locator('[role="tablist"][aria-label="업체 상세"] [role="tab"]').allInnerTexts()).map((t) => t.replace(/\s*\d+$/, '').trim())
  const guide = await p.locator('section[aria-label="업체 일 순서 안내"]').count()
  await shot('03-client-overview-1440')
  if (tabs.join() !== TABS.join() || guide !== 1) throw new Error(`tabs=${tabs.join('|')} guide=${guide}`)
  return `tabs=${tabs.length}`
})
await step('업무 탭: 벤처인증 상태 변경 → 활동 기록', async () => {
  await p.getByRole('tab', { name: '업무', exact: true }).click()
  await p.waitForTimeout(200)
  // 벤처인증 상태 칸(업무마다 '… 상태' 칸 하나)을 진행 중으로
  await p.locator('select[aria-label^="벤처인증"][aria-label$="상태"]').selectOption({ label: '진행 중' })
  await p.waitForTimeout(500)
  await p.getByRole('tab', { name: '개요' }).click()
  await p.waitForTimeout(300)
  // 예전 '지금' 칸 자리 — 개요의 '진행 중인 업무 n' 줄 · 활동 기록은 [더 보기] 안
  const main = await p.locator('main').innerText()
  const going = /진행 중인 업무\s*1/.test(main)
  const more = p.locator('main').getByText('더 보기', { exact: true }).first()
  if (await more.count()) await more.click()
  await p.waitForTimeout(300)
  // 활동 기록 접기 칸을 열고 — 그 칸 안에 '벤처인증 · … → 진행 중' 한 줄이 있어야 한다(개요의 다른 글로는 맞지 않게)
  const actBtn = p.locator('main button[aria-expanded]').filter({ hasText: '활동 기록' }).first()
  if ((await actBtn.getAttribute('aria-expanded')) !== 'true') await actBtn.click()
  const panel = p.locator(`[id="${await actBtn.getAttribute('aria-controls')}"]`)
  await panel.waitFor()
  const rows = await panel.locator('ol li').allInnerTexts()
  const logged = rows.some((t) => t.includes('벤처') && t.includes('→ 진행 중'))
  if (!(going && logged)) throw new Error(`going=${going} logged=${logged} rows=${rows.slice(0, 3).join(' / ').replace(/\n/g, ' ')}`)
  return 'ok'
})
await step('고객 플랫폼 탭: 계정 연결(DEMO)', async () => {
  await p.getByRole('tab', { name: '고객 플랫폼' }).click()
  await p.waitForTimeout(300)
  const email = p.locator('input[placeholder="customer@example.com"]')
  if (await email.count()) {
    await email.fill('demo-customer@example.com')
    await p.getByRole('button', { name: '연결' }).click()
    await p.waitForTimeout(600)
  }
  return (await p.getByText('연결됨').count()) >= 1
})
await step('고객 플랫폼: 서류 요청 → 고객 업로드 흉내 → 확인 완료', async () => {
  await p.getByRole('button', { name: '서류 요청', exact: true }).first().click()
  const dlg = p.locator('[role="dialog"]')
  await dlg.waitFor()
  await dlg.getByRole('button', { name: '요청' }).click()
  await p.waitForTimeout(500)
  const requested = await p.getByText('요청함').count()
  await p.getByRole('button', { name: /고객 업로드 흉내/ }).first().click()
  await p.waitForTimeout(500)
  // D-977 올린 서류 줄의 말은 '확인 전'(며칠째인지와 같이) — 기다리는 쪽이 우리라는 것이 보이게
  const uploaded = await p.getByTestId('portal-doc-state').filter({ hasText: '확인 전' }).count()
  await p.getByRole('button', { name: '확인 완료' }).first().click()
  await p.waitForTimeout(500)
  const verified = await p.getByText('확인 완료').count()
  if (!(requested >= 1 && uploaded >= 1 && verified >= 1)) throw new Error(`r=${requested} u=${uploaded} v=${verified}`)
  return 'requested→uploaded→verified'
})
await step('고객 플랫폼: 샘플 요청 → 답변', async () => {
  await p.getByRole('button', { name: /샘플 요청/ }).click()
  await p.waitForTimeout(400)
  await p.locator('input[aria-label="답변"]').first().fill('다음 주 화요일에 기관 접수 예정입니다.')
  await p.getByRole('button', { name: '답변', exact: true }).first().click()
  await p.waitForTimeout(500)
  return (await p.getByText('답변: 다음 주 화요일').count()) >= 1
})
await step('고객에게 업데이트: 미리보기 → 공개', async () => {
  await p.getByRole('button', { name: '고객에게 업데이트' }).click()
  const dlg = p.locator('[role="dialog"]')
  await dlg.waitFor()
  await dlg.locator('input').first().fill('벤처인증 서류 접수를 마쳤습니다')
  await dlg.locator('textarea').fill('기관 심사는 약 4주 걸립니다. 추가 서류가 필요하면 다시 알려드리겠습니다.')
  await dlg.getByRole('button', { name: '고객 화면 미리보기' }).click()
  await p.waitForTimeout(200)
  const preview = await dlg.innerText()
  await shot('04-publish-preview-1440')
  await dlg.getByRole('button', { name: '고객에게 공개' }).click()
  await p.waitForTimeout(600)
  const published = await p.getByText('벤처인증 서류 접수를 마쳤습니다').count()
  return preview.includes('고객에게 이렇게 보입니다') && published >= 1
})
await step('고객 화면 보기 = 고객 투영(내부 메모 없음)', async () => {
  await p.getByRole('button', { name: '고객 화면 보기' }).click()
  const dlg = p.locator('[role="dialog"]')
  await dlg.waitFor()
  const txt = await dlg.innerText()
  await shot('05-customer-preview-1440')
  await p.keyboard.press('Escape')
  // 투영에는 활동 기록 문장("… → …")이나 일기 내용이 없어야 한다 (안내 문구의 단어는 제외)
  if (!(txt.includes('내 프로젝트') && txt.includes('벤처인증 서류 접수를 마쳤습니다') && !txt.includes('→') && !txt.includes('E2E'))) throw new Error(txt.slice(0, 160))
  return 'projection ok'
})
await step('업무 일기 탭: 고객 연결 기록', async () => {
  await p.getByRole('tab', { name: '업무 일기' }).click()
  await p.waitForTimeout(300)
  await p.locator('textarea[aria-label="기록 내용"]').first().fill('E2E 고객 상세에서 남긴 결정')
  await p.locator('button:has-text("기록")').first().click()
  await p.waitForTimeout(500)
  await shot('06-client-journal-1440')
  return (await p.getByText('E2E 고객 상세에서 남긴 결정').count()) >= 1
})
await step('서류 탭 안 · 고객과 주고받은 파일', async () => {
  await p.getByRole('tab', { name: '서류' }).click()
  await p.waitForTimeout(200)
  return (await p.getByText('고객과 주고받은 파일').count()) >= 1
})

// 4. 나머지 라우트
await go('/journal/all')
await step('업무 일기 전체: 3건 이상 + 고객 필터', async () => {
  const n = await p.locator('ol li').count()
  await shot('07-journal-1440')
  if (n < 3) throw new Error(`entries=${n}`)
  return `entries=${n}`
})
await go('/ops/clients')
await step('고객 운영 현황표 렌더', async () => { await shot('08-clients-1440'); return (await p.getByText('업체별 현황표').count()) >= 1 })
await go('/ops/calendar')
await step('일정 렌더', async () => (await p.locator('[role="grid"], table, h1').count()) >= 1)
await go('/funding')
await step('자금·지원사업 렌더', async () => { await shot('09-funding-1440'); return (await p.locator('h1').count()) >= 1 })
await go('/diagnosis')
await step('AX STUDIO 라우트 보존 (/diagnosis)', async () => (await p.locator('h1').count()) >= 1)
await go('/today')
await step('/today → / 리다이렉트', async () => new URL(p.url()).pathname === '/')
await go('/settings')
await step('설정: 테마 9종 선택기', async () => {
  // D-627 화면 색 판은 접힌 한 줄 — 접혀 있으면 펼친다
  const fold = p.getByTestId('panel-fold-settings.theme')
  if ((await fold.count()) && (await fold.getAttribute('aria-expanded')) !== 'true') await fold.click()
  const n = await p.locator('[aria-label="화면 테마"] [role="radio"]').count()
  await shot('10-settings-theme-1440')
  return n === 9
})

await ctx.storageState({ path: `${OUT}/../state-internal.json` })
// 5. 홈 안내 창 → 닫은 뒤 overlay 0
// 예전 '이 화면 따라 해보기' 투어는 없어지고 휴대폰 머리줄 '이 화면 안내' 창(D-586)이 그 자리 — 단추가 없으면 그냥 넘기지 않고 실패로 잡는다
await step('홈 안내 창(이 화면 안내) 열고 닫기 → backdrop 없음', async () => {
  await p.setViewportSize({ width: 390, height: 844 })
  try {
    await go('/')
    const clean = async () => {
      const dialogs = await p.locator('[role="dialog"]').count()
      const pe = await p.evaluate(() => getComputedStyle(document.body).pointerEvents)
      const ov = await p.evaluate(() => getComputedStyle(document.body).overflow)
      return dialogs === 0 && pe !== 'none' && ov !== 'hidden' ? '' : `dialogs=${dialogs} pe=${pe} ov=${ov}`
    }
    const guide = p.locator('[role="dialog"][aria-label="이 화면 안내"]')
    // ① [닫기] 단추로
    await p.getByRole('button', { name: '이 화면 안내 보기' }).click()
    await guide.waitFor()
    if (!(await guide.innerText()).includes('무엇을 하나요')) throw new Error('안내 글 없음')
    await guide.getByRole('button', { name: '닫기' }).click()
    await p.waitForTimeout(300)
    const a = await clean()
    if (a) throw new Error(`닫기 뒤 ${a}`)
    // ② Esc 로
    await p.getByRole('button', { name: '이 화면 안내 보기' }).click()
    await guide.waitFor()
    await dismiss()
    await p.waitForTimeout(300)
    const c = await clean()
    if (c) throw new Error(`Esc 뒤 ${c}`)
    return 'clean'
  } finally {
    await p.setViewportSize({ width: 1440, height: 900 })
  }
})

// 6. 9 테마 (홈)
for (const key of ['navy-blue', 'navy-gold', 'emerald-gold', 'forest-sage', 'deep-teal', 'onyx-gold', 'burgundy', 'plum-indigo', 'steel']) {
  await step(`테마 ${key}`, async () => {
    await p.evaluate((k) => {
      const r = JSON.parse(localStorage.getItem('axmvp.ui.preferences') || '{}'); r.theme = k; r.themeChosen = true
      localStorage.setItem('axmvp.ui.preferences', JSON.stringify(r))
    }, key)
    await go('/')
    const attr = await p.evaluate(() => document.documentElement.getAttribute('data-theme'))
    const shell = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-navy-900').trim())
    const bodyColor = await p.evaluate(() => getComputedStyle(document.body).color)
    await shot(`theme-${key}`)
    if (!(attr === key && shell.length === 7)) throw new Error(`attr=${attr} shell=${shell}`)
    return `shell=${shell} body=${bodyColor}`
  })
}
await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('axmvp.ui.preferences') || '{}'); r.theme = 'onyx-gold'; localStorage.setItem('axmvp.ui.preferences', JSON.stringify(r)) })

// 7. 반응형 — 가로 넘침 0
const widths = [360, 390, 430, 768, 1024, 1280, 1440, 1920]
for (const w of widths) {
  await p.setViewportSize({ width: w, height: 900 })
  for (const path of ['/', '/ops/inbox', '/journal', clientHref, '/ops/clients', '/settings']) {
    await step(`overflow ${w}px ${path.slice(0, 24)}`, async () => {
      await go(path)
      if (w === 390 && path === '/') await shot('01-today-390')
      if (w === 390 && path === '/ops/inbox') await shot('02-inbox-390')
      if (w === 390 && path === clientHref) await shot('03-client-390')
      if (w === 390 && path === '/journal') await shot('07-journal-390')
      const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (over > 0) throw new Error(`overflow ${over}px :: ${await offenders()}`)
      return ''
    })
  }
}
// 큰 글자에서도 넘침 0
await p.setViewportSize({ width: 390, height: 844 })
await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('axmvp.ui.preferences') || '{}'); r.textScale = 'extra_large'; localStorage.setItem('axmvp.ui.preferences', JSON.stringify(r)) })
for (const path of ['/', clientHref]) {
  await step(`overflow 390px 큰 글자 ${path.slice(0, 20)}`, async () => {
    await go(path)
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    if (over > 0) throw new Error(`overflow ${over}px :: ${await offenders()}`)
    return ''
  })
}
await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('axmvp.ui.preferences') || '{}'); r.textScale = 'default'; localStorage.setItem('axmvp.ui.preferences', JSON.stringify(r)) })

// 8. 모바일 메뉴 escape
await step('모바일 메뉴 열고 닫기 → backdrop 0', async () => {
  await go('/')
  await p.getByRole('button', { name: '메뉴 열기' }).click()
  await p.waitForTimeout(200)
  const opened = await p.locator('aside, nav[aria-label="주 메뉴"]').count()
  await p.getByRole('button', { name: '메뉴 닫기' }).click()
  await p.waitForTimeout(200)
  const backdrop = await p.locator('button[aria-label="메뉴 배경 닫기"]').count()
  if (!(opened >= 1 && backdrop === 0)) throw new Error(`opened=${opened} backdrop=${backdrop}`)
  return 'clean'
})

const failed = results.filter((r) => !r.ok)
console.log(`\n내부 E2E: ${results.length - failed.length}/${results.length} passed`)
const apiOnly = errs.filter((e) => / 404 .*:: \/api\//.test(e))
const other = errs.filter((e) => !apiOnly.includes(e))
if (apiOnly.length) console.log(`미리보기에 없는 서버 함수 404 ${apiOnly.length}건: ${[...new Set(apiOnly.map((e) => e.split(':: ')[1].split('?')[0]))].join(' · ')}`)
console.log(other.length ? `JS 오류 ${other.length}건:\n${[...new Set(other)].slice(0, 8).join('\n')}` : 'JS 오류 없음')
await b.close()
process.exit(failed.length ? 1 : 0)
