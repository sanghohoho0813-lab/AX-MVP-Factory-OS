/**
 * D-640 업체 1년 자금 일정표 — 이번 달부터 12개월, 이 업체가 언제 무엇을 하면 되는지 한 장. 순수 함수 · 규칙(LLM 0).
 *
 * 새로 판정하지 않는다 — 이미 있는 것을 달력에 놓기만 한다(D-618 판정은 한 곳):
 *  1. 기한(buildClientSchedule 그대로) — 지원사업 · 정책자금 신청 마감 · 결과 발표 · 서류 만료 · 임원 중임 등기 · 도구 기한(고용지원금 회차 · 연구소 사후관리)
 *     고객 종이라 수수료(수금) · 내부 다음 약속 · 우리 업무 마감은 넣지 않는다(진단서 D-352 와 같은 기준).
 *     D-1094 도구 기한도 고르고 다듬는다 — 우리 글 올리는 날 · 우리 상담 일정 · 예상 금액 · 직원 이름 · '서류 0/10' 은 대표님 종이에 나가지 않는다.
 *  2. 이 업체에 맞는 공고(matchesFor — 조건 맞음 · 확인 필요) 마감 — 이미 신청 건으로 잡힌 공고는 한 번만.
 *  2-0. D-1092 공고가 아직 없는 올해 사업(season) — 정부 통합공고에 적힌 때.
 *  2-1. D-641 작년에 떨어진 사업 — 다시 올라온 공고 마감 또는 작년 그 달의 '다시 도전 · 공고 확인'(짐작 · 까닭은 쓰지 않는다).
 *  3. 먼저 제안할 것(buildInsights 의 가능성 높음 · 검토해 볼 만함) — 이번 달에 시작할 일.
 *     세액공제 · 감면이 걸린 판정은 신고 달(법인 3월 31일 · 개인 5월 31일 — 12월 결산 기준)에 '반영 확인'.
 *     판정에 'n년분 경정청구' 가 있으면 그 경정청구 마감(법정신고기한 뒤 5년 — 국세기본법 제45조의2)이 12개월 안이면 '놓치면 끝나는 기한'.
 *     정책자금이 제안이면 그해 공고의 실제 접수일(D-1084 — 진단 화면 · 목록과 같은 `kosmeClients` 판정) · 다음 해 공고 · 첫 신청은 짐작한 때로.
 *     곧 넘는 문턱(`Insight.soon`)은 그날에 — 고객에게 해도 되는 글(`soon.customer`)이 있을 때만(대표 나이 문턱은 비어 있다).
 *  4. D-1084 해마다 돌아오는 날(`yearDates` — 부가세 · 법인세/종합소득세 · 중간예납 · 총회 · 새 재무제표 · 결산 전) — 법 조문으로 확인한 날만.
 *  글은 고객 말로(`customerLine`) — '직원 수만 넣으면 바로 판정돼요' 같은 우리 화면 말이 종이에 찍히지 않게.
 *  선정 · 승인을 약속하지 않는다. 짐작한 때(해마다 · 결산 기준)는 approx 로 표시해 '확인' 이라고 쓴다.
 */
import { contractStageOf, type ClientOpsRecord, type FundingApplication } from '../types/clientOps'
import { companyWho, customerWho } from './customerWho'
import type { Insight } from './clientInsights'
import type { GrantMatch } from './grants/grantMatch'
import { buildClientSchedule, type ScheduleEvent } from './clientOpsSchedule'
import { businessTypeOf } from '../tools/shared/clientPrefill'
import { expectedRetryMonth, isRetryable, rejectedTwinOf, retryHits } from './grants/grantRetry'
import { applicationFor } from './grants/grantApply'
import { customerAction, customerLine, customerText } from './customerLine'
import { usableFactValue } from './customerFacts'
import { nextAgm } from './agm'
import { filingCheckOf } from './filingCheck'
import { filingDate, refundDeadline, yearDatesOf } from './yearDates'
import { vatTraceOf } from './yearDocs'
import { settleMonthOf } from './fiscalMonth'
import { kosmeClients } from './kosmeClients'
import { KOSME_FIRST_ROUNDS, KOSME_SOURCE, KOSME_YEAR } from '../tools/policyFunding/kosme/notice2027'
import { kosmeInYear, kosmeOpensText, kosmeRoundOf } from '../tools/policyFunding/kosme/judge'
import { SEMAS_FUNDS, SEMAS_SOURCE, type SemasFundKey } from '../tools/policyFunding/semas/notice2027'
import { semasInYear } from '../tools/policyFunding/semas/judge'
import { planDates } from './hirePlan'

