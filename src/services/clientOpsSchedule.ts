/**
 * 일정 수집 — 전 업체의 모든 기한을 한 목록으로 모은다 (순수 함수).
 *
 * 모으는 것: 업무 마감 · 정책자금 신청 마감 · 수금 예정일 · 서류 유효기간 만료일 · 다음 약속(D-120).
 * 달력·오늘 화면이 이 결과만 사용한다.
 */

import type { ClientOpsRecord, ServiceKey } from '../types/clientOps'
import { isGrantBookmark, serviceStateOf } from '../types/clientOps'
import {
  SERVICES,
  SERVICE_STATUS_LABEL,
  isServiceOpen,
} from '../content/clientOpsCatalog'
import { documentsWithExpiry, daysLeftFrom } from './clientOpsAlerts'
import { todayLocalDate } from '../lib/appClock'
import { applyDocViews } from './grants/grantApply'
import { afterDates } from './grants/afterShape'
import { rateCut } from './grants/rateCut'
import { customFactValue, directorYearsOf } from './customerFacts'
import { settleMonthOf } from './fiscalMonth'
import { isAuditor, officerEndsWith, officerTermsOf } from './registryTax'
import { EXPERTS, answeredDue, openHanded } from './handed'
import { planDates } from './hirePlan'
import { keepDays } from './keepRights'
import { promiseDate, promisedDays, yearText } from './offerYear'

export type ScheduleKind = 'next' | 'task' | 'funding' | 'payment' | 'document' | 'tool'

export interface ScheduleEvent {
  id: string
  /** YYYY-MM-DD */
  date: string
  kind: ScheduleKind
  clientId: string
  clientName: string
  title: string
  detail: string
  serviceKey: ServiceKey | null
  /** 이미 처리된 건인지 (지난 일정 회색 표시) */
  done: boolean
  /** 오늘 기준 남은 일수 */
  daysLeft: number | null
  /** D-138: 지나면 신청할 수 없는 기한(도구 기한 중) */
  hard?: boolean
}

export const SCHEDULE_KIND_LABEL: Record<ScheduleKind, string> = {
  // D-158: 대표 — '다음 약속' 보다 그냥 '일정'
  next: '일정',
  task: '업무 마감',
  funding: '자금 · 지원사업 신청',
  payment: '수금 예정',
  document: '서류 만료',
  tool: '도구 기한',
}

/** 종류별 색 (달력 점·칩) */
/**
 * 일정 종류 표시.
 *
 * 종류는 작은 점 하나로만 구분한다. 칸 전체를 종류색으로 칠하면 달력이
 * 색 모자이크가 되어 정작 '오늘 뭐가 있나' 가 보이지 않는다.
 */
export const SCHEDULE_KIND_CLASS: Record<ScheduleKind, { dot: string; chip: string; cell: string }> = {
  // cell · bar (D-156): PC 달력 칸의 한 줄 · 그날 목록 왼쪽 띠 — 대표 요청 '색을 입혀 눈에 들어오게'. 옅은 바탕 + 진한 글씨로 글은 읽히게
  next: { dot: 'bg-brand-600', chip: 'border-brand-200 bg-brand-50 text-brand-800', cell: 'border-brand-200 bg-brand-50 text-brand-800' },
  task: { dot: 'bg-cat-plan-500', chip: 'border-slate-200 bg-white text-slate-600', cell: 'border-cat-plan-200 bg-cat-plan-50 text-cat-plan-700' },
  funding: { dot: 'bg-cat-fund-500', chip: 'border-slate-200 bg-white text-slate-600', cell: 'border-cat-fund-200 bg-cat-fund-50 text-cat-fund-700' },
  payment: { dot: 'bg-cat-money-500', chip: 'border-slate-200 bg-white text-slate-600', cell: 'border-cat-money-200 bg-cat-money-50 text-cat-money-700' },
  document: { dot: 'bg-cat-doc-500', chip: 'border-slate-200 bg-white text-slate-600', cell: 'border-cat-doc-200 bg-cat-doc-50 text-cat-doc-700' },
  tool: { dot: 'bg-cat-client-500', chip: 'border-slate-200 bg-white text-slate-600', cell: 'border-cat-client-200 bg-cat-client-50 text-cat-client-700' },
}

