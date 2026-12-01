/**
 * 중앙 성장관리(G6) — 순수 규칙 시험.
 *  CAT (Q42): 120개 serviceId 겹침 0 · 15분류 × 8 · 우선 규칙 40개 · 규칙 · 출처 서로 맞음 · 코드에 ACTIVE 0 · 보험 · 전문가 전용 자동 공개 0
 *  GATE (Q28 · Q42 · 0038): 미검증 규칙 fail closed — 등록된 서비스 · 고정 공개 정책 · ACTIVE(켠 사람) · 같은 판 전문가 검증 · 법령 시행 중 · 다시 볼 날 · 등록 · 전문 검증 출처가 모두 있어야만(DB 와 같은 까닭 이름)
 *  SIZE (Q35): 4/5 · 9/10명 경계 · 업종 모름 · 확인 안 된 직원 수 · 확인서 만료 · 충돌 · 1인 제조업
 *  FUND (Q36): 공식 제외만 INELIGIBLE · 중진공은 규모만으로 제외 0 · 위험 신호는 승인함 · 모든 후보 REVIEW_REQUIRED
 *  REV (Q38): 전년 동기간 10% · 20% · 0 · 결측 · 기간 불일치 · 가결산/확정 혼용
 *  ST (Q29 · Q40): 상태 전이 · 멱등 · 영구 숨김은 고객만 · 수동 발송 막힘 · 같은 열쇠 새 알림 0 · 서비스 전체 숨김 · 규칙 판 바뀌어도 그대로 · 30일 미확인
 */
import { readFileSync } from 'node:fs'
import { CATEGORY_ORDER, CONSULT_TOPICS, GROWTH_SERVICES, PRIORITY_IDS, serviceById } from '../growth/catalog'
import { GROWTH_RULES, liveGate, registryProblems, ruleBasis } from '../growth/rules'
import { OFFICIAL_SOURCES } from '../growth/sources'
import { classifySize, fundingCandidates, industryClassOf, revenueGrowthEvent, type SizeInput } from '../growth/companySize'
import { mayCreate, mayDispatch, scopeKeyOf, serviceMuted, suppressionKey, transition, unseenFollowup } from '../growth/itemState'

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

const TODAY = '2026-11-30'

/* ---------------- CAT ---------------- */
const ids = GROWTH_SERVICES.map((s) => s.id)
check('CAT-01 서비스 120개 · 번호 겹침 0', ids.length === 120 && new Set(ids).size === 120, ids.length)
check('CAT-02 15분류 × 8개', CATEGORY_ORDER.length === 15 && CATEGORY_ORDER.every((c) => GROWTH_SERVICES.filter((s) => s.category === c).length === 8))
check('CAT-03 우선 규칙 40개 · 모두 카탈로그에 · 규칙 줄 40', PRIORITY_IDS.length === 40 && new Set(PRIORITY_IDS).size === 40 && PRIORITY_IDS.every((id) => serviceById(id)?.priority) && GROWTH_RULES.length === 40)
check('CAT-04 레지스트리 문제 0(출처 번호 · 우선 규칙 · 겹침)', registryProblems().length === 0, registryProblems())
check('CAT-07 근거 종류 — 가결산 = 미래AI랩 권장 일정(의무 아님) · 확정 결산 = 법정 의무 · 경정청구 · 창업벤처 감면 · 인증 갱신 = 법령 혜택 · 맞춤 지원사업 = 공고 맞춤',
  ruleBasis('FIS01') === 'mirae_schedule' && ruleBasis('FIS02') === 'legal_obligation' && ruleBasis('TAX01') === 'legal_benefit' && ruleBasis('TAX03') === 'legal_benefit'
    && ruleBasis('CERT01') === 'legal_benefit' && ruleBasis('CERT02') === 'legal_benefit' && ruleBasis('CERT03') === 'legal_benefit' && ruleBasis('GOV01') === 'notice_match'
    && ruleBasis('FIS05') === 'practice' && ruleBasis('ZZZ99') === null)
