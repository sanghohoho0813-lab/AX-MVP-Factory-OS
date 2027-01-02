/**
 * 업체 성과 보고서 (D-154) — 고객 미팅 · 재계약 때 드리는 '함께 만든 성과' 한 장.
 *
 * 고객에게 드리는 종이라 **고객이 봐도 되는 것만** 담는다.
 *   넣는 것: 확보한 자금(지원사업 선정 · 지원금/정책자금 실제 입금 · 고용지원금 받은 회차 D-1008) · 끝낸 업무 · 진행 중인 업무와 다음 단계 ·
 *            도구 판정의 요약 글(도구가 고객용으로 만든 summary) · 정리된 서류 수 · 다음에 챙길 것(마감 · 서류 만료).
 *   빼는 것: 수수료 · 수금 · 영업자 · 메모 · 업무 일기 · 영업 정보 · 내부 메모(note) · 도구 입력값(data).
 *
 * 기간은 올해 · 최근 12개월 · 계약 뒤 전체 중 고른다. 규칙 계산이다 — 외부 호출 · LLM 0.
 */

import { afterDates } from './grants/afterShape'
import type { ClientOpsRecord, ServiceKey } from '../types/clientOps'
import { isCustomDocumentKey, isGrantApp, isGrantBookmark } from '../types/clientOps'
import { openDoc } from './openDoc'
import { SERVICE_STATUS_LABEL, serviceFullName } from '../content/clientOpsCatalog'
import { sayName } from './sayName'
import { allDocumentMetas } from './clientOpsDocuments'
import { daysLeftFrom, documentStatus, documentsWithExpiry } from './clientOpsAlerts'
import { localDateOf } from '../lib/appClock'
import { EMPTY_SUBSIDY, sameSubsidy, subsidyLines, subsidyNote, type SubsidyBook, type SubsidyShort } from './subsidyIncome'
import { goalTitle, goalsDoneIn, goalsUnsure } from './yearGoals'
import { customerWho } from './customerWho'
import { isUsualStep } from './workStepsUsual'
import { depositsOf } from './grants/deposits'

export type ReportPeriod = 'lastYear' | 'year' | 'last12' | 'contract'

export const REPORT_PERIOD_LABEL: Record<ReportPeriod, string> = {
  lastYear: '작년',
  year: '올해',
  last12: '최근 12개월',
  contract: '계약 뒤 전체',
}

/**
 * D-1060 해가 바뀌면 '올해' 는 하루 이틀치다 — 한 해 성과를 드리는 철(1 ~ 3월)에는 '작년' 을 고를 수 있고, 1 · 2월에는 작년이 먼저다.
 * 작년에 함께한 적이 없는 업체(올해 계약)는 예전 그대로.
 */
export function reportPeriods(record: Pick<ClientOpsRecord, 'contract' | 'createdAt'>, today: string): { list: ReportPeriod[]; first: ReportPeriod } {
  const m = Number(today.slice(5, 7))
  const since = dayOf(record.contract.signedAt) || dayOf(record.createdAt)
  const had = m <= 3 && !!since && since < `${today.slice(0, 4)}-01-01`
  return { list: had ? ['lastYear', 'year', 'last12', 'contract'] : ['year', 'last12', 'contract'], first: had && m <= 2 ? 'lastYear' : 'year' }
}

/** 고객 종이 · 카톡 글에 쓰는 기간 이름 — '작년' 대신 해를 적는다('2026년') */
export const reportPeriodWord = (r: Pick<ClientReport, 'period' | 'from'>): string => (r.period === 'lastYear' ? `${r.from.slice(0, 4)}년` : REPORT_PERIOD_LABEL[r.period])

export interface ReportMoneyLine {
  name: string
  /** 입금까지 됐으면 executed(금액 = 실제 입금액), 선정만이면 selected(금액 = 선정 금액) */
  kind: 'selected' | 'executed'
  amount: number
  date: string
  /** 입금 줄에도 선정일을 함께(한 사업 한 줄) */
  selectedAt?: string
  /** D-1008 고용지원금 — '직원 3명 · 4번 입금'(이름은 싣지 않는다) */
  note?: string
}

export interface ReportNextLine {
  date: string
  daysLeft: number | null
  text: string
}

