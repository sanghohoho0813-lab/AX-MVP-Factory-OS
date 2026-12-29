/** D-1017 첫날 옮겨 오기 — 고객 목록 엑셀의 모든 칸이 제자리로 · 못 읽은 것은 메모로 · 이미 있는 곳은 빈 칸만 */
import { normalizeClientOps } from '../clientOpsService'
import { emptySales, type ClientOpsRecord, type ServiceKey } from '../../types/clientOps'
import { bulkExtrasLine, clientsCsv, fillFromRows, planWorks, readTable, tidyBizNo, tidyPhone, guessColumns, kindOfRow, planBulk, rowGist, rowsFromTable, skippedHeads, splitPaste, unitAt, worksIn, type PasteRow } from '../clientBulkPaste'
import { scrubSecrets, scrubCell, isSecretHead } from '../clientBulkSecrets'
import { MOVED_IN_TEXT } from '../clientOpsActivity'
import { firstLook, guessUnit, readPerson, rowKindOf, splitPersonTitle, splitWorks, tableBirth, tableDate, tableTerm, tableWon, unitOfHead, withPasteRow } from '../clientBulkMore'
import { moneyPlanOf } from '../feeStatus'
import { undatedRevenue } from '../finance/financeCore'
import { buildDecisions } from '../decisions'
import { addDay } from '../contractRenewal'
import { careItemFor } from '../clientCare'

let pass = 0
let fail = 0
const ok = (cond: boolean, name: string, got?: unknown) => {
  if (cond) pass++
  else {
    fail++
    console.error(`✗ ${name}${got === undefined ? '' : ` — ${JSON.stringify(got).slice(0, 500)}`}`)
  }
}
const same = (rows: [unknown, unknown, string][]) => rows.forEach(([got, want, name]) => ok(JSON.stringify(got) === JSON.stringify(want), name, { got, want }))

const T = '2026-12-29'
const AT = '2026-12-29T01:00:00.000Z'
const rec = (patch: Partial<ClientOpsRecord> = {}) => normalizeClientOps({ id: 'x', workspaceId: 'w', companyName: '한솔테크(주)', createdAt: AT, updatedAt: AT, ...patch })
const read = (text: string, units: Record<number, 0 | 1 | 1000 | 10000 | 1000000 | 100000000> = {}) => {
  const { cells, unit: tableUnit } = readTable(text)
  const g = guessColumns(cells)
  const guess = { ...g, units: g.columns.map((_, i) => units[i]), tableUnit }
  return { cells, guess, ...rowsFromTable(cells, guess, T) }
}
const put = (row: PasteRow, status: ClientOpsRecord['status'] = 'active', workKeys?: Map<string, ServiceKey>) => withPasteRow(rec({ status, companyName: row.companyName }), row, { today: T, at: AT, workKeys })

// ① 날짜 — 표에 적히는 꼴
same([
  [tableDate('2025-03-01'), '2025-03-01', '날짜 2025-03-01'],
  [tableDate('2025.3.1'), '2025-03-01', '날짜 2025.3.1'],
  [tableDate('2025. 3. 1.'), '2025-03-01', '날짜 2025. 3. 1.'],
  [tableDate('2025/03/01 (토)'), '2025-03-01', '날짜 요일 붙음'],
  [tableDate('2025년 3월 1일'), '2025-03-01', '날짜 한글'],
  [tableDate('20250301'), '2025-03-01', '날짜 붙여 쓴 것'],
  [tableDate('25.3.1'), '2025-03-01', '날짜 두 자리 해'],
  [tableDate('250301'), '2025-03-01', '날짜 여섯 자리'],
  [tableDate('45717'), '2025-03-01', '날짜 엑셀 숫자'],
  [tableDate('2025-03-01 00:00:00'), '2025-03-01', '날짜 + 시각'],
  [tableDate('3/1/25'), '', '달이 먼저일 수 있는 것은 읽지 않는다'],
  [tableDate('3월 중'), '', '느슨한 날은 읽지 않는다'],
  [tableDate('미정'), '', '미정'],
  [tableDate('2025-02-30'), '', '없는 날'],
  [tableDate('25'), '', '숫자만'],
  [tableBirth('1975-04-02', T), '1975-04-02', '생년월일 온전'],
  [tableBirth('750402', T), '1975-04-02', '생년월일 여섯 자리'],
  [tableBirth('75.4.2', T), '1975-04-02', '생년월일 두 자리 해'],
  [tableBirth('100402', T), '', '만 19세 아래 · 90세 위는 비움'],
])

// ② 돈 — 단위
same([
  [unitOfHead('계약금액(만원)'), 10000, '제목 만원'],
  [unitOfHead('매출(단위: 백만원)'), 1000000, '제목 백만원'],
  [unitOfHead('매출(억)'), 100000000, '제목 억'],
  [unitOfHead('계약금액(VAT 별도)'), 0, '제목 단위 없음'],
  [guessUnit('계약금액', ['3,300,000', '1,000,000']), 1, '큰 숫자만 → 원'],
  [guessUnit('계약금액', ['330', '1,100']), 0, '작은 숫자 → 모름'],
  [guessUnit('계약금액', ['330만원', '1억 2천']), 1, '글로 단위가 있으면 물을 것 없음'],
  [guessUnit('미수금', ['0', '-', '완납']), 1, '비었다는 뜻만'],
  [tableWon('3,300,000', 1), 3300000, '원'],
  [tableWon('₩3,300,000', 1), 3300000, '원 기호'],
  [tableWon('330', 10000), 3300000, '만원 단위'],
  [tableWon('330', 0), null, '단위를 모르면 읽지 않는다'],
  [tableWon('330만원(VAT 별도)', 0), 3300000, '글 단위 · 부가세 글'],
  [tableWon('1억 2천만원', 0), 120000000, '억 · 천만'],
  [tableWon('협의', 1), null, '협의'],
  [tableWon('월 30만', 1), null, '월 금액은 총액이 아니다'],
])

// ③ 기간 · 구분 · 사람 · 업무 · 비밀
same([
  [tableTerm('2025.3.1 ~ 2026.2.28', ''), { from: '2025-03-01', to: '2026-02-28' }, '기간 물결'],
  [tableTerm('1년', '2026-03-02'), { from: '2026-03-02', to: '2027-03-01' }, '기간 1년'],
  [tableTerm('1년', ''), null, '시작한 날을 모르면'],
  [tableTerm('2026.2.28 ~ 2025.3.1', ''), null, '거꾸로 적힌 기간'],
  [rowKindOf('계약중'), 'contract', '계약중'],
  [rowKindOf('기존 고객'), 'contract', '기존 고객'],
  [rowKindOf('미계약'), 'prospect', '미계약'],
  [rowKindOf('가망'), 'prospect', '가망'],
  [rowKindOf('상담중'), 'prospect', '상담중'],
  [rowKindOf('계약종료'), 'closed', '계약종료'],
  [rowKindOf('해지'), 'closed', '해지'],
  [rowKindOf('A등급'), '', '등급은 구분이 아니다'],
  [splitPersonTitle('박지은 과장님'), { name: '박지은', title: '과장' }, '이름 직함'],
  [splitPersonTitle('홍길동(대표)'), { name: '홍길동', title: '대표' }, '괄호 직함'],
  [splitWorks('정책자금, 벤처인증 / 세무기장'), ['정책자금', '벤처인증', '세무기장'], '업무 나누기'],
  [splitWorks('정책자금 진행중'), ['정책자금'], '진행중 떼기'],
  [splitWorks('정책자금 완료, 벤처인증'), [], '끝났다고 적힌 것이 섞이면 메모로'],
  [splitWorks('작년에 해준 정책자금 건 때문에 전화 달라고 함'), [], '문장은 업무가 아니다'],
  [scrubSecrets('750402-1234567 홍길동'), '(주민등록번호는 넣지 않음) 홍길동', '주민등록번호'],
  [scrubSecrets('홈택스 비번 abcd1234'), '홈택스 (비밀번호는 넣지 않음)', '비밀번호'],
  [scrubSecrets('110111-1234567'), '110111-1234567', '1911년생(만 115세)이 되는 번호는 법인등록번호다'],
  [scrubSecrets('법인번호 134511-1234567'), '법인번호 134511-1234567', '법인등록번호(13월은 없다)는 그대로'],
])

