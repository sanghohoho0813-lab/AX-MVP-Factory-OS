/**
 * qa:perf — D-912 성과 한 장 · D-911 빈 곳 메우기(미팅 잡아 줘 · 안부 문자 돌려 줘 · 아침 한 장에 다 된 맡긴 일).
 *
 *  390   오늘 대화창
 *          F1 '이번 달 성과 알려 줘' → '12월 성과 — …' 한 장(들어온 돈 · 계약 · 새 고객 · 끝낸 할 일 · 업체 기록 · 받은 서류) · AI 0
 *          F2 '다음 주에 다움에너지 미팅 잡아 줘' → 넣을 할 일 판(바로 넣지 않음) '다움에너지 미팅 날짜 잡기 — 다음 주'
 *          F3 '고객들한테 안부 문자 돌려 줘' → 보내지 않고 보낼 글 만드는 길 한 장
 *          F4 다 된 맡긴 일이 있으면 '오늘 브리핑해 줘' 에 '맡긴 일 다 됨 1개' 한 줄
 *          F6 D-916 '다음 에너지 전화번호 뭐야'(받아 적기에서 이름이 조금 틀림) → '혹시 다움에너지 말씀이세요?' → 누르면 고친 말로
 *          F8 · F9 D-936 '내일 3시에 시간 돼?' → 잡힌 일 · 가까운 빈 때 / '이번 주 언제 비어?' → 약속 없는 날(주말 빼고)
 *          F10 D-938 '내일 5시에 시간 돼?' ▶ '그럼 그때 은행 방문 넣어 줘' → 그 날 · 시각으로 넣을 할 일 판(한 번 누르게)
 *          F11 D-939 '다음 약속 몇 시야' → 바로 다음 약속 하나
 *          F14 · F15 D-942 '매일 아침 8시에 브리핑해 줘' → 아침 한 장 8:00 / '내일 오전 일정' → 오전 것만
 *          F16 · F17 D-943 '내일 첫 일정 몇 시야' → 그날 처음 하나 / '다시 말해 줘' → 방금 답 한 줄을 다시(소리로 한 번)
 *          F18 · F19 D-949 '…잡아 줘 내일 오후 4시'(때를 뒤에) · '○○ 재무제표 다음 주까지 보내 준대' → 기록 판 + 받기 할 일
 *          F20 D-951 '글 보고 온 고객 몇 명이야' · '이번 달 문의 몇 건이야'(영업 관리 유입 경로)
 *          F27 ~ F29 D-959 '스레드 올렸어' · '넷플릭스 해지했어' · '…잔금 받을 날 12월 28일로 바꿔 줘'
 *          F26 D-955 '12월 24일부터 26일까지 휴가 넣어 줘' → 날마다 한 줄
 *          F25 D-954 '주유비 5만 원 법인카드' → 결제 수단 칸까지
 *          F24 D-953 '이번 주 몇 편 올렸어' · '오늘 마케팅 뭐 해'
 *          F21 ~ F23 D-952 '○○ 유입 경로 스레드로 적어 줘' · '스레드 보고 문의 온 ○○ 등록해 줘'(유입 경로를 채운 새 잠재고객 창)
 *          F12 · F13 D-940 '세무사 미팅 30분 미뤄 줘' → 그 할 일 시각만 30분 / '10분 뒤에 알려 줘' → '오전 10시 10분 알림' 한 줄
 *  1440  AI 비서 '지난달 성과 보여 줘' → 대화에 '11월 성과 — …' 한 장 · AI 0
 *        D-917 앞선 AI 답이 있는 대화에서 '이거 할 일로 넣어 줘' → 그 답의 다음 할 일 3줄(한 번 누르게)
 *
 *   node e2e/perf.mjs http://localhost:4390 [사진 폴더]
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { seedScript } from './seed.mjs'

process.env.TZ = 'Asia/Seoul'
const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true })
const NOW = new Date('2026-12-14T10:00:00+09:00')

let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c || d === undefined ? '' : ' ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700)}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(page, fn, arg, ms = 8000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await page.evaluate(fn, arg).catch(() => false)) return true
    await sleep(150)
  }
  return false
}
const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/** 마지막 결과 한 장(결과 칸 · 빠른 판 어느 쪽이든) */
async function lastCard(page, q) {
  await until(
    page,
    (q) => {
      const box = document.querySelector('[data-testid="home-quick"]')
      if (box && (box.innerText ?? '').includes(q) && box.querySelector('[data-testid="home-quick-card"]') && box.getAttribute('data-busy') === '0') return true
      const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
      const last = runs[runs.length - 1]
      return !!last && (last.querySelector('[data-testid="home-ask-run-q"]')?.textContent ?? '').includes(q) && !!last.querySelector('[data-testid="cmd-result"]')
    },
    q,
  )
  return page.evaluate((q) => {
    const box = document.querySelector('[data-testid="home-quick"]')
    let card = box && (box.innerText ?? '').includes(q) ? box.querySelector('[data-testid="home-quick-card"]') : null
    if (!card) {
      const runs = document.querySelectorAll('[data-testid="home-ask-run"]')
      card = runs[runs.length - 1]?.querySelector('[data-testid="cmd-result"]') ?? null
    }
    return { title: card?.querySelector('[data-testid="cmd-title"]')?.textContent ?? '', kind: card?.getAttribute('data-kind') ?? '', text: card?.innerText ?? '' }
  }, q)
}
async function say(page, q) {
  await page.getByTestId('home-ask-input').fill(q)
  await page.getByTestId('home-ask-send').click()
}

