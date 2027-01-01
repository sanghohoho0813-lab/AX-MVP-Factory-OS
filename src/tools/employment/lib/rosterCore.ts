// ============================================================
// 4대보험 가입자 명부 자동진단 — 순수 분석 로직 (React/DOM · 파일 읽기 비의존)
//
// D-136: 원본 화면(orig/payrollDiagnosis.js)과 도구 화면(lib/payrollDiagnosis.ts)이 똑같은 로직을 두 벌 들고 있었다.
//        고친 것이 한쪽에만 들어가지 않게 순수 로직은 이 파일 하나로 모았다. 파일 읽기(PDF·엑셀)만 각자 한다.
//
// 원본: git-test-kind-cori/src/lib/payrollDiagnosis.js 를 TS 로 옮겼다. 분류·계산 로직은 그대로다.
// 바뀐 것 둘: (1) xlsx 경로를 뺐다 — 파일은 CSV/TSV 글자와 PDF 만 받는다.
//            (2) PDF 글자 추출은 OS 의 docTextExtract.extractTextFromFile 을 쓴다 (pdfjs 직접 호출 제거).
//
// 안전 원칙(중요):
//  - 이 모듈은 파일을 "브라우저 메모리에서만" 읽는다. 서버/Storage/Supabase 저장 없음.
//  - 주민등록번호 원본은 절대 보관/반환하지 않는다.
//    파싱 즉시 생년월일·성별만 도출하고, 화면 표시는 마스킹값(900101-1******)만 사용한다.
//  - 결과는 "확정"이 아니라 1차 검토(가능성/확인 필요/추가자료 필요/판단 불가)로만 표시한다.
//  - 세액공제 단가는 귀속연도별로 바뀌므로 기본값은 "법령표 확인 필요" 전제의 편집 가능한 값이다.
// ============================================================


import { calcAgeDetailed, daysInMonth, parseYMD, youthAgeAt } from './dates'
import { DEFAULT_PROGRAMS, rosterSubsidyTotal } from './programs'
import { hireWindowBlocks, hireWindowOf } from './hireWindow'
import { normBirthCell, SIX_DIGIT_BIRTH_HEADER } from './birthCell'
import type { RosterHeadcount, TaxCreditResult, YearHeadcount } from './taxCredit'

// D-302 세액공제 식은 taxCredit.ts 로 — 예전처럼 rosterCore 에서도 쓸 수 있게 다시 내보낸다
export * from './taxCredit'

// ── 결과 단계(레벨) 정의 ──────────────────────────────────
export type LevelKey = 'likely' | 'check' | 'more' | 'unknown'

export interface LevelDef {
  key: LevelKey
  label: string
  color: string
  bg: string
  bd: string
}

export const LEVELS: Record<LevelKey, LevelDef> = {
  likely: { key: 'likely', label: '가능성 높음', color: '#059669', bg: '#ECFDF5', bd: '#A7F3D0' },
  check: { key: 'check', label: '확인 필요', color: '#B45309', bg: '#FFFBEB', bd: '#FDE68A' },
  more: { key: 'more', label: '추가자료 필요', color: '#1D4ED8', bg: '#EFF6FF', bd: '#BFDBFE' },
  unknown: { key: 'unknown', label: '판단 불가', color: '#64748B', bg: '#F1F5F9', bd: '#E2E8F0' },
}

// ── 지원금 정의(메타) ────────────────────────────────────
// site 는 공식 안내 참고용. classify 는 명부+추가입력으로 1차 분류만 한다.
// confidence: enough(데이터 충분) / some(일부 자료 필요) / more(추가자료 필요) / limited(판단 제한)
export type ConfidenceKey = 'enough' | 'some' | 'more' | 'limited'

export interface SubsidyDef {
  key: string
  name: string
  site: string
  basis: string
  confidence: ConfidenceKey
  confReason: string
  docs: string[]
  eiImportant: boolean
}

export const SUBSIDY_DEFS: readonly SubsidyDef[] = [
  { key: 'youth_jump', name: '청년일자리도약장려금', site: 'https://www.work24.go.kr', basis: '나이·입사일 1차 / 취업애로청년 요건 확인 필요', confidence: 'more', confReason: '취업애로청년 여부·고용보험 이력·정규직 여부 확인 필요', docs: ['고용보험 피보험자격 이력내역서', '근로계약서', '취업애로청년 증빙'], eiImportant: true },
  { key: 'emp_promo', name: '고용촉진장려금', site: 'https://www.work24.go.kr', basis: '취업취약계층·워크넷 구직등록 등 추가자료 필요', confidence: 'more', confReason: '취업지원 프로그램 참여 여부·취업취약계층 여부 확인 필요', docs: ['고용보험 피보험자격 이력내역서', '워크넷 구직등록 확인', '취업지원 프로그램 수료증'], eiImportant: true },
  { key: 'senior_continue', name: '고령자 계속고용장려금', site: 'https://www.work24.go.kr', basis: '연령 1차 / 정년·계속고용제도·취업규칙 확인 필요', confidence: 'some', confReason: '정년·계속고용제도·취업규칙 확인 필요', docs: ['취업규칙', '계속고용제도 운영 증빙', '근로계약서'], eiImportant: true },
  { key: 'senior_intern', name: '시니어 인턴십', site: 'https://www.kordi.or.kr', basis: '연령 1차 / 참여기관·사업요건 확인 필요', confidence: 'more', confReason: '참여기관·사업요건·신청기간 확인 필요', docs: ['참여기관 약정 확인', '근로계약서'], eiImportant: true },
  { key: 'saeil_women', name: '새일여성인턴제', site: 'https://saeil.mogef.go.kr', basis: '성별·연령 1차 / 경력단절 여부·새일센터 연계 확인 필요', confidence: 'more', confReason: '경력단절 여부·새일센터 연계 확인 필요', docs: ['새일센터 연계 확인', '경력단절 사유 증빙', '근로계약서'], eiImportant: true },
  { key: 'parental', name: '육아휴직/대체인력 지원', site: 'https://www.work24.go.kr', basis: '4대보험 명부만으로 확인 불가 · 추가자료 필요', confidence: 'limited', confReason: '육아휴직/대체인력 여부는 명부만으로 확인 불가', docs: ['육아휴직 확인서', '대체인력 근로계약서'], eiImportant: true },
]

export function subsidyName(key: string): string {
  const f = SUBSIDY_DEFS.find((d) => d.key === key)
  return f ? f.name : key
}

// 신뢰도 라벨/톤
export const CONFIDENCE_META: Record<ConfidenceKey, { label: string; color: string; bg: string }> = {
  enough: { label: '데이터 충분', color: '#059669', bg: '#ECFDF5' },
  some: { label: '일부 자료 필요', color: '#B45309', bg: '#FFFBEB' },
  more: { label: '추가자료 필요', color: '#1D4ED8', bg: '#EFF6FF' },
  limited: { label: '판단 제한', color: '#64748B', bg: '#F1F5F9' },
}

// 공통 추가 확인자료(요건에 따라 필요할 수 있는 자료 · 확정 필수서류 아님)
export const EMP_DOC_CHECKLIST: readonly string[] = [
  '고용보험 피보험자격 이력',
  '근로계약서',
  '급여대장',
  '월별 상시근로자 수',
  '특수관계자/임원 여부 확인',
  '퇴사 여부 확인',
  '세무대리인 검토',
]

// ── 명부 컬럼 자동 인식 사전 ──────────────────────────────
export type RosterFieldKey = 'name' | 'rrn' | 'gender' | 'hireDate' | 'loseDate' | 'status' | 'insurance' | 'workplace' | 'bizNo'