// ④ 실제 같은 고객 목록 — 열두 칸
const SHEET = [
  'No\t업체명\t대표자\t담당자\t연락처\t계약일\t만기일\t계약금액(만원)\t잔금\t입금예정일\t진행업무\t비고\t주민번호\t성향',
  '1\t한솔테크(주)\t김한솔\t박지은 과장\t010-1234-5678\t2026.3.2\t2027.3.1\t330\t1,650,000\t2027.1.15\t정책자금, 벤처인증\t격주 수요일 방문\t750402-1234567\t꼼꼼함',
  '2\t다움에너지\t이다움\t\t02-123-4567\t25.1.10\t26.1.9\t220\t0\t\t세무기장\t\t\t',
  '3\t셋째산업\t박셋\t\t\t2026년 초\t\t\t\t\t벤처인증 완료\t작년에 소개로\t\t',
].join('\n')
const s = read(SHEET)
ok(s.guess.columns.join() === 'skip,companyName,representativeName,contactName,contactPhone,signedAt,endsAt,amount,unpaid,dueDate,work,memo,skip,memo', '④ 열네 칸을 모두 알아본다', s.guess.columns)
ok(s.rows.length === 3, '④ 세 곳')
const h = put(s.rows[0], 'active', new Map([['정책자금', 'policy_funding' as ServiceKey]]))
ok(h.record.representativeName === '김한솔' && h.record.contactName === '박지은' && h.record.contactTitle === '과장' && h.record.contactPhone === '010-1234-5678', '④ 대표 · 담당자 · 직함 · 전화', [h.record.representativeName, h.record.contactName, h.record.contactTitle])
ok(h.record.contract.signedAt === '2026-03-02' && h.record.contract.endsAt === '2027-03-01', '④ 계약일 · 끝나는 날', h.record.contract)
ok(h.record.fees.length === 1 && h.record.fees[0].label === '잔금' && h.record.fees[0].amount === 1650000 && h.record.fees[0].dueDate === '2027-01-15' && !h.record.fees[0].receivedAt, '④ 잔금 한 줄 · 받을 날', h.record.fees)
ok(h.record.services['policy_funding' as ServiceKey]?.status === 'in_progress', '④ 켠 업무는 진행 중')
const memo = h.record.notes_list.map((n) => n.text).join('\n')
ok(memo.includes('격주 수요일 방문') && memo.includes('성향: 꼼꼼함') && memo.includes('업무: 벤처인증'), '④ 비고 · 모르는 칸 · 켜지 않은 업무는 메모에', memo)
ok(!JSON.stringify(h.record).includes('1234567'), '④ 주민등록번호는 어디에도 없다')
ok(h.record.contract.cashAmount === null && h.record.contract.note.includes('계약 금액 3,300,000원'), '④ 계약 금액은 계약 메모에(이미 받은 돈인지 모른다)', h.record.contract)
const plan = moneyPlanOf(h.record, T)
ok(plan.contract === 1650000 && plan.unplanned === 0 && plan.received === 0, '④ 받을 돈은 적힌 잔금만 — 지난 계약금이 받을 돈으로 살아나지 않는다', plan)
ok(undatedRevenue([h.record], T).unplanned === 0, '④ 매출 화면의 아직 안 나눈 계약금액 0')
const d = put(s.rows[1])
ok(d.record.fees.length === 0 && d.record.contract.signedAt === '2025-01-10' && d.record.contract.endsAt === '2026-01-09', '④ 잔금 0 은 받을 돈이 아니다', d.record.fees)
const t3 = put(s.rows[2])
ok(t3.record.contract.signedAt === '' && t3.record.notes_list[0]?.text.includes('계약일: 2026년 초') && t3.record.notes_list[0]?.text.includes('진행업무: 벤처인증 완료'), '④ 못 읽은 날은 적힌 그대로 메모', t3.record.notes_list)
ok(s.rows[2].more.unread.join() === '계약일', '④ 못 읽은 칸 이름', s.rows[2].more.unread)
const drop = skippedHeads(s.cells, s.guess)
ok(drop.some((x) => x.name === '주민번호' && x.secret) && !drop.some((x) => x.name === '성향'), '④ 넣지 않는 칸을 말한다', drop)
ok(/계약 26\.3\.2 ~ 27\.3\.1/.test(rowGist(s.rows[0])) && rowGist(s.rows[0]).includes('잔금 1,650,000원(27.1.15)') && rowGist(s.rows[0]).includes('메모'), '④ 미리 보기 한 줄', rowGist(s.rows[0]))
ok(bulkExtrasLine(s.rows).includes('계약일 2곳'), '④ 같이 넣는 것 한 줄', bulkExtrasLine(s.rows))
ok(worksIn(s.rows, 'contract').map((w) => `${w.name}${w.count}`).join() === '벤처인증1,세무기장1,정책자금1', '④ 업무 이름과 곳 수', worksIn(s.rows, 'contract'))
ok(worksIn(s.rows, 'prospect').length === 0, '④ 계약 전 업체의 업무는 시작하지 않는다')

// ④-2 비었다는 말은 값도 메모도 아니다 — '없음 · 메일없음 · 미정 · -'
const nil = read('회사명\t대표\t이메일\t진행업무\t다음할일\t계약일\t미수금\t비고\n빈칸상사\t-\t메일없음\t없음\t없음\t미정\t없음\t특이사항 없음\n적힌상사\t김가나\ta@b.co\t없음\t없음\t2026.3.2\t-\t미수금 없음, 격주 방문')
ok(nil.rows[0].contactName === '' && nil.rows[0].more.works.length === 0 && nil.rows[0].more.nextAction === '' && nil.rows[0].more.memo.length === 0 && nil.rows[0].more.unread.length === 0, "④-2 '없음 · 미정 · -' 은 비운다", nil.rows[0])
ok(nil.rows[1].more.memo.join() === '미수금 없음, 격주 방문' && nil.rows[1].more.works.length === 0, '④-2 메모 칸에 적은 말은 그대로', nil.rows[1].more)

// ④-3 '다음일정' 칸이 날짜면 그날로 · 할 일 칸이 따로 있으면 그 글을 그날의 약속으로
const na = read(`회사명\t다음일정\t다음할일\n가나상사\t2027.1.1\t중간 점검\n다라상사\t\t`)
ok(na.guess.columns.join() === 'companyName,nextActionDueDate,nextAction' && na.rows[0].more.nextActionDueDate === '2027-01-01' && na.rows[0].more.nextAction === '중간 점검', '④-3 다음일정 = 날짜', na.guess.columns)
ok(read('회사명\t다음일정\n가나상사\t2차 미팅 잡기\n다라상사\t제안서 보내기').guess.columns[1] === 'nextAction', '④-3 다음일정에 할 일을 적었으면 할 일')

// ④-4 같은 목록을 두 번 넣어도 메모 · 받을 돈 · 업무가 두 벌이 되지 않는다(업무를 켰을 때도 껐을 때도)
{
  const again = read('회사명\t계약일\t계약금액\t잔금\t잔금일\t진행업무\t비고\n두번상사\t2026.3.2\t3,300,000\t1,650,000\t2027.1.15\t정책자금, 세무기장\t격주 방문')
  const keys = new Map<string, ServiceKey>([['정책자금', 'policyFund' as ServiceKey]])
  for (const [name, k] of [['업무를 켰을 때', keys], ['업무를 껐을 때', undefined]] as const) {
    const once = withPasteRow(rec({ companyName: '두번상사' }), again.rows[0], { today: T, at: AT, workKeys: k as Map<string, ServiceKey> | undefined }).record
    const twice = withPasteRow(once, again.rows[0], { today: T, at: AT, workKeys: k as Map<string, ServiceKey> | undefined })
    ok(twice.filled.length === 0 && twice.record.fees.length === 1 && twice.record.notes_list.length === once.notes_list.length, `④-4 두 번 넣기 — ${name}`, twice.filled)
    if (!k) continue
    // 미리 보기(업무 항목을 아직 모를 때)도 '채울 것 없음'
    ok(withPasteRow(once, again.rows[0], { today: T, at: AT }).filled.join() === '', '④-4 두 번째 미리 보기 — 이미 시작한 업무는 또 적지 않는다', withPasteRow(once, again.rows[0], { today: T, at: AT }).filled)
  }
  const more = read('회사명\t비고\n두번상사\t새로 적은 줄')
  const add = withPasteRow(rec({ companyName: '두번상사', notes_list: [{ id: 'n', text: '격주 방문', createdAt: AT, updatedAt: AT }] as ClientOpsRecord['notes_list'] }), more.rows[0], { today: T, at: AT })
  ok(add.record.notes_list.length === 2 && add.filled.join() === '메모', '④-4 고친 목록은 새 줄만 붙는다', add.record.notes_list.map((n) => n.text))
}

