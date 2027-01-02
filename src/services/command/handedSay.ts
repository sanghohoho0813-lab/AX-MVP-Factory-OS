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

const GAVE = /(?:넘겼|맡겼|맡겨\s*(?:놨|뒀|두었|놓았)|의뢰했|의뢰\s*드렸|부탁했|부탁\s*드렸)(?:어요?|지|음|다|습니다|네|거든요?)?\s*[.!~]*$|(?:넘긴|맡긴|의뢰한|부탁한)\s*(?:걸로|것으로|거로)\s*(?:좀\s*)?(?:적어|기록해|남겨)\s*(?:줘|주세요|둬|놔)?\s*[.!~]*$|(?:넘겨|맡겨|의뢰해)\s*(?:줘|주세요)\s*[.!~]*$/
const SURNAME = /^[김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국은편용][가-힣]{2}$/
const NOT_NAME = /(?:금|료|비|서|권|법|건|일|원|청구|신고|등기|출원|계약|검토|변경|업무|회사|대표|대표님|이번|지난|하고|해서|공제|감면|설립|사업|을|를|는)$/
const isName = (w: string): boolean => SURNAME.test(w) && !NOT_NAME.test(w)
const WHEN = /(?:(?:오늘|어제|그저께|그제|엊그제|엊그저께)\s*(?:아침|점심|오전|오후|저녁|밤|새벽)?|아침|점심때|오전|오후|저녁|방금|아까|(?:지지난|지난|저번|이번)\s*(?:주|달)(?:\s*(?:[월화수목금토일]요일|\d{1,2}일))?|(?:지난|저번)\s*[월화수목금토일]요일|[월화수목금토일]요일|(?:(?:19|20)\d{2}년\s*)?\d{1,2}월(?:\s*\d{1,2}일)?|\d{1,2}\/\d{1,2}|(?:\d{1,2}\s*일|\d{1,2}\s*주|일주일|한\s*주|두\s*주|하루|이틀|사흘|나흘|닷새|열흘|보름|한\s*달|두\s*달|며칠)\s*전|\d{1,2}일|재작년|작년|지난해|올해|연말|연초|지난번|저번|얼마\s*전)(?:에|날)?(?=\s|$)/g

/** 건넨 물건 · 부탁한 한마디 — 일을 맡긴 것이 아니다(적어 둔 할 일을 끝낸 말일 수 있어 하던 대로 둔다) */
const HANDED_THING = /(?:서류|자료|파일|사본|명함|연락처|증명서?|증명원|등록증|명부|제표|대장|명세서?|계산서|영수증|내역서?|계약서|인감|도장|인증서|비밀\s*번호|비번|잔금|계약금|수수료|견적서?|회의|미팅|상담|통화|전화|답변?|회신|연락|확인)(?:들)?$/

export interface HandedSaid {
  role: ExpertRole
  name: string
  what: string
  /** 넘긴 날(말했을 때) */
  on: string
  /** 때를 말했는데 어느 날인지 모르겠다('지난주에') — 창이 넘긴 날을 묻는다 */
  askOn?: true
}

/** '○○ 특허 출원 변리사 김정훈한테 맡겼어' — 업체 이름은 부르는 쪽이 안다(`drop` 은 뺄 낱말) */
export function handedSaid(text: string, drop: readonly string[], today: string): HandedSaid | null {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length > 60 || /\?/.test(t) || negated(t) || askish(t) || !GAVE.test(t)) return null
  // '아직 안 맡겼어 · 못 넘겼어' 는 넘긴 것이 아니다
  if (/(?:^|\s)(?:안|못)\s*(?:넘|맡|의뢰|부탁)/.test(t)) return null
  const plain = t.replace(WHEN, ' ').replace(/\s+/g, ' ').trim()
  const who = new RegExp(`(?:(?<![가-힣])([가-힣]{2,4})\\s+)?${WHO}(?:님)?(?:\\s+([가-힣]{2,4}?)(?:님|씨)?)?\\s*(?:한테|에게|께|에다)`).exec(plain)
  if (!who) return null
  const role = roleIn(who[0])
  if (!role) return null
  const name = who[2] && !NOT_NAME.test(who[2]) ? who[2] : who[1] && isName(who[1]) ? who[1] : ''
  // '한솔테크가 · 대표님이 직접 세무사한테 맡겼어' 는 내가 넘긴 일이 아니다
  if (/(?:대표님?|사장님?|고객님?|업체|거기|그쪽|회사)(?:이|가|께서|에서|쪽에서)(?=\s)/.test(t) || drop.some((d) => d.trim().length >= 2 && new RegExp(`${d.replace(/\(주\)|㈜|주식회사/g, '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:이|가|에서|께서)(?=\\s)`).test(t))) return null
  const gone = new Set(drop.flatMap((d) => d.replace(/\(주\)|㈜|주식회사/g, ' ').split(/\s+/)).filter(Boolean))
  const rest = `${plain.slice(0, who.index)} ${who[1] && who[1] !== name ? who[1] : ''} ${plain.slice(who.index + who[0].length)}`
    .replace(GAVE, ' ')
    .split(/\s+/)
    .filter((w) => w && !gone.has(w) && ![...gone].some((g) => g.length >= 2 && w.startsWith(g) && w.length - g.length <= 2))
    .join(' ')
  const what = rest
    .replace(/(?:을|를)(?=\s|$)/g, '')
    .replace(/(?:^|\s)(?:그|이|저|좀|건|일|업무|관련|관련해서|내가|제가|우리가|우리|저희|아는|잘|지금|이미|벌써|다|또|직접)(?=\s|$)/g, ' ')
    .replace(/(?:\s*(?:좀\s*)?(?:해|봐|검토해|진행해|처리해|맡아)?\s*(?:달라고|주라고|보라고|하라고))$/, '')
    .replace(/(?<=[가-힣]{2})도$/, '')
    .replace(/\s*(?:건|업무)$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  const on = pastDateOf(t, today)?.date ?? ''
  const when = !on && new RegExp(WHEN.source).test(t) && !/오늘|방금|아까/.test(t) ? ({ askOn: true } as const) : {}
  // 서류 · 자료를 건넨 것은 일을 맡긴 것이 아니다 — 하던 대로(적어 둔 할 일 끝내기)
  if (!what) return { role, name, what: '', on, ...when }
  if (HANDED_THING.test(what)) return null
  return { role, name, what: what.slice(0, 60), on, ...when }
}
