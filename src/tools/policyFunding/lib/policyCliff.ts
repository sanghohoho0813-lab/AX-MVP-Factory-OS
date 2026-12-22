/**
 * 정책자금 — 곧 넘는 문턱(업력 1 · 3 · 7년 · 대표 만 40세).
 *
 * 컨설턴트가 기존 고객에게 '왜 지금' 연락해야 하는지 — 업력이 다음 구간으로 넘어가거나 대표가 만 40세가 되면
 * 같은 진단에서 어떤 자금 후보가 빠지는지를 **같은 엔진 · 같은 입력**으로 한 번 더 돌려 본다(규칙을 따로 적지 않는다).
 *  - 바꾸는 것은 그 칸 하나(업력 구간 · 대표 나이 구간)뿐 — 나머지 입력은 카드가 쓴 그대로.
 *  - 그 날 뒤 진단이 나빠질 때만 알린다 — 지금 보이는 세부 후보가 그 날 뒤 **자격 목록 전체**(화면의 다섯 개로 자르기 전)에서 빠지거나,
 *    가능성이 낮아질 때. 순위만 밀려 화면 다섯 개 밖으로 나가는 후보는 '빠진다' 고 하지 않는다.
 *  - 진단 화면에서 그 칸을 직접 고른 업체(업체 기록과 다른 구간) · 저장된 진단 답이 그 칸을 붙들고 있어 날이 지나도 바뀌지 않는 업체는 건너뛴다(live).
 *  - 문턱 날은 업체 기록의 설립일 · 대표 생년월일을 카드와 같은 셈(달력으로 센 꽉 찬 해 · 만 나이)으로 바로 센다.
 *  - 대표 나이 문턱 글에는 날짜를 쓰지 않는다 — 생년월일을 되짚을 수 있어서(카드 글은 AI 자료로도 간다 · D-874).
 * 금액 · 가능성을 새로 짓지 않는다 — 빠지는 후보 이름과 가능성 구간 이름만.
 */
import { runDiagnosis } from '../diagnosis'
import { eligibleTrackNames } from '../engine/knowledgeEngine'
import { ceoAgeBand, yearsBand } from '../clientInput'
import type { DiagnosisInput, DiagnosisResult, LikelihoodLevel } from '../types'
import { ageOf, yearsInBusiness } from '../../shared/clientPrefill'
import { dayLabelFrom, fullDayLabel } from '../../shared/dayLabel'

/** 이 날 수 안에 넘는 문턱만 — 신청 · 심사에 한두 달이 걸려 반년 앞부터 알린다 */
export const POLICY_CLIFF_DAYS = 180

export interface PolicyCliff {
  /** 문턱을 넘는 날(YYYY-MM-DD) — 이날부터 다음 구간 */
  on: string
  /** '업력 7년' · '대표님 만 40세' */
  what: string
  /** 그날 뒤 같은 진단의 자격 목록에서 빠지는 세부 자금 후보 이름 */
  lost: string[]
  /** 가능성이 낮아지면 '높음 → 보통' (같으면 '') */
  drop: string
  /** 카드 · 모듈 한 줄 — '3/15 업력 7년 — 그 뒤엔 창업기반지원자금 후보에서 빠져요' */
  card: string
  /** 오늘 '먼저 제안할 것' 의 왜 지금 — '3/15 업력 7년 — 그 전에 창업기반지원자금 볼 때' */
  why: string
  /**
   * D-1004 고객에게 가는 글(연간 보고 '다음 1년 검토해 볼 것') — '2027.3.15 업력 7년이 되기 전에'.
   * 업력 문턱만(대표 나이는 고객 화면의 다른 계정에게 생년월일을 알리게 되어 '') · 후보 이름 · 가능성은 쓰지 않는다.
   * 가장 이른 문턱이 대표 나이여도 업력 문턱이 있으면 그 글.
   */
  customer: string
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
const plusDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const daysBetween = (a: Date, b: Date) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000)

/**
 * 구간이 바뀌는 첫날 — 같은 달 · 같은 날의 n 주년(2/29 는 평년 3/1 — JS 날짜가 넘기는 그대로)을 먼저 보고,
 * 카드의 셈(band)으로 그날이 정말 첫날인지 확인한다(아니면 앞뒤 사흘을 하루씩). 오늘 뒤 반년 안이 아니면 ''.
 */
function flipOn<T>(today: Date, guess: Date, band: (d: Date) => T): string {
  const now = band(today)
  const isFirst = (d: Date) => band(d) !== now && band(plusDays(d, -1)) === now
  let hit: Date | null = isFirst(guess) ? guess : null
  for (let i = -3; !hit && i <= 3; i++) if (isFirst(plusDays(guess, i))) hit = plusDays(guess, i)
  if (!hit) return ''
  const days = daysBetween(today, hit)
  return days >= 1 && days <= POLICY_CLIFF_DAYS ? isoOf(hit) : ''
}

