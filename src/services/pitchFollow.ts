/**
 * D-974 제안한 뒤의 '전달 · 반응 확인' 할 일 — 진단서 · 맞는 공고 알림이 같이 쓰는 한 길.
 *
 *  - 업체 · 종류(service_key)마다 열린 할 일은 한 줄 — 없으면 넣고, 있으면 기한 · 글만 고친다(pitchFollowPlan).
 *  - 업체 · 종류마다 한 번에 하나씩 차례로 한다(운영에서 빠르게 두 번 눌러 두 줄이 생기지 않게 · 연달아 알린 공고가 빠지지 않게).
 *  - 넣지 못했으면 'failed' — 이미 있어서 안 넣은 것과 가른다(부른 화면이 그렇다고 알린다).
 *  - 사람이 '확인했어요' 를 누르면 그 줄을 끝낸다. 줄이 없으면(이 기능 전에 뽑은 진단서) 확인한 기록으로 끝낸 줄을 하나 남긴다 —
 *    '확인함' 은 언제나 사람이 누른 기록에서만 읽힌다.
 */
import { createJournalEntry, deleteJournalEntry, listJournalFor, updateJournalEntry } from './journalService'
import { applyPrepSettled, CLOCK_SLACK_MS, OFFER_FOLLOW_KEY, PITCH_NEXT_KEY, PITCH_REPLY_KEY, PITCH_START_NEXT, isPitchFollow, offerFollowNames, offerFollowText, offerSent, offerSettleOf, planAskKey, openPitchFollows, pitchChecked, pitchFollowPlan, type PitchReply } from './pitchState'
import { defaultService, withService } from './clientOpsService'
import { salesStageOf } from './salesPipeline'
import { withOrders, type WorkOrder } from './workSteps'
import type { JournalEntry } from '../types/bridge'
import type { ClientOpsRecord, SalesProposal } from '../types/clientOps'

/** 넣음 · 기한을 옮김 · 이미 있어 그대로(글만 고친 것 포함) · 넣지 못함 · 넣지 않음(팀장 화면 보기) */
export type PitchFollowResult = { kind: 'added' | 'moved' | 'kept'; due: string } | { kind: 'failed' } | { kind: 'skipped' }

/**
 * 업체 · 종류마다 한 번에 하나씩 — 앞 일이 끝난 뒤에 다음 일이 읽고 쓴다.
 * 빠르게 두 번 눌러도 둘째는 첫째가 넣은 줄을 보고 '그대로' 가 되고(두 줄 0), 다른 공고를 연달아 알려도 둘째 이름이 빠지지 않는다.
 */
const lanes = new Map<string, Promise<unknown>>()
function inLane<T>(slot: string, job: () => Promise<T>): Promise<T> {
  const run = (lanes.get(slot) ?? Promise.resolve()).then(job, job)
  lanes.set(slot, run)
  // finally 가 아니라 then(끝, 끝) — 실패한 일의 거절이 '처리 안 한 거절' 로 한 번 더 뜨지 않게
  const clear = () => {
    if (lanes.get(slot) === run) lanes.delete(slot)
  }
  void run.then(clear, clear)
  return run
}
const slotOf = (workspaceId: string | null, clientId: string, key: string) => `${workspaceId ?? ''}|${clientId}|${key}`

