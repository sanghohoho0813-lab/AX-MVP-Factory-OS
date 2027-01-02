/**
 * D-1129 무슨 일로 벌었나 — 받은 돈을 '무슨 일의 돈인지' 로 나눠 보고, 한 가지를 마친 고객이 이어서 무엇을 하셨는지 센다.
 *
 * 매출 화면은 '몇 월에 얼마' 만 보여 준다. 한 해가 지나도 어떤 일이 나를 먹여 살렸는지, 얼마나 걸렸는지, 끝낸 고객께 다음에 무엇을 여쭤보면 좋을지를 몰랐다.
 *  - 셈은 모두 내 기록에 있는 것 — 받은 날 · 받은 금액(돌려준 돈은 뺌) · 그 돈이 걸린 업무 · 업무를 시작하고 끝낸 날. 새로 적는 것 0 · 저장 0.
 *  - 무슨 일의 돈인지 모르면 나누지 않는다 — '여러 일을 묶은 돈' 으로 따로(짐작해서 한 일에 몰아주지 않는다).
 *  - '이어서 하신 일' 은 두 곳이 넘을 때만 · 아직 안 하신 곳은 '살펴볼 곳' 이지 맞는 곳이라는 뜻이 아니다.
 * 규칙 셈이다(AI 아님) · 내 화면에만.
 */
import { contractStageOf, type ClientOpsRecord, type FeeItem, type ServiceKey } from '../types/clientOps'
import { INCOME_CATEGORY_LABEL, type Income } from './finance/financeCore'
import { allServiceMetas, isServiceTouched, serviceFullName } from '../content/clientOpsCatalog'
import { josa } from '../lib/josa'
import { localDateOf, nowIso } from '../lib/appClock'
import { addDaysLocal } from './clientOpsNextAction'
import { workNameKey } from './contractWork'
import { refundsOf } from './feeRefund'
import { credentialsOf } from './grants/grantProfile'
import type { CertKey } from './grants/grantMatch'
import { monthlyName } from './monthlyFee'
import { pastDays, type Past } from './workPast'

export type WorkPeriod = 'this' | 'last' | 'recent' | 'all'
export const WORK_PERIODS: readonly WorkPeriod[] = ['recent', 'this', 'last', 'all']
export function workSpan(p: WorkPeriod, today: string): { from: string; to: string; label: string; say: string } {
  const y = Number(today.slice(0, 4))
  if (p === 'this') return { from: `${y}-01-01`, to: today, label: `${y}년`, say: `${y}년에` }
  if (p === 'last') return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, label: `${y - 1}년`, say: `${y - 1}년에` }
  if (p === 'recent') return { from: addDaysLocal(today, -364), to: today, label: '최근 1년', say: '1년 동안' }
  return { from: '', to: today, label: '모두', say: '지금까지' }
}

/** 오늘까지인 기간은 그달 끝까지 — 매출 화면의 '이번 달' 과 같은 셈(받은 날을 며칠 뒤로 적어 둔 돈까지) */
export const spanEnd = (to: string, today: string): string => (to === today ? `${today.slice(0, 7)}-${String(new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate()).padStart(2, '0')}` : to)

const DAY = /^\d{4}-\d{2}-\d{2}$/
const dayOf = (v: string | null | undefined): string => (!v ? '' : DAY.test(v) ? v : localDateOf(v))

/**
 * 돈 이름에서 '얼마째 · 얼마 · 언제 · 어떤 조건' 말을 떼면 남는 것이 일의 이름이다 — '벤처인증 2차 잔금(전액) 11월분' → '벤처인증'.
 * 남은 것이 돈을 부르는 말뿐이면('미수금 · 용역비 · 컨설팅비') 일의 이름이 아니다 — ''. '업종 추가' 의 추가 · 'ISO 9001' 의 숫자는 일의 이름이라 남긴다.
 */
