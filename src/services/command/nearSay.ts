/**
 * D-1121 가는 김에 들를 곳을 말로 — '내일 청주 가는데 들를 데 있어 · 한솔테크 가는 김에 들를 곳 · 청주 근처에 들를 만한 고객'.
 * 지역은 시 · 군 · 구 표(regions)에 있는 이름만 읽는다 — '내려가는데 · 가는 길에 · 출장인데' 를 지역 이름으로 읽지 않는다.
 */
import { dateOfTalk } from '../homeAsk/homeTalk'
import { areaLabel, regionSaid, type Area } from '../regions'
import { negated } from './spoken'

const STOP_AT = '(?:들를|들릴|들러\\s*볼|들러야\\s*(?:할|될|하는|되는)|들렀다\\s*올)\\s*(?:만한\\s*)?(?:데|곳|고객|업체|거래처|회사)'
const ASK = new RegExp(`${STOP_AT}|(?:가는|나가는|간)\\s*김에.{0,12}(?:고객|업체|거래처|볼\\s*(?:곳|데)|만날|누구\\s*(?:만나|볼))|(?:근처|주변)(?:에|의)?\\s*(?:있는\\s*)?(?:고객|업체|거래처)`)
const TAIL = /(?:(?:데|곳|고객|업체|거래처|회사|만날\s*사람)\s*(?:들)?\s*(?:은|는|이|가|을|를|좀)?\s*(?:있으면\s*)?(?:있(?:어|나|니|을까|는지)\S*|누구\S*(?:\s*있\S*)?|어디\S*(?:\s*있\S*)?|뭐\S*(?:\s*있\S*)?|몇\s*\S+|(?:좀\s*)?(?:알려|보여|찾아|골라|뽑아|추천해?)\s*\S+|추천)?|누구\s*(?:만나|볼까|보지)\S*)\s*[?.!~]*$/

export interface NearAsk {
  /** 말한 지역('청주' · '청주 흥덕구' · '충북') — 없으면 '' */
  place: string
  /** 그 지역 — 이름만으로 어느 곳인지 모르면('광주 · 고성 · 중구') 모르는 칸이 비어 있다 */
  area?: Area
  /** 말한 구가 있는 시들('중구') */
  cities?: string[]
  /** 가는 곳을 말했는데 시 · 군 · 구 이름이 아니다('오창 · 송도') — 고객 주소에 그 이름이 있는지 본다 */
  unread?: string
  /** 말한 날 — 없으면 '' */
  day: string
}

const GOING = /(?:^|\s)([가-힣A-Za-z0-9]{2,10}?)(?:에서|에|으로|로|까지|쪽|쪽에|쪽으로)?\s*(?:가는|갈\s|가면|가서|간\s*김에|온\s*김에|내려가|올라가|근처|주변|인데\s)/
const NOT_PLACE = /^(?:가는|나가|나가는|내려|올라|오는|오늘|내일|모레|글피|아침|점심|저녁|오전|오후|지금|혹시|거기|여기|그쪽|이쪽|그리|이리|미팅|방문|상담|외근|출장|나온|이동|고객|업체|거래처|회사|사무실|잠깐|같이|혼자|다음|이번|요일|[월화수목금토일]요일)$|(?:고|서|면|는|은|길|때|일|김에|다가)$/

export function nearAsk(text: string, today: string, /** 뺄 낱말(업체 이름) */ drop: readonly string[] = []): NearAsk | null {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length > 50 || negated(t) || !ASK.test(t) || !TAIL.test(t)) return null
  let rest = t
  for (const d of drop) if (d) rest = rest.split(d).join(' ')
  const day = dateOfTalk(rest, today) || ''
  const said = regionSaid(rest)
  const going = said ? null : GOING.exec(rest.replace(/(?:오늘|내일|모레|글피|(?:이번|다음)\s*주\s*[월화수목금토일]?(?:요일)?|[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}일|\d{1,2}\/\d{1,2})(?:에)?/g, ' '))
  const unread = going && !NOT_PLACE.test(going[1]) ? going[1] : ''
  return { ...(unread ? { unread } : {}), place: said ? areaLabel(said.area) : '', ...(said ? { area: said.area } : {}), ...(said?.cities ? { cities: said.cities } : {}), day: day >= today ? day : '' }
}
