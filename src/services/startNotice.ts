/**
 * D-1028 계약 첫 안내 — 계약하고 처음 보내는 한 통. '맡겨 주신 일 · 비용과 내는 때 · 보내 주실 서류 · 입금 계좌'.
 *
 * 계약 완료 창에서 받을 돈 · 업무까지 넣었는데 정작 고객에게는 아무 안내가 없었다 — 무엇을 언제까지 얼마에 하기로 했는지,
 * 어디로 입금하면 되는지를 컨설턴트가 매번 새로 써야 했다.
 *  - 이번 계약 창에서 넣은 것 + 안내를 보내기 전에 수금 탭에서 더한 돈만(contract.start) — 예전 계약의 돈 · 업무를 섞지 않는다. 창을 거치지 않은 계약(옮겨 온 업체 등)에는 뜨지 않는다.
 *  - 금액 · 받을 날은 지금 수금 탭의 줄 그대로(고쳤으면 고친 값 · 지웠으면 빠짐 · 이미 받았으면 '입금 확인했습니다').
 *  - 영업자 수수료 · 내부 메모 · 다음 할 일 · 보험 · 예상 금액 · 결과 약속은 넣지 않는다.
 */
import { keptOf } from './feeRefund'
import { feeRoot, feeSayName } from './feeParts'
import type { ClientOpsRecord, FeeItem } from '../types/clientOps'
import { contractStageOf } from '../types/clientOps'
import { serviceCallName } from '../content/clientOpsCatalog'
import { sayTerms } from './sayName'
import { friendlyDate } from './clientOpsNextAction'
import { openRequests, requestProgress } from './docRequests'
import { workNameKey } from './contractWork'
import { EVERY_WORD, termOf } from './feeEvery'
import { dayWord, monthlySeries, termMonths } from './monthlyFee'
import { START_KEEP_DAYS, dayGap as days } from './contractStart'
import { autoMetOn } from './feeStatus'
import { saidInStart } from './workPromise'

/** 계약일이 이보다 앞이면 예전 계약을 이제 적은 것으로 본다 */
const OLD_CONTRACT_DAYS = 14

const DAY = /^\d{4}-\d{2}-\d{2}$/

export interface StartParts {
  id: string
  /** 창에서 저장한 지 며칠 */
  waited: number
  more: boolean
  /** '벤처인증 — 서류 준비부터 신청까지' */
  works: string[]
  /** 이 글이 말한 마무리 날이 계약할 때 잡은 날과 다르면 — 보낸 표시와 같이 남길 열쇠(services/workPromise saidInStart) */
  goals: string[]
  /** 비용 줄 */
  costs: string[]
  /** '부가세 별도' · '부가세 포함' · '' */
  vat: string
  /** 한 번 받는 돈이 둘 넘으면 합계(원) */
  total: number
  /** 아직 안 받은 줄이 있나 — 있으면 계좌를 같이 */
  owes: boolean
  /** 이 글이 날짜까지 말한 받을 돈 — 같은 날 입금 안내를 따로 보내지 않게(이미 지난 돈은 따로 알린다) */
  told: string[]
  /** D-1139 이 글이 '입금 확인했습니다' 라고 말한 돈 — 따로 또 알리지 않게 */
  paid: string[]
  /** 아직 기다리는 서류(오늘 부탁한 것은 빼고) */
  docs: { label: string; due: string }[]
  /** 이 글로 다시 부탁한 셈인 서류 요청(주시기로 한 날이 없는 것) */
  resend: string[]
  /** 이 글이 같이 말한 서류 요청 전부 */
  asked: string[]
}

/** 그 돈을 언제 내나 — 고객 말로 */
function whenText(f: FeeItem, today: string, met: string): string {
  // 정책자금이 벌써 입금된 돈 — '입금되면' 이라고 하지 않는다(청구 안내가 따로 말한다)
  if (met) return ''
  if (f.conditionKind && f.conditionKind !== 'date' && f.conditionKind !== 'on_contract' && !f.conditionMetAt) {
    if (f.conditionKind === 'project_done') {
      const name = (f.serviceKey && serviceCallName(f.serviceKey)) || ''
      // '벤처인증 잔금 · 벤처인증 일을 마치면' 처럼 같은 이름을 두 번 적지 않는다
      return name && f.label.startsWith(name) ? '일을 마치면' : `${name || '맡겨 주신'} 일을 마치면`
    }
    if (f.conditionKind === 'funding_executed') return '정책자금이 입금되면'
    if (f.conditionKind === 'funding_50m') return '정책자금이 5천만원 이상 입금되면'
    if (f.conditionKind === 'funding_100m') return '정책자금이 1억원 이상 입금되면'
    return sayTerms(f.conditionText)
  }
  if (!DAY.test(f.dueDate)) return ''
  return f.dueDate >= today ? `${friendlyDate(f.dueDate)}까지` : `예정일 ${friendlyDate(f.dueDate)}`
}

