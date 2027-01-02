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
import { localDateOf, nowIso } from '../lib/appClock'
import { formatWon, readFact, usableFactValue } from './customerFacts'
import { finYearsOf } from './finYears'
import { depositsOf } from './grants/deposits'
import { CERT_LABEL, type CertKey } from './grants/grantMatch'
import { credentialsOf } from './grants/grantProfile'
import { employeeCountOf } from '../tools/shared/clientPrefill'
import { customerWho } from './customerWho'
import { PRIVATE_WORK } from './sayName'
import { GOALS_PER_YEAR, goalIdentity } from './yearGoalShape'

export { GOALS_PER_YEAR }

export const GOAL_KIND_LABEL: Record<YearGoalKind, string> = { sales: '매출', staff: '직원 수', cert: '인증', fund: '자금', etc: '직접 적기' }
export const GOAL_CERTS = Object.keys(CERT_LABEL) as CertKey[]

const won = (n: number): string => (n % 10_000 === 0 ? formatWon(n) : `${n.toLocaleString('ko-KR')}원`)
const md = (d: string): string => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`
/** 해가 다르면 해까지 — 지난해 3월에 적은 수가 올해 3월 것처럼 보이지 않게 */
const dayWord = (d: string): string => (d.slice(0, 4) === localDateOf(nowIso()).slice(0, 4) ? md(d) : `${d.slice(0, 4)}년 ${md(d)}`)
const yearOf = (d: string): number => Number(d.slice(0, 4))

/** 지금 정할 해 — 11 · 12월이면 다음 해 */
export const goalYear = (today: string): number => yearOf(today) + (Number(today.slice(5, 7)) >= 11 ? 1 : 0)

export const goalsOf = (r: Pick<ClientOpsRecord, 'yearGoals'>, year: number): YearGoal[] => (r.yearGoals ?? []).filter((g) => g.year === year && g.status !== 'off')
/** 아직 하는 중인 그해 목표 */
export const openGoals = (r: Pick<ClientOpsRecord, 'yearGoals'>, year: number): YearGoal[] => goalsOf(r, year).filter((g) => g.status === 'open')
/** 해가 지났는데 어떻게 됐는지 정하지 않은 목표 */
export const pastGoals = (r: Pick<ClientOpsRecord, 'yearGoals'>, today: string): YearGoal[] => (r.yearGoals ?? []).filter((g) => g.status === 'open' && g.year < yearOf(today))

/** 목표의 이름 — '직원 8명 → 10명' · '이노비즈 인증 받기' */
export function goalTitle(g: Pick<YearGoal, 'kind' | 'text' | 'target' | 'base' | 'baseOf' | 'cert'> & { year?: number }): string {
  // 지금보다 적거나 0 에서 시작하면 화살표 없이 목표만('직원 8명 → 5명' 이 고객 종이에 나가지 않게)
  const up = (unit: (n: number) => string) => (g.base && g.base < (g.target ?? 0) ? `${unit(g.base)} → ${unit(g.target ?? 0)}` : unit(g.target ?? 0))
  if (g.kind === 'sales') {
    // 바로 앞 해 결산이 아니면 어느 해 숫자인지 적는다 — 세 해 전 매출이 지금 매출처럼 고객 종이에 나가지 않게
    const of = Number(/^(\d{4})년 결산/.exec(g.baseOf ?? '')?.[1] ?? 0)
    return of && g.year && of < g.year - 1 && g.base && g.base < (g.target ?? 0) ? `매출 ${won(g.target ?? 0)} (${of}년 ${won(g.base)})` : `매출 ${up(won)}`
  }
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
    // finYearsOf 는 새 해부터다
    const last = finYearsOf(r).find((y) => (y.values.revenue ?? 0) > 0 && (y.months ?? 12) === 12)
    return last ? { base: last.values.revenue, baseOf: `${last.year}년 결산` } : {}
  }
  if (kind === 'staff') {
    const { n, on } = staffNow(r)
    return n === null ? {} : { base: n, ...(on ? { baseOf: dayWord(on) } : {}) }
  }
  return {}
}
/** 지금 직원 수 — '5~10명 · 30명 미만 · 약 20명' 처럼 어림한 수는 시작 숫자로 쓰지 않는다 */
function staffNow(r: ClientOpsRecord): { n: number | null; on: string; rough: string } {
  const raw = usableFactValue(r, 'employeeCount')
  const rough = /\d\s*(?:명\s*)?[~∼〜–-]\s*\d|이상|이하|미만|초과|넘|안팎|내외|정도|쯤|약\s*\d|여\s*명/.test(raw)
  // '정규직 5명, 계약직 3명' 은 몇 명인지 정하지 못한다
  const many = (raw.match(/\d\s*명/g) ?? []).length > 1
  const at = readFact(r, 'employeeCount')?.updatedAt ?? ''
  return { n: rough || many ? null : employeeCountOf(raw), on: at ? localDateOf(at) : '', rough: rough || many ? raw.trim() : '' }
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
    const whole = (row.months ?? 12) === 12
    return { text: whole ? `${g.year}년 결산 매출 ${won(n)}` : `${g.year}년 ${row.months}개월 치 매출 ${won(n)}`, reached: whole && n >= (g.target ?? Infinity) }
  }
  if (g.kind === 'staff') {
    const { n, on, rough } = staffNow(r)
    if (n === null) return { text: rough ? `지금 직원 수는 '${rough}'` : '직원 수를 아직 몰라요', reached: false }
    return { text: `지금 ${n}명${on ? ` — ${yearOf(on) === yearOf(today) ? '' : `${yearOf(on)}년 `}${md(on)}에 적은 수` : ''}`, reached: n >= (g.target ?? Infinity) && (!on || yearOf(on) === g.year) }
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
type GoalPart = Partial<Pick<YearGoal, 'text' | 'target' | 'base' | 'baseOf' | 'cert' | 'how'>>
/** was — 고치기를 연 때의 값(그 뒤 다른 기기에서 고친 칸은 그대로 두고, 여기서 바꾼 칸만 얹는다) */
export type GoalDraft = Pick<YearGoal, 'year' | 'kind'> & GoalPart & { id?: string; was?: GoalPart }
/** 같은 목표인가 — 해 · 종류 · 목표가 같다(두 기기에서 따로 적은 것) */
export const sameGoal = (a: Pick<YearGoal, 'year' | 'kind' | 'text' | 'target' | 'cert'>, b: Pick<YearGoal, 'year' | 'kind' | 'text' | 'target' | 'cert'>): boolean => goalIdentity(a) === goalIdentity(b)
export const newGoalId = (): string => `yg_${generateId()}`

/** 정하거나 고친다 — 그해 셋이 찼으면 null */
export function withGoal(r: ClientOpsRecord, d: GoalDraft, now = nowIso()): ClientOpsRecord | null {
  const list = r.yearGoals ?? []
  const was = list.find((g) => g.id === d.id)
  // 접어 둔 것을 고쳐 저장하면 다시 연다(다른 기기에서 접었어도 적은 것이 안 보이지 않게)
  if ((!was || was.status === 'off') && goalsOf(r, d.year).length >= GOALS_PER_YEAR) return null
  const pick = <K extends keyof GoalPart>(k: K): GoalPart[K] => (was && d.was && (d.was[k] ?? '') === (d[k] ?? '') ? was[k] : d[k])
  const { doneOn: _doneOn, ...rest } = was ?? ({} as YearGoal)
  const next: YearGoal = {
    ...(was ? (was.status === 'off' ? { ...rest, status: 'open' as const } : was) : { id: d.id ?? newGoalId(), status: 'open' as const, at: now }),
    year: d.year,
    kind: d.kind,
    text: d.kind === 'etc' ? (pick('text') ?? '') : '',
    target: pick('target'),
    base: pick('base'),
    baseOf: pick('baseOf'),
    cert: d.kind === 'cert' ? pick('cert') : undefined,
    how: pick('how'),
    updatedAt: now,
  }
  return { ...r, yearGoals: was ? list.map((g) => (g.id === was.id ? next : g)) : [...list, next] }
}
const patch = (r: ClientOpsRecord, id: string, change: (g: YearGoal) => YearGoal): ClientOpsRecord => ({ ...r, yearGoals: (r.yearGoals ?? []).map((g) => (g.id === id ? change(g) : g)) })
/** on '' = 날은 모른다(그 해에 이룬 것만 안다) — 날을 지어내지 않고 비워 둔다 */
export const withGoalDone = (r: ClientOpsRecord, id: string, on: string, now = nowIso()): ClientOpsRecord =>
  patch(r, id, ({ doneOn: _was, ...g }) => ({ ...g, status: 'done', ...(on ? { doneOn: on } : {}), updatedAt: now }))
export const withGoalOpen = (r: ClientOpsRecord, id: string, now = nowIso()): ClientOpsRecord => patch(r, id, ({ doneOn: _drop, ...g }) => ({ ...g, status: 'open', updatedAt: now }))
export const withGoalOff = (r: ClientOpsRecord, id: string, now = nowIso()): ClientOpsRecord => patch(r, id, ({ doneOn: _drop, ...g }) => ({ ...g, status: 'off', updatedAt: now }))
/** 접어 둔 것을 다시 꺼낸다 — 그해 셋이 찼으면 null */
export function withGoalBack(r: ClientOpsRecord, id: string, now = nowIso()): ClientOpsRecord | null {
  const g = (r.yearGoals ?? []).find((x) => x.id === id)
  return !g || goalsOf(r, g.year).length >= GOALS_PER_YEAR ? null : withGoalOpen(r, id, now)
}
export const withGoalCheck = (r: ClientOpsRecord, id: string, check: { id: string; on: string; text: string }, now = nowIso()): ClientOpsRecord =>
  patch(r, id, (g) => ({ ...g, checks: [check, ...(g.checks ?? []).filter((c) => c.id !== check.id)], updatedAt: now }))
const goalYearEnd = (year: number): string => `${year}-12-31`
/** 이룬 날 글 — 목표의 해와 다르면 해까지('2026년 목표를 2027년 1월에') */
export const doneWord = (g: Pick<YearGoal, 'year' | 'doneOn'>, whole = false): string => {
  if (!g.doneOn) return ''
  const y = yearOf(g.doneOn) === g.year ? '' : `${yearOf(g.doneOn)}년 `
  return whole ? `${y}${md(g.doneOn)}` : `${y}${Number(g.doneOn.slice(5, 7))}월`
}
/** 지금 숫자가 이미 그 목표를 넘었나 — 이어 가지 말고 [이뤘어요] 를 누를 때 */
export const goalPassed = (r: ClientOpsRecord, g: YearGoal): boolean => {
  // 매출은 그 해(또는 그 뒤) 결산으로만 — 겨울에 정한 목표를 그 앞 해 결산이 넘었다고 '이루신 것 같아요' 라고 하지 않는다
  if (g.kind === 'sales') return finYearsOf(r).some((y) => y.year >= g.year && (y.months ?? 12) === 12 && (y.values.revenue ?? 0) >= (g.target ?? Infinity))
  const { base } = goalBase(r, g.kind)
  return base !== undefined && g.target !== undefined && base >= g.target
}
/** 지난해 목표를 올해로 — 지난해 것은 접고 올해 것을 새로(지금 숫자로 다시). 같은 목표가 이미 있으면 지난해 것만 접는다. 올해 셋이 찼으면 null */
export function withGoalCarried(r: ClientOpsRecord, id: string, year: number, newId: string, now = nowIso()): ClientOpsRecord | null {
  const g = (r.yearGoals ?? []).find((x) => x.id === id)
  if (!g) return null
  if (goalsOf(r, year).some((x) => sameGoal(x, { ...g, year }))) return withGoalOff(r, id, now)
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
    rows: goalsOf(r, year).map((g) => ({ id: g.id, title: goalTitle(g), how: g.how ?? '', done: g.status === 'done' ? (g.doneOn ? `${doneWord(g)}에 이루셨습니다` : '이루셨습니다') : '' })),
  }
}
export function goalText(r: ClientOpsRecord, p: GoalPaper, sender: string): string {
  const who = customerWho(r)
  const lines = p.rows.map((x, i) => `${i + 1}. ${x.title}${x.done ? ` — ${x.done}` : ''}${x.how ? `\n   ${x.how}` : ''}`)
  return [`${who}, ${p.year}년에 함께 이룰 것을 정리해 보내 드립니다.`, '', ...lines, '', '만나 뵐 때마다 어디까지 왔는지 같이 보겠습니다.', `※ ${GOAL_NOTE}`, ...(sender ? ['', sender] : [])].join('\n')
}

/**
 * 직접 적은 목표에 부르기 곤란한 일('가지급금 정리')이 섞였나 — 보고서에 저절로 넣지 않는다.
 * 이미 그 글 그대로 고객께 드린 한 장이라, 업무 이름처럼 '%' · '담당자' · '할인' 까지 가려내지는 않는다('불량률 3%로 낮추기' 가 빠지지 않게).
 */
export const goalSayable = (g: Pick<YearGoal, 'kind' | 'text'>): boolean => g.kind !== 'etc' || !PRIVATE_WORK.test(g.text)
const doneAt = (g: YearGoal): string => g.doneOn ?? goalYearEnd(g.year)
export interface DoneGoal {
  id: string
  text: string
  on: string
  /** 해만 안다 — 날을 적지 않는다 */
  yearOnly: boolean
  /** 고객 글에 켜 둬도 되는 이름인가 */
  say: boolean
  /** 인증 목표면 그 인증 이름(업무 줄과 같은 일인지 볼 때) */
  cert: string
}
/** 성과 보고서 · 재계약 제안서 — 그 기간에 이룬 목표. 날을 모르는 것은 그 해가 기간에 온전히 들 때만(today 면 그 해 1월부터 오늘까지) */
export function goalsDoneIn(r: Pick<ClientOpsRecord, 'yearGoals'>, from: string, to: string, today = ''): DoneGoal[] {
  const inside = (g: YearGoal): boolean => {
    if (g.doneOn) return g.doneOn >= from && g.doneOn <= to
    return from <= `${g.year}-01-01` && (to >= goalYearEnd(g.year) || (to === today && yearOf(to) === g.year))
  }
  return (r.yearGoals ?? [])
    .filter((g) => g.status === 'done' && inside(g))
    .sort((a, b) => doneAt(a).localeCompare(doneAt(b)))
    .map((g) => ({ id: g.id, text: goalTitle(g), on: doneAt(g), yearOnly: !g.doneOn, say: goalSayable(g), cert: g.kind === 'cert' ? (CERT_LABEL[g.cert as CertKey] ?? '').slice(0, 2) : '' }))
}

/** 이룬 날을 몰라 그 기간 것인지 모르는 목표 — 말없이 빼지 않고 내 화면에 알린다 */
export const goalsUnsure = (r: Pick<ClientOpsRecord, 'yearGoals'>, from: string, to: string, today = ''): YearGoal[] => {
  const sure = new Set(goalsDoneIn(r, from, to, today).map((g) => g.id))
  return (r.yearGoals ?? []).filter((g) => g.status === 'done' && !g.doneOn && !sure.has(g.id) && `${g.year}-01-01` <= to && goalYearEnd(g.year) >= from)
}

/** 만나서 여쭐 말 — 정한 목표가 있으면 어디까지 왔는지, 없으면 연말 연초에만 무엇을 이루고 싶은지. 없으면 null */
export const goalAskKey = (year: number): string => `goals:${year}`
export interface GoalAsk {
  id: string
  say: string
  note: string
  /** 창을 열 해 */
  year: number
  /** 무엇을 이루고 싶은지 여쭙는 말이 들었다 — 그해는 여쭙지 않기를 고를 수 있다 */
  fresh: boolean
}
export function goalAsk(r: ClientOpsRecord, today: string): GoalAsk | null {
  const now = yearOf(today)
  const year = goalYear(today)
  const open = openGoals(r, now)
  if (open.length) return { id: 'goal', say: `올해 함께 정한 목표(${open.map(goalShort).join(' · ')}), 지금 어디까지 오셨어요?`, note: open.map((g) => goalNow(r, g, today).text).filter(Boolean).join(' · '), year: now, fresh: false }
  const month = Number(today.slice(5, 7))
  const word = year === now ? '올해' : '내년에'
  const fresh = (month <= 3 || month >= 11) && !goalsOf(r, year).length && !r.decided?.[goalAskKey(year)]
  const old = pastGoals(r, today)
  if (old.length) {
    const years = [...new Set(old.map((g) => g.year))].sort()
    const said = years.map((y) => `${y}년에 정한 목표(${old.filter((g) => g.year === y).map(goalShort).join(' · ')})`).join(' · ')
    return { id: 'goal', say: `${said}는 어떻게 되셨어요?${fresh ? ` ${word === '올해' ? '올해는' : '내년에는'} 무엇을 이루고 싶으세요?` : ''}`, note: '이룬 것은 적어 두면 성과 보고서에 들어가요', year, fresh }
  }
  return fresh ? { id: 'goal', say: `${word} 회사에서 꼭 이루고 싶으신 것을 세 가지만 꼽으면 무엇일까요?`, note: '적어 두면 한 장으로 드리고 만날 때마다 같이 봐요', year, fresh } : null
}
/** 개요 탭 한 줄 — '올해 목표 1/3 이룸 · 매출 15억원 · 직원 10명' */
export const goalLineYear = (r: ClientOpsRecord, today: string): number => (goalsOf(r, yearOf(today)).length ? yearOf(today) : goalYear(today))
export function goalLine(r: ClientOpsRecord, today: string): string {
  const year = goalLineYear(r, today)
  const list = goalsOf(r, year)
  if (!list.length) return pastGoals(r, today).length ? `지난 목표 ${pastGoals(r, today).length}개 — 어떻게 됐는지 적기` : ''
  const done = list.filter((g) => g.status === 'done').length
  return `${year}년 목표 ${done ? `${list.length}개 중 ${done}개 이룸` : `${list.length}개`} · ${list.map(goalShort).join(' · ')}`
}
