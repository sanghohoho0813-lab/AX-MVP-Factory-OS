/**
 * D-1018 같은 분의 기록이 둘일 때 — 하나로 모으기.
 *
 * 상담 신청 링크로 들어온 분은 서버가 언제나 새 업체로 넣는다(0027). 이미 있는 고객이 다시 신청하거나, 신청으로 먼저 들어온 분을
 * 나중에 엑셀로 또 옮기면 같은 분이 두 곳이 됐다. 예전에는 '같은 번호의 업체가 이미 있어요' 라고 알려만 줘서 손으로 옮겨 적고 하나를 지워야 했다.
 *
 *  - 옮기는 쪽은 아직 계약 전이고 서류 · 돈 · 업무가 붙지 않은 가벼운 기록만(그 밖은 까닭을 알려 주고 옮기지 않는다)
 *  - 남기는 쪽에 적힌 값은 덮지 않는다 — 빈 칸만 채우고, 서로 다른 값은 메모에 그대로 남긴다
 *  - 옮긴 쪽은 지우지 않고 보관한다(기록 그대로) — [되돌리기] 로 둘 다 처음대로
 *  - 중간에 끊겨 다시 눌러도 두 벌이 되지 않는다(목록은 id 로 · 메모 · 할 일은 정해진 이름으로)
 * 새 표 · 새 칸 0 · 규칙(AI 아님).
 */
import { normalizeYearGoals } from './yearGoalShape'
import { gatheredPlans } from './hirePlan'
import type { ClientOpsRecord, SalesInfo } from '../types/clientOps'
import { contractStageOf, emptySales } from '../types/clientOps'
import { todayLocalDate } from '../lib/appClock'
import { withActivity } from './clientOpsActivity'
import { companyKey } from './clientMatch'
import { mergeClientEdits } from './clientMerge'
import { editClient } from './clientOpsService'
import { createJournalEntry, deleteJournalEntry, listJournal, readJournalEntry, updateJournalEntry } from './journalService'
import { cameByLink, HELLO_NEXT_ACTION } from './leftWords'
import { phoneDigits as digits } from './clientTwin'
import { salesStageOf } from './salesPipeline'
import { referCode } from '../lib/referTag'
import { joinPicks, pickLine } from '../lib/askPicks'

const nameOf = (r: Pick<ClientOpsRecord, 'companyName'>) => r.companyName.trim() || '(이름 없음)'

/** 이 기록을 다른 업체로 옮길 수 없는 까닭 — 비어 있으면 옮길 수 있다 */
export function gatherBlocks(from: ClientOpsRecord, today: string): string[] {
  const out: string[] = []
  if (contractStageOf(from.status) !== 'pre') out.push('계약한 업체예요')
  const docs = Object.values(from.documents).filter((d) => d.received || d.storagePath).length
  if (docs) out.push(`받은 서류 ${docs}개가 있어요`)
  if (from.fees.length) out.push(`받을 돈 ${from.fees.length}줄이 있어요`)
  if (from.fundingApplications.length) out.push(`지원사업 신청 ${from.fundingApplications.length}건이 있어요`)
  const works = Object.values(from.services).filter((s) => s && s.status !== 'not_started').length
  if (works) out.push(`시작한 업무 ${works}개가 있어요`)
  if (from.uploadHint && from.uploadHint.until >= today) out.push('열려 있는 서류 올리기 링크가 있어요')
  if (from.portalInvite) out.push('고객 화면 가입 안내를 보낸 업체예요')
  return out
}

export interface GatherPick {
  keep: ClientOpsRecord
  from: ClientOpsRecord
  /** 옮길 수 없는 까닭 — 비어 있어야 옮길 수 있다 */
  blocks: string[]
}

/** 둘 가운데 어느 쪽을 남길까 — 옮길 수 있는 쪽을 옮긴다. 둘 다 옮길 수 있으면 신청 링크로 들어온 쪽 · 나중에 생긴 쪽을 옮긴다 */
export function gatherPick(a: ClientOpsRecord, b: ClientOpsRecord, today: string): GatherPick {
  const [ba, bb] = [gatherBlocks(a, today), gatherBlocks(b, today)]
  const link = Number(cameByLink(a)) - Number(cameByLink(b))
  const moveA = ba.length === 0 && (bb.length > 0 || link > 0 || (link === 0 && a.createdAt > b.createdAt))
  if (moveA) return { keep: b, from: a, blocks: [] }
  return { keep: a, from: b, blocks: bb }
}

