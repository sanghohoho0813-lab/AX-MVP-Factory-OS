/**
 * qa:bulkpaste — D-582 여러 업체 한 번에 등록(엑셀에서 복사해 붙여넣기).
 *
 *   B1 빈 화면(업체 0): [첫 업체 등록] 옆 [엑셀 목록 붙여넣기] · 쓸모없는 안내 줄 없음
 *   B2 붙여넣으면 '이렇게 읽었어요' — 제목 줄 · 칸 고르개 · 등록할 곳/겹치는 곳/이름 없는 줄 · 미리 보기
 *   B3 회사 이름 칸을 '쓰지 않음' 으로 바꾸면 등록을 막고 알려 줌 → 되돌리면 다시
 *   B4 어떤 업체인지 고르기 전에는 등록 단추가 꺼져 있음 → [계약 고객] → [n곳 등록] → 목록에 카드 n장 · 저장된 값
 *   B5 [더보기] › [여러 업체 한 번에 등록] — 같은 목록을 또 붙여넣으면 이미 있는 곳은 건너뛰고 새 곳만 · [잠재고객] → 영업 보드 잠재 칸
 *   B6 휴대폰 390 — 옆 넘침 0 · 40px 보다 작은 단추 0
 *   B7 /ops/clients?bulk=1 로 바로 열림(고객 첫 화면 '엑셀 목록 붙여넣기')
 *   B8 [더보기] › [업체 목록 엑셀 파일로] — CSV 파일 하나(제목 줄 · 한글 안 깨지게 BOM · 업체 수만큼)
 *   B9 붙여넣는 창 [엑셀 파일 고르기] — .xlsx 를 고르면 같은 미리 보기(표 위 제목 줄 빼기) · 못 읽는 파일은 까닭 한 줄
 *   B10 ~ B14 (D-1017) 쓰던 고객 엑셀 그대로 — 계약일 · 끝나는 날 · 잔금 · 업무 · 비고 → 제자리 · 단위를 모르는 금액은 묻는다 · 비밀 칸 0 · 이미 있는 곳은 빈 칸만 →
 *       결과 판 '지금 챙길 것' = 오늘 화면(재계약 · 받을 날 지난 돈 · 약속) → [되돌리기] 는 방금 넣은 것만 · 390
 *   B15 ~ B17 (D-1017) 목록이 바뀌면 고른 단위 · 칸 배치를 잊음 · 표 위 (단위: 천원) · 입금여부 O · 합계 줄 · 한 회사 두 줄 합치기 · 같은 이름의 다른 회사는 묻기
 *   N1 영업 보드 칸 이름 '1차 미팅 예정' · '1차 미팅 완료' 가 잘리지 않음
 *
 *   node e2e/bulkpaste.mjs <baseUrl> [사진 폴더]
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'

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
    console.log('FAIL ', n, d === undefined ? '' : JSON.stringify(d).slice(0, 400))
  }
}
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

/** 압축하지 않은(stored) zip 으로 만든 한 장짜리 엑셀 — 시험용(글자만) */
function storedXlsx(rows) {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const body = rows.map((cells, r) => `<row r="${r + 1}">${cells.map((v, c) => (v === '' ? '' : `<c r="${String.fromCharCode(65 + c)}${r + 1}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`)).join('')}</row>`).join('')
  const files = [
    ['xl/workbook.xml', '<?xml version="1.0"?><workbook><sheets><sheet name="거래처" sheetId="1"/></sheets></workbook>'],
    ['xl/worksheets/sheet1.xml', `<?xml version="1.0"?><worksheet><sheetData>${body}</sheetData></worksheet>`],
  ]
  const locals = []
  const centrals = []
  let offset = 0
  for (const [name, text] of files) {
    const nameBuf = Buffer.from(name, 'utf8')
    const data = Buffer.from(text, 'utf8')
    const crc = crc32(data) >>> 0
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt32LE(offset, 42)
    locals.push(local, nameBuf, data)
    centrals.push(central, nameBuf)
    offset += 30 + nameBuf.length + data.length
  }
  const cd = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(cd.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cd, end])
}

const EMPTY_SEED = `
  localStorage.setItem('axmvp.onboarding.prefs', ${JSON.stringify(JSON.stringify({ tutorialVersion: 99, autoShowEnabled: false, snoozedUntilDate: '' }))});
  localStorage.setItem('axmvp.v1.operations_clients', '[]');
  localStorage.setItem('axmvp.v1.ops_journal_entries', '[]');
  localStorage.setItem('axmvp.v1.customer_events', '[]');
  localStorage.setItem('axmvp.chatfirst.v1', JSON.stringify({ all: 'direct' }));
`
// 엑셀에서 복사한 모양(탭 · 제목 줄 · 칸 순서 뒤섞임) — 4곳 + 목록 안에서 겹치는 1줄 + 회사 이름 없는 1줄
const PASTE_1 = ['대표자\t상호\t사업자등록번호\t전화번호', '김한솔\t한솔정밀(주)\t123-45-67890\t010-1111-2222', '이다움\t다움에너지\t2208162517\t02-123-4567', '박셋\t셋째산업\t\t', '최넷\t넷째기업 주식회사\t333-22-11111\t010-3333-4444', '김한솔\t주식회사 한솔정밀\t123-45-67890\t010-1111-2222', '무명\t\t\t010-9999-9999'].join('\n')
const PASTE_2 = ['한솔정밀(주)\t김한솔\t123-45-67890', '다움에너지\t이다움\t', '다섯째상사\t오다섯\t555-55-55555'].join('\n')

