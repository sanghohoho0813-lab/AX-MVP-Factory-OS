/**
 * D-1124 견적서 · 청구서 한 장 — 고객 회사에서 결제하기 전에 늘 달라고 하는 종이.
 *
 *  - 새로 적을 것이 거의 없게: 견적서는 제안한 일에서, 청구서는 아직 안 받은 돈에서, 공급자 칸은 내 정보에서 가져온다.
 *  - 금액은 적힌 그대로. 부가세는 **사람이 고른 대로만** 나눈다(고르지 않으면 나누지 않고 금액만 — 짐작하지 않는다).
 *  - 종이 모양은 그림 글(SVG) 한 벌 — 미리 보기 · 인쇄 · 그림 저장이 같은 종이다.
 *  - 보내지 않는다(인쇄 · 그림으로 저장/넘기기 · 글 복사까지). 세금계산서가 아니다 — 세금계산서는 홈택스에서(`taxInvoice`).
 * 규칙으로 만든 종이다(AI 아님).
 */
import type { ClientOpsRecord, FeeItem } from '../types/clientOps'
import { formatBusinessNumber } from '../lib/format'
import { NOTO_SANS } from '../lib/notoFont'
import { customerWho } from './customerWho'
import { EVERY, EVERY_WORD, everyOf, everyOfLine, type Every } from './feeEvery'
import { feeSayName } from './feeParts'
import { feeStateOf, fundingFactsOf, notDueYet, type FeeState } from './feeStatus'
import { leftAs } from './leftClient'
import { savedRenew } from './renewOffer'
import { spanSay } from './workSpan'
import { invoiceSplit } from './taxInvoice'

export type BillKind = 'quote' | 'bill'
/** 따로 받음 · 금액에 들어 있음 · 나누지 않음 */
export type BillVat = 'excl' | 'incl' | 'none'
export const BILL_WORD: Record<BillKind, string> = { quote: '견적서', bill: '청구서' }
/** 한 장에 들어가는 줄 — 넘으면 말없이 빼지 않고 나눠 만들게 한다 */
export const BILL_LINES_MAX = 15
export const BILL_NAME_MAX = 40
/** 제안서의 '어디까지 해 드리는지' 와 같은 길이 — 범위를 적은 글이 중간에 끊기지 않게 */
export const BILL_NOTE_MAX = 120
export const BILL_TERMS_MAX = 120

export interface BillLine {
  id: string
  name: string
  note: string
  /** 원 — 비우면 '협의'(견적서만) */
  won: number | null
  /** 몇 달에 한 번 받는 돈인가(0 = 한 번) */
  every: Every | 0
  /** 청구서 — 그 돈 */
  feeId?: string
  /** 그 돈에 따로 적어 둔 부가세 — 종이 전체에서 고른 것보다 먼저 */
  vat?: BillVat
  /** 가져올 때의 금액 — 창을 연 뒤 바뀌었는지 본다(0 = 금액을 안 적어 둔 돈) */
  was?: number
  /** 가져올 때의 이름 · 부가세 · 받을 날 — 다른 기기에서 고쳤는지 본다 */
  from?: string
  /** 받을 날 — '언제까지 내시면' 을 켠 줄에서 고른다 */
  due?: string
  /** 처음부터 켜 둘까 */
  on: boolean
  /** 화면에만 — '받을 날 1/10 · 3일 지남' */
  hint?: string
}

/** 설명 칸 — 길면 하는 일을 줄이고 기간은 지킨다('… 걸리는 기간 약' 에서 잘리지 않게) */
function noteOf(scope: string, span: string): string {
  const room = BILL_NOTE_MAX - (span ? span.length + 3 : 0)
  return [scope.length > room ? `${scope.slice(0, room - 1).trimEnd()}…` : scope, span].filter(Boolean).join(' · ')
}

/**
 * 견적서에 넣을 것 — 적어 둔 제안에서(없으면 빈 목록 — 직접 적는다).
 * 계약까지 끝난 제안은 지난 것이다 — 그 금액을 새 견적으로 내밀지 않는다(재계약 제안을 만들어 두었으면 그 금액).
 */
