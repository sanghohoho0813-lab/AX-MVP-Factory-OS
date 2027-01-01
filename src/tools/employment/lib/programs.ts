/**
 * 고용지원금 규칙표 — DEFAULT_PROGRAMS 15개.
 *
 * 원본(SubsidyApp.jsx 60~107 줄)에서 이름·금액·회차·서류·note·match 를 글자 하나 바꾸지 않고 옮겼다.
 * 그 뒤 공식 문서로 고친 값은 원본 사본도 같이 고친다(D-978 고용촉진 기한 · D-334 계속고용 · D-981 육아 네 가지 회차 · 글).
 * 진단(eligibility.ts)·회차 일정(schedule.ts)이 전부 이 표만 읽는다.
 */

import type { ProgramGroup } from './constants'

export type EmpType = '정규직' | '계약직' | '인턴' | '대체인력'
export type Gender = 'male' | 'female'

export interface ProgramRound {
  month: number
  amount: number
  label: string
}

export interface ProgramMatch {
  cats: string[]
  ageMin: number | null
  ageMax: number | null
  milExtend?: boolean
  gender: Gender | 'any'
  empTypes: EmpType[]
  preApply: boolean
  companyMin?: number | null
  companyMax: number | null
  regionSensitive: boolean
  bosuFloor: boolean
  special?: string[]
  deprecated?: boolean
}

export interface Program {
  id: string
  name: string
  year: number
  group: ProgramGroup
  color: string
  totalAmount: number
  rounds: ProgramRound[]
  companyDocs: string[]
  employeeDocs: string[]
  hasEligibility?: boolean
  isCustom: boolean
  isBuiltIn: boolean
  note: string
  applyUrl: string
  match: ProgramMatch
  /**
   * D-981 회차를 세는 날의 이름 — 입사일이 아닌 지원금(육아휴직 · 단축 · 대체인력 · 업무분담은 그 시작일부터 n개월).
   * 회차 일정 탭의 날짜 칸 이름 · 요약 글에 쓴다(신청기한 기준일 `claimRules.baseLabel` 과는 다를 수 있다 — 육아휴직 기한은 종료일부터).
   */
  roundBase?: string
}

/**
 * D-981 육아휴직 · 단축 지원금 — 쓰는 동안 3개월마다 50% · 나머지 50% 는 끝난 뒤 6개월 계속 고용하면(고용보험법 시행령 제29조 · 고시 별지 서식 작성방법 — 단가는 별표 5).
 * 회차표는 12개월 · 월 30만원 예시(나머지 회차 = 12 + 6 = 18개월째) — 실제 기간이 다르면 회차 날짜도 다르다.
 */
function halfRounds(monthly: number, months: number, restLabel: string): ProgramRound[] {
  const out: ProgramRound[] = []
  for (let done = 0; done < months; done += 3) {
    const m = Math.min(3, months - done)
    out.push({ month: done + m, amount: Math.round(monthly * m * 0.5), label: `${out.length + 1}차(${done + m}개월 · 절반)` })
  }
  out.push({ month: months + 6, amount: Math.round(monthly * months * 0.5), label: restLabel })
  return out
}

/** 분기마다 같은 금액 · 3년(12번) — 고령자 계속고용장려금 */
function quarterRounds(amount: number): ProgramRound[] {
  return Array.from({ length: 12 }, (_, i) => ({ month: (i + 1) * 3, amount, label: `${Math.floor(i / 4) + 1}년 차 ${(i % 4) + 1}분기` }))
}