// ④-5 옮겨 온 첫날 '다음 약속이 없어요' 가 쏟아지지 않는다 — 한 주 뒤부터 업체마다 다른 날에
{
  const asks = (r: ClientOpsRecord, day: string) => buildDecisions(r, day, []).some((d) => d.id.startsWith('next:empty'))
  const moved = Array.from({ length: 30 }, (_, i) => rec({ id: `m${i}-${i * 7919}`, companyName: `옮긴${i}`, status: 'active', contract: { ...rec().contract, signedAt: i % 3 ? '2026-03-02' : '' }, activity: [{ id: `a${i}`, kind: 'profile', text: MOVED_IN_TEXT, serviceKey: null, at: AT }] }))
  const onDay = (n: number) => moved.filter((r) => asks(r, addDay(T, n))).length
  ok(onDay(0) === 0 && onDay(6) === 0 && onDay(27) === 30, '④-5 옮긴 날 0 · 한 주까지 0 · 네 주면 모두', [0, 6, 7, 10, 14, 20, 27].map(onDay))
  ok(Math.max(...Array.from({ length: 21 }, (_, i) => onDay(7 + i) - onDay(6 + i))) <= 6, '④-5 하루에 몰리지 않는다', Array.from({ length: 21 }, (_, i) => onDay(7 + i)))
  ok(!asks(rec({ status: 'completed', contract: { ...rec().contract, signedAt: '2024-01-05' } }), addDay(T, 40)) && asks(rec({ status: 'active' }), T), '④-5 끝난 고객으로 옮긴 곳에는 묻지 않는다')
  ok(asks(rec({ status: 'active', contract: { ...rec().contract, signedAt: T } }), T) && asks(rec({ status: 'waiting' }), T), '④-5 오늘 계약한 곳 · 잠재고객은 예전 그대로 바로 묻는다')
  // 두 해 전에 끝난 계약은 n주년이 아니다
  const ended = rec({ status: 'completed', contract: { ...rec().contract, signedAt: '2024-01-05', endsAt: '2025-01-04' } })
  ok(careItemFor(ended, T) === null && careItemFor(rec({ status: 'active', contract: { ...rec().contract, signedAt: '2024-01-05' } }), T)?.reason === 'anniversary', '④-5 끝난 계약에는 주년 안부를 띄우지 않는다', careItemFor(ended, T))
}

// ④-6 제각각인 칸 이름 — 쓰던 엑셀에서 흔한 것
{
  const headOf = (h: string, cell = '가나') => read(`회사명\t${h}\n가나상사\t${cell}\n다라상사\t${cell}`).guess.columns[1]
  for (const [h, cell, want] of [
    ['핸드폰', '010-1111-2222', 'contactPhone'], ['H.P', '010-1111-2222', 'contactPhone'], ['대표 연락처', '010-1111-2222', 'contactPhone'], ['대표님 휴대폰', '010-1111-2222', 'contactPhone'],
    ['대표님', '김가나', 'representativeName'], ['대표자 성함', '김가나', 'representativeName'], ['담당자 이메일', 'a@b.co', 'contactEmail'],
    ['의뢰내용', '정책자금', 'work'], ['컨설팅 분야', '정책자금', 'work'], ['계약 상품', '정책자금', 'work'], ['자문내용', '노무', 'work'],
    ['계약 시작', '2026.3.2', 'signedAt'], ['최초계약일', '2026.3.2', 'signedAt'], ['계약만기일', '2027.3.1', 'endsAt'], ['재계약 예정일', '2027.3.1', 'endsAt'],
    ['미수금액', '1000000', 'unpaid'], ['잔액', '1000000', 'unpaid'], ['잔금 입금예정일', '2027.1.15', 'dueDate'], ['수임료', '3300000', 'amount'],
    ['미팅 예정일', '2027.1.15', 'nextActionDueDate'], ['차기 방문', '제안서 설명', 'nextAction'], ['후속조치', '전화', 'nextAction'],
    ['계약여부', 'O', 'kind'], ['진행상황', '계약중', 'kind'], ['진행상황', '서류 준비', 'memo'], ['입금일', '2026.3.5', 'paid'], ['등급', 'A', 'memo'], ['체크', 'v', 'skip'],
  ] as const) ok(headOf(h, cell) === want, `④-6 칸 이름 '${h}'(${cell}) → ${want}`, headOf(h, cell))
  ok(read('회사명\t사무실\t휴대폰\n가나상사\t02-555-1234\t010-1111-2222').guess.columns.join() === 'companyName,companyPhone,contactPhone', "④-6 '사무실' 은 회사 전화")

  // 합계 줄은 업체가 아니다 · 엑셀이 0 을 지운 휴대폰 · 직원 수에 덧붙인 말 · 큰 숫자 메모
  const x = read('회사명\t휴대폰\t직원수\t계약금\n가나상사\t1012345678\t35명(정규직)\t2750000\n합계\t\t\t2750000\n총계 1개사\t\t\t')
  ok(x.rows.length === 1 && x.noName === 2 && x.rows[0].contactPhone === '010-1234-5678' && x.rows[0].more.employeeCount === '35명' && x.rows[0].more.memo.join('|') === '직원수: 35명(정규직)|계약금: 2,750,000', '④-6 합계 줄 · 전화 앞 0 · 직원 수 · 메모 숫자', x.rows)
  ok(read('회사명\t전화\n합계산업\t02-111-2222\n총각네야채\t02-111-3333').rows.length === 2, "④-6 '합계산업' · '총각네야채' 는 업체 이름")

  // '담당' 에 우리 직원 이름이 되풀이되면 고객사 담당자로 넣지 않는다
  const staff = read('회사명\t대표\t담당\n가나상사\t김가나\t박서연\n다라상사\t이다라\t박서연\n마바상사\t최마바\t박서연\n사아상사\t정사아\t이도현')
  ok(staff.guess.columns[2] === 'memo' && staff.rows[0].contactName === '김가나' && staff.rows[0].more.memo.join() === '담당: 박서연', '④-6 우리 쪽 담당은 메모로', staff.rows[0])
  ok(read('회사명\t대표\t담당자\n가나상사\t김가나\t이과장\n다라상사\t이다라\t최대리\n마바상사\t최마바\t오주임').guess.columns[2] === 'contactName', '④-6 업체마다 다른 이름이면 고객사 담당자')

  // '완료' 한 낱말은 끝나는 날로 알 때만
  const fin = read('회사명\t상태\t만기일\n가나상사\t완료\t2026.5.31\n다라상사\t완료\t2027.5.31\n마바상사\t완료\t\n사아상사\t계약완료\t')
  ok(fin.rows.map((r) => r.more.kind).join() === 'closed,contract,,contract' && fin.rows[2].more.memo.join() === '상태: 완료' && fin.rows[0].more.memo.length === 0, "④-6 '완료' 는 끝난 것인지 계약한 것인지", fin.rows.map((r) => [r.more.kind, r.more.memo]))
  ok(read('회사명\t계약여부\n가나상사\tO\n다라상사\tX\n마바상사\tO').rows.map((r) => r.more.kind).join() === 'contract,prospect,contract', '④-6 계약여부 O · X')
}

// ⑤ 단위를 모르는 숫자 — 고르기 전에는 메모, 고르면 돈
const u0 = read('상호\t잔금\n가나상사\t330\n다라마트\t50')
ok(unitAt(u0.cells, u0.guess, 1) === 0 && u0.rows[0].more.unpaid === null && u0.rows[0].more.memo.join() === '잔금: 330', '⑤ 단위를 모르면 금액으로 넣지 않는다', u0.rows[0].more)
const u1 = read('상호\t잔금\n가나상사\t330\n다라마트\t50', { 1: 10000 })
ok(u1.rows[0].more.unpaid === 3300000 && u1.rows[0].more.memo.length === 0, '⑤ 만원을 고르면 330만원', u1.rows[0].more)
const u2 = put(read('상호\t계약금액\t미수금\n가나상사\t3,000,000\t3,000,000').rows[0])
ok(u2.record.contract.cashAmount === 3000000 && moneyPlanOf(u2.record, T).unplanned === 0, '⑤ 한 푼도 안 받은 계약은 계약 금액 칸에', u2.record.contract)

// ⑥ 줄마다 다른 구분
const k = read('업체명\t구분\t계약일\t잔금\n가나상사\t계약중\t2026.1.5\t500,000\n다라마트\t가망\t2027.1.5\t700,000\n바사식당\t계약종료\t2024.1.5\t\n아자상회\t\t\t')
ok(k.rows.map((r) => kindOfRow(r, 'prospect')).join() === 'contract,prospect,closed,prospect', '⑥ 구분대로 · 비어 있으면 고른 것으로', k.rows.map((r) => r.more.kind))
const kp = withPasteRow(rec({ status: 'waiting', sales: emptySales('lead') }), k.rows[1], { today: T, at: AT })
ok(kp.record.fees.length === 0 && kp.record.contract.signedAt === '' && kp.record.notes_list[0].text.includes('미수금: 700,000원'.replace('미수금', '잔금')), '⑥ 계약 전 업체에는 받을 돈을 만들지 않는다(메모로)', kp.record.notes_list)

