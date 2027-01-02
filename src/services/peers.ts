/**
 * D-1117 같은 업종 중소기업의 숫자 — 결산 한 장에서 '우리 회사는 어디쯤인가' 를 보는 눈금.
 *
 * 한국은행 「2025년 기업경영분석」(2026-10-21 · 국세청에 법인세를 신고한 기업 전수) 통계편의 '중소기업' 표를 원문 그대로 옮겼다(41개 업종 · 세 해).
 *  - 값은 회사마다의 평균이 아니라 **그 업종 중소기업을 모두 합쳐 셈한 비율**이다(큰 회사 몫이 크다) — 화면 · 종이에 그렇게 적는다.
 *  - 법인만 센 통계다 — 개인사업자와는 견주지 않는다.
 *  - 좋다 · 나쁘다 · 등급 · 대출이 되는지는 말하지 않는다. 나란히 놓기만 한다.
 *  - 업종은 등록증 글(bizKind)로 읽는다. 제조업은 만드는 것이 또렷할 때만 스물네 갈래로 · 아니면 제조업 전체로. 두 가지 일을 하는 회사는 고르게 묻는다.
 * 새 확정판이 나오면(해마다 10월) 이 표만 바꾼다. 원문: https://www.bok.or.kr/portal/bbs/B0000501/view.do?nttId=11065773&menuNo=200690
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { clientFacts } from '../tools/shared/clientPrefill'
import { bizKindsOf, type BizKind } from './bizKind'
import { usableFactValue } from './customerFacts'
import { coverageOf, equityOf, type FinYear } from './finYears'

export const PEER_SOURCE = '한국은행 2025년 기업경영분석'
/** 원문을 내려받아 확인한 날 · 주소 */
export const PEER_CHECKED_ON = '2027-01-02'
export const PEER_URL = 'https://www.bok.or.kr/portal/bbs/B0000501/view.do?nttId=11065773&menuNo=200690'
/** 표에 있는 해 — 새것부터 */
export const PEER_YEARS = [2025, 2024, 2023] as const

