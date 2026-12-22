/**
 * 중앙 성장관리 추천 엔진 · 정책금융 실무 판단 시험(Phase 2).
 *  ENG: 업체 기록 → 후보 15종(지원사업 · 벤처 · 창업벤처 감면 · 창업 감면 · 메인비즈/이노비즈 · 인증 갱신 · 연구소 · 경정청구 · 가결산 · 결산 뒤 ·
 *       정책자금 시기 · 매출 증가 · 흑자 전환 · 자본잠식 · 보증 상환 · 만기) · 모르면 짐작 0(자료 요청) · 같은 입력 = 같은 결과 · 고객 글에 금액 · 기관 · 가능성 0
 *  CF : 센터 흐름 — 중앙 공고 → 같은 다듬기 · 공고에 맞는 업체(엔진 판정 그대로 · 다른 지역 0 · 보관 업체 0) · 시기 일정 · 일괄 발행 줄(고친 글 · 길이 · 내부 근거)
 *  FP : 공식 불가 ≠ 실무 어려움 · 경험 숫자는 DB 값(코드 0) · 무매출 기술 · 도소매 · 기존 지역신보 · 진행 중 신청 고지 · 11~12월 · MOU 만
 */
import { readFileSync } from 'node:fs'
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { GrantNotice } from '../grants/grantMatch'
import type { Insight } from '../clientInsights'
import { candidateRow, growthCandidates, serviceForNotice, settleMonthOf, type GrowthCandidate } from '../growth/engine'
import { agenciesInText, fundingPractice, fundingSeason, type PracticeInput, type PracticeParams } from '../growth/fundingPractice'
import { classifySize } from '../growth/companySize'
import { centralRaw, matchClientsForNotice, publishRows, seasonPlan, REREVIEW_REASON_LABEL } from '../growth/centerFlow'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++
    console.log('PASS ', name)
  } else {
    failed++
    console.log('FAIL ', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 900))
  }
}

const cf = (label: string, value: string, group = 'identity') => ({ id: `f-${label}`, group, label, value })
const rec = (over: Partial<ClientOpsRecord> & { id: string }): ClientOpsRecord =>
  normalizeClientOps({ companyName: `${over.id} 회사`, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...over } as unknown as Partial<ClientOpsRecord>)
const confirmed = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, { source: 'document', status: 'confirmed', asOf: '', confirmedAt: '2026-01-01', updatedAt: '2026-01-01' }]))
const notice = (id: string, title: string, rules: Record<string, unknown>, applyEnd = '2026-12-31'): GrantNotice =>
  ({ id, externalId: id, title, agency: '중소벤처기업부', operator: '', category: 'other', applyStart: '2026-11-01', applyEnd, deadlineKind: 'date', amountText: '최대 5천만원', target: '', summary: '', url: `https://www.bizinfo.go.kr/${id}`, rules, source: 'bizinfo', published: true }) as unknown as GrantNotice
const tr = (toolKey: string, data: unknown) => ({ id: `t-${toolKey}`, toolKey, title: toolKey, verdict: null, verdictLabel: '', summary: '', data, deadlines: [], createdAt: '2026-01-01T00:00:00.000Z' })
const kinds = (r: { candidates: GrowthCandidate[] }) => r.candidates.map((c) => c.kind)
const byKind = (r: { candidates: GrowthCandidate[] }, k: string) => r.candidates.filter((c) => c.kind === k)

/* ---------------- ENG ---------------- */
const empty = rec({ id: 'empty' })
const e0 = growthCandidates(empty, { today: '2026-11-30', notices: [] })
check('ENG-01 빈 업체 — 짐작 0: 정책자금 시기만(자격 모름) · 받을 자료 요청(매출 · 보증/대출)', kinds(e0).join() === 'funding_season' && e0.candidates[0].eligibility === 'unknown'
  && e0.asks.some((a) => a.serviceId === 'FIN08') && e0.asks.some((a) => a.serviceId === 'FIN01') && e0.asks.some((a) => a.serviceId === 'CERT01'), { k: kinds(e0), asks: e0.asks })
