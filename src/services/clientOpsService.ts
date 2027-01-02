/**
 * 고객사 운영 저장소 — 통합 모델(ClientOpsRecord) 읽기·쓰기.
 *
 * 저장 키는 기존과 동일(STORAGE_KEYS.operationsClients)하게 유지하고,
 * 예전 형식(tasks/contractDeposit/successFee)으로 저장된 값은 읽을 때
 * 자동으로 새 형식으로 승격한다. 기존에 입력한 내용은 사라지지 않는다.
 */

import { cleanRefunds } from './feeRefund'
import { answerLost, insertOnce, lookAgain, sameContent, sameSig } from './insertOnce'
import { getDataModeConfig } from '../data/dataMode'
import { getSupabaseClient } from '../lib/supabase/client'
import { readShelf } from '../lib/supabase/rowShelf'
import { generateId, notifyStoreChanged, readJson, STORAGE_KEYS, writeJson } from '../storage/localStore'
import { localDateOf, nowIso, todayLocalDate } from '../lib/appClock'
import { withStartFees } from './contractStart'
import { formatFileSize } from '../lib/format'
import {
  DOCUMENTS,
  COMPANY_INFO_DOCUMENT_KEYS,
  FEE_KIND_LABEL,
  allServiceMetas,
  noteBuiltinServiceUse,
  itemsRead,
  serviceCallName,
  normalizeServiceStatus,
} from '../content/clientOpsCatalog'
import {
  ACTIVITY_LIMIT,
  documentFileText,
  documentReceivedText,
  feeReceivedText,
  fundingStatusText,
  serviceDueText,
  serviceStatusText,
  withActivity,
} from './clientOpsActivity'
import type {
  ToolDeadline,
  ToolResult,
  ActivityEntry,
  ProvisionalMark,
  ClientNote,
  ClientOpsRecord,
  ContractInfo,
  ContractStart,
  RenewOffer,
  CustomDocument,
  CustomProfileField,
  DiagnosisGiven,
  DocUploadLog,
  FactCandidate,
  ShareholderRelation,
  ShareholderRow,
  FactMeta,
  FactSource,
  FundingApplication,
  FundingStatus,
  ClientOpsStatus,
  CreateClientOpsInput,
  DocumentKey,
  DocumentState,
  FeeItem,
  ProfileGroupKey,
  ServiceKey,
  ServiceState,
} from '../types/clientOps'
import { CONTRACT_KIND_LABEL, FEE_CONDITION_ORDER, emptyContract, isCustomDocumentKey, isCustomServiceKey, isProfileGroupKey, type FeeConditionKind } from '../types/clientOps'
import { documentMetaOf, makeCustomDocumentKey } from './clientOpsDocuments'
import { normalizeSales } from './salesPipeline'
import { normalizeDocRequests } from './docRequests'
import { normalizeNotices, normalizeSentTrace } from './noticeShape'
import { normalizeUploadHint } from './uploadHint'
import { normalizeApptGo } from './apptGo'
import { normalizeReviews } from './reviewShape'
import { normalizeHirePlans } from './hirePlanShape'
import { normalizeHanded } from './handedShape'
import { normalizeYearGoals } from './yearGoalShape'
import { normalizeCaseConsent } from './marketing/clientCase'
import { applyMine, bothAdded, conflictRows, editsOnto, mergeClientEdits, type MergeConflict, rebaseOnOwn, recordGap } from './clientMerge'
import { sentMemory } from './sentMark'
import { nextStepText, normalizeSteps } from './workStepsCore'
import { normalizeDeposits } from './grants/deposits'
import { normalizeAfter } from './grants/afterShape'

/* ------------------------------------------------------------------ */
/* 기본값 · 정규화 (예전 형식 자동 승격 포함)                            */
/* ------------------------------------------------------------------ */

/**
 * D-1093 번호 없이 저장된 예전 줄(받을 돈 · 메모 · 신청 건 …)의 번호 — 몇 번을 읽어도 같게(자리 + 내용으로).
 * 읽을 때마다 새 번호를 붙이면, 두 기기 고침을 합칠 때 같은 줄이 '내가 더한 줄' 로 보여 받을 돈이 두 줄이 된다.
 */
function lineId(tag: string, i: number, row: unknown): string {
  let h = 5381
  const s = JSON.stringify(row) ?? ''
  for (let k = 0; k < s.length; k += 1) h = ((h * 33) ^ s.charCodeAt(k)) >>> 0
  return `old-${tag}-${i}-${h.toString(36)}`
}

export function defaultService(): ServiceState {
  return {
    status: 'not_started',
    dueDate: '',
    nextStep: '',
    note: '',
    startedAt: null,
    completedAt: null,
    waitingSince: null,
  }
}

function defaultServices(): Record<ServiceKey, ServiceState> {
  // D-188: 화면에서 숨긴 기본 6종도 저장 모양에는 늘 둔다(팀장 화면에서 저장해도 그 칸 값이 사라지지 않게)
  return Object.fromEntries(allServiceMetas().map((s) => [s.key, defaultService()])) as Record<
    ServiceKey,
    ServiceState
  >
}

function defaultDocument(): DocumentState {
  return { received: false, issuedAt: '', fileName: '', fileSize: 0, storagePath: '', note: '', updatedAt: null }
}

function defaultDocuments(): Record<DocumentKey, DocumentState> {
  return Object.fromEntries(DOCUMENTS.map((d) => [d.key, defaultDocument()])) as Record<
    DocumentKey,
    DocumentState
  >
}

/** 예전 형식의 한 조각 (읽기 전용 승격에만 사용) */
interface LegacyShape {
  tasks?: Record<string, { completed?: boolean; dueDate?: string; note?: string }>
  contractDepositAmount?: number | null
  contractDepositReceived?: boolean
  successFeeAmount?: number | null
  successFeeReceived?: boolean
  fundingStatus?: string
  fundingNote?: string
}

function upgradeServices(
  raw: Partial<ClientOpsRecord> & LegacyShape,
): Record<ServiceKey, ServiceState> {
  const base = defaultServices()

  // 새 형식이 이미 있으면 그것을 우선 사용
  if (raw.services && typeof raw.services === 'object') {
    const stored = raw.services as Record<string, Partial<ServiceState>>
    // 직접 만든 항목이 아직 목록에 올라오기 전에 저장되는 일이 없도록,
    // 저장돼 있던 custom_ 키는 목록에 없어도 그대로 지킨다.
    const keys = new Set<ServiceKey>([...allServiceMetas().map((s) => s.key), ...Object.keys(stored).filter(isCustomServiceKey)])
    for (const key of keys) {
      const v = stored[key]
      base[key] ??= defaultService()
      if (!v) continue
      // 저장된 값이 예전 8단계일 수 있다 — 읽는 자리에서 현재 5단계로 옮긴다
      // D-1052 하는 순서 — 못 읽는 줄은 빼고 · 있으면 '다음에 할 일' 은 아직 안 끝낸 첫 걸음
      const { steps: rawSteps, ...rest } = v
      const steps = normalizeSteps(rawSteps)
      base[key] = { ...base[key], ...rest, status: normalizeServiceStatus(v.status), ...(steps.length ? { steps, nextStep: nextStepText(steps) } : {}) }
    }
    return base
  }

  // 예전 tasks → services 승격 (completed:true → 완료)
  if (raw.tasks && typeof raw.tasks === 'object') {
    for (const s of allServiceMetas()) {
      const legacy = raw.tasks[s.key]
      if (!legacy) continue
      base[s.key] = {
        ...base[s.key],
        status: legacy.completed ? 'done' : 'not_started',
        dueDate: typeof legacy.dueDate === 'string' ? legacy.dueDate : '',
        note: typeof legacy.note === 'string' ? legacy.note : '',
        // D-996 끝낸 때를 모른다 — 읽을 때마다 '지금' 을 넣으면 오래전에 끝낸 일이 늘 '오늘 끝냄' 이 됐다(완료 안내 · 받을 돈 묻기 · 왜 지금 · 벤처 확인서 판정)
        completedAt: null,
      }
    }
  }

  // 예전 정책자금 자유 입력 → policyFund 업무 메모로 이관
  const fundingText = [raw.fundingStatus, raw.fundingNote].filter(Boolean).join(' / ').trim()
  if (fundingText) {
    base.policyFund = {
      ...base.policyFund,
      status: base.policyFund.status === 'not_started' ? 'in_progress' : base.policyFund.status,
      note: [base.policyFund.note, fundingText].filter(Boolean).join('\n'),
    }
  }

  return base
}

/**
 * 계약 정보 정규화.
 * 계약 칸이 없던 시절의 기록에는 아예 없으므로 빈 계약으로 채운다(기존 데이터 영향 0).
 */
function normalizeContract(raw: unknown): ContractInfo {
  if (raw === null || typeof raw !== 'object') return emptyContract()
  const c = raw as Partial<ContractInfo>
  const kind = c.kind === 'cash' || c.kind === 'insurance' || c.kind === 'mixed' ? c.kind : ''
  return {
    signedAt: typeof c.signedAt === 'string' ? c.signedAt : '',
    kind,
    cashAmount: typeof c.cashAmount === 'number' && Number.isFinite(c.cashAmount) ? c.cashAmount : null,
    policies: Array.isArray(c.policies)
      ? c.policies.map((p, i) => ({
          id: typeof p?.id === 'string' && p.id !== '' ? p.id : lineId('policy', i, p),
          insurer: typeof p?.insurer === 'string' ? p.insurer : '',
          productName: typeof p?.productName === 'string' ? p.productName : '',
          monthlyPremium: typeof p?.monthlyPremium === 'number' && Number.isFinite(p.monthlyPremium) ? p.monthlyPremium : null,
          startedAt: typeof p?.startedAt === 'string' ? p.startedAt : '',
          payTerm: typeof p?.payTerm === 'string' ? p.payTerm : '',
          note: typeof p?.note === 'string' ? p.note : '',
        }))
      : [],
    note: typeof c.note === 'string' ? c.note : '',
    // D-684 끝나는 날 · 이번 기간 시작 — 이 칸이 없던 기록은 '' (모름)
    endsAt: typeof c.endsAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.endsAt) ? c.endsAt : '',
    termFrom: typeof c.termFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.termFrom) ? c.termFrom : '',
    ...normalizeContractStart(c.start),
    ...normalizeRenewal(c.renewal),
  }
}

/** D-1105 만들어 둔 재계약 제안 — 모양이 맞을 때만(없던 기록은 그대로 없다) */
function normalizeRenewal(raw: unknown): { renewal?: RenewOffer } {
  if (raw === null || typeof raw !== 'object') return {}
  const r = raw as Partial<RenewOffer>
  const day = (v: unknown): string => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')
  const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
  const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.slice(0, 160)).slice(0, 12) : [])
  const won = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : null)
  const rows = (v: unknown) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && x.id !== '' && typeof x.name === 'string' && x.name.trim() !== '').map((x) => ({ id: x.id as string, name: (x.name as string).slice(0, 40), amount: won(x.amount) }))
  const from = day(r.from)
  const end = day(r.end)
  if (!from || !end || end < from) return {}
  return {
    renewal: {
      at: day(r.at),
      from,
      end,
      // 비워 둔 금액('금액 협의')은 0 — 빼 버리면 다시 열 때 옛 금액으로 돌아간다
      monthly: rows(r.monthly).map((x) => ({ ...x, amount: x.amount ?? 0 })).slice(0, 12),
      once: rows(r.once).slice(0, 6),
      terms: text(r.terms, 120),
      words: text(r.words, 300),
      done: texts(r.done),
      next: texts(r.next),
    },
  }
}

/** D-1028 계약 완료 창에서 넣은 것 — 모양이 맞을 때만(없던 기록은 그대로 없다) */
function normalizeContractStart(raw: unknown): { start?: ContractStart } {
  if (raw === null || typeof raw !== 'object') return {}
  const s = raw as Partial<ContractStart>
  const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '').slice(0, 60) : [])
  if (typeof s.id !== 'string' || !/^[\w-]{3,80}$/.test(s.id) || typeof s.on !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.on)) return {}
  return { start: { id: s.id, on: s.on, fees: ids(s.fees), monthly: ids(s.monthly), works: ids(s.works) as ContractStart['works'], ...(s.more === true ? { more: true as const } : {}), ...(s.offer === true ? { offer: true as const } : {}) } }
}

/**
 * 직접 만든 칸 정규화.
 * 이 기능이 없던 시절의 기록에는 아예 없으므로 빈 배열이 된다(기존 데이터 영향 0).
 * 묶음 이름이 이상하면 '회사' 로 보낸다 — 칸을 잃어버리느니 자리를 옮긴다.
 */
const FACT_SOURCES: FactSource[] = ['manual', 'businessRegistration', 'corporateRegistry', 'cretop', 'financialStatements', 'payrollRoster', 'meeting', 'certificate', 'vatCertificate', 'workRules', 'incomeCertificate', 'taxReturn', 'creditReport', 'articles', 'idCard', 'withholding', 'vatReturn', 'siteReport']
const isFactSource = (v: unknown): v is FactSource => typeof v === 'string' && (FACT_SOURCES as string[]).includes(v)
const str = (v: unknown) => (typeof v === 'string' ? v : '')

/** D-128: 사실 출처 · 상태 — 이 기능이 없던 기록에는 없으므로 빈 것이 된다(기존 데이터 영향 0) */
const isWas = (v: unknown): v is { value: string; on: string } => !!v && typeof v === 'object' && typeof (v as { value?: unknown }).value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(String((v as { on?: unknown }).on))
function normalizeFactMeta(raw: unknown): Record<string, FactMeta> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, FactMeta> = {}
  for (const [k, v] of Object.entries(raw as Record<string, Record<string, unknown>>)) {
    if (!v || typeof v !== 'object') continue
    const status = v.status === 'confirmed' || v.status === 'estimated' ? v.status : 'entered'
    out[k] = {
      source: isFactSource(v.source) ? v.source : 'manual',
      status,
      asOf: str(v.asOf),
      confirmedAt: str(v.confirmedAt),
      updatedAt: str(v.updatedAt),
      ...(Array.isArray(v.dismissed) ? { dismissed: v.dismissed.filter((x): x is string => typeof x === 'string') } : {}),
      ...(v.byPerson === true ? { byPerson: true } : {}),
      ...(isWas(v.was) ? { was: { value: v.was.value, on: v.was.on } } : {}),
    }
  }
  return out
}

