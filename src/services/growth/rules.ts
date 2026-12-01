/**
 * 중앙 성장관리 우선 규칙 40개 레지스트리 + 자동 발행 관문(G6).
 *
 * 규칙 종류를 섞지 않는다: legal(법령 · 공식 공고) · fact(고객이 확인한 사실) · policy(미래AI랩 제품 결정) · practice(내부 경험칙 — 이 파일에 숫자를 적지 않는다).
 * 관문(liveGate)은 '안 된다' 가 기본이다(fail closed): 등록된 서비스 · 공개 등급 PUBLIC_AUTO · 보험 · 전문가 전용 아님 · DB 에서 ACTIVE(켠 사람 · 때)
 * + 같은 판의 전문가 검증(사람 · 때) · 법령 시행 중 · 다시 볼 날 안 지남 · 연결된 공식 출처가 모두 등록 · 전문 검증(full) · 다시 볼 날 안 지남일 때만 자동 공개.
 * 하나라도 빠지면 담당자 승인함으로 간다. DB(0038 growth_rule_blocks)가 같은 조건을 늘 다시 본다.
 */
import { GROWTH_SERVICES, PRIORITY_IDS, serviceById, type Publication, type Verification } from './catalog'
import { INTERNAL_SOURCE_CATEGORIES, OFFICIAL_SOURCES, sourceKind, type SourceScope } from './sources'

export type RuleKind = 'legal' | 'fact' | 'policy' | 'practice'

export interface GrowthRule {
  serviceId: string
  version: string
  kinds: RuleKind[]
  /** 공식 출처 번호(sources.ts) — 비어 있으면 아직 공식 근거를 붙이지 못한 규칙(자동 발행 불가) */
  sourceIds: string[]
  /** 판정에 쓰는 업체 칸(기존 업체 기록 · 사실 창고 열쇠) — 모르면 UNKNOWN(0 · false 와 다르다) */
  profileFields: string[]
  /** 언제 후보가 되는가(내부 설명 · 고객에게 그대로 보내지 않는다) */
  trigger: string
  /** 아직 확인하지 못한 것 — 이것이 남아 있으면 ACTIVE 로 올리지 않는다 */
  verifyNeeded: string[]
  effectiveFrom: string
  effectiveTo: string | null
}

const V = '0.1.0'
const FROM = '2026-11-30'

const r = (serviceId: string, kinds: RuleKind[], sourceIds: string[], profileFields: string[], trigger: string, verifyNeeded: string[], effectiveTo: string | null = null): GrowthRule => ({
  serviceId,
  version: V,
  kinds,
  sourceIds,
  profileFields,
  trigger,
  verifyNeeded,
  effectiveFrom: FROM,
  effectiveTo,
})

const FIN_FIELDS = ['businessType', 'establishedAt', 'industry', 'revenue', 'employeeCount', 'liabilities', 'guarantees']
const FIN_VERIFY = ['기관 · 상품별 최신 공고 전문', '중복 · 병행 · 전환 조건', '기존 보증 잔액 기록 방식']

