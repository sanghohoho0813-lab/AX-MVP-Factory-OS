/**
 * 미청구 지원금 발굴 — 4대보험 명부 진단 + 이미 등록한 직원으로 '놓쳤거나 아직 신청하지 않은 지원금' 을 찾는다.
 *
 * 새 원장을 만들지 않는다 — 입력은 명부 진단 결과(rosterCore)와 고용지원금 직원 기록, 규칙은 claimRules.ts 한 표.
 * 결과는 '가능성' 이다. 지급 확정이 아니다 — 금액은 규칙표 총액 기준 추정이고, 같은 사람의 여러 지원금을 더하지 않는다.
 *
 * 지원금마다 기준일이 다르다(모두 입사일이 아니다).
 *  - 청년일자리도약장려금 : 채용일 — 참여신청(채용 뒤 3개월) · 회차 · 최종 기한
 *  - 고용촉진장려금       : 고용한 날 — 첫 신청 12개월 / 1년 6개월(2026.7.1 부터 고용)
 *  - 고령자 계속고용장려금 : 계속고용 시작일(정년 다음 날) · 분기 — 분기가 끝난 다음 날부터 1년
 *  - 육아휴직 · 단축 · 대체인력 · 업무분담 : 휴직 · 단축 종료일부터 12개월(명부로는 알 수 없다 — 확인 질문)
 *  - 장애인 고용장려금    : 달마다 · 3년(명부로는 알 수 없다 — 확인 질문)
 *
 * 모르는 것은 단정하지 않는다 — '추가 증빙 필요' 로 두고 무엇을 확인하면 되는지 적는다.
 */
import { addMo, parseYMD, toYMD } from './dates'
import { claimDeadlineOf, claimRuleOf, claimWindowFor, firstClaimDeadlineOf, sourceLine } from './claimRules'
import { bosuFloorText } from './constants'
import { hireWindowOf } from './hireWindow'
import { DEFAULT_PROGRAMS, programForRegion } from './programs'
import type { EmployeeDiag, RosterEmployee } from './rosterCore'
import { reachAgeDate } from './retirePlan'

export type UnclaimedStatus =
  /** 미청구 가능성 확인 필요 — 1차 조건은 맞고 기한도 남았다 */
  | 'check'
  /** 추가 증빙 필요 — 명부만으로는 대상인지 알 수 없다 */
  | 'evidence'
  /** 신청기한 임박 */
  | 'urgent'
  /** 신청기한 만료 — 새로 신청할 수 없다 */
  | 'expired'
  /** 사전 참여 절차 누락 — 참여신청 · 약정을 해 뒀는지부터 확인 */
  | 'preMissed'
  /** 이미 신청 또는 수령 완료 — 고용지원금 직원으로 진행 중 */
  | 'claimed'
  /** 명확한 지원 대상 아님 */
  | 'notTarget'

export interface UnclaimedStatusMeta {
  label: string
  /** 화면 알약 색 */
  tone: 'danger' | 'warning' | 'success' | 'neutral' | 'brand'
  /** 줄 세우는 차례(작을수록 위) */
  order: number
  /** 지금 움직일 일인가(접힌 채 두지 않는다) */
  open: boolean
}

export const UNCLAIMED_STATUS: Record<UnclaimedStatus, UnclaimedStatusMeta> = {
  urgent: { label: '신청기한 임박', tone: 'danger', order: 0, open: true },
  check: { label: '미청구 가능성 확인 필요', tone: 'brand', order: 1, open: true },
  evidence: { label: '추가 증빙 필요', tone: 'warning', order: 2, open: true },
  preMissed: { label: '사전 참여 절차 누락', tone: 'warning', order: 3, open: true },
  expired: { label: '신청기한 만료', tone: 'neutral', order: 4, open: false },
  claimed: { label: '이미 신청 · 수령', tone: 'success', order: 5, open: false },
  notTarget: { label: '지원 대상 아님', tone: 'neutral', order: 6, open: false },
}

/** 임박으로 보는 남은 날 */
export const UNCLAIMED_URGENT_DAYS = 30