function normalizeFactValues(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === 'string' && v.trim() !== '') out[k] = v
  return out
}

const SHAREHOLDER_RELATIONS: ShareholderRelation[] = ['ceo', 'spouse', 'child', 'minor_child', 'parent', 'executive', 'relative', 'corp', 'other']

/** D-130: 주주명부 — 이름이나 주식 수가 없는 줄은 버리지 않는다(적는 중일 수 있다). 숫자는 0 이상으로 */
function normalizeShareholderRegister(raw: unknown): ShareholderRow[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((r) => r && typeof r === 'object')
    .map((r, i) => {
      const num = (x: unknown) => {
        const n = typeof x === 'number' ? x : Number(String(x ?? '').replace(/,/g, ''))
        return Number.isFinite(n) && n > 0 ? n : 0
      }
      return {
        id: str(r.id) || lineId('holder', i, r),
        name: str(r.name),
        relation: SHAREHOLDER_RELATIONS.includes(r.relation) ? r.relation : 'other',
        shares: Math.floor(num(r.shares)),
        acquirePrice: num(r.acquirePrice),
      }
    })
}

function normalizeFactInbox(raw: unknown): FactCandidate[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((c) => c && typeof c === 'object' && typeof c.key === 'string' && typeof c.value === 'string' && c.value.trim() !== '')
    .map((c, i) => ({
      id: str(c.id) || lineId('fact', i, c),
      key: c.key as string,
      value: c.value as string,
      source: isFactSource(c.source) ? c.source : 'manual',
      asOf: str(c.asOf),
      ref: str(c.ref),
      foundAt: str(c.foundAt),
      ...(typeof c.label === 'string' && c.label.trim() !== '' ? { label: c.label.trim() } : {}),
      ...(isProfileGroupKey(c.group) ? { group: c.group } : {}),
      ...(typeof c.note === 'string' && c.note.trim() !== '' ? { note: c.note.trim().slice(0, 80) } : {}),
    }))
}

function normalizeCustomFields(raw: unknown): CustomProfileField[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((f, i) => ({
      id: typeof f?.id === 'string' && f.id !== '' ? f.id : lineId('field', i, f),
      group: isProfileGroupKey(f?.group) ? f.group : ('identity' as const),
      label: typeof f?.label === 'string' ? f.label : '',
      value: typeof f?.value === 'string' ? f.value : '',
      ...(typeof f?.auto === 'string' && f.auto !== '' ? { auto: f.auto } : {}),
      ...(Array.isArray(f?.autoFrom) && f.autoFrom.some((x: unknown) => typeof x === 'string') ? { autoFrom: f.autoFrom.filter((x: unknown): x is string => typeof x === 'string' && x !== '') } : {}),
    }))
    .filter((f) => f.label.trim() !== '')
}

/**
 * 직접 만든 서류 칸 정규화 (D-82).
 * 이 기능이 없던 시절의 기록에는 아예 없으므로 빈 배열이 된다(기존 데이터 영향 0).
 * 이름이 비어 있으면 버린다 — 이름 없는 칸은 화면에서 구분할 수 없다.
 */
function normalizeCustomDocuments(raw: unknown): CustomDocument[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((d, i) => ({
      id: typeof d?.id === 'string' && d.id !== '' ? d.id : lineId('doc', i, d),
      key: typeof d?.key === 'string' && d.key !== '' ? d.key : makeCustomDocumentKey(),
      label: typeof d?.label === 'string' ? d.label.trim() : '',
      validMonths:
        typeof d?.validMonths === 'number' && Number.isFinite(d.validMonths) && d.validMonths > 0
          ? Math.round(d.validMonths)
          : null,
      sensitive: d?.sensitive === true,
    }))
    .filter((d) => d.label !== '')
}

const isFeeConditionKind = (v: unknown): v is FeeConditionKind => typeof v === 'string' && (FEE_CONDITION_ORDER as string[]).includes(v)

/**
 * D-149: 조건부(정책자금 실행 · 완료 · 직접 조건) 수금 항목에는 받을 날을 두지 않는다.
 * 화면은 조건부일 때 날짜 칸을 숨기는데, 계약 마무리가 넣어 둔 '계약일 + 7일' 같은 날짜가 남아 있어서
 * 조건이 충족되자마자 '미수금(늦음)' 이 되고, 조건 대기 중에도 오늘 '이번 주 받을 돈' · 달력에 잡혔다.
 */
function withoutHiddenDue<T extends Pick<FeeItem, 'conditionKind' | 'dueDate'>>(fee: T): T {
  const k = fee.conditionKind
  const conditional = k === 'funding_executed' || k === 'funding_50m' || k === 'funding_100m' || k === 'project_done' || k === 'custom'
  return conditional && fee.dueDate ? { ...fee, dueDate: '' } : fee
}

function upgradeFees(raw: Partial<ClientOpsRecord> & LegacyShape): FeeItem[] {
  if (Array.isArray(raw.fees)) {
    return raw.fees.map((f, i) => withoutHiddenDue({
      id: f.id || lineId('fee', i, f),
      serviceKey: f.serviceKey ?? null,
      kind: f.kind ?? 'deposit',
      label: f.label ?? FEE_KIND_LABEL[f.kind ?? 'deposit'],
      amount: typeof f.amount === 'number' ? f.amount : null,
      // 영업자 수수료 칸이 없던 시절의 기록에는 아예 없다 — null 이면 '수수료 없음' 이다
      agentFee: typeof f.agentFee === 'number' && Number.isFinite(f.agentFee) ? f.agentFee : null,
      agentName: typeof f.agentName === 'string' ? f.agentName : '',
      agentPaidAt: typeof f.agentPaidAt === 'string' ? f.agentPaidAt : null,
      dueDate: typeof f.dueDate === 'string' ? f.dueDate : '',
      receivedAt: typeof f.receivedAt === 'string' ? f.receivedAt : null,
      note: f.note ?? '',
      // D-140: 받는 조건 — 없던 기록은 그대로 없다(예전처럼 날짜로만 판정)
      ...(isFeeConditionKind(f.conditionKind) ? { conditionKind: f.conditionKind } : {}),
      ...(typeof f.conditionText === 'string' && f.conditionText.trim() !== '' ? { conditionText: f.conditionText.slice(0, 80) } : {}),
      ...(typeof f.conditionMetAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f.conditionMetAt) ? { conditionMetAt: f.conditionMetAt } : {}),
      ...(typeof f.conditionFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f.conditionFrom) ? { conditionFrom: f.conditionFrom } : {}),
      // D-1019 매달 받는 돈의 묶음 열쇠
      ...(typeof f.monthly === 'string' && f.monthly !== '' ? { monthly: f.monthly.slice(0, 60) } : {}),
      // D-1029 세금계산서
      ...(typeof f.invoiceAt === 'string' && /^(?:\d{4}-\d{2}-\d{2}|none)$/.test(f.invoiceAt) ? { invoiceAt: f.invoiceAt } : {}),
      ...(f.invoiceVat === 'excl' || f.invoiceVat === 'incl' ? { invoiceVat: f.invoiceVat } : {}),
      // D-1039 나눠 받은 돈의 원래 줄
      ...(typeof f.partOf === 'string' && f.partOf !== '' ? { partOf: f.partOf.slice(0, 80) } : {}),
      ...(typeof f.addedAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(f.addedAt) ? { addedAt: f.addedAt } : {}),
      // D-1050 돌려준 돈
      ...((refunds) => (refunds.length ? { refunds } : {}))(cleanRefunds(f.refunds)),
    }) as FeeItem)
  }

  // 예전 계약금·성공보수 두 칸 → 수금 항목으로 승격
  const out: FeeItem[] = []
  const today = todayLocalDate()
  if (raw.contractDepositAmount != null || raw.contractDepositReceived) {
    out.push({
      id: 'legacy-deposit',
      serviceKey: null,
      kind: 'deposit',
      label: '계약금',
      amount: raw.contractDepositAmount ?? null,
      agentFee: null,
      agentName: '',
      agentPaidAt: null,
      dueDate: '',
      receivedAt: raw.contractDepositReceived ? today : null,
      note: '',
    })
  }
  if (raw.successFeeAmount != null || raw.successFeeReceived) {
    out.push({
      id: 'legacy-success',
      serviceKey: null,
      kind: 'success',
      label: '성공보수',
      amount: raw.successFeeAmount ?? null,
      agentFee: null,
      agentName: '',
      agentPaidAt: null,
      dueDate: '',
      receivedAt: raw.successFeeReceived ? today : null,
      note: '',
    })
  }
  return out
}

/** 서류함 '대표자 휴대폰번호' 칸 메모에서 전화번호만(번호 모양이 아니면 '') */
function phoneFromOldDocument(state: Partial<DocumentState> | undefined): string {
  const note = (state?.note ?? '').trim()
  const m = /0\d{1,2}[\s.-]?\d{3,4}[\s.-]?\d{4}/.exec(note)
  return m ? m[0] : ''
}

/** D-158: 확인함 답 — 모양이 맞는 것만, 300개까지 */
function normalizeDecided(value: unknown): { decided?: Record<string, { a: 'yes' | 'no'; at: string }> } {
  if (!value || typeof value !== 'object') return {}
  const out: Record<string, { a: 'yes' | 'no'; at: string }> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(-300)) {
    const x = v as { a?: unknown; at?: unknown } | null
    if (!k || k.length > 400 || !x || (x.a !== 'yes' && x.a !== 'no') || typeof x.at !== 'string') continue
    out[k] = { a: x.a, at: x.at }
  }
  return Object.keys(out).length ? { decided: out } : {}
}

/** D-183: 서류 올리기 기록 — 모양이 맞는 것만, 최근 5번 · 줄 수 상한(기록이 끝없이 커지지 않게) */
export const DOC_UPLOAD_LIMIT = 5
/** D-1083 서류가 바꾸기 전 값 */
function factWas(v: unknown): { was?: NonNullable<DocUploadLog['entered'][number]['was']> } {
  if (!v || typeof v !== 'object') return {}
  const w = v as Record<string, unknown>
  if (typeof w.value !== 'string' || w.value === '') return {}
  return { was: { value: w.value.slice(0, 300), ...(isFactSource(w.source) ? { source: w.source } : {}), ...(w.status === 'entered' || w.status === 'confirmed' || w.status === 'estimated' ? { status: w.status } : {}), ...(typeof w.asOf === 'string' ? { asOf: w.asOf.slice(0, 20) } : {}) } }
}
function normalizeDocUploads(value: unknown): { docUploads?: DocUploadLog[] } {
  if (!Array.isArray(value)) return {}
  const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '')
  const arr = <T,>(v: unknown, max: number, f: (x: Record<string, unknown>) => T | null): T[] =>
    Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, max).map((x) => f(x as Record<string, unknown>)).filter((x): x is T => x !== null) : []
  const out: DocUploadLog[] = []
  for (const raw of value.slice(0, DOC_UPLOAD_LIMIT)) {
    if (!raw || typeof raw !== 'object') continue
    const v = raw as Record<string, unknown>
    if (typeof v.id !== 'string' || typeof v.at !== 'string') continue
    const cretop = v.cretop && typeof v.cretop === 'object' ? (v.cretop as Record<string, unknown>) : null
    const roster = v.roster && typeof v.roster === 'object' ? (v.roster as Record<string, unknown>) : null
    const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
    out.push({
      id: v.id,
      at: v.at,
      files: n(v.files),
      placed: arr(v.placed, 60, (x) => (typeof x.fileName === 'string' ? { fileName: str(x.fileName), label: str(x.label), other: x.other === true, numbered: x.numbered === true, ...(x.same === true ? { same: true } : {}), ...(typeof x.key === 'string' && x.key ? { key: str(x.key) } : {}) } : null)),
      entered: arr(v.entered, 40, (x) => (typeof x.key === 'string' ? { key: str(x.key, 80), label: str(x.label, 80), display: str(x.display), ...(typeof x.value === 'string' ? { value: str(x.value, 300) } : {}), ...factWas(x.was), fileName: str(x.fileName) } : null)),
      flagged: arr(v.flagged, 40, (x) => (typeof x.key === 'string' ? { key: str(x.key, 80), label: str(x.label, 80), display: str(x.display), fileName: str(x.fileName), note: str(x.note) } : null)),
      ...(cretop && typeof cretop.fileName === 'string' ? { cretop: { fileName: str(cretop.fileName), filled: Array.isArray(cretop.filled) ? cretop.filled.filter((s): s is string => typeof s === 'string').slice(0, 20) : [] } } : {}),
      ...(roster && typeof roster.fileName === 'string' ? { roster: { fileName: str(roster.fileName), employees: n(roster.employees), active: n(roster.active), candidates: n(roster.candidates), youthDeadlines: n(roster.youthDeadlines) } } : {}),
      warnings: Array.isArray(v.warnings) ? v.warnings.filter((s): s is string => typeof s === 'string').slice(0, 5).map((s) => s.slice(0, 300)) : [],
      ...((): { failed?: { fileName: string; reason: string }[] } => {
        const failed = arr(v.failed, 30, (x) => (typeof x.fileName === 'string' ? { fileName: str(x.fileName), reason: str(x.reason, 120) } : null))
        return failed.length ? { failed } : {}
      })(),
    })
  }
  return out.length ? { docUploads: out } : {}
}

