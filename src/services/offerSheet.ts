/**
 * D-1012 제안서 한 장 — 상담에서 들은 것 → 해 드릴 일 → 금액 → 종이 한 장.
 *
 * 우리 상품표(상품 · 제안 화면)를 쓰지 않는 구독 계정이 쓴다. 예전에는 영업 단계가 '2차 미팅 — 제안서 · 견적 전달' 까지 가는데
 * 제안서를 만들 곳이 없어 밖에서 만들고, 제안한 뒤의 반응 확인 · 계약 완료 창도 빈 채로 시작했다.
 *
 *  - 항목 이름 · 하는 일 · 금액은 컨설턴트가 적는다 — 상품 · 가격 · 효과를 지어내지 않는다(금액을 비우면 '금액 협의').
 *  - '말씀하신 것' 은 상담에서 '있다' 고 답한 것만. 내부 메모 · 대표 고민 칸은 저절로 넣지 않는다(켜야 들어간다).
 *  - 저장은 있던 제안 칸(sales.proposal) — 이름 · 합계는 예전 모양 그대로라 반응 확인(pitchFollow) · 계약 완료 창(salesContract)이 그대로 읽는다.
 * 규칙으로 만든 글이다(AI 아님).
 */
import type { ClientOpsRecord, OfferYearRow, SalesOfferLine } from '../types/clientOps'
import { SALES_INTERESTS } from '../content/salesCatalog'
import { openRequests, requestProgress, dueMd } from './docRequests'
import { offerSent } from './pitchState'
import { scenarioAnswer, type QuestionKey } from './scenarioAnswers'
import { withProposal } from './proposalRecord'
import { VOICES_MAX, type Voice } from './clientReviews'
import { customerWho } from './customerWho'
import { offerYearDoc, type OfferYearDoc } from './offerYear'
import { isRhythm, normalizeOfferYear } from './offerYearShape'
import { EVERY, EVERY_WORD, everyMark, everyOfLine, type Every } from './feeEvery'
import { wonOf } from '../lib/format'
import { SPAN_MAX, spanOf, spanSay } from './workSpan'

/** 한 장에 담는 항목 수 · 글자 수 */
export const OFFER_LINES_MAX = 6
export const OFFER_HEARD_MAX = 6
export const OFFER_NAME_MAX = 40
export const OFFER_SCOPE_MAX = 120
export const OFFER_TERMS_MAX = 120
/** 만원 — 100억까지(자리 수를 잘못 누른 금액이 종이에 나가지 않게) */
const FEE_MAX = 1_000_000

const tidy = (s: string, max: number): string => s.replace(/\s+/g, ' ').trim().slice(0, max).trim()

/** 비용 조건으로 자주 쓰는 말 — 눌러야 들어간다 */
export const OFFER_TERMS: readonly string[] = ['부가세 별도', '계약할 때 절반 · 마칠 때 절반', '이 금액은 30일 동안 유효']

/** 비용 조건 칩 — 누르면 뒤에 붙이고 다시 누르면 그 말만 뺀다(직접 적은 말은 그대로) */
export function toggleTerm(terms: string, term: string): string {
  if (!terms.includes(term)) return tidy([terms.trim(), term].filter(Boolean).join(' · '), OFFER_TERMS_MAX)
  return tidy(terms.replace(term, ''), OFFER_TERMS_MAX).replace(/(?:· ?){2,}/g, '· ').replace(/^· ?| ?·$/g, '').trim()
}

