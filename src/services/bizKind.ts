/**
 * D-1100 업종 글 → 무슨 일을 하는 회사인가 — 사업자등록증의 업태 · 종목 글을 한 곳에서 읽는다.
 *
 * 업종을 읽는 곳마다 낱말 목록이 따로여서 같은 회사를 다르게 봤다 — 카페 · 호프를 '음식점업' 으로 읽어 창업감면 대상이라 했고,
 * 건설 · 물류 · 미용 · 청소 · 헬스장은 법에 대상 업종으로 적혀 있는데도 모두 '업종 확인 필요' 였다.
 *  - 업태(제조업 · 건설업 · 도매 및 소매업 …)가 분명하면 그것이 먼저다 — '도매업 · 소프트웨어' 는 소프트웨어 회사가 아니라 도매다. 종목은 그 안에서만 가른다.
 *  - 업태가 '서비스업' 처럼 넓거나 없으면 종목 낱말로 찾는다. 모르면 빈 목록 — 짐작하지 않는다.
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

const ONLINE = /전자\s*상거래|SNS\s*마켓|통신\s*판매|온라인\s*(?:쇼핑|판매|몰)|인터넷\s*(?:쇼핑|판매)|쇼핑몰|스마트\s*스토어|오픈\s*마켓|구매\s*대행/
const CAFE = /커피\s*(?:전문|숍|샵)|카페|다방|찻집|음료점|호프|주점|이자카야|포차|맥주|와인\s*바|칵테일/
const NOT_CAFE = /(?:키즈|스터디|만화|보드게임|룸|코인|애견|펫)\s*카페/g
const LICENSED = /변호사|법률\s*사무소|특허\s*(?:법률)?\s*(?:사무소|법인)|법무\s*법인|세무\s*(?:법인|회계)|회계\s*법인|변리사|법무사|회계사|세무사|행정사|건축사|건축\s*설계|수의|동물\s*병원/
const PROPERTY = /부동산|(?:건물|상가|주택|토지|사무실|오피스텔?|점포|공장|빌딩)\s*임대|공유\s*오피스|분양|공인\s*중개/
/** 이름만으로는 어느 갈래인지 공식 분류에서 확인하지 못한 것 — 짐작하지 않고 비워 둔다(업태가 분명하면 업태로 읽는다) */
const UNSURE = /필라테스|요가|(?:애견|애완|반려|펫)[^·,/]*미용|(?:애견|펫|키즈|스터디|만화|보드게임|룸)\s*카페|주택\s*신축\s*판매|^\s*스포츠\s*(?:서비스)?\s*$/
/** 음식점업인 것이 분명한 음식 — 커피 · 술과 같이 적혀 있으면 둘 다 읽는다(무엇이 주된 일인지 사람이 고른다) */
const MEAL = /한식|중식|일식|양식|분식|치킨|제과|제빵|베이커리|피자|햄버거|고기|식당|국밥|족발|돈까스|도시락|급식|뷔페/

