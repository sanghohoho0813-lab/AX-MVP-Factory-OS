/**
 * D-1031 카톡 대화 저장 — 약속 결과 창(apptResult)과 같은 규칙으로 한 번에.
 *
 *  - 업무 일기 한 줄(대화 그대로 · 주민등록번호 · 비밀번호는 지운 채) → 업체 기록(사정 · 숫자 · 받을 서류 · 다음 약속) → 내가 하기로 한 할 일
 *  - 업체 기록은 그 순간 저장된 판 위에(`editClient`) · 답을 못 받고 다시 눌러도 일기 · 요청한 서류 · 할 일이 한 벌이다
 *  - 되돌리기는 이 저장이 만든 것만 거둔다(그 사이 사람이 고친 줄은 둔다)
 * 규칙 코드다(AI 아님) · 외부 발송 0 · 새 표 0.
 */
import type { JournalEntry } from '../types/bridge'
import type { ClientOpsRecord } from '../types/clientOps'
import { answerLost } from './insertOnce'
import { apptHeard, numbersToWrite, undoAppt } from './apptResult'
import { editClient } from './clientOpsService'
import { withActivity } from './clientOpsActivity'
import { friendlyDate, splitNextTime, withNextAction } from './clientOpsNextAction'
import { localDateOf } from '../lib/appClock'
import { awaitedNames, hasDocNamed, newDocRequest, requestsWaiting, withDocRequest } from './docRequests'
import { applyTalk } from './homeAsk/talkApply'
import { createJournalEntry, deleteJournalEntry, listJournalFor } from './journalService'
import { KAKAO_KEY, KAKAO_TODO } from './kakaoShape'
export { KAKAO_TODO }
import { withDatedPromises, withPromisedDocs, type PromisedDoc } from './promisedDocs'
import { generateId } from '../storage/localStore'

export interface KakaoInput {
  /** 업무 일기 글(kakaoTalk talkMemo) */
  memo: string
  /** 마지막 말을 한 날 */
  day: string
  /** 고객이 한 말 — 업체 사정 · 숫자를 읽는다 */
  heard: string
  heardOn: boolean
  replaceOn: boolean
  /** 켜 둔 서류 */
  docs: PromisedDoc[]
  /** null = 적힌 약속 그대로 */
  next: { text: string; date: string } | null
  /** 창이 보여 준 지금 약속 — 그사이 다른 기기에서 바뀌었으면 덮지 않는다 */
  seen?: { text: string; date: string }
  todos: { text: string; date: string }[]
}

/** 새로 적을 서류 · 이미 부탁해 둔 서류에 새로 말한 날 — 이미 받은 것은 뺀다 */
export function docsToAsk(record: ClientOpsRecord, docs: readonly PromisedDoc[], met: string): { fresh: PromisedDoc[]; dated: PromisedDoc[]; held: string[] } {
  const asked = awaitedNames(record, docs.map((d) => d.name))
  return {
    fresh: docs.filter((d) => !asked.includes(d.name) && !hasDocNamed(record, d.name, met)),
    /** 이미 받아 둔 것 — 창이 뺐다고 알린다 */
    held: docs.filter((d) => !asked.includes(d.name) && hasDocNamed(record, d.name, met)).map((d) => d.name),
    dated: docs.filter((d) => !!d.due && asked.includes(d.name) && requestsWaiting(record, [d.name]).some((r) => r.dueOn !== d.due || !!r.resentAt)),
  }
}

