/**
 * D-1017 첫날 옮겨 오기 — 고객 목록 엑셀의 나머지 칸(계약일 · 끝나는 날 · 받을 돈 · 업무 · 메모 …)을 업체 기록의 제자리로.
 *
 * 예전에는 회사 이름 · 대표 · 전화 · 번호 · 이메일 · 주소 · 업종만 읽고 나머지 칸은 말없이 버렸다. 그래서 고객 30곳을 옮겨도
 * 오늘 화면에 재계약 · 받을 돈 · 다음 약속이 하나도 없었다(전화번호부만 옮긴 셈).
 *
 *  - 지어내지 않는다: 날짜 · 금액을 또렷하게 못 읽으면 그 칸은 비우고 **적힌 글 그대로 메모에** 남긴다(버리지 않는다).
 *  - 주민등록번호 · 비밀번호는 어떤 칸에 있어도 넣지 않는다(clientBulkSecrets — 칸을 읽기 전에 모든 칸에).
 *  - 이미 있는 업체는 **빈 칸만** 채운다 — 적혀 있는 값은 덮지 않는다.
 *  - 날이 지난 '다음 할 일' 은 약속으로 만들지 않는다(첫날부터 '결과를 남기세요' 가 쏟아지지 않게) — 메모로.
 * 순수 함수 · 규칙 코드다(AI 아님). 저장은 화면이 있는 저장 길(createClient · editClient)로 한다.
 */
import { contractStageOf, type ClientOpsRecord, type ServiceKey } from '../types/clientOps'
import { koreanWon } from '../lib/format'
import { parseTypedDate } from '../lib/typedDate'
import { addDay, dayDiff, endAfterYears, contractEnd, RENEWAL_AFTER } from './contractRenewal'
import { careItemFor } from './clientCare'
import { withFactValue } from './customerFacts'
import { withFee, withNewFee, withNewNote, withService } from './clientOpsService'
import { serviceCallName, serviceFullName } from '../content/clientOpsCatalog'
import { workNameKey } from './contractWork'
import { MOVED_IN_TEXT, withActivity } from './clientOpsActivity'
import { DEFAULT_MONTHS, LAST_DAY, countUntil, dayWord, monthlyName, monthlySeries, newMonthlyId, nextFirst, withMonthly } from './monthlyFee'

/** 돈 칸의 단위 — 0 = 아직 모름(사람이 고르기 전에는 금액으로 넣지 않는다) */
export type WonUnit = 0 | 1 | 1_000 | 10_000 | 1_000_000 | 100_000_000
export const WON_UNITS: readonly { value: WonUnit; label: string }[] = [
  { value: 0, label: '단위 고르기' },
  { value: 1, label: '원' },
  { value: 1_000, label: '천원' },
  { value: 10_000, label: '만원' },
  { value: 1_000_000, label: '백만원' },
  { value: 100_000_000, label: '억원' },
]

export type RowKind = 'contract' | 'prospect' | 'closed'
export const ROW_KIND_LABEL: Record<RowKind, string> = { contract: '계약 고객', prospect: '잠재고객', closed: '끝난 고객' }

/** 한 줄에서 더 읽은 것 */
export interface PasteMore {
  representativeName: string
  contactTitle: string
  companyPhone: string
  corporateNumber: string
  signedAt: string
  endsAt: string
  amount: number | null
  /** D-1019 매달 받는 돈 — 한 달 금액 · 이름(제목 그대로) · 매달 며칠(모르면 null — 그때는 메모로) */
  monthly: number | null
  monthlyLabel: string
  payDay: number | null
  unpaid: number | null
  /** 받을 돈 이름 — 제목이 '잔금' 이면 잔금, 아니면 미수금 */
  unpaidLabel: string
  /** 제목이 '총 미수금' 처럼 합친 금액 — 같은 업체의 줄마다 되풀이돼도 한 번만 */
  unpaidOnce: boolean
  dueDate: string
  works: string[]
  employeeCount: string
  revenue: number | null
  /** '2025년 매출' 처럼 제목에 적힌 해('' = 모름) */
  revenueYear: string
  establishedAt: string
  representativeBirth: string
  nextAction: string
  nextActionDueDate: string
  kind: RowKind | ''
  /** 메모로 남길 줄 — 메모 칸 · 제자리가 없는 칸 · 못 읽은 값 */
  memo: string[]
  /** 그 가운데 못 읽어서 메모로 간 칸 이름 */
  unread: string[]
}

export const emptyMore = (): PasteMore => ({
  representativeName: '',
  contactTitle: '',
  companyPhone: '',
  corporateNumber: '',
  signedAt: '',
  endsAt: '',
  amount: null,
  monthly: null,
  monthlyLabel: '',
  payDay: null,
  unpaid: null,
  unpaidLabel: '',
  unpaidOnce: false,
  dueDate: '',
  works: [],
  employeeCount: '',
  revenue: null,
  revenueYear: '',
  establishedAt: '',
  representativeBirth: '',
  nextAction: '',
  nextActionDueDate: '',
  kind: '',
  memo: [],
  unread: [],
})

