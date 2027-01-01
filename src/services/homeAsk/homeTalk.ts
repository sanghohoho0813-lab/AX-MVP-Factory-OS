/**
 * D-502 대화창에서 말한 업체 사정 → 상황 예시 질문의 답.
 *
 * 대표: "초보자가 써도 바로 컨설팅 전문가가 되게 — 사람에게는 정말 최종 확인이 필요한 것만 묻는다."
 * 업체 상세 › 맞춤 추천 '상황 예시' 는 기록에 없는 사정(채용 계획 · 설비 · 가지급금 …)을 예/아니요로 하나씩 묻는다.
 * 미팅에서 들은 말을 대화창에 그대로 적으면("한솔테크 대표님이 내년에 청년 2명 뽑는대, 설비도 살 계획이래")
 * 그 말에서 답을 읽어 → 한 번 [기록] 으로 업체에 남기고 → 새로 맞게 된 상황을 그 업체 숫자로 바로 설계한다.
 *
 *  - 규칙(낱말)으로 읽는다 — 'AI' 라고 부르지 않는다. 확실한 말만: 주제 낱말 + 행동 낱말이 한 마디 안에 같이 있을 때.
 *  - '없어 · 안 뽑아 · 않' 이 같은 마디에 있으면 '없음'.
 *  - '~하면 · ~한다면 · ~할 경우 · 물음표' 는 사실이 아니라 가정 — 기록하자고 하지 않고, 그 가정으로 설계만 보여 준다.
 *  - 저장은 대표가 [기록] 을 누를 때만(최종 확인 한 번).
 */
import { normalizeSpoken } from '../command/spoken'
import type { QuestionKey } from '../scenarioAnswers'
import { KR_PUBLIC_HOLIDAYS } from '../krHolidays'
import { todayLocalDate } from '../../lib/appClock'
import { isCustomerAudience } from '../../config/customerAudience'
import { hireSaidText, planKindOf, type HireSaid } from '../hirePlanShape'
import { dropped, hireGuess, hireLoose, hireSaid, hireTail, loosened, notHiring, offForAll, plainDid, plainOff } from './talkHire'

export type TalkMode = 'fact' | 'if'

export interface TalkAnswer {
  key: QuestionKey
  a: 'yes' | 'no'
  mode: TalkMode
  /** 화면에 쓰는 짧은 이름(청년 채용 계획 …) */
  label: string
  /** 읽은 마디(근거) */
  phrase: string
  /** D-1107 누구를 · 언제 · 몇 명(채용 · 정규직 전환 · 육아휴직 계획을 말했을 때) */
  plan?: HireSaid
  /** D-1107 적어 둔 계획이 어떻게 됐는지 — off 안 하기로 · did 이미 했다 · check 달라졌을지 모르는 말(그대로인지 묻는다) */
  step?: 'off' | 'did' | 'check'
  /** 또렷하지 않게 읽은 안 하기로 — 적어 둔 계획이 있으면 내리지 않고 그대로인지 묻는다 */
  unsure?: true
  /** 누구든 안 뽑는다는 말('당분간 사람 안 뽑는대') */
  all?: true
  /** D-1107 같은 이야기에서 또렷이 못 읽은 말 — 전부터 적어 둔 계획이 그대로인지 묻는다(sure 는 방금 적은 계획에도) */
  loose?: { phrase: string; all: boolean }
  /** 적어 둔 계획이 없을 때 — 못 읽은 채용 이야기에서 짐작한 것('이 계획이 맞나요?' 로만 적는다) */
  guess?: HireSaid
  /** 상황 질문의 답은 그대로 둔다('정규직 전환은 안 하신대' 는 계약직이 없다는 말이 아니다) */
  keep?: true
}

/** 짧은 이름 — 상황 예시 질문과 같은 뜻 */
export const TALK_LABEL: Record<QuestionKey, string> = {
  hireYouth: '청년(만 15~34세) 채용 계획',
  hireSenior: '만 60세 이상 채용 계획',
  hireAny: '직원 채용 계획',
  childcare: '육아휴직 쓰는(쓸) 직원',
  contract: '계약직(기간제) 직원',
  researchStaff: '연구 · 개발 맡을 직원',
  prototype: '올해 시제품 · 개발 재료비',
  conversion: '개인사업자 → 법인 전환한 회사',
  facility: '기계 · 설비 살 계획',
  succession: '자녀에게 지분 넘길 계획',
  loan: '가지급금',
  retire: '대표 퇴임 · 퇴직금 중간정산 생각',
  lendToCorp: '대표가 회사에 빌려준 돈(가수금)',
  giftToCorp: '대표가 회사에 현금 · 부동산 넣을 계획',
  hireWoman: '경력단절 여성 채용 계획',
  hireDisabled: '장애인 채용 계획',
  flexWork: '유연근무(시차 · 재택) 도입 계획',
  retireKeep: '정년이 됐거나 곧 될 직원',
  interior: '매장 · 사무실 인테리어 계획',
  highRateLoan: '금리 높은 대출(제2금융권 등)',
  salesDrop: '최근 매출 크게 줄어듦',
  acquired: '남의 사업을 넘겨받아 시작',
  reopened: '같은 업종을 접었다가 다시 시작',
}

const HIRE = /뽑|채용|고용|구인|들이|들일|입사|모집|충원/
/**
 * 남의 사업을 넘겨받아 시작했다 · 같은 업종을 접었다 다시 시작했다 — 이 답 하나로 창업감면이 '어려움' 이 되고 세무사께 드리는 글에서도 빠진다.
 * 그래서 '그렇게 시작했다' 가 또렷한 말만 읽는다. '인수인계 중 · 인수증 · 기계 한 대 인수 · 협력사 인수 검토 · 재창업자금 · 2호점' 은 그 이야기가 아니다.
 */
const TAKE = '(?:인수|양수|넘겨\\s*받)'
const TAKEN_OVER = new RegExp(
  [
    `(?:하던|운영하던|(?:전|기존|예전|원래)\\s*(?:사장|대표|주인|업주)|남의?|남이|다른\\s*(?:분|사람)|지인|친척|아는\\s*(?:분|사람|형|언니|동생))[^]{0,24}${TAKE}`,
    `${TAKE}[^]{0,12}(?:시작했|시작한|창업했|창업한|개업했|오픈했|차렸|열었)`,
    `(?:기존\\s*)?사업(?:체)?(?:을|를|권을?)?\\s*(?:통째로|그대로|포괄)?\\s*${TAKE}`,
    `(?:가게|식당|카페|미용실|학원|편의점|약국|병원)(?:을|를)?\\s*(?:통째로|그대로)?\\s*${TAKE}`,
  ].join('|'),
)
const SAME_AGAIN = /(?:같은|똑같은|동일한?)\s*(?:업종|일|사업|장사|가게)[^]{0,20}(?:다시|재창업|새로|또)|(?:접었다가?|폐업(?:했다가?|하고|한\s*뒤|\s*후))[^]{0,14}(?:같은|똑같은|동일|그대로)/
/** 시작할 때 이야기가 아니거나 아직 하지 않은 것 */
const NOT_BEGAN = /인수\s*(?:인계|증|검토|계획|예정|제안|의향|협상|자금)|검토|예정|계획|생각|고민|하려|할까|할지|제안|의향|내년|앞으로|\d\s*호점|지점|분점|추가로|하나\s*더|자금|패키지|지원\s*사업|융자|교육/

/** D-1107 누구를 뽑는지는 말하지 않은 채용 계획 — '뽑을 · 뽑는대 · 채용 예정 · 구인 중' 처럼 앞으로의 일이 또렷할 때만 */
const HIRE_PLAN =
  /증원|모(?:실|시기로|신대)|쓰(?:신대|실|기로|고\s*싶)|뽑(?:을|는|아\s*볼|으려|으실|으신(?=대|다)|으시|기로|고\s*싶|아야|겠)|(?:채용|충원|고용)(?:을|은|도)?\s*(?:더\s*|새로\s*)?(?:할|하려|하실|하기로|해야|한다|한대|하신|예정|계획|공고)|(?:채용|충원)\s*중(?!단|지)|구인\s*(?:중|공고|글)|(?:사람|직원|인원|인력)(?:을|도)?\s*(?:더\s*|새로\s*)?(?:모집|구할|구하려|구하는|구하고|구하신|구한대|구해야|들일|들이려|늘릴|늘리려)|명(?:을|도|은)?\s*(?:더\s*|새로\s*)?(?:구할|구하려|구하는|구하고|구하신|구한대|구해야)/
/** 사람을 뽑거나 들어온다는 말 — 이것만으로는 계획이 아니다(talkHire 가 또렷이 읽었을 때만) */
const HIRE_TALK = /증원|모(?:실|시기로|신대)|쓰(?:신대|실|기로|고\s*싶)|뽑|채용|충원|고용|구인|구하|구할|구한|구해|모집|들이|들일|들인|늘리|늘릴|늘린|입사|출근|들어오|들어온|나오기로/
/** 온다 · 출근한다 — '청년 한 명 3월부터 출근하기로 했대' */
const COMING = /출근(?:하기로|한대|한다|할|하실|하신대|\s*예정)|들어오(?:기로|신대|실)|들어온(?:대|다)|나오기로/
const ANY_STAFF = /직원|사람|인원|인력|알바|아르바이트|경력자|경력직|생산직|사무직|현장직|영업직|계약직|정규직|기사|매니저|디자이너|연구원|개발자|(?:\d+|[한두세네]|다섯)\s*명/
/** 직원이 아닌 사람을 모으는 말 */
const NOT_STAFF = /고객|회원|수강생|학생|환자|가맹|대리점|협력사|투자자|참가자/
const HIRE_KEYS: ReadonlySet<QuestionKey> = new Set(['hireYouth', 'hireSenior', 'hireWoman', 'hireDisabled', 'hireAny'])

