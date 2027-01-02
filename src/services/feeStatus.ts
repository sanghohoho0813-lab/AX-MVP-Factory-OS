/**
 * 수금 상태 (D-140) — 이 돈은 지금 어떤 상태인가. 미수금은 여기 한 곳에서만 정한다.
 *
 * 대표: "아직 지급조건이 오지 않은 돈을 못 받은 돈 · 미수금으로 잡지 않는다.
 *        정책자금 조달 조건이 아직 충족되지 않은 성공보수를 미수금으로 계산하면 안 된다."
 *
 *   입금 완료  receivedAt 이 있다(사람이 '입금 확인' 을 눌렀다)
 *   조건 대기  조건(정책자금 실행 · N원 이상 조달 · 프로젝트 완료 · 직접 조건)이 아직 — 받을 시점이 아니다. 날짜가 없어도 정상
 *   받을 예정  받기로 한 날이 앞날
 *   청구 가능  조건이 충족됐거나 · 계약 시 받는 돈 · 받기로 한 날이 오늘
 *   미수금    받기로 한 날이 지났는데 입금 전
 *   받을 날 미정  조건도 날짜도 없는 예전 항목 — 예전처럼 '못 받은 돈' 에는 들어가고 미수금은 아니다(D-139 까지와 같음)
 *
 * 예전 기록(조건 칸이 없음)은 날짜로만 판정한다 — D-139 까지와 결과가 같다(미수금이 새로 생기지 않는다).
 * 정책자금 조건은 **실제 입금(실행)액** 으로만 자동 판정한다. 선정 · 확정만으로는 충족으로 보지 않는다.
 */
import { termOf, everyOf } from './feeEvery'
import { feeRoot } from './feeParts'
import { refundedOf } from './feeRefund'
import { liveCash } from './leftClient'
import type { ClientOpsRecord, FeeConditionKind, FeeItem, FundingApplication } from '../types/clientOps'
import { FEE_CONDITION_LABEL, isGrantApp } from '../types/clientOps'
import { localDateOf } from '../lib/appClock'
import { depositsOf } from './grants/deposits'

export type FeeState = 'received' | 'waiting' | 'scheduled' | 'claimable' | 'overdue' | 'undated'

export const FEE_STATE_LABEL: Record<FeeState, string> = {
  received: '입금 완료',
  waiting: '조건 대기',
  scheduled: '받을 예정',
  claimable: '청구 가능',
  overdue: '미수금',
  undated: '받을 날 미정',
}

/** 날짜가 아니라 조건으로 받는 돈 */
export const CONDITIONAL_KINDS: FeeConditionKind[] = ['funding_executed', 'funding_50m', 'funding_100m', 'project_done', 'custom']

export function isConditional(fee: Pick<FeeItem, 'conditionKind'>): boolean {
  return !!fee.conditionKind && (CONDITIONAL_KINDS as string[]).includes(fee.conditionKind)
}

/** 업체의 정책자금 실제 조달(입금) — 사람이 적은 실행액만 */
export interface FundingFacts {
  /** 실제 입금된 금액 합계(원) */
  executedTotal: number
  /** 한 건이라도 실제 입금됐는가 */
  executedAny: boolean
  /** 들어온 날마다 한 줄 — '이 계약 뒤에 들어온 돈부터' 를 셀 때만 본다(날을 모르는 예전 입금은 on 이 '') */
  rows?: readonly { on: string; amount: number }[]
}

export const NO_FUNDING: FundingFacts = { executedTotal: 0, executedAny: false }

export function fundingFactsOf(apps: readonly (Pick<FundingApplication, 'executedAmount' | 'noticeId' | 'docs' | 'fund'> & Partial<Pick<FundingApplication, 'executedAt' | 'moreDeposits'>>)[] | undefined): FundingFacts {
  let total = 0
  const rows: { on: string; amount: number }[] = []
  for (const a of apps ?? []) {
    // D-211: 지원사업(공고로 만든 신청 건)의 지원금은 정책자금 조달이 아니다 — 그 건에 걸린 성공보수만 따로 충족된다(withApplyExecuted)
    if (isGrantApp(a)) continue
    if (typeof a.executedAmount === 'number' && Number.isFinite(a.executedAmount) && a.executedAmount > 0) {
      total += a.executedAmount
      rows.push(...depositsOf({ executedAmount: a.executedAmount, executedAt: a.executedAt ?? null, moreDeposits: a.moreDeposits }))
    }
  }
  return { executedTotal: total, executedAny: total > 0, rows }
}