/** D-363 진단서 드린 기록 — 모양이 맞는 것만, 최근 5번 */
export const DIAGNOSIS_GIVEN_LIMIT = 5
function normalizeDiagnosisGiven(value: unknown): { diagnosisGiven?: DiagnosisGiven[] } {
  if (!Array.isArray(value)) return {}
  const str = (v: unknown, max = 80) => (typeof v === 'string' ? v.slice(0, max) : '')
  const out: DiagnosisGiven[] = []
  for (const raw of value.slice(0, DIAGNOSIS_GIVEN_LIMIT)) {
    if (!raw || typeof raw !== 'object') continue
    const v = raw as Record<string, unknown>
    if (typeof v.id !== 'string' || typeof v.at !== 'string') continue
    const lines = Array.isArray(v.lines)
      ? v.lines
          .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof (x as Record<string, unknown>).key === 'string')
          .slice(0, 30)
          .map((x) => ({ key: str(x.key), label: str(x.label), tone: str(x.tone, 10), pick: x.pick === true }))
      : []
    const requests = Array.isArray(v.requests) ? v.requests.filter((x): x is string => typeof x === 'string').slice(0, 30).map((x) => x.slice(0, 80)) : []
    out.push({ id: v.id, at: v.at, how: v.how === 'kakao' ? 'kakao' : 'print', lines, requests })
  }
  return out.length ? { diagnosisGiven: out } : {}
}

/** D-183: 서류 올리기 기록을 맨 앞에 — 최근 5번만 */
export function withDocUploadLog(record: ClientOpsRecord, log: DocUploadLog): ClientOpsRecord {
  return { ...record, docUploads: [log, ...(record.docUploads ?? []).filter((x) => x.id !== log.id)].slice(0, DOC_UPLOAD_LIMIT) }
}

/** D-155: 돌봄 기록 — 날짜 모양만 남긴다. 둘 다 없으면 칸을 만들지 않는다 */
function normalizeCare(value: unknown): Pick<ClientOpsRecord, 'care'> {
  if (!value || typeof value !== 'object') return {}
  const v = value as Record<string, unknown>
  const day = (x: unknown) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : '')
  const care: NonNullable<ClientOpsRecord['care']> = {}
  if (day(v.lastContactAt)) care.lastContactAt = day(v.lastContactAt)
  if (day(v.snoozeUntil)) care.snoozeUntil = day(v.snoozeUntil)
  // D-1133 이미 말씀드린 것
  const said = Object.entries(v.said && typeof v.said === 'object' ? (v.said as Record<string, unknown>) : {})
    .filter(([k, d]) => k.length <= 120 && day(d))
    .slice(-40) as [string, string][]
  if (said.length) care.said = Object.fromEntries(said)
  return Object.keys(care).length ? { care } : {}
}

/** D-220: 임시등록 표시 — 모양이 맞을 때만 남긴다 */
function normalizeProvisional(value: unknown): { provisional?: ProvisionalMark } {
  if (!value || typeof value !== 'object') return {}
  const v = value as Record<string, unknown>
  if (typeof v.at !== 'string' || !v.at) return {}
  const by = typeof v.requestedBy === 'string' ? v.requestedBy.trim().slice(0, 40) : ''
  return { provisional: { at: v.at, from: 'marketing', ...(by ? { requestedBy: by } : {}) } }
}

export function normalizeClientOps(value: Partial<ClientOpsRecord> & LegacyShape): ClientOpsRecord {
  const now = nowIso()
  const customDocuments = normalizeCustomDocuments(value.customDocuments)
  const documents = defaultDocuments()
  if (value.documents && typeof value.documents === 'object') {
    const stored = value.documents as Record<string, Partial<DocumentState>>
    /*
     * 기본 10종 + 직접 만든 칸(D-82).
     * 저장돼 있던 customdoc_ 상태는 정의가 사라졌어도 그대로 지킨다 — 칸을 지웠다고
     * 올려 둔 파일의 경로까지 잃으면 되돌릴 방법이 없다.
     */
    const keys = new Set<DocumentKey>([
      ...DOCUMENTS.map((d) => d.key),
      // D-129: 서류 목록에서 뺀 예전 칸(사업자등록번호 · 법인번호 · 주소)도 적어 둔 기록이 있으면 그대로 둔다
      ...Object.keys(stored).filter((k) => COMPANY_INFO_DOCUMENT_KEYS.includes(k)),
      ...customDocuments.map((d) => d.key),
      ...Object.keys(stored).filter(isCustomDocumentKey),
    ])
    for (const key of keys) {
      const v = stored[key]
      documents[key] ??= defaultDocument()
      if (!v) continue
      documents[key] = { ...documents[key], ...v }
      // D-896 파일이 있는 칸은 늘 받음 — 체크를 풀어 '안 받음' 으로 남은 예전 기록도 읽을 때 바로잡는다(첨부가 있는데 안 받음일 수 없다)
      if (documents[key].fileName && !documents[key].received) documents[key] = { ...documents[key], received: true }
    }
  } else {
    for (const d of customDocuments) documents[d.key] ??= defaultDocument()
  }
  // 만든 때를 모르는 예전 줄은 업체를 등록한 때로 — 읽을 때마다 '지금' 이 들어가면 고치지 않은 줄이 달라진다
  const since = value.createdAt || now
  return {
    id: value.id ?? generateId(),
    workspaceId: value.workspaceId ?? null,
    companyName: value.companyName ?? '',
    contactName: value.contactName ?? '',
    // D-146: 예전 서류함 '대표자 휴대폰번호' 칸에 적어 둔 번호 — 개요 연락처가 비어 있으면 그리로 옮겨 보인다(칸 기록은 지우지 않는다)
    // D-148: 한 번만 옮긴다 — 옮긴 뒤 사람이 연락처를 지우면 다시 채우지 않는다(예전에는 저장할 때마다 되살아났다)
    contactPhone: value.contactPhone || (value.legacyPhoneMoved ? '' : phoneFromOldDocument(documents.representativePhone)),
    legacyPhoneMoved: true,
    contactEmail: value.contactEmail ?? '',
    businessNumber: value.businessNumber ?? '',
    corporateNumber: value.corporateNumber ?? '',
    businessAddress: value.businessAddress ?? '',
    industry: value.industry ?? '',
    representativeName: value.representativeName ?? '',
    representativeBirth: value.representativeBirth ?? '',
    representativeGender: value.representativeGender === 'male' || value.representativeGender === 'female' ? value.representativeGender : '',
    employeeCount: value.employeeCount ?? '',
    shareholders: value.shareholders ?? '',
    establishedAt: value.establishedAt ?? '',
    businessCategory: value.businessCategory ?? '',
    businessItem: value.businessItem ?? '',
    businessItemsExtra: value.businessItemsExtra ?? '',
    contactTitle: value.contactTitle ?? '',
    companyPhone: value.companyPhone ?? '',
    homepage: value.homepage ?? '',
    status: (value.status as ClientOpsStatus) ?? 'active',
    nextAction: value.nextAction ?? '',
    nextActionDueDate: value.nextActionDueDate ?? '',
    notes: value.notes ?? '',
    services: upgradeServices(value),
    documents,
    contract: normalizeContract(value.contract),
    customFields: normalizeCustomFields(value.customFields),
    factMeta: normalizeFactMeta(value.factMeta),
    factValues: normalizeFactValues(value.factValues),
    factInbox: normalizeFactInbox(value.factInbox),
    shareholderRegister: normalizeShareholderRegister(value.shareholderRegister),
    taxProfile: normalizeFactValues(value.taxProfile),
    customDocuments,
    fees: upgradeFees(value),
    notes_list: Array.isArray(value.notes_list)
      ? value.notes_list.map((n, i) => ({
          id: n.id || lineId('note', i, n),
          text: typeof n.text === 'string' ? n.text : '',
          pinned: n.pinned === true,
          createdAt: n.createdAt ?? since,
          updatedAt: n.updatedAt ?? since,
        }))
      : [],
    fundingApplications: Array.isArray(value.fundingApplications)
      ? value.fundingApplications.map((a, i) => ({
          id: a.id || lineId('apply', i, a),
          programName: a.programName ?? '',
          institution: a.institution ?? '',
          status: (a.status as FundingStatus) ?? 'watching',
          applyDueDate: a.applyDueDate ?? '',
          submittedAt: a.submittedAt ?? null,
          resultAt: a.resultAt ?? null,
          requestedAmount: typeof a.requestedAmount === 'number' ? a.requestedAmount : null,
          approvedAmount: typeof a.approvedAmount === 'number' ? a.approvedAmount : null,
          // D-140: 실제 입금(실행)액 — 없던 기록은 그대로 없다
          ...(typeof a.executedAmount === 'number' && Number.isFinite(a.executedAmount) && a.executedAmount > 0 ? { executedAmount: a.executedAmount } : {}),
          ...(typeof a.executedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.executedAt) ? { executedAt: a.executedAt } : {}),
          // D-1065 나눠 들어온 입금 — 없던 기록은 그대로 없다
          ...(normalizeDeposits(a.moreDeposits).length ? { moreDeposits: normalizeDeposits(a.moreDeposits) } : {}),
          // D-151: 공고에서 만든 신청 준비 — 없던 기록은 그대로 없다
          ...(typeof a.noticeId === 'string' && a.noticeId ? { noticeId: a.noticeId.slice(0, 80) } : {}),
          ...(typeof a.noticeUrl === 'string' && /^https?:\/\//.test(a.noticeUrl) ? { noticeUrl: a.noticeUrl.slice(0, 500) } : {}),
          // D-1080 정책자금 공고에서 만든 건 — 없던 기록은 그대로 없다
          ...(a.fund && (a.fund.org === 'kosme' || a.fund.org === 'semas') && typeof a.fund.key === 'string' && Number.isInteger(a.fund.year) ? { fund: { org: a.fund.org, key: a.fund.key.slice(0, 40), year: a.fund.year } } : {}),
          ...(typeof a.applyOpenDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.applyOpenDate) ? { applyOpenDate: a.applyOpenDate } : {}),
          // D-1098 선정된 뒤의 날짜 — 없던 기록은 그대로 없다
          ...normalizeAfter(a.after),
          ...(typeof a.applyDueTime === 'string' && /^\d{2}:\d{2}$/.test(a.applyDueTime) ? { applyDueTime: a.applyDueTime } : {}),
          ...(typeof a.resultDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.resultDueDate) ? { resultDueDate: a.resultDueDate } : {}),
          ...(typeof a.successFeeId === 'string' && a.successFeeId ? { successFeeId: a.successFeeId } : {}),
          ...(Array.isArray(a.newsPosted) ? { newsPosted: a.newsPosted.filter((k) => k === 'submitted' || k === 'selected' || k === 'rejected') } : {}),
          // D-641 떨어진 까닭 · 다시 도전 — 없던 기록은 그대로 없다
          ...(Array.isArray(a.rejectReasons) && a.rejectReasons.some((k) => k === 'score' || k === 'eligibility' || k === 'plan' || k === 'docs')
            ? { rejectReasons: [...new Set(a.rejectReasons.filter((k) => k === 'score' || k === 'eligibility' || k === 'plan' || k === 'docs'))] }
            : {}),
          ...(typeof a.rejectNote === 'string' && a.rejectNote.trim() ? { rejectNote: a.rejectNote.trim().slice(0, 200) } : {}),
          ...(a.retryPlan === 'retry' || a.retryPlan === 'skip' ? { retryPlan: a.retryPlan } : {}),
          ...(typeof a.retryOf === 'string' && a.retryOf ? { retryOf: a.retryOf.slice(0, 80) } : {}),
          ...(Array.isArray(a.docs)
            ? {
                docs: a.docs
                  .filter((d) => d && typeof d.label === 'string' && d.label.trim())
                  .slice(0, 30)
                  .map((d) => ({ label: d.label.trim().slice(0, 60), done: d.done === true })),
              }
            : {}),
          note: a.note ?? '',
          createdAt: a.createdAt ?? since,
          updatedAt: a.updatedAt ?? since,
        }))
      : [],
    toolResults: normalizeToolResults(value.toolResults),
    sales: normalizeSales(value.sales),
    activity: Array.isArray(value.activity)
      ? value.activity
          .filter((a) => a && typeof a.text === 'string' && typeof a.at === 'string')
          .map((a, i) => ({
            id: a.id || lineId('act', i, a),
            kind: (a.kind as ActivityEntry['kind']) ?? 'profile',
            text: a.text,
            serviceKey: (a.serviceKey as ServiceKey | null) ?? null,
            at: a.at,
            ...normalizeSentTrace(a.sent),
          }))
          .slice(0, ACTIVITY_LIMIT)
      : [],
    ...normalizeCare(value.care),
    ...normalizeDecided(value.decided),
    ...normalizeDocUploads(value.docUploads),
    ...normalizeDiagnosisGiven(value.diagnosisGiven),
    ...normalizeDocRequests(value.docRequests),
    ...normalizeNotices(value.notices),
    ...normalizeUploadHint(value.uploadHint),
    ...(Array.isArray(value.docNames) && value.docNames.some((x) => typeof x === 'string' && x.trim()) ? { docNames: value.docNames.filter((x): x is string => typeof x === 'string' && x.trim() !== '').slice(0, 10).map((x) => x.slice(0, 60)) } : {}),
    ...normalizeApptGo(value.apptGo),
    ...normalizeCaseConsent(value.caseConsent),
    ...normalizeReviews(value.reviews),
    ...normalizeHirePlans(value.hirePlans),
    ...normalizeHanded(value.handed),
    ...normalizeYearGoals(value.yearGoals),
    ...(typeof value.peerCode === 'string' && /^(?:ALL|[A-Z]\d{0,2}(?:-\d{2})?)$/.test(value.peerCode) ? { peerCode: value.peerCode } : {}),
    ...(value.portalInvite && typeof value.portalInvite === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String((value.portalInvite as { at?: unknown }).at ?? ''))
      ? { portalInvite: { at: String((value.portalInvite as { at: string }).at) } }
      : {}),
    // D-181: 컨설턴트 고객만 표시가 남는다 — 예전 기록 · 다른 값은 중소기업 대표님 고객(칸 없음)
    ...(value.clientType === 'consultant' ? { clientType: 'consultant' as const } : {}),
    ...normalizeProvisional(value.provisional),
    archivedAt: typeof value.archivedAt === 'string' ? value.archivedAt : null,
    createdAt: value.createdAt ?? now,
    updatedAt: value.updatedAt ?? now,
  }
}