/** 빈 칸만 채우는 칸 — 서로 다르면 메모에 남긴다 */
const FILL: ReadonlyArray<readonly [keyof ClientOpsRecord, string]> = [
  ['representativeName', '대표'],
  ['contactName', '담당자'],
  ['contactTitle', '직함'],
  ['contactPhone', '연락처'],
  ['contactEmail', '이메일'],
  ['companyPhone', '회사 전화'],
  ['businessNumber', '사업자등록번호'],
  ['corporateNumber', '법인등록번호'],
  ['businessAddress', '주소'],
  ['industry', '업종'],
  ['businessCategory', '업태'],
  ['businessItem', '종목'],
  ['homepage', '홈페이지'],
  ['employeeCount', '직원 수'],
  ['establishedAt', '설립일'],
  ['representativeBirth', '대표 생년월일'],
  ['shareholders', '주주'],
]
const text = (r: ClientOpsRecord, k: keyof ClientOpsRecord) => String(r[k] ?? '').trim()
const same = (k: keyof ClientOpsRecord, a: string, b: string) =>
  /Phone|Number/.test(k) ? digits(a) === digits(b) : a.replace(/\s+/g, '') === b.replace(/\s+/g, '')

/** id 가 있는 목록 — 남기는 쪽 것은 그대로 · 없는 것만 더한다 */
function union<T extends { id: string }>(keep: readonly T[], add: readonly T[], at: (x: T) => string): T[] {
  const has = new Set(keep.map((x) => x.id))
  const more = add.filter((x) => !has.has(x.id))
  return more.length ? [...keep, ...more].sort((a, b) => at(b).localeCompare(at(a))) : [...keep]
}

/** 옮긴 메모의 이름 — 다시 눌러도 한 줄 */
export const gatherNoteId = (fromId: string) => `gather_${fromId}`
/** 연락드리기 할 일의 이름 */
export const gatherTodoKey = (fromId: string) => `gather:${fromId}`

/** 신청할 때 고른 것(D-1116) + 남긴 말 */
const saidBy = (r: ClientOpsRecord): string => [r.sales?.asked ? pickLine(r.sales.asked) : '', (r.sales?.concern ?? '').trim()].filter(Boolean).join(' — ')

/** 남긴 말 · 서로 다른 값 — 남기는 쪽 메모 한 장 */
function noteText(keep: ClientOpsRecord, from: ClientOpsRecord): string {
  const said = saidBy(from)
  const keepSaid = saidBy(keep)
  const diff = FILL.flatMap(([k, label]) => {
    const [a, b] = [text(keep, k), text(from, k)]
    return a && b && !same(k, a, b) ? [`${label}: ${b}`] : []
  })
  if (companyKey(nameOf(keep)) !== companyKey(nameOf(from))) diff.unshift(`적힌 이름: ${nameOf(from)}`)
  if (from.notes.trim() && from.notes.trim() !== keep.notes.trim()) diff.push(from.notes.trim())
  const lines = [
    said && said !== keepSaid ? `${cameByLink(from) ? '상담 신청에 남긴 말' : '대표 고민'} — ${said}` : '',
    ...diff,
  ].filter(Boolean)
  return lines.length ? `${cameByLink(from) ? '상담 신청으로 들어온 기록에서 옮김' : `'${nameOf(from)}' 기록에서 옮김`}\n${lines.join('\n')}` : ''
}

