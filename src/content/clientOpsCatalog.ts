/**
 * 고객사 운영 — 표준 업무·서류 카탈로그 (단일 정의).
 *
 * 화면·서비스는 반드시 이 목록을 참조한다. 개수를 하드코딩하지 않는다.
 */

import { sayName } from '../services/sayName'
import type {
  DocumentKey,
  FeeKind,
  FundingStatus,
  ServiceKey,
  ServiceStatus,
} from '../types/clientOps'
import { isCustomServiceKey } from '../types/clientOps'

/* ------------------------------------------------------------------ */
/* 표준 업무 6종                                                        */
/* ------------------------------------------------------------------ */

export interface ServiceMeta {
  key: ServiceKey
  label: string
  /** 현황표 좁은 칸에 쓰는 짧은 이름 */
  shortLabel: string
  description: string
  /** 이 업무를 시작·진행하려면 반드시 있어야 하는 서류 */
  requiredDocuments: DocumentKey[]
  /**
   * D-129: 서류가 아니라 회사 기본 정보로 있어야 하는 것(사업장 주소 · 법인등록번호 …).
   * 예전에는 '서류' 칸으로 받았다 — 이제 회사 기본 정보(사실 창고) 값이 있으면 된다.
   */
  requiredFacts?: string[]
  /** 여러 번 반복 신청하는 업무인지 (정책자금) */
  recurring: boolean
  /** 진행 순서 (앞 업무가 대체로 먼저) */
  order: number
  /** 업무별 색상 계열 — 화면에서 한눈에 구분하기 위함 */
  accent: ServiceAccent
}

/** 업무 색상 계열 */
/**
 * 서비스 구분색 — 화면 테마와 분리된 고정 분류색이다.
 * neutral 기타 · doc 서류 · plan 기획/설계 · money 수금 · client 고객 · fund 지원사업
 */
export type ServiceAccent = 'neutral' | 'plan' | 'doc' | 'money' | 'client' | 'fund'

export const ACCENT_CLASS: Record<
  ServiceAccent,
  { bar: string; chip: string; dot: string; softBg: string; text: string }
> = {
  neutral: { bar: 'bg-slate-400', chip: 'border-slate-200 bg-slate-50 text-slate-700', dot: 'bg-slate-400', softBg: 'bg-slate-50', text: 'text-slate-700' },
  plan: { bar: 'bg-cat-plan-500', chip: 'border-cat-plan-200 bg-cat-plan-50 text-cat-plan-700', dot: 'bg-cat-plan-500', softBg: 'bg-cat-plan-50', text: 'text-cat-plan-700' },
  doc: { bar: 'bg-cat-doc-500', chip: 'border-cat-doc-200 bg-cat-doc-50 text-cat-doc-700', dot: 'bg-cat-doc-500', softBg: 'bg-cat-doc-50', text: 'text-cat-doc-700' },
  money: { bar: 'bg-cat-money-500', chip: 'border-cat-money-200 bg-cat-money-50 text-cat-money-700', dot: 'bg-cat-money-500', softBg: 'bg-cat-money-50', text: 'text-cat-money-700' },
  client: { bar: 'bg-cat-client-500', chip: 'border-cat-client-200 bg-cat-client-50 text-cat-client-700', dot: 'bg-cat-client-500', softBg: 'bg-cat-client-50', text: 'text-cat-client-700' },
  fund: { bar: 'bg-cat-fund-500', chip: 'border-cat-fund-200 bg-cat-fund-50 text-cat-fund-700', dot: 'bg-cat-fund-500', softBg: 'bg-cat-fund-50', text: 'text-cat-fund-700' },
}