/* ------------------------------------------------------------------ */
/* 로컬 저장소                                                          */
/* ------------------------------------------------------------------ */

function readLocal(): ClientOpsRecord[] {
  return readJson<Array<Partial<ClientOpsRecord> & LegacyShape>>(
    STORAGE_KEYS.operationsClients,
    [],
  ).map(normalizeClientOps)
}

/**
 * 데이터 모드와 상관없이 이 브라우저(localStorage)에 남아 있는 고객을 읽는다.
 * 로컬 → 클라우드 이전에만 사용한다.
 */
export function readLocalClients(): ClientOpsRecord[] {
  return readLocal()
}

/*
 * '클라우드로 옮기기' 안내는 정말 옮길 것이 있을 때만 뜬다.
 *
 * 예전에는 이 브라우저에 로컬 기록이 있기만 하면 무조건 띄웠다. 그런데 옮기고
 * 나서도 브라우저 원본은 일부러 남겨 두므로(백업), 새로고침할 때마다 같은 안내가
 * 다시 떴다. '나중에' 도 화면 상태만 껐을 뿐 다음 접속에는 되살아났다.
 *
 * 그래서 판단 기준을 "로컬에 있느냐" 가 아니라 "아직 클라우드에 없느냐" 로 바꾼다.
 * 옮기고 나면 같은 id 가 클라우드에 생기므로 조건이 저절로 거짓이 된다.
 * '나중에' 는 그 id 들을 기억해 두어 다시 묻지 않는다 — 나중에 새 로컬 기록이
 * 생기면 그것만 다시 뜬다.
 */
function dismissedIds(): Set<string> {
  return new Set(readJson<string[]>(STORAGE_KEYS.localMigrationDismissed, []))
}

/** 아직 클라우드에 올라가지 않았고, 미루지도 않은 로컬 기록 */
export function pendingLocalClients(cloud: ClientOpsRecord[]): ClientOpsRecord[] {
  const inCloud = new Set(cloud.map((r) => r.id))
  const skipped = dismissedIds()
  return readLocal().filter((r) => !inCloud.has(r.id) && !skipped.has(r.id))
}

/** '나중에' — 이 기록들에 대해서는 다시 묻지 않는다 */
export function dismissLocalMigration(ids: string[]): void {
  const next = dismissedIds()
  for (const id of ids) next.add(id)
  writeJson(STORAGE_KEYS.localMigrationDismissed, [...next])
}

function writeLocal(records: ClientOpsRecord[]): void {
  writeJson(STORAGE_KEYS.operationsClients, records)
  notifyStoreChanged()
}

/* ------------------------------------------------------------------ */
/* Supabase 행 변환                                                     */
/* ------------------------------------------------------------------ */

function payloadOf(record: ClientOpsRecord) {
  const payload = { ...record } as Partial<ClientOpsRecord>
  delete payload.id
  delete payload.workspaceId
  delete payload.companyName
  delete payload.status
  delete payload.nextAction
  delete payload.nextActionDueDate
  delete payload.createdAt
  delete payload.updatedAt
  return payload
}

function fromRow(row: Record<string, unknown>): ClientOpsRecord {
  const payload = (row.payload && typeof row.payload === 'object' ? row.payload : {}) as Partial<
    ClientOpsRecord
  > &
    LegacyShape
  return normalizeClientOps({
    ...payload,
    id: String(row.id),
    workspaceId: row.workspace_id ? String(row.workspace_id) : null,
    companyName: String(row.company_name ?? ''),
    status: (row.status as ClientOpsStatus) ?? 'active',
    nextAction: String(row.next_action ?? ''),
    nextActionDueDate: row.next_action_due_date ? String(row.next_action_due_date) : '',
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  })
}

/**
 * SYNC-2(D-547) 읽은 판 기억 — 화면이 받은 업체 기록(id · 판)을 이 창에 잠깐 기억해 둔다.
 * 저장이 부딪히면 '이 화면이 무엇을 읽고 무엇을 고쳤는지' 를 이것과 견줘, 다른 곳 고침과 합친다(clientMerge).
 * 최근 600판까지 · 새로 고치면 사라진다(그때는 예전처럼 막고 알린다).
 */
const snapshots = new Map<string, ClientOpsRecord>()
const SNAPSHOT_MAX = 600

function rememberSnapshot(record: ClientOpsRecord): void {
  if (!record.updatedAt) return
  const key = `${record.id}|${record.updatedAt}`
  // 같은 판이라도 새로 읽은 것으로 바꾼다 — 읽을 때 채워지는 칸(늦게 불러온 업무 항목)이 화면과 달라지면 고치지 않은 칸까지 '내가 고쳤다' 로 보인다
  snapshots.delete(key)
  snapshots.set(key, structuredClone(record))
  while (snapshots.size > SNAPSHOT_MAX) {
    const oldest = snapshots.keys().next().value
    if (oldest === undefined) break
    snapshots.delete(oldest)
  }
}

function snapshotOf(id: string, version: string): ClientOpsRecord | null {
  return version ? (snapshots.get(`${id}|${version}`) ?? null) : null
}

/** 시험용 — 이 창의 읽은 판 기억을 비운다(새로 고친 창처럼) */
export function __forgetClientSnapshots(): void {
  snapshots.clear()
  ownVersions.clear()
  sentRecords.clear()
  sentAs.clear()
  unanswered.clear()
}

/**
 * SYNC-2 저장 소식 — 다른 곳 고침과 합쳐 저장했을 때 · 같은 칸이 겹쳐 고르기가 필요할 때 · 고른 뒤 저장했을 때.
 * SYNC-6 saved — 이 업체 저장이 끝났고 뒤에 줄 선 저장이 더 없다(합쳐 저장 · 고른 뒤 저장도 마지막에 이것이 온다).
 *   업체 상세 밖 목록 화면이 이 판으로 바꿔 끼운다. 줄 서 있는 동안은 보내지 않는다 — 그 사이 화면에서 더 고친 것을 덮지 않게(D-125).
 * D-1007 refreshed — 지금 저장된 판 위에서 고친 저장(editClient — 약속 결과 · 그 되돌리기). 업체 화면도 이 판으로 맞춘다.
 */
export type ClientSaveNews =
  | { kind: 'merged'; record: ClientOpsRecord }
  | { kind: 'conflict'; error: ClientSaveConflictError }
  | { kind: 'resolved'; record: ClientOpsRecord }
  | { kind: 'saved'; record: ClientOpsRecord }
  | { kind: 'refreshed'; record: ClientOpsRecord }
const saveNewsListeners = new Set<(n: ClientSaveNews) => void>()
export function onClientSaveNews(fn: (n: ClientSaveNews) => void): () => void {
  saveNewsListeners.add(fn)
  return () => saveNewsListeners.delete(fn)
}
function announce(n: ClientSaveNews): void {
  for (const fn of saveNewsListeners) {
    try {
      fn(n)
    } catch {
      // 듣는 쪽 오류는 저장에 영향 없음
    }
  }
}

function isLocal(): boolean {
  return getDataModeConfig().mode === 'local'
}

/* ------------------------------------------------------------------ */
/* 공개 API                                                             */
/* ------------------------------------------------------------------ */