export type YearItemKind = 'deadline' | 'grant' | 'propose' | 'tax' | 'care'

export interface YearItem {
  id: string
  /** 'YYYY-MM' */
  month: string
  /** 'YYYY-MM-DD' — 달 안 아무 때나 하면 되는 일은 '' */
  date: string
  kind: YearItemKind
  title: string
  detail: string
  /** 지나면 신청 · 청구할 수 없는 기한 */
  hard: boolean
  /** 이미 지난 기한(30일 안) — 이번 달 맨 위에 '늦음' */
  late: boolean
  /** 짐작한 때(해마다 · 12월 결산 기준) — '확인' 이라고 쓴다 */
  approx: boolean
  /** 세무서에 내는 날 — 할 일로 미리 골라 두지 않는다 */
  office?: boolean
  /** 화면에서 누르면 갈 곳(종이에는 없음) */
  path: string
}

export interface YearMonth {
  /** 'YYYY-MM' */
  key: string
  /** '11월' · 해가 바뀌면 '2027년 1월' */
  label: string
  items: YearItem[]
  hardCount: number
}

export interface YearPlan {
  companyName: string
  /** 부르는 말('가람정밀(주) 대표님') */
  who?: string
  /** '2026년 11월 ~ 2027년 10월' */
  range: string
  months: YearMonth[]
  total: number
  hardCount: number
  notes: string[]
}

const ymOf = (d: string) => d.slice(0, 7)
function addMonths(ym: string, n: number): string {
  const y = Number(ym.slice(0, 4))
  const m = Number(ym.slice(5, 7)) - 1 + n
  const yy = y + Math.floor(m / 12)
  const mm = ((m % 12) + 12) % 12
  return `${yy}-${String(mm + 1).padStart(2, '0')}`
}
const monthName = (ym: string, withYear: boolean) => `${withYear ? `${Number(ym.slice(0, 4))}년 ` : ''}${Number(ym.slice(5, 7))}월`
const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}

/** 고객 종이에 넣는 기한만 — 수금 · 내부 다음 약속 · 우리 업무 마감은 뺀다(임원 중임 등기는 업체 일이라 넣는다) */
function customerEvent(e: ScheduleEvent): boolean {
  if (e.kind === 'payment' || e.kind === 'next') return false
  if (e.kind === 'task') return e.id.includes(':officer:')
  return true
}

/** 회사가 관공서 · 기관에 내거나 갱신하는 날을 세는 도구만 — 글 올리는 날(content) · 우리 메모는 대표님 일정이 아니다 */
const OFFICE_TOOLS = new Set(['employment', 'situation-plan', 'labcare', 'cert-os', 'startup-tax', 'tax'])
/** 도구 기한 한 줄을 고객 글로 — 넣지 않을 것이면 null */
function toolLine(record: ClientOpsRecord, e: ScheduleEvent): { title: string; detail: string; approx: boolean } | null {
  const [resultId, at] = e.id.slice(`${record.id}:tool:`.length).split(/:(?=\d+$)/)
  const result = record.toolResults.find((r) => r.id === resultId)
  const d = result?.deadlines[Number(at)]
  if (!result || !d || !OFFICE_TOOLS.has(result.toolKey) || /상담/.test(d.title)) return null
  const money = result.toolKey === 'employment' || result.toolKey === 'situation-plan'
  // '… 신청(720만원)' · '… 지급 신청 — 홍길동' — 금액은 정해진 것이 아니고 이름은 적을 까닭이 없다
  const title = d.title
    .replace(/\s*\([^()]*\d\s*(?:억|만|천)?\s*원[^()]*\)/g, '')
    .replace(money ? /\s+—\s+[^—]*$/ : /$^/, '')
    .replace(/검토 · /, '')
    .trim()
  return { title: customerText(title), detail: money ? '' : customerLine(d.note ?? ''), approx: / 검토 · /.test(d.title) }
}