// 시험 기계의 글자 설정이 비어 있으면 한글 파일 이름이 'download' 로 나온다 — 브라우저만 UTF-8 로(다른 내려받기 시험과 같게)
const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', acceptDownloads: true })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.evaluate(EMPTY_SEED)
const closeSheet = async (pg = page) => {
  await pg.locator('[role="dialog"]').getByRole('button', { name: '닫기', exact: true }).last().click()
  await pg.waitForTimeout(400)
}
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.operations_clients') || '[]'))

/* ---------------- B1 빈 화면 ---------------- */
await page.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
await page.waitForTimeout(700)
const emptyText = ((await page.getByTestId('clients-empty').innerText().catch(() => '')) ?? '').replace(/\n/g, ' ')
const mainText = ((await page.locator('main').innerText().catch(() => '')) ?? '').replace(/\n/g, ' ')
check('B1 업체 0 — 빈 화면에 [첫 업체 등록] 과 [엑셀 목록 붙여넣기] · "업무 조각을 누르면…" 줄은 없음', emptyText.includes('첫 업체 등록') && (await page.getByTestId('clients-empty-bulk').count()) === 1 && !mainText.includes('업무 조각을 누르면'), emptyText.slice(0, 160))
await shot(page, 'bulk-01-empty')

/* ---------------- B2 붙여넣기 → 이렇게 읽었어요 ---------------- */
await page.getByTestId('clients-empty-bulk').click()
await page.waitForTimeout(300)
const sheet = page.getByTestId('bulk-paste')
check('B2 창이 열림 — 처음에는 붙여넣는 칸 하나만(읽은 결과 · 고르기 칸 없음) · 등록 단추 꺼짐', (await sheet.count()) === 1 && (await page.getByTestId('bulk-paste-cols').count()) === 0 && (await page.getByTestId('bulk-paste-kind').count()) === 0 && (await page.getByTestId('bulk-paste-submit').isDisabled()))
await shot(page, 'bulk-02-open')
await page.getByTestId('bulk-paste-text').fill(PASTE_1)
await page.waitForTimeout(300)
const cols = await page.getByTestId('bulk-paste-col').evaluateAll((els) => els.map((e) => e.value))
const sum = page.getByTestId('bulk-paste-summary')
const sumText = (await sum.innerText().catch(() => '')) ?? ''
check(
  'B2 제목 줄을 알아봄 · 칸 4개를 맞게 찾음(대표 · 회사 · 사업자등록번호 · 전화) · 등록할 곳 4 · 같은 업체의 다른 줄 1 · 업체가 아닌 줄 1',
  (await page.getByTestId('bulk-paste-header').isChecked()) && cols.join() === 'representativeName,companyName,businessNumber,contactPhone' && (await sum.getAttribute('data-add')) === '4' && (await sum.getAttribute('data-repeats')) === '1' && sumText.includes('업체가 아닌 줄 1'),
  { cols, sumText },
)
const rows = await page.getByTestId('bulk-paste-row').evaluateAll((els) => els.map((e) => (e.textContent ?? '').replace(/\s+/g, ' ')))
check('B2 미리 보기 4줄 — 번호는 000-00-00000 모양으로(2208162517 → 220-81-62517)', rows.length === 4 && rows[1].includes('다움에너지') && rows[1].includes('220-81-62517') && rows[0].includes('010-1111-2222'), rows)
await shot(page, 'bulk-03-read')

/* ---------------- B3 회사 이름 칸이 없으면 막는다 ---------------- */
await page.locator('[data-testid="bulk-paste-col"][data-col="1"]').selectOption('skip')
await page.waitForTimeout(200)
check('B3 회사 이름 칸을 "쓰지 않음" 으로 → 알려 주고 등록 단추 꺼짐 · 고르기 칸도 숨음', (await page.getByTestId('bulk-paste-nocompany').count()) === 1 && (await page.getByTestId('bulk-paste-submit').isDisabled()) && (await page.getByTestId('bulk-paste-kind').count()) === 0)
await page.locator('[data-testid="bulk-paste-col"][data-col="1"]').selectOption('companyName')
await page.waitForTimeout(200)
check('B3 되돌리면 다시 등록할 곳 4', (await page.getByTestId('bulk-paste-summary').getAttribute('data-add')) === '4')