export const ROSTER_FIELDS: readonly { key: RosterFieldKey; aliases: string[] }[] = [
  { key: 'name', aliases: ['성명', '이름', '근로자명', '가입자명', '직원명', '대상자명', '피보험자명', '성 명'] },
  { key: 'rrn', aliases: ['주민등록번호', '주민번호', '주민', '생년월일', '주민등록번호앞자리', '주민앞자리', '생년월일6자리', '주민(앞)'] },
  { key: 'gender', aliases: ['성별', '남녀구분', '성 별'] },
  { key: 'hireDate', aliases: ['자격취득일', '취득일', '자격취득연월일', '취득연월일', '입사일', '입사일자', '고용일', '고용일자', '취득일자'] },
  { key: 'loseDate', aliases: ['자격상실일', '상실일', '자격상실연월일', '퇴사일', '상실일자'] },
  { key: 'status', aliases: ['자격상태', '재직구분', '재직여부', '가입상태', '상태', '취득상실구분'] },
  { key: 'insurance', aliases: ['보험구분', '가입보험', '보험종류', '적용보험', '가입여부', '보험'] },
  { key: 'workplace', aliases: ['사업장명', '사업장', '사업장명칭', '상호', '상호명', '회사명', '기관명'] },
  { key: 'bizNo', aliases: ['사업자등록번호', '사업자번호', '사업장관리번호', '사업자', '관리번호'] },
]

type Cell = unknown
type Grid = Cell[][]
type FieldMap = Record<string, number>

function normHead(h: Cell): string {
  return String(h == null ? '' : h)
    .replace(/\(.*?\)|（.*?）/g, '')
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]/g, '')
}
function digitsOnly(s: Cell): string {
  return String(s == null ? '' : s).replace(/\D/g, '')
}
function pad2(n: number | string): string {
  const s = String(n)
  return s.length < 2 ? '0' + s : s
}

// 한 행을 헤더로 가정한 자동 매핑 ({fieldKey: colIndex|-1})
function autoMapRow(headerCells: Cell[]): FieldMap {
  const norm = (headerCells || []).map(normHead)
  const map: FieldMap = {}
  ROSTER_FIELDS.forEach((f) => {
    let exact = -1
    let partial = -1
    norm.forEach((h, idx) => {
      if (!h) return
      if (f.aliases.some((a) => normHead(a) === h)) {
        if (exact === -1) exact = idx
        return
      }
      if (
        f.aliases.some((a) => {
          const an = normHead(a)
          return an.length >= 2 && h.length >= 2 && (h.indexOf(an) >= 0 || an.indexOf(h) >= 0)
        })
      ) {
        if (partial === -1) partial = idx
      }
    })
    map[f.key] = exact >= 0 ? exact : partial
  })
  // 한 컬럼이 여러 필드에 잡히면 첫 필드 우선(간단 처리)
  const used: Record<number, boolean> = {}
  ROSTER_FIELDS.forEach((f) => {
    const c = map[f.key]
    if (c == null || c < 0) return
    if (used[c]) map[f.key] = -1
    else used[c] = true
  })
  return map
}

export interface RosterMeta {
  workplace: string
  bizNo: string
  issueDate?: string | null
}

export interface RosterDetect {
  headerIdx: number
  map: FieldMap
  score: number
  meta: RosterMeta
}

// 헤더 행 자동 탐지 (앞 15행 중 매칭 점수 최고)
export function detectRoster(grid: Grid): RosterDetect {
  let best = 0
  let bestScore = 0
  let bestMap: FieldMap | null = null
  for (let i = 0; i < Math.min(15, grid.length); i++) {
    const m = autoMapRow(grid[i] || [])
    let score = 0
    ROSTER_FIELDS.forEach((f) => {
      if (m[f.key] >= 0) score += f.key === 'name' || f.key === 'rrn' || f.key === 'hireDate' ? 3 : 1
    })
    if (score > bestScore) {
      bestScore = score
      best = i
      bestMap = m
    }
  }
  if (!bestMap) bestMap = autoMapRow(grid[0] || [])
  // 사업장/사업자번호는 헤더가 아닌 상단 안내영역에 있을 수 있어 보조 추출
  const meta = extractMeta(grid, best)
  return { headerIdx: best, map: bestMap, score: bestScore, meta: meta }
}

// 사업장명/사업자번호를 헤더 위 안내영역에서 보조 추출(있으면)
function extractMeta(grid: Grid, headerIdx: number): RosterMeta {
  let workplace = ''
  let bizNo = ''
  for (let i = 0; i < Math.min(headerIdx + 1, grid.length); i++) {
    const row = grid[i] || []
    for (let j = 0; j < row.length; j++) {
      const cell = String(row[j] == null ? '' : row[j])
      if (!bizNo) {
        const bm = cell.match(/(?<![\d-])\d{3}-\d{2}-\d{5}(?!\d)/)
        if (bm) bizNo = bm[0]
      }
      if (!workplace && /사업장|상호|회사명|기관명/.test(cell)) {
        const after = String(row[j + 1] == null ? '' : row[j + 1]).trim()
        if (after) workplace = after
      }
    }
  }
  return { workplace: workplace, bizNo: bizNo }
}

// ── 날짜 정규화 → "YYYY-MM-DD" | null ─────────────────────
// D-136: 달력에 없는 날(2026-02-31)은 null. 뒤에 붙은 시각은 뗀다.
function validDate(y: number, mo: number, da: number): string | null {
  if (!(y >= 1800 && y <= 2200) || mo < 1 || mo > 12 || da < 1 || da > daysInMonth(y, mo)) return null
  return y + '-' + pad2(mo) + '-' + pad2(da)
}

export function normDate(v: Cell): string | null {
  if (v == null) return null
  if (v instanceof Date && !isNaN(v.getTime())) return v.getFullYear() + '-' + pad2(v.getMonth() + 1) + '-' + pad2(v.getDate())
  const s = String(v)
    .trim()
    .replace(/[T\s]\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/, '')
  if (!s) return null
  if (/^\d{5}$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000)
    if (!isNaN(d.getTime())) return d.toISOString().split('T')[0]
  }
  let m = s
    .replace(/[.·/년월]/g, '-')
    .replace(/일/g, '')
    .replace(/\s+/g, '')
    .replace(/-+/g, '-')
    .replace(/-$/, '')
  if (/^\d{8}$/.test(m)) m = m.slice(0, 4) + '-' + m.slice(4, 6) + '-' + m.slice(6, 8)
  if (/^\d{6}$/.test(m)) {
    const yy = Number(m.slice(0, 2))
    const cur = new Date().getFullYear() % 100
    const century = yy <= cur ? 2000 : 1900
    m = century + yy + '-' + m.slice(2, 4) + '-' + m.slice(4, 6)
  }
  const mm = m.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (mm) return validDate(Number(mm[1]), Number(mm[2]), Number(mm[3]))
  return null
}

// ── 주민등록번호 → 생년월일/성별 도출 + 마스킹 ────────────
// 원본 RRN 은 반환하지 않는다.
export type GenderMF = 'M' | 'F'

export function deriveFromRRN(raw: Cell): { birthDate: string | null; gender: GenderMF | null } | null {
  const d = digitsOnly(raw)
  if (d.length < 7) return null
  const yy = d.slice(0, 2)
  const mm = d.slice(2, 4)
  const dd = d.slice(4, 6)
  const g = d.charAt(6)
  const century =
    '12'.indexOf(g) >= 0 ? 1900 : '34'.indexOf(g) >= 0 ? 2000 : '56'.indexOf(g) >= 0 ? 1900 : '78'.indexOf(g) >= 0 ? 2000 : g === '9' || g === '0' ? 1800 : null
  const gender: GenderMF | null = '13579'.indexOf(g) >= 0 ? 'M' : '02468'.indexOf(g) >= 0 ? 'F' : null
  // 9,0 보정 (9=남,0=여 는 위 규칙에 이미 포함)
  if (century === null) return { birthDate: null, gender: gender }
  const mo = Number(mm)
  const da = Number(dd)
  const birthDate = validDate(century + Number(yy), mo, da)
  return { birthDate: birthDate, gender: gender }
}

export function maskRRN(raw: Cell): string | null {
  const d = digitsOnly(raw)
  if (d.length >= 7) return d.slice(0, 6) + '-' + d.charAt(6) + '******'
  if (d.length === 6) return d.slice(0, 6) + '-*******'
  return null
}

// ── 나이 계산 (기준일 선택 가능) ─────────────────────────
export function calcAge(birthDate: string | null | undefined, baseDate?: Date | string | null): number | null {
  if (!birthDate) return null
  // D-136: 달력 날짜로 센다 (시간대에 따라 하루 밀리지 않게)
  const d = calcAgeDetailed(birthDate, baseDate || new Date())
  if (!d) return null
  const age = d.years
  return age >= 0 && age <= 120 ? age : null
}

