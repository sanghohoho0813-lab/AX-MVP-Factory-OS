/**
 * 고객 사실 창고 (D-128) — One Client → One Fact Base → Many Modules.
 *
 * 고객 자료와 회사 정보는 **한 번** 넣고, 모든 전문 모듈이 같은 값을 다시 쓴다.
 *
 * 저장은 따로 만들지 않는다. 업체 기록(ClientOpsRecord)이 곧 사실 창고다.
 *  - 업체 칸이 이미 있는 사실(회사명 · 사업자등록번호 · 설립일 · 직원 수 …)은 그 칸이 유일한 자리다.
 *  - 칸이 없는 사실(매출 · 영업이익 · 자산 · 부채 · 인증 · 특허 …)은 `factValues` 가 유일한 자리다.
 *  - 출처 · 상태 · 확인일은 `factMeta` 에(값은 복제하지 않는다).
 *  - 자료에서 읽었지만 아직 확인하지 않은 값은 `factInbox`(또는 붙어 있는 크레탑 결과)에서 **후보** 로만 나온다.
 *    후보는 어떤 모듈도 쓰지 않는다 — 대표가 '맞음' 을 눌러야 사실이 된다(OCR 결과를 저절로 확정하지 않는다).
 *
 * 이 파일은 계산만 한다(저장 · 화면 없음). 전문 모듈과 요금제에 매이지 않는 기본 OS 의 고객 자산이다 —
 * 모듈을 새로 사도 이미 있는 사실을 바로 쓴다.
 */

import type { ClientOpsRecord, FactCandidate, FactMeta, FactSource, FactStatus, ProfileGroupKey } from '../types/clientOps'
import { withCustomField } from './clientOpsService'
import { parseKoreanDate } from './koreanDate'
import { localDateOf } from '../lib/appClock'
import { editDistance, jamoOf } from './jamo'
import { rightNumbers, tidyNumbers } from './keepRead'

/* ------------------------------------------------------------------ */
/* 사실 목록                                                             */
/* ------------------------------------------------------------------ */

export type FactKind = 'text' | 'date' | 'count' | 'won'
export type FactGroup = 'company' | 'finance' | 'growth'

/** 업체 칸이 있는 사실 — 그 칸 이름 */
type HomeField =
  | 'companyName'
  | 'businessNumber'
  | 'corporateNumber'
  | 'representativeName'
  | 'representativeBirth'
  | 'establishedAt'
  | 'businessAddress'
  | 'businessCategory'
  | 'businessItem'
  | 'employeeCount'

export interface FactDef {
  key: string
  label: string
  group: FactGroup
  kind: FactKind
  /** 업체 칸이 있으면 그 칸, 없으면 factValues */
  field?: HomeField
  /** 신청 · 제출 · 출원처럼 정확해야 하는 단계에서 확인을 받는 사실 */
  hard?: boolean
  /** 적을 때 기본 상태 — 예상 매출은 처음부터 예상값 */
  defaultStatus?: FactStatus
}

/**
 * 공통 사실 — 모든 모듈이 여기서 읽는다. 새 모듈이 새 사실을 원하면 여기 한 줄.
 * (거대한 스키마를 만들지 않는다 — 여러 모듈이 실제로 묻는 것만)
 */
export const FACT_DEFS: FactDef[] = [
  { key: 'companyName', label: '회사명', group: 'company', kind: 'text', field: 'companyName', hard: true },
  { key: 'businessNumber', label: '사업자등록번호', group: 'company', kind: 'text', field: 'businessNumber', hard: true },
  { key: 'corporateNumber', label: '법인등록번호', group: 'company', kind: 'text', field: 'corporateNumber', hard: true },
  { key: 'representativeName', label: '대표자', group: 'company', kind: 'text', field: 'representativeName', hard: true },
  { key: 'representativeBirth', label: '대표 생년월일', group: 'company', kind: 'date', field: 'representativeBirth' },
  { key: 'establishedAt', label: '설립일', group: 'company', kind: 'date', field: 'establishedAt', hard: true },
  { key: 'businessAddress', label: '주소', group: 'company', kind: 'text', field: 'businessAddress', hard: true },
  { key: 'businessCategory', label: '업태', group: 'company', kind: 'text', field: 'businessCategory' },
  { key: 'businessItem', label: '종목', group: 'company', kind: 'text', field: 'businessItem' },
  { key: 'employeeCount', label: '직원 수', group: 'company', kind: 'count', field: 'employeeCount', hard: true },
  { key: 'revenue', label: '매출', group: 'finance', kind: 'won', hard: true },
  { key: 'operatingProfit', label: '영업이익', group: 'finance', kind: 'won' },
  { key: 'netIncome', label: '순이익', group: 'finance', kind: 'won' },
  { key: 'totalAssets', label: '자산', group: 'finance', kind: 'won' },
  { key: 'totalLiabilities', label: '부채', group: 'finance', kind: 'won' },
  { key: 'expectedRevenue', label: '올해 예상 매출', group: 'finance', kind: 'won', defaultStatus: 'estimated' },
  { key: 'mainCustomers', label: '주요 거래처', group: 'growth', kind: 'text' },
  { key: 'certifications', label: '보유 인증', group: 'growth', kind: 'text' },
  { key: 'patents', label: '특허', group: 'growth', kind: 'text' },
  { key: 'researchLab', label: '연구소', group: 'growth', kind: 'text' },
]

export function factDef(key: string): FactDef | undefined {
  return FACT_DEFS.find((d) => d.key === key)
}

export const FACT_SOURCE_LABEL: Record<FactSource, string> = {
  manual: '직접 적음',
  businessRegistration: '사업자등록증',
  corporateRegistry: '법인등기부등본',
  cretop: '크레탑 보고서',
  financialStatements: '재무제표',
  payrollRoster: '4대보험 명부',
  meeting: '상담 메모',
  certificate: '인증서 · 확인서',
  vatCertificate: '부가세 과세표준증명',
  workRules: '취업규칙',
  incomeCertificate: '소득금액증명',
  taxReturn: '세무조정계산서',
  creditReport: '신용점수 조회서',
  articles: '정관',
  idCard: '대표 신분증',
  withholding: '원천세 신고서',
  vatReturn: '부가세 신고서',
  siteReport: '사업장현황신고서',
}