export interface UnclaimedItem {
  /** 사람 + 지원금 — 같은 사람 · 같은 지원금은 한 줄 */
  key: string
  /** 직원 이름 — 회사 단위로 확인할 것은 '' */
  name: string
  programId: string
  programName: string
  status: UnclaimedStatus
  /** 판단 근거 한 줄 */
  why: string
  /** 기준일의 이름 · 값(모르면 '') */
  baseLabel: string
  baseDate: string
  /** 놓치면 안 되는 날(YYYY-MM-DD) — 모르면 '' */
  deadline: string
  /** 그날까지 남은 날 — 모르면 null */
  dday: number | null
  /** 그 기한이 무엇의 기한인가('참여신청' · '첫 신청' · '2025년 4분기분 신청') */
  deadlineLabel: string
  /** 확인 질문 · 필요한 증빙 */
  asks: string[]
  /** 규칙표 총액 기준 추정(원) — 확정 아님 · 증빙이 필요한 줄은 null */
  estimate: number | null
  /** 근거 문서 한 줄 */
  source: string
}

/** 등록해 둔 직원(고용지원금 직원 기록)의 필요한 칸만 — 원본 모양(startDate · status)도 받는다 */
export interface RegisteredEmp {
  name?: unknown
  hireDate?: unknown
  startDate?: unknown
  birthDate?: unknown
  programId?: unknown
  stage?: unknown
  status?: unknown
  rounds?: ReadonlyArray<{ isPaid?: unknown }> | unknown
}

export interface UnclaimedInput {
  rows: ReadonlyArray<{ emp: RosterEmployee; diag: EmployeeDiag }>
  /** 그 업체의 고용지원금 직원 — 없으면 빈 배열 */
  registered?: readonly RegisteredEmp[]
  today: Date | string
  region?: '수도권' | '비수도권' | null
  /** 청년도약만의 수도권 · 비수도권(강화 · 옹진 · 가평 · 연천은 비수도권 — youthRegionOf) · 없으면 region */
  youthRegion?: '수도권' | '비수도권' | null
  /**
   * 회사 정년(만) — 업체 기록의 '정년 · 계속고용' 칸에서 읽은 나이가 60세보다 늦을 때만(늘리거나 없앤 회사 빼고 · retirePlan unclaimedRetireAge).
   * 그 나이가 되기 전인 60대는 아직 정년 전이라 계속고용 줄을 만들지 않는다 — 정년 도래 예측 판이 본다.
   */
  retireAge?: number
}

const squash = (v: unknown) => String(v ?? '').replace(/\s+/g, '')
const dayNo = (ymd: string): number | null => {
  const p = parseYMD(ymd)
  return p ? Math.round(Date.UTC(p.y, p.m - 1, p.d) / 86400000) : null
}
const daysBetween = (from: string, to: string): number | null => {
  const a = dayNo(from)
  const b = dayNo(to)
  return a == null || b == null ? null : b - a
}
const md = (ymd: string) => (ymd ? `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}` : '')
const pad2 = (n: number) => String(n).padStart(2, '0')
/** 사람 열쇠 — 이름 + 입사일 + 생년월일(같은 이름 · 같은 입사일인 두 사람을 한 줄로 합치지 않게). 화면 · 업체 기록에는 싣지 않는다 */
const personOf = (key: string) => key.split('|').slice(0, 3).join('|')

function progName(id: string): string {
  return DEFAULT_PROGRAMS[id]?.name ?? id
}

function progAmount(id: string, region?: '수도권' | '비수도권' | null): number | null {
  const p = DEFAULT_PROGRAMS[id]
  if (!p) return null
  const n = programForRegion(p, region ?? '수도권').totalAmount
  return n > 0 ? n : null
}

/**
 * 같은 사람인가 — 이름(공백 무시)이 같고,
 *  - 기준일이 입사일인 지원금: 둘 다 입사일을 알면 입사일도 같아야 한다
 *  - 기준일이 입사일이 아닌 지원금(계속고용 — 등록 직원의 날짜는 계속고용 시작일): 입사일로 견주지 않는다 · 둘 다 생년월일을 알면 그것이 같아야 한다
 */
function samePerson(name: string, hire: string, birth: string, r: RegisteredEmp, byHire: boolean): boolean {
  if (!squash(name) || squash(name) !== squash(r.name)) return false
  if (byHire) {
    const rh = toYMD(String(r.startDate || r.hireDate || ''))
    return !hire || !rh || hire === rh
  }
  const rb = toYMD(String(r.birthDate || ''))
  return !birth || !rb || birth === rb
}

interface RegState {
  /** 참여신청 이후 단계(신청 · 심사 · 승인 · 지급 중 · 완료)인가 */
  applied: boolean
  /** 받은 회차가 있는가 */
  paid: boolean
  /** 아직 '준비' 인가 */
  preparing: boolean
}

/** 신청한 뒤의 단계 — 모르는 값은 앱과 같이 '준비' 로 본다 */
const APPLIED_STAGES = new Set(['submitted', 'reviewing', 'approved', 'inprogress', 'completed'])