/** 상담에서 '있다' 고 답한 것 → 종이에 쓰는 말(물은 것까지만 — '정리하고 싶다' 처럼 앞서가지 않는다) · 먼저 보일 제안 이름 */
const HEARD: readonly [QuestionKey, string, string][] = [
  ['hireYouth', '청년 채용 계획', '고용지원금'],
  ['hireSenior', '만 60세 이상 채용 계획', '고용지원금'],
  ['hireWoman', '경력단절 여성 채용 계획', '고용지원금'],
  ['hireDisabled', '장애인 채용 계획', '고용지원금'],
  ['childcare', '직원 육아휴직', '고용지원금'],
  ['contract', '계약직 직원', '고용지원금'],
  ['retireKeep', '정년을 맞는 직원', '고용지원금'],
  ['flexWork', '유연근무 도입', '고용지원금'],
  ['facility', '기계 · 설비 구입 계획', '정책자금'],
  ['interior', '매장 · 사무실 공사 계획', '정책자금'],
  ['highRateLoan', '금리 높은 대출', '정책자금'],
  ['salesDrop', '최근 매출 감소', '정책자금'],
  ['prototype', '시제품 · 개발 비용', '연구소'],
  ['researchStaff', '연구 · 개발 인력', '연구소'],
  ['loan', '가지급금', '가지급금'],
  ['retire', '대표 퇴임 · 퇴직금', '임원퇴직금'],
  ['succession', '자녀 지분 이전', '가업승계'],
]

/** '있다' 고 답했고 서류로 뒤집히지 않은 것(서류로 0원이 확인된 가지급금은 꺼내지 않는다 — heardNeeds 와 같게) */
const heardYes = (record: ClientOpsRecord): (typeof HEARD)[number][] => {
  const loan = String(record.taxProfile?.loanBalance ?? '').trim()
  return HEARD.filter(([q]) => scenarioAnswer(record, q) === 'yes' && !(q === 'loan' && loan !== '' && wonOf(loan) === 0))
}

export interface OfferHeard {
  /** 대표님이 상담에서 말씀하신 것 — 처음부터 켜 둔다 */
  said: string[]
  /** 내가 적어 둔 '대표 고민' — 켜야 들어간다(내부 메모일 수 있다) */
  mine: string
}

export function offerHeard(record: ClientOpsRecord): OfferHeard {
  return {
    said: heardYes(record).map(([, label]) => label).slice(0, OFFER_HEARD_MAX),
    mine: tidy(record.sales?.concern ?? '', OFFER_SCOPE_MAX),
  }
}

export interface OfferChip {
  name: string
  /** 지난번에 같은 이름으로 적은 것(없으면 '' · null) */
  scope: string
  fee: number | null
  /** 지난번에 매달 받는 비용으로 적었나 */
  monthly?: true
  every?: 3 | 6 | 12
  /** 상담에서 들은 것 · 관심사와 맞는 이름 */
  /** D-1126 앞서 적은 걸리는 기간 */
  span?: string
  heard: boolean
}

const key = (name: string): string => name.replace(/\s+/g, '')

/** 내가 앞서 다른 제안에 쓴 항목 — 이름마다 가장 최근 것 */
export function pastOfferLines(records: readonly ClientOpsRecord[]): SalesOfferLine[] {
  const all = records
    .flatMap((r) => [r.sales?.proposal, ...(r.sales?.pastProposals ?? [])])
    .filter((p): p is NonNullable<typeof p> => !!p?.lines?.length)
    .sort((a, b) => b.at.localeCompare(a.at))
  const out: SalesOfferLine[] = []
  for (const l of all.flatMap((p) => p.lines ?? [])) if (!out.some((o) => key(o.name) === key(l.name))) out.push(l)
  return out
}

