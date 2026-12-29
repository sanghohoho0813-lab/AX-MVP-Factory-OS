/**
 * qa:kakao — D-1031 카톡 대화 붙여넣기(연습 모드 · 390 / 1440).
 *
 *   K1 오늘 대화창에 붙여 넣고 보내면 — AI 로 가지 않고 골라 적는 창 · 이름으로 업체 · 약속 · 서류(언제까지) · 내가 할 일 · 업체 사정
 *   K2 [기록에 남기기] → 업무 일기(내 대화 그대로) · 다음 약속 · 요청한 서류 두 줄(주시기로 / 부탁만) · 직원 수 · 할 일 → [되돌리기] 그 전 그대로
 *   K3 끈 것은 적지 않는다 · 같은 대화를 또 붙이면 새 말만 · 다 적은 대화면 저장 단추 꺼짐
 *   K4 업체 화면 업무 일기 [카톡 대화 붙여넣기] → 붙이는 칸 · 내보낸 파일 · 카톡이 아닌 파일은 안내
 *   K5 누가 고객인지 모르면 묻는다 · 또렷하지 않은 약속은 비우고 날짜 정하기 · 이미 적힌 약속은 저절로 안 바꿈
 *   K6 말로 '카톡 대화 붙여 넣을게' · AI 비서에 붙여 넣기 · 찾기에 붙여 넣기 · 업무 일기 칸 한 줄 안내
 *   K7 저장 실패하면 붙여 넣은 글 그대로 · 두 번 눌러도 한 벌
 *   K8 390 · 1440 넘침 0 · 단추 40px · JS 오류 0
 *   K10 카톡으로 받은 파일 → 기록을 남기면 이어서 [파일 고르기] → 그 업체 서류 올리기(고른 파일 그대로) · [나중에] 는 내일 할 일 한 줄 · 이미 서류함에 있는 파일은 빼고
 *   K9 붙여 넣는 순간 — 2,000자 넘는 대화도 맨 끝 말까지(오늘 · 찾기 · AI 비서 — 오른쪽 AI 도우미는 qa:voicecmd) · 다른 업체 화면이면 어느 업체인지 묻기 · 셋이 있는 방은 나를 묻기 · 어젯밤 대화는 어제로 · 다른 기기에서 적은 약속 지킴 · 비밀번호 0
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
    console.log('FAIL ', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1100))
  }
}
const CLIENTS = 'axmvp.v1.operations_clients'
const T = '2026-12-30'
const browser = await chromium.launch()
const errs = []
const open = async (phone) => {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  await ctx.clock.install({ time: new Date(`${T}T10:00:00+09:00`) })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await p.evaluate(seedScript())
  return p
}
let page = await open(true)
const T_ = (id) => page.getByTestId(id)
const shot = async (name) => {
  if (!SHOTS) return
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const flat = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim()
const all = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CLIENTS)
const one = async (id) => (await all()).find((c) => c.id === id)
const edit = (id, patch) => page.evaluate(({ k, id, patch }) => { const l = JSON.parse(localStorage.getItem(k)); Object.assign(l.find((c) => c.id === id), patch); localStorage.setItem(k, JSON.stringify(l)) }, { k: CLIENTS, id, patch })
/** 이 브라우저의 업무 일기 — 저장 열쇠 이름을 몰라도 되게 */
const journal = (id) => page.evaluate((cid) => Object.keys(localStorage).flatMap((k) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v.filter((e) => e && e.entryType && e.clientId === cid) : [] } catch { return [] } }), id)
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
}
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = () => page.evaluate(() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] select, [role=dialog] label, [role=dialog] summary, [role=dialog] input[type=date]')].filter((e) => e.offsetParent && !e.querySelector('textarea, select') && e.getBoundingClientRect().height < 39.5 && !(e.tagName === 'LABEL' && e.getAttribute('for'))).map((e) => `${e.tagName} ${e.innerText?.slice(0, 20)} ${Math.round(e.getBoundingClientRect().height)}`))
const inner = () => page.evaluate(() => { const d = document.querySelector('[data-testid=kakao-sheet]'); return d ? d.scrollWidth - d.clientWidth : -1 })
const me = (t, at = '오후 3:10') => `[김상호] [${at}] ${t}`
const you = (t, at = '오후 3:12') => `[김한솔 대표] [${at}] ${t}`
const RAW = [
  '--------------- 2026년 12월 29일 화요일 ---------------',
  me('대표님, 정책자금 신청에 사업자등록증이랑 정관, 주주명부 부탁드립니다'),
  you('정관은 내일 보내드릴게요'),
  you('직원 12명이고 내년에 청년 2명 더 뽑을 계획이에요', '오후 3:14'),
  me('네 견적서도 내일까지 보내드리겠습니다', '오후 3:15'),
  me('다음 주 화요일 오후 2시에 방문드려도 괜찮으실까요?', '오후 3:16'),
  you('네 좋습니다', '오후 3:20'),
].join('\n')

