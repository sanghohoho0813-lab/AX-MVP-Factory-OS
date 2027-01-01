/**
 * 출산 · 육아 — 회사가 받는 장려금의 금액 · 기간 · 중복 제한 한 표(D-980).
 *
 * 신청기한 · 감원 제한은 claimRules.ts 한 표(parental_leave · parental_reduce · replace_worker · work_share)가 맡는다 — 여기에 따로 적지 않는다.
 * 여기는 '한 장 설계서' 가 금액을 셀 때 쓰는 값만: 월 금액 · 특례 · 나눠 주는 방식 · 규모 경계 · 같이 못 받는 조합.
 *  - 공식 원문으로 확인한 값만 넣는다(2026-12-20 — 고용보험법 시행령 제29조 · 시행규칙 제51조 · 고용노동부 고시
 *    「고용창출장려금 · 고용안정장려금의 신청 및 지급에 관한 규정」 별표 5 · 그 서식 작성방법 · 2026.1.1 개정사유서).
 *  - 원문으로 확인하지 못한 것은 값으로 넣지 않고 '★ 확인' 글로만 남긴다(`unsure`).
 *  - D-1076 2027.1.1 시행 고시(제2026-126호 · 2026.12.31)로 표가 둘이 됐다 — **휴직 · 단축을 시작한 날**로 고른다(`childcareFor`). 해만 올리면 안 된다:
 *    · 특례(만 12개월 이내 첫 3개월 월 100만) · 단축 처음 허용 추가 월 10만은 2027.1.1 이후 **시작분부터 없다** — 그 전에 시작한 것은 종전 그대로(부칙 제3조 ① · ⑤)
 *    · 남성 추가는 월 10만 → 20만 — 2027.1.1 이후 시작분 + 그 전에 시작했어도 2027.1.1 이후 **기간**(부칙 제3조 ④)
 *    · 기본 월 30만 · 대체인력 · 업무분담 단가는 그대로(별표 5)
 *  - 근로자가 받는 급여(출산전후휴가급여 · 육아휴직급여 · 단축급여)는 회사 수령액이 아니다 — 금액을 더하지 않는다(고용보험법 제70조 · 제73조의2 · 제75조 — 피보험자 본인에게 지급).
 */

export const CHILDCARE_CHECKED_ON = '2027-01-01'
/** 새 표가 시작하는 날(고시 제2026-126호) */
export const CHILDCARE_2027_FROM = '2027-01-01'

export interface ChildcareSource {
  doc: string
  effective: string
  checkedOn: string
}