/* ------------------------------------------------------------------ */
/* 칸 읽기                                                              */
/* ------------------------------------------------------------------ */

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** 엑셀이 날짜를 숫자로만 준 것(서식이 풀린 칸) — 45717 → 2025-03-01 */
function fromSerial(t: string): string {
  if (!/^\d{5}(?:\.0+)?$/.test(t)) return ''
  const n = Number(t)
  if (n < 20_000 || n > 60_000) return ''
  return new Date(Date.UTC(1899, 11, 30) + Math.trunc(n) * 86_400_000).toISOString().slice(0, 10)
}

/**
 * 표에 적힌 날짜 → YYYY-MM-DD(못 읽으면 ''). '2025.3.1(토)' · '25.3.1' · '250301' · 엑셀 숫자 날짜까지.
 * 두 자리 해는 순서가 또렷한 것만 — '3/1/25' 처럼 달이 먼저일 수 있는 것은 읽지 않는다.
 * minYear 는 두 자리 해를 20○○년으로 볼 때 믿을 수 있는 가장 이른 해.
 */
export function tableDate(raw: string, minYear = 2010, maxYear = 2060): string {
  const t = raw
    .replace(/\s*\(?\s*[월화수목금토일](?:요일)?\s*\)?\s*$/, (m) => (/[(요]/.test(m) ? '' : m))
    .replace(/\s+\d{1,2}:\d{2}(?::\d{2})?$/, '')
    .replace(/^'/, '')
    .trim()
  if (!t) return ''
  const full = parseTypedDate(t)
  // 네 자리 해는 1950년부터 — 오타('2062.3.1')는 읽지 않고 적힌 그대로 메모에
  if (full) return +full.slice(0, 4) >= Math.min(1950, minYear) && +full.slice(0, 4) <= maxYear ? full : ''
  // 여섯 자리 '201203' 은 2012년 3월일 수도, 2020년 12월 3일일 수도 있다 — 고르지 않는다
  if (/^(?:19|20)\d{2}(?:0[1-9]|1[0-2])$/.test(t)) return ''
  const short = /^(\d{2})\s*[.\-년]\s*(\d{1,2})\s*[.\-월]\s*(\d{1,2})\s*일?\.?$/.exec(t) ?? /^(\d{2})(\d{2})(\d{2})$/.exec(t) ?? /^(1[3-9]|[2-9]\d)\/(\d{1,2})\/(\d{1,2})$/.exec(t)
  if (short) {
    const y = 2000 + Number(short[1])
    return y >= minYear && y <= maxYear ? (parseTypedDate(`${y}-${short[2]}-${short[3]}`) ?? '') : ''
  }
  const serial = fromSerial(t)
  return serial && +serial.slice(0, 4) <= maxYear ? serial : ''
}

/** 대표 생년월일 — 두 자리 해는 만 19 ~ 90세가 되는 쪽 하나일 때만 */
export function tableBirth(raw: string, today: string): string {
  const t = raw.trim()
  const year = Number(today.slice(0, 4))
  const ok = (d: string) => (d && year - +d.slice(0, 4) >= 19 && year - +d.slice(0, 4) <= 100 ? d : '')
  const full = parseTypedDate(t) ?? ''
  if (full) return ok(full)
  const m = /^(\d{2})\s*[.\-/년]?\s*(\d{1,2})\s*[.\-/월]?\s*(\d{1,2})\s*일?\.?(?:생)?$/.exec(t)
  if (!m || (!/\D/.test(t) && t.length !== 6)) return ok(fromSerial(t))
  const both = [1900, 2000].map((c) => ok(parseTypedDate(`${c + Number(m[1])}-${m[2]}-${m[3]}`) ?? '')).filter((d) => d && year - +d.slice(0, 4) <= 90)
  return both.length === 1 ? both[0] : ''
}

/** 제목 속 단위 — '계약금액(만원)' · '매출(억)' */
export function unitOfHead(head: string): WonUnit {
  const m = /[(（[]\s*(?:단위\s*[:：]?\s*)?(억|백만|천만|만|천|원)\s*원?\s*[)）\]]/.exec(head)
  if (!m) return 0
  return ({ 억: 100_000_000, 백만: 1_000_000, 만: 10_000, 천: 1_000, 원: 1 } as Record<string, WonUnit>)[m[1]] ?? 0
}

const isBareNumber = (t: string) => /^\d[\d,]*(?:\.\d+)?$/.test(t)
const cleanWon = (t: string) => t.replace(/[₩￦\s]/g, '').replace(/원$/, '')
/** 돈이 아니라 비었다는 뜻 */
const NO_MONEY = /^(?:0+|0원|-|–|없음|완납|완료|x)$/i

/** 받을 돈 · 계약 금액으로는 너무 큰 값(10억) · 매출로는 너무 큰 값(1조) — 단위를 잘못 본 것이다 */
export const wonLimit = (kind: 'fee' | 'revenue'): number => (kind === 'revenue' ? 1_000_000_000_000 : 1_000_000_000)

/**
 * 그 칸들의 단위 — 제목(또는 표 위 '(단위: 천원)')에 있으면 그것, 단위 없이 적은 숫자가 모두 10만 이상이면 원, 아니면 모름(사람이 고른다).
 * 제목은 '만원' 인데 숫자가 1,650,000 이면 원으로 적은 것일 수 있다 — 그럴 때도 묻는다. 단위가 필요한 칸이 없으면 원.
 */
export function guessUnit(head: string, cells: readonly string[], opt: { table?: WonUnit; kind?: 'fee' | 'revenue' } = {}): WonUnit {
  const bare = cells.map(cleanWon).filter((c) => isBareNumber(c) && !NO_MONEY.test(c)).map((c) => Number(c.replace(/,/g, '')))
  const told = unitOfHead(head) || (opt.table ?? 0)
  if (told) return told > 1 && bare.some((n) => n * told >= wonLimit(opt.kind ?? 'fee')) ? 0 : told
  if (bare.length === 0) return 1
  return bare.every((n) => n >= 100_000) ? 1 : 0
}

/** 표에 적힌 돈 → 원(못 읽으면 null). 단위 없는 숫자는 그 칸의 단위로 — 단위를 모르면 읽지 않는다 */
export function tableWon(raw: string, unit: WonUnit, kind: 'fee' | 'revenue' = 'fee'): number | null {
  const t = cleanWon(raw)
    .replace(/\(?(?:vat|부가세)[^)]*\)?$/i, '')
    .replace(/원$/, '')
  if (!t) return null
  if (isBareNumber(t)) {
    if (!unit) return null
    const won = Math.round(Number(t.replace(/,/g, '')) * unit)
    // 330원 · 165억 — 단위가 어긋난 값은 넣지 않고 적힌 그대로 메모에
    return Number.isFinite(won) && won >= 1_000 && won < wonLimit(kind) ? won : null
  }
  // '5백 · 3천 · 1천2백' 은 만 원 단위를 줄여 말한 것이고 '1억5' 는 1억 5천인지 모른다 — 금액으로 넣지 않는다
  if (!/[만억]/.test(t) || /억\d{1,3}$/.test(t)) return null
  const won = koreanWon(t)
  return won !== null && won >= 1_000 ? won : null
}

/** D-1019 매달 받는 날 한 칸 — '25일 · 매월 25일 · 말일 · 25' → 25(말일은 31). 해 · 달이 적힌 날짜는 매달 받는 날이 아니다 */
export function monthDayOf(raw: string): number | null {
  const t = raw.replace(/\s/g, '')
  if (/^(?:매월|매달)?(?:말일|월말|말)$/.test(t)) return LAST_DAY
  const m = /^(?:매월|매달)?(\d{1,2})일?$/.exec(t)
  const d = m ? Number(m[1]) : 0
  return d >= 1 && d <= 31 ? d : null
}

/** 제목 글을 돈 이름으로 — '월 자문료(만원)' → '자문료' · '월정액' 은 그대로 */
export function monthlyNameOfHead(head: string): string {
  const h = head.replace(/[(（[][^)）\]]*[)）\]]/g, '').replace(/\s+/g, '').trim()
  const bare = h.replace(/^(?:월|매월|매달)(?=(?:자문|고문|기장|관리))/, '')
  return /^(?:자문|고문|기장|관리)(?:료|비|수수료|보수)$/.test(bare) ? bare : /^매달받는돈/.test(h) || !h ? '자문료' : h.slice(0, 20)
}