check('ENG-02 같은 입력 = 같은 결과(매일 돌려도 같은 열쇠)', JSON.stringify(growthCandidates(empty, { today: '2026-11-30', notices: [] })) === JSON.stringify(e0))

// 지원사업 — 맞는 공고만 · 닫힌 공고 0 · 다른 지역 0 · 공고 → 서비스
const gyeonggi = rec({ id: 'gg', businessAddress: '경기도 화성시 동탄대로 1', establishedAt: '2023-03-02', businessCategory: '제조업', businessItem: '정밀기계 부품', employeeCount: '12' })
const ns = [notice('PBLN_A', '2026 경기 스마트공장 보급', { regions: ['경기'] }), notice('PBLN_B', '부산 지역 AX 지원', { regions: ['부산'] }), notice('PBLN_C', '경기 수출 바우처', { regions: ['경기'] }, '2026-11-01')]
const g = growthCandidates(gyeonggi, { today: '2026-11-30', notices: ns, centralIdOf: (n) => (n.externalId === 'PBLN_A' ? '11111111-1111-4111-8111-111111111111' : null) })
const gA = byKind(g, 'grant')
check('ENG-03 지원사업 — 경기 공고만(부산 0 · 마감 지난 공고 0) · 열쇠 notice:<공고 번호> · 중앙 공고 id · 공식 주소',
  gA.length === 1 && gA[0].scopeKey === 'notice:PBLN_A' && gA[0].noticeId === '11111111-1111-4111-8111-111111111111' && gA[0].linkUrl === 'https://www.bizinfo.go.kr/PBLN_A', gA)
check('ENG-04 공고 조건이 맞아도 공식 자격 확정 아님(precheck) · 고객 적합도 HIGH', gA[0]?.eligibility === 'precheck' && gA[0]?.customerFit === 'HIGH' && !gA[0]?.hard)
check('ENG-05 공고 → 서비스(스마트공장 GOV03 · 바우처 GOV04 · AI GOV02 · 수출 SALES05 · 그 밖 GOV01)',
  serviceForNotice({ title: '스마트공장 고도화', summary: '' }) === 'GOV03' && serviceForNotice({ title: 'AI 바우처', summary: '' }) === 'GOV04'
  && serviceForNotice({ title: '중소기업 AI 도입 지원', summary: '' }) === 'GOV02' && serviceForNotice({ title: '해외 진출 지원', summary: '' }) === 'SALES05' && serviceForNotice({ title: '창업 사업화', summary: '' }) === 'GOV01')

// 벤처 — 미보유 · 2년 6개월 지남 = 기한 위험 HIGH · 3년 - 60일 기한
const v1 = growthCandidates(rec({ id: 'v1', establishedAt: '2024-01-15' }), { today: '2026-08-01', notices: [] })
const vc = byKind(v1, 'venture_cert')[0]
check('ENG-06 벤처 미보유 · 업력 2년 6개월 지남 → 기한 위험 HIGH · 기한 = 3년 도달 60일 전', vc?.fit === 'HIGH' && vc?.deadline === '2026-11-16' && vc?.scopeKey === 'cert:venture:none', vc)
const v2 = growthCandidates(rec({ id: 'v2', establishedAt: '2023-03-02', customFields: [cf('벤처기업', '인정번호 2025-1 · 확인일 2025-06-01 · 2028-05-31까지 · 벤처확인기관', 'credential')] } as never), { today: '2026-11-30', notices: [] })
check('ENG-07 벤처 보유 → 벤처 후보 0 · 창업 3년 안 확인 → 창업벤처 감면(담당자 판단 · 2027-12-31 전)', !byKind(v2, 'venture_cert').length && byKind(v2, 'startup_venture_tax').length === 1 && byKind(v2, 'startup_venture_tax')[0].hard, kinds(v2))
{
  // D-996 업무 탭에서 벤처인증을 끝냈는데 확인서가 아직 — 엔진도 벤처 후보 대신 확인서 요청(기업인증 판정과 같은 규칙)
  const vw = growthCandidates(rec({ id: 'vw', establishedAt: '2024-01-15', services: { venture: { status: 'done', completedAt: '2026-07-10T03:00:00.000Z' } } } as never), { today: '2026-08-01', notices: [] })
  check('ENG-07b D-996 벤처 업무를 끝낸 업체 — 벤처 후보 0 · 벤처기업확인서 요청 한 줄(보유로 보지 않음)', !byKind(vw, 'venture_cert').length && vw.asks.some((a) => a.serviceId === 'CERT01' && /벤처기업확인서/.test(a.ask)) && byKind(v1, 'venture_cert').length === 1, { kinds: kinds(vw), asks: vw.asks })
}
check('ENG-08 설립일 모르면 벤처 후보 대신 설립일 요청(짐작 0)', !byKind(e0, 'venture_cert').length && e0.asks.some((a) => a.serviceId === 'CERT01' && /설립일/.test(a.ask)))

