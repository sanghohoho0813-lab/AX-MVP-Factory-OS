/**
 * D-1040 일이 멈춘 업체 — 이탈로 옮겼거나, 계약했다가 '계약 전' 으로 되돌린 곳.
 *
 * 예전에는 계약을 취소한 뒤에도 '내일 입금 예정 · 입금일이 지났어요 · 서류 보내 주세요' 문구가 며칠마다 계속 떴다
 * (떠난 고객에게 돈 달라는 글을 보내게 된다). 그렇다고 돈을 저절로 지우면 정말 받을 돈까지 사라진다.
 *   → 한 번 묻는다('남은 n원은 받지 않기로 했나요?'). 답하기 전에는 재촉 문구를 띄우지 않고, [받을 돈이에요] 면 예전처럼 챙긴다.
 * 이미 받은 돈 · 받은 서류는 건드리지 않는다 · 저절로 지우지 않는다.
 */
import { contractStageOf, type ClientOpsRecord, type DocRequest, type FeeItem, type ServiceKey, type ServiceState } from '../types/clientOps'
import { localDateOf } from '../lib/appClock'
import { withActivity } from './clientOpsActivity'
import { openRequests, withRequestClosed } from './docRequests'
import { PITCH_START_NEXT } from './pitchState'
import { salesStageOf } from './salesPipeline'

export type LeftAs = 'lost' | 'undone'
type LeftBase = Pick<ClientOpsRecord, 'status' | 'fees'> & Partial<Pick<ClientOpsRecord, 'sales' | 'contract' | 'docRequests' | 'decided' | 'services'>>

/** 멈춘 까닭 — 이탈 · 계약을 되돌림(계약 완료에서 계약 전으로 옮긴 기록이 있을 때만 — 계약일을 미리 적어 둔 잠재고객은 아니다) */
export function leftAs(record: LeftBase): LeftAs | null {
  const sales = record.sales ?? null
  if (salesStageOf({ sales, status: record.status }) === 'lost') return 'lost'
  if (contractStageOf(record.status) !== 'pre' || !sales) return null
  return sales.history.some((h) => h.from === 'contracted') ? 'undone' : null
}

/** 아직 안 받은 돈 — 조건 대기 · 앞으로 올 달도 */
const unpaid = (fees: readonly FeeItem[] | undefined): FeeItem[] => (fees ?? []).filter((f) => !f.receivedAt)

export interface LeftWork {
  as: LeftAs
  /** 답을 기억할 이름 — 또 되돌리거나 다시 이탈하면 새로 묻는다 */
  id: string
  fees: FeeItem[]
  requests: DocRequest[]
  /** D-1051 되돌린 그 계약에서 시작한 업무(아직 진행 중 · 회신 대기) */
  works: ServiceKey[]
  total: number
}

/** 멈춘 때(마지막으로 이탈로 옮긴 · 계약을 되돌린) */
const movedAt = (record: LeftBase, as: LeftAs): string =>
  [...(record.sales?.history ?? [])].reverse().find((h) => (as === 'lost' ? h.to === 'lost' : h.from === 'contracted'))?.at ?? record.sales?.movedAt ?? ''

const leftId = (record: LeftBase, as: LeftAs): string => `left:${as}@${movedAt(record, as).slice(0, 19)}`

/** 멈추기 전에 부탁한 서류 요청 — 계약을 되돌린 뒤 다시 이야기하며 새로 부탁한 것은 그대로 챙긴다 */
function oldRequests(record: LeftBase, as: LeftAs): DocRequest[] {
  const day = localDateOf(movedAt(record, as) || null)
  return openRequests({ docRequests: record.docRequests }).filter((r) => as === 'lost' || !day || r.sentAt <= day)
}

/** 멈춘 뒤에 새로 적은 돈인가 — 다시 이야기하며 적은 돈은 묻지도 숨기지도 않고 예전처럼 챙긴다 */
function newFee(record: LeftBase, as: LeftAs): (f: FeeItem) => boolean {
  const at = movedAt(record, as)
  return (f) => !!at && !!f.addedAt && f.addedAt > at
}

