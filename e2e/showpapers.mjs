/**
 * qa:showpapers — D-1137 만나서 보여 드리기(연습 모드 · 날짜 고정 · 외부 발송 0).
 *
 *   A 계약한 고객의 미팅 준비 → '만나서 보여 드릴 것 n' → 고르기(재계약 제안서는 꺼 둔 채 · 금액이 든 것 표시) → 화면 가득 → 다음 · 이전 · 리모컨
 *     · 수수료 · 메모 · 나만 보기 · 다른 고객 이름 0 · 한 번 눌러서는 안 닫힘 · 뒤로 가기도 한 번에 안 닫힘 · 두 번이면 닫힘
 *   B 계약 전 고객 — 내 소개 · 맞춤 진단서 · 제안서
 *   C 창마다 [크게 보기] — 결산 비교(끈 줄은 빠진 채) · 성과 보고서 · 올해 목표
 *   D 같이 보는 동안 이 기기 알림을 띄우지 않는다
 *   E 390 · 820(태블릿) · 1440 넘침 0 · 단추 40px · JS 오류 0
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
  console.log(c ? 'PASS ' : 'FAIL ', n, c || d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700))
}
const K = 'axmvp.v1.operations_clients'
const browser = await chromium.launch()
const errs = []
const flat = (s) => s.replace(/\s+/g, ' ').trim()

async function open({ width = 1440, height = 900, id = 'cli_hansol', patch = {}, intro = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, permissions: ['notifications'], ...(width < 1000 ? { isMobile: true, hasTouch: true } : {}) })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await p.clock.install({ time: new Date('2027-02-10T10:00:00+09:00') })
  await p.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
  await p.evaluate(seedScript())
  await p.evaluate(
    ([k, i, over, me]) => {
      const list = JSON.parse(localStorage.getItem(k))
      Object.assign(list.find((c) => c.id === i), over, { updatedAt: '2027-02-09T00:00:00.000Z' })
      localStorage.setItem(k, JSON.stringify(list))
      if (me) localStorage.setItem('axmvp.module.brand.intro', JSON.stringify([{ id: 'intro_local', clientId: '', data: { line: '서류부터 사후관리까지 한 사람이 챙깁니다', does: ['정책자금 신청 준비'], who: '', career: [], track: [], voices: [], phone: true, link: true }, createdAt: '2027-01-02T00:00:00.000Z', updatedAt: '2027-01-02T00:00:00.000Z' }]))
    },
    [K, id, patch, intro],
  )
  return p
}
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const shot = async (p, n) => SHOTS && (await p.screenshot({ path: `${SHOTS}/${n}.png` }))
const t = (p, id) => p.getByTestId(id)
const title = async (p) => flat(await t(p, 'show-page').getAttribute('data-key'))
const at = (d) => `${d}T03:00:00.000Z`
const line = (id, label, value) => ({ id, label, value })
const SIGNED = {
  status: 'active',
  nextAction: '중간 점검 방문 · 오후 2시',
  nextActionDueDate: '2027-02-11',
  memo: '사모님이 결정권자 · 예산 민감',
  contract: { status: 'signed', signedAt: '2026-03-02', startsAt: '2026-03-02', endsAt: '2027-03-01', kind: 'service', renewal: { from: '2027-03-02', end: '2028-03-01', monthly: [], once: [{ id: 'o1', label: '정책자금 신청 준비', amount: 3000000 }], terms: '', done: ['벤처기업 확인'], next: ['법인세 신고 준비'], savedAt: '2027-02-05' } },
  services: { venture: { status: 'done', startedAt: at('2026-10-01'), completedAt: at('2026-12-15'), waitingSince: null, dueDate: '', nextStep: '', note: '', updatedAt: at('2026-12-15') } },
  yearGoals: [{ id: 'g1', year: 2027, kind: 'etc', text: '불량률 3%로 낮추기', status: 'open', at: at('2027-01-10') }],
  customFields: [line('y26', '결산 2026년', '매출 3,120,000,000원 · 영업이익 210,000,000원 · 당기순이익 150,000,000원 · 자산총계 1,980,000,000원 · 부채총계 900,000,000원'), line('y25', '결산 2025년', '매출 2,700,000,000원 · 영업이익 150,000,000원 · 당기순이익 98,000,000원 · 자산총계 1,700,000,000원 · 부채총계 880,000,000원')],
}

/* A — 계약한 고객 */
for (const [w, h] of [[390, 844], [820, 1180], [1440, 900]]) {
  const p = await open({ width: w, height: h, patch: SIGNED })
  await p.goto(`${BASE}/sales/meeting?client=cli_hansol`, { waitUntil: 'networkidle' })
  await t(p, 'meet-papers').waitFor()
  const row = flat(await t(p, 'meet-papers').innerText())
  check(`A1 미팅 준비에 '만나서 보여 드릴 것' 한 줄(${w})`, /^만나서 보여 드릴 것 \d/.test(row) && row.length <= 16, row)
  await t(p, 'meet-papers').click()
  const picks = await t(p, 'meet-paper').evaluateAll((l) => l.map((e) => [e.dataset.key, e.querySelector('input').checked, e.innerText.replace(/\s+/g, ' ')]))
  check(`A2 고르기 — 재계약 제안서는 꺼 둔 채 · 금액이 든 것 표시(${w})`, picks.some(([k, on, x]) => k === 'renew' && !on && /금액/.test(x)) && picks.filter(([k, on]) => ['report', 'fin', 'goals'].includes(k) && on).length === 3 && picks.some(([, , x]) => /2026년 결산 비교/.test(x)) && picks.some(([, , x]) => /2027년 함께 이룰 것/.test(x)), picks)
  await shot(p, `a-pick-${w}`)
  await t(p, 'meet-papers-start').click()
  await t(p, 'show-screen').waitFor()
  check(`A3 첫 장은 성과 보고서(${w})`, (await title(p)) === 'report', await title(p))
  await p.waitForTimeout(200)
  await shot(p, `a-report-${w}`)
  const seen = []
  const words = []
  for (;;) {
    seen.push(await title(p))
    words.push(flat(await t(p, 'show-screen').innerText()))
    const over = await t(p, 'show-body').evaluate((e) => e.scrollWidth - e.clientWidth)
    check(`A4 옆으로 안 넘친다 — ${seen.at(-1)}(${w})`, over <= 1, over)
    await shot(p, `a-${seen.at(-1)}-${w}`)
    if (await t(p, 'show-next').isDisabled()) break
    await t(p, 'show-next').click()
  }
  check(`A5 고른 차례대로 · 재계약 제안서는 안 나온다(${w})`, seen.join() === picks.filter(([, on]) => on).map(([k]) => k).join(), seen)
  const all = words.join(' ')
  check(`A6 수수료 · 메모 · 나만 보기 · 다른 고객 이름 0(${w})`, !/수수료|메모|나만|사모님|예산 민감|다움에너지|미래정밀|우일산업/.test(all), all.slice(0, 300))
  await p.keyboard.press('ArrowLeft')
  check(`A7 키보드로 이전 장(${w})`, (await title(p)) === seen.at(-2), await title(p))
  const small = await t(p, 'show-screen').evaluate((e) => [...e.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 40).map((b) => b.innerText))
  check(`A8 단추 40px 이상 · 넘침 0(${w})`, small.length === 0 && (await wide(p)) <= 0, small)
  await t(p, 'show-close').click()
  check(`A9 한 번 눌러서는 안 닫힌다(${w})`, (await t(p, 'show-screen').count()) === 1 && /한 번 더/.test(await t(p, 'show-close').innerText()))
  await p.clock.runFor(3200)
  await p.keyboard.press('Escape')
  check(`A10 시간이 지나면 다시 처음부터 · Esc 도 한 번에 안 닫힌다(${w})`, (await t(p, 'show-screen').count()) === 1)
  await p.keyboard.press('Escape')
  await p.waitForTimeout(100)
  check(`A10b 연달아 두 번 누른 것은 한 번으로 본다(${w})`, (await t(p, 'show-screen').count()) === 1)
  await p.clock.runFor(700)
  await p.keyboard.press('Escape')
  await p.waitForTimeout(150)
  check(`A11 두 번이면 닫히고 미팅 준비로(${w})`, (await t(p, 'show-screen').count()) === 0 && (await t(p, 'meet-papers').count()) === 1)
  await p.context().close()
}
{
  const p = await open({ width: 390, height: 844, patch: SIGNED })
  await p.goto(`${BASE}/ops/clients/cli_hansol`, { waitUntil: 'networkidle' })
  await p.goto(`${BASE}/sales/meeting?client=cli_hansol`, { waitUntil: 'networkidle' })
  await t(p, 'meet-papers').click()
  await t(p, 'meet-papers-start').click()
  await t(p, 'show-screen').waitFor()
  await p.evaluate(() => history.back())
  await p.waitForTimeout(400)
  check('A12 휴대폰 뒤로 가기 한 번에 안 닫힌다', (await t(p, 'show-screen').count()) === 1 && p.url().includes('/sales/meeting'), p.url())
  const z = await t(p, 'show-page').evaluate((e) => getComputedStyle(e).zoom)
  await t(p, 'show-bigger').click()
  check('A13 글자 크게', Number(await t(p, 'show-page').evaluate((e) => getComputedStyle(e).zoom)) > Number(z))
  // D 알림
  await p.evaluate(() => {
    window.__notes = []
    const N = window.Notification
    window.Notification = class extends N { constructor(a, b) { super(a, b); window.__notes.push(a) } }
  })
  await p.context().close()
}