/** 한 업체의 일정 */
export function buildClientSchedule(record: ClientOpsRecord, today: string): ScheduleEvent[] {
  if (record.archivedAt !== null) return []
  const out: ScheduleEvent[] = []
  const name = record.companyName || '(이름 없음)'

  // 다음 약속 (D-120) — 1차 미팅 · 자료 받기 · 견적 회신 … 지나도 '끝남' 이 아니다(바꿀 때까지 남는다)
  if (record.nextActionDueDate) {
    out.push({
      id: `${record.id}:next`,
      date: record.nextActionDueDate,
      kind: 'next',
      clientId: record.id,
      clientName: name,
      title: record.nextAction || '다음 할 일',
      detail: '',
      serviceKey: null,
      done: false,
      daysLeft: daysLeftFrom(today, record.nextActionDueDate),
    })
  }

  // 업무 마감
  for (const meta of SERVICES) {
    const st = serviceStateOf(record.services, meta.key)
    if (!st.dueDate) continue
    const open = isServiceOpen(st.status)
    out.push({
      id: `${record.id}:task:${meta.key}`,
      date: st.dueDate,
      kind: 'task',
      clientId: record.id,
      clientName: name,
      title: meta.label,
      detail: st.nextStep || SERVICE_STATUS_LABEL[st.status],
      serviceKey: meta.key,
      done: !open,
      daysLeft: daysLeftFrom(today, st.dueDate),
    })
  }

  // D-1052 하는 순서에 적어 둔 날 — 아직 안 끝낸 걸음만(업무 마감과 같은 날이면 위 줄 하나로)
  for (const meta of SERVICES) {
    const st = serviceStateOf(record.services, meta.key)
    if (!isServiceOpen(st.status)) continue
    for (const s of st.steps ?? []) {
      if (!s.due || s.doneOn || s.due === st.dueDate) continue
      out.push({
        id: `${record.id}:step:${meta.key}:${s.id}`,
        date: s.due,
        kind: 'task',
        clientId: record.id,
        clientName: name,
        title: `${meta.shortLabel || meta.label} — ${s.text}`,
        detail: SERVICE_STATUS_LABEL[st.status],
        serviceKey: meta.key,
        done: false,
        daysLeft: daysLeftFrom(today, s.due),
      })
    }
  }

  // D-380 임원 임기(회사 정보 '임원 임기' — 등기부에서 읽은 3년 끝나는 날) → 중임 등기. 한 달 넘게 지난 날은 옛 등기부일 수 있어 내려놓는다
  // D-382 정관 이사 임기(1~3년)를 알면 그 임기로 다시 센다
  const directorYears = directorYearsOf(record)
  for (const t0 of officerTermsOf(customFactValue(record, '임원 임기'))) {
    const t = { ...t0, ends: officerEndsWith(t0, directorYears, settleMonthOf(record) ?? 12) }
    const audit = isAuditor(t.role)
    const left = daysLeftFrom(today, t.ends)
    if (left === null || left < -30) continue
    out.push({
      id: `${record.id}:officer:${t.name}:${t.ends}`,
      date: t.ends,
      kind: 'task',
      clientId: record.id,
      clientName: name,
      title: `임원 임기 만료 — ${t.role} ${t.name} 중임 등기`,
      detail: audit ? '감사 임기는 정기총회가 끝날 때까지 · 총회에서 정하고 2주 안에 등기' : `바뀐 임원은 2주 안에 등기 · 늦으면 과태료(${directorYears ? `정관 임기 ${directorYears}년` : '정관 임기 확인'})`,
      serviceKey: null,
      done: false,
      daysLeft: left,
    })
  }

  // 정책자금 신청 마감
  for (const app of record.fundingApplications) {
    if (!app.applyDueDate) continue
    const open = app.status === 'watching' || app.status === 'preparing'
    // D-157: 도전 체크만 한 공고는 마감이 지나면 일정에서 내려놓는다('마감 지난 신청' 으로 남지 않게)
    if (isGrantBookmark(app) && app.applyDueDate < today) continue
    out.push({
      id: `${record.id}:funding:${app.id}`,
      date: app.applyDueDate,
      kind: 'funding',
      clientId: record.id,
      clientName: name,
      title: app.programName || '정책자금 신청',
      detail: fundingDetail(record, app, today, open),
      serviceKey: 'policyFund',
      done: !open,
      daysLeft: daysLeftFrom(today, app.applyDueDate),
    })
  }

  // D-1080 신청을 받기 시작하는 날(정책자금) — 그날 낼 수 있게
  for (const app of record.fundingApplications) {
    if (!app.applyOpenDate || app.applyOpenDate === app.applyDueDate || !(app.status === 'watching' || app.status === 'preparing') || app.applyOpenDate < today) continue
    out.push({
      id: `${record.id}:funding-open:${app.id}`,
      date: app.applyOpenDate,
      kind: 'funding',
      clientId: record.id,
      clientName: name,
      title: `신청 시작 — ${app.programName || '정책자금'}`,
      detail: fundingDetail(record, app, today, true),
      serviceKey: 'policyFund',
      done: false,
      daysLeft: daysLeftFrom(today, app.applyOpenDate),
    })
  }

  // D-152: 접수한 신청의 결과 발표 예정일 — 지나면 '결과 적기' 를 챙기게 남는다
  for (const app of record.fundingApplications) {
    if (!app.resultDueDate || !(app.status === 'submitted' || app.status === 'reviewing')) continue
    out.push({
      id: `${record.id}:funding-result:${app.id}`,
      date: app.resultDueDate,
      kind: 'funding',
      clientId: record.id,
      clientName: name,
      title: `결과 발표 — ${app.programName || '지원사업'}`,
      detail: app.institution || '',
      serviceKey: 'policyFund',
      done: false,
      daysLeft: daysLeftFrom(today, app.resultDueDate),
    })
  }

  // D-1098 선정된 뒤 — 협약 · 회사 부담금 · 사업기간 끝 · 결과보고 · 정산 / 융자는 원금 갚기 시작하는 날
  for (const app of record.fundingApplications) {
    const cut = rateCut(record, app)
    for (const d of [...afterDates(app), ...(cut ? [{ key: 'rate', on: cut.on, word: '이자 낮추기 신청해 볼 때', hard: false }] : [])]) {
      out.push({
        id: `${record.id}:funding-after:${d.key}:${app.id}`,
        date: d.on,
        kind: 'funding',
        clientId: record.id,
        clientName: name,
        title: `${d.word} — ${app.programName || '지원사업'}`,
        detail: app.institution || '',
        serviceKey: 'policyFund',
        // 사업기간 끝 · 원금 갚기 시작 · 이자 낮추기는 그날이 오는 것이지 우리가 끝낼 일이 아니다 — 지나면 '지남' 으로 남기지 않는다
        done: d.on < today && (d.key === 'end' || d.key === 'repay' || d.key === 'rate'),
        daysLeft: daysLeftFrom(today, d.on),
        ...(d.hard ? { hard: true as const } : {}),
      })
    }
  }

  // 수금 예정
  for (const fee of record.fees) {
    if (!fee.dueDate) continue
    out.push({
      id: `${record.id}:fee:${fee.id}`,
      date: fee.dueDate,
      kind: 'payment',
      clientId: record.id,
      clientName: name,
      title: fee.label,
      detail: fee.amount ? `${fee.amount.toLocaleString('ko-KR')}원` : '금액 미정',
      serviceKey: fee.serviceKey,
      done: fee.receivedAt !== null,
      daysLeft: daysLeftFrom(today, fee.dueDate),
    })
  }

  // 서류 만료
  // D-148: 직접 만든 칸(법인인감증명서 · 납세증명서 …)도 달력 · 오늘에
  for (const { meta, view } of documentsWithExpiry(record, today)) {
    out.push({
      id: `${record.id}:doc:${meta.key}`,
      date: view.expiresOn,
      kind: 'document',
      clientId: record.id,
      clientName: name,
      title: `${meta.label} 만료`,
      detail: '새로 발급받아야 합니다',
      serviceKey: null,
      done: false,
      daysLeft: view.daysLeft,
    })
  }

  // D-1110 인증 · 확인서를 다시 신청할 마지막 날 · 특허 연차료 내는 날
  for (const k of keepDays(record, today)) {
    out.push({
      id: `${record.id}:keep:${k.id}`,
      date: k.on,
      kind: 'document',
      clientId: record.id,
      clientName: name,
      title: k.title,
      detail: k.detail,
      serviceKey: null,
      done: false,
      daysLeft: daysLeftFrom(today, k.on),
      hard: true,
    })
  }

  // D-1120 전문가가 답을 주기로 한 날
  for (const h of record.sales?.stage === 'lost' ? [] : openHanded(record)) {
    // 답이 왔으면 지난 일로 남기지 않는다
    if (!h.due || answeredDue(h)) continue
    out.push({
      id: `${record.id}:handed:${h.id}`,
      date: h.due,
      kind: 'task',
      clientId: record.id,
      clientName: name,
      // 일정은 AI 도우미에도 실린다 — 맡은 분 이름은 적지 않는다(누르면 그 줄에 있다)
      title: `${h.what} — ${EXPERTS[h.role].label} 답 받는 날`,
      detail: '전문가에게 넘긴 일',
      serviceKey: null,
      done: false,
      daysLeft: daysLeftFrom(today, h.due),
    })
  }

  // D-1107 들은 채용 · 정규직 전환 · 육아휴직 계획 — 그달 첫날 · 뽑은 청년의 참여 신청 마감
  for (const d of planDates(record, today)) {
    out.push({
      id: `${record.id}:hire:${d.id}`,
      date: d.on,
      kind: 'tool',
      clientId: record.id,
      clientName: name,
      title: d.title,
      detail: d.detail,
      serviceKey: null,
      // 계획은 그날 끝낼 일이 아니다 — 그달이 시작되면 '지남' 으로 남기지 않는다(뽑으셨는지는 확인할 것이 묻는다)
      done: !d.hard && d.on < today,
      daysLeft: daysLeftFrom(today, d.on),
      ...(d.hard ? { hard: true as const } : {}),
    })
  }

  // 도구가 계산한 기한 (D-89) — 고용지원금 회차 신청일 · 연구소 사후관리 기한 …
  for (const result of record.toolResults) {
    for (const [i, d] of result.deadlines.entries()) {
      out.push({
        id: `${record.id}:tool:${result.id}:${i}`,
        date: d.date,
        kind: 'tool',
        clientId: record.id,
        clientName: name,
        title: d.title,
        detail: d.note || result.title,
        serviceKey: null,
        // D-210: 도구 기한은 '했다' 는 기록이 없다 — 날짜가 지났다고 '처리됨' 이 아니다(못 낸 고용지원금 회차가 줄 긋고 사라졌다).
        // 지나면 '지남' 으로 남고, 오늘 화면에도 30일 동안 늦은 일로 보인다
        // D-236: 다만 '했다' 고 표시한 기한(홍보 글 '올렸어요')은 처리됨 — 올린 글이 늦은 일로 남았다
        done: d.done === true,
        daysLeft: daysLeftFrom(today, d.date),
        ...(d.hard ? { hard: true } : {}),
      })
    }
  }

  // D-1113 계약한 제안서에 '챙겨 드립니다' 라고 적은 날 — 임원 임기 · 확인서처럼 위에서 이미 세는 날(ev:)은 한 번만.
  //   '했다' 는 기록이 없는 약속이라 지나면 회색(늦은 일로 쌓지 않는다) · 달만 아는 것은 그 달 첫 평일
  for (const r of promisedDays(record, today)) {
    if (!/^\d{4}-\d{2}(-\d{2})?$/.test(r.on) || r.key.startsWith('ev:')) continue
    const date = promiseDate(r.on, today, r.key)
    out.push({
      id: `${record.id}:promise:${r.key}`,
      date,
      kind: 'task',
      clientId: record.id,
      clientName: name,
      title: yearText(r, true),
      detail: '제안서에 챙겨 드리기로 한 일',
      serviceKey: null,
      done: date < today,
      daysLeft: daysLeftFrom(today, date),
    })
  }

  return out
}