const DONE_GOAL = `(() => {
  const c = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
  for (const x of c) if (x.id === 'cli_daum') x.fees = (x.fees || []).map((f) => ({ ...f, amount: f.amount ?? 1000000, receivedAt: f.receivedAt || '2026-12-12' }))
  // D-951 스레드를 보고 온 잠재고객 한 곳(이번 달 등록 · 영업 관리 유입 경로 '스레드')
  c.push({ id: 'cli_thread', companyName: '스레드상회', status: 'waiting', createdAt: '2026-12-10T01:00:00.000Z', updatedAt: '2026-12-10T01:00:00.000Z', sales: { stage: 'lead', source: '스레드', referrer: '', interests: [], concern: '', expectedFee: null, history: [{ at: '2026-12-10T01:00:00.000Z', from: null, to: 'lead' }], movedAt: '2026-12-10T01:00:00.000Z' } })
  localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(c))
  const j = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
  j.push({ id: 'jn_goal_done', workspaceId: null, ownerId: null, entryDate: '2026-12-10', entryType: 'follow_up', content: '맡긴 일 · 다움에너지 받을 돈 다 받기', clientId: 'cli_daum', projectId: null, serviceKey: 'goal:money', dueDate: '2026-12-24', pinned: false, completed: false, completedAt: null, createdAt: '2026-12-10T01:00:00.000Z', updatedAt: '2026-12-10T01:00:00.000Z' })
  // D-936 빈 시간 묻기용 — 내일 오후 3시 ~ 4시 반 약속 하나
  j.push({ id: 'jn_free_1', workspaceId: null, ownerId: null, entryDate: '2026-12-13', entryType: 'follow_up', content: '오후 3시~4시 반 세무사 미팅', clientId: null, projectId: null, serviceKey: null, dueDate: '2026-12-15', pinned: false, completed: false, completedAt: null, createdAt: '2026-12-13T01:00:00.000Z', updatedAt: '2026-12-13T01:00:00.000Z' })
  localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(j))
  // D-959 남긴 일 끝내기 — 쓰다 둔 스레드 글 하나 · 정기 결제(넷플릭스) · 한솔테크 안 받은 잔금(받기로 한 날 12/18)
  const t0 = '2026-12-13T01:00:00.000Z'
  localStorage.setItem('axmvp.module.marketing.threads', JSON.stringify([{ id: 'thr_draft1', createdAt: t0, updatedAt: t0, data: { body: '세무조사 통지서 받으면 먼저 할 3가지\\n1. 기간 확인', status: 'draft', postedOn: '', savedAt: t0, source: 'hand' } }]))
  localStorage.setItem('axmvp.module.finance.subscriptions', JSON.stringify([{ id: 'sub_nf', createdAt: t0, updatedAt: t0, data: { name: '넷플릭스', amount: 17000, currency: 'KRW', cycle: 'monthly', billingDay: 20, startDate: '2026-01-01', endDate: '', category: 'other', createdAt: t0, updatedAt: t0 } }]))
  const c2 = JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]')
  for (const x of c2) if (x.id === 'cli_hansol') x.fees = [...(x.fees || []), { id: 'fee_hs_bal', serviceKey: null, kind: 'success', label: '잔금', amount: 3000000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '2026-12-18', receivedAt: null, note: '' }]
  localStorage.setItem('axmvp.v1.operations_clients', JSON.stringify(c2))
  for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask')) localStorage.removeItem(k)
})()`

