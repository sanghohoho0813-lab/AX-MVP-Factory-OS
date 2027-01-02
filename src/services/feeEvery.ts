/**
 * D-1122 몇 달에 한 번 받는 돈인가 — 간격은 묶음 열쇠(`FeeItem.monthly`)에 적힌다: 'm_…' 매달 · 'm3_…' 석 달 · 'm6_…' 반년 · 'm12_…' 한 해.
 * 줄 이름 끝의 때('1월분 · 1~3월분 · 2027년분')도 여기서만 읽는다. 여러 화면이 같이 쓰므로 아무것도 들여오지 않는다.
 */
export type Every = 1 | 3 | 6 | 12
export const EVERY: readonly Every[] = [1, 3, 6, 12]
export const EVERY_WORD: Record<Every, string> = { 1: '매달', 3: '석 달마다', 6: '반년마다', 12: '해마다' }
/** 묶음 열쇠에 적힌 간격 — 예전 묶음은 모두 매달 */
export const everyOf = (id: string | null | undefined): Every => Number(/^m(3|6|12)_/.exec(id ?? '')?.[1] ?? 1) as Every

/** 간격을 바꾼 묶음 열쇠 — 뒤쪽은 그대로라 두 번 저장해도 한 벌 */
export const withEvery = (id: string, every: Every): string => id.replace(/^m\d*_/, `m${every > 1 ? every : ''}_`)

/** 제안서 · 계약 줄의 간격 — { monthly, every } → 몇 달에 한 번(한 번 받는 돈이면 0) */
export const everyOfLine = (l: { monthly?: unknown; every?: number }): Every | 0 => (!l.monthly ? 0 : l.every === 3 || l.every === 6 || l.every === 12 ? l.every : 1)
/** 그 간격을 줄에 적는 꼴 — 매달이면 every 를 비운다(예전 기록과 같은 모양) */
export const everyMark = (every: Every | 0): { monthly?: true; every?: 3 | 6 | 12 } => (every === 0 ? {} : every === 1 ? { monthly: true } : { monthly: true, every })

/** 어느 때 치를 받나 — false 앞으로(받는 달부터) · true 지난 치 · 'here' 받는 달까지(3월 31일에 1~3월분) */
export type TermSide = boolean | 'here'
/** 받는 달이 그 치의 첫 달에서 몇 달 뒤인가 */
export const termLag = (side: TermSide | undefined, every: Every): number => (side === 'here' ? every - 1 : side ? every : 0)
/** 사람이 고르기 전의 짐작 — 분기 · 반기의 끝 달 말에 받으면 그 분기 치다 */
export const termGuess = (ym: string, day: number, every: Every): TermSide => ((every === 3 || every === 6) && day >= 20 && Number(ym.slice(5, 7)) % every === 0 ? 'here' : false)

/** 줄 이름 끝의 '1월분 · 1~3월분 · 2027년분' */
export const TERM_TAIL = /\s*(?:(?:\d{1,2}~)?\d{1,2}월|20\d{2}년)\s*분$/
/** 그 줄이 어느 때 치인지만 — '1~3월분'(없으면 이름 그대로) */
export const termOf = (label: string): string => TERM_TAIL.exec(label)?.[0].trim() ?? label
