/**
 * qa:caresay — D-1133 같은 글을 두 번 보내지 않는다(연습 모드)
 *   C1 오늘 안부 줄에 '이번 글에는 — …' · 복사한 글에 그 이야기 하나 · [연락했어요] → 말한 것이 남음
 *   C2 한 달 뒤 — 다른 이야기 · 앞 글과 글자가 다름 · 새로 고쳐도 그대로
 *   C3 재계약 — 둘째 글은 '지난번에 말씀드린' · 셋째부터 줄에 '전화로 여쭤볼 때' · 두 주 뒤
 *   C4 서류 — 둘째 부탁은 '되는 것부터 하나씩' · 네 번 부탁한 것은 보낼 안내에 없고 확인할 것에서 '계속 기다릴까요?'
 *   C5 [안 받기로] → 그 서류는 더 기다리지 않음 · 되돌리기 · [더 기다릴게요] → 줄 빠짐
 *   C6 390 넘침 0 · 단추 40px · JS 오류 0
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

/** 그날의 화면 — 저장은 이어받는다 */
let state = null
async function open(day, { width = 1440, height = 900, path = '/', edit } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'], deviceScaleFactor: 2, ...(state ? { storageState: state } : {}) })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await page.clock.install({ time: new Date(`${day}T09:30:00+09:00`) })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  if (!state) await page.evaluate(seedScript())
  if (edit) await page.evaluate(edit.fn, edit.arg)
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  return { ctx, page, close: async () => { state = await ctx.storageState(); await ctx.close() } }
}
const one = async (p, id) => (await p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CLIENTS)).find((c) => c.id === id)
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const clip = (p) => p.evaluate(() => navigator.clipboard.readText())
const careRow = async (p, id) => {
  const row = p.locator(`[data-testid=care-row][data-client=${id}]`).first()
  await row.waitFor({ timeout: 10000 })
  await row.scrollIntoViewIfNeeded()
  return row
}

// 다른 계약 고객은 조용하게 · 한솔만 안부를 챙길 때
const setup = {
  arg: { k: CLIENTS },
  fn: ({ k }) => {
    const list = JSON.parse(localStorage.getItem(k))
    for (const c of list) {
      c.activity = []
      c.docRequests = []
      c.fees = []
      c.fundingApplications = []
      c.nextAction = ''
      c.nextActionDueDate = ''
      delete c.care
      if (c.status === 'active' && c.id !== 'cli_hansol') c.status = 'waiting'
    }
    const h = list.find((c) => c.id === 'cli_hansol')
    h.status = 'active'
    h.createdAt = '2026-09-01T00:00:00Z'
    h.contract = { signedAt: '2026-09-10', kind: 'cash', cashAmount: 3_000_000, policies: [], note: '' }
    h.activity = [{ id: 'a1', kind: 'document', text: '서류 받음', serviceKey: null, at: '2027-04-20T01:00:00Z' }]
    for (const s of Object.values(h.services ?? {})) Object.assign(s, { status: 'not_started', completedAt: null })
    h.services.policyFund = { ...(h.services.policyFund ?? {}), status: 'done', dueDate: '', nextStep: '', note: '', startedAt: '2027-02-01T01:00:00Z', completedAt: '2027-04-20T01:00:00Z', waitingSince: null, updatedAt: '2027-04-20T01:00:00Z' }
    h.care = { lastContactAt: '2027-04-20' }
    localStorage.setItem(k, JSON.stringify(list))
  },
}

// C1
let first = ''
{
  const { page, close } = await open('2027-05-24', { width: 390, height: 844, edit: setup })
  const row = await careRow(page, 'cli_hansol')
  const say = await row.getByTestId('care-say').innerText()
  check("C1 안부 줄에 '이번 글에는 — 4월에 마친 … 일'", /이번 글에는 — 4월에 마친 정책자금/.test(say), say)
  await row.getByTestId('care-kakao').click()
  await page.waitForTimeout(300)
  first = await clip(page)
  check('C1 글에 그 이야기 하나 · 안부로 시작', /안부 여쭙니다/.test(first) && /4월에 마무리한 정책자금.* 일은 그 뒤로 불편하신 점이/.test(first), first)
  const h = await row.getByTestId('care-contacted').evaluate((el) => el.getBoundingClientRect().height)
  check('C6 390 넘침 0 · 단추 40px', (await wide(page)) <= 0 && h >= 40, { w: await wide(page), h })
  await shot(page, 'c1-390')
  await row.getByTestId('care-contacted').click()
  await page.waitForTimeout(500)
  const c = await one(page, 'cli_hansol')
  check('C1 [연락했어요] → 말한 것이 남는다', c.care?.lastContactAt === '2027-05-24' && Object.keys(c.care?.said ?? {}).some((x) => x.startsWith('done:policyFund@')), c.care)
  check('C1 줄이 빠진다', (await page.locator('[data-testid=care-row][data-client=cli_hansol]').count()) === 0)
  await close()
}