/** 고를 이름 — 들은 것 · 관심사 → 앞서 쓴 것 → 내 업무 항목 → 관심사 목록. 하는 일 · 금액은 내가 앞서 쓴 것만 이어 채운다 */
export function offerChips(record: ClientOpsRecord, records: readonly ClientOpsRecord[], services: readonly string[]): OfferChip[] {
  // 다른 업체 이름 · 그 대표 이름이 든 글은 이어 채우지 않는다 — 이 업체 종이에 인쇄되지 않게
  const others = records
    .filter((r) => r.id !== record.id)
    .flatMap((r) => [r.companyName.replace(/\(주\)|㈜|주식회사|유한회사/g, ''), r.representativeName ?? ''])
    .map(key)
    .filter((n) => n.length >= 2)
  const clear = (t: string) => !others.some((n) => key(t).includes(n))
  const past = pastOfferLines(records)
    .filter((l) => clear(l.name))
    .map((l) => (clear(l.scope) ? l : { ...l, scope: '' }))
    // D-1126 기간은 읽을 수 있는 말만('6주') — '다움에너지 실사 뒤 2주 · 12월 20일까지' 는 그 업체의 이야기다
    .map((l) => (l.span && !spanOf(l.span) ? { ...l, span: undefined } : l))
  const out: OfferChip[] = []
  const add = (raw: string, heard = false) => {
    const name = tidy(raw, OFFER_NAME_MAX)
    if (!name || out.some((c) => key(c.name) === key(name))) return
    const was = past.find((p) => key(p.name) === key(name))
    out.push({ name, scope: was?.scope ?? '', fee: was?.fee ?? null, ...everyMark(everyOfLine(was ?? {})), ...(was?.span ? { span: was.span } : {}), heard })
  }
  for (const [, , name] of heardYes(record)) add(name, true)
  for (const x of record.sales?.interests ?? []) add(x, true)
  for (const p of past) add(p.name)
  for (const s of services) add(s)
  for (const x of SALES_INTERESTS) add(x)
  return out
}

/** 적은 금액 글 → 만원(비었거나 0 이면 null) */
export function offerFeeOf(text: string): number | null {
  const n = Number(text.replace(/[^0-9]/g, ''))
  return Number.isFinite(n) && n > 0 ? Math.min(n, FEE_MAX) : null
}

/** 350 → '350만원' · 12000 → '1억 2,000만원' */
export function manText(man: number): string {
  const eok = Math.floor(man / 10_000)
  const rest = man % 10_000
  return `${[eok ? `${eok.toLocaleString('ko-KR')}억` : '', rest ? `${rest.toLocaleString('ko-KR')}만` : ''].filter(Boolean).join(' ') || '0'}원`
}

export interface OfferInput {
  heard: readonly string[]
  lines: readonly SalesOfferLine[]
  terms: string
  /** D-1058 다른 고객이 남긴 후기 — '업체 id/후기 id' */
  voices?: readonly string[]
  /** D-1099 함께한 결과 — 고른 열쇠 */
  results?: readonly string[]
  /** D-1113 앞으로 1년 — 고른 날 */
  year?: readonly OfferYearRow[]
}

/** 저장 · 종이에 쓰기 전 — 빈 이름 · 같은 이름은 빼고 칸마다 길이를 맞춘다 */
export function cleanOffer(input: OfferInput): { heard: string[]; lines: SalesOfferLine[]; terms: string; voices?: string[]; results?: string[]; year?: OfferYearRow[] } {
  const lines: SalesOfferLine[] = []
  for (const l of input.lines) {
    const name = tidy(l.name, OFFER_NAME_MAX)
    if (!name || lines.some((x) => key(x.name) === key(name))) continue
    lines.push({ name, scope: tidy(l.scope, OFFER_SCOPE_MAX), fee: l.fee && l.fee > 0 ? Math.min(Math.round(l.fee), FEE_MAX) : null, ...everyMark(everyOfLine(l)), ...(tidy(l.span ?? '', SPAN_MAX) && !l.monthly ? { span: tidy(l.span ?? '', SPAN_MAX) } : {}), ...(l.opt ? { opt: true as const } : {}) })
  }
  // D-1119 꼭 해 드릴 일이 하나도 없는 제안은 없다 — 모두 '원하시면' 이면 그냥 해 드릴 일로
  if (!lines.some((l) => !l.opt)) for (const l of lines) delete l.opt
  const voices = [...new Set(input.voices ?? [])].slice(0, VOICES_MAX)
  const results = [...new Set(input.results ?? [])].slice(0, 5)
  // '매달 · 석 달마다' 같은 약속은 매달 받는 일을 제안할 때만 종이에 나간다 — 종이에 없던 것이 저장돼 있다가 계약 뒤 약속이 되지 않게
  const steady = lines.some((l) => l.monthly && !l.opt)
  const year = normalizeOfferYear(input.year)?.filter((r) => steady || !isRhythm(r))
  return {
    heard: [...new Set(input.heard.map((h) => tidy(h, OFFER_SCOPE_MAX)).filter(Boolean))].slice(0, OFFER_HEARD_MAX),
    lines: lines.slice(0, OFFER_LINES_MAX),
    terms: tidy(input.terms, OFFER_TERMS_MAX),
    ...(voices.length ? { voices } : {}),
    ...(results.length ? { results } : {}),
    ...(year.length ? { year } : {}),
  }
}