export interface ClientReport {
  companyName: string
  representativeName: string
  /** 담당자 — 대표자 이름을 모를 때 부르는 말에만 쓴다 */
  contactName: string
  period: ReportPeriod
  from: string
  to: string
  /** 머리 숫자 */
  headline: {
    /** 확보한 자금 — 실제 입금된 지원금 · 정책자금 합계(없으면 선정 금액 합계) */
    securedTotal: number
    securedBasis: 'executed' | 'selected' | 'none'
    /** D-1008 입금된 것이 있어 securedTotal 에 들지 않은 선정 금액(아직 입금 전) — 글에서 따로 말한다 */
    pendingTotal: number
    selectedCount: number
    /** D-1064 선정 · 승인된 것이 무엇인가 — 공고로 낸 신청이 하나도 없으면(정책자금만) '정책자금 승인', 섞였으면 둘 다 */
    selectedWord: string
    /** 아직 입금 전인 금액을 부르는 말 */
    selectedMoneyWord: string
    doneCount: number
    documentsReady: number
  }
  money: ReportMoneyLine[]
  /** D-1008 지원사업 신청 건에 같은 이름이 있어 뺀 고용지원금(화면에만 알린다) */
  subsidyOverlap: string[]
  /** 신청 건에는 더 큰 금액이 '선정 · 입금 전' 으로 적혀 있던 고용지원금(화면에만 알린다 — 종이에는 받은 금액만) */
  subsidyShort: SubsidyShort[]
  done: { label: string; date: string }[]
  /** D-1128 그 기간에 이룬 목표 */
  goals: { text: string; date: string; /** 해만 안다 */ yearOnly?: boolean }[]
  /** 우리끼리 하는 말이 섞인 것 같아 뺀 목표(내 화면에만 알린다) */
  goalsHeld: { text: string; date: string; yearOnly?: boolean }[]
  /** 이룬 날을 몰라 이 기간 것인지 모르는 목표(해) — 내 화면에만 */
  goalsUnsure: { text: string; year: number }[]
  /** own = 내가 적은 다음 할 일(D-1057 화면에서 켜야 종이에 들어간다) — 보통 순서 글 그대로면 없음 */
  inProgress: { key?: string; label: string; status: string; nextStep: string; dueDate: string; own?: true }[]
  tools: { title: string; verdict: string; summary: string; date: string }[]
  next: ReportNextLine[]
}

const DAY = /^\d{4}-\d{2}-\d{2}/
// D-212: 시각이 붙은 값(끝낸 때 · 결과를 붙인 때)은 한국 날짜로 — 예전에는 UTC 로 잘라 오전 9시 전에 끝낸 일이 전날로 적혔다(1/1 이면 올해에서 빠짐)
const dayOf = (iso: string | null | undefined) => (iso && DAY.test(iso) ? localDateOf(iso) : '')

/**
 * 고객 종이에 넣어도 되는 도구 결과(D-212). 크레탑은 '미팅 전 1장 요약 · 우선 미팅 질문 · 추천 컨설팅 항목' 같은 영업 준비 글이라 넣지 않는다.
 * 새 도구는 여기에 적어야 들어간다 — 모르는 것은 빼는 쪽이 안전하다.
 */
export const REPORT_TOOL_KEYS: ReadonlySet<string> = new Set(['startup-tax', 'policy-funding', 'employment', 'labcare', 'tax', 'cert-os', 'content', 'homepage'])

function addMonths(ymd: string, months: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + months, 1))
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}

/** 기간의 시작일 — 계약 뒤 전체인데 계약일이 없으면 업체를 만든 날 */
export function reportFrom(record: Pick<ClientOpsRecord, 'contract' | 'createdAt'>, period: ReportPeriod, today: string): string {
  if (period === 'year') return `${today.slice(0, 4)}-01-01`
  if (period === 'lastYear') return `${Number(today.slice(0, 4)) - 1}-01-01`
  if (period === 'last12') {
    const f = addMonths(today, -12)
    const [y, m, d] = f.split('-').map(Number)
    const next = new Date(Date.UTC(y, m - 1, d + 1))
    return next.toISOString().slice(0, 10)
  }
  return dayOf(record.contract.signedAt) || dayOf(record.createdAt) || `${today.slice(0, 4)}-01-01`
}

