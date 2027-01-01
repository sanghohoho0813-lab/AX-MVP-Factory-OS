/**
 * 지원금별 '언제 · 무엇을 · 언제까지' 한 표.
 *
 * 신청 단계는 넷이다 — 섞어 쓰지 않는다.
 *   ① 참여 신청(사전 약정 · 승인 또는 채용 뒤 몇 개월 안)      → `participate`
 *   ② 최초 지급 청구(요건을 채운 첫날 — 예: 6개월 고용 유지 뒤)  → 회차표 첫 줄의 '신청 가능일'
 *   ③ 각 회차 신청 가능일(기준일 + n개월)                        → 회차표(programs.ts rounds)
 *   ④ 최종 신청기한(이날이 지나면 신청할 수 없다)                → `claim`
 *
 * '신청 가능일이 지났다(신청 지연)' 와 '최종 신청기한이 지났다(기한 만료)' 는 다른 말이다.
 * 최종 기한을 공식 문서로 확인하지 못한 지원금 · 회차는 `claim` 이 비어 있고, 화면은 '기한 만료' 라고 단정하지 않는다(★ 확인).
 * 기한의 기준일이 회차표와 다른 지원금(육아휴직 등은 '종료일' 부터)은 회차표로 기한을 세지 않는다 — `basis` 글과 미청구 발굴의 확인 질문으로 다룬다.
 *
 * 기준일도 지원금마다 다르다(`baseLabel`) — 모든 제도에 입사일을 쓰지 않는다.
 * 기준은 적용 시점에 따라 달라질 수 있다(`from` · `to` 는 그 기준일의 범위) — 예전 채용자에게 새 기한을 덮어쓰지 않는다.
 *
 * 숫자를 고치면 `source`(문서 · 주소 · 기준일 · 확인한 날)도 같이 고친다. 확인하지 못한 값은 `verified: false`.
 */
import { addDays, addMo, parseYMD, periodEnd, toYMD } from './dates'

/** 근거 문서 — 화면 · 계산 기준표 · 결정 기록이 같이 읽는다 */
export interface RuleSource {
  /** 문서 이름 */
  doc: string
  url: string
  /** 그 문서의 기준일 · 시행일(문서에 적힌 대로) */
  effective: string
  /** 우리가 원문을 확인한 날 */
  checkedOn: string
}

export type ParticipateRule =
  /** 참여 신청 절차가 따로 없다 — 요건을 채운 뒤 지급 신청 */
  | { kind: 'none' }
  /** 기준일(채용 · 전환 · 시행) 전에 약정 · 승인이 있어야 한다 — 이미 지났으면 새로 신청할 수 없다 */
  | { kind: 'before' }
  /** 원칙은 사전 신청 · 기준일부터 n개월 안까지는 받아 준다 */
  | { kind: 'within'; months: number }

/**
 * 신청기한을 세는 법 — 지원금마다 다르다(모두 입사일 + n개월이 아니다)
 *  - 'fromBase'      : 기준일(고용한 날)부터 n개월 이내. 첫날을 넣어 세는지 문서에 없어 두 날을 둔다 —
 *                      신청은 '기준일 + n개월의 전날' 까지 하도록 알리고(보수적), 만료는 '기준일 + n개월' 이 지난 뒤에만 말한다
 *  - 'baseNextMonth' : 기준일이 속한 달의 다음 달부터 n개월 이내. 마지막 날 = 그 n번째 달의 말일
 *  - 'monthAfter'    : 그 회차의 근속기간이 되는 날(신청 가능일 전날)이 속한 달의 다음 달부터 n개월 이내. 마지막 날 = 말일
 *  - 'quarterYear'   : 그 회차가 걸친 분기의 마지막 날 다음 날부터 1년 이내. 마지막 날 = 다음 해 같은 분기의 말일
 */
export type ClaimCount = 'fromBase' | 'baseNextMonth' | 'monthAfter' | 'quarterYear'