export function quoteLines(record: ClientOpsRecord): BillLine[] {
  const p = record.sales?.proposal
  if (!p || p.status === '계약 완료') {
    const next = savedRenew(record)
    if (!next) return []
    return [
      ...next.monthly.map((m) => ({ name: m.name, won: m.amount > 0 ? m.amount : null, every: everyOf(m.id) as Every | 0 })),
      ...next.once.map((o) => ({ name: o.name, won: o.amount && o.amount > 0 ? o.amount : null, every: 0 as Every | 0 })),
    ]
      .filter((l) => l.name.trim())
      .map((l, i) => ({ id: `q${i}`, name: feeSayName(l.name).slice(0, BILL_NAME_MAX), note: '', won: l.won, every: l.every, on: true, hint: '재계약 제안' }))
  }
  // 보류한 제안 · 이탈한 곳의 제안은 꺼 둔 채 — 다시 드릴 때만 켠다
  const lost = record.sales?.stage === 'lost'
  const held = p.status === '보류' || lost
  const heldWord = lost ? '이탈한 곳의 제안' : '보류한 제안'
  const say = (...w: (string | false | undefined)[]) => {
    const hint = w.filter(Boolean).join(' · ')
    return hint ? { hint } : {}
  }
  if (p.lines?.length) return p.lines.map((l, i) => ({ id: `q${i}`, name: l.name, note: noteOf(l.scope ?? '', spanSay(l.span)), won: l.fee ? Math.round(l.fee * 10_000) : null, every: everyOfLine(l), on: !l.opt && !held, ...say(l.opt && '원하시면 더 해 드릴 일', held && heldWord) }))
  const names = (p.packages ?? []).map((n) => n.trim()).filter(Boolean)
  if (!names.length) return []
  // 상품표로 만든 제안은 합계만 안다 — 항목마다 금액을 나눠 지어내지 않고 한 줄로(이름이 길면 나머지는 설명에)
  const all = names.join(' · ')
  const short = all.length <= BILL_NAME_MAX
  return [
    {
      id: 'q0',
      name: short ? all : `${names[0]} 외 ${names.length - 1}건`.slice(0, BILL_NAME_MAX),
      note: short ? '' : all.length <= BILL_NOTE_MAX ? all : `${all.slice(0, BILL_NOTE_MAX - 1)}…`,
      won: p.feeManwon > 0 ? Math.round(p.feeManwon * 10_000) : null,
      every: 0,
      on: !held,
      // 월 보험료는 보험회사에 내시는 돈이라 우리 견적에 넣지 않는다
      ...say(held && heldWord, !!p.monthly?.premium && `월 보험료 ${p.monthly.premium.toLocaleString('ko-KR')}만원은 넣지 않았어요`),
    },
  ]
}

/* ── 비용 조건 글의 부가세 ── */
const VAT_WORD = '(?:부가(?:가치)?세|부과세|부가(?=\\s*(?:별도|따로|포함|미포함|불포함))|세금(?=\\s*(?:별도|따로|포함|미포함|불포함))|V\\.?\\s?A\\.?\\s?T\\.?)'
const VAT_TALK = new RegExp(VAT_WORD, 'i')
/** 한 가지 돈의 이름 — '성공보수 부가세 별도' 는 종이 전체의 이야기가 아니다 */
const ONE_MONEY = /계약금|착수금|선금|중도금|잔금|성공\s*보수|수수료|자문료|기장료|컨설팅\s*(?:비|비용)|관리비|월\s*비용|매달/
/** 부가세 말로만 된 조각 — '부가세 별도' · 'VAT(10%) 포함입니다' · '부가세는 별도예요' */
const VAT_ONLY = `${VAT_WORD}\\s*(?:\\(?\\s*10\\s*%\\s*\\)?)?\\s*(?:는|은|가|이)?\\s*(별도|따로|미포함|불포함|제외|포함)\\s*(?:가|(?:된|한)?\\s*(?:금액|가격))?\\s*(?:입니다|이에요|예요|임|이며|로\\s*(?:받습니다|받아요|청구합니다|드립니다))?\\s*[!~]*`
const VAT_PIECE = new RegExp(`^(.*?)(?:^|\\s)${VAT_ONLY}$`, 'i')
/** '300만원 + VAT' */
const VAT_PLUS = new RegExp(`^(.*?)\\s*\\+\\s*${VAT_WORD}\\s*$`, 'i')
/**
 * 비용 조건 글에서 부가세를 읽고, 그 말만 뺀 글을 돌려준다.
 * 또렷한 꼴만 읽는다 — '부가세 포함하지 않은 금액' 처럼 모르는 말이 이어지면 읽지 않고(vat 없음) 글도 그대로 둔다. talk = 읽지 못한 부가세 말이 남았다.
 */
