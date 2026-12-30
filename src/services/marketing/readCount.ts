/**
 * D-1048 앱에 보이는 숫자 그대로 읽기 — '5,300 · 1.2만 · 5.3천 · 1.2K · 조회 320회'.
 * 빈칸은 null(적지 않음) · 못 읽으면 undefined(저장하지 않는다). 예전에는 숫자만 남겨 '1.2만' 이 1 이 됐다.
 */
const UNIT: Readonly<Record<string, number>> = { 천: 1_000, 만: 10_000, 억: 100_000_000, k: 1_000, m: 1_000_000 }

export function readCount(text: string): number | null | undefined {
  const t = text.normalize('NFKC').toLowerCase().replace(/조회|좋아요|댓글|답글|공유|저장|팔로워|문의|완주|시청/g, '').replace(/[\s,]|[회개명건번]$/g, '')
  if (!t) return text.trim() ? undefined : null
  let sum = 0
  let rest = t
  while (rest) {
    const m = /^(\d+(?:\.\d+)?)([천만억km]?)/.exec(rest)
    if (!m) return undefined
    sum += Number(m[1]) * (UNIT[m[2]] ?? 1)
    rest = rest.slice(m[0].length)
  }
  return Math.round(sum)
}
