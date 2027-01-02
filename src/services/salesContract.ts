/**
 * 계약 완료 한 번에 (D-122) — 영업에서 '계약 완료' 를 누르면 계약 · 수금 · 영업자 · 업무까지 이어진다. 순수 함수.
 *
 * 예전에는 '계약 완료로' 가 수금 항목을 받을 날 · 영업자 없이 만들었고(달력 · 오늘 · 정산에 안 뜸),
 * 계약 카드(방식 · 현금 금액 · 보험)는 빈 채로, 업무는 하나도 시작되지 않았다. 게다가 보드 · 업체 상세에서
 * 계약 완료로 옮기면 수금 항목조차 생기지 않았다.
 *
 * 그래서 어디서 계약 완료를 누르든 같은 확인 시트(ContractCloseSheet)가 뜨고, 이미 아는 것으로 채워 둔다.
 *   - 계약일 = 오늘 · 받을 날 = 계약일 + 7일
 *   - 수금 항목 = 제안 상품마다(없으면 예상 수임료 한 줄)
 *   - 영업자 = 소개한 사람(sales.referrer) · 수수료율 = 그 사람과 예전에 쓴 율
 *   - 계약 방식 = 계약 경로(현금 → 현금 · 법인보험 → 보험 · 종합 → 현금 + 보험) · 현금 금액 = 합계
 *   - 보험 = 제안의 월납(만원 → 원)
 *   - 시작할 업무 = 상품 이름으로 짐작(법인설립 · 업종 · 특허 · 벤처 · AX · 정책자금)
 * 사람이 확인하고 누른다 — 짐작은 짐작일 뿐 저절로 저장하지 않는다.
 */

import { bareFeeLabel, familyAmount, feeFamily } from './feeParts'
import { withoutPayer } from './payerNote'
import type { ClientOpsRecord, ContractKind, ContractStart, FeeItem, InsurancePolicy, SalesOfferLine, SalesPath, SalesProposal, ServiceKey, ServiceState } from '../types/clientOps'
import { contractStageOf, isCustomServiceKey } from '../types/clientOps'
import { SERVICES, builtinServicesHidden, serviceCallName } from '../content/clientOpsCatalog'
import { localDateOf } from '../lib/appClock'
import { withActivity } from './clientOpsActivity'
import { withContract, withService } from './clientOpsService'
import { openStart } from './contractStart'
import { withSalesStage } from './salesPipeline'
import { leftAs, liveCash } from './leftClient'
import { addDaysLocal } from './clientOpsNextAction'
import { endAfterYears } from './contractRenewal'
import { contractWorks, halfLines, isHalfTerm, workNameKey, type ContractWork } from './contractWork'
import { PITCH_START_NEXT } from './pitchState'
import { promiseDates, type WorkPromise } from './workPromise'
import { withOrders, type WorkOrder } from './workSteps'
import { withYearPromise } from './offerYear'
import { EVERY_WORD, everyMark, everyOf, termGuess, everyOfLine } from './feeEvery'
import { countUntil, defaultCount, maxCount, monthlyName, monthlySeries, newMonthlyId, nextFirst, withMonthly, type MonthlyDraft } from './monthlyFee'

export interface ContractCloseLine {
  label: string
  /** 원 */
  amount: number | null
  /** D-1013 맡은 일을 마치면 받을 돈(잔금) — 받을 날 대신 '마치면' 조건으로 */
  onDone?: boolean
  /** D-1013 그 잔금이 걸린 일 이름(works 의 name) */
  work?: string
  /** D-1064 정책자금이 실제로 들어온 뒤 받을 돈(성공보수) — 고르지 않았으면 이름을 보고 정한다(isFundedLine) */
  funded?: boolean
  /** D-1019 매달 받는 돈 — amount 는 한 달 금액. id 는 창을 열 때 정한 묶음 열쇠 · day 는 받는 날(31 = 말일 · 아직 안 골랐으면 null) · first 는 석 달 · 반년 · 해마다 받을 때 처음 받는 달(YYYY-MM — 안 골랐으면 계약 뒤 첫 받는 날) */
  monthly?: { id: string; day: number | null; first?: string }
  /** D-1119 '원하시면' 을 켜서 들어온 줄 — 그 일의 이름(줄 이름 · 금액을 고쳐도 그대로) */
  opt?: string
}

/** D-1119 제안서의 '원하시면 더 해 드릴 일' 하나 */
export interface ContractOption {
  name: string
  scope: string
  /** 만원 */
  fee: number | null
  monthly?: true
  every?: 3 | 6 | 12
  on: boolean
}

/** 때마다 받는 줄 — 간격은 묶음 열쇠에 적힌다 */
const everyLine = (l: Pick<SalesOfferLine, 'monthly' | 'every'>, day: number | null): Pick<ContractCloseLine, 'monthly'> => {
  const every = everyOfLine(l)
  return every ? { monthly: { id: newMonthlyId(every), day } } : {}
}

/** '성공보수' 줄인가 — 이 줄에만 '자금이 들어온 뒤 받아요' 를 고를 수 있다 */
export const isSuccessLine = (l: Pick<ContractCloseLine, 'label'>): boolean => /성공\s*(?:보수|수수료)/.test(l.label)
/** 지원사업 · 지원금의 성공보수인가 — 정책자금 실제 입금액으로는 셀 수 없다(그 돈은 공고 신청 건에 적는다) → 사람이 [조건 충족됨] 을 누르는 조건으로 */
export const isGrantLine = (l: Pick<ContractCloseLine, 'label'>): boolean => isSuccessLine(l) && /지원\s*사업|지원금|바우처/.test(l.label) && !/자금|대출|융자/.test(l.label)
/** 자금이 들어온 뒤에 받을 줄인가 — 이름에 '정책자금 성공보수' 처럼 자금이 적혀 있으면 처음부터 */
export const isFundedLine = (l: Pick<ContractCloseLine, 'label' | 'funded' | 'onDone' | 'monthly'>): boolean => !l.onDone && !l.monthly && isSuccessLine(l) && (l.funded ?? /자금|대출|융자/.test(l.label))