export function readVatTerms(terms: string | undefined): { vat: BillVat | null; rest: string; talk: boolean } {
  const src = (terms ?? '').replace(/\s+/g, ' ').trim().replace(/\[([^[\]]*)\]/g, (all, inner: string) => (VAT_TALK.test(inner) ? `(${inner})` : all))
  if (!VAT_TALK.test(src)) return { vat: null, rest: src, talk: false }
  const seen = new Set<BillVat>()
  const take = (piece: string): string | null => {
    const plus = VAT_PLUS.exec(piece.trim())
    const m = plus ?? VAT_PIECE.exec(piece.trim())
    // '성공보수 부가세 별도' 는 그 돈만의 이야기다 — 종이 전체로 읽지 않고 묻는다
    if (!m || ONE_MONEY.test(m[1])) return null
    seen.add(!plus && m[2] === '포함' ? 'incl' : 'excl')
    const head = m[1].trim()
    // '총액에 부가세 포함' 처럼 앞말이 이어진 글은 떼면 깨진다 — 읽기만 하고 그대로 둔다
    return /(?:에|은|는|이|가|을|를|와|과|및|의)$/.test(head) ? piece : head
  }
  // 괄호 안
  let text = src.replace(/\s*\(([^()]*(?:\(\s*10\s*%\s*\)[^()]*)?)\)/g, (all, inner: string, ...at: unknown[]) => {
    if (!VAT_TALK.test(inner)) return all
    // '착수금 100만원(부가세 별도) 성공보수 3%' — 괄호가 한가운데 있으면 앞의 돈만의 이야기일 수 있다
    const pos = at[0] as number
    if (ONE_MONEY.test(src.slice(0, pos)) && ONE_MONEY.test(src.slice(pos + all.length))) return all
    const parts = inner.split(/\s*[,·/]\s*/)
    const left = parts.map((x) => take(x) ?? x).filter(Boolean)
    return left.length ? `${all.startsWith(' ') ? ' ' : ''}(${left.join(', ')})` : ''
  })
  // 쉼표 · 가운뎃점 · 마침표로 나뉜 조각
  const bits = text.split(/(\s*[,·;/]\s*|\.(?:\s+|$))/)
  const kept: string[] = []
  for (let i = 0; i < bits.length; i += 2) {
    const was = bits[i]
    const now = VAT_TALK.test(was) ? (take(was) ?? was) : was
    if (now.trim()) kept.push(now + (bits[i + 1] ?? ''))
    else if (was.trim() && kept.length && i + 2 >= bits.length) kept[kept.length - 1] = kept[kept.length - 1].replace(/\s*[,·;/]\s*$/, '')
  }
  text = kept.join('').replace(/\s*[,·;/]\s*$/, '').trim()
  // 둘 다 적혀 있으면 어느 쪽인지 모른다
  if (seen.size !== 1) return { vat: null, rest: src, talk: true }
  return { vat: [...seen][0], rest: text, talk: VAT_TALK.test(text) }
}
export const termsVat = (terms: string | undefined): BillVat | null => readVatTerms(terms).vat