/**
 * 정책자금 조건이 실제 조달 결과로 충족됐는가 (다른 조건은 null — 사람만 판정).
 * from = 이 돈을 걸어 둔 계약의 계약일(FeeItem.conditionFrom) — 있으면 그날부터 들어온 돈만 센다
 * (추가 계약의 성공보수가 지난 계약 때 들어온 자금 때문에 저장하자마자 '청구할 때' 로 뜨지 않게).
 */
export function autoConditionMet(kind: FeeConditionKind | '' | undefined, f: FundingFacts, from = ''): boolean | null {
  const total = from && f.rows ? f.rows.reduce((n, r) => (r.on && r.on >= from ? n + r.amount : n), 0) : f.executedTotal
  if (kind === 'funding_executed') return from && f.rows ? total > 0 : f.executedAny
  if (kind === 'funding_50m') return total >= 50_000_000
  if (kind === 'funding_100m') return total >= 100_000_000
  return null
}

/**
 * D-991 정책자금 조건이 실제 입금으로 저절로 채워진 날 — 입금한 날(executedAt) 차례로 더해 기준(한 건 · 5천만 · 1억)을 넘긴 건의 입금일.
 * 입금액을 적은 건 가운데 입금일을 모르는 것이 하나라도 있으면 '' (차례를 모른다 — 날을 지어내지 않는다) · 아직 못 넘었으면 '' · 정책자금 조건이 아니면 ''.
 * 지원사업(공고로 만든 신청 건)은 세지 않는다(fundingFactsOf 와 같은 규칙).
 */
export function autoMetOn(kind: FeeConditionKind | '' | undefined, apps: readonly Pick<FundingApplication, 'executedAmount' | 'executedAt' | 'moreDeposits' | 'noticeId' | 'docs' | 'fund'>[] | undefined, from = ''): string {
  const need = kind === 'funding_executed' ? 1 : kind === 'funding_50m' ? 50_000_000 : kind === 'funding_100m' ? 100_000_000 : 0
  if (!need) return ''
  // D-1065 나눠 들어온 건은 들어온 날마다 — 기준을 넘긴 그 입금의 날이 받을 때다
  const rows = (apps ?? []).filter((a) => !isGrantApp(a)).flatMap((a) => depositsOf(a)).filter((d) => !from || (d.on !== '' && d.on >= from))
  if (!rows.length || rows.some((d) => !d.on)) return ''
  const order = rows.map((d) => ({ amount: d.amount, day: d.on })).sort((a, b) => a.day.localeCompare(b.day))
  let total = 0
  for (const r of order) {
    total += r.amount
    if (total >= need) return r.day
  }
  return ''
}

/**
 * D-991 정책자금 입금액을 적어 이번에 새로 '받을 때' 가 된 돈 — 그 전에는 조건 대기였고 지금은 실제 입금으로 조건이 채워진 것(받은 돈 · 사람이 이미 채운 돈은 빼고).
 * 입금액을 적은 순간의 알림이 쓴다. 저장하는 값은 없다(충족은 늘 입금액으로 다시 센다).
 */
export function newFundingClaims(before: Pick<ClientOpsRecord, 'fees' | 'fundingApplications'>, after: Pick<ClientOpsRecord, 'fees' | 'fundingApplications'>): FeeItem[] {
  const f0 = fundingFactsOf(before.fundingApplications)
  const f1 = fundingFactsOf(after.fundingApplications)
  return (after.fees ?? []).filter((fee) => !fee.receivedAt && !fee.conditionMetAt && autoConditionMet(fee.conditionKind, f1, fee.conditionFrom) === true && autoConditionMet(fee.conditionKind, f0, fee.conditionFrom) !== true)
}

/** 조건이 충족됐는가 — 사람이 눌렀거나(conditionMetAt) · 정책자금 실제 조달이 기준을 넘었거나 */
export function conditionMet(fee: Pick<FeeItem, 'conditionKind' | 'conditionMetAt' | 'conditionFrom'>, f: FundingFacts = NO_FUNDING): boolean {
  if (!isConditional(fee)) return true
  if (fee.conditionMetAt) return true
  return autoConditionMet(fee.conditionKind, f, fee.conditionFrom) === true
}

