/**
 * D-1007 약속 결과 남기기 — 지난 '다음 약속'(미팅 · 방문 · 통화)을 그 자리에서 한 번에 닫는다.
 *
 * 예전에는 지난 약속이 'n일 지남' 으로만 남았다. 다녀온 뒤 메모는 업무 일기에, 다음 약속은 업체 화면에서, 영업 단계는 보드에서
 * 따로 고쳐야 했고, 하나라도 빼먹으면 이미 다녀온 약속이 오늘 화면에 계속 밀린 것으로 보였다.
 *
 *  - 했어요: 들은 말 · 업체 사정 · 숫자 · 다음 약속 · 영업 단계를 저장 한 번에
 *  - 옮겼어요(날짜가 바뀜): 날짜 · 시각만 옮긴다  · 취소됐어요: 약속을 비운다(까닭 · 다시 잡을 날은 선택)
 *  - 안 받으셨어요 · 못 만났어요(D-1027): 못 닿은 것만 적고 다시 걸 날로 — 통화했다고 · 약속을 옮겼다고 적지 않는다
 *  - 들은 말은 한 곳에만 — 계약 전 업체의 차수 미팅이면 미팅 기록(다음 미팅 준비가 읽는 곳) · 그 밖에는 내 업무 일기(나만 봄)
 *  - 저장 직전에 새로 읽어 그 약속이 그대로일 때만 저장한다(다른 기기에서 먼저 고친 약속을 덮지 않게)
 *  - 이 창의 앞 저장이 끝난 뒤에 읽고, 읽고 쓰는 사이 다른 기기가 고쳤으면 다시 읽어 다시 맞춘다(업체 기록의 editClient)
 *  - 되돌리면 이 저장이 바꾼 칸만 — 그 사이 다른 데서 고친 칸은 그대로 둔다
 * 새 칸 · 새 표 0 · 규칙 계산(AI 아님) · 외부 발송 0. 말하지 않은 결과를 지어내지 않는다(반응 · 받을 자료를 단정하지 않는다).
 */
import { talkWord } from './hirePlanShape'
import type { ClientOpsRecord, DocRequest, SalesStage } from '../types/clientOps'
import { SALES_STAGE_LABEL, contractStageOf } from '../types/clientOps'
import type { JournalEntry, JournalEntryType } from '../types/bridge'
import { apptName, isCallAppt, isMeetingAppt } from './apptKind'
import { withActivity } from './clientOpsActivity'
import { APPT_DONE_KEY, tidyTime } from './apptDue'
import { friendlyDate, joinNextTime, splitNextTime, withNextAction } from './clientOpsNextAction'
import { mergeClientEdits } from './clientMerge'
import { editClient } from './clientOpsService'
import { applyTalk, talkFound, type TalkFound } from './homeAsk/talkApply'
import { talkNext } from './homeAsk/talkAppt'
import { datedPromises, newPromisedDocs, withDatedPromises, withPromisedDocs } from './promisedDocs'
import { answerLost } from './insertOnce'
import { createJournalEntry, deleteJournalEntry, listJournalFor, updateJournalEntry } from './journalService'
import { analyzeTranscript, liveRoundOf, stageAfterMeeting, withMeetingNote } from './salesMeeting'
import { canMoveStage, closingRoundOf, salesStageOf, withSalesStage } from './salesPipeline'
import { MISS_CALL_LOG, MISS_MEET_LOG, lastMissId, missKindOf, missNextText, missesOf, retryDefault } from './missed'
import { journalTouch, talkedOn, type ContactTouch } from './recontact'
import { localDateOf } from '../lib/appClock'
import { josa, quoted } from '../lib/josa'
import { generateId } from '../storage/localStore'

export type ApptOutcome = 'done' | 'missed' | 'moved' | 'canceled'
/** 고를 수 있는 것 — '못 만났어요' 는 통화 · 만남 약속에만(혼자 하는 일에는 없다) */
export const apptOutcomes = (text: string, call = false): readonly ApptOutcome[] => (call ? ['done', 'missed'] : missKindOf(apptName(text)) ? ['done', 'missed', 'moved', 'canceled'] : ['done', 'moved', 'canceled'])
export const apptOutcomeLabel = (o: ApptOutcome, text: string): string =>
  o === 'missed' ? (missKindOf(apptName(text)) === 'meet' ? '못 만났어요' : '안 받으셨어요') : { done: '했어요', moved: '옮겼어요', canceled: '취소됐어요' }[o]

