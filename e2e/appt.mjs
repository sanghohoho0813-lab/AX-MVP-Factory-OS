/**
 * qa:appt — D-1007 · D-1027 약속 결과 남기기(연습 모드 · 견본 자료 · AI 0 · 외부 발송 0).
 *
 *   지난 '다음 약속' 을 그 줄에서 한 번에 닫는다 — 오늘 · 업체 화면 · 일정 · 확인할 것 · 말 한 마디가 모두 같은 창 · 같은 저장.
 *   A 오늘(기존 고객 방문): 고르기 전엔 저장 못 함 → 했어요 + 들은 말 → 직원 수 · 청년 채용 · 다음 방문을 읽음 → 저장 두 번 눌러도 한 줄 → [되돌리기] 로 전부 그대로
 *   B 업체 화면(계약 전 1차 미팅): 들은 말은 미팅 기록 한 곳에 · 영업 단계 · 다음 미팅까지 → 되돌리기
 *   C 옮겼어요(날짜 꼭) · D 취소됐어요 · E 일정 · F 확인할 것 · G 말로(다녀왔어 · 취소됐어 · 미뤄졌어) → '방금 거 취소해 줘'
 *   H 하루 마무리 '결과 안 적은 약속' · I 창을 연 사이 약속이 바뀌면 덮지 않음 · J 저장 실패하면 적은 말이 남음 · K 자세히 적기 → 미팅 준비에 이어서
 *   L 아직 시각 전인 오늘 약속은 묻지 않음 · M 390 넘침 0 · 40px · N AI 비서에서 말해도 같은 창 · P 들은 말까지 한 번에 말하면 기록 판에서 약속도 닫음
 */
import { smsGood, smsOf } from './smsCheck.mjs'
import { chromium } from 'playwright'
import path from 'node:path'
import fs from 'node:fs'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.env.APPT_SHOTS ?? ''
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
const shot = async (page, name) => {
  if (!SHOTS) return
  fs.mkdirSync(SHOTS, { recursive: true })
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }).catch(() => {})
}
const flat = (s) => (s ?? '').replace(/\s+/g, ' ').trim()

const browser = await chromium.launch()

/* 가짜 받아 적기 — voicecmd 와 같은 흉내 */
const FAKE_SPEECH = `
  window.__sr = { current: null, on: () => !!(window.__sr.current && window.__sr.current._on) }
  class FakeSR {
    constructor() { this.onresult = null; this.onend = null; this.onerror = null; this.onspeechstart = null; this._r = []; this._on = false }
    start() { this._on = true; window.__sr.current = this }
    _end() { if (!this._on) return; this._on = false; setTimeout(() => this.onend && this.onend(), 0) }
    _emit() { const results = this._r.map((r) => Object.assign([{ transcript: r.t }], { isFinal: r.f })); this.onresult && this.onresult({ results, resultIndex: 0 }) }
    stop() { const last = this._r[this._r.length - 1]; if (last && !last.f) { last.f = true; this._emit() } this._end() }
    abort() { this._on = false }
    say(t, f) { this._r.push({ t, f }); this._emit() }
  }
  window.webkitSpeechRecognition = FakeSR
  window.SpeechRecognition = FakeSR
`

async function open({ w, h, touch = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', hasTouch: touch, isMobile: touch, deviceScaleFactor: SHOTS ? 2 : 1 })
  const page = await ctx.newPage()
  await page.addInitScript(FAKE_SPEECH)
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date('2026-09-05T09:10:00+09:00') })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate(() => {
    const K = 'axmvp.v1.operations_clients'
    const l = JSON.parse(localStorage.getItem(K) ?? '[]')
    const at = '2026-08-30T01:00:00.000Z'
    const set = (id, p) => Object.assign(l.find((x) => x.id === id), p)
    set('cli_wooil', { nextAction: '중간 점검 방문 · 오후 2시', nextActionDueDate: '2026-09-03', representativeName: '정우일', contactPhone: '010-1111-2222' })
    set('cli_mirae', { nextAction: '1차 미팅 · 오전 10시', nextActionDueDate: '2026-09-04', representativeName: '이미래', contactPhone: '010-3333-4444', sales: { stage: 'm1sched', source: '소개', referrer: '', interests: ['정책자금'], concern: '운전자금', expectedFee: 3000000, history: [{ at, from: null, to: 'lead' }, { at, from: 'lead', to: 'm1sched' }], movedAt: at } })
    localStorage.setItem(K, JSON.stringify(l))
  })
  const settle = async (ms = 300) => {
    await page.clock.runFor(600)
    await page.waitForTimeout(ms)
  }
  const go = async (p) => {
    await page.goto(BASE + p, { waitUntil: 'networkidle' })
    await settle()
  }
  const db = () =>
    page.evaluate(() => {
      const l = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients'))
      const j = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]')
      const f = (id) => {
        const r = l.find((x) => x.id === id)
        return { next: r.nextAction, due: r.nextActionDueDate, staff: r.employeeCount ?? '', stage: r.sales?.stage ?? '', meetings: (r.sales?.meetings ?? []).map((m) => m.text), activity: (r.activity ?? []).length }
      }
      return { wooil: f('cli_wooil'), mirae: f('cli_mirae'), journal: j.filter((e) => String(e.serviceKey ?? '').startsWith('appt:')).map((e) => ({ day: e.entryDate, text: e.content, client: e.clientId, type: e.entryType })) }
    })
  const pick = (o) => page.locator(`[data-testid=appt-outcome][data-outcome=${o}]`).click()
  const sheet = page.getByTestId('appt-sheet')
  const save = page.getByTestId('appt-save')
  const undo = async () => {
    await page.getByRole('button', { name: '되돌리기' }).first().click()
    await settle(400)
  }
  return { ctx, page, errors, go, settle, db, pick, sheet, save, undo }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const VISIT = '직원 32명으로 늘었고 청년 2명 뽑는대요. 9월 17일 오후 2시에 다시 방문하기로 했어요'