export async function listClients(workspaceId: string | null): Promise<ClientOpsRecord[]> {
  if (isLocal()) {
    await itemsRead(workspaceId)
    return readLocal().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  // D-1025 1,000곳이 넘어도 끝까지 · D-1085 부를 때마다 처음부터 받지 않는다(그 뒤 고친 업체만 · 수를 맞춰 본다).
  // 여럿이 같은 줄을 나눠 보므로 옮겨 적어 쓴다(화면이 고친 것이 다음 읽기에 섞이지 않게).
  const rows = await readShelf({ table: 'operations_clients', workspaceId, small: 8 })
  // D-1126 직접 만든 업무 항목의 이름을 다 읽은 뒤에(같이 받고 있으므로 더 기다리는 일은 거의 없다)
  await itemsRead(workspaceId)
  const list = rows.map((row) => fromRow(structuredClone(row))).sort((a, b) => (a.updatedAt === b.updatedAt ? 0 : a.updatedAt < b.updatedAt ? 1 : -1))
  for (const r of list) rememberSnapshot(r)
  // D-188: 팀장 화면에서 숨긴 기본 6종이라도 적어 둔 기록이 있으면 다시 보이게
  noteBuiltinServiceUse(list)
  return list
}

export async function createClient(
  workspaceId: string | null,
  input: CreateClientOpsInput,
  /** D-1017 처음부터 같이 넣을 것(계약일 · 받을 돈 · 메모 …) — 만든 뒤 고치지 않고 한 번에 저장한다 */
  fill?: (made: ClientOpsRecord) => ClientOpsRecord,
): Promise<ClientOpsRecord> {
  const now = nowIso()
  const made = normalizeClientOps({
    id: generateId(),
    workspaceId,
    companyName: input.companyName.trim(),
    contactName: input.contactName?.trim() ?? '',
    contactPhone: input.contactPhone?.trim() ?? '',
    businessNumber: input.businessNumber?.trim() ?? '',
    industry: input.industry?.trim() ?? '',
    ...(input.contactEmail?.trim() ? { contactEmail: input.contactEmail.trim() } : {}),
    ...(input.businessAddress?.trim() ? { businessAddress: input.businessAddress.trim() } : {}),
    status: input.status ?? 'active',
    sales: input.sales ?? null,
    ...(input.clientType === 'consultant' ? { clientType: 'consultant' as const } : {}),
    createdAt: now,
    updatedAt: now,
  })
  const record = fill ? normalizeClientOps({ ...fill(made), id: made.id, workspaceId: made.workspaceId, createdAt: now, updatedAt: now }) : made
  if (isLocal()) {
    writeLocal([record, ...readLocal()])
    return record
  }
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const created = await insertOnce({
    // 같이 넣는 것(계약일 · 받을 돈)까지 같아야 같은 업체다 — 새로 지은 번호 · 시각은 뺀다
    sig: sameSig('client', workspaceId, record),
    id: record.id,
    insert: async (id) => {
      const { data, error } = await getSupabaseClient()
        .from('operations_clients')
        .insert({
          id,
          workspace_id: workspaceId,
          company_name: record.companyName,
          status: record.status,
          next_action: record.nextAction,
          next_action_due_date: record.nextActionDueDate || null,
          payload: payloadOf({ ...record, id }),
        })
        .select()
        .single()
      if (error) throw error
      return fromRow(data as Record<string, unknown>)
    },
    find: async (id) => {
      const { data, error } = await getSupabaseClient().from('operations_clients').select('*').eq('id', id).eq('workspace_id', workspaceId).maybeSingle()
      if (error) throw error
      return data ? fromRow(data as Record<string, unknown>) : null
    },
  })
  rememberSnapshot(created)
  return created
}

/**
 * 같은 업체 저장은 부른 순서대로 한 줄로 보낸다(D-122).
 * 보드 · 미팅 준비 · 제안 · 정산처럼 화면마다 저장하는 곳이 많은데, 클라우드에서 응답이 늦게 오면
 * 나중에 부른 저장보다 먼저 부른 저장이 늦게 도착해 예전 값이 남을 수 있었다. 앞 저장이 실패해도 다음 저장은 간다.
 */
const saveChains = new Map<string, Promise<unknown>>()
/** SYNC-6 업체마다 줄 서 있는 저장 수(돌고 있는 것 포함) */
const pendingSaves = new Map<string, number>()
const pendingOf = (id: string) => pendingSaves.get(id) ?? 0

/** D-1022 넘긴 기록의 표시 → 넘긴 내용(sentMark) · 저장된 판 → 그때 넘긴 내용 */
const sentRecords = sentMemory<ClientOpsRecord>()
const sentAs = new Map<string, ClientOpsRecord>()
const SENT_MAX = 60
/** 답을 못 받은 저장이 넘긴 내용(업체마다 몇 개) — 서버에 이미 들어가 있으면 다른 기기 것이 아니라 내 것이다 */
const unanswered = new Map<string, { sent: ClientOpsRecord; wrote: ClientOpsRecord; mark: number }[]>()

export function saveClient(record: ClientOpsRecord): Promise<ClientOpsRecord> {
  if (isLocal())
    return inSaveLane(record.id, async () => {
      const saved = await saveClientNow(record, undefined)
      return { saved, out: saved }
    })
  const from = sentRecords.markOf(record)
  const sent = normalizeClientOps(record)
  const mark = sentRecords.mark(record, sent)
  return inSaveLane(record.id, async () => {
    try {
      const saved = await saveClientNow(record, sentRecords.sentBy(from), { from, own: mark })
      sentAs.set(`${saved.id}|${saved.updatedAt}`, sent)
      while (sentAs.size > SENT_MAX) {
        const oldest = sentAs.keys().next().value
        if (oldest === undefined) break
        sentAs.delete(oldest)
      }
      return { saved, out: saved }
    } catch (cause) {
      sentRecords.forget(mark)
      throw cause
    }
  })
}

/** 업체마다 한 줄 — 이 줄 안에서는 같은 업체의 다른 저장이 끼어들지 않는다 */
function inSaveLane<T>(id: string, job: () => Promise<{ saved: ClientOpsRecord | null; out: T }>): Promise<T> {
  const prev = saveChains.get(id) ?? Promise.resolve()
  pendingSaves.set(id, pendingOf(id) + 1)
  const run = prev
    .catch(() => undefined)
    .then(async () => {
      let saved: ClientOpsRecord | null = null
      try {
        const res = await job()
        saved = res.saved
        return res.out
      } finally {
        // 이 저장이 끝나는 순간(부른 쪽이 결과를 받기 전) 줄에서 뺀다 — 더 줄 선 저장이 없으면 목록 화면들에 이 판을 알린다
        const left = pendingOf(id) - 1
        if (left > 0) pendingSaves.set(id, left)
        else {
          pendingSaves.delete(id)
          if (saved) announce({ kind: 'saved', record: saved })
        }
      }
    })
  const tail = run.catch(() => undefined)
  saveChains.set(id, tail)
  void tail.then(() => {
    if (saveChains.get(id) === tail) saveChains.delete(id)
  })
  return run
}

/**
 * D-1007 지금 저장된 기록을 읽어 그 위에서 고친다 — 읽기 · 고치기 · 쓰기가 업체 저장 줄 안에서 한 번에.
 *  - 이 창의 앞 저장이 아직 도는 중이면 그 저장이 끝난 뒤에 읽는다(방금 고친 칸을 옛 값으로 덮지 않게).
 *  - 읽고 쓰는 사이 다른 기기가 먼저 고쳤으면 새 판을 다시 읽어 edit 를 다시 부른다(세 번까지) — 그래서 칸이 겹쳐 고르는 일이 없다.
 *  - edit 가 null 을 주면 쓰지 않고 읽은 판을 돌려준다.
 * 이 저장 뒤에는 이 창의 예전 판으로 하는 저장도 '다른 곳에서 고친 것' 처럼 합쳐 저장한다(restartVersions).
 * 저장한 판은 열려 있는 업체 화면에도 알린다(refreshed) — 그 화면이 옛 기록을 들고 있다가 되덮지 않게.
 */
export async function editClient(
  workspaceId: string | null,
  id: string,
  edit: (fresh: ClientOpsRecord) => ClientOpsRecord | null | Promise<ClientOpsRecord | null>,
): Promise<ClientOpsRecord> {
  const res = await inSaveLane(id, async () => {
    for (let attempt = 0; ; attempt += 1) {
      const fresh = await readClientNow(workspaceId, id)
      if (!fresh) throw new Error('업체를 찾지 못했습니다 — 지워졌거나 볼 수 없는 업체입니다.')
      const next = await edit(fresh)
      if (!next) return { saved: null, out: { record: fresh, wrote: false } }
      const saved = await writeClientRow(normalizeClientOps({ ...next, updatedAt: nowIso() }), fresh.updatedAt, true)
      if (saved) return { saved, out: { record: saved, wrote: true } }
      if (attempt >= 3) throw new ClientSaveConflictError(fresh)
    }
  })
  if (res.wrote) announce({ kind: 'refreshed', record: res.record })
  return res.record
}

/** 이 업체의 지금 저장된 판(없으면 null · 못 읽으면 던진다) */
export async function readClientNow(workspaceId: string | null, id: string): Promise<ClientOpsRecord | null> {
  if (isLocal()) return readLocal().find((c) => c.id === id) ?? null
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const { data, error } = await getSupabaseClient().from('operations_clients').select('*').eq('id', id).eq('workspace_id', workspaceId).maybeSingle()
  if (error) throw error
  if (!data) return null
  const record = fromRow(data as Record<string, unknown>)
  rememberSnapshot(record)
  return record
}

/**
 * INT-1 다른 곳(다른 창 · 다른 사람)이 먼저 고친 업체를 통째로 덮어쓰지 않게 — 읽은 판(updated_at)이 그대로일 때만 저장한다(DB 변경 없음).
 * 같은 창 안에서 이어서 저장하는 것은 예전처럼 된다: 이 창이 저장해 넘긴 판은 기억해 두고, 그 판을 들고 온 저장은 최신 판으로 본다.
 */
export class ClientSaveConflictError extends Error {
  /** 지금 DB 에 있는 최신 업체 기록 */
  latest: ClientOpsRecord
  /** SYNC-2 내가 저장하려던 것 */
  mine: ClientOpsRecord | null
  /** SYNC-2 겹치지 않은 것은 합친 판(겹친 칸은 먼저 저장된 값) — 아직 저장 안 됨 */
  merged: ClientOpsRecord | null
  /** SYNC-2 둘 다 다르게 고친 칸 */
  conflicts: MergeConflict[]
  constructor(latest: ClientOpsRecord, detail?: { mine: ClientOpsRecord; merged: ClientOpsRecord; conflicts: MergeConflict[] }) {
    super(
      detail && detail.conflicts.length > 0
        ? `다른 곳에서 같은 칸(${[...new Set(conflictRows(detail.conflicts).map((r) => r.label))].slice(0, 3).join(' · ')})을 먼저 고쳤어요 — 화면 위 알림에서 어느 쪽으로 할지 골라 주세요`
        : '다른 화면이나 다른 사람이 이 업체를 먼저 고쳐서 덮어쓰지 않았어요 — 최신 내용을 보고 다시 해 주세요',
    )
    this.name = 'ClientSaveConflictError'
    this.latest = latest
    this.mine = detail?.mine ?? null
    this.merged = detail?.merged ?? null
    this.conflicts = detail?.conflicts ?? []
  }
}

/** 이 창이 저장하며 넘긴 판 → 그 뒤 최신 판 */
const ownVersions = new Map<string, { seen: Set<string>; latest: string }>()

function expectedVersion(record: ClientOpsRecord): string {
  const own = ownVersions.get(record.id)
  return record.updatedAt && own?.seen.has(record.updatedAt) ? own.latest : record.updatedAt
}

/**
 * D-1022 이 창의 앞 저장이 끝나기 전에 고친 것 · 옛 판을 들고 온 저장 — 그 뒤 저장된 것(이 창 · 합쳐진 다른 기기 고침)을 덮지 않게 가장 새 판 위에 고친 칸만.
 * from = 이 기록이 이어받은, 앞에 넘긴 내용(sentMark). 모르면 판으로 어림하고, 판도 기억하지 못하면 예전 그대로.
 */
function ontoOwnLatest(record: ClientOpsRecord, from: ClientOpsRecord | undefined): ClientOpsRecord {
  const own = ownVersions.get(record.id)
  const newest = own ? snapshotOf(record.id, own.latest) : null
  if (!own || !newest || !record.updatedAt) return record
  const mine = normalizeClientOps(record)
  if (from) {
    // 앞에 넘긴 것과 똑같으면 — 한 번 더 누른 것(그대로) 이거나, 그 뒤 고친 것을 그때로 되돌린 것(가장 새 판이 화면이 넘긴 것일 때만)
    const base = recordGap(from, mine) === 0 ? (sentAs.get(`${record.id}|${own.latest}`) ?? from) : from
    return editsOnto(base, mine, newest)
  }
  if (record.updatedAt === own.latest || !own.seen.has(record.updatedAt) || !snapshotOf(record.id, record.updatedAt)) return record
  const chain = [...own.seen]
  // 사이의 판을 잊었으면 남은 판으로만 견준다
  const versions = [...chain.slice(chain.indexOf(record.updatedAt)), own.latest].flatMap((v) => [snapshotOf(record.id, v), sentAs.get(`${record.id}|${v}`)]).filter((v): v is ClientOpsRecord => !!v)
  return rebaseOnOwn(mine, versions, newest)
}

function rememberVersion(id: string, from: string, to: string): void {
  const own = ownVersions.get(id) ?? { seen: new Set<string>(), latest: to }
  if (own.latest && own.latest !== to) own.seen.add(own.latest)
  if (from) own.seen.add(from)
  own.latest = to
  ownVersions.set(id, own)
}

/**
 * editClient 가 저장한 판 — 이 창의 예전 판을 들고 있는 화면을 '최신' 으로 치지 않는다.
 * 그 화면들은 이 저장이 한 일(약속을 비움 · 다른 기기 고침까지 읽어 들임)을 모르므로, 다음 저장이 통째로 덮지 않고 합치기(mergeClientEdits)로 가게 한다.
 */
function restartVersions(id: string, to: string): void {
  ownVersions.set(id, { seen: new Set<string>(), latest: to })
}

/**
 * D-1025 앞 저장은 들어갔는데 답을 못 받아, 화면은 '못 했다' 고 보고 저장 전으로 되돌려 둔 뒤 다시 누른 것 — 또 넣으면 받을 돈이 두 번이 된다.
 * 넣지 않고 지금 저장된 것을 보여 준다(더 넣을 것이 있으면 보고 누르게).
 */
export class LateSavedError extends ClientSaveConflictError {
  constructor(latest: ClientOpsRecord) {
    super(latest)
    this.name = 'LateSavedError'
    this.message = '조금 전에 누른 것이 저장돼 있었어요 — 또 넣지 않았어요. 지금 내용을 보고, 더 넣을 것이 있으면 다시 눌러 주세요'
  }
}

/** 한 줄 쓰기 — base 판 그대로일 때만(0줄이면 null · 로컬은 늘 쓴다) · restart = editClient 의 쓰기 */
async function writeClientRow(next: ClientOpsRecord, base: string, restart = false): Promise<ClientOpsRecord | null> {
  if (isLocal() || !base) return putClientRow(next, base, restart)
  try {
    return await putClientRow(next, base, restart)
  } catch (cause) {
    if (!answerLost(cause)) throw cause
    // D-1025 답을 못 받았다 — 잠깐 뒤 서버를 보고 가른다(들어갔으면 저장된 것 · 안 들어갔으면 한 번 더 · 그 사이 다른 곳이 고쳤으면 부르는 쪽이 합친다)
    const look = await lookAgain(async () => {
      const { data, error } = await getSupabaseClient().from('operations_clients').select('*').eq('id', next.id).eq('workspace_id', next.workspaceId as string).maybeSingle()
      if (error) throw error
      return data ? fromRow(data as Record<string, unknown>) : null
    })
    if (!look) throw cause
    if (!look.seen) return null
    if (recordGap(next, look.seen) === 0) return tookClientRow(look.seen, base, restart)
    if (look.seen.updatedAt === base) return putClientRow(next, base, restart)
    if (restart) throw cause // 고치는 함수를 다시 부르면 같은 줄을 두 번 넣을 수 있다
    return null
  }
}

/** 이 창이 저장한 판으로 기억 */
function tookClientRow(saved: ClientOpsRecord, base: string, restart: boolean): ClientOpsRecord {
  if (restart) restartVersions(saved.id, saved.updatedAt)
  else rememberVersion(saved.id, base, saved.updatedAt)
  rememberSnapshot(saved)
  return saved
}

async function putClientRow(next: ClientOpsRecord, base: string, restart: boolean): Promise<ClientOpsRecord | null> {
  if (isLocal()) {
    writeLocal(readLocal().map((item) => (item.id === next.id ? next : item)))
    return next
  }
  if (!next.workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  let query = getSupabaseClient()
    .from('operations_clients')
    .update({
      company_name: next.companyName,
      status: next.status,
      next_action: next.nextAction,
      next_action_due_date: next.nextActionDueDate || null,
      payload: payloadOf(next),
    })
    .eq('id', next.id)
    .eq('workspace_id', next.workspaceId)
  if (base) query = query.eq('updated_at', base)
  const { data, error } = await query.select().maybeSingle()
  if (error) throw error
  if (!data) return null
  return tookClientRow(fromRow(data as Record<string, unknown>), base, restart)
}

async function saveClientNow(
  input: ClientOpsRecord,
  from: ClientOpsRecord | undefined,
  /** 넘긴 기록이 이어받은 표시 · 이번에 단 표시(차례대로 커진다) */
  marks: { from: number; own: number } = { from: 0, own: 0 },
  attempt = 0,
  sent: ClientOpsRecord = normalizeClientOps(input),
): Promise<ClientOpsRecord> {
  const record = isLocal() ? input : ontoOwnLatest(input, from)
  const next = normalizeClientOps({ ...record, updatedAt: nowIso() })
  const lost = unanswered.get(next.id) ?? []
  if (!isLocal()) unanswered.set(next.id, [...lost, { sent, wrote: next, mark: marks.own }].slice(-6))
  const saved = await writeClientRow(next, isLocal() ? '' : expectedVersion(record))
  unanswered.delete(next.id) // 답을 받았다(0줄도 답이다)
  if (!saved) {
    // 0줄 — 판이 바뀌었거나(다른 곳이 먼저 고침) 업체가 없다(지워짐 · 권한 없음)
    const { data: cur, error: readError } = await getSupabaseClient().from('operations_clients').select('*').eq('id', next.id).eq('workspace_id', next.workspaceId).maybeSingle()
    if (readError) throw readError
    if (cur) {
      const latest = fromRow(cur as Record<string, unknown>)
      rememberSnapshot(latest)
      // D-1022 답을 못 받은 내 앞 저장이 그대로 들어가 있다 — 그 판을 이어 고친다(합치지 않는다 · 묻지 않는다)
      const mine = attempt < 3 ? lost.find((x) => recordGap(x.wrote, latest) === 0) : undefined
      if (mine) {
        const saw = snapshotOf(sent.id, sent.updatedAt)
        // D-1025 화면은 앞 저장이 안 된 줄 알고 저장 전으로 되돌려 두었다(앞에 넘긴 기록에서 이어 만든 것이 아니고 · 그때와 같은 판을 보고 있다)
        if (saw && marks.from < mine.mark && sent.updatedAt === mine.sent.updatedAt) {
          // 같은 것을 다시 누른 것 — 이미 들어가 있으니 또 넣지 않고 저장된 것으로
          if (sameContent(sent, mine.sent)) return tookClientRow(latest, record.updatedAt, false)
          // 고쳐서 다시 누른 것(앞 고침이 하나도 안 남아 있다) — 두 줄이 되지 않게 지금 저장된 것을 먼저 보여 준다.
          // 둘 다 같은 목록(받을 돈 · 메모 …)에 줄을 더했을 때만이다 — 메모를 적고 서류를 넣은 것처럼 서로 다른 고침은 아래에서 둘 다 들어간다.
          // 그 사이 다른 화면이 목록을 읽었어도 같다 — 이 화면은 아직 그 전 판을 보고 눌렀다(sent.updatedAt)
          if (bothAdded(saw, mine.sent, sent) && recordGap(editsOnto(mine.sent, saw, sent), sent) === 0) throw new LateSavedError(latest)
        }
        rememberVersion(latest.id, record.updatedAt, latest.updatedAt)
        return saveClientNow(saw ? rebaseOnOwn(sent, [saw, mine.sent], latest) : editsOnto(mine.sent, sent, latest), undefined, marks, attempt + 1, sent)
      }
      // SYNC-2 이 화면이 읽은 판을 기억하고 있으면 — 다른 곳 고침과 합친다. 서로 다른 칸이면 합친 판으로 다시 저장(세 번까지)
      const read = snapshotOf(record.id, record.updatedAt)
      if (read && attempt < 3) {
        const { merged, conflicts } = mergeClientEdits(read, record, latest)
        if (conflicts.length === 0) {
          const saved = await saveClientNow(merged, undefined, marks, attempt + 1, sent)
          announce({ kind: 'merged', record: saved })
          return saved
        }
        const err = new ClientSaveConflictError(latest, { mine: record, merged, conflicts })
        announce({ kind: 'conflict', error: err })
        throw err
      }
      throw new ClientSaveConflictError(latest)
    }
    throw new Error('업체를 찾지 못했습니다 — 지워졌거나 볼 수 없는 업체입니다.')
  }
  return saved
}

/** D-1025 저장 못 하고 남겨 둔 글이 다른 기기 고침과 같은 칸에서 겹쳤다 — 덮지 않고 같은 고르기 판에서 묻는다 */
export function askClientConflict(latest: ClientOpsRecord, mine: ClientOpsRecord, merged: ClientOpsRecord, conflicts: MergeConflict[]): void {
  announce({ kind: 'conflict', error: new ClientSaveConflictError(latest, { mine, merged, conflicts }) })
}

/**
 * SYNC-2 같은 칸이 겹쳤을 때 고른 쪽으로 저장 — mine = 내가 고친 것으로(겹친 칸에 내 값) · theirs = 먼저 저장된 것으로(겹친 칸은 그대로).
 * 어느 쪽이든 겹치지 않은 내 고침은 함께 저장된다. 저장한 판은 듣는 화면에 알린다.
 */
export async function resolveClientConflict(error: ClientSaveConflictError, pick: 'mine' | 'theirs'): Promise<ClientOpsRecord> {
  if (!error.merged) throw new Error('고를 것이 없습니다 — 화면을 새로 고쳐 주세요.')
  const target = pick === 'mine' ? applyMine(error.merged, error.conflicts) : error.merged
  const saved = await saveClient(target)
  announce({ kind: 'resolved', record: saved })
  return saved
}

/**
 * D-530 이 id 들 중 **다른 작업공간에 이미 있는** 업체 id — 읽기만.
 * 서버는 내가 구성원인 작업공간의 줄만 준다(RLS) → 여기 나온 것은 '내가 쓸 수도 있는 다른 작업공간' 의 업체다.
 * 같은 id 로 지금 작업공간에 upsert 하면 그 업체가 이쪽으로 옮겨지므로(D-530 재현), 부르는 쪽은 이 업체를 넣지 않는다.
 * 로컬 모드는 저장소가 하나라 늘 빈 목록.
 */
export async function findForeignClientIds(workspaceId: string | null, ids: readonly string[]): Promise<Set<string>> {
  const out = new Set<string>()
  if (isLocal() || !workspaceId || ids.length === 0) return out
  const unique = [...new Set(ids.filter(Boolean))]
  // 주소 길이를 넘지 않게 100개씩
  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100)
    const { data, error } = await getSupabaseClient().from('operations_clients').select('id, workspace_id').in('id', chunk)
    if (error) throw error
    for (const row of (data ?? []) as { id: string; workspace_id: string }[]) {
      if (row.workspace_id !== workspaceId) out.add(row.id)
    }
  }
  return out
}

