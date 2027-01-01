/**
 * 고용지원금 매니저 Pro — 상수표.
 *
 * 원본(SubsidyApp.jsx 12~14, 15~20, 51, 110, 112~150, 494 줄)에서 글자 하나 바꾸지 않고 옮겼다.
 * 여기 있는 값은 규칙표다 — 화면에서 고쳐 쓰지 않는다. 2027년 줄은 D-1076 에서 고시 원문으로 더했다.
 */

import { todayLocalDate } from '../../../lib/appClock'

export const MIN_WAGE_2026 = 10320
export const MIN_WAGE_MONTH_2026 = 2156880
export const BOSU_FLOOR_2026 = 1240000

/**
 * D-1076 해마다 바뀌는 값 — '언제 일한 급여인지 · 언제 뽑은 사람인지' 로 고른다(화면 · 점검이 모두 아래 함수로).
 *  - 최저임금 2027년: 시간급 10,700원 · 월 환산 2,236,300원(209시간) — 고용노동부고시 제2026-60호(2026.8.5 · 2027.1.1 시행)
 *  - 지원 제외 보수 2027년: 월 보수 126만원 미만 — 고용노동부고시 제2026-126호 제12조①3나 · 제16조3(2027.1.1 시행 · 고용촉진은 그날부터 고용한 사람 · 그 전 고용은 124만원)
 *    고령자 계속고용장려금은 아직 124만원이다(고시 제2026-36호) — 같이 올리지 않는다.
 * 새해 고시가 나오면 아래 표에 한 줄만 더한다(지난해 줄은 지우지 않는다 — 지난해 급여 · 지난해 채용은 그해 값으로 본다).
 */
export interface MinWage {
  year: number
  /** 시간급 */
  hourly: number
  /** 월 환산(주 40시간 · 209시간) */
  monthly: number
  doc: string
}
export const MIN_WAGE_TABLE: readonly MinWage[] = [
  { year: 2026, hourly: MIN_WAGE_2026, monthly: MIN_WAGE_MONTH_2026, doc: '2026년 적용 최저임금 고시' },
  { year: 2027, hourly: 10700, monthly: 2236300, doc: '고용노동부고시 제2026-60호' },
]
export const BOSU_FLOOR_2027 = 1260000

const yearOf = (day: string): number => Number(String(day || '').slice(0, 4)) || 0

/** 그날의 최저임금 — 표보다 앞이면 첫 줄, 뒤면 가장 새 줄 */
export function minWageOn(day: string): MinWage {
  const y = yearOf(day)
  let hit = MIN_WAGE_TABLE[0]
  for (const w of MIN_WAGE_TABLE) if (w.year <= y) hit = w
  return hit
}

/** 그날 뽑은 사람(시작한 휴직)의 지원 제외 보수 — 월 보수가 이보다 적으면 지원에서 빠진다 */
export function bosuFloorOn(day: string): number {
  return yearOf(day) >= 2027 ? BOSU_FLOOR_2027 : BOSU_FLOOR_2026
}

/**
 * 직원 한 명의 지원 제외 보수 — 지원금마다 보는 날이 다르다.
 *  - 고용촉진장려금: 고용한 날(2026년까지 고용 124만 · 2027년부터 고용 126만)
 *  - 고령자 계속고용장려금: 아직 124만(고시 제2026-36호)
 *  - 그 밖(출산 · 육아 · 정규직 전환 등): 지금 하한
 */
export function bosuFloorFor(programId: string, hireDay: string | null | undefined, asOf: string): number {
  if (programId === 'senior_continue') return BOSU_FLOOR_2026
  if (programId === 'emp_promo' && hireDay) return bosuFloorOn(hireDay)
  return bosuFloorOn(asOf)
}

/** '126만' */
export function bosuFloorText(day: string): string {
  return `${bosuFloorOn(day) / 10000}만`
}
/** 100억 — 비정상 입력 방지 상한 */
export const MAX_MONEY = 10000000000

export type ProgramGroup = '신규채용' | '재직자유지' | '육아' | '커스텀'

export interface GroupColor {
  base: string
  light: string
  text: string
  dark: string
  badge: string
  icon: string
}

export const GROUP_COLORS: Record<ProgramGroup, GroupColor> = {
  신규채용: { base: '#2563EB', light: '#DBEAFE', text: '#1D4ED8', dark: '#1E40AF', badge: '#EFF6FF', icon: '🆕' },
  재직자유지: { base: '#475569', light: '#E2E8F0', text: '#334155', dark: '#1E293B', badge: '#F1F5F9', icon: '🔄' },
  육아: { base: '#059669', light: '#D1FAE5', text: '#047857', dark: '#065F46', badge: '#ECFDF5', icon: '🤱' },
  커스텀: { base: '#6B7280', light: '#F1F5F9', text: '#4B5563', dark: '#374151', badge: '#F8FAFC', icon: '⚙️' },
}

