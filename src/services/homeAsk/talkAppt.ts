/**
 * D-504 · D-1016 말한 다음 약속 읽기 — "다음 주 화요일 오후 2시에 2차 미팅" → 업체 '다음 약속'(날짜 · 무엇).
 *
 * 여기서 읽은 날은 고객에게 '내일 1월 20일(수) 방문 일정 확인차 …' 로 나갈 수 있다. 그래서 **틀리게 읽느니 읽지 않는다.**
 *  - 날짜와 만남 말이 바로 이어질 때만 약속이다. 그 사이에 모르는 말('만기 대출 · 나오면 · 회의라')이 끼면 다른 일의 날이다.
 *    ① 날짜 → 만남('20일 2시에 본사에서 미팅') ② 만남 → 날짜('2차 미팅은 20일 2시로 잡음') ③ 날짜 + 시각 + 정한 말('20일 2시로 하재')
 *  - '미팅 자료 · 상담 결과 · 통화 메모 · 상담료 · 전화번호 · 약속어음' 의 만남 말은 만남이 아니다.
 *  - 은행 · 세무사 · 공단처럼 다른 사람이 하는 만남은 우리 약속이 아니다('세무사님도 같이 뵙기로' 는 우리 약속).
 *  - 기한('금요일까지') · 시작('2월 1일부터') · 되풀이('월요일마다') · 안 되는 날 · 옮기기 전 날 · '안 되면' 뒤의 다른 날도 약속의 날이 아니다.
 *  - 날을 못 박지 않은 말('다음 주에 만나재 · 화요일이나 목요일')은 '미팅 날짜 잡기' — 정해진 약속처럼 쓰지 않는다.
 * 규칙 코드다(AI 아님).
 */
import { normalizeSpoken } from '../command/spoken'
import { LOOSE_DATE, SOFT_DATE, clausesOf, dateOfTalk } from './homeTalk'

export interface TalkNext {
  /** 다음 할 일 글(2차 미팅 · 오후 2시) */
  text: string
  /** YYYY-MM-DD */
  date: string
  phrase: string
  /** 지금 적혀 있는 앞날 약속 · 할 일 — 있으면 이 약속이 그것을 바꾼다(talkFound 가 단다) */
  was?: string
}

const DOW = '일월화수목금토'
const plus = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const korDay = (day: string): string => `${day.slice(0, 4)}년 ${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`

/* ------------------------------------------------------------------ */
/* 적는 꼴 고르기                                                        */
/* ------------------------------------------------------------------ */

const NTH: Record<string, number> = { 첫: 1, 첫째: 1, 둘째: 2, 셋째: 3, 넷째: 4 }

