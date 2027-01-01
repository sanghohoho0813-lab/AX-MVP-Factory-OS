/**
 * 상황 예시 카탈로그 — 무엇을 가정하는가(D-199 · 로드맵 5단계 '계산기는 상황 예시로').
 *
 * 대표 지시: 직접 계산도 되지만 상황 예시를 많이 두고, 한 번 누르면 그 업체 숫자로 설계까지.
 *  - 여기는 '가정' 만 적는다(모듈 엔진을 부르지 않는다) — 모듈 화면이 `?preset=아이디` 로 열릴 때 이 가정만 읽어 칸을 채운다.
 *  - 계산(업체 숫자 + 가정 → 결과)은 services/scenarios.ts 가 모듈 화면과 같은 엔진으로 한다.
 *  - 가정은 상황을 그리는 값만(예: '청년 1명 정규직 채용' · '운전자금') — 업체 숫자(직원 수 · 매출 · 설립일)는 업체 기록에서.
 */
import type { HiringAnswers } from '../tools/employment/lib/eligibility'
import type { DiagnosisInput } from '../tools/policyFunding/types'
import type { FormData as StartupForm } from '../tools/startupTax/types'

export type ScenarioModule = 'tax' | 'employment' | 'labcare' | 'startup-tax' | 'policy-funding'

export const SCENARIO_MODULE_LABEL: Record<ScenarioModule, string> = {
  tax: '절세',
  employment: '고용지원금',
  labcare: '연구소',
  'startup-tax': '창업감면',
  'policy-funding': '정책자금',
}

/** 모듈 화면 주소(업체 · 가정은 뒤에 붙인다) */
export const SCENARIO_MODULE_PATH: Record<ScenarioModule, string> = {
  tax: '/tools/tax',
  employment: '/tools/employment/diagnosis',
  labcare: '/tools/labcare/tax',
  'startup-tax': '/tools/startup-tax',
  'policy-funding': '/tools/policy-funding/diagnosis',
}

/** 연구소 세액공제 가정(원 · 연간) */
export interface LabPreset {
  payroll: number
  material: number
  other: number
  category: '일반 R&D' | '신성장·원천기술' | '국가전략기술' | '미정'
  /** 인건비가 몇 명 몫인지 — 주소의 n(연구원 수)으로 인건비를 1명 몫 × n 으로 바꿀 수 있다(D-244 설계서 '연구원 5명') */
  heads?: number
}

/** D-244: 연구원 수를 바꾼 연구소 상황(설계서에서 연 n명) — heads 가 없거나 n 이 1~50 밖이면 그대로 */
export function labPresetFor(s: ScenarioPreset, n: number): ScenarioPreset {
  const lab = s.lab
  if (!lab?.heads || !Number.isInteger(n) || n < 1 || n > 50 || n === lab.heads) return s
  const per = lab.payroll / lab.heads
  return { ...s, title: s.title.replace(`연구원 ${lab.heads}명`, `연구원 ${n}명`), lab: { ...lab, payroll: per * n, heads: n } }
}

export type HiringPreset = Pick<HiringAnswers, 'situation' | 'cats' | 'specials' | 'age' | 'gender' | 'empType'>

/**
 * D-243 세금 계산기 05 · 06 상황 — 계산기 화면(`?m=calc&c=…&s=…`)이 같은 가정으로 열린다.
 * 업체 숫자(주주명부 · 순이익 · 1주 가치 · 액면가)는 calcPrefill 이, 여기는 상황 값만 — 금액(원) 또는 누가 몇 % 주식을 받거나(증자) 돌려주는지(감자).
 */
export interface CalcPreset {
  key: 't7' | 't8' | 't9'
  /** 계산기 안 탭 — w1 무상대여 · w2 채무면제 · w3 증여 · x1 유상증자 · x2 유상감자 · inc_a 소득세(D-374 법인전환 — 사업소득만) */
  sub: 'w1' | 'w2' | 'w3' | 'x1' | 'x2' | 'inc_a'
  /** 빌려준 돈 · 면제한 빚 · 준 재산(원) */
  amount?: number
  /** 증자: 자녀가 기존 주식 수의 pct% 만큼 신주 · 감자: 대표 주식의 pct% */
  share?: { who: 'child' | 'ceo'; pct: number }
}

