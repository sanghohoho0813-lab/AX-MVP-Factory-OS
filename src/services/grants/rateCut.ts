/**
 * D-1098 정책자금이 나온 지 1년 — 이자를 낮추는 신청을 해 볼 수 있는 때.
 *
 * 2027년 공고에 적힌 것만:
 *  - 중진공(제2026-686호 '지원 이후 성과창출기업 우대금리'): 직접대출 1년 뒤 고용 10명 이상 증가 · 수출 50만 불 이상에 20% 증가 · 매출 30억 이상에 3년 평균 20% 증가를
 *    확인하면 2년이 지난 때부터 성과마다 0.1%p(최대 0.3%p). **회사가 온라인으로 따로 신청**한다. 은행 대출 · 고정금리 자금 · 특수자금은 빠진다.
 *  - 소상공인 신용취약자금(제2026-705호): 1년 뒤 신용점수가 70점 이상 올랐거나 840점 이상이면 0.5%p 낮추는 신청.
 * 될 수 없는 것이 뻔한 작은 회사(직원 11명 미만 · 매출 30억 미만)에는 중진공 것을 꺼내지 않는다 — 해당된다고 말하지 않는다('해당되는지 같이 확인').
 */
import type { ClientOpsRecord, FundingApplication } from '../../types/clientOps'
import { countOf, usableFactValue, wonOf } from '../customerFacts'

/** 고정금리 · 특수자금이 아닌 중진공 자금 */
const KOSME_MOVING: ReadonlySet<string> = new Set(['startup', 'tech', 'growth', 'smart', 'export', 'convert', 'restructure', 'restart', 'emergency'])
const DAY = /^\d{4}-\d{2}-\d{2}$/
/** 2026년에 나온 것부터 같은 기준(그 전은 그해 공고) */
const FROM_YEAR = 2026

export interface RateCut {
  /** 나온 지 1년이 되는 날 */
  on: string
  /** 화면 한 줄 — 무엇이면 되는지 */
  tip: string
  /** 고객에게 여쭐 말 */
  ask: string
}

export function rateCut(record: ClientOpsRecord, a: FundingApplication): RateCut | null {
  const out = String(a.executedAt ?? '').slice(0, 10)
  // 사람이 '갚지 않는 지원금' 으로 고른 건은 낮출 이자가 없다
  if (!a.fund || a.after?.loan === false || a.status !== 'selected' || !a.executedAmount || !DAY.test(out) || Number(out.slice(0, 4)) < FROM_YEAR) return null
  const on = `${Number(out.slice(0, 4)) + 1}-${out.endsWith('02-29') ? '02-28' : out.slice(5)}`
  if (a.fund.org === 'semas') {
    if (a.fund.key !== 'weak') return null
    return {
      on,
      tip: '신용점수가 70점 이상 올랐거나 840점 이상이면 이자를 0.5%p 낮추는 신청을 할 수 있어요',
      ask: '그동안 신용점수가 70점 이상 올랐거나 840점 이상이 되셨다면 이자를 낮추는 신청을 하실 수 있습니다.',
    }
  }
  if (!KOSME_MOVING.has(a.fund.key)) return null
  const people = countOf(record.employeeCount ?? '')
  const sales = wonOf(usableFactValue(record, 'revenue'))
  if ((people === null || people < 11) && (sales === null || sales < 3_000_000_000)) return null
  return {
    on,
    tip: '직원이 10명 이상 늘었거나, 수출 50만 불 · 매출 30억 이상이면서 20% 넘게 컸으면 이자를 0.1 ~ 0.3%p 낮추는 신청을 할 수 있어요(은행을 거친 대출 · 고정금리는 빠져요)',
    ask: '그동안 직원이 10명 이상 늘었거나 수출 · 매출이 크게 늘었다면 이자를 낮추는 신청을 하실 수 있습니다.',
  }
}
