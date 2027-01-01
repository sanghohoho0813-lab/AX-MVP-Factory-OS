/**
 * D-1009 상담에서 들은 사정 → 먼저 제안할 것 · 말하기 대본.
 *
 * 예전에는 첫 미팅에서 '청년을 뽑을 계획 · 가지급금이 있다' 를 적어도 상황 예시(더 보기 안)만 바뀌고, 맨 위 '먼저 제안할 것' · 진단서 · 대본은
 * 여전히 '명부를 올리면 · 주주명부를 알면' 이라고만 했다 — 대표님이 방금 말한 것을 빼고 제안하는 셈이었다.
 *
 *  - 읽는 것은 대표의 답(decided['scn.*'] 의 '예')뿐 — 새 칸 0 · 말하지 않은 것을 짐작하지 않는다.
 *  - 후보 지원금은 채용 진단 엔진(diagnoseHiring) 그대로 — 상황 예시(scenarios)와 같은 함수 · 같은 가정(D-618 판정 한 곳).
 *  - 서류로 확인한 숫자가 없으니 금액은 말하지 않고, 색은 '검토해 볼 만함' 까지만.
 * 규칙 계산이다(AI 아님).
 */
import type { ClientOpsRecord } from '../types/clientOps'
import type { ClientFacts } from '../tools/shared/clientPrefill'
import { CONVERT_SMALL_MAX, CONVERT_YOUTH, diagnoseHiring, type HiringAnswers } from '../tools/employment/lib/eligibility'
import { DEFAULT_PROGRAMS } from '../tools/employment/lib/programs'
import { youthRegionOf } from '../tools/employment/lib/youthRegion'
import { todayLocalDate } from '../lib/appClock'
import { josa } from '../lib/josa'
import { wonOf } from './customerFacts'
import { placeOf } from './grants/grantMatch'
import { isCustomerAudience } from '../config/customerAudience'
import { openPlans, planAskSay, planStillSay } from './hirePlan'
import { hireSaidText, planKindOf, planWhenText } from './hirePlanShape'
import { scenarioAnswer, type QuestionKey } from './scenarioAnswers'
import { scenarioPreset, type ScenarioPreset } from './scenarioPresets'

const CAPITAL = new Set(['서울', '경기', '인천'])

function regionOf(facts: ClientFacts): { region: HiringAnswers['region']; known: boolean } {
  // D-242: '전라남도 · 충청북도 · 경상남도 …' 긴 이름도 — 예전에는 짧은 이름만 알아 이 업체들이 '주소 모름 → 수도권' 으로 계산됐다
  const sido = placeOf(facts.address).sido
  if (!sido) return { region: '수도권', known: false }
  return { region: CAPITAL.has(sido) ? '수도권' : '비수도권', known: true }
}

/** 채용 상황 하나 → 채용 진단(상황 예시 · 먼저 제안할 것이 같이 쓴다) */
export function hiringPlanOf(h: NonNullable<ScenarioPreset['hiring']>, facts: ClientFacts, today: string = todayLocalDate()) {
  const { region, known } = regionOf(facts)
  const answers: HiringAnswers = { ...h, milMonths: 0, region, youthRegion: youthRegionOf(facts.address), companySize: facts.employeeCount, preApply: true, noLayoff: true, aboveFloor: true, youthEligible: true }
  const rows = diagnoseHiring(answers, Object.values(DEFAULT_PROGRAMS), today)
  const rec = rows.filter((r) => r.status === 'recommend')
  const maybe = rows.filter((r) => r.status === 'maybe')
  return { rows, rec, maybe, region, known }
}

/* ------------------------------------------------------------------ */
/* 고용지원금 — 채용 계획 · 직원 사정                                       */
/* ------------------------------------------------------------------ */

interface HireSaid {
  q: QuestionKey
  preset: string
  /** 화면 · 종이에 쓰는 이름 */
  label: string
  /** 그 사정에 무엇을 하면(후보 앞에 붙는 말) */
  when?: string
  /** 새로 뽑는 것(직원이 0명이어도 말한다) */
  hire?: boolean
  /** 이 사정에서 말할 지원금 — 그 밖의 '검토' 후보(같은 '재직자' 묶음)를 이 사정의 답처럼 말하지 않는다 */
  program: string
}

