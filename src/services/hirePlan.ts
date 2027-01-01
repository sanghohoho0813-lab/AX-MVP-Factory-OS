/**
 * D-1107 뽑기 전에 챙기기 — 상담에서 들은 채용 · 정규직 전환 · 육아휴직 계획을 그때까지 챙긴다.
 *
 * 청년 채용 · 정규직 전환 · 시니어 인턴십 · 새일여성인턴은 **먼저 뽑거나 먼저 바꾸면 못 받는다**. 대본은 '언제쯤 · 몇 분' 을 묻게 해 놓고
 * 들은 답을 둘 곳이 없어, 고객이 이미 뽑은 뒤에야 알게 됐다.
 *   ① 들은 계획을 적는다(말 · 창) → ② 그달 한 달 전부터 오늘 '보낼 안내' 에 '뽑기 전에 챙기실 것' → ③ 그달이 되면 참여 신청을 냈는지
 *   → ④ 그달이 지나면 뽑으셨는지 → ⑤ 뽑은 날을 적으면 남은 기한(청년은 뽑은 날부터 석 달)과 받을 서류.
 *
 *  - 직원 이름은 적지 않는다(몇 명 · 언제만). 고객 글에 금액 · '받으실 수 있습니다' 라는 약속은 쓰지 않는다 — 신청은 회사가 직접 한다.
 *  - 신청 시점 · 기한의 숫자는 규칙표(claimRules · hireWindow)가 준다. 올해 기준을 원문으로 보지 못한 지원금은 '다시 확인해 드리겠다' 고 쓴다.
 *  - 새 표 · 새 DB 칸 0(업체 기록 payload 안의 목록 하나). 구독 고객에게는 아직 닫혀 있다(고용지원금 묶음).
 * 규칙으로 정한다(AI 아님).
 */
import type { ClientOpsRecord, HirePlan, HirePlanKind } from '../types/clientOps'
import { isCustomerAudience } from '../config/customerAudience'
import { localDateOf } from '../lib/appClock'
import { josa } from '../lib/josa'
import { claimRuleOf } from '../tools/employment/lib/claimRules'
import { CONVERT_MIN, CONVERT_SMALL_MAX, CONVERT_YOUTH, YOUTH_JUMP_MIN_INSURED, YOUTH_RULE_KNOWN_UNTIL, hireWindowOf } from '../tools/employment/lib/hireWindow'
import { youthRegionOf } from '../tools/employment/lib/youthRegion'
import { customerWho } from './customerWho'
import { awaitedNames, slotsFor } from './docRequests'
import { uploadHintLines } from './uploadHint'
import { cutPlans, isPlanDay, otherStaff, planCount, planKindOf, planWhenText, type HireSaid } from './hirePlanShape'
import type { TalkAnswer } from './homeAsk/homeTalk'
import { leftAs } from './leftClient'
import { planStaffLine } from './staffSteps'
import { scenarioAnswer, withScenarioAnswer, type QuestionKey } from './scenarioAnswers'

export interface PlanKindInfo {
  kind: HirePlanKind
  /** 고르는 칩 */
  chip: string
  /** '청년 2명' 의 앞말 */
  who: string
  /** '청년 2명 채용' 의 뒷말 */
  what: string
  /** 지난 뒤 묻는 말 */
  ask: string
  did: string
  /** 끝난 날 칸 이름 */
  dayLabel: string
  /** 규칙표 열쇠 — 누구를 뽑을지 모르면 '' */
  program: string
  programName: string
  q: QuestionKey
  /** 먼저 신청해야 하는가(뽑거나 바꾼 뒤에는 늦는 것) */
  applyFirst: boolean
}

export const PLAN_KINDS: readonly PlanKindInfo[] = [
  { kind: 'youth', chip: '청년', who: '청년', what: '채용', ask: '뽑으셨나요?', did: '뽑았어요', dayLabel: '출근한 날', program: 'youth_jump', programName: '청년일자리도약장려금', q: 'hireYouth', applyFirst: true },
  { kind: 'hire', chip: '아직 몰라요', who: '직원', what: '채용', ask: '뽑으셨나요?', did: '뽑았어요', dayLabel: '출근한 날', program: '', programName: '', q: 'hireAny', applyFirst: false },
  { kind: 'senior', chip: '만 60세 이상', who: '만 60세 이상', what: '채용', ask: '뽑으셨나요?', did: '뽑았어요', dayLabel: '출근한 날', program: 'senior_intern', programName: '시니어 인턴십', q: 'hireSenior', applyFirst: true },
  { kind: 'woman', chip: '경력단절 여성', who: '경력단절 여성', what: '채용', ask: '뽑으셨나요?', did: '뽑았어요', dayLabel: '출근한 날', program: 'saeil_women', programName: '새일여성인턴', q: 'hireWoman', applyFirst: true },
  { kind: 'disabled', chip: '장애인', who: '장애인', what: '채용', ask: '뽑으셨나요?', did: '뽑았어요', dayLabel: '출근한 날', program: 'disabled_emp', programName: '장애인 고용장려금', q: 'hireDisabled', applyFirst: false },
  { kind: 'convert', chip: '계약직을 정규직으로', who: '계약직', what: '정규직 전환', ask: '정규직으로 바꾸셨나요?', did: '바꿨어요', dayLabel: '정규직이 된 날', program: 'regular_convert', programName: '정규직 전환 지원금', q: 'contract', applyFirst: true },
  { kind: 'leave', chip: '육아휴직', who: '직원', what: '육아휴직', ask: '휴직을 시작하셨나요?', did: '시작했어요', dayLabel: '휴직을 시작한 날', program: 'parental_leave', programName: '육아휴직 지원금', q: 'childcare', applyFirst: false },
]
const INFO = new Map(PLAN_KINDS.map((k) => [k.kind, k]))
export const planInfo = (kind: HirePlanKind): PlanKindInfo => INFO.get(kind) ?? PLAN_KINDS[1]

const DAY = /^\d{4}-\d{2}-\d{2}$/
const pad = (n: number) => String(n).padStart(2, '0')
const gap = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
export const planStart = (p: Pick<HirePlan, 'when'>): string => (!p.when ? '' : p.when.length === 7 ? `${p.when}-01` : p.when)
export const planEnd = (p: Pick<HirePlan, 'when'>): string =>
  !p.when ? '' : p.when.length === 7 ? `${p.when}-${pad(new Date(Date.UTC(Number(p.when.slice(0, 4)), Number(p.when.slice(5, 7)), 0)).getUTCDate())}` : p.when

const people = (p: Pick<HirePlan, 'kind' | 'count'>): string => `${planInfo(p.kind).who}${p.count ? ` ${p.count}명` : ''}`
/** '청년 2명 채용' · '계약직 1명 정규직 전환' · '직원 1명 육아휴직' */
export const planWhat = (p: Pick<HirePlan, 'kind' | 'count'>): string => `${people(p)} ${planInfo(p.kind).what}`
/** '3월 · 청년 2명 채용' · '청년 채용 · 때는 아직' */
export const planTitle = (p: Pick<HirePlan, 'kind' | 'count' | 'when'>, today: string): string => (p.when ? `${planWhenText(p.when, today)} · ${planWhat(p)}` : `${planWhat(p)} · 때는 아직`)