/** 전 업체 일정 (날짜순) */
export function buildAllSchedule(
  records: ClientOpsRecord[],
  today: string = todayLocalDate(),
): ScheduleEvent[] {
  return records
    .flatMap((r) => buildClientSchedule(r, today))
    .sort((a, b) => (a.date === b.date ? a.clientName.localeCompare(b.clientName) : a.date.localeCompare(b.date)))
}

/** 날짜별로 묶는다 */
export function groupByDate(events: ScheduleEvent[]): Map<string, ScheduleEvent[]> {
  const map = new Map<string, ScheduleEvent[]>()
  for (const e of events) {
    const list = map.get(e.date)
    if (list) list.push(e)
    else map.set(e.date, [e])
  }
  return map
}

/** 달력 격자 — 해당 월을 감싸는 6주(일요일 시작) */
export function monthGrid(year: number, month1to12: number): string[] {
  const first = new Date(Date.UTC(year, month1to12 - 1, 1))
  const start = new Date(first)
  start.setUTCDate(1 - first.getUTCDay())
  const days: string[] = []
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(start)
    d.setUTCDate(start.getUTCDate() + i)
    days.push(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`,
    )
  }
  return days
}

/** 이번 주(오늘 포함 7일) 안에 처리해야 할 일정 */
export function upcomingWithin(events: ScheduleEvent[], days: number): ScheduleEvent[] {
  return events.filter((e) => !e.done && e.daysLeft !== null && e.daysLeft >= 0 && e.daysLeft <= days)
}

/** 이미 지났는데 아직 안 끝난 일정 */
export function overdueEvents(events: ScheduleEvent[]): ScheduleEvent[] {
  return events.filter((e) => !e.done && e.daysLeft !== null && e.daysLeft < 0)
}

/** D-757 주간 보기 — 그 날이 든 주(일요일 시작) 7일 */
export function weekGrid(date: string): string[] {
  const [y, m, d] = date.split('-').map(Number)
  const base = new Date(Date.UTC(y, m - 1, d))
  const days: string[] = []
  for (let i = 0; i < 7; i += 1) {
    const x = new Date(Date.UTC(y, m - 1, d - base.getUTCDay() + i))
    days.push(`${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(x.getUTCDate()).padStart(2, '0')}`)
  }
  return days
}

/** D-757 주 이름 — '12월 6일 ~ 12일' · 달이 걸치면 '11월 29일 ~ 12월 5일' · 해가 걸치면 해까지 */
export function weekLabel(days: string[]): string {
  if (days.length === 0) return ''
  const a = days[0]
  const b = days[days.length - 1]
  const md = (s: string) => `${Number(s.slice(5, 7))}월 ${Number(s.slice(8))}일`
  if (a.slice(0, 4) !== b.slice(0, 4)) return `${a.slice(0, 4)}년 ${md(a)} ~ ${b.slice(0, 4)}년 ${md(b)}`
  if (a.slice(5, 7) !== b.slice(5, 7)) return `${md(a)} ~ ${md(b)}`
  return `${md(a)} ~ ${Number(b.slice(8))}일`
}

export function shiftMonth(year: number, month1to12: number, delta: number): [number, number] {
  const m = month1to12 - 1 + delta
  return [year + Math.floor(m / 12), ((m % 12) + 12) % 12 + 1]
}

/** D-151: 신청 준비 건은 '서류 3/6 · 18:00 마감' 을 함께 — 오늘 · 달력에서 무엇이 모자란지 바로 보이게 */
function fundingDetail(record: ClientOpsRecord, app: ClientOpsRecord['fundingApplications'][number], today: string, open: boolean): string {
  const parts = [app.institution || '']
  if (open && app.docs?.length) {
    const views = applyDocViews(record, app, today)
    const ready = views.filter((v) => v.state === 'ok' || v.state === 'manual_done').length
    parts.push(ready === views.length ? '서류 다 모음' : `서류 ${ready}/${views.length}`)
  }
  if (app.applyDueTime) parts.push(`${app.applyDueTime} 마감`)
  return parts.filter(Boolean).join(' · ')
}