function regStateOf(name: string, hire: string, birth: string, programId: string, registered: readonly RegisteredEmp[]): RegState | null {
  const byHire = claimRuleOf(programId)?.baseIsHire !== false
  const hits = registered.filter((r) => String(r.programId ?? '') === programId && samePerson(name, hire, birth, r, byHire))
  if (!hits.length) return null
  let applied = false
  let paid = false
  let preparing = false
  for (const r of hits) {
    const stage = String(r.stage ?? r.status ?? '')
    if (stage === 'resigned') continue
    if (APPLIED_STAGES.has(stage)) applied = true
    else preparing = true
    if (Array.isArray(r.rounds) && r.rounds.some((x) => !!(x as { isPaid?: unknown })?.isPaid)) paid = true
  }
  if (!applied && !paid && !preparing) return null
  return { applied, paid, preparing }
}

function claimedItem(base: Pick<UnclaimedItem, 'key' | 'name' | 'programId' | 'programName' | 'baseLabel' | 'baseDate' | 'source'>, st: RegState): UnclaimedItem {
  return {
    ...base,
    status: 'claimed',
    why: st.paid ? '고용지원금 직원으로 등록돼 있고 받은 회차가 있어요 — 남은 회차는 회차 일정에서' : '고용지원금 직원으로 등록돼 신청 · 진행 중이에요 — 회차는 회차 일정에서',
    deadline: '',
    dday: null,
    deadlineLabel: '',
    asks: [],
    estimate: null,
  }
}

/**
 * 기한이 가까우면 '임박' 으로 올린다 — 1차 조건이 맞는 줄('확인 필요')만.
 * 대상인지 모르는 줄('추가 증빙 필요')은 기한이 가까워도 임박이라고 하지 않는다(기한은 줄에 그대로 보인다).
 */
function withUrgency(item: UnclaimedItem): UnclaimedItem {
  if (item.status === 'check' && item.dday != null && item.dday >= 0 && item.dday <= UNCLAIMED_URGENT_DAYS) return { ...item, status: 'urgent' }
  return item
}

/** 오늘 기준으로 아직 신청할 수 있는 분기(끝난 분기 가운데 '분기 말 다음 날부터 1년' 안) — 오래된 것부터 */
export function claimableQuarters(today: Date | string): { label: string; end: string; deadline: string; dday: number }[] {
  const t = toYMD(today)
  const p = parseYMD(t)
  if (!p) return []
  const out: { label: string; end: string; deadline: string; dday: number }[] = []
  let y = p.y
  let q = Math.ceil(p.m / 3)
  for (let i = 0; i < 5; i++) {
    q -= 1
    if (q < 1) {
      q = 4
      y -= 1
    }
    const endMonth = q * 3
    const end = `${y}-${pad2(endMonth)}-${pad2(new Date(y, endMonth, 0).getDate())}`
    const deadline = addMo(end, 12)
    const dday = daysBetween(t, deadline)
    if (dday == null || dday < 0) break
    out.push({ label: `${y}년 ${q}분기`, end, deadline, dday })
  }
  return out.reverse()
}

const YOUTH_ASKS_METRO = '수도권 사업장이면 취업애로청년 요건(증빙)'
function youthAsks(region: '수도권' | '비수도권' | null | undefined, hire: string): string[] {
  return [
    '참여신청을 채용 전 또는 채용 뒤 3개월 안에 했는지',
    ...(region === '비수도권' ? [] : [hire >= '2027-01-01' ? `${YOUTH_ASKS_METRO} 또는 직무역량 프로그램 수료(2027년 채용분부터 · 고용노동부 발표)` : YOUTH_ASKS_METRO]),
    '정규직 · 주 28시간 이상 · 평균 월급 450만원 이하 · 고용보험 가입(근로계약서 · 피보험자격 이력)',
    '기준 피보험자 5인 이상(5인 미만은 예외 기업인지)',
    '채용 3개월 전부터 감원(권고사직 포함)이 없었는지',
  ]
}

/** 보수 기준은 고용한 날로 — 2026년까지 124만 · 2027년부터 126만(고시 제2026-126호 부칙 제2조) */
const promoAsks = (hireDate: string) => ['취업지원프로그램 이수 · 중증장애인 · 가족부양 여성 실업자 가운데 해당하는지(이수증 · 구직등록 확인)', `6개월 이상 고용 유지 · 보수 월 ${bosuFloorText(hireDate)} 원 이상`, '고용 3개월 전부터 감원이 없었는지']
const SENIOR_ASKS = [
  '회사 정년(취업규칙 · 단체협약에 적힌 나이)과 이 직원의 정년 도달일',
  '계속고용제도(정년 1년 이상 연장 · 폐지 · 재고용)를 취업규칙에 적고 시행한 날',
  '60세 이상 피보험자 비율 30% 이하 · 정년 도달 전 2년 이상 근무 · 월 평균 보수 124만원 이상',
]