/** 남은 계획 — 이른 것부터(때를 모르는 것은 뒤) */
export const openPlans = (record: Partial<Pick<ClientOpsRecord, 'hirePlans'>>): HirePlan[] =>
  (record.hirePlans ?? []).filter((p) => p.status === 'planned').sort((a, b) => (planStart(a) || '9999').localeCompare(planStart(b) || '9999'))

/** 새일여성인턴은 직원 5명 이상인 회사만(규칙표 saeil_women) */
const WOMAN_MIN = 5
/** 직원 수 — 회사 정보에 적힌 숫자 그대로(모르면 null) */
const staffOf = (record: Pick<ClientOpsRecord, 'employeeCount'>): number | null => {
  const m = /\d+/.exec(String(record.employeeCount ?? '').replace(/,/g, ''))
  return m ? Number(m[0]) : null
}
/** 회사 조건 때문에 이 지원금 이야기를 꺼내지 않는 계획(까닭은 planOutText) */
export const planOut = (record: Pick<ClientOpsRecord, 'employeeCount'>, kind: HirePlanKind): boolean => {
  const n = staffOf(record)
  return n !== null && ((kind === 'convert' && n < CONVERT_MIN) || (kind === 'woman' && n < WOMAN_MIN))
}

export const planOutText = (kind: HirePlanKind): string => (kind === 'woman' ? `직원이 ${WOMAN_MIN}명이 안 되는 회사는 새일여성인턴 대상이 아니에요` : `직원이 ${CONVERT_MIN}명이 안 되는 회사는 정규직 전환 지원 대상이 아니에요`)

/* ------------------------------------------------------------------ */
/* 적기 · 고치기                                                         */
/* ------------------------------------------------------------------ */

const put = (record: ClientOpsRecord, list: HirePlan[]): ClientOpsRecord => ({ ...record, hirePlans: cutPlans(list) })

export interface PlanInput {
  kind: HirePlanKind
  count: number | null
  when: string
  said?: string
  /** 맞는 계획인지 아직 모른다 — 확인하기 전에는 안내하지 않는다 */
  maybe?: boolean
}

const answerYes = (record: ClientOpsRecord, kind: HirePlanKind, at: string): ClientOpsRecord => {
  const q = planInfo(kind).q
  return scenarioAnswer(record, q) === 'yes' ? record : withScenarioAnswer(record, q, 'yes', at)
}

/** 두 기기에서 같은 말을 적어도 한 줄이 되게 — 같은 날 같은 계획은 같은 이름 */
function newId(list: readonly HirePlan[], p: PlanInput, at: string): string {
  const base = `hp_${p.kind}_${p.when || 'x'}_${planCount(p.count) ?? 0}_${localDateOf(at) || at.slice(0, 10)}`
  for (let i = 1; ; i += 1) {
    const id = i === 1 ? base : `${base}_${i}`
    if (!list.some((x) => x.id === id)) return id
  }
}

/** 새 계획을 적거나(id 없음) 있던 계획을 고친다 */
export function withPlan(record: ClientOpsRecord, input: PlanInput, at: string, id?: string): ClientOpsRecord {
  const list = record.hirePlans ?? []
  const was = id ? list.find((p) => p.id === id) : undefined
  if (id && !was) return record
  const row: HirePlan = {
    ...(was ?? { id: newId(list, input, at), at, status: 'planned' as const }),
    kind: input.kind,
    count: planCount(input.count),
    when: input.when,
    ...(input.said ? { said: input.said.slice(0, 80) } : {}),
    updatedAt: at,
  }
  // 사람이 고쳐 적었으면 확인을 마친 것이다
  delete row.recheck
  if (input.maybe) row.recheck = { on: localDateOf(at) || at.slice(0, 10), said: (input.said ?? '').slice(0, 80), maybe: true }
  // 누구를 뽑는지가 바뀌면 신청할 것도 다르다 — 예전 갈래로 낸 참여 신청은 이 계획의 것이 아니다
  if (was && was.kind !== input.kind) delete row.appliedOn
  // 때를 새로 적었거나 사람이 창에서 고쳐 저장했으면 '이미 뽑으셨대' 는 이 계획 이야기가 아니다
  if (was && (was.when !== input.when || !input.said)) delete row.toldDoneOn
  const next = put(record, was ? list.map((p) => (p.id === was.id ? row : p)) : [row, ...list])
  // '직원 채용' 이 '청년 채용' 으로 정해졌으면 예전 답(직원 채용 계획)은 거둔다
  const done = was && was.kind !== input.kind ? settleAnswer(next, was.kind, at, null) : next
  return input.maybe ? done : answerYes(done, input.kind, at)
}

/** 같은 갈래의 남은 계획이 더 없으면 '계획 있음' 답을 거둔다 — 끝난 일을 계획이라고 다시 말하지 않게 */
function settleAnswer(record: ClientOpsRecord, kind: HirePlanKind, at: string, said: 'no' | null): ClientOpsRecord {
  // 계약직 · 육아휴직 직원은 계획이 끝나도 있을 수 있다 — 채용 계획만
  if (kind === 'convert' || kind === 'leave') return record
  if (openPlans(record).some((p) => p.kind === kind)) return record
  return withScenarioAnswer(record, planInfo(kind).q, said, at)
}

/** 뽑았다 · 바꿨다 · 휴직을 시작했다 — 3명 가운데 1명만 뽑았으면 남은 2명은 계획에 남긴다(때는 아직) */
export function withPlanDone(record: ClientOpsRecord, id: string, doneOn: string, count: number | null, at: string): ClientOpsRecord {
  const p = (record.hirePlans ?? []).find((x) => x.id === id)
  if (!p || !isPlanDay(doneOn)) return record
  const n = planCount(count) ?? p.count
  const short = p.count !== null && n !== null && n < p.count ? p.count - n : 0
  // '한 명 뽑으셨대요, 한 명은 5월에 뽑으신대요' — 같은 날 들은 나머지 사람 이야기가 이미 한 줄이면 또 만들지 않는다
  const told = short && p.toldDoneOn ? openPlans(record).find((x) => x.id !== id && (x.kind === p.kind || x.kind === 'hire') && x.count === short && localDateOf(x.at) === p.toldDoneOn) : undefined
  const rest = told ? 0 : short
  const rows = (record.hirePlans ?? []).map((x) => {
    if (told && x.id === told.id && x.kind !== p.kind) return { ...x, kind: p.kind, updatedAt: at }
    if (x.id !== id) return x
    const row: HirePlan = { ...x, status: 'done', doneOn, count: n, updatedAt: at }
    delete row.toldDoneOn
    delete row.recheck
    return row
  })
  const left: HirePlan[] = rest ? [{ id: rows.some((x) => x.id === `${id}_r`) ? newId(rows, { kind: p.kind, count: rest, when: '' }, at) : `${id}_r`, kind: p.kind, count: rest, when: '', status: 'planned', ...(p.appliedOn ? { appliedOn: p.appliedOn } : {}), at, updatedAt: at }] : []
  const next = put(record, [...left, ...rows])
  // 뽑기 전 안내를 이미 보냈으면 남은 사람 몫으로 같은 글을 또 보내지 않는다
  const sent = record.notices?.[planNoticeKey(p)]
  if (left.length && sent) next.notices = { ...record.notices, [planNoticeKey(left[0])]: sent }
  return settleAnswer(next, p.kind, at, null)
}
/** 다 뽑지 않아 계획에 남는 사람 수 */
export const planRest = (p: Pick<HirePlan, 'count'>, done: number | null): number => (p.count !== null && planCount(done) !== null && (done as number) < p.count ? p.count - (done as number) : 0)

