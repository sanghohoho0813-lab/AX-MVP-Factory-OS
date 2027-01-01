/**
 * 마감·누락 경고 엔진 (순수 함수).
 *
 * 목적: 여러 업체를 동시에 볼 때 "빠뜨린 것"이 반드시 눈에 띄게 한다.
 * 저장소·화면에 의존하지 않으므로 단위 테스트로 검증한다.
 *
 * 판정 대상
 *  1) 업무 마감 초과 · 임박
 *  2) 착수했는데 필요 서류가 없어 막힌 업무
 *  3) 서류 유효기간 만료 · 임박
 *  4) 받기로 한 날이 지난 미수금 · 임박
 *  5) 고객 회신 장기 대기
 *  6) 진행 중인데 다음 할 일이 비어 있음
 */

import { notOurs } from './docOwner'
import { fundingFactsOf, isWaiting, lateTogether, laterOfSameMonthly, notDueYet, quietMonth } from './feeStatus'
import type {
  AlertSeverity,
  ClientOpsRecord,
  DocumentKey,
  DocumentState,
  OpsAlert,
  ServiceKey,
} from '../types/clientOps'
import { isCustomServiceKey, isGrantBookmark, serviceStateOf } from '../types/clientOps'
import type { DocumentMeta } from '../content/clientOpsCatalog'
import {
  DOC_EXPIRING_DAYS,
  DUE_SOON_DAYS,
  SERVICES,
  SERVICE_STATUS_LABEL,
  QUIET_DAYS,
  WAITING_TOO_LONG_DAYS,
  documentMeta,
  isServiceOpen,
  isServiceTouched,
  serviceMeta,
} from '../content/clientOpsCatalog'
import { netAmountOf } from './feeMath'
import { allDocumentMetas, emptyDocumentState } from './clientOpsDocuments'
import { localDateOf, todayLocalDate } from '../lib/appClock'
import { stepCount } from './workStepsCore'

/* ------------------------------------------------------------------ */
/* 날짜 유틸 (로컬 날짜 문자열 기준, 시간대 흔들림 없음)                 */
/* ------------------------------------------------------------------ */

/** 'YYYY-MM-DD' 를 UTC 자정 기준 숫자로 (일 단위 차이 계산용) */
function dateValue(ymd: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim())
  if (!m) return null
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/** from → to 까지 남은 일수. 음수면 이미 지남. 형식 오류면 null */
export function daysBetween(from: string, to: string): number | null {
  const a = dateValue(from)
  const b = dateValue(to)
  if (a === null || b === null) return null
  return Math.round((b - a) / 86_400_000)
}

/** 오늘 기준 남은 일수 */
export function daysLeftFrom(today: string, target: string): number | null {
  return daysBetween(today, target)
}