const RANK: Record<FeeState, number> = { overdue: 0, claimable: 1, scheduled: 2, undated: 3, waiting: 4, received: 9 }
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const daysTo = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/** 청구서에 넣을 것 — 아직 안 받은 돈. 지났거나 2주 안인 것만 켠 채(이탈했거나 계약을 되돌린 곳의 돈은 모두 꺼 둔 채) */
export function feeLines(record: ClientOpsRecord, today: string): BillLine[] {
  const facts = fundingFactsOf(record.fundingApplications)
  const left = leftAs(record)
  let n = 0
  return record.fees
    .flatMap((f): { f: FeeItem; state: FeeState; soon: boolean }[] => {
      const state = feeStateOf(f, today, facts)
      if (state === 'received') return []
      if (!f.amount || f.amount <= 0) return [{ f, state, soon: false }]
      return [{ f, state, soon: state === 'overdue' || state === 'claimable' || (state === 'scheduled' && !!f.dueDate && daysTo(today, f.dueDate) <= 14 && !notDueYet(f, facts, today)) }]
    })
    .sort((a, b) => Number(b.soon) - Number(a.soon) || RANK[a.state] - RANK[b.state] || (a.f.dueDate || '9').localeCompare(b.f.dueDate || '9'))
    .map(({ f, state, soon }) => ({
      id: f.id,
      feeId: f.id,
      name: (feeSayName(f.label) || '컨설팅 비용').slice(0, BILL_NAME_MAX),
      note: '',
      won: f.amount && f.amount > 0 ? f.amount : null,
      was: f.amount && f.amount > 0 ? f.amount : 0,
      every: 0 as const,
      ...(f.invoiceVat ? { vat: f.invoiceVat } : {}),
      from: [f.label, f.invoiceVat ?? '', f.dueDate].join('|'),
      ...(f.dueDate ? { due: f.dueDate } : {}),
      on: soon && !left && (n += 1) <= BILL_LINES_MAX,
      hint: left ? (left === 'lost' ? '이탈한 고객의 돈' : '되돌린 계약의 돈') : f.dueDate ? `받을 날 ${md(f.dueDate)}${f.dueDate < today ? ` · ${daysTo(f.dueDate, today)}일 지남` : ''}` : state === 'claimable' ? '청구할 때' : state === 'waiting' ? '조건 대기' : '받을 날 미정',
    }))
}

/**
 * 창을 연 뒤에 바뀐 돈 — 그 사이 받은 돈은 빼고, 금액 · 이름 · 부가세 · 받을 날이 바뀌었으면 새것으로(사람이 고쳐 적은 금액 · 이름은 그대로).
 */
export function freshLines(lines: readonly BillLine[], record: ClientOpsRecord, today: string): { lines: BillLine[]; gone: string[]; changed: string[] } {
  const now = new Map(feeLines(record, today).map((l) => [l.feeId!, l]))
  const gone: string[] = []
  const changed: string[] = []
  const next = lines.flatMap((l): BillLine[] => {
    if (!l.feeId) return [l]
    const f = now.get(l.feeId)
    if (!f) {
      if (l.on) gone.push(l.name)
      return []
    }
    if (f.was === l.was && f.from === l.from) return [l]
    const mine = (l.won ?? 0) !== l.was
    const [label = '', vat = ''] = (l.from ?? '').split('|')
    const renamed = l.name !== (feeSayName(label) || '컨설팅 비용').slice(0, BILL_NAME_MAX)
    if (l.on && (!mine || f.from !== l.from)) changed.push(l.name)
    const { vat: _v, due: _d, ...rest } = l
    // '모두 다시 고르기' 로 지운 부가세는 그 돈의 부가세가 바뀌었을 때만 되살린다
    const keptVat = (f.from ?? '').split('|')[1] === vat ? l.vat : f.vat
    return [{ ...rest, was: f.was, from: f.from, won: mine ? l.won : f.won, name: renamed ? l.name : f.name, ...(keptVat ? { vat: keptVat } : {}), ...(f.due ? { due: f.due } : {}), ...(f.hint ? { hint: f.hint } : {}) }]
  })
  const had = new Set(lines.map((l) => l.feeId))
  const fresh = [...now.values()].filter((l) => !had.has(l.feeId)).map((l) => ({ ...l, on: false }))
  return { lines: [...next, ...fresh], gone, changed }
}

/* ------------------------------------------------------------------ */
/* 종이                                                                  */
/* ------------------------------------------------------------------ */

