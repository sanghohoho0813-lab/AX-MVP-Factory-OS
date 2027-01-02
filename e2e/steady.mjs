/**
 * 튼튼하게 (D-122) — 저장이 실패해도 적은 것이 남고, 한 번 스쳐서는 지워지지 않는다.
 *
 *   node e2e/steady.mjs <baseUrl>
 *
 * 저장 실패는 브라우저 저장소 쓰기를 일부러 막아 흉내 낸다(window.__failKey 에 적힌 키만).
 *
 * 지키려는 것
 *   1. 수금 항목 — 저장이 실패하면 적은 금액이 그대로 · 되면 비워진다 · 소수점 붙여넣기는 100배가 되지 않는다
 *   2. 수금 항목 삭제는 한 번 더 묻고, 지우면 무엇을 얼마 지웠는지 활동 기록에 남는다
 *   3. 계약 정보 시트 — 저장이 실패하면 닫히지 않는다
 *   4. 메모 — 수정 · 삭제 단추에 글자, 삭제는 한 번 더 묻는다, 빈 글로는 저장되지 않는다
 *   5. 업무 기록(업체) — 저장이 실패하면 적은 글이 남는다
 *   6. 오늘 화면 기록 — 수정 · 고정 · 삭제에 글자, 삭제는 확인 창
 *   7. 할 일 시트 — 삭제는 한 번 더 묻는다 · 미래 할 일을 미루면 앞당겨지지 않는다
 *   8. 서류 칸 · 지원사업 삭제도 묻는다
 *   9. (2묶음) 영업 단계를 옮기면 '되돌리기' · 달력 '할 일로 넣기' 글자 · 업체 상세 탭 줄 '›' ·
 *      전략 목록 12 + 더 보기 · 정산 체크 칸 '지급' 글자
 *  10. (D-125) 업무 일기 화면 저장 실패 → 적은 글 남음 · 업체 메모 · 회사 사정 · 제안 고르던 것은 다른 화면에 다녀와도 남음 ·
 *      회사 사정 칸이 다른 업체로 넘어가지 않음 · 계약 완료 시트 수수료 3.3% 를 칠 수 있음
 *  11. (D-217) 연구소 기록 — 두 창에서 따로 적어도 둘 다 남고, 한 창에서 지운 것은 다른 창 저장으로 되살아나지 않는다
 */

import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) { pass++; console.log('PASS ', n) }
  else { fail++; console.log('FAIL ', n, d ?? '') }
}
const CLIENTS = 'axmvp.v1.operations_clients'
const JOURNAL = 'axmvp.v1.ops_journal_entries'
const clients = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), CLIENTS)
const journal = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), JOURNAL)
const failOn = (page, key) => page.evaluate((k) => { window.__failKey = k }, key)

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })

