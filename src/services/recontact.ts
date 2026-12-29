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
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import type { JournalEntry } from '../types/bridge'
import { localDateOf } from '../lib/appClock'
import { josa } from '../lib/josa'
import { topicsIn } from './askedTopics'
import { customerWho } from './customerWho'
import { openRequests } from './docRequests'
import { HELLO_NEXT_ACTION, cameByLink, isFirstCall, leftWords } from './leftWords'
import { offerSent } from './pitchState'
import { salesStageOf } from './salesPipeline'
import { scenarioAnswer, type QuestionKey } from './scenarioAnswers'

export type AgainWhy = 'planned' | 'late' | 'offer' | 'hello' | 'talk' | 'hold' | 'lost' | 'never'

/** 마지막 연락 뒤 며칠이 지나면 다시 연락할까 */
export const AGAIN_DAYS: Readonly<Record<Exclude<AgainWhy, 'planned' | 'late'>, number>> = { offer: 14, hello: 7, talk: 30, hold: 30, lost: 90, never: 60 }
/** 다시 연락한(또는 이번엔 넘긴) 뒤 며칠 동안 조용히 두나 */
export const AGAIN_QUIET_DAYS = 30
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

const TALKED = /미팅|상담|방문|회의|만남|만났|면담|찾아\s*(?:갔|뵈)|통화|전화(?!\s*번호)|연락(?!처)|카톡|문자|메일|회신|답장/
/** 앞으로 할 일을 적어 둔 글 */
const PLAN = /잡기|잡아|예정|준비|할\s*것|하기\s*$|드리기\s*$/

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
      if (day && day <= today && day > cur.last && (j.entryType === 'call' || (j.serviceKey ?? '').startsWith('pitch:reply') || (TALKED.test(head) && (todo || !PLAN.test(head))))) cur.last = day
    }
    out.set(j.clientId, cur)
  }
  return out
}

const CONTACT_KINDS = new Set(['care', 'appt', 'notice'])
const CONTACT_TEXT = /^(?:약속 (?:옮김|취소)|제안 저장|\d차 미팅 기록)/

/** 실제로 고객과 말을 주고받은 마지막 날 — 기록을 고친 날(updatedAt)은 아니다 */
export function lastContact(record: ClientOpsRecord, touch?: ContactTouch): string {
  const s = record.sales
  const days: string[] = [touch?.last ?? '', dayOf(record.care?.lastContactAt)]
  for (const m of s?.meetings ?? []) days.push(dayOf(m.at))
  // 단계를 옮긴 것은 그만큼 이야기가 오갔다는 뜻 — 등록한 날(처음 단계)은 아니다
  if (s && (s.history.length > 1 || s.stage !== 'lead')) days.push(dayOf(s.movedAt))
  if (s?.proposal && offerSent(s.proposal.status)) days.push(dayOf(s.proposal.at))
  for (const a of record.activity) {
    if (a.text.includes(`— ${AGAIN_LOG}`)) continue
    if (CONTACT_KINDS.has(a.kind) || CONTACT_TEXT.test(a.text)) days.push(dayOf(a.at))
  }
  for (const [k, v] of Object.entries(record.notices ?? {})) if (!k.startsWith('again:')) days.push(dayOf(v))
  for (const q of record.docRequests ?? []) days.push(dayOf(q.sentAt), dayOf(q.resentAt))
  return days.filter(Boolean).sort().at(-1) ?? ''
}

/** 다시 연락한 날들(보낸 것으로 적은 것 · 예전 '다시 연락 문구 복사') */
function againDays(record: ClientOpsRecord): string[] {
  const out = Object.entries(record.notices ?? {}).filter(([k]) => k.startsWith('again:')).map(([, v]) => dayOf(v))
  for (const a of record.activity) if (a.text === '다시 연락 문구 복사') out.push(dayOf(a.at))
  return [...new Set(out.filter(Boolean))].sort()
}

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