/** 창이 본 약속 — 저장할 때 그대로인지 다시 본다 */
export interface ApptRef {
  text: string
  date: string
  /** 창을 연 때 가장 최근의 '못 닿음' 줄 — 저장하려는데 새 줄이 있으면 이미 적힌 것이다(답만 못 받고 다시 누름 · 다른 기기) */
  missId?: string
  /** D-1136 약속에 없던 통화 — 전화 단추를 누른 때(ISO). 적어 둔 앞날 약속은 건드리지 않는다 */
  call?: string
  /** 그 통화 창을 연 때 적혀 있던 다음 약속 — 저장할 때 달라졌으면 덮지 않는다 */
  keep?: { text: string; date: string }
}
/** D-1136 약속 없이 건 전화의 이름 */
export const CALL_NAME = '통화'
export const apptOf = (r: Pick<ClientOpsRecord, 'nextAction' | 'nextActionDueDate'>): ApptRef => ({ text: r.nextAction, date: r.nextActionDueDate })

const YMD = /^\d{4}-\d{2}-\d{2}$/
export const apptMd = (d: string): string => (YMD.test(d) ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '')

/* ------------------------------------------------------------------ */
/* 영업 단계 — 미팅 준비 화면의 기록 칸과 같은 규칙                          */
/* ------------------------------------------------------------------ */

export interface ApptStage {
  round: 1 | 2 | 3
  /** 4 · 5차처럼 3차를 넘는 실제 차수(그때만) */
  roundNo?: number
  to: SalesStage
  label: string
  /** 더 앞으로 옮길 수 있나(이미 그 단계거나 지났으면 false) */
  canMove: boolean
  /** 차수를 아는 미팅인가 — 약속 글에 'n차' 가 있거나 '1차 미팅 예정' 칸에 있던 업체 */
  sure: boolean
}

/** 계약 전 업체의 미팅이면 몇 차인지 · 옮길 단계 — 아니면 null(계약한 업체의 방문 · 혼자 하는 일) */
export function apptStageOf(record: ClientOpsRecord, text: string): ApptStage | null {
  if (contractStageOf(record.status) !== 'pre') return null
  const stage = salesStageOf(record)
  if (stage === 'contracted' || stage === 'hold' || stage === 'lost') return null
  const name = apptName(text)
  if (!isMeetingAppt(name)) return null
  const n = Number(/([1-5])\s*차/.exec(name)?.[1] ?? 0)
  const round = (n ? Math.min(3, n) : liveRoundOf(record)) as 1 | 2 | 3
  const to = stageAfterMeeting(round)
  return {
    round,
    ...(n > 3 ? { roundNo: n } : {}),
    to,
    label: to === 'closing' ? `${closingRoundOf(record)}차 클로징` : SALES_STAGE_LABEL[to],
    canMove: canMoveStage(stage, to),
    sure: n > 0 || stage === 'm1sched',
  }
}

/* ------------------------------------------------------------------ */
/* 들은 말에서 읽는 것                                                      */
/* ------------------------------------------------------------------ */

/** 들은 말에서 읽은 업체 사정 · 숫자(이미 적힌 같은 값은 빼고) · 다음 약속(오늘 뒤 · 반년 안만 — 다녀온 날 이야기를 다음 약속으로 읽지 않게). met: 만난 날 */
export function apptHeard(memo: string, record: ClientOpsRecord, today: string, met = today): TalkFound {
  const found = talkFound(memo, { ...record, nextAction: '', nextActionDueDate: '' }, today)
  const next = talkNext(memo, today, met)
  const near = next && next.date > today && next.date <= addDays(today, 183) ? next : null
  const at = near ? splitNextTime(near.text) : null
  return { answers: found.answers, numbers: found.numbers, next: near && at ? { ...near, text: joinNextTime(at.base, tidyTime(at.time)) } : null }
}
const numberWord = (n: TalkFound['numbers'][number]): string => `${n.asOf ? `${n.asOf}년 ` : ''}${n.label} ${n.was ? `${n.was} → ` : ''}${n.display}`
/** 새로 적을 것 — 서류에서 읽은 값 · 확인한 값을 바꾸는 숫자는 replaceWords 로 따로 묻는다 */
export const heardWords = (f: Pick<TalkFound, 'answers' | 'numbers'>): string[] => [
  ...f.numbers.filter((n) => !n.ask).map(numberWord),
  ...f.answers.map((a) => `${a.label} ${talkWord(a)}`),
]

