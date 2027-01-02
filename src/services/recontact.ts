/**
 * D-1026 상담 뒤 조용해진 잠재고객 — 언제 · 왜 · 뭐라고 다시 연락할까를 한 곳에서.
 *
 * 예전 '다시 연락할 곳' 은 고객 카톡에 붙일 글에 확인하지 않은 말을 넣었다('새로 나온 정책자금 · 보증 일정이 있어', '연구소 쪽 요건이 달라진 부분이 있어').
 * 정작 상담에서 들은 말 · 드린 제안은 글에 없었고, 다음 약속을 잡아 둔 곳 · 어제 통화한 곳도 올라왔다.
 *  - 글에는 아는 것만 — 드린 제안 이름 · 대표님이 말씀하신 것(보내도 되는 것만). 새 소식 · 바뀐 제도 · 금액은 지어내지 않는다.
 *  - 가지급금 · 승계 · 퇴직금 · 높은 금리 대출 같은 말 · 내가 적은 고민은 화면에만(고객 글에는 넣지 않는다).
 *  - '조용한 날' 은 실제로 연락한 날부터 — 기록을 고친 날 · 다시 연락한 것 스스로는 세지 않는다.
 *  - 다음 약속 · 앞으로 할 일이 잡혀 있으면 올리지 않는다 · 두 번 연락해도 답이 없으면 멈춘다.
 * 보내는 것은 사람이다(외부 발송 0). 규칙 글이다(AI 아님). 새 표 · 새 칸 0.
 */