function gatherSales(keep: ClientOpsRecord, from: ClientOpsRecord): SalesInfo | null {
  const b = from.sales
  if (!b) return keep.sales
  const pre = contractStageOf(keep.status) === 'pre'
  // 계약 고객은 미팅 기록 · 제안이 있을 때만 영업 칸을 만든다(남긴 말은 메모로 간다)
  if (!keep.sales && !pre && !b.meetings?.length && !b.proposal) return null
  const a = keep.sales ?? { ...emptySales(pre ? b.stage : salesStageOf(keep), b.movedAt), history: pre ? b.history : [{ at: b.movedAt, from: null, to: salesStageOf(keep) }], movedAt: b.movedAt }
  const meetings = union(a.meetings ?? [], b.meetings ?? [], (m) => m.at)
  const flags = { ...(b.flags ?? {}), ...(a.flags ?? {}) }
  return {
    ...a,
    source: a.source || b.source,
    referrer: a.referrer || b.referrer,
    // D-1023 소개 주소로 온 표시 — 남는 쪽에 소개한 사람이 적혀 있으면 그것이 먼저
    ...(!a.referCode && !a.referrer && (b.referCode || b.referrer)
      ? { ...(b.referCode ? { referCode: b.referCode } : {}), ...(b.referSaid ? { referSaid: b.referSaid } : {}), referIn: b.referIn ?? { at: from.createdAt, lead: referCode(from.id) } }
      : {}),
    ...(pre && !a.postCode && b.postCode ? { postCode: b.postCode } : {}),
    // D-1116 둘 다 눌러 주셨으면 나중에 신청한 쪽이 먼저(안 누른 칸은 앞의 것)
    ...(pre && b.asked ? { asked: (from.createdAt > keep.createdAt ? joinPicks(a.asked, b.asked) : joinPicks(b.asked, a.asked)) ?? b.asked } : {}),
    // D-1118 지난번에 멈춘 까닭 — 남는 쪽에 없을 때만
    ...(!a.stopWhy && b.stopWhy ? { stopWhy: b.stopWhy } : {}),
    concern: pre ? a.concern.trim() || b.concern : a.concern,
    interests: [...new Set([...a.interests, ...b.interests])],
    expectedFee: a.expectedFee ?? b.expectedFee,
    ...(meetings.length ? { meetings } : {}),
    ...(a.proposal ?? b.proposal ? { proposal: a.proposal ?? b.proposal } : {}),
    ...(Object.keys(flags).length ? { flags } : {}),
    ...(a.memo || b.memo ? { memo: a.memo || b.memo } : {}),
    ...(a.picks?.length || b.picks?.length ? { picks: a.picks?.length ? a.picks : b.picks } : {}),
  }
}

/** 남기는 쪽 기록 — 옮긴 뒤 모습(저장하지 않는다) */
export function gatheredRecord(keep: ClientOpsRecord, from: ClientOpsRecord, now: string): ClientOpsRecord {
  let next: ClientOpsRecord = { ...keep }
  for (const [k] of FILL) if (!text(next, k) && text(from, k)) next = { ...next, [k]: from[k] }
  if (!keep.notes.trim() && from.notes.trim()) next.notes = from.notes
  // 사실 창고 — 빈 것만
  const facts = Object.fromEntries(Object.entries(from.factValues).filter(([k, v]) => v && !keep.factValues[k]))
  next.factValues = { ...keep.factValues, ...facts }
  next.factMeta = { ...Object.fromEntries(Object.entries(from.factMeta).filter(([k]) => !keep.factMeta[k] && (facts[k] || !text(keep, k as keyof ClientOpsRecord)))), ...keep.factMeta }
  next.taxProfile = { ...from.taxProfile, ...Object.fromEntries(Object.entries(keep.taxProfile).filter(([, v]) => v)) }
  if (!keep.shareholderRegister.length) next.shareholderRegister = from.shareholderRegister
  next.toolResults = union(keep.toolResults, from.toolResults, (t) => t.createdAt)
  next.notes_list = union(keep.notes_list, from.notes_list, (n) => n.createdAt)
  next.activity = union(keep.activity, from.activity, (a) => a.at).slice(0, 300)
  // 직접 만든 서류 칸 — 요청한 서류가 그 칸을 가리킨다
  const cells = from.customDocuments.filter((c) => !keep.customDocuments.some((k) => k.key === c.key))
  if (cells.length) {
    next.customDocuments = [...keep.customDocuments, ...cells]
    next.documents = { ...keep.documents, ...Object.fromEntries(cells.flatMap((c) => (from.documents[c.key] ? [[c.key, from.documents[c.key]]] : []))) }
  }
  const reqs = union(keep.docRequests ?? [], from.docRequests ?? [], (r) => r.sentAtIso)
  if (reqs.length) next.docRequests = reqs
  const reviews = union(keep.reviews ?? [], from.reviews ?? [], (r) => r.at)
  if (reviews.length) next.reviews = reviews
  Object.assign(next, gatheredPlans(keep, from))
  // D-1120 전문가에게 넘긴 일도 따라온다
  const handed = union(keep.handed ?? [], from.handed ?? [], (h) => h.at)
  if (handed.length) next.handed = handed
  // D-1128 함께 정한 목표 — 접어 둔 것은 두고, 같은 목표는 한 번만. 한 해에 셋을 넘으면 그대로 두고 창에서 하나를 접게 한다(말없이 버리지 않는다)
  const goals = [...(keep.yearGoals ?? [])]
  for (const g of from.yearGoals ?? []) if (g.status !== 'off' && !goals.some((k) => k.id === g.id)) goals.push(g)
  // 같은 목표를 두 기록에 따로 적었으면 한 줄로 — 들은 이야기 · 이룬 것까지 모은다
  if (goals.length) Object.assign(next, normalizeYearGoals(goals))
  next.sales = gatherSales(keep, from)
  if (!keep.caseConsent && from.caseConsent) next.caseConsent = from.caseConsent
  const note = noteText(keep, from)
  const id = gatherNoteId(from.id)
  if (note && !next.notes_list.some((n) => n.id === id)) next.notes_list = [{ id, text: note, pinned: false, createdAt: now, updatedAt: now }, ...next.notes_list]
  // 다음 약속 — 비어 있을 때만 받는다(있으면 할 일 한 줄로 — gatherTodo)
  if (!keep.nextAction.trim() && !keep.nextActionDueDate && from.nextAction.trim()) {
    next.nextAction = from.nextAction
    next.nextActionDueDate = from.nextActionDueDate
    // 만나는 곳 · 달력에 넣은 때도 그 약속을 따라간다
    if (from.apptGo) next.apptGo = from.apptGo
  }
  if (!keep.activity.some((a) => a.text === gatherLine(from))) next = withActivity(next, 'profile', gatherLine(from), null, now)
  return next
}
const gatherLine = (from: ClientOpsRecord) => `'${nameOf(from)}' 기록을 이 업체로 모음`