/** D-1051 되돌린 계약에서 시작한 업무 — 그대로 두면 계약도 안 한 곳이 '진행 중 n개' 로 남는다(그 전부터 하던 일은 아니다) */
const startedWorks = (record: LeftBase, as: LeftAs): ServiceKey[] =>
  as === 'undone' ? (record.contract?.start?.works ?? []).filter((k) => ['in_progress', 'waiting_client'].includes(record.services?.[k]?.status ?? '')) : []

/** 정리할지 물을 것 — 없으면 null */
export function leftWorkOf(record: LeftBase): LeftWork | null {
  const as = leftAs(record)
  if (!as) return null
  const isNew = newFee(record, as)
  const fees = unpaid(record.fees).filter((f) => !isNew(f))
  const requests = oldRequests(record, as)
  const works = startedWorks(record, as)
  if (!fees.length && !requests.length && !works.length) return null
  return { as, id: leftId(record, as), fees, requests, works, total: fees.reduce((n, f) => n + (f.amount ?? 0), 0) }
}

/** 재촉 문구를 띄우지 않는 곳인가 — 멈췄고 아직 답하지 않았을 때('빼 주세요' 라고 답했으면 그때 다 뺐으니 남은 것은 새로 적은 것이다) */
export function leftQuiet(record: LeftBase): boolean {
  const as = leftAs(record)
  return as !== null && !record.decided?.[leftId(record, as)]
}

/**
 * 보낼 안내를 셀 때 쓰는 기록 — 멈춘 곳이면 남은 돈 · 멈추기 전에 부탁한 서류를 뺀 사본(저장하지 않는다).
 * 그 뒤에 새로 부탁한 서류 · 새 약속은 예전처럼 안내한다.
 */
export function withoutLeft<T extends LeftBase & Pick<ClientOpsRecord, 'services'>>(record: T): T {
  const as = leftAs(record)
  if (!as) return record
  const said = record.decided?.[leftId(record, as)]?.a
  // 이탈한 곳의 업무 안내(회신 부탁 · 마무리 인사)는 '계속 챙길게요' 라고 답했을 때만
  const services = as === 'lost' && said !== 'no' ? { services: {} } : {}
  if (said) return { ...record, ...services }
  const old = new Set(oldRequests(record, as).map((r) => r.id))
  const isNew = newFee(record, as)
  return { ...record, fees: record.fees.filter((f) => !!f.receivedAt || isNew(f)), docRequests: (record.docRequests ?? []).filter((r) => !old.has(r.id)), ...services }
}

const feesSum = (fees: readonly FeeItem[]): number => fees.reduce((n, f) => n + (f.amount ?? 0), 0)