/** D-530 다른 작업공간 업체를 이쪽으로 옮기려 할 때 — 아무것도 바꾸지 않고 멈춘다 */
export class ForeignClientError extends Error {
  ids: string[]
  constructor(ids: string[]) {
    super(`다른 작업공간에 있는 업체 ${ids.length}곳이 들어 있어 아무것도 바꾸지 않았어요 — 그 업체는 그 작업공간에서 고쳐 주세요.`)
    this.name = 'ForeignClientError'
    this.ids = ids
  }
}

/**
 * 백업 복원용 일괄 저장.
 * local: 전체 목록을 통째로 교체한다(추가·삭제 모두 반영).
 * supabase: 전달된 레코드를 upsert 하고, 목록에 없는 행은 지운다.
 * D-530: upsert 전에 다른 작업공간에 있는 id 가 섞였는지 본다 — 있으면 아무것도 바꾸지 않는다(옮기기 · 지우기 0).
 */
export async function replaceAllClients(
  workspaceId: string | null,
  records: ClientOpsRecord[],
): Promise<ClientOpsRecord[]> {
  const normalized = records.map((r) => normalizeClientOps({ ...r, workspaceId }))
  if (isLocal()) {
    writeLocal(normalized)
    return normalized
  }
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const foreign = await findForeignClientIds(workspaceId, normalized.map((r) => r.id))
  if (foreign.size > 0) throw new ForeignClientError([...foreign])
  const client = getSupabaseClient()
  const rows = normalized.map((r) => ({
    id: r.id,
    workspace_id: workspaceId,
    company_name: r.companyName,
    status: r.status,
    next_action: r.nextAction,
    next_action_due_date: r.nextActionDueDate || null,
    payload: payloadOf(r),
  }))
  if (rows.length > 0) {
    const { error } = await client.from('operations_clients').upsert(rows)
    if (error) throw error
  }
  const keepIds = normalized.map((r) => r.id)
  const del = client.from('operations_clients').delete().eq('workspace_id', workspaceId)
  const { error: delError } =
    keepIds.length > 0 ? await del.not('id', 'in', `(${keepIds.join(',')})`) : await del
  if (delError) throw delError
  return normalized
}

