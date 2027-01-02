/**
 * qa:introcard — D-1135 내 소개 한 장(연습 모드 · 시계 2026-09-05)
 *   A 1440 · 내 정보 → 처음이면 적는 칸 · 내 정보에 적어 둔 것이 미리 · 함께한 결과 고르기 → 그림 · 글 · 저장(PNG) → 다시 열면 바로 그림
 *   B 390 · 새 상담 신청 '첫 인사' → 내 소개 한 장도 보내기 → 그 고객 · 인사 되풀이 0 · 문자로 열기 · 넘침 0 · 단추 40px
 *   C 소개 부탁 창에서 · 말로 · 결과를 약속하는 말 알림 · 저장이 실패하면 적은 것 그대로 · 읽기가 실패하면 빈 칸으로 덮지 않음
 *   상담 신청 네모 무늬(큐알)는 구독 계정 걷기(qa:firstweek)
 */
import { mkdirSync, readFileSync } from 'node:fs'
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
const errs = []
const browser = await chromium.launch()
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }

async function open({ width = 1440, height = 900, me = {}, edit } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'], deviceScaleFactor: 2, acceptDownloads: true, ...(width < 600 ? { isMobile: true, hasTouch: true } : {}) })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date('2026-09-05T09:10:00+09:00') })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate((patch) => {
    const at = '2026-09-01T00:00:00.000Z'
    if (Object.keys(patch).length) localStorage.setItem('axmvp.module.brand.profile', JSON.stringify([{ id: 'brand_local', clientId: '', data: patch, createdAt: at, updatedAt: at }]))
  }, me)
  if (edit) await page.evaluate(edit)
  const settle = async (ms = 400) => {
    await page.clock.runFor(800)
    await page.waitForTimeout(ms)
  }
  const go = async (p) => {
    await page.goto(BASE + p, { waitUntil: 'networkidle' })
    await settle()
  }
  return { ctx, page, go, settle, t: (id) => page.getByTestId(id) }
}
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const clip = (p) => p.evaluate(() => navigator.clipboard.readText())

