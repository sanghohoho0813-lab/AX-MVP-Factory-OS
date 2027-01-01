/**
 * D-681 고객성장관리 P0 — 규칙만(화면 · 서버를 끌어오지 않는다 · 외부 호출 · LLM 0).
 *
 *  1) 경과 보고 초안 — 내부에서 이미 적어 둔 업체 기록(업무 · 서류 · 지원사업 · 도구 결과)을 기간으로 잘라 고객용 줄로 만든다.
 *     성과 계산은 기존 성과 보고서(buildClientReport)와 같은 규칙 — 선정 금액과 실제 입금은 한 사업 한 줄로 · 합치지 않고 따로 적는다.
 *     업무 '다음 단계' 처럼 직원이 손으로 적은 글은 내부 글일 수 있어 기본으로 꺼 둔다(켜면 들어간다).
 *     (D-972) 그 기간에 드린 맞춤 진단서도 '끝낸 일' 한 줄 — 제안한 일이 보고서의 '한 일' 에서 빠지지 않게(가장 최근 하나 · 판정 · 금액 없음).
 *  2) 고객 화면 사용 상태 — 연결 전 · 가입 안내함 · 연결됨(안 오심) · 사용 중 · 오래 안 오심 · 잠시 멈춤 · 끊음.
 *  3) 후속 업무 — 가입 안내 3일 · 연결 뒤 첫 방문 없음 3일 · 보고서 안 열어 봄 3일 · 경과 보고 14일 공백 · 30일 안 오심 ·
 *     (D-682) 계약 고객인데 월말 7일 전까지 이번 달 보고가 없음.
 *     (D-684) 계약 끝나는 날 30일 전 ~ 끝난 뒤 30일인데 그 사이 연간 보고가 없음 → '재계약 전 연간 보고'(그때는 보고 공백 · 월말 보고 줄을 같이 띄우지 않는다).
 *     (D-685) 공유한 결과 자료(공유 서류 · 결과 글)를 7일 넘게 아무 계정도 안 열어 봄 → 한 업체 한 줄(기록을 남기기 전에 공유한 것은 세지 않는다).
 *  4) (D-682) 월간 보고 · 연간 보고(계약일부터 또는 최근 12개월) — 연간은 '함께 한 기록' 숫자 · '다음 1년 검토해 볼 것'(먼저 제안할 것 · 꺼진 채).
 *     계약일이 비어 있으면 계약 기간을 짐작하지 않는다(그 기간은 고를 수 없고 최근 12개월만).
 *     같은 일은 같은 열쇠(key) — 새 보고서 · 새 연결 · 새 안내가 생기면 새 열쇠(새 주기).
 * 날짜는 한국 날짜(YYYY-MM-DD) 글자로 견준다.
 */
import { afterDates } from './grants/afterShape'
import type { ClientOpsRecord, ServiceKey } from '../types/clientOps'
import { isGrantBookmark } from '../types/clientOps'
import { SERVICE_STATUS_LABEL, serviceFullName } from '../content/clientOpsCatalog'
import { sayName, toolSayName } from './sayName'
import { buildClientReport, reportFrom, wonShort } from './clientReport'
import { subsidyLeftText, type SubsidyBook } from './subsidyIncome'
import { documentStatus, documentsWithExpiry } from './clientOpsAlerts'
import { documentMetaOf } from './clientOpsDocuments'
import { localDateOf } from '../lib/appClock'
import { josa } from '../lib/josa'
import { stepsDoneIn } from './workStepsCore'
import { RENEWAL_AFTER, RENEWAL_AHEAD, renewalWhen, termStart } from './contractRenewal'

export type PortalReportKind = 'consult_summary' | 'progress' | 'interim' | 'final' | 'monthly' | 'annual'

export const REPORT_KIND_LABEL: Record<PortalReportKind, string> = {
  consult_summary: '상담 요약',
  progress: '경과 보고',
  interim: '중간 보고',
  final: '최종 보고',
  // 홈페이지(My MIRAE)와 같은 이름 — 두 화면이 다른 말을 쓰지 않게(D-682)
  monthly: '월간 보고',
  annual: '연간 보고',
}

/** 보고서 창에서 고르는 종류 — 앞 넷은 늘 보이고, 중간 · 최종은 [그 밖에] 안(D-682 월간 · 연간 더함) */
export const REPORT_KINDS_NOW: PortalReportKind[] = ['progress', 'monthly', 'consult_summary', 'annual', 'interim', 'final']
export const REPORT_KINDS_MAIN = 4

export type DraftPeriodKey = '2w' | '1m' | 'since_last' | 'year' | 'last12' | 'contract' | 'this_month' | 'last_month'

export const DRAFT_PERIOD_LABEL: Record<DraftPeriodKey, string> = {
  '2w': '최근 2주',
  '1m': '최근 1개월',
  since_last: '지난 보고 이후',
  year: '올해',
  last12: '최근 12개월',
  contract: '계약일부터',
  this_month: '이번 달',
  last_month: '지난달',
}

/** 종류마다 고를 수 있는 기간 */
export function periodsFor(kind: PortalReportKind): DraftPeriodKey[] {
  if (kind === 'monthly') return ['this_month', 'last_month']
  if (kind === 'annual') return ['contract', 'last12']
  return ['2w', '1m', 'since_last', 'year']
}

/**
 * 계약일(한국 날짜) — 비어 있으면 '' (짐작하지 않는다).
 * D-684 재계약했으면 이번 계약 기간이 시작한 날 — 끝나기 전에 미리 재계약해 새 기간이 아직이면(today 기준) 지금 돌고 있는 기간.
 */
export function contractStart(record: Pick<ClientOpsRecord, 'contract'>, today?: string): string {
  return termStart(record.contract, today)
}

/** 기간 칩 이름 — D-684 재계약해 새 기간이 시작된 업체의 '계약일부터' 는 '이번 계약부터' */
export function periodLabelFor(key: DraftPeriodKey, record: Pick<ClientOpsRecord, 'contract'>, today?: string): string {
  if (key === 'contract' && contractStart(record, today) !== '' && contractStart(record, today) === (record.contract?.termFrom ?? '').slice(0, 10)) return '이번 계약부터'
  return DRAFT_PERIOD_LABEL[key]
}

/** 이 기간을 고를 수 있는지 — 계약일이 없으면 '계약일부터' 는 못 고른다 */
export function periodUsable(key: DraftPeriodKey, record: Pick<ClientOpsRecord, 'contract'>, today: string): boolean {
  if (key !== 'contract') return true
  const s = contractStart(record, today)
  return !!s && s <= today
}

/** 종류를 고르면 먼저 고를 기간 — 월간: 1~7일이면 지난달 · 연간: 계약일이 있으면 계약일부터 · 그 밖: 지난 보고가 있으면 그 뒤로 */
export function defaultPeriod(kind: PortalReportKind, record: Pick<ClientOpsRecord, 'contract'>, today: string, lastReportEnd?: string | null): DraftPeriodKey {
  if (kind === 'monthly') return Number(today.slice(8, 10)) <= 7 ? 'last_month' : 'this_month'
  if (kind === 'annual') return periodUsable('contract', record, today) ? 'contract' : 'last12'
  return lastReportEnd ? 'since_last' : '2w'
}