check('CAT-08 권장 일정 규칙(가결산)은 공식 출처가 없어 혼자서는 자동 공개 관문을 못 지난다(no_official_source) — 사람이 승인한 것만 고객에게',
  liveGate('FIS01', { serviceId: 'FIS01', status: 'ACTIVE', publication: 'PUBLIC_AUTO', ruleVersion: '0.1.0', sourceIds: [], verifiedAt: '2026-12-01', verifiedBy: 'u', reviewDue: '2027-01-01', expertVerifiedAt: '2026-12-01', expertVerifiedBy: 'u', expertVerifiedVersion: '0.1.0', legalFrom: '2026-01-01' }, '2026-12-01').blocks.includes('no_official_source'))
check('CAT-05 코드에 ACTIVE 0 — 켜는 것은 DB 검증 기록으로만', GROWTH_SERVICES.every((s) => s.verification !== 'ACTIVE'))
{
  // 독립 검토 P2-4: DB(0037 growth_expert_only)의 전문가 전용 목록 = 카탈로그 EXPERT_ONLY — 하나가 바뀌면 다른 쪽도
  const sql = readFileSync('supabase/migrations/20261130000037_growth_core.sql', 'utf8')
  const m = /growth_expert_only\(p_service_id text\)[\s\S]*?in \(([^)]*)\)/.exec(sql)
  const inSql = (m?.[1] ?? '').match(/'([A-Z]+\d{2})'/g)?.map((x) => x.replace(/'/g, '')).sort() ?? []
  const inCode = GROWTH_SERVICES.filter((s) => s.publication === 'EXPERT_ONLY').map((s) => s.id).sort()
  check('CAT-05b DB 전문가 전용 목록 = 카탈로그 EXPERT_ONLY(켜기 · 승인 · 자동 공개 막힘이 같은 목록)', inSql.length > 0 && JSON.stringify(inSql) === JSON.stringify(inCode), { inSql, inCode })
}
{
  // 0038 서비스 등록부 씨앗(120줄) = 카탈로그 — 번호 · 분류 · 이름 · 공개 정책 · 범위 · 우선 · 전문가 전용 · 보험 · 법정 의무가 한 글자도 다르지 않게
  const sql = readFileSync('supabase/migrations/20261130000038_growth_phase2.sql', 'utf8')
  const seed = [...sql.matchAll(/^  \('([A-Z]+\d{2})', '([A-Z]+)', '([^']*)', '([A-Z_]+)', '([a-z_]+)', (true|false), (true|false), (true|false), (true|false)\)/gm)].map((m) => m.slice(1).join('|'))
  const code = GROWTH_SERVICES.map((x) => [x.id, x.category, x.label, x.publication, x.scope, x.priority, x.publication === 'EXPERT_ONLY', !!x.insurance, !!x.obligation].join('|'))
  check('CAT-05c DB 서비스 등록부(0038) = 카탈로그 120줄 그대로', seed.length === 120 && JSON.stringify(seed) === JSON.stringify(code), { n: seed.length, diff: code.filter((x) => !seed.includes(x)).slice(0, 3) })
  // 출처 등록부 = 0038 씨앗 위에 0039 고친 줄 · 새 줄(원문 확인 반영 · 벤처 두 판 · 내부 기준)을 얹은 것 — 코드 출처와 한 글자도 다르지 않게(종류 · 한계 글까지)
  const sql39 = readFileSync('supabase/migrations/20261201000039_growth_phase3.sql', 'utf8')
  const rowRe = /^  \('([LM]\d{2})', '([^']*)', '([^']*)', '([a-z]+)', '(\d{4}-\d{2}-\d{2})', '(\d{4}-\d{2}-\d{2})', '([^']*)'(?:, '([a-z]+)')?\)/gm
  const merged = new Map<string, string>()
  for (const m of sql.matchAll(rowRe)) merged.set(m[1], [m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8] ?? 'official'].join('|'))
  const n38 = merged.size
  for (const m of sql39.matchAll(rowRe)) merged.set(m[1], [m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8] ?? 'official'].join('|'))
  const srcSeed = [...merged.values()]
  const srcCode = OFFICIAL_SOURCES.map((x) => [x.id, x.title, x.url, x.scope, x.checkedAt, x.reviewDue, x.limits, x.kind ?? 'official'].join('|'))
  check('CAT-05d DB 출처 등록부(0038 18줄 + 0039 고침 · 새 줄) = 코드 출처 21줄(종류 · 한계 글까지)', n38 === 18 && srcSeed.length === 21 && JSON.stringify(srcSeed) === JSON.stringify(srcCode),
    { n38, n: srcSeed.length, diff: srcCode.filter((x) => !srcSeed.includes(x)).map((x) => x.slice(0, 60)) })
  check('CAT-05e 법정 의무 8 · 전문가 전용과 겹치지 않음', GROWTH_SERVICES.filter((x) => x.obligation).length === 8 && GROWTH_SERVICES.every((x) => !(x.obligation && x.publication === 'EXPERT_ONLY')))
}
check('CAT-06 우선 규칙은 REVIEW_REQUIRED · 나머지는 DRAFT · 전문가 전용은 EXPERT_ONLY', GROWTH_SERVICES.every((s) => (s.publication === 'EXPERT_ONLY' ? s.verification === 'EXPERT_ONLY' : s.priority ? s.verification === 'REVIEW_REQUIRED' : s.verification === 'DRAFT')))
check('CAT-07 보험은 하나(RISK08) · 전문가 전용', GROWTH_SERVICES.filter((s) => s.insurance).map((s) => s.id).join() === 'RISK08' && serviceById('RISK08')?.publication === 'EXPERT_ONLY')
check('CAT-08 가업승계 · 주식소각 · M&A 는 전문가 전용', ['VALUE06', 'VALUE07', 'VALUE08'].every((id) => serviceById(id)?.publication === 'EXPERT_ONLY'))
check('CAT-09 가지급금 · 가수금 · 이익잉여금 · 기관별 정책금융은 담당자 승인', ['FIS05', 'FIS06', 'FIS07', 'FIN01', 'FIN05', 'FIN06', 'PAY03'].every((id) => serviceById(id)?.publication === 'REVIEW_REQUIRED'))
check('CAT-10 상담 주제 10가지 · 서비스의 상담 주제는 모두 그 안', CONSULT_TOPICS.length === 10 && GROWTH_SERVICES.every((s) => s.consultTopic === null || CONSULT_TOPICS.includes(s.consultTopic)))
check('CAT-11 출처 21개 — 공식 20(L01~L20) · 내부 기준 1(M01) · 처음엔 전문 검증(full) 0',
  OFFICIAL_SOURCES.length === 21 && OFFICIAL_SOURCES.filter((s) => (s.kind ?? 'official') === 'official').every((s) => /^L\d{2}$/.test(s.id) && s.url.startsWith('https://')) &&
    OFFICIAL_SOURCES.filter((s) => s.kind === 'internal').map((s) => s.id).join() === 'M01' && OFFICIAL_SOURCES.every((s) => s.scope !== 'full'))