/** 안 하기로 했다 */
export function withPlanOff(record: ClientOpsRecord, id: string, at: string): ClientOpsRecord {
  const p = (record.hirePlans ?? []).find((x) => x.id === id)
  if (!p || p.status !== 'planned') return record
  const next = put(record, (record.hirePlans ?? []).map((x) => (x.id === id ? { ...x, status: 'off' as const, recheck: undefined, updatedAt: at } : x)))
  return settleAnswer(next, p.kind, at, 'no')
}

/** 참여 신청을 냈다 */
export function withPlanApplied(record: ClientOpsRecord, id: string, on: string, at: string): ClientOpsRecord {
  const p = (record.hirePlans ?? []).find((x) => x.id === id)
  if (!p || p.status === 'off' || p.appliedOn || !isPlanDay(on)) return record
  return put(record, (record.hirePlans ?? []).map((x) => (x.id === id ? { ...x, appliedOn: on, updatedAt: at } : x)))
}

/** 사람을 뽑는 계획(정규직 전환 · 육아휴직 말고) */
const hiring = (kind: HirePlanKind): boolean => kind !== 'convert' && kind !== 'leave'
const fits = (p: HirePlan, said: HireSaid): boolean => (!said.when || !p.when || p.when === said.when) && (!said.count || !p.count || p.count === said.count)
/** 같은 계획을 다시 말한 것인가 — 누구인지 말하지 않은 '3월에 직원 2명' 은 적어 둔 '3월 청년 2명' 과 같은 이야기로 본다 */
function sameSaid(record: Partial<Pick<ClientOpsRecord, 'hirePlans'>>, said: HireSaid): HirePlan | undefined {
  const open = openPlans(record)
  const same = open.find((p) => p.kind === said.kind && (!said.when || p.when === said.when) && (!said.count || p.count === said.count))
  if (same || said.kind !== 'hire' || said.more) return same
  return open.find((p) => hiring(p.kind) && p.kind !== 'hire' && ((!!said.when && p.when === said.when && (!said.count || !p.count || p.count === said.count)) || (!said.when && !!said.count && p.count === said.count)))
}

type Heard = Pick<TalkAnswer, 'key' | 'a' | 'plan' | 'phrase' | 'step' | 'unsure' | 'all' | 'loose' | 'guess'>

/** 이 말이 가리키는 남은 계획 — '당분간 사람 안 뽑는대' 는 누구를 뽑는 계획이든 · 누구인지 말했으면 그 갈래만 */
function aimedAt(record: Partial<Pick<ClientOpsRecord, 'hirePlans'>>, kind: HirePlanKind, phrase: string): HirePlan[] {
  const open = openPlans(record)
  const own = open.filter((p) => p.kind === kind)
  // '정규직 말고 일용직으로 쓰신대' — 전환 계획이 없으면 뽑는 계획 이야기다
  if (kind === 'convert' && !own.length && /뽑|쓰(?:신|실|기로|려)|채용/.test(phrase)) return open.filter((p) => hiring(p.kind))
  if (!hiring(kind)) return own
  const named = PLAN_WORDS.filter(([, re]) => re.test(phrase)).map(([k]) => k)
  const mine = open.filter((p) => hiring(p.kind) && named.includes(p.kind))
  return mine.length ? mine : kind === 'hire' && !otherStaff(phrase) ? open.filter((p) => hiring(p.kind)) : own
}
const PLAN_WORDS: readonly [HirePlanKind, RegExp][] = [
  ['youth', /청년|신입|사회\s*초년/],
  ['senior', /시니어|고령|어르신|6\d\s*(?:세|대)/],
  ['woman', /경력\s*단절|경단녀/],
  ['disabled', /장애인/],
]

/** 그대로인지 확인할 표시 — 이미 물어보고 있는 계획은 그대로 */
function withRecheck(record: ClientOpsRecord, plans: readonly HirePlan[], said: string, at: string): ClientOpsRecord {
  const ids = new Set(plans.filter((p) => !p.recheck && !p.toldDoneOn).map((p) => p.id))
  if (!ids.size) return record
  const on = localDateOf(at) || at.slice(0, 10)
  return put(record, (record.hirePlans ?? []).map((p) => (ids.has(p.id) ? { ...p, recheck: { on, said: said.slice(0, 80) }, updatedAt: at } : p)))
}

/** '네, 그대로예요' — 확인을 마쳤다. 계획인지 몰라 미뤄 둔 상황 답도 이때 적는다 */
export function withPlanStill(record: ClientOpsRecord, id: string, at: string): ClientOpsRecord {
  const p = (record.hirePlans ?? []).find((x) => x.id === id)
  if (!p || p.status !== 'planned' || !p.recheck) return record
  const rows = (record.hirePlans ?? []).map((x) => {
    if (x.id !== id) return x
    const row: HirePlan = { ...x, updatedAt: at }
    delete row.recheck
    return row
  })
  return answerYes(put(record, rows), p.kind, at)
}

/** '아직 안 하셨어요' — 이미 뽑으셨다고 들은 것이 아니었다. 표시를 거둬 예전처럼 챙긴다 */
export function withPlanNotYet(record: ClientOpsRecord, id: string, at: string): ClientOpsRecord {
  if (!(record.hirePlans ?? []).some((x) => x.id === id && x.status === 'planned' && x.toldDoneOn)) return record
  return put(record, (record.hirePlans ?? []).map((x) => (x.id === id ? { ...x, toldDoneOn: undefined, updatedAt: at } : x)))
}

/** 들은 말에 아직 기록에 없는 것이 있는가 — 적어도 달라지는 것이 없으면 적자고 하지 않는다. null 은 이미 더 또렷이 적힌 계획('직원 2명 3월에' ↔ 적어 둔 '청년 2명 3월') */
export function heardIsNew(record: Partial<Pick<ClientOpsRecord, 'hirePlans'>>, t: Heard, at: string = new Date().toISOString()): boolean | null {
  if (!planKindOf(t.key) || isCustomerAudience() || (!t.plan && !t.step && !t.loose)) return false
  if (withHeardPlan(record as ClientOpsRecord, t, at) !== record) return true
  const same = t.plan && !t.plan.moved && !t.plan.flip ? sameSaid(record, t.plan) : undefined
  return same && same.kind !== t.plan?.kind && !t.loose ? null : false
}

/**
 * 들은 말을 기록에 — 있던 계획을 고쳐 말한 것이면 그 줄을, 새 계획이면 새 줄로 · '안 뽑는대' 면 남은 계획을 내린다.
 * 또렷하지 않은 말은 계획을 바꾸지 않고 '그대로인지 확인' 만 걸어 둔다 — 그동안 고객 안내는 나가지 않는다. 달라질 것이 없으면 받은 기록 그대로.
 */