export interface DraftSource {
  type: 'service' | 'document' | 'portal_document' | 'portal_update' | 'funding' | 'tool' | 'manual' | 'insight' | 'history'
  id: string
  at?: string
}

export interface DraftLine {
  id: string
  text: string
  date?: string
  /** 고객에게 보낼지 */
  on: boolean
  /** 직원이 손으로 적은 내부 글에서 나온 줄 — 기본 꺼짐 · 화면에 '내부 글' 표시 */
  internal?: boolean
  source?: DraftSource
}

export interface DraftSection {
  key: string
  title: string
  lines: DraftLine[]
}

export interface ReportDraft {
  kind: PortalReportKind
  title: string
  periodStart: string
  periodEnd: string
  summary: string
  staffNote: string
  sections: DraftSection[]
  /** D-1008 화면에만 — 초안에 넣지 못한 고용지원금(고객에게 보내지 않는다) */
  leftOut?: string
}

/** 고객 화면 서류(브릿지 portal_documents) 가운데 초안에 쓰는 칸 */
export interface PortalDocLite {
  id: string
  title: string
  status: 'requested' | 'uploaded' | 'verified' | 'rejected'
  verifiedAt: string | null
}

/** 고객 화면 업데이트(portal_updates) 가운데 초안에 쓰는 칸 */
export interface PortalUpdateLite {
  id: string
  title: string
  status: 'draft' | 'published' | 'archived'
  actionRequired: boolean
  actionLabel: string | null
  completedAt: string | null
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const dayOf = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? localDateOf(iso) : '')