/** 업종 선택지 */
export const INDUSTRY_OPTIONS: readonly string[] = [
  '제조업',
  '건설업',
  '도소매업',
  '음식·숙박업',
  '운수·창고업',
  '정보통신업',
  '금융·보험업',
  '부동산업',
  '전문·과학·기술업',
  '교육 서비스업',
  '보건·사회복지업',
  '예술·스포츠·여가업',
  '협회·단체',
  '기타 서비스업',
  '기타/직접입력',
]

export interface Criterion {
  id: string
  label: string
  desc: string
  /** 이 요건이 생긴 날(채용일 기준) — 그 전 채용분에는 보이지 않는다 */
  from?: string
}

/**
 * 취업애로요건 (청년일자리도약장려금 · 수도권은 1개 이상) — 2026년 사업운영 지침(2026.10 개정) 'Ⅲ 청년 지원 요건 1-3' 그대로(D-1091).
 * 비수도권 회사는 이 요건이 필요 없다(youthGate region). 저장된 체크의 열쇠라 id 는 바꾸지 않는다 —
 * 지침에 없는 예전 '기타 장관 인정'(e10)은 목록에서 뺐고, 예전에 체크해 둔 값은 요건으로 세지 않는다.
 */
export const ELIG: readonly Criterion[] = [
  { id: 'e1', label: '실업 4개월 이상', desc: '채용일 기준 가장 최근 고용보험 상실일부터 연속 4개월 이상(일용 · 1개월 이하 단기 가입은 실업으로 봄)' },
  { id: 'e2', label: '고졸 이하 학력', desc: '채용일 기준 고졸 이하 · 고등학교 졸업예정자(대학에 다니거나 휴학 중이면 안 됨 — 방송통신 · 사이버 · 야간대도)' },
  { id: 'e3', label: '고용보험 가입 12개월 미만', desc: '마지막 학교를 졸업한 뒤 채용일까지 고용보험 가입이 모두 12개월 미만(3개월 이하 단기 · 일용은 빼고 셈)' },
  { id: 'e4', label: '고용촉진장려금 대상자', desc: '취업지원프로그램을 이수하고 구직등록한 실업자 · 1개월 이상 실업 중인 중증장애인 · 가족부양 책임이 있는 여성' },
  { id: 'e5', label: '국민취업지원제도 참여자', desc: '취업활동계획(IAP)을 세운 뒤 처음 취업한 청년(참여 유형과 상관없음)' },
  { id: 'e6', label: '청년도전 지원사업 수료자', desc: '청년도전 지원사업 프로그램 수료' },
  { id: 'e7', label: '자립준비청년', desc: '자립준비청년 · 보호연장청년 · 청소년복지시설 입소(퇴소) 청년' },
  { id: 'e8', label: '북한이탈청년', desc: '북한이탈주민 중 청년' },
  { id: 'e9', label: '폐업 경험 청년', desc: '자영업을 폐업한 뒤 처음 취업한 청년' },
  { id: 'e11', label: '대량 고용변동 사업장에서 이직', desc: '2025년 이후 대량고용변동 신고를 한 사업장에서 이직한 뒤 처음 취업한 청년' },
  { id: 'e12', label: '직무역량 프로그램 수료', desc: '2027년 채용분부터 수도권도 이 프로그램을 수료한 청년이면 대상 — 고용노동부 발표(2026.12.31) · 프로그램 이름은 새 지침으로 확인', from: '2027-01-01' },
]

/** 그 채용일에 물어볼 취업애로요건 — 채용일을 모르면 오늘로 본다 */
export function eligFor(hireDate: string | null | undefined): readonly Criterion[] {
  const day = hireDate || todayLocalDate()
  return ELIG.filter((e) => !e.from || day >= e.from)
}