export interface ContractCloseDraft {
  signedAt: string
  /** 받을 날(첫 수금) */
  dueDate: string
  kind: ContractKind | ''
  lines: ContractCloseLine[]
  agentName: string
  /** 영업자 수수료율(%) — 비우면 수수료 없음 */
  agentRatePct: number | null
  /** 월납 보험료(원) — 제안의 월납에서 */
  monthlyPremium: number | null
  /** 시작할 업무 */
  services: ServiceKey[]
  /** D-213: 이미 계약한 상품이라 이번 추가 계약에서 뺀 것(같은 돈이 두 번 잡히지 않게) */
  skipped?: string[]
  /** D-684 계약 기간(년) — 고르면 계약일부터 그만큼 뒤 하루 전이 끝나는 날. 0 · 없음 = 정하지 않음(있던 끝나는 날 그대로) */
  termYears?: number
  /** D-1019 창을 연 때 적혀 있던 끝나는 날 — 기간을 안 고르면 매달 받는 돈을 이 날까지 */
  endsAt?: string
  /** D-1119 제안서에 '원하시면' 으로 적은 일 — 고객이 하겠다고 한 것만 켠다(켜면 받을 돈 · 시작할 업무에 들어간다) */
  options?: ContractOption[]
  /** D-1012 제안서에서 채웠을 때 알려 줄 것 — 뺀 항목 · 나눠 받기로 한 조건 · 추가 계약 */
  notes?: string[]
  /** D-1113 제안서에 적은 '앞으로 1년' 가운데 아직 안 지난 날 수 — 안내는 yearNote(매달 줄을 빼면 글이 바뀐다) */
  yearDays?: number
  /** D-1119 매달 받는 일이 '원하시면' 에만 있다 — 켰을 때만 그 안내를 보인다 */
  yearIfOpt?: true
  /** D-1012 추가 계약이면 받을 날을 세는 첫날(오늘) — 처음 계약일에서 세면 지난 날이 된다 */
  dueFrom?: string
  /**
   * D-1013 제안한 일 → 업무 항목(기본 업무 여섯 가지를 쓰지 않는 계정 · 제안서 한 장으로 제안한 업체만). 없으면 예전 그대로.
   * 새 이름은 저장할 때 내 업무 항목에 만들고(customServiceService.ensureWorkItems) 그 열쇠를 채워 넘긴다.
   */
  works?: ContractWork[]
  /** D-1013 이미 계약한 업체의 추가 계약인가(창을 연 때) — 다시 눌러 저장해도 알림 말이 바뀌지 않게 */
  more?: boolean
  /** D-1013 계약할 때 절반 · 마칠 때 절반으로 나눠 둔 상태인가 · 나누기 전 줄(그 뒤 줄을 고쳤으면 없음) */
  half?: boolean
  whole?: ContractCloseLine[]
  /** D-1126 업무마다 언제쯤 끝날지(적은 그대로 — '약 6주') · 열쇠는 workNameKey. 없으면 제안서에 적은 것 */
  spans?: Record<string, string>
  /** D-1056 시작할 업무에 같이 넣을 '하는 순서'(지난번 다른 고객에게 하던 것) — 적어 둔 것이 있는 업무는 그대로 */
  orders?: WorkOrder[]
}

/**
 * 이 계약의 자금 성공보수는 언제부터 들어온 돈을 세나 — 계약일.
 * 추가 계약은 계약일 칸에 처음 계약한 날이 그대로 있으므로(고치지 않았으면) 오늘부터 — 예전 계약 때 들어온 자금으로 청구하지 않게.
 */
export const fundedFrom = (d: Pick<ContractCloseDraft, 'signedAt' | 'more'>, signedWas: string | undefined, today: string): string => (d.more && d.signedAt === (signedWas ?? '') && d.signedAt < today ? today : /^\d{4}-\d{2}-\d{2}$/.test(d.signedAt) ? d.signedAt : '')

/** 고른 상품 한 줄 — 금액은 만원 */
export interface ContractCloseProduct {
  name: string
  fee: number
  monthly?: true
  every?: 3 | 6 | 12
}

const baseLabel = (v: string) => bareFeeLabel(v).replace(/\s*\(\d+\)$/, '').trim()
/** D-1013 절반씩 나눠 넣은 줄('벤처인증 계약금' · '벤처인증 잔금')도 그 상품으로 읽는다 */
const feeProduct = (v: string) => monthlyName(baseLabel(v)).replace(/\s+(?:계약금|잔금)$/, '').trim()

/**
 * D-213: 이 업체가 이미 계약한 상품 이름 — 수금 항목 이름 · 계약 완료로 저장된 제안(지금 · 지난) 상품.
 * 계약 고객의 '추가 계약' 에서 이 상품들은 다시 넣지 않는다(예전에는 처음 계약한 상품이 미리 골라져 있어 같은 돈이 두 번 잡혔다).
 */
export function contractedNamesOf(record: ClientOpsRecord): Set<string> {
  const out = new Set<string>()
  for (const f of record.fees) {
    out.add(baseLabel(f.label))
    if (feeProduct(f.label)) out.add(feeProduct(f.label))
  }
  const s = record.sales
  if (s?.proposal?.status === '계약 완료') for (const n of s.proposal.packages) out.add(n)
  for (const p of s?.pastProposals ?? []) if (p.status === '계약 완료') for (const n of p.packages) out.add(n)
  return out
}

/** 계약 경로 → 계약 방식 */
export const PATH_TO_KIND: Record<SalesPath, ContractKind> = { cash: 'cash', insurance: 'insurance', total: 'mixed', step: 'cash' }

/** 상품 이름 낱말 → 업무 (기본 6가지만 — 직접 만든 업무는 사람이 고른다) */
const SERVICE_WORDS: [ServiceKey, RegExp][] = [
  ['incorporation', /법인\s*설립|법인\s*전환/],
  ['businessScope', /업종|목적\s*사항|정관/],
  ['patent', /특허|상표|지식\s*재산|디자인\s*등록/],
  ['venture', /벤처|이노비즈|메인비즈/],
  ['ax', /\bAX\b|자동화|AI|인공지능|홈페이지|앱|MVP/i],
  ['policyFund', /정책\s*자금|지원\s*금|지원\s*사업|보증|R&D|바우처/],
]

export function servicesForProducts(names: string[], visible: readonly { key: ServiceKey; label: string }[] = SERVICES): ServiceKey[] {
  const out: ServiceKey[] = []
  const shown = new Set(visible.map((s) => s.key))
  // D-188: 팀장 화면처럼 기본 6종을 숨긴 곳에서는 숨긴 항목을 고르지 않는다
  for (const [key, re] of SERVICE_WORDS) if (shown.has(key) && names.some((n) => re.test(n))) out.push(key)
  // D-188: 상품표에서 만든 업무 항목(상품 이름에서 '패키지' 만 뗀 이름)은 이름이 같으면 그 항목으로
  const bare = (v: string) => v.replace(/\s*패키지$/, '').replace(/\s+/g, '')
  for (const s of visible) {
    if (out.includes(s.key) || !isCustomServiceKey(s.key)) continue
    if (names.some((n) => bare(n) === bare(s.label))) out.push(s.key)
  }
  return out
}