/** 업태가 '서비스업' 이거나 없을 때 종목 낱말로 — 위에서부터 먼저 맞는 것 */
const DETAIL: [BizKind, RegExp][] = [
  ['real_estate', PROPERTY],
  ['finance_insurance', /보험|대부업?|암호화?\s*(?:자산|화폐)|가상\s*(?:자산|화폐)|투자\s*자문|금융|신탁|여신|환전/],
  ['licensed_pro', LICENSED],
  ['medical', /병원|의원|(?:내|외|안|치|소아|이비인후|산부인|비뇨(?:기|의학)?|정신(?:건강의학)?|피부|재활의학|마취통증의학|영상의학)과(?![가-힣])|한의원|치과|약국|의료업|산후\s*조리/],
  ['welfare', /요양|재가|주야간\s*보호|데이\s*케어|복지|어린이집|보육|장애인\s*활동|노인\s*보호/],
  ['voc_school', /직업\s*(?:훈련|능력|교육|전문)|(?:컴퓨터|미용|요리|조리|간호|코딩|디자인|용접|자동차|제과|기술|뷰티|네일)\s*학원/],
  ['hagwon', /학원|교습|과외|교육|유치원|태권도|합기도|유도관|유도장|검도|무술|무도장|주짓수|도장\s*운영/],
  ['game_room', /pc\s*방|피시방|피씨방|노래\s*(?:방|연습|주점)|오락|게임\s*(?:장|방|제공)|낚시|사행|복권|카지노/i],
  ['ict', /소프트\s*웨어|프로그래밍|프로그램\s*(?:개발|공급)|앱\s*(?:개발|서비스)|어플|애플리케이션|플랫폼|웹\s*(?:개발|호스팅|사이트|디자인)|홈페이지|호스팅|데이터\s*(?:베이스|처리|분석)|정보\s*(?:통신|제공|처리|서비스)|시스템\s*(?:통합|개발|구축)|게임|인공지능|클라우드|영상|콘텐츠|컨텐츠|유튜브|미디어|방송|출판|웹툰|전산|(?:^|[^a-z])(?:it|ai|saas)(?![a-z])/i],
  ['personal', /세탁|예식|결혼식|웨딩홀|장례|장묘|상조|목욕|사우나|찜질|마사지|안마|(?:애견|애완|반려|펫)[^·,/]*(?:호텔|돌봄|위탁|보호)|결혼\s*(?:중개|상담)|점술/],
  ['beauty', /미용|헤어|네일|피부|이용원|이발|왁싱|속눈썹|두피|메이크업/],
  ['sports_arts', /헬스|체력\s*단련|피트니스|골프|당구|볼링|독서실|수영장|스포츠|체육|클라이밍|공연|전시\s*기획|연극|예술|박물관|테마\s*파크/],
  ['logistics', /화물|용달|택배|퀵\s*서비스|배달|배송|물류|창고|보관업|하역|포장\s*(?:대행|업|및)|운송\s*주선|이사/],
  ['passenger', /택시|버스|여객|대리\s*운전/],
  ['construction', /인테리어(?!\s*(?:디자인|소품|자재|필름\s*판매|용품|가구))|시공|공사|건설(?!\s*(?:기계|장비|자재))|토목|방수|도장|철거/],
  ['waste', /폐기물|재활용|고물|고철|수처리|정화조|하수/],
  ['rental', /임대|대여|렌탈|렌트/],
  ['facility', /청소|방역|소독|시설\s*관리|건물\s*관리|경비|보안|인력|파견|도급|아웃\s*소싱|고용\s*알선|직업\s*소개|여행사|여행\s*(?:업|알선|대행)|콜\s*센터|텔레마케팅|행사\s*(?:대행|기획)|이벤트|조경|사무\s*(?:지원|대행)/],
  ['repair', /(?:가전|휴대폰|핸드폰|컴퓨터|시계|가구|신발|의류|가방|악기|생활용품)[^·,]{0,6}수리|(?:자동차|차량|오토바이|이륜차)\s*(?:[가-힣]{1,4}\s*)?(?:정비|수리)|공업사|카센터|세차|정비(?:업|소|공장)/],
  ['cafe_bar', CAFE],
  ['restaurant', /음식|식당|요식|외식|한식|중식|일식|양식|분식|치킨|제과|베이커리|급식|도시락|피자|고기집|구내식당|케이터링|출장\s*뷔페/],
  ['tour_lodging', /관광\s*(?:호텔|숙박)|호텔|리조트|콘도/],
  ['lodging', /숙박|모텔|펜션|민박|게스트\s*하우스|여관|고시원/],
  ['online_sales', ONLINE],
  ['wholesale_retail', /도매|소매|도소매|유통|판매|무역|상사|납품|편의점|슈퍼|마트/],
  ['consulting', /컨설팅|경영\s*(?:자문|상담|지도)|광고|마케팅|홍보|디자인|연구|엔지니어링|설계|번역|통역|사진|촬영|시험|검사|분석|측량|리서치|시장\s*조사|기술\s*(?:자문|용역)|감리/],
  ['energy', /발전(?:업|소|사업)?(?=$|[\s·,)])|태양광/],
  ['farming', /농업|재배|축산|양돈|양계|한우|낙농|어업|양식업|임업|영농|버섯|화훼/],
  ['mining', /광업|채굴|채석/],
  ['manufacturing', /제조|생산|가공|공장|인쇄|금형|사출|주조|도금|(?:산업용\s*)?(?:기계|설비)\s*(?:및\s*장비\s*)?수리/],
]

