/** D-1020 통장에 적힌 이름이 업체 이름과 다를 때 — 사람이 한 번 맞다고 하면 그 돈의 메모에 남겨 다음 달부터 알아본다(새 칸 0) */
const PAYER = /통장 '([^']{1,40})'/g

export const payersIn = (note: string): string[] => [...note.matchAll(PAYER)].map((m) => m[1])

const cleanName = (who: string) => who.replace(/'/g, '').trim().slice(0, 40)

export const payerNote = (note: string, who: string): string => {
  const name = cleanName(who)
  if (!name || payersIn(note).includes(name)) return note
  return [note, `통장 '${name}'`].filter(Boolean).join(' · ')
}

/** 우리가 붙인 조각만 뺀 메모 — 이름을 주면 그 이름만(되돌리기 — 그 사이 고친 글은 남는다), 안 주면 모두(메모로 가르는 곳이 보는 글) */
export const withoutPayer = (note: string, who?: string): string => {
  const name = who === undefined ? null : cleanName(who)
  return note
    .split(' · ')
    .filter((part) => {
      const m = /^통장 '([^']{1,40})'$/.exec(part.trim())
      return !m || (name !== null && m[1] !== name)
    })
    .join(' · ')
}