export const BUILTIN_SERVICES: ServiceMeta[] = [
  {
    key: 'incorporation',
    label: '법인설립',
    shortLabel: '법인설립',
    description: '개인사업자이거나 법인이 없는 경우에만 진행합니다. 이미 법인이면 "해당 없음"으로 두세요.',
    requiredDocuments: ['representativeId'],
    requiredFacts: ['businessAddress'],
    recurring: false,
    order: 1,
    accent: 'neutral',
  },
  {
    key: 'businessScope',
    label: '업종 추가 · 목적사항 추가',
    shortLabel: '업종·목적',
    description:
      '사업자등록증에 업종을 추가하고, 법인등기부등본 목적사항에 해당 사업을 넣습니다. 특허·벤처인증·정책자금의 사전 요건이 되는 경우가 많습니다.',
    requiredDocuments: ['businessRegistration', 'corporateRegistry', 'jointCertificate'],
    recurring: false,
    order: 2,
    accent: 'doc',
  },
  {
    key: 'patent',
    label: '특허 출원',
    shortLabel: '특허',
    description: '발명 내용을 정리하고 선행기술을 검토한 뒤 출원합니다. 벤처인증 혁신성장유형의 근거가 됩니다.',
    requiredDocuments: ['businessRegistration', 'representativeId'],
    recurring: false,
    order: 3,
    accent: 'plan',
  },
  {
    key: 'venture',
    label: '벤처인증 (혁신성장유형)',
    shortLabel: '벤처인증',
    description: '기술의 혁신성·사업성 평가를 거쳐 벤처기업 확인을 받습니다. 정책자금 조건이 크게 좋아집니다.',
    requiredDocuments: [
      'businessRegistration',
      'corporateRegistry',
      'smeCertificate',
      'representativeId',
    ],
    recurring: false,
    order: 4,
    accent: 'money',
  },
  {
    key: 'ax',
    label: 'AX 기획 및 개발',
    shortLabel: 'AX 개발',
    description:
      '기업 진단 → 먼저 만들 업무 선택 → 기능·화면 설계 → 결과자료까지 진행합니다. 결과물이 정책자금 신청의 사업계획 근거가 됩니다.',
    requiredDocuments: ['businessRegistration'],
    recurring: false,
    order: 5,
    accent: 'client',
  },
  {
    key: 'policyFund',
    label: '정책자금 · 정부지원금',
    shortLabel: '정책자금',
    description:
      '앞 단계 결과물을 근거로 주기적으로 신청합니다. 공고 시기마다 반복되므로 마감일을 계속 갱신하며 관리하세요.',
    requiredDocuments: [
      'businessRegistration',
      'corporateRegistry',
      'smeCertificate',
      'healthInsurance',
      'jointCertificate',
    ],
    requiredFacts: ['corporateNumber'],
    recurring: true,
    order: 6,
    accent: 'fund',
  },
]

/**
 * 화면이 실제로 쓰는 업무 목록 = 기본 6종 + 대표가 직접 만든 항목.
 *
 * 배열 자체를 통째로 갈아 끼우지 않고 내용만 바꾼다 — 여러 파일이 이 배열을
 * 그대로 import 해서 그릴 때마다 훑기 때문이다.
 */
export const SERVICES: ServiceMeta[] = [...BUILTIN_SERVICES]

export const SERVICE_KEYS: ServiceKey[] = SERVICES.map((s) => s.key)

/**
 * D-188 대표: "기본 6종(법인설립 · 업종/목적 · 특허 · 벤처 · AX · 정책자금)은 내가 쓰려고 넣은 것 — 최은혜 팀장 화면에서는 빼 줘.
 * 팀장은 [업무 항목 추가] 에서 상품표 40가지 중에 골라 쓴다."
 *  - 팀장 화면(Pilot · 대표가 팀장 화면 보기)에서는 기본 6종을 화면 목록(SERVICES)에서 뺀다. 대표 화면은 그대로.
 *  - **업체 기록 안의 값은 그대로 둔다** — 기본 6종 칸은 저장 모양에 늘 남는다(allServiceKeys). 지우지 않는다.
 *  - 이미 진행 기록이 있는 기본 항목(상태 · 마감 · 메모 …)은 그 작업공간에서 계속 보인다 — 적어 둔 일이 사라져 보이지 않게.
 */
let builtinsHidden = false
const usedBuiltins = new Set<ServiceKey>()
let customMetas: ServiceMeta[] = []
/** D-1013 내려 둔 항목 — 목록 · 고르기에는 안 나오고, 그 항목으로 일한 기록의 이름을 읽을 때만 쓴다 */
let archivedMetas: ServiceMeta[] = []

