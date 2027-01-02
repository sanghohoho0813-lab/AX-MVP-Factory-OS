/**
 * D-1019 매달 받는 돈 — 자문료 · 기장료 · 관리 수수료처럼 계약 동안 달마다 들어오는 돈.
 *
 * 예전에는 받을 돈을 한 줄씩만 적을 수 있어, 1년 자문 계약이면 같은 줄을 열두 번 적거나 메모에 두었다(그래서 매출 예상 · 미수금 · 오늘 화면에 안 나왔다).
 *
 *  - 달마다 수금 항목 한 줄이다(새 표 · 새 원장 0). 그래서 매출 · 비용 · 미수금 · 말로 입금 확인이 있던 그대로 읽는다. 같은 묶음은 `FeeItem.monthly` 가 같다.
 *  - 아직 안 온 달은 '못 받은 돈' 이 아니다(feeStatus.isLaterMonth).
 *  - 받는 날 · 금액 · 언제까지는 사람이 고른다 — 지어내지 않는다. 계약이 끝나는 날을 알면 그날까지, 모르면 고른 달 수만큼.
 *  - D-1122 석 달 · 반년 · 한 해에 한 번 받는 돈도 같은 길이다 — 간격은 묶음 열쇠에 적힌다(`m3_ · m6_ · m12_` — 새 칸 0). 줄 이름은 '1~3월분 · 2027년분'.
 *  - 받은 달은 어떤 일로도 고치거나 지우지 않는다(금액 바꾸기 · 그만 받기는 아직 안 받은 달만).
 * 순수 함수 — 외부 호출 0 · AI 0.
 */
import { EVERY_WORD, TERM_TAIL, everyOf, termLag, type Every, type TermSide } from './feeEvery'
import { bareFeeLabel, familyAmount, feeFamily, lostRest } from './feeParts'
import { contractStageOf, type ClientOpsRecord, type FeeItem } from '../types/clientOps'
import { localDateOf, nowIso, todayLocalDate } from '../lib/appClock'
import { withActivity } from './clientOpsActivity'
import { withStartFees } from './contractStart'
import { addDay, contractEnd, endAfterYears, termStart } from './contractRenewal'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const YM = /^\d{4}-\d{2}$/
/** 말일 — 31 로 적으면 짧은 달은 그 달 끝 날 */
export const LAST_DAY = 31
/** 계약 끝나는 날을 모를 때 한 번에 넣는 달 수 */
export const DEFAULT_MONTHS = 12
/** 한 번에 넣는 가장 많은 달 수(잘못 고른 해가 몇백 줄을 만들지 않게) */
export const MAX_MONTHS = 36
/** 마지막 달이 이만큼 안에 오면 이어 받을지 묻는다 */
export const MONTHLY_ENDING_DAYS = 30
/** 마지막 달이 이만큼 지나면 더 묻지 않는다 */
export const MONTHLY_ENDED_DAYS = 60

/** 계약 끝나는 날을 모를 때 한 번에 넣는 횟수 — 한 해에 한 번이면 세 번(다음 해에 잊지 않게) */
export const defaultCount = (every: Every): number => ({ 1: DEFAULT_MONTHS, 3: 4, 6: 4, 12: 3 })[every]
/** 한 번에 넣는 가장 많은 횟수 */
export const maxCount = (every: Every): number => ({ 1: MAX_MONTHS, 3: 20, 6: 10, 12: 5 })[every]

const pad = (n: number) => String(n).padStart(2, '0')
export const ymOfDay = (d: string) => d.slice(0, 7)