/** '14:00' → '14시' · '화욜' → '화요일' · '1.20(수)' → '1/20' · '2월 둘째 주 화요일' · '2주 뒤 화요일' → 그날 · '1/19 → 1/21' → '에서 … 로 변경' */
function tidy(text: string, base: string): string {
  const monday = plus(base, -((new Date(`${base}T00:00:00Z`).getUTCDay() + 6) % 7))
  return String(text ?? '')
    .replace(/(?<![\d.])(20\d{2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})\.?(?!\d)/g, (_, y: string, m: string, d: string) => `${y}년 ${Number(m)}월 ${Number(d)}일`)
    .replace(/(?<![\d.])(\d{1,2})\.\s?(\d{1,2})\.?(?=\s*\([월화수목금토일]\)|\s+(?:오전|오후)?\s*\d{1,2}\s*(?:시|:\d{2})|\s*(?:에|로)?\s*(?:미팅|방문|통화|\d차))/g, (h, m: string, d: string) => (+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 ? `${m}/${d}` : h))
    .replace(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/g, (_, h: string, m: string) => `${Number(h)}시${m === '00' ? '' : ` ${Number(m)}분`}`)
    .replace(/([월화수목금토일])욜/g, '$1요일')
    // '1/21 목 11시 · 1월 20일 수 2시' — 날짜 뒤에 붙인 요일
    .replace(/(\d{1,2}\/\d{1,2}|\d{1,2}일)\s+([월화수목금토일])(?=\s+(?:오전|오후|저녁)?\s*\d{1,2}\s*시|\s*$)/g, '$1($2)')
    .replace(/(?<!\d)(\d{1,2})\s*~\s*(\d{1,2})\s*시/g, '$1시~$2시')
    .replace(/(?<![\d\S])\d\)\s/g, ' ')
    .replace(/(?<![가-힣])낼(?=\s|은|에)/g, '내일')
    .replace(/(?<![가-힣])(?:차주|담주)/g, '다음 주')
    .replace(/(?<![가-힣])금주(?=\s|에|는)/g, '이번 주')
    .replace(/다음\s*다음\s*주/g, '다다음 주')
    .replace(/다음주/g, '다음 주')
    .replace(/([월화수목금토일])\s*[~-]\s*([월화수목금토일])(?=\s)/g, '$1요일~$2요일')
    .replace(/((?:다다음|다음|이번)\s*주)\s*([월화수목금토일])(?=\s*(?:\d|오전|오후|저녁|아침|에\s))/g, '$1 $2요일')
    .replace(/(?<![가-힣])일주일\s*(?=뒤|후)/g, '1주 ')
    .replace(/(?<![가-힣])열흘\s*(?=뒤|후)/g, '10일 ')
    .replace(/(?<![가-힣])보름\s*(?=뒤|후)/g, '15일 ')
    .replace(/(\d{1,2})\s*개월\s*(?=뒤|후)/g, '$1달 ')
    .replace(/(\d)\s*주\s*(?:뒤|후)(?:에)?\s*([월화수목금토일])요일/g, (h, n: string, w: string) => (Number(n) >= 1 ? korDay(plus(monday, Number(n) * 7 + ((DOW.indexOf(w) + 6) % 7))) : h))
    .replace(/(?:(\d{1,2})\s*월|(다음\s*달|이번\s*달))\s*(첫째|둘째|셋째|넷째|첫)\s*주\s*([월화수목금토일])요일/g, (h, mm: string, rel: string, n: string, w: string) => {
      const y = Number(base.slice(0, 4))
      const cur = Number(base.slice(5, 7))
      const m = mm ? Number(mm) : /다음/.test(rel) ? cur + 1 : cur
      const at = (yy: number) => {
        const first = new Date(Date.UTC(yy, m - 1, 1)).getUTCDay()
        return new Date(Date.UTC(yy, m - 1, 1 + ((DOW.indexOf(w) - first + 7) % 7) + (NTH[n] - 1) * 7)).toISOString().slice(0, 10)
      }
      if (m < 1 || m > 13) return h
      const d = at(y)
      return korDay(d < base ? at(y + 1) : d)
    })
    .replace(/(\d{1,2}\s*월|다음\s*달)\s*(?:첫째|첫)\s*주(?=\s|에|중)/g, '$1 초')
    .replace(/([^\n→]+?)\s*(?:→|⇒|->|=>)\s*([^\n→]+)/g, '$1에서 $2로 변경')
    .replace(/\d{1,2}\s*시(?:\s*반)?(?:에)?(?:은|는|엔|에는|가)\s*(?:[가-힣]+님?(?:이|은|께서)\s*)?(?:안\s*되|어렵|힘들|바쁘|안\s*돼)[가-힣]*\s*(?=(?:오전|오후|저녁|아침|낮)?\s*\d{1,2}\s*시)/g, ' ')
    // '화요일 오전은 안 되고 오후 2시' — 안 되는 것은 그 날이 아니라 그때
    .replace(/(?<=요일|\d일|\d)\s*(?:오전|오후|저녁|아침|낮|점심)(?:에)?(?:은|는|엔|에는|이)\s*(?:[가-힣]+님?(?:이|은|께서)\s*)?(?:안\s*되|어렵|힘들|바쁘|안\s*돼)[가-힣]*\s*(?=(?:오전|오후|저녁|아침|낮)?\s*\d{1,2}\s*시)/g, ' ')
}

/* ------------------------------------------------------------------ */
/* 낱말                                                                 */
/* ------------------------------------------------------------------ */

const CLOCK = '(?:(?:오전|오후|아침|저녁|낮|밤)\\s*)?\\d{1,2}\\s*시(?!간)(?:\\s*(?:반|\\d{1,2}\\s*분))?'
const CLOCKS = new RegExp(CLOCK, 'g')
/** 마디의 날짜 말 하나하나 */
const DAY_WORD = new RegExp(
  [
    '(?:19|20)\\d{2}\\s*년\\s*\\d{1,2}\\s*월\\s*\\d{1,2}\\s*일',
    '(?:(?:내년|명년)\\s*)?(?<!\\d)\\d{1,2}\\s*월\\s*\\d{1,2}\\s*일',
    '(?<![\\d/.])\\d{1,2}\\s*\\/\\s*\\d{1,2}(?![\\d/])',
    '(?:다음|이번)\\s*달\\s*\\d{1,2}\\s*일|이달\\s*\\d{1,2}\\s*일',
    '(?:(?:다다음\\s*주|다음\\s*주|이번\\s*주)(?:에는|에|는|은)?\\s*)?[월화수목금토일]요일',
    '내일\\s*모레|글피|모레|내일|오늘',
    '\\d{1,2}\\s*(?:일|주)\\s*(?:뒤|후)',
    LOOSE_DATE.source,
    SOFT_DATE.source,
  ].join('|'),
  'g',
)
const DAY_THEN_WEEKDAY = /((?<!주\s*)\d{1,2}\s*일|(?<![\d/])\d{1,2}\s*\/\s*\d{1,2})\s*(?:[(（]\s*[월화수목금토일](?:요일)?\s*[)）]|[월화수목금토일]요일)/g
/** 날을 못 박지 않은 날짜 말 — 그 날의 약속이 아니라 날을 잡을 일이다 */
const VAGUE = new RegExp(`^(?:${SOFT_DATE.source}|\\d{1,2}\\s*주\\s*(?:뒤|후)|(?:\\d{1,2}|한|두|세|석|네|넉)\\s*달\\s*(?:뒤|후)|(?:(?:내년|명년)\\s*)?\\d{1,2}\\s*월\\s*(?:초순|초|중순|하순|말)|(?:다음\\s*달|이번\\s*달|이달)\\s*(?:초|중순|말)|중순|다음\\s*주\\s*초|(?:다음\\s*주\\s*)?주말|이번\\s*주말|월초|월말|연말)`)