/** 남기는 쪽에 이미 다음 약속이 있을 때 — 옮긴 쪽의 약속은 할 일 한 줄로 */
export function gatherTodo(keep: ClientOpsRecord, from: ClientOpsRecord): { content: string; due: string } | null {
  if (!from.nextAction.trim() || (!keep.nextAction.trim() && !keep.nextActionDueDate)) return null
  if (keep.nextAction.trim() === from.nextAction.trim() && keep.nextActionDueDate === from.nextActionDueDate) return null
  const hello = from.nextAction.trim() === HELLO_NEXT_ACTION
  return { content: hello ? '상담 신청하셨어요 — 연락드리기' : from.nextAction.trim(), due: from.nextActionDueDate }
}

/** 확인 창에 보일 '옮기는 것' */
export function gatherSummary(keep: ClientOpsRecord, from: ClientOpsRecord, journals: number): string[] {
  const after = gatheredRecord(keep, from, '')
  const filled = FILL.filter(([k]) => !text(keep, k) && text(from, k)).map(([, l]) => l)
  const said = saidBy(from)
  const todo = gatherTodo(keep, from)
  const meetings = (after.sales?.meetings?.length ?? 0) - (keep.sales?.meetings?.length ?? 0)
  return [
    said ? `남긴 말 — '${said.length > 60 ? `${said.slice(0, 60)}…` : said}'` : '',
    filled.length ? `빈 칸 채우기 — ${filled.join(' · ')}` : '',
    meetings > 0 ? `미팅 기록 ${meetings}개` : '',
    from.notes_list.length ? `메모 ${from.notes_list.length}개` : '',
    journals ? `업무 일기 · 할 일 ${journals}줄` : '',
    todo ? `할 일 — ${todo.content}` : from.nextAction.trim() ? `다음 약속 — ${from.nextAction.trim()}` : '',
  ].filter(Boolean)
}

export interface GatherDone {
  keepId: string
  keepName: string
  /** 남기는 쪽에 더한 것 — 끊겨서 이어 했으면 두 번에 나뉜다(그 사이 사람이 고친 것까지 되돌리지 않게 따로 적는다) */
  steps: { before: ClientOpsRecord; after: ClientOpsRecord }[]
  fromId: string
  journals: string[]
  todoId: string | null
  /** 다른 때(창을 닫았다 다시 연 뒤)에 이어 한 것 — 먼저 채운 빈 칸은 되돌릴 수 없다 */
  resumed: boolean
}

export class GatherChanged extends Error {}

const running = new Map<string, Promise<GatherDone>>()
/** 끊긴 모으기가 그때까지 한 것 — 이어 한 뒤 [되돌리기] 가 처음까지 돌아가게(이 탭에서만) */
const halfway = new Map<string, Pick<GatherDone, 'steps' | 'journals' | 'todoId'>>()

/**
 * 모은다 — 남기는 쪽에 더하고 → 업무 일기 · 할 일을 옮기고 → 옮긴 쪽을 보관한다.
 * 마지막에 보관하므로, 중간에 끊기면 옮긴 쪽이 목록에 그대로 있고 다시 누르면 이어서 한다.
 */
