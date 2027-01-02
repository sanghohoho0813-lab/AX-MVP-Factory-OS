/**
 * 고객사 운영 관리 — 통합 데이터 모델.
 *
 * 컨설팅 표준 서비스(법인설립·업종추가·특허·벤처인증·AX 개발·정책자금)와
 * 그 과정에서 반복 사용되는 서류, 수금을 하나의 고객사 레코드로 관리한다.
 *
 * 보안 원칙:
 *  - 공동인증서 비밀번호 등 자격증명은 저장하지 않는다. "전달 여부"와
 *    "보관 위치 메모"만 기록한다.
 *  - 주민등록번호는 저장하지 않는다(신분증 사본 파일로만 관리).
 */

/* ------------------------------------------------------------------ */
/* 표준 업무 (서비스)                                                   */
/* ------------------------------------------------------------------ */

/**
 * 업무 식별자.
 *
 * 기본 6종은 아래 BUILTIN_SERVICE_KEYS 로 고정돼 있고, 대표가 직접 만든 항목은
 * 'custom_...' 키를 갖는다. 업체마다 하는 일이 조금씩 달라 목록을 코드에 박아 둘 수
 * 없으므로 문자열로 연다 — 대신 기본 6종은 상수로 참조해 오타를 막는다.
 */
export type ServiceKey = string

/** 코드가 이름으로 아는 기본 업무 6종 */
export const BUILTIN_SERVICE_KEYS = [
  'incorporation',  // 법인설립 (필요한 경우)
  'businessScope',  // 사업자등록증 업종추가 · 등기부 목적사항 추가
  'patent',         // 특허 출원
  'venture',        // 벤처인증 (혁신성장유형)
  'ax',             // AX 기획 및 개발
  'policyFund',     // 정책자금 · 정부지원금 (반복 신청)
] as const

export type BuiltinServiceKey = (typeof BUILTIN_SERVICE_KEYS)[number]

/** 대표가 직접 만든 항목인지 */
export function isCustomServiceKey(key: ServiceKey): boolean {
  return key.startsWith('custom_')
}

/**
 * 업무 진행 상태 — 6단계.
 *
 * 예전에는 8단계(서류 준비 중·접수 완료 포함)였다. 쓰다 보니 구분이 과해서
 * 줄였고, 이미 저장된 값은 읽을 때 normalizeServiceStatus 가 옮긴다.
 *   서류 준비 중·접수 완료 → 진행 중
 *
 * '해당 없음' 은 다시 살렸다. 보류로 합쳐 두었더니 "지금은 안 한다" 와
 * "이 회사에는 아예 없는 일" 이 한 칸에 섞였다. 특허가 없는 회사에 특허가
 * '보류' 로 떠 있으면 언젠가 해야 할 일처럼 읽힌다. 진행률 계산에서도 빠져야
 * 하므로 별도 상태여야 한다.
 */
export type ServiceStatus =
  | 'not_started'
  | 'in_progress'
  | 'waiting_client'
  | 'done'
  | 'on_hold'
  | 'not_applicable'

/** 지금은 쓰지 않지만 저장된 데이터에 남아 있을 수 있는 예전 상태 */
export type LegacyServiceStatus = 'preparing' | 'submitted'

export interface ServiceState {
  status: ServiceStatus
  /** 마감·목표일 (YYYY-MM-DD, 미정이면 '') */
  dueDate: string
  /** 다음에 할 일 한 줄 */
  nextStep: string
  note: string
  startedAt: string | null
  completedAt: string | null
  /** 고객 회신을 기다리기 시작한 시각 (장기 대기 감지용) */
  waitingSince: string | null
  /** D-1052 하는 순서 — 적어 두면 '다음에 할 일' 은 늘 아직 안 끝낸 첫 걸음(services/workSteps 한 곳). 없으면 예전처럼 한 줄 */
  steps?: WorkStep[]
  /** D-1126 계약할 때 잡은 마무리 날(제안서 · 계약 창에 적은 기간으로) — 목표일(dueDate)이 이보다 늦어지면 먼저 알린다. 없으면 말한 적 없음 */
  told?: string
}

export interface WorkStep {
  id: string
  text: string
  /** 끝낸 날(YYYY-MM-DD) — 없으면 아직 */
  doneOn?: string
  /** 언제까지(YYYY-MM-DD) — 적은 걸음만 */
  due?: string
}

/** 아무것도 안 한 업무 칸 — 읽기만(고칠 때는 clientOpsService.defaultService 로 새로 만든다) */
const EMPTY_SERVICE: Readonly<ServiceState> = Object.freeze({ status: 'not_started', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null })

/**
 * D-1013 업무 칸 읽기 — 업체를 읽은 뒤에 새 업무 항목이 생기면(계약 완료 창 · 업무 항목 추가 · 다른 기기) 그 업체 기록에는 아직 그 칸이 없다.
 * 화면이 항목 목록으로 칸을 훑을 때 그 순간 멈추지 않게, 없는 칸은 '시작 전' 으로 읽는다(저장하지 않는다).
 */
export function serviceStateOf(services: Readonly<Record<ServiceKey, ServiceState | undefined>>, key: ServiceKey): Readonly<ServiceState> {
  return services[key] ?? EMPTY_SERVICE
}

/* ------------------------------------------------------------------ */
/* 서류                                                                 */
/* ------------------------------------------------------------------ */

/**
 * 서류 키.
 *
 * 기본 10종은 코드가 이름으로 알고, 그 밖은 대표가 직접 만든다(D-82).
 * 업무 키(ServiceKey)와 같은 이유로 문자열로 연다 — 직접 만든 칸의 키를 미리 알 수 없다.
 */
export type DocumentKey = string

/** 코드가 이름으로 아는 기본 서류 10종 */
export const BUILTIN_DOCUMENT_KEYS = [
  'businessRegistration', // 사업자등록증
  'corporateRegistry', // 법인등기부등본
  'representativeId', // 대표자 신분증 사본
  'representativePhone', // 대표자 휴대폰번호
  'businessNumber', // 사업자등록번호
  'corporateNumber', // 법인번호
  'jointCertificate', // 공동인증서 전달
  'businessAddress', // 사업장 주소
  'smeCertificate', // 중소기업 확인서
  'healthInsurance', // 대표자 건강보험 득실확인서
  /* 도구함이 쓰는 서류 (D-90) */
  'payrollRoster', // 4대보험 가입자 명부 — 고용지원금 진단
  'cretopReport', // 크레탑 기업종합보고서 — 크레탑 분석
  'financialStatements', // 최근 3개년 재무제표 — 정책자금 진단
] as const

export type BuiltinDocumentKey = (typeof BUILTIN_DOCUMENT_KEYS)[number]

/** 대표가 직접 만든 서류 칸인지 */
export function isCustomDocumentKey(key: DocumentKey): boolean {
  return key.startsWith('customdoc_')
}

/**
 * 대표가 직접 만든 서류 칸 (업체마다 다르다).
 *
 * 기본 10종으로 안 되는 서류가 늘 있다 — 법인인감증명서·국세완납증명서·재무제표처럼
 * 기관이나 업종에 따라 달라진다. 칸을 만들면 기본 서류와 **똑같이** 받았는지·발급일·
 * 메모·파일 첨부를 쓴다. 상태는 `documents[key]` 에 함께 들어간다.
 */
export interface CustomDocument {
  id: string
  /** `customdoc_` 로 시작한다. 한 번 정해지면 바꾸지 않는다 — 상태와 파일이 이 키로 붙어 있다 */
  key: DocumentKey
  label: string
  /** 유효기간(개월). 없으면 null — 만료를 따지지 않는다 */
  validMonths: number | null
  /** 민감 정보라 취급에 주의가 필요한지 */
  sensitive: boolean
}

export interface DocumentState {
  /** 받았는지 여부 */
  received: boolean
  /** 발급일 (YYYY-MM-DD) — 유효기간 계산 기준. 없으면 '' */
  issuedAt: string
  /**
   * D-181: 서류에 찍힌 유효기간 끝(YYYY-MM-DD) — 인증서 · 확인서를 올리면 읽어 둔다.
   * 있으면 '발급일 + 유효 개월' 대신 이 날짜로 만료를 본다. 발급일을 손으로 고치면 지운다(새 서류일 수 있다).
   */
  validUntil?: string
  /** 첨부 파일명 (업로드한 경우) */
  fileName: string
  /** 첨부 파일 크기(byte). 예전에 올린 파일은 0 */
  fileSize: number
  /** Supabase Storage 경로 (업로드한 경우) */
  storagePath: string
  /**
   * D-204: 폴더째 올렸을 때 원래 폴더 경로('비원미래/정관 개정_260410'). 서류함 '폴더로 보기' 가 쓴다.
   * 파일 하나씩 올렸거나 이 칸이 생기기 전에 올린 파일은 없음('').
   */
  folderPath?: string
  /**
   * D-209: 이 파일을 올린 때(ISO). 폴더 보기 '올린 날' — updatedAt 은 메모 · 발급일만 고쳐도 바뀐다.
   * 이 칸이 생기기 전에 올린 파일은 없음(updatedAt 으로 대신 본다).
   */
  uploadedAt?: string
  /**
   * 보관 위치·비고 메모.
   * 공동인증서의 경우 "어디에 보관 중인지"만 적는다. 비밀번호는 적지 않는다.
   */
  note: string
  updatedAt: string | null
}

/* ------------------------------------------------------------------ */
/* 수금                                                                 */
/* ------------------------------------------------------------------ */

export type FeeKind = 'deposit' | 'interim' | 'success'