export interface ChildcareRules {
  /** 육아휴직 지원금(사업주) */
  leave: {
    /** 월 지원액(원) */
    monthly: number
    /** 만 12개월 이내 자녀 특례 — 첫 n개월 월 지원액(원) · 조건 글 · 함께 못 받는 것 · null 이면 없는 해(2027년 시작분부터) */
    special: { monthly: number; months: number; when: string; blocks: string } | null
    /** 남성 근로자 추가(월 · 조건) — later 는 그 날부터의 기간에 쓰는 금액(2026년에 시작한 휴직의 2027년 기간) */
    maleBonus: { monthly: number; when: string; later?: { from: string; monthly: number } }
    /** 최소 휴직 기간(일) · 지원 한도(개월) */
    minDays: number
    maxMonths: number
    /** 휴직 중에 주는 몫(0 ~ 1) — 나머지는 복직 뒤 n개월 계속 고용하면 한꺼번에 */
    duringShare: number
    afterMonths: number
    /** 대상 사업주 */
    who: string
  }
  /** 육아기 근로시간 단축 지원금(사업주) — 월 지원액(원) */
  reduceMonthly: number
  /**
   * 단축 지원 한도(개월) — 기본 1년 · 육아휴직을 안 쓴 기간이 있으면 그 두 배를 더해 최대 3년(별표 5 제2호).
   * 더해지는 몫은 그 직원이 쓴 육아휴직을 알아야 하므로 회차 일정은 기본 한도까지만 세고 넘는 달은 ★ 로 남긴다(D-982).
   */
  reduceMonths: { base: number; max: number }
  /** 단축 인센티브 — 단축을 한 번도 쓰지 않은 사업장이 처음 허용하면 세 번째까지 월 추가(별표 5 제2호 비고 · 남성 조건 아님) · null 이면 없는 해(2027년 시작분부터) */
  reduceIncentive: { monthly: number; when: string } | null
  /** 대체인력 지원금(출산전후휴가 · 육아휴직 대체) — 규모 경계(피보험자 수 미만이면 small) · 월 최대 · 인수인계 · 임금 한도 · 주는 방식 */
  replace: { smallUnder: number; small: number; large: number; before: string; after: string; wageCap: string; paid: string; sizeRule: string; /** 근로시간 단축 대체 월 최대(줄인 시간 비례) — programs.ts 규칙표 글과 같은 값 */ reduceMonthly: number }
  /** 업무분담 지원금(육아휴직) — 규모 경계 · 월 최대 · 조건 */
  share: { smallUnder: number; small: number; large: number; when: string; sizeRule: string; /** 단축 업무분담 월 최대 — programs.ts 규칙표 글과 같은 값 */ reduceMonthly: number }
  /** 같이 못 받는 조합 — 원문(고시 별표 5 비고 · 서식 작성방법) */
  noOverlap: string[]
  /** 원문으로 확인하지 못한 것 — 단정하지 않고 '★ 확인' 으로 */
  unsure: string[]
  /** 지원에서 빠지는 직원(고시 제16조) */
  excluded: string
  /**
   * 이 표가 맞는 휴직 — 이날 이후에 시작한 휴직만 센다(고시 부칙 — 2026 개정은 2026.1.1 이후 사용한 휴직부터).
   * 그 전에 시작한 휴직은 그해 기준(2025년 특례 월 200만원 등)이라 이 표로 세지 않는다.
   * 두 표 모두 이 날(2026.1.1)을 쓴다 — 어느 표인지는 `childcareFor` 가 시작일로 고른다.
   */
  appliesFrom: string
  /** 이 표의 기준이 확인된 마지막 해 — 그 뒤에 시작하는 휴직은 '그해 기준이 나오면 다시' 로 밝힌다 */
  knownYear: number
  source: ChildcareSource
}

/** 2026년에 시작한 휴직 · 단축(2026.1.1 ~ 12.31) — 2027년으로 이어져도 이 표 그대로(남성 추가만 2027년 기간은 월 20만) */
export const CHILDCARE: ChildcareRules = {
  leave: {
    monthly: 300_000,
    special: {
      monthly: 1_000_000,
      months: 3,
      when: '만 12개월 이내 자녀(임신 중 포함)에게 3개월 이상 이어서 육아휴직을 주면',
      blocks: '특례를 받으면 육아휴직 대체인력 지원금은 함께 받지 못해요',
    },
    maleBonus: { monthly: 100_000, when: '남성 직원 육아휴직은 사업장의 첫 번째 ~ 세 번째까지', later: { from: CHILDCARE_2027_FROM, monthly: 200_000 } },
    minDays: 30,
    maxMonths: 18,
    duringShare: 0.5,
    afterMonths: 6,
    who: '우선지원대상기업',
  },
  reduceMonthly: 300_000,
  reduceMonths: { base: 12, max: 36 },
  reduceIncentive: { monthly: 100_000, when: '육아기 근로시간 단축을 한 번도 쓰지 않은 사업장이 처음 허용하면 세 번째까지' },
  replace: {
    smallUnder: 30,
    small: 1_400_000,
    large: 1_300_000,
    before: '휴가 · 휴직 시작 전 2개월',
    after: '육아휴직 복직 뒤 1개월',
    wageCap: '대체인력에게 준 월 임금의 80%까지',
    // D-981 규칙표(programs.ts replace_worker 글)와 같은 말 — 근거는 개정사유서 지급방식 칸뿐(부칙이 2025년 채용분에 미치는지 확인 못 함)
    paid: '2026년부터 쓰는 동안 3개월마다 전액(2025년 이전에 뽑은 대체인력은 ★ 고용센터 확인)',
    sizeRule: '대체인력의 30인은 대체인력 채용 전날 · 휴직 시작일 가운데 피보험자가 적은 날로 봐요',
    reduceMonthly: 1_200_000,
  },
  share: {
    smallUnder: 30,
    small: 600_000,
    large: 400_000,
    when: '업무를 나눠 맡은 동료에게 업무분담 수당을 실제로 주고 임금명세서에 따로 적을 때 — 준 수당까지만',
    sizeRule: '업무분담의 30인은 휴직 시작일 또는 업무분담을 처음 시작한 날로 봐요',
    reduceMonthly: 200_000,
  },
  noOverlap: ['같은 육아휴직에 대체인력 지원금과 업무분담 지원금은 함께 받지 못해요(하나를 골라요)'],
  unsure: [
    '★ 일반 육아휴직 지원금(월 30만원)과 대체인력은 함께 받을 수 있는 것으로 보여요 — 고시 별표 5 비고가 특례만 대체인력과 함께 못 받는다고 적었어요(고용센터 확인)',
    '★ 육아휴직 지원금과 업무분담 지원금을 함께 받는지는 공식 문장을 찾지 못했어요 — 고용센터 확인',
  ],
  // 2027.1.1 부터 126만원 — 2026년에 시작한 휴직에 어느 쪽을 보는지는 고시에 따로 적혀 있지 않다(확인 못 함)
  excluded: '직원 월 보수가 124만원(2027년부터 126만원) 미만이면 지원에서 빠져요',
  appliesFrom: '2026-01-01',
  // 2027년 고시(제2026-126호)로 2026년 시작분의 2027년 몫까지 확인 — 그 뒤 해는 그해 기준이 나오면 다시
  knownYear: 2027,
  source: {
    doc: '고용보험법 시행령 제29조 · 시행규칙 제51조 · 고용노동부 고시(고용창출장려금 · 고용안정장려금의 신청 및 지급에 관한 규정) 별표 5',
    effective: '2026.1.1 시행 · 2026.7.1 개정 · 2027.1.1 개정 부칙 확인',
    checkedOn: CHILDCARE_CHECKED_ON,
  },
}