// 메인비즈 · 이노비즈 — 업력 3년 90일 전 · 설립일이 확인됐으면 confirmed
const mb = (conf: boolean) => growthCandidates(rec({ id: 'mb', establishedAt: '2023-12-20', ...(conf ? { factMeta: confirmed(['establishedAt']) } : {}) } as never), { today: '2026-11-30', notices: [] })
const mbC = byKind(mb(true), 'mainbiz_innobiz')
check('ENG-09 업력 3년 20일 전 → 메인비즈 · 이노비즈 준비 둘 · 기한 3년 도달일 · 설립일 확인됨 → confirmed', mbC.length === 2 && mbC.every((c) => c.deadline === '2026-12-20' && c.eligibility === 'confirmed'), mbC)
check('ENG-10 설립일이 입력만이면 precheck + 설립일 확인 요청', byKind(mb(false), 'mainbiz_innobiz').every((c) => c.eligibility === 'precheck' && c.needs.length === 1))
check('ENG-11 업력 3년까지 1년 넘게 남음 → 메인비즈 후보 0(아직 이름)', !byKind(growthCandidates(rec({ id: 'young', establishedAt: '2025-06-01' }), { today: '2026-11-30', notices: [] }), 'mainbiz_innobiz').length)

// 인증 갱신 — 유효기간이 적힌 것만 · 열쇠에 유효기간
const ren = growthCandidates(rec({ id: 'ren', establishedAt: '2019-01-01', customFields: [cf('메인비즈', '인정번호 M-1 · 2027-01-20까지', 'credential'), cf('이노비즈', '인정번호 I-1', 'credential')] } as never), { today: '2026-11-30', notices: [] })
const rc = byKind(ren, 'cert_renewal')
check('ENG-12 메인비즈 유효기간 51일 남음 → 갱신 후보(confirmed · 열쇠 cert:mainbiz:2027-01-20) · 이노비즈는 기간 모름 → 확인서 요청',
  rc.length === 1 && rc[0].serviceId === 'CERT02' && rc[0].scopeKey === 'cert:mainbiz:2027-01-20' && rc[0].eligibility === 'confirmed' && ren.asks.some((a) => a.serviceId === 'CERT03'), { rc, asks: ren.asks })
check('ENG-13 보유한 인증은 준비 후보 0', !byKind(ren, 'mainbiz_innobiz').length)

// 경정청구 — 실제 신고 이력(올린 신고서)이 있는 과세연도만 · 과세연도마다 열쇠 · 기한
const corp = (extra: Partial<ClientOpsRecord> = {}) => rec({ id: 'corp', corporateNumber: '110111-1234567', establishedAt: '2018-05-01', ...extra })
const tx = growthCandidates(corp({ customFields: [cf('받은 공제 · 감면 2023년', '통합고용세액공제 12,000,000원'), cf('받은 공제 · 감면 2018년', '연구 · 인력개발비 세액공제')] } as never), { today: '2026-11-30', notices: [] })
const cc = byKind(tx, 'correction_claim')
check('ENG-14 경정청구 — 신고 기록이 있는 해만(2018 은 기한 지남 · 2023 만) · 열쇠 tax:corp:2023 · 기한 2029-03-31 · 담당자 판단',
  cc.length === 1 && cc[0].scopeKey === 'tax:corp:2023' && cc[0].deadline === '2029-03-31' && cc[0].hard, cc)