export interface FeeItem {
  id: string
  /** 어떤 업무의 대금인지 (전체 계약이면 null) */
  serviceKey: ServiceKey | null
  kind: FeeKind
  /** 표시용 이름 (예: "벤처인증 성공보수") */
  label: string
  /** 청구 금액(원). 미정이면 null */
  amount: number | null
  /**
   * 이 건에서 영업자에게 나갈 수수료(원). 없으면 null.
   * 청구액에서 이것을 뺀 것이 '진짜 내가 받는 돈' 이다 — 이익률은 저장하지 않고 매번 계산한다.
   */
  agentFee: number | null
  /** 그 수수료를 받아 갈 영업자 이름. 없으면 '' — 누구한테 얼마 나가는지 한 줄에 보이게 */
  agentName: string
  /** 영업자에게 수수료를 실제로 준 날 (YYYY-MM-DD). 아직이면 null — 고객이 입금한 뒤에야 줄 돈이 된다 */
  agentPaidAt: string | null
  /** 받기로 한 날 (YYYY-MM-DD, 미정이면 '') */
  dueDate: string
  /** 실제 입금 확인일 (YYYY-MM-DD). 미수금이면 null */
  receivedAt: string | null
  note: string
  /**
   * D-140: 언제 받는가 — 날짜가 아니라 조건으로 받는 돈(성공보수 · 잔금)이 많다.
   * 없거나 '' 이면 예전처럼 받기로 한 날(dueDate)만 본다 — 예전 기록은 뜻이 바뀌지 않는다.
   */
  conditionKind?: FeeConditionKind | ''
  /** 직접 조건('custom')의 글 — 예: 벤처인증 확인서 발급 시 */
  conditionText?: string
  /** 조건이 충족된 날 (사람이 '조건 충족됨' 을 누른 날). 아직이면 null · 없음 */
  conditionMetAt?: string | null
  /** D-1066 정책자금 조건은 이날(계약일)부터 들어온 돈만 센다 — 없으면 예전처럼 지금까지 들어온 돈 모두 */
  conditionFrom?: string
  /** D-1019 매달 받는 돈(자문료 · 기장료)의 묶음 열쇠 — 같은 묶음이면 같은 값. 없으면 한 번 받는 돈 */
  monthly?: string
  /** D-1029 세금계산서를 발행한 날(YYYY-MM-DD) · 'none' = 발행하지 않는 돈. 없으면 아직 */
  invoiceAt?: string
  /** D-1029 이 돈에 부가세가 들어 있는지(따로 excl · 포함 incl). 없으면 매출 · 비용 설정의 값 */
  invoiceVat?: 'excl' | 'incl'
  /** D-1039 일부만 받아 나눈 돈의 '나머지' 줄 — 원래 줄의 id(services/feeParts 가 묶어 읽는다) */
  partOf?: string
  /** D-1040 이 돈을 적은 때(ISO) — 이탈 · 되돌린 뒤 새로 적은 돈인지 가른다. 예전 기록에는 없다 */
  addedAt?: string
  /** D-1050 고객에게 돌려준 돈(환불) — 받은 돈일 때만 뜻이 있다(services/feeRefund 가 읽는다) */
  refunds?: FeeRefund[]
}

/** 돌려준 돈 한 번 */
export interface FeeRefund {
  id: string
  /** 돌려준 날(YYYY-MM-DD) */
  on: string
  amount: number
  /** 수정 세금계산서를 발행한 날 · 'none' = 발행하지 않는 돈. 없으면 아직 */
  invoiceAt?: string
}

/**
 * 받는 조건 (D-140).
 *  on_contract 계약 시 · date 정한 날 · funding_executed 정책자금 실행(입금) 후 · funding_50m / funding_100m 정책자금 5천만 · 1억 이상 조달 시 ·
 *  project_done 프로젝트 완료 시 · custom 직접 적은 조건
 */
export type FeeConditionKind = 'on_contract' | 'date' | 'funding_executed' | 'funding_50m' | 'funding_100m' | 'project_done' | 'custom'

export const FEE_CONDITION_ORDER: FeeConditionKind[] = ['on_contract', 'date', 'funding_executed', 'funding_50m', 'funding_100m', 'project_done', 'custom']

export const FEE_CONDITION_LABEL: Record<FeeConditionKind, string> = {
  on_contract: '계약 시',
  date: '정한 날짜에',
  funding_executed: '정책자금 실행 후',
  funding_50m: '정책자금 5천만원 이상 조달 시',
  funding_100m: '정책자금 1억원 이상 조달 시',
  project_done: '프로젝트 완료 시',
  custom: '직접 적은 조건',
}

/* ------------------------------------------------------------------ */
/* 정책자금 · 정부지원금 신청 건 (공고마다 반복)                        */
/* ------------------------------------------------------------------ */

export type FundingStatus =
  | 'watching' // 공고 확인 중
  | 'preparing' // 서류 준비 중
  | 'submitted' // 신청 접수
  | 'reviewing' // 심사 중
  | 'selected' // 선정
  | 'rejected' // 탈락
  | 'given_up' // 포기

/** D-1065 나눠 들어온 입금 한 번 */
export interface FundingDeposit {
  id: string
  /** 들어온 날(YYYY-MM-DD) */
  on: string
  /** 원 */
  amount: number
}

export interface FundingApplication {
  id: string
  /** 사업·공고명 */
  programName: string
  /** 주관 기관 */
  institution: string
  status: FundingStatus
  /** 신청 마감일 (YYYY-MM-DD) */
  applyDueDate: string
  /** 접수한 날 */
  submittedAt: string | null
  /** 결과 나온 날 */
  resultAt: string | null
  /** 신청 금액(원) */
  requestedAmount: number | null
  /** 확정 금액(원) */
  approvedAmount: number | null
  /**
   * D-140: 실제로 입금(실행)된 금액(원) — 선정 · 확정과 다르다. 사람이 확인하고 적은 것만.
   * 성공보수 조건(정책자금 N원 이상 조달 시)을 이 값으로만 판정한다. 없으면 null.
   */
  executedAmount?: number | null
  /** 실제로 입금된 날(나눠 들어왔으면 첫 입금일) */
  executedAt?: string | null
  /** D-1065 나눠 들어온 돈 — 두 번째 입금부터(executedAmount 는 모두 더한 돈 · 읽기는 grants/deposits 한 곳) */
  moreDeposits?: FundingDeposit[]
  note: string
  /** D-151: 지원사업 알림의 공고에서 '신청 준비' 로 만든 건 — 그 공고 · 마감 시각 · 낼 서류 */
  noticeId?: string
  noticeUrl?: string
  /** 마감 시각 'HH:MM' (공고에 있을 때만) */
  applyDueTime?: string
  /** 낼 서류 — 서류함에 있는 서류는 서류함을 보고, 신청서 · 사업계획서처럼 없는 것은 done 으로 챙긴다 */
  docs?: ApplyDoc[]
  /** D-152: 결과 발표 예정일(접수할 때 공고에서 보고 적는다) — 오늘 · 달력에 '결과 발표' 로 */
  resultDueDate?: string
  /** D-152: 선정 뒤 건 성공보수 수금 항목 — 두 번 걸지 않게 */
  successFeeId?: string
  /** D-153: 고객 화면에 올린 소식(접수 · 선정 · 탈락) — 두 번 올리지 않게 */
  newsPosted?: ('submitted' | 'selected' | 'rejected')[]
  /** D-641 떨어진 까닭(점수 · 자격 · 사업계획서 · 서류) — 우리 쪽 기록 · 고객 글에는 쓰지 않는다 */
  rejectReasons?: ('score' | 'eligibility' | 'plan' | 'docs')[]
  /** D-641 떨어진 까닭 한 줄 메모(평가 의견 등 · 200자 안) */
  rejectNote?: string
  /** D-641 다음 해 다시 도전할지 — 'skip' 이면 다시 올라와도 알리지 않는다(없으면 다시 도전으로 본다) */
  retryPlan?: 'retry' | 'skip'
  /** D-641 다시 도전 건 — 지난번 떨어진 건의 id(그 까닭 · '이번엔 이것부터' 를 보여 준다) */
  retryOf?: string
  /**
   * D-1080 정책자금 공고에서 만든 건 — 기관 · 자금 · 공고의 해. 지원사업이 아니라 융자라서 계약의 '정책자금 조건' 성공보수와 이어진다
   * (지원사업인지 가르는 것은 `isGrantApp` 한 곳).
   */
  fund?: { org: 'kosme' | 'semas'; key: string; year: number }
  /** D-1080 신청을 받기 시작하는 날(YYYY-MM-DD) */
  applyOpenDate?: string
  /** D-1098 선정 · 실행된 뒤 — 협약서 · 약정서를 보고 사람이 적은 날(읽기는 grants/afterAward 한 곳) */
  after?: FundingAfter
  createdAt: string
  updatedAt: string
}

/**
 * D-1098 선정된 뒤의 날짜 — 협약서(지원사업) · 대출 약정서(융자)에 적힌 날을 사람이 적는다. 프로그램이 지어내지 않는다.
 * 모두 없어도 된다(예전 기록에는 칸이 없다).
 */