async function pcOne() {
  const t = await open({ w: 1440, h: 900 })
  const { page, go, settle, db, pick, sheet, save, undo } = t
  await go('/')
  const before = await db()
  const rows0 = await page.getByTestId('today-appt-result').count()
  // A
  const row = page.locator('li, div').filter({ has: page.getByTestId('today-appt-result') }).filter({ hasText: '우일산업' }).last()
  await row.getByTestId('today-appt-result').click()
  await sheet.waitFor()
  check('A1 오늘 지난 약속 줄 [결과 남기기] → 그 약속이 창 맨 위에', /중간 점검 방문.*9월 3일.*오후 2시.*2일 지남/.test(flat(await page.getByTestId('appt-what').innerText())), flat(await sheet.innerText()))
  check('A2 고르기 전에는 다른 칸이 없고 저장할 수 없다', (await save.isDisabled()) && (await page.getByTestId('appt-memo').count()) === 0)
  await pick('done')
  await page.getByTestId('appt-memo').fill(VISIT)
  await settle(100)
  const heard = flat(await page.getByTestId('appt-heard').locator('..').innerText().catch(() => ''))
  const read = flat(await page.getByTestId('appt-next-read').innerText().catch(() => ''))
  check('A3 들은 말에서 직원 수 · 청년 채용 · 다음 방문을 읽어 보여 준다', /직원 수 32명/.test(heard) && /청년/.test(heard) && /9월 17일.*오후 2시.*방문/.test(read), { heard, read })
  await shot(page, 'pc-done')
  await save.dblclick()
  await settle(500)
  const a = await db()
  check('A4 저장 한 번에 — 직원 수 · 다음 약속 · 업무 일기 한 줄(두 번 눌러도)', /32/.test(a.wooil.staff) && a.wooil.next === '방문 · 오후 2시' && a.wooil.due === '2026-09-17' && a.journal.length === 1 && a.journal[0].day === '2026-09-03' && a.journal[0].text.includes('직원 32명') && a.journal[0].client === 'cli_wooil', a)
  check('A5 끝난 약속은 오늘 줄에서 빠진다', (await page.getByTestId('today-appt-result').count()) === rows0 - 1)
  await undo()
  const u = await db()
  check('A6 [되돌리기] — 업체 칸 · 다음 약속 · 업무 일기가 모두 전 그대로', same(u.wooil, before.wooil) && u.journal.length === 0, u)
  await settle(300)
  check('A7 되돌리면 오늘 줄에 다시', (await page.getByTestId('today-appt-result').count()) === rows0)

  // C 옮겼어요
  await go('/ops/clients/cli_wooil?appt=moved')
  await sheet.waitFor()
  check('C1 날짜를 고르기 전에는 저장할 수 없다 · 주소 값은 지운다', (await save.isDisabled()) && !page.url().includes('appt='), page.url())
  await page.getByTestId('appt-moved').getByRole('button', { name: '1주 뒤' }).click()
  await save.click()
  await settle(400)
  const c = await db()
  check('C2 옮겼어요 — 날짜만 바뀌고 이름 · 시각 · 영업 단계는 그대로 · 했다고 적지 않는다', c.wooil.next === '중간 점검 방문 · 오후 2시' && c.wooil.due === '2026-09-12' && !c.journal.some((j) => /했어요/.test(j.text)), c)
  await undo()
  check('C3 되돌리기', same((await db()).wooil, before.wooil), await db())

  // D 취소
  await page.getByTestId('next-step-result').click()
  await pick('canceled')
  await save.click()
  await settle(400)
  const d = await db()
  check('D1 취소됐어요 — 약속을 비우고 했다고 적지 않는다', d.wooil.next === '' && d.wooil.due === '' && !d.journal.some((j) => /했어요/.test(j.text)), d)
  await undo()
  check('D2 되돌리기', same((await db()).wooil, before.wooil), await db())

  // I 창을 연 사이 다른 데서 약속이 바뀜
  await page.getByTestId('next-step-result').click()
  await pick('done')
  await page.getByTestId('appt-memo').fill('사이에 바뀐 약속 시험')
  await page.evaluate(() => {
    const K = 'axmvp.v1.operations_clients'
    const l = JSON.parse(localStorage.getItem(K))
    const r = l.find((x) => x.id === 'cli_wooil')
    Object.assign(r, { nextAction: '납품 현장 방문', nextActionDueDate: '2026-09-04', updatedAt: '2026-09-05T00:20:00.000Z' })
    localStorage.setItem(K, JSON.stringify(l))
  })
  await save.click()
  await settle(400)
  const i = await db()
  check('I1 그 사이 바뀐 약속은 덮지 않는다 — 저장 0 · 적은 말은 남는다', i.wooil.next === '납품 현장 방문' && i.journal.length === 0 && (await page.getByTestId('appt-memo').inputValue().catch(() => '')).includes('사이에 바뀐') && /납품 현장 방문/.test(await page.getByTestId('appt-what').innerText()), { i, sheet: flat(await sheet.innerText().catch(() => '')) })
  await save.click()
  await settle(400)
  const i2 = await db()
  check('I2 지금 약속이 맞으면 다시 눌러 저장 — 한 줄', i2.wooil.next === '' && i2.journal.length === 1 && i2.journal[0].text.includes('납품 현장 방문'), i2)
  check('T1 화면 오류 0(PC 1)', t.errors.length === 0, t.errors)
  await t.ctx.close()
}