/** 만남 말 */
const MEET_SRC =
  '만나|만남|미팅|방문|내방|찾아(?:뵙|뵐|가|오|갈|간|온)?|통화|전화|연락|보기로|뵙|뵐|봬|약속|상담|면담|들르|들를|오시기로|오기로|오시라|오라(?:고|네|셔)|오래(?:요|$|\\s)|(?<![가-힣])가기로|갑니다|갈게|(?<![가-힣])보(?:자고|재|자\\s*하)|(?:점심|저녁|식사)\\s*(?:같이|함께|하기로|하자|하재)'
const MEET = new RegExp(MEET_SRC)
/** '2차는 1/26 · 2차 1/26 14시 · 26일 2시에 2차' — 차수만 말한 것도 미팅이다('2차 접수' 는 아니다) */
const NTH_ONLY = /\d\s*차(?=\s*(?:는|은|:|날짜|$|\d|[월화수목금토일]요일|다음|내일|오전|오후))/
const MEETS = new RegExp(`${MEET_SRC}|${NTH_ONLY.source}`, 'g')
/** 만남 말이 붙었지만 만남이 아닌 것 — '미팅 자료 · 상담료 · 전화번호 · 약속어음 · 방문 판매 · 상담 원하심' */
const NOT_MEET =
  /(?:\d\s*차\s*)?(?:만남|미팅|방문|통화|전화|연락|약속|상담|면담)\s*(?:자료|결과|내용|메모|비용|비(?=[는은가를\s]|$)|료(?=[는은가를\s]|$)|번호|처(?=[는은가를\s]|$)|어음|일지|후기|준비|견적|기록|신청|판매|요양|센터|담당|건(?=[은는이을\s]|$)|업체|업(?=[은는이을\s]|$)|이력|횟수|조건|해\s*보니|했더니|원하|원함|희망|필요|때문|이야기|얘기|많이|자주|오는|온\s)[가-힣]*/g
/** '골프 약속 · 가족 모임 약속 · 병원 상담 · 결혼식 상담' — 그분의 다른 일정 */
const HIS_OWN = /(?:골프|가족|모임|병원|개인|결혼식?|동창|여행|돌잔치|상견례|건강\s*검진|진료|학교|입학|졸업)\s*(?:모임|상담|약속|방문|예약)[가-힣]*/g
/** '실사 방문 · 현장 점검 · 심사' — 기관이 나오는 날 */
const INSPECT = /(?:현장\s*)?(?:실사|점검|조사|심사|감사|단속|평가)\s*(?:나오|나온|방문|일정|날짜|예정|나옴)?[가-힣]*/
/** 우리 말고 다른 사람 */
const OTHER =
  /(?:세무사(?:무실)?|회계사(?:무실)?|노무사|법무사|변호사|관세사|변리사|은행|지점장|심사역|심사관|설계사|거래처|고객사|납품처|협력사|원청|경쟁사|바이어|투자사|투자자|건물주|재단|기금|기보|신보|소진공|중진공|공단|진흥원|고용\s*센터|노동부|고용노동부|근로복지|구청|시청|군청|세무서|관공서|보험사|보험\s*회사|병원|학교|다른\s*\S+|친구|지인|가족|사모님|따님|아드님|아들|딸|직원들?|본사(?=에서\s))[가-힣]*/g
/** 다른 사람 이야기가 끝나고 우리 이야기로 넘어온 말 — '세무사한테 물어보고 · 노무사 온대서 · 소개로 · 도 같이' */
const HANDED = /(?:고|(?<!에)서|면|니까|는데|다가|니|뒤에|후에|이라|라서)\s|도\s*(?:같이|함께|동석)|(?:같이|함께|모시고|동석)|소개|추천|통해|덕분|때문에/