// ⑦ 이미 있는 업체 — 빈 칸만
const had = rec({ contactName: '김한솔', contactPhone: '010-9999-0000', nextAction: '제안서 전달', nextActionDueDate: '2027-01-05' })
const f = withPasteRow(had, s.rows[0], { today: T, at: AT })
ok(f.record.contactPhone === '010-9999-0000' && f.record.contactName === '김한솔' && f.record.nextAction === '제안서 전달', '⑦ 적힌 값은 그대로', f.record.contactPhone)
ok(f.filled.includes('계약일') && f.filled.includes('받을 돈') && !f.filled.includes('전화') && !f.filled.includes('직함'), '⑦ 채운 칸만 말한다', f.filled)
const again = withPasteRow(f.record, s.rows[0], { today: T, at: AT })
ok(again.filled.length === 0, '⑦ 같은 목록을 또 넣으면 채울 것이 없다(받을 돈 · 메모 두 벌 0)', again.filled)
const p7 = planBulk(s.rows, [had, rec({ id: 'z', companyName: '다움에너지', archivedAt: AT })], T)
ok(p7.add.length === 1 && p7.dupes.length === 2 && p7.fills.length === 1 && p7.fills[0].id === 'x', '⑦ 보관한 업체는 건드리지 않는다', p7.fills)

// ⑧ 다음 할 일 — 지난 날은 약속이 되지 않는다
const n1 = put(read('업체명\t다음 할 일\t다음 방문일\n가나상사\t정책자금 서류 받기\t2027.1.7\n다라마트\t안부 전화\t2026.3.2').rows[0])
ok(n1.record.nextAction === '정책자금 서류 받기' && n1.record.nextActionDueDate === '2027-01-07', '⑧ 앞으로의 약속', n1.record.nextAction)
const n2 = put(read('업체명\t다음 할 일\t다음 방문일\n가나상사\t정책자금 서류 받기\t2027.1.7\n다라마트\t안부 전화\t2026.3.2').rows[1])
ok(n2.record.nextActionDueDate === '' && n2.record.notes_list[0]?.text.includes('안부 전화'), '⑧ 지난 날은 메모로', n2.record.notes_list)

// ⑨ 옮긴 뒤 지금 챙길 것
const look = firstLook([h.record, d.record, t3.record, put(read('상호\t계약일\t만기일\t연락처\n가나상사\t2026.1.11\t2027.1.10\t010-1111-2222').rows[0]).record], T)
ok(look.find((l) => l.key === 'renewal')?.items.map((x) => x.text).join() === '가나상사 1/10', '⑨ 곧 끝나는 계약', look)
ok(look.find((l) => l.key === 'due')?.items.map((x) => x.text).join() === '한솔테크(주) 1/15', '⑨ 한 달 안에 받을 돈', look)
ok(look.find((l) => l.key === 'ended')?.items.map((x) => x.text).join() === '다움에너지', '⑨ 끝나는 날이 한참 지난 곳', look)
ok(look.find((l) => l.key === 'nophone')?.items.map((x) => x.text).join() === '셋째산업', '⑨ 전화번호가 없는 곳', look)
ok(firstLook([rec({ contactPhone: '010-1' })], T).length === 0, '⑨ 챙길 것이 없으면 빈 목록')

// ⑩ 내려받은 파일을 다시 넣어도 같은 값
const csv = clientsCsv([{ ...h.record, workspaceId: 'w' }]).csv
const b = read(csv)
const br = put(b.rows[0])
ok(b.rows.length === 1 && br.record.contract.signedAt === '2026-03-02' && br.record.contract.endsAt === '2027-03-01' && br.record.contactName === h.record.contactName && br.record.representativeName === '김한솔', '⑩ 내려받기 → 다시 넣기', { cols: b.guess.columns, c: br.record.contract, n: br.record.contactName })