/** 이 사람과 예전에 쓴 수수료율(%) — 금액 · 수수료가 둘 다 있는 항목들의 가운데 값. 없으면 null */
export function agentRateOf(records: ClientOpsRecord[], agentName: string): number | null {
  const name = agentName.trim()
  if (!name) return null
  const rates = records
    .flatMap((r) => r.fees)
    .filter((f) => f.agentName.trim() === name && (f.amount ?? 0) > 0 && (f.agentFee ?? 0) > 0)
    .map((f) => ((f.agentFee as number) / (f.amount as number)) * 100)
    .sort((a, b) => a - b)
  if (rates.length === 0) return null
  const mid = rates[Math.floor(rates.length / 2)]
  return Math.round(mid * 10) / 10
}

/**
 * D-1023 계약 창 · 수금 계획의 영업자(수수료 받는 분) 칸에 미리 채울 이름 — 내가 적은 '소개한 사람'.
 * 신청한 분이 신청 화면에 직접 적은 '소개해 주신 분' 은 고객이라 채우지 않는다(예전에 수수료를 준 이름이면 그대로).
 */
export function agentNameGuess(record: ClientOpsRecord, records: ClientOpsRecord[] = [record]): string {
  const typed = (record.sales?.referrer ?? '').trim()
  return typed && record.sales?.referSaid === typed && agentRateOf(records, typed) === null ? '' : typed
}

/**
 * D-1012 계약 중인 업체에 새로 만든 제안서 한 장이 있나 — 있으면 이번 계약은 새 계약이다
 * (저장하면 그 제안도 '계약 완료' 가 되어 두 번 눌러도 다시 새 계약이 되지 않는다).
 * 계약을 되돌려 '계약 전' 이 된 업체는 아니다 — 그때 넣은 받을 돈이 남아 있어 같은 줄을 또 넣으면 두 번 잡힌다. 상품표로 만든 제안(대표 · 팀장)은 예전 그대로.
 */
export function hasNewOffer(record: Pick<ClientOpsRecord, 'sales' | 'status'>): boolean {
  const s = record.sales
  return !!s?.proposal?.lines?.length && s.proposal.status !== '계약 완료' && contractStageOf(record.status) !== 'pre' && (s.pastProposals ?? []).some((p) => p.status === '계약 완료')
}

/** 확인 시트에 채워 둘 값 */
export function contractCloseDraft(
  record: ClientOpsRecord,
  opts: { today: string; products?: ContractCloseProduct[]; records?: ClientOpsRecord[] },
): ContractCloseDraft {
  const s = record.sales
  // D-213: 이미 계약 고객이면 계약한 상품은 빼고(추가 계약만)
  const already = contractStageOf(record.status) !== 'pre' ? contractedNamesOf(record) : new Set<string>()
  // D-1012 제안서 한 장으로 제안한 업체면 그 항목 · 금액 그대로(계약까지 끝난 제안은 지난 것)
  const written = opts.products || s?.proposal?.status === '계약 완료' ? [] : (s?.proposal?.lines ?? [])
  // D-1119 원하시면 더 하는 일은 고객이 하겠다고 한 것만 — 창에서 켠다
  const offered = written.filter((l) => !l.opt)
  // 계약을 끝낸 뒤 새로 만든 제안서면 같은 이름이라도 새 계약이다(고객이 받은 종이의 항목 · 합계와 같게). 그런 적이 없으면 이미 받을 돈에 있는 이름은 뺀다
  const again = offered.length > 0 && hasNewOffer(record)
  const taken = (name: string) => !again && already.has(name)
  const picked = opts.products ?? offered.map((l) => ({ name: l.name, fee: l.fee ?? 0, ...everyMark(everyOfLine(l)) }))
  const products = picked.filter((p) => !taken(p.name))
  const skipped = picked.filter((p) => taken(p.name)).map((p) => p.name)
  const lines: ContractCloseLine[] =
    picked.length > 0 && (opts.products || products.length > 0)
      ? products.map((p) => ({ label: p.name, amount: p.fee > 0 ? p.fee * 10_000 : null, ...everyLine(p, null) }))
      : s?.expectedFee && offered.length === 0
        ? [{ label: '계약금', amount: s.expectedFee }]
        : [{ label: '계약금', amount: null }]
  // D-1023 소개 주소 · 신청 화면에 적힌 '소개해 주신 분' 은 고객이다 — 영업자(수수료 받는 분)로 미리 채우지 않는다(예전에 수수료를 준 이름이면 그대로)
  const agentName = agentNameGuess(record, opts.records)
  const monthly = s?.proposal?.monthly
  const kindFromPath = s?.path ? PATH_TO_KIND[s.path] : ''
  const kind: ContractKind | '' = record.contract.kind || kindFromPath || (monthly ? 'mixed' : '')
  const names = [...products.map((p) => p.name), ...(already.size ? [] : [...(s?.proposal?.packages ?? []), ...(s?.interests ?? [])])]
  const terms = offered.length ? (s?.proposal?.terms ?? '') : ''
  // D-1013 종이에 적은 조건이 '계약할 때 절반 · 마칠 때 절반' 이면 그대로 나눠 둔다
  const half = isHalfTerm(terms) && lines.some((l) => !l.monthly && (l.amount ?? 0) > 0)
  // D-1013 계약할 일 → 업무 항목 — 기본 업무 여섯 가지를 쓰는 화면(대표)의 상품표 제안은 예전 그대로
  const workItems = offered.length ? offered.filter((l) => !taken(l.name)) : products.length ? products.map((p) => ({ name: p.name })) : already.size ? [] : (s?.proposal?.packages ?? []).map((name) => ({ name }))
  const works = offered.length || builtinServicesHidden() ? contractWorks(record, workItems, { again }) : undefined
  const pre = contractStageOf(record.status) === 'pre'
  const signedBefore = offered.length && !pre && record.contract.signedAt && record.contract.signedAt < opts.today ? record.contract.signedAt : ''
  // 계약을 되돌린 업체 — 그때 넣은 받을 돈은 남아 있다(이름 · 금액이 같은 것만 저절로 건너뛴다)
  const leftMonthly = pre ? monthlySeries(record, opts.today).filter((s) => s.next) : []
  const left = pre ? [...record.fees.filter((f) => withoutPayer(f.note) === '계약 완료에서'), ...leftMonthly.map((s) => ({ label: `${s.name} ${EVERY_WORD[s.every]}`, amount: s.amount }))] : []
  // D-1013 다시 시작할 일에 지난번 잔금이 걸려 있으면 — 다시 시작하는 순간 '받을 때가 됐나요?' 가 새 일이 끝날 때까지 안 뜬다
  const waiting = (works ?? []).filter((w) => w.state === 'done' && w.key).flatMap((w) => record.fees.filter((f) => f.serviceKey === w.key && f.conditionKind === 'project_done' && !f.conditionMetAt && !f.receivedAt))
  const feeWords = (list: readonly Pick<FeeItem, 'label' | 'amount'>[]) => list.map((f) => `${f.label}${f.amount ? ` ${f.amount.toLocaleString('ko-KR')}원` : ''}`).join(' · ')
  // D-1113 매달 받는 일로 제안한 것만 '챙겨 드립니다' 라고 적혀 나갔다
  const days = written.some((l) => l.monthly) ? (s?.proposal?.year ?? []).filter((y) => y.on >= opts.today.slice(0, y.on.length) && /^\d/.test(y.on)).length : 0
  const options: ContractOption[] = written.filter((l) => l.opt && !taken(l.name)).map((l) => ({ name: l.name, scope: l.scope, fee: l.fee, ...everyMark(everyOfLine(l)), on: false }))
  const notes = offered.length
    ? [
        signedBefore ? `추가 계약이에요 — 계약일은 처음 계약한 날(${signedBefore}) 그대로 두었고, 받을 돈은 있던 것에 더해져요.` : '',
        waiting.length ? `지난번에 아직 안 받은 잔금이 있어요 — ${feeWords(waiting)}. 수금 탭에서 받을 때가 됐는지 먼저 확인하세요.` : '',
        skipped.length ? `이미 받을 돈에 있어 뺐어요 — ${skipped.join(' · ')}` : '',
        terms ? `제안서 비용 조건 — ${terms}${half ? '. 그대로 계약금 · 잔금으로 나눠 두었어요.' : /절반|나눠|나누|분할|잔금|중도금/.test(terms) ? '. 받을 날이 다른 돈은 줄을 나누고, 저장한 뒤 수금 탭에서 날을 고치세요.' : ''}` : '',
      ].filter(Boolean)
    : []
  if (left.length) notes.unshift(`앞서 계약할 때 넣은 받을 돈이 남아 있어요 — ${feeWords(left)}. 겹치면 저장한 뒤 수금 탭에서 빼세요.`)
  // D-1051 계약을 되돌렸다가 다시 하는 계약은 오늘 한 계약이다 — 되돌린 계약의 날짜를 채우지 않는다
  const undone = pre && leftAs(record) === 'undone'
  return {
    signedAt: (undone ? '' : record.contract.signedAt) || opts.today,
    dueDate: addDaysLocal(opts.today, 7),
    kind,
    lines: half ? halfLines(lines) : lines,
    agentName,
    agentRatePct: agentName ? agentRateOf(opts.records ?? [record], agentName) : null,
    monthlyPremium: monthly?.premium ? monthly.premium * 10_000 : null,
    // D-1013 works 가 맡은 이름으로 기본 업무를 또 짐작하지 않는다(한 가지 일이 업무 둘로 시작되지 않게)
    services: servicesForProducts(works ? names.filter((n) => !works.some((w) => workNameKey(w.name) === workNameKey(n))) : names).filter((k) => (record.services[k]?.status === 'not_started' || record.services[k] === undefined) && !works?.some((w) => w.key === k)),
    ...(!undone && record.contract.endsAt && record.contract.endsAt > opts.today ? { endsAt: record.contract.endsAt } : {}),
    ...(works ? { works } : {}),
    ...(half ? { half: true, whole: lines } : {}),
    ...(options.length ? { options } : {}),
    ...(skipped.length ? { skipped } : {}),
    ...(notes.length ? { notes } : {}),
    ...(days ? { yearDays: days, ...(offered.some((l) => l.monthly) ? {} : { yearIfOpt: true as const }) } : {}),
    ...(signedBefore ? { dueFrom: opts.today } : {}),
    ...(pre ? {} : { more: true }),
  }
}

