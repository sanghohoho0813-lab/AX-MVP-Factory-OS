/**
 * v6.0 성장 항목 상태 · 중복 억제(G6 · 기준서 §8.1 · FINAL 4 I37 · 요청서 11번 · Q29 · Q40).
 *
 * 추천 한 건의 열쇠 = 업체 + serviceId + scopeKey(공고 번호 · 과세연도/세목 · 인증 종류/유효기간 · 과제 주기).
 * 규칙 판(version)은 열쇠에 넣지 않는다 — 규칙이 바뀌어도 고객이 숨긴 것 · 끝낸 것이 되살아나지 않는다.
 * 같은 공고를 날마다 다시 받아도 같은 열쇠 → 새 알림 0. 영구 숨김은 고객이 되살릴 때까지 자동 · 수동 발송 모두 막는다.
 * 이 파일의 규칙은 DB(0037 growth_item_set_state · growth_item_upsert)와 같다 — 화면 미리보기 · 시험용 순수 함수.
 */
import type { ScopeKind } from './catalog'

export type ItemState =
  | 'new'
  | 'acknowledged'
  | 'interested'
  | 'consult_requested'
  | 'in_progress'
  | 'done'
  | 'already_applied'
  | 'expert_reviewed'
  | 'not_applicable'
  | 'snoozed'
  | 'hidden'
  | 'expired'

export const ITEM_STATE_LABEL: Record<ItemState, string> = {
  new: '신규',
  acknowledged: '확인함',
  interested: '관심 있음',
  consult_requested: '상담 요청',
  in_progress: '진행 중',
  done: '완료',
  already_applied: '이미 적용 중',
  expert_reviewed: '전문가 확인 완료',
  not_applicable: '해당 없음',
  snoozed: '나중에 보기',
  hidden: '영구 숨김',
  expired: '종료 · 만료',
}

export type Actor = 'customer' | 'staff' | 'system'

/** 누가 어느 상태로 바꿀 수 있는가 — 고객은 자기 뜻(확인 · 관심 · 보류 · 숨김 · 이미 적용 · 해당 없음), 담당자는 업무 진행, 시스템은 만료만 */
const ALLOWED: Record<Actor, ReadonlySet<ItemState>> = {
  customer: new Set<ItemState>(['acknowledged', 'interested', 'consult_requested', 'snoozed', 'hidden', 'already_applied', 'not_applicable']),
  staff: new Set<ItemState>(['in_progress', 'done', 'expert_reviewed', 'not_applicable', 'expired', 'consult_requested']),
  system: new Set<ItemState>(['expired']),
}

export interface ItemSnapshot {
  state: ItemState
  /** 보류 끝(YYYY-MM-DD) */
  snoozeUntil: string | null
}

export type TransitionError = 'not_allowed' | 'hidden_needs_customer' | 'terminal' | 'bad_snooze'

/** 상태 바꾸기 — 같은 상태로 다시 보내면 그대로(멱등) · 영구 숨김은 고객만 풀 수 있다 · 끝난 것(만료)은 다시 열지 않는다 */
export function transition(cur: ItemSnapshot, next: ItemState | 'restore', actor: Actor, today: string, snoozeDays = 90): { ok: true; value: ItemSnapshot } | { ok: false; error: TransitionError } {
  if (next === 'restore') {
    if (actor !== 'customer') return { ok: false, error: 'hidden_needs_customer' }
    if (cur.state !== 'hidden' && cur.state !== 'snoozed' && cur.state !== 'not_applicable') return { ok: true, value: cur }
    return { ok: true, value: { state: 'acknowledged', snoozeUntil: null } }
  }
  if (cur.state === next && next !== 'snoozed') return { ok: true, value: cur }
  if (cur.state === 'expired') return { ok: false, error: 'terminal' }
  if (cur.state === 'hidden' && actor !== 'customer') return { ok: false, error: 'hidden_needs_customer' }
  if (!ALLOWED[actor].has(next)) return { ok: false, error: 'not_allowed' }
  if (next === 'snoozed') {
    if (!(snoozeDays >= 1 && snoozeDays <= 365)) return { ok: false, error: 'bad_snooze' }
    return { ok: true, value: { state: 'snoozed', snoozeUntil: addDays(today, snoozeDays) } }
  }
  return { ok: true, value: { state: next, snoozeUntil: null } }
}

export function addDays(day: string, n: number): string {
  const t = Date.parse(`${day}T00:00:00Z`) + n * 86_400_000
  return new Date(t).toISOString().slice(0, 10)
}

/** 범위 열쇠 — 범위 종류마다 꼭 필요한 값이 없으면 null(만들지 않는다 · 짐작하지 않는다) */
export function scopeKeyOf(kind: ScopeKind, v: { noticeId?: string; taxYear?: number; taxType?: string; certKind?: string; validTo?: string; year?: number; eventId?: string }): string | null {
  switch (kind) {
    case 'notice':
      return v.noticeId ? `notice:${v.noticeId}` : null
    case 'tax_year':
      return v.taxYear && v.taxType ? `tax:${v.taxType}:${v.taxYear}` : null
    case 'cert_validity':
      return v.certKind ? `cert:${v.certKind}:${v.validTo || 'none'}` : null
    case 'cycle_year':
      return v.year ? `year:${v.year}` : null
    case 'event':
      return v.eventId ? `event:${v.eventId}` : null
    case 'once':
      return 'once'
  }
}

export const suppressionKey = (serviceId: string, scopeKey: string): string => `${serviceId}|${scopeKey}`

export interface ExistingItem {
  key: string
  state: ItemState
  snoozeUntil: string | null
}

/**
 * 새 후보를 만들어도 되는가 — 같은 열쇠가 이미 있으면(어느 상태든) 만들지 않는다.
 * 서비스 전체를 숨긴 기록(scopeKey '*')이 있으면 새 과세연도 · 새 공고여도 만들지 않는다.
 */
export function mayCreate(existing: readonly ExistingItem[], serviceId: string, scopeKey: string): { ok: boolean; why: 'same_key' | 'service_hidden' | null } {
  const key = suppressionKey(serviceId, scopeKey)
  if (existing.some((e) => e.key === key)) return { ok: false, why: 'same_key' }
  if (existing.some((e) => e.key === suppressionKey(serviceId, '*') && e.state === 'hidden')) return { ok: false, why: 'service_hidden' }
  return { ok: true, why: null }
}

/** 담당자가 손으로 보내도 되는가 — 영구 숨김 · 보류 중(끝나지 않음) · 해당 없음은 막는다(동의 · 숨김을 우회하지 않는다) */
export function mayDispatch(item: ItemSnapshot, today: string): boolean {
  if (item.state === 'hidden' || item.state === 'not_applicable' || item.state === 'expired') return false
  if (item.state === 'snoozed' && item.snoozeUntil && item.snoozeUntil > today) return false
  return true
}

/** 30일 넘게 성장관리를 안 본 업체 — 담당자 후속 후보(I37 · 기본 30일 · 조정 가능). 로그인과 성장관리 열람을 섞지 않는다. */
export function unseenFollowup(lastGrowthViewAt: string | null, openItems: number, today: string, days = 30): boolean {
  if (openItems <= 0) return false
  if (!lastGrowthViewAt) return true
  const d = (Date.parse(`${today}T00:00:00Z`) - Date.parse(lastGrowthViewAt.slice(0, 10) + 'T00:00:00Z')) / 86_400_000
  return d >= days
}