export const FACT_STATUS_LABEL: Record<FactStatus, string> = {
  confirmed: '확인됨',
  entered: '적어 둠',
  estimated: '예상값',
}

/* ------------------------------------------------------------------ */
/* 값 모양                                                               */
/* ------------------------------------------------------------------ */

/** 원 단위 숫자 (없거나 숫자가 아니면 null) */
export function wonOf(value: string): number | null {
  const n = Number(String(value).replace(/[,\s원]/g, ''))
  return Number.isFinite(n) && String(value).trim() !== '' ? n : null
}

/** 12억 3,400만원 · 8,000만원 · -2억원 */
export function formatWon(won: number): string {
  const sign = won < 0 ? '-' : ''
  const a = Math.abs(Math.round(won))
  // D-303: 1만원 아래는 그대로(1주 액면가 5,000원이 '1만원' 으로 반올림돼 보이던 것)
  if (a < 1e4) return `${sign}${a.toLocaleString('ko-KR')}원`
  // 만원으로 먼저 반올림한다 — 199,996,000원이 '1억 10,000만원' 으로 나오지 않게
  const all = Math.round(a / 1e4)
  const eok = Math.floor(all / 1e4)
  const man = all % 1e4
  if (eok > 0 && man > 0) return `${sign}${eok.toLocaleString('ko-KR')}억 ${man.toLocaleString('ko-KR')}만원`
  if (eok > 0) return `${sign}${eok.toLocaleString('ko-KR')}억원`
  if (man > 0) return `${sign}${man.toLocaleString('ko-KR')}만원`
  return `${sign}${a.toLocaleString('ko-KR')}원`
}

/** 화면에 보일 값 */
export function displayFact(def: FactDef | undefined, value: string): string {
  if (!value) return ''
  if (def?.kind === 'won') {
    const w = wonOf(value)
    return w === null ? value : formatWon(w)
  }
  if (def?.kind === 'count' && /^\d+$/.test(value.trim())) return `${value.trim()}명`
  return value
}

/** 같은 값인가 — 띄어쓰기 · 하이픈 · 단위를 빼고 본다 */
/** D-392 시 · 도 이름 — '서울특별시' · '서울시' · '서울' 은 같다(사업자등록증 · 등기부 · 크레탑이 서로 다르게 적는다) */
const SIDO_SHORT: [RegExp, string][] = [
  [/^서울(?:특별)?시?$/, '서울'], [/^부산(?:광역)?시?$/, '부산'], [/^대구(?:광역)?시?$/, '대구'], [/^인천(?:광역)?시?$/, '인천'], [/^광주(?:광역)?시?$/, '광주'],
  [/^대전(?:광역)?시?$/, '대전'], [/^울산(?:광역)?시?$/, '울산'], [/^세종(?:특별자치)?시?$/, '세종'], [/^경기도?$/, '경기'], [/^강원(?:특별자치)?도?$/, '강원'],
  [/^충청북도$|^충북$/, '충북'], [/^충청남도$|^충남$/, '충남'], [/^전라북도$|^전북(?:특별자치도)?$/, '전북'], [/^전라남도$|^전남$/, '전남'],
  [/^경상북도$|^경북$/, '경북'], [/^경상남도$|^경남$/, '경남'], [/^제주(?:특별자치)?도?$/, '제주'],
]

function addressTokens(v: string): string[] {
  const t = v.replace(/\([^)]*\)/g, ' ').replace(/번지/g, ' ').split(/[\s,]+/).filter(Boolean)
  if (t[0]) t[0] = SIDO_SHORT.find(([re]) => re.test(t[0]))?.[1] ?? t[0]
  return t
}

/** D-469 서로 다른 서류의 주소를 맞춰 볼 열쇠 — sameAddress 와 같은 기준(시 · 도 줄임 · 괄호 · 쉼표 · '번지' · 끝의 층 · 호는 보지 않음) */
export function addressAgreeKey(v: string): string {
  const t = addressTokens(v)
  while (t.length > 1 && /^(?:지하\s*)?제?\d+(?:층|호)$/.test(t[t.length - 1])) t.pop()
  return t.join('')
}

/**
 * D-392 주소가 같은가 — 시 · 도 이름(서울특별시 = 서울) · 괄호 속 동 이름 · 쉼표 · '번지' 는 보지 않는다.
 * 한쪽에 층 · 호만 더 붙었으면(테헤란로 123 / 테헤란로 123, 4층) 같은 곳. 도로명 · 건물 번호가 다르면 다르다.
 */
export function sameAddress(a: string, b: string): boolean {
  const x = addressTokens(a)
  const y = addressTokens(b)
  if (!x.length || !y.length) return false
  if (x.join('') === y.join('')) return true
  const [s, l] = x.length <= y.length ? [x, y] : [y, x]
  if (!s.every((tok, i) => tok === l[i])) return false
  return l.slice(s.length).every((tok) => /^(?:지하\s*)?제?\d+(?:층|호)$/.test(tok))
}

export function sameFactValue(def: FactDef | undefined, a: string, b: string): boolean {
  if (def?.kind === 'won') return wonOf(a) !== null && wonOf(a) === wonOf(b)
  if (def?.key === 'businessAddress' && sameAddress(a, b)) return true
  // 직원 수는 첫 숫자로 — '12명(대표 포함)' 과 '12' 는 같다
  if (def?.kind === 'count') {
    const n = (v: string) => /(\d[\d,]*)/.exec(v)?.[1]?.replace(/,/g, '') ?? ''
    return n(a) !== '' && n(a) === n(b)
  }
  // 회사명은 (주) · 주식회사 · ㈜ 위치가 달라도 같다
  const norm = (v: string) => v.replace(/주식회사|\(주\)|㈜/g, '').replace(/[\s\-·,.()명]/g, '').toLowerCase()
  if (norm(a) === norm(b) && norm(a) !== '') return true
  // D-454 회사명 — 네 글자 이상 · 글자 수 같고 받침 · 모음 하나만 다르면(사진 글자 인식 '미래바이오랩' → '미래바이오램') 같은 회사로 본다(묻지 않고 기록 값 그대로)
  if (def?.key === 'companyName') {
    const x = norm(a)
    const y = norm(b)
    return x.length >= 4 && x.length === y.length && /^[가-힣]+$/.test(x + y) && editDistance(jamoOf(x), jamoOf(y)) <= 1
  }
  return false
}

