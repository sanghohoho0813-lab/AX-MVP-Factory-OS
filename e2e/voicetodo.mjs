/**
 * qa:voicetodo — D-759 말로 적기(조용해도 3분 · 파동) · D-760 말로 할 일 넣기.
 *
 * 브라우저 받아 적기는 가짜(window.webkitSpeechRecognition 흉내 — 8초 조용하면 스스로 끝나는 진짜 브라우저처럼) ·
 * 시계는 Playwright 시계로 빨리 돌린다(3분을 몇 초에).
 *
 *  390  마이크 → 듣는 중(파동 · [✕] · [✓] · 0:00) · 말하면 파동 크게 · 글이 칸에 바로
 *       → 2분 50초 조용(받아 적기가 여러 번 스스로 끝나도) 계속 듣는 중 · '더 기다려요' · 앞 말 남음
 *       → 이어 말함 → [✓] → 칸에 전부 → [보내기] → '이렇게 넣을게요' 판(할 일 2 · 업체 붙음)
 *       → 날짜 고치기 · 글 고치기 → [2개 넣기] → 업무 일기 할 일(오늘 · 내일 · 업체) · 오늘 할 일 목록에 보임
 *       → [되돌리기] → 지워짐 · 판 돌아옴 → 다시 넣기
 *       → 3분 조용 → 저절로 멈춤 · 알림 · 글 남음 · [✕] → 처음 글 · 듣는 중 [보내기] → 끝 + 판(내일 오후 3시)
 *       → 묻는 말은 판 없이 보통 질문으로 · 판 접힘 · 넘침 0 · 단추 40px · 마이크 허락 거절 → 사람 말 알림
 *  1440 듣는 중 모양(모델 고르기 숨김 · 파동) · 받아 적기 없는 브라우저는 마이크 단추 0
 *
 *   node e2e/voicetodo.mjs http://localhost:4390 [사진 폴더]
 */
import { chromium } from 'playwright'
import path from 'node:path'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
const SHOTS = process.argv[3] ?? ''
let pass = 0
let fail = 0
const check = (n, c, d) => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c || d === undefined ? '' : ' ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 400)}`)
}
const shot = async (loc, name) => {
  if (SHOTS) await loc.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}

/* 가짜 받아 적기 — 8초 조용하면 no-speech 오류 뒤 스스로 끝남(크롬처럼) · stop 은 듣던 말을 굳히고 끝 · abort 는 그냥 끝 */
const FAKE_SPEECH = `
  window.__sr = { starts: 0, aborted: 0, current: null, deny: false }
  class FakeSR {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.onresult = null; this.onend = null; this.onerror = null; this.onspeechstart = null; this._r = []; this._on = false }
    start() {
      if (this._on) throw new Error('InvalidStateError')
      this._on = true; window.__sr.starts++; window.__sr.current = this
      if (window.__sr.deny) { setTimeout(() => { this.onerror && this.onerror({ error: 'not-allowed' }); this._end() }, 0); return }
      this._quiet()
    }
    _quiet() { clearTimeout(this._t); this._t = setTimeout(() => { if (!this._on) return; this.onerror && this.onerror({ error: 'no-speech' }); this._end() }, 8000) }
    _end() { if (!this._on) return; this._on = false; clearTimeout(this._t); setTimeout(() => this.onend && this.onend(), 0) }
    _emit() { const results = this._r.map((r) => Object.assign([{ transcript: r.t }], { isFinal: r.f })); this.onresult && this.onresult({ results, resultIndex: 0 }) }
    stop() { const last = this._r[this._r.length - 1]; if (last && !last.f) { last.f = true; this._emit() } this._end() }
    abort() { window.__sr.aborted++; this._on = false; clearTimeout(this._t); setTimeout(() => this.onend && this.onend(), 0) }
    say(t, f) { this.onspeechstart && this.onspeechstart(); const last = this._r[this._r.length - 1]; if (last && !last.f) { last.t = t; last.f = f } else this._r.push({ t, f }); this._emit(); this._quiet() }
  }
  window.webkitSpeechRecognition = FakeSR
  window.SpeechRecognition = FakeSR
  window.__say = (t, f = true) => window.__sr.current && window.__sr.current._on && window.__sr.current.say(t, f)
`
const NO_SPEECH = `try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition } catch {} ; window.webkitSpeechRecognition = undefined; window.SpeechRecognition = undefined`

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
const journal = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.ops_journal_entries') ?? '[]'))