export const GROWTH_RULES: readonly GrowthRule[] = [
  r('FIN01', ['legal', 'practice'], ['L15'], FIN_FIELDS, '매출 · 재무 이벤트(전년 동기간 대비 증가 · 흑자전환 · 보증 상환) 뒤 내부 검토 후보', FIN_VERIFY),
  r('FIN02', ['legal', 'practice'], [], FIN_FIELDS, '기술 · 사업화 증빙이 있는 초기 기업 내부 검토 후보', ['신보 스타트업 프로그램 공식 조건', ...FIN_VERIFY]),
  r('FIN03', ['legal', 'practice'], [], FIN_FIELDS, '기술 · 사업화 증빙(특허 · 실증 · 계약) 확인 뒤 내부 검토 후보', ['기보 상품별 공식 조건', ...FIN_VERIFY]),
  r('FIN04', ['legal', 'practice'], ['L11', 'L12'], FIN_FIELDS, '지역 · 상품별 자격 확인 대상(인원수만으로 제외 금지)', ['지역재단별 상품', ...FIN_VERIFY]),
  r('FIN05', ['legal', 'practice'], ['L06', 'L13', 'L14', 'L16', 'L18'], FIN_FIELDS, '자금별 자격 · 소상공인 예외(제조 · 혁신성장 등) 확인 대상', ['자금별 별표 · 분야 코드', ...FIN_VERIFY]),
  r('FIN06', ['legal', 'practice'], ['L07', 'L11', 'L12', 'L17'], FIN_FIELDS, '소상공인 자격(업종별 상시근로자) 확인 대상', ['자금별 세부 조건', ...FIN_VERIFY]),
  r('FIN07', ['practice'], [], FIN_FIELDS, '인증 · 담보 · 금리 우대 검토 후보', ['은행 상품별 조건(공식 출처 없음)']),
  r('FIN08', ['legal', 'fact'], ['L15'], ['liabilities', 'guarantees'], '보증 · 대출 만기 90일 전 · 전환 검토 요청 시', ['유형별 병행 제한 공식 확인']),
  ...['GOV01', 'GOV02', 'GOV03', 'GOV04', 'GOV05', 'GOV06'].map((id) =>
    r(id, ['legal', 'fact'], ['L08'], ['region', 'industry', 'establishedAt', 'employeeCount', 'revenue', 'certs'], '기업마당 공고 중 지역 · 업종 · 업력 · 규모 조건이 명시적으로 맞는 공고(모르는 조건은 추가 확인)', ['기업마당 운영 키 응답 · 쪽 나눔 · 이용조건', '공고 글 조건 읽기 정확도']),
  ),
  r('CERT01', ['legal', 'policy'], ['L19', 'L20'], ['establishedAt', 'certs', 'industry'], '미보유 · 창업 초기부터 안내 · 2년차 강화 · 3년 도달 전 기한 위험', ['벤처기업법 · 확인 유형별 공식 요건', '확인 리드타임(보장 아님)']),
  r('CERT02', ['legal'], ['L04'], ['establishedAt', 'certs', 'industry'], '업력 3년 도달 90일 전 사전 준비', ['업력 산정 예외 · 제외 업종']),
  r('CERT03', ['legal'], ['L03'], ['establishedAt', 'certs', 'industry'], '업력 3년 · 대상 업종 확인 뒤', ['평가 · 제외 세부']),
  r('CERT06', ['legal'], [], ['representativeGender', 'certs'], '여성 대표 · 미보유', ['여성기업 확인 공식 요건(대표 성별은 대표가 고른 값만)']),
  r('RD01', ['legal'], ['L05'], ['employeeCount', 'researchers', 'certs'], '실제 R&D · 전담요원 · 전용 공간이 확인될 때 검토', ['기업유형별 인원 요건 · 예외']),
  r('RD02', ['legal'], ['L05'], ['employeeCount', 'researchers', 'certs'], '연구소 요건 미달 · 전담부서 1명 요건 검토', ['기업유형별 예외']),
  r('RD08', ['legal'], ['L05'], ['certs', 'researchers'], '연구조직 보유 · 변경신고 · 사후관리 주기', ['변경신고 기한 · 취소 사유']),
  r('IP01', ['policy'], [], ['industry'], '핵심 기술 · 제품과 연결된 아이디어가 있을 때(출원과 등록 구분)', ['IP 관련 지원사업 연결']),
  r('IP02', ['policy'], [], ['industry'], '출원 뒤 심사 · 등록 단계', ['등록 유지 일정']),
  r('TAX01', ['legal', 'fact'], ['L02'], ['taxFilings', 'businessType', 'fiscalYearEnd'], '실제 신고 이력이 있는 과세연도(신고 여부 모르면 먼저 확인) · 과세연도별 한 번', ['세목별 기한 · 후발적 사유'],),
  r('TAX02', ['legal', 'fact'], ['L01'], ['establishedAt', 'industry', 'region', 'businessType'], '창업 후 5개 과세연도 안 · 업종 · 지역 확인', ['시행령 업종 · 지역 판정 전문']),
  r('TAX03', ['legal', 'fact'], ['L01'], ['establishedAt', 'certs', 'industry'], '창업 후 3년 안 벤처확인 · 2027-12-31 까지 확인(법정 일몰 별도 계산)', ['기산 · 제1항 제외 · 취소/만료 · 법인전환'], '2027-12-31'),
  r('TAX04', ['legal'], [], ['industry', 'region', 'revenue'], '중소기업 특별세액감면 업종 · 지역 확인 대상', ['조특법 제7조 전문']),
  r('TAX05', ['legal'], [], ['certs', 'researchers'], '연구조직 · 연구개발비 증빙이 있을 때', ['공제율 · 대상 비용 전문']),
  r('TAX06', ['legal', 'fact'], [], ['employeeCount', 'hires'], '상시근로자 증가 · 청년 등 채용이 확인될 때', ['과세연도별 제도 전문']),
  r('TAX07', ['legal'], [], ['investments'], '사업용 자산 투자가 확인될 때', ['투자 세액공제 전문']),
  r('TAX08', ['legal', 'fact'], [], ['taxFilings', 'losses'], '결손 · 이월공제 기록이 있을 때', ['이월 기간 · 한도 전문']),
  r('FIS01', ['policy'], ['M01'], ['fiscalYearEnd'], '결산월 기준 9월 중순 사전 안내 · 10월 집중 · 미완료 시 12월 중순까지(기본 14일 간격 · 조정 가능)', ['결산월이 12월이 아닌 기업의 상대 날짜']),
  r('FIS02', ['policy'], [], ['fiscalYearEnd'], '결산월 뒤 확정 결산 · 신고 일정(법정 일정은 공식 자료로)', ['국세청 최신 신고 일정 · 공휴일']),
  r('FIS05', ['practice'], [], ['taxProfile'], '가지급금 기록이 있을 때 내부 후보만(잔액 자체를 문제로 단정 금지)', ['내부 검토 기준 문서화']),
  r('FIS06', ['practice'], [], ['taxProfile'], '가수금 기록이 있을 때 내부 후보만', ['내부 검토 기준 문서화']),
  r('FIS07', ['practice'], [], ['taxProfile'], '이익잉여금 · 배당 가능 이익 기록이 있을 때 내부 후보만', ['적법 절차 · 세금 검토 체크리스트']),
  r('CORP03', ['legal', 'fact'], [], ['officerTermEnd'], '등기 임원 임기 만료 90일 전', ['상법 임기 · 변경등기 기한 전문']),
  r('CORP04', ['legal', 'fact'], [], ['fiscalYearEnd', 'businessType'], '법인 · 결산월 뒤 정기주주총회 시기', ['상법 · 정관 기준 전문']),
  r('LAB03', ['legal'], [], ['employeeCount'], '직원이 있을 때 월별 신고 · 정산 일정', ['4대보험 신고 일정 공식 자료']),
  r('LAB04', ['legal'], [], ['employeeCount'], '원천세 신고 주기(월 · 반기) 확인', ['반기 납부 특례 요건']),
]