async function pcTwo() {
  const t = await open({ w: 1440, h: 900 })
  const { page, go, settle, db, pick, sheet, save, undo } = t
  const before = await db()
  // B 계약 전 1차 미팅
  await go('/ops/clients/cli_mirae?appt=1')
  await sheet.waitFor()
  await pick('done')
  await page.getByTestId('appt-memo').fill('가지급금 정리가 필요하대요. 다음 주 목요일 오후 3시에 2차 미팅 하기로')
  await settle(100)
  check('B1 계약 전 미팅 — 어디에 남는지 · 단계 옮기기 · 다음 미팅', /미팅 기록에 남아요/.test(await sheet.innerText()) && /1차 미팅 완료로 옮기기/.test(flat(await sheet.innerText())) && /9월 10일.*오후 3시.*2차 미팅/.test(flat(await page.getByTestId('appt-next-read').innerText())), flat(await sheet.innerText()))
  await save.click()
  await settle(500)
  const b = await db()
  check('B2 미팅 기록 · 단계 · 다음 미팅이 한 번에 — 들은 말은 미팅 기록 한 곳에만', b.mirae.stage === 'm1done' && b.mirae.meetings.length === 1 && b.mirae.meetings[0].includes('가지급금') && b.mirae.due === '2026-09-10' && b.journal.length === 1 && !b.journal[0].text.includes('가지급금'), b)
  await undo()
  const bu = await db()
  check('B3 되돌리기 — 단계 · 미팅 기록 · 다음 약속 · 업무 일기 모두 전 그대로', same(bu.mirae, before.mirae) && bu.journal.length === 0, bu)

  // K 자세히 적기 → 미팅 준비
  await page.getByTestId('next-step-result').click()
  await pick('done')
  await page.getByTestId('appt-memo').fill('자세히 적을 메모입니다. 결산서 받기로 했어요')
  await page.getByTestId('appt-detail').click()
  await settle(700)
  const rec = page.getByTestId('meeting-recorder')
  check('K1 [자세히 적기] → 미팅 준비 기록 칸에 쓰던 말이 그대로', page.url().includes('/sales/') && (await rec.locator('textarea').first().inputValue().catch(() => '')).includes('자세히 적을 메모'), page.url())

  // J 저장 실패
  await go('/ops/clients/cli_wooil?appt=done')
  await page.getByTestId('appt-memo').fill('저장이 막힌 때 적은 말')
  await page.evaluate(() => {
    const real = Storage.prototype.setItem
    window.__real = real
    Storage.prototype.setItem = function (k, v) {
      if (String(k).includes('operations_clients')) throw new DOMException('full', 'QuotaExceededError')
      return real.call(this, k, v)
    }
  })
  await save.click()
  await settle(500)
  const j = await db()
  check('J1 업체 저장이 막히면 — 업무 일기만 남는 반쪽 저장 0 · 창과 적은 말이 그대로', j.wooil.next === before.wooil.next && j.journal.length === 0 && (await page.getByTestId('appt-memo').inputValue().catch(() => '')) === '저장이 막힌 때 적은 말', { j })
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__real
  })
  await save.click()
  await settle(500)
  check('J2 다시 누르면 저장 — 한 줄', (await db()).journal.length === 1, await db())

  // L 오늘 시각 전 · 지남
  await page.evaluate(() => {
    const K = 'axmvp.v1.operations_clients'
    const l = JSON.parse(localStorage.getItem(K))
    Object.assign(l.find((x) => x.id === 'cli_wooil'), { nextAction: '정기 방문 · 오후 4시', nextActionDueDate: '2026-09-05' })
    Object.assign(l.find((x) => x.id === 'cli_mirae'), { nextAction: '1차 미팅 · 오전 9시', nextActionDueDate: '2026-09-05' })
    localStorage.setItem(K, JSON.stringify(l))
  })
  await go('/ops/clients/cli_wooil')
  const early = await page.getByTestId('next-step-result').count()
  await go('/ops/clients/cli_mirae')
  check('L1 오늘 오후 4시 약속은 아직 묻지 않고 · 9시 약속은 9시 10분에 묻는다', early === 0 && (await page.getByTestId('next-step-result').count()) === 1, { early })
  check('T2 화면 오류 0(PC 2)', t.errors.length === 0, t.errors)
  await t.ctx.close()
}

async function pcThree() {
  const t = await open({ w: 1440, h: 900 })
  const { page, go, settle, db, sheet, save } = t
  const before = await db()
  const outcome = async () => page.locator('[data-testid=appt-outcome][aria-checked=true], [data-testid=appt-outcome][aria-pressed=true]').first().getAttribute('data-outcome').catch(() => null)
  const say = async (text) => {
    const box = page.getByTestId('home-ask-input').first()
    if (!(await box.isVisible().catch(() => false))) await page.getByTestId('home-ask').first().click()
    await box.fill(text)
    await box.press('Enter')
    await settle(900)
  }
  // G 말로
  await go('/')
  await say('우일산업 방문 다녀왔어')
  await sheet.waitFor({ timeout: 8000 }).catch(() => {}) // 처음 여는 창은 그때 받는다 — 기계가 바쁘면 1초를 넘는다
  check("G1 '우일산업 방문 다녀왔어' → 그 업체 결과 창 · 했어요", (await sheet.isVisible().catch(() => false)) && (await outcome()) === 'done' && page.url().includes('cli_wooil'), page.url())
  await page.getByTestId('appt-memo').fill('다음 달에 다시 보자고 하셨어요')
  await save.click()
  await settle(500)
  const saved = await db()
  await page.locator('aside a[href="/"]').first().click() // 새로 고치지 않고 오늘로
  await settle(500)
  await say('방금 거 취소해 줘')
  const undone = await db()
  check("G2 저장 뒤 '방금 거 취소해 줘' → 전 그대로", saved.journal.length === 1 && same(undone.wooil, before.wooil) && undone.journal.length === 0, { saved, undone })
  await go('/')
  await say('우일산업 방문 취소됐어')
  check("G3 '우일산업 방문 취소됐어' → 취소됐어요가 골라진 창(저절로 저장하지 않는다)", (await outcome()) === 'canceled' && same((await db()).wooil, before.wooil), page.url())
  await go('/')
  await say('우일산업 방문 다음 주 목요일 3시로 미뤄졌어')
  const mv = page.getByTestId('appt-moved')
  check("G4 '다음 주 목요일 3시로 미뤄졌어' → 옮긴 날짜 · 시각이 채워진 창", (await outcome()) === 'moved' && (await mv.locator('input[type=date]').inputValue()) === '2026-09-10' && /오후 3시/.test(await mv.getByTestId('next-step-time').inputValue()), { url: page.url(), t: flat(await sheet.innerText().catch(() => '')) })
  await page.keyboard.press('Escape')
  // H 하루 마무리
  await go('/')
  await say('오늘 마무리해 줘')
  const ans = flat(await page.getByTestId('home-ask').first().innerText())
  check("H1 하루 마무리 한 장 — '결과 안 적은 약속' 줄", /결과 안 적은 약속 \d건/.test(ans), ans)
  // E 일정
  await go('/ops/calendar')
  const cal = page.getByTestId('calendar-appt-result')
  if ((await cal.count()) === 0) await page.goto(BASE + '/ops/calendar?date=2026-09-03', { waitUntil: 'networkidle' }).then(() => settle())
  const calN = await cal.count()
  if (calN) await cal.first().click()
  await settle(300)
  check('E1 일정 [결과 남기기] → 같은 창', calN > 0 && (await sheet.isVisible().catch(() => false)), { calN })
  await page.keyboard.press('Escape')
  // F 확인할 것 — 7일 넘은 약속
  await page.evaluate(() => {
    const K = 'axmvp.v1.operations_clients'
    const l = JSON.parse(localStorage.getItem(K))
    Object.assign(l.find((x) => x.id === 'cli_wooil'), { nextActionDueDate: '2026-08-25' })
    localStorage.setItem(K, JSON.stringify(l))
  })
  await go('/ops/decide')
  const link = page.getByRole('link', { name: /이미 했어요/ }).first()
  if (!(await link.isVisible().catch(() => false))) {
    const tg = page.locator('[data-testid=decision][data-client=cli_wooil] [data-testid=decision-toggle]')
    for (let k = 0; k < (await tg.count()); k++) if (!(await link.isVisible().catch(() => false))) await tg.nth(k).click()
  }
  const linkOk = await link.isVisible().catch(() => false)
  if (linkOk) await link.click()
  await sheet.waitFor().catch(() => {})
  check('F1 확인할 것 → [이미 했어요 · 취소됐어요] → 같은 창', linkOk && (await sheet.isVisible().catch(() => false)), page.url())
  check('T3 화면 오류 0(PC 3)', t.errors.length === 0, t.errors)
  await t.ctx.close()
}