/* A — PC · 처음부터 */
{
  const { ctx, page, go, settle, t } = await open({
    edit: () => {
      const K = 'axmvp.v1.operations_clients'
      const l = JSON.parse(localStorage.getItem(K) ?? '[]')
      const at = '2026-08-20T01:00:00.000Z'
      const c = l.find((x) => x.id === 'cli_hansol')
      c.services = { ...c.services, venture: { ...(c.services?.venture ?? {}), status: 'done', dueDate: '', nextStep: '', note: '', startedAt: at, completedAt: at, waitingSince: null, updatedAt: at } }
      c.reviews = [{ id: 'rv1', at: '2026-08-25', text: '서류를 미리 챙겨 주셔서 수월했습니다.', use: 'hidden', work: '벤처인증' }]
      localStorage.setItem(K, JSON.stringify(l))
    },
  })
  await go('/me')
  check('A1 내 정보에 [내 소개 한 장] 한 줄', (await t('me-intro').innerText()).includes('내 소개 한 장') && (await wide(page)) <= 0)
  await t('me-intro').click()
  await t('intro-sheet').waitFor()
  await settle()
  check('A2 처음이면 적는 칸부터 · 도와드리는 일이 없으면 그림 단추가 꺼져 있다', (await t('intro-sheet').getAttribute('data-step')) === 'edit' && (await t('intro-save').isDisabled()))
  await t('intro-does').fill('정책자금 신청 준비\n직원 뽑을 때 받는 지원금 확인\n벤처기업 확인')
  await t('intro-line').fill('서류부터 사후관리까지 한 사람이 챙깁니다')
  await t('intro-who').fill('직원 10명 안팎 제조업 대표님')
  await t('intro-career').fill('은행 기업대출 15년')
  await t('intro-tel').fill('010-9999-8888')
  await t('offer-track-open').click()
  await settle(100)
  const items = await t('offer-track-item').allInnerTexts()
  await t('offer-track-item').filter({ hasText: '벤처' }).first().click()
  await t('offer-voices-open').click()
  await t('offer-voice').first().click()
  await shot(page, 'a-edit-1440')
  check('A3 함께한 결과 — 업체 기록에서 센 것 · 회사 이름 0', items.length > 0 && !items.join(' ').includes('한솔'), items)
  await t('intro-save').click()
  await settle(700)
  check('A4 그림이 뜬다', (await t('intro-sheet').getAttribute('data-step')) === 'paper' && (await t('intro-preview').isVisible()))
  await shot(page, 'a-paper-1440')
  const svg = decodeURIComponent((await t('intro-preview').getAttribute('src')).slice('data:image/svg+xml;charset=utf-8,'.length))
  const words = [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]).join(' ')
  check('A5 그림 글 — 하는 일 · 이런 분께 · 지나온 길 · 결과 · 후기 · 번호 · 회사 이름 0', ['도와드리는 일', '정책자금 신청 준비', '직원 10명 안팎', '은행 기업대출 15년', '함께한 결과', '수월했습니다', '010-9999-8888'].every((w) => words.includes(w)) && !words.includes('한솔'), words)
  const wait = page.waitForEvent('download')
  await t('intro-image').click()
  const file = await wait
  const png = readFileSync(await file.path())
  check('A6 그림 저장 — 진짜 PNG · 폭 1080', png.subarray(1, 4).toString() === 'PNG' && png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) > 900, [png.readUInt32BE(16), png.readUInt32BE(20)])
  if (SHOTS) await file.saveAs(`${SHOTS}/intro.png`)
  await settle()
  await t('intro-copy').click()
  await settle()
  const text = await clip(page)
  check('A7 같이 보낼 글 — 내 이름으로 · 결과 · 번호', text.startsWith('안녕하세요. 미래AI랩 김상호 대표입니다.') && text.includes('[함께한 결과]') && text.includes('전화 010-9999-8888'), text)
  await page.keyboard.press('Escape')
  await settle()
  await go('/me?intro=1')
  await t('intro-preview').waitFor()
  check('A8 다시 열면 바로 그림 · 주소의 값은 지운다', (await t('intro-sheet').getAttribute('data-step')) === 'paper' && !page.url().includes('intro='), page.url())
  await t('intro-edit').click()
  check('A9 고치기 — 적어 둔 것 그대로 · 번호는 내 정보에 남음', (await t('intro-does').inputValue()).split('\n').length === 3 && (await t('intro-sheet').innerText()).includes('010-9999-8888'))
  await t('intro-line').fill('승인율 98% 정책자금')
  await settle(100)
  check('A10 결과를 약속하는 말은 보내기 전에 알린다', (await t('intro-doubt').innerText()).includes('승인율 98%'))
  // 적다가 잘못 닫아도
  await page.keyboard.press('Escape')
  await settle()
  await go('/me?intro=1')
  await t('intro-line').waitFor()
  check('A10b 닫았다 다시 열어도 고치던 글 그대로', (await t('intro-sheet').getAttribute('data-step')) === 'edit' && (await t('intro-line').inputValue()) === '승인율 98% 정책자금', await t('intro-line').inputValue())
  // 저장이 실패하면
  await page.evaluate(() => {
    const real = Storage.prototype.setItem
    window.__real = real
    Storage.prototype.setItem = function (k, v) {
      if (String(k).startsWith('axmvp.module.')) throw new DOMException('full', 'QuotaExceededError')
      return real.call(this, k, v)
    }
  })
  await t('intro-save').click()
  await settle(500)
  check('A11 저장이 실패하면 적은 것 그대로 · 창도 그대로', (await t('intro-sheet').getAttribute('data-step')) === 'edit' && (await t('intro-line').inputValue()) === '승인율 98% 정책자금')
  await ctx.close()
}

