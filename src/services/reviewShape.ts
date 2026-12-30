/** D-1058 받은 후기 — 저장된 값 다듬기만(업체 기록을 읽을 때마다 지나가므로 다른 파일을 끌어오지 않는다) */
import type { ClientReview } from '../types/clientOps'

export const REVIEW_TEXT_MAX = 1500
export const REVIEWS_MAX = 20

export function normalizeReviews(value: unknown): { reviews?: ClientReview[] } {
  if (!Array.isArray(value)) return {}
  const seen = new Set<string>()
  const out: ClientReview[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const v = raw as Record<string, unknown>
    if (typeof v.id !== 'string' || !v.id || seen.has(v.id) || typeof v.text !== 'string' || !v.text.trim()) continue
    seen.add(v.id)
    const off = Array.isArray(v.off) ? [...new Set(v.off.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 200))].sort((a, b) => a - b) : []
    const hide = Array.isArray(v.hide) ? (['region', 'industry'] as const).filter((k) => (v.hide as unknown[]).includes(k)) : []
    out.push({
      id: v.id.slice(0, 80),
      at: typeof v.at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.at) ? v.at : '',
      text: v.text.slice(0, REVIEW_TEXT_MAX),
      // 모르는 값은 '아직 여쭙기 전' — 허락을 지어내지 않는다
      use: v.use === 'name' || v.use === 'hidden' ? v.use : 'no',
      ...(off.length ? { off } : {}),
      ...(hide.length ? { hide } : {}),
      ...(typeof v.work === 'string' && v.work.trim() ? { work: v.work.trim().slice(0, 60) } : {}),
    })
  }
  return out.length ? { reviews: out.slice(0, REVIEWS_MAX) } : {}
}
