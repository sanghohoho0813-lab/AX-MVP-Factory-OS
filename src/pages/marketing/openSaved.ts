/**
 * D-1038 저장한 글 · 대본을 열 때 쓰던 것을 잃지 않게 — 기록표 [열어서 고치기] 와 주소(?open=)가 같이 쓴다.
 * 예전에는 기록표에서 열면 묻지 않고 쓰던 글을 지웠다(되돌릴 길도 없었다).
 */
export type OpenPick =
  /** 저장한 것을 글 칸에 */
  | 'saved'
  /** 고치던 것을 그대로 이어서 */
  | 'draft'
  /** 아무것도 바꾸지 않는다 */
  | 'stay'

export function pickOpen(input: {
  /** 지금 글 칸에 있는 것 */
  draft: { id?: string; text: string }
  /** 지금 글 칸의 글이 저장돼 있으면 그 저장된 글(없으면 null) */
  draftSaved: string | null
  next: { id: string; text: string }
  word: '글' | '대본'
  ask?: (message: string) => boolean
}): OpenPick {
  const ask = input.ask ?? ((m: string) => window.confirm(m))
  const now = input.draft.text.trim()
  if (!now) return 'saved'
  const eul = input.word === '글' ? '글을' : '대본을'
  if (input.draft.id === input.next.id) {
    if (now === input.next.text.trim()) return 'saved'
    return ask(`이 ${eul} 고치다 만 것이 있어요. 고치던 것으로 이어서 열까요? (취소하면 저장해 둔 ${input.word === '글' ? '글로' : '대본으로'} 열고, 고치던 것은 사라집니다)`) ? 'draft' : 'saved'
  }
  // 이미 저장해 둔 그대로면 잃을 것이 없다
  if (input.draftSaved !== null && input.draftSaved.trim() === now) return 'saved'
  return ask(`지금 쓰던 ${eul} 이 ${input.word === '글' ? '글로' : '대본으로'} 바꿀까요? (쓰던 ${input.word === '글' ? '글은' : '대본은'} 사라집니다)`) ? 'saved' : 'stay'
}

/** 두 글이 얼마나 같은가(두 글자씩 · 0 ~ 1) */
const alike = (a: string, b: string): number => {
  const pairs = (t: string) => {
    const x = t.replace(/\s+/g, '')
    const m = new Map<string, number>()
    for (let i = 0; i < x.length - 1; i++) m.set(x.slice(i, i + 2), (m.get(x.slice(i, i + 2)) ?? 0) + 1)
    return m
  }
  const p = pairs(a)
  const q = pairs(b)
  const size = [...p.values(), ...q.values()].reduce((n, v) => n + v, 0)
  if (!size) return a.trim() === b.trim() ? 1 : 0
  let same = 0
  for (const [k, v] of p) same += Math.min(v, q.get(k) ?? 0)
  return (2 * same) / size
}

/**
 * D-1047 저장하면 새 글로 두어야 하나 — 저장해 둔 글을 연 채로 글을 통째로 새로 썼으면 예전 글을 덮지 않는다.
 * 예전에는 기록표의 올린 글을 열어 본 뒤 다른 주제로 AI 완성 글을 쓰고 저장하면, 올린 글의 본문이 새 글로 바뀌고 조회 · 문의 숫자만 남았다.
 *  - 이미 올린 글: 글이 거의 다 바뀌었으면 새 글(오타를 고친 것은 그 글 그대로)
 *  - 쓰다 둔 글: 주제까지 바뀌었을 때만 새 글(같은 주제로 다시 쓴 것은 그 글을 고친 것)
 */
export function savesAsNew(prev: { status: string; topic: string; text: string } | undefined, next: { topic: string; text: string }): boolean {
  if (!prev || !prev.text.trim()) return false
  if (alike(prev.text, next.text) >= 0.4) return false
  return prev.status === 'posted' || (!!next.topic.trim() && prev.topic.trim() !== next.topic.trim())
}
