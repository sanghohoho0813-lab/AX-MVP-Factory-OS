/**
 * qa:postleads — D-1047 어느 글을 보고 상담 신청이 왔는지(연습 모드 · 시계 2026-12-30 고정).
 *
 *   W1 끝인사에 상담 신청 주소가 있으면 — 글을 열 때 '본인 댓글' 에 글마다 다른 주소 · 내가 쓴 본인 댓글은 그대로 · 저장해 둔 글을 열어도
 *   W2 남긴 말의 표시 → 업체 화면 · 첫 인사 판 · 미팅 준비 '본 글 …' · 보내는 글에는 0 · 표시 글자는 화면에 0
 *   W3 글 기록 '상담 신청 n곳 · 계약 m곳' · 문의 수(손으로 적은 것과 큰 쪽) → [비슷한 글 쓰기](마케팅 첫 화면 한 줄은 구독 계정 화면이라 구독 계정 걷기에서)
 *   W4 글을 지웠거나 못 찾으면 말하지 않음 · 표시 없는 업체는 예전 그대로 · 390/1440 넘침 0 · 오류 0
 *   W5 올린 글을 연 채 새 글을 쓰고 저장하면 새 글로(예전 글 · 조회 수를 덮지 않음)
 *   진짜 주소로 신청 → 저절로 이어지는 것은 구독 계정 걷기(CUSTWALK_ONLY=post)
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
  if (c) { pass++; console.log('PASS ', n) } else { fail++; console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700)) }
}
const CLIENTS = 'axmvp.v1.operations_clients'
const MOD = (b) => `axmvp.module.${b}`
const T = '2026-12-30'
const ASK = 'https://os.example.com/ask/ab12cd34ef56gh78jk90'
const browser = await chromium.launch()
const errs = []
const asked = []
const open = async (width) => {
  const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 1000 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', ...(width < 600 ? { hasTouch: true, isMobile: true } : {}) })
  await ctx.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  page.on('dialog', (d) => { asked.push(d.message()); void d.accept() })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  return { ctx, page }
}
const flat = async (l) => (await l.innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
const { ctx, page } = await open(390)
page.setDefaultTimeout(8000)
const T_ = (id, p = page) => p.getByTestId(id)
const go = async (u, p = page) => { await p.goto(BASE + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(400) }
const shot = async (n, p = page) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` }).catch(() => {})
const over = (p = page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const row = (id, data) => ({ id, createdAt: `${T}T00:00:00Z`, updatedAt: `${T}T00:00:00Z`, data })
const put = (p, k, v) => p.evaluate(({ k, v }) => localStorage.setItem(k, JSON.stringify(v)), { k, v })
const thread = (o) => ({ savedAt: '2026-12-20T00:00:00Z', template: 'A', goal: 'reach', topic: '', tag: '', body: '', selfComment: '', checks: [], status: 'posted', postedOn: '2026-12-20', stats: { views: 100, likes: null, replies: null, reposts: null, shares: null, inquiries: null }, source: 'hand', ...o })

/* W1 글마다 다른 주소 */
const brandKey = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith('axmvp.module.brand')) ?? 'axmvp.module.brand.profile')
const brand = (await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), brandKey))[0]
await put(page, brandKey, [row(brand?.id ?? 'brand_local', { ...(brand?.data ?? {}), ending: `상담 신청: ${ASK}` })])
await put(page, MOD('marketing.threads'), [row('thr_draft1', thread({ status: 'draft', postedOn: '', topic: '벤처인증', body: '벤처인증, 언제 하면 좋을까요\n짧게 적어 둡니다.' }))])
await go('/marketing/threads')
if (await T_('thr-hand').count()) await T_('thr-hand').click()
await T_('thr-body').waitFor()
await T_('thr-body').pressSequentially('첫')
const reply = await T_('thr-comment').inputValue()
check('W1 빈 글 칸에 쓰기 시작하면 본인 댓글에 이 글만의 주소', new RegExp(`^상담 신청: ${ASK}\\?from=threads&p=[2-9a-z]{7}$`).test(reply), reply)
await T_('thr-comment').fill('제가 직접 쓴 댓글')
await T_('thr-body').fill('첫 줄입니다\n둘째 줄')
await T_('thr-save').click()
await page.waitForTimeout(500)
const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((r) => r.data), MOD('marketing.threads'))
check('W1b 내가 쓴 본인 댓글은 그대로 저장', saved.some((p) => p.selfComment === '제가 직접 쓴 댓글' && p.body.startsWith('첫 줄입니다')), saved)
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (/thread.*draft|draft.*thread/i.test(k)) localStorage.removeItem(k) })
await go('/marketing/threads?open=thr_draft1')
await T_('thr-comment').waitFor()
const opened = await T_('thr-comment').inputValue()
check('W1c 써 둔 글을 열어도 그 글만의 주소(댓글이 비어 있을 때만)', /\?from=threads&p=[2-9a-z]{7}$/.test(opened) && opened !== reply, opened)