async function helper() {
  const t = await open({ w: 1440, h: 900 })
  const { page, go, settle, db, sheet } = t
  const before = await db()
  // N AI 비서에서도 같은 말 · 같은 창
  await go('/assistant')
  await page.getByTestId('as-input').fill('우일산업 방문 다녀왔어')
  await page.getByTestId('as-input').press('Enter')
  // 창 조각은 따로 받는다 — 정해진 시간이 아니라 뜰 때까지(8초) 기다린다
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  await settle(300)
  check('N1 AI 비서에서 말해도 그 업체 결과 창(AI 로 보내지 않는다)', page.url().includes('cli_wooil') && (await sheet.isVisible().catch(() => false)), page.url())
  await page.keyboard.press('Escape')
  await settle(200)
  check('N2 창을 닫기만 하면 바뀐 것 0', same((await db()).wooil, before.wooil) && (await db()).journal.length === 0, await db())
  // P 다녀와서 한 마디로 다 말한 것 — 기록 판에서 약속까지 닫는다
  await go('/')
  const box = page.getByTestId('home-ask-input').first()
  if (!(await box.isVisible().catch(() => false))) await page.getByTestId('home-ask').first().click()
  await box.fill('우일산업 방문했는데 직원 32명이래. 다음 달 10일에 다시 보재')
  await box.press('Enter')
  await settle(900)
  const card = flat(await page.getByTestId('home-ask').first().innerText())
  check('P1 들은 말까지 한 번에 말하면 — 기록 판에 지난 약속도 같이', /지난 약속/.test(card) && /중간 점검 방문/.test(card) && same((await db()).wooil, before.wooil), card)
  await page.getByTestId('home-ask').getByRole('button', { name: /기록에 남기기/ }).first().click()
  await settle(700)
  const p = await db()
  check('P2 [기록에 남기기] → 약속을 닫고 직원 수 · 업무 일기 한 줄', p.wooil.next !== before.wooil.next && /32/.test(p.wooil.staff) && p.journal.length === 1, p)
  // P3 · P4 안 한 미팅을 '했어요' 로 닫지 않는다 · 기록만 남기기
  const ask = async (text) => {
    const b = page.getByTestId('home-ask-input').first()
    if (!(await b.isVisible().catch(() => false))) await page.getByTestId('home-ask').first().click()
    await b.fill(text)
    await b.press('Enter')
    await settle(900)
    const card = page.getByTestId('home-ask').first()
    return (await card.isVisible().catch(() => false)) ? flat(await card.innerText()) : ''
  }
  const reset = async () => {
    await page.evaluate((b) => {
      const K = 'axmvp.v1.operations_clients'
      const l = JSON.parse(localStorage.getItem(K))
      Object.assign(l.find((x) => x.id === 'cli_wooil'), { nextAction: b.next, nextActionDueDate: b.due, employeeCount: b.staff })
      localStorage.setItem(K, JSON.stringify(l))
      localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]').filter((e) => !String(e.serviceKey ?? '').startsWith('appt:'))))
    }, before.wooil)
    await go('/')
  }
  await reset()
  const c3 = await ask('미래바이오랩 통화했는데 미팅은 다음 주로 미루재 직원 20명이래')
  await page.getByTestId('home-ask').getByRole('button', { name: /기록에 남기기/ }).first().click()
  await settle(700)
  const p3 = await db()
  check('P3 통화만 하고 미팅은 미루자는 말 — 약속 · 영업 단계 · 미팅 기록은 그대로 · 들은 숫자만', !/지난 약속/.test(c3) && p3.mirae.next === before.mirae.next && p3.mirae.stage === 'm1sched' && p3.mirae.meetings.length === 0 && p3.journal.length === 0 && /20/.test(p3.mirae.staff), { c3, m: p3.mirae, j: p3.journal })
  await reset()
  await ask('우일산업 방문했는데 직원 32명이래. 다음 달 10일에 다시 보재')
  await page.getByTestId('home-ask').getByRole('button', { name: /기록만/ }).first().click()
  await settle(700)
  const p4 = await db()
  check('P4 [기록만 (약속은 그대로)] → 약속은 그대로 · 들은 숫자는 들어간다', p4.wooil.next === before.wooil.next && p4.wooil.due === before.wooil.due && /32/.test(p4.wooil.staff) && p4.journal.length === 0, p4.wooil)
  // G5 이름 없는 남 이야기
  await reset()
  await page.evaluate(() => {
    const K = 'axmvp.v1.operations_clients'
    const l = JSON.parse(localStorage.getItem(K))
    for (const x of l) if (x.nextActionDueDate === '2026-09-05') Object.assign(x, { nextAction: '', nextActionDueDate: '' })
    Object.assign(l.find((x) => x.id === 'cli_mirae'), { nextAction: '1차 미팅 · 오후 4시', nextActionDueDate: '2026-09-05' })
    localStorage.setItem(K, JSON.stringify(l))
  })
  const away = []
  for (const q of ['세무사 만났어', '은행 다녀왔어', '어제 미팅했어', '세무사 미팅 취소됐어', '미팅했어']) {
    await go('/')
    await ask(q)
    if (page.url().includes('cli_') || (await sheet.isVisible().catch(() => false))) away.push(q)
  }
  check('G5 이름 없는 남 이야기 · 아직 시각 전인 미팅은 오늘 약속 있는 업체로 끌고 가지 않는다', away.length === 0, away)
  // Q 다른 화면으로 옮긴 뒤 되돌리기 — 그 업체 화면도 바로 돌아오고, 이어서 고쳐도 약속이 남는다
  await reset()
  await page.getByTestId('today-appt-result').first().scrollIntoViewIfNeeded()
  const rowBtn = page.locator('[data-testid=today-appt-result][data-client=cli_wooil]')
  await ((await rowBtn.count()) ? rowBtn : page.getByTestId('today-appt-result')).first().click()
  await sheet.waitFor()
  const which = /중간 점검 방문/.test(await sheet.innerText())
  await page.locator('[data-testid=appt-outcome][data-outcome=done]').click()
  await page.getByTestId('appt-memo').fill('대표님 만족하심')
  await page.getByTestId('appt-save').click()
  await sheet.waitFor({ state: 'detached' })
  await page.evaluate(() => {
    history.pushState({}, '', '/ops/clients/cli_wooil?tab=info')
    dispatchEvent(new PopStateEvent('popstate', { state: {} }))
  })
  await settle(900)
  const emptyThen = (await db()).wooil.next === ''
  await page.getByRole('button', { name: '되돌리기' }).first().click()
  await settle(700)
  const shown = flat(await page.locator('main').innerText())
  const back = (await db()).wooil
  check('Q1 업체 화면으로 옮긴 뒤 [되돌리기] → 저장도 화면도 약속이 돌아온다', which && emptyThen && back.next === before.wooil.next && /중간 점검 방문/.test(shown), { which, emptyThen, back, url: page.url(), s: shown.slice(0, 300) })
  // 그 화면에서 이어서 다른 칸을 저장 — 업체 화면의 저장 길 그대로(업체 정보 수정 › 담당자 휴대폰)
  const phoneBox = page.locator('input[aria-label="담당자 휴대폰"], input#contactPhone').or(page.getByRole('textbox', { name: '담당자 휴대폰', exact: true })).first()
  if (!(await phoneBox.isVisible().catch(() => false))) await page.getByRole('button', { name: /업체 정보 수정/ }).first().click()
  await phoneBox.fill('010-8888-9999')
  await phoneBox.blur()
  await settle(700)
  const wrote = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((x) => x.id === 'cli_wooil')).includes('010-8888-9999'))
  check('Q2 되돌린 뒤 그 화면에서 다른 칸을 고쳐도 약속이 다시 지워지지 않는다', wrote && (await db()).wooil.next === before.wooil.next, { wrote, w: (await db()).wooil })
  // R 듣는 중에 닫기 · 결과 바꾸기
  await go('/ops/clients/cli_wooil?appt=done')
  await sheet.waitFor()
  await page.getByTestId('appt-mic').click()
  await page.evaluate(() => window.__sr.current.say('직원 32명으로 늘었고', false))
  await settle(300)
  const live = await page.getByTestId('appt-memo').inputValue()
  await page.keyboard.press('Escape')
  await settle(300)
  const offA = await page.evaluate(() => window.__sr.on())
  await go('/ops/clients/cli_wooil?tab=info').catch(() => {})
  check('R0 듣는 말이 칸에 바로 · 닫으면 마이크가 꺼진다', /직원 32명/.test(live) && offA === false, { live, offA })
  await go('/')
  await ask('우일산업 방문 다녀왔어')
  await sheet.waitFor()
  await page.getByTestId('appt-mic').click()
  await page.evaluate(() => window.__sr.current.say('연구소 이야기 나눔', false))
  await settle(300)
  await page.keyboard.press('Escape')
  await settle(300)
  await page.evaluate(() => {
    history.pushState({}, '', '/ops/clients/cli_wooil?appt=done')
    dispatchEvent(new PopStateEvent('popstate', { state: {} }))
  })
  await sheet.waitFor().catch(() => {})
  const kept = await page.getByTestId('appt-memo').inputValue().catch(() => '')
  check('R1 듣는 중에 닫아도 말한 것이 남는다(다시 열면 그대로)', /연구소 이야기 나눔/.test(kept), kept)
  await page.getByTestId('appt-mic').click()
  await settle(200)
  await page.locator('[data-testid=appt-outcome][data-outcome=moved]').click()
  await settle(300)
  check('R2 듣는 중에 다른 결과를 고르면 마이크가 꺼진다', (await page.evaluate(() => window.__sr.on())) === false)
  await page.locator('[data-testid=appt-outcome][data-outcome=done]').click()
  await page.getByTestId('appt-memo').fill('')
  await page.getByTestId('appt-mic').click()
  await settle(200)
  await page.getByTestId('appt-save').click()
  await sheet.waitFor({ state: 'detached' }).catch(() => {})
  await settle(400)
  const r3 = await db()
  check('R3 마이크를 켜고 아무 말 없이 저장해도 한 번에 저장된다', r3.wooil.next === '' && r3.journal.length === 1, r3)
  check('T5 화면 오류 0(AI 비서)', t.errors.length === 0, t.errors)
  await t.ctx.close()
}

