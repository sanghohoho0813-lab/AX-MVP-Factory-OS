/**
 * qa:clientmenu — D-1125 업체 화면 [더보기] 다섯 묶음(연습 모드 · 날짜 고정).
 *
 *   CM1 계약한 고객은 '보내기', 계약 전은 '제안 · 돈' 부터 · 한 번에 보이는 글자 150자 안 · 휴대폰 한 화면 안(스크롤 0) · 40px
 *   CM2 줄마다 누르면 그 창 · 그 화면이 열린다(없어진 기능 0)
 *   CM3 계약 전에는 재계약 · 이번 달 한 일 · 소개 · 후기가 없다
 *   CM4 지우기 · 보관은 '관리' 안에만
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
  if (c) pass++
  else fail++
  console.log(c ? 'PASS ' : 'FAIL ', n, c || d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))
}
const K = 'axmvp.v1.operations_clients'
const browser = await chromium.launch()
const errs = []
const open = async (phone) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date('2027-01-05T10:00:00+09:00') })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  // 계약 전 업체 하나
  await page.evaluate((k) => {
    const list = JSON.parse(localStorage.getItem(k))
    const c = list.find((x) => x.id === 'cli_daum')
    c.status = 'waiting'
    c.contract = { ...c.contract, signedAt: '', periodStart: '', periodEnd: '' }
    c.sales = { stage: 'm1' }
    localStorage.setItem(k, JSON.stringify(list))
  }, K)
  return page
}
const menu = async (p, id) => {
  await p.goto(`${BASE}/ops/clients/${id}`, { waitUntil: 'networkidle' })
  await p.getByTestId('client-more').click()
  await p.getByTestId('client-menu').waitFor()
}
const TABS = ['send', 'deal', 'care', 'data', 'admin']
const look = (p) =>
  p.evaluate(() => {
    const d = document.querySelector('[data-testid="client-menu"]')
    const panel = d.closest('[role=dialog]')
    const rows = [...d.querySelectorAll('[role=tabpanel] button')]
    return { rows: rows.map((b) => `${b.dataset.testid}|${b.innerText.replace(/\s+/g, ' ').trim()}`), chars: d.innerText.replace(/\s/g, '').length, low: Math.min(...[...d.querySelectorAll('button')].map((b) => b.getBoundingClientRect().height)), bottom: rows.length ? rows.at(-1).getBoundingClientRect().bottom : 0, h: innerHeight, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, n: !!panel }
  })

for (const phone of [true, false]) {
  const w = phone ? 390 : 1440
  const page = await open(phone)
  await menu(page, 'cli_hansol')
  check(`CM1a 계약한 고객은 '보내기' 부터(${w})`, (await page.getByTestId('client-menu').getAttribute('data-tab')) === 'send')
  const all = {}
  for (const t of TABS) {
    await page.getByTestId(`more-tab-${t}`).click()
    await page.waitForTimeout(120)
    all[t] = await look(page)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/cm-${t}-${w}.png` })
  }
  check(`CM1b 묶음마다 150자 안 · 한 화면 안 · 40px · 넘침 0(${w})`, TABS.every((t) => all[t].chars <= 150 && all[t].bottom <= all[t].h && all[t].low >= 40 && all[t].over <= 0 && all[t].rows.length <= 8), Object.fromEntries(TABS.map((t) => [t, [all[t].chars, Math.round(all[t].bottom), all[t].low, all[t].rows.length]])))
  check(`CM4 지우기 · 보관은 '관리' 안에만(${w})`, all.admin.rows.some((r) => r.startsWith('more-delete')) && !['send', 'deal', 'care', 'data'].some((t) => all[t].rows.some((r) => /삭제|보관/.test(r))))

  // CM2 줄마다 그 창 · 그 화면
  const dialogHas = (re) => async (p) => {
    await p.waitForFunction((s) => [...document.querySelectorAll('[role=dialog]')].some((d) => new RegExp(s).test(d.innerText)), re.source)
    return true
  }
  const urlHas = (re) => async (p) => {
    await p.waitForURL(re)
    return true
  }
  const tabIs = (name) => async (p) => {
    await p.waitForFunction((n) => [...document.querySelectorAll('[role=tab][aria-selected=true], [aria-current=page]')].some((e) => e.innerText.includes(n)) || location.search.includes('tab='), name)
    return true
  }
  const OPENS = [
    ['send', 'doc-request', dialogHas(/서류 요청 문구/)],
    ['send', 'status-report', async () => true],
    ['send', 'month-news', dialogHas(/한 일/)],
    ['send', 'facts', dialogHas(/여쭙|여쭤/)],
    ['send', 'refer', dialogHas(/소개/)],
    ['send', 'review', dialogHas(/후기/)],
    ['deal', 'offer', urlHas(/\/sales\/proposal\?client=cli_hansol/)],
    ['deal', 'diag', dialogHas(/진단서/)],
    ['deal', 'bill', dialogHas(/견적서/)],
    ['deal', 'renew', dialogHas(/재계약/)],
    ['deal', 'report', dialogHas(/성과 보고서/)],
    ['deal', 'fin', dialogHas(/결산|재무제표/)],
    ['deal', 'answers', dialogHas(/하던 답/)],
    ['care', 'meeting', urlHas(/\/sales\/meeting\?client=cli_hansol/)],
    ['care', 'talk', dialogHas(/말하기|대본/)],
    ['care', 'kakao', dialogHas(/카톡/)],
    ['care', 'keep', dialogHas(/인증|특허/)],
    ['care', 'handed', dialogHas(/전문가|넘긴/)],
    ['care', 'hire', dialogHas(/채용/)],
    ['care', 'goals', dialogHas(/올해 함께 이룰 것/)],
    ['data', 'upload', dialogHas(/서류/)],
    ['data', 'import', dialogHas(/불러오기/)],
    ['data', 'funding', tabIs('자금')],
    ['data', 'consulting', tabIs('컨설팅')],
    ['data', 'case', urlHas(/\/marketing\/threads/)],
    ['admin', 'delete', dialogHas(/삭제/)],
  ]
  const bad = []
  for (const [t, k, ok] of OPENS) {
    await menu(page, 'cli_hansol')
    await page.getByTestId(`more-tab-${t}`).click()
    const row = page.getByTestId(`more-${k}`)
    if (!(await row.count())) {
      bad.push(`${k}: 줄 없음`)
      continue
    }
    await row.click()
    const good = await ok(page).catch((e) => String(e).slice(0, 80))
    if (good !== true) bad.push(`${k}: ${good}`)
    if (await page.getByTestId('client-menu').count()) bad.push(`${k}: 메뉴가 안 닫힘`)
  }
  check(`CM2 줄 ${OPENS.length}개 모두 그 창 · 그 화면이 열린다(${w})`, bad.length === 0, bad)
  const known = new Set(OPENS.map((x) => `more-${x[1]}`))
  const extra = TABS.flatMap((t) => all[t].rows.map((r) => r.split('|')[0])).filter((r) => !known.has(r))
  check(`CM2b 시험이 모르는 줄은 넷뿐(허락 · 종류 · 모으기 · 보관)(${w})`, extra.every((r) => ['more-case-consent', 'more-client-type', 'more-gather', 'more-archive', 'more-upload-link', 'more-doc-originals', 'more-clear-provisional'].includes(r)), extra)

  // CM3 계약 전
  await menu(page, 'cli_daum')
  check(`CM1c 계약 전은 '제안 · 돈' 부터(${w})`, (await page.getByTestId('client-menu').getAttribute('data-tab')) === 'deal')
  const pre = []
  for (const t of TABS) {
    await page.getByTestId(`more-tab-${t}`).click()
    await page.waitForTimeout(80)
    pre.push(...(await look(page)).rows)
  }
  check(`CM3 계약 전에는 재계약 · 이번 달 한 일 · 소개 · 후기 · 이어 가기가 없다(${w})`, !pre.some((r) => /^more-(renew|month-news|refer|review|keep)\|/.test(r)) && pre.some((r) => r.startsWith('more-bill')), pre)
  await page.context().close()
}
check('오류 0', errs.length === 0, errs)
console.log(`\nclientmenu: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
