/**
 * qa:card — D-1037 명함으로 등록(연습 모드 · 390 / 1440 · 진짜 명함 그림을 이 기기에서 읽는다 — 글자 인식 부품을 받느라 인터넷 필요).
 *
 *   C1 390 영업 관리 › 새 잠재고객 › [명함이 있으면 찍어서 등록] → 사진 한 장 → 이름 · 회사 · 휴대폰 · 이메일이 채워지고 사진이 나란히
 *   C2 만난 곳 → 등록 → 잠재 고객 칸 · 유입 경로 · 첫 인사 문구(만난 곳 · 오늘) → [보냈어요] → 할 일 끝
 *   C3 여러 장 한 번에 — 앞뒤로 찍은 명함은 한 곳 · 이미 있는 업체는 '빈 칸만' · 끈 줄은 등록 0
 *   C4 저장이 끊기면 넣은 곳은 빠지고 남은 것만 다시 → 두 벌 0 → [되돌리기] 전부
 *   C5 메일 서명 글 · 연락처 파일(.vcf) · 연락처가 많으면 모두 꺼 둔 채 · 읽을 수 없는 파일 안내
 *   C6 말 '오늘 받은 명함 등록해 줘' · 오늘 대화창에 명함 사진 + '이 명함 등록해 줘' → 같은 창에 그 사진
 *   C7 닫기 전 묻기 · 넘침 0 · 단추 40px · JS 오류 0 · 사진을 밖으로 보내지 않음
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
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined
const browser = await chromium.launch({ proxy })

/* ---- 명함 그림 — 진짜 글꼴 · 책상 위에 기울여 찍은 것처럼 ---- */
const CARDS = {
  A: ['background:#fff', '<div style="padding:46px 60px"><div style="font-size:34px;font-weight:800;color:#0b4da2">HANSOL TECH</div><div style="font-size:26px;margin-top:4px">주식회사 한빛테크</div><div style="margin-top:64px;font-size:44px;font-weight:700;letter-spacing:10px">김한솔 <span style="font-size:24px;font-weight:400;letter-spacing:0">대표이사</span></div><div style="margin-top:30px;font-size:21px;line-height:1.6;color:#333">경기도 화성시 동탄산단로 123, 4층<br>T. 031-123-4567 &nbsp; F. 031-123-4568<br>M. 010-1234-5678<br>E. hansol@hansoltech.co.kr<br>www.hansoltech.co.kr</div></div>'],
  C: ['background:#fdfbf4', '<div style="display:flex;padding:60px 50px;gap:50px"><div style="width:300px;border-right:2px solid #999;padding-right:30px"><div style="font-size:52px;font-weight:900;color:#a33">우일</div><div style="font-size:24px">우일정밀</div><div style="font-size:17px;margin-top:10px">CNC · MCT 정밀가공 전문</div></div><div><div style="font-size:22px">영업부 / 부장</div><div style="font-size:42px;font-weight:700">박정우</div><div style="margin-top:40px;font-size:20px;line-height:1.7">H.P 010-3344-5566<br>TEL (055) 288-1234<br>FAX (055) 288-1235<br>E-mail woo3344@naver.com<br>경남 창원시 성산구 공단로 98번길 12</div></div></div>'],
  C2: ['background:#fdfbf4', '<div style="padding:60px 70px"><div style="font-size:40px;font-weight:800">WOOIL Precision</div><div style="margin-top:60px;font-size:36px;font-weight:700">Park Jung Woo</div><div style="font-size:22px">Sales Department</div><div style="margin-top:50px;font-size:24px;line-height:1.7">Mobile 010-3344-5566<br>E-mail woo3344@naver.com</div></div>'],
}
const maker = await (await browser.newContext({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 })).newPage()
await maker.goto(BASE + '/privacy', { waitUntil: 'networkidle' })
const draw = async (key) => {
  const [css, html] = CARDS[key]
  await maker.evaluate(([css, html]) => {
    document.body.innerHTML = `<div style="position:fixed;inset:0;background:linear-gradient(140deg,#8a6b4d,#5b4433);display:flex;align-items:center;justify-content:center"><div style="width:900px;height:500px;font-family:'Noto Sans KR Variable',sans-serif;overflow:hidden;${css};transform:perspective(1600px) rotateX(9deg) rotateY(-7deg) rotate(-3deg);box-shadow:0 20px 50px #0008;filter:brightness(.86) contrast(.92) blur(.4px)">${html}</div></div>`
  }, [css, html])
  await maker.evaluate(() => document.fonts.ready)
  await maker.waitForTimeout(400)
  return { name: `명함-${key}.jpg`, mimeType: 'image/jpeg', buffer: await maker.screenshot({ type: 'jpeg', quality: 82 }) }
}
const IMG = { A: await draw('A'), C: await draw('C'), C2: await draw('C2') }
await maker.context().close()

