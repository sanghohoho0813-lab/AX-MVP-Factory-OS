/**
 * D-1079 올해 달라진 것을 묻는 말 — '올해 최저임금 얼마야 · 국민연금 몇 프로야 · 프리랜서 3.3% 바뀌었어? · 올해 뭐 달라졌어 · ○○한테 해당되는 달라진 거 뭐야'.
 *
 * 규칙 답이 없어 AI 로 넘어가면 지난해 숫자로 답했다(AI 는 올해 고시를 모른다). 여기서는 말만 가리고, 답은 `yearNews` 표(공식 문서로 확인한 것)에서 그대로 읽는다.
 * 받지 않는 것: 계산해 달라는 말('월급 300 이면 4대보험 얼마') · 그 회사가 되는지('육아휴직 쓰면 얼마 받아' · '창업감면 돼?') · 적고 넣는 말 · 내가 쓴 돈('4대보험 얼마 냈어') — 예전 길 그대로.
 */
import { newsAsked, newsInYear, newsOf, type NewsId } from '../yearNews'

export interface NewsAsk {
  /** 물은 것 — 비면 올해 달라진 것 모두 */
  ids: NewsId[]
  clientId?: string
  /** D-1108 직원 수가 늘면 챙길 것을 물었다 — 말한 직원 수(안 말했으면 0) */
  staff?: number
  /** D-1109 주주총회 · 임원 임기를 물었다 */
  agm?: 'meet' | 'term'
}

/** 바뀌었는지 · 올해 값을 묻는 말 */
const CHANGED = /바뀌|바뀐|바꼈|달라진|달라졌|달라지|변경|개정|올랐|오른|올라|인상|내렸|내린/
const RATE = /(?:요율|보험료율|세율|몇\s*(?:%|퍼센트|프로)|얼마)(?:\s*(?:야|이야|예요|지|인가|인지|떼|떼야|로|라고))?/
/** 시킨 말 · 적는 말 · 남의 이야기 — 여기서 받지 않는다 */
const NOT = /(?:넣어|적어|써|만들어|보내|옮겨|미뤄|바꿔|뽑아|올려|추가해|등록해|계산해|기억해)\s*(?:줘|주|놔|둬)|썼|냈|나갔|들어왔|받았|대본|릴스|스레드|블로그|콘텐츠|글감|일정|할\s*일|메모|계산|설계/
/** 돈을 말했으면 계산이다(3.3% · 2027년 은 돈이 아니다) */
const MONEY = /\d[\d,.]*\s*(?:만|억|천|원)|월급|연봉|급여\s*\d/
const LIST = /(?:올해|새해|금년|2027\s*년?|내년|이번\s*해|1월)\s*(?:부터|에|에는|들어)?\s*(?:새로\s*)?(?:뭐|뭘|뭐가|무엇이|어떤\s*게|제도|법|세법|기준)?\s*(?:이|가|은|는|도)?\s*(?:새로\s*)?(?:뭐가|뭐)?\s*(?:바뀌|바뀐|달라진|달라졌|달라지|변경된|개정된)|(?:바뀐|달라진|달라지는|바뀌는|개정된)\s*(?:제도|법|세법|기준|것|거|점|내용)/
const ASKS = /(?:뭐|뭘|무엇|있어|있나|알려|보여|정리|궁금|얼마|몇|\?|야|어|나|지|까|줘)$|\?/

export function newsAsk(text: string, today: string, named: readonly string[] = []): NewsAsk | null {
  if (!newsInYear(today)) return null
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 4 || t.length > 45 || NOT.test(t) || MONEY.test(t) || named.length > 1) return null
  const ids = newsAsked(t, today).map((n) => n.id)
  const client = named[0]
  if (!ids.length) return LIST.test(t) && ASKS.test(t) ? { ids: [], ...(client ? { clientId: client } : {}) } : null
  // 업체를 짚은 물음은 '달라진 것' 을 물었을 때만 — '○○ 승계 어떻게 돼 가' 는 그 업체 일이다
  if (client && !LIST.test(t)) return null
  const first = ids[0]
  const plain = first === 'minwage' || first === 'insure' || first === 'duru' || first === 'freelance'
  // 늘 묻는 숫자(최저임금 · 4대보험 · 프리랜서)는 '얼마 · 몇 %' 만으로도 · 나머지는 '바뀐 것' 을 물었을 때만
  if (!(CHANGED.test(t) || (plain && RATE.test(t)) || (first === 'minwage' && /^(?:올해|2027\s*년?|새해)?\s*최저\s*(?:임금|시급)(?:은|이|을|를)?\s*(?:알려\s*줘|뭐야|어떻게\s*돼)?\??$/.test(t)) || ((first === 'kosme' || first === 'semas' || first === 'aijob') && /언제/.test(t)) || (first === 'aijob' && /(?:뭐|알려|어떤|마감|신청|모집)/.test(t)))) return null
  if (/작년|지난해|2026|2025|내년|2028/.test(t) && !CHANGED.test(t)) return null
  return { ids: plain ? ids.filter((x) => ['minwage', 'insure', 'duru', 'freelance'].includes(x)) : [first], ...(client ? { clientId: client } : {}) }
}
export const newsHeard = (a: NewsAsk): string => (a.agm === 'term' ? '임원 임기' : a.agm ? '정기 주주총회' : a.staff !== undefined ? `직원 ${a.staff ? `${a.staff}명부터` : '수에 따라'} 챙길 것` : a.ids.length ? `올해 ${a.ids.map((id) => newsOf(id).name).join(' · ')}` : '올해 달라진 것')

/** '고객들한테 올해 달라진 거 알려 줘 · 거래처에 최저임금 오른 거 보내자' — 여러 고객에게 알리는 창을 연다 */
export function newsTellAsk(text: string, today: string): boolean {
  if (!newsInYear(today)) return false
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[.!~?]+$/, '')
  if (t.length > 50 || !/(?:고객|거래처|업체|대표님)(?:들|분들)?\s*(?:모두|전부|다)?\s*(?:한테|에게|께|에)/.test(t)) return false
  if (!/(?:알려|알리|보내|보낼|안내|돌리|돌려)/.test(t) || /일정|할\s*일|릴스|스레드|대본|블로그/.test(t)) return false
  return LIST.test(t) || (newsAsked(t, today).length > 0 && CHANGED.test(t))
}