export function feeStateOf(fee: FeeItem, today: string, f: FundingFacts = NO_FUNDING): FeeState {
  if (fee.receivedAt) return 'received'
  if (isConditional(fee) && !conditionMet(fee, f)) return 'waiting'
  const due = /^\d{4}-\d{2}-\d{2}$/.test(fee.dueDate) ? fee.dueDate : ''
  if (due) {
    if (due < today) return 'overdue'
    if (due > today) return 'scheduled'
    return 'claimable'
  }
  // 날짜 없음: 조건이 충족된 돈 · 계약 시 받는 돈은 지금 받을 돈. 아무것도 없는 예전 항목은 '받을 날 미정'
  if (isConditional(fee) || fee.conditionKind === 'on_contract') return 'claimable'
  return 'undated'
}

/** 조건 대기인가 — '못 받은 돈' 에서 빼는 규칙(매달 받는 돈의 아직 안 온 달은 isLaterMonth · 둘을 같이 보는 것이 notDueYet) */
export function isWaiting(fee: FeeItem, f: FundingFacts = NO_FUNDING): boolean {
  return !fee.receivedAt && isConditional(fee) && !conditionMet(fee, f)
}

/**
 * D-1019 매달 받는 돈(자문료 · 기장료) 가운데 아직 안 온 달 — 일을 하지도 않은 달이라 '못 받은 돈' 이 아니다.
 * (한 번에 나눠 받기로 한 돈은 예전 그대로 — 날이 앞이어도 아직 못 받은 계약금액이다.)
 */
export function isLaterMonth(fee: Pick<FeeItem, 'monthly' | 'receivedAt' | 'dueDate'>, today: string): boolean {
  return !!fee.monthly && !fee.receivedAt && fee.dueDate > today
}

/** 매달 받는 돈은 받는 날에서 며칠은 통장을 확인할 틈을 준다 — 그날 바로 업체마다 빨간 줄을 띄우지 않는다(수금 탭 · 한 번에 확인 창에는 그날부터) */
export const MONTHLY_GRACE_DAYS = 3
const dayGap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

/** 알림 · 문구를 만들지 않을 달 — 아직 안 왔거나 받는 날이 지난 지 며칠 안 된 매달 받는 돈. 석 달 · 반년 · 한 해에 한 번 받는 돈은 드물고 커서 다른 돈처럼 때맞춰 알린다 */
export function quietMonth(fee: Pick<FeeItem, 'monthly' | 'receivedAt' | 'dueDate'>, today: string): boolean {
  return !!fee.monthly && everyOf(fee.monthly) === 1 && !fee.receivedAt && !!fee.dueDate && dayGap(fee.dueDate, today) < MONTHLY_GRACE_DAYS
}

/** 같은 묶음에서 앞서 못 받은 달이 더 있으면 그 달 하나로 말한다(달마다 한 줄씩 쌓이지 않게) */
export function laterOfSameMonthly(fee: Pick<FeeItem, 'id' | 'monthly' | 'dueDate'>, fees: readonly FeeItem[]): boolean {
  return !!fee.monthly && fees.some((f) => f.monthly === fee.monthly && f.id !== fee.id && !f.receivedAt && f.dueDate !== '' && f.dueDate < fee.dueDate)
}

/** 매달 받는 돈이 여러 달 밀렸으면 같이(받는 날이 막 지난 달은 아직 밀린 것이 아니다) — '자문료 1월분 · 2월분' 60만원(newest = 그중 가장 늦은 달의 받는 날). 한 달이거나 한 번 받는 돈이면 그 줄 그대로 */
export function lateTogether(fee: Pick<FeeItem, 'id' | 'monthly' | 'label' | 'amount' | 'dueDate'>, fees: readonly FeeItem[], today: string): { label: string; amount: number | null; newest: string; /** 묶은 줄 수 */ count: number } {
  const late = fee.monthly ? fees.filter((f) => f.monthly === fee.monthly && !f.receivedAt && f.dueDate !== '' && f.dueDate <= today && !quietMonth(f, today)).sort((a, b) => a.dueDate.localeCompare(b.dueDate)) : []
  if (late.length < 2) return { label: fee.label, amount: fee.amount, newest: fee.dueDate, count: 1 }
  const month = termOf
  const label = late.length <= 3 ? [late[0].label, ...late.slice(1).map((f) => month(f.label))].join(' · ') : `${late[0].label} ~ ${month(late[late.length - 1].label)} ${late.length}번`
  return { label, amount: late.reduce((s, f) => s + (f.amount ?? 0), 0) || null, newest: late[late.length - 1].dueDate, count: late.length }
}