/** 'YYYY-MM-DD' 에 n 일 — 달력 날짜로(시간대와 상관없다) */
export function shiftDay(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** 두 날짜 사이 날 수(같은 날 0 · b 가 뒤면 양수) */
export function daysBetween(a: string, b: string): number {
  if (!DAY.test(a) || !DAY.test(b)) return 0
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
}

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 기간 — 끝은 늘 오늘(한국 날짜). '지난 보고 이후' 는 지난 보고 끝 다음 날부터(없으면 최근 1개월) */
export function draftPeriod(key: DraftPeriodKey, record: Pick<ClientOpsRecord, 'contract' | 'createdAt'>, today: string, lastReportEnd?: string | null): { from: string; to: string } {
  const to = today
  if (key === 'this_month') return { from: `${today.slice(0, 7)}-01`, to }
  if (key === 'last_month') {
    const end = shiftDay(`${today.slice(0, 7)}-01`, -1)
    return { from: `${end.slice(0, 7)}-01`, to: end }
  }
  // 계약일이 없으면 짐작하지 않는다 — 최근 12개월로(화면은 '계약일부터' 를 못 고르게 막는다)
  if (key === 'contract') {
    const s = contractStart(record, today)
    return s && s <= today ? { from: s, to } : { from: reportFrom(record, 'last12', today), to }
  }
  if (key === '2w') return { from: shiftDay(today, -13), to }
  if (key === '1m' || (key === 'since_last' && !(lastReportEnd && DAY.test(lastReportEnd)))) {
    const [y, m, d] = today.split('-').map(Number)
    const back = new Date(Date.UTC(y, m - 2, Math.min(d, new Date(Date.UTC(y, m - 1, 0)).getUTCDate())))
    return { from: shiftDay(back.toISOString().slice(0, 10), 1), to }
  }
  if (key === 'since_last') {
    const from = shiftDay(lastReportEnd as string, 1)
    return { from: from > today ? today : from, to }
  }
  return { from: reportFrom(record, key, today), to }
}

const serviceLabel = (key: ServiceKey) => serviceFullName(key)

/** 부탁드릴 것은 5개까지(보완 먼저) · 다음 일정은 30일 안 4개까지 — 경과 보고는 짧아야 읽힌다 */
export const ASK_MAX = 5
export const NEXT_DAYS = 30
export const NEXT_MAX = 4

let lineSeq = 0
const lineId = () => `ln${(lineSeq += 1)}`

function line(text: string, opts: Partial<Omit<DraftLine, 'id' | 'text'>> = {}): DraftLine {
  return { id: lineId(), text: text.replace(/\s+/g, ' ').trim().slice(0, 300), on: opts.on ?? true, ...(opts.date ? { date: opts.date } : {}), ...(opts.internal ? { internal: true } : {}), ...(opts.source ? { source: opts.source } : {}) }
}

/**
 * 초안 만들기 — 내부 기록에서 고객용 줄을 뽑는다(직원이 줄마다 켜고 끄고 고친 뒤 발행).
 *   지금 진행 중 · 이번 기간에 끝낸 일 · 확보한 자금(선정/입금 따로) · 대표님께 부탁드릴 것 · 다음 계획
 *   상담 요약 · 최종 보고는 직원이 채울 빈 칸을 함께 둔다.
 */
export function buildReportDraft(input: {
  record: ClientOpsRecord
  today: string
  kind: PortalReportKind
  period: { from: string; to: string }
  docs?: readonly PortalDocLite[]
  updates?: readonly PortalUpdateLite[]
  /** 연간 — '다음 1년 검토해 볼 것'(맞춤 추천 '먼저 제안할 것' 과 같은 판정 · 부르는 쪽이 계산해 넘긴다)
   *  soon = D-1004 곧 넘는 문턱의 고객용 글('2027.2.15 업력 7년이 되기 전에' — 카드 `Insight.soon.customer` 그대로 · 없으면 예전 글) */
  picks?: readonly { key: string; label: string; soon?: string }[]
  /** 연간 — 이 기간에 이 업체와 주고받은 것(보낸 보고서 · 그중 열어 본 것) */
  history?: { reports: number; reportsSeen: number }
  /** D-1008 받은 고용지원금 — 성과 보고서와 같은 기록(부르는 쪽이 읽어 넘긴다) */
  subsidy?: SubsidyBook
}): ReportDraft {
  const { record, today, kind, period } = input
  const docs = input.docs ?? []
  const updates = input.updates ?? []
  const inRange = (d: string) => !!d && d >= period.from && d <= period.to
  const rep = buildClientReport(record, today, 'year', period, input.subsidy)

  // 지금 진행 중 — 업무 이름 + 상태(고객에게 보여도 되는 말). 직원이 적은 '다음 단계' 글은 따로 · 꺼 둔 채
  const now: DraftLine[] = []
  for (const [key, st] of Object.entries(record.services) as [ServiceKey, ClientOpsRecord['services'][ServiceKey]][]) {
    if (!st || (st.status !== 'in_progress' && st.status !== 'waiting_client')) continue
    now.push(line(`${serviceLabel(key)} — ${st.status === 'waiting_client' ? '대표님 회신을 기다리고 있어요' : SERVICE_STATUS_LABEL[st.status]}`, { source: { type: 'service', id: String(key) } }))
    if (st.nextStep.trim()) now.push(line(`${serviceLabel(key)}: ${st.nextStep.trim()}`, { on: false, internal: true, source: { type: 'service', id: `${String(key)}:next` } }))
  }

  // 이번 기간에 끝낸 일 — 끝낸 업무 · 확인 끝낸 고객 서류 · 도구 판정(고객용 요약이 있는 도구만)
  const done: DraftLine[] = rep.done.map((d) => line(`${d.label} 완료`, { date: d.date, source: { type: 'service', id: d.label, at: d.date } }))
  for (const d of docs) {
    const at = dayOf(d.verifiedAt)
    if (d.status === 'verified' && inRange(at)) done.push(line(`자료 확인 완료: ${d.title}`, { date: at, source: { type: 'portal_document', id: d.id, at } }))
  }
  // D-1052 업무 순서에서 끝낸 걸음 — 직원이 적은 글이라 꺼 둔 채
  for (const s of stepsDoneIn(record, period.from, period.to).slice(-12)) done.push(line(`${serviceLabel(s.key)}: ${s.text}`, { date: s.on, on: false, internal: true, source: { type: 'service', id: `${String(s.key)}:step:${s.id}`, at: s.on } }))
  // D-1059 판정 말 · 예상 금액('진행 가능성 낮음 · 연간 약 1,200만원')은 고객 글에 쓰지 않는다 — 무엇을 검토했는지만, 그것도 꺼 둔 채(직접 켜야 나간다)
  for (const t of rep.tools) done.push(line(`${toolSayName(t.title)} 검토`, { on: false, date: t.date, source: { type: 'tool', id: t.title, at: t.date } }))
  // D-972 맞춤 진단서 — 이 기간에 뽑은 것 가운데 가장 최근 하나. '전달' 만 적는다(판정 말 · 금액 · 요청 자료는 적지 않는다 · 먼저 살펴볼 것 이름 셋까지)
  // D-974 기록이 아는 것은 인쇄 · 복사뿐이라 꺼 둔 채로 둔다 — 실제로 드렸으면 담당자가 켠다(고객에게 가는 글에 안 드린 것을 '전달' 이라 쓰지 않게)
  const given = (record.diagnosisGiven ?? [])
    .map((g) => ({ g, day: dayOf(g.at) }))
    .filter((x) => inRange(x.day))
    .sort((a, b) => b.g.at.localeCompare(a.g.at))[0]
  if (given) {
    const names = given.g.lines.filter((l) => l.pick).map((l) => l.label.trim()).filter(Boolean).slice(0, 3)
    done.push(line(`맞춤 진단서 전달${names.length ? ` — 먼저 살펴볼 것: ${names.join(' · ')}` : ''}`, { on: false, date: given.day, source: { type: 'tool', id: 'diagnosis', at: given.day } }))
  }

  // 확보한 자금 — 한 사업 한 줄 · 입금(확정)과 선정(입금 전)을 글로 나눈다 · 합계를 만들지 않는다
  const money: DraftLine[] = rep.money.map((m) =>
    line(
      m.kind === 'executed'
        ? `${m.name} — 입금 확인 ${wonShort(m.amount)}${m.selectedAt ? ` (선정 ${md(m.selectedAt)})` : m.note ? ` (${m.note})` : ''}`
        : `${m.name} — 선정 ${wonShort(m.amount)} (선정 금액 · 아직 입금 전)`,
      { date: m.date, source: { type: 'funding', id: m.name, at: m.date } },
    ),
  )

  // 대표님께 부탁드릴 것 — 고객 화면에서 요청 중인 서류 · 조치. 다시 올려 주실 것(보완) 먼저 · 5개까지
  const ask: DraftLine[] = []
  for (const d of docs) if (d.status === 'rejected') ask.push(line(`${d.title} 다시 올려 주세요`, { source: { type: 'portal_document', id: d.id } }))
  for (const d of docs) if (d.status === 'requested') ask.push(line(`${d.title} 올려 주세요`, { source: { type: 'portal_document', id: d.id } }))
  for (const u of updates) {
    if (u.status === 'published' && u.actionRequired && !u.completedAt) ask.push(line(u.actionLabel?.trim() || u.title, { source: { type: 'portal_update', id: u.id } }))
  }
  ask.splice(ASK_MAX)

  // 다음 계획 — 30일 안의 신청 마감 · 결과 발표 · 업무 목표일(이름만) · 서류 만료 · 가까운 것 4개
  const next: DraftLine[] = []
  const until = shiftDay(today, NEXT_DAYS)
  const pushNext = (date: string, text: string, source: DraftSource) => {
    if (date && DAY.test(date) && date >= today && date <= until) next.push(line(text, { date, source }))
  }
  for (const a of record.fundingApplications) {
    if ((a.status === 'watching' || a.status === 'preparing') && a.applyDueDate && !isGrantBookmark(a)) pushNext(a.applyDueDate, `${sayName(a.programName) || '지원사업'} 신청 마감`, { type: 'funding', id: a.id })
    if ((a.status === 'submitted' || a.status === 'reviewing') && a.resultDueDate) pushNext(a.resultDueDate, `${sayName(a.programName) || '지원사업'} 결과 발표 예정`, { type: 'funding', id: a.id })
    for (const d of afterDates(a)) pushNext(d.on, `${sayName(a.programName) || '지원사업'} ${d.word}`, { type: 'funding', id: `${a.id}:${d.key}` })
  }
  for (const [key, st] of Object.entries(record.services) as [ServiceKey, ClientOpsRecord['services'][ServiceKey]][]) {
    if (st && (st.status === 'in_progress' || st.status === 'waiting_client') && st.dueDate) pushNext(dayOf(st.dueDate), `${serviceLabel(key)} 목표일`, { type: 'service', id: String(key) })
  }
  for (const { meta, view } of documentsWithExpiry(record, today)) {
    if (view.expiresOn) pushNext(view.expiresOn, `${meta.label} 유효기간 끝 — 새로 발급`, { type: 'document', id: String(meta.key) })
  }
  next.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))

  const sections: DraftSection[] = []
  const add = (key: string, title: string, lines: DraftLine[], keepEmpty = false) => {
    if (lines.length || keepEmpty) sections.push({ key, title, lines })
  }
  if (kind === 'consult_summary') {
    add('talk', '이야기 나눈 것', [], true)
    add('agreed', '함께 정한 다음 일', [], true)
    add('ask', '대표님께 부탁드릴 것', ask, true)
    add('next', '다음 일정', next.slice(0, NEXT_MAX))
  } else if (kind === 'annual') {
    // 1년 정리 — 끝낸 일 · 진행 · 자금 · 함께 한 기록(숫자만) · 다음 1년 검토해 볼 것(직원이 켜야 나감) · 남은 것(직원이 채움)
    const verified = docs.filter((d) => d.status === 'verified' && inRange(dayOf(d.verifiedAt))).length
    const rec: DraftLine[] = []
    if (input.history && input.history.reports > 0) rec.push(line(`보내 드린 보고서 ${input.history.reports}편${input.history.reportsSeen ? ` · 열어 보신 것 ${input.history.reportsSeen}편` : ''}`, { source: { type: 'history', id: 'reports' } }))
    if (verified > 0) rec.push(line(`확인을 마친 자료 ${verified}개`, { source: { type: 'history', id: 'documents' } }))
    const review = (input.picks ?? []).slice(0, 3).map((p) => line(`${p.label} — ${p.soon?.trim() ? `${p.soon.trim()} ` : ''}함께 검토해 볼 만해요`, { on: false, source: { type: 'insight', id: p.key } }))
    add('done', '함께 한 일', done, true)
    add('now', '지금 진행 중', now)
    add('money', '확보한 자금', money)
    add('record', '함께 한 기록', rec)
    add('review', '다음 1년 검토해 볼 것', review, true)
    add('limits', '남은 것 · 유의할 점', [], true)
  } else if (kind === 'final') {
    add('done', '전달한 결과', done, true)
    add('money', '확보한 자금', money)
    add('limits', '남은 것 · 유의할 점', [], true)
    add('guide', '앞으로 이렇게 쓰세요', [], true)
  } else {
    add('now', '지금 진행 중', now, true)
    add('done', '이번 기간에 끝낸 일', done, true)
    add('money', '확보한 자금', money)
    add('ask', '대표님께 부탁드릴 것', ask, true)
    add('next', '다음 계획', next.slice(0, NEXT_MAX), true)
    if (kind === 'interim') add('check', '함께 확인할 점', [], true)
  }

  // 요약 글의 '끝낸 일 n건' 은 켜 둔 줄만(꺼 둔 진단서 줄은 세지 않는다)
  const doneN = done.filter((l) => l.on).length
  const nowN = now.filter((l) => !l.internal).length
  const askN = ask.length
  const range = `${md(period.from)} ~ ${md(period.to)}`
  const fullRange = `${period.from.slice(0, 4)}.${md(period.from)} ~ ${period.to.slice(0, 4)}.${md(period.to)}`
  const summary =
    kind === 'consult_summary'
      ? `${md(today)} 상담에서 이야기 나눈 내용과 다음 일을 정리했어요.`
      : kind === 'annual'
        ? `${fullRange} 동안 함께 끝낸 일 ${doneN}건 · 지금 진행 중 ${nowN}건${money.length ? ` · 확보한 자금 ${money.length}건` : ''}이에요.`
        : `이번 기간(${range})에 끝낸 일 ${doneN}건 · 진행 중 ${nowN}건이에요.${askN ? ` 대표님께 부탁드릴 것이 ${askN}건 있어요.` : ''}`
  // 월간 · 연간은 기간이 곧 이름 — 지난달 보고는 그 달 이름으로
  const monthTitle = `${Number((kind === 'monthly' ? period.from : today).slice(5, 7))}월`
  const title =
    kind === 'consult_summary' ? `${md(today)} ${REPORT_KIND_LABEL[kind]}`
      : kind === 'monthly' ? `${monthTitle} 월간 보고`
        : kind === 'annual' ? `연간 보고 (${fullRange})`
          : `${monthTitle} ${REPORT_KIND_LABEL[kind]} (${range})`

  const leftOut = kind !== 'consult_summary' && input.subsidy ? subsidyLeftText(input.subsidy, rep.subsidyOverlap, rep.subsidyShort) : ''
  return { kind, title, periodStart: period.from, periodEnd: period.to, summary, staffNote: '', sections, ...(leftOut ? { leftOut } : {}) }
}