/* ---------------- B4 고르고 등록 ---------------- */
check('B4 어떤 업체인지 고르기 전 — 등록 단추 꺼짐', await page.getByTestId('bulk-paste-submit').isDisabled())
await page.locator('[data-testid="bulk-paste-kind"][data-value="contract"]').click()
const btnText = ((await page.getByTestId('bulk-paste-submit').innerText()) ?? '').trim()
check('B4 [계약 고객] 을 고르면 단추가 "4곳 등록"', btnText === '4곳 등록' && !(await page.getByTestId('bulk-paste-submit').isDisabled()), btnText)
await page.getByTestId('bulk-paste-submit').click()
await page.waitForTimeout(1200)
const doneLine4 = ((await page.getByTestId('bulk-done-line').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
await shot(page, 'bulk-04-result')
await closeSheet()
const after1 = await stored()
const hansol = after1.find((r) => r.companyName === '한솔정밀(주)')
const set3 = after1.find((r) => r.companyName === '셋째산업')
check(
  "B4 등록 뒤 — 결과 판 '새로 4곳을 등록했어요' · 닫으면 카드 4장 · 저장 4곳(대표 · 전화 · 번호 그대로 · 빈 칸은 빈 채) · 계약 고객",
  doneLine4.includes('새로 4곳을 등록했어요') && (await page.getByTestId('bulk-paste').count()) === 0 && (await page.getByTestId('bulk-done').count()) === 0 && (await page.getByTestId('client-card').count()) === 4 && after1.length === 4 && hansol?.contactName === '김한솔' && hansol?.contactPhone === '010-1111-2222' && hansol?.businessNumber === '123-45-67890' && hansol?.status === 'active' && !hansol?.sales && set3?.businessNumber === '',
  { n: after1.length, hansol: hansol && { c: hansol.contactName, p: hansol.contactPhone, b: hansol.businessNumber, s: hansol.status } },
)
await shot(page, 'bulk-04-done')

/* ---------------- B5 더보기 → 또 붙여넣기(이미 있는 곳은 건너뜀) → 잠재고객 ---------------- */
await page.locator('[data-guide="fn-clients-tools"]').first().click()
await page.waitForTimeout(300)
await page.getByTestId('clients-bulk').click()
await page.waitForTimeout(300)
await page.getByTestId('bulk-paste-text').fill(PASTE_2)
await page.waitForTimeout(300)
const sum2 = page.getByTestId('bulk-paste-summary')
const cols2 = await page.getByTestId('bulk-paste-col').evaluateAll((els) => els.map((e) => e.value))
check('B5 제목 줄 없는 목록 — 모양으로 칸을 찾음 · 이미 있는 2곳은 새로 만들지 않고 새 곳 1', !(await page.getByTestId('bulk-paste-header').isChecked()) && cols2.join() === 'companyName,contactName,businessNumber' && (await sum2.getAttribute('data-add')) === '1' && (await sum2.getAttribute('data-dupes')) === '2', { cols2, t: await sum2.innerText() })
await page.getByTestId('bulk-paste-skips').locator('summary').click()
const skipsText = ((await page.getByTestId('bulk-paste-skips').innerText()) ?? '').replace(/\n/g, ' ')
check('B5 [이미 있거나 겹치는 곳 보기] — 어느 업체가 왜 빠지는지', skipsText.includes('한솔정밀(주)') && skipsText.includes('다움에너지') && skipsText.includes('이미 있음'), skipsText.slice(0, 200))
await page.locator('[data-testid="bulk-paste-kind"][data-value="prospect"]').click()
await page.getByTestId('bulk-paste-submit').click()
await page.waitForTimeout(1200)
await closeSheet()
const after2 = await stored()
const five = after2.find((r) => r.companyName === '다섯째상사')
check('B5 [잠재고객] 으로 1곳 — 저장 5곳 · 계약 전(영업 칸 있음 · 잠재 단계)', after2.length === 5 && five?.status === 'waiting' && five?.sales?.stage === 'lead', five && { s: five.status, st: five.sales?.stage })
/* ---------------- B8 업체 목록 엑셀 파일로(D-584) ---------------- */
await page.locator('[data-guide="fn-clients-tools"]').first().click()
await page.waitForTimeout(300)
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.getByTestId('clients-csv').click()])
const csvBuf = readFileSync(await dl.path())
const csvText = csvBuf.toString('utf8')
const csvLines = csvText.replace(/^﻿/, '').trim().split('\r\n')
check(
  'B8 [업체 목록 엑셀 파일로] — 파일 이름 업체목록-날짜.csv · 맨 앞 BOM · 제목 줄 · 업체 5줄 · 잠재고객 구분',
  /^업체목록-\d{4}-\d{2}-\d{2}\.csv$/.test(dl.suggestedFilename()) && csvBuf[0] === 0xef && csvBuf[1] === 0xbb && csvBuf[2] === 0xbf && csvLines[0] === '회사명,대표자,전화,사업자등록번호,업종,구분,다음 할 일,기한,등록일,이메일,주소,담당자,회사 전화,직원 수,설립일,계약일,계약 종료일,계약금액(원)' && csvLines.length === 6 && csvText.includes('다섯째상사,,,555-55-55555,,잠재고객') && /다섯째상사,.*,오다섯,/.test(csvText) && csvText.includes('한솔정밀(주),김한솔,010-1111-2222,123-45-67890,,계약 고객'),
  { name: dl.suggestedFilename(), lines: csvLines.slice(0, 3) },
)

