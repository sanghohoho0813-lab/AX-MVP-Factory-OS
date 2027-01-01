/**
 * 명부 → 직원 → 참여신청 기한 → 오늘 (D-138).
 *
 *  1440 · 360(아주 큰 글자) 두 폭에서
 *   명부(CSV) 올리기 → '청년도약 참여신청 기한' 칸(기한 안 2명 · 오래된 사람 없음) → 직원으로 등록 → 다시 눌러도 겹치지 않음
 *   → 업체 기록에 붙이기(기한 2건) → 오늘 '놓치면 끝나는 기한'(7일 안 1건) → 고용지원금 직원 카드 '참여신청 D-N'
 *   → 고용지원금 대시보드 '오늘 바로 해야 할 일' 이 아직 안 지난 기한을 '기한 초과' 로 세지 않음. 가로 넘침 0 · 오류 0.
 *
 *  날짜는 오늘 기준으로 만든다(입사 1개월 전 · 3개월 − 2일 전 · 3년 전) — 언제 돌려도 같은 결과.
 *
 *   node e2e/enroll.mjs http://localhost:4390
 */
import { chromium } from 'playwright'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { seedScript } from './seed.mjs'

const BASE = process.argv[2] ?? 'http://localhost:4390'
let pass = 0
let fail = 0
function check(name, ok, detail) {
  if (ok) pass += 1
  else fail += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' ' + detail}`)
}

const pad = (n) => String(n).padStart(2, '0')
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const now = new Date()
const monthsAgo = (m, plusDays = 0) => {
  const d = new Date(now.getFullYear(), now.getMonth() - m, now.getDate() + plusDays)
  return ymd(d)
}
const HIRE_RECENT = monthsAgo(1) // 기한까지 약 2개월
const HIRE_URGENT = monthsAgo(3, 2) // 3개월 − 2일 → 기한 D-2 안팎(7일 안)
const HIRE_OLD = monthsAgo(36)
// D-979 곧 정년에 이르는 직원 — 6개월 뒤 만 60세 · 10년 전 입사(청년 · 고령 수는 그대로)
const soonBirth = new Date(now.getFullYear() - 60, now.getMonth() + 6, now.getDate())
const SOON_RRN = `${String(soonBirth.getFullYear()).slice(2)}${pad(soonBirth.getMonth() + 1)}${pad(soonBirth.getDate())}-1******`
const HIRE_TEN = monthsAgo(120)
const dir = mkdtempSync(join(tmpdir(), 'enroll-'))
const CSV = join(dir, 'roster.csv')
writeFileSync(
  CSV,
  ['성명,주민등록번호,자격취득일,고용보험', `최근청년,980310-1******,${HIRE_RECENT},가입`, `급한청년,010203-3******,${HIRE_URGENT},가입`, `오래된청년,000510-4******,${HIRE_OLD},가입`, '박노인,650501-1******,2015-01-01,가입', `곧정년,${SOON_RRN},${HIRE_TEN},가입`].join('\n'),
)

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
for (const vp of [
  { tag: '1440', w: 1440, h: 900, s: 'default' },
  { tag: '360 아주 큰 글자', w: 360, h: 780, s: 'extra_large' },
]) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.evaluate(seedScript())
  await page.evaluate((s) => { const k = 'axmvp.ui.preferences'; const p = JSON.parse(localStorage.getItem(k) || '{}'); if (s) p.textScale = s; else delete p.textScale; localStorage.setItem(k, JSON.stringify(p)) }, vp.s)
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

  await page.goto(BASE + '/tools/employment/roster?client=cli_hansol', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await page.getByLabel('명부 파일').setInputFiles(CSV)
  await page.waitForTimeout(1500)
  const panel = await page.getByTestId('youth-enroll').innerText().catch(() => '')
  check(`${vp.tag} 명부: 참여신청 기한 칸에 기한 안 2명`, panel.includes('참여신청 기한 2명') && panel.includes('최근청년') && panel.includes('급한청년'), panel.slice(0, 200))
  check(`${vp.tag} 명부: 3년 전 입사자는 기한 칸에 없음`, !panel.includes('오래된청년'))
  // D-979 정년 도래 예정 — 업체 기록에 정년 규정이 없으면 '참고' 라고 밝힌다(정년을 지어내지 않는다)
  const rp0 = page.getByTestId('retire-panel')
  const rp0Txt = await rp0.innerText().catch(() => '')
  check(`${vp.tag} D-979 정년 규정을 모르는 업체 → '★ 회사 정년 규정 확인 전 — 법정 하한 만 60세로 본 참고' · 곧정년 1년 안 · 상담 권장일`, (await rp0.getAttribute('data-basis').catch(() => '')) === 'legalMin' && rp0Txt.includes('★ 회사 정년 규정 확인 전') && rp0Txt.includes('곧정년') && rp0Txt.includes('1년 안 1') && rp0Txt.includes('다음 상담 권장') && rp0Txt.includes('취업규칙으로 회사 정년'), rp0Txt.slice(0, 220))
  // D-343 고령자 계속고용 카드 — 업체 취업규칙(정년 · 재고용 조항) 한 줄. 없으면 올리라고 · 있으면 그 줄(조항 없음은 주황)
  const rule0 = page.getByTestId('senior-rule')
  check(`${vp.tag} D-343 고령자 계속고용 카드: 취업규칙 없음 → '업체 서류함에 올리면 요건을 바로 봐요'`, (await rule0.getAttribute('data-state').catch(() => '')) === 'none' && ((await rule0.innerText().catch(() => '')) ?? '').includes('취업규칙(정년 · 재고용 조항)을 업체 서류함에 올리면'), await rule0.innerText().catch(() => ''))
  await page.evaluate(() => {
    const k = 'axmvp.v1.operations_clients'
    const all = JSON.parse(localStorage.getItem(k) ?? '[]')
    const r = all.find((x) => x.id === 'cli_hansol')
    r.customFields = [...(r.customFields ?? []), { id: 'wr1', group: 'people', label: '정년 · 계속고용', value: '정년 60세 · 정년 뒤 재고용 · 연장 조항 없음(취업규칙)' }]
    localStorage.setItem(k, JSON.stringify(all))
  })
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await page.getByLabel('명부 파일').setInputFiles(CSV)
  await page.waitForTimeout(1500)
  const rule1 = page.getByTestId('senior-rule')
  // D-979 요건 글을 공식 기준으로 — '제도를 넣고 1년 운영' 이 아니라 '정년을 1년 넘게 운영한 회사가 제도를 넣어 시행'
  check(`${vp.tag} D-343 취업규칙 '재고용 · 연장 조항 없음' → 카드에 그 줄 + '정년을 1년 넘게 운영한 회사가 … 넣어 시행하면 대상이 될 수 있어요' · 넘침 0`, (await rule1.getAttribute('data-state').catch(() => '')) === 'no' && ((await rule1.innerText().catch(() => '')) ?? '').includes('정년을 1년 넘게 운영한 회사가') && !((await rule1.innerText().catch(() => '')) ?? '').includes('받아요') && (await overflow()) <= 0, await rule1.innerText().catch(() => ''))
  if (vp.tag === '1440') await rule1.locator('xpath=..').screenshot({ path: '/tmp/claude-0/shot343-senior.png' }).catch(() => {})
  else await rule1.locator('xpath=..').screenshot({ path: '/tmp/claude-0/shot343-senior-360.png' }).catch(() => {})
  // D-334 지원금 합계가 사업장 소재지 금액으로(고령자 계속고용 수도권 1,080만 → 비수도권 1,440만) · 지원금 기준표 바로 가기
  const subsidyMan = async () => Number((/최대 ([\d,]+)만원/.exec(await page.getByTestId('roster-subsidy-line').innerText().catch(() => '')) ?? [])[1]?.replace(/,/g, '') ?? NaN)
  const before = await subsidyMan()
  const noteBefore = await page.getByTestId('subsidy-basis').locator('xpath=..').innerText().catch(() => '')
  await page.getByRole('button', { name: '그 외(비수도권)' }).click()
  await page.waitForTimeout(400)
  const after = await subsidyMan()
  const noteAfter = await page.getByTestId('subsidy-basis').locator('xpath=..').innerText().catch(() => '')
  check(`${vp.tag} D-334 소재지 모름 → 수도권 금액 · '그 외(비수도권)' 고르면 고령 1명 +360만(1,080 → 1,440)`, before > 0 && after - before === 360 && noteBefore.includes('소재지를 고르면 지역 금액') && noteAfter.includes('비수도권 금액'), `${before} → ${after} · ${noteAfter.slice(0, 80)}`)
  await page.getByTestId('subsidy-basis').click()
  await page.waitForURL(/m=basis&s=subsidy/, { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(500)
  const focused = await page.locator('[data-testid="tax-basis-section"][data-focus="1"]').getAttribute('data-id').catch(() => '')
  const subTxt = await page.locator('[data-testid="tax-basis-section"][data-id="subsidy"]').innerText().catch(() => '')
  check(`${vp.tag} D-334 [지원금 기준표] → 계산 기준표 고용지원금 칸(수도권 월 30만 · 비수도권 월 40만 · 최대 3년)`, focused === 'subsidy' && subTxt.includes('비수도권 월 40만') && subTxt.includes('최대 3년'), `${focused} ${subTxt.slice(0, 120)}`)
  check(`${vp.tag} D-334 기준표 가로 넘침 없음`, (await overflow()) <= 0)
  if (vp.tag === '1440') await page.locator('[data-testid="tax-basis-section"][data-id="subsidy"]').screenshot({ path: '/tmp/claude-0/shot334-basis.png' }).catch(() => {})
  else await page.screenshot({ path: '/tmp/claude-0/shot334-basis-360.png' }).catch(() => {})
  await page.goBack({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  if (!(await page.getByTestId('youth-enroll').count())) {
    await page.getByLabel('명부 파일').setInputFiles(CSV)
    await page.waitForTimeout(1500)
  }
  check(`${vp.tag} 명부: 가로 넘침 없음`, (await overflow()) <= 0)

  // D-978 미청구 지원금 발굴 — 명부 결과 아래 한 판: 상태 알약 · 기한 · 확인할 것 · 고객 확인 질문 복사(금액 · 확정 표현 0)
  const up = page.getByTestId('unclaimed-panel')
  const upTxt = await up.innerText().catch(() => '')
  const rowsOf = (st) => up.locator(`[data-testid="unclaimed-row"][data-status="${st}"]`)
  check(`${vp.tag} D-978 미청구 지원금 발굴 판 — '가능성 검토 · 지급 확정이 아니에요' · 기준 확인한 날`, upTxt.includes('미청구 지원금 발굴') && upTxt.includes('지급 확정이 아니에요') && upTxt.includes('2027-01-01') && upTxt.includes('견줬어요') && (await up.getByTestId('unclaimed-reg').getAttribute('data-state')) === 'ready', upTxt.slice(0, 160))
  const urgentTxt = (await rowsOf('urgent').allInnerTexts()).join(' | ')
  check(`${vp.tag} D-978 기한 3개월 − 2일 청년 → '신청기한 임박' · 참여신청 D-n`, urgentTxt.includes('급한청년') && urgentTxt.includes('청년일자리도약장려금') && /참여신청 [\d.\/ ]+까지 · D-\d/.test(urgentTxt), urgentTxt.slice(0, 200))
  check(`${vp.tag} D-978 지금 챙길 줄은 다섯까지 + [n개 더 보기]`, (await up.locator('ul').first().locator('> li[data-testid="unclaimed-row"]').count()) <= 5 && (await up.getByTestId('unclaimed-more').count()) === 1)
  await up.getByTestId('unclaimed-more').click()
  await page.waitForTimeout(200)
  const allOpen = (await up.locator('ul').first().locator('> li[data-testid="unclaimed-row"]').allInnerTexts()).join(' | ')
  check(`${vp.tag} D-978 더 보기 → 고용촉진(추가 증빙 · 첫 신청 기한) · 계속고용(분기 기준) · 회사에 확인(육아 · 대체인력 · 장애인)`, allOpen.includes('고용촉진장려금') && allOpen.includes('첫 신청') && allOpen.includes('계속고용') && allOpen.includes('회사에 확인') && allOpen.includes('장애인 고용장려금') && allOpen.includes('육아휴직'), allOpen.slice(0, 300))
  // 계속고용 분기 기한이 60일 안이면 붙일 때 기한 한 줄이 더 간다(대상인지 모르는 줄이라 '놓치면 끝나는 기한' 은 아님)
  const seniorDday = Number((/D-(\d+)/.exec((await up.locator('[data-testid="unclaimed-row"][data-program="senior_continue"] [data-testid="unclaimed-dday"]').first().innerText().catch(() => '')) ?? '') ?? [])[1] ?? NaN)
  const seniorSoon = Number.isFinite(seniorDday) && seniorDday <= 60
  check(`${vp.tag} D-978 대상인지 모르는 줄(고용촉진 · 계속고용)은 기한이 가까워도 '임박' 이 아니라 '추가 증빙 필요'`, (await rowsOf('urgent').locator('xpath=self::*[@data-program!="youth_jump"]').count()) === 0 && (await up.locator('[data-testid="unclaimed-row"][data-program="senior_continue"]').first().getAttribute('data-status')) === 'evidence')
  check(`${vp.tag} D-978 3년 전 입사 청년은 '끝났거나 이미 신청한 것' 에(접힌 채) — 지금 챙길 줄에 없음`, !allOpen.includes('오래된청년') && upTxt.includes('끝났거나 이미 신청한 것'))
  check(`${vp.tag} D-978 판에 금액을 크게 쓰지 않는다(만원 · 억원 0)`, !/[\d,]+\s*(만원|억원)/.test(upTxt.replace(/12[46]만 원/g, '')), (upTxt.match(/[\d,]+\s*(만원|억원)[^\n]{0,20}/) ?? [''])[0])
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  await up.getByTestId('unclaimed-copy-asks').click()
  await page.waitForTimeout(250)
  const asked = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '')
  check(`${vp.tag} D-978 [고객 확인 질문 복사] — 질문 글 · '지급이 확정된 것은 아닙니다' · 보냈다는 기록 0`, asked.includes('놓친 것이 없는지 확인하려고') && asked.includes('참여신청') && asked.includes('지급이 확정된 것은 아닙니다') && (await up.getByTestId('unclaimed-copy-asks').innerText()).includes('복사됨'), asked.slice(0, 120))
  check(`${vp.tag} D-978 판 가로 넘침 없음 · 단추 높이 36px 이상`, (await overflow()) <= 0 && ((await up.getByTestId('unclaimed-copy-asks').boundingBox())?.height ?? 0) >= 36)
  await up.screenshot({ path: `/tmp/claude-0/shot978-unclaimed-${vp.w}.png` }).catch(() => {})

  // D-979 정년 도래 예정 — 업체 기록의 '정년 · 계속고용'(정년 60세 · 제도 없음)으로 다시 셈
  const rp = page.getByTestId('retire-panel')
  const rpTxt = await rp.innerText().catch(() => '')
  check(`${vp.tag} D-979 정년 규정을 아는 업체 → '회사 정년 만 60세' 기준 · 곧정년 '정년 도래 예정 … ' · 이미 정년 나이에 이른 재직자 1명은 미청구 발굴로`, (await rp.getAttribute('data-basis')) === 'rule' && rpTxt.includes('회사 정년 만 60세') && !rpTxt.includes('★ 회사 정년 규정 확인 전') && /곧정년[\s\S]*정년 도래 예정 \d{4}\.\d{1,2}\.\d{1,2}/.test(rpTxt) && rpTxt.includes('이미 정년 나이에 이른 재직자 1명'), rpTxt.slice(0, 260))
  check(`${vp.tag} D-979 줄: 1년 안 1명 · 근속 2년 넘음(주의 글 없음) · 다음 상담 권장 지금 — 첫 정년 도래(분기) 전에 제도를 넣어야`, (await rp.locator('[data-testid="retire-row"][data-band="soon"][data-tenure="ok"]').count()) === 1 && (await rp.getByTestId('retire-consult').innerText()).includes('다음 상담 권장 지금') && /첫 정년 도래\(\d{4}년 \d분기\) 전에 계속고용제도를 넣고 시행해야/.test(await rp.getByTestId('retire-consult').innerText()), await rp.getByTestId('retire-consult').innerText().catch(() => ''))
  await rp.getByText('사전 준비 · 확인할 것').click()
  await page.waitForTimeout(200)
  const stepsTxt = await rp.getByTestId('retire-steps').innerText().catch(() => '')
  check(`${vp.tag} D-979 사전 준비(접힌 채 → 펼침): 취업규칙에 계속고용제도 · 1년 운영 · 60세 이상 비율 확인`, stepsTxt.includes('취업규칙에 넣습니다(10명 이상이면 변경 신고)') && stepsTxt.includes('1년 넘게 운영') && stepsTxt.includes('30% 이하'), stepsTxt.slice(0, 200))
  check(`${vp.tag} D-979 판에 금액 · '받을 수 있어요' 같은 확정 말 0`, !/[\d,]+\s*(만원|억원)/.test(rpTxt) && !rpTxt.includes('받을 수 있어요') && rpTxt.includes('받을 수 있는지는 아래 확인을 거쳐야'))
  await rp.getByTestId('retire-copy').click()
  await page.waitForTimeout(250)
  const prep = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '')
  check(`${vp.tag} D-979 [준비 안내 복사] — 준비할 것 · 확인 부탁 · 직원 이름 0 · '지원이 확정된 것은 아닙니다'`, prep.includes('[준비할 것]') && prep.includes('[확인 부탁드릴 것]') && !prep.includes('곧정년') && prep.includes('지원이 확정된 것은 아닙니다'), prep.slice(0, 120))
  check(`${vp.tag} D-979 판 가로 넘침 없음 · 단추 높이 36px 이상`, (await overflow()) <= 0 && ((await rp.getByTestId('retire-copy').boundingBox())?.height ?? 0) >= 36)
  await rp.screenshot({ path: `/tmp/claude-0/shot979-retire-${vp.w}.png` }).catch(() => {})

  // D-302 명부 날짜로 작년 · 올해 매월 말 인원 → 네 칸이 저절로 · 세액공제 예상이 바로
  const hcNote = await page.getByTestId('roster-headcount').innerText().catch(() => '')
  const val = (l) => page.getByLabel(l, { exact: true }).inputValue()
  const four = [await val('전년도 상시근로자'), await val('전년도 청년 등'), await val('올해 상시근로자'), await val('올해 청년 등')]
  check(`${vp.tag} D-302 명부 날짜로 셌어요 — 작년 → 올해 평균 · 지금 직원만 있는 명부 주의`, /명부 날짜로 셌어요[\s\S]*\d{4}년 매월 말 평균 [\d.]+명 → \d{4}년 [\d.]+명/.test(hcNote) && (await page.getByTestId('roster-headcount-current').count()) === 1, hcNote.slice(0, 240))
  check(`${vp.tag} D-302 네 칸이 저절로 채워짐(전년 칸도)`, four.every((v) => v !== '' && !Number.isNaN(Number(v))) && Number(four[2]) > Number(four[0]), four.join(' / '))
  const body1 = await page.locator('body').innerText()
  check(`${vp.tag} D-302 결과 카드에 통합고용세액공제 예상(전년 인원을 넣지 않아도)`, /통합고용세액공제 예상 약 [\d,.]+(만원|억원)/.test(body1), (body1.match(/통합고용세액공제 예상[^\n]{0,60}/) ?? [''])[0])
  // D-319 2026년에 늘어난 인원 — 개편표 1 · 2 · 3년 차 한 줄(단가 칸을 고치지 않았을 때)
  const years = await page.getByTestId('credit-years').innerText().catch(() => '')
  check(`${vp.tag} D-319 2026년 개편 — 1년 차 · 유지하면 2년 차 · 3년 차(3년 합계)`, /2026년 개편 — 1년 차 [\d,.]+(만원|억원).*2년 차 [\d,.]+(만원|억원).*3년 차 [\d,.]+(만원|억원)\(3년 합계/.test(years), years)
  await page.getByLabel('전년도 상시근로자', { exact: true }).fill('9')
  await page.waitForTimeout(300)
  check(`${vp.tag} D-302 직접 고치면 그 값 그대로 · [명부 값으로 네 칸 채우기] 단추`, (await val('전년도 상시근로자')) === '9' && (await page.getByTestId('roster-headcount-apply').count()) === 1)
  await page.getByTestId('roster-headcount-apply').click()
  await page.waitForTimeout(300)
  check(`${vp.tag} D-302 단추 → 다시 명부 값 · 단추 사라짐`, (await val('전년도 상시근로자')) === four[0] && (await page.getByTestId('roster-headcount-apply').count()) === 0, await val('전년도 상시근로자'))
  check(`${vp.tag} D-302 가로 넘침 없음(안내 칸 포함)`, (await overflow()) <= 0)
  if (vp.tag === '1440') await page.getByTestId('roster-headcount').screenshot({ path: '/tmp/claude-0/shot302-roster-note.png' }).catch(() => {})
  if (vp.tag !== '1440') await page.screenshot({ path: '/tmp/claude-0/shot302-roster-360.png', fullPage: false }).catch(() => {})

  await page.getByTestId('youth-enroll-register').click()
  await page.waitForTimeout(1200)
  const done1 = await page.getByTestId('youth-enroll-done').innerText().catch(() => '')
  check(`${vp.tag} 등록: 2명을 청년도약 직원(준비)으로`, done1.startsWith('2명을 청년도약 직원(준비)으로 등록'), done1)
  await page.getByTestId('youth-enroll-register').click()
  await page.waitForTimeout(1200)
  const done2 = await page.getByTestId('youth-enroll-done').innerText().catch(() => '')
  check(`${vp.tag} 등록: 다시 눌러도 겹치지 않음`, done2.startsWith('0명') && done2.includes('이미 있는 2명은 건너뜀'), done2)

  await page.getByRole('button', { name: /기록에 붙이기/ }).first().click()
  await page.waitForTimeout(1500)
  // D-978 청년도약 참여신청 2건 + 미청구 발굴의 '놓치면 끝나는 기한'(계속고용 분기 기한 — 60일 안일 때만 한 줄)
  // D-979 정년 도래 상담은 '지금'(6개월 뒤 정년 · 제도 없음)이라 달력에 심지 않는다 — 붙인 다음 날부터 '지남' 으로 남지 않게
  const dlCount = 2 + (seniorSoon ? 1 : 0)
  check(`${vp.tag} 붙이기: 기한 ${dlCount}건이 달력에(청년도약 참여신청 2 + 계속고용 분기 기한은 60일 안일 때만 · 정년 도래 '지금 상담' 은 심지 않음)`, (await page.locator('body').innerText()).includes(`기한 ${dlCount}건이 달력에 올라갔습니다`), ((await page.locator('body').innerText()).match(/기한 \d+건이 달력에[^\n]{0,20}/) ?? [''])[0])

  // D-979 붙인 요약 → 업체 맞춤 추천 고용 카드 한 줄(수 · 첫 도래 분기 · 기준 · 진단한 달 — 이름 · 날짜 0)
  await page.goto(BASE + '/ops/clients/cli_hansol?tab=smart', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  const smart = await page.locator('main').innerText().catch(() => '')
  const retireCard = (smart.match(/정년 도래 예정[^\n]*/) ?? [''])[0]
  check(`${vp.tag} D-979 맞춤 추천 고용 카드: '정년 도래 예정 5년 안 1명(1년 안 1명) · 첫 도래 YYYY년 N분기(회사 정년 60세 기준 · …진단) — 계속고용제도 준비 상담' · 직원 이름 0`, /정년 도래 예정 5년 안 1명\(1년 안 1명\) · 첫 도래 \d{4}년 \d분기\(회사 정년 60세 기준 · \d{4}년 \d{1,2}월 진단\) — 계속고용제도 준비 상담/.test(retireCard) && !retireCard.includes('곧정년'), retireCard)

  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  const hard = await page.getByTestId('today-hard-deadlines').innerText().catch(() => '')
  check(`${vp.tag} 오늘: 놓치면 끝나는 기한에 급한청년(7일 안)만 — 미청구 발굴의 '검토' 기한은 여기에 끼지 않는다`, hard.includes('놓치면 끝나는 기한 1건') && hard.includes('급한청년') && !hard.includes('최근청년') && !hard.includes('검토'), hard)
  check(`${vp.tag} 오늘: 가로 넘침 없음`, (await overflow()) <= 0)

  await page.goto(BASE + '/tools/employment/companies?cid=cli_hansol', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  await page.getByTestId('emp-orig').getByRole('button', { name: /직원 \(\d+\)/ }).first().click()
  await page.waitForTimeout(600)
  const badges = await page.getByTestId('enroll-badge').allInnerTexts()
  check(`${vp.tag} 직원 카드: 두 사람 모두 '참여신청 D-N (MM/DD까지)'`, badges.length === 2 && badges.every((b) => /^참여신청 D-\d+ \(\d\d\/\d\d까지\)$/.test(b)), badges.join(' | '))
  check(`${vp.tag} 직원 카드: 가로 넘침 없음`, (await overflow()) <= 0)

  await page.goto(BASE + '/tools/employment/dashboard', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  const dash = await page.locator('main').innerText()
  check(`${vp.tag} 고용 대시보드: 아직 안 지난 기한은 '기한 초과' 로 세지 않음`, !dash.includes('기한 초과'))
  check(`${vp.tag} 페이지 오류 없음`, errors.length === 0, errors.join(' | '))
  await ctx.close()
}
await browser.close()
console.log(`\nenroll: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
