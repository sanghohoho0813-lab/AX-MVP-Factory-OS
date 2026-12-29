/**
 * D-1025 저장이 안 됐으면 화면도 저장 전으로 — 저장 안 된 것을 저장된 것처럼 보이지 않게.
 *
 * 업체 화면은 누르자마자 바뀐 모습을 먼저 보여 준다. 예전에는 저장도 · 다시 읽기도 실패하면(인터넷이 끊김) 저장 안 된 받을 돈 줄이 그대로 남고
 * 적은 금액도 칸에 남아, 다시 [추가] 를 누르면 두 줄이 저장됐다.
 *  - 단추로 한 것(받을 돈 · 메모 · 상태 …)은 걷어 낸다 — 적던 칸이 글을 들고 있어 다시 누르면 된다.
 *  - 칸에 바로 적는 글(typed)은 남긴다 — 걷어 내면 적던 글이 사라진다. 연결되면 다시 저장한다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { editsOnto, recordGap, undoEdits } from './clientMerge'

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

/** 남겨 둔 글을 방금 읽은 기록 위에 — 이미 들어가 있으면(답만 못 받았던 것) 그대로 */
export function keptOnto(base: ClientOpsRecord, kept: ClientOpsRecord, found: ClientOpsRecord): { record: ClientOpsRecord; left: boolean } {
  const record = editsOnto(base, kept, found)
  return { record, left: recordGap(record, found) > 0 }
}

/** 못 저장한 고침이 지금 저장된 기록에 이미 들어 있나(답만 못 받았던 것) */
export const alreadyIn = (t: CommitTry, stored: ClientOpsRecord): boolean => !!t.before && recordGap(t.before, t.after) > 0 && recordGap(editsOnto(t.before, t.after, stored), stored) === 0 && recordGap(undoEdits(t.before, t.after, stored), stored) > 0