/** 약속의 날이 아니라고 말하는 뒤붙이 — 기한 · 시작 · 되풀이('화요일 2시까지 오시기로' 는 약속) */
const NOT_DAY = new RegExp(`^\\s*(?:${CLOCK}\\s*)?(?:까지|이전|전에|전까지|안으로|내로|마감|마다|이후|자로|기준)(?!\\s*(?:오시|오기로|방문|가기로|뵙|찾아))|^\\s*부터(?!\\s*\\d)`)
/** 그날은 안 된다는 말 */
const CANT = /(?:어렵|어려|힘들|불가|바쁘|바빠|출장|휴무|휴가|연차)[가-힣]*|취소[가-힣]*|피해|피하|하지\s*말|(?<![가-힣])안\s*(?:된|돼|되|됨|될)[가-힣]*|(?<![가-힣])못\s*(?:가|오|만나|뵙|뵈|하|해|된|돼|되|나오|받)[가-힣]*|시간이?\s*(?:안|없)[가-힣\s]{0,3}(?:서|고|대|다)|말고|빼고|(?:일주일|한\s*주|\d{1,2}\s*(?:주일?|일)|하루|이틀|며칠)\s*(?:미|연기|늦|밀)[가-힣]*/
/** '안 되면 목요일' — 뒤는 다른 날(정한 날이 아니다) */
const CANT_IF = /(?:혹시\s*)?(?:(?:시간|일정|그날|그때)(?:이|은|에)?\s*)?(?:어려우|힘들|바쁘|안\s*되|안\s*맞으|못\s*하|못\s*오|못\s*가|취소되|취소하)[가-힣]*면/
/** 옮긴 뒤의 날 — '금요일로 변경 · 21일로 밀렸음' */
const MOVE = '변경|바꾸|바꿨|바꿔|바뀌|바뀐|바뀜|옮|미루|미뤄|미뤘|밀렸|밀림|밀려|당겨|당기|당겼|당김|연기|늦추|늦춰|늦췄|늦춤|조정|수정'
const MOVED_TO = new RegExp(`^\\s*(?:${CLOCK})?\\s*(?:으로|로)?\\s*(?:다시\\s*)?(?:${MOVE}|(?:하기로|하재|하자|했|잡))`)
const REALLY_MOVED = new RegExp(`^\\s*(?:${CLOCK})?\\s*(?:으로|로)\\s*(?:다시\\s*)?(?:${MOVE})`)
const MOVED_FROM = new RegExp(`^\\s*(?:${CLOCK})?\\s*(?:에서\\s|(?:으로|로)\\s*(?:했|잡았|잡혔)다가)`)

/** 앞으로의 일이라는 말 — 지난 말('방문했 · 통화했')이 있어도 이것이 있으면 약속이다 */
const AHEAD = /다음\s*(?:주|달|번|에)|내일|모레|글피|내년|기로|자고|자셔|재(?:요|$|\s)|달라|(?:오|가|하|보)시?라고|(?:한|온|간|된|본|운|할|올|갈|될)다고|예정|계획(?!서)|잡(?!고\s*왔)|요청(?!서)|정했|정해|정하|확정|변경|밀렸|당김|(?:할|갈|올|볼|뵐|드릴|만날)\s*(?:거|게|예정|것)|(?:일|주|달)\s*(?:뒤|후)/
/** 이미 지난 일이라는 말 */
const PAST_DAY = /지난|저번|어제|어저께|그제|그저께|작년|아까|며칠\s*전|얼마\s*전/
const PAST_END = /(?:했|갔|왔|봤|뵀|뵈었|만났|나눴|드렸|받았|마쳤|끝났|끝냈|들렀)(?:어|습니다|음|을|다|지|는데|고|던|네|대|고요|거든|더니)?|(?:미팅|방문|통화|상담)\s*(?:을|를)?\s*(?:잘\s*|다\s*)?(?:함|마침|끝남|완료|진행(?!\s*(?:예정|하|할|해)))/
/** 약속을 잡았다는 말의 '했 · 드렸' — '뵙는 걸로 했어 · 방문 예약했음' 은 지난 만남이 아니다 */
const SET_UP = /(?:걸로|것으로|기로)\s*(?:말씀|얘기|이야기)?\s*(?:했|드렸)\S*|(?:일정|날짜|시간|약속|방문|미팅|통화|상담|문자로)(?:을|를|은|는|으로)?\s*(?:예약|확인|변경|말씀|확정|조율|안내|제안|부탁|신청|약속|요청|답변|회신|동의|공유)\s*(?:을\s*)?(?:완료|했|드렸|하셨|받았|주셨|왔)\S*|(?:동의|안내|회신|답변|확답)\s*(?:을\s*)?(?:했|드렸|하셨|받았|주셨|왔)\S*/g

/* ------------------------------------------------------------------ */
/* 사이에 끼어도 되는 말                                                   */
/* ------------------------------------------------------------------ */