/** 발행할 모양 — 켠 줄만 · 줄의 출처는 내부 감사용(고객 투영에 없음) */
export function draftPayload(draft: ReportDraft): {
  sections: { key: string; title: string; items: { text: string; date?: string }[] }[]
  sourceRefs: DraftSource[]
  lineCount: number
} {
  const sections = draft.sections
    .map((s) => ({ key: s.key, title: s.title, items: s.lines.filter((l) => l.on && l.text.trim()).map((l) => ({ text: l.text.trim(), ...(l.date ? { date: l.date } : {}) })) }))
    .filter((s) => s.items.length > 0)
  const sourceRefs = draft.sections.flatMap((s) => s.lines.filter((l) => l.on && l.source).map((l) => l.source as DraftSource))
  return { sections, sourceRefs, lineCount: sections.reduce((n, s) => n + s.items.length, 0) }
}

/** 고객에게 보낼 안내 문구(카톡 · 문자 복사용) — 민감한 내용은 넣지 않는다. 로그인하면 그 보고서로 */
export function reportNoticeText(opts: { who: string; kindLabel: string; title: string; url: string; corrected?: boolean }): string {
  return [
    `안녕하세요, ${opts.who}.`,
    `${opts.kindLabel}${opts.corrected ? '(정정본)' : ''}가 고객 전용 페이지에 올라왔어요.`,
    `· ${opts.title}`,
    '',
    `아래 주소에서 로그인하시면 바로 보실 수 있어요.`,
    opts.url,
    '',
    '궁금한 점은 그 화면의 [이 보고서 문의] 로 남겨 주세요. 감사합니다.',
  ].join('\n')
}

/* ------------------------------------------------------------------ */
/* 고객 화면 사용 상태 · 후속 업무                                          */
/* ------------------------------------------------------------------ */

export type PortalLinkStatusLite = 'active' | 'paused' | 'revoked'

export interface PortalLinkLite {
  id: string
  status: PortalLinkStatusLite
  linkedAt: string
  profileEmail?: string
}

export interface PortalSeen {
  first: string
  last: string
}

export interface PortalReportLite {
  id: string
  status: 'published' | 'superseded' | 'withdrawn'
  publishedAt: string
  /** D-684 종류(재계약 전 연간 보고를 냈는지 본다) — 모르면 없음 */
  kind?: PortalReportKind
  periodEnd?: string | null
  title?: string
}

export type PortalUsageState = 'none' | 'invited' | 'linked_unvisited' | 'active' | 'dormant' | 'paused' | 'revoked'

export const PORTAL_USAGE_LABEL: Record<PortalUsageState, string> = {
  none: '연결 전',
  invited: '가입 안내함',
  linked_unvisited: '연결됨 · 아직 안 오심',
  active: '사용 중',
  dormant: '30일 넘게 안 오심',
  paused: '잠시 멈춤',
  revoked: '연결 끊음',
}

export const DORMANT_DAYS = 30
export const FIRST_VISIT_WAIT_DAYS = 3
export const INVITE_WAIT_DAYS = 3
export const REPORT_UNSEEN_DAYS = 3
export const REPORT_GAP_DAYS = 14