/**
 * 명부 진단 + 등록 직원 → 미청구 지원금 줄.
 * 재직자만 본다(퇴사자는 명부만으로 근속 · 사유를 알 수 없다). 같은 사람 · 같은 지원금은 한 줄.
 */
export function findUnclaimed(input: UnclaimedInput): UnclaimedItem[] {
  const today = toYMD(input.today)
  const registered = input.registered ?? []
  const out = new Map<string, UnclaimedItem>()
  const put = (it: UnclaimedItem) => {
    if (!out.has(it.key)) out.set(it.key, withUrgency(it))
  }
  if (!today) return []

  for (const { emp, diag } of input.rows) {
    if (!diag.active || !squash(emp.name)) continue
    const hire = toYMD(emp.hireDate)
    const birth = toYMD(emp.birthDate)
    const person = `${squash(emp.name)}|${hire}|${birth}`
    const has = (k: string) => diag.candidates.some((c) => c.key === k)
    const was = (k: string) => diag.expired.some((c) => c.key === k)
    const levelOf = (k: string) => diag.candidates.find((c) => c.key === k)?.level ?? 'more'

    // ── 청년일자리도약장려금 — 기준일: 채용일
    //    기한이 지난 사람은 나이로 청년이 분명할 때만 줄에 올린다(병역 가산이 있어야 청년인 사람은 지난 뒤에 올리지 않는다)
    if (has('youth_jump') || (was('youth_jump') && diag.isYouth)) {
      const id = 'youth_jump'
      const head = { key: `${person}|${id}`, name: emp.name, programId: id, programName: progName(id), baseLabel: '채용일', baseDate: hire, source: sourceLine(id) }
      const reg = regStateOf(emp.name, hire, birth, id, registered)
      if (reg && (reg.applied || reg.paid)) put(claimedItem(head, reg))
      else {
        const w = hireWindowOf(id, hire, today)
        const last = claimDeadlineOf(id, hire, { index: 2, month: 12 })
        const lastDday = last.known ? daysBetween(today, last.expiresOn) : null
        const future = !!hire && hire > today
        // 2027년부터의 채용분 — 그 해 사업 지침이 아직 없다(금액 · 기한을 확정처럼 말하지 않는다)
        const noRuleYet = !!hire && hire >= '2027-01-01' && !claimWindowFor(id, hire)
        if (w.state === 'unknown' && !hire) {
          put({ ...head, status: 'evidence', why: '청년 나이로 보이지만 입사일을 몰라 기한을 볼 수 없어요', deadline: '', dday: null, deadlineLabel: '', asks: ['입사일(고용보험 자격 취득일)', ...youthAsks(input.youthRegion ?? input.region, hire)], estimate: null })
        } else if (noRuleYet) {
          put({
            ...head,
            status: 'evidence',
            why: `${future ? '채용 예정' : `입사 ${w.monthsSinceHire ?? 0}개월`} — ${hire.slice(0, 4)}년 채용분의 사업 지침이 아직 없어요. ${Number(hire.slice(0, 4)) - 1}년 기준이면 ${w.deadline}까지 참여신청(입사 뒤 3개월) — 미리 신청해 두고 새 지침으로 확인하세요`,
            deadline: '',
            dday: null,
            deadlineLabel: '',
            asks: [`${hire.slice(0, 4)}년 사업 공고 · 지침(참여신청 기한 · 금액)`, ...youthAsks(input.youthRegion ?? input.region, hire)],
            estimate: null,
          })
        } else if (w.state === 'open') {
          const evidence = levelOf(id) === 'more'
          put({
            ...head,
            status: evidence ? 'evidence' : 'check',
            why: future
              ? `채용 예정(${md(hire)}) — 채용 전에 참여신청 · 승인을 받는 것이 원칙이에요. 늦어도 ${md(w.deadline)}까지`
              : `${reg?.preparing ? '직원 등록은 했고 참여신청 전 — ' : ''}입사 ${w.monthsSinceHire ?? 0}개월 · 참여신청을 ${md(w.deadline)}까지 하면 됩니다`,
            deadline: w.deadline,
            dday: w.daysLeft,
            deadlineLabel: '참여신청',
            asks: youthAsks(input.youthRegion ?? input.region, hire),
            estimate: evidence ? null : progAmount(id, input.region),
          })
        } else if (lastDday != null && lastDday >= 0) {
          // 참여신청 기한(채용 뒤 3개월)은 지났다 — 미리 참여신청을 해 둔 기업이면 지급 신청은 아직 할 수 있다
          put({
            ...head,
            status: 'preMissed',
            why: `입사 ${w.monthsSinceHire ?? 0}개월 — 참여신청 기한(${md(w.deadline)})이 지났어요. 그 전에 참여신청을 해 뒀다면 지급 신청은 ${last.expiresOn}까지`,
            deadline: last.expiresOn,
            dday: lastDday,
            deadlineLabel: '지급 신청',
            asks: ['채용 전 또는 채용 뒤 3개월 안에 참여신청 · 승인을 받았는지(고용24 참여 내역)', '받았다면 6 · 9 · 12개월 회차를 신청했는지'],
            estimate: null,
          })
        } else if (!last.known && (w.monthsSinceHire ?? 99) <= 15) {
          // 그 해 지침의 지급 신청 기한을 확인하지 못한 채용분(2024년 이전 · 2027년 — 2025년은 D-998 로 확인) — 채용 1년 남짓이면 '만료' 라고 단정하지 않는다
          put({
            ...head,
            status: 'preMissed',
            why: `입사 ${w.monthsSinceHire ?? 0}개월 — 참여신청 기한(${md(w.deadline)})이 지났어요. 그 전에 참여신청을 해 뒀다면 남은 회차를 신청할 수 있는지 그 해 지침으로 확인하세요`,
            deadline: '',
            dday: null,
            deadlineLabel: '',
            asks: ['채용 전 또는 채용 뒤 3개월 안에 참여신청 · 승인을 받았는지(고용24 참여 내역)', '받았다면 남은 회차의 신청 기한(운영기관 확인)'],
            estimate: null,
          })
        } else {
          put({
            ...head,
            status: 'expired',
            why: last.known
              ? `입사 ${w.monthsSinceHire ?? 0}개월 — 참여신청(${md(w.deadline)}) · 지급 신청(${last.expiresOn}) 기한이 모두 지났어요`
              : `입사 ${w.monthsSinceHire ?? 0}개월 — 참여신청 기한(${w.deadline})이 지났어요. 미리 참여신청을 해 둔 건이면 그 해 지침의 지급 신청 기한을 확인하세요`,
            deadline: last.known ? last.expiresOn : w.deadline,
            dday: null,
            deadlineLabel: '',
            asks: last.known ? [] : ['그 해에 참여신청 · 지급 신청을 했는지(고용24 내역)'],
            estimate: null,
          })
        }
      }
    }

    // ── 고용촉진장려금 — 기준일: 고용한 날 · 명부만으로는 대상인지 모른다(기한이 가까워도 '임박' 이라고 하지 않는다)
    if (has('emp_promo')) {
      const id = 'emp_promo'
      const head = { key: `${person}|${id}`, name: emp.name, programId: id, programName: progName(id), baseLabel: '고용한 날', baseDate: hire, source: sourceLine(id) }
      const reg = regStateOf(emp.name, hire, birth, id, registered)
      if (reg && (reg.applied || reg.paid)) put(claimedItem(head, reg))
      else {
        const dl = firstClaimDeadlineOf(id, hire)
        const dday = dl.known ? daysBetween(today, dl.date) : null
        const firstDay = addMo(hire, 6)
        const waitDays = daysBetween(today, firstDay)
        put({
          ...head,
          status: 'evidence',
          why: `대상(취업지원프로그램 이수자 등)이면 ${waitDays != null && waitDays > 0 ? `6개월 고용 뒤(${md(firstDay)}부터) ` : ''}${dl.known ? `${dl.date}까지 첫 신청` : '첫 신청 기한 안에 신청'}`,
          deadline: dl.known ? dl.date : '',
          dday: dday != null && dday >= 0 ? dday : null,
          deadlineLabel: '첫 신청',
          asks: promoAsks(hire),
          estimate: null,
        })
      }
    }

    // ── 고령자 계속고용장려금 — 기준일: 계속고용 시작일(정년 다음 날) · 명부로는 정년을 모른다
    if (has('senior_continue')) {
      const id = 'senior_continue'
      const head = { key: `${person}|${id}`, name: emp.name, programId: id, programName: progName(id), baseLabel: '계속고용 시작일(정년 다음 날)', baseDate: '', source: sourceLine(id) }
      const reg = regStateOf(emp.name, hire, birth, id, registered)
      const companyAge = input.retireAge && input.retireAge > 60 ? input.retireAge : 60
      const reachCompany = birth && companyAge > 60 ? reachAgeDate(birth, companyAge) : ''
      if (reg && (reg.applied || reg.paid)) put(claimedItem(head, reg))
      else if (reachCompany && reachCompany > today) {
        // 회사 정년 전 — 계속고용 대상이 아직 아니다(정년 도래 예측 판에 예정으로 나온다)
      } else {
        // 그 분기에 이 회사에서 정년 나이(모르면 만 60세) 이상으로 일했을 수 있는 분기만 — 입사 전 · 정년 전 분기의 기한을 말하지 않는다
        const sixty = reachCompany || (birth ? addMo(birth, 720) : '')
        const from = [hire, sixty].filter(Boolean).sort().pop() ?? ''
        const first = claimableQuarters(today).find((q) => !from || q.end >= from)
        put({
          ...head,
          status: 'evidence',
          why: first
            ? `만 ${diag.age}세 — 정년을 지나 계속 일하고 있고 회사에 계속고용제도가 있으면, ${first.label}분은 ${first.deadline}까지 · 그 뒤 분기도 차례로 신청할 수 있어요`
            : `만 ${diag.age}세 — 정년을 지나 계속 일하고 있고 회사에 계속고용제도가 있으면 분기가 끝난 뒤 1년 안에 분기마다 신청할 수 있어요`,
          deadline: first?.deadline ?? '',
          dday: first?.dday ?? null,
          deadlineLabel: first ? `${first.label}분 신청` : '',
          asks: SENIOR_ASKS,
          estimate: null,
        })
      }
    }
  }

  // ── 회사 단위로 확인할 것 — 명부만으로는 알 수 없는 지원금(확인 질문)
  if (input.rows.some((r) => r.diag.active)) {
    for (const c of COMPANY_CHECKS) {
      const rule = claimRuleOf(c.programId)
      put({
        key: `company|||${c.programId}`,
        name: '',
        programId: c.programId,
        programName: c.name,
        status: 'evidence',
        why: c.why,
        baseLabel: rule?.baseLabel ?? '',
        baseDate: '',
        deadline: '',
        dday: null,
        deadlineLabel: '',
        asks: c.asks,
        estimate: null,
        source: sourceLine(c.programId),
      })
    }
  }

  return [...out.values()].sort((a, b) => {
    const o = UNCLAIMED_STATUS[a.status].order - UNCLAIMED_STATUS[b.status].order
    if (o) return o
    // 사람 줄이 회사 줄보다 먼저 · 그 안에서는 기한이 가까운 순
    if (!!a.name !== !!b.name) return a.name ? -1 : 1
    const da = a.dday ?? 99999
    const db = b.dday ?? 99999
    if (da !== db) return da - db
    return a.name.localeCompare(b.name, 'ko') || a.programName.localeCompare(b.programName, 'ko')
  })
}

