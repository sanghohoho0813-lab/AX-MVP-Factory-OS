/**
 * D-1108 직원 수 문턱 — 직원이 5 · 10 · 20 · 30 · 50명이 되면 회사가 새로 챙길 것.
 *
 * 사람을 더 뽑으라고 권하고 지원금까지 챙겨 드리면서, 그래서 직원이 5명 · 10명이 되면 무엇이 새로 적용되는지는 어디에서도 말하지 않았다.
 * 대표님은 모르고 지나치기 쉽고(수당 · 연차 · 취업규칙 신고), 나중에 한꺼번에 돌아온다 — 넘기 전이나 넘은 바로 뒤에 한 번 알린다.
 *
 *  - 기준은 이 표 한 곳(법 조문 원문 · 2027.1.1 시행 판으로 확인). 조문에 적힌 것만 — 벌금 · 과태료로 겁주지 않는다.
 *  - 직원 수는 회사 정보에 적힌 수다. 법에서 세는 '상시 근로자'(최근 한 달 하루 평균 · 아르바이트 포함 · 파견 제외)와 다를 수 있어 글에 세는 법을 같이 적는다.
 *  - 적용되는지 · 어떻게 할지는 공인노무사와 확인 — '저희가 취업규칙을 만들어 신고해 드립니다' 라고 쓰지 않는다(D-1097).
 *  - 안내 글은 직원 수가 문턱을 넘은 것을 새로 알았을 때만. 예전부터 12명인 업체에 한꺼번에 나가지 않는다(그런 회사는 만나서 여쭙는다).
 * 순수 함수 · 규칙 글(AI 아님).
 */
import { isCustomerAudience } from '../config/customerAudience'
import { localDateOf } from '../lib/appClock'
import type { ClientOpsRecord, HirePlan } from '../types/clientOps'
import { bizKindsOf, tenLimitOf } from './bizKind'
import { allDocumentMetas } from './clientOpsDocuments'
import { DURU_MAX_EMPLOYEES } from './duruRule'
import { isPlanDay, planWhenText } from './hirePlanShape'
import { isContractClient } from './salesPipeline'

/** 조문을 확인한 날 */
export const STAFF_CHECKED_ON = '2027-01-01'

export type StaffLine = 5 | 10 | 20 | 30 | 50
export interface StaffDuty {
  /** 고객에게 보내는 글의 한 줄(합니다체) */
  text: string
  source: string
}
export interface StaffStep {
  at: StaffLine
  /** 짧은 이름 — '수당 · 연차 · 공휴일' */
  name: string
  /** 한 문장으로 — '직원이 5명이 되면 …' 뒤에 붙는 말(해요체) */
  short: string
  duties: StaffDuty[]
  /** 만나서 여쭙는 말 */
  ask: string
  /** 이 수가 되면 이 기준은 끝난다(그 위는 다른 기준) */
  under?: number
}

