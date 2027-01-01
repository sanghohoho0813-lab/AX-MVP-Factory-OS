/**
 * 대체인력 지원금 · 동료 업무분담 지원금 — 시작일 · 휴직(단축) 끝나는 날 · 회사 규모로 센 회차.
 *
 * 회차 일정 탭에서 이 둘을 고르면 규칙표의 '한 달 예시' 대신 실제 기간으로 센다(육아휴직 · 단축 회차 `leaveRounds` 와 같은 꼴).
 *  - 금액은 childcareRules 한 표(규모별 월 최대 · 임금 80% · 수당까지) — 여기에 숫자를 따로 적지 않는다.
 *  - 신청기한은 claimRules endWindow 한 표(휴직 · 단축 끝난 날부터 12개월 · 대체인력의 복직 뒤 1개월분은 그 1개월이 지난 날부터 12개월).
 *  - 3개월마다 그 기간 몫 전부(2026년부터 · 대체인력은 쓰는 동안 전액 — 육아휴직처럼 절반을 나중으로 미루지 않는다).
 *  - 한 달이 안 되는 끝 기간은 그 일수를 남은 날이 시작하는 달의 날 수로 나눠 센다(육아 회차와 같은 셈 `spanMonths`).
 *  - 실제로 준 임금 · 수당을 적지 않으면 월 최대로 센다(★ 줄 — 실제 임금의 80% · 실제 수당이 적으면 그만큼).
 *  - 세지 않는 것: 2026.1.1 전에 시작한 것(그해 기준 · 지급 방식이 달랐다) · 끝날이 시작일보다 앞선 것 · 규모를 모르는 것.
 *  - 인수인계 앞 2개월 한도 · 단축 대체(월 120만 · 시간 비례) · 단축 · 배우자 출산휴가 업무분담은 이 화면이 모른다 — ★ 글로만.
 */

import { CHILDCARE } from './childcareRules'
import { claimRuleOf, dayBefore, endWindowExpiresOn, layoffRuleOf, type ClaimDeadline } from './claimRules'
import { addDays, periodEnd } from './dates'
import { leaveSpan, spanMonths, spanText, type LeaveSpan } from './leaveRounds'

export type CoverProgramId = 'replace_worker' | 'work_share'

export function isCoverProgram(id: string | null | undefined): id is CoverProgramId {
  return id === 'replace_worker' || id === 'work_share'
}

/** ③ 칸 이름 — 신청기한 표의 기준일 이름과 같은 날(휴직 · 단축이 끝나는 날) */
export const COVER_END_LABEL: Record<CoverProgramId, string> = { replace_worker: '휴가 · 휴직 끝나는 날', work_share: '육아휴직 끝나는 날' }

/** ③ 칸 설명 — 대체인력이 그만둔 날 · 업무분담을 그친 날이 아니라 직원의 휴가 · 휴직 마지막 날(신청기한이 그날부터 센다) */
export const COVER_END_HINT: Record<CoverProgramId, string> = {
  replace_worker: '대체인력이 그만둔 날이 아니라 직원의 휴가 · 휴직 마지막 날 — 복직 뒤 인수인계 달은 아래 칸으로',
  work_share: '직원의 육아휴직 마지막 날 — 단축 업무분담은 단가가 달라 이 일정으로 세지 않아요',
}

/** 실제로 준 돈 칸 이름 — 대체인력은 임금(80%까지) · 업무분담은 수당(그만큼까지) */
export const COVER_PAY_LABEL: Record<CoverProgramId, string> = { replace_worker: '대체인력 월 임금', work_share: '월 업무분담 수당' }

/** 인수인계 회차 이름 — 복직 뒤 1개월(대체인력만) */
export const HANDOVER_LABEL = '복직 뒤 인수인계(1개월)'

/** 규모별 월 최대 */
export function coverCap(id: CoverProgramId, small: boolean): number {
  const t = id === 'replace_worker' ? CHILDCARE.replace : CHILDCARE.share
  return small ? t.small : t.large
}