export interface OfferSender {
  /** '한빛컨설팅 박지원' */
  line: string
  phone: string
  /** 하는 일 · 강점 한 줄(내 정보) */
  intro: string
}

export interface OfferDoc {
  companyName: string
  /** 부르는 말 — 담당자만 아는 곳은 담당자로 */
  who?: string
  today: string
  heard: string[]
  /** 해 드릴 일 */
  lines: SalesOfferLine[]
  /** D-1119 원하시면 더 해 드릴 일 — 합계에 안 들어간다 */
  extra: SalesOfferLine[]
  /** 적은 금액의 합(만원 · 매달 받는 비용은 따로) · 금액을 비운 항목 수 */
  total: number
  /** 때마다 받는 비용의 합(만원) — 매달 · 석 달마다 … 따로 */
  each: OfferSums['each']
  open: number
  terms: string
  /** D-1058 앞서 함께한 분의 말씀 — 허락한 후기만(이름을 가린 글 · 말한 분) */
  voices: { text: string; who: string }[]
  /** D-1099 함께한 결과 — 고른 줄의 지금 글 */
  results: string[]
  /** D-1113 앞으로 1년(없으면 rows 가 비어 있다) */
  year: OfferYearDoc
  asks: { label: string; by: string }[]
  steps: string[]
  note: string
  sender: OfferSender
}

/** 아직 기다리는 서류 — 서류함에서 요청한 것 그대로(주시기로 한 날도) */
function offerAsks(record: ClientOpsRecord, today: string): OfferDoc['asks'] {
  const out: OfferDoc['asks'] = []
  for (const req of openRequests(record)) {
    const p = requestProgress(record, req, today)
    for (const x of p.pending) if (!out.some((o) => key(o.label) === key(x.item.label))) out.push({ label: x.item.label, by: p.due ? dueMd(p.due) : '' })
  }
  return out.slice(0, 8)
}

export function buildOfferDoc(record: ClientOpsRecord, input: OfferInput, today: string, sender: OfferSender, voices: readonly Voice[] = [], results: readonly string[] = []): OfferDoc {
  const { voices: _, results: __, year, lines: all, ...rest } = cleanOffer(input)
  const c = { ...rest, lines: mainLines(all) }
  return {
    companyName: record.companyName,
    who: customerWho(record),
    today,
    ...c,
    extra: all.filter((l) => l.opt),
    ...offerSums(c.lines),
    open: c.lines.filter((l) => l.fee === null).length,
    voices: voices.map((v) => ({ text: v.text, who: v.who })),
    results: [...results],
    year: offerYearDoc(year, c.lines.some((l) => l.monthly), today),
    asks: offerAsks(record, today),
    steps: [
      '이 제안서로 해 드릴 일과 비용을 정합니다',
      '계약하고 필요한 자료를 받습니다',
      '진행하면서 중간 상황을 알려 드립니다',
      // D-1019 매달 받는 일만 있으면 '마치는 날' 이 없다
      ...(c.lines.length > 0 && c.lines.every((l) => l.monthly) ? [] : ['마치면 결과와 앞으로 챙기실 것을 정리해 드립니다']),
    ],
    note: `지원금 · 자금 · 인증처럼 심사가 있는 일은 결과를 미리 약속드리지 않습니다.${all.some((l) => l.span) ? ' 걸리는 기간은 필요한 자료가 제때 모였을 때이고, 심사 기관 사정에 따라 달라질 수 있습니다.' : ''}`,
    sender: { line: sender.line.trim(), phone: sender.phone.trim(), intro: sender.intro.replace(/\s+/g, ' ').trim() },
  }
}