const RULE_BY_ID = new Map(GROWTH_RULES.map((x) => [x.serviceId, x]))
export function ruleFor(serviceId: string): GrowthRule | undefined {
  return RULE_BY_ID.get(serviceId)
}

/** DB(growth_rule_status) 한 줄 — 없으면 아직 켜지지 않은 규칙(관문 = 막힘) */
export interface RuleStatusRow {
  serviceId: string
  status: Verification
  /** DB 줄의 공개 정책 — 등록부(서비스 마스터)와 다르면 막힘 */
  publication?: Publication | null
  ruleVersion?: string | null
  sourceIds?: readonly string[] | null
  verifiedAt: string | null
  verifiedBy: string | null
  reviewDue: string | null
  expertVerifiedAt?: string | null
  expertVerifiedBy?: string | null
  expertVerifiedVersion?: string | null
  legalFrom?: string | null
  legalTo?: string | null
}

/** 출처 등록부 한 줄(DB growth_source_registry) — 주지 않으면 코드의 출처 목록(sources.ts)으로 본다 */
export interface SourceRow {
  id: string
  scope: SourceScope
  reviewDue: string
  verifiedAt: string | null
  verifiedBy: string | null
}

/** 관문이 막는 까닭 — DB growth_rule_blocks 와 같은 이름 · 같은 차례(qa:growthconnect 가 양쪽을 맞춰 본다) */
export type GateBlock =
  | 'unknown_service'
  | 'retired'
  | 'insurance'
  | 'expert_only'
  | 'not_public_auto'
  | 'not_active'
  | 'not_verified_by_person'
  | 'publication_mismatch'
  | 'not_expert_verified'
  | 'version_mismatch'
  | 'no_review_due'
  | 'review_overdue'
  | 'legal_not_started'
  | 'legal_ended'
  | 'no_official_source'
  | 'source_unknown'
  | 'source_not_full'
  | 'source_overdue'