/* B — 계약 전 */
{
  const p = await open({
    width: 820,
    height: 1180,
    id: 'cli_wooil',
    intro: true,
    patch: { status: 'waiting', representativeName: '정우일', nextAction: '1차 미팅 · 오후 2시', nextActionDueDate: '2027-02-11', sales: { stage: 'm1sched', source: '', referrer: '', interests: [], meetings: [], history: [], concern: '', movedAt: at('2027-02-01'), proposal: { title: '', status: '제안 준비', heard: ['정책자금'], lines: [{ name: '정책자금 신청 준비', scope: '서류 준비', fee: 300 }], terms: '', amount: 300, updatedAt: at('2027-02-05') } } },
  })
  await p.goto(`${BASE}/sales/meeting?client=cli_wooil`, { waitUntil: 'networkidle' })
  await t(p, 'meet-papers').waitFor()
  await t(p, 'meet-papers').click()
  const picks = await t(p, 'meet-paper').evaluateAll((l) => l.map((e) => [e.dataset.key, e.querySelector('input').checked, e.innerText.replace(/\s+/g, ' ')]))
  check('B1 계약 전 — 내 소개 · 제안서는 켠 채 · 제안드릴 것이 없는 진단서는 꺼 둔 채', JSON.stringify(picks.filter(([, on]) => on).map(([k]) => k)) === JSON.stringify(['intro', 'offer']) && picks.some(([k, , x]) => k === 'diagnosis' && /아직 제안드릴 것이 없어요/.test(x)), picks)
  await p.locator('[data-testid=meet-paper][data-key=diagnosis] input').check()
  await t(p, 'meet-papers-start').click()
  await t(p, 'show-screen').waitFor()
  await p.waitForTimeout(600)
  check('B2 내 소개 그림이 보인다', await t(p, 'show-page').locator('img').evaluate((i) => i.naturalWidth > 500))
  await shot(p, 'b-intro-820')
  await t(p, 'show-next').click()
  await shot(p, 'b-diagnosis-820')
  await t(p, 'show-next').click()
  const offer = flat(await t(p, 'show-page').innerText())
  check('B3 제안서 — 적은 일과 금액 그대로', /정책자금 신청 준비/.test(offer) && /300만|3,000,000/.test(offer), offer.slice(0, 300))
  await shot(p, 'b-offer-820')
  await p.context().close()
}