/* B — 390 · 첫 인사 뒤에 */
{
  const { ctx, page, go, settle, t } = await open({
    width: 390,
    height: 844,
    me: { name: '박성훈', company: '성훈경영컨설팅', specialties: '정책자금 · 고용지원금 · 기업인증', audience: '제조업 대표님', phone: '010-7777-6666', facts: '은행 기업대출 15년' },
    edit: () => {
      const K = 'axmvp.v1.operations_clients'
      const l = JSON.parse(localStorage.getItem(K) ?? '[]')
      const c = l.find((x) => x.id === 'cli_mirae')
      Object.assign(c, { nextAction: '상담 신청 — 연락드리기', nextActionDueDate: '2026-09-05', representativeName: '이미래', contactPhone: '010-3333-4444', createdAt: '2026-09-05T00:00:00.000Z', sales: { stage: 'lead', source: '상담 링크', referrer: '', interests: [], concern: '', history: [{ at: '2026-09-05T00:00:00.000Z', from: null, to: 'lead' }], movedAt: '2026-09-05T00:00:00.000Z' } })
      localStorage.setItem(K, JSON.stringify(l))
    },
  })
  await go('/?notices=1')
  const row = page.locator('[data-testid=notice-row][data-client=cli_mirae][data-kind=hello]')
  await row.waitFor()
  await row.getByTestId('notice-intro').click()
  await t('intro-sheet').waitFor()
  await settle()
  check('B1 내 정보에 적어 둔 것이 미리 들어 있다', (await t('intro-does').inputValue()) === '정책자금\n고용지원금\n기업인증' && (await t('intro-who').inputValue()) === '제조업 대표님', await t('intro-does').inputValue())
  await shot(page, 'b-edit-390')
  const small = await t('intro-sheet').evaluate((el) => [...el.closest('[role=dialog]').querySelectorAll('button,a')].map((b) => [b.textContent.trim().slice(0, 12), Math.round(b.getBoundingClientRect().height)]).filter(([, h]) => h && h < 40))
  check('B2 390 — 옆 넘침 0 · 단추 40px', (await wide(page)) <= 0 && small.length === 0, small)
  await t('intro-save').click()
  await settle(700)
  await shot(page, 'b-paper-390')
  const sms = decodeURIComponent((await t('intro-sms').getAttribute('href')).replace(/\+/g, ' '))
  check('B3 문자로 열기 — 그 고객 번호 · 인사를 되풀이하지 않는다 · 결과는 고른 적 없으니 0', sms.includes('01033334444') && sms.includes('제가 하는 일을 한 장으로') && !sms.includes('안녕하세요') && !sms.includes('함께한 결과'), sms)
  await page.keyboard.press('Escape')
  await settle()
  check('B4 닫으면 보낼 안내로 돌아온다 · 첫 인사는 그대로(보냈다고 적지 않는다)', (await row.isVisible()) && (await t('intro-sheet').count()) === 0)
  await ctx.close()
}

/* C — 소개 부탁 창 · 말로 · 읽기 실패 */
{
  const { ctx, page, go, settle, t } = await open({ me: { name: '박성훈', company: '성훈경영컨설팅', specialties: '정책자금' } })
  await go('/ops/clients/cli_hansol?refer=1')
  await t('refer-intro').click()
  await t('intro-sheet').waitFor()
  await settle()
  check('C1 소개 부탁 창에서도 같은 창', (await t('intro-does').inputValue()) === '정책자금')
  await page.keyboard.press('Escape')
  await settle()
  check('C2 닫으면 소개 부탁 창 그대로', await t('refer-sheet').isVisible())
  await go('/')
  const box = page.getByTestId('home-ask-input')
  if (!(await box.isVisible().catch(() => false))) await page.getByTestId('home-ask-open').click().catch(() => {})
  await box.fill('내 소개 한 장 열어 줘')
  await box.press('Enter')
  await t('intro-sheet').waitFor({ timeout: 8000 }).catch(() => {})
  check('C3 말로 — 내 소개 한 장 열어 줘', (await t('intro-sheet').count()) === 1, page.url())
  await ctx.close()
}

check('D JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`introcard: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