/** 주제 낱말 + (있으면) 행동 낱말 — 둘 다 한 마디 안에 있어야 읽는다 */
const HIRE_OR_COMING = new RegExp(`${HIRE.source}|${COMING.source}`)
const RULES: readonly { key: QuestionKey; topic: RegExp; act?: RegExp }[] = [
  { key: 'hireYouth', topic: /청년|20\s*대|신입|사회\s*초년|만\s*(?:1[89]|2\d|3[0-4])\s*세/, act: HIRE_OR_COMING },
  { key: 'hireSenior', topic: /(만\s*)?6\d\s*세|고령|어르신|시니어|노인/, act: HIRE_OR_COMING },
  { key: 'hireWoman', topic: /경력\s*단절|경단녀/, act: HIRE_OR_COMING },
  { key: 'hireDisabled', topic: /장애인/, act: HIRE_OR_COMING },
  { key: 'hireAny', topic: ANY_STAFF, act: HIRE_PLAN },
  { key: 'childcare', topic: /육아\s*휴직|육휴|출산\s*휴가/ },
  { key: 'contract', topic: /계약직|기간제|비정규/ },
  { key: 'researchStaff', topic: /연구원|연구\s*인력|개발자|엔지니어|이공계|개발\s*인력|연구\s*전담/, act: /있|두|둔|뽑|채용|근무|일하|맡/ },
  { key: 'prototype', topic: /시제품|시작품|프로토\s*타입|개발\s*재료|재료비/ },
  { key: 'conversion', topic: /법인\s*전환|법인으로\s*(바꿨|바꾼|전환)|개인(사업자)?에서\s*법인/, act: /했|한\s*(회사|곳|업체)|됐|된|바꿨|바꾼|전환한/ },
  { key: 'facility', topic: /설비|기계|장비|생산\s*라인|공장\s*증설/, act: /(?<![가-힣])사(?!장|업|무|람|이|용|진|실|정|측)|(?:을|를)\s*사|살(?!펴|리|림|아|짝)|구입|구매|투자|들이|들일|견적|도입|증설|바꾸|교체/ },
  { key: 'succession', topic: /자녀|아들|딸|자식|2\s*세|가업/, act: /지분|주식|물려|넘기|넘겨|승계|증여/ },
  { key: 'loan', topic: /가지급금/ },
  { key: 'retire', topic: /퇴임|은퇴|퇴직금\s*(중간\s*)?정산|물러나/ },
  { key: 'lendToCorp', topic: /가수금|회사에\s*(돈을?\s*)?빌려|회사에\s*빌려\s*준/ },
  { key: 'giftToCorp', topic: /회사에\s*(현금|부동산|건물|땅|자산)|(현금|부동산|건물|땅|자산)(을|를)?\s*회사에/, act: /넣|증여|출자|이전|옮기/ },
  { key: 'flexWork', topic: /유연\s*근무|재택|시차\s*출퇴근|원격\s*근무/ },
  { key: 'retireKeep', topic: /정년/, act: /됐|된|되는|될|앞둔|넘은|넘긴|곧|다가/ },
  { key: 'interior', topic: /(?:인테리어|리모델링)(?!\s*(?:업|회사|전문|사업|시공|자재|디자인))|매장\s*공사|사무실\s*공사/ },
  { key: 'highRateLoan', topic: /고금리|제\s*2\s*금융|저축\s*은행|캐피탈|카드\s*론|대부\s*업/ },
  { key: 'salesDrop', topic: /매출/, act: /줄었|줄어|떨어|급감|반\s*토막|감소|빠졌/ },
  { key: 'acquired', topic: TAKEN_OVER },
  { key: 'reopened', topic: SAME_AGAIN },
]

/** '없음' 으로 읽는 말 — 같은 마디 안에서만 */
const NEG = /없|않|아니|(?<![가-힣])안\s*(뽑|해|하|한|할|했|사|산|살|들|써|쓰|쓴|쓸|썼|넣|넘|줄|둬|둘|둔)|못\s*(뽑|사|해)|말고|포기|취소/
/** 모르거나 물어본 말('가지급금이 뭐냐고 물어보심 · 있는지 모르겠대') — 있다 · 없다 어느 쪽도 아니다 */
const UNSURE = /모르|몰라|뭐냐|뭔지|뭐지|무엇인지|있는지|있을지|되는지|궁금|물어|여쭤|기억이?\s*안/
/** 이미 끝난 일을 '지금 있음 · 앞으로의 계획' 으로 읽지 않게 — no: 이제 없다 · skip: 계획이 아니다(답을 적지 않는다) */
const SETTLED = /(?:정리|상환|해결|청산|처리)\s*(?:했|됐|되었|된|완료|끝)|갚았|갚은|없앴|털었|털어\s*냈|끝났|끝냈/
const HIRED = /뽑았|뽑은|뽑으셨|뽑아서\s*출근|(?:채용|고용|충원|입사)(?:했|하셨)|(?:채용|충원)\s*(?:완료|끝)|들어왔|들어오셨|구했|구하셨/
/** 며칠 · 몇 주 사이의 일이라는 말 — '지난주에 청년 2명 뽑으셨대'(작년 · 예전 이야기는 지금 적어 둔 계획이 아니다) */
const JUST_NOW = /지난\s*(?:달|주)|저번\s*(?:달|주)|이미|벌써|방금|어제|그저께|엊그제|며칠\s*전/g
const LONG_AGO = /작년|재작년|지난\s*해|예전|그동안|몇\s*년/
/** 정규직으로 이미 바꿨다 · 육아휴직을 시작했다 */
const CONVERTED_NOW = /정규직\s*(?:직원\s*)?(?:으로\s*|로\s*)?(?:다\s*|이미\s*|벌써\s*|모두\s*)?(?:전환\s*(?:했|하셨|됐|완료|끝)|바꿨|바꾸셨)/
const LEFT_NOW = /(?:육아\s*휴직|육휴)\s*(?:을|를|에)?\s*(?:이미\s*|벌써\s*)?(?:시작\s*(?:했|하셨|됐)|들어갔|들어가셨|갔(?!다|던)|가셨(?!던)|썼(?!던)|쓰기\s*시작)/
/** 계획이라고 하기 어려운 말('어렵대 · 부담스럽대 · 신입보다 경력자') */
const HIRE_NOT = new RegExp(`${HIRED.source}|어렵|부담|힘들|말겠|(?:청년|신입|\\d+\\s*대)보다|대신`)
const BOUGHT = /샀|들였|들여놨|(?:구입|구매|도입|증설|교체|투자|공사|인테리어|리모델링)(?:은|는|을|를|도)?\s*(?:(?:다|새로|싹|이미|벌써|올해|재?작년에?|지난달에?)\s*){0,2}(?:했|끝|마쳤|완료)|바꿨|끝났|끝냈|마쳤/
const HANDED = /물려\s*받(?:았|은|으셨|아서)|(?:승계|증여|이전)(?:는|은|를|을)?\s*(?:다\s*)?(?:했|끝|마쳤|완료)|넘겼|넘겨\s*줬/
const OTHERS = /아버지|어머니|아버님|어머님|선대|창업주|전\s*대표|예전\s*대표|직원|부장|이사님?|공장장|상무|전무/
const DONE: Partial<Record<QuestionKey, { re: RegExp; no?: true }>> = {
  loan: { re: SETTLED, no: true },
  lendToCorp: { re: new RegExp(`${SETTLED.source}|(?:다|전부|모두)\\s*(?:돌려\\s*)?받았`), no: true },
  highRateLoan: { re: SETTLED, no: true },
  contract: { re: /(?:정규직|무기\s*계약)(?:직)?(?:으로)?\s*(?:다\s*)?(?:바꿨|바꾼|전환했|전환됐|전환\s*완료)|(?:다|모두|전부)\s*(?:나갔|끝났|그만)/, no: true },
  childcare: { re: /복직했|복귀했|끝났|끝냈|다녀왔/, no: true },
  hireYouth: { re: HIRE_NOT },
  hireSenior: { re: HIRE_NOT },
  hireWoman: { re: HIRE_NOT },
  hireDisabled: { re: HIRE_NOT },
  hireAny: { re: HIRE_NOT },
  facility: { re: BOUGHT },
  interior: { re: BOUGHT },
  succession: { re: new RegExp(`${HANDED.source}|투자`) },
  retire: { re: new RegExp(`${OTHERS.source}|(?:정산|퇴임|은퇴)(?:은|는|을|를)?\\s*(?:(?:다|이미|벌써|올해|재?작년에?|지난달에?|\\d+년\\s*전에?)\\s*){0,2}(?:했|받았|끝|마쳤|완료)|받았`) },
  retireKeep: { re: /나갔|퇴사했|퇴직했|그만뒀|그만두셨/ },
}
/** 끝난 일을 말하면서 앞으로를 같이 말한 마디('뽑았는데 또 뽑을 거래') */
const MORE = /(?<![가-힣])(?:더|또|추가로)(?![가-힣])|예정|계획|생각|할\s*거|뽑을|내년에도|다시|지만[^]*(?:뽑는|뽑을|채용한|채용할|구한)/
/** 끝났다고 했지만 남아 있는 말('절반은 갚았대 · 다 갚은 줄 알았는데 · 정리된 게 하나도 없대 · 처리 완료 못 했대') — 지금도 있음 */
const PARTLY = /일부|절반|반은|반만|반\s*정도|반쯤|거의|대부분|명\s*(?:중|가운데)|조금|남았|남아|남은|줄\s*알았|못\s*(?:했|갚|끝)|(?:게|것이?|건)\s*(?:하나도|아직)?\s*없/
/** 끝난 말 바로 뒤 마디가 나머지 · 다음을 말한다('… 바꿨고 2명 남았대 · 끝났고 또 한 명 들어간대 · 채용했고 내년에도 뽑는대') */
const LEFT_MORE = /^나머지|^(?:아직|이제|근데)?\s*(?:나머지)?\s*(?:약|한)?\s*(?:\d[\d,.]*\s*(?:억|천만|천|만)?|하나|두|세|몇|절반|반|조금|일부|좀)?\s*(?:명|건|원)?(?:은|는|이|가|도)?\s*(?:정도|쯤)?\s*(?:더|아직)?\s*남/
const NEXT_MORE = /^(?:그리고\s*|근데\s*)?(?:또|더|추가로|다시|내년에도|올해도|앞으로도)/
/** 다음 마디에 행동 낱말이 없으면 이어 읽지 않는 것('다 갚았고 다시 연락 주신대' 는 가지급금 이야기가 아니다) */
const NEXT_ACT: Partial<Record<QuestionKey, RegExp>> = { childcare: /명|들어간|들어갈|쓴대|쓸/, contract: /명|계약직|기간제/, interior: /공사|한대|할|하신대/, facility: /산대|산다|살|사신|구입|구매|투자|들인|들일|바꾸/ }
/** 가정(사실이 아님) — 기록하자고 하지 않는다 */
const IF = /하면|한다면|할\s*경우|된다면|되면|라면|이면|으면|\?|까요|ㄹ까/

