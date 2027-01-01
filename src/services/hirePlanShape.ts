/** D-1107 채용 계획 — 저장된 값 다듬기 · 때와 사람 수를 적는 말(업체 기록을 읽을 때마다 지나가므로 다른 파일을 끌어오지 않는다) */
import type { HirePlan, HirePlanKind } from '../types/clientOps'
import type { QuestionKey } from './scenarioAnswers'

export const HIRE_PLAN_KINDS: readonly HirePlanKind[] = ['youth', 'senior', 'woman', 'disabled', 'hire', 'convert', 'leave']
/** 한 업체에 남겨 두는 계획 수 — 끝난 것도 함께 */
export const HIRE_PLANS_MAX = 24
const DAY = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/
const MONTH = /^\d{4}-(?:0[1-9]|1[0-2])$/

export const isPlanWhen = (v: unknown): v is string => typeof v === 'string' && (v === '' || MONTH.test(v) || DAY.test(v))
export const isPlanDay = (v: unknown): v is string => typeof v === 'string' && DAY.test(v)
/** 몇 명 — 1 ~ 99 만(모르면 null) */
export const planCount = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 99 ? v : null)

/** 너무 많으면 끝난 것이 오래된 차례로 밀려난다 — 남은 계획은 지우지 않는다 */
export const cutPlans = (list: readonly HirePlan[]): HirePlan[] =>
  list.length <= HIRE_PLANS_MAX
    ? [...list]
    : [...list.filter((p) => p.status === 'planned'), ...list.filter((p) => p.status !== 'planned').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))].slice(0, Math.max(HIRE_PLANS_MAX, list.filter((p) => p.status === 'planned').length))

export function normalizeHirePlans(value: unknown): { hirePlans?: HirePlan[] } {
  if (!Array.isArray(value)) return {}
  const seen = new Set<string>()
  const out: HirePlan[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const v = raw as Record<string, unknown>
    if (typeof v.id !== 'string' || !v.id || seen.has(v.id) || !HIRE_PLAN_KINDS.includes(v.kind as HirePlanKind)) continue
    seen.add(v.id)
    const status = v.status === 'done' || v.status === 'off' ? v.status : 'planned'
    out.push({
      id: v.id.slice(0, 80),
      kind: v.kind as HirePlanKind,
      count: planCount(v.count),
      when: isPlanWhen(v.when) ? v.when : '',
      status,
      ...(status === 'done' && isPlanDay(v.doneOn) ? { doneOn: v.doneOn } : {}),
      ...(isPlanDay(v.appliedOn) ? { appliedOn: v.appliedOn } : {}),
      ...(status === 'planned' && isPlanDay(v.toldDoneOn) ? { toldDoneOn: v.toldDoneOn } : {}),
      ...(status === 'planned' && v.recheck && typeof v.recheck === 'object' && isPlanDay((v.recheck as { on?: unknown }).on)
        ? { recheck: { on: (v.recheck as { on: string }).on, said: String((v.recheck as { said?: unknown }).said ?? '').slice(0, 80), ...((v.recheck as { maybe?: unknown }).maybe === true ? { maybe: true as const } : {}) } }
        : {}),
      ...(typeof v.said === 'string' && v.said.trim() ? { said: v.said.trim().slice(0, 80) } : {}),
      at: typeof v.at === 'string' ? v.at : '',
      updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : typeof v.at === 'string' ? v.at : '',
    })
  }
  // 두 기기에서 같은 말을 다른 날 적었으면 한 줄로(먼저 적은 줄이 남는다)
  const twin = (p: HirePlan, i: number): boolean =>
    p.status === 'planned' && !!p.said && out.some((x, j) => j !== i && x.status === 'planned' && x.said === p.said && x.kind === p.kind && x.when === p.when && x.count === p.count && (x.at < p.at || (x.at === p.at && j < i)))
  const list = out.filter((p, i) => !twin(p, i))
  return list.length ? { hirePlans: cutPlans(list) } : {}
}