/** D-1119 꼭 해 드리기로 한 일만 — 합계 · 이름 · 매달 받는지는 이것으로 본다 */
export const mainLines = (lines: readonly SalesOfferLine[] | undefined): SalesOfferLine[] => (lines ?? []).filter((l) => !l.opt)

export const offerFeeText = (fee: number | null, l: Pick<SalesOfferLine, 'monthly' | 'every'> = {}): string => {
  const every = everyOfLine(l)
  return fee === null ? '금액 협의' : `${every ? `${EVERY_WORD[every]} ` : ''}${manText(fee)}`
}

/** 한 번 받는 비용과 매달 받는 비용은 더하지 않는다 — '350만원 + 매달 30만원'. 원하시면 더 하는 일은 세지 않는다 */
export function offerSums(lines: readonly SalesOfferLine[]): OfferSums {
  const sum = (e: Every | 0) => lines.filter((l) => !l.opt && everyOfLine(l) === e).reduce((s, l) => s + (l.fee ?? 0), 0)
  return { total: sum(0), each: EVERY.map((every) => ({ every, sum: sum(every) })).filter((x) => x.sum > 0) }
}
export interface OfferSums {
  /** 한 번 받는 비용 */
  total: number
  /** 때마다 받는 비용 — 간격마다(매달 · 석 달마다 …) */
  each: { every: Every; sum: number }[]
}
export const sumText = (d: OfferSums): string => [d.total > 0 ? manText(d.total) : '', ...d.each.map((x) => `${EVERY_WORD[x.every]} ${manText(x.sum)}`)].filter(Boolean).join(' + ')

/** 합계 한 줄 — 금액을 하나도 안 적었으면 '금액 협의' */
export function offerTotalText(d: Pick<OfferDoc, 'total' | 'each' | 'open'>): string {
  const sum = sumText(d)
  if (!sum) return '금액 협의'
  return `${sum}${d.open ? ` · 금액 협의 ${d.open}건 별도` : ''}`
}

