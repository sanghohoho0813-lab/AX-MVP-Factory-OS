/**
 * D-1123 여쭌 답장 읽기 · 저장할 값 — 여쭙는 글은 `askFacts.ts`.
 *
 * 켜 둔 채 내미는 것은 **알아본 값을 빼고 남은 글이 모두 아는 군말일 때만**이다(`plainOnly`). 모르는 말이 한 마디라도 섞이면
 * ('작년에 10명이었어요 · 벤처 말고 특허 · 분납 끝났어요') 꺼 두고 까닭을 적거나 비운다. 틀린 말마다 낱말을 더해 막는 방식으로 돌아가지 않는다 —
 * 군말을 더할 때만 `COMMON` · 칸마다의 낱말에 넣고, 그 답을 `__tests__/askFactsCases.ts` 에 먼저 적는다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { splitReply } from '../certification/core/replySplit'
import { formatWon } from './customerFacts'
import { askOf, NO_RIGHTS, type FactAskKey, type FactsAsked } from './askFacts'
import { bizKindsOf } from './bizKind'
import { bizNoChecksumOk } from './bizNoRead'
import { tableBirth, tableDate } from './clientBulkMore'
import { tidyBizNo, tidyEmail } from './clientBulkPaste'
import { scrubSecrets } from './clientBulkSecrets'
import { withCustomField } from './clientOpsService'
import { josa } from '../lib/josa'
import { normalizeSpoken } from './command/spoken'
import { customFactValue, readFact, usableFactValue, withFactValue } from './customerFacts'
import { withHeardPlan } from './hirePlan'
import { talkAnswers, type TalkAnswer } from './homeAsk/homeTalk'
import { isMetro, readArea } from './regions'
import { ARREARS_LABEL, arrearsClauses, arrearsSaid, LOAN_LABEL } from './saidArrears'
import { withScenarioAnswer } from './scenarioAnswers'

export interface FactPick {
  key: FactAskKey
  /** 보낸 번호 */
  no: number
  label: string
  /** 대표님이 적은 말 */
  said: string
  /** 칸에 넣을 값 — 못 읽었으면 '' */
  value: string
  /** 화면 글 */
  show: string
  /** 켜 둔 채 내밀어도 되나 */
  sure: boolean
  /** 꺼 둔 · 못 읽은 까닭 */
  note: string
}
interface Read {
  value: string
  show?: string
  sure?: boolean
  note?: string
}

const year = (today: string) => Number(today.slice(0, 4))
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/* ------------------------------------------------------------------ */
/* 아는 말로만 된 답인가                                                   */
/* ------------------------------------------------------------------ */

