/**
 * D-1106 두루누리 사회보험료 지원 — 해마다 바뀌는 비율 한 표(카드 · 올해 달라진 것 · 채용 준비가 같이 읽는다).
 *
 *  - 2027년: 국민연금 60%(작년 80%) · 기준소득월액 270만원 미만 · 직전 1년 사업장 가입 이력 없음 · 최대 36개월 — 국민연금공단 공지 '2027년 두루누리 지원제도 변경 안내'(2026.12.22)
 *  - 고용보험 쪽 2027년 비율은 공식 공고 원문을 확인하지 못했다(정부안은 같은 60%) → 숫자를 말하지 않고 '★ 확인'.
 *  - 금액은 세지 않는다 — 보험별 요율 · 계산 상한이 있다.
 * 새해 공지가 나오면 표에 한 줄만 더한다(지난해 줄은 지우지 않는다).
 */
export interface DuruRule {
  year: number
  /** 국민연금 지원 비율(%) */
  pension: number
  /** 고용보험 지원 비율(%) — 확인하지 못했으면 null */
  employ: number | null
  /** 월 보수(기준소득월액) 이만큼 미만 */
  wageUnder: number
  doc: string
}
/** 근로자 10명 미만 · 한 사람 최대 36개월 · 신청 직전 1년 동안 직장 가입 이력이 없는 사람 */
export const DURU_MAX_EMPLOYEES = 10
export const DURU_MONTHS = 36
export const DURU_TABLE: readonly DuruRule[] = [
  { year: 2026, pension: 80, employ: 80, wageUnder: 2_700_000, doc: '2026년 두루누리 사회보험료 지원 공고' },
  { year: 2027, pension: 60, employ: null, wageUnder: 2_700_000, doc: '국민연금공단 공지 — 2027년 두루누리 지원제도 변경 안내(2026.12.22)' },
]
/** 그날의 기준 — 표보다 앞이면 첫 줄, 뒤면 가장 새 줄 */
export function duruOn(day: string): DuruRule {
  const y = Number(String(day || '').slice(0, 4)) || 0
  let hit = DURU_TABLE[0]
  for (const r of DURU_TABLE) if (r.year <= y) hit = r
  return hit
}
