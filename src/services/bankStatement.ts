/**
 * D-1020 통장 내역으로 확인 — 은행에서 내려받은 거래내역(엑셀 · 복사해 붙여넣기)을 읽어 받을 돈과 견준다.
 *
 * 매달 자문료를 받는 곳이 스무 곳이면 통장과 화면을 번갈아 보며 한 줄씩 맞춰야 했다. 여기서는 이름 · 금액이 **모두** 맞는 줄만 켜 둔다.
 *  - 켜 두는 것은 확실한 것만: 이름이 그대로이고 · 금액이 맞고 · 받을 날이 됐고 · 이미 적은 다른 달 돈일 수 없는 줄. 하나라도 헷갈리면 끈 채 까닭과 함께 묻는다.
 *  - 두 번 세지 않는다: 이미 적은 것이 분명한 줄(정해진 이름 · 같은 날 같은 이름)은 '이미 적은 것' 으로, 같은 돈일 수 있는 줄은 숨기지 않고 '… 와 같은 돈일 수 있어요' 라고 알린다(doubt — 모두 고르기에 안 들어감).
 *  - 계좌번호 · 잔액은 읽어도 남기지 않는다(잔액은 같은 금액 두 줄을 가르는 데만 쓴다). 파일은 이 기기 안에서만 읽는다.
 * 순수 함수 · 규칙 코드다(AI 아님).
 */
import { fitOf, type AmountFit } from './feeParts'
import { contractStageOf, type ClientOpsRecord, type FeeItem } from '../types/clientOps'
import { companyKey } from './clientMatch'
import { splitPaste } from './clientBulkPaste'
import { tableDate } from './clientBulkMore'
import { costInMonth, daysBetween, ymOf, type CostCategory, type Expense, type FinanceSettings, type Income, type IncomeCategory, type Subscription } from './finance/financeCore'
import { payersIn } from './payerNote'
import { keptOf, refundsOf } from './feeRefund'
import { costCategoryOf, incomeCategoryOf } from './finance/moneyWords'

export interface BankRow {
  /** 같은 내역을 또 넣어도 같은 이름 */
  key: string
  date: string
  /** 들어온 돈(+) · 나간 돈(-) */
  dir: 'in' | 'out'
  amount: number
  /** 보낸 분 · 받는 분 · 가맹점 */
  who: string
  /** 그 밖에 적힌 글(적요 · 메모) */
  note: string
  /** 카드로 쓴 돈(통장의 '체크카드' 줄) */
  byCard?: boolean
}
export interface BankRead {
  rows: BankRow[]
  /** 카드 사용 내역인가(들어온 돈이 없다) */
  card: boolean
  /** 읽지 못한 줄 — 날짜나 금액이 없는 줄 */
  skipped: number
  /** 취소한 카드 결제라 뺀 줄 */
  canceled: number
  /** 너무 길어 읽지 않은 뒤쪽 줄 */
  cut: number
  from: string
  to: string
  problem: '' | 'empty' | 'nohead' | 'noamount'
}

export const BANK_MAX_ROWS = 5_000
/** 파일에서 꺼내는 줄 — 읽는 한도보다 넉넉히 꺼내야 '뒤쪽 n줄은 읽지 않았어요' 를 말할 수 있다 */
export const BANK_FILE_ROWS = 20_000

