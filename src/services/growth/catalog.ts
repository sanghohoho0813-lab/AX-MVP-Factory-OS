/**
 * 중앙 성장관리 서비스 마스터(G6) — 15개 분류 × 8개 = 120개 serviceId.
 *
 * 이 목록은 '범위를 놓치지 않기 위한 후보' 다. 목록에 있다고 신청 자격 · 서비스 가능성 · 자동 추천을 보장하지 않는다.
 *  - publication(공개 등급): PUBLIC_AUTO(검증되면 자동 공개 가능) · REVIEW_REQUIRED(담당자 승인 전 고객 응답 0) · EXPERT_ONLY(자동 전략 · 상품 추천 0).
 *  - verification(검증 상태): 처음엔 모두 LIVE 아님 — 우선 규칙 40개는 REVIEW_REQUIRED(시드 · 출처 연결 · 시험 가능), 나머지는 DRAFT,
 *    전문가 전용은 EXPERT_ONLY. ACTIVE 는 코드가 아니라 DB(0037 growth_rule_status)에서 권한 있는 사람이 검증 기록과 함께 켠다.
 *  - 내부 실무 경험칙(기관별 한도 · 매출 비율 · 신용점수 같은 것)은 이 파일 · 화면 번들에 넣지 않는다(문서 docs/FUNDING_ELIGIBILITY_MATRIX.md 와 서버 쪽만).
 * 보험(RISK08)은 고객 성장 홈에 절대 나가지 않는다(insurance: true).
 */

export type GrowthCategory = 'FIN' | 'GOV' | 'CERT' | 'RD' | 'IP' | 'TAX' | 'PAY' | 'FIS' | 'CORP' | 'LAB' | 'RISK' | 'SALES' | 'AX' | 'SITE' | 'VALUE'
export type Publication = 'PUBLIC_AUTO' | 'REVIEW_REQUIRED' | 'EXPERT_ONLY'
export type Verification = 'DRAFT' | 'REVIEW_REQUIRED' | 'ACTIVE' | 'SUSPENDED' | 'EXPERT_ONLY'
/** 같은 추천을 몇 번 만들 수 있는가(중복 억제 열쇠의 범위) */
export type ScopeKind = 'notice' | 'tax_year' | 'cert_validity' | 'cycle_year' | 'event' | 'once'

/** 고객이 고르는 상담 주제 10가지 */
export type ConsultTopic =
  | 'funding'
  | 'grant'
  | 'cert'
  | 'tax_save'
  | 'tax_refund'
  | 'corp_funds'
  | 'dividend'
  | 'exec_pay'
  | 'fin_structure'
  | 'ax'

export const CONSULT_TOPIC_LABEL: Record<ConsultTopic, string> = {
  funding: '사업자금이 필요해요',
  grant: '정부지원사업을 신청하고 싶어요',
  cert: '기업인증을 받고 싶어요',
  tax_save: '세금을 줄일 방법이 궁금해요',
  tax_refund: '이전에 낸 세금을 검토하고 싶어요',
  corp_funds: '법인자금을 적법하게 활용하고 싶어요',
  dividend: '배당을 검토하고 싶어요',
  exec_pay: '대표자 급여 및 퇴직금을 검토하고 싶어요',
  fin_structure: '기업 재무구조를 개선하고 싶어요',
  ax: 'AX 또는 신사업을 개발하고 싶어요',
}
export const CONSULT_TOPICS = Object.keys(CONSULT_TOPIC_LABEL) as ConsultTopic[]

export const CATEGORY_LABEL: Record<GrowthCategory, string> = {
  FIN: '정책금융',
  GOV: '정부지원사업',
  CERT: '기업인증',
  RD: '연구개발',
  IP: '지식재산',
  TAX: '세무',
  PAY: '대표자 보상',
  FIS: '재무 · 결산',
  CORP: '법인 관리',
  LAB: '노무 · 고용',
  RISK: '위험 관리',
  SALES: '판로 · 조달',
  AX: 'AX · 신사업',
  SITE: '사업장 · 시설',
  VALUE: '기업가치 · 지분',
}
export const CATEGORY_ORDER = Object.keys(CATEGORY_LABEL) as GrowthCategory[]