/** 계약 기간 한 칸 — '2025.3.1 ~ 2026.2.28' · '1년'(시작한 날을 알 때) */
export function tableTerm(raw: string, signedAt: string): { from: string; to: string } | null {
  const parts = raw.split(/\s*(?:~|∼|〜|～|–|—|부터|\s-\s)\s*/).map((p) => p.replace(/까지$/, '').trim())
  if (parts.length === 2) {
    const from = tableDate(parts[0])
    const to = tableDate(parts[1])
    return from && to && from < to ? { from, to } : null
  }
  const m = /^(\d{1,2})\s*(년|개월)(?:\s*계약)?$/.exec(raw.trim())
  if (!m || !signedAt) return null
  const years = m[2] === '년' ? Number(m[1]) : Number(m[1]) / 12
  const to = Number.isInteger(years) ? endAfterYears(signedAt, years) : ''
  return to ? { from: signedAt, to } : null
}

const KIND_WORDS: Record<RowKind, readonly string[]> = {
  // 끝날 예정 · 재계약 예정은 아직 계약 중인 고객이다
  contract: '계약|계약고객|계약중|계약함|계약됨|계약완료|계약체결|계약유지|관리|관리중|관리고객|거래중|거래고객|자문|자문중|수임|수임중|유지|유지중|이용중|기존|기존고객|재계약|재계약완료|재계약예정|재계약대상|재계약중|갱신|갱신완료|갱신예정|만료예정|종료예정|만기예정|만료임박|만기임박|해지예정|해지방어'.split('|'),
  prospect: '미계약|계약전|계약예정|계약대기|계약검토|잠재|잠재고객|가망|가망고객|예비|예비고객|상담|상담중|상담예정|상담완료|제안|제안중|제안예정|견적|견적중|견적발송|검토|검토중|관심|관심고객|문의|신규문의|리드|영업|영업중|접촉|접촉중|컨택|컨택중'.split('|'),
  closed: '종료|종료됨|끝|끝남|끝난고객|해지|해지됨|해약|만료|만료됨|종결|계약종료|계약해지|계약해약|계약만료|계약끝|계약끝남|거래종료|관리종료|자문종료|완료고객|이탈|이탈고객'.split('|'),
}
/** 업무의 진행을 적는 칸('진행상황')에서는 '검토중 · 상담 · 견적' 이 계약 전이라는 뜻이 아니다 */
const WORK_STAGE = /^(?:상담|상담중|상담예정|상담완료|제안|제안중|제안예정|견적|견적중|견적발송|검토|검토중|접촉|접촉중|문의|관리중|유지|유지중|완료|종결|끝|종료예정)$/