/** 마디로 나누기 — 문장 부호 · 줄 · '는데 · 고 · 하고 · 대 · 래' 같은 이음말 */
export function clausesOf(text: string): string[] {
  return String(text ?? '')
    .replace(/(는데|인데|은데|하고|이고|고요|구요|대요|래요|(?<!\d)대|래|고)(\s|$)/g, '$1|')
    .split(/[|.!\n,;·]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
}

/** '뽑으려고 했는데 · 뽑는다고 하셨다가' — 뒤에 오는 말이 지금 계획이다 */
const INTENT_PAST = /(?:뽑으려고?|채용하려고?|뽑는다고|채용한다고|뽑기로)(?:했|하셨)[가-힣]*$/
const SPOKEN_MONTH: Record<string, number> = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 유: 6, 칠: 7, 팔: 8, 구: 9, 시: 10, 십일: 11, 십이: 12 }
/** '1,2명 · 3, 4월' 은 마디를 나누는 쉼표가 아니다 · '…하셨다가 …' 는 두 마디 */
const spaced = (text: string): string =>
  String(text ?? '')
    .replace(/(?<![가-힣])(일|이|삼|사|오|유|칠|팔|구|시|십일|십이)월(?=에|부터|쯤|까지|달|초|말|중|로|$)/g, (_, n: string) => `${SPOKEN_MONTH[n]}월`)
    .replace(/(?<![\d,.])(\d{1,2})\s*[,·]\s*(\d{1,2})\s*(명|월)(?!\s*\d)/g, '$1~$2$3')
    .replace(/(뽑으려고?|채용하려고?|뽑는다고|채용한다고|뽑기로)\s*(했|하셨)?(는데|다가?|었는데|었다가)\s+/g, '$1$2$3|')
    .replace(/(뽑|채용하|쓰|들어가|바꾸|구하|충원하)고\s+싶/g, '$1고싶')
    // '뽑을 건데 지원금이 되냐고' — 뒤는 다른 이야기
    .replace(/(건데|거라)\s+/g, '$1|')
    // 붙여 적은 쪽지('3월청년2명채용예정 · 청년 2 / 3월')
    .replace(/(월|명)(?=청년|직원|채용|입사|신입|경력|예정|정규직)/g, '$1 ')
    .replace(/(청년|시니어|채용|직원|신입|전환|입사)(?=\d|채용|예정|입사)/g, '$1 ')
    .replace(/(청년|시니어|경단녀|신규\s*채용|육휴|육아휴직)\s*(\d{1,2})(?=\s*(?:[,/)\u2014-]|$))/g, '$1 $2명')
    .replace(/(청년|신입|직원|시니어|사람)\s*(둘|셋|넷)(?=\s|,|$)/g, (_, w: string, n: string) => `${w} ${n === '둘' ? 2 : n === '셋' ? 3 : 4}명`)

