/**
 * D-1064 신청 건의 돈이 바뀔 때 걸어 둔 성공보수도 같이 — 어느 칸에서 고치든 같은 규칙 한 곳.
 *
 * 예전에는 같은 입금을 아래 줄 [입금됐어요] 로 적으면 성공보수가 '지금 받을 돈' 이 되고, 위 칸 '실제 입금액' 에 적으면
 * '조건 대기' 에 갇혀 받을 돈 · 청구 문구 어디에도 안 나왔다. 확정 금액을 고쳐도 · 떨어져도 · 지워도 성공보수는 옛것이 남았다.
 *
 * 저절로 고치는 것은 아직 아무 일도 없던 성공보수(안 받음 · 나누지 않음 · 계산서 0 · 보낸 안내 0 · 요율로 센 금액 그대로)뿐이다 —
 * 그 밖에는 그대로 두고 알리기만 한다.
 */
import type { ClientOpsRecord, FeeItem, FundingApplication } from '../../types/clientOps'
import { withFee, withFunding, withoutFee, withoutFunding } from '../clientOpsService'
import { feeFamily, feeToldOn } from '../feeParts'
import { fundingClaimText, newFundingClaims } from '../feeStatus'
import { rateNote, successFeeAmount } from './grantApply'
import { formatKrw } from '../../lib/format'
import { josa } from '../../lib/josa'

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** 이 신청에 걸어 둔 성공보수 가운데 아직 안 받은 것 */
export function openSuccessFees(record: Pick<ClientOpsRecord, 'fees'>, app: Pick<FundingApplication, 'successFeeId'>): FeeItem[] {
  return feeFamily(record.fees, app.successFeeId).filter((f) => !f.receivedAt)
}

/** 요율로 센 메모 — '선정 금액 30,000,000원 × 10%' */
const RATE_NOTE = /^선정 금액 ([\d,]+)원 × (\d+(?:\.\d+)?)%$/

export interface ApplyMoneyEdit {
  record: ClientOpsRecord
  /** 화면에 알릴 말 — 같이 바뀐 것이 없으면 '' */
  text: string
}

