/**
 * SAAS-1 고객별 브랜드 · AI 설정 — 이 작업공간의 AI 가 누구의 말투 · 업종 · 사실로 쓰는가.
 *
 * 대표: "미래AI랩 대표 개인에게 맞춰진 콘텐츠 · AI 규칙을 고객별 독립 설정으로 분리. 고객마다 업종 · 전문분야 · 말투 ·
 * 브랜드 정보 · 벤치마킹 대상을 설정하고 일관되게 반영."
 *
 *  - 작업공간마다 한 줄(module_data 'brand' / 'profile') — 클라우드에서는 기기 사이 그대로, 다른 작업공간에서는 보이지 않는다(RLS).
 *  - AI 요청마다 서버로 같이 보낸다(callAssist). 대표가 아닌 계정은 첫 줄 · [내 브랜드] 로, D-754 대표 계정은 지금 규칙 그대로 + [내 정보] 묶음으로 더한다.
 *  - D-754 내 정보 화면(/me — 왼쪽 아래 이름)에서 나 · 내 회사(사업자) · AI 에게 바라는 것 · AI 가 기억할 것을 적는다. 사업자등록번호 · 주소는 저장만(AI 에 안 보냄).
 *  - 칸 이름 · 최대 글자 수는 서버 api/_ai/brand.js BRAND_LIMITS 와 같다(단위 시험이 맞춘다).
 *  - '확인된 사실' 에 적은 숫자 · 경력만 AI 가 사실로 쓴다 — 적지 않은 실적은 만들지 않게 서버 규칙이 막는다.
 */
import { useSyncExternalStore } from 'react'
import { listRows, saveRow } from './moduleData'

export interface BrandProfile {
  name: string
  company: string
  industry: string
  specialties: string
  audience: string
  tone: string
  intro: string
  facts: string
  avoid: string
  ending: string
  benchmarks: string
  /* D-754 내 정보 — 내 회사(사업자) · AI 가 기억할 것 */
  ceo: string
  bizNo: string
  bizKind: string
  founded: string
  staff: string
  address: string
  website: string
  remember: string
  /** D-1012 고객에게 드리는 문서(제안서 한 장)에 넣을 연락처 */
  phone: string
  /** D-1028 고객이 입금할 계좌 — 입금 · 청구 · 계약 첫 안내 글에만(AI 에 안 보냄) */
  bank: string
}

/** D-754 내 정보 화면의 묶음 — 나 · 내 회사(사업자) · AI 에게 바라는 것 · AI 가 기억할 것 */
export type BrandGroup = 'me' | 'company' | 'ai' | 'remember'

export type BrandKey = keyof BrandProfile

/**
 * group — 내 정보 화면의 묶음 · extra — 설정 › 내 브랜드 칸에는 그리지 않는 새 칸(D-754 · 내 정보 화면에서만)
 * local — 이 기기 · 작업공간에 저장만 하고 AI 에는 보내지 않는 칸(사업자등록번호 · 주소 · 연락처 · 받을 계좌)
 */