// C2
{
  const { page, close } = await open('2027-06-24', { width: 390, height: 844 })
  const row = await careRow(page, 'cli_hansol')
  const say = await row.getByTestId('care-say').innerText()
  await row.getByTestId('care-kakao').click()
  await page.waitForTimeout(300)
  const second = await clip(page)
  check('C2 한 달 뒤에는 다른 이야기', !/마친/.test(say) && second !== first && !/마무리한/.test(second) && second.split('\n')[1] !== first.split('\n')[1], { say, second })
  await page.reload({ waitUntil: 'networkidle' })
  const again = await careRow(page, 'cli_hansol')
  check('C2 새로 고쳐도 같은 이야기', (await again.getByTestId('care-say').innerText()) === say)
  await shot(page, 'c2-390')
  await close()
}

// C3
{
  const edit = { arg: { k: CLIENTS }, fn: ({ k }) => { const l = JSON.parse(localStorage.getItem(k)); const h = l.find((c) => c.id === 'cli_hansol'); h.contract = { ...h.contract, signedAt: '2026-07-20', termFrom: '2026-07-20', endsAt: '2027-07-19' }; delete h.care; localStorage.setItem(k, JSON.stringify(l)) } }
  const texts = []
  const rows = []
  for (const [i, day] of ['2027-06-28', '2027-07-05', '2027-07-19'].entries()) {
    const { page, close } = await open(day, i ? {} : { edit })
    const row = await careRow(page, 'cli_hansol')
    rows.push(await row.getByTestId('care-text').innerText())
    await row.getByTestId('care-more').click()
    await row.getByTestId('care-kakao').click()
    await page.waitForTimeout(300)
    texts.push(await clip(page))
    await row.getByTestId('care-contacted').click()
    await page.waitForTimeout(400)
    if (i === 1) check('C3 두 번째 뒤에는 두 주 뒤에', /7월 19일에 다시 보여 드려요/.test(await page.locator('body').innerText()), (await page.locator('body').innerText()).slice(-300))
    if (i === 2) await shot(page, 'c3-1440')
    await close()
  }
  check("C3 둘째는 '지난번에 말씀드린 다음 계약 이야기로'", /지난번에 말씀드린 다음 계약 이야기로/.test(texts[1]) && !/믿고 맡겨 주셔서/.test(texts[1]), texts[1])
  check('C3 셋째는 어떻게 하실지 · 줄에 전화로', /다음 계약은 어떻게 하실지/.test(texts[2]) && /2번 연락드렸어요, 전화로 여쭤볼 때/.test(rows[2]) && !/전화로/.test(rows[1]), { rows, t: texts[2] })
  check('C3 세 글이 모두 다르다', new Set(texts).size === 3)
}