export const GATE_BLOCK_LABEL: Record<GateBlock, string> = {
  unknown_service: '등록되지 않은 서비스',
  retired: '그만 쓰는 서비스',
  insurance: '보험(고객 화면 금지)',
  expert_only: '전문가 전용',
  not_public_auto: '담당자 승인 서비스',
  not_active: '아직 켜지지 않음',
  not_verified_by_person: '켠 사람 · 때 기록 없음',
  publication_mismatch: '공개 정책이 등록부와 다름',
  not_expert_verified: '전문가 검증 없음',
  version_mismatch: '검증한 판과 규칙 판이 다름',
  no_review_due: '다시 볼 날 없음',
  review_overdue: '다시 볼 날 지남',
  legal_not_started: '법령 시행 전(또는 시작일 없음)',
  legal_ended: '법령 적용 끝',
  no_official_source: '공식 출처 없음',
  source_unknown: '등록되지 않은 출처 번호',
  source_not_full: '출처 전문 검증 전',
  source_overdue: '출처 다시 볼 날 지남',
}

const CODE_SOURCES: readonly SourceRow[] = OFFICIAL_SOURCES.map((x) => ({
  id: x.id,
  scope: x.scope,
  reviewDue: x.reviewDue,
  verifiedAt: x.scope === 'full' ? x.checkedAt : null,
  verifiedBy: x.scope === 'full' ? 'code' : null,
}))

/**
 * 자동 공개 관문 — 하나라도 막히면 '담당자 승인 필요'. DB(growth_rule_blocks)와 같은 조건 · 같은 까닭 이름.
 * 고객 화면은 이 관문을 통과했거나 담당자가 승인한 것만 받는다(DB 가 늘 다시 본다 — 화면 판단을 믿지 않는다).
 * row 가 없으면 아직 켜지지 않은 규칙(fail closed) — 코드의 규칙 줄(rules)의 출처는 계획일 뿐 관문에 쓰지 않는다.
 */
export function liveGate(
  serviceId: string,
  row: RuleStatusRow | null | undefined,
  today: string,
  sources: readonly SourceRow[] = CODE_SOURCES,
): { ok: boolean; blocks: GateBlock[] } {
  const s = serviceById(serviceId)
  if (!s) return { ok: false, blocks: ['unknown_service'] }
  const blocks: GateBlock[] = []
  if (s.insurance) blocks.push('insurance')
  if (s.publication === 'EXPERT_ONLY') blocks.push('expert_only')
  else if (s.publication !== 'PUBLIC_AUTO') blocks.push('not_public_auto')
  if (!row || row.status !== 'ACTIVE') blocks.push('not_active')
  else if (!row.verifiedAt || !row.verifiedBy) blocks.push('not_verified_by_person')
  if (row && row.publication != null && row.publication !== s.publication) blocks.push('publication_mismatch')
  if (!row || !row.expertVerifiedAt || !row.expertVerifiedBy) blocks.push('not_expert_verified')
  else if ((row.expertVerifiedVersion ?? null) !== (row.ruleVersion ?? null)) blocks.push('version_mismatch')
  if (!row || !row.reviewDue) blocks.push('no_review_due')
  else if (row.reviewDue < today) blocks.push('review_overdue')
  if (!row || !row.legalFrom || row.legalFrom > today) blocks.push('legal_not_started')
  if (row && row.legalTo && row.legalTo < today) blocks.push('legal_ended')
  const ids = row?.sourceIds ?? []
  if (!row || ids.length === 0) blocks.push('no_official_source')
  else {
    const byId = new Map(sources.map((x) => [x.id, x]))
    if (ids.some((id) => !byId.has(id))) blocks.push('source_unknown')
    const known = ids.map((id) => byId.get(id)).filter((x): x is SourceRow => !!x)
    if (known.some((x) => x.scope !== 'full' || !x.verifiedAt || !x.verifiedBy)) blocks.push('source_not_full')
    if (known.some((x) => x.scope === 'full' && x.verifiedAt && x.verifiedBy && x.reviewDue < today)) blocks.push('source_overdue')
  }
  return { ok: blocks.length === 0, blocks }
}

