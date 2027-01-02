/**
 * D-1120 전문가에게 넘긴 일을 말로 — '세무사한테 넘긴 일 뭐 있어'(목록) · '○○ 특허 출원 변리사 김정훈한테 맡겼어'(칸을 채운 창 · 저장은 사람이).
 * '넘겨야 돼 · 넘기라고 알려 줘' 는 할 일이고, '세무사한테 자료 보냈어 · 서류 넘겼어' 는 하던 대로(할 일 끝내기) 둔다.
 */
import type { ExpertRole } from '../../types/clientOps'
import { askish, negated } from './spoken'
import { pastDateOf } from './writeCommand'

const ROLE: readonly (readonly [RegExp, ExpertRole])[] = [
  [/세무사|회계사/, 'tax'],
  [/노무사/, 'labor'],
  [/변리사/, 'patent'],
  [/법무사/, 'law'],
]
const WHO = '(?:공인\\s*)?(?:세무사|회계사|노무사|변리사|법무사)'
const TO = '(?:님)?\\s*(?:한테|에게|께|에다|에)'
const roleIn = (t: string): ExpertRole | null => ROLE.find(([re]) => re.test(t))?.[1] ?? null

const LIST = new RegExp(`(?:${WHO}|전문가)(?:\\s*[가-힣]{2,4})?(?:${TO})?\\s*(?:들)?(?:한테|에게)?\\s*(?:넘긴|맡긴|맡겨\\s*둔|의뢰한|부탁한)\\s*(?:일|거|것|건|업무)`)
const LIST_TAIL = /(?:일|거|것|건|업무)\s*(?:들)?\s*(?:은|는|이|가|을|를|좀)?\s*(?:(?:뭐|뭐뭐)\s*(?:있|야|였|예요)\S*|있(?:어|나|니|지)\S*|몇\s*\S+|어떻게\s*\S+(?:\s*\S+)?|어디까지\s*\S+|알려\s*\S*|보여\s*\S*|목록|정리해\s*\S*|소식\s*\S*)?\s*[?.]*$/

/** 넘긴 일 묻기 — 맡는 분을 말했으면 그 갈래만. 아니면 null */
export function handedAsk(text: string): { role: ExpertRole | null } | null {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length > 46 || negated(t) || !LIST.test(t)) return null
  const at = t.search(LIST)
  return LIST_TAIL.test(t.slice(at)) ? { role: roleIn(t) } : null
}

const GAVE = /(?:넘겼|맡겼|의뢰했|의뢰\s*드렸|부탁했|부탁\s*드렸)(?:어요?|지|음|다|습니다|네|거든요?)?\s*[.!~]*$|(?:넘긴|맡긴|의뢰한|부탁한)\s*(?:걸로|것으로|거로)\s*(?:좀\s*)?(?:적어|기록해|남겨)\s*(?:줘|주세요|둬|놔)?\s*[.!~]*$|(?:넘겨|맡겨|의뢰해)\s*(?:줘|주세요)\s*[.!~]*$/
const SURNAME = /^[김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국은편용][가-힣]{2}$/
const NOT_NAME = /(?:금|료|비|서|권|법|건|일|원|청구|신고|등기|출원|계약|검토|변경|업무|회사|대표|대표님|이번|지난|하고|해서|공제|감면|설립|사업|을|를|는)$/
const isName = (w: string): boolean => SURNAME.test(w) && !NOT_NAME.test(w)
const WHEN = /(?:오늘|어제|그저께|그제|엊그제|방금|아까|지난\s*주|저번\s*주|지난\s*달|(?:지난|저번)\s*[월화수목금토일]요일|[월화수목금토일]요일|\d{1,2}월\s*\d{1,2}일|\d{1,2}일)(?:에|날)?/g

export interface HandedSaid {
  role: ExpertRole
  name: string
  what: string
  /** 넘긴 날(말했을 때) */
  on: string
}

/** '○○ 특허 출원 변리사 김정훈한테 맡겼어' — 업체 이름은 부르는 쪽이 안다(`drop` 은 뺄 낱말) */
export function handedSaid(text: string, drop: readonly string[], today: string): HandedSaid | null {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length > 60 || /\?/.test(t) || negated(t) || askish(t) || !GAVE.test(t)) return null
  const who = new RegExp(`(?:(?<![가-힣])([가-힣]{2,4})\\s+)?${WHO}(?:님)?(?:\\s+([가-힣]{2,4}?)(?:님|씨)?)?\\s*(?:한테|에게|께|에다)`).exec(t)
  if (!who) return null
  const role = roleIn(who[0])
  if (!role) return null
  const name = who[2] && !NOT_NAME.test(who[2]) ? who[2] : who[1] && isName(who[1]) ? who[1] : ''
  const gone = new Set(drop.flatMap((d) => d.replace(/\(주\)|㈜|주식회사/g, ' ').split(/\s+/)).filter(Boolean))
  const rest = `${t.slice(0, who.index)} ${who[1] && who[1] !== name ? who[1] : ''} ${t.slice(who.index + who[0].length)}`
    .replace(GAVE, ' ')
    .replace(WHEN, ' ')
    .split(/\s+/)
    .filter((w) => w && !gone.has(w) && ![...gone].some((g) => g.length >= 2 && w.startsWith(g) && w.length - g.length <= 2))
    .join(' ')
  const what = rest
    .replace(/(?:을|를)(?=\s|$)/g, '')
    .replace(/(?:^|\s)(?:그|이|저|좀|건|일|업무|관련|관련해서|내가|제가|우리가|지금|이미|벌써|다)(?=\s|$)/g, ' ')
    .replace(/\s*(?:건|업무)$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  const on = pastDateOf(t, today)?.date ?? ''
  // 서류 · 자료를 건넨 것은 일을 맡긴 것이 아니다 — 하던 대로(적어 둔 할 일 끝내기)
  if (!what || /^(?:서류|자료|파일|명함|연락처|사본)(?:들)?$|(?:서류|자료|파일|증명서?|등록증|명부|제표|통장\s*사본)$/.test(what)) return what ? null : { role, name, what: '', on }
  return { role, name, what: what.slice(0, 60), on }
}