function rebuildServices(): void {
  const builtins = builtinsHidden ? BUILTIN_SERVICES.filter((s) => usedBuiltins.has(s.key)) : BUILTIN_SERVICES
  const merged = [...builtins, ...customMetas].sort((a, b) => a.order - b.order)
  SERVICES.splice(0, SERVICES.length, ...merged)
  SERVICE_KEYS.splice(0, SERVICE_KEYS.length, ...merged.map((s) => s.key))
}

/** 직접 만든 항목을 목록에 반영한다. 화면을 그리기 전에 한 번 불러 준다. */
export function registerCustomServices(custom: ServiceMeta[], archived: ServiceMeta[] = []): void {
  customMetas = custom
  archivedMetas = archived
  rebuildServices()
}

/**
 * D-1126 지금 읽는 중인 업무 항목 — 업체 목록은 이것이 끝난 뒤에 넘긴다(clientOpsService.listClients).
 * 업체가 먼저 오면 직접 만든 업무의 이름을 몰라, 그때 만든 고객 글(계약 첫 안내의 '맡겨 주신 일' · 완료 안내)에서 그 일이 통째로 빠졌다.
 */
let itemsReading: { workspaceId: string | null; done: Promise<unknown> } | null = null
/** 못 읽거나 오래 걸려도 업체 목록까지 막지는 않는다 */
const ITEMS_WAIT_MS = 4000
export function noteItemsReading(workspaceId: string | null, done: Promise<unknown>): void {
  const mine = { workspaceId, done: done.catch(() => undefined).then(() => { if (itemsReading === mine) itemsReading = null }) }
  itemsReading = mine
}
export async function itemsRead(workspaceId: string | null): Promise<void> {
  if (!itemsReading || itemsReading.workspaceId !== workspaceId) return
  const mine = itemsReading
  let timer: ReturnType<typeof setTimeout> | undefined
  // 한 번 기다려도 안 오면 더는 기다리지 않는다 — 목록을 부를 때마다 4초씩 늦어지지 않게
  const late = new Promise<void>((r) => (timer = setTimeout(() => { if (itemsReading === mine) itemsReading = null; r() }, ITEMS_WAIT_MS)))
  await Promise.race([mine.done, late])
  clearTimeout(timer)
}

/** D-188: 팀장 화면이면 기본 6종을 화면 목록에서 뺀다(바뀔 때만 다시 만든다) */
export function setBuiltinServicesHidden(hidden: boolean): void {
  if (builtinsHidden === hidden) return
  builtinsHidden = hidden
  usedBuiltins.clear()
  rebuildServices()
}

export function builtinServicesHidden(): boolean {
  return builtinsHidden
}

/**
 * 지금 '진행 중' 으로 시작할 수 있는 업무 — 아직 시작 전인 칸만.
 * 계약 완료 창과 제안 '관심 있음' 뒤 이어 하기(D-984)가 같은 함수를 쓴다 — 팀장 화면은 기본 6종 대신 팀장이 상품표에서 고른 항목(D-188).
 *  - 'contract'(계약 완료 창 · 예전 그대로): 대표 화면은 기본 6종만.
 *  - 'work'(이어 하기): 업무 탭에 보이는 항목 그대로 — 대표가 직접 만든 항목도(제안 이름과 같은 항목을 대표 화면에서도 고를 수 있게).
 */
export function startableServices(services: Readonly<Record<string, { status?: string } | undefined>>, scope: 'contract' | 'work' = 'contract'): ServiceMeta[] {
  return (builtinsHidden || scope === 'work' ? SERVICES : BUILTIN_SERVICES).filter((s) => (services[s.key]?.status ?? 'not_started') === 'not_started')
}

/** 업무 칸에 적어 둔 것이 있나 — '해당 없음' 만 고른 칸은 적어 둔 것으로 보지 않는다 */
export function isServiceTouched(state: { status?: string; dueDate?: string; nextStep?: string; note?: string } | undefined): boolean {
  if (!state) return false
  const written = Boolean(state.dueDate?.trim() || state.nextStep?.trim() || state.note?.trim())
  return written || (state.status !== undefined && state.status !== 'not_started' && state.status !== 'not_applicable')
}

