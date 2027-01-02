/**
 * qa:metletter — D-1134 만난 뒤 한 통(연습 모드)
 *   A PC · 지난 약속 [결과 남기기] → 했어요 → 바로 드릴 글 창 · 서류(언제까지) · 다음에 뵐 날 · 내부 말 0 · 고쳐서 복사 → [보냈어요] → 기록 · 되돌리기
 *   B 390 · [나중에] → 오늘 '보낼 안내' 에 남음 · 문자로 열기 · 넘침 0 · 단추 40px
 *   C 옮김 · 취소 · 다른 분과의 약속에는 안 뜸 · 저장이 실패하면 글 그대로 · 약속을 되돌리면 창도 닫힘
 *   D 세 번 이어서 [나중에] → 저절로는 안 뜸('보낼 안내' 에는 그대로) · 말로 '만난 뒤 보낼 글 줘'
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
    console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700))
  }
}
const CLIENTS = 'axmvp.v1.operations_clients'
const errs = []
const browser = await chromium.launch()
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }

async function open({ width = 1440, height = 900, day = '2026-09-05', edit } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'], deviceScaleFactor: 2, ...(width < 600 ? { isMobile: true, hasTouch: true } : {}) })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date(`${day}T09:10:00+09:00`) })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    localStorage.removeItem('axmvp.metLetter.later')
    const K = 'axmvp.v1.operations_clients'
    const l = JSON.parse(localStorage.getItem(K) ?? '[]')
    const at = '2026-08-30T01:00:00.000Z'
    const set = (id, p) => Object.assign(l.find((x) => x.id === id), p)
    set('cli_wooil', { nextAction: '중간 점검 방문 · 오후 2시', nextActionDueDate: '2026-09-04', representativeName: '정우일', contactPhone: '010-1111-2222' })
    set('cli_mirae', { nextAction: '1차 미팅 · 오전 10시', nextActionDueDate: '2026-09-04', representativeName: '이미래', contactPhone: '010-3333-4444', sales: { stage: 'm1sched', source: '소개', referrer: '', interests: ['정책자금'], concern: '운전자금', expectedFee: 3000000, history: [{ at, from: null, to: 'lead' }, { at, from: 'lead', to: 'm1sched' }], movedAt: at } })
    localStorage.setItem(K, JSON.stringify(l))
  })
  if (edit) await page.evaluate(edit.fn, edit.arg)
  const settle = async (ms = 300) => {
    await page.clock.runFor(600)
    await page.waitForTimeout(ms)
  }
  const go = async (p) => {
    await page.goto(BASE + p, { waitUntil: 'networkidle' })
    await settle()
  }
  const one = (id) => page.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k)).find((x) => x.id === i), [CLIENTS, id])
  /** 업체 화면에서 약속 결과 창을 열어 저장 */
  const result = async (id, outcome, memo = '') => {
    await go(`/ops/clients/${id}?appt=${outcome}`)
    await page.getByTestId('appt-sheet').waitFor()
    if (outcome === 'moved') await page.getByTestId('appt-moved').getByRole('button', { name: '1주 뒤' }).click()
    if (memo) await page.getByTestId('appt-memo').fill(memo)
    await settle(100)
    await page.getByTestId('appt-save').click()
    await settle(500)
  }
  return { ctx, page, go, settle, one, result, letter: page.getByTestId('met-letter'), text: page.getByTestId('met-letter-text') }
}
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/* A — PC */
{
  const t = await open()
  const { page, one, settle, letter, text, result } = t
  await result('cli_wooil', 'done', '청년 2명 뽑는대요. 재무제표는 9월 11일까지 보내 주신대요. 9월 17일 오후 2시에 다시 방문하기로 했어요. 비용이 비싸다고 하심')
  await letter.waitFor({ timeout: 8000 })
  const v = await text.inputValue()
  check('A1 저장하자마자 드릴 글이 뜬다', /정우일 대표님/.test(v) && /어제 시간 내어 말씀 나눠 주셔서 감사합니다/.test(v), v)
  check('A2 보내 주시기로 한 서류와 그날', /\[보내 주시기로 하신 서류\]\n1\. (?:최근 )?재무제표 \(9월 11일\(금\)까지\)/.test(v), v)
  check('A3 다음에 뵐 날', /\[다음에 뵐 날\]\n9월 17일\(목\) 오후 2시 · 방문/.test(v), v)
  check('A4 금액 · 반응 · 적은 말 0', !/비싸|비용|만\s?원|메모|판정|예상/.test(v), v)
  await page.waitForTimeout(700)
  await shot(page, 'a-letter-1440')
  await text.fill(v.replace('궁금하신 점은', '오늘 보여 주신 공장 배치가 인상 깊었습니다.\n궁금하신 점은'))
  await page.getByTestId('met-letter-copy').click()
  await settle(200)
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  check('A5 고친 글 그대로 복사된다', /공장 배치가 인상 깊었습니다/.test(copied), copied)
  check('A6 복사하면 [보냈어요] 가 주 단추로', /bg-brand-600/.test((await page.getByTestId('met-letter-sent').getAttribute('class')) ?? ''))
  await page.getByTestId('met-letter-sent').dblclick()
  await settle(500)
  const r = await one('cli_wooil')
  check('A7 [보냈어요] → 그날 만남에 보낸 것으로 · 창 닫힘', r.notices?.['met:2026-09-04'] === '2026-09-05' && (await letter.count()) === 0, r.notices)
  check('A8 활동 기록 한 줄', r.activity.filter((a) => /고객에게 안내 보냄 — 어제 만남/.test(a.text)).length === 1, r.activity.slice(0, 3).map((a) => a.text))
  await page.getByRole('button', { name: '되돌리기' }).last().click()
  await settle(400)
  check('A9 [되돌리기] → 안 보낸 것으로', !(await one('cli_wooil')).notices?.['met:2026-09-04'])
  await t.go('/')
  await page.getByTestId('today-notices-open').click()
  await settle(400)
  const rows = await page.getByTestId('notice-row').allInnerTexts()
  const mine = rows.filter((x) => /우일산업/.test(x))
  check("A10 오늘 '보낼 안내' 에 한 줄 — 서류 재촉 따로 0", mine.length === 1 && /만난 뒤 인사/.test(mine[0]) && /서류 1가지 · 다음 9\/17/.test(mine[0]), mine)
  await t.ctx.close()
}