/** 위에서부터 — 뽑을 계획이 먼저(때를 놓치면 못 받는 것) */
const HIRES: readonly HireSaid[] = [
  { q: 'hireYouth', preset: 'emp-youth', program: 'youth_jump', label: '청년 채용 계획', hire: true },
  { q: 'hireSenior', preset: 'emp-senior', program: 'senior_intern', label: '만 60세 이상 채용 계획', hire: true },
  { q: 'hireWoman', preset: 'emp-woman', program: 'saeil_women', label: '경력단절 여성 채용 계획', hire: true },
  { q: 'hireDisabled', preset: 'emp-disabled', program: 'disabled_emp', label: '장애인 채용 계획', hire: true },
  { q: 'childcare', preset: 'emp-childcare', program: 'parental_leave', label: '육아휴직 직원' },
  { q: 'contract', preset: 'emp-convert', program: 'regular_convert', label: '계약직 직원', when: '정규직으로 바꾸면 ' },
  { q: 'retireKeep', preset: 'emp-retire-keep', program: 'senior_continue', label: '정년이 된 직원', when: '계속 고용하면 ' },
]

export interface HeardNeed {
  /** 말씀하신 것 이름('청년 채용 계획') */
  label: string
  headline: string
  detail: string
  missing: string[]
  /** 이 상황으로 바로 여는 상황 예시 */
  preset: string
  /** 고객에게 읽을 첫 문장 */
  say: string
}

/** D-1107 그 사정의 남은 계획 — 때 · 사람 수를 들었으면 추천 글 · 대본에도 */
const planOfQ = (record: Partial<Pick<ClientOpsRecord, 'hirePlans'>>, q: QuestionKey) => openPlans(record).find((p) => p.kind === planKindOf(q) && (p.when || p.count))

export function heardHiring(record: Pick<ClientOpsRecord, 'decided'> & Partial<Pick<ClientOpsRecord, 'hirePlans'>>, facts: ClientFacts, today: string = todayLocalDate()): HeardNeed | null {
  const said = HIRES.filter((h) => scenarioAnswer(record, h.q) === 'yes' && (h.hire || facts.employeeCount !== 0))
  for (const h of said) {
    const s = scenarioPreset(h.preset)
    if (!s?.hiring) continue
    const { rec, maybe } = hiringPlanOf(s.hiring, facts, today)
    // 걸리는 조건이 있으면(정규직 전환 지원금은 30인 미만 …) 후보라고 말하지 않는다
    const row = [...rec, ...maybe].find((r) => r.program.id === h.program && !r.blockers.length)
    if (!row) continue
    const hit = row.program
    const care = row.cautions.find((c) => !c.includes('나이 미입력'))?.replace(/\([^)]*\)/g, '') ?? ''
    // D-1076 2027년 참여신청부터 30인 이상 회사는 비정규직 '청년' 을 바꿀 때만 — 나이를 모르니 그 말을 붙인다
    const when = h.program === 'regular_convert' && (facts.employeeCount ?? 0) >= CONVERT_SMALL_MAX ? `만 ${CONVERT_YOUTH.max}세 이하를 ${h.when}` : (h.when ?? '')
    const others = said.filter((x) => x !== h).map((x) => x.label)
    // 규칙표가 '채용 전 신청' 이라고 한 지원금만 — 뽑은 뒤 신청하는 것(장애인 고용장려금)에 그렇게 말하지 않는다
    const before = !!h.hire && hit.match.preApply
    const plan = planOfQ(record, h.q)
    return {
      label: h.label,
      headline: `말씀하신 ${h.label}${plan ? `(${hireSaidText(plan, today)})` : ''} — ${when}${hit.name} 후보예요`,
      detail: [before ? '뽑기 전에 신청할 것부터 확인' : '', care, others.length ? `그 밖에 말씀하신 것 · ${others.join(' · ')}` : '', '요건 · 금액은 상황 예시에서 · 1차 후보'].filter(Boolean).join(' · '),
      missing: ['4대보험 가입자 명부'],
      preset: h.preset,
      say: `대표님, 지난번에 ${plan?.when ? `${planWhenText(plan.when, today)}에 ` : ''}${h.label}이 있다고 하셨죠. ${when}${josa(hit.name, '을/를')} 검토해 볼 만해요.${before ? ' 뽑기 전에 신청할 것이 있어서 시기부터 맞춰야 해요.' : ''}`,
    }
  }
  // D-1107 누구를 뽑을지는 아직 모르는 계획 — 어떤 분이냐에 따라 먼저 신청할 것이 갈린다
  if (!said.some((h) => h.hire) && scenarioAnswer(record, 'hireAny') === 'yes') {
    const plan = planOfQ(record, 'hireAny')
    return {
      label: '직원 채용 계획',
      headline: `말씀하신 직원 채용 계획${plan ? `(${hireSaidText(plan, today)})` : ''} — 어떤 분을 뽑는지에 따라 먼저 신청할 것이 있어요`,
      detail: '청년 · 만 60세 이상 · 경력단절 여성은 뽑기 전에 신청부터 · 요건 · 금액은 상황 예시에서 · 1차 후보',
      missing: ['4대보험 가입자 명부'],
      preset: 'emp-youth',
      say: `대표님, 지난번에 ${plan?.when ? `${planWhenText(plan.when, today)}에 ` : ''}직원을 새로 뽑으신다고 하셨죠. 어떤 분을 뽑으시느냐에 따라 뽑기 전에 먼저 신청할 것이 있어요.`,
    }
  }
  return null
}

