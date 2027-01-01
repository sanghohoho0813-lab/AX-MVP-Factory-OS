/**
 * D-1077 2027년 이후 창업 — 네 권역.
 *
 * 조특법 제22152호(2027.1.1 시행) §6① 은 1 ~ 4권역을 '지방우대지수를 반영하여 대통령령으로 정하는 권역' 이라고만 했고,
 * 그 시행령은 2027-01-01 현재 아직 나오지 않았다. 그래서 행정안전부 고시 제2026-66호 「지방우대지수 운영 및 관리 규정」 별표(229곳 ·
 * 1권역 58 · 2권역 55 · 3권역 55 · 4권역 61)로 보되, 화면에는 늘 '시행령 확정 전(★)' 이라고 같이 말한다(ZONE27_ALERT).
 * 시행령이 나오면 이 표와 ZONE27_ALERT 만 고친다.
 */
import { placeOf } from '../../../services/grants/grantMatch'

export type Zone27 = '1' | '2' | '3' | '4'

export const ZONE27_FROM = '2027-01-01'
export const ZONE27_SOURCE = '행정안전부 고시 제2026-66호 별표(2026.11.3)'
export const ZONE27_ALERT = `1 ~ 4권역은 시행령이 아직 나오지 않아 ${ZONE27_SOURCE}로 봤습니다 — 시행령이 나오면 ★확인`

/** 시 · 도마다 [그 밖의 곳의 권역, 따로 적힌 곳]. 전남 · 광주는 통합특별시 한 줄(이름이 겹치지 않는다) */
const JEONNAM_GWANGJU: [Zone27, Partial<Record<Zone27, string>>] = ['4', { 2: '동구 서구 남구 북구 광산구', 3: '목포시 여수시 순천시 나주시 광양시 무안군' }]
const TABLE: Record<string, [Zone27, Partial<Record<Zone27, string>>]> = {
  서울: ['1', {}],
  전남: JEONNAM_GWANGJU,
  광주: JEONNAM_GWANGJU,
  부산: ['2', { 3: '서구 동구 영도구 금정구 기장군' }],
  대구: ['2', { 3: '서구 남구 달성군', 4: '군위군' }],
  인천: ['1', { 3: '강화군 옹진군' }],
  대전: ['2', {}],
  울산: ['2', { 3: '울주군' }],
  세종: ['2', {}],
  경기: ['1', { 2: '안성시 포천시 여주시 양평군', 3: '동두천시 연천군 가평군' }],
  강원: ['4', { 2: '춘천시 원주시 강릉시 속초시 인제군', 3: '동해시 홍천군 횡성군 영월군 평창군 철원군 화천군 양구군' }],
  충북: ['2', { 3: '제천시 보은군 옥천군 괴산군 단양군', 4: '영동군' }],
  충남: ['2', { 3: '공주시 보령시 논산시 청양군 예산군 태안군 부여군', 4: '금산군 서천군' }],
  전북: ['4', { 2: '전주시 군산시 익산시', 3: '완주군' }],
  경북: ['4', { 2: '구미시', 3: '포항시 경주시 김천시 경산시 칠곡군 예천군 영주시' }],
  경남: ['4', { 3: '진주시 사천시 김해시 거제시 양산시 창원시' }],
  제주: ['3', {}],
}
/** 시 · 군 · 구를 몰라도 그 시 · 도가 통째로 한 권역인 곳 */
const WHOLE = ['서울', '대전', '세종', '제주']

/** 주소 → 권역. 시 · 군 · 구를 모르면(한 권역인 시 · 도 빼고) '' — 지어내지 않는다 */
export function zone27Of(address: string): Zone27 | '' {
  const { sido, city } = placeOf(address)
  const row = TABLE[sido]
  if (!row) return ''
  if (!city && !WHOLE.includes(sido)) return ''
  for (const z of ['1', '2', '3', '4'] as const) if (row[1][z]?.split(' ').includes(city)) return z
  return row[0]
}

/** 시험이 고시의 곳 수와 견준다 — 따로 적힌 곳 수 */
export const zone27Listed = (sido: string, z: Zone27): number => TABLE[sido]?.[1][z]?.split(' ').length ?? 0

export interface Zone27Rates {
  youth: number
  general: number
  venture: number
}
/** §6① 표 — 과밀억제권역은 따로(OVER27). 1권역 = 수도권의 과밀억제권역 밖 */
export const ZONE27_RATES: Record<Zone27, Zone27Rates> = {
  1: { youth: 75, general: 25, venture: 50 },
  2: { youth: 100, general: 50, venture: 60 },
  3: { youth: 100, general: 60, venture: 70 },
  4: { youth: 100, general: 70, venture: 80 },
}

/**
 * 창업벤처중소기업 감면율(2026년까지 §6② · 2027년부터 §6①2호) — 창업한 날이 아니라 **벤처 확인을 받은 날**로 표가 갈린다(부칙 §40②).
 * 2026년까지 확인은 50% · 2027년부터는 과밀억제권역 · 1권역 50 · 2권역 60 · 3권역 70 · 4권역 80.
 * 권역을 모르면 적어도 그만큼인 값 — 수도권 밖은 2 ~ 4권역뿐이라 60, 그 밖은 50(`ventureZoneLoose` 가 참이면 화면이 '이상' 이라고 말한다).
 */
export function ventureRateOf(ventureDate: string | undefined, overcrowded: boolean, zone: Zone27 | '' | 'unknown' | undefined, local = false): number {
  if (!ventureDate || ventureDate < ZONE27_FROM || overcrowded) return 50
  return zone && zone !== 'unknown' ? ZONE27_RATES[zone].venture : local ? 60 : 50
}
/** 벤처 감면율이 권역을 몰라 아직 정해지지 않았는가 */
export const ventureZoneLoose = (ventureDate: string | undefined, overcrowded: boolean, zone: Zone27 | '' | 'unknown' | undefined): boolean =>
  !!ventureDate && ventureDate >= ZONE27_FROM && !overcrowded && (!zone || zone === 'unknown')
