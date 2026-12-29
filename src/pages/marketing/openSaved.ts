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