const errs = []
/** 사진이 밖으로 나가는지 — 받는 것(글자 인식 부품) 말고 보내는 요청 */
const posts = []
const open = async (phone) => {
  const ctx = await browser.newContext({ ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } }), deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', ignoreHTTPSErrors: true })
  await ctx.clock.install({ time: new Date(`${T}T18:00:00+09:00`) })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  p.on('request', (r) => { if (r.method() !== 'GET') posts.push(`${r.method()} ${r.url().slice(0, 90)}`) })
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
const all = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CLIENTS)
const byName = async (n) => (await all()).find((c) => c.companyName === n)
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
}
const wide = () => page.evaluate(() => Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, ...[...document.querySelectorAll('[role=dialog]')].map((d) => d.scrollWidth - d.clientWidth)))
const small = () => page.evaluate(() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] input[type=date]')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39.5).map((e) => `${e.innerText?.slice(0, 20)} ${Math.round(e.getBoundingClientRect().height)}`))
const read = (n = 1, ms = 90000) => page.waitForFunction((k) => { const r = [...document.querySelectorAll('[data-testid=card-row]')]; return r.length === k && r.every((x) => x.dataset.status === 'done') }, n, { timeout: ms })
const values = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-testid=card-fields] input')].map((i) => [i.dataset.testid.replace('card-', ''), i.value])))
const put = async (...files) => T_('card-input').setInputFiles(files)
const toast = async (re) => { try { await page.getByText(re).first().waitFor({ timeout: 6000 }); return true } catch { return false } }

/* C1 · C2 휴대폰 한 장 */
await go('/sales/board')
await page.getByRole('button', { name: '새 잠재고객' }).first().click()
await shot('c1-new')
await T_('prospect-card').click()
await T_('card-sheet').waitFor()
check('C1a 손으로 적는 창은 닫히고 명함 창 · 휴대폰은 [명함 찍기] 가 먼저', (await page.getByRole('dialog').count()) === 1 && (await T_('card-camera').isVisible()))
await shot('c1-first')
await put(IMG.A)
await page.waitForTimeout(700)
await shot('c1-reading')
await read()
const got = await values()
check('C1b 사진 한 장 → 칸이 채워짐(이름 · 회사 · 직함 · 휴대폰 · 이메일 · 회사 전화)', /테크/.test(got.company ?? '') && got.name === '김한솔' && got.mobile === '010-1234-5678' && got.email === 'hansol@hansoltech.co.kr' && got.tel === '031-123-4567', got)
check('C1c 사진이 칸 위에 나란히', await T_('card-photo').isVisible())
await T_('card-zoom').click()
check('C1d 작은 글씨는 [크게 보기] — 사진 칸 안에서만 밀어 본다', (await page.evaluate(() => { const i = document.querySelector('[data-testid=card-photo]'); return i.width > i.parentElement.clientWidth * 2 })) && (await wide()) <= 0)
await shot('c1-zoom')
await T_('card-zoom').click()
// 사진과 보고 고친다 — 작은 글씨는 틀리게 읽힐 수 있다
await T_('card-company').fill('주식회사 한빛테크')
await T_('card-title').fill('대표이사')
got.company = '주식회사 한빛테크'
await shot('c1-read')
await T_('card-place').fill('상공회의소 조찬모임')
await T_('card-save').scrollIntoViewIfNeeded()
await shot('c1-place')
check('C7a 390 넘침 0 · 단추 40px', (await wide()) <= 0 && (await small()).length === 0, [await wide(), await small()])
await T_('card-save').click()
await page.getByText('보낼 안내').first().waitFor()
const a = await byName(got.company)
check('C2a 잠재고객으로 — 대표 이름 · 유입 경로 · 첫 인사 할 일', a?.sales?.stage === 'lead' && a?.sales?.source === '모임/명함' && a?.representativeName === '김한솔' && a?.nextAction === '명함 인사 드리기 — 12/30 상공회의소 조찬모임' && a?.nextActionDueDate === T, a && [a.sales, a.nextAction, a.nextActionDueDate, a.representativeName])
const sheet = (await page.getByRole('dialog').innerText()).replace(/\s+/g, ' ')
check('C2b 첫 인사 문구가 바로 — 이 분 것만 · 만난 곳', /오늘 상공회의소 조찬모임에서 명함을 나누고 인사드려 반가웠습니다/.test(sheet) && (sheet.match(/명함 받은 분/g) ?? []).length === 1, sheet.slice(0, 500))
await shot('c2-hello')
await page.getByRole('dialog').getByRole('button', { name: /보냈어요/ }).first().click()
await page.waitForTimeout(500)
check('C2c [보냈어요] → 할 일 끝', (await byName(got.company))?.nextAction === '', (await byName(got.company))?.nextAction)
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
check('C2d 영업 보드에 바로 보임', (await page.locator('main:visible').innerText()).includes(got.company))