const COMMON = '네|예|넵|넹|음|저희|저희는|우리|우리는|대표님|안녕하세요|현재|현재는|지금|지금은|약|한|대략|대충|정도|쯤|가량|안팎|내외|총|모두|전부|합해서|합쳐서|기준|기준으로|감사합니다|고맙습니다|수고하세요'
const TAIL = '(?:은|는|엔|에는|이|가|을|를|도|에|의|로|으로|랑|이랑|하고|와|과|및)?(?:입니다|이에요|예요|이요|요|임|이고요|이구요|네요|됩니다|돼요|되어요)?'
const wordsRe = new Map<string, RegExp>()
/** 남은 글이 모두 아는 군말인가 — 한 마디라도 모르면 거짓 */
function plainOnly(text: string, words: string): boolean {
  let re = wordsRe.get(words)
  if (!re) wordsRe.set(words, (re = new RegExp(`^(?:(?:${words}|${COMMON})${TAIL}|${TAIL})$`, 'i')))
  return text
    .slice(0, 300)
    .split(/[\s.,!~…()[\]:;·/"'’ㅎㅋ^\u2013\u2014-]+/)
    .every((w) => re.test(w))
}
/** 값으로 적을 때 말끝 · 앞 군말만 뗀다 — '보냈어요' 의 '요' 처럼 말이 잘리지 않게 */
const trimTail = (t: string): string =>
  t
    .trim()
    .replace(/^(?:(?:네|예|넵|음|아니요|아뇨|저희는|저희|우리는)[,.\s]+)+/, '')
    .replace(/[\s.,!~^;/ㅎㅋ]+$/, '')
    .replace(/\s*(?:입니다만|입니다|이에요|예요|이고요|이구요|이요|임)$/, '')
    .replace(/(가게)요$/, '$1')
    .replace(/([^어아에세게네죠지까데해돼래려워봐줘겨여셔져쳐켜펴써커고걸])요$/, '$1')
    .trim()

const unread = (note: string): Read => ({ value: '', note })
const MORE = '다른 이야기가 같이 적혀 있어요'
const DUNNO = /^(?:잘\s*)?(?:모르|몰라|모름)|(?:잘|정확히|아직)\s*(?:은|는)?\s*(?:모르|몰라)|확인\s*(?:해\s*봐야|해\s*보고|후에)|알아보고|나중에/
const NO_WORDS = '없|없습니다|없어요|없음|없네요|없는|없이|없어서|아니요|아뇨|아니오|아직|따로|딱히|전혀|하나|하나도|그런|것|거|건|게|아무것도|무|해당|해당없음|사항|둘|다'
const DATE_IN = /(?:(?:19|20)\d{2}|\d{2})\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}(?!\d)\s*\.?\s*일?|(?:19|20)\d{6}(?!\d)/g
const datesIn = (t: string): string[] => (t.replace(/\d{6}-\d{7}/g, ' ').match(DATE_IN) ?? []).map((x) => x.trim().replace(/\.$/, ''))
/** '97.6.1' 은 1997년 */
const fullYear = (d: string, today: string): string => d.replace(/^(\d{2})(?=\s*[.\-/년])/, (_all, y: string) => String(Number(y) <= year(today) % 100 ? 2000 + Number(y) : 1900 + Number(y)))

/* ------------------------------------------------------------------ */
/* 칸마다                                                               */
/* ------------------------------------------------------------------ */

const SELF = /(?:대표(?:이사|님|자)?|사장(?:님)?|저|나|본인|제)(?:를|을|도|님)?\s*(?:까지|포함|합쳐|합해)/
const LESS = /(?:대표(?:이사|님|자)?|사장(?:님)?|저|나|본인|알바|아르바이트|일용직?|프리랜서|외주)(?:는|은|를|을)?\s*(?:빼고|빼면|제외(?:하고|한)?)/g
const STAFF_WORDS = '근무|근무중|직원|정직원|정규직|상시|근로자|사원|인원|인원수|사람|분|가입|가입된|가입한|가입자|가입되어|든|들어간|등록된|있는|있습니다|있어요|있음|외국인|포함|포함해서|회사|보험|아니요|아뇨'

/** 금액 한 덩어리 — 단위가 또렷한 것만 */
const MONEY = /((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*억(?:\s*(\d{1,3}(?:,\d{3})+|\d+)\s*(천\s*만|천|백\s*만|만))?\s*원?|((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(천\s*만|백\s*만|만)\s*원?|(\d{1,3}(?:,\d{3}){2,}|\d{7,})\s*원?/g
const UNIT: Record<string, number> = { 천만: 1e7, 천: 1e7, 백만: 1e6, 만: 1e4 }
const num = (s: string) => Number(s.replace(/,/g, ''))
const unitOf = (s: string) => UNIT[s.replace(/\s/g, '')] ?? 0
const wonOfMatch = (m: RegExpMatchArray): number => Math.round(m[1] ? num(m[1]) * 1e8 + (m[2] ? num(m[2]) * unitOf(m[3]) : 0) : m[4] ? num(m[4]) * unitOf(m[5]) : num(m[6]))
/** '8천5백만원 · 1억2천5백만원 · 1억2500' → '8500만원 · 1억 2500만원' */
const plainWon = (t: string): string =>
  t
    .replace(/(\d)\s*천\s*(\d)\s*백(?:\s*(\d)\s*십)?\s*만/g, (_a, c: string, b: string, s?: string) => `${Number(c) * 1000 + Number(b) * 100 + Number(s ?? 0) * 10}만`)
    .replace(/억\s*(\d)\s*천\s*(\d)\s*백(?!\s*[만\d])/g, (_a, c: string, b: string) => `억 ${Number(c) * 1000 + Number(b) * 100}만`)
    .replace(/억\s*([1-9]\d{2,3})(?=\s*(?:$|[,.\s)]|정도|쯤|이요|입니다|이에요|예요))(?!\s*(?:만|천|원))/g, '억 $1만')
const YEARS = /(20\d{2})\s*년(?:도)?|(\d{2})\s*년(?:도)?|재작년|작년|지난\s*해|전년(?:도)?|올해/g
const SALES_WORDS = '연|매출|매출액|매출은|연매출|연간|일년|1년|한해|일년에|부가세|별도|빼고|제외|제외하고|했습니다|했어요|나왔습니다|나왔어요|올렸습니다|이고'
/** 한 해 매출이 아닐 수 있는 말 */
/** 금액 바로 앞뒤가 매출이 아닌 돈 */
const NOT_SALES = /(?:부가(?:가치)?세|vat|세금|소득세|법인세|급여|인건비|비용|투자|자본금?|월세|임대료|계약금?)/i
const NOT_YEAR = /월|매달|분기|반기|하루|일\s*매출|주\s*매출|이상|이하|미만|초과|넘|안\s*(?:돼|되|됩)|못\s*(?:돼|되|미)|억\s*대(?!출)|만\s*원?\s*대(?!출)|목표|예상|이익|수주|채권|대출|[~∼]|사이|늘었|늘어|줄었|줄어|모두\s*합|두\s*회사|개인|법인/

const STREET = /^(?:[가-힣A-Za-z0-9·-]*(?:읍|면|동|리|로|길|가|시|군|구|도|번지|호|층|산단|공단|단지|빌딩|타워|센터|아파트|상가|밸리|파크|플라자|오피스텔|테크노\S*)|\d[\d-]*|산|지하|[A-Za-z]동)$/

const WHAT_NOUN = /(?:제조|판매|가공|개발|시공|공사|운영|서비스|수리|임대|유통|도매|소매|도소매|생산|납품|무역|업|점|집|가게|장사|소|원|실|방|관|샵|숍|몰|센터|컨설팅|디자인|광고|농사|농장|양식|식품|의류|잡화|부품|기계|장비|IT|AI)$/i
const NOT_WHAT = /말씀|만나|보냈|보내|드릴|참고|적었|적어|보세요|보시|위에|비밀|등록증|명함|물어|여쭤|왜|아시|전화|연락|드림|올림|보니/

const LENDER = /ibk|중진공|소진공|소상공인|중소벤처|신보|기보|신용보증|기술보증|재단|[가-힣]{1,4}은행|농협|수협|신협|새마을|축협|카카오|토스|케이뱅크|캐피탈|저축|카드론|담보|정책자금|보증/i
const LENDERS = /중소벤처기업진흥공단|[가-힣]{2,3}신용보증재단|IBK(?:기업은행)?|소상공인(?=\s*대출)|소상공인시장진흥공단|중진공|소진공|신용보증기금|기술보증기금|신용보증재단|지역신보|신보|기보|[가-힣]{1,4}은행|농협|수협|신협|새마을금고|축협|카카오뱅크|토스뱅크|케이뱅크|카카오|토스|캐피탈|저축은행/gi
const LOAN_YES = '정책자금|운전자금|시설자금|창업자금|창업기반|일반경영안정자금|대출|대출금|보증서|보증|담보|담보로|집|집담보|신용|신용대출|카드론|마이너스|마이너스통장|통장|에서|있습니다|있어요|있음|있고|있네요|쓰고|쓰는|쓰고있습니다|받은|받은거|받은것|받았습니다|받았어요|받았고|받아서|빌렸습니다|빌린|남았습니다|남았어요|남았고|남음|남아|잔액|원금|작년|작년에|재작년에|올해|그리고|원|거|것|쪽|쪽에|그리고|또|하고|매출채권|매출채권담보|매출채권담보로|원금|상환|상환중|중이에요|중입니다|쓰는|쓰는중|사업자대출|사업자|신용대출|담보대출|보증대출|소상공인대출|원금상환|중|은행'
const LOAN_NO = `${NO_WORDS}|정책자금|보증서|보증|대출|대출금|은행|안|쓰고|쓰는|쓴|씁니다|써요|썼어요|썼습니다|받은|받았습니다|무차입|무|있습니다|있어요|하고|합니다|해요|운영|운영합니다|운영중|이력|적|아직|빚|빚은|융자|차입|차입금|전혀`

const CREDIT_WORDS = '신용점수|신용|점수|점|나이스|나이스지키미|nice|kcb|올크레딧|케이씨비|토스|토스에서|카카오|보니까|보니|조회|조회하니|나옵니다|나와요|나왔어요'

const RIGHTS: readonly [string, RegExp][] = [
  ['벤처기업', /벤처\s*(?:기업)?/],
  ['이노비즈', /이노비즈|innobiz/i],
  ['메인비즈', /메인비즈|mainbiz/i],
  ['여성기업', /여성\s*기업/],
  ['장애인기업', /장애인\s*기업/],
  ['사회적기업', /사회적\s*기업/],
  ['소부장', /소부장|소재\s*[·,]?\s*부품\s*[·,]?\s*장비/],
  ['뿌리기업', /뿌리\s*기업/],
]
const ISO = /iso/i
const ISO_NO: readonly string[] = ['9001', '14001', '45001']
const RIGHT_WORDS = '인증|인증서|확인|확인서|확인기업|기업|있습니다|있어요|있음|받았습니다|받았어요|받음|받은|보유|보유중|보유하고|갖고|가지고|유효|유효합니다|유효해요|둘|다|등록|등록된|등록증|등록특허|특허권|특허증|거|것|올해|작년|작년에|까지|이고|그리고'
/** 그 이름 바로 뒤에 이어지면 갖고 있다는 말이 아니다 */
const NOT_HAVE = '\\s*(?:기업)?\\s*(?:인증)?\\s*(?:은|는|이|가|을|를|도)?\\s*(?:아니|아닌|말고|빼고|없|아직|취소|탈락|떨어|못|신청|심사|준비|안\\s)'

export const HIRES: ReadonlySet<string> = new Set(['hireYouth', 'hireSenior', 'hireWoman', 'hireDisabled', 'hireAny'])
const HIRE_NO = `${NO_WORDS}|당분간|계획|채용|채용할|뽑을|안|뽑아요|뽑습니다|뽑을겁니다|예정|올해|반년|안에|특별한|특별히|추가|추가로`
/** 채용 계획 — 상담에서 들은 말과 같은 읽기(질문이 '뽑으실 계획' 이라 '3월에 청년 2명' 만 적어도 된다) */
function hireHeard(t: string, today: string): TalkAnswer[] {
  const only = (s: string) => talkAnswers(s, today).filter((a) => HIRES.has(a.key) && a.a === 'yes')
  const bare = trimTail(t)
  const short = /\d|[한두세네]\s*명/.test(bare) && !/뽑|채용|구하/.test(bare) && bare.length <= 24
  return only(short ? `${bare} 뽑을 계획입니다` : t)
}

const READ: Record<FactAskKey, (t: string, today: string) => Read> = {
  biz: (t) => {
    const hits = (` ${t} `.match(/[^\d-]\d{3}[-\s.]?\d{2}[-\s.]?\d{5}(?![\d-])/g) ?? []).map((m) => tidyBizNo(m.replace(/\D/g, ''))).filter(Boolean)
    const one = [...new Set(hits)]
    if (one.length !== 1) return unread(one.length ? '번호가 둘이에요 — 어느 사업장인지 확인해 주세요' : '열 자리 번호를 찾지 못했어요')
    if (!bizNoChecksumOk(one[0])) return { value: one[0], sure: false, note: '사업자등록번호 꼴이 아니에요 — 잘못 적으셨을 수 있어요' }
    return /폐업|휴업|계좌|이전\s*번호|예전/.test(t) ? { value: one[0], sure: false, note: `${MORE} — 지금 쓰시는 번호인지 봐 주세요` } : { value: one[0] }
  },
  start: (t, today) => {
    const hits = datesIn(t)
    if (hits.length !== 1) return unread(hits.length ? '날짜가 둘이에요 — 개업일을 골라 적어 주세요' : '몇 년 몇 월 며칠인지까지 있어야 넣을 수 있어요')
    const day = tableDate(fullYear(hits[0], today), 1950, year(today))
    if (!day || day > today) return unread('날짜를 읽지 못했어요')
    return plainOnly(t.replace(hits[0], ' '), '개업|개업일|개업했습니다|설립|설립일|창업|창업일|창업했습니다|사업|사업자|시작|시작일|시작했습니다|시작했어요|했습니다|했어요|등록|등록일|오픈|오픈했습니다|부터|사업자등록|사업자등록증|날|날짜') ? { value: day } : { value: day, sure: false, note: `${MORE} — 개업일이 맞는지 봐 주세요` }
  },
  where: (t) => {
    const v = trimTail(t).replace(/^(?:주소|위치|사업장|회사|사무실|본사)(?:는|은)?\s+/, '').slice(0, 120)
    const words = v.replace(/[,()]/g, ' ').split(/\s+/).filter(Boolean)
    const at = readArea(words)
    if (!at) return unread('어느 시 · 군 · 구인지 읽지 못했어요')
    if (!words.slice(at.used).every((w) => STREET.test(w))) return { value: v, sure: false, note: `${MORE} — 주소만 남겨 주세요` }
    // '서울' 만 적으셨다 — 구까지 알아야 쓸 데가 많다
    return v.length <= 3 && at.area.wide !== '세종' && (!at.area.city || isMetro(at.area.city)) ? { value: v, sure: false, note: '어느 구인지까지 여쭤보면 더 좋아요' } : { value: v }
  },
  what: (t) => {
    const v = trimTail(
      t
        .replace(/[.,!~\s]+$/, '')
        .replace(/(?:을|를)?\s*(?:만들(?:고\s*있)?(?:습니다|어요|고요?)?|만듭니다)$/, ' 제조')
        .replace(/(?:을|를)?\s*(?:팝니다|팔고\s*있?(?:습니다|어요)?|팔아요|판매\s*(?:합니다|해요|하고\s*있?(?:습니다|어요)?))$/, ' 판매')
        .replace(/(?:을|를)?\s*(?:운영\s*(?:합니다|해요|하고\s*있?(?:습니다|어요)?))$/, ' 운영')
        .replace(/(?:을|를)?\s*(?:합니다|해요|하고\s*있?(?:습니다|어요)?|하고요?)$/, ''),
    )
      .replace(/\s+/g, ' ')
      .trim()
    if (v.length < 2 || NOT_WHAT.test(t)) return unread('무슨 일인지 읽지 못했어요')
    if (v.length > 30) return { value: v.slice(0, 60), sure: false, note: '글이 길어요 — 짧게 고쳐 넣어 주세요' }
    const plain = (bizKindsOf(v).length > 0 || WHAT_NOUN.test(v)) && !/(?:니다|[어아해세네]요|까요?|죠|게요?|[었았했]어|하고|해서)$/.test(v) && !/했다가|지금은|예전|예정|준비|쉬|폐업|접/.test(v)
    return plain ? { value: v } : { value: v, sure: false, note: '하시는 일이 맞는지 봐 주세요' }
  },
  staff: (t0) => {
    const t = (/\d/.test(t0) ? t0 : normalizeSpoken(t0)).replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/[4사]\s*대\s*보험/g, ' 보험 ')
    if (/없|혼자|^0\s*명?$|1인\s*(?:기업|사업자|회사|법인|사업장|업체)|^무$|(?:저|나|대표|대표님)만|안\s*(?:쓰|써)/.test(t.trim()) && plainOnly(t.replace(/1인/, ' ').replace(/(^|\s)0\s*명?/, ' '), `${NO_WORDS}|회사|법인|사업장|업체|혼자|혼자서|합니다|해요|하고|일합니다|있습니다|있어요|직원|직원도|직원없이|직원없음|한|명|명도|저|저만|나만|대표만|대표님만|저만요|제가|대표|기업|사업자|가입된|보험|가입|안|쓰고|쓰고있습니다|써요|씁니다`)) return { value: '0명', show: '0명(대표님 혼자)' }
    const ns = [...t.matchAll(/\d+/g)].map((m) => Number(m[0]))
    if (!ns.length) return /없|혼자/.test(t) ? unread('없다는 말씀 뒤에 다른 이야기가 있어요') : unread('몇 명인지 읽지 못했어요')
    if (/없|혼자/.test(t)) return unread('없다는 말씀과 숫자가 같이 있어요 — 4대보험에 든 분만 몇 명인지 적어 주세요')
    if (/이상|이하|미만|초과|넘|안\s*(?:돼|되|됩)|못\s*(?:돼|되)|여\s*명|[~∼]|사이|에서\s*\d/.test(t)) return unread('딱 몇 명인지 여쭤봐 주세요')
    if (ns.length > 1) return unread('숫자가 둘이에요 — 4대보험에 든 분만 몇 명인지 적어 주세요')
    if (/외국인/.test(t) && !/포함|직원|총|모두|전부/.test(t)) return { value: `${ns[0]}명`, sure: false, note: '외국인 직원만 센 수인지 봐 주세요' }
    if (/작년|예전|원래|그만|나갔|나갈|퇴사|[였었]|곧|예정|다음\s*달|입사|들어옵|들어올|뽑|충원|부터|더\s/.test(t)) return unread('지금 몇 명인지 여쭤봐 주세요')
    const n = ns[0]
    const unit = /\d\s*(?:명|분|인|사람)/.test(t)
    if (n > 9999 || (!unit && !/^\D*\d+\D*$/.test(t)) || /\d\s*(?:억|만|천|원|%|년|월|일|개월|살|세|점)/.test(t)) return unread('몇 명인지 읽지 못했어요')
    if (SELF.test(t)) return n > 0 ? { value: `${n - 1}명`, sure: false, note: `대표님까지 ${n}명이라고 하셔서 한 분을 뺐어요` } : unread('몇 명인지 읽지 못했어요')
    // '모두 포함해서 5명 · 저희 포함 6명' — 대표님까지 센 수일 수 있다
    if (/포함|합쳐|합해/.test(t.replace(/외국인\s*(?:도|까지)?\s*포함(?:해서|하여)?/g, ' '))) return { value: `${n}명`, sure: false, note: '대표님까지 센 수인지 봐 주세요' }
    if (!unit && n >= 300) return { value: `${n}명`, sure: false, note: '단위가 없어요 — 직원 수가 맞는지 봐 주세요' }
    if (plainOnly(t.replace(LESS, ' ').replace(/(?:대표(?:이사|님|자)?|저|알바|일용직?)\s*제외/, ' ').replace(/\d+\s*(?:명|분|인|사람)?/, ' '), STAFF_WORDS)) return { value: `${n}명` }
    return unit ? { value: `${n}명`, sure: false, note: /알바|아르바이트|프리랜서|일용|외주|파견|계약직|가족|아내|와이프|남편/.test(t) ? '4대보험에 든 분만 센 것인지 봐 주세요' : `${MORE} — 4대보험에 든 직원 수가 맞는지 봐 주세요` } : unread('몇 명인지 읽지 못했어요')
  },
  sales: (t0, today) => {
    const t = plainWon((/\d/.test(t0) ? t0 : normalizeSpoken(t0)).replace(/수출\s*포함/g, ' '))
    const last = year(today) - 1
    const money = [...t.matchAll(MONEY)].map((m) => ({ at: m.index, won: wonOfMatch(m) }))
    if (!money.length) return /없|시작했|개업/.test(t) ? unread('매출이 없다고 하셨어요 — 메모에 남겨요') : unread('얼마인지 읽지 못했어요 — 억 · 만 단위로 적어 주세요')
    const ys = [...t.matchAll(YEARS)].map((m) => ({ at: m.index, y: m[1] ? Number(m[1]) : m[2] ? 2000 + Number(m[2]) : /재작년/.test(m[0]) ? last - 1 : /올해/.test(m[0]) ? last + 1 : last }))
    const rest = t.replace(MONEY, ' ').replace(YEARS, ' ')
    if (ys.some((x) => x.y < last - 9)) return unread('몇 년 매출인지 또렷하지 않아요 — 지난해 매출만 적어 주세요')
    if (/\d/.test(rest.replace(/1년/g, ' '))) return unread('금액이 또렷하지 않아요 — 억 · 만 단위로 적어 주세요')
    if (NOT_YEAR.test(rest) || NOT_YEAR.test(t.replace(YEARS, ' '))) return unread('한 해 매출이 얼마인지 또렷하지 않아요 — 여쭤봐 주세요')
    if (NOT_SALES.test(rest.replace(/(?:부가(?:가치)?세|vat)\s*(?:는|은|를|을)?\s*(?:별도|포함|빼고|제외|뺀|미포함)/gi, ' '))) return unread('매출이 아니라 다른 돈 같아요 — 한 해 매출이 얼마인지 여쭤봐 주세요')
    let hit: { won: number; y: number } | null = null
    if (money.length === 1 && new Set(ys.map((x) => x.y)).size <= 1) hit = { won: money[0].won, y: ys[0]?.y ?? last }
    else if (money.length === ys.length && money.every((m, i) => ys[i].at < m.at && (i === 0 || ys[i].at > money[i - 1].at))) {
      const past = money.map((m, i) => ({ won: m.won, y: ys[i].y })).filter((x) => x.y <= last).sort((a, b) => b.y - a.y)
      hit = past[0] ?? null
    }
    if (!hit) return unread('금액이 둘이에요 — 지난해 매출만 적어 주세요')
    if (hit.won < 1_000_000) return unread('금액이 너무 작아요 — 단위를 확인해 주세요')
    const read = { value: `${hit.won}|${hit.y}`, show: `${hit.y}년 ${formatWon(hit.won)}` }
    if (hit.y > last) return { ...read, sure: false, note: '올해 매출이라고 하셨어요 — 지난해 것인지 봐 주세요' }
    if (/(?:부가세|vat).{0,3}포함/i.test(t)) return { ...read, sure: false, note: '부가세를 뺀 금액인지 봐 주세요' }
    return plainOnly(rest, SALES_WORDS) ? read : { ...read, sure: false, note: `${MORE} — ${hit.y}년 한 해 매출이 맞는지 봐 주세요` }
  },
  birth: (t, today) => {
    const six = t.match(/(?:^|\D)(\d{6})(?:-\d?)?(?!\d)/)
    const hits = datesIn(t)
    if (hits.length > 1) return unread('날짜가 둘이에요 — 대표님 생년월일만 적어 주세요')
    const hit = hits[0] ?? six?.[1] ?? ''
    const day = hit ? tableBirth(hit, today) : ''
    if (!day) return unread('몇 년 몇 월 며칠인지까지 있어야 넣을 수 있어요')
    if (/음력/.test(t)) return { value: day, sure: false, note: '음력이라고 하셨어요 — 주민등록증의 날짜를 여쭤봐 주세요' }
    return plainOnly(t.replace(hit, ' ').replace(/^\s*-\d?/, ' '), '생년월일|생일|생|년생|양력|주민|주민번호|앞자리|대표|대표자|태어났습니다') && !/\d/.test(t.replace(hit, ' ').replace(/-\d?/, ' ')) ? { value: day } : { value: day, sure: false, note: `${MORE} — 대표님 생년월일이 맞는지 봐 주세요` }
  },
  settle: (t) => {
    const bare = /^\D*(\d{1,2})\D*$/.exec(t)
    const hits = [...t.matchAll(/(\d{1,2})\s*월(?:\s*말일?|\s*\d{1,2}\s*일)?/g)]
    const m = hits.length === 1 ? Number(hits[0][1]) : !hits.length && bare && plainOnly(t.replace(bare[1], ' '), '결산|말') ? Number(bare[1]) : 0
    if (!(m >= 1 && m <= 12)) return unread(hits.length > 1 ? '달이 둘이에요 — 결산하시는 달만 적어 주세요' : '몇 월인지 읽지 못했어요')
    return plainOnly(t.replace(hits[0]?.[0] ?? String(m), ' '), '결산|결산월|결산일|결산달|결산법인|마감|매년|보통|일반|일반적인|일반적으로|법인|회계연도|말|말일') ? { value: `${m}월` } : { value: `${m}월`, sure: false, note: '신고하시는 달이 아니라 결산하시는 달인지 봐 주세요' }
  },
  // 마디마다 '무엇이 밀렸나 · 냈나' 를 아는 꼴로 읽는다(`saidArrears.ts` — 정책자금 판정이 칸을 읽을 때와 같은 읽기). 한 마디라도 모르면 꺼 둔다
  tax: (t, today) => {
    const no = { value: `없다고 하심(${md(today)})`, show: '없다고 하심' }
    const said = trimTail(t).replace(/^(?:있(?:습니다|어요|음)?)$/, '').slice(0, 80)
    const yes = { value: `있다고 하심(${md(today)})${said ? ` — ${said}` : ''}`, show: '있다고 하심' }
    const talk = arrearsSaid(t)
    if (talk.state === 'clear') return no
    if (talk.state === 'owe') return /^(?:아니|아뇨)/.test(t) ? { ...yes, sure: false, note: '있다는 말씀과 없다는 말씀이 같이 있어요 — 무엇이 밀렸는지 봐 주세요' } : yes
    if (talk.half) return { ...no, sure: false, note: `밀린 ${josa(talk.half, '은/는')} 없으신지도 봐 주세요` }
    const list = arrearsClauses(t)
    const clear = list.some((c) => c.state === 'clear')
    // '체납 사실은 없고 …' 의 체납은 밀렸다는 말이 아니다 · '한 달 늦었어요' 는 밀렸다는 말이다
    const left = t.replace(/(?:밀린|연체|체납|미납)[가-힣]*(?:\s*(?:거|것|건|게|적|이력|사실|내역|기록|세금|보험료)[가-힣]*)?\s*(?:전혀|하나도)?\s*(?:없|아니)/g, ' ')
    const owes = list.some((c) => c.state === 'owe' || c.state === 'except') || /밀렸|밀려|늦었|늦어|못\s*(?:냈|내)|안\s*낸|분납|분할|나눠|남았|연체|체납|미납|\d\s*(?:만|개월|달|건)|조금|아직|거의|일부/.test(left)
    if (list.some((c, i) => c.state === 'owe' && list.slice(i + 1).some((x) => x.state === 'clear')) && !/세금[은는]?\s*(?:없|밀린)|보험료?[은는]?\s*(?:없|밀린)|나머지/.test(t)) return { ...no, sure: false, note: '밀렸다가 다 내셨다는 말씀 같아요 — 지금은 없으신지 봐 주세요' }
    if (/있었|이었|예전|작년|재작년|지난해|년\s*전|끝났|정리|했었|정도\s*전|밀렸던/.test(t)) return clear ? { ...no, sure: false, note: '지금은 없으신지 봐 주세요' } : unread('예전 이야기 같아요 — 지금도 밀려 있는지 여쭤봐 주세요')
    if (/증명|보험이\s*없|가입/.test(t) && !clear) return unread('밀린 것이 있는지 없는지 읽지 못했어요')
    if (owes) return { ...yes, sure: false, note: clear || /없|^(?:아니|아뇨)/.test(t) ? '있다는 말씀과 없다는 말씀이 같이 있어요 — 무엇이 밀렸는지 봐 주세요' : '지금 밀려 있다는 말씀인지 봐 주세요' }
    if (clear || /없/.test(t)) return { ...no, sure: false, note: `${MORE} — 밀린 것이 없으신지 봐 주세요` }
    return unread('있는지 없는지 읽지 못했어요')
  },
  // 켜 두는 것은 '어디서 얼마' 만 적은 답 — '받고 싶어요 · 접수했어요 · 친구가 …' 처럼 모르는 말이 섞이면 꺼 둔다
  loan: (t, today) => {
    // '아니요 은행 대출이요' 는 없다는 말이 아니다 — 맨 앞의 '아니요' 만으로는 뒤에 다른 말이 없을 때만
    const none = /없|안\s*(?:쓰|써|썼|받)|^무$|무차입|^0\s*원?$|^(?:아니요|아뇨|아니오)[\s.!~]*$/.test(t)
    if (/^(?:아니|아뇨)/.test(t) && !none && !/\d/.test(t)) return unread('어느 기관에서 얼마인지까지 여쭤봐 주세요')
    const no = { value: `없다고 하심(${md(today)})`, show: '없다고 하심' }
    // '정책자금은 없어요' 는 은행 대출 이야기가 빠졌다
    if (none && (!/\d/.test(t) || /^0\s*원?$/.test(t)) && plainOnly(t.replace(/^0\s*원?$/, ' '), LOAN_NO)) return (/(?:정책자금|은행|보증서?)/.test(t) && !(/정책자금/.test(t) && /대출/.test(t)) && !/(?:^|\s)대출(?!\s*보증)/.test(t.replace(/은행\s*대출/g, ' '))) || /(?:정책자금|은행|보증서?|은행\s*대출)(?:은|는)\s/.test(t) ? { ...no, sure: false, note: '정책자금 · 은행 대출 둘 다 없으신지 봐 주세요' } : no
    const v = trimTail(t).replace(/\s*(?:(?:쓰고|남아|받아(?:서)?\s*쓰고|받고|이용\s*하고)\s*)?(?:있습니다|있어요|있음|있네요)$/, '').slice(0, 120)
    const who = LENDER.test(t)
    const much = new RegExp(MONEY.source).test(t) || /\d\s*(?:억|천|백|만)/.test(t)
    const read = { value: `${v}(${md(today)})`, show: v }
    if (/물어|말씀|비밀|왜|신청|예정|알아/.test(t) && !(who && much)) return none && /^(?:아니|아뇨|없)/.test(t) ? { ...no, sure: false, note: `${MORE} — 쓰고 계신 것이 없는지 봐 주세요` } : unread('어느 기관에서 얼마인지까지 여쭤봐 주세요')
    const rest = t.replace(MONEY, ' ').replace(/\d+\s*(?:억|천|백|만)(?:\s*원)?/g, ' ').replace(LENDERS, ' ').replace(/20\d{2}\s*년(?:도)?(?:에)?/g, ' ')
    // 통장 잔액 · 한도는 빌린 돈이 아니다 · '농협에 1억 있어요' 는 예금일 수 있다
    const cash = /통장|예금|적금|잔고|한도/.test(t.replace(/마이너스\s*통장/g, ' ')) || (!/대출|빌|빚|보증|자금|융자|차입|받|쓰|상환/.test(t) && /(?:은행|농협|수협|신협|축협|새마을금고)에\s*\S+(?:\s*\S+)?\s*있/.test(t))
    if (who && much && !none && !cash && !/\d/.test(rest) && plainOnly(rest, LOAN_YES)) return read
    return who || much ? { ...read, sure: false, note: '지금 쓰고 계신 것인지 · 얼마인지 봐 주세요' } : unread('어느 기관에서 얼마인지까지 여쭤봐 주세요')
  },
  credit: (t) => {
    if (/점\s*대|\d\s*대|[~∼]|이상|이하|넘|초반|후반|중반|언저리|안\s*(?:돼|되|됩)|못|만점|등급/.test(t)) return unread('정확한 점수를 여쭤봐 주세요')
    const ns = [...t.matchAll(/(\d+)\s*(억|만|천|원|%|개월|년)?/g)]
    const scores = ns.filter((m) => !m[2] && /^(?:[3-9]\d{2}|1000)$/.test(m[1]))
    if (!scores.length || scores.length > 2 || scores.length !== ns.length) return unread('몇 점인지 읽지 못했어요')
    const named = [...t.matchAll(/(nice|나이스|kcb|올크레딧|케이씨비)\D{0,8}([3-9]\d{2}|1000)(?!\d)/gi)].map((m) => `${/nice|나이스/i.test(m[1]) ? 'NICE' : 'KCB'} ${m[2]}점`)
    if (scores.length === 2 && named.length !== 2) return unread('점수가 둘이에요 — 나이스인지 올크레딧인지 적어 주세요')
    const value = named.length ? named.join(' · ') : `${scores[0][1]}점`
    if (plainOnly(t.replace(/\d+\s*점?/g, ' '), CREDIT_WORDS)) return { value }
    return /점|nice|나이스|kcb|올크레딧/i.test(t) ? { value, sure: false, note: `${MORE} — 지금 대표님 점수인지 봐 주세요` } : unread('몇 점인지 읽지 못했어요')
  },
  rights: (t0, today) => {
    const t = normalizeSpoken(t0).replace(/(한|두|세|네|다섯)\s*개/g, (_all, n: string) => `${{ 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5 }[n]}개`)
    if (/없|아니|아뇨|^무$/.test(t) && plainOnly(t, `${NO_WORDS}|인증`)) return { value: '없음', show: '없다고 하심' }
    const isos = ISO.test(t) ? ISO_NO.filter((n) => new RegExp(`(?:^|\\D)${n}(?!\\d)`).test(t)) : []
    const names = [...RIGHTS.filter(([, re]) => re.test(t) && !new RegExp(`(?:${re.source})${NOT_HAVE}`, 'i').test(t)).map(([n]) => n), ...isos.map((n) => `ISO ${n}`)]
    const patent = /특허/.test(t) && !new RegExp(`특허(?:권)?${NOT_HAVE}`).test(t)
    const counts = [...t.matchAll(/(\d{1,3})\s*(?:개|건)/g)]
    const count = patent && counts.length === 1 && /특허[^\d]{0,10}\d/.test(t) ? counts[0][1] : ''
    if (!names.length && !patent) return /없|아니|아뇨/.test(t) ? { value: '없음', show: '없다고 하심', sure: false, note: `${MORE} — 갖고 계신 것이 없는지 봐 주세요` } : unread('갖고 계신 인증을 읽지 못했어요')
    const value = [names.length ? `c:${names.join(', ')}` : '', patent ? `p:${count ? `${count}건` : '있음'}` : ''].filter(Boolean).join('|')
    const show = [...names, ...(patent ? [`특허 ${count ? `${count}건` : '있음'}`] : [])].join(' · ')
    // '2028년까지' 는 괜찮고 '2026년까지' 는 이미 끝났다 · 받은 지 세 해가 넘었으면 끝났을 수 있다
    const old = [...t.matchAll(/(20\d{2})\s*년(?:\s*\d{1,2}\s*월)?\s*(까지|만기|만료)?/g)].some((m) => (m[2] ? Number(m[1]) < year(today) || m[2] !== '까지' : Number(m[1]) < year(today) - 3))
    let rest = t.replace(/(20\d{2})\s*년(?:\s*\d{1,2}\s*월)?(?:에|까지)?/g, ' ').replace(/특허(?:권|증|등록증)?/g, ' ').replace(/\d{1,3}\s*(?:개|건)/, ' ')
    for (const [, re] of RIGHTS) rest = rest.replace(new RegExp(re.source, 'gi'), ' ')
    for (const n of isos) rest = rest.replace(n, ' ')
    rest = rest.replace(/iso/gi, ' ')
    const clear = !old && (!ISO.test(t) || isos.length > 0) && plainOnly(rest, RIGHT_WORDS)
    return clear ? { value, show } : { value, show, sure: false, note: '이미 받아 지금도 쓰시는 것인지 봐 주세요' }
  },
  hire: (t, today) => {
    const no = { value: 'no', show: '계획 없음' }
    const none = /없|안\s*뽑|뽑지\s*않|^(?:아니|아뇨)/.test(t)
    if (none && !/\d/.test(t) && plainOnly(t, HIRE_NO)) return no
    if (none) return /\d|[한두세네]\s*명/.test(t) ? unread('계획이 있다는 말씀인지 없다는 말씀인지 여쭤봐 주세요') : { ...no, sure: false, note: `${MORE} — 뽑으실 계획이 없는지 봐 주세요` }
    const heard = hireHeard(t, today)
    const ok = heard.length > 0 && !/알바|아르바이트|일용|프리랜서|외주|한두|두세|서너|생각\s*중|여유|좋은|있으면|싶/.test(t) && heard.every((h) => !!h.plan && !h.keep && !h.step)
    if (heard.length) return { value: 'heard', show: heard.map((h) => h.label).join(' · '), sure: ok, note: ok ? '' : '계획이 맞는지 봐 주세요' }
    if (/있|^(?:네|예|넵|응)|계획|예정/.test(t) && plainOnly(t, '응|있습니다|있어요|있음|있|계획|계획이|채용|뽑을|뽑습니다|뽑아요|뽑을겁니다|예정')) return { value: 'yes', show: '계획 있음 — 언제 몇 명인지는 만나서' }
    return unread('언제 몇 명인지 읽지 못했어요')
  },
  mail: (t) => {
    const all = [...new Set((t.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []).map((m) => tidyEmail(m)).filter(Boolean))]
    if (all.length !== 1) return unread(all.length ? '주소가 둘이에요 — 세금계산서 받으실 것만 적어 주세요' : '이메일 주소를 찾지 못했어요')
    return /\.(?:con|cmo|ner|nte|krr)$/i.test(all[0]) ? { value: all[0], sure: false, note: '주소 끝을 한 번 더 봐 주세요' } : { value: all[0] }
  },
}

/** 한 칸 읽기 — 사람이 고쳐 적은 글도 같은 읽기로 */
export function readFactAnswer(key: FactAskKey, said: string, today: string): Pick<FactPick, 'said' | 'value' | 'show' | 'sure' | 'note'> {
  const t = scrubSecrets(String(said ?? '').replace(/\s+/g, ' ').trim()).replace(/[\s,;/、]+$/, '').replace(/^(?:은|는)\s+/, '')
  const blank = { said: t, value: '', show: '', sure: false }
  if (!t) return { ...blank, note: '' }
  if (/주민등록번호는 넣지 않음/.test(t)) return { ...blank, note: '주민등록번호가 섞여 있어 지웠어요 — 생년월일만 적어 주세요' }
  if (DUNNO.test(t) && !/\d/.test(t)) return { ...blank, note: '모르겠다고 하셨어요' }
  const r = READ[key](t, today)
  if (!r.value) return { ...blank, note: r.note ?? '읽지 못했어요' }
  const asks = /[?？]|까요\s*$/.test(t)
  return { said: t, value: r.value, show: r.show ?? r.value, sure: r.sure !== false && !asks, note: r.note ?? (asks ? '여쭤보시는 말씀 같아요 — 맞는지 봐 주세요' : '') }
}

/* ------------------------------------------------------------------ */
/* 답장 통째로                                                            */
/* ------------------------------------------------------------------ */

export interface FactsReply {
  picks: FactPick[]
  /** 어느 번호에도 안 들어간 줄 — 메모에는 남는다 */
  leftover: string
  /** 번호 없이 차례로 나눴거나 번호가 헷갈린다 — 모두 꺼 두고 봐 달라고 한다 */
  unsure: boolean
  /** 번호 밖에 덧붙인 말 가운데 숫자가 들었거나 고쳐 말한 것 — 앞의 답이 바뀌었을 수 있다 */
  after: string
  /** 하나도 못 나눴다 */
  none: boolean
}

const CIRCLES = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭'
/** '1)12명 2)32억 · 1번 12명 2번 32억 · ①12명 ②32억 · 1- 12명' — 한 줄에 이어 쓴 번호를 줄로. 점(1. 2.)은 날짜와 헷갈려 splitReply 가 차례로만 나눈다 */
function rollOut(line: string, count: number): string {
  const one = line.replace(/^(\s*\d{1,2})\s*-\s+/, '$1. ')
  for (const re of [/([①-⑭])\s*/g, /(?:^|[\s,/])\(?(\d{1,2})\)\s*/g, /(?:^|[\s,/])(\d{1,2})번(?![째지길호])\s*/g]) {
    const hits = [...one.matchAll(re)].map((m) => ({ at: m.index, len: m[0].length, n: CIRCLES.includes(m[1]) ? CIRCLES.indexOf(m[1]) + 1 : Number(m[1]) }))
    if (hits.length < 2 || one.slice(0, hits[0].at).trim() || !hits.every((h, i) => h.n >= 1 && h.n <= count && (i === 0 || h.n > hits[i - 1].n))) continue
    return hits.map((h, i) => `${h.n}) ${one.slice(h.at + h.len, hits[i + 1]?.at).trim().replace(/[,;/]+$/, '')}`).join('\n')
  }
  return one
}
/** 줄마다 '1 12명 · 1/ 12명 · 1=12명 · 1.12명' — 모든 줄이 차례대로 그 번호로 시작할 때만 번호로 본다 */
function plainHeads(lines: readonly string[], count: number): readonly string[] {
  const full = lines.filter((l) => l.trim())
  const ns = (re: RegExp) => full.map((l) => Number(re.exec(l)?.[1] ?? 0))
  const inRow = (list: number[], from1: boolean) => list.length >= 2 && list.every((n, i) => n >= 1 && n <= count && (i === 0 ? !from1 || n === 1 : from1 ? n === list[i - 1] + 1 : n > list[i - 1]))
  for (const [re, from1] of [[/^\s*(\d{1,2})(?:\s*[/=:]\s*|\s+)(?=\S)/, false], [/^\s*(\d{1,2})\.(?=\S)/, true]] as const) {
    if (inRow(ns(re), from1) && (!from1 || full.length >= 3)) return lines.map((l) => l.replace(re, '$1) '))
  }
  return lines
}
/** '7, 8번은 없습니다 · 7~10 없음' — 여러 번호에 없다고 한 번에 답한 줄을 번호마다 한 줄로 */
function manyNo(line: string, count: number): string[] {
  const m = /^\s*((?:\d{1,2}\s*번?\s*(?:[,·/~∼-]|이?랑|하고|와|과)?\s*)+)(?:은|는|도|다|모두|전부|둘\s*다|\s)*((?:없|해당\s*없|아니)[가-힣]*\s*[.!]*)$/.exec(line)
  if (!m) return [line]
  const ns: number[] = []
  for (const x of m[1].matchAll(/(\d{1,2})\s*번?\s*[~∼-]\s*(\d{1,2})|(\d{1,2})/g)) {
    if (x[3]) ns.push(Number(x[3]))
    else for (let n = Number(x[1]); n <= Number(x[2]); n += 1) ns.push(n)
  }
  return ns.length >= 2 && ns.every((n, i) => n >= 1 && n <= count && (i === 0 || n > ns[i - 1])) ? ns.map((n) => `${n}) ${m[2]}`) : [line]
}
const HEAD = /^\s*(?:\[[^\]]*\]\s*){0,2}(?:[①-⑭]|\(?\d{1,2}\s*(?:\)|번|\.(?!\d)|[:：]))\s*(.*)$/

/** 답장 → 번호마다. 처음 보낸 번호 차례(asked.keys)로 읽는다 */
export function readFactsReply(reply: string, asked: Pick<FactsAsked, 'keys'>, _record: ClientOpsRecord, today: string): FactsReply {
  const asks = asked.keys.map((key) => ({ key, text: askOf(key, today)?.say ?? key }))
  const lines = plainHeads(scrubSecrets(reply ?? '').split(/\r?\n/).flatMap((l) => manyNo(l, asks.length)), asks.length).flatMap((l) => rollOut(l, asks.length).split('\n'))
  // 마지막 번호에 답이 적혀 있으면 그 뒤의 번호 없는 줄은 답이 아니라 덧붙인 말이다('내일 전화 주세요 · 김한솔 드림 · 매출은 30억으로 고칠게요')
  const lastNo = lines.map((l) => HEAD.exec(l)).reduce((at, h, i) => (h ? i : at), -1)
  const bare = (x: string) => x.replace(/[\s?？.:→-]/g, '')
  const lastSaid = bare(lastNo >= 0 ? (HEAD.exec(lines[lastNo])?.[1] ?? '') : '')
  // 질문을 그대로 옮겨 적고 다음 줄에 답한 것은 덧붙인 말이 아니다
  const own = !!lastSaid && !asks.some((a) => bare(a.text) === lastSaid)
  const tail = own ? lines.slice(lastNo + 1).filter((l) => l.trim()) : []
  const r = splitReply((own ? lines.slice(0, lastNo + 1) : lines).join('\n'), asks)
  const after = tail.map((l) => l.replace(/^\s*(?:\[[^\]]*\]\s*){1,2}/, '').trim()).filter((l) => /\d\s*(?:억|만|명|번|건|개|점)|고치|고칠|정정|아니|바꿔|말고|잘못/.test(l)).join(' ')
  const picks = r.picks.map((p): FactPick => {
    const key = p.key as FactAskKey
    const read = readFactAnswer(key, p.answer, today)
    return { key, no: asked.keys.indexOf(key) + 1, label: askOf(key, today)?.label ?? key, ...read, sure: read.sure && !r.unsure && !after }
  })
  return { picks, leftover: [r.leftover, ...tail].filter((x) => x.trim()).join('\n'), unsure: r.unsure, after, none: picks.length === 0 }
}

/* ------------------------------------------------------------------ */
/* 저장                                                                 */
/* ------------------------------------------------------------------ */

const FACT_OF: Partial<Record<FactAskKey, string>> = { biz: 'businessNumber', start: 'establishedAt', where: 'businessAddress', staff: 'employeeCount', birth: 'representativeBirth', sales: 'revenue' }
const CUSTOM_OF: Partial<Record<FactAskKey, string>> = { settle: '결산월', tax: ARREARS_LABEL, loan: LOAN_LABEL, credit: '대표 신용점수' }

/** 지금 칸에 이미 있는 값 — 여쭌 뒤에 서류로 들어왔거나 누가 적었다 */
export function factHeld(record: ClientOpsRecord, key: FactAskKey): { text: string; firm: boolean } | null {
  const fact = FACT_OF[key]
  if (fact) {
    const f = readFact(record, fact)
    if (!f?.value?.trim()) return null
    return { text: f.display || f.value, firm: f.status === 'confirmed' || !(f.source === 'manual' || f.source === 'meeting' || !f.source) }
  }
  const text = CUSTOM_OF[key] ? customFactValue(record, CUSTOM_OF[key]!) : key === 'what' ? (record.industry || record.businessItem || '') : key === 'mail' ? (record.contactEmail ?? '') : key === 'rights' ? [usableFactValue(record, 'certifications'), usableFactValue(record, 'patents')].filter(Boolean).join(' · ') : ''
  return text.trim() ? { text: text.trim(), firm: false } : null
}

const withCustom = (r: ClientOpsRecord, label: string, value: string): ClientOpsRecord => {
  const had = r.customFields.find((f) => f.label.trim() === label)
  return withCustomField(r, { ...(had ? { id: had.id } : {}), group: had?.group ?? 'identity', label, value })
}
/** 있던 인증 · 특허를 지우지 않고 보탠다(D-900) — 서류로 확인된 표시는 그대로 */
const withMore = (r: ClientOpsRecord, key: 'certifications' | 'patents', value: string, at: string): ClientOpsRecord => {
  const had = (readFact(r, key)?.value ?? '').trim()
  const keep = had.split(/\s*[,·]\s*/).filter(Boolean)
  const add = value.split(/\s*,\s*/).filter((v) => v && !keep.some((k) => k.replace(/\s/g, '').includes(v.replace(/\s/g, ''))))
  if (!add.length || (key === 'patents' && had)) return r
  return withFactValue(r, key, [...keep, ...add].join(', '), { source: 'meeting', now: at })
}

export type PickToSave = Pick<FactPick, 'key' | 'value' | 'said'> & { /** 창에서 본 지금 값 — 그 사이 다른 기기에서 바뀌었으면 건드리지 않는다 */ held?: string }
/** 이 답을 지금 기록에 넣어도 되나 — 서류로 확인된 값 · 창을 연 뒤에 누가 적은 값은 그대로 */
export const canPut = (record: ClientOpsRecord, p: PickToSave): boolean => {
  const now = factHeld(record, p.key)
  return !!p.value && !now?.firm && (p.held === undefined || !now || p.key === 'rights' || now.text === p.held)
}

/** 켠 것만 기록에. got = 이 질문에 답장이 왔다 */
export function withFactPicks(record: ClientOpsRecord, picks: readonly PickToSave[], ctx: { today: string; at: string; askedId?: string }): ClientOpsRecord {
  let r = record
  for (const p of picks) {
    if (!canPut(r, p)) continue
    const fact = FACT_OF[p.key]
    if (p.key === 'sales') {
      const [won, asOf] = p.value.split('|')
      r = withFactValue(r, 'revenue', won, { source: 'meeting', asOf, now: ctx.at })
    } else if (fact) r = withFactValue(r, fact, p.value, { source: 'meeting', now: ctx.at })
    else if (CUSTOM_OF[p.key]) r = withCustom(r, CUSTOM_OF[p.key]!, p.value)
    else if (p.key === 'what') r = { ...r, industry: p.value }
    else if (p.key === 'mail') r = { ...r, contactEmail: p.value }
    else if (p.key === 'rights' && p.value === '없음') r = { ...r, decided: { ...(r.decided ?? {}), [NO_RIGHTS]: { a: 'yes' as const, at: ctx.at } } }
    else if (p.key === 'rights') {
      for (const part of p.value.split('|')) {
        if (part.startsWith('c:')) r = withMore(r, 'certifications', part.slice(2), ctx.at)
        if (part.startsWith('p:')) r = withMore(r, 'patents', part.slice(2), ctx.at)
      }
    } else if (p.key === 'hire') {
      if (p.value === 'heard') for (const h of hireHeard(p.said, ctx.today)) r = withHeardPlan(h.keep ? r : withScenarioAnswer(r, h.key, h.a, ctx.at), h, ctx.at)
      else r = withScenarioAnswer(r, 'hireAny', p.value === 'yes' ? 'yes' : 'no', ctx.at)
    }
  }
  return ctx.askedId ? { ...r, decided: { ...(r.decided ?? {}), [`got:${ctx.askedId}`]: { a: 'yes' as const, at: ctx.at } } } : r
}

/** 업무 일기 한 줄 — 답장 그대로(번호와 질문을 붙여). 못 읽은 답도 여기에는 남는다 */
export function factsMemo(reply: FactsReply, raw: string): string {
  const lines = reply.picks.map((p) => `${p.no}. ${p.label} — ${scrubSecrets(p.said)}`)
  const rest = reply.none ? scrubSecrets(raw.trim()).slice(0, 1500) : reply.leftover.trim()
  return ['회사 정보를 여쭌 답장', ...lines, ...(rest ? [rest] : [])].join('\n')
}
