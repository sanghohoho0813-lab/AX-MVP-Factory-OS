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

/**
 * D-836 말 앞뒤의 군말을 뗀다 — '음 … · 어 … · 저기 · 혹시 · 일단 · 그러니까 · 근데 · 참' 으로 시작한 말, '… 좀 · 지금 · 빨리 · 얼른 · 부탁해' 로 끝난 말.
 * 길잡이 맨 앞에서 한 번(길잡이마다 따로 떼지 않게). 뒤 군말은 **말이 끝난 뒤**(줘 · 해 · 어 · 야 · 요 …)에 붙었을 때만 뗀다 —
 * '넣어 줘 지금' 이 할 일 둘('…' · '지금')로 읽히지 않게. '그 · 저'(그 업체 · 저 회사)는 군말로 보지 않는다.
 */
const LEAD_WORDS = /^(?:(?:음+|어+|아+|흠+|저기요?|있잖아요?|혹시(?:나)?|일단|우선은?|그러니까|그니까|근데|그런데|참|아\s*참|아\s*맞다|맞다|자|여보세요)(?:[\s,.!~…]+|$))+/
const TRAIL_WORDS = /^(.*(?:줘|줘요|주세요|주실래요|주시겠어요|주십시오|줄래요?|해|해요|하세요|봐|봐요|어|어요|아|아요|야|지|죠|니|나|나요|까|까요|다|요|래|라))\s+(?:(?:좀|지금|빨리|얼른|당장|어서|제발|부탁해요?|부탁드려요|부탁드립니다|부탁합니다)\s*)+([?.!~…]*)$/
export function trimFillers(text: string): string {
  const all = String(text ?? '').replace(/\s+/g, ' ').trim()
  let t = all.replace(LEAD_WORDS, '').trim()
  if (t.length < 2) t = all
  const m = TRAIL_WORDS.exec(t)
  if (m && m[1].trim().length >= 3) t = `${m[1].trim()}${m[2] ?? ''}`
  return t
}

/**
 * D-836 때를 이르는 다른 말을 길잡이가 아는 말로 — '금일 · 명일 · 익일 · 낼 · 담주 · 금주 · 내달 · 전월 · 금월 · 금년 · 전년' · '스케줄'.
 * 뜻이 같은 낱말만(할 일 내용이 아니라 날짜 · 갈래를 이르는 말) — '명일 3시 미팅 넣어 줘' 가 오늘로 들어가지 않게. 앞이 한글이면 그대로('입금일' · '설명일').
 */
const DAY_WORDS: [RegExp, string][] = [
  [/(^|[^가-힣])금일(?=[^가-힣]|$|은|는|에|까지|부터|로|도|자)/g, '$1오늘'],
  [/(^|[^가-힣])(?:명일|익일)(?=[^가-힣]|$|은|는|에|까지|부터|로|도)/g, '$1내일'],
  [/(^|[^가-힣])낼(?=\s|$|은|도|까지|부터)/g, '$1내일'],
  [/(^|[^가-힣])작일(?=[^가-힣]|$|은|는|에|도)/g, '$1어제'],
  [/(^|[^가-힣])(?:담\s*주|차주(?=\s*(?:[월화수목금토일]요일|일정|미팅|약속|스케줄|중|초|말|까지|부터|에\s)))/g, '$1다음 주'],
  [/(^|[^가-힣])금주(?=[^가-힣]|$|은|는|에|까지|부터|도|중)/g, '$1이번 주'],
  [/(^|[^가-힣])(?:내달|익월|담\s*달)(?=[^가-힣]|$|은|는|에|까지|부터|도|초|말)/g, '$1다음 달'],
  [/(^|[^가-힣])전월(?=[^가-힣]|$|은|는|에|도|대비)/g, '$1지난달'],
  [/(^|[^가-힣])(?:금월|당월)(?=[^가-힣]|$|은|는|에|까지|도|말|초)/g, '$1이번 달'],
  [/(^|[^가-힣])금년(?=[^가-힣]|$|은|는|에|도|말|초)/g, '$1올해'],
  [/(^|[^가-힣])전년(?=\s|$|은|는|에|도)/g, '$1작년'],
  [/스케(?:줄|쥴)/g, '일정'],
]
export function plainWords(text: string): string {
  let t = String(text ?? '')
  for (const [re, to] of DAY_WORDS) t = t.replace(re, to)
  return t
}

