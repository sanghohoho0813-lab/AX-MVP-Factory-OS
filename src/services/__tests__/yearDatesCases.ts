/** D-1084 1년 일정표 — 해마다 돌아오는 날 · 실제 접수일 · 문턱 · 고객 말 */
import { normalizeClientOps } from '../clientOpsService'
import type { Insight } from '../clientInsights'
import { buildYearPlan, yearPlanKakao, yearTodoChoices, type YearPlan } from '../yearPlan'
import { legalDay, yearDatesOf } from '../yearDates'

type Check = (name: string, ok: boolean, got?: unknown) => void

const T = '2027-01-01'
const ins = (key: string, label: string, extra: Partial<Insight> = {}): Insight => ({ key, label, tone: 'maybe', headline: '', detail: '', missing: [], openPath: `/tools/${key}`, openLabel: '', action: null, ...extra }) as Insight
const fund = ins('policy-funding', '정책자금', { tone: 'good', action: '정책자금 상담 — 중진공 쪽으로 준비' })
const all = (p: YearPlan) => p.months.flatMap((m) => m.items)
const line = (p: YearPlan) => all(p).map((x) => `${x.month.slice(5)}|${x.date.slice(5)}|${x.title}`)

export function runYearDates(check: Check) {
  const corp = (over: Record<string, unknown> = {}) =>
    normalizeClientOps({ id: 'yd1', companyName: '한빛정밀(주)', status: 'active', corporateNumber: '110111-1234567', businessAddress: '경기도 파주시 문산읍 1', industry: '제조업', businessCategory: '제조업', businessItem: '정밀가공', establishedAt: '2020-03-02', employeeCount: '12명', ...over } as never)
  const indiv = (over: Record<string, unknown> = {}) =>
    normalizeClientOps({ id: 'yd2', companyName: '새봄상회', status: 'active', businessNumber: '123-01-67890', businessType: 'individual', businessAddress: '서울특별시 마포구 월드컵로 1', industry: '도소매업', establishedAt: '2021-05-01', ...over } as never)

  check('YD1 쉬는 날이면 다음 날 — 4/25(일) → 26 · 7/25(일) → 26 · 설 연휴 뒤 · 평일은 그대로', legalDay('2027-04-25') === '2027-04-26' && legalDay('2027-07-25') === '2027-07-26' && legalDay('2027-01-25') === '2027-01-25' && legalDay('2027-02-07') === '2027-02-10', [legalDay('2027-04-25'), legalDay('2027-07-25'), legalDay('2027-02-07')])

  const p = buildYearPlan(corp(), [], [], T)
  const l = line(p)
  check('YD2 법인: 부가세 네 번 · 법인세 3/31 · 중간예납 8/31 · 총회 3월 · 새 재무제표 4월 · 결산 전 11월',
    ['01|01-25|부가세 신고', '03|03-31|법인세 신고', '04|04-26|부가세 예정신고', '07|07-26|부가세 신고', '08|08-31|법인세 중간예납', '10|10-25|부가세 예정신고'].every((x) => l.includes(x)) && l.some((x) => x.startsWith('03||정기주주총회')) && l.includes('04||새 재무제표로 다시 진단') && l.some((x) => x.startsWith('11||결산 전 점검')), l)
  check('YD3 결산월에 걸린 날은 "확인" · 부가세는 아님', all(p).filter((x) => x.approx).map((x) => x.title.slice(0, 3)).sort().join() === ['법인세', '법인세', '정기주', '결산 '].sort().join(), all(p).filter((x) => x.approx).map((x) => x.title))
  check('YD4 세무서에 내는 날은 할 일로 미리 골라 두지 않는다 · 고를 목록 맨 뒤', (() => {
    const ch = yearTodoChoices(p, T)
    const off = ch.map((c) => Boolean(c.item.office))
    return ch.filter((c) => c.item.office).length === 6 && ch.every((c) => !c.item.office || !c.todo.preselect) && off.indexOf(true) === off.lastIndexOf(false) + 1
  })())

  const q = line(buildYearPlan(indiv(), [], [], T))
  check('YD5 개인: 부가세 두 번 · 종합소득세 5/31 · 중간예납 11/30 · 7월 소득금액증명 · 총회 · 예정신고 없음',
    ['01|01-25|부가세 신고', '05|05-31|종합소득세 신고', '07|07-26|부가세 신고', '11|11-30|종합소득세 중간예납', '07||새 소득금액증명으로 다시 진단'].every((x) => q.includes(x)) && !q.some((x) => /총회|예정신고|법인세|재무제표/.test(x)), q)
  const clinic = line(buildYearPlan(indiv({ companyName: '바른치과', industry: '치과의원' }), [], [], T))
  check('YD6 면세 업종(치과)은 부가세 줄 없이 사업장 현황신고 2/10', !clinic.some((x) => x.includes('부가세 신고')) && clinic.includes('02|02-10|사업장 현황신고'), clinic)
  const clinicVat = line(buildYearPlan(indiv({ companyName: '바른치과', industry: '치과의원', documents: { vatCertificate: { received: true, issuedAt: '2026-08-01' } }, customDocuments: [{ key: 'vatCertificate', label: '부가가치세 과세표준증명' }] }), [], [], T))
  check('YD7 면세처럼 보여도 부가세 증명을 받은 적이 있으면 부가세 줄', clinicVat.some((x) => x.includes('부가세 신고')) && !clinicVat.some((x) => x.includes('현황신고')), clinicVat)
  check('YD8 올해 세운 법인은 올해 중간예납 없음 · 유한회사는 주주총회 줄 없음', !line(buildYearPlan(corp({ establishedAt: '2027-01-01' }), [], [], T)).some((x) => x.includes('중간예납')) && !line(buildYearPlan(corp({ companyName: '유한회사 한빛' }), [], [], T)).some((x) => x.includes('총회')))
  const none = buildYearPlan(normalizeClientOps({ id: 'yd3', companyName: '빈상사', status: 'active' } as never), [], [], T)
  check('YD9 어떤 사업자인지 모르면 아무 날도 적지 않는다', none.total === 0)
  check('YD10 업종도 자취도 모르면 부가세는 "확인"', yearDatesOf({ type: 'corporation', companyName: '가', industry: '', establishedAt: '', vatSeen: false, vatFreeSeen: false }, T, '2028-01').filter((x) => x.id.startsWith('vat')).every((x) => x.approx))
  check('YD11 연말에 열면 다음 해 날로 이어진다', line(buildYearPlan(corp(), [], [], '2027-10-26')).filter((x) => x.includes('부가세')).join() === '01|01-25|부가세 신고,04|04-25|부가세 예정신고,07|07-25|부가세 신고' && line(buildYearPlan(corp(), [], [], '2027-10-26')).every((x) => !x.startsWith('10|10-25')), line(buildYearPlan(corp(), [], [], '2027-10-26')))

  // 정책자금 — 그해 공고의 실제 날
  const k = all(buildYearPlan(corp(), [fund], [], T)).find((x) => x.id === 'pf:kosme')
  check('YD12 경기 법인: 중진공 첫 신청 1/6 ~ 1/7 · 자금 이름까지', k?.date === '2027-01-06' && /^중진공 \S.* 첫 신청\(1\.6 ~ 1\.7\)$/.test(k.title), k)
  const open = all(buildYearPlan(corp(), [fund], [], '2027-01-07')).find((x) => x.id === 'pf:kosme')
  check('YD13 열려 있는 날에는 마지막 날로', open?.date === '2027-01-07', open)
  const after = all(buildYearPlan(corp(), [fund], [], '2027-01-08')).find((x) => x.id === 'pf:kosme')
  check('YD14 첫 신청이 지나면 다음 달 "매월 초 — 날짜는 누리집" (확인) · 지어낸 날 0', after?.date === '' && after.month === '2027-02' && after.approx && after.detail.includes('매월 초'), after)
  check('YD15 그 자금을 이미 신청 준비 중이면 두 번 적지 않는다', !all(buildYearPlan(corp({ fundingApplications: [{ id: 'f', programName: `중진공 ${k?.title.replace(/^중진공 | 첫 신청.*$/g, '')}`, status: 'preparing', institution: '중소벤처기업진흥공단' }] }), [fund], [], T)).some((x) => x.id === 'pf:kosme'))
  check('YD16 정책자금이 제안이 아니면 접수일 줄 없음', !all(buildYearPlan(corp(), [], [], T)).some((x) => x.id.startsWith('pf:')))
  const small = all(buildYearPlan(indiv({ employeeCount: '2명' }), [fund], [], T)).find((x) => x.id === 'pf:semas')
  check('YD17 소상공인: 맞는 자금이 열리는 날(공고의 날 그대로)', !small || /^2027-01-(04|11|26)$/.test(small.date), small)
  const dec = all(buildYearPlan(corp(), [fund], [], T)).find((x) => x.id === 'pf:notice')
  check('YD18 12월: 다음 해 공고 확인 — 2027년 공고가 나온 날을 근거로 (확인)', dec?.month === '2027-12' && dec.approx && dec.title === '2028년 정책자금 공고' && dec.detail.includes('12월 22일(중진공)') && dec.detail.includes('29일(소상공인)'), dec)

  // 문턱 · 고객 말
  const soon = all(buildYearPlan(corp(), [{ ...fund, soon: { on: '2027-03-02', why: '업력 7년', customer: '2027.3.2 업력 7년이 되기 전에' } } as Insight], [], T)).find((x) => x.id === 'sn:policy-funding')
  check('YD19 곧 넘는 문턱은 그날에 · 날짜를 두 번 쓰지 않음', soon?.date === '2027-03-02' && soon.title === '업력 7년이 되기 전에 정책자금 검토', soon)
  check('YD20 대표 나이 문턱(고객 글이 비어 있음)은 종이에 없음', !all(buildYearPlan(corp(), [{ ...fund, soon: { on: '2027-03-02', why: '대표 만 40세', customer: '' } } as Insight], [], T)).some((x) => x.id.startsWith('sn:')))
  const lab = buildYearPlan(corp(), [ins('labcare', '연구소', { headline: '연구소 설립 — 기업 규모 · 연구전담요원 후보만 넣으면 바로 판정돼요' }), ins('employment', '고용지원금', { action: '명부를 올리면 직원마다 판정해요' })], [], T)
  check('YD21 종이 · 카톡에 우리 화면 말(넣으면 · 올리면 · 판정) 0', !/넣으면|올리면|판정돼요|판정해요|모듈/.test(all(lab).map((x) => `${x.title} ${x.detail}`).join('\n') + yearPlanKakao(lab)) && all(lab).some((x) => x.title === '연구소 검토' && x.detail.includes('알려 주시면')) && all(lab).some((x) => x.title === '고용지원금 검토'), all(lab).filter((x) => x.kind === 'propose'))
  check('YD22 창업감면 · 연구소가 걸리면 법인세 줄은 하나(반영 확인)', all(lab).filter((x) => x.title.startsWith('법인세 신고')).length === 1 && all(lab).some((x) => x.id === 'tx:filing'))
  // D-1090 올해 세운 회사 — 작년 결산 · 작년 소득이 없다
  const fresh = line(buildYearPlan(corp({ establishedAt: '2027-02-10' }), [], [], T))
  check('YD23 올해 세운 법인: 작년 몫 신고(1/25 · 3/31) · 총회 · 새 재무제표 없음 · 부가세 예정신고부터 · 결산 전 점검은 있음',
    !fresh.some((x) => /^01\|01-25|^03\|03-31|총회|새 재무제표/.test(x)) && fresh.includes('04|04-26|부가세 예정신고') && fresh.some((x) => x.startsWith('11||결산 전')), fresh)
  const late = line(buildYearPlan(corp({ establishedAt: '2027-05-10' }), [], [], '2027-06-01'))
  check('YD24 5월에 세운 법인: 4월 예정신고 없음 · 첫 부가세 7/26 · 법인세는 다음 해 3월', !late.some((x) => x.startsWith('04|04-26')) && late.includes('07|07-26|부가세 신고') && late.some((x) => x.startsWith('03|03-31|법인세 신고')), late)
  const solo = line(buildYearPlan(indiv({ establishedAt: '2027-01-02' }), [], [], T))
  check('YD25 올해 연 개인사업자: 종합소득세 5/31 · 소득금액증명 다시 진단 없음', !solo.some((x) => /종합소득세 신고|소득금액증명/.test(x)), solo)
}