export interface BillMe {
  company: string
  ceo: string
  bizNo: string
  address: string
  kind: string
  phone: string
  bank: string
}
export interface BillInput {
  kind: BillKind
  no: string
  /** 만든 날 */
  on: string
  /** 견적 유효 · 내실 날(없으면 '') */
  until: string
  lines: readonly BillLine[]
  vat: BillVat
  terms: string
}
export interface BillRow {
  name: string
  note: string
  supply: number | null
  tax: number | null
  total: number | null
}
export interface BillSum {
  every: Every | 0
  supply: number
  tax: number
  total: number
}
export interface BillDoc {
  kind: BillKind
  title: string
  no: string
  on: string
  to: string
  /** 귀중(회사) · 귀하(사람) */
  honor: string
  toNo: string
  rows: BillRow[]
  sums: BillSum[]
  /** 부가세를 나눠 적나 */
  split: boolean
  /** 금액을 안 적은 줄이 있나 */
  open: boolean
  until: string
  terms: string
  /** 비용 조건에 부가세 이야기가 남아 있다 — 종이와 맞는지 사람이 본다 */
  vatTalk: boolean
  /** 비용 조건에는 이렇게 적혀 있는데 종이는 다르게 나눈다 — 맞추기 전에는 내보내지 않는다 */
  vatClash: BillVat | null
  /** 한 장에 못 들어간 줄 수 */
  dropped: number
  me: BillMe
}

const clip = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n).trim()

export function buildBill(record: ClientOpsRecord, input: BillInput, me: BillMe): BillDoc {
  const all = input.lines.filter((l) => l.on && clip(l.name, BILL_NAME_MAX))
  const on = all.slice(0, BILL_LINES_MAX)
  // '안 나눠요' 는 적힌 금액이 곧 낼 돈일 때만 — 부가세를 따로 받기로 한 돈이 섞이면 나눠 적는다
  const plain = input.vat === 'none' && !on.some((l) => l.vat === 'excl')
  const split = !plain && (input.vat !== 'none' || on.some((l) => l.vat === 'excl' || l.vat === 'incl'))
  const said = readVatTerms(input.terms)
  const rows: (BillRow & { every: Every | 0 })[] = on.map((l) => {
    const vat = plain ? 'none' : (l.vat ?? input.vat)
    const won = l.won && l.won > 0 ? Math.round(l.won) : null
    const s = won === null ? null : vat === 'none' ? { supply: won, tax: 0, total: won } : invoiceSplit(won, vat)
    return { name: clip(l.name, BILL_NAME_MAX), note: clip(l.every ? [EVERY_WORD[l.every], l.note].filter(Boolean).join(' · ') : l.note, BILL_NOTE_MAX), supply: s?.supply ?? null, tax: s?.tax ?? null, total: s?.total ?? null, every: l.every }
  })
  const sums = ([0, ...EVERY] as (Every | 0)[]).flatMap((every): BillSum[] => {
    const of = rows.filter((r) => r.every === every && r.total !== null)
    return of.length ? [{ every, supply: of.reduce((n, r) => n + r.supply!, 0), tax: of.reduce((n, r) => n + r.tax!, 0), total: of.reduce((n, r) => n + r.total!, 0) }] : []
  })
  // 글에는 '별도' 인데 '포함' 으로 나누면 10% 가 달라진다 — 말없이 지우지 않는다
  const vatClash = split && said.vat && on.some((l) => (l.won ?? 0) > 0 && (l.vat ?? input.vat) !== said.vat) ? said.vat : null
  const priced = sums.length > 0
  return {
    kind: input.kind,
    title: BILL_WORD[input.kind],
    no: input.no,
    on: input.on,
    to: record.companyName.trim(),
    honor: isPerson(record) ? '귀하' : '귀중',
    toNo: record.businessNumber?.trim() ? formatBusinessNumber(record.businessNumber) : '',
    rows,
    sums,
    split,
    open: rows.some((r) => r.total === null),
    until: input.until,
    // 부가세는 표에서 이미 나눠 적었다 — '부가세 별도' 를 또 적으면 더 내야 하는 것처럼 읽힌다
    // 금액이 하나도 없으면 표에 부가세가 없다 — 적은 말을 그대로 둔다
    terms: clip(split && priced && !vatClash ? said.rest : input.terms, BILL_TERMS_MAX),
    vatTalk: split && priced && said.talk,
    vatClash,
    dropped: all.length - on.length,
    me,
  }
}