check('CAT-11b 벤처기업확인요령 두 판(제2025-28호 2025-04-01 시행 · 제2026-68호 2026-08-20 시행)은 따로 · 벤처 인증 규칙(CERT01)이 둘 다 가리킴',
  /제2025-28호 · 2025-04-01 시행/.test(OFFICIAL_SOURCES.find((s) => s.id === 'L19')?.title ?? '') && /제2026-68호 · 2026-08-20 시행/.test(OFFICIAL_SOURCES.find((s) => s.id === 'L20')?.title ?? '') &&
    JSON.stringify(GROWTH_RULES.find((r) => r.serviceId === 'CERT01')?.sourceIds) === '["L19","L20"]')
check('CAT-11c 내부 기준(M01)은 가결산(FIS01 · 미래AI랩 권장 일정 · 법정 의무 아님)에만 · 법령 규칙에 붙은 내부 기준 0 · 레지스트리 문제 0',
  GROWTH_RULES.filter((r) => r.sourceIds.includes('M01')).map((r) => r.serviceId).join() === 'FIS01' && ruleBasis('FIS01') === 'mirae_schedule' && !serviceById('FIS01')?.obligation &&
    registryProblems().length === 0, registryProblems())
check('CAT-12 창업벤처 감면 규칙 끝 2027-12-31(법정 일몰)', GROWTH_RULES.find((r) => r.serviceId === 'TAX03')?.effectiveTo === '2027-12-31')

