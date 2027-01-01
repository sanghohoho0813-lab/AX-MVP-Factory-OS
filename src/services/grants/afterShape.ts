/**
 * D-1098 선정 · 실행된 뒤의 날짜 — 모양만(저장 · 일정 · 합치기가 같이 쓴다 · 다른 서비스를 들여오지 않는다).
 */
import { isGrantApp, type FundingAfter, type FundingApplication } from '../../types/clientOps'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const DAYS = ['agreeBy', 'agreedOn', 'ownBy', 'ownOn', 'endOn', 'reportBy', 'closedOn', 'repayFrom'] as const

/** 저장된 값 다듬기 — 적힌 것이 없으면 칸도 없다 */
export function normalizeAfter(value: unknown): { after?: FundingAfter } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const v = value as Record<string, unknown>
  const out: FundingAfter = {}
  for (const k of DAYS) if (typeof v[k] === 'string' && DAY.test(v[k] as string)) out[k] = v[k] as string
  if (v.ownNone === true) out.ownNone = true
  if (typeof v.loan === 'boolean') out.loan = v.loan
  return Object.keys(out).length ? { after: out } : {}
}

/**
 * 이름만으로 갚는 돈 — 융자 · 대출 · 보증 · 이차보전, 그리고 중진공 · 소상공인 자금의 정해진 이름.
 * '사업화자금 · 마케팅 자금' 처럼 그냥 '자금' 은 지원금 이름에도 흔하다(그때는 공고의 갈래 · 사람이 고른 것).
 */
const LOAN_NAME =
  /융자|대출|보증(?!\s*보험)|이차\s*보전|(?:중진공|소진공|진흥공단|기금)[^(]*자금|정책\s*자금|(?:운전|시설|혁신\s*창업\s*사업화|개발\s*기술\s*사업화|창업\s*(?:기반|기업)\s*지원|청년\s*전용\s*창업|신시장\s*진출\s*지원|글로벌화|신성장\s*기반|혁신\s*성장\s*(?:지원|촉진)?|제조\s*현장\s*스마트화|재도약\s*지원|재창업|재도전\s*특별|사업\s*전환|구조\s*개선\s*전용|(?:경영|일반\s*경영|긴급\s*경영)\s*안정|성장\s*(?:기반|촉진)|신용\s*취약(?:\s*소상공인)?|특별\s*경영\s*안정|스마트)\s*자금/
const GRANT_NAME = /지원\s*사업|바우처|패키지|보조|사관학교|공모|기술\s*개발|R\s*&\s*D|과제|프로그램|육성\s*사업|지원금|구축/i

/** 갚는 돈인가 — 고른 것이 먼저 · 공고로 만든 건은 그 갈래 · 손으로 적은 건은 이름. 모르면 null(사람이 고른다) */
export function isLoanApp(a: Pick<FundingApplication, 'noticeId' | 'docs' | 'fund' | 'programName' | 'after'>): boolean | null {
  if (typeof a.after?.loan === 'boolean') return a.after.loan
  if (a.fund) return true
  if (LOAN_NAME.test(a.programName)) return true
  if (isGrantApp(a) || GRANT_NAME.test(a.programName)) return false
  return null
}

export type AfterKey = 'agree' | 'own' | 'end' | 'report' | 'repay'

export interface AfterDate {
  key: AfterKey
  /** 적어 둔 날 */
  on: string
  /** 일정 · 오늘에 보일 이름 */
  word: string
  /** 놓치면 안 되는 날 */
  hard: boolean
}

/**
 * 앞으로 챙길 날 — 끝낸 걸음은 뺀다. 선정 · 승인된 건만(떨어졌거나 아직이면 0).
 * 사업이 끝나는 날은 '그날까지' 라 일정에만 · 결과보고 · 정산과 협약은 놓치면 돈을 돌려내거나 취소될 수 있어 굳은 기한이다.
 */
export function afterDates(a: Pick<FundingApplication, 'noticeId' | 'docs' | 'fund' | 'programName' | 'status' | 'after'>): AfterDate[] {
  const f = a.after
  if (!f || a.status !== 'selected' || f.closedOn) return []
  const loan = isLoanApp(a)
  const out: AfterDate[] = []
  if (loan !== true) {
    if (f.agreeBy && !f.agreedOn) out.push({ key: 'agree', on: f.agreeBy, word: '협약 마감', hard: true })
    if (f.ownBy && !f.ownOn && !f.ownNone) out.push({ key: 'own', on: f.ownBy, word: '회사 부담금 넣기', hard: true })
    if (f.endOn) out.push({ key: 'end', on: f.endOn, word: '사업기간 끝', hard: false })
    if (f.reportBy) out.push({ key: 'report', on: f.reportBy, word: '결과보고 · 정산', hard: true })
  }
  if (loan !== false && f.repayFrom) out.push({ key: 'repay', on: f.repayFrom, word: '원금 갚기 시작', hard: false })
  return out.sort((x, y) => x.on.localeCompare(y.on))
}

const gap = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/**
 * 아직 챙길 것이 남았나 — '지원사업 신청' 탭을 둘지(예전에는 성공보수를 걸고 입금까지 적으면 탭이 사라져 협약 · 결과보고 날을 적을 자리가 없어졌다).
 * 적은 날이 있으면 마칠 때까지(결과보고 날이 반년 넘게 지났으면 그만) · 안 적었으면 선정된 지 다섯 달 · 대출은 나온 지 두 달 동안.
 */
export function afterOpen(a: Pick<FundingApplication, 'noticeId' | 'docs' | 'fund' | 'programName' | 'status' | 'after' | 'resultAt' | 'executedAt'>, today: string): boolean {
  if (a.status !== 'selected' || a.after?.closedOn) return false
  const f = a.after
  const near = (d: string | null | undefined, n: number) => DAY.test(String(d ?? '').slice(0, 10)) && gap(String(d).slice(0, 10), today) <= n
  if (isLoanApp(a) === true) return f?.repayFrom ? f.repayFrom >= today : near(a.executedAt, 60)
  const last = [f?.agreeBy, f?.ownBy, f?.endOn, f?.reportBy].filter((d): d is string => !!d).sort().pop()
  return last ? gap(last, today) <= 180 : near(a.resultAt, 150)
}