const LSA = '근로기준법'
const STEPS: readonly (StaffStep & { /** 이 업종에만 */ only?: 'safety' })[] = [
  {
    at: 5,
    name: '수당 · 연차 · 공휴일',
    short: '연장 · 휴일 수당(50% 이상 더), 연차, 공휴일 유급이 모두 적용돼요',
    duties: [
      { text: '연장 · 야간 · 휴일에 일하면 통상임금의 50% 이상을 더 드려야 합니다(휴일에 8시간을 넘긴 시간은 100% 이상).', source: `${LSA} 제56조` },
      { text: '한 해 80% 이상 출근한 직원에게 연차 15일, 입사 첫해에는 한 달 개근할 때마다 하루를 유급으로 드려야 합니다.', source: `${LSA} 제60조` },
      { text: '설 · 추석 같은 공휴일과 대체공휴일이 유급 휴일이 됩니다.', source: `${LSA} 제55조 제2항` },
      { text: '정당한 이유 없이 해고할 수 없고, 해고할 때는 이유와 날짜를 글로 알려야 합니다.', source: `${LSA} 제23조 · 제27조` },
    ],
    ask: '직원이 5명부터는 연장 · 휴일 수당, 연차, 공휴일 유급이 모두 적용되는데, 근로계약서와 급여에는 반영해 두셨어요?',
  },
  {
    at: 10,
    name: '취업규칙 신고',
    short: '취업규칙을 만들어 고용노동부에 신고하셔야 해요',
    duties: [
      { text: '취업규칙을 만들어 고용노동부에 신고해야 합니다. 나중에 바꿀 때도 같습니다.', source: `${LSA} 제93조` },
      { text: '성희롱 예방 교육을 자료만 붙여 두는 것으로 대신할 수 없고, 한 해 한 번 이상 실제로 교육해야 합니다(교육을 받을 분이 대표님까지 모두 남성이거나 모두 여성인 회사는 예외).', source: '남녀고용평등법 시행령 제3조' },
    ],
    ask: '직원이 10명부터는 취업규칙을 만들어 신고하셔야 하는데, 신고해 두셨어요?',
  },
  {
    at: 20,
    under: 50,
    only: 'safety',
    name: '안전보건관리담당자',
    short: '안전보건관리담당자를 한 명 이상 두셔야 해요',
    duties: [{ text: '안전보건관리담당자를 한 명 이상 두어야 합니다(제조업 · 폐기물 · 하수 처리업 등 · 직원 20명 이상 50명 미만 · 정해진 교육을 받은 직원이 겸할 수 있습니다).', source: '산업안전보건법 시행령 제24조' }],
    ask: '제조업은 직원이 20명부터 안전보건관리담당자를 두셔야 하는데, 정해 두셨어요?',
  },
  {
    at: 30,
    name: '노사협의회',
    short: '노사협의회를 두고 석 달마다 회의를 하셔야 해요',
    duties: [
      { text: '노사협의회를 두고 석 달마다 회의를 열어야 합니다. 직원의 어려움을 듣는 고충처리위원도 두어야 합니다.', source: '근로자참여 및 협력증진에 관한 법률 제4조 · 제12조 · 제26조' },
      { text: '직원을 뽑을 때 채용절차의 공정화에 관한 법률(거짓 채용 광고 금지 · 채용 서류 돌려주기 등)이 적용됩니다.', source: '채용절차의 공정화에 관한 법률 제3조' },
    ],
    ask: '직원이 30명부터는 노사협의회를 두고 석 달마다 회의를 하셔야 하는데, 꾸려 두셨어요?',
  },
  {
    at: 50,
    name: '장애인 의무고용',
    short: '직원의 3.3% 이상을 장애인으로 고용하셔야 해요',
    duties: [{ text: '직원의 3.3% 이상을 장애인으로 고용해야 합니다(2027 ~ 2028년 기준 · 2029년부터 3.5%). 50명이면 한 명입니다.', source: '장애인고용촉진 및 직업재활법 제28조 · 시행령 제25조' }],
    ask: '직원이 50명부터는 장애인 의무고용 대상이 되시는데, 준비하고 계세요?',
  },
]

/**
 * 회사 정보에 적힌 직원 수 — '4명 · 약 12명 · 2027년 1월 기준 12명 · 정규직 3명, 계약직 4명(더한다)'.
 * 대표님은 직원 수에 들지 않는다('5명(대표 포함)' 은 4명) · '5명 미만' 은 4명까지.
 */
export function staffCount(text: string | null | undefined): number | null {
  const t = String(text ?? '').replace(/,(?=\d{3})/g, '').replace(/(?:19|20)\d{2}\s*(?:년(?:도)?|[.\-/])(?:\s*\d{1,2}\s*(?:월|[.\-/]\s*\d{1,2}))?/g, ' ').replace(/\d{1,2}\s*월(?:\s*\d{1,2}\s*일)?/g, ' ')
  const people = [...t.matchAll(/(\d{1,4})\s*(?:명|인(?![가-힣])|분|사람)/g)].map((m) => Number(m[1]))
  const whole = /(?:총|합계|전체|모두)\s*(?:직원|인원)?\s*(\d{1,4})/.exec(t)
  const parts = people.length > 1 && !whole && (t.match(/정규|계약|기간제|파트|알바|아르바이트|단시간|일용|생산|사무|현장|정직원/g) ?? []).length > 1
  const n = whole ? Number(whole[1]) : parts ? people.reduce((a, b) => a + b, 0) : (people[0] ?? Number(/(\d{1,4})/.exec(t)?.[1]))
  if (!Number.isFinite(n) || n <= 0) return null
  const out = n - (/대표(?:님|자)?\s*(?:도\s*)?포함/.test(t) ? 1 : 0) - (/(?:명|인)\s*(?:미만|이 안)/.test(t) ? 1 : 0)
  return out > 0 ? out : null
}