/** 업종 코드(원문 묶음 그대로) · 이름 · 중소기업 수 · 매출액영업이익률(%) · 부채비율(%) · 이자보상비율(%) · 매출액증가율(%) — 2025 · 2024 · 2023년 */
type Row = [string, string, number, number[], number[], number[], number[]]
const ROWS: readonly Row[] = [
  ['ALL', '전체 업종', 973027, [2.84, 3.03, 3.21], [155.2, 162.65, 166.85], [135.84, 133.33, 144.24], [2.95, 4.07, 2.82]],
  ['C10-34', '제조업', 184896, [3.57, 3.89, 3.91], [108.31, 111.18, 114.54], [216.84, 216.62, 217.99], [0.56, 2.72, 1.64]],
  ['C10', '식료품 제조업', 18354, [3.44, 3.38, 3.52], [139.31, 144.08, 148.83], [287.77, 245.38, 249.03], [6.32, 5.77, 6.31]],
  ['C11', '음료 제조업', 1021, [3.36, 3.95, 3], [121.31, 119.23, 136.33], [146.14, 160.7, 119.44], [5.31, 7.08, 3.54]],
  ['C13', '섬유제품 제조업', 7725, [2.5, 2.37, 2.49], [110.17, 116.01, 118.22], [139.01, 119.73, 125.1], [-3.52, -0.05, -9.41]],
  ['C14', '의복 · 액세서리 제조업', 5725, [3.54, 4.24, 4.73], [114.06, 116.59, 115.92], [296.29, 341.52, 381.12], [0.3, 3.7, -1.85]],
  ['C15', '가죽 · 가방 · 신발 제조업', 1874, [5.33, 4.42, 4], [84.09, 106.69, 115.41], [413.88, 305.01, 240.44], [-1.49, 2.11, -4.92]],
  ['C16', '목재 · 나무제품 제조업', 2732, [1.92, 3.37, 4.32], [139.9, 138.05, 151.02], [85.25, 137.16, 180.8], [-6.67, -0.69, -1.4]],
  ['C17', '종이 · 종이제품 제조업', 3486, [3.15, 3.6, 3.49], [106.55, 114.99, 114.97], [211.2, 208.12, 198.91], [-0.21, 2.99, -1.55]],
  ['C18', '인쇄업', 4052, [3.02, 3.53, 3.39], [112.76, 113.63, 120.75], [176.39, 188.17, 176.88], [-0.61, 2.7, -0.23]],
  ['C19', '석유정제품 제조업', 253, [5.29, 5.49, 7.17], [82.44, 88.53, 92.76], [392.89, 334.73, 445.1], [4.66, 3.42, 1.23]],
  ['C20', '화학제품 제조업', 11766, [5.46, 5.83, 5.31], [95.99, 98.37, 98.9], [321.89, 307.31, 273.68], [6.19, 8.03, 0.97]],
  ['C21', '의약품 제조업', 921, [-2.22, 0.62, -0.8], [69.09, 70.55, 74.45], [-79.8, 22.83, -26.61], [4.33, 6.34, 0.07]],
  ['C22', '고무 · 플라스틱제품 제조업', 9965, [3.84, 4.18, 4.05], [105.54, 107.73, 110.78], [230.05, 230.6, 220.74], [-2.17, 2.03, -0.73]],
  ['C23', '비금속 광물제품 제조업', 6406, [3.24, 5.03, 6.45], [90.46, 90.97, 93.4], [173.49, 273.94, 384.38], [-9.37, -4.62, 7.6]],
  ['C24', '1차 금속 제조업', 5136, [2.48, 2.83, 3.1], [115.26, 119.09, 120.58], [183.49, 183.03, 206.64], [1.71, -1.6, -4.33]],
  ['C25', '금속가공제품 제조업', 18540, [4.12, 4.85, 5.11], [113.78, 117.2, 121.96], [235.2, 263.55, 283.86], [-4.84, -1.19, 3.63]],
  ['C26', '전자부품 · 컴퓨터 · 통신장비 제조업', 17480, [2.5, 2.36, 2.18], [95.07, 93.11, 92.63], [142.9, 125.99, 118.22], [3.69, 3.99, -4.72]],
  ['C27', '의료 · 정밀 · 광학기기 제조업', 6627, [3.15, 3.47, 3.57], [90.54, 92.19, 98.01], [130.99, 138.57, 142.37], [3.02, 4.22, 2.17]],
  ['C28', '전기장비 제조업', 13390, [3.58, 4, 3.47], [102.37, 101.81, 104.92], [215.59, 235.53, 208.08], [-1.93, 5.43, 4.92]],
  ['C29', '기계 · 장비 제조업', 26730, [4.41, 4.76, 5.05], [100.19, 106.3, 110.78], [237.85, 237.76, 258.36], [-1.56, 1.19, 1.54]],
  ['C30', '자동차 · 부품 제조업', 8289, [3.22, 3.15, 2.76], [138.22, 142.14, 148.48], [210.51, 177.97, 157.18], [3.75, 2.38, 7.76]],
  ['C31', '선박 · 항공기 등 운송장비 제조업', 4345, [5.3, 4.91, 4.25], [174.03, 192.61, 230.19], [322.74, 268.39, 206.52], [1.46, 11.5, 23.64]],
  ['C32', '가구 제조업', 3284, [2.18, 3.18, 2.99], [151.08, 154.29, 164.36], [124.27, 183.03, 165.11], [-7.79, 3.8, 2.02]],
  ['C33', '기타 제품 제조업', 6117, [3.53, 3.42, 3.81], [111.77, 115.32, 114.77], [218.21, 183.5, 204.66], [4.61, 3.26, -0.87]],
  ['C34', '산업용 기계 · 장비 수리업', 665, [5.59, 5.33, 5.47], [163.76, 191.74, 136.34], [553.36, 446.29, 661.11], [11.65, 10.05, 19.84]],
  ['Z', '비제조업', 788131, [2.47, 2.58, 2.85], [181.89, 192.39, 197.82], [106.44, 102.59, 116.54], [4.23, 4.79, 3.43]],
  ['A01', '농업', 13711, [5, 2.38, 1.17], [180.57, 189.08, 188.59], [199.22, 81.42, 41.09], [8.35, 4.57, 4.81]],
  ['B05-08', '광업', 763, [1.12, 4.74, 6.82], [-949.31, 214.43, 181.29], [14.68, 111.32, 185.16], [-9.38, -2.71, 6.46]],
  ['D35', '전기 · 가스 공급업', 12885, [15.24, 15.71, 16.48], [385.52, 367.04, 339.93], [82.59, 91.62, 109.56], [8.14, 1.76, -3.1]],
  ['F41-42', '건설업', 124752, [2.93, 3.31, 3.1], [100.69, 106.19, 113.2], [226.81, 255.03, 235.08], [-6.3, 0.26, 3.69]],
  ['E37-39', '하수 · 폐기물 처리 · 재생업', 6378, [4.86, 5.32, 6.24], [109.07, 104.54, 104.8], [217.62, 219.96, 275.18], [1.9, 0.86, -2.02]],
  ['G45-47', '도매 · 소매업', 226091, [2.39, 2.48, 2.62], [124.24, 127.81, 132.31], [321.13, 296.53, 312.66], [5.64, 3.21, 0.49]],
  ['H49-52', '운수 · 창고업', 33299, [2.01, 2.51, 2.86], [164.58, 174.12, 165.41], [122.78, 142.93, 170.12], [3.08, 9.02, -4.32]],
  ['I55-56', '숙박 · 음식점업', 21167, [3.84, 3.33, 3.01], [293.86, 332.64, 365.9], [101.02, 78.87, 66.85], [11.7, 12.4, 16.54]],
  ['J58-63', '정보통신업', 66319, [-1.42, -3.35, -3.34], [153.56, 150.83, 138.77], [-67.06, -163.21, -176.55], [7.27, 4.96, 6.7]],
  ['L68', '부동산업', 105628, [3.02, 3.33, 6.43], [338.82, 396.83, 436.46], [14.21, 16.57, 39.12], [30.85, 27.38, 23.55]],
  ['M71-73', '전문 · 과학 · 기술 서비스업', 94861, [3.29, 3.83, 3.76], [134.94, 145.6, 141.74], [139.33, 151.61, 156.72], [7.04, 7.13, 5.36]],
  ['N74-76', '사업시설 관리 · 사업지원 · 임대업', 47360, [1.87, 2.17, 2.03], [207.62, 205.03, 207.29], [112.9, 126.71, 125.82], [5.2, 7.76, 7.62]],
  ['P85', '교육 서비스업', 14831, [3.9, 3.8, 2.53], [137.61, 137.43, 166.56], [246.81, 230.25, 147.04], [8.38, 8.66, 12.48]],
  ['R90-91', '예술 · 스포츠 · 여가 서비스업', 10429, [3.77, 6.5, 9.23], [192.66, 191.22, 197.76], [51.78, 80.88, 132.2], [2.84, 3.5, 8.58]],
]