export async function deleteClient(record: ClientOpsRecord): Promise<void> {
  if (isLocal()) {
    writeLocal(readLocal().filter((item) => item.id !== record.id))
    return
  }
  if (!record.workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const { error } = await getSupabaseClient()
    .from('operations_clients')
    .delete()
    .eq('id', record.id)
    .eq('workspace_id', record.workspaceId)
  if (error) throw error
}

/* ------------------------------------------------------------------ */
/* 부분 수정 도우미 (화면에서 자주 쓰는 조작)                            */
/* ------------------------------------------------------------------ */

/** 끝낸 지 이만큼 지난 업무를 다시 시작하면 새로 하는 일로 본다(그 안이면 잘못 누른 '완료' 를 되돌린 것) */
const RESTART_DAYS = 14

/**
 * D-1057 끝냈던 업무를 다시 시작한다 — 하는 순서는 그대로 두되 끝낸 표시 · 날짜를 비우고 첫 걸음부터.
 * 예전에는 지난번에 끝낸 표시가 남아 새로 한 일이 없는데도 '5단계를 모두 마치고 마무리 중' 이라고 고객에게 알렸다.
 */
function restarted(prev: ServiceState): Partial<ServiceState> {
  const steps = prev.steps?.map(({ doneOn: _d, due: _u, ...s }) => {
    void _d
    void _u
    return s
  })
  return { startedAt: nowIso(), dueDate: '', ...(prev.told ? { told: '' } : {}), ...(steps?.length ? { steps, nextStep: nextStepText(steps) } : {}) }
}

export function withService(
  record: ClientOpsRecord,
  key: ServiceKey,
  patch: Partial<ServiceState>,
  /** 새로 맡은 일이다(추가 계약) — 끝낸 지 며칠 됐는지 보지 않고 처음부터 */
  anew = false,
): ClientOpsRecord {
  // D-1013 방금 만든 업무 항목이라 이 기록에 아직 칸이 없으면 '시작 전' 에서 시작
  const prev = record.services[key] ?? defaultService()
  const again =
    prev.status === 'done' &&
    (patch.status === 'in_progress' || patch.status === 'waiting_client') &&
    (anew || (!!prev.completedAt && Date.now() - Date.parse(prev.completedAt) > RESTART_DAYS * 86_400_000))
  const next: ServiceState = { ...prev, ...(again ? restarted(prev) : {}), ...patch }

  // 상태 전환에 따른 시각 자동 기록
  if (patch.status && patch.status !== prev.status) {
    if (patch.status === 'done') {
      next.completedAt = nowIso()
      next.waitingSince = null
    } else {
      next.completedAt = null
    }
    if (patch.status === 'waiting_client') {
      next.waitingSince = prev.waitingSince ?? nowIso()
    } else if (prev.status === 'waiting_client') {
      next.waitingSince = null
    }
    // D-1126 시작 전으로 되돌려 둔 지 이틀이 넘은 일이면 시작한 날도 새로 — 잘못 눌렀던 날부터 며칠 걸렸다고 세지 않게
    if (prev.status === 'not_started' && prev.startedAt && patch.startedAt === undefined) {
      const back = record.activity.find((a) => a.kind === 'service_status' && a.serviceKey === key)?.at
      if (back && Date.now() - Date.parse(back) > 2 * 86_400_000) next.startedAt = null
    }
    if (next.startedAt === null && patch.status !== 'not_started' && patch.status !== 'on_hold') {
      next.startedAt = nowIso()
    }
  }

  let out: ClientOpsRecord = { ...record, services: { ...record.services, [key]: next } }
  if (patch.status && patch.status !== prev.status) {
    // 다시 시작하면 지난번에 끝낸 날이 칸에서 사라진다 — 기록에 남긴다
    const was = again && prev.completedAt ? ` (지난번 ${localDateOf(prev.completedAt)} 끝냄)` : ''
    out = withActivity(out, 'service_status', `${serviceStatusText(key, prev.status, patch.status)}${was}`, key)
  }
  if (patch.dueDate !== undefined && patch.dueDate !== prev.dueDate) {
    out = withActivity(out, 'service_due', serviceDueText(key, patch.dueDate), key)
  }
  return out
}

export function withDocument(
  record: ClientOpsRecord,
  key: DocumentKey,
  patch: Partial<DocumentState>,
): ClientOpsRecord {
  const prev = record.documents[key]
  const now = nowIso()
  // D-209: 올린 때를 따로 — 새 파일이 들어오면 지금, 파일을 빼면 지운다, 옮길 때는 넘겨받은 값(patch.uploadedAt)
  const newFile = (patch.storagePath !== undefined && patch.storagePath !== '' && patch.storagePath !== prev?.storagePath) || (patch.fileName !== undefined && patch.fileName !== '' && patch.fileName !== prev?.fileName)
  const uploadedAt = 'uploadedAt' in patch ? patch.uploadedAt : newFile ? now : patch.fileName === '' ? undefined : prev?.uploadedAt
  let out: ClientOpsRecord = {
    ...record,
    documents: {
      ...record.documents,
      [key]: { ...prev, ...patch, uploadedAt, updatedAt: now },
    },
  }
  // D-896 대표(2026-12-11): "첨부가 돼 있는데 체크가 해제된다고 안 받음으로 처리되면 안 되지 절대로" — 파일이 남아 있으면 어떤 길로 불러도 받음 그대로
  const merged = out.documents[key]
  const received = merged.fileName ? true : merged.received
  if (received !== merged.received) out = { ...out, documents: { ...out.documents, [key]: { ...merged, received } } }
  const label = documentMetaOf(record, key).label
  if (received !== (prev?.received ?? false)) {
    out = withActivity(out, 'document', documentReceivedText(key, received, label))
  }
  if (patch.fileName && patch.fileName !== prev.fileName) {
    out = withActivity(out, 'document', documentFileText(key, patch.fileName, label))
  }
  return out
}

/**
 * 서류 칸 직접 만들기 · 이름 고치기 (D-82).
 * `id` 를 주면 고치고, 없으면 새로 만든다. 키는 만들 때 한 번만 정한다 —
 * 이름을 고쳤다고 키가 바뀌면 이미 올려 둔 파일이 떨어져 나간다.
 */
export function withCustomDocument(
  record: ClientOpsRecord,
  input: { id?: string; label: string; validMonths?: number | null; sensitive?: boolean },
): ClientOpsRecord {
  const label = input.label.trim()
  if (label === '') return record
  const validMonths =
    typeof input.validMonths === 'number' && Number.isFinite(input.validMonths) && input.validMonths > 0
      ? Math.round(input.validMonths)
      : null
  const prev = input.id ? record.customDocuments.find((d) => d.id === input.id) : undefined
  if (prev) {
    const next: ClientOpsRecord = {
      ...record,
      customDocuments: record.customDocuments.map((d) =>
        // D-209: 이름만 고치면 유효기간은 그대로(예전에는 비워져 발급일 칸 · 만료 알림이 사라졌다)
        d.id === prev.id ? { ...d, label, validMonths: input.validMonths === undefined ? d.validMonths : validMonths, sensitive: input.sensitive ?? d.sensitive } : d,
      ),
    }
    if (prev.label === label) return next
    return withActivity(next, 'document', `서류 칸 이름 변경 — ${prev.label} → ${label}`)
  }
  const doc: CustomDocument = {
    id: generateId(),
    key: makeCustomDocumentKey(),
    label,
    validMonths,
    sensitive: input.sensitive === true,
  }
  return withActivity(
    {
      ...record,
      customDocuments: [...record.customDocuments, doc],
      documents: { ...record.documents, [doc.key]: defaultDocument() },
    },
    'document',
    `서류 칸 추가 — ${label}`,
  )
}

/**
 * 서류 칸 없애기.
 * 정의만 지우고 **상태는 남긴다** — 올려 둔 파일의 경로까지 지우면 되돌릴 수 없다.
 * 같은 이름으로 다시 만들면 새 칸이 되므로, 정말 지우는 것은 사람이 파일을 정리한 뒤다.
 */
export function withoutCustomDocument(record: ClientOpsRecord, id: string): ClientOpsRecord {
  const gone = record.customDocuments.find((d) => d.id === id)
  if (!gone) return record
  return withActivity(
    { ...record, customDocuments: record.customDocuments.filter((d) => d.id !== id) },
    'document',
    `서류 칸 없앰 — ${gone.label}`,
  )
}

/**
 * 계약 정보 저장.
 * 무엇이 바뀌었는지 활동 기록에 한 줄 남긴다 — 계약 조건은 나중에 반드시 다시 확인하게 된다.
 */
export function withContract(record: ClientOpsRecord, next: ContractInfo): ClientOpsRecord {
  const prev = record.contract
  const changed: string[] = []
  if (prev.signedAt !== next.signedAt && next.signedAt !== '') changed.push(`계약일 ${next.signedAt}`)
  if (prev.kind !== next.kind && next.kind !== '') changed.push(`방식 ${CONTRACT_KIND_LABEL[next.kind]}`)
  if (prev.cashAmount !== next.cashAmount && next.cashAmount !== null) changed.push(`현금 ${next.cashAmount.toLocaleString('ko-KR')}원`)
  if (prev.policies.length !== next.policies.length) changed.push(`보험 ${next.policies.length}건`)
  // D-684 끝나는 날 — 적거나 바꾼 것만(지운 것은 아래 '내용 수정' 한 줄)
  if ((prev.endsAt ?? '') !== (next.endsAt ?? '') && (next.endsAt ?? '') !== '') changed.push(`끝나는 날 ${next.endsAt}`)

  const out: ClientOpsRecord = { ...record, contract: next }
  // 위 네 가지에 안 걸리는 수정(금액을 지움 · 보험 내용만 고침 · 메모)도 바뀐 건 바뀐 것이다
  if (changed.length === 0) {
    const same = JSON.stringify(prev) === JSON.stringify(next)
    return same ? out : withActivity(out, 'contract', '계약 — 내용 수정')
  }
  return withActivity(out, 'contract', `계약 — ${changed.join(' · ')}`)
}

/**
 * 직접 만든 칸을 넣거나 고친다.
 * `id` 가 있으면 그 칸을 고치고, 없으면 새로 만든다.
 */
export function withCustomField(
  record: ClientOpsRecord,
  field: { id?: string; group: ProfileGroupKey; label: string; value: string; /** 새로 만들 때 쓸 이름표 — 두 기기가 같은 칸을 만들어도 한 칸 */ newId?: string; auto?: string; autoFrom?: string[] },
): ClientOpsRecord {
  const label = field.label.trim()
  const value = field.value.trim()
  if (label === '') return record
  const auto = field.auto !== undefined ? { auto: field.auto, autoFrom: field.autoFrom ?? [] } : {}

  const existing = field.id ? record.customFields.find((f) => f.id === field.id) : undefined
  if (existing) {
    if (existing.label === label && existing.value === value && existing.group === field.group) return record
    const next = record.customFields.map((f) =>
      f.id === existing.id ? { ...f, group: field.group, label, value, ...auto } : f,
    )
    return withActivity({ ...record, customFields: next }, 'profile', `${label} · 고침`)
  }

  const made: CustomProfileField = { id: field.newId && !record.customFields.some((f) => f.id === field.newId) ? field.newId : generateId(), group: field.group, label, value, ...auto }
  return withActivity({ ...record, customFields: [...record.customFields, made] }, 'profile', `${label} 칸을 만듦`)
}

/** 직접 만든 칸을 지운다 (표준 칸은 지워지지 않는다 — 값만 비운다) */
export function withoutCustomField(record: ClientOpsRecord, id: string): ClientOpsRecord {
  const gone = record.customFields.find((f) => f.id === id)
  if (!gone) return record
  return withActivity(
    { ...record, customFields: record.customFields.filter((f) => f.id !== id) },
    'profile',
    `${gone.label} 칸을 지움`,
  )
}

export function withNewFee(record: ClientOpsRecord, fee: Partial<FeeItem>): ClientOpsRecord {
  const kind = fee.kind ?? 'deposit'
  const item: FeeItem = {
    id: generateId(),
    serviceKey: fee.serviceKey ?? null,
    kind,
    label:
      fee.label ??
      (fee.serviceKey ? `${serviceCallName(fee.serviceKey) || '업무'} ${FEE_KIND_LABEL[kind]}` : FEE_KIND_LABEL[kind]),
    amount: fee.amount ?? null,
    agentFee: fee.agentFee ?? null,
    agentName: (fee.agentName ?? '').trim(),
    agentPaidAt: fee.agentPaidAt ?? null,
    dueDate: fee.dueDate ?? '',
    receivedAt: fee.receivedAt ?? null,
    note: fee.note ?? '',
    ...(fee.conditionKind ? { conditionKind: fee.conditionKind } : {}),
    ...(fee.conditionText ? { conditionText: fee.conditionText } : {}),
    ...(fee.conditionMetAt ? { conditionMetAt: fee.conditionMetAt } : {}),
    addedAt: nowIso(),
  }
  const label = item.amount === null ? item.label : `${item.label} ${item.amount.toLocaleString('ko-KR')}원`
  return withActivity(withStartFees({ ...record, fees: [...record.fees, withoutHiddenDue(item)] }, todayLocalDate(), { fees: [item.id] }), 'fee_added', `수금 항목 추가 — ${label}`)
}

export function withFee(record: ClientOpsRecord, feeId: string, patch: Partial<FeeItem>): ClientOpsRecord {
  const prev = record.fees.find((f) => f.id === feeId)
  const out: ClientOpsRecord = {
    ...record,
    fees: record.fees.map((f) => (f.id === feeId ? withoutHiddenDue({ ...f, ...patch }) : f)),
  }
  // 입금 확인은 계약 이행의 증거라 반드시 남긴다(해제는 오기 정정으로 보고 남기지 않는다).
  // D-1050 안 받은 돈이 되면 돌려준 기록도 지운다(다시 받았을 때 예전 돌려준 돈이 되살아나지 않게)
  if (patch.receivedAt === null && prev?.refunds) out.fees = out.fees.map((f) => (f.id === feeId ? { ...f, refunds: undefined } : f))
  if (prev && patch.receivedAt !== undefined && patch.receivedAt && !prev.receivedAt) {
    return withActivity(out, 'fee_received', feeReceivedText(prev.label, patch.amount ?? prev.amount))
  }
  return out
}

export function withoutFee(record: ClientOpsRecord, feeId: string): ClientOpsRecord {
  const gone = record.fees.find((f) => f.id === feeId)
  const next = { ...record, fees: record.fees.filter((f) => f.id !== feeId) }
  if (!gone) return next
  // D-122: 지운 것도 기록에 남긴다 — 무엇을 얼마짜리를 지웠는지(잘못 눌렀을 때 다시 넣을 수 있게)
  const amount = gone.amount !== null ? ` ${gone.amount.toLocaleString('ko-KR')}원` : ''
  const paid = gone.receivedAt ? ` (입금 ${gone.receivedAt})` : ''
  return withActivity(next, 'fee_added', `수금 항목 삭제 · ${gone.label}${amount}${paid}`, gone.serviceKey)
}

/* ------------------------------------------------------------------ */
/* 메모                                                                 */
/* ------------------------------------------------------------------ */

export function withNewNote(record: ClientOpsRecord, text: string): ClientOpsRecord {
  const now = nowIso()
  const note: ClientNote = { id: generateId(), text, pinned: false, createdAt: now, updatedAt: now }
  return { ...record, notes_list: [note, ...record.notes_list] }
}

export function withNoteText(record: ClientOpsRecord, id: string, text: string): ClientOpsRecord {
  return {
    ...record,
    notes_list: record.notes_list.map((n) => (n.id === id ? { ...n, text, updatedAt: nowIso() } : n)),
  }
}

export function withNotePinned(record: ClientOpsRecord, id: string, pinned: boolean): ClientOpsRecord {
  return {
    ...record,
    notes_list: record.notes_list.map((n) => (n.id === id ? { ...n, pinned, updatedAt: nowIso() } : n)),
  }
}

export function withoutNote(record: ClientOpsRecord, id: string): ClientOpsRecord {
  return { ...record, notes_list: record.notes_list.filter((n) => n.id !== id) }
}

/** 고정된 메모가 위, 그다음 최근 수정순 */
export function sortedNotes(record: ClientOpsRecord): ClientNote[] {
  return [...record.notes_list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return b.updatedAt.localeCompare(a.updatedAt)
  })
}

/* ------------------------------------------------------------------ */
/* 정책자금 신청 건                                                     */
/* ------------------------------------------------------------------ */

export function withNewFunding(
  record: ClientOpsRecord,
  input: Partial<FundingApplication>,
): ClientOpsRecord {
  const now = nowIso()
  const item: FundingApplication = {
    id: generateId(),
    programName: input.programName ?? '',
    institution: input.institution ?? '',
    status: input.status ?? 'watching',
    applyDueDate: input.applyDueDate ?? '',
    submittedAt: input.submittedAt ?? null,
    resultAt: input.resultAt ?? null,
    requestedAmount: input.requestedAmount ?? null,
    approvedAmount: input.approvedAmount ?? null,
    note: input.note ?? '',
    createdAt: now,
    updatedAt: now,
  }
  return withActivity(
    { ...record, fundingApplications: [item, ...record.fundingApplications] },
    'funding_added',
    `지원사업 등록 — ${item.programName.trim() || '이름 미정'}`,
    'policyFund',
  )
}

export function withFunding(
  record: ClientOpsRecord,
  id: string,
  patch: Partial<FundingApplication>,
): ClientOpsRecord {
  const prev = record.fundingApplications.find((a) => a.id === id)
  const out: ClientOpsRecord = {
    ...record,
    fundingApplications: record.fundingApplications.map((a) => {
      if (a.id !== id) return a
      const next = { ...a, ...patch, updatedAt: nowIso() }
      // 상태 전환 시 날짜 자동 기록
      if (patch.status && patch.status !== a.status) {
        if (patch.status === 'submitted' && next.submittedAt === null) next.submittedAt = todayLocalDate()
        if ((patch.status === 'selected' || patch.status === 'rejected') && next.resultAt === null) {
          next.resultAt = todayLocalDate()
        }
      }
      return next
    }),
  }
  if (prev && patch.status && patch.status !== prev.status) {
    return withActivity(
      out,
      'funding_status',
      fundingStatusText(prev.programName, prev.status, patch.status),
      'policyFund',
    )
  }
  return out
}

export function withoutFunding(record: ClientOpsRecord, id: string): ClientOpsRecord {
  return { ...record, fundingApplications: record.fundingApplications.filter((a) => a.id !== id) }
}

/* ------------------------------------------------------------------ */
/* 보관                                                                 */
/* ------------------------------------------------------------------ */

export function withArchived(record: ClientOpsRecord, archived: boolean): ClientOpsRecord {
  return withActivity(
    { ...record, archivedAt: archived ? nowIso() : null },
    'archive',
    archived ? '보관 처리' : '보관 해제',
  )
}

/* ------------------------------------------------------------------ */
/* 도구함 결과 (D-88)                                                    */
/* ------------------------------------------------------------------ */

/** 도구가 계산한 기한 목록 (D-89). 날짜 모양이 아니면 버린다 — 달력에 이상한 칸을 만들지 않기 위해. */
function normalizeToolDeadlines(value: unknown): ToolDeadline[] {
  if (!Array.isArray(value)) return []
  const out: ToolDeadline[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const d = raw as Partial<ToolDeadline>
    if (typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) continue
    out.push({
      date: d.date,
      title: typeof d.title === 'string' && d.title ? d.title : '기한',
      note: typeof d.note === 'string' ? d.note : '',
      ...(d.todo === true ? { todo: true as const } : {}),
      ...(d.hard === true ? { hard: true as const } : {}),
      ...(d.done === true ? { done: true as const } : {}),
    })
  }
  return out.slice(0, TOOL_DEADLINE_LIMIT)
}

/** 저장된 도구 결과를 지금 모양으로. 모르는 값은 버리지 않고 빈 값으로 채운다. */
function normalizeToolResults(value: unknown): ToolResult[] {
  if (!Array.isArray(value)) return []
  const out: ToolResult[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Partial<ToolResult>
    if (typeof r.toolKey !== 'string' || !r.toolKey) continue
    out.push({
      id: typeof r.id === 'string' && r.id ? r.id : lineId('tool', out.length, r),
      toolKey: r.toolKey,
      title: typeof r.title === 'string' ? r.title : r.toolKey,
      verdict: typeof r.verdict === 'string' ? r.verdict : null,
      verdictLabel: typeof r.verdictLabel === 'string' ? r.verdictLabel : '',
      summary: typeof r.summary === 'string' ? r.summary : '',
      data: r.data ?? null,
      deadlines: normalizeToolDeadlines(r.deadlines),
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : nowIso(),
      publishedUpdateId: typeof r.publishedUpdateId === 'string' ? r.publishedUpdateId : null,
      ...(safeOpenPath(r.openPath) ? { openPath: safeOpenPath(r.openPath) } : {}),
    })
  }
  return out
}

/** 결과를 만든 화면 주소 — 앱 안 주소(/tools/…)만 받는다(바깥 주소 · 스크립트 막기) · D-719 AI 비서 문서는 그 대화(/assistant?c=…) */
export function safeOpenPath(v: unknown): string {
  return typeof v === 'string' && /^\/(tools\/[\w\-/]*|assistant)(\?[\w\-=&%.]*)?$/.test(v) ? v : ''
}