/** 명부로는 알 수 없어 회사에 물어야 하는 지원금 — 기한은 '종료일' · '달' 기준이라 답을 들어야 센다 */
const COMPANY_CHECKS: readonly { programId: string; name: string; why: string; asks: string[] }[] = [
  {
    programId: 'parental_leave',
    name: '육아휴직 · 육아기 근로시간 단축 지원금',
    why: '명부로는 휴직 · 단축 여부를 알 수 없어요 — 끝난 날부터 12개월 안이면 지금도 신청할 수 있어요(나머지 50%는 끝난 뒤 6개월이 지난 날부터 12개월)',
    asks: ['최근 2년 안에 육아휴직 · 육아기 근로시간 단축을 30일 이상 쓴 직원과 그 시작일 · 종료일', '우선지원대상기업인지', '2026년까지 시작한 휴직이면 — 자녀가 만 12개월 이내일 때 3개월 이상 이어 썼는지(특례 — 대체인력 지원금과 함께 받을 수 없음)'],
  },
  {
    programId: 'replace_worker',
    name: '대체인력 · 업무분담 지원금',
    why: '휴가 · 휴직 자리를 대체인력으로 채웠거나 동료가 나눠 맡고 수당을 줬다면 끝난 날부터 12개월 안에 신청 — 같은 휴직 건에는 둘 중 하나만',
    asks: ['출산휴가 · 육아휴직 · 단축 기간에 새로 뽑은 대체인력(채용일 · 30일 이상)이 있는지', '업무를 나눠 맡은 직원에게 수당을 준 기록이 있는지', '대체인력을 쓰기 3개월 전부터 1년 뒤까지 감원이 없었는지(대체인력 지원금만 해당)'],
  },
  {
    programId: 'disabled_emp',
    name: '장애인 고용장려금',
    why: '명부에는 장애 여부가 없어요 — 의무고용률을 넘겨 고용했다면 달마다 받을 수 있고, 3년이 지나지 않은 달은 지금도 신청할 수 있어요',
    asks: ['장애인 근로자 수(중증 · 경증 · 성별)와 입사일 — 상시근로자 대비 의무고용률을 넘는지', '최저임금 이상 지급 · 고용보험 가입', '다른 고용보험 지원금을 받은 기간(그만큼 빼고 지급)'],
  },
]

