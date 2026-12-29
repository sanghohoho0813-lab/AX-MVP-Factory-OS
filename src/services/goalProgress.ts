/**
 * D-909 맡기기 — 맡긴 일이 지금 어디까지 왔나(순수 함수 · 저장 · 화면 0).
 *
 * 대표(2026-12-14): "AI 비서 역할을 되게 잘해야 — 피클 · 뮤즈처럼." 뮤즈의 핵심은 긴 목표를 맡기면 끝까지 따라가고, 어디까지 왔는지 보여 주는 것.
 *  - 맡긴 일은 업무 일기 할 일 한 줄(새 표 0) — service_key 칸에 'goal:docs · goal:money · goal:contract · goal:svc:<업무> · goal:all'.
 *    (할 일 종류 personal · company 와 같은 칸 · 같은 방식 — 쓴 사람 본인만 읽고 쓴다 · RLS 그대로)
 *  - 어디까지 왔나는 **그 화면이 쓰는 값 그대로** 계산한다(새 판단 0):
 *      서류 = 업체 한 줄 · 내일 준비 한 장의 '덜 받은 서류'(요청한 서류 · 진행 중 업무의 빠진 서류 — pendingDocs)
 *      돈 = 돈 탭(moneyPlanOf — 지금 받을 돈 + 조건부 · 예정)
 *      계약 = 영업 단계(salesStageOf)
 *      업무 = 업무 탭의 상태(services[key].status) + 그 업무의 빠진 서류(missingDocumentsFor)
 *  - 끝났는지는 사람이 기록한 것으로만 본다 — 저절로 할 일을 끝내지 않는다(알리기만 · 끝내는 것은 사람이).
 */
import type { JournalEntry } from '../types/bridge'
import type { ClientOpsRecord } from '../types/clientOps'
import { serviceStateOf } from '../types/clientOps'
import { SERVICES, SERVICE_KEYS, SERVICE_STATUS_LABEL, isServiceStarted, isServiceTouched } from '../content/clientOpsCatalog'
import { missingDocumentsFor } from './clientOpsAlerts'
import { askedWhen, openRequests, requestProgress } from './docRequests'
import { isLaterMonth, moneyPlanOf } from './feeStatus'
import { salesStageLabelOf, salesStageOf } from './salesPipeline'

export type GoalWhat = 'docs' | 'money' | 'contract' | 'svc' | 'all'

export interface Goal {
  what: GoalWhat
  /** what === 'svc' 일 때 업무 열쇠(policyFund …) */
  svc?: string
}

export const GOAL_PREFIX = 'goal:'
export const GOAL_CONTENT_HEAD = '맡긴 일 · '

/** 업무 일기 service_key ↔ 맡긴 일 */
export const goalKey = (g: Goal): string => `${GOAL_PREFIX}${g.what}${g.what === 'svc' && g.svc ? `:${g.svc}` : ''}`
export function goalOfKey(key: string | null | undefined): Goal | null {
  const m = /^goal:(docs|money|contract|all|svc)(?::([A-Za-z0-9_-]{1,40}))?$/.exec(String(key ?? ''))
  if (!m) return null
  if (m[1] === 'svc') return m[2] && SERVICE_KEYS.includes(m[2] as never) ? { what: 'svc', svc: m[2] } : null
  return { what: m[1] as GoalWhat }
}
export const isGoalEntry = (e: Pick<JournalEntry, 'serviceKey' | 'entryType'>): boolean => e.entryType === 'follow_up' && goalOfKey(e.serviceKey) !== null

const svcLabel = (key?: string): string => SERVICES.find((s) => s.key === key)?.shortLabel ?? '업무'

/** '서류 다 받기' · '정책자금 끝까지' — 할 일 글 · 한 장 머리 */
export function goalLabel(g: Goal): string {
  if (g.what === 'docs') return '서류 다 받기'
  if (g.what === 'money') return '받을 돈 다 받기'
  if (g.what === 'contract') return '계약까지'
  if (g.what === 'svc') return `${svcLabel(g.svc)} 끝까지`
  return '끝까지(서류 · 돈 · 업무)'
}
/** 끝났을 때 한 줄 — 알림 · 한 장 */
export function goalDoneText(g: Goal): string {
  if (g.what === 'docs') return '서류를 다 받았어요'
  if (g.what === 'money') return '받을 돈을 다 받았어요'
  if (g.what === 'contract') return '계약했어요'
  if (g.what === 'svc') return `${svcLabel(g.svc)} 업무가 완료됐어요`
  return '서류 · 돈 · 업무가 다 끝났어요'
}
/** 업체 화면 어느 탭에서 보나 */
export function goalTab(g: Goal): string {
  return g.what === 'docs' ? 'docs' : g.what === 'money' ? 'fees' : g.what === 'svc' ? 'work' : g.what === 'contract' ? 'overview' : 'overview'
}