export function ensureFollowTodo(a: {
  workspaceId: string | null
  userId: string | null
  clientId: string
  /** 'pitch:follow'(진단서) · 'pitch:grants'(맞는 공고) · 'pitch:offer'(영업 제안) */
  key: string
  /** 인쇄 · 복사한 날 YYYY-MM-DD — 기한은 이날 + 3일 */
  day: string
  /** 할 일 글 — 열린 줄이 있으면 그 글을 받아 새 글을 만든다(공고는 앞서 알린 이름을 잇는다) */
  content: string | ((prev: string) => string)
}): Promise<PitchFollowResult> {
  return inLane(slotOf(a.workspaceId, a.clientId, a.key), async (): Promise<PitchFollowResult> => {
    try {
      const first = openPitchFollows(await listJournalFor(a.workspaceId, a.clientId, a.key), a.clientId, a.key)[0] ?? null
      const content = typeof a.content === 'function' ? a.content(first?.content ?? '') : a.content
      const plan = pitchFollowPlan(first, a.day, content)
      if (plan.act === 'add') {
        await createJournalEntry(a.workspaceId, a.userId, { entryType: 'follow_up', content: plan.content, clientId: a.clientId, serviceKey: a.key, dueDate: plan.due })
        return { kind: 'added', due: plan.due }
      }
      if (plan.act === 'move' && first) {
        await updateJournalEntry(first, { dueDate: plan.due, content: plan.content })
        // 기한은 그대로이고 글만 고쳤으면 '옮겼어요' 라고 알리지 않는다
        return { kind: first.dueDate === plan.due ? 'kept' : 'moved', due: plan.due }
      }
      return { kind: 'kept', due: plan.due }
    } catch {
      return { kind: 'failed' }
    }
  })
}

/**
 * D-975 확인한 반응을 남긴다 — 반응 메모 한 줄 + (고르면) 다음 할 일 한 줄 + 확인 할 일 끝내기. 한 줄(lane)에서 차례로.
 *   - '아직 전달 전'(unsent)은 확인한 것이 아니다: 메모 · 끝내기 없이 확인 할 일의 기한만 옮긴다(없으면 그 날로 하나 넣는다).
 *   - 두 번 눌러도 한 번 — 같은 날 같은 글의 메모 · 같은 글 · 같은 기한의 열린 다음 할 일이 있으면 또 넣지 않는다.
 *     넣다가 실패해 다시 누르면 넣은 데까지는 건너뛰고 이어서 한다(메모 두 줄 0).
 *   - 차례는 메모 → 다음 할 일 → 확인 끝내기. 확인을 먼저 끝내면, 뒤가 실패했을 때 다시 눌러도 '이미 확인함' 이라 반응을 잃는다.
 * 실패하면 던진다 — 부르는 화면이 저장 실패로 알린다.
 */
export function recordPitchReply(a: {
  workspaceId: string | null
  userId: string | null
  clientId: string
  /** 확인 할 일의 종류 — 'pitch:follow'(진단서) · 'pitch:grants'(맞는 공고) · 'pitch:offer'(영업 제안) */
  key: string
  today: string
  /** 인쇄 · 복사한 때(ISO · 모르면 '') */
  since: string
  reply: PitchReply
  /** 반응 메모 글(pitchReplyText) — unsent 면 쓰지 않는다 */
  note: string
  /** 확인 할 일이 하나도 없을 때 남길 글 */
  checkContent: string
  /** yes · later: 다음 할 일(없으면 null) / unsent: 다시 확인할 날(content 는 쓰지 않는다) */
  next: { content: string; due: string } | null
}): Promise<void> {
  return inLane(slotOf(a.workspaceId, a.clientId, a.key), async () => {
    const rows = (await listJournalFor(a.workspaceId, a.clientId, a.key)).filter((e) => isPitchFollow(e, a.key) && e.clientId === a.clientId)
    const open = openPitchFollows(rows, a.clientId, a.key)
    if (a.reply === 'unsent') {
      const due = a.next?.due || a.today
      if (open[0]) {
        if (open[0].dueDate !== due) await updateJournalEntry(open[0], { dueDate: due })
      } else await createJournalEntry(a.workspaceId, a.userId, { entryType: 'follow_up', content: a.checkContent, clientId: a.clientId, serviceKey: a.key, dueDate: due })
      return
    }
    const notes = await listJournalFor(a.workspaceId, a.clientId, PITCH_REPLY_KEY)
    // 중복은 '이 제안(인쇄 · 복사한 때) 뒤에 · 오늘 · 같은 글' 일 때만 — 같은 날 다시 뽑은 진단서에 같은 반응을 남겨도 메모가 남게
    const from = Date.parse(a.since) - CLOCK_SLACK_MS
    const mine = (n: { createdAt: string }) => !Number.isFinite(from) || !n.createdAt || Date.parse(n.createdAt) >= from
    if (!notes.some((n) => n.entryType === 'note' && n.entryDate === a.today && n.content === a.note && mine(n))) {
      await createJournalEntry(a.workspaceId, a.userId, { entryType: 'note', content: a.note, clientId: a.clientId, serviceKey: PITCH_REPLY_KEY, entryDate: a.today })
    }
    const next = a.next && a.next.content.trim() ? { content: a.next.content.replace(/\s+/g, ' ').trim().slice(0, 200), due: a.next.due } : null
    if (next) {
      const nexts = await listJournalFor(a.workspaceId, a.clientId, PITCH_NEXT_KEY)
      if (!nexts.some((n) => n.entryType === 'follow_up' && !n.completed && n.content === next.content && n.dueDate === next.due)) {
        await createJournalEntry(a.workspaceId, a.userId, { entryType: 'follow_up', content: next.content, clientId: a.clientId, serviceKey: PITCH_NEXT_KEY, dueDate: next.due })
      }
    }
    if (open.length) {
      for (const e of open) await updateJournalEntry(e, { completed: true })
      return
    }
    if (pitchChecked(rows, a.since)) return
    const made = await createJournalEntry(a.workspaceId, a.userId, { entryType: 'follow_up', content: a.checkContent, clientId: a.clientId, serviceKey: a.key, dueDate: a.today })
    await updateJournalEntry(made, { completed: true })
  })
}