async function openHome(ctx, init, mode = 'confirm') {
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  // AI 로 가는 길은 막아 둔다(이 시험은 규칙 판만 본다 — 묻는 말은 규칙 정리로)
  await page.route('**/api/ai-assist**', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"off"}' }))
  await page.addInitScript(init)
  await page.clock.install({ time: new Date('2026-12-08T10:00:00+09:00') })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(seedScript())
  await page.evaluate((m) => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('axmvp.home.ask')) localStorage.removeItem(k)
    // D-763 기본은 '바로 넣기' — 예전 판 흐름을 보는 칸은 '확인 후' 로
    if (m === 'confirm') localStorage.setItem('axmvp.voiceTodo.mode', 'confirm')
    else localStorage.removeItem('axmvp.voiceTodo.mode')
  }, mode)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  return { page, errors }
}

/* ---------------- 390 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const { page, errors } = await openHome(ctx, FAKE_SPEECH)
  const ox = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  const input = page.getByTestId('home-ask-input')
  const mic = page.getByTestId('home-ask-mic')
  const toastText = () => page.getByTestId('toast-stack').innerText().catch(() => '')

  check('390: 마이크 단추 보임(받아 적기 되는 브라우저)', await mic.isVisible())
  await mic.click()
  await page.getByTestId('home-ask-listening').waitFor({ timeout: 3000 })
  const mb = await mic.boundingBox()
  const cb = await page.getByTestId('home-ask-mic-cancel').boundingBox()
  check('D-759 듣는 중 — 파동 · [✕] · [✓](40px) · 0:00 · 칸은 읽기만', (await page.getByTestId('voice-wave').isVisible()) && (await mic.getAttribute('data-listening')) === '1' && (await mic.getAttribute('aria-label')) === '받아 적기 끝' && mb.width >= 39.5 && cb && cb.width >= 39.5 && (await page.getByTestId('home-ask-mic-time').innerText()).trim() === '0:00' && (await input.getAttribute('readonly')) !== null, { mb, cb })
  check('D-759 처음엔 조용한 파동(data-speaking=0)', (await page.getByTestId('voice-wave').getAttribute('data-speaking')) === '0')
  await page.evaluate(() => window.__say('오늘 일정에', false))
  await page.waitForTimeout(150)
  check('D-759 말하면 파동이 크게 · 듣는 중인 말이 칸에 바로', (await page.getByTestId('voice-wave').getAttribute('data-speaking')) === '1' && (await input.inputValue()).includes('오늘 일정에'), await input.inputValue())
  await shot(page.getByTestId('home-ask'), 'voice-listening-390')
  check('390: 듣는 중 넘침 0', (await ox()) <= 0, await ox())

  // 2분 50초 조용 — 가짜 받아 적기는 8초마다 스스로 끝남 → 앱이 다시 켬
  const before = await page.evaluate(() => window.__sr.starts)
  await page.clock.runFor(170_000)
  await page.waitForTimeout(100)
  const after = await page.evaluate(() => window.__sr.starts)
  check('D-759 2분 50초 조용해도 계속 듣는 중(받아 적기가 스스로 끝날 때마다 다시 켬)', (await mic.getAttribute('data-listening')) === '1' && after - before >= 15, { before, after })
  check("D-759 조용하면 '말이 없어도 0:10 더 기다려요' · 지난 시간 2:50", /말이 없어도 0:1\d 더 기다려요/.test(await page.getByTestId('home-ask-mic-hint').innerText()) && (await page.getByTestId('home-ask-mic-time').innerText()).trim() === '2:50', await page.getByTestId('home-ask-mic-hint').innerText())
  check('D-759 앞에 한 말(듣던 말)은 남음', (await input.inputValue()).startsWith('오늘 일정에'), await input.inputValue())
  await page.evaluate(() => window.__say('한솔테크 미팅이랑 세무서 서류 제출 추가해 줘', true))
  await page.waitForTimeout(100)
  await mic.click()
  await page.waitForTimeout(150)
  check('D-759 [✓] → 듣기 끝 · 칸에 한 말 전부 · 다시 고칠 수 있음', (await page.getByTestId('home-ask-listening').count()) === 0 && (await input.inputValue()) === '오늘 일정에 한솔테크 미팅이랑 세무서 서류 제출 추가해 줘' && (await input.getAttribute('readonly')) === null, await input.inputValue())

  // D-760 보내기 → 판
  await page.getByTestId('home-ask-send').click()
  const card = page.getByTestId('home-ask-cmd')
  await card.waitFor({ timeout: 3000 })
  const texts = await card.getByTestId('home-ask-cmd-text').evaluateAll((els) => els.map((e) => e.value))
  check("D-760 '이렇게 넣을게요' 판 — 할 일 2 · 오늘 2 · 한솔테크에 붙음 · AI 로 안 감(대화 줄 0)", texts.join('|') === '한솔테크 미팅|세무서 서류 제출' && (await card.getByTestId('home-ask-cmd-head').innerText()).includes('할 일 2개로 넣을게요') && (await card.getByTestId('home-ask-cmd-head').innerText()).includes('오늘 2') && (await card.getByTestId('home-ask-cmd-meta').first().innerText()).includes('한솔테크') && (await page.getByTestId('home-ask-turn').count()) === 0, texts)
  check('390: 판 넘침 0 · [넣기] 40px', (await ox()) <= 0 && (await card.getByTestId('home-ask-cmd-save').boundingBox()).height >= 39.5, await ox())
  await card.getByTestId('home-ask-cmd-day').nth(1).selectOption('2026-12-09')
  await card.getByTestId('home-ask-cmd-text').nth(1).fill('세무서 부가세 서류 제출')
  const clipped = await card.getByTestId('home-ask-cmd-text').evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2).length)
  check('390: 판 할 일 글이 칸 안에 다 보임(긴 글은 줄바꿈 · 잘림 0)', clipped === 0, clipped)
  await shot(card, 'voice-card-390')
  await card.getByTestId('home-ask-cmd-save').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1', null, { timeout: 5000 })
  let j = await journal(page)
  const a = j.find((e) => e.content === '한솔테크 미팅')
  const b = j.find((e) => e.content === '세무서 부가세 서류 제출')
  check('D-760 [2개 넣기] → 업무 일기 할 일 — 오늘 · 한솔테크 / 고친 날짜(내일) · 고친 글', !!a && a.entryType === 'follow_up' && a.dueDate === '2026-12-08' && a.clientId === 'cli_hansol' && !!b && b.dueDate === '2026-12-09' && !b.clientId, { a, b })
  check("D-760 판 '할 일 2개를 넣었어요' · [일정에서 보기] · 알림", (await card.getByTestId('home-ask-cmd-head').innerText()).includes('할 일 2개를 넣었어요') && (await card.getByTestId('home-ask-cmd-calendar').isVisible()) && (await toastText()).includes('할 일 2개를 넣었어요'))
  await page.waitForTimeout(300)
  check('D-760 오늘 화면 할 일에 바로 보임(다시 읽음)', (await page.locator('main').innerText()).split('한솔테크 미팅').length > 2, (await page.locator('main').innerText()).slice(0, 200))
  await shot(card, 'voice-card-saved-390')
  await card.getByTestId('home-ask-cmd-undo').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '0', null, { timeout: 5000 })
  j = await journal(page)
  check('D-760 [되돌리기] → 넣은 2개 지움 · 판이 돌아옴(고친 글 그대로)', !j.some((e) => e.content === '한솔테크 미팅' || e.content === '세무서 부가세 서류 제출') && (await card.getByTestId('home-ask-cmd-text').nth(1).inputValue()) === '세무서 부가세 서류 제출')
  await card.getByTestId('home-ask-cmd-save').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1', null, { timeout: 5000 })
  check('D-760 다시 넣기 → 2개', (await journal(page)).filter((e) => e.content === '한솔테크 미팅' || e.content === '세무서 부가세 서류 제출').length === 2)

  // 3분 조용 → 저절로 멈춤
  await input.fill('적던 글')
  await mic.click()
  await page.evaluate(() => window.__say('다움에너지 통화', true))
  await page.clock.runFor(181_000)
  await page.waitForTimeout(200)
  check("D-759 3분 동안 말이 없으면 저절로 멈춤 · 알림 · 적던 글 + 한 말 남음", (await page.getByTestId('home-ask-listening').count()) === 0 && (await toastText()).includes('3분 동안 말이 없어') && (await input.inputValue()) === '적던 글 다움에너지 통화', { v: await input.inputValue(), t: await toastText() })

  // [✕] → 처음 글로
  await mic.click()
  await page.evaluate(() => window.__say('이건 버릴 말', true))
  await page.getByTestId('home-ask-mic-cancel').click()
  await page.waitForTimeout(150)
  check('D-759 [✕] → 받아 적은 말 버림 · 처음 글 그대로 · 마이크 꺼짐', (await input.inputValue()) === '적던 글 다움에너지 통화' && (await page.getByTestId('home-ask-listening').count()) === 0 && (await page.evaluate(() => window.__sr.current._on)) === false)

  // 듣는 중 [보내기] → 끝 + 보내기
  await input.fill('')
  await mic.click()
  await page.evaluate(() => window.__say('내일 오후 3시에 다움에너지 미팅 잡아 줘', true))
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="home-ask-cmd-text"]')].map((e) => e.value).join('|') === '오후 3시 다움에너지 미팅', null, { timeout: 5000 }).catch(() => {})
  check("D-759 듣는 중 [보내기] → 듣기 끝 + 판 '오후 3시 다움에너지 미팅' · 내일", (await page.getByTestId('home-ask-listening').count()) === 0 && (await card.getByTestId('home-ask-cmd-text').first().inputValue()) === '오후 3시 다움에너지 미팅' && (await card.getByTestId('home-ask-cmd-item').first().getAttribute('data-date')) === '2026-12-09')

  // 묻는 말은 판 없이 — 판 접힘
  const n0 = (await journal(page)).length
  await input.fill('할 일에 어떻게 추가해?')
  await page.getByTestId('home-ask-send').click()
  // D-822 하는 법을 묻는 말은 기능 안내 한 장으로 답한다(할 일 넣는 판 · 할 일은 그대로 0)
  await page.locator('[data-testid="home-ask-turn"], [data-testid="home-ask-run"]').first().waitFor({ timeout: 8000 }).catch(() => {})
  check('D-760 묻는 말은 판 없이 답(하는 법 한 장 · D-822)으로 · 앞 판은 접힘 · 할 일 안 늘어남', (await page.getByTestId('home-ask-cmd').count()) === 0 && (await page.locator('[data-testid="home-ask-turn"], [data-testid="home-ask-run"]').count()) >= 1 && (await journal(page)).length === n0)

  // 마이크 허락 거절 → 사람 말
  await page.evaluate(() => { window.__sr.deny = true })
  await mic.click()
  await page.waitForTimeout(300)
  check("D-759 마이크 허락 거절 → '마이크 사용을 허락해 주세요' · 듣기 꺼짐 · 영어 원문 0", (await toastText()).includes('마이크 사용을 허락해 주세요') && (await page.getByTestId('home-ask-listening').count()) === 0 && !/not-allowed/.test(await toastText()), await toastText())
  check('390: 넘침 0 · 오류 0', (await ox()) <= 0 && errors.length === 0, { ox: await ox(), errors })
  await ctx.close()
}

/* ---------------- D-763 바로 넣기(기본) · 핵심만 · 설정 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const { page, errors } = await openHome(ctx, FAKE_SPEECH, 'auto')
  const mic = page.getByTestId('home-ask-mic')
  await mic.click()
  await page.getByTestId('home-ask-listening').waitFor({ timeout: 3000 })
  // 대표가 실제로 한 말 그대로
  await page.evaluate(() => window.__say('듣고 있어 저녁에 등록 해 줘 저녁에 운동도 하라고 저녁 운동 이렇게', true))
  await page.waitForTimeout(100)
  await page.getByTestId('home-ask-send').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1', null, { timeout: 6000 }).catch(() => {})
  const card = page.getByTestId('home-ask-cmd')
  let j = await journal(page)
  const ex = j.find((e) => e.content === '저녁 운동')
  check("D-763 바로 넣기(기본) — 묻지 않고 바로 '저녁 운동' 한 줄 · 개인 일정 · 오늘(군말 · 되풀이 0)", (await card.getAttribute('data-saved')) === '1' && !!ex && ex.dueDate === '2026-12-08' && !j.some((e) => /듣고 있어|하라고|이렇게/.test(e.content)) && (await card.getByTestId('home-ask-cmd-save').count()) === 0, { ex, saved: await card.getAttribute('data-saved') })
  check("D-763 넣은 판 — '할 일 1개를 넣었어요' · [되돌리기] · [일정에서 보기]", (await card.getByTestId('home-ask-cmd-head').innerText()).includes('할 일 1개를 넣었어요') && (await card.getByTestId('home-ask-cmd-undo').isVisible()) && (await card.getByTestId('home-ask-cmd-calendar').isVisible()))
  await shot(card, 'voice-auto-saved-390')
  await card.getByTestId('home-ask-cmd-undo').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '0', null, { timeout: 5000 }).catch(() => {})
  j = await journal(page)
  check('D-763 [되돌리기] → 지워짐 · 판이 고칠 수 있게 돌아옴', !j.some((e) => e.content === '저녁 운동') && (await card.getByTestId('home-ask-cmd-text').first().inputValue()) === '저녁 운동')
  // D-826 말끝 없이 적은 약속 — 시킨 말이 아니라 '바로 넣기' 여도 바로 넣지 않고 판에서 한 번 누르게
  {
    const before = (await journal(page)).length
    await page.getByTestId('home-ask-input').fill('금요일 세무사 통화')
    await page.getByTestId('home-ask-send').click()
    await page.waitForFunction(() => (document.querySelector('[data-testid="home-ask-cmd-text"]')?.value ?? '') === '세무사 통화', null, { timeout: 5000 }).catch(() => {})
    await page.waitForTimeout(500)
    const c2 = page.getByTestId('home-ask-cmd')
    const date = await c2.getByTestId('home-ask-cmd-item').first().getAttribute('data-date').catch(() => '')
    check("D-826 '금요일 세무사 통화'(넣어 줘 없이) → 바로 넣지 않고 '이렇게 넣을게요' 판(세무사 통화 · 금요일) · [넣기] 전엔 할 일 그대로", (await c2.getAttribute('data-saved')) === '0' && (await c2.getByTestId('home-ask-cmd-text').first().inputValue()) === '세무사 통화' && date === '2026-12-11' && (await c2.getByTestId('home-ask-cmd-save').isVisible()) && (await journal(page)).length === before, { date, saved: await c2.getAttribute('data-saved') })
    await shot(c2, 'bare-todo-390')
    await c2.getByTestId('home-ask-cmd-save').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '1', null, { timeout: 6000 }).catch(() => {})
    const made = (await journal(page)).find((e) => e.content === '세무사 통화')
    check('D-826 [넣기] 한 번 → 금요일 할 일로 들어감 · [되돌리기]', !!made && made.dueDate === '2026-12-11' && (await c2.getByTestId('home-ask-cmd-undo').isVisible()), made)
    await c2.getByTestId('home-ask-cmd-undo').click()
    await page.waitForFunction(() => document.querySelector('[data-testid="home-ask-cmd"]')?.getAttribute('data-saved') === '0', null, { timeout: 5000 }).catch(() => {})
    const after = await journal(page)
    // 묻는 말 · 이미 한 일은 판을 열지 않는다
    await page.getByTestId('home-ask-input').fill('금요일 미팅 있어?')
    await page.getByTestId('home-ask-send').click()
    await page.locator('[data-testid="home-ask-turn"], [data-testid="home-ask-run"]').first().waitFor({ timeout: 8000 }).catch(() => {})
    check("D-826 되돌리면 지워짐 · 묻는 말('금요일 미팅 있어?')은 판 없이 답", !after.some((e) => e.content === '세무사 통화') && (await page.getByTestId('home-ask-cmd').count()) === 0 && (await journal(page)).length === after.length)
  }
  // 설정 › 계정 · 보기 — '말로 할 일 넣기' 확인 후
  await page.goto(BASE + '/settings', { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const opt = (v) => page.locator(`[data-testid="settings-voice-todo-option"][data-value="${v}"]`)
  const def = await opt('auto').getAttribute('aria-checked').catch(() => '')
  await opt('confirm').click()
  await page.waitForTimeout(150)
  const stored = await page.evaluate(() => localStorage.getItem('axmvp.voiceTodo.mode'))
  check("D-763 설정 '말로 할 일 넣기' — 기본 '바로' · '확인 후' 누르면 기억", def === 'true' && (await opt('confirm').getAttribute('aria-checked')) === 'true' && stored === 'confirm', { def, stored })
  const sw = await page.getByTestId('settings-voice-todo').boundingBox()
  check('D-763 설정 줄 390 넘침 0 · 고르개 40px', (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0 && (await opt('confirm').boundingBox()).height >= 39.5, sw)
  await shot(page.getByTestId('settings-voice-todo'), 'voice-setting-390')
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.getByTestId('home-ask').waitFor()
  const n0 = (await journal(page)).length
  await page.getByTestId('home-ask-input').fill('오늘 일정에 세무서 서류 제출 넣어 줘')
  await page.getByTestId('home-ask-send').click()
  await page.getByTestId('home-ask-cmd').waitFor({ timeout: 4000 })
  await page.waitForTimeout(400)
  check("D-763 '확인 후' 로 바꾸면 예전처럼 판 → [넣기] 전엔 안 넣음", (await page.getByTestId('home-ask-cmd').getAttribute('data-saved')) === '0' && (await page.getByTestId('home-ask-cmd-save').isVisible()) && (await journal(page)).length === n0)
  check('D-763 오류 0', errors.length === 0, errors)
  await ctx.close()
}

/* ---------------- 1440 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const { page, errors } = await openHome(ctx, FAKE_SPEECH)
  check('1440: 평소에는 모델 고르기 보임', await page.getByTestId('home-ask-model').isVisible())
  await page.getByTestId('home-ask-mic').click()
  await page.getByTestId('home-ask-listening').waitFor({ timeout: 3000 })
  await page.evaluate(() => window.__say('내일 오전 10시 한솔테크 서류 받기 일정에 넣어 줘', false))
  await page.waitForTimeout(200)
  check('1440: 듣는 중 — 모델 고르기 숨김 · 파동 · [✕] · 예시 안내', (await page.getByTestId('home-ask-model').count()) === 0 && (await page.getByTestId('voice-wave').isVisible()) && (await page.getByTestId('home-ask-mic-cancel').isVisible()))
  await shot(page.getByTestId('home-ask'), 'voice-listening-1440')
  await page.getByTestId('home-ask-send').click()
  await page.getByTestId('home-ask-cmd').waitFor({ timeout: 3000 })
  await shot(page.getByTestId('home-ask'), 'voice-card-1440')
  check('1440: 판 — 오전 10시 · 내일 · 한솔테크', (await page.getByTestId('home-ask-cmd-text').first().inputValue()) === '오전 10시 한솔테크 서류 받기' && (await page.getByTestId('home-ask-cmd-item').first().getAttribute('data-date')) === '2026-12-09')
  check('1440: 오류 0', errors.length === 0, errors)
  await ctx.close()
}

/* ---------------- 받아 적기 없는 브라우저 ---------------- */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true })
  const { page, errors } = await openHome(ctx, NO_SPEECH)
  check('받아 적기 없는 브라우저: 마이크 단추 0 · 글로 쓰는 할 일 말은 그대로', (await page.getByTestId('home-ask-mic').count()) === 0)
  await page.getByTestId('home-ask-input').fill('개인 일정에 치과 예약 넣어 줘')
  await page.getByTestId('home-ask-send').click()
  await page.getByTestId('home-ask-cmd').waitFor({ timeout: 3000 })
  check("글로 써도 같은 판 — '개인 일정' 표시", (await page.getByTestId('home-ask-cmd-meta').first().innerText()).includes('개인 일정'))
  check('오류 0', errors.length === 0, errors)
  await ctx.close()
}

await browser.close()
console.log(`\nqa:voicetodo: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