/** 끝이 '업' 이거나 낱말로 떨어진 업태 — '제조' · '제조업' 은 되고 '제조사 납품' 은 아니다 */
const word = (w: string) => new RegExp(`(?:^|[\\s·,/(]|및)(?:[가-힣]{0,6})(?:${w})(?:업|$|(?=[\\s·,/)]))`)
const has = (t: string, re: RegExp) => re.test(t)

/** 업태가 분명한 것 — 종목은 그 안에서만 가른다 */
const SECTIONS: [RegExp, (t: string) => BizKind | null][] = [
  [word('제조'), () => 'manufacturing'],
  [/건설업|(?:^|[\s·,/])건설(?=$|[\s·,/])|전문\s*건설|종합\s*건설|[가-힣]*공사업/, (t) => (has(t, /신축\s*판매|분양/) ? null : 'construction')],
  [/도매|소매|도소매|상품\s*중개/, (t) => (has(t, ONLINE) ? 'online_sales' : 'wholesale_retail')],
  [/광업/, () => 'mining'],
  [/운수(?:업|[\s·,/]|$)|창고업|운송업/, (t) => (has(t, /택시|버스|여객|대리\s*운전/) ? (has(t, /화물|용달|택배|물류|창고/) ? 'logistics' : 'passenger') : 'logistics')],
  [/정보\s*통신업|정보\s*서비스업|(?:출판|방송|통신)업/, (t) => (has(t, /뉴스|신문|언론|비디오방/) ? null : has(t, /암호화?\s*(?:자산|화폐)|가상\s*(?:자산|화폐)/) ? 'finance_insurance' : 'ict')],
  [/금융|보험업/, () => 'finance_insurance'],
  [/부동산/, () => 'real_estate'],
  [/농업(?!용)|임업|어업|축산업/, () => 'farming'],
  [/하수|폐기물|원료\s*재생/, () => 'waste'],
  [/전기\s*,?\s*가스|공기\s*조절\s*공급|발전업/, () => 'energy'],
]

/** 업태가 여러 갈래를 묶은 것 — 종목으로 가르고, 못 가르면 그 갈래의 넓은 이름 */
const BROAD: [RegExp, BizKind[], BizKind | null][] = [
  [/음식/, ['cafe_bar', 'lodging', 'tour_lodging'], 'restaurant'],
  [/숙박/, ['tour_lodging'], 'lodging'],
  [/전문기술|전문[^가-힣]{0,2}\s*(?:,?\s*과학|서비스)|과학[^가-힣]{0,2}\s*(?:및)?\s*기술|기술\s*서비스/, ['licensed_pro', 'consulting', 'ict'], 'professional'],
  [/사업\s*시설|사업\s*지원/, ['rental'], 'facility'],
  [/보건|사회\s*복지/, ['medical', 'welfare'], null],
  [/교육\s*서비스/, ['voc_school'], 'hagwon'],
  // 태권도장 · 교습은 업태를 '스포츠' 로 적었어도 교육 서비스업이다
  [/예술|여가|오락\s*관련/, ['game_room', 'hagwon'], 'sports_arts'],
  [/수리\s*(?:및|,)\s*기타|기타\s*개인\s*서비스/, ['personal', 'beauty', 'repair'], null],
]

/** 업태 이름은 여러 낱말을 묶은 것이다 — 그 안의 '숙박 · 임대 · 스포츠 · 수리' 를 하는 일로 읽지 않게 한 낱말로 */
const SECTION_NAMES: [RegExp, string][] = [
  [/숙박\s*(?:및|,|·|\/)\s*음식점?업?/g, '음식점업'],
  [/사업\s*시설\s*관리\s*,?\s*(?:및\s*)?사업\s*지원\s*(?:및\s*임대\s*)?서비스업?/g, '사업시설관리업'],
  [/예술\s*,?\s*스포츠\s*(?:및\s*)?여가\s*(?:관련)?\s*서비스업?/g, '여가업'],
  [/스포츠\s*(?:및)?\s*오락\s*관련\s*서비스업?/g, '여가업'],
  [/협회\s*(?:및)?\s*단체\s*,?\s*수리\s*(?:및)?\s*기타\s*개인\s*서비스업?|수리\s*(?:및|,)?\s*기타\s*개인\s*서비스업?/g, '기타개인서비스업'],
  [/전문\s*,?\s*과학\s*(?:및)?\s*기술\s*서비스업?/g, '전문기술서비스업'],
]
const cleaned = (text: string) => SECTION_NAMES.reduce((t, [re, name]) => t.replace(re, name), String(text ?? '')).replace(/[／|;\n\r\t]/g, ' , ').replace(/\s+/g, ' ').trim()