/* B — 390 */
{
  const t = await open({ width: 390, height: 844 })
  const { page, one, settle, letter, text, result } = t
  await result('cli_mirae', 'done', '정책자금에 관심 많으심. 다음 주 금요일 오전 11시에 2차 미팅')
  await letter.waitFor({ timeout: 8000 })
  const v = await text.inputValue()
  check('B1 1차 미팅 뒤에도 — 다음 미팅 날과 함께', /이미래 대표님/.test(v) && /9월 11일\(금\) 오전 11시/.test(v), v)
  await page.waitForTimeout(700)
  await shot(page, 'b-letter-390')
  check('B2 390 옆 넘침 0', (await wide(page)) <= 0, await wide(page))
  const small = await page.getByTestId('met-letter-foot').locator('button, a').evaluateAll((els) => els.map((e) => [e.textContent?.trim(), Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 40))
  check('B3 단추 40px 이상', small.length === 0, small)
  const href = (await page.getByTestId('met-letter-sms').getAttribute('href')) ?? ''
  check('B4 [문자로 열기] — 번호와 글이 채워진 채', /^sms:0?1?0?-?.*33334444|^sms:010-?3333-?4444/.test(href.replace(/%20/g, '')) && decodeURIComponent(href).includes('감사합니다'), href.slice(0, 80))
  await page.getByTestId('met-letter-later').click()
  await settle(300)
  check('B5 [나중에] → 닫히고 기록은 그대로', (await letter.count()) === 0 && !(await one('cli_mirae')).notices?.['met:2026-09-04'])
  await t.go('/')
  await page.getByTestId('today-notices-open').click()
  await settle(400)
  const row = page.getByTestId('notice-row').filter({ hasText: '미래' }).first()
  check("B6 오늘 '보낼 안내' 에 남아 있다", /만난 뒤 인사/.test(await row.innerText()), await row.innerText().catch(() => ''))
  await row.getByTestId('notice-sent').click()
  await settle(400)
  check('B7 거기서 [보냈어요] 를 눌러도 같은 기록', (await one('cli_mirae')).notices?.['met:2026-09-04'] === '2026-09-05')
  await t.ctx.close()
}

/* C — 안 뜨는 곳 · 저장 실패 · 되돌리기 */
{
  const t = await open({
    edit: {
      arg: null,
      fn: () => {
        const K = 'axmvp.v1.operations_clients'
        const l = JSON.parse(localStorage.getItem(K))
        Object.assign(l.find((x) => x.id === 'cli_hansol'), { nextAction: '세무사 미팅 · 오전 11시', nextActionDueDate: '2026-09-04' })
        localStorage.setItem(K, JSON.stringify(l))
      },
    },
  })
  const { page, settle, letter, text, result, one } = t
  await result('cli_mirae', 'moved')
  check('C1 옮긴 약속에는 안 뜬다', (await letter.count()) === 0)
  await result('cli_hansol', 'done', '자료 설명함')
  await settle(700)
  check('C2 세무사와 만난 것에는 안 뜬다', (await letter.count()) === 0)
  // 아는 말로만 된 이름이 아니면 물어본다 — 켜면 그때만
  await t.page.evaluate((k) => {
    const l = JSON.parse(localStorage.getItem(k))
    Object.assign(l.find((x) => x.id === 'cli_daum'), { nextAction: '부장님 미팅', nextActionDueDate: '2026-09-04', representativeName: '다오름' })
    localStorage.setItem(k, JSON.stringify(l))
  }, CLIENTS)
  await t.go('/ops/clients/cli_daum?appt=done')
  await t.page.getByTestId('appt-letter').waitFor()
  check('C2b 모르는 이름이면 켜는 칸이 꺼진 채 나온다', !(await t.page.getByTestId('appt-letter').isChecked()))
  await shot(t.page, 'c-ask-letter')
  await t.page.getByTestId('appt-letter').check()
  await t.page.getByTestId('appt-save').click()
  await t.settle(500)
  check('C2c 켜면 저장한 뒤 드릴 글이 뜬다', /시간 내어 말씀 나눠 주셔서 감사합니다/.test(await t.text.inputValue().catch(() => '')))
  await t.page.keyboard.press('Escape')
  await t.settle(200)
  await result('cli_wooil', 'done', '')
  await letter.waitFor({ timeout: 8000 })
  check('C3 적은 말이 없어도 감사 인사는 나온다', /감사합니다/.test(await text.inputValue()) && !/\[/.test(await text.inputValue()), await text.inputValue())
  await text.fill('고쳐 적은 글')
  await page.evaluate(() => {
    window.__set = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      if (String(k).includes('operations_clients')) throw new DOMException('full', 'QuotaExceededError')
      return window.__set.call(this, k, v)
    }
  })
  await page.getByTestId('met-letter-sent').click()
  await settle(500)
  check('C4 저장이 안 되면 창과 글은 그대로', (await letter.count()) === 1 && (await text.inputValue()) === '고쳐 적은 글')
  await page.evaluate(() => { Storage.prototype.setItem = window.__set })
  check('C5 다시 누를 수 있다', await page.getByTestId('met-letter-sent').isEnabled())
  await page.getByTestId('met-letter-sent').click()
  await settle(500)
  check('C6 다시 누르면 적힌다', (await one('cli_wooil')).notices?.['met:2026-09-04'] === '2026-09-05')
  await t.ctx.close()

  const u = await open()
  await u.result('cli_wooil', 'done', '')
  await u.letter.waitFor({ timeout: 8000 })
  await u.page.getByRole('button', { name: '되돌리기' }).last().click()
  await u.settle(500)
  check('C7 약속 결과를 되돌리면 드릴 글 창도 닫힌다', (await u.letter.count()) === 0 && /중간 점검 방문/.test((await u.one('cli_wooil')).nextAction), (await u.one('cli_wooil')).nextAction)
  await u.ctx.close()
}

/* D — 세 번 미루면 · 말로 */
{
  const t = await open({ edit: { arg: null, fn: () => localStorage.setItem('axmvp.metLetter.later', '2') } })
  const { page, settle, letter, result } = t
  await result('cli_wooil', 'done', '')
  await letter.waitFor({ timeout: 8000 })
  await page.getByTestId('met-letter-later').click()
  await settle(300)
  await result('cli_mirae', 'done', '')
  await settle(900)
  check('D1 세 번 이어서 미루면 저절로는 안 뜬다', (await letter.count()) === 0)
  await t.go('/')
  await page.getByTestId('today-notices-open').click()
  await settle(400)
  check("D2 그래도 '보낼 안내' 에는 두 곳 다", (await page.getByTestId('notice-row').filter({ hasText: '만난 뒤 인사' }).count()) === 2)
  await t.go(`/?ask=${encodeURIComponent('우일산업 만난 뒤 보낼 글 줘')}`)
  await settle(900)
  const said = await page.locator('main').innerText()
  check("D3 말로 '만난 뒤 보낼 글 줘' → 그 글 한 장", /시간 내어 말씀 나눠 주셔서 감사합니다/.test(said), said.slice(0, 400))
  await t.ctx.close()
}

check('E1 JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\nmetletter: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