const JOSA = '(?:에는|에도|에서|에|으로|로|은|는|이|가|도|과|와|이랑|랑|하고|을|를|의)'
const PERSON = `(?:우리|저희|제가|저랑|저와|제|나랑|[가-힣]{0,4}(?:대표|사장|부사장|부장|과장|차장|이사|전무|상무|실장|팀장|대리|주임|담당자|회장|원장|점장|총무|경리)님?)(?:이|가|은|는|과|와|이랑|랑|하고|께|께서|께서는|한테|에게|도|분)*`
const PLACE = '(?:[가-힣A-Za-z0-9]{0,8}(?:사무실|회사|본사|공장|현장|매장|카페|지점|댁)|[가-힣A-Za-z0-9]{2,8}(?=에서))(?:에서|으로|로|에)?'
/** 만남 앞에 붙는 갈래 · 주제 — '최종 미팅 · 정책자금 상담' */
const TYPE = '(?:최종|추가|후속|중간|재|킥오프|클로징|계약|제안|화상|비대면|대면|전화|유선|줌|온라인|보고|마무리|첫|신규)(?:으로|로)?'
const TOPIC = '(?:정책자금|고용지원금|지원금|지원사업|절세|세무|노무|특허|벤처|벤처인증|연구소|보험|컨설팅|자금|승계|가업승계|지분|인증|법인\\s*전환)'
const SOFT = '(?:새|차기|다음|사이|쯤|경|정도|당일|날|오전|오후|아침|저녁|점심|낮|밤|시간|중|안|다시|또|한번|한\\s*번|잠깐|잠시|직접|꼭|같이|함께|먼저|우선|일단|바로|제일|그냥|차라리|그럼|대신|그때|저희|우리|\\d\\s*차|\\d{1,2}\\s*시간|\\d{1,3}\\s*분|회)'
// D-1063 '1월 5일 오후 2시에 계약서 쓰러 가기로 했어' — 계약 직전의 약속이 말없이 빠졌다
const CARRYING = '(?:(?:서류|자료|제안서|계약서|견적서|보고서|샘플)(?:를|을)?\\s*(?:들고|가지고|갖고|챙겨서|드리러|받으러|전달하러|쓰러|작성하러)|(?:계약서(?:에)?\\s*)?(?:도장|서명|사인)(?:을|를)?\\s*(?:받으러|찍으러|하러)|계약(?:서)?\\s*하러)'
const OK_WORD = new RegExp(`^(?:${PERSON}|${PLACE}|${TYPE}|${CARRYING}|${SOFT}${JOSA}?|${JOSA}|쯤에|까지|부터)$`)
/** 사이의 말이 모두 '끼어도 되는 말' 인가 */
function light(between: string, topicOk = false): boolean {
  const s = between
    .replace(new RegExp(`${CLOCK}(?:부터|까지|에서|에|쯤|경|정도|으로|로)*`, 'g'), ' ')
    .replace(new RegExp(CARRYING, 'g'), ' ')
    .replace(/[가-힣A-Za-z]{2,10}(?:\(주\))?\s+(?:본사|사무실|공장|매장|현장)(?:에서|으로|로|에)?(?=\s|$)/g, ' ')
    .replace(/한\s*번|세무사님?도\s*(?:같이|함께)|[가-힣]{2,6}도\s*(?:같이|함께)/g, ' ')
    .replace(topicOk ? new RegExp(`(?:^|\\s)${TOPIC}(?=\\s|$)`, 'g') : /$^/, ' ')
    .replace(/[()[\]（）~·,.:/'"‘’“”\-–—!]/g, ' ')
    .trim()
  return !s || s.split(/\s+/).every((w) => OK_WORD.test(w))
}
/** 날짜 뒤에 오는 정한 말 — '로 하기로 · 에 하재 · 로 잡음 · 확정 · 가능하대' */
const SET_WORD = new RegExp(
  `^(?:${JOSA}|하기로|하재|하자|하자고|하자셔|하심|하신|하신다고|하신대|하시기로|하시자고|했|했어|했음|했습니다|해|함|합니다|할게요|한대|한다고|잡음|잡기로|잡았|잡았어|잡았음|잡혔|잡혔어|잡힘|잡자고|정함|정했|정했어|정했음|정하기로|확정|확정됨|확정됐|확정함|예정|예정이래|예정임|예정입니다|예약|예약함|예약했|예약했음|약속|약속함|약속했|약속했음|가능|가능하대|가능하다고|가능하시대|괜찮|괜찮대|괜찮다고|괜찮으시대|좋|좋대|좋다고|좋겠|좋겠대|좋으시대|된대|된다고|됩니다|됨|돼|보재|보자|보자고|보자셔|뵙기로|뵙자고|뵙재|만나기로|만나재|만나자고|달라고|주기로|주시기로|주신대|준대|오라고|오시래|고정|픽스|말씀하심|말씀하셨|요청|요청함|부탁|부탁함|그대로|(?:${MOVE})[가-힣]*|${SOFT}${JOSA}?|하고|나옴|이래|이래요|이랍니다|이라고|이고|입니다|임|이다)[.!~]*$`,
)
const lightTail = (tail: string): boolean => {
  const s = tail
    .replace(new RegExp(`${CLOCK}(?:부터|까지|에서|에|쯤|경|정도|으로|로)*`, 'g'), ' ')
    .replace(/[()[\]（）~'"‘’“”!]/g, ' ')
    .split(/[,/·;—–:]|\s-\s|\s(?=준비물|장소|참석)/)[0]
    .trim()
  return !s || s.split(/\s+/).every((w) => SET_WORD.test(w) || OK_WORD.test(w))
}
/** 다른 일의 날 — 나눠 적은 뒤쪽이라도 이 말이 있으면 약속으로 보지 않는다('통화: 2/10 - 대출 만기') */
const OTHER_WORK = /만기|접수|신청|마감|납부|신고|입금|채용|입사|퇴사|이사(?!님)|이전|개업|창업|오픈|발송|결산|급여|월급|상환|이체|납품|행사|바뀌|바뀐|발급|갱신/

const time = (t: string): string => {
  // D-847 '1시간 정도 미팅하기로' 의 '시간' 은 시각이 아니다
  const tm = /(오전|오후|아침|저녁|낮|밤)?\s*(\d{1,2})\s*시(?!간)(?:\s*(반|\d{1,2}\s*분))?/.exec(t)
  return tm ? `${tm[1] ? `${tm[1]} ` : ''}${tm[2]}시${tm[3] ? ` ${tm[3].replace(/\s/g, '')}` : ''}` : ''
}
/** 그 날짜에 딸린 시각 — 시각을 바꾼 말('2시 미팅 3시로 변경 · 2시 아니라 3시')이면 나중 시각, 아니면 먼저 말한 시각 */
function clockOf(seg: string): string {
  const all = [...seg.matchAll(CLOCKS)]
  if (all.length < 2) return time(seg)
  const last = all[all.length - 1]
  const tail = seg.slice(all[0].index + all[0][0].length)
  return new RegExp(`아니라|아니고|말고|${MOVE}`).test(tail) ? time(last[0]) : time(all[0][0])
}

/** 어떤 만남인가 — '화상 통화 미팅' 처럼 섞이면 통화 */
function kindOf(word: string, after: string): string {
  if (/(?:통화|전화)\s*(?:로\s*)?(?:미팅|상담|회의)/.test(`${word}${after}`)) return '통화'
  if (/통화|전화|연락/.test(word)) return '통화'
  return /방문|내방|찾아|들르|들를|가기로|갑니다|갈게/.test(word) ? '방문' : '미팅'
}

interface DayTok {
  at: number
  text: string
  /** 다음 날짜 말 앞까지 */
  tail: string
  /** 앞 날짜 말 뒤부터 */
  lead: string
  /** 요일만 말했을 때 앞에서 이어받은 '다음 주' */
  week: string
}

/** 만남 말이 그 '안 된다' 의 대상인가 — '화요일 미팅은 어렵대 · 방문 못 한대'(그렇다) · '화요일 3시 방문 - 바쁘셔서 30분만'(아니다) */
function cantOf(tail: string): boolean {
  const no = CANT.exec(tail)
  if (!no) return false
  const before = tail.slice(0, no.index)
  const meet = [...before.matchAll(new RegExp(MEET_SRC, 'g'))].at(-1)
  if (!meet) return true
  const between = before.slice(meet.index + meet[0].length)
  return /^\s*(?:은|는|이|가|을|를|도|조차)(?:\s|$)/.test(between) || !between.trim()
}

/** 다른 사람이 하는 만남인가 — 만남 말 앞에 다른 사람이 있고, 그 이야기가 우리 이야기로 넘어오지 않았다 */
function othersMeet(c: string, at: number): boolean {
  const last = [...c.slice(0, at).matchAll(OTHER)].at(-1)
  if (!last) return false
  const between = `${last[0].slice(-2)}${c.slice(last.index + last[0].length, at)}`
  return !HANDED.test(`${between} `)
}

/** 쉼표로 나눠 적은 한 약속 — '1월 20일 2시, 2차 미팅' · '2차 미팅, 1월 20일 2시' */
function joinSplit(list: string[]): string[] {
  const out: string[] = []
  const days = (c: string) => [...c.matchAll(DAY_WORD)]
  const onlyDay = (c: string) => days(c).length === 1 && !MEET.test(c) && !CANT.test(c) && lightTail(c.replace(DAY_WORD, ' '))
  const onlyMeet = (c: string) => /^(?:\d\s*차|다음|차기)?\s*(?:미팅|방문|통화|상담|면담|전화)(?:은|는|하기로)?$/.test(c)
  for (const c of list) {
    const last = out.at(-1)
    if (last && ((onlyDay(last) && MEET.test(c) && !days(c).length && !CANT.test(c)) || (onlyMeet(last) && onlyDay(c)))) out[out.length - 1] = `${last} ${c}`
    else out.push(c)
  }
  return out
}

/**
 * 말에서 다음 약속 읽기. 여럿이면 앞으로의 날 → 차수를 말한 미팅 → 만나는 약속 → 통화 차례 · 같으면 마지막 말.
 * met: 만난 날(지난 미팅을 오늘 적을 때) — '다음 주 화요일' 은 만난 날부터 센다. 그렇게 센 날이 이미 지났으면 적는 오늘부터.
 */
export function talkNext(text: string, today: string, met = today): TalkNext | null {
  type Cand = TalkNext & { score: number }
  let cands: Cand[] = []
  /** 앞 마디가 '그날은 안 된다' 였으면 — 만남 말 · 주 · 날짜를 이어받는다('2차 미팅은 다음 주 화요일은 어렵고 목요일 3시로') */
  let carry: { meet: string; week: string; day: DayTok | null } | null = null
  /** 앞 마디가 '안 되면' 으로 끝났다 — 다음 마디는 다른 날 */
  let skip = false
  const dayOfTok = (k: DayTok): string => {
    const said = `${k.week ? `${k.week} ` : ''}${k.text}${k.tail}`
    const exact = /\d\s*월|\d\s*\/\s*\d|\d\s*일(?!\s*(?:뒤|후))/.test(k.text)
    const byMet = dateOfTalk(said, met)
    const d = met === today || byMet > today ? byMet : exact ? '' : dateOfTalk(said, today)
    // '1/12 1차 미팅' 처럼 이미 지난 날이 내년으로 넘어간 것은 약속이 아니다
    return d && exact && !/년/.test(k.text) && d > plus(today, 200) ? '' : d
  }
  const blank = (h: string) => '×'.padEnd(h.length, '×')
  for (const whole of joinSplit(clausesOf(tidy(text, met)).map(normalizeSpoken))) {
    const from = carry
    carry = null
    if (/\?|(?<!\d)[2-9]\s*순위/.test(whole)) continue
    if (skip) {
      skip = false
      continue
    }
    let c = whole.replace(DAY_THEN_WEEKDAY, '$1 ').replace(NOT_MEET, blank).replace(HIS_OWN, blank)
    const alt = CANT_IF.exec(c)
    if (alt) {
      skip = !c.slice(alt.index + alt[0].length).trim()
      c = c.slice(0, alt.index)
    }
    if (!c.trim()) continue
    const hits = [...c.matchAll(DAY_WORD)]
    const toks: DayTok[] = hits.map((m, i) => {
      const before = i ? hits[i - 1].index + hits[i - 1][0].length : 0
      return { at: m.index, text: m[0], lead: c.slice(before, m.index), tail: c.slice(m.index + m[0].length, hits[i + 1]?.index ?? c.length), week: '' }
    })
    // 앞 날짜의 '다음 주' 를 이어받는다 — '다음 주 화요일은 어렵고 목요일'
    let week = from?.week ?? ''
    for (const k of toks) {
      const own = /다다음\s*주|다음\s*주|이번\s*주/.exec(k.text)?.[0] ?? ''
      if (own) week = /요일/.test(k.text) && own !== '이번 주' ? own : ''
      else if (/^[월화수목금토일]요일/.test(k.text)) k.week = week
    }
    const cant = toks.filter((k) => cantOf(k.tail))
    const movedAt = toks.findLastIndex((k) => REALLY_MOVED.test(k.tail) || (cant.length > 0 && (MOVED_TO.test(k.tail) || new RegExp(`^\\s*(?:${CLOCK})?\\s*(?:으로|로)\\s*$`).test(k.tail))))
    const mine = toks.filter(
      (k, i) =>
        !cant.includes(k) &&
        (i >= movedAt || !(MOVED_FROM.test(k.tail) || MEET.test(k.tail) || cant.length > 0)) &&
        !MOVED_FROM.test(k.tail) &&
        !NOT_DAY.test(k.tail) &&
        !/까지$/.test(k.text) &&
        !/(?:지난|저번|매|격|째|첫|마지막)\s*(?:주|달|번)?\s*$/.test(c.slice(0, k.at)),
    )
    const noWay = cant.length > 0 || (toks.length === 0 && CANT.test(c))
    // '그날 안 된대 · 취소됐대' 만 말했으면 앞에서 읽은 약속도 없던 일
    if (noWay && !toks.length && !c.replace(new RegExp(CANT.source, 'g'), ' ').replace(/그날|그때|그건|대표님|사장님|제가|갑자기|일이|생겨서?|근데|그런데|결국|[은는이가도,\s]/g, '')) {
      carry = { meet: cands.at(-1)?.text.split(' · ')[0] ?? '', week: '', day: null }
      cands = []
      continue
    }
    if (noWay && !mine.length) {
      const last = cant.at(-1) ?? null
      // 앞에서 읽은 약속을 못 하게 됐다는 말('화요일 미팅은 일주일 미뤄짐')이면 그 약속도 없던 일
      if (last && MEET.test(last.tail)) cands = cands.filter((x) => x.date !== dayOfTok(last))
      carry = { meet: new RegExp(`(?:\\d\\s*차\\s*)?(?:${MEET_SRC})`).exec(c)?.[0] ?? (last ? (cands.at(-1)?.text.split(' · ')[0] ?? '') : ''), week: /다다음\s*주|다음\s*주/.exec(last?.text ?? '')?.[0] ?? last?.week ?? '', day: last && /\d\s*시/.test(last.tail) ? last : null }
      continue
    }
    if ((PAST_DAY.test(c) || PAST_END.test(c.replace(SET_UP, ' ').replace(new RegExp(`(?:${MOVE})[가-힣]*|(?:했|잡았|잡혔)다가`, 'g'), ' '))) && !AHEAD.test(c)) continue

    const allMeets = [...c.matchAll(MEETS)]
    const meets = allMeets.filter((m) => !othersMeet(c, m.index))
    const inspected = INSPECT.test(c)
    interface Hit { tok: DayTok; word: string; at: string; nth: string; vague: boolean }
    const found: Hit[] = []
    const nthNear = (a: number, b: number) => /(\d)\s*차/.exec(c.slice(Math.max(0, a), b))?.[1] ?? ''
    // '화요일이나 목요일' — 아직 고르지 않은 날들. 첫 날로 적되 '날짜 잡기'
    const eitherOf = (i: number) => i >= 0 && i + 1 < toks.length && /^\s*(?:에|날)?\s*(?:이나|나|또는|아니면|혹은|~|부터)\s*$/.test(toks[i].tail.replace(CLOCKS, ' '))
    for (const k of mine) {
      const i = toks.indexOf(k)
      if (eitherOf(i - 1) && !(i < movedAt)) continue
      // 고르지 않은 날들이면 뒤쪽 날에 붙은 말로 읽는다
      let endTok = k
      let j = i
      while (eitherOf(j)) endTok = toks[++j]
      const end = endTok.at + endTok.text.length
      const stop = endTok.at + endTok.text.length + endTok.tail.length
      const either = endTok !== k
      const own = either ? k.tail : endTok.tail
      const vague = either || VAGUE.test(`${k.text}${k.tail}`)
      const at = clockOf(own) || (toks.length === 1 ? clockOf(c) : '')
      if (inspected && !/우리|저희|제가/.test(c)) continue
      // ① 날짜 → 만남
      const after = meets.find((m) => m.index >= end && m.index < stop)
      if (after) {
        const mid = c.slice(end, after.index)
        const rest = c.slice(after.index + after[0].length, stop)
        const settled = !!at || /^\s*(?:하기로|하재|하자|예정|잡|확정|할|드리기로|일정)/.test(rest)
        if (light(mid, settled)) {
          found.push({ tok: k, word: after[0], at, nth: nthNear(end, after.index + after[0].length + 1) || (/\d\s*차\s*$/.test(k.lead) ? nthNear(k.at - k.lead.length, k.at) : ''), vague })
          continue
        }
      }
      // ② 만남 → 날짜
      const lead = i ? k.at - k.lead.length : 0
      const prev = allMeets.filter((m) => m.index < k.at && (m.index >= lead || i === movedAt || cant.length > 0)).at(-1)
      if (prev && meets.includes(prev) && !OTHER_WORK.test(own.split(/[,]/)[0]) && lightTail(own)) {
        const mid = c.slice(prev.index + prev[0].length, k.at).replace(DAY_WORD, ' ')
        if (i === movedAt || light(mid.replace(/일정|날짜|시간|예약|예정|약속|다음번?|차기|그대로|잡은|\d\s*차/g, ' ')) || (cant.length > 0 && cant[0].at > prev.index)) {
          const bare = !/\d|내일|모레|글피/.test(k.text) && !k.week && !/주/.test(k.text)
          // '방문은 수요일이 편하시대' — 정한 날이 아니라 좋아하시는 요일
          if (!(bare && !at && /편하|좋|괜찮|가능/.test(own))) {
            found.push({ tok: k, word: prev[0], at, nth: nthNear(prev.index - 4, prev.index + prev[0].length + 1), vague })
            continue
          }
        }
      }
      // ③ 만남 말 없이 — 안 된다던 날을 바꿔 말한 것 · '1월 26일 2시로 하재 · 2시 괜찮으시대 · 다음은 26일 2시'
      if (!allMeets.length && !OTHER_WORK.test(own) && lightTail(own)) {
        const held = from?.meet || (cant.length || /안\s*돼|안\s*되|어렵|못\s/.test(c) ? (cands.at(-1)?.text.split(' · ')[0] ?? '') : '')
        const pre = c.slice(0, k.at).replace(/다음(?:은|\s*일정(?:은)?|\s*약속(?:은)?)|\d\s*차(?:는|은)?|그럼|아니면/g, ' ').replace(new RegExp(CANT.source, 'g'), ' ')
        const cantPre = cant.length > 0 && cant[0].at < k.at
        const said = /(?:으로|로|에)?\s*(?:하재|하자|하기로|잡|정했|확정|괜찮|가능|됩니다|된대|된다고|변경)/.test(own) || /다음(?:은|\s*일정|\s*약속)|\d\s*차/.test(c.slice(0, k.at))
        if ((cantPre || light(pre)) && (held || (at && said && !/^[월화수목금토일]요일/.test(`${k.week}${k.text}`) ? true : at && said))) {
          found.push({ tok: k, word: held || '미팅', at, nth: nthNear(0, k.at) || (/(\d)\s*차/.exec(held)?.[1] ?? ''), vague })
        }
      }
    }
    // 날짜 없이 시각만 바꿔 말한 것 — '화요일 2시는 안 된대 / 3시로 하재'
    if (!toks.length && from?.day && time(c) && !allMeets.length && lightTail(c)) found.push({ tok: from.day, word: from.meet || '미팅', at: clockOf(c), nth: /(\d)\s*차/.exec(from.meet)?.[1] ?? '', vague: false })

    for (const h of found) {
      const date = dayOfTok(h.tok)
      if (!date) continue
      if (date === today && !h.at && !AHEAD.test(c) && !/있/.test(c)) continue
      const kind = /미팅|방문|통화/.exec(h.word)?.[0] && !/^\d/.test(h.word) ? kindOf(h.word, c.slice(c.indexOf(h.word) + h.word.length, c.indexOf(h.word) + h.word.length + 6)) : kindOf(h.word, '')
      const score = (date > today ? 100 : 0) + (h.nth ? 50 - Number(h.nth) : 0) + (kind === '통화' ? 0 : 20) + (h.vague ? 0 : 10)
      cands.push({ text: h.vague && kind === '통화' ? '다시 연락하기' : `${h.nth ? `${h.nth}차 ` : ''}${kind}${h.vague ? ' 날짜 잡기' : h.at ? ` · ${h.at}` : ''}`, date, phrase: whole.slice(0, 60), score })
    }
  }
  const best = cands.reduce<Cand | null>((b, x) => (!b || x.score >= b.score ? x : b), null)
  return best ? { text: best.text, date: best.date, phrase: best.phrase } : null
}