const DIGIT = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구']
const SMALL = ['', '십', '백', '천']
const BIG = ['', '만', '억', '조']
/** 3300000 → '삼백삼십만' — 종이의 금액은 글자로도(고쳐 적기 어렵게 '일' 도 쓴다) */
export function wonKorean(n: number): string {
  let left = Math.floor(Math.abs(n))
  if (!left) return '영'
  let out = ''
  for (let g = 0; left > 0 && g < BIG.length; g += 1, left = Math.floor(left / 10_000)) {
    const part = left % 10_000
    if (!part) continue
    let s = ''
    for (let i = 3; i >= 0; i -= 1) {
      const d = Math.floor(part / 10 ** i) % 10
      if (d) s += DIGIT[d] + SMALL[i]
    }
    out = s + BIG[g] + out
  }
  return out
}

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
const ymd = (d: string) => `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`
const vatTail = (d: BillDoc) => (d.split ? ' (부가세 포함)' : '')
const sumName = (s: BillSum, many: boolean) => (s.every ? `${EVERY_WORD[s.every]} 합계` : many ? '한 번 내시는 합계' : '합계')
const noTitle = (s: string) => s.replace(/\s*(?:대표(?:이사|님)?|사장(?:님)?|원장(?:님)?|이사(?:님)?)+\s*$/, '').replace(/\s/g, '')
/** 회사가 아니라 사람 이름만 적힌 업체인가 — 이름이 담당자 이름과 같거나 '○○○ 대표' 꼴일 때만(두세 글자 상호를 사람으로 보지 않는다) */
const isPerson = (r: ClientOpsRecord): boolean => {
  const name = r.companyName.trim()
  return /^[가-힣]{2,4}\s*(?:대표|사장)(?:님)?$/.test(name) || (/^[가-힣]{2,4}$/.test(name) && [r.contactName, r.representativeName ?? ''].some((n) => !!n.trim() && noTitle(n) === name))
}

/** 카톡 · 문자 글 — 종이와 같은 숫자 */
export function billText(d: BillDoc, record: ClientOpsRecord, sender: string): string {
  const many = d.sums.length > 1
  return [
    `안녕하세요, ${customerWho(record)}.${sender ? ` ${sender}입니다.` : ''}`,
    d.kind === 'quote' ? '견적 내용을 보내 드립니다.' : '아래와 같이 청구드립니다.',
    '',
    ...d.rows.map((r, i) => `${i + 1}. ${r.name}${r.note ? `(${r.note})` : ''} — ${r.total === null ? '금액 협의' : won(r.supply!)}`),
    ...d.sums.flatMap((s) => [...(d.split ? [`${many ? `${sumName(s, many)} ` : ''}부가세 ${won(s.tax)}`] : []), `${sumName(s, many)} ${won(s.total)}${vatTail(d)}`]),
    '',
    ...(d.until ? [d.kind === 'quote' ? `이 견적은 ${ymd(d.until)}까지 유효합니다.` : `${ymd(d.until)}까지 부탁드립니다.`] : []),
    ...(d.terms ? [`비용 조건 — ${d.terms}`] : []),
    ...(d.kind === 'bill' && d.me.bank ? [`입금 계좌: ${d.me.bank}`] : []),
    '감사합니다.',
  ].join('\n')
}

/* ------------------------------------------------------------------ */
/* 그림 글(SVG) — A4                                                     */
/* ------------------------------------------------------------------ */

export const BILL_W = 794
export const BILL_H = 1123
const M = 52
const INK = '#0f172a'
const SUB = '#475569'
const LINE = '#cbd5e1'
const FILL = '#f8fafc'