const serviceLabel = (key: ServiceKey) => serviceFullName(key)

/**
 * D-681 range — 고객 화면 경과 보고처럼 '최근 2주 · 지난 보고 이후' 같은 기간을 직접 줄 때(없으면 예전 그대로 period 로).
 * 성과 계산 규칙(선정 · 입금 한 줄 · 도구 목록 · 서류 수)은 같은 것을 쓴다 — 보고서마다 규칙이 갈리지 않게.
 *
 * D-1008 subsidy — 고용지원금 모듈에서 [수령 확인] 한 회차(부르는 쪽이 `loadSubsidyBooks` 로 읽어 넘긴다 · 없으면 예전 그대로).
 */
export function buildClientReport(record: ClientOpsRecord, today: string, period: ReportPeriod = 'year', range?: { from: string; to: string }, subsidy: SubsidyBook = EMPTY_SUBSIDY, openSteps?: ReadonlySet<string>): ClientReport {
  const from = range?.from ?? reportFrom(record, period, today)
  const to = range?.to ?? (period === 'lastYear' ? `${Number(today.slice(0, 4)) - 1}-12-31` : today)
  const inRange = (d: string) => !!d && d >= from && d <= to

  // 확보한 자금 — 선정(그 기간에 결과) · 실제 입금(그 기간에 입금)
  const money: ReportMoneyLine[] = []
  // 한 사업은 한 줄 — 입금됐으면 입금(선정일 함께), 아니면 선정
  for (const a of record.fundingApplications) {
    const name = sayName(a.programName) || '지원사업'
    const selectedIn = a.status === 'selected' && inRange(dayOf(a.resultAt)) && (a.approvedAmount ?? 0) > 0
    // D-1065 나눠 들어왔으면 들어온 날마다 한 줄(그 기간에 들어온 것만 — 첫날에 전액이 들어온 것으로 쓰지 않는다)
    const paid = depositsOf(a).filter((d) => inRange(d.on))
    if (paid.length) {
      for (const d of paid) money.push({ name, kind: 'executed', amount: d.amount, date: d.on, ...(dayOf(a.resultAt) ? { selectedAt: dayOf(a.resultAt) } : {}) })
    } else if (selectedIn) {
      money.push({ name, kind: 'selected', amount: a.approvedAmount as number, date: dayOf(a.resultAt) })
    }
  }
  // D-1008 받은 고용지원금 — 지원금마다 한 줄(그 기간의 마지막 입금일)
  // 신청 건이 '선정 · 입금 전' 으로만 적혀 있고 실제로는 받았으면 받은 줄로 바꾼다(한 사업 한 줄 · 입금 먼저)
  const sub = subsidyLines(subsidy, money.filter((m) => m.kind === 'executed').map((m) => m.name), inRange)
  const subsidyShort: SubsidyShort[] = []
  for (let i = money.length - 1; i >= 0; i--) {
    const m = money[i]
    const got = m.kind === 'selected' ? sub.lines.filter((l) => sameSubsidy(m.name, l.name)) : []
    if (!got.length) continue
    const received = got.reduce((s, l) => s + l.amount, 0)
    if (received < m.amount) subsidyShort.unshift({ name: m.name, selected: m.amount, received })
    money.splice(i, 1)
  }
  for (const l of sub.lines) money.push({ name: l.name, kind: 'executed', amount: l.amount, date: l.date, note: subsidyNote(l) })
  money.sort((x, y) => x.date.localeCompare(y.date))
  const executedTotal = money.filter((m) => m.kind === 'executed').reduce((s, m) => s + m.amount, 0)
  const selectedTotal = money.filter((m) => m.kind === 'selected').reduce((s, m) => s + m.amount, 0)
  const selectedApps = record.fundingApplications.filter((a) => a.status === 'selected' && inRange(dayOf(a.resultAt)))
  const selectedCount = selectedApps.length
  // 손으로 적은 건은 정책자금일 수도 · 지원사업일 수도 있다 — 이름에 융자 · 자금 · 보증이 적힌 것만 정책자금으로 본다(모르면 예전처럼 지원사업)
  const loans = selectedApps.filter((a) => !isGrantApp(a) && /자금|융자|대출|보증/.test(a.programName) && !/지원\s*사업|지원금|보조금|바우처/.test(a.programName)).length
  const selectedWord = !loans ? '지원사업 선정' : loans === selectedCount ? '정책자금 승인' : '자금 · 지원사업 선정'
  const selectedMoneyWord = !loans ? '선정된 지원금' : loans === selectedCount ? '승인된 정책자금' : '선정 · 승인된 자금'

  // 업무 — 끝낸 것(그 기간) · 진행 중(지금)
  // D-1128 그 기간에 이룬, 함께 정한 목표
  const reached = goalsDoneIn(record, from, to, today)
  const done: ClientReport['done'] = []
  const inProgress: ClientReport['inProgress'] = []
  for (const [key, st] of Object.entries(record.services) as [ServiceKey, ClientOpsRecord['services'][ServiceKey]][]) {
    if (!st) continue
    if (st.status === 'done' && inRange(dayOf(st.completedAt))) done.push({ label: serviceLabel(key), date: dayOf(st.completedAt) })
    else if (st.status === 'in_progress' || st.status === 'waiting_client') {
      const step = st.nextStep.trim()
      const own = !!step && !isUsualStep(serviceLabel(key), step)
      inProgress.push({ key, label: serviceLabel(key), status: SERVICE_STATUS_LABEL[st.status], nextStep: own && !openSteps?.has(key) ? '' : step, dueDate: dayOf(st.dueDate), ...(own ? { own: true as const } : {}) })
    }
  }
  done.sort((x, y) => x.date.localeCompare(y.date))

  // 도구 판정 — 고객용 요약 글만, 같은 도구는 가장 최근 것 하나
  const latest = new Map<string, ClientOpsRecord['toolResults'][number]>()
  for (const t of record.toolResults) {
    if (!REPORT_TOOL_KEYS.has(t.toolKey) || !inRange(dayOf(t.createdAt))) continue
    const prev = latest.get(t.toolKey)
    if (!prev || t.createdAt > prev.createdAt) latest.set(t.toolKey, t)
  }
  const tools = [...latest.values()]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((t) => ({ title: t.title, verdict: t.verdictLabel, summary: t.summary.trim().slice(0, 400), date: dayOf(t.createdAt) }))

  // 정리된 서류 — 지금 쓸 수 있는 서류 가짓수(D-212: '사업자등록증' 과 '사업자등록증 (2)' 는 한 가지)
  const documentsReady = new Set(
    allDocumentMetas(record)
      .filter((m) => {
        const s = record.documents[m.key]
        return s?.received && documentStatus(m.key, s, today, m).usable
      })
      .map((m) => m.label.replace(/\s*\(\d+\)$/, '').replace(/[\s·ㆍ]/g, '')),
  ).size

  // 다음에 챙길 것 — 60일 안의 신청 마감 · 결과 발표 · 업무 마감 · 서류 만료
  const until = addMonths(today, 2)
  const next: ReportNextLine[] = []
  const push = (date: string, text: string) => {
    if (date && date >= today && date <= until) next.push({ date, daysLeft: daysLeftFrom(today, date), text })
  }
  for (const a of record.fundingApplications) {
    // D-157: 대표가 '도전해 볼 만함' 으로만 고른 공고는 고객 종이에 '신청 마감' 으로 적지 않는다
    // 아직 살펴보는 중인 것을 '신청 마감' 이라고 적으면 고객은 신청하는 줄 안다
    if ((a.status === 'watching' || a.status === 'preparing') && a.applyDueDate && !isGrantBookmark(a)) push(a.applyDueDate, `${sayName(a.programName) || '지원사업'} ${a.status === 'watching' ? '신청할지 정하기(마감)' : '신청 마감'}`)
    if ((a.status === 'submitted' || a.status === 'reviewing') && a.resultDueDate) push(a.resultDueDate, `${sayName(a.programName) || '지원사업'} 결과 발표`)
    // D-1098 선정된 뒤 — 협약 · 결과보고 · 원금 갚기 시작
    for (const d of afterDates(a)) push(d.on, `${sayName(a.programName) || '지원사업'} ${d.word}`)
  }
  for (const s of inProgress) if (s.dueDate) push(s.dueDate, `${s.label}${s.nextStep ? ` — ${s.nextStep}` : ''}`)
  for (const { meta, view } of documentsWithExpiry(record, today)) 
    // D-1057 이름 뒤에 메모를 붙여 둔 칸('주주명부 (차명 2명 정리 전)')은 고객 종이에 적지 않는다
    if (view.expiresOn && (!isCustomDocumentKey(meta.key) || openDoc(meta.label.replace(/\s*\(\d+\)$/, '')))) push(view.expiresOn, `${meta.label} 유효기간 끝 — 새로 발급`)
  next.sort((a, b) => a.date.localeCompare(b.date))

  return {
    companyName: record.companyName,
    representativeName: record.representativeName,
    contactName: record.contactName,
    period,
    from,
    to,
    headline: {
      securedTotal: executedTotal || selectedTotal,
      securedBasis: executedTotal ? 'executed' : selectedTotal ? 'selected' : 'none',
      pendingTotal: executedTotal ? selectedTotal : 0,
      selectedCount,
      selectedWord,
      selectedMoneyWord,
      doneCount: done.length,
      documentsReady,
    },
    money,
    subsidyOverlap: sub.overlap,
    subsidyShort,
    done,
    goals: reached.filter((g) => g.say).map((g) => ({ text: g.text, date: g.on, ...(g.yearOnly ? { yearOnly: true } : {}) })),
    goalsHeld: reached.filter((g) => !g.say).map((g) => ({ text: g.text, date: g.on, ...(g.yearOnly ? { yearOnly: true } : {}) })),
    goalsUnsure: goalsUnsure(record, from, to, today).map((g) => ({ text: goalTitle(g), year: g.year })),
    inProgress,
    tools,
    next: next.slice(0, 8),
  }
}