/** 고객이 보낸 파일 가운데 서류함에 아직 없는 것(파일 이름이 같으면 이미 넣은 것) · 같은 이름은 한 번 */
export function filesToPut(record: Pick<ClientOpsRecord, 'documents'>, files: readonly string[]): string[] {
  const norm = (n: string) => n.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
  const have = new Set(Object.values(record.documents ?? {}).flatMap((d) => (d.received && d.fileName ? [norm(d.fileName)] : [])))
  const seen = new Set<string>()
  return files.filter((f) => {
    if (f === '사진') return true
    const k = norm(f)
    if (have.has(k) || seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** 받은 파일을 나중에 넣기로 한 할 일 — '카톡으로 받은 서류 넣기 — 재무제표.pdf 외 2개' */
export function filesTodoText(files: readonly string[]): string {
  const named = files.filter((f) => f !== '사진')
  const head = (named[0] ?? '사진').slice(0, 60)
  return `카톡으로 받은 서류 넣기 — ${head}${files.length > 1 ? ` 외 ${files.length - 1}개` : ''}`
}

export function withKakao(record: ClientOpsRecord, input: KakaoInput, ctx: { today: string; at: string; id?: string }): { next: ClientOpsRecord; docs: number; keptNext: boolean } {
  const id = ctx.id ?? generateId()
  const [head] = input.memo.split('\n')
  // 말을 주고받은 날로 적는다 — 두 달 전 대화를 오늘 붙여 넣었다고 '오늘 연락한 곳' 이 되지 않게 · 내가 보내기만 했으면 이야기한 것이 아니다
  const said = !head.startsWith('카톡 보냄')
  const when = input.day < ctx.today ? new Date(`${input.day}T12:00:00`).toISOString() : ctx.at
  // 답을 못 받고 다시 누른 것 — 같은 날 같은 줄이 이미 있으면 또 적지 않는다
  let rec = record.activity.some((a) => a.text === head && localDateOf(a.at) === localDateOf(when)) ? record : withActivity(record, said ? 'appt' : 'notice', head, null, when)
  if (input.heard) {
    const f = apptHeard(input.heard, record, ctx.today, input.day)
    rec = applyTalk(rec, { answers: input.heardOn ? f.answers : [], numbers: numbersToWrite(f, { heard: input.heardOn, replace: input.replaceOn }), next: null }, ctx.at)
  }
  const { fresh, dated } = docsToAsk(record, input.docs, input.day)
  rec = withDatedPromises(rec, dated, ctx.at)
  // 고객이 주겠다고 한 것과 내가 부탁만 한 것은 다른 줄로 — 약속하지 않은 것을 '주시기로 한' 이라고 적지 않게
  rec = withPromisedDocs(rec, fresh.filter((d) => !d.asked), { id, from: '카톡', met: input.day, at: ctx.at })
  const asked = fresh.filter((d) => d.asked)
  if (asked.length) {
    const req = newDocRequest(rec, {
      id: `${id}-ask`,
      title: '카톡으로 부탁한 서류',
      text: asked.map((d, i) => `${i + 1}. ${d.name}`).join('\n'),
      today: input.day,
      nowIso: new Date(`${input.day}T00:00:00`).toISOString(),
      dueOn: '',
    })
    if (req) rec = withActivity(withDocRequest(rec, req), 'notice', `카톡으로 부탁한 서류 — ${asked.slice(0, 3).map((d) => d.name).join(' · ')}${asked.length > 3 ? ` 외 ${asked.length - 3}가지` : ''}`, null, ctx.at)
  }
  // 창을 연 뒤 다른 곳에서 적은 약속 — 말없이 덮지 않는다(다시 눌러 이미 이 약속이 적힌 것은 그대로)
  const same = !!input.next && record.nextAction === input.next.text && record.nextActionDueDate === input.next.date
  const keptNext = !!input.next && !!input.seen && !same && (record.nextAction !== input.seen.text || record.nextActionDueDate !== input.seen.date)
  if (input.next && !same && !keptNext) rec = withNextAction(rec, input.next.text, input.next.date, { at: ctx.at })
  return { next: rec, docs: fresh.length, keptNext }
}

export interface KakaoSaved {
  record: ClientOpsRecord
  done: string
  undo: () => Promise<{ record: ClientOpsRecord; left: boolean; keptAppt: boolean }>
}

/**
 * 실패한 저장의 앞 기록 — 답만 못 받았으면 일부가 이미 들어가 있다. 다시 눌러 성공한 뒤 [되돌리기] 가 그 첫 저장까지 거두게
 * (이것이 없으면 두 번째 저장의 '전' 에 첫 저장이 이미 들어 있어 '되돌렸어요' 라고만 하고 그대로 남았다)
 */
const tries = new Map<string, ClientOpsRecord | null>()

/** 업체마다 한 번에 하나씩 */
const lanes = new Map<string, Promise<unknown>>()

export function saveKakao(a: { workspaceId: string | null; userId: string | null; clientId: string; input: KakaoInput; today: string; at: string }): Promise<KakaoSaved> {
  const run = (lanes.get(a.clientId) ?? Promise.resolve()).then(
    () => saveNow(a),
    () => saveNow(a),
  )
  lanes.set(a.clientId, run)
  const clear = () => {
    if (lanes.get(a.clientId) === run) lanes.delete(a.clientId)
  }
  void run.then(clear, clear)
  return run
}

async function saveNow(a: Parameters<typeof saveKakao>[0]): Promise<KakaoSaved> {
  const { workspaceId, userId, clientId, input, today, at } = a
  const made: JournalEntry[] = []
  const key = `${clientId}|${input.day}|${input.memo.trim()}`
  const again = tries.has(key)
  const rows = await listJournalFor(workspaceId, clientId, KAKAO_KEY)
  // 같은 대화를 이미 적었으면(답만 못 받고 다시 누른 것) 그 줄을 쓴다
  let entry = rows.find((e) => e.entryDate === input.day && e.content === input.memo.trim()) ?? null
  if (!entry) {
    try {
      entry = await createJournalEntry(workspaceId, userId, { content: input.memo, entryType: 'note', entryDate: input.day, clientId, serviceKey: KAKAO_KEY })
    } catch (cause) {
      // 답만 못 받았으면 들어갔을 수 있다 — 다음 번에 그 줄을 우리 것으로 본다
      if (answerLost(cause)) tries.set(key, null)
      throw cause
    }
    made.push(entry)
  } else if (again) made.push(entry)
  const reused = !!entry && !made.includes(entry)
  let before: ClientOpsRecord | null = null
  let docs = 0
  let keptNext = false
  let record: ClientOpsRecord
  try {
    record = await editClient(workspaceId, clientId, (fresh) => {
      before = tries.get(key) ?? fresh
      const p = withKakao(fresh, input, { today, at, id: entry?.id })
      docs = p.docs
      keptNext = p.keptNext
      return p.next
    })
  } catch (cause) {
    // 답만 못 받았으면 들어갔을 수 있다 — 일기를 거두지 않는다(다시 누르면 그 줄을 쓴다)
    if (answerLost(cause)) tries.set(key, before)
    else for (const e of made) await deleteJournalEntry(e).catch(() => undefined)
    throw cause
  }
  const had = input.todos.length ? await listJournalFor(workspaceId, clientId, KAKAO_TODO) : []
  let todos = 0
  const missed: { text: string; date: string }[] = []
  const sameTodo = (rows: readonly JournalEntry[], t: { text: string; date: string }) => rows.find((e) => !e.completed && e.content === t.text && e.dueDate === t.date)
  for (const t of input.todos) {
    const already = sameTodo(had, t)
    if (already) {
      if (again) made.push(already)
      continue
    }
    try {
      made.push(await createJournalEntry(workspaceId, userId, { content: t.text, entryType: 'follow_up', entryDate: today, dueDate: t.date, clientId, serviceKey: KAKAO_TODO }))
      todos += 1
    } catch {
      missed.push(t)
    }
  }
  // 답만 못 받은 할 일은 들어가 있을 수 있다 — 다시 읽어 보고 정말 없는 것만 '넣지 못했어요'
  const now = missed.length ? await listJournalFor(workspaceId, clientId, KAKAO_TODO).catch(() => []) : []
  let failed = 0
  for (const t of missed) {
    const landed = sameTodo(now, t)
    if (landed) {
      made.push(landed)
      todos += 1
    } else failed += 1
  }
  tries.delete(key)
  const when = input.next ? `${friendlyDate(input.next.date)}${splitNextTime(input.next.text).time ? ` ${splitNextTime(input.next.text).time}` : ''}` : ''
  const prev = before as ClientOpsRecord | null
  return {
    record,
    done: `카톡 대화를 적었어요${docs ? ` · 받을 서류 ${docs}가지` : ''}${keptNext ? ' · 다음 약속은 그사이 다른 곳에서 적은 것을 그대로 두었어요' : when ? ` · 다음 약속 ${when}` : ''}${todos ? ` · 할 일 ${todos}개` : ''}${failed ? ` · 할 일 ${failed}개는 넣지 못했어요 — 업무 일기에서 적어 주세요` : ''}`,
    undo: async () => {
      const back = prev ? await editClient(workspaceId, clientId, (latest) => undoAppt(latest, prev, record)) : record
      // 앞서 적어 둔 줄을 다시 쓴 것 · 그 뒤에 고친 약속은(이 창이 만든 그대로가 아니다) 거두지 않고 그렇다고 알린다
      let left = reused
      const keptAppt = !!prev && !!input.next && !keptNext && back.nextAction !== prev.nextAction
      for (const e of made) {
        try {
          const now = (await listJournalFor(workspaceId, clientId, e.serviceKey ?? undefined)).find((x) => x.id === e.id)
          if (!now) continue
          if (now.content !== e.content || now.completed !== e.completed) left = true
          else await deleteJournalEntry(now)
        } catch {
          left = true
        }
      }
      return { record: back, left, keptAppt }
    },
  }
}