/** 이 업체의 고객 화면 사용 상태 — 활성 연결이 하나라도 있으면 그 가운데 가장 최근 방문으로 */
export function portalUsage(input: { links: readonly PortalLinkLite[]; homeSeen: ReadonlyMap<string, PortalSeen>; invitedAt?: string | null }, today: string): { state: PortalUsageState; lastVisit: string; firstVisit: string } {
  const active = input.links.filter((l) => l.status === 'active')
  if (!active.length) {
    if (input.links.some((l) => l.status === 'paused')) return { state: 'paused', lastVisit: '', firstVisit: '' }
    if (input.links.some((l) => l.status === 'revoked')) return { state: 'revoked', lastVisit: '', firstVisit: '' }
    return { state: input.invitedAt ? 'invited' : 'none', lastVisit: '', firstVisit: '' }
  }
  const seen = active.map((l) => input.homeSeen.get(l.id)).filter((s): s is PortalSeen => !!s)
  if (!seen.length) return { state: 'linked_unvisited', lastVisit: '', firstVisit: '' }
  const last = seen.map((s) => dayOf(s.last)).sort().at(-1) ?? ''
  const first = seen.map((s) => dayOf(s.first)).sort()[0] ?? ''
  return { state: daysBetween(last, today) >= DORMANT_DAYS ? 'dormant' : 'active', lastVisit: last, firstVisit: first }
}

export type PortalFollowRule =
  | 'invite_pending'
  | 'first_visit'
  | 'report_unseen'
  | 'result_unseen'
  | 'report_gap'
  | 'monthly_review'
  | 'renewal_report'
  | 'dormant'
  | 'reco_interest'
  | 'request_open'
  | 'doc_review'
  | 'doc_waiting'
  | 'action_overdue'

/** D-977 고객이 올린 서류를 며칠째 확인 안 했으면 챙길지(올린 날은 상담신청함이 알린다 — 다음 날부터 여기에도) */
export const DOC_REVIEW_WAIT_DAYS = 1
/** D-977 요청한 서류를 고객이 며칠째 안 올리면 챙길지(카톡 서류 요청의 '3일 뒤 받았는지 확인' 과 같은 날 수) */
export const DOC_UPLOAD_WAIT_DAYS = 3
/**
 * 요청한 서류를 이 날 수 넘게 안 올리면 오늘 줄에서는 내린다(탭의 서류 줄에는 날 수가 그대로 남는다).
 * 고객 화면의 서류 요청은 내부에서 거둘 길이 없어서(거두는 단추 = 상태 뜻이 바뀌는 일 — 대표 결정), 끝없이 날 수만 느는 줄이 되지 않게.
 */
export const DOC_UPLOAD_MAX_DAYS = 30

/** D-977 고객 화면으로 주고받는 서류 가운데 아직 안 끝난 것 — 후속 규칙에 쓰는 칸만 */
export interface PendingDocLite {
  id: string
  linkId: string
  title: string
  /** requested = 요청함(고객이 안 올림) · rejected = 다시 요청함 · uploaded = 고객이 올림(내부 확인 전) */
  status: 'requested' | 'rejected' | 'uploaded'
  requestedAt: string | null
  uploadedAt: string | null
  updatedAt: string
  /** 서류 종류(내부 서류함 칸의 열쇠와 같은 값 · '기타' 같은 값이면 서류함과 견주지 않는다) */
  documentType?: string
}

/**
 * 내부 서류함에 **지금 쓸 수 있는** 서류가 있는 종류(종류 → 그 칸의 이름) — 받았고 · 만료되지 않았고 · 곧 만료도 아닌 칸.
 * 고객이 카톡 · 올리기 링크로 보내 이미 서류함에 있는데 고객 화면 요청만 '요청함' 으로 남은 경우를 가린다.
 * (유효기간이 끝나 가서 새로 요청한 서류는 여기에 안 들어간다 — 그 요청은 계속 챙긴다.)
 */
export function heldDocTypes(record: Pick<ClientOpsRecord, 'documents' | 'customDocuments'>, today: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, state] of Object.entries(record.documents ?? {})) {
    if (!state?.received) continue
    const meta = documentMetaOf(record, key)
    const v = documentStatus(key, state, today, meta)
    if (v.usable && !v.expiringSoon) out.set(key, meta.label)
  }
  return out
}

/**
 * 이 요청의 서류가 이미 서류함에 있다고 볼 수 있는지 — 종류가 같고 **요청 이름이 그 칸의 이름 그대로**일 때만.
 * 요청 창은 종류를 그대로 둔 채 이름만 바꿔 적을 수 있다('사업자등록증' 종류로 '2025년 재무제표' 를 요청) — 이름이 다르면 종류를 믿지 않는다(챙길 것을 숨기지 않는 쪽으로).
 */
export function isHeldDoc(d: Pick<PendingDocLite, 'documentType' | 'title'>, held?: ReadonlyMap<string, string>): boolean {
  if (!d.documentType || !held) return false
  const label = held.get(d.documentType)
  return label !== undefined && label.trim() === d.title.trim()
}

/**
 * 고객이 아직 안 올려 우리가 기다리는 서류 — 요청함 · 다시 요청함 가운데 **지금 고객 화면을 쓰는 계정(활성 연결)** 것이고
 * 내부 서류함에 쓸 수 있는 같은 서류가 없는 것. 오늘 줄(`doc_waiting`)과 탭의 [안내 문구] 가 같이 쓴다.
 */
export function waitingPortalDocs<T extends Pick<PendingDocLite, 'linkId' | 'status' | 'documentType' | 'title'>>(
  docs: readonly T[],
  activeLinkIds: ReadonlySet<string>,
  held?: ReadonlyMap<string, string>,
): T[] {
  return docs.filter((d) => (d.status === 'requested' || d.status === 'rejected') && activeLinkIds.has(d.linkId) && !isHeldDoc(d, held))
}

/** D-977 고객에게 부탁한 조치(공개한 업데이트 · 조치 필요 · 아직 완료 안 함) — 후속 규칙에 쓰는 칸만 */
export interface PendingActionLite {
  id: string
  linkId: string
  /** 고객 화면에 보이는 단추 글(없으면 제목) */
  label: string
  title: string
  /** YYYY-MM-DD(없으면 '' — 기한을 안 정한 부탁은 알리지 않는다) */
  dueDate: string
}

/** D-976 고객이 보낸 문의에 며칠째 답이 없으면 챙길지(온 날은 상담신청함이 알린다 — 다음 날부터 여기에도) */
export const REQUEST_WAIT_DAYS = 1

/** D-976 아직 답을 안 한 고객 문의 한 건 — 후속 규칙에 쓰는 칸만 */
export interface OpenRequestLite {
  id: string
  linkId: string
  title: string
  createdAt: string
}

/** D-685 공유한 결과 자료를 며칠 안 열어 보시면 챙길지 */
export const RESULT_UNSEEN_DAYS = 7