/** '못 받은 돈' 에서 뺄 것 — 조건 대기 · 매달 받는 돈의 아직 안 온 달 */
export function notDueYet(fee: FeeItem, f: FundingFacts, today: string): boolean {
  return isWaiting(fee, f) || isLaterMonth(fee, today)
}

/**
 * D-985 업무를 끝냈는데 그 끝을 조건으로 걸어 둔 돈이 아직 '조건 대기' — 받을 때인지 사람에게 물을 것.
 * 저절로 '충족' 으로 바꾸지 않는다(프로젝트가 끝났는지 · 고객이 받아들였는지는 사람이 안다). 묻는 곳은 확인함 · 수금 탭 한 줄 · 업무를 끝낸 순간의 알림.
 *  - 그 업무에 걸린 돈(serviceKey 있음): 그 업무가 '완료' 면 — 프로젝트 완료 · 직접 적은 조건 둘 다
 *  - 계약 전체에 걸린 돈(serviceKey 없음 — 계약 완료 창의 '잔금 · 프로젝트 완료 후'): 프로젝트 완료 조건만 ·
 *    완료한 업무가 하나 이상이고 진행 중 · 고객 회신 대기 · 보류인 업무가 하나도 없을 때
 *  - 정책자금 조건: 신청 건을 적어 두었으면 묻지 않는다(그 건에 입금액을 적으면 저절로 · D-1032 가 때마다 묻는다).
 *    신청 건 없이 업무만 끝냈으면 아무도 묻지 않아 끝까지 '조건 대기' 였다 — 그 업무(업무를 안 골랐으면 정책자금 업무 · 직접 만든 업무뿐이면 그 일 전부)를 끝냈을 때 묻는다
 *  - 지원사업 신청 건의 성공보수(협약 · 입금 뒤 — 신청 건이 따로 챙긴다)는 묻지 않는다
 * at = 그 조건을 채운 업무가 끝난 가장 늦은 날(YYYY-MM-DD · 예전 기록이라 모르면 '') — 다시 열었다 끝내면 새로 묻는 열쇠.
 */
export interface DoneClaim {
  fee: FeeItem
  /** 끝낸 업무(이 돈의 조건을 채운 것) */
  done: string[]
  at: string
}

/** 끝낸 업무를 읽는 한 곳 — 이번 계약 안에서 끝낸 업무 · 끝낸 날(받을 돈 묻기 · 세금계산서가 같이 쓴다) */
function doneReader(record: DoneSource) {
  // 끝낸 날은 이 기기 날짜로(완료 시각은 UTC — 한국 오전 9시 전에 끝내면 하루 이르게 읽힌다 · D-120)
  const dayOf = (k: string) => {
    const d = localDateOf(record.services[k]?.completedAt ?? null)
    return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''
  }
  // 이번 계약이 시작한 날(기간 시작 · 없으면 계약일) — 그 전에 끝낸 업무(예전 계약의 일)로 새 잔금을 묻지 않는다. 계약일을 모르면 가리지 않는다
  const from = [record.contract?.termFrom, record.contract?.signedAt].find((x) => !!x && /^\d{4}-\d{2}-\d{2}$/.test(x)) ?? ''
  const doneThisTerm = (k: string) => record.services[k]?.status === 'done' && (!from || (dayOf(k) !== '' && dayOf(k) >= from))
  const entries = Object.entries(record.services ?? {}).filter(([, v]) => !!v)
  return {
    doneThisTerm,
    doneKeys: entries.filter(([k]) => doneThisTerm(k)).map(([k]) => k),
    open: entries.some(([, v]) => v.status === 'in_progress' || v.status === 'waiting_client' || v.status === 'on_hold'),
    lastDay: (keys: readonly string[]) => keys.map(dayOf).filter(Boolean).sort().pop() ?? '',
  }
}

type DoneSource = Pick<ClientOpsRecord, 'services'> & { contract?: Pick<ClientOpsRecord['contract'], 'signedAt' | 'termFrom'> }