/* ---------------- GATE ---------------- */
// 완전히 갖춘 줄 — 여기서 한 칸씩 빼며 그 까닭 하나만 나오는지 본다(DB growth_rule_blocks 와 같은 이름)
type Row = Parameters<typeof liveGate>[1]
const FULL_SRC = OFFICIAL_SOURCES.map((x) => ({ id: x.id, scope: 'full' as const, reviewDue: '2026-12-31', verifiedAt: '2026-11-30', verifiedBy: 'u1' }))
const active = (serviceId: string, extra: Partial<NonNullable<Row>> = {}): NonNullable<Row> => ({
  serviceId, status: 'ACTIVE', publication: serviceById(serviceId)?.publication ?? null, ruleVersion: '1.0.0', sourceIds: ['L08'],
  verifiedAt: '2026-11-30', verifiedBy: 'u1', reviewDue: '2026-12-31',
  expertVerifiedAt: '2026-11-30', expertVerifiedBy: 'u1', expertVerifiedVersion: '1.0.0', legalFrom: '2026-01-01', legalTo: null, ...extra,
})
const g = (id: string, row: Row, today = TODAY, src = FULL_SRC) => liveGate(id, row, today, src).blocks.join()
check('GATE-00 다 갖춘 줄 = 자동 공개(까닭 0)', liveGate('GOV01', active('GOV01'), TODAY, FULL_SRC).ok, g('GOV01', active('GOV01')))
check('GATE-01 DB 줄 없음 = 자동 공개 안 됨(fail closed) — 켜짐 · 전문가 검증 · 다시 볼 날 · 법령 · 출처 모두 없음',
  g('GOV01', null) === 'not_active,not_expert_verified,no_review_due,legal_not_started,no_official_source', g('GOV01', null))
check('GATE-02 ACTIVE 여도 출처가 전문 검증 전이면 막힘(코드 출처 = 일부 확인)', liveGate('GOV01', active('GOV01'), TODAY).blocks.join() === 'source_not_full', liveGate('GOV01', active('GOV01'), TODAY).blocks)
check('GATE-03 ACTIVE 인데 켠 사람 · 때 없으면 막힘', g('GOV01', active('GOV01', { verifiedBy: null })) === 'not_verified_by_person')
check('GATE-04 다시 볼 날 지나면 막힘 · 없으면 막힘', g('GOV01', active('GOV01', { reviewDue: '2026-11-01' })) === 'review_overdue' && g('GOV01', active('GOV01', { reviewDue: null })) === 'no_review_due')
check('GATE-05 담당자 승인 등급은 ACTIVE 여도 자동 공개 0', g('FIN05', active('FIN05')) === 'not_public_auto')
check('GATE-06 보험 · 전문가 전용은 어떤 경우도 자동 공개 0', g('RISK08', active('RISK08')).startsWith('insurance,expert_only') && g('VALUE06', active('VALUE06')) === 'expert_only')
check('GATE-07 공식 출처를 아직 못 붙인 규칙은 막힘', g('CERT01', active('CERT01', { sourceIds: [] })) === 'no_official_source')
check('GATE-08 법령 적용 끝난 규칙은 막힘 · 시행 전도 막힘', g('TAX03', active('TAX03', { legalTo: '2027-12-31' }), '2028-01-02') === 'not_public_auto,review_overdue,legal_ended,source_overdue'
  && g('GOV01', active('GOV01', { legalFrom: '2026-12-01' })) === 'legal_not_started', g('TAX03', active('TAX03', { legalTo: '2027-12-31' }), '2028-01-02'))