/** 끈 일의 업무를 뺀다 — 같은 업무를 쓰는 다른 '원하시면'('벤처인증' 과 '벤처인증 패키지')이 아직 켜져 있으면 그 일의 업무로 남긴다 */
const worksWithout = (works: NonNullable<ContractCloseDraft['works']>, off: readonly string[], options: NonNullable<ContractCloseDraft['options']>): NonNullable<ContractCloseDraft['works']> =>
  works.flatMap((w) => {
    if (!w.opt || !off.includes(w.opt)) return [w]
    const heir = options.find((o) => o.on && !off.includes(o.name) && workNameKey(o.name) === workNameKey(w.name))
    return heir ? [{ ...w, scope: (heir.scope ?? '').trim(), opt: heir.name }] : []
  })

/**
 * D-1119 제안서의 '원하시면' 을 켜고 끈다 — 켜면 받을 돈 줄(절반씩 나눠 둔 계약이면 그 일도 절반씩)과 시작할 업무가 같이 들어간다.
 * 들어온 줄 · 업무에는 꼬리표(opt)를 달아 두고, 끄면 그 꼬리표가 달린 것만 뺀다 — 이름을 고쳤든 금액을 고쳤든 그 일의 돈만 정확히 빠진다
 * (이름으로 견주면 '벤처인증' 과 '벤처인증 패키지' 가 같이 지워지고, 금액으로 되짚으면 잔금을 고쳤을 때 합계가 틀렸다).
 */
export function withOption(record: Pick<ClientOpsRecord, 'services'>, d: ContractCloseDraft, name: string): ContractCloseDraft {
  const o = d.options?.find((x) => x.name === name)
  if (!o) return d
  const on = !o.on
  const options = (d.options ?? []).map((x) => (x === o ? { ...x, on } : x))
  const same = (n: string | undefined) => workNameKey(n ?? '') === workNameKey(name)
  if (!on) {
    const drop = (list: ContractCloseLine[]) => list.filter((l) => l.opt !== name)
    const left = drop(d.lines)
    return {
      ...d,
      options,
      lines: left.length ? left : [{ label: '계약금', amount: null }],
      ...(d.whole ? { whole: drop(d.whole) } : {}),
      ...(d.works ? { works: worksWithout(d.works, [name], options) } : {}),
    }
  }
  const line: ContractCloseLine = { label: o.name, amount: o.fee ? o.fee * 10_000 : null, opt: name, ...everyLine(o, d.lines.find((l) => l.monthly?.day)?.monthly?.day ?? null) }
  // 아직 아무것도 안 적은 빈 '계약금' 줄은 남기지 않는다
  const blank = (l: ContractCloseLine) => !l.opt && !l.monthly && !l.onDone && l.amount === null && ['', '계약금'].includes(l.label.trim())
  const had = d.lines.every(blank) ? [] : d.lines
  const lines = [...had, ...(d.half ? halfLines([line]) : [line])]
  const [made] = contractWorks(record, [{ name: o.name, scope: o.scope }], { again: true })
  const works = d.works && made ? (d.works.some((w) => same(w.name)) ? d.works.map((w) => (same(w.name) ? { ...w, on: true } : w)) : [...d.works, { ...made, opt: name }]) : d.works
  return { ...d, options, lines, ...(d.whole ? { whole: [...d.whole, line] } : {}), ...(works ? { works } : {}) }
}