/* ------------------------------------------------------------------ */
/* 읽기                                                                  */
/* ------------------------------------------------------------------ */

export interface Fact {
  key: string
  label: string
  group: FactGroup
  /** 저장된 값 그대로 (없으면 '') */
  value: string
  /** 화면에 보일 값 */
  display: string
  /** 값이 없으면 'missing' */
  status: FactStatus | 'missing'
  source: FactSource | null
  /** "크레탑 보고서 2025 · 확인됨" */
  sourceLabel: string
  asOf: string
  confirmedAt: string
  updatedAt: string
  hard: boolean
}

function rawValue(record: ClientOpsRecord, def: FactDef): string {
  if (def.field) return (record[def.field] ?? '').trim()
  return (record.factValues?.[def.key] ?? '').trim()
}

export function readFact(record: ClientOpsRecord, key: string): Fact | null {
  const def = factDef(key)
  if (!def) return null
  const value = rawValue(record, def)
  const meta: FactMeta | undefined = record.factMeta?.[key]
  // 예전 기록(출처가 없는 값)은 대표가 적은 값으로 본다 — 쓰지만 '확인됨' 으로 올리지는 않는다
  const status: Fact['status'] = !value ? 'missing' : (meta?.status ?? 'entered')
  const source: FactSource | null = !value ? null : (meta?.source ?? 'manual')
  const sourceLabel = !value
    ? ''
    : [FACT_SOURCE_LABEL[source as FactSource] + (meta?.asOf ? ` ${meta.asOf}` : ''), FACT_STATUS_LABEL[status as FactStatus]].join(' · ')
  return {
    key,
    label: def.label,
    group: def.group,
    value,
    display: displayFact(def, value),
    status,
    source,
    sourceLabel,
    asOf: meta?.asOf ?? '',
    confirmedAt: meta?.confirmedAt ?? '',
    updatedAt: meta?.updatedAt ?? '',
    hard: Boolean(def.hard),
  }
}

export function readFacts(record: ClientOpsRecord): Fact[] {
  return FACT_DEFS.map((d) => readFact(record, d.key) as Fact)
}

/** '12명' · '12' · '약 12명(대표 포함)' → 12 */
export function countOf(text: string): number | null {
  const m = /(\d[\d,]*)/.exec(text ?? '')
  if (!m) return null
  const n = Number(m[1].replace(/,/g, ''))
  return Number.isFinite(n) ? n : null
}

/** 모듈이 써도 되는 값 — 확인됨 · 적어 둠 · 예상값(예상은 표시해서). 후보는 절대 아님 */
export function usableFactValue(record: ClientOpsRecord, key: string): string {
  const f = readFact(record, key)
  return f && f.status !== 'missing' ? f.value : ''
}

/** 신청 · 제출 전에 확인을 받아야 할 것 — 값이 없거나 아직 '확인됨' 이 아닌 꼭 필요한 사실 */
export function hardFactsToConfirm(record: ClientOpsRecord, keys?: string[]): Fact[] {
  return readFacts(record).filter((f) => f.hard && (!keys || keys.includes(f.key)) && f.status !== 'confirmed')
}

/* ------------------------------------------------------------------ */
/* 자료 → 후보                                                           */
/* ------------------------------------------------------------------ */

export interface PendingFact {
  /** 후보의 이름 — 받는 쪽이 고르거나 뺄 때 */
  id: string
  key: string
  label: string
  value: string
  display: string
  source: FactSource
  /** "크레탑 보고서 2025" */
  sourceLabel: string
  asOf: string
  ref: string
  /** 지금 적혀 있는 값(다르면 보여 준다) */
  current: string
  /** 받아 둔 후보(factInbox) 인가, 붙어 있는 크레탑 결과에서 읽은 것인가 */
  from: 'inbox' | 'cretop'
  /** D-129: 회사 기본 정보의 직접 만든 칸으로 가면 그 묶음(인증서 …) */
  customGroup?: ProfileGroupKey
  /** D-144: 확인을 묻는 까닭(사진 글자 · 지금 값과 다름 …) */
  note?: string
  /** D-255: 고를 후보(사업자등록번호를 확실히 못 읽었을 때) — '모두 확인' 으로 넣지 않고 하나를 눌러야 한다 */
  choices?: string[]
}

/**
 * '모두 확인' 한 번으로 넣어도 되는 후보 — 고를 번호가 있는 것(D-255)과, 이미 적힌 값과 다른 것(D-1063)은 뺀다.
 * '확실하지 않은 것' 이라며 보여 준 '…123, 4증' 이 맞게 적혀 있던 '…123, 4층' 을 한 번에 덮었다.
 */
export const plainPending = (list: readonly PendingFact[]): PendingFact[] => list.filter((p) => !p.choices?.length && !p.current)

/** D-129: 'cf:<칸 이름>' — 직접 만든 칸으로 가는 후보 */
export const CUSTOM_FACT_PREFIX = 'cf:'
export function isCustomFactKey(key: string): boolean {
  return key.startsWith(CUSTOM_FACT_PREFIX)
}
/**
 * D-338 직접 만든 칸 값 전부 — ['cf:<이름>', 값].
 * 서류에서 받아 넣은 칸(인증서 · 매출 추이 …)은 회사 정보 칸(customFields)에 저장된다. 예전 기록 · 시험은 factValues 의 'cf:' 에 있을 수 있어 둘 다 본다.
 * (예전에는 factValues 만 읽어 — 올린 인증서 · 매출 추이가 정책자금 가점 · 성장세 · 창업벤처 판정에서 빠졌다)
 */