async function phone() {
  const t = await open({ w: 390, h: 844, touch: true })
  const { page, go, settle, pick, sheet, save } = t
  const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  const small = (sel) =>
    page.locator(sel).evaluateAll((els) =>
      els
        .filter((e) => e.offsetParent !== null)
        .map((e) => ({ t: (e.innerText || e.getAttribute('aria-label') || '').slice(0, 20), h: Math.round(e.getBoundingClientRect().height) }))
        .filter((x) => x.h < 40)
    )
  await go('/')
  const btn = page.getByTestId('today-appt-result').first()
  await btn.scrollIntoViewIfNeeded()
  check('M1 390 오늘 줄 — 옆 넘침 0 · [결과 남기기] 40px 이상', (await over()) <= 0 && (await btn.boundingBox()).height >= 40, { over: await over(), h: await btn.boundingBox() })
  await shot(page, 'ph-row')
  await btn.click()
  await sheet.waitFor()
  const openChars = flat(await sheet.innerText()).replace(/\s/g, '').length
  await pick('done')
  const doneChars = flat(await sheet.innerText()).replace(/\s/g, '').length
  await page.getByTestId('appt-memo').fill(VISIT)
  await settle(200)
  const low = await small('[data-testid=appt-sheet] button, [data-testid=appt-save]')
  check('M2 390 창 — 옆 넘침 0 · 누르는 곳 40px 이상', (await over()) <= 0 && low.length === 0, { over: await over(), low })
  check('M3 390 한 번 누를 때마다 나오는 글자 150자 이하', openChars <= 150 && doneChars - openChars <= 150, { openChars, doneChars })
  await shot(page, 'ph-done')
  await page.getByTestId('appt-next-fix').click()
  check('M4 [고치기] → 읽은 날짜가 칸에 그대로', (await page.getByTestId('appt-next').locator('input[type=date]').inputValue()) === '2026-09-17')
  await save.click()
  await settle(500)
  check('M5 390 저장 → 창이 닫히고 알림', !(await sheet.isVisible().catch(() => false)) && (await page.getByRole('button', { name: '되돌리기' }).count()) > 0)
  for (const [p, id] of [['/ops/clients/cli_mirae', 'next-step-result'], ['/ops/calendar', 'calendar-appt-result']]) {
    await go(p)
    const x = page.getByTestId(id).first()
    const n = await x.count()
    check(`M6 390 ${p} — 옆 넘침 0 · 단추 40px`, (await over()) <= 0 && (n === 0 || (await x.boundingBox()).height >= 39.5), { over: await over(), n, h: n ? await x.boundingBox() : null })
  }
  check('T4 화면 오류 0(390)', t.errors.length === 0, t.errors)
  await t.ctx.close()
}