/** 정책자금 건(자금을 골라 준비 중) — 첫 신청이 지나도 매월 초에 다시 받는다. 여는 날은 마감이 아니다 */
function fundAppLine(a: FundingApplication, today: string, start: string): { date: string; month: string; title: string; detail: string; approx?: boolean } | null {
  const open = a.applyOpenDate ?? ''
  const due = a.applyDueDate
  if (a.fund?.org === 'semas') return open >= today ? { date: open, month: ymOf(open), title: `${a.programName} 접수 시작`, detail: '예산이 다 쓰이면 끝나요 · 서류를 미리' } : null
  if (due >= today && due) return { date: open > today ? open : due, month: ymOf(due), title: `${a.programName} 첫 신청${open ? `(${md(open)} ~ ${md(due)})` : ''}`, detail: '누리집에서 대표님이 직접 · 그 뒤로는 매월 초' }
  const month = addMonths(start, 1)
  return Number(month.slice(0, 4)) === KOSME_YEAR ? { date: '', month, title: `${a.programName} 신청`, detail: '신청은 매월 초 · 날짜는 중진공 누리집에서 확인해요', approx: true } : null
}

export { refundDeadline }

/**
 * D-1084 정책자금 신청하는 때 — 그해 공고에서 확인한 날만(중진공 첫 신청 · 소상공인 자금이 열리는 날), 그 뒤는 '매월 초' 라고만.
 * 맞는 자금인지는 진단 화면 · 목록과 같은 판정(`kosmeClients`)을 읽는다. 그 자금 신청을 이미 잡아 두었으면 그 건의 기한이 말한다.
 */