/* C5 휴대폰 — 글 · 닫기 전 묻기 */
await go('/sales/board?card=1')
await T_('card-as-text').click()
await T_('card-text').fill('안녕하세요')
await T_('card-text-read').click()
check('C5a 이름 · 전화가 없는 글은 넣지 않고 알림', (await T_('card-row').count()) === 0 && /찾지 못했어요/.test(await T_('card-msg').innerText()))
await T_('card-text').fill('감사합니다.\n\n이다움 드림\n(주)다움솔루션 | 대표이사\nM 010-7070-8080 | T 02-333-4444\ndaum@daumsol.co.kr')
await T_('card-text-read').click()
const sig = await values()
check('C5b 메일 서명 글 → 칸', sig.name === '이다움' && /다움솔루션/.test(sig.company) && sig.mobile === '010-7070-8080' && sig.email === 'daum@daumsol.co.kr', sig)
await page.keyboard.press('Escape')
await page.waitForTimeout(200)
check('C7b 닫기 전에 한 번 묻기', await T_('card-leave').isVisible())
await shot('c5-leave')
await T_('card-leave').click()
await page.waitForTimeout(200)
check('C7c 그만두면 등록 0 · 새로 고쳐도 창이 다시 안 뜸', !(await byName(sig.company)) && !page.url().includes('card=1'))

/* C6 말 · 붙인 사진 */
await go('/')
const box = page.getByTestId('home-ask-input').or(page.locator('textarea')).first()
await box.click()
await box.fill('오늘 받은 명함 등록해 줘')
await page.keyboard.press('Enter')
check('C6a 말 한마디 → 명함 창', await T_('card-sheet').waitFor({ timeout: 8000 }).then(() => true, () => false))
await page.context().close()

/* C3 · C4 · C6b PC */
page = await open(false)
const before = (await all()).length
const known = (await all()).find((c) => c.status !== 'archived' && !c.archivedAt)
await go('/sales/board?card=1')
await put(IMG.C, IMG.A, IMG.C2)
await read(2, 120000)
const rowsText = await T_('card-row').allInnerTexts()
check('C3a 석 장 → 두 곳(앞뒤로 찍은 명함은 한 곳으로)', rowsText.length === 2 && rowsText.some((t) => /박정우|우일정밀/.test(t)), rowsText)
await T_('card-row').filter({ hasText: /우일정밀/ }).getByTestId('card-edit').click()
const c = await values()
check('C3b 앞면의 한글 이름 · 회사를 지키고 뒷면으로 빈 칸만', c.company === '우일정밀' && c.name === '박정우' && c.mobile === '010-3344-5566' && (await T_('card-photo').count()) === 2, [c, await T_('card-photo').count()])
await shot('c3-many')
// 이미 있는 업체의 명함 · 끌 줄
const VCF = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:나과장', `ORG:${known.companyName}`, 'TITLE:과장', 'TEL;TYPE=CELL:010-4141-5151', 'END:VCARD', 'BEGIN:VCARD', 'VERSION:3.0', 'FN:엄마', 'TEL;TYPE=CELL:010-9191-9191', 'END:VCARD'].join('\r\n')
await put({ name: '연락처.vcf', mimeType: 'text/vcard', buffer: Buffer.from(VCF) }, { name: '메모.txt', mimeType: 'text/plain', buffer: Buffer.from('x') })
await read(4)
check('C5c 연락처 파일도 · 못 읽는 파일은 알림', (await T_('card-row').count()) === 4 && /사진과 연락처 파일/.test(await T_('card-msg').innerText()))
check('C3c 이미 있는 업체 — 새로 만들지 않는다고 알림', (await T_('card-had').innerText()).includes(known.companyName))
await T_('card-row').filter({ hasText: '엄마' }).getByTestId('card-on').uncheck()
const label = await T_('card-save').innerText()
check('C3d 단추에 하는 일이 그대로', label === '잠재고객 2곳 등록 · 1곳 빈 칸 채우기', label)
await T_('card-place').fill('AI 활용 세미나')
await shot('c3-all')
check('C7d 1440 넘침 0 · 단추 40px', (await wide()) <= 0 && (await small()).length === 0, [await wide(), await small()])
await page.evaluate((k) => {
  const set = Storage.prototype.setItem
  let n = 0
  window.__restore = () => { Storage.prototype.setItem = set }
  Storage.prototype.setItem = function (key, v) { if (key === k && ++n === 2) throw new Error('quota'); return set.call(this, key, v) }
}, CLIENTS)
await T_('card-save').click()
await page.waitForFunction(() => /다시 눌러/.test(document.querySelector('[data-testid=card-msg]')?.textContent ?? ''))
const mid = [(await all()).length - before, await T_('card-row').count()]
await shot('c4-stopped')
await page.evaluate(() => window.__restore())
await T_('card-save').click()
await page.waitForTimeout(900)
const list = await all()
check('C4a 끊기면 넣은 한 곳만 빠지고 남은 줄은 그대로 → 다시 누르면 두 벌 0', mid[0] === 1 && mid[1] === 3 && list.length === before + 2 && list.filter((x) => x.companyName === '우일정밀').length === 1, [mid, list.length - before])
const filled = list.find((x) => x.id === known.id)
check('C4b 있던 업체 — 적힌 연락처는 그대로 · 다른 분은 메모로', filled.contactPhone === known.contactPhone && filled.contactName === known.contactName && JSON.stringify(filled.notes_list).includes('나과장 과장 · 010-4141-5151'), filled.notes_list)
check('C4c 세미나에서 만난 분은 유입 경로도 교육/세미나 · 끈 줄은 등록 0', list.find((x) => x.companyName === '우일정밀')?.sales?.source === '교육/세미나' && !list.some((x) => x.companyName === '엄마'))
await toast(/되돌리기/)
await shot('c4-hello')
await page.getByRole('button', { name: '되돌리기' }).first().click()
await page.waitForTimeout(900)
const undone = (await all()).filter((x) => !x.archivedAt)
check('C4d [되돌리기] 한 번에 — 끊겨서 두 번에 넣은 것도 전부 · 메모도 지움', undone.length === before && !JSON.stringify(undone.find((x) => x.id === known.id).notes_list ?? []).includes('나과장'), [undone.length, before])

