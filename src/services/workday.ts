/** 쉬는 날을 건너뛴 날 — 공휴일 표(krHolidays) 하나만 읽는 짧은 파일. 다시 걸 날(missed) · 제안서에 적은 달의 첫 평일(일정)이 같이 쓴다 */
import { KR_PUBLIC_HOLIDAYS } from './krHolidays'

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const isOff = (day: string): boolean => {
  const w = new Date(`${day}T00:00:00Z`).getUTCDay()
  return w === 0 || w === 6 || (KR_PUBLIC_HOLIDAYS[Number(day.slice(0, 4))] ?? []).some((h) => h.date === day)
}
/** 이 날 또는 그 뒤 첫 평일(주말 · 공휴일은 건너뛴다) */
export function workdayFrom(day: string): string {
  let d = day
  for (let i = 0; i < 20 && isOff(d); i += 1) d = addDays(d, 1)
  return d
}
/** 그 달의 마지막 평일 — 'YYYY-MM' */
export function lastWorkday(ym: string): string {
  const next = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7))
  let d = addDays(`${Math.floor(next / 12)}-${String((next % 12) + 1).padStart(2, '0')}-01`, -1)
  for (let i = 0; i < 20 && isOff(d); i += 1) d = addDays(d, -1)
  return d
}