/** 안전보건관리담당자 — 제조업인 것이 등록증 글로 또렷할 때만(모르면 말하지 않는다) */
export const staffSteps = (r: Pick<ClientOpsRecord, 'industry'>): StaffStep[] => STEPS.filter((s) => s.only !== 'safety' || bizKindsOf(r.industry).includes('manufacturing'))

const DAY = /^\d{4}-\d{2}-\d{2}$/
const gap = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
/** 새로 안 지 이만큼 안에만 안내한다(묵은 일을 들추지 않는다) */
export const STAFF_NEWS_DAYS = 45

type StaffBase = Pick<ClientOpsRecord, 'id' | 'employeeCount' | 'industry'> & Partial<Pick<ClientOpsRecord, 'factMeta' | 'hirePlans' | 'notices' | 'decided' | 'documents' | 'customDocuments'>>

/** 안내를 보냈거나 '이미 챙기고 있다' 고 들은 문턱 */
export const staffKey = (at: StaffLine): string => `staff:${at}`
const known = (r: StaffBase, at: StaffLine): boolean => !!r.notices?.[staffKey(at)] || r.decided?.[staffKey(at)]?.a === 'yes'

/** 채용 계획은 구독 고객에게 아직 닫혀 있다 */
const plansOf = (r: StaffBase): readonly HirePlan[] => (isCustomerAudience() ? [] : r.hirePlans ?? [])
/** 사람을 새로 뽑는 계획(정규직 전환 · 육아휴직은 수가 늘지 않는다) */
const adds = (p: HirePlan): boolean => p.kind !== 'convert' && p.kind !== 'leave'

export interface StaffCross {
  /** 지금 몇 명으로 보이나 */
  to: number
  from: number
  steps: StaffStep[]
  /** 새로 뽑은 사람까지 세어 넘은 것인가(아니면 명부 · 회사 정보의 수) */
  hired: boolean
}

/** 직원 수가 문턱을 새로 넘었나 — 명부 · 상담으로 수가 바뀌었거나, 계획대로 뽑았을 때. 처음 적은 수 · 오래된 일은 아니다 */
export function staffCross(r: StaffBase, today: string): StaffCross | null {
  const cur = staffCount(r.employeeCount)
  if (cur === null) return null
  const meta = r.factMeta?.employeeCount
  const was = meta?.was && DAY.test(meta.was.on) && gap(meta.was.on, today) >= 0 && gap(meta.was.on, today) <= STAFF_NEWS_DAYS ? staffCount(meta.was.value) : null
  // 지금 적힌 수를 안 날 뒤에 뽑은 사람만 더한다(명부에 이미 들어 있는 사람을 두 번 세지 않게)
  const counted = [meta?.asOf ?? '', localDateOf(meta?.updatedAt)].filter((d) => DAY.test(d)).sort().at(-1) ?? ''
  const joined = counted
    ? plansOf(r).filter((p) => p.status === 'done' && adds(p) && isPlanDay(p.doneOn) && p.doneOn > counted && p.doneOn <= today && gap(p.doneOn, today) <= STAFF_NEWS_DAYS).reduce((n, p) => n + (p.count ?? 1), 0)
    : 0
  const from = was ?? cur
  const to = cur + joined
  if (to <= from) return null
  const steps = staffSteps(r).filter((s) => s.at > from && s.at <= to && !(s.under && to >= s.under) && !known(r, s.at))
  return steps.length ? { from, to, steps, hired: joined > 0 && steps.some((s) => s.at > cur) } : null
}

/** 넘은 것을 안 지 두 주가 지났나 */
export const staffWaited = (r: StaffBase, today: string): boolean => {
  const on = [r.factMeta?.employeeCount?.was?.on ?? '', ...plansOf(r).filter((p) => p.status === 'done' && adds(p)).map((p) => p.doneOn ?? '')].filter((d) => DAY.test(d) && d <= today).sort().at(-1)
  return !!on && gap(on, today) >= 14
}