check('GATE-09 없는 서비스 번호', liveGate('ZZZ99', null, TODAY).blocks.join() === 'unknown_service')
check('GATE-10 임의 출처 번호(L99) — 등록되지 않은 출처로 막힘', g('GOV01', active('GOV01', { sourceIds: ['L08', 'L99'] })) === 'source_unknown')
check('GATE-11 공개 정책 바꿔치기(승인 서비스 줄을 PUBLIC_AUTO 로) — 정책 불일치로도 막힘', g('FIN05', active('FIN05', { publication: 'PUBLIC_AUTO' })) === 'not_public_auto,publication_mismatch')
check('GATE-12 전문가 검증 없음 · 다른 판 검증', g('GOV01', active('GOV01', { expertVerifiedAt: null })) === 'not_expert_verified' && g('GOV01', active('GOV01', { expertVerifiedVersion: '0.9.0' })) === 'version_mismatch')
check('GATE-13 출처 다시 볼 날 지남 · 출처 검증한 사람 없음',
  g('GOV01', active('GOV01'), TODAY, FULL_SRC.map((x) => ({ ...x, reviewDue: '2026-11-01' }))) === 'source_overdue'
  && g('GOV01', active('GOV01'), TODAY, FULL_SRC.map((x) => ({ ...x, verifiedBy: null }))) === 'source_not_full')
check('GATE-14 멈춘 규칙(SUSPENDED)은 켜짐 아님', g('GOV01', active('GOV01', { status: 'SUSPENDED' })) === 'not_active')

/* ---------------- SIZE ---------------- */
const si = (p: Partial<SizeInput>): SizeInput => ({ industryClass: 'mfg_like', ordinaryEmployees: null, employeesConfirmed: true, certificate: null, smallByRevenue: 'YES', today: TODAY, ...p })
check('SIZE-01 제조업 9명 = 소상공인 · 10명 = 아님(소기업 확인됨)', classifySize(si({ ordinaryEmployees: 9 })).microBusinessStatus === 'YES' && classifySize(si({ ordinaryEmployees: 10 })).microBusinessStatus === 'NO')
check('SIZE-02 그 밖 업종 4명 = 소상공인 · 5명 = 아님', classifySize(si({ industryClass: 'other', ordinaryEmployees: 4 })).microBusinessStatus === 'YES' && classifySize(si({ industryClass: 'other', ordinaryEmployees: 5 })).microBusinessStatus === 'NO')
check('SIZE-03 업종 모름 · 7명 = UNKNOWN · 3명 = YES · 12명 = NO', classifySize(si({ industryClass: null, ordinaryEmployees: 7 })).microBusinessStatus === 'UNKNOWN' && classifySize(si({ industryClass: null, ordinaryEmployees: 3 })).microBusinessStatus === 'YES' && classifySize(si({ industryClass: null, ordinaryEmployees: 12 })).microBusinessStatus === 'NO')
check('SIZE-04 직원 수가 법정 상시근로자로 확인 전 = UNKNOWN(총원 · 4대보험 숫자만으로 확정 0)', classifySize(si({ ordinaryEmployees: 3, employeesConfirmed: false })).microBusinessStatus === 'UNKNOWN')
check('SIZE-05 소기업 여부 모름이면 소상공인도 확정 0(직원 3명이어도)', classifySize(si({ smallByRevenue: 'UNKNOWN', ordinaryEmployees: 3 })).microBusinessStatus === 'UNKNOWN' && classifySize(si({ smallByRevenue: 'UNKNOWN', ordinaryEmployees: 3 })).smeStatus === 'UNKNOWN')
check('SIZE-06 소기업은 중소기업 — 둘을 배타로 두지 않음', classifySize(si({ ordinaryEmployees: 3 })).smeStatus === 'YES' && classifySize(si({ ordinaryEmployees: 3 })).smallEnterpriseStatus === 'YES')
const cert = { classification: '소기업(소상공인)' as const, issuedAt: '2026-04-01', validTo: '2027-03-31', confirmed: true }
check('SIZE-07 유효한 확인서(확인됨) = 분류 그대로 · 중소기업 YES', classifySize(si({ smallByRevenue: 'UNKNOWN', certificate: cert, ordinaryEmployees: 2 })).microBusinessStatus === 'YES' && classifySize(si({ smallByRevenue: 'UNKNOWN', certificate: cert })).certificateState === 'valid')
check('SIZE-08 만료된 확인서 = 판정에 안 씀 · 만료 표시', classifySize(si({ smallByRevenue: 'UNKNOWN', certificate: { ...cert, validTo: '2026-03-31' }, ordinaryEmployees: 2 })).certificateState === 'expired' && classifySize(si({ smallByRevenue: 'UNKNOWN', certificate: { ...cert, validTo: '2026-03-31' }, ordinaryEmployees: 2 })).microBusinessStatus === 'UNKNOWN')
check('SIZE-09 서류 읽기만 한 확인서(확인 전) = 판정에 안 씀', classifySize(si({ smallByRevenue: 'UNKNOWN', certificate: { ...cert, confirmed: false }, ordinaryEmployees: 2 })).certificateState === 'unconfirmed' && classifySize(si({ smallByRevenue: 'UNKNOWN', certificate: { ...cert, confirmed: false }, ordinaryEmployees: 2 })).microBusinessStatus === 'UNKNOWN')
check('SIZE-10 확인서 소상공인 vs 확인된 상시근로자 12명(제조) = 충돌 · UNKNOWN', classifySize(si({ certificate: cert, ordinaryEmployees: 12 })).certificateState === 'conflict' && classifySize(si({ certificate: cert, ordinaryEmployees: 12 })).microBusinessStatus === 'UNKNOWN')
check('SIZE-11 업종 글 읽기 — 제조 · 도소매 · 둘 다 · 빈 칸', industryClassOf('제조업 / 금속가공') === 'mfg_like' && industryClassOf('도소매') === 'other' && industryClassOf('제조 · 도매') === null && industryClassOf('') === null)
check('SIZE-12 중기업 확인서 = 소기업 NO · 소상공인 NO', classifySize(si({ smallByRevenue: 'UNKNOWN', certificate: { ...cert, classification: '중기업' }, ordinaryEmployees: 2 })).microBusinessStatus === 'NO')