export interface FundingAfter {
  /** 협약을 언제까지 맺나 */
  agreeBy?: string
  /** 협약을 맺은 날 */
  agreedOn?: string
  /** 회사가 내는 돈을 언제까지 넣나 */
  ownBy?: string
  /** 회사가 내는 돈을 넣은 날 */
  ownOn?: string
  /** 회사가 내는 돈이 없는 사업 */
  ownNone?: true
  /** 사업(협약) 기간이 끝나는 날 */
  endOn?: string
  /** 결과보고 · 정산을 언제까지 내나 */
  reportBy?: string
  /** 결과보고 · 정산까지 끝난 날 */
  closedOn?: string
  /** 융자 — 원금을 갚기 시작하는 날 */
  repayFrom?: string
  /** 갚는 돈인지 사람이 고른 것(손으로 적은 건은 이름만으로 모를 수 있다) */
  loan?: boolean
}

export interface ApplyDoc {
  label: string
  /** 서류함에 없는 서류(신청서 · 사업계획서 …)를 손으로 '준비됨' 표시 */
  done: boolean
}

/* ------------------------------------------------------------------ */
/* 고객사 레코드                                                        */
/* ------------------------------------------------------------------ */

/**
 * 저장되는 업체 상태 값. DB 의 check 제약이 이 네 가지만 받는다.
 * 화면에는 이 값을 그대로 보여 주지 않고 아래 계약 단계 3가지로 옮겨서 보여 준다.
 */
export type ClientOpsStatus = 'active' | 'waiting' | 'paused' | 'completed'

/**
 * 화면에 보이는 계약 단계 — 3단계.
 *
 * 예전에는 진행 중 · 고객 대기 · 일시 중지 · 종료 네 가지였는데, 앞의 셋은 업무별
 * 상태(진행 중·대기·보류)와 겹쳐 같은 말을 두 군데서 하고 있었다. 업체 수준에서
 * 정말 갈라야 하는 것은 "계약을 했는가" 하나다.
 *
 * 저장 값은 예전 네 가지를 그대로 쓴다 — DB 의 check 제약을 건드리지 않기 위해서다.
 * (제약을 바꾸려면 사람이 SQL 을 돌려야 하는데, 화면 문구 하나 때문에 그럴 이유가 없다.)
 *   계약 전   ↔ 'waiting'
 *   계약 중   ↔ 'active'   (D-139 까지 '계약 완료')
 *   계약 완료 ↔ 'completed' (D-139 까지 '계약 종료')
 *   'paused'(예전 일시 중지)는 읽을 때 계약 중으로 본다.
 */
export type ContractStage = 'pre' | 'signed' | 'closed'

export const CONTRACT_STAGE_ORDER: ContractStage[] = ['pre', 'signed', 'closed']

/**
 * D-157: 대표 요청 — 화면의 계약 상태는 '계약 전 · 계약 완료' 둘뿐. 계약 고객은 '계약 완료', 잠재고객은 '계약 전'.
 * (D-140 의 '계약 중' 을 '계약 완료' 로 부른다.) 예전에 '끝남'(completed)으로 둔 업체도 '계약 완료' 로 보이고,
 * 고르는 칸에는 둘만 있다 — 저장 값은 그대로(waiting · active · completed), 지우거나 바꾸지 않는다.
 */
export const CONTRACT_STAGE_LABEL: Record<ContractStage, string> = {
  pre: '계약 전',
  signed: '계약 완료',
  closed: '계약 완료',
}

/** D-157: 화면에서 고를 수 있는 계약 상태 — 둘 */
export const CONTRACT_STAGE_CHOICES: ContractStage[] = ['pre', 'signed']

/** 저장 값 → 화면 단계 */
/**
 * D-157: '도전해 볼 만함' 으로 고른 공고(아직 신청 준비 전) — 공고에서 만들었고 낼 서류 목록이 없는 '지켜보는 중' 건.
 * 대표 혼자 고른 것이라 고객 보고서 · 놓친 마감 경고 · 마감 놓친 신청 숫자에는 넣지 않는다. 마감 전까지 일정 · 오늘에만 뜬다.
 */
export function isGrantBookmark(a: Pick<FundingApplication, 'status' | 'noticeId' | 'docs'>): boolean {
  return a.status === 'watching' && !!a.noticeId && !a.docs
}

/**
 * 지원사업 공고로 만든 신청 건인가 — 아니면 정책자금(융자 · 보증 · 손으로 적은 건).
 * 지원금은 정책자금 조달이 아니어서(D-211) 성공보수 · 진행판 · 보고서가 둘을 따로 센다. D-1080 정책자금 건에도 낼 서류(docs)가 생겨 서류만으로는 가르지 못한다.
 */
export function isGrantApp(a: Pick<FundingApplication, 'noticeId' | 'docs' | 'fund'>): boolean {
  return !a.fund && (!!a.noticeId || !!a.docs)
}

export function contractStageOf(status: ClientOpsStatus): ContractStage {
  if (status === 'waiting') return 'pre'
  if (status === 'completed') return 'closed'
  return 'signed'
}

/** 화면 단계 → 저장 값 */
export function statusForStage(stage: ContractStage): ClientOpsStatus {
  if (stage === 'pre') return 'waiting'
  if (stage === 'closed') return 'completed'
  return 'active'
}

/* ------------------------------------------------------------------ */
/* 계약 — 언제 · 어떤 방식으로 · 얼마에                                   */
/* ------------------------------------------------------------------ */

/**
 * 계약 방식.
 *   cash      수수료를 현금으로 받는 계약
 *   insurance 보험 계약으로 갈음하는 계약 (월납보험료가 곧 보수)
 *   mixed     둘 다 — 일부는 현금, 일부는 보험
 */
export type ContractKind = 'cash' | 'insurance' | 'mixed'

export const CONTRACT_KIND_ORDER: ContractKind[] = ['cash', 'insurance', 'mixed']

export const CONTRACT_KIND_LABEL: Record<ContractKind, string> = {
  cash: '현금',
  insurance: '보험',
  mixed: '현금 + 보험',
}

export const CONTRACT_KIND_HINT: Record<ContractKind, string> = {
  cash: '수수료를 현금으로 받는 계약',
  insurance: '보험 계약으로 갈음하는 계약',
  mixed: '일부는 현금, 일부는 보험',
}

/**
 * 보험 계약 한 건.
 *
 * 여러 건일 수 있다 — 대표 개인 종신 + 법인 CEO플랜처럼 나뉘어 들어간다.
 * 계약자·피보험자 주민등록번호는 **넣지 않는다**(CLAUDE.md). 증권번호도 여기 두지 않는다.
 */
export interface InsurancePolicy {
  id: string
  /** 보험사 */
  insurer: string
  /** 상품명 */
  productName: string
  /** 월납보험료(원). 모르면 null */
  monthlyPremium: number | null
  /** 가입일 (YYYY-MM-DD) */
  startedAt: string
  /** 납입기간 — '10년납' · '전기납' 처럼 말이 붙으므로 글자로 둔다 */
  payTerm: string
  /** 계약자·피보험자 구분 같은 메모 */
  note: string
}

/** 계약 정보 — 없으면 전부 빈 값이다(계약 전 업체) */
export interface ContractInfo {
  /** 계약일 (YYYY-MM-DD) */
  signedAt: string
  /** 방식. 아직 안 정했으면 '' */
  kind: ContractKind | ''
  /** 현금 계약 금액(원). 미정이면 null */
  cashAmount: number | null
  /** 보험 계약들 */
  policies: InsurancePolicy[]
  /** 계약 조건 메모 */
  note: string
  /** D-684 계약 끝나는 날 (YYYY-MM-DD). 모르면 '' — 짐작해서 채우지 않는다 */
  endsAt?: string
  /** D-684 지금 계약 기간이 시작한 날 — 재계약하면 앞 계약이 끝난 다음 날. 처음 계약이면 '' (= 계약일) */
  termFrom?: string
  /** D-1028 계약 완료 창에서 가장 최근에 넣은 것 — 고객에게 보낼 '계약 첫 안내' 가 이번 계약 것만 말하게. 그 창을 거치지 않은 계약에는 없다 */
  start?: ContractStart
  /** D-1105 만들어 둔 재계약 제안 — 새 기간 · 새 금액. [재계약했어요] 가 이 금액으로 열리고, 재계약하면 지운다 */
  renewal?: RenewOffer
}

/** D-1105 재계약 제안서에 적은 것 */
export interface RenewOffer {
  /** 저장한 날 (YYYY-MM-DD) */
  at: string
  /** 새 계약이 시작하는 날 = 지금 계약이 끝난 다음 날. 지금 계약의 끝나는 날이 바뀌면 이 제안은 지난 것 */
  from: string
  end: string
  /** 매달 받는 돈의 새 금액(원) — 제안에 넣은 묶음마다 · 0 은 '금액 협의' */
  monthly: { id: string; name: string; amount: number }[]
  /** 한 번 받는 비용(원) — 못 정했으면 null('금액 협의') */
  once: { id: string; name: string; amount: number | null }[]
  /** 비용 조건 · 드릴 말씀 */
  terms: string
  words: string
  /** 종이에 넣은 글 — 함께한 일 · 앞으로 챙겨 드릴 일 */
  done: string[]
  next: string[]
}

/** D-1028 계약 완료 창 한 번에 넣은 받을 돈 · 시작한 업무 */
export interface ContractStart {
  id: string
  /** 창에서 저장한 날 (YYYY-MM-DD) */
  on: string
  /** 받을 돈 줄(FeeItem.id) */
  fees: string[]
  /** 매달 받는 돈의 묶음 열쇠(FeeItem.monthly) */
  monthly: string[]
  /** 시작한 업무 */
  works: ServiceKey[]
  /** 이미 계약한 업체의 추가 계약 */
  more?: true
  /** 이번에 쓴 제안서가 있다 — 그 '어디까지' · 부가세 조건을 같이 말해도 된다(지난 제안의 조건이 새 계약에 붙지 않게) */
  offer?: true
}

