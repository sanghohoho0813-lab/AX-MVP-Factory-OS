/**
 * D-1044 새해 · 명절 인사 — 누구를 켜고 껐나 · 모두에게 넣을 한마디 · 이번엔 안 보내기. 이 기기에 인사 때마다 따로 남는다.
 * 보냈는지는 여기가 아니라 업체 기록(notices)에 — 다른 기기에서도 두 번 보내지 않게.
 */
import type { GreetRow } from '../../services/greeting'
import { TELL_ORDER, type TellId } from '../../services/yearNews'

export interface GreetPrefs {
  /** 꺼 둔 분에서 켠 것 · 켜 둔 분에서 끈 것(업체 id) */
  on: string[]
  off: string[]
  extra: string
  skip?: boolean
  /** D-1101 세금 신고 전 확인 — 이번 신고에 안 보내기로 한 회사(신고하는 때가 회사마다 달라 철 하나로 넘기지 않는다) */
  skipped?: string[]
  /** D-1079 제도 안내에 넣을 것 — 없으면 처음 켜 둔 것 그대로 */
  tell?: TellId[]
}
export const NO_GREET_PREFS: GreetPrefs = { on: [], off: [], extra: '' }

const keyOf = (ws: string | null, season: string) => `axmvp.greet.${ws ?? 'local'}.${season}`
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 2000) : [])

export function readGreetPrefs(ws: string | null, season: string): GreetPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(ws, season)) ?? 'null') as Partial<GreetPrefs> | null
    if (!v || typeof v !== 'object') return NO_GREET_PREFS
    return { on: ids(v.on), off: ids(v.off), extra: typeof v.extra === 'string' ? v.extra.slice(0, 200) : '', ...(v.skip === true ? { skip: true } : {}), ...(Array.isArray(v.skipped) ? { skipped: ids(v.skipped) } : {}), ...(Array.isArray(v.tell) ? { tell: TELL_ORDER.filter((id) => (v.tell as unknown[]).includes(id)) } : {}) }
  } catch {
    return NO_GREET_PREFS
  }
}
export function writeGreetPrefs(ws: string | null, season: string, p: GreetPrefs): void {
  try {
    localStorage.setItem(keyOf(ws, season), JSON.stringify(p))
  } catch {
    /* 저장 공간이 없으면 이번 창에서만 */
  }
}

/** 계약 고객 · 이야기 나눈 분은 켠 채, 그 밖에는 끈 채 · 며칠 안에 다른 글이 간 분도 그때까지는 끈 채(D-1103) */
export const isPicked = (p: GreetPrefs, r: Pick<GreetRow, 'id' | 'group' | 'rest'>): boolean => (r.group === 'other' || (r.rest && !p.off.includes(r.id)) ? p.on.includes(r.id) : !p.off.includes(r.id))