/** 카톡으로 보낼 글 — 종이와 같은 내용 */
export function offerKakao(d: OfferDoc): string {
  const out: string[] = [`[${d.companyName}] 제안서`, '', `${d.who || '대표님'}, 상담 때 말씀 나눈 내용으로 제안드립니다.`, '']
  if (d.heard.length) out.push('■ 말씀하신 것', ...d.heard.map((h) => `- ${h}`), '')
  out.push('■ 해 드릴 일')
  d.lines.forEach((l, i) => out.push(`${i + 1}. ${l.name}${l.scope ? ` — ${l.scope}` : ''} (${[offerFeeText(l.fee, l), spanSay(l.span)].filter(Boolean).join(' · ')})`))
  if (d.lines.length > 1) out.push(`합계 ${offerTotalText(d)}`)
  if (d.terms) out.push(`비용 조건: ${d.terms}`)
  out.push('')
  if (d.extra.length) out.push('■ 원하시면 더 해 드릴 일 (위 비용에는 들어 있지 않습니다)', ...d.extra.map((l) => `- ${l.name}${l.scope ? ` — ${l.scope}` : ''} (${[offerFeeText(l.fee, l), spanSay(l.span)].filter(Boolean).join(' · ')})`), '')
  if (d.year.rows.length) out.push(`■ ${d.year.title}`, ...d.year.rows.map((r) => `- ${r.when} ${r.text}`), '')
  if (d.results.length) out.push('■ 지금까지 함께한 결과', ...d.results.map((x) => `- ${x}`), '')
  if (d.voices.length) out.push('■ 먼저 함께한 분의 말씀', ...d.voices.flatMap((v) => [`"${v.text}"`, `- ${v.who}`]), '')
  if (d.asks.length) out.push('■ 보내 주실 자료', ...d.asks.map((a) => `- ${a.label}${a.by ? ` (${a.by}까지)` : ''}`), '')
  out.push(d.note, '')
  if (d.sender.line) out.push(d.sender.line)
  if (d.sender.phone) out.push(d.sender.phone)
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * 제안서 저장 — 있던 제안 칸에. 상태는 '제안서 작성'(만든 것까지만 — 드렸는지는 반응 확인에서 사람이 적는다).
 * 바뀐 것이 없으면 기록 그대로(상태 · 만든 날을 건드리지 않는다).
 */
export function withOfferSheet(record: ClientOpsRecord, input: OfferInput, at?: string): ClientOpsRecord {
  const c = cleanOffer(input)
  if (c.lines.length === 0) return record
  const prev = record.sales?.proposal
  const same = !!prev && prev.status !== '계약 완료' && JSON.stringify([prev.lines ?? [], prev.terms ?? '', prev.heard ?? [], prev.voices ?? [], prev.results ?? [], prev.year ?? []]) === JSON.stringify([c.lines, c.terms, c.heard, c.voices ?? [], c.results ?? [], c.year ?? []])
  if (same && (prev.status === '제안서 작성' || offerSent(prev.status))) return record
  return withProposal(
    record,
    {
      // D-1119 원하시면 더 하는 일은 제안 이름 · 합계에 넣지 않는다(계약 완료 창에서 켜면 그때)
      packages: mainLines(c.lines).map((l) => l.name),
      // 매달 받는 비용은 한 달 치만 — 몇 달이 될지는 계약할 때 정한다(예상 금액을 부풀리지 않게)
      feeManwon: mainLines(c.lines).reduce((s, l) => s + (l.fee ?? 0), 0),
      status: '제안서 작성',
      monthly: null,
      lines: c.lines,
      ...(c.terms ? { terms: c.terms } : {}),
      ...(c.heard.length ? { heard: c.heard } : {}),
      ...(c.voices?.length ? { voices: c.voices } : {}),
      ...(c.results?.length ? { results: c.results } : {}),
      ...(c.year?.length ? { year: c.year } : {}),
    },
    at,
  )
}

/** 저장된 제안서 한 장이 있나(계약까지 끝난 제안은 지난 것 — 새로 만든다) */
export function savedOffer(record: ClientOpsRecord): NonNullable<NonNullable<ClientOpsRecord['sales']>['proposal']> | null {
  const p = record.sales?.proposal
  return p?.lines?.length && p.status !== '계약 완료' ? p : null
}

/** 단추 밑 한 줄 — '정책자금 · 고용지원금 · 350만원 · 12/28 만듦' */
export function savedOfferLine(record: ClientOpsRecord): string {
  const p = savedOffer(record)
  if (!p) return ''
  const names = p.packages.slice(0, 2).join(' · ')
  return [`${names}${p.packages.length > 2 ? ` 외 ${p.packages.length - 2}개` : ''}`, sumText(offerSums(p.lines ?? [])) || '금액 협의', p.lines?.some((l) => l.opt) ? `원하시면 ${p.lines.filter((l) => l.opt).length}가지 더` : '', p.at ? `${dueMd(p.at)} 만듦` : ''].filter(Boolean).join(' · ')
}