export function emptyContract(): ContractInfo {
  return { signedAt: '', kind: '', cashAmount: null, policies: [], note: '', endsAt: '', termFrom: '' }
}

/* ------------------------------------------------------------------ */
/* 회사 기본 정보 — 직접 만든 칸                                          */
/* ------------------------------------------------------------------ */

/** 회사 기본 정보의 묶음 — 화면에서 이 순서·이 제목으로 나눈다 */
export type ProfileGroupKey = 'identity' | 'people' | 'contact' | 'credential'

export const PROFILE_GROUP_KEYS: ProfileGroupKey[] = ['identity', 'people', 'contact', 'credential']

export function isProfileGroupKey(v: unknown): v is ProfileGroupKey {
  return typeof v === 'string' && (PROFILE_GROUP_KEYS as string[]).includes(v)
}

/**
 * 대표가 직접 만든 칸.
 *
 * 업종마다 챙겨야 하는 값이 다르다 — 어떤 업체는 공장 등록번호가, 어떤 업체는
 * 세무사 연락처가 매번 필요하다. 그때마다 개발을 기다리는 대신 그 자리에서 칸을 만든다.
 * 네 묶음(회사·사람·연락처·인증서) 중 어디에 둘지 고른다.
 *
 * 비밀번호·주민등록번호는 여기에도 적지 않는다(CLAUDE.md). 화면에 그렇게 적어 둔다.
 */
export interface CustomProfileField {
  id: string
  group: ProfileGroupKey
  /** 칸 이름 — 예: '공장 등록번호' */
  label: string
  /** 적어 둔 값 */
  value: string
  /** D-1104 서류에서 저절로 적은 글 — value 와 같으면 사람이 고치지 않은 줄(다음 서류로 고쳐 쓴다). 다르면 사람이 고친 줄 */
  auto?: string
  /** 그 글의 숫자가 나온 파일 이름 — 그 서류를 지우거나 다른 업체로 옮기면 이 줄도 같이 정리한다 */
  autoFrom?: string[]
}

/* ------------------------------------------------------------------ */
/* 메모                                                                 */
/* ------------------------------------------------------------------ */

export interface ClientNote {
  id: string
  text: string
  /** 위로 고정 */
  pinned: boolean
  createdAt: string
  updatedAt: string
}

/* ------------------------------------------------------------------ */
/* 활동 기록 (자동 축적)                                                */
/* ------------------------------------------------------------------ */

/**
 * 무엇이 바뀌었는지 자동으로 남기는 기록.
 * 사람이 직접 쓰는 메모(ClientNote)와 달리, 화면에서 상태를 바꾸는 순간
 * 시스템이 알아서 한 줄씩 붙인다. "이 업체 어디까지 했더라"를 카톡·기억이 아니라
 * 여기서 확인하게 하는 것이 목적이다.
 */
export type ActivityKind =
  | 'service_status' // 업무 단계 변경
  | 'service_due' // 업무 마감일 설정·변경
  | 'document' // 서류 수령·해제·파일 첨부
  | 'fee_added' // 수금 항목 추가
  | 'fee_received' // 입금 확인
  | 'funding_added' // 지원사업 신청 건 추가
  | 'funding_status' // 지원사업 상태 변경
  | 'profile' // 기업 기본 정보 변경
  | 'contract' // 계약 정보 변경 (계약일·방식·금액·보험)
  | 'archive' // 보관·보관 해제
  | 'tool' // 도구함 결과를 붙임 (창업감면 판정 · 크레탑 분석 · 정책자금 진단 …)
  | 'sales' // 영업 단계 변경 · 영업 정보 수정 (D-114)
  | 'care' // 계약 고객 안부 연락 (D-155)
  | 'notice' // 고객에게 보낸 안내 — 약속 · 서류 · 받을 돈 (D-653)
  | 'appt' // 약속(미팅 · 방문 · 통화)을 했다고 적음 (D-1007)

/**
 * 도구함 결과 한 건 (D-88).
 *
 * 도구(창업감면 판정기·크레탑 분석기·정책자금 진단 …)에서 나온 판정을 업체 기록에 붙여 둔다.
 * `summary` 는 고객에게 보여 줘도 되는 글(도구가 그렇게 만든 것만), `data` 는 다시 열어 볼 입력값.
 * 내부 메모·수수료·업무 일기는 여기 들어오지 않는다 — 고객 플랫폼 발행은 `summary` 만 나간다.
 */
/**
 * 도구가 계산해 낸 기한 한 줄 (D-89).
 *
 * 고용지원금 회차 신청일, 연구소 사후관리 기한처럼 "언제까지" 가 결과의 핵심인 것들이 있다.
 * 결과에 함께 붙여 두면 달력·오늘 화면이 업무 마감·수금과 나란히 보여 준다.
 * 도구가 만든 것이므로 사람이 고치지 않는다 — 다시 판정하면 새 결과에 새 기한이 붙는다.
 */
export interface ToolDeadline {
  /** YYYY-MM-DD */
  date: string
  /** 달력에 보일 한 줄 (예: "1회차 신청 (2026-04-01 ~ 2026-04-30)") */
  title: string
  /** 한 줄 더 — 없으면 빈 글자 */
  note: string
  /** D-134: 사람이 결과를 보고 건 할 일 — 도구를 다시 돌려 기한을 새로 심어도 지우지 않는다 */
  todo?: true
  /** D-138: 지나면 신청할 수 없는 기한(예: 청년도약 참여신청 — 입사 후 3개월) — 7일 안이면 오늘 화면 '놓치면 끝나는 기한' 에 */
  hard?: true
  /** D-236: 이미 한 일(홍보 글 '올렸어요') — 지나도 오늘 화면 '늦음' · 다가오는 일에 뜨지 않는다 */
  done?: true
}

export interface ToolResult {
  id: string
  /** toolRegistry 의 key (startup-tax · cretop · policy-funding …) */
  toolKey: string
  /** 화면에 보일 이름 (예: "창업감면 판정") */
  title: string
  /** 도구가 정한 판정 키 (good/caution … 도구마다 다름). 없으면 null */
  verdict: string | null
  /** 판정을 사람 말로 (예: "🟢 감면 가능성 높음") */
  verdictLabel: string
  /** 고객에게도 보여 줄 수 있는 요약 글 */
  summary: string
  /** 다시 열어 볼 입력값·결과 (도구마다 모양이 다르다) */
  data: unknown
  /** 도구가 계산한 기한들 — 달력·오늘 화면에 그대로 뜬다 (D-89). 없으면 빈 배열 */
  deadlines: ToolDeadline[]
  createdAt: string
  /** 고객 플랫폼에 발행했으면 그 update id */
  publishedUpdateId: string | null
  /** D-134: 이 결과를 만든 화면(주소) — 업체 상세에서 '만든 화면 다시 열기'. 모르면 없음 */
  openPath?: string
}

export interface ActivityEntry {
  id: string
  kind: ActivityKind
  /** 화면에 그대로 보여줄 한 줄 (예: "벤처인증 · 준비 중 → 접수 완료") */
  text: string
  /** 관련 업무 (있을 때만) */
  serviceKey: ServiceKey | null
  /** 발생 시각 */
  at: string
  /** D-1051 [보냈어요] 로 적힌 줄 — 잘못 눌렀을 때 이 한 번만 거꾸로 돌릴 수 있게 그때 바꾼 것 */
  sent?: SentTrace
}

export interface SentTrace {
  /** 보낸 것으로 적은 날 (YYYY-MM-DD) */
  on: string
  /** 보낸 기록 열쇠 → 그 전 값(없었으면 '') */
  notices?: [string, string][]
  /** 다시 부탁한 것으로 적은 서류 요청 → 그 전 '다시 부탁한 날' */
  resent?: [string, string][]
  /** 이 안내로 끝낸 서류 요청 */
  closed?: string[]
  /** 이 안내로 끝난 다음 약속 */
  next?: { text: string; date: string }
  /** 이 안내로 끝낸 할 일(업무 일기 id) */
  todos?: string[]
}

/* ------------------------------------------------------------------ */
/* 영업 (D-114) — 계약 전 고객도 고객 관리 한 장부에                      */
/* ------------------------------------------------------------------ */

/**
 * 영업 단계 — 기업컨설팅 OS(영업 도구 모음)의 '핵심 6단계 + 보류' 를 그대로 옮기고 '이탈' 을 따로 뺐다.
 *   lead 잠재 고객 → m1sched 1차 미팅 예정 → m1done 1차 미팅 완료 → m2 2차 미팅(제안·견적) → closing 3차 클로징 → contracted 계약 완료
 *   hold 보류·장기관리 · lost 이탈
 * 계약 단계(pre/signed/closed)와는 따로 둔다 — 영업은 '어디까지 왔나', 계약 단계는 '계약을 했나'.
 * contracted 로 옮기면 계약 단계도 '계약 완료' 가 된다(salesPipeline.withSalesStage).
 */
export type SalesStage = 'lead' | 'm1sched' | 'm1done' | 'm2' | 'closing' | 'contracted' | 'hold' | 'lost'

export const SALES_STAGE_ORDER: SalesStage[] = ['lead', 'm1sched', 'm1done', 'm2', 'closing', 'contracted', 'hold', 'lost']

/** 보드의 흐름 칸(보류·이탈 제외) */
export const SALES_FLOW_STAGES: SalesStage[] = ['lead', 'm1sched', 'm1done', 'm2', 'closing', 'contracted']