function isLostStatus(raw: unknown): boolean {
  const s = String(raw || '')
  return /상실|퇴사|해지|탈퇴|종료/.test(s)
}

export interface InsFlags {
  np: boolean
  hi: boolean
  wc: boolean
  ei: boolean
}

export type RelKind = 'none' | 'ceo' | 'exec' | 'special'

/** 직원 후보 — 주민등록번호 원본은 어디에도 없다. */
export interface RosterEmployee {
  name: string
  birthDate: string | null
  gender: GenderMF | null
  rrnMasked: string | null
  hireDate: string | null
  loseDate: string | null
  statusRaw: string
  insuranceRaw: string
  workplace: string
  bizNo: string
  acqDates?: string[]
  multiDates?: boolean
  ins?: InsFlags
  insKnown?: InsFlags
  insCount?: number
  rel?: RelKind
}

/**
 * 주민번호·생년월일 칸 값이 무엇인가 (D-136).
 * 주민번호로 보는 것: ######-#######(가림 * 포함) · 붙은 13자리 · 앞 7자리(######-# 또는 #######).
 * 날짜로 보는 것: 1995-01-15 · 1995.01.15 · 19950115 · 엑셀 날짜(5자리) · 950115(6자리).
 * 예전에는 숫자 7자리 이상이면 모두 주민번호로 읽어 '1995-01-15' 가 엉뚱한 생년월일이 됐다.
 */
export function idCellKind(raw: Cell): 'rrn' | 'date' | 'none' {
  const s = String(raw == null ? '' : raw).trim()
  if (!s) return 'none'
  if (/^\d{6}\s*-\s*[0-9][0-9*xX●•○#]{0,6}$/.test(s)) return 'rrn'
  if (/^\d{13}$/.test(s) || /^\d{7}$/.test(s)) return 'rrn'
  if (normDate(s)) return 'date'
  return 'none'
}

// ── 명부 행 → 직원 객체 추출 (RRN 원본 미보관) ────────────
/**
 * D-215: 표(엑셀 · CSV) 명부의 '보험' 칸 → 보험별 가입 표시. 칸에 보험 이름이 하나라도 적혀 있으면 네 보험 모두 '파악됨'
 * (적히지 않은 보험은 미가입). 칸이 없거나 '가입 · Y' 처럼 어느 보험인지 모르면 아무것도 파악하지 않는다(미가입으로 단정하지 않음).
 */
export function insFromCell(raw: string): { ins?: InsFlags; insKnown?: InsFlags } {
  const t = (raw || '').replace(/\s+/g, '')
  const ins: InsFlags = { np: /국민|연금/.test(t), hi: /건강/.test(t), wc: /산재/.test(t), ei: /고용/.test(t) }
  if (!ins.np && !ins.hi && !ins.wc && !ins.ei) return {}
  return { ins, insKnown: { np: true, hi: true, wc: true, ei: true } }
}

export function extractEmployees(grid: Grid, det: RosterDetect): RosterEmployee[] {
  const map = det.map
  const h = det.headerIdx
  function cell(row: Cell[], key: RosterFieldKey): string {
    const i = map[key]
    return i == null || i < 0 ? '' : String(row[i] == null ? '' : row[i]).trim()
  }
  const out: RosterEmployee[] = []
  // D-215: '주민앞자리 · 생년월일6자리' 칸이면 짧은 숫자는 앞 0이 빠진 YYMMDD(엑셀이 010203 → 10203 으로 바꿈)
  const birthSix = map.rrn != null && map.rrn >= 0 && SIX_DIGIT_BIRTH_HEADER.test(String((grid[h] || [])[map.rrn] ?? ''))
  for (let i = h + 1; i < grid.length; i++) {
    const row = grid[i]
    if (!row || row.every((v) => String(v == null ? '' : v).trim() === '')) continue
    const name = cell(row, 'name')
    if (!name) continue
    if (/^(합계|소계|총계|계|total|합 계)$/i.test(name.replace(/\s+/g, ''))) continue

    const rrnRaw = cell(row, 'rrn')
    let birthDate: string | null = null
    let gender: GenderMF | null = null
    let rrnMasked: string | null = null
    const kind0 = idCellKind(rrnRaw)
    const kind = kind0 === 'none' && birthSix && /^\d{3,5}$/.test(rrnRaw) ? 'date' : kind0
    if (kind === 'rrn') {
      const der = deriveFromRRN(rrnRaw)
      if (der) {
        birthDate = der.birthDate
        gender = der.gender
      }
      rrnMasked = maskRRN(rrnRaw)
    } else if (kind === 'date') {
      // 생년월일(1995-01-15 · 19950115 · 엑셀 날짜) — 성별은 모른다
      // D-215: 생년월일 전용 읽기 — 5자리를 늘 엑셀 날짜 번호로 읽어 10203(2001-02-03)이 1927-12-07 이 되던 것
      birthDate = normBirthCell(rrnRaw, { sixDigit: birthSix }) ?? normDate(rrnRaw)
      rrnMasked = digitsOnly(rrnRaw).length === 6 ? maskRRN(rrnRaw) : null
    }
    // 성별 컬럼이 명시되어 있으면 우선
    const gc = cell(row, 'gender')
    if (/남|^m$|male/i.test(gc)) gender = 'M'
    else if (/여|^f$|female/i.test(gc)) gender = 'F'

    out.push({
      name: name,
      birthDate: birthDate, // 도출값(저장 안 함, 메모리 표시용)
      gender: gender, // 'M' | 'F' | null
      rrnMasked: rrnMasked, // 마스킹값만
      hireDate: normDate(cell(row, 'hireDate')),
      loseDate: normDate(cell(row, 'loseDate')),
      statusRaw: cell(row, 'status'),
      insuranceRaw: cell(row, 'insurance'),
      ...insFromCell(cell(row, 'insurance')),
      workplace: cell(row, 'workplace') || (det.meta && det.meta.workplace) || '',
      bizNo: cell(row, 'bizNo') || (det.meta && det.meta.bizNo) || '',
    })
    // rrnRaw/rd 는 이 블록을 벗어나면 참조되지 않음 → 원본 미보관
  }
  return out
}

// ── CSV/TSV 글자 → 격자 (xlsx 를 쓰지 않으므로 여기서 직접 나눈다) ──
export function textToGrid(text: string): Grid {
  const lines = String(text || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => l.trim() !== '')
  const useTab = lines.some((l) => l.indexOf('\t') >= 0)
  return lines.map((l) => (useTab ? l.split('\t') : splitCsvLine(l)).map((c) => c.trim()))
}

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"'
        i++
      } else quoted = !quoted
    } else if (ch === ',' && !quoted) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out
}

// 헤더/합계 등 직원명이 아닌 토큰
const PDF_NAME_STOP = ['성명', '합계', '소계', '총계', '사업장', '가입자', '보험료', '국민연금', '건강보험', '고용보험', '산재보험', '연번', '순번', '번호', '자격', '취득', '상실', '구분', '비고', '주민', '생년', '입사', '퇴사', '대상', '근로자', '피보험자', '사업주', '관리', '재직', '퇴직', '가입', '미가입', '해당', '없음', '여부', '국민', '건강', '산재', '연금', '상태', '성별', '취득일', '상실일', '가입일', '일자', '연월일', '보험']

// 한글 이름 후보 선택 (first=true: 앞에서 첫 토큰 / false: 뒤에서 마지막 토큰)
function pickKoreanName(s: string, first: boolean): string {
  const toks = String(s || '').match(/[가-힣]{2,4}/g)
  if (!toks) return ''
  if (first) {
    for (let i = 0; i < toks.length; i++) {
      if (PDF_NAME_STOP.indexOf(toks[i]) < 0) return toks[i]
    }
  } else {
    for (let j = toks.length - 1; j >= 0; j--) {
      if (PDF_NAME_STOP.indexOf(toks[j]) < 0) return toks[j]
    }
  }
  return ''
}