export function withHeardPlan(record: ClientOpsRecord, t: Heard, at: string): ClientOpsRecord {
  const next = heardPlan(record, t, at)
  const kind = planKindOf(t.key)
  if (!kind || !t.loose) return next
  // 같은 이야기에서 못 읽은 말이 더 있다 — 전부터 있던 계획(마음이 바뀐 말이면 방금 적은 계획도)이 그대로인지
  const before = new Set(openPlans(record).map((p) => p.id))
  const was = new Map((record.hirePlans ?? []).map((p) => [p.id, p]))
  const list = aimedAt(next, kind, t.loose.phrase).filter((p) => t.loose?.all || (before.has(p.id) && was.get(p.id) === p))
  return withRecheck(next, list, t.loose.phrase, at)
}
function heardPlan(record: ClientOpsRecord, t: Heard, at: string): ClientOpsRecord {
  const kind = planKindOf(t.key)
  if (!kind) return record
  const today = localDateOf(at) || at.slice(0, 10)
  // '아직 안 뽑으셨대' — 이미 뽑으셨다고 들었던 계획이 있으면 그 표시를 거두고, 계획이 그대로인지부터 묻는다
  const notYet = /아직/.test(t.phrase) && t.step !== 'did' ? aimedAt(record, kind, t.phrase).filter((p) => p.toldDoneOn) : []
  if (notYet.length) return withRecheck(notYet.reduce((r, p) => withPlanNotYet(r, p.id, at), record), notYet.map((p) => ({ ...p, toldDoneOn: undefined })), t.phrase, at)
  if (t.step === 'check') {
    const was = aimedAt(record, kind, t.phrase)
    // 적어 둔 계획이 없으면 짐작한 것을 '이 계획이 맞나요?' 로(맞다고 하기 전에는 고객 안내가 나가지 않는다)
    return was.length || !t.guess ? withRecheck(record, was, t.phrase, at) : withPlan(record, { kind: t.guess.kind, count: t.guess.count, when: t.guess.when, said: t.phrase, maybe: true }, at)
  }
  if (t.step === 'off') {
    // '경력직은 안 뽑으신대' 는 청년 채용 계획과 다른 이야기다 — 누구든 안 뽑는다는 말(all)일 때만 모두
    const list = openPlans(record).filter((p) => p.kind === kind || (t.all && hiring(p.kind)))
    return t.unsure || (kind === 'hire' && !t.all) ? withRecheck(record, list, t.phrase, at) : list.reduce((r, p) => withPlanOff(r, p.id, at), record)
  }
  if (t.step === 'did') {
    // 뽑으셨다는 말은 들었지만 날짜는 모른다 — 안내를 멈추고 '언제 출근하셨나요?' 를 바로 묻는다
    const p = aimedAt(record, kind, t.phrase).find((x) => !x.toldDoneOn)
    return p ? put(record, (record.hirePlans ?? []).map((x) => (x.id === p.id ? { ...x, toldDoneOn: today, updatedAt: at } : x))) : record
  }
  if (!t.plan) return record
  const said = t.plan
  // 이미 뽑으셨다고 들은 줄은 그 이야기대로 묻는다 — 새로 말한 계획으로 덮지 않는다
  const same = openPlans(record).filter((p) => p.kind === said.kind && !p.toldDoneOn)
  const fresh = (maybe = said.unsure): ClientOpsRecord => {
    const next = withPlan(record, { kind: said.kind, count: said.count, when: said.when, said: t.phrase, ...(maybe ? { maybe: true } : {}) }, at)
    return next
  }
  const change = (p: HirePlan, when: string): ClientOpsRecord => withPlan(record, { kind: said.kind === 'hire' ? p.kind : said.kind, count: said.count ?? p.count, when, said: t.phrase }, at, p.id)

  const had = said.moved || said.flip ? undefined : sameSaid(record, said)
  if (had && !(had.when && (said.vague || (said.unsure && said.seen?.some((m) => m !== had.when.slice(0, 7)))))) return record
  if (had) return withRecheck(record, [had], t.phrase, at)
  // 말을 고쳐 말했다 · 마음이 바뀐 말이 섞였다 — 있던 계획이 그대로인지 묻는다(없던 계획이면 맞는지 묻는 줄로)
  if (said.flip) {
    const was = aimedAt(record, kind, t.phrase)
    return was.length ? withRecheck(record, was, t.phrase, at) : said.when || said.count ? fresh(true) : record
  }
  if (said.moved) {
    // '5월로 미루셨대' — 하나뿐이면 그 줄 · 여럿이면 어느 것인지 말했을 때만('5월 청년 채용은 7월로')
    const pool = same.length || said.kind !== 'hire' ? same : aimedAt(record, kind, t.phrase).filter((p) => !p.toldDoneOn)
    const pick = said.from ? pool.filter((p) => p.when.slice(0, 7) === said.from?.slice(0, 7)) : pool
    if (pick.length === 1) return pick[0].when === said.when && (!said.count || pick[0].count === said.count) ? record : change(pick[0], said.when)
    if (pick.length > 1) return withRecheck(record, pick, t.phrase, at)
    return said.when || said.count ? fresh() : record
  }
  // '나머지 한 명은 7월에 · 청년 한 명 더 7월에' — 다 뽑지 않아 남겨 둔 사람 이야기
  const rest = openPlans(record).filter((p) => !p.when && !p.toldDoneOn && (p.kind === said.kind || (said.kind === 'hire' && hiring(p.kind))) && (!said.count || p.count === said.count) && (record.hirePlans ?? []).some((x) => x.status === 'done' && x.kind === p.kind))
  if (said.when && rest.length === 1 && (said.more || REST.test(t.phrase))) return said.unsure ? withRecheck(record, rest, t.phrase, at) : change(rest[0], said.when)
  if (said.more) return fresh()
  // '3월에 직원 3명' — 적어 둔 '3월 청년 2명' 을 고쳐 말한 것인지 따로 뽑는 것인지 모른다
  const near = said.kind === 'hire' && !same.length ? openPlans(record).filter((p) => hiring(p.kind) && !p.toldDoneOn && (!said.when || !p.when || p.when.slice(0, 7) === said.when.slice(0, 7)) && (!p.when || planEnd(p) >= today)) : []
  if (near.length) return withRecheck(record, near, t.phrase, at)
  if (!same.length) {
    // 누구일지 몰라 '직원 채용' 으로 적어 둔 계획이 정해진 것 — 때 · 사람 수가 어긋나지 않는 줄이 하나뿐이면 그 줄을 고친다
    const loose = hiring(said.kind) ? openPlans(record).filter((p) => p.kind === 'hire' && !p.appliedOn && !p.toldDoneOn && fits(p, said)) : []
    const was = loose.length === 1 && !said.unsure ? loose[0] : null
    if (was) return withPlan(record, { kind: said.kind, count: said.count ?? was.count, when: said.when || was.when, said: t.phrase }, at, was.id)
    // '직원 2명' 가운데 '한 명은 청년' — 남은 쪽이 몇 명인지 모르니 그 줄은 그대로인지 묻는다
    const part = hiring(said.kind) && said.count ? openPlans(record).filter((p) => p.kind === 'hire' && (p.count ?? 0) > (said.count ?? 0) && !p.toldDoneOn && (!said.when || !p.when || p.when.slice(0, 7) === said.when.slice(0, 7))) : []
    // '두 명 중 한 명은 2월에 먼저 들어온대' — 새 계획인지 적어 둔 계획의 일부인지 모르면 적어 둔 쪽도 묻는다
    const maybe = said.unsure && hiring(said.kind) ? openPlans(record).filter((p) => hiring(p.kind) && (said.kind === 'hire' || p.kind === 'hire') && !p.toldDoneOn) : []
    return withRecheck(fresh(), [...part, ...maybe], t.phrase, at)
  }
  // 그달이 이미 지난 계획은 그 계획대로 묻는다('뽑으셨나요?') — 새로 말한 때로 덮으면 새 안내가 안 나간다
  const live = same.filter((p) => !p.when || planEnd(p) >= today)
  // 둘 넘게 적혀 있는데 어느 것인지 모르면 새 줄로(있던 것을 덮지 않는다)
  const one = live.length === 1 ? live[0] : live.find((p) => !p.when)
  if (!one) return fresh()
  // '하반기에 청년 한 명' — 적힌 때와 다른 때를 말했는데 어느 달인지 모른다 · '5월에 청년 1명' — 때와 사람 수가 모두 다르다(고쳐 말한 것인지 따로 또 뽑는 것인지 모른다)
  const apart = !!one.when && (said.vague || (!!said.when && said.when.slice(0, 7) !== one.when.slice(0, 7) && !!said.count && !!one.count && said.count !== one.count))
  return said.unsure || apart ? withRecheck(record, [one], t.phrase, at) : withPlan(record, { kind: said.kind, count: said.count ?? one.count, when: said.when || one.when, said: t.phrase }, at, one.id)
}
const REST = /나머지|남은|마저/

