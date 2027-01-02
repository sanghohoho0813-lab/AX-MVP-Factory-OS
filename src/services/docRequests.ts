/**
 * D-512 서류 요청 → 회신 대기 → 받으면 줄어든다.
 *
 * 요청 문구(서류 요청 · 받을 자료 · 정책자금 신청 서류)를 고객에게 보내고 [보냈어요] 를 누르면,
 * 업체 기록에 '무엇을 · 언제 부탁했는지' 를 남긴다. 그 뒤 서류함 칸이 채워지면(부탁한 뒤 올린 파일 · 새로 받음)
 * 그 줄은 저절로 '받음' 이 된다. 칸이 없는 것(생년월일 · 금액 · 한 줄 답)은 사람이 [받았어요] 로 체크한다.
 *
 *  - 글만 읽는다 — 세 가지 요청 문구 모두 '1. 이름 …' 줄 + '   - 어디서' 줄이라(D-191 · D-313 · clientOpsMessages) 문구를 다시 만들지 않는다.
 *  - 저장은 업체 기록(payload) 안의 선택 칸 하나(docRequests) — DB 변경 없음. 할 일은 예전처럼 업무 일기(D-314).
 *  - '받음' 판단은 규칙(서류 칸 이름 짝)이다 — AI 아님. 확실하지 않은 줄은 사람이 체크한다. 칸을 지우거나 덮지 않는다.
 */
import { selfDocAt, taxOfficeLines } from './docPaths'
import { notOurs } from './docOwner'
import { sayName } from './sayName'
import { customerWho } from './customerWho'
import type { ClientOpsRecord, DocRequest, DocRequestItem, DocumentKey } from '../types/clientOps'
import { allDocumentMetas } from './clientOpsDocuments'
import { uploadHintLines } from './uploadHint'
import { requestFollowUpText } from './recoFollowUp'
import { withActivity } from './clientOpsActivity'
import { documentStatus } from './clientOpsAlerts'

/**
 * D-532 보관 ≠ 표시. 예전에는 업체마다 요청 기록을 12개만 남기고 넘으면 **끝내지 않은 요청까지** 오래된 것부터 버렸다(읽을 때도 12개로 잘랐다).
 * 이제 끝내지 않은 요청은 몇 개든 버리지 않는다. '끝낸' 요청만 최근 것부터 이만큼 남긴다.
 */
export const DOC_REQUEST_KEEP_CLOSED = 30
/** 저장된 값을 읽을 때 한 번에 보는 줄 수 상한(망가진 값 · 아주 큰 값 막기) — 끝내지 않은 요청은 이 안에서 전부 남는다 */
const DOC_REQUEST_READ_MAX = 500
/** 서류함 맨 위에 펼쳐 보이는 끝내지 않은 요청 수 — 나머지는 [n개 더 보기](표시만 줄인다 · 기록은 그대로) */
export const DOC_REQUEST_SHOWN = 3
/** @deprecated D-532 — 예전 '업체당 12개' 상한. 기록을 버리는 데는 더 쓰지 않는다(이름만 남김) */
export const DOC_REQUEST_LIMIT = DOC_REQUEST_KEEP_CLOSED
/** 한 요청 안의 줄 수 */
const ITEM_LIMIT = 30

/* ------------------------------------------------------------------ */
/* 문구 → 줄                                                            */
/* ------------------------------------------------------------------ */

export interface RequestLine {
  label: string
  where: string
  /** '기존 서류는 유효기간이 지나 새 발급본이 필요합니다' — 이미 받은 칸이라도 새로 올라와야 받음 */
  renew: boolean
}

const ITEM_RE = /^\s*\d+\.\s+(.+?)\s*$/
const WHERE_RE = /^\s+-\s+(.+?)\s*$/

/** 국세 · 지방세 · 4대보험 증명이 한 줄에 묶여 오면 셋으로 — 하나씩 따로 들어오니까 */
function splitTaxClear(label: string): string[] {
  if (!/납세증명|완납증명/.test(label) || !/\s·\s/.test(label)) return [label]
  const out: string[] = []
  if (/국세/.test(label)) out.push('국세 납세증명서')
  if (/지방세/.test(label)) out.push('지방세 납세증명서')
  if (/4대\s*보험|4대사회보험/.test(label)) out.push('4대보험 완납증명서')
  return out.length ? out : [label]
}

/** 요청 문구 → 줄(이름 · 어디서 · 새 발급본인지). 줄이 없으면 [] */
export function requestLinesOf(text: string): RequestLine[] {
  const out: RequestLine[] = []
  const lines = String(text || '').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const m = ITEM_RE.exec(lines[i])
    if (!m) continue
    let raw = m[1]
    const renew = /\(기존 서류는[^)]*\)/.test(raw)
    raw = raw.replace(/\s*\(기존 서류는[^)]*\)\s*$/, '').replace(/\s+—\s.*$/, '').trim()
    if (!raw) continue
    const w = WHERE_RE.exec(lines[i + 1] ?? '')
    const where = w ? w[1] : ''
    for (const label of splitTaxClear(raw)) {
      if (out.some((x) => x.label === label)) continue
      out.push({ label: label.slice(0, 80), where: where.slice(0, 160), renew })
    }
  }
  return out.slice(0, ITEM_LIMIT)
}

/* ------------------------------------------------------------------ */
/* 줄 → 서류함 칸                                                        */
/* ------------------------------------------------------------------ */