const PAY_WORD: readonly RegExp[] = [
  /\((?=[^)]*(?:\d|절반|반반|나머지|추가|전액|일부|분할|분납|완납|선불|후불))[^)]*\)/g,
  /(?:20\d{2}년(?:도|분)?\s*)?\d{1,2}월(?:분|치)?(?=\s|$)|20\d{2}년(?:도|분)?(?=\s|$)/g,
  /\d+(?:\.\d+)?\s*(?:%|퍼센트|프로)/g,
  /\d[\d,.]*\s*(?:억|천만|백만|만)\s*원?|\d[\d,]*\s*원/g,
  /(?:^|\s)추가\s*(?=(?:착수|계약|선|중도|잔)금|(?:성공|성과)\s*보수|비용|대금|수수료|입금)/g,
  /(?:착수|계약|선|중도|잔|선급)금|(?:성공|성과)\s*보수|잔액|미수금|(?:^|\s)(?:\d+\s*(?:차|건|회차?)(?:분)?|나머지|비용|대금|수수료|입금|수금|결제|청구|완납|분납|전액|일부|절반)(?=\s|$)/g,
  /(?:^|\s)\d{1,2}(?=\s*$)/g,
]
const PAY_ONLY = /^(?:추가|기타|매출|돈|비용|대금|수수료|입금|자문|컨설팅|용역|용역비|용역비용|용역대금|컨설팅비|컨설팅비용|컨설팅료|서비스비|지급|계산서|세금계산서|총액|합계)$/
export function workOfLabel(label: string): string {
  let t = monthlyName(label)
  for (const re of PAY_WORD) t = t.replace(re, ' ')
  t = t.replace(/\s+/g, ' ').replace(/^[\s·,/—:-]+|[\s·,/—:-]+$/g, '').trim()
  return PAY_ONLY.test(t.replace(/\s/g, '')) ? '' : t
}

/** 이름 → 내 업무 항목(있으면). 끝의 '컨설팅' 은 같은 일로 */
function metaOf(name: string) {
  // '벤처확인 · 벤처기업인증 · 벤처기업확인서' 는 모두 벤처인증이다
  const k = (v: string) => workNameKey(v).replace(/컨설팅$/, '').replace(/^벤처(?:기업)?(?:확인|인증)?서?$/, '벤처인증')
  const find = (want: string) => (want ? allServiceMetas().find((m) => k(m.label) === want || k(m.shortLabel) === want) : undefined)
  return find(k(name)) ?? find(k(name.replace(/\s*(?:추가|비용|비|대행)$/, '')))
}

export const MIXED = '여러 일을 묶은 돈'
/** 통장 내역에서 적은 매출 — 이름이 보낸 사람이라 무슨 일의 돈인지 모른다 */
export const BANKED = '통장에서 적은 돈'
/** 무슨 일의 돈인지 모르는 줄 */
export const unknownWork = (name: string): boolean => name === MIXED || name === BANKED
/** 이 돈은 무슨 일의 돈인가 — 모르면 MIXED */
export function workOfFee(r: Pick<ClientOpsRecord, 'contract' | 'sales'>, f: Pick<FeeItem, 'id' | 'serviceKey' | 'label' | 'monthly' | 'conditionKind'>): string {
  if (f.serviceKey) return serviceFullName(f.serviceKey)
  const own = workOfLabel(f.label)
  if (own) return metaOf(own)?.label ?? own
  // 정책자금이 나오면 받기로 한 돈은 정책자금 일의 돈이다('성공보수')
  if (f.conditionKind === 'funding_executed') return serviceFullName('policyFund')
  // 이름이 '계약금' 뿐이면 그 계약에서 한 가지 일만 맡았을 때만
  const start = r.contract.start
  if (start && (start.fees.includes(f.id) || (!!f.monthly && start.monthly.includes(f.monthly)))) return start.works.length === 1 ? serviceFullName(start.works[0]) : MIXED
  const lines = (r.sales?.proposal?.lines ?? []).filter((l) => !l.opt && l.name.trim())
  return r.sales?.proposal?.status === '계약 완료' && !(r.sales.pastProposals ?? []).length && lines.length === 1 ? (metaOf(lines[0].name)?.label ?? lines[0].name.trim()) : MIXED
}