export const DEFAULT_PROGRAMS: Record<string, Program> = {
  youth_jump: {
    id: 'youth_jump',
    name: '청년일자리도약장려금',
    year: 2026,
    group: '신규채용',
    color: '#1D4ED8',
    totalAmount: 7200000,
    rounds: [
      { month: 6, amount: 3600000, label: '1차(6개월)' },
      { month: 9, amount: 1800000, label: '2차(9개월)' },
      { month: 12, amount: 1800000, label: '3차(12개월)' },
    ],
    companyDocs: ['사업자등록증', '사업참여신청서', '사업주확인서', '협약서', '기업통장사본', '4대보험가입자명부', '개인정보동의서(사업주)', '고용보험취득확인서'],
    employeeDocs: ['근로계약서', '임금대장(6개월)', '급여이체확인서류', '개인정보동의서(근로자)', '최종학력확인서(졸업증명서)', '사실증명확인서'],
    hasEligibility: true,
    isCustom: false,
    isBuiltIn: true,
    note: '수도권: 기업 720만(취업애로요건 필수). 비수도권(강화·옹진·가평·연천 포함): 기업 720만+청년 근속인센티브 480~720만(2026년 채용분). 사전신청 후 채용(예외: 입사일 기준 3개월 내). 6개월 유지 후 1차 지급. 평균 월급 450만 이하. 2027년 채용분은 1/25부터 — 수도권도 직무역량 프로그램 수료 청년이면 중소 · 중견 모두 대상 · 청년 몫 수도권 480만 · 비수도권 1,440~1,800만(고용노동부 발표) · 회차 · 기한은 새 지침으로 확인.',
    applyUrl: '고용24(work24.go.kr)',
    match: { cats: ['청년'], ageMin: 15, ageMax: 34, milExtend: true, gender: 'any', empTypes: ['정규직'], preApply: true, companyMax: null, regionSensitive: true, bosuFloor: true },
  },
  work_exp: {
    id: 'work_exp',
    name: '미래내일 일경험',
    year: 2026,
    group: '신규채용',
    color: '#2563EB',
    totalAmount: 1400000,
    rounds: [
      { month: 1, amount: 200000, label: '1개월' },
      { month: 2, amount: 200000, label: '2개월' },
      { month: 3, amount: 200000, label: '3개월' },
      { month: 4, amount: 200000, label: '4개월' },
    ],
    companyDocs: ['사업자등록증', '사업참여신청서', '운영계획서', '협약서', '개인정보동의서'],
    employeeDocs: ['참여신청서', '동의서및서약서', '출근부', '수당지급확인서'],
    isCustom: false,
    isBuiltIn: true,
    note: '인턴형 기준 기업 월20만+멘토수당 별도. 청년 주35만 수당. 기업 고용보험 10인↑(예외 벤처/이노/메인). 청년 미취업·사업자등록 불가.',
    applyUrl: '고용24 / 1811-8447',
    match: { cats: ['청년'], ageMin: 15, ageMax: 34, milExtend: true, gender: 'any', empTypes: ['인턴'], preApply: true, companyMax: null, regionSensitive: false, bosuFloor: false },
  },
  saeil_women: {
    id: 'saeil_women',
    name: '새일여성인턴제',
    year: 2026,
    group: '신규채용',
    color: '#2563EB',
    totalAmount: 4000000,
    rounds: [
      { month: 1, amount: 800000, label: '인턴1개월' },
      { month: 2, amount: 800000, label: '인턴2개월' },
      { month: 3, amount: 800000, label: '인턴3개월' },
      { month: 9, amount: 800000, label: '고용유지1차' },
      { month: 15, amount: 800000, label: '고용유지2차' },
    ],
    companyDocs: ['사업자등록증', '사업참여신청서', '인턴약정서', '협약서', '기업통장사본'],
    employeeDocs: ['구직등록확인서', '근로계약서', '임금대장', '급여이체확인서류'],
    isCustom: false,
    isBuiltIn: true,
    note: '기업 최대 400만. 새일센터 연계·인턴약정 먼저. 고용보험 5인↑~1000인미만. 가족채용 영구배제.',
    applyUrl: '여성새로일하기센터(saeil.mogef.go.kr)',
    match: { cats: ['여성'], ageMin: null, ageMax: null, gender: 'female', empTypes: ['인턴', '정규직'], preApply: true, companyMax: 1000, regionSensitive: false, bosuFloor: false, special: ['경력단절'] },
  },
  emp_promo: {
    id: 'emp_promo',
    name: '고용촉진장려금',
    year: 2026,
    group: '신규채용',
    color: '#0284C7',
    totalAmount: 7200000,
    rounds: [
      { month: 6, amount: 3600000, label: '1회차(6개월)' },
      { month: 12, amount: 3600000, label: '2회차(12개월)' },
    ],
    companyDocs: ['사업자등록증', '고용촉진장려금 지급신청서', '근로계약서', '고용보험확인서'],
    employeeDocs: ['근로계약서', '월별급여대장', '급여이체증빙', '취업지원프로그램 이수증'],
    isCustom: false,
    isBuiltIn: true,
    note: '우선지원/중견 연 720만. 취업지원프로그램 이수자·중증장애인·여성가장 정규직(계약직은 1년 이상 계약 · 고시 별표 2 대상만). 월 보수 126만↑(2026년까지 고용한 사람은 124만↑). 고용한 날부터 12개월 안 첫 신청(2026.7.1 부터 고용한 근로자는 1년 6개월).',
    applyUrl: '고용24(work24.go.kr)',
    match: { cats: ['취약계층'], ageMin: null, ageMax: null, gender: 'any', empTypes: ['정규직', '계약직'], preApply: false, companyMax: null, regionSensitive: false, bosuFloor: true, special: ['프로그램이수'] },
  },
  senior_intern: {
    id: 'senior_intern',
    name: '시니어 인턴십',
    year: 2026,
    group: '신규채용',
    color: '#2563EB',
    totalAmount: 5500000,
    rounds: [
      { month: 3, amount: 1200000, label: '1단계(3개월)' },
      { month: 9, amount: 1500000, label: '2단계(6개월)' },
      { month: 18, amount: 900000, label: '3단계(18개월)' },
      { month: 24, amount: 900000, label: '3단계(24개월)' },
      { month: 36, amount: 1000000, label: '3단계(36개월)' },
    ],
    companyDocs: ['사업자등록증', '사업참여신청서', '협약서', '4대보험가입자명부'],
    employeeDocs: ['근로계약서', '사전교육 이수증', '월별급여대장'],
    isCustom: false,
    isBuiltIn: true,
    note: '일반형 최대 550만. 만60세↑. 한국노인인력개발원 사전승인 필수. 요양보호사·경비·청소 등 단순노무 제외.',
    applyUrl: '한국노인인력개발원 / seniorro.or.kr',
    match: { cats: ['고령자'], ageMin: 60, ageMax: null, gender: 'any', empTypes: ['정규직', '인턴'], preApply: true, companyMax: null, regionSensitive: false, bosuFloor: false },
  },
  disabled_emp: {
    id: 'disabled_emp',
    name: '장애인 고용장려금',
    year: 2026,
    group: '신규채용',
    color: '#1E3A5F',
    totalAmount: 5400000,
    rounds: [{ month: 1, amount: 450000, label: '월(예시·중증여)' }],
    companyDocs: ['고용장려금 지급신청서', '장애인 근로자 명부', '근로계약서'],
    employeeDocs: ['장애인증명서', '근로계약서', '월별임금대장'],
    isCustom: false,
    isBuiltIn: true,
    note: '경증 남35/여50, 중증 남70/여90만 매월. 고용보험 가입+최저임금↑ 필수.',
    applyUrl: '한국장애인고용공단 e-신고(esingo.or.kr)',
    match: { cats: ['장애인'], ageMin: null, ageMax: null, gender: 'any', empTypes: ['정규직', '계약직'], preApply: false, companyMax: null, regionSensitive: false, bosuFloor: false, special: ['장애'] },
  },
  regular_convert: {
    id: 'regular_convert',
    name: '정규직 전환 지원금',
    year: 2026,
    group: '재직자유지',
    color: '#475569',
    totalAmount: 7200000,
    rounds: [
      { month: 3, amount: 1800000, label: '1차(3개월)' },
      { month: 6, amount: 1800000, label: '2차(6개월)' },
      { month: 9, amount: 1800000, label: '3차(9개월)' },
      { month: 12, amount: 1800000, label: '4차(12개월)' },
    ],
    companyDocs: ['사업참여신청서', '정규직전환 근로계약서', '사업자등록증', '취업규칙'],
    employeeDocs: ['전환 전 근로계약서', '전환 후 근로계약서', '월별임금대장'],
    isCustom: false,
    isBuiltIn: true,
    note: '기본 월40만+임금 20만원↑ 오르면 월20만 더=연720. 피보험자 5인↑ 30인미만 · 2027년 참여신청부터 30인↑ 우선지원대상 · 중견도 비정규직 청년(만 15~34세)을 바꾸면. 참여신청 · 승인 먼저(예산 한정). 6개월↑ 기간제→정규직. 먼저 전환하면 0원.',
    applyUrl: '고용24(work24.go.kr)',
    match: { cats: ['재직'], ageMin: null, ageMax: null, gender: 'any', empTypes: ['계약직'], preApply: true, companyMax: 30, regionSensitive: false, bosuFloor: true, special: ['정규직전환'] },
  },
  senior_continue: {
    id: 'senior_continue',
    name: '고령자 계속고용 장려금',
    year: 2026,
    group: '재직자유지',
    color: '#475569',
    // D-334: 2026 고용노동부 안내 — 수도권 월 30만 · 비수도권 월 40만, 최대 3년(예전 표는 2년 720만 · 100인 미만이었다)
    totalAmount: 10800000,
    rounds: quarterRounds(900000),
    companyDocs: ['지급신청서', '취업규칙(정년 명문화)', '재고용 근로계약서'],
    employeeDocs: ['근로계약서', '월별임금대장'],
    isCustom: false,
    isBuiltIn: true,
    note: '수도권 월30만(분기90만) 최대3년 1,080만. 비수도권 월40만(분기120만) 최대3년 1,440만(2026). 정년연장·폐지·재고용(1년 이상 계약) 취업규칙 필수 · 월 보수 124만↑. 우선지원대상·중견기업 · 60세 이상 피보험자 30% 이하 · 피보험자 30%(최대 30명)까지.',
    applyUrl: '고용24(work24.go.kr)',
    match: { cats: ['고령자', '재직'], ageMin: 55, ageMax: null, gender: 'any', empTypes: ['정규직', '계약직'], preApply: false, companyMax: null, regionSensitive: true, bosuFloor: true, special: ['정년도달'] },
  },
  worklife45: {
    id: 'worklife45',
    name: '워라밸+4.5 프로젝트',
    year: 2026,
    group: '재직자유지',
    color: '#475569',
    totalAmount: 7200000,
    rounds: [
      { month: 3, amount: 1800000, label: '1분기' },
      { month: 6, amount: 1800000, label: '2분기' },
      { month: 9, amount: 1800000, label: '3분기' },
      { month: 12, amount: 1800000, label: '4분기' },
    ],
    companyDocs: ['노사합의서', '사업참여신청서(재단)', '근태관리 증빙', '취업규칙'],
    employeeDocs: ['변경 근로계약서'],
    isCustom: false,
    isBuiltIn: true,
    note: '기존직원 1명당 — 20~50인미만 부분 월30만 · 전면 월50만 / 50인↑ 부분 월20만 · 전면 월40만(비수도권 등 월10만 더) · 1년. 2027년 참여신청부터 부분 = 주 2시간↑ 4시간미만 · 전면 = 주 4시간↑ 줄일 때(2시간 미만은 지원 없음) · 야간근로 줄이기도. 신규채용 1명당 월60~80만 더. 20인↑ 우선지원대상. 노사발전재단(nosa.or.kr) 사전신청.',
    applyUrl: '노사발전재단(nosa.or.kr)',
    match: { cats: ['재직'], ageMin: null, ageMax: null, gender: 'any', empTypes: ['정규직', '계약직'], preApply: true, companyMin: 20, companyMax: null, regionSensitive: false, bosuFloor: true, special: ['주4.5일제'] },
  },
  parental_leave: {
    id: 'parental_leave',
    name: '육아휴직 지원금(사업주)',
    year: 2026,
    group: '육아',
    color: '#059669',
    totalAmount: 3600000,
    // D-981 공식: 휴직 중 3개월마다 50% · 나머지 50% 는 복직 뒤 6개월 계속 고용하면(예전 표는 휴직 중 3개월마다 전액이었다)
    rounds: halfRounds(300000, 12, '나머지 절반(복직 6개월 뒤)'),
    companyDocs: ['육아휴직 확인서', '사업자등록증', '근로계약서'],
    employeeDocs: ['육아휴직 신청서', '가족관계증명서', '휴직 발령 증빙'],
    isCustom: false,
    isBuiltIn: true,
    note: '사업주 월30만(우선지원대상 · 30일↑ 허용 · 최대 1년 6개월). 휴직 중 3개월마다 절반 · 나머지 절반은 복직 뒤 6개월 계속 고용하면(그 전에 직원이 스스로 그만둬도 받음 — 퇴사 다음 날부터 12개월 안 신청). 남성 육아휴직 첫~세 번째 월20만 추가(2026년 기간은 월10만). 만12개월 이내 자녀 특례(첫3개월 월100만)는 2026년까지 시작한 휴직만. 회차는 12개월 휴직 예시.',
    roundBase: '휴직 시작일',
    applyUrl: '고용24(work24.go.kr)',
    match: { cats: ['육아'], ageMin: null, ageMax: null, gender: 'any', empTypes: ['정규직', '계약직'], preApply: false, companyMax: null, regionSensitive: false, bosuFloor: true, special: ['육아휴직'] },
  },
  parental_reduce: {
    id: 'parental_reduce',
    name: '육아기 근로시간 단축(사업주)',
    year: 2026,
    group: '육아',
    color: '#059669',
    totalAmount: 3600000,
    // D-981 공식: 단축 중 3개월마다 50% · 나머지 50% 는 단축이 끝난 뒤 6개월 계속 고용하면
    rounds: halfRounds(300000, 12, '나머지 절반(단축 끝 6개월 뒤)'),
    companyDocs: ['근로시간 단축 확인서', '사업자등록증', '변경 근로계약서'],
    employeeDocs: ['단축 신청서', '가족관계증명서', '변경 근로계약서'],
    isCustom: false,
    isBuiltIn: true,
    note: '사업주 월30만(만12세↓ 자녀 · 1년, 육아휴직 안 쓴 기간 2배 더해 최대 3년). 단축 중 3개월마다 절반 · 나머지 절반은 단축 끝난 뒤 6개월 계속 고용하면(그 전에 직원이 스스로 그만둬도 받음 — 퇴사 다음 날부터 12개월 안 신청). 처음 허용한 사업장 월10만 추가는 2026년까지 시작한 단축만. 근로자 단축급여는 직원 본인 신청(회사 몫 아님). 회차는 12개월 예시.',
    roundBase: '단축 시작일',
    applyUrl: '고용24(work24.go.kr)',
    match: { cats: ['육아'], ageMin: null, ageMax: null, gender: 'any', empTypes: ['정규직', '계약직'], preApply: false, companyMax: null, regionSensitive: false, bosuFloor: true, special: ['근로시간단축'] },
  },
  replace_worker: {
    id: 'replace_worker',
    name: '대체인력 지원금',
    year: 2026,
    group: '육아',
    color: '#047857',
    totalAmount: 21000000,
    rounds: [{ month: 1, amount: 1400000, label: '월(예시·30인미만)' }],
    companyDocs: ['대체인력 채용 증빙', '육아휴직 확인서', '사업자등록증'],
    employeeDocs: ['대체인력 근로계약서', '월별임금대장', '급여이체증빙'],
    isCustom: false,
    isBuiltIn: true,
    note: '대체인력 1명 월최대 — 30인미만 140만 · 30인이상 130만(단축 대체 120만 · 시간 비례). 준 임금의 80%까지. 인수인계(시작 전 2개월 · 육아휴직 복직 뒤 1개월)도 같은 단가. 2026년부터 쓰는 동안 3개월마다 전액(2025년 이전에 뽑은 대체인력은 ★ 고용센터 확인). 총액은 30인미만 · 휴직 12개월 + 인수인계 3개월 예시. 업무분담 · 특례 육아휴직 지원금(2026년까지 시작한 휴직)과 중복 불가. 사용 3개월 전~1년 뒤 감원 시 반환.',
    roundBase: '대체인력 사용 시작일',
    applyUrl: '고용24 + 인재채움뱅크',
    match: { cats: ['육아'], ageMin: null, ageMax: null, gender: 'any', empTypes: ['계약직', '정규직'], preApply: false, companyMax: null, regionSensitive: false, bosuFloor: true, special: ['대체인력'] },
  },
  work_share: {
    id: 'work_share',
    name: '동료 업무분담 지원금',
    year: 2026,
    group: '육아',
    color: '#059669',
    // D-981 총액 · 회차는 한 달(30인미만) 예시 그대로 — 총액을 올리면 원본 화면이 이미 등록한 직원의 예상액 · 성공보수까지 바꿔 센다
    totalAmount: 600000,
    rounds: [{ month: 1, amount: 600000, label: '월(예시·30인미만)' }],
    companyDocs: ['업무분담수당 지급 증빙', '육아휴직 확인서'],
    employeeDocs: ['임금명세서(업무분담수당 명시)'],
    isCustom: false,
    isBuiltIn: true,
    note: '동료에게 실제로 준 업무분담 수당만큼(임금명세서에 따로) — 육아휴직 월최대 30인미만 60만 · 30인이상 40만 · 단축 20만 · 배우자 출산휴가 1명당 60만/40만 한 번. 같은 휴직에 대체인력과 중복 불가. 회차 · 총액은 한 달(30인미만) 예시.',
    roundBase: '업무분담 시작일',
    applyUrl: '고용24(work24.go.kr)',
    match: { cats: ['육아'], ageMin: null, ageMax: null, gender: 'any', empTypes: ['정규직', '계약직'], preApply: false, companyMax: null, regionSensitive: false, bosuFloor: true, special: ['업무분담'] },
  },
  emp_retention: {
    id: 'emp_retention',
    name: '고용유지지원금',
    year: 2026,
    group: '재직자유지',
    color: '#475569',
    totalAmount: 6000000,
    rounds: [
      { month: 1, amount: 1500000, label: '1개월' },
      { month: 2, amount: 1500000, label: '2개월' },
      { month: 3, amount: 1500000, label: '3개월' },
      { month: 4, amount: 1500000, label: '4개월' },
    ],
    companyDocs: ['고용유지조치계획서', '사업자등록증', '임금대장', '고용보험 피보험자 명부', '휴업·단축 협약서'],
    employeeDocs: ['고용유지조치 동의서', '월별임금대장', '출근부(단축 확인)'],
    isCustom: false,
    isBuiltIn: true,
    note: '경영 위기 시 해고 대신 휴업·단축 선택 기업 지원. 우선지원 2/3, 대규모 1/2 보전. 연간 최대 180일(고용위기지역 등 특례). 사전 계획 신청 필수.',
    applyUrl: '고용24(work24.go.kr)',
    match: { cats: ['재직'], ageMin: null, ageMax: null, gender: 'any', empTypes: ['정규직', '계약직'], preApply: true, companyMax: null, regionSensitive: false, bosuFloor: false },
  },
  job_sharing: {
    id: 'job_sharing',
    name: '일자리함께하기 지원금',
    year: 2026,
    group: '재직자유지',
    color: '#475569',
    totalAmount: 7200000,
    rounds: [
      { month: 3, amount: 1800000, label: '1분기' },
      { month: 6, amount: 1800000, label: '2분기' },
      { month: 9, amount: 1800000, label: '3분기' },
      { month: 12, amount: 1800000, label: '4분기' },
    ],
    companyDocs: ['사업참여신청서', '노사합의서(단축협약)', '취업규칙', '4대보험 피보험자 명부', '근태관리 증빙'],
    employeeDocs: ['변경 근로계약서', '월별임금대장'],
    isCustom: false,
    isBuiltIn: true,
    note: '새로 신청을 받지 않아요(2024년 1월부터 신규 지원 종료 — 고용노동부 고시). 그 전에 승인받은 회사의 남은 회차만.',
    applyUrl: '고용24(work24.go.kr)',
    match: { cats: ['재직'], ageMin: null, ageMax: null, gender: 'any', empTypes: ['정규직'], preApply: true, companyMin: null, companyMax: null, regionSensitive: false, bosuFloor: false, special: ['일자리나누기'] },
  },
}

