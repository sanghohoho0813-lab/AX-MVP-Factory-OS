/**
 * 인증마다 언제까지 다시 신청해야 이어지나 — 날 수만 있는 가벼운 표(기업인증 화면 · 고객 안내 `services/keepRights` 가 같이 읽는다).
 * 기준표(officialRules)에서 떼어 냈다: 오늘 화면의 '보낼 안내' 가 날짜만 필요한데 혜택 · 평가표까지 받지 않게.
 */
import type { CertificationKey } from '../core/types'

export interface RenewalRule {
  /** 만료 며칠 전에 '갱신 준비 시기' 를 알리나 */
  noticeDays: number
  /** 만료 며칠 전에 서류를 준비하나 */
  todoDays: number
  /** 만료 뒤 며칠까지 연장 신청이 되나 */
  graceDaysAfter: number
  /** 만료 며칠 전부터 신청할 수 있나(없으면 정한 것을 모른다) */
  openDays?: number
  /** 끊기지 않으려면 만료 며칠 전까지 신청해야 하나(없으면 만료일까지) */
  byDays?: number
  why: string
}

export type DatedRenewalRule = RenewalRule & { from?: string; until?: string }

const BIZ: RenewalRule = { noticeDays: 120, todoDays: 90, graceDaysAfter: 30, openDays: 90, byDays: 35, why: '운영규정 제15조① — 만료 90일 전부터 만료 후 30일까지 연장 신청(만료 전 확정은 35일 전까지 신청)' }
const ISO: RenewalRule = { noticeDays: 120, todoDays: 90, graceDaysAfter: 0, why: '인증기관 갱신심사 일정(3년) — 인증기관과 심사 날짜를 먼저 잡기' }
/** 2027-02-20 까지의 기준 — 확인기관은 이미 '만료 전에 승인을 끝내야 한다' 고 안내한다. 두 기준 모두에 맞는 날(만료 140일 전)을 고객에게 말한다 */
const VENTURE_OLD: RenewalRule = { noticeDays: 120, todoDays: 60, graceDaysAfter: 30, byDays: 140, why: '확인요령 제19조(고시 제2025-28호) — 만료 2개월 전 ~ 만료 후 1개월 안에 재확인 신청하면 만료 다음 날부터 이어짐' }

export const RENEWAL_RULES: Partial<Record<CertificationKey, { rule: RenewalRule; dated?: DatedRenewalRule[] }>> = {
  innobiz: { rule: BIZ },
  mainbiz: { rule: BIZ },
  // AX Hotfix: 시행일로 갈리는 재확인 규칙 — 판정 날짜에 시행 중인 것만 쓴다(미래 규정을 오늘 규정처럼 쓰지 않는다)
  venture: {
    rule: VENTURE_OLD,
    dated: [
      { until: '2027-02-20', ...VENTURE_OLD },
      { from: '2027-02-21', noticeDays: 180, todoDays: 150, graceDaysAfter: 0, openDays: 180, byDays: 140, why: '확인요령 제19조(고시 제2026-68호, 2027-02-21 시행) — 만료 140일 전까지 요청 · 만료 전에 확인을 받아야 이어짐(6개월 전 안내)' },
    ],
  },
  iso9001: { rule: ISO },
  iso14001: { rule: ISO },
  iso45001: { rule: ISO },
}
