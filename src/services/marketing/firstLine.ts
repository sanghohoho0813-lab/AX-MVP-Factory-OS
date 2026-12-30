/** 글의 첫 줄(빈 줄은 건너뜀) — 글 목록 · 어느 글을 보고 왔는지에서 같이 쓴다 */
export const firstLineOf = (body: string) => (body.split('\n').find((l) => l.trim()) ?? '').trim()