export interface Peer {
  code: string
  label: string
  /** 합쳐 셈한 중소기업 수(2025년) */
  n: number
  year: number
  /** 영업이익률 · 부채비율 · 매출 증가율(%) — 업종 합계로 견줄 수 없는 칸은 null(자본이 음수) */
  margin: number
  debt: number | null
  growth: number
  /** 영업이익 ÷ 이자비용(배) — 업종 합계가 영업손실이면 null */
  cover: number | null
}

export const PEER_CODES: readonly (readonly [string, string])[] = ROWS.map(([code, label]) => [code, label] as const)

/** 그 업종의 숫자 — 그 해가 표에 없으면 가장 가까운 해(아직 안 나온 해면 가장 새것 · 표보다 앞이면 가장 옛것) */
export function peerRow(code: string, year?: number): Peer | null {
  const r = ROWS.find(([c]) => c === code)
  if (!r) return null
  const oldest = PEER_YEARS[PEER_YEARS.length - 1]
  const at = year !== undefined && year < oldest ? PEER_YEARS.length - 1 : Math.max(0, PEER_YEARS.findIndex((y) => y === year))
  const [, label, n, margin, debt, cover, growth] = r
  return { code, label, n, year: PEER_YEARS[at], margin: margin[at], debt: debt[at] > 0 ? debt[at] : null, growth: growth[at], cover: cover[at] > 0 ? cover[at] / 100 : null }
}

/* ── 어느 업종인가 ── */

const OF_KIND: Partial<Record<BizKind, string>> = {
  manufacturing: 'C10-34', mining: 'B05-08', construction: 'F41-42', waste: 'E37-39', energy: 'D35', farming: 'A01',
  wholesale_retail: 'G45-47', online_sales: 'G45-47', logistics: 'H49-52', passenger: 'H49-52',
  restaurant: 'I55-56', cafe_bar: 'I55-56', lodging: 'I55-56', tour_lodging: 'I55-56',
  ict: 'J58-63', real_estate: 'L68', consulting: 'M71-73', licensed_pro: 'M71-73', professional: 'M71-73',
  facility: 'N74-76', rental: 'N74-76', voc_school: 'P85', hagwon: 'P85', sports_arts: 'R90-91',
}