/** 상담에서 들은 계획 하나 — 누구를 · 몇 명 · 언제 */
export interface HireSaid {
  kind: HirePlanKind
  count: number | null
  /** 'YYYY-MM' · 'YYYY-MM-DD' · 모르면 '' */
  when: string
  /** 때를 옮긴다는 말이었나 — 새 때를 못 정했어도('하반기로 미루신대') 적힌 때는 이제 맞지 않는다 */
  moved?: true
  /** '더 · 추가로 · 다른 직원' — 있던 계획을 고친 것이 아니라 새 계획이다 */
  more?: true
  /** 옮기기 전의 때('5월 청년 채용은 7월로') — 계획이 여럿일 때 어느 것인지 */
  from?: string
  /** 말에 나온 달들(그 계획의 때라고 정하지 못한 것까지) — 적힌 때와 다르면 묻는다 */
  seen?: string[]
  /** 때를 말했는데 어느 달인지 못 정했다('여름 지나서 · 하반기에') — 적힌 때가 있으면 그대로인지 묻는다 */
  vague?: true
  /** 마음을 바꾼 말 · 앞말을 고친 말이 같이 있다 — 적힌 계획이 그대로인지 묻는다 */
  flip?: true
  /** 모르는 낱말이 끼었거나 말을 고쳐 말한 것 — 적어 두되 사람이 맞는지 보기 전에는 고객에게 안내하지 않는다 */
  unsure?: true
}

/** 상황 예시 질문 → 계획의 갈래 */
const KIND_OF: Partial<Record<QuestionKey, HirePlanKind>> = {
  hireYouth: 'youth',
  hireSenior: 'senior',
  hireWoman: 'woman',
  hireDisabled: 'disabled',
  hireAny: 'hire',
  contract: 'convert',
  childcare: 'leave',
}
export const planKindOf = (q: QuestionKey): HirePlanKind | null => KIND_OF[q] ?? null

/** '3월' · '내년 2월 10일' — 모르면 '' */
export function planWhenText(when: string, today: string): string {
  if (!when) return ''
  const diff = Number(when.slice(0, 4)) - Number(today.slice(0, 4))
  const y = diff === 0 ? '' : diff === 1 ? '내년 ' : diff === -1 ? '지난해 ' : `${when.slice(0, 4)}년 `
  return `${y}${Number(when.slice(5, 7))}월${when.length > 7 ? ` ${Number(when.slice(8, 10))}일` : ''}`
}
/** '3월 · 2명' */
export const hireSaidText = (p: Pick<HireSaid, 'count' | 'when'>, today: string): string => [planWhenText(p.when, today), p.count ? `${p.count}명` : ''].filter(Boolean).join(' · ')

/** 남은 계획이 몇 개인지(더보기 메뉴의 숫자) */
export const openPlanCount = (record: { hirePlans?: readonly HirePlan[] }): number => (record.hirePlans ?? []).filter((p) => p.status === 'planned').length

/** 청년 · 시니어처럼 나누어 적지 않는 사람들('경력직 · 생산직 · 알바') — 이 말이 있으면 다른 갈래 계획 이야기가 아니다 */
export const otherStaff = (clause: string): boolean => /경력(?!\s*단절)|생산직|사무직|영업|현장|알바|아르바이트|기사|매니저|디자이너|연구원|개발자|계약직|정규직/.test(clause)

/** 화면에 쓰는 답 — 있음 · 없음 · 안 하기로 · 이미 함 · 그대로인지 확인 */
export const talkWord = (t: { key?: string; a: 'yes' | 'no'; step?: 'off' | 'did' | 'check'; keep?: true; unsure?: true; all?: true; plan?: { unsure?: true } }): string =>
  (t.step === 'check' || (t.step === 'off' && (t.unsure || (t.key === 'hireAny' && !t.all))) ? '그대로인지 확인' : t.plan?.unsure ? '계획인지 확인' : t.step === 'did' ? '이미 함' : t.step === 'off' && t.keep ? '안 하기로' : t.a === 'yes' ? '있음' : '없음')
