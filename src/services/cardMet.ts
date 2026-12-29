/**
 * D-1037 명함을 주고받은 분께 첫 인사 — '다음 할 일' 글 하나로 언제 · 어디서 만났는지 이어진다(새 칸 0).
 * '명함 인사 드리기 — 12/30 상공회의소 조찬모임' → 오늘 [보낼 안내] 의 '첫 인사' 문구 → [보냈어요] 면 이 할 일은 끝난다.
 * 글에는 내가 적은 만난 날 · 곳만 — 하지 않은 이야기를 나눈 것처럼 쓰지 않는다. 가벼운 파일(오늘 화면 · 안내 문구가 같이 쓴다).
 */
import { addDaysLocal } from './clientOpsNextAction'

const HEAD = '명함 인사 드리기'
const CARD_TODO = new RegExp(`^${HEAD}(?:\\s*—\\s*(\\d{1,2})/(\\d{1,2})(?:\\s+(.{1,40}))?)?$`)
export const PLACE_MAX = 40

const tidyPlace = (v: string): string => v.replace(/\s+/g, ' ').trim().slice(0, PLACE_MAX).replace(/(?:에서|에)$/, '').trim()
export const mdOf = (day: string): string => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`

/** 다음 할 일 글 — 만난 날(YYYY-MM-DD) · 곳 */
export const cardTodo = (metOn: string, place: string): string => `${HEAD} — ${mdOf(metOn)}${tidyPlace(place) ? ` ${tidyPlace(place)}` : ''}`

/** 명함 인사 할 일인가 — 만난 날(MM-DD)과 곳. 날짜를 안 적었으면 '' */
export function readCardTodo(text: string): { md: string; place: string } | null {
  const m = CARD_TODO.exec(text.trim())
  if (!m) return null
  return { md: m[1] ? `${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : '', place: (m[3] ?? '').trim() }
}

/** 인사 글 본문 두 줄 — today 는 보내는 날 */
export function metLines(met: { md: string; place: string }, today: string): string[] {
  const when = met.md === today.slice(5) ? '오늘' : met.md && met.md === addDaysLocal(today, -1).slice(5) ? '어제' : '지난번'
  const where = met.place ? ` ${met.place}에서` : ''
  return [
    where ? `${when}${where} 명함을 나누고 인사드려 반가웠습니다.` : `${when} 명함 주셔서 감사합니다. 인사드리게 되어 반가웠습니다.`,
    '궁금하신 점이 있으면 언제든 편하게 연락 주세요. 앞으로 잘 부탁드립니다.',
  ]
}

/** 유입 경로 — 적은 곳에 또렷한 말이 있으면 그것, 아니면 '모임/명함' */
export const sourceOfPlace = (place: string): string => (/세미나|교육|강의|강연|설명회|포럼|특강/.test(place) ? '교육/세미나' : /소개/.test(place) ? '소개' : '모임/명함')

/** 화면 한 줄 — '12/30 상공회의소 조찬모임에서 만난 분' */
export const metWord = (metOn: string, place: string): string => (tidyPlace(place) ? `${mdOf(metOn)} ${tidyPlace(place)}에서 만남` : `${mdOf(metOn)} 명함 받음`)