/** 2027.1.1 이후 시작하는 휴직 · 단축 — 고용노동부고시 제2026-126호 별표 5 · 부칙 제3조 */
export const CHILDCARE_2027: ChildcareRules = {
  ...CHILDCARE,
  leave: {
    ...CHILDCARE.leave,
    special: null,
    maleBonus: { monthly: 200_000, when: '남성 직원 육아휴직은 사업장의 첫 번째 ~ 세 번째까지' },
  },
  reduceIncentive: null,
  // 특례가 없어져 '특례만 대체인력과 함께 못 받는다' 는 비고도 별표에서 빠졌다 — 함께 받는다고 적은 문장은 없다
  unsure: [
    '★ 육아휴직 지원금과 대체인력 지원금을 함께 받는지 — 2027년 고시에서 막는 문장은 빠졌지만 고용센터에서 확인하세요',
    '★ 육아휴직 지원금과 업무분담 지원금을 함께 받는지는 공식 문장을 찾지 못했어요 — 고용센터 확인',
  ],
  excluded: '직원 월 보수가 126만원 미만이면 지원에서 빠져요',
  source: {
    doc: '고용보험법 시행령 제29조 · 시행규칙 제51조 · 고용노동부고시 제2026-126호 별표 5',
    effective: '2027.1.1 시행',
    checkedOn: CHILDCARE_CHECKED_ON,
  },
}

/** 휴직 · 단축을 시작한 날의 표 — 시작일을 모르면(빈 값) 가장 새 표 */
export function childcareFor(start: string | null | undefined): ChildcareRules {
  return start && start < CHILDCARE_2027_FROM ? CHILDCARE : CHILDCARE_2027
}

/** 2026년에 시작한 휴직의 남성 추가 글 — '월 10만 원 더(2027년 기간은 월 20만 원)' */
export function maleBonusText(r: ChildcareRules, end: string, man: (won: number) => string): string {
  const b = r.leave.maleBonus
  const later = b.later && end >= b.later.from ? `(${b.later.from.slice(0, 4)}년 기간은 월 ${man(b.later.monthly)})` : ''
  return `${b.when} 월 ${man(b.monthly)} 더${later}`
}

/** 출처 한 줄 — 화면 · 인쇄 · 요약 글 끝에 */
export function childcareSourceLine(start?: string): string {
  const s = childcareFor(start).source
  return `${s.doc}(${s.effective}) · ${s.checkedOn} 확인`
}