export interface WorkRow {
  name: string
  amount: number
  /** 받은 업체 — 많이 받은 차례 */
  clients: { id: string; name: string; amount: number }[]
  /** 앞서 끝낸 같은 일이 며칠 걸렸나(기간과 상관없이 내 기록 모두) */
  days: Past | null
}
export interface WorkLook {
  total: number
  /** 돈을 받은 업체 수(업체를 안 적은 매출은 빼고) */
  clients: number
  rows: WorkRow[]
  /** 때마다 받는 돈(자문료 · 기장료 · 해마다 조정료) */
  regular: number
  /** 가장 많이 받은 한 곳 — 세 곳이 넘고 그 한 곳이 열에 넷을 넘을 때만 */
  top: { id: string; name: string; amount: number } | null
}

export function workLook(records: readonly ClientOpsRecord[], incomes: readonly Income[], from: string, to: string): WorkLook {
  const inSpan = (d: string) => DAY.test(d) && (!from || d >= from) && d <= to
  const rows = new Map<string, { name: string; amount: number; by: Map<string, number> }>()
  const names = new Map(records.map((r) => [r.id, r.companyName.trim() || '이름 없는 업체']))
  const clients = new Map<string, number>()
  let total = 0
  let regular = 0
  const put = (work: string, clientId: string, amount: number, every: boolean) => {
    const k = workNameKey(work)
    const row = rows.get(k) ?? { name: work, amount: 0, by: new Map<string, number>() }
    row.amount += amount
    if (names.has(clientId)) {
      row.by.set(clientId, (row.by.get(clientId) ?? 0) + amount)
      clients.set(clientId, (clients.get(clientId) ?? 0) + amount)
    }
    rows.set(k, row)
    total += amount
    if (every) regular += amount
  }
  for (const r of records)
    for (const f of r.fees) {
      if (!f.receivedAt || !f.amount) continue
      const work = workOfFee(r, f)
      if (inSpan(f.receivedAt)) put(work, r.id, f.amount, !!f.monthly)
      for (const x of refundsOf(f)) if (inSpan(x.on)) put(work, r.id, -x.amount, !!f.monthly)
    }
  for (const i of incomes) if (i.received && i.amount > 0 && inSpan(i.date)) {
    const own = workOfLabel(i.name)
    const known = own ? metaOf(own)?.label : undefined
    const bank = i.category === 'consulting' || i.category === 'etc' ? BANKED : INCOME_CATEGORY_LABEL[i.category]
    put(known ?? (/^통장 내역/.test(i.memo ?? '') ? bank : own || MIXED), i.clientId, i.amount, false)
  }
  const list = [...rows.values()]
    .filter((x) => x.amount !== 0)
    .map((x) => ({ name: x.name, amount: x.amount, clients: [...x.by].filter(([, n]) => n !== 0).map(([id, n]) => ({ id, name: names.get(id) as string, amount: n })).sort((a, b) => b.amount - a.amount), days: unknownWork(x.name) ? null : pastDays(records, x.name) }))
    // 일을 모르는 돈은 많아도 맨 아래 — 알려 주는 것이 없다
    .sort((a, b) => Number(unknownWork(a.name)) - Number(unknownWork(b.name)) || b.amount - a.amount || a.name.localeCompare(b.name))
  // 받았다가 모두 돌려준 곳은 세지 않는다
  for (const [id, n] of clients) if (n === 0) clients.delete(id)
  const big = [...clients].sort((a, b) => b[1] - a[1])[0]
  return { total, clients: clients.size, rows: list, regular, top: big && clients.size >= 3 && total > 0 && big[1] / total >= 0.4 ? { id: big[0], name: names.get(big[0]) as string, amount: big[1] } : null }
}

