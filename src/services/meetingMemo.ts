/**
 * D-1016 미팅 준비 화면의 'n차 미팅 기록' — 적은 말에서 읽을 것 · 저장 한 길.
 *
 * 같은 미팅을 적는 곳이 둘인데 서로 다르게 읽었다. 약속 결과 창은 '직원 12명 · 재무제표 금요일까지 보내 주시기로 · 다음 주 수요일 10시 2차 미팅' 을
 * 업체 정보 · 요청한 서류 · 다음 약속으로 나눠 적는데, 여기 기록 칸은 하나도 읽지 않고
 *  - 다음 약속을 늘 '2차 미팅 준비 — 자료 받기: …' 로 채워, 이미 잡아 둔 2차 미팅까지 덮었고
 *  - 말한 적 없는 자료(주주명부 · 정관 · 계정별원장)를 '받기로 한 자료' 라고 적었고
 *  - '4대보험 명부' 를 법인보험에 관심 있는 것으로 켜 두었다.
 *
 * 그래서 읽기는 결과 창과 같은 함수로(`apptHeard` · `newPromisedDocs`), 저장은 그 순간 저장된 판 위에(`editClient`).
 * 규칙으로 읽는다(AI 아님) · 외부 발송 0 · 새 칸 0.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import type { TranscriptAnalysis } from './salesEngine'
import { APPT_DONE_KEY, apptDue, minutesNow } from './apptDue'
import { closesByMeeting } from './apptKind'
import { apptHeard, heardWords, numbersToWrite, replaceWords } from './apptResult'
import { splitNextTime } from './clientOpsNextAction'
import { isFirstCall } from './leftWords'
import { editClient } from './clientOpsService'
import { applyTalk, type TalkFound } from './homeAsk/talkApply'
import { createJournalEntry, listJournalFor } from './journalService'
import { datedPromises, newPromisedDocs, promisedDocs, withDatedPromises, withPromisedDocs, type PromisedDoc } from './promisedDocs'
import { awaitedNames, hasDocNamed } from './docRequests'
import { requestedDocsStatus } from './salesJourney'
import { analyzeTranscript, missingDocSlots, stageAfterMeeting, withDocSlots, withMeetingNote } from './salesMeeting'
import { canMoveStage, salesStageOf, withSalesStage } from './salesPipeline'
import { localDateOf } from '../lib/appClock'
import { generateId } from '../storage/localStore'

export interface MeetingRead {
  analysis: TranscriptAnalysis
  /** 보내 주시기로 한 서류(이미 받은 것 · 이미 부탁해 둔 것은 빼고) */
  promised: PromisedDoc[]
  /** 말하지 않았지만 다음 미팅 전에 흔히 부탁하는 자료(받은 것 · 보내 주시기로 한 것은 빼고) */
  asks: string[]
  /** 흔히 부탁하는 자료 가운데 이미 받은 것 */
  had: string[]
  /** 이미 부탁해 두고 기다리는 자료 — 또 부탁하지 않는다 */
  asked: string[]
  /** 그 가운데 언제까지 주시겠다고 새로 말한 것 */
  dated: PromisedDoc[]
  /** 업체 정보에 적을 것(아직 없는 것만) */
  heard: Pick<TalkFound, 'answers' | 'numbers'>
  words: string[]
  /** 서류에서 읽은 값 · 확인한 값과 다른 숫자('직원 수 12명 → 32명') — 끈 채 묻는다 */
  replaces: string[]
  /** 다음 약속 — 차수까지 들은 말이 먼저 · 이미 잡아 둔 약속이 있으면 그대로 · 없으면 null(부르는 쪽의 기본 글) */
  next: { text: string; date: string; from: 'said' | 'kept' } | null
  /** 잡아 둔 약속이 있는데 들은 말에도 다른 약속이 있다 — [들은 말의 약속으로] 로 바꿀 수 있게 */
  alt: { text: string; date: string } | null
}

const core = (s: string): string => s.replace(/\(.*?\)/g, '').replace(/최근|\d+\s*개년|[\s·]/g, '')
const sameDoc = (a: string, b: string): boolean => core(a) === core(b)

/**
 * 이미 잡아 둔 다음 약속 — 앞날(오늘이면 아직 시각 전)의 것은 무엇이든 덮지 않는다('제안서 보내기' 도). 방금 적는 바로 그 차수의 약속 · 상담 신청의 첫 연락만 아니다.
 */
function keptNext(record: ClientOpsRecord, roundNo: number, today: string, nowMin: number): { text: string; date: string } | null {
  const { nextAction: text, nextActionDueDate: date } = record
  if (!text.trim() || !date || date < today || apptDue(date, text, today, nowMin) || isFirstCall(text)) return null
  return Number(/([1-9])\s*차/.exec(text)?.[1] ?? 0) === roundNo ? null : { text, date }
}