/** 실제로 준 돈으로 센 한 달 몫(대체인력은 임금의 80% · 업무분담은 수당 그대로) — 모르면 null */
export function coverByPay(id: CoverProgramId, pay?: number | null): number | null {
  if (!pay || !Number.isFinite(pay) || pay <= 0) return null
  return id === 'replace_worker' ? Math.floor(pay * 0.8) : Math.floor(pay)
}

/** 준 임금 · 수당으로 보기에 너무 적은 값(만 원 아래) — '250' 을 250원으로 읽어 한 달 몫이 200원이 되지 않게 월 최대로 센다(화면이 한 줄 알린다) */
export const COVER_PAY_MIN = 10_000

/** 칸에서 읽은 원 → 셀 때 쓰는 값 · 너무 적어 버린 값(알림용) */
export function coverPayRead(won: number | null | undefined): { pay: number | null; tiny: number | null } {
  if (won === null || won === undefined || !Number.isFinite(won) || won <= 0) return { pay: null, tiny: null }
  return won < COVER_PAY_MIN ? { pay: null, tiny: won } : { pay: won, tiny: null }
}

/** 한 달 지원액 — 월 최대와 실제로 준 돈으로 센 몫 가운데 적은 것. 준 돈을 모르면 월 최대 */
export function coverMonthly(id: CoverProgramId, small: boolean, pay?: number | null): number {
  const by = coverByPay(id, pay)
  return by === null ? coverCap(id, small) : Math.min(coverCap(id, small), by)
}

export interface CoverRound {
  label: string
  /** 몇 개월째 몫까지(꽉 찬 달) — 인수인계는 그 뒤 1개월 */
  month: number
  amount: number
  /** 신청 가능일 — 그 3개월(끝 기간)이 끝난 다음 날 · 인수인계는 복직하고 1개월이 지난 다음 날 */
  date: string
  handover: boolean
  claim: ClaimDeadline
}

export interface CoverRoundPlan {
  programId: CoverProgramId
  span: LeaveSpan
  monthly: number
  /** 'cap' 준 돈을 몰라 월 최대로 · 'pay' 준 돈으로 · 'over' 준 돈으로 센 몫이 월 최대보다 많아 월 최대로 */
  basis: 'cap' | 'pay' | 'over'
  rounds: CoverRound[]
  total: number
  /** 세지 않은 까닭 — 'before'(2026년 전 시작) · 'short'(대체인력을 30일 미만 씀 · D-1091) · ''(셈) */
  hold: '' | 'before' | 'short'
  notes: string[]
}

/** '140만 원' · '112만 3천 원' 대신 만 원 아래는 원까지 — '112만 원'(딱 떨어지면) · '1,123,000원' */
const won = (n: number) => (n % 10_000 === 0 ? `${n / 10_000}만 원` : `${n.toLocaleString('ko-KR')}원`)

const UNKNOWN: ClaimDeadline = { date: '', expiresOn: '', known: false, text: '' }

function claimOf(exp: string, text: string): ClaimDeadline {
  return exp ? { date: dayBefore(exp), expiresOn: exp, known: true, text } : UNKNOWN
}

/**
 * 회차 일정 탭의 한 장 — 시작일 · 끝날이 맞고 규모를 골랐을 때만(아니면 null · 화면은 규칙표 예시 회차 그대로).
 * small: 30인 미만이면 true · 이상이면 false · 모르면 null(세지 않는다 — 단가가 다르다).
 */