/** 신청기한 — 공식 문서에 적힌 것만 */
export interface ClaimWindow {
  /** 이 기한이 적용되는 기준일 범위(YYYY-MM-DD) — from 포함 · to 미포함. 비우면 전부 */
  from?: string
  to?: string
  months: number
  count: ClaimCount
  /**
   * 어느 회차의 기한인가
   *  - 'first' : 첫 번째 주기만 문서에 있다(그 뒤 회차의 기한은 확인하지 못함 — 단정하지 않는다)
   *  - 'each'  : 회차마다
   */
  rounds: 'first' | 'each'
  /**
   * 'each' 인데 '지나면 지원 제외' 가 적힌 것이 맨 끝 기한뿐일 때 그 끝 회차의 개월(청년도약 12).
   * 회차 마감만 지난 것은 '신청 지연', 이 끝 기한까지 지나야 '기한 만료'.
   */
  finalMonth?: number
  /** 한 회차가 덮는 개월 수('quarterYear' — 분기 3) */
  span?: number
  /** 사람이 읽는 한 줄 */
  text: string
  /** 이 기한만 다른 문서에서 확인했으면 그 문서(예: 2025년 채용분 — 2025년 지침) · 비우면 그 지원금의 source */
  source?: RuleSource
}

export type LayoffKind =
  /** 감원(고용조정) 제한이 있다 — window 에 기간 */
  | 'restricted'
  /** 이 지원금에는 감원 제한 규정이 없다 */
  | 'none'
  /** 공식 문서로 확인하지 못했다 — 막지도 풀지도 않고 확인만 알린다 */
  | 'unverified'

export interface LayoffRule {
  kind: LayoffKind
  /** 제한 기간 · 대상 한 줄('채용 전 3개월 ~ 채용 후 12개월 · 고용조정으로 이직') */
  window: string
}

export interface ClaimRule {
  programId: string
  /** 판단 기준일의 이름 — '입사일' · '계속고용 시작일' · '휴직 시작일' … */
  baseLabel: string
  /**
   * 기준일이 채용일(고용한 날)인가 — 직원 기록의 '입사일' 칸으로 기한을 세도 되는가.
   * 아니면(전환일 · 계속고용 시작일 · 시행일) 그 날짜를 받은 화면만 기한을 센다(`exactBase`) — 입사일로 '기한 만료' 를 단정하지 않는다.
   */
  baseIsHire: boolean
  participate: ParticipateRule
  /** 최종 신청기한(기준일 범위마다) — 비어 있으면 확인하지 못한 것 */
  claim: ClaimWindow[]
  layoff: LayoffRule
  /** 사람이 읽는 기준 한 줄 */
  basis: string
  /**
   * 종료일에서 세는 신청기한(D-980 — 육아휴직 · 단축 · 대체인력 · 업무분담: 회차표가 아니라 휴가 · 휴직이 끝난 날부터).
   * months: 종료일부터 n개월 안 · restAfter: 뒤에 주는 몫(복직 뒤 계속 고용 · 복직 뒤 인수인계)은 종료 뒤 n개월이 지난 날부터 같은 기간.
   * `basis` 글과 같은 숫자 — 설계서가 '기한 만료' 를 가를 때만 읽는다.
   */
  endWindow?: { months: number; restAfter?: number }
  /** 참여 신청 · 최종 기한 · 감원 제한을 공식 문서로 확인했는가(아니면 화면에 ★) */
  verified: boolean
  source: RuleSource | null
}

/** 규칙을 마지막으로 공식 문서와 견준 날 — 기준표 · 화면 꼬리표 */
export const CLAIM_RULES_CHECKED_ON = '2027-01-01'

const UNVERIFIED: LayoffRule = { kind: 'unverified', window: '' }
const NO_LAYOFF_RULE: LayoffRule = { kind: 'none', window: '' }

/** 고용촉진장려금 신청기한이 12개월 → 1년 6개월로 바뀐 날(이날부터 고용한 근로자) */
export const EMP_PROMO_18M_FROM = '2026-07-01'