/** D-1016 서류에서 읽은 값 · 확인한 값을 바꾸는 숫자 — '직원 수 12명 → 32명' */
export const replaceWords = (f: Pick<TalkFound, 'numbers'>): string[] => f.numbers.filter((n) => n.ask).map(numberWord)
/** 켜 둔 대로 적을 숫자 */
export const numbersToWrite = (f: Pick<TalkFound, 'numbers'>, on: { heard: boolean; replace: boolean }): TalkFound['numbers'] => f.numbers.filter((n) => (n.ask ? on.replace : on.heard))

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/* ------------------------------------------------------------------ */
/* 기록 만들기(순수) · 저장                                                 */
/* ------------------------------------------------------------------ */

export interface ApptInput {
  outcome: ApptOutcome
  /** 들은 말(했어요) · 까닭(바뀜 · 취소) — 비어도 된다 */
  memo: string
  /** 실제로 한 날(했어요 — 비우면 약속한 날) */
  doneOn?: string
  /** 다음 약속(했어요 · 취소 — 없으면 null) · 바뀐 날(옮겼어요 — 꼭) · 다시 걸 날(못 만났어요 — 글은 저절로) */
  next: { text: string; date: string } | null
  /** 들은 말에서 읽은 사정 · 숫자를 업체 정보에도 적기 */
  heard: boolean
  /** D-1016 서류에서 읽은 값 · 확인한 값을 들은 숫자로 바꾸기(직원 수 12명 → 32명) — 사람이 켰을 때만 */
  replace?: boolean
  /** 영업 단계 옮기기(계약 전 업체의 미팅) */
  move: boolean
  /** 잠재 고객의 다음 약속이 '1차 미팅' 이면 '1차 미팅 예정' 으로 */
  toM1?: boolean
  /** D-1009 보내 주시기로 한 서류를 '요청한 서류' 에도 적기 */
  docs?: boolean
  /** D-1136 적어 둔 앞날의 통화 약속이 바로 이 통화였다 — 그 약속은 한 것으로 비운다 */
  wasIt?: boolean
  /** D-1134 약속 이름으로는 이 고객과 만난 것인지 모르지만 드릴 글을 보겠다(저장하는 값 아님) */
  letter?: boolean
}

export interface ApptPlan {
  next: ClientOpsRecord
  /** 업무 일기 한 줄 — 했어요일 때만 */
  journal: { entryType: JournalEntryType; content: string; entryDate: string } | null
  /** 알림 띠 한 마디 */
  done: string
}

const oneLine = (s: string, max: number): string => s.replace(/\s+/g, ' ').trim().slice(0, max)

