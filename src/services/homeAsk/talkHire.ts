/**
 * D-1107 상담에서 들은 말 → 누구를 · 언제 · 몇 명(채용 · 정규직 전환 · 육아휴직 계획).
 *
 * 말하기 대본은 '청년은 언제쯤 · 몇 분을 뽑으실 생각이세요?' 라고 묻게 해 놓고, 들은 답은 메모 글 속에만 있었다 —
 * 그래서 뽑기 전에 신청해야 하는 지원금을 알려 드릴 때를 놓쳤다.
 *
 * 읽은 것은 고객 글의 첫 문장('3월에 청년 2명을 뽑으실 계획이라고 하셔서')이 되므로 **틀리게 읽느니 비워 둔다.**
 * 그래서 '이 말이 있으면 안 된다' 가 아니라 **아는 꼴일 때만 받는다** — 마디를 낱말 조각(때 · 수 · 사람 · 하겠다는 말 · 군말)으로 나누고,
 * 때와 수는 '뽑는다' 는 말까지 모르는 낱말이 하나도 끼지 않았을 때만 그 계획의 것으로 친다.
 *   '청년 한 명 뽑으신대 미팅은 2월 10일' → '미팅은' 이 끼었다 → 때는 비운다.
 * 바로 뒤 마디는 때 · 수 · 군말만 있을 때 이어 읽는다('… 뽑으신대, 3월쯤' 은 받고 '… 뽑을 계획. 주주 3명' 은 받지 않는다).
 * 규칙으로 읽는다(AI 아님).
 */
import { otherStaff, planKindOf, type HireSaid } from '../hirePlanShape'
import type { QuestionKey } from '../scenarioAnswers'
import { dateOfTalk } from './homeTalk'

export type { HireSaid }

