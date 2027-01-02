/**
 * D-1103 같은 부탁을 다시 드릴 때까지 며칠 쉴까 — 처음엔 정해 둔 날 수, 그 뒤로는 지금까지 기다린 만큼 더 기다린다(3일 → 6 → 12 → 그 뒤로는 길어도 2주).
 *
 * 예전에는 서류를 안 보내신 고객에게 사흘마다 끝없이 '다시 부탁드립니다' 가 떴다(누르는 대로 보내면 석 달에 스무 통 넘게).
 * 독촉이 잦을수록 답이 오지 않는다 — 몇 번 부탁드린 뒤에는 전화가 낫다(longAsked).
 */
import { localDateOf } from '../lib/appClock'

const gap = (from: string, to: string): number => {
  const a = Date.parse(`${from}T00:00:00Z`)
  const b = Date.parse(`${to}T00:00:00Z`)
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86_400_000) : 0
}

/** first = 처음 부탁한(기다리기 시작한) 날 · last = 마지막으로 부탁한 날 · cap = 길어도 이만큼 */
export const nudgeRest = (base: number, first: string, last: string, cap = Number.POSITIVE_INFINITY): number => Math.min(cap, Math.max(base, gap(first, last)))

/** 두 번 넘게 부탁했고 처음 부탁한 지 열흘이 넘었나 — 글 대신 전화를 권할 때 */
export const longAsked = (base: number, first: string, last: string, today: string): boolean => gap(first, last) > base && gap(first, today) >= 10

/** 보내기 전에 사람이 볼 한 줄(고객 글에는 넣지 않는다) */
export const CALL_HINT = '여러 번 부탁드린 일이에요 — 글보다 전화로 여쭤보는 편이 빨라요'

/** D-1130 '다음 약속이 없어요' 에 답하고 다시 묻기까지 */
export const NO_NEXT_DAYS = 30
/**
 * '다음 약속이 없어요' 를 아직 묻지 않을 때인가 — 답한 날부터 30일.
 * 예전에는 달이 바뀌면 다시 물어서, 고객이 마흔 곳이면 매달 1일에 스무 곳 넘게 한꺼번에 되살아났다.
 */
export function noNextQuiet(decided: Readonly<Record<string, { a: string; at: string }>> | undefined, today: string): boolean {
  const last = Object.entries(decided ?? {}).reduce((m, [k, v]) => (k.startsWith('next:empty:') && v.at > m ? v.at : m), '')
  if (!last) return false
  const gone = gap(localDateOf(last), today)
  return gone >= 0 && gone < NO_NEXT_DAYS
}