/** D-685 공유한 결과 자료 한 개(공유 서류 · 결과 글) — 후속 규칙에 쓰는 칸만 */
export interface SharedResultLite {
  id: string
  kind: 'document' | 'result'
  linkId: string
  title: string
  sharedAt: string
}

/** D-684 이 날 수 안에 낸 연간 보고가 있으면 재계약 전 보고를 낸 것으로 본다(끝나는 날 기준 앞 60일부터) */
export const RENEWAL_REPORT_LOOKBACK = 60

/** 줄마다 [열기] 에서 바로 만들 보고서 종류 — 없으면 탭만 연다 */
export function followUpReportKind(rule: PortalFollowRule): PortalReportKind | null {
  if (rule === 'monthly_review') return 'monthly'
  if (rule === 'renewal_report') return 'annual'
  if (rule === 'report_gap') return 'progress'
  return null
}

/** 월말 며칠 전부터 '이번 달 보고' 를 챙길지 */
export const MONTHLY_REVIEW_DAYS = 7

export interface PortalFollowUp {
  /** 같은 일 = 같은 열쇠(새 보고서 · 새 연결 · 새 안내는 새 열쇠) */
  key: string
  rule: PortalFollowRule
  clientId: string
  days: number
  text: string
  /** D-976 [열기] 가 바로 갈 대상(문의 id) — 없으면 탭만 연다 */
  ref?: string
}

/**
 * 후속 업무(내부 화면에만) — 저절로 고객에게 보내지 않는다. 조건이 풀리면(열어 봄 · 첫 방문 · 새 보고서) 목록에서 저절로 빠진다.
 *   activeWork — 지금 진행 중인 업무가 있는지(경과 보고 공백은 일하는 동안만 센다)
 */
