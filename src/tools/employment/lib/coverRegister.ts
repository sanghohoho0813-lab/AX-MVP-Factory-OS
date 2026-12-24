/**
 * 원본 화면 직원 등록 창의 대체인력 · 업무분담 칸 읽기 — 저장 · 미리보기가 같은 값으로(화면에 판단을 따로 두지 않는다).
 *
 *  - 시작: 대체인력은 '대체 시작일' · 업무분담은 '업무분담 시작일'.
 *  - ③ 끝나는 날은 직원의 휴가 · 휴직 마지막 날(신청기한이 그날부터 센다 — 대체인력이 그만둔 날이 아니다).
 *  - 대체인력이 ③ 전에 그만뒀으면(대체 종료일 < ③) 회차는 그날까지만 센다 · 기한은 그대로 ③ 부터.
 *  - 인수인계 1개월은 육아휴직 대체(사유가 비었거나 육아휴직)이고, 대체인력이 복직 뒤 1개월이 끝날 때까지 일했을 때만 칸을 보인다
 *    (그 전에 그만뒀으면 넣지 않는다 — 일한 날만큼은 고용센터 확인).
 *  - 근로시간 단축 대체는 줄인 시간 비례라 세지 않는다(예시 회차 그대로).
 *  - 날짜(③ · 업무분담 시작일)를 넣었을 때만 '실제 기간으로 세 달라' 는 뜻으로 본다 — 규모만 고른 것은 묻지 않는다(예시 회차).
 *  - 준 임금 · 수당은 '250만 · 2,500,000' 을 원으로(wonOf) · 만 원 아래는 버리고 월 최대로(알림 한 줄).
 */

import { wonOf } from '../../../lib/format'
import { coverPayRead, isCoverProgram, smallOf, type CoverProgramId } from './coverRounds'
import { addDays, periodEnd } from './dates'

export interface CoverFormFields {
  programId: string
  replaceStart?: string | null
  leaveStart?: string | null
  leaveEnd?: string | null
  replaceReason?: string | null
  replaceEnd?: string | null
  size?: string | null
  payText?: string | null
  handover?: boolean | null
}

export interface CoverFormRead {
  id: CoverProgramId
  rw: boolean
  start: string
  leaveEnd: string
  /** 회차를 세는 끝날 — 대체인력이 ③ 전에 그만뒀으면 대체 종료일 · 아니면 ③ */
  countEnd: string
  /** 대체인력이 ③ 전에 그만둠 */
  early: boolean
  rEnd: string
  /** 근로시간 단축 대체 — 세지 않는다 */
  shortCut: boolean
  /** 인수인계 칸을 보일지 */
  canHand: boolean
  /** 대체 종료일이 ③ 뒤지만 복직 뒤 1개월이 끝나기 전 — 인수인계 달을 넣지 않았다고 알린다 */
  handGap: boolean
  handover: boolean
  small: boolean | null
  pay: number | null
  /** 너무 적어 버린 임금 · 수당(원) — 알림용 */
  tinyPay: number | null
  /** 날짜를 넣어 실제 기간으로 세 달라는 뜻인지 */
  asked: boolean
}

const day = (v: string | null | undefined) => (typeof v === 'string' ? v.trim() : '')

export function coverFormOf(f: CoverFormFields): CoverFormRead | null {
  const id = f.programId
  if (!isCoverProgram(id)) return null
  const rw = id === 'replace_worker'
  const start = rw ? day(f.replaceStart) : day(f.leaveStart)
  const leaveEnd = day(f.leaveEnd)
  const reason = rw ? day(f.replaceReason) : ''
  const shortCut = reason === '육아기 근로시간 단축'
  const rEnd = rw ? day(f.replaceEnd) : ''
  const early = !!(rw && rEnd && leaveEnd && rEnd < leaveEnd)
  const reasonHand = rw && (reason === '' || reason === '육아휴직')
  // 복직 뒤 1개월의 마지막 날(coverRoundPlan 의 인수인계 회차와 같은 셈)
  const handLast = leaveEnd ? periodEnd(addDays(leaveEnd, 1), 1) : ''
  const handGap = !!(reasonHand && rEnd && leaveEnd && handLast && rEnd >= leaveEnd && rEnd < handLast)
  const canHand = reasonHand && !early && !handGap
  const { pay, tiny } = coverPayRead(wonOf(day(f.payText)))
  return {
    id,
    rw,
    start,
    leaveEnd,
    countEnd: early ? rEnd : leaveEnd,
    early,
    rEnd,
    shortCut,
    canHand,
    handGap,
    handover: canHand && !!f.handover,
    small: smallOf(f.size ?? ''),
    pay,
    tinyPay: tiny,
    asked: !!(leaveEnd || (!rw && start)),
  }
}
