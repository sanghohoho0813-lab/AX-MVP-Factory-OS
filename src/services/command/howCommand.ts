/**
 * D-822 '하는 법' 을 묻는 말 — "업체 등록은 어떻게 해" · "서류는 어떻게 받아" · "휴대폰에서도 돼?"
 *
 * 처음 쓰는 사람이 가장 먼저 묻는 말인데, 길잡이가 받지 않아 이 프로그램을 모르는 AI 로 넘어갔다(일반론이 돌아왔다).
 * 답은 이미 써 둔 기능 안내 글(D-569 functionGuide — 무엇 · 왜 · 쓰면)을 그대로 한 장으로 — 새 글을 짓지 않는다(D-790 과 같은 원칙).
 * 여기에는 '어떤 말이 어떤 기능인가' 만 적는다(말 → 안내 열쇠 · 열 화면 · 말로 하는 길).
 *
 *  - 구독 고객에게도 열려 있는 기능만 둔다(닫힌 화면을 권하지 않는다).
 *  - 길잡이 맨 끝에서만 본다 — 시킨 말('새 업체 ○○ 등록해 줘' · '○○ 서류 올리기 링크 줘')은 예전 길 그대로.
 *  - 제도 · 모듈을 묻는 말('정책자금 서류는 어떻게 받아')은 받지 않는다(그 물음은 AI · 모듈이 답한다).
 * 규칙이다 — AI 가 아니다.
 */

export interface HowAsk {
  /** 기능 안내 열쇠(fn-…) */
  key: string
  /** [○○ 열기] 로 갈 화면 */
  path: string
  heard: string
  /** 말로 하는 길(누르면 질문칸에 들어간다) */
  says?: string[]
  /** 메뉴 안내 글을 쓰는 갈래의 화면 이름('설정' · '마케팅') — 기능 안내 글이면 그 글의 이름을 쓴다 */
  label?: string
}

/** 하는 법 · 되는지를 묻는 꼬리 */
const HOW = /(어떻게|어떡해|어떡하|하는\s*법|는\s*법|방법|하려면|려면|할\s*수\s*있|쓸\s*수\s*있|[릴을]\s*수\s*있|어디서|어디에서|어디에|어디다|어디\s*있|되나|돼\s*\??$|되는\s*거|가능해|가능한가)/

/** 제도 · 전문 모듈 이야기 — 이 한 장으로 답하지 않는다 */
const MODULE_TALK = /(정책\s*자금|지원금|지원\s*사업|보조금|대출|보증|연구소|인증|벤처|세금(?!\s*계산서)|세무|법인세|부가세|절세|감면|특허|공고)/

/** 여러 업체를 한 번에 등록 — 엑셀 목록 붙여넣기 창(D-582). 시킨 말 · 묻는 말 모두 그 창을 연다 */
export function bulkAsk(text: string): boolean {
  const t = String(text ?? '')
  if (t.length > 40) return false
  if (!/(업체|고객|거래처|회사|명단|목록|리스트|엑셀)/.test(t)) return false
  return /(한꺼번에|한\s*번에|여러\s*(?:곳|개|업체|명|군데|회사)|엑셀|목록|명단|리스트).{0,14}(등록|올리|올려|넣|추가|가져오|불러오|붙여)/.test(t) && !/(받|내려|뽑|저장|내보|백업)/.test(t)
}

interface Topic {
  key: string
  path: string
  heard: string
  re: RegExp
  says?: string[]
  /** 메뉴 안내 글을 쓰는 갈래의 화면 이름 */
  label?: string
  /** 묻는 꼬리가 없어도 받는 말(되는지를 묻는 말 자체가 물음) */
  bare?: boolean
  /** 이 말이 있으면 받지 않는다(구체적인 일 하나를 말한 것 — 하는 법을 물은 것이 아니다) */
  not?: RegExp
  /** D-843 넓힌 갈래 — 해도 되냐('바꿔도 돼') · 하면 어떻게 되냐('접으면 어떻게 돼')는 하는 법이 아니다(D-807 · D-835 — 대화로) */
  strict?: boolean
  /** 어디서 하는지를 물을 때만 — '글 어떻게 써' 는 짓는 법을 묻는 말이라 받지 않는다(D-822 · D-816) */
  where?: boolean
}