/** 부탁한 이름(왼쪽)이 맞으면 → 서류함 칸 이름(오른쪽)이 맞는 칸이 그 서류 */
const PAIRS: [RegExp, RegExp][] = [
  [/사업자\s*등록증/, /사업자\s*등록증/],
  [/법인\s*등기|등기사항\s*전부|법인등기부/, /법인\s*등기|법인등기부|^등기사항\s*전부/],
  [/부동산\s*등기|건물\s*등기/, /부동산\s*등기|건물/],
  [/신분증/, /신분증/],
  [/중소기업\s*확인서/, /중소기업\s*확인서/],
  [/득실/, /득실/],
  [/가입자\s*명부|피보험자/, /가입자\s*명부|피보험자/],
  [/재무제표/, /재무제표/],
  [/과세표준/, /과세표준/],
  [/^국세 납세증명서$/, /^(?:국세\s*)?납세증명서/],
  [/지방세/, /지방세/],
  [/완납증명/, /완납증명/],
  [/주주명부/, /주주명부/],
  [/원천징수\s*영수증/, /원천징수\s*영수증/],
  [/원천징수\s*이행/, /원천징수\s*이행/],
  [/소득금액증명/, /소득금액증명/],
  [/사업장현황/, /사업장현황/],
  [/부가(?:가치)?세\s*신고서/, /부가(?:가치)?세\s*신고서/],
  [/연구소|전담부서/, /연구소|전담부서/],
  [/특허/, /특허/],
  [/보유\s*인증서|인증서\s*사본|벤처|이노비즈|메인비즈|여성기업/, /벤처|이노비즈|메인비즈|여성기업|인증서/],
  [/임대차/, /임대차/],
  [/정관/, /정관/],
  [/퇴직금/, /퇴직금/],
  [/취업규칙/, /취업규칙/],
  [/급여대장/, /급여대장/],
  [/크레탑|기업종합보고서/, /크레탑|기업종합보고서/],
  [/신용점수/, /신용점수/],
  [/통장/, /통장/],
  [/견적서/, /견적/],
  [/거래처\s*계약서|발주서/, /거래처|발주/],
  [/노란우산/, /노란우산/],
  [/수출실적/, /수출/],
]

const compact = (s: string) => s.replace(/\s*\(\d+\)\s*$/, '').replace(/\([^)]*\)/g, '').replace(/[\s·・,]/g, '')

/** 이 줄을 채우는 서류함 칸(지금 업체 기록 기준 — 서류를 올리며 새로 생긴 칸까지) */
export function slotsFor(record: Pick<ClientOpsRecord, 'customDocuments'>, label: string): DocumentKey[] {
  const metas = allDocumentMetas(record)
  const rights = PAIRS.filter(([l]) => l.test(label)).map(([, r]) => r)
  if (rights.length) return metas.filter((m) => rights.some((r) => r.test(m.label))).map((m) => m.key)
  // 짝이 없으면 이름이 같은 칸(띄어쓰기 · 괄호 무시) — '공동인증서 전달' 같은 기본 칸
  const want = compact(label)
  if (want.length < 3) return []
  return metas.filter((m) => compact(m.label) === want).map((m) => m.key)
}

/** 칸에 서류가 들어온 때(ISO) — 올린 때가 없으면 마지막으로 고친 때 */
const stampOf = (state: { uploadedAt?: string; updatedAt: string | null } | undefined): string => state?.uploadedAt || state?.updatedAt || ''

/* ------------------------------------------------------------------ */
/* 기록 만들기 · 상태                                                    */
/* ------------------------------------------------------------------ */

/** [보냈어요] 한 번 → 요청 기록(줄이 없으면 null) */
export function newDocRequest(
  record: Pick<ClientOpsRecord, 'customDocuments' | 'documents'>,
  input: { id: string; title: string; text: string; today: string; nowIso: string; todoId?: string; dueOn?: string; /** D-1131 대표님께 부탁하지 않고 내가 떼기로 한 것 */ self?: readonly string[] },
): DocRequest | null {
  const lines = requestLinesOf(input.text)
  if (!lines.length) return null
  const items: DocRequestItem[] = lines.map((l) => {
    const keys = slotsFor(record, l.label)
    const had = l.renew || keys.some((k) => record.documents[k]?.received && !notOurs(record.documents[k]?.note))
    return { label: l.label, where: l.where, ...(had ? { had: true } : {}) }
  })
  for (const label of input.self ?? []) if (!items.some((x) => x.label === label)) items.push({ label: label.slice(0, 80), where: selfDocAt(label), ...(slotsFor(record, label).some((k) => record.documents[k]?.received) ? { had: true } : {}), offAt: input.today, off: 'self' })
  return {
    id: input.id,
    sentAt: input.today,
    sentAtIso: input.nowIso,
    title: input.title.slice(0, 60),
    items,
    ...(input.todoId ? { todoId: input.todoId } : {}),
    ...(input.dueOn && input.dueOn > input.today ? { dueOn: input.dueOn } : {}),
  }
}

export interface ItemView {
  item: DocRequestItem
  /** 받음(서류함 칸이 채워짐 또는 사람이 체크) */
  got: boolean
  /** 받은 날(YYYY-MM-DD) — 칸이면 올린 날, 체크면 체크한 날 */
  gotAt: string
  /** 이 줄을 채우는 서류함 칸 — 없으면 사람이 체크하는 줄 */
  keys: DocumentKey[]
  /** 서류함 칸이 받은 줄로 만들었다(사람 체크가 아니라) */
  byDoc: boolean
  /** 받은 날이 확실하다 — 파일이 올라온 날이거나 사람이 [받았어요] 한 날(칸만 체크한 것은 고친 날이 섞여 확실하지 않다 · D-666) */
  sure: boolean
  /** D-1131 고객께 더 부탁하지 않는다 — 내가 떼기로 했거나 이 서류 없이 진행 */
  off?: 'self' | 'skip'
}

