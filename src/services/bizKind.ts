/**
 * D-1100 업종 글 → 무슨 일을 하는 회사인가 — 사업자등록증의 업태 · 종목 글을 한 곳에서 읽는다.
 *
 * 업종을 읽는 곳마다 낱말 목록이 따로여서 같은 회사를 다르게 봤다 — 카페 · 호프를 '음식점업' 으로 읽어 창업감면 대상이라 했고,
 * 건설 · 물류 · 미용 · 청소 · 헬스장은 법에 대상 업종으로 적혀 있는데도 모두 '업종 확인 필요' 였다.
 *  - 먼저 조각으로 나눈다(쉼표 · 가운뎃점). 조각이 업태 이름 그대로면 업태, 아니면 종목 — 글 전체에서 낱말을 찾으면 '소프트웨어업' 이 어업이, '관광업' 이 광업이 된다.
 *  - 업태가 분명하면 그것이 먼저다 — '도매업 · 소프트웨어' 는 소프트웨어 회사가 아니라 도매고, '제조업 · 농업기계' 는 제조다. 종목은 그 업태 안에서만 가른다.
 *  - 종목은 끝 낱말이 먼저다 — '병원 마케팅' 은 병원이 아니라 마케팅, '방송장비 임대' 는 방송이 아니라 임대. 끝이 물건 이름이면(골프용품 · 음식재료) 업종으로 읽지 않는다.
 *  - 업태가 '서비스업' 처럼 넓거나 없으면 종목으로 찾는다. 모르면 빈 목록 — 짐작하지 않는다.
 *  - 한 조각에 두 가지 일을 적은 글('화장품 제조 및 판매 · 가전제품 수리 판매')은 둘 다 읽는다 — 끝 낱말 하나로 '도소매업' 이라고 하지 않는다.
 *  - 업태 안에서도 대상인 것과 아닌 것이 섞인 곳(숙박 · 음식점 / 예술 · 스포츠 · 여가)은 아는 종목일 때만 정한다.
 *  - 둘이 넘으면 적힌 차례대로 모두(주업종이 보통 앞).
 * 글로 읽은 것일 뿐이다 — 실제 분류는 하는 일(표준산업분류)로 정해지므로 쓰는 곳에서 '★ 업종 코드 확인' 을 같이 적는다.
 */
export type BizKind =
  | 'manufacturing' | 'mining' | 'construction' | 'waste' | 'energy' | 'farming'
  | 'wholesale_retail' | 'online_sales' | 'logistics' | 'passenger'
  | 'restaurant' | 'cafe_bar' | 'lodging' | 'tour_lodging'
  | 'ict' | 'finance_insurance' | 'real_estate'
  | 'consulting' | 'licensed_pro' | 'professional'
  | 'facility' | 'rental' | 'welfare' | 'medical' | 'voc_school' | 'hagwon'
  | 'sports_arts' | 'game_room' | 'repair' | 'beauty' | 'personal'

