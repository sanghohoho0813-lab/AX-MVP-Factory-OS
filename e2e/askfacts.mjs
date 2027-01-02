/**
 * qa:askfacts — D-1123 회사 정보 여쭙기(연습 모드 · 날짜 고정).
 *
 *   F1 이름 · 전화만 아는 업체 › 더보기 [회사 정보 여쭙기] → 모르는 것만 · 보낼 글 → 글 복사 → [보냈어요](업체 기록 · 되돌리기)
 *   F2 다시 열면 답장 칸 → 답장을 그대로 붙여 넣으면 번호마다 나눔(또렷한 것만 켬 · 헷갈리는 것은 까닭과 함께 끔) → 저장 → 칸 · 업무 일기 · 이제 볼 수 있는 것 → 되돌리기
 *   F3 사흘 뒤 확인할 것 '답장이 왔나요?' → 그 창 · 회사 기본 정보 · 오늘 · 미팅 준비 · 말로도 같은 창
 *   F4 전화로 들은 답 직접 적기 · 서류로 확인된 값은 그대로 · 주민등록번호 · 비밀번호는 남지 않음
 *   F5 저장 실패하면 적은 것 그대로 · 390/1440 넘침 0 · 40px · JS 오류 0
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
const J = 'axmvp.v1.ops_journal_entries'
const ID = 'cli_blank'
const browser = await chromium.launch()
const errs = []
const open = async (day, phone = false, over = {}) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date(`${day}T10:00:00+09:00`) })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(
    ([k, id, more]) => {
      const list = JSON.parse(localStorage.getItem(k))
      const h = list.find((c) => c.id === 'cli_hansol')
      list.unshift({ workspaceId: h.workspaceId, id, companyName: '새봄푸드', contactName: '이새봄 대표', contactPhone: '010-4444-5555', status: 'waiting', services: {}, documents: {}, sales: { stage: 'lead' }, createdAt: '2027-01-04T01:00:00.000Z', updatedAt: '2027-01-04T01:00:00.000Z', ...more })
      localStorage.setItem(k, JSON.stringify(list))
    },
    [K, ID, over],
  )
  return page
}
const rec = (p) => p.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === i), [K, ID])
const notes = (p) => p.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k) ?? '[]').filter((e) => (e.clientId ?? e.client_id) === i), [J, ID])
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const flat = (s) => String(s).replace(/\s+/g, ' ').trim()
const clip = (p) => p.evaluate(() => navigator.clipboard.readText())
const small = (loc) => loc.evaluate((el) => [...el.querySelectorAll('button, a, select, input:not([type=checkbox]), textarea, label')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 39.5 }).map((b) => `${b.textContent.trim().slice(0, 20)}:${Math.round(b.getBoundingClientRect().height)}`))
const until = (p, fn) => p.waitForFunction(([k, i, f]) => new Function('r', `return ${f}`)(JSON.parse(localStorage.getItem(k)).find((c) => c.id === i)), [K, ID, fn], { timeout: 8000 })
const row = (p, key) => p.locator(`[data-testid="facts-row"][data-key="${key}"]`)
const openMore = async (p) => {
  await p.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  await p.getByRole('button', { name: /더보기|더 보기/ }).first().click()
  await p.getByTestId('more-tab-send').click()
  await p.getByTestId('more-facts').click()
}
const REPLY = `안녕하세요 이새봄입니다~
1. 123-81-45675
2. 2021.5.17
3. 충북 청주시 흥덕구 오송읍
4. 떡이랑 한과 만들어요
5. 직원은 저 포함 7명이에요
6. 18억 정도요
7. 없어요`

for (const phone of [false, true]) {
  const w = phone ? 390 : 1440
  /* ── F1 ── */
  const page = await open('2027-01-05', phone)
  await openMore(page)
  await page.getByTestId('facts-ask-view').waitFor()
  const first = await page.getByTestId('facts-ask').evaluateAll((els) => els.map((e) => `${e.dataset.key}:${e.dataset.on}`))
  check(`F1a 모르는 것만 일곱 가지까지 켜 둔 채 · 나머지는 접힘(${w})`, first.length === 7 && first.every((x) => x.endsWith(':1')), first)
  check(`F1b 창 넘침 0 · 단추 40px(${w})`, (await over(page)) <= 0 && !(await small(page.locator('[role=dialog]'))).length, await small(page.locator('[role=dialog]')))
  await shot(page, `f1-ask-${w}`)
  await page.getByTestId('facts-more').click()
  await page.locator('[data-testid="facts-ask"][data-key="tax"]').click()
  check(`F1c 더 여쭐 것에서 하나 켜기(${w})`, (await page.locator('[data-testid="facts-ask"][data-key="tax"]').getAttribute('data-on')) === '1')
  await page.locator('[data-testid="facts-ask"][data-key="tax"]').click()
  await page.getByTestId('facts-letter-open').click()
  const letter = await page.getByTestId('facts-letter').innerText()
  check(`F1d 보낼 글: 번호 일곱 · 부르는 말 · 등록증 한 장이면 앞쪽은 안 적어도 됨 · 판정 이야기 0(${w})`, /안녕하세요, 이새봄 대표님/.test(letter) && /\n7\. /.test(letter) && !/\n8\. /.test(letter) && /사업자등록증 사진을 보내 주시면 1 ~ 4번은/.test(letter) && !/판정|모듈|예상|가능성/.test(letter), letter)
  await shot(page, `f1-letter-${w}`)
  await page.getByTestId('facts-copy').click()
  check(`F1e [글 복사] = 보이는 글 · 복사만으로 보냈다고 적지 않음(${w})`, flat(await clip(page)) === flat(letter) && !Object.keys((await rec(page)).notices ?? {}).length, await clip(page))
  await page.getByTestId('facts-sent').click()
  await until(page, `Object.keys(r.notices ?? {}).some((k) => k.startsWith('facts:2027-01-05@'))`)
  const key = Object.keys((await rec(page)).notices)[0]
  check(`F1f [보냈어요] → 무엇을 몇 번으로 여쭸는지 남음(${w})`, key === 'facts:2027-01-05@biz+start+where+what+staff+sales+rights', key)
  await page.getByRole('button', { name: '되돌리기' }).last().click()
  await until(page, `!Object.keys(r.notices ?? {}).length`)
  check(`F1g 되돌리기 → 안 보낸 것으로(${w})`, true)
  await page.waitForTimeout(300)
  await openMore(page)
  await page.getByTestId('facts-sent').click()
  await until(page, `Object.keys(r.notices ?? {}).length === 1`)

  /* ── F2 ── */
  await page.clock.setSystemTime(new Date('2027-01-06T10:00:00+09:00'))
  await openMore(page)
  await page.getByTestId('facts-reply-view').waitFor()
  check(`F2a 보낸 뒤에는 답장 칸부터(${w})`, /1\/5에 여쭌 7가지의 답장/.test(await page.getByTestId('facts-reply-view').innerText()), await page.getByTestId('facts-reply-view').innerText())
  await page.getByTestId('facts-reply').fill(REPLY)
  await page.getByTestId('facts-split').click()
  await page.getByTestId('facts-rows').waitFor()
  const rows = Object.fromEntries(await page.getByTestId('facts-row').evaluateAll((els) => els.map((e) => [e.dataset.key, `${e.dataset.on}|${e.dataset.value}`])))
  check(
    `F2b 번호마다 나뉨 — 또렷한 것은 켬 · '저 포함 7명' 은 6명으로 읽고 끔(${w})`,
    rows.start === '1|2021-05-17' && rows.where?.startsWith('1|충북 청주시') && rows.what === '1|떡이랑 한과 제조' && rows.staff === '0|6명' && rows.sales === '1|1800000000|2026' && rows.rights === '1|없음',
    rows,
  )
  check(`F2c 끈 까닭이 보임(${w})`, /대표님까지 7명/.test(await row(page, 'staff').getByTestId('facts-note').innerText()))
  check(`F2d 답장 창 넘침 0 · 40px(${w})`, (await over(page)) <= 0 && !(await small(page.locator('[role=dialog]'))).length, await small(page.locator('[role=dialog]')))
  await shot(page, `f2-rows-${w}`)
  await row(page, 'staff').locator('input[type=checkbox]').check()
  // 새로 고쳐도 붙여 넣은 답장은 남는다
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /더보기|더 보기/ }).first().click()
  await page.getByTestId('more-tab-send').click()
  await page.getByTestId('more-facts').click()
  check(`F2e 새로 고쳐도 붙여 넣은 답장이 남아 있음(${w})`, (await page.getByTestId('facts-reply').inputValue()) === REPLY)
  await page.getByTestId('facts-split').click()
  await row(page, 'staff').locator('input[type=checkbox]').check()
  await page.getByTestId('facts-save').click()
  await page.getByTestId('facts-done').waitFor()
  const r = await rec(page)
  const val = (k) => JSON.stringify(r[k] ?? '')
  check(
    `F2f 저장 → 그 칸마다(개업일 · 주소 · 하는 일 · 직원 수 · 지난해 매출)(${w})`,
    r.establishedAt === '2021-05-17' && /흥덕구/.test(r.businessAddress) && /한과/.test(r.industry) && /6명/.test(r.employeeCount) && /1800000000|18억/.test(JSON.stringify(r)) && r.decided?.[`got:${key}`]?.a === 'yes',
    [val('establishedAt'), val('businessAddress'), val('industry'), val('employeeCount'), val('decided')],
  )
  const memo = (await notes(page)).find((n) => JSON.stringify(n).includes('facts:reply'))
  check(`F2g 답장은 업무 일기에도 한 줄(${w})`, !!memo && /떡이랑 한과 만들어요/.test(memo.content), memo)
  const done = await page.getByTestId('facts-done').innerText()
  check(`F2h 이제 볼 수 있는 것이 나옴 · 없다고 하신 인증을 '아직 모르는 것' 이라고 하지 않음(${w})`, (await page.getByTestId('facts-opened').locator('li').count()) >= 1 && !/인증 · 특허/.test(done), done)
  await shot(page, `f2-done-${w}`)
  await page.getByRole('button', { name: '되돌리기' }).last().click()
  await until(page, `!r.establishedAt && !(r.decided ?? {})['got:${key}']`)
  check(`F2i 되돌리기 → 칸 · 일기 모두 그 전으로(${w})`, !(await notes(page)).some((n) => JSON.stringify(n).includes('facts:reply')), await notes(page))

  /* ── F3 ── */
  await page.clock.setSystemTime(new Date('2027-01-09T10:00:00+09:00'))
  await page.goto(`${BASE}/ops/decide`, { waitUntil: 'networkidle' })
  const ask = page.locator('li, article, div').filter({ hasText: '새봄푸드' }).filter({ hasText: /답장/ }).last()
  await ask.waitFor({ timeout: 8000 })
  check(`F3a 사흘 지나도 답장을 안 넣었으면 확인할 것에(${w})`, true)
  await shot(page, `f3-decide-${w}`)
  await page.goto(`${BASE}/ops/clients/${ID}?facts=1`, { waitUntil: 'networkidle' })
  await page.getByTestId('facts-reply-view').waitFor()
  check(`F3b 주소(오늘 · 확인할 것 · 말)로 열어도 같은 창 · 주소 값은 지움(${w})`, !page.url().includes('facts='), page.url())
  await page.keyboard.press('Escape')

  /* ── F4 ── */
  await openMore(page)
  await page.getByTestId('facts-reply').fill('')
  await page.getByTestId('facts-by-hand').click()
  await row(page, 'staff').getByTestId('facts-said').fill('4명')
  await row(page, 'rights').getByTestId('facts-said').fill('벤처 있고 비밀번호는 abcd1234!')
  check(`F4a 전화로 들은 답을 적으면 그 자리에서 읽어 켜짐(${w})`, (await row(page, 'staff').getAttribute('data-value')) === '4명' && (await row(page, 'staff').getAttribute('data-on')) === '1')
  await shot(page, `f4-hand-${w}`)
  await page.keyboard.press('Escape')
  await openMore(page)
  check(`F4d 창을 닫았다 열어도 직접 적은 답이 그대로(${w})`, (await row(page, 'staff').getByTestId('facts-said').inputValue()) === '4명' && (await row(page, 'staff').getAttribute('data-on')) === '1')
  await page.getByTestId('facts-save').click()
  await page.getByTestId('facts-done').waitFor()
  const by = (await notes(page)).find((n) => JSON.stringify(n).includes('facts:reply'))
  check(`F4b 비밀번호는 일기에도 남지 않음(${w})`, !!by && !/abcd1234/.test(by.content) && !/abcd1234/.test(JSON.stringify(await rec(page))), by)
  check(`F4c 아직 모르는 것은 처음 번호 그대로 다시 여쭐 글로(${w})`, await (async () => { await page.getByTestId('facts-left-copy').click(); await page.waitForTimeout(200); const t = await clip(page); return /\n1\. 사업자등록번호/.test(t) && /\n6\. /.test(t) && !/\n5\. /.test(t) && /지난번에 여쭌/.test(t) })(), await clip(page))
  // 남은 것을 다시 여쭤 보냈다 → 그 답장의 번호는 처음 그대로 읽힌다
  await page.getByTestId('facts-left-sent').click()
  await until(page, `(r.decided ?? {})['got:facts:2027-01-05@biz+start+where+what+staff+sales+rights']?.a === 'no'`)
  await openMore(page)
  await page.getByTestId('facts-reply').fill('2. 2019.3.2\n4. 금속가공\n내일 전화 주세요')
  await page.getByTestId('facts-split').click()
  check(`F4e 다시 여쭌 답장도 처음 번호대로 · 맺음말은 답에 안 붙음(${w})`, (await row(page, 'start').getAttribute('data-value')) === '2019-03-02' && (await row(page, 'what').getAttribute('data-value')) === '금속가공' && (await row(page, 'what').getAttribute('data-on')) === '1', await page.getByTestId('facts-rows').innerText())
  await shot(page, `f4-again-${w}`)
  await page.context().close()

  /* 서류로 확인된 값 · 여는 곳 */
  const p2 = await open('2027-01-05', phone, { nextAction: '1차 미팅', nextActionDueDate: '2027-01-07', nextActionTime: '14:00' })
  await p2.goto(`${BASE}/ops/clients/${ID}`, { waitUntil: 'networkidle' })
  const fold = p2.getByRole('button', { name: /회사 기본 정보/ }).first()
  if (await fold.count()) await fold.scrollIntoViewIfNeeded()
  if (!(await p2.getByTestId('company-ask').count()) && (await fold.count())) await fold.click()
  check(`F3c 회사 기본 정보에 '아직 모르는 것 n가지'(${w})`, /아직 모르는 것 6가지/.test(await p2.getByTestId('company-blank').innerText().catch(() => '')), await p2.getByTestId('company-blank').innerText().catch(() => '없음'))
  await p2.goto(`${BASE}/sales/meeting?client=${ID}`, { waitUntil: 'networkidle' })
  const meet = p2.getByTestId('meeting-ask')
  const found = await meet.waitFor({ timeout: 6000 }).then(() => true, () => false)
  check(`F3d 미팅 준비에서도(${w})`, found, p2.url())
  if (found) {
    await meet.click()
    await p2.getByTestId('facts-letter-open').click()
    check(`F3e 만나기로 한 날이 있으면 그날 전에 여쭙는 글(${w})`, /1월 7일\(목\)에 뵙기 전에/.test(await p2.getByTestId('facts-letter').innerText()), await p2.getByTestId('facts-letter').innerText())
    await shot(p2, `f3-meeting-${w}`)
    await p2.keyboard.press('Escape')
  }
  /* ── F5 ── */
  await openMore(p2)
  await p2.getByTestId('facts-to-reply').click()
  await p2.getByTestId('facts-reply').fill('1. 잘 모르겠어요\n2. 2020년 3월 2일\n5. 8명')
  await p2.getByTestId('facts-split').click()
  await p2.evaluate(() => { const s = Storage.prototype.setItem; window.__s = s; Storage.prototype.setItem = function (k, v) { if (String(k).includes('operations_clients')) throw new DOMException('full', 'QuotaExceededError'); return s.call(this, k, v) } })
  await p2.getByTestId('facts-save').click()
  await p2.waitForTimeout(800)
  check(`F5a 저장하지 못하면 창 · 적은 답이 그대로(${w})`, (await p2.getByTestId('facts-rows').count()) === 1 && /2020년/.test(await p2.getByTestId('facts-reply').inputValue()))
  await p2.evaluate(() => { Storage.prototype.setItem = window.__s })
  await p2.getByTestId('facts-save').click()
  await p2.getByTestId('facts-done').waitFor()
  check(`F5b 다시 누르면 한 번만 저장(일기 한 줄)(${w})`, (await notes(p2)).filter((n) => JSON.stringify(n).includes('facts:reply')).length === 1 && (await rec(p2)).employeeCount === '8명', [(await rec(p2)).employeeCount, (await notes(p2)).length])
  await p2.context().close()

  /* 오늘 · 말 */
  const p3 = await open('2027-01-05', phone, { establishedAt: '2021-05-17', businessAddress: '충북 청주시 흥덕구', industry: '떡 제조', employeeCount: '', services: {}, factMeta: { establishedAt: { status: 'confirmed', source: 'registration', asOf: '', confirmedAt: '2027-01-04', updatedAt: '2027-01-04' } } })
  await p3.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const home = p3.getByTestId('home-ask-input').or(p3.locator('textarea').first()).first()
  await home.click().catch(() => {})
  await p3.locator('textarea').first().fill('새봄푸드 회사 정보 여쭤볼 글 줘')
  await p3.keyboard.press('Enter')
  await p3.getByTestId('facts-ask-view').waitFor({ timeout: 8000 })
  const only = await p3.getByTestId('facts-ask').evaluateAll((els) => els.map((e) => e.dataset.key))
  check(`F3f 말로 열기 · 이미 아는 것(개업일 · 주소 · 하는 일)은 묻지 않음(${w})`, !only.includes('start') && !only.includes('where') && !only.includes('what') && only.includes('staff'), only)
  await p3.context().close()
}
check('오류 0', errs.length === 0, errs)
console.log(`\naskfacts: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail ? 1 : 0)