export const SALES_STAGE_LABEL: Record<SalesStage, string> = {
  lead: '잠재 고객',
  m1sched: '1차 미팅 예정',
  m1done: '1차 미팅 완료',
  m2: '2차 미팅',
  closing: '3차 클로징',
  contracted: '계약 완료',
  hold: '보류·장기관리',
  lost: '이탈',
}

export const SALES_STAGE_HINT: Record<SalesStage, string> = {
  lead: '발굴 · 첫 연락',
  m1sched: '일정 조율 · 확정',
  m1done: '자료 요청 · 수령 · 제안 준비',
  m2: '제안서 · 견적 전달, 2차 진행',
  closing: '조건 조율 · 의사결정 · 청약 준비',
  contracted: '계약 완료 · 관리 시작',
  hold: '지금은 아님 — 다시 연락할 때까지',
  lost: '진행하지 않기로 함',
}

export function isSalesStage(v: unknown): v is SalesStage {
  return typeof v === 'string' && (SALES_STAGE_ORDER as string[]).includes(v)
}

export interface SalesStageEvent {
  at: string
  from: SalesStage | null
  to: SalesStage
}

export interface SalesInfo {
  stage: SalesStage
  /** 유입 경로 (소개 · 홈페이지 상담신청 · 전화 …) */
  source: string
  /** 소개한 사람 */
  referrer: string
  /** D-1023 소개 주소로 들어온 신청 — 소개한 고객의 7자리 표시(lib/referTag). 이름은 볼 때마다 업체 기록에서 찾는다 */
  referCode?: string
  /** D-1023 신청한 분이 신청 화면에 직접 적은 '소개해 주신 분' — 소개한 사람 칸이 이 글 그대로일 때만(내가 고쳐 적으면 없어진다) */
  referSaid?: string
  /** D-1023 두 기록을 모았을 때 — 소개로 들어온 신청이 온 때 · 그 신청의 7자리(고맙다는 인사를 한 번만) */
  referIn?: { at: string; lead: string }
  /** D-1047 어느 글의 상담 신청 주소로 왔는지 7자리(lib/postTag) — 글 제목은 볼 때마다 글 보관함에서 찾는다 */
  postCode?: string
  /** D-1116 상담 신청 화면에서 눌러서 답한 것(무엇이 궁금한지 · 어떤 회사인지 · 언제 전화가 좋은지) — 회사 정보 칸에 옮겨 적지 않는다 */
  asked?: import('../lib/askPicks').AskPicks
  /** D-1118 이탈 · 보류로 옮길 때 남긴 까닭(가장 최근 것 하나) — 다시 진행해도 지우지 않는다 · 내 화면에만 */
  stopWhy?: import('../services/stopWhy').StopNote
  /** 관심사 (절세 · 가업승계 · 가지급금 …) */
  interests: string[]
  /** 대표의 고민 한 줄 */
  concern: string
  /** 예상 수임료(원) — 모르면 null */
  expectedFee: number | null
  /** 단계 이력 (최신이 끝) */
  history: SalesStageEvent[]
  /** 마지막으로 단계를 옮긴 시각 */
  movedAt: string
  /** 기업컨설팅 OS(영업 도구 모음)에서 옮겨 온 원래 기록 — 미팅 대본 · 점수 등 다음 단계에서 쓴다 */
  imported?: Record<string, unknown>
  /**
   * D-167: 크레탑 없이 1차 미팅 준비에서 바로 고른 제안 항목(컨설팅 전략 26 이름).
   * 크레탑을 쓰지 않는 경험 많은 컨설턴트가 '오늘 무슨 얘기를 할지' 만 골라 간다 — 2 · 3차 준비가 이걸 이어서 쓴다.
   */
  picks?: string[]
  /** 대표 나이 — 리드 점수 · 승계 질문에 쓴다 (D-114 2단계) */
  ceoAge?: number | null
  /** 매출(백만원) — 원본 단위 그대로 */
  revenueM?: number | null
  /** D-141: 지원사업 찾기(공개 화면)에서 가망고객이 고른 조건 — 링크 뒤 값 그대로(업력 · 직원 · 매출 구간) */
  grantQuery?: string
  /** 고객 체크 17가지(가지급금 있음 · 자녀 근무 …) — 켜진 것만 */
  flags?: Record<string, boolean>
  /** 상담 메모 (자유 글) */
  memo?: string
  /** D-171: 클로징이 몇 차 미팅인지(3 · 4 · 5) — 없으면 3차. 단계는 그대로 'closing' 하나다 */
  closingRound?: number
  /** 미팅 기록 — 최신이 앞 */
  meetings?: SalesMeetingNote[]
  /** 제안 (D-114 3단계) — 고른 상품 · 합계 · 상태 · 월납 */
  proposal?: SalesProposal
  /** 지난 제안 (D-122) — 계약한 제안을 새 제안(추가 계약)이 덮을 때 여기로 옮긴다. 최신이 앞, 10건까지 */
  pastProposals?: SalesProposal[]
  /** 계약 준비 체크 10 · 필수 서류 14 중 챙긴 것 (이름) */
  contractPrep?: string[]
  /**
   * 계약 경로 (D-119) — 무엇으로 계약할 것 같은가. 영업 흐름에서 몇 차에 계약하는지가 달라진다.
   * cash 현금(1차 뒤 전화 · 2차) · insurance 법인보험(3·4차) · total 종합 컨설팅 · step 단계별(현금 먼저 → 종합)
   */
  path?: SalesPath
}

export type SalesPath = 'cash' | 'insurance' | 'total' | 'step'
export const SALES_PATH_ORDER: SalesPath[] = ['cash', 'insurance', 'total', 'step']
export function isSalesPath(v: unknown): v is SalesPath {
  return typeof v === 'string' && (SALES_PATH_ORDER as string[]).includes(v)
}

/** 제안 한 건 (D-114 3단계) — 원본 영업 도구의 제안 상태 · 월납 제안을 그대로 */
export interface SalesProposal {
  /** 고른 상품 이름 */
  packages: string[]
  /** 합계 수임료(만원, 상품표 가격 기준) */
  feeManwon: number
  /** 제안 상태 — 제안 전 · 제안서 작성 · 제안 완료 · 견적 전달 · 검토 중 · 조건 조율 · 계약 예정 · 계약 완료 · 보류 */
  status: string
  /** 마지막으로 저장한 날 (YYYY-MM-DD) */
  at: string
  /** 월납 보험료 제안 — 만원 · 개월 · 환급률(%) · 직전년도 당기순이익(만원) */
  monthly?: { premium: number; months: number; rate: number; netIncome: number | null } | null
  /** D-1012 제안서 한 장(상품표를 쓰지 않는 계정) — 컨설턴트가 직접 적은 항목. packages · feeManwon 은 여기서 나온 이름 · 합계 */
  lines?: SalesOfferLine[]
  /** 비용 조건 한 줄(부가세 · 나눠 받기 …) */
  terms?: string
  /** 제안서에 넣은 '말씀하신 것' */
  heard?: string[]
  /** D-1058 제안서에 넣은 다른 고객의 후기 — '업체 id/후기 id'(글 · 허락은 볼 때마다 그 업체 기록에서 읽는다) */
  voices?: string[]
  /** D-1099 제안서에 넣은 '함께한 결과' — 열쇠만(숫자는 볼 때마다 지금 기록에서 다시 센다) */
  results?: string[]
  /** D-1113 제안서에 넣은 '앞으로 1년' — 고객이 받은 그대로(날 · 글). 계약하면 일정 · 월간 알림이 읽는다 */
  year?: OfferYearRow[]
  /** D-1113 위 '앞으로 1년' 을 챙겨 드리기로 계약한 날(매달 받는 일을 그대로 계약했을 때만) — 없으면 약속이 아니다 */
  yearFrom?: string
  /** D-1113 그 약속이 걸린 매달 받는 돈의 묶음 — 그 돈을 그만 받으면 약속도 끝난다 */
  yearOn?: string[]
}

/** D-1113 '앞으로 1년' 한 줄 */
export interface OfferYearRow {
  /** 1년 일정표의 열쇠 또는 'rh:news' */
  key: string
  /** YYYY-MM-DD · YYYY-MM · '매달' */
  on: string
  /** 날 이름 그대로 */
  text: string
  /** 챙겨 드릴 일로 읽히는 글(없으면 careWord 로) */
  care?: string
}

/** D-1012 제안서 한 장의 항목 하나 — 이름 · 어디까지 해 드리는지 · 금액(만원, 정하지 않았으면 null) */
export interface SalesOfferLine {
  name: string
  scope: string
  fee: number | null
  /** D-1019 매달 받는 비용(자문료 · 기장료) — fee 는 한 달 금액 */
  monthly?: true
  /** D-1122 매달이 아니라 석 달 · 반년 · 한 해에 한 번 받으면 그 간격(달) — monthly 와 같이 적힌다 · fee 는 한 번에 받는 금액 */
  every?: 3 | 6 | 12
  /** D-1126 걸리는 기간(적은 그대로 — '약 6주') — 계약하면 그 업무의 목표일이 된다. 없으면 말하지 않는다 */
  span?: string
  /** D-1119 '원하시면 더 해 드릴 일' — 합계 · 제안 이름에 넣지 않는다. 고객이 하겠다고 하면 계약 완료 창에서 켠다 */
  opt?: true
}