export function withApptResult(record: ClientOpsRecord, input: ApptInput, ctx: { today: string; at: string; /** D-1136 약속 없이 건 전화 */ call?: string; /** 업무 일기까지 본 마지막 이야기 — 못 닿은 횟수를 그 뒤부터 센다 */ touch?: ContactTouch }): ApptPlan {
  // D-1136 약속 없이 건 전화 — 이름은 '통화', 적어 둔 다음 약속은 새로 정할 때만 바뀐다
  const loose = !!ctx.call
  // 전화를 누른 날로 적는다 — 밤 11시 50분 통화를 자정 뒤에 적어도 어제 통화다
  const callDay = loose ? localDateOf(ctx.call as string) : ''
  const { text, date } = loose ? { text: CALL_NAME, date: callDay && callDay <= ctx.today ? callDay : ctx.today } : apptOf(record)
  const kept = loose && !input.wasIt && !!(record.nextAction.trim() || record.nextActionDueDate)
  const name = apptName(text)
  const day = apptMd(date)
  const memo = input.memo.trim()
  const next = input.next && (input.next.text.trim() || YMD.test(input.next.date)) ? { text: input.next.text.trim() || name, date: YMD.test(input.next.date) ? input.next.date : '' } : null
  const when = next?.date ? `${friendlyDate(next.date)}${splitNextTime(next.text).time ? ` ${splitNextTime(next.text).time}` : ''}` : ''

  if (input.outcome === 'moved') {
    const to = next ?? { text, date }
    const rec = withActivity({ ...record, nextAction: to.text, nextActionDueDate: to.date }, 'profile', `약속 옮김 · ${name} ${day ? `${day} → ` : ''}${when}${memo ? ` · ${oneLine(memo, 80)}` : ''}`, null, ctx.at)
    return { next: rec, journal: null, done: `${quoted(name, '을/를')} ${josa(when, '으로/로')} 옮겼어요` }
  }

  // D-1027 못 닿았다 — 활동 기록 한 줄과 다시 걸 날만. 업무 일기 · 미팅 기록 · 영업 단계는 그대로(통화한 것으로 세지 않게)
  if (input.outcome === 'missed') {
    const kind = missKindOf(name) ?? 'call'
    const since = talkedOn(record, ctx.touch)
    const nth = missesOf(record, since, kind).n + 1
    if (kept && !next) {
      const rec = withActivity(record, 'profile', `${MISS_CALL_LOG} · ${name} — 안 받으심${nth > 1 ? ` · ${nth}번째` : ''}${memo ? ` · ${oneLine(memo, 80)}` : ''}`, null, ctx.at)
      return { next: rec, journal: null, done: '안 받으신 것으로 적었어요 · 다음 약속은 그대로예요' }
    }
    const to = { text: joinNextTime(loose ? '다시 전화' : missNextText(name, kind), splitNextTime(next?.text ?? '').time), date: next?.date || retryDefault(ctx.today, missesOf(record, since).n) }
    const again = `${friendlyDate(to.date)}${splitNextTime(to.text).time ? ` ${splitNextTime(to.text).time}` : ''}`
    const what = kind === 'meet' ? `${MISS_MEET_LOG} · ${day ? `${day} ` : ''}${name}` : `${MISS_CALL_LOG} · ${name} — 안 받으심`
    const rec = withActivity({ ...record, nextAction: to.text, nextActionDueDate: to.date }, 'profile', `${what}${nth > 1 ? ` · ${nth}번째` : ''}${memo ? ` · ${oneLine(memo, 80)}` : ''} · 다시 걸 날 ${again}`, null, ctx.at)
    return { next: rec, journal: null, done: `${kind === 'meet' ? '못 만난' : '안 받으신'} 것으로 적었어요 · ${again}에 다시 전화` }
  }

  const cleared: ClientOpsRecord = loose && !input.wasIt ? record : { ...record, nextAction: '', nextActionDueDate: '' }
  const withNext = (r: ClientOpsRecord): ClientOpsRecord => (next ? withNextAction(r, next.text, next.date, { at: ctx.at, moveToM1: input.toM1 === true }) : r)
  const nextWord = next ? ` · 다음 약속 ${when || next.text}` : ''

  if (input.outcome === 'canceled') {
    const rec = withNext(withActivity(cleared, 'profile', `약속 취소 · ${day ? `${day} ` : ''}${name}${memo ? ` · ${oneLine(memo, 80)}` : ''}`, null, ctx.at))
    return { next: rec, journal: null, done: `${quoted(name, '을/를')} 취소로 적었어요${nextWord}` }
  }

  // 했어요 — 언제 했는지는 약속한 날(사람이 다른 날을 고르면 그날 · 앞날은 아니다)
  const met = YMD.test(input.doneOn ?? '') && (input.doneOn as string) <= ctx.today ? (input.doneOn as string) : YMD.test(date) && date <= ctx.today ? date : ctx.today
  const stage = apptStageOf(record, text)
  const moving = !!stage && stage.canMove && input.move
  // 차수를 아는 미팅이거나 단계를 옮기면 미팅 기록에 — 다음 미팅 준비 · 앞 미팅에서 적은 것이 이 기록을 읽는다
  const noted = !!stage && (stage.sure || moving)
  let rec = cleared
  if (memo) {
    const f = apptHeard(memo, cleared, ctx.today, met)
    rec = applyTalk(rec, { answers: input.heard ? f.answers : [], numbers: numbersToWrite(f, { heard: input.heard, replace: !!input.replace }), next: null }, ctx.at)
  }
  if (noted && stage) {
    const a = memo ? analyzeTranscript(memo) : null
    // 받을 자료는 사람이 고른 것이 아니라 비운다(규칙이 늘 같은 네 가지를 내놓는다 — '받기로 한 자료' 로 보이지 않게)
    rec = withMeetingNote(
      rec,
      { round: stage.round, roundNo: stage.roundNo, name, text: memo, analysis: { reaction: a?.reaction ?? '', issues: a?.issues ?? [], hesitant: a?.hesitant ?? [], nextDocs: [] } as unknown as ReturnType<typeof analyzeTranscript> },
      ctx.at,
    )
    // 기록한 때가 아니라 만난 날로
    const [first, ...rest] = rec.sales?.meetings ?? []
    if (first && rec.sales && met !== ctx.today) rec = { ...rec, sales: { ...rec.sales, meetings: [{ ...first, at: `${met}T03:00:00.000Z` }, ...rest] } }
  } else rec = withActivity(rec, 'appt', `약속 · ${apptMd(met)} ${name} — 했어요`, null, ctx.at)
  if (moving && stage) rec = withSalesStage(rec, stage.to, ctx.at)
  const docs = input.docs && memo ? newPromisedDocs(memo, record, met, ctx.today) : []
  if (input.docs && memo) rec = withDatedPromises(rec, datedPromises(memo, record, met, ctx.today), ctx.at)
  rec = withPromisedDocs(rec, docs, { id: generateId(), from: name, met, at: ctx.at })
  rec = withNext(rec)
  return {
    next: rec,
    journal: { entryType: isCallAppt(name) ? 'call' : 'note', content: `${name} — 했어요${memo ? `\n${noted ? '들은 말은 미팅 기록에 적었어요' : memo}` : ''}`, entryDate: met },
    done: `${quoted(name, '을/를')} 했다고 적었어요${moving && stage ? ` · 영업 단계 ${stage.label}` : ''}${docs.length ? ` · 받을 서류 ${docs.length}가지` : ''}${nextWord}`,
  }
}