export function customFactEntries(record: ClientOpsRecord): [string, string][] {
  const out = new Map<string, string>()
  for (const f of record.customFields ?? []) if (f.label.trim() && f.value.trim()) out.set(`${CUSTOM_FACT_PREFIX}${f.label.trim()}`, f.value.trim())
  for (const [k, v] of Object.entries(record.factValues ?? {})) if (k.startsWith(CUSTOM_FACT_PREFIX) && String(v).trim() && !out.has(k)) out.set(k, String(v).trim())
  return [...out]
}
/** 이름(앞부분이 같으면 — '매출 추이' · '벤처기업 확인서')으로 직접 만든 칸 값 하나 */
export function customFactValue(record: ClientOpsRecord, name: string): string {
  const want = name.replace(/\s/g, '')
  return customFactEntries(record).find(([k]) => k.slice(CUSTOM_FACT_PREFIX.length).replace(/\s/g, '').startsWith(want))?.[1] ?? ''
}

/** 정관에서 읽은 이사 임기(년 · D-382) — 모르면 null */
export const directorYearsOf = (record: ClientOpsRecord): number | null => Number(/^([1-3])\s*년/.exec(customFactValue(record, '이사 임기'))?.[1] ?? 0) || null

/**
 * D-436 회사 정보 '연구개발비' 칸(재무제표 · 세무조정계산서에서 읽음 — '2025년 1억 3,200만원(재무제표 · 매출의 5.5%)') → 원 · 해.
 * 못 읽으면 null(짐작하지 않는다).
 */