/** 미팅 한 번의 기록 — 적은 메모와 규칙 분석 결과 (D-114 2단계) */
export interface SalesMeetingNote {
  id: string
  at: string
  /** 몇 차 미팅 */
  round: 1 | 2 | 3
  /** D-171: 클로징 미팅이 실제로 몇 차였는지(4 · 5차) — round 3 일 때만, 없으면 3차 */
  roundNo?: number
  /** D-1134 약속 결과 창에서 닫은 약속이면 그 이름 — 누구와의 만남인지 보고 드릴 글을 낸다(미팅 준비 화면에서 적은 것에는 없다) */
  name?: string
  text: string
  /** 반응 추정 · 언급된 주제 · 망설임 · 다음 자료 */
  reaction: string
  issues: string[]
  hesitant: string[]
  nextDocs: string[]
}

export function emptySales(stage: SalesStage = 'lead', at: string = new Date().toISOString()): SalesInfo {
  return { stage, source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [{ at, from: null, to: stage }], movedAt: at }
}

/* ------------------------------------------------------------------ */
/* 사실 창고 (D-128) — 고객 정보는 하나, 모듈은 그것을 다시 쓴다          */
/* ------------------------------------------------------------------ */

/**
 * 사실 하나의 상태.
 *  - confirmed  자료로 확인했거나 대표가 '맞음' 을 눌렀다
 *  - entered    대표가 적었다(자료로 확인하지는 않았다) — 쓰지만 제출 전에는 확인
 *  - estimated  예상값(상담 메모 등) — 참고로만
 * 자료에서 읽기만 하고 아직 확인하지 않은 값은 여기 오지 않는다 — `factInbox`(확인 필요)에 있다.
 */
export type FactStatus = 'confirmed' | 'entered' | 'estimated'

/** 어디서 왔나 */
export type FactSource =
  | 'manual' // 직접 적음
  | 'businessRegistration' // 사업자등록증
  | 'corporateRegistry' // 법인등기부등본
  | 'cretop' // 크레탑 기업종합보고서
  | 'financialStatements' // 재무제표
  | 'payrollRoster' // 4대보험 가입자 명부
  | 'meeting' // 상담 · 미팅 메모
  | 'certificate' // 인증서 · 확인서 · 인정서 (D-129)
  | 'vatCertificate' // 부가세 과세표준증명 · 면세 수입금액증명 (D-311)
  | 'workRules' // 취업규칙 — 정년 · 계속고용 (D-339)
  | 'incomeCertificate' // 소득금액증명(종합소득세 신고자용) — 개인사업자 수입금액 · 사업소득금액 (D-373)
  | 'taxReturn' // 세무조정계산서 · 법인세 · 종합소득세 신고서 — 그해 받은 세액공제 · 감면 (D-378)
  | 'creditReport' // 대표 신용점수 조회서(NICE · KCB) — 정책자금 대표 신용 (D-381)
  | 'articles' // 정관 — 이사 임기 (D-382)
  | 'idCard' // 대표 신분증 사본 — 대표 생년월일 · 이름(주민등록번호는 남기지 않음) (D-389)
  | 'withholding' // 원천징수이행상황신고서 — 그달 근로자 수 · 총지급액 (D-391)
  | 'vatReturn' // 부가가치세 신고서 — 그 신고 기간의 과세표준(매출) (D-395)
  | 'siteReport' // 면세사업자 사업장현황신고서 — 그해 수입금액(매출) (D-397)

export interface FactMeta {
  source: FactSource
  status: FactStatus
  /** 기준 시점 — 재무는 연도('2025'), 서류는 발급일. 없으면 '' */
  asOf: string
  /** 확인한 때 (확인 전이면 '') */
  confirmedAt: string
  updatedAt: string
  /** 다시 묻지 않을 자료 후보(틀렸다고 뺀 것) — 'cretop:<결과 id>' 같은 이름 */
  dismissed?: string[]
  /** D-492 사람이 직접 '맞아요' · 고친 값 — 서류에서 저절로 넣은 '확인됨' 과 가른다(중요 번호를 처음 한 번 묻는 기준) */
  byPerson?: boolean
  /** D-1108 그때까지 알던 가장 큰 수 · 바뀐 날 — 직원 수만(5명 · 10명을 처음 넘은 것을 알기 위해 · 줄었다 돌아온 것은 새로 넘은 것이 아니다) */
  was?: { value: string; on: string }
}

/** 자료에서 읽었지만 아직 확인하지 않은 값 — 확인하기 전에는 어떤 모듈도 쓰지 않는다 */
export interface FactCandidate {
  id: string
  /** 사실 이름 (services/clientFacts.ts 의 FACT_DEFS) */
  key: string
  value: string
  source: FactSource
  asOf: string
  /** 어느 자료에서 — 같은 자료를 다시 묻지 않게 */
  ref: string
  foundAt: string
  /**
   * D-129: 공통 사실이 아니라 회사 기본 정보의 칸(직접 만든 칸)으로 가는 후보 — key 는 'cf:<칸 이름>'.
   * 예: 인증서 묶음의 '연구개발전담부서' 칸. 같은 이름의 칸이 있으면 그 칸을 고치고, 없으면 만든다(중복 칸 없음).
   */
  label?: string
  group?: ProfileGroupKey
  /** D-144: 왜 바로 넣지 않고 확인을 묻는가 — '사진 글자라 확인 필요' · '지금 값과 다름' 등 */
  note?: string
  /** D-255: 사업자등록번호를 확실히 못 읽었을 때 고를 후보(국세청 검증 숫자가 맞는 것만) — 하나를 눌러야 들어간다 */
  choices?: string[]
}

/** D-1107 채용 · 정규직 전환 · 육아휴직 계획의 갈래 — 'hire' 는 누구를 뽑을지 아직 모르는 것 */
export type HirePlanKind = 'youth' | 'senior' | 'woman' | 'disabled' | 'hire' | 'convert' | 'leave'
/** D-1107 상담에서 들은 계획 하나 — 직원 이름은 적지 않는다(몇 명 · 언제만) */
export interface HirePlan {
  id: string
  kind: HirePlanKind
  /** 몇 명 — 모르면 null */
  count: number | null
  /** 언제 — 'YYYY-MM' 이나 'YYYY-MM-DD' · 아직 모르면 '' */
  when: string
  status: 'planned' | 'done' | 'off'
  /** 뽑은 날 · 바꾼 날 · 휴직을 시작한 날(status 'done') */
  doneOn?: string
  /** 참여신청을 냈다고 한 날 — 뽑은 뒤 기한을 챙기는 지원금만 */
  appliedOn?: string
  /** 들은 말로 '이미 뽑으셨다' 를 알게 된 날 — 뽑은 날을 적기 전까지 안내를 멈추고 바로 묻는다 */
  toldDoneOn?: string
  /** 계획이 달라졌을지 모르는 말을 들었다(또렷이 읽지 못함) — 사람이 그대로인지 보기 전에는 고객에게 안내하지 않는다. maybe 는 처음부터 계획인지 확실하지 않은 줄 */
  recheck?: { on: string; said: string; maybe?: true }
  /** 그때 들은 말(내부용 · 고객 글에 쓰지 않는다) */
  said?: string
  at: string
  updatedAt: string
}

/** D-1120 자격이 있는 사람의 일을 맡은 분 — 세무사 · 노무사 · 변리사 · 법무사 · 그 밖 */
export type ExpertRole = 'tax' | 'labor' | 'patent' | 'law' | 'etc'
/** D-1120 전문가에게 넘긴 일 하나 — 누구에게 · 무엇을 · 언제 · 들은 소식 */
export interface HandedWork {
  id: string
  role: ExpertRole
  /** 맡은 분 이름('김정훈') — 사무소 이름이어도 된다 */
  name: string
  phone?: string
  /** 무슨 일 */
  what: string
  /** 이어진 업무(있을 때만) — 끝나면 그 업무도 완료로 바꿀지 묻는다 */
  workKey?: ServiceKey
  /** 넘긴 날(YYYY-MM-DD) */
  on: string
  /** 언제까지 답을 받기로 했나 */
  due?: string
  /** 회사 정보를 전해도 된다고 대표님이 하신 날 — 없으면 이름을 가리고 물어본 것 */
  okOn?: string
  /** 어디까지 됐는지 여쭌 날들(최근 것이 뒤) */
  asked?: string[]
  /** 들은 소식(최근 것이 앞) — 내 화면에만 */
  news?: { id: string; on: string; text: string; /** 이 소식에서 답 받는 날을 새로 정했을 때 그 날 — 답이 온 것이 아니라 날을 잡은 소식 */ due?: string; /** 받기로 한 날 전에 온 답 — 어느 날의 답인지(사람이 눌렀을 때만) */ got?: string }[]
  status: 'open' | 'done' | 'off'
  doneOn?: string
  at: string
  updatedAt: string
}

/** D-1128 고객과 함께 정한 그해 목표 하나 — 매출 · 직원 수 · 인증 · 자금 · 그 밖 */
export type YearGoalKind = 'sales' | 'staff' | 'cert' | 'fund' | 'etc'
export interface YearGoal {
  id: string
  /** 어느 해 목표인가(2027) */
  year: number
  kind: YearGoalKind
  /** kind = etc 일 때의 글 · 나머지는 비어 있다(target 에서 만든다) */
  text: string
  /** 매출 · 자금 = 원 · 직원 = 명 */
  target?: number
  /** 정할 때의 숫자(매출 · 직원) */
  base?: number
  /** 그 숫자가 언제 것인가 — '2026년 결산' · '1월 5일' */
  baseOf?: string
  /** kind = cert — 어느 인증(grantMatch 의 열쇠) */
  cert?: string
  /** 그러려면 무엇을 할까 — 고객 종이에 그대로 실린다 */
  how?: string
  /** 들은 이야기(최근 것이 앞) — 내 화면에만 */
  checks?: { id: string; on: string; text: string }[]
  status: 'open' | 'done' | 'off'
  doneOn?: string
  at: string
  updatedAt: string
}