/**
 * 이 저장이 날을 달리해 나눈 요청('정관은 2월 말에')을 다시 한 줄로 — 그 사이 [받았어요] 로 체크한 것은 체크한 채로.
 * (서류 줄에는 id 가 없어 그냥 합치면 옮겨 간 서류가 사라지거나 두 줄이 됐다) 그 사이 처음 요청을 끝냈거나 지웠으면 나뉜 줄을 그대로 둔다.
 */
function rejoinSplit(merged: readonly DocRequest[], prev: readonly DocRequest[], saved: readonly DocRequest[], latest: readonly DocRequest[]): DocRequest[] {
  let out = [...merged]
  const had = new Set(prev.map((r) => r.id))
  for (const p of prev) {
    const kept = saved.find((r) => r.id === p.id)
    if (!kept || kept.items.length === p.items.length) continue
    const labels = new Set(p.items.map((it) => it.label))
    const parts = saved.filter((r) => !had.has(r.id) && r.sentAtIso === p.sentAtIso && r.title === p.title && r.items.every((it) => labels.has(it.label))).map((r) => r.id)
    const now = latest.find((r) => r.id === p.id)
    if (!now || now.closedAt) {
      // 처음 요청을 이미 끝냈다 — 옮겨 간 서류를 기다리는 줄이 사라지지 않게 그대로
      out = [...out.filter((r) => !parts.includes(r.id)), ...latest.filter((r) => parts.includes(r.id))]
      continue
    }
    const seen = [now, ...latest.filter((r) => parts.includes(r.id))].flatMap((r) => r.items)
    out = out.filter((r) => !parts.includes(r.id)).map((r) => (r.id === p.id ? { ...r, items: p.items.map((it) => seen.find((x) => x.label === it.label) ?? it) } : r))
  }
  return out
}

