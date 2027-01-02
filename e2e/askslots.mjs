/**
 * qa:askslots — D-1138 만날 날 여쭙기(연습 모드)
 *   A 업체 화면 '다음 약속' [만날 날 여쭙기] → 비어 있는 때 셋(주말 · 쉬는 날 · 출장 적은 날 · 잡힌 일 빼고) → 글 · 복사 · [보냈어요] → '1/5에 여쭸어요'
 *   B 다시 열면 어느 때를 고르셨나요 → 2번 → 다음 약속 · 확인 글 → [보냈어요] · 되돌리기
 *   C 다른 업체에는 같은 때를 내밀지 않음 · [다른 때] · [고치기](겹치면 까닭) · [빼기] · [하나 더] · 고친 글은 날짜만 갈아 끼움
 *   D 앞날 약속이 있으면 한 번 더 눌러야 바뀜 · 다른 날로 정했어요 · 그만 기다리기
 *   E 이틀 뒤 확인할 것 → 그 창 · 다 지나면 다시 여쭙기 · 주간 돌아보기 · 말로
 *   F 저장 실패 · 390/1440 넘침 0 · 단추 40px · JS 오류 0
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
const K = 'axmvp.v1.operations_clients'
const J = 'axmvp.v1.ops_journal_entries'
const errs = []
const browser = await chromium.launch()
const t = (p, id) => p.getByTestId(id)
const flat = (s) => s.replace(/\s+/g, ' ').trim()
const one = async (p, id) => (await p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), K)).find((c) => c.id === id)
const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${name}.png` }) } }
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const clip = (p) => p.evaluate(() => navigator.clipboard.readText())
const small = (p) => t(p, 'ask-slots').evaluate((e) => [...(e.closest('[role=dialog]') ?? e).querySelectorAll('button,select,input:not([type=checkbox]),a')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 40).map((b) => (b.innerText || b.getAttribute('aria-label') || b.tagName).trim().slice(0, 20)))

/** 한솔은 약속이 없고 · 다움은 1/7 오후 2시 방문 · 1/8 은 출장 */
const SETUP = ({ K, J, day }) => {
  const list = JSON.parse(localStorage.getItem(K))
  for (const c of list) {
    c.nextAction = ''
    c.nextActionDueDate = ''
    c.notices = {}
    c.createdAt = '2026-06-01T00:00:00Z'
  }
  const h = list.find((c) => c.id === 'cli_hansol')
  h.status = 'active'
  h.businessAddress = '충북 청주시 흥덕구 직지대로 1'
  const d = list.find((c) => c.id === 'cli_daum')
  d.nextAction = '방문 · 오후 2시'
  d.nextActionDueDate = '2027-01-07'
  d.businessAddress = '부산 해운대구 센텀로 1'
  const m = list.find((c) => c.id === 'cli_mirae')
  m.businessAddress = '충북 청주시 흥덕구 공단로 9'
  localStorage.setItem(K, JSON.stringify(list))
  const rows = JSON.parse(localStorage.getItem(J) || '[]').filter((e) => e.entryType !== 'follow_up')
  const base = { workspaceId: null, authorUserId: null, clientId: null, entryType: 'follow_up', entryDate: day, completed: false, completedAt: null, pinned: false, createdAt: `${day}T00:00:00Z`, updatedAt: `${day}T00:00:00Z` }
  rows.push({ ...base, id: 'e1', content: '제주 출장', dueDate: '2027-01-08' })
  localStorage.setItem(J, JSON.stringify(rows))
}
// 이어받은 저장이면 두 시간 뒤로 — 시계가 거꾸로 가면 화면이 예전 판이라고 본다
async function open({ width = 390, height = 844, day = '2027-01-05', path = '/ops/clients/cli_hansol', state, patch } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'], deviceScaleFactor: 2, ...(width < 1000 ? { isMobile: true, hasTouch: true } : {}), ...(state ? { storageState: state } : {}) })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)))
  await page.clock.install({ time: new Date(`${day}T${state ? '11' : '09'}:30:00+09:00`) })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  if (!state) {
    await page.evaluate(seedScript())
    await page.evaluate(SETUP, { K, J, day })
  }
  if (patch) await page.evaluate(patch.fn, patch.arg)
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  page.keep = async () => {
    const s = await ctx.storageState()
    await ctx.close()
    return s
  }
  return page
}
const rowsOf = (p) => t(p, 'slots-row').evaluateAll((l) => l.map((e) => e.dataset.slot))