/* W2 업체 쪽 */
const pA = /p=([2-9a-z]{7})/.exec(reply)[1]
const pB = /p=([2-9a-z]{7})/.exec(opened)[1]
await put(page, MOD('marketing.threads'), [
  row('thr_a', thread({ topic: '퇴직금 준비', body: '퇴직금, 미리 준비하면 부담이 줄어요\n둘째 줄', selfComment: `상담 신청: ${ASK}?from=threads&p=${pA}`, stats: { views: 1200, likes: 10, replies: 2, reposts: 0, shares: 0, inquiries: 1 } })),
  row('thr_draft1', thread({ topic: '벤처인증', body: '벤처인증, 언제 하면 좋을까요', postedOn: '2026-12-22' })),
])
const ids = await page.evaluate(({ k, pA, pB }) => {
  const l = JSON.parse(localStorage.getItem(k))
  const at = '2026-12-29T01:00:00.000Z'
  const lead = (c, code, over = {}) => Object.assign(c, { status: 'waiting', createdAt: at, archivedAt: null, contract: null, fees: [], notices: {}, decided: {}, services: {}, docRequests: [], nextAction: '상담 신청 — 연락드리기', nextActionDueDate: '2026-12-30', activity: [], notes_list: [], sales: { stage: 'lead', source: '스레드', referrer: '', interests: [], concern: code ? `(글 ${code}) 퇴직금이 궁금해요` : '그냥 문의드려요', expectedFee: null, history: [{ at, from: null, to: 'lead' }], movedAt: at } }, over)
  const keep = l.slice(0, 5)
  lead(keep[0], pA)
  lead(keep[1], pA, { status: 'active', contract: { signedAt: '2026-12-30', kind: 'cash', cashAmount: null, policies: [], note: '', endsAt: '' }, nextAction: '', nextActionDueDate: '' })
  lead(keep[2], pB)
  lead(keep[3], 'zzzzzzz')
  lead(keep[4], '')
  localStorage.setItem(k, JSON.stringify(keep))
  return keep.map((c) => [c.id, c.companyName])
}, { k: CLIENTS, pA, pB })
await go(`/ops/clients/${ids[0][0]}`)
await T_('from-post').waitFor()
const cl = await flat(T_('from-post'))
await shot('client')
const mainText = await flat(page.locator('main'))
check('W2 업체 화면 — 본 글 한 줄 · 남긴 말에 표시 글자 0', cl.startsWith('본 글 스레드 12/20 ‘퇴직금, 미리 준비하면 부담이 줄어요’') && !mainText.includes(pA) && mainText.includes('퇴직금이 궁금해요'), { cl })
await go(`/ops/clients/${ids[3][0]}`)
await page.waitForTimeout(500)
check('W4 글을 못 찾으면 말하지 않는다', (await T_('from-post').count()) === 0 && !(await flat(page.locator('main'))).includes('zzzzzzz'))
await go(`/ops/clients/${ids[4][0]}`)
check('W4b 표시 없는 업체는 예전 그대로', (await T_('from-post').count()) === 0)
await go(`/sales/meeting?client=${ids[0][0]}`)
await page.waitForTimeout(500)
check('W2b 미팅 준비에도', (await T_('from-post').count()) >= 1, page.url())
await shot('prep')
await go('/')
await T_('today-notices-open').first().click()
const helloRow = page.locator('[data-testid="notice-row"][data-kind="hello"]').filter({ hasText: ids[0][1] }).first()
await helloRow.getByTestId('from-post').waitFor()
const hello = await flat(helloRow)
await shot('hello')
check('W2c 첫 인사 판에도 — 보낼 글에는 글 이야기 0', hello.includes('본 글 스레드 12/20') && !(await flat(helloRow.locator('pre, textarea, [data-testid=notice-text]').first())).includes('본 글'), hello)

