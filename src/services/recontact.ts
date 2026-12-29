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
import { APPT_DONE_KEY } from './apptDue'
import { josa } from '../lib/josa'
import { topicsIn } from './askedTopics'
import { customerWho } from './customerWho'
import { openRequests } from './docRequests'
import { missesOf } from './missed'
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

/** 고객과 말을 주고받은 글인가 — 만남 · 통화 · 글 · 보내 드린 것 */
const TALKED =
  /미팅|상담|방문|회의|만남|만났|만나\s*(?:뵙|고)|뵙|뵀|뵈었|면담|찾아\s*(?:갔|뵈|뵙)|다녀\s*(?:옴|왔|와)|통화|전화(?!\s*번호)|연락(?!처)|카톡|(?<![가-힣])톡(?:\s|으로|을|드|보|남)|문자|메일|회신|답장|(?:견적서?|제안서?|소개서|진단서|계약서|자료)(?:를|을)?\s*(?:보내|보냄|전달|드림|드렸)/
/** 만남 · 통화에 딸린 일('미팅 자료 만들기 · 통화 녹음 정리 · 회의실 예약 · 문자 발송 업체 비교') — 연락 그 자체가 아니다 */
const SIDE_WORK = /(?:미팅|상담|방문|회의|통화|전화|문자|메일|카톡|연락)\s*(?:용\s*|할\s*)?(?:실\s*예약|실(?![가-힣])|자료|준비|날짜|일정|장소|시간|녹음|예약|비용|발송\s*업체|업체|양식|문구|대본|스크립트|교육)/g
/** 지난 일로 적은 말('통화함 · 완료 · 설명드림 · 주시기로') — 앞으로 할 일이 같이 적혀 있어도 연락한 것이다 */
const PAST = /했|하심|하셨|(?<![가-힣])함(?![가-힣])|[화의담문팅]함|완료|다녀|드림|드렸|왔|옴(?![가-힣])|받음|받았|나눔|나눴|뵀|뵈었|만났|만남(?:\s|$)|보냄|보냈|전달(?:함|했|\s*$)|끝|기로|라고|다고|한대|[가-힣]대(?:요)?(?:\s|[.,]|$)/
/** 앞으로 할 일을 적어 둔 글 */
const PLAN = /잡기|잡아|예정|준비|할\s*것|하기\s*$|드리기\s*$|해야|내일|모레|다음\s*(?:주|달)/
/** 걸었지만 닿지 못한 것(D-1027) — 연락한 것으로 세지 않는다 */
const MISSED = /(?:전화|통화|연락)[^.,]{0,12}(?:안|못)\s*(?:받|됐|됨|돼|되|함|했)|부재\s*중|부재(?=\s|$)|무응답|못\s*(?:만났|만남|만나|뵀|뵙|뵘)|헛걸음/

/** 업무 일기 한 줄이 고객과의 연락인가 — todo 는 끝낸 할 일 */
function talkedLine(head: string, todo: boolean): boolean {
  if (MISSED.test(head)) return false
  const rest = head.replace(SIDE_WORK, ' ')
  return TALKED.test(rest) && (todo || PAST.test(rest) || !PLAN.test(rest))
}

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
      // 약속 결과('했어요') · 제안 뒤 '전달 · 반응 확인' 을 끝낸 것도 연락한 것이다
      const key = j.serviceKey ?? ''
      const said = key === APPT_DONE_KEY || key.startsWith('pitch:') || (j.entryType === 'call' ? !MISSED.test(head) : talkedLine(head, todo))
      if (day && day <= today && day > cur.last && said) cur.last = day
    }
    out.set(j.clientId, cur)
  }
  return out
}

const CONTACT_KINDS = new Set(['care', 'appt', 'notice'])
const CONTACT_TEXT = /^(?:약속 (?:옮김|취소)|\d차 미팅 기록)/