export function portalFollowUps(
  input: {
    clientId: string
    invitedAt?: string | null
    links: readonly PortalLinkLite[]
    homeSeen: ReadonlyMap<string, PortalSeen>
    reports: readonly PortalReportLite[]
    /** 활성 연결 누구라도 열어 본 보고서 id */
    reportSeen: ReadonlySet<string>
    activeWork: boolean
    /** 고객 방문 기록을 알 수 있는지(연습 모드는 고객 계정이 없어 모른다 — 방문 · 열람 규칙을 건너뛴다) */
    visitsKnown?: boolean
    /** D-682 계약 고객인지(월말 보고 챙기기는 계약 고객만) */
    contracted?: boolean
    /** D-684 계약 끝나는 날(적어 둔 것만 · 모르면 없음) */
    contractEndsAt?: string
    /** D-685 이 업체에 공유한 결과 자료 · 누구라도 열어 본 것 id · 기록을 남기기 시작한 때(없으면 이 규칙을 건너뛴다) */
    results?: readonly SharedResultLite[]
    resultSeen?: ReadonlySet<string>
    resultsSince?: string | null
    /** D-976 이 업체 계정들이 보낸 문의 가운데 아직 답을 안 한 것(못 읽었으면 없음 — 이 규칙만 건너뛴다) */
    openRequests?: readonly OpenRequestLite[]
    /** D-977 이 업체와 고객 화면으로 주고받는 서류 가운데 안 끝난 것 · 부탁한 조치 가운데 안 끝난 것(못 읽었으면 없음 — 그 규칙만 건너뛴다) */
    pendingDocs?: readonly PendingDocLite[]
    pendingActions?: readonly PendingActionLite[]
    /** D-977 내부 서류함에 쓸 수 있는 서류가 있는 종류(`heldDocTypes`) — 그 서류의 요청은 '안 올리셨어요' 로 세지 않는다 */
    heldDocTypes?: ReadonlyMap<string, string>
  },
  today: string,
): PortalFollowUp[] {
  const out: PortalFollowUp[] = []
  const active = input.links.filter((l) => l.status === 'active')
  // D-976 답을 기다리는 문의 — 지금 고객 화면을 쓰는 계정(활성 연결)이 보낸 것 · 어제까지 온 것 · 한 업체 한 줄(가장 오래 기다린 것으로)
  if (input.openRequests?.length && active.length) {
    const activeIds = new Set(active.map((l) => l.id))
    const waiting = input.openRequests
      .filter((r) => activeIds.has(r.linkId) && dayOf(r.createdAt))
      .map((r) => ({ ...r, age: daysBetween(dayOf(r.createdAt), today) }))
      .filter((r) => r.age >= REQUEST_WAIT_DAYS)
      .sort((a, b) => b.age - a.age || a.id.localeCompare(b.id))
    if (waiting.length) {
      const top = waiting[0]
      const title = top.title.trim()
      const name = title.length > 18 ? `${title.slice(0, 18).trimEnd()}…` : title
      out.push({
        key: `${input.clientId}:request:${top.id}`,
        rule: 'request_open',
        clientId: input.clientId,
        days: top.age,
        ref: top.id,
        text: waiting.length === 1 ? `문의${name ? ` '${name}'` : ''} ${top.age}일째 답 전 — 답변해 주세요` : `문의 ${waiting.length}건 답 전(가장 오래된 것 ${top.age}일째) — 답변해 주세요`,
      })
    }
  }
  const invited = dayOf(input.invitedAt ?? '')
  if (invited && input.links.length === 0) {
    const n = daysBetween(invited, today)
    if (n >= INVITE_WAIT_DAYS) out.push({ key: `${input.clientId}:invite:${invited}`, rule: 'invite_pending', clientId: input.clientId, days: n, text: `가입 안내 ${n}일째 — 가입하셨는지 여쭤 보세요` })
  }
  const short = (t: string) => {
    const x = t.trim()
    return x.length > 18 ? `${x.slice(0, 18).trimEnd()}…` : x
  }
  // D-977 고객이 올린 서류를 아직 확인 안 함 — 고객은 할 일을 했고 고객 화면에는 '확인 중' 으로 남아 있다. 어느 계정이 올렸든(멈춘 · 끊은 연결이어도) 센다 · 한 업체 한 줄
  const uploaded = (input.pendingDocs ?? [])
    .filter((d) => d.status === 'uploaded' && dayOf(d.uploadedAt ?? d.updatedAt))
    .map((d) => ({ ...d, age: daysBetween(dayOf(d.uploadedAt ?? d.updatedAt), today) }))
    .sort((a, b) => b.age - a.age || a.id.localeCompare(b.id))
  // 줄은 하루 넘은 것이 있을 때만 뜨고, 개수는 확인 전인 것 전부(오늘 올린 것도 — 실제 확인할 수와 같게)
  if (uploaded.length && uploaded[0].age >= DOC_REVIEW_WAIT_DAYS) {
    const top = uploaded[0]
    const name = short(top.title)
    out.push({
      key: `${input.clientId}:docreview:${top.id}`,
      rule: 'doc_review',
      clientId: input.clientId,
      days: top.age,
      ref: top.id,
      text: uploaded.length === 1 ? `올린 서류${name ? ` '${name}'` : ''} ${top.age}일째 확인 전 — 확인해 주세요` : `올린 서류 ${uploaded.length}개 확인 전(가장 오래된 것 ${top.age}일째) — 확인해 주세요`,
    })
  }
  // D-977 요청한 서류를 고객이 안 올림 — 지금 고객 화면을 쓰는 계정(활성 연결)에 요청한 것 · 3일째부터 · 한 업체 한 줄.
  //   다시 요청한 서류는 다시 요청한 날부터 센다. 저절로 보내지 않는다 — 열어서 안내 문구를 보낸다.
  if (active.length) {
    const activeIds = new Set(active.map((l) => l.id))
    const waiting = waitingPortalDocs(input.pendingDocs ?? [], activeIds, input.heldDocTypes)
      .map((d) => ({ ...d, since: dayOf(d.status === 'rejected' ? d.updatedAt : (d.requestedAt ?? d.updatedAt)) }))
      .filter((d) => d.since)
      .map((d) => ({ ...d, age: daysBetween(d.since, today) }))
      .sort((a, b) => b.age - a.age || a.id.localeCompare(b.id))
    // 줄은 3일째 ~ 30일째인 것이 있을 때만 뜨고(그보다 오래된 것만 남으면 탭에만), 개수는 안 올린 것 전부([안내 문구] 가 적는 수와 같게)
    const due = waiting.filter((d) => d.age >= DOC_UPLOAD_WAIT_DAYS && d.age <= DOC_UPLOAD_MAX_DAYS)
    if (due.length) {
      const top = due[0]
      const name = short(top.title)
      out.push({
        key: `${input.clientId}:docwait:${top.id}`,
        rule: 'doc_waiting',
        clientId: input.clientId,
        days: top.age,
        ref: top.id,
        text: waiting.length === 1 ? `요청한 서류${name ? ` '${name}'` : ''} ${top.age}일째 안 올리셨어요 — 안내 문구를 다시 보내 보세요` : `요청한 서류 ${waiting.length}개를 안 올리셨어요(가장 오래된 것 ${waiting[0].age}일째) — 안내 문구를 다시 보내 보세요`,
      })
    }
    // D-977 부탁한 조치의 기한이 지남 — 기한을 적은 것만 · 활성 연결 · 한 업체 한 줄(가장 많이 지난 것으로)
    const late = (input.pendingActions ?? [])
      .filter((a) => activeIds.has(a.linkId) && DAY.test(a.dueDate.slice(0, 10)))
      .map((a) => ({ ...a, due: a.dueDate.slice(0, 10), over: daysBetween(a.dueDate.slice(0, 10), today) }))
      .filter((a) => a.over >= 1)
      .sort((a, b) => b.over - a.over || a.id.localeCompare(b.id))
    if (late.length) {
      const top = late[0]
      const name = short(top.label || top.title)
      out.push({
        key: `${input.clientId}:action:${top.id}`,
        rule: 'action_overdue',
        clientId: input.clientId,
        days: top.over,
        text: late.length === 1 ? `부탁한 일${name ? ` '${name}'` : ''} 기한(${md(top.due)})이 ${top.over}일 지났어요 — 다시 안내해 보세요` : `부탁한 일 ${late.length}건의 기한이 지났어요(가장 오래된 것 ${top.over}일) — 다시 안내해 보세요`,
      })
    }
  }
  const known = input.visitsKnown !== false
  for (const l of known ? active : []) {
    const seen = input.homeSeen.get(l.id)
    const linked = dayOf(l.linkedAt)
    if (!seen && linked) {
      const n = daysBetween(linked, today)
      if (n >= FIRST_VISIT_WAIT_DAYS) out.push({ key: `${input.clientId}:first:${l.id}`, rule: 'first_visit', clientId: input.clientId, days: n, text: `연결 ${n}일째 · 아직 고객 화면에 안 오셨어요` })
    } else if (seen) {
      const last = dayOf(seen.last)
      const n = daysBetween(last, today)
      if (n >= DORMANT_DAYS) out.push({ key: `${input.clientId}:dormant:${l.id}:${last}`, rule: 'dormant', clientId: input.clientId, days: n, text: `${n}일째 고객 화면에 안 오셨어요` })
    }
  }
  const published = input.reports.filter((r) => r.status === 'published').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  const latest = published[0]
  if (known && latest && active.length) {
    const at = dayOf(latest.publishedAt)
    const n = daysBetween(at, today)
    if (!input.reportSeen.has(latest.id) && n >= REPORT_UNSEEN_DAYS) {
      out.push({ key: `${input.clientId}:unseen:${latest.id}`, rule: 'report_unseen', clientId: input.clientId, days: n, text: `보고서 ${n}일째 안 열어 보셨어요 — 안내 문구를 다시 보내 보세요` })
    }
  }
  // D-685 공유한 결과 자료를 7일 넘게 아무도 안 열어 봄 — 활성 연결에 공유한 것 · 기록을 남기기 시작한 뒤 공유한 것만 · 한 업체 한 줄
  if (known && input.resultsSince && input.results?.length && active.length) {
    const activeIds = new Set(active.map((l) => l.id))
    // 시각 글자 모양(+00:00 · Z · 소수점)이 달라도 같은 때로 견준다
    const since = Date.parse(input.resultsSince)
    const unseen = input.results
      .filter((r) => activeIds.has(r.linkId) && Date.parse(r.sharedAt) >= since && !input.resultSeen?.has(r.id))
      .map((r) => ({ ...r, age: daysBetween(dayOf(r.sharedAt), today) }))
      .filter((r) => r.age >= RESULT_UNSEEN_DAYS)
      .sort((a, b) => b.age - a.age || a.id.localeCompare(b.id))
    if (unseen.length) {
      const top = unseen[0]
      const name = top.title.length > 18 ? `${top.title.slice(0, 18).trimEnd()}…` : top.title
      out.push({
        key: `${input.clientId}:result:${top.id}`,
        rule: 'result_unseen',
        clientId: input.clientId,
        days: top.age,
        text: unseen.length === 1 ? `공유한 '${name}' 을 ${top.age}일째 안 열어 보셨어요 — 안내 문구를 다시 보내 보세요` : `공유한 결과 자료 ${unseen.length}개를 안 열어 보셨어요(${top.age}일째) — 안내 문구를 다시 보내 보세요`,
      })
    }
  }
  if (input.activeWork && active.length) {
    const since = latest ? dayOf(latest.publishedAt) : active.map((l) => dayOf(l.linkedAt)).filter(Boolean).sort()[0] ?? ''
    const n = since ? daysBetween(since, today) : 0
    if (since && n >= REPORT_GAP_DAYS) {
      out.push({ key: `${input.clientId}:gap:${latest?.id ?? 'none'}`, rule: 'report_gap', clientId: input.clientId, days: n, text: latest ? `경과 보고 ${n}일째 없음 — 보고서를 만들어 보세요` : `연결 ${n}일째 · 아직 보고서가 없어요` })
    }
  }
  // D-684 재계약 전 연간 보고 — 계약 고객 · 활성 계정 · 끝나는 날 30일 전 ~ 끝난 뒤 30일 · 그 앞 60일 안 낸 연간 보고 0
  //   이 줄이 있으면 보고 공백 · 월말 보고 줄은 빼고 이것 하나(보고서를 만들라는 줄을 한 업체에 둘 띄우지 않는다)
  const ends = (input.contractEndsAt ?? '').slice(0, 10)
  if (input.contracted && active.length && DAY.test(ends)) {
    const left = daysBetween(today, ends)
    const from = shiftDay(ends, -RENEWAL_REPORT_LOOKBACK)
    if (left <= RENEWAL_AHEAD && left >= -RENEWAL_AFTER && !published.some((r) => r.kind === 'annual' && dayOf(r.publishedAt) >= from)) {
      for (let i = out.length - 1; i >= 0; i -= 1) if (out[i].rule === 'report_gap') out.splice(i, 1)
      out.push({ key: `${input.clientId}:renewal:${ends}`, rule: 'renewal_report', clientId: input.clientId, days: left, text: `계약 끝 ${md(ends)}(${renewalWhen(left)}) — 재계약 전에 연간 보고를 보내 보세요` })
    }
  }
  // D-682 월말 보고 — 계약 고객 · 활성 계정 · 월말 7일 전부터 · 이번 달 낸 보고서 0 · 보고 공백 줄이 이미 있으면 하나만(같은 일을 두 번 띄우지 않는다)
  if (input.contracted && active.length && !out.some((f) => f.rule === 'report_gap' || f.rule === 'renewal_report')) {
    const month = today.slice(0, 7)
    const monthEnd = shiftDay(`${shiftDay(`${month}-28`, 4).slice(0, 7)}-01`, -1)
    const left = daysBetween(today, monthEnd)
    if (left < MONTHLY_REVIEW_DAYS && !published.some((r) => dayOf(r.publishedAt).startsWith(month))) {
      out.push({ key: `${input.clientId}:monthly:${month}`, rule: 'monthly_review', clientId: input.clientId, days: daysBetween(`${month}-01`, today), text: `${Number(month.slice(5, 7))}월 보고를 아직 안 보냈어요 — 월간 보고를 만들어 보세요` })
    }
  }
  // D-689 reco_interest(관심 있다고 하신 곳)는 portalRecoRules 가 따로 만들어 맨 앞에 둔다
  //   D-976 답을 기다리는 문의는 그다음 — 고객이 물어 놓고 기다리는 일이 보고서 · 방문보다 먼저다
  //   D-977 고객이 올려 놓고 기다리는 서류 → 우리가 기다리는 것(안 올린 서류 · 기한 지난 부탁) → 보고서 · 방문 차례
  const order: Record<PortalFollowRule, number> = { reco_interest: -5, request_open: -4, doc_review: -3, doc_waiting: -2, action_overdue: -1, report_unseen: 0, result_unseen: 1, renewal_report: 2, report_gap: 3, monthly_review: 4, first_visit: 5, invite_pending: 6, dormant: 7 }
  // 재계약 줄은 끝나는 날이 가까운 것(남은 날이 적은 것)이 먼저 · 그 밖은 오래된 것이 먼저
  return out.sort((a, b) => order[a.rule] - order[b.rule] || (a.rule === 'renewal_report' ? a.days - b.days : b.days - a.days))
}