export function gatherClients(a: { workspaceId: string | null; userId: string | null; keepId: string; from: ClientOpsRecord }): Promise<GatherDone> {
  const key = `${a.keepId}<${a.from.id}`
  const busy = running.get(key)
  if (busy) return busy
  const job = (async (): Promise<GatherDone> => {
    if (a.keepId === a.from.id) throw new GatherChanged('같은 업체예요')
    const now = new Date().toISOString()
    const today = todayLocalDate()
    // 누른 그 순간의 옮길 쪽을 다시 읽는다 — 그 사이 서류 · 돈이 붙었으면 멈춘다
    const from = await editClient(a.workspaceId, a.from.id, () => null)
    const blocks = gatherBlocks(from, today)
    if (from.archivedAt) throw new GatherChanged('이미 보관한 업체예요')
    if (blocks.length) throw new GatherChanged(`${nameOf(from)} — ${blocks.join(' · ')}`)
    const done = halfway.get(key) ?? { steps: [], journals: [], todoId: null }
    halfway.set(key, done)
    let before: ClientOpsRecord | null = null
    let resumed = false
    const keepAfter = await editClient(a.workspaceId, a.keepId, (fresh) => {
      if (fresh.archivedAt) throw new GatherChanged('모을 업체가 보관돼 있어요 — 보관을 해제한 뒤에 다시 눌러 주세요')
      before = fresh
      resumed = done.steps.length === 0 && fresh.activity.some((x) => x.text === gatherLine(from))
      return gatheredRecord(fresh, from, now)
    })
    if (before) done.steps.push({ before, after: keepAfter })
    const all = await listJournal(a.workspaceId)
    for (const e of all.filter((x) => x.clientId === from.id)) {
      await updateJournalEntry(e, { clientId: a.keepId })
      done.journals.push(e.id)
    }
    // 할 일은 처음 누른 때의 남기는 쪽으로 정한다 — 이어 할 때는 약속 칸이 이미 채워져 있다
    const todo = resumed ? null : gatherTodo(done.steps[0].before, from)
    if (todo && !all.some((e) => e.serviceKey === gatherTodoKey(from.id)))
      done.todoId = (await createJournalEntry(a.workspaceId, a.userId, { entryType: 'follow_up', content: todo.content, clientId: a.keepId, serviceKey: gatherTodoKey(from.id), dueDate: todo.due || today })).id
    done.todoId ??= all.find((e) => e.serviceKey === gatherTodoKey(from.id))?.id ?? null
    await editClient(a.workspaceId, from.id, (fresh) => (fresh.archivedAt ? null : withActivity({ ...fresh, archivedAt: now }, 'archive', `'${nameOf(keepAfter)}' 기록으로 모으고 보관`, null, now)))
    halfway.delete(key)
    return { ...done, keepId: a.keepId, keepName: nameOf(keepAfter), fromId: from.id, resumed }
  })().finally(() => running.delete(key))
  running.set(key, job)
  return job
}

/** 되돌리기 — 둘 다 처음대로. 그 뒤 남긴 쪽에서 고친 칸은 그대로 둔다. 다시 눌러도 이어서 한다 */
export async function undoGather(workspaceId: string | null, d: GatherDone): Promise<void> {
  await editClient(workspaceId, d.fromId, (fresh) => (fresh.archivedAt ? withActivity({ ...fresh, archivedAt: null }, 'archive', '모으기를 되돌림') : null))
  for (const id of d.journals) {
    const e = await readJournalEntry(workspaceId, id)
    if (e && e.clientId === d.keepId) await updateJournalEntry(e, { clientId: d.fromId })
  }
  if (d.todoId) {
    const e = await readJournalEntry(workspaceId, d.todoId)
    if (e && !e.completed) await deleteJournalEntry(e)
  }
  await editClient(workspaceId, d.keepId, (latest) => {
    let next = latest
    for (const s of [...d.steps].reverse()) next = mergeClientEdits(s.after, { ...s.before, docRequests: s.before.docRequests ?? [] }, next).merged
    // 창을 닫았다 이어 한 때 — 그전에 붙은 메모 · 기록 줄은 이름으로 찾아 거둔다
    const note = gatherNoteId(d.fromId)
    return d.resumed ? { ...next, notes_list: next.notes_list.filter((n) => n.id !== note) } : next
  })
}