/** 이번 계약의 첫 안내에 들어갈 것 — 보낼 때가 아니면 null */
export function startParts(record: ClientOpsRecord, today: string, money: (won: number) => string, skipDocs = false): StartParts | null {
  const start = record.contract?.start
  if (!start || contractStageOf(record.status) !== 'signed') return null
  if (record.notices?.[`start:${start.id}`]) return null
  // 처음 계약인데 계약일이 한참 전이면(예전 계약을 이제 적은 것) 첫 안내가 아니다 · 아직 계약일 전이면 그날부터 이레
  const signed = !start.more && DAY.test(record.contract.signedAt) ? record.contract.signedAt : ''
  if (signed && days(signed, start.on) > OLD_CONTRACT_DAYS) return null
  const waited = days(signed > start.on ? signed : start.on, today)
  if (waited < 0 || waited > START_KEEP_DAYS) return null

  // 맡은 일을 하나라도 벌써 끝냈으면 첫 안내의 때는 지났다 — 마무리 인사 · 청구 안내가 그 자리(한 업체에 두 통 0)
  if (start.works.some((k) => record.services[k]?.status === 'done')) return null

  const proposal = record.sales?.proposal
  const offered = start.offer && proposal?.status === '계약 완료' ? (proposal.lines ?? []) : []
  const goals: string[] = []
  const works = start.works.flatMap((key) => {
    const name = serviceCallName(key)
    const st = record.services[key]?.status
    if (!name || !st || st === 'not_started' || st === 'not_applicable') return []
    const line = offered.find((l) => workNameKey(l.name) === workNameKey(name))
    const say = sayTerms(line?.scope ?? '')
    // D-1126 언제쯤 끝나는지 — 계약할 때 잡은 날(가장 많이 물으신다). 그 뒤 목표일을 옮겼으면 옮긴 날로
    const told = record.services[key]?.told ?? ''
    const due = record.services[key]?.dueDate ?? ''
    const by = told && DAY.test(due) && due > today ? `${friendlyDate(due)}쯤 마무리 예정` : ''
    if (by) goals.push(...saidInStart(key, told, due))
    return [[say ? `${name} — ${say}` : name, by].filter(Boolean).join(' · ')]
  })

  // D-1039 일부만 먼저 받아 나눈 나머지도 이 계약의 돈이다 — 빠지면 고객에게 합계를 적게 말한다
  const once = record.fees.filter((f) => start.fees.includes(feeRoot(f)) && !f.monthly)
  const series = start.monthly.length ? monthlySeries(record, today).filter((s) => start.monthly.includes(s.id)) : []
  // 끝나는 날을 모르면 '언제까지' 를 말하지 않는다 — 열두 달은 우리가 임시로 넣어 둔 줄 수다
  const ends = DAY.test(record.contract.endsAt ?? '') && (record.contract.endsAt ?? '') >= today
  const costs = [
    ...once.flatMap((f) => {
      // 이름이 겹쳐 붙은 번호('계약금 (2)')는 우리끼리 쓰는 표시다
      const label = feeSayName(f.label).replace(/\s*\(\d+\)$/, '').trim() || '대금'
      const amount = f.amount && f.amount > 0 ? ` ${money(f.amount)}` : ''
      // D-1050 다 돌려드린 돈을 '입금 확인했습니다' 라고 쓰지 않는다
      if (f.receivedAt && f.amount && keptOf(f) === 0) return []
      if (f.receivedAt) {
        // 일부를 돌려드렸으면 그 사실도 — 적힌 금액을 다 받은 것으로 읽히지 않게
        const back = f.amount ? f.amount - (keptOf(f) ?? f.amount) : 0
        return [`${label}${amount} · ${friendlyDate(f.receivedAt)} 입금 확인했습니다${back > 0 ? ` (그 가운데 ${money(back)} 돌려드림)` : ''}`]
      }
      const when = whenText(f, today, f.conditionMetAt ? '' : autoMetOn(f.conditionKind, record.fundingApplications, f.conditionFrom))
      return amount || when ? [`${label}${amount}${when ? ` · ${when}` : ''}`] : []
    }),
    ...series.map((s) => {
      const first = s.fees[0]?.dueDate ?? ''
      const tail = s.fees[s.fees.length - 1]
      const [ly, lm] = s.last.split('-').map(Number)
      // 석 달 · 반년 · 해마다 받는 돈은 마지막으로 받는 달이 일이 끝나는 때로 읽힌다 — 어느 때 치까지인지로
      const upTo = s.every === 1 ? `${ly}년 ${lm}월까지` : s.every === 12 ? `${termOf(tail.label)}까지` : `${termMonths(tail)[0].slice(0, 4)}년 ${termOf(tail.label)}까지`
      const every = EVERY_WORD[s.every]
      return `${s.name} ${every} ${money(s.amount)} · ${first ? `${friendlyDate(first)}부터 ` : ''}${s.every === 1 ? `매달 ${dayWord(s.day)}` : every}${ends && s.fees.length > 1 && ly ? ` (${upTo})` : ''}`
    }),
  ]
  if (!works.length && !costs.length) return null

  const paid = once.filter((f) => f.amount && f.amount > 0)
  const reqs = skipDocs ? [] : openRequests(record).filter((r) => (r.resentAt || r.sentAt) !== today)
  const waiting = reqs.map((req) => ({ req, p: requestProgress(record, req, today) })).filter((x) => x.p.pending.length > 0)
  const docs: StartParts['docs'] = []
  for (const { p } of waiting) for (const v of p.pending) if (!docs.some((d) => d.label === v.item.label)) docs.push({ label: v.item.label, due: p.due })
  return {
    id: start.id,
    waited,
    more: !!start.more,
    works,
    goals,
    costs,
    vat: offered.length ? (/부가(?:가치)?세\s*(별도|포함)/.exec(proposal?.terms ?? '')?.[1] ?? '') : '',
    total: paid.length > 1 && paid.length === once.length ? paid.reduce((n, f) => n + (f.amount ?? 0), 0) : 0,
    owes: once.some((f) => !f.receivedAt) || series.some((s) => s.got < s.fees.length),
    paid: once.filter((f) => f.receivedAt && keptOf(f) !== 0).map((f) => f.id),
    told: once.filter((f) => !f.receivedAt && DAY.test(f.dueDate) && f.dueDate >= today).map((f) => f.id),
    docs,
    resend: waiting.filter((x) => !x.p.due).map((x) => x.req.id),
    asked: waiting.map((x) => x.req.id),
  }
}