check('ENG-15 신고 기록이 없으면 후보 대신 신고서 요청(신고 여부를 짐작하지 않음)', !byKind(growthCandidates(corp(), { today: '2026-11-30', notices: [] }), 'correction_claim').length
  && growthCandidates(corp(), { today: '2026-11-30', notices: [] }).asks.some((a) => a.serviceId === 'TAX01' && /법인세 신고서/.test(a.ask)))

// 가결산 · 결산 뒤 — 결산월이 확인된 법인만(12월로 짐작 0)
const pc = growthCandidates(corp({ customFields: [cf('결산월', '12월')] } as never), { today: '2026-10-10', notices: [] })
check('ENG-16 12월 결산 법인 · 10월 → 가결산 HIGH(confirmed) · 기한 12-15', byKind(pc, 'provisional_closing')[0]?.fit === 'HIGH' && byKind(pc, 'provisional_closing')[0]?.deadline === '2026-12-15' && byKind(pc, 'provisional_closing')[0]?.eligibility === 'confirmed')
const pcNo = growthCandidates(corp(), { today: '2026-10-10', notices: [] })
check('ENG-17 결산월을 모르면 가결산 후보 0 · 결산월 요청', !byKind(pcNo, 'provisional_closing').length && pcNo.asks.some((a) => a.serviceId === 'FIS01'))
const post = growthCandidates(corp({ customFields: [cf('결산월', '12')] } as never), { today: '2026-02-10', notices: [] })
check('ENG-18 1~3월 → 결산 뒤 점검(FIS02 · 전년 · 기한 3-31) · 9월 15일 전에는 가결산 0', byKind(post, 'post_closing')[0]?.scopeKey === 'year:2025' && byKind(post, 'post_closing')[0]?.deadline === '2026-03-31' && !byKind(post, 'provisional_closing').length)
check('ENG-19 크레탑 결과의 결산월도 읽음', settleMonthOf(rec({ id: 'ct', toolResults: [tr('cretop', { companyInfo: { settleMonth: '12' } })] } as never)) === 12 && settleMonthOf(empty) === null)

// 정책자금 시기
check('ENG-20 1~10월 = 올해 검토 · 11~12월 = 내년 준비(열쇠 다름) · 담당자 판단', fundingSeason('2026-05-01') === 'focus' && fundingSeason('2026-11-30') === 'prepare_next'
  && byKind(growthCandidates(empty, { today: '2026-05-01', notices: [] }), 'funding_season')[0].scopeKey === 'year:2026' && e0.candidates[0].scopeKey === 'year:2027:prepare' && e0.candidates[0].hard)

// 매출 증가 — 부가세 같은 기간(우선) · 결산 추이 · 가결산/확정 섞지 않음
const vatRec = (cur: string) => rec({ id: 'vat', customFields: [cf('부가세 신고 추이', `2025-01~06 100,000,000원 · 2026-01~06 ${cur}원`)] } as never)
const g20 = byKind(growthCandidates(vatRec('125,000,000'), { today: '2026-11-30', notices: [] }), 'revenue_growth')[0]
const g12 = byKind(growthCandidates(vatRec('112,000,000'), { today: '2026-11-30', notices: [] }), 'revenue_growth')[0]
const g05 = byKind(growthCandidates(vatRec('105,000,000'), { today: '2026-11-30', notices: [] }), 'revenue_growth')
check('ENG-21 부가세 같은 기간 +25% → 우선(HIGH) · +12% → 후보(MEDIUM) · +5% → 없음', g20?.fit === 'HIGH' && g12?.fit === 'MEDIUM' && !g05.length && /부가세 2026-01~2026-06/.test(g20?.internalNote ?? ''), { g20, g12 })
const yr = byKind(growthCandidates(rec({ id: 'yr', customFields: [cf('매출 추이', '2025년 24억원(재무제표 · 2024년보다 +20%)')] } as never), { today: '2026-11-30', notices: [] }), 'revenue_growth')[0]
check('ENG-22 결산 매출 추이 +20% → 우선 후보 · 기간이 1년 차이가 아니면 0', yr?.fit === 'HIGH'
  && !byKind(growthCandidates(rec({ id: 'yr2', customFields: [cf('매출 추이', '2025년 24억원(재무제표 · 2022년보다 +80%)')] } as never), { today: '2026-11-30', notices: [] }), 'revenue_growth').length)