/* ------------------------------------------------------------------ */
/* ⑪ 독립 검토에서 나온 목록 — 비밀 · 중복 · 돈 · 구분 · 제목 · 사람              */
/* ------------------------------------------------------------------ */
const all = (r: PasteRow) => JSON.stringify([r, put(r).record])
{
  // 비밀번호 — 어떤 칸 · 어떤 꼴이어도
  for (const [head, cell, leak] of [
    ['홈택스 PW', 'gana!2345', 'gana'], ['홈택스 ID/PW', 'gana01 / gana!2345', '2345'], ['홈택스', 'gana01 / gana!2345', '2345'], ['로그인 정보', 'gana01, gana!2345', '2345'],
    ['비고', '홈택스 비번은 gana!2345', 'gana'], ['비고', '비밀번호 → 98765', '98765'], ['비고', '암호(국민은행) qwer1234!', 'qwer'], ['비고', '비번: 1234 / 5678', '5678'],
    ['비고', '비밀번호가 1234로 바뀜', '1234'], ['비고', 'password is abc', 'abc'], ['비고', '홈택스 ID: gana01 PW: gana!2345', '2345'], ['업종', '제조 비번 9876', '9876'], ['주소', '서울 강남구 비번 9876', '9876'], ['다음할일', '비번 9876 확인', '9876'],
  ] as const) {
    const r = read(`회사명\t${head}\n가나상사\t${cell}\n다라상사\t\n마바상사\t`).rows[0]
    ok(!!r && !all(r).includes(leak), `⑪-1 비밀번호 0 — ${head}: ${cell}`, r?.more.memo)
  }
  ok(['홈택스 PW', '홈택스 ID/PW', '비밀번호', 'P/W', 'OTP', '주민번호', '외국인등록번호'].every(isSecretHead) && !['암호화폐', 'Phone', '여권', '홈택스'].some(isSecretHead), '⑪-1 비밀 칸 제목')
  ok(scrubCell('수임 완료', '홈택스') === '수임 완료' && scrubSecrets('암호화폐 투자 관심') === '암호화폐 투자 관심', '⑪-24 비밀이 아닌 말은 그대로')
  // 주민등록번호 — 메모 밖 칸에도
  for (const n of ['650301-1234567', '19650301-1234567', '650301.1234567', '650301/1234567', '65.03.01-1234567', '650301－1234567', '650301‐1234567', '650301 1234567', '6503011234567', '650301-1******'])
    for (const head of ['대표자', '담당자', '업종', '주소', '비고', '연락처', '구분'])
      ok(!/650301|65\.03|1234567|1\*{6}/.test(all(read(`회사명\t${head}\n가나상사\t김가나(${n})\n다라상사\t\n마바상사\t`).rows[0])), `⑪-2 주민등록번호 0 — ${head}: ${n}`, read(`회사명\t${head}\n가나상사\t김가나(${n})`).rows[0])
  ok(read('회사명\t대표자\t전화\n가나상사\t김가나(650301-1234567)\t010-1111-2222\n다라상사\t이다라\t010-1111-3333').rows[0].more.representativeName === '김가나', '⑪-2 이름은 남긴다')
  // 법인등록번호는 제자리로
  const corp = put(read('회사명\t법인등록번호\n가나상사\t110111-0006246\n다라상사\t110111-9999999\n마바상사\t').rows[0]).record
  ok(corp.corporateNumber === '110111-0006246' || corp.factValues?.corporateNumber === '110111-0006246' || JSON.stringify(corp.notes_list).includes('110111-0006246'), '⑪-12 법인등록번호가 사라지지 않는다', [corp.corporateNumber, corp.notes_list])
}
{
  // ⑪-6 이미 받은 돈
  const again6 = read('회사명\t계약일\t잔금\t잔금일\n가나상사\t2026.3.2\t1,650,000\t2027.1.15')
  const first = put(again6.rows[0]).record
  const paid = { ...first, fees: first.fees.map((f) => ({ ...f, receivedAt: '2026-12-20' })) }
  const part = { ...first, fees: first.fees.map((f) => ({ ...f, amount: 1000000 })) }
  const fill = (r: ClientOpsRecord, row: PasteRow) => withPasteRow(r, row, { today: T, at: AT }).record
  ok(fill(paid, again6.rows[0]).fees.length === 1, '⑪-6 받은 잔금이 미수로 되살아나지 않는다')
  ok(fill(part, again6.rows[0]).fees.length === 1, '⑪-6 고친 금액 옆에 하나 더 생기지 않는다', fill(part, again6.rows[0]).notes_list.map((n) => n.text))
  const two = rec({ fees: [{ ...first.fees[0], id: 'a', amount: 3000000 }, { ...first.fees[0], id: 'b', amount: 2000000 }] })
  const sum = fill(two, read('회사명\t미수금\n한솔테크(주)\t5,000,000').rows[0])
  ok(sum.fees.length === 2 && sum.notes_list.length === 0, '⑪-6 합계로 적힌 미수금은 더하지 않는다', sum.fees.map((f) => f.amount))
  const done = put(read('회사명\t잔금\t입금여부\t입금예정일\n가나상사\t1,000,000\tO\t2026.5.1\n다라상사\t2,000,000\tX\t2027.1.5').rows[0])
  ok(done.record.fees.length === 0 && done.record.notes_list[0].text.includes('잔금: 1,000,000원'), '⑪-6 입금여부 O 는 받을 돈이 아니다', done.record.notes_list)
  ok(put(read('회사명\t잔금\t입금여부\n가나상사\t1,000,000\tO\n다라상사\t2,000,000\tX').rows[1]).record.fees.length === 1, '⑪-6 입금여부 X 는 받을 돈')
  ok(put(read('회사명\t잔금\t입금일\n가나상사\t1,000,000\t2026.5.1\n다라상사\t2,000,000\t').rows[0]).record.fees.length === 0 && put(read('회사명\t잔금\t입금일\n가나상사\t1,000,000\t2027.5.1\n다라상사\t2,000,000\t').rows[0]).record.fees[0]?.dueDate === '2027-05-01', '⑪-6 입금일이 지났으면 받은 것 · 앞날이면 받을 날')
  const blank = { ...first, fees: first.fees.map((f) => ({ ...f, dueDate: '' })) }
  ok(fill(blank, again6.rows[0]).fees[0].dueDate === '2027-01-15', '⑪-20 날짜 없던 미수금에 받을 날을 채운다')
}
{
  // ⑪-7 구분
  for (const w of ['계약취소', '계약파기', '계약불발', '계약 안 함', '계약보류', '무계약', '미진행', '진행중단', '관리중단', '거래중지', '보류', '심사 예정', 'VIP']) ok(rowKindOf(w) === '', `⑪-7 '${w}' 은 정하지 않는다`, rowKindOf(w))
  for (const w of ['만료예정', '종료예정', '만료임박', '해지예정', '해지방어', '재계약예정', '갱신예정', '재계약 완료']) ok(rowKindOf(w) === 'contract', `⑪-7 '${w}' 은 아직 계약 고객`, rowKindOf(w))
  const st = read('회사명\t진행상황\t계약일\t잔금\n가나상사\t계약중\t2026.3.2\t500,000\n다라상사\t서류 검토중\t2026.4.2\t700,000\n마바상사\t검토중\t2026.5.2\t\n사아상사\t계약완료\t2026.6.2\t')
  ok(st.rows.map((r) => kindOfRow(r, 'contract')).join() === 'contract,contract,contract,contract' && st.rows[1].more.memo.includes('진행상황: 서류 검토중'), '⑪-7 진행상황의 검토중은 계약 전이 아니다', st.rows.map((r) => [r.more.kind, r.more.memo]))
}
{
  // ⑪-8 돈의 단위
  same([[tableWon('5백', 10000), null, '5백'], [tableWon('1천2백', 10000), null, '1천2백'], [tableWon('3천', 1), null, '3천'], [tableWon('1억5', 1), null, '1억5'], [tableWon('330', 1), null, '330원'], [tableWon('1억 5천', 0), 150000000, '1억 5천'], [tableWon('3백만', 0), 3000000, '3백만']])
  const mis = read('회사명\t잔금(만원)\n가나상사\t1,650,000\n다라상사\t2,200,000')
  ok(mis.rows.every((r) => r.more.unpaid === null) && unitAt(mis.cells, mis.guess, 1) === 0, "⑪-8 '(만원)' 인데 숫자가 원이면 묻는다", mis.rows[0].more)
  ok(read('회사명\t잔금(만원)\n가나상사\t1,650,000\n다라상사\t2,200,000', { 1: 1 }).rows[0].more.unpaid === 1650000, '⑪-8 원을 고르면')
  const k1 = read('2026년 거래처 현황\t\t\n(단위: 천원)\t\t\n회사명\t대표자\t매출액\n가나상사\t김가나\t1,250,000\n다라상사\t이다라\t980,000')
  ok(k1.rows.length === 2 && k1.rows[0].more.revenue === 1250000000 && rowGist(k1.rows[0]).includes('매출 1,250,000,000원'), '⑪-8 표 위의 단위 · 매출도 미리 보기에', k1.rows[0].more)
}
{
  // ⑪-9 제목 줄이 없는 목록
  for (const [name, t] of [
    ['계약', '가나상사\t김가나\t계약\n다라상사\t이다라\t계약\n마바상사\t최마바\t가망'],
    ['서비스', '가나상사\t서비스\t010-1111-2222\n다라상사\t도매\t010-1111-3333\n마바상사\t기타\t010-1111-4444'],
    ['기타', '가나상사\t기타\n다라상사\t제조\n마바상사\t기타'],
  ] as const) ok(read(t).rows.map((r) => r.companyName).join() === '가나상사,다라상사,마바상사', `⑪-9 첫 업체가 사라지지 않는다 — ${name}`, read(t).rows.map((r) => r.companyName))
  ok(read('가나상사\t김가나\t계약\n다라상사\t이다라\t서비스\n회사명산업\t최마바\t기타').rows.length === 3, '⑪-9 자료 줄을 제목 위 줄로 버리지 않는다')
  // ⑪-21 붙여넣은 표 위의 제목
  const titled = read('2026년 거래처 목록\t\t\n작성일 2026.12.1\t\t\n회사명\t대표자\t계약일\n가나상사\t김가나\t2026.3.2\n다라상사\t이다라\t2026.4.2')
  ok(titled.rows.map((r) => r.companyName).join() === '가나상사,다라상사' && titled.rows[0].more.signedAt === '2026-03-02', '⑪-21 붙여넣은 표 위의 제목 줄', titled.rows)
  ok(read('기본 정보\t\t계약\t\n회사명\t대표자\t계약일\t잔금\n가나상사\t김가나\t2026.3.2\t500,000\n다라상사\t이다라\t2026.4.2\t600,000').rows.length === 2, '⑪-21 두 줄짜리 제목')
  ok(read('회사명\t비고\n가나상사\t"A급 고객\n다라상사\t보통\n마바상사\t\n사아상사\t"큰 따옴표, 안"').rows.length === 4, '⑪-27 닫히지 않은 따옴표')
}
{
  // ⑪-10 이름 · 전화
  const st = read('회사명\t담당\t연락처\n가나상사\t박서연\t010-1111-2222\n다라상사\t박서연\t010-1111-3333\n마바상사\t박서연\t010-1111-4444')
  ok(st.rows.every((r) => r.contactName === '' && r.more.memo.includes('담당: 박서연')), '⑪-10 우리 직원은 대표님이 되지 않는다', st.rows[0])
  const small = read('회사명\t담당\n가나상사\t박서연\n다라상사\t박서연\n마바상사\t이도현\n사아상사\t이도현')
  const dup = read(`회사명\t담당자\n${Array.from({ length: 40 }, (_, i) => `가나${i}상사\t${i < 3 ? '김대리' : `박${'가나다라마바사아'[i % 8]}${'자차카타파하'[Math.floor(i / 8)]}`}`).join('\n')}`)
  ok(dup.rows[5].contactName !== '', '⑪-10 마흔 곳에서 세 번 겹친 이름은 우리 직원이 아니다', dup.rows[5])
  ok(small.rows.every((r) => r.contactName === ''), '⑪-10 두 곳씩 맡은 작은 목록도', small.rows.map((r) => r.contactName))
  for (const c of [['법인', '개인', '법인'], ['서울', '부산', '대구'], ['정상', '휴업', '정상'], ['배송', '청소', '세탁'], ['제조업', '도매업', '건설업']]) {
    const t = ['가나상사', '다라상사', '마바상사'].map((n, i) => `${n}\t${c[i]}`).join('\n')
    ok(read(t).rows.every((r) => r.contactName === '') && read(`회사명\t형태\n${t}`).rows.every((r) => r.contactName === ''), `⑪-10 '${c[0]}' 는 이름이 아니다`, read(t).rows.map((r) => r.contactName))
  }
  ok(read('가나상사\t김가나\t010-1111-2222\n다라상사\t이다라\t010-1111-3333').rows[0].contactName === '김가나', '⑪-10 제목 없는 목록의 이름은 그대로 읽는다')
  const ph = read('회사명\t대표자\t대표 연락처\t담당자\t담당자 연락처\n가나상사\t김가나\t010-1111-1111\t박과장\t010-2222-2222\n다라상사\t이다라\t010-3333-3333\t\t010-4444-4444')
  ok(ph.rows[0].contactPhone === '010-2222-2222' && ph.rows[0].more.memo.join().includes('010-1111-1111'), '⑪-10 담당자에게는 담당자 전화', ph.rows[0])
  ok(ph.rows[1].contactName === '이다라' && ph.rows[1].contactPhone === '010-3333-3333' && ph.rows[1].more.memo.join().includes('010-4444-4444'), '⑪-10 담당자가 없으면 대표 이름 · 대표 전화', ph.rows[1])
  const keep = withPasteRow(rec({ contactName: '박지은' }), read('회사명\t대표자\t전화\n한솔테크(주)\t이다움\t010-9999-9999\n다라상사\t이다라\t010-1111-3333').rows[0], { today: T, at: AT }).record
  ok(keep.contactPhone === '' && keep.representativeName === '이다움' && keep.notes_list[0].text.includes('이다움 전화: 010-9999-9999'), '⑪-10 다른 사람의 번호를 담당자에게 넣지 않는다', [keep.contactPhone, keep.notes_list])
  same([[readPerson('변경예정').name, '', '변경예정'], [readPerson('공석').name, '', '공석'], [readPerson('홍길동→김철수').name, '', '바뀜'], [readPerson('홍길동 외 1명').name, '홍길동', '외 1명'], [readPerson('김민수부장'), { name: '김민수', title: '부장', rest: false }, '붙은 직함'], [readPerson('남궁 민수').name, '남궁 민수', '띄어 쓴 이름']])
  const pv = read('회사명\t대표자\n가나상사\t변경예정\n다라상사\t이다라')
  ok(pv.rows[0].contactName === '' && pv.rows[0].more.memo.join() === '대표자: 변경예정', '⑪-26 이름이 아닌 말은 메모로', pv.rows[0])
  const tel = read('회사명\t전화\t휴대폰\n가나상사\t02-555-1234\t010-1111-2222\n다라상사\t031-555-1234\t010-1111-3333')
  ok(tel.rows[0].contactPhone === '010-1111-2222' && tel.rows[0].more.companyPhone === '02-555-1234', '⑪-26 휴대폰이 연락처 · 유선은 회사 전화', tel.rows[0])
  ok(read('회사명\t2024년 매출(만원)\t2025년 매출(만원)\n가나상사\t50000\t70000\n다라상사\t30000\t40000').rows[0].more.revenue === 700000000, '⑪-26 최근 해의 매출', read('회사명\t2024년 매출(만원)\t2025년 매출(만원)\n가나상사\t50000\t70000\n다라상사\t30000\t40000').rows[0].more)
}
{
  // ⑪-11 회사 이름 칸
  const g1 = read('고객명\t회사명\n홍길동\t한솔테크\n이다움\t다움에너지')
  ok(g1.rows.map((r) => r.companyName).join() === '한솔테크,다움에너지' && g1.rows[0].contactName === '홍길동', '⑪-11 고객명 옆에 회사명이 있으면 회사명', g1.rows[0])
  ok(read('거래처(코드)\t거래처명\nA001\t한솔테크\nA002\t다움에너지').rows[0].companyName === '한솔테크', '⑪-11 코드 칸은 회사 이름이 아니다')
  ok(read('고객명\t연락처\n한솔테크\t010-1111-2222\n다움에너지\t010-1111-3333').rows[0].companyName === '한솔테크', '⑪-11 고객명 하나뿐이면 그것')
}
{
  // ⑪-13 같은 이름의 다른 회사
  const mine = [rec({ id: 'd', companyName: '다움', representativeName: '이다움', contactPhone: '010-1111-2222' })]
  const other = read('회사명\t대표자\t주소\t사업자번호\t미수금\n다움\t박철수\t부산 해운대구\t123-45-67890\t3,000,000\n라온\t최라온\t서울\t\t')
  const p13 = planBulk(other.rows, mine, T)
  ok(p13.unsure.length === 1 && p13.fills.length === 0 && p13.add.length === 1, '⑪-13 대표가 다르면 채우지 않는다', p13)
  ok(planBulk(other.rows, mine, T, { asNew: true }).add.length === 2, '⑪-13 다른 회사로 등록하기를 켜면 새 업체로')
  ok(planBulk(read('회사명\t대표자\t사업자번호\n다움\t이다움\t123-45-67890\n라온\t최라온\t').rows, mine, T).fills.length === 1 && planBulk(read('회사명\n다움\n라온').rows, mine, T).dupes.length === 1, '⑪-13 대표가 같거나 견줄 것이 없으면 같은 업체')
  // ⑪-15 한 회사가 두 줄
  const two = read('회사명\t진행업무\t잔금\n가나상사\t정책자금\t1,000,000\n다라상사\t세무기장\t500,000\n가나상사\t벤처인증\t2,000,000\n다라상사\t세무기장\t500,000')
  const p15 = planBulk(two.rows, [], T)
  const r15 = p15.add.map((r) => fillFromRows(rec({ companyName: r.companyName, status: 'active' }), r, p15.joins.get(r.line), { today: T, at: AT, created: true }).record)
  ok(p15.add.length === 2 && r15[0].fees.map((f) => f.amount).sort().join() === '1000000,2000000' && r15[1].fees.length === 1, '⑪-15 둘째 계약의 잔금까지 · 되풀이된 줄은 한 번', r15.map((r) => r.fees.map((f) => f.amount)))
  ok(planWorks(p15, 'contract').map((w) => `${w.name}${w.count}`).join() === '벤처인증1,세무기장1,정책자금1', '⑪-15 둘째 줄의 업무도 고를 수 있다', planWorks(p15, 'contract'))
  const re = planBulk(two.rows, r15.map((r, i) => ({ ...r, id: `r${i}` })), T)
  ok(re.add.length === 0 && re.fills.length === 0, '⑪-15 같은 목록을 또 넣어도 변화 0', re.fills)
  ok(r15[0].activity.length === 1 && r15[0].activity[0].text === MOVED_IN_TEXT, '⑪-23 옮긴 업체의 활동 기록은 한 줄', r15[0].activity.map((a) => a.text))
  ok(!buildDecisions(r15[0], T, []).some((d) => d.id.startsWith('next:empty')), "⑪-23 계약일 없이 잔금만 있어도 첫날 '다음 할 일' 을 묻지 않는다")
}
{
  // ⑪-14 합계 · 안내 줄
  const t14 = read(`회사명\t대표자\t잔금\n가나상사\t김가나\t3,000,000\n${['합 계', '소 계', '총 계', '합계(원)', '[합 계]', '총계(1개사)', '※ 잔금은 VAT 별도', '작성자: 홍길동', '* 참고'].map((x) => `${x}\t\t3,000,000`).join('\n')}`)
  ok(t14.rows.length === 1 && t14.noName === 9, '⑪-14 합계 · 안내 줄은 업체가 아니다', t14.rows.map((r) => r.companyName))
  // ⑪-17 날짜
  same([[tableDate('201203', 2000, 2026), '', '201203'], [tableDate('200512', 2000, 2026), '', '200512'], [tableDate('2062.3.1', 2010, 2028), '', '2062'], [tableDate('55.3.1', 2010, 2028), '', '55년'], [tableDate('1998.3.1', 2000, 2026), '1998-03-01', '설립일 1998'], [tableDate('21.12.3', 2010, 2028), '2021-12-03', '21.12.3'], [tableDate('211203', 2010, 2028), '2021-12-03', '211203']])
  ok(read('회사명\t설립일\n가나상사\t201203\n다라상사\t2015.3.2').rows[0].more.memo.join() === '설립일: 201203', '⑪-17 모르는 날은 적힌 그대로 메모')
  // ⑪-18 안 하기로 한 업무
  for (const w of ['정책자금 거절', '정책자금 탈락', '벤처인증 불가', '벤처인증 X', '정책자금 문의', '벤처 미진행', '정책자금, 벤처인증 보류']) {
    const r = read(`회사명\t진행업무\n가나상사\t${w}\n다라상사\t세무기장`).rows[0]
    ok(r.more.works.length === 0 && r.more.memo.join() === `진행업무: ${w}`, `⑪-18 '${w}' 은 시작하지 않고 적힌 그대로`, r.more)
  }
  // ⑪-19 긴 메모
  const long = put(read(`회사명\t비고\t상담이력\t회의록\n가나상사\t${'가'.repeat(1500)}\t${'나'.repeat(1500)}\t${'다'.repeat(2500)}\n다라상사\t\t\t`).rows[0]).record
  const joined = long.notes_list.map((n) => n.text).join('')
  ok([...'가나다'].map((c) => joined.split(c).length - 1).join() === '1500,1500,2500' && long.notes_list.every((n) => n.text.length <= 2000), '⑪-19 긴 메모는 나눠서 모두', long.notes_list.map((n) => n.text.length))
  const longNext = put(read(`회사명\t다음할일\t다음일정\t업종\n가나상사\t${'할'.repeat(150)}\t2027.1.9\t${'업'.repeat(60)}\n다라상사\t\t\t`).rows[0]).record
  ok(longNext.nextAction.length === 120 && longNext.notes_list[0].text.includes('할'.repeat(150)) && longNext.notes_list[0].text.includes('업'.repeat(60)), '⑪-19 넘친 글은 메모에도')
  // ⑪-20 서로 다른 값
  const mix = put(read('회사명\t계약일\t계약기간\t만료일\n가나상사\t2024.3.1\t2026.3.1~2027.2.28\t2027.3.31\n다라상사\t2025.3.1\t1년\t').rows[0]).record
  ok(mix.contract.signedAt === '2024-03-01' && mix.contract.endsAt === '2027-03-31' && mix.notes_list[0].text.includes('2026.3.1~2027.2.28'), '⑪-20 어긋난 계약기간은 메모에', mix.notes_list)
  const left = withPasteRow(rec({ status: 'active' }), read('회사명\t구분\n한솔테크(주)\t해지\n다라상사\t계약중').rows[0], { today: T, at: AT }).record
  ok(left.status === 'active' && left.notes_list[0].text.includes('목록에 적힌 구분: 끝난 고객'), '⑪-20 이미 있는 업체의 해지는 메모로 알린다', left.notes_list)
  // ⑪-22 전화 · 번호
  same([[tidyPhone('212345678'), '02-1234-5678', '02'], [tidyPhone('311234567'), '031-123-4567', '031'], [tidyPhone('1.01235E+09'), '', '엑셀 지수'], [tidyPhone('010-1234-567'), '', '한 자리 모자람'], [tidyPhone('010-1234-5678'), '010-1234-5678', '휴대폰'], [tidyPhone('1588-1234'), '1588-1234', '대표번호'], [tidyPhone('+82 10-1234-5678'), '010-1234-5678', '국제 표기'], [tidyBizNo('010-1234-567'), '', '사업자번호 칸의 전화'], [tidyBizNo('2208162517'), '220-81-62517', '붙여 쓴 번호']])
  const ph2 = read('회사명\t연락처\n가나상사\t010-1234-567\n다라상사\t010-1111-2222 / 02-333-4444').rows
  ok(ph2[0].contactPhone === '' && ph2[0].more.memo.join() === '연락처: 010-1234-567' && ph2[1].contactPhone === '010-1111-2222' && ph2[1].more.memo.join().includes('02-333-4444'), '⑪-22 깨진 번호는 메모로 · 둘이면 앞의 것', ph2.map((r) => [r.contactPhone, r.more.memo]))
  // ⑪-25 뜻이 있는 '없음'
  ok(read('회사명\t체납여부\t비고\n가나상사\t없음\t없음\n다라상사\t있음\t').rows[0].more.memo.join() === '체납여부: 없음', "⑪-25 '체납여부: 없음' 은 남기고 '비고: 없음' 은 비운다")
}