/** 기다리는 요청이 모두 '주시기로 한 날' 전이면 가장 이른 날 */
const dueOfAll = (list: readonly { due: string }[]): string => (list.length && list.every((p) => p.due) ? list.map((p) => p.due).sort()[0] : '')

/**
 * 덜 받은 서류 — 요청한 서류가 있으면 그 요청(받음 n/m · 며칠째), 없으면 진행 중 업무의 빠진 서류.
 * 업체 한 줄 · 내일 준비 한 장 · 맡긴 일이 같은 함수(D-867 · D-909).
 */
export function pendingDocs(record: ClientOpsRecord, today: string): { asked: { got: number; total: number; days: number; due: string } | null; labels: string[] } {
  const open = openRequests(record).map((r) => requestProgress(record, r, today))
  const waiting = open.filter((p) => !p.done)
  if (waiting.length) {
    const labels = [...new Set(waiting.flatMap((p) => p.pending.map((x) => x.item.label)))]
    return { asked: { got: open.reduce((s, p) => s + p.got, 0), total: open.reduce((s, p) => s + p.total, 0), days: Math.max(...waiting.map((p) => p.waitingDays)), due: dueOfAll(waiting) }, labels }
  }
  const labels = [...new Set(SERVICE_KEYS.filter((k) => isServiceStarted(serviceStateOf(record.services, k).status)).flatMap((k) => missingDocumentsFor(record, k, today).map((v) => v.label)))]
  return { asked: null, labels }
}

export interface GoalState {
  done: boolean
  /** 지금 어디까지 — 한 줄 */
  line: string
  /** 남은 것(서류 이름 · 받을 돈 · 다음 할 일) */
  left: string[]
  /** 이 업체에 맡길 것이 처음부터 없나(받을 서류 · 돈이 하나도 적혀 있지 않음) — 끝남이 아니라 '살펴볼 것 없음' */
  empty?: boolean
}

const man = (n: number): string => {
  const v = Math.round(n)
  if (Math.abs(v) >= 1e8) {
    const eok = Math.floor(v / 1e8)
    const rest = Math.round((v - eok * 1e8) / 1e4)
    return `${eok}억${rest ? ` ${rest.toLocaleString('ko-KR')}만` : ''}원`
  }
  if (Math.abs(v) >= 1e4) return `${Math.round(v / 1e4).toLocaleString('ko-KR')}만원`
  return `${v.toLocaleString('ko-KR')}원`
}

/**
 * 서류 — 요청한 서류(받음 n/m) + 진행 중 업무에 필요한 서류를 함께 본다.
 * (요청한 것만 보면 그것을 다 받은 순간 '업무에 필요한 서류' 가 새로 나타나 처음 한 장과 말이 달라진다 — 처음부터 둘 다)
 */
function docsState(record: ClientOpsRecord, today: string): GoalState {
  const open = openRequests(record).map((r) => requestProgress(record, r, today))
  const waiting = open.filter((p) => !p.done)
  const reqLabels = [...new Set(waiting.flatMap((p) => p.pending.map((x) => x.item.label)))]
  const svcLabels = [...new Set(SERVICE_KEYS.filter((k) => isServiceStarted(serviceStateOf(record.services, k).status)).flatMap((k) => missingDocumentsFor(record, k, today).map((v) => v.label)))]
  const extra = svcLabels.filter((l) => !reqLabels.includes(l))
  const labels = [...reqLabels, ...extra]
  if (!labels.length) {
    const total = open.reduce((s, p) => s + p.total, 0)
    return { done: true, line: total ? `요청한 서류 ${total}/${total} 받음 · 업무에 필요한 서류도 다 있음` : '받을 서류가 남아 있지 않아요', left: [] }
  }
  if (waiting.length) {
    const got = open.reduce((s, p) => s + p.got, 0)
    const total = open.reduce((s, p) => s + p.total, 0)
    const days = Math.max(...waiting.map((p) => p.waitingDays))
    return { done: false, line: `요청한 서류 ${got}/${total} 받음 · ${askedWhen(days, dueOfAll(waiting), '0일째')}${extra.length ? ` · 업무에 필요한 서류 ${extra.length}개 더` : ''}`, left: labels.slice(0, 8) }
  }
  return { done: false, line: `받을 서류 ${labels.length}개 남음`, left: labels.slice(0, 8) }
}