// C4 · C5
{
  const edit = {
    arg: { k: CLIENTS },
    fn: ({ k }) => {
      const l = JSON.parse(localStorage.getItem(k))
      const h = l.find((c) => c.id === 'cli_hansol')
      h.contract = { signedAt: '2026-09-10', kind: 'cash', cashAmount: 3_000_000, policies: [], note: '' }
      h.care = { lastContactAt: '2027-08-01' }
      const item = (label) => ({ key: null, label, where: '' })
      h.docRequests = [{ id: 'dr_old', sentAt: '2027-05-03', sentAtIso: '2027-05-03T01:00:00Z', title: '', items: [item('기계 임대차 계약서'), item('공장 도면')], resentAt: '2027-07-10', again: 4 }]
      const d = l.find((c) => c.id === 'cli_daum')
      d.docRequests = [{ id: 'dr_new', sentAt: '2027-07-20', sentAtIso: '2027-07-20T01:00:00Z', title: '', items: [item('임대차 계약서'), item('통장 사본')], resentAt: '2027-07-24', again: 1 }]
      localStorage.setItem(k, JSON.stringify(l))
    },
  }
  const { page, close } = await open('2027-08-03', { edit })
  await page.getByTestId('today-notices-open').first().click()
  await page.getByTestId('notice-row').first().waitFor()
  const body = await page.getByTestId('notice-sheet').innerText()
  check('C4 네 번 부탁한 업체는 보낼 안내에 없다', !/한솔테크/.test(body) && /다움에너지/.test(body), body.slice(0, 400))
  const rowD = page.getByTestId('notice-row').filter({ hasText: '다움에너지' }).first()
  await rowD.getByTestId('notice-peek').click()
  await page.waitForTimeout(300)
  const t = await rowD.getByTestId('notice-text').innerText()
  check("C4 둘째 부탁은 '되는 것부터 하나씩'", /되는 것부터 하나씩 보내 주셔도 됩니다/.test(t), t)
  await shot(page, 'c4-1440')
  await page.goto(BASE + '/ops/decide', { waitUntil: 'networkidle' })
  const dec = page.getByTestId('decision').filter({ hasText: '다시 부탁했는데' }).first()
  await dec.waitFor({ timeout: 10000 })
  await dec.scrollIntoViewIfNeeded()
  const title = await dec.innerText()
  check('C4 확인할 것 — 4번 부탁했는데 계속 기다릴까요', /기계 임대차 계약서 외 1가지 — 4번 다시 부탁했는데 아직이에요\. 계속 기다릴까요\?/.test(title) && /전화로 여쭤보는 편이/.test(title), title)
  await shot(page, 'c5-1440')
  const no = dec.getByTestId('decision-no')
  check('C5 단추 이름', (await dec.getByTestId('decision-yes').innerText()).includes('더 기다릴게요') && (await no.innerText()).includes('안 받기로'))
  await no.click()
  await page.waitForTimeout(600)
  const after = await one(page, 'cli_hansol')
  check('C5 [안 받기로] → 두 서류 모두 안 받기로', after.docRequests[0].items.every((x) => x.off === 'skip' && x.offAt === '2027-08-03'), after.docRequests)
  check('C5 줄이 빠진다', (await page.getByTestId('decision').filter({ hasText: '다시 부탁했는데' }).count()) === 0)
  await page.goto(BASE + '/ops/clients/cli_hansol?tab=docs', { waitUntil: 'networkidle' })
  await shot(page, 'c5-docs')
  await close()
}
{
  const edit = { arg: { k: CLIENTS }, fn: ({ k }) => { const l = JSON.parse(localStorage.getItem(k)); const h = l.find((c) => c.id === 'cli_hansol'); h.docRequests[0].items = h.docRequests[0].items.map(({ label }) => ({ key: null, label, where: '' })); h.decided = {}; localStorage.setItem(k, JSON.stringify(l)) } }
  const { page, close } = await open('2027-08-04', { width: 390, height: 844, path: '/ops/decide', edit })
  const dec = page.getByTestId('decision').filter({ hasText: '다시 부탁했는데' }).first()
  await dec.waitFor({ timeout: 10000 })
  await dec.scrollIntoViewIfNeeded()
  check('C6 390 확인할 것 넘침 0', (await wide(page)) <= 0, await wide(page))
  await shot(page, 'c5-390')
  if (!(await dec.getByTestId('decision-yes').isVisible())) await dec.getByTestId('decision-toggle').click()
  await dec.getByTestId('decision-yes').click()
  await page.waitForTimeout(600)
  const c = await one(page, 'cli_hansol')
  check('C5 [더 기다릴게요] → 답이 남고 서류는 그대로 기다린다', Object.keys(c.decided ?? {}).some((x) => x.startsWith('doc:stuck:dr_old@4')) && c.docRequests[0].items.every((x) => !x.off), { d: c.decided, r: c.docRequests })
  await page.goto(BASE + '/?out=1', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  if (!(await page.getByTestId('notice-row').count())) await page.getByTestId('today-notices-open').first().click()
  await page.getByTestId('notice-row').first().waitFor()
  const body = await page.getByTestId('notice-sheet').innerText()
  check('C5 그러면 보낼 안내에 한 번 더', /한솔테크/.test(body), body.slice(0, 300))
  await close()
}
check('C7 화면 오류 0', errs.length === 0, errs)
await browser.close()
console.log(`\ncaresay: ${pass} 통과 · ${fail} 실패`)
process.exit(fail ? 1 : 0)