// 텍스트 정규화 — 깨진 공백/대시/별표/전각문자 정리(직원 후보 추출 전)
function normalizeRosterText(text: string): string {
  let t = String(text || '')
  t = t.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xff10 + 0x30)) // 전각숫자->반각
  // D-426 스캔 명부 — 주민번호 자리의 영문 O(OCR 이 0 을 O 로 읽음) → 0, '2024년 3월 1일' → 2024-03-01(자격취득일을 못 읽어 입사일이 비었다)
  t = t.replace(/([0-9Oo]{6})(\s*-\s*)([0-9Oo])([0-9Oo*]{5,6})/g, (m, a: string, sep: string, g: string, b: string) =>
    (a.match(/\d/g)?.length ?? 0) >= 3 && /[Oo]/.test(m) ? `${a.replace(/[Oo]/g, '0')}${sep}${g.replace(/[Oo]/g, '0')}${b.replace(/[Oo]/g, '0')}` : m)
  t = t.replace(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/g, (_m, y: string, mo: string, d: string) => `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`)
  t = t.replace(/[‐‑‒–—―−－ー]/g, '-') // 각종 하이픈/대시->'-'
  t = t.replace(/[＊∗⁎✱٭⁕]/g, '*') // 각종 별표/마스킹문자->'*'
  t = t.replace(/[ 　\t]/g, ' ') // 특수 공백 -> 일반 공백 (줄바꿈 유지)
  // PDF 추출 시 글자/숫자 사이에 끼는 공백(예: "6 1 0 8 2 3", "조 세 환", "2 0 2 5 . 0 8 . 0 1") 복원
  let prev: string
  do {
    prev = t
    t = t.replace(/(\d)[ ]+(\d)/g, '$1$2')
  } while (t !== prev) // 숫자 사이 공백
  t = t.replace(/(\d)[ ]*([.\-/])[ ]*(\d)/g, '$1$2$3') // 숫자-구분자-숫자(날짜/주민)
  do {
    prev = t
    t = t.replace(/([0-9*])[ ]+(\*)/g, '$1$2')
  } while (t !== prev) // 숫자/별표(마스킹) 사이 — D-136: 별표 뒤 숫자(다음 칸 날짜)는 붙이지 않는다
  do {
    prev = t
    t = t.replace(/([가-힣])[ ]+([가-힣])/g, '$1$2')
  } while (t !== prev) // 한글 글자 사이
  t = t.replace(/[ ]{2,}/g, ' ') // 다중 공백 정리
  return t
}

// 문자열에서 날짜 후보 추출 → ["YYYY-MM-DD", ...] (붙어 있어도 인식)
function extractDatesFrom(s: string): string[] {
  const out: string[] = []
  const re = /(\d{4})[.\-/]?\s?(\d{1,2})[.\-/]?\s?(\d{1,2})/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    const y = +m[1]
    const mo = +m[2]
    const da = +m[3]
    const v = validDate(y, mo, da)
    if (v) out.push(v)
  }
  return out
}
// 두 자리 연도 날짜(25.08.01 등) 보조 추출
function extractShortDatesFrom(s: string): string[] {
  const out: string[] = []
  const re = /(?:^|[^\d])(\d{2})[.\-/](\d{1,2})[.\-/](\d{1,2})(?![\d])/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    const yy = +m[1]
    const mo = +m[2]
    const da = +m[3]
    const cur = new Date().getFullYear() % 100
    const cen = yy <= cur ? 2000 : 1900
    const v = validDate(cen + yy, mo, da)
    if (v) out.push(v)
  }
  return out
}

// 보험 칸(국민/건강/산재/고용 순) 토큰 파싱 — 날짜 또는 '-'(미가입/공란)
// 날짜를 먼저 매칭해 날짜 내부 '-'(YYYY-MM-DD)와 충돌하지 않게 한다. 최대 4칸.
function parseInsSlots(s: string): { on: boolean; date: string | null }[] {
  const re = /(\d{4}[.\-/]?\d{1,2}[.\-/]?\d{1,2})|(-)/g
  const slots: { on: boolean; date: string | null }[] = []
  let mm: RegExpExecArray | null
  while ((mm = re.exec(s)) && slots.length < 4) {
    if (mm[1]) {
      const nd = normDate(mm[1])
      slots.push({ on: !!nd, date: nd })
    } else {
      slots.push({ on: false, date: null })
    }
  }
  return slots
}

// 명부 발급일시/출력일시 추출 → "YYYY-MM-DD" | null
function extractIssueDate(t: string): string | null {
  const m = String(t || '').match(/(?:발급일시|발급일자|발급일|출력일시|출력일|기준일)[^0-9]{0,8}(\d{4})[.\-/]?(\d{1,2})[.\-/]?(\d{1,2})/)
  if (!m) return null
  return normDate(m[1] + '-' + m[2] + '-' + m[3])
}

// 텍스트 전체에서 사업장명/사업자번호 추정
function extractMetaFromText(t: string): RosterMeta {
  let workplace = ''
  let bizNo = ''
  const bm = t.match(/(?<![\d-])\d{3}-\d{2}-\d{5}(?!\d)/)
  if (bm) bizNo = bm[0]
  // 제목 '사업장 가입자 명부' 를 사업장 이름으로 읽지 않는다 — '사업장명(칭)' 이 붙은 것이 먼저
  for (const re of [/사업장\s*(?:명칭|명)\s*[:：]?\s*([가-힣A-Za-z0-9()㈜]{2,30}(?:\s?(?:주식회사|\(주\)))?)/g, /사업장\s*[:：]?\s*([가-힣A-Za-z0-9()㈜]{2,30})/g]) {
    for (const wm of t.matchAll(re)) {
      const v = wm[1].split(/사업자|사업장|관리번호|등록번호/)[0].trim()
      if (v && !/^명|가입자|명부|관리|번호|소재지|주소/.test(v)) {
        workplace = v
        break
      }
    }
    if (workplace) break
  }
  return { workplace: workplace, bizNo: bizNo, issueDate: extractIssueDate(t) }
}

export interface RosterTextResult {
  employees: RosterEmployee[]
  meta: RosterMeta
  missingCount: number
  stats: { rawLen: number; normLen: number; rrnCount: number; dateCount: number; candCount: number; preview: string; textLen: number }
}

