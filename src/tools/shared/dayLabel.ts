/**
 * 날 표시 — 올해면 '3/15' · 다른 해면 '2027.3.15'(곧 넘는 문턱 · 특례가 끝나는 날처럼 반년 앞을 말할 때).
 * today · on 은 'YYYY-MM-DD'. 꼴이 아니면 받은 글 그대로.
 */
/** 늘 해까지 — '2027.3.15'(고객에게 가는 보고서처럼 언제 읽힐지 모르는 글) */
export function fullDayLabel(on: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(on)
  return m ? `${m[1]}.${Number(m[2])}.${Number(m[3])}` : on
}

export function dayLabelFrom(on: string, today: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(on)
  if (!m) return on
  const md = `${Number(m[2])}/${Number(m[3])}`
  return today.slice(0, 4) === m[1] ? md : `${m[1]}.${Number(m[2])}.${Number(m[3])}`
}