function saidOf(record: ClientOpsRecord): { screen: string; plan: string; asked: string } {
  const plans = yes(record, PLAIN)
  const left = leftWords(record)
  // 신청한 분이 직접 적은 말일 때만 — 내가 적은 고민을 '물어보신 것' 이라고 하지 않는다
  const asked = left?.label === '남긴 말' ? topicsIn(left.text).filter((t) => ASKED_OK.has(t)) : []
  const all = [...plans, ...yes(record, QUIET)]
  return { screen: all.slice(0, 3).join(' · '), plan: plans[0] ?? '', asked: asked[0] ?? '' }
}

/* ------------------------------------------------------------------ */
/* 보낼 글                                                               */
/* ------------------------------------------------------------------ */

const CLOSE = '편하신 때 10분쯤 통화 괜찮으실까요? 지금이 어려우시면 언제쯤 다시 연락드리면 좋을지만 알려 주세요. 감사합니다.'

function bodyOf(why: AgainWhy, record: ClientOpsRecord, plan: string, asked: string): string {
  const p = record.sales?.proposal
  if (why === 'planned') return `지난번에 다시 연락드리기로 해서 연락드립니다.${plan ? ` 말씀하신 ${josa(plan, '은/는')} 어떻게 되어 가시는지도 궁금합니다.` : ''}`
  if (why === 'late') return '상담 신청해 주셨는데 연락이 늦었습니다. 남겨 주신 내용으로 말씀 나누고 싶어 연락드립니다.'
  if (why === 'hello') return `${asked ? `${asked} 이야기로 상담 신청해 주신 일로` : '상담 신청해 주신 일로'} 다시 연락드립니다.`
  if (why === 'offer' && p) {
    const names = (p.packages ?? []).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean)
    const what = names.length > 2 ? `${names.slice(0, 2).join(' · ')} 등` : names.join(' · ')
    return p.status === '조건 조율' || p.status === '계약 예정'
      ? `지난번에 말씀 나눈 ${what ? `${what} ` : ''}건은 어떻게 생각하고 계신지 궁금해 연락드립니다.`
      : `지난번에 말씀드린 ${what ? `${what} ` : ''}제안은 살펴보셨는지 궁금해 연락드립니다.`
  }
  if (why === 'never') return '한번 인사드리고 회사 이야기를 들어 보고 싶어 연락드립니다.'
  if (plan) return `지난번에 말씀하신 ${josa(plan, '은/는')} 어떻게 되어 가시는지 궁금해 연락드립니다.`
  return '지난번 연락드린 뒤로 시간이 지나 다시 인사드립니다. 요즘 회사는 어떠신지 궁금합니다.'
}

/** 고객에게 보낼 글 — 부르는 말은 customerWho 한 곳 */
export function againText(why: AgainWhy, record: ClientOpsRecord, sender: string, tries: number): string {
  const { plan, asked } = saidOf(record)
  const me = sender.trim()
  return [`안녕하세요, ${customerWho(record)}.${me ? ` ${me}입니다.` : ''}`, `${tries > 0 ? '한 번 더 연락드립니다. ' : ''}${bodyOf(why, record, plan, asked)}`, CLOSE].join('\n')
}

/* ------------------------------------------------------------------ */
/* 고르기                                                                */
/* ------------------------------------------------------------------ */

const AGAIN_TODO = /다시\s*(?:연락|전화|통화)/