/**
 * D-836 다르게 부른 낱말 — '수익 · 경비 · 문서 · 자료 · 투두 · 회의 · 면담 · 사장님 · 고객사' 를 길잡이가 아는 낱말로 바꾼 꼴.
 * 그대로는 안 읽힐 때만 · **읽기만 하는 답**으로 읽힐 때만 받는다(적는 일에 쓰면 사람이 한 말이 바뀐다 — '팀 회의' 를 '팀 미팅' 으로 적지 않는다).
 */
const WORD_SWAPS: [RegExp, string][] = [
  [/수익|수입|번\s*돈/g, '매출'],
  [/경비|지출/g, '비용'],
  [/문서|자료/g, '서류'],
  [/투두|해야\s*할\s*일|할\s*거(?=\s|$)|업무(?=\s*(?:뭐|알려|보여|있))/g, '할 일'],
  [/회의|면담|만남/g, '미팅'],
  [/사장님?|대표자|대표\s*이사/g, '대표'],
  [/고객사|거래처/g, '업체'],
  [/오늘은/g, '오늘'],
  [/연락처|폰\s*번호|핸드폰\s*번호|휴대폰\s*번호/g, '전화번호'],
]
export function wordForms(text: string): string[] {
  const all = String(text ?? '')
  let t = all
  const out: string[] = []
  for (const [re, to] of WORD_SWAPS) {
    const one = all.replace(re, to)
    if (one !== all) out.push(one)
    t = t.replace(re, to)
  }
  if (t !== all && !out.includes(t)) out.push(t)
  return out
}

/** 한글 글자의 받침 번호(없으면 0 · 한글이 아니면 -1) — ㅆ = 20 · ㅄ = 18 */
function jong(ch: string): number {
  const c = (ch ?? '').charCodeAt(0) - 0xac00
  return c < 0 || c > 11171 ? -1 : c % 28
}

const ASK_NOUN = '뭐|얼마|어디|언제|누구|며칠|몇\\s*시|몇\\s*명|몇\\s*개|몇\\s*곳|몇\\s*건|무슨\\s*요일'
const SHORT_ASK: Record<string, string> = { 뭔가요: '뭐야', 뭡니까: '뭐야', 뭘까요: '뭐야', 뭘까: '뭐야', 어딘가요: '어디야', 어딥니까: '어디야', 누군가요: '누구야', 누굽니까: '누구야', 언젠가요: '언제야', 언젭니까: '언제야', 얼만가요: '얼마야', 얼맙니까: '얼마야' }

/**
 * D-835 존댓말 · 돌려 말한 끝말을 길잡이가 아는 반말 끝으로 — '알려 주세요 · 주실래요 · 주시겠어요 · 줄래' → '알려 줘',
 * '뭐예요 · 뭔가요 · 뭡니까' → '뭐야', '있나요 · 있습니까' → '있어', '했습니다' → '했어', '되나요' → '돼', '하지 마세요' → '하지 마'.
 * **말 맨 끝에서만** 바꾼다(가운데 글 · 메모 내용은 그대로) — 뜻이 같은 말끝만 · 새 규칙을 만들지 않는다(길잡이마다 존댓말을 따로 읽지 않게).
 */
