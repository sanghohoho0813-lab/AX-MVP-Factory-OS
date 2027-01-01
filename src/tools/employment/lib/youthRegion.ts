/**
 * 청년일자리도약장려금의 수도권 · 비수도권 — 인천 강화군 · 옹진군 · 경기 가평군 · 연천군은 인구감소지역이라 비수도권으로 지원한다
 * (2026년 사업운영 지침 · 2026.10 개정 · D-1091). 이 지원금만의 기준이다 —
 * 고령자 계속고용장려금 금액 · 통합고용세액공제의 수도권 여부에는 쓰지 않는다(그 법령의 기준이 따로 있다).
 */
export type YouthRegion = '수도권' | '비수도권'

const METRO = /^(서울|경기|인천)/
const LOCAL_COUNTIES = /(강화군|옹진군|가평군|연천군)/

/** 사업장 주소로 — 주소를 모르면 null */
export function youthRegionOf(address: string | null | undefined): YouthRegion | null {
  const a = String(address ?? '').trim()
  if (!a) return null
  if (!METRO.test(a)) return '비수도권'
  return LOCAL_COUNTIES.test(a) ? '비수도권' : '수도권'
}
