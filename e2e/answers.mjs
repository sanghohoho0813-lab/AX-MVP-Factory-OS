/**
 * qa:answers — D-1127 물으시면 하던 답(연습 모드 · 날짜 고정).
 *
 *   A1 업체 › 더보기 › 제안 · 돈 [물으시면 하던 답] → 물으신 말을 적으면 맞는 물음만 → 그 고객 이름으로 된 글 → 빈 자리를 채우라고 알림
 *   A2 [고쳐서 내 답으로 두기] → 저장 → 다음 고객에게는 그 고객 이름으로 · 글 복사
 *   A3 다른 고객의 이름이 든 글은 보내기 전에 알린다 · 고치기 · 지우기(한 번 더) · 되돌리기
 *   A4 카톡 대화를 붙여 넣으면 답하지 않은 물음에 하던 답 · 길게 답한 글은 내 답으로(앞 고객 이름은 자리로)
 *   A6 적던 글은 창을 닫아도 남는다(그 고객에게 보낼 글 · 내 답) · 카톡 창을 닫으면 같이 닫힌다(다음 고객 위에 앞 고객의 답 0) · 금액 · 날짜가 남으면 알린다
 *   A5 업체 없이(찾기 · 말로) · 적어 둔 답이 없는 물음 · 저장 실패하면 적은 글 그대로 · 390/1440 넘침 0 · 40px · JS 오류 0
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
const browser = await chromium.launch()
const errs = []
const open = async (phone) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date('2027-01-05T10:00:00+09:00') })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    const k = 'axmvp.v1.operations_clients'
    const names = { cli_hansol: '김한솔', cli_daum: '이다움' }
    localStorage.setItem(k, JSON.stringify(JSON.parse(localStorage.getItem(k)).map((c) => (names[c.id] ? { ...c, representativeName: names[c.id], contactName: names[c.id] } : c))))
  })
  return page
}
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const flat = (s) => String(s).replace(/\s+/g, ' ').trim()
const clip = (p) => p.evaluate(() => navigator.clipboard.readText())
const small = (loc) => loc.evaluate((el) => [...el.querySelectorAll('button, a, input, textarea')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height < 39.5 }).map((b) => `${b.textContent.trim().slice(0, 20)} ${Math.round(b.getBoundingClientRect().height)}`))
const view = (p) => p.getByTestId('answers-sheet').getAttribute('data-view')
const openFor = async (p, id) => {
  await p.goto(`${BASE}/ops/clients/${id}`, { waitUntil: 'networkidle' })
  await p.getByRole('button', { name: /더보기|더 보기/ }).first().click()
  await p.getByTestId('more-tab-deal').click()
  await p.getByTestId('more-answers').click()
  await p.getByTestId('answers-sheet').waitFor()
}
const say = async (p, path, text) => {
  await p.goto(BASE + path, { waitUntil: 'networkidle' })
  await p.getByTestId('home-ask').waitFor()
  const box = p.getByTestId('home-ask').getByRole('textbox').first()
  await box.fill(text)
  await p.getByTestId('home-ask-send').click()
}

for (const phone of [false, true]) {
  const w = phone ? 390 : 1440
  const p = await open(phone)
  /* ── A1 ── */
  await openFor(p, 'cli_hansol')
  await p.getByTestId('answers-starts').waitFor()
  check(`A1a 처음엔 자주 받는 물음 다섯 줄(${w})`, (await p.getByTestId('answers-start').count()) === 5 && (await p.getByTestId('answers-mine').count()) === 0, await p.getByTestId('answers-start').count())
  await shot(p, `a1-${w}`)
  check(`A1b 넘침 0 · 단추 40px(${w})`, (await over(p)) <= 0 && (await small(p.getByTestId('answers-sheet'))).length === 0, await small(p.getByTestId('answers-sheet')))
  await p.getByTestId('answers-find').fill('보통 며칠이면 되나요')
  check(`A1c 다르게 물어도 같은 물음만(${w})`, (await p.getByTestId('answers-start').count()) === 1 && /얼마나 걸려요/.test(await p.getByTestId('answers-start').innerText()), await p.getByTestId('answers-starts').innerText())
  await p.getByTestId('answers-start').click()
  const first = await p.getByTestId('answers-text').inputValue()
  check(`A1d 그 고객 이름으로 · 채울 자리를 알린다(${w})`, first.startsWith('김한솔 대표님, ') && /\[걸리는 기간\] 자리를 채운 뒤 보내세요/.test(flat(await p.getByTestId('answers-left').innerText())), first)
  await shot(p, `a1d-${w}`)
  await p.getByTestId('answers-text').fill(first.replace('[걸리는 기간]', '6주에서 8주'))
  check(`A1e 채우면 알림이 사라진다(${w})`, (await p.getByTestId('answers-left').count()) === 0)
  /* ── A2 ── */
  await p.getByTestId('answers-keep').click()
  const a = await p.getByTestId('answers-a').inputValue()
  check(`A2a 내 답에는 이름 대신 자리로(${w})`, a.startsWith('[대표님], ') && a.includes('6주에서 8주') && !/한솔/.test(a), a)
  await shot(p, `a2-${w}`)
  await p.getByTestId('answers-save').click()
  await p.getByTestId('answers-mine').waitFor()
  check(`A2b 저장하면 내 답이 먼저 · 그 처음 글은 빠진다(${w})`, (await p.getByTestId('answers-row').count()) === 1 && !/얼마나 걸려요/.test(await p.getByTestId('answers-starts').innerText()), await p.getByTestId('answers-sheet').innerText())
  await openFor(p, 'cli_daum')
  await p.getByTestId('answers-find').fill('언제쯤 끝나요?')
  await p.getByTestId('answers-row').click()
  await p.getByTestId('answers-copy').click()
  const got = await clip(p)
  const who = await p.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'cli_daum').representativeName)
  check(`A2c 다음 고객에게는 그 고객 이름으로 복사(${w})`, got.startsWith(`${who} 대표님, `) && got.includes('6주에서 8주'), got)
  /* ── A3 ── */
  await p.getByTestId('answers-text').fill(`${got}\n한솔테크도 그렇게 하셨습니다.`)
  check(`A3a 다른 고객 이름이 들면 알린다(${w})`, /한솔테크/.test(await p.getByTestId('answers-stranger').innerText().catch(() => '')), await p.getByTestId('answers-sheet').innerText())
  await p.getByTestId('answers-back').click()
  await p.getByTestId('answers-row').click()
  await p.getByTestId('answers-keep').click()
  check(`A3b 적어 둔 답을 그대로 고치기(${w})`, (await p.getByTestId('answers-a').inputValue()).startsWith('[대표님], '))
  await p.getByTestId('answers-remove').click()
  check(`A3c 지우기는 한 번 더(${w})`, (await view(p)) === 'edit' && /정말 지우기/.test(await p.getByTestId('answers-remove').innerText()))
  await p.getByTestId('answers-remove').click()
  await p.getByTestId('answers-starts').waitFor()
  check(`A3d 지워짐(${w})`, (await p.getByTestId('answers-row').count()) === 0)
  await p.getByRole('button', { name: '되돌리기' }).first().click()
  await p.getByTestId('answers-row').waitFor()
  check(`A3e 되돌리면 그대로(${w})`, /얼마나 걸려요/.test(await p.getByTestId('answers-row').innerText()))

  /* ── A4 카톡 ── */
  const kakao = async (text) => {
    await p.goto(`${BASE}/ops/clients/cli_hansol?kakao=1`, { waitUntil: 'networkidle' })
    await p.getByTestId('kakao-text').fill(text)
    await p.getByTestId('kakao-lines').waitFor()
  }
  const rep = await p.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((c) => c.id === 'cli_hansol').representativeName)
  await kakao(`2027년 1월 5일 화요일\n[${rep}] [오전 9:01] 안녕하세요\n[나상담] [오전 9:03] 네 안녕하세요\n[${rep}] [오전 9:05] 벤처인증 받는 데 얼마나 걸리나요?`)
  check(`A4a 답하지 않은 물음에 하던 답(${w})`, /하던 답 보기/.test(await p.getByTestId('kakao-ask').innerText().catch(() => '')), await p.getByTestId('kakao-sheet').innerText())
  await shot(p, `a4-${w}`)
  await p.getByTestId('kakao-ask-open').click()
  await p.getByTestId('answers-row').waitFor()
  check(`A4b 물으신 말이 이미 들어가 있다(${w})`, /얼마나 걸리나요/.test(await p.getByTestId('answers-find').inputValue()) && (await p.getByTestId('answers-row').count()) === 1)
  await shot(p, `a4b-${w}`)
  await p.keyboard.press('Escape')
  check(`A4c 닫으면 카톡 창은 그대로(${w})`, (await p.getByTestId('answers-sheet').count()) === 0 && (await p.getByTestId('kakao-sheet').isVisible()))
  await kakao(`2027년 1월 5일 화요일\n[${rep}] [오전 9:01] 비용이 얼마예요?\n[나상담] [오전 9:03] ${rep} 대표님, 비용은 하시는 일에 따라 다릅니다. 통화로 먼저 상황을 여쭙고 한 장으로 적어 드리겠습니다.\n[${rep}] [오전 9:05] 네 알겠습니다`)
  check(`A4d 길게 답한 글은 내 답으로 둘지(${w})`, /비용이 얼마예요/.test(await p.getByTestId('kakao-ask-keep').innerText().catch(() => '')), await p.getByTestId('kakao-sheet').innerText())
  await p.getByTestId('kakao-ask-keep-open').click()
  const keep = await p.getByTestId('answers-a').inputValue()
  check(`A4e 앞 고객 이름은 자리로(${w})`, keep.startsWith('[대표님], 비용은') && !keep.includes(rep) && (await p.getByTestId('answers-q').inputValue()) === '비용이 얼마예요?', keep)
  /* ── A6 적던 글 ── */
  await p.getByTestId('answers-a').fill(`${keep}\n착수금은 100만원이고 1월 20일까지입니다.`)
  check(`A6a 금액 · 날짜가 남으면 알린다(${w})`, /금액 · 날짜가 들어 있어요/.test(await p.getByTestId('answers-facts').innerText().catch(() => '')), await p.getByTestId('answers-sheet').innerText())
  await shot(p, `a6-${w}`)
  await p.keyboard.press('Escape')
  await p.getByTestId('kakao-ask-open').or(p.getByTestId('kakao-ask-keep-open')).first().click()
  await p.getByTestId('answers-back').click()
  check(`A6b 닫아도 적던 글이 남는다(${w})`, /적던 글 이어 쓰기 — 비용이 얼마예요/.test(await p.getByTestId('answers-draft').first().innerText().catch(() => '')), await p.getByTestId('answers-sheet').innerText())
  await p.getByTestId('answers-draft').first().click()
  check(`A6c 이어 쓰면 그 글 그대로(${w})`, (await p.getByTestId('answers-a').inputValue()).includes('착수금은 100만원'))
  await p.getByTestId('answers-a').fill(keep)
  /* ── A5 저장 실패 ── */
  await p.evaluate(() => { const s = Storage.prototype.setItem; window.__s = s; Storage.prototype.setItem = function (k, v) { if (String(k).includes('answers') && !String(k).includes('draft')) throw new DOMException('full', 'QuotaExceededError'); return s.call(this, k, v) } })
  await p.getByTestId('answers-save').click()
  await p.waitForTimeout(600)
  check(`A5a 저장 실패하면 적은 글 그대로(${w})`, (await view(p)) === 'edit' && (await p.getByTestId('answers-a').inputValue()) === keep, await p.getByTestId('answers-sheet').innerText())
  await p.evaluate(() => { Storage.prototype.setItem = window.__s })
  await p.getByTestId('answers-save').click()
  await p.getByTestId('answers-row').first().waitFor()
  check(`A5b 다시 누르면 저장(${w})`, (await p.getByTestId('answers-row').count()) === 2, await p.getByTestId('answers-row').count())
  await p.getByTestId('answers-row').first().click()
  const sent = await p.getByTestId('answers-text').inputValue()
  await p.getByTestId('answers-text').fill(`${sent}\n편하실 때 전화 주세요.`)
  await p.getByTestId('answers-back').click()
  await p.getByTestId('answers-row').first().click()
  check(`A6d 고친 보낼 글은 [뒤로] 뒤에도(${w})`, (await p.getByTestId('answers-text').inputValue()).endsWith('편하실 때 전화 주세요.'))
  await p.getByTestId('answers-reset').click()
  check(`A6e [고친 것 되돌리기](${w})`, (await p.getByTestId('answers-text').inputValue()) === sent && (await p.getByTestId('answers-reset').count()) === 0)
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await p.waitForTimeout(300)
  check(`A6f 카톡 창까지 닫으면 아무 창도 없다(${w})`, (await p.getByTestId('answers-sheet').count()) === 0 && (await p.getByTestId('kakao-sheet').count()) === 0)
  /* ── A5 업체 없이 ── */
  await p.goto(`${BASE}/?answers=1`, { waitUntil: 'networkidle' })
  await p.getByTestId('answers-find').fill('벤처인증 꼭 해야 하나요')
  check(`A5c 못 알아본 물음은 목록에서 고르거나 적어 두라고(${w})`, (await p.getByTestId('answers-start').count()) >= 3 && (await p.getByTestId('answers-row').count()) === 2 && /알아보지 못했어요/.test(await p.getByTestId('answers-none').innerText().catch(() => '')), await p.getByTestId('answers-sheet').innerText())
  await p.getByTestId('answers-new').click()
  check(`A5d 물음이 이미 적혀 있다(${w})`, (await p.getByTestId('answers-q').inputValue()) === '벤처인증 꼭 해야 하나요')
  await p.getByTestId('answers-back').click()
  await p.getByTestId('answers-find').fill('비용')
  await p.getByTestId('answers-row').first().click()
  check(`A5e 업체 없이 열면 '대표님'(${w})`, (await p.getByTestId('answers-text').inputValue()).startsWith('대표님, 비용은'))
  check(`A5f 넘침 0(${w})`, (await over(p)) <= 0)
  await say(p, '/', '하던 답 열어 줘')
  const opened = await p.getByTestId('answers-sheet').waitFor({ timeout: 8000 }).then(() => true, () => false)
  check(`A5g 말로 '하던 답 열어 줘'(${w})`, opened, p.url())
  await p.context().close()
}
check('J JS 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\n하던 답: 통과 ${pass} / 실패 ${fail}`)
process.exit(fail ? 1 : 0)