/** D-1107 '청년 2명, 3월에 뽑으신대' 처럼 누구인지와 뽑는다는 말이 쉼표로 갈린 것은 한 마디로 */
function joinHire(list: readonly string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < list.length; i += 1) {
    const c = list[i]
    const next = list[i + 1] ?? ''
    const who = RULES.find((r) => HIRE_KEYS.has(r.key) && r.topic.test(c))
    // '청년 2명 뽑으려고 했는데 1명만 뽑으신대 · 3월에 뽑으려다가 5월로 미루셨대' — 뒷말이 지금 계획
    if (who && (INTENT_PAST.test(c) || /다가?$/.test(c)) && /뽑|채용|줄이|줄여|늘리|미루|미뤄|늦추|당기|연기/.test(next) && !/(?<![가-힣])안\s*뽑|않|없/.test(next) && !RULES.some((r) => r.key !== 'hireAny' && r.topic.test(next))) {
      out.push(`${who.topic.exec(c)?.[0].replace(/\d+\s*명|[한두세네]\s*명/g, '') || '직원'} 채용 ${next}`)
      i += 1
      continue
    }
    // '청년 2명, 시니어 1명 4월 채용 예정' — 사람과 수만 늘어놓은 앞마디도 뒷말의 계획
    const other = RULES.find((r) => HIRE_KEYS.has(r.key) && r.key !== 'hireAny' && r.topic.test(next))
    if (who && who.key !== 'hireAny' && other && other.key !== who.key && HIRE_PLAN.test(next) && /^[\s\-·(]*(?:만\s*)?[가-힣\d\s]{2,14}(?:\d{1,2}|[한두세네]|다섯)\s*명\s*$/.test(c)) {
      out.push(`${c} ${next.replace(new RegExp(`(?:${other.topic.source})[가-힣]*\\s*(?:이상\\s*)?(?:\\d{1,2}|[한두세네]|다섯)?\\s*명?`), '').trim()}`)
      continue
    }
    // 누구인지 말하지 않은 앞마디는 '직원 15명' 처럼 사람만 말했을 때만 잇는다('육아휴직 갈 직원이 있대요. 3월에 대체인력 뽑는대' 는 다른 이야기)
    if (who?.key === 'hireAny' && !/^[\s\-·(]*[가-힣]{2,5}\s*(?:\d{1,3}|[한두세네]|다섯)?\s*명?\s*$/.test(c)) {
      out.push(c)
      continue
    }
    if (who && !HIRE.test(c) && HIRE_PLAN.test(next) && !RULES.some((r) => r.key !== 'hireAny' && r.topic.test(next)) && !/직원|인원|사람/.test(next)) {
      // '직원 15명, 3월에 뽑는대' 의 15명은 지금 사람 수일 수 있다 — 누구인지 말한 것만 수까지
      out.push(`${who.key === 'hireAny' ? c.replace(/(?:\d+|[한두세네]|다섯)\s*명/g, '') : c} ${next}`)
      i += 1
    } else out.push(c)
  }
  return out
}
/** 때 · 사람 수를 이어 말한 마디 — '뽑으려고 / 하신대 / 2월쯤' 의 '하신대' 는 건너뛴다 · '직원은 15명이래' 는 이어 말한 것이 아니다 */
function planAfterOf(list: readonly string[], i: number): string {
  let at = i + 1
  if (/^(?:하|한|계시|계신|있|싶|그러|생각|계획)[가-힣]{0,6}$/.test(list[at] ?? '')) at += 1
  const t = list[at] ?? ''
  return /직원|인원|총\s*\d/.test(t) || RULES.some((r) => r.key !== 'hireAny' && r.topic.test(t)) ? '' : t
}

/** 그 사람이 '없어서 · 모자라서' 라는 말인가 — 뒤에 같은 사람을 뽑는다는 말이 다시 나오지 않으면 */
function lacking(topic: RegExp, c: string): boolean {
  const m = /^(.*?)(?:이|가|은|는|도)?\s*(?:하나도\s*|많이\s*)?(?:없어서|없으니까?|없다\s*보니|모자라서|부족해서)\s*(.*)$/.exec(c)
  return !!m && topic.test(m[1]) && !topic.test(m[2]) && RULES.some((r) => HIRE_KEYS.has(r.key) && r.key !== 'hireAny' && r.topic.test(m[2]))
}

/**
 * 말에서 상황 질문의 답 읽기 — 같은 질문이 여러 번 나오면 마지막 말이 이긴다(말을 고쳐 말한 것).
 * 질문 전체가 가정이면(… 하면 얼마?) 모두 가정.
 */
export function talkAnswers(text: string, today: string = todayLocalDate()): TalkAnswer[] {
  const out = new Map<QuestionKey, TalkAnswer>()
  const list = joinHire(clausesOf(spaced(text)))
  /** 채용 · 전환 · 휴직 계획으로 이미 읽은 마디 */
  const read = new Set<number>()
  for (const [i, c] of list.entries()) {
    // 바로 뒤 마디가 새 주제를 꺼내지 않고 나머지를 말하면 앞 말에 이어 읽는다
    const after = list[i + 1] ?? ''
    const newTopic = RULES.some((r) => r.key !== 'hireAny' && r.topic.test(after))
    const goesOn = (key: QuestionKey, act?: RegExp) =>
      !newTopic && (LEFT_MORE.test(after) || (NEXT_MORE.test(after) && !!(NEXT_ACT[key] ?? act)?.test(after)))
    for (const r of RULES) {
      if (!r.topic.test(c)) continue
      // '청년 말고 / 시니어로 뽑으신대' — 적어 둔 청년 계획이 그대로인지 묻는다
      if (HIRE_KEYS.has(r.key) && r.key !== 'hireAny' && /말고\s*$/.test(c)) {
        if (!out.has(r.key)) out.set(r.key, { key: r.key, a: 'yes', mode: 'fact', label: TALK_LABEL[r.key], phrase: `${c} ${after}`.slice(0, 60), step: 'check', keep: true })
        read.add(i)
        continue
      }
      if (r.act && !(r.key === 'hireAny' ? (IF.test(c) || NEG.test(c) ? HIRE_PLAN : HIRE_TALK).test(c) : r.act.test(c.replace(r.topic, ' ')))) continue
      if (UNSURE.test(c)) continue
      // D-1107 누구를 뽑는지 말한 마디는 그 이야기로만(같은 말을 두 번 적지 않게)
      if (r.key === 'hireAny' && (NOT_STAFF.test(c) || RULES.some((x) => x.key !== 'hireAny' && HIRE_KEYS.has(x.key) && x.topic.test(c)))) continue
      // '기계 20대 들일 예정' 의 20대는 나이가 아니다
      if (r.key === 'hireYouth' && !/청년|신입|사회\s*초년/.test(c) && /기계|설비|장비|차량|트럭|화물|컴퓨터|노트북|로봇/.test(c)) continue
      if ((r.key === 'acquired' || r.key === 'reopened') && NOT_BEGAN.test(c)) continue
      const mode = IF.test(c) ? 'if' : 'fact'
      const planned = mode === 'fact' && !!planKindOf(r.key)
      // '청년 2명 다 뽑으셨대 · 지난주에 뽑으셨대' — 적어 둔 계획이 있으면 이제 한 것이다(없으면 아무것도 적지 않는다 · hirePlan heardIsNew)
      if (planned && !NEG.test(c) && !LONG_AGO.test(c) && !goesOn(r.key, r.act) && (HIRE_KEYS.has(r.key) ? HIRED.test(c) && !MORE.test(c) && !notHiring(r.key, c.replace(JUST_NOW, ' ')) && plainDid(r.key, c, today) : r.key === 'childcare' && LEFT_NOW.test(c) && !DONE.childcare?.re.test(c))) {
        const was = out.get(r.key)
        // 육아휴직을 쓰고 있다는 답은 그대로 적는다(계획이 아니라 지금 일)
        out.set(r.key, { key: r.key, a: 'yes', mode, label: TALK_LABEL[r.key], phrase: c.slice(0, 60), step: 'did', ...(HIRE_KEYS.has(r.key) ? { keep: true as const } : {}), ...(was && !was.step && was.plan ? { plan: undefined } : {}) })
        read.add(i)
        continue
      }
      // D-1107 지원금 · 안내 · 지금 일하는 분 · 남의 회사 이야기는 채용 계획이 아니다
      if (planned && HIRE_KEYS.has(r.key) && notHiring(r.key, c)) continue
      // '청년이 없으니까 시니어를 뽑는대' — 없다는 쪽은 이 말의 계획이 아니다
      if (r.key !== 'hireAny' && HIRE_KEYS.has(r.key) && lacking(r.topic, c)) continue
      const done = DONE[r.key]
      const ended = !!done && done.re.test(c)
      const still = ended && (goesOn(r.key, r.act) || (!!done.no && PARTLY.test(c)))
      const over = ended && !still && !MORE.test(c)
      if (over && !done.no) {
        continue
      }
      // '사람이 없어서 뽑는대' 의 '없' 은 안 뽑는다는 말이 아니다
      const neg = NEG.test(HIRE_KEYS.has(r.key) ? c.replace(/없어서|없으니까?|없다\s*보니|모자라서|부족해서/g, ' ') : c)
        || (HIRE_KEYS.has(r.key) && dropped(c))
      // '계약직 정규직 전환은 안 하신대' — 계약직이 없다는 말이 아니라 바꾸지 않겠다는 말
      if (r.key === 'contract' && neg && mode === 'fact' && /정규직|무기\s*계약/.test(c) && !/(?:계약직|기간제|비정규직?)\s*(?:직원)?(?:은|는|이|가|도)?\s*(?:한\s*명도|아예|하나도)?\s*없/.test(c)) {
        out.set(r.key, { key: r.key, a: 'yes', mode, label: '정규직 전환', phrase: c.slice(0, 60), step: 'off', keep: true, ...(plainOff(r.key, c, today) ? {} : { unsure: true as const }) })
        continue
      }
      const a = still ? 'yes' : over || neg ? 'no' : 'yes'
      const plan = a === 'yes' && planned ? hireSaid(r.key, c, newTopic ? '' : planAfterOf(list, i), today, after) : null
      // 누구를 뽑는지 말하지 않은 채용은 계획으로 또렷이 읽힐 때만
      if (r.key === 'hireAny' && planned && a === 'yes' && !plan) continue
      out.delete(r.key)
      // 고용지원금 화면은 구독 고객에게 아직 닫혀 있다 — 그 계정에서는 '계획 있음' 까지만 적는다
      const shown = plan && !isCustomerAudience() ? plan : null
      const detail = shown ? hireSaidText(shown, today) : ''
      if (planned && (plan || neg)) read.add(i)
      const off = planned && neg && !over
      const sure = off && plainOff(r.key, c, today)
      // 또렷하지 않은 '안 …' 은 상황 답으로 적지 않는다('3월이 아니라 4월에 뽑으신대' 는 안 뽑는다는 말이 아니다) · 맞는지 모르는 계획도 확인한 뒤에
      const all = r.key === 'hireAny' && offForAll(c)
      const hold = HIRE_KEYS.has(r.key) && ((off && (!sure || (r.key === 'hireAny' && !all))) || !!shown?.flip || (r.key === 'hireAny' && !!shown?.unsure))
      out.set(r.key, { key: r.key, a, mode, label: `${TALK_LABEL[r.key]}${detail ? `(${detail})` : ''}`, phrase: c.slice(0, 60), ...(shown ? { plan: shown } : {}), ...(hold ? { keep: true as const } : {}), ...(off ? { step: 'off' as const, ...(all ? { all: true as const } : {}), ...(sure ? {} : { unsure: true as const }) } : {}) })
    }
    // '정규직으로 이미 바꿨대' — 적어 둔 전환 계획이 있으면 이제 한 것(계약직이 없다는 답은 예전 그대로)
    if (CONVERTED_NOW.test(c) && !NEG.test(c) && !IF.test(c) && !UNSURE.test(c) && !LONG_AGO.test(c) && !PARTLY.test(c)) {
      const was = out.get('contract')
      // '1명 바꿨고 2명 남았대' — 아직 남았다는 답이 먼저
      if (was?.a === 'yes' && !was.step) continue
      out.set('contract', was && was.a === 'no' ? { ...was, plan: undefined, step: 'did' } : { key: 'contract', a: 'yes', mode: 'fact', label: '정규직 전환', phrase: c.slice(0, 60), step: 'did', keep: true })
    }
    // '정규직 전환은 안 하기로 했대' — 계약직이라는 말이 없어도 적어 둔 계획을 내린다
    if (/정규직\s*(?:으로\s*)?(?:전환|바꾸)/.test(c) && NEG.test(c) && !IF.test(c) && !UNSURE.test(c) && !/계약직|기간제|비정규/.test(c)) {
      const was = out.get('contract')
      const loose = plainOff('contract', c, today) ? {} : { unsure: true as const }
      out.set('contract', was ? { ...was, plan: undefined, step: 'off', ...loose } : { key: 'contract', a: 'yes', mode: 'fact', label: '정규직 전환', phrase: c.slice(0, 60), step: 'off', keep: true, ...loose })
    }
    if (isCustomerAudience() || read.has(i)) continue
    // 누구인지 말하지 않은 '정규직 전환은 6월로 늦추신대 · 채용은 5월로 미루신대' — 적어 둔 계획의 때를 옮긴 말
    const key = /정규직/.test(c) ? 'contract' : /채용|뽑/.test(c) && /미루|미뤄|미룬|미뤘|늦추|늦춰|늦춘|연기|당기|당겨|당긴/.test(c) ? 'hireAny' : null
    const said = key && !out.has(key) && !NEG.test(c) && !IF.test(c) && !UNSURE.test(c) ? hireSaid(key, c, newTopic ? '' : planAfterOf(list, i), today, after) : null
    if (key && said && (key === 'contract' || said.moved)) {
      out.set(key, { key, a: 'yes', mode: 'fact', label: `${key === 'contract' ? '정규직 전환 계획' : TALK_LABEL[key]}${hireSaidText(said, today) ? `(${hireSaidText(said, today)})` : ''}`, phrase: c.slice(0, 60), plan: said, keep: true })
      continue
    }
    // 계획이 달라졌을지 모르는데 또렷이 못 읽은 말 — 적어 둔 계획이 있으면 그대로인지 묻는다
    const whole = i > 0 && !read.has(i - 1) && hireTail(c) ? `${list[i - 1]} ${c}` : c
    const loose = hireLoose(whole, today)
    if (!loose) continue
    const was = out.get(loose)
    const phrase = whole.slice(0, 60)
    const guess = was ? null : hireGuess(loose, whole, newTopic ? '' : planAfterOf(list, i), today)
    if (!was) out.set(loose, { key: loose, a: 'yes', mode: 'fact', label: loose === 'contract' ? '정규직 전환 계획' : TALK_LABEL[loose], phrase, step: 'check', keep: true, ...(guess ? { guess } : {}) })
    else if (was.step !== 'check') out.set(loose, { ...was, loose: { phrase, all: loosened(c) } })
  }
  // '청년 두 명 뽑는데 / 한 명은 벌써 구했대' — 누구인지 말하지 않은 못 읽은 말은 방금 읽은 채용 계획에도 걸린다
  const check = out.get('hireAny')
  if (check?.step === 'check') for (const [k, t] of out) if (k !== 'hireAny' && HIRE_KEYS.has(k) && t.plan && !t.loose) out.set(k, { ...t, loose: { phrase: check.phrase, all: loosened(check.phrase) } })
  return [...out.values()]
}

/** 이미 업체에 같은 답이 적혀 있으면 뺀다(다시 기록하자고 하지 않게) — 사실만. D-1107 답은 같아도 계획의 때 · 사람 수 · 안 하기로 한 것을 새로 말했으면 남긴다(fresh · null 은 이미 더 또렷이 적혀 있는 계획이라 통째로 뺀다) */
export function newFacts(answers: readonly TalkAnswer[], stored: (key: QuestionKey) => 'yes' | 'no' | null, fresh: (t: TalkAnswer) => boolean | null = () => false): TalkAnswer[] {
  return answers.filter((t) => {
    if (t.mode !== 'fact') return false
    const news = t.plan || t.step || t.loose ? fresh(t) : false
    return news ?? false ? true : news !== null && !t.keep && stored(t.key) !== t.a
  })
}

/* ------------------------------------------------------------------ */
/* D-503 말한 숫자 → 회사 정보(사실 창고) — 매출 · 영업이익 · 순이익 · 자산 · 부채 · 올해 예상 매출 · 직원 수        */
/* ------------------------------------------------------------------ */

export type TalkNumberKey = 'revenue' | 'expectedRevenue' | 'operatingProfit' | 'netIncome' | 'totalAssets' | 'totalLiabilities' | 'employeeCount'

export interface TalkNumber {
  key: TalkNumberKey
  /** 저장할 값(사실 창고 모양 — 원은 숫자 글자, 직원 수는 'N명') */
  value: string
  /** 화면 값(35억원 · 18명) */
  display: string
  /** 몇 년 숫자인지('2025' · 모르면 '') */
  asOf: string
  label: string
  phrase: string
  /** 지금 적혀 있는 값(화면 글) — 있으면 이 숫자가 그 값을 바꾼다. 더 새 숫자인지 알 수 없을 때만 싣는다(D-1016) */
  was?: string
  /** 그 값이 서류에서 읽었거나 확인한 값이다 — 들은 한마디로 덮지 않고 따로 묻는다 */
  ask?: boolean
}

export const TALK_NUMBER_LABEL: Record<TalkNumberKey, string> = {
  revenue: '매출',
  expectedRevenue: '올해 예상 매출',
  operatingProfit: '영업이익',
  netIncome: '순이익',
  totalAssets: '자산',
  totalLiabilities: '부채',
  employeeCount: '직원 수',
}

/** 돈 글자 → 원(12억 · 12억 5천만 · 3억5000만 · 8천만 · 1,200만 · 1.5억) — 못 읽으면 null */
export function wonOfTalk(text: string): number | null {
  const t = String(text ?? '').replace(/[\s,원]/g, '')
  const m = /^(?:(\d+(?:\.\d+)?)억)?(?:(\d+(?:\.\d+)?)천만)?(?:(\d+(?:\.\d+)?)만)?$/.exec(t)
  if (!m || (!m[1] && !m[2] && !m[3])) return null
  return Math.round(Number(m[1] ?? 0) * 1e8 + Number(m[2] ?? 0) * 1e7 + Number(m[3] ?? 0) * 1e4)
}

/** 12억 3,400만원 · 8,000만원 */
export function wonText(won: number): string {
  const eok = Math.floor(won / 1e8)
  const man = Math.round((won % 1e8) / 1e4)
  return eok > 0 ? `${eok.toLocaleString('ko-KR')}억${man > 0 ? ` ${man.toLocaleString('ko-KR')}만` : ''}원` : `${man.toLocaleString('ko-KR')}만원`
}

const MONEY = /\d[\d,]*(?:\.\d+)?\s*억(?:\s*\d[\d,]*\s*천?\s*만)?|\d[\d,]*(?:\.\d+)?\s*천\s*만|\d[\d,]*\s*만/
/** 돈 주제 — 앞의 것이 먼저(매출총이익 · 매출원가는 매출이 아니다) */
const MONEY_TOPICS: readonly { key: TalkNumberKey; re: RegExp }[] = [
  { key: 'operatingProfit', re: /영업\s*이익/ },
  { key: 'netIncome', re: /당기\s*순\s*이익|순\s*이익/ },
  { key: 'revenue', re: /(?:연\s*)?매출(?:액)?(?!\s*(?:총\s*이익|원가|채권|처|세금|계산서|할인|대금))/ },
  { key: 'totalLiabilities', re: /부채(?:\s*총액)?(?!\s*비율)/ },
  { key: 'totalAssets', re: /자산(?:\s*총액)?(?!\s*(?:가|관리|운용))/ },
]
/** 예전 값이라는 말 — '20명 있었는데 · 20억이었는데'(뒤에 지금 값이 이어진다) */
const WAS = /^\s*원?\s*(?:정도|쯤)?\s*(?:이?\s*있었|이었|였)/
const EXPECT = /예상|목표|전망|될\s*것|예정|정도\s*될|찍을|바라보/
/** 직원 일부 — '배우자 직원 1명 · 청년 직원 3명 · 직원 2명이 퇴사' 는 전체 직원 수가 아니다 */
const PART_BEFORE = /(?:본사|공장|지점|지사|매장|사무실|현장|물류\s*센터|센터|배우자|가족|신규|신입|청년|퇴사(?:한)?|여자|여성|남자|남성|장애인|외국인|계약직|정규직|기간제|사무직?|생산직?|현장직?|영업직?|연구직?|관리직?|고령|시니어|육아|휴직|파견|일용직?|단기|알바|추가|새|새로운|모자란|부족한|나간|그만둔)\s*$/
const STAFF_WORD = /(?:직원|근로자|인원|사원|식구)(?:\s*(?:분|님)?들)?(?!\s*(?:복지|식당|숙소|휴게|교육|급여|월급|퇴직))/
/** D-1016 회사 전체 · 한 해 숫자가 아닌 말 — '월 매출 · 온라인 매출 · 개인 자산 · A법인 매출 · 가공매출'(판정이 쓰는 칸이라 잘못 적느니 안 적는다) */
const PART_MONEY =
  /(?:(?<![가-힣\d])월|한\s*달|월\s*평균|매달|매월|하루|일\s*평균|주간|분기|반기|상반기|하반기|\d\s*월|온라인|오프라인|수출|해외|국내|내수|신규|개인|개인\s*사업자?|대표님?|사장님?|사모님|부동산|금융|유동|비유동|고정|유형|무형|재고|당좌|투자|담보|가업|(?<![가-힣])[A-Za-z0-9]\s*법인|다른\s*(?:법인|회사)|가공|미수|외상|누락|(?:1\s*인|한\s*명|인|명)\s*당|세금\s*계산서)\s*(?:의\s*)?$/
/** 우리 회사 숫자가 아닌 말 — '경쟁사 직원 80명 · 거래처 매출이 100억 · 사모님 회사 매출 · 전 직장'('거래처 3곳에서 매출 35억' 은 우리 매출이다) */
const NOT_OURS = /(?:경쟁\s*(?:사|업체)|동종\s*(?:업계|업체)?|같은\s*업종|업계|거래처|납품처|협력사|친구|지인|아는\s*(?:대표님?|사장님?|업체|회사|분|곳)|옆\s*(?:회사|공장|집)|모회사|자회사|관계사|계열사|전\s*직장)(?:들|네)?(?:은|는|이|가|의|도|한테는)?\s+(?!소개|추천|통해|통한|덕분)(?:(?!\S*(?:에서|한테|으로|우리|저희)(?:\s|$))\S+\s+){0,2}(?:연\s*)?(?:매출|직원|인원|영업\s*이익|순\s*이익|자산|부채)|(?:사모님|남편분?|아내|형님?|동생|아버님?|아버지|부친|모친|아들|따님|아드님|딸|가족)\s*(?:네)?\s*(?:회사|법인|사업)|다니(?:셨|던|신)/
/** 지금 이야기가 아닌 말 — '예전에 매출 100억 · 한창때 직원 40명 · 코로나 전엔' */
const OLD_TIMES = /예전|옛날|한때|한창|전성기|과거|당시|코로나\s*(?:이?전|때)/
/** 한 해를 다 센 숫자가 아닌 말 — '9월까지 매출 · 3분기까지 · 상반기' */
const PART_YEAR = /\d\s*월|분기|반기|(?:이번|지난|저번)\s*달/
const NEGATIVE = /적자|손실|마이너스|[-−△▲]\s*(?=\d)/
/** 숫자 낱말과 숫자 사이에 끼어도 되는 말 */
const YEAR_WORD = '(?:20)?\\d{2}\\s*년도?|재작년|작년|지난\\s*해|전년|올해|금년|이번\\s*해|지금|현재|이제'
const LINK = new RegExp(`^(?:액|총액|은|는|이|가|도|에|엔|에는|수|수가|수는|규모|규모가|규모는|총|모두|전부|약|한|거의|대략|대충|연|연간|연평균|기준|기준으로|예상|목표|목표는|목표가|전망|(?:${YEAR_WORD})(?:은|는|에|엔|에는|이|도|부터|기준)?|최근|이번|요즘|요즘은|최근에는|작년보다|전년보다|작년\\s*대비|:|=)$`)
const linked = (between: string): boolean => {
  const s = between.replace(/작년\s*(?:보다|대비)|전년\s*(?:보다|대비)/g, ' ').replace(/[:=,()·/]/g, ' ').trim()
  return !s || s.split(/\s+/).every((w) => LINK.test(w))
}
/** 앞 값에서 지금 값으로 — '20억에서 28억으로 · 5억 늘어서 28억 · 20명 있던 게 12명으로 · 20명이었다가 12명' */
const TURNED = /^\s*원?\s*(?:정도|쯤)?\s*(?:에서|(?:이|을|나)?\s*(?:더\s*)?(?:늘|줄|증가|감소|올라|올랐|떨어|빠져)[가-힣]*|(?:이|가)?\s*(?:있던|있었던)\s*(?:게|것이|거에서)|(?:이)?(?:었|였)(?:다가|는데)|(?:이)?\s*있었(?:다가|는데)|인데|이고|→|->)\s*/
/** 숫자 뒤에 와도 되는 말 — 이 밖의 말이 오면 그 숫자는 회사의 숫자가 아니다('미만이라 · 넘으면 · 대출 필요 · 육아휴직 중 · 퇴직금') */
const FIGURE_END =
  /^(?:원|정도|전원|났|남는|에\s*$|쯤|가량|이래|이래요|이?요(?=\s*$|\s+(?:직원|매출|부채|자산|영업|순이익|작년|재작년|올해|지금))|이?[고구]요|이구(?=\s|$)|이고|이며|인데|이라고|이라서?(?=\s|$)|이에요|이야|입니다|이다|래|래요|이랍|대(?=\s|$)|규모|수준|나온|나왔|나와|나옴|찍었|올렸|달성|기록|했대|했음|했다|했고|됐|된대|된다|됨|있대|있음|있고|있어|있는데|있다|있습|계시|근무|재직|일하|일한|이\s*(?:다\s|모두|전부|일하|근무|있|재직)|예상|목표|전망|이\s*(?:목표|예상)|으로\s*(?:늘었|늘어|줄었|줄어|증가했|감소했|올랐|올라|떨어졌|떨어져|예상|추정|적|바꿔|바꾸|고쳐|기록|수정|저장|입력|변경|넣어|해\s*(?:줘|주))|까지\s*(?:늘었|늘어났|줄었|올랐)|만?\s*\d{2}\s*세\s*이상\s*\d+\s*명|그중|중(?=\s|$)|[(,./+·)]|(?:연\s*)?매출|영업\s*이익|순\s*이익|당기|부채|자산|자본|직원|근로자|상시|4대|대표|설립|업력|가지급|청년\s*\d|월급|급여|연구소|벤처|특허|업종|제조|신용|재작년|작년|올해|지금|현재|(?:20)?\d{2}\s*년)/

/** '2억 3천 · 3억 6천5백 · 2억3500 · 5천5백만 · 2,800백만원' → '○억 ○만' 꼴(만을 빼고 말하는 흔한 말) */
const tidyMoney = (c: string): string =>
  c
    .replace(/(\d[\d,]*)\s*백만\s*(?=원|\s|$|[,./)])/g, (h, n: string) => {
      const v = Number(n.replace(/,/g, ''))
      return v >= 100 ? `${Math.floor(v / 100)}억${v % 100 ? ` ${v % 100}00만` : ''}` : v ? `${v}00만` : h
    })
    .replace(/(\d)\s*천\s*(\d)\s*백\s*만/g, '$1$200만')
    .replace(/(억)\s*(\d)\s*천\s*(\d)\s*백(?!\s*만)/g, '$1 $2$300만')
    .replace(/(억)\s*(\d)\s*천(?!\s*[\d만])/g, '$1 $2000만')
    .replace(/(억)\s*(\d{3,4})(?![\d,]|\s*(?:만|천|억|명|년|월))/g, '$1 $2만')
