/**
 * D-1112 계약한 고객을 만나기 전 한 장 — 여쭐 것 · 만나기 전에 끝낼 일 · 지난 만남 뒤 한 일 · 지난번 이야기 · 나만 볼 돈 이야기.
 *
 * 예전 미팅 준비는 계약한 고객에게도 '몇 차 미팅에서 클로징하나요? · 2차 미팅 전에 제안서를 만들어 두세요' 라고만 했다.
 * 정작 대표님이 물으실 '그동안 뭐 했어요?' 와 우리가 여쭐 '그 서류는요?' 는 업무 일기 · 서류함 · 수금 탭에 흩어져 있었다.
 *
 *  - 새로 세지 않는다 — 한 일은 이번 달 한 일 알리기(`monthNews`), 서류는 요청한 서류(`docRequests`), 계획은 들은 말(`heardNeeds`), 돈은 수금 탭(`feeStatus`)이 읽는 그대로.
 *  - 화면에만 보인다. 여쭐 말은 그대로 읽어도 되는 말로, 돈 · 적어 둔 이야기는 '나만 보기' 로 가른다(복사 글에 넣지 않는다).
 *  - 모르는 것을 지어내지 않는다 — 적어 둔 것이 없으면 그 칸이 없다.
 * 규칙 글이다(AI 아님).
 */
import { contractStageOf, type ClientOpsRecord, type ServiceKey } from '../types/clientOps'
import type { JournalEntry } from '../types/bridge'
import { serviceFullName } from '../content/clientOpsCatalog'
import { localDateOf } from '../lib/appClock'
import { josa } from '../lib/josa'
import { APPT_DONE_KEY } from './apptDue'
import { isMeetingAppt } from './apptKind'
import { addDaysLocal } from './clientOpsNextAction'
import { contactRead } from './contactLine'
import { renewalEndText, renewalState } from './contractRenewal'
import { employeeCountOf } from '../tools/shared/clientPrefill'
import { readFact } from './customerFacts'
import { dueMd, openRequests, requestProgress } from './docRequests'
import { feeSayName } from './feeParts'
import { doneClaimsOf, feeStateOf, fundingFactsOf, quietMonth } from './feeStatus'
import { expertTo, handedState, openHanded, quietDays } from './handed'
import { heardFollow } from './heardNeeds'
import { lastMetOn, metOf, metThem } from './metDays'
import { buildMonthNews, NOW_YM } from './monthNews'
import { wonShortText } from './outbound'
import { offerFeeText } from './offerSheet'
import { GRANT_FOLLOW_KEY, OFFER_FOLLOW_KEY, PITCH_FOLLOW_KEY, isReplyTodo } from './pitchState'
import { leftOptions, optionNoKey } from './salesContract'
import { EMPTY_SUBSIDY, type SubsidyBook } from './subsidyIncome'
import { waitingUploads } from './uploadWaiting'
import { yearDocsOf } from './yearDocs'
import { goalAsk, goalAskKey } from './yearGoals'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const dayOf = (v: string | null | undefined): string => (!v ? '' : DAY.test(v) ? v : localDateOf(v))
const gap = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
const plainDoc = (label: string): string => label.replace(/\s*\(\d+\)$/, '').trim()
const nameList = (names: readonly string[], max = 3): string => (names.length > max ? `${names.slice(0, max).join(' · ')} 외 ${names.length - max}가지` : names.join(' · '))

/** 이보다 오래된 만남부터의 일은 '지난 만남 뒤' 로 세지 않는다 */
const MET_BACK_DAYS = 180
/** 직원 수를 이만큼 지나면 다시 여쭌다 */
export const STAFF_STALE_DAYS = 90
/** 다가오는 받을 돈 — 이만큼 안이면 만난 김에 */
const PAY_AHEAD_DAYS = 14
/** 계약이 이만큼 안에 끝나면 재계약 이야기 */
const RENEW_AHEAD_DAYS = 60

/** 미팅 준비가 '계약한 고객' 화면을 여는 업체인가 */
export const isCareMeeting = (r: Pick<ClientOpsRecord, 'status'>): boolean => contractStageOf(r.status) === 'signed'

export interface CareTalk {
  on: string
  /** '통화' · '1차 미팅' · '정책자금 서류 확인 미팅' */
  what: string
  text: string
  met: boolean
}

export type CareAskKind = 'doc' | 'reply' | 'pitch' | 'plan' | 'option' | 'number' | 'year' | 'goal'
export interface CareAsk {
  id: string
  kind: CareAskKind
  /** 만나서 그대로 읽을 말 */
  say: string
  /** 나만 볼 덧붙임 */
  note: string
  /** kind = option · goal — [더 여쭙지 않기] 를 누르면 적을 답의 열쇠 */
  off?: string[]
  /** 들은 것을 적을 창(업체 화면 주소 값) */
  open?: string
  openLabel?: string
  offLabel?: string
}

