/** D-1120 전문가에게 넘긴 일 — 저장된 값 다듬기(업체 기록을 읽을 때마다 지나가므로 다른 파일을 끌어오지 않는다) */
import type { ExpertRole, HandedWork } from '../types/clientOps'

export const EXPERT_ROLES: readonly ExpertRole[] = ['tax', 'labor', 'patent', 'law', 'etc']
/** 한 업체에 남겨 두는 수 — 끝난 것도 함께 */
export const HANDED_MAX = 40
export const HANDED_NEWS_MAX = 12
const DAY = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/
/** 달력에 있는 날만('2/31' 은 아니다) */
const day = (v: unknown): v is string => typeof v === 'string' && DAY.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v
const line = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** 너무 많으면 끝난 것이 오래된 차례로 밀려난다 — 아직 기다리는 일은 지우지 않는다 */
export function cutHanded(list: readonly HandedWork[]): HandedWork[] {
  if (list.length <= HANDED_MAX) return [...list]
  const open = list.filter((h) => h.status === 'open')
  const rest = list.filter((h) => h.status !== 'open').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const keep = new Set([...open, ...rest.slice(0, Math.max(0, HANDED_MAX - open.length))].map((h) => h.id))
  return list.filter((h) => keep.has(h.id))
}

export function normalizeHanded(value: unknown): { handed?: HandedWork[] } {
  if (!Array.isArray(value)) return {}
  const seen = new Set<string>()
  const out: HandedWork[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const v = raw as Record<string, unknown>
    const what = line(v.what, 60)
    if (typeof v.id !== 'string' || !v.id || seen.has(v.id) || !what || !day(v.on)) continue
    seen.add(v.id)
    const status = v.status === 'done' || v.status === 'off' ? v.status : 'open'
    const asked = Array.isArray(v.asked) ? [...new Set(v.asked.filter(day))].sort().slice(-HANDED_NEWS_MAX) : []
    const news = (Array.isArray(v.news) ? v.news : [])
      .map((n, i) => {
        const x = (n && typeof n === 'object' ? n : {}) as { id?: unknown; on?: unknown; text?: unknown; due?: unknown; got?: unknown }
        return { id: typeof x.id === 'string' && x.id ? x.id.slice(0, 80) : `n${i}`, on: x.on, text: line(x.text, 300), ...(day(x.due) ? { due: x.due } : {}), ...(day(x.got) ? { got: x.got } : {}) }
      })
      .filter((n): n is { id: string; on: string; text: string; due?: string; got?: string } => day(n.on) && !!n.text)
      .sort((a, b) => b.on.localeCompare(a.on))
      .slice(0, HANDED_NEWS_MAX)
    const phone = line(v.phone, 30)
    out.push({
      id: v.id.slice(0, 80),
      role: EXPERT_ROLES.includes(v.role as ExpertRole) ? (v.role as ExpertRole) : 'etc',
      name: line(v.name, 40),
      ...(phone ? { phone } : {}),
      what,
      ...(typeof v.workKey === 'string' && v.workKey ? { workKey: v.workKey.slice(0, 80) as HandedWork['workKey'] } : {}),
      on: v.on,
      ...(day(v.due) ? { due: v.due } : {}),
      ...(day(v.okOn) ? { okOn: v.okOn } : {}),
      ...(asked.length ? { asked } : {}),
      ...(news.length ? { news } : {}),
      status,
      ...(status === 'done' && day(v.doneOn) ? { doneOn: v.doneOn } : {}),
      at: typeof v.at === 'string' ? v.at : '',
      updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : typeof v.at === 'string' ? v.at : '',
    })
  }
  return out.length ? { handed: cutHanded(out) } : {}
}