const pad = (n: number) => String(n).padStart(2, '0')
const addMonths = (today: string, n: number): string => {
  const t = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + n
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`
}
const NATIVE: Record<string, number> = { 하나: 1, 한: 1, 두: 2, 둘: 2, 세: 3, 석: 3, 셋: 3, 네: 4, 넉: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 }
const NATIVE_RE = '하나|다섯|여섯|일곱|여덟|아홉|한|두|둘|세|석|셋|네|넉|넷|열'

/* ------------------------------------------------------------------ */
/* 낱말 조각                                                            */
/* ------------------------------------------------------------------ */

type Tok =
  /** 때 — 값이 비면 '때를 말했는데 하나로 못 정함'(상반기 · 3~4월) */
  | { t: 'when'; v: string }
  /** 몇 명 — 비면 '수를 말했는데 하나로 못 정함'(2~3명 · 최대 3명) */
  | { t: 'count'; n: number | null }
  | { t: 'who'; topic: boolean }
  /** 앞으로 하겠다는 말 */
  | { t: 'act'; s: string }
  /** 때를 옮긴다는 말(미루신대 · 당긴대) */
  | { t: 'move' }
  /** 채용 · 입사 · 출근 — 뒤에 예정 · 계획 · 확정이 오면 하겠다는 말이 된다 */
  | { t: 'noun' }
  | { t: 'due' }
  | { t: 'f' }
  | { t: 'x'; s: string }

type Kind = 'hire' | 'convert' | 'leave'

const at = (re: RegExp, s: string, i: number): RegExpExecArray | null => {
  re.lastIndex = i
  return re.exec(s)
}
const sticky = (src: string) => new RegExp(src, 'y')

const YEAR = `(?:(20\\d{2})\\s*년|['\u2018\u2019]?(\\d{2})\\s*년(?!\\s*(?:차|째|동안|간|뒤|후|전))|(내후년|내년|명년|올해|금년)(?:에|엔|도)?)?`
const W_RANGE = sticky(`${YEAR}\\s*\\d{1,2}\\s*월?\\s*(?:초|중순|말)?\\s*(?:[~\\-\u2013]|에서|부터|이나|또는|혹은)\\s*\\d{1,2}\\s*월(?:\\s*(?:까지|사이))?(?!\\s*로)`)
const W_DAY = sticky(`${YEAR}\\s*(\\d{1,2})\\s*월\\s*(\\d{1,2})\\s*일`)
const W_SLASH = sticky('(\\d{1,2})\\s*\\/\\s*(\\d{1,2})(?![\\d/])')
const W_MONTH = sticky(`${YEAR}\\s*(\\d{1,2})\\s*월(?:달)?(?!\\s*(?:분(?!들?[은이을께])|치|매출|급여|월급|실적|결산|출산|부가세|법인세|마감))`)
const W_NEXT = sticky('(다다음\\s*달|다음\\s*달|담달|내달|이번\\s*달|이달)')
const W_AFTER_N = sticky(`(?:(\\d{1,2})\\s*(?:개월|달)|(${NATIVE_RE})\\s*달)\\s*(?:뒤|후|있다가)`)
const W_NEAR = sticky('(?:이번|다음|다다음)\\s*주\\s*(?:[월화수목금토일](?:요일)?)?|내일|모레|글피|\\d+\\s*주\\s*(?:뒤|후)')
const W_VAGUE = sticky('상반기|하반기|연말|연초|연내|올해\\s*안에?|올해|내후년|내년|명년|[1-4]\\s*분기|(?:올|내년)?\\s*(?:봄|여름|가을|겨울)(?:\\s*방학)?|설(?=\\s|에|$)|추석|반년|한\\s*두\\s*달|두\\s*세\\s*달|서너\\s*달|조만간|곧|나중에|언젠가|\\d{1,2}\\s*(?:개월|달)\\s*(?:안|이내|내)')
/** '3월 전에 · 3월 이후 · 3월 지나고' — 그달이 아니다 */
const W_NOT_IT = sticky('\\s*(?:되기\\s*)?(?:전(?!환)|이전|이후|지나|넘어|넘겨|까지는)')
const WHEN_TAIL = sticky('\\s*(?:초|중순|말|쯤|경|즈음|무렵|중으로|중에|안에|중)(?![가-힣]*(?:\\d))')

const C_RANGE = sticky(`(?:${NATIVE_RE}|\\d{1,2})\\s*(?:명\\s*)?(?:[~\\-\u2013,·]|에서|이나|또는)\\s*(?:${NATIVE_RE}|\\d{1,2})\\s*(?:명|사람|분)|한\\s*두\\s*(?:명|사람|분)|두\\s*세\\s*(?:명|사람|분)|(?:한두|두세|서너|너댓|네댓|대여섯|몇|여러)\\s*(?:명|사람|분)`)
/** 지금 있는 사람 수 — '5명 중 2명 · 직원 12명에서' */
const C_OF = sticky('(?:약|총|현재|지금)?\\s*\\d{1,3}\\s*(?:명|분)\\s*(?:중에서?|중|가운데)')
const C_NOW = sticky('(?:현재|지금|총|기존)\\s*\\d{1,3}\\s*명')
const C_ONE = sticky(`(최대|많으면|최소|적어도|많아야)?\\s*(?:약\\s*)?(?:(\\d{1,2})|(${NATIVE_RE}))\\s*(?:명|사람|분(?![기위야할석]))(?:\\s*(이상|까지|넘게|이하|미만|안팎|내외))?`)

const WHO_TOPIC: Record<string, RegExp> = {
  hireYouth: sticky('청년|신입\\s*(?:사원|직원)?|사회\\s*초년생?|20\\s*대|만?\\s*(?:1[89]|2\\d|3[0-4])\\s*세'),
  hireSenior: sticky('(?:만\\s*)?[6-7]\\d\\s*세(?:\\s*이상)?|60\\s*대|고령자?|어르신|시니어(?:\\s*인턴십?)?|노인'),
  hireWoman: sticky('경력\\s*단절(?:\\s*된)?(?:\\s*여성)?|경단녀'),
  hireDisabled: sticky('장애인'),
  hireAny: sticky('(?!)'),
  contract: sticky('계약직|기간제|비정규직?'),
  childcare: sticky('육아\\s*휴직자?|육휴|출산\\s*휴가'),
}
const WHO_ANY = sticky('(?:여|남)?직원|청년|신입\\s*(?:사원|직원)?|장애인|경력\\s*단절(?:\\s*된)?(?:\\s*여성)?|경단녀|시니어|(?:만\\s*)?[6-7]\\d\\s*세(?:\\s*이상)?|60\\s*대|경력(?=\\s*\\d)|(?:외국인\\s*)?근로자|사원|사람|인원|인력|대체\\s*인력|알바생?|아르바이트생?|경력(?:자|직)|생산직|사무직|현장직|영업직|영업\\s*사원|(?:배달\\s*|운전\\s*)?기사(?:님)?|매니저|디자이너|연구원|개발자|간호사|요양\\s*보호사|미용사|조리사|강사|인턴|파트타이머|여성(?:분)?|남성(?:분)?|고졸|대졸|정규직|계약직|기간제|분(?=[을이은도\\s]|$)|30\\s*대|40\\s*대|50\\s*대')

/** 지금 · 지난 일이 아니라 앞으로 하겠다는 말 */
const ACT: Record<Kind, RegExp> = {
  hire: sticky(
    '뽑(?:는데|고)\\s*$|뽑아\\s*볼[가-힣]*|증원\\s*(?:예정|계획)[가-힣]*|모(?:실(?!\\s*(?:지|때))|시기로|신대)[가-힣]*|쓰(?:신대|실(?!\\s*(?:지|때|수))|기로|고\\s*싶)[가-힣]*|뽑(?:을(?!\\s*(?:지|까|때|경우|수록))|는(?!\\s*(?:데|게|것이?|건|동안|중에))|으려|으실(?!\\s*(?:지|때|경우))|으신(?:대|다)|으시(?!라|도록|면|길|는\\s*(?:게|것이?|편))|기로|고\\s*싶|아야|겠|자)[가-힣]*' +
      '|(?:채용|충원|고용|영입)\\s*(?:을|은|도)?\\s*(?:더\\s*|새로\\s*)?(?:할(?!\\s*(?:지|까|때|경우|수록))|하려|하실(?!\\s*(?:지|때|경우))|하기로|하고\\s*싶|해야|한다|한대|하신(?:대|다))[가-힣]*' +
      '|구인\\s*(?:중|공고|글)[가-힣]*|(?:채용|충원|모집)\\s*중(?!\\s*(?:단|지|사고))[가-힣]*|(?:모집|충원)(?:하|한|할)[가-힣]*' +
      '|구(?:할|하려|하는(?!\\s*데)|하고|하신(?:대|다)|한대|한다|해야|하기로|해요)[가-힣]*|들(?:일(?!\\s*(?:지|까))|이려|이신대)[가-힣]*|늘(?:릴(?!\\s*(?:지|까))|리려|린대|리신대)[가-힣]*' +
      '|들어오(?:신대|실|기로|는)[가-힣]*|들어온(?:대|다)[가-힣]*|나오기로[가-힣]*|(?:출근|입사)(?:한대|한다|하신대|할|하실|하기로)[가-힣]*',
  ),
  convert: sticky(
    '(?:정규직|무기\\s*계약직?)\\s*(?:으로|로)?\\s*(?:바꾸(?:려|실|신(?:대|다)|기로|고\\s*싶|겠)|바꿀|바꾼(?:대|다)|바꿔\\s*(?:준|줄|주실|주신(?:대|다)|주기로|줘야|야)|전환\\s*(?:을|은)?\\s*(?:할|하려|하실|하신(?:대|다)|한(?:대|다)|하기로|해야|하고\\s*싶|시켜\\s*(?:준|줄|주신|주실)|시킬|예정|계획)|올(?:릴|리려|리신(?:대|다)|리기로|려\\s*(?:준|줄|주신|주실))|시(?:킬|켜\\s*(?:준|줄|주신|주실))|돌(?:릴|리려|리신(?:대|다)|린대|리기로))[가-힣]*' +
      '|정규직\\s*(?:으로|로)?',
  ),
  leave: sticky(
    '(?:쓸(?!\\s*(?:지|까|때))|쓴(?:대|다)|쓰(?:신(?:대|다)|실|려|겠|기로|고\\s*싶)|들어(?:간(?:대|다)|갈|가신(?:대|다)|가려|가는|가기로|가실)|간(?:대|다)|가(?:신대|실|기로|려)|갈(?!\\s*(?:지|까))|시작(?!\\s*(?:했|하셨))|신청(?:한|하신)\\s*(?=직원|분|사람))[가-힣]*',
  ),
}
/** 정규직이라는 말만 있고 바꾼다는 말이 뒤에 떨어져 있는 꼴('정규직으로 3월에 바꿔 주신대') */
const CONVERT_BARE = sticky('(?:바꾸(?:려|실|신(?:대|다)|기로)|바꿀|바꾼(?:대|다)|바꿔\\s*(?:준|줄|주실|주신(?:대|다)|주기로|야)|전환\\s*(?:할|하려|하실|하신(?:대|다)|한(?:대|다)|하기로|해야|예정|계획)|올(?:릴|리신대)|시(?:킬|켜\\s*(?:준|줄|주신))|돌(?:릴|리신대))[가-힣]*')
const MOVE = sticky('(?:미루|미뤄|미룬|미뤘|늦추|늦춰|늦춘|연기|당기|당겨|당긴|옮기|옮겨|옮긴|바뀌|바뀐|변경|줄이|줄여|줄인|늘리|늘려|늘린)[가-힣]*')
const NOUN = sticky('채용|입사|출근|충원|고용(?!\\s*(?:보험|센터|지원|유지|증가|안정|부담))')
/** 마음을 접었다는 말이 섞였으면 계획으로 적지 않는다(적어 둔 계획이 그대로인지만 묻는다) */
const DROP = /접(?:으|었|기로|는|을)|철회|보류|무산|중단|취소|포기|물거품|엎/
const DUE = sticky('(?:예정|계획(?!서)|확정|목표|말씀)[가-힣]*')
/** 낱말 처음에서만 군말로 치는 것 */
const FILL = sticky(
  '(?:대표님?|사장님|원장님|이사장님)(?:이|은|께서|도)?(?:\\s*(?:말씀으로는|말로는))?(?=\\s|$)|(?:주방|매장|경리|총무|영업|생산|현장|사무|관리|물류|배송|회계|디자인|개발|용접|포장|남자|여자|새|젊은)(?:\\s*(?:담당|쪽))?(?=\\s)|상시\\s*근로자|그래도|나머지|남은|마저|결국|결국엔|지금(?=\\s)|그\\s*(?:뒤|전|후)에|(?:뒤|후)에(?=\\s)|올(?=\\s)|이하로?|넘으신|정년\\s*퇴직하신|더|새로|추가로?|또|급하게|급히|빨리|우선|일단|먼저|각각|모두|다(?=\\s)|혹시|약|꼭|직접|상시|신규|이제|다시|정도|쯤|늦어도|빠르면|주말에|쓸(?=\\s)|파트타임으로|풀타임으로|그리고|근데|그래서|수습|중순|초(?=\\s|에|쯤|부터|$)|말(?=\\s|에|쯤|부터|까지|$)|시기는|시기|인원은|일정은|있(?:음|다|으|대|습|어)[가-힣]*|생각(?:이|하|중|임|인)?[가-힣]*|거(?:래|라|야|예|고|임|다)?[가-힣]*|것\\s*같[가-힣]*|싶[가-힣]*|하(?:신|실|고|심|겠|려|셨|기로|시|자)[가-힣]*|하심|한(?:대|다)[가-힣]*|할|함|임|된(?:대|다)[가-힣]*|된다고|됨|이(?:래|라고|시래|심|신데|에요|야)[가-힣]*|예요|이고|래요?|쓴대[가-힣]*|말씀[가-힣]*|(?:\\d{1,2}|한|두|세)\\s*(?:개월|년|달)(?:\\s*(?:간|동안|짜리|정도))?|공고[가-힣]*|확정[가-힣]*|예정[가-힣]*',
)
/** 아는 낱말 바로 뒤에 붙는 말 */
const PART = sticky('(?:에나|에야|으로부터|에서부터|부터는|부터|까지|으로|에게|에는|에서|께서|이라도|이랑|이나|이고|이며|입니다|이에요|예요|이래요?|래요|래|하고|정도|쯤|경|로|에|엔|은|는|이|가|을|를|도|만|의|랑|와|과|씩|님|들|째)')
const MARK = sticky('[\\s()\\[\\]:~\\-\u2013\u2014/,+&*\u00b7\u2022"\'\u2018\u2019\u201c\u201d]+')

function tokens(s: string, kind: Kind, q: QuestionKey, today: string): Tok[] {
  const out: Tok[] = []
  const year = (y4?: string, y2?: string, word?: string): number | null => {
    const now = Number(today.slice(0, 4))
    if (y4) return Number(y4)
    if (y2) return 2000 + Number(y2)
    return word === '내후년' ? now + 2 : word === '내년' || word === '명년' ? now + 1 : word ? now : null
  }
  const put = (v: string, end: number): number => {
    const not = at(W_NOT_IT, s, end)
    out.push({ t: 'when', v: not ? '' : v })
    if (not) return end + not[0].length
    const tail = at(WHEN_TAIL, s, end)
    return tail ? end + tail[0].length : end
  }
  let i = 0
  /** 바로 앞이 아는 낱말이라 조사가 붙을 수 있는 자리인가 */
  let glued = false
  while (i < s.length) {
    let m = at(MARK, s, i)
    if (m) {
      i += m[0].length
      glued = false
      continue
    }
    if (glued && (m = at(PART, s, i))) {
      i += m[0].length
      continue
    }
    const start = i === 0 || !/[가-힣A-Za-z0-9]/.test(s[i - 1] ?? '')
    const known = ((): number => {
      if ((m = at(C_OF, s, i)) || (m = at(C_NOW, s, i))) return out.push({ t: 'f' }), i + m[0].length
      if ((m = at(C_RANGE, s, i))) return out.push({ t: 'count', n: null }), i + m[0].length
      if ((m = at(W_RANGE, s, i))) return put('', i + m[0].length)
      if ((m = at(W_DAY, s, i))) {
        const y = year(m[1], m[2], m[3])
        const d = y ? `${y}-${pad(Number(m[4]))}-${pad(Number(m[5]))}` : dateOfTalk(`${m[4]}월 ${m[5]}일`, today) ?? ''
        return put(goodDay(d, today), i + m[0].length)
      }
      if ((m = at(W_SLASH, s, i))) return put(goodDay(dateOfTalk(m[0], today) ?? '', today), i + m[0].length)
      if ((m = at(W_MONTH, s, i))) {
        const mm = Number(m[4])
        if (mm < 1 || mm > 12) return -1
        const y = year(m[1], m[2], m[3]) ?? (mm >= Number(today.slice(5, 7)) ? Number(today.slice(0, 4)) : Number(today.slice(0, 4)) + 1)
        const ym = `${y}-${pad(mm)}`
        return put(ym >= today.slice(0, 7) ? ym : '', i + m[0].length)
      }
      if ((m = at(W_NEXT, s, i))) return put(addMonths(today, /다다음/.test(m[1]) ? 2 : /이번|이달/.test(m[1]) ? 0 : 1), i + m[0].length)
      if ((m = at(W_AFTER_N, s, i))) return put(addMonths(today, m[1] ? Number(m[1]) : (NATIVE[m[2]] ?? 0)), i + m[0].length)
      if (start && (m = at(W_NEAR, s, i))) return put(goodDay(dateOfTalk(m[0], today) ?? '', today), i + m[0].length)
      if (start && (m = at(W_VAGUE, s, i))) return put('', i + m[0].length)
      if (start && (m = at(WHO_TOPIC[q] ?? WHO_TOPIC.hireAny, s, i))) return out.push({ t: 'who', topic: true }), i + m[0].length
      if ((m = at(C_ONE, s, i)) && (start || m[2])) return out.push({ t: 'count', n: m[1] || m[4] ? null : m[2] ? Number(m[2]) : (NATIVE[m[3]] ?? null) }), i + m[0].length
      if ((m = at(ACT[kind], s, i)) && m[0]) return out.push(kind === 'convert' && /^정규직\s*(?:으로|로)?$/.test(m[0]) ? { t: 'noun' } : { t: 'act', s: m[0] }), i + m[0].length
      if (kind === 'convert' && (m = at(CONVERT_BARE, s, i))) return out.push(out.some((x) => x.t === 'noun') ? { t: 'act', s: m[0] } : { t: 'x', s: m[0] }), i + m[0].length
      if (start && (m = at(WHO_ANY, s, i))) return out.push({ t: 'who', topic: false }), i + m[0].length
      if ((m = at(MOVE, s, i))) return out.push({ t: 'move' }), i + m[0].length
      if (kind !== 'convert' && (m = at(NOUN, s, i))) return out.push({ t: 'noun' }), i + m[0].length
      if ((start || out[out.length - 1]?.t === 'noun') && (m = at(DUE, s, i))) return out.push({ t: 'due' }), i + m[0].length
      if (start && (m = at(FILL, s, i))) return out.push({ t: 'f' }), i + m[0].length
      return -1
    })()
    if (known > i) {
      i = known
      glued = true
      continue
    }
    const x = at(/[^\s()[\],:/]+/y, s, i)
    const w = x ? x[0] : s[i]
    const last = out[out.length - 1]
    if (last?.t === 'x' && !start) last.s += w
    else out.push({ t: 'x', s: w })
    i += w.length
    glued = false
  }
  return out
}
/** 날짜까지 말한 것 — 지난 날 · 열 달 넘게 뒤(해를 넘겨 읽은 것)는 받지 않는다 */
function goodDay(d: string, today: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < today) return ''
  const t = new Date(`${d}T00:00:00Z`)
  if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== d) return ''
  return (Date.parse(d) - Date.parse(today)) / 86_400_000 > 300 ? '' : d
}

/* ------------------------------------------------------------------ */
/* 계획인가                                                             */
/* ------------------------------------------------------------------ */

/** '직원 3명이 그만둬서 · 사람이 없어서 · 2월 신고 끝나면' — 까닭과 그때의 수 · 때는 뽑는 수 · 때가 아니다 */
const REASON = /^.*(?:[아어여해와가려져둬돼라워와]서|바람에|때문에|(?:으)?니까?|보니|느라|끝나면|지나면|마치면)\s+/
const COND = /(?:^|\s)(?!화면|측면|반면|대면|전면|정면|방면|국면|장면|빠르면|늦으면|많으면|적으면)[가-힣\d]*면(?:\s|$)/
/** 채용 이야기지만 계획이 아닌 것 — 지원금 · 안내 · 서류 · 남의 회사 · 가족 */
const ABOUT = /지원금|장려금|보조금|공제|제도|요건|자료|안내|설명|비용|계획서|교육|연수|서류|모델|복지관|편의\s*시설|고객|마감|연계|지원\s*(?:사업|프로그램)|조건\s*(?:이|은|을)?\s*(?:있|충족|설명)|고용\s*(?:보험|센터|유지|증가)|보험\s*가입|사고/
const PAST = /작년|재작년|지난\s*(?:해|달|주)|저번|예전|이미|벌써|그동안|방금/
const STATE = /고용\s*(?:중|하고|돼|되어|된)|근무\s*중|근무하|재직|일하고|다니/
const OTHERS = /거래처|협력사|옆\s*(?:회사|집|가게)|경쟁사|다른\s*(?:회사|업체)|지인|친구/
const FAMILY = /아들|딸(?![가-힣])|아드님|따님|자녀|조카|배우자|사모님|남편|아내/
const BACK = /복직|복귀|돌아|끝나|끝난|끝내|연장|급여|대체|퇴사|그만|쓰던|쓴\s*(?:직원|분|지)|쓰고\s*있|쓰는\s*중|중인|중이|기간|썼|다녀|들어간\s*(?:직원|분|지)|간\s*(?:직원|분|지\s)|아무도|거절|반려/
const CONVERTED = /(?:바꿨|바꾸셨|전환했|전환하셨|전환됐|전환되셨|전환\s*완료|올렸|시켰|올려\s*(?:줬|주셨)|시켜\s*(?:줬|주셨)|바꿔\s*(?:줬|주셨))/
const TO_CONTRACT = /정규직(?:직원)?\s*(?:을|를|에서)\s*[^]*(?:계약직|기간제|비정규직)\s*(?:으로|로)/

const unique = (list: readonly string[]): string[] => [...new Set(list)]
/** 들어오고 오는 것이 직원이 아닌 사람 */
const NOT_PEOPLE = /손님|고객|환자|입소|입주|원생|원아|학생|수강생|회원|세입자|관광객|단체|면접관|어르신[^뽑채쓰고]*들어(?:오|온)/
/** '10명으로 늘리신대 · 5명까지 채우신대' — 뽑는 수가 아니라 다 합친 수다 */
const TOTAL = /(?:\d{1,3}|[한두세네]|다섯|여섯|일곱|여덟|아홉|열)\s*(?:명|분|사람)\s*(?:으로|로|까지)\s*(?:더\s*)?(?:늘|맞추|맞춰|채우|채울|채운|증원|키우)/
/** 꾸미는 꼴로 끝난 하겠다는 말('뽑을 · 뽑는 · 쓰실') — 뒤에 모르는 낱말이 오면 그 낱말을 꾸민 것이다('뽑는 기준을 정하신대') */
const attr = (w: string): boolean => {
  const last = w.trim().slice(-1)
  return last === '는' || (last >= '가' && last <= '힣' && (last.charCodeAt(0) - 0xac00) % 28 === 8)
}
/** 마음을 바꾼 말 · 앞말을 거두는 말이 같은 마디에 있다 */
const FLIP = /(?:려|다|라)(?:다가|더니)|했다가|하셨다가|(?:했|하셨|이었|였)는데|이던|하던|려던|말고|대신|아니라|아니고|(?:^|\s)(?:아\s*)?아니(?:\s|다|,|$)/
/** 계획이 달라졌을지 모르는 말 — 못 알아들었어도 적어 둔 계획이 그대로인지 묻게 한다 */
const CHANGE = /접(?:으|었|기로|는|을)|철회|보류|무산|중단|취소|포기|미루|미뤄|미룬|미뤘|늦추|늦춰|늦췄|늦어|연기|당기|당겨|당긴|앞당|줄이|줄여|줄인|줄였|늘리|늘려|늘렸|말고|대신|바꾸|바꿔|바꿨|바뀌|바뀐|(?<![가-힣])(?:안|못)(?=\s|뽑|하|쓰)|않|없|아니|그만|변경|물거품|틀어|엎/
/** 걱정하는 말 — 계획을 바꾼 것은 아니지만, 계획을 못 읽은 마디에 있으면 그대로인지 묻는다 */
const WORRY = /어렵|힘들|부담|고민|나중|불투명|모르겠|물\s*건너/
/** 바로 뒤에서 말을 고친다('… 뽑는대 아니 세 명 · 아 참 4월이래') */
const FLIP_NEXT = /^\s*(?:아\s*)?(?:아니(?![가-힣]*(?:면|겠))|아\s*참|참고로\s*정정|정정|근데\s*(?:지금은|이제)|그런데\s*(?:지금은|이제)|지금은|이제는)/
/** 이미 말한 때 · 사람 수를 바로 뒤에서 다르게 또 말했나('세 명 뽑으신대 / 2월에 두 명 4월에 한 명') */
function again(after: string, kind: Kind, q: QuestionKey, today: string, when: string, count: number | null, hadWhen: boolean, hadCount: boolean): boolean {
  if (!after) return false
  const t = tokens(after, kind, q, today)
  if (t.some((x) => x.t === 'x')) return false
  return t.some((x) => (x.t === 'when' && hadWhen && x.v !== when) || (x.t === 'count' && hadCount && x.n !== count))
}

/** 적지 않을 말인가 — 계획도 아니고 '계획 있음' 답으로 남기지도 않는다 */
export function notHiring(q: QuestionKey, clause: string): boolean {
  const kind = planKindOf(q)
  if (!kind || kind === 'convert' || kind === 'leave') return false
  const c = clause.replace(REASON, '')
  return ABOUT.test(c) || STATE.test(c) || OTHERS.test(c) || (PAST.test(c) && !/또|다시|더|예정|계획/.test(c))
}

/**
 * 한 마디(clause)와 바로 뒤 마디(after — 새 이야기가 아닐 때만)에서 계획을 읽는다. 계획이 아니면 null.
 */
export function hireSaid(q: QuestionKey, clause: string, after: string, today: string, /** 뒤에 이어지는 말 그대로(고쳐 말했는지 본다) */ rest = after): HireSaid | null {
  const k = planKindOf(q)
  if (!k) return null
  const kind: Kind = k === 'convert' ? 'convert' : k === 'leave' ? 'leave' : 'hire'
  const c = clause.replace(REASON, '').trim()
  const stripped = c.length < clause.trim().length
  if (!c || COND.test(` ${c}`) || ABOUT.test(c) || FAMILY.test(c) || OTHERS.test(c)) return null
  if (PAST.test(c) || DROP.test(c)) return null
  if (kind === 'hire' && STATE.test(c)) return null
  if (kind === 'leave' && BACK.test(c)) return null
  if (kind === 'convert' && (CONVERTED.test(c) || TO_CONTRACT.test(c))) return null
  if (kind === 'hire' && NOT_PEOPLE.test(c)) return null

  const list = tokens(c, kind, q, today)
  // 까닭을 떼어 낸 뒤에도 누구인지가 남아 있어야 한다('육아휴직 쓰는 직원이 있어서 대체인력을 뽑는대' 는 육아휴직 계획이 아니다)
  if (q !== 'hireAny' && kind !== 'convert' && !list.some((t) => t.t === 'who' && t.topic)) return null
  // 하겠다는 말 — '뽑으신대' 또는 '채용 … 예정'(사이에 모르는 낱말이 없을 때)
  const clear = (a: number, b: number): boolean => list.slice(Math.min(a, b) + 1, Math.max(a, b)).every((t) => t.t !== 'x')
  const acts = list.flatMap((t, i) => (t.t === 'act' && !(attr(t.s) && list[i + 1]?.t === 'x') ? [i] : []))
  const isNoun = (t: Tok): boolean => t.t === 'noun' || (kind === 'leave' && t.t === 'who' && t.topic)
  const dues = list.flatMap((t, i) => (t.t === 'due' && list.some((n, j) => isNoun(n) && clear(i, j)) ? [i] : []))
  const moves = list.flatMap((t, i) => (t.t === 'move' && list.some((n) => isNoun(n) || n.t === 'act' || (n.t === 'who' && n.topic)) ? [i] : []))
  // '청년 1명 4월 채용' — 하겠다는 말 없이 적은 쪽지는 때와 누구인지가 함께 있을 때만(맞는지는 사람이 본다)
  const noteAt = list.length - 1
  const note = list[noteAt]?.t === 'noun' && list.some((t) => t.t === 'when' && t.v) && list.some((t) => t.t === 'count' || (t.t === 'who' && t.topic)) && list.every((t) => t.t !== 'x')
  const act = acts[acts.length - 1] ?? dues[dues.length - 1] ?? moves[moves.length - 1] ?? (note ? noteAt : -1)
  if (act < 0) return null
  // 구한다 · 들인다 · 늘린다 · 모은다 는 사람을 말한 것이 바로 앞에 있어야 한다('직원이 집을 구한대')
  // ('직원 3명이 나가서 더 뽑으신대' 처럼 까닭에 누구인지가 있으면 뽑는다는 말만으로)
  const someone = list.some((t, i) => (t.t === 'who' || t.t === 'count') && clear(i, act))
  // '직원들 3월에 들어온대' — 몇 명인지도 새 사람인지도 말하지 않았다(쉬던 직원이 돌아오는 말일 수 있다)
  if (kind === 'hire' && q === 'hireAny' && list[act].t === 'act' && /^(?:들어|나오|출근)/.test((list[act] as { s: string }).s) && !list.some((t) => t.t === 'count') && !/새|신규|더/.test(c)) return null
  if (kind === 'hire' && !someone && !moves.includes(act) && !(stripped && q === 'hireAny' && /뽑|채용|충원/.test(c))) return null

  const near = list.map((t, i) => ({ t, i })).filter((x) => clear(x.i, act))
  const whens = near.filter((x): x is { t: { t: 'when'; v: string }; i: number } => x.t.t === 'when')
  let when = ''
  let saidWhen = list.some((t) => t.t === 'when')
  let moved = false
  const mv = moves.find((i) => whens.some((w) => w.i < i && !list.slice(w.i + 1, i).some((t) => t.t === 'when' || t.t === 'x')))
  if (mv !== undefined) {
    // '3월에서 5월로 미뤄졌대' — 옮긴 쪽
    const to = whens.filter((w) => w.i < mv).pop()
    when = to?.t.v ?? ''
    moved = true
  } else if (whens.length === 1) when = whens[0].t.v
  // 사람 수 — 누구인지 바로 뒤의 것이 먼저, 없으면 하겠다는 말에 닿은 것 하나
  const counts = near.filter((x): x is { t: { t: 'count'; n: number | null }; i: number } => x.t.t === 'count')
  const topicAt = list.findIndex((t) => t.t === 'who' && t.topic)
  const own = topicAt >= 0 ? counts.find((x) => x.i > topicAt && !list.slice(topicAt + 1, x.i).some((t) => t.t === 'x' || t.t === 'count')) : undefined
  let count = own ? own.t.n : counts.length === 1 ? counts[0].t.n : null
  if (own && own.t.n !== null) {
    // '청년 1명은 2월 1명은 5월' 은 몇 명인지 하나로 못 적는다 · '청년 2명(3월 1명 6월 1명)' 은 2명 · '청년 1명 경력 1명' 은 청년 1명
    const others = counts.filter((x) => x.i > own.i && !list.slice(own.i + 1, x.i).some((t) => t.t === 'who'))
    if (others.length === 1 || (others.length && others.reduce((sum, x) => sum + (x.t.n ?? 0), 0) !== own.t.n)) count = null
  }
  let saidCount = counts.length > 0

  // 바로 뒤 마디 — 때 · 수 · 군말뿐일 때만
  if (after) {
    const more = tokens(after, kind, q, today)
    if (more.length && more.every((t) => t.t === 'when' || t.t === 'count' || t.t === 'f' || t.t === 'noun' || t.t === 'due' || t.t === 'act')) {
      const w = more.filter((t): t is { t: 'when'; v: string } => t.t === 'when')
      const n = more.filter((t): t is { t: 'count'; n: number | null } => t.t === 'count')
      if (!saidWhen && w.length === 1) {
        when = w[0].v
        saidWhen = true
      } else if (w.length && whens.length) when = ''
      if (!saidCount && n.length === 1) {
        count = n[0].n
        saidCount = true
      }
    }
  }
  const more = /(?<![가-힣])(?:더|또|추가로?|새로\s*또)(?![가-힣])|다른\s*(?:직원|분|사람)/.test(c)
  // 아는 낱말로만 된 말이 아니거나 · 말을 고쳐 말했으면 — 적어 두되 맞는지 사람이 먼저 본다
  // 몇 명으로 줄인다 · 늘린다 는 사람 수까지 읽었을 때만 또렷하다 · '정규직으로 바꿔 주신대' 의 바꾸다는 그 일 자체다
  const words = count !== null ? c.replace(/(?:줄|늘)(?:이|여|인|리|려|린)[가-힣]*/g, ' ') : c
  const flip = (!moved && (FLIP.test(c) || CHANGE.test(kind === 'convert' ? words.replace(/바[꾸꿔꿀꾼][가-힣]*/g, ' ') : words))) || FLIP_NEXT.test(rest) || again(after, kind, q, today, when, count, saidWhen && whens.length > 0, counts.length > 0)
  const total = TOTAL.test(c)
  if (total) count = null
  if (/뽑는데\s*$/.test(c) && !when && count === null) return null
  if (/뽑고\s*$/.test(c) && !when) return null
  // '3월에 1명 5월에 1명' — 두 때를 한 줄로 적지 않는다
  const split = !moved && new Set(whens.map((w) => w.t.v)).size > 1
  const seen = unique(list.flatMap((t) => (t.t === 'when' && t.v ? [t.v.slice(0, 7)] : [])))
  // 아는 낱말로만 된 말이 아니면 — 적어는 두되 사람이 맞다고 해야 안내가 나간다
  const unsure = flip || split || total || (note && act === noteAt && !acts.length && !dues.length) || list.some((t) => t.t === 'x')
  return { kind: k, count: count !== null && count >= 1 && count <= 99 ? count : null, when, ...(moved ? { moved: true as const } : {}), ...(!when && list.some((t) => t.t === 'when') ? { vague: true as const } : {}), ...(more ? { more: true as const } : {}), ...(moved && mv !== undefined && whens.length > 1 && whens[0].t.v && whens[0].t.v !== when ? { from: whens[0].t.v } : {}), ...(unsure && seen.length ? { seen } : {}), ...(unsure ? { unsure: true as const } : {}), ...(flip ? { flip: true as const } : {}) }
}

/* ------------------------------------------------------------------ */
/* 안 하기로 · 이미 함 — 또렷할 때만                                      */
/* ------------------------------------------------------------------ */

const OFF_TAIL = '(?:\\s*(?:했|하셨|결정했|결정하셨|정했|정하셨)[가-힣]*)?'
const OFF_ACT = new RegExp(
  `(?:안\\s*(?:뽑(?!았|으셨)|하(?!셨)|할|한(?!\\s*(?:지|달|명|번))|쓰(?!셨)|쓸|쓴|들어가(?!셨)|바꾸(?!셨)|바꿀|바꾼|전환하(?!셨)|전환한)[가-힣]*|(?:뽑|채용하|쓰|하|바꾸)지\\s*(?:는\\s*)?않(?!았)[가-힣]*|(?:계획|예정|생각|채용)\\s*(?:이|은|도)?\\s*(?:전혀\\s*|아예\\s*)?없[가-힣]*|(?:취소|철회|포기|무산|중단)(?:하|됐|되|했|한|키)?[가-힣]*|접(?:으|었|기로)[가-힣]*|없던\\s*일로?\\s*[가-힣]*)${OFF_TAIL}`,
)
const OFF_TIME = /(?:당분간|한동안|이번에는?|이번엔|앞으로는?|이제는?|올해까지는?|내년까지는?)/g
/** '당분간 사람 안 뽑는대 · 청년 채용 계획은 접으셨대' — 아는 말로만 된 안 하기로. 때나 사람 수가 같이 있으면 아니다('3월에는 안 뽑는대' 는 4월일 수 있다) */
export function plainOff(q: QuestionKey, clause: string, today: string): boolean {
  const k = planKindOf(q)
  if (!k || !OFF_ACT.test(clause)) return false
  const rest = clause.replace(OFF_ACT, ' ').replace(OFF_TIME, ' ')
  const left = k === 'convert' ? rest.replace(/정규직\s*(?:으로\s*)?(?:전환|바꾸는\s*(?:것|건|거)?)?(?:은|는|을|도)?/g, ' ') : rest
  if (CHANGE.test(left)) return false
  return tokens(left, k === 'convert' ? 'convert' : k === 'leave' ? 'leave' : 'hire', q, today).every((t) => t.t !== 'x' && t.t !== 'count' && t.t !== 'move' && !(t.t === 'when' && t.v))
}
/** 누구든 안 뽑는다는 말인가('사람 · 직원 · 채용') — '경력직은 안 뽑는대' 는 청년 채용 계획과 다른 이야기다 */
export const offForAll = (clause: string): boolean => /직원|사람|인원|인력|아무도|채용/.test(clause) && !otherStaff(clause) && !/청년|신입|시니어|여성|장애인|\d{2}\s*대/.test(clause)

/** 마음을 접었다는 말('채용은 보류하신대 · 접으셨대') */
export const dropped = (clause: string): boolean => DROP.test(clause)

const DID_END = /(?:뽑았|뽑으셨|채용(?:을|은)?\s*(?:했|하셨|완료|끝)|충원(?:했|하셨|\s*완료)|입사(?:했|하셨)|구했|구하셨|들어왔|들어오셨)[가-힣]*\s*$/
/** '지난주에 청년 2명 다 뽑으셨대' — 이미 뽑았다는 말로 끝날 때만('지난달에 뽑은 청년이 잘한대' 는 아니다) */
export function plainDid(q: QuestionKey, clause: string, today: string): boolean {
  if (!DID_END.test(clause)) return false
  const left = clause.replace(DID_END, ' ').replace(/지난\s*(?:달|주)에?|저번\s*(?:달|주)에?|이미|벌써|방금|어제|그저께|엊그제|며칠\s*전에?/g, ' ')
  return !CHANGE.test(left) && tokens(left, 'hire', q, today).every((t) => t.t !== 'x' && t.t !== 'move')
}

/* ------------------------------------------------------------------ */
/* 적어 둔 계획이 있을 때 — 못 알아들은 채용 이야기                            */
/* ------------------------------------------------------------------ */

/** 사람이 아니라 물건을 뽑는다('차를 새로 뽑으셨더라고요 · 견적서 2장 뽑아 드림 · 사무실을 새로 뽑으셨대') */
const THING = /\d\s*(?:장|부|대|권|통|개)\s*(?:더\s*|새로\s*)?뽑|[한두세네]\s*(?:장|대|부|권)\s*(?:더\s*|새로\s*)?뽑|(?:차|차량|트럭|기계|설비|장비|사무실|공장|매장|서류|견적서|명부|명함|명세서|보고서|자료|사진|증명서|등본|계약서|커피|도면|시제품|샘플)(?:을|를)?\s*(?:새로\s*|더\s*|또\s*|다시\s*)?뽑|뽑아\s*(?:드|보내)/
/** 누구 · 무엇 이야기인지 또렷한 말 */
const TOUCH = /채용|뽑|충원|증원|구인|입사|신규\s*인력|청년|신입|시니어|어르신|고령자|경단녀|경력\s*단절|장애인/
/** 사람 이야기 + 들이고 구하고 오는 말('사람 안 들이신대 · 두 명 다 구하셨대 · 직원 다 구해졌대') */
const PEOPLE = /직원|사람|인원|인력|(?:\d|[한두둘세셋네넷]|다섯)\s*(?:명|분|사람)|둘\s*다|모두/
const COMING = /안\s*(?:쓰|쓴|쓸|들|받|구)|쓰(?:는|실|시는|기)\s*(?:건|것|거|일)|필요\s*(?:가\s*)?(?:없|하지)|동결|있는\s*(?:인원|사람|직원)(?:으로|들로|끼리)|구(?:했|하셨|하신|해졌|해\s*놨|하기로)|(?<![가-힣])들이|들어오|들어온|들어왔|나오신|나온대|나오기로|출근|일\s*시작|안\s*온|늘(?:리|린|었)|줄(?:이|인|였)/
/** 지원금 · 방법을 묻는 말 — 계획이 바뀐 이야기가 아니다 */
const ASKING = /얼마|받을\s*수|받나|되나|될까|어떻게|어떤|궁금|물어|여쭤|알려\s*(?:달|줘|주)|까요|나요|방법|설명|혜택|세금|세액/
/** '예정대로 · 그대로 하신대' — 바뀌지 않았다는 말 */
const SAME = /그대로|예정대로|계획대로|변함\s*없|변동\s*없/
/** 지금 있는 사람을 말한 것('계약직 3명 있대 · 청년이 4명이래') */
const HAVE = /(?:있|계시|이래|이에요|예요|입니다|이라고)[가-힣]*\s*$/

/**
 * 채용 · 전환 · 휴직 이야기인데 또렷이 못 읽은 마디 — 적어 둔 계획이 있으면 그대로인지 묻는다(그동안 안내는 멈춘다).
 * '이런 낱말이면 바뀐 것' 으로 찾지 않는다. 접자 · 올스톱 · 넘기신대 · 백지화처럼 바꾸는 말은 끝이 없어서,
 * **알아들은 말이 아니면 모두 묻는다** — 한 번 더 묻는 것이 뽑지 않기로 한 분께 '뽑으시기 전에' 를 보내는 것보다 낫다.
 */
export function hireLoose(said: string, today: string): 'childcare' | 'contract' | 'hireAny' | null {
  // '뽑기로 한 친구가 안 온다고' 의 친구는 남의 회사 사람이 아니라 뽑을 사람이다
  const clause = said.replace(/(한|하신|온|올|오는|뽑은|뽑을|젊은)\s*친구/g, '$1 직원')
  if (THING.test(clause)) return null
  const family = /육아\s*휴직|육휴|출산\s*휴가/.test(clause) ? 'childcare' : /정규직|계약직|기간제|무기\s*계약/.test(clause) ? 'contract' : TOUCH.test(clause) || (PEOPLE.test(clause) && COMING.test(clause)) ? 'hireAny' : null
  if (!family || ABOUT.test(clause) || OTHERS.test(clause) || ASKING.test(clause) || /작년|재작년|지난\s*해|예전|그동안|몇\s*년/.test(clause)) return null
  const changed = CHANGE.test(clause) || WORRY.test(clause)
  if (!changed && SAME.test(clause)) return null
  // '얼마 전에 뽑은 직원이 그만뒀대 · 청년이 세 명 근무 중' — 이미 있는 사람 이야기
  if (!changed && family === 'hireAny' && (STATE.test(clause) || (/(?:뽑은|채용한|입사한|들어온)\s*(?:직원|사람|분|청년|신입)/.test(clause) && !/뽑을|뽑으|뽑는|뽑기|채용(?:은|을|도|\s)/.test(clause)))) return null
  // '신입 직원이 적응을 잘 하고' · '청년 창업 감면이 되는지' — 이미 있는 사람 · 다른 일 이야기
  if (!changed && family === 'hireAny' && ((/(?:신입|청년|시니어)\s*(?:직원|사원)(?:들)?(?:이|은)\s/.test(clause) && !/뽑|채용|충원|들어|나오|출근|입사|필요|오기로|온(?:대|다)/.test(clause)) || /창업|감면|가점|금리/.test(clause))) return null
  if (!changed && family === 'childcare' && BACK.test(clause) && !/대신|안\s*(?:가|쓰)/.test(clause)) return null
  if (!changed && HAVE.test(clause) && !/\d\s*월|달|뽑|채용|정규직/.test(clause)) return null
  // '청년 채용 계획 있으시대' — 새로 들은 것이 없다
  const t = tokens(clause, family === 'childcare' ? 'leave' : family === 'contract' ? 'convert' : 'hire', family === 'contract' ? 'contract' : family === 'childcare' ? 'childcare' : 'hireYouth', today)
  return changed || t.some((x) => x.t === 'x' || x.t === 'when' || x.t === 'count' || x.t === 'move') ? family : null
}
/** 못 읽은 말이 마음이 바뀐 말인가 — 방금 같이 적은 계획에도 확인을 건다 */
export const loosened = (clause: string): boolean => CHANGE.test(clause) || WORRY.test(clause) || /벌써|이미|구했|구하셨|구해졌|뽑았|뽑으셨|들어왔|시작했/.test(clause)
/** '한 달 뒤로 밀자고 하심 채용은 · 세 명으로 가신대요 청년' — 무슨 이야기인지를 끝에 붙인 말(앞 마디와 한 말이다) */
export const hireTail = (clause: string): boolean => /^\s*(?:하심|하신대|한대|하시네)?\s*(?:신규\s*)?(?:채용|청년|신입|직원|충원|구인|정규직(?:\s*전환)?|계약직|육아\s*휴직|육휴)\s*(?:건|쪽)?(?:은|는|이|도|요|이요|은요|는요)?\s*$/.test(clause)

/** 이미 한 일('들어왔대 · 그만뒀대') — 앞으로의 계획으로 짐작하지 않는다 */
const DONE_ACT = /뽑았|뽑으셨|채용(?:했|하셨)|입사(?:했|하셨)|들어왔|들어오셨|구했|구하셨|구해졌|출근(?:했|하셨)|시작(?:했|하셨)|썼|쓰셨|다녀|그만|퇴사|나갔|나가셨|있었|이었|였(?:대|다)/
/** 들이고 · 바꾸고 · 쉰다는 뜻이 있는 말 */
const INTENT = /뽑|채용|충원|증원|보강|모집|입사|출근|구(?:할|하|한|해)|들(?:일|이|여|어)|쓰(?:실|신|려|시)|모(?:실|시)|데려오|늘(?:리|린|릴)|오기로|온(?:대|다)|일하기로|찾는|예정|계획|전환|돌(?:려|리)|고용|직접|휴직|육휴/
/** 들이고 늘리고 쓴다는 말은 물건에도 쓴다 — 짐작은 사람을 뽑는다는 말에만 */
const HIRING_ACT = /뽑|채용|충원|증원|모집|구(?:할|하|한|해)|고용|모(?:실|시)|데려/
/** 사람 수와 뽑는다는 말이 같이 있어도 채용이 아닌 것 */
const NOT_HIRING = /팀장|반장|우수|투표|시간|출근|급여|투자|동업|넘겨받|반대|보다|권했|(?:시청|군청|구청|도청|윗집|아랫집|옆집)|이용자|신입생|대상자/
const GUESS_WHO: readonly [HireSaid['kind'], RegExp][] = [
  ['youth', /청년|신입|사회\s*초년|젊은|20\s*대/],
  ['senior', /시니어|고령|어르신|(?<!\d)[67]\d\s*(?:세|대)/],
  ['woman', /경력\s*단절|경단녀/],
  ['disabled', /장애인/],
]
/**
 * 계획을 적어 둔 적이 없는 업체에서 나온, 또렷이 못 읽은 채용 이야기 — 때나 사람 수가 들어 있으면 짐작해 **'이 계획이 맞나요?' 로만** 적는다
 * (사람이 맞다고 하기 전에는 고객 안내가 나가지 않는다). 때 · 수는 그 말에 하나뿐일 때만 채우고, 바꾸거나 접는 말 · 이미 한 일이면 짐작하지 않는다.
 */
export function hireGuess(q: 'childcare' | 'contract' | 'hireAny', clause: string, after: string, today: string): HireSaid | null {
  // '한 분 그만두셔서 2월에 새로 뽑으신대' — 까닭은 떼고 본다
  const c = (after ? `${clause} ${after}` : clause).replace(REASON, '')
  if (DONE_ACT.test(c) || DROP.test(c) || FAMILY.test(c.replace(/(?:아들|딸)\s*말고/g, '')) || COND.test(` ${clause}`) || !INTENT.test(c) || TOTAL.test(c)) return null
  if (q === 'hireAny' && (STATE.test(c) || NOT_PEOPLE.test(c) || /(?<![가-힣])(?:안|못)\s|않|없/.test(c))) return null
  if (q === 'contract' && TO_CONTRACT.test(c)) return null
  const t = tokens(c, q === 'childcare' ? 'leave' : q === 'contract' ? 'convert' : 'hire', q === 'hireAny' ? 'hireYouth' : q, today)
  const whens = unique(t.flatMap((x) => (x.t === 'when' ? [x.v] : [])))
  const counts = t.flatMap((x) => (x.t === 'count' ? [x.n] : []))
  const when = whens.length === 1 ? whens[0] : ''
  const count = counts.length === 1 ? counts[0] : null
  if (!when && count === null) return null
  if (q === 'hireAny') {
    // 사람 수가 뽑는다는 말에 닿아 있을 때만('직원 세 명이 쓰실 책상을 3월에 들이신대' 는 채용이 아니다)
    const n = t.findIndex((x) => x.t === 'count')
    const go = t.findIndex((x, i) => i > n && (x.t === 'noun' || (x.t === 'act' && HIRING_ACT.test(x.s))))
    if (n < 0 || go < 0 || t.slice(n + 1, go).filter((x) => x.t === 'x').length > 1 || NOT_HIRING.test(c)) return null
  }
  const kind = q === 'childcare' ? 'leave' : q === 'contract' ? 'convert' : (GUESS_WHO.find(([, re]) => re.test(c))?.[0] ?? 'hire')
  return { kind, count: count !== null && count >= 1 && count <= 99 ? count : null, when, unsure: true }
}