/**
 * '계약중 · 가망 · 종료' → 어떤 업체인지. **정해 둔 말 그대로일 때만** — '계약취소 · 계약보류 · 진행중단 · 심사 예정' 처럼
 * 정해 두지 않은 말은 비우고 적힌 그대로 메모에 남긴다(사람이 고른 것이 앞선다).
 */
export function rowKindOf(raw: string, head = ''): RowKind | '' {
  const t = raw.replace(/[(（[].*?[)）\]]/g, '').replace(/[\s.·]/g, '').replace(/(?:업체|상태|고객사|입니다|임)$/, '')
  if (!t || (/^진행/.test(head) && WORK_STAGE.test(t))) return ''
  return (['contract', 'prospect', 'closed'] as const).find((k) => KIND_WORDS[k].includes(t)) ?? ''
}

const TITLE = '대표이사|대표자|대표|사장|부사장|전무|상무|이사|부장|차장|과장|팀장|실장|본부장|대리|주임|계장|사원|총무|경리|매니저|소장|원장'
/** '박지은 과장님' · '홍길동(대표)' · '김민수부장' → 이름 · 직함 */
export function splitPersonTitle(raw: string): { name: string; title: string } {
  const t = raw.trim()
  // '담당: 실장' 처럼 직함만 적은 칸 — 이름이 아니다('실장 대표님' 으로 부르게 된다)
  if (new RegExp(`^(?:${TITLE})\\s*님?$`).test(t)) return { name: '', title: t.replace(/\s*님$/, '') }
  const m =
    new RegExp(`^([가-힣]{2,4})\\s+(${TITLE})\\s*님?$`).exec(t) ??
    new RegExp(`^([가-힣]{2,4})\\s*\\((${TITLE})\\)$`).exec(t) ??
    new RegExp(`^([가-힣]{3})(${TITLE})\\s*님?$`).exec(t)
  return m ? { name: m[1], title: m[2] } : { name: t.replace(/\s*님$/, ''), title: '' }
}
/** 이름 칸에 적히지만 이름이 아닌 말 */
const NOT_NAME = /예정|공석|미정|변경|확인|퇴사|없음|모름|부재|→|->|=>|[?:：0-9]/
/**
 * 사람 이름 칸 — 또렷한 이름만. '홍길동→김철수 · 변경예정 · 공석' 은 이름이 아니다(고객 문구가 '변경예정 대표님' 으로 나간다).
 * '홍길동, 김철수' · '홍길동 외 1명' 은 앞사람을 이름으로, 적힌 그대로를 메모에(rest).
 */