/** D-188: 숨긴 상태에서 업체들을 읽으면 — 기록이 있는 기본 항목은 다시 보이게 한다 */
export function noteBuiltinServiceUse(records: readonly { services?: Record<string, { status?: string; dueDate?: string; nextStep?: string; note?: string }> }[]): void {
  if (!builtinsHidden) return
  let changed = false
  for (const r of records) {
    for (const s of BUILTIN_SERVICES) {
      if (usedBuiltins.has(s.key) || !isServiceTouched(r.services?.[s.key])) continue
      usedBuiltins.add(s.key)
      changed = true
    }
  }
  if (changed) rebuildServices()
}

/** 작업공간이 바뀌면 '기록 있는 기본 항목' 을 새로 센다 */
export function clearBuiltinServiceUse(): void {
  if (usedBuiltins.size === 0) return
  usedBuiltins.clear()
  rebuildServices()
}

/** 업체 기록이 늘 지니는 업무 칸 — 화면에서 숨긴 기본 6종도 포함(저장 모양은 그대로) */
export function allServiceMetas(): ServiceMeta[] {
  const extra = BUILTIN_SERVICES.filter((b) => !SERVICES.some((s) => s.key === b.key))
  return [...SERVICES, ...extra]
}

const knownMeta = (key: ServiceKey): ServiceMeta | undefined =>
  SERVICES.find((s) => s.key === key) ?? BUILTIN_SERVICES.find((s) => s.key === key) ?? archivedMetas.find((s) => s.key === key)

export function serviceMeta(key: ServiceKey): ServiceMeta {
  const known = knownMeta(key)
  if (known) return known
  // D-1013 이름을 모르는 직접 만든 항목(다른 기기에서 방금 만든 것 등)을 목록 맨 앞 업무의 이름 · 서류로 읽지 않는다
  if (isCustomServiceKey(key)) return { key, label: '업무', shortLabel: '업무', description: '', requiredDocuments: [], recurring: false, order: 999, accent: 'neutral' }
  return SERVICES[0] ?? BUILTIN_SERVICES[0]
}

/**
 * D-1013 고객에게 가는 글(완료 안내 · 회신 부탁 · 보고서 · 수금 항목 이름)에 쓰는 업무 이름.
 * 직접 만든 항목은 적은 이름 그대로 — 칩에 쓰는 짧은 이름은 앞 글자만 자른 것이라 고객 글에 '경영 컨 일을 마무리했습니다' 처럼 나갔다.
 * 이름 칸에 같이 적은 우리끼리 메모('명의신탁 주식 회수 (세무사 연결 20%)')는 뗀다(D-1059 sayName).
 * 내려 둔 항목도 이름으로(예전에는 고객 보고서에 'custom_…' 열쇠가 그대로 나갔다). 모르면 ''.
 */
export function serviceCallName(key: ServiceKey): string {
  const m = knownMeta(key)
  return m ? (isCustomServiceKey(key) ? sayName(m.label) : m.shortLabel) : ''
}

/** 업무의 온전한 이름 — 모르면 '업무' */
export function serviceFullName(key: ServiceKey): string {
  return sayName(knownMeta(key)?.label) || '업무'
}

/* 업무 상태 표시 */
export const FUNDING_STATUS_LABEL: Record<FundingStatus, string> = {
  watching: '공고 확인 중',
  preparing: '서류 준비 중',
  submitted: '신청 접수',
  reviewing: '심사 중',
  selected: '선정',
  rejected: '탈락',
  given_up: '포기',
}

export const SERVICE_STATUS_LABEL: Record<ServiceStatus, string> = {
  not_started: '시작 전',
  in_progress: '진행 중',
  waiting_client: '고객 회신 대기',
  done: '완료',
  on_hold: '보류',
  not_applicable: '해당 없음',
}

/**
 * 저장된 상태를 현재 6단계로 옮긴다.
 * 예전 8단계 데이터를 고쳐 쓰지 않고, 읽을 때마다 여기서 변환한다.
 *
 * 예전에 '해당 없음' 으로 저장해 둔 값은 한동안 보류로 보여 주고 있었는데,
 * 이제 원래 뜻대로 되돌린다(저장된 글자는 처음부터 그대로였다).
 */
export function normalizeServiceStatus(value: unknown): ServiceStatus {
  switch (value) {
    case 'preparing':
    case 'submitted':
      return 'in_progress'
    case 'not_started':
    case 'in_progress':
    case 'waiting_client':
    case 'done':
    case 'on_hold':
    case 'not_applicable':
      return value
    default:
      return 'not_started'
  }
}