/* ---------------- B9 엑셀 파일 그대로 고르기(D-585) ---------------- */
await page.locator('[data-guide="fn-clients-tools"]').first().click()
await page.waitForTimeout(300)
await page.getByTestId('clients-bulk').click()
await page.waitForTimeout(300)
const fileBtn = page.getByTestId('bulk-paste-file')
const fileBtnText = ((await fileBtn.innerText().catch(() => '')) ?? '').trim()
// 못 읽는 파일 → 까닭 한 줄 · 붙여넣는 칸은 그대로
await page.getByTestId('bulk-paste-file-input').setInputFiles({ name: '명함사진.png', mimeType: 'image/png', buffer: Buffer.from([1, 2, 3]) })
await page.waitForTimeout(300)
const fileErr = ((await page.getByTestId('bulk-paste-file-error').innerText().catch(() => '')) ?? '').trim()
check('B9 [엑셀 파일 고르기] 단추 · 못 읽는 파일(.png)은 까닭 한 줄(파일 이름) · 붙여넣는 칸은 빈 채', fileBtnText.includes('엑셀 파일 고르기') && fileErr.includes('명함사진.png') && (await page.getByTestId('bulk-paste-text').inputValue()) === '', { fileBtnText, fileErr })
// 엑셀 파일 — 표 위 제목 줄 · 제목 줄 · 새 곳 1 + 이미 있는 곳 1
const XLSX_FILE = storedXlsx([
  ['거래처 목록', '', '', ''],
  ['상호', '대표자', '연락처', '사업자번호', '이메일', '주소'],
  ['여섯째기술(주)', '육기술', '010-6666-7777', '666-66-66666', 'six@example.com', '경기도 수원시 영통구 광교로 6'],
  ['한솔정밀(주)', '김한솔', '010-1111-2222', '123-45-67890', '', ''],
])
await page.getByTestId('bulk-paste-file-input').setInputFiles({ name: '거래처.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX_FILE })
await page.waitForFunction(() => document.querySelector('[data-testid="bulk-paste-file-note"]'), null, { timeout: 8000 }).catch(() => {})
const fileNote = ((await page.getByTestId('bulk-paste-file-note').innerText().catch(() => '')) ?? '').trim()
const sum9 = page.getByTestId('bulk-paste-summary')
const cols9 = await page.getByTestId('bulk-paste-col').evaluateAll((els) => els.map((e) => e.value))
check(
  'B9 엑셀 파일(.xlsx)을 고르면 — 한 줄 안내(파일 이름 · 3줄 · 제목 1줄 뺌) · 못 읽은 까닭 줄 사라짐 · 제목 줄 체크 · 칸 6개 알아서(이메일 · 주소 포함 — D-591) · 등록할 곳 1 · 이미 있는 곳 1',
  fileNote.includes('거래처.xlsx') && fileNote.includes('3줄') && fileNote.includes('1줄(제목)은 뺐어요') && (await page.getByTestId('bulk-paste-file-error').count()) === 0 && (await page.getByTestId('bulk-paste-header').isChecked()) && cols9.join() === 'companyName,representativeName,contactPhone,businessNumber,contactEmail,businessAddress' && ((await page.getByTestId('bulk-paste-extras').innerText().catch(() => '')) ?? '').includes('이메일 1곳 · 주소 1곳') && (await sum9.getAttribute('data-add')) === '1' && (await sum9.getAttribute('data-dupes')) === '1',
  { fileNote, cols9, add: await sum9.getAttribute('data-add'), dupes: await sum9.getAttribute('data-dupes') },
)
await shot(page, 'bulk-07-file')
await page.locator('[data-testid="bulk-paste-kind"][data-value="contract"]').click()
await page.getByTestId('bulk-paste-submit').click()
await page.waitForTimeout(1200)
await closeSheet()
const after9 = await stored()
const six = after9.find((r) => r.companyName === '여섯째기술(주)')
check('B9 [1곳 등록] → 저장 6곳 · 파일에서 읽은 대표 · 전화 · 번호 · 이메일 · 주소 그대로', after9.length === 6 && six?.contactName === '육기술' && six?.contactPhone === '010-6666-7777' && six?.businessNumber === '666-66-66666' && six?.contactEmail === 'six@example.com' && six?.businessAddress === '경기도 수원시 영통구 광교로 6', six && { c: six.contactName, p: six.contactPhone, b: six.businessNumber })

await page.goto(BASE + '/sales/board', { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
const leadCol = ((await page.locator('[data-testid="sales-board"] [data-sales-col="lead"]').innerText().catch(() => '')) ?? '').replace(/\n/g, ' ')
check('B5 영업 보드 잠재 고객 칸에 방금 등록한 곳', leadCol.includes('다섯째상사'), leadCol.slice(0, 160))

/* ---------------- N1 영업 보드 칸 이름이 잘리지 않음 ---------------- */
const heads = await page.locator('[data-testid="sales-board"] [data-stage-head] h2').evaluateAll((els) => els.map((e) => ({ t: (e.textContent ?? '').trim(), cut: e.scrollWidth > e.clientWidth + 1, ellipsis: getComputedStyle(e).textOverflow === 'ellipsis' })))
check('N1 영업 보드(1440) 칸 이름 6개 — "1차 미팅 예정" · "1차 미팅 완료" 가 끝까지 보임(잘림 0)', heads.length === 6 && heads.some((h) => h.t === '1차 미팅 예정') && heads.some((h) => h.t === '1차 미팅 완료') && heads.every((h) => !h.cut && !h.ellipsis), heads)
await shot(page, 'bulk-05-board')

/* ---------------- B10 ~ B13 쓰던 고객 엑셀 그대로(D-1017) ---------------- */
{
  const base = new Date()
  const iso = (n) => {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const dot = (d) => `${+d.slice(0, 4)}.${+d.slice(5, 7)}.${+d.slice(8, 10)}`
  const short = (d) => `${d.slice(2, 4)}/${+d.slice(5, 7)}/${+d.slice(8, 10)}`
  const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`
  const renewEnd = iso(15)
  const late = iso(-6)
  const soon = iso(3)
  const LIST = [
    ['번호', '업체명', '대표자', '담당자', '연락처', '계약일', '계약종료일', '계약금액', '잔금', '잔금예정일', '진행업무', '다음일정', '다음할일', '비고', '홈택스비번'],
    ['1', '일곱정공(주)', '정일곱', '박지은 과장', '010-7777-0001', dot(iso(-350)), dot(renewEnd), '300', '100', dot(late), '정책자금', '', '', '격주 화요일 방문', 'secret77!'],
    ['2', '여덟푸드', '윤여덟', '', '010-8888-0002', dot(iso(-100)), '', '500', '', '', '벤처인증, 정책자금', dot(soon), '중간 점검 미팅', '', 'pw8888'],
    ['3', '아홉건설', '구아홉', '', '', '작년 가을', '', '200', '', '', '', '', '', '서류 원본은 사무실 캐비닛', ''],
    ['4', '한솔정밀(주)', '김한솔', '', '02-555-1234', dot(iso(-40)), '', '', '', '', '', '', '', '소개: 다움에너지', ''],
  ].map((r) => r.join('\t')).join('\n')
  const before = await stored()
  const hansolBefore = before.find((r) => r.companyName === '한솔정밀(주)')
  await page.goto(BASE + '/ops/clients?bulk=1', { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  await page.getByTestId('bulk-paste-text').fill(LIST)
  await page.waitForTimeout(400)
  const sheetText = async (pg = page) => ((await pg.getByTestId('bulk-paste').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
  const t10 = await sheetText()
  const cols10 = await page.getByTestId('bulk-paste-col').evaluateAll((els) => els.map((e) => e.value))
  const units10 = await page.getByTestId('bulk-paste-unit').count()
  check(
    'B10 쓰던 고객 엑셀(칸 15개) — 칸을 알아서 찾음(계약일 · 끝나는 날 · 잔금 · 예정일 · 업무 · 다음 일정 · 비고) · 칸 목록은 접힌 채 · 단위를 모르는 금액 칸은 묻는다 · 비밀번호 칸은 읽지 않는다고 말함',
    cols10.join() === 'skip,companyName,representativeName,contactName,contactPhone,signedAt,endsAt,amount,unpaid,dueDate,work,nextActionDueDate,nextAction,memo,skip' && units10 === 2 && t10.includes('홈택스비번(비밀 칸이라 읽지 않아요)') && !(await page.getByTestId('bulk-paste-cols').isVisible()) && t10.includes('또렷하게 못 읽은 값'),
    { cols10, units10, t: t10.slice(0, 700) },
  )
  for (const c of await page.getByTestId('bulk-paste-unit').all()) await c.getByRole('button', { name: '만원', exact: true }).click()
  await page.waitForTimeout(200)
  await page.locator('[data-testid="bulk-paste-kind"][data-value="contract"]').click()
  await page.waitForTimeout(200)
  const works10 = await page.getByTestId('bulk-paste-work').evaluateAll((els) => els.map((e) => `${e.dataset.name}:${e.getAttribute('aria-pressed')}`))
  await shot(page, 'bulk-10-list')
  check('B10 단위를 고르면 미리 보기에 금액(잔금 1,000,000원) · 시작할 업무는 이름과 곳 수로 켜져 있음', (await sheetText()).includes('잔금 1,000,000원') && works10.includes('정책자금:true') && works10.includes('벤처인증:true'), works10)
  await page.getByTestId('bulk-paste-submit').click()
  await page.getByTestId('bulk-done').waitFor({ timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(300)
  const done = ((await page.getByTestId('bulk-done').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
  const all = await stored()
  const by = (n) => all.find((r) => r.companyName === n)
  const seven = by('일곱정공(주)')
  const eight = by('여덟푸드')
  const nine = by('아홉건설')
  const hansol2 = by('한솔정밀(주)')
  const raw = JSON.stringify(all)
  check(
    'B11 저장 — 계약일 · 끝나는 날 · 잔금 100만 원(예정일) · 업무 시작 · 메모 · 다음 약속 · 담당자 직함까지 제자리 · 못 읽은 계약일은 메모에 · 비밀번호는 어디에도 없음',
    all.length === before.length + 3 && seven?.contract.signedAt === iso(-350) && seven?.contract.endsAt === renewEnd && seven?.fees.length === 1 && seven?.fees[0].amount === 1000000 && seven?.fees[0].dueDate === late && !seven?.fees[0].receivedAt && seven?.contactName === '박지은' && seven?.contactTitle === '과장' && seven?.factValues?.representativeName === '정일곱' | seven?.representativeName === '정일곱' && Object.values(seven.services).some((x) => x.status === 'in_progress') && seven?.notes_list.some((n) => n.text.includes('격주 화요일 방문')) && eight?.nextAction === '중간 점검 미팅' && eight?.nextActionDueDate === soon && nine?.contract.signedAt === '' && nine?.notes_list.some((n) => n.text.includes('계약일: 작년 가을')) && !raw.includes('secret77') && !raw.includes('pw8888'),
    { seven: seven && { c: seven.contract, f: seven.fees, n: seven.contactName, t: seven.contactTitle, memo: seven.notes_list.map((n) => n.text) }, eight: eight && [eight.nextAction, eight.nextActionDueDate], nine: nine && [nine.contract.signedAt, nine.notes_list.map((n) => n.text)] },
  )
  check(
    'B11 이미 있던 한솔정밀은 새로 생기지 않고 빈 칸(계약일 · 메모)만 — 적혀 있던 대표 · 전화는 그대로',
    all.filter((r) => r.companyName === '한솔정밀(주)').length === 1 && hansol2?.contractName === hansolBefore?.contractName && hansol2?.contactName === '김한솔' && hansol2?.contactPhone === '010-1111-2222' && hansol2?.contract.signedAt === iso(-40) && hansol2?.notes_list.some((n) => n.text.includes('소개: 다움에너지')),
    hansol2 && { c: hansol2.contactName, p: hansol2.contactPhone, s: hansol2.contract.signedAt, m: hansol2.notes_list.map((n) => n.text) },
  )
  check(
    "B12 결과 판 '지금 챙길 것' — 새로 3곳 · 빈 칸 1곳 · 곧 끝나는 계약 · 받을 날이 지난 돈 · 일주일 안의 약속(이름 · 날짜)",
    done.includes('새로 3곳을 등록했어요') && done.includes('이미 있던 1곳의 빈 칸을 채웠어요') && done.includes(`일곱정공(주) ${md(renewEnd)}`) && done.includes(`일곱정공(주) ${md(late)}`) && done.includes(`여덟푸드 ${md(soon)}`),
    done.slice(0, 500),
  )
  await shot(page, 'bulk-11-result')
  // 되돌리기 — 방금 넣은 3곳 · 채운 칸만
  await page.getByTestId('bulk-undo').click()
  const askTxt = ((await page.getByTestId('bulk-undo-ask').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
  await page.getByTestId('bulk-undo-yes').click()
  await page.waitForTimeout(900)
  const back = await stored()
  const hansol3 = back.find((r) => r.companyName === '한솔정밀(주)')
  check(
    'B13 [되돌리기] — 한 번 더 묻고 · 방금 등록한 3곳은 빠지고 · 한솔정밀은 넣기 전으로 · 다른 업체는 그대로',
    askTxt.includes('되돌리기') && back.length === before.length && !back.some((r) => ['일곱정공(주)', '여덟푸드', '아홉건설'].includes(r.companyName)) && hansol3?.contract.signedAt === '' && hansol3?.notes_list.length === hansolBefore.notes_list.length && hansol3?.contactPhone === '010-1111-2222',
    { n: back.length, was: before.length, askTxt, h: hansol3 && [hansol3.contract.signedAt, hansol3.notes_list.length] },
  )
  // 다시 넣고 → 오늘 화면에 그대로
  await page.goto(BASE + '/ops/clients?bulk=1', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  await page.getByTestId('bulk-paste-text').fill(LIST)
  await page.waitForTimeout(300)
  for (const c of await page.getByTestId('bulk-paste-unit').all()) await c.getByRole('button', { name: '만원', exact: true }).click()
  await page.locator('[data-testid="bulk-paste-kind"][data-value="contract"]').click()
  await page.getByTestId('bulk-paste-submit').click()
  await page.getByTestId('bulk-done-today').waitFor({ timeout: 8000 }).catch(() => {})
  await page.getByTestId('bulk-done-today').click()
  await page.waitForTimeout(1500)
  for (const h of ['다가오는 마감 · 약속', '안부 챙길 계약 고객']) await page.locator('main summary, main button').filter({ hasText: h }).first().click().catch(() => {})
  await page.waitForTimeout(500)
  const today = ((await page.locator('main').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
  check('B14 [오늘 화면에서 보기] → 오늘 화면에 방금 옮긴 업체의 재계약 · 약속 · 받을 날 지난 돈(보낼 안내)이 뜬다', new URL(page.url()).pathname === '/' && today.includes('일곱정공') && today.includes('여덟푸드') && today.includes('보낼 안내 1건') && today.includes('못 받은 내 돈 100만원'), today.slice(0, 900))
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/bulk-12-today.png`, fullPage: true })
  const dup = (await stored()).find((r) => r.companyName === '일곱정공(주)')
  const customs = await page.evaluate(() => JSON.parse(localStorage.getItem('axmvp.v1.custom_services') || '[]').map((x) => x.label))
  check("B14 업무 '정책자금 · 벤처인증' 은 화면에 있던 업무로 시작 — 같은 뜻의 항목을 하나 더 만들지 않음", dup?.services?.policyFund?.status === 'in_progress' && !customs.includes('정책자금') && !customs.includes('벤처인증'), { customs, s: dup?.services })
  // 두 번 넣어도 두 벌이 되지 않는다
  await page.goto(BASE + '/ops/clients?bulk=1', { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  await page.getByTestId('bulk-paste-text').fill(LIST)
  await page.waitForTimeout(400)
  for (const c of await page.getByTestId('bulk-paste-unit').all()) await c.getByRole('button', { name: '만원', exact: true }).click()
  await page.waitForTimeout(300)
  check('B14 같은 목록을 한 번 더 넣으면 새로 등록할 곳 0 · 채울 빈 칸도 0(두 벌이 되지 않는다) · 단추 꺼짐', (await page.getByTestId('bulk-paste-summary').getAttribute('data-add')) === '0' && (await page.getByTestId('bulk-paste-fill').count()) === 0 && (await page.getByTestId('bulk-paste-submit').isDisabled()), await sheetText().then((t) => t.slice(0, 700)))
  void short
}

/* ---------------- B15 ~ B17 목록이 바뀌면 고른 것을 잊는다 · 표 위 단위 · 한 회사 두 줄 · 같은 이름의 다른 회사 · 받은 돈 ---------------- */
{
  const text = page.getByTestId('bulk-paste-text')
  const open = async () => {
    await page.goto(BASE + '/ops/clients?bulk=1', { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
  }
  const sheetText = async () => ((await page.getByTestId('bulk-paste').innerText()) ?? '').replace(/\s+/g, ' ')
  const put = async (t) => {
    await text.fill(t)
    await page.waitForTimeout(400)
  }
  await open()
  await put('회사명\t잔금\n가격상사\t330\n나격상사\t220')
  await page.getByTestId('bulk-paste-unit').getByRole('button', { name: '만원', exact: true }).click()
  const sample = ((await page.getByTestId('bulk-paste-unit-sample').innerText()) ?? '').replace(/\s+/g, ' ')
  const one = await sheetText()
  await put('')
  await put('회사명\t잔금\n가격상사\t3,300,000\n나격상사\t2,200,000')
  const two = await sheetText()
  check("B15 고른 단위는 그 목록에만 — '330 → 3,300,000원' 을 보여 주고 · 다른 목록(3,300,000)으로 바꾸면 만원이 붙지 않는다(330억 0)", sample.includes('330 → 3,300,000원') && one.includes('잔금 3,300,000원') && two.includes('잔금 3,300,000원') && !two.includes('33,000,000,000') && (await page.getByTestId('bulk-paste-unit').count()) === 0, { sample, two: two.slice(-300) })
  // 칸을 고친 뒤 다른 목록 — 앞 목록의 칸 배치로 읽지 않는다
  await page.getByTestId('bulk-paste-col').first().selectOption('skip')
  await put('사업자번호\t상호\n321-81-22222\t다격상사\n222-81-11111\t라격상사')
  check('B15 고친 칸 배치도 그 목록에만 — 새 목록은 다시 알아서 읽는다', (await sheetText()).includes('등록할 곳 2') && (await page.getByTestId('bulk-paste-row').first().innerText()).includes('다격상사'), (await sheetText()).slice(300, 800))
  // 표 위 제목 · 단위 · 받은 돈 · 두 줄 · 합계
  await put('2026년 거래처 현황\t\t\t\t\n(단위: 천원)\t\t\t\t\n회사명\t대표\t잔금\t입금여부\t매출액\n마격상사\t마대표\t1,650\tX\t1,250,000\n바격상사\t바대표\t900\tO\t\n마격상사\t마대표\t2,000\tX\t\n합 계\t\t4,550\t\t')
  const three = await sheetText()
  check('B16 표 위의 제목 2줄은 빼고 · (단위: 천원)으로 · 입금여부 O 는 받을 돈이 아님 · 합계 줄은 업체가 아님 · 같은 회사의 둘째 줄은 합침', three.includes('표 위의 2줄(제목)은 빼고 읽었어요') && three.includes('등록할 곳 2') && three.includes('같은 업체의 다른 줄 1(합쳐 넣어요)') && three.includes('잔금 1,650,000원') && three.includes('매출 1,250,000,000원') && !three.includes('잔금 900,000원') && three.includes('업체가 아닌 줄 1'), three.slice(0, 900))
  await shot(page, 'bulk-15-unit')
  await page.locator('[data-testid="bulk-paste-kind"][data-value="contract"]').click()
  await page.getByTestId('bulk-paste-submit').click()
  await page.getByTestId('bulk-done').waitFor()
  const ma = (await stored()).filter((r) => r.companyName === '마격상사')
  check('B16 저장 — 마격상사 한 곳에 잔금 둘(165만 · 200만) · 매출 12억 5천', ma.length === 1 && ma[0].fees.map((f) => f.amount).sort().join() === '1650000,2000000' && String(ma[0].revenue ?? ma[0].factValues?.revenue ?? '').includes('1250000000'), ma.map((r) => [r.fees, r.revenue, r.factValues]))
  await closeSheet()
  // 같은 이름의 다른 회사
  await open()
  await put('회사명\t대표\t주소\t사업자번호\n마격상사\t박다른\t부산 해운대구\t777-81-77777')
  const ask = ((await page.getByTestId('bulk-paste-unsure').innerText()) ?? '').replace(/\s+/g, ' ')
  const off = await page.getByTestId('bulk-paste-submit').isDisabled()
  await shot(page, 'bulk-16-unsure')
  await page.getByTestId('bulk-paste-asnew').check()
  await page.waitForTimeout(200)
  await page.locator('[data-testid="bulk-paste-kind"][data-value="contract"]').click()
  await page.getByTestId('bulk-paste-submit').click()
  await page.getByTestId('bulk-done').waitFor()
  const both = (await stored()).filter((r) => r.companyName === '마격상사')
  check('B17 이름만 같고 대표가 다른 회사 — 먼저 묻고(켜기 전에는 단추 꺼짐) · 켜면 새 업체로 · 있던 마격상사에는 아무것도 섞이지 않음', ask.includes('마격상사(박다른)') && off && both.length === 2 && both.some((r) => r.representativeName === '박다른' && r.businessNumber === '777-81-77777') && both.some((r) => r.representativeName !== '박다른' && !r.businessNumber && !r.businessAddress), { ask, off, both: both.map((r) => [r.representativeName, r.businessNumber]) })
  await closeSheet()
}

/* ---------------- B18 · B19 실제 엑셀 꼴(결재 칸 · 구역 줄 · 병합 칸 · 아래 다른 표 · 비밀 글) · 200곳 넘는 목록 ---------------- */
{
  const text = page.getByTestId('bulk-paste-text')
  const open = async () => {
    await page.goto(BASE + '/ops/clients?bulk=1', { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
  }
  const flat = async (id) => ((await page.getByTestId(id).innerText()) ?? '').replace(/\s+/g, ' ')
  await open()
  await text.fill(
    [
      '담당\t팀장\t대표\t\t\t', '총 업체\t3곳\t미수금\t3,000,000\t\t', '번호\t업체명\t대표자\t연락처\t미수금\t비고', '< 계약 고객 >\t\t\t\t\t',
      '1\t실격상사\t실대표\t010-7777-0001\t3,000,000\t홈택스 sil01/sil!2345', '\t\t\t\t1,000,000\t둘째 계약', '< 잠재 고객 >\t\t\t\t\t',
      '2\t전격상사\t전대표\t010-7777-0002\t\t2026-11-30 3300000 견적', '합계\t\t\t\t4,000,000\t', '연락처\t담당자\t업체명\t주소\t\t', '010-7777-0003\t다른이\t다른표상사\t서울 강남구\t\t',
    ].join('\n'),
  )
  await page.waitForTimeout(500)
  const all = await flat('bulk-paste')
  const left = page.getByTestId('bulk-paste-left')
  await left.locator('summary').click()
  const leftText = await flat('bulk-paste-left')
  check(
    "B18 표 위 결재 칸 · 요약 줄을 빼고 · 구역 이름대로 계약 1 · 잠재 1 · 병합한 둘째 줄은 그 업체에 · 뺀 줄은 펼쳐 보기 · 아래 다른 표는 알림 · 비밀번호로 보이는 글 1칸 · 날짜 옆 금액은 그대로",
    (await page.getByTestId('bulk-paste-summary').getAttribute('data-add')) === '2' && all.includes('계약 고객 1곳 · 잠재고객 1곳') && leftText.includes('합계') && leftText.includes('잠재 고객') && all.includes('같은 업체의 다른 줄 1') &&
      all.includes('받을 돈 1곳(4,000,000원)') && (await flat('bulk-paste-other')).includes('1줄') && (await flat('bulk-paste-secrets')).includes('1칸'),
    { all: all.slice(400, 1500), leftText },
  )
  await shot(page, 'bulk-17-real')
  await page.getByTestId('bulk-paste-submit').click()
  await page.getByTestId('bulk-done').waitFor()
  const sil = (await stored()).filter((r) => r.companyName === '실격상사')
  const jeon = (await stored()).filter((r) => r.companyName === '전격상사')
  const memo = (r) => (r?.notes_list ?? []).map((n) => n.text).join('|')
  check('B18 저장 — 실격상사 받을 돈 둘 · 메모에 비밀번호 0 · 전격상사는 잠재고객 · 메모에 적힌 견적 그대로', sil.length === 1 && sil[0].fees.length === 2 && !memo(sil[0]).includes('sil!') && jeon.length === 1 && jeon[0].status === 'waiting' && memo(jeon[0]).includes('2026-11-30 3300000 견적'), { sil: memo(sil[0]), jeon: memo(jeon[0]) })
  await closeSheet()
  // 첫 줄은 제목 줄 — 끄고 켜면 칸도 다시 찾는다
  await open()
  await text.fill('업체명\t연락처\n회격상사\t010-7777-0004')
  await page.waitForTimeout(300)
  await page.getByTestId('bulk-paste-header').uncheck()
  await page.waitForTimeout(200)
  const offCount = await page.getByTestId('bulk-paste-summary').getAttribute('data-add')
  await page.getByTestId('bulk-paste-header').check()
  await page.waitForTimeout(200)
  check("B18 [첫 줄은 제목 줄이에요] 를 끄면 두 곳 · 다시 켜면 한 곳(칸 배치도 처음대로)", offCount === '2' && (await page.getByTestId('bulk-paste-summary').getAttribute('data-add')) === '1' && (await page.getByTestId('bulk-paste-row').first().innerText()).includes('010-7777-0004'), offCount)
  // 200곳 넘는 목록
  const before = (await stored()).length
  await text.fill(['업체명\t대표', ...Array.from({ length: 212 }, (_, i) => `많은${String(i + 1).padStart(3, '0')}상사\t`)].join('\n'))
  await page.waitForTimeout(700)
  const sum = await flat('bulk-paste-summary')
  await page.locator('[data-testid="bulk-paste-kind"][data-value="prospect"]').click()
  await page.getByTestId('bulk-paste-submit').click()
  await page.getByTestId('bulk-done-more').waitFor({ timeout: 60_000 })
  const more = await flat('bulk-done-more')
  await shot(page, 'bulk-18-more')
  await page.getByTestId('bulk-done-more').click()
  await page.waitForTimeout(700)
  const second = await flat('bulk-paste-summary')
  await page.getByTestId('bulk-paste-submit').click()
  await page.getByTestId('bulk-done-today').waitFor({ timeout: 60_000 })
  const after = (await stored()).length
  check('B19 212곳 — 200곳까지 넣고 [남은 12곳 이어서 넣기] → 고른 것 그대로 12곳 더 · 모두 212곳', sum.includes('등록할 곳 200') && sum.includes('남은 12곳은 이어서') && more === '남은 12곳 이어서 넣기' && second.includes('등록할 곳 12') && after === before + 212, { sum, more, second, before, after })
  await page.getByTestId('bulk-undo').click()
  await page.getByTestId('bulk-undo-yes').click()
  await page.getByTestId('bulk-done').waitFor({ state: 'detached', timeout: 60_000 })
  check('B19 되돌리면 두 번에 나눠 넣은 212곳 모두 빠진다', (await stored()).length === before, (await stored()).length)
}

/* ---------------- B6 휴대폰 390 ---------------- */
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
const mp = await m.newPage()
mp.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
await mp.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await mp.evaluate(EMPTY_SEED)
await mp.goto(BASE + '/ops/clients', { waitUntil: 'networkidle' })
await mp.waitForTimeout(700)
await mp.getByTestId('clients-empty-bulk').click()
await mp.waitForTimeout(300)
await mp.getByTestId('bulk-paste-text').fill(PASTE_1)
await mp.waitForTimeout(300)
const over = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const small = await mp.locator('[role="dialog"] button, [role="dialog"] select, [role="dialog"] summary').evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 40 }).map((e) => (e.textContent ?? '').trim().slice(0, 14)))
check('B6 휴대폰 390 — 붙여넣은 뒤 옆 넘침 0 · 40px 보다 작은 단추 · 고르개 0 · 등록할 곳 4', over <= 0 && small.length === 0 && (await mp.getByTestId('bulk-paste-summary').getAttribute('data-add')) === '4', { over, small })
if (SHOTS) await mp.screenshot({ path: `${SHOTS}/bulk-06-390.png` })

/* ---------------- B7 주소로 바로 열기(첫 화면 '엑셀 목록 붙여넣기' 가 이 주소로 온다) ---------------- */
await mp.goto(BASE + '/ops/clients?bulk=1', { waitUntil: 'networkidle' })
await mp.waitForTimeout(700)
check('B7 /ops/clients?bulk=1 → 붙여넣는 창이 바로 열림', (await mp.getByTestId('bulk-paste').count()) === 1 && (await mp.getByTestId('bulk-paste-text').count()) === 1)

check('JS 오류 없음', errors.length === 0, errors.slice(0, 3))
console.log(`\nqa:bulkpaste: ${pass} passed, ${fail} failed`)
await browser.close()
process.exit(fail > 0 ? 1 : 0)