// ⑫ 우리가 내려준 목록은 상태 셋 모두 그대로 — 다시 넣어도 채울 것 0
{
  const mine = (['active', 'waiting', 'completed'] as const).map((status, i) => rec({ id: `s${i}`, companyName: `상태${i}상사`, status, contactName: ['김가나', '박다라', '최마바'][i], contactPhone: `010-1111-222${i}`, nextAction: '전화', nextActionDueDate: '2027-01-05', contract: { ...rec().contract, signedAt: status === 'waiting' ? '' : '2026-03-02' } }))
  const back = read(clientsCsv(mine).csv)
  const p = planBulk(back.rows, mine, T)
  ok(back.rows.map((r) => r.more.kind).sort().join() === 'closed,contract,prospect' && p.add.length === 0 && p.fills.length === 0, '⑫ 내려받은 목록을 다시 넣어도 변화 0', p.fills.map((f) => [f.existing, f.filled, f.row.more.memo, withPasteRow(mine.find((m) => m.id === f.id) as ClientOpsRecord, f.row, { today: T, at: AT }).record.notes_list.map((n) => n.text)]))
}

// ⑬ 두 번째 독립 검토에서 짚은 것
{
  // ⑬-1 날짜 옆 금액은 주민등록번호가 아니다 · 진짜 번호는 어떤 꼴이든 뺀다
  for (const keep of ['2026-11-30 3300000 입금', '25.03.01 1100000원', '250301 1650000', '241130-3300000 입금', 'P-250301-1234567', '계좌 110-234-567890', '벤처 pass', 'PASS 인증 필요', '비밀번호 변경 후 재무제표 요청', '거래처 비번 분실', '암호화폐 결제'])
    ok(scrubSecrets(keep) === keep, `⑬-1 그대로 둔다 — ${keep}`, scrubSecrets(keep))
  for (const [bad, word] of [['650301-1234567', '1234567'], ['650301 1234567', '1234567'], ['650301:1234567', '1234567'], ['(650301)1234567', '1234567'], ['650301-1234-567', '1234'], ['1965-03-01 1234567', '1234567'], ['주민 250301 3300001', '3300001'], ['250301-3******', '3***'], ['홈택스 dara01/dara!2345', 'dara'], ['비 번 1234', '1234'], ['ｐｗ 1234', '1234'], ['비번 1234 대표 010-1234-5678', '1234 대'], ['pass gana2345', 'gana2345']])
    ok(!scrubSecrets(bad).includes(word), `⑬-1 뺀다 — ${bad}`, scrubSecrets(bad))
  ok(scrubSecrets('비번 1234 대표 010-1234-5678').endsWith('대표 010-1234-5678'), '⑬-1 비밀번호 뒤의 전화는 남긴다')
  same([[scrubCell('ISO9001', '인증서'), 'ISO9001', '⑬-1 인증서 칸'], [scrubCell('C-1023', '거래처ID'), 'C-1023', '⑬-1 거래처ID'], [isSecretHead('주민세'), false, '⑬-1 주민세'], [scrubCell('gana01/gana!23', '국세청'), '(계정 정보는 넣지 않음)', '⑬-1 국세청 칸의 계정']])
  const s1 = read('회사명\t비고\n가나상사\t650301-1234567 비번 1234\n다라상사\t방문')
  ok(s1.secrets === 1, '⑬-1 몇 칸에서 뺐는지 센다', s1.secrets)
}
{
  // ⑬-2 제목 줄 — 자료에 같은 말이 또 나와도 · 되풀이 · 아래 다른 표
  const a = read('업체명\t계약\t비고\n가나상사\t계약\t방문\n다라상사\t미계약\t비고')
  ok(a.guess.header && a.rows.map((r) => r.more.kind).join() === 'contract,prospect', "⑬-2 '계약' 칸의 자료가 '계약 · 미계약' 이어도 제목 줄", [a.guess.columns, a.rows.map((r) => r.companyName)])
  ok(!read('가나상사\t대표\t계약\n다라상사\t이사\t계약\n마바상사\t대표\t미계약').guess.header, '⑬-2 업체 줄을 제목으로 보지 않는다')
  const b = read('업체명\t대표\t연락처\n가나상사\t김가나\t010-1111-2222\n업체명\t대표\t연락처\n다라상사\t이다라\t010-1111-3333')
  ok(b.rows.map((r) => r.companyName).join() === '가나상사,다라상사' && b.noName === 0, '⑬-2 되풀이된 제목 줄은 업체가 아니다', b.rows.map((r) => r.companyName))
  const t = readTable('업체명\t대표\t연락처\n가나상사\t김가나\t010-1111-2222\n\t\t\n연락처\t담당자\t업체명\t비고\n010-1111-3333\t이다라\t다라상사\t새 표\n010-1111-4444\t박마바\t마바상사\t')
  ok(t.other === 2 && t.cells.length === 2, '⑬-2 칸이 다른 표가 아래에 붙어 있으면 알리고 따로', [t.other, t.cells])
  const { cells } = readTable('가나상사\t김가나\n다라상사\t이다라')
  ok(guessColumns(cells, true).header && !guessColumns(cells).header && guessColumns(readTable('업체명\t대표\n가나상사\t김가나').cells, false).header === false, '⑬-2 사람이 켜고 끈 제목 줄이 먼저')
  // ⑬-7 결재 칸 · 요약 줄
  const c = read('담당\t팀장\t대표\t\t\t\n\t\t\t\t\t\n총 업체\t2곳\t미수금\t3,000,000\t\t\n업체명\t대표자\t연락처\t계약일\t미수금\t비고\n가나상사\t김가나\t010-1111-2222\t2026.3.2\t3,000,000\t방문\n다라상사\t이다라\t010-1111-3333\t\t\t')
  ok(c.rows.map((r) => r.companyName).join() === '가나상사,다라상사' && c.rows[0].more.unpaid === 3000000 && c.rows[0].more.signedAt === '2026-03-02', '⑬-7 표 위 결재 칸 · 요약 줄', [c.cells[0], c.rows.map((r) => r.companyName)])
  // ⑬-c 두 줄짜리 제목
  const d = read('업체명\t대표\t계약\t\t비고\n\t\t시작일\t종료일\t\n가나상사\t김가나\t2026.3.1\t2027.2.28\t방문\n다라상사\t이다라\t2026.4.1\t2027.3.31\t')
  ok(d.rows.length === 2 && d.rows[0].more.signedAt === '2026-03-01' && d.rows[0].more.endsAt === '2027-02-28', "⑬-c '계약' 아래 '시작일 · 종료일'", [d.cells[0], d.guess.columns])
  ok(guessColumns(readTable('회사명 / 상호\t연락처/전화\n가나상사\t010-1111-2222').cells).columns.join() === 'companyName,contactPhone', '⑬-c 빗금 제목')
}
{
  // ⑬-3 달마다 같은 금액 — 다른 날이면 메모로 알린다(저절로 더하지 않는다)
  const base = put(read('회사명\t미수금\t입금예정일\n한솔테크(주)\t330,000\t2026.12.31\n다라상사\t330,000\t').rows[0]).record
  const later = read('회사명\t미수금\t입금예정일\n한솔테크(주)\t330,000\t2027.1.31\n다라상사\t330,000\t').rows[0]
  const got = withPasteRow(base, later, { today: T, at: AT })
  ok(got.record.fees.length === 1 && got.record.notes_list[0]?.text.includes('목록에 적힌 미수금: 330,000원 (2027-01-31)'), '⑬-3 새 달의 미수금은 메모에', got.record.notes_list.map((x) => x.text))
  ok(withPasteRow(got.record, later, { today: T, at: AT }).filled.length === 0, '⑬-3 또 넣어도 한 번')
  // ⑬-c 총 미수금은 한 번 · 보통 미수금은 줄마다
  const twice = (head: string) => {
    const r = read(`회사명\t업무\t${head}\n가나상사\t정책자금\t3,000,000\n가나상사\t벤처인증\t3,000,000\n다라상사\t\t`)
    const p = planBulk(r.rows, [], T)
    return fillFromRows(rec({ companyName: '가나상사' }), p.add[0], p.joins.get(p.add[0].line), { today: T, at: AT, created: true }).record.fees.length
  }
  ok(twice('총 미수금') === 1 && twice('미수금') === 2, "⑬-c '총 미수금' 은 줄마다 되풀이돼도 한 번", [twice('총 미수금'), twice('미수금')])
  // ⑬-4 인증 · 보증의 만료일은 계약이 아니다
  const cert = read('업체명\t대표\t인증명\t발급일\t만료일\n가나상사\t김가나\t벤처인증\t2024.3.1\t2027.2.28\n다라상사\t이다라\t이노비즈\t2024.5.1\t2027.4.30').rows[0]
  ok(!cert.more.endsAt && !cert.more.signedAt && cert.more.memo.join().includes('만료일: 2027.2.28'), '⑬-4 인증 만료일은 메모로', cert.more)
  const both = read('업체명\t만료일\t계약종료일\n가나상사\t2027.5.1\t2027.2.28\n다라상사\t\t2027.3.31').rows[0]
  ok(both.more.endsAt === '2027-02-28' && both.more.memo.join().includes('만료일: 2027.5.1'), '⑬-4 계약종료일이 먼저', both.more)
  const adv = read('업체명\t자문시작일\t자문종료일\n가나상사\t2026.3.1\t2027.2.28\n다라상사\t\t').rows[0]
  ok(adv.more.signedAt === '2026-03-01' && adv.more.endsAt === '2027-02-28', '⑬-4 자문 시작 · 종료일')
  ok(!read('업체명\t벤처 번호\t만료일\n가나상사\t제2024-01호\t2027.2.28\n다라상사\t제2024-02호\t').rows[0].more.endsAt, '⑬-4 벤처 번호 옆의 만료일')
  const who = read('회사명\t담당\t연락처\t현재상태\t잔여금액\n가나상사\t실장\t010-1111-2222\t계약중\t100만원\n다라상사\t대표\t010-1111-2223\t종료\t').rows[0]
  ok(who.contactName === '' && who.more.memo.join().includes('담당: 실장') && who.more.kind === 'contract' && who.more.unpaid === 1000000, '⑬-c 직함만 적은 담당 · 현재상태 · 잔여금액', who)
  ok(read('업체명\t계약일\t만료일\t인증서\n가나상사\t2026.3.1\t2027.2.28\tISO\n다라상사\t\t\t').rows[0].more.endsAt === '2027-02-28', '⑬-4 계약일 옆의 만료일은 계약')
}
{
  // ⑬-5 병합한 칸
  const m = read('업체명\t대표\t연락처\t업무\t잔금\n가나상사\t김가나\t010-1111-2222\t정책자금\t1,000,000\n\t\t\t벤처인증\t2,000,000\n다라상사\t이다라\t010-1111-3333\t세무기장\t\n\t박마바\t010-1111-4444\t\t')
  const pm = planBulk(m.rows, [], T)
  const one = fillFromRows(rec({ companyName: '가나상사' }), pm.add[0], pm.joins.get(pm.add[0].line), { today: T, at: AT, created: true }).record
  ok(pm.add.length === 2 && one.fees.map((f) => f.amount).sort().join() === '1000000,2000000', '⑬-5 회사 이름을 병합한 표의 둘째 줄', [m.rows.map((r) => r.companyName), one.fees.map((f) => f.amount)])
  ok(m.noName === 1 && m.left.join().includes('박마바 · 010-1111-4444'), '⑬-5 사람이 적힌 이름 없는 줄은 붙이지 않고 보여 준다', m.left)
  const k = read('구분\t업체명\t대표\n계약\t가나상사\t김가나\n\t다라상사\t이다라\n\t마바상사\t박마바\n잠재\t사아상사\t최사아\n\t자차상사\t정자차')
  ok(k.rows.map((r) => r.more.kind).join() === 'contract,contract,contract,prospect,prospect', '⑬-5 구분 칸을 병합한 표', k.rows.map((r) => r.more.kind))
  ok(read('구분\t업체명\n계약\t가나상사\n\t다라상사\n계약\t마바상사\n잠재\t사아상사').rows[1].more.kind === '', '⑬-5 그냥 빈 칸은 이어 읽지 않는다')
  // ⑬-6 합계 · 구역 줄
  const x = read(`순번\t업체명\t대표\t연락처\t미수금\n< 계약 고객 >\t\t\t\t\n1\t가나상사\t김가나\t010-1111-2222\t3,000,000\n${['합계\t\t\t\t3,000,000', '\t합계 금액\t\t\t3,000,000', '\t전체 합계\t\t\t1', '\t총 미수금\t\t\t3,000,000', '\t2026년 합계\t\t\t3', '\t1월 소계\t\t\t3', '\t[ㄱ]\t\t\t', '\tㅈ\t\t\t', '\t3월\t\t\t', '\t서울지역\t\t\t', '\t< 잠재 고객 >\t\t\t'].join('\n')}\n2\t다라상사\t이다라\t010-1111-3333\t\n\t이하 여백\t\t\t\n비고) VAT 별도\t\t\t\t\n(단위: 원)\t\t\t\t`)
  ok(x.rows.map((r) => r.companyName).join() === '가나상사,다라상사' && x.rows.map((r) => r.more.kind).join() === 'contract,prospect' && x.left.length === 15, '⑬-6 합계 · 구역 줄은 업체가 아니고, 구역 이름이 구분이 된다', [x.rows.map((r) => [r.companyName, r.more.kind]), x.left.length])
  ok(read('업체명\t대표\t비고\n합계상사\t김가나\t\n총각네식당\t이다라\t\n3월의정원\t박마바\t\n(주)서울\t최사아\t').rows.length === 4, '⑬-6 비슷한 회사 이름은 그대로')
  // ⑬-8 우리 담당인지는 업체 수로
  const s8 = read('업체명\t담당자\t업무\n가나상사\t김하나\t정책자금\n가나상사\t김하나\t벤처인증\n다라상사\t이두리\t세무기장\n마바상사\t박세나\t특허')
  ok(s8.rows[0].contactName === '김하나', '⑬-8 한 업체가 두 줄이어도 고객사 담당자다', s8.rows[0])
}
{
  // ⑬-10 200곳은 새로 등록할 곳만
  const rows = read(`업체명\t대표\n${Array.from({ length: 230 }, (_, i) => `업체${i + 1}상사\t`).join('\n')}`).rows
  const had = rows.slice(0, 200).map((r, i) => rec({ id: `h${i}`, companyName: r.companyName }))
  const p10 = planBulk(rows, had, T)
  ok(p10.add.length === 30 && p10.later === 0 && planBulk(rows, [], T).later === 30, '⑬-10 이미 있는 200곳 뒤의 30곳도 넣는다', [p10.add.length, p10.later])
  // ⑬-c 끝낸 약속은 되살리지 않는다 · 이어 쓴 비고는 새 글만
  const n1 = read('회사명\t다음할일\t다음일정\t비고\n한솔테크(주)\t서류 받기\t2027.1.9\t격주 방문 중\n다라상사\t\t\t').rows[0]
  const first = put(n1).record
  const again = withPasteRow({ ...first, nextAction: '', nextActionDueDate: '' }, n1, { today: T, at: AT })
  ok(first.nextAction === '서류 받기' && again.filled.length === 0 && again.record.nextAction === '', '⑬-c 끝낸 다음 할 일을 다시 살리지 않는다', again.filled)
  const n2 = read('회사명\t다음할일\t다음일정\t비고\n한솔테크(주)\t서류 받기\t2027.1.9\t격주 방문 중, 1월부터 매주\n다라상사\t\t\t').rows[0]
  ok(withPasteRow(first, n2, { today: T, at: AT }).record.notes_list[0].text === '1월부터 매주', '⑬-c 이어 쓴 비고는 새 글만', withPasteRow(first, n2, { today: T, at: AT }).record.notes_list.map((x) => x.text))
}

console.log(`${pass} passed, ${fail} failed`)
if (fail > 0) process.exitCode = 1