function titleOf(why: AgainWhy, days: number): string {
  switch (why) {
    case 'planned':
      return days > 0 ? `다시 연락하기로 한 날 · ${days}일 지남` : '오늘 다시 연락하기로 한 날'
    case 'late':
      return `상담 신청한 지 ${days}일 · 아직 연락 전`
    case 'offer':
      return `제안드린 지 ${days}일 · 그 뒤 연락 없음`
    case 'hello':
      return `첫 인사 보낸 지 ${days}일 · 그 뒤 연락 없음`
    case 'hold':
      return `보류한 지 ${days}일`
    case 'lost':
      return `마지막 연락 ${days}일 전 · 이탈`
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
    title: titleOf(why, days),
    said: saidOf(record).screen,
    text: againText(why, record, sender, tries),
    tries,
  })

  // ① 다시 연락하기로 한 날 — 그날부터 2주까지
  if (next && due && AGAIN_TODO.test(next) && !isFirstCall(next)) {
    const late = between(due, today)
    if (late <= 14) return lastAgain >= due || skipped >= due ? null : make('planned', lastContact(record, touch), late, 0)
  } else if (next && due && !isFirstCall(next)) {
    // 결과를 안 적은 지난 약속 — [결과 남기기] 가 맡는다
    return null
  }
  // 앞으로 할 일이 잡혀 있거나 서류를 기다리는 중이면 그 일이 맡는다
  if (touch?.open || openRequests(record).length > 0) return null
  if (lastAgain && between(lastAgain, today) < AGAIN_QUIET_DAYS) return null
  if (skipped && between(skipped, today) < AGAIN_QUIET_DAYS) return null

  const last = lastContact(record, touch)
  const tries = agains.filter((d) => d > last).length
  if (tries >= AGAIN_TRIES) return null
  const quiet = last ? between(last, today) : 0

  // ② 상담 신청 링크로 들어온 분 — 첫 인사를 못 보냈거나(늦음) · 보냈는데 답이 없거나
  if (next === HELLO_NEXT_ACTION && due && stage === 'lead') {
    const greeted = dayOf(record.notices?.[`hello:${due}`])
    if (!greeted && !last) {
      const waited = between(due, today)
      return waited > 14 ? make('late', '', waited, tries) : null
    }
    if (greeted && last <= greeted) return quiet >= AGAIN_DAYS.hello ? make('hello', last, quiet, tries) : null
  }
  if (!last) {
    const since = dayOf(record.createdAt)
    const old = since ? between(since, today) : 0
    if (old < AGAIN_DAYS.never) return null
    return make(cameByLink(record) ? 'late' : 'never', '', old, tries)
  }
  if (stage === 'lost') return quiet >= AGAIN_DAYS.lost ? make('lost', last, quiet, tries) : null
  if (stage === 'hold') return quiet >= AGAIN_DAYS.hold ? make('hold', last, quiet, tries) : null
  if (offerSent(record.sales?.proposal?.status)) {
    // 제안한 날이 아니라 마지막으로 이야기한 날부터 — '제안드린 지' 는 제안한 뒤 다른 연락이 없을 때만
    const at = dayOf(record.sales?.proposal?.at)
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

/** 이 업체에 보낼 다시 연락 글을 지금 — 아직 그럴 때가 아니어도(말로 달라고 했을 때 · 계약 전 업체만) */
export function recontactNow(record: ClientOpsRecord, today: string, sender = '', touch?: ContactTouch): Recontact | null {
  const due = recontactOf(record, today, sender, touch)
  if (due || record.archivedAt || contractStageOf(record.status) !== 'pre' || salesStageOf(record) === 'contracted') return due
  const last = lastContact(record, touch)
  const why: AgainWhy = !last ? 'never' : offerSent(record.sales?.proposal?.status) ? 'offer' : 'talk'
  const days = last ? between(last, today) : 0
  return { record, why, last, days, title: last ? (days > 0 ? `마지막 연락 ${days}일 전` : '오늘 연락한 곳') : '연락 기록 없음', said: saidOf(record).screen, text: againText(why, record, sender, 0), tries: 0 }
}

/** '보낼 안내' 에 오늘 올릴 것 — 하루 몇 곳만(오늘 이미 보낸 만큼 뺀다) */
export function recontactsToday(records: readonly ClientOpsRecord[], today: string, sender = '', touch?: ReadonlyMap<string, ContactTouch> | null): Recontact[] {
  const list = recontacts(records, today, sender, touch).filter((x) => !againBoardOnly(x))
  const done = records.filter((r) => dayOf(r.notices?.[`again:${today}`]) === today).length
  let room = Math.max(0, AGAIN_PER_DAY - done)
  return list.filter((x) => x.why === 'late' || x.why === 'planned' || room-- > 0)
}

/** 이번엔 넘기기 — 한 달 뒤에 다시 */
export function withAgainSkipped(record: ClientOpsRecord, now: string): ClientOpsRecord {
  return { ...record, decided: { ...(record.decided ?? {}), [AGAIN_SKIP_KEY]: { a: 'no', at: now } } }
}