export const TOOL_RESULT_LIMIT = 50
/** 결과 한 건이 심을 수 있는 기한 수 — 회차가 스무 번이 넘는 지원금도 있어 넉넉히 둔다 */
export const TOOL_DEADLINE_LIMIT = 24

/** 도구 결과 한 건을 붙인다 — 최신이 앞, 상한을 넘으면 오래된 것부터 잘린다. */
export function withToolResult(
  record: ClientOpsRecord,
  input: Omit<ToolResult, 'id' | 'createdAt' | 'publishedUpdateId' | 'deadlines' | 'openPath'> &
    Partial<Pick<ToolResult, 'id' | 'createdAt' | 'publishedUpdateId' | 'deadlines' | 'openPath'>>,
): ClientOpsRecord {
  const item: ToolResult = {
    id: input.id ?? generateId(),
    toolKey: input.toolKey,
    title: input.title,
    verdict: input.verdict ?? null,
    verdictLabel: input.verdictLabel,
    summary: input.summary,
    data: input.data,
    deadlines: normalizeToolDeadlines(input.deadlines),
    createdAt: input.createdAt ?? nowIso(),
    publishedUpdateId: input.publishedUpdateId ?? null,
    ...(safeOpenPath(input.openPath) ? { openPath: safeOpenPath(input.openPath) } : {}),
  }
  const text = item.verdictLabel ? `${item.title} · ${item.verdictLabel}` : item.title
  // 같은 도구의 같은 결과를 다시 붙이면, 먼저 붙였던 기한은 달력에서 내린다 (D-89).
  // 입사일을 고쳐 다시 판정했는데 옛 회차 날짜가 달력에 함께 남아 있으면 무엇이 맞는지 알 수 없다.
  // 옛 결과 자체는 기록으로 남는다 — 기한만 비운다.
  // D-211: 새 결과에 기한이 없어도 내린다 — 명부를 다시 돌려 열린 기한이 없어졌는데(또는 회차를 모두 받았는데) 옛 '놓치면 끝나는 기한' 이 계속 떴다
  // D-211: 제목에 ' · 무엇' 을 붙여 나눈 결과(회차 일정 · 사업 · 입사일)는, 예전 짧은 제목으로 붙인 같은 대상(data 의 사업 · 입사일이 같음)도 같은 결과로 본다
  const sameData = (a: unknown, b: unknown) => {
    const x = (a ?? {}) as Record<string, unknown>
    const y = (b ?? {}) as Record<string, unknown>
    return typeof x.startDate === 'string' && x.startDate !== '' && x.startDate === y.startDate && x.programId === y.programId
  }
  const sameResult = (r: ToolResult) => r.toolKey === item.toolKey && (r.title === item.title || (item.title.startsWith(`${r.title} · `) && sameData(r.data, item.data)))
  const prior = record.toolResults.map((r) =>
    // 사람이 건 할 일(todo)은 남긴다 — 도구가 계산한 기한만 새 것으로 바뀐다 (D-134)
    sameResult(r) && r.deadlines.some((d) => !d.todo) ? { ...r, deadlines: r.deadlines.filter((d) => d.todo) } : r,
  )
  return withActivity({ ...record, toolResults: [item, ...prior].slice(0, TOOL_RESULT_LIMIT) }, 'tool', text)
}

/** 고객 플랫폼에 발행한 뒤 그 update id 를 기억해 둔다 (두 번 발행하지 않기 위해) */
export function withToolResultPublished(record: ClientOpsRecord, resultId: string, updateId: string | null): ClientOpsRecord {
  return {
    ...record,
    toolResults: record.toolResults.map((r) => (r.id === resultId ? { ...r, publishedUpdateId: updateId } : r)),
  }
}

export function withoutToolResult(record: ClientOpsRecord, resultId: string): ClientOpsRecord {
  const prev = record.toolResults.find((r) => r.id === resultId)
  if (!prev) return record
  return withActivity(
    { ...record, toolResults: record.toolResults.filter((r) => r.id !== resultId) },
    'tool',
    `${prev.title} 결과 지움`,
  )
}

/* ------------------------------------------------------------------ */
/* 파일 첨부                                                            */
/* ------------------------------------------------------------------ */

/** 클라우드(Supabase) 연결 시에만 실제 파일 업로드가 가능한지 */
export function canUploadFiles(): boolean {
  return getDataModeConfig().mode === 'supabase'
}

/**
 * 업로드가 막혔을 때 저장소가 주는 영어 메시지를 사람 말로 바꾼다.
 * 그대로 보여주면 "무엇을 어떻게 고쳐야 하는지" 를 알 수 없다.
 */
function uploadErrorMessage(raw: string, file: File): string {
  const m = raw.toLowerCase()
  if (m.includes('exceeded') || m.includes('too large') || m.includes('payload')) {
    // MOD-1 사람 말 먼저 — 고칠 곳(저장소 설정 이름)은 관리자용으로 괄호 안에만
    return `파일이 너무 큽니다 (${formatFileSize(file.size)}). 파일을 나눠 올리거나, 관리자에게 '올릴 수 있는 파일 크기' 를 늘려 달라고 알려 주세요. (관리자: 저장소 설정 Upload file size limit)`
  }
  if (m.includes('mime') || m.includes('not supported') || m.includes('content type')) {
    return `이 형식(${file.type || '알 수 없음'})의 파일은 아직 올릴 수 없습니다. PDF 로 바꿔 올리거나 관리자에게 알려 주세요. (관리자: 20260906000011_storage_open_types 적용)`
  }
  if (m.includes('duplicate') || m.includes('already exists')) {
    return '같은 이름의 파일이 이미 있습니다. 잠시 뒤 다시 시도해 주세요.'
  }
  // D-212: 영어 오류 글자 대신 무슨 일인지 — 인터넷이 끊겼는지, 저장소가 잠깐 멈췄는지
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('load failed') || m.includes('timeout') || m.includes('timed out')) {
    return '인터넷 연결이 잠깐 끊겨 올리지 못했습니다. 연결을 확인하고 다시 올려 주세요.'
  }
  if (/\b50[0234]\b/.test(m) || m.includes('internal server') || m.includes('unavailable') || m.includes('gateway')) {
    return '저장소가 잠깐 응답하지 않아 올리지 못했습니다. 잠시 뒤 다시 올려 주세요.'
  }
  return `파일을 올리지 못했습니다. ${raw}`
}

/** 다시 해도 안 되는 거절(용량 · 형식) — 이것은 한 번 더 올려 보지 않는다 */
const UPLOAD_PERMANENT = /exceeded|too large|payload|mime|not supported|content type/i

/**
 * 파일만 보관함에 올리고, 업체 기록에 넣을 서류 칸 값을 돌려준다(저장은 하지 않는다) — D-120.
 * 올리는 동안 다른 칸을 고쳐도 덮어쓰지 않게, 부르는 쪽이 '그때의 최신 기록' 에 이 값을 얹어 저장한다.
 */
export async function storeDocumentFile(
  record: Pick<ClientOpsRecord, 'workspaceId' | 'id'>,
  key: DocumentKey,
  file: File,
): Promise<Pick<DocumentState, 'received' | 'fileName' | 'fileSize' | 'storagePath'>> {
  if (!canUploadFiles()) {
    throw new Error('파일 보관은 Supabase 클라우드 저장을 연결한 뒤 사용할 수 있습니다.')
  }
  if (!record.workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  // 저장 경로에는 영문·숫자만 남긴다(한글 파일명도 안전하게 올라간다).
  // 원래 이름은 fileName 에 그대로 보관해 화면에는 한글로 보인다.
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const once = async () => {
    const path = `${record.workspaceId}/${record.id}/${key}/${generateId()}-${safeName}`
    try {
      const { error } = await getSupabaseClient()
        .storage.from('client-documents')
        .upload(path, file, { contentType: file.type || 'application/octet-stream' })
      return { path, raw: error ? error.message || '알 수 없는 오류' : '' }
    } catch (cause) {
      return { path, raw: cause instanceof Error ? cause.message : String(cause) }
    }
  }
  // D-212: 잠깐 끊긴 것(인터넷 · 저장소 잠깐 오류)은 알아서 한 번 더 — 예전에는 바로 빨간 줄이 되어 대표가 다시 골라야 했다.
  // 용량 · 형식 거절은 다시 해도 같으니 바로 알린다.
  let got = await once()
  if (got.raw && !UPLOAD_PERMANENT.test(got.raw)) {
    await new Promise((done) => setTimeout(done, 1200))
    got = await once()
  }
  if (got.raw) throw new Error(uploadErrorMessage(got.raw, file))
  return { received: true, fileName: file.name, fileSize: file.size, storagePath: got.path }
}

export async function uploadDocumentFile(
  record: ClientOpsRecord,
  key: DocumentKey,
  file: File,
): Promise<ClientOpsRecord> {
  const patch = await storeDocumentFile(record, key, file)
  return saveClient(withDocument(record, key, patch))
}

/**
 * 모듈 화면(고용지원금 원본 등)에서 올리는 파일 (D-93).
 * 같은 보관함(client-documents)에 `워크스페이스/업체/모듈폴더/` 아래로 둔다 — 첫 폴더가 워크스페이스라 저장소 권한 규칙을 그대로 따른다.
 */
export async function uploadModuleFile(
  workspaceId: string | null,
  clientId: string,
  folder: string,
  file: File,
): Promise<{ storagePath: string }> {
  if (!canUploadFiles()) {
    throw new Error('파일 보관은 Supabase 클라우드 저장을 연결한 뒤 사용할 수 있습니다.')
  }
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `${workspaceId}/${clientId}/${folder}/${generateId()}-${safeName}`
  const { error } = await getSupabaseClient()
    .storage.from('client-documents')
    .upload(path, file, { contentType: file.type || 'application/octet-stream' })
  if (error) throw new Error(uploadErrorMessage(error.message, file))
  return { storagePath: path }
}

/**
 * 첨부 파일 서명 URL (5분).
 *
 * `downloadName` 을 주면 저장소가 `Content-Disposition: attachment` 를 붙여 준다 —
 * 브라우저가 새 탭에서 열지 않고 **바로 내려받는다**. 안 주면 열어서 보는 주소다.
 * 올릴 때 경로에서 한글을 지웠으므로(파일명은 fileName 에 보관), 내려받는 이름은 원래 이름으로 준다.
 */
export async function documentFileUrl(storagePath: string, downloadName?: string): Promise<string | null> {
  if (!canUploadFiles() || !storagePath) return null
  const { data, error } = await getSupabaseClient()
    .storage.from('client-documents')
    .createSignedUrl(storagePath, 60 * 5, downloadName ? { download: downloadName } : undefined)
  if (error) return null
  return data?.signedUrl ?? null
}

/**
 * 첨부 파일 내려받기.
 *
 * 파일을 서명 주소로 받아 **원래 이름 그대로** 저장한다(D-129).
 * 저장소에 download= 로 이름을 맡기면 라이브러리가 한글 이름을 두 번 인코딩해 '%EC%9A…' 같은 이름이 될 수 있었다.
 * 같은 출처의 blob 주소에 a.download 를 달면 브라우저가 이름을 그대로 쓴다.
 * 받아 오지 못하면(네트워크 · 큰 파일) 예전처럼 저장소 주소로 내려받는다.
 * 새 탭으로 열지 않는다 — 열어 두면 PDF 미리보기가 떠서 '받았다' 는 느낌이 나지 않는다.
 */
export async function downloadDocumentFile(state: Pick<DocumentState, 'storagePath' | 'fileName'>): Promise<void> {
  if (!canUploadFiles()) {
    throw new Error('파일 내려받기는 Supabase 클라우드 저장을 연결한 뒤 사용할 수 있습니다.')
  }
  const url = await documentFileUrl(state.storagePath)
  if (!url) throw new Error('파일 주소를 만들지 못했습니다.')
  const name = state.fileName || state.storagePath.split('/').pop() || '서류'
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const href = URL.createObjectURL(await res.blob())
    clickDownload(href, name)
    setTimeout(() => URL.revokeObjectURL(href), 60_000)
  } catch {
    const direct = await documentFileUrl(state.storagePath, name)
    if (!direct) throw new Error('파일 주소를 만들지 못했습니다.')
    clickDownload(direct, name)
  }
}

/**
 * D-549 원본 파일 내용 받기(서류 원본 묶음 · docOriginals) — 서명 주소(5분)로 받아 바이트로.
 * 저장소가 거절하면(지워짐 · 권한) 사람 말 까닭으로 던진다 — 묶음은 그 파일만 건너뛰고 목록에 적는다.
 */
export async function fetchDocumentBytes(storagePath: string): Promise<Uint8Array> {
  if (!canUploadFiles()) throw new Error('클라우드에 연결해야 원본 파일을 받을 수 있어요')
  const url = await documentFileUrl(storagePath)
  if (!url) throw new Error('보관함에서 이 파일을 찾지 못했어요(지워졌거나 권한이 없음)')
  let res: Response
  try {
    res = await fetch(url)
  } catch {
    throw new Error('인터넷이 잠깐 끊겨 받지 못했어요')
  }
  if (!res.ok) throw new Error(res.status === 404 || res.status === 400 ? '보관함에서 이 파일을 찾지 못했어요(지워졌거나 권한이 없음)' : `보관함이 응답하지 않았어요(${res.status})`)
  return new Uint8Array(await res.arrayBuffer())
}

/** D-549 만든 압축 파일(바이트)을 이름 그대로 내려받기 */
export function saveBytesAs(bytes: Uint8Array, name: string, type = 'application/zip'): void {
  const href = URL.createObjectURL(new Blob([bytes as BlobPart], { type }))
  clickDownload(href, name)
  setTimeout(() => URL.revokeObjectURL(href), 60_000)
}

function clickDownload(href: string, name: string): void {
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}