/** D-1029 이 돈이 걸린 일을 마친 날 — 그 업무(업무를 안 고른 '프로젝트 완료 후' 돈은 계약의 일 전부)를 이번 계약 안에서 끝냈을 때만. 아니면 '' */
export function workDoneOn(record: DoneSource, fee: Pick<FeeItem, 'serviceKey' | 'conditionKind'>): string {
  const r = doneReader(record)
  if (fee.serviceKey) return r.doneThisTerm(fee.serviceKey) ? r.lastDay([fee.serviceKey]) : ''
  return fee.conditionKind === 'project_done' && r.doneKeys.length > 0 && !r.open ? r.lastDay(r.doneKeys) : ''
}

export function doneClaimsOf(record: Pick<ClientOpsRecord, 'fees' | 'services' | 'fundingApplications'> & { contract?: Pick<ClientOpsRecord['contract'], 'signedAt' | 'termFrom'> }): DoneClaim[] {
  const f = fundingFactsOf(record.fundingApplications)
  const appFees = new Set((record.fundingApplications ?? []).map((a) => a.successFeeId).filter((x): x is string => !!x))
  const { doneThisTerm, doneKeys, open, lastDay } = doneReader(record)
  /**
   * 손으로 적은 정책자금 신청 건 — 있으면 그 건의 결과 · 입금으로 본다(지원사업 공고 건은 정책자금이 아니다).
   * 안 하기로 한 건 · 마감도 안 적은 '지켜보는 중' 은 아무도 때맞춰 묻지 않으니 세지 않는다. 떨어진 건은 결과를 아는 것이라 다시 묻지 않는다.
   */
  const handApps = (record.fundingApplications ?? []).some((a) => !isGrantApp(a) && a.status !== 'given_up' && !(!a.fund && (a.status === 'watching' || a.status === 'preparing') && !a.applyDueDate))
  const out: DoneClaim[] = []
  for (const fee of record.fees ?? []) {
    if (fee.receivedAt || appFees.has(feeRoot(fee)) || !isConditional(fee) || conditionMet(fee, f)) continue
    if (fee.conditionKind === 'funding_executed' || fee.conditionKind === 'funding_50m' || fee.conditionKind === 'funding_100m') {
      if (handApps) continue
      // 업무를 안 고른 돈은 정책자금 업무만 본다 — 벤처인증을 끝냈다고 정책자금이 들어온 것은 아니다(이름을 직접 지은 업무만 맡은 계약이면 그 일을 다 끝냈을 때)
      const own = doneKeys.length > 0 && !open && doneKeys.every((k) => k.startsWith('custom_')) && !doneThisTerm('policyFund') ? doneKeys : ['policyFund']
      const done = (fee.serviceKey ? [fee.serviceKey] : own).filter(doneThisTerm)
      if (done.length) out.push({ fee, done, at: lastDay(done) })
    } else if (fee.serviceKey) {
      if (fee.conditionKind !== 'project_done' && fee.conditionKind !== 'custom') continue
      if (!doneThisTerm(fee.serviceKey)) continue
      out.push({ fee, done: [fee.serviceKey], at: lastDay([fee.serviceKey]) })
    } else {
      if (fee.conditionKind !== 'project_done' || doneKeys.length === 0 || open) continue
      out.push({ fee, done: doneKeys, at: lastDay(doneKeys) })
    }
  }
  return out
}

/** 바꾸기 전 · 뒤를 견줘 새로 받을 때가 된 것 같은 돈 — 업무 상태를 바꾸는 곳마다 같은 함수로 알린다(알리기만 · 바꾸지 않는다) */
export function newDoneClaims(before: Parameters<typeof doneClaimsOf>[0], after: Parameters<typeof doneClaimsOf>[0]): DoneClaim[] {
  const had = new Set(doneClaimsOf(before).map((c) => c.fee.id))
  return doneClaimsOf(after).filter((c) => !had.has(c.fee.id))
}

/** 알림 한 줄 — '잔금 10,000,000원 외 1건, 받을 때인지 확인해 주세요' (없으면 '') */
export function doneClaimText(claims: readonly DoneClaim[]): string {
  if (claims.length === 0) return ''
  const f = claims[0].fee
  const what = `${f.label || '대금'}${typeof f.amount === 'number' && f.amount > 0 ? ` ${f.amount.toLocaleString('ko-KR')}원` : ''}`
  return `${what}${claims.length > 1 ? ` 외 ${claims.length - 1}건` : ''}, 받을 때인지 확인해 주세요`
}

