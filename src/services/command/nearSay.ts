/**
 * D-1121 가는 김에 들를 곳을 말로 — '내일 청주 가는데 들를 데 있어 · 한솔테크 가는 김에 들를 곳 · 청주 근처에 들를 만한 고객'.
 * 지역 이름은 지어내지 않고 말한 낱말 그대로 넘긴다 — 그 이름의 시 · 군 · 구에 고객이 있는지는 실행할 때(listRun) 본다.
 */
import { dateOfTalk } from '../homeAsk/homeTalk'
import { negated } from './spoken'

const STOP_AT = '(?:들를|들릴|들러\\s*볼|들렀다\\s*올)\\s*(?:만한\\s*)?(?:데|곳|고객|업체|거래처|회사)'
const ASK = new RegExp(`${STOP_AT}|(?:가는|나가는|간)\\s*김에.{0,10}(?:고객|업체|거래처|볼\\s*(?:곳|데)|만날)|(?:근처|주변)(?:에|의)?\\s*(?:있는\\s*)?(?:고객|업체|거래처)`)
const TAIL = /(?:데|곳|고객|업체|거래처|회사|만날\s*사람)\s*(?:들)?\s*(?:은|는|이|가|을|를|좀)?\s*(?:있(?:어|나|니|을까|는지)\S*|누구\S*(?:\s*있\S*)?|어디\S*(?:\s*있\S*)?|뭐\S*(?:\s*있\S*)?|몇\s*\S+|(?:좀\s*)?(?:알려|보여|찾아|골라|뽑아)\s*\S+)?\s*[?.!~]*$/
/** 지역 이름 뒤에 오는 말 */
const PLACE = /([가-힣]{2,4}?)(?:시|군)?(?:\s+([가-힣]{1,4}구))?\s*(?:쪽)?\s*(?:에|으로|로)?\s*(?:가는데|가는\s*김에|갈\s*건데|갈\s*때|갈\s*일|가면|가서|간\s*김에|근처|주변|쪽에|에\s*들를|들를|들릴|들러)/
const NOT_PLACE = /^(?:김에|가는|나가는|오늘|내일|모레|글피|다음|이번|지금|혹시|거기|여기|그쪽|이쪽|미팅|방문|나가|외근|출장|고객|업체|거래처|요일|[월화수목금토일]요일|아침|점심|저녁|오전|오후)$/

export interface NearAsk {
  /** 말한 지역('청주' · '청주 흥덕구') — 없으면 '' */
  place: string
  /** 말한 날 — 없으면 '' */
  day: string
}

export function nearAsk(text: string, today: string, /** 뺄 낱말(업체 이름) */ drop: readonly string[] = []): NearAsk | null {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length > 50 || negated(t) || !ASK.test(t) || !TAIL.test(t)) return null
  let rest = t
  for (const d of drop) if (d) rest = rest.split(d).join(' ')
  const day = dateOfTalk(rest, today) || ''
  rest = rest.replace(/(?:오늘|내일|모레|글피|(?:이번|다음)\s*주\s*[월화수목금토일]?(?:요일)?|[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\/\d{1,2})(?:에)?/g, ' ').replace(/\s+/g, ' ').trim()
  const m = PLACE.exec(rest)
  const name = m && !NOT_PLACE.test(m[1]) ? [m[1], m[2] ?? ''].filter(Boolean).join(' ') : ''
  return { place: name, day: day >= today ? day : '' }
}