const MANY = Array.from({ length: 12 }, (_, i) => ['BEGIN:VCARD', 'VERSION:3.0', `FN:연락처${i}`, `TEL;TYPE=CELL:010-6000-00${String(10 + i)}`, 'END:VCARD'].join('\n')).join('\n')
await go('/sales/board?card=1')
await put({ name: '전체.vcf', mimeType: 'text/vcard', buffer: Buffer.from(MANY) })
await read(12)
check('C5d 연락처가 많으면 모두 꺼 둔 채', (await page.locator('[data-testid=card-on]:checked').count()) === 0 && (await T_('card-save').isDisabled()) && /모두 꺼 두었어요/.test(await T_('card-msg').innerText()))
await page.keyboard.press('Escape')
await T_('card-leave').click()

await go('/')
const file = page.locator('input[type=file]').first()
await file.setInputFiles([IMG.A])
await page.waitForTimeout(1500)
const box2 = page.getByTestId('home-ask-input').or(page.locator('textarea')).first()
await box2.fill('이 명함 등록해 줘')
await page.waitForFunction(() => !/읽는 중/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {})
await box2.press('Enter')
const handed = await T_('card-sheet').waitFor({ timeout: 10000 }).then(() => true, () => false)
if (handed) await read(1)
check('C6b 오늘 대화창에 붙인 명함 사진 + 이 명함 등록해 줘 → 같은 창에 그 사진이 읽혀 있음', handed && (await values()).mobile === '010-1234-5678', handed ? await values() : page.url())
// 사진을 그리는 도중에 꺼내 쓰면 화면이 다시 그려질 때 빈 창이 열렸다(열 번에 두세 번) — 여러 번 되풀이한다
let empty = 0
for (let i = 0; i < 8; i++) {
  await go('/')
  await page.locator('input[type=file]').first().setInputFiles([{ ...IMG.A, name: `명함${i}.jpg` }])
  await page.waitForTimeout(1200)
  const box = page.getByTestId('home-ask-input').or(page.locator('textarea')).first()
  await box.fill('이 명함 등록해 줘')
  await page.waitForFunction(() => !/읽는 중/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {})
  await box.press('Enter')
  await T_('card-sheet').waitFor({ timeout: 15000 })
  if (!(await T_('card-row').first().waitFor({ timeout: 3000 }).then(() => true, () => false))) empty += 1
}
check('C6c 여덟 번 되풀이해도 붙인 사진이 창에 늘 들어와 있다(빈 창 0)', empty === 0, empty)
check('C7e 사진을 밖으로 보내지 않음(보내는 요청 0) · JS 오류 0', posts.length === 0 && errs.length === 0, [posts, errs])
await browser.close()
console.log(`\ncard: ${pass} PASS · ${fail} FAIL`)
process.exit(fail ? 1 : 0)