/* W3 글 쪽 */
await go('/marketing/threads?tab=records')
await T_('thr-rec-came').first().waitFor()
const recs = (await T_('thr-rec-item').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '))
await shot('records')
check('W3 글 기록 — 상담 신청 2곳 · 계약 1곳 / 다른 글 1곳', recs.some((t) => t.includes('퇴직금') && t.includes('상담 신청 2곳 · 계약 1곳')) && recs.some((t) => t.includes('벤처인증') && /상담 신청 1곳(?! · 계약)/.test(t)), recs)
check('W3b 390 옆 넘침 0 · 글자 15px 이상 · [비슷한 글 쓰기] 40px', (await over()) <= 0 && (await T_('thr-rec-came').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize))) >= 15 && (await T_('thr-rec-again').first().evaluate((e) => Math.round(e.getBoundingClientRect().height))) >= 40)
await T_('thr-rec-item').filter({ hasText: '퇴직금' }).first().getByTestId('thr-rec-again').click()
await T_('thr-qs-topic').waitFor()
check('W3c [비슷한 글 쓰기] → 그 주제를 들고', (await T_('thr-qs-topic').inputValue()) === '퇴직금 준비', await T_('thr-qs-topic').inputValue())
/* W5 올린 글을 연 채로 새 글을 쓰고 저장 → 예전 글 · 숫자 그대로 */
await go('/marketing/threads?open=thr_a')
await T_('thr-body').waitFor()
await T_('thr-body').fill('가수금, 정리할 때가 따로 있어요\n결산 전에 통장부터 맞춰 봅니다.\n이번 달에 하나만 해 보세요.')
await T_('thr-posted').click()
await page.waitForTimeout(700)
const after = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((r) => ({ id: r.id, ...r.data })), MOD('marketing.threads'))
const keep = after.find((p) => p.id === 'thr_a')
const made = after.find((p) => p.body.startsWith('가수금, 정리할'))
check('W5 올린 글을 연 채 새로 쓴 글은 새 글로 · 예전 글과 조회 수는 그대로', keep?.body.startsWith('퇴직금, 미리') && keep.stats.views === 1200 && !!made && made.id !== 'thr_a' && made.stats.views === null && made.postedOn === T, after)
await go('/marketing/threads?open=thr_a')
await T_('thr-body').waitFor()
await T_('thr-body').fill((await T_('thr-body').inputValue()).replace('둘째 줄', '둘째 줄을 고쳤어요'))
await T_('thr-save').click()
await page.waitForTimeout(600)
const fixed = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((r) => ({ id: r.id, ...r.data })), MOD('marketing.threads'))
check('W5b 한 줄 고친 것은 그 글 그대로(새 글 0)', fixed.length === after.length && fixed.find((p) => p.id === 'thr_a')?.body.includes('고쳤어요'), fixed.length)
const state = await ctx.storageState()
await ctx.close()

/* 1440 */
const pc = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', storageState: state })
await pc.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
const w = await pc.newPage()
w.on('dialog', (d) => { asked.push(d.message()); void d.accept() })
w.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
await go('/marketing/threads?tab=records', w)
await T_('thr-rec-came', w).first().waitFor()
await shot('records-1440', w)
check('W4c 1440 글 기록 넘침 0', (await over(w)) <= 0)
await go(`/ops/clients/${ids[0][0]}`, w)
await T_('from-post', w).waitFor()
await shot('client-1440', w)
await T_('from-post-open', w).click()
await T_('thr-body', w).waitFor()
check('W4d [글 보기] → 그 글이 글 칸에', (await T_('thr-body', w).inputValue()).startsWith('퇴직금, 미리 준비하면'), w.url())
console.log('물은 것', JSON.stringify(asked))
check('W4e 오류 0', errs.length === 0, errs)
await pc.close()
await browser.close()
console.log(`\npostleads e2e: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