export interface CareTodo {
  id: string
  text: string
  due: string
  late: boolean
}

export interface CareMoney {
  id: string
  text: string
  /** 갈 곳 — 수금 탭 · 재계약 제안서 */
  path: string
}

export interface MeetCare {
  /** 지난번에 만난 날(없으면 '') — 그 뒤 한 일을 센다 */
  metOn: string
  talks: CareTalk[]
  did: string[]
  /** 내가 끝낸 할 일처럼 고객이 볼 글이 아닌 것 */
  didInner: string[]
  doing: string[]
  next: string[]
  /** 업무에 적어 둔 내 다음 할 일처럼 고객이 볼 글이 아닌 것 */
  nextInner: string[]
  asks: CareAsk[]
  todos: CareTodo[]
  /** D-1120 전문가에게 넘기고 기다리는 일 — 만나기 전에 어디까지 됐는지 여쭤본다 */
  handed: { id: string; text: string; state: string; quiet: boolean }[]
  money: CareMoney[]
  /** 고객이 올려서 아직 안 넣은 서류 수 */
  uploads: number
}

const withThem = (e: JournalEntry): boolean => {
  const met = metOf(e)
  return !!met && metThem(met.name)
}

/** 이 업체와 이야기한 것 — 새것부터. 못 닿은 것 · 앞으로 할 일은 아니다 */
export function careTalks(record: ClientOpsRecord, journal: readonly JournalEntry[], today: string): CareTalk[] {
  const out: CareTalk[] = []
  for (const m of record.sales?.meetings ?? []) out.push({ on: dayOf(m.at), what: `${m.roundNo ?? m.round}차 미팅`, text: m.text.trim(), met: true })
  for (const e of journal) {
    if (e.clientId !== record.id || e.serviceKey === 'personal') continue
    const [first, ...rest] = e.content.split('\n')
    const head = first.trim()
    if (e.serviceKey === APPT_DONE_KEY) {
      const name = head.replace(/\s*—\s*했어요.*$/, '').trim()
      const body = rest.join('\n').trim()
      out.push({ on: e.entryDate, what: name || '약속', text: body === '들은 말은 미팅 기록에 적었어요' ? '' : body, met: withThem(e) })
      continue
    }
    // 제안 뒤 반응은 맞춤 추천 줄이 보여 준다 · 할 일은 끝낸 것도 이야기한 글이 아니다
    if (e.entryType === 'follow_up' || (e.serviceKey ?? '').startsWith('pitch:')) continue
    if (contactRead(head, { call: e.entryType === 'call' }) !== 'talked') continue
    out.push({ on: e.entryDate, what: e.entryType === 'call' ? '통화' : isMeetingAppt(head) ? '만남' : '이야기', text: e.content.trim(), met: withThem(e) })
  }
  const seen = new Set<string>()
  const squash = (t: string) => t.replace(/\s/g, '')
  return out
    .filter((t) => DAY.test(t.on) && t.on <= today)
    // 같은 만남이 미팅 기록과 약속 결과에 나눠 적힌 것 — 적은 말이 없는 쪽은 뺀다
    .filter((t) => !t.met || squash(t.text) || !out.some((o) => o !== t && o.met && o.on === t.on && squash(o.text)))
    .sort((a, b) => b.on.localeCompare(a.on) || b.text.length - a.text.length)
    .filter((t) => {
      // 같은 날 · 같은 글이 미팅 기록과 업무 일기에 두 번 — 하나만
      const key = `${t.on}|${squash(t.text).slice(0, 40)}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}

const PITCH_SAY: Record<string, string> = {
  [PITCH_FOLLOW_KEY]: '지난번 진단서는 받아 보셨어요? 보시고 궁금하신 점이 있으셨나요?',
  [GRANT_FOLLOW_KEY]: '지난번에 말씀드린 지원사업은 살펴보셨어요?',
  [OFFER_FOLLOW_KEY]: '지난번 제안은 어떻게 보셨어요?',
}

/** 만나서 여쭐 것 — 기다리는 것이 먼저, 그다음 지난번 이야기, 숫자 */
function asksOf(record: ClientOpsRecord, journal: readonly JournalEntry[], today: string): CareAsk[] {
  const out: CareAsk[] = []
  const reqs = openRequests(record).map((r) => requestProgress(record, r, today)).filter((p) => p.pending.length)
  const waiting = reqs.filter((p) => !p.due)
  const names = [...new Set(waiting.flatMap((p) => p.pending.map((x) => plainDoc(x.item.label))))]
  // 이미 올리셔서 우리가 넣을 차례면 여쭙지 않는다
  const uploads = waitingUploads(record.id)
  if (names.length && !uploads)
    out.push({
      id: 'doc:wait',
      kind: 'doc',
      say: `지난번에 부탁드린 ${josa(nameList(names), '은/는')} 언제쯤 받을 수 있을까요?`,
      note: `${Math.max(...waiting.map((p) => p.waitingDays))}일째 기다리는 중`,
    })
  for (const p of reqs.filter((x) => x.due))
    out.push({ id: `doc:${p.req.id}`, kind: 'doc', say: `${dueMd(p.due)}까지 주시기로 하신 ${nameList(p.pending.map((x) => plainDoc(x.item.label)))}, 그날 받을 수 있을까요?`, note: '아직 그날 전이에요' })

  for (const [key, st] of Object.entries(record.services ?? {}) as [ServiceKey, ClientOpsRecord['services'][ServiceKey] | undefined][]) {
    if (st?.status !== 'waiting_client') continue
    const since = dayOf(st.waitingSince)
    out.push({ id: `reply:${key}`, kind: 'reply', say: `${serviceFullName(key)} 진행에 여쭤본 것, 답을 들을 수 있을까요?`, note: [st.nextStep.trim(), since ? `${gap(since, today)}일째 기다리는 중` : ''].filter(Boolean).join(' · ') })
  }

  for (const key of [PITCH_FOLLOW_KEY, OFFER_FOLLOW_KEY, GRANT_FOLLOW_KEY]) {
    const todo = journal.find((e) => e.clientId === record.id && e.entryType === 'follow_up' && !e.completed && e.serviceKey === key)
    if (todo) out.push({ id: `pitch:${key}`, kind: 'pitch', say: PITCH_SAY[key], note: todo.content.split('\n')[0].trim().slice(0, 60) })
  }

  const heard = heardFollow(record, today)
  heard.asks.forEach((say, i) => out.push({ id: `plan:${i}`, kind: 'plan', say, note: '' }))

  // D-1119 제안서에 '원하시면' 으로 적어 두고 아직 안 하신 일 — 한 달이 지나 만날 때 다시 여쭌다
  const more = leftOptions(record, today).slice(0, 2)
  if (more.length) {
    const names = nameList(more.map((x) => x.name))
    out.push({ id: 'option', kind: 'option', say: `제안서에 '원하시면' 으로 적어 드린 ${josa(names, '은/는')}, 요즘 생각이 어떠세요?`, note: more.map((x) => `${dueMd(x.at)} 계약 때 제안 · ${offerFeeText(x.fee, x)}`).join(' / '), off: more.map((x) => optionNoKey(x.at, x.name)) })
  }

  // D-1128 함께 정한 그해 목표 — 지금 어디까지 왔는지. 아직 없으면 새해 석 달 동안만 무엇을 이루고 싶으신지
  const goal = goalAsk(record, today)
  if (goal) out.push({ id: goal.id, kind: 'goal', say: goal.say, note: goal.note, open: `goals=${goal.year}`, openLabel: goal.fresh ? '들은 목표 적기' : `${goal.year}년 목표 보기`, ...(goal.fresh ? { off: [goalAskKey(goal.year)], offLabel: `${goal.year}년은 여쭙지 않기` } : {}) })

  const years = yearDocsOf(record, today)
  if (years.length) out.push({ id: 'year', kind: 'year', say: `지난해 서류(${nameList(years.map((d) => d.label), 2)})를 새로 받을 수 있을까요?`, note: years.map((d) => `${d.label} — ${d.of}`).join(' · ') })

  const staff = readFact(record, 'employeeCount')
  const count = staff?.value ? employeeCountOf(staff.value) : null
  const since = dayOf(staff?.updatedAt)
  if (count === null) out.push({ id: 'staff', kind: 'number', say: '지금 직원은 대표님 빼고 몇 분이세요?', note: '직원 수가 아직 비어 있어요' })
  else if (since && gap(since, today) >= STAFF_STALE_DAYS) out.push({ id: 'staff', kind: 'number', say: count === 0 ? '지금도 직원 없이 혼자 하고 계세요?' : `직원은 그대로 ${count}분이세요?`, note: `${Number(since.slice(5, 7))}월에 적은 수예요` })
  return out
}

/** 만나기 전에 끝낼 내 할 일 — 그날까지인 것 · 밀린 것. 따로 여쭐 것에 있는 줄 · 어디까지 왔는지 세는 줄은 뺀다 */
function todosOf(record: ClientOpsRecord, journal: readonly JournalEntry[], today: string, until: string): CareTodo[] {
  const reqTodos = new Set((record.docRequests ?? []).map((r) => r.todoId).filter(Boolean))
  return journal
    .filter((e) => e.clientId === record.id && e.entryType === 'follow_up' && !e.completed && e.serviceKey !== 'personal' && !isReplyTodo(e) && !/^(?:goal|remind):/.test(e.serviceKey ?? '') && !reqTodos.has(e.id))
    .filter((e) => !e.dueDate || e.dueDate <= until)
    .map((e) => ({ id: e.id, text: e.content.split('\n')[0].trim(), due: e.dueDate, late: !!e.dueDate && e.dueDate < today }))
    .filter((t) => t.text)
    .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
}

function moneyOf(record: ClientOpsRecord, today: string): CareMoney[] {
  const fees = `/ops/clients/${record.id}?tab=fees`
  const f = fundingFactsOf(record.fundingApplications)
  const out: CareMoney[] = []
  const claims = new Map(doneClaimsOf(record).map((c) => [c.fee.id, c]))
  const rows = record.fees
    .filter((x) => !x.receivedAt && (x.amount ?? 0) > 0)
    .map((x) => ({ x, state: feeStateOf(x, today, f) }))
    .sort((a, b) => (a.x.dueDate || '9').localeCompare(b.x.dueDate || '9'))
  for (const { x, state } of rows) {
    const name = `${feeSayName(x.label) || '받을 돈'} ${wonShortText(x.amount as number)}`
    if (state === 'overdue' && !quietMonth(x, today)) out.push({ id: x.id, text: `${name} — 받기로 한 날이 ${gap(x.dueDate, today)}일 지났어요`, path: fees })
    else if (state === 'claimable') out.push({ id: x.id, text: `${name} — 지금 받을 돈이에요`, path: fees })
    else if (claims.has(x.id)) out.push({ id: x.id, text: `${name} — 그 일을 마쳤어요. 받을 때인지 말씀드려 보세요`, path: fees })
    else if (state === 'scheduled' && DAY.test(x.dueDate) && gap(today, x.dueDate) <= PAY_AHEAD_DAYS) out.push({ id: x.id, text: `${name} — ${dueMd(x.dueDate)}에 받기로 했어요`, path: fees })
  }
  const end = renewalState(record.contract, today)
  if (end && end.daysLeft <= RENEW_AHEAD_DAYS) out.push({ id: 'renew', text: `${renewalEndText(end)} — 재계약 이야기를 꺼낼 때예요`, path: `/ops/clients/${record.id}?renew=1` })
  return out
}

export function buildMeetCare(record: ClientOpsRecord, journal: readonly JournalEntry[], today: string, subsidy: SubsidyBook = EMPTY_SUBSIDY): MeetCare {
  const talks = careTalks(record, journal, today)
  // 오늘 이미 만나고 적은 것은 '지난 만남' 이 아니다
  // 미팅 기록 · 약속 결과 · 업무 일기 · 끝낸 '정기 방문' 할 일을 안부 줄과 같은 함수로
  const last = lastMetOn(record, addDaysLocal(today, -1), journal.flatMap((e) => (e.clientId === record.id ? (metOf(e) ?? []) : [])))
  const met = last && gap(last, today) <= MET_BACK_DAYS ? last : ''
  // 만남 · 통화는 '지난번 이야기' 에 있다 — 한 일에 한 번 더 세지 않는다
  const works = journal.filter((e) => e.serviceKey !== APPT_DONE_KEY && e.entryType !== 'call')
  const lines = buildMonthNews(record, works, today, NOW_YM, subsidy, met).lines.filter((l) => l.id !== 'meet' && l.id !== 'call')
  const appt = DAY.test(record.nextActionDueDate) && record.nextActionDueDate >= today ? record.nextActionDueDate : today
  return {
    metOn: met,
    talks: talks.slice(0, 3),
    did: lines.filter((l) => l.group === 'did' && l.on).map((l) => l.text),
    didInner: lines.filter((l) => l.group === 'did' && !l.on).map((l) => l.text),
    doing: lines.filter((l) => l.group === 'doing' && l.on).map((l) => l.text),
    // 다음 약속은 바로 위 줄에 있다
    next: lines.filter((l) => l.group === 'next' && l.on && l.id !== 'appt').map((l) => l.text),
    nextInner: lines.filter((l) => (l.group === 'next' || l.group === 'doing') && !l.on && l.id !== 'appt').map((l) => l.text),
    asks: asksOf(record, journal, today),
    todos: todosOf(record, journal, today, appt),
    handed: openHanded(record).map((h) => ({ id: h.id, text: `${expertTo(h)} 넘긴 ${h.what}`, state: handedState(h, today), quiet: !!quietDays(h, today) })),
    money: moneyOf(record, today),
    uploads: waitingUploads(record.id),
  }
}

/** 여쭐 말만 복사 — 나만 볼 덧붙임은 넣지 않는다 */
export const careAskText = (asks: readonly CareAsk[]): string => asks.map((a) => `· ${a.say}`).join('\n')