const SRC_GOSI: RuleSource = {
  // D-1076 2027.1.1 시행 고시로 다시 확인 — 신청기한(제19조) · 감원 제한은 제2026-52호와 같다(2027년도 공고 제2026-680호도 같음)
  doc: '고용창출장려금 · 고용안정장려금의 신청 및 지급에 관한 규정(고용노동부 고시 제2026-126호)',
  url: 'https://www.moel.go.kr/info/lawinfo/instruction/view.do?bbs_seq=20261201922',
  effective: '2027.1.1 시행',
  checkedOn: CLAIM_RULES_CHECKED_ON,
}
const SRC_RULE51: RuleSource = {
  doc: '고용보험법 시행령 제29조 · 시행규칙 제51조',
  url: 'https://www.law.go.kr/법령/고용보험법시행규칙',
  // D-1076 2027.1.1 개정(대통령령 제37052호 · 고용노동부령 제495호)은 이 두 조를 고치지 않았다
  effective: '2026.9.18 시행 · 2027.1.1 개정에도 그대로',
  checkedOn: CLAIM_RULES_CHECKED_ON,
}

/**
 * 규칙표 — 값과 출처는 아래 표 하나에만 적는다.
 * (hireWindow.ts 의 참여 신청 기한 · schedule.ts 의 최종 기한 · eligibility.ts 의 감원 제한 · 미청구 발굴이 모두 여기서 읽는다)
 *
 * 2027년 채용분 · 2024년 이전 채용분의 기한은 그 해 지침을 확인하지 못했다 — 범위(from · to) 밖은 '모름' 으로 둔다
 * (청년도약 2025년 채용분은 2025년 사업운영 지침 원문으로 확인 — D-998 · 2026년과 같은 셈).
 */