/** 05 계산기 탭마다 금액 칸 */
export const CALC_AMOUNT_FIELD: Record<string, string> = { w1: 'w1_principal', w2: 'w2_amount', w3: 'w3_amount' }

export interface ScenarioPreset {
  id: string
  module: ScenarioModule
  /** 상황 한 줄(버튼 글) */
  title: string
  /** 이런 업체 · 이럴 때 */
  when: string
  /** 절세 — 원하는 결과 문장(절세 설계 '찾기' 와 같은 문장 읽기) */
  taxText?: string
  /** 절세 — 여러 해에 나눠 가져오기까지 펼친다 */
  taxSplit?: boolean
  /** 절세 — 이 방법들은 추천이 아니어도 나란히 보여 준다(자사주: 양도 vs 소각) */
  taxCompare?: Array<'shareSale' | 'shareBurn' | 'spouseBurn' | 'salary' | 'dividend' | 'retire' | 'mix'>
  hiring?: HiringPreset
  lab?: LabPreset
  /** ventureDate: 'today' — D-328 '벤처 확인을 받으면' 은 오늘 받았다고 보고 판정(presetStartup 이 오늘 날짜로 바꾼다) */
  startup?: Partial<Pick<StartupForm, 'startupForm' | 'region' | 'overconcentration' | 'ventureDate'>>
  policy?: Partial<DiagnosisInput>
  /** D-243 세금 계산기 05 · 06 */
  calc?: CalcPreset
}

const p = (x: ScenarioPreset) => x