export function plainSpeech(text: string): string {
  const all = String(text ?? '')
  const tail = (/[\s?.!~…]*$/.exec(all) ?? [''])[0]
  let t = all.slice(0, all.length - tail.length)
  if (t.length < 2) return all
  const swap = (re: RegExp, to: string | ((...m: string[]) => string)): boolean => {
    const next = t.replace(re, to as never)
    if (next === t) return false
    t = next
    return true
  }
  // 하지 말라는 말: '마세요 · 마십시오 · 마요 · 말아요'
  swap(/(?:마세요|마셔요|마십시오|마요|말아요)$/, '마')
  // 시키는 말: 주세요 · 주실래요 · 주시겠어요 · 주십시오 · 줄래(요) · 줘요 · 주시면 돼요 · 줘 봐
  swap(/(?:주세요|주셔요|주실래요|주시겠어요|주시겠습니까|주십시오|주시죠|주시지요|줄래요|줄래|줘요|줘라|주라|주렴|줘\s*봐요?|줘\s*보세요|주시면\s*(?:돼요|됩니다|좋겠어요|좋겠습니다|감사하겠습니다)|주면\s*(?:돼요?|좋겠어요?))$/, '줘')
  // '알려 줄 수 있어요?' 도 시키는 말 — 무엇을 해 줄 수 있냐는 물음('뭘 도와줄 수 있어')은 그대로 둔다
  if (!/(?:무엇|뭘|뭐|어떤|어떻게|언제|어디|누가|누구|왜|얼마|몇)/.test(t)) swap(/(?:줄\s*수\s*있(?:어요?|나요?|을까요?|니|습니까)|주실\s*수\s*있(?:어요|나요|을까요|습니까|으세요|으신가요))$/, '줘')
  // 뜻이 같은 시키는 말끝: '가르쳐 줘' = '알려 줘' · '적어 놔(둬) 줘' = '적어 줘' · '기록해 줘' = '적어 줘'
  swap(/가르쳐\s*줘$/, '알려 줘')
  swap(/(적어|넣어|잡아|메모해|기록해|올려|옮겨|미뤄|바꿔|저장해|표시해|체크해)\s*(?:놔|놓아|둬|두어)(?:\s*줘)?$/, '$1 줘')
  // '기록해 줘' 는 금액을 말했을 때만 '적어 줘' 와 같게('택시비 2만 원 기록해 줘' — 금액이 없으면 예전처럼 메모)
  if (/\d\s*(?:원|만|억|천)/.test(normalizeSpoken(t))) swap(/기록해\s*줘$/, '적어 줘')
  // 묻는 말: '뭐예요 · 뭐죠 · 뭐지' · '얼마인가요' · '어디입니까' · '몇 시예요' → '…야 / …이야'
  if (!swap(new RegExp(`(${Object.keys(SHORT_ASK).join('|')})$`), (m: string) => SHORT_ASK[m] ?? m))
    swap(new RegExp(`(${ASK_NOUN})(?:예요|에요|이에요|이예요|인가요|입니까|죠|지요|지|니|일까요|일까|인지요|였죠|였지|였어요|였나요)$`), (_m: string, w: string) => `${w}${jong(w.slice(-1)) > 0 ? '이야' : '야'}`)
  // 돼요 · 되나요 · 됩니까 · 될까요
  swap(/(?:돼요|되요|되나요|됩니까|되죠|되지요|될까요|되나|되니|됩니다|되는지요|되세요|되시나요|되십니까|되시죠|되는\s*(?:거죠|건가요|거예요|거야))$/, '돼')
  // 없어요 · 없습니다 · 없나요
  swap(/없(?:어요|습니다|습니까|나요|죠|지요|니|나|네요)$/, '없어')
  // 있어요 · 있습니까 · 있나요 · 있죠 → 있어('있어' 는 그대로 묻는 말이기도 하다)
  if (!swap(/있(?:어요|습니다|습니까|나요|나|니|죠|지요|는지요|네요)$/, '있어'))
    // 했어요 · 했습니다 · 받았어요 · 끝났습니다 → 했어 · 받았어 · 끝났어 — **말한 것(평서)만**. '했나요 · 받았나 · 끝났습니까 · 했죠' 는 묻는 말이라 그대로 둔다
    // (물음을 '했어' 로 바꾸면 '세무사 통화 끝났나' 가 할 일을 끝낸다 — 말한 것과 다르게 하지 않는다)
    swap(/([가-힣])(?:어요|습니다|음|네요)$/, (m: string, ch: string) => (jong(ch) === 20 ? `${ch}어` : m))
  // 이에요 · 인가요 · 입니까 · 입니다 → 이야 / 야 · 예요 · 에요 → 야
  if (!swap(/([가-힣\d])\s*(?:이에요|이예요|인가요|입니까|이죠|이지요|인지요|입니다)$/, (_m: string, ch: string) => `${ch}${jong(ch) === 0 ? '야' : '이야'}`))
    swap(/([가-힣])(?:예요|에요)$/, (m: string, ch: string) => (jong(ch) === 0 ? `${ch}야` : m))
  return t + tail
}

