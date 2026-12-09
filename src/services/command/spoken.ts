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
const HOUR: Record<string, number> = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12 }
const NATIVE: Record<string, number> = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 }
const TENS: Record<string, number> = { 열: 10, 스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50, 예순: 60, 일흔: 70, 여든: 80, 아흔: 90 }
const NATIVE_TENS = '(?:열|스물|스무|서른|마흔|쉰|예순|일흔|여든|아흔)'
const NATIVE_UNITS = '하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|한|두|세|네'
/** '열다섯' → 15 · '스무' → 20 · '스물두' → 22 · '세' → 3 */
function nativeNum(w: string): number | null {
  const m = new RegExp(`^(${NATIVE_TENS})?\\s?(${NATIVE_UNITS})?$`).exec(w.trim())
  if (!m || (!m[1] && !m[2])) return null
  return (m[1] ? TENS[m[1]] : 0) + (m[2] ? (NATIVE[m[2]] ?? 0) : 0)
}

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
  // D-830 앞 숫자 없이 말한 '만': '만 오천 원' · '만오천원' · '만 원' → '일만 …'(아래 덩어리 규칙이 1만 5000 으로 — '이것만 원해' 처럼 앞이 글자면 그대로)
  t = t.replace(/(^|[^가-힣\d])만(?=\s*[일이삼사오육칠팔구십백천]*\s*원)/g, '$1일만')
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
  // D-830 고유어 시각: '세 시에' · '열두 시 반' · '두 시간' → '3시에' · '12시 반' · '2시간'('한시도' 처럼 뒤가 다른 말이면 그대로)
  t = t.replace(/(^|[^가-힣])(열한|열두|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*시(?=\s|$|에|까지|부터|반|쯤|로|간|[,.?!])/g, (_all, pre: string, w: string) => `${pre}${HOUR[w]}시`)
  // 고유어 수 + 세는 말: '세 개' · '다섯 개' · '두 명' · '열 개' · D-832 '열다섯 명' · '스무 명' · '스물두 명'(열 · 스물 … 아흔 + 낱 수)
  t = t.replace(
    new RegExp(`(^|[^가-힣])(${NATIVE_TENS}\\s?(?:${NATIVE_UNITS})?|${NATIVE_UNITS})\\s*(?=(?:개|명|가지|편|건|개씩|꼭지)(?:[^가-힣]|$|씩|만|만큼|정도|쯤|을|를|이|가|는|은|로|으로|짜리|뽑|만들|써|올|찍))`, 'g'),
    (all, pre: string, w: string) => {
      const n = nativeNum(w)
      return n === null ? all : `${pre}${n}`
    },
  )
  return t
}

/** 글 속 금액 조각들(원 · 나온 순서) — '월급 800만 원' → [8000000]. 단위 없는 숫자는 뺀다 */
export function moneyOf(text: string): { won: number; at: number; raw: string }[] {
  const out: { won: number; at: number; raw: string }[] = []
  const re = /\d[\d,]*(?:\.\d+)?\s*(?:조|억|천만|백만|만)(?:\s*\d[\d,]*(?:\.\d+)?\s*(?:천만|백만|만|천))*(?:\s*\d[\d,]*\s*천(?!만))?(?:\s*\d{1,4}(?=\s*원))?\s*원?|\d{1,3}(?:,\d{3})+\s*원?|\d+\s*원/g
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

/* ------------------------------------------------------------------ */
/* D-804 하지 말라는 말 · 안 했다는 말                                        */
/* ------------------------------------------------------------------ */

/** '못 한 할 일 · 안 끝난 일' 처럼 어떤 일인지 꾸미는 말은 부정이 아니다 */
const NEG_ADNOMINAL = /(?:^|\s)(?:안|못)\s*(?:한|끝난|끝낸|마친|보낸|받은|된|온|낸|쓴)\s+(?=\S)/g
/** 하지 말라는 말 — '옮기지 마' · '적지 말아 줘' · '하지 말고'('편지 마무리' 의 '지 마' 는 아님) */
const FORBID = /지\s*(?:마(?:세요|요|라|$|\s|[.!~])|말(?:아|고|라|자|\s|$))/
/** 안 했다는 말 — '안 끝났어' · '아직 못 했어' · '안 썼어' · '끝내지 않았어'('안내' 는 아님 — 띄어 쓴 '안 ' 이거나 '안했 · 못했' 처럼 붙은 과거 말만) */
const NOT_DONE =
  /지\s*(?:않|못\s*(?:했|해|하))|(?:^|\s)아직\s*(?:안|못)(?=\s|[가-힣])|(?:^|\s)(?:안|못)\s+(?:끝|했|해|보냈|보내|받|썼|쓰|냈|들어|갔|다녀|넣|마쳤|마치|드렸|드리|옮|미뤄|미루|바꿔|바꾸|적|됐|되|왔|나갔)|(?:안|못)(?:했|끝났|끝냈|보냈|받았|썼|냈|갔|넣었|마쳤|드렸|들어왔|옮겼|미뤘|바꿨|적었|됐)/

/** 하지 말라는 말인가 */
export function forbids(text: string): boolean {
  return FORBID.test(String(text ?? ''))
}

/**
 * 하지 말라는 말 · 안 했다는 말인가 — 바꾸는 길잡이(할 일 끝내기 · 미루기 · 영업 단계 · 업체 정보 · 돈 적기)는 이런 말을 '하라' 로 읽지 않는다.
 * ("○○ 2차 미팅으로 옮기지 마" 가 옮기고, "세무사 통화 안 끝났어" 가 끝내던 것 — 말한 것과 거꾸로 하는 일이 가장 나쁘다.)
 */
export function negated(text: string): boolean {
  const t = String(text ?? '').replace(NEG_ADNOMINAL, ' ')
  return FORBID.test(t) || NOT_DONE.test(t)
}

/**
 * D-807 해도 되냐 · 해야 한다는 말(말 끝) — '옮겨도 돼' · '바꿔야 해' · '적어야 하나' · '처리해도 될까'.
 * 허락을 묻거나 할 일이 있다고 말하는 것이지 시킨 말이 아니다 — 바꾸는 길잡이는 바로 하지 않는다
 * (수금 · 서류 · 보냈어요는 한 번 누르는 판으로 · 나머지는 대화가 답한다).
 */
const ASKISH = /(?:도\s*(?:돼|되나|될까|되지|괜찮(?:아|지|을까)?)|야\s*(?:해|하나|할까|하는데|돼|되나|되지|겠어|겠다|하지|함))(?:요)?\s*[?.!~]*$/

export function askish(text: string): boolean {
  return ASKISH.test(String(text ?? '').trim())
}