const RANGE = new RegExp(`\\d[\\d,.]*\\s*(?:억|만|명|천만)?\\s*(?:~|-|∼|에서)\\s*\\d[\\d,.]*\\s*(?:억|명|천만|만)\\s*(?:사이|정도|원|$|\\s*직원)|\\d\\s*(?:억|명)?\\s*[~∼]\\s*\\d`)

function yearOf(clause: string, thisYear: number): string {
  if (/재작년/.test(clause)) return String(thisYear - 2)
  if (/작년(?!\s*(?:보다|대비))|지난\s*해|전년(?!\s*(?:보다|대비))/.test(clause)) return String(thisYear - 1)
  const y = /(20\d{2})\s*년/.exec(clause) ?? /(?<!\d)(\d{2})\s*년(?!\s*(?:차|째|전|된|동안|근속|만))/.exec(clause)
  if (y) {
    const n = y[1].length === 2 ? 2000 + Number(y[1]) : Number(y[1])
    if (n <= thisYear && n >= thisYear - 15) return String(n)
  }
  if (/올해|금년|이번\s*해/.test(clause)) return String(thisYear)
  return ''
}

/**
 * 말에서 회사 숫자 읽기 — 숫자 낱말('매출 · 직원')과 숫자가 바로 이어지고, 숫자 뒤에 다른 이야기가 붙지 않은 것만. 가정(…이면?)은 읽지 않는다.
 * D-1016 사이나 뒤에 모르는 말이 끼면('매출 감소로 3억 대출 · 직원 3명 육아휴직 중 · 매출 120억 미만이라') 회사의 숫자로 적지 않는다.
 * 해를 달리한 숫자를 여러 개 말했으면 가장 최근 해('작년 28억, 재작년 20억' → 28억).
 */