export const CLAIM_RULES: Record<string, ClaimRule> = {
  youth_jump: {
    programId: 'youth_jump',
    baseLabel: '채용일',
    baseIsHire: true,
    participate: { kind: 'within', months: 3 },
    claim: [
      {
        // D-998 2025년 채용분 — 2025년 지침의 '신청 기한' 항목(1회차 · 2 · 3회차 · 최종 — 채용일로부터 1년이 되는 날이 속한 달의 익월부터 2개월 이내 · 도과 시 지원 제외)
        //       지침의 예시: 2025.2.23 채용 → 3회차 마감 2026.4.30(1년 되는 날 2026.2.22 — 첫날을 넣어 셈) · 2026년 채용분과 같은 셈이다
        from: '2025-01-01',
        to: '2026-01-01',
        months: 2,
        count: 'monthAfter',
        rounds: 'each',
        finalMonth: 12,
        text: '2025년 채용분도 같음 — 6 · 9 · 12개월이 되는 날이 속한 달의 다음 달부터 2개월 안 · 채용 1년이 되는 달의 다음 달부터 2개월이 지나면 지원 제외',
        source: {
          doc: '2025년 청년일자리도약장려금 사업운영 지침 일부 개정안(2025.1)',
          url: 'https://www.moel.go.kr/news/notice/noticeView.do?bbs_seq=20250100907',
          effective: '2025.1.1 ~ 12.31 채용분',
          checkedOn: '2026-12-22',
        },
      },
      {
        from: '2026-01-01',
        to: '2027-01-01',
        months: 2,
        count: 'monthAfter',
        rounds: 'each',
        finalMonth: 12,
        text: '6 · 9 · 12개월이 되는 날이 속한 달의 다음 달부터 2개월 안 — 채용 1년이 되는 달의 다음 달부터 2개월이 지나면 지원 제외',
      },
    ],
    layoff: { kind: 'restricted', window: '채용 3개월 전 ~ 채용 후 1년 · 전체 근로자의 고용조정 이직(권고사직 포함)' },
    basis: '참여 신청 승인 뒤 채용이 원칙 — 먼저 채용했으면 채용일부터 3개월 안에 참여 신청',
    verified: true,
    source: {
      doc: '2026년 청년일자리도약장려금 사업운영 지침(2026.10 개정)',
      url: 'https://www.moel.go.kr/news/notice/noticeView.do?bbs_seq=20261000802',
      effective: '2026.1.1 ~ 12.31 채용분',
      checkedOn: CLAIM_RULES_CHECKED_ON,
    },
  },
  emp_promo: {
    programId: 'emp_promo',
    baseLabel: '고용한 날',
    baseIsHire: true,
    participate: { kind: 'none' },
    claim: [
      { to: EMP_PROMO_18M_FROM, months: 12, count: 'fromBase', rounds: 'first', text: '고용한 날부터 12개월 안에 첫 신청(2026.6.30 까지 고용한 근로자) — 지나면 지원 제외' },
      { from: EMP_PROMO_18M_FROM, months: 18, count: 'fromBase', rounds: 'first', text: '고용한 날부터 1년 6개월 안에 첫 신청(2026.7.1 부터 고용한 근로자) — 지나면 지원 제외' },
    ],
    layoff: { kind: 'restricted', window: '고용 3개월 전 ~ 고용 후 1년 · 고용조정 이직(그 근로자보다 나중에 고용한 사람은 제외)' },
    // D-998 고시 제2026-52호 제19조② 는 '첫 번째 주기' 의 기한만 정한다 — 2회차 이후 회차의 신청기한은 고시에 따로 적혀 있지 않다(원문 확인 · 2026-12-22)
    basis: '고용한 달의 다음 달부터 6개월마다 신청 · 6개월 이상 고용을 유지해야 지급 · 2회차 이후 회차의 신청기한은 고시에 따로 적혀 있지 않음',
    verified: true,
    source: { ...SRC_GOSI, doc: '고용보험법 시행규칙 제45조 · ' + SRC_GOSI.doc + ' 제19조' },
  },
  senior_continue: {
    programId: 'senior_continue',
    baseLabel: '계속고용 시작일',
    baseIsHire: false,
    participate: { kind: 'none' },
    claim: [{ months: 12, count: 'quarterYear', rounds: 'each', span: 3, text: '분기 마지막 날의 다음 날부터 1년 안 — 지나면 그 분기분은 신청할 수 없음' }],
    layoff: { kind: 'none', window: '고시 · 가이드북에 감원 제한 조항 없음' },
    basis: '분기마다 신청 · 분기가 끝난 다음 날부터 1년 안',
    verified: true,
    source: {
      doc: '고령자 고용안정지원금 지급 규정(고용노동부 고시 제2026-36호) 제12조 · 2026년 고령자 계속고용장려금 가이드북',
      url: 'https://www.moel.go.kr/info/lawinfo/instruction/view.do?bbs_seq=20260501132',
      effective: '2026.6.1 시행',
      checkedOn: CLAIM_RULES_CHECKED_ON,
    },
  },
  parental_leave: {
    programId: 'parental_leave',
    baseLabel: '육아휴직 종료일',
    baseIsHire: false,
    participate: { kind: 'none' },
    claim: [],
    layoff: { kind: 'none', window: '시행령 제29조에 감원 제한 요건 없음' },
    basis: '휴직 시작 다음 달부터 3개월마다 50% · 나머지 50%는 끝난 뒤 6개월 계속 고용 후(직원이 스스로 그만둔 경우도 포함) — 종료일부터 12개월 안(나머지는 6개월이 지난 날 · 그 전에 그만뒀으면 이직한 다음 날부터 12개월 안)',
    endWindow: { months: 12, restAfter: 6 },
    verified: true,
    source: SRC_RULE51,
  },
  parental_reduce: {
    programId: 'parental_reduce',
    baseLabel: '근로시간 단축 종료일',
    baseIsHire: false,
    participate: { kind: 'none' },
    claim: [],
    layoff: { kind: 'none', window: '시행령 제29조에 감원 제한 요건 없음' },
    basis: '단축 시작 다음 달부터 3개월마다 50% · 나머지 50%는 끝난 뒤 6개월 계속 고용 후(직원이 스스로 그만둔 경우도 포함) — 종료일부터 12개월 안(나머지는 6개월이 지난 날 · 그 전에 그만뒀으면 이직한 다음 날부터 12개월 안)',
    endWindow: { months: 12, restAfter: 6 },
    verified: true,
    source: SRC_RULE51,
  },
  replace_worker: {
    programId: 'replace_worker',
    baseLabel: '휴가 · 휴직 종료일',
    baseIsHire: false,
    participate: { kind: 'none' },
    claim: [],
    layoff: { kind: 'restricted', window: '대체인력 사용 3개월 전 ~ 사용 후 1년 · 다른 근로자의 고용조정 이직(대체인력보다 나중에 고용한 사람은 제외) — 어기면 반환' },
    basis: '휴가 · 휴직 시작 다음 달부터 3개월마다 — 종료일부터 12개월 안(복직 뒤 1개월분은 그 1개월이 지난 날 · 대체인력이 그 전에 그만뒀으면 이직한 다음 날부터 12개월 안)',
    endWindow: { months: 12, restAfter: 1 },
    verified: true,
    source: SRC_RULE51,
  },
  work_share: {
    programId: 'work_share',
    baseLabel: '육아휴직 · 단축 종료일',
    baseIsHire: false,
    participate: { kind: 'none' },
    claim: [],
    layoff: { kind: 'none', window: '시행령 제29조에 감원 제한 요건 없음' },
    basis: '업무분담 시작 다음 달부터 3개월마다 — 종료일부터 12개월 안',
    endWindow: { months: 12 },
    verified: true,
    source: SRC_RULE51,
  },
  disabled_emp: {
    programId: 'disabled_emp',
    baseLabel: '장려금이 생긴 달',
    baseIsHire: false,
    participate: { kind: 'none' },
    claim: [],
    layoff: { kind: 'none', window: '지급기준 고시에 감원 제한 조항 없음' },
    basis: '매월분을 다음 달 1일부터 신청(분기 · 반기 · 연 단위도 가능) · 3년이 지나면 소멸',
    verified: true,
    source: {
      doc: '장애인고용촉진 및 직업재활법 제40조 · 장애인고용장려금 지급기준(고용노동부 고시 제2025-32호)',
      url: 'https://www.kead.or.kr/edhowapply/cntntsPage.do?menuId=MENU0686',
      effective: '2025.6.11 시행',
      checkedOn: CLAIM_RULES_CHECKED_ON,
    },
  },
  regular_convert: {
    programId: 'regular_convert',
    baseLabel: '정규직 전환일',
    baseIsHire: false,
    participate: { kind: 'before' },
    claim: [{ months: 12, count: 'baseNextMonth', rounds: 'first', text: '전환한 달의 다음 달부터 12개월 안에 첫 신청 — 지나면 지원 제외' }],
    layoff: { kind: 'none', window: '고시에 감원 제한 조항 없음' },
    basis: '참여 신청 · 승인 뒤 전환 — 전환한 달의 다음 달부터 12개월 안에 신청(3개월마다)',
    verified: true,
    source: { ...SRC_GOSI, doc: SRC_GOSI.doc + ' 제19조' },
  },
  worklife45: {
    programId: 'worklife45',
    baseLabel: '제도 시행일',
    baseIsHire: false,
    participate: { kind: 'before' },
    claim: [{ months: 12, count: 'baseNextMonth', rounds: 'first', text: '시행한 달의 다음 달부터 12개월 안에 첫 신청 — 지나면 지원 제외' }],
    layoff: { kind: 'none', window: '고시에 감원 제한 조항 없음' },
    basis: '근로조건을 바꾼 달의 다음 달부터 12개월 안에 신청(3개월마다)',
    verified: true,
    source: { ...SRC_GOSI, doc: SRC_GOSI.doc + ' 제19조' },
  },
}

