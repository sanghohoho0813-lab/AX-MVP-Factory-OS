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

export type TalkMode = 'fact' | 'if'

export interface TalkAnswer {
  key: QuestionKey
  a: 'yes' | 'no'
  mode: TalkMode
  /** 화면에 쓰는 짧은 이름(청년 채용 계획 …) */
  label: string
  /** 읽은 마디(근거) */
  phrase: string
}

/** 짧은 이름 — 상황 예시 질문과 같은 뜻 */
export const TALK_LABEL: Record<QuestionKey, string> = {
  hireYouth: '청년(만 15~34세) 채용 계획',
  hireSenior: '만 60세 이상 채용 계획',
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
/** 주제 낱말 + (있으면) 행동 낱말 — 둘 다 한 마디 안에 있어야 읽는다 */
const RULES: readonly { key: QuestionKey; topic: RegExp; act?: RegExp }[] = [
  { key: 'hireYouth', topic: /청년|20\s*대|신입|사회\s*초년/, act: HIRE },
  { key: 'hireSenior', topic: /(만\s*)?6\d\s*세|고령|어르신|시니어|노인/, act: HIRE },
  { key: 'hireWoman', topic: /경력\s*단절|경단녀/, act: HIRE },
  { key: 'hireDisabled', topic: /장애인/, act: HIRE },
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
  { key: 'acquired', topic: /인수|양수|넘겨\s*받|사업\s*양도|권리금/ },
  { key: 'reopened', topic: /재창업|다시\s*창업|폐업.*다시|접었다가/ },
]

/** '없음' 으로 읽는 말 — 같은 마디 안에서만 */
const NEG = /없|않|아니|(?<![가-힣])안\s*(뽑|해|하|한|할|했|사|산|살|들|써|쓰|쓴|쓸|썼|넣|넘|줄|둬|둘|둔)|못\s*(뽑|사|해)|말고|포기|취소/
/** 모르거나 물어본 말('가지급금이 뭐냐고 물어보심 · 있는지 모르겠대') — 있다 · 없다 어느 쪽도 아니다 */
const UNSURE = /모르|몰라|뭐냐|뭔지|뭐지|무엇인지|있는지|있을지|되는지|궁금|물어|여쭤|기억이?\s*안/
/** 이미 끝난 일을 '지금 있음 · 앞으로의 계획' 으로 읽지 않게 — no: 이제 없다 · skip: 계획이 아니다(답을 적지 않는다) */
const SETTLED = /(?:정리|상환|해결|청산|처리)\s*(?:했|됐|되었|된|완료|끝)|갚았|갚은|없앴|털었|털어\s*냈|끝났|끝냈/
const HIRED = /뽑았|뽑은|채용했|고용했|충원했|(?:채용|충원)\s*(?:완료|끝)|들어왔|입사했|구했/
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
    .replace(/(는데|인데|은데|하고|이고|고요|구요|대요|래요|대|래|고)(\s|$)/g, '$1|')
    .split(/[|.!\n,;·]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
}

/**
 * 말에서 상황 질문의 답 읽기 — 같은 질문이 여러 번 나오면 마지막 말이 이긴다(말을 고쳐 말한 것).
 * 질문 전체가 가정이면(… 하면 얼마?) 모두 가정.
 */
export function talkAnswers(text: string): TalkAnswer[] {
  const out = new Map<QuestionKey, TalkAnswer>()
  const list = clausesOf(text)
  for (const [i, c] of list.entries()) {
    // 바로 뒤 마디가 새 주제를 꺼내지 않고 나머지를 말하면 앞 말에 이어 읽는다
    const after = list[i + 1] ?? ''
    const newTopic = RULES.some((r) => r.topic.test(after))
    const goesOn = (key: QuestionKey, act?: RegExp) =>
      !newTopic && (LEFT_MORE.test(after) || (NEXT_MORE.test(after) && !!(NEXT_ACT[key] ?? act)?.test(after)))
    for (const r of RULES) {
      if (!r.topic.test(c)) continue
      if (r.act && !r.act.test(c.replace(r.topic, ' '))) continue
      if (UNSURE.test(c)) continue
      const done = DONE[r.key]
      const ended = !!done && done.re.test(c)
      const still = ended && (goesOn(r.key, r.act) || (!!done.no && PARTLY.test(c)))
      const over = ended && !still && !MORE.test(c)
      if (over && !done.no) continue
      out.delete(r.key)
      out.set(r.key, { key: r.key, a: still ? 'yes' : over || NEG.test(c) ? 'no' : 'yes', mode: IF.test(c) ? 'if' : 'fact', label: TALK_LABEL[r.key], phrase: c.slice(0, 60) })
    }
  }
  return [...out.values()]
}

/** 이미 업체에 같은 답이 적혀 있으면 뺀다(다시 기록하자고 하지 않게) — 사실만 */
export function newFacts(answers: readonly TalkAnswer[], stored: (key: QuestionKey) => 'yes' | 'no' | null): TalkAnswer[] {
  return answers.filter((t) => t.mode === 'fact' && stored(t.key) !== t.a)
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
/** D-1016 회사 전체 · 한 해 숫자가 아닌 말 — '월 매출 3억 · 온라인 매출 · 개인 자산 20억 · 유동자산'(판정이 쓰는 칸이라 잘못 적느니 안 적는다) */
const PART_MONEY = /(?:(?<![가-힣\d])월|한\s*달|월\s*평균|매달|매월|하루|일\s*평균|주간|분기|반기|상반기|하반기|\d\s*월|온라인|오프라인|수출|해외|국내|내수|신규|개인|대표님?|사장님?|사모님|부동산|금융|유동|비유동|고정|유형|무형|재고|당좌|투자|담보|가업)\s*(?:의\s*)?$/
const PER_PERIOD = /(?:^|\s)(?:월|한\s*달에?|매달|매월|하루에?|분기에?)\s*(?:에|평균|약|한)?\s*$/
/** 예전 값이라는 말 — '20명 있었는데 · 20억이었는데'(뒤에 지금 값이 이어진다) */
const WAS = /^\s*원?\s*(?:정도|쯤)?\s*(?:이?\s*있었|이었|였)/
/** 이어지는 지금 값 — '지금은 12명 · 35억으로 늘었대' */
const NOW_LEAD = /^(?:지금은?|현재는?|이제는?|올해는?|올해|요즘은?|최근에는?|작년에는?|거의|약|한|\s)*/
const EXPECT = /예상|목표|전망|될\s*것|예정|정도\s*될|찍을|바라보/
const STAFF = /(?:직원|근로자|인원|사원|상시\s*근로자|식구)\s*(?:이|은|는|수|수가|가)?\s*(?:총|모두|전부)?\s*(?:약)?\s*(?:\d{1,4}\s*명에서\s*)?(\d{1,4})\s*명/
/** D-1016 우리 회사 숫자가 아닌 말 — '경쟁사는 직원 80명 · 거래처 매출이 100억'('거래처 3곳에서 매출 35억' 은 우리 매출이다) */
const NOT_OURS = /(?:경쟁\s*(?:사|업체)|동종\s*(?:업계|업체)?|같은\s*업종|업계|거래처|납품처|협력사|친구|지인|아는\s*(?:대표님?|사장님?|업체|회사|분|곳)|옆\s*(?:회사|공장|집)|모회사|자회사|관계사|계열사)(?:들|네)?(?:은|는|이|가|의|도|한테는)?\s+(?!소개|추천|통해|통한|덕분)(?:(?!\S*(?:에서|한테|으로|우리|저희)(?:\s|$))\S+\s+){0,2}(?:연\s*)?(?:매출|직원|인원|영업\s*이익|순\s*이익|자산|부채)/
/** 숫자가 '얼마' 가 아니라 '얼마만큼' — '5억 늘었대 · 3억 줄었대'('35억으로 늘었대' 는 지금 숫자다) */
const BY_AMOUNT = /^\s*원?\s*(?:정도|쯤|가량|이나|씩|이|은|을)?\s*(?:더\s*)?(?:늘|증가|줄|감소|떨어|올랐|올라|빠졌|빠져|깎)/
/** 직원 일부 — '배우자 직원 1명 · 청년 직원 3명 · 직원 2명이 퇴사' 는 전체 직원 수가 아니다 */
const PART_BEFORE = /(?:본사|공장|지점|지사|매장|사무실|현장|물류\s*센터|센터|배우자|가족|신규|신입|청년|퇴사(?:한)?|여자|여성|남자|남성|장애인|외국인|계약직|정규직|기간제|사무직?|생산직?|현장직?|영업직?|연구직?|관리직?|고령|시니어|육아|휴직|파견|일용직?|단기|알바|추가|새|새로운|모자란|부족한|나간|그만둔)\s*$/
const PART_AFTER = /^\s*(?:까지|만큼)|^\s*(?:씩|이나|이|은|을|가|도)?\s*(?:곧|이번에|이번\s*달에?|다음\s*달에?|지난\s*달에?|최근에?|조만간|올해|갑자기|한꺼번에|한\s*번에)?\s*(?:더|추가|퇴사|휴직|입사|등재|나갔|나간|나가|그만|들어|육아|출산|결근|쉬고|쉰|충원|늘|줄|모자라|부족|필요|교육)|^(?:이|은|을|가|도|만)\s+(?!다\s|모두|전부|전원|같이|맞|일하|일해|일한|근무|있|재직|넘|정도|된|되|돼|안\s*되|4대|상시)/

function yearOf(clause: string, thisYear: number): string {
  if (/재작년/.test(clause)) return String(thisYear - 2)
  if (/작년|지난\s*해|전년/.test(clause)) return String(thisYear - 1)
  const y = /(20\d{2})\s*년/.exec(clause)
  if (y) return y[1]
  if (/올해|금년|이번\s*해/.test(clause)) return String(thisYear)
  return ''
}

/**
 * 말에서 회사 숫자 읽기 — 주제 낱말 바로 뒤(없으면 바로 앞) 25자 안의 돈 · 사람 수만. 가정(…이면?)은 읽지 않는다.
 * 같은 숫자가 여러 번 나오면 마지막 말.
 */
export function talkNumbers(text: string, thisYear: number): TalkNumber[] {
  const out = new Map<TalkNumberKey, TalkNumber>()
  const put = (n: TalkNumber) => {
    out.delete(n.key)
    out.set(n.key, n)
  }
  /** 앞 마디에서 예전 값만 말한 것 — 바로 다음 마디의 '35억으로 늘었대 · 지금은 12명' 이 지금 값이다 */
  let was: TalkNumberKey | null = null
  // 말로 받아 적은 '직원 열두 명 · 매출 삼십오억' 도 숫자로(D-830 과 같은 읽기)
  for (const c of clausesOf(text).map(normalizeSpoken)) {
    const before0 = was
    was = null
    if (IF.test(c) || NOT_OURS.test(c)) continue
    if (before0) {
      const lead = c.replace(NOW_LEAD, '')
      const m = before0 === 'employeeCount' ? /^(\d{1,4})\s*명/.exec(lead) : new RegExp(`^(${MONEY.source})\\s*원?`).exec(lead)
      const won = m && before0 !== 'employeeCount' ? wonOfTalk(m[1]) : null
      if (m && before0 === 'employeeCount') put({ key: 'employeeCount', value: `${Number(m[1])}명`, display: `${Number(m[1])}명`, asOf: '', label: TALK_NUMBER_LABEL.employeeCount, phrase: c.slice(0, 60) })
      else if (m && won && !BY_AMOUNT.test(lead.slice(m[0].length))) put({ key: before0, value: String(won), display: wonText(won), asOf: yearOf(c, thisYear), label: TALK_NUMBER_LABEL[before0], phrase: c.slice(0, 60) })
    }
    let rest = c
    for (const t of MONEY_TOPICS) {
      const m = t.re.exec(rest)
      if (!m) continue
      const after = rest.slice(m.index + m[0].length, m.index + m[0].length + 25)
      const before = rest.slice(Math.max(0, m.index - 14), m.index)
      // 뒤에 없으면 바로 앞에 붙은 숫자만('35억 매출') — 앞 주제의 숫자를 가져오지 않게
      // '5억에서 8억으로 늘었대' 는 8억
      const a = MONEY.exec(after.replace(new RegExp(`(${MONEY.source})\\s*원?\\s*에서\\s*(?=\\d)`), (h) => ' '.repeat(h.length)))
      const tail = a ? rest.slice(m.index + m[0].length + a.index + a[0].length) : ''
      if (a && (BY_AMOUNT.test(tail) || PER_PERIOD.test(after.slice(0, a.index)))) continue
      if (PART_MONEY.test(before)) {
        rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index + m[0].length)
        continue
      }
      const b = a ? null : new RegExp(`(${MONEY.source})\\s*(?:의|짜리)?\\s*$`).exec(before)
      const moneyText = a ? a[0] : b ? b[1] : ''
      // 한 마디에 '매출 35억에 영업이익 3억' 처럼 두 주제가 있으면 앞 주제가 쓴 부분은 지운다
      rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index + m[0].length)
      const won = moneyText ? wonOfTalk(moneyText) : null
      if (won === null || won <= 0) continue
      rest = rest.replace(moneyText, ' '.repeat(moneyText.length))
      // '작년 매출 35억 올해 목표 50억' 의 목표는 뒤의 돈 이야기다
      const near = a ? `${c.slice(0, m.index + m[0].length)}${after.slice(0, a.index)} ${tail.replace(/(?:올해|금년|내년)?\s*(?:매출\s*)?(?:예상|목표|전망)[가-힣]*\s*(?:이|은|는|을)?\s*\d.*$/, '')}` : c
      const key: TalkNumberKey = t.key === 'revenue' && EXPECT.test(near) ? 'expectedRevenue' : t.key
      if (WAS.test(tail)) was = key
      put({ key, value: String(won), display: wonText(won), asOf: key === 'expectedRevenue' ? String(thisYear) : yearOf(c, thisYear), label: TALK_NUMBER_LABEL[key], phrase: c.slice(0, 60) })
    }
    // '배우자 직원 1명 포함해서 직원 12명' — 일부를 말한 것은 건너뛰고 전체를
    const s = [...c.matchAll(new RegExp(STAFF.source, 'g'))].find((m) => !PART_BEFORE.test(c.slice(0, m.index)) && !PART_AFTER.test(c.slice(m.index + m[0].length)))
    if (s && WAS.test(c.slice(s.index + s[0].length))) was = 'employeeCount'
    else if (s && !HIRE.test(c.replace(STAFF, ' '))) {
      const n = Number(s[1])
      if (n > 0 && n < 5000) put({ key: 'employeeCount', value: `${n}명`, display: `${n}명`, asOf: '', label: TALK_NUMBER_LABEL.employeeCount, phrase: c.slice(0, 60) })
    }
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
/* D-504 말한 다음 약속 → 업체 '다음 할 일'(날짜 · 무엇) — "다음 주 화요일 오후 2시에 2차 미팅"                    */
/* ------------------------------------------------------------------ */

export interface TalkNext {
  /** 다음 할 일 글(2차 미팅 · 오후 2시) */
  text: string
  /** YYYY-MM-DD */
  date: string
  phrase: string
}

const MEET = /만나|미팅|방문|찾아|통화|전화|연락|보기로|뵙|약속|상담|들르|오시기로|오기로/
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
    if (md) {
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
  { re: /설날|구정/, holiday: '설날' },
  { re: /추석|한가위/, holiday: '추석' },
  { re: /부처님\s*오신\s*날|석가\s*탄신일/, holiday: '부처님오신날' },
]
export const NAMED_DAY_SRC = '(?:크리스마스\\s*이브|크리스마스|성탄절|새해\\s*첫\\s*날|신정|삼일절|어린이\\s*날|어버이\\s*날|현충일|광복절|개천절|한글날|근로자의\\s*날|노동절|설날|구정|추석|한가위|부처님\\s*오신\\s*날|석가\\s*탄신일)'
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

/**
 * D-1016 우리와의 약속이 아닌 말 — '화요일에 세무사 미팅 · 은행 방문은 수요일 · 거래처랑 통화'. '세무사님도 같이 뵙기로' 는 우리 약속이다.
 */
const OUTSIDER = /(?:세무사|회계사|노무사|법무사|변호사|관세사|변리사|은행|거래처|직원|재단|기금|기보|신보|소진공|중진공|공단|진흥원|경쟁사|가족|병원|구청|시청|군청|세무서|관공서|보험사|건물주|투자사|투자자|바이어|협력사|납품처|원청)(?!\S*\s*(?:도\s*)?(?:같이|함께|모시고|동석))[가-힣]{0,6}(?:\s+(?!다음|담주|이번|내일|모레|\d|[월화수목금토일]요일)\S{1,6}){0,2}\s*(?:만나|만남|미팅|방문|상담|통화|전화|회의|보기로|뵙|약속|면담)[가-힣]*/g
/** 앞으로의 일이라는 말 — 지난 말('방문했 · 통화했')이 있어도 이것이 있으면 약속이다 */
const AHEAD = /다음\s*(?:주|달|번|에)|담주|다담주|내일|모레|글피|내년|기로|자고|자셔|재(?:요|$|\s)|달라|(?:오|가|하|보)시?라고|(?:한|온|간|된|본|운|할|올|갈|될)다고|예정|계획(?!서)|잡(?!고\s*왔)|요청(?!서)|정했|정해|정하|확정|(?:할|갈|올|볼|뵐|드릴|만날)\s*(?:거|게|예정|것)|(?:일|주|달)\s*(?:뒤|후)/
/** 이미 지난 일이라는 말 — '어제 방문 · 며칠 전 통화' */
const PAST_DAY = /지난|저번|어제|어저께|그제|그저께|작년|아까|며칠\s*전|얼마\s*전/
const PAST_END = /(?:했|갔|왔|봤|뵀|뵈었|만났|나눴|드렸|받았|마쳤|끝났|끝냈|들렀)(?:어|습니다|음|을|다|지|는데|고|던|네|대|고요|거든|더니)?|(?:미팅|방문|통화|상담)\s*(?:을|를)?\s*(?:잘\s*|다\s*)?(?:함|마침|끝남|완료|진행(?!\s*(?:예정|하|할|해)))/
/** 약속을 잡았다는 말의 '했 · 드렸' — '뵙는 걸로 했어 · 방문 예약했음 · 일정 말씀드렸어' 는 지난 만남이 아니다 */
const SET_UP = /(?:걸로|것으로|기로)\s*(?:말씀|얘기|이야기)?\s*(?:했|드렸)\S*|(?:일정|날짜|시간|약속|방문|미팅|통화|상담)(?:을|를|은|는|으로)?\s*(?:예약|확인|변경|말씀|확정|조율|안내|제안|부탁|신청|약속|요청)\s*(?:을\s*)?(?:완료|했|드렸|하셨|받았|주셨)\S*/g
/** 그날은 안 된다는 말 */
const CANT = /(?:어렵|어려|힘들|불가|바쁘|바빠|출장|휴무|휴가|연차)[가-힣]*|취소[가-힣]*|(?<![가-힣])안\s*(?:된|돼|되|됨|될)[가-힣]*|(?<![가-힣])못\s*(?:가|오|만나|뵙|뵈|하|해|된|돼|되|나오)[가-힣]*|시간이?\s*(?:안|없)[가-힣\s]{0,3}(?:서|고|대|다)|말고|빼고/
/** '안 되면 목요일' — 첫 번째로 고른 날은 앞쪽 */
const CANT_IF = /(?:어려우|힘들|바쁘|안\s*되|못\s*하|못\s*오|못\s*가|취소되|취소하)[가-힣]*면|안\s*되면/
const MEET_WORD = /(?:\d\s*차\s*)?(?:만나|미팅|방문|찾아|통화|전화|보기로|뵙|약속|상담|들르)/
/** 다른 만남을 가리키기만 하는 말 — '2차 미팅 전에 · 미팅 때 · 통화에서' 는 그 약속의 날을 말한 것이 아니다 */
const MEET_REF = /(?:\d\s*차\s*)?(?:만나기|미팅|방문|통화|전화|상담|뵙기|보기|면담)\s*(?:하기\s*)?(?:전에|전까지|전날|때(?:는|까지)?(?![가-힣])|(?:후|뒤)(?:에)?(?![가-힣])|에서|하면서|하면(?![가-힣]))/g
const CLOCK = '(?:(?:오전|오후|아침|저녁|낮)\\s*)?\\d{1,2}\\s*시(?!간)(?:\\s*(?:반|\\d{1,2}\\s*분))?'
/** '1월 20일까지 · 금요일 3시까지 · 화요일 전에 · 월요일마다' — 만나는 날이 아니라 기한 · 되풀이('화요일 2시까지 오시기로' 는 약속) */
const NOT_DAY = new RegExp(`^\\s*(?:${CLOCK}\\s*)?(?:까지|이전|전에|전까지|안으로|내로|마감|마다)(?!\\s*(?:오시|오기로|방문|가기로|뵙|찾아))`)
/** 날의 까닭 — '25일이 급여일이라 · 월요일은 회의가 있어서' */
const BECAUSE = /(?:이라서?|이어서|여서|때문에|있어서|셔서|니까|느라)\s/
/** '목요일 미팅을 금요일로 변경' · '화요일에서 목요일로' */
const MOVED_TO = new RegExp(`^\\s*(?:${CLOCK})?\\s*(?:으로|로)\\s*(?:다시\\s*)?(?:변경|바꾸|바꿨|바꿔|바뀌|바뀐|바뀜|옮|미루|미뤄|미뤘|당겨|당기|당겼|연기|조정|수정|하기로|하재|하자|했|잡)`)
const MOVED_FROM = new RegExp(`^\\s*(?:${CLOCK})?\\s*에서\\s`)
/** 마디의 날짜 말 하나하나 — 무엇의 날인지는 뒤에 붙은 말로 가른다 */
const DAY_WORD = new RegExp(
  [
    '(?:19|20)\\d{2}\\s*년\\s*\\d{1,2}\\s*월\\s*\\d{1,2}\\s*일',
    '(?:(?:내년|명년)\\s*)?(?<!\\d)\\d{1,2}\\s*월\\s*\\d{1,2}\\s*일',
    '(?<![\\d/.])\\d{1,2}\\s*\\/\\s*\\d{1,2}(?![\\d/])',
    '(?:다음|이번)\\s*달\\s*\\d{1,2}\\s*일|이달\\s*\\d{1,2}\\s*일',
    '(?:(?:다다음\\s*주|다음\\s*주|이번\\s*주|담주)(?:에는|에|는|은)?\\s*)?[월화수목금토일]요일',
    '내일\\s*모레|글피|모레|내일|오늘',
    '\\d{1,2}\\s*(?:일|주)\\s*(?:뒤|후)',
    LOOSE_DATE.source,
    SOFT_DATE.source,
  ].join('|'),
  'g',
)
/** 날짜를 못 박지 않은 말 — '다음 주에 만나재 · 1월 중에' 는 날을 잡아야 하는 일이다(그 주 월요일 약속이 아니다) */
const NO_EXACT_DAY = new RegExp(`^(?:${SOFT_DATE.source}|${MONTH_PART_SRC}|${MID_SRC}|다음\\s*주\\s*초|담주\\s*초|다음\\s*달\\s*(?:초|말)|월초|월말|(?:이번\\s*달|이달)\\s*말|연말)`)
/** 날짜 · 시각을 뺀 나머지가 '…로 하재 · 가능하대' 뿐인가 — 그럴 때만 앞 마디의 만남을 이어받는다 */
const LIGHT = /^(?:으로|로|에|은|는|이|가|도|쯤|정도|그냥|대신|차라리|아니면|그럼|제일|더|또|다시|\s)*(?:(?:하|바꾸|바꿨|바꿔|변경|옮|미루|미뤘|가능|괜찮|좋|되|된|돼|됐|시간|비|편하|보자|보재|잡|정했|정하|달라|오라|했|어때)[가-힣]*\s*)*$/

/** 통화에서 잡은 방문은 방문이다 — 뒤에 말한 것이 그 약속('방문 전에 통화하기로' 는 통화) */
function meetKind(c: string): string {
  if (/(?:통화|전화)\s*(?:로\s*)?(?:미팅|상담|회의)/.test(c)) return '통화'
  const last = (re: RegExp) => [...c.matchAll(re)].at(-1)?.index ?? -1
  const call = last(/통화|전화|연락/g)
  const visit = last(/방문|찾아|들르/g)
  const meet = last(/미팅|만나|뵙|보기로|상담|약속/g)
  if (call > visit && call > meet) return '통화'
  return visit >= 0 ? '방문' : call >= 0 && meet < 0 ? '통화' : '미팅'
}

/** 적는 꼴 고르기 — '14:00' → '14시' · '다음 주 화 2시' → '화요일' · '차주' → '다음 주' */
const tidyWhen = (text: string): string =>
  String(text ?? '')
    .replace(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/g, (_, h: string, m: string) => `${Number(h)}시${m === '00' ? '' : ` ${Number(m)}분`}`)
    .replace(/(?<![가-힣])차주(?=\s|에|는)/g, '다음 주')
    .replace(/(?<![가-힣])금주(?=\s|에|는)/g, '이번 주')
    .replace(/((?:다다음|다음|이번)\s*주|담주)\s*([월화수목금토일])(?=\s*(?:\d|오전|오후|저녁|아침|에\s))/g, '$1 $2요일')
/** 쉼표로 나눠 적은 한 약속 — '1월 20일 2시, 2차 미팅' · '2차 미팅, 1월 20일 2시'(날과 만남이 서로 상대 쪽에만 있을 때) */
function joinSplit(list: string[]): string[] {
  const out: string[] = []
  const days = (c: string) => [...c.matchAll(DAY_WORD)]
  const onlyDay = (c: string) => days(c).length === 1 && !MEET.test(c) && LIGHT.test(c.replace(DAY_WORD, ' ').replace(new RegExp(CLOCK, 'g'), ' ').trim())
  const onlyMeet = (c: string) => /^(?:\d\s*차|다음|차기)?\s*(?:미팅|방문|통화|상담|면담|전화)(?:은|는|하기로)?$/.test(c)
  for (const c of list) {
    const last = out.at(-1)
    if (last && ((onlyDay(last) && MEET.test(c) && !days(c).length && !CANT.test(c)) || (onlyMeet(last) && onlyDay(c)))) out[out.length - 1] = `${last} ${c}`
    else out.push(c)
  }
  return out
}

interface DayTok {
  at: number
  text: string
  /** 다음 날짜 말 앞까지 */
  tail: string
  /** 요일만 말했을 때 앞에서 이어받은 '다음 주' */
  week: string
}

/** 만남 낱말이 그 '안 된다' 의 대상인가 — '화요일 미팅은 어렵대 · 방문 못 한대'(그렇다) · '화요일 3시 방문 - 바쁘셔서 30분만'(아니다) */
function cantOf(tail: string): boolean {
  const no = CANT.exec(tail)
  if (!no) return false
  const before = tail.slice(0, no.index)
  const meet = [...before.matchAll(new RegExp(MEET.source, 'g'))].at(-1)
  if (!meet) return true
  const between = before.slice(meet.index + meet[0].length)
  return /^\s*(?:은|는|이|가|을|를|도|조차)(?:\s|$)/.test(between) || !between.trim()
}

/**
 * 말에서 다음 약속 읽기 — 약속 낱말 + 날짜가 한 마디에 있을 때만. 물음표 마디는 빼고 · 차수를 말한 미팅 → 만나는 약속 → 통화 차례 · 같으면 마지막 말.
 * D-1016 날짜마다 무엇의 날인지 가린다: 기한('금요일까지') · 되풀이('월요일마다') · 안 되는 날 · 옮기기 전 날 · 남의 약속 · 지난 일은 약속의 날이 아니다.
 * met: 만난 날(지난 미팅을 오늘 적을 때) — '다음 주 화요일' 은 만난 날부터 센다. 그렇게 센 날이 이미 지났으면 적는 오늘부터.
 */
export function talkNext(text: string, today: string, met = today): TalkNext | null {
  type Cand = TalkNext & { score: number }
  let cands: Cand[] = []
  /** 앞 마디가 '그날은 안 된다' 였으면 — 만남 낱말 · 주 · 날짜를 이어받는다('2차 미팅은 다음 주 화요일은 어렵고 목요일 3시로') */
  let carry: { meet: string; week: string; day: DayTok | null } | null = null
  const dayOfTok = (k: DayTok): string => {
    const said = `${k.week ? `${k.week} ` : ''}${k.text}${k.tail}`
    const exact = /\d\s*월|\d\s*\/\s*\d|\d\s*일(?!\s*(?:뒤|후))/.test(k.text)
    const byMet = dateOfTalk(said, met)
    const d = met === today || byMet > today ? byMet : exact ? '' : dateOfTalk(said, today)
    // '1/12 1차 미팅' 처럼 이미 지난 날이 내년으로 넘어간 것은 약속이 아니다
    return d && exact && !/년/.test(k.text) && d > plus(today, 200) ? '' : d
  }
  for (const whole of joinSplit(clausesOf(tidyWhen(text)).map(normalizeSpoken))) {
    const from = carry
    carry = null
    if (/\?/.test(whole)) continue
    const c = whole.replace(OUTSIDER, ' ').replace(MEET_REF, (h) => ' '.repeat(h.length)).replace(DAY_THEN_WEEKDAY, '$1 ')
    if (!c.trim()) continue
    const hits = [...c.matchAll(DAY_WORD)]
    const toks: DayTok[] = hits.map((m, i) => ({ at: m.index, text: m[0], tail: c.slice(m.index + m[0].length, hits[i + 1]?.index ?? c.length), week: '' }))
    // 앞 날짜의 '다음 주' 를 이어받는다 — '다음 주 화요일은 어렵고 목요일'
    let week = from?.week ?? ''
    for (const k of toks) {
      const own = /다다음\s*주|다음\s*주|담주|이번\s*주/.exec(k.text)?.[0] ?? ''
      if (own) week = /요일/.test(k.text) && own !== '이번 주' ? own : ''
      else if (/^[월화수목금토일]요일/.test(k.text)) k.week = week
    }
    const cant = toks.filter((k) => cantOf(k.tail) && !CANT_IF.test(k.tail))
    const either = toks.findIndex((k) => CANT_IF.test(k.tail))
    const movedAt = toks.findLastIndex((k) => MOVED_TO.test(k.tail))
    const mine = toks.filter(
      (k, i) =>
        !cant.includes(k) &&
        (either < 0 || i <= either) &&
        (i >= movedAt || !(MOVED_FROM.test(k.tail) || MEET.test(k.tail) || cant.length > 0)) &&
        !NOT_DAY.test(k.tail) &&
        !/까지$/.test(k.text) &&
        !/(?:지난|저번|매|격)\s*(?:주|달|번)?\s*$/.test(c.slice(0, k.at)),
    )
    const noWay = cant.length > 0 || (toks.length === 0 && CANT.test(c))
    // '그날 안 된대 · 취소됐대' 만 말했으면 앞에서 읽은 약속도 없던 일
    if (noWay && !toks.length && !c.replace(new RegExp(CANT.source, 'g'), ' ').replace(/그날|그때|그건|대표님|사장님|제가|갑자기|일이|생겨서?|근데|그런데|결국|[은는이가도,\s]/g, '')) {
      carry = { meet: cands.at(-1)?.text.split(' · ')[0] ?? '', week: '', day: null }
      cands = []
      continue
    }
    const meetHere = MEET.test(c)
    if (noWay && !mine.length) {
      const last = cant.at(-1) ?? null
      carry = { meet: MEET_WORD.exec(c)?.[0] ?? (last ? (cands.at(-1)?.text.split(' · ')[0] ?? '') : ''), week: /다다음\s*주|다음\s*주|담주/.exec(last?.text ?? '')?.[0] ?? last?.week ?? '', day: last && /\d\s*시/.test(last.tail) ? last : null }
      continue
    }
    const time = (t: string) => {
      // D-847 '1시간 정도 미팅하기로' 의 '시간' 은 시각이 아니다
      const tm = /(오전|오후|아침|저녁|낮)?\s*(\d{1,2})\s*시(?!간)(?:\s*(반|\d{1,2}\s*분))?/.exec(t)
      return tm ? `${tm[1] ? `${tm[1]} ` : ''}${tm[2]}시${tm[3] ? ` ${tm[3].replace(/\s/g, '')}` : ''}` : ''
    }
    // 만남 낱말이 없는 마디 — 안 된다던 날을 바꿔 말한 것('목요일 3시로 하재')만 앞의 만남을 이어받는다
    let meetText = c
    if (!meetHere) {
      const pick = mine.at(-1)
      const held = from?.meet || (cant.length || /안\s*돼|안\s*되|어렵|못\s/.test(c) ? (cands.at(-1)?.text.split(' · ')[0] ?? '') : '')
      if (!held || !pick || !LIGHT.test(pick.tail.replace(new RegExp(CLOCK, 'g'), ' ').trim())) continue
      meetText = held
    }
    if ((PAST_DAY.test(c) || PAST_END.test(c.replace(SET_UP, ' '))) && !AHEAD.test(c)) continue
    // 만남 낱말이 바로 뒤에 붙은 날 → 까닭으로 말한 날('25일이 급여일이라')은 빼고 → 마지막에 말한 날
    const near = mine.filter((k) => {
      const m = MEET.exec(k.tail)
      return !!m && !BECAUSE.test(k.tail.slice(0, m.index))
    })
    const tok = near.at(movedAt >= 0 || /이나|또는|아니면/.test(c) ? 0 : -1) ?? mine.filter((k) => !BECAUSE.test(`${k.tail} `)).at(-1)
    const dayTok = tok ?? (!toks.length && from?.day && time(c) ? from.day : null)
    if (!dayTok) continue
    const date = dayOfTok(dayTok)
    if (!date) continue
    const vague = NO_EXACT_DAY.test(dayTok.text)
    const at = (tok ? time(tok.tail) : '') || (toks.length <= 1 ? time(c) : '')
    if (date === today && !at && !AHEAD.test(c) && !/있/.test(c)) continue
    const about = tok && MEET.test(tok.tail) ? tok.tail : meetText
    const nth = /(\d)\s*차/.exec(about)?.[1] ?? /(\d)\s*차/.exec(meetText)?.[1] ?? ''
    const kind = meetKind(about)
    const score = (date > today ? 100 : 0) + (nth ? 50 - Number(nth) : 0) + (kind === '통화' ? 0 : 20) + (vague ? 0 : 10)
    cands.push({ text: `${nth ? `${nth}차 ` : ''}${kind}${vague ? ' 날짜 잡기' : at ? ` · ${at}` : ''}`, date, phrase: whole.slice(0, 60), score })
  }
  const best = cands.reduce<Cand | null>((b, x) => (!b || x.score >= b.score ? x : b), null)
  return best ? { text: best.text, date: best.date, phrase: best.phrase } : null
}