for (const [w, mob] of [[1440, false], [390, true]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, isMobile: mob, hasTouch: mob, locale: 'ko-KR' })
  // 저장 실패 흉내 — 이 키에 쓰는 것만 막는다
  await ctx.addInitScript(() => {
    const orig = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      if (window.__failKey && k === window.__failKey) throw new Error('저장 실패(시험)')
      return orig.call(this, k, v)
    }
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  const tag = `(${w})`

  /* 1 · 2 수금 */
  await page.goto(BASE + '/ops/clients/cli_daum?tab=fees', { waitUntil: 'networkidle' })
  // D-140: 한 줄 직접 넣기는 접혀 있다
  await page.getByTestId('fee-add-open').click()
  const amount = page.locator('#fee-new-amount')
  await amount.waitFor()
  await amount.fill('3,300,000.00')
  check(`수금: 소수점 붙여넣기는 100배가 되지 않는다 ${tag}`, (await amount.inputValue()) === '3,300,000', await amount.inputValue())
  const before = (await clients(page)).find((c) => c.id === 'cli_daum').fees.length
  await failOn(page, CLIENTS)
  await page.getByRole('button', { name: '추가', exact: true }).click()
  await page.waitForTimeout(700)
  check(`수금: 저장이 실패하면 적은 금액이 남는다 ${tag}`, (await amount.inputValue()) === '3,300,000', await amount.inputValue())
  await failOn(page, null)
  await page.getByRole('button', { name: '추가', exact: true }).click()
  await page.waitForTimeout(700)
  const afterAdd = (await clients(page)).find((c) => c.id === 'cli_daum').fees
  check(`수금: 되면 저장 · 칸이 비워진다 ${tag}`, afterAdd.length === before + 1 && afterAdd.some((f) => f.amount === 3_300_000) && (await amount.inputValue()) === '', `${before} → ${afterAdd.length}`)

  // D-140: 지우기는 '고치기' 안에 있다
  await page.getByTestId('fee-line').first().getByRole('button', { name: /고치기$/ }).click()
  const del = page.getByTestId('fee-delete').first()
  await del.click()
  check(`수금 삭제: 한 번 더 묻는다(아직 그대로) ${tag}`, (await page.getByTestId('fee-delete-yes').count()) === 1 && (await clients(page)).find((c) => c.id === 'cli_daum').fees.length === afterAdd.length)
  await page.getByTestId('fee-delete-yes').click()
  await page.waitForTimeout(600)
  const afterDel = (await clients(page)).find((c) => c.id === 'cli_daum')
  check(`수금 삭제: 지우면 하나 줄고 활동 기록에 남는다 ${tag}`, afterDel.fees.length === afterAdd.length - 1 && afterDel.activity.some((a) => a.text.startsWith('수금 항목 삭제')), afterDel.activity[0]?.text)

  /* 3 계약 정보 시트 */
  await page.goto(BASE + '/ops/clients/cli_daum', { waitUntil: 'networkidle' })
  const contractBtn = page.getByRole('button', { name: /계약 (정보 )?(적기|고치기)/ }).first()
  if ((await contractBtn.count()) > 0) {
    await contractBtn.click()
    const sheet = page.getByRole('dialog')
    await sheet.waitFor()
    await failOn(page, CLIENTS)
    await sheet.getByRole('button', { name: '저장', exact: true }).click()
    await page.waitForTimeout(700)
    check(`계약 시트: 저장이 실패하면 닫히지 않는다 ${tag}`, await sheet.isVisible())
    await failOn(page, null)
    await sheet.getByRole('button', { name: '저장', exact: true }).click()
    await page.waitForTimeout(700)
    check(`계약 시트: 되면 닫힌다 ${tag}`, (await page.getByRole('dialog').count()) === 0)
  } else {
    check(`계약 시트: 여는 단추가 있다 ${tag}`, false)
  }

  /* 4 · 5 기록 탭 — 업무 기록 · 메모 */
  await page.goto(BASE + '/ops/clients/cli_daum?tab=journal', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const cap = page.locator('textarea').first()
  await cap.fill('시험 기록 — 저장 실패해도 남아야 함')
  await failOn(page, JOURNAL)
  await page.getByRole('button', { name: '기록', exact: true }).first().click()
  await page.waitForTimeout(600)
  check(`업체 기록: 저장이 실패하면 적은 글이 남는다 ${tag}`, (await cap.inputValue()).includes('저장 실패해도'))
  await failOn(page, null)
  await page.getByRole('button', { name: '기록', exact: true }).first().click()
  await page.waitForTimeout(600)
  check(`업체 기록: 되면 저장 · 비워진다 ${tag}`, (await cap.inputValue()) === '' && (await journal(page)).some((j) => j.content.includes('저장 실패해도')))

  // D-126: 업무 일기 탭에는 기록 칸 하나만 — 예전 메모는 보이고 고칠 수 있다(메모를 시드로 넣어 확인)
  await page.evaluate((k) => {
    const list = JSON.parse(localStorage.getItem(k) ?? '[]')
    const r = list.find((c) => c.id === 'cli_daum')
    const now = new Date().toISOString()
    r.notes_list = [...(r.notes_list ?? []), { id: 'n_test_one', text: '시험 메모 하나', pinned: false, createdAt: now, updatedAt: now }]
    localStorage.setItem(k, JSON.stringify(list))
  }, CLIENTS)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  check(`업무 일기 탭: 새 메모 칸은 없고 기록 칸 하나 ${tag}`, (await page.getByRole('button', { name: '메모 추가' }).count()) === 0 && (await page.getByLabel('기록 내용').count()) === 1)
  const noteLi = page.locator('li', { hasText: '시험 메모 하나' })
  check(`메모: 고치기 · 지우기 단추에 글자 ${tag}`, (await noteLi.getByRole('button', { name: '고치기' }).count()) === 1 && (await noteLi.getByRole('button', { name: '지우기' }).count()) === 1)
  await noteLi.getByRole('button', { name: '고치기' }).click()
  // 고치는 동안에는 글이 칸 안에 있다 — 칸이 있는 줄로 찾는다
  const editLi = page.locator('li').filter({ has: page.locator('textarea') }).filter({ has: page.getByRole('button', { name: '취소' }) }).last()
  const editBox = editLi.locator('textarea')
  await editBox.fill('   ')
  check(`메모: 빈 글로는 저장되지 않는다 ${tag}`, await editLi.getByRole('button', { name: '저장' }).isDisabled())
  await editBox.fill('시험 메모 하나 (고침)')
  await failOn(page, CLIENTS)
  await editLi.getByRole('button', { name: '저장' }).click()
  await page.waitForTimeout(700)
  await failOn(page, null)
  check(`메모: 수정 저장이 실패하면 고치던 칸이 남는다 ${tag}`, (await page.locator('textarea').evaluateAll((els) => els.some((e) => e.value.includes('(고침)')))))
  await editLi.getByRole('button', { name: '저장' }).click()
  await page.waitForTimeout(600)
  const noteLi2 = page.locator('li', { hasText: '시험 메모 하나 (고침)' })
  await noteLi2.getByRole('button', { name: '지우기' }).click()
  check(`메모: 삭제는 한 번 더 묻는다 ${tag}`, ((await noteLi2.innerText()) ?? '').includes('이 메모를 지울까요?'))
  await noteLi2.getByRole('button', { name: '네, 지웁니다' }).click()
  await page.waitForTimeout(600)
  check(`메모: 지우면 사라진다 ${tag}`, (await page.locator('li', { hasText: '시험 메모 하나 (고침)' }).count()) === 0)

  /* 6 오늘 화면 기록 */
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const qc = page.getByPlaceholder(/무슨 일이 있었나요/).first()
  await qc.fill('오늘 시험 기록')
  await page.getByRole('button', { name: '기록', exact: true }).first().click()
  await page.waitForTimeout(600)
  const row = page.locator('li', { hasText: '오늘 시험 기록' }).first()
  // D-692 고치기 · 고정 · 지우기는 줄 오른쪽 ⋯ 안에 — 열면 글자 그대로(아이콘만 두지 않는다)
  await row.getByRole('button', { name: '이 기록 관리' }).click()
  check(`오늘 기록: ⋯ 안 고치기 · 고정 · 지우기에 글자 ${tag}`, (await row.getByRole('menuitem', { name: '고치기' }).count()) === 1 && (await row.getByRole('menuitem', { name: '고정' }).count()) === 1 && (await row.getByRole('menuitem', { name: '지우기' }).count()) === 1)
  await row.getByRole('menuitem', { name: '지우기' }).click()
  const dlg = page.getByRole('dialog')
  check(`오늘 기록: 삭제는 확인 창 ${tag}`, (await dlg.count()) === 1 && ((await dlg.innerText()) ?? '').includes('오늘 시험 기록'))
  await dlg.getByRole('button', { name: '취소' }).click()
  check(`오늘 기록: 취소하면 그대로 ${tag}`, (await journal(page)).some((j) => j.content === '오늘 시험 기록'))

  /* 7 할 일 시트 — 삭제 묻기 · 미래 할 일 미루기 */
  const future = await page.evaluate((k) => {
    const d = new Date()
    d.setDate(d.getDate() + 10)
    const p = (x) => String(x).padStart(2, '0')
    const due = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    const list = JSON.parse(localStorage.getItem(k) ?? '[]')
    const now = new Date().toISOString()
    list.unshift({ id: 'j_future', workspaceId: null, ownerId: null, entryDate: due, entryType: 'follow_up', content: '열흘 뒤 할 일', clientId: null, projectId: null, serviceKey: null, dueDate: due, pinned: false, completed: false, completedAt: null, createdAt: now, updatedAt: now })
    localStorage.setItem(k, JSON.stringify(list))
    return due
  }, JOURNAL)
  await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  if ((await page.locator(`[data-date="${future}"]`).count()) === 0) {
    await page.getByRole('button', { name: '다음 달' }).first().click()
    await page.waitForTimeout(300)
  }
  await page.locator(`[data-date="${future}"]`).first().click()
  await page.waitForTimeout(300)
  await page.getByLabel('선택한 날짜').getByText('열흘 뒤 할 일').first().click()
  const sheet = page.getByRole('dialog')
  await sheet.getByText('지우기', { exact: true }).click()
  check(`할 일 시트: 삭제는 한 번 더 묻는다 ${tag}`, (await page.getByTestId('todo-delete-confirm').count()) === 1 && (await journal(page)).some((j) => j.id === 'j_future'))
  await sheet.getByText('내일로 미루기', { exact: true }).click()
  await page.waitForTimeout(600)
  const moved = (await journal(page)).find((j) => j.id === 'j_future')
  check(`할 일: 미래 할 일을 미루면 앞당겨지지 않는다(그 다음 날) ${tag}`, !!moved && moved.dueDate > future, `${future} → ${moved?.dueDate}`)

  /* 8 서류 칸 · 지원사업 */
  await page.goto(BASE + '/ops/clients/cli_daum?tab=funding', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const fundDel = page.getByRole('button', { name: '지우기', exact: true }).first()
  if ((await fundDel.count()) > 0) {
    const n0 = (await clients(page)).find((c) => c.id === 'cli_daum').fundingApplications.length
    await fundDel.click()
    check(`지원사업 지우기: 한 번 더 묻는다 ${tag}`, (await page.getByRole('button', { name: '네, 지웁니다' }).count()) >= 1 && (await clients(page)).find((c) => c.id === 'cli_daum').fundingApplications.length === n0)
  } else {
    check(`지원사업: 시드에 신청 건이 있다 ${tag}`, false)
  }

  /* 9 (2묶음) 영업 단계 되돌리기 · 달력 '할 일로 넣기' 글자 · 탭 줄 '›' · 전략 목록 12 + 더 보기 · 정산 '지급' 글자 */
  await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const sel = page.locator('select[aria-label="미래바이오랩 영업 단계"]:visible').first()
  if ((await sel.count()) === 0) {
    // 좁은 화면 보드는 단계를 골라서 본다 — 잠재 고객 칸
    await page.getByRole('button', { name: /잠재 고객/ }).first().click().catch(() => {})
    await page.waitForTimeout(300)
  }
  await page.locator('select[aria-label="미래바이오랩 영업 단계"]:visible').first().selectOption('lost')
  await page.getByTestId('stop-skip').click() // D-1118 왜 안 됐는지 — 건너뛰기
  await page.waitForTimeout(500)
  const undoBtn = page.getByTestId('toast-action')
  check(`영업 단계: 옮기면 '되돌리기' 가 뜬다 ${tag}`, (await undoBtn.count()) >= 1 && ((await undoBtn.first().innerText()) ?? '').includes('되돌리기'))
  await undoBtn.first().click()
  await page.waitForTimeout(600)
  const back = (await clients(page)).find((c) => c.id === 'cli_mirae')
  check(`영업 단계: 되돌리기를 누르면 원래 단계로 ${tag}`, (back.sales?.stage ?? 'lead') !== 'lost', back.sales?.stage)

  await page.goto(BASE + '/ops/calendar', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const todoBtns = page.getByRole('button', { name: /할 일로 넣기$/ })
  if ((await todoBtns.count()) > 0) {
    check(`달력: '할 일로 넣기' 가 글자로 보인다 ${tag}`, ((await todoBtns.first().innerText()) ?? '').includes('할 일로 넣기'))
  }

  if (mob) {
    await page.goto(BASE + '/ops/clients/cli_hansol', { waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    check(`업체 상세 휴대폰: 오른쪽에 탭이 더 있다는 '›' ${tag}`, (await page.locator('[role="tablist"][aria-label="업체 상세"]').locator('xpath=..').getByTestId('scroll-more').count()) === 1)
  }

  await page.goto(BASE + '/sales/strategy', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  // D-167: 세 목록을 주제 하나로 합쳐 76개보다 적다 — 개수는 화면의 'n개' 로 맞춘다
  const libTotal = Number(((await page.getByTestId('library-count').innerText()) ?? '').replace(/\D/g, ''))
  check(`전략: 처음엔 12개 + 더 보기 ${tag}`, (await page.getByTestId('library-list').locator('> li').count()) === 12 && ((await page.getByTestId('library-more').innerText()) ?? '').includes(`${libTotal - 12}개 더 보기`), String(libTotal))
  await page.getByTestId('library-more').click()
  check(`전략: 더 보기를 누르면 전부(${libTotal}개) ${tag}`, (await page.getByTestId('library-list').locator('> li').count()) === libTotal && libTotal < 76)

  await page.goto(BASE + '/ops/agents', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  check(`정산: 체크 칸에 '지급' 글자 ${tag}`, (await page.locator('main label', { hasText: '지급' }).count()) >= 1)

  /* 10 (D-125) */
  await page.goto(BASE + '/journal', { waitUntil: 'networkidle' })
  const jbox = page.getByLabel('기록 내용')
  await jbox.fill('일기 화면 저장 실패 시험')
  await failOn(page, JOURNAL)
  await jbox.press('Control+Enter')
  await page.waitForTimeout(500)
  await failOn(page, null)
  check(`업무 일기: 저장이 실패하면 적은 글이 남는다 ${tag}`, (await jbox.inputValue()).includes('일기 화면 저장 실패 시험'), await jbox.inputValue())
  await jbox.press('Control+Enter')
  await page.waitForTimeout(500)
  check(`업무 일기: 되면 저장 · 비워진다 ${tag}`, (await jbox.inputValue()) === '' && (await journal(page)).some((j) => j.content.includes('일기 화면 저장 실패 시험')))

  // 업체 메모 — 탭을 바꿨다 와도 남는다
  await page.goto(BASE + '/ops/clients/cli_hansol?tab=journal', { waitUntil: 'networkidle' })
  const noteBox = page.getByLabel('기록 내용')
  await noteBox.fill('탭 바꿔도 남는 메모')
  await page.locator('[role="tab"]').filter({ visible: true }).first().click()
  await page.waitForTimeout(300)
  await page.locator('[role="tab"]', { hasText: '업무 일기' }).filter({ visible: true }).first().click()
  await page.waitForTimeout(300)
  check(`업체 기록: 탭을 바꿨다 와도 적던 글이 남는다 ${tag}`, (await page.getByLabel('기록 내용').inputValue()) === '탭 바꿔도 남는 메모')
  await page.getByLabel('기록 내용').fill('')

  // 회사 사정 — 다른 업체로 넘어가지 않고, 다녀오면 그대로
  await page.goto(BASE + '/sales/meeting?client=cli_hansol&round=1', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /미팅에서 알게 된 회사 사정/ }).click()
  await page.getByLabel('상담 메모').fill('한솔 회사 사정 적던 것')
  // D-1112 계약한 고객을 고르면 만나기 전 한 장이 먼저 — 회사 사정 칸은 차수 화면에 있다
  const toRounds = async () => {
    const b = page.getByTestId('care-rounds')
    await b.waitFor({ timeout: 6000 }).catch(() => {})
    if (await b.count()) await b.click()
    await page.getByTestId('meeting-rounds').waitFor()
  }
  await page.getByLabel('미팅 준비할 고객').selectOption('cli_daum')
  await page.waitForTimeout(400)
  await toRounds()
  const prof = page.getByRole('button', { name: /미팅에서 알게 된 회사 사정/ })
  if ((await page.getByLabel('상담 메모').count()) === 0) await prof.click()
  check(`회사 사정: 다른 업체로 바꾸면 적던 글이 따라가지 않는다 ${tag}`, !(await page.getByLabel('상담 메모').inputValue()).includes('한솔'), await page.getByLabel('상담 메모').inputValue())
  await page.getByLabel('미팅 준비할 고객').selectOption('cli_hansol')
  await page.waitForTimeout(400)
  await toRounds()
  if ((await page.getByLabel('상담 메모').count()) === 0) await page.getByRole('button', { name: /미팅에서 알게 된 회사 사정/ }).click()
  check(`회사 사정: 원래 업체로 오면 적던 글이 남아 있다 ${tag}`, (await page.getByLabel('상담 메모').inputValue()) === '한솔 회사 사정 적던 것', await page.getByLabel('상담 메모').inputValue())

  // 제안 — 고르던 상품은 미팅 준비 탭에 다녀와도 그대로
  await page.goto(BASE + '/sales/proposal?client=cli_hansol', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const count0 = await page.getByTestId('proposal-count').innerText()
  await page.getByTestId('recommended').locator('button[aria-pressed]').first().click()
  const count1 = await page.getByTestId('proposal-count').innerText()
  await page.getByTestId('sales-tabs').getByRole('link', { name: /미팅 준비/ }).click()
  await page.waitForURL(/\/sales\/meeting/)
  await page.getByTestId('sales-tabs').getByRole('link', { name: /상품/ }).click()
  await page.waitForURL(/\/sales\/proposal/)
  await page.waitForTimeout(400)
  check(`제안: 고르던 상품은 다른 탭에 다녀와도 그대로 ${tag}`, count0 !== count1 && (await page.getByTestId('proposal-count').innerText()) === count1, `${count0} → ${count1} → ${await page.getByTestId('proposal-count').innerText()}`)

  // 계약 완료 시트 — 수수료 소수점
  await page.goto(BASE + '/ops/clients/cli_mirae', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const sc = page.getByTestId('client-sales-card')
  if (!(await sc.getByLabel('영업 단계').isVisible())) await sc.getByRole('button', { name: /영업/ }).first().click()
  await sc.getByLabel('영업 단계').selectOption('contracted')
  await page.getByTestId('contract-close').waitFor()
  const rate = page.getByLabel('영업자 수수료율')
  await rate.fill('')
  await rate.pressSequentially('3.3')
  check(`계약 완료 시트: 수수료 3.3% 를 칠 수 있다 ${tag}`, (await rate.inputValue()) === '3.3', await rate.inputValue())
  await page.keyboard.press('Escape')

  check(`JS 오류 없음 ${tag}`, errors.length === 0, errors.join(' | '))
  await ctx.close()
}

// D-210: 고객 관리 목록의 빠른 수금 [넣기] 를 두 번 눌러도 한 줄만(예전: 같은 줄 둘 · 못 받은 돈 두 배)
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  // U3(D-543) 위 숫자 줄의 '못 받은 내 돈' 칩(누르면 거르기)이 아니라 업체 카드 안의 빠른 수금 단추
  const moneyBtn = page.locator('main [data-testid="client-card"] button:visible', { hasText: /못 받은|미수/ }).first()
  if ((await moneyBtn.count()) === 0) check('D-210 빠른 수금: 못 받은 돈 단추가 있는 업체', false)
  else {
    await moneyBtn.click()
    await page.waitForTimeout(400)
    const sheet = page.getByRole('dialog')
    const title = (await sheet.locator('h2, [id]').first().innerText().catch(() => '')) || ''
    const fees = () => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]').reduce((n, c) => n + (c.fees?.length ?? 0), 0))
    const before = await fees()
    check('D-210 빠른 수금: 금액이 없으면 [넣기] 잠김', await page.getByTestId('quick-fee-add').isDisabled())
    await sheet.getByPlaceholder('금액').fill('300000')
    await page.getByTestId('quick-fee-add').dblclick()
    await page.waitForTimeout(900)
    const after = await fees()
    check('D-210 빠른 수금: [넣기] 를 두 번 눌러도 수금 줄은 하나만', after === before + 1, `${title} ${before} → ${after}`)
  }
  await ctx.close()
}

// D-210: 다른 기기에서 고친 것 — 이 화면에 돌아오면 새로 읽어 덮지 않는다
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.goto(BASE + '/ops/clients/cli_daum', { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  const setVis = (state) =>
    page.evaluate((st) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => st })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)
  await setVis('hidden')
  // 다른 기기(휴대폰)에서 입금 확인 · 담당자 이름을 고침
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]')
    const i = list.findIndex((c) => c.id === 'cli_daum')
    list[i] = { ...list[i], contactName: '휴대폰에서고친이름', updatedAt: new Date(Date.now() + 60_000).toISOString() }
    localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(list))
  })
  await page.waitForTimeout(5300)
  await setVis('visible')
  await page.waitForTimeout(1200)
  const body = await page.locator('body').innerText()
  check('D-210 업체 화면: 한동안 떠났다 돌아오면 다른 곳에서 고친 내용을 새로 불러온다(알림)', body.includes('다른 곳에서 고친 내용이 있어 새로 불러왔습니다') && body.includes('휴대폰에서고친이름'), body.slice(0, 160))
  await ctx.close()
}

// D-217: 연구소 기록 — 두 창(PC 두 탭 · PC 와 휴대폰)에서 따로 적어도 둘 다 남는다
// (예전: 나중에 저장한 창이 목록을 통째로 덮어 먼저 적은 기록이 사라졌다)
{
  const LAB = 'axmvp.module.labcare.orig'
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR' })
  const a = await ctx.newPage()
  await a.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await a.evaluate(seedScript())
  await a.evaluate((k) => {
    const os = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') ?? '[]')[0]
    const at = '2026-01-01T00:00:00.000Z'
    const row = (id, key, value) => ({ id, clientId: '', data: { key, value }, createdAt: at, updatedAt: at })
    localStorage.setItem(k, JSON.stringify([
      row('row-lab-seeded', 'pmsaas:seeded:v6', '1'),
      row('row-lab-clients', 'pmsaas:clients:v1', [{ id: os.id, name: os.companyName, labType: '기업부설연구소', createdAt: at }]),
    ]))
  }, LAB)
  const open = async (p) => {
    await p.goto(BASE + '/tools/labcare/changes', { waitUntil: 'networkidle' })
    await p.getByRole('button', { name: '변경사항 추가' }).waitFor({ timeout: 15000 })
  }
  const add = async (p, text) => {
    await p.getByPlaceholder('기타 직접입력').fill(text)
    await p.getByRole('button', { name: '변경사항 추가' }).click()
    await p.waitForTimeout(900) // 저장(0.25초 뒤) 이 끝날 때까지
  }
  const b = await ctx.newPage()
  await open(a)
  await open(b) // 두 창 모두 아직 아무것도 적지 않은 상태로 열려 있다
  await add(a, 'A창에서 적은 사유')
  await add(b, 'B창에서 적은 사유')
  const c = await ctx.newPage()
  await open(c)
  const body1 = await c.locator('body').innerText()
  check('D-217 연구소: 두 창에서 따로 적은 변경 기록이 둘 다 남는다', body1.includes('A창에서 적은 사유') && body1.includes('B창에서 적은 사유'), body1.match(/변경 기록 \(\d+\)/)?.[0])
  const lines = await c.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]').filter((r) => r.data.key === 'pmsaas:changerecs:v1').length, LAB)
  check('D-217 연구소: 같은 기록 칸이 두 줄로 갈라지지 않음', lines === 1, lines)
  // 새 창(C)에서 A 기록을 지운 뒤, 열려 있던 B 창에서 하나 더 적어도 A 는 되살아나지 않는다
  let asked = ''
  c.once('dialog', (dlg) => { asked = dlg.message(); void dlg.accept() })
  await c.locator('div.px-5.py-4', { hasText: 'A창에서 적은 사유' }).getByRole('button', { name: '지우기' }).click()
  await c.waitForTimeout(900)
  check('D-217 연구소: 변경 기록 [지우기] 는 한 번 더 묻는다(예전: ✕ 한 번에 바로 지움)', asked.includes('지울까요'), asked)
  await add(b, 'B창에서 하나 더')
  const d = await ctx.newPage()
  await open(d)
  const body2 = await d.locator('body').innerText()
  check('D-217 연구소: 다른 창에서 지운 기록은 열려 있던 창이 다시 저장해도 되살아나지 않음', !body2.includes('A창에서 적은 사유') && body2.includes('B창에서 적은 사유') && body2.includes('B창에서 하나 더'), body2.match(/변경 기록 \(\d+\)/)?.[0])
  await ctx.close()
}

await browser.close()
console.log(`\n튼튼하게: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