export function rndFactOf(record: ClientOpsRecord): { won: number; year: string; text: string } | null {
  const text = customFactValue(record, '연구개발비')
  const m = /^(?:(20\d{2})년\s*)?([^(]+?)\s*(?:\(|$)/.exec(text)
  const won = m ? parseWonInput(m[2]) : null
  return m && won !== null && won > 0 ? { won, year: m[1] ?? '', text } : null
}

/**
 * D-340 연구소(전담부서) — 회사 정보 '연구소' 글. 비었으면 올린 인정서(기업부설연구소 · 연구개발전담부서 칸).
 * '없음 · 아니오 · 미보유' 같은 글은 연구소가 아니다(예전엔 글만 있으면 '있음' 으로 봤고, 올린 인정서는 못 봤다).
 */
const LAB_GONE = /취소|반납|철회|폐쇄|폐지|해산|만료|탈락|반려|불인정|미인정/
/** 아직 아니거나 없다는 말 — 맨 앞 마디에서만 본다('있음(연구원 충원 예정) · 보유, 벤처 신청 중' 은 연구소가 있는 것이다) */
const LAB_NOT = /없(?!었)|아니|안\s|못|미보유|미설립|관심|검토|목표|예정|계획|추진|희망|고려|필요|준비|하려|받을|받고\s*싶|만들고\s*싶/
/** 신청 · 심사 중 — 이미 인정받은 날이 같이 적혀 있으면 지난 이야기다 */
const LAB_ASKED = /신청|접수|심사|대기|진행/
const LAB_DATED = /20\d{2}\s*[-.년/]?[^,]*인정|인정\s*(?:일|번호|받음|받았|받아|완료)/
const LAB_HAS = /있|보유|운영|인정|설립|유$|^[oO○]$|^예$|^네$|20\d{2}/
/** 연구소 칸의 글이 '지금 인정받은 연구소가 있다' 는 뜻인가 */
const isLab = (text: string): boolean => {
  if (LAB_GONE.test(text)) return false
  const parts = text.split(/[,(·;\n]/).map((s) => s.trim()).filter(Boolean)
  const head = parts[0] ?? ''
  if (/^(?:-|무|x|X|해당\s*무)$/.test(head) || LAB_NOT.test(head)) return false
  if (LAB_ASKED.test(head)) return LAB_DATED.test(text)
  // '기업부설연구소 (설립 예정)' — 앞 마디가 이름뿐이면 뒤 마디가 말해 준다
  return LAB_HAS.test(head) || !parts.slice(1).some((s) => LAB_NOT.test(s) || LAB_ASKED.test(s))
}
export function researchLabOf(record: ClientOpsRecord): string {
  const text = usableFactValue(record, 'researchLab').trim()
  // '설립 준비 중 · 9월 설립 예정 · 신청 중 · 인정 취소' 는 연구소가 있는 것이 아니다
  if (text && isLab(text)) return text
  const cert = customFactEntries(record).find(([k]) => /^cf:(기업부설연구소|연구개발전담부서)/.test(k))
  return cert && isLab(cert[1]) ? `${cert[0].slice(CUSTOM_FACT_PREFIX.length).replace(/\s*\(\d+\)$/, '')}(${cert[1]})` : ''
}

function customFieldOf(record: ClientOpsRecord, label: string) {
  // '이노비즈' 와 '이노비즈 확인서' 는 같은 칸 — 서류 읽기 · 기업인증 진행 기록이 같은 인증으로 칸을 두 개 만들지 않게
  const norm = (v: string) => v.replace(/\s/g, '').replace(/(확인서|인증서|인정서)$/, '')
  return record.customFields.find((f) => norm(f.label) === norm(label))
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** 크레탑 원문 단위 → 원 배수 */
const CRETOP_UNIT_WON: Record<string, number> = { 원: 1, 천원: 1e3, 천: 1e3, 만원: 1e4, 만: 1e4, 백만원: 1e6, 백만: 1e6, 억원: 1e8, 억: 1e8 }

/**
 * 크레탑 금액 한 칸 → 원.
 * D-136: ① 원문 값 × 원문 단위로 정확히(예전에는 억 단위로 반올림한 값 × 1억 — 6,703,634천원이 67.04억 = 6,704,000,000원이 됐다).
 *        ② 엔진이 '확인 필요'로 표시한 칸(최신 연도 빈칸 · 단위 모름 · 값/연도 짝 모름 · 표끼리 다름 · 현실 범위 밖)은 사실 후보로 만들지 않는다.
 *        ③ 연도를 모르는 값도 만들지 않는다 — 어느 해 숫자인지 모르는 것을 '최신' 으로 올리지 않는다.
 */
function cretopWon(cell: unknown): { won: number; year: string } | null {
  if (!cell || typeof cell !== 'object') return null
  const c = cell as { value?: unknown; unit?: unknown; eok?: unknown; year?: unknown; absent?: unknown; needsCheck?: unknown; latestMissing?: unknown }
  if (c.absent || c.needsCheck === true || c.latestMissing === true) return null
  const year = c.year === null || c.year === undefined ? '' : String(c.year)
  if (!/^(19|20)\d{2}$/.test(year)) return null
  const v = num(c.value)
  const unit = typeof c.unit === 'string' ? c.unit.trim() : ''
  const mult = CRETOP_UNIT_WON[unit]
  let won: number | null = v !== null && mult !== undefined ? v * mult : null
  if (won === null) {
    // 예전 결과(단위 없이 억만 남은 것) — 억 값 그대로
    const eok = num(c.eok)
    if (eok === null) return null
    won = eok * 1e8
  }
  return { won: Math.round(won), year }
}

/** 붙어 있는 가장 최근 크레탑 결과에서 읽을 수 있는 사실들 */
export function cretopFacts(record: ClientOpsRecord): { key: string; value: string; asOf: string; ref: string }[] {
  const r = record.toolResults.find((t) => t.toolKey === 'cretop')
  if (!r || !r.data || typeof r.data !== 'object') return []
  const d = r.data as { companyInfo?: Record<string, unknown>; corePreview?: Record<string, unknown> }
  const ref = `cretop:${r.id}`
  const out: { key: string; value: string; asOf: string; ref: string }[] = []
  const ci = d.companyInfo ?? {}
  const text = (k: string) => (typeof ci[k] === 'string' ? (ci[k] as string).trim() : '')
  const push = (key: string, value: string, asOf = '') => {
    if (value) out.push({ key, value, asOf, ref })
  }
  push('companyName', text('companyName'))
  push('businessNumber', text('businessNo'))
  push('corporateNumber', text('corpRegNo'))
  push('representativeName', text('ceoName'))
  push('establishedAt', parseKoreanDate(text('established')) ?? '')
  push('businessAddress', text('address'))
  const emp = /(\d[\d,]*)/.exec(text('employees'))?.[1]?.replace(/,/g, '') ?? ''
  push('employeeCount', emp)
  const cp = d.corePreview ?? {}
  for (const key of ['revenue', 'operatingProfit', 'netIncome', 'totalAssets', 'totalLiabilities']) {
    const w = cretopWon(cp[key])
    if (w) push(key, String(w.won), w.year)
  }
  return out
}

/**
 * D-394 크레탑 보고서 값이 서류로 넣은 더 최근 값보다 오래됐나 — 그러면 '확인할 것' 으로 묻지 않는다.
 *  - 매출 · 이익 · 자산 · 부채: 이미 적힌 값의 해(재무제표 · 신고서 · 부가세)가 크레탑 결산 해보다 뒤.
 *  - 직원 수: 이미 적힌 값이 4대보험 명부 · 원천세 신고서(올린 서류 · 크레탑보다 최근)에서 온 것.
 * 같은 해인데 다르거나, 사람이 직접 적은 값과 다르면 예전처럼 묻는다.
 */
function cretopIsOlder(record: ClientOpsRecord, def: FactDef, cretopAsOf: string): boolean {
  const meta = record.factMeta?.[def.key]
  if (!meta) return false
  if (def.key === 'employeeCount') return meta.source === 'payrollRoster' || meta.source === 'withholding'
  if (def.group !== 'finance') return false
  const curY = Number(/^(\d{4})/.exec(meta.asOf ?? '')?.[1] ?? 0)
  const crY = Number(/^(\d{4})/.exec(cretopAsOf)?.[1] ?? 0)
  return curY > 0 && crY > 0 && curY > crY
}

/**
 * 확인을 기다리는 것 — 받아 둔 후보 + 붙어 있는 크레탑 결과에서 읽은 것.
 * 지금 값과 같거나, 예전에 '틀림' 으로 뺀 자료면 다시 묻지 않는다.
 */
export function pendingFacts(record: ClientOpsRecord): PendingFact[] {
  const out: PendingFact[] = []
  const seen = new Set<string>()
  const consider = (c: { id: string; key: string; value: string; source: FactSource; asOf: string; ref: string; label?: string; group?: ProfileGroupKey; note?: string; choices?: string[] }, from: PendingFact['from']) => {
    if (!c.value.trim()) return
    if (isCustomFactKey(c.key)) {
      // 직접 만든 칸으로 가는 후보 — 같은 이름의 칸에 같은 값이면 묻지 않는다(같은 인증서를 또 올려도 칸이 늘지 않는다)
      const label = c.label ?? c.key.slice(CUSTOM_FACT_PREFIX.length)
      const cur = customFieldOf(record, label)?.value ?? ''
      if (cur && sameFactValue(undefined, cur, c.value)) return
      if (record.factMeta?.[c.key]?.dismissed?.includes(c.ref)) return
      if (seen.has(c.key)) return
      seen.add(c.key)
      out.push({ id: c.id, key: c.key, label, value: c.value, display: c.value, source: c.source, sourceLabel: FACT_SOURCE_LABEL[c.source] + (c.asOf ? ` ${c.asOf}` : ''), asOf: c.asOf, ref: c.ref, current: cur, from, customGroup: c.group ?? 'credential', ...(c.note ? { note: c.note } : {}) })
      return
    }
    const def = factDef(c.key)
    if (!def) return
    const cur = rawValue(record, def)
    if (cur && sameFactValue(def, cur, c.value)) return
    if (from === 'cretop' && cur && cretopIsOlder(record, def, c.asOf)) return
    if (record.factMeta?.[c.key]?.dismissed?.includes(c.ref)) return
    // 같은 사실을 두 자료가 말하면 먼저 받아 둔 것 하나만 묻는다
    if (seen.has(c.key)) return
    seen.add(c.key)
    out.push({
      id: c.id,
      key: c.key,
      label: def.label,
      value: c.value,
      display: displayFact(def, c.value),
      source: c.source,
      sourceLabel: FACT_SOURCE_LABEL[c.source] + (c.asOf ? ` ${c.asOf}` : ''),
      asOf: c.asOf,
      ref: c.ref,
      current: cur ? displayFact(def, cur) : '',
      from,
      ...(c.note ? { note: c.note } : {}),
      ...(c.choices?.length ? { choices: c.choices } : {}),
    })
  }
  for (const c of record.factInbox ?? []) consider(c, 'inbox')
  for (const c of cretopFacts(record)) consider({ id: `${c.ref}:${c.key}`, source: 'cretop', ...c }, 'cretop')
  return [...FACT_DEFS.flatMap((d) => out.filter((p) => p.key === d.key)), ...out.filter((p) => isCustomFactKey(p.key))]
}

/* ------------------------------------------------------------------ */
/* 쓰기 (새 기록을 돌려준다 — 저장은 부르는 쪽)                            */
/* ------------------------------------------------------------------ */

function writeValue(record: ClientOpsRecord, def: FactDef, value: string): ClientOpsRecord {
  if (def.field) return { ...record, [def.field]: value }
  const factValues = { ...(record.factValues ?? {}) }
  if (value.trim() === '') delete factValues[def.key]
  else factValues[def.key] = value
  return { ...record, factValues }
}

/** 대표가 칸을 적거나 고쳤을 때 — 값 + 출처(직접 적음) */
/**
 * D-1108 직원 수의 앞 값 — '4명 → 6명' 처럼 문턱을 넘은 것을 알려면 앞 값이 있어야 한다(예전에는 새 값이 앞 값을 지웠다).
 *  - **하루를 넘긴 값만** 앞 값이 된다. 칸은 글자마다 저장되므로(빈칸 → 1 → 12) 오늘 적는 중인 값을 앞 값으로 치면, 처음 적은 12명이 '1명에서 늘어난' 것이 된다.
 *  - 새로 안 지 45일 안에 또 바뀌면 처음 앞 값을 그대로 둔다(4 → 6 → 다음 날 7 이어도 5명 안내가 남게 · 4 → 44(잘못 침) → 4 도 4 그대로).
 *  - 그 뒤 한 해 동안은 그때까지 알던 더 큰 수(10 → 9 → 10 은 새로 넘은 것이 아니다) · 한 해가 지났으면 지금 아는 수부터 다시.
 */
function staffWas(record: Pick<ClientOpsRecord, 'employeeCount' | 'factMeta'>, key: string, value: string, now: string): Pick<FactMeta, 'was'> {
  if (key !== 'employeeCount') return {}
  const on = localDateOf(now)
  const meta = record.factMeta?.[key]
  const was = meta?.was
  const keep = was ? { was } : {}
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return keep
  // '4~5명' 은 5명까지로 알던 것이다(해 · 월은 수가 아니다)
  const top = (t: string | undefined): number => Math.max(0, ...[...(t ?? '').replace(/,/g, '').matchAll(/\d{1,4}(?!\s*[년월\d])/g)].map((m) => Number(m[0])))
  const old = top(record.employeeCount)
  const next = top(value)
  const settled = old > 0 && (!meta || localDateOf(meta.updatedAt) < on)
  if (!settled) return keep
  if (!was) return next === old ? {} : { was: { value: String(old), on } }
  const days = Math.round((Date.parse(on) - Date.parse(was.on)) / 86_400_000)
  if (days <= 45) return { was: { value: was.value, on: next > old ? on : was.on } }
  return next === old ? keep : { was: { value: String(days <= 365 ? Math.max(old, top(was.value)) : old), on } }
}
/** 칸을 비웠을 때 — 직원 수는 앞 값만 남긴다(지우고 다시 치는 동안 '12명이던 회사' 를 잊지 않게) */
const clearedMeta = (record: ClientOpsRecord, key: string, now: string): FactMeta | null => {
  const was = staffWas(record, key, '', now).was
  return was ? { source: 'manual', status: 'entered', asOf: '', confirmedAt: '', updatedAt: now, was } : null
}

export function withFactValue(
  record: ClientOpsRecord,
  key: string,
  value: string,
  opts: { source?: FactSource; status?: FactStatus; asOf?: string; now: string },
): ClientOpsRecord {
  const def = factDef(key)
  if (!def) return record
  const next = writeValue(record, def, value.trim())
  const factMeta = { ...(next.factMeta ?? {}) }
  if (value.trim() === '') {
    const left = clearedMeta(record, key, opts.now)
    if (left) factMeta[key] = left
    else delete factMeta[key]
  } else {
    const status = opts.status ?? def.defaultStatus ?? 'entered'
    factMeta[key] = {
      source: opts.source ?? 'manual',
      status,
      asOf: opts.asOf ?? '',
      confirmedAt: status === 'confirmed' ? opts.now : '',
      updatedAt: opts.now,
      ...(record.factMeta?.[key]?.dismissed ? { dismissed: record.factMeta[key].dismissed } : {}),
      ...staffWas(record, key, value, opts.now),
    }
  }
  return { ...next, factMeta }
}

/** 적어 둔 값을 '확인됨' 으로 — 값은 그대로 */
export function withFactConfirmed(record: ClientOpsRecord, key: string, now: string): ClientOpsRecord {
  const f = readFact(record, key)
  if (!f || f.status === 'missing') return record
  const prev = record.factMeta?.[key]
  return {
    ...record,
    factMeta: { ...(record.factMeta ?? {}), [key]: { source: prev?.source ?? 'manual', status: 'confirmed', asOf: prev?.asOf ?? '', confirmedAt: now, updatedAt: now, ...(prev?.dismissed ? { dismissed: prev.dismissed } : {}), ...(prev?.was ? { was: prev.was } : {}), byPerson: true } },
  }
}

/** D-1110 한 회사에 여럿일 수 있는 등록 권리 */
const MANY_RIGHTS = /^(특허|실용신안|디자인|상표)(?:\s+(\d{2}-\d{7}\S*))?$/
const rightNosOf = (text: string): string[] => rightNumbers(tidyNumbers(text)).map((x) => x.no)
/**
 * D-1110 두 번째 특허증 — 예전에는 칸이 '특허' 하나라 새 등록증이 앞 특허를 밀어냈다. 번호가 다르면 '특허 10-1234567' 칸을 따로 만든다
 * (첫 번째는 예전 그대로 '특허' 칸 · 같은 번호를 또 올리면 그 칸으로).
 */
function rightsApart(record: ClientOpsRecord, found: Omit<FactCandidate, 'id' | 'foundAt'>[]): Omit<FactCandidate, 'id' | 'foundAt'>[] {
  const held: { label: string; nos: string[] }[] = [
    ...record.customFields.map((f) => ({ label: f.label.trim(), nos: rightNosOf(f.value) })),
    ...(record.factInbox ?? []).filter((c) => isCustomFactKey(c.key)).map((c) => ({ label: c.key.slice(CUSTOM_FACT_PREFIX.length), nos: rightNosOf(c.value) })),
  ].filter((x) => MANY_RIGHTS.test(x.label))
  return found.map((f) => {
    const name = isCustomFactKey(f.key) ? f.key.slice(CUSTOM_FACT_PREFIX.length) : ''
    const no = MANY_RIGHTS.test(name) ? (rightNosOf(f.value)[0] ?? '') : ''
    if (!no) return f
    const kind = MANY_RIGHTS.exec(name)![1]
    const same = held.find((x) => x.label.startsWith(kind) && x.nos.length === 1 && x.nos[0] === no)
    const label = same ? same.label : held.some((x) => x.label === kind && x.nos.length) ? `${kind} ${no}` : name
    held.push({ label, nos: [no] })
    return label === name ? f : { ...f, key: `${CUSTOM_FACT_PREFIX}${label}`, label }
  })
}

/** 자료에서 찾은 값 받아 두기 — 확정하지 않는다(확인 필요로만) */
export function withFactCandidates(record: ClientOpsRecord, given: Omit<FactCandidate, 'id' | 'foundAt'>[], now: string, makeId: () => string): ClientOpsRecord {
  const found = rightsApart(record, given)
  const keep = (record.factInbox ?? []).filter((c) => !found.some((f) => f.key === c.key))
  const fresh = found.filter((f) => (factDef(f.key) || isCustomFactKey(f.key)) && f.value.trim() !== '').map((f) => ({ ...f, id: makeId(), foundAt: now }))
  return { ...record, factInbox: [...fresh, ...keep] }
}

export interface FactDecision {
  /** PendingFact.id */
  id: string
  /** 'accept' 그대로 맞음 · 'fix' 고친 값으로 · 'reject' 틀림(다시 묻지 않음) */
  action: 'accept' | 'fix' | 'reject'
  /** fix 일 때 고친 값 */
  value?: string
}

/**
 * 확인 필요 → 사실. 맞음은 그 자료를 출처로 '확인됨', 고친 값은 대표가 확인한 값(직접 적음 · 확인됨),
 * 틀림은 그 자료를 다시 묻지 않는다. 결정하지 않은 후보는 그대로 남는다(나중에 확인).
 */
/** opts.auto — 서류에서 저절로 넣을 때(D-492 사람이 확인한 것과 가른다). 화면에서 사람이 고르면 byPerson */
/** D-1073 업체 번호를 모르는데 서류의 회사 이름이 다르다 — 이 서류의 값은 하나도 바로 넣지 않는다(foreignDoc otherNameOf) */
export const NOTE_OTHER_NAME = '서류에 적힌 회사 이름이 이 업체와 달라요 — 이 업체 서류가 맞으면 넣어 주세요'

export function withFactDecisions(record: ClientOpsRecord, given: FactDecision[], now: string, opts: { auto?: boolean } = {}): ClientOpsRecord {
  const pending = pendingFacts(record)
  // D-1073 회사 이름을 '맞아요' 라고 하면 그 서류가 이 업체 것이라는 뜻 — 이름 때문에 묻던 그 서류의 나머지(빈 칸)도 같이 넣는다
  const decisions = [...given]
  for (const d of given) {
    const name = pending.find((x) => x.id === d.id)
    // D-1083 재무제표처럼 이름 줄이 따로 없는 서류는 그 서류의 값 하나를 맞다고 하면 나머지도 같이(묻는 까닭이 '이 업체 서류인가' 하나뿐이다)
    const noName = name?.note === NOTE_OTHER_NAME && !pending.some((x) => x.ref === name.ref && x.key === 'companyName')
    if (!name || (name.key !== 'companyName' && !noName) || d.action === 'reject') continue
    for (const p of pending) if (p.ref === name.ref && p.note === NOTE_OTHER_NAME && p.current === '' && !decisions.some((x) => x.id === p.id)) decisions.push({ id: p.id, action: 'accept' })
  }
  let next = record
  const byPerson = (r: ClientOpsRecord, key: string): ClientOpsRecord => (opts.auto || !r.factMeta?.[key] ? r : { ...r, factMeta: { ...r.factMeta, [key]: { ...r.factMeta[key], byPerson: true } } })
  const doneInbox = new Set<string>()
  for (const d of decisions) {
    const p = pending.find((x) => x.id === d.id)
    if (!p) continue
    if (p.from === 'inbox') doneInbox.add(p.id)
    const dismiss = (r: ClientOpsRecord) => {
      const meta = r.factMeta?.[p.key]
      const dismissed = [...new Set([...(meta?.dismissed ?? []), p.ref])]
      return { ...r, factMeta: { ...(r.factMeta ?? {}), [p.key]: meta ? { ...meta, dismissed } : { source: 'manual' as const, status: 'entered' as const, asOf: '', confirmedAt: '', updatedAt: now, dismissed } } }
    }
    if (d.action === 'reject') {
      // 값이 없던 사실이면 빈 메타만 남는다 — 읽을 때 값이 없으므로 '없음' 이다
      next = dismiss(next)
      continue
    }
    if (isCustomFactKey(p.key)) {
      // 회사 기본 정보의 칸 — 같은 이름이 있으면 고치고, 없으면 만든다
      const value = d.action === 'fix' ? (d.value ?? '').trim() : p.value
      if (!value) continue
      const cur = customFieldOf(next, p.label)
      next = withCustomField(next, { id: cur?.id, group: cur?.group ?? p.customGroup ?? 'credential', label: cur?.label ?? p.label, value })
      next = { ...next, factMeta: { ...(next.factMeta ?? {}), [p.key]: { source: d.action === 'fix' ? 'manual' : p.source, status: 'confirmed', asOf: p.asOf, confirmedAt: now, updatedAt: now, dismissed: [...new Set([...(next.factMeta?.[p.key]?.dismissed ?? []), p.ref])] } } }
      next = byPerson(next, p.key)
      continue
    }
    if (d.action === 'fix') {
      next = withFactValue(next, p.key, d.value ?? '', { source: 'manual', status: 'confirmed', now })
      next = byPerson(dismiss(next), p.key)
      continue
    }
    next = byPerson(withFactValue(next, p.key, p.value, { source: p.source, status: 'confirmed', asOf: p.asOf, now }), p.key)
  }
  if (doneInbox.size > 0) next = { ...next, factInbox: (next.factInbox ?? []).filter((c) => !doneInbox.has(c.id)) }
  return next
}

/**
 * D-183: 서류에서 바로 넣은 값을 '다시 확인' 으로 돌린다 — 지금 값이 그때 넣은 값 그대로일 때만(그 사이 고친 값은 건드리지 않는다).
 * 값은 비우고 같은 값을 확인 후보로 다시 올린다(출처 · 까닭과 함께) → '맞나요?' 로 하나씩 묻는다.
 */
export const NOTE_RECHECK = '다시 확인하기로 한 값이에요 — 원본과 비교해 주세요'
export function withRecheckFacts(record: ClientOpsRecord, items: readonly { key: string; value: string }[], ref: string, now: string): ClientOpsRecord {
  let next = record
  const back: Omit<FactCandidate, 'id' | 'foundAt'>[] = []
  for (const it of items) {
    const def = factDef(it.key)
    if (!def || !it.value) continue
    const cur = rawValue(next, def)
    if (!cur || !sameFactValue(def, cur, it.value)) continue
    const meta = next.factMeta?.[it.key]
    back.push({ key: it.key, value: cur, source: meta?.source && meta.source !== 'manual' ? meta.source : 'businessRegistration', asOf: meta?.asOf ?? '', ref: `${ref}:${it.key}`, note: NOTE_RECHECK })
    next = withFactValue(next, it.key, '', { now })
  }
  if (back.length === 0) return record
  let n = 0
  return withFactCandidates(next, back, now, () => `recheck_${ref}_${(n += 1)}`)
}

/* ------------------------------------------------------------------ */
/* 사람이 적은 글 → 저장할 값                                             */
/* ------------------------------------------------------------------ */

/**
 * "12억 5,000만" · "12.5억" · "8000만원" · "1,250,000,000" · "-3억" → 원 (못 읽으면 null).
 * 짐작하지 않는다 — 숫자가 아닌 글이 섞이면 null.
 */
export function parseWonInput(text: string): number | null {
  const t = text.replace(/[\s,원]/g, '')
  if (!t) return null
  const m = /^(-?)(?:(\d+(?:\.\d+)?)억)?(?:(\d+(?:\.\d+)?)천만)?(?:(\d+(?:\.\d+)?)만)?(\d+)?$/.exec(t)
  if (!m) return null
  const [, sign, eok, cheonman, man, rest] = m
  if (!eok && !cheonman && !man && !rest) return null
  const won = (Number(eok ?? 0) * 1e8) + (Number(cheonman ?? 0) * 1e7) + (Number(man ?? 0) * 1e4) + Number(rest ?? 0)
  return Math.round(sign ? -won : won)
}

/** 사람이 적은 값 → 저장할 값. 못 읽으면 null(저장하지 않고 다시 묻는다) */
export function normalizeFactInput(key: string, text: string): string | null {
  const def = factDef(key)
  const t = text.trim()
  if (!def || !t) return t === '' ? '' : null
  if (def.kind === 'won') {
    const w = parseWonInput(t)
    return w === null ? null : String(w)
  }
  if (def.kind === 'date') return parseKoreanDate(t) ?? (/^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null)
  return t
}

/** 업체 화면에서 칸 하나를 고쳤을 때 — 사실이면 출처(직접 적음)도 함께, 아니면 값만 */
export function withProfileFieldEdit(record: ClientOpsRecord, key: string, value: string, now: string): ClientOpsRecord {
  if (factDef(key)?.field) return withFactValue(record, key, value, { source: 'manual', now })
  return { ...record, [key]: value }
}

/**
 * D-210: '업체 정보 수정' 칸에 글자를 칠 때마다 — 값은 친 그대로(앞뒤 빈칸도 · 칠 때마다 저장되므로 자르지 않는다),
 * 사실이면 출처를 '직접 적음' 으로 바꾼다. 예전에는 서류에서 확인한 번호를 손으로 고쳐도 '사업자등록증 · 확인됨' 이 남았고,
 * 신청 전 확인 목록에서도 빠졌다. 값이 같으면 그대로 둔다.
 */
export function withProfileFieldTyped(record: ClientOpsRecord, key: string, raw: string, now: string): ClientOpsRecord {
  const def = factDef(key)
  if (!def?.field) return { ...record, [key]: raw }
  const cur = (record as unknown as Record<string, unknown>)[def.field]
  if (cur === raw) return record
  const next = { ...record, [def.field]: raw } as ClientOpsRecord
  const factMeta = { ...(record.factMeta ?? {}) }
  const left = raw.trim() === '' ? clearedMeta(record, key, now) : null
  if (left) factMeta[key] = left
  else if (raw.trim() === '') delete factMeta[key]
  else
    factMeta[key] = {
      source: 'manual',
      status: 'entered',
      asOf: '',
      confirmedAt: '',
      updatedAt: now,
      ...(record.factMeta?.[key]?.dismissed ? { dismissed: record.factMeta[key].dismissed } : {}),
      ...staffWas(record, key, raw, now),
    }
  return { ...next, factMeta }
}

/** 업체 화면에서 보여 줄 출처 한 줄 — 직접 적은 평범한 값은 조용히(없음) */
export function factNoteFor(record: ClientOpsRecord, key: string): { text: string; confirmed: boolean } | null {
  const f = readFact(record, key)
  if (!f || f.status === 'missing') return null
  if (f.source === 'manual' && f.status === 'entered') return null
  return { text: f.sourceLabel, confirmed: f.status === 'confirmed' }
}