/** 줄을 손으로 빼서 그 일의 줄이 하나도 안 남았으면 '원하시면' 도 끈 것이다 — 안 받기로 한 일이 계약한 일 · 시작할 업무로 남지 않게 */
export function dropLostOptions(d: ContractCloseDraft): ContractCloseDraft {
  const lost = (d.options ?? []).filter((o) => o.on && !d.lines.some((l) => l.opt === o.name)).map((o) => o.name)
  if (!lost.length) return d
  return { ...d, options: d.options?.map((o) => (lost.includes(o.name) ? { ...o, on: false } : o)), ...(d.works ? { works: worksWithout(d.works, lost, d.options ?? []) } : {}) }
}

/** '원하시면' 을 다시 여쭙지 않기로 한 답(업체 기록 decided) */
export const optionNoKey = (at: string, name: string): string => `option:${at}:${name}`
/** 계약하고 반년이 지나면 더 여쭙지 않는다 — 거절하신 일을 만날 때마다 다시 꺼내지 않게 */
const OPTION_ASK_DAYS = 183
type LeftOption = Pick<SalesOfferLine, 'name' | 'fee' | 'monthly' | 'every'> & { at: string }
/** D-1119 계약하고 한 달이 지난 제안서에 '원하시면' 으로 남아 있는 일 — 그 뒤 맡은 일 · 지금 제안 중인 일은 뺀다(만나기 전 한 장이 여쭌다) */
export function leftOptions(record: ClientOpsRecord, today: string): LeftOption[] {
  const s = record.sales
  if (contractStageOf(record.status) !== 'signed') return []
  const taken = new Set([...contractedNamesOf(record)].map(workNameKey))
  for (const v of SERVICES) if (!['not_started', 'not_applicable', undefined].includes(record.services[v.key]?.status)) taken.add(workNameKey(v.label))
  if (s?.proposal && s.proposal.status !== '계약 완료') for (const l of s.proposal.lines ?? []) taken.add(workNameKey(l.name))
  const out: LeftOption[] = []
  for (const p of [s?.proposal, ...(s?.pastProposals ?? [])]) {
    if (!p || p.status !== '계약 완료' || !p.at || addDaysLocal(p.at, 30) > today || addDaysLocal(p.at, OPTION_ASK_DAYS) < today) continue
    for (const l of p.lines ?? []) {
      if (!l.opt || taken.has(workNameKey(l.name)) || record.decided?.[optionNoKey(p.at, l.name)]) continue
      taken.add(workNameKey(l.name))
      out.push({ name: l.name, fee: l.fee, ...everyMark(everyOfLine(l)), at: p.at })
    }
  }
  return out
}

