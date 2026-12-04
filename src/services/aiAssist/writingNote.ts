/**
 * D-744 오래 쓰는 단추(특허 명세서 · 벤처 사업계획서 · 1주일치 갈래)의 '쓰는 중' 한 줄 — 답이 흐르는 동안 글자 수와 마지막 줄이 자란다.
 * 글은 지킴이를 지난 미리 보기만(D-740 · D-741). 다 쓰면 화면이 예전처럼 결과로 바꾼다.
 */

/** 안(본문)들 → '쓰는 중 · 1,234자 — …마지막 40자'. 아직 글이 없으면 빈 글 */
export function writingNote(bodies: readonly string[], tail = 40): string {
  const n = bodies.reduce((a, b) => a + b.length, 0)
  if (!n) return ''
  const last = ([...bodies].reverse().find((b) => b.trim()) ?? '').replace(/\s+/g, ' ').trim()
  return `쓰는 중 · ${n.toLocaleString('ko-KR')}자${last ? ` — …${last.slice(-tail)}` : ''}`
}

/** 흐르는 글이 자주 와도 화면은 ms 에 한 번만 바꾼다(빈 글은 넘김) */
export function onWriting(show: (note: string) => void, ms = 250): (bodies: string[]) => void {
  let at = 0
  return (bodies) => {
    const now = Date.now()
    if (now - at < ms) return
    const note = writingNote(bodies)
    if (!note) return
    at = now
    show(note)
  }
}