export const SCENARIO_PRESETS: readonly ScenarioPreset[] = [
  // 절세 11 — 절세 설계 '원하는 결과로 찾기' 와 같은 문장
  p({ id: 'tax-cash-1e', module: 'tax', title: '대표가 1억 가져오기', when: '이번에 목돈이 필요할 때 — 급여 · 배당 · 주식 · 퇴직금 중 가장 싼 길', taxText: '1억 현금화하고 싶어' }),
  p({ id: 'tax-cash-3e-split', module: 'tax', title: '3억을 여러 해에 나눠 가져오기', when: '한 번에 가져오면 세금이 클 때 — 1 · 2 · 3 · 5년 나눠 비교', taxText: '3억 현금화하고 싶어', taxSplit: true }),
  p({ id: 'tax-treasury', module: 'tax', title: '자사주로 1억 가져오기', when: '배당가능이익이 쌓여 있을 때 — 2027년부터 회사가 사면 배당으로 과세 · 다른 길과 비교', taxText: '자사주로 1억 가져오기', taxCompare: ['shareSale', 'shareBurn'] }),
  p({ id: 'tax-salary-rate', module: 'tax', title: '대표 급여 — 실효세율 20%에 맞추기', when: '급여를 얼마로 정할지 고민할 때', taxText: '급여 실효세율 20%로' }),
  p({ id: 'tax-salary-net', module: 'tax', title: '대표 급여 — 세후 월 800만원 받기', when: '손에 쥘 금액부터 정하고 싶을 때', taxText: '세후 월 800만원 받게 급여' }),
  p({ id: 'tax-gift-10', module: 'tax', title: '자녀에게 지분 10% 증여', when: '주식 가치가 오르기 전에 미리 넘길 때', taxText: '자녀에게 지분 10% 증여' }),
  p({ id: 'tax-gift-free', module: 'tax', title: '증여세 없이 자녀에게 줄 수 있는 만큼', when: '공제 한도 안에서 먼저 넘길 때', taxText: '세금 없이 자녀에게 증여' }),
  p({ id: 'tax-succession', module: 'tax', title: '가업승계 준비 — 증여특례 · 상속까지', when: '자녀에게 회사를 물려줄 계획이 있을 때', taxText: '가업승계 준비' }),
  p({ id: 'tax-inherit', module: 'tax', title: '지금 상속되면 상속세는?', when: '대표 연세가 있거나 재산이 클 때', taxText: '상속세 미리 보기' }),
  p({ id: 'tax-loan', module: 'tax', title: '가지급금 정리', when: '가지급금 이자 · 인정상여가 쌓일 때', taxText: '가지급금 정리' }),
  p({ id: 'tax-retire', module: 'tax', title: '대표 퇴직금 한도 · 세금', when: '퇴임 · 중간정산을 생각할 때', taxText: '퇴직금 얼마까지 되나' }),
  // D-243 세금 계산기 05 특정법인 증여의제 3 · 06 불균등 증자 · 감자 2 — 가족이 주주인 회사
  p({ id: 'calc-t7-loan', module: 'tax', title: '대표가 회사에 10억 무이자로 빌려주기 — 얼마까지 괜찮나', when: '가족이 주주인 회사에 대표 돈(가수금)을 넣어 둘 때 — 주주 가족의 증여세(특정법인)', calc: { key: 't7', sub: 'w1', amount: 1_000_000_000 } }),
  p({ id: 'calc-t7-forgive', module: 'tax', title: '대표가 회사에 빌려준 3억 받지 않기(채무면제)', when: '가수금을 회사 이익으로 돌릴 때 — 주주 가족에게 증여세가 붙는지', calc: { key: 't7', sub: 'w2', amount: 300_000_000 } }),
  p({ id: 'calc-t7-gift', module: 'tax', title: '대표가 회사에 2억 재산 넣어 주기(증여)', when: '현금 · 부동산을 회사에 줄 때 — 주주 가족에게 증여세가 붙는지', calc: { key: 't7', sub: 'w3', amount: 200_000_000 } }),
  p({ id: 'calc-t8-issue', module: 'tax', title: '자녀만 액면가로 새 주식 받기(유상증자 20%)', when: '다른 주주는 신주를 포기하고 자녀만 싸게 받을 때 — 자녀 증여세', calc: { key: 't8', sub: 'x1', share: { who: 'child', pct: 20 } } }),
  p({ id: 'calc-t8-reduce', module: 'tax', title: '대표 주식 30%만 액면가로 감자', when: '대표 주식 일부를 회사가 액면가로 사서 없앨 때 — 남은 가족 주주의 이익', calc: { key: 't8', sub: 'x2', share: { who: 'ceo', pct: 30 } } }),
  // D-374 개인사업자 법인전환 — 03 계산기(종합소득세)에 사업소득만 넣고, 법인이면(대표 급여 01 식 · 법인세 05 식) 얼마인지 나란히
  p({ id: 'calc-t9-convert', module: 'tax', title: '개인사업자 → 법인으로 바꾸면 세금은?', when: '개인사업자 사업소득이 커졌을 때 — 지금 종합소득세 vs 법인세 + 대표 급여 세금', calc: { key: 't9', sub: 'inc_a' } }),
  // 고용지원금 4 — 채용 진단(같은 엔진)
  p({ id: 'emp-youth', module: 'employment', title: '청년(만 29세) 정규직 1명 채용', when: '청년을 새로 뽑을 계획이 있을 때 — 채용 전에 참여신청', hiring: { situation: 'new', cats: ['청년'], specials: [], age: 29, gender: null, empType: '정규직' } }),
  p({ id: 'emp-senior', module: 'employment', title: '만 60세 이상 고령자 채용', when: '경력직 고령자를 뽑을 때', hiring: { situation: 'new', cats: ['고령자'], specials: [], age: 61, gender: null, empType: '정규직' } }),
  p({ id: 'emp-childcare', module: 'employment', title: '직원 육아휴직 · 대체인력 채용', when: '직원이 육아휴직을 쓰고 빈자리를 채울 때', hiring: { situation: 'childcare', cats: ['육아'], specials: ['육아휴직', '대체인력'], age: null, gender: null, empType: '정규직' } }),
  p({ id: 'emp-convert', module: 'employment', title: '계약직 → 정규직 전환', when: '계약직 직원을 정규직으로 바꿀 때', hiring: { situation: 'retain', cats: ['재직'], specials: ['정규직전환'], age: null, gender: null, empType: '계약직' } }),
  // NX-4 상황 예시 더 — 채용 진단 화면의 같은 단추 값만(대상 · 처우개선 · 육아). 금액 · 요건은 엔진이 계산
  p({ id: 'emp-woman', module: 'employment', title: '경력단절 여성 채용', when: '육아 · 가사로 일을 쉬었던 여성을 뽑을 때', hiring: { situation: 'new', cats: ['여성'], specials: [], age: null, gender: null, empType: '정규직' } }),
  p({ id: 'emp-disabled', module: 'employment', title: '장애인 채용', when: '장애인을 새로 뽑을 때', hiring: { situation: 'new', cats: ['장애인'], specials: [], age: null, gender: null, empType: '정규직' } }),
  p({ id: 'emp-flex', module: 'employment', title: '유연근무(시차출퇴근 · 재택) 도입', when: '지금 직원들 근무 방식을 바꿀 때', hiring: { situation: 'retain', cats: ['재직'], specials: ['유연근무'], age: null, gender: null, empType: '정규직' } }),
  p({ id: 'emp-retire-keep', module: 'employment', title: '정년 된 직원 계속 고용', when: '정년이 됐거나 곧 될 직원을 계속 쓸 때', hiring: { situation: 'retain', cats: ['재직'], specials: ['정년도달'], age: null, gender: null, empType: '정규직' } }),
  p({ id: 'emp-shorter', module: 'employment', title: '육아기 근로시간 단축', when: '어린 자녀를 둔 직원이 근무 시간을 줄일 때', hiring: { situation: 'childcare', cats: ['육아'], specials: ['근로시간단축'], age: null, gender: null, empType: '정규직' } }),
  // 연구소 2 — 연구개발비 세액공제(같은 엔진)
  p({ id: 'lab-two', module: 'labcare', title: '연구원 2명(연봉 각 4,000만원)으로 연구소 설립', when: '연구소(전담부서)를 새로 만들 때 — 인건비 세액공제', lab: { payroll: 80_000_000, material: 0, other: 0, category: '일반 R&D', heads: 2 } }),
  p({ id: 'lab-material', module: 'labcare', title: '연구원 1명 + 시제품 재료비 3,000만원', when: '시제품 · 개발 재료비가 드는 해', lab: { payroll: 40_000_000, material: 30_000_000, other: 0, category: '일반 R&D' } }),
  p({ id: 'lab-one', module: 'labcare', title: '연구원 1명(연봉 3,600만원)으로 연구전담부서', when: '작은 회사가 연구 · 개발 담당 1명으로 시작할 때', lab: { payroll: 36_000_000, material: 0, other: 0, category: '일반 R&D', heads: 1 } }),
  p({ id: 'lab-three-growth', module: 'labcare', title: '연구원 3명(연봉 각 5,000만원) · 신성장 · 원천기술 분야', when: '신성장 · 원천기술 분야로 연구를 키울 때(분야 해당 여부는 세무사 확인)', lab: { payroll: 150_000_000, material: 0, other: 0, category: '신성장·원천기술', heads: 3 } }),
  // 창업감면 3 — 판정기(같은 엔진)
  p({ id: 'startup-new', module: 'startup-tax', title: '새로 창업한 경우 — 지금 감면 판정', when: '신규 창업(이어받지 않음) — 이 회사 숫자 그대로', startup: { startupForm: 'brand_new' } }),
  p({ id: 'startup-convert', module: 'startup-tax', title: '개인사업자 → 법인전환한 경우', when: '법인으로 바꿨을 때 — 감면 기간이 이어지는지', startup: { startupForm: 'conversion' } }),
  p({ id: 'startup-move', module: 'startup-tax', title: '본점을 과밀억제권역 밖으로 옮기면', when: '수도권 과밀억제권역 안 업체 — 옮기면 감면율이 바뀌는지(감면율은 창업한 곳 기준)', startup: { startupForm: 'brand_new', region: 'other_local', overconcentration: 'no' } }),
  // NX-4 감면이 안 될 수 있는 창업 형태 — 미리 알려 주는 것이 상담
  // D-328 창업 3년 안 벤처 확인 — 과밀억제권역 · 수도권 일반 창업은 0 · 25% → 창업벤처 50%(조특법 §6②)
  p({ id: 'startup-venture', module: 'startup-tax', title: '창업 3년 안에 벤처기업 확인을 받으면', when: '과밀억제권역 · 수도권 일반 창업 — 벤처 확인으로 감면율이 오르는지(창업벤처 50%)', startup: { startupForm: 'brand_new', ventureDate: 'today' } }),
  p({ id: 'startup-acquire', module: 'startup-tax', title: '남의 사업을 넘겨받아(양수) 시작했으면', when: '기존 사업장 · 설비를 인수해 시작했을 때 — 창업으로 보는지', startup: { startupForm: 'acquisition' } }),
  p({ id: 'startup-reopen', module: 'startup-tax', title: '같은 업종으로 다시 창업했으면', when: '예전에 같은 업종 사업을 접고 다시 시작했을 때 — 창업으로 보는지', startup: { startupForm: 'reopen_same' } }),
  // 정책자금 3 — 진단(같은 엔진)
  p({ id: 'policy-working', module: 'policy-funding', title: '운전자금(인건비 · 원자재) 필요', when: '매출은 있는데 운영 자금이 빠듯할 때', policy: { purpose: '운전자금' } }),
  p({ id: 'policy-facility', module: 'policy-funding', title: '기계 · 설비 사기(시설자금)', when: '설비 투자 견적이 있을 때', policy: { purpose: '시설자금', quoteReady: '있음' } }),
  p({ id: 'policy-hiring', module: 'policy-funding', title: '청년 채용 계획과 함께 신청', when: '자금과 함께 고용을 늘릴 때 — 가점', policy: { purpose: '운전자금', hiringPlan: '있음', youthEmployment: '예정' } }),
  // NX-4 정책자금 진단 화면의 '자금 목적 · 쓸 곳' 칸 값만 — 진행 가능성 · 기관은 엔진이 판단
  p({ id: 'policy-startup', module: 'policy-funding', title: '창업 초기 — 창업자금', when: '창업한 지 얼마 안 돼 사업 자금이 필요할 때', policy: { purpose: '창업자금' } }),
  p({ id: 'policy-interior', module: 'policy-funding', title: '매장 · 사무실 인테리어(시설자금)', when: '사업장을 꾸미거나 리모델링할 때', policy: { purpose: '시설자금', facilityUse: '인테리어' } }),
  p({ id: 'policy-refinance', module: 'policy-funding', title: '고금리 대출 갈아타기(대환)', when: '금리가 높은 대출 이자가 부담될 때', policy: { purpose: '운전자금', workingCapitalUse: '고금리 대환' } }),
  p({ id: 'policy-emergency', module: 'policy-funding', title: '매출이 갑자기 줄어 긴급 경영안정', when: '매출 급감 · 거래처 부도 등으로 급히 버텨야 할 때', policy: { purpose: '긴급자금' } }),
]