export interface GrowthService {
  /** 예: FIN01 — 분류 + 표의 순서(두 자리) */
  id: string
  category: GrowthCategory
  seq: number
  label: string
  publication: Publication
  /** 코드가 정한 시작 상태 — 실제 켜짐은 DB 의 growth_rule_status 가 정한다 */
  verification: Verification
  /** 최초 개발 우선 규칙 40개 */
  priority: boolean
  scope: ScopeKind
  /** 이어지는 상담 주제(없으면 일반 상담) */
  consultTopic: ConsultTopic | null
  /** 이미 있는 도구 · 화면(있으면 그곳으로 잇는다 — 새 엔진을 만들지 않는다) */
  toolPath?: string
  /** 보험 — 고객 화면에 절대 나가지 않는다 */
  insurance?: boolean
  /** 법정 신고 · 등기 · 보고 의무 — 선택형 추천과 다르다(고객이 서비스째 숨기거나 '해당 없음' 으로 닫지 못한다 · 나중에 보기는 30일까지) */
  obligation?: boolean
}

type Row = [label: string, publication: Publication, scope: ScopeKind, topic: ConsultTopic | null, toolPath?: string, insurance?: boolean]
const P: Publication = 'PUBLIC_AUTO'
const R: Publication = 'REVIEW_REQUIRED'
const E: Publication = 'EXPERT_ONLY'

