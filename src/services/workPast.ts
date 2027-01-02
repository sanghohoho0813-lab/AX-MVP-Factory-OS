/**
 * D-1126 내 기록으로 답하는 '얼마나 걸렸나 · 얼마 받았나' — 앞서 끝낸 같은 업무에서 세기만 한다.
 *
 *  - 걸린 날: 업무를 '진행 중' 으로 바꾼 날부터 '완료' 로 바꾼 날까지(이 화면에 남은 기록 그대로 · 이틀도 안 된 것은 나중에 적어 넣은 것이라 뺀다).
 *  - 금액: 계약까지 간 제안서에 적은 그 항목(계약 창에서 깎았으면 실제 계약 금액과 다르다 — 글에도 '제안서' 라고 쓴다 · 매달 받는 일은 매달 것끼리).
 *  - 한두 곳이면 몇 곳인지 그대로 말하고, 셋이 넘을 때만 가운데 값을 말한다. 업계 평균 · 시세를 지어내지 않는다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { contractStageOf } from '../types/clientOps'
import { allServiceMetas } from '../content/clientOpsCatalog'
import { localDateOf } from '../lib/appClock'
import { workNameKey } from './contractWork'
import { everyOfLine, type Every } from './feeEvery'

const DAY = /^\d{4}-\d{2}-\d{2}$/
/** 이보다 짧으면 끝낸 뒤에 적어 넣은 것 · 이보다 길면 잊고 안 닫은 것 */
const DAYS_MIN = 2
const DAYS_MAX = 730

export interface PastRow {
  clientId: string
  company: string
  /** 끝낸 날 · 계약한 날 */
  on: string
  value: number
}
export interface Past {
  rows: PastRow[]
  lo: number
  hi: number
  /** 가운데 값 */
  mid: number
}
const sum = (found: PastRow[]): Past | null => {
  // '앞서 3곳' 은 업체 수다 — 한 업체에서 여러 번 했으면 가장 최근 것 하나만
  const one = new Map<string, PastRow>()
  for (const r of found) if (!one.has(r.clientId) || one.get(r.clientId)!.on < r.on) one.set(r.clientId, r)
  const rows = [...one.values()]
  if (!rows.length) return null
  const v = rows.map((r) => r.value).sort((a, b) => a - b)
  const h = Math.floor(v.length / 2)
  return { rows: [...rows].sort((a, b) => b.on.localeCompare(a.on)), lo: v[0], hi: v[v.length - 1], mid: v.length % 2 ? v[h] : Math.round((v[h - 1] + v[h]) / 2) }
}
const gap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

/** 앞서 끝낸 같은 업무가 며칠 걸렸나(이 업체는 빼고) */
export function pastDays(records: readonly ClientOpsRecord[], name: string, exceptId = ''): Past | null {
  const want = workNameKey(name)
  if (!want) return null
  const keys = allServiceMetas().filter((m) => workNameKey(m.label) === want || workNameKey(m.shortLabel) === want).map((m) => m.key)
  const rows: PastRow[] = []
  for (const r of records) {
    if (r.id === exceptId) continue
    for (const k of keys) {
      const s = r.services?.[k]
      if (s?.status !== 'done' || !s.startedAt || !s.completedAt) continue
      const from = localDateOf(s.startedAt)
      const to = localDateOf(s.completedAt)
      if (!DAY.test(from) || !DAY.test(to)) continue
      const n = gap(from, to)
      if (n >= DAYS_MIN && n <= DAYS_MAX) rows.push({ clientId: r.id, company: r.companyName, on: to, value: n })
    }
  }
  return sum(rows)
}

/** 계약까지 간 제안서에서 그 일의 금액(만원) — 한 번 받는 일은 한 번 받는 것끼리, 매달은 매달끼리 */
export function pastFees(records: readonly ClientOpsRecord[], name: string, every: Every | 0 = 0, exceptId = ''): Past | null {
  const want = workNameKey(name)
  if (!want) return null
  const rows: PastRow[] = []
  for (const r of records) {
    // 되돌린 계약 · 계약 전 · 이탈한 곳의 제안은 계약한 금액이 아니다
    if (r.id === exceptId || contractStageOf(r.status) === 'pre' || r.sales?.stage === 'lost') continue
    for (const p of [r.sales?.proposal, ...(r.sales?.pastProposals ?? [])]) {
      if (p?.status !== '계약 완료') continue
      // 안 하신 '원하시면' 은 받은 금액이 아니다
      const hit = (p.lines ?? []).find((l) => !l.opt && workNameKey(l.name) === want && everyOfLine(l) === every && (l.fee ?? 0) > 0)
      if (hit) rows.push({ clientId: r.id, company: r.companyName, on: DAY.test(p.at) ? p.at : '', value: hit.fee! })
    }
  }
  return sum(rows)
}

const span = (p: Past, say: (n: number) => string): string =>
  p.rows.length === 1 ? say(p.lo) : p.rows.length === 2 || p.lo === p.hi ? (p.lo === p.hi ? say(p.lo) : `${say(p.lo)} · ${say(p.hi)}`) : `${say(p.lo)} ~ ${say(p.hi)}(가운데 ${say(p.mid)})`
/** '앞서 3곳은 21일 ~ 63일(가운데 42일)' */
export const pastDaysText = (p: Past): string => `앞서 ${p.rows.length}곳은 ${span(p, (n) => `${n}일`)}`
/** '앞서 계약한 2곳의 제안서는 200만원 · 300만원' */
export const pastFeesText = (p: Past, money: (man: number) => string): string => `앞서 계약한 ${p.rows.length}곳의 제안서는 ${span(p, money)}`