export function talkNumbers(text: string, thisYear: number): TalkNumber[] {
  type Topic = Exclude<TalkNumberKey, 'expectedRevenue'>
  const out = new Map<TalkNumberKey, TalkNumber>()
  const put = (n: TalkNumber) => {
    const had = out.get(n.key)
    if (had && n.asOf && (had.asOf ? Number(had.asOf) > Number(n.asOf) : Number(n.asOf) < thisYear)) return
    out.delete(n.key)
    out.set(n.key, n)
  }
  const topicsIn = (c: string) => {
    const all: { key: Topic; at: number; end: number }[] = []
    for (const t of [...MONEY_TOPICS, { key: 'employeeCount' as const, re: STAFF_WORD }]) {
      for (const m of c.matchAll(new RegExp(t.re.source, 'g'))) if (!all.some((x) => m.index < x.end && m.index + m[0].length > x.at)) all.push({ key: t.key as Topic, at: m.index, end: m.index + m[0].length })
    }
    return all.sort((a, b) => a.at - b.at)
  }
  /** 숫자 하나 — 그 자리에서 읽은 값 */
  const figure = (key: Topic, c: string, from: number): { value: string; display: string; at: number; end: number } | null => {
    const m = (key === 'employeeCount' ? /(?<![\d~])\d{1,4}\s*명/ : MONEY).exec(c.slice(from))
    if (!m) return null
    const at = from + m.index
    const end = at + m[0].length
    if (key === 'employeeCount') {
      const n = Number(/\d+/.exec(m[0])?.[0])
      return n > 0 && n < 5000 ? { value: `${n}명`, display: `${n}명`, at, end } : null
    }
    const won = wonOfTalk(m[0])
    return won ? { value: String(won), display: wonText(won), at, end } : null
  }
  /** 바로 앞에 말한 숫자 낱말 — 다음 마디가 '작년 28억 · 지금은 12명' 처럼 해 · 지금으로 이어질 때 */
  let last: Topic | null = null
  // 말로 받아 적은 '직원 열두 명 · 매출 삼십오억' 도 숫자로(D-830 과 같은 읽기)
  for (const c of clausesOf(String(text ?? '').replace(/(\d),(?=\d{3}(?!\d))/g, '$1')).map((x) => tidyMoney(normalizeSpoken(x)))) {
    const before: Topic | null = last
    last = null
    if (IF.test(c) || NOT_OURS.test(c) || OLD_TIMES.test(c) || RANGE.test(c)) continue
    const topics = topicsIn(c)
    if (!topics.length && !/\d/.test(c)) last = before
    const seen = new Map<Topic, number>()
    /** from 부터 이어지는 숫자들을 읽는다 — 해가 붙은 것은 이어서('25년 20억 26년 28억') · 달라졌다는 말 뒤에는 지금 값 */
    const readFrom = (key: Topic, from: number, until: number, lead: string) => {
      let cur = from
      let turned = ''
      let yearSaid = yearOf(lead, thisYear)
      for (let i = 0; i < 4; i++) {
        const f = figure(key, c, cur)
        if (!f || f.at >= until) return
        const between = c.slice(cur, f.at)
        const stepped = i > 0 && !turned
        // 두 번째 숫자부터는 해가 붙어 있어야 같은 이야기다('매출 28억 대출 5억')
        if (!linked(between) || (stepped && !yearOf(between, thisYear) && !/지금|현재|이제/.test(between))) return
        const y = yearOf(between, thisYear)
        if (y) yearSaid = y
        const rest = c.slice(f.end, until)
        const said = `${lead} ${between}`
        if (PART_YEAR.test(said)) return
        const move = TURNED.exec(rest)
        const nextFig = move ? figure(key, c, f.end + move[0].length) : null
        const toNext = nextFig ? c.slice(f.end + (move?.[0].length ?? 0), nextFig.at) : ''
        // '28억에서 올해 35억 목표' 의 35억은 지금 값이 아니라 목표다 — 앞 값이 지금 값
        const goal = !!nextFig && EXPECT.test(`${toNext} ${c.slice(nextFig.end, nextFig.end + 8)}`)
        if (move && nextFig && nextFig.at < until && linked(toNext) && !goal) {
          turned = move[0]
          cur = f.end + move[0].length
          // 앞 값에 붙은 해는 앞 값의 것이다('작년 20억에서 올해 28억')
          yearSaid = ''
          continue
        }
        const tail = rest.replace(/^\s*원/, '').trimStart()
        const words = tail.split(/\s+/)
        const expect = key === 'revenue' && EXPECT.test(`${lead.trim().split(/\s+/).pop() ?? ''} ${between} ${new RegExp(`^(?:${YEAR_WORD})`).test(words[0] ?? '') || goal ? '' : words.slice(0, 2).join(' ')}`)
        const past = WAS.test(rest)
        const ok = !tail || past || goal || FIGURE_END.test(tail) || (turned !== '' && /^(?:으로|로|이|$)/.test(tail)) || expect
        const minus = NEGATIVE.test(`${between} ${words.slice(0, 3).join(' ')}`) || /[-−]\s*$/.test(between)
        last = key
        if (!ok && !minus) {
          // '직원이 두 명 그만둬서 지금은 10명' — 첫 숫자는 회사 숫자가 아니어도 '지금은' 뒤는 지금 값
          const now = /(?<![가-힣])(?:지금|현재|이제)(?:은|는)?\s*(?:총|모두|전부)?\s*(?=\d)/.exec(rest)
          if (!now) return
          cur = f.end + now.index
          yearSaid = ''
          continue
        }
        if (minus) return
        const nowish = key !== 'employeeCount' || !yearSaid || yearSaid === String(thisYear)
        // '직원 20명이었대 · 매출 100억이었대' — 해를 말하지 않은 지난 값은 지금 값이 아니다. 다음 마디의 지금 값을 기다린다
        if (!(past && !(key !== 'employeeCount' && yearSaid)) && nowish) {
          const k: TalkNumberKey = expect ? 'expectedRevenue' : key
          put({ key: k, value: f.value, display: f.display, asOf: key === 'employeeCount' ? '' : expect ? String(thisYear) : yearSaid, label: TALK_NUMBER_LABEL[k], phrase: c.slice(0, 60) })
          seen.set(key, (seen.get(key) ?? 0) + 1)
        }
        turned = ''
        cur = f.end + (/^\s*원/.exec(rest)?.[0].length ?? 0) + (/^\s*(?:이고|이며|인데|이래|정도|예상|목표|에서)/.exec(rest.replace(/^\s*원/, ''))?.[0].length ?? 0)
      }
    }
    // 앞 마디의 숫자 낱말을 이어받는다 — '작년 28억' · '지금은 12명' · '35억으로 늘었대'
    if (before && (topics.length === 0 || topics[0].at > 0)) {
      const until = topics[0]?.at ?? c.length
      const f = figure(before, c, 0)
      const led = f ? c.slice(0, f.at) : ''
      if (f && f.at < until && linked(led) && (new RegExp(YEAR_WORD).test(led) || /총|모두|전부/.test(led) || (!led.trim() && /^\s*원?\s*(?:으로|로|까지)\s*(?:늘|줄|증가|감소|올|떨어)/.test(c.slice(f.end))))) readFrom(before, 0, until, '')
    }
    topics.forEach((t, i) => {
      const until = topics[i + 1]?.at ?? c.length
      const from = topics[i - 1]?.end ?? 0
      const lead = c.slice(from, t.at)
      const partOf = t.key === 'employeeCount' ? PART_BEFORE.test(lead) : PART_MONEY.test(lead) || /(?<!우리|저희|이|그|본|해당)(?<=[가-힣])\s회사\s*$/.test(lead)
      if (partOf) return
      const f = figure(t.key, c, t.end)
      if (f && f.at < until && linked(c.slice(t.end, f.at))) return readFrom(t.key, t.end, until, i ? lead.replace(new RegExp(`.*(?:${MONEY.source}|\\d+\\s*명)`), '') : lead)
      // 뒤에 없으면 바로 앞에 붙은 숫자만 — '35억 매출'
      const b = t.key === 'employeeCount' ? null : new RegExp(`(${MONEY.source})\\s*원?\\s*(?:의|짜리)?\\s*$`).exec(lead)
      const won = b ? wonOfTalk(b[1]) : null
      if (b && won && !PART_YEAR.test(lead) && !NEGATIVE.test(c.slice(t.end, t.end + 8))) {
        put({ key: t.key, value: String(won), display: wonText(won), asOf: yearOf(lead, thisYear), label: TALK_NUMBER_LABEL[t.key], phrase: c.slice(0, 60) })
        last = t.key
        return
      }
      // '직원 2명 뽑고 싶대 / 지금 12명' — 못 읽었어도 무슨 이야기였는지는 안다
      last = t.key
    })
    // 한 마디에 '매출 10억 … 매출 20억' 처럼 해도 없이 두 번이면 어느 것인지 모른다
    for (const [key, n] of seen) if (n > 1 && !out.get(key)?.asOf && topics.filter((t) => t.key === key).length > 1) out.delete(key)
  }
  return [...out.values()]
}