const ROWS: Record<GrowthCategory, Row[]> = {
  FIN: [
    ['신보 일반보증', R, 'event', 'funding', '/tools/policy-funding'],
    ['신보 스타트업', R, 'event', 'funding', '/tools/policy-funding'],
    ['기보 기술보증', R, 'event', 'funding', '/tools/policy-funding'],
    ['지역신보', R, 'event', 'funding', '/tools/policy-funding'],
    ['중진공 정책자금', R, 'event', 'funding', '/tools/policy-funding'],
    ['소진공 정책자금', R, 'event', 'funding', '/tools/policy-funding'],
    ['은행 금융 · 보증료/이차보전', R, 'event', 'funding'],
    ['대출 만기 · 보증전환 검토', R, 'event', 'funding'],
  ],
  GOV: [
    ['사업화 지원', P, 'notice', 'grant', '/grants'],
    ['AX · 디지털전환', P, 'notice', 'grant', '/grants'],
    ['스마트공장', P, 'notice', 'grant', '/grants'],
    ['혁신바우처', P, 'notice', 'grant', '/grants'],
    ['지역특화사업', P, 'notice', 'grant', '/grants'],
    ['시설 · 장비 지원', P, 'notice', 'grant', '/grants'],
    ['교육 · 멘토링', P, 'notice', 'grant', '/grants'],
    ['입주공간 · 창업보육', P, 'notice', 'grant', '/grants'],
  ],
  CERT: [
    ['벤처확인', P, 'cert_validity', 'cert', '/tools/cert-os'],
    ['메인비즈', P, 'cert_validity', 'cert', '/tools/cert-os'],
    ['이노비즈', P, 'cert_validity', 'cert', '/tools/cert-os'],
    ['ISO9001', P, 'cert_validity', 'cert'],
    ['ISO14001', P, 'cert_validity', 'cert'],
    ['여성기업', P, 'cert_validity', 'cert', '/tools/cert-os'],
    ['장애인기업', P, 'cert_validity', 'cert'],
    ['NET/NEP 등 기술인증', R, 'cert_validity', 'cert'],
  ],
  RD: [
    ['기업부설연구소', P, 'once', 'tax_save', '/tools/labcare'],
    ['연구개발전담부서', P, 'once', 'tax_save', '/tools/labcare'],
    ['연구인력 요건', R, 'event', 'tax_save', '/tools/labcare'],
    ['연구노트 · 비용 증빙', P, 'cycle_year', null, '/tools/labcare'],
    ['연구개발비 사전심사', R, 'tax_year', 'tax_save'],
    ['R&D 공모', P, 'notice', 'grant', '/grants'],
    ['기술사업화', P, 'notice', 'grant', '/grants'],
    ['연구조직 변경 · 사후관리', P, 'event', null, '/tools/labcare'],
  ],
  IP: [
    ['특허 출원', P, 'once', 'cert', '/patent-venture'],
    ['특허 등록', P, 'once', 'cert', '/patent-venture'],
    ['상표', P, 'once', 'cert'],
    ['디자인', P, 'once', 'cert'],
    ['실용신안', P, 'once', 'cert'],
    ['권리 유지', P, 'event', 'cert'],
    ['기술이전 · 라이선스', R, 'event', 'ax'],
    ['IP금융', R, 'event', 'funding'],
  ],
  TAX: [
    ['경정청구', P, 'tax_year', 'tax_refund'],
    ['창업중소기업 감면', R, 'tax_year', 'tax_save', '/tools/startup-tax'],
    ['창업벤처 감면', R, 'tax_year', 'tax_save', '/tools/startup-tax'],
    ['중소기업 특별세액감면', R, 'tax_year', 'tax_save'],
    ['연구개발 세액공제', R, 'tax_year', 'tax_save', '/tools/labcare'],
    ['고용 관련 세액공제', R, 'tax_year', 'tax_save', '/tools/employment'],
    ['투자 세액공제', R, 'tax_year', 'tax_save'],
    ['이월공제 · 결손금 검토', R, 'tax_year', 'tax_refund'],
  ],
  PAY: [
    ['대표 급여', R, 'cycle_year', 'exec_pay', '/tools/tax'],
    ['임원 상여', R, 'cycle_year', 'exec_pay', '/tools/tax'],
    ['배당', R, 'cycle_year', 'dividend', '/tools/tax'],
    ['임원퇴직금', R, 'once', 'exec_pay', '/tools/tax'],
    ['적법한 비용 정산', R, 'cycle_year', 'corp_funds'],
    ['급여 · 배당 비교', R, 'cycle_year', 'dividend', '/tools/tax'],
    ['보상규정 점검', R, 'once', 'exec_pay'],
    ['법인자금 적법 활용 종합상담', R, 'once', 'corp_funds'],
  ],
  FIS: [
    ['가결산', P, 'cycle_year', 'fin_structure'],
    ['확정 결산', P, 'cycle_year', 'fin_structure'],
    ['부채 · 이자부담', R, 'event', 'fin_structure'],
    ['자본잠식', R, 'event', 'fin_structure'],
    ['가지급금', R, 'event', 'corp_funds', '/tools/tax'],
    ['가수금', R, 'event', 'corp_funds'],
    ['이익잉여금', R, 'cycle_year', 'dividend', '/tools/tax'],
    ['매출채권 · 재고 관리', P, 'cycle_year', 'fin_structure'],
  ],
  CORP: [
    ['정관', P, 'once', null],
    ['변경등기', P, 'event', null],
    ['임원 임기', P, 'event', null],
    ['정기주주총회', P, 'cycle_year', null],
    ['주주명부', P, 'event', null],
    ['증자', R, 'event', 'fin_structure'],
    ['사업목적 변경', P, 'event', null],
    ['계약 · 법인 기록 관리', P, 'once', null],
  ],
  LAB: [
    ['근로계약', P, 'once', null, '/tools/employment'],
    ['급여 · 최저임금 점검', P, 'cycle_year', null, '/tools/employment'],
    ['4대보험', P, 'cycle_year', null, '/tools/employment'],
    ['원천세', P, 'cycle_year', null],
    ['퇴직연금', P, 'once', null],
    ['채용지원', P, 'notice', 'grant', '/tools/employment'],
    ['고용유지 · 장려금', P, 'notice', 'grant', '/tools/employment'],
    ['육아휴직 · 가족친화', P, 'once', 'grant'],
  ],
  RISK: [
    ['산업안전', P, 'once', null],
    ['개인정보', P, 'once', null],
    ['정보보안', P, 'once', null],
    ['계약 리스크', R, 'event', null],
    ['재난 · 복구', P, 'once', null],
    ['거래처 신용 · 채권보험', R, 'event', 'fin_structure'],
    ['법적 의무 일정', P, 'cycle_year', null],
    ['보험 검토(내부 전문가 전용)', E, 'once', null, undefined, true],
  ],
  SALES: [
    ['공공조달 기초', P, 'once', 'grant'],
    ['나라장터', P, 'once', 'grant'],
    ['직접생산확인', P, 'cert_validity', 'cert'],
    ['벤처나라', P, 'once', 'grant'],
    ['수출바우처', P, 'notice', 'grant', '/grants'],
    ['해외규격인증', P, 'once', 'cert'],
    ['무역보험', R, 'event', 'funding'],
    ['신규판로 · 마케팅', P, 'once', 'ax', '/marketing'],
  ],
  AX: [
    ['업무진단', P, 'once', 'ax'],
    ['AX MVP', P, 'once', 'ax'],
    ['본업 실증', P, 'once', 'ax'],
    ['운영 안정화', P, 'once', 'ax'],
    ['고객 플랫폼', P, 'once', 'ax'],
    ['데이터 품질', P, 'once', 'ax'],
    ['기술자산 · IP 증빙', P, 'once', 'ax'],
    ['신사업 검증', P, 'once', 'ax'],
  ],
  SITE: [
    ['공장 매입', R, 'event', 'funding'],
    ['공장 이전', R, 'event', 'funding'],
    ['설비 증설', R, 'event', 'funding'],
    ['시설자금', R, 'event', 'funding', '/tools/policy-funding'],
    ['에너지효율', P, 'notice', 'grant', '/grants'],
    ['안전시설', P, 'once', 'grant'],
    ['사업용 부동산 세제 검토', E, 'once', 'tax_save'],
    ['임대차 · 입주', P, 'event', null],
  ],
  VALUE: [
    ['기업가치', R, 'once', 'fin_structure'],
    ['투자유치', R, 'once', 'funding'],
    ['지분구조', R, 'once', 'fin_structure'],
    ['사업전환', R, 'once', 'ax'],
    ['사업재편', R, 'once', 'ax'],
    ['가업승계', E, 'once', null],
    ['주식소각 · 자본거래', E, 'once', null],
    ['M&A', E, 'once', null],
  ],
}