export const BRAND_FIELDS: ReadonlyArray<{ key: BrandKey; label: string; placeholder: string; max: number; long?: boolean; core?: boolean; group: BrandGroup; extra?: true; local?: true }> = [
  { key: 'name', label: '부르는 이름', placeholder: '예: 박 컨설턴트 · 이 대표', max: 40, core: true, group: 'me' },
  { key: 'company', label: '회사 · 브랜드', placeholder: '예: ○○경영컨설팅', max: 60, core: true, group: 'company' },
  { key: 'phone', label: '연락처', placeholder: '예: 010-0000-0000 — 제안서 끝에 들어가요', max: 40, group: 'me', extra: true, local: true },
  { key: 'industry', label: '업종 · 분야', placeholder: '예: 정책자금 컨설팅', max: 80, core: true, group: 'me' },
  { key: 'specialties', label: '전문분야', placeholder: '예: 정책자금 · 고용지원금 · 기업부설연구소', max: 200, core: true, group: 'me' },
  { key: 'audience', label: '주요 고객', placeholder: '예: 제조업 중소기업 대표(50~60대)', max: 200, core: true, group: 'me' },
  { key: 'tone', label: '말투', placeholder: '예: 쉬운 말 · 과장 없이 · 상담실에서 말하듯', max: 200, core: true, group: 'ai' },
  { key: 'intro', label: '하는 일 · 강점', placeholder: '예: 서류 준비부터 신청 · 사후관리까지 한 번에', max: 300, long: true, group: 'me' },
  { key: 'facts', label: '확인된 사실(경력 · 숫자)', placeholder: '예: 경력 7년 · 상담 120곳 — AI 는 여기 적은 숫자만 씁니다', max: 600, long: true, group: 'me' },
  { key: 'avoid', label: '쓰지 않는 말 · 다루지 않는 것', placeholder: '예: 승인 보장 · 무조건 · 대출 알선', max: 300, long: true, group: 'ai' },
  { key: 'ending', label: '끝인사 · 바라는 행동', placeholder: '예: 궁금한 점은 상담 신청으로 남겨 주세요', max: 200, group: 'ai' },
  { key: 'benchmarks', label: '참고하는 채널 · 계정', placeholder: '예: 유튜브 ○○○ · 블로그 ○○○ (줄마다 하나)', max: 400, long: true, group: 'ai' },
  { key: 'ceo', label: '대표자', placeholder: '예: 홍길동', max: 40, group: 'company', extra: true },
  { key: 'bizNo', label: '사업자등록번호', placeholder: '예: 123-45-67890', max: 12, group: 'company', extra: true, local: true },
  { key: 'bizKind', label: '업태 · 종목', placeholder: '예: 서비스 · 경영컨설팅', max: 100, group: 'company', extra: true },
  { key: 'founded', label: '설립일 · 개업일', placeholder: '예: 2021-03-02', max: 20, group: 'company', extra: true },
  { key: 'staff', label: '직원 수', placeholder: '예: 3명', max: 20, group: 'company', extra: true },
  { key: 'address', label: '사업장 주소', placeholder: '예: 서울시 ○○구 ○○로 12', max: 120, group: 'company', extra: true, local: true },
  { key: 'bank', label: '받을 계좌', placeholder: '예: ○○은행 000-000000-00-000 (예금주 ○○컨설팅)', max: 80, group: 'company', extra: true, local: true },
  { key: 'website', label: '홈페이지 · 채널 주소', placeholder: '예: https://… · 블로그 · 유튜브 주소', max: 200, group: 'company', extra: true },
  { key: 'remember', label: 'AI 가 기억할 것', placeholder: '예: 우리 대표 상품은 ○○ 패키지 · 상담은 평일 오후만 · 반말 쓰지 않기 (줄마다 하나)', max: 800, long: true, group: 'remember', extra: true },
]

/** D-754 내 정보 화면 묶음 이름 · 한 줄 설명 */
export const BRAND_GROUPS: ReadonlyArray<{ key: BrandGroup; title: string; hint: string }> = [
  { key: 'me', title: '나에 대해', hint: '이름 · 하는 일 · 주요 고객' },
  { key: 'company', title: '내 회사 · 사업자', hint: '회사 이름 · 업태 · 직원 수' },
  { key: 'ai', title: 'AI 에게 바라는 것', hint: '말투 · 쓰지 않는 말 · 끝인사' },
  { key: 'remember', title: 'AI 가 기억할 것', hint: '그 밖에 늘 알아 두면 좋은 것' },
]

/** 묶음마다 채운 칸 수 */
export function groupFilled(b: BrandProfile, group: BrandGroup): { done: number; total: number } {
  const fields = BRAND_FIELDS.filter((f) => f.group === group)
  return { done: fields.filter((f) => b[f.key]).length, total: fields.length }
}

const MODULE = 'brand'
const BUCKET = 'profile'
const rowId = (workspaceId: string | null) => `brand_${workspaceId ?? 'local'}`

export function emptyBrand(): BrandProfile {
  return { name: '', company: '', industry: '', specialties: '', audience: '', tone: '', intro: '', facts: '', avoid: '', ending: '', benchmarks: '', ceo: '', bizNo: '', bizKind: '', founded: '', staff: '', address: '', website: '', remember: '', phone: '', bank: '' }
}

