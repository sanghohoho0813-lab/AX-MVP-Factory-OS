/** 1년 일정표 — 맞는 공고 · 곧 열리는 사업까지 넣은 것(D-1137). 일정표 창과 '같이 보는 화면' 이 같은 함수로 만든다. */
import type { ClientOpsRecord } from '../types/clientOps'
import type { Insight } from './clientInsights'
import { matchesFor, type GrantNotice } from './grants/grantMatch'
import { profileOfRecord } from './grants/grantProfile'
import { seasonNotices, seasonRows } from './grants/season'
import { buildYearPlan, type YearPlan } from './yearPlan'

export function fullYearPlan(
  record: ClientOpsRecord,
  insights: readonly Insight[],
  /** 지원사업 알림을 쓸 수 있는 계정만 — 아니면 빈 목록 */
  notices: readonly GrantNotice[],
  /** D-1092 공고가 아직 없는 올해 사업도 — 지원사업을 쓰는 계정만 */
  season: boolean,
  today: string,
): YearPlan {
  const matches = notices.length ? matchesFor(notices, profileOfRecord(record, today), today, { includeUpcoming: true }) : []
  const ahead = season ? seasonRows(record, seasonNotices(notices, today), today).map((x) => x.match) : []
  return buildYearPlan(record, insights, matches, today, ahead)
}