/** 만드는 것 → 스물네 갈래. 표준산업분류의 이름으로 확인한 낱말만 — 둘이 걸리거나 없으면 제조업 전체로 본다 */
const MAKES: readonly (readonly [string, RegExp])[] = [
  ['C10', /식품(?!\s*(?:기계|가공\s*기|포장|위생|용기))|식료품|김치|떡류|빵류|제과|제빵|과자|면류|국수|두부|(?:^|\s|고추|된|간|쌈|전통)장류|육류|육가공|도축|수산물?\s*가공|냉동식품|도시락|조미료|건강기능식품|인삼|홍삼|사료|곡물|정미|커피\s*(?:가공|로스팅)|밀키트/],
  ['C11', /음료|생수|탁주|막걸리|약주|맥주|소주|증류주|전통주/],
  ['C13', /(?:^|[^소생성학])섬유(?!\s*기계)|직물|(?:^|[^죽피\s]\s?)원단|방적|염색(?!\s*기계)|자수|침구|이불|커튼|부직포|천막|카[펫페]트?/],
  ['C14', /의류|의복|봉제|양말|속옷|작업복|근무복|유니폼|한복|모자(?:\s|$|제)/],
  ['C15', /가방|핸드백|지갑|구두|신발|피혁\s*제품|가죽(?:\s*(?:제품|원단))?/],
  ['C16', /(?:목재|나무|원목)\s*(?:파렛트|팔레트)|제재목?업?$|합판|목재|목제품|나무\s*제품/],
  ['C17', /골판지(?:\s*(?:상자|박스))?|종이(?:\s*(?:상자|박스|컵|봉투|용기))?|(?:^|\s)지류|판지|제지|펄프|벽지/],
  ['C18', /인쇄(?:물|업)?(?!\s*회로|용|\s*기계|\s*잉크)|제책|제본/],
  ['C20', /화장품|화학\s*섬유|도료|페인트|접착제|세제|비누|치약|비료|농약|합성\s*(?:수지(?!\s*(?:선|제품|용기|성형))|고무|섬유)|재생\s*섬유|잉크|화학\s*(?:제품|물질)|계면\s*활성제/],
  ['C21', /의약품|제약|한약|의약외품|백신/],
  ['C22', /(?:플라스틱|PVC)(?:\s*(?:용기|포장재|파이프|파렛트|팔레트|창호|샷시|새시|타일|바닥재))?(?!\s*(?:금형|성형기|기계|소재|물질))|(?:^|[^성])고무(?!\s*(?:금형|성형기))|사출\s*(?:성형)?(?!\s*(?:금형|기계|기$|성형기))|압출\s*성형|합성\s*수지\s*(?:제품|용기|성형)|비닐|필름\s*제조|PET\s*용기|발포/i],
  ['C23', /유리(?!\s*섬유\s*강화)|도자기|타일|벽돌|시멘트|레미콘|콘크리트|석재|석제품|아스콘|인조\s*대리석|연마재/],
  ['C24', /제철|제강|압연|주물|주조(?!\s*기계)|제련|강재|강관|비철금속/],
  ['C25', /(?:^|[^귀비])금속\s*(?:가공|제품|구조물|단조|프레스|열처리|창호|캔)|판금|절곡|절삭\s*가공|CNC\s*가공|선반\s*가공|밀링|도금|열처리|철\s*구조물?|철구\s*조물?|철물|볼트\s*너트|볼트|(?:^|\s)너트|스프링|수공구|샷시|새시|알루미늄\s*창호|보일러(?!\s*(?:설치|시공))/i],
  ['C26', /전자\s*부품|반도체(?!\s*(?:장비|제조|설비|기계|검사|부품|공정))|인쇄\s*회로(?:\s*기판)?|PCB|SMT|디스플레이(?!\s*(?:장비|제조|설비|기계))|컴퓨터|통신\s*장비|통신\s*기기|방송\s*장비|음향\s*기기|CCTV|모니터/i],
  ['C27', /의료\s*(?:기기|기구|용구|용\s*(?:기기|가구))|치과\s*(?:기공|재료|기기)|임플란트|안경|측정\s*(?:기기|장비|기)|계측\s*(?:기기|장비|기)|광학(?!\s*매체)|렌즈|시계/],
  ['C28', /전기\s*(?:장비|기기|제품)|배전반|변압기|전동기|발전기|전선|케이블|배터리|이차\s*전지(?!\s*(?:장비|설비|제조\s*(?:장비|설비)))|건전지|조명|LED|전구|가전|개폐기|차단기/i],
  ['C29', /(?:산업용|공작|포장|건설|농업용?|식품|섬유|인쇄|화학|일반|특수\s*목적용?|반도체|디스플레이|제조용|가공용|자동화|물류)\s*(?:제조용?\s*)?(?:기계|장비|설비|로봇)|금형|펌프|밸브|압축기|컨베이어|크레인|승강기|엘리베이터|냉동기|공조기|공기\s*조화|집진기|베어링|감속기|열교환기|소화기/],
  ['C30', /(?:자동차|차량)용?\s*(?:\S+\s*)?(?:부품|부분품|시트|엔진)|차체|특장차|트레일러/],
  ['C31', /선박|조선\s*(?:기자재|부품)|항공기|드론|무인기|철도\s*(?:차량|부품)|자전거|오토바이|요트|(?:^|\s|모터|낚시)보트/],
  ['C32', /가구(?!\s*(?:부품|도매|소매))|침대|매트리스|소파|싱크대/],
  ['C33', /귀금속|장신구|주얼리|악기|완구|장난감|운동\s*기구|운동\s*용품|간판|광고물|현수막|문구|사무\s*용품|가발/],
]
/**
 * 앞에 붙은 재료 · 쓰임새 — 끝 낱말의 갈래와 다르면 정하지 않는다('플라스틱 파렛트' 는 나무가 아니고 '종이 가방' 은 가죽이 아니고 '의료용 침대' 는 가구가 아니다).
 * 오른쪽은 그 말이 붙어도 되는 갈래. 비었으면 늘 제조업 전체로.
 */