/**
 * D-334: 지역에 따라 1인 금액이 다른 지원금 — 비수도권 단가(2026).
 * 규칙표(DEFAULT_PROGRAMS)는 수도권 금액을 적고, 비수도권이면 여기 금액으로 바꿔 보여 준다.
 */
const NON_METRO: Record<string, { totalAmount: number; rounds: ProgramRound[] }> = {
  senior_continue: { totalAmount: 14400000, rounds: quarterRounds(1200000) },
}

/**
 * 청년일자리도약장려금 — 청년 본인이 받는 근속 인센티브(회사 몫과 따로 · 2년). 채용한 해로 고른다.
 *  - 2026년 채용분: 비수도권만 480만 · 600만 · 720만(2026년 사업운영 지침)
 *  - D-1076 2027년 채용분: 수도권 480만(새로 · 대기업 취업 제외) · 비수도권 1,440만 ~ 1,800만 — 고용노동부 보도참고자료(2026.12.31) · 시행 2027.1.25.
 *    지급 회차 · 신청기한 · 1,440만/1,800만 가르는 기준은 새 지침이 나와야 안다 → 늘 '새 지침으로 확인' 을 붙인다.
 */
export function youthStayBonus(metro: boolean, hireDay: string): { text: string; fresh: boolean } | null {
  if (hireDay >= '2027-01-01') return { text: metro ? '480만' : '1,440만 ~ 1,800만', fresh: true }
  return metro ? null : { text: '480만 ~ 720만', fresh: false }
}
/** 2027년 사업이 시작하는 날(보도참고자료) */
export const YOUTH_JUMP_2027_FROM = '2027-01-25'

