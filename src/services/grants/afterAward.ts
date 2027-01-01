/**
 * D-1098 선정 · 실행된 뒤 챙기기 — 신청 건 하나의 '그다음'.
 *
 * 예전에는 선정되면 성공보수만 걸고 끝났다. 협약 마감을 놓쳐 선정이 취소되거나, 결과보고 · 정산을 늦게 내 돈을 돌려내거나,
 * 융자의 원금 갚기가 시작되는 달을 고객이 은행 문자로 처음 아는 일이 생긴다 — 계약 뒤에도 함께 가는 일이 바로 여기다.
 *
 * 날짜는 협약서 · 대출 약정서를 보고 사람이 적는다(사업마다 달라 지어내지 않는다). 적으면 일정 · 오늘 · 확인할 것 · 보낼 안내 · 월간 알림이 같은 날을 읽는다.
 */
import type { ClientOpsRecord, FundingAfter, FundingApplication } from '../../types/clientOps'
import { withFunding } from '../clientOpsService'
import { KOSME_FUNDS, type KosmeFundKey } from '../../tools/policyFunding/kosme/notice2027'
import { SEMAS_FUNDS, type SemasFundKey } from '../../tools/policyFunding/semas/notice2027'
import { afterDates, isLoanApp, normalizeAfter, type AfterDate } from './afterShape'

export { afterDates, isLoanApp }

/** 그 순간 저장된 건 위에 고친 칸만 — 빈 값은 칸을 지운다 */
export function withAfter(record: ClientOpsRecord, appId: string, patch: Partial<Record<keyof FundingAfter, string | boolean | undefined>>): ClientOpsRecord {
  const app = record.fundingApplications.find((a) => a.id === appId)
  if (!app) return record
  const { after } = normalizeAfter({ ...app.after, ...patch })
  return withFunding(record, appId, { after })
}

/** 지금 가장 먼저 챙길 날 — 지난 것(아직 안 끝낸 것) → 가까운 것. 사업이 끝난 날은 지나면 그다음(결과보고)으로 */
export function nextAfter(app: FundingApplication, today: string): AfterDate | null {
  const list = afterDates(app).filter((d) => d.on >= today || d.hard)
  return list[0] ?? null
}

/** 융자 — 공고에 적힌 거치 기간(운전 · 시설 · 담보마다 달라 나온 것 모두). 실제 날짜는 약정서가 정한다 */
export function graceYears(app: Pick<FundingApplication, 'fund'>): number[] {
  if (!app.fund) return []
  const term = app.fund.org === 'kosme' ? KOSME_FUNDS[app.fund.key as KosmeFundKey]?.term : SEMAS_FUNDS[app.fund.key as SemasFundKey]?.term
  const years = [...(term ?? '').matchAll(/거치[^·)]*?(\d{1,2})년|(\d{1,2})년 거치|신용 (\d{1,2})년/g)].map((m) => Number(m[1] ?? m[2] ?? m[3]))
  return [...new Set(years)].filter((n) => n > 0).sort((a, b) => a - b)
}

/** 나온 날 + 거치 n년 */
export function graceEnd(executedAt: string | null | undefined, years: number): string {
  const d = String(executedAt ?? '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return ''
  const day = d.endsWith('-02-29') ? '02-28' : d.slice(5)
  return `${Number(d.slice(0, 4)) + years}-${day}`
}
