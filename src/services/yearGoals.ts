/**
 * D-1128 올해 함께 이룰 것 — 고객과 그해 목표를 셋까지 정해 한 장으로 드리고, 만날 때마다 지금 어디인지 보고, 이룬 것을 보고서 · 재계약까지 잇는다.
 *
 * 예전에는 '올해 매출 15억 · 직원 두 명 더 · 이노비즈' 같은 이야기가 상담 메모 속에만 남아, 한 해가 지나도 함께 무엇을 이뤘는지 말할 것이 없었다.
 *
 *  - 지금 어디인지는 기록에 있는 숫자로만 읽는다(결산 · 직원 수 · 보유 인증 · 실제 입금). 모르면 모른다고 — 지어내지 않는다.
 *  - 이뤘는지는 사람이 누른다. 기록으로 보이면 '이루신 것 같아요' 까지만.
 *  - 고객 종이에는 정한 것과 할 일만. 가능성 · 우리 판정은 없다. 목표는 약속이 아니라고 적는다.
 * 규칙 글이다(AI 아님).
 */
import type { ClientOpsRecord, YearGoal, YearGoalKind } from '../types/clientOps'
import { generateId } from '../storage/localStore'
import { nowIso } from '../lib/appClock'
import { formatWon, readFact, usableFactValue } from './customerFacts'
import { finYearsOf } from './finYears'
import { depositsOf } from './grants/deposits'
import { CERT_LABEL, type CertKey } from './grants/grantMatch'
import { credentialsOf } from './grants/grantProfile'
import { employeeCountOf } from '../tools/shared/clientPrefill'
import { customerWho } from './customerWho'
import { GOALS_PER_YEAR } from './yearGoalShape'

export { GOALS_PER_YEAR }

export const GOAL_KIND_LABEL: Record<YearGoalKind, string> = { sales: '매출', staff: '직원 수', cert: '인증', fund: '자금', etc: '직접 적기' }
export const GOAL_CERTS = Object.keys(CERT_LABEL) as CertKey[]