/**
 * 이 저장이 바꾼 것만 되돌린다 — 저장 전(prev) · 이 저장이 만든 것(saved) · 지금(latest)을 업체 합치기와 같은 규칙으로 견준다.
 * 그 뒤에 다른 데서 고친 칸은 그대로 · 더한 줄(미팅 기록 · 활동 기록)은 그 줄만 뺀다 · 약속 글과 날짜는 한 짝(하나라도 고쳤으면 둘 다 그대로).
 */
export function undoAppt(latest: ClientOpsRecord, prev: ClientOpsRecord, saved: ClientOpsRecord): ClientOpsRecord {
  // 처음 생긴 칸(요청한 서류 · 들은 답)은 '비어 있던 것' 으로 놓고 견준다 — 없던 칸이라고 두면 그 뒤 더한 줄과 섞여 되돌려지지 않는다
  const before = { ...prev, docRequests: prev.docRequests ?? [], decided: prev.decided ?? {} }
  const { merged } = mergeClientEdits(saved, before, latest)
  merged.docRequests = rejoinSplit(merged.docRequests ?? [], prev.docRequests ?? [], saved.docRequests ?? [], latest.docRequests ?? [])
  const same = latest.nextAction === saved.nextAction && latest.nextActionDueDate === saved.nextActionDueDate
  return { ...merged, nextAction: same ? prev.nextAction : latest.nextAction, nextActionDueDate: same ? prev.nextActionDueDate : latest.nextActionDueDate }
}

/** 되돌린 결과 — journalLeft: 업체 기록은 돌아왔는데 업무 일기의 '했어요' 줄은 못 지움 */
export interface ApptUndone {
  record: ClientOpsRecord
  journalLeft: boolean
}

export type ApptSaved =
  | { kind: 'saved'; record: ClientOpsRecord; done: string; undo: () => Promise<ApptUndone> }
  /** 그 사이 약속이 바뀜(다른 기기 · 다른 창) — 저장하지 않았다 */
  | { kind: 'changed'; record: ClientOpsRecord }
  /** 못 닿은 것이 이미 적혀 있다 — 또 적지 않았다(횟수가 두 번 늘지 않게) */
  | { kind: 'already'; record: ClientOpsRecord; done: string }

/** 같은 통화를 두 번 적지 않게 — '안 받으심' 을 적은 뒤 앞 통화에서 적던 말을 이어 적는 것은 다른 줄이다 */
const callLine = (outcome: ApptInput['outcome']): RegExp => new RegExp(outcome === 'missed' ? `^${MISS_CALL_LOG} · ${CALL_NAME} ` : `^약속 · \\S+ ${CALL_NAME} — 했어요`)

/** 업체마다 한 번에 하나씩 — 빠르게 두 번 눌러도 둘째는 '바뀜' 으로 읽혀 두 줄이 되지 않는다 */
const lanes = new Map<string, Promise<unknown>>()