/**
 * 규칙의 근거 종류(3단계) — 법정 의무 · 법령 혜택 · 공고 맞춤 · 미래AI랩 권장 일정 · 내부 경험칙을 섞지 않는다.
 *  - legal_obligation: 법정 신고 · 등기 · 보고 의무(카탈로그 obligation) — 고객이 숨기지 못한다
 *  - legal_benefit:    법령 · 고시가 정한 혜택 · 기한(감면 · 경정청구 · 인증 요건 · 갱신) — 받을지는 고객이 고른다
 *  - notice_match:     공식 공고(기업마당)의 조건과 맞춰 본 것
 *  - mirae_schedule:   미래AI랩이 권하는 업무 일정(가결산 · 시기 안내) — 법정 의무가 아니다(고객 글에 '의무' 라고 쓰지 않는다)
 *  - practice:         내부 경험칙(실무 비교) — 고객 화면에 근거로 내보내지 않는다
 */
export type RuleBasis = 'legal_obligation' | 'legal_benefit' | 'notice_match' | 'mirae_schedule' | 'practice'
export const RULE_BASIS_LABEL: Record<RuleBasis, string> = {
  legal_obligation: '법정 의무',
  legal_benefit: '법령 · 고시 혜택',
  notice_match: '공고 조건 맞춤',
  mirae_schedule: '미래AI랩 권장 일정(의무 아님)',
  practice: '내부 경험칙',
}
export function ruleBasis(serviceId: string): RuleBasis | null {
  const s = serviceById(serviceId)
  const rule = ruleFor(serviceId)
  if (!s || !rule) return null
  if (s.obligation) return 'legal_obligation'
  if (s.category === 'GOV') return 'notice_match'
  if (rule.kinds.includes('legal')) return 'legal_benefit'
  if (rule.kinds.includes('policy')) return 'mirae_schedule'
  return 'practice'
}

/** 문서 · 시험용 요약 — 카탈로그 · 규칙 · 출처가 서로 맞는가 */
export function registryProblems(): string[] {
  const out: string[] = []
  const ids = GROWTH_SERVICES.map((s) => s.id)
  if (new Set(ids).size !== ids.length) out.push('서비스 번호 겹침')
  for (const id of PRIORITY_IDS) {
    if (!serviceById(id)) out.push(`우선 규칙 ${id} 가 카탈로그에 없음`)
    if (!ruleFor(id)) out.push(`우선 규칙 ${id} 의 규칙 줄 없음`)
  }
  const srcIds = new Set(OFFICIAL_SOURCES.map((s) => s.id))
  const internalIds = new Set(OFFICIAL_SOURCES.filter((s) => sourceKind(s) === 'internal').map((s) => s.id))
  for (const rule of GROWTH_RULES) {
    for (const sid of rule.sourceIds) if (!srcIds.has(sid)) out.push(`${rule.serviceId}: 없는 출처 ${sid}`)
    // 내부 기준은 법령이 아니다 — 법령 · 공고 규칙(legal) · 법정 의무 · 막힌 분류의 근거로 쓰지 않는다(DB 0039 트리거와 같은 규칙)
    if (rule.sourceIds.some((sid) => internalIds.has(sid))) {
      const svc = serviceById(rule.serviceId)
      if (rule.kinds.includes('legal') || !svc || svc.obligation || !INTERNAL_SOURCE_CATEGORIES.includes(svc.category)) out.push(`${rule.serviceId}: 내부 기준을 근거로 쓸 수 없는 규칙`)
    }
    if (!PRIORITY_IDS.includes(rule.serviceId)) out.push(`${rule.serviceId}: 우선 규칙 밖의 규칙 줄`)
  }
  return out
}
