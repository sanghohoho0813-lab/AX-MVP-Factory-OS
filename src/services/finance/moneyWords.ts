/** 돈 이름 → 분류 낱말표 — 말로 적기(D-778)와 통장 내역(D-1020)이 같이 쓴다. 규칙 코드(AI 아님) */
import type { CostCategory, IncomeCategory } from './financeCore'

export const COST_CAT: readonly [CostCategory, RegExp][] = [
  ['travel', /(주유|기름|택시|교통|주차|톨비|통행료|하이패스|기차|KTX|ktx|버스|지하철|항공|비행기|숙박|출장|대리운전|세차|정비|타이어|렌트)/],
  ['meal', /(점심|저녁|아침|식대|식비|밥|커피|카페|회식|간식|다과|접대|도시락|야식|음료)/],
  ['marketing', /(광고|홍보|마케팅|전단|명함|현수막)/],
  ['telecom', /(통신|인터넷|휴대폰\s*요금|전화\s*요금)/],
  ['office', /(사무|문구|프린터|토너|복사|용지|택배|우편|등기|월세|임대료|임차료|비품|책상|의자|노트북|컴퓨터|모니터)/],
  ['outsourcing', /(외주|용역|디자인\s*비|번역)/],
  ['tax', /(세금|부가세|원천세|지방세|면허세|소득세|법인세|주민세|재산세|자동차세|(?:4대|사대)\s*보험|국민연금|건강보험|고용보험|산재보험|공과금|전기세|전기\s*요금|수도세|수도\s*요금|가스비|가스\s*요금|관리비)/],
  ['fee', /(수수료|이체\s*수수료|중개|기장료|세무사|노무사|법무사)/],
  ['ai', /(GPT|지피티|클로드|제미나이|AI\s*구독|챗지피티)/i],
  ['software', /(구독|프로그램|소프트웨어|라이선스|도메인|호스팅|서버)/],
]
export const INCOME_CAT: readonly [IncomeCategory, RegExp][] = [
  ['lecture', /(강의|교육|특강|세미나)/],
  ['commission', /(수수료|중개|소개비)/],
  ['grant', /(지원금|보조금|장려금)/],
  ['consulting', /(컨설팅|자문|상담료|착수금|성공\s*보수)/],
]

export const costCategoryOf = (text: string): CostCategory => COST_CAT.find(([, re]) => re.test(text))?.[0] ?? 'etc'
export const incomeCategoryOf = (text: string): IncomeCategory => INCOME_CAT.find(([, re]) => re.test(text))?.[0] ?? 'etc'

/** 통장 · 카드 내역 · 영수증에 나오는 가게 이름 — 이름만으로 무엇에 쓴 돈인지 아는 곳 */
const SHOP: readonly [CostCategory, RegExp][] = [
  ['meal', /스타벅스|투썸|이디야|메가\s*엠?지?씨?커피|컴포즈|빽다방|파리바게|뚜레쥬르|배달의\s*민족|배민|요기요|쿠팡이츠|식당|김밥|국밥|국수|냉면|분식|횟집|초밥|한우|갈비|삼겹|족발|보쌈|해장국|감자탕|돈까스|반점|뷔페|베이커리|제과|치킨|버거/],
  ['travel', /주유소|충전소|칼텍스|오일뱅크|에스오일|S-?OIL|코레일|한국철도|SRT|고속도로|쏘카|호텔|운수(?:\s|\(|$)/i],
  ['office', /다이소|오피스디포|알파문구|교보문고|우체국/],
  ['telecom', /^KT|SK\s*텔레콤|SKT|LG\s*U|유플러스/i],
]
export const spentOn = (text: string): CostCategory => {
  const known = costCategoryOf(text)
  return known !== 'etc' ? known : (SHOP.find(([, re]) => re.test(text))?.[0] ?? 'etc')
}