export function itemView(record: Pick<ClientOpsRecord, 'customDocuments' | 'documents'>, req: DocRequest, item: DocRequestItem): ItemView {
  const keys = slotsFor(record, item.label)
  const hit = keys.find((k) => {
    const st = record.documents[k]
    if (!st?.received || notOurs(st.note)) return false
    return !item.had || stampOf(st) >= req.sentAtIso
  })
  if (hit) {
    const at = stampOf(record.documents[hit]).slice(0, 10)
    return { item, got: true, gotAt: at || req.sentAt, keys, byDoc: true, sure: Boolean(record.documents[hit]?.uploadedAt) }
  }
  if (item.doneAt) return { item, got: true, gotAt: item.doneAt, keys, byDoc: false, sure: true }
  // D-1131 더 부탁하지 않기로 한 줄 — 받으면(위) 받은 것으로 센다
  return { item, got: false, gotAt: '', keys, byDoc: false, sure: false, ...(item.offAt ? { off: item.off ?? ('skip' as const) } : {}) }
}

export interface RequestProgress {
  req: DocRequest
  items: ItemView[]
  total: number
  got: number
  /** 다 받음 */
  done: boolean
  /** 보낸(다시 보낸 · 주시기로 한) 날부터 오늘까지 */
  waitingDays: number
  /** '주시기로 한 날' — 그날까지는 독촉하지 않는다(없거나 지났으면 '') */
  due: string
  pending: ItemView[]
}

const dayDiff = (from: string, to: string): number => {
  const a = Date.parse(`${from}T00:00:00Z`)
  const b = Date.parse(`${to}T00:00:00Z`)
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.round((b - a) / 86_400_000)) : 0
}

export function requestProgress(record: Pick<ClientOpsRecord, 'customDocuments' | 'documents'>, req: DocRequest, today: string): RequestProgress {
  const items = req.items.map((it) => itemView(record, req, it))
  const asked = items.filter((x) => !x.off)
  const got = asked.filter((x) => x.got).length
  return {
    req,
    items,
    total: asked.length,
    got,
    done: items.length > 0 && got === asked.length,
    waitingDays: dayDiff(req.resentAt ?? req.dueOn ?? req.sentAt, today),
    due: !req.resentAt && req.dueOn && today <= req.dueOn ? req.dueOn : '',
    pending: asked.filter((x) => !x.got),
  }
}

/** '2027-01-20' → '1/20' */
export const dueMd = (d: string): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 기다리는 글 하나로 — '1/20까지 주시기로' · '오늘 부탁' · '3일째'(약속한 날 전에 '오늘 부탁 · 0일째' 라고 하지 않게) */
export const askedWhen = (days: number, due: string, zero = '오늘 부탁'): string => (due ? `${dueMd(due)}까지 주시기로` : days <= 0 ? zero : `${days}일째`)

/** 끝내지 않은 요청(최근 것 먼저) */
export function openRequests(record: Pick<ClientOpsRecord, 'docRequests'>): DocRequest[] {
  return (record.docRequests ?? []).filter((r) => !r.closedAt)
}

/** 같은 서류를 부르는 두 이름 — '주주명부(최근 것)' 와 '주주명부' · '통장사본' 과 '통장 사본' · '정관 사본' 과 '정관'(칸이 없는 서류도 두 줄이 되지 않게) */
const bare = (s: string) => compact(s).replace(/부가가치세/g, '부가세').replace(/^최근|지급|임원/g, '').replace(/사본$|원본$|(?<=증명)원$/, '')
const sameName = (a: string, b: string): boolean => bare(a) !== '' && bare(a) === bare(b)

/** 이름들 가운데 이미 부탁해 두고 기다리는 것(D-1009) — 같은 서류를 처음처럼 다시 묻거나 요청이 두 줄이 되지 않게 */
export function awaitedNames(record: Partial<Pick<ClientOpsRecord, 'docRequests' | 'customDocuments' | 'documents'>>, names: readonly string[]): string[] {
  if (!record.docRequests?.length || !record.documents) return []
  const rec = { docRequests: record.docRequests, documents: record.documents, customDocuments: record.customDocuments ?? [] }
  // D-1131 내가 떼기로 한 것도 — 그 서류를 다른 글에서 대표님께 다시 부탁하지 않는다
  const waiting = openRequests(rec).flatMap((r) => requestProgress(rec, r, '').items.filter((v) => !v.got && v.off !== 'skip'))
  const asked = (n: string): boolean => {
    const keys = slotsFor(rec, n)
    return waiting.some((w) => sameName(w.item.label, n) || w.keys.some((k) => keys.includes(k)))
  }
  // '국세 · 지방세 납세증명서' 처럼 한 줄로 적은 이름은 요청에 하나씩 나뉘어 남는다 — 같은 식으로 나눠 모두 기다리는 중일 때만
  return names.filter((n) => asked(n) || (splitTaxClear(n).length > 1 && splitTaxClear(n).every(asked)))
}