/** 신청 건의 한 칸을 고친다 — 입금액 · 입금일 · 확정 금액이면 성공보수도 같이 */
export function withFundingEdit(record: ClientOpsRecord, id: string, patch: Partial<FundingApplication>, today: string): ApplyMoneyEdit {
  const app = record.fundingApplications.find((a) => a.id === id)
  if (!app) return { record, text: '' }
  const p: Partial<FundingApplication> = { ...patch }
  const paid = p.executedAmount === undefined ? (app.executedAmount ?? null) : p.executedAmount && p.executedAmount > 0 ? p.executedAmount : null
  if (p.executedAmount !== undefined) {
    p.executedAmount = paid
    // 날을 모르는 예전 입금에 다른 줄을 보탠 것(나눈 줄을 같이 넘기며 첫 날이 비어 있다)은 모르는 채로 둔다 — 오늘로 지어내지 않는다
    const unknownDay = 'moreDeposits' in patch && patch.executedAt === null && !!app.executedAmount && !app.executedAt
    p.executedAt = paid === null || unknownDay ? null : (p.executedAt ?? app.executedAt ?? today)
    // D-1065 합계만 고친 것은 한 번에 들어온 것으로(나눈 줄을 같이 넘긴 때만 그대로)
    if (!('moreDeposits' in patch)) p.moreDeposits = undefined
  }
  // 입금일을 비우거나 앞날로 적은 것은 받지 않는다(있던 날 그대로)
  if (p.executedAt !== undefined && p.executedAt !== null && (!DAY.test(p.executedAt) || p.executedAt > today)) p.executedAt = app.executedAt ?? today
  let next = withFunding(record, id, p)
  const said: string[] = []

  const was = app.executedAmount ? (app.executedAt ?? '') : ''
  const now = paid === null ? '' : ((p.executedAt === undefined ? app.executedAt : p.executedAt) ?? '')
  if (was !== now) {
    const open = openSuccessFees(next, app)
    // 입금일로 채워졌던 조건만 되돌리거나 옮긴다 — 사람이 다른 날로 [조건 충족됨] 을 누른 것은 그대로
    const move = open.filter((f) => f.conditionKind !== 'date' && (f.conditionMetAt ? !!was && f.conditionMetAt === was : !!now))
    for (const f of move) next = withFee(next, f.id, { conditionMetAt: now || null })
    if (move.length && !was) said.push(fundingClaimText(move))
    else if (move.length && !now) said.push('입금을 비워서 성공보수는 다시 조건 대기로 돌렸어요')
  }
  // 정책자금(손으로 적은 건) — 조건을 실제 입금액으로 늘 다시 센다. 바꾸는 값은 없고 알리기만(D-991)
  if (!said.length) said.push(fundingClaimText(newFundingClaims(record, next)))

  if (p.approvedAmount !== undefined && p.approvedAmount !== app.approvedAmount) {
    const family = feeFamily(next.fees, app.successFeeId)
    const fee = family[0]
    if (fee && family.some((f) => !f.receivedAt)) {
      const rated = RATE_NOTE.exec(fee.note.trim())
      const rate = rated ? Number(rated[2]) : 0
      const before = rated ? successFeeAmount(Number(rated[1].replace(/,/g, '')), rate) : null
      const after = rated ? successFeeAmount(p.approvedAmount ?? null, rate) : null
      const untouched = family.length === 1 && !fee.receivedAt && !fee.invoiceAt && !feeToldOn(next, fee) && before !== null && before === fee.amount
      if (untouched && after !== null && after !== fee.amount) {
        next = withFee(next, fee.id, { amount: after, note: rateNote(p.approvedAmount as number, rate) })
        said.push(`성공보수도 ${josa(formatKrw(after), '으로/로')} 맞췄어요(확정 금액 × ${rate}%)`)
      } else if (!untouched || after === null) {
        said.push(`걸어 둔 성공보수${fee.amount ? ` ${josa(formatKrw(fee.amount), '은/는')}` : '는'} 그대로예요 — 달라졌으면 수금 탭에서 고쳐 주세요`)
      }
    }
  }
  return { record: next, text: said.filter(Boolean).join(' · ') }
}

/** 신청 건을 지운다 — 걸어 둔 성공보수 가운데 안 받은 것도 같이(받은 돈은 남긴다). 도전 체크만 한 건은 성공보수가 없다 */
export function withoutFundingMoney(record: ClientOpsRecord, id: string): ClientOpsRecord {
  const app = record.fundingApplications.find((a) => a.id === id)
  if (!app) return record
  let next = withoutFunding(record, id)
  for (const f of openSuccessFees(record, app)) next = withoutFee(next, f.id)
  return next
}

/** 떨어졌거나 포기한 건에 성공보수가 남아 있나 — 남아 있으면 그 금액(모르면 0) · 없으면 null */
export function strandedFee(record: Pick<ClientOpsRecord, 'fees'>, app: Pick<FundingApplication, 'status' | 'successFeeId'>): { amount: number; fees: FeeItem[] } | null {
  if (app.status !== 'rejected' && app.status !== 'given_up') return null
  const fees = openSuccessFees(record, app)
  return fees.length ? { amount: fees.reduce((n, f) => n + (f.amount ?? 0), 0), fees } : null
}

export function withoutStranded(record: ClientOpsRecord, id: string): ClientOpsRecord {
  const app = record.fundingApplications.find((a) => a.id === id)
  if (!app || !strandedFee(record, app)) return record
  let next = record
  for (const f of openSuccessFees(record, app)) next = withoutFee(next, f.id)
  // 받은 줄이 남아 있으면 이어 둔 열쇠도 그대로(그 돈이 어느 신청에서 왔는지)
  return feeFamily(next.fees, app.successFeeId).length ? next : withFunding(next, id, { successFeeId: undefined })
}