export interface ClientOpsRecord {
  id: string
  workspaceId: string | null
  companyName: string
  contactName: string
  contactPhone: string
  /** D-148: 예전 서류함 '대표자 휴대폰번호' 메모를 연락처로 한 번 옮겼다 — 그 뒤에 지운 연락처는 다시 채우지 않는다 */
  legacyPhoneMoved?: boolean
  contactEmail: string
  businessNumber: string
  corporateNumber: string
  businessAddress: string
  industry: string
  status: ClientOpsStatus
  /** 업체 전체 기준 다음 할 일 (업무별 nextStep과 별개) */
  nextAction: string
  nextActionDueDate: string
  notes: string
  /* 주기적으로 찾게 되는 기업 기본 정보 */
  /**
   * 대표자 이름. 담당자(contactName)와 다를 수 있다 — 대표는 김대표인데
   * 실무는 이과장이 하는 경우가 흔하다. 비어 있으면 화면에서 담당자 이름으로
   * 대신 보여 준다(예전 기록은 담당자 칸에 대표 이름을 넣어 두었다).
   */
  representativeName: string
  /** 대표자 생년월일 (YYYY-MM-DD) — 나이 자동 계산 */
  representativeBirth: string
  /**
   * D-129: 대표자 성별 — 대표가 **직접 고른 값만**('' 이면 모름 · 표시하지 않는다).
   * 이름으로 짐작하지 않고, 주민등록번호로 계산하지 않는다(주민등록번호는 저장하지 않는다).
   */
  representativeGender: '' | 'male' | 'female'
  /**
   * 상시근로자 수. 정책자금·벤처인증·중소기업확인서에서 거의 매번 묻는다.
   * 숫자만 넣지 않고 글자로 두는 이유: "5명(대표 포함)" 처럼 단서가 붙는다.
   */
  employeeCount: string
  /**
   * 주주·임원 구성. 지분율과 등기임원이 벤처인증·정책자금 심사에 들어간다.
   * 예: "대표 60% · 배우자 25% · 김이사 15% / 등기임원 2명"
   */
  shareholders: string
  /** 설립일·개업일 (YYYY-MM-DD) — 업력 자동 계산 */
  establishedAt: string
  /** 업태 */
  businessCategory: string
  /** 종목 — 대표 종목 하나만. 여러 개면 아래 businessItemsExtra 로 뺀다 */
  businessItem: string
  /**
   * 대표 종목을 뺀 나머지 종목 (' · ' 로 이음).
   * 사업자등록증에 종목이 일곱 줄씩 찍히는 회사가 있는데, 그것을 다 앞에 두면
   * 화면이 문단이 된다. 버리지는 않고 뒤로 뺀다.
   */
  businessItemsExtra: string
  /** 담당자 직급 */
  contactTitle: string
  /** 회사 대표번호 */
  companyPhone: string
  /** 홈페이지 */
  homepage: string