/** 만난 날 — 적어 둔 그 차수의 약속이 지난 날이면 그날(어제 미팅을 오늘 적는다) · 아니면 오늘 */
export function metDay(record: ClientOpsRecord, roundNo: number, today: string): string {
  return closesByMeeting(record, roundNo, today) ? record.nextActionDueDate : today
}

export function readMeeting(text: string, record: ClientOpsRecord, roundNo: number, today: string, nowMin = minutesNow(new Date()), met = today): MeetingRead {
  const analysis = analyzeTranscript(text)
  const promised = newPromisedDocs(text, record, met, today)
  const received = requestedDocsStatus(record, analysis.nextDocs)
    .filter((d) => d.received || hasDocNamed(record, d.name, today))
    .map((d) => d.name)
  const rest = analysis.nextDocs.filter((d) => !received.includes(d.trim()) && !promised.some((p) => sameDoc(p.name, d)))
  const asked = awaitedNames(record, [...new Set([...promisedDocs(text), ...rest])])
  const f = apptHeard(text, record, today, met)
  const kept = keptNext(record, roundNo, today, nowMin)
  const heardNext = f.next ? { text: f.next.text, date: f.next.date } : null
  // '2차 미팅은 27일 그대로 하기로' — 잡아 둔 것과 같은 날 · 같은 약속이면 잡아 둔 글(시각까지)을 그대로 둔다
  const said = heardNext && kept && heardNext.date === kept.date && !splitNextTime(heardNext.text).time && splitNextTime(kept.text).base.includes(heardNext.text) ? null : heardNext
  // 차수를 말한 미팅('2차 미팅은 수요일로')은 그 말이 먼저 · 차수 없이 들은 약속은 잡아 둔 것을 덮지 않고 곁에
  const saidFirst = !!said && (!kept || /\d\s*차/.test(said.text))
  return {
    analysis,
    promised,
    asks: rest.filter((d) => !asked.includes(d)),
    had: received,
    asked,
    dated: datedPromises(text, record, met, today),
    heard: { answers: f.answers, numbers: f.numbers },
    words: heardWords(f),
    replaces: replaceWords(f),
    next: said && saidFirst ? { ...said, from: 'said' } : kept ? { ...kept, from: 'kept' } : null,
    alt: said && kept && !saidFirst && !(said.text === kept.text && said.date === kept.date) ? said : null,
  }
}

export interface MeetingInput {
  round: 1 | 2 | 3
  /** 4 · 5차처럼 3차를 넘는 실제 차수 */
  roundNo: number
  text: string
  /** 부탁할 자료 — 사람이 켜 둔 것(서류함에 칸이 없으면 만든다) */
  asks: string[]
  /** 말한 사정 · 숫자를 업체 정보에도 */
  heard: boolean
  /** 지금 적힌 값과 다른 숫자로 바꾸기 — 켰을 때만 */
  replace?: boolean
  /** 보내 주시기로 한 서류를 '요청한 서류' 에도 */
  docs: boolean
  /** 1차 미팅에서 확인한 관심사 — 정리할 때의 관심사(base)와 견줘 켠 것 · 끈 것만 고친다(그사이 다른 화면에서 더한 것은 그대로) */
  interests?: { base: string[]; picked: string[] }
  /** null = 이미 잡아 둔 약속 그대로(저장하는 순간의 약속을 덮지 않는다) */
  next: { text: string; date: string } | null
  /** 만난 날(비우면 오늘) */
  met?: string
  move: boolean
}

export interface MeetingPlan {
  next: ClientOpsRecord
  /** 이번에 '요청한 서류' 로 적은 것 */
  promised: string[]
}

const metOf = (input: MeetingInput, today: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(input.met ?? '') && (input.met as string) < today ? (input.met as string) : today)

/**
 * 같은 날 같은 차수에 같은 글 — 답을 못 받고 다시 누른 저장이다. 그 기록과 활동 한 줄을 빼고 지금 고른 대로 다시 적는다
 * (그냥 넘기면 다시 누르기 전에 고친 다음 약속 · 관심사 · 서류가 조용히 버려진다).
 */
function withoutSame(record: ClientOpsRecord, input: MeetingInput, met: string): ClientOpsRecord {
  const same = (record.sales?.meetings ?? []).filter((m) => m.round === input.round && m.text === input.text.trim() && localDateOf(m.at) === met)
  if (!same.length || !record.sales) return record
  const gone = new Set(same.map((m) => m.id))
  let drop = same.length
  return {
    ...record,
    sales: { ...record.sales, meetings: (record.sales.meetings ?? []).filter((m) => !gone.has(m.id)) },
    activity: record.activity.filter((a) => !(drop > 0 && a.kind === 'sales' && a.text.startsWith(`${input.roundNo}차 미팅 기록`) && drop-- > 0)),
  }
}