/** 같은 분의 두 기록을 모을 때(clientGather) — 같은 계획은 한 줄로 · 이미 보낸 안내의 표시도 따라간다(같은 글이 또 나가지 않게) */
export function gatheredPlans(keep: ClientOpsRecord, from: ClientOpsRecord): Pick<ClientOpsRecord, 'hirePlans' | 'notices'> {
  const mine = [...(keep.hirePlans ?? [])]
  const notices: Record<string, string> = {}
  for (const p of from.hirePlans ?? []) {
    // 같은 계획이 한쪽에서는 이미 끝났거나 내려졌으면 — 나중에 적은 쪽이 맞다(끝난 계획으로 안내가 다시 나가지 않게)
    const other = mine.findIndex((x) => x.id !== p.id && x.status !== p.status && (x.status === 'planned' || p.status === 'planned') && x.kind === p.kind && x.when === p.when && x.count === p.count)
    if (other >= 0) {
      const [open, ended] = mine[other].status === 'planned' ? [mine[other], p] : [p, mine[other]]
      if (ended.updatedAt >= open.updatedAt) {
        mine[other] = { ...ended, id: mine[other].id }
        continue
      }
    }
    const at = mine.findIndex((x) => x.id === p.id || (x.status === p.status && x.kind === p.kind && x.when === p.when && x.count === p.count && (x.doneOn ?? '') === (p.doneOn ?? '')))
    const sent = from.notices?.[planNoticeKey(p)]
    if (at >= 0) {
      mine[at] = { ...p, ...mine[at], ...(mine[at].appliedOn || p.appliedOn ? { appliedOn: mine[at].appliedOn ?? p.appliedOn } : {}) }
      if (sent && !keep.notices?.[planNoticeKey(mine[at])]) notices[planNoticeKey(mine[at])] = sent
    } else {
      mine.push(p)
      if (sent) notices[planNoticeKey(p)] = sent
    }
  }
  return { ...(mine.length ? { hirePlans: cutPlans(mine) } : {}), ...(Object.keys(notices).length ? { notices: { ...keep.notices, ...notices } } : {}) }
}

/* ------------------------------------------------------------------ */
/* 고객에게 — 뽑기 전에 챙기실 것                                            */
/* ------------------------------------------------------------------ */

/** 그달 첫날 며칠 전부터 알려 드릴까 */
export const PLAN_AHEAD_DAYS = 30
/** 때를 모르는 계획은 들은 지 이만큼 안에만(그 뒤로는 때가 정해졌는지 묻는다) */
export const PLAN_NEW_DAYS = 14

/** 이 계획을 지금 알려 드릴 때인가 */
export function planTellNow(record: ClientOpsRecord, p: HirePlan, today: string): boolean {
  if (p.status !== 'planned' || planOut(record, p.kind)) return false
  // 이미 신청을 냈으면 '먼저 신청하세요' 가 아니다
  // 달라졌을지 모르는 말을 들었으면 그대로인지 확인한 뒤에
  if (p.appliedOn || p.toldDoneOn || p.recheck) return false
  if (!p.when) {
    const on = localDateOf(p.at)
    return DAY.test(on) && gap(on, today) >= 0 && gap(on, today) <= PLAN_NEW_DAYS
  }
  return gap(today, planStart(p)) <= PLAN_AHEAD_DAYS && today <= planEnd(p)
}

/** 보낸 표시 — 계획마다 한 번(때만 바뀌었으면 같은 이야기를 또 보내지 않는다 · 누구를 뽑는지가 바뀌면 챙길 것도 달라 다시) */
export const planNoticeKey = (p: Pick<HirePlan, 'id' | 'kind'>): string => `hire:${p.id}.${p.kind}`

/** 첫 문장 — '3월에 청년 2명을 뽑으실 계획이라고 하셔서' */
function planHead(p: HirePlan, today: string): string {
  const at = p.when ? `${planWhenText(p.when, today)}${p.kind === 'leave' ? '부터' : '에'} ` : ''
  const n = p.count ? ` ${p.count}명` : ''
  if (p.kind === 'leave') return `${at}직원${n ? `${n}이` : '분이'} 육아휴직을 쓰실 예정이라고 하셔서`
  if (p.kind === 'convert') return `${at}계약직 직원${n ? `${n}을` : '을'} 정규직으로 바꾸실 계획이라고 하셔서`
  // '신입 1명' 이라고만 들었으면 청년이라고 앞서가지 않는다
  const who = { youth: p.said && /신입/.test(p.said) && !/청년/.test(p.said) ? '신입 직원' : '청년', senior: '만 60세 이상이신 분', woman: '육아 등으로 일을 쉬었던 여성', disabled: '장애인', hire: '직원' }[p.kind]
  return `${at}${n ? `${who}${n}을` : josa(who, '을/를')} 새로 뽑으실 계획이라고 하셔서`
}

/** 우선지원대상기업인지부터 볼 직원 수 — 가장 작은 업종의 상한(100명) */
const BIG_STAFF = 100
const LAID_OFF = '최근 석 달 안에 회사 사정으로 그만둔 분(권고사직 포함)이 계셨다면 함께 알려 주세요. 그런 일이 있으면 받기 어려운 지원금이 있습니다.'
const RECHECK = '지난 안내를 기준으로 적었습니다. 올해 기준은 다시 확인해서 알려 드리겠습니다.'