const ids = (await all()).map((c) => [c.id, c.companyName, c.status])
const [A, B] = ids.filter((c) => c[2] === 'active')
// 사업자등록증은 이미 받아 둔 업체 — 다시 달라고 적지 않아야 한다
await edit(A[0], { representativeName: '김한솔', employeeCount: '', nextAction: '', nextActionDueDate: '', docRequests: [], notes: [] })
const before = await one(A[0])
const hadJournal = (await journal(A[0])).length

/* K1 오늘 대화창에 붙여 넣기 */
const llm = []
page.on('request', (r) => { if (/\/api\//.test(r.url())) llm.push(r.url()) })
await go('/')
const box = page.getByTestId('home-ask').locator('textarea')
await box.click()
await box.fill(RAW)
await box.press('Enter')
await T_('kakao-sheet').waitFor()
await T_('kakao-next').waitFor()
await shot('kk-01-read')
const sheet = await flat(T_('kakao-sheet'))
check('K1a 이름으로 업체 · 약속(말한 날부터 센 다음 주 화요일) · 서류(내일 = 12/30까지) · 내가 할 일 · 업체 사정', (await T_('kakao-client').inputValue()) === A[0] && /1월 5일|1\/5/.test(sheet) && sheet.includes('정관 · 12/30까지 주시기로') && sheet.includes('주주명부') && sheet.includes('이미 받아 둔 것은 뺐어요 — 사업자등록증') && sheet.includes('견적서 보내기') && sheet.includes('12명'), sheet)
check('K1b 질문칸은 비우고 AI 로 보내지 않는다', (await box.inputValue()) === '' && llm.filter((u) => /assist|ai-run/.test(u)).length === 0, llm)
check('K1c 창 넘침 0 · 40px', (await wide()) <= 0 && (await inner()) <= 0 && (await small()).length === 0, [await wide(), await inner(), await small()])

/* K2 저장 → 되돌리기 */
const saveBtn = T_('kakao-save')
await saveBtn.dblclick()
await page.waitForFunction(({ k, id }) => JSON.parse(localStorage.getItem(k)).find((c) => c.id === id)?.nextActionDueDate === '2027-01-05', { k: CLIENTS, id: A[0] })
await page.waitForTimeout(500)
const saved = await one(A[0])
const rows = await journal(A[0])
const reqs = saved.docRequests.map((r) => `${r.items.map((i) => i.label).join()}@${r.dueOn ?? ''}`)
await shot('kk-02-saved')
check('K2a 다음 약속 · 요청한 서류 두 줄(주시기로 / 부탁만) · 직원 수 — 한 벌', saved.nextAction.includes('오후 2시') && reqs.length === 2 && reqs.includes('정관@2026-12-30') && reqs.includes('주주명부@') && saved.employeeCount.includes('12'), [saved.nextAction, reqs, saved.employeeCount])
check('K2b 업무 일기 한 줄(대화 그대로 · 말한 날) + 할 일 한 줄(내일까지) — 두 번 눌러도 한 벌', rows.length === hadJournal + 2 && rows.some((e) => e.content.startsWith('카톡으로 이야기함') && e.entryDate === '2026-12-29' && e.content.includes('고객: 정관은 내일')) && rows.some((e) => e.entryType === 'follow_up' && e.content === '견적서 보내기' && e.dueDate === '2026-12-30'), rows.map((e) => [e.content.slice(0, 60), e.dueDate]))
await page.getByRole('button', { name: '되돌리기' }).first().click()
await page.waitForFunction(({ k, id }) => !JSON.parse(localStorage.getItem(k)).find((c) => c.id === id)?.nextActionDueDate, { k: CLIENTS, id: A[0] })
await page.waitForTimeout(400)
const undone = await one(A[0])
check('K2c [되돌리기] → 약속 · 서류 · 직원 수 · 일기 · 할 일 모두 그 전', (undone.docRequests ?? []).length === 0 && undone.employeeCount === before.employeeCount && (await journal(A[0])).length === hadJournal, [undone.docRequests, undone.employeeCount, (await journal(A[0])).length])

/* K3 끄기 · 또 붙여 넣기 */
const paste = async (raw) => {
  await go('/')
  await box.click()
  await box.fill(raw)
  await box.press('Enter')
  await T_('kakao-sheet').waitFor()
  await page.waitForTimeout(500)
}
await paste(RAW)
await T_('kakao-next-on').uncheck()
await T_('kakao-doc').nth(1).uncheck()
await T_('kakao-heard-on').uncheck()
await T_('kakao-save').click()
await T_('kakao-sheet').waitFor({ state: 'detached' })
const off = await one(A[0])
check('K3a 끈 약속 · 서류 · 사정은 적지 않는다', !off.nextActionDueDate && off.docRequests.length === 1 && off.employeeCount === before.employeeCount, [off.nextActionDueDate, off.docRequests.length, off.employeeCount])
await paste(RAW)
const keptAll = await flat(T_('kakao-sheet'))
check('K3b 다 적어 둔 대화 → 새로 적을 말이 없어요 · 저장 꺼짐', keptAll.includes('이미 다 적어 둔 대화') && (await T_('kakao-save').isDisabled()), keptAll)
await shot('kk-03-kept')
await paste(`${RAW}\n${you('재무제표도 금요일까지 챙겨드릴게요', '오후 5:01')}\n${you('혹시 벤처인증은 언제쯤 나올까요?', '오후 5:02')}`)
const more = await flat(T_('kakao-sheet'))
check('K3c 이어진 대화는 새 말만 — 새 서류 · 답 안 한 말은 오늘 할 일', more.includes('재무제표') && more.includes('1/1까지') && !more.includes('주주명부') && more.includes('카톡 답하기') && more.includes('적을 대화 2마디'), more)
await T_('kakao-save').click()
await T_('kakao-sheet').waitFor({ state: 'detached' })
check('K3d 새 말만 일기에 · 요청한 서류 +1', (await journal(A[0])).filter((e) => e.content.startsWith('카톡으로')).length === 2 && (await one(A[0])).docRequests.length === 2)

/* K4 업체 화면 */
await go(`/ops/clients/${B[0]}?tab=journal`)
await T_('journal-kakao').click()
await T_('kakao-text').waitFor()
await shot('kk-04-empty')
check('K4a 붙여 넣는 칸 · 넘침 0 · 40px', (await wide()) <= 0 && (await small()).length === 0, await small())
await T_('kakao-file').setInputFiles({ name: 'memo.txt', mimeType: 'text/plain', buffer: Buffer.from('그냥 메모예요') })
await page.waitForTimeout(300)
const notKakao = await flat(T_('kakao-sheet'))
await T_('kakao-file').setInputFiles({ name: 'KakaoTalkChats.txt', mimeType: 'text/plain', buffer: Buffer.from('박대표 님과 카카오톡 대화\n저장한 날짜 : 2026-12-30 09:00:11\n\n2026년 12월 28일 월요일\n2026년 12월 28일 오후 3:12, 김상호 : 급여대장 보내주실 수 있을까요?\n2026년 12월 28일 오후 3:15, 박대표 : 네 목요일까지 보내드릴게요\n') })
await T_('kakao-docs').waitFor()
const fileRead = await flat(T_('kakao-sheet'))
await shot('kk-05-file')
check('K4b 카톡이 아닌 파일은 안내 · 내보낸 파일은 바로 읽는다(업체를 다시 묻지 않음)', notKakao.includes('내보낸 대화가 아니에요') && fileRead.includes('급여대장') && fileRead.includes('12/31까지') && (await T_('kakao-client').count()) === 0, [notKakao, fileRead])
await T_('kakao-save').click()
await T_('kakao-sheet').waitFor({ state: 'detached' })
await page.waitForTimeout(500)
check('K4c 저장하면 업무 일기 탭에 바로 보인다', (await page.locator('main').innerText()).includes('카톡으로 이야기함'))

/* K5 모를 때 */
await edit(A[0], { nextAction: '계약서 전달 · 오후 4시', nextActionDueDate: '2027-01-07' })
await go(`/ops/clients/${A[0]}?tab=journal`)
await T_('journal-kakao').click()
await T_('kakao-text').fill('[햇살] [오후 6:12] 다음 주 수요일 오전 10시에 통화 가능하세요?\n[담쟁이] [오후 6:13] 네 좋아요')
await T_('kakao-who').waitFor()
await shot('kk-06-who')
const blockedWho = await T_('kakao-save').isDisabled()
await T_('kakao-who').getByRole('button', { name: '담쟁이' }).click()
await T_('kakao-next').waitFor()
const undated = await T_('kakao-day').count()
const nextLine = await flat(T_('kakao-next'))
check('K5a 고객이 누구인지 · 언제인지 모르면 그것만 묻는다', blockedWho && undated === 1)
check('K5b 이미 적힌 약속이 있으면 저절로 바꾸지 않는다(끈 채 · 무엇 대신인지)', !(await T_('kakao-next-on').isChecked()) && nextLine.includes('1/7 계약서 전달 대신'), nextLine)
await T_('kakao-day').fill('2026-12-22')
await page.waitForTimeout(200)
const pastRead = await T_('kakao-next').count()
check("K5c '다음 주' 는 말한 날부터 — 지난 약속은 적지 않는다", pastRead === 0 || (await flat(T_('kakao-next'))).includes('12월 30일') || (await flat(T_('kakao-next'))).includes('12/30') || (await flat(T_('kakao-next'))).includes('오늘'), pastRead ? await flat(T_('kakao-next')) : '')
await T_('kakao-again').click()
await T_('kakao-text').fill(`${me('다음 주 수요일 3시에 방문드려도 될까요?')}\n${you('수요일은 어렵습니다 목요일 어떠세요')}`)
await T_('kakao-next').waitFor()
const vague = await flat(T_('kakao-next'))
await T_('kakao-next-set').click()
await shot('kk-07-vague')
check('K5d 또렷하지 않은 약속은 비우고 처음 이야기한 날을 알린다 → [날짜 정하기](거절한 날을 미리 넣지 않는다)', vague.includes('또렷하지 않아') && vague.includes('1월 6일') && (await T_('kakao-save').isDisabled()), vague)
await T_('kakao-again').click()
await T_('kakao-text').fill(`${me('다음 주 수요일 3시에 방문드리겠습니다')}\n${you('네 알겠습니다')}\n${you('아 잠시만요 스케줄 확인 좀 해볼게요')}`)
await T_('kakao-next').waitFor()
const unsure = await flat(T_('kakao-next'))
const wasOff = !(await T_('kakao-next-on').isChecked())
await shot('kk-07b-unsure')
await T_('kakao-next-on').click()
await T_('kakao-next-off').waitFor()
check('K5e 그러자고 했다가 머뭇거린 약속은 끈 채 읽은 날을 보여 준다 → 맞으면 켠다', wasOff && unsure.includes('맞으면 켜 주세요') && unsure.includes('1월 6일') && (await T_('kakao-save').isEnabled()), unsure)

/* K6 다른 길 */
await go('/')
await box.click()
await box.fill('카톡 대화 붙여 넣을게')
await box.press('Enter')
await T_('kakao-text').waitFor()
check('K6a 말로 열기', true)
await go('/journal')
await page.getByLabel('기록 내용').fill(RAW)
await T_('capture-kakao').waitFor()
await shot('kk-08-capture')
await T_('capture-kakao-open').click()
await T_('kakao-sheet').waitFor()
check('K6b 업무 일기 칸에 붙이면 한 줄 안내 → 창', (await T_('kakao-client').inputValue()) === A[0])

/* K7 저장 실패 */
await go('/')
await edit(A[0], { nextAction: '', nextActionDueDate: '' })
await paste(`${me('주주명부 부탁드려요', '오후 8:10')}\n${you('넵', '오후 8:12')}`)
await page.evaluate((k) => {
  const set = Storage.prototype.setItem
  window.__restore = () => { Storage.prototype.setItem = set }
  Storage.prototype.setItem = function (key, v) { if (key === k) throw new Error('quota'); return set.call(this, key, v) }
}, CLIENTS)
const jBefore = (await journal(A[0])).length
await T_('kakao-save').click()
await page.waitForTimeout(700)
const stillOpen = await T_('kakao-sheet').count()
const jFail = (await journal(A[0])).length
await page.evaluate(() => window.__restore())
await T_('kakao-save').click()
await T_('kakao-sheet').waitFor({ state: 'detached' })
check('K7 저장 실패 → 창 · 글 그대로 · 일기만 남지 않음 → 다시 누르면 한 벌', stillOpen === 1 && jFail === jBefore && (await journal(A[0])).length === jBefore + 1, [stillOpen, jBefore, jFail, (await journal(A[0])).length])
check('K8a 390 넘침 0', (await wide()) <= 0)

/* K9 붙여 넣는 순간 */
/** 진짜 붙여 넣기 — 칸의 글자 수 한도에 걸리기 전에 */
const pasteInto = (loc, text) => loc.evaluate((el, t) => {
  el.focus()
  const dt = new DataTransfer()
  dt.setData('text/plain', t)
  const e = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
  return !el.dispatchEvent(e)
}, text)
const LONG = [...Array.from({ length: 60 }, (_, i) => (i % 2 ? you(`네 ${i}번 내용은 잘 알겠습니다 하나씩 살펴보고 있어요`, '오전 9:01') : me(`대표님 ${i}번 안내입니다 천천히 보시고 궁금하신 점 적어 두시면 됩니다`, '오전 9:00'))), you('정관은 내일 보내드릴게요', '오전 9:30'), me('다음 주 화요일 오후 2시에 방문드려도 괜찮으실까요?', '오전 9:31'), you('네 좋습니다', '오전 9:32')].join('\n')
await edit(A[0], { representativeName: '김한솔', nextAction: '', nextActionDueDate: '', docRequests: [] })
await go('/')
await box.click()
const taken = await pasteInto(box, LONG)
await T_('kakao-sheet').waitFor()
await T_('kakao-next').waitFor()
check('K9a 오늘 대화창 — 긴 대화(2,000자 넘음)도 붙여 넣는 순간 창으로 · 맨 끝 말까지', LONG.length > 2000 && taken && (await flat(T_('kakao-next'))).includes('1월 5일') && (await flat(T_('kakao-sheet'))).includes('정관') && (await box.inputValue()) === '', [LONG.length, await flat(T_('kakao-next'))])
await page.keyboard.press('Escape')

await go(`/ops/clients/${B[0]}?tab=journal`)
await T_('journal-kakao').click()
await T_('kakao-text').fill([me('대표님 다음 주 수요일 오후 4시에 방문드리겠습니다', '오전 9:20'), you('네 좋습니다', '오전 9:21')].join('\n'))
await T_('kakao-clash').waitFor()
await shot('kk-11-clash')
const clashText = await flat(T_('kakao-clash'))
const clashOff = await T_('kakao-save').isDisabled()
await T_('kakao-clash').getByRole('button', { name: B[1] }).click()
await page.waitForTimeout(200)
const keepHere = !(await T_('kakao-save').isDisabled())
await T_('kakao-clash').getByRole('button', { name: A[1] }).click()
await T_('kakao-save').click()
await T_('kakao-sheet').waitFor({ state: 'detached' })
await page.waitForTimeout(400)
check('K9b 다른 업체 화면에서 연 대화 — 말없이 그 업체에 적지 않고 묻는다 → 고른 업체에만', clashText.includes(`${A[1]} 분과 나눈 대화 같아요`) && clashOff && keepHere && (await one(A[0])).nextActionDueDate === '2027-01-06' && (await one(B[0])).nextActionDueDate !== '2027-01-06', [clashText, clashOff, keepHere])

await go(`/ops/clients/${A[0]}?tab=journal`)
await T_('journal-kakao').click()
await T_('kakao-text').fill([you('안녕하세요', '오전 9:40'), '[햇살] [오전 9:41] 재무제표는 제가 금요일까지 보내드릴게요', '[담쟁이] [오전 9:42] 견적서는 내일까지 보내드리겠습니다'].join('\n'))
await T_('kakao-me').waitFor()
await shot('kk-12-me')
const beforeMe = await flat(T_('kakao-sheet'))
const meOff = await T_('kakao-save').isDisabled()
await T_('kakao-me').getByRole('button', { name: '담쟁이' }).click()
await page.waitForTimeout(300)
const afterMe = await flat(T_('kakao-sheet'))
check('K9c 셋이 있는 방 — 나를 고르기 전에는 남의 말을 내 할 일로 적지 않는다(저장 꺼짐) → 고르면 내 말만', meOff && !beforeMe.includes('견적서 보내') && afterMe.includes('견적서 보내') && !afterMe.includes('재무제표 보내') && (await wide()) <= 0 && (await small()).length === 0, [beforeMe, afterMe])
await T_('kakao-again').click()
await T_('kakao-text').fill([me('내일 오전 11시에 전화드리겠습니다', '오후 9:10'), you('네 알겠습니다', '오후 9:12')].join('\n'))
await T_('kakao-day').waitFor()
check('K9d 아침에 붙여 넣은 어젯밤 대화는 어제로 — 내일 = 오늘', (await T_('kakao-day').inputValue()) === '2026-12-29' && (await flat(T_('kakao-next'))).includes('12월 30일'), [await T_('kakao-day').inputValue(), await flat(T_('kakao-next'))])
await T_('kakao-again').click()
await T_('kakao-text').fill([you('홈택스 비번 hansol77!! 인데 로그인 좀 확인해주세요', '오전 9:50'), me('비밀번호 하나 더 알려주시겠어요?', '오전 9:51'), you('hansol88!!', '오전 9:52')].join('\n'))
await page.waitForTimeout(400)
const secretSheet = await flat(T_('kakao-sheet'))
await T_('kakao-save').click()
await T_('kakao-sheet').waitFor({ state: 'detached' })
await page.waitForTimeout(400)
check('K9e 비밀번호는 창 · 할 일 · 일기 어디에도 남지 않는다', !/hansol(77|88)/.test(secretSheet) && !/hansol(77|88)/.test(await page.evaluate(() => JSON.stringify(localStorage))), secretSheet)

await edit(A[0], { nextAction: '', nextActionDueDate: '' })
await go(`/ops/clients/${A[0]}?tab=journal`)
await T_('journal-kakao').click()
await T_('kakao-text').fill([me('다음 주 목요일 오후 4시에 방문드리겠습니다', '오전 9:55'), you('네 알겠습니다', '오전 9:56')].join('\n'))
await T_('kakao-next').waitFor()
await edit(A[0], { nextAction: '계약 미팅 · 오전 10시', nextActionDueDate: '2026-12-31' })
await T_('kakao-save').click()
await T_('kakao-sheet').waitFor({ state: 'detached' })
const kept9 = (await page.locator('body').innerText()).includes('다른 곳에서 적은 것을 그대로')
check('K9f 창을 연 뒤 다른 기기에서 적은 약속은 덮지 않고 알린다', (await one(A[0])).nextActionDueDate === '2026-12-31' && kept9, [(await one(A[0])).nextActionDueDate, kept9])
check('K9g 390 넘침 0', (await wide()) <= 0)

/* 1440 — AI 비서 · 찾기 */
page = await open(false)
await edit(A[0], { representativeName: '김한솔', nextAction: '', nextActionDueDate: '', docRequests: [] })
await go('/assistant')
const ask = page.getByLabel('AI 비서에게 말하기')
await ask.click()
await ask.fill(RAW)
await ask.press('Enter')
await T_('kakao-sheet').waitFor()
await T_('kakao-next').waitFor()
await shot('kk-09-assistant')
check('K6c AI 비서에 붙여 넣어도 같은 창 · 대화는 만들지 않는다', (await T_('kakao-client').inputValue()) === A[0] && (await ask.inputValue()) === '')
await page.keyboard.press('Escape')
await go('/money')
await page.keyboard.press('Control+k')
const find = page.getByRole('dialog').locator('input').first()
await find.fill(RAW.replace(/\n/g, ' '))
await page.waitForTimeout(500)
await page.keyboard.press('Enter')
await T_('kakao-sheet').waitFor({ timeout: 8000 }).catch(() => {})
check('K6d 찾기에 붙여 넣어도 같은 창 — 주소에 대화가 없다', (await T_('kakao-sheet').count()) === 1 && !decodeURIComponent(page.url()).includes('사업자등록증'), page.url())
await shot('kk-10-find')
await page.keyboard.press('Escape')
await go('/money')
await page.keyboard.press('Control+k')
await find.fill(RAW.replace(/\n/g, ' '))
await page.waitForTimeout(500)
check('K9h 찾기 목록에 대화를 통째로 AI 에 묻는 줄이 없다', !(await flat(page.getByRole('dialog').first())).includes('이대로 묻기'))
await find.fill('')
const PHONE = '2026년 12월 29일 오후 3:16, 김상호 : 다음 주 화요일 오후 2시에 방문드려도 괜찮으실까요?\n2026년 12월 29일 오후 3:20, 김한솔 대표 : 네 좋습니다'
await pasteInto(find, PHONE)
await T_('kakao-next').waitFor({ timeout: 8000 }).catch(() => {})
check('K9i 찾기 칸(한 줄)에 휴대폰에서 내보낸 글을 붙여도 줄이 붙지 않는다', (await T_('kakao-next').count()) === 1 && (await flat(T_('kakao-next'))).includes('1월 5일'))
await go('/assistant')
await ask.click()
await pasteInto(ask, LONG)
await T_('kakao-next').waitFor({ timeout: 8000 }).catch(() => {})
check('K9j AI 비서도 붙여 넣는 순간 창으로', (await T_('kakao-next').count()) === 1 && (await ask.inputValue()) === '')
/* K10 카톡으로 받은 파일 → 서류함(D-1036) */
{
  const file = (name) => [you(`파일: ${name}`, '오후 6:10')].join('\n')
  const talk = (n) => [RAW, you('요청하신 거 보냅니다', '오후 6:09'), file(`사업자등록증_${n}.pdf`), file(`재무제표_${n}.pdf`), you('사진 2장', '오후 6:11')].join('\n')
  await page.context().close()
  page = await open(true)
  await go('/')
  await edit(A[0], { representativeName: '김한솔', nextAction: '', nextActionDueDate: '', docRequests: [], notes: [] })
  await go('/')
  const b1 = page.getByTestId('home-ask').locator('textarea')
  await b1.click()
  await b1.fill(talk('A'))
  await b1.press('Enter')
  await T_('kakao-sheet').waitFor()
  await page.waitForTimeout(500)
  const line = await flat(T_('kakao-files'))
  check('K10a 읽은 창에 받은 파일 수 · 이름 · 이어진다는 말', line.includes('파일 3개') && line.includes('사업자등록증_A.pdf') && line.includes('서류함에 넣는 창으로'), line)
  await T_('kakao-save').click()
  await T_('kakao-files-step').waitFor({ timeout: 8000 })
  const step = await flat(T_('kakao-files-step'))
  await shot('kk-10-files')
  check('K10b 기록을 남기면 이어서 받은 파일 — 이름 · 사진 · 하나뿐인 진한 단추 · 넘침 0 · 40px', step.includes('사업자등록증_A.pdf') && step.includes('재무제표_A.pdf') && step.includes('사진') && step.includes('파일 고르기') && (await wide()) <= 0 && (await inner()) <= 0 && (await small()).length === 0, [step, await small()])
  await T_('kakao-files-later').click()
  await page.waitForTimeout(700)
  const later = (await journal(A[0])).filter((e) => e.content.startsWith('카톡으로 받은 서류 넣기'))
  check('K10c [나중에] → 내일 할 일 한 줄 · 창 닫힘 · 서류함은 그대로(받은 것으로 적지 않는다)', later.length === 1 && later[0].dueDate === '2026-12-31' && later[0].content.includes('외 2개') && (await T_('kakao-files-step').count()) === 0 && !Object.values((await one(A[0])).documents ?? {}).some((d) => /_A\.pdf/.test(d.fileName ?? '')), later)
  // 새 파일이 든 대화 → 바로 고른다
  await b1.click()
  await b1.fill(talk('B'))
  await b1.press('Enter')
  await T_('kakao-sheet').waitFor()
  await page.waitForTimeout(500)
  await T_('kakao-save').click()
  await T_('kakao-files-step').waitFor({ timeout: 8000 })
  await T_('kakao-files-input').setInputFiles([
    { name: '사업자등록증_B.txt', mimeType: 'text/plain', buffer: Buffer.from('사업자등록증\n등록번호 : 123-81-45678\n법인명(단체명) : 한솔테크 주식회사\n대표자 : 김한솔\n개업연월일 : 2019 년 03 월 04 일\n') },
  ])
  await page.waitForURL(/\/ops\/clients\//, { timeout: 8000 })
  await page.waitForTimeout(2500)
  const main = await flat(page.locator('body'))
  await shot('kk-10-upload')
  const now10 = await one(A[0])
  check('K10d 고른 파일은 그 업체 서류 올리기로 — 읽고 칸에', page.url().includes(A[0]) && (main.includes('사업자등록증_B.txt') || Object.values(now10.documents ?? {}).some((d) => d.fileName === '사업자등록증_B.txt')), main.slice(0, 700))
}

check('K8b 1440 넘침 0 · JS 오류 0', (await wide()) <= 0 && errs.length === 0, errs)

console.log(`\nqa:kakao — PASS ${pass} · FAIL ${fail}`)
await browser.close()
process.exit(fail ? 1 : 0)