export function coverRoundPlan(
  id: CoverProgramId,
  start: string | null | undefined,
  end: string | null | undefined,
  opts: { small: boolean | null; pay?: number | null; handover?: boolean },
): CoverRoundPlan | null {
  const span = leaveSpan(start, end)
  if (!span || opts.small === null) return null
  const small = opts.small
  const cap = coverCap(id, small)
  const by = coverByPay(id, opts.pay)
  const monthly = by === null ? cap : Math.min(cap, by)
  const basisOf: CoverRoundPlan['basis'] = by === null ? 'cap' : by <= cap ? 'pay' : 'over'
  const base = { programId: id, span, monthly, basis: basisOf }
  if (span.start < CHILDCARE.appliesFrom) {
    return {
      ...base,
      rounds: [],
      total: 0,
      hold: 'before',
      notes: [`2026년 전에 시작한 ${id === 'replace_worker' ? '대체인력' : '업무분담'} — 그해 기준(지급 방식 · 금액)이라 이 회차로 세지 않았어요`, '★ 이미 신청했는지 · 신청기한이 남았는지 — 고용24 · 고용센터에서 확인'],
    }
  }
  // D-1091 대체인력은 30일 이상 계속 쓴 때만(고용보험법 시행령 제29조①3가) — 업무분담은 휴직 기간이 30일이면 되고 나눠 맡은 기간의 하한은 없다
  if (id === 'replace_worker' && span.days < CHILDCARE.leave.minDays) {
    return {
      ...base,
      rounds: [],
      total: 0,
      hold: 'short',
      notes: [`대체인력을 쓴 기간이 ${span.days}일이에요 — ${CHILDCARE.leave.minDays}일 이상 계속 써야 지원금이 나와요(휴직 전 인수인계로 먼저 뽑은 날도 넣어 세요)`],
    }
  }
  const basis = claimRuleOf(id)?.basis ?? ''
  const during = claimOf(endWindowExpiresOn(id, span.end, 'during'), basis)

  const chunks: { months: number; frac: number; days: number }[] = []
  for (let done = 0; done < span.months; done += 3) {
    const m = Math.min(3, span.months - done)
    chunks.push({ months: done + m, frac: m, days: 0 })
  }
  if (span.restDays > 0) {
    const f = span.restDays / span.restMonthDays
    const last = chunks[chunks.length - 1]
    // 꽉 찬 3개월이 아닌 마지막 회차에 남은 날을 붙인다 — 3개월을 채운 뒤에 남은 날은 따로 한 회차(육아 회차와 같다)
    if (last && last.frac < 3) {
      last.frac += f
      last.days = span.restDays
    } else chunks.push({ months: span.months, frac: f, days: span.restDays })
  }
  const rounds: CoverRound[] = chunks.map((c, i) => {
    const lastDay = c.days > 0 || i === chunks.length - 1 ? span.end : periodEnd(span.start, c.months)
    return { label: `${i + 1}차(${spanText(c.months, c.days)})`, month: c.months, amount: Math.round(monthly * c.frac), date: addDays(lastDay, 1), handover: false, claim: during }
  })
  // 대체인력 — 육아휴직 복직 뒤 1개월 인수인계(같은 단가 · 그 1개월이 지난 날부터 12개월 안)
  if (id === 'replace_worker' && opts.handover) {
    const after = periodEnd(addDays(span.end, 1), 1)
    rounds.push({ label: HANDOVER_LABEL, month: span.months + 1, amount: monthly, date: addDays(after, 1), handover: true, claim: claimOf(endWindowExpiresOn(id, span.end, 'rest'), basis) })
  }

  const notes: string[] = []
  const R = CHILDCARE.replace
  const S = CHILDCARE.share
  if (span.restDays > 0) notes.push(`한 달이 안 되는 끝 기간(${span.restDays}일)은 그 달 날 수(${span.restMonthDays}일)로 나눠 셌어요`)
  if (id === 'replace_worker') {
    notes.push(
      basisOf === 'pay'
        ? `대체인력 월 임금의 80%(${won(monthly)})로 셌어요 — 월 최대 ${won(cap)}`
        : basisOf === 'over'
          ? `대체인력 월 임금의 80%가 월 최대 ${won(cap)}보다 많아 월 최대로 셌어요`
          : `★ 월 최대 ${won(cap)}으로 셌어요 — ${R.wageCap}라 실제 임금이 적으면 그만큼 줄어요`,
    )
    notes.push(`★ 인수인계는 ${R.before} · ${R.after}까지만 같은 단가 — 시작일이 휴직 2개월 전보다 앞이면 그 앞 기간은 빼고 세요`)
    if (!opts.handover) notes.push('육아휴직 복직 뒤 1개월 인수인계를 했으면 그 한 달도 받아요 — 이 일정에는 넣지 않았어요')
    notes.push(`★ ${R.paid}`)
    notes.push('★ 대체인력이 휴직이 끝나기 전에 그만두면 그날까지만 — 그 뒤 몫은 빼고 세요')
    notes.push(`★ 근로시간 단축 대체는 월 ${won(R.reduceMonthly)} · 줄인 시간 비례 — 이 일정은 휴가 · 휴직 대체로 셌어요`)
    const layoff = layoffRuleOf(id)
    if (layoff.kind === 'restricted') notes.push(`★ 감원 제한 — ${layoff.window}`)
    notes.push(`★ ${R.sizeRule}`)
  } else {
    notes.push(
      basisOf === 'pay'
        ? `준 업무분담 수당(${won(monthly)})으로 셌어요 — 월 최대 ${won(cap)}`
        : basisOf === 'over'
          ? `준 업무분담 수당이 월 최대 ${won(cap)}보다 많아 월 최대로 셌어요`
          : `★ 월 최대 ${won(cap)}으로 셌어요 — ${S.when}`,
    )
    notes.push(`★ 단축 업무분담은 월 ${won(S.reduceMonthly)} · 배우자 출산휴가는 1명당 한 번 — 이 일정은 육아휴직 업무분담으로 셌어요`)
    notes.push(`★ ${S.sizeRule}`)
  }
  notes.push(`★ ${CHILDCARE.noOverlap[0]}`)
  // 휴직이 2026년 전에 시작했으면 그해 기준일 수 있다(이 화면은 휴직 시작일을 모른다 — 설계서는 휴직 시작일로 가른다)
  const firstYear = CHILDCARE.appliesFrom.slice(0, 4)
  if (span.start.slice(0, 4) === firstYear) notes.push(`★ 휴직이 ${firstYear}년 전에 시작했으면 그해 기준일 수 있어요 — 고용센터 확인`)
  // 육아휴직은 1년 6개월까지 — 끝 해를 잘못 넣으면 금액 · 기한이 조용히 늘어난다
  if (spanMonths(span) > CHILDCARE.leave.maxMonths) notes.push(`★ 넣은 기간이 ${spanText(span.months, span.restDays)}예요 — 육아휴직은 1년 6개월까지라 끝나는 날을 다시 보세요(넣은 기간 그대로 셌어요)`)
  const lastDayCounted = rounds.length ? addDays(rounds[rounds.length - 1].date, -1) : span.end
  if (Number(lastDayCounted.slice(0, 4)) > CHILDCARE.knownYear) notes.push(`${CHILDCARE.knownYear + 1}년 이후 몫은 그해 기준이 나오면 다시 — 지금은 ${CHILDCARE.knownYear}년 기준으로 본 참고(★)`)
  return { ...base, rounds, total: rounds.reduce((a, r) => a + r.amount, 0), hold: '', notes }
}

/** 회차 일정 꼬리 글 — 신청 가능일을 어떻게 셌는지 */
export function coverDateRule(id: CoverProgramId): string {
  return id === 'replace_worker'
    ? '쓰는 동안 3개월(마지막은 남은 기간)이 끝난 다음 날부터 그 몫 전부 — 복직 뒤 인수인계 1개월은 그 1개월이 지난 다음 날부터 신청할 수 있어요.'
    : '3개월(마지막은 남은 기간)이 끝난 다음 날부터 그 몫 전부를 신청할 수 있어요.'
}

/** 규모 고르기 값(저장 꼴 '' · 'small' · 'large') → 30인 미만이면 true · 이상이면 false · 안 골랐으면 null */
export function smallOf(v: string | null | undefined): boolean | null {
  return v === 'small' ? true : v === 'large' ? false : null
}