/** 해도 되냐 · 하면 어떻게 되냐 — 하는 법을 묻는 말이 아니다 */
const PERMIT = /\S도\s*(?:돼|되나|되니|될까|되는\s*(?:거|건)|괜찮)|면\s*어떻게\s*(?:돼|되)/
/** 어디서 하는지를 묻는 말 */
const WHERE = /어디|어느\s*(?:화면|메뉴|곳)/
/** 금액 · 날짜를 말했으면 구체적인 일 하나다 */
const ONE_THING = /\d|[일이삼사오육칠팔구십백천만]+\s*(?:원|만\s*원)/

const TOPICS: readonly Topic[] = [
  { key: 'fn-home-howto', path: '/guide', heard: '휴대폰에서 쓰는 법', re: /(휴대폰|핸드폰|스마트폰|모바일|아이폰|갤럭시|폰|앱|어플).{0,12}(돼|되나|되는|쓸\s*수|써도|쓰려면|쓰는\s*법|어떻게\s*(?:써|쓰|사용)|있어|있나|설치|깔|넣|가능)|홈\s*화면에?\s*(?:어떻게\s*)?(?:추가|넣|깔|설치|바로\s*가기)/, bare: true },
  // D-824 업체 이름 없이 시킨 말 — 무엇을 누르면 되는지 · 말로는 어떻게 하는지 한 장으로
  { key: 'fn-docs-uplink', path: '/ops/clients', heard: '서류 올리기 링크 만드는 법', re: /(?:올리기|업로드|제출)\s*(?:링크|주소).{0,8}(?:만들|줘|주세요|보내|복사|어디|어떻게)/, says: ['○○ 서류 올리기 링크 줘'], bare: true },
  { key: 'fn-mk-bio', path: '/marketing/basics', heard: '프로필 소개 글 만드는 법', re: /(?:프로필|내\s*소개|자기\s*소개|채널\s*소개)\s*(?:글|문구)?.{0,6}(?:써|쓰|만들|작성|짜)/, bare: true },
  { key: 'fn-mk-case', path: '/marketing/threads', heard: '고객 사례로 글 쓰는 법', re: /(?:고객|업체|거래처)\s*사례.{0,10}(?:글|써|쓰|올리|넣|만들)/, bare: true },
  // D-843 처음 쓰는 사람이 묻는 '어떻게 해 · 어디서 해' 넓히기 — 있는 안내 글에 잇기만 한다(새 글을 짓지 않는다 · 구독 고객에게도 열린 기능만)
  { key: 'fn-sales-tab-board', path: '/sales/board', heard: '영업 단계 옮기는 법', re: /(영업\s*단계|단계|보드\s*칸).{0,8}(바꾸|바꿔|바꿀|옮기|옮겨|옮길|넘기|이동)|계약\s*(?:하면|되면|했으면|따면|성사되면)/, says: ['○○ 2차 미팅으로 옮겨 줘', '○○ 계약했어'], strict: true },
  { key: 'fn-client-docs', path: '/ops/clients', heard: '서류 보는 곳 · 원본 내려받기', re: /서류(?:함)?(?:은|는|를|을)?\s*.{0,6}(어디서\s*(?:봐|보|확인|찾)|어디\s*있|보려면|확인하려면|찾으려면)|서류.{0,10}(내려받|다운|원본)/, says: ['○○ 서류 뭐 남았어'], strict: true },
  { key: 'fn-client-overview', path: '/ops/clients', heard: '업체 정보 고치는 법', re: /(업체|고객|거래처|회사)\s*(?:의\s*)?(?:정보|이름|전화(?:번호)?|주소|연락처|대표|담당자?)?(?:은|는|을|를)?\s*.{0,4}(고치|고쳐|고칠|바꾸|바꿔|바꿀|수정|변경)/, says: ['○○ 전화번호 010-1234-5678로 바꿔 줘', '○○ 업종 식품 제조로 바꿔 줘'], strict: true },
  { key: 'fn-sales-look', path: '/sales/board?look=1', heard: '영업 돌아보는 법', re: /(?:영업|계약)\s*(?:돌아보|되돌아보)|(?:이탈|보류|안\s*된|놓친)\s*(?:한\s*)?(?:까닭|이유).{0,8}(?:적|남기|모아|보)/, says: ['영업 돌아보기', '왜 계약이 안 됐지'] },
  { key: 'fn-sales-add', path: '/sales/board', heard: '잠재고객 등록하는 법', re: /(잠재\s*고객|가망\s*고객|영업\s*(?:대상|건)).{0,10}(등록|추가|넣|적)/ },
  // D-1018 같은 업체가 두 번 들어왔다는 말 · 합치는 법 — 어디서 어떻게 모으는지(저절로 모으지 않는다)
  { key: 'fn-gather', path: '/ops/clients', heard: '같은 업체 하나로 모으는 법', re: /(업체|고객|거래처|회사|기록|명단).{0,12}(합치|합쳐|합칠|통합|병합|중복|(?:두|2)\s*(?:번|개|곳)(?:로|이|으로|가)?\s*(?:들어|등록|있|됐|떠|나와|생겼))|중복\s*(?:된|등록)?.{0,4}(업체|고객)/, bare: true, not: /(할\s*일|일정|서류|매출|비용|금액|돈)/ },
  { key: 'fn-monthly', path: '/ops/clients', heard: '매달 · 해마다 받는 돈 적는 법', re: /((매달|매월|다달이|달마다|해마다|매년|분기마다|석\s*달마다|반년마다)\s*(받는|들어오는)\s*(돈|금액)?|월?\s*(자문료|고문료|기장료|(?:세무\s*)?조정료))(?:은|는|을|를)?.{0,8}(적|넣|등록|기록|관리|추가)/, says: ['○○ 자문료 매달 25일 30만 원 받기로 했어'], strict: true, not: /(얼마|누가|언제|받았|\d)/ },
  { key: 'fn-progress-news', path: '/ops/clients', heard: '진행 상황 알리는 법', re: /(?:진행\s*상황|어디까지\s*(?:됐|했|왔)\S*).{0,16}(?:알리|알려|보내|보고|공유)/, says: ['○○ 진행 상황 알릴 글 써 줘'], strict: true },
  { key: 'fn-month-news', path: '/ops/clients', heard: '이번 달 한 일 알리는 법', re: /((?:^|\s)한\s*일(?!정|자|기|본|괄)|월간\s*(?:보고|안내)|업무\s*보고).{0,10}(?:고객|대표님|업체).{0,10}(알리|알려|보내|보고)|(?:고객|대표님|업체).{0,12}(?:\s한\s*일(?!정|자|기|본|괄)|월간\s*(?:보고|안내)|업무\s*보고).{0,8}(알리|알려|보내|보고)/, strict: true },
  { key: 'fn-tax-pack', path: '/money?tax=1', heard: '세무사에게 자료 보내는 법', re: /(?:세무사|회계사|부가세|종합\s*소득세|종소세|세무).{0,8}(?:자료|엑셀|파일)/, strict: true, not: /얼마|언제|과세|면세|간이|계산/ },
  { key: 'fn-year-news', path: '/?greet=law', heard: '올해 달라진 것을 고객에게 알리는 법', re: /(?:달라진|바뀐|새)\s*(?:제도|기준|법|것|거).{0,14}(?:고객|거래처|안내|알리|알려)/, strict: true },
  { key: 'fn-year-docs', path: '/?greet=docs', heard: '지난해 서류를 고객에게 부탁하는 법', re: /(?:지난해|작년|새해|연말)\s*(?:것\s*)?(?:서류|자료|결산|재무제표|명부).{0,14}(?:부탁|요청|받으려면|받는|달라)/, strict: true },
  { key: 'fn-fin-compare', path: '/ops/clients', heard: '지난해와 결산을 견주는 법', re: /(?:결산|재무\s*제표).{0,10}(?:비교|견주|견줘)/ },
  { key: 'fn-renew-offer', path: '/ops/clients', heard: '재계약 제안서 만드는 법', re: /재계약.{0,10}(?:제안|견적|금액|비용|준비)/ },
  { key: 'fn-agm', path: '/?greet=agm', heard: '주주총회 준비를 알리는 법', re: /(?:주주\s*총회|주총).{0,14}(?:안내|챙기|챙겨|알리|알려|준비)/, strict: true },
  { key: 'fn-keep-rights', path: '/ops/clients', heard: '인증 · 특허를 끊기지 않게 챙기는 법', re: /(?:인증|확인서|특허|연차료).{0,12}(?:갱신|끊기|이어|연장|만료).{0,10}(?:챙기|챙겨|관리|알리|알려)/, strict: true },
  { key: 'fn-go-out', path: '/', heard: '가는 김에 들를 고객을 찾는 법', re: /(?:근처|가까운|같은\s*(?:동네|지역)).{0,8}(?:고객|업체|거래처).{0,8}(?:찾|보)|가는\s*김에.{0,10}(?:찾|보)/, says: ['청주 가는 김에 들를 곳 있어'], strict: true },
  { key: 'fn-ask-facts', path: '/ops/clients', heard: '모르는 회사 정보를 고객에게 여쭙는 법', re: /(?:회사\s*정보|기본\s*정보|빈\s*칸).{0,10}(?:여쭤|여쭙|여쭈|물어|묻|부탁)/, says: ['○○ 회사 정보 여쭤볼 글 줘'] },
  { key: 'fn-handed', path: '/ops/clients', heard: '전문가에게 넘긴 일을 챙기는 법', re: /(?:세무사|노무사|변리사|법무사|변호사|전문가).{0,10}(?:맡기|맡긴|넘기|넘긴|부탁).{0,10}(?:관리|챙기|챙겨|적어|기록)/, says: ['세무사한테 넘긴 일 뭐 있어'], strict: true },
  { key: 'fn-filing-check', path: '/?greet=tax', heard: '세금 신고 전에 세무사께 확인 부탁하는 법', re: /(?:세금|법인세|종합\s*소득세|종소세)\s*신고\s*(?:하기\s*)?전.{0,16}(?:확인|챙기|챙겨|전하|알리)/, strict: true },
  { key: 'fn-greet', path: '/?greet=1', heard: '새해 · 명절 인사 보내는 법', re: /(?:새해|신년|연말|설날?|구정|추석|명절)\s*(?:안부\s*)?인사/, strict: true },
  { key: 'fn-review', path: '/ops/clients', heard: '고객 후기 받는 법', re: /(?:고객|대표님|거래처)\s*후기|후기.{0,8}(?:부탁|요청|받으려면|받는|받고\s*싶)/, says: ['○○ 후기 부탁 글 써 줘', '○○ 후기 받았어'], not: /체험단|블로그|광고|규정|법/ },
  { key: 'fn-refer', path: '/ops/clients', heard: '소개 부탁하는 법', re: /(?<!회사\s?)(?<!자기\s?)소개.{0,10}(부탁|요청|받으려면|받는|받고\s*싶|늘리|시켜\s*달라)/, says: ['○○ 소개 부탁 글 써 줘'] },
  { key: 'fn-bank', path: '/money?bank=1', heard: '통장 내역으로 입금 확인하는 법', re: /(통장|은행|입출금|거래)\s*(?:거래\s*)?(?:내역|파일|엑셀|기록).{0,14}(넣|올리|올려|적|정리|맞추|맞춰|확인|붙여|등록|가져오|불러오|대조)/, strict: true },
  { key: 'fn-invoice', path: '/money?invoice=1', heard: '세금계산서 챙기는 법', re: /세금\s*계산서.{0,12}(챙기|챙겨|관리|발행|끊|기록|적)/, says: ['세금계산서 발행할 거 있어'], strict: true, not: /잘못|수정|취소|늦|안\s*(?:하|해|끊)|과세|면세|간이|개인|비용|매출|매입|못\s*받|받아도|받으면|대행|얼마|언제/ },
  { key: 'fn-me', path: '/me?open=company&at=bank', heard: '내 계좌 적는 법', re: /(?:^|\s)(?:내\s*|제\s*|우리\s*|입금\s*|받을\s*|입금\s*받을\s*)?계좌(?:\s*번호)?(?:는|를|을|은)?\s.{0,10}(적|넣|등록|바꾸|바꿔|수정|저장)/ },
  { key: 'fn-receive', path: '/money?receive=1', heard: '입금 한 번에 확인하는 법', re: /(입금|수금|받을\s*돈).{0,8}(한\s*번에|한꺼번에|몰아서|여러\s*(?:업체|곳)).{0,10}(적|넣|확인|처리|기록)|(한\s*번에|한꺼번에|몰아서)\s*(입금|수금).{0,6}(적|넣|확인|처리|기록)/, strict: true },
  { key: 'fn-journal-review', path: '/journal/week', heard: '한 주를 돌아보는 법', re: /(?:한\s*주|일주일|이번\s*주|지난\s*주|주간)\s*(?:을|를)?\s*(?:돌아보|돌아볼|회고|점검)/, says: ['다음 약속 안 잡은 업체 어디야'], strict: true },
  { key: 'fn-receipt', path: '/money?receipt=1', heard: '영수증으로 비용 적는 법', re: /영수증.{0,12}(적|넣|올리|올려|찍|등록|정리|입력|읽|스캔)/, says: ['영수증 찍어서 비용으로 적을래'], strict: true, not: /보관|몇\s*년|발행|발급|끊|세금\s*계산서|얼마/ },
  { key: 'fn-card', path: '/sales/board?card=1', heard: '명함으로 등록하는 법', re: /명함.{0,10}(등록|추가|저장|입력|넣|찍|읽|스캔)/, says: ['오늘 받은 명함 등록해 줘'], strict: true },
  { key: 'fn-clients-add', path: '/ops/clients?new=1', heard: '업체 등록하는 법', re: /(업체|고객|거래처|회사).{0,8}(등록|추가)/, says: ['새 업체 ○○ 등록해 줘'] },
  // D-1083 다른 회사 서류가 섞였다는 말 · 옮기는 법
  { key: 'fn-doc-transfer', path: '/ops/clients', heard: '잘못 온 서류 옮기는 법', re: /(?:잘못|다른\s*(?:업체|회사|고객)\s*(?:것|거|꺼)?)\s*(?:올린|올렸|넣은|넣었|보낸|온|받은)\s*(?:서류|파일|자료)|(?:서류|파일)(?:를|을)?.{0,10}(?:다른|딴|맞는)\s*(?:업체|회사|고객).{0,8}(?:옮기|옮겨|옮길|이동)|(?:서류|파일).{0,10}잘못\s*(?:올리|올렸|넣|보냈|왔)|(?:다른|딴)\s*(?:업체|회사|고객)\s*(?:서류|파일).{0,4}(?:올렸|넣었|들어|왔|섞)/, strict: true },
  { key: 'fn-docs-request', path: '/ops/clients', heard: '서류 요청하는 법', re: /서류.{0,12}(요청|부탁|달라)/, says: ['○○ 서류 요청해 줘'] },
  { key: 'fn-docs-uplink', path: '/ops/clients', heard: '고객에게 서류 받는 법', re: /서류.{0,12}(받|모으|걷)/, says: ['○○ 서류 올리기 링크 줘'] },
  { key: 'fn-docs-upload', path: '/ops/clients', heard: '서류 올리는 법', re: /서류.{0,12}(올리|올려|올릴|넣|등록|저장|찍어)/ },
  { key: 'fn-mk-intake', path: '/marketing/basics', heard: '상담 신청 받는 법', re: /(상담\s*신청|문의).{0,12}(받|링크|주소|만들)/, says: ['상담 신청 링크 줘'] },
  { key: 'fn-calendar-add', path: '/ops/calendar', heard: '반복 일정 · 매일 하는 일 넣는 법', re: /(반복|매주|매달|매일|매월|정기(?:적)?)\s*(?:하는\s*)?(?:일정|할\s*일|일|약속|업무).{0,10}(만들|넣|등록|적|추가|잡|설정)/, says: ['매일 아침 9시 블로그 올리기 고정해 줘', '매일 하는 일 뭐야'], strict: true },
  { key: 'fn-today-tidy', path: '/', heard: '밀린 할 일 정리하는 법', re: /(밀린|묵은|오래된|쌓인)\s*(?:할\s*)?(?:일|거|것|일정|업무).{0,8}(정리|치우|없애|비우)/, says: ['밀린 일 정리해 줘'], strict: true },
  { key: 'fn-today-capture', path: '/', heard: '할 일 미루는 법', re: /(할\s*일|일정|약속|미팅).{0,6}(미루|미뤄|미룰|옮기|옮겨|옮길|연기)/, says: ['잔금 청구 내일로 미뤄 줘', '오늘 할 일 다 내일로 미뤄 줘'], strict: true },
  { key: 'fn-today-wrap', path: '/', heard: '끝낸 일 보는 법', re: /(끝낸|끝난|완료한|완료된|다\s*한|처리한)\s*(?:할\s*)?(?:일|것|일정|업무)/, says: ['끝난 일 보여 줘', '오늘 뭐 했지'], strict: true },
  { key: 'fn-appt-result', path: '/', heard: '약속 결과 남기는 법', re: /(약속|미팅|방문|상담|통화)\s*(?:을|를|이|가)?\s*(?:한\s*)?(?:결과|끝나고|끝난\s*(?:뒤|다음|거)|다녀온|다녀와서|하고\s*나서|취소).{0,12}(적|남기|남겨|기록|넣|어디|어떻게)/, says: ['○○ 방문 다녀왔어', '○○ 미팅 목요일로 미뤄졌어'], strict: true },
  { key: 'fn-today-capture', path: '/', heard: '할 일 · 약속 적는 법', re: /(할\s*일|일정|약속|미팅).{0,10}(적|넣|추가|등록|잡|기록)/, not: /(오늘|내일|모레|글피|다음\s*주|이번\s*주|\d+\s*(?:시|일|월)|요일|오전|오후)/, says: ['내일 오후 3시 ○○ 미팅 일정에 넣어 줘'] },
  { key: 'fn-client-fees', path: '/ops/clients', heard: '받을 돈 적는 법', re: /(받을\s*돈|수금|입금|미수금|계약금|잔금).{0,10}(적|넣|기록|관리|등록|확인)/, says: ['○○ 잔금 받았어'] },
  { key: 'fn-money-subs', path: '/money', heard: '정기 결제 적는 법', re: /(정기\s*결제|구독료|고정\s*(?:비|지출)|달마다\s*나가는).{0,10}(적|넣|등록|기록|추가|관리)/, says: ['정기 결제 뭐 있어'], strict: true, not: ONE_THING },
  { key: 'fn-money-cost', path: '/money', heard: '쓴 돈 적는 법', re: /(비용|지출|경비|쓴\s*돈|나간\s*돈|영수증).{0,10}(적|넣|등록|기록|추가|관리)/, says: ['주유비 6만 원 비용으로 적어 줘', '어제 택시비 2만 원 썼어'], strict: true, not: ONE_THING },
  { key: 'fn-money-revenue', path: '/money', heard: '들어온 돈 적는 법', re: /(매출|수입|들어온\s*돈|번\s*돈).{0,10}(적|넣|등록|기록|추가|관리)/, says: ['강의료 50만 원 매출로 적어 줘', '이번 달 매출 얼마야'], strict: true, not: ONE_THING },
  { key: 'fn-mk-script', path: '/marketing/shorts', heard: '짧은 영상 대본 만드는 법', re: /(릴스|쇼츠|틱톡|짧은\s*영상|숏폼).{0,10}(대본|글|만들|쓰|써|짜)/, strict: true, where: true },
  { key: 'fn-mk-week-run', path: '/marketing', heard: '1주일치 한 번에 만드는 법', re: /(1\s*주일\s*치|일주일\s*치|한\s*주\s*치|이번\s*주\s*(?:올릴|콘텐츠)).{0,10}(만들|쓰|써|뽑|짜)/, strict: true, where: true },
  { key: 'fn-mk-write', path: '/marketing/threads', heard: '올릴 글 쓰는 법', re: /(스레드|인스타|올릴|SNS|sns|게시)\s*글?.{0,10}(쓰|써|만들|작성|짜)|글(?:은|을|이)?\s*(?:어떻게|어디서|어디에서|어디다|어디에)\s*(?:써|쓰|만들|올리|올려)/, says: ['인스타 글 하나 써 줘'], strict: true, where: true },
  { key: 'fn-mk-start', path: '/marketing', heard: '내 채널 · 분야 정하는 곳', re: /(내\s*채널|내\s*분야|채널\s*(?:설정|정보)|분야).{0,10}(정하|정해|바꾸|바꿔|고치|고쳐|적|설정)/, strict: true },
  { key: 'marketing', label: '마케팅 · 브랜딩', path: '/marketing', heard: '콘텐츠 뽑는 법', re: /(콘텐츠|컨텐츠|올릴\s*주제|주제).{0,10}뽑/, says: ['오늘 콘텐츠 3개 뽑아 줘', '이번 주 뜨는 주제 뭐야'], strict: true },
  { key: 'marketing', label: '마케팅 · 브랜딩', path: '/marketing', heard: '콘텐츠 만드는 곳', re: /(콘텐츠|컨텐츠|올릴\s*주제|주제).{0,10}(만들|짜|정하|찾|추천|고르)/, says: ['오늘 콘텐츠 3개 뽑아 줘', '이번 주 뜨는 주제 뭐야'], strict: true, where: true },
  { key: 'fn-textscale', path: '/settings', heard: '글자 크기 바꾸는 법', re: /(글자|글씨|폰트).{0,8}(크기|크게|작게|키우|줄이|바꾸|바꿔)/, says: ['글자 크게 해 줘'], strict: true },
  { key: 'settings', label: '설정', path: '/settings', heard: '화면 테마 바꾸는 법', re: /(테마|화면\s*색|색깔|색상).{0,8}(바꾸|바꿔|바꿀|고르|설정)/, says: ['테마 초록으로 바꿔 줘'], strict: true },
  { key: 'settings', label: '설정', path: '/settings', heard: '메뉴 접는 법', re: /메뉴.{0,6}(접|숨기|넓히|줄이)/, says: ['메뉴 접어 줘'], strict: true },
  { key: 'fn-arrange', path: '/', heard: '화면 꾸미는 법', re: /(화면\s*꾸미|칸\s*순서|칸\s*숨기|배치).{0,10}(어떻게|하려면|법|바꾸|해|하나)/, strict: true },
  { key: 'fn-export', path: '/settings', heard: '내 자료 내려받는 법', re: /(내\s*자료|자료|데이터|백업).{0,10}(내려받|다운|받으려|받아|저장|내보내)|백업.{0,8}(어떻게|하려면|법|해)/, says: ['백업 받아 줘'], strict: true },
  { key: 'fn-search', path: '/', heard: '찾는 법', re: /(찾기|검색).{0,8}(어떻게|하려면|법|어디|하나|해)/, strict: true },
  // D-906 먼저 알려 주기 켜는 법('알림 어떻게 켜 · 아침에 알림 받으려면')
  { key: 'fn-notify', path: '/settings?focus=notify', heard: '먼저 알려 주기 켜는 법', re: /(알림|푸시|푸쉬).{0,8}(켜|받|오게|설정)|(?:아침|미리|먼저)\s*(?:마다\s*)?알려\s*주/, says: ['알림 켜 줘', '아침마다 알려 줘'], strict: true },
  { key: 'fn-bell', path: '/', heard: '알림 보는 곳', re: /알림.{0,8}(어디|보려|봐|확인|보나)/, says: ['알림 뭐 있어'], strict: true },
  { key: 'fn-today-notices', path: '/?notices=1', heard: '고객에게 보낼 안내', re: /(보낼\s*안내|안내\s*문자)(?:은|는|를|을)?\s*.{0,10}(어디|보려|봐|확인|어떻게)|(?:고객|업체|대표님?)(?:한테|에게|께)\s*(?:문자|카톡|연락|안내).{0,8}(어떻게|하려면|법)/, says: ['오늘 보낼 안내 뭐 있어', '○○ 보낼 문구 줘'], strict: true },
  { key: 'fn-ask-voice', path: '/', heard: '답을 소리로 듣는 법', re: /(소리로|읽어\s*주|음성으로\s*듣).{0,10}(켜|어떻게|하려면|법|듣|끄)/, says: ['답은 소리로 읽어 줘'], strict: true },
  { key: 'fn-ask-voice', path: '/', heard: '방금 한 일 되돌리는 법', re: /(되돌리|되돌려|실수로\s*(?:했|눌렀|적었)|잘못\s*(?:적|넣|눌)).{0,12}(어떻게|하려면|법|할\s*수|돼)/, says: ['방금 거 취소해 줘'], strict: true },
  { key: 'fn-ai-assist', path: '/', heard: 'AI 도우미 쓰는 법', re: /(AI|에이아이|인공지능)\s*(?:도우미)?(?:는|은|를|을)?\s*.{0,6}(어떻게\s*(?:써|쓰|사용)|쓰는\s*법|사용법|쓰려면)/i, strict: true },
  { key: 'fn-ask-voice', path: '/', heard: '말로 시키는 법', re: /(말로|음성으로|목소리로|마이크).{0,12}(돼|되나|되는|쓸|써|시키|어떻게|할\s*수|가능)/, says: ['뭐라고 말하면 돼?'], bare: true },
]

/** 하는 법을 묻는 말이면 그 기능 — 아니면 null(다른 길잡이 · 보통 물음으로) */
export function howAsk(text: string): HowAsk | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 4 || t.length > 40 || MODULE_TALK.test(t)) return null
  const asks = HOW.test(t)
  for (const x of TOPICS) {
    if (!x.re.test(t)) continue
    if (!asks && !x.bare) continue
    if (x.not?.test(t)) continue
    if (x.strict && PERMIT.test(t)) continue
    if (x.where && !WHERE.test(t)) continue
    return { key: x.key, path: x.path, heard: x.heard, ...(x.says ? { says: x.says } : {}), ...(x.label ? { label: x.label } : {}) }
  }
  return null
}

/** 이 길잡이가 쓰는 안내 열쇠 전부(시험이 안내 글 · 계정 범위를 확인한다) */
export const HOW_KEYS: readonly string[] = TOPICS.map((x) => x.key)