// ── 텍스트(검수/붙여넣기/PDF) → 직원 후보 (주민번호 패턴 중심, 원본 미보관) ──
// 공백/줄바꿈/표 구조가 깨져도, 주민번호 패턴을 앵커로 직원 후보를 분리한다.
// 반환: { employees, meta, missingCount, stats:{textLen,rrnCount,dateCount,candCount} }
export function parseRosterText(text: string): RosterTextResult {
  const raw = String(text || '')
  const norm = normalizeRosterText(raw)
  const meta = extractMetaFromText(norm)
  const emps: RosterEmployee[] = []

  // 주민번호 앵커: 6자리-(성별1자리)+(뒤 6자리 숫자/마스킹 · 끝이면 5자리).
  // 뒤를 5자 이상 요구해 사업자등록번호(\d{3}-\d{2}-\d{5}) 연속열을 직원으로 오인하지 않게 함.
  // D-136: 뒷자리를 딱 6자리만 먹는다 — 예전 {5,7} 은 뒤에 붙은 날짜의 첫 숫자까지 먹어 입사일이 깨졌다.
  const rrnRe = /(\d{6})\s*-\s*([0-9])(\d{6}|\*{6}|\*{5}(?!\*)|[0-9*]{6}|[0-9*]{5}(?![0-9*]))/g
  const anchors: { index: number; end: number; front: string; gender: string }[] = []
  let m: RegExpExecArray | null
  while ((m = rrnRe.exec(norm))) {
    anchors.push({ index: m.index, end: rrnRe.lastIndex, front: m[1], gender: m[2] })
  }

  // D-136: 배치 판별 — '이름 → 주민번호' 인지 '주민번호 → 이름' 인지.
  // 주민번호 바로 앞(같은 칸 사이)에 이름이 붙은 줄이 바로 뒤에 붙은 줄보다 많으면 '이름 먼저' 로 본다.
  const nameBeforeRe = /(?:^|[^가-힣])([가-힣]{2,4})[\s()]*$/
  const nameAfterRe = /^\s*([가-힣]{2,4})(?![가-힣])/
  const adj = anchors.map((a, i) => {
    const prevEnd = i > 0 ? anchors[i - 1].end : 0
    const nextStart = i + 1 < anchors.length ? anchors[i + 1].index : norm.length
    const headSeg = norm.slice(prevEnd, a.index)
    const tailSeg = norm.slice(a.end, nextStart)
    const bm = headSeg.match(nameBeforeRe)
    const am = tailSeg.match(nameAfterRe)
    const before = bm && PDF_NAME_STOP.indexOf(bm[1]) < 0 ? { name: bm[1], start: prevEnd + headSeg.lastIndexOf(bm[1]) } : null
    const after = am && PDF_NAME_STOP.indexOf(am[1]) < 0 ? am[1] : ''
    return { before, after }
  })
  const nameFirst = adj.filter((x) => x.before).length > adj.filter((x) => x.after).length

  let totalDates = 0
  if (anchors.length) {
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i]
      const headStart = i > 0 ? anchors[i - 1].end : 0
      let tailEnd = i + 1 < anchors.length ? anchors[i + 1].index : norm.length
      // 이름 먼저: 다음 사람 칸은 그 사람 이름에서 시작한다
      if (nameFirst && i + 1 < anchors.length && adj[i + 1].before) tailEnd = (adj[i + 1].before as { start: number }).start
      const tail = norm.slice(a.end, tailEnd)
      // 이름 먼저 배치에서 앞쪽 글자는 앞사람 칸이다 → 날짜 폴백에 쓰지 않는다
      const head = nameFirst ? '' : norm.slice(headStart, a.index)
      const name = nameFirst
        ? adj[i].before?.name || pickKoreanName(norm.slice(headStart, a.index), false)
        : // 이름: 주민번호 뒤(첫 한글) 우선 → 없으면 앞쪽(가까운 마지막 한글)
          pickKoreanName(tail, true) || pickKoreanName(head, false)
      // 보험 칸(국민/건강/산재/고용) 파싱 — 이름(앞쪽 한글) 제거 후 날짜/'-' 순서대로
      const afterName = tail.replace(/^[가-힣()\s.·]+/, '')
      const slots = parseInsSlots(afterName.length ? afterName : tail)
      let dateList = slots.filter((s) => s.on).map((s) => s.date as string)
      if (!dateList.length) {
        // 폴백: 칸 인식 실패 시 날짜만이라도
        dateList = extractDatesFrom(tail)
        if (!dateList.length) dateList = extractShortDatesFrom(tail)
        if (!dateList.length) dateList = extractDatesFrom(head)
      }
      totalDates += dateList.length
      const der = deriveFromRRN(a.front + a.gender) || { birthDate: null, gender: null }
      const uniqDates: string[] = []
      dateList.forEach((d) => {
        if (uniqDates.indexOf(d) < 0) uniqDates.push(d)
      })
      // 보험 ON/OFF 매핑 (칸 순서: 국민 np · 건강 hi · 산재 wc · 고용 ei)
      const ins: InsFlags = {
        np: !!(slots[0] && slots[0].on),
        hi: !!(slots[1] && slots[1].on),
        wc: !!(slots[2] && slots[2].on),
        ei: !!(slots[3] && slots[3].on),
      }
      // 칸 자체가 안 보이면(미파악) 확인 필요로 구분
      const insKnown: InsFlags = { np: slots.length >= 1, hi: slots.length >= 2, wc: slots.length >= 3, ei: slots.length >= 4 }
      let firstOn: string | null = null
      for (let si = 0; si < slots.length; si++) {
        if (slots[si].on) {
          firstOn = slots[si].date
          break
        }
      }
      emps.push({
        name: name || '(이름 확인 필요)',
        birthDate: der.birthDate,
        gender: der.gender,
        rrnMasked: a.front + '-' + a.gender + '******', // 원본 뒷자리 미보관
        hireDate: firstOn || uniqDates[0] || null,
        loseDate: null,
        acqDates: uniqDates, // 취득일 후보(중복 제거)
        multiDates: uniqDates.length > 1,
        ins: ins, // 보험별 가입 추정(칸 위치 기준)
        insKnown: insKnown, // 칸이 파악된 보험만 true
        insCount: dateList.length,
        statusRaw: /상실|퇴사|해지|종료/.test(tail) ? '상실' : '취득',
        insuranceRaw: [ins.np ? '국민' : '', ins.hi ? '건강' : '', ins.wc ? '산재' : '', ins.ei ? '고용' : ''].filter(Boolean).join('·'),
        workplace: meta.workplace || '',
        bizNo: meta.bizNo || '',
      })
      // a.front/a.gender 외 주민번호 뒷자리는 어디에도 저장하지 않음
    }
  } else {
    // 주민번호가 전혀 없을 때: 생년월일(6/8자리)+한글이름 후보를 보수적으로 탐지
    const lines = norm
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    lines.forEach((line) => {
      if (/사업자|관리번호|등록번호|발급|사업장|보험료|합계|소계|총계/.test(line)) return // 헤더/사업자정보 줄 제외
      const bm2 = line.match(/(?:^|[^\d])((?:19|20)\d{6}|\d{6})(?![\d])/)
      if (!bm2) return // 생년월일 후보 없으면 직원행으로 보지 않음
      const bd = normDate(bm2[1])
      if (!bd) return // 유효 생년월일 아니면 제외(사업자번호 등 오인 방지)
      const nm = pickKoreanName(line.replace(bm2[1], ' '), true)
      const ds = extractDatesFrom(line.replace(bm2[1], ' '))
      totalDates += ds.length
      emps.push({
        name: nm || '(이름 확인 필요)',
        birthDate: bd,
        gender: null,
        rrnMasked: null,
        hireDate: ds[0] || null,
        loseDate: null,
        acqDates: ds,
        multiDates: ds.length > 1,
        ins: { np: false, hi: false, wc: false, ei: false },
        insKnown: { np: false, hi: false, wc: false, ei: false },
        insCount: ds.length,
        statusRaw: /상실|퇴사/.test(line) ? '상실' : '취득',
        insuranceRaw: '',
        workplace: meta.workplace || '',
        bizNo: meta.bizNo || '',
      })
    })
  }

  const missing = emps.filter((e) => e.name === '(이름 확인 필요)' || !e.birthDate || !e.hireDate).length
  // 미리보기는 전체 주민번호가 있어도 마스킹해서만 노출
  const preview = maskFullRrnInText(norm).replace(/\s+/g, ' ').slice(0, 180)
  return {
    employees: emps,
    meta: meta,
    missingCount: missing,
    stats: {
      rawLen: raw.length,
      normLen: norm.length,
      rrnCount: anchors.length,
      dateCount: totalDates,
      candCount: emps.length,
      preview: preview,
      // 호환용 별칭
      textLen: raw.length,
    },
  }
}

// 텍스트 내 전체 주민번호(뒤 7자리 노출)를 마스킹 (미리보기/로그 안전용)
export function maskFullRrnInText(s: string): string {
  return String(s || '').replace(/(\d{6})\s*-\s*([0-9])[0-9]{6}/g, '$1-$2******')
}

// (호환) 줄 배열 → 직원 후보. 내부적으로 텍스트 파서를 사용.
export function parsePdfRosterLines(lines: string[]): RosterTextResult {
  return parseRosterText((lines || []).join('\n'))
}

// 사용자가 검수·붙여넣기한 텍스트 → 직원 후보 추출 (텍스트 파서 사용)
export function parseTextRoster(text: string): RosterTextResult {
  return parseRosterText(text)
}

/**
 * D-302 표(엑셀 칸이 탭으로 나뉜 글)로 온 명부 — 상실일 · 상태 칸이 있으면 머리줄로 칸을 찾아 읽는다(그만둔 사람 · 그만둔 날까지).
 * 서류 올리기(맞춤 추천)가 쓴다 — 예전에는 주민번호 읽기만 써서 엑셀 명부의 상실일 칸을 못 읽었다(그만둔 사람도 재직으로 셈).
 * 상실 칸이 없거나 주민번호로 찾은 사람보다 적게 나오면 예전 그대로 주민번호 읽기. 보험 가입 칸 · 발급일은 주민번호 읽기에서 가져온다.
 */