/** 이미 같은 숫자가 적혀 있으면 뺀다 — stored 는 사실 창고의 지금 값(원 숫자 글자 · '12명(대표 포함)') */
export function newNumbers(nums: readonly TalkNumber[], stored: (key: TalkNumberKey) => string): TalkNumber[] {
  return nums.filter((n) => {
    const cur = String(stored(n.key) ?? '').trim()
    if (!cur) return true
    if (n.key === 'employeeCount') return Number(/\d+/.exec(cur)?.[0] ?? NaN) !== Number(/\d+/.exec(n.value)?.[0])
    return Number(cur.replace(/[^\d.-]/g, '')) !== Number(n.value)
  })
}

/* ------------------------------------------------------------------ */
/* 날짜 말 읽기 — 다음 약속(talkAppt.ts) · 할 일 · 일정이 같이 쓴다              */
/* ------------------------------------------------------------------ */

const DOW: Record<string, number> = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 }
const isoOf = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
const dayOf = (iso: string) => new Date(`${iso}T00:00:00Z`)
const plus = (iso: string, n: number) => {
  const d = dayOf(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return isoOf(d)
}
/** 있는 날짜만(2월 30일 같은 것은 버림) */
const realIso = (y: number, m: number, d: number): string => {
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? isoOf(t) : ''
}

const DAY_THEN_WEEKDAY = /((?<!주\s*)\d{1,2}\s*일|(?<![\d/])\d{1,2}\s*\/\s*\d{1,2})\s*(?:[(（]\s*[월화수목금토일](?:요일)?\s*[)）]|[월화수목금토일]요일)/g

/** 마디의 날짜 말 → 날짜(오늘 기준 · 지난 날은 '') — 주는 월요일부터 */
export function dateOfTalk(clause: string, today: string): string {
  // D-1016 '1월 27일 수요일 · 27일(수)' — 날짜가 먼저다(예전에는 요일만 읽어 이번 주 수요일로 들어갔다)
  const c = clause.replace(DAY_THEN_WEEKDAY, '$1 ')
  // D-898 해까지 말한 날짜('2028년 3월 2일') — 그 해 그날(전에는 해를 버려 올해 · 내년 그날로 읽었다). 지난 날은 다른 날짜 말처럼 읽지 않는다
  const full = /(?<!\d)((?:19|20)\d{2})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(c)
  if (full) {
    const f = realIso(Number(full[1]), Number(full[2]), Number(full[3]))
    return f && f >= today ? f : ''
  }
  const dow = dayOf(today).getUTCDay()
  const monday = plus(today, -((dow + 6) % 7))
  const wk = /(다다음\s*주|다음\s*주|이번\s*주|담주)?\s*([월화수목금토일])요일/.exec(c)
  let d = ''
  if (wk) {
    const target = DOW[wk[2]]
    const off = (target + 6) % 7 // 월=0 … 일=6
    if (wk[1]) d = plus(monday, (/다다음/.test(wk[1]) ? 14 : /다음|담주/.test(wk[1]) ? 7 : 0) + off)
    else d = plus(today, ((target - dow + 7) % 7) || 7) // 'X요일' 만 — 다가오는 그 요일(오늘이면 다음 주)
  } else if (/글피/.test(c)) d = plus(today, 3)
  else if (/모레/.test(c)) d = plus(today, 2)
  else if (/내일/.test(c)) d = plus(today, 1)
  else if (/오늘/.test(c)) d = today
  else {
    const md = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(c) ?? /(?<![\d/])(\d{1,2})\s*\/\s*(\d{1,2})(?![\d/])/.exec(c)
    const nextMonth = /다음\s*달\s*(\d{1,2})\s*일/.exec(c)
    const after = /(\d{1,2})\s*(일|주)\s*(뒤|후)/.exec(c)
    const y = Number(today.slice(0, 4))
    // '작년 12월 3일' 은 앞날이 아니다(해를 버려 다가오는 12월 3일로 읽던 것)
    if (md && /(?:작년|지난\s*해|전년)\s*\d{1,2}\s*월/.test(c)) d = ''
    else if (md) {
      // D-844 '내년 12월 20일' — 올해 그날이 아직 안 왔어도 내년이다
      const nextYear = /(?:내년|명년)\s*\d{1,2}\s*월\s*\d{1,2}\s*일/.test(c)
      d = realIso(nextYear ? y + 1 : y, Number(md[1]), Number(md[2]))
      if (!nextYear && d && d < today) d = realIso(y + 1, Number(md[1]), Number(md[2]))
    } else if (nextMonth) {
      const m = Number(today.slice(5, 7))
      d = m === 12 ? realIso(y + 1, 1, Number(nextMonth[1])) : realIso(y, m + 1, Number(nextMonth[1]))
    } else if (after) d = plus(today, Number(after[1]) * (after[2] === '주' ? 7 : 1))
    else d = looseDate(c, today, monday, dow)
  }
  return d && d >= today ? d : ''
}

/** 그 달의 마지막 날 */
const lastDayOf = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate()

/** D-837 느슨한 날짜 말 — 위의 분명한 말(요일 · 내일 · 12월 20일 · 3일 뒤)이 없을 때만 읽는다 */
/** D-844 이름으로 부르는 날 — 날짜가 늘 같은 것은 달 · 날, 음력 명절은 공휴일 표(쉬는 날과 같은 표 `krHolidays.ts`)에서 */
const NAMED_DAYS: readonly { re: RegExp; md?: [number, number]; holiday?: string }[] = [
  { re: /크리스마스\s*이브/, md: [12, 24] },
  { re: /크리스마스|성탄절/, md: [12, 25] },
  { re: /새해\s*첫\s*날|신정/, md: [1, 1] },
  { re: /삼일절/, md: [3, 1] },
  { re: /어린이\s*날/, md: [5, 5] },
  { re: /어버이\s*날/, md: [5, 8] },
  { re: /현충일/, md: [6, 6] },
  { re: /광복절/, md: [8, 15] },
  { re: /개천절/, md: [10, 3] },
  { re: /한글날/, md: [10, 9] },
  { re: /근로자의\s*날|노동절/, md: [5, 1] },
  { re: /제헌절/, md: [7, 17] },
  { re: /설날|구정/, holiday: '설날' },
  { re: /추석|한가위/, holiday: '추석' },
  { re: /부처님\s*오신\s*날|석가\s*탄신일/, holiday: '부처님오신날' },
]
export const NAMED_DAY_SRC = '(?:크리스마스\\s*이브|크리스마스|성탄절|새해\\s*첫\\s*날|신정|삼일절|어린이\\s*날|어버이\\s*날|현충일|제헌절|광복절|개천절|한글날|근로자의\\s*날|노동절|설날|구정|추석|한가위|부처님\\s*오신\\s*날|석가\\s*탄신일)'
/**
 * 이름으로 부른 날이 **날짜로 쓰인 자리** — 뒤에 '에 · 당일 · 까지' 가 붙거나 일정을 묻는 말일 때만('추석 선물 보내기' 의 추석은 날짜가 아니다).
 * '크리스마스 이브 · 새해 첫날' 은 그 자체로 하루를 이르는 말이라 토씨 없이도.
 */
const NAMED_DATE_SRC = `(?:크리스마스\\s*이브|새해\\s*첫\\s*날)|${NAMED_DAY_SRC}(?:\\s*연휴)?(?:\\s*당일|(?=에는|에|엔|까지|\\s+(?:일정|약속|스케줄)))`
const NAMED_DATE = new RegExp(NAMED_DATE_SRC)
/** D-844 'N월 초 · 중순 · 말'(내년 N월 …) · 'N월에 · N월 안에' — 달만 말한 날짜 */
const MONTH_PART_SRC = '(?:(?:내년|명년)\\s*)?(?<![\\d/.])\\d{1,2}\\s*월\\s*(?:초순|초|중순|하순|말)(?!\\s*\\d)'
const MONTH_ONLY_SRC = '(?:(?:내년|명년)\\s*)?(?<![\\d/.])\\d{1,2}\\s*월(?:\\s*(?:중에|중으로|안에|안으로|내로)|(?=에는|에|엔|까지))'
const MID_SRC = '다음\\s*달\\s*중순|(?:이번\\s*달|이달)\\s*중순|(?<![월\\d]\\s?)중순(?=에|엔|까지|쯤)'
/**
 * D-844 느슨한 기한 말 — '이번 주 안에 · 이번 주에 · 다음 주에 · 이번 달 안에 · 다음 달에 · 올해 안에 · 3월에'.
 * 넣으라는 말인 것이 이미 분명할 때만 날짜로 읽고 내용에서 뗀다(이 말만으로 할 일 말이라고 보지 않는다 — `todoCommand DATE_WORD` 는 LOOSE_DATE 까지만).
 */
export const SOFT_DATE = new RegExp(
  `(?:이번\\s*주|금주)\\s*(?:안에|안으로|내로|내에|중에|중으로|에|까지)(?!\\s*[월화수목금토일]요일)|(?:다음\\s*주|담주)\\s*(?:안에|안으로|내로|내에|중에|중으로|에|까지)(?!\\s*[월화수목금토일]요일)|(?:이번\\s*달|이달)\\s*(?:안에|안으로|내로|내에|중에|중으로|에|까지)|다음\\s*달\\s*(?:안에|안으로|내로|내에|중에|중으로|에|까지)|(?:올해|금년)\\s*(?:안에|안으로|내로|내에|까지)|연내|${MONTH_ONLY_SRC}`,
)
const LOOSE_BASE =
  /(?:\d{1,2}|한|두|세|석|네|넉)\s*달\s*(?:뒤|후)|다음\s*주말|담주\s*주말|(?:이번\s*)?주말|다음\s*주\s*초|담주\s*초|다음\s*달\s*(?:초|말)|월초|월말|말일|(?:이번\s*달|이달)\s*말|연말(?!\s*정산)|(?:이번\s*달|이달)\s*\d{1,2}\s*일|(?<![\d월/.])(?<!(?:주|총|약|연|매달|한\s*달에)\s?)(?:[12]\d|3[01]|[1-9])\s*일(?=날|에|까지|부터|자|은|는|로|\s|$)(?!\s*(?:뒤|후|동안|간|치|째|차|분|이내|내에|안에|안으로|연속|전|마다|만에|만\s|정도|가량|쯤|씩|넘|걸|남|지나|이상|이하|밖에|짜리|근무|출근|휴가|연차|쉬))/
/** D-837 느슨한 날짜 말 + D-844 이름으로 부르는 날 · 'N월 초 · 중순 · 말' · '중순' */
export const LOOSE_DATE = new RegExp(`${LOOSE_BASE.source}|${NAMED_DATE_SRC}|${MONTH_PART_SRC}|${MID_SRC}`)
/**
 * '20일'(이번 달 · 지났으면 다음 달) · '이번 달 20일' · '한 달 뒤' · '월말 · 이달 말 · 연말' · '다음 달 초 · 말' · '다음 주 초' · '주말 · 다음 주말'.
 * 예전에는 이런 말이 날짜로 읽히지 않아 '20일 미팅 일정에 넣어 줘' 가 **오늘**로 들어갔다(날짜 말은 내용에 남은 채).
 */
function looseDate(c: string, today: string, monday: string, dow: number): string {
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7))
  const day = Number(today.slice(8, 10))
  const monthsAfter = /(\d{1,2}|한|두|세|석|네|넉)\s*달\s*(?:뒤|후)/.exec(c)
  if (monthsAfter) {
    const n = /^\d/.test(monthsAfter[1]) ? Number(monthsAfter[1]) : ({ 한: 1, 두: 2, 세: 3, 석: 3, 네: 4, 넉: 4 } as Record<string, number>)[monthsAfter[1]]
    const total = m - 1 + n
    const ty = y + Math.floor(total / 12)
    const tm = (total % 12) + 1
    return realIso(ty, tm, Math.min(day, lastDayOf(ty, tm)))
  }
  if (/다음\s*주말|담주\s*주말/.test(c)) return plus(monday, 12)
  if (/주말/.test(c)) return dow === 0 ? today : plus(monday, 5)
  if (/다음\s*주\s*초|담주\s*초/.test(c)) return plus(monday, 7)
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 }
  // D-844 이름으로 부르는 날 — '크리스마스에 · 설날에 · 추석 당일'
  const named = NAMED_DATE.exec(c)
  if (named) {
    const hit = NAMED_DAYS.find((n) => n.re.test(named[0]))
    if (hit?.md) {
      const here = realIso(y, hit.md[0], hit.md[1])
      return here >= today ? here : realIso(y + 1, hit.md[0], hit.md[1])
    }
    if (hit?.holiday) {
      for (const yy of [y, y + 1]) {
        const day0 = (KR_PUBLIC_HOLIDAYS[yy] ?? []).find((h) => h.name === hit.holiday)?.date
        if (day0 && day0 >= today) return day0
      }
      return ''
    }
  }
  // D-844 'N월 초 · 중순 · 말'(내년 N월 …) — 그 달 1일 · 15일 · 마지막 날. 지난 달이면 다음 해 · 이번 달인데 그날이 지났으면 읽지 않는다
  const part = /(?:(내년|명년)\s*)?(?<![\d/.])(\d{1,2})\s*월\s*(초순|초|중순|하순|말)(?!\s*\d)/.exec(c)
  if (part) {
    const mm = Number(part[2])
    if (mm < 1 || mm > 12) return ''
    const yy = part[1] ? y + 1 : mm < m ? y + 1 : y
    const dd = part[3].startsWith('초') ? 1 : part[3] === '중순' ? 15 : part[3] === '하순' ? 21 : lastDayOf(yy, mm)
    const iso = realIso(yy, mm, dd)
    return iso >= today ? iso : ''
  }
  if (/다음\s*달\s*중순/.test(c)) return realIso(next.y, next.m, 15)
  if (/(?:이번\s*달|이달)\s*중순|(?<![월\d]\s?)중순(?=에|엔|까지|쯤)/.test(c)) {
    const iso = realIso(y, m, 15)
    return iso >= today ? iso : ''
  }
  if (/다음\s*달\s*초|월초/.test(c)) return realIso(next.y, next.m, 1)
  if (/다음\s*달\s*말/.test(c)) return realIso(next.y, next.m, lastDayOf(next.y, next.m))
  if (/월말|말일|(?:이번\s*달|이달)\s*말/.test(c)) return realIso(y, m, lastDayOf(y, m))
  if (/연말(?!\s*정산)/.test(c)) return realIso(y, 12, 31)
  const thisMonth = /(?:이번\s*달|이달)\s*(\d{1,2})\s*일/.exec(c)
  if (thisMonth) return realIso(y, m, Number(thisMonth[1]))
  const only = /(?<![\d월/.])(?<!(?:주|총|약|연|매달|한\s*달에)\s?)([12]\d|3[01]|[1-9])\s*일(?=날|에|까지|부터|자|은|는|로|\s|$)(?!\s*(?:뒤|후|동안|간|치|째|차|분|이내|내에|안에|안으로|연속|전|마다|만에|만\s|정도|가량|쯤|씩|넘|걸|남|지나|이상|이하|밖에|짜리|근무|출근|휴가|연차|쉬))/.exec(c)
  if (only) {
    const n = Number(only[1])
    if (n < 1 || n > 31) return ''
    // 이번 달 그날이 지났으면 다음 달 그날
    const here = realIso(y, m, n)
    return here && here >= today ? here : realIso(next.y, next.m, n)
  }
  // D-844 '매달 25일 급여 이체' — 다가오는 그날(되풀이는 달력에서 · 내용에 '매달 25일' 이 남는다)
  const monthly = /매(?:달|월)\s*(\d{1,2})\s*일/.exec(c)
  if (monthly) {
    const n = Number(monthly[1])
    const here = realIso(y, m, n)
    return here && here >= today ? here : realIso(next.y, next.m, n)
  }
  // D-844 느슨한 기한 말 — 이번 주(금요일 · 지났으면 일요일) · 다음 주(월요일 · '안에' 는 금요일) · 이번 달(말일) · 다음 달(1일 · '안에' 는 말일) · 올해(12/31)
  if (/(?:이번\s*주|금주)\s*(?:안에|안으로|내로|내에|중에|중으로|에|까지)(?!\s*[월화수목금토일]요일)/.test(c)) {
    const fri = plus(monday, 4)
    return fri >= today ? fri : plus(monday, 6)
  }
  if (/(?:다음\s*주|담주)\s*(?:안에|안으로|내로|내에|까지)(?!\s*[월화수목금토일]요일)/.test(c)) return plus(monday, 11)
  if (/(?:다음\s*주|담주)\s*(?:중에|중으로|에)(?!\s*[월화수목금토일]요일)/.test(c)) return plus(monday, 7)
  if (/(?:이번\s*달|이달)\s*(?:안에|안으로|내로|내에|중에|중으로|에|까지)/.test(c)) return realIso(y, m, lastDayOf(y, m))
  if (/다음\s*달\s*(?:안에|안으로|내로|내에|까지)/.test(c)) return realIso(next.y, next.m, lastDayOf(next.y, next.m))
  if (/다음\s*달\s*(?:중에|중으로|에)/.test(c)) return realIso(next.y, next.m, 1)
  if (/(?:올해|금년)\s*(?:안에|안으로|내로|내에|까지)|연내/.test(c)) return realIso(y, 12, 31)
  // 'N월에 · N월 안에'(내년 N월 …) — 그 달 1일('안에 · 까지' 는 말일). 이번 달은 읽지 않는다(며칠인지 모른다)
  const monthOnly = /(?:(내년|명년)\s*)?(?<![\d/.])(\d{1,2})\s*월(?:\s*(중에|중으로|안에|안으로|내로)|(?=(에는|에|엔|까지)))/.exec(c)
  if (monthOnly) {
    const mm = Number(monthOnly[2])
    if (mm < 1 || mm > 12 || (!monthOnly[1] && mm === m)) return ''
    const yy = monthOnly[1] ? y + 1 : mm < m ? y + 1 : y
    const by = /안에|안으로|내로/.test(monthOnly[3] ?? '') || monthOnly[4] === '까지'
    return realIso(yy, mm, by ? lastDayOf(yy, mm) : 1)
  }
  return ''
}