/**
 * 업체 지역에 맞는 금액으로 — 비수도권이면 NON_METRO 금액.
 * 사용자가 규칙표 금액을 직접 고친 지원금(기본 수도권 금액과 다름)은 그대로 둔다.
 */
export function programForRegion<P extends Pick<Program, 'id' | 'totalAmount' | 'rounds'>>(p: P, region: '수도권' | '비수도권' | null | undefined): P {
  const alt = NON_METRO[p.id]
  const base = DEFAULT_PROGRAMS[p.id]
  if (!alt || !base || region !== '비수도권' || p.totalAmount !== base.totalAmount) return p
  return { ...p, totalAmount: alt.totalAmount, rounds: alt.rounds.map((r) => ({ ...r })) }
}

/**
 * D-334 명부 진단 후보 수 → 최대 예상 지원금(원) — 지금 규칙표 · 회사 지역 금액으로.
 * 저장된 옛 합계(예: 계속고용 720만 시절)를 다시 셀 때도 쓴다. 금액을 셀 수 있는 지원금만(육아 등은 0).
 */
export const ROSTER_SUBSIDY_KEYS: readonly string[] = ['youth_jump', 'emp_promo', 'senior_continue', 'senior_intern', 'saeil_women']
export function rosterSubsidyTotal(summary: readonly { key: string; candidateCount?: number }[] | null | undefined, region?: '수도권' | '비수도권' | null): number {
  let won = 0
  for (const s of summary || []) {
    const p = DEFAULT_PROGRAMS[s.key]
    if (!p || !ROSTER_SUBSIDY_KEYS.includes(s.key)) continue
    // 만원 단위로 맞춘다(명부 화면 · 원본 앱과 같은 숫자)
    won += (Number(s.candidateCount) || 0) * Math.round(programForRegion(p, region).totalAmount / 10000) * 10000
  }
  return won
}