// 흑자 전환 · 자본잠식 · 만기 · 상환
const turn = growthCandidates(rec({ id: 'turn', taxProfile: { vInc1: '-30,000,000', vInc2: '50,000,000' } } as never), { today: '2026-11-30', notices: [] })
check('ENG-23 직전 연도 적자 → 결산 연도 흑자 = 흑자 전환(담당자 판단)', byKind(turn, 'turnaround').length === 1 && byKind(turn, 'turnaround')[0].hard)
const imp = growthCandidates(rec({ id: 'imp', factValues: { totalAssets: '100000000', totalLiabilities: '250000000' } } as never), { today: '2026-11-30', notices: [] })
check('ENG-24 자본잠식 → 내부 위험 후보(고객 적합도 없음 · 담당자 판단)', byKind(imp, 'impairment')[0]?.serviceId === 'FIS04' && byKind(imp, 'impairment')[0]?.customerFit === null && byKind(imp, 'impairment')[0]?.hard)
const res = growthCandidates(rec({ id: 'res', factValues: { totalAssets: '300000000', totalLiabilities: '250000000' }, toolResults: [tr('cretop', { capitalErosion: true })] } as never), { today: '2026-11-30', notices: [] })
check('ENG-25 예전 잠식 기록 → 지금 해소 = 재검토 이벤트(FIN01)', byKind(res, 'impairment')[0]?.serviceId === 'FIN01')
const mat = growthCandidates(rec({ id: 'mat', customFields: [cf('대출 만기', '2027-01-20 · 기업은행 3억'), cf('보증 만기', '2028-05-01'), cf('보증 상환일', '2026-10-01')] } as never), { today: '2026-11-30', notices: [] })
check('ENG-26 대출 만기 51일 → 만기 후보(FIN08 · 기한) · 90일 넘는 보증 만기 0 · 상환 2달 → 재검토 · 보증/대출 요청 0',
  byKind(mat, 'loan_maturity').length === 1 && byKind(mat, 'loan_maturity')[0].deadline === '2027-01-20' && byKind(mat, 'guarantee_repaid').length === 1 && !mat.asks.some((a) => a.serviceId === 'FIN08'), { k: kinds(mat), asks: mat.asks })

// 맞춤 추천 카드 판정 재사용
const ins = (key: string, tone: Insight['tone'], missing: string[] = []): Insight => ({ key, label: key, tone, headline: `${key} 판정`, detail: '근거', missing, openPath: '/', openLabel: '', action: null })
const withIns = growthCandidates(empty, { today: '2026-11-30', notices: [], insights: [ins('startup-tax', 'good'), ins('labcare', 'maybe'), ins('policy-funding', 'need', ['최근 3년 재무제표'])] })
check('ENG-27 카드 판정 그대로 — 창업 감면 good → TAX02(담당자) · 연구소 maybe → RD01 · 정책자금 정보 부족 → 자료 요청',
  byKind(withIns, 'startup_tax')[0]?.fit === 'HIGH' && byKind(withIns, 'startup_tax')[0]?.hard && byKind(withIns, 'rnd_org')[0]?.fit === 'MEDIUM' && withIns.asks.some((a) => a.ask === '최근 3년 재무제표'))
check('ENG-28 카드가 어려움(no) · 이미 함(done)이면 후보 0', !growthCandidates(empty, { today: '2026-11-30', notices: [], insights: [ins('startup-tax', 'no'), ins('labcare', 'done')] }).candidates.some((c) => c.kind === 'startup_tax' || c.kind === 'rnd_org'))