const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** 글자 폭 어림(노토 산스 — 한글 0.92 · 숫자 0.56 · 대문자 0.66 …) */
export const textWidth = (s: string, size: number): number =>
  [...s].reduce((n, c) => n + (c.length > 1 || /[\u2600-\u27bf]/.test(c) ? 1.35 : /[WM@%]/.test(c) ? 0.95 : /[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(c) ? 0.92 : /[A-Z%&@]/.test(c) ? 0.7 : /[a-z0-9]/.test(c) ? 0.57 : /[\s.,·:;'!|()\-/]/.test(c) ? 0.34 : 0.75), 0) * size
/** 폭에 맞춰 줄 나누기 — 낱말에서, 낱말이 길면 글자에서 */
export function wrapText(s: string, size: number, width: number, max: number): string[] {
  const out: string[] = []
  let cur = ''
  const flush = () => {
    if (cur) out.push(cur)
    cur = ''
  }
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word
    if (textWidth(next, size) <= width) {
      cur = next
      continue
    }
    flush()
    for (const ch of word) {
      if (textWidth(cur + ch, size) > width) flush()
      cur += ch
    }
  }
  flush()
  if (out.length <= max) return out
  const kept = out.slice(0, max)
  while (textWidth(`${kept[max - 1]}…`, size) > width) kept[max - 1] = [...kept[max - 1]].slice(0, -1).join('')
  kept[max - 1] += '…'
  return kept
}

export function billSvg(d: BillDoc): string {
  const el: string[] = []
  const text = (x: number, y: number, s: string, o: { size?: number; bold?: boolean; fill?: string; anchor?: 'start' | 'middle' | 'end'; gap?: number } = {}) => {
    if (s) el.push(`<text x="${x}" y="${y}" font-size="${o.size ?? 13}" font-weight="${o.bold ? 700 : 400}" fill="${o.fill ?? INK}" text-anchor="${o.anchor ?? 'start'}"${o.gap ? ` letter-spacing="${o.gap}"` : ''}>${esc(s)}</text>`)
  }
  const box = (x: number, y: number, w: number, h: number, fill = 'none') => el.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${LINE}"/>`)
  const right = BILL_W - M
  const full = right - M

  text(BILL_W / 2, 92, [...d.title].join(' '), { size: 34, bold: true, anchor: 'middle', gap: 4 })

  // 왼쪽 — 받는 곳 · 오른쪽 — 공급자
  const party: [string, string][] = [
    ['등록번호', d.me.bizNo],
    ['상호', d.me.company],
    ['대표', d.me.ceo ? `${d.me.ceo} (인)` : ''],
    ['주소', d.me.address],
    ['업태 · 종목', d.me.kind],
    ['연락처', d.me.phone],
  ]
  const top = 132
  const px = 402
  const label = 84
  let py = top
  for (const [k, v] of party) {
    if (!v.trim()) continue
    const lines = wrapText(v, 13, right - px - label - 20, 2)
    const h = 14 + lines.length * 18
    box(px, py, label, h, FILL)
    box(px + label, py, right - px - label, h)
    text(px + label / 2, py + h / 2 + 4.5, k, { size: 12, fill: SUB, anchor: 'middle' })
    lines.forEach((l, i) => text(px + label + 10, py + 20 + i * 18, l, { bold: k === '상호' }))
    py += h
  }
  let ly = top + 16
  const pair = (k: string, v: string) => {
    if (!v) return
    text(M, ly, k, { size: 12, fill: SUB })
    text(M + 72, ly, v)
    ly += 22
  }
  pair(d.kind === 'quote' ? '견적일' : '청구일', ymd(d.on))
  pair('번호', d.no)
  ly += 14
  const name = wrapText(d.to, 19, px - M - 84, 2)
  name.forEach((l, i) => {
    text(M, ly + i * 26, l, { size: 19, bold: true })
    if (i === name.length - 1) text(M + Math.min(textWidth(l, 19) + 12, px - M - 62), ly + i * 26, d.honor, { size: 15 })
  })
  ly += name.length * 26
  if (d.toNo) {
    text(M, ly, `사업자등록번호 ${d.toNo}`, { size: 12, fill: SUB })
    ly += 22
  }
  text(M, ly + 6, d.kind === 'quote' ? '아래와 같이 견적합니다.' : '아래와 같이 청구합니다.', { size: 13 })
  let y = Math.max(py, ly + 12) + 24

  // 합계 — 글자와 숫자로
  const many = d.sums.length > 1
  if (d.sums.length) {
    const h = 18 + d.sums.length * 30
    box(M, y, full, h, FILL)
    d.sums.forEach((s, i) => {
      const at = y + 31 + i * 30
      text(M + 14, at, sumName(s, many), { size: 13, fill: SUB })
      text(M + (many ? 138 : 74), at, `일금 ${wonKorean(s.total)}원정`, { size: 16, bold: true })
      text(right - 14, at, `${won(s.total)}${vatTail(d)}`, { size: 14, anchor: 'end' })
    })
    y += h + 18
  }

  // 표
  const cols = d.split ? [{ k: '공급가액', w: 112 }, { k: '부가세', w: 96 }, { k: '합계', w: 116 }] : [{ k: '금액', w: 150 }]
  const nameX = M + 40
  const nameW = full - 40 - cols.reduce((n, c) => n + c.w, 0)
  box(M, y, full, 32, FILL)
  text(M + 20, y + 21, '번호', { size: 12, fill: SUB, anchor: 'middle' })
  text(nameX + 12, y + 21, '내용', { size: 12, fill: SUB })
  let cx = nameX + nameW
  for (const c of cols) {
    cx += c.w
    text(cx - 12, y + 21, c.k, { size: 12, fill: SUB, anchor: 'end' })
  }
  const tableTop = y
  y += 32
  d.rows.forEach((r, i) => {
    const names = wrapText(r.name, 14, nameW - 24, 2)
    // 몇 줄 안 되면 설명을 끝까지 — 해 드리는 범위가 중간에 끊기지 않게
    const notes = r.note ? wrapText(r.note, 12, nameW - 24, d.rows.length <= 6 ? 5 : 2) : []
    const h = 18 + names.length * 19 + notes.length * 17
    box(M, y, full, h)
    text(M + 20, y + 25, String(i + 1), { size: 12, fill: SUB, anchor: 'middle' })
    names.forEach((l, k) => text(nameX + 12, y + 25 + k * 19, l, { size: 14, bold: true }))
    notes.forEach((l, k) => text(nameX + 12, y + 25 + names.length * 19 + k * 17 - 1, l, { size: 12, fill: SUB }))
    const vals = d.split ? [r.supply, r.tax, r.total] : [r.total]
    let vx = nameX + nameW
    vals.forEach((v, k) => {
      vx += cols[k].w
      if (v !== null) text(vx - 12, y + 25, v.toLocaleString('ko-KR'), { size: 13, bold: k === vals.length - 1, anchor: 'end' })
      else if (k === vals.length - 1) text(vx - 12, y + 25, '협의', { size: 13, anchor: 'end' })
    })
    y += h
  })
  for (const s of d.sums) {
    box(M, y, full, 34, FILL)
    text(nameX + 12, y + 22, sumName(s, many), { size: 13, bold: true })
    const vals = d.split ? [s.supply, s.tax, s.total] : [s.total]
    let vx = nameX + nameW
    vals.forEach((v, k) => {
      vx += cols[k].w
      text(vx - 12, y + 22, v.toLocaleString('ko-KR'), { size: 13, bold: true, anchor: 'end' })
    })
    y += 34
  }
  el.push(`<path d="M${nameX} ${tableTop}V${y}" stroke="${LINE}" fill="none"/>`)
  let vx = nameX + nameW
  for (const c of cols) {
    el.push(`<path d="M${vx} ${tableTop}V${y}" stroke="${LINE}" fill="none"/>`)
    vx += c.w
  }
  y += 30

  // 아래 글
  const foot: [string, string, boolean][] = [
    [d.kind === 'quote' ? '유효 기간' : '내실 날', d.until ? `${ymd(d.until)}까지` : '', false],
    ['비용 조건', d.terms, false],
    ['입금 계좌', d.me.bank, true],
    ['', d.open ? '금액이 협의로 적힌 것은 합계에 들어 있지 않습니다.' : '', false],
  ]
  for (const [k, v, bold] of foot) {
    if (!v) continue
    text(M, y, k, { size: 12, fill: SUB })
    const lines = wrapText(v, 13, full - 82, 3)
    lines.forEach((l, i) => text(M + (k ? 80 : 0), y + i * 19, l, { bold, fill: k ? INK : SUB }))
    y += lines.length * 19 + 7
  }
  // 줄이 많아 한 장을 넘으면 통째로 줄인다(글자가 잘리지 않게)
  const k = y > BILL_H - 40 ? (BILL_H - 40) / y : 1
  const body = k < 1 ? `<g transform="translate(${(BILL_W * (1 - k)) / 2} 0) scale(${k.toFixed(4)})">${el.join('')}</g>` : el.join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${BILL_W}" height="${BILL_H}" viewBox="0 0 ${BILL_W} ${BILL_H}" font-family="${esc(NOTO_SANS)}"><rect width="${BILL_W}" height="${BILL_H}" fill="#ffffff"/>${body}</svg>`
}