let kept = null
try {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const p = await open({ width: w, height: h })
    await t(p, 'next-step-ask').click()
    await t(p, 'slots-row').first().waitFor()
    const rows = await rowsOf(p)
    await shot(p, `a-ask-${w}`)
    check(`A1 비어 있는 때 셋 · 모레부터 · 날마다 하나(${w})`, rows.length === 3 && rows[0] >= '2027-01-07' && new Set(rows.map((r) => r.slice(0, 10))).size === 3, rows)
    check(`A2 주말 · 출장 적은 날은 없다(${w})`, rows.every((r) => !['2027-01-08', '2027-01-09', '2027-01-10'].includes(r.slice(0, 10))), rows)
    check(`A3 1/7 이면 오후 2시 방문 앞뒤를 비운다(${w})`, rows.filter((r) => r.startsWith('2027-01-07')).every((r) => Number(r.slice(11)) + 60 <= 780), rows)
    const text = await t(p, 'slots-text').inputValue()
    check(`A4 글 — 번호 · 날짜 · 다른 고객 이름 0(${w})`, /1\. 1월 \d+일\(.\) /.test(text) && text.includes('3. ') && text.includes('편하신 번호 하나만') && !text.includes('다움') && !text.includes('출장'), text)
    check(`A5 넘침 0 · 단추 40px(${w})`, (await wide(p)) <= 0 && (w > 1000 || (await small(p)).length === 0), { wide: await wide(p), small: await small(p) })
    await t(p, 'slots-about').fill('벤처인증 서류 확인')
    await t(p, 'slots-copy').click()
    await p.waitForTimeout(150)
    check(`A6 복사한 글 = 보이는 글 · 말씀드릴 것(${w})`, (await clip(p)) === (await t(p, 'slots-text').inputValue()) && (await clip(p)).includes('말씀드릴 것: 벤처인증 서류 확인'), await clip(p))
    await t(p, 'slots-sent').click()
    await t(p, 'next-step-asked').waitFor()
    check(`A7 업체 화면 — 1/5에 여쭸어요 · 단추가 [고르신 날 적기](${w})`, flat(await t(p, 'next-step-asked').innerText()).includes('1/5에 만날 날을 여쭸어요') && (await t(p, 'next-step-ask').innerText()).includes('고르신 날 적기'), await t(p, 'next-step').innerText())
    const rec = await one(p, 'cli_hansol')
    check(`A8 보낸 안내에 한 줄 · 활동 기록(${w})`, Object.keys(rec.notices).filter((k) => k.startsWith('slots:2027-01-05@v.')).length === 1 && rec.activity[0].text.includes('만날 날 여쭙기'), rec.notices)
    await shot(p, `a-wait-${w}`)

    /* B */
    await p.reload({ waitUntil: 'networkidle' })
    await t(p, 'next-step-ask').click()
    await t(p, 'slots-pick').first().waitFor()
    const picks = await t(p, 'slots-pick').evaluateAll((l) => l.map((e) => e.innerText.replace(/\s+/g, ' ')))
    await shot(p, `b-pick-${w}`)
    check(`B1 새로 고쳐도 여쭌 때 셋이 그대로(${w})`, picks.length === 3 && picks[0].startsWith('1 1월'), picks)
    check(`B1b 넘침 0 · 단추 40px(${w})`, (await wide(p)) <= 0 && (w > 1000 || (await small(p)).length === 0), await small(p))
    await t(p, 'slots-pick').nth(1).click()
    await t(p, 'slots-ok-text').waitFor()
    const after = await one(p, 'cli_hansol')
    check(`B2 누르면 다음 약속(${w})`, after.nextActionDueDate === rows[1].slice(0, 10) && /^방문 · (오전|오후) \d+시$/.test(after.nextAction), [after.nextAction, after.nextActionDueDate])
    const ok = await t(p, 'slots-ok-text').inputValue()
    await shot(p, `b-ok-${w}`)
    check(`B3 확인해 드릴 글(${w})`, ok.includes('적어 두었습니다') && ok.includes('찾아뵙겠습니다') && ok.includes(picks[1].replace(/^2 /, '').replace(/ 이 때로.*$/, '')), ok)
    if (w === 390) {
      await p.getByRole('button', { name: '되돌리기' }).first().click()
      await p.waitForTimeout(400)
      const back = await one(p, 'cli_hansol')
      check('B4 되돌리면 약속이 비고 다시 기다린다', back.nextActionDueDate === '' && (await t(p, 'next-step-asked').count()) === 1, [back.nextAction, back.nextActionDueDate])
      kept = await p.keep()
    } else {
      await t(p, 'slots-copy').click()
      await t(p, 'slots-sent').click()
      await p.waitForTimeout(400)
      const done = await one(p, 'cli_hansol')
      check('B5 확인 글 [보냈어요] → 창이 닫히고 기록', (await t(p, 'ask-slots').count()) === 0 && Object.keys(done.notices).some((k) => k.startsWith('slots:2027-01-05@ok.')), done.notices)
      check('B6 다음 약속이 정해지면 여쭙기 단추는 없다', (await t(p, 'next-step-ask').count()) === 0)
      await p.context().close()
    }
  }

  /* C — 두 번째 업체 */
  {
    const p = await open({ state: kept, path: '/ops/clients/cli_mirae?slots=1' })
    await t(p, 'slots-row').first().waitFor()
    const first = Object.keys((await one(p, 'cli_hansol')).notices).find((k) => k.startsWith('slots:')).split('.').pop().split('+')
    const key = (r) => `${r.slice(2, 10).replace(/-/g, '')}${String(Math.floor(Number(r.slice(11)) / 60)).padStart(2, '0')}${String(Number(r.slice(11)) % 60).padStart(2, '0')}`
    const rows = await rowsOf(p)
    check('C1 다른 업체께 여쭌 때는 내밀지 않는다', rows.length === 3 && rows.every((r) => !first.includes(key(r))), { first, rows })
    check('C1b 주소 값은 지운다', !p.url().includes('slots='), p.url())
    await t(p, 'slots-other').first().click()
    await p.waitForTimeout(100)
    const swapped = await rowsOf(p)
    check('C2 [다른 때] — 하나만 바뀌고 날짜 차례', swapped.length === 3 && swapped.filter((r) => !rows.includes(r)).length === 1 && JSON.stringify([...swapped].sort()) === JSON.stringify(swapped), { rows, swapped })
    await t(p, 'slots-drop').first().click()
    check('C3 [빼기] · [하나 더]', (await rowsOf(p)).length === 2 && (await t(p, 'slots-add').count()) === 1)
    await t(p, 'slots-add').click()
    check('C3b 다시 셋', (await rowsOf(p)).length === 3)
    await t(p, 'slots-fix').first().click()
    await t(p, 'slots-fix-day').fill('2027-01-08')
    await p.waitForTimeout(100)
    check('C4 출장 적은 날을 고르면 까닭을 말한다', flat(await t(p, 'slots-row').first().innerText()).includes('제주 출장'), await t(p, 'slots-row').first().innerText())
    await shot(p, 'c-clash-390')
    await t(p, 'slots-fix-day').fill('2027-01-12')
    await t(p, 'slots-fix-time').selectOption('오후 5시')
    await t(p, 'slots-fix').first().click()
    const fixed = await t(p, 'slots-text').inputValue()
    check('C5 고른 때가 글에', fixed.includes('1월 12일(화) 오후 5시'), fixed)
    await t(p, 'slots-text').fill(fixed + '\n주차는 건물 뒤에 하겠습니다.')
    await t(p, 'slots-other').nth(1).click()
    await p.waitForTimeout(100)
    const kept2 = await t(p, 'slots-text').inputValue()
    check('C6 고친 글은 그대로 · 번호 줄만 새 때로', kept2.includes('주차는 건물 뒤에') && kept2 !== fixed + '\n주차는 건물 뒤에 하겠습니다.' && !(await t(p, 'slots-sent').isDisabled()), kept2)
    await t(p, 'slots-text').fill('안녕하세요. 편한 날 알려 주세요.')
    check('C7 글에 고른 때가 없으면 알리고 [보냈어요] 를 막는다', /고른 때와 달라요/.test(await t(p, 'slots-hand').innerText()) && (await t(p, 'slots-sent').isDisabled()))
    await t(p, 'slots-refill').click()
    await t(p, 'slots-text').fill((await t(p, 'slots-text').inputValue()) + ' 감사합니다.')
    await t(p, 'slots-close').click()
    check('C8 고친 글을 안 가져가고 닫으면 한 번 묻는다', (await t(p, 'ask-slots').count()) === 1 && /사라져요/.test(await t(p, 'slots-hand').innerText()))
    await t(p, 'slots-close').click()
    await p.waitForTimeout(200)
    check('C8b 한 번 더 누르면 닫힌다', (await t(p, 'ask-slots').count()) === 0)
    await p.context().close()
  }

  /* D */
  {
    const p = await open({ state: kept, patch: { arg: { K }, fn: ({ K }) => { const l = JSON.parse(localStorage.getItem(K)); const h = l.find((c) => c.id === 'cli_hansol'); h.nextAction = '통화 · 오전 11시'; h.nextActionDueDate = '2027-01-06'; localStorage.setItem(K, JSON.stringify(l)) } }, path: '/ops/clients/cli_hansol?slots=1' })
    await t(p, 'slots-pick').first().waitFor()
    await t(p, 'slots-pick').nth(2).click()
    await t(p, 'slots-sure').waitFor()
    check('D1 적어 둔 약속이 있으면 바로 바꾸지 않는다', (await one(p, 'cli_hansol')).nextAction === '통화 · 오전 11시' && /1월 6일\(수\) 오전 11시 통화/.test(await t(p, 'slots-sure').innerText()), await t(p, 'slots-sure').innerText())
    await shot(p, 'd-sure-390')
    await t(p, 'slots-pick').nth(2).click()
    await t(p, 'slots-ok-text').waitFor()
    check('D2 한 번 더 누르면 바뀐다', /^방문/.test((await one(p, 'cli_hansol')).nextAction))
    await p.context().close()

    const q = await open({ state: kept, path: '/ops/clients/cli_hansol?slots=1' })
    await t(q, 'slots-own-open').click()
    await t(q, 'slots-own-day').fill('2027-01-15')
    await t(q, 'slots-own-time').selectOption('오후 3시')
    await t(q, 'slots-own-save').click()
    await t(q, 'slots-ok-text').waitFor()
    const r = await one(q, 'cli_hansol')
    check('D3 다른 날로 정했어요', r.nextAction === '방문 · 오후 3시' && r.nextActionDueDate === '2027-01-15', [r.nextAction, r.nextActionDueDate])
    await q.context().close()

    const s = await open({ state: kept, path: '/ops/clients/cli_hansol?slots=1' })
    await t(s, 'slots-stop').click()
    await t(s, 'ask-slots').waitFor({ state: 'detached' })
    await s.waitForTimeout(200)
    check('D4 그만 기다리기 → 다시 [만날 날 여쭙기]', (await t(s, 'next-step-asked').count()) === 0 && (await t(s, 'next-step-ask').innerText()).includes('만날 날 여쭙기'), { text: await t(s, 'next-step').innerText(), rec: (({ notices, decided }) => ({ notices, decided }))(await one(s, 'cli_hansol')) })
    await s.context().close()
  }

  /* E */
  {
    const p = await open({ state: kept, day: '2027-01-07', path: '/ops/clients/cli_hansol', width: 1440, height: 900 })
    check('E1 이틀째', /2일째/.test(await t(p, 'next-step-asked').innerText()), await t(p, 'next-step-asked').innerText())
    await p.goto(`${BASE}/ops/decide`, { waitUntil: 'networkidle' })
    const line = p.getByText('만날 날 답이 왔나요?').first()
    await line.waitFor({ timeout: 8000 }).catch(() => {})
    check('E2 확인할 것에 한 줄', (await line.count()) > 0)
    const row = p.locator('li,article,div').filter({ has: line }).filter({ has: p.getByRole('button', { name: '고르신 날 적기' }) }).last()
    await row.getByRole('button', { name: '고르신 날 적기' }).first().click()
    await t(p, 'slots-pick').first().waitFor({ timeout: 8000 }).catch(() => {})
    check('E2b [고르신 날 적기] → 그 창', (await t(p, 'slots-pick').count()) === 3, p.url())
    await p.goto(`${BASE}/?ask=${encodeURIComponent('한솔테크 만날 날 여쭤봐 줘')}`, { waitUntil: 'networkidle' })
    await t(p, 'ask-slots').waitFor({ timeout: 10000 }).catch(() => {})
    check('E3 말로도 같은 창', p.url().includes('/ops/clients/cli_hansol') && (await t(p, 'ask-slots').count()) === 1, p.url())
    await p.context().close()

    const q = await open({ state: kept, day: '2027-01-20', path: '/ops/clients/cli_hansol?slots=1' })
    await t(q, 'slots-pick').first().waitFor()
    check('E4 지난 때는 누를 수 없다', (await t(q, 'slots-pick').evaluateAll((l) => l.every((b) => b.disabled && /지난 때/.test(b.innerText)))) === true)
    await t(q, 'slots-again').click()
    await t(q, 'slots-row').first().waitFor()
    const rows = await rowsOf(q)
    check('E5 다시 여쭙기 — 새 때 · 다른 글', rows.length === 3 && rows.every((r) => r >= '2027-01-22') && (await t(q, 'slots-text').inputValue()).includes('다시 여쭙니다'), rows)
    await shot(q, 'e-again-390')
    await t(q, 'slots-copy').click()
    await t(q, 'slots-sent').click()
    await t(q, 'next-step-asked').waitFor()
    check('E6 마지막으로 여쭌 날로', (await t(q, 'next-step-asked').innerText()).includes('1/20에'), await t(q, 'next-step-asked').innerText())
    await q.context().close()
  }

  /* F — 가는 김에 · 저장 실패 */
  {
    const p = await open({ patch: { arg: { K }, fn: ({ K }) => { const l = JSON.parse(localStorage.getItem(K)); const m = l.find((c) => c.id === 'cli_mirae'); m.nextAction = '방문 · 오전 10시'; m.nextActionDueDate = '2027-01-14'; localStorage.setItem(K, JSON.stringify(l)) } } })
    await t(p, 'next-step-ask').click()
    await t(p, 'slots-row').first().waitFor()
    const near = await t(p, 'slots-near').count()
    check('F1 근처에 가는 날을 먼저 · 나만 보는 줄', near === 1 && (await rowsOf(p)).some((r) => r.startsWith('2027-01-14')) && /나만 보여요/.test(await t(p, 'slots-near').innerText()), await rowsOf(p))
    await shot(p, 'f-near-390')
    await p.evaluate(() => {
      window.__set = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, v) {
        if (k === 'axmvp.v1.operations_clients') throw new Error('QuotaExceededError')
        return window.__set.call(this, k, v)
      }
    })
    await t(p, 'slots-copy').click()
    await t(p, 'slots-sent').click()
    await p.waitForTimeout(400)
    check('F2 저장이 안 되면 창이 그대로 · 여쭌 것으로 적지 않는다', (await t(p, 'ask-slots').count()) === 1 && Object.keys((await one(p, 'cli_hansol')).notices ?? {}).length === 0)
    await p.evaluate(() => { Storage.prototype.setItem = window.__set })
    await t(p, 'slots-sent').click()
    await t(p, 'next-step-asked').waitFor()
    check('F3 다시 누르면 적힌다', true)
    await t(p, 'next-step-ask').click()
    await t(p, 'slots-kind').count()
    await t(p, 'slots-again').click()
    await t(p, 'slots-kind').nth(2).click()
    await p.waitForTimeout(100)
    check('F4 통화로 바꾸면 내일부터 · 글도', (await rowsOf(p))[0] >= '2027-01-06' && (await t(p, 'slots-text').inputValue()).includes('통화'), await rowsOf(p))
    await p.context().close()
  }
  /* G — 독립 검토에서 나온 것 */
  {
    const p = await open({ state: kept, path: '/ops/clients/cli_hansol?slots=1' })
    await t(p, 'slots-pick').first().waitFor()
    // 창을 연 사이 다른 기기에서 약속이 잡혔다
    await p.evaluate((k) => {
      const l = JSON.parse(localStorage.getItem(k))
      localStorage.setItem(k, JSON.stringify(l.map((c) => (c.id === 'cli_hansol' ? { ...c, nextAction: '공장 방문 · 오후 1시', nextActionDueDate: '2027-01-14' } : c))))
    }, K)
    await t(p, 'slots-pick').first().click()
    await t(p, 'slots-sure').waitFor()
    const held = await one(p, 'cli_hansol')
    check('G1 그사이 적힌 약속을 덮지 않고 보여 준다', held.nextAction === '공장 방문 · 오후 1시' && /1월 14일.*오후 1시 공장 방문/.test(flat(await t(p, 'slots-sure').innerText())) && (await t(p, 'slots-ok-text').count()) === 0, [held.nextAction, flat(await t(p, 'slots-sure').innerText())])
    await t(p, 'slots-pick').first().click()
    await t(p, 'slots-ok-text').waitFor()
    check('G1b 보고 한 번 더 누르면 바뀐다', /^방문/.test((await one(p, 'cli_hansol')).nextAction))
    await p.context().close()

    const q = await open({ path: '/ops/clients/cli_hansol?slots=1' })
    await t(q, 'slots-row').first().waitFor()
    await t(q, 'slots-fix').first().click()
    await t(q, 'slots-fix-day').fill('2027-01-05')
    await t(q, 'slots-fix-time').selectOption('오전 8시')
    await q.waitForTimeout(100)
    check('G2 이미 지난 때가 있으면 보낼 수 없다', (await t(q, 'slots-gone').count()) === 1 && (await t(q, 'slots-sent').isDisabled()) && (await t(q, 'slots-copy').isDisabled()))
    await t(q, 'slots-other').first().click()
    await q.waitForTimeout(100)
    check('G2b 바꾸면 다시 보낼 수 있다', (await t(q, 'slots-gone').count()) === 0 && !(await t(q, 'slots-sent').isDisabled()))
    await t(q, 'slots-text').fill((await t(q, 'slots-text').inputValue()) + ' 주차는 뒤에 하겠습니다.')
    await t(q, 'slots-kind').nth(2).click()
    check('G3 고친 글은 무엇으로를 바꿔도 말없이 사라지지 않는다', (await t(q, 'slots-swap').count()) === 1 && (await t(q, 'slots-text').inputValue()).includes('주차는 뒤에'))
    await t(q, 'slots-kind').nth(2).click()
    await q.waitForTimeout(100)
    check('G3b 한 번 더 누르면 통화 글로', (await t(q, 'slots-text').inputValue()).includes('통화') && !(await t(q, 'slots-text').inputValue()).includes('주차는'))
    await q.context().close()

    const s = await open({ state: kept, path: '/ops/clients/cli_hansol', patch: { arg: { K }, fn: ({ K }) => { const l = JSON.parse(localStorage.getItem(K)); const h = l.find((c) => c.id === 'cli_hansol'); h.nextAction = '견적서 검토'; h.nextActionDueDate = '2027-01-20'; localStorage.setItem(K, JSON.stringify(l)) } } })
    check('G4 내 할 일이 적혀 있어도 기다림 줄과 단추는 남는다', (await t(s, 'next-step-asked').count()) === 1 && (await t(s, 'next-step-ask').innerText()).includes('고르신 날 적기'))
    await s.context().close()
  }
  check('J JS 오류 0', errs.length === 0, errs)
} catch (e) {
  check('도는 중 멈춤 없음', false, String(e.stack ?? e).slice(0, 900))
}
await browser.close()
console.log(`\n만날 날 여쭙기 화면 ${pass} passed · ${fail} failed`)
process.exit(fail ? 1 : 0)