/** 제외요건 (전부 "해당 아님"이어야 한다) — 같은 지침의 제외 대상 */
export const EXCL: readonly Criterion[] = [
  { id: 'x1', label: '재학 중이 아닐 것', desc: '고등학교 · 대학교 재학(휴학) 중 제외 — 방송통신 · 사이버 · 야간대 · 대학원 · 마지막 학기 졸업예정자는 괜찮음' },
  { id: 'x2', label: '사업주 가족이 아닐 것', desc: '사업주(법인은 대표이사)의 배우자 · 직계존비속 제외' },
  { id: 'x3', label: '외국인이 아닐 것', desc: '외국인 제외(F-2,F-5,F-6 예외)' },
  { id: 'x4', label: '중복수급이 아닐 것', desc: '같은 청년으로 다른 인건비 지원을 월 60만원 이상 받으면 제외(그보다 적으면 차액만)' },
  { id: 'x5', label: '자영업자·사업자가 아닐 것', desc: '채용일 현재 사업자등록이 있으면 제외(휴업 신고를 했거나 직원 없는 부동산임대는 괜찮음)' },
]

export type StatusKey = 'preparing' | 'submitted' | 'reviewing' | 'approved' | 'inprogress' | 'completed' | 'resigned'

export interface StatusDef {
  key: StatusKey
  label: string
  color: string
  bg: string
  icon: string
}

/** 진행 단계 7개 */
export const STS: readonly StatusDef[] = [
  { key: 'preparing', label: '준비중', color: '#64748B', bg: '#F1F5F9', icon: '⏳' },
  { key: 'submitted', label: '서류접수', color: '#2563EB', bg: '#EFF6FF', icon: '📨' },
  { key: 'reviewing', label: '심사중', color: '#475569', bg: '#E2E8F0', icon: '🔍' },
  { key: 'approved', label: '승인', color: '#059669', bg: '#ECFDF5', icon: '✅' },
  { key: 'inprogress', label: '지급중', color: '#2563EB', bg: '#DBEAFE', icon: '💸' },
  { key: 'completed', label: '최종지급완료', color: '#059669', bg: '#D1FAE5', icon: '🎉' },
  { key: 'resigned', label: '퇴사', color: '#94A3B8', bg: '#F1F5F9', icon: '🚪' },
]

/** 진행 보드 단계별 컬러 (단계 구분을 강하게 — 컬럼 헤더 채움 + 카드 톤) */
export const KANBAN_COL: Record<StatusKey, { main: string; soft: string; border: string }> = {
  preparing: { main: '#64748B', soft: '#F8FAFC', border: '#E2E8F0' }, // 준비중 · 회색
  submitted: { main: '#2563EB', soft: '#EFF6FF', border: '#DBEAFE' }, // 서류접수 · 파랑
  reviewing: { main: '#7C3AED', soft: '#F5F3FF', border: '#E9D5FF' }, // 심사중 · 보라
  approved: { main: '#059669', soft: '#ECFDF5', border: '#A7F3D0' }, // 승인 · 초록
  inprogress: { main: '#0D9488', soft: '#F0FDFA', border: '#99F6E4' }, // 지급중 · 청록
  completed: { main: '#15803D', soft: '#F0FDF4', border: '#BBF7D0' }, // 최종지급완료 · 진초록
  resigned: { main: '#94A3B8', soft: '#F8FAFC', border: '#E2E8F0' }, // 퇴사 · 연회색
}

export type DiagCatId = '청년' | '여성' | '고령자' | '장애인' | '취약계층' | '일반'

export interface DiagCat {
  id: DiagCatId
  label: string
  icon: string
}

/** 채용 진단 — 채용 대상자 유형 */
export const DIAG_CATS: readonly DiagCat[] = [
  { id: '청년', label: '청년 (만 15~34세)', icon: '🧑' },
  { id: '여성', label: '경력단절 여성', icon: '👩' },
  { id: '고령자', label: '만 60세 이상', icon: '👴' },
  { id: '장애인', label: '장애인', icon: '♿' },
  { id: '취약계층', label: '취업취약계층(프로그램 이수)', icon: '🪪' },
  { id: '일반', label: '해당 없음/일반', icon: '👤' },
]

/** 채용 진단 — 상황별 구체 조건 (HiringDiagnosis SPECIAL_OPTIONS 그대로) */
export const SPECIAL_OPTIONS_RETAIN: readonly { id: string; label: string }[] = [
  { id: '정규직전환', label: '비정규직→정규직 전환' },
  { id: '정년도달', label: '정년 도달 직원' },
  { id: '유연근무', label: '유연근무 도입' },
  { id: '주4.5일제', label: '주 4.5일제 도입(20인↑)' },
]
export const SPECIAL_OPTIONS_CHILDCARE: readonly { id: string; label: string }[] = [
  { id: '육아휴직', label: '직원 육아휴직' },
  { id: '근로시간단축', label: '육아기 근로시간 단축' },
  { id: '대체인력', label: '빈자리 대체 채용' },
  { id: '업무분담', label: '동료 업무분담' },
]