const MADE_OF: readonly (readonly [RegExp, readonly string[]])[] = [
  [/플라스틱|비닐|필름|PVC|PP|PE(?!T)|합성\s*수지|우레탄|실리콘|고무/i, ['C22', 'C20']],
  [/종이|골판지|판지|한지/, ['C17']],
  [/(?:^|[^귀비])금속|철제|철재|(?:^|\s)철(?:\s|$)|스틸|스테인리스|스텐|알루미늄|구리|황동/i, ['C24', 'C25']],
  [/유리|광섬유|탄소|세라믹|석고|대리석/, ['C23']],
  [/섬유|직물|카펫|카페트|패브릭|천(?:\s|$)/, ['C13', 'C20']],
  [/의료|병원|치과|환자|수술|혈액|심장|인공\s*(?:관절|장기|심장)/, ['C21', 'C27']],
  // 낱말은 같아도 다른 것 — 막걸리 '주조' · 에어'커튼' · 데코'타일' · 매장 '디스플레이' · 가방 '봉제'
  [/막걸리|탁주|약주|맥주|소주|전통주|와인|주류/, ['C11']],
  [/에어\s*커튼|커튼\s*월|데코\s*타일/, []],
  [/매장|POP|진열|전시/i, ['C32', 'C33']],
  [/가방|신발|구두/, ['C15']],
  [/텐트|천막|타프|돛|포대|마대/, ['C13']],
  [/견과|땅콩|아몬드|도(?:너|나)[트츠]/, ['C10']],
  [/커튼|침구|이불/, ['C13']],
  [/소파|매트리스/, ['C32']],
  [/카\s*시트/, ['C30']],
  [/완구|인형/, ['C33']],
  [/철도|선박|항공/, ['C31']],
  [/(?:^|\s)전기(?:\s|$)|전동(?!기)|전자(?:\s|$)/, ['C26', 'C27', 'C28']],
  [/인조|합성(?!\s*(?:수지|고무|섬유))|재생|재활용|모조|중고/, []],
]
const madeOf = (part: string, code: string): boolean => MADE_OF.every(([re, ok]) => !re.test(part) || ok.includes(code))
/** 끝이 기계 · 장비면 무엇을 만드는 기계인지는 꾸미는 말일 뿐이다('식품 가공 기계' 는 식료품이 아니다) */
const MACHINE = /(?:기계|장비|기기|설비|성형기|로봇)\s*(?:부품)?\s*(?:제조|제작|생산)?\s*업?$/
const REPAIR = /(?:기계|장비|기기|설비|펌프|모터|전동기|선박|항공기)\S*\s*(?:및\s*\S+\s*)?(?:수리|정비)/
/** 만드는 것 이름 뒤에 붙어도 되는 말 — 그 밖의 말이 남으면 앞 낱말은 꾸미는 말이다('화장품 용기 · 안경 케이스 · 음료용 캔' 은 화장품 · 안경 · 음료가 아니다) */
const TAIL = /^(?:\s|\([^)]*\)|제품|완제품|제조|제작|생산|가공|조립|도급|임가공|부품|부분품|관련|전문|및|기타|등|외|류|업|,|·|\/)*$/
const endsWith = (re: RegExp, part: string): boolean => {
  const m = [...part.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`))].at(-1)
  return !!m && TAIL.test(part.slice((m.index ?? 0) + m[0].length))
}
/** 만드는 것 이름 → 스물네 갈래. 우리말은 끝 낱말이 무엇인지를 말한다 — 끝이 또렷하지 않으면 제조업 전체로 본다 */
export const makesOf = (text: string): string => {
  const hit = new Set<string>()
  // 한 이름 안에 쉼표가 든 것('섬유, 의복 및 가죽 가공 기계') — 끝이 기계면 앞의 것도 그 기계가 다루는 것
  const oneMachine = / 및 [^·,]*(?:기계|장비|기기|성형기)\s*(?:제조|제작)?\s*업?$/.test(text)
  let odd = false
  for (const part of text.split(/\s*(?:[·,/]|\s및\s)\s*/).filter((x) => x && !TAIL.test(x))) {
    if (REPAIR.test(part)) {
      hit.add('C34')
      continue
    }
    const machine = oneMachine || MACHINE.test(part)
    const got = MAKES.filter(([c, re]) => endsWith(re, part) && (!machine || ['C26', 'C27', 'C28', 'C29'].includes(c)) && (machine || madeOf(part, c))).map(([c]) => c)
    for (const c of got) hit.add(c)
    // 하나라도 못 읽은 것이 있으면 나머지 하나로 정하지 않는다
    if (!got.length) odd = true
  }
  const [one, more] = [...hit]
  return one && !more && !odd ? one : 'C10-34'
}

export interface PeerPick {
  /** 견줄 업종 — 비었으면 고르기 전 */
  code: string
  /** 사람이 골라 둔 것인가 */
  chosen: boolean
  /** 등록증 글로 읽은 후보들 */
  options: string[]
}

/** 통계에 따로 없거나 한 갈래로 말할 수 없는 일 — 비슷한 업종의 숫자를 대신 보이지 않는다 */
const NO_PEER = /연구\s*개발|어업|양식|수산(?!물)|임업|조경수|벌목|어린이집|유치원|놀이방|프랜차이즈|가맹\s*(?:본사|본부|사업)|유지\s*보수/
/** 빌려주는 것이 장비 · 물건 — 업태가 '부동산업 및 임대업' 이어도 부동산이 아니다 */
const RENTS = /(?:장비|기계|차량|자동차|비품|가구|가전|정수기|의류|텐트|집기|공구|지게차|크레인|굴삭기|컴퓨터|복합기)\S*\s*(?:임대|대여|렌탈|렌트)/

/** 이 회사를 어느 업종과 견줄까 — 골라 둔 것 → 등록증 글. 두 가지 일이 적혀 있거나, 그 가운데 통계에 없는 일이 섞여 있으면 정하지 않는다 */
export function peerPick(record: ClientOpsRecord): PeerPick {
  const text = [usableFactValue(record, 'businessCategory'), usableFactValue(record, 'businessItem'), record.industry ?? '']
  const all = text.filter(Boolean).join(' · ')
  const kinds = bizKindsOf(...text)
  const codes = kinds.map((k) => (k === 'manufacturing' ? makesOf(text.slice(1).filter(Boolean).join(' · ')) : (OF_KIND[k] ?? '')))
  if (codes.includes('L68') && RENTS.test(all)) codes.push('N74-76')
  const options = [...new Set(codes.filter(Boolean))]
  const sure = options.length === 1 && !codes.includes('') && !NO_PEER.test(all)
  const mine = record.peerCode && ROWS.some(([c]) => c === record.peerCode) ? record.peerCode : ''
  return { code: mine || (sure ? options[0] : ''), chosen: !!mine, options }
}

/* ── 나란히 놓기 ── */

export interface PeerLine {
  key: 'margin' | 'debt' | 'growth' | 'cover'
  label: string
  /** 이 회사 · 같은 업종 */
  mine: string
  peer: string
}
export interface PeerTable {
  peer: Peer
  /** 이 회사 숫자의 해 */
  year: number
  lines: PeerLine[]
}

const pct = (v: number): string => `${(Math.round(v * 10) / 10 || 0).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
const pct0 = (v: number): string => `${Math.round(v).toLocaleString('ko-KR')}%`
const times = (v: number): string => `${(Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}배`

/** 자본이 거의 없거나 이자가 아주 적으면 값이 끝없이 커진다 — 그만큼은 '넘음' 으로 */
const DEBT_MAX = 1000
const COVER_MAX = 100

/** 법인인가 — 이 통계는 법인만 세었다. 모르면 견주지 않는다 */
export const peerFits = (record: ClientOpsRecord): boolean => clientFacts(record, new Date()).businessType === 'corporation'

/** 결산 한 해(+ 앞 해)를 같은 업종과 — 견줄 숫자가 없으면 null. 열두 달이 아닌 해 · 부가세 증명처럼 이익을 모르는 해는 그 칸만 뺀다 */
export function peerTable(code: string, cur: FinYear | undefined, prev?: FinYear): PeerTable | null {
  const peer = cur ? peerRow(code, cur.year) : null
  if (!peer || !cur || cur.source === '소득금액증명') return null
  const v = cur.values
  const lines: PeerLine[] = []
  if (v.operatingProfit !== undefined && v.revenue !== undefined && v.revenue > 0) lines.push({ key: 'margin', label: '영업이익률', mine: pct((v.operatingProfit / v.revenue) * 100), peer: pct(peer.margin) })
  const equity = equityOf(v)
  if (peer.debt !== null && equity !== null && equity > 0 && v.totalLiabilities !== undefined) lines.push({ key: 'debt', label: '부채비율', mine: (v.totalLiabilities / equity) * 100 > DEBT_MAX ? `${DEBT_MAX.toLocaleString('ko-KR')}% 넘음` : pct0((v.totalLiabilities / equity) * 100), peer: pct0(peer.debt) })
  if (!cur.months && prev && !prev.months && prev.year === cur.year - 1 && prev.values.revenue && prev.values.revenue > 0 && v.revenue !== undefined) lines.push({ key: 'growth', label: '매출 증가율', mine: pct(((v.revenue - prev.values.revenue) / prev.values.revenue) * 100), peer: pct(peer.growth) })
  const cover = coverageOf(cur)
  if (peer.cover !== null && cover !== null && v.operatingProfit !== undefined && v.operatingProfit > 0) lines.push({ key: 'cover', label: '영업이익 ÷ 이자', mine: cover > COVER_MAX ? `${COVER_MAX}배 넘음` : times(cover), peer: times(peer.cover) })
  // 매출 증가율 하나만으로는 '어디쯤인지' 가 아니다
  return lines.some((l) => l.key !== 'growth') ? { peer, year: cur.year, lines } : null
}

/** 결산 줄들 가운데 견줄 수 있는 가장 새 해 — 올해 것이 부가세 증명뿐이면 재무제표가 있는 그 앞 해로 */
export function peerOf(code: string, years: readonly FinYear[]): PeerTable | null {
  for (let i = 0; i < years.length; i += 1) {
    const t = code ? peerTable(code, years[i], years[i + 1]) : null
    if (t) return t
  }
  return null
}

/** 종이 · 글 아래 적는 말 */
export const peerNote = (t: PeerTable): string =>
  `같은 업종 숫자는 ${PEER_SOURCE}의 ${t.peer.year}년 중소기업 값(${t.peer.label} ${t.peer.n.toLocaleString('ko-KR')}곳을 합쳐 셈한 비율)을 옮긴 것입니다. 회사 하나하나의 평균이 아니라 큰 회사 몫이 크게 들어간 값입니다.`

/* ── 묻는 말 ── */

const ASK_RATIO = /부채\s*비율|영업\s*이익\s*률|이익률|이자\s*보상|매출\s*(?:증가율|성장률)/
const ASK_PEER = /업종|업계|평균|보통|중소기업/
/** 이 표로 답할 수 없는 물음 — 대출 · 자격 기준, 다른 이익률, 법인 · 중소기업이 아닌 곳, 줄 세우기, 내 상품의 값 매기기 */
const ASK_NOT =
  /대출|융자|은행|보증|신보|기보|심사|한도|자격|요건|조건|기준이|받으려면|되려면|중진공|소진공|공단|벤처|이노비즈|메인비즈|인증|입찰|신용|개인\s*사업자|소상공인|대기업|중견|상장|순\s*이익|총\s*이익|세전|EBITDA|(?:가장|제일)\s|순위|원가|붙이|남기려|동종|같은\s*업종|우리\s*업종|비슷한/i
/** 물음에서 업종이 아닌 말 */
const ASK_FILL = /^(?:업종|업계|평균|보통|얼마|몇|중소|알려|말해|찾아|궁금|정도|어느|어떻게|되|돼|나오|나와|프로|퍼센트|요즘|최근|작년|지난해|올해|대략|대표|회사|업체|기업|공장|쪽|전체|국내|한국|우리나라|비교|차이|견주|\d)/
const codesIn = (words: readonly string[]): { codes: string[]; odd: boolean } => {
  const codes = new Set<string>()
  let odd = false
  for (const w of words) {
    const kinds = bizKindsOf(w)
    if (!kinds.length && !ASK_FILL.test(w)) odd = true
    for (const k of kinds) {
      const c = k === 'manufacturing' ? makesOf(w) : (OF_KIND[k] ?? '')
      if (c) codes.add(c)
      else odd = true
    }
  }
  return { codes: [...codes], odd }
}
/**
 * '제조업 평균 부채비율이 얼마야 · 식당은 이익률이 보통 몇 %' — 물은 업종의 공식 숫자(D-1114 의 '확인한 기준').
 * 업종을 못 읽었으면 전체 숫자로 대신하지 않는다 — 전체는 '중소기업 평균' 이라고 물었을 때만. 대출 · 자격 기준을 묻는 말에는 붙이지 않는다.
 */
export function peerFactLine(question: string): string {
  const q = question.replace(/\s+/g, ' ')
  if (!ASK_RATIO.test(q) || !ASK_PEER.test(q) || ASK_NOT.test(q)) return ''
  // '2025년이랑 2024년 비교' — 말한 해마다 한 줄. 표에 없는 해가 섞였으면 붙이지 않는다
  const named = [...new Set([...q.matchAll(/(20\d\d)\s*년/g)].map((m) => Number(m[1])))]
  if (named.length > 3 || named.some((y) => !PEER_YEARS.includes(y as never))) return ''
  const years: (number | undefined)[] = named.length ? named : [undefined]
  const words = q
    .replace(ASK_RATIO, ' ')
    .split(/[\s,?.!~]+/)
    .map((w) => w.replace(/(?:이랑|하고|에서|에선|에는|으로|들은|들의|들|랑|은|는|이|가|의|도|을|를|과|와|쪽)$/, '').replace(/(?:업체|회사|공장|기업)$/, ''))
    .filter((w) => w.length >= 2)
  const { codes: read, odd } = codesIn(words)
  // '금속가공 공장 · 자동차부품 제조업' — 좁힌 갈래가 있으면 '제조업' 은 그것을 말한 것
  let codes = read.some((c) => /^C(?!10-34)/.test(c)) ? read.filter((c) => c !== 'C10-34') : read
  if (/제조|만드는|공장/.test(q) && (!codes.length || codes.join() === 'C10-34')) {
    const made = makesOf(words.filter((w) => !ASK_FILL.test(w) && !/^제조업?$|^만드는$/.test(w)).join(' '))
    if (made !== 'C10-34' || !odd) codes = [made]
    else codes = []
  }
  if (!codes.length && !odd && /중소\s*기업/.test(q)) codes = ['ALL']
  if (!codes.length || codes.length > 2) return ''
  // 견준 업종 가운데 하나를 못 읽었으면 나머지 하나만 내밀지 않는다('미용실이랑 식당')
  if (odd && /비교|차이|견주|이랑\s|하고\s|와\s|과\s/.test(q)) return ''
  return codes
    .flatMap((code) => years.map((year) => peerRow(code, year)))
    .filter((r): r is Peer => !!r)
    .map((r) => {
      const name = r.code === 'ALL' ? '중소기업 전체(업종을 가리지 않음)' : `${r.label} 중소기업`
      return `${name} ${r.n.toLocaleString('ko-KR')}곳을 합쳐 셈한 비율(법인만 · ${r.year}년): 영업이익률 ${pct(r.margin)} · ${r.debt === null ? '' : `부채비율 ${pct0(r.debt)} · `}${r.cover === null ? '' : `이자보상배율 ${times(r.cover)} · `}매출 증가율 ${pct(r.growth)}`
    })
    .concat('회사 하나하나의 평균이나 중앙값이 아니고, 대출 · 자격을 정하는 기준도 아니다')
    .join('. ')
}
