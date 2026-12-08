/**
 * D-761 말 다듬기 — 말(받아 적기) · 글로 시킨 한 마디를 명령 길잡이가 읽기 좋게.
 *
 *  - 한글 숫자 → 숫자: '육백만 원' → '600만 원' · '이십 프로' → '20 프로' · '세 개' → '3 개'(단위 말이 뒤에 올 때만 — '이번' · '오늘' 은 그대로)
 *  - 금액 조각 → 원(lib/format koreanWon) · 백분율 · 개수
 * 규칙 계산이다 — AI 가 아니다.
 */
import { koreanWon } from '../../lib/format'

const DIGIT: Record<string, number> = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 }
const SMALL: Record<string, number> = { 십: 10, 백: 100, 천: 1000 }
const NATIVE: Record<string, number> = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 }

/** '육백' → 600 · '이십' → 20 · '천' → 1000 (만 · 억 없는 조각) */
function smallHangul(s: string): number | null {
  if (!s) return null
  let total = 0
  let cur = 0
  for (const ch of s) {
    if (ch in DIGIT) cur = DIGIT[ch]
    else if (ch in SMALL) {
      total += (cur || 1) * SMALL[ch]
      cur = 0
    } else return null
  }
  return total + cur
}

/** '삼억 오천' · '육백만' 같은 한글 숫자 덩어리 → 숫자 글('3억 5천' · '600만') */
function hangulChunk(s: string): string {
  return s.replace(/[일이삼사오육칠팔구십백천]+/g, (m) => {
    const n = smallHangul(m)
    return n === null ? m : String(n)
  })
}

/**
 * 한글 숫자를 숫자로 — 뒤에 단위 말(만 · 억 · 원 · 명 · 시 · 분 · 개 · 퍼센트 · 프로 · % · 살 · 년 · 달 · 주)이 올 때만 바꾼다.
 * '세 개' · '다섯 개' 처럼 고유어 수도(개 · 명 · 가지 · 편 · 건 앞).
 */
export function normalizeSpoken(text: string): string {
  let t = String(text ?? '').replace(/\s+/g, ' ').trim()
  // 한자어 수 + 큰 단위(만 · 억) 덩어리: '삼억 오천만' · '육백만'
  t = t.replace(/((?:[일이삼사오육칠팔구십백천]+\s*(?:억|만)\s*)+(?:[일이삼사오육칠팔구십백천]+)?)(?=\s*(?:원|만|억|$|[^가-힣]|으로|이|을|를|은|는|정도|쯤|짜리|씩))/g, (m) => hangulChunk(m))
  // 한자어 수 + 작은 단위: '이십 프로' · '삼 퍼센트' · '오 시' · '십 명'
  // (앞이 숫자면 그대로 — '9천 원' 의 '천' 을 1000 으로 바꿔 '91000 원' 이 되지 않게 · D-769)
  t = t.replace(/(^|[^가-힣\d])([일이삼사오육칠팔구십백천]+)(?=\s*(?:퍼센트|프로|%|시\b|시\s|시$|시에|시반|분|명|살|년|개월|주일|원))/g, (all, pre: string, num: string) => {
    const n = smallHangul(num)
    return n === null ? all : `${pre}${n}`
  })
  // 홀로 쓴 한자어 수(십 · 백 · 천이 든 두 글자 이상) + 뒤에 '정도 · 쯤 · 이면 · 인데' 같은 말: '월급 팔백 정도' → '800 정도'('천사 같은' 처럼 뒤가 다른 말이면 그대로)
  t = t.replace(/(^|[^가-힣\d])([일이삼사오육칠팔구십백천]*[십백천][일이삼사오육칠팔구십백천]*)(?=\s*(?:정도|쯤|이면|인데|이야|이고|이에요|으로|짜리|씩|$|[,.?!]))/g, (all, pre: string, num: string) => {
    if (num.length < 2) return all
    const n = smallHangul(num)
    return n === null ? all : `${pre}${n}`
  })
  // 고유어 수 + 세는 말: '세 개' · '다섯 개' · '두 명' · '열 개'
  t = t.replace(/(^|[^가-힣])(하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열|한|두|세|네)\s*(?=(?:개|명|가지|편|건|개씩|꼭지)(?:[^가-힣]|$|씩|만|만큼|정도|쯤|을|를|이|가|는|은|로|으로|짜리|뽑|만들|써|올|찍))/g, (_all, pre: string, w: string) => `${pre}${NATIVE[w] ?? w}`)
  return t
}

/** 글 속 금액 조각들(원 · 나온 순서) — '월급 800만 원' → [8000000]. 단위 없는 숫자는 뺀다 */
export function moneyOf(text: string): { won: number; at: number; raw: string }[] {
  const out: { won: number; at: number; raw: string }[] = []
  const re = /\d[\d,]*(?:\.\d+)?\s*(?:조|억|천만|백만|만)(?:\s*\d[\d,]*(?:\.\d+)?\s*(?:천만|백만|만|천))*(?:\s*\d[\d,]*\s*천(?!만))?\s*원?|\d{1,3}(?:,\d{3})+\s*원?|\d+\s*원/g
  for (const m of text.matchAll(re)) {
    const won = koreanWon(m[0].replace(/\s/g, ''))
    if (won && won > 0) out.push({ won, at: m.index ?? 0, raw: m[0].trim() })
  }
  return out
}

/** '20%' · '20 프로' · '20퍼센트' · '이십 퍼센트' → 20 */
export function percentOf(text: string): number | null {
  const m = /(\d+(?:\.\d+)?)\s*(?:%|퍼센트|프로)/.exec(normalizeSpoken(text))
  return m ? Number(m[1]) : null
}

/** '3개' · '3 개' · '3편' · '3가지' → 3 (없으면 null) */
export function countOf(text: string): number | null {
  const m = /(\d{1,2})\s*(?:개|편|가지|건|꼭지)/.exec(text)
  return m ? Number(m[1]) : null
}