/** 이 이름들을 기다리는 열린 요청 — 다시 부탁한 날 · 새로 말한 날을 그 요청에 적는다(D-1016) */
export function requestsWaiting(record: Pick<ClientOpsRecord, 'docRequests' | 'customDocuments' | 'documents'>, names: readonly string[]): DocRequest[] {
  return openRequests(record).filter((r) => awaitedNames({ ...record, docRequests: [r] }, names).length > 0)
}

/** D-1010 이 이름의 서류를 이미 받아 두었나 — 유효기간이 지난 것 · 어느 칸인지 모르는 이름은 아니다(다시 받아야 하니까) */
export function hasDocNamed(record: Pick<ClientOpsRecord, 'customDocuments' | 'documents'>, label: string, today: string): boolean {
  const metas = allDocumentMetas(record)
  return slotsFor(record, label).some((k) => {
    const state = record.documents[k]
    return !!state && documentStatus(k, state, today, metas.find((m) => m.key === k)).usable
  })
}

/** 업체 한 곳의 회신 대기 한 줄(고객 관리 카드 · 오늘) — 끝내지 않은 요청이 없으면 null */
export function requestSummary(record: ClientOpsRecord, today: string): { got: number; total: number; waitingDays: number; due: string; done: boolean } | null {
  const open = openRequests(record)
  if (!open.length) return null
  const ps = open.map((r) => requestProgress(record, r, today))
  const total = ps.reduce((s, p) => s + p.total, 0)
  const got = ps.reduce((s, p) => s + p.got, 0)
  // D-1131 모두 내가 떼거나 안 받기로 한 요청 — '0/0 받음' 이라고 하지 않는다
  if (!total) return null
  const waiting = ps.filter((p) => !p.done)
  const waitingDays = waiting.length ? Math.max(...waiting.map((p) => p.waitingDays)) : 0
  // 기다리는 요청이 모두 '주시기로 한 날' 전이면 가장 이른 날
  const due = waiting.length && waiting.every((p) => p.due) ? waiting.map((p) => p.due).sort()[0] : ''
  return { got, total, waitingDays, due, done: waiting.length === 0 }
}

/** 서류함 칸 → 이 칸을 기다리는 요청(아직 안 온 것만) — 칸 알약 '요청함 · N일째' */
export function pendingDocKeys(record: ClientOpsRecord, today: string): Map<DocumentKey, { days: number; due: string; renew: boolean }> {
  const out = new Map<DocumentKey, { days: number; due: string; renew: boolean }>()
  for (const r of openRequests(record)) {
    const p = requestProgress(record, r, today)
    for (const v of p.pending) {
      for (const k of v.keys) {
        const prev = out.get(k)
        if (!prev || prev.days < p.waitingDays) out.set(k, { days: p.waitingDays, due: p.due, renew: !!v.item.had })
      }
    }
  }
  return out
}

/** 할 일 id → 그 할 일로 기다리는 요청의 진행(오늘 · 일정의 할 일 줄) */
export function todoRequestProgress(clients: readonly ClientOpsRecord[], today: string): Map<string, { got: number; total: number; done: boolean }> {
  const out = new Map<string, { got: number; total: number; done: boolean }>()
  for (const c of clients) {
    for (const r of c.docRequests ?? []) {
      if (!r.todoId || r.closedAt) continue
      const p = requestProgress(c, r, today)
      // 날을 달리 말씀해 줄이 나뉜 요청은 같은 할 일을 같이 쓴다(D-1016) — 합쳐서 센다
      const had = out.get(r.todoId)
      out.set(r.todoId, { got: p.got + (had?.got ?? 0), total: p.total + (had?.total ?? 0), done: p.done && (had?.done ?? true) })
    }
  }
  return out
}

/** D-1016 같은 확인 할 일을 쓰는 다른 요청이 아직 서류를 기다리나 — 그러면 그 할 일은 아직 끝난 것이 아니다 */
export function todoStillWaiting(record: Pick<ClientOpsRecord, 'docRequests' | 'customDocuments' | 'documents'>, req: DocRequest, today: string): boolean {
  return openRequests(record).some((r) => r.id !== req.id && !!r.todoId && r.todoId === req.todoId && requestProgress(record, r, today).pending.length > 0)
}

/* ------------------------------------------------------------------ */
/* 고치기(새 기록을 돌려준다 — 저장은 부르는 쪽)                            */
/* ------------------------------------------------------------------ */

const replace = (record: ClientOpsRecord, id: string, fn: (r: DocRequest) => DocRequest): ClientOpsRecord => ({
  ...record,
  docRequests: (record.docRequests ?? []).map((r) => (r.id === id ? fn(r) : r)),
})

/**
 * D-532 남길 기록 고르기 — 끝내지 않은 요청은 전부, 끝낸 요청은 앞(최근)부터 DOC_REQUEST_KEEP_CLOSED 개. 순서는 그대로.
 */
export function pruneDocRequests(list: readonly DocRequest[]): DocRequest[] {
  let closed = 0
  return list.filter((r) => {
    if (!r.closedAt) return true
    closed += 1
    return closed <= DOC_REQUEST_KEEP_CLOSED
  })
}

/** 끝낸 요청(최근 것 먼저) — 서류함 '지난 요청' 에 읽기만으로 보여 준다 */
export function closedRequests(record: Pick<ClientOpsRecord, 'docRequests'>): DocRequest[] {
  return (record.docRequests ?? []).filter((r) => !!r.closedAt)
}

export function withDocRequest(record: ClientOpsRecord, req: DocRequest): ClientOpsRecord {
  return { ...record, docRequests: pruneDocRequests([req, ...(record.docRequests ?? []).filter((r) => r.id !== req.id)]) }
}