/**
 * D-835 뜻은 같고 말만 다른 시키는 말끝 — 그대로는 안 읽힐 때만 길잡이에 한 번 더 넣어 볼 꼴들(차례대로 · 처음 읽히는 것).
 * '켜 줘 · 띄워 줘' → '열어 줘' · '고쳐 줘 · 수정해 줘 · 변경해 줘' → '바꿔 줘' · '말해 줘' → '알려 줘' · '보고 싶어 · 봅시다' → '보여 줘' ·
 * '알고 싶어 · 궁금해' → '알려 줘' · '연기해 줘' → '미뤄 줘' · '추가해 줘' → '넣어 줘' · '써 줘' → '적어 줘' · '…해요' → '…해 줘'.
 */
export function rephrasings(text: string): string[] {
  const all = String(text ?? '')
  const tail = (/[\s?.!~…]*$/.exec(all) ?? [''])[0]
  const t = all.slice(0, all.length - tail.length)
  const out: string[] = []
  const add = (re: RegExp, ...tos: string[]) => {
    if (!re.test(t)) return
    for (const to of tos) out.push(t.replace(re, to).replace(/\s+/g, ' ').trim() + tail)
  }
  add(/(?:켜|띄워|틀어|이동해|들어가|가)\s*줘$/, '열어 줘')
  add(/(?:고쳐|수정해|변경해)\s*줘$/, '바꿔 줘')
  add(/(?:말해|얘기해|이야기해|불러|읊어)\s*줘$/, '알려 줘')
  add(/연기해\s*줘$/, '미뤄 줘')
  add(/추가해\s*줘$/, '넣어 줘')
  add(/써\s*줘$/, '적어 줘')
  add(/(?:이|가)?\s*필요(?:해요?|합니다|한데요?)$/, ' 줘')
  add(/해요$/, '해 줘')
  return out.filter((v) => v !== all)
}

/**
 * D-835 '○○ 봅시다 · 볼까요 · 볼래요 · 보자' — 보여 달라는 말일 수 있다('다음 주 일정 봅시다').
 * 만나자는 말('대표님 내일 봅시다')일 수도 있어서 — 길잡이는 이 꼴이 **한 장으로 답하는 물음**으로 읽힐 때만 받는다(화면을 열거나 바꾸는 일로는 받지 않는다).
 */
export function lookForms(text: string): string[] {
  const all = String(text ?? '')
  const tail = (/[\s?.!~…]*$/.exec(all) ?? [''])[0]
  const t = all.slice(0, all.length - tail.length)
  const m = /^(.{2,}?)(?:을|를|좀)?\s*(?:볼래요?|볼게요?|볼까요?|봅시다|보자)$/.exec(t)
  return m ? [`${m[1].trim()} 보여 줘${tail}`] : []
}

/**
 * D-835 돌려 묻는 꼴 — '오늘 일정이 어떻게 되나요'(= 어떻게 돼) · '이번 달 매출 확인해 주세요' · '오늘 일정이요 · 한솔테크 전화번호요'.
 * 알려 달라는 말로 한 번 더 읽어 본다. 길잡이는 이 꼴이 **읽기만 하는 답**으로 읽힐 때만 받는다
 * ('글자 크게 하면 어떻게 돼' 가 글자를 키우지 않게 — 무엇을 바꾸거나 화면을 옮기는 일로는 받지 않는다).
 */