// 고객 글 — 금액 · 기관 · 가능성 0 · 길이 한도
const all = [g, v1, v2, mb(true), ren, tx, pc, post, turn, imp, res, mat, withIns].flatMap((r) => r.candidates)
const bad = all.filter((c) => /\d+\s*(억|만원|원)|신보|기보|중진공|소진공|지역신보|가능성|승인|보장|확정/.test(c.title + c.reason) || Array.from(c.title).length > 80 || Array.from(c.reason).length > 200)
check('ENG-29 고객에게 갈 글에 금액 · 기관 이름 · 가능성 · 보장 말 0 · 제목 80 · 한 줄 200 안', bad.length === 0 && all.length > 20, bad.map((c) => c.title + ' / ' + c.reason))
check('ENG-30 정책금융 · 세무 · 재무 이벤트는 모두 담당자 판단(hard)', all.filter((c) => /^(FIN|TAX)/.test(c.serviceId) || c.serviceId === 'FIS04').every((c) => c.hard))
check('ENG-31 보관한 업체는 후보 0', growthCandidates(rec({ id: 'arc', archivedAt: '2026-01-01' } as never), { today: '2026-11-30', notices: ns }).candidates.length === 0)
const row = candidateRow(gA[0], 'ws-1', 'gg')
check('ENG-32 넣기 줄 — 자동 · 공개 정책 인자 0(등록부가 정함) · 받을 자료 · 담당자 판단은 내부 메모로', row.origin === 'auto' && !('publication' in row) && row.notice_id === gA[0].noticeId && row.customer_fit === 'HIGH' && row.eligibility === 'precheck')

/* ---------------- FP ---------------- */
const P: PracticeParams = { kodit_general_revenue_signal: 500_000_000, high_revenue_compare: 600_000_000, large_mfg_revenue: 2_000_000_000, tech_mid_revenue: 300_000_000, service_band_min: 100_000_000, service_band_max: 300_000_000 }
const size = classifySize({ industryClass: 'other', ordinaryEmployees: 3, employeesConfirmed: true, certificate: null, smallByRevenue: 'YES', today: '2026-11-30' })
const base = (over: Partial<PracticeInput>): PracticeInput => ({
  official: { size, industryClass: 'other', innovation: 'UNKNOWN', riskSignals: [] }, revenueWon: 200_000_000, revenueConfirmed: true, industryClass: 'other', wholesaleRetail: 'NO',
  evidence: [], existing: { agencies: [], pending: [] }, today: '2026-05-01', ...over,
})
const fv = (r: ReturnType<typeof fundingPractice>, a: string) => r.agencies.find((x) => x.agency === a)!
const noP = fundingPractice(base({}), null)
check('FP-01 실무 기준값(DB)이 없으면 실무 적합성 모두 모름 · 공식 자격은 그대로', noP.agencies.every((a) => a.practice === 'UNKNOWN') && fv(noP, 'kodit').official === 'ELIGIBLE_PRECHECK' && noP.notes.some((n) => /기준값/.test(n)))
const zt = fundingPractice(base({ revenueWon: 0, evidence: ['patent', 'demonstration'] }), P)
check('FP-02 무매출 기술창업 → 기보 · 중진공 · 신보 스타트업 HIGH · 지역신보 · 소진공 LOW(공식 제외 아님)', ['kibo', 'kosmes', 'kodit_startup'].every((a) => fv(zt, a).practice === 'HIGH')
  && ['regional', 'semas'].every((a) => fv(zt, a).practice === 'LOW' && fv(zt, a).official !== 'INELIGIBLE') && zt.situation === '무매출 기술창업')