/** 선택 가능한 상태 (화면 드롭다운 순서) */
export const SERVICE_STATUS_ORDER: ServiceStatus[] = [
  'not_started',
  'in_progress',
  'waiting_client',
  'done',
  'on_hold',
  'not_applicable',
]

/**
 * 아직 끝나지 않았고 실제로 굴러가는 중인 상태.
 * 보류와 해당 없음은 제외한다 — 둘 다 "지금 챙길 일이 아니다" 라서 경고·챙길
 * 목록에 올리면 방해만 된다.
 */
export function isServiceOpen(status: ServiceStatus): boolean {
  return status !== 'done' && status !== 'on_hold' && status !== 'not_applicable'
}

/** 이 회사에는 아예 해당하지 않는 업무 — 진행률의 분모에서도 뺀다 */
export function isServiceNotApplicable(status: ServiceStatus): boolean {
  return status === 'not_applicable'
}

/** 이미 착수한 상태 (서류가 없으면 문제가 되는 시점) */
export function isServiceStarted(status: ServiceStatus): boolean {
  return status === 'in_progress' || status === 'waiting_client'
}

/* ------------------------------------------------------------------ */
/* 서류 10종                                                            */
/* ------------------------------------------------------------------ */

export interface DocumentMeta {
  key: DocumentKey
  label: string
  /**
   * 실무상 유효기간(개월). 기관이 "최근 발급본"을 요구하는 서류는 값이 있고,
   * 사실상 만료가 없는 서류는 null.
   */
  validMonths: number | null
  /** 파일 첨부가 필요한 서류인지 (아니면 값만 적어두는 항목) */
  needsFile: boolean
  /** 민감 정보라 취급에 주의가 필요한지 */
  sensitive: boolean
  hint: string
}

const ALL_DOCUMENT_METAS: DocumentMeta[] = [
  {
    key: 'businessRegistration',
    label: '사업자등록증',
    validMonths: null,
    needsFile: true,
    sensitive: false,
    hint: '업종 추가 등으로 내용이 바뀌면 새로 받아 두세요.',
  },
  {
    key: 'corporateRegistry',
    label: '법인등기부등본',
    validMonths: 3,
    needsFile: true,
    sensitive: false,
    hint: '대부분의 기관이 3개월 이내 발급본을 요구합니다.',
  },
  {
    key: 'representativeId',
    label: '대표자 신분증 사본',
    validMonths: null,
    needsFile: true,
    sensitive: true,
    hint: '주민등록번호 뒷자리는 가린 사본을 받아 두세요.',
  },
  {
    key: 'representativePhone',
    label: '대표자 휴대폰번호',
    validMonths: null,
    needsFile: false,
    sensitive: false,
    hint: '본인인증·서류 발급 때 계속 필요합니다.',
  },
  {
    key: 'businessNumber',
    label: '사업자등록번호',
    validMonths: null,
    needsFile: false,
    sensitive: false,
    hint: '000-00-00000 형식으로 적어 두세요.',
  },
  {
    key: 'corporateNumber',
    label: '법인번호',
    validMonths: null,
    needsFile: false,
    sensitive: false,
    hint: '법인등기부등본 상단에서 확인할 수 있습니다.',
  },
  {
    key: 'jointCertificate',
    label: '공동인증서 전달',
    validMonths: 12,
    needsFile: false,
    sensitive: true,
    hint: '비밀번호는 이 시스템에 저장하지 마세요. 보관 위치만 메모에 적습니다.',
  },
  {
    key: 'businessAddress',
    label: '사업장 주소',
    validMonths: null,
    needsFile: false,
    sensitive: false,
    hint: '등기부상 주소와 실제 사업장이 다르면 함께 적어 두세요.',
  },
  {
    key: 'smeCertificate',
    label: '중소기업 확인서',
    validMonths: 12,
    needsFile: true,
    sensitive: false,
    hint: '매년 갱신됩니다. 만료되면 벤처인증·정책자금 신청이 막힙니다.',
  },
  {
    key: 'healthInsurance',
    label: '대표자 건강보험 득실확인서',
    validMonths: 3,
    needsFile: true,
    sensitive: true,
    hint: '정책자금 신청 시 최근 발급본을 요구하는 경우가 많습니다.',
  },
  /*
   * 아래 셋은 도구함이 쓰는 서류다 (D-90).
   * 도구를 돌리려면 이 파일들이 있어야 하므로, 다른 서류와 같은 자리에서 '있다/없다' 를 관리한다.
   * 칸을 더하기만 한다 — 기존 서류는 그대로다.
   */
  {
    key: 'payrollRoster',
    label: '4대보험 가입자 명부',
    validMonths: 3,
    needsFile: true,
    sensitive: true,
    hint: '직원 수를 읽어 회사 정보에 채웁니다. 엑셀·PDF·CSV 모두 읽습니다. 주민등록번호는 생년월일·성별만 뽑고 원본은 저장하지 않습니다.',
  },
  {
    key: 'cretopReport',
    label: '크레탑 기업종합보고서',
    validMonths: 6,
    needsFile: true,
    sensitive: false,
    hint: 'PDF 를 올려 두면 회사 정보와 숫자를 읽어 채웁니다.',
  },
  {
    key: 'financialStatements',
    label: '최근 3개년 재무제표',
    validMonths: 12,
    needsFile: true,
    sensitive: false,
    hint: '매출·이익·부채를 읽어 회사 정보에 채웁니다. 표준재무제표증명 또는 결산보고서.',
  },
]