/* S · D-1009 상담에서 들은 말 → 받을 서류 · 다음 제안 · 말하기 대본(다시 적지 않는다) */
async function heardFlow() {
  const t = await open({ w: 1440, h: 900 })
  const { page, go, settle, db, pick, sheet, save, undo } = t
  const reqs = () =>
    page.evaluate(() => {
      const r = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((x) => x.id === 'cli_mirae')
      return (r.docRequests ?? []).filter((q) => !q.closedAt).map((q) => ({ names: (q.docs ?? q.items ?? []).map((d) => d.name ?? d), raw: JSON.stringify(q).slice(0, 300) }))
    })
  // 명부 · 재무제표를 아직 안 받은 새 손님으로
  await page.evaluate(() => {
    const K = 'axmvp.v1.operations_clients'
    const l = JSON.parse(localStorage.getItem(K))
    const r = l.find((x) => x.id === 'cli_mirae')
    Object.assign(r, { employeeCount: '12', documents: [], docRequests: [], updatedAt: '2026-09-05T00:00:00.000Z' })
    localStorage.setItem(K, JSON.stringify(l))
  })
  const before = await db()
  const beforeReq = await reqs()
  await go('/ops/clients/cli_mirae?appt=1')
  await sheet.waitFor()
  await pick('done')
  await page.getByTestId('appt-memo').fill('청년 2명 뽑을 계획이고 가지급금이 좀 있대요. 재무제표랑 4대보험 명부는 다음 주에 보내 주시기로 했어요')
  await settle(150)
  const box = page.getByTestId('appt-docs')
  const label = flat(await box.locator('xpath=ancestor-or-self::label[1]').innerText().catch(() => ''))
  check('S1 보내 주기로 한 서류를 읽어 [받을 서류로 적기] 로 보여 준다(켜진 채)', /재무제표/.test(label) && /명부/.test(label) && (await box.isChecked()), label)
  check("S1b '다음 주에' 라고 한 날(그 주 금요일)이 창에 같이 보인다", /9\/11까지/.test(label), label)
  await page.getByTestId('appt-memo').fill('정관 정비 비용은 200만 원 주시기로 했어요. 이번 주는 바빠서 재무제표 보내 주신대요')
  await settle(200)
  const vague = flat(await page.locator('label').filter({ has: box }).innerText().catch(() => ''))
  check('S1c 돈 이야기는 서류로 읽지 않고, 모르는 말이 섞이면 체크를 끈 채 묻는다', !/정관/.test(vague) && /재무제표/.test(vague) && /맞으면 켜 주세요/.test(vague) && !(await box.isChecked()), vague)
  await page.getByTestId('appt-memo').fill('청년 2명 뽑을 계획이고 가지급금이 좀 있대요. 재무제표랑 4대보험 명부는 다음 주에 보내 주시기로 했어요')
  await settle(200)
  await shot(page, 'pc-docs')
  await save.click()
  await settle(500)
  const s = await reqs()
  check('S2 저장하면 서류함 요청 한 건 — 두 서류', s.length === beforeReq.length + 1 && /재무제표/.test(s.at(-1).raw) && /명부/.test(s.at(-1).raw), s)
  await undo()
  const u = await db()
  check('S3 [되돌리기] 하면 서류 요청도 같이 빠진다', same(await reqs(), beforeReq) && same(u.mirae, before.mirae), await reqs())
  // 다시 저장하고 추천 · 대본까지
  await go('/ops/clients/cli_mirae?appt=1')
  await sheet.waitFor()
  await pick('done')
  await page.getByTestId('appt-memo').fill('청년 2명 뽑을 계획이고 가지급금이 좀 있대요. 재무제표랑 4대보험 명부는 다음 주에 보내 주시기로 했어요')
  await settle(150)
  await save.click()
  await settle(500)
  await go('/ops/clients/cli_mirae?tab=docs')
  const rows = flat(await page.getByTestId('doc-req-row').first().innerText().catch(() => ''))
  check('S4 서류함 [요청한 서류] 에 0/2 로 보인다', /0\s*\/\s*2/.test(rows), rows)
  check("S4b '9/11까지 주시기로' — 그 전에는 기다린 날을 세지 않는다", /9\/11까지 주시기로/.test(rows) && !/일째/.test(rows), rows)
  await shot(page, 'pc-doc-req')
  await go('/ops/clients/cli_mirae?tab=insights')
  const picks = flat(await page.getByTestId('top-picks').innerText().catch(() => ''))
  check('S5 먼저 제안할 것 — 들은 청년 채용으로 고용지원금 · 금액은 말하지 않는다', /말씀하신 청년 채용 계획/.test(picks) && !/청년 채용 계획[^|]{0,60}\d+만원/.test(picks), picks.slice(0, 600))
  await shot(page, 'pc-heard-picks')
  await page.getByTestId('top-picks-talk').click()
  await settle(300)
  const talk = flat(await page.getByRole('dialog').first().innerText().catch(() => ''))
  check('S6 말하기 대본 — 지난번 말씀에서 시작하고, 이미 들은 것을 다시 묻지 않는다', /지난번에 말씀해 주신 청년 채용/.test(talk) && /청년 2명을 뽑으신다고 하셨는데, 언제쯤으로 생각하세요/.test(talk) && !/몇 분을 뽑으실|뽑으실 계획이 있으세요/.test(talk) && /지난번에 부탁드린 [^?]*재무제표[^?]*언제쯤 받을 수 있을까요/.test(talk) && !/재무제표를 받아 볼 수 있을까요/.test(talk), talk.slice(0, 700))
  await shot(page, 'pc-heard-talk')
  check('T6 화면 오류 0(들은 말)', t.errors.length === 0, t.errors)
  await t.ctx.close()
}