/* C — 창마다 [크게 보기] */
{
  const p = await open({ width: 1440, height: 900, patch: SIGNED })
  await p.goto(`${BASE}/ops/clients/cli_hansol?fin=1`, { waitUntil: 'networkidle' })
  await t(p, 'fin-sheet').waitFor()
  const first = await t(p, 'fin-sheet').getByRole('checkbox').first()
  const text = flat(await first.evaluate((e) => e.closest('label').innerText))
  await first.uncheck()
  await t(p, 'show-paper').click()
  await t(p, 'show-screen').waitFor()
  const body = flat(await t(p, 'show-page').innerText())
  check('C1 결산 비교 — 끈 줄은 빠진 채 그 종이 그대로', /결산 비교/.test(body) && !body.includes(text) && /3,120|31\.2억|31억/.test(body), [text, body.slice(0, 300)])
  check('C2 나만 보기는 안 나온다', !/나만/.test(flat(await t(p, 'show-screen').innerText())))
  await shot(p, 'c-fin-1440')
  await t(p, 'show-close').dblclick()
  check('C2b 톡톡 두 번 두드려도 안 닫힌다', (await t(p, 'show-screen').count()) === 1)
  await p.clock.runFor(700)
  await t(p, 'show-close').click()
  check('C3 닫으면 그 창 그대로', (await t(p, 'show-screen').count()) === 0 && (await t(p, 'fin-sheet').count()) === 1)
  await p.context().close()
}