const browser = await chromium.launch()
try {
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    await ctx.clock.install({ time: NOW })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    let ai = 0
    await page.route('**/api/ai-assist**', (r) => {
      ai += 1
      return r.fulfill({ status: 500, body: '{}' })
    })
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
    await page.evaluate(seedScript())
    await page.evaluate(DONE_GOAL)
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()

    await say(page, '이번 달 성과 알려 줘')
    const f1 = await lastCard(page, '이번 달 성과 알려 줘')
    check(
      "F1 '이번 달 성과 알려 줘' → '12월 성과 — …' 한 장 · 들어온 돈 · 계약 · 새 고객 · 끝낸 할 일 · 업체 기록 · 받은 서류 · AI 0",
      /^12월 성과 — /.test(f1.title) && ['들어온 돈', '계약', '새 고객', '끝낸 할 일', '업체 기록', '받은 서류'].every((l) => f1.text.includes(l)) && ai === 0,
      f1,
    )
    if (SHOTS) {
      await page.evaluate(() => document.querySelectorAll('[role="status"], [data-testid="toast-stack"]').forEach((e) => (e.style.display = 'none')))
      const runs = page.locator('[data-testid="home-ask-run"]')
      await runs.last().screenshot({ path: path.join(SHOTS, 'perf-month-390.png') })
    }

    await say(page, '다음 주에 다움에너지 미팅 잡아 줘')
    await page.getByTestId('home-ask-cmd').waitFor({ timeout: 8000 })
    await page.waitForTimeout(300)
    const lines = await page.getByTestId('home-ask-cmd-text').evaluateAll((els) => els.map((e) => e.value))
    check("F2 '다음 주에 다움에너지 미팅 잡아 줘' → 넣을 할 일 판(바로 넣지 않음) '다움에너지 미팅 날짜 잡기 — 다음 주'", lines.length === 1 && lines[0] === '다움에너지 미팅 날짜 잡기 — 다음 주' && (await page.getByTestId('home-ask-cmd').getAttribute('data-saved')) === '0', lines)

    await say(page, '고객들한테 안부 문자 돌려 줘')
    const f3 = await lastCard(page, '고객들한테 안부 문자 돌려 줘')
    check("F3 '고객들한테 안부 문자 돌려 줘' → 보내지 않고 보낼 글 만드는 길 한 장(외부 발송 0)", f3.kind === 'refuse' && /보내/.test(f3.title), f3)

    await say(page, '오늘 브리핑해 줘')
    const f4 = await lastCard(page, '오늘 브리핑해 줘')
    check("F4 다 된 맡긴 일이 있으면 '오늘 브리핑해 줘' 에 '맡긴 일 다 됨 1개 · 다움에너지 받을 돈을 다 받았어요' · 머리 글은 숫자만", /맡긴 일 다 됨 1개/.test(f4.text) && /다움에너지 받을 돈을 다 받았어요/.test(f4.text) && /맡긴 일 다 됨 1개/.test(f4.title) && !/다움에너지/.test(f4.title), f4)
    // D-916 받아 적기에서 업체 이름이 조금 틀린 말 — '혹시 다움에너지 말씀이세요?' → 누르면 고친 말로
    await say(page, '다음 에너지 전화번호 뭐야')
    const fixCard = await lastCard(page, '다음 에너지 전화번호 뭐야')
    const fixOk = /혹시 '다움에너지' 말씀이세요/.test(fixCard.title)
    if (fixOk) await page.locator('[data-testid="home-quick-card"] [data-testid="cmd-action"]').first().click()
    const after = fixOk ? await lastCard(page, '다움에너지 전화번호 뭐야') : { title: '' }
    check("F6 D-916 '다음 에너지 전화번호 뭐야' → '혹시 다움에너지 말씀이세요?'(말없이 바꾸지 않음) → 누르면 '다움에너지 전화번호 뭐야' 로 업체 한 줄 · AI 0", fixOk && /다움에너지/.test(after.title) && ai === 0, { fixCard: fixCard.title, after: after.title, ai })
    // D-920 할 일 넣기에서도 — '다음 에너지 미팅 내일 3시 넣어 줘' → 판 '3시 다움에너지 미팅' · 다움에너지 붙음 · ''다음 에너지' → 다움에너지 로 읽었어요' · 바로 넣지 않음
    await page.getByTestId('home-ask-input').fill('다음 에너지 미팅 내일 3시 넣어 줘')
    await page.getByTestId('home-ask-send').click()
    const nfOk = await until(page, () => !!document.querySelector('[data-testid="home-ask-cmd-namefix"]'), undefined, 8000)
    const nfText = nfOk ? await page.getByTestId('home-ask-cmd-text').first().inputValue() : ''
    const nfLine = nfOk ? await page.getByTestId('home-ask-cmd-namefix').innerText() : ''
    const nfItem = nfOk ? await page.getByTestId('home-ask-cmd-item').first().innerText() : ''
    check("F7 D-920 '다음 에너지 미팅 내일 3시 넣어 줘' → 판 '3시 다움에너지 미팅'(다움에너지 붙음) · ''다음 에너지' → 다움에너지 로 읽었어요' · 바로 넣지 않음(한 번 누르게)",
      nfOk && nfText === '3시 다움에너지 미팅' && /다음 에너지.*다움에너지 로 읽었어요/.test(nfLine) && /다움에너지/.test(nfItem) && (await page.getByTestId('home-ask-cmd').getAttribute('data-saved')) === '0', { nfText, nfLine, nfItem })
    if (SHOTS) await page.getByTestId('home-ask-cmd').screenshot({ path: path.join(SHOTS, 'namefix-todo-390.png') })

    // D-936 빈 시간 묻기 — '내일 3시에 시간 돼?' → 잡힌 일(시각만 머리 글에) · 가까운 빈 때 · 세무사 미팅은 줄에만 / '이번 주 언제 비어?' → 약속 없는 날
    await say(page, '내일 3시에 시간 돼?')
    const fr = await lastCard(page, '내일 3시에 시간 돼?')
    check("F8 D-936 '내일 3시에 시간 돼?' → '내일 오후 3시에는 잡힌 일이 있어요(오후 3시 ~ 4시 30분) — 가까운 빈 때 …' · 세무사 미팅은 줄에만(머리 글 0) · AI 0",
      /^내일 오후 3시에는 잡힌 일이 있어요\(오후 3시 ~ 4시 30분\) — 가까운 빈 때/.test(fr.title) && !/세무사/.test(fr.title) && /세무사 미팅/.test(fr.text) && ai === 0, fr)
    if (SHOTS) await page.getByTestId('home-quick').screenshot({ path: path.join(SHOTS, 'free-time-390.png') }).catch(() => {})
    // D-938 빈 시간을 물은 바로 뒤 '그럼 그때 은행 방문 넣어 줘' → 물은 날 · 시각으로 넣을 할 일 판(바로 넣지 않음)
    await say(page, '내일 5시에 시간 돼?')
    const f5 = await lastCard(page, '내일 5시에 시간 돼?')
    await say(page, '그럼 그때 은행 방문 넣어 줘')
    const slotOk = await until(page, () => {
      const t = [...document.querySelectorAll('[data-testid="home-ask-cmd-text"]')].map((x) => x.value)
      return t.includes('오후 5시 은행 방문')
    }, undefined, 8000)
    const slotDay = slotOk ? await page.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-testid="home-ask-cmd"]')]
      const card = cards.find((c) => [...c.querySelectorAll('[data-testid="home-ask-cmd-text"]')].some((x) => x.value === '오후 5시 은행 방문'))
      return { day: card?.querySelector('[data-testid="home-ask-cmd-day"]')?.value ?? '', saved: card?.getAttribute('data-saved') ?? '' }
    }) : null
    check("F10 D-938 '내일 5시에 시간 돼?' → '비어 있어요' ▶ '그럼 그때 은행 방문 넣어 줘' → 판 '오후 5시 은행 방문' · 12/15 · 바로 넣지 않음(한 번 누르게) · AI 0",
      /^내일 오후 5시는 비어 있어요/.test(f5.title) && slotOk && slotDay?.day === '2026-12-15' && slotDay?.saved === '0' && ai === 0, { f5: f5.title, slotDay })
    if (SHOTS) await page.locator('[data-testid="home-ask-cmd"]').last().screenshot({ path: path.join(SHOTS, 'free-slot-todo-390.png') }).catch(() => {})
    const cancel = page.locator('[data-testid="home-ask-cmd-cancel"]').last()
    if (await cancel.isVisible().catch(() => false)) await cancel.click()
    // D-939 '다음 약속 몇 시야' → 바로 다음 약속 하나(머리 글엔 때만)
    await say(page, '다음 약속 몇 시야')
    const nx = await lastCard(page, '다음 약속 몇 시야')
    check("F11 D-939 '다음 약속 몇 시야' → '다음 약속은 … 예요' 한 장(머리 글엔 때만 · 줄에 약속 글) · AI 0", /^다음 약속은 (오늘|내일|모레|\d+\/\d+ \(.\)) (오전|오후|낮) \d+시/.test(nx.title) && !/세무사/.test(nx.title) && ai === 0, nx)
    if (SHOTS) await page.getByTestId('home-quick').screenshot({ path: path.join(SHOTS, 'next-appt-390.png') }).catch(() => {})
    // D-940 '세무사 미팅 30분 미뤄 줘' → 그 할 일 글 맨 앞 시각만 30분(동안이면 끝도) · 날짜 그대로 / '10분 뒤에 알려 줘' → '오전 10시 10분 알림' 한 줄
    const journal = () => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').map((e) => ({ id: e.id, content: e.content, dueDate: e.dueDate })))
    await say(page, '세무사 미팅 30분 미뤄 줘')
    const shifted = await until(page, () => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').some((e) => e.id === 'jn_free_1' && e.content === '오후 3시 30분~오후 5시 세무사 미팅'), undefined, 8000)
    const free1 = (await journal()).find((e) => e.id === 'jn_free_1')
    check("F12 D-940 '세무사 미팅 30분 미뤄 줘' → '오후 3시 30분~오후 5시 세무사 미팅'(동안의 끝도 · 날짜 12/15 그대로) · AI 0", shifted && free1?.dueDate === '2026-12-15' && ai === 0, free1)
    // 앞(F10)의 넣을 할 일 판이 아직 떠 있으면 '10분 뒤에 …' 는 그 판의 때를 고치는 말로 읽힌다(D-905 — 뜻한 것) — 새로 열고 말한다
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()
    await say(page, '10분 뒤에 알려 줘')
    // 넣을 할 일 판(설정 '바로 넣기' 가 아니면 [넣기] 한 번) → 오늘 '오전 10시 10분 알림'
    // 시험 시계는 흐른다(앞 걸음들 동안 1 ~ 2분) — 말한 때의 10분 뒤('오전 10시 1n분')
    const alarmOk = await until(page, () => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').some((e) => /^오전 10시 1\d분 알림$/.test(e.content) && e.dueDate === '2026-12-14'), undefined, 8000)
    const alarmHead = await page.evaluate(() => document.querySelector('[data-testid="home-ask"]')?.innerText ?? '')
    // D-942 '매일 아침 8시에 브리핑해 줘' → 설정 '아침 한 장' 시각이 8:00(설정 칸과 같은 값) · '내일 오전 일정' → 그때 것만
    await say(page, '매일 아침 8시에 브리핑해 줘')
    const morningOk = await until(page, () => (JSON.parse(localStorage.getItem('axmvp.notify') || '{}').morning ?? '') === '08:00', undefined, 8000)
    const mHead = await page.evaluate(() => document.querySelector('[data-testid="home-ask"]')?.innerText ?? '')
    check("F14 D-942 '매일 아침 8시에 브리핑해 줘' → 아침 한 장 시각 08:00(설정 칸과 같은 값) · '아침 한 장을 8시로 맞췄어요' · AI 0", morningOk && /아침 한 장을 8시로 맞췄어요/.test(mHead) && ai === 0, mHead.slice(-300))
    await say(page, '내일 오전 일정')
    const am = await lastCard(page, '내일 오전 일정')
    check("F15 D-942 '내일 오전 일정' → 그 때(오전) 것만 — '내일 오전은 비어 있어요'(오후 세무사 미팅은 안 셈) · AI 0", /^내일 오전(은 비어 있어요|에 잡힌 일)/.test(am.title) && !/세무사/.test(am.text) && ai === 0, am)
    // D-943 '내일 첫 일정 몇 시야' → 그날 시각을 정한 것 가운데 처음 하나(머리 글엔 때만) · '다시 말해 줘' → 방금 답 한 줄을 다시(소리 꺼져 있어도 이번 한 번)
    await page.evaluate(() => {
      window.__spoke = []
      if ('speechSynthesis' in window) window.speechSynthesis.speak = (u) => { window.__spoke.push(u.text) }
    })
    await say(page, '내일 첫 일정 몇 시야')
    const fst = await lastCard(page, '내일 첫 일정 몇 시야')
    check("F16 D-943 '내일 첫 일정 몇 시야' → '내일 첫 일정은 (오전|오후) n시…' 한 장(머리 글엔 때만 · 줄에 그 일) · AI 0", /^내일 첫 일정은 (오전|오후|낮|저녁) \d+시/.test(fst.title) && !/세무사/.test(fst.title) && ai === 0, fst)
    if (SHOTS) await page.getByTestId('home-quick').screenshot({ path: path.join(SHOTS, 'first-appt-390.png') }).catch(() => {})
    await say(page, '다시 말해 줘')
    const again = await lastCard(page, '다시 말해 줘')
    const spoke = await page.evaluate(() => window.__spoke ?? [])
    check("F17 D-943 '다시 말해 줘' → 방금 답(첫 일정) 한 줄을 다시 보여 주고 소리로 한 번(답 소리로 듣기가 꺼져 있어도) · AI 0", again.title.startsWith('내일 첫 일정은') && spoke.some((x) => x.startsWith('내일 첫 일정은')) && ai === 0, { again: again.title, spoke })
    if (SHOTS) await page.getByTestId('home-quick').screenshot({ path: path.join(SHOTS, 'say-again-390.png') }).catch(() => {})
    // D-949 시키는 말 뒤에 붙인 때 — '다움에너지 미팅 잡아 줘 내일 오후 4시' → 내일 오후 4시(전에는 때를 버리고 오늘 '다움에너지 미팅')
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByTestId('home-ask').waitFor()
    await say(page, '다움에너지 미팅 잡아 줘 내일 오후 4시')
    const tailOk = await until(page, () => {
      const inCard = [...document.querySelectorAll('[data-testid="home-ask-cmd-item"]')].some((x) => x.getAttribute('data-date') === '2026-12-15' && [...x.querySelectorAll('[data-testid="home-ask-cmd-text"]')].some((t) => t.value === '오후 4시 다움에너지 미팅'))
      const saved = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').some((e) => e.content === '오후 4시 다움에너지 미팅' && e.dueDate === '2026-12-15')
      return inCard || saved
    }, undefined, 8000)
    check("F18 D-949 '다움에너지 미팅 잡아 줘 내일 오후 4시'(때를 뒤에) → '오후 4시 다움에너지 미팅' · 12/15(오늘이 아님) · AI 0", tailOk && ai === 0)
    // D-949 들은 약속 한 마디 — '다움에너지 재무제표 다음 주까지 보내 준대' → '들은 말 → 업체 기록' 판 + '재무제표 받기' 할 일(한 번 누르게)
    const cancel2 = page.locator('[data-testid="home-ask-cmd-cancel"]').last()
    if (await cancel2.isVisible().catch(() => false)) await cancel2.click()
    await say(page, '다움에너지 재무제표 다음 주까지 보내 준대')
    const heardOk = await until(page, () => /기록에 남길까요/.test(document.querySelector('[data-testid="home-quick-card"]')?.textContent ?? '') && [...document.querySelectorAll('[data-testid="home-ask-cmd-text"]')].some((t) => /재무제표 받기$/.test(t.value)), undefined, 8000)
    const heardSaved = await page.evaluate(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') ?? '')
    check("F19 D-949 '다움에너지 재무제표 다음 주까지 보내 준대'(만남 낱말 없이) → 업체 기록 판 + '…재무제표 받기' 할 일 판(바로 넣지 않음) · AI 0", heardOk && heardSaved === '0' && ai === 0, { heardSaved })
    if (SHOTS) await page.getByTestId('home-quick').screenshot({ path: path.join(SHOTS, 'heard-promise-390.png') }).catch(() => {})
    // D-951 구독 고객이 마케팅 끝에 묻는 말 — '글 보고 온 고객 몇 명이야'(영업 관리 유입 경로 = 마케팅 화면 '글을 보고 온 곳' 값) · '이번 달 문의 몇 건이야'(그 달 등록 + 그중 글 · 링크로 온 곳)
    const cancel3 = page.locator('[data-testid="home-ask-cmd-cancel"]').last()
    if (await cancel3.isVisible().catch(() => false)) await cancel3.click()
    await say(page, '글 보고 온 고객 몇 명이야')
    const via = await lastCard(page, '글 보고 온 고객 몇 명이야')
    await say(page, '이번 달 문의 몇 건이야')
    const inq = await lastCard(page, '이번 달 문의 몇 건이야')
    check("F20 D-951 '글 보고 온 고객 몇 명이야' → '글 보고 온 고객 1곳' · 스레드상회 · 스레드 / '이번 달 문의 몇 건이야' → 이번 달 등록 + '그중 글 · 영상 · 상담 링크로 온 곳 1곳' · AI 0", via.title === '글 보고 온 고객 1곳' && /스레드상회/.test(via.text) && /스레드 · 잠재고객/.test(via.text) && /^이번 달 새로 등록한 업체 \d+곳$/.test(inq.title) && /그중 글 · 영상 · 상담 링크로 온 곳 1곳/.test(inq.text) && ai === 0, { via: via.title, inq: inq.title })
    if (SHOTS) await page.locator('[data-testid="cmd-result"], [data-testid="home-quick-card"]').last().screenshot({ path: path.join(SHOTS, 'inquiry-390.png') }).catch(() => {})
    // D-953 '이번 주 몇 편 올렸어'(전에는 할 일 끝내기로) · '오늘 마케팅 뭐 해'(마케팅 화면 '오늘의 한 가지' — 12/14 월요일 = 이번 주 주제 고르기)
    await say(page, '이번 주 몇 편 올렸어')
    const pw = await lastCard(page, '이번 주 몇 편 올렸어')
    await say(page, '오늘 마케팅 뭐 해')
    const mm = await lastCard(page, '오늘 마케팅 뭐 해')
    const doneTodo = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]').filter((e) => e.completed && /이번|편/.test(e.content)).length)
    check("F24 D-953 '이번 주 몇 편 올렸어' → 올린 글 한 장(글 보관함 [올렸어요] — 견본엔 없음) · 할 일 끝내기 0 / '오늘 마케팅 뭐 해' → '오늘 마케팅 할 것 — 이번 주 주제 고르기' · 이번 주 올린 글 0편 · AI 0", pw.title === '이번 주 올렸다고 표시한 글이 없어요' && doneTodo === 0 && mm.title === '오늘 마케팅 할 것 — 이번 주 주제 고르기' && /이번 주 올린 글\s*0편/.test(mm.text) && ai === 0, { pw: pw.title, mm: mm.title, doneTodo })
    if (SHOTS) await page.locator('[data-testid="cmd-result"], [data-testid="home-quick-card"]').last().screenshot({ path: path.join(SHOTS, 'mk-today-390.png') }).catch(() => {})
    // D-954 끝에 결제 수단을 붙인 돈('주유비 5만 원 법인카드') — 전에는 아무 일도 안 됐다 → [쓴 돈으로 적기] 한 번 → 매출 · 비용 결제 수단 칸 = 법인카드
    await say(page, '주유비 5만 원 법인카드')
    const payAsk = await until(page, () => [...document.querySelectorAll('[data-testid="cmd-action"]')].some((b) => /쓴 돈으로 적기/.test(b.textContent ?? '')), undefined, 8000)
    if (payAsk) await page.locator('[data-testid="cmd-action"]', { hasText: '쓴 돈으로 적기' }).last().click()
    const payRow = await until(page, () => [...document.querySelectorAll('[data-testid="cmd-title"]')].some((x) => /쓴 돈으로 적었어요 — 주유비/.test(x.textContent ?? '')) && /결제 수단\s*법인카드/.test(document.body.innerText), undefined, 8000)
    const payStored = await page.evaluate(() => Object.keys(localStorage).some((k) => { const v = localStorage.getItem(k) || ''; return v.includes('주유비') && v.includes('"payMethod":"corp_card"') }))
    check("F25 D-954 '주유비 5만 원 법인카드'(끝에 결제 수단) → [쓴 돈으로 적기] 한 번 → '쓴 돈으로 적었어요 — 주유비 50,000원' · 결제 수단 법인카드(매출 · 비용 칸에 저장) · AI 0", payAsk && payRow && payStored && ai === 0, { payAsk, payRow, payStored })
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pay-method-390.png') }).catch(() => {})
    // D-955 '12월 24일부터 26일까지 휴가 넣어 줘' — 전에는 24일 하루에 '26일까지 휴가' 한 줄 → 날마다 한 줄(개인 일정 · 한 번 누르게)
    await say(page, '12월 24일부터 26일까지 휴가 넣어 줘')
    const spanOk = await until(page, () => {
      const rows = [...document.querySelectorAll('[data-testid="home-ask-cmd-item"]')]
      const want = ['2026-12-24', '2026-12-25', '2026-12-26']
      return want.every((d) => rows.some((x) => x.getAttribute('data-date') === d && [...x.querySelectorAll('[data-testid="home-ask-cmd-text"]')].some((t) => t.value === '휴가')))
    }, undefined, 8000)
    const spanSaved = await page.evaluate(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') ?? '')
    check("F26 D-955 '12월 24일부터 26일까지 휴가 넣어 줘' → 넣을 할 일 판 12/24 · 12/25 · 12/26 '휴가' 세 줄(바로 넣지 않음) · AI 0", spanOk && spanSaved === '0' && ai === 0, { spanSaved })
    if (SHOTS) await page.getByTestId('home-ask-cmd').screenshot({ path: path.join(SHOTS, 'span-vacation-390.png') }).catch(() => {})
    const cancel4 = page.locator('[data-testid="home-ask-cmd-cancel"]').last()
    if (await cancel4.isVisible().catch(() => false)) await cancel4.click()
    // D-959 남긴 일 끝내기 — '스레드 올렸어'(전에는 할 일 끝내기 · 못 알아들음) → 글 보관함 [올렸어요] 한 번 누르게 → 되돌리기
    const modRow = (key, id) => page.evaluate(([key, id]) => (JSON.parse(localStorage.getItem(key) || '[]').find((r) => r.id === id) || {}).data || {}, [key, id])
    await say(page, '스레드 올렸어')
    const postAsk = await until(page, () => [...document.querySelectorAll('[data-testid="cmd-action"]')].some((b) => /올렸어요로 적기/.test(b.textContent ?? '')), undefined, 8000)
    const postBefore = (await modRow('axmvp.module.marketing.threads', 'thr_draft1')).status
    if (postAsk) await page.locator('[data-testid="cmd-action"]', { hasText: '올렸어요로 적기' }).last().click()
    const postDone = await until(page, () => [...document.querySelectorAll('[data-testid="cmd-title"]')].some((x) => /스레드 글을 올렸어요로 적었어요/.test(x.textContent ?? '')), undefined, 8000)
    const posted = await modRow('axmvp.module.marketing.threads', 'thr_draft1')
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'post-mark-390.png') }).catch(() => {})
    await page.locator('[data-testid="cmd-undo"]').last().click().catch(() => {})
    await sleep(600)
    const unposted = await modRow('axmvp.module.marketing.threads', 'thr_draft1')
    check("F27 D-959 '스레드 올렸어' → '…올렸어요로 적을까요?'(누르기 전 그대로 쓰다 둠) → [올렸어요로 적기] → 글 보관함 그 글 올림 · 12/14 → [되돌리기] → 쓰다 둠 · AI 0", postAsk && postBefore === 'draft' && postDone && posted.status === 'posted' && posted.postedOn === '2026-12-14' && unposted.status === 'draft' && ai === 0, { postAsk, postBefore, postDone, posted: posted.status, on: posted.postedOn, unposted: unposted.status })
    // '넷플릭스 해지했어' → 정기 결제를 오늘 해지로(한 번 누르게)
    await say(page, '넷플릭스 해지했어')
    const subAsk = await until(page, () => [...document.querySelectorAll('[data-testid="cmd-action"]')].some((b) => /해지로 적기/.test(b.textContent ?? '')), undefined, 8000)
    const subBefore = (await modRow('axmvp.module.finance.subscriptions', 'sub_nf')).endDate
    if (subAsk) await page.locator('[data-testid="cmd-action"]', { hasText: '해지로 적기' }).last().click()
    const subDone = await until(page, () => [...document.querySelectorAll('[data-testid="cmd-title"]')].some((x) => /넷플릭스 정기 결제를 해지로 적었어요/.test(x.textContent ?? '')), undefined, 8000)
    const ended = (await modRow('axmvp.module.finance.subscriptions', 'sub_nf')).endDate
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'sub-end-390.png') }).catch(() => {})
    check("F28 D-959 '넷플릭스 해지했어' → '넷플릭스 정기 결제를 오늘 해지로 적을까요?'(누르기 전 그대로) → [해지로 적기] → 매출 · 비용 정기 결제 해지 날 12/14 · AI 0", subAsk && !subBefore && subDone && ended === '2026-12-14' && ai === 0, { subAsk, subBefore, subDone, ended })
    // '한솔테크 잔금 받을 날 12월 28일로 바꿔 줘' → 돈 탭 받기로 한 날 칸(바로 · 되돌리기) / '…다음 주 금요일에 들어온대' 는 한 번 누르게
    await say(page, '한솔테크 잔금 받을 날 12월 28일로 바꿔 줘')
    const dueDone = await until(page, () => [...document.querySelectorAll('[data-testid="cmd-title"]')].some((x) => /한솔테크\(주\) 잔금 받기로 한 날을 12\/28 로 적었어요/.test(x.textContent ?? '')), undefined, 8000)
    const dueSaved = await page.evaluate(() => (JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((c) => c.id === 'cli_hansol')?.fees || []).find((f) => f.id === 'fee_hs_bal')?.dueDate ?? '')
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'fee-due-390.png') }).catch(() => {})
    check("F29 D-959 '한솔테크 잔금 받을 날 12월 28일로 바꿔 줘' → '한솔테크(주) 잔금 받기로 한 날을 12/28 로 적었어요' · 돈 탭 받기로 한 날 2026-12-28 · [되돌리기] · AI 0", dueDone && dueSaved === '2026-12-28' && (await page.locator('[data-testid="cmd-undo"]').count()) > 0 && ai === 0, { dueDone, dueSaved })
    check("F13 D-940 '10분 뒤에 알려 줘'(할 말 없이) → 오늘 '오전 10시 1n분 알림' 한 줄 · '그 시각에 알림' · AI 0", alarmOk && /그 시각에 알림/.test(alarmHead) && ai === 0, (await journal()).filter((e) => /알림/.test(e.content)))
    await say(page, '이번 주 언제 비어?')
    const fw = await lastCard(page, '이번 주 언제 비어?')
    check("F9 D-936 '이번 주 언제 비어?' → '이번 주 약속 없는 날 n일 — …' · 날마다 줄(주말 빼고) · AI 0", /^이번 주 약속 없는 날 \d+일 — /.test(fw.title) && /12\/15 \(화\)/.test(fw.text) && !/12\/19 \(토\)/.test(fw.text) && ai === 0, fw)
    if (SHOTS) await page.getByTestId('home-quick').screenshot({ path: path.join(SHOTS, 'free-week-390.png') }).catch(() => {})
    check('F5 390 넘침 0 · 화면 오류 0 · AI 0', (await overflowX(page)) <= 0 && errors.length === 0 && ai === 0, { errors, ai })
    // D-952 영업 말 — '○○ 유입 경로 스레드로 적어 줘'(전에는 스레드 글 만들기로) · '스레드 보고 문의 온 ○○ 등록해 줘'(유입 경로를 채운 새 잠재고객 창)
    await say(page, '다움에너지 유입 경로 스레드로 적어 줘')
    // 쓰는 일의 결과 판은 말을 되풀이하지 않는다 — 판 제목으로 기다린다
    await until(page, () => [...document.querySelectorAll('[data-testid="cmd-title"]')].some((x) => (x.textContent ?? '').includes('유입 경로를')), undefined, 8000)
    const src = { title: await page.evaluate(() => [...document.querySelectorAll('[data-testid="cmd-title"]')].map((x) => x.textContent ?? '').find((x) => x.includes('유입 경로를')) ?? '') }
    const undoBtn = await page.locator('[data-testid="cmd-undo"]').count().catch(() => 0)
    if (SHOTS) {
      await page.locator('[data-testid="cmd-undo"]').last().scrollIntoViewIfNeeded().catch(() => {})
      await page.screenshot({ path: path.join(SHOTS, 'source-edit-390.png') }).catch(() => {})
    }
    const savedSrc = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').find((c) => c.id === 'cli_daum')?.sales?.source ?? '')
    check("F21 D-952 '다움에너지 유입 경로 스레드로 적어 줘' → '다움에너지 유입 경로를 스레드로 적었어요' · 업체 기록 영업 칸 유입 경로 = 스레드 · [되돌리기] · AI 0", src.title === '다움에너지 유입 경로를 스레드로 적었어요' && savedSrc === '스레드' && undoBtn > 0 && ai === 0, { title: src.title, savedSrc, undoBtn })
    await say(page, '스레드 보고 문의 온 미래상사 등록해 줘')
    await page.waitForURL(/\/sales\/board/, { timeout: 8000 }).catch(() => {})
    const formOk = await until(page, () => {
      const dlg = document.querySelector('[role="dialog"]')
      return !!dlg && [...dlg.querySelectorAll('input')].some((i) => i.value === '미래상사') && [...dlg.querySelectorAll('select')].some((x) => x.value === '스레드')
    }, undefined, 8000)
    const madeLead = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]').some((c) => c.companyName === '미래상사'))
    check("F22 D-952 '스레드 보고 문의 온 미래상사 등록해 줘' → 영업 관리 새 잠재고객 창(회사명 미래상사 · 유입 경로 스레드 · 저장은 사람이 — 아직 등록 0) · AI 0", formOk && !madeLead && ai === 0, { url: page.url(), madeLead })
    if (SHOTS) await page.locator('[role="dialog"]').first().screenshot({ path: path.join(SHOTS, 'lead-by-voice-390.png') }).catch(() => {})
    check('F23 390 영업 보드 · 새 잠재고객 창 넘침 0 · 화면 오류 0', (await overflowX(page)) <= 0 && errors.length === 0, { errors })
    await ctx.close()
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 1 })
    await ctx.clock.install({ time: NOW })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    let ai = 0
    await page.route('**/api/ai-assist**', (r) => {
      ai += 1
      return r.fulfill({ status: 500, body: '{}' })
    })
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
    await page.evaluate(seedScript())
    await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
    await page.getByTestId('assistant-page').waitFor({ timeout: 10000 })
    await page.getByTestId('as-input').fill('지난달 성과 보여 줘')
    await page.getByTestId('as-send').click()
    const ok = await until(page, () => [...document.querySelectorAll('[data-testid="as-cmd"], [data-testid="cmd-result"]')].some((x) => /11월 성과 — /.test(x.textContent ?? '')), undefined, 10000)
    check("A1 AI 비서 '지난달 성과 보여 줘' → 대화에 '11월 성과 — …' 한 장 · AI 0", ok && ai === 0, { ok, ai })
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'perf-assistant-1440.png') })
    // D-917 앞선 AI 답(다음 할 일 3개)이 있는 대화에서 '이거 할 일로 넣어 줘' → 넣을 할 일 판 3줄(한 번 누르게)
    const iso = '2026-12-14T00:30:00.000Z'
    await page.evaluate((iso) => {
      const key = Object.keys(localStorage).find((k) => k.startsWith('axmvp.module.assistant.chats')) || 'axmvp.module.assistant.chats'
      const rows = JSON.parse(localStorage.getItem(key) || '[]')
      const owner = rows[0]?.data?.owner ?? 'local'
      rows.unshift({ id: 'conv_ref', clientId: 'cli_hansol', createdAt: iso, updatedAt: iso, data: { v: 1, title: '정책자금 다음 단계', clientId: 'cli_hansol', owner, createdAt: iso, updatedAt: iso, messages: [
        { id: 'm1', role: 'user', text: '한솔테크 정책자금 다음에 뭐 해야 돼?', at: iso },
        { id: 'm2', role: 'assistant', text: '정책자금 다음 단계예요', at: iso, answer: { headline: '정책자금 다음 단계예요', items: [{ title: '서류 준비', detail: '사업자등록증 · 재무제표' }], next: ['재무제표 3년치 받기', '사업계획서 초안 작성하기', '금요일까지 중진공 온라인 신청'] } },
      ] } })
      localStorage.setItem(key, JSON.stringify(rows))
    }, iso)
    await page.goto(BASE + '/assistant?c=conv_ref', { waitUntil: 'networkidle' })
    await page.getByTestId('assistant-page').waitFor({ timeout: 10000 })
    await page.getByTestId('as-input').fill('이거 할 일로 넣어 줘')
    await page.getByTestId('as-send').click()
    const refOk = await until(page, () => document.querySelectorAll('[data-testid="as-todo-cmd"] [data-testid="home-ask-cmd-text"]').length === 3, undefined, 8000)
    const refLines = refOk ? await page.locator('[data-testid="as-todo-cmd"] [data-testid="home-ask-cmd-text"]').evaluateAll((els) => els.map((e) => e.value)) : []
    const refDays = refOk ? await page.locator('[data-testid="as-todo-cmd"] [data-testid="home-ask-cmd-item"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-date'))) : []
    check("A2 D-917 앞선 AI 답이 있는 대화에서 '이거 할 일로 넣어 줘' → 그 답의 다음 할 일 3줄(금요일 → 12/18 · 한솔테크) · 바로 넣지 않음 · AI 0", refOk && /재무제표 3년치 받기/.test(refLines[0]) && /중진공 온라인 신청/.test(refLines[2]) && refDays[2] === '2026-12-18' && (await page.locator('[data-testid="as-todo-cmd"] [data-testid="home-ask-cmd"]').getAttribute('data-saved')) === '0' && ai === 0, { refLines, refDays, ai })
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'answer-ref-1440.png') })
    // D-960 기억 묻기 — '한솔테크 관련 기억 뭐 있어' → AI 비서 기억 창고 그대로 한 장(AI 0)
    await page.evaluate((iso) => {
      const owner = 'local'
      localStorage.setItem('axmvp.module.assistant.memory', JSON.stringify([
        { id: 'aim_e2e1', createdAt: iso, updatedAt: iso, data: { text: '한솔테크 대표님은 오전 통화 선호', owner, kind: 'manual', clientId: '', pinned: false, createdAt: iso, updatedAt: iso } },
        { id: 'aim_e2e2', createdAt: iso, updatedAt: iso, data: { text: '보고서는 한 장으로', owner, kind: 'manual', clientId: '', pinned: false, createdAt: iso, updatedAt: iso } },
      ]))
    }, iso)
    await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
    await page.getByTestId('assistant-page').waitFor({ timeout: 10000 })
    await page.getByTestId('as-input').fill('한솔테크 관련 기억 뭐 있어')
    await page.getByTestId('as-send').click()
    const memOk = await until(page, () => [...document.querySelectorAll('[data-testid="as-cmd"], [data-testid="cmd-result"]')].some((x) => /한솔테크\(주\)에 대해 기억해 둔 것 1개/.test(x.textContent ?? '') && /오전 통화 선호/.test(x.textContent ?? '')), undefined, 10000)
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'memory-ask-1440.png') })
    check("A4 D-960 AI 비서 '한솔테크 관련 기억 뭐 있어' → '한솔테크(주)에 대해 기억해 둔 것 1개' · 오전 통화 선호(기억 창고 그대로) · AI 0", memOk && ai === 0, { memOk, ai })
    // D-963 기록에서 찾기 — '한솔테크 대표님 골프 좋아한다고 했었나' → 업무 일기 · 기억 창고에서 '골프' 가 든 줄 그대로(AI 0)
    await page.evaluate(() => {
      const j = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
      if (!j.some((e) => e.id === 'jn_recall_1')) j.push({ id: 'jn_recall_1', workspaceId: null, ownerId: null, entryDate: '2026-12-11', entryType: 'note', content: '대표님 골프 좋아하심 — 다음 달 라운딩 제안', clientId: 'cli_hansol', projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: '2026-12-11T01:00:00.000Z', updatedAt: '2026-12-11T01:00:00.000Z' })
      localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(j))
    })
    await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
    await page.getByTestId('assistant-page').waitFor({ timeout: 10000 })
    await page.getByTestId('as-input').fill('한솔테크 대표님 골프 좋아한다고 했었나')
    await page.getByTestId('as-send').click()
    const recallOk = await until(page, () => [...document.querySelectorAll('[data-testid="as-cmd"], [data-testid="cmd-result"]')].some((x) => /한솔테크\(주\) 기록에 '골프'가 나온 곳 1개/.test(x.textContent ?? '') && /라운딩 제안/.test(x.textContent ?? '')), undefined, 10000)
    await page.getByTestId('as-input').fill('한솔테크 대표님 요트 좋아한다고 했었나')
    await page.getByTestId('as-send').click()
    const noneOk = await until(page, () => [...document.querySelectorAll('[data-testid="as-cmd"], [data-testid="cmd-result"]')].some((x) => /'요트'를 못 찾았어요/.test(x.textContent ?? '')), undefined, 10000)
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'recall-1440.png') })
    check("A5 D-963 AI 비서 '한솔테크 대표님 골프 좋아한다고 했었나' → '한솔테크(주) 기록에 '골프'가 나온 곳 1개'(업무 일기 그 줄) · 없는 낱말은 '못 찾았어요'(지어내지 않음) · AI 0", recallOk && noneOk && ai === 0, { recallOk, noneOk, ai })
    // D-966 누구를 만났는지 — '어제 누구 만났지' → 업무 일기의 미팅 메모(어제 = 12/13) · AI 0
    await page.evaluate(() => {
      const j = JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') || '[]')
      if (!j.some((e) => e.id === 'jn_met_1')) j.push({ id: 'jn_met_1', workspaceId: null, ownerId: null, entryDate: '2026-12-13', entryType: 'note', content: '다움에너지 2차 미팅 — 태양광 설비 자금 이야기', clientId: 'cli_daum', projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: '2026-12-13T01:00:00.000Z', updatedAt: '2026-12-13T01:00:00.000Z' })
      localStorage.setItem('axmvp.v1.ops_journal_entries', JSON.stringify(j))
    })
    await page.goto(BASE + '/assistant', { waitUntil: 'networkidle' })
    await page.getByTestId('assistant-page').waitFor({ timeout: 10000 })
    await page.getByTestId('as-input').fill('어제 누구 만났지')
    await page.getByTestId('as-send').click()
    const metOk = await until(page, () => [...document.querySelectorAll('[data-testid="as-cmd"], [data-testid="cmd-result"]')].some((x) => /어제 만난 업체 \d+곳/.test(x.textContent ?? '') && /태양광 설비 자금/.test(x.textContent ?? '')), undefined, 10000)
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'met-1440.png') })
    check("A6 D-966 AI 비서 '어제 누구 만났지' → '어제 만난 업체 n곳'(업무 일기의 미팅 메모 그 줄) · AI 0", metOk && ai === 0, { metOk, ai })
    check('A3 1440 넘침 0 · 화면 오류 0', (await overflowX(page)) <= 0 && errors.length === 0, errors)
    await ctx.close()
  }
} finally {
  await browser.close()
}
console.log(`\nqa:perf: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