export interface UnclaimedSummary {
  /** 지금 움직일 줄(임박 · 확인 필요 · 증빙 필요 · 절차 누락) */
  open: number
  urgent: number
  byStatus: Record<UnclaimedStatus, number>
  /** 사람 수(회사 단위 줄 빼고 · 지금 움직일 줄만) — 한 사람은 한 번 */
  people: number
  /** 가장 가까운 기한(없으면 '') */
  nearest: string
  nearestDday: number | null
}

export function unclaimedSummary(items: readonly UnclaimedItem[]): UnclaimedSummary {
  const byStatus = { urgent: 0, check: 0, evidence: 0, preMissed: 0, expired: 0, claimed: 0, notTarget: 0 } as Record<UnclaimedStatus, number>
  const people = new Set<string>()
  let nearest = ''
  let nearestDday: number | null = null
  for (const it of items) {
    byStatus[it.status] += 1
    if (!UNCLAIMED_STATUS[it.status].open) continue
    if (it.name) people.add(personOf(it.key))
    if (it.dday != null && it.dday >= 0 && (nearestDday == null || it.dday < nearestDday)) {
      nearestDday = it.dday
      nearest = it.deadline
    }
  }
  return { open: byStatus.urgent + byStatus.check + byStatus.evidence + byStatus.preMissed, urgent: byStatus.urgent, byStatus, people: people.size, nearest, nearestDday }
}