  services: Record<ServiceKey, ServiceState>
  documents: Record<DocumentKey, DocumentState>
  /** 계약 — 언제 · 어떤 방식으로 · 얼마에 (payload 에 함께 저장된다) */
  contract: ContractInfo
  /** 회사 기본 정보에 직접 만든 칸 (payload 에 함께 저장된다) */
  customFields: CustomProfileField[]
  /** 서류함에 직접 만든 칸 (payload 에 함께 저장된다) */
  customDocuments: CustomDocument[]
  fees: FeeItem[]
  notes_list: ClientNote[]
  fundingApplications: FundingApplication[]
  /** 도구함에서 붙인 결과들 — 최신이 앞 (D-88) */
  toolResults: ToolResult[]
  /** 영업 정보 (D-114). 영업 보드에 올린 적 없는 업체는 null */
  sales: SalesInfo | null
  /** 자동 활동 기록 — 최신순. 오래된 것은 잘라낸다. */
  activity: ActivityEntry[]
  /** D-128: 사실마다 출처 · 상태 (payload 에 함께 저장된다 — DB 변경 없음) */
  factMeta: Record<string, FactMeta>
  /** D-128: 업체 칸이 따로 없는 사실의 값(매출 · 영업이익 · 인증 …) — 이 업체의 유일한 자리 */
  factValues: Record<string, string>
  /** D-128: 자료에서 읽었지만 아직 확인하지 않은 값 */
  factInbox: FactCandidate[]
  /**
   * D-130: 주주명부(표) — 절세 설계 · 세금 계산기가 읽는다. 비어 있으면 위 `shareholders` 글에서 읽어 제안만 한다.
   * payload 에 함께 저장된다(DB 변경 없음).
   */
  shareholderRegister: ShareholderRow[]
  /** D-130: 절세 설계 현황(대표 급여 · 가지급금 · 잉여금 · 평가 재료 …) — 값은 글자 그대로. 뜻은 services/taxPlan.ts 가 정한다 */
  taxProfile: Record<string, string>
  /**
   * D-155: 계약 고객 돌봄 — 마지막 안부 연락일 · 이 날까지 돌봄 목록에서 빼기(YYYY-MM-DD).
   * payload 에 함께 저장된다(DB 변경 없음). 없으면 아직 돌봄 기록이 없는 것.
   */
  care?: { lastContactAt?: string; snoozeUntil?: string; /** D-1133 안부 · 재계약 글에서 이미 말씀드린 것 → 그날(services/careSay) — 같은 글을 두 번 보내지 않게 */ said?: Record<string, string> }
  /** D-158: 확인함에서 답한 것 — 결정 이름 → 맞아요(yes) · 아니에요(no) · 답한 시각. 다시 묻지 않는다(payload, DB 변경 없음) */
  decided?: Record<string, { a: 'yes' | 'no'; at: string }>
  /**
   * D-181: 고객 종류 — 컨설턴트 고객만 'consultant' 로 적는다. 없으면 지금까지처럼 중소기업 대표님 고객.
   * 나누고 보는 것은 대표(full) 화면만 — 팀장(Pilot) 화면에는 이 구분이 없다. payload 에 함께 저장된다(DB 변경 없음).
   */
  clientType?: 'consultant'
  /**
   * D-220: 임시등록 — 마케팅 도구(홈페이지 · 홍보 글)에서 가상 업체 · 컨설턴트로 만들어 보다가 고객 관리에 올린 기록.
   * 고객 관리 카드 · 업체 상세에 '임시등록' 이 붙는다. 표시를 지우면 보통 기록과 같다(payload, DB 변경 없음).
   */
  provisional?: ProvisionalMark
  /**
   * D-183: 서류 올리기 기록(최근 5번) — 무엇을 어느 칸에 넣었고 무엇을 바로 넣었나.
   * 예전에는 올린 직후 화면에만 보이고 새로고침하면 사라졌다. '확인할 것' 이 이 기록으로 '바로 넣은 값 — 맞나요?' 를 묻는다.
   * payload 에 함께 저장된다(DB 변경 없음). 파일 글자 · 주민등록번호는 남기지 않는다.
   */
  docUploads?: DocUploadLog[]
  /**
   * D-363 맞춤 진단서를 드린 기록(최근 5번) — 언제 · 어떻게(인쇄/카톡) · 그때 모듈 판정 · 요청한 자료.
   * 다음에 진단서를 열면 '지난번 드린 뒤 달라진 것' 을 이 기록과 견준다. payload 에 함께 저장된다(DB 변경 없음).
   */
  diagnosisGiven?: DiagnosisGiven[]
  /** D-512 고객에게 보낸 서류 요청(무엇을 · 언제) — 서류가 들어오면 그 줄이 저절로 받음 */
  docRequests?: DocRequest[]
  /**
   * D-653 고객에게 보낸 안내(약속 안내 'meet:날짜' · 받을 돈 'fee:항목id' → 보낸 날 YYYY-MM-DD) — 오늘 '보낼 안내' 에서 다시 띄우지 않게.
   * 서류 독촉은 여기 말고 그 요청의 resentAt. payload 에 함께 저장된다(DB 변경 없음).
   */
  notices?: Record<string, string>
  /**
   * D-656 열린 서류 올리기 링크의 사본(주소 20자리 · 열려 있는 마지막 날) — 다시 부탁 문구 · 요청 문구에 주소 한 줄을 붙인다.
   * 진짜 상태는 서버(0031). 링크를 만들거나 · 바꾸거나 · 닫을 때 같이 적는다(services/uploadHint). payload 에 함께 저장(DB 변경 없음).
   */
  /** D-1083 서류에 적힌 다른 이름 가운데 '이 업체 것이 맞아요' 한 것(가게 이름으로 적어 둔 업체의 법인 이름 등) — 다시 묻지 않는다 */
  docNames?: string[]
  uploadHint?: { slug: string; until: string; again?: Record<string, string> }
  /**
   * D-1043 다음 약속에 나설 때 — 회사 주소가 아닌 다른 곳에서 만나면 그 곳 · 달력에 넣는 화면을 연 때(services/goOut).
   * payload 에 함께 저장(DB 변경 없음). 약속 날이 바뀌면 만나는 곳은 다시 묻는다.
   */
  apptGo?: { date: string; place?: string; kind?: string; cal?: { date: string; text: string; at: string } }
  /**
   * D-680 사례 공개 허락 — 이 고객이 '공개 글에 회사 이름을 써도 된다' 고 한 날(YYYY-MM-DD). 없으면 허락 전(글 쓰기 화면이 이름을 짚는다).
   * 번호 · 전화 · 매출 · 금액은 허락과 상관없이 넣지 않는다(services/marketing/clientCase). payload 에 함께 저장(DB 변경 없음).
   */
  caseConsent?: { at: string }
  /** D-1058 고객이 보내 준 후기 — 최근 것이 앞(services/reviewShape · clientReviews). payload 에 함께 저장(DB 변경 없음) */
  reviews?: ClientReview[]
  /** D-1107 채용 · 정규직 전환 · 육아휴직 계획(services/hirePlan) — payload 에 함께 저장(DB 변경 없음) */
  hirePlans?: HirePlan[]
  /** D-1128 함께 정한 그해 목표(services/yearGoals) — payload 에 함께 저장(DB 변경 없음) */
  yearGoals?: YearGoal[]
  /** D-1120 전문가에게 넘긴 일(services/handed) — payload 에 함께 저장(DB 변경 없음) */
  handed?: HandedWork[]
  /** D-1117 결산을 견줄 업종 — 사람이 골라 둔 것(한국은행 기업경영분석의 업종 묶음 코드 'C25' · 'F41-42'). 없으면 등록증 글로 읽는다 */
  peerCode?: string
  /**
   * D-681 고객 화면(My MIRAE) 가입 안내를 보낸 날(YYYY-MM-DD) — 연결 전 '가입 안내함' 상태 · 3일 뒤 후속 업무.
   * 연결이 생기면 더 쓰지 않는다(기록은 남김). payload 에 함께 저장(DB 변경 없음).
   */
  portalInvite?: { at: string }
  /** 보관 처리 시각 (보관하면 목록·경고에서 빠진다) */
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

/** D-1058 후기를 어디까지 써도 되는지 — 회사 이름까지 · 이름은 가리고 · 아직(밖에 쓰지 않는다) */
export type ReviewUse = 'name' | 'hidden' | 'no'

/** D-1058 고객이 보내 준 후기 한 편 — 글은 받은 그대로, 밖에 쓰는 말은 그 안의 문장만 골라 쓴다(지어내지 않는다) */
export interface ClientReview {
  id: string
  /** 받은 날(YYYY-MM-DD) */
  at: string
  text: string
  use: ReviewUse
  /** 쓰지 않기로 한 문장(text 를 나눈 차례 — 0부터) */
  off?: number[]
  /** 이름을 가릴 때 빼기로 한 것 — 지역이 좁거나 드문 업종일 때 */
  hide?: ('region' | 'industry')[]
  /** 무슨 일을 하고 받은 후기인지 */
  work?: string
}

/** D-512 고객에게 부탁한 자료 한 줄 */
export interface DocRequestItem {
  /** 고객에게 보낸 이름('표준재무제표증명(최근 3년)' · '대표님 생년월일') */
  label: string
  /** 어디서 떼는지(문구의 '- …' 줄) — 다시 부탁할 때 같은 글 */
  where: string
  /** 부탁할 때 이미 받은 칸이 있었다(새 발급본 요청 등) — 그 뒤에 올라온 파일만 받음으로 센다 */
  had?: boolean
  /** 칸이 없는 줄을 사람이 [받았어요] 한 날 */
  doneAt?: string
  /** D-1131 더 부탁하지 않기로 한 날 — 'self' 는 내가 직접 떼기로 · 'skip' 은 이 서류 없이 진행 */
  offAt?: string
  off?: 'self' | 'skip'
}

/** D-512 요청 문구를 보낸 한 번 — 업체 기록에 남아 서류함 · 고객 관리 · 오늘 할 일이 같이 본다 */
export interface DocRequest {
  id: string
  /** 보낸 날(YYYY-MM-DD) */
  sentAt: string
  /** 보낸 시각(ISO) — 새 발급본은 이 뒤에 올라온 파일만 */
  sentAtIso: string
  /** 요청 문구 제목('정책자금 신청 서류 요청 문구') */
  title: string
  items: DocRequestItem[]
  /** [보냈어요] 로 만든 할 일(업무 일기) */
  todoId?: string
  /** 남은 것을 다시 부탁한 날 — 기다린 날은 이 날부터 */
  resentAt?: string
  /** D-1133 다시 부탁한 횟수 — 몇 번째인지에 따라 글이 달라지고, 네 번이 넘으면 글 대신 어떻게 할지 묻는다(없으면 resentAt 이 있을 때 1) */
  again?: number
  /** [요청 끝내기] 한 날 */
  closedAt?: string
  /** 고객이 주시기로 한 날(D-1009) — 있으면 기다린 날은 이 날부터 */
  dueOn?: string
  /** D-1134 그 날을 말씀하신 날 — 만난 뒤 글에 '언제까지' 를 같이 적는다 */
  dueSaidOn?: string
}

/** D-220: 임시등록 표시 — 언제 · 어디서(마케팅 도구) · 부탁한 동료(있으면) */
export interface ProvisionalMark {
  at: string
  from: 'marketing'
  requestedBy?: string
}

/** D-363 맞춤 진단서를 드린 한 번 */
export interface DiagnosisGiven {
  id: string
  /** 드린 시각(ISO) */
  at: string
  how: 'print' | 'kakao'
  /** 그때 모듈 판정(먼저 제안한 것은 pick) — tone 은 맞춤 추천 판정(good · maybe · need · done · no) */
  lines: { key: string; label: string; tone: string; pick: boolean }[]
  /** 그때 요청한 자료 이름 */
  requests: string[]
}

/** D-183: 서류 올리기 한 번의 기록 */
export interface DocUploadLog {
  id: string
  at: string
  files: number
  /** 파일마다 서류함 어느 칸에 넣었나 */
  placed: { fileName: string; label: string; other: boolean; numbered: boolean; same?: boolean; /** 넣은 칸 */ key?: string }[]
  /** 바로 넣은 회사 정보(값은 저장한 그대로 — '아니요' 를 누르면 이 값일 때만 되돌린다) */
  entered: { key: string; label: string; display: string; value?: string; fileName: string; /** D-1083 바꾸기 전 값 — 잘못 온 서류를 옮길 때 되돌린다 */ was?: { value: string; source?: FactSource; status?: FactStatus; asOf?: string } }[]
  /** 확인을 물은 정보(까닭) */
  flagged: { key: string; label: string; display: string; fileName: string; note: string }[]
  cretop?: { fileName: string; filled: string[] }
  roster?: { fileName: string; employees: number; active: number; candidates: number; youthDeadlines: number }
  warnings: string[]
  /** D-212: 이번에 못 올린 파일(이름 · 까닭) — 창을 닫아도 맞춤 추천에 남아 '다시 올리기' 를 잊지 않게 */
  failed?: { fileName: string; reason: string }[]
}

/** D-130: 주주와 대표의 관계 — 증여공제 · 상속 · 특수관계 판단에 쓴다 */
export type ShareholderRelation = 'ceo' | 'spouse' | 'child' | 'minor_child' | 'parent' | 'executive' | 'relative' | 'corp' | 'other'

export interface ShareholderRow {
  id: string
  name: string
  relation: ShareholderRelation
  /** 보유 주식 수 */
  shares: number
  /** 1주당 취득가(원). 모르면 0 — 계산에서는 액면가로 본다고 밝힌다 */
  acquirePrice: number
}

export interface CreateClientOpsInput {
  companyName: string
  contactName?: string
  contactPhone?: string
  businessNumber?: string
  industry?: string
  /** D-591 여러 업체 등록(엑셀 목록)에서 같이 넣는 이메일 · 주소 */
  contactEmail?: string
  businessAddress?: string
  /** 기본 'active'(계약함). 잠재고객은 'waiting'(계약 전) — D-114 */
  status?: ClientOpsStatus
  /** 영업 칸 — 잠재고객으로 만들 때 (D-114) */
  sales?: SalesInfo | null
  /** D-181: 컨설턴트 고객으로 만들 때 */
  clientType?: 'consultant'
}

/* ------------------------------------------------------------------ */
/* 경고 (마감·누락)                                                     */
/* ------------------------------------------------------------------ */

export type AlertSeverity = 'critical' | 'warning' | 'info'

export type AlertKind =
  | 'task_overdue' // 업무 마감 지남
  | 'task_due_soon' // 업무 마감 임박
  | 'doc_expired' // 서류 유효기간 지남
  | 'doc_expiring' // 서류 유효기간 임박
  | 'payment_overdue' // 받기로 한 날이 지난 미수금
  | 'payment_due_soon' // 수금 예정일 임박
  | 'waiting_too_long' // 고객 회신 장기 대기
  | 'no_next_step' // 진행 중인데 다음 할 일이 비어 있음
  | 'funding_due_soon' // 정책자금 신청 마감 임박
  | 'funding_overdue' // 정책자금 신청 마감 지남
  | 'client_quiet' // 오랫동안 아무 기록이 없는 업체

export interface OpsAlert {
  id: string
  clientId: string
  clientName: string
  kind: AlertKind
  severity: AlertSeverity
  /** 한 줄 제목 (무엇을 해야 하는지) */
  title: string
  /** 부연 설명 */
  detail: string
  /** 관련 업무 (없으면 null) */
  serviceKey: ServiceKey | null
  /** 기준 날짜 (YYYY-MM-DD, 없으면 '') */
  dueDate: string
  /** 남은 일수 (음수면 지남). 날짜 없으면 null */
  daysLeft: number | null
}