export function claimRuleOf(programId: string): ClaimRule | null {
  return CLAIM_RULES[programId] ?? null
}

/** 그 기준일에 적용되는 신청기한 규칙 — 없으면 null(확인하지 못한 지원금 · 범위 밖) */
export function claimWindowFor(programId: string, baseDate: string | null | undefined): ClaimWindow | null {
  const rule = CLAIM_RULES[programId]
  const base = toYMD(baseDate)
  if (!rule || !rule.claim.length || !base) return null
  for (const w of rule.claim) {
    if (w.from && base < w.from) continue
    if (w.to && base >= w.to) continue
    return w
  }
  return null
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** 그 달의 마지막 날(YYYY-MM-DD) */
function monthEnd(ymd: string): string {
  const p = parseYMD(ymd)
  if (!p) return ''
  return `${p.y}-${pad2(p.m)}-${pad2(new Date(p.y, p.m, 0).getDate())}`
}

export function dayBefore(ymd: string): string {
  const p = parseYMD(ymd)
  if (!p) return ''
  const d = new Date(p.y, p.m - 1, p.d - 1)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** 그 날이 속한 분기의 마지막 날 */
function quarterEnd(ymd: string): string {
  const p = parseYMD(ymd)
  if (!p) return ''
  return monthEnd(`${p.y}-${pad2(Math.ceil(p.m / 3) * 3)}-01`)
}

/** '그 날이 속한 달의 다음 달부터 n개월' 의 마지막 날 */
function monthsAfterMonthOf(ymd: string, n: number): string {
  const p = parseYMD(ymd)
  if (!p) return ''
  return monthEnd(addMo(`${p.y}-${pad2(p.m)}-01`, n))
}

export interface ClaimDeadline {
  /** 이 회차를 신청해야 하는 마지막 날(YYYY-MM-DD) — 모르면 '' */
  date: string
  /** 이날이 지나면 신청할 수 없다고 문서에 적힌 날(청년도약은 맨 끝 기한) — 모르면 '' */
  expiresOn: string
  /** 규칙을 아는가(false 면 '기한 만료' 라고 단정하지 않는다) */
  known: boolean
  text: string
}

const UNKNOWN_DEADLINE: ClaimDeadline = { date: '', expiresOn: '', known: false, text: '' }

/**
 * 회차 하나의 신청기한.
 *  - baseDate : 이 지원금의 기준일(채용일 · 계속고용 시작일 등) — 어느 기한 규칙을 쓸지도 이 날로 고른다
 *  - round    : 몇 번째 회차(0부터) · 기준일부터 몇 개월째에 신청할 수 있게 되는가
 */
export function claimDeadlineOf(programId: string, baseDate: string | null | undefined, round: { index: number; month: number }, opts?: { exactBase?: boolean }): ClaimDeadline {
  const w = claimWindowFor(programId, baseDate)
  const base = toYMD(baseDate)
  if (!w || !base) return UNKNOWN_DEADLINE
  // 기준일이 입사일이 아닌 지원금은 그 날짜를 받았다고 한 곳(exactBase)만 센다
  if (!CLAIM_RULES[programId]?.baseIsHire && !opts?.exactBase) return UNKNOWN_DEADLINE
  if (w.rounds === 'first' && round.index > 0) return UNKNOWN_DEADLINE
  const eligible = addMo(base, round.month)
  if (!eligible) return UNKNOWN_DEADLINE
  if (w.count === 'fromBase') {
    const last = addMo(base, w.months)
    return { date: dayBefore(last), expiresOn: last, known: !!last, text: w.text }
  }
  if (w.count === 'baseNextMonth') {
    const d = monthsAfterMonthOf(base, w.months)
    return { date: d, expiresOn: d, known: !!d, text: w.text }
  }
  if (w.count === 'monthAfter') {
    const d = monthsAfterMonthOf(dayBefore(eligible), w.months)
    const last = w.finalMonth != null ? monthsAfterMonthOf(dayBefore(addMo(base, w.finalMonth)), w.months) : d
    return { date: d, expiresOn: last && last > d ? last : d, known: !!d, text: w.text }
  }
  // quarterYear — 그 회차가 덮는 기간(span 개월)이 걸친 분기마다 '분기 말 다음 날부터 1년'
  const span = w.span ?? 3
  const firstQ = quarterEnd(addMo(eligible, -span))
  const lastQ = quarterEnd(dayBefore(eligible))
  const d = addMo(firstQ, 12)
  const last = addMo(lastQ, 12)
  return { date: d, expiresOn: last, known: !!d && !!last, text: w.text }
}

/**
 * 기준일 하나로 보는 첫 신청기한(회차 없이) — 명부 직원처럼 아직 등록하지 않은 사람에게 쓴다.
 * 'first' 규칙만 답한다(고용촉진 · 정규직 전환). 그 밖에는 모름.
 */
export function firstClaimDeadlineOf(programId: string, baseDate: string | null | undefined, opts?: { exactBase?: boolean }): ClaimDeadline {
  const w = claimWindowFor(programId, baseDate)
  if (!w || w.rounds !== 'first') return UNKNOWN_DEADLINE
  return claimDeadlineOf(programId, baseDate, { index: 0, month: 0 }, opts)
}

/**
 * 종료일에서 세는 신청기한(D-980) — 'during'(휴직 중 몫 · 종료일부터) · 'rest'(뒤에 주는 몫).
 * 이날이 지나야 '기한 만료'(n개월이 되는 날까지는 만료라고 하지 않는다 — 첫날을 넣어 세는지 문서에 없다). 모르면 ''.
 */
export function endWindowExpiresOn(programId: string, endDate: string | null | undefined, part: 'during' | 'rest' = 'during'): string {
  const w = CLAIM_RULES[programId]?.endWindow
  const end = toYMD(endDate)
  if (!w || !end) return ''
  // D-982 '그날부터 n개월' 의 마지막 날 — 다음 날부터 센 기간의 끝(민법 제157조 · 제160조). addMo 를 겹쳐 쓰면 달 끝 · 윤년(2027.2.28 → 2028.2.29)에서 하루 일렀다
  const after = (from: string, months: number) => periodEnd(addDays(from, 1), months)
  if (part === 'rest') return w.restAfter ? after(after(end, w.restAfter), w.months) : ''
  return after(end, w.months)
}

/**
 * D-1091 직원이 스스로 그만둬 '끝난 뒤 6개월' 을 못 채운 경우의 나머지 절반 — 이직한 날의 다음 날부터 12개월 안
 * (고용보험법 시행령 제29조⑥1 · 시행규칙 제51조②1나 · ③1). 6개월을 채운 뒤에 그만뒀으면 원래 기한(endWindowExpiresOn rest) 그대로다.
 */
export function restAfterLeaving(programId: string, endDate: string | null | undefined, leftOn: string | null | undefined): { from: string; until: string; early: boolean } | null {
  const w = CLAIM_RULES[programId]?.endWindow
  const end = toYMD(endDate)
  const left = toYMD(leftOn)
  if (!w?.restAfter || w.restAfter < 6 || !end || !left || left < end) return null
  const full = periodEnd(addDays(end, 1), w.restAfter)
  if (left >= full) return { from: addDays(full, 1), until: endWindowExpiresOn(programId, end, 'rest'), early: false }
  return { from: addDays(left, 1), until: periodEnd(addDays(left, 1), w.months), early: true }
}

/** 감원 제한 — 표에 없는 지원금은 '확인 못 함'(막지도 풀지도 않는다) */
export function layoffRuleOf(programId: string): LayoffRule {
  return CLAIM_RULES[programId]?.layoff ?? UNVERIFIED
}

/** 감원 제한 규정이 없다고 확인한 지원금인가 */
export function noLayoffRule(programId: string): boolean {
  return layoffRuleOf(programId).kind === NO_LAYOFF_RULE.kind
}

/** 기준표 · 화면 꼬리표 — '고용노동부 ○○(2026.1.1 시행) · 2026-12-17 확인' */
export function sourceLine(programId: string): string {
  const s = CLAIM_RULES[programId]?.source
  return s ? `${s.doc}${s.effective ? `(${s.effective})` : ''} · ${s.checkedOn} 확인` : ''
}