/** 상품 · 금액 · 월납이 그대로인가 — 상태만 고친 저장을 가른다 */
const sameOffer = (a: SalesProposal, b: SalesProposal): boolean =>
  JSON.stringify([a.packages, a.feeManwon, a.monthly ?? null]) === JSON.stringify([b.packages, b.feeManwon, b.monthly ?? null])

/** 이번 저장으로 제안이 새로 나갔나 — 처음 나감 · 상품이나 금액이 바뀜 · 견적을 건넴. 나간 뒤 상태만 고친 것(검토 중 · 조건 조율 …) · 보류했다 다시 여는 것은 아니다 */
export const offerHanded = (prev: SalesProposal | undefined, next: SalesProposal): boolean =>
  !prev || !(offerSent(prev.status) || prev.status === '보류') || !sameOffer(prev, next) || (next.status === '견적 전달' && prev.status !== '견적 전달')

/**
 * D-1124 견적서를 뽑았을 때의 반응 확인 — 제안서와 같은 할 일 한 줄.
 * 확인 날을 기다리는 줄이 있으면 그대로 두고, 같은 제안을 이미 확인했으면 다시 묻지 않는다. 그 밖에는 3일 뒤로 한 줄(밀린 줄은 날을 옮긴다).
 */
export async function ensureQuoteFollow(a: { workspaceId: string | null; userId: string | null; clientId: string; today: string; names: readonly string[] }): Promise<PitchFollowResult> {
  const mine = offerFollowText(a.names)
  try {
    const stay = await inLane(slotOf(a.workspaceId, a.clientId, OFFER_FOLLOW_KEY), async () => {
      const rows = (await listJournalFor(a.workspaceId, a.clientId, OFFER_FOLLOW_KEY)).filter((e) => isPitchFollow(e, OFFER_FOLLOW_KEY) && e.clientId === a.clientId)
      const open = rows.filter((e) => !e.completed)
      return open.length ? open.some((e) => !!e.dueDate && e.dueDate >= a.today) : rows.some((e) => e.content === mine)
    })
    if (stay) return { kind: 'skipped' }
  } catch {
    return { kind: 'failed' }
  }
  return ensureFollowTodo({ workspaceId: a.workspaceId, userId: a.userId, clientId: a.clientId, key: OFFER_FOLLOW_KEY, day: a.today, content: (was) => offerFollowText(a.names, was) })
}

