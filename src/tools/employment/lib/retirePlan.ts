/**
 * 정년 도래 예측 — 명부(생년월일 · 입사일)와 회사 정년 규정으로 앞으로 5년 안에 정년에 이르는 직원을 미리 본다.
 *
 * 고령자 계속고용장려금은 '미리 준비한 회사' 만 받는다 — 정년을 1년 넘게 운영한 회사가 계속고용제도(정년 뒤 재고용 · 정년 연장 · 정년 폐지)를
 * 취업규칙 등에 넣어 시행해야 하고, 그 시행일부터 5년 안에 '종전 정년' 에 이르는 직원이 대상이다(고령자 고용안정지원금 지급 규정 · 2026 가이드북).
 * 그래서 '누가 · 언제 정년에 이르는가' 를 먼저 알면 그 전에 상담할 수 있다.
 *
 * 지키는 것
 *  - 회사 정년은 업체 기록의 '정년 · 계속고용' 칸(취업규칙에서 읽은 값)을 쓴다. 칸이 비었으면 정년을 지어내지 않는다 —
 *    법정 하한(만 60세)으로 본 '참고' 라고 밝히고, 취업규칙부터 받으라고 알린다.
 *  - 60세 미만으로 적힌 정년은 만 60세로 본다(고령자고용법 제19조 ②). 정년을 늘렸거나 없앤 회사는 '종전 정년' 으로 세야 해서 —
 *    종전 정년을 모르면 만 60세로 본 참고(재고용 단계 글을 붙이지 않는다).
 *  - 나이가 맞는다고 받는다고 하지 않는다 — 제도 도입 · 1년 운영 · 60세 이상 비율 · 근속 2년은 '확인할 것' 으로 남긴다. 금액을 적지 않는다.
 *  - 이미 정년 나이에 이른 재직자는 여기서 세지 않는다 — 미청구 발굴(unclaimed.ts)의 계속고용 줄이 본다(같은 사람을 두 판에서 다르게 말하지 않게).
 *  - 새 원장 · 새 표 0 — 입력은 명부 진단 결과. 업체 기록에는 수 · 분기 · 상담 권장일만 싣는다(이름 · 생년월일 · 생일을 되짚을 수 있는 날짜 0).
 *  - 다음 상담 시점은 권장일이다(공식 기한이 아니다) — 앞날의 권장일이 있을 때만 달력에 보통 기한 한 줄로 붙인다.
 */
import { addMo, parseYMD, toYMD } from './dates'
import { CLAIM_RULES, sourceLine } from './claimRules'
import type { EmployeeDiag, RosterEmployee } from './rosterCore'
import { retireAgeOf, retireTypeOf } from '../../../services/workRules'

/** 법으로 정한 정년의 하한(만) — 고령자고용법 제19조. 회사 정년을 모를 때의 참고 기준 */
export const LEGAL_MIN_RETIRE_AGE = 60
/** 몇 년 앞까지 보나 — 계속고용제도 시행일부터 5년 안에 정년에 이르는 직원이 대상이라 5년 */
export const RETIRE_HORIZON_YEARS = 5
/** 계속고용장려금: 정년에 이르기 전 이 회사에서 계속 일한 기간(개월) */
export const RETIRE_MIN_TENURE_MONTHS = 24

export type RetireBasis =
  /** 업체 기록의 정년 나이로 셈(60세 미만은 60세로) */
  | 'rule'
  /** 회사 정년을 몰라 법정 하한(만 60세)으로 본 참고 */
  | 'legalMin'
  /** 정년을 늘린 회사 — 종전 정년을 몰라 만 60세로 본 참고 */
  | 'extended'
  /** 정년이 없는 회사(정년 폐지) — 종전 정년을 몰라 만 60세로 본 참고 */
  | 'abolished'

export type RetireType = 'rehire' | 'extend' | 'abolish' | 'none' | null

/** 업체 기록 '정년 · 계속고용' 칸 → 셈에 쓰는 정년 */
export interface CompanyRetire {
  basis: RetireBasis
  /** 셈에 쓰는 나이(만) */
  age: number
  /** 칸에 적힌 정년 나이 — 없으면 null */
  written: number | null
  type: RetireType
  /** 칸에 글이 있나(비었으면 취업규칙을 올리라고 · 있는데 나이가 없으면 적어 달라고) */
  filled: boolean
}