export function parseRosterTable(text: string): RosterTextResult {
  const byText = parseRosterText(text)
  if (text.indexOf('\t') < 0) return byText
  const grid = textToGrid(text)
  if (grid.length < 2) return byText
  const det = detectRoster(grid)
  const has = (k: RosterFieldKey) => det.map[k] != null && det.map[k] >= 0
  if (!has('name') || !has('hireDate') || !(has('loseDate') || has('status'))) return byText
  const emps = extractEmployees(grid, det).filter((e) => e.birthDate || e.hireDate)
  if (!emps.length || emps.filter((e) => e.birthDate).length < byText.employees.length) return byText
  const merged = emps.map((e) => {
    if (e.insKnown && Object.values(e.insKnown).some(Boolean)) return e
    const t = byText.employees.find((x) => x.name === e.name && x.birthDate === e.birthDate)
    return t?.insKnown ? { ...e, ins: t.ins, insKnown: t.insKnown, insCount: t.insCount, insuranceRaw: e.insuranceRaw || t.insuranceRaw } : e
  })
  const missing = merged.filter((e) => !e.birthDate || !e.hireDate).length
  return {
    employees: merged,
    meta: { workplace: det.meta.workplace || byText.meta.workplace, bizNo: det.meta.bizNo || byText.meta.bizNo, issueDate: byText.meta.issueDate ?? null },
    missingCount: missing,
    stats: { ...byText.stats, candCount: merged.length },
  }
}

export function isYouthAge(age: number | null): boolean {
  return age != null && age >= 15 && age <= 34
}
export function isSeniorAge(age: number | null): boolean {
  return age != null && age >= 60
}

export interface Candidate {
  key: string
  level: LevelKey
  note: string
}

export interface EmployeeDiag {
  age: number | null
  /** 입사일 기준 만 나이 (청년 판정에 쓴다 · D-136) */
  hireAge: number | null
  isYouth: boolean
  isSenior: boolean
  isFemale: boolean
  recentHire: boolean
  active: boolean
  eiOn: boolean
  wcOn: boolean
  eiNeedsCheck: boolean
  wcNeedsCheck: boolean
  insPartial: boolean
  insMissingCount: number
  onlyNpHi: boolean
  insKnown: Partial<InsFlags>
  rel: RelKind
  relMarked: boolean
  relSuspect: boolean
  relCheck: boolean
  candidates: Candidate[]
  /** D-137: 나이 · 성별로는 맞지만 입사일로 보아 새로 신청할 수 없어 뺀 것(기한 지남 · 채용 전 약정 필요) — 후보 수 · 예상액에 넣지 않는다 */
  expired: Candidate[]
}

// ── 직원별 지원금 후보 1차 분류 ───────────────────────────
// opts: { baseDate, year }
export function classifyEmployee(emp: RosterEmployee, opts?: { baseDate?: Date | string; year?: number }): EmployeeDiag {
  const o = opts || {}
  const base = o.baseDate || new Date()
  const age = calcAge(emp.birthDate, base)
  // D-136: 청년은 '입사일' 기준 나이로 본다 (오늘 나이로 보면 입사 때 청년이던 사람이 빠지고, 그 반대도 생긴다).
  //        입사일을 모르면 기준일 나이로 보되 문구에 적는다. 명부에는 병역 기간이 없어 가산하지 않는다.
  const hireKnown = !!parseYMD(emp.hireDate)
  const hireAge = hireKnown ? calcAge(emp.birthDate, emp.hireDate) : age
  const youth = isYouthAge(hireAge) && youthAgeAt(emp.birthDate, hireKnown ? emp.hireDate : base, 0).ok
  const senior = isSeniorAge(age)
  const female = emp.gender === 'F'
  const bd0 = parseYMD(base)
  // 상태 칸이 없고 상실일만 있는 명부도 있다 — 상실일이 기준일 이전이면 퇴사자로 본다(앞날의 상실일은 아직 재직)
  const loseYmd = parseYMD(emp.loseDate)
  const lostByDate = !!(loseYmd && bd0 && Date.UTC(loseYmd.y, loseYmd.m - 1, loseYmd.d) <= Date.UTC(bd0.y, bd0.m - 1, bd0.d))
  const active = !isLostStatus(emp.statusRaw) && !lostByDate

  let recentHire = false
  const hd = parseYMD(emp.hireDate)
  const bd = parseYMD(base)
  if (hd && bd) {
    const diff = (Date.UTC(bd.y, bd.m - 1, bd.d) - Date.UTC(hd.y, hd.m - 1, hd.d)) / 86400000
    recentHire = diff >= 0 && diff <= 400 // 약 13개월 이내 입사 추정
  }

  // 고용보험 가입 여부 추정: ON / OFF(확인필요) / unknown(칸 미파악)
  const ins: Partial<InsFlags> = emp.ins || {}
  const insKnown: Partial<InsFlags> = emp.insKnown || {}
  const eiOn = !!ins.ei
  const wcOn = !!ins.wc
  const eiNeedsCheck = !eiOn // 고용보험 OFF 또는 미파악 → 확인 필요
  const wcNeedsCheck = !wcOn
  /**
   * D-215: 후보 단계는 '미가입으로 확인된' 경우에만 낮춘다 — 표(엑셀 · CSV) 명부처럼 보험 칸이 없으면 모르는 것이지 미가입이 아니다.
   *   예전: 보험 칸이 없는 명부는 모두 '고용보험 미가입' 처럼 다뤄 청년이 전부 '추가자료 필요' 로 빠지고 '후보 지원금 0건' 이 됐다.
   */
  const eiKnownOff = !!insKnown.ei && !eiOn
  const eiNote = eiKnownOff ? ' · 고용보험 미가입으로 보임 — 피보험자격 확인 필요(미가입이면 대상 아님)' : eiNeedsCheck ? ' · 고용보험 가입 여부 확인 필요' : ''

  // 특수관계자/대표자/임원: 사용자가 표시했거나, 연금·건강만 있고 고용·산재 없는 경우 의심
  const rel: RelKind = emp.rel || 'none' // none|ceo|exec|special
  const relMarked = rel === 'ceo' || rel === 'exec' || rel === 'special'
  // 4대보험 중 2개 이상 미가입(체크 안 됨)이면 특수관계자/대표자/임원 의심
  const insMissingCount = [ins.np, ins.hi, ins.wc, ins.ei].filter((b) => !b).length
  // D-215: 칸이 파악된 보험 중 미가입만 센다(보험 칸이 없는 명부의 직원 전부를 '특수관계자 의심' 으로 만들지 않게)
  const insKnownMissing = (['np', 'hi', 'wc', 'ei'] as const).filter((k) => insKnown[k] && !ins[k]).length
  const relSuspect = insKnownMissing >= 2
  const relNote = relMarked
    ? ' · 대표자/임원/특수관계자 표시됨 → 지원금 대상 제한 가능성(판단 제한)'
    : relSuspect
      ? ' · 특수관계자·대표자·임원 여부 확인 필요(지원금 대상 제한 가능성)'
      : ''

  const cands: Candidate[] = []
  const expired: Candidate[] = []
  /**
   * D-137: 입사일로 본 신청 기간 — 지났거나(청년도약 입사 3개월 · 고용촉진 12개월) 채용 전 약정이 필요한 지원금(새일 · 시니어 인턴)이면
   * 후보가 아니라 '뺀 것' 으로. 입사일을 모르면 '추가자료 필요' 로만(후보 수 · 예상액에 넣지 않음).
   */
  function push(c: Candidate): void {
    const w = hireWindowOf(c.key, emp.hireDate, base)
    if (hireWindowBlocks(w)) {
      expired.push({ key: c.key, level: 'more', note: w.text })
      return
    }
    if (w.state === 'unknown') {
      cands.push({ key: c.key, level: 'more', note: c.note + ' · ' + w.text })
      return
    }
    cands.push(w.state === 'open' ? { ...c, note: c.note + ' · ' + w.text } : c)
  }
  function lvl(base2: LevelKey): LevelKey {
    return relMarked ? 'more' : base2
  }
  const ageBasis = hireKnown ? '입사일 기준 ' : ''
  if (youth)
    push({
      key: 'youth_jump',
      level: lvl(eiKnownOff ? 'more' : 'check'),
      note: '청년 연령(' + ageBasis + '만 ' + hireAge + '세) 1차 해당 · 취업애로청년 요건 확인 필요' + eiNote + relNote,
    })
  else if (emp.gender === 'M' && hireAge != null && hireAge >= 35 && hireAge <= 39)
    push({ key: 'youth_jump', level: 'more', note: '★ ' + ageBasis + '만 ' + hireAge + '세 — 병역 복무기간(최대 6년)을 빼면 청년일 수 있음 · 복무기간 확인 필요' + eiNote + relNote })
  // 고용촉진장려금은 명부만으로는 대상(취업지원프로그램 이수 등)을 알 수 없다 — 입사 12개월 안인 사람만 '추가자료 필요' 로
  // (나이 · 성별 조건이 없는 지원금이라 기한이 지난 직원은 '뺀 것' 으로도 세지 않는다 — 오래 다닌 직원 전부가 뜨면 소음)
  if (hireKnown && !hireWindowBlocks(hireWindowOf('emp_promo', emp.hireDate, base))) push({ key: 'emp_promo', level: 'more', note: '신규 입사 · 취업취약계층·취업지원프로그램 이수 등 추가자료 필요' + eiNote + relNote })
  if (senior) {
    push({ key: 'senior_continue', level: lvl('check'), note: '고령 연령(만 ' + age + '세) 1차 해당 · 정년·계속고용제도·취업규칙 확인 필요' + eiNote + relNote })
    push({ key: 'senior_intern', level: lvl(eiKnownOff ? 'more' : 'check'), note: '고령 연령 1차 해당 · 참여기관·사업요건 확인 필요' + eiNote + relNote })
  }
  if (female && age != null && age >= 20 && age <= 59) push({ key: 'saeil_women', level: lvl('check'), note: '여성 1차 해당 · 경력단절 여부·새일센터 연계 확인 필요' + eiNote + relNote })

  return {
    age: age,
    hireAge: hireAge,
    isYouth: youth,
    isSenior: senior,
    isFemale: female,
    recentHire: recentHire,
    active: active,
    eiOn: eiOn,
    wcOn: wcOn,
    eiNeedsCheck: eiNeedsCheck,
    wcNeedsCheck: wcNeedsCheck,
    insPartial: !(ins.np && ins.hi && ins.wc && ins.ei),
    insMissingCount: insMissingCount,
    onlyNpHi: !!(ins.np && ins.hi && !ins.ei && !ins.wc),
    insKnown: insKnown,
    rel: rel,
    relMarked: relMarked,
    relSuspect: relSuspect,
    relCheck: relMarked || relSuspect,
    candidates: cands,
    expired: expired,
  }
}

