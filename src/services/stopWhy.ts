/**
 * D-1118 왜 멈췄는지 — 이탈 · 보류로 옮길 때 한 번 눌러 남긴다.
 *
 * 예전에는 '이탈' 만 남았다. 비용 때문이었는지 · 때가 아니었는지 · 다른 곳과 하기로 했는지를 모르니, 다시 연락할 때도 처음부터 묻고 무엇을 고쳐야 할지도 몰랐다.
 *  - 내 화면에만 보인다 — 고객에게 보내는 글 · 공개 글에는 넣지 않는다.
 *  - 안 골라도 된다. 고른 것이 없으면 아무것도 적지 않는다(짐작해서 채우지 않는다).
 *  - 다시 진행해도 지우지 않는다 — 다음 미팅 준비에 '지난번에 멈춘 까닭' 으로 나온다.
 * 아무것도 계산하지 않는 가벼운 파일(업체 기록 다듬기가 읽는다).
 */
export type StopWhy = 'cost' | 'later' | 'inside' | 'other' | 'need' | 'family' | 'quiet' | 'fit'

export const STOP_WHY: readonly { key: StopWhy; label: string; short: string }[] = [
  { key: 'cost', label: '비용이 부담된대요', short: '비용 부담' },
  { key: 'later', label: '지금은 때가 아니래요', short: '때가 아님' },
  { key: 'inside', label: '세무사 · 직원이 한대요', short: '세무사 · 직원이 함' },
  { key: 'other', label: '다른 곳과 하기로 했대요', short: '다른 곳과 함' },
  { key: 'need', label: '필요를 못 느끼신대요', short: '필요를 못 느낌' },
  { key: 'family', label: '혼자 못 정하신대요', short: '혼자 못 정함' },
  { key: 'quiet', label: '연락이 끊겼어요', short: '연락 끊김' },
  { key: 'fit', label: '맡을 일이 아니었어요', short: '맡을 일이 아님' },
]
const KEYS: ReadonlySet<string> = new Set(STOP_WHY.map((x) => x.key))
export const stopShort = (k: StopWhy): string => STOP_WHY.find((x) => x.key === k)?.short ?? ''

export interface StopNote {
  picks: StopWhy[]
  /** 적은 말(내 화면에만) */
  note: string
  /** 적은 때 */
  at: string
}

/** 저장된 값 → 아는 까닭만 · 아무것도 없으면 없는 것 */
export function cleanStop(v: unknown): StopNote | undefined {
  if (!v || typeof v !== 'object') return undefined
  const s = v as Record<string, unknown>
  const picks = STOP_WHY.map((x) => x.key).filter((k) => Array.isArray(s.picks) && s.picks.includes(k) && KEYS.has(k))
  const note = typeof s.note === 'string' ? s.note.trim().slice(0, 300) : ''
  return picks.length || note ? { picks, note, at: typeof s.at === 'string' ? s.at : '' } : undefined
}

/** '비용 부담 · 때가 아님 — 내년에 다시 보자고 하심' */
export function stopText(s: StopNote | undefined): string {
  if (!s) return ''
  const head = s.picks.map(stopShort).join(' · ')
  return head && s.note ? `${head} — ${s.note}` : head || s.note
}