const ONLINE_RE = /전자\s*상거래|SNS\s*마켓|통신\s*판매|온라인\s*(?:쇼핑|판매|몰)|인터넷\s*(?:쇼핑|판매)|쇼핑몰|스마트\s*스토어|오픈\s*마켓|구매\s*대행|해외\s*직구/
/** '이동통신판매 · 정보통신 판매' 는 휴대폰 가게지 통신판매업이 아니다 */
const ONLINE = { test: (p: string) => ONLINE_RE.test(p.replace(/(?:이동|정보|무선)\s*통신/g, '')) }
const CAFE = /커피\s*(?:전문|숍|샵)|카페(?!테리아)|다방|찻집|음료점|호프|주점|생맥주|이자카야|포차|맥주|와인\s*바|칵테일/
/** 업태가 음식점일 때만 커피전문점 · 주점으로 읽는 낱말(물건 이름일 수도 있어서) */
const DRINK = /커피|음료|주류|(?:^|[^기예미])술|막걸리|소주|포장\s*마차|라운지|살롱|나이트|클럽|펍|와인|위스키|하이볼|(?:^|[\s드])바(?:$|[\s(])|주스|쥬스|버블티|밀크티|스무디|(?:^|\s)차(?:$|[\s(])/
/** '카페' 가 들어도 커피전문점이 아닌 곳 */
const NOT_CAFE = /(?:키즈|스터디|만화|보드게임|룸|코인|애견|펫)\s*카페/
const LICENSED = /변호사|법률\s*(?:사무소|자문|상담)|특허\s*(?:법률)?\s*(?:사무소|법인)|법무\s*법인|법무\s*관련|세무\s*(?:법인|회계|대리|기장)|회계\s*(?:법인|사무소)|변리사|법무사|회계사|세무사|행정사|건축사|건축\s*설계|수의(?:사|업|과(?![가-힣]))|동물\s*병원/
const PROPERTY = /부동산|분양|공유\s*오피스|공인\s*중개/
/** 빌려주는 것이 건물 · 자리 */
const PLACE = /부동산|건물|상가|주택|토지|사무실|사무\s*공간|오피스|점포|공장|빌딩|공연장|스튜디오|장소|공간|매장|회의실|숙소|원룸|아파트/
/** 이름만으로는 어느 갈래인지 공식 분류에서 확인하지 못한 것 — 짐작하지 않고 비워 둔다(업태가 분명하면 업태로 읽는다) */
const UNSURE = /필라테스|요가|(?:애견|애완|반려|펫)\S*\s*미용|(?:애견|펫|키즈|스터디|만화|보드게임|룸)\s*카페|주택\s*신축\s*판매|치과\s*기공|교육\s*프로그램|시설물\s*유지|^스포츠\s*(?:서비스)?$|뉴스|언론|(?:프랜차이즈|가맹)\s*(?:본사|본부|사업)|예술가|예술인|만화방|서핑/
/** 음식인 것이 분명한 낱말 — 한 조각에 커피 · 술과 같이 적혀 있으면 둘 다 읽는다 */
const MEAL = /한식|중식|일식|양식|분식|치킨|제과|제빵|빵집|베이커리|피자|햄버거|고기|식당|국밥|족발|보쌈|돈까스|도시락|급식|뷔페|브런치|김밥|갈비|삼겹|구이|찌개|전골|볶음|국수|냉면|우동|라멘|파스타|초밥|횟집|생선회|해장국|설렁탕|곰탕|순대|떡볶이|만두|백반|밥집|샐러드|샌드위치|토스트|곱창|낙지|장어|해물|중화\s*요리/
/** 끝이 물건 이름 — 만들거나 파는 것일 뿐 하는 일이 아니다 */
const GOODS = /(?:용품|용구|재료|기구|기기|기계|장비|부품|제품|식품|식료품|자재|소재|소품|가구|의류|의복|잡화|화장품|원단|원두|비품|완구|도서|서적|악기|약품|의약품|골동품|예술품|미술품|공예품|생필품|단말기|농산물|수산물|축산물|과일|채소|정육|담배|가방|신발|귀금속|구조물|충전기)$/
const SOFT = /소프트\s*웨어|챗\s*봇|(?:^|[^a-z])s\/?w(?![a-z])|프로그램|프로그래밍|플랫폼|앱|어플|솔루션|시스템|콘텐츠|컨텐츠|웹|게임|데이터|홈페이지|사이트|쇼핑몰|영상|방송|영화|애니메이션|드라마|음반|음원|인공지능|(?:^|[^a-z])(?:it|ai|ict|iot|saas)(?![a-z])/i
/** 물건 · 기계 · 설비를 고치는 일은 제조업(산업용 기계 및 장비 수리업), 개인 · 소비용품은 수리업 */
const PLANT = /산업|공작|기계|중장비|선박|항공|철도|설비|플랜트|전동기|건설\s*장비/
const CARS = /자동차|차량|오토바이|이륜차|모터사이클|트럭/

/** 끝 낱말로 정하는 것 — 위에서부터. null 은 '모른다', undefined 는 다음 줄로 */
const TAILS: [RegExp, (p: string) => BizKind | null | undefined][] = [
  [/복권|경마|경륜|사행|인형\s*뽑기|수상\s*(?:레저|오락|레포츠)/, () => 'game_room'],
  [/(?:학원|어린이집|유치원|통학|통근)\s*(?:버스|차량|셔틀)/, () => 'passenger'],
  [/태양광[^·,]*(?:설치|시공|공사)/, () => 'construction'],
  // 가르치는 일은 '골프 · 스포츠' 라고 적었어도 교육 서비스업이다
  [/(?:골프|수영|테니스|스포츠|축구|농구|야구|배드민턴|탁구|댄스|무용|음악|피아노|보컬|미술|체육)\S*\s*(?:레슨|강습|강사|교습|교실|아카데미)/, () => 'hagwon'],
  [/(?:중고\S*|자동차|차량)\s*(?:매매|딜러|거래)/, () => 'wholesale_retail'],
  [/투자\s*자문|자산\s*운용|대출\s*(?:중개|상담|모집)|보험\s*(?:대리|설계|중개|모집)/, () => 'finance_insurance'],
  [/(?:부동산|분양|상가|토지|건물)\s*(?:컨설팅|자문|상담|투자|대행|중개|개발|임대)/, () => 'real_estate'],
  [/pc\s*방|피시방|피씨방|노래\s*(?:방|연습|주점)|오락\s*(?:실|장)|게임\s*(?:장|방|제공)/i, () => 'game_room'],
  [/렌(?:터|트)\s*카|(?:자동차|차량)\s*대여/, () => 'rental'],
  [/창고\s*임대/, () => 'logistics'],
  [/(?:임대|대여|렌탈|렌털|렌트|(?:금융|운용|차량|장비|자동차)\s*리스)\s*(?:사업|서비스)?\s*업?$/, (p) => (PLACE.test(p) || /^임대\s*업?$/.test(p) ? 'real_estate' : 'rental')],
  [/(?:판매|도매|소매|유통|무역|납품|수입|수출|수출입|상품\s*(?:종합\s*)?중개)\s*(?:사업|대행)?\s*(?:업|점)?$/, (p) => (ONLINE.test(p) ? 'online_sales' : 'wholesale_retail')],
  [/(?:광고물|간판|현수막|판촉물)\s*(?:제작|제조|인쇄|설치)?\s*업?$/, () => 'manufacturing'],
  [new RegExp(`(?:${CARS.source})[^·,]*(?:판금|도장|도색|광택|튜닝|썬팅|세차|정비|수리)`), () => 'repair'],
  [/(?:공연|연극|무용|뮤지컬|콘서트)\S*\s*(?:제작|기획)\s*업?$/, () => 'sports_arts'],
  [/(?:플랫폼|앱|어플|애플리케이션|홈페이지|웹\s*사이트)\s*(?:운영|서비스)\s*업?$/, () => 'ict'],
  [/(?:개발|공급|구축|제작|유지\s*보수|솔루션|플랫폼|소프트\s*웨어|앱|어플|애플리케이션|프로그램|프로그래밍|시스템|홈페이지|웹\s*디자인)\s*(?:및\s*공급|사업|서비스|대행)?\s*업?$/, (p) => (SOFT.test(p) && !/설비|공사|창호|방송\s*장비/.test(p) ? 'ict' : undefined)],
  [/(?:공사|시공|인테리어|실내\s*건축|리모델링|철거|방수|미장|도배)\s*(?:사업|서비스)?\s*업?$/, () => 'construction'],
  [/(?:마케팅|광고|홍보|컨설팅|경영\s*(?:자문|지도|상담)|디자인|번역|통역|촬영|사진|연구|연구\s*개발|감리|측량|시장\s*조사|여론\s*조사|리서치|엔지니어링|기술\s*(?:자문|지도|용역)|설계|브랜딩)\s*(?:대행|서비스|사업|용역|기획|제작)?\s*업?$/, (p) => (LICENSED.test(p) ? 'licensed_pro' : 'consulting')],
  [/(?:청소|방역|소독|방제|시설\s*관리|건물\s*(?:위생\s*)?관리|위생\s*관리|경비|경호|인력\s*(?:공급|파견|대행)|파견|아웃\s*소싱|콜\s*센터|행사\s*(?:대행|기획)|이벤트|여행사?)\s*(?:용역|서비스|대행|기획|사업)?\s*업?$/, () => 'facility'],
  [/(?:수리|수선|정비)\s*(?:서비스)?\s*(?:업|소|센터|공장)?$/, (p) => (CARS.test(p) ? 'repair' : PLANT.test(p) ? 'manufacturing' : undefined)],
  [/(?:종자|종묘|묘목|버섯|농산물|화초)\s*(?:및\s*\S+\s*)?생산\s*업?$/, () => 'farming'],
  [/(?:제조|제작|가공|생산|양조|로스팅|주조|도금|사출|사출\s*성형|금형|인쇄|조립)\s*(?:설치|사업|서비스)?\s*업?$/, () => 'manufacturing'],
  [/(?:음식점|식당|레스토랑|뷔페)\s*(?:운영)?\s*업?$/, (p) => (CAFE.test(p) ? 'cafe_bar' : 'restaurant')],
]

/** 끝 낱말로 못 정하면 들어 있는 낱말로 — 위에서부터 먼저 맞는 것 */
const DETAIL: [BizKind, { test: (p: string) => boolean }][] = [
  ['real_estate', PROPERTY],
  ['finance_insurance', /보험|대부업?|암호화?\s*(?:자산|화폐)|가상\s*(?:자산|화폐)|금융|신탁|여신|환전/],
  ['licensed_pro', LICENSED],
  ['medical', /병원|의원|(?:내|외|안|치|소아|이비인후|산부인|비뇨(?:기|의학)?|정신(?:건강의학)?|피부|재활의학|마취통증의학|영상의학)과(?![가-힣])|한의원|치과|약국|의료업|산후\s*조리/],
  ['welfare', /요양|재가|주(?:야)?간\s*보호|데이\s*케어|복지|어린이집|보육|장애인\s*활동|노인\s*보호/],
  ['voc_school', /직업\s*(?:훈련|능력|교육|전문)|국비\s*지원|(?:컴퓨터|(?:^|[^a-z])it|아이티|프로그래밍|소프트\s*웨어|미용|요리|조리|간호|코딩|디자인|용접|운전|중장비|지게차|제과|제빵|바리스타|커피|기술|뷰티|네일|메이크업|자격증|드론|취업)\S*\s*(?:학원|교육|아카데미|훈련|스쿨)|자동차\S*\s*학원/i],
  ['hagwon', /학원|교습|과외|교육\s*(?:서비스|사업|센터|기관|원|시설)?\s*업?$|유치원|태권도|합기도|유도관|유도장|검도|무술|무도장|주짓수|도장\s*운영/],
  ['game_room', /오락|낚시|사행|복권|카지노/],
  ['ict', /소프트\s*웨어|프로그래밍|프로그램\s*(?:개발|공급)|앱\s*(?:개발|서비스)|어플|애플리케이션|플랫폼|웹\s*(?:개발|호스팅|사이트|디자인)|홈페이지|호스팅|데이터\s*(?:베이스|처리|분석)|정보\s*(?:통신|제공|처리|서비스)|시스템\s*(?:통합|개발|구축)|게임|인공지능|클라우드|영상|콘텐츠|컨텐츠|유튜브|미디어|방송|출판|웹툰|전산|(?:^|[^a-z])(?:it|ai|saas)(?![a-z])/i],
  ['personal', /세탁|빨래방|예식|결혼식|웨딩홀|장례|장묘|상조|목욕|사우나|찜질|마사지|안마|(?:애견|애완|반려|펫)\S*\s*(?:호텔|돌봄|위탁|보호)|결혼\s*(?:중개|상담)|점술/],
  ['beauty', /미용|헤어|네일|피부|이용원|이용업|이발|왁싱|속눈썹|두피|메이크업/],
  ['sports_arts', /헬스(?!\s*케어)|체력\s*단련|피트니스|골프|당구|볼링|독서실|수영장|스포츠|체육|테니스|탁구장|배드민턴장|풋살|스키장|경기장|스쿼시|(?:^|[^a-z])pt\s*(?:샵|숍)|퍼스널\s*트레이닝|클라이밍|공연|전시\s*기획|연극|예술|박물관|미술관|도서관|식물원|동물원|자연\s*공원|사적지|테마\s*파크|유원지/i],
  ['logistics', /화물|용달|택배|퀵\s*서비스|배달|배송|물류|창고|보관업|하역|포장\s*(?:대행|업|및)|운송\s*주선|이사(?:짐|업|\s*화물|\s*서비스|$)/],
  ['passenger', /택시|버스|여객|대리\s*운전/],
  ['construction', /인테리어(?!\s*(?:디자인|소품|자재|필름|용품|가구))|실내\s*건축|시공|공사|건설(?!\s*(?:기계|장비|자재))|토목|방수|철거/],
  ['waste', /폐기물|재활용|(?:^|[^광중])고물|고철|수처리|정화조|하수/],
  ['rental', /임대|대여|렌탈|렌트/],
  ['facility', /청소|방역|소독|시설\s*관리|건물\s*관리|경비|보안|인력|파견|도급|아웃\s*소싱|고용\s*알선|직업\s*소개|여행사|여행\s*(?:업|알선|대행)|콜\s*센터|텔레마케팅|행사\s*(?:대행|기획)|이벤트|조경(?!\s*수)|사무\s*(?:지원|대행)/],
  ['repair', /(?:가전|휴대폰|핸드폰|컴퓨터|시계|가구|신발|구두|의류|옷|가방|악기|생활용품)[^·,]{0,6}(?:수리|수선)|공업사|카센[터타]|세차|정비(?:업|소|공장)/],
  ['cafe_bar', CAFE],
  ['restaurant', /음식|식당|요식|외식|한식|중식|일식|양식(?!\s*(?:업|장|어업))|분식|치킨|제과|빵집|베이커리|급식|도시락|피자|고깃?집|김밥|족발|보쌈|구내식당|케이터링|출장\s*뷔페/],
  ['tour_lodging', /관광\s*(?:호텔|숙박)|호텔|리조트|콘도/],
  ['lodging', /숙박|모텔|펜션|민박|게스트\s*하우스|여관|여인숙|무인텔|풀\s*빌라|에어\s*비앤비|고시원/],
  ['online_sales', ONLINE],
  ['wholesale_retail', /도매|소매|도소매|유통|판매|무역|상사|납품|편의점|슈퍼|(?:^|[^스])마트/],
  ['consulting', /컨설팅|경영\s*(?:자문|상담|지도)|광고|마케팅|홍보|디자인|연구|엔지니어링|설계|번역|통역|사진|촬영|시험|검사|분석|측량|리서치|시장\s*조사|기술\s*(?:자문|용역)|감리/],
  ['energy', /(?:^|[\s력광])발전(?:업|소|사업)?$|태양광\s*(?:에너지|사업)?\s*업?$/],
  ['farming', /(?:^|\s)농업|재배|축산|양돈|양계|한우\s*(?:사육|농장)|사육|낙농|(?:^|\s)(?:연근해|연안|원양|내수면|해면)?\s*어업|양식(?:업|장)|(?:^|\s)임업|영농|버섯|화훼|임산물/],
  ['mining', /(?:^|[\s탄])광업|채굴|채석|채취업/],
  ['manufacturing', /제조|생산|가공|공장|인쇄|금형|사출|주조|도금/],
]

/** 한 가지 일만 적은 조각 → 하는 일. 물건 이름뿐이거나 모르면 null */
function oneKind(raw: string): BizKind | null {
  const p = raw.trim()
  if (!p || UNSURE.test(p)) return null
  for (const [re, kind] of TAILS) {
    if (!re.test(p)) continue
    const k = kind(p)
    if (k !== undefined) return k
  }
  if (GOODS.test(p)) return null
  const hit = DETAIL.find(([kind, re]) => re.test(p) && !(kind === 'cafe_bar' && NOT_CAFE.test(p)))
  return hit ? hit[0] : null
}

/** 하는 일을 말하는 끝 낱말 — 앞 마디의 물건 이름을 같이 쓴다('화장품 제조 및 판매' 의 판매는 화장품 판매) */
const VERB = '제조|제작|가공|생산|개발|구축|시공|설치|수리|정비|기획|공급|판매|유통|도매|소매|도소매|납품|임대|대여|렌탈|운영|관리|유지\\s*보수|서비스'
const BARE = new RegExp(`^(?:${VERB})\\s*업?$`)
const LAST_VERB = new RegExp(`\\s*(?:${VERB})\\s*업?$`)
/** 종목 한 조각 → 하는 일들. 두 가지를 같이 적었으면 둘 다('자동차 정비 및 부품 판매' → 수리 · 도소매) · 모르면 빈 목록 */
function kindsOfItem(raw: string): BizKind[] {
  const p = raw.trim()
  const m = /^(.+?)\s+및\s+(.+)$/.exec(p)
  // 앞 마디가 하는 일일 때만 나눈다 — '건설 및 토목공사용 기계' 의 '건설' 은 일이 아니라 꾸미는 말
  const first = m && (TAILS.some(([re]) => re.test(m[1])) || /(?:업|점|장|실|소|방|원|숍|샵|세차|미용|네일)$/.test(m[1])) ? oneKind(m[1]) : null
  if (m && first) {
    const thing = m[1].replace(LAST_VERB, '').trim()
    const rest = kindsOfItem(BARE.test(m[2]) && thing ? `${thing} ${m[2]}` : m[2])
    return [...new Set([first, ...rest])]
  }
  const k = oneKind(p)
  // '베이커리 카페 · 브런치 카페' — 음식점인지 음료점인지 이름만으로 모른다
  return k === 'cafe_bar' && MEAL.test(p) ? ['cafe_bar', 'restaurant'] : k ? [k] : []
}

type Section =
  | 'make' | 'build' | 'trade' | 'food' | 'lodge' | 'foodlodge' | 'estate' | 'rent' | 'move' | 'ict' | 'finance' | 'farm' | 'mine' | 'waste' | 'energy'
  | 'pro' | 'support' | 'health' | 'care' | 'healthcare' | 'edu' | 'leisure' | 'personal' | 'service'

/** 업태 이름 — 조각 전체가 이 꼴일 때만. 글 속의 낱말을 업태로 읽지 않는다 */
const SECTIONS: [Section, RegExp][] = [
  ['make', /^제조\s*(?:가공)?\s*업?$/],
  ['build', /^(?:전문|종합)?\s*(?:건설|건축)\s*업?$/],
  ['trade', /^(?:도매|소매|도소매|도산매|판매|유통|무역|상품\s*중개)\s*업?$/],
  ['foodlodge', /^숙박음식점업$/],
  ['food', /^(?:음식|음식점|휴게\s*음식점|요식|외식)\s*업?$/],
  ['lodge', /^숙박\s*업?$/],
  ['estate', /^부동산\s*업?$/],
  ['rent', /^임대\s*업?$/],
  ['move', /^(?:운수|운송|창고|물류|육상\s*운송|화물\s*운송|운수\s*창고)\s*업?$/],
  ['ict', /^(?:정보\s*통신\s*업?|정보\s*서비스\s*업?|(?:출판|방송|통신)\s*업)$/],
  ['finance', /^(?:금융|보험|금융\s*보험)\s*업?$/],
  ['farm', /^(?:농업|임업|어업|축산업?|농축산업?|농림어업|영농업?)$/],
  ['mine', /^광업$/],
  ['waste', /^폐기물처리업$/],
  ['energy', /^전기가스업$/],
  ['pro', /^(?:전문|기술|전문\s*기술|과학\s*기술|전문\s*과학\s*기술)\s*(?:서비스)?\s*업?$/],
  ['support', /^사업\s*(?:지원|시설\s*관리)\s*(?:서비스)?\s*업?$/],
  ['healthcare', /^보건복지업$/],
  ['health', /^(?:보건|보건\s*의료|의료)\s*업?$/],
  ['care', /^사회\s*복지\s*(?:서비스)?\s*업?$/],
  ['edu', /^교육\s*(?:서비스)?\s*업?$/],
  ['leisure', /^여가업$/],
  ['personal', /^(?:기타개인서비스업|개인\s*서비스\s*업?)$/],
  ['service', /^(?:기타\s*)?서비스\s*업?$/],
]
const sectionOf = (p: string): Section | null => SECTIONS.find(([, re]) => re.test(p))?.[0] ?? null

/** 쉼표 · '및' 으로 여러 낱말을 묶은 공식 업태 이름을 한 낱말로 — 나누기 전에 */
const NAMES: [RegExp, string][] = [
  [/도\s*[·ㆍ/]\s*소매/g, '도소매'],
  [/도매\s*(?:및|,|·|ㆍ|\/)\s*(?:소매|상품\s*중개)\s*업?/g, '도소매업'],
  [/(?:숙박\s*업?\s*(?:및|,|·|\/)?\s*음식점?|음식점?\s*업?\s*(?:및|,|·|\/)?\s*숙박)\s*업/g, '숙박음식점업'],
  [/사업\s*시설\s*관리\s*,?\s*(?:및\s*)?사업\s*지원\s*(?:및\s*임대\s*)?서비스\s*업?/g, '사업지원업'],
  [/예술\s*,?\s*스포츠\s*(?:및\s*)?여가\s*(?:관련)?\s*서비스\s*업?|스포츠\s*(?:및)?\s*오락\s*관련\s*서비스\s*업?/g, '여가업'],
  [/협회\s*(?:및)?\s*단체\s*,?\s*수리\s*(?:및)?\s*기타\s*개인\s*서비스\s*업?|수리\s*(?:및|,)?\s*기타\s*개인\s*서비스\s*업?/g, '기타개인서비스업'],
  [/전문\s*,?\s*과학\s*(?:및|,)?\s*기술\s*서비스\s*업?/g, '전문기술업'],
  [/보건\s*업?\s*(?:및|,)?\s*사회\s*복지\s*(?:서비스|사)?\s*업?/g, '보건복지업'],
  [/운수\s*업?\s*(?:및|,)?\s*창고\s*업?/g, '운수업'],
  [/농업\s*,?\s*임업\s*(?:및|,)?\s*어업/g, '농림어업'],
  [/수도\s*,?\s*하수\s*(?:및|,)?\s*폐기물\s*처리\s*,?\s*원료\s*재생\s*업?|하수\s*[,·]?\s*폐기물\s*처리\s*,?\s*원료\s*재생\s*(?:및\s*환경\s*복원)?\s*업?/g, '폐기물처리업'],
  [/전기\s*,?\s*가스\s*,?\s*(?:증기)?\s*(?:및)?\s*(?:공기\s*조절|수도)?\s*(?:공급)?\s*(?:사업|업)/g, '전기가스업'],
  [/금융\s*업?\s*(?:및|,)?\s*보험\s*업/g, '금융업'],
  [/부동산\s*업?\s*(?:및|,)\s*임대\s*업/g, '부동산업'],
]

/** 만드는 일 뒤에 파는 · 빌려주는 일을 이어 적은 것('가구 제조 판매 · 식품 제조, 유통') — '및' 으로 이어 한 꼴로 */
const TWO_JOBS = /(제조|제작|가공|생산|개발|시공|수리|수선|정비)\s*[·,/]?\s*(판매|유통|도매|소매|도소매|납품|임대|대여|렌탈)(?=\s*업?\s*(?:$|[·,/]))/g
/** 업태 이름 뒤에 빈칸만 두고 종목을 적은 것('제조업 자동차부품') */
const LEAD = /^((?:제조|도매|소매|도소매|건설|음식점?|숙박|운수|부동산|임대|정보통신|서비스)업)\s+(?!및(?:\s|$))(.+)$/

/** '제조(금속가공)' 은 업태와 종목으로, '일반음식점(호프)' 는 한 조각으로 · '제조 및 도매업' 처럼 업태를 이은 것은 나눈다 */
function partsOf(text: string): string[] {
  const t = NAMES.reduce(
    (x, [re, name]) => x.replace(re, name),
    text
      .replace(/（/g, '(')
      .replace(/）/g, ')')
      .replace(/s\s*\/\s*w/gi, '소프트웨어')
      .replace(/[ㆍ\u2022\u2219\u2027\u30FB\uFF65\u3001]|\.(?!\d)/g, ' · ')
      .replace(/[\n\r\t|;／]/g, ' , '),
  ).replace(TWO_JOBS, '$1 및 $2')
  const out: string[] = []
  const flat = t.replace(/([^·,/()]*)\(([^()]*)\)/g, (_, head: string, inner: string) => (sectionOf(head.trim()) ? `${head} , ${inner} , ` : `${head} ${inner} `))
  for (const raw of flat.split(/[·,/]/)) {
    let p = raw.replace(/\s+/g, ' ').trim()
    // '제 조 업' — 자간을 벌려 적은 글
    if (/^(?:[가-힣] )+[가-힣]$/.test(p)) p = p.replace(/ /g, '')
    for (let lead = LEAD.exec(p); lead; lead = LEAD.exec(p)) {
      out.push(lead[1])
      p = lead[2]
    }
    if (!p) continue
    const m = /^(\S+)\s*및\s+?(.+)$/.exec(p)
    const a = m ? sectionOf(m[1]) : null
    if (m && a && (sectionOf(m[2]) || (a !== 'build' && a !== 'ict' && a !== 'finance' && a !== 'farm' && a !== 'move') || (a === 'build' && oneKind(m[2]) === 'construction'))) out.push(m[1], m[2])
    else out.push(p)
  }
  return out
}

interface Item {
  at: number
  text: string
  kind: BizKind | null
}

/** 업태 하나 + 적힌 종목들 → 그 업태 안에서 하는 일(들). 빈 목록은 '그 업태지만 무엇인지 모른다' */
function inSection(sec: Section, items: Item[], alone: boolean): BizKind[] {
  const some = (re: { test: (p: string) => boolean }) => items.some((i) => re.test(i.text))
  const among = (...kinds: BizKind[]) => [...new Set(items.map((i) => i.kind).filter((k): k is BizKind => !!k && kinds.includes(k)))]
  const or = (found: BizKind[], ...wide: BizKind[]) => (found.length ? found : wide)
  /** 적힌 종목이 모두 어느 갈래인지 확인하지 못한 이름이면 업태로도 정하지 않는다(키즈카페 · 필라테스 · 치과기공) */
  const unsure = items.length > 0 && items.every((i) => UNSURE.test(i.text) || NOT_CAFE.test(i.text))
  switch (sec) {
    case 'make': return ['manufacturing']
    // 지어서 파는 일(신축판매 · 분양)만 적혀 있으면 건설업인지 부동산업인지 모른다
    case 'build': return some(/신축\s*판매|분양|임대|대여/) && !among('construction').length ? [] : ['construction']
    case 'trade': return some(ONLINE) ? ['online_sales'] : ['wholesale_retail']
    case 'estate': return ['real_estate']
    case 'rent': return items.length && !some(PLACE) ? ['rental'] : ['real_estate']
    case 'finance': return ['finance_insurance']
    case 'farm': return ['farming']
    case 'mine': return ['mining']
    case 'waste': return ['waste']
    case 'energy': return ['energy']
    case 'move': {
      const k = among('logistics', 'passenger', 'rental')
      return k.includes('logistics') ? ['logistics'] : or(k, 'logistics')
    }
    case 'ict': return unsure || some(/뉴스|신문|언론|비디오\s*(?:방|물\s*감상)/) ? [] : some(/암호화?\s*(?:자산|화폐)|가상\s*(?:자산|화폐)/) ? ['finance_insurance'] : ['ict']
    case 'food':
    case 'foodlodge': {
      const out: BizKind[] = []
      for (const i of items) {
        if (sec === 'foodlodge' && (i.kind === 'lodging' || i.kind === 'tour_lodging')) out.push(i.kind)
        else if (!NOT_CAFE.test(i.text) && (CAFE.test(i.text) || DRINK.test(i.text))) out.push('cafe_bar', ...(MEAL.test(i.text) ? (['restaurant'] as const) : []))
        // 커피 · 술이 아닌 종목이 하나라도 있으면 음식점이기도 하다 — 다른 업태가 같이 적혀 있거나 업태가 '숙박 및 음식점' 이면 음식 이름일 때만
        else if (i.kind === 'restaurant' || MEAL.test(i.text) || (alone && sec === 'food' && !UNSURE.test(i.text) && (i.kind === null || i.kind === 'logistics'))) out.push('restaurant')
      }
      return or([...new Set(out)], ...(sec === 'food' && !unsure ? (['restaurant'] as const) : []))
    }
    case 'lodge': return or(among('tour_lodging'), 'lodging')
    case 'pro': return or(among('licensed_pro', 'consulting', 'ict'), 'professional')
    case 'support': return or(among('rental'), 'facility')
    case 'healthcare': return among('medical', 'welfare')
    case 'health': return unsure ? [] : or(among('medical', 'welfare'), 'medical')
    case 'care': return or(among('medical', 'welfare'), 'welfare')
    // 독서실은 표준산업분류에서 여가 쪽이다
    case 'edu': return some(/독서실/) ? ['sports_arts'] : or(among('voc_school'), 'hagwon')
    // 태권도장 · 교습은 업태를 '스포츠' 로 적었어도 교육 서비스업이다
    // 자영예술가 · 오락장 · 수상오락은 같은 업태여도 빠진다 — 종목을 모르면 정하지 않는다
    case 'leisure': return or(among('game_room', 'hagwon', 'rental', 'sports_arts'), ...(items.length ? [] : (['sports_arts'] as const)))
    case 'personal': return among('personal', 'beauty', 'repair')
    case 'service': return []
  }
}
/** 종목이 물건 · 재료 이름인 업태 — '서비스업' 이 같이 적혀 있지 않으면 종목을 다른 업종으로 더하지 않는다 */
const GOODS_SIDE = new Set<Section>(['make', 'build', 'trade', 'estate', 'rent', 'finance', 'farm', 'mine', 'waste', 'energy', 'move', 'ict', 'food', 'lodge', 'foodlodge'])

/** 업종 글(업태 · 종목 · 직접 적은 업종을 이어 붙인 것도) → 적힌 차례의 업종들. 모르면 빈 목록 */
export function bizKindsOf(...texts: (string | null | undefined)[]): BizKind[] {
  const parts = partsOf(texts.filter(Boolean).join(' · '))
  const sections: { at: number; sec: Section }[] = []
  const items: Item[] = []
  parts.forEach((text, at) => {
    const sec = sectionOf(text)
    if (sec) sections.push({ at, sec })
    // '종합건설 · 전문건설' 은 업태이면서 짓는 일이라고 적은 종목이기도 하다
    if (!sec || /^(?:전문|종합)\s*건설/.test(text)) {
      const kinds = kindsOfItem(text)
      for (const kind of kinds.length ? kinds : [null]) items.push({ at, text, kind })
    }
  })
  const real = sections.filter((s) => s.sec !== 'service')
  const found: { at: number; kind: BizKind }[] = []
  const add = (at: number, kind: BizKind) => {
    if (!found.some((f) => f.kind === kind)) found.push({ at, kind })
  }
  // '건설업, 부동산업 · 주택신축판매' — 어느 쪽인지 모르는 것을 부동산업이라고 하지 않는다
  const unsure = real.some((s) => s.sec === 'build' && !inSection('build', items, false).length)
  for (const s of real) if (!(unsure && s.sec === 'estate')) for (const k of inSection(s.sec, items, real.length === 1)) add(s.at, k)
  // 업태가 '서비스업' 뿐이거나 없다 · 서비스업이 같이 적혀 있다 — 종목마다 하는 일로
  const open = !real.length || real.length < sections.length || real.every((s) => !GOODS_SIDE.has(s.sec))
  if (open)
    for (const i of items) {
      if (!i.kind) continue
      // 분명한 업태가 이미 있으면 파는 일 · 만드는 일은 그 업태가 말한다
      if (real.length && (i.kind === 'wholesale_retail' || i.kind === 'manufacturing')) continue
      // '음식점업, 서비스업 · 커피전문점' — 이미 그 업태에서 읽은 것
      add(i.at, i.kind)
    }
  return found.sort((a, b) => a.at - b.at).map((f) => f.kind)
}

/** 상시 근로자 10명까지 소상공인인 업종(제조 · 건설 · 운수 · 광업)인가 — 섞였거나 모르면 null */
const TEN = new Set<BizKind>(['manufacturing', 'construction', 'logistics', 'passenger', 'mining'])
export function tenLimitOf(...texts: (string | null | undefined)[]): boolean | null {
  const kinds = bizKindsOf(...texts)
  // '서비스업' 만 적혀 있어도 열 명 업종은 아니다
  if (!kinds.length) return /서비스/.test(texts.join(' ')) ? false : null
  const ten = kinds.filter((k) => TEN.has(k)).length
  return ten === kinds.length ? true : ten === 0 ? false : null
}