/** 뽑기 전에 챙기실 것 — 계획 하나의 줄(고객 글 · 창이 같이 쓴다 · 금액 · 약속 0) */
export function planLines(record: Pick<ClientOpsRecord, 'employeeCount' | 'businessAddress'>, p: Pick<HirePlan, 'kind' | 'when' | 'appliedOn'>, today: string): string[] {
  const all = ruleLines(record, p, today)
  // 직원이 많은 회사는 중소기업(우선지원대상기업)인지부터 — 규모에 따라 이 지원금이 안 되거나 금액이 다르다(D-980 과 같은 말)
  const n = staffOf(record)
  if (n !== null && n >= BIG_STAFF && p.kind !== 'disabled') all.push('직원이 많은 회사는 고용보험의 우선지원대상기업(업종마다 정해진 규모 이하이거나 중소기업)인지 먼저 확인해야 합니다. 아니면 받기 어렵거나 기준이 다릅니다.')
  // 참여 신청을 이미 냈으면 '먼저 신청하세요' 대신 승인부터
  return p.appliedOn && planInfo(p.kind).applyFirst
    ? [`${planInfo(p.kind).programName} 참여 신청은 내신 것으로 알고 있습니다. 승인이 났는지 확인하시고, ${p.kind === 'convert' ? '승인 뒤에 정규직으로 바꿔 주세요' : '승인 뒤에 출근하시게 해 주세요'}.`, ...all.slice(1)]
    : all
}
function ruleLines(record: Pick<ClientOpsRecord, 'employeeCount' | 'businessAddress'>, p: Pick<HirePlan, 'kind' | 'when'>, today: string): string[] {
  const staff = staffOf(record)
  const on = planStart(p) || today
  if (p.kind === 'youth') {
    const capital = youthRegionOf(record.businessAddress) === '수도권'
    return [
      '만 34세 이하 청년을 뽑을 때 회사가 받을 수 있는 청년일자리도약장려금은, 뽑기 전에 고용24에서 참여 신청을 하고 승인받은 뒤 뽑는 것이 원칙입니다.',
      '뽑기 석 달 전부터 회사 사정으로 그만둔 분(권고사직 포함)이 있으면 받기 어렵습니다. 그런 분이 계셨다면 먼저 말씀해 주세요.',
      ...(staff !== null && staff < YOUTH_JUMP_MIN_INSURED ? [`직원이 ${YOUTH_JUMP_MIN_INSURED}명이 안 되는 회사는 업종에 따라 안 될 수 있어 먼저 확인해야 합니다.`] : []),
      ...(capital ? ['서울 · 경기 · 인천 회사는 뽑으실 분이 넉 달 이상 일을 쉬었거나 최종 학력이 고졸 이하인 경우처럼 정해진 조건에 맞아야 합니다.'] : []),
      '면접 때 나이, 지금 다른 회사에 다니고 있는지, 본인 이름의 사업자등록이 있는지 확인해 주세요.',
      ...(on >= YOUTH_RULE_KNOWN_UNTIL ? [`${on.slice(0, 4)}년에 뽑으신 분의 기준은 고용노동부 새 지침이 나온 뒤에 한 번 더 확인해 드리겠습니다.`] : []),
    ]
  }
  if (p.kind === 'senior')
    return [
      '만 60세 이상을 뽑을 때 쓰는 시니어 인턴십은, 뽑기 전에 회사가 먼저 참여 신청을 해야 합니다.',
      '이미 일하고 계신 분으로는 신청할 수 없으니, 출근하시기 전에 먼저 말씀해 주세요.',
      '대표님의 배우자 · 부모 · 자녀 같은 가까운 가족은 대상이 아닙니다.',
      '경비 · 청소 · 요양보호사처럼 대상이 아닌 일이 있으니, 맡기실 일도 함께 알려 주세요.',
      RECHECK,
    ]
  if (p.kind === 'woman')
    return [
      '새일여성인턴은 뽑으실 분이 먼저 새일센터(여성새로일하기센터)에 구직 등록을 하고, 회사가 센터와 약정을 맺은 뒤에 출근하셔야 합니다.',
      '먼저 출근하시면 받기 어려우니, 뽑기 전에 말씀해 주세요. 가족을 뽑으시는 경우는 대상이 아닙니다.',
      ...(staff === null ? [`고용보험에 가입한 직원이 ${WOMAN_MIN}명 이상인 회사가 대상입니다.`] : []),
      RECHECK,
    ]
  if (p.kind === 'disabled')
    return [
      '장애인 고용장려금은 뽑은 뒤에 다달이 신청합니다. 전체 직원 수에 따라 정해지는 의무 인원을 넘겨 고용한 분부터 해당됩니다.',
      '면접 때 장애인 등록 여부와 장애 정도를 확인하시고, 고용보험 가입과 최저임금 이상 급여를 지켜 주세요.',
    ]
  if (p.kind === 'convert')
    return [
      '정규직 전환 지원금은 바꾸기 전에 고용24에서 참여 신청을 하고 승인을 받아야 합니다. 먼저 바꾸시면 받을 수 없습니다.',
      `여섯 달 이상 일한 계약직 직원이 대상입니다.${staff === null ? ` 직원이 ${CONVERT_MIN}명이 안 되는 회사는 대상이 아닙니다.` : ''}`,
      ...(staff === null || staff >= CONVERT_SMALL_MAX ? [`직원이 ${CONVERT_SMALL_MAX}명 이상인 회사는 만 ${CONVERT_YOUTH.max}세 이하 청년을 바꾸실 때만 대상입니다.`] : []),
    ]
  if (p.kind === 'leave') {
    const w = claimRuleOf('parental_leave')?.endWindow
    const end = w?.months ?? 12
    const rest = w?.restAfter ?? 6
    return [
      `육아휴직을 30일 이상 주시면 회사가 받을 수 있는 지원금이 있습니다. 절반은 휴직 중에 석 달마다, 나머지 절반은 직원분이 복직해서 ${rest}개월을 일하신 뒤에 신청합니다.`,
      `휴직 중의 몫은 휴직이 끝난 날부터 ${end}개월 안, 복직 뒤의 몫은 그 ${rest}개월이 지난 날부터 ${end}개월 안에 신청하셔야 합니다.`,
      '빈자리에 사람을 새로 뽑으시면 대체인력 지원금도 볼 수 있습니다. 휴직 시작 두 달 전부터 뽑은 분까지 해당되니, 뽑기 전에 말씀해 주세요.',
      '직원분이 받으시는 육아휴직 급여는 회사 지원금과 따로, 직원분이 고용센터에 직접 신청하십니다.',
    ]
  }
  return ['뽑으실 분이 만 34세 이하 청년이거나 만 60세 이상, 육아 등으로 일을 쉬었던 여성이면 회사가 받을 수 있는 지원금이 있습니다. 대부분 뽑기 전에 먼저 신청해야 합니다.', LAID_OFF]
}

/** 마무리 한 줄 */
const planTail = (plans: readonly HirePlan[]): string => {
  const hire = plans.some((p) => p.kind !== 'convert' && p.kind !== 'leave')
  return hire
    ? '뽑으실 날이 정해지면 먼저 알려 주세요. 받으실 수 있는지 함께 확인해 보겠습니다.'
    : plans.some((p) => p.kind === 'convert')
      ? '바꾸실 날이 정해지면 먼저 알려 주세요. 받으실 수 있는지 함께 확인해 보겠습니다.'
      : '휴직 날짜가 정해지면 알려 주세요. 챙기실 것을 함께 확인해 보겠습니다.'
}