/* ---- D-211 모듈 화면 '넣은 가정' 칩 · [가정 빼기] ---- */

/** 칩 하나 — field 는 그 모듈 입력 칸 이름(고용지원금은 칸이 아니라 상황 전체라 ''). 절세는 상황 문장이 '원하는 것' 칸에 그대로 보여 칩을 두지 않는다 */
export interface PresetAssumption {
  field: string
  text: string
}

const man = (won: number) => `${Math.round(won / 10_000).toLocaleString('ko-KR')}만원`
/** 1억 넘는 금액은 '10억원' · '3억 5,000만원'(만원으로만 쓰면 '100,000만원') */
const big = (won: number) => {
  const eok = Math.floor(won / 100_000_000)
  const rest = Math.round((won % 100_000_000) / 10_000)
  return eok > 0 ? `${eok.toLocaleString('ko-KR')}억${rest > 0 ? ` ${rest.toLocaleString('ko-KR')}만` : ''}원` : man(won)
}
// 고용지원금 진단 화면의 '1. 상황' 단추와 같은 말
const SITUATION_LABEL: Record<string, string> = { new: '신규 채용', retain: '재직자 처우개선', childcare: '출산·육아' }
// 채용 진단 화면 '대상' 단추와 같은 말(NX-4 — '여성' 만 쓰면 누구인지 모호)
const CAT_LABEL: Record<string, string> = { 여성: '경력단절 여성', 취약계층: '취업취약계층' }
const STARTUP_FORM_LABEL: Record<string, string> = { brand_new: '새로 창업', conversion: '개인 → 법인전환', acquisition: '사업 양수', reopen_same: '같은 업종 재창업', succession: '사업 승계' }
const REGION_LABEL: Record<string, string> = { seoul: '서울', gyeonggi_incheon: '경기/인천', metro_city: '지방 광역시', other_local: '기타 지방' }