/**
 * D-129: 서류가 아니라 회사 기본 정보인 것 — 사업자등록번호 · 법인번호 · 사업장 주소.
 * 서류 목록 · 서류 수에서 뺀다. 예전에 '받음' 으로 적어 둔 기록은 지우지 않고 그대로 둔다(읽기만 가능).
 * 값은 회사 기본 정보(businessNumber · corporateNumber · businessAddress)가 유일한 자리다.
 */
// D-146: 대표자 휴대폰번호도 서류가 아니다 — 연락처는 개요(업체 정보)에 있다
export const COMPANY_INFO_DOCUMENT_KEYS: DocumentKey[] = ['businessNumber', 'corporateNumber', 'businessAddress', 'representativePhone']

/** 서류함에 보이는 기본 서류 */
export const DOCUMENTS: DocumentMeta[] = ALL_DOCUMENT_METAS.filter((d) => !COMPANY_INFO_DOCUMENT_KEYS.includes(d.key))

export const DOCUMENT_KEYS: DocumentKey[] = DOCUMENTS.map((d) => d.key)

export function documentMeta(key: DocumentKey): DocumentMeta {
  // 예전 칸(회사 정보)도 이름은 찾는다 — 옛 기록을 읽을 때
  return ALL_DOCUMENT_METAS.find((d) => d.key === key) ?? DOCUMENTS[0]
}

/** 이 서류를 필요로 하는 업무 목록 (서류함에서 "왜 필요한지" 표시) */
export function servicesNeeding(key: DocumentKey): ServiceMeta[] {
  return SERVICES.filter((s) => s.requiredDocuments.includes(key))
}

/* ------------------------------------------------------------------ */
/* 수금                                                                 */
/* ------------------------------------------------------------------ */

export const FEE_KIND_LABEL: Record<FeeKind, string> = {
  deposit: '계약금',
  interim: '중도금',
  success: '성공보수',
}

export const FEE_KIND_ORDER: FeeKind[] = ['deposit', 'interim', 'success']

/* ------------------------------------------------------------------ */
/* 임박 기준                                                            */
/* ------------------------------------------------------------------ */

/** 며칠 남으면 "임박"으로 볼지 */
export const DUE_SOON_DAYS = 7
/** 서류 만료 며칠 전부터 경고할지 */
export const DOC_EXPIRING_DAYS = 30
/** 고객 회신 대기가 며칠 넘으면 경고할지 */
/**
 * 이 기간 동안 아무 기록이 없으면 '한동안 조용함' 으로 본다.
 * 30일은 한 달에 한 번은 상태를 확인한다는 뜻 — 컨설팅 주기에 맞춘 값이다.
 */
export const QUIET_DAYS = 30

export const WAITING_TOO_LONG_DAYS = 7
