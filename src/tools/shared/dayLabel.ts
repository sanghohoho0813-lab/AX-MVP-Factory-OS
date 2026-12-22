/**
 * 날 표시 — 올해면 '3/15' · 다른 해면 '2027.3.15'(곧 넘는 문턱 · 특례가 끝나는 날처럼 반년 앞을 말할 때).
 * today · on 은 'YYYY-MM-DD'. 꼴이 아니면 받은 글 그대로.
 */
export function dayLabelFrom(on: string, today: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(on)
  if (!m) return on
  const md = `${Number(m[2])}/${Number(m[3])}`
  return today.slice(0, 4) === m[1] ? md : `${m[1]}.${Number(m[2])}.${Number(m[3])}`
}
