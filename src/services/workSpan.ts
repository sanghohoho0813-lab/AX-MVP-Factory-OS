/**
 * D-1126 '얼마나 걸려요?' — 제안서에 적은 기간을 읽고(6주 · 두 달 · 3 ~ 4개월) 계약한 날부터 세어 목표일로.
 *
 * 아는 꼴만 읽는다(모르는 말이 섞이면 날짜로 바꾸지 않는다 — 글은 종이에 적은 그대로 나간다). 이 파일은 기간 글과 날짜만 안다.
 */
import { addDaysLocal } from './clientOpsNextAction'
import { weekdayOnOrAfter } from './decisionLabels'

/** 기간 칸 글자 수 */
export const SPAN_MAX = 20
const DAY = /^\d{4}-\d{2}-\d{2}$/

export interface Span {
  months: number
  days: number
}
const KO: Record<string, number> = { 한두: 2, 두세: 3, 서너: 4, 한: 1, 일: 1, 두: 2, 이: 2, 세: 3, 석: 3, 삼: 3, 네: 4, 넉: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열두: 12, 열: 10 }
const COUNT = '(\\d{1,3}|한두|두세|서너|열두|다섯|여섯|일곱|여덟|아홉|[한일두이세석삼네넉열])'
const UNIT = '(개월|달|주일|주|일|년)'
/** '6주 · 두 달 반 · 1년 6개월' 하나 */
const ONE = new RegExp(`^${COUNT}${UNIT}(반)?(?:${COUNT}(개월|달|주일|주|일))?$`)
const HEAD = /^(?:약|대략|보통|최대|길어도)/
const TAIL = /(?:간|동안|정도|쯤|안팎|내외|이내|안에|안|예상|예정|소요|걸림|걸려요|걸립니다|입니다|이에요|예요)$/
const num = (s: string): number => KO[s] ?? Number(s)
const SIZE: Record<string, number> = { 년: 365, 개월: 30.5, 달: 30.5, 주일: 7, 주: 7, 일: 1 }
const spanDays = (s: Span): number => s.months * 30.5 + s.days

function oneSpan(t: string): Span | null {
  if (t === '보름') return { months: 0, days: 15 }
  if (t === '반년') return { months: 6, days: 0 }
  if (t === '열흘') return { months: 0, days: 10 }
  const m = ONE.exec(t)
  if (!m) return null
  const n = num(m[1])
  const unit = m[2]
  const half = m[3] ? 1 : 0
  if (!(n > 0) || (half && unit === '일')) return null
  const out: Span =
    unit === '년' ? { months: n * 12 + half * 6, days: 0 } : unit === '개월' || unit === '달' ? { months: n, days: half * 15 } : unit === '일' ? { months: 0, days: n } : { months: 0, days: n * 7 + half * 3 }
  if (m[4]) {
    // '1년 6개월 · 2개월 2주' — 뒤가 더 작은 단위일 때만
    const k = num(m[4])
    if (half || !(k > 0) || SIZE[m[5]] >= SIZE[unit]) return null
    if (m[5] === '개월' || m[5] === '달') out.months += k
    else out.days += m[5] === '일' ? k : k * 7
  }
  return out
}

/** 적은 기간 → 달 · 날. 둘을 적었으면('3 ~ 4주') 긴 쪽. 모르는 꼴이면 null(틀리게 읽느니 비워 둔다 — '빠르면 2주' 는 마무리할 날이 아니다) */
export function spanOf(text: string | undefined): Span | null {
  let t = (text ?? '')
    .replace(/\s+/g, '')
    .replace(/[–—～∼]/g, '~')
    .replace(/\.$/, '')
    // '6주(예상)' — 숫자가 든 괄호('2(3)개월')는 지우면 다른 수가 된다
    .replace(/\([^()\d]*\)/g, '')
    // '1.5개월' 은 한 달 반 — 점만 지우면 열다섯 달이 된다
    .replace(/(\d)\.5(개월|달|주일|주|년)/g, '$1$2반')
  if (!t || /[.()]/.test(t)) return null
  t = t.replace(HEAD, '')
  for (let i = 0; i < 3 && TAIL.test(t); i++) t = t.replace(TAIL, '')
  const parts = t.split(/[~-]/)
  if (parts.length > 2) return null
  const last = oneSpan(parts.at(-1)!)
  if (!last || spanDays(last) > 1100) return null
  if (parts.length === 2) {
    // 앞쪽에 단위가 없으면('3 ~ 4주') 뒤의 단위로 · 앞이 더 길면 거꾸로 적은 것이라 모른다
    const unit = /(개월|달|주일|주|일|년)반?$/.exec(parts[1])?.[1] ?? ''
    const first = oneSpan(new RegExp(`^${COUNT}$`).test(parts[0]) ? `${parts[0]}${unit}` : parts[0])
    if (!first || spanDays(first) > spanDays(last)) return null
  }
  return last
}

/** 그 기간이 끝나는 날 — 주말이면 다음 월요일로. 달은 같은 날(없으면 말일) */
export function spanEnd(start: string, text: string | undefined): string {
  const s = spanOf(text)
  if (!s || !DAY.test(start)) return ''
  const [y, m, d] = start.split('-').map(Number)
  const at = new Date(Date.UTC(y, m - 1 + s.months, 1))
  const last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate()
  const base = `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
  return weekdayOnOrAfter(s.days ? addDaysLocal(base, s.days) : base)
}

/** 지난 기록의 날 수 → 적을 말. 짧게 약속하지 않게 올림 — '5일 · 약 6주 · 약 3개월' */
export function spanWord(days: number): string {
  if (!(days > 0)) return ''
  if (days <= 7) return `${days}일`
  return days <= 60 ? `약 ${Math.ceil(days / 7)}주` : `약 ${Math.ceil(days / 30.5)}개월`
}

/** 종이 · 카톡 글에 쓰는 꼴 — 비었으면 '' */
export const spanSay = (text: string | undefined): string => {
  const t = (text ?? '').replace(/\s+/g, ' ').trim().slice(0, SPAN_MAX)
  return t ? `걸리는 기간 ${t}` : ''
}