/**
 * D-686 고객 화면의 '새 결과 자료' — 그 계정(연결)에 공유한 것 가운데 기록을 남기기 시작한 뒤 공유했고 그 계정이 아직 안 연 것.
 * 서버 함수(0035 portal_results_state · portal_result_summary)와 같은 규칙 — 대표의 '고객 화면 보기'(D-683)가 고객 화면과 같게 그리려고 쓴다.
 */
export function newResultIds(
  results: readonly SharedResultLite[],
  seen: readonly { linkId: string; itemKind: string; itemId: string }[],
  linkId: string,
  since: string | null,
): Set<string> {
  const out = new Set<string>()
  if (!since || !linkId) return out
  const from = Date.parse(since)
  for (const r of results) {
    if (r.linkId !== linkId || !(Date.parse(r.sharedAt) >= from)) continue
    if (seen.some((x) => x.linkId === linkId && x.itemKind === r.kind && x.itemId === r.id)) continue
    out.add(r.id)
  }
  return out
}

/** 업체에 지금 진행 중인 업무가 있는지(경과 보고 공백을 셀지) */
export function hasActiveWork(record: Pick<ClientOpsRecord, 'services' | 'archivedAt'>): boolean {
  if (record.archivedAt) return false
  return Object.values(record.services).some((s) => s && (s.status === 'in_progress' || s.status === 'waiting_client'))
}

/**
 * D-977 요청한 서류를 아직 안 올린 고객에게 보낼 안내 문구 — 고객 전용 페이지의 '해야 할 일' 로 안내한다.
 * 서류 이름과 주소만(내부 id · 금액 · 업무 내용 0). 저절로 보내지 않는다 — 복사해서 사람이 보낸다.
 * 아는 것만 적는다 — '못 받았다' 가 아니라 '고객 전용 페이지에 아직 올라오지 않았다'(다른 길로 보냈을 수 있다).
 */
export function portalDocNudgeText(opts: { who: string; titles: readonly string[]; url: string }): string {
  const titles = opts.titles.map((t) => t.trim()).filter(Boolean)
  return [
    `안녕하세요, ${opts.who}.`,
    titles.length === 1 ? `요청드린 서류 ${josa(`'${titles[0]}'`, '이/가')} 고객 전용 페이지에 아직 올라오지 않아 다시 안내드려요.` : `요청드린 서류 ${titles.length}가지가 고객 전용 페이지에 아직 올라오지 않아 다시 안내드려요.`,
    ...(titles.length > 1 ? titles.map((t) => `· ${t}`) : []),
    '',
    "아래 고객 전용 페이지에 로그인하신 뒤 '해야 할 일' 에서 올려 주시면 됩니다.",
    opts.url,
    '',
    '감사합니다.',
  ].join('\n')
}

/** 가입 안내 문구 — 홈페이지 가입 주소 · 가입 뒤 이 이메일을 알려 달라는 한 줄(내부 id · 업무 내용 0) */
export function portalInviteText(opts: { who: string; signupUrl: string; email?: string }): string {
  return [
    `안녕하세요, ${opts.who}.`,
    '미래AI랩 고객 전용 페이지(My MIRAE)에서 진행 상황 · 요청 자료 · 보고서를 한곳에서 보실 수 있어요.',
    '',
    `1) 아래 주소에서 가입해 주세요${opts.email ? `(이메일: ${opts.email})` : ''}.`,
    opts.signupUrl,
    '2) 가입하셨다고 알려 주시면 담당자가 회사와 연결해 드려요.',
    '',
    '감사합니다.',
  ].join('\n')
}