/** 안내 한 통 — 계약 고객에게만(계약 전인 분께는 만나서) */
export function staffLetter(r: ClientOpsRecord, today: string): { ids: string[]; title: string; lines: string[] } | null {
  if (!isContractClient(r)) return null
  const x = staffCross(r, today)
  if (!x) return null
  const many = x.steps.length > 1
  return {
    ids: x.steps.map((s) => staffKey(s.at)),
    title: `직원 ${x.to}명 · ${x.steps.map((s) => s.name).join(' · ')}`,
    lines: [
      `${x.hired ? '새로 오신 분까지 ' : ''}직원이 ${x.to}명이신 것으로 알고 있습니다. ${many ? '직원 수에 따라' : `직원이 ${x.steps[0].at}명 이상이면`} 새로 챙기실 것이 있어 적어 드립니다.`,
      ...x.steps.flatMap((s) => ['', ...(many ? [`[${s.at}명 이상]`] : []), ...s.duties.map((d) => `· ${d.text}`)]),
      '',
      '직원 수는 최근 한 달 동안 하루 평균 일한 사람 수로 셉니다. 아르바이트도 넣고, 대표님과 파견 직원은 뺍니다.',
      '이미 챙기고 계시면 그대로 두시면 되고, 회사마다 적용되는 때와 방법이 다를 수 있으니 공인노무사와 확인해 주세요.',
    ],
  }
}

/** 취업규칙을 받아 두었나 — 칸 이름에 '취업규칙' 이 있으면('취업규칙(2026)' 도) */
const hasRules = (r: StaffBase): boolean => !!r.documents && allDocumentMetas({ customDocuments: r.customDocuments ?? [] }).some((m) => m.label.includes('취업규칙') && !!r.documents?.[m.key]?.received)

export interface StaffTalk {
  at: StaffLine
  name: string
  say: string
}

/** 만나서 할 말 — 곧 넘는 문턱 하나, 그리고 지금 해당되는 것 가운데 큰 쪽 둘(직원 10명이 넘는 회사에 5명 이야기는 꺼내지 않는다) */
export function staffTalk(r: StaffBase, today: string): StaffTalk[] {
  const cur = staffCount(r.employeeCount)
  if (cur === null) return []
  const steps = staffSteps(r)
  const out: StaffTalk[] = []
  // 곧 넘는 문턱 — 들은 계획이 먼저, 없으면 한 사람 남았을 때
  const plans = plansOf(r).filter((p) => p.status === 'planned' && adds(p) && !p.toldDoneOn && !p.recheck).sort((a, b) => (a.when || '9999').localeCompare(b.when || '9999'))
  const ahead = plans.filter((p) => !p.when || p.when >= today.slice(0, p.when.length))
  const more = ahead.reduce((n, p) => n + (p.count ?? 1), 0)
  // 그달이 지났는데 뽑으셨는지 모르는 계획 — '뽑으시면' 이 아니라 '뽑으셨으면'
  const gone = plans.filter((p) => !ahead.includes(p))
  const went = gone.reduce((n, p) => n + (p.count ?? 1), 0)
  const next = steps.find((s) => s.at > cur && !known(r, s.at))
  if (next && more > 0 && cur + more >= next.at) {
    const when = ahead[0].when ? `${planWhenText(ahead[0].when, today)}에 ` : ''
    out.push({ at: next.at, name: next.name, say: `${when}${ahead.every((p) => p.count) ? `${more}명을 ` : ''}더 뽑으시면 직원이 ${ahead.every((p) => p.count) ? '' : '적어도 '}${cur + more}명이 되시는데, ${next.at}명부터는 ${next.short}. 근로계약서와 급여를 그 전에 한 번 살펴보시면 좋아요.` })
  } else if (next && went > 0 && cur + went >= next.at) {
    const when = `${planWhenText(gone[0].when, today)}에 `
    out.push({ at: next.at, name: next.name, say: `${when}${gone.every((p) => p.count) ? `${went}명을 ` : ''}뽑으셨으면 직원이 ${gone.every((p) => p.count) ? '' : '적어도 '}${cur + went}명이 되셨을 텐데, ${next.at}명부터는 ${next.short}. 근로계약서와 급여를 한 번 살펴보시면 좋아요.` })
  } else if (next && cur === next.at - 1) out.push({ at: next.at, name: next.name, say: `한 분만 더 오시면 직원이 ${next.at}명이 되시는데, ${next.at}명부터는 ${next.short}. 올해 더 뽑으실 생각이 있으세요?` })
  // 지금 해당되는 것 — 받아 둔 취업규칙이 있으면 만들었는지 여쭙지 않는다
  const now = steps.filter((s) => s.at <= cur && !(s.under && cur >= s.under) && (s.at > 5 || cur < 10) && !known(r, s.at) && !(s.at === 10 && hasRules(r))).slice(-2)
  out.push(...now.reverse().map((s) => ({ at: s.at, name: s.name, say: s.ask })))
  return out
}