export interface PlanLetter {
  ids: string[]
  title: string
  lines: string[]
  /** 가장 이른 계획까지 남은 날(모르면 null) */
  left: number | null
  /** 그때 들은 말(화면에만) */
  heard: string
  /** 이 계획을 마지막으로 적거나 확인한 때 — 그 뒤에 나눈 이야기가 있으면 보내기 전에 보여 준다 */
  since: string
}

/** '1/13에 들은 말 — “3월에 청년 2명 뽑으신대요”' — 사람이 적은 계획이면 '' */
export const planHeard = (p: HirePlan): string => {
  const on = localDateOf(p.at)
  return p.said && DAY.test(on) ? `${Number(on.slice(5, 7))}/${Number(on.slice(8, 10))}에 들은 말 — “${p.said}”` : ''
}

/** 이 업체에 지금 보낼 한 통 — 계획이 여럿이어도 한 통 */
export function planLetter(record: ClientOpsRecord, today: string, only?: string): PlanLetter | null {
  if (isCustomerAudience()) return null
  const due = openPlans(record).filter((p) => (only ? p.id === only : planTellNow(record, p, today) && !record.notices?.[planNoticeKey(p)]))
  if (!due.length) return null
  const first = due[0]
  // 같은 갈래가 둘이면('3월 청년 2명 · 5월 청년 1명') 챙길 것은 한 번만 적는다
  const groups = [...new Set(due.map((p) => `${p.kind}|${p.appliedOn ? 1 : 0}`))].map((k) => due.filter((p) => `${p.kind}|${p.appliedOn ? 1 : 0}` === k))
  const body =
    due.length === 1
      ? [`${planHead(first, today)} ${first.kind === 'leave' ? '미리' : first.kind === 'convert' ? '바꾸기 전에' : '뽑기 전에'} 챙기실 것을 적어 드립니다.`, '', ...planLines(record, first, today).map((l) => `· ${l}`)]
      : ['말씀하신 계획마다 미리 챙기실 것을 적어 드립니다.', ...groups.flatMap((g) => ['', `[${[...new Set(g.map((p) => planTitle(p, today).replace(' · 때는 아직', '')))].join(' / ')}]`, ...planLines(record, g[0], today).map((l) => `· ${l}`)])]
  const start = planStart(first)
  // D-1108 이 계획대로 뽑으면 직원이 5명 · 10명을 넘는가 — 그때부터 새로 챙길 것 한 줄
  const staffLine = planStaffLine(record, due)
  return {
    ids: due.map(planNoticeKey),
    title: `${due.length > 1 ? `${planWhat(first)} 외 ${due.length - 1}건` : planWhat(first)} · ${first.when ? planWhenText(first.when, today) : '때는 아직'}`,
    lines: [...body, ...(staffLine ? ['', staffLine] : []), '', planTail(due)],
    left: start ? gap(today, start) : null,
    heard: due.map(planHeard).filter(Boolean).join(' / '),
    since: due.map((p) => p.updatedAt || p.at).sort()[0] ?? '',
  }
}

/* ------------------------------------------------------------------ */
/* 뽑은 뒤 — 남은 기한 · 받을 서류                                          */
/* ------------------------------------------------------------------ */

export interface PlanAfter {
  plan: HirePlan
  /** 참여 신청을 아직 안 했으면 이날까지(청년) — 없으면 '' */
  until: string
  /** 그 기한이 지난해 기준인가 */
  guess: boolean
  left: number
}

/** 뽑았는데 참여 신청을 냈다는 기록이 없는 청년 — 뽑은 날부터 석 달 안이면 아직 늦지 않았다 */
export function planAfter(record: ClientOpsRecord, p: HirePlan, today: string): PlanAfter | null {
  if (p.status !== 'done' || p.kind !== 'youth' || p.appliedOn || !p.doneOn) return null
  const w = hireWindowOf('youth_jump', p.doneOn, today)
  if (!w.deadline || w.deadline < today) return null
  // 명부로 고용지원금 화면에 직원을 올려 둔 뒤라면 그 화면이 기한을 센다
  if (record.toolResults.some((r) => r.toolKey === 'employment' && localDateOf(r.createdAt) > (p.doneOn ?? '') && r.deadlines.some((d) => /참여신청/.test(d.title)))) return null
  return { plan: p, until: w.deadline, guess: !w.confirmed, left: gap(today, w.deadline) }
}

/** 뽑은 뒤 부탁할 서류 */
export const planDocs = (kind: HirePlanKind): string[] => (kind === 'leave' ? ['육아휴직 신청서', '근로계약서'] : ['근로계약서', '4대보험 가입자 명부'])

/* ------------------------------------------------------------------ */
/* 확인할 것 — 신청했나요 · 뽑으셨나요 · 언제쯤인가요                            */
/* ------------------------------------------------------------------ */

export type PlanAskKind = 'apply' | 'done' | 'when' | 'still'
export interface PlanAsk {
  kind: PlanAskKind
  plan: HirePlan
  /** 기준이 되는 날 */
  on: string
  days: number
  /** 지나면 못 하는 날 */
  until?: string
  guess?: boolean
}

/** 뽑는 날 며칠 전부터 '신청은 넣으셨나요' 를 물을까 */
export const APPLY_ASK_DAYS = 14
/** 그달이 지난 지 이보다 오래된 계획은 들추지 않는다 */
const DONE_ASK_MAX = 120

/** 지금 물을 것 — 계획마다 하나 · 급한 것부터 */
export function planAsks(record: ClientOpsRecord, today: string): PlanAsk[] {
  // 안내 글(outbound hireNotice)과 같은 업체에만 — 떠난 업체 · 보관한 업체는 빼고, 일을 마친 고객은 묻는다
  if (isCustomerAudience() || record.archivedAt || leftAs(record)) return []
  const out: PlanAsk[] = []
  for (const p of record.hirePlans ?? []) {
    if (p.status === 'done') {
      const a = planAfter(record, p, today)
      // 뽑은 지 이레 뒤부터 — 방금 적은 사람에게 바로 묻지 않는다
      if (a && p.doneOn && gap(p.doneOn, today) >= 7) out.push({ kind: 'apply', plan: p, on: p.doneOn, days: 1000 - a.left, until: a.until, guess: a.guess })
      continue
    }
    if (p.status !== 'planned') continue
    if (p.recheck && !p.toldDoneOn) {
      // 그대로인지 모르는 동안은 안내가 멈춰 있다 — 무엇보다 먼저 묻는다
      out.push({ kind: 'still', plan: p, on: p.recheck.on, days: 3000 + gap(p.recheck.on, today) })
      continue
    }
    if (p.toldDoneOn) {
      out.push({ kind: 'done', plan: p, on: p.toldDoneOn, days: 200 + gap(p.toldDoneOn, today) })
      continue
    }
    if (!p.when) {
      const on = localDateOf(p.updatedAt || p.at)
      if (DAY.test(on) && gap(on, today) >= PLAN_AHEAD_DAYS && gap(on, today) <= 365) out.push({ kind: 'when', plan: p, on, days: 0 })
      continue
    }
    const end = planEnd(p)
    const over = gap(end, today)
    if (over > 0) {
      if (over <= DONE_ASK_MAX) out.push({ kind: 'done', plan: p, on: end, days: over })
      continue
    }
    const info = planInfo(p.kind)
    const toStart = gap(today, planStart(p))
    if (info.applyFirst && !p.appliedOn && !planOut(record, p.kind) && toStart <= APPLY_ASK_DAYS) out.push({ kind: 'apply', plan: p, on: planStart(p), days: 500 - toStart })
  }
  return out.sort((a, b) => b.days - a.days)
}