export function askForms(text: string): string[] {
  const all = String(text ?? '')
  const tail = (/[\s?.!~…]*$/.exec(all) ?? [''])[0]
  const t = all.slice(0, all.length - tail.length)
  const out: string[] = []
  const how = /^(.{2,}?)(?:이|가|은|는)?\s*어떻게\s*돼$/.exec(t)
  if (how && !/(?:하면|으면|라면|다면|[가-힣]면)$/.test(how[1].trim())) out.push(`${how[1].trim()} 알려 줘${tail}`)
  const check = /^(.{2,}?)(?:을|를)?\s*(?:확인|조회|체크)\s*(?:좀\s*)?해\s*줘$/.exec(t)
  if (check) out.push(`${check[1].trim()} 알려 줘${tail}`, `${check[1].trim()} 보여 줘${tail}`)
  // 이름 뒤에 '요' 만 붙인 말(말끝 '해요 · 세요 · 어요' 는 아니다)
  const yo = /^(.{2,}?[가-힣\d])이요$/.exec(t) ?? /^(.{1,}?[^해세어아여워와줘죠네데게지까나래서요\s])요$/.exec(t)
  if (yo) out.push(`${yo[1].trim()}${tail}`, `${yo[1].trim()} 알려 줘${tail}`)
  return out.filter((v) => v !== all)
}

/**
 * D-835 '○○ 부탁해요 · 부탁드립니다' — 시킨 말이다: '○○해 줘'(메모 · 취소 · 인쇄 · 처리 …) → '○○ 알려 줘' → '○○ 보여 줘' 차례로 먼저 읽어 본다.
 * 하지 말라는 말이 섞였으면('넣지 말고 메모만 부탁해요') 알려 줘 · 보여 줘 로 바꿔 읽지 않는다.
 */
export function pleaseForms(text: string): string[] {
  const all = String(text ?? '')
  const tail = (/[\s?.!~…]*$/.exec(all) ?? [''])[0]
  const t = all.slice(0, all.length - tail.length)
  const m = /^(.*?)(?:을|를|좀)?\s*부탁(?:해요?|합니다|드려요|드립니다|드릴게요|해\s*줘)$/.exec(t)
  const head = m?.[1]?.trim()
  if (!head || head.length < 2) return []
  const out = [`${head}해 줘${tail}`]
  if (!/말고|지\s*마|지\s*말|않/.test(head)) out.push(`${head} 알려 줘${tail}`, `${head} 보여 줘${tail}`)
  return out
}

/**
 * D-835 '○○ 보고 싶어요' · '○○ 알고 싶어요 · 궁금해요' — 보여 달라 · 알려 달라는 말이다(먼저 읽어 본다 —
 * '한솔테크 메모 보고 싶어요' 가 '보고 싶어요' 라는 메모로 적히지 않게).
 */
export function wishForms(text: string): string[] {
  const all = String(text ?? '')
  const tail = (/[\s?.!~…]*$/.exec(all) ?? [''])[0]
  const t = all.slice(0, all.length - tail.length)
  const see = /^(.{2,}?)(?:을|를|이|가|좀)?\s*(?:보고\s*싶(?:어요?|습니다|은데요?|네요?)|볼\s*수\s*있(?:을까요?|어요?|나요?|습니까|어))$/.exec(t)
  if (see) return [`${see[1].trim()} 보여 줘${tail}`]
  const know = /^(.{2,}?)(?:이|가|을|를|좀)?\s*(?:알고\s*싶(?:어요?|습니다|은데요?|네요?)|궁금(?:해요?|합니다|한데요?|하네요?))$/.exec(t)
  return know ? [`${know[1].trim()} 알려 줘${tail}`] : []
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

