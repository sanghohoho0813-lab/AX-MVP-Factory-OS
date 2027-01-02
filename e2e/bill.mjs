/**
 * qa:bill — D-1124 견적서 · 청구서 한 장(연습 모드 · 날짜 고정).
 *
 *   B1 제안이 있는 업체 › 더보기 [견적서 · 청구서] → 제안한 일이 그대로 · 부가세 고르기 → 종이(내 정보 빈 칸은 그 자리에서 한 번만) → 글 복사 · 그림 저장 → 반응 확인 할 일 한 줄
 *   B2 안 받은 돈 → 청구서(지난 돈만 켠 채) → [보냈어요] → 오늘 '보낼 안내' 에서 그 돈의 안내가 빠짐 → 되돌리기
 *   B3 제안도 받을 돈도 없는 업체는 직접 적기 · 부가세를 안 고르면 종이로 못 넘어감
 *   B4 수금 탭 · 보낼 안내 · 말('○○ 견적서 만들어 줘')로도 같은 창
 *   B5 저장이 실패해도 종이는 나감 · 390/1440 넘침 0 · 40px · JS 오류 0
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
  if (c) pass++
  else fail++
  console.log(c ? 'PASS ' : 'FAIL ', n, c || d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))
}
const K = 'axmvp.v1.operations_clients'
const J = 'axmvp.v1.ops_journal_entries'
const ID = 'cli_bill'
const browser = await chromium.launch()
const errs = []
const open = async (phone, more = {}) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date('2027-01-05T10:00:00+09:00') })
  await page.addInitScript(() => {
    window.__printed = 0
    window.print = () => (window.__printed += 1)
  })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(
    ([k, id, over]) => {
      const list = JSON.parse(localStorage.getItem(k))
      const h = list.find((c) => c.id === 'cli_hansol')
      list.unshift({ workspaceId: h.workspaceId, id, companyName: '(주)한빛정밀', contactName: '김한빛 대표', contactPhone: '010-4444-5555', businessNumber: '1234567891', status: 'active', services: {}, documents: {}, customDocuments: [], notes: [], fees: [], customFields: [], activity: [], createdAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z', ...over })
      localStorage.setItem(k, JSON.stringify(list))
    },
    [K, ID, more],
  )
  return page
}
const OFFER = { sales: { stage: 'm2', proposal: { packages: ['벤처기업 확인 준비', '월간 경영 자문'], feeManwon: 300, status: '제안 전', at: '2027-01-04', monthly: null, terms: '계약할 때 절반 · 마칠 때 절반, 부가세 별도', lines: [{ name: '벤처기업 확인 준비', scope: '사업계획서 점검 · 현장 실사 준비까지', fee: 300 }, { name: '월간 경영 자문', scope: '한 달에 한 번 방문', fee: 33, monthly: true }, { name: '특허 준비', scope: '', fee: 150, opt: true }] } } }
const OWED = { fees: [{ id: 'f1', label: '계약금', kind: 'deposit', amount: 1650000, status: 'unpaid', dueDate: '2027-01-02', createdAt: '2026-12-20T00:00:00Z' }, { id: 'f2', label: '잔금', kind: 'balance', amount: 1000000, status: 'unpaid', dueDate: '2027-04-30', createdAt: '2026-12-20T00:00:00Z' }] }
const rec = (p) => p.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i), [K, ID])
const todos = (p) => p.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k) ?? '[]').filter((e) => (e.clientId ?? e.client_id) === i && /반응 확인/.test(e.content ?? '')), [J, ID])
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const clip = (p) => p.evaluate(() => navigator.clipboard.readText())
const small = (loc) => loc.evaluate((el) => [...el.querySelectorAll('button, a, select, summary, input:not([type=checkbox])')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 39.5 && !b.closest('p') }).map((b) => `${b.innerText || b.getAttribute('aria-label')}:${Math.round(b.getBoundingClientRect().height)}`))
const line = (p, i) => p.getByTestId('bill-line').nth(i)
const openMore = async (p) => {
  await p.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await p.getByRole('button', { name: /더보기|더 보기/ }).first().click()
  await p.getByTestId('more-tab-deal').click()
  await p.getByTestId('more-bill').click()
  await p.getByTestId('bill-pick').waitFor()
}

for (const phone of [true, false]) {
  const w = phone ? 390 : 1440
  /* ── B1 견적서 ── */
  const page = await open(phone, OFFER)
  await openMore(page)
  const names = await page.getByTestId('bill-line').evaluateAll((els) => els.map((e) => `${e.dataset.on}|${e.innerText.replace(/\s+/g, ' ')}`))
  check(`B1a 받을 돈이 없으면 견적서부터 · 제안한 일 그대로 · 원하시면은 꺼 둔 채(${w})`, (await page.getByTestId('bill-pick').getAttribute('data-kind')) === 'quote' && names.length === 3 && names[0].startsWith('1|벤처기업 확인 준비') && names[1].includes('매달 330,000원') && names[2].startsWith('0|'), names)
  check(`B1b 비용 조건의 '부가세 별도' 를 읽어 먼저 켬 · 합계(${w})`, (await page.getByTestId('bill-vat-excl').getAttribute('aria-pressed')) === 'true' && /3,300,000원 · 매달 363,000원/.test(await page.getByTestId('bill-sum').innerText()), await page.getByTestId('bill-sum').innerText())
  check(`B1c 고르는 창 넘침 0 · 40px(${w})`, (await over(page)) <= 0 && !(await small(page.locator('[role=dialog]'))).length, await small(page.locator('[role=dialog]')))
  await shot(page, `b1-pick-${w}`)
  await page.getByTestId('bill-next').click()
  await page.getByTestId('bill-preview').waitFor()
  check(`B1d 내 정보 빈 칸을 그 자리에서(${w})`, (await page.getByTestId('bill-mine-company').count()) === 1 && (await page.getByTestId('bill-mine-bank').count()) === 0)
  await page.getByTestId('bill-mine-company').fill('미래성장컨설팅')
  await page.getByTestId('bill-mine-bizNo').fill('220-81-62517')
  await page.getByTestId('bill-mine-ceo').fill('홍길동')
  await page.getByTestId('bill-mine-save').click()
  await page.waitForFunction(() => decodeURIComponent(document.querySelector('[data-testid="bill-preview"]')?.src ?? '').includes('미래성장컨설팅'))
  const svg = decodeURIComponent(await page.getByTestId('bill-preview').getAttribute('src'))
  check(`B1e 종이: 받는 곳 · 내 정보 · 공급가액/부가세/합계 · 글자 금액 · '부가세 별도' 를 또 적지 않음(${w})`, /\(주\)한빛정밀/.test(svg) && /귀중/.test(svg) && /220-81-62517/.test(svg) && /삼백삼십만원정/.test(svg) && />300,000</.test(svg) && /2027년 2월 4일까지/.test(svg) && !/별도/.test(svg) && !/특허/.test(svg))
  check(`B1f 종이 창 넘침 0 · 40px(${w})`, (await over(page)) <= 0 && !(await small(page.locator('[role=dialog]'))).length, await small(page.locator('[role=dialog]')))
  await page.waitForTimeout(500)
  await shot(page, `b1-paper-${w}`)
  check(`B1g 아직 아무것도 안 했으면 기록 0(${w})`, (await todos(page)).length === 0 && !(await rec(page)).activity.some((a) => a.text.includes('견적서')))
  await page.getByTestId('bill-copy').click()
  await page.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).activity.some((a) => a.text.startsWith('견적서')), [K, ID])
  const t = await clip(page)
  check(`B1h 글 복사 — 부르는 말 · 금액 · 유효 기간(${w})`, t.startsWith('안녕하세요, 김한빛 대표님.') && t.includes('1. 벤처기업 확인 준비') && t.includes('3,300,000원 (부가세 포함)') && t.includes('유효합니다'), t)
  await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k) ?? '[]').some((e) => /영업 제안 반응 확인/.test(e.content ?? '')), J)
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId('bill-image').click()])
  const png = readFileSync(await d.path())
  check(`B1i 그림 저장 — 진짜 PNG · A4 두 배(${w})`, png.subarray(1, 4).toString() === 'PNG' && png.readUInt32BE(16) === 1588 && png.readUInt32BE(20) === 2246, [d.suggestedFilename(), png.length])
  await page.getByTestId('bill-print').click()
  await page.waitForFunction(() => window.__printed === 1)
  await page.waitForTimeout(300)
  check(`B1j 세 번 뽑아도 반응 확인 할 일 · 활동 기록은 한 줄씩(${w})`, (await todos(page)).length === 1 && (await rec(page)).activity.filter((a) => a.text.startsWith('견적서')).length === 1, [await todos(page), (await rec(page)).activity])
  check(`B1k 인쇄 종이에는 종이만(${w})`, (await page.evaluate(() => document.querySelectorAll('body > .print-solo').length)) === 1)
  await page.context().close()

  /* ── B2 청구서 ── */
  const p2 = await open(phone, { ...OFFER, ...OWED })
  await p2.goto(`${BASE}/ops/clients/${ID}?tab=fees`, { waitUntil: 'networkidle' })
  await p2.getByTestId('fees-bill').click()
  await p2.getByTestId('bill-pick').waitFor()
  const owed = await p2.getByTestId('bill-line').evaluateAll((els) => els.map((e) => `${e.dataset.on}|${e.innerText.replace(/\s+/g, ' ')}`))
  check(`B2a 수금 탭에서 열면 지난 돈이 있어 청구서부터 · 지난 것만 켠 채(${w})`, (await p2.getByTestId('bill-pick').getAttribute('data-kind')) === 'bill' && owed.length === 2 && /^1\|계약금.*3일 지남/.test(owed[0]) && owed[1].startsWith('0|잔금'), owed)
  check(`B2b 부가세를 모르면 고르기 전에는 못 넘어감(${w})`, (await p2.getByTestId('bill-next').isDisabled()) && /부가세를 골라/.test(await p2.getByTestId('bill-next').innerText()), await p2.getByTestId('bill-next').innerText())
  await p2.getByTestId('bill-vat-incl').click()
  await shot(p2, `b2-pick-${w}`)
  await p2.getByTestId('bill-next').click()
  await p2.getByTestId('bill-mine-bank').fill('기업은행 123-456789-01-011 홍길동')
  await p2.getByTestId('bill-mine-save').click()
  await p2.waitForFunction(() => decodeURIComponent(document.querySelector('[data-testid="bill-preview"]')?.src ?? '').includes('123-456789'))
  const bill = decodeURIComponent(await p2.getByTestId('bill-preview').getAttribute('src'))
  check(`B2c 청구서 — 계좌 · 공급가액 1,500,000 · 며칠 지났는지는 종이에 없음(${w})`, /청구일/.test(bill) && /1,500,000/.test(bill) && /일백육십오만원정/.test(bill) && !/지남/.test(bill))
  await shot(p2, `b2-paper-${w}`)
  await p2.getByTestId('bill-sent').click()
  await p2.waitForFunction(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).notices?.['fee:f1'] === '2027-01-05', [K, ID])
  check(`B2d [보냈어요] → 그 돈의 입금 안내도 보낸 것으로 · 할 일은 안 만듦(${w})`, (await todos(p2)).length === 0 && !(await rec(p2)).notices?.['fee:f2'], (await rec(p2)).notices)
  await p2.getByRole('button', { name: '되돌리기' }).first().click()
  await p2.waitForFunction(([k, i]) => !JSON.parse(localStorage.getItem(k)).find((c) => c.id === i).notices?.['fee:f1'], [K, ID])
  check(`B2e 되돌리기 → 안 보낸 것으로(${w})`, true)
  // 다시 열면 지난번에 고른 부가세
  await p2.goto(`${BASE}/ops/clients/${ID}?bill=bill`, { waitUntil: 'networkidle' })
  await p2.getByTestId('bill-pick').waitFor()
  check(`B2f 다음에는 지난번에 고른 부가세가 켜져 있음 · 주소 값은 지움(${w})`, (await p2.getByTestId('bill-vat-incl').getAttribute('aria-pressed')) === 'true' && !p2.url().includes('bill='), p2.url())
  await p2.keyboard.press('Escape')
  // 오늘 › 보낼 안내
  await p2.goto(BASE + '/', { waitUntil: 'networkidle' })
  const chip = p2.getByRole('button', { name: /보낼 안내/ }).first()
  if (await chip.count()) {
    await chip.click()
    const r = p2.locator('[data-testid="notice-row"]', { hasText: '한빛정밀' }).first()
    await r.getByText(/문구 보기|보낼 글|글 보기/).first().click().catch(() => undefined)
    check(`B4a 보낼 안내의 입금 안내에서도(${w})`, (await p2.getByTestId('notice-bill').count()) >= 1, await p2.locator('[role=dialog]').innerText().catch(() => ''))
  } else check(`B4a 보낼 안내의 입금 안내에서도(${w})`, false, '보낼 안내 단추 없음')
  await p2.context().close()

  /* ── B3 직접 적기 · B5 저장 실패 ── */
  const p3 = await open(phone, { status: 'waiting', sales: { stage: 'lead' } })
  await openMore(p3)
  check(`B3a 제안도 받을 돈도 없으면 바로 적는 칸(${w})`, (await p3.getByTestId('bill-name').count()) === 1 && (await p3.getByTestId('bill-next').isDisabled()))
  await p3.getByTestId('bill-name').fill('경영 진단')
  await p3.getByTestId('bill-won').fill('150만')
  await p3.getByTestId('bill-won').blur()
  await p3.getByTestId('bill-vat-none').click()
  await p3.evaluate((k) => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, v) {
      if (key === k) throw new Error('QuotaExceededError')
      return set.call(this, key, v)
    }
  }, K)
  await p3.getByTestId('bill-next').click()
  await p3.getByTestId('bill-preview').waitFor()
  const own = decodeURIComponent(await p3.getByTestId('bill-preview').getAttribute('src'))
  check(`B3b 직접 적은 견적 · 부가세를 안 나누면 부가세 칸이 없음(${w})`, /경영 진단/.test(own) && /일백오십만원정/.test(own) && !/부가세/.test(own))
  await p3.getByTestId('bill-copy').click()
  await p3.waitForTimeout(600)
  check(`B5a 기록을 저장하지 못해도 글은 복사됨(${w})`, /경영 진단/.test(await clip(p3)))
  await p3.context().close()

  /* ── B4 말로 ── */
  const p4 = await open(phone, { ...OFFER, ...OWED })
  await p4.goto(BASE + '/', { waitUntil: 'networkidle' })
  const ask = p4.locator('[data-testid="home-ask"] textarea, [data-testid="home-ask-input"]').first()
  await ask.fill('한빛정밀 견적서 만들어 줘')
  await ask.press('Enter')
  const said = await p4.getByTestId('bill-pick').waitFor({ timeout: 15000 }).then(() => true, () => false)
  check(`B4b 말 '한빛정밀 견적서 만들어 줘' → 견적서 창(${w})`, said && (await p4.getByTestId('bill-pick').getAttribute('data-kind')) === 'quote', p4.url())
  await p4.context().close()
}
check('오류 0', errs.length === 0, errs)
/* B6 창을 연 뒤에 입금된 돈 · 돈마다 적어 둔 부가세 · 계약까지 끝난 제안 */
{
  const DUE = { fees: [
    { id: 'f1', label: '계약금', kind: 'deposit', amount: 1100000, status: 'unpaid', dueDate: '2027-01-02', invoiceVat: 'incl', createdAt: '2026-12-20T00:00:00Z' },
    { id: 'f2', label: '중도금', kind: 'deposit', amount: 1000000, status: 'unpaid', dueDate: '2027-01-04', createdAt: '2026-12-20T00:00:00Z' },
    { id: 'f3', label: '잔금', kind: 'deposit', amount: 500000, status: 'unpaid', dueDate: '2027-01-05', createdAt: '2026-12-20T00:00:00Z' },
  ], sales: { stage: 'contracted', proposal: { packages: ['벤처기업 확인 준비'], feeManwon: 260, status: '계약 완료', at: '2026-12-20', monthly: null, terms: '', lines: [{ name: '벤처기업 확인 준비', scope: '', fee: 260 }] } } }
  const p = await open(true, DUE)
  await p.goto(`${BASE}/ops/clients/${ID}?bill=quote`, { waitUntil: 'domcontentloaded' })
  await p.getByTestId('bill-pick').waitFor({ timeout: 15000 })
  check('B6 계약까지 끝난 제안의 금액이 새 견적으로 나오지 않는다', (await p.getByTestId('bill-line').count()) === 0 || !(await p.getByTestId('bill-lines').innerText()).includes('벤처기업'), await p.getByTestId('bill-lines').innerText())
  await p.getByTestId('bill-kind-bill').click()
  await p.getByTestId('bill-vat-excl').click()
  check('B6 부가세를 적어 둔 돈은 그대로 — 나머지만 고른 대로', (await p.getByTestId('bill-vat-own').innerText()).includes('그대로 따라요') && (await p.getByTestId('bill-sum').innerText()).includes('2,750,000'), [await p.getByTestId('bill-vat-own').innerText(), await p.getByTestId('bill-sum').innerText()])
  await shot(p, 'b6-mixed-390')
  // 다른 기기에서 중도금을 입금 확인했다
  await p.evaluate(([k, id]) => {
    const list = JSON.parse(localStorage.getItem(k))
    const c = list.find((x) => x.id === id)
    c.fees = c.fees.map((f) => (f.id === 'f2' ? { ...f, status: 'received', receivedAt: '2027-01-05' } : f))
    c.updatedAt = '2027-01-05T02:30:00.000Z'
    localStorage.setItem(k, JSON.stringify(list))
  }, [K, ID])
  await p.getByTestId('bill-next').click()
  await p.getByTestId('bill-note-change').waitFor({ timeout: 8000 }).catch(() => null)
  check('B6 그 사이 입금된 돈은 빼고 알린다', (await p.getByTestId('bill-note-change').count()) === 1 && (await p.getByTestId('bill-note-change').innerText()).includes('중도금은 그 사이 입금되어 뺐어요') && !(await p.getByTestId('bill-lines').innerText()).includes('중도금'), await p.getByTestId('bill-pick').innerText())
  await shot(p, 'b6-paid-390')
  await p.getByTestId('bill-next').click()
  await p.getByTestId('bill-total').waitFor({ timeout: 8000 })
  check('B6 종이에는 남은 돈만', (await p.getByTestId('bill-total').innerText()).includes('1,650,000'), await p.getByTestId('bill-total').innerText())
  // 비용 조건 글이 고른 부가세와 반대면 — 말없이 지우지 않고 맞추게
  await p.getByTestId('bill-back').click()
  await p.getByTestId('bill-vat-clear').click()
  await p.getByTestId('bill-vat-incl').click()
  await p.getByTestId('bill-terms').fill('부가세 별도')
  const off = await p.getByTestId('bill-next').isDisabled()
  check('B7 조건 글은 별도인데 포함으로 나누면 막고 알린다', off && (await p.getByTestId('bill-vat-clash').innerText()).includes("'부가세 별도' 라고 적혀 있어요"), await p.getByTestId('bill-next').innerText())
  await shot(p, 'b7-clash-390')
  await p.getByTestId('bill-vat-follow').click()
  check('B7 [적힌 대로 고르기] → 맞춰지고 갈 수 있다', (await p.getByTestId('bill-vat-clash').count()) === 0 && (await p.getByTestId('bill-vat-excl').getAttribute('aria-pressed')) === 'true' && !(await p.getByTestId('bill-next').isDisabled()))
  await p.context().close()
}

console.log(`\nbill: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