/** 칸이 없는 줄(생년월일 · 금액 …)을 사람이 [받았어요] — 되돌리면 doneAt 을 지운다 */
export function withItemDone(record: ClientOpsRecord, id: string, label: string, today: string | null): ClientOpsRecord {
  return replace(record, id, (r) => ({
    ...r,
    items: r.items.map((it) => {
      if (it.label !== label) return it
      if (today) return { ...it, doneAt: today }
      const { doneAt: _drop, ...rest } = it
      void _drop
      return rest
    }),
  }))
}

const askedCount = (r: DocRequest): number => r.items.filter((i) => !i.offAt).length

/** D-1131 내가 떼기로 해 두고 아직 안 들어온 것 — 새로 부탁하는 글에서도 처음부터 뺀다 */
export function selfTaken(record: ClientOpsRecord): string[] {
  return [...new Set(openRequests(record).flatMap((r) => requestProgress(record, r, '').items.filter((v) => !v.got && v.off === 'self').map((v) => v.item.label)))]
}

/** D-1131 이 줄은 더 부탁하지 않는다 — 'self' 내가 직접 떼기로 · 'skip' 이 서류 없이 진행 · null 은 다시 부탁하기로 */
export function withItemOff(record: ClientOpsRecord, id: string, label: string, off: 'self' | 'skip' | null, today: string): ClientOpsRecord {
  return replace(record, id, (r) => ({
    ...r,
    items: r.items.map((it) => {
      if (it.label !== label) return it
      const { offAt: _at, off: _why, ...rest } = it
      void _at
      void _why
      return off ? { ...rest, offAt: today, off } : rest
    }),
  }))
}

export function withRequestClosed(record: ClientOpsRecord, id: string, today: string): ClientOpsRecord {
  return replace(record, id, (r) => ({ ...r, closedAt: today }))
}

/** D-1133 다시 부탁한 횟수 — 횟수를 적기 전의 기록은 다시 부탁한 날이 있으면 한 번으로 본다 */
export const timesAsked = (r: Pick<DocRequest, 'again' | 'resentAt'>): number => r.again ?? (r.resentAt ? 1 : 0)

/**
 * D-1133 네 번 다시 부탁했는데도 안 온 요청 — 글을 또 보내는 대신 '어떻게 할까요?' 를 묻는다(확인할 것).
 * [더 기다릴게요] 라고 하면 한 번 더 부탁할 수 있고, 그 뒤에도 안 오면 다시 묻는다.
 */
export const STUCK_TIMES = 4
export const stuckKey = (r: Pick<DocRequest, 'id' | 'again' | 'resentAt'>): string => `doc:stuck:${r.id}@${timesAsked(r)}`
export const isStuck = (record: Pick<ClientOpsRecord, 'decided' | 'customDocuments' | 'documents'>, r: DocRequest): boolean =>
  timesAsked(r) >= STUCK_TIMES &&
  !record.decided?.[stuckKey(r)] &&
  // 마지막으로 부탁드린 뒤에 하나라도 보내 주셨으면 안 오는 것이 아니다
  !requestProgress(record, r, '').items.some((x) => x.got && !!x.gotAt && x.gotAt >= (r.resentAt ?? ''))

/**
 * 다시 부탁한 날을 적는다.
 *  - 'again' 재촉 — 몇 번째인지 하나 더(같은 날 두 번 누른 것은 한 번)
 *  - 'answered' '받았어요 · 남은 것은 …' — 답을 주신 분이라 처음부터 다시 센다
 *  - 'keep' 계약 첫 안내 · 한 일 알리기처럼 다른 글에 한 줄 적은 것 — 횟수는 그대로
 */
export function withRequestResent(record: ClientOpsRecord, id: string, today: string, how: 'again' | 'answered' | 'keep' = 'again'): ClientOpsRecord {
  return replace(record, id, (r) => ({ ...r, resentAt: today, again: how === 'answered' ? 0 : how === 'keep' ? timesAsked(r) : r.resentAt === today ? Math.max(1, timesAsked(r)) : timesAsked(r) + 1 }))
}

/** 되돌릴 때 쓸 그 전 값 — '2027-01-05|2' */
export const resentTrace = (r: Pick<DocRequest, 'again' | 'resentAt'>): string => (r.resentAt ? `${r.resentAt}|${timesAsked(r)}` : '')
/** resentTrace 로 적어 둔 값으로 되돌린다 — 횟수를 적기 전의 기록('2027-01-05')은 하나만 뺀다 */
export function withResentBack(r: DocRequest, was: string): DocRequest {
  const { resentAt: _at, again: _n, ...rest } = r
  void _at
  void _n
  if (!was) return rest
  const [day, n] = was.split('|')
  return { ...rest, resentAt: day, again: n === undefined ? Math.max(0, timesAsked(r) - 1) : Number(n) || 0 }
}

/** D-1016 부탁해 둔 서류를 '언제까지 주시겠다' 고 새로 말씀하셨다 — 그날까지는 독촉하지 않는다(다시 부탁한 날보다 새 약속이 먼저) */
export function withRequestDue(record: ClientOpsRecord, id: string, dueOn: string, saidOn = ''): ClientOpsRecord {
  return replace(record, id, (r) => {
    const { resentAt: _was, again: _n, ...rest } = r
    void _was
    void _n
    return { ...rest, dueOn, ...(saidOn ? { dueSaidOn: saidOn } : {}) }
  })
}