/** 이 상황 예시가 넣은 가정 — 업체 숫자(직원 수 · 매출 · 주소)는 빼고, 상황을 그리는 값만 */
export function presetAssumptions(s: ScenarioPreset): PresetAssumption[] {
  const out: PresetAssumption[] = []
  if (s.lab) {
    if (s.lab.payroll > 0) out.push({ field: 'payroll', text: `인건비 ${man(s.lab.payroll)}` })
    if (s.lab.material > 0) out.push({ field: 'material', text: `재료비 ${man(s.lab.material)}` })
    if (s.lab.other > 0) out.push({ field: 'other', text: `기타 연구비 ${man(s.lab.other)}` })
    out.push({ field: 'category', text: s.lab.category })
  }
  if (s.startup) {
    if (s.startup.startupForm) out.push({ field: 'startupForm', text: STARTUP_FORM_LABEL[s.startup.startupForm] ?? s.startup.startupForm })
    if (s.startup.region) out.push({ field: 'region', text: `본점 ${REGION_LABEL[s.startup.region] ?? s.startup.region}` })
    if (s.startup.overconcentration === 'no') out.push({ field: 'overconcentration', text: '과밀억제권역 밖' })
    else if (s.startup.overconcentration === 'yes') out.push({ field: 'overconcentration', text: '과밀억제권역 안' })
    if (s.startup.ventureDate) out.push({ field: 'ventureDate', text: '벤처 확인(오늘 받았다고 보고)' })
  }
  if (s.policy) {
    if (s.policy.purpose) out.push({ field: 'purpose', text: s.policy.purpose })
    if (s.policy.quoteReady === '있음') out.push({ field: 'quoteReady', text: '설비 견적 있음' })
    if (s.policy.facilityUse && s.policy.facilityUse !== '해당없음') out.push({ field: 'facilityUse', text: `시설 · ${s.policy.facilityUse}` })
    if (s.policy.workingCapitalUse && s.policy.workingCapitalUse !== '해당없음') out.push({ field: 'workingCapitalUse', text: `쓸 곳 · ${s.policy.workingCapitalUse}` })
    if (s.policy.hiringPlan === '있음') out.push({ field: 'hiringPlan', text: '채용 계획 있음' })
    if (s.policy.youthEmployment === '예정') out.push({ field: 'youthEmployment', text: '청년 채용 예정' })
  }
  if (s.calc) {
    const c = s.calc
    if (c.amount) out.push({ field: CALC_AMOUNT_FIELD[c.sub] ?? '', text: `${c.sub === 'w1' ? '빌려준 돈' : c.sub === 'w2' ? '면제한 빚' : '넣어 준 재산'} ${big(c.amount)}` })
    if (c.sub === 'w1') out.push({ field: '', text: '이자 없이' })
    if (c.share?.who === 'child') out.push({ field: 'x1_rows', text: `자녀 신주 — 기존 주식의 ${c.share.pct}%` }, { field: 'x1_issue', text: '인수가 = 액면가' })
    if (c.share?.who === 'ceo') out.push({ field: 'x2_rows', text: `대표 주식 ${c.share.pct}% 감자` }, { field: 'x2_redeem', text: '감자대가 = 액면가' })
    if (c.key === 't9') out.push({ field: 'inc_a_business', text: '사업소득만(급여 · 배당 0)' })
  }
  if (s.hiring) {
    const h = s.hiring
    const words = [SITUATION_LABEL[h.situation] ?? '', ...h.cats.filter((c) => c !== '육아' && c !== '재직').map((c) => CAT_LABEL[c] ?? c), ...h.specials, h.age !== null ? `만 ${h.age}세` : '', h.empType ?? '']
    for (const w of [...new Set(words)]) if (w) out.push({ field: '', text: w })
  }
  return out
}