/**
 * 제안이 고객에게 나간 날 — 저장할 때마다 바뀌는 날(proposal.at)이 아니라 지금 상태 · 상품 수로 처음 저장한 날.
 * 금액 · 월납만 고친 저장은 새로 연락한 것이 아니다. 아직 안 나간 제안(초안)은 ''.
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
  }
  return day
}

/** 실제로 고객과 말을 주고받은 마지막 날 — 기록을 고친 날(updatedAt)은 아니다 */
export function lastContact(record: ClientOpsRecord, touch?: ContactTouch): string {
  const s = record.sales
  const days: string[] = [touch?.last ?? '', dayOf(record.care?.lastContactAt)]
  for (const m of s?.meetings ?? []) days.push(dayOf(m.at))
  // 단계를 옮긴 것은 그만큼 이야기가 오갔다는 뜻 — 등록한 날(처음 단계)은 아니다
  if (s && (s.history.length > 1 || s.stage !== 'lead')) days.push(dayOf(s.movedAt))
  days.push(offerOutOn(record))
  for (const a of record.activity) {
    if (a.text.includes(`— ${AGAIN_LOG}`)) continue
    if (CONTACT_KINDS.has(a.kind) || CONTACT_TEXT.test(a.text)) days.push(dayOf(a.at))
  }
  for (const [k, v] of Object.entries(record.notices ?? {})) if (!k.startsWith('again:')) days.push(dayOf(v))
  // 서류를 부탁한 날 · 고객이 보내 준 날(처음 등록하며 넣은 서류는 아니다)
  for (const q of record.docRequests ?? []) days.push(dayOf(q.sentAt), dayOf(q.resentAt), dayOf(q.closedAt), ...q.items.map((x) => dayOf(x.doneAt)))
  const made = dayOf(record.createdAt)
  for (const u of record.docUploads ?? []) if (u.placed.length && dayOf(u.at) > made) days.push(dayOf(u.at))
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

/** 상담을 먼저 신청한 분인가 — 상담 링크로 직접 신청했거나, 유입 경로에 신청 · 문의라고 적어 둔 곳 */
export const appliedFirst = (record: ClientOpsRecord): boolean => cameByLink(record) || /신청|상담\s*링크|문의/.test(record.sales?.source ?? '')

/** 고객 글에는 제안 상품 이름을 쓰지 않는다 — '가지급금 정리 · 가업승계' 같은 이름은 남이 볼 수 있다(이름은 화면 줄에만) */
function bodyOf(why: AgainWhy, record: ClientOpsRecord, o: { plan: string; asked: string; last: string; days: number; tries: number }): string {
  const { plan, asked } = o
  const p = record.sales?.proposal
  const planAsk = plan ? `지난번에 말씀하신 ${josa(plan, '은/는')} 어떻게 되어 가시는지 궁금해 연락드립니다.` : ''
  const NEW = '한번 인사드리고 회사 이야기를 들어 보고 싶어 연락드립니다.'
  // 다시 연락하기로 한 날 — 약속했다고 쓰지 않는다(부재중이라 내가 적어 둔 것일 수도 있다)
  if (why === 'planned') return planAsk || (o.last ? '지난번 연락드린 일로 다시 인사드립니다. 요즘 회사는 어떠신지 궁금합니다.' : appliedFirst(record) ? '상담 신청해 주신 일로 다시 연락드립니다.' : NEW)
  if (why === 'late') return o.days > 3 ? '상담 신청해 주셨는데 연락이 늦었습니다. 남겨 주신 내용으로 말씀 나누고 싶어 연락드립니다.' : '상담 신청해 주셔서 감사합니다. 남겨 주신 내용으로 말씀 나누고 싶어 연락드립니다.'
  if (why === 'hello') return `${asked ? `${asked} 이야기로 상담 신청해 주신 일로` : '상담 신청해 주신 일로'} ${o.tries > 0 ? '' : '다시 '}연락드립니다.`
  if (why === 'offer' && p)
    return p.status === '조건 조율' || p.status === '계약 예정' ? '지난번에 말씀 나눈 건은 어떻게 생각하고 계신지 궁금해 연락드립니다.' : '지난번에 말씀드린 제안은 살펴보셨는지 궁금해 연락드립니다.'
  if (why === 'never') return NEW
  return planAsk || '지난번 연락드린 뒤로 시간이 지나 다시 인사드립니다. 요즘 회사는 어떠신지 궁금합니다.'
}

/** 고객에게 보낼 글 — 부르는 말은 customerWho 한 곳 */
export function againText(why: AgainWhy, record: ClientOpsRecord, sender: string, o: { last: string; days: number; tries: number }): string {
  const { plan, asked } = saidOf(record)
  const tries = o.tries
  const me = sender.trim()
  return [`안녕하세요, ${customerWho(record)}.${me ? ` ${me}입니다.` : ''}`, `${tries > 0 ? '한 번 더 연락드립니다. ' : ''}${bodyOf(why, record, { plan, asked, ...o })}`, CLOSE].join('\n')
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

function titleOf(why: AgainWhy, days: number, record: ClientOpsRecord): string {
  switch (why) {
    case 'planned':
      return days > 0 ? `다시 연락하기로 한 날 · ${days}일 지남` : '오늘 다시 연락하기로 한 날'
    case 'late':
      return `상담 신청한 지 ${days}일 · 아직 연락 전`
    case 'offer':
      return `${offerName(record)}제안 뒤 ${days}일 · 연락 없음`
    case 'hello':
      return `첫 인사 보낸 지 ${days}일 · 그 뒤 연락 없음`
    case 'hold':
      return `보류 · 마지막 연락 ${days}일 전`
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
    title: titleOf(why, days, record),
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
  if (skipped && between(skipped, today) < AGAIN_QUIET_DAYS) return null

  const last = lastContact(record, touch)
  const tries = agains.filter((d) => d > last).length
  if (tries >= AGAIN_TRIES) return null
  const quiet = last ? between(last, today) : 0
  /** 늦은 첫 연락 — 이미 한 번 보냈으면 '아직 연락 전 · 연락이 늦었습니다' 가 아니라 답을 기다리는 곳이다 */
  const lateOr = (days: number): Recontact => (tries > 0 ? { ...make('hello', '', days, tries), title: `첫 연락 보낸 지 ${between(lastAgain, today)}일 · 답 없음` } : make('late', '', days, tries))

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
    if (!last && cameByLink(record)) return { ...make('hello', '', gap, tries), title: `전화 ${miss.n}번 안 받으심 · ${gap}일 전` }
  }
  if (!last) {
    const since = dayOf(record.createdAt)
    const old = since ? between(since, today) : 0
    if (old < AGAIN_DAYS.never) return null
    return appliedFirst(record) ? lateOr(old) : make('never', '', old, tries)
  }
  if (stage === 'lost') return quiet >= AGAIN_DAYS.lost ? make('lost', last, quiet, tries) : null
  if (stage === 'hold') return quiet >= AGAIN_DAYS.hold ? make('hold', last, quiet, tries) : null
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

/** 이 업체에 보낼 다시 연락 글을 지금 — 아직 그럴 때가 아니어도(말로 달라고 했을 때 · 계약 전 업체만) */
export function recontactNow(record: ClientOpsRecord, today: string, sender = '', touch?: ContactTouch): Recontact | null {
  const due = recontactOf(record, today, sender, touch)
  if (due || record.archivedAt || contractStageOf(record.status) !== 'pre' || salesStageOf(record) === 'contracted') return due
  const last = lastContact(record, touch)
  const why: AgainWhy = !last ? (appliedFirst(record) ? 'late' : 'never') : offerSent(record.sales?.proposal?.status) ? 'offer' : 'talk'
  const made = dayOf(record.createdAt)
  const days = last ? between(last, today) : made ? Math.max(0, between(made, today)) : 0
  return { record, why, last, days, title: last ? (days > 0 ? `마지막 연락 ${days}일 전` : '오늘 연락한 곳') : '연락 기록 없음', said: saidOf(record).screen, text: againText(why, record, sender, { last, days, tries: 0 }), tries: 0 }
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