/* ------------------------------------------------------------------ */
/* 절세 — 숫자를 아직 모를 때                                              */
/* ------------------------------------------------------------------ */

/** 이미 아는 것 — 있는 자료를 다시 달라고 하지 않는다 */
export interface TaxKnown {
  /** 가지급금 잔액을 적어 두었다(0원 포함) — 그 판정이 따로 나온다 */
  loan: boolean
  shares: boolean
  salary: boolean
  ceoStart: boolean
  /** 재무제표를 이미 받아 두었다 — 다시 달라고 하지 않는다 */
  statements: boolean
}

export function heardTax(record: Pick<ClientOpsRecord, 'decided'>, known: TaxKnown): HeardNeed[] {
  const yes = (q: QuestionKey) => scenarioAnswer(record, q) === 'yes'
  const detail = '대표님 말씀으로 본 1차 후보'
  const salary = known.salary ? [] : ['대표 급여']
  const lack = [...(known.shares ? [] : ['주주명부']), ...(known.statements ? [] : ['최근 재무제표'])]
  const out: HeardNeed[] = []
  if (yes('loan') && !known.loan)
    out.push({
      label: '가지급금',
      headline: known.statements ? '말씀하신 가지급금 — 받아 둔 재무제표에서는 못 찾았어요 · 잔액만 여쭤보면 해마다 새는 돈을 계산해요' : '말씀하신 가지급금 — 재무제표로 잔액을 확인하면 해마다 새는 돈을 계산해요',
      detail,
      missing: [known.statements ? '가지급금 잔액' : '최근 재무제표', ...salary],
      preset: 'tax-loan',
      say: known.statements
        ? '대표님, 지난번에 가지급금이 있다고 하셨죠. 보내 주신 재무제표에서는 바로 보이지 않아서요 — 지금 잔액이 얼마쯤인지 알려 주시면, 그대로 둘 때 해마다 얼마가 새는지 보여 드릴 수 있어요.'
        : '대표님, 지난번에 가지급금이 있다고 하셨죠. 재무제표로 잔액만 확인하면, 그대로 둘 때 해마다 얼마가 새는지 보여 드릴 수 있어요.',
    })
  if (yes('retire') && !(known.ceoStart && known.salary))
    out.push({
      label: '대표 퇴직금',
      headline: `말씀하신 대표 퇴직금 — ${[known.ceoStart ? '' : '취임일', known.salary ? '' : '급여'].filter(Boolean).join(' · ')}만 알면 한도와 세금을 계산해요`,
      detail,
      missing: [...(known.ceoStart ? [] : ['대표 취임일']), ...salary],
      preset: 'tax-retire',
      say: '대표님, 지난번에 퇴임 · 퇴직금 이야기를 하셨죠. 취임하신 날과 급여를 알면 지금 받으실 수 있는 한도와 세금을 바로 계산해 드려요.',
    })
  if (yes('succession'))
    out.push({
      label: '자녀 지분 이전',
      headline: `말씀하신 자녀 지분 이전 — ${lack.length ? `${josa(lack.map((x) => x.replace('최근 ', '')).join(' · '), '을/를')} 받으면` : '받아 둔 주주명부 · 재무제표로'} 증여 · 승계 길을 견줘요`,
      detail,
      missing: lack,
      preset: 'tax-succession',
      say: `대표님, 지난번에 자녀분께 지분을 넘기실 계획이 있다고 하셨죠. ${lack.length === 2 ? '주주명부와 재무제표를 주시면' : lack.length ? `${josa(lack[0].replace('최근 ', ''), '을/를')} 주시면` : '받아 둔 주주명부와 재무제표로'} 어떤 길이 세금이 덜 드는지 견줘 드려요.`,
    })
  return out
}