/** 상황 예시가 넣은 칸 중 아직 그 값 그대로인 칸 — 그 뒤에 직접 고친 칸은 대표 값이라 빼지 않는다 */
export function presetFieldsKept<T extends object>(cur: T, applied: Partial<T>): (keyof T)[] {
  return (Object.keys(applied) as (keyof T)[]).filter((k) => String(cur[k] ?? '') === String(applied[k] ?? ''))
}

/** [가정 빼기] — 아직 가정 그대로인 칸만 상황 예시 전 값으로 되돌린다 */
export function withoutPresetFields<T extends object>(cur: T, applied: Partial<T>, before: Partial<T>): T {
  const next = { ...cur }
  for (const k of presetFieldsKept(cur, applied)) next[k] = before[k] as T[keyof T]
  return next
}

export function scenarioPreset(id: string | null | undefined): ScenarioPreset | null {
  if (!id) return null
  return SCENARIO_PRESETS.find((s) => s.id === id) ?? null
}

/**
 * D-393 세금 계산기마다 이어 둘 절세 설계 상황 — 그 계산기와 같은 식을 쓰는 상황만.
 * 계산기 화면 '상황 예시로 바로' 에 함께 놓아, 01 · 02 · 03 · 04 · 07 · 08 · 09 에서도 한 번 누르면 이 업체 숫자로 설계까지 간다(05 · 06 · 03 법인전환은 계산기 상황).
 */