/** 계약한 제안 — 켠 '원하시면' 은 이제 계약한 일이다(이름 · 합계에 들어간다). 안 하신 것은 '원하시면' 으로 남아 다음에 다시 여쭐 수 있다 */
function withTaken(p: SalesProposal, d: ContractCloseDraft): SalesProposal {
  const took = (dropLostOptions(d).options ?? []).filter((o) => o.on)
  if (!took.length || !p.lines?.length) return p
  const is = (name: string) => took.some((o) => o.name === name)
  const fresh = p.lines.filter((l) => l.opt && is(l.name))
  if (!fresh.length) return p
  return {
    ...p,
    packages: [...new Set([...p.packages, ...fresh.map((l) => l.name)])],
    feeManwon: p.feeManwon + fresh.reduce((s, l) => s + (l.fee ?? 0), 0),
    lines: p.lines.map(({ opt, ...l }) => (opt && !is(l.name) ? { ...l, opt } : l)),
  }
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

/** 계약 기간을 골랐으면 끝나는 날, 아니면 있던 끝나는 날('' = 모름) */
export function closeEndsAt(d: Pick<ContractCloseDraft, 'termYears' | 'dueFrom' | 'signedAt'>, had: string | undefined): string {
  return (d.termYears ? endAfterYears(d.dueFrom || d.signedAt, d.termYears) : '') || had || ''
}

/** D-1113 제안서의 '앞으로 1년' 이 이 계약으로 일정에 들어가나 — 창의 줄을 고칠 때마다 다시 읽는다 */
export function yearNote(d: Pick<ContractCloseDraft, 'lines' | 'yearDays' | 'yearIfOpt'>): string {
  if (!d.yearDays || (d.yearIfOpt && !d.lines.some((l) => l.monthly))) return ''
  return d.lines.some((l) => l.monthly)
    ? `제안서에 적은 '앞으로 1년' ${d.yearDays}개는 저장하면 일정에 들어가요.`
    : `매달 받는 일을 빼서, 제안서에 적은 '앞으로 1년' ${d.yearDays}개는 일정에 넣지 않아요.`
}

/** D-1019 계약 완료 창의 '매달' 줄 → 언제부터 몇 번 받나. 금액이나 받는 날을 아직 안 골랐으면 null(저장하지 않는다) */
export function monthlyPlanOf(d: Pick<ContractCloseDraft, 'termYears' | 'dueFrom' | 'signedAt' | 'endsAt'>, l: ContractCloseLine, today: string): MonthlyDraft | null {
  if (!l.monthly || !l.monthly.day || !(l.amount && l.amount > 0)) return null
  const from = d.dueFrom || d.signedAt
  const every = everyOf(l.monthly.id)
  const auto = nextFirst(from > today ? from : today, l.monthly.day)
  const first = every > 1 && l.monthly.first && l.monthly.first > auto ? l.monthly.first : auto
  const prev = termGuess(first, l.monthly.day, every)
  const end = closeEndsAt(d, d.endsAt)
  // 끝나는 날을 아는데 그 전에 받는 날이 없으면 0 — 계약 뒤의 달을 지어내지 않는다(모를 때만 1년 치)
  const count = Math.min(end && end >= today ? countUntil(first, l.monthly.day, end, prev, every) : defaultCount(every), maxCount(every))
  return { id: l.monthly.id, name: l.label, amount: l.amount, day: l.monthly.day, first, count, ...(prev ? { prev } : {}) }
}

/**
 * 확인한 대로 저장 — 영업 단계 계약 완료(계약 단계도) · 계약 정보 · 수금 항목(받을 날 · 영업자 · 수수료) ·
 * 보험 한 줄 · 업무 시작 · 제안 상태. 같은 이름의 수금 항목이 이미 있으면 새로 만들지 않는다(두 번 눌러도 한 번).
 */
export function withContractClose(record: ClientOpsRecord, draft: ContractCloseDraft, at: string = new Date().toISOString()): ClientOpsRecord {
  const d = dropLostOptions(draft)
  // D-213: 이미 계약한 업체인지(추가 계약) — 단계를 옮기기 전에 본다
  const wasSigned = contractStageOf(record.status) !== 'pre' && /^\d{4}-\d{2}-\d{2}$/.test(record.contract.signedAt ?? '')
  // D-1048 계약했다 되돌린(이탈한) 곳을 다시 계약 — 남아 있는 돈(이미 받은 것) 위에 이번 계약을 더한다(없어진 지난 계약금액을 쓰지 않는다)
  const redo = !wasSigned && leftAs(record) !== null
  let next = withSalesStage(record, 'contracted', at)
  // D-1012 끝난 업체에 새 제안서로 다시 계약했으면 계약 중으로 — '끝남' 이면 새로 받을 돈이 확인할 것에 안 뜬다
  if (next.status === 'completed' && record.sales?.proposal?.lines?.length && record.sales.proposal.status !== '계약 완료') next = { ...next, status: 'active' }
  const signedAt = /^\d{4}-\d{2}-\d{2}$/.test(d.signedAt) ? d.signedAt : localDateOf(at)

  // 수금 항목
  const have = new Set(next.fees.flatMap((f) => [f.label, bareFeeLabel(f.label)]))
  // D-150: 이미 같은 계약 마무리로 넣은 줄(이름 · 금액 같음)만 건너뛴다 — 다시 눌러도 두 번 안 들어가게.
  // 이름만 같은 다른 줄은 '계약금 (2)' 로 따로 넣는다(예전에는 빠져서 금액 합계와 수금 항목이 안 맞았다)
  // D-1012 계약 뒤 새로 제안한 것이면 같은 일 · 같은 금액이라도 새 계약이다(예전에는 그 줄이 말없이 빠졌다)
  const closedBefore = new Set(next.fees.filter((f) => withoutPayer(f.note) === '계약 완료에서' && !hasNewOffer(record)).map((f) => `${baseLabel(f.label)}|${familyAmount(feeFamily(next.fees, f.id)) ?? ''}`))
  // D-210: 영업자 이름을 비우면(없으면 비워 두세요) 수수료도 없다 — 예전에는 이름 없는 10% 가 줄마다 붙어 받은 내 돈이 줄고 '이름 없음' 정산이 생겼다
  const rate = d.agentRatePct !== null && d.agentRatePct > 0 && d.agentName.trim() !== '' ? d.agentRatePct : null
  const added: FeeItem[] = []
  // D-1013 잔금이 걸린 일 — 이번에 시작하거나 이미 하는 중인 업무면 그 업무에 건다(그 업무를 끝내면 '받을 때가 됐나요?')
  const workKeyOf = (name: string | undefined) => (name ? ((d.works ?? []).find((w) => (w.on || w.state === 'running') && workNameKey(w.name) === workNameKey(name))?.key ?? null) : null)
  // 이 계약에서 시작하는 일이 하나도 없으면 '마치면' 을 걸 곳이 없다 — 예전에 끝낸 다른 업무 때문에 바로 '받을 때' 라고 묻지 않게 날짜 없는 받을 돈으로
  const anyWork = d.services.length > 0 || (d.works ?? []).some((w) => w.on || w.state === 'running')
  const fundsFrom = fundedFrom(d, record.contract.signedAt, localDateOf(at))
  for (const line of d.lines.filter((l) => !l.monthly)) {
    const l = line.onDone && !anyWork ? { ...line, onDone: false, noDate: true } : { ...line, noDate: false }
    const base = l.label.trim() || '계약금'
    if (closedBefore.has(`${base}|${l.amount ?? ''}`)) continue
    let label = base
    for (let n = 2; have.has(label); n += 1) label = `${base} (${n})`
    have.add(label)
    const funded = isFundedLine(line)
    added.push({
      id: newId('fee'),
      serviceKey: l.onDone ? workKeyOf(l.work) : null,
      kind: line.onDone ? 'interim' : funded ? 'success' : 'deposit',
      label,
      amount: l.amount,
      agentFee: rate !== null && l.amount ? Math.round((l.amount * rate) / 100) : null,
      agentName: rate !== null ? d.agentName.trim() : '',
      agentPaidAt: null,
      dueDate: !l.onDone && !l.noDate && !funded && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate) ? d.dueDate : '',
      receivedAt: null,
      note: '계약 완료에서',
      ...(l.onDone ? { conditionKind: 'project_done' as const } : funded
          ? isGrantLine(line)
            ? { conditionKind: 'custom' as const, conditionText: '지원금 입금 뒤' }
            : // 이 계약 뒤에 들어온 자금부터 — 예전에 들어온 자금 때문에 저장하자마자 '청구할 때' 로 뜨지 않게
              { conditionKind: 'funding_executed' as const, ...(fundsFrom ? { conditionFrom: fundsFrom } : {}) }
          : {}),
    })
  }
  // D-1019 매달 받는 돈 — 달마다 한 줄(같은 창에서 다시 저장해도 묶음 열쇠가 같아 한 벌)
  const monthlyPlans = d.lines.flatMap((l) => {
    const plan = monthlyPlanOf(d, l, localDateOf(at))
    // 계약을 되돌렸다 다시 저장할 때 — 이름 · 금액 · 간격이 같은 묶음이 아직 이어지고 있으면 또 넣지 않는다(새 제안서로 한 추가 계약은 새것)
    const running = plan && !hasNewOffer(record) && monthlySeries(next, localDateOf(at)).some((s) => s.next && s.every === everyOf(plan.id) && s.amount === plan.amount && workNameKey(s.name) === workNameKey(plan.name))
    return plan && !running && !next.fees.some((f) => f.monthly === plan.id) ? [plan] : []
  })
  const monthlySum = monthlyPlans.reduce((sum, p) => sum + p.amount * p.count, 0)
  const addedSum = added.reduce((sum, f) => sum + (f.amount ?? 0), 0) + monthlySum
  if (added.length > 0) {
    next = { ...next, fees: [...next.fees, ...added] }
    const sum = addedSum - monthlySum
    next = withActivity(next, 'fee_added', `수금 항목 ${added.length}개${sum > 0 ? ` ${sum.toLocaleString('ko-KR')}원` : ''}${d.dueDate ? ` · 받을 날 ${d.dueDate}` : ''}${rate !== null && d.agentName ? ` · 영업자 ${d.agentName} ${rate}%` : ''}`, null, at)
  }

  for (const p of monthlyPlans) {
    const had = new Set(next.fees.map((f) => f.id))
    next = withMonthly(next, p, at)
    if (rate !== null) next = { ...next, fees: next.fees.map((f) => (had.has(f.id) ? f : { ...f, agentFee: Math.round(((f.amount ?? 0) * rate) / 100), agentName: d.agentName.trim() })) }
  }

  // 계약 정보 — 현금 금액은 수금 합계, 보험은 월납 한 줄(이미 같은 월납 보험이 있으면 더하지 않는다)
  const total = d.lines.reduce((sum, l) => sum + (l.monthly ? 0 : (l.amount ?? 0)), 0) + monthlySum
  const wantsCash = d.kind === 'cash' || d.kind === 'mixed' || d.kind === ''
  const wantsIns = d.kind === 'insurance' || d.kind === 'mixed'
  const policies: InsurancePolicy[] = [...next.contract.policies]
  if (wantsIns && d.monthlyPremium && !policies.some((p) => p.monthlyPremium === d.monthlyPremium)) {
    policies.push({ id: newId('pol'), insurer: '', productName: '법인보험(제안 월납)', monthlyPremium: d.monthlyPremium, startedAt: signedAt, payTerm: '', note: '영업 제안의 월납에서' })
  }
  next = withContract(next, {
    ...next.contract,
    signedAt,
    kind: d.kind,
    // D-213: 이미 계약한 업체의 추가 계약이면 계약 현금 금액에 이번에 더한 만큼 더한다 — 예전에는 처음 금액 그대로라
    // 계약 카드가 '수금 계획이 계약금액보다 많습니다' 라고 잘못 알렸다
    cashAmount: wantsCash ? ((wasSigned || redo) && addedSum > 0 ? (redo ? liveCash(record) : (record.contract.cashAmount ?? 0)) + addedSum : (record.contract.cashAmount ?? (total > 0 ? total : null))) : record.contract.cashAmount,
    policies,
    // D-684 계약 기간을 골랐을 때만 끝나는 날(고르지 않으면 있던 값 그대로 · 짐작 0)
    // D-1012 추가 계약이면 처음 계약일이 아니라 오늘부터 센다(지난 날이 끝나는 날이 되지 않게)
    ...(d.termYears && endAfterYears(d.dueFrom || signedAt, d.termYears) ? { endsAt: endAfterYears(d.dueFrom || signedAt, d.termYears), ...(d.dueFrom ? { termFrom: d.dueFrom } : {}) } : {}),
  })

  // 업무 시작
  // D-1126 제안서에 적은 걸리는 기간 → 그 업무의 목표일(사람이 먼저 적어 둔 목표일은 그대로) · 고객에게 말한 날
  const promises = contractPromises(record, d, localDateOf(at))
  const goal = (name: string, cur: ServiceState | undefined): Partial<ServiceState> => {
    const p = promises.find((x) => workNameKey(x.name) === workNameKey(name))
    // 시작 전으로 되돌렸던 일이면 지난 계약에서 잡은 날 · 시작한 날을 이어 쓰지 않는다
    const old: Partial<ServiceState> = (cur?.status ?? 'not_started') === 'not_started' && cur ? { ...(cur.startedAt ? { startedAt: null } : {}), ...(cur.told ? { told: undefined, dueDate: '' } : {}) } : {}
    return p?.on ? { ...old, dueDate: p.on, told: p.on } : old
  }
  for (const key of d.services) {
    if ((next.services[key]?.status ?? 'not_started') !== 'not_started') continue
    next = withService(next, key, { status: 'in_progress', ...goal(serviceCallName(key), next.services[key]) })
  }
  // D-1013 제안한 일 — 켠 것만 · 비어 있는 다음 단계 · 메모에만 적는다(적어 둔 것은 덮지 않는다)
  for (const w of d.works ?? []) {
    if (!w.key || !w.on || w.state === 'running') continue
    const cur = next.services[w.key]
    if (cur?.status === 'in_progress' || cur?.status === 'waiting_client') continue
    const was = cur?.status === 'done' ? localDateOf(cur.completedAt ?? '') : ''
    const note = [cur?.note?.trim() ?? '', was ? `지난번 끝낸 날 ${was}` : '', w.scope && !(cur?.note ?? '').includes(w.scope) ? `계약한 일 — ${w.scope}` : ''].filter(Boolean).join('\n')
    // D-1057 다시 맡은 일이면 지난번에 하던 순서를 첫 걸음부터 — 지난번 다음 할 일은 이어 쓰지 않는다
    const step = cur?.steps?.length ? {} : was || !cur?.nextStep?.trim() ? { nextStep: PITCH_START_NEXT } : {}
    next = withService(next, w.key, { status: 'in_progress', note, ...step, ...goal(w.name, cur) }, true)
  }

  next = withOrders(next, d.orders)

  // 제안 상태
  if (next.sales?.proposal) {
    const proposal = withTaken(next.sales.proposal, d)
    // 켠 '원하시면' 만큼 예상 수임료도 — 계약을 되돌려 다시 열 때 처음 금액으로 돌아가지 않게
    const more = proposal.feeManwon - next.sales.proposal.feeManwon
    next = { ...next, sales: { ...next.sales, proposal: { ...proposal, status: '계약 완료', at: localDateOf(at) }, ...(more > 0 && proposal.feeManwon > 0 ? { expectedFee: (next.sales.expectedFee || next.sales.proposal.feeManwon * 10_000) + more * 10_000 } : {}) } }
  }
  // D-1113 '앞으로 1년' 은 매달 받는 일을 그대로 계약했을 때만 약속이다 · 되돌리거나 끝낸 계약의 약속은 새 계약에서 되살아나지 않는다
  const fresh = contractStageOf(record.status) !== 'signed' || record.sales?.stage === 'lost'
  next = withYearPromise(next, { from: d.more ? localDateOf(at) : signedAt, on: d.lines.flatMap((l) => (l.monthly ? [l.monthly.id] : [])), fresh, current: fresh || record.sales?.proposal?.status !== '계약 완료', was: record.sales?.proposal?.status === '계약 완료' ? record.sales.proposal : undefined })
  const start = contractStartOf(record, next, added.map((f) => f.id), monthlyPlans.map((p) => p.id), localDateOf(at))
  return start ? { ...next, contract: { ...next.contract, start } } : next
}

