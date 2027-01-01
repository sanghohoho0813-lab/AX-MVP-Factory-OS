/** D-1094 고객에게 나가는 글 · 날짜 — 업종 낱말 · 결산월 · 내부 글 · 접수 안내 대상 · 떠난 고객 · 같은 서류 두 번 */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { Insight } from '../clientInsights'
import { buildYearPlan, yearPlanKakao, yearTodoChoices } from '../yearPlan'
import { looksVatFree } from '../yearDates'
import { yearDocsOf, yearDocsText } from '../yearDocs'
import { newsForClient } from '../fundNews'
import { tellBody, type TellId } from '../yearNews'
import { greetRows, newsSeason } from '../greeting'
import { outboundNotices } from '../outbound'
import { fundDocsOf, withFundApplication } from '../fundApply'
import { grantDocRequestLines, grantDocRequestMessage } from '../grants/grantApply'
import { newDocRequest, withDocRequest } from '../docRequests'

type Check = (name: string, ok: boolean, got?: unknown) => void

const T = '2027-01-01'
const AT = '2026-01-01T00:00:00.000Z'
const rec = (over: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'yn1', companyName: '천안정밀(주)', representativeName: '김대표', contactPhone: '010-1111-2222', status: 'active', corporateNumber: '110111-1234567', businessAddress: '충청남도 천안시 서북구 1', industry: '제조업', businessCategory: '제조업', businessItem: '금속가공', employeeCount: '12명', establishedAt: '2022-02-01', annualRevenue: '20억', createdAt: AT, updatedAt: AT, ...over } as never)
const solo = (over: Record<string, unknown> = {}) => rec({ id: 'yn2', companyName: '새봄치과', corporateNumber: '', businessNumber: '123-01-67890', businessType: 'individual', industry: '치과의원', businessCategory: '보건업', businessItem: '치과의원', employeeCount: '4명', ...over })
const lines = (r: ClientOpsRecord, today = T, ins: Insight[] = []) => buildYearPlan(r, ins, [], today).months.flatMap((m) => m.items)
const tool = (toolKey: string, deadlines: { date: string; title: string; note?: string; hard?: boolean }[], id = `t-${toolKey}`) => ({ id, toolKey, title: '결과', verdict: null, verdictLabel: '', summary: '', data: null, deadlines, createdAt: AT, publishedUpdateId: null })