/** D-991 입금액을 적어 받을 때가 된 돈 한 줄 — '성공보수 5,000,000원 외 1건 — 받을 때가 됐어요. 청구 문구는 오늘 보낼 안내에' */
export function fundingClaimText(fees: readonly FeeItem[]): string {
  if (fees.length === 0) return ''
  const f = fees[0]
  const what = `${f.label || '대금'}${typeof f.amount === 'number' && f.amount > 0 ? ` ${f.amount.toLocaleString('ko-KR')}원` : ''}`
  return `${what}${fees.length > 1 ? ` 외 ${fees.length - 1}건` : ''} — 받을 때가 됐어요. 청구 문구는 오늘 '보낼 안내' 에`
}

/** 화면 한 줄 — '정책자금 1억원 이상 조달 시' · '10월 15일' · '계약 시' */
export function conditionText(fee: Pick<FeeItem, 'conditionKind' | 'conditionText' | 'dueDate'>): string {
  const k = fee.conditionKind
  if (k === 'custom') return fee.conditionText?.trim() || '직접 적은 조건'
  if (k && k !== 'date') return FEE_CONDITION_LABEL[k]
  if (fee.dueDate) return `${Number(fee.dueDate.slice(5, 7))}월 ${Number(fee.dueDate.slice(8))}일`
  return ''
}

export interface MoneyPlan {
  /** 계약금액 — 계약의 현금 금액과 수금 항목 합계 중 큰 쪽 */
  contract: number
  /** 수금 항목 합계 */
  planned: number
  /** 계약금액 중 아직 수금 항목으로 안 나눈 돈(음수면 항목이 더 많다) */
  unplanned: number
  /** 받은 돈 — 돌려준 돈은 뺀다 */
  received: number
  /** D-1050 고객에게 돌려준 돈 */
  refunded: number
  /** 지금 받을 돈 = 청구 가능 + 미수금 */
  now: number
  overdue: number
  /** 조건부 · 예정 = 조건 대기 + 받을 예정 + 받을 날 미정 */
  later: number
  waiting: number
  scheduled: number
  undated: number
  /** 영업자 수수료 합계 */
  agent: number
  /** 금액을 안 적은 항목 */
  unknownCount: number
  byState: Record<FeeState, number>
}

/** 한 업체의 돈 — 계약 · 받은 돈 · 지금 받을 돈 · 조건부 예정 (청구액 기준) */
export function moneyPlanOf(record: Pick<ClientOpsRecord, 'status' | 'fees' | 'contract' | 'fundingApplications'> & Partial<Pick<ClientOpsRecord, 'sales'>>, today: string): MoneyPlan {
  const f = fundingFactsOf(record.fundingApplications)
  const byState: Record<FeeState, number> = { received: 0, waiting: 0, scheduled: 0, claimable: 0, overdue: 0, undated: 0 }
  let planned = 0
  let agent = 0
  let refunded = 0
  let unknownCount = 0
  for (const fee of record.fees) {
    // feeMath 를 부르지 않는다(feeMath 가 이 파일을 쓰므로 — 서로 부르지 않게)
    const gross = typeof fee.amount === 'number' && Number.isFinite(fee.amount) ? fee.amount : null
    agent += typeof fee.agentFee === 'number' && Number.isFinite(fee.agentFee) && fee.agentFee > 0 ? fee.agentFee : 0
    if (gross === null) {
      unknownCount += 1
      continue
    }
    planned += gross
    byState[feeStateOf(fee, today, f)] += gross - refundedOf(fee)
    refunded += refundedOf(fee)
  }
  // 계약금액이 수금 항목보다 작으면(나중에 성공보수를 더 적은 예전 기록) 큰 쪽 — 받을 돈을 계약보다 작게 보이지 않게
  const contract = Math.max(liveCash(record), planned)
  return {
    contract,
    planned,
    unplanned: contract - planned,
    received: byState.received,
    refunded,
    now: byState.claimable + byState.overdue,
    overdue: byState.overdue,
    later: byState.waiting + byState.scheduled + byState.undated,
    waiting: byState.waiting,
    scheduled: byState.scheduled,
    undated: byState.undated,
    agent,
    unknownCount,
    byState,
  }
}