import { SALES_STAGE_LABEL, contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import type { JournalEntry } from '../types/bridge'
import { localDateOf } from '../lib/appClock'
import { APPT_DONE_KEY } from './apptDue'
import { contactRead, type ContactRead } from './contactLine'
import { josa } from '../lib/josa'
import { byText } from '../lib/askPicks'
import { pickedSay, topicsIn } from './askedTopics'
import { customerWho } from './customerWho'
import { openRequests } from './docRequests'
import { greetedOn, isGreetKey, isGreetLog } from './greetMark'
import { missesOf } from './missed'
import { metOf, metThem } from './metDays'
import { HELLO_NEXT_ACTION, cameByLink, isFirstCall, leftWords } from './leftWords'
import { offerSent } from './pitchState'
import { OFFER_CHANGED } from './proposalRecord'
import { freshStop, salesStageOf } from './salesPipeline'
import { scenarioAnswer, type QuestionKey } from './scenarioAnswers'
import { stopShort } from './stopWhy'

export type AgainWhy = 'planned' | 'late' | 'offer' | 'hello' | 'talk' | 'hold' | 'lost' | 'never'

/** 마지막 연락 뒤 며칠이 지나면 다시 연락할까 */
export const AGAIN_DAYS: Readonly<Record<Exclude<AgainWhy, 'planned' | 'late'>, number>> = { offer: 14, hello: 7, talk: 30, hold: 30, lost: 90, never: 60 }
/** 다시 연락한(또는 이번엔 넘긴) 뒤 며칠 동안 조용히 두나 */
export const AGAIN_QUIET_DAYS = 30
/** 새해 · 명절 인사를 드린 뒤 이만큼은 다시 연락을 권하지 않는다 */
export const GREET_QUIET_DAYS = 7
/** 답 없이 이만큼 연락했으면 멈춘다 — 그 뒤 만나거나 통화하면 처음부터 다시 센다 */
export const AGAIN_TRIES = 2
/** 이보다 오래 조용하면 '보낼 안내' 에는 올리지 않는다(영업 보드에서만) */
export const AGAIN_STALE_DAYS = 180
/** '보낼 안내' 에 하루 몇 곳까지 — 약속한 연락 · 늦은 첫 연락은 세지 않는다 */
export const AGAIN_PER_DAY = 3
/** 이번엔 넘기기 — 있는 '답' 칸(decided)에 날짜만 */
export const AGAIN_SKIP_KEY = 'again:skip'
/** 활동 기록의 앞머리 — 다시 연락한 것은 '마지막 연락' 으로 세지 않는다 */
export const AGAIN_LOG = '다시 연락'

export interface ContactTouch {
  /** 업무 일기에 적힌 마지막 통화 · 만남 · 연락(YYYY-MM-DD · 없으면 '') */
  last: string
  /** 앞으로 할 일(또는 일주일 안에 밀린 일)이 남아 있다 */
  open: boolean
  /** 말을 주고받은 마지막 날(문자 · 자료를 보내기만 한 날은 아니다) — 못 닿은 횟수는 그 뒤부터 센다 */
  talked?: string
  /** 걸었지만 닿지 못한 마지막 날('전화 안 받으심 · 다시 전화하기' 를 끝낸 날) — 연락으로 세지 않고 며칠 조용히 둔다 */
  tried?: string
  /** 만난 날들 — 적은 이름과 같이(누구를 만났는지는 metDays 가 가른다) */
  meets?: { on: string; name: string }[]
}

export interface Recontact {
  record: ClientOpsRecord
  why: AgainWhy
  /** 마지막 연락한 날('' = 연락 기록 없음) */
  last: string
  /** 조용한 날 수(기록이 없으면 등록한 지) */
  days: number
  /** 한 줄 — '제안드린 지 16일 · 그 뒤 연락 없음' */
  title: string
  /** 화면에만 — 대표님이 말씀하신 것('청년 채용 · 가지급금') */
  said: string
  /** 고객에게 보낼 글 */
  text: string
  /** 답 없이 다시 연락한 횟수 */
  tries: number
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const dayOf = (v: string | null | undefined): string => {
  if (!v) return ''
  if (DAY.test(v)) return v
  const d = localDateOf(v)
  return DAY.test(d) ? d : ''
}
const between = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/* ------------------------------------------------------------------ */
/* 마지막 연락                                                           */
/* ------------------------------------------------------------------ */

/** 업무 일기 → 업체마다 마지막 연락 · 남은 할 일(개인 일정은 뺀다) */
export function journalTouch(entries: readonly JournalEntry[], today: string): Map<string, ContactTouch> {
  const out = new Map<string, ContactTouch>()
  for (const j of entries) {
    if (!j.clientId || j.serviceKey === 'personal') continue
    const cur = out.get(j.clientId) ?? { last: '', open: false }
    const todo = j.entryType === 'follow_up' || !!j.dueDate
    if (todo && !j.completed) {
      if (DAY.test(j.dueDate) && between(j.dueDate, today) <= 7) cur.open = true
    } else {
      const head = j.content.split('\n')[0]
      const day = j.completed && j.completedAt ? dayOf(j.completedAt) : dayOf(j.entryDate)
      // 약속 결과('했어요') · 제안 뒤 '전달 · 반응 확인' 을 끝낸 것도 연락한 것이다(제안 준비 할 일 pitch:next 는 우리 일이다)
      const key = j.serviceKey ?? ''
      const read: ContactRead = key === APPT_DONE_KEY || (key.startsWith('pitch:') && key !== 'pitch:next') ? 'talked' : contactRead(head, { todo, call: j.entryType === 'call' })
      if (day && day <= today) {
        if ((read === 'talked' || read === 'sent') && day > cur.last) cur.last = day
        if (read === 'talked' && day > (cur.talked ?? '')) cur.talked = day
        if (read === 'tried' && day > (cur.tried ?? '')) cur.tried = day
      }
      const met = metOf(j)
      if (met && met.on <= today) (cur.meets ??= []).push(met)
    }
    out.set(j.clientId, cur)
  }
  return out
}

/** D-1118 업체마다 처음 연락한 날(건 것 · 보낸 것 · 이야기한 것) · 만난 적이 있나 — 업무 일기에서 */
export function journalTouchDays(entries: readonly JournalEntry[], today: string): Map<string, { first: string; met: boolean }> {
  const out = new Map<string, { first: string; met: boolean }>()
  for (const j of entries) {
    if (!j.clientId || j.serviceKey === 'personal') continue
    const todo = j.entryType === 'follow_up' || !!j.dueDate
    if (todo && !j.completed) continue
    const cur = out.get(j.clientId) ?? { first: '', met: false }
    const day = j.completed && j.completedAt ? dayOf(j.completedAt) : dayOf(j.entryDate)
    const read: ContactRead = (j.serviceKey ?? '') === APPT_DONE_KEY ? 'talked' : contactRead(j.content.split('\n')[0], { todo, call: j.entryType === 'call' })
    if (day && day <= today && read && (!cur.first || day < cur.first)) cur.first = day
    const seen = cur.met ? null : metOf(j)
    // '세무사 미팅 · 내부 회의 · 신보 방문' 은 이 대표님을 만난 것이 아니고, 앞날로 적은 것은 아직 안 만난 것이다
    if (seen && seen.on <= today && metThem(seen.name)) cur.met = true
    out.set(j.clientId, cur)
  }
  return out
}

/** 치워 둔 단계 — 이야기가 오가서 옮긴 것이 아니다 */
const PARKED: ReadonlySet<string> = new Set(['hold', 'lost'])
const CONTACT_KINDS = new Set(['care', 'appt', 'notice'])
const CONTACT_TEXT = /^(?:약속 (?:옮김|취소)|\d차 미팅 기록)/

/**
 * 제안이 고객에게 나간 날 — 저장할 때마다 바뀌는 날(proposal.at)이 아니라 지금 상태 · 상품 수로 처음 저장한 날.
 * 금액 · 월납만 고친 저장은 새로 연락한 것이 아니다(제안한 것이 바뀌었으면 그날부터). 아직 안 나간 제안(초안)은 ''.
 */
export function offerOutOn(record: ClientOpsRecord): string {
  const p = record.sales?.proposal
  if (!p || !offerSent(p.status)) return ''
  const same = `제안 저장 — ${p.status}${p.packages.length ? ` · ${p.packages.length}개` : ''}`
  let day = dayOf(p.at)
  for (const a of record.activity) {
    if (!a.text.startsWith('제안 저장 — ')) continue
    if (a.text !== same && !a.text.startsWith(`${same} · `)) break
    day = dayOf(a.at) || day
    if (a.text.endsWith(` · ${OFFER_CHANGED}`)) break
  }
  return day
}

/** 미팅 기록을 남긴 날들 — 만나서 이야기한 날 */
export const meetingDays = (record: ClientOpsRecord): string[] => (record.sales?.meetings ?? []).map((m) => dayOf(m.at)).filter(Boolean)

/** 이야기하고 단계를 옮긴 날들 · 미팅 기록 — 등록한 날(처음 단계) · 보류 · 이탈로 치운 날은 이야기한 날이 아니다 */
function stageDays(record: ClientOpsRecord): string[] {
  const s = record.sales
  if (!s) return []
  const days = meetingDays(record)
  for (const h of s.history) if (h.to !== 'lead' && !PARKED.has(h.to)) days.push(dayOf(h.at))
  if (!PARKED.has(s.stage) && (s.history.length > 1 || s.stage !== 'lead')) days.push(dayOf(s.movedAt))
  return days
}
/** D-1118 업체 기록에 남은 연락 날들 — 미팅 기록 · 단계를 옮긴 날 · 안부 · 약속 */
export const talkDays = (record: ClientOpsRecord): string[] => [...stageDays(record), ...record.activity.filter((a) => CONTACT_KINDS.has(a.kind) || CONTACT_TEXT.test(a.text)).map((a) => dayOf(a.at))].filter(Boolean)
/** 말을 주고받은 마지막 날(문자 · 안내를 보내기만 한 날은 아니다) — 못 닿은 횟수를 여기서부터 센다 */
export const talkedOn = (record: ClientOpsRecord, touch?: ContactTouch): string => [touch?.talked ?? '', ...stageDays(record)].filter(Boolean).sort().at(-1) ?? ''

/** 실제로 고객과 말을 주고받은 마지막 날 — 기록을 고친 날(updatedAt)은 아니다 */
export function lastContact(record: ClientOpsRecord, touch?: ContactTouch): string {
  const days: string[] = [touch?.last ?? '', dayOf(record.care?.lastContactAt), ...stageDays(record)]
  days.push(offerOutOn(record))
  for (const a of record.activity) {
    if (a.text.includes(`— ${AGAIN_LOG}`) || isGreetLog(a.text)) continue
    if (CONTACT_KINDS.has(a.kind) || CONTACT_TEXT.test(a.text)) days.push(dayOf(a.at))
  }
  for (const [k, v] of Object.entries(record.notices ?? {})) if (!k.startsWith('again:') && !isGreetKey(k)) days.push(dayOf(v))
  // 서류를 부탁한 날 · 고객이 보내 준 날(처음 등록하며 넣은 서류는 아니다)
  for (const q of record.docRequests ?? []) days.push(dayOf(q.sentAt), dayOf(q.resentAt), dayOf(q.closedAt), ...q.items.map((x) => dayOf(x.doneAt)))
  const made = dayOf(record.createdAt)
  for (const u of record.docUploads ?? []) if (u.placed.length && dayOf(u.at) > made) days.push(dayOf(u.at))
  return days.filter(Boolean).sort().at(-1) ?? ''
}

/** 다시 연락한 날들 — [보냈어요] 로 적은 것만(문구를 복사한 것은 보낸 것이 아니다) */
const againDays = (record: ClientOpsRecord): string[] => [...new Set(Object.entries(record.notices ?? {}).filter(([k]) => k.startsWith('again:')).map(([, v]) => dayOf(v)).filter(Boolean))].sort()
/** 닿지 못했거나 문구만 복사한 마지막 날 — 며칠 조용히 둔다(보냈다고 치지 않는다) */
const triedOn = (record: ClientOpsRecord, touch?: ContactTouch): string => [touch?.tried ?? '', ...record.activity.filter((a) => a.text === '다시 연락 문구 복사').map((a) => dayOf(a.at))].filter(Boolean).sort().at(-1) ?? ''

/* ------------------------------------------------------------------ */
/* 말씀하신 것                                                           */
/* ------------------------------------------------------------------ */

/** 고객 글에 써도 되는 것 — 남이 봐도 괜찮은 계획만 */
const PLAIN: readonly [QuestionKey, string][] = [
  ['hireYouth', '청년 채용'],
  ['hireSenior', '만 60세 이상 채용'],
  ['hireWoman', '경력단절 여성 채용'],
  ['facility', '설비 투자'],
  ['interior', '인테리어'],
]
/** 화면에만 */
const QUIET: readonly [QuestionKey, string][] = [
  ['hireDisabled', '장애인 채용'],
  ['childcare', '육아휴직'],
  ['contract', '계약직 직원'],
  ['retireKeep', '정년이 된 직원'],
  ['loan', '가지급금'],
  ['highRateLoan', '금리 높은 대출'],
  ['succession', '자녀 지분 이전'],
  ['retire', '대표님 퇴직금'],
]
/** 신청하며 직접 적은 말의 주제 — 글에 다시 꺼내도 되는 것 */
const ASKED_OK = new Set(['고용지원금', '정책자금', '연구소', '벤처인증', '법인전환'])

const yes = (record: ClientOpsRecord, list: readonly [QuestionKey, string][]): string[] => list.filter(([q]) => scenarioAnswer(record, q) === 'yes').map(([, label]) => label)

/** D-1134 그날부터 들은 계획 가운데 고객 글에 써도 되는 것('청년 채용 · 설비 투자') */
export const plansSaid = (record: ClientOpsRecord, since: string): string[] =>
  PLAIN.filter(([q]) => scenarioAnswer(record, q) === 'yes' && dayOf(record.decided?.[`scn.${q}`]?.at) >= since).map(([, label]) => label)

function saidOf(record: ClientOpsRecord): { screen: string; plan: string; asked: string } {
  const plans = yes(record, PLAIN)
  const left = leftWords(record)
  // 신청한 분이 직접 적은 말일 때만 — 내가 적은 고민을 '물어보신 것' 이라고 하지 않는다
  const asked = left?.label === '남긴 말' ? [...topicsIn(left.text).filter((t) => ASKED_OK.has(t)), ...pickedSay(record.sales?.asked)] : []
  const all = [...plans, ...yes(record, QUIET)]
  return { screen: all.slice(0, 3).join(' · '), plan: plans[0] ?? '', asked: asked[0] ?? '' }
}

/* ------------------------------------------------------------------ */
/* 보낼 글                                                               */
/* ------------------------------------------------------------------ */

/** 신청할 때 고른 때가 있으면 그때로 청한다 */
const closeAt = (call: string): string => (/^(?:오전|점심때|오후|저녁)$/.test(call) ? CLOSE.replace('편하신 때', call === '점심때' ? '점심시간에' : `${call}에`) : CLOSE)
const CLOSE = '편하신 때 10분쯤 통화 괜찮으실까요? 지금이 어려우시면 언제쯤 다시 연락드리면 좋을지만 알려 주세요. 감사합니다.'

/** 신청할 때 '문자 먼저' 를 고른 분께는 통화를 청하지 않는다 */
const CLOSE_TEXT = '궁금하신 점은 편하게 답장 주세요. 지금이 어려우시면 언제쯤 다시 연락드리면 좋을지만 알려 주세요. 감사합니다.'

/** 상담을 먼저 신청한 분인가 — 상담 링크로 직접 신청했거나, 유입 경로에 신청 · 문의라고 적어 둔 곳 */
export const appliedFirst = (record: ClientOpsRecord): boolean => cameByLink(record) || /신청|상담\s*링크|문의/.test(record.sales?.source ?? '')

/** 고객 글에는 제안 상품 이름을 쓰지 않는다 — '가지급금 정리 · 가업승계' 같은 이름은 남이 볼 수 있다(이름은 화면 줄에만) */
function bodyOf(why: AgainWhy, record: ClientOpsRecord, o: { plan: string; asked: string; last: string; days: number; tries: number }): string {
  const { plan, asked } = o
  const p = record.sales?.proposal
  // 이야기한 기록이 있을 때만 '지난번에 말씀하신' — 연락한 적 없는 곳에 내가 적어 둔 계획을 들은 것처럼 쓰지 않는다
  const planAsk = plan && o.last ? `지난번에 말씀하신 ${josa(plan, '은/는')} 어떻게 되어 가시는지 궁금해 연락드립니다.` : ''
  const NEW = '한번 인사드리고 회사 이야기를 들어 보고 싶어 연락드립니다.'
  // 다시 연락하기로 한 날 — 약속했다고 쓰지 않는다(부재중이라 내가 적어 둔 것일 수도 있다)
  if (why === 'planned') return planAsk || (o.last ? '지난번 연락드린 일로 다시 인사드립니다. 요즘 회사는 어떠신지 궁금합니다.' : appliedFirst(record) ? '상담 신청해 주신 일로 다시 연락드립니다.' : NEW)
  if (why === 'late') return o.days > 3 ? '상담 신청해 주셨는데 연락이 늦었습니다. 남겨 주신 내용으로 말씀 나누고 싶어 연락드립니다.' : '상담 신청해 주셔서 감사합니다. 남겨 주신 내용으로 말씀 나누고 싶어 연락드립니다.'
  if (why === 'hello') return `${asked ? `${asked} 이야기로 상담 신청해 주신 일로` : '상담 신청해 주신 일로'} ${o.tries > 0 ? '' : '다시 '}연락드립니다.`
  if (why === 'offer' && p)
    return p.status === '조건 조율' || p.status === '계약 예정' ? '지난번에 말씀 나눈 건은 어떻게 생각하고 계신지 궁금해 연락드립니다.' : '지난번에 말씀드린 제안은 살펴보셨는지 궁금해 연락드립니다.'
  if (why === 'never') return NEW
  if (!o.last) return appliedFirst(record) ? '상담 신청해 주신 일로 다시 연락드립니다.' : NEW
  return planAsk || '지난번 연락드린 뒤로 시간이 지나 다시 인사드립니다. 요즘 회사는 어떠신지 궁금합니다.'
}

/** 고객에게 보낼 글 — 부르는 말은 customerWho 한 곳 */
export function againText(why: AgainWhy, record: ClientOpsRecord, sender: string, o: { last: string; days: number; tries: number }): string {
  const { plan, asked } = saidOf(record)
  const tries = o.tries
  const me = sender.trim()
  return [`안녕하세요, ${customerWho(record)}.${me ? ` ${me}입니다.` : ''}`, `${tries > 0 ? '한 번 더 연락드립니다. ' : ''}${bodyOf(why, record, { plan, asked, ...o })}`, byText(record.sales?.asked?.call ?? '') ? CLOSE_TEXT : closeAt(record.sales?.asked?.call ?? '')].join('\n')
}

/* ------------------------------------------------------------------ */
/* 고르기                                                                */
/* ------------------------------------------------------------------ */

const AGAIN_TODO = /다시\s*(?:연락|전화|통화)(?!\s*(?:을|를)?\s*(?:주|오))/
/** 화면 줄에만 — 드린 제안 이름 */
const offerName = (record: ClientOpsRecord): string => {
  const names = (record.sales?.proposal?.packages ?? []).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean)
  return names.length ? `${names[0].slice(0, 16)}${names.length > 1 ? ` 외 ${names.length - 1}` : ''} ` : ''
}

/** D-1118 남겨 둔 까닭 — 내 화면 줄에만(고객에게 보낼 글에는 넣지 않는다) */
const stopped = (record: ClientOpsRecord): string => {
  const picks = freshStop(record)?.picks ?? []
  return picks.length ? `(${picks.map(stopShort).join(' · ')})` : ''
}

function titleOf(why: AgainWhy, days: number, record: ClientOpsRecord, last: string): string {
  switch (why) {
    case 'planned':
      return `${days > 0 ? `다시 연락하기로 한 날 · ${days}일 지남` : '오늘 다시 연락하기로 한 날'}${stopped(record) && PARKED.has(salesStageOf(record)) ? ` · ${SALES_STAGE_LABEL[salesStageOf(record)]}${stopped(record)}` : ''}`
    case 'late':
      return `상담 신청한 지 ${days}일 · 아직 연락 전`
    case 'offer':
      return `${offerName(record)}제안 뒤 ${days}일 · 연락 없음`
    case 'hello':
      return `첫 인사 보낸 지 ${days}일 · 그 뒤 연락 없음`
    case 'hold':
      return last ? `보류${stopped(record)} · 마지막 연락 ${days}일 전` : `보류한 지 ${days}일${stopped(record)} · 연락 기록 없음`
    case 'lost':
      return last ? `마지막 연락 ${days}일 전 · 이탈${stopped(record)}` : `이탈한 지 ${days}일${stopped(record)} · 연락 기록 없음`
    case 'never':
      return `등록한 지 ${days}일 · 연락 기록 없음`
    default:
      return `마지막 연락 ${days}일 전`
  }
}

/** 이 업체에 다시 연락할 때인가 — 계약 전 업체만(계약 고객은 '안부 챙길 계약 고객' 이 맡는다) */
export function recontactOf(record: ClientOpsRecord, today: string, sender = '', touch?: ContactTouch): Recontact | null {
  if (record.archivedAt || contractStageOf(record.status) !== 'pre') return null
  const stage = salesStageOf(record)
  if (stage === 'contracted') return null

  const next = (record.nextAction ?? '').trim()
  const due = DAY.test(record.nextActionDueDate ?? '') ? record.nextActionDueDate : ''
  if (next && due > today) return null
  const agains = againDays(record)
  const lastAgain = agains.at(-1) ?? ''
  const skipped = dayOf(record.decided?.[AGAIN_SKIP_KEY]?.at)
  const make = (why: AgainWhy, last: string, days: number, tries: number): Recontact => ({
    record,
    why,
    last,
    days,
    title: titleOf(why, days, record, last),
    said: saidOf(record).screen,
    text: againText(why, record, sender, { last, days, tries }),
    tries,
  })

  // ① 다시 연락하기로 한 날 — 그날부터 2주까지
  if (next && due && AGAIN_TODO.test(next) && !isFirstCall(next)) {
    const late = between(due, today)
    if (late <= 14) {
      // 그날 뒤에 이미 이야기했거나 · 새로 할 일을 잡아 두었으면 그 일은 끝난 것이다
      const spoke = lastContact(record, touch)
      return lastAgain >= due || skipped >= due || spoke >= due || touch?.open ? null : make('planned', spoke, late, 0)
    }
  } else if (next && due && !isFirstCall(next)) {
    // 결과를 안 적은 지난 약속 — [결과 남기기] 가 맡는다
    return null
  }
  // 앞으로 할 일이 잡혀 있거나 서류를 기다리는 중이면 그 일이 맡는다
  if (touch?.open || openRequests(record).length > 0) return null
  if (lastAgain && between(lastAgain, today) < AGAIN_QUIET_DAYS) return null
  // D-1044 새해 · 명절 인사를 드린 지 며칠 안 됐으면 — 이야기한 것으로 치지는 않고 조금만 쉰다
  const wished = dayOf(greetedOn(record.notices))
  if (wished && between(wished, today) < GREET_QUIET_DAYS) return null
  if (skipped && between(skipped, today) < AGAIN_QUIET_DAYS) return null

  const last = lastContact(record, touch)
  const tries = agains.filter((d) => d > last).length
  if (tries >= AGAIN_TRIES) return null
  const quiet = last ? between(last, today) : 0
  // 걸었는데 못 닿았거나 문구만 복사해 둔 지 며칠 안 됐으면 조용히
  const tried = triedOn(record, touch)
  if (tried > last && between(tried, today) < AGAIN_DAYS.hello) return null
  /** 늦은 첫 연락 — 이미 한 번 보냈거나 걸었으면 '아직 연락 전 · 연락이 늦었습니다' 가 아니라 답을 기다리는 곳이다 */
  const lateOr = (days: number): Recontact => {
    if (tries > 0) return { ...make('hello', '', days, tries), title: `첫 연락 보낸 지 ${between(lastAgain, today)}일 · 답 없음` }
    if (touch?.tried) return { ...make('hello', '', days, tries), title: `걸었지만 못 닿은 지 ${between(touch.tried, today)}일` }
    return make('late', '', days, tries)
  }

  // ② 상담 신청 링크로 들어온 분 — 첫 인사를 못 보냈거나(늦음) · 보냈는데 답이 없거나
  if (next === HELLO_NEXT_ACTION && due && stage === 'lead') {
    const greeted = dayOf(record.notices?.[`hello:${due}`])
    if (!greeted && !last) {
      const waited = between(due, today)
      return waited > 14 ? lateOr(waited) : null
    }
    if (greeted && last <= greeted) return quiet >= AGAIN_DAYS.hello ? make('hello', last, quiet, tries) : null
  }
  // D-1027 걸었는데 안 받으신 분 — '연락이 늦었습니다' 가 아니라 '다시 연락드립니다'(안 받으신 날부터 센다)
  const miss = missesOf(record, last)
  if (miss.n > 0) {
    const gap = between(miss.day, today)
    if (gap < AGAIN_DAYS.hello) return null
    if (!last && appliedFirst(record) && !PARKED.has(stage)) {
      const calls = missesOf(record, last, 'call').n
      return { ...make('hello', '', gap, tries), title: `${calls ? `전화 ${calls}번 안 받으심` : '뵙기로 했다가 못 만남'} · ${gap}일 전` }
    }
  }
  // 보류 · 이탈로 치워 둔 곳 — 치운 날은 이야기한 날이 아니지만, 그날부터 그만큼은 조용히 둔다
  if (stage === 'lost' || stage === 'hold') {
    const parked = dayOf(record.sales?.movedAt)
    const since = parked ? between(parked, today) : Number.POSITIVE_INFINITY
    if (since < AGAIN_DAYS[stage] || (last !== '' && quiet < AGAIN_DAYS[stage])) return null
    return last || parked ? make(stage, last, last ? quiet : since, tries) : null
  }
  if (!last) {
    const since = dayOf(record.createdAt)
    const old = since ? between(since, today) : 0
    if (old < AGAIN_DAYS.never) return null
    return appliedFirst(record) ? lateOr(old) : make('never', '', old, tries)
  }
  if (offerSent(record.sales?.proposal?.status)) {
    // 제안한 날이 아니라 마지막으로 이야기한 날부터 — '제안드린 지' 는 제안한 뒤 다른 연락이 없을 때만
    const at = offerOutOn(record)
    if (quiet < AGAIN_DAYS.offer) return null
    return at === last ? make('offer', last, quiet, tries) : { ...make('offer', last, quiet, tries), title: `제안 뒤 마지막 연락 ${quiet}일 전` }
  }
  return quiet >= AGAIN_DAYS.talk ? make('talk', last, quiet, tries) : null
}

const ORDER: Readonly<Record<AgainWhy, number>> = { late: 0, planned: 1, offer: 2, hello: 3, talk: 4, hold: 5, lost: 6, never: 7 }

/** 다시 연락할 곳 — 식기 전인 곳부터(약속한 연락 → 제안 뒤 → 첫 인사 뒤 → 이야기한 지 얼마 안 된 곳) */
export function recontacts(records: readonly ClientOpsRecord[], today: string, sender = '', touch?: ReadonlyMap<string, ContactTouch> | null): Recontact[] {
  return records
    .map((r) => recontactOf(r, today, sender, touch?.get(r.id)))
    .filter((x): x is Recontact => !!x)
    .sort((a, b) => ORDER[a.why] - ORDER[b.why] || a.days - b.days || a.record.companyName.localeCompare(b.record.companyName, 'ko'))
}

/** '보낼 안내' 에는 올리지 않고 영업 보드 · 확인할 것에서만 — 연락한 적 없는 곳 · 이탈한 곳 · 반년 넘게 조용한 곳 */
export const againBoardOnly = (x: Pick<Recontact, 'why' | 'days'>): boolean => x.why === 'never' || x.why === 'lost' || (x.why !== 'late' && x.why !== 'planned' && x.days > AGAIN_STALE_DAYS)

/**
 * 이 업체에 보낼 다시 연락 글을 지금 — 아직 그럴 때가 아니어도(말로 달라고 했을 때 · 계약 전 업체만).
 * sure = 업무 일기까지 읽고 하는 말인가 — 못 읽었으면 '며칠 전 · 연락 없음 · 늦었습니다' 라고 말하지 않는다(어제 통화했을 수 있다).
 */
export function recontactNow(record: ClientOpsRecord, today: string, sender = '', touch?: ContactTouch, sure = true): Recontact | null {
  if (record.archivedAt || contractStageOf(record.status) !== 'pre' || salesStageOf(record) === 'contracted') return null
  const due = recontactOf(record, today, sender, touch)
  const last = due?.last ?? lastContact(record, touch)
  const tries = due?.tries ?? againDays(record).filter((d) => d > last).length
  /** 신청하신 분께 이미 걸었거나 보냈다 — '늦었습니다' 가 아니라 '다시 연락드립니다' */
  const reached = tries > 0 || missesOf(record, last).n > 0 || !!touch?.tried
  const base: AgainWhy = due?.why ?? (!last ? (appliedFirst(record) ? 'late' : 'never') : offerSent(record.sales?.proposal?.status) ? 'offer' : 'talk')
  const why: AgainWhy = base === 'late' && (reached || !sure) ? 'hello' : base
  const made = dayOf(record.createdAt)
  const days = due?.days ?? (last ? between(last, today) : made ? Math.max(0, between(made, today)) : 0)
  const title = !sure && why !== 'planned' ? '마지막 연락 확인 전' : (due?.title ?? (last ? (days > 0 ? `마지막 연락 ${days}일 전` : '오늘 연락한 곳') : '연락 기록 없음'))
  return { record, why, last, days, title, said: saidOf(record).screen, text: due && due.why === why ? due.text : againText(why, record, sender, { last, days, tries }), tries }
}

/** 하루 몇 곳 한도에 세지 않는 것 — 다시 연락하기로 한 날 · 늦은 첫 연락으로 보낸 것(보낸 기록의 글로 가른다) */
const FREE_SENT = /다시 연락하기로 한 날|아직 연락 전/
const sentFree = (r: ClientOpsRecord, today: string): boolean => r.activity.some((a) => a.text.includes(`— ${AGAIN_LOG}`) && FREE_SENT.test(a.text) && dayOf(a.at) === today)

/** '보낼 안내' 에 오늘 올릴 것 — 하루 몇 곳만(오늘 이미 보낸 만큼 뺀다) */
export function recontactsToday(records: readonly ClientOpsRecord[], today: string, sender = '', touch?: ReadonlyMap<string, ContactTouch> | null): Recontact[] {
  const list = recontacts(records, today, sender, touch).filter((x) => !againBoardOnly(x))
  const done = records.filter((r) => dayOf(r.notices?.[`again:${today}`]) === today && !sentFree(r, today)).length
  let room = Math.max(0, AGAIN_PER_DAY - done)
  return list.filter((x) => x.why === 'late' || x.why === 'planned' || room-- > 0)
}

/** 이번엔 넘기기 — 한 달 뒤에 다시 */
export function withAgainSkipped(record: ClientOpsRecord, now: string): ClientOpsRecord {
  return { ...record, decided: { ...(record.decided ?? {}), [AGAIN_SKIP_KEY]: { a: 'no', at: now } } }
}