/* ------------------------------------------------------------------ */
/* 이어서 하신 일                                                        */
/* ------------------------------------------------------------------ */
export interface NextWork {
  a: ServiceKey
  b: ServiceKey
  /** a 를 마친 업체 수 */
  did: number
  /** 그 뒤에 b 를 시작한 업체 수 */
  then: number
  /** a 는 마쳤고 b 는 한 적이 없는 업체 — 최근에 마친 차례 */
  open: { id: string; name: string; on: string }[]
}
const MIN_THEN = 2
/** 마친 지 한 해가 넘어 시작한 일은 이어서 한 일로 세지 않는다 */
const NEXT_WITHIN = 365
const gapDays = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
/** 이미 갖고 있는 인증이면 그 일은 여쭤볼 일이 아니다 */
const HELD: readonly [RegExp, CertKey][] = [
  [/벤처/, 'venture'],
  [/이노비즈/, 'innobiz'],
  [/메인비즈/, 'mainbiz'],
  [/연구소/, 'lab'],
  [/여성\s*기업/, 'women'],
]
function heldAlready(r: ClientOpsRecord, key: ServiceKey, today: string): boolean {
  const hit = HELD.find(([re]) => re.test(serviceFullName(key)))
  return !!hit && credentialsOf(r, today).certs.includes(hit[1])
}

/** 한 가지를 마친 고객이 이어서 하신 일 — 많이 이어진 차례. 지금 항목에 없는 일(내린 일)은 빼고 */
export function nextWorks(records: readonly ClientOpsRecord[], today = localDateOf(nowIso())): NextWork[] {
  const live = new Set(allServiceMetas().map((m) => m.key))
  const did = new Map<ServiceKey, { r: ClientOpsRecord; on: string }[]>()
  for (const r of records)
    for (const [k, s] of Object.entries(r.services ?? {}) as [ServiceKey, ClientOpsRecord['services'][ServiceKey]][]) {
      const on = s?.status === 'done' ? dayOf(s.completedAt) : ''
      if (on && live.has(k)) did.set(k, [...(did.get(k) ?? []), { r, on }])
    }
  const out: NextWork[] = []
  for (const [a, list] of did) {
    const thenBy = new Map<ServiceKey, number>()
    for (const { r, on } of list)
      for (const [k, s] of Object.entries(r.services ?? {}) as [ServiceKey, ClientOpsRecord['services'][ServiceKey]][]) {
        const began = k !== a && live.has(k) && s && (s.status === 'done' || s.status === 'in_progress' || s.status === 'waiting_client') ? dayOf(s.startedAt) : ''
        // 한 계약에서 같이 맡은 두 일은 이어서 하신 것이 아니다
        const together = [a, k].every((x) => r.contract.start?.works.includes(x))
        if (began && began > on && gapDays(on, began) <= NEXT_WITHIN && !together) thenBy.set(k, (thenBy.get(k) ?? 0) + 1)
      }
    for (const [b, then] of thenBy) {
      if (then < MIN_THEN) continue
      const open = list
        .filter(({ r }) => !r.archivedAt && r.sales?.stage !== 'lost' && r.sales?.stage !== 'hold' && contractStageOf(r.status) !== 'pre' && !isServiceTouched(r.services[b]) && r.services[b]?.status !== 'not_applicable' && !heldAlready(r, b, today))
        .sort((x, y) => y.on.localeCompare(x.on))
        .map(({ r, on }) => ({ id: r.id, name: r.companyName.trim() || '이름 없는 업체', on }))
      out.push({ a, b, did: list.length, then, open })
    }
  }
  return out.sort((x, y) => y.then - x.then || y.then / y.did - x.then / x.did || y.open.length - x.open.length)
}
/** '정책자금을 마친 6곳 가운데 3곳' 의 이름 */
export const nextWorkName = (k: ServiceKey): string => serviceFullName(k)

/** 이 업체에 이어서 여쭤볼 일 — 앞서 마친 일 다음에 다른 고객이 많이 하신 것(같은 일은 한 번만 · 둘까지) */
export function nextFor(record: Pick<ClientOpsRecord, 'id'>, records: readonly ClientOpsRecord[], max = 2): { name: string; why: string }[] {
  const out = new Map<ServiceKey, { name: string; why: string }>()
  for (const x of nextWorks(records)) {
    if (!x.open.some((c) => c.id === record.id) || out.has(x.b)) continue
    out.set(x.b, { name: nextWorkName(x.b), why: `${josa(nextWorkName(x.a), '을/를')} 마친 고객 ${x.did}곳 가운데 ${x.then}곳이 이어서 하셨어요` })
    if (out.size >= max) break
  }
  return [...out.values()]
}