export function readPerson(raw: string): { name: string; title: string; rest: boolean } {
  const t = raw.trim()
  if (!t) return { name: '', title: '', rest: false }
  const many = /^([가-힣]{2,4}(?:\s*[가-힣]{2,4})?)\s*(?:[,/·&]\s*[가-힣]{2,4}.*|외\s*\d+\s*(?:명|인)?.*)$/.exec(t)
  const one = splitPersonTitle(many ? many[1] : t)
  const ok = one.name.length <= 40 && !NOT_NAME.test(many ? many[1] : t) && /^(?:[가-힣]{2,6}|[가-힣]{1,5}\s[가-힣]{1,4}|[A-Za-z][A-Za-z .'-]{1,39})$/.test(one.name)
  return ok ? { ...one, rest: !!many } : { name: '', title: '', rest: true }
}

/** '정책자금, 벤처인증 / 세무기장' → 업무 이름들. 끝났다고 적힌 것 · 문장처럼 긴 것이 섞이면 나누지 않는다(메모로) */
export function splitWorks(raw: string): string[] {
  // 안 하기로 했거나 아직 이야기만 한 일이 하나라도 섞이면 나누지 않는다 — '벤처인증 불가' 가 진행 중인 업무가 됐다
  if (/거절|탈락|불가|불발|미진행|미정|미완|안\s*함|안\s*됨|못\s*함|실패|반려|중단|중지|해지|문의|관심|상담|검토|제안|희망|고민|예정|대기|(?:^|[\s(])[xX×](?:$|[\s)])/.test(raw)) return []
  const parts = raw
    .split(/[,/·+;]|\s및\s/)
    .map((p) => p.replace(/\s*(?:진행\s*중|진행|중)$/, '').trim())
    .filter(Boolean)
  if (parts.length === 0 || parts.length > 5) return []
  if (parts.some((p) => p.length > 14 || p.length < 2 || !/[가-힣A-Za-z]/.test(p) || /완료|종료|끝|예정|보류|취소|[.?!:]|했|함$|됨$|\d{2,}/.test(p))) return []
  return [...new Set(parts)]
}

/* ------------------------------------------------------------------ */
/* 업체 기록에 — 빈 칸만                                                  */
/* ------------------------------------------------------------------ */

export interface PasteBase {
  companyName: string
  contactName: string
  contactPhone: string
  businessNumber: string
  industry: string
  contactEmail: string
  businessAddress: string
  more: PasteMore
}

export interface FillResult {
  record: ClientOpsRecord
  /** 채운 칸 이름(화면에 보여 줄 순서) */
  filled: string[]
}

/** 이미 있던 업체의 빈 칸을 채웠을 때 남기는 활동 한 줄 */
export const listFillText = (filled: readonly string[]): string => `엑셀 목록으로 빈 칸 채움 — ${filled.join(' · ')}`
/** 한 메모에 담는 길이 — 넘으면 자르지 않고 다음 메모로 */
const NOTE_MAX = 1_900
const flat = (v: string) => v.replace(/특별자치시|특별자치도|특별시|광역시/g, '').replace(/[\s.,·()（）-]/g, '').replace(/명$/, '').toLowerCase()
const onlyDigits = (v: string) => v.replace(/\D/g, '')

export interface PasteCtx {
  today: string
  at: string
  /** 사람이 켠 업무 이름 → 업무 항목(없으면 업무는 메모로) */
  workKeys?: ReadonlyMap<string, ServiceKey>
  /** 방금 새로 만든 업체 */
  created?: boolean
  /** D-1019 매달 받는 돈을 달마다 받을 돈으로 — 끄면 적힌 그대로 메모에 */
  monthly?: boolean
  /** 같은 목록의 둘째 줄부터 — 'add' 는 다른 계약이라 받을 돈을 더한다 · 'skip' 은 같은 줄이 되풀이된 것 · 'more' 는 받을 돈이 이미 적혀 있던 업체 */
  again?: 'add' | 'skip' | 'more'
}

/** 표의 한 줄을 업체 기록에 — 비어 있는 칸만 채운다. 새 업체도 이미 있는 업체도 같은 함수. 적혀 있는 값과 다르면 덮지 않고 메모에 */
export function withPasteRow(record: ClientOpsRecord, row: PasteBase, ctx: PasteCtx): FillResult {
  const m = row.more
  const filled: string[] = []
  const memo = [...m.memo]
  let next = record
  const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
  const other = (label: string, value: string) => memo.push(`목록에 적힌 ${label}: ${value}`)
  const sameText = (a: string, b: string) => flat(a) === flat(b)
  const text = (key: 'contactName' | 'contactPhone' | 'contactEmail' | 'industry' | 'contactTitle' | 'companyPhone', value: string, label: string, same = sameText) => {
    if (!value) return
    const cur = String(next[key] ?? '').trim()
    if (cur) {
      if (!same(cur, value)) other(label, value)
      return
    }
    next = { ...next, [key]: value }
    filled.push(label)
  }
  const fact = (key: string, value: string, label: string, asOf = '', same = sameText, shown = value) => {
    if (!value) return
    const cur = String((next as unknown as Record<string, unknown>)[key] ?? next.factValues?.[key] ?? '').trim()
    if (cur) {
      if (!same(cur, value)) other(`${label}${asOf ? `(${asOf}년)` : ''}`, shown)
      return
    }
    next = withFactValue(next, key, value, { source: 'manual', asOf, now: ctx.at })
    filled.push(label)
  }
  const sameDigits = (a: string, b: string) => onlyDigits(a) === onlyDigits(b)
  fact('businessNumber', row.businessNumber, '사업자등록번호', '', sameDigits)
  fact('corporateNumber', m.corporateNumber, '법인등록번호', '', sameDigits)
  fact('representativeName', m.representativeName, '대표 이름')
  const owner = next.contactName.trim()
  // 대표 이름을 담당자 자리에 빌려 쓴 줄 — 이미 담당자가 있으면 다르다고 적지 않는다(대표 이름은 위에서 견줬다)
  if (!owner || row.contactName !== m.representativeName) text('contactName', row.contactName, '담당자')
  if (next.contactName === row.contactName) text('contactTitle', m.contactTitle, '직함')
  // 전화는 그 사람 것일 때만 — 담당 박지은의 빈 전화 칸에 대표 이다움의 번호를 넣지 않는다
  const otherPerson = !!owner && !!row.contactName && owner !== row.contactName
  if (row.contactPhone && otherPerson && !sameDigits(next.contactPhone, row.contactPhone)) memo.push(`${row.contactName} 전화: ${row.contactPhone}`)
  else text('contactPhone', row.contactPhone, '전화', sameDigits)
  if (!sameDigits(m.companyPhone, next.contactPhone)) text('companyPhone', m.companyPhone, '회사 전화', sameDigits)
  text('contactEmail', row.contactEmail, '이메일')
  fact('businessAddress', row.businessAddress, '주소', '', (a, b) => flat(a).includes(flat(b)) || flat(b).includes(flat(a)))
  text('industry', row.industry, '업종')
  fact('employeeCount', m.employeeCount, '직원 수')
  fact('establishedAt', m.establishedAt, '설립일')
  fact('representativeBirth', m.representativeBirth, '대표 생년월일')
  if (m.revenue) fact('revenue', String(m.revenue), '매출', m.revenueYear, sameDigits, won(m.revenue))

  const signed = contractStageOf(next.status) !== 'pre'
  if (signed) {
    const c = { ...next.contract }
    if (m.signedAt && !c.signedAt) {
      c.signedAt = m.signedAt
      filled.push('계약일')
    } else if (m.signedAt && m.signedAt !== c.signedAt) other('계약일', m.signedAt)
    if (m.endsAt && !c.endsAt && (!c.signedAt || m.endsAt > c.signedAt)) {
      c.endsAt = m.endsAt
      filled.push('계약 끝나는 날')
    } else if (m.endsAt && m.endsAt !== c.endsAt) other('계약 끝나는 날', m.endsAt)
    // 계약 금액 — 이미 받은 돈인지 표에는 없다. 계약 칸에 넣으면 전부 '아직 받을 돈' 으로 세어지니,
    // 한 푼도 안 받은 것이 또렷할 때(받을 돈 = 계약 금액)만 칸에 · 그 밖에는 계약 메모에 적힌 그대로
    if (m.amount && c.cashAmount !== m.amount && !c.note.includes(won(m.amount))) {
      const blank = c.cashAmount === null && c.kind === '' && c.policies.length === 0
      if (blank && m.unpaid === m.amount && next.fees.length === 0) {
        c.cashAmount = m.amount
        c.kind = 'cash'
        filled.push('계약 금액')
      } else if (blank) {
        c.note = [c.note.trim(), `계약 금액 ${won(m.amount)}`].filter(Boolean).join('\n')
        filled.push('계약 금액')
      } else other('계약 금액', won(m.amount))
    }
    next = { ...next, contract: c }
    if (m.unpaid && ctx.again !== 'skip') {
      const label = m.unpaidLabel || '미수금'
      const same = next.fees.filter((f) => f.amount === m.unpaid)
      const twin = same.find((f) => m.dueDate && f.dueDate === m.dueDate) ?? same.find((f) => !f.receivedAt) ?? same[0]
      if (ctx.again !== 'add' && twin) {
        // 같은 돈이 이미 있다(받았으면 되살리지 않는다) — 받을 날만 비어 있으면 채운다
        if (m.dueDate && !twin.dueDate && !twin.receivedAt && !twin.conditionKind) {
          next = withFee(next, twin.id, { dueDate: m.dueDate })
          filled.push('받을 날')
        } else if (m.dueDate && (twin.dueDate || twin.receivedAt?.slice(0, 10) || '9999') < m.dueDate) {
          // 달마다 같은 금액인 기장료 — 적어 둔 돈보다 뒤의 날이면 새 달의 돈일 수 있다. 저절로 더하지 않고 메모로 알린다
          other(label, `${won(m.unpaid)} (${m.dueDate})`)
        }
      } else if (ctx.again !== 'add' && next.fees.length > 0) {
        // 받을 돈을 이미 적어 둔 업체 — 목록의 미수금을 하나 더 만들면 두 번 센다(일부만 받아 금액을 고친 것일 수도 있다)
        const open = next.fees.filter((f) => !f.receivedAt).reduce((n, f) => n + (f.amount ?? 0), 0)
        if (open !== m.unpaid) other(label, `${won(m.unpaid)}${m.dueDate ? ` (${m.dueDate})` : ''}`)
      } else {
        next = withNewFee(next, { kind: 'interim', serviceKey: null, label, amount: m.unpaid, dueDate: m.dueDate })
        filled.push('받을 돈')
      }
    }
    // D-1019 매달 받는 돈 — 받는 날까지 적혀 있을 때만 다음 달부터 줄로. 이미 매달 받는 돈이 있는 업체 · 계약이 끝난 업체는 메모로 알린다
    if (m.monthly && ctx.again !== 'skip') {
      const has = monthlySeries(next, ctx.today).filter((s) => s.next)
      const name = m.monthlyLabel || '자문료'
      const first = m.payDay ? nextFirst(ctx.today, m.payDay) : ''
      const end = contractEnd(next.contract)
      const count = m.payDay ? (end ? countUntil(first, m.payDay, end) : DEFAULT_MONTHS) : 0
      if (has.some((s) => s.amount === m.monthly && s.name === monthlyName(name))) {
        // 이미 받고 있는 그 돈 — 그대로
      } else if (ctx.monthly && count > 0 && contractStageOf(next.status) === 'signed' && (has.length === 0 || ctx.again === 'add')) {
        next = withMonthly(next, { id: newMonthlyId(), name, amount: m.monthly, day: m.payDay as number, first, count }, ctx.at)
        filled.push('매달 받는 돈')
      } else other(name, `매달 ${m.payDay ? `${dayWord(m.payDay)} ` : ''}${won(m.monthly)}`)
    }
    for (const name of m.works) {
      const key = ctx.workKeys?.get(name)
      if (!key) continue
      if ((next.services[key]?.status ?? 'not_started') !== 'not_started') continue
      next = withService(next, key, { status: 'in_progress' })
      if (!filled.includes('업무')) filled.push('업무')
    }
  } else {
    // 계약 전 업체의 계약 칸은 채우지 않는다 — 적힌 것은 메모로
    if (m.signedAt) memo.push(`계약일: ${m.signedAt}`)
    if (m.endsAt) memo.push(`계약 끝나는 날: ${m.endsAt}`)
    if (m.amount) memo.push(`계약 금액: ${won(m.amount)}`)
    if (m.monthly) memo.push(`${m.monthlyLabel || '자문료'}: 매달 ${m.payDay ? `${dayWord(m.payDay)} ` : ''}${won(m.monthly)}`)
    if (m.unpaid) memo.push(`${m.unpaidLabel || '미수금'}: ${won(m.unpaid)}${m.dueDate ? ` (${m.dueDate})` : ''}`)
  }
  // 이미 있는 업체인데 목록의 구분이 지금 상태와 다르면 — 상태는 사람이 바꾼다
  if (!ctx.created && !ctx.again && m.kind) {
    const now = { pre: 'prospect', signed: 'contract', closed: 'closed' }[contractStageOf(next.status)]
    if (now !== m.kind) other('구분', ROW_KIND_LABEL[m.kind])
  }
  // 이미 업무 탭에 있는 일은 메모에 또 적지 않는다(같은 목록을 다시 넣어도 메모가 늘지 않게)
  const running = new Set(Object.entries(next.services).filter(([, v]) => (v?.status ?? 'not_started') !== 'not_started').flatMap(([k]) => [serviceFullName(k as ServiceKey), serviceCallName(k as ServiceKey)].map(workNameKey)))
  const restWorks = m.works.filter((w) => (!signed || !ctx.workKeys?.get(w)) && !(signed && running.has(workNameKey(w))))
  if (restWorks.length) memo.push(`업무: ${restWorks.join(', ')}`)

  if (m.nextAction || m.nextActionDueDate) {
    const day = m.nextActionDueDate
    const what = (m.nextAction || '연락').slice(0, 120)
    // 앞서 이 목록에서 옮겨 온 약속이면 다시 넣지 않는다 — 끝낸 약속이 목록을 다시 넣을 때마다 살아났다
    const mark = `list-next:${day}:${what.replace(/\s+/g, '').slice(0, 60)}`
    if (next.decided?.[mark]) {
      // 이미 옮긴 것 — 그대로
    } else if (!next.nextAction.trim() && !next.nextActionDueDate && day && day >= ctx.today) {
      next = { ...next, nextAction: what, nextActionDueDate: day, decided: { ...(next.decided ?? {}), [mark]: { a: 'yes', at: ctx.at } } }
      filled.push('다음 약속')
      if (m.nextAction.length > 120) memo.push(`다음 할 일: ${m.nextAction}`)
    } else if (next.nextAction.trim() !== what || (day && next.nextActionDueDate !== day)) memo.push(`다음 할 일: ${m.nextAction || '(적힌 것 없음)'}${day ? ` (${day})` : ''}`)
  }

  // 이미 메모에 있는 줄은 빼고 — 같은 목록을 두 번 넣어도, 고친 목록을 다시 넣어도 새 줄만 붙는다. 길면 자르지 않고 메모를 나눈다
  const had = new Set(next.notes_list.flatMap((n) => n.text.split('\n').map((l) => l.trim())))
  const lines = memo
    .flatMap((l) => l.split('\n'))
    .flatMap((l) => l.trim().match(new RegExp(`[\\s\\S]{1,${NOTE_MAX}}`, 'g')) ?? [])
    .map((l) => l.trim())
  const notes: string[] = []
  for (const raw of lines) {
    if (!raw || had.has(raw)) continue
    had.add(raw)
    // 적어 둔 비고 뒤에 글을 이어 쓴 목록이면 이어 쓴 데만 붙인다('비고: 격주 방문' → '비고: 격주 방문, 12월부터 매주')
    const head = [...had].filter((h) => h !== raw && h.length >= 6 && raw.startsWith(h)).sort((a, b) => b.length - a.length)[0]
    const rest = head ? raw.slice(head.length).replace(/^[\s,.;·/|)-]+/, '') : raw
    if (!rest) continue
    const l = head ? `${/^[^:]{1,20}: /.exec(raw)?.[0] ?? ''}${rest}` : raw
    const last = notes[notes.length - 1]
    if (last !== undefined && last.length + l.length < NOTE_MAX) notes[notes.length - 1] = `${last}\n${l}`
    else notes.push(l)
  }
  for (const n of [...notes].reverse()) next = withNewNote(next, n)
  if (notes.length) filled.push('메모')

  // 옮기며 생긴 활동 줄(수금 항목 추가 · 업무 시작 …)은 오늘 한 일이 아니다 — 옮겼다는 한 줄만 남긴다
  if (ctx.created) next = withActivity({ ...next, activity: record.activity }, 'profile', MOVED_IN_TEXT, null, ctx.at)
  else if (ctx.again) next = { ...next, activity: record.activity }
  else if (filled.length) next = withActivity({ ...next, activity: record.activity }, 'profile', listFillText(filled), null, ctx.at)
  return { record: next, filled }
}

/* ------------------------------------------------------------------ */
/* 옮긴 뒤 — 지금 챙길 것                                                 */
/* ------------------------------------------------------------------ */

export interface FirstLook {
  key: 'renewal' | 'overdue' | 'due' | 'undated' | 'appt' | 'anniversary' | 'ended' | 'nophone'
  label: string
  /** 업체 이름과 날짜 — 셋까지(누르면 그 업체로) */
  items: { id: string; text: string }[]
  count: number
}

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 옮긴 업체에서 지금 챙길 것 — 오늘 화면 · 수금이 쓰는 값 그대로 세기만 한다(없으면 빈 목록) */
export function firstLook(records: readonly ClientOpsRecord[], today: string): FirstLook[] {
  const out: FirstLook[] = []
  const add = (key: FirstLook['key'], label: string, items: FirstLook['items']) => {
    if (items.length) out.push({ key, label, items: items.slice(0, 3), count: items.length })
  }
  const at = (r: ClientOpsRecord, day = '') => ({ id: r.id, text: `${r.companyName}${day ? ` ${md(day)}` : ''}` })
  const byDay = <T extends { day: string }>(l: T[]) => l.sort((a, b) => a.day.localeCompare(b.day))
  const signed = records.filter((r) => r.archivedAt === null && contractStageOf(r.status) === 'signed')
  const care = signed.map((r) => ({ r, c: careItemFor(r, today) }))
  add('renewal', '계약이 곧 끝나거나 막 끝난 곳', byDay(care.flatMap(({ r, c }) => (c?.renewal ? [{ r, day: c.renewal.endsAt }] : []))).map((x) => at(x.r, x.day)))
  const open = byDay(signed.flatMap((r) => r.fees.filter((f) => !f.receivedAt && DAY.test(f.dueDate)).map((f) => ({ r, day: f.dueDate }))))
  add('overdue', '받을 날이 지난 돈', open.filter((f) => f.day < today).map((f) => at(f.r, f.day)))
  add('due', '한 달 안에 받을 돈', open.filter((f) => f.day >= today && f.day <= addDay(today, 30)).map((f) => at(f.r, f.day)))
  add('appt', '일주일 안의 약속', byDay(records.filter((r) => r.archivedAt === null && r.nextAction.trim() && r.nextActionDueDate >= today && r.nextActionDueDate <= addDay(today, 7)).map((r) => ({ r, day: r.nextActionDueDate }))).map((x) => at(x.r, x.day)))
  add('undated', '받을 돈은 있는데 받을 날이 없는 곳 — 날을 적으면 그날 알려 드려요', signed.filter((r) => r.fees.some((f) => !f.receivedAt && (f.amount ?? 0) > 0 && !DAY.test(f.dueDate))).map((r) => at(r)))
  add('anniversary', '계약한 지 1년이 되는 곳', care.flatMap(({ r, c }) => (c?.reason === 'anniversary' && c.anniversary ? [at(r, c.anniversary.date)] : [])))
  add('ended', '끝나는 날이 한 달 넘게 지난 곳 — 이어 가는 곳이면 날짜를 고쳐 주세요', signed.filter((r) => contractEnd(r.contract) && dayDiff(contractEnd(r.contract), today) > RENEWAL_AFTER).map((r) => at(r)))
  add('nophone', '전화번호가 없는 곳', records.filter((r) => !r.contactPhone.trim() && !r.companyPhone.trim()).map((r) => at(r)))
  return out
}
