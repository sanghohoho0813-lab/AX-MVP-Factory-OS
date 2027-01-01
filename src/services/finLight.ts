/**
 * D-1104 결산 줄이 있는지만 가볍게 보는 곳 — 업체 화면이 처음 열릴 때 재무제표 읽는 코드까지 받아 가지 않게(숫자는 finYears 가 읽는다).
 */
import type { ClientOpsRecord } from '../types/clientOps'

export const FIN_LABEL_RE = /^결산\s*(20\d{2})년$/
export const finLabel = (year: number): string => `결산 ${year}년`
/** 그 해 결산 이야기를 드렸다는 기록(업체 기록 notices) */
export const finNoticeKey = (year: number): string => `fin:${year}`

/** 결산 줄이 있는 해 — 새 해부터 */
export function finYearNos(record: Pick<ClientOpsRecord, 'customFields'>): number[] {
  return record.customFields
    .map((f) => Number(FIN_LABEL_RE.exec(f.label.trim())?.[1] ?? 0))
    .filter(Boolean)
    .sort((a, b) => b - a)
}

/** 새 결산이 들어온 뒤 며칠 동안 '지금 할 것' 에 둘까 */
export const FIN_FRESH_DAYS = 30

/**
 * 서류로 새 결산이 들어왔고 그 앞 해도 있어 견줄 수 있는데, 아직 이야기를 안 드린 해 — 없으면 0.
 * 예전 결산을 뒤늦게 올린 것(지난해 · 올해에 끝난 결산이 아닌 것)은 새 소식이 아니다.
 */
export function freshFinYear(record: Pick<ClientOpsRecord, 'customFields' | 'docUploads' | 'notices' | 'archivedAt' | 'sales'>, today: string): number {
  if (record.archivedAt || record.sales?.stage === 'lost') return 0
  const [year, before] = finYearNos(record)
  if (!year || before !== year - 1 || year < Number(today.slice(0, 4)) - 1 || record.notices?.[finNoticeKey(year)]) return 0
  const key = `cf:${finLabel(year)}`
  const since = Date.parse(`${today}T00:00:00Z`) - FIN_FRESH_DAYS * 86_400_000
  return (record.docUploads ?? []).some((u) => Date.parse(u.at) >= since && u.entered.some((e) => e.key === key)) ? year : 0
}