export function runYearNotes(check: Check): void {
  // ── 부가세 줄 · 부탁할 서류 ──
  const pays = ['서양식 음식점업', '일반음식점 양식', '병원 인테리어', '의료기기 제조 (병원 납품)', '학원 인테리어', '금융 소프트웨어 개발', '보험 프로그램 개발', '자동차운전학원', '동물병원', '농업용 기계 제조', '장례용품 제조', '은행나무 가공']
  const free = ['치과의원', '한의원', '요양병원', '입시학원', '보험대리 및 중개업', '어린이집', '채소 농업', '김 양식업', '사회복지 서비스업']
  check('YN1 낱말이 겹쳐도 물건을 만들고 · 팔고 · 짓는 곳은 부가세를 내는 곳으로', pays.every((w) => !looksVatFree(w)), pays.filter(looksVatFree))
  check('YN2 병원 · 학원 · 보험대리 · 농업은 부가세 줄을 넣지 않는다', free.every(looksVatFree), free.filter((w) => !looksVatFree(w)))
  check('YN3 음식점 개인사업자: 부가세 1/25 · 7/26 · 현황신고 없음', ((l) => l.includes('2027-01-25|부가세 신고') && l.includes('2027-07-26|부가세 신고') && !l.some((x) => x.includes('현황신고')))(lines(solo({ companyName: '이태리키친', industry: '일반음식점 양식', businessCategory: '음식점업', businessItem: '서양식' })).map((x) => `${x.date}|${x.title}`)))
  const clinic = yearDocsOf(solo(), '2027-01-18').map((d) => d.label)
  check('YN4 자취가 없는 치과에도 부가세 과세표준증명을 부탁하지 않는다 — 수입금액증명으로', clinic.includes('면세사업자 수입금액증명') && !clinic.some((l) => l.includes('과세표준')), clinic)
  check('YN5 부가세를 안 내는 법인(의료법인)은 1월에 매출 서류를 부탁하지 않는다 · 4월 결산서로', !yearDocsOf(rec({ companyName: '의료법인 바른', industry: '병원', businessCategory: '보건업', businessItem: '병원' }), '2027-01-18').some((d) => d.id === 'vat' || d.id === 'exempt') && yearDocsOf(rec({ companyName: '의료법인 바른', industry: '병원', businessCategory: '보건업', businessItem: '병원' }), '2027-04-05').some((d) => d.id === 'fs'))
  check('YN6 정책자금 신청 서류에도 — 학원 개인은 수입금액증명 · 제조 법인은 과세표준증명', fundDocsOf(solo({ companyName: '바른학원', industry: '입시학원', businessCategory: '교육서비스업', businessItem: '학원' }), T).some((d) => d.label === '면세사업자 수입금액증명') && fundDocsOf(rec(), T).some((d) => d.label === '부가세과세표준증명원'))
  check("YN7 작년에 세운 회사에 '최근 3개년 재무제표' 라고 하지 않는다", !fundDocsOf(rec({ establishedAt: '2026-10-01' }), T).some((d) => d.label.includes('3개년')))

  // ── 결산월 ──
  const march = rec({ factValues: { 'cf:결산월': '3월' } })
  const ml = lines(march).map((x) => `${x.month}|${x.date}|${x.title.slice(0, 9)}|${x.approx ? '확인' : ''}`)
  check('YN8 3월 결산: 법인세 6/30 · 중간예납 11/30 · 총회 6월 · 새 재무제표 7월 · 결산 전 2월 — 확인 표시 없음', ['2027-06|2027-06-30|법인세 신고|', '2027-11|2027-11-30|법인세 중간예납|', '2027-07||새 재무제표로 다|', '2027-02||결산 전 점검 —|'].every((x) => ml.includes(x)) && ml.some((x) => x.startsWith('2027-06||정기주주총회')) && !ml.some((x) => x.startsWith('2027-03|2027-03-31|법인세')), ml)
  const june = lines(rec({ factValues: { 'cf:결산월': '6' } })).map((x) => `${x.date}|${x.title}`)
  check('YN9 6월 결산: 법인세 9/30 · 중간예납 2월 말(쉬는 날이면 다음 날)', june.includes('2027-09-30|법인세 신고') && june.some((x) => /^2027-03-02\|법인세 중간예납|^2027-02-2\d\|법인세 중간예납/.test(x)), june)
  check("YN10 12월 결산이라고 적어 두었으면 '확인' 을 붙이지 않는다", lines(rec({ factValues: { 'cf:결산월': '12월' } })).filter((x) => /법인세|주주총회/.test(x.title)).every((x) => !x.approx))
  check('YN11 3월 결산에 4월에 재무제표를 부탁하지 않는다 · 7월에 2027년 3월 결산으로', !yearDocsOf(march, '2027-04-05').some((d) => d.id === 'fs' && d.of.startsWith('2026년 결산')) && yearDocsOf(march, '2027-07-05').some((d) => d.id === 'fs' && d.of === '2027년 3월 결산'), [yearDocsOf(march, '2027-04-05'), yearDocsOf(march, '2027-07-05')])
  check("YN12 직원이 없는 곳의 서류 부탁 글에 '직원 수' 를 말하지 않는다", ((r) => !yearDocsText(r, yearDocsOf(r, '2027-01-18'), '2027-01-18').includes('직원 수'))(solo({ employeeCount: '0명' })))

  // ── 1년 일정표에 우리 일 · 금액 · 이름이 나가지 않는다 ──
  const busy = rec({
    toolResults: [
      tool('content', [{ date: '2027-01-06', title: '블로그 글 올리기 — 금속 부품 고르는 법 3가지' }]),
      tool('employment', [
        { date: '2027-01-10', title: '청년일자리도약장려금(입사 7/10) 1차(6개월) 신청', note: '예상 360만 원 · 신청기한 2027-03-31' },
        { date: '2027-01-31', title: '청년일자리도약장려금 검토 · 지급 신청 — 작년청', note: '사전 참여 절차 누락 · 가능성 검토(지급 확정 아님)', hard: true },
        { date: '2027-02-10', title: '계속고용장려금 사전 상담 — 정년 도래 예정 2명', note: '권장일' },
      ]),
      tool('situation-plan', [
        { date: '2027-07-19', title: '청년일자리도약장려금 1차(6개월) 신청(720만원)', note: '청년 2명 채용 설계서 · 뽑고 6개월 뒤' },
        { date: '2027-01-08', title: '정책자금 상담', note: '청년 2명 채용 설계서 · 이번 주' },
      ]),
    ],
  })
  const plan = buildYearPlan(busy, [], [], T)
  const all = `${plan.months.flatMap((m) => m.items).map((x) => `${x.title} ${x.detail}`).join('\n')}\n${yearPlanKakao(plan)}`
  check('YN13 우리 글 올리는 날 · 우리 상담 · 예상 금액 · 직원 이름 · 우리 판정이 없다', !/블로그|상담|360만|720만|작년청|가능성|누락|설계서/.test(all), all.slice(0, 600))
  check('YN14 대신 회사가 낼 날은 남는다 — 회차 신청 둘 · 지급 신청(확인)', /1\.10 청년일자리도약장려금\(입사 7\/10\) 1차\(6개월\) 신청/.test(all) && /7\.19 청년일자리도약장려금 1차\(6개월\) 신청/.test(all) && plan.months[0].items.some((x) => x.title === '청년일자리도약장려금 지급 신청' && x.hard && x.approx), plan.months[0].items)
  const twice = rec({ toolResults: [tool('employment', [{ date: '2027-03-10', title: '고용촉진장려금 1차 신청' }], 'a'), tool('situation-plan', [{ date: '2027-03-10', title: '고용촉진장려금 1차 신청' }], 'b')] })
  check('YN15 두 곳에 붙은 같은 기한은 한 줄', lines(twice).filter((x) => x.title === '고용촉진장려금 1차 신청').length === 1)

  // ── 정책자금 신청 준비 중인 건 ──
  const kosme = withFundApplication(rec(), { org: 'kosme', key: 'startup' }, T)
  const prep = kosme!.record
  const k1 = lines(prep, '2027-01-02').filter((x) => x.id.startsWith('pf:app'))
  check("YN16 중진공 첫 신청은 한 줄 · '놓치면 끝' 이 아니다 · 우리가 모은 서류 수 없음", k1.length === 1 && !k1[0].hard && /첫 신청\(1\.4 ~ 1\.5\)$/.test(k1[0].title) && !/서류 \d/.test(k1[0].detail), k1)
  const k2 = lines(prep, '2027-01-15').filter((x) => x.id.startsWith('pf:app'))
  check("YN17 첫 신청이 지나면 '늦음' 이 아니라 다음 달 '매월 초'", k2.length === 1 && !k2[0].late && k2[0].month === '2027-02' && k2[0].detail.includes('매월 초'), k2)
  const semas = withFundApplication(rec({ businessItem: '도소매', industry: '도소매업', businessCategory: '도소매업', employeeCount: '2명' }), { org: 'semas', key: 'weak' }, T)
  {
    const s = lines(semas!.record).filter((x) => x.id.startsWith('pf:app'))
    check("YN18 소상공인 자금은 '접수 시작' · 마감이라고 하지 않는다", s.length === 1 && s.every((x) => !x.hard && x.title.endsWith('접수 시작')) && !yearTodoChoices(buildYearPlan(semas!.record, [], [], T), T).some((c) => c.item.id.startsWith('pf:app') && c.todo.content.includes('마감')), s)
  }

  // ── 접수일을 누구에게 ──
  const J = '2027-01-04'
  const has = (r: ClientOpsRecord, id: TellId) => newsForClient(r, J).includes(id)
  check('YN19 중진공에서 빠지는 건설업에는 접수일을 알리지 않는다', !has(rec({ companyName: '한길건설(주)', industry: '건설업', businessCategory: '건설업', businessItem: '토목공사', employeeCount: '15명' }), 'kosme'))
  const words = [['회계 프로그램 개발', '정보통신업'], ['안마의자 제조', '제조업'], ['의료기기 제조(병원 납품)', '제조업'], ['임대 장비 제조', '제조업']] as const
  check('YN20 낱말만 보고 빠지던 곳에도 알린다(회계 프로그램 개발 · 안마의자 제조 …)', words.every(([item, cat]) => has(rec({ industry: cat, businessCategory: cat, businessItem: item, employeeCount: '15명' }), 'kosme')), words.filter(([item, cat]) => !has(rec({ industry: cat, businessCategory: cat, businessItem: item, employeeCount: '15명' }), 'kosme')))
  check('YN21 신청 준비 중인 곳에는 접수일을 또 알리지 않는다(신청하는 날 안내가 따로 간다)', has(rec(), 'kosme') && !has(prep, 'kosme'))
  const got = rec({ fundingApplications: [{ id: 'g1', programName: '중진공 창업기업지원자금', institution: '중진공', status: 'selected', applyDueDate: '', executedAmount: 100_000_000, executedAt: '2026-09-10', resultAt: '2026-09-01', createdAt: AT, updatedAt: '2026-09-10T00:00:00.000Z' }] })
  check('YN22 지난 가을에 정책자금을 받은 곳에도 알리지 않는다', !has(got, 'kosme') && !has(got, 'semas'))

  // ── 한 분이 두 회사 · 모르는 직원 수 · 끝난 고객 ──
  const two = tellBody([rec(), rec({ id: 'yn9', companyName: '김포정밀(주)', businessAddress: '경기도 김포시 1', employeeCount: '' })], new Set<TellId>(['minwage', 'insure', 'kosme']), J, () => ['minwage', 'insure', 'kosme'])
  check('YN23 한 분이 두 회사면 주제마다 한 줄 — 날이 다르면 두 날을 모두', two.split('\n').length === 3 && two.includes('서울 · 지방 1월 4일 ~ 5일, 경기 · 인천 1월 6일 ~ 7일'), two)
  check("YN24 직원 수를 모르면 4대보험 줄도 '직원이 있으시면'", tellBody([rec({ employeeCount: '' })], new Set<TellId>(['insure']), J).includes('직원이 있으시면 1월 급여부터'))
  const rows = greetRows([rec(), rec({ id: 'yn10', companyName: '지난상사', contactPhone: '010-9999-0000', status: 'completed' })], newsSeason(J)!, J, '')
  check("YN25 계약이 끝난 고객은 제도 안내에서 '그 밖에 · 계약 끝남'(꺼 둔 채)", rows.find((r) => r.id === 'yn10')?.why === '계약 끝남' && rows.find((r) => r.id === 'yn1')?.group === 'client', rows.map((r) => [r.name, r.group, r.why]))

  // ── 떠난 고객 · 마지막 날 ──
  const day = (r: ClientOpsRecord, t: string) => outboundNotices([r], t, '').filter((n) => n.kind === 'apply')
  const lost = { ...prep, sales: { ...(prep.sales ?? {}), stage: 'lost', movedAt: '2027-01-02T00:00:00.000Z', history: [{ at: '2027-01-02T00:00:00.000Z', from: 'm1sched', to: 'lost' }] }, status: 'waiting' } as unknown as ClientOpsRecord
  check("YN26 떠난 고객에게 '신청하는 날' 안내를 띄우지 않는다", day(prep, '2027-01-04').length === 1 && day(normalizeClientOps(lost), '2027-01-04').length === 0, day(normalizeClientOps(lost), '2027-01-04').map((n) => n.title))
  check('YN27 마지막 날 글은 오늘까지 — 지난 첫날을 다시 말하지 않는다', day(prep, '2027-01-05')[0]?.text.includes('오늘(1월 5일(화))까지') === true && !day(prep, '2027-01-05')[0].text.includes('1월 4일'), day(prep, '2027-01-05')[0]?.text)

  // ── 같은 서류를 두 번 ──
  const app = prep.fundingApplications[0]
  const askedFirst = withDocRequest(prep, newDocRequest(prep, { id: 'ydocs:2027-a', title: '지난해 서류 부탁', text: '1. 4대보험 사업장 가입자 명부\n2. 부가가치세 과세표준증명', today: '2027-01-02', nowIso: '2027-01-02T00:00:00.000Z' })!)
  const msg = grantDocRequestMessage(askedFirst, app, '2027-01-03')
  const numbered = msg.split('\n').filter((l) => /^\d+\. /.test(l)).join('\n')
  check('YN28 먼저 부탁해 둔 명부 · 부가세 증명은 번호 줄에 또 넣지 않고 한 줄로만 말한다', !/가입자 명부|과세표준/.test(numbered) && /지난번에 부탁드린 .*명부/.test(msg) && !grantDocRequestLines(askedFirst, app, '2027-01-03').names.some((n) => /가입자 명부|과세표준/.test(n)), msg)
  check('YN29 모두 부탁해 둔 것이면 그대로 다시 부탁하는 글', ((m) => m.includes('1. 4대보험') || /^\d+\. .*명부/m.test(m))(grantDocRequestMessage(withDocRequest(prep, newDocRequest(prep, { id: 'x', title: '신청 서류', text: grantDocRequestLines(prep, app, T).text, today: T, nowIso: AT })!), app, '2027-01-03')))
}