/** 날 표시 — 올해면 '3/15' · 다른 해면 '2027.3.15'(연구소 특례 끝날과 같은 함수) */
export const cliffDayLabel = dayLabelFrom

const levelOf = (r: DiagnosisResult): LikelihoodLevel => r.likelihoodLevel ?? r.headline?.level ?? '보통'

/** 같은 진단을 그 칸만 바꿔 다시 돌려 — 나빠지는 것만(지금 보이는 후보가 그날 뒤 자격 목록 전체에서 빠짐 · 낮아진 가능성) */
function worse(base: DiagnosisResult, nextInput: DiagnosisInput): { lost: string[]; drop: string } {
  const eligible = new Set(eligibleTrackNames(nextInput))
  const lost = [...new Set((base.specialTracks ?? []).map((t) => t.name).filter((n) => !eligible.has(n)))]
  const a = levelOf(base)
  const b = levelOf(runDiagnosis(nextInput))
  return { lost, drop: RANK[b] < RANK[a] ? `${a} → ${b}` : '' }
}

function cliffText(lead: string, lost: readonly string[], drop: string): Pick<PolicyCliff, 'card' | 'why'> {
  const names = lost.slice(0, 2).join(' · ')
  if (names) return { card: `${lead} — 그 뒤엔 ${names} 후보에서 빠져요`, why: `${lead} — 그 전에 ${names} 볼 때` }
  return { card: `${lead} — 그 뒤엔 진행 가능성 ${drop}`, why: `${lead} — 그 전에 정책자금 볼 때` }
}

/**
 * 곧 넘는 문턱 하나(가장 이른 것) — 없거나 진단이 달라지지 않으면 null.
 * input · base 는 카드가 진단에 쓴 입력과 그 결과 그대로(다시 계산하지 않게 넘겨받는다).
 * live — 그 칸이 날이 지나면 업체 기록을 따라 바뀌는가(저장된 진단 답이 붙들고 있으면 false — 문턱 뒤에도 카드가 그대로라 말이 어긋난다).
 */
export function policyCliff(
  input: DiagnosisInput,
  base: DiagnosisResult,
  facts: { establishedAt: string; representativeBirth: string },
  today: string,
  live: { years?: boolean; age?: boolean } = {},
): PolicyCliff | null {
  const now = dateOf(today)
  if (!now) return null
  const found: PolicyCliff[] = []

  // 업력 — 업체 기록으로 센 구간이 진단 입력과 같을 때만(진단 화면에서 다른 구간을 골랐으면 그 값을 믿는다)
  const yearsNow = yearsBand(yearsInBusiness(facts.establishedAt, now))
  const est = dateOf(facts.establishedAt)
  const step = yearsNow === '1년 미만' ? 1 : yearsNow === '1~3년' ? 3 : yearsNow === '3~7년' ? 7 : 0
  if (live.years !== false && est && step && input.years === yearsNow) {
    const on = flipOn(now, new Date(est.getFullYear() + step, est.getMonth(), est.getDate()), (d) => yearsBand(yearsInBusiness(facts.establishedAt, d)))
    const nextBand = on ? yearsBand(yearsInBusiness(facts.establishedAt, dateOf(on) as Date)) : null
    if (on && nextBand) {
      const w = worse(base, { ...input, years: nextBand })
      const what = `업력 ${step}년`
      if (w.lost.length || w.drop) found.push({ on, what, ...w, ...cliffText(`${cliffDayLabel(on, today)} ${what}`, w.lost, w.drop), customer: `${fullDayLabel(on)} ${what}이 되기 전에` })
    }
  }

  // 대표 나이 — 만 39세 이하 구간이 진단 입력과 같을 때만 · 글에는 날짜 없이(생년월일을 되짚지 못하게)
  const ageNow = ceoAgeBand(ageOf(facts.representativeBirth, now))
  const birth = dateOf(facts.representativeBirth)
  if (live.age !== false && birth && ageNow === '만 39세 이하' && input.ceoAge === ageNow) {
    const on = flipOn(now, new Date(birth.getFullYear() + 40, birth.getMonth(), birth.getDate()), (d) => ceoAgeBand(ageOf(facts.representativeBirth, d)))
    if (on) {
      const w = worse(base, { ...input, ceoAge: '40~49세', bonusItems: (input.bonusItems ?? []).filter((b) => b !== YOUTH_BONUS) })
      const what = '대표님 만 40세'
      if (w.lost.length || w.drop) found.push({ on, what, ...w, ...cliffText(`반년 안에 ${what}`, w.lost, w.drop), customer: '' })
    }
  }

  const first = found.sort((a, b) => a.on.localeCompare(b.on))[0]
  if (!first) return null
  return { ...first, customer: first.customer || (found.find((f) => f.customer)?.customer ?? '') }
}