check('FP-03 기술 증빙만 있고 실행 증빙(계약 · 납품 · 매출) 없음 → 메모', zt.notes.some((n) => /실행된 증빙/.test(n)))
const low = fundingPractice(base({ revenueWon: 200_000_000 }), P)
check('FP-04 신보 일반 — 매출이 경험 신호보다 작으면 실무 LOW 지만 공식은 그대로(제외 0)', fv(low, 'kodit').practice === 'LOW' && fv(low, 'kodit').official === 'ELIGIBLE_PRECHECK' && fv(low, 'kodit').reasons.some((r) => /공식 하한 아님/.test(r)))
check('FP-05 매출 1~3억 일반 서비스 → 지역신보 · 소진공 HIGH', fv(low, 'regional').practice === 'HIGH' && fv(low, 'semas').practice === 'HIGH')
const ws = fundingPractice(base({ wholesaleRetail: 'YES' }), P)
check('FP-06 단순 도소매(기술 증빙 0) → 기보 실무 LOW · 공식 대상 여부는 따로', fv(ws, 'kibo').practice === 'LOW' && fv(ws, 'kibo').official !== 'INELIGIBLE')
const big = fundingPractice(base({ revenueWon: 2_500_000_000, industryClass: 'mfg_like' }), P)
check('FP-07 매출이 큰 제조업 → 신보 · 기보 조건 비교(둘 다 HIGH)', fv(big, 'kodit').practice === 'HIGH' && fv(big, 'kibo').practice === 'HIGH')
const ex = fundingPractice(base({ existing: { agencies: agenciesInText('경기신용보증재단 보증 3천'), pending: agenciesInText('중진공 신청 중') } }), P)
check('FP-08 지역신보 기존 이용 → 다른 기관 막지 않음 · 소진공 · 중진공 검토 · 진행 중 신청은 그대로 고지', ex.notes.some((n) => /다른 기관을 막지 않음/.test(n)) && ex.notes.some((n) => /그대로 고지/.test(n)) && fv(ex, 'kosmes').practice !== 'UNKNOWN')
check('FP-09 기관 글 읽기(지역신보 ≠ 신보 · 기보 · 중진공 · 소진공)', agenciesInText('지역신보').join() === 'regional' && agenciesInText('신용보증기금, 기술보증기금').join() === 'kodit,kibo' && agenciesInText('소상공인시장진흥공단').join() === 'semas')
check('FP-10 11~12월 → 다음 해 준비 메모 · 복수 대출은 가능성 조사까지 메모', fundingPractice(base({ today: '2026-11-30' }), P).notes.some((n) => /11~12월/.test(n)) && low.notes.some((n) => /가능성 조사까지/.test(n)))
check('FP-11 MOU 만 → 계약 · 실행과 가름', fundingPractice(base({ evidence: ['mou'] }), P).notes.some((n) => /MOU/.test(n)))
check('FP-12 매출 모르면 재무제표 · 과세표준증명 요청(짐작 0)', fundingPractice(base({ revenueWon: null }), P).needs.length === 1)
check('FP-13 소상공인 아님이 확인되면 소진공만 공식 제외(INELIGIBLE) — 나머지는 후보로 남음', (() => {
  const sz = classifySize({ industryClass: 'other', ordinaryEmployees: 9, employeesConfirmed: true, certificate: null, smallByRevenue: 'YES', today: '2026-11-30' })
  const r = fundingPractice(base({ official: { size: sz, industryClass: 'other', innovation: 'UNKNOWN', riskSignals: [] } }), P)
  return fv(r, 'semas').official === 'INELIGIBLE' && r.agencies.filter((a) => a.official === 'INELIGIBLE').length === 1
})())
{
  // 경험 숫자는 화면 번들에 없다 — 이 두 파일에 큰 숫자(원 · 점) 0
  const src = readFileSync('src/services/growth/fundingPractice.ts', 'utf8') + readFileSync('src/services/growth/engine.ts', 'utf8')
  // 하루 밀리초(86_400_000)는 날짜 계산 상수 — 경험 숫자가 아니다
  const nums = (src.match(/\b\d[\d_,]{5,}\b/g) ?? []).filter((x) => !/^20\d{2}/.test(x) && x !== '86_400_000')
  check('FP-14 실무 경험 숫자(매출 신호 · 신용점수 등)는 코드에 0 — DB 값으로만', nums.length === 0 && !/\b(750|700)\b/.test(src), nums)
}