/* ---------------- FUND ---------------- */
const fc = (size = classifySize(si({ ordinaryEmployees: 1 })), industryClass: 'mfg_like' | 'other' | null = 'mfg_like', innovation: 'UNKNOWN' | 'SELF_REPORTED' | 'AGENCY_CONFIRMED' = 'UNKNOWN', risk: string[] = []) => fundingCandidates({ size, industryClass, innovation, riskSignals: risk })
const one = fc()
check('FUND-01 1인 제조업(소상공인) — 중진공 INELIGIBLE 0(예외 확인 대상)', one.find((c) => c.agency === 'kosmes')?.eligibility === 'UNKNOWN' && !one.some((c) => c.agency === 'kosmes' && c.eligibility === 'INELIGIBLE'))
check('FUND-02 소상공인 확인 = 소진공 사전 후보', one.find((c) => c.agency === 'semas')?.eligibility === 'ELIGIBLE_PRECHECK')
const big = fc(classifySize(si({ ordinaryEmployees: 30 })))
check('FUND-03 소상공인 아님(확인됨) = 소진공만 INELIGIBLE · 다른 기관은 후보로 남음', big.filter((c) => c.eligibility === 'INELIGIBLE').map((c) => c.agency).join() === 'semas' && ['kodit', 'kibo', 'regional', 'kosmes'].every((a) => big.find((c) => c.agency === a)?.eligibility === 'ELIGIBLE_PRECHECK'))
const unk = fc(classifySize(si({ ordinaryEmployees: null, smallByRevenue: 'UNKNOWN' })))
check('FUND-04 모르면 INELIGIBLE 0(경험칙 · 결측으로 탈락 확정 금지)', unk.every((c) => c.eligibility !== 'INELIGIBLE'))
check('FUND-05 모든 기관 후보는 담당자 승인(REVIEW_REQUIRED)', [...one, ...big, ...unk].every((c) => c.publication === 'REVIEW_REQUIRED'))
const svc = fc(classifySize(si({ industryClass: 'other', ordinaryEmployees: 2 })), 'other', 'SELF_REPORTED')
check('FUND-06 서비스업 소상공인 · 혁신성장 자체 체크 = 확정 금지 문구', (svc.find((c) => c.agency === 'kosmes')?.reasons[0] ?? '').includes('자체 체크로 확정 금지'))
check('FUND-07 위험 신호는 제외가 아니라 확인 필요 줄로', fc(undefined, 'mfg_like', 'UNKNOWN', ['국세 체납']).every((c) => c.reasons.some((x) => x.includes('국세 체납'))) && fc(undefined, 'mfg_like', 'UNKNOWN', ['국세 체납']).filter((c) => c.eligibility === 'INELIGIBLE').length === 0)
check('FUND-08 지역신보 — 인원수로 제외 0(직원 30명이어도 후보)', big.find((c) => c.agency === 'regional')?.eligibility === 'ELIGIBLE_PRECHECK')