/** 저장 · 서버로 보내기 전 — 칸마다 앞뒤 빈칸 · 최대 글자 수 */
export function normalizeBrand(raw: unknown): BrandProfile {
  const out = emptyBrand()
  if (!raw || typeof raw !== 'object') return out
  const r = raw as Record<string, unknown>
  for (const f of BRAND_FIELDS) {
    const v = r[f.key]
    // '기억할 것' 은 줄마다 하나 — 줄바꿈은 남긴다(다른 칸은 예전처럼)
    if (typeof v === 'string') out[f.key] = (f.key === 'remember' ? v.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n') : v).trim().slice(0, f.max)
  }
  return out
}

/** 하는 일 · 고객을 아직 하나도 안 적었나 — 연락처 · 계좌처럼 저장만 하는 칸은 세지 않는다(그것만 적은 분께도 첫 설정을 권한다) */
export function isBrandEmpty(b: BrandProfile | null | undefined): boolean {
  return !b || BRAND_FIELDS.every((f) => f.local || !b[f.key])
}

/** 핵심 칸(이름 · 회사 · 업종 · 전문분야 · 고객 · 말투) 중 채운 수 */
export function brandFilled(b: BrandProfile | null | undefined): { done: number; total: number } {
  const core = BRAND_FIELDS.filter((f) => f.core)
  return { done: b ? core.filter((f) => b[f.key]).length : 0, total: core.length }
}

/** 설정 화면 '이렇게 씁니다' 한 줄 — AI 를 부르지 않고 규칙으로(서버 첫 줄과 같은 모양) */
export function brandSummary(b: BrandProfile): string {
  const who = b.name ? `${b.name}${b.company ? `(${b.company})` : ''}` : b.company
  const field = [b.industry, b.specialties ? `전문 ${b.specialties}` : ''].filter(Boolean).join(' · ')
  const head = who ? `컨설턴트 ${who}의 업무 비서로` : field ? '컨설턴트의 업무 비서로' : '중소기업 · 정책자금 컨설턴트의 업무 비서로'
  return [head, field && `분야: ${field}`, b.tone && `말투: ${b.tone}`, b.audience && `고객: ${b.audience}`].filter(Boolean).join(' · ')
}

/* ---- 지금 작업공간의 설정(화면 여러 곳 · AI 요청이 같이 읽는다) ---- */

let current: { workspaceId: string | null; profile: BrandProfile; loaded: boolean } = { workspaceId: null, profile: emptyBrand(), loaded: false }
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export async function loadBrand(workspaceId: string | null): Promise<BrandProfile> {
  const rows = await listRows(workspaceId, MODULE, BUCKET)
  const row = rows.find((r) => r.id === rowId(workspaceId)) ?? rows[0]
  const profile = normalizeBrand(row?.data)
  current = { workspaceId, profile, loaded: true }
  emit()
  return profile
}

/**
 * 고친 칸만 저장한다(D-1022) — 저장 직전에 다시 읽은 것 위에, 화면이 보고 있던 것(seen)과 달라진 칸만 얹는다.
 * 예전에는 처음 읽기가 한 번 실패하면 칸이 모두 비어 보였고, 거기서 한 칸만 적어 저장하면 나머지 칸이 전부 지워졌다.
 * 다시 읽기가 안 되면 저장하지 않는다(적은 글은 화면에 그대로).
 */
export async function saveBrand(workspaceId: string | null, input: BrandProfile, seen?: BrandProfile): Promise<BrandProfile> {
  const base = seen ?? (current.loaded && current.workspaceId === workspaceId ? current.profile : emptyBrand())
  const want = normalizeBrand(input)
  const rows = await listRows(workspaceId, MODULE, BUCKET)
  const next: BrandProfile = { ...normalizeBrand((rows.find((r) => r.id === rowId(workspaceId)) ?? rows[0])?.data) }
  for (const f of BRAND_FIELDS) if (want[f.key] !== base[f.key]) next[f.key] = want[f.key]
  const profile = normalizeBrand(next)
  await saveRow(workspaceId, MODULE, BUCKET, { id: rowId(workspaceId), data: { ...profile } })
  current = { workspaceId, profile, loaded: true }
  emit()
  return profile
}

export function useBrandProfile(): { workspaceId: string | null; profile: BrandProfile; loaded: boolean } {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
    () => current,
  )
}

/** AI 에 보내지 않는 칸(사업자등록번호 · 주소)을 뺀 설정 */
export function brandForAi(b: BrandProfile): Partial<BrandProfile> {
  const out: Partial<BrandProfile> = {}
  for (const f of BRAND_FIELDS) if (!f.local && b[f.key]) out[f.key] = b[f.key]
  return out
}

/** AI 요청에 붙일 설정 — 비었거나 아직 못 읽었으면 없음(서버는 일반 컨설턴트로) · D-754 사업자등록번호 · 주소는 빼고 */
export function brandForRequest(): BrandProfile | null {
  if (!current.loaded) return null
  const ai = brandForAi(current.profile)
  return Object.keys(ai).length ? { ...emptyBrand(), ...ai } : null
}

/** 시험용 */
export function __setBrandForTest(workspaceId: string | null, profile: BrandProfile | null) {
  current = { workspaceId, profile: profile ?? emptyBrand(), loaded: !!profile }
  emit()
}