export interface ContractPromise extends WorkPromise {
  /** 계약 전에 사람이 적어 둔 목표일을 그대로 쓴다(이 창에서 기간을 적으면 그 날로 바뀐다) */
  kept: boolean
}
/**
 * D-1126 이번 계약에서 시작할 일마다 언제쯤 끝날지 — 창에서 적은 것, 없으면 제안서에 적은 것. 창에 보이는 날 = 저장되는 날.
 * 계약한 날부터 센다 — 이미 계약한 고객의 추가 계약이면 오늘부터(같은 창의 '오늘부터 7일 뒤' 와 같은 기준).
 */
export function contractPromises(record: ClientOpsRecord, d: Pick<ContractCloseDraft, 'services' | 'works' | 'dueFrom' | 'signedAt' | 'spans' | 'more'>, today: string): ContractPromise[] {
  const works = (d.works ?? []).filter((w) => w.on && w.state !== 'running')
  const names = [...d.services.map(serviceCallName), ...works.map((w) => w.name)]
  const held = new Map<string, ServiceState>()
  for (const [name, k] of [...works.map((w) => [w.name, w.key] as const), ...d.services.map((k) => [serviceCallName(k), k] as const)]) {
    const cur = k ? record.services[k] : undefined
    if (cur) held.set(workNameKey(name), cur)
  }
  return promiseDates(record, names, d.dueFrom || fundedFrom(d, record.contract.signedAt, today) || today, today, d.spans).map((p) => {
    const key = workNameKey(p.name)
    const cur = held.get(key)
    const typed = d.spans?.[key] !== undefined
    // 끝낸 일을 다시 맡았거나 지난 계약에서 저절로 잡힌 날은 적어 둔 것이 아니다
    const mine = cur && cur.status !== 'done' && !cur.told ? cur.dueDate : ''
    const kept = !!p.on && !typed && mine >= today && mine !== ''
    return { ...p, kept, on: kept ? mine : p.on }
  })
}