/* ---------------- REV ---------------- */
const P = (amount: number | null, from: string, to: string, final = true) => ({ amount, from, to, final })
check('REV-01 20% 이상 = 우선 내부 검토', revenueGrowthEvent(P(100, '2025-01', '2025-06'), P(125, '2026-01', '2026-06')).event === 'priority20')
check('REV-02 10~20% = 후보', revenueGrowthEvent(P(100, '2025-01', '2025-06'), P(112, '2026-01', '2026-06')).event === 'candidate10')
check('REV-03 10% 미만 = 없음', revenueGrowthEvent(P(100, '2025-01', '2025-06'), P(105, '2026-01', '2026-06')).event === 'none')
check('REV-04 전년 0 · 결측 = 확정 금지', revenueGrowthEvent(P(0, '2025-01', '2025-06'), P(50, '2026-01', '2026-06')).event === 'unknown' && revenueGrowthEvent(null, P(50, '2026-01', '2026-06')).event === 'unknown')
check('REV-05 기간 불일치 = 확정 금지', revenueGrowthEvent(P(100, '2025-01', '2025-06'), P(130, '2026-01', '2026-09')).event === 'unknown')
check('REV-06 가결산 vs 확정 섞기 = 확정 금지', revenueGrowthEvent(P(100, '2025-01', '2025-06', true), P(130, '2026-01', '2026-06', false)).event === 'unknown')

/* ---------------- ST ---------------- */
const S = (state: Parameters<typeof transition>[0]['state'], snoozeUntil: string | null = null) => ({ state, snoozeUntil })
check('ST-01 고객 확인 · 관심 · 같은 상태 다시 = 그대로(멱등)', transition(S('new'), 'acknowledged', 'customer', TODAY).ok && JSON.stringify(transition(S('interested'), 'interested', 'customer', TODAY)) === JSON.stringify({ ok: true, value: S('interested') }))
check('ST-02 영구 숨김은 담당자가 못 풂 · 고객 [복원] 만', !transition(S('hidden'), 'in_progress', 'staff', TODAY).ok && !transition(S('hidden'), 'restore', 'staff', TODAY).ok && (transition(S('hidden'), 'restore', 'customer', TODAY) as { ok: true; value: { state: string } }).value.state === 'acknowledged')
check('ST-03 고객은 진행 중을 못 만듦 · 담당자는 숨김을 못 만듦 · 고객 완료 · 전문가와 확인함은 됨(0038)', !transition(S('new'), 'in_progress', 'customer', TODAY).ok && !transition(S('new'), 'hidden', 'staff', TODAY).ok
  && transition(S('new'), 'done', 'customer', TODAY).ok && transition(S('new'), 'expert_reviewed', 'customer', TODAY).ok)
check('ST-03b 완료 · 이미 신청 · 전문가와 확인함도 고객이 되살림 → 확인함', ['done', 'already_applied', 'expert_reviewed'].every((st) => (transition(S(st as never), 'restore', 'customer', TODAY) as { ok: true; value: { state: string } }).value.state === 'acknowledged'))
check('ST-03c 법정 의무 — 숨김 · 해당 없음 막힘 · 보류 기본 30일 · 31일 막힘 · 완료 · 이미 신청은 됨',
  (transition(S('new'), 'hidden', 'customer', TODAY, undefined, { obligation: true }) as { ok: false; error: string }).error === 'obligation'
  && !transition(S('new'), 'not_applicable', 'customer', TODAY, undefined, { obligation: true }).ok
  && (transition(S('new'), 'snoozed', 'customer', TODAY, undefined, { obligation: true }) as { ok: true; value: { snoozeUntil: string } }).value.snoozeUntil === '2026-12-30'
  && !transition(S('new'), 'snoozed', 'customer', TODAY, 31, { obligation: true }).ok
  && transition(S('new'), 'done', 'customer', TODAY, undefined, { obligation: true }).ok && transition(S('new'), 'already_applied', 'customer', TODAY, undefined, { obligation: true }).ok)