export function saveApptResult(a: {
  workspaceId: string | null
  userId: string | null
  clientId: string
  seen: ApptRef
  input: ApptInput
  today: string
  at: string
}): Promise<ApptSaved> {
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

/** D-1025 업체 기록 저장의 답을 못 받아 남겨 둔 일기 줄 — 들어갔는지 모르니 거두지 않고, 다시 저장하면 그 줄을 쓴다 */
const leftEntries = new Map<string, string>()

async function saveNow(a: Parameters<typeof saveApptResult>[0]): Promise<ApptSaved> {
  const leftKey = `${a.clientId}|${a.seen.call ?? `${a.seen.date}|${a.seen.text}`}`
  let plan: ApptPlan | null = null
  let prev: ClientOpsRecord | null = null
  let entry: JournalEntry | null = null
  let made = false
  const dropEntry = async () => {
    if (made && entry) await deleteJournalEntry(entry).catch(() => undefined)
    made = false
    entry = null
  }
  let record: ClientOpsRecord
  let already = false
  // 그 사이 업무 일기에 적힌 통화가 있으면 못 닿은 횟수는 그 뒤부터(못 읽으면 업체 기록만으로 센다)
  const touch = a.input.outcome === 'missed' ? await listJournalFor(a.workspaceId, a.clientId).then((rows) => journalTouch(rows, a.today).get(a.clientId), () => undefined) : undefined
  try {
    record = await editClient(a.workspaceId, a.clientId, async (fresh) => {
      if (a.input.outcome === 'missed' && a.seen.missId !== undefined && lastMissId(fresh) !== a.seen.missId && lastMissId(fresh)) {
        already = true
        plan = null
        return null
      }
      // D-1136 이 통화를 이미 적었다(답만 못 받고 다시 누름) — 전화 단추를 누른 때가 그 줄의 때다
      if (a.seen.call && (fresh.activity ?? []).some((x) => x.at === a.seen.call && callLine(a.input.outcome).test(x.text))) {
        already = true
        plan = null
        return null
      }
      if (!a.seen.call && (fresh.nextAction !== a.seen.text || fresh.nextActionDueDate !== a.seen.date)) {
        plan = null
        return null
      }
      let input = a.input
      // D-1136 창을 연 뒤에 다음 약속이 새로 생기거나 바뀌었다 — 저절로 넣는 '다시 전화' 가 그 약속을 덮지 않게 하고, 사람이 정한 날이면 묻는다
      const keep = a.seen.keep
      if (a.seen.call && keep && (fresh.nextAction !== keep.text || fresh.nextActionDueDate !== keep.date)) {
        if (input.outcome === 'missed' && (fresh.nextAction.trim() || fresh.nextActionDueDate)) input = { ...input, next: null }
        else if (input.next || input.wasIt) {
          plan = null
          return null
        }
      }
      prev = fresh
      const p = withApptResult(fresh, input, { today: a.today, at: a.seen.call || a.at, touch, call: a.seen.call })
      plan = p
      // 업무 일기 먼저 — 업체 기록을 먼저 고치면, 일기가 실패했을 때 약속이 이미 비어 있어 들은 말을 다시 남길 길이 없다
      if (p.journal && !entry) {
        const j = p.journal
        const rows = await listJournalFor(a.workspaceId, a.clientId, APPT_DONE_KEY)
        const left = rows.find((e) => e.id === leftEntries.get(leftKey)) ?? null
        if (left) {
          entry = left.content === j.content && left.entryDate === j.entryDate ? left : await updateJournalEntry(left, { content: j.content, entryDate: j.entryDate })
          made = true
        } else entry = rows.find((e) => e.entryDate === j.entryDate && e.content === j.content) ?? null
        if (!entry) {
          entry = await createJournalEntry(a.workspaceId, a.userId, { ...j, clientId: a.clientId, serviceKey: APPT_DONE_KEY })
          made = true
        }
      }
      return p.next
    })
  } catch (cause) {
    // 답만 못 받았으면 업체 기록은 고쳐졌을 수 있다 — 일기를 거두면 들은 말만 사라진다
    const kept = entry as JournalEntry | null
    if (made && kept && answerLost(cause)) leftEntries.set(leftKey, kept.id)
    // 업체 기록을 못 고쳤으면 방금 넣은 일기도 거둔다(약속은 남았는데 '했어요' 만 남지 않게)
    else await dropEntry()
    throw cause
  }
  leftEntries.delete(leftKey)
  const done = plan as ApptPlan | null
  const before = prev as ClientOpsRecord | null
  if (already && a.seen.call) return { kind: 'already', record, done: '이미 적어 둔 통화예요' }
  if (already) return { kind: 'already', record, done: `이미 적어 두었어요 — ${apptName(record.nextAction)} ${apptMd(record.nextActionDueDate)}` }
  if (!done || !before) {
    await dropEntry()
    return { kind: 'changed', record }
  }
  return {
    kind: 'saved',
    record,
    done: done.done,
    undo: async () => {
      const back = await editClient(a.workspaceId, a.clientId, (latest) => undoAppt(latest, before, record))
      let journalLeft = false
      if (made && entry) {
        const mine: JournalEntry = entry
        try {
          // 그 사이 사람이 그 일기 줄을 고쳤으면 지우지 않는다
          const kept = (await listJournalFor(a.workspaceId, a.clientId, APPT_DONE_KEY)).find((e) => e.id === mine.id)
          if (kept && kept.content !== mine.content) journalLeft = true
          else if (kept) await deleteJournalEntry(kept)
        } catch {
          journalLeft = true
        }
      }
      return { record: back, journalLeft }
    },
  }
}

export { APPT_DONE_KEY, apptName }