export const CALC_PLAN_PRESETS: Readonly<Record<string, readonly string[]>> = {
  t2: ['tax-salary-rate', 'tax-salary-net'],
  t6: ['tax-retire'],
  t9: ['tax-cash-1e', 'tax-cash-3e-split'],
  t5: ['tax-gift-10', 'tax-gift-free'],
  t1: ['tax-loan'],
  t4: ['tax-inherit', 'tax-succession'],
  t3: ['tax-gift-10', 'tax-treasury'],
}

export function planPresetsForCalc(calcKey: string): ScenarioPreset[] {
  return (CALC_PLAN_PRESETS[calcKey] ?? []).map((id) => scenarioPreset(id)).filter((p): p is ScenarioPreset => !!p && p.module === 'tax' && !!p.taxText && !p.calc)
}

/** 모듈 화면 주소 — 업체 · 가정. D-243: 계산기 상황은 그 계산기 · 그 탭으로 */
export function scenarioPath(s: Pick<ScenarioPreset, 'id' | 'module' | 'calc'>, clientId: string): string {
  const calc = s.calc ? `&m=calc&c=${s.calc.key}&s=${s.calc.sub}` : ''
  return `${SCENARIO_MODULE_PATH[s.module]}?client=${encodeURIComponent(clientId)}${calc}&preset=${encodeURIComponent(s.id)}`
}

/** D-328 상황 예시의 창업감면 값 — ventureDate 'today' 는 오늘 날짜로(판정기 · 상황 예시 · 설계서가 같은 값) */
export function presetStartup(s: ScenarioPreset['startup'], today: string): ScenarioPreset['startup'] {
  if (!s) return s
  return s.ventureDate === 'today' ? { ...s, ventureDate: today } : s
}