/** D-669 활동 기록 한 줄 — 무엇을 부탁했나(두 가지까지 · 나머지는 수로) */
export function requestSentText(req: Pick<DocRequest, 'items'>): string {
  const names = req.items.filter((i) => !i.offAt).map((i) => i.label)
  return `서류 요청 보냄 — ${names.slice(0, 2).join(' · ')}${names.length > 2 ? ` 외 ${names.length - 2}가지` : ''}`
}

/**
 * D-669 다시 부탁한 날 + 활동 기록 한 줄('서류 다시 부탁함 — 남은 n가지').
 * 서류함 [다시 요청] 창 · 올리기 링크 판 · 미팅 정리 문자의 [다시 보냈어요] 가 쓴다(오늘 '보낼 안내' 는 자기 줄을 따로 남긴다).
 */
export function withRequestResentLogged(record: ClientOpsRecord, id: string, today: string, at?: string): ClientOpsRecord {
  const req = (record.docRequests ?? []).find((r) => r.id === id)
  const next = withRequestResent(record, id, today)
  if (!req) return next
  const left = requestProgress(record, req, today).pending.length
  return withActivity(next, 'notice', left ? `서류 다시 부탁함 — 남은 ${left}가지` : '서류 요청 다시 보냄', null, at)
}

/** 아직 안 온 것만 다시 부탁하는 문구 — 같은 '1. 이름 / - 어디서' 모양(다시 [보냈어요] 로 이어짐) */
export function resendText(
  record: Pick<ClientOpsRecord, 'contactName' | 'representativeName' | 'companyName' | 'customDocuments' | 'documents'> & Pick<Partial<ClientOpsRecord>, 'uploadHint'>,
  /** 여럿이면 한 통에 모은다(D-1103 — 요청을 두 번 나눠 드렸다고 독촉도 두 통 나가지 않게) */
  asked: DocRequest | readonly DocRequest[],
  today: string,
  origin?: string,
  /** D-1131 세무사무소에 그대로 보낼 글 — 두 번째 부탁부터(여러 안내를 한 통으로 묶을 때는 빼고) */
  office = true,
): string {
  const reqs = (Array.isArray(asked) ? asked : [asked]) as readonly DocRequest[]
  const once = new Set<string>()
  const pending = reqs.flatMap((r) => requestProgress(record, r, today).pending).filter((v) => !once.has(v.item.label) && !!once.add(v.item.label))
  if (!pending.length) return ''
  const name = customerWho(record)
  const body = pending.map((v, i) => [`${i + 1}. ${sayName(v.item.label) || v.item.label}`, v.item.where ? `   - ${v.item.where}` : ''].filter(Boolean).join('\n')).join('\n')
  // D-1059 언제 부탁한 것인지 — 다시 부탁했으면 그날로, 주시기로 한 날이 지났으면 그 약속으로. 두 달 넘은 부탁은 날짜 대신 '앞서'(작년 12월을 올해처럼 읽지 않게)
  const md = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`
  const whenOf = (req: DocRequest): string =>
    !req.resentAt && req.dueOn && req.dueOn < today
      ? `${md(req.dueOn)}까지 주시기로 하신`
      : dayDiff(req.resentAt || req.sentAt, today) > 60
        ? '앞서 부탁드린'
        : req.resentAt && req.resentAt !== req.sentAt
          ? `${md(req.resentAt)}에 다시 부탁드린`
          : `${md(req.sentAt)}에 부탁드린`
  const whens = [...new Set(reqs.map(whenOf))]
  const when = whens.length === 1 ? whens[0] : '앞서 부탁드린'
  // D-1133 몇 번째 부탁인지에 맞는 말 — 2주마다 글자까지 같은 글이 되지 않게. 세무사무소에 보낼 긴 글도 한 번 걸러 한 번만
  const times = Math.max(...reqs.map(timesAsked))
  const gentle =
    times >= 2
      ? '혹시 준비하기 어려운 서류가 있으시면 어떤 것인지만 답장 주세요. 다른 방법이 있는지 같이 찾아보겠습니다.'
      : times === 1
        ? pending.length > 1
          ? '한꺼번에 모으기 번거로우시면 되는 것부터 하나씩 보내 주셔도 됩니다.'
          : '바로 준비하기 어려우시면 언제쯤 될지만 알려 주셔도 됩니다.'
        : ''
  return [
    `안녕하세요, ${name}.`,
    '',
    `${when} 자료 중 아래 ${pending.length}가지가 아직 도착하지 않아 다시 부탁드립니다.`,
    '',
    body,
    // D-656 열린 올리기 링크가 있으면 주소 한 줄 — 서류함 [다시 요청] · 오늘 '보낼 안내' 가 같은 글
    ...uploadHintLines(record, today, origin),
    // D-1131 부탁드렸는데 안 온 것이면 받는 길을 하나 더 — 대표님이 세무사무소에 그대로 전할 글
    ...(office && times % 2 === 0 ? taxOfficeLines(record.companyName, pending.map((v) => sayName(v.item.label) || v.item.label)) : []),
    '',
    ...(gentle ? [gentle] : []),
    '사진이나 PDF로 보내 주셔도 됩니다. 감사합니다.',
  ].join('\n')
}

/**
 * D-656 · D-659 요청을 보냈다 — 3일 뒤 '받았는지 확인' 할 일 + 서류함 '요청함'(D-314 · D-512 의 [보냈어요] 한 길).
 * 업체 상세의 요청 문구 창 · 올리기 링크 판 · 미팅 메모의 정리 문자가 같이 쓴다.
 * dedupe 면 같은 서류를 이미 부탁해 둔 열린 요청이 있을 때 새 요청 · 새 할 일을 만들지 않고 '다시 보낸 날' 만 적는다.
 * 돌려주는 값: 성공하면 화면에 보일 한 줄 · 할 일로 만들 줄이 없거나 저장에 실패하면 false.
 */
export async function recordRequestSent(opts: {
  title: string
  text: string
  today: string
  /** 3일 뒤 날짜(YYYY-MM-DD) */
  due: string
  nowIso: string
  newId: string
  dedupe: boolean
  /** 지금 화면의 가장 새 기록 */
  current: () => ClientOpsRecord
  commit: (next: ClientOpsRecord) => Promise<boolean>
  /** 할 일(업무 일기) 한 줄 만들기 */
  createTodo: (content: string, due: string) => Promise<{ id: string }>
  /** D-1131 대표님께 부탁하지 않고 내가 떼기로 한 것(글에서는 이미 뺐다) */
  self?: readonly string[]
}): Promise<string | false> {
  // 할 일 한 줄은 예전 그대로(D-314 requestFollowUpText) — 줄이 없으면 요청이 아니다
  const follow = requestFollowUpText(opts.text)
  if (!follow) return false
  const first = opts.current()
  const same = opts.dedupe ? sameOpenRequest(first, requestLinesOf(opts.text).map((l) => l.label)) : null
  if (same) return (await opts.commit(withRequestResentLogged(first, same.id, opts.today, opts.nowIso))) ? '서류함 ‘요청한 서류’ 에 다시 보낸 날로 적었어요' : false
  // D-1016 일부는 이미 부탁해 두고 기다리는 서류 — 그 요청은 '다시 부탁한 날' 로 · 새 요청 · 새 할 일은 처음 부탁한 것만(같은 서류가 두 줄이 되지 않게)
  const lines = opts.dedupe ? requestLinesOf(opts.text) : []
  const asked = awaitedNames(first, lines.map((l) => l.label))
  if (asked.length) {
    // 오늘 이미 다시 부탁했다고 적은 요청은 그대로 — 뒤 저장이 안 돼 다시 눌러도 '서류 다시 부탁함' 이 두 줄이 되지 않게
    const resend = (rec: ClientOpsRecord) => requestsWaiting(rec, asked).reduce((r, q) => (q.resentAt === opts.today ? r : withRequestResentLogged(r, q.id, opts.today, opts.nowIso)), rec)
    const fresh = lines.filter((l) => !asked.includes(l.label))
    if (!(await opts.commit(resend(first)))) return false
    if (!fresh.length) return '서류함 ‘요청한 서류’ 에 다시 보낸 날로 적었어요'
    const text = fresh.map((l, i) => `${i + 1}. ${l.label}${l.renew ? ' (기존 서류는 유효기간이 지나 새 발급본이 필요합니다)' : ''}${l.where ? `\n   - ${l.where}` : ''}`).join('\n')
    return recordRequestSent({ ...opts, text, dedupe: false })
  }
  // D-512 무엇을 · 언제 부탁했는지 업체에 남긴다 — 서류가 들어오면 그 줄이 저절로 받음(서류함 · 고객 관리 · 오늘 할 일)
  // D-1016 업체 기록이 먼저 — 예전에는 할 일부터 만들어, 저장이 안 돼 다시 누르면 같은 할 일이 두 줄이 됐다
  const base = opts.current()
  const req = newDocRequest(base, { id: opts.newId, title: opts.title, text: opts.text, today: opts.today, nowIso: opts.nowIso, self: opts.self })
  // D-669 업체 활동 기록에도 한 줄 — 부탁 → 받음 → 받았다고 알림이 한 목록에서 이어진다
  const kept = req ? await opts.commit(withActivity(withDocRequest(base, req), 'notice', requestSentText(req), null, opts.nowIso)) : false
  if (req && !kept) return false
  let todo: { id: string }
  try {
    todo = await opts.createTodo(follow, opts.due)
  } catch (cause) {
    if (!req) throw cause
    return `서류함에 '요청함' 으로 남겼어요(${askedCount(req)}가지) — 3일 뒤 확인할 할 일은 넣지 못했어요`
  }
  // 그 할 일이 받은 서류 수를 같이 보이게 잇는다(못 이어도 요청 · 할 일은 남아 있다)
  if (req) await opts.commit(replace(opts.current(), req.id, (r) => ({ ...r, todoId: todo.id }))).catch(() => false)
  return `할 일에 넣었어요 · 기한 ${opts.due.slice(5).replace('-', '/')} — 오늘 · 일정에 떠요${kept ? ` · 서류함에 '요청함' 으로 남겼어요(${req ? askedCount(req) : 0}가지)` : ''}`
}

/** D-656 요청 문구의 줄 → 올리기 링크에 넣을 서류(서류함 칸이 있는 줄만 · 한 칸에 한 번). 칸이 없는 줄은 고객이 '그 밖의 서류' 로 올린다 */
export function uploadDocsForRequest(record: Pick<ClientOpsRecord, 'customDocuments'>, text: string): { key: string; label: string }[] {
  const metas = allDocumentMetas(record)
  const out: { key: string; label: string }[] = []
  for (const line of requestLinesOf(text)) {
    const key = slotsFor(record, line.label)[0]
    if (!key || out.some((d) => d.key === key)) continue
    out.push({ key, label: metas.find((m) => m.key === key)?.label ?? line.label })
  }
  return out
}

/** 이 링크로 부탁한 서류 가운데 이미 받은 것(링크를 만든 뒤 서류함에 들어온 쓸 수 있는 서류) — 다시 부탁하는 문구에서 뺀다(D-1038) */
export function linkDocGot(record: Pick<ClientOpsRecord, 'documents' | 'customDocuments' | 'uploadHint'>, link: { createdAt: string }, key: string, today: string): boolean {
  const st = record.documents[key as DocumentKey]
  if (!st || !docInHand(record, key, today)) return false
  // 받아 둔 서류를 다시 부탁했으면(지난해 것 · 잘못 온 것) 그 뒤에 들어온 것만 받은 것이다
  const again = record.uploadHint?.again?.[key]
  if (again) return !!st.uploadedAt && st.uploadedAt >= again
  return !link.createdAt || !st.uploadedAt || st.uploadedAt >= link.createdAt
}

/** 서류함에 있고 유효기간도 남은 서류인가 */
export function docInHand(record: Pick<ClientOpsRecord, 'documents' | 'customDocuments'>, key: string, today: string): boolean {
  const st = record.documents[key as DocumentKey]
  const meta = allDocumentMetas(record).find((m) => m.key === key)
  return Boolean(st && meta && documentStatus(key as DocumentKey, st, today, meta).usable)
}

/** D-656 같은 서류를 이미 부탁해 둔 열린 요청 — 링크 판 [보냈어요] 를 또 눌러도 요청이 둘이 되지 않게(있으면 '다시 보냄') */
export function sameOpenRequest(record: Pick<ClientOpsRecord, 'docRequests'> & Partial<Pick<ClientOpsRecord, 'documents' | 'customDocuments'>>, labels: readonly string[]): DocRequest | null {
  const want = [...new Set(labels.map((l) => l.trim()).filter(Boolean))].sort()
  if (!want.length) return null
  const same = (list: readonly string[]) => {
    const have = [...new Set(list.map((l) => l.trim()))].sort()
    return have.length === want.length && have.every((l, i) => l === want[i])
  }
  const open = openRequests(record)
  const whole = open.find((r) => same(r.items.filter((i) => !i.offAt).map((i) => i.label)))
  if (whole) return whole
  // D-1038 일부를 받은 뒤 남은 것만 다시 부탁하는 문구도 같은 요청이다
  const { documents, customDocuments } = record
  if (!documents) return null
  return open.find((r) => same(requestProgress({ documents, customDocuments: customDocuments ?? [] }, r, '').pending.map((v) => v.item.label))) ?? null
}

/* ------------------------------------------------------------------ */
/* 저장된 값 다듬기(clientOpsService.normalizeClientOps)                   */
/* ------------------------------------------------------------------ */

const DAY = /^\d{4}-\d{2}-\d{2}$/
export function normalizeDocRequests(value: unknown): { docRequests?: DocRequest[] } {
  if (!Array.isArray(value)) return {}
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
  const out: DocRequest[] = []
  // D-532 읽을 때는 자르지 않는다(예전: 12개) — 남길지는 pruneDocRequests 가 정한다(끝내지 않은 요청은 전부)
  for (const raw of value.slice(0, DOC_REQUEST_READ_MAX)) {
    if (!raw || typeof raw !== 'object') continue
    const v = raw as Record<string, unknown>
    if (typeof v.id !== 'string' || typeof v.sentAt !== 'string' || !DAY.test(v.sentAt)) continue
    const items: DocRequestItem[] = Array.isArray(v.items)
      ? v.items
          .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof (x as Record<string, unknown>).label === 'string')
          .slice(0, ITEM_LIMIT)
          .map((x) => ({
            label: str(x.label, 80),
            where: str(x.where, 160),
            ...(x.had === true ? { had: true } : {}),
            ...(typeof x.doneAt === 'string' && DAY.test(x.doneAt) ? { doneAt: x.doneAt } : {}),
            ...(typeof x.offAt === 'string' && DAY.test(x.offAt) ? { offAt: x.offAt, off: x.off === 'self' ? ('self' as const) : ('skip' as const) } : {}),
          }))
          .filter((x) => x.label)
      : []
    if (!items.length) continue
    out.push({
      id: v.id.slice(0, 60),
      sentAt: v.sentAt,
      sentAtIso: str(v.sentAtIso, 40) || `${v.sentAt}T00:00:00.000Z`,
      title: str(v.title, 60),
      items,
      ...(typeof v.todoId === 'string' && v.todoId ? { todoId: v.todoId.slice(0, 80) } : {}),
      ...(typeof v.resentAt === 'string' && DAY.test(v.resentAt) ? { resentAt: v.resentAt } : {}),
      ...(typeof v.again === 'number' && Number.isInteger(v.again) && v.again >= 0 ? { again: Math.min(99, v.again) } : {}),
      ...(typeof v.closedAt === 'string' && DAY.test(v.closedAt) ? { closedAt: v.closedAt } : {}),
      ...(typeof v.dueOn === 'string' && DAY.test(v.dueOn) ? { dueOn: v.dueOn } : {}),
      ...(typeof v.dueSaidOn === 'string' && DAY.test(v.dueSaidOn) ? { dueSaidOn: v.dueSaidOn } : {}),
    })
  }
  return out.length ? { docRequests: pruneDocRequests(out) } : {}
}