/** 짧은 원 표기 — 1.2억원 · 3,000만원 · 5,000원 (카톡 글에 쓴다) */
export const wonShort = (n: number) => (n >= 100_000_000 ? `${Math.round((n / 100_000_000) * 10) / 10}억원` : n >= 10_000 ? `${Math.round(n / 10_000).toLocaleString('ko-KR')}만원` : `${n.toLocaleString('ko-KR')}원`)
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 카톡으로 보낼 짧은 요약 */
export function reportKakao(r: ClientReport): string {
  const who = customerWho({ representativeName: r.representativeName, contactName: r.contactName }, `${r.companyName} 담당자님`)
  const lines = [`안녕하세요, ${who}.`, `${reportPeriodWord(r)}(${md(r.from)} ~ ${md(r.to)}) 함께 만든 성과를 정리해 드립니다.`, '']
  if (r.headline.securedBasis !== 'none') lines.push(`· ${r.headline.securedBasis === 'executed' ? '확보한 자금(입금)' : r.headline.selectedMoneyWord}: ${wonShort(r.headline.securedTotal)}`)
  if (r.headline.pendingTotal) lines.push(`· ${r.headline.selectedMoneyWord}(입금 전): ${wonShort(r.headline.pendingTotal)}`)
  if (r.headline.selectedCount) lines.push(`· ${r.headline.selectedWord}: ${r.headline.selectedCount}건`)
  if (r.goals.length) lines.push(`· 함께 정한 목표를 이룬 것: ${r.goals.map((g) => g.text).join(' · ')}`)
  if (r.done.length) lines.push(`· 끝낸 업무: ${r.done.map((d) => d.label).join(' · ')}`)
  if (r.inProgress.length) lines.push(`· 진행 중: ${r.inProgress.map((d) => d.label).join(' · ')}`)
  if (r.headline.documentsReady) lines.push(`· 바로 쓸 수 있게 정리된 서류: ${r.headline.documentsReady}가지`)
  if (r.next.length) {
    lines.push('', '다음에 챙길 것')
    for (const n of r.next.slice(0, 4)) lines.push(`· ${md(n.date)} ${n.text}`)
  }
  lines.push('', '자세한 내용은 정리한 보고서로 드리겠습니다. 감사합니다.')
  return lines.join('\n')
}
