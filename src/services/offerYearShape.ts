/**
 * D-1113 제안서 '앞으로 1년' 의 저장 모양 — 업체 기록을 읽고 쓸 때마다 지나는 짧은 파일(앱 뼈대가 같이 받으니 아무것도 들여오지 않는다 · D-1109).
 */
import type { OfferYearRow } from '../types/clientOps'

export const OFFER_YEAR_MAX = 10
const DAY = /^\d{4}-\d{2}-\d{2}$/
const YM = /^\d{4}-\d{2}$/

/** 날짜가 없는 약속 — 매달 받는 일에만 */
export const RHYTHMS: readonly OfferYearRow[] = [
  { key: 'rh:news', on: '매달', text: '한 일과 앞으로 할 일을 한 장으로 알려 드리기' },
  { key: 'rh:meet', on: '석 달마다', text: '만나 뵙고 달라진 것 함께 확인하기' },
  { key: 'rh:rule', on: '바뀔 때마다', text: '새로 바뀐 제도 가운데 해당되는 것 알려 드리기' },
]
const WHEN = new Set(RHYTHMS.map((r) => r.on))
export const isRhythm = (r: Pick<OfferYearRow, 'key'>): boolean => r.key.startsWith('rh:')

/** 저장 · 읽을 때 — 모양이 맞는 줄만, 같은 줄은 한 번 */
export function normalizeOfferYear(v: unknown): OfferYearRow[] {
  if (!Array.isArray(v)) return []
  const out: OfferYearRow[] = []
  for (const x of v) {
    if (!x || typeof x !== 'object') continue
    const { key, on, text, care } = x as Record<string, unknown>
    if (typeof key !== 'string' || typeof on !== 'string' || typeof text !== 'string' || !key || !text.trim()) continue
    if (!DAY.test(on) && !YM.test(on) && !WHEN.has(on)) continue
    if (out.some((o) => o.key === key)) continue
    out.push({ key, on, text: text.trim().slice(0, 120), ...(typeof care === 'string' && care.trim() ? { care: care.trim().slice(0, 140) } : {}) })
  }
  return sortYear(out).slice(0, OFFER_YEAR_MAX)
}

/** 날짜 없는 것이 먼저, 그다음 날짜 순(달만 아는 것은 그 달 맨 앞 — 총회 준비가 신고보다 먼저) */
export const sortYear = <T extends OfferYearRow>(rows: readonly T[]): T[] => {
  const at = (r: OfferYearRow) => (isRhythm(r) ? `0${RHYTHMS.findIndex((x) => x.key === r.key)}` : YM.test(r.on) ? `${r.on}-00` : r.on)
  return [...rows].sort((a, b) => at(a).localeCompare(at(b)))
}