export function withMeetingRecord(saved: ClientOpsRecord, input: MeetingInput, ctx: { today: string; at: string; nowMin: number }): MeetingPlan {
  const { round, roundNo, text } = input
  const met = metOf(input, ctx.today)
  const record = withoutSame(saved, input, met)
  const again = record !== saved
  const read = readMeeting(text, record, roundNo, ctx.today, ctx.nowMin, met)
  const promised = input.docs ? read.promised : []
  // 다시 누른 저장이면 앞서 '요청한 서류' 로 적은 것도 이번에 적은 것이다(마무리 카드가 빠뜨리지 않게)
  const names = [...promised.map((d) => d.name), ...(again && input.docs ? promisedDocs(text).filter((n) => read.asked.includes(n)) : [])]
  let rec = applyTalk(record, { answers: input.heard ? read.heard.answers : [], numbers: numbersToWrite(read.heard, { heard: input.heard, replace: !!input.replace }), next: null }, ctx.at)
  const had = record.sales?.interests ?? []
  const picked = input.interests
  const interests = picked ? [...had.filter((i) => picked.picked.includes(i) || !picked.base.includes(i)), ...picked.picked.filter((i) => !had.includes(i))] : undefined
  rec = withMeetingNote(
    rec,
    {
      round,
      roundNo,
      text,
      analysis: { ...read.analysis, nextDocs: [...names, ...input.asks] },
      ...(input.next ? { nextAction: input.next.text, nextActionDueDate: input.next.date } : {}),
      ...(interests ? { interests } : {}),
    },
    ctx.at,
  )
  // 기록한 때가 아니라 만난 날로
  const [first, ...rest] = rec.sales?.meetings ?? []
  if (first && rec.sales && met !== ctx.today) rec = { ...rec, sales: { ...rec.sales, meetings: [{ ...first, at: `${met}T03:00:00.000Z` }, ...rest] } }
  // D-1007 다음 약속을 비우고 저장해도 방금 기록한 그 미팅이 'n일 지남' 으로 남지 않게(다른 차수의 약속은 그대로)
  if (!input.next?.text.trim() && closesByMeeting(record, roundNo, ctx.today, ctx.nowMin)) rec = { ...rec, nextAction: '', nextActionDueDate: '' }
  const slots = missingDocSlots(rec, [...names, ...input.asks])
  if (slots.length > 0) rec = withDocSlots(rec, slots)
  if (input.docs) rec = withDatedPromises(rec, read.dated, ctx.at)
  rec = withPromisedDocs(rec, promised, { id: generateId(), from: `${roundNo}차 미팅`, met, at: ctx.at })
  const to = stageAfterMeeting(round)
  if (input.move && canMoveStage(salesStageOf(record), to)) rec = withSalesStage(rec, to, ctx.at)
  return { next: rec, promised: [...new Set(names)] }
}

/**
 * 저장 — 그 순간 저장된 판 위에. 답을 못 받고 다시 눌러도 미팅 기록 · 요청한 서류가 한 벌이다.
 * 업무 일기에는 '했어요' 한 줄만(들은 말은 미팅 기록에) — '어제 누구 만났지 · 오늘 뭐 했지' 가 이 미팅을 빠뜨리지 않게. 못 적어도 미팅 기록은 남는다.
 */
export async function saveMeetingRecord(a: { workspaceId: string | null; userId: string | null; clientId: string; input: MeetingInput; today: string; now?: Date }): Promise<{ record: ClientOpsRecord; promised: string[] }> {
  const now = a.now ?? new Date()
  const met = metOf(a.input, a.today)
  let promised: string[] = []
  const record = await editClient(a.workspaceId, a.clientId, (fresh) => {
    const plan = withMeetingRecord(fresh, a.input, { today: a.today, at: now.toISOString(), nowMin: minutesNow(now) })
    promised = plan.promised
    return plan.next
  })
  try {
    // 약속 결과 창에서 이미 '했어요' 로 적은 날이면 한 줄 더 만들지 않는다
    const had = (await listJournalFor(a.workspaceId, a.clientId, APPT_DONE_KEY)).some((e) => e.entryDate === met && e.entryType === 'note')
    if (!had)
      await createJournalEntry(a.workspaceId, a.userId, {
        entryType: 'note',
        entryDate: met,
        content: `${a.input.roundNo}차 미팅 — 했어요\n들은 말은 미팅 기록에 적었어요`,
        clientId: a.clientId,
        serviceKey: APPT_DONE_KEY,
      })
  } catch {
    /* 미팅 기록은 이미 남았다 */
  }
  return { record, promised }
}