/** 회차 금액 합 */
export function roundsSum(p: Pick<Program, 'rounds'> | null | undefined): number {
  return ((p && p.rounds) || []).reduce((s, r) => s + (Number(r.amount) || 0), 0)
}

/**
 * D-136: 회차 합과 규칙표 총액이 다른 지원금 — 금액을 짐작해 고치지 않고, 화면에 ★ 로 알린다.
 * (월 단위 예시 회차 · 2년/3년 지급 등 회차표가 총액을 다 담지 못한 것)
 */
export function roundsMismatch(p: Pick<Program, 'rounds' | 'totalAmount'> | null | undefined): boolean {
  if (!p || !(p.rounds || []).length) return false
  return roundsSum(p) !== (Number(p.totalAmount) || 0)
}

export const ROUNDS_CHECK_NOTE = '★ 회차별 금액 확인 필요'

/** 표 순서 그대로의 배열 (진단·선택 목록용) */
export const PROGRAM_LIST: readonly Program[] = Object.values(DEFAULT_PROGRAMS)

/** 기본 활성 지원금 (신규 사용자 기준: 청년일자리도약장려금만 ON) */
export const PROGRAM_ENABLED_DEFAULTS: Record<string, boolean> = { youth_jump: true }

/** 지원금별 확인 체크리스트 */
export const PROGRAM_CHECKLISTS: Record<string, string[]> = {
  youth_jump: ['청년 나이 확인 (만 15~34세, 군복무 연장 적용 가능)', '수도권 사업장: 취업애로요건 최소 1개 해당 여부 확인 (2027년 채용분은 직무역량 프로그램 수료도)', '사전신청 완료 여부 (또는 입사 후 3개월 내 사후신청)', '주 28시간 이상 · 최저임금 이상 · 월평균 450만 원 이하 지급 계획 확인', '6개월 이상 계속 고용 계획', '채용 3개월 전 ~ 채용 후 1년 감원(권고사직 포함) 없음 확인'],
  replace_worker: ['육아휴직·출산전후휴가·근로시간 단축 등 대체인력 발생 사유 확인', '대체인력 채용일 확인', '대체인력 고용보험 가입 여부 확인', '대체 대상 근로자의 휴직·휴가 기간 확인', '대체인력 근무기간 요건 확인', '임금 지급 및 근로계약서 작성 여부 확인', '동일 근로자 중복 지원 여부 확인', '신청 기한 확인'],
  senior_intern: ['연령 요건 확인 (만 60세 이상)', '참여 가능 직무 여부 확인 (단순노무직 제외)', '인턴 약정 기간 확인', '고용보험 가입 여부 확인', '운영기관(한국노인인력개발원) 사전 승인 여부 확인', '기존 근로자 전환 여부 확인', '중복 지원 제한 여부 확인'],
  regular_convert: ['전환 전 고용형태 확인 (6개월↑ 기간제·파견)', '정규직 전환일 확인', '임금 감소 여부 확인', '고용유지 기간 확인', '전환 대상자 중복 지원 여부 확인', '신청 기한 확인', '사전 신청 또는 승인(전환계획서) 필요 여부 확인'],
  senior_continue: ['정년제도 운영 여부 확인', '계속고용제도(연장·폐지·재고용) 도입 여부 확인', '대상 근로자 연령 요건 확인 (만 55세 이상)', '고용유지 여부 확인', '취업규칙 또는 사내규정 정비 여부 확인', '신청 기한 확인', '중복 지원 여부 확인'],
  work_exp: ['신청 대상 사업장 여부 확인 (고용보험 10인↑ 등 요건)', '대상 근로자 요건 확인 (미취업 청년, 사업자등록 없음)', '고용보험 가입 여부 확인', '신청 기한 확인', '중복 지원 제한 여부 확인', '필수 서류 준비 여부 확인', '운영기관(고용24/1811-8447) 기준 추가 확인 필요'],
  saeil_women: ['신청 대상 사업장 여부 확인 (고용보험 5인↑~1000인미만)', '대상 근로자 요건 확인 (경력단절 여성, 새일센터 연계)', '고용보험 가입 여부 확인', '신청 기한 확인', '중복 지원 제한 여부 확인', '필수 서류 준비 여부 확인', '운영기관(여성새로일하기센터) 기준 추가 확인 필요'],
  emp_promo: ['신청 대상 사업장 여부 확인', '대상 근로자 요건 확인 (취업지원프로그램 이수 등)', '고용보험 가입 및 월 보수 126만↑ 확인 (2026년까지 고용한 사람은 124만↑)', '신청 기한 확인 (고용한 날부터 12개월 · 2026.7.1 부터 고용은 1년 6개월 안 첫 신청)', '중복 지원 제한 여부 확인', '필수 서류 준비 여부 확인', '운영기관 또는 공고문 기준 추가 확인 필요'],
  disabled_emp: ['신청 대상 사업장 여부 확인', '장애 등급 확인 (경증·중증)', '고용보험 가입 및 최저임금 이상 지급 확인', '신청 기한 확인', '중복 지원 제한 여부 확인', '필수 서류 준비 여부 확인 (장애인증명서 등)', '운영기관(한국장애인고용공단) 기준 추가 확인 필요'],
  worklife45: ['신청 대상 사업장 여부 확인 (20인↑)', '노사합의서 및 취업규칙 정비 여부 확인', '고용보험 가입 여부 확인', '신청 기한 확인', '중복 지원 제한 여부 확인', '필수 서류 준비 여부 확인', '운영기관(노사발전재단) 기준 추가 확인 필요'],
  parental_leave: ['신청 대상 사업장 여부 확인 (우선지원대상기업)', '대상 근로자 요건 확인 (육아휴직 30일↑ 허용)', '고용보험 가입 여부 확인', '신청 기한 확인', '중복 지원 제한 여부 확인', '필수 서류 준비 여부 확인', '운영기관 또는 공고문 기준 추가 확인 필요'],
  parental_reduce: ['신청 대상 사업장 여부 확인', '대상 근로자 요건 확인 (만 12세↓ 자녀, 최대 3년)', '고용보험 가입 여부 확인', '신청 기한 확인', '중복 지원 제한 여부 확인', '필수 서류 준비 여부 확인', '운영기관 또는 공고문 기준 추가 확인 필요'],
  work_share: ['우선지원대상기업 여부 · 피보험자 30인 미만 · 이상 확인 (단가가 다름)', '업무분담수당 지급 계획 확인', '고용보험 가입 여부 확인', '신청 기한 확인', '대체인력과 중복 신청 여부 확인', '필수 서류 준비 여부 확인', '운영기관 또는 공고문 기준 추가 확인 필요'],
  emp_retention: ['경영 위기 사유 확인 (매출 감소 등)', '고용유지조치계획서 사전 신청 여부 확인', '대상 근로자 요건 확인', '신청 기한 확인 (연간 180일 한도)', '중복 지원 제한 여부 확인', '필수 서류 준비 여부 확인', '운영기관 또는 공고문 기준 추가 확인 필요'],
  job_sharing: ['신청 대상 사업장 여부 확인', '근로시간 단축 유형 확인 (교대제·심야단축·정년연장형 등)', '신규 채용 계획 확인', '사전 신청(승인) 여부 확인', '고용보험 가입 여부 확인', '신청 기한 확인', '운영기관 또는 공고문 기준 추가 확인 필요'],
}

/** 업체 기본 서류 템플릿 (카테고리별) */
export const COMPANY_DEFAULT_DOCS: readonly { cat: string; docs: string[] }[] = [
  { cat: '기본 사업자 서류', docs: ['사업자등록증', '법인등기사항전부증명서 (법인)', '대표자 신분증 사본', '기업 통장 사본'] },
  { cat: '고용보험 관련', docs: ['고용보험 성립 신고서', '4대보험 가입자 명부', '고용보험 피보험자격 취득·상실 이력'] },
  { cat: '세무·재무', docs: ['법인세(소득세) 신고서', '재무제표 (손익계산서·대차대조표)', '국세 완납 증명서'] },
  { cat: '근로자 관련', docs: ['근로계약서 (전 직원)', '임금대장', '취업규칙'] },
  { cat: '지원금별 추가', docs: ['협약서', '사업참여신청서', '개인정보 동의서 (사업주)'] },
]
