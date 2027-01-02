/** D-1128 함께 정한 그해 목표 — 저장된 값 다듬기(업체 기록을 읽을 때마다 지나가므로 다른 파일을 끌어오지 않는다) */
import type { YearGoal, YearGoalKind } from '../types/clientOps'

export const GOAL_KINDS: readonly YearGoalKind[] = ['sales', 'staff', 'cert', 'fund', 'etc']
/** 한 해에 셋 — 많으면 아무것도 목표가 아니다 */
export const GOALS_PER_YEAR = 3
const KEEP = 24
const CHECKS = 12
const DAY = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/
const day = (v: unknown): v is string => typeof v === 'string' && DAY.test(v)
const line = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const count = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined)

export function normalizeYearGoals(value: unknown): { yearGoals?: YearGoal[] } {
  if (!Array.isArray(value)) return {}
  const seen = new Set<string>()
  const out: YearGoal[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const v = raw as Record<string, unknown>
    const kind = GOAL_KINDS.includes(v.kind as YearGoalKind) ? (v.kind as YearGoalKind) : 'etc'
    const year = typeof v.year === 'number' && v.year >= 2020 && v.year <= 2100 ? Math.trunc(v.year) : 0
    const text = line(v.text, 60)
    const target = count(v.target)
    const cert = line(v.cert, 20)
    if (typeof v.id !== 'string' || !v.id || seen.has(v.id) || !year) continue
    if (kind === 'etc' ? !text : kind === 'cert' ? !cert : !target) continue
    seen.add(v.id)
    const status = v.status === 'done' || v.status === 'off' ? v.status : 'open'
    const base = count(v.base)
    const how = line(v.how, 120)
    const checks = (Array.isArray(v.checks) ? v.checks : [])
      .map((c, i) => {
        const x = (c && typeof c === 'object' ? c : {}) as { id?: unknown; on?: unknown; text?: unknown }
        return { id: typeof x.id === 'string' && x.id ? x.id.slice(0, 80) : `c${i}`, on: x.on, text: line(x.text, 300) }
      })
      .filter((c): c is { id: string; on: string; text: string } => day(c.on) && !!c.text)
      .sort((a, b) => b.on.localeCompare(a.on))
      .slice(0, CHECKS)
    out.push({
      id: v.id.slice(0, 80),
      year,
      kind,
      text: kind === 'etc' ? text : '',
      ...(target !== undefined && kind !== 'etc' && kind !== 'cert' ? { target } : {}),
      ...(base !== undefined ? { base } : {}),
      ...(line(v.baseOf, 30) ? { baseOf: line(v.baseOf, 30) } : {}),
      ...(kind === 'cert' ? { cert } : {}),
      ...(how ? { how } : {}),
      ...(checks.length ? { checks } : {}),
      status,
      ...(status === 'done' && day(v.doneOn) ? { doneOn: v.doneOn } : {}),
      at: typeof v.at === 'string' ? v.at : '',
      updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : typeof v.at === 'string' ? v.at : '',
    })
  }
  if (!out.length) return {}
  // 오래된 해부터 밀려난다
  return { yearGoals: out.length > KEEP ? [...out].sort((a, b) => b.year - a.year).slice(0, KEEP) : out }
}