/** 발급일 + 유효개월 → 만료일 'YYYY-MM-DD' */
export function expiryDate(issuedAt: string, validMonths: number | null): string | null {
  if (validMonths === null) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(issuedAt.trim())
  if (!m) return null
  const y = Number(m[1])
  const mon = Number(m[2]) - 1
  const d = Number(m[3])
  // 월 이동 후 말일 보정 (예: 1/31 + 1개월 → 2/28)
  const target = new Date(Date.UTC(y, mon + validMonths, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d, lastDay))
  const yy = target.getUTCFullYear()
  const mm = String(target.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(target.getUTCDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

/** 남은 일수를 사람이 읽는 문구로 */
export function dueText(daysLeft: number | null): string {
  if (daysLeft === null) return '기한 미정'
  if (daysLeft < 0) return `${Math.abs(daysLeft)}일 지남`
  if (daysLeft === 0) return '오늘까지'
  if (daysLeft === 1) return '내일까지'
  return `${daysLeft}일 남음`
}

/**
 * D-1073 재무제표에 적힌 날이 결산일(12월 31일)이면 — 다음 결산서가 나올 때까지 가장 최근 것이다.
 * 예전에는 결산일 + 12개월이라 해마다 1월 1일이면 모든 업체의 재무제표가 '만료됨' 이 됐다(새 결산서는 법인 3월 · 성실신고 4 ~ 6월 · 개인 5월 신고 뒤에 나온다).
 * 발급일을 적은 것(표준재무제표증명)은 예전 그대로 발급일부터 센다.
 */
const FS_NAME = /재무제표|재무상태표|손익계산서|결산(?:서|보고서)/
const fsMonths = (label: string, issuedAt: string, months: number | null): number | null => (months !== null && FS_NAME.test(label) && /-12-31$/.test(issuedAt.trim()) ? Math.max(months, 17) : months)

/* ------------------------------------------------------------------ */
/* 서류 상태                                                            */
/* ------------------------------------------------------------------ */

export interface DocumentStatusView {
  key: DocumentKey
  label: string
  received: boolean
  /** 계산된 만료일 (유효기간 없는 서류거나 발급일 미입력이면 null) */
  expiresOn: string | null
  daysLeft: number | null
  expired: boolean
  expiringSoon: boolean
  /** 지금 실제로 쓸 수 있는 서류인지 (받았고 만료되지 않음) */
  usable: boolean
}

export function documentStatus(
  key: DocumentKey,
  state: DocumentState,
  today: string,
  /** 직접 만든 칸은 코드가 모른다(D-82) — 그 업체의 정의를 넘겨받는다 */
  metaOverride?: DocumentMeta,
): DocumentStatusView {
  const meta = metaOverride ?? documentMeta(key)
  // D-181: 서류에 찍힌 유효기간 끝이 있으면 그 날짜 — 없으면 발급일 + 유효 개월
  const printed = typeof state.validUntil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(state.validUntil) ? state.validUntil : null
  const expiresOn = state.received ? (printed ?? expiryDate(state.issuedAt, fsMonths(meta.label, state.issuedAt, meta.validMonths))) : null
  const daysLeft = expiresOn ? daysLeftFrom(today, expiresOn) : null
  const expired = daysLeft !== null && daysLeft < 0
  const expiringSoon = daysLeft !== null && daysLeft >= 0 && daysLeft <= DOC_EXPIRING_DAYS
  return {
    key,
    label: meta.label,
    received: state.received,
    expiresOn,
    daysLeft,
    expired,
    expiringSoon,
    // D-1083 다른 회사 서류로 표시된 칸은 이 업체 서류로 쓰지 않는다
    usable: state.received && !expired && !notOurs(state.note),
  }
}

/**
 * D-148: 유효기간을 따질 서류 칸 전부 — 기본 9종 + 직접 만든 칸(법인인감증명서 · 납세증명서 …).
 * 예전에는 기본 9종만 봐서 직접 만든 칸은 만료돼도 경고 · 달력에 안 떴다.
 * 같은 서류의 새 칸('법인인감증명서 (2)')이 쓸 수 있는 상태면 옛 칸의 만료는 빼다 — 이미 새로 받았다.
 */
export function documentsWithExpiry(record: ClientOpsRecord, today: string): { meta: DocumentMeta; view: DocumentStatusView & { expiresOn: string } }[] {
  const base = (l: string) => l.replace(/\s*\(\d+\)$/, '').replace(/[\s·ㆍ]/g, '')
  const all = allDocumentMetas(record).map((meta) => ({ meta, view: documentStatus(meta.key, record.documents[meta.key] ?? emptyDocumentState(), today, meta) }))
  const usableBase = new Set(all.filter((x) => x.view.usable).map((x) => base(x.meta.label)))
  // D-212: 같은 서류가 둘 이상이면(사업자등록증 · 사업자등록증 (2)) 가장 늦게 끝나는 한 장만 — 새로 받은 서류가 있는데
  // 옛 서류의 '곧 만료 · 새로 발급' 이 오늘 · 달력 · 서류 요청 문구 · 성과 보고서에 계속 뜨던 것
  const keep = new Map<string, { key: DocumentKey; end: string }>()
  for (const x of all) {
    if (!x.view.received || x.view.expiresOn === null) continue
    const b = base(x.meta.label)
    const cur = keep.get(b)
    if (!cur || x.view.expiresOn > cur.end) keep.set(b, { key: x.meta.key, end: x.view.expiresOn })
  }
  return all.filter(
    (x): x is { meta: DocumentMeta; view: DocumentStatusView & { expiresOn: string } } =>
      x.view.received && x.view.expiresOn !== null && !(x.view.expired && usableBase.has(base(x.meta.label))) && keep.get(base(x.meta.label))?.key === x.meta.key,
  )
}

/** 어떤 업무에 필요한 서류 중 지금 못 쓰는 것들 */
export function missingDocumentsFor(
  record: ClientOpsRecord,
  serviceKey: ServiceKey,
  today: string,
): DocumentStatusView[] {
  return serviceMeta(serviceKey)
    .requiredDocuments.map((key) => documentStatus(key, record.documents[key], today))
    .filter((view) => !view.usable)
}

/* ------------------------------------------------------------------ */
/* 진행률                                                               */
/* ------------------------------------------------------------------ */

export interface ClientOpsProgress {
  /** 해당 없음을 제외한 업무 중 완료 수 */
  servicesDone: number
  servicesTotal: number
  documentsUsable: number
  documentsTotal: number
  /** 미수금 합계(원) */
  /** 못 받은 청구액 합계 — 영업자 수수료를 빼기 전 */
  unpaidAmount: number
  /** 못 받은 '내 몫' 합계 — 화면에 보여 주는 값은 이것이다 (D-74) */
  unpaidNet: number
  /** 예정일이 지난 미수금 건수 */
  overduePayments: number
  percent: number
}

export function clientOpsProgress(record: ClientOpsRecord, today: string): ClientOpsProgress {
  // 보류와 해당 없음은 진척률 분모에서 뺀다.
  // 특허가 없는 회사에서 특허를 세면 영원히 100% 가 되지 않는다.
  // D-1013 직접 만든 항목은 손댄 업체에서만 센다 — 다른 업체와 계약하며 만든 일이 이 업체의 '남은 업무' 로 늘지 않게
  const applicable = SERVICES.filter((s) => {
    const st = serviceStateOf(record.services, s.key)
    return st.status !== 'on_hold' && st.status !== 'not_applicable' && (!isCustomServiceKey(s.key) || isServiceTouched(st))
  })
  const servicesDone = applicable.filter((s) => serviceStateOf(record.services, s.key).status === 'done').length
  // 직접 만든 칸도 함께 센다 — 그 업체에 필요해서 만든 칸이다 (D-82)
  const documentMetas = allDocumentMetas(record)
  const documentsUsable = documentMetas.filter(
    (d) => documentStatus(d.key, record.documents[d.key] ?? emptyDocumentState(), today, d).usable,
  ).length

  // D-140: 조건 대기(정책자금 조달 전 성공보수 등)는 못 받은 돈이 아니다
  const funding = fundingFactsOf(record.fundingApplications)
  const unpaid = record.fees.filter((f) => f.receivedAt === null && !notDueYet(f, funding, today))
  const unpaidAmount = unpaid.reduce((sum, f) => sum + (f.amount ?? 0), 0)
  const unpaidNet = unpaid.reduce((sum, f) => sum + netAmountOf(f), 0)
  const overduePayments = unpaid.filter((f) => {
    const d = f.dueDate ? daysLeftFrom(today, f.dueDate) : null
    return d !== null && d < 0
  }).length

  const servicesTotal = applicable.length
  const documentsTotal = documentMetas.length
  const denom = servicesTotal + documentsTotal
  const percent = denom === 0 ? 0 : Math.round(((servicesDone + documentsUsable) / denom) * 100)

  return {
    servicesDone,
    servicesTotal,
    documentsUsable,
    documentsTotal,
    unpaidAmount,
    unpaidNet,
    overduePayments,
    percent,
  }
}

/* ------------------------------------------------------------------ */
/* 경고 생성                                                            */
/* ------------------------------------------------------------------ */

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
}

function push(list: OpsAlert[], alert: OpsAlert): void {
  list.push(alert)
}

/** 업체 한 곳의 경고 */
export function buildClientAlerts(record: ClientOpsRecord, today: string): OpsAlert[] {
  const out: OpsAlert[] = []
  const name = record.companyName

  for (const meta of SERVICES) {
    const state = serviceStateOf(record.services, meta.key)
    if (!isServiceOpen(state.status)) continue

    // 1) 마감 초과 · 임박
    if (state.dueDate) {
      const left = daysLeftFrom(today, state.dueDate)
      if (left !== null && left < 0) {
        push(out, {
          id: `${record.id}:${meta.key}:overdue`,
          clientId: record.id,
          clientName: name,
          kind: 'task_overdue',
          severity: 'critical',
          title: `${meta.label} 마감이 ${Math.abs(left)}일 지났습니다`,
          detail: state.nextStep || `현재 상태: ${SERVICE_STATUS_LABEL[state.status]}`,
          serviceKey: meta.key,
          dueDate: state.dueDate,
          daysLeft: left,
        })
      } else if (left !== null && left <= DUE_SOON_DAYS) {
        push(out, {
          id: `${record.id}:${meta.key}:duesoon`,
          clientId: record.id,
          clientName: name,
          kind: 'task_due_soon',
          severity: 'warning',
          title: `${meta.label} 마감 ${dueText(left)}`,
          detail: state.nextStep || `현재 상태: ${SERVICE_STATUS_LABEL[state.status]}`,
          serviceKey: meta.key,
          dueDate: state.dueDate,
          daysLeft: left,
        })
      }
    }

    // 1-2) D-1052 하는 순서 — 지금 할 걸음에 적어 둔 날(업무 마감과 같은 날이면 위 줄 하나로)
    const step = stepCount(state)?.next
    if (step?.due && step.due !== state.dueDate) {
      const left = daysLeftFrom(today, step.due)
      if (left !== null && left <= DUE_SOON_DAYS) {
        push(out, {
          id: `${record.id}:${meta.key}:step:${step.id}`,
          clientId: record.id,
          clientName: name,
          kind: left < 0 ? 'task_overdue' : 'task_due_soon',
          severity: left < 0 ? 'critical' : 'warning',
          title: `${meta.label} — ${step.text} ${left < 0 ? `${Math.abs(left)}일 지났습니다` : dueText(left)}`,
          detail: `하기로 한 날 ${Number(step.due.slice(5, 7))}/${Number(step.due.slice(8, 10))}`,
          serviceKey: meta.key,
          dueDate: step.due,
          daysLeft: left,
        })
      }
    }

    /*
     * 2) (없앰) 필요 서류가 없어 막힘.
     *
     * 예전에는 여기서 "○○에 필요한 서류 N건이 없습니다" 를 경고로 냈다. 그런데
     * 서류는 요청해 두면 며칠 걸리는 일이지 '지금 해야 할 일' 이 아니다. 업무 6개
     * × 서류 10종이라 이 경고만으로 목록이 가득 차서, 정작 마감이 묻혔다.
     *
     * 대신 업체 안에서 조용히 표시한다 — 서류 탭에서 아직 안 받은 서류에 빨간
     * 표시를 두는 것으로 충분하다. 경고 목록·오늘 화면에는 올리지 않는다.
     */

    // 3) 고객 회신 장기 대기
    if (state.status === 'waiting_client' && state.waitingSince) {
      const waited = daysBetween(localDateOf(state.waitingSince), today)
      if (waited !== null && waited >= WAITING_TOO_LONG_DAYS) {
        push(out, {
          id: `${record.id}:${meta.key}:waiting`,
          clientId: record.id,
          clientName: name,
          kind: 'waiting_too_long',
          severity: 'warning',
          title: `${meta.label} — 고객 회신을 ${waited}일째 기다리는 중입니다`,
          detail: '다시 연락해 볼 시점입니다.',
          serviceKey: meta.key,
          dueDate: state.dueDate,
          daysLeft: state.dueDate ? daysLeftFrom(today, state.dueDate) : null,
        })
      }
    }

    // 4) 진행 중인데 다음 할 일이 비어 있음
    if (state.status === 'in_progress' && state.nextStep.trim() === '') {
      push(out, {
        id: `${record.id}:${meta.key}:nostep`,
        clientId: record.id,
        clientName: name,
        kind: 'no_next_step',
        severity: 'info',
        title: state.steps?.length ? `${meta.label} — 적어 둔 순서를 모두 끝냈습니다` : `${meta.label} — 다음에 할 일이 비어 있습니다`,
        detail: state.steps?.length ? '업무를 완료로 바꾸거나 남은 걸음을 더 적어 두세요.' : '무엇부터 할지 한 줄만 적어두면 다음에 헷갈리지 않습니다.',
        serviceKey: meta.key,
        dueDate: state.dueDate,
        daysLeft: state.dueDate ? daysLeftFrom(today, state.dueDate) : null,
      })
    }
  }

  // 5) 서류 유효기간 — D-148: 직접 만든 칸까지(같은 서류를 새로 받았으면 옛 칸은 뺌)
  for (const { meta, view } of documentsWithExpiry(record, today)) {
    const needed = SERVICES.filter(
      (s) => s.requiredDocuments.includes(meta.key) && isServiceOpen(serviceStateOf(record.services, s.key).status),
    )
    if (view.expired) {
      push(out, {
        id: `${record.id}:${meta.key}:docexpired`,
        clientId: record.id,
        clientName: name,
        kind: 'doc_expired',
        severity: needed.length > 0 ? 'critical' : 'warning',
        title: `${meta.label} 유효기간이 지났습니다`,
        detail:
          needed.length > 0
            ? `${needed.map((s) => s.label).join(', ')} 진행에 필요합니다. 새로 발급받으세요.`
            : '새로 발급받아 두세요.',
        serviceKey: null,
        dueDate: view.expiresOn,
        daysLeft: view.daysLeft,
      })
    } else if (view.expiringSoon) {
      push(out, {
        id: `${record.id}:${meta.key}:docexpiring`,
        clientId: record.id,
        clientName: name,
        kind: 'doc_expiring',
        severity: 'warning',
        title: `${meta.label} 유효기간 ${dueText(view.daysLeft)}`,
        detail: '미리 새로 발급받아 두면 신청 때 막히지 않습니다.',
        serviceKey: null,
        dueDate: view.expiresOn,
        daysLeft: view.daysLeft,
      })
    }
  }

  // 6) 수금 — D-140: 조건 대기는 받을 시점이 아니므로 알리지 않는다
  const feeFunding = fundingFactsOf(record.fundingApplications)
  for (const fee of record.fees) {
    if (fee.receivedAt !== null || !fee.dueDate || isWaiting(fee, feeFunding)) continue
    // D-1019 매달 받는 돈 — 아직 안 온 달 · 받는 날에서 며칠 안은 조용히 · 여러 달 밀렸으면 가장 오래된 달 한 줄
    if (quietMonth(fee, today) || laterOfSameMonthly(fee, record.fees)) continue
    const left = daysLeftFrom(today, fee.dueDate)
    if (left === null) continue
    if (left < 0) {
      const owed = lateTogether(fee, record.fees, today)
      push(out, {
        id: `${record.id}:fee:${fee.id}:overdue`,
        clientId: record.id,
        clientName: name,
        kind: 'payment_overdue',
        severity: 'critical',
        title: `${owed.label} 입금 예정일이 ${Math.abs(left)}일 지났습니다`,
        detail: owed.amount ? `${owed.amount.toLocaleString('ko-KR')}원 미입금` : '금액 미정',
        serviceKey: fee.serviceKey,
        dueDate: fee.dueDate,
        daysLeft: left,
      })
    } else if (left <= DUE_SOON_DAYS) {
      push(out, {
        id: `${record.id}:fee:${fee.id}:duesoon`,
        clientId: record.id,
        clientName: name,
        kind: 'payment_due_soon',
        severity: 'info',
        title: `${fee.label} 입금 예정 ${dueText(left)}`,
        detail: fee.amount ? `${fee.amount.toLocaleString('ko-KR')}원` : '금액 미정',
        serviceKey: fee.serviceKey,
        dueDate: fee.dueDate,
        daysLeft: left,
      })
    }
  }

  // 7) 정책자금 신청 마감
  for (const app of record.fundingApplications) {
    const open = app.status === 'watching' || app.status === 'preparing'
    if (!open || !app.applyDueDate) continue
    const left = daysLeftFrom(today, app.applyDueDate)
    if (left === null) continue
    const name = app.programName || '정책자금 공고'
    if (left < 0) {
      // D-157: 도전 체크만 한 공고는 마감이 지나면 조용히 내려놓는다(접수 안 했다고 빨간 경고를 쌓지 않는다)
      if (isGrantBookmark(app)) continue
      push(out, {
        id: `${record.id}:funding:${app.id}:overdue`,
        clientId: record.id,
        clientName: record.companyName,
        kind: 'funding_overdue',
        severity: 'critical',
        title: `${name} 신청 마감이 ${Math.abs(left)}일 지났습니다`,
        detail: app.institution ? `${app.institution} · 접수했는지 적혀 있지 않습니다` : '접수했는지 적혀 있지 않습니다',
        serviceKey: 'policyFund',
        dueDate: app.applyDueDate,
        daysLeft: left,
      })
    } else if (left <= DUE_SOON_DAYS) {
      push(out, {
        id: `${record.id}:funding:${app.id}:duesoon`,
        clientId: record.id,
        clientName: record.companyName,
        kind: 'funding_due_soon',
        severity: 'warning',
        title: `${name} 신청 마감 ${dueText(left)}`,
        detail: app.institution || '서류를 미리 준비하세요.',
        serviceKey: 'policyFund',
        dueDate: app.applyDueDate,
        daysLeft: left,
      })
    }
  }

  /*
   * 8) 한동안 조용한 업체.
   *
   * 컨설팅에서 실제로 놓치는 것은 "마감이 지난 일" 보다 "그냥 잊힌 업체" 다.
   * 마감도 없고 서류도 다 있으면 어떤 경고도 뜨지 않아 목록 아래로 조용히
   * 가라앉는다. 그러다 몇 달 뒤에 "그 회사 어떻게 됐지" 가 된다.
   *
   * 그래서 기록이 끊긴 기간을 본다. 활동 기록(자동)과 메모(수기) 중 마지막
   * 시각을 기준으로 QUIET_DAYS 를 넘으면 알린다. 계약 전 업체도 대상이다 —
   * 오히려 계약 전이 더 잘 잊힌다.
   */
  const lastTouch = [
    ...record.activity.map((a) => a.at),
    ...record.notes_list.map((n) => n.updatedAt),
    record.updatedAt,
  ]
    .filter((v) => typeof v === 'string' && v !== '')
    .sort()
    .pop()
  if (lastTouch) {
    const quiet = daysBetween(localDateOf(lastTouch), today)
    if (quiet !== null && quiet >= QUIET_DAYS) {
      push(out, {
        id: `${record.id}:quiet`,
        clientId: record.id,
        clientName: name,
        kind: 'client_quiet',
        severity: 'info',
        title: `${quiet}일째 아무 기록이 없습니다`,
        detail: '잊히기 전에 한 번 연락하거나, 끝난 건이면 계약 완료로 바꾸세요.',
        serviceKey: null,
        dueDate: '',
        daysLeft: null,
      })
    }
  }

  return out
}

/** 전 업체 통합 경고 — 급한 순으로 정렬 */
export function buildAllAlerts(
  records: ClientOpsRecord[],
  today: string = todayLocalDate(),
): OpsAlert[] {
  const all = records
    .filter((r) => r.status !== 'completed' && r.archivedAt === null)
    .flatMap((r) => buildClientAlerts(r, today))

  return all.sort((a, b) => {
    const s = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
    if (s !== 0) return s
    // 날짜가 있는 항목이 먼저, 그중 더 급한(작은) 순
    if (a.daysLeft === null && b.daysLeft === null) return a.clientName.localeCompare(b.clientName)
    if (a.daysLeft === null) return 1
    if (b.daysLeft === null) return -1
    if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft
    return a.clientName.localeCompare(b.clientName)
  })
}

export interface AlertSummary {
  total: number
  critical: number
  warning: number
  info: number
  /** 업체별 심각 경고 수 */
  criticalByClient: Record<string, number>
  /** 업체별 '곧 처리' 경고 수 */
  warningByClient: Record<string, number>
}

export function summarizeAlerts(alerts: OpsAlert[]): AlertSummary {
  const criticalByClient: Record<string, number> = {}
  const warningByClient: Record<string, number> = {}
  for (const a of alerts) {
    if (a.severity === 'critical') {
      criticalByClient[a.clientId] = (criticalByClient[a.clientId] ?? 0) + 1
    } else if (a.severity === 'warning') {
      warningByClient[a.clientId] = (warningByClient[a.clientId] ?? 0) + 1
    }
  }
  return {
    total: alerts.length,
    critical: alerts.filter((a) => a.severity === 'critical').length,
    warning: alerts.filter((a) => a.severity === 'warning').length,
    info: alerts.filter((a) => a.severity === 'info').length,
    criticalByClient,
    warningByClient,
  }
}

/* ------------------------------------------------------------------ */
/* 업체 정렬 (급한 순)                                                  */
/* ------------------------------------------------------------------ */

/**
 * 급한 업체가 위로 오도록 정렬한다.
 * 1) 심각 경고 수 → 2) 전체 경고 수 → 3) 가장 급한 마감(작은 daysLeft) → 4) 이름
 */
export function sortClientsByUrgency(
  records: ClientOpsRecord[],
  today: string = todayLocalDate(),
): ClientOpsRecord[] {
  const score = new Map<string, { critical: number; total: number; soonest: number }>()
  for (const r of records) {
    const list = buildClientAlerts(r, today)
    const days = list.map((a) => a.daysLeft).filter((d): d is number => d !== null)
    score.set(r.id, {
      critical: list.filter((a) => a.severity === 'critical').length,
      total: list.length,
      soonest: days.length > 0 ? Math.min(...days) : Number.POSITIVE_INFINITY,
    })
  }
  const done = (r: ClientOpsRecord) => (r.status === 'completed' ? 1 : 0)
  return [...records].sort((a, b) => {
    if (done(a) !== done(b)) return done(a) - done(b)
    const sa = score.get(a.id)!
    const sb = score.get(b.id)!
    if (sa.critical !== sb.critical) return sb.critical - sa.critical
    if (sa.total !== sb.total) return sb.total - sa.total
    if (sa.soonest !== sb.soonest) return sa.soonest - sb.soonest
    return a.companyName.localeCompare(b.companyName)
  })
}