/**
 * D-1011 영업 관리에서 저장한 제안이 고객에게 나간 상태면 3일 뒤 '영업 제안 반응 확인' 할 일 한 줄(진단서 · 공고 안내와 같은 길).
 *  - '제안 전 · 제안서 작성 · 계약 완료 · 보류' 로 저장하면 넣지 않는다.
 *  - 새로 나간 것이 아니면(상태만 고침 · 그대로 다시 저장) 사람이 옮겨 둔 확인 날을 건드리지 않고 다시 묻지도 않는다 —
 *    이 제안의 확인 할 일이 한 번도 없었을 때(앞서 넣기에 실패 · 이 기능 전에 저장한 제안) · 보류했다 다시 열었는데 열린 줄이 없을 때만 넣는다.
 */
export async function ensureOfferFollow(a: {
  workspaceId: string | null
  userId: string | null
  clientId: string
  today: string
  /** 저장하기 전의 제안(없으면 undefined) */
  prev: SalesProposal | undefined
  next: SalesProposal | undefined
}): Promise<PitchFollowResult> {
  const { prev, next } = a
  if (!next || !offerSent(next.status)) return { kind: 'skipped' }
  const slot = slotOf(a.workspaceId, a.clientId, OFFER_FOLLOW_KEY)
  if (!offerHanded(prev, next)) {
    try {
      // 같은 줄(lane)에서 — 보류를 되돌려 방금 다시 연 할 일까지 보고 정한다
      const stay = await inLane(slot, async () => {
        const mine = offerFollowText(next.packages)
        const rows = (await listJournalFor(a.workspaceId, a.clientId, OFFER_FOLLOW_KEY)).filter((e) => isPitchFollow(e, OFFER_FOLLOW_KEY) && e.clientId === a.clientId)
        const open = rows.find((e) => !e.completed)
        if (open) {
          // 앞서 글을 고치다 실패해 예전 상품으로 남은 줄 — 확인 날은 두고 글만 맞춘다(사람이 고쳐 쓴 글은 그대로)
          if (open.content !== mine && offerFollowNames(open.content).length > 0) await updateJournalEntry(open, { content: mine })
          return true
        }
        // 이 제안을 이미 확인했으면 다시 묻지 않는다(사람이 고쳐 쓴 글도 이 제안의 것으로 본다)
        return prev?.status !== '보류' && rows.some((e) => e.content === mine || offerFollowNames(e.content).length === 0)
      })
      if (stay) return { kind: 'skipped' }
    } catch {
      return { kind: 'failed' }
    }
  }
  const made = await ensureFollowTodo({ workspaceId: a.workspaceId, userId: a.userId, clientId: a.clientId, key: OFFER_FOLLOW_KEY, day: a.today, content: (was) => offerFollowText(next.packages, was) })
  // 새 제안의 할 일이 생겼으니 앞 제안의 것은 되돌리기로 다시 열지 않는다
  if (made.kind !== 'failed') settled.delete(slot)
  return made
}

/** 이 창에서 저절로 끝낸 확인 할 일 — 단계를 잘못 옮겨 되돌리면 그것만 다시 연다 */
const settled = new Map<string, JournalEntry[]>()

/**
 * D-1011 업체를 저장한 뒤 — 계약 · 이탈 · 보류로 넘어갔으면 열려 있던 '영업 제안 반응 확인' 을 끝내고, 되돌렸으면 방금 끝낸 것만 다시 연다.
 * 못 해도 업체 저장에는 영향이 없다(할 일은 그대로 남는다). 바뀐 것이 없으면 아무것도 읽지 않는다. 할 일을 바꿨으면 true.
 */