/** 나만 보기 — 직원 수가 늘면 길이 바뀌는 지원(이미 넘었거나 곧 넘는 것). 구독 고객 화면에는 없다 */
export function staffDoors(r: StaffBase): string[] {
  const cur = staffCount(r.employeeCount)
  if (cur === null || isCustomerAudience()) return []
  const more = (r.hirePlans ?? []).filter((p) => p.status === 'planned' && adds(p) && !p.toldDoneOn && !p.recheck).reduce((n, p) => n + (p.count ?? 1), 0)
  const to = Math.max(cur + more, cur + 1)
  const ten = tenLimitOf(r.industry)
  const micro = ten === null ? null : ten ? 10 : 5
  const out: string[] = []
  const hits = (at: number): boolean => at > cur && at <= to
  if (micro !== null && hits(micro)) out.push(`직원 ${micro}명이 되면 소상공인 기준을 넘어요 — 넘은 다음 해부터 3년은 소상공인으로 봐 주지만(소상공인기본법 제2조), 공고마다 그해 직원 수를 따로 보기도 해요. 소상공인 자금을 쓰실 생각이면 그 전에.`)
  if (hits(DURU_MAX_EMPLOYEES)) out.push(`두루누리 사회보험료 지원은 직원 ${DURU_MAX_EMPLOYEES}명 미만 회사만이에요 — 받고 계시면 ${DURU_MAX_EMPLOYEES}명이 될 때 어떻게 되는지 국민연금공단에 확인하세요.`)
  return out
}

/** 계획대로 뽑으면 넘는 문턱 한 줄 — 채용 계획 안내 글 · 창(없으면 '') */
export function planStaffLine(r: StaffBase, plans: readonly Pick<HirePlan, 'kind' | 'count'>[]): string {
  const cur = staffCount(r.employeeCount)
  const more = plans.filter((p) => p.kind !== 'convert' && p.kind !== 'leave').reduce((n, p) => n + (p.count ?? 1), 0)
  if (cur === null || !more) return ''
  const sure = plans.every((p) => p.kind === 'convert' || p.kind === 'leave' || !!p.count)
  const s = staffSteps(r).filter((x) => x.at > cur && x.at <= cur + more && !(x.under && cur + more >= x.under) && !known(r, x.at)).at(-1)
  return s ? `뽑으시면 직원이 ${sure ? '' : '적어도 '}${cur + more}명이 됩니다. ${s.at}명부터는 ${s.short.replace(/적용돼요$/, '적용됩니다').replace(/하셔야 해요$/, '하셔야 합니다').replace(/두셔야 해요$/, '두셔야 합니다')}.` : ''
}

/** '이미 챙기고 계세요' — 그 이야기는 안내도 대본도 다시 꺼내지 않는다 */
export const withStaffKnown = (r: ClientOpsRecord, at: StaffLine, now: string): ClientOpsRecord => (r.decided?.[staffKey(at)]?.a === 'yes' ? r : { ...r, decided: { ...r.decided, [staffKey(at)]: { a: 'yes', at: now } }, updatedAt: now })

/** 표 그대로(말로 물었을 때) — 업종을 모르면 제조업에만 해당되는 것은 그렇다고 적는다 */
export const allStaffSteps = (): { step: StaffStep; only: string }[] => STEPS.map((s) => ({ step: s, only: s.only === 'safety' ? '제조업 등' : '' }))