/**
 * 추정 금액 — 같은 사람의 여러 지원금을 더하지 않는다(사람마다 가장 큰 하나만).
 * '확인 필요 · 임박' 줄만 센다(증빙이 필요한 줄 · 끝난 줄 · 이미 신청한 줄은 0). 확정 금액이 아니다.
 */
export function unclaimedEstimate(items: readonly UnclaimedItem[]): number {
  const best = new Map<string, number>()
  for (const it of items) {
    if (it.status !== 'check' && it.status !== 'urgent') continue
    if (!it.name || it.estimate == null) continue
    const person = personOf(it.key)
    best.set(person, Math.max(best.get(person) ?? 0, it.estimate))
  }
  let sum = 0
  for (const v of best.values()) sum += v
  return sum
}

/** 청년도약 참여신청 줄인가 — 명부 진단이 이미 사람마다 기한을 붙이고 카드 앞줄이 센다(두 번 세지 않는다) */
const isYouthEnroll = (it: UnclaimedItem) => it.programId === 'youth_jump' && it.deadlineLabel === '참여신청'

/**
 * 업체 기록에 붙일 기한(60일 안) — 달력 · 다가오는 일에 한 줄.
 *  - 청년도약 참여신청은 넣지 않는다(rosterEnroll youthEnrollDeadlines 가 이미 붙인다)
 *  - 대상인지 모르는 줄('추가 증빙 필요')은 넣지 않는다 — 고용촉진처럼 새로 들어온 직원 모두가 뜨면 소음이다.
 *    계속고용 분기 기한만 한 줄로 묶어 넣는다(분기마다 한 번 · 만 60세 이상 직원이 있을 때만)
 *  - '놓치면 끝나는 기한'(hard)은 1차 조건을 확인한 줄만 — 요건을 모르는 줄은 보통 기한으로
 *  - 제목 끝은 '… 신청 — 이름' 꼴로 둔다(AI 자료로 갈 때 직원 이름을 가리는 규칙 `maskStaff` 가 이 꼴을 가린다)
 */