/* D — 같이 보는 동안 알림 0 */
{
  const p = await open({ width: 1440, height: 900, patch: { ...SIGNED, nextAction: '중간 점검 방문 · 오전 10시 40분', nextActionDueDate: '2027-02-10' } })
  await p.addInitScript(() => {
    window.__notes = []
    const Real = window.Notification
    function Fake(a) { window.__notes.push(a) }
    Fake.permission = 'granted'
    Fake.requestPermission = async () => 'granted'
    window.Notification = Fake
    void Real
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true })
  })
  await p.evaluate(() => localStorage.setItem('axmvp.notify', JSON.stringify({ on: true })))
  await p.goto(`${BASE}/sales/meeting?client=cli_hansol`, { waitUntil: 'networkidle' })
  await p.clock.runFor(35_000)
  await p.waitForTimeout(300)
  const before = await p.evaluate(() => window.__notes.length)
  await t(p, 'meet-papers').click()
  await t(p, 'meet-papers-start').click()
  await t(p, 'show-screen').waitFor()
  await p.clock.fastForward(12 * 60_000)
  await p.clock.runFor(65_000)
  await p.waitForTimeout(300)
  const during = await p.evaluate(() => window.__notes.length)
  // 다른 탭의 알림도 같은 화면에 뜬다 — 이 기기 어느 탭에서든 보여 드리는 중인지 안다
  const other = await p.context().newPage()
  await other.addInitScript(() => {
    window.__notes = []
    function Fake(a) { window.__notes.push(a) }
    Fake.permission = 'granted'
    Fake.requestPermission = async () => 'granted'
    window.Notification = Fake
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true })
  })
  await other.goto(`${BASE}/help`, { waitUntil: 'networkidle' })
  await other.clock.runFor(35_000)
  await other.waitForTimeout(300)
  check('D0 다른 탭도 보여 드리는 동안에는 알림을 띄우지 않는다', (await other.evaluate(() => window.__notes.length)) === 0)
  await other.close()
  await t(p, 'show-close').click()
  await p.clock.runFor(700)
  await t(p, 'show-close').click()
  await p.clock.runFor(65_000)
  await p.waitForTimeout(400)
  const after = await p.evaluate(() => [...window.__notes])
  check('D1 같이 보는 동안에는 알림이 안 뜨고, 닫으면 뜬다', during === before && after.length > before, [before, during, after])
  await p.context().close()
}

/* E — 끊긴 자리 · 끝난 고객 */
{
  const p = await open({ width: 390, height: 844, patch: SIGNED })
  await p.goto(`${BASE}/sales/meeting?client=cli_hansol`, { waitUntil: 'networkidle' })
  await p.route(/\.js(\?|$)/, (r) => r.abort('internetdisconnected'))
  await p.context().setOffline(true)
  await t(p, 'meet-papers').click()
  await t(p, 'meet-papers-start').click()
  await p.waitForTimeout(700)
  const said = await t(p, 'meet-papers-fail').count()
  check('E1 화면을 받기 전에 끊기면 고르는 창에서 알린다(화면은 그대로)', said === 1 && (await t(p, 'meet-papers-pick').count()) === 1, await p.locator('body').innerText().then((x) => x.slice(0, 200)))
  await p.context().setOffline(false)
  await p.unroute(/\.js(\?|$)/)
  await t(p, 'meet-papers-start').click()
  await t(p, 'show-screen').waitFor({ timeout: 8000 }).catch(() => {})
  check('E2 다시 이어지면 그대로 열린다', (await t(p, 'show-screen').count()) === 1)
  await p.context().close()
}
{
  const p = await open({ width: 390, height: 844, patch: SIGNED })
  await p.goto(`${BASE}/sales/meeting?client=cli_hansol`, { waitUntil: 'networkidle' })
  // 화면이 다 뜬 뒤 미리 받아 둔다 — 미팅 자리에서 인터넷이 없어도 열린다
  await p.clock.runFor(3000)
  await p.waitForTimeout(2500)
  await p.context().setOffline(true)
  await t(p, 'meet-papers').click()
  await t(p, 'meet-papers-start').click()
  await t(p, 'show-screen').waitFor({ timeout: 4000 }).catch(() => {})
  check('E3 미리 받아 두었으면 끊긴 자리에서도 열린다', (await t(p, 'show-screen').count()) === 1)
  await p.keyboard.press('Control+k')
  await p.waitForTimeout(300)
  check('E4 보여 드리는 동안 찾기가 열리지 않는다', (await p.getByRole('dialog').count()) === 1, await p.getByRole('dialog').count())
  await p.context().close()
}

check('Z 화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nqa:showpapers — ${pass} pass · ${fail} fail`)
if (fail) process.exit(1)