export interface SubsidySummaryRow {
  key: string
  name: string
  site: string
  likely: number
  check: number
  more: number
  candidateCount: number
  /** D-137: 나이 · 성별은 맞지만 입사일로 보아 새로 신청할 수 없어 뺀 사람 수 */
  expired: number
  note: string
  level: LevelKey
  confidence: ConfidenceKey
  confReason: string
  docs: string[]
}

export interface RosterAnalysis {
  rows: { emp: RosterEmployee; diag: EmployeeDiag }[]
  counts: { totalEmp: number; youthCount: number; seniorCount: number; generalCount: number; newHireCount: number; activeCount: number }
  subsidySummary: SubsidySummaryRow[]
  candidateSubsidyCount: number
  checkItemCount: number
  eiCheckCount: number
  wcCheckCount: number
  partialInsCount: number
  relCheckCount: number
}

// ── 전체 분석 (직원 목록 → 진단 결과) ─────────────────────
// 반환: { rows:[{emp,diag}], counts, subsidySummary, ... }
export function analyzeRoster(employees: RosterEmployee[], opts?: { baseDate?: Date | string; year?: number }): RosterAnalysis {
  const o = opts || {}
  const base = o.baseDate || new Date()
  const year = o.year || new Date(base).getFullYear()

  const rows = employees.map((e) => ({ emp: e, diag: classifyEmployee(e, { baseDate: base, year: year }) }))
  const activeRows = rows.filter((r) => r.diag.active)

  const totalEmp = rows.length
  const youthCount = activeRows.filter((r) => r.diag.isYouth).length
  const seniorCount = activeRows.filter((r) => r.diag.isSenior).length
  const generalCount = Math.max(0, activeRows.length - youthCount)
  const newHireCount = activeRows.filter((r) => r.diag.recentHire).length

  // 지원금별 요약 — 재직 추정 직원만 집계(퇴사/상실 추정 제외)
  const summary: SubsidySummaryRow[] = SUBSIDY_DEFS.map((d) => {
    let likely = 0
    let check = 0
    let more = 0
    let expired = 0
    activeRows.forEach((r) => {
      if (r.diag.expired.some((x) => x.key === d.key)) expired++
      const c = r.diag.candidates.find((x) => x.key === d.key)
      if (!c) return
      if (c.level === 'likely') likely++
      else if (c.level === 'check') check++
      else if (c.level === 'more') more++
    })
    const note = d.basis
    const level: LevelKey = d.key === 'parental' ? 'more' : likely > 0 ? 'likely' : check > 0 ? 'check' : more > 0 ? 'more' : 'unknown'
    return { key: d.key, name: d.name, site: d.site, likely: likely, check: check, more: more, candidateCount: likely + check, expired: expired, note: note, level: level, confidence: d.confidence, confReason: d.confReason, docs: d.docs || [] }
  })

  // 후보 건수 / 확인 필요 항목 수 (재직 추정 기준)
  const candidateSubsidyCount = summary.filter((s) => s.candidateCount > 0).length
  const checkItemCount = activeRows.reduce((acc, r) => acc + r.diag.candidates.filter((c) => c.level === 'check' || c.level === 'more').length, 0)

  // 보험 확인 필요 인원 집계(재직 추정 기준)
  const eiCheckCount = activeRows.filter((r) => r.diag.eiNeedsCheck).length
  const wcCheckCount = activeRows.filter((r) => r.diag.wcNeedsCheck).length
  const partialInsCount = activeRows.filter((r) => r.diag.insPartial).length
  const relCheckCount = activeRows.filter((r) => r.diag.relCheck).length

  return {
    rows: rows,
    counts: { totalEmp: totalEmp, youthCount: youthCount, seniorCount: seniorCount, generalCount: generalCount, newHireCount: newHireCount, activeCount: activeRows.length },
    subsidySummary: summary,
    candidateSubsidyCount: candidateSubsidyCount,
    checkItemCount: checkItemCount,
    eiCheckCount: eiCheckCount,
    wcCheckCount: wcCheckCount,
    partialInsCount: partialInsCount,
    relCheckCount: relCheckCount,
  }
}

// ── 지원금 1인당 최대 예상 금액 (만원, "최대 가능 추정" · 법령·요건에 따라 상이) ──
// 영업용 "조건 충족 시 최대 예상" 표시에만 사용. 확정 금액 아님.
// D-136: 예전엔 여기만 따로 적은 숫자(청년도약 1,200만 · 시니어 인턴 240만 · 새일 380만)가 규칙표(720만 · 550만 · 400만)와
//        달랐다. 이제 규칙표(programs.ts) 총액 하나만 쓴다. 규칙표 숫자 자체도 공고로 확인해야 한다(★).
const manOf = (id: string) => Math.round((DEFAULT_PROGRAMS[id]?.totalAmount || 0) / 10000)
export const SUBSIDY_MAX_PER_PERSON: Record<string, number> = {
  youth_jump: manOf('youth_jump'), // 기업 지원분 (청년 본인 근속인센티브는 기업 몫이 아니라 넣지 않는다)
  emp_promo: manOf('emp_promo'),
  senior_continue: manOf('senior_continue'),
  senior_intern: manOf('senior_intern'),
  saeil_women: manOf('saeil_women'),
  parental: 0,
}
export const SUBSIDY_ESTIMATE_NOTE = '★ 규칙표 총액 기준 추정 · 공고로 확인'
// 지원금별 후보(candidateCount) 기준 최대 예상 지원금 총액(원). "최대 가능 추정".
// D-334 region(회사 지역) 금액 · 모르면 수도권 금액(작게)으로 센다 — 셈은 programs.ts 한 곳.
export function estimateSubsidyTotal(summary: readonly SubsidySummaryRow[] | null | undefined, region?: '수도권' | '비수도권' | null): number {
  return rosterSubsidyTotal(summary, region)
}