export async function settleOfferFollow(workspaceId: string | null, before: ClientOpsRecord | null | undefined, after: ClientOpsRecord): Promise<boolean> {
  if (!before || before === after) return false
  const of = (r: ClientOpsRecord) => ({ stage: salesStageOf(r) as string, status: r.sales?.proposal?.status })
  const act = offerSettleOf(of(before), of(after))
  if (!act) return false
  const slot = slotOf(workspaceId, after.id, OFFER_FOLLOW_KEY)
  return inLane(slot, async () => {
    if (act === 'open') {
      const back = settled.get(slot) ?? []
      settled.delete(slot)
      if (back.length === 0 || openPitchFollows(await listJournalFor(workspaceId, after.id, OFFER_FOLLOW_KEY), after.id, OFFER_FOLLOW_KEY).length > 0) return false // 이미 열린 줄이 있으면 두 줄로 만들지 않는다
      for (const e of back) await updateJournalEntry(e, { completed: false })
      return true
    }
    const open = openPitchFollows(await listJournalFor(workspaceId, after.id, OFFER_FOLLOW_KEY), after.id, OFFER_FOLLOW_KEY)
    if (open.length === 0) return false
    const done: JournalEntry[] = []
    for (const e of open) done.push(await updateJournalEntry(e, { completed: true }))
    settled.set(slot, done)
    return true
  }).catch(() => false)
}

/** 이 창에서 접수하며 같이 끝낸 '신청 준비' 할 일 — 접수를 되돌리면 그것만 다시 연다 */
const settledPrep = new Map<string, JournalEntry[]>()

/**
 * D-1065 신청 건을 접수했거나 그만뒀으면 — 반응 남기기에서 넣은 '(공고) 신청 준비' 할 일도 끝낸다(업체를 저장한 뒤).
 * D-1066 되돌려 다시 준비 중이 되면 방금 끝낸 것만 다시 연다.
 * 할 일을 못 읽어도 업체 저장에는 영향이 없다. 할 일을 바꿨으면 true.
 */
export async function settleApplyPrep(workspaceId: string | null, before: ClientOpsRecord | null | undefined, after: ClientOpsRecord): Promise<boolean> {
  if (!before || before.fundingApplications === after.fundingApplications) return false
  const prep = (s: string) => s === 'watching' || s === 'preparing'
  // 접수 · 그만둠 · 지움 — 준비 중이던 건이 더는 준비 중이 아니면
  const over = (to: ClientOpsRecord, id: string) => !to.fundingApplications.some((b) => b.id === id && prep(b.status))
  const moved = (from: ClientOpsRecord, to: ClientOpsRecord) => from.fundingApplications.some((a) => prep(a.status) && over(to, a.id))
  const done = moved(before, after)
  const back = moved(after, before)
  if (!done && !back) return false
  const slot = slotOf(workspaceId, after.id, PITCH_NEXT_KEY)
  // D-1096 '신청서에 쓸 답 받기' 도 — 접수했거나 그만둔 그 신청 건의 것만(열쇠에 신청 건 번호가 있다)
  const ids = (from: ClientOpsRecord, to: ClientOpsRecord) => from.fundingApplications.filter((a) => prep(a.status) && over(to, a.id)).map((a) => planAskKey(a.id))
  return inLane(slot, async () => {
    let touched = false
    if (back) {
      const mine = settledPrep.get(slot) ?? []
      const again = ids(after, before)
      const reopen = mine.filter((e) => again.includes(e.serviceKey ?? '') || applyPrepSettled(e.content, after.fundingApplications, before.fundingApplications))
      if (reopen.length) settledPrep.set(slot, mine.filter((e) => !reopen.includes(e)))
      for (const e of reopen) await updateJournalEntry(e, { completed: false })
      touched = reopen.length > 0
    }
    if (done) {
      const open = (await listJournalFor(workspaceId, after.id, PITCH_NEXT_KEY)).filter((e) => e.clientId === after.id && e.serviceKey === PITCH_NEXT_KEY && !e.completed && applyPrepSettled(e.content, before.fundingApplications, after.fundingApplications))
      for (const key of ids(before, after)) open.push(...openPitchFollows(await listJournalFor(workspaceId, after.id, key), after.id, key))
      for (const e of open) {
        const closed = await updateJournalEntry(e, { completed: true })
        settledPrep.set(slot, [...(settledPrep.get(slot) ?? []), closed])
      }
      touched = touched || open.length > 0
    }
    return touched
  }).catch(() => false)
}

