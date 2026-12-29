/**
 * D-1025 저장이 안 됐으면 화면도 저장 전으로 — 저장 안 된 것을 저장된 것처럼 보이지 않게.
 *
 * 업체 화면은 누르자마자 바뀐 모습을 먼저 보여 준다. 예전에는 저장도 · 다시 읽기도 실패하면(인터넷이 끊김) 저장 안 된 받을 돈 줄이 그대로 남고
 * 적은 금액도 칸에 남아, 다시 [추가] 를 누르면 두 줄이 저장됐다.
 *  - 단추로 한 것(받을 돈 · 메모 · 상태 …)은 걷어 낸다 — 적던 칸이 글을 들고 있어 다시 누르면 된다.
 *  - 칸에 바로 적는 글(typed)은 남긴다 — 걷어 내면 적던 글이 사라진다. 연결되면 다시 저장한다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { type MergeConflict, editsOnto, mergeClientEdits, recordGap, undoEdits } from './clientMerge'

export interface CommitTry {
  before: ClientOpsRecord | null
  after: ClientOpsRecord
  /** 칸에 바로 적는 글인가 */
  typed: boolean
}

/** 저장 못 한 고침들을 걷어 낸 기록 + 남긴 글이 있는지 */
export function withoutFailed(now: ClientOpsRecord, tries: readonly CommitTry[], keepTyped: boolean): { record: ClientOpsRecord; kept: boolean } {
  const first = tries[0]?.before
  if (!first) return { record: now, kept: false }
  if (!keepTyped || !tries.some((t) => t.typed)) return { record: first, kept: false }
  // 글을 적은 것만 처음부터 차례로 얹는다 — 저장 전 기록이 바탕
  let record = first
  for (const t of tries) if (t.typed && t.before) record = editsOnto(t.before, t.after, record)
  return { record, kept: recordGap(record, first) > 0 }
}

/** 숫자 · 날짜 칸은 앞머리가 같아도 다른 값이다('1000' ↔ '10000') */
const JUST_NUMBER = /^[\d\s,.:/~-]+$/
/** 다른 기기가 내 글을 이어 적었다 — 내 글은 이미 들어가 있으니 겹친 것이 아니다 */
const continued = (c: MergeConflict): boolean => typeof c.mine === 'string' && typeof c.theirs === 'string' && c.mine.trim().length > 1 && !JUST_NUMBER.test(c.mine) && c.theirs.startsWith(c.mine)

/**
 * 남겨 둔 글을 방금 읽은 기록 위에 — 이미 들어가 있으면(답만 못 받았던 것) 그대로.
 * 그 사이 다른 기기가 같은 칸을 다르게 고쳤으면 덮지 않는다: conflicts 를 고르기 판으로 넘긴다(record 는 겹친 칸만 먼저 저장된 값).
 */
export function keptOnto(base: ClientOpsRecord, kept: ClientOpsRecord, found: ClientOpsRecord): { record: ClientOpsRecord; left: boolean; conflicts: MergeConflict[] } {
  const { merged, conflicts } = mergeClientEdits(base, kept, found)
  return { record: merged, left: recordGap(merged, found) > 0, conflicts: conflicts.filter((c) => !continued(c)) }
}

/** 못 저장한 고침이 지금 저장된 기록에 이미 들어 있나(답만 못 받았던 것) */
export const alreadyIn = (t: CommitTry, stored: ClientOpsRecord): boolean => !!t.before && recordGap(t.before, t.after) > 0 && recordGap(editsOnto(t.before, t.after, stored), stored) === 0 && recordGap(undoEdits(t.before, t.after, stored), stored) > 0