/** 계약을 저장한 바로 뒤 — 알림에 [첫 안내 보기] 를 붙일까 */
export const hasStartNotice = (record: ClientOpsRecord, today: string): boolean => startParts(record, today, String) !== null

/** 인사 줄 다음부터 끝까지 */
export function startBody(p: StartParts, account: string, money: (won: number) => string, upload: readonly string[]): string[] {
  const due = (d: string) => (d ? ` (${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일까지)` : '')
  return [
    p.more ? '이번에도 맡겨 주셔서 감사합니다. 새로 맡겨 주신 내용을 정리해 드립니다.' : '함께하게 되어 감사합니다. 말씀 나눈 내용을 정리해 드립니다.',
    ...(p.works.length ? ['', '■ 맡겨 주신 일', ...p.works.map((w) => `- ${w}`), ...(p.works.some((w) => w.endsWith('쯤 마무리 예정')) ? ['(필요한 자료가 제때 모였을 때의 날짜입니다. 심사가 있는 일은 기관 사정에 따라 달라질 수 있습니다.)'] : [])] : []),
    ...(p.costs.length ? ['', `■ 비용${p.vat ? ` (부가세 ${p.vat})` : ''}`, ...p.costs.map((c) => `- ${c}`), ...(p.total ? [`합계 ${money(p.total)}`] : [])] : []),
    ...(p.owes && account ? ['', '■ 입금 계좌', account] : []),
    ...(p.docs.length ? ['', '■ 보내 주실 서류', ...p.docs.map((d) => `- ${d.label}${due(d.due)}`), ...upload] : []),
    '',
    '궁금하신 점은 언제든 편하게 말씀해 주세요. 감사합니다.',
  ]
}