export function companyRetireOf(line: string | null | undefined): CompanyRetire {
  const t = String(line ?? '')
  const read = retireAgeOf(t)
  const type = retireTypeOf(t)
  const filled = !!t.trim()
  if (read.abolished || type === 'abolish') return { basis: 'abolished', age: LEGAL_MIN_RETIRE_AGE, written: null, type: 'abolish', filled }
  if (type === 'extend') return { basis: 'extended', age: LEGAL_MIN_RETIRE_AGE, written: read.age, type, filled }
  if (read.age !== null) return { basis: 'rule', age: Math.max(LEGAL_MIN_RETIRE_AGE, read.age), written: read.age, type, filled }
  return { basis: 'legalMin', age: LEGAL_MIN_RETIRE_AGE, written: null, type, filled }
}

/**
 * 미청구 발굴에 넘길 회사 정년 — 정년 나이를 아는 회사(늘리거나 없앤 회사 빼고)만.
 * 그 나이보다 젊은 60대는 아직 정년 전이라 계속고용 줄에서 뺀다(정년 도래 예측 판이 본다).
 */
export function unclaimedRetireAge(c: CompanyRetire): number | undefined {
  return c.basis === 'rule' && c.age > LEGAL_MIN_RETIRE_AGE ? c.age : undefined
}

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
/** 만 n세가 되는 날 — 2월 29일생은 평년이면 3월 1일(만 나이 셈과 같게) */
export function reachAgeDate(birth: string, age: number): string {
  const p = parseYMD(birth)
  if (!p || !Number.isFinite(age)) return ''
  const y = p.y + age
  if (p.m === 2 && p.d === 29 && !isLeap(y)) return `${y}-03-01`
  return `${y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
}

/** 그 날짜가 든 분기 — '2027-2' · 글은 '2027년 2분기' */
const quarterOf = (ymd: string) => (ymd ? `${ymd.slice(0, 4)}-${Math.floor((Number(ymd.slice(5, 7)) - 1) / 3) + 1}` : '')
const quarterText = (q: string) => (q ? `${q.slice(0, 4)}년 ${q.slice(5)}분기` : '')
const quarterStart = (q: string) => `${q.slice(0, 4)}-${String((Number(q.slice(5)) - 1) * 3 + 1).padStart(2, '0')}-01`
const quarterEnd = (q: string) => {
  const end = addMo(quarterStart(q), 3)
  const p = parseYMD(end)
  if (!p) return ''
  const d = new Date(Date.UTC(p.y, p.m - 1, p.d) - 86400000)
  return d.toISOString().slice(0, 10)
}

export interface RetirePerson {
  /** 화면 열쇠(이름 + 입사일 + 생년월일) — 업체 기록에는 싣지 않는다 */
  key: string
  name: string
  /** 정년 도래 예정일 — 만 n세가 되는 날(회사 규정의 퇴직일이 그 달 말 · 연말이면 그날로 늦어진다) · 화면에만 */
  reachDate: string
  daysLeft: number
  /** soon = 1년 안 · plan = 1 ~ 5년 */
  band: 'soon' | 'plan'
  /** 정년 전 근속 2년 — ok · short(2년 미만이라 대상이 아닐 수 있음) · unknown(입사일 모름) */
  tenure: 'ok' | 'short' | 'unknown'
  /** 대표 · 임원 · 특수관계로 표시됐거나 의심되는 사람 — 지원 대상에서 빠질 수 있다 */
  relCheck: boolean
  /** 고용보험 미가입으로 보임(명부에 보험 칸이 있고 고용보험이 꺼져 있음) — 피보험자가 아니면 대상 아님 */
  noEi: boolean
  /** 위 셋 가운데 하나라도 — 수 · 첫 도래 · 상담일에서 뺀다(줄에는 표시와 함께 남긴다) */
  check: boolean
}

export interface RetirePlan {
  basis: RetireBasis
  /** 계산에 쓴 정년 나이(만) */
  retireAge: number
  /** 칸에 적힌 정년 나이(만) — 없으면 null */
  written: number | null
  type: RetireType
  /** 계속고용제도(재고용 · 정년 연장 · 폐지)가 있나 — 모르면 null */
  continuing: 'yes' | 'no' | null
  /** 5년 안 정년 도래 예정자 — 가까운 순(표시한 사람 포함) */
  people: RetirePerson[]
  /** 표시 없는 사람 가운데 1년 안 · 1 ~ 5년 */
  soon: number
  later: number
  /** 대표 · 근속 · 고용보험 확인이 필요해 수에서 뺀 사람 */
  flagged: number
  /** 첫 대상으로 보는 사람의 도래 분기('2027-2') — 표시 없는 사람만 */
  firstQuarter: string
  /** 이미 정년 나이에 이른 재직자 — 계속고용 중일 수 있다(미청구 발굴이 다룬다) */
  reached: number
  /** 생년월일을 몰라 보지 못한 재직자 */
  unknownBirth: number
  /** 피보험자로 보는 재직자 수(명부 기준 · 고용보험 미가입으로 보이는 사람 빼고) */
  headcount: number
  /** 지금 명부의 만 60세 이상 비율(%) · 소수 한 자리 — 공식 기준은 제도 시행 전년도 매월 말 평균이라 참고만 */
  seniorRatio: number | null
  /** 분기마다 지원받을 수 있는 인원 한도(피보험자의 30% · 최대 30명 · 10명 미만은 3명) — 명부 인원으로 본 참고 */
  cap: number | null
  /** 사전 준비사항 */
  steps: string[]
  /** 회사에 확인할 것 */
  asks: string[]
  /** 다음 상담 권장 — now 면 '지금'(확인할 것부터) · 아니면 그 날(분기로 맞춘 날 · 공식 기한 아님) · 대상으로 볼 사람이 없으면 null */
  consult: { date: string; now: boolean; why: string } | null
  /** 기준 한 줄 — '회사 정년 만 60세(…) 기준' */
  basisText: string
  source: string
}

const squash = (v: unknown) => String(v ?? '').replace(/\s+/g, '')
const dayNo = (ymd: string): number | null => {
  const p = parseYMD(ymd)
  return p ? Math.round(Date.UTC(p.y, p.m - 1, p.d) / 86400000) : null
}
const pct = (n: number, d: number) => Math.round((n / d) * 1000) / 10

/** 계속고용장려금 신청기한 글 — claimRules.ts 한 표에서(따로 적지 않는다) */
const CLAIM_TEXT = CLAIM_RULES.senior_continue?.claim[0]?.text ?? ''
/** 출처 — 요건(5년 · 2년 · 30% · 한도)은 신청기한 조문이 아니라 규정 · 가이드북 전체라 조 번호를 뗀다 */
const RETIRE_SOURCE = sourceLine('senior_continue').replace(/\s*제\d+조/, '')

export function buildRetirePlan(input: { rows: ReadonlyArray<{ emp: RosterEmployee; diag: EmployeeDiag }>; today: Date | string; ruleLine?: string | null }): RetirePlan {
  const today = toYMD(input.today)
  const co = companyRetireOf(input.ruleLine)
  const { basis, type } = co
  const retireAge = co.age
  const continuing: RetirePlan['continuing'] = type === 'rehire' || type === 'extend' || type === 'abolish' ? 'yes' : type === 'none' ? 'no' : null
  const horizon = today ? addMo(today, RETIRE_HORIZON_YEARS * 12) : ''
  const oneYear = today ? addMo(today, 12) : ''

  const people: RetirePerson[] = []
  let reached = 0
  let unknownBirth = 0
  let headcount = 0
  let seniors = 0
  const seen = new Set<string>()
  for (const { emp, diag } of today ? input.rows : []) {
    if (!diag.active || !squash(emp.name)) continue
    const birth = toYMD(emp.birthDate)
    const hire = toYMD(emp.hireDate)
    // 같은 사람이 두 줄이면 한 번만 센다(이름 + 입사일 + 생년월일)
    const key = `${squash(emp.name)}|${hire}|${birth}`
    if (seen.has(key)) continue
    seen.add(key)
    const noEi = !!emp.insKnown?.ei && !emp.ins?.ei
    if (!noEi) {
      headcount += 1
      if (diag.age != null && diag.age >= LEGAL_MIN_RETIRE_AGE) seniors += 1
    }
    if (!birth) {
      unknownBirth += 1
      continue
    }
    const reachDate = reachAgeDate(birth, retireAge)
    if (!reachDate) continue
    // 정년 나이가 되는 날 당일부터는 '이른 사람'(만 나이 셈 · 미청구 발굴과 같은 날)
    if (reachDate <= today) {
      reached += 1
      continue
    }
    if (reachDate > horizon) continue
    const tenureEnd = hire ? addMo(hire, RETIRE_MIN_TENURE_MONTHS) : ''
    const tenure: RetirePerson['tenure'] = !hire ? 'unknown' : tenureEnd <= reachDate ? 'ok' : 'short'
    people.push({
      key,
      name: emp.name,
      reachDate,
      daysLeft: (dayNo(reachDate) ?? 0) - (dayNo(today) ?? 0),
      band: reachDate <= oneYear ? 'soon' : 'plan',
      tenure,
      relCheck: diag.relCheck,
      noEi,
      check: tenure === 'short' || diag.relCheck || noEi,
    })
  }
  people.sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name, 'ko'))

  // 근속 2년 미만 · 대표 · 임원 · 고용보험 미가입으로 보이는 사람은 수 · 첫 대상 · 상담일에서 뺀다
  const plain = people.filter((p) => !p.check)
  const lead = plain[0] ?? null
  const soon = plain.filter((p) => p.band === 'soon').length
  const firstQuarter = lead ? quarterOf(lead.reachDate) : ''
  const firstQ = quarterText(firstQuarter)
  const cap = headcount > 0 ? (headcount < 10 ? 3 : Math.min(30, Math.floor(headcount * 0.3))) : null
  const ratio = headcount > 0 ? pct(seniors, headcount) : null

  const basisText =
    basis === 'rule'
      ? `회사 정년 만 ${retireAge}세(업체 기록의 정년 · 계속고용 칸) 기준${co.written !== null && co.written < LEGAL_MIN_RETIRE_AGE ? ` — 칸에는 만 ${co.written}세지만 60세 미만 정년은 만 60세로 봐요(고령자고용법 제19조)` : ''}`
      : basis === 'extended'
        ? `정년을 늘린 회사${co.written !== null ? `(지금 정년 만 ${co.written}세)` : ''} — 장려금은 늘리기 전 정년에 이르는 날로 셉니다 · 늘리기 전 정년을 몰라 만 ${LEGAL_MIN_RETIRE_AGE}세로 본 참고`
        : basis === 'abolished'
          ? `정년이 없는 회사(정년 폐지) — 없애기 전 정년을 몰라 만 ${LEGAL_MIN_RETIRE_AGE}세로 본 참고`
          : `★ 회사 정년 규정 확인 전 — 법정 하한 만 ${LEGAL_MIN_RETIRE_AGE}세로 본 참고`

  const asks: string[] = []
  if (basis === 'legalMin' && !co.filled) asks.push('취업규칙(정년 나이 · 정년 뒤 재고용 · 정년 연장 조항) — 업체 서류함에 올리면 정년을 읽어 다시 셉니다')
  if (basis === 'legalMin' && co.filled) asks.push("회사 정년 나이 — 업체 기록 '정년 · 계속고용' 칸에 '정년 60세' 처럼 적어 주시면 그 나이로 다시 셉니다")
  if (basis === 'extended') asks.push('정년을 늘린 날(시행일)과 늘리기 전 정년 나이')
  if (basis === 'abolished') asks.push('정년을 없앤 날(시행일)과 없애기 전 정년 나이')
  if (basis === 'rule' && type === null) asks.push('정년 뒤 재고용 · 정년 연장 조항이 취업규칙에 있는지')
  asks.push('정년 규정을 취업규칙에 둔 날 — 계속고용제도 시행 전에 1년 넘게 운영했는지')
  if (type === 'rehire') asks.push('계속고용제도를 시행한 날(그날부터 5년 안에 정년에 이르는 직원이 대상이 될 수 있어요)')
  asks.push(`제도 시행 전년도의 만 60세 이상 피보험자 비율이 30% 이하인지${ratio !== null ? `(지금 명부로는 ${ratio}% — 참고)` : ''}`)
  asks.push('회사 규정의 정년 퇴직일(생일 · 그 달 말 · 반기 말 · 연말 가운데 무엇인지)')
  if (people.some((p) => p.tenure === 'unknown')) asks.push('입사일을 모르는 직원의 입사일(정년 전 2년 넘게 일했는지)')
  asks.push('60세 이상 고령자 고용지원금을 받은 적이 있는지 · 정년을 없앴다가 다시 둔 적이 있는지(그런 사업장은 대상에서 빠질 수 있어요)')

  const steps: string[] = []
  const firstNote = firstQ ? `첫 정년 도래(${firstQ})` : '첫 정년 도래'
  const claimStep = `계속 고용한 분기마다 신청합니다 — ${CLAIM_TEXT}`
  if (!people.length) {
    steps.push(
      reached > 0
        ? '앞으로 5년 안에 정년에 이르는 직원은 없어요 — 이미 정년 나이에 이른 재직자는 위 미청구 지원금 발굴에서 봅니다'
        : unknownBirth > 0
          ? `생년월일을 몰라 정년 도래를 보지 못한 직원이 ${unknownBirth}명 있어요 — 주민등록번호 앞자리가 있는 명부로 다시 진단해 주세요`
          : '앞으로 5년 안에 정년에 이르는 직원이 없어요',
    )
  } else if (basis === 'legalMin') {
    steps.push(co.filled ? "회사 정년 나이를 업체 기록에 적어 다시 셉니다(정년이 만 60세보다 늦으면 예정일이 그만큼 늦어져요)" : '취업규칙을 받아 회사 정년과 계속고용 조항부터 확인합니다(정년이 만 60세보다 늦으면 예정일이 그만큼 늦어져요)')
    steps.push(`계속고용제도가 없다면: ${firstNote} 전에 취업규칙에 넣고 시행해야 그 직원부터 대상이 될 수 있어요`)
  } else if (basis === 'extended') {
    steps.push('정년을 늘린 날(시행일)과 늘리기 전 정년을 확인합니다 — 늘린 날부터 5년 안에 늘리기 전 정년에 이르는 직원이 대상이 될 수 있어요')
    steps.push(`늘리기 전 정년에 이른 뒤에도 계속 일하면: ${claimStep}`)
    steps.push(`늘린 지 5년이 넘었다면: 지금 정년${co.written !== null ? `(만 ${co.written}세)` : ''} 뒤 재고용 등 다른 제도를 검토합니다`)
  } else if (basis === 'abolished') {
    steps.push('정년을 없앤 날(시행일)과 없애기 전 정년을 확인합니다 — 없앤 날부터 5년 안에 없애기 전 정년에 이르는 직원이 대상이 될 수 있어요')
    steps.push(`없애기 전 정년에 이른 뒤에도 계속 일하면: ${claimStep}`)
  } else if (type === 'none') {
    steps.push(`계속고용제도(정년 뒤 재고용 · 정년 1년 이상 연장 · 정년 폐지 가운데 하나)를 취업규칙에 넣습니다(10명 이상이면 변경 신고) — ${firstNote} 전에 시행해야 그 직원부터 대상이 될 수 있어요`)
    steps.push('재고용으로 정할 때는 희망자를 정년 다음 날부터 6개월 안에 1년 이상 계약으로 다시 고용한다고 의무로 적습니다("할 수 있다" 같은 재량 문구는 인정되지 않아요)')
    steps.push('정년 규정을 둔 지 1년이 안 됐으면 1년을 채운 뒤 시행합니다')
  } else if (type === 'rehire') {
    steps.push('계속고용제도를 시행한 날과, 그 전에 정년을 1년 넘게 운영했는지 확인합니다')
    steps.push(`정년에 이르는 직원마다: 정년 다음 날부터 6개월 안에 1년 이상 계약으로 다시 고용${firstQ ? `(첫 도래 예정 ${firstQ})` : ''}`)
    steps.push(claimStep)
  } else {
    steps.push('정년 뒤 재고용 · 정년 연장 조항이 취업규칙에 있는지부터 확인합니다')
    steps.push(`조항이 없다면: ${firstNote} 전에 계속고용제도를 넣고 시행해야 그 직원부터 대상이 될 수 있어요`)
  }
  if (people.length && cap !== null) steps.push(`분기마다 지원 인원 한도는 피보험자의 30%(최대 30명 · 10명 미만은 3명) — 명부 인원으로는 ${cap}명`)

  // 다음 상담 권장 — 공식 기한이 아니라 준비에 걸리는 시간을 본 권장. 날짜는 분기 첫날에서 세서 직원 생일이 드러나지 않게 한다
  let consult: RetirePlan['consult'] = null
  if (lead && today) {
    const qs = quarterStart(firstQuarter)
    const at = basis === 'rule' && type === 'none' ? addMo(qs, -6) : basis === 'rule' && type === 'rehire' ? addMo(qs, -3) : ''
    const now = !at || at <= today
    const why =
      basis === 'legalMin'
        ? co.filled
          ? '회사 정년 나이부터 확인'
          : '취업규칙으로 회사 정년 · 계속고용 조항부터 확인'
        : basis === 'extended'
          ? '정년을 늘린 날 · 늘리기 전 정년부터 확인'
          : basis === 'abolished'
            ? '정년을 없앤 날 · 없애기 전 정년부터 확인'
            : type === 'none'
              ? `${firstNote} 전에 계속고용제도를 넣고 시행해야 그 직원부터 대상이 될 수 있어서`
              : type === 'rehire'
                ? `${firstNote} 뒤 6개월 안에 재고용 계약을 맺어야 해서`
                : '정년 뒤 재고용 · 정년 연장 조항이 있는지부터 확인'
    consult = { date: now ? today : at, now, why }
  }

  return {
    basis,
    retireAge,
    written: co.written,
    type,
    continuing,
    people,
    soon,
    later: plain.length - soon,
    flagged: people.length - plain.length,
    firstQuarter,
    reached,
    unknownBirth,
    headcount,
    seniorRatio: ratio,
    cap,
    steps,
    asks,
    consult,
    basisText,
    source: RETIRE_SOURCE,
  }
}

/** 업체 기록(명부 진단 결과 data)에 싣는 요약 — 수 · 분기 · 상담 권장일만(이름 · 생년월일 · 생일을 되짚을 수 있는 날짜 0) */
export interface RetireRecord {
  age: number
  written: number | null
  basis: RetireBasis
  type: RetireType
  soon: number
  later: number
  flagged: number
  /** 첫 대상의 도래 분기 '2027-2' */
  firstQ: string
  /** 앞날의 상담 권장일(분기 첫날에서 센 날) — '지금' 이면 빈 칸 */
  consult: string
  /** 진단한 달 '2026-12' */
  asOf: string
}

export function retireForRecord(plan: RetirePlan, today: Date | string): RetireRecord {
  const t = toYMD(today)
  return {
    age: plan.retireAge,
    written: plan.written,
    basis: plan.basis,
    type: plan.type,
    soon: plan.soon,
    later: plan.later,
    flagged: plan.flagged,
    firstQ: plan.firstQuarter,
    consult: plan.consult && !plan.consult.now ? plan.consult.date : '',
    asOf: t ? t.slice(0, 7) : '',
  }
}

/**
 * 저장된 요약 → 맞춤 추천 카드 한 줄(대상으로 볼 사람이 없으면 '') — 금액 · 수급 여부를 말하지 않는다.
 * 진단한 달을 같이 쓰고, 첫 도래 분기가 지났거나 · 업체의 정년 칸이 그 뒤 바뀌었으면 '명부를 다시 진단해 주세요' 로 바꾼다(낡은 수를 그대로 말하지 않게).
 */
export function retireCardLine(saved: unknown, today?: Date | string, currentLine?: string | null): string {
  const r = saved as Partial<RetireRecord> | null | undefined
  if (!r || typeof r.soon !== 'number' || typeof r.later !== 'number' || r.soon + r.later <= 0) return ''
  const n = r.soon + r.later
  const asOf = typeof r.asOf === 'string' && /^\d{4}-\d{2}$/.test(r.asOf) ? `${Number(r.asOf.slice(0, 4))}년 ${Number(r.asOf.slice(5, 7))}월 진단` : ''
  const t = today ? toYMD(today) : ''
  if (currentLine !== undefined && currentLine !== null) {
    const cur = companyRetireOf(currentLine)
    if (cur.basis !== r.basis || cur.age !== r.age || (cur.type ?? null) !== (r.type ?? null))
      return `정년 도래 예정 ${n}명${asOf ? `(${asOf})` : ''} — 그 뒤 정년 · 계속고용 칸이 바뀌었어요 · 명부를 다시 진단해 주세요`
  }
  const firstQ = typeof r.firstQ === 'string' && /^\d{4}-[1-4]$/.test(r.firstQ) ? r.firstQ : ''
  if (firstQ && t && quarterEnd(firstQ) < t) return `정년 도래 예정${asOf ? `(${asOf})` : ''} — 진단 뒤 정년에 이른 직원이 있어요 · 명부를 다시 진단해 주세요`
  const who = `5년 안 ${n}명${r.soon > 0 ? `(1년 안 ${r.soon}명)` : ''}`
  const base =
    r.basis === 'rule' && typeof r.age === 'number'
      ? `회사 정년 ${r.age}세 기준`
      : r.basis === 'extended'
        ? '정년을 늘린 회사 · 늘리기 전 정년 확인 전'
        : r.basis === 'abolished'
          ? '정년 폐지 회사 · 없애기 전 정년 확인 전'
          : '정년 규정 확인 전 · 만 60세 기준 참고'
  const ending = r.type === 'rehire' ? '계속고용 대상 확인 상담' : r.type === 'extend' || r.type === 'abolish' ? '시행일 · 종전 정년 확인 상담' : r.type === 'none' ? '계속고용제도 준비 상담' : '정년 · 계속고용 조항 확인 상담'
  return `정년 도래 예정 ${who}${firstQ ? ` · 첫 도래 ${quarterText(firstQ)}` : ''}(${base}${asOf ? ` · ${asOf}` : ''}) — ${ending}`
}

/**
 * 업체 기록에 붙일 기한 — 앞날의 상담 권장일이 있을 때만 한 줄(업체마다 하나 · 사람마다 붙이지 않는다 · '놓치면 끝나는 기한' 이 아니다).
 * '지금' 상담할 것(정년 규정 확인 전 · 이미 가까움)은 달력에 심지 않는다 — 붙인 다음 날부터 '지남' 으로 남아 끝낼 길이 없어서. 카드 · 판이 알린다.
 * 제목 · 메모에 직원 이름 · 생일이 드러나는 날짜를 넣지 않는다(수와 분기만).
 */
export function retireConsultDeadline(plan: RetirePlan): { date: string; title: string; note: string }[] {
  if (!plan.consult || plan.consult.now || !(plan.soon + plan.later)) return []
  return [{ date: plan.consult.date, title: `계속고용장려금 사전 상담 — 정년 도래 예정 ${plan.soon + plan.later}명`, note: `${plan.consult.why} · 권장일(공식 기한 아님)` }]
}

/** 회사에 보낼 준비 안내 — 복사만 한다(보내지 않는다 · 금액 0 · 받는다고 말하지 않는다 · 직원 이름 0) */
export function retirePrepText(company: string, plan: RetirePlan): string {
  if (!plan.people.length) return ''
  const n = plan.soon + plan.later
  const lines: string[] = [`${company ? `${company}에 ` : ''}곧 정년에 이르는 직원이 있어 미리 준비할 것을 정리했습니다.`, '']
  lines.push(`· 앞으로 5년 안 정년 도래 예정 ${n}명${plan.soon ? `(1년 안 ${plan.soon}명)` : ''}${plan.flagged ? ` · 그 밖에 대표 · 근속 · 고용보험 확인이 필요한 직원 ${plan.flagged}명` : ''} — ${plan.basisText.replace(/^★\s*/, '')}`)
  lines.push('', '[준비할 것]')
  plan.steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`))
  lines.push('', '[확인 부탁드릴 것]')
  plan.asks.forEach((a) => lines.push(`- ${a}`))
  lines.push('', '※ 대상인지는 위 내용을 확인한 뒤에 말씀드릴게요. 지원이 확정된 것은 아닙니다.')
  return lines.join('\n')
}