function moneyState(record: ClientOpsRecord, today: string): GoalState {
  const m = moneyPlanOf(record, today)
  if (m.planned <= 0 && m.contract <= 0) return { done: false, empty: true, line: '돈 탭에 받을 돈이 아직 적혀 있지 않아요', left: [] }
  // D-1019 매달 받는 돈의 아직 안 온 달은 '남은 돈' 이 아니다 — 빼지 않으면 1년 내내 · 이어 넣으면 영영 끝나지 않는다
  const ahead = record.fees.reduce((n, f) => n + (isLaterMonth(f, today) ? (f.amount ?? 0) : 0), 0)
  const later = Math.max(0, m.later - ahead)
  const remain = m.now + later
  if (remain <= 0 && m.unknownCount === 0 && m.received <= 0 && ahead > 0) return { done: false, line: '아직 받을 날이 된 달이 없어요', left: [] }
  if (remain <= 0 && m.unknownCount === 0) return { done: true, line: `받은 돈 ${man(m.received)} — ${ahead > 0 ? '지금까지 받을 돈은 다 받음' : '남은 돈 없음'}`, left: [] }
  const left: string[] = []
  if (m.overdue) left.push(`받을 날 지난 돈 ${man(m.overdue)}`)
  if (m.now - m.overdue > 0) left.push(`지금 청구할 돈 ${man(m.now - m.overdue)}`)
  if (later) left.push(`조건부 · 예정 ${man(later)}`)
  if (m.unknownCount) left.push(`금액을 안 적은 항목 ${m.unknownCount}개`)
  return { done: false, line: `받은 돈 ${man(m.received)} · 남은 돈 ${man(remain)}`, left }
}

function contractState(record: ClientOpsRecord): GoalState {
  const st = salesStageOf(record)
  if (st === 'contracted') return { done: true, line: '계약 완료', left: [] }
  const next = record.nextAction?.trim()
  return { done: false, line: `영업 단계 — ${salesStageLabelOf(record)}`, left: next ? [`다음 할 일: ${next.slice(0, 40)}`] : [] }
}

function svcState(record: ClientOpsRecord, key: string, today: string): GoalState {
  const st = record.services[key as keyof typeof record.services]
  if (!st) return { done: false, empty: true, line: '그 업무 칸을 찾지 못했어요', left: [] }
  const label = svcLabel(key)
  if (st.status === 'done') return { done: true, line: `${label} — 완료`, left: [] }
  const left: string[] = []
  const missing = missingDocumentsFor(record, key as never, today).map((v) => v.label)
  if (missing.length) left.push(`빠진 서류: ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? ` 외 ${missing.length - 4}개` : ''}`)
  if (st.nextStep.trim()) left.push(`다음: ${st.nextStep.trim().slice(0, 40)}`)
  const due = /^\d{4}-\d{2}-\d{2}$/.test(st.dueDate) ? ` · 목표 ${Number(st.dueDate.slice(5, 7))}/${Number(st.dueDate.slice(8, 10))}` : ''
  return { done: false, line: `${label} — ${SERVICE_STATUS_LABEL[st.status]}${due}`, left }
}

/** 맡긴 일 하나가 지금 어디까지 */
export function goalState(g: Goal, record: ClientOpsRecord, today: string): GoalState {
  if (g.what === 'docs') return docsState(record, today)
  if (g.what === 'money') return moneyState(record, today)
  if (g.what === 'contract') return contractState(record)
  if (g.what === 'svc') return svcState(record, g.svc ?? '', today)
  // 끝까지 — 서류 · 돈(적혀 있으면) · 진행 중 업무가 모두 끝나야
  const parts: GoalState[] = [docsState(record, today)]
  const money = moneyState(record, today)
  if (!money.empty) parts.push(money)
  for (const s of SERVICES) {
    const st = serviceStateOf(record.services, s.key)
    if (st && isServiceTouched(st) && st.status !== 'done' && st.status !== 'not_applicable' && st.status !== 'on_hold') parts.push(svcState(record, s.key, today))
  }
  const open = parts.filter((p) => !p.done)
  if (!open.length) return { done: true, line: '서류 · 돈 · 업무 모두 끝', left: [] }
  return { done: false, line: open.map((p) => p.line).slice(0, 3).join(' · '), left: open.flatMap((p) => p.left).slice(0, 8) }
}

export interface GoalRow {
  entry: JournalEntry
  goal: Goal
  record: ClientOpsRecord | null
  state: GoalState | null
}

/** 아직 안 끝낸 맡긴 일(끝낸 할 일은 빼고) — 기록이 없으면 state null */
export function goalsOf(entries: readonly JournalEntry[], records: readonly ClientOpsRecord[], today: string): GoalRow[] {
  const byId = new Map(records.map((r) => [r.id, r]))
  const out: GoalRow[] = []
  for (const e of entries) {
    if (e.entryType !== 'follow_up' || e.completed) continue
    const goal = goalOfKey(e.serviceKey)
    if (!goal) continue
    const record = e.clientId ? (byId.get(e.clientId) ?? null) : null
    out.push({ entry: e, goal, record, state: record && !record.archivedAt ? goalState(goal, record, today) : null })
  }
  // 끝난 것 먼저(알려 드릴 것) · 그다음 기한이 가까운 차례
  return out.sort((a, b) => Number(!!b.state?.done) - Number(!!a.state?.done) || (a.entry.dueDate ?? '9999').localeCompare(b.entry.dueDate ?? '9999') || a.entry.createdAt.localeCompare(b.entry.createdAt))
}