const snz = transition(S('new'), 'snoozed', 'customer', TODAY) as { ok: true; value: { snoozeUntil: string } }
check('ST-04 나중에 보기 기본 90일 · 1~365일만', snz.value.snoozeUntil === '2027-02-28' && !transition(S('new'), 'snoozed', 'customer', TODAY, 0).ok)
check('ST-05 만료된 것은 다시 열지 않음', !transition(S('expired'), 'acknowledged', 'customer', TODAY).ok)
check('ST-06 수동 발송 — 영구 숨김 · 해당 없음 · 보류 중이면 막힘 · 보류 끝나면 됨', !mayDispatch(S('hidden'), TODAY) && !mayDispatch(S('not_applicable'), TODAY) && !mayDispatch(S('snoozed', '2027-01-01'), TODAY) && mayDispatch(S('snoozed', '2026-11-01'), TODAY))
const k = scopeKeyOf('notice', { noticeId: 'PBLN_1' }) as string
const existing = [{ key: suppressionKey('GOV01', k), state: 'hidden' as const, snoozeUntil: null }]
check('ST-07 같은 공고 다시 받음 = 새 알림 0(어느 상태든)', !mayCreate(existing, 'GOV01', k).ok && mayCreate(existing, 'GOV01', 'notice:PBLN_2').ok)
check('ST-08 서비스 전체 숨김(*) = 새 과세연도도 만들지 않음', !mayCreate([{ key: suppressionKey('TAX01', '*'), state: 'hidden', snoozeUntil: null }], 'TAX01', scopeKeyOf('tax_year', { taxYear: 2026, taxType: 'corp' }) as string).ok)
check('ST-08b 서비스 숨김 표 — 숨김은 새 공고도 막음 · 보류는 끝날까지만 · 법정 의무는 늘 만듦',
  !mayCreate([], 'GOV06', 'notice:PBLN_9', [{ serviceId: 'GOV06', state: 'hidden', until: null }], TODAY).ok
  && !mayCreate([], 'GOV06', 'notice:PBLN_9', [{ serviceId: 'GOV06', state: 'snoozed', until: '2026-12-30' }], TODAY).ok
  && mayCreate([], 'GOV06', 'notice:PBLN_9', [{ serviceId: 'GOV06', state: 'snoozed', until: '2026-11-30' }], TODAY).ok
  && mayCreate([], 'LAB03', 'year:2027', [{ serviceId: 'LAB03', state: 'hidden', until: null }], TODAY, true).ok
  && !serviceMuted([{ serviceId: 'LAB03', state: 'hidden', until: null }], 'LAB03', TODAY, true))
check('ST-09 경정청구는 과세연도 · 세목별 열쇠 · 인증은 종류 + 유효기간', scopeKeyOf('tax_year', { taxYear: 2025, taxType: 'corp' }) === 'tax:corp:2025' && scopeKeyOf('cert_validity', { certKind: 'venture', validTo: '2027-05-01' }) === 'cert:venture:2027-05-01' && scopeKeyOf('tax_year', { taxYear: 2025 }) === null)
check('ST-10 열쇠에 규칙 판이 없음 — 판이 바뀌어도 숨김 그대로', !suppressionKey('GOV01', k).includes('0.1.0'))
check('ST-11 30일 미확인 = 담당자 후속 후보 · 열 것이 없으면 0', unseenFollowup('2026-10-30', 2, TODAY) && !unseenFollowup('2026-11-15', 2, TODAY) && !unseenFollowup(null, 0, TODAY) && unseenFollowup(null, 1, TODAY))

console.log(`\ngrowthNetwork: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