// ── D-302 명부 날짜로 상시근로자 수(해마다 매월 말 평균) ─────
// 통합고용세액공제는 '그 해 매월 말 상시근로자 수의 합 ÷ 개월 수(100분의 1 미만 버림)' 를 작년과 견준다.
// 명부의 입사(자격 취득)일 · 퇴사(자격 상실)일로 작년 12달과 올해를 센다 — 서류만 올려도 전년 인원을 넣지 않고 계산되게.
//  - 올해는 명부 날짜(발급일, 없으면 오늘)까지 실제로 세고, 그 뒤 달은 '그날 인원이 12월까지 그대로' 로 본다.
//  - 빼는 사람: 대표 · 임원 표시 · 고용보험이 없다고 나온 사람(대표 · 임원으로 보임) · 입사일 모름 · 그만둔 날을 모르는 상실자.
//  - 청년 등: 입사 때 만 15~34세(명부 진단과 같은 기준) 또는 그 달 말 만 60세 이상. 장애인 · 경력단절 여성 · 병역 · 계약직은 모른다(★ 세무사).
//  - 상실 날짜가 하나도 없는 명부(지금 직원만)면 basis 'current' — 작년에 그만둔 사람이 빠져 작년 인원이 적게 잡힐 수 있다.

const floor2 = (n: number) => Math.floor(n * 100 + 1e-9) / 100

export function rosterHeadcount(employees: readonly RosterEmployee[], opts?: { baseDate?: Date | string; issueDate?: string | null }): RosterHeadcount | null {
  const o = opts || {}
  const base = parseYMD(o.baseDate || new Date())
  if (!base) return null
  const iss = parseYMD(o.issueDate)
  const baseStr = base.y + '-' + pad2(base.m) + '-' + pad2(base.d)
  const issStr = iss ? iss.y + '-' + pad2(iss.m) + '-' + pad2(iss.d) : ''
  const asOf = issStr && issStr < baseStr ? issStr : baseStr
  const excluded = { rel: 0, noEi: 0, noHire: 0, lostNoDate: 0 }
  const people: { hire: string; lose: string | null; birth: string | null; youthAtHire: boolean }[] = []
  for (const e of employees) {
    if (e.rel === 'ceo' || e.rel === 'exec' || e.rel === 'special') {
      excluded.rel++
      continue
    }
    if (e.insKnown?.ei && !e.ins?.ei) {
      excluded.noEi++
      continue
    }
    const hire = parseYMD(e.hireDate) ? normDate(e.hireDate) : null
    if (!hire) {
      excluded.noHire++
      continue
    }
    const lose = e.loseDate ? normDate(e.loseDate) : null
    if (!lose && isLostStatus(e.statusRaw)) {
      excluded.lostNoDate++
      continue
    }
    const hireAge = calcAge(e.birthDate, hire)
    people.push({ hire, lose, birth: e.birthDate, youthAtHire: isYouthAge(hireAge) && youthAgeAt(e.birthDate, hire, 0).ok })
  }
  if (!people.length) return null
  const at = (date: string) => {
    let total = 0
    let youth = 0
    for (const p of people) {
      if (p.hire > date || (p.lose != null && p.lose <= date)) continue
      total++
      if (p.youthAtHire || isSeniorAge(calcAge(p.birth, date))) youth++
    }
    return { total, youth }
  }
  const yearOf = (y: number): YearHeadcount => {
    let total = 0
    let youth = 0
    let actualMonths = 0
    for (let m = 1; m <= 12; m++) {
      const end = y + '-' + pad2(m) + '-' + pad2(daysInMonth(y, m))
      const actual = end <= asOf
      if (actual) actualMonths++
      const c = at(actual ? end : asOf)
      total += c.total
      youth += c.youth
    }
    return { year: y, total: floor2(total / 12), youth: floor2(youth / 12), actualMonths }
  }
  const y = Number(asOf.slice(0, 4))
  return {
    asOf,
    prev: yearOf(y - 1),
    cur: yearOf(y),
    basis: people.some((p) => p.lose != null) ? 'history' : 'current',
    counted: people.length,
    excluded,
  }
}

// ── 세액공제 확인 필요 체크리스트(고정) ───────────────────
export const TAX_CHECKLIST: readonly string[] = [
  '전년도 평균 상시근로자 수 확인',
  '월별 상시근로자 수 산정(평균) 확인',
  '기간 중 퇴사자 여부 확인',
  '특수관계인(친족 등) 제외 여부 확인',
  '소비성 서비스업 등 제외 업종 여부 확인',
  '최저한세·중복공제 적용 여부 확인',
  '세무대리인(세무사) 최종 검토 필요',
]

export interface CopyTextCtx {
  company?: string
  totalEmp?: number
  youthCount?: number
  seniorCount?: number
  eiCheckCount?: number
  wcCheckCount?: number
  partialInsCount?: number
  relCheckCount?: number
  candidateSubsidyCount?: number
  estimate?: TaxCreditResult | null
  issueDate?: string | null
  staleText?: string | null
}

// ── 결과 요약 복사 문구 (민감정보 미포함 · 직원별 정보 미포함) ──
export function buildCopyText(ctx?: CopyTextCtx | null): string {
  const c = ctx || {}
  const company = c.company ? c.company + ' ' : ''
  const lines: string[] = []
  lines.push(company + '4대보험 명부 1차 검토 결과')
  lines.push('')
  lines.push('· 총 인원: ' + c.totalEmp + '명')
  lines.push('· 청년 추정: ' + c.youthCount + '명')
  if (c.seniorCount) lines.push('· 고령(만 60세+) 추정: ' + c.seniorCount + '명')
  lines.push('· 고용보험 확인 필요: ' + (c.eiCheckCount || 0) + '명')
  lines.push('· 산재보험 확인 필요: ' + (c.wcCheckCount || 0) + '명')
  lines.push('· 일부 보험 확인 필요: ' + (c.partialInsCount || 0) + '명')
  lines.push('· 특수관계자/임원 여부 확인 필요: ' + (c.relCheckCount || 0) + '명')
  lines.push('· 1차 검토 후보: ' + c.candidateSubsidyCount + '건')
  if (c.estimate && c.estimate.computable && c.estimate.creditTotal != null) {
    lines.push('· 통합고용세액공제 예상: 입력값 기준 약 ' + formatWon(c.estimate.creditTotal) + ' (1차 추정 · 확정 아님)')
  } else {
    lines.push('· 통합고용세액공제 예상: 전년도 인원·소재지 입력 후 검토 가능')
  }
  if (c.estimate && c.estimate.overYouth) {
    lines.push('· ⚠ 주의: 청년 등 증가분이 전체 증가분보다 큼 → 입력값(전년도 청년 수/올해 상시) 재확인 필요')
  }
  if (c.issueDate) lines.push('· 명부 발급일: ' + c.issueDate + (c.staleText ? ' (' + c.staleText + ')' : ''))
  lines.push('· 추가 확인자료(요건에 따라): 고용보험 이력, 근로계약서, 급여대장, 월별 상시근로자 수, 특수관계자/임원 여부 확인')
  lines.push('')
  lines.push('위 내용은 4대보험 명부 기준 1차 검토이며, 실제 신청 가능 여부와 세액공제 적용은 추가자료 및 세무 검토가 필요합니다.')
  return lines.join('\n')
}

// 명부 발급일 대비 경과일 → 경고 등급/문구
export function rosterStaleness(issueDate: string | null | undefined, baseDate?: Date | string | null): { days: number; level: 'high' | 'warn' | 'ok' } | null {
  if (!issueDate) return null
  // D-136: 달력 날짜끼리 뺀다 (UTC 로 읽힌 발급일 때문에 한국 시간에서 하루 모자라던 것)
  const iss = parseYMD(issueDate)
  const base = parseYMD(baseDate || new Date())
  if (!iss || !base) return null
  const days = Math.round((Date.UTC(base.y, base.m - 1, base.d) - Date.UTC(iss.y, iss.m - 1, iss.d)) / 86400000)
  if (days < 0) return null
  const level = days > 90 ? 'high' : days > 30 ? 'warn' : 'ok'
  return { days: days, level: level }
}

export function formatWon(n: number | null | undefined): string {
  if (n == null) return '—'
  if (n >= 100000000) return Math.round(n / 1000000) / 100 + '억원'
  if (n >= 10000) return Math.round(n / 10000).toLocaleString() + '만원'
  return Math.round(n).toLocaleString() + '원'
}