/* ---------------- CF 센터 흐름 ---------------- */
{
  const row = { id: '22222222-2222-4222-8222-222222222222', source_id: 'PBLN_X1', title: '2026 경기 스마트공장 보급', agency: '경기도', executor: '경기테크노파크', period_text: '20261201 ~ 20261231', category: '기술', target: '경기 소재 중소기업', summary: '', url: 'https://www.bizinfo.go.kr/PBLN_X1', hashtags: '경기,제조', posted_at: '2026-11-20', apply_end: '2026-12-31' }
  const raw = centralRaw(row)
  check('CF-01 중앙 공고 → 기업마당 원래 칸(수집기와 같은 짝) — 번호 · 제목 · 기관 · 기간 · 주소', raw.pblancId === 'PBLN_X1' && raw.pblancNm === row.title && raw.jrsdInsttNm === '경기도' && raw.reqstBeginEndDe === row.period_text && raw.pblancUrl === row.url, raw)
  const busan = rec({ id: 'bs', businessAddress: '부산광역시 해운대구 1', establishedAt: '2022-01-01', businessCategory: '제조업', businessItem: '부품' })
  const archived = rec({ id: 'ar', businessAddress: '경기도 수원시 1', establishedAt: '2022-01-01', businessCategory: '제조업', businessItem: '부품', archivedAt: '2026-10-01T00:00:00.000Z' } as never)
  const ms = matchClientsForNotice([busan, gyeonggi, archived], row, '2026-11-30')
  check('CF-02 공고에 맞는 업체(접수 시작 전 공고도 미리) — 경기 업체만(부산 0 · 보관한 업체 0) · 맞춤 지원사업 후보 · 중앙 공고 id · 처음부터 골라 둠 · 내부 근거에 접수 시작일',
    ms.length === 1 && ms[0].clientId === 'gg' && ms[0].candidate.kind === 'grant' && ms[0].candidate.noticeId === row.id && ms[0].preselect && /접수 시작/.test(ms[0].candidate.internalNote), ms.map((m) => [m.clientId, m.candidate.fit]))
  const same = matchClientsForNotice([gyeonggi], row, '2026-11-30')[0]?.candidate
  const direct = byKind(growthCandidates(gyeonggi, { today: '2026-11-30', notices: [{ ...notice('PBLN_X1', row.title, { regions: ['경기'], industries: ['제조'], sizes: ['small'] }), applyStart: '2026-12-01' } as GrantNotice], centralIdOf: () => row.id }), 'grant')[0]
  check('CF-03 센터 판정 = 엔진 판정(같은 업체 · 같은 공고 → 같은 적합도 · 자격 · 열쇠)', !!same && !!direct && same.fit === direct.fit && same.eligibility === direct.eligibility && same.scopeKey === direct.scopeKey, { same, direct })
  const closed = matchClientsForNotice([gyeonggi], { ...row, period_text: '20261001 ~ 20261031', apply_end: '2026-10-31' }, '2026-11-30')
  check('CF-04 마감 지난 공고 → 맞는 업체 0', closed.length === 0)
  const sp = seasonPlan(corp({ customFields: [cf('결산월', '12월')] } as never), '2026-10-10')
  check('CF-05 시기 일정 — 공고 밖 후보만 · 날짜 가까운 순 · 받을 자료는 따로', sp.lines.length > 0 && sp.lines.every((l) => l.kind !== 'grant') &&
    sp.lines.every((l, i, a) => i === 0 || (a[i - 1].deadline ?? '9999') <= (l.deadline ?? '9999')) && Array.isArray(sp.asks), sp.lines.map((l) => [l.kind, l.deadline]))
  const cand = ms[0].candidate
  const rows = publishRows([{ clientId: 'gg', candidate: cand, title: '   경기 스마트공장   보급 안내 ' + '가'.repeat(90), reason: '' }], 'ws-1')
  check('CF-06 일괄 발행 줄 — 고친 제목(빈칸 정리 · 80자) · 빈 한 줄은 엔진 초안 · 내부 근거는 internal_note · 직접 고른 것(origin 은 DB 가 manual)',
    Array.from(rows[0].title).length === 80 && rows[0].title.startsWith('경기 스마트공장 보급 안내') && rows[0].reason === cand.reason && rows[0].notice_id === row.id && rows[0].workspace_id === 'ws-1' && rows[0].client_id === 'gg' && typeof rows[0].internal_note === 'string', rows[0])
  check('CF-07 다시 볼 까닭 일곱 가지 모두 사람 말', ['notice_changed', 'notice_cancelled', 'notice_closed', 'rule_suspended', 'rule_legal_ended', 'rule_review_overdue', 'rule_version_changed'].every((k) => !!REREVIEW_REASON_LABEL[k]))
}

console.log(`growthEngine: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