/** 업종 글(업태 · 종목 · 직접 적은 업종을 이어 붙인 것도) → 적힌 차례의 업종들. 모르면 빈 목록 */
export function bizKindsOf(...texts: (string | null | undefined)[]): BizKind[] {
  const t = cleaned(texts.filter(Boolean).join(' · '))
  if (!t) return []
  const found: { at: number; kind: BizKind }[] = []
  const add = (at: number, kind: BizKind | null) => {
    if (kind && !found.some((f) => f.kind === kind)) found.push({ at, kind })
  }
  let sure = false
  for (const [re, kind] of SECTIONS) {
    const m = re.exec(t)
    if (!m) continue
    sure = true
    add(m.index, kind(t))
  }
  const detail = (only?: BizKind[]): { at: number; kind: BizKind } | null => {
    const s = t.replace(NOT_CAFE, (w) => w.replace('카페', '업소'))
    for (const [kind, re] of DETAIL) {
      if (only && !only.includes(kind)) continue
      const m = re.exec(kind === 'cafe_bar' ? s : t)
      if (m) return { at: m.index, kind }
    }
    return null
  }
  for (const [re, kinds, wide] of BROAD) {
    const m = re.exec(t)
    if (!m) continue
    // '숙박 및 음식점업 · 치킨' — 음식이 맞았으면 숙박은 건너뛴다
    if (re.source === '숙박' && /음식/.test(t)) continue
    sure = true
    // 업태가 음식이면 종목의 '커피' · '음료' 한 낱말도 커피전문점으로
    const hit = detail(kinds) ?? (wide === 'restaurant' && /커피|음료/.test(t) ? { at: m.index, kind: 'cafe_bar' as const } : null)
    // '교육서비스업 · 독서실' — 독서실은 표준산업분류에서 여가 쪽이다
    if (wide === 'hagwon' && /독서실/.test(t)) add(m.index, 'sports_arts')
    // 모르는 이름이 섞여 있고 그 갈래의 넓은 이름도 없으면 비워 둔다('개인 서비스업 · 애견미용')
    else if (wide || !UNSURE.test(t)) add(m.index, hit?.kind ?? wide)
    // '음식점업 · 치킨, 호프' — 음식과 술 · 커피가 같이 적혀 있으면 둘 다
    if (hit?.kind === 'cafe_bar' && MEAL.test(t)) add(m.index + 1, 'restaurant')
  }
  // 업태가 '서비스업' 뿐이거나 없다 — 종목마다 낱말로(쉼표로 나눈 것마다 하나)
  if (!sure || /(?:^|[\s·,/])서비스(?:업)?(?=$|[\s·,/])/.test(t)) {
    const parts = t.split(/[·,/]/)
    let at = 0
    for (const raw of parts) {
      const p = raw.trim()
      if (p && !/^서비스(?:업)?$/.test(p) && !UNSURE.test(p)) {
        const s = p.replace(NOT_CAFE, (w) => w.replace('카페', '업소'))
        const hit = DETAIL.find(([kind, re]) => re.test(kind === 'cafe_bar' ? s : p))
        // 분명한 업태가 이미 있으면 그 업태의 물건 이름을 다른 업종으로 읽지 않는다 — '서비스업' 이 같이 적힌 만드는 일 밖의 것만
        if (hit && !(sure && SECTIONS.some(([re]) => re.test(p))) && !(sure && hit[0] === 'wholesale_retail')) add(at, hit[0])
      }
      at += raw.length + 1
    }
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