/** 멈춘 업체의 계약 금액 — 수금 항목으로 적힌 만큼만 본다(그 계약은 없어졌으니 '아직 안 나눈 돈' 이 없다). 멈추지 않았으면 적힌 그대로 */
export function liveCash(record: LeftBase): number {
  const cash = record.contract?.cashAmount ?? 0
  return leftAs(record) ? Math.min(cash, feesSum(record.fees)) : cash
}

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`

/** '잔금 3,000,000원 · 자문료 2월분 외 9건' */
export function leftFeesText(fees: readonly FeeItem[], max = 2): string {
  const shown = fees.slice(0, max).map((f) => `${f.label || '대금'}${f.amount ? ` ${won(f.amount)}` : ''}`)
  return `${shown.join(' · ')}${fees.length > max ? ` 외 ${fees.length - max}건` : ''}`
}

/** 시작하기 전으로 — 앞서 한 번 끝냈던 일을 다시 시작한 것이면 그때 끝낸 것으로(contractClose 가 메모에 적어 둔 날) */
function stepBack(s: ServiceState): ServiceState {
  const was = /지난번 끝낸 날 (\d{4}-\d{2}-\d{2})/.exec(s.note)?.[1]
  const nextStep = s.nextStep === PITCH_START_NEXT ? '' : s.nextStep
  // D-1057 하지 않기로 한 일의 '언제까지' 가 오늘 · 일정에 계속 뜨지 않게(적어 둔 순서는 남긴다)
  const steps = s.steps?.map(({ due: _due, ...x }) => {
    void _due
    return x
  })
  const calm = { dueDate: '', ...(steps ? { steps } : {}) }
  return was
    ? { ...s, ...calm, status: 'done', completedAt: new Date(`${was}T12:00:00`).toISOString(), waitingSince: null, nextStep: steps?.length ? '' : nextStep }
    : { ...s, ...calm, status: 'not_started', startedAt: null, completedAt: null, waitingSince: null, nextStep }
}

/** 받지 않기로 함 — 그때 물은 것 가운데 아직 안 받은 돈만 빼고, 부탁해 둔 서류 요청을 끝낸다. 그 사이 다시 진행하는 업체면 그대로 */
export function withLeftDropped(record: ClientOpsRecord, ask: { id: string; feeIds: readonly string[]; reqIds: readonly string[]; works?: readonly string[] }, today: string, at?: string): ClientOpsRecord {
  const now = leftWorkOf(record)
  if (!now || now.id !== ask.id) return record
  const gone = now.fees.filter((f) => ask.feeIds.includes(f.id))
  const reqs = now.requests.filter((r) => ask.reqIds.includes(r.id))
  const works = now.works.filter((k) => ask.works?.includes(k))
  if (!gone.length && !reqs.length && !works.length) return record
  const ids = new Set(gone.map((f) => f.id))
  let next: ClientOpsRecord = { ...record, fees: record.fees.filter((f) => !ids.has(f.id)) }
  // D-1048 계약 금액도 남은 돈만큼만 — 그대로 두면 뺀 돈이 '아직 안 나눈 계약금액' 으로 매출 · 비용에 다시 나타나고, 다시 계약할 때 없는 돈을 나누라고 했다
  if (gone.length && next.contract?.cashAmount) next = { ...next, contract: { ...next.contract, cashAmount: Math.min(next.contract.cashAmount, feesSum(next.fees)) || null } }
  for (const r of reqs) next = withRequestClosed(next, r.id, today)
  // D-1051 되돌린 계약에서 시작한 업무는 시작 전으로 · 한 푼도 안 받은 계약이면 계약한 날 · 끝나는 날도 지운다(다시 계약할 때 옛 날짜가 채워지고, 하지도 않은 계약이 이번 달 계약으로 세였다)
  if (works.length) next = { ...next, services: { ...next.services, ...Object.fromEntries(works.map((k) => [k, stepBack(next.services[k])])) } }
  const { signedAt, start } = next.contract
  const undate = now.as === 'undone' && !!signedAt && !start?.more && !next.fees.some((f) => f.receivedAt)
  if (undate) {
    const { start: _start, ...contract } = next.contract
    void _start
    next = { ...next, contract: { ...contract, signedAt: '', endsAt: '', termFrom: '' } }
  }
  // 무엇을 얼마짜리를 뺐는지 남긴다 — 나중에 다시 받기로 하면 이 줄을 보고 적는다
  const parts = [gone.length ? `받지 않기로 함 · ${leftFeesText(gone, 6)}` : '', reqs.length ? `서류 요청 ${reqs.length}건 끝냄` : '', works.length ? `업무 ${works.length}개 시작 전으로` : '', undate ? `계약일(${signedAt}) 지움` : ''].filter(Boolean)
  return withActivity(next, 'fee_added', parts.join(' · '), null, at)
}

/** 옮긴 바로 뒤 알림에 붙일 한 줄 — 정리할 것이 없으면 빈 글 */
export function leftToast(record: LeftBase): string {
  const w = leftWorkOf(record)
  if (!w) return ''
  return `${leftWhat(w)} — '확인할 것' 에서 정리해 주세요`
}

/** '남은 받을 돈 3,000,000원 · 부탁한 서류 · 시작한 업무 2개' */
export const leftWhat = (w: LeftWork): string =>
  [w.fees.length ? `남은 받을 돈${w.total ? ` ${won(w.total)}` : ` ${w.fees.length}건`}` : '', w.requests.length ? `부탁한 서류` : '', w.works.length ? `시작한 업무 ${w.works.length}개` : ''].filter(Boolean).join(' · ')