/** 최초 개발 우선 규칙 40개 — FIN01~08 · GOV01~06 · CERT01~03 · CERT06 · RD01~02 · RD08 · IP01~02 · TAX01~08 · FIS01~02 · FIS05~07 · CORP03~04 · LAB03~04 */
export const PRIORITY_IDS: readonly string[] = [
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `FIN0${n}`),
  ...[1, 2, 3, 4, 5, 6].map((n) => `GOV0${n}`),
  'CERT01', 'CERT02', 'CERT03', 'CERT06',
  'RD01', 'RD02', 'RD08',
  'IP01', 'IP02',
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `TAX0${n}`),
  'FIS01', 'FIS02', 'FIS05', 'FIS06', 'FIS07',
  'CORP03', 'CORP04',
  'LAB03', 'LAB04',
]

const PRIORITY_SET = new Set(PRIORITY_IDS)

/** 법정 의무 서비스 — 결산 신고 · 변경등기 · 임원 임기 등기 · 정기주주총회 · 4대보험 · 원천세 · 연구조직 변경신고 · 법적 의무 일정 */
export const OBLIGATION_IDS: readonly string[] = ['FIS02', 'CORP02', 'CORP03', 'CORP04', 'LAB03', 'LAB04', 'RD08', 'RISK07']
const OBLIGATION_SET = new Set(OBLIGATION_IDS)

export const GROWTH_SERVICES: readonly GrowthService[] = CATEGORY_ORDER.flatMap((category) =>
  ROWS[category].map(([label, publication, scope, consultTopic, toolPath, insurance], i) => {
    const id = `${category}${String(i + 1).padStart(2, '0')}`
    const priority = PRIORITY_SET.has(id)
    const verification: Verification = publication === 'EXPERT_ONLY' ? 'EXPERT_ONLY' : priority ? 'REVIEW_REQUIRED' : 'DRAFT'
    return {
      id, category, seq: i + 1, label, publication, verification, priority, scope, consultTopic,
      ...(toolPath ? { toolPath } : {}), ...(insurance ? { insurance } : {}), ...(OBLIGATION_SET.has(id) ? { obligation: true } : {}),
    }
  }),
)

const BY_ID = new Map(GROWTH_SERVICES.map((s) => [s.id, s]))
export function serviceById(id: string): GrowthService | undefined {
  return BY_ID.get(id)
}