/**
 * 앞서 맡은 계약의 흔적이 있나 — 받을 돈 · 하던 업무 · 계약 금액 · 앞선 첫 안내.
 * 영업 단계만 '계약 완료' 로 옮겨 두고 금액은 이제 처음 적는 고객에게 '이번에도 맡겨 주셔서' 라고 하지 않게.
 */
function hadContract(r: ClientOpsRecord): boolean {
  const stage = contractStageOf(r.status)
  if (stage !== 'signed') return stage === 'closed'
  return !!r.contract.start || r.fees.length > 0 || (r.contract.cashAmount ?? 0) > 0 || r.contract.policies.length > 0 || Object.values(r.services).some((v) => v && ['in_progress', 'waiting_client', 'on_hold', 'done'].includes(v.status))
}

/**
 * D-1028 이번에 실제로 넣은 것(받을 돈 · 매달 받는 돈 · 시작한 업무) — 고객에게 보낼 '계약 첫 안내' 가 이것만 말한다.
 * 다시 눌러 새로 들어간 것이 없으면 앞 기록 그대로 · 이레 안에 이어서 추가한 계약은 아직 안내를 안 보냈으면 한 통으로 합친다
 * (앞 계약의 일이 어느 안내에도 안 실리지 않게 · 그 사이 끝낸 일과 그 일에 걸린 돈은 빼고 — 마무리 인사 · 청구 안내가 말한다).
 */
function contractStartOf(before: ClientOpsRecord, after: ClientOpsRecord, fees: string[], monthly: string[], on: string): ContractStart | null {
  const works = Object.entries(after.services)
    .filter(([k, v]) => v.status === 'in_progress' && !['in_progress', 'waiting_client'].includes(before.services[k]?.status ?? 'not_started'))
    .map(([k]) => k)
  if (!fees.length && !monthly.length && !works.length) return null
  const open = openStart(before, on)
  const done = (k: string | null) => !!k && before.services[k as ServiceKey]?.status === 'done'
  const join = open && {
    ...open,
    fees: open.fees.filter((id) => !done(before.fees.find((f) => f.id === id)?.serviceKey ?? null)),
    works: open.works.filter((k) => !done(k)),
    more: open.more || open.works.some(done),
  }
  const had = hadContract(before)
  const offer = join ? join.offer || hasNewOffer(before) : !had || hasNewOffer(before)
  const both = (a: readonly string[] | undefined, b: string[]) => [...new Set([...(a ?? []), ...b])]
  return {
    id: join?.id ?? newId('st'),
    on,
    fees: both(join?.fees, fees),
    monthly: both(join?.monthly, monthly),
    works: both(join?.works, works),
    ...((join ? join.more : had) ? { more: true as const } : {}),
    ...(offer ? { offer: true as const } : {}),
  }
}

/**
 * 계약 현금 금액 vs 수금 항목 합계 (D-122) — 같은 돈이 세 곳(예상 수임료 · 계약 현금 · 수금 항목)에 따로 적혀
 * 서로 어긋나도 알 길이 없었다. 계약 현금 금액이 있고 수금 합계와 다르면 차이를 돌려준다(같으면 null).
 */
export function contractGap(record: ClientOpsRecord): { cash: number; fees: number; gap: number } | null {
  const cash = record.contract.cashAmount
  if (cash === null || cash <= 0) return null
  const fees = record.fees.reduce((sum, f) => sum + (f.amount ?? 0), 0)
  const gap = cash - fees
  return gap === 0 ? null : { cash, fees, gap }
}

/** 저장한 뒤 알림 한 줄 — 실제로 들어간 것만(업무는 이번에 '진행 중' 이 된 수) */
export function contractSavedText(before: ClientOpsRecord, after: ClientOpsRecord, more: boolean = contractStageOf(before.status) !== 'pre'): string {
  const started = Object.entries(after.services).filter(([k, v]) => v.status === 'in_progress' && before.services[k]?.status !== 'in_progress').length
  const what = more ? '추가 계약' : '계약 완료'
  return `${before.companyName} — ${what}. 수금 항목 · 계약 정보를 넣${started ? `고 업무 ${started}개를 시작했습니다.` : '었습니다.'}`
}