/* U · D-1027 전화를 안 받으셨을 때 — 예전에는 적을 곳이 없어 'n일 지남' 으로 쌓이거나 '옮겼어요' 로 적혔다 */
async function missedFlow() {
  const t = await open({ w: 390, h: 844, touch: true })
  const { page, go, settle, db, pick, sheet, save, undo } = t
  await t.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {})
  const put = (p) =>
    page.evaluate((q) => {
      const K = 'axmvp.v1.operations_clients'
      const l = JSON.parse(localStorage.getItem(K))
      Object.assign(l.find((x) => x.id === 'cli_mirae'), q)
      localStorage.setItem(K, JSON.stringify(l))
    }, p)
  const last = () => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients')).find((x) => x.id === 'cli_mirae').activity[0]?.text ?? '')
  const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  await put({ nextAction: '첫 통화 · 오전 9시', nextActionDueDate: '2026-09-05' })
  const before = await db()
  await go('/')
  const row = page.locator('li, div').filter({ has: page.getByTestId('today-appt-result') }).filter({ hasText: '미래바이오' }).last()
  await row.getByTestId('today-appt-result').click()
  await sheet.waitFor()
  const choices = await page.getByTestId('appt-outcome').allInnerTexts()
  check('U1 통화 약속에는 [안 받으셨어요] 가 있다 · 네 갈래', choices.map(flat).join() === '했어요,안 받으셨어요,옮겼어요,취소됐어요', choices)
  // 고르기 칸의 시각 목록은 눌러야 보인다 — 글자 수에 세지 않는다
  const chars = () => sheet.evaluate((el) => el.innerText.replace(/\s/g, '').length - [...el.querySelectorAll('option')].reduce((n, o) => n + o.text.replace(/\s/g, '').length, 0))
  const c0 = await chars()
  await pick('missed')
  await settle(150)
  const c1 = await chars()
  const days = (await page.getByTestId('appt-retry').allInnerTexts()).map(flat)
  const on = flat(await page.locator('[data-testid=appt-retry][aria-pressed=true]').innerText())
  check('U2 다시 걸 날 — 오늘 · 다음 평일들(토 · 일은 건너뜀) · 다음 평일이 골라져 있다', days.length === 4 && /9\/7/.test(on), { days, on })
  const sms = await page.getByTestId('appt-missed-text').innerText()
  check('U3 남길 문자 — 부르는 말 · 연결이 되지 않아 · 약속 이름을 쓰지 않는다', /이미래 대표님/.test(sms) && /전화드렸는데 연결이 되지 않아/.test(sms) && !/첫 통화|번째/.test(sms), sms)
  const low = await page.locator('[data-testid=appt-sheet] button, [data-testid=appt-sheet] select, [data-testid=appt-save]').evaluateAll((els) => els.filter((e) => e.offsetParent !== null).map((e) => ({ t: (e.innerText || e.getAttribute('aria-label') || '').slice(0, 20), h: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.h < 40))
  check('U4 390 — 옆 넘침 0 · 누르는 곳 40px · 새로 나온 글자 150자 이하', (await over()) <= 0 && low.length === 0 && c1 - c0 <= 150, { over: await over(), low, c0, c1 })
  await shot(page, 'ph-missed')
  const smMiss = await smsOf(page, 'appt-missed-sms')
  check('U4s 휴대폰 [문자로 열기] = 남길 문자', smsGood(smMiss, sms), smMiss)
  await page.getByTestId('appt-missed-copy').click()
  await settle(200)
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''))
  check('U5 [문구 복사] = 보이는 글 · 복사만으로는 아무것도 적지 않는다', clip === sms && same((await db()).mirae, before.mirae), clip)
  await save.dblclick()
  await settle(500)
  const a = await db()
  check('U6 저장 — 다시 걸 날로 · 단계 · 업무 일기는 그대로 · 두 번 눌러도 한 줄', a.mirae.next === '첫 통화' && a.mirae.due === '2026-09-07' && a.mirae.stage === before.mirae.stage && a.mirae.activity === before.mirae.activity + 1 && a.journal.length === 0, a)
  check("U7 활동 기록 '연락 안 됨 · … 안 받으심 · 다시 걸 날'", /^연락 안 됨 · 첫 통화 — 안 받으심 · 다시 걸 날/.test(await last()), await last())
  await undo()
  check('U8 [되돌리기] — 전 그대로', same((await db()).mirae, before.mirae), await db())

  // 두 번째 — 앞서 못 닿은 것을 걸기 전에 본다
  await put({ activity: [{ id: 'm1', at: '2026-09-03T02:00:00.000Z', kind: 'profile', text: '연락 안 됨 · 첫 통화 — 안 받으심 · 다시 걸 날 9월 5일(토)', serviceKey: null }] })
  await go('/')
  const said = flat(await page.getByTestId('today-appt-missed').first().innerText().catch(() => ''))
  check("U9 오늘 약속 줄에 '앞서 1번 안 받으셨어요'", said === '앞서 1번 안 받으셨어요', said)
  await shot(page, 'ph-missed-row')
  await go('/ops/clients/cli_mirae?appt=missed')
  await sheet.waitFor()
  await settle(200)
  const again = flat(await page.getByTestId('appt-missed').innerText())
  const on2 = flat(await page.locator('[data-testid=appt-retry][aria-pressed=true]').innerText())
  check('U10 두 번째 — 앞 기록 · 하루 더 띄운 날 · 문자는 "다시 전화드렸는데"', /앞서 1번 안 받으셨어요 · 마지막 9\/3|앞서 1번 안 받으셨어요 · 마지막 9월 3일/.test(again) && /9\/8/.test(on2) && /다시 전화드렸는데/.test(again), { again, on2 })
  await page.getByTestId('appt-memo').fill('직원분이 오후에 다시 걸라고 하심')
  await page.getByTestId('appt-retry').first().click()
  await page.getByTestId('appt-retry-time').selectOption('오후 3시')
  await save.click()
  await settle(500)
  const b = await db()
  check('U11 오늘 오후에 다시 — 날 · 시각 · 메모 · 2번째', b.mirae.next === '첫 통화 · 오후 3시' && b.mirae.due === '2026-09-05' && /2번째 · 직원분이 오후에/.test(await last()), [b.mirae, await last()])

  // 만남 약속 — 말로
  await go('/')
  const box = page.getByTestId('home-ask-input').first()
  const ask = async (text) => {
    if (!(await box.isVisible().catch(() => false))) await page.getByTestId('home-ask').first().click()
    await box.fill(text)
    await box.press('Enter')
    await settle(900)
  }
  await ask('우일산업 방문했는데 못 만났어')
  await sheet.waitFor()
  check('U12 말로 — 방문은 [못 만났어요] 가 골라진 창 · 뵙기로 한 날이 문자에', (await page.locator('[data-testid=appt-outcome][data-outcome=missed]').getAttribute('aria-checked')) === 'true' && /9월 3일에 뵙기로 했는데/.test(await page.getByTestId('appt-missed-text').innerText()), flat(await sheet.innerText()).slice(0, 300))
  await save.click()
  await settle(500)
  check('U13 다시 잡는 전화로', (await db()).wooil.next === '전화해서 중간 점검 방문 다시 잡기', (await db()).wooil)
  // 적어 둔 약속이 없는 업체
  await page.evaluate(() => {
    const K = 'axmvp.v1.operations_clients'
    const l = JSON.parse(localStorage.getItem(K))
    Object.assign(l.find((x) => x.companyName.startsWith('다움')), { nextAction: '', nextActionDueDate: '' })
    localStorage.setItem(K, JSON.stringify(l))
  })
  await go('/')
  await ask('다움에너지 전화했는데 안 받아')
  const todo = flat(await page.getByTestId('home-ask').first().innerText())
  const vals = await page.getByTestId('home-ask').first().locator('input, textarea').evaluateAll((els) => els.map((e) => e.value))
  check('U14 약속이 없던 전화 — 다시 전화할 할 일을 한 번 누르면 넣게(바로 넣지 않는다)', /다움에너지 다시 전화하기/.test(todo + vals.join(' ')) && (await db()).journal.length === 0, { todo: todo.slice(0, 300), vals })
  await shot(page, 'ph-missed-todo')
  check('U15 화면 오류 0(못 닿은 약속)', t.errors.length === 0, t.errors)
  await t.ctx.close()
}

const run = (name, f) => f().catch((e) => check(`${name} 끝까지 돌기`, false, String(e).slice(0, 600)))
await Promise.all([run('PC 1', pcOne), run('PC 2', pcTwo), run('들은 말', heardFlow)])
await Promise.all([run('PC 3', pcThree), run('390', phone), run('AI 비서', helper)])
await run('못 닿은 약속', missedFlow)
await browser.close()
console.log(`\nqa:appt — ${pass} 통과 · ${fail} 실패`)
process.exit(fail ? 1 : 0)
