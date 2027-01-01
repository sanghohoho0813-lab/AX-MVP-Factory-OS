/**
 * D-1066 이 업체에 이미 진행 중이거나 얼마 전에 나온 정책자금 — 맞춤 추천이 같은 자금을 맨 앞에 다시 권하지 않게.
 *
 * 예전에는 12월에 중진공 자금이 나온 업체도 1월 '먼저 제안할 것' 맨 위가 '정책자금 · 추천 기관 중진공' 이었고,
 * 심사 결과를 기다리는 중에도 '정책자금 신청 서류를 보내 주세요' 문구를 권했다 — 고객에게 다시 말하면 우리가 한 일을 모르는 것이 된다.
 *
 * 판정(가능성 · 추천 기관)은 바꾸지 않는다 — 사실 한 줄을 앞에 붙이고, 줄 차례를 뒤로 · 새로 권하는 말을 뺀다.
 * 더 받을 수 있는지는 단정하지 않는다('한도 · 기간부터 확인').
 * 손으로 적은 신청 건 가운데 이름에 자금 · 융자 · 대출 · 보증이 든 것만 본다(지원사업 신청 건 · 이름을 모르는 건은 정책자금이라고 하지 않는다). 순수 함수.
 */
import { isGrantApp, type ClientOpsRecord } from '../types/clientOps'
import { formatKrwCompact } from '../lib/format'
import { josa } from '../lib/josa'
import { depositsOf } from './grants/deposits'
import { sayName } from './sayName'
import { fundDayShort } from './fundDay'

export interface PolicyOngoing {
  /** 준비 중 · 심사 중 · 승인(입금 전) · 나온 지 1년 안 */
  state: 'preparing' | 'waiting' | 'approved' | 'paid'
  /** 우리 화면 카드 한 줄 */
  text: string
  /** 고객 종이(맞춤 진단서)에 판정 대신 적는 한 줄 */
  customer: string
}

const LOAN = /자금|융자|대출|보증/
const GRANT = /지원\s*사업|지원금|보조금|장려금|바우처/
const DAY = 86_400_000
const daysFrom = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY)
const day10 = (v: string | null | undefined): string => (/^\d{4}-\d{2}-\d{2}/.test(String(v ?? '')) ? String(v).slice(0, 10) : '')
/** '12/22' · 해가 다르면 '2026.12.22' */
const when = (d: string, today: string): string => (d.slice(0, 4) === today.slice(0, 4) ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : `${d.slice(0, 4)}.${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`)

export function policyOngoing(record: Pick<ClientOpsRecord, 'fundingApplications'>, today: string): PolicyOngoing | null {
  const apps = (record.fundingApplications ?? []).filter((a) => !!a.fund || (!isGrantApp(a) && LOAN.test(a.programName) && !GRANT.test(a.programName)))
  const name = (a: (typeof apps)[number]) => sayName(a.programName).trim() || '정책자금'
  /** 오래 손대지 않은 진행 중 건은 지금 이야기가 아니다(반년) */
  const fresh = (d: string) => !d || daysFrom(d, today) <= 183
  const paid = apps
    .filter((a) => a.status !== 'rejected' && a.status !== 'given_up')
    .map((a) => ({ a, last: depositsOf(a).at(-1)?.on ?? '' }))
    .filter((x) => x.last && daysFrom(x.last, today) >= 0 && daysFrom(x.last, today) <= 365)
    .sort((x, y) => y.last.localeCompare(x.last))[0]
  const unpaid = apps.filter((a) => !depositsOf(a).length)
  const approved = unpaid.find((a) => a.status === 'selected' && day10(a.resultAt) && fresh(day10(a.resultAt)))
  if (approved) return { state: 'approved', text: `${josa(name(approved), '이/가')} ${when(day10(approved.resultAt), today)} 승인됐어요 — 들어온 뒤에 다음 자금을`, customer: `${name(approved)} — 승인 뒤 입금까지 챙겨 드립니다` }
  const waiting = unpaid.find((a) => (a.status === 'submitted' || a.status === 'reviewing') && fresh(day10(a.submittedAt)))
  if (waiting) return { state: 'waiting', text: `${name(waiting)} 심사 결과를 기다리는 중이에요 — 결과가 나온 뒤에`, customer: `${name(waiting)} — 심사 결과를 기다리고 있습니다` }
  const preparing = unpaid.find((a) => a.status === 'preparing' && fresh(day10(a.updatedAt)))
  if (preparing) return { state: 'preparing', text: `${josa(name(preparing), '을/를')} 신청 준비하는 중이에요${fundDayShort(preparing, today) ? ` · 신청 ${fundDayShort(preparing, today)}` : ''}`, customer: `${name(preparing)} — 신청을 준비하고 있습니다` }
  if (paid) return { state: 'paid', text: `${when(paid.last, today)} ${name(paid.a)}${paid.a.executedAmount ? ` ${josa(formatKrwCompact(paid.a.executedAmount), '이/가')}` : '이'} 나왔어요 — 더 받을 수 있는 한도 · 기간부터 확인`, customer: `${name(paid.a)} — ${when(paid.last, today)}에 받으셨습니다. 더 받을 수 있는지는 확인해 드리겠습니다` }
  return null
}