type Col = 'date' | 'time' | 'in' | 'out' | 'amount' | 'dir' | 'who' | 'text' | 'balance' | 'cancel'
const HEAD: readonly [Col, RegExp][] = [
  ['date', /^(거래|이용|승인|사용|결제|매출|접수|처리)?(일시|일자|날짜|년월일|연월일)(시간|시각)?$|^(거래|이용|승인|사용|매출|결제)일$/],
  ['time', /^(거래|이용|승인)?(시간|시각)$/],
  ['balance', /잔액/],
  ['in', /^(입금|맡기신|받은|받으신)(금액|액|금|돈)?$/],
  ['out', /^(출금|찾으신|지급|보낸|보내신)(금액|액|금|돈)?$/],
  ['cancel', /취소|^(승인|매출|이용|거래|결제|처리)?상태$/],
  ['amount', /^(거래|이용|승인|사용|결제|매출|청구|국내이용)?금액$|^이용(대금|총액)$|^결제원금$|^매출액$/],
  ['dir', /^(구분|거래구분|입출금구분|입출금|거래유형|거래종류|입출구분)$/],
  ['who', /^(보낸분받는분|받는분보낸분|보낸사람받는사람|보낸분|보낸사람|받는분|받는사람|의뢰인수취인|의뢰인|수취인|입금자명?|입금인|상대(계좌)?예금주명?|상대방|상대명|거래처|예금주명?|기재내용|거래기록사항|내용|거래내용|이용?가맹점명?|가맹점명?|사용처|이용처|이용하신곳|상호명?)$/],
  ['text', /^(적요|적요내용|메모|송금메모|통장메모|이체메모|내통장표시(내용)?|받는통장(메모|표시)?|거래특이사항|비고)$/],
]
const headKeyOf = (c: string) => c.replace(/[(（[][^)）\]]*[)）\]]/g, '').replace(/[\s/·・,.:*#_-]+/g, '').replace(/원$/, '')
const colOf = (cell: string): Col | null => {
  const k = headKeyOf(cell)
  return k ? (HEAD.find(([, re]) => re.test(k))?.[0] ?? null) : null
}

/** 은행이 적요에 넣는 말 — 누구인지 알려 주지 않는다('스마트당행' · '인터넷출금이체' 처럼 붙여 쓰기도 한다) */
const DULL_WORD = /^(?:무통장|인터넷|모바일|스마트폰?|텔레|폰|전자금융|오픈|펌|타행|당행|대체|일반|계좌|자동|현금|입출금|창구|FB|CMS|ATM|CD|CC|BZ|체크카드|신용카드|뱅킹|뱅크|이체|송금|입금|출금|지급|건별|전금|결제|기타|취급|-)+$/i
export const isDull = (v: string): boolean => DULL_WORD.test(v.replace(/\s+/g, ''))

/** 엑셀이 큰 수를 '1.0E7' 로 적어 주는 파일이 있다 */
const plainNumber = (t: string): string => (/^-?\d+(\.\d+)?E\+?\d+$/i.test(t) && Number.isSafeInteger(Number(t)) ? String(Number(t)) : t)
const wonOf = (raw: string): number | null => {
  const t = plainNumber(raw.replace(/[\s,₩￦원+]/g, ''))
  if (!t || /^-+$/.test(t)) return null
  const neg = /^\(.+\)$/.test(t) || t.startsWith('-')
  const d = t.replace(/[()-]/g, '')
  if (!/^\d+(\.0+)?$/.test(d)) return null
  const n = Math.round(Number(d))
  return Number.isFinite(n) ? (neg ? -n : n) : null
}
/** 날짜 칸 — 시각이 붙어 있어도('2026.12.24 10:31' · '20261224103122' · '2026/12/24 오후 3:20') 날짜만 */
const dayOfCell = (raw: string): string => {
  const t = plainNumber(raw.trim().replace(/^'/, ''))
  const long = /^((?:19|20)\d{6})\d{4}(?:\d{2})?$/.exec(t)
  if (long) return tableDate(long[1], 2015, 2060)
  return tableDate(t.replace(/[T\s]+(?:오전|오후|AM|PM)?\s*\d{1,2}:\d{2}.*$/i, ''), 2015, 2060) || tableDate(t, 2015, 2060)
}
/** 카드 내역에 날짜 칸이 둘이면 '이용일' 을 — '결제일' 은 카드값이 빠지는 날이다 */
const dateRank = (cell: string): number => (/^(거래|이용|승인|사용|매출)/.test(headKeyOf(cell)) ? 0 : /^(결제|접수|처리)/.test(headKeyOf(cell)) ? 2 : 1)

/** 짧은 지문 — 줄 이름(id)에 이름 · 금액이 그대로 남지 않게 */
export function bankHash(text: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

/** 표 글 → 거래 줄. 제목 줄(거래일시 · 입금액 …)을 앞쪽에서 찾는다 */
export function readBank(text: string): BankRead {
  // ="20261224" 꼴 · 따옴표 안 끝에 붙은 탭은 표를 깨뜨린다 — 먼저 떼어 낸다
  const cells = splitPaste(text.replace(/="([^"\n]*)"/g, '"$1"').replace(/\t+"(?=,|\r?\n|$)/g, '"'))
  const none = (problem: BankRead['problem']): BankRead => ({ rows: [], card: false, skipped: 0, canceled: 0, cut: 0, from: '', to: '', problem })
  if (cells.length === 0) return none('empty')
  let at = -1
  let cols: (Col | null)[] = []
  for (let i = 0; i < Math.min(cells.length, 30); i++) {
    const c = cells[i].map(colOf)
    const has = (k: Col) => c.includes(k)
    if (has('date') && (has('in') || has('out') || has('amount'))) {
      at = i
      cols = c
      break
    }
  }
  if (at < 0) return none(cells.some((r) => r.map(colOf).includes('date')) ? 'noamount' : 'nohead')
  const head = cells[at]
  // 두 줄 제목 — '거래금액' 아래에 '출금 · 입금' 이 따로 적힌 표
  const second = [...(cells[at + 1] ?? [])]
  while (second.length > 0 && !second[second.length - 1].trim()) second.pop()
  const under = second.map(colOf)
  if ((under.includes('in') || under.includes('out')) && !second.some((c) => dayOfCell(c))) {
    const amount = cols.indexOf('amount')
    // 합친 칸(위 '거래금액' · 아래 '출금 · 입금')을 빈칸으로 채우지 않은 표는 아래 줄이 짧다 — 그 자리에 끼운다
    cols = under.length < cols.length && amount >= 0 && under.every((c) => c === 'in' || c === 'out') ? [...cols.slice(0, amount), ...under, ...cols.slice(amount + 1)] : Array.from({ length: Math.max(cols.length, under.length) }, (_, i) => under[i] ?? cols[i] ?? null)
    at += 1
  }
  const dates = cols.flatMap((c, i) => (c === 'date' ? [i] : []))
  if (dates.length > 1) {
    const best = [...dates].sort((a, b) => dateRank(head[a] ?? '') - dateRank(head[b] ?? '') || a - b)[0]
    cols = cols.map((c, i) => (c === 'date' && i !== best ? null : c))
  }
  const pick = (row: string[], k: Col) => cols.flatMap((c, i) => (c === k && (row[i] ?? '').trim() ? [row[i].trim()] : []))
  const two = cols.includes('in') || cols.includes('out')
  const headKeys = head.map(headKeyOf)
  const card = !two && headKeys.some((h) => /가맹점|이용하신곳|사용처|이용처/.test(h))
  // 카드 내역은 쓴 돈을 + 로 적는 곳이 많고 - 로 적는 곳도 있다 — 많은 쪽이 쓴 돈, 반대 부호는 취소다
  const signs = two ? [] : cells.slice(at + 1).map((r) => wonOf(pick(r, 'amount')[0] ?? '') ?? 0)
  const minus = signs.filter((n) => n < 0).length
  const spentIsMinus = card && minus > signs.filter((n) => n > 0).length
  const rows: BankRow[] = []
  const seen = new Map<string, number>()
  /** 취소로 온 줄(반대 부호) — 같은 가게 · 같은 금액의 원래 결제와 지운다 */
  const backed: { who: string; amount: number; date: string }[] = []
  /** 취소 표시가 붙어 이미 뺀 결제 — 반대 부호 줄이 또 오면 이것부터 짝짓는다(다른 진짜 결제를 지우지 않게) */
  const marked: { who: string; amount: number; date: string }[] = []
  let skipped = 0
  let canceled = 0
  const body = cells.slice(at + 1)
  for (const row of body.slice(0, BANK_MAX_ROWS)) {
    const rawDate = pick(row, 'date')[0] ?? ''
    const date = dayOfCell(rawDate)
    if (!date && row.map(colOf).filter(Boolean).length >= 3) continue // 쪽마다 되풀이되는 제목 줄
    const names = pick(row, 'who')
    const texts = pick(row, 'text')
    const who = names.find((n) => !isDull(n)) ?? texts.find((n) => !isDull(n)) ?? names[0] ?? texts[0] ?? ''
    let won: number | null = null
    if (two) {
      const i = wonOf(pick(row, 'in')[0] ?? '')
      const o = wonOf(pick(row, 'out')[0] ?? '')
      // 둘 다 적힌 줄(합계 줄)은 거래가 아니다 · 출금 칸은 - 를 붙여 적는 곳도 있다
      won = i && o ? null : i ? i : o ? -Math.abs(o) : null
    } else {
      won = wonOf(pick(row, 'amount')[0] ?? '')
      if (won && card) {
        if (won < 0 !== spentIsMinus) {
          if (date) backed.push({ who, amount: Math.abs(won), date })
          canceled += 1
          continue
        }
        won = -Math.abs(won)
        // 취소한 카드 결제는 쓴 돈이 아니다('취소금액' 칸이면 그만큼만 뺀다)
        const marks = pick(row, 'cancel')
        const back = marks.map(wonOf).find((n) => !!n && n > 0) ?? 0
        if (back > 0) won = Math.min(0, won + back)
        if (won === 0 || (back === 0 && marks.some((c) => /^Y$|취소/i.test(c) && !/미취소|취소\s*(안|아님|없음|불가)/.test(c)))) {
          canceled += 1
          if (date) marked.push({ who, amount: Math.abs(wonOf(pick(row, 'amount')[0] ?? '') ?? 0), date })
          continue
        }
      } else if (won && won > 0 && minus === 0) {
        const kind = pick(row, 'dir').join(' ')
        if (/출금|지급|이용|승인|결제/.test(kind) && !/취소|환불/.test(kind)) won = -won
      }
    }
    if (!date || !won) {
      if (date || won) skipped += 1
      continue
    }
    const note = [...new Set([...names, ...texts].filter((n) => n !== who && !isDull(n)))].join(' · ')
    const base = [date, rawDate, pick(row, 'time')[0] ?? '', won, who, pick(row, 'balance')[0] ?? ''].join('|')
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    rows.push({ key: bankHash(`${base}|${n}`), date, dir: won > 0 ? 'in' : 'out', amount: Math.abs(won), who: who.slice(0, 60), note: note.slice(0, 120), ...(won < 0 && [...names, ...texts, ...pick(row, 'dir')].some((t) => /체크카드/.test(t)) ? { byCard: true } : {}) })
  }
  for (const b of backed) {
    const already = marked.findIndex((m) => m.who === b.who && m.amount === b.amount && m.date <= b.date)
    if (already >= 0) {
      marked.splice(already, 1)
      canceled -= 1
      continue
    }
    const i = rows.map((r, n) => ({ r, n })).filter(({ r }) => r.who === b.who.slice(0, 60) && r.amount === b.amount && r.date <= b.date).sort((x, y) => y.r.date.localeCompare(x.r.date))[0]?.n
    if (i !== undefined) rows.splice(i, 1)
  }
  const days = rows.map((r) => r.date).sort()
  return { rows, card, skipped, canceled, cut: Math.max(0, body.length - BANK_MAX_ROWS), from: days[0] ?? '', to: days[days.length - 1] ?? '', problem: rows.length ? '' : 'empty' }
}

/* ── 이름 견주기 ── */

const flat = (v: string) => companyKey(v).replace(/[()（）[\]·.,_-]/g, '')
const personOf = (v: string) => v.replace(/\s+/g, '').replace(/(대표이사|대표님?|이사|부장|차장|과장|대리|팀장|실장|사장|님|씨)$/g, '')

export interface NamedRecord {
  /** 회사 이름(견줄 꼴) */
  c: string
  people: string[]
  payers: string[]
}
type NameSource = Pick<ClientOpsRecord, 'companyName' | 'representativeName' | 'contactName'> & { fees?: readonly (Pick<FeeItem, 'note'> & Partial<Pick<FeeItem, 'receivedAt'>>)[] }
export const namesOf = (r: NameSource): NamedRecord => ({
  c: flat(r.companyName),
  people: [r.representativeName, r.contactName].map((n) => personOf(n ?? '')).filter((n) => n.length >= 2),
  // D-1051 받은 줄에서만 배운다 — 잘못 맞춰 되돌린 줄의 메모에 남은 이름으로 또 그 업체를 켜 두지 않게
  payers: [...new Set((r.fees ?? []).filter((f) => f.receivedAt !== null).flatMap((f) => payersIn(f.note ?? '').map(flat)))].filter((n) => n.length >= 2),
})

export type NameHit = 'company' | 'person' | 'payer' | ''
/** 얼마나 또렷한가 — 3 그대로(회사 · 대표 · 담당자 · 전에 맞다고 한 이름) · 2 은행이 자른 회사 이름 · 1 회사 이름이 섞여 있음 · 0 아님 */
export interface NameFit {
  hit: NameHit
  level: 0 | 1 | 2 | 3
}
const NONE: NameFit = { hit: '', level: 0 }
/** 여러 고객의 돈이 같은 이름으로 들어오는 곳 — 간편결제 · 결제 대행 · 은행. 한 업체 이름으로 배우지 않는다 */
const SHARED = /^(?:카카오페이|네이버페이|네이버파이낸셜|토스|토스페이|토스페이먼츠|비바리퍼블리카|kg이니시스|이니시스|나이스페이먼츠|나이스페이|나이스정보통신|페이코|nhn페이코|kcp|nhnkcp|스마트스토어|쿠팡|쿠팡페이|이지페이|ksnet|다날|헥토파이낸셜|갤럭시아머니트리|페이팔|paypal|stripe|스트라이프|.*은행|.*뱅크|.*카드)$/i
/** 회사 이름 옆에 붙어도 다른 회사가 되지 않는 말 — '가온 12월 자문료' */
const PAY_WORD = /^(?:\d+년?|\d+월분?|\d+차|자문료?|기장료?|수수료|컨설팅비?|계약금|중도금|잔금|착수금|대금|비용|입금|송금|주식회사|유한회사|주|유|대표|님)$/
const pieceFit = ({ c, people, payers }: NamedRecord, piece: string): NameFit => {
  const w = flat(piece)
  if (!w || isDull(piece)) return NONE
  const words = piece.split(/[\s()（）[\]/,·_-]+/).filter(Boolean)
  if (c && (w === c || (words.some((x) => flat(x) === c) && (c.length >= 3 || (c.length === 2 && words.every((x) => flat(x) === c || PAY_WORD.test(x) || people.includes(personOf(x)))))) || (c.length >= 3 && w.startsWith(c) && !/^[가-힣A-Za-z]/.test(w.slice(c.length))))) return { hit: 'company', level: 3 }
  if (payers.includes(w) && !SHARED.test(w)) return { hit: 'payer', level: 3 }
  const p = piece.replace(/\s+/g, '')
  for (const n of people) {
    if (personOf(p) === n || words.some((x) => personOf(x) === n)) return { hit: 'person', level: 3 }
    if (n.length >= 3 && p.startsWith(n) && p.length <= n.length + 6 && !/^[가-힣]/.test(p.slice(n.length))) return { hit: 'person', level: 3 }
  }
  // 은행은 이름을 자른다('한솔테크놀로지' → '한솔테크놀')
  if (c && w.length >= 4 && c.startsWith(w)) return { hit: 'company', level: 2 }
  if ((c.length >= 3 && w.includes(c)) || (c.length === 2 && words.some((x) => flat(x) === c))) return { hit: 'company', level: 1 }
  return NONE
}
/** 이 줄이 이 업체 이름인가 — 이름 칸 · 적요 · 메모를 하나씩 본다 */
export function nameFit(n: NamedRecord, who: string, note = ''): NameFit {
  let best = pieceFit(n, who)
  // 보낸 이름이 따로 있는데 메모에만 업체 이름이 있는 줄('박소개 · 한솔테크 소개비')은 그 업체가 보낸 돈이라고 단정하지 않는다
  const cap = best.level === 0 && !!who && !isDull(who) ? 2 : 3
  for (const piece of note.split(' · ')) {
    const f = pieceFit(n, piece)
    const level = Math.min(f.level, cap) as NameFit['level']
    if (level > best.level) best = { hit: f.hit, level }
  }
  return best
}
export const nameHit = (record: NameSource, who: string, note = ''): NameHit => nameFit(namesOf(record), who, note).hit
/** 다음부터 알아보게 남길 이름 — 은행 말('현금입금 · 스마트당행')과 여럿이 같이 쓰는 이름('카카오페이 · 토스')은 배우지 않는다 */
export const learnable = (row: Pick<BankRow, 'who'>): string => (isDull(row.who) || SHARED.test(flat(row.who)) ? '' : row.who)

/** 들어온 금액이 받을 돈과 맞는 꼴 — 그대로 · 부가세 10% 더함 · 3.3% 뗌 */
export const FIT_LABEL: Record<AmountFit, string> = { same: '', vat: '부가세 10% 더한 금액', withheld: '3.3% 뗀 금액' }
export { fitOf }
export type { AmountFit }

export interface BankFee {
  clientId: string
  clientName: string
  feeId: string
  label: string
  amount: number
  dueDate: string
  /** D-1039 받을 돈의 일부만 들어온 것 — amount 는 들어온 금액 */
  part?: boolean
}
/** 고를 수 있는 돈 하나 — 받을 돈(여러 달 묶음일 수 있다) 또는 '받을 돈' 으로 적어 둔 매출 */
export interface BankOption {
  key: string
  fees: BankFee[]
  income?: Income
  label: string
}
export type InKind = 'match' | 'maybe' | 'differ' | 'done' | 'own' | 'other'
export interface BankIn {
  row: BankRow
  kind: InKind
  /** match — 적을 돈 */
  pick: BankOption | null
  fit: AmountFit
  /** maybe — 고를 수 있는 돈 */
  options: BankOption[]
  /** 누구인지 아는 업체('' = 모름) */
  clientId: string
  clientName: string
  /** 사람에게 보일 까닭 한 줄 */
  why: string
  /** 이미 적은 돈과 같은 것일 수 있다 — 모두 고르기에 넣지 않는다 */
  doubt: boolean
  category: IncomeCategory
}
export type OutKind = 'cost' | 'card' | 'done' | 'own'
export interface BankOut {
  row: BankRow
  kind: OutKind
  why: string
  doubt: boolean
  category: CostCategory
}

export interface BankInput {
  records: readonly ClientOpsRecord[]
  subscriptions: readonly Subscription[]
  expenses: readonly Expense[]
  incomes: readonly Income[]
  settings: FinanceSettings
  /** 내 이름 · 내 회사 — 내 계좌끼리 옮긴 돈을 가른다 */
  own: readonly string[]
  workspaceId: string | null
  /** 이 창에서 방금 적은 줄 → 그 줄로 적은 돈(받을 돈 · 매출). 다시 맞추지 않고, 그 돈을 다른 줄이 가져가지도 않게 */
  wrote?: ReadonlyMap<string, readonly string[]>
}

/** 매출 · 비용으로 넣을 때 쓰는 줄 이름 — 작업공간까지 넣어 다른 작업공간과 부딪치지 않게 */
export const bankId = (kind: 'inc' | 'exp', workspaceId: string | null, row: BankRow): string => `${kind}_bank_${bankHash(`${workspaceId ?? 'local'}|${row.key}`)}`

const shiftYm = (ym: string, n: number): string => {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
const wonText = (n: number) => `${n.toLocaleString('ko-KR')}원`
/** 통장에 먼저 들어온 돈도 본다 — 받을 날보다 이만큼 앞서까지(켜 두는 것은 SOON_DAYS 안만) */
const EARLY_DAYS = 40
const SOON_DAYS = 10
/** 이보다 오래 밀린 돈은 금액만 같다고 권하지 않는다 */
const OVERDUE_DAYS = 180
/** 손으로 적은 입금 날은 실제와 며칠 다를 수 있다 */
const WROTE_DAYS = 7
const mdText = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const rowName = (row: BankRow) => row.who || row.note || (row.dir === 'in' ? '들어온 돈' : '나간 돈')
/** 두 이름이 같은 것을 말하나 — 한쪽이 다른 쪽을 품거나(2) · 두 글자 넘게 겹치거나(1) */
const nameShare = (a: string, b: string): 0 | 1 | 2 => {
  const [x, y] = [flat(a), flat(b)]
  if (x.length < 2 || y.length < 2) return 0
  if (x.includes(y) || y.includes(x)) return 2
  for (let i = 0; i + 2 <= x.length; i++) if (/^[가-힣]{2}$/.test(x.slice(i, i + 2)) && y.includes(x.slice(i, i + 2))) return 1
  return 0
}

const ownHit = (own: readonly string[], who: string): boolean => {
  const w = flat(who)
  return !!w && own.some((o) => flat(o).length >= 2 && flat(o) === w)
}

const openFees = (r: ClientOpsRecord): (FeeItem & { amount: number })[] =>
  r.fees
    .filter((f): f is FeeItem & { amount: number } => !f.receivedAt && !!f.amount && f.amount > 0)
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
const asFee = (r: ClientOpsRecord, f: FeeItem & { amount: number }): BankFee => ({ clientId: r.id, clientName: r.companyName, feeId: f.id, label: f.label, amount: f.amount, dueDate: f.dueDate ?? '' })

/** 이어진 묶음 — 한 줄로 두세 달 치를 보낸 돈. 하나짜리부터 */
function windows<T>(list: readonly T[]): T[][] {
  const out: T[][] = list.map((x) => [x])
  for (let i = 0; i < list.length; i++) for (let n = 2; n <= 12 && i + n <= list.length; n++) out.push(list.slice(i, i + n))
  return out
}
const feeOption = (fees: BankFee[]): BankOption => ({ key: fees.map((f) => `${f.clientId}:${f.feeId}`).join('+'), fees, label: `${fees[0].clientName} ${fees.map((f) => f.label).join(' · ')}` })
const incomeOption = (x: Income): BankOption => ({ key: `inc:${x.id}`, fees: [], income: x, label: `매출 '${x.name}'` })

/** 이 돈이 가리키는 것 — 한 돈을 두 줄에 맞추지 않게 */
export const optionParts = (o: BankOption): string[] => (o.income ? [`inc:${o.income.id}`] : o.fees.map((f) => `${f.clientId}:${f.feeId}`))
/** 매출에 적은 이름과 보낸 이름 — 3 그 이름으로 시작하거나 낱말이 그대로 · 1 섞여 있음('컨설팅' ↔ '한국컨설팅협회') · 0 아님 */
const incomeName = (name: string, who: string): 0 | 1 | 3 => {
  const [n, w] = [flat(name), flat(who)]
  if (n.length < 2 || w.length < 2 || isDull(who) || SHARED.test(w)) return 0
  if (n === w || (w.length >= 3 && n.startsWith(w)) || (n.length >= 3 && w.startsWith(n)) || (w.length >= 3 && name.split(/[\s()·,_-]+/).some((x) => flat(x) === w))) return 3
  return n.includes(w) || w.includes(n) ? 1 : 0
}
const gapOf = (a: string, b: string) => Math.abs(daysBetween(a, b))
/** 받을 날이 이만큼 안에 왔나 — 날을 모르면 언제든 */
const dueWithin = (due: string, date: string, days: number) => !due || daysBetween(date, due) <= days

/** 이 줄이 될 수 있는 돈 */
interface Cand {
  opt: BankOption
  fit: AmountFit
  level: number
  /** 받을 날(여러 달 묶음이면 마지막 달) */
  due: string
}
/** 이미 받았다고 적어 둔 것 — 하나 또는 같은 날 이어 적은 여러 달 */
interface Got {
  parts: string[]
  amount: number
  on: string
  due: string
  label: string
  clientId: string
  clientName: string
  /** 통장에서 넣은 매출 — 실제 거래 날 · 이름 그대로라 다른 날 줄과 견주지 않는다 */
  bank: boolean
  name: string
}

/**
 * 들어온 돈 — 줄마다 무엇인지. 앞 날짜부터 받을 돈을 하나씩 쓴다(한 돈을 두 줄에 맞추지 않는다).
 *
 * 켜 두는 것(match)은 넷이 모두 맞을 때만: 이름이 그대로 · 받을 날이 됐고 · 될 수 있는 돈이 하나뿐이거나 밀린 달만큼 줄이 다 있고 · 그 돈이 이미 적혀 있을 까닭이 없을 때.
 */
export function matchIns(rows: readonly BankRow[], input: BankInput): BankIn[] {
  const ins = rows.filter((r) => r.dir === 'in')
  const days = rows.map((r) => r.date).sort()
  const [from, to] = [days[0] ?? '', days[days.length - 1] ?? '']
  const out = new Map<string, BankIn>()
  /** 다른 줄이 이미 가진 것 — 받을 돈 · 입금으로 적은 돈 · 매출 */
  const used = new Set<string>()
  const put = (row: BankRow, over: Partial<BankIn> & { kind: InKind }) => out.set(row.key, { row, pick: null, fit: 'same', options: [], clientId: '', clientName: '', why: '', doubt: false, category: incomeKindOf(`${row.who} ${row.note}`), ...over })
  const byDate = [...ins].sort((a, b) => a.date.localeCompare(b.date))
  const rest = () => byDate.filter((r) => !out.has(r.key))
  const live = (r: ClientOpsRecord) => !r.archivedAt

  const named = input.records.map((r) => ({ r, n: namesOf(r) }))
  const found = new Map<string, { hits: ClientOpsRecord[]; level: number }>()
  /** 이름이 맞는 업체 — 그대로 맞는 곳이 있으면 비슷한 곳은 버린다 */
  const hitsOf = (row: BankRow) => {
    const k = `${row.who}|${row.note}`
    let v = found.get(k)
    if (!v) {
      const all = named.map(({ r, n }) => ({ r, level: nameFit(n, row.who, row.note).level })).filter((x) => x.level > 0)
      const level = Math.max(0, ...all.map((x) => x.level))
      v = { hits: all.filter((x) => x.level === level).map((x) => x.r), level }
      found.set(k, v)
    }
    return v
  }

  // ── 이미 받았다고 적어 둔 것들
  const gots: Got[] = input.records.flatMap((r) => {
    const byDay = new Map<string, (FeeItem & { amount: number })[]>()
    for (const f of r.fees) if (f.receivedAt && f.amount && f.amount > 0) byDay.set(f.receivedAt, [...(byDay.get(f.receivedAt) ?? []), f as FeeItem & { amount: number }])
    return [...byDay].flatMap(([on, fees]) => {
      const list = [...fees].sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
      return windows(list).map((w): Got => ({ parts: w.map((f) => `${r.id}:${f.id}`), amount: w.reduce((n, f) => n + f.amount, 0), on, due: w[w.length - 1].dueDate ?? '', label: `${r.companyName} ${w.map((f) => f.label).join(' · ')}`, clientId: r.id, clientName: r.companyName, bank: false, name: '' }))
    })
  })
  const paid: Got[] = input.incomes.filter((x) => x.received).map((x) => ({ parts: [`inc:${x.id}`], amount: x.amount, on: x.date, due: '', label: `매출 '${x.name}'`, clientId: x.clientId, clientName: '', bank: x.id.includes('_bank_'), name: x.name }))
  const loose = (g: { parts: string[] }) => !g.parts.some((k) => used.has(k))
  const take = (g: { parts: string[] }) => g.parts.forEach((k) => used.add(k))
  const single = (g: Got) => g.parts.length === 1
  const nearestFirst = (row: BankRow) => (a: Got, b: Got) => gapOf(a.on, row.date) - gapOf(b.on, row.date) || a.parts.length - b.parts.length
  const doneBy = (row: BankRow, g: Got) => {
    take(g)
    put(row, { kind: 'done', clientId: g.clientId, clientName: g.clientName, why: g.name ? `매출에 이미 적었어요 — ${g.name}` : `이미 입금으로 적었어요 — ${g.label}` })
  }

  // ── 1) 이미 적은 것이 분명한 줄
  for (const row of byDate) {
    const parts = input.wrote?.get(row.key)
    if (!parts) continue
    parts.forEach((k) => used.add(k))
    put(row, { kind: 'done', why: '방금 적었어요' })
  }
  const byId = new Map(input.incomes.map((x) => [x.id, x]))
  for (const row of rest()) {
    const x = byId.get(bankId('inc', input.workspaceId, row))
    if (!x) continue
    used.add(`inc:${x.id}`)
    put(row, { kind: 'done', why: `매출에 이미 적었어요 — ${x.name}` })
  }
  for (const row of rest()) {
    const { hits, level } = hitsOf(row)
    const ids = new Set(hits.map((r) => r.id))
    const g = level >= 2 ? gots.find((v) => ids.has(v.clientId) && v.on === row.date && loose(v) && fitOf(row.amount, v.amount)) : undefined
    if (g) doneBy(row, g)
  }

  /** 지금 이 줄이 될 수 있는 돈 — 이름이 맞는 업체의 받을 돈(하나 · 이어진 여러 달) + 받을 돈으로 적어 둔 매출 */
  const free = (r: ClientOpsRecord) => openFees(r).filter((f) => !used.has(`${r.id}:${f.id}`))
  const owed = input.incomes.filter((x) => !x.received)
  const candsOf = (row: BankRow): Cand[] => {
    const { hits, level } = hitsOf(row)
    const mine = hits.filter(live)
    const list: Cand[] = mine.flatMap((r) => {
      const fees = free(r).filter((f) => dueWithin(f.dueDate ?? '', row.date, EARLY_DAYS))
      const groups = [fees, ...[...new Set(fees.map((f) => f.monthly).filter(Boolean))].map((m) => fees.filter((f) => f.monthly === m))]
      const all = groups.flatMap(windows)
      for (const want of ['same', 'vat', 'withheld'] as const) {
        const seen = new Set<string>()
        const fits = all.flatMap((w): Cand[] => {
          if (fitOf(row.amount, w.reduce((n, f) => n + f.amount, 0)) !== want) return []
          const opt = feeOption(w.map((f) => asFee(r, f)))
          if (seen.has(opt.key)) return []
          seen.add(opt.key)
          return [{ opt, fit: want, level, due: w[w.length - 1].dueDate ?? '' }]
        })
        if (fits.length > 0) return fits
      }
      return []
    })
    for (const x of owed) {
      if (used.has(`inc:${x.id}`) || x.amount !== row.amount || !dueWithin(x.date, row.date, EARLY_DAYS) || daysBetween(x.date, row.date) > OVERDUE_DAYS) continue
      const fit = mine.some((r) => r.id === x.clientId) ? level : incomeName(x.name, row.who)
      if (fit > 0) list.push({ opt: incomeOption(x), fit: 'same', level: fit, due: x.date })
    }
    return list
  }
  /** 이름이 맞는 곳에 이미 적어 둔 같은 금액 — 이 줄과 가장 가까운 것 */
  const wroteNear = (row: BankRow, within: number): Got | null => {
    const ids = new Set(hitsOf(row).hits.map((r) => r.id))
    return (
      [...gots, ...paid]
        .filter((g) => loose(g) && gapOf(g.on, row.date) <= (g.bank ? 0 : within) && !!fitOf(row.amount, g.amount) && (ids.has(g.clientId) || (!!g.name && incomeName(g.name, row.who) > 0)))
        .sort(nearestFirst(row))[0] ?? null
    )
  }

  // 통장에서 넣은 매출은 같은 날 같은 이름일 때만(다른 꼴로 내려받은 같은 내역) · 손으로 적은 것은 며칠 달라도 — 곧 받을 다른 돈이 없고, 적은 날이 이 내역 안일 때만 '이미 적은 것'(지난달 파일에서 적은 돈으로 이달 줄을 숨기지 않게)
  for (const row of rest()) {
    const g = paid.find((v) => v.bank && loose(v) && v.amount === row.amount && v.on === row.date && flat(v.name) === flat(rowName(row)))
    if (g) doneBy(row, g)
  }
  for (const row of rest()) {
    if (candsOf(row).some((c) => dueWithin(c.due, row.date, SOON_DAYS))) continue
    const { hits, level } = hitsOf(row)
    const ids = new Set(level === 3 ? hits.map((r) => r.id) : [])
    const g = [...gots, ...paid]
      .filter((v) => !v.bank && loose(v) && ((v.on >= from && v.on <= to) || v.on.slice(0, 7) === row.date.slice(0, 7)) && fitOf(row.amount, v.amount) && (v.name ? gapOf(v.on, row.date) <= 3 && (ids.has(v.clientId) || incomeName(v.name, row.who) === 3) : gapOf(v.on, row.date) <= WROTE_DAYS && ids.has(v.clientId)))
      .sort(nearestFirst(row))[0]
    if (g) doneBy(row, g)
  }

  // ── 2) 이름 + 금액 — 날짜 차례로
  /** 앞 줄이 가리키고 있는 돈(아직 사람이 켜지 않음) */
  const held = new Set<string>()
  const settled = new Set(used)
  const todo = rest()
  for (const row of todo) {
    const cands = candsOf(row)
    if (cands.length === 0) continue
    const isHeld = (c: Cand) => optionParts(c.opt).some((k) => held.has(k))
    const near = (c: Cand) => (c.due ? gapOf(c.due, row.date) : 30)
    const soon = cands.filter((c) => dueWithin(c.due, row.date, SOON_DAYS))
    const { hits } = hitsOf(row)
    const sureOwner = new Set(cands.map((c) => c.opt.fees[0]?.clientId ?? '')).size === 1
    let pick: Cand | null = soon.length === 1 && (cands.length === 1 || sureOwner) ? soon[0] : null
    if (pick && isHeld(pick)) pick = null
    if (!pick && soon.length > 1 && sureOwner && soon.every((c) => c.opt.fees.length === 1 && c.fit === soon[0].fit)) {
      // 밀린 달이 여럿 — 같은 금액의 줄이 그만큼 다 있을 때만 앞 달부터 하나씩. 모자라면 어느 달인지 묻는다
      const client = hits.find((r) => r.id === soon[0].opt.fees[0].clientId)
      const mates = todo.filter((r) => (out.get(r.key)?.kind ?? 'maybe') !== 'match' && hitsOf(r).hits.some((h) => h.id === client?.id) && fitOf(r.amount, soon[0].opt.fees[0].amount) === soon[0].fit)
      const last = mates[mates.length - 1]?.date ?? row.date
      const open = client ? free(client).filter((f) => fitOf(row.amount, f.amount) === soon[0].fit && dueWithin(f.dueDate ?? '', last, SOON_DAYS)) : []
      // 이미 받았다고 적어 둔 달의 줄이 이 가운데 섞여 있을 수 있다
      const noted = gots.filter((g) => single(g) && g.clientId === client?.id && !settled.has(g.parts[0]) && fitOf(row.amount, g.amount) === soon[0].fit && daysBetween(mates[0]?.date ?? row.date, g.on) >= -WROTE_DAYS && daysBetween(last, g.on) <= WROTE_DAYS).length
      if (open.length + noted <= mates.length) pick = soon.find((c) => !isHeld(c)) ?? null
    }
    const wrote = wroteNear(row, 45)
    const target = pick ?? [...cands].sort((a, b) => near(a) - near(b))[0]
    const options = [...cands].sort((a, b) => Number(isHeld(a)) - Number(isHeld(b)) || near(a) - near(b)).slice(0, 12)
    const why =
      wrote && (gapOf(wrote.on, row.date) <= WROTE_DAYS || Math.min(gapOf(wrote.on, row.date), wrote.due ? gapOf(wrote.due, row.date) : 99) <= near(target))
        ? `${wrote.label} — ${mdText(wrote.on)}에 이미 입금으로 적었어요. 다른 돈이면 켜 주세요`
        : !pick && cands.length > 1
          ? new Set(cands.map((c) => c.opt.fees[0]?.clientId ?? '')).size > 1 && hits.filter(live).length > 1
            ? '같은 이름의 업체가 여럿이에요 — 어느 곳인지 골라 주세요'
            : '맞는 돈이 여럿이에요 — 어느 것인지 골라 주세요'
          : target.level < 3
            ? '이름이 조금 달라요 — 맞으면 켜 주세요'
            : !pick && isHeld(target)
              ? '앞의 다른 줄도 같은 돈을 가리켜요 — 맞는 쪽만 켜 주세요'
              : !dueWithin(target.due, row.date, SOON_DAYS)
                ? `아직 받을 날(${mdText(target.due)}) 전이에요 — 미리 보낸 돈이면 켜 주세요`
                : ''
    const owners = new Set(cands.map((c) => c.opt.fees[0]?.clientId ?? c.opt.income?.clientId ?? ''))
    const owner = owners.size === 1 ? input.records.find((r) => r.id === [...owners][0]) : undefined
    const base = { fit: target.fit, clientId: owner?.id ?? '', clientName: owner?.companyName ?? '' }
    // D-1051 이름만으로 맞춘 줄(회사 이름이 아님) — 같은 날 같은 금액이 다른 업체에 이미 입금으로 적혀 있으면 켜 두지 않는다(같은 돈이 두 업체에 들어가지 않게)
    const elsewhere = pick && !why && target.level === 3 && !hits.some((r) => nameFit(namesOf(r), row.who, row.note).hit === 'company') ? gots.find((g) => loose(g) && single(g) && g.on === row.date && g.amount === row.amount && g.clientId !== owner?.id) : undefined
    if (elsewhere) {
      take(elsewhere)
      optionParts(target.opt).forEach((k) => held.add(k))
      put(row, { kind: 'maybe', ...base, options: options.map((c) => c.opt), why: `${elsewhere.label} — 같은 날 이미 입금으로 적었어요. 다른 돈이면 켜 주세요`, doubt: true })
    } else if (why || !pick) {
      const doubt = !!wrote && why.includes('이미 입금으로')
      // 이미 적은 돈일 수 있다고 알린 것은 다음 줄에 또 쓰지 않는다
      if (doubt && wrote) take(wrote)
      if (options.length === 1) optionParts(options[0].opt).forEach((k) => held.add(k))
      put(row, { kind: 'maybe', ...base, options: options.map((c) => c.opt), why: why || '맞으면 켜 주세요', doubt })
    } else {
      optionParts(pick.opt).forEach((k) => used.add(k))
      put(row, { kind: 'match', ...base, pick: pick.opt, why: FIT_LABEL[pick.fit] })
    }
  }

  // ── 3) 이름은 모르지만 금액이 같은 곳 · 이름만 같은 곳 · 나머지
  for (const row of rest()) {
    // 이미 적어 둔 돈일 수 있으면 숨기지 않고 알린다 — 이름이 맞는 곳은 45일, 이름을 모르면 며칠 안의 같은 금액
    const wrote =
      wroteNear(row, 45) ??
      [...gots, ...paid].filter((g) => single(g) && loose(g) && g.amount === row.amount && gapOf(g.on, row.date) <= (g.bank ? 0 : g.name ? 3 : WROTE_DAYS)).sort(nearestFirst(row))[0] ??
      null
    if (wrote) take(wrote)
    const said = wrote ? `${wrote.label} — ${mdText(wrote.on)}에 이미 적은 돈일 수 있어요. 다른 돈이면 켜 주세요` : ''
    const doubt = !!wrote
    const { hits, level } = hitsOf(row)
    const mine = level === 3 ? hits.filter(live) : []
    const one = mine.length === 1 ? mine[0] : null
    const soon = one && !wrote && contractStageOf(one.status) !== 'pre' ? free(one).find((f) => dueWithin(f.dueDate ?? '', row.date, EARLY_DAYS)) : undefined
    if (one && soon) {
      // D-1039 적어 둔 것보다 적게 들어왔으면 일부로 받을 수 있게(나머지는 받을 돈으로 남긴다) · 더 많으면 예전처럼 따로 받은 돈만
      const less = row.amount < soon.amount
      const part: BankOption = { key: `part:${one.id}:${soon.id}`, fees: [{ ...asFee(one, soon), amount: row.amount, part: true }], label: `${soon.label} 일부 — 남은 ${wonText(soon.amount - row.amount)}` }
      put(row, { kind: 'differ', clientId: one.id, clientName: one.companyName, options: less ? [part] : [], why: `받을 돈은 ${soon.label} ${wonText(soon.amount)} — ${less ? '일부만 받았거나 ' : ''}따로 받은 돈이면 켜 주세요`, doubt: true })
      continue
    }
    if (ownHit(input.own, row.who)) {
      put(row, { kind: 'own', why: '내 이름으로 들어온 돈 — 내 계좌끼리 옮긴 돈이면 매출이 아니에요' })
      continue
    }
    if (!one) {
      const byNear = (a: { due: string }, b: { due: string }) => gapOf(a.due, row.date) - gapOf(b.due, row.date)
      const can = (due: string) => !!due && dueWithin(due, row.date, EARLY_DAYS) && daysBetween(due, row.date) <= OVERDUE_DAYS
      const options = [
        ...input.records.filter(live).flatMap((r) => free(r).filter((f) => f.amount === row.amount && can(f.dueDate ?? '')).map((f) => ({ opt: feeOption([asFee(r, f)]), due: f.dueDate ?? '' })).sort(byNear).slice(0, 3)),
        ...owed.filter((v) => !used.has(`inc:${v.id}`) && v.amount === row.amount && can(v.date)).map((v) => ({ opt: incomeOption(v), due: v.date })),
      ]
        .sort(byNear)
        .map((x) => x.opt)
      if (options.length > 0 && options.length <= 40) {
        put(row, { kind: 'maybe', options, doubt, why: said || (options.length === 1 ? '보낸 이름은 다르지만 금액이 같아요 — 맞으면 켜 주세요' : `금액이 같은 돈이 ${options.length}개 — 맞는 것을 골라 주세요`) })
        continue
      }
    }
    put(row, { kind: 'other', clientId: one?.id ?? '', clientName: one?.companyName ?? '', doubt, why: said || (one ? '받을 돈에 없는 입금이에요' : '') })
  }
  return ins.map((r) => out.get(r.key) as BankIn).sort((a, b) => a.row.date.localeCompare(b.row.date))
}

/** 강사협회 · 강사료 · 강연료로 들어온 돈은 강의 매출 — 말로 적기의 낱말표(INCOME_CAT)는 비용을 가르는 데도 써서 여기에만 더한다 */
const incomeKindOf = (text: string): IncomeCategory => (/강사|강연/.test(text) ? 'lecture' : incomeCategoryOf(text))

/** 통장 · 카드 내역에만 나오는 가게 이름 — 이름만으로 무엇에 쓴 돈인지 아는 곳 */
const SHOP: readonly [CostCategory, RegExp][] = [
  ['meal', /스타벅스|투썸|이디야|메가\s*엠?지?씨?커피|컴포즈|빽다방|파리바게|뚜레쥬르|배달의\s*민족|배민|요기요|쿠팡이츠|식당|김밥|국밥|치킨|버거/],
  ['travel', /주유소|칼텍스|오일뱅크|에스오일|S-?OIL|코레일|한국철도|SRT|고속도로|쏘카|호텔/i],
  ['office', /다이소|오피스디포|알파문구|교보문고|우체국/],
  ['telecom', /^KT|SK\s*텔레콤|SKT|LG\s*U|유플러스/i],
]
const spentOn = (text: string): CostCategory => {
  const known = costCategoryOf(text)
  return known !== 'etc' ? known : (SHOP.find(([, re]) => re.test(text))?.[0] ?? 'etc')
}
const CARD_BILL = /카드\s*(대금|결제|값|이용|출금)|^(신한|삼성|현대|국민|KB|케이비|롯데|하나|우리|BC|비씨|농협|NH|엔에이치|씨티|IBK|기업|SC|수협|신협|새마을금고|우체국|전북|광주|제주|부산|대구|경남|카카오|토스)\s*(은행|뱅크|페이|농협|국민|기업|비씨|BC)*\s*카드/i

/** 정기 결제 이름은 우리말로 · 카드 내역은 영어로 오는 곳 */
const ALIAS: readonly RegExp[] = [
  /넷플릭스|netflix/i, /챗\s*(?:지피티|gpt)|chat\s*gpt|openai|오픈에이아이/i, /클로드|claude|anthropic/i, /제미나이|gemini/i, /퍼플렉시티|perplexity/i, /유튜브|youtube/i, /디즈니|disney/i, /어도비|adobe/i,
  /마이크로소프트|microsoft|msft/i, /노션|notion/i, /캔바|canva/i, /줌(?=\s|$)|zoom/i, /드롭박스|dropbox/i, /애플|apple/i, /커서|cursor/i, /피그마|figma/i, /깃허브|github/i, /미드저니|midjourney/i, /슬랙|slack/i, /버셀|vercel/i, /수파베이스|supabase/i, /스포티파이|spotify/i,
]
const sameThing = (a: string, b: string) => (ALIAS.some((re) => re.test(a) && re.test(b)) ? 2 : nameShare(a, b))

/** 나간 돈 — 이미 세고 있는 것이 분명한 줄(정기 결제 · 적은 비용 · 영업자 수수료)은 빼고, 같은 돈일 수 있는 줄은 그렇다고 알린다 */
export function matchOuts(rows: readonly BankRow[], input: BankInput): BankOut[] {
  const outs = rows.filter((r) => r.dir === 'out').sort((a, b) => a.date.localeCompare(b.date))
  // 달이 바뀌는 무렵(12/31 에 적고 1/1 에 빠진 돈)도 견주게 앞뒤 한 달까지
  const months = new Set(outs.flatMap((r) => [-1, 0, 1].map((n) => shiftYm(ymOf(r.date), n))))
  const lines = [...months].flatMap((ym) => costInMonth({ subscriptions: input.subscriptions, expenses: input.expenses, records: input.records, settings: input.settings }, ym).lines)
  type Line = (typeof lines)[number]
  const key = (l: Line) => (l.source === 'subscription' ? `${l.id}:${ymOf(l.date)}` : l.id)
  const used = new Set<string>()
  const out = new Map<string, BankOut>()
  const WITHIN = { subscription: 6, expense: 3, agent: 14 } as const
  const SAY = { subscription: '정기 결제에 있어요', expense: '비용에 이미 적었어요', agent: '영업자 수수료로 이미 세고 있어요' } as const
  const catOf = (row: BankRow) => spentOn(`${row.who} ${row.note}`)
  const done = (row: BankRow, l: Line) => {
    used.add(key(l))
    const other = l.source === 'subscription' && l.krw !== row.amount ? `(적어 둔 금액 ${wonText(l.krw)})` : ''
    out.set(row.key, { row, kind: 'done', why: `${SAY[l.source]} — ${l.name}${other}`, doubt: false, category: catOf(row) })
  }
  const refunds = input.records.flatMap((r) => r.fees.flatMap((f) => refundsOf(f).map((x) => ({ key: `refund:${x.id}`, on: x.on, amount: x.amount, names: namesOf(r), label: `${r.companyName} ${f.label}` }))))
  const payers = input.records.flatMap((r) => {
    const most = r.fees.reduce((n, f) => n + (f.receivedAt ? (keptOf(f) ?? 0) : 0), 0)
    return most > 0 ? [{ name: r.companyName, names: namesOf(r), most }] : []
  })
  const byId = new Map(lines.map((l) => [l.id, l]))
  for (const row of outs) {
    const l = byId.get(`exp:${bankId('exp', input.workspaceId, row)}`)
    if (l) done(row, l)
  }
  const gap = (l: Line, row: BankRow) => Math.abs(daysBetween(l.date, row.date))
  const fromBank = (l: Line) => l.id.includes('_bank_')
  const nearest = (row: BankRow, ok: (l: Line) => boolean) => lines.filter((l) => !used.has(key(l)) && gap(l, row) <= WITHIN[l.source] && ok(l)).sort((a, b) => gap(a, row) - gap(b, row))[0]
  for (const row of outs) {
    if (out.has(row.key)) continue
    if (input.wrote?.has(row.key)) {
      out.set(row.key, { row, kind: 'done', why: '방금 적었어요', doubt: false, category: catOf(row) })
      continue
    }
    const text = `${row.who} ${row.note}`
    const l = nearest(row, (v) => {
      if (fromBank(v)) return v.krw === row.amount && v.date === row.date && flat(v.name) === flat(rowName(row))
      // 정기 결제는 이름이 맞으면 금액이 조금 달라도(달러 환율 · 오른 요금) 그 결제다
      if (v.source === 'subscription') return sameThing(v.name, text) === 2 && Math.abs(v.krw - row.amount) <= Math.max(v.krw, row.amount) * 0.3
      if (v.krw !== row.amount) return false
      // 영업자 수수료는 그 사람 이름으로만('특허수수료' 의 '수수료' 가 겹친다고 숨기지 않는다)
      if (v.source === 'agent') return nameShare(/^영업자 수수료 · (.+?) \(/.exec(v.name)?.[1] ?? '', text) === 2
      const share = sameThing(v.name, text)
      return share === 2 || (share === 1 && v.date === row.date)
    })
    if (l) done(row, l)
  }
  for (const row of outs) {
    if (out.has(row.key)) continue
    const category = catOf(row)
    const text = `${row.who} ${row.note}`
    // D-1050 고객에게 돌려준 돈은 비용이 아니다 — 이미 [돌려줬어요] 로 적었으면 끝난 줄
    const back = refunds.filter((x) => !used.has(x.key) && x.amount === row.amount && Math.abs(daysBetween(x.on, row.date)) <= 3).sort((a, b) => nameFit(b.names, row.who, row.note).level - nameFit(a.names, row.who, row.note).level || Math.abs(daysBetween(a.on, row.date)) - Math.abs(daysBetween(b.on, row.date)))[0]
    if (back && nameFit(back.names, row.who, row.note).level >= 2) {
      used.add(back.key)
      out.set(row.key, { row, kind: 'done', why: `돌려준 돈으로 이미 적었어요 — ${back.label}`, doubt: false, category })
      continue
    }
    if (ownHit(input.own, row.who)) out.set(row.key, { row, kind: 'own', why: '내 이름으로 보낸 돈 — 내 계좌끼리 옮긴 돈이면 비용이 아니에요', doubt: false, category })
    else if (!row.byCard && !/체크카드/.test(text) && CARD_BILL.test(row.who || text)) out.set(row.key, { row, kind: 'card', why: '카드값이에요 — 카드로 쓴 것을 따로 적었다면 두 번 세게 돼요', doubt: false, category })
    else {
      // 통장에서 이미 적은 체크카드 줄을 카드 내역으로 또 넣는 일이 많다 — 같은 날 같은 금액이면 알린다
      const l = nearest(row, (v) => v.krw === row.amount && (!fromBank(v) || v.date === row.date))
      if (l) used.add(key(l))
      if (back) used.add(back.key)
      // 이름이 고객 이름 그대로이고 그 고객에게 받은 돈이 이만큼 있으면 — 돌려준 돈일 수 있다
      const paidBy = l || back ? undefined : payers.find((x) => x.most >= row.amount && nameFit(x.names, row.who, row.note).level === 3)
      const WHERE = { subscription: '정기 결제', expense: '비용에 적은', agent: '' } as const
      out.set(row.key, { row, kind: 'cost', why: l
          ? `${[WHERE[l.source], `'${l.name}'`].filter(Boolean).join(' ')}(${mdText(l.date)}) 돈일 수 있어요 — 다른 돈이면 켜 주세요`
          : back
            ? `돌려준 돈(${back.label})일 수 있어요 — 다른 돈이면 켜 주세요`
            : paidBy
              ? `고객 이름이에요 — 돌려준 돈이면 켜지 말고 ${paidBy.name} 수금 탭에서 [돌려줬어요] 로 적어 주세요`
              : '',
        doubt: !!(l || back || paidBy),
        category,
      })
    }
  }
  return outs.map((r) => out.get(r.key) as BankOut)
}