const won = (n: number): string => (n % 10_000 === 0 ? formatWon(n) : `${n.toLocaleString('ko-KR')}원`)
const md = (d: string): string => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`
const yearOf = (d: string): number => Number(d.slice(0, 4))

/** 지금 정할 해 — 11 · 12월이면 다음 해 */
export const goalYear = (today: string): number => yearOf(today) + (Number(today.slice(5, 7)) >= 11 ? 1 : 0)

export const goalsOf = (r: Pick<ClientOpsRecord, 'yearGoals'>, year: number): YearGoal[] => (r.yearGoals ?? []).filter((g) => g.year === year && g.status !== 'off')
/** 아직 하는 중인 그해 목표 */
export const openGoals = (r: Pick<ClientOpsRecord, 'yearGoals'>, year: number): YearGoal[] => goalsOf(r, year).filter((g) => g.status === 'open')
/** 해가 지났는데 어떻게 됐는지 정하지 않은 목표 */
export const pastGoals = (r: Pick<ClientOpsRecord, 'yearGoals'>, today: string): YearGoal[] => (r.yearGoals ?? []).filter((g) => g.status === 'open' && g.year < yearOf(today))

/** 목표의 이름 — '직원 8명 → 10명' · '이노비즈 인증 받기' */
export function goalTitle(g: Pick<YearGoal, 'kind' | 'text' | 'target' | 'base' | 'cert'>): string {
  const up = (unit: (n: number) => string) => (g.base !== undefined && g.base !== g.target ? `${unit(g.base)} → ${unit(g.target ?? 0)}` : unit(g.target ?? 0))
  if (g.kind === 'sales') return `매출 ${up(won)}`
  if (g.kind === 'staff') return `직원 ${up((n) => `${n}명`)}`
  if (g.kind === 'fund') return `정책자금 · 지원사업 ${won(g.target ?? 0)} 마련`
  if (g.kind === 'cert') return certTitle(g.cert ?? '')
  return g.text
}
const certTitle = (c: string): string => (c === 'lab' ? '기업부설연구소 세우기' : `${CERT_LABEL[c as CertKey] ?? '인증'} ${c === 'venture' || c === 'women' ? '확인' : '인증'} 받기`)
/** 말 속에서 부르는 짧은 이름 — '매출 15억원' · '직원 10명' */
export function goalShort(g: YearGoal): string {
  if (g.kind === 'sales') return `매출 ${won(g.target ?? 0)}`
  if (g.kind === 'staff') return `직원 ${g.target}명`
  if (g.kind === 'fund') return `자금 ${won(g.target ?? 0)}`
  if (g.kind === 'cert') return g.cert === 'lab' ? '연구소 세우기' : (CERT_LABEL[g.cert as CertKey] ?? '인증')
  return g.text
}

/** 정할 때 보여 줄 지금 숫자 — 기록에 있는 것만 */
export function goalBase(r: ClientOpsRecord, kind: YearGoalKind): { base?: number; baseOf?: string } {
  if (kind === 'sales') {
    const last = [...finYearsOf(r)].reverse().find((y) => (y.values.revenue ?? 0) > 0 && (y.months ?? 12) === 12)
    return last ? { base: last.values.revenue, baseOf: `${last.year}년 결산` } : {}
  }
  if (kind === 'staff') {
    const n = employeeCountOf(usableFactValue(r, 'employeeCount'))
    const on = readFact(r, 'employeeCount')?.updatedAt.slice(0, 10) ?? ''
    return n === null ? {} : { base: n, ...(on ? { baseOf: md(on) } : {}) }
  }
  return {}
}

export interface GoalNow {
  /** '지금 9명 — 3월 4일에 적은 수' · '2027년 결산이 나오면 알 수 있어요' */
  text: string
  /** 기록으로는 이룬 것으로 보인다 */
  reached: boolean
}
/** 지금 어디인가 — 기록에 있는 숫자로만 */
export function goalNow(r: ClientOpsRecord, g: YearGoal, today: string): GoalNow {
  if (g.kind === 'sales') {
    const row = finYearsOf(r).find((y) => y.year === g.year && (y.values.revenue ?? 0) > 0)
    if (!row) return { text: `${g.year}년 결산이 나오면 알 수 있어요`, reached: false }
    const n = row.values.revenue as number
    return { text: `${g.year}년 결산 매출 ${won(n)}`, reached: (row.months ?? 12) === 12 && n >= (g.target ?? Infinity) }
  }
  if (g.kind === 'staff') {
    const n = employeeCountOf(usableFactValue(r, 'employeeCount'))
    const on = readFact(r, 'employeeCount')?.updatedAt.slice(0, 10) ?? ''
    if (n === null) return { text: '직원 수를 아직 몰라요', reached: false }
    return { text: `지금 ${n}명${on ? ` — ${md(on)}에 적은 수` : ''}`, reached: n >= (g.target ?? Infinity) && (!on || yearOf(on) === g.year) }
  }
  if (g.kind === 'cert') {
    const have = credentialsOf(r, today).certs.includes(g.cert as CertKey)
    return { text: have ? '회사 정보에 있어요' : '아직 회사 정보에 없어요', reached: have }
  }
  if (g.kind === 'fund') {
    const sum = r.fundingApplications.flatMap((a) => depositsOf(a)).filter((d) => d.on.startsWith(`${g.year}-`)).reduce((n, d) => n + d.amount, 0)
    return { text: sum > 0 ? `${g.year}년에 들어온 돈 ${won(sum)}` : `${g.year}년에 들어온 돈이 아직 없어요`, reached: sum >= (g.target ?? Infinity) }
  }
  return { text: g.checks?.length ? '' : '들은 이야기를 적어 두면 여기에 보여요', reached: false }
}

/* ------------------------------------------------------------------ */
/* 저장 — 부르는 쪽이 editClient 안에서                                    */
/* ------------------------------------------------------------------ */
export type GoalDraft = Pick<YearGoal, 'year' | 'kind'> & Partial<Pick<YearGoal, 'id' | 'text' | 'target' | 'base' | 'baseOf' | 'cert' | 'how'>>
export const newGoalId = (): string => `yg_${generateId()}`

/** 정하거나 고친다 — 그해 셋이 찼으면 null */
export function withGoal(r: ClientOpsRecord, d: GoalDraft, now = nowIso()): ClientOpsRecord | null {
  const list = r.yearGoals ?? []
  const was = list.find((g) => g.id === d.id)
  if (!was && goalsOf(r, d.year).length >= GOALS_PER_YEAR) return null
  const next: YearGoal = {
    ...(was ?? { id: d.id ?? newGoalId(), status: 'open' as const, at: now }),
    year: d.year,
    kind: d.kind,
    text: d.kind === 'etc' ? (d.text ?? '') : '',
    target: d.target,
    base: d.base,
    baseOf: d.baseOf,
    cert: d.kind === 'cert' ? d.cert : undefined,
    how: d.how,
    updatedAt: now,
  }
  return { ...r, yearGoals: was ? list.map((g) => (g.id === was.id ? next : g)) : [...list, next] }
}
const patch = (r: ClientOpsRecord, id: string, change: (g: YearGoal) => YearGoal): ClientOpsRecord => ({ ...r, yearGoals: (r.yearGoals ?? []).map((g) => (g.id === id ? change(g) : g)) })
export const withGoalDone = (r: ClientOpsRecord, id: string, on: string, now = nowIso()): ClientOpsRecord => patch(r, id, (g) => ({ ...g, status: 'done', doneOn: on, updatedAt: now }))
export const withGoalOpen = (r: ClientOpsRecord, id: string, now = nowIso()): ClientOpsRecord => patch(r, id, ({ doneOn: _drop, ...g }) => ({ ...g, status: 'open', updatedAt: now }))
export const withGoalOff = (r: ClientOpsRecord, id: string, now = nowIso()): ClientOpsRecord => patch(r, id, ({ doneOn: _drop, ...g }) => ({ ...g, status: 'off', updatedAt: now }))
export const withGoalCheck = (r: ClientOpsRecord, id: string, check: { id: string; on: string; text: string }, now = nowIso()): ClientOpsRecord =>
  patch(r, id, (g) => ({ ...g, checks: [check, ...(g.checks ?? []).filter((c) => c.id !== check.id)], updatedAt: now }))
/** 해가 지난 뒤에 [이뤘어요] 를 누른 목표 — 그해에 이뤘다는 것만 알고 날은 모른다(날을 지어내지 않는다) */
export const goalYearEnd = (year: number): string => `${year}-12-31`
export const goalDayKnown = (g: Pick<YearGoal, 'year' | 'doneOn'>): boolean => !!g.doneOn && g.doneOn !== goalYearEnd(g.year)
/** 지난해 목표를 올해로 — 지난해 것은 접고 올해 것을 새로(지금 숫자로 다시). 올해 셋이 찼으면 null */
export function withGoalCarried(r: ClientOpsRecord, id: string, year: number, newId: string, now = nowIso()): ClientOpsRecord | null {
  const g = (r.yearGoals ?? []).find((x) => x.id === id)
  if (!g) return null
  const base = goalBase(r, g.kind)
  const added = withGoal(r, { id: newId, year, kind: g.kind, text: g.text, target: g.target, cert: g.cert, how: g.how, ...base }, now)
  return added && withGoalOff(added, id, now)
}

/* ------------------------------------------------------------------ */
/* 고객에게                                                              */
/* ------------------------------------------------------------------ */
export const GOAL_NOTE = '목표는 함께 정한 방향이며 결과를 약속드리는 것은 아닙니다. 심사가 있는 일은 담당 기관이 정합니다.'
export interface GoalPaper {
  year: number
  companyName: string
  rows: { id: string; title: string; how: string; done: string }[]
}
export function goalPaper(r: ClientOpsRecord, year: number): GoalPaper {
  return {
    year,
    companyName: r.companyName.trim(),
    rows: goalsOf(r, year).map((g) => ({ id: g.id, title: goalTitle(g), how: g.how ?? '', done: g.status === 'done' ? (goalDayKnown(g) ? `${Number((g.doneOn as string).slice(5, 7))}월에 이루셨습니다` : '이루셨습니다') : '' })),
  }
}
export function goalText(r: ClientOpsRecord, p: GoalPaper, sender: string): string {
  const who = customerWho(r)
  const lines = p.rows.map((x, i) => `${i + 1}. ${x.title}${x.done ? ` — ${x.done}` : ''}${x.how ? `\n   ${x.how}` : ''}`)
  return [`${who}, ${p.year}년에 함께 이룰 것을 정리해 보내 드립니다.`, '', ...lines, '', '만나 뵐 때마다 어디까지 왔는지 같이 보겠습니다.', `※ ${GOAL_NOTE}`, ...(sender ? ['', sender] : [])].join('\n')
}

/** 성과 보고서 · 재계약 제안서 — 그 기간에 이룬 목표 */
export function goalsDoneIn(r: Pick<ClientOpsRecord, 'yearGoals'>, from: string, to: string): { id: string; text: string; on: string; /** 해만 안다 — 날을 적지 않는다 */ yearOnly: boolean }[] {
  return (r.yearGoals ?? [])
    .filter((g) => g.status === 'done' && !!g.doneOn && g.doneOn >= from && g.doneOn <= to)
    .sort((a, b) => (a.doneOn as string).localeCompare(b.doneOn as string))
    .map((g) => ({ id: g.id, text: goalTitle(g), on: g.doneOn as string, yearOnly: !goalDayKnown(g) }))
}

/** 만나서 여쭐 말 — 정한 목표가 있으면 어디까지 왔는지, 없으면 새해 석 달 동안 무엇을 이루고 싶은지. 없으면 null */
export const goalAskKey = (year: number): string => `goals:${year}`
export function goalAsk(r: ClientOpsRecord, today: string): { id: string; say: string; note: string } | null {
  const year = goalYear(today)
  const old = pastGoals(r, today)
  const open = openGoals(r, yearOf(today))
  const names = (list: readonly YearGoal[]) => list.map(goalShort).join(' · ')
  if (open.length) return { id: 'goal', say: `올해 함께 정한 목표(${names(open)}), 지금 어디까지 오셨어요?`, note: open.map((g) => goalNow(r, g, today).text).filter(Boolean).join(' · ') }
  if (old.length && !goalsOf(r, year).length) return { id: 'goal', say: `${old[0].year}년에 정한 목표(${names(old)})는 어떻게 되셨어요? 올해는 무엇을 이루고 싶으세요?`, note: '이룬 것은 적어 두면 성과 보고서에 들어가요' }
  if (goalsOf(r, year).length || r.decided?.[goalAskKey(year)]) return null
  const month = Number(today.slice(5, 7))
  if (month > 3 && month < 11) return null
  return { id: 'goal', say: `${year === yearOf(today) ? '올해' : '내년에'} 회사에서 꼭 이루고 싶으신 것을 세 가지만 꼽으면 무엇일까요?`, note: '적어 두면 한 장으로 드리고 만날 때마다 같이 봐요' }
}
/** 개요 탭 한 줄 — '올해 목표 1/3 이룸 · 매출 15억원 · 직원 10명' */
export function goalLine(r: ClientOpsRecord, today: string): string {
  const year = goalsOf(r, yearOf(today)).length ? yearOf(today) : goalYear(today)
  const list = goalsOf(r, year)
  if (!list.length) return pastGoals(r, today).length ? `지난 목표 ${pastGoals(r, today).length}개 — 어떻게 됐는지 적기` : ''
  const done = list.filter((g) => g.status === 'done').length
  return `${year}년 목표 ${done ? `${list.length}개 중 ${done}개 이룸` : `${list.length}개`} · ${list.map(goalShort).join(' · ')}`
}