function fundDates(record: ClientOpsRecord, today: string, start: string, endYm: string): { id: string; date: string; month: string; title: string; detail: string; approx?: boolean }[] {
  const out: { id: string; date: string; month: string; title: string; detail: string; approx?: boolean }[] = []
  const going = record.fundingApplications.filter((a) => a.status !== 'rejected' && a.status !== 'given_up').map((a) => a.programName)
  const started = (name: string) => going.some((g) => g.includes(name))
  const day = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`

  const k = kosmeInYear(today) ? kosmeClients([record], today, 'kosme').open[0] : undefined
  if (k?.fund && !started(k.fund)) {
    const address = usableFactValue(record, 'businessAddress')
    const round = kosmeRoundOf(address)
    const last = round?.to ?? KOSME_FIRST_ROUNDS.metro.to
    if (today <= last) {
      const from = round && today < round.from ? round.from : ''
      out.push({
        id: 'pf:kosme',
        date: from || (round?.to ?? ''),
        month: ymOf(last),
        title: round ? `중진공 ${k.fund} 첫 신청(${md(round.from)} ~ ${md(round.to)})` : `중진공 ${k.fund} 첫 신청`,
        detail: round ? '누리집에서 대표님이 직접 · 그 뒤로는 매월 초' : kosmeOpensText(today),
      })
    } else {
      const month = addMonths(start, 1)
      if (month < endYm && Number(month.slice(0, 4)) === KOSME_YEAR) out.push({ id: 'pf:kosme', date: '', month, title: `중진공 ${k.fund} 신청`, detail: '신청은 매월 초 · 날짜는 중진공 누리집에서 확인해요', approx: true })
    }
  }
  const s = semasInYear(today) ? kosmeClients([record], today, 'semas').open[0] : undefined
  if (s?.fundKey && !started(s.fund)) {
    const on = SEMAS_FUNDS[s.fundKey as SemasFundKey]?.opensOn ?? ''
    if (on >= today) out.push({ id: 'pf:semas', date: on, month: ymOf(on), title: `소상공인 ${s.fund} 접수 시작`, detail: '예산이 다 쓰이면 끝나요 · 서류를 미리' })
  }

  // 다음 해 — 공고는 12월, 첫 신청은 1월(2027년분이 그랬다). 날짜는 그해 공고에서
  for (let i = 0; i < 12; i += 1) {
    const month = addMonths(start, i)
    const next = Number(month.slice(0, 4)) + 1
    if (month.endsWith('-12') && next !== KOSME_YEAR)
      out.push({ id: 'pf:notice', date: '', month, title: `${next}년 정책자금 공고`, detail: `${KOSME_YEAR}년 공고는 ${day(KOSME_SOURCE.on)}(중진공) · ${Number(SEMAS_SOURCE.on.slice(8))}일(소상공인)에 나왔어요`, approx: true })
    if (month.endsWith('-01') && i > 0)
      out.push({ id: 'pf:new-year', date: '', month, title: '새해 정책자금 첫 신청', detail: '연초에 그해 예산이 열려요 · 서류를 미리', approx: true })
  }
  return out
}

const TAX_KEYS = new Set(['startup-tax', 'labcare', 'employment'])

export function buildYearPlan(record: ClientOpsRecord, insights: readonly Insight[], matches: readonly GrantMatch[], today: string, season: readonly GrantMatch[] = []): YearPlan {
  const start = ymOf(today)
  const endYm = addMonths(start, 12) // 이 달 1일 전까지
  const inWindow = (d: string) => d >= `${start}-01` && ymOf(d) < endYm
  const type = businessTypeOf(record)
  const items: YearItem[] = []
  const push = (x: Omit<YearItem, 'month' | 'late' | 'approx' | 'path' | 'hard'> & Partial<Pick<YearItem, 'late' | 'approx' | 'path' | 'hard' | 'office'>> & { month?: string }) =>
    items.push({ late: false, approx: false, path: '', hard: false, ...x, month: x.month ?? ymOf(x.date) })

  // 1. 기한 — 지난 것은 30일 안 · 안 끝낸 것만 이번 달 맨 위로
  const events = buildClientSchedule(record, today).filter(customerEvent)
  const appTitles = new Set<string>()
  for (const a of record.fundingApplications) {
    if (!a.fund || !(a.status === 'watching' || a.status === 'preparing')) continue
    const x = fundAppLine(a, today, start)
    if (x && x.month < endYm) push({ id: `pf:app:${a.id}`, kind: 'deadline', path: `/ops/clients/${record.id}?tab=funding`, ...x })
  }
  for (const e of events) {
    if (e.done) continue
    const app = e.kind === 'funding' ? record.fundingApplications.find((a) => e.id.endsWith(`:${a.id}`)) : undefined
    // 자금을 골라 준비 중인 정책자금 건은 위에서 한 줄로 적었다(결과 발표일은 아래에서)
    const after = e.id.includes(':funding-after:')
    if (app?.fund && !after && !e.id.includes(':funding-result:')) continue
    if (e.kind === 'funding') appTitles.add(e.title.trim())
    const tool = e.kind === 'tool' ? toolLine(record, e) : null
    if (e.kind === 'tool' && !tool) continue
    const late = (e.daysLeft ?? 0) < 0
    if (late && (e.daysLeft ?? 0) < -30) continue
    if (!late && !inWindow(e.date)) continue
    const hard = after ? e.hard === true : e.kind === 'funding' ? !e.title.startsWith('결과 발표') : e.hard === true || e.id.includes(':officer:')
    push({
      id: `ev:${e.id}`,
      date: late ? '' : e.date,
      month: late ? start : ymOf(e.date),
      kind: 'deadline',
      title: tool?.title ?? e.title,
      detail: [late ? `${md(e.date)} 지났어요` : '', detailOf(e, tool, app)].filter(Boolean).join(' · '),
      hard,
      late,
      // 이자 낮추기는 '해당되는지 같이 확인' 까지다 — 정해진 기한처럼 적지 않는다
      approx: tool?.approx ?? e.id.includes(':funding-after:rate:'),
      path: `/ops/clients/${record.id}?tab=${e.kind === 'document' ? 'docs' : e.kind === 'funding' ? 'funding' : 'smart'}`,
    })
  }

  // 2. 맞는 공고 마감 — 조건 맞음 먼저 · 많아야 6건 · 이미 신청 건으로 잡힌 공고는 빼고
  let grantCount = 0
  for (const m of matches) {
    if (grantCount >= 6) break
    if (m.verdict !== 'fit' && m.verdict !== 'check') continue
    const n = m.notice
    if (!n.applyEnd || !inWindow(n.applyEnd) || n.applyEnd < today) continue
    if (appTitles.has(n.title.trim())) continue
    grantCount += 1
    push({
      id: `gr:${n.id}`,
      date: n.applyEnd,
      kind: 'grant',
      title: `${clip(n.title, 46)} 마감`,
      detail: [n.amountText, m.verdict === 'fit' ? '' : '신청 조건을 함께 확인해요'].filter(Boolean).join(' · '),
      hard: true,
      path: `/grants?open=${encodeURIComponent(n.id)}`,
    })
  }

  // 2-0. D-1092 공고가 아직 없는 올해 사업 — 정부 통합공고에 적힌 때에(달만 적힌 것은 '확인') · 많아야 4건
  const seasonTwins = new Set<string>()
  let seasonCount = 0
  for (const m of season) {
    const n = m.notice
    if (seasonCount >= 4) break
    if (n.source !== 'season' || n.untilSpent || applicationFor(record, n) || (n.realId && items.some((x) => x.id === `gr:${n.realId}`))) continue
    const day = n.applyStart > today ? n.applyStart : n.applyEnd
    const month = day ? ymOf(day) : (n.opensMonth ?? '') < start ? start : (n.opensMonth ?? '')
    if (!month || month >= endYm || (day && day < today)) continue
    const twin = rejectedTwinOf(record, n)
    if (twin) seasonTwins.add(twin.id)
    seasonCount += 1
    push({
      id: `se:${n.id}`,
      date: day,
      month,
      kind: 'grant',
      title: day ? `${clip(n.title, 40)} ${n.applyStart > today ? `접수 시작${n.applyEnd ? `(~ ${md(n.applyEnd)})` : ''}` : '마감'}` : `${clip(n.title, 40)} ${n.opensWord ?? '접수'} 예정${n.opensUntil && n.opensUntil !== n.opensMonth ? `(${Number(n.opensMonth?.slice(5))} ~ ${Number(n.opensUntil.slice(5))}월)` : ''}`,
      detail: [twin ? '다시 도전' : '', '신청 조건을 함께 확인하고 서류부터 미리'].filter(Boolean).join(' · '),
      approx: !day,
      hard: Boolean(day && n.applyStart <= today),
      path: `/ops/clients/${record.id}?tab=smart`,
    })
  }

  // 2-1. D-641 작년에 떨어진 사업 — 다시 올라왔으면 그 공고 마감('다시 도전' · 전국 공통 공고라도), 아직이면 작년 그 달에 '공고 확인'(짐작).
  //      고객 종이라 떨어진 까닭은 쓰지 않는다. 다시 도전을 접은 건 · 이미 다시 신청 중인 건은 빼고.
  const hits = retryHits(record, matches)
  const hitApp = new Set(hits.map((h) => h.app.id))
  for (const h of hits) {
    const n = h.match.notice
    const prev = items.find((x) => x.id === `gr:${n.id}`)
    if (prev) {
      prev.detail = ['다시 도전', prev.detail].filter(Boolean).join(' · ')
      continue
    }
    const end = n.applyEnd && n.applyEnd >= today && inWindow(n.applyEnd) ? n.applyEnd : ''
    push({
      id: `rt:${n.id}`,
      date: end,
      month: end ? ymOf(end) : start,
      kind: 'grant',
      title: `${clip(n.title, 40)} ${end ? '마감' : '— 다시 올라왔어요'}`,
      detail: ['다시 도전', n.amountText].filter(Boolean).join(' · '),
      hard: Boolean(end),
      path: `/grants?open=${encodeURIComponent(n.id)}`,
    })
  }
  for (const app of record.fundingApplications) {
    if (!isRetryable(app) || hitApp.has(app.id) || seasonTwins.has(app.id)) continue
    // 같은 사업으로 이미 다시 신청 중이면(이 건 뒤에 만든 진행 중인 건) 빼기
    if (record.fundingApplications.some((l) => l.retryOf === app.id && l.status !== 'rejected' && l.status !== 'given_up')) continue
    const ym = expectedRetryMonth(app, today)
    if (!ym || ym < start || ym >= endYm) continue
    push({
      id: `ra:${app.id}`,
      date: '',
      month: ym,
      kind: 'grant',
      title: `${clip(app.programName || '지원사업', 40)} — 다시 도전 · 공고 확인`,
      detail: '해마다 비슷한 때 공고가 나와요 — 지난번 부족했던 점부터 미리',
      approx: true,
      path: `/ops/clients/${record.id}?tab=funding`,
    })
  }

  // 3. 먼저 제안할 것 — 이번 달 시작 · 세액공제는 신고 달 · 경정청구 마감 · 정책자금은 새해 공고
  const picks = insights.filter((i) => (i.tone === 'good' || i.tone === 'maybe') && !i.busy && i.key !== 'grants' && i.key !== 'cretop')
  const taxBits: string[] = []
  for (const p of picks) {
    push({
      id: `pk:${p.key}`,
      date: '',
      month: start,
      kind: 'propose',
      // 할 일 문장이 없는 제안은 제목을 짧게('연구소 검토') — 긴 판정 문장은 아래 한 줄로
      // D-1084 글은 고객 말로 — 우리 화면 안내('… 넣으면 바로 판정돼요')는 종이에 쓰지 않는다
      title: clip(customerAction(p.action), 60) || `${p.label} 검토`,
      detail: [p.amount ? customerText(p.amount) : '', customerAction(p.action) ? '' : clip(customerLine(p.headline), 70)].filter(Boolean).join(' · '),
      path: p.openPath,
    })
    // D-1084 곧 넘는 문턱은 그날에 — 고객에게 해도 되는 글이 있을 때만(대표 나이 문턱은 비어 있다)
    if (p.soon?.customer && inWindow(p.soon.on) && p.soon.on >= today)
      push({ id: `sn:${p.key}`, date: p.soon.on, kind: 'propose', title: `${p.soon.customer.replace(/^20\d{2}\.\d{1,2}\.\d{1,2}\s+/, '')} ${p.label} 검토`, detail: '이날이 지나면 조건이 달라져요', path: p.openPath })
    const refund = /(\d{4})년분\s*경정청구/.exec(`${p.action ?? ''} ${p.headline}`)
    if (refund) {
      const due = refundDeadline(Number(refund[1]), type)
      if (inWindow(due) && due >= today)
        push({ id: `rf:${p.key}:${refund[1]}`, date: due, kind: 'tax', title: `${refund[1]}년분 경정청구 마감 — ${p.label}`, detail: '신고기한 뒤 5년이 지나면 돌려받을 수 없어요(12월 결산 기준 · 세무사 확인)', hard: true, approx: type === '', path: p.openPath })
    }
    if (TAX_KEYS.has(p.key) && (p.key !== 'employment' || /세액공제/.test(`${p.action ?? ''} ${p.headline} ${p.detail}`))) taxBits.push(p.key === 'startup-tax' ? '창업감면' : p.key === 'labcare' ? '연구개발비 세액공제' : '통합고용세액공제')
  }
  const settle = type === 'corporation' ? settleMonthOf(record) : null
  const filing = filingDate(type, today, usableFactValue(record, 'establishedAt'), settle)
  if (inWindow(filing.date) && (taxBits.length || type)) {
    const bits = [...new Set(taxBits)]
    push({
      id: bits.length ? 'tx:filing' : 'yd:filing',
      date: filing.date,
      kind: 'tax',
      title: bits.length ? `${filing.name} — 반영 확인: ${bits.join(' · ')}` : filing.name,
      detail: bits.length ? `신고서에 빠지지 않게 세무사와 미리${type === 'individual' ? ' · 성실신고확인 대상이면 6월 30일까지예요' : ''}` : type === 'individual' ? '성실신고확인 대상이면 6월 30일까지예요' : '지난 결산으로 신고해요 · 신고 전에 재무제표를 함께 봐요',
      approx: bits.length > 0 || (type !== 'individual' && !settle),
      office: bits.length === 0,
      // D-1101 계약 고객이면 세무사께 전할 글로 바로
      ...(contractStageOf(record.status) === 'signed' && filingCheckOf(record, today)?.items.length ? { path: `/?greet=tax&only=${encodeURIComponent(record.id)}` } : {}),
    })
  }

  const fund = picks.find((p) => p.key === 'policy-funding')
  if (fund) for (const x of fundDates(record, today, start, endYm)) push({ ...x, kind: 'propose', path: fund.openPath })

  // 3-1. D-1107 들은 채용 · 정규직 전환 · 육아휴직 계획 — 그달에 '먼저 신청할 것부터'
  for (const d of planDates(record, today)) {
    if (d.on < today && !d.loose) continue
    const month = ymOf(d.on)
    if (month < start || month >= endYm) continue
    push({ id: `hp:${d.id}`, date: d.loose ? '' : d.on, month, kind: d.hard ? 'deadline' : 'propose', title: d.title, detail: d.detail, hard: d.hard, path: `/ops/clients/${record.id}?hire=1` })
  }

  // 4. 해마다 돌아오는 날
  const trace = vatTraceOf(record)
  const agm = contractStageOf(record.status) === 'signed' ? nextAgm(record, today) : null
  for (const d of yearDatesOf(
    {
      type,
      companyName: record.companyName,
      industry: `${record.industry ?? ''} ${record.businessCategory ?? ''} ${record.businessItem ?? ''}`.trim(),
      establishedAt: usableFactValue(record, 'establishedAt'),
      vatSeen: trace.seen,
      vatFreeSeen: trace.exempt,
      settle,
    },
    today,
    endYm,
  ))
    push({ ...d, id: `yd:${d.id}`, kind: d.office ? 'tax' : 'care', ...(agm && d.id.startsWith('meet') && d.month === ymOf(agm.by) ? { path: `/?greet=agm&only=${encodeURIComponent(record.id)}` } : {}) })

  // 달마다 — 늦음 → 날짜순 → 달 안 아무 때나
  const months: YearMonth[] = []
  const said = new Set<string>()
  for (let i = 0; i < 12; i += 1) {
    const key = addMonths(start, i)
    const list = items
      .filter((x) => x.month === key)
      // 같은 달에 같은 글이 두 번(도구 결과를 두 번 붙인 것)은 한 줄만
      .filter((x) => !said.has(`${key}|${x.date}|${x.title}`) && !!said.add(`${key}|${x.date}|${x.title}`))
      .sort((a, b) => Number(b.late) - Number(a.late) || (a.date || '9999').localeCompare(b.date || '9999') || Number(b.hard) - Number(a.hard))
    months.push({ key, label: monthName(key, i === 0 || key.endsWith('-01')), items: list, hardCount: list.filter((x) => x.hard).length })
  }
  const last = addMonths(start, 11)
  return {
    companyName: record.companyName || '(이름 없음)',
    who: record.companyName ? companyWho(record) : customerWho(record),
    range: `${monthName(start, true)} ~ ${monthName(last, true)}`,
    months,
    total: months.reduce((n, m) => n + m.items.length, 0),
    hardCount: months.reduce((n, m) => n + m.hardCount, 0),
    notes: [
      '날짜는 공고 · 서류 · 등기 · 세법에 적힌 날이에요. \'확인\' 이라고 쓴 때는 해마다 비슷한 때이거나 12월 결산으로 본 날이라 공고 · 세무사와 한 번 더 확인해요.',
      '선정 · 승인 · 환급을 약속하는 일정이 아니에요.',
    ],
  }
}

/** 기한 한 줄의 설명 — 신청 건은 기관과 시각만(우리가 모은 서류 수는 우리 진행 상황이다) */
function detailOf(e: ScheduleEvent, tool: { detail: string } | null, app: FundingApplication | undefined): string {
  if (tool) return tool.detail
  if (app) return [app.institution || '', app.applyDueTime && e.title === app.programName ? `${app.applyDueTime} 마감` : ''].filter(Boolean).join(' · ')
  return e.detail
}

const md = (d: string) => (d ? `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}` : '')

/** 한 줄 글 — 화면 · 종이 · 카톡이 같은 글 */
export function yearItemText(x: YearItem): string {
  const when = x.late ? '지난 기한 · ' : x.date ? `${md(x.date)} ` : ''
  const tail = x.hard ? ' (놓치면 끝)' : x.approx ? ' (확인)' : ''
  return `${when}${x.title}${tail}`
}

/**
 * 고객 종이 · 카톡에 실을 줄 — 신청 마감이 지난 신청 건은 뺀다(냈는지 아직 안 적은 우리 쪽 확인거리다 — 확인함이 '신청서를 냈나요?' 로 묻는다).
 */
export const paperItems = (items: readonly YearItem[]): YearItem[] => items.filter((x) => !(x.late && /^ev:.*:funding(?:-after)?:/.test(x.id)))

/** 카톡 요약 — 일이 있는 달만 */
export function yearPlanKakao(p: YearPlan, sender = ''): string {
  const lines = [`${p.who || `${p.companyName} 대표님`}, 앞으로 1년 자금 일정을 정리했어요(${p.range}).`]
  for (const m of p.months) {
    const items = paperItems(m.items)
    if (!items.length) continue
    lines.push('', `[${m.label}]`)
    for (const x of items) lines.push(`· ${yearItemText(x)}`)
  }
  if (p.total === 0) lines.push('', '지금은 정해진 기한이 없어요 — 공고가 나오면 바로 알려 드릴게요.')
  lines.push('', ...p.notes.map((n) => `※ ${n}`))
  if (sender) lines.push('', sender)
  return lines.join('\n')
}

/* ------------------------------------------------------------------ */
/* D-642 1년 일정표 → 할 일(업무 일기 '다음 할 일')                      */
/* ------------------------------------------------------------------ */

export interface YearTodo {
  itemId: string
  /** 업무 일기에 적을 글 — 같은 글이 이미 있으면 다시 걸지 않는다 */
  content: string
  /** 할 일 날(YYYY-MM-DD · 토 · 일은 피한다) */
  dueDate: string
  /** 처음부터 골라 둘 것 — 놓치면 끝인 일 · 이번 달 · 다음 달 일 */
  preselect: boolean
}

const dayAdd = (ymd: string, n: number) => {
  const t = Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10))) + n * 86_400_000
  return new Date(t).toISOString().slice(0, 10)
}
const dow = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay()
/** 토 · 일이면 앞 금요일로(오늘보다 앞이면 다음 월요일로) */
function weekdayNear(ymd: string, today: string): string {
  const d = dow(ymd)
  if (d !== 0 && d !== 6) return ymd
  const back = dayAdd(ymd, d === 6 ? -1 : -2)
  return back >= today ? back : dayAdd(ymd, d === 6 ? 2 : 1)
}
const monthAdd = (ym: string, n: number) => {
  const y = Number(ym.slice(0, 4))
  const m = Number(ym.slice(5, 7)) - 1 + n
  return `${y + Math.floor(m / 12)}-${String((((m % 12) + 12) % 12) + 1).padStart(2, '0')}`
}

/**
 * 일정표 한 줄 → 할 일 한 줄. 기한이 있는 일은 기한 1주 전(지났으면 오늘) · 지난 일은 오늘 ·
 * 달 안 아무 때나인 일은 이번 달이면 3일 뒤 · 다음 달부터는 그달 첫 평일. 글은 '업체 · 일 — 마감 M.D 전에'.
 */
export function yearTodoOf(x: YearItem, companyName: string, today: string): YearTodo {
  const co = companyName.trim() || '업체'
  let due: string
  let content: string
  if (x.late) {
    due = weekdayNear(today, today)
    content = `${co} · ${x.title} — 늦었어요, 오늘 확인`
  } else if (x.date) {
    const before = dayAdd(x.date, -7)
    due = weekdayNear(before > today ? before : today, today)
    if (due > x.date) due = x.date
    content = `${co} · ${x.title}${x.hard ? ` — 마감 ${md(x.date)} 전에` : ` (${md(x.date)})`}`
  } else {
    const thisMonth = today.slice(0, 7)
    due = x.month <= thisMonth ? weekdayNear(dayAdd(today, 3), today) : weekdayNear(`${x.month}-01`, `${x.month}-01`)
    content = `${co} · ${x.title}`
  }
  const soon = x.month <= monthAdd(today.slice(0, 7), 1)
  return { itemId: x.id, content, dueDate: due, preselect: !x.office && (x.hard || x.late || soon) }
}

/** 고를 목록 — 놓치면 끝 · 늦음 먼저, 그다음 날짜 순(같은 글은 한 번) */
export function yearTodoChoices(p: YearPlan, today: string): { item: YearItem; todo: YearTodo }[] {
  const seen = new Set<string>()
  const out: { item: YearItem; todo: YearTodo }[] = []
  for (const m of p.months) {
    for (const x of m.items) {
      const todo = yearTodoOf(x, p.companyName, today)
      if (seen.has(todo.content)) continue
      seen.add(todo.content)
      out.push({ item: x, todo })
    }
  }
  // 세무서에 내는 날은 세무사가 하는 일 — 걸 수는 있지만 맨 뒤에
  const rank = (c: { item: YearItem }) => (c.item.late ? 0 : c.item.hard ? 1 : c.item.office ? 3 : 2)
  return out.sort((a, b) => rank(a) - rank(b) || a.todo.dueDate.localeCompare(b.todo.dueDate))
}
