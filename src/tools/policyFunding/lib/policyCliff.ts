/**
 * 정책자금 — 곧 넘는 문턱(업력 1 · 3 · 7년 · 대표 만 40세).
 *
 * 컨설턴트가 기존 고객에게 '왜 지금' 연락해야 하는지 — 업력이 다음 구간으로 넘어가거나 대표가 만 40세가 되면
 * 같은 진단에서 어떤 자금 후보가 빠지는지를 **같은 엔진 · 같은 입력**으로 한 번 더 돌려 본다(규칙을 따로 적지 않는다).
 *  - 바꾸는 것은 그 칸 하나(업력 구간 · 대표 나이 구간)뿐 — 나머지 입력은 카드가 쓴 그대로.
 *  - 그 날 뒤 진단이 나빠질 때만(세부 자금 후보가 빠지거나 가능성이 낮아짐) 알린다. 달라지는 것이 없으면 아무것도 없다.
 *  - 진단 화면에서 그 칸을 직접 고른 업체(업체 기록과 다른 구간)는 건드리지 않는다 — 사람이 고른 값을 다시 세지 않는다.
 *  - 문턱 날은 업체 기록의 설립일 · 대표 생년월일을 카드와 같은 셈(달력으로 센 꽉 찬 해 · 만 나이)으로 하루씩 넘겨 찾는다.
 * 금액 · 가능성을 새로 짓지 않는다 — 빠지는 후보 이름과 가능성 구간 이름만.
 */
import { runDiagnosis } from '../diagnosis'
import { ceoAgeBand, yearsBand } from '../clientInput'
import type { DiagnosisInput, DiagnosisResult, LikelihoodLevel } from '../types'
import { ageOf, yearsInBusiness } from '../../shared/clientPrefill'

/** 이 날 수 안에 넘는 문턱만 — 신청 · 심사에 한두 달이 걸려 반년 앞부터 알린다 */
export const POLICY_CLIFF_DAYS = 180

export interface PolicyCliff {
  /** 문턱을 넘는 날(YYYY-MM-DD) — 이날부터 다음 구간 */
  on: string
  /** '업력 7년' · '대표님 만 40세' */
  what: string
  /** 그날 뒤 같은 진단에서 빠지는 세부 자금 후보 이름 */
  lost: string[]
  /** 가능성이 낮아지면 '높음 → 보통' (같으면 '') */
  drop: string
  /** 카드 · 모듈 한 줄 — '3/15 업력 7년 — 그 뒤엔 창업기반지원자금 후보에서 빠져요' */
  card: string
  /** 오늘 '먼저 제안할 것' 의 왜 지금 — '3/15 업력 7년 — 그 전에 창업기반지원자금 볼 때' */
  why: string
}

const RANK: Record<LikelihoodLevel, number> = { 높음: 3, 보통: 2, 낮음: 1 }
const YOUTH_BONUS = '만39세 이하 청년기업'
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

const dateOf = (iso: string): Date | null => {
  const m = DAY.exec(iso)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? null : d
}
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** 오늘 다음 날부터 하루씩 — band(오늘) 과 달라지는 첫날(없으면 '') */
function flipDay<T>(today: Date, band: (d: Date) => T): string {
  const now = band(today)
  for (let i = 1; i <= POLICY_CLIFF_DAYS; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i)
    if (band(d) !== now) return isoOf(d)
  }
  return ''
}

/** 날 표시 — 올해면 '3/15' · 다른 해면 '2027.3.15' */
export function cliffDayLabel(on: string, today: string): string {
  const m = DAY.exec(on)
  if (!m) return on
  const md = `${Number(m[2])}/${Number(m[3])}`
  return today.slice(0, 4) === m[1] ? md : `${m[1]}.${Number(m[2])}.${Number(m[3])}`
}

const levelOf = (r: DiagnosisResult): LikelihoodLevel => r.likelihoodLevel ?? r.headline?.level ?? '보통'
const trackNames = (r: DiagnosisResult) => (r.specialTracks ?? []).map((t) => t.name)

/** 같은 진단을 그 칸만 바꿔 다시 돌려 — 나빠지는 것만(빠지는 후보 · 낮아진 가능성) */
function worse(base: DiagnosisResult, next: DiagnosisResult): { lost: string[]; drop: string } {
  const after = new Set(trackNames(next))
  const lost = [...new Set(trackNames(base).filter((n) => !after.has(n)))]
  const a = levelOf(base)
  const b = levelOf(next)
  return { lost, drop: RANK[b] < RANK[a] ? `${a} → ${b}` : '' }
}

function cliffText(on: string, what: string, lost: readonly string[], drop: string, today: string): Pick<PolicyCliff, 'card' | 'why'> {
  const day = cliffDayLabel(on, today)
  const names = lost.slice(0, 2).join(' · ')
  if (names) return { card: `${day} ${what} — 그 뒤엔 ${names} 후보에서 빠져요`, why: `${day} ${what} — 그 전에 ${names} 볼 때` }
  return { card: `${day} ${what} — 그 뒤엔 진행 가능성 ${drop}`, why: `${day} ${what} — 그 전에 정책자금 볼 때` }
}

/**
 * 곧 넘는 문턱 하나(가장 이른 것) — 없거나 진단이 달라지지 않으면 null.
 * input · base 는 카드가 진단에 쓴 입력과 그 결과 그대로(다시 계산하지 않게 넘겨받는다).
 */
export function policyCliff(
  input: DiagnosisInput,
  base: DiagnosisResult,
  facts: { establishedAt: string; representativeBirth: string },
  today: string,
): PolicyCliff | null {
  const now = dateOf(today)
  if (!now) return null
  const found: PolicyCliff[] = []

  // 업력 — 업체 기록으로 센 구간이 진단 입력과 같을 때만(진단 화면에서 다른 구간을 골랐으면 그 값을 믿는다)
  const yearsNow = yearsBand(yearsInBusiness(facts.establishedAt, now))
  if (yearsNow && yearsNow !== '7년 이상' && input.years === yearsNow) {
    const on = flipDay(now, (d) => yearsBand(yearsInBusiness(facts.establishedAt, d)))
    const nextBand = on ? yearsBand(yearsInBusiness(facts.establishedAt, dateOf(on) as Date)) : null
    if (on && nextBand) {
      const w = worse(base, runDiagnosis({ ...input, years: nextBand }))
      const what = `업력 ${nextBand === '7년 이상' ? 7 : nextBand === '3~7년' ? 3 : 1}년`
      if (w.lost.length || w.drop) found.push({ on, what, ...w, ...cliffText(on, what, w.lost, w.drop, today) })
    }
  }

  // 대표 나이 — 만 39세 이하 구간이 진단 입력과 같을 때만
  const ageNow = ceoAgeBand(ageOf(facts.representativeBirth, now))
  if (ageNow === '만 39세 이하' && input.ceoAge === ageNow) {
    const on = flipDay(now, (d) => ceoAgeBand(ageOf(facts.representativeBirth, d)))
    if (on) {
      const next: DiagnosisInput = { ...input, ceoAge: '40~49세', bonusItems: (input.bonusItems ?? []).filter((b) => b !== YOUTH_BONUS) }
      const w = worse(base, runDiagnosis(next))
      const what = '대표님 만 40세'
      if (w.lost.length || w.drop) found.push({ on, what, ...w, ...cliffText(on, what, w.lost, w.drop, today) })
    }
  }

  return found.sort((a, b) => a.on.localeCompare(b.on))[0] ?? null
}