export function unclaimedDeadlines(items: readonly UnclaimedItem[]): { date: string; title: string; note: string; hard?: true }[] {
  const groups = new Map<string, { it: UnclaimedItem; names: string[] }>()
  for (const it of items) {
    if (!UNCLAIMED_STATUS[it.status].open || !it.name || !it.deadline || it.dday == null || it.dday < 0 || it.dday > 60) continue
    if (isYouthEnroll(it)) continue
    if (it.status === 'evidence' && it.programId !== 'senior_continue') continue
    const k = `${it.programId}|${it.deadline}|${it.deadlineLabel}`
    const g = groups.get(k)
    if (g) {
      if (!g.names.includes(it.name)) g.names.push(it.name)
    } else groups.set(k, { it, names: [it.name] })
  }
  return [...groups.values()].map(({ it, names }) => ({
    date: it.deadline,
    title: `${it.programName} 검토 · ${it.deadlineLabel || '신청'} — ${names.length === 1 ? names[0] : `${names.length}명`}`,
    note: `${UNCLAIMED_STATUS[it.status].label} · 가능성 검토(지급 확정 아님)`,
    ...(it.status === 'check' || it.status === 'urgent' ? { hard: true as const } : {}),
  }))
}

/**
 * 업체 기록(명부 진단 결과 data)에 같이 싣는 요약 — 맞춤 추천 카드 · AI 도우미 자료가 읽는다(새 표 · 새 칸 없이 결과 JSON 안에).
 * 사람 줄만 센다(회사에 확인할 줄은 어느 업체에나 있어 세지 않는다) · 청년도약 참여신청은 뺀다(카드 앞줄이 이미 센다).
 * 싣는 것은 이름 · 지원금 · 상태 · 기한뿐(생년월일 · 입사일 0).
 */
export function unclaimedForRecord(items: readonly UnclaimedItem[]): { open: number; urgent: number; people: number; nearest: string; byStatus: Record<UnclaimedStatus, number>; items: { name: string; programId: string; status: UnclaimedStatus; deadline: string; deadlineLabel: string }[] } {
  const mine = items.filter((it) => !!it.name && !isYouthEnroll(it))
  const s = unclaimedSummary(mine)
  return {
    open: s.open,
    urgent: s.urgent,
    people: s.people,
    nearest: s.nearest,
    byStatus: s.byStatus,
    items: mine.filter((it) => UNCLAIMED_STATUS[it.status].open).slice(0, 30).map((it) => ({ name: it.name, programId: it.programId, status: it.status, deadline: it.deadline, deadlineLabel: it.deadlineLabel })),
  }
}

/** 저장된 요약 → 맞춤 추천 카드 한 줄(없거나 챙길 것이 없으면 '') — 금액을 말하지 않는다 · 붙인 뒤 지난 기한은 말하지 않는다 */
export function unclaimedCardLine(saved: unknown, today?: Date | string): string {
  const u = saved as { open?: unknown; urgent?: unknown; nearest?: unknown } | null | undefined
  if (!u || typeof u.open !== 'number' || u.open <= 0) return ''
  const t = today ? toYMD(today) : ''
  const nearest = typeof u.nearest === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(u.nearest) && (!t || u.nearest >= t) ? u.nearest : ''
  const urgent = nearest && typeof u.urgent === 'number' && u.urgent > 0 ? `임박 ${u.urgent}건 포함 ` : ''
  const near = nearest ? ` · 가장 가까운 기한 ${Number(nearest.slice(5, 7))}/${Number(nearest.slice(8, 10))}` : ''
  return `미청구 지원금 확인할 것 ${urgent}${u.open}건${near}`
}

/** 고객에게 물어볼 확인 질문 — 복사해서 보내는 글(보내지 않는다 · 금액을 적지 않는다). 지원금마다 한 묶음 · 해당 직원 이름을 한 줄에 */
export function unclaimedAskText(company: string, items: readonly UnclaimedItem[]): string {
  const open = items.filter((it) => UNCLAIMED_STATUS[it.status].open && it.asks.length)
  if (!open.length) return ''
  const groups = new Map<string, { names: string[]; asks: string[] }>()
  for (const it of open) {
    const g = groups.get(it.programName) ?? { names: [], asks: [] }
    if (it.name && !g.names.includes(it.name)) g.names.push(it.name)
    for (const a of it.asks) if (!g.asks.includes(a)) g.asks.push(a)
    groups.set(it.programName, g)
  }
  const lines: string[] = [`${company ? `${company} ` : ''}고용지원금 — 놓친 것이 없는지 확인하려고 몇 가지 여쭙니다.`, '']
  let n = 0
  for (const [name, g] of groups) {
    n += 1
    lines.push(`${n}. ${name}${g.names.length ? ` · ${g.names.join(', ')}` : ''}`)
    g.asks.forEach((a) => lines.push(`   - ${a}`))
  }
  lines.push('', '※ 대상인지는 확인한 뒤에 말씀드릴게요. 지급이 확정된 것은 아닙니다.')
  return lines.join('\n')
}