/** 물음의 이름 — 그 계획 · 그 때마다(때를 옮기면 새로 묻는다 · 같은 날 '그대로예요' 라고 답한 뒤에 또 흔들리는 말을 들었으면 그것도 새로) */
/** 때를 묻는 것은 들은 날부터 30일마다('아직' 이라고 한 다음 날이 새 달이라고 또 묻지 않는다) */
export const planAskId = (a: PlanAsk, today: string): string => (a.kind === 'when' ? `hire:when:${a.plan.id}@${Math.floor(gap(a.on, today) / 30)}` : `hire:${a.kind}:${a.plan.id}@${a.kind === 'still' ? a.plan.updatedAt.slice(0, 16) : a.on}`)

/* ------------------------------------------------------------------ */
/* 일정 · 1년 일정표 · 대본                                               */
/* ------------------------------------------------------------------ */

export interface PlanDate {
  id: string
  on: string
  title: string
  detail: string
  hard: boolean
  /** 그달 안 아무 때 */
  loose: boolean
}

/** 달력에 놓을 날 — 남은 계획(그달 첫날) · 뽑은 청년의 참여 신청 마감 */
export function planDates(record: ClientOpsRecord, today: string): PlanDate[] {
  if (isCustomerAudience()) return []
  const out: PlanDate[] = []
  for (const p of record.hirePlans ?? []) {
    const info = planInfo(p.kind)
    // 계획인지 아직 모르는 것은 달력에 '예정' 이라고 적지 않는다
    if (p.status === 'planned' && p.when && planEnd(p) >= today && !p.recheck?.maybe) {
      const first = info.applyFirst && !p.appliedOn && !planOut(record, p.kind)
      out.push({ id: `plan:${p.id}`, on: planStart(p), title: `${planWhat(p)} 예정`, detail: p.recheck ? '그대로인지 먼저 확인' : first ? `${p.kind === 'convert' ? '바꾸기' : '뽑기'} 전에 신청할 것부터` : '', hard: false, loose: p.when.length === 7 })
    }
    const a = planAfter(record, p, today)
    if (a) out.push({ id: `after:${p.id}`, on: a.until, title: `${info.programName} 참여 신청 — ${planWhenText(p.doneOn ?? '', today)}에 뽑은 ${people(p)}`, detail: a.guess ? '지난해 기준 · 올해 지침으로 확인' : '뽑은 날부터 석 달', hard: true, loose: false })
  }
  return out
}

/** 대본에서 여쭐 말 — 이미 들은 것은 다시 묻지 않고 그대로인지 */
export function planAskSay(record: Partial<Pick<ClientOpsRecord, 'hirePlans'>>, q: QuestionKey, today: string): string {
  if (isCustomerAudience()) return ''
  const kind = planKindOf(q)
  const p = kind ? openPlans(record).find((x) => x.kind === kind && (x.when || x.count)) : undefined
  return p ? planStillSay(p, today) : ''
}
/** 적어 둔 계획 하나 — 앞날이면 그대로인지, 그달이 지났으면 하셨는지 · 이미 하셨다고 들었으면 언제인지 · '뽑을 수도' 였으면 정해지셨는지 */
export function planStillSay(p: HirePlan, today: string): string {
  if (p.toldDoneOn) {
    const whom = p.kind === 'leave' ? `직원${p.count ? ` ${p.count}명` : '분'}이 육아휴직을 시작하셨다고` : `${people(p)}을 ${p.kind === 'convert' ? '정규직으로 바꾸셨다고' : '뽑으셨다고'}`
    return `${whom} 하셨는데, ${p.kind === 'leave' ? '언제부터 쉬고 계세요?' : p.kind === 'convert' ? '언제 바꾸셨어요?' : '언제부터 출근하셨어요?'}`
  }
  if (p.recheck?.maybe) {
    const at = p.when ? `${planWhenText(p.when, today)}${p.kind === 'leave' ? '부터' : '에'} ` : ''
    const whom = p.kind === 'leave' ? `직원${p.count ? ` ${p.count}명` : '분'}이 육아휴직을 쓸` : `${people(p)}을 ${p.kind === 'convert' ? '정규직으로 바꾸실' : '뽑으실'}`
    return `${at}${whom} 수도 있다고 하셨는데, 정해지셨어요?`
  }
  const past = Boolean(p.when) && planEnd(p) < today
  const act = p.kind === 'leave' ? '육아휴직을 쓰신다고' : p.kind === 'convert' ? '정규직으로 바꾸신다고' : '뽑으신다고'
  const who = p.kind === 'leave' ? `직원${p.count ? ` ${p.count}명` : '분'}이 ` : `${people(p)}${p.kind === 'convert' ? '을 ' : '을 '}`
  const at = p.when ? `${planWhenText(p.when, today)}${p.kind === 'leave' ? '부터' : '에'} ` : ''
  const missing = past ? (p.kind === 'leave' ? '시작하셨어요?' : p.kind === 'convert' ? '바꾸셨어요?' : '뽑으셨어요?') : !p.when ? '언제쯤으로 생각하세요?' : !p.count ? '몇 분으로 생각하세요?' : '그대로이신가요?'
  return `${at}${who}${act} 하셨는데, ${missing}`
}

/** 뽑은 뒤 서류를 부탁하는 글 — 이미 부탁했거나 뽑은 뒤에 받은 것은 뺀다. 부탁할 것이 없으면 '' */
export function planDocsText(record: ClientOpsRecord, p: HirePlan, today: string, sender = '', origin?: string): string {
  const day = p.doneOn ?? ''
  const waiting = new Set(awaitedNames(record, planDocs(p.kind)))
  const fresh = (name: string): boolean =>
    !!day &&
    slotsFor(record, name).some((k) => {
      const s = record.documents[k]
      return !!s?.received && (s.issuedAt || localDateOf(s.uploadedAt || s.updatedAt || '')) >= day
    })
  const need = planDocs(p.kind).filter((n) => !waiting.has(n) && !fresh(n))
  if (!need.length) return ''
  const me = sender.trim()
  const when = day ? `${planWhenText(day, today)}${p.kind === 'leave' ? '부터' : '에'} ` : ''
  const did = p.kind === 'leave' ? `육아휴직을 시작하신 직원분` : p.kind === 'convert' ? '정규직이 되신 직원분' : '새로 오신 분'
  return [
    `안녕하세요, ${customerWho(record)}.${me ? ` ${me}입니다.` : ''}`,
    `${when}${did}이 계셔서, 지원금을 받으실 수 있는지 확인하려고 합니다. 아래 서류를 보내 주시면 됩니다.`,
    '',
    // 번호 줄이라야 [보냈어요] 가 요청한 서류로 남는다(docRequests requestLinesOf)
    ...need.map((n, i) => `${i + 1}. ${n}${n.includes('명부') ? ' — 그날 뒤에 뗀 것' : ''}`),
    ...uploadHintLines(record, today, origin),
    '',
    '사진이나 PDF로 보내 주셔도 됩니다. 감사합니다.',
  ].join('\n')
}
