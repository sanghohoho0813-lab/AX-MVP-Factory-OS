/** D-1043 다음 약속에 나설 때 적는 칸의 꼴 — 저장 다듬기가 읽는다(다른 파일을 끌어오지 않는다). 쓰는 곳은 services/goOut */
const YMD = /^\d{4}-\d{2}-\d{2}$/
const ISO = /^\d{4}-\d{2}-\d{2}T/
export const PLACE_MAX = 80

export interface ApptGo {
  /** 이 약속의 날짜 — 약속이 바뀌면 만나는 곳은 다시 묻는다 */
  date: string
  /** 회사 주소가 아닌 다른 곳에서 만날 때만 */
  place?: string
  /** 그때 약속의 꼴(찾아감 · 오심 · 화상 …) — 같은 날 전화 상담으로 바뀌면 그 곳을 말하지 않는다 */
  kind?: string
  /** 달력에 넣는 화면 · 파일을 연 때의 약속(날짜 · 글) */
  cal?: { date: string; text: string; at: string }
}

export const tidyPlace = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** 저장된 값 다듬기(clientOpsService.normalizeClientOps) */
export function normalizeApptGo(value: unknown): { apptGo?: ApptGo } {
  if (!value || typeof value !== 'object') return {}
  const o = value as Record<string, unknown>
  const date = tidyPlace(o.date, 10)
  if (!YMD.test(date)) return {}
  const place = tidyPlace(o.place, PLACE_MAX)
  const kind = tidyPlace(o.kind, 10)
  const c = (o.cal ?? null) as Record<string, unknown> | null
  const cal = c && YMD.test(tidyPlace(c.date, 10)) && ISO.test(tidyPlace(c.at, 40)) ? { date: tidyPlace(c.date, 10), text: tidyPlace(c.text, 200), at: tidyPlace(c.at, 40) } : null
  return place || cal ? { apptGo: { date, ...(place ? { place, ...(kind ? { kind } : {}) } : {}), ...(cal ? { cal } : {}) } } : {}
}