/** D-1096 여쭌 것의 답이 다 모였다 — '답 받기' 할 일을 끝낸다(못 끝내도 답은 저장돼 있다). 끝냈으면 true */
export async function settlePlanAsk(workspaceId: string | null, clientId: string, appId: string): Promise<boolean> {
  const key = planAskKey(appId)
  return inLane(slotOf(workspaceId, clientId, key), async () => {
    const open = openPitchFollows(await listJournalFor(workspaceId, clientId, key), clientId, key)
    for (const e of open) await updateJournalEntry(e, { completed: true })
    return open.length > 0
  }).catch(() => false)
}

/** D-1097 [보냈어요] 되돌리기 — 방금 새로 넣은 '답 받기' 할 일을 거둔다 */
export async function dropPlanAsk(workspaceId: string | null, clientId: string, appId: string): Promise<void> {
  const key = planAskKey(appId)
  await inLane(slotOf(workspaceId, clientId, key), async () => {
    for (const e of openPitchFollows(await listJournalFor(workspaceId, clientId, key), clientId, key)) await deleteJournalEntry(e)
  }).catch(() => undefined)
}

/** 알림 띠에 붙일 한 마디 — 넣음 · 옮김 · 못 넣음(이미 있어 그대로 · 넣지 않음이면 '') */
export function followNote(r: PitchFollowResult, what = '전달 · 반응 확인'): string {
  if (r.kind === 'failed') return ` · '${what}' 할 일은 넣지 못했어요 — 일정에서 직접 넣어 주세요`
  if (r.kind === 'skipped') return ''
  const when = `${Number(r.due.slice(5, 7))}/${Number(r.due.slice(8, 10))}`
  return r.kind === 'added' ? ` · ${when} '${what}' 을 할 일에 넣었어요` : r.kind === 'moved' ? ` · '${what}' 할 일을 ${when} 로 옮겼어요` : ''
}

/**
 * D-984 · D-987 '관심 있음' 뒤 고른 업무 칸을 '진행 중' 으로 — 업체 화면 · 오늘 · 일정의 이어 하기 창이 같은 함수를 쓴다.
 *  - 시작 전 칸 · 이미 '진행 중' 인 칸(앞서 누른 저장이 실패해 화면만 바뀌었을 수 있다 — 다시 저장)만 · 그 사이 다른 상태가 된 칸은 건드리지 않는다
 *  - 기록에 아직 칸이 없는 항목(나중에 만든 항목)은 시작 전으로 보고 시작 · 비어 있는 '다음 단계' 에만 PITCH_START_NEXT(적어 둔 것은 덮지 않는다)
 *  - 업무 탭과 같은 `withService`(활동 기록 한 줄) · started = 실제로 손댄 칸
 */
export function withPitchStart(record: ClientOpsRecord, keys: readonly string[], orders?: readonly WorkOrder[]): { next: ClientOpsRecord; started: string[] } {
  let next = record
  const started: string[] = []
  for (const k of keys) {
    if (!next.services[k]) next = { ...next, services: { ...next.services, [k]: defaultService() } }
    const cur = next.services[k]
    if (cur.status !== 'not_started' && cur.status !== 'in_progress') continue
    next = withService(next, k, { status: 'in_progress', ...(cur.nextStep.trim() ? {} : { nextStep: PITCH_START_NEXT }) })
    started.push(k)
  }
  // D-1056 지난번 하던 순서도 같이(켜 둔 것만)
  return { next: withOrders(next, orders?.filter((o) => started.includes(o.key))), started }
}