/* ------------------------------------------------------------------ */
/* 말하기 대본 — 들은 것을 이어서                                            */
/* ------------------------------------------------------------------ */

/** 들은 사정마다 다음에 여쭐 한 마디 — 위에서부터 셋까지 */
const FOLLOW: readonly { q: QuestionKey; label: string; ask: string; about?: 'hire' | 'fund' }[] = [
  { q: 'hireYouth', label: '청년 채용', ask: '청년은 언제쯤 · 몇 분을 뽑으실 생각이세요?', about: 'hire' },
  { q: 'hireSenior', label: '만 60세 이상 채용', ask: '만 60세 이상은 언제쯤 · 몇 분을 뽑으실 생각이세요?', about: 'hire' },
  { q: 'hireWoman', label: '경력단절 여성 채용', ask: '경력단절 여성은 언제쯤 · 몇 분을 뽑으실 생각이세요?', about: 'hire' },
  { q: 'hireDisabled', label: '장애인 채용', ask: '장애인은 언제쯤 · 몇 분을 뽑으실 생각이세요?', about: 'hire' },
  { q: 'hireAny', label: '직원 채용', ask: '직원은 언제쯤 · 몇 분을 뽑으실 생각이세요? 어떤 분을 생각하세요?', about: 'hire' },
  { q: 'loan', label: '가지급금', ask: '가지급금은 지금 얼마쯤 남아 있나요?' },
  { q: 'facility', label: '설비 투자', ask: '설비는 언제쯤 · 얼마 정도로 보고 계세요?', about: 'fund' },
  { q: 'interior', label: '인테리어', ask: '공사는 언제쯤 · 얼마 정도로 보고 계세요?', about: 'fund' },
  { q: 'highRateLoan', label: '금리 높은 대출', ask: '금리가 높은 대출은 얼마쯤 남아 있나요?', about: 'fund' },
  { q: 'childcare', label: '육아휴직', ask: '육아휴직은 언제부터 · 얼마나 쓰실 예정인가요?' },
  { q: 'contract', label: '계약직 직원', ask: '계약직 직원은 몇 분이고 계약은 언제 끝나세요?' },
  { q: 'retireKeep', label: '정년이 된 직원', ask: '정년이 됐거나 곧 되는 직원은 몇 분이세요?' },
  { q: 'succession', label: '자녀 지분 이전', ask: '자녀분은 지금 회사에서 일하고 계세요?' },
  { q: 'retire', label: '대표님 퇴직금', ask: '퇴임은 언제쯤으로 생각하고 계세요?' },
]

export interface HeardFollow {
  labels: string[]
  asks: string[]
  /** 채용 · 자금 이야기를 이미 들었다 — 같은 것을 처음처럼 다시 묻지 않는다 */
  hire: boolean
  fund: boolean
}

export function heardFollow(record: Partial<Pick<ClientOpsRecord, 'decided' | 'taxProfile' | 'hirePlans'>>, today: string = todayLocalDate()): HeardFollow {
  const decided = { decided: record.decided }
  const loan = String(record.taxProfile?.loanBalance ?? '').trim()
  const loanKnown = loan !== ''
  // 서류로 0원이 확인된 가지급금은 다시 꺼내지 않는다
  const on = FOLLOW.filter((f) => scenarioAnswer(decided, f.q) === 'yes' && !(f.q === 'loan' && loanKnown && wonOf(loan) === 0))
  // 답으로 들은 것이 없어도 계획만 적어 두었으면(채용 계획 창 · 말로) 처음처럼 묻지 않는다
  const told = isCustomerAudience() ? [] : openPlans(record).filter((p) => (p.when || p.count) && !on.some((f) => planKindOf(f.q) === p.kind))
  return {
    labels: on.slice(0, 3).map((f) => f.label),
    asks: [...on.filter((f) => !(f.q === 'loan' && loanKnown)).map((f) => planAskSay(record, f.q, today) || f.ask), ...told.map((p) => planStillSay(p, today))].slice(0, 3),
    hire: on.some((f) => f.about === 'hire') || told.some((p) => p.kind !== 'convert' && p.kind !== 'leave'),
    fund: on.some((f) => f.about === 'fund'),
  }
}