export function addYm(ym: string, n: number): string {
  const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`
}

/** 그 달의 받는 날 — 31일(말일)은 그 달 끝 날 */
export function dueIn(ym: string, day: number): string {
  const last = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate()
  return `${ym}-${pad(Math.min(Math.max(1, Math.round(day)), last))}`
}

export const dayWord = (day: number) => (day >= LAST_DAY ? '말일' : `${day}일`)

export interface MonthlyDraft {
  /** 이 묶음의 열쇠 — 창을 열 때 한 번 정한다(두 번 눌러도 · 답을 못 받고 다시 눌러도 한 벌) */
  id: string
  /** '자문료' */
  name: string
  /** 한 달 금액(원) */
  amount: number
  /** 받는 날 1~31(31 = 말일) */
  day: number
  /** 처음 받는 달 YYYY-MM */
  first: string
  /** 몇 번 */
  count: number
  /** 지난달 치를 받나 — 1월 25일에 12월분 · 'here' 는 받는 달까지의 석 달 · 반년 치(3월 31일에 1~3월분) */
  prev?: TermSide
}

export function newMonthlyId(every: Every = 1): string {
  return `m${every > 1 ? every : ''}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

/** 오늘 이후 첫 받는 달 — 이번 달 받는 날이 지났으면 다음 달 */
export function nextFirst(today: string, day: number): string {
  const ym = ymOfDay(today)
  return dueIn(ym, day) >= today ? ym : addYm(ym, 1)
}

/**
 * 계약이 끝난 뒤 처음 받는 달(YYYY-MM) — 그 앞달까지가 이 계약의 돈이다.
 * 지난달 치를 받으면 마지막 달 치가 그다음 달에 온다. 달 초에 끝나는 계약(3/2 ~ 3/1)의 끝 달은 거의 다음 계약의 달이라 세지 않는다(한 해 열두 번).
 */
export function ymAfter(day: number, endsAt: string, prev: TermSide = false): string {
  const ym = ymOfDay(endsAt)
  if (prev === 'here') return addYm(ym, Number(endsAt.slice(8, 10)) >= 15 ? 1 : 0)
  if (prev) return addYm(ym, Number(endsAt.slice(8, 10)) >= 15 ? 2 : 1)
  return dueIn(ym, day) > endsAt ? ym : addYm(ym, 1)
}

/**
 * 해마다 '지난해 치' 를 받는 묶음(조정료 — 2027년분을 2028년 3월에) — 계약이 끝난 뒤에 오는 마지막 해의 것도 이 계약의 돈이다.
 * 계약이 맡은 해는 반년 넘게 걸친 첫 해부터 계약 햇수만큼. 그보다 앞 해의 것부터 받기 시작한 묶음(began)은 달력대로 센다.
 */
function yearsOwnStop(endsAt: string, prev: TermSide, every: Every, startsAt: string, began: string): string {
  if (every !== 12 || prev !== true || !DAY.test(startsAt) || !YM.test(began) || startsAt >= endsAt) return ''
  const years = Math.max(1, Math.round(daysBetween(startsAt, endsAt) / 365.25))
  const left = 12 - (Number(startsAt.slice(5, 7)) - 1) - (Number(startsAt.slice(8, 10)) >= 15 ? 1 : 0)
  const from = Number(startsAt.slice(0, 4)) + (left >= 6 ? 0 : 1)
  if (Number(began.slice(0, 4)) - 1 < from) return ''
  return `${from + years + 1}-01`
}

/** 이 묶음에서 계약이 끝난 뒤 처음 받는 달 — ymAfter 에 '지난해 치' 만 더 본다 */
function stopYm(day: number, endsAt: string, prev: TermSide, every: Every, startsAt = '', began = ''): string {
  const [a, b] = [ymAfter(day, endsAt, prev), yearsOwnStop(endsAt, prev, every, startsAt, began)]
  const stop = b > a ? b : a
  // 이 계약 안에서 받기 시작했으면 계약 햇수만큼 — 1년 계약에 조정료가 두 번 들어가지 않게
  const most = every === 12 && prev === true && DAY.test(startsAt) && began >= ymOfDay(startsAt) ? addYm(began, 12 * Math.max(1, Math.round(daysBetween(startsAt, endsAt) / 365.25))) : ''
  return most && most < stop ? most : stop
}

/** 계약이 끝나는 날까지 몇 번 받나. 끝나는 날을 모르거나 이미 지났으면 0. startsAt(계약 시작일) · began(처음 받은 달)은 '지난해 치' 를 셀 때만 쓴다 */
export function countUntil(first: string, day: number, endsAt: string, prev: TermSide = false, every: Every = 1, startsAt = '', began = first): number {
  if (!YM.test(first) || !DAY.test(endsAt)) return 0
  const stop = stopYm(day, endsAt, prev, every, startsAt, began)
  let n = 0
  while (n < maxCount(every) && addYm(first, n * every) < stop) n += 1
  return n
}

export function monthlyDues(d: Pick<MonthlyDraft, 'first' | 'day' | 'count'> & { id?: string }): string[] {
  const every = everyOf(d.id)
  const n = Math.min(Math.max(0, Math.round(d.count)), maxCount(every))
  return YM.test(d.first) ? Array.from({ length: n }, (_, i) => dueIn(addYm(d.first, i * every), d.day)) : []
}

/** 몇 월 줄인가 — 받을 날을 며칠 옮겨도 그 줄은 그 달 것이다(줄 이름에 넣을 때의 달이 있다) */
export function monthOf(f: Pick<FeeItem, 'id' | 'dueDate'>): string {
  const m = /_(\d{4})(0[1-9]|1[0-2])$/.exec(f.id)
  return m ? `${m[1]}-${m[2]}` : ymOfDay(f.dueDate)
}

/** '자문료 1월분' · '조정료 2027년분' → '자문료' · '조정료' */
export const monthlyName = (label: string): string => label.replace(TERM_TAIL, '').trim()
export function monthlyLabel(name: string, due: string, prev: TermSide = false, every: Every = 1): string {
  const from = addYm(ymOfDay(due), -termLag(prev, every))
  const m = (ym: string) => Number(ym.slice(5, 7))
  return `${name} ${every === 12 ? `${from.slice(0, 4)}년분` : every === 1 ? `${m(from)}월분` : `${m(from)}~${m(addYm(from, every - 1))}월분`}`
}

const cleanName = (name: string) => monthlyName(name.replace(/\s+/g, ' ').trim()).slice(0, 30).trim() || '자문료'

/** 계약 금액 칸을 받을 돈 합계에 맞춘다 — 더해서 넘치면 합계로, 뺐는데 앞서 딱 맞았으면 뺀 만큼. 적은 적 없거나 어긋나 있던 값은 건드리지 않는다 */
export function withCash(before: ClientOpsRecord, after: ClientOpsRecord): ClientOpsRecord {
  const cash = before.contract.cashAmount
  if (cash === null || cash <= 0) return after
  const sum = (r: ClientOpsRecord) => r.fees.reduce((s, f) => s + (f.amount ?? 0), 0)
  const was = sum(before)
  const now = sum(after)
  const next = now > was ? Math.max(cash, now) : cash === was ? now : cash
  return next === cash ? after : { ...after, contract: { ...after.contract, cashAmount: next } }
}

const wonText = (n: number) => `${n.toLocaleString('ko-KR')}원`
const mdText = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 영업자 몫 — 앞 달과 같은 비율로(금액이 바뀌면 같이) */
const agentShare = (from: Pick<FeeItem, 'amount' | 'agentFee'>, amount: number): number | null => (from.amount && from.agentFee && from.agentFee > 0 ? Math.round((from.agentFee * amount) / from.amount) : null)

function rowsOf(d: MonthlyDraft, dues: readonly string[], at: string = nowIso()): FeeItem[] {
  const name = cleanName(d.name)
  return dues.map((due) => ({
    // 묶음 열쇠 + 달 — 같은 저장이 두 번 가도 같은 줄이다
    id: `fee_${d.id}_${due.slice(0, 4)}${due.slice(5, 7)}`,
    serviceKey: null,
    kind: 'interim' as const,
    label: monthlyLabel(name, due, d.prev, everyOf(d.id)),
    amount: Math.round(d.amount),
    agentFee: null,
    agentName: '',
    agentPaidAt: null,
    dueDate: due,
    receivedAt: null,
    note: `${EVERY_WORD[everyOf(d.id)]} 받는 돈`,
    monthly: d.id,
    addedAt: at,
  }))
}

/** 매달 받는 돈 넣기 — 달마다 한 줄. 이미 넣은 묶음이면(두 번 누름) 기록 그대로 */
export function withMonthly(record: ClientOpsRecord, d: MonthlyDraft, at?: string): ClientOpsRecord {
  if (!(d.amount > 0) || !d.id || record.fees.some((f) => f.monthly === d.id)) return record
  const rows = rowsOf(d, monthlyDues(d), at)
  if (!rows.length) return record
  const next = withStartFees(withCash(record, { ...record, fees: [...record.fees, ...rows] }), at ? localDateOf(at) : todayLocalDate(), { monthly: [d.id] })
  return withActivity(next, 'fee_added', `${EVERY_WORD[everyOf(d.id)]} 받는 돈 — ${cleanName(d.name)} ${everyOf(d.id) === 1 ? '월' : '한 번에'} ${wonText(d.amount)} · ${everyOf(d.id) === 1 ? `매달 ${dayWord(d.day)}` : `받는 달 ${dayWord(d.day)}`} · ${mdText(rows[0].dueDate)}부터 ${rows.length}번`, null, at)
}

export interface MonthlySeries {
  id: string
  /** 몇 달에 한 번 받나 */
  every: Every
  name: string
  /** 앞으로 받을 달의 금액(다 받았으면 마지막 달 금액) */
  amount: number
  day: number
  prev: TermSide
  fees: FeeItem[]
  got: number
  /** 받을 날이 됐거나 지났는데 아직 안 받은 달(오래된 것부터) */
  due: FeeItem[]
  /** 다음에 받을 달(오늘보다 뒤) */
  next: FeeItem | null
  /** 마지막 달 받는 날 */
  last: string
  /** 마지막 달(YYYY-MM) — 이어 넣기는 그다음 달부터 */
  lastYm: string
  /** 마지막 달의 영업자 · 수수료 — 이어 넣는 달에도 같이('' · 0 = 없음) */
  agentName: string
  agentFee: number
  /** 마지막 달 금액 — 이어 넣을 때(중간에 올렸으면 올린 금액으로) */
  lastAmount: number
}

/** 이 업체의 매달 받는 돈 — 묶음마다 하나 */
export function monthlySeries(record: Pick<ClientOpsRecord, 'fees'>, today: string): MonthlySeries[] {
  const by = new Map<string, FeeItem[]>()
  // D-1039 일부만 받은 달은 나누기 전 금액 · 이름으로 읽는다 — 이어 받기 · 다음 해가 '일부 받은 금액' 으로 되지 않게
  const whole = (f: FeeItem): FeeItem => {
    const family = feeFamily(record.fees, f.id)
    return family.length < 2 ? f : { ...f, label: bareFeeLabel(f.label), amount: familyAmount(family), agentFee: family.some((x) => x.agentFee !== null) ? family.reduce((n, x) => n + (x.agentFee ?? 0), 0) : null }
  }
  for (const f of record.fees) if (f.monthly) by.set(f.monthly, [...(by.get(f.monthly) ?? []), f])
  return [...by.entries()].map(([id, list]) => {
    const fees = [...list].sort((a, b) => monthOf(a).localeCompare(monthOf(b)) || a.dueDate.localeCompare(b.dueDate))
    const open = fees.filter((f) => !f.receivedAt)
    const dated = fees.filter((f) => DAY.test(f.dueDate))
    const end = dated.length ? whole(dated[dated.length - 1]) : undefined
    // 일부만 받고 나머지 줄을 지운 달(깎아 준 달)의 금액으로 이어 받지 않는다 — 온전한 가장 최근 달로
    const sound = fees.filter((f) => !lostRest(feeFamily(record.fees, f.id)))
    const full0 = sound.filter((f) => DAY.test(f.dueDate))
    const money = full0.length ? whole(full0[full0.length - 1]) : end
    const sample = whole(open.find((f) => f.dueDate >= today) ?? open[open.length - 1] ?? sound[sound.length - 1] ?? fees[fees.length - 1])
    // 받는 날 — 말일 묶음은 2월 28일 · 4월 30일이 섞인다. 모두 그 달 끝 날이면 말일
    // 한 달만 옮긴 날에 끌려가지 않게 가장 많이 나온 날로(같으면 앞달 · 30일은 2월에 28일이 되니 짧은 달은 빼고 본다)
    const full = dated.filter((f) => ymOfDay(f.dueDate) === monthOf(f) && dueIn(monthOf(f), LAST_DAY) !== f.dueDate)
    const days = (full.length ? full : dated).map((f) => Number(f.dueDate.slice(8, 10)))
    const day = days.reduce((best, d) => (days.filter((x) => x === d).length > days.filter((x) => x === best).length ? d : best), days[0] ?? 0)
    const allEnd = dated.length > 0 && dated.every((f) => dueIn(ymOfDay(f.dueDate), LAST_DAY) === f.dueDate)
    const every = everyOf(id)
    const label = sample?.label ?? ''
    // 줄 이름의 때가 받는 달보다 앞이면 지난 치를 받는 묶음이다
    const told = every === 12 ? /(20\d{2})년\s*분$/.exec(label)?.[1] : /(\d{1,2})(?:~\d{1,2})?월\s*분$/.exec(label)?.[1]
    const here = sample ? monthOf(sample).slice(...(every === 12 ? ([0, 4] as const) : ([5, 7] as const))) : ''
    return {
      id,
      every,
      name: monthlyName(sample?.label ?? '') || '매달 받는 돈',
      amount: sample?.amount ?? 0,
      day: allEnd ? LAST_DAY : day,
      prev: !told || !DAY.test(sample.dueDate) || Number(told) === Number(here) ? false : (every === 3 || every === 6) && (Number(here) - Number(told) + 12) % 12 === every - 1 ? 'here' : true,
      fees,
      got: fees.length - open.length,
      due: open.filter((f) => DAY.test(f.dueDate) && f.dueDate <= today),
      next: open.find((f) => f.dueDate > today) ?? null,
      last: end?.dueDate ?? '',
      lastYm: end ? monthOf(end) : '',
      agentName: money?.agentName ?? '',
      agentFee: money?.agentFee ?? 0,
      lastAmount: money?.amount ?? sample?.amount ?? 0,
    }
  })
}

/**
 * 물어보거나 보여 줄 받을 돈 — 매달 받는 돈은 받을 날이 된 달만, 그런 달이 없으면 다음 달 하나.
 * (열두 달을 모두 늘어놓으면 '자문료 받았어' 가 어느 달인지 고르라고 되묻고, 목록은 같은 줄로 가득 찬다.)
 */
export function askableFees(record: Pick<ClientOpsRecord, 'fees'>, today: string): FeeItem[] {
  const pick = new Set(monthlySeries(record, today).flatMap((s) => (s.due.length ? s.due : s.next ? [s.next] : [])).map((f) => f.id))
  return record.fees.filter((f) => !f.receivedAt && (!f.monthly || pick.has(f.id)))
}

/**
 * 이어 넣기 — 마지막 달 다음 달부터 같은 이름 · 금액 · 받는 날로. 이미 있는 달은 건너뛴다.
 * to.first · to.amount 를 주면 그 달부터 그 금액으로(재계약 — 그만 받았던 달은 메우지 않는다 · 영업자 몫은 같은 비율로).
 */
export function withMonthlyMore(record: ClientOpsRecord, id: string, count: number, today: string, at?: string, to: { first?: string; amount?: number } = {}): ClientOpsRecord {
  const s = monthlySeries(record, today).find((x) => x.id === id)
  if (!s || !s.last || !(s.lastAmount > 0)) return record
  const amount = Math.round(to.amount ?? s.lastAmount)
  const d: MonthlyDraft = { id, name: s.name, amount, day: s.day, first: to.first ?? addYm(s.lastYm, s.every), count, prev: s.prev }
  const agentFee = s.agentFee > 0 ? (agentShare({ amount: s.lastAmount, agentFee: s.agentFee }, amount) ?? s.agentFee) : 0
  const have = new Set(record.fees.map((f) => f.id))
  const rows = rowsOf(d, monthlyDues(d), at)
    .filter((f) => !have.has(f.id))
    .map((f) => (agentFee > 0 ? { ...f, agentName: s.agentName, agentFee } : f))
  if (!rows.length) return record
  const next = withCash(record, { ...record, fees: [...record.fees, ...rows] })
  return withActivity(next, 'fee_added', `${EVERY_WORD[s.every]} 받는 돈 이어 넣기 — ${s.name} ${s.every === 1 ? '월' : '한 번에'} ${wonText(amount)} · ${mdText(rows[0].dueDate)}부터 ${rows.length}번`, null, at)
}

/** 이 달부터 금액 바꾸기 — 아직 안 받은 달만(받은 달은 그대로 · 일부만 받은 달의 나머지도 약속한 금액 그대로) */
export function withMonthlyAmount(record: ClientOpsRecord, id: string, fromYm: string, amount: number, at?: string): ClientOpsRecord {
  if (!(amount > 0) || !YM.test(fromYm)) return record
  const hit = (f: FeeItem) => f.monthly === id && !f.receivedAt && monthOf(f) >= fromYm && feeFamily(record.fees, f.id).length < 2 && f.amount !== Math.round(amount)
  const rows = record.fees.filter(hit)
  if (!rows.length) return record
  const after: ClientOpsRecord = { ...record, fees: record.fees.map((f) => (hit(f) ? { ...f, amount: Math.round(amount), agentFee: f.agentPaidAt ? f.agentFee : (agentShare(f, Math.round(amount)) ?? f.agentFee) } : f)) }
  return withActivity(withCash(record, after), 'fee_added', `${EVERY_WORD[everyOf(id)]} 받는 돈 금액 — ${monthlyName(rows[0].label)} ${Number(fromYm.slice(5, 7))}월부터 ${everyOf(id) === 1 ? '월' : '한 번에'} ${wonText(Math.round(amount))}(${rows.length}번)`, null, at)
}

/** D-1051 이 달부터 받는 날 바꾸기 — 아직 안 받은 그 달부터의 줄만(예전에는 그만 받기 → 새로 넣기뿐이었다). 일부만 받은 달의 나머지는 약속한 날 그대로 둔다 */
export function withMonthlyDay(record: ClientOpsRecord, id: string, fromYm: string, day: number, at?: string): ClientOpsRecord {
  if (!YM.test(fromYm) || !(day >= 1 && day <= LAST_DAY)) return record
  const hit = (f: FeeItem) => f.monthly === id && !f.receivedAt && monthOf(f) >= fromYm && feeFamily(record.fees, f.id).length < 2 && dueIn(monthOf(f), day) !== f.dueDate
  const rows = record.fees.filter(hit)
  if (!rows.length) return record
  const after: ClientOpsRecord = { ...record, fees: record.fees.map((f) => (hit(f) ? { ...f, dueDate: dueIn(monthOf(f), day) } : f)) }
  return withActivity(after, 'fee_added', `${EVERY_WORD[everyOf(id)]} 받는 돈 받는 날 — ${monthlyName(rows[0].label)} ${Number(fromYm.slice(5, 7))}월부터 ${everyOf(id) === 1 ? '매달' : '받는 달'} ${dayWord(day)}(${rows.length}번)`, null, at)
}

/** 이 달부터 그만 받기 — 아직 안 받은 그 달부터의 줄을 뺀다(그 앞의 못 받은 달은 남는다) */
export function withoutMonthlyFrom(record: ClientOpsRecord, id: string, fromYm: string, at?: string): ClientOpsRecord {
  if (!YM.test(fromYm)) return record
  const hit = (f: FeeItem) => f.monthly === id && !f.receivedAt && monthOf(f) >= fromYm
  const rows = record.fees.filter(hit)
  if (!rows.length) return record
  const after: ClientOpsRecord = { ...record, fees: record.fees.filter((f) => !hit(f)) }
  const sum = rows.reduce((s, f) => s + (f.amount ?? 0), 0)
  return withActivity(withCash(record, after), 'fee_added', `${EVERY_WORD[everyOf(id)]} 받는 돈 그만 받기 — ${monthlyName(rows[0].label)} ${Number(fromYm.slice(5, 7))}월부터 ${rows.length}번 · ${wonText(sum)} 뺌`, null, at)
}

/** 방금 넣은 묶음 되돌리기 — 아직 안 받은 줄 · 그때 적은 활동 한 줄을 빼고, 그 뒤 고치지 않았으면 계약 금액도 넣기 전으로 */
export function undoMonthly(latest: ClientOpsRecord, before: ClientOpsRecord, after: ClientOpsRecord, id: string): ClientOpsRecord {
  const had = new Set(before.activity.map((a) => a.id))
  const mine = new Set(after.activity.filter((a) => !had.has(a.id)).map((a) => a.id))
  const fees = latest.fees.filter((f) => f.monthly !== id || !!f.receivedAt)
  const all = !fees.some((f) => f.monthly === id)
  const cash = all && latest.contract.cashAmount === after.contract.cashAmount ? before.contract.cashAmount : latest.contract.cashAmount
  return { ...latest, fees, activity: all ? latest.activity.filter((a) => !mine.has(a.id)) : latest.activity, contract: { ...latest.contract, cashAmount: cash } }
}

/** 마지막으로 받은 지 이만큼 지나면 끝난 묶음 — 석 달 · 한 해에 한 번 받는 돈은 다음 때까지 더 기다린다 */
const endedDays = (every: Every): number => MONTHLY_ENDED_DAYS + (every - 1) * 31
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

/**
 * 마지막 달이 다가온(지난) 묶음 — 계약 중이고 계약이 그 뒤로도 이어지거나 끝나는 날을 모를 때만 '이어 받을지' 묻는다.
 * 계약이 같이 끝나면 재계약 줄이 묻는다(renewalMonthly).
 */
export function monthlyEnding(record: ClientOpsRecord, today: string): MonthlySeries[] {
  if (record.archivedAt || contractStageOf(record.status) !== 'signed') return []
  const end = contractEnd(record.contract)
  return monthlySeries(record, today).filter((s) => {
    if (!s.last || !(s.amount > 0)) return false
    const left = daysBetween(today, s.last)
    if (left > MONTHLY_ENDING_DAYS || left < -endedDays(s.every)) return false
    return !end || moreCount(s, end, termStart(record.contract)) > 0
  })
}

/** 이 묶음을 계약이 끝나는 날까지 이으면 몇 번 더 — 끝나는 날을 모르면 1년 치 */
export function moreCount(s: Pick<MonthlySeries, 'lastYm' | 'day' | 'prev' | 'every'> & { fees?: readonly FeeItem[] }, endsAt: string, startsAt = ''): number {
  if (!s.lastYm) return 0
  return endsAt ? countUntil(addYm(s.lastYm, s.every), s.day, endsAt, s.prev, s.every, startsAt, s.fees?.[0] ? monthOf(s.fees[0]) : '') : defaultCount(s.every)
}

/** 그 줄이 덮는 달 [처음, 끝] — '1~3월분' 은 1월 ~ 3월. 지난 치를 받는 묶음은 줄 이름의 때로 안다. 모르면 ['', ''] */
export function termMonths(f: Pick<FeeItem, 'id' | 'dueDate' | 'label' | 'monthly'>): [string, string] {
  const every = everyOf(f.monthly)
  const due = monthOf(f)
  if (!YM.test(due)) return ['', '']
  const year = every === 12 ? /(20\d{2})년\s*분/.exec(f.label)?.[1] : undefined
  // 이름에 '9월 결산' 이 들어 있어도 끝의 'N월분' 만 때로 읽는다
  const month = every === 12 ? 0 : Number([...f.label.matchAll(/(?:^|\D)(1[0-2]|0?[1-9])(?:~\d{1,2})?월\s*분/g)].pop()?.[1] ?? 0)
  const gap = year ? (Number(year) - Number(due.slice(0, 4))) * 12 : month ? ((month - Number(due.slice(5, 7)) + 18) % 12) - 6 : 0
  const from = addYm(due, gap)
  return [from, addYm(from, every - 1)]
}

/** 좁은 창에 보일 줄 — 한 번 받는 돈은 모두 · 매달 받는 돈은 받을 날이 된 달 · 다음 달 하나 · 가장 최근에 받은 달 하나 */
export function shortFees(record: Pick<ClientOpsRecord, 'fees'>, today: string): FeeItem[] {
  const keep = new Set(monthlySeries(record, today).flatMap((s) => [...s.due, ...(s.next ? [s.next] : []), ...s.fees.filter((f) => f.receivedAt).slice(-1)].map((f) => f.id)))
  return record.fees.filter((f) => !f.monthly || keep.has(f.id))
}

export interface RenewalMonthly {
  series: MonthlySeries
  /** 새로 넣을 달 수 — 0 이면 새 계약 끝까지 이미 들어 있다 */
  count: number
  /** 새로 넣기 시작하는 달(YYYY-MM) */
  first: string
  /** 새 계약의 첫 달 — 새 금액은 이 달부터(미리 넣어 둔 달도) */
  from: string
  /** 미리 넣어 둔 새 계약의 달 가운데 아직 안 받은 것 */
  ahead: number
  /** 앞 계약이 끝나기 전에 그만 받기로 한 묶음 — 저절로 잇지 않고 묻는다 */
  stopped: boolean
}

/**
 * 재계약하면 이어 받을 묶음 — 마지막 달을 받은 지 오래된 것은 빼고.
 * 새 계약의 첫 달은 '한 해에 열두 번' 으로 센다: 계약 첫 달부터 받기 시작했으면 열두 번 뒤가 새 계약의 첫 달이다
 * (받는 날 · 지난달 치 · 달 초에 끝나는 계약 때문에 달력으로만 세면 한 달씩 어긋난다). 기간이 딱 몇 년이 아니면 달력으로 센다.
 */
export function renewalMonthly(record: Pick<ClientOpsRecord, 'fees' | 'contract'>, newEnd: string, today: string): RenewalMonthly[] {
  const end = contractEnd(record.contract)
  if (!DAY.test(newEnd) || !end || newEnd <= end) return []
  const start = termStart(record.contract)
  const years = (from: string, to: string): number => [1, 2, 3, 4, 5].find((n) => endAfterYears(from, n) === to) ?? 0
  const oldYears = start ? years(start, end) : 0
  const newYears = years(addDay(end, 1), newEnd)
  return monthlySeries(record, today)
    .filter((s) => s.last && s.lastAmount > 0 && daysBetween(s.last, today) <= endedDays(s.every))
    .map((series) => {
      const { day, prev, every } = series
      const began = monthOf(series.fees[0])
      let from = stopYm(day, end, prev, every, start, began)
      if (oldYears) {
        // 이 기간에 처음 받은 달 — 이 계약에서 시작한 묶음이면 그 첫 달, 앞 계약부터 이어 온 묶음이면 달력으로
        const due = ymAfter(day, addDay(start, -1), prev)
        const first = began >= ymOfDay(start) ? began : due
        // 열두 번을 다 넣어 둔 묶음만 — 중간에 시작했거나 일찍 그만 받은 묶음은 달력대로
        // '지난해 치' 를 받는 묶음은 첫해 것이 다음 해에 온다
        if (first <= addYm(due, every === 12 && prev === true ? 24 : every) && series.lastYm >= addYm(first, 12 * oldYears - every)) from = addYm(first, 12 * oldYears)
      }
      const next = addYm(series.lastYm, every)
      // 석 달 · 반년 · 해마다 받는 돈은 받던 달의 차례를 지킨다(3월에 받던 것은 새 계약에서도 3월)
      let first = next
      while (first < from) first = addYm(first, every)
      const stop = newYears ? addYm(from, 12 * newYears) : stopYm(day, newEnd, prev, every, addDay(end, 1), first)
      let count = 0
      while (count < maxCount(every) && addYm(first, count * every) < stop) count += 1
      return { series, count, first, from, ahead: series.fees.filter((f) => !f.receivedAt && monthOf(f) >= from).length, stopped: next < from }
    })
}

/** 매달 들어오는 돈 — 계약 중인 업체의 앞으로 받을 묶음(보관 · 끝난 업체 빼고 · 석 달 · 해마다 받는 돈은 매달이 아니라 뺀다) */
export function monthlyIncome(records: readonly ClientOpsRecord[], today: string): { clients: number; amount: number } {
  let clients = 0
  let amount = 0
  for (const r of records) {
    if (r.archivedAt || contractStageOf(r.status) !== 'signed') continue
    const live = monthlySeries(r, today).filter((s) => s.next && s.every === 1)
    if (!live.length) continue
    clients += 1
    amount += live.reduce((n, s) => n + (s.next?.amount ?? 0), 0)
  }
  return { clients, amount }
}
