/**
 * D-760 말로 할 일 넣기 — 대표(2026-12-08): "오늘 일정에 뭐뭐 추가해 줘 · 이거는 이런 내용으로 올려 줘 하면
 * 실제로 그거에 맞춰서 일정을 다 넣어 주는 것까지."
 *
 *  - 오늘 맨 위 대화창(말로 적기 · 글로 적기 같음)에 '일정 · 할 일에 … 넣어 줘 / 추가해 줘 / 적어 줘 / 잡아 줘' 를 말하면
 *    AI 에 묻지 않고 이 규칙이 할 일 줄로 나눈다 → 화면에 '이렇게 넣을게요' 판 → [넣기] 한 번에 업무 일기 할 일로.
 *  - 날짜 말은 업체 약속 읽기와 같은 규칙(dateOfTalk — 오늘 · 내일 · 모레 · 다음 주 화요일 · 12월 10일 · 3일 뒤).
 *    날짜가 없으면 같은 말 안의 날짜 · 앞 줄의 날짜, 그것도 없으면 오늘. '매일' 이면 매일 고정 할 일(D-752).
 *  - 시각(오후 2시 · 3시 반)은 할 일 글 앞에 붙인다(할 일 표에 시각 칸이 없다 — 글로 남김).
 *  - "A 는 B 내용으로" 는 'A — B' 한 줄로 · "그거는 B 내용으로" 는 앞 줄에 붙인다.
 *    업체 이름이 한 곳만 나오면 그 업체에 붙인다(별명 포함 — findClients).
 *  - 묻는 말(어떻게 · 방법 · ? …)은 넣지 않는다 — 대화창이 보통 질문으로 답한다.
 *  - D-763 말에서 핵심만(대표 2026-12-08: "쓸데없는 말까지 그대로 일정에 — 핵심만 캐치해서"):
 *    앞 군말('듣고 있어?' · '있잖아') · 중간 군말(그냥 · 막 · 이렇게) · 되풀이('저녁 운동 저녁 운동') · '…하라고' 를 떼고,
 *    "… 저녁 운동 이렇게" 처럼 짚어 준 말이 있으면 그 말을 쓴다(todoCore). 때 말(아침 · 저녁 · 오후)만 있는 마디는 다음 할 일 앞에 붙인다.
 * 규칙 계산이다 — AI 가 아니다(답 글에 'AI' 라고 쓰지 않는다).
 */
import { findClients, type NamedClient } from './homeAsk'
import { LOOSE_DATE, SOFT_DATE, dateOfTalk } from './homeTalk'
import { negated, plainWords } from '../command/spoken'
import type { TodoKind } from '../journalKind'
import { REPEAT_LABEL, REPEAT_MAX, repeatDates, type RepeatEvery } from '../repeatDates'
import { KR_PUBLIC_HOLIDAYS } from '../krHolidays'
import { addDays, weekdayOf } from '../daysOff'

export interface TodoCommandItem {
  /** 할 일 글(시각이 있으면 맨 앞에 — '오후 2시 한빛푸드 미팅') */
  content: string
  /** YYYY-MM-DD — 매일 고정이면 '' */
  date: string
  daily: boolean
  kind: TodoKind
  clientId: string | null
  /** D-908 반복('매주 월요일 · 2주마다 · 매달 25일') — 넣을 때 날짜마다 한 줄(일정 화면의 반복과 같은 repeatDates) */
  repeat?: TodoRepeat
  /** D-918 '30분 뒤에 · 이따 5시에 … 알려 줘' — 알려 달라고 한 할 일(그 시각에 이 기기로 알린다 · n분 전이 아니라) */
  remind?: true
  /** D-930 '30분 전에 알려 줘' — 그 시각보다 몇 분 앞서 알린다(0 · 없으면 그 시각) · D-932 하루 전 1440 · 이틀 전 2880 */
  remindLead?: number
  /** D-920 받아 적기에서 조금 틀린 업체 이름을 고친 줄 — 들은 낱말('다음 에너지') · 판에서 한 번 누르게 */
  nameFix?: string
  /** D-913 쉼표 없이 이어 말한 목록을 규칙이 나눈 줄 — 판에서 한 번 누르게(나눈 자리가 맞는지 보게) */
  split?: true
}

export type TodoRepeatEvery = Exclude<RepeatEvery, 'none'>
export interface TodoRepeat {
  every: TodoRepeatEvery
  /** 몇 번(1 ~ REPEAT_MAX) */
  count: number
}

/** 넣으라는 말(동사) — 알아보기용(넓게) */
const VERB = /(추가|넣어|넣고|넣자|적어|올려|등록|잡아|메모해|고정\s*해)/
/** 어디에 — 일정 · 할 일 */
const TARGET = /(일정|할\s*일|할일|스케줄|달력|캘린더|투두)/
/** 날짜 말이 있는가(동사만 있고 '일정' 낱말이 없을 때 — '내일 3시 미팅 잡아 줘') */
const STRONG_DATE = /(오늘|내일|모레|글피|[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*\/\s*\d{1,2}|\d+\s*(일|주)\s*(뒤|후)|매일|날마다|다음\s*달\s*\d{1,2}\s*일)/
/** D-837 느슨한 날짜 말('20일 · 월말 · 주말 · 한 달 뒤')도 날짜 말이다 */
const DATE_WORD = new RegExp(`${STRONG_DATE.source}|${LOOSE_DATE.source}`)
/** D-763 때 말(아침 · 저녁 …) — '저녁에 운동 등록해 줘' 도 할 일 말로 */
const TOD_WORD = /(아침|점심|저녁|밤|새벽|오전|오후|이따가?|퇴근\s*(?:후|하고)|자기\s*전)/
const TOD_ONLY = /^(?:(?:오늘|내일|모레)\s*)?(?:아침|점심|저녁|밤|새벽|오전|오후|이따가?|퇴근\s*후|자기\s*전)$/
/** 말 앞의 군말 — '듣고 있어? …' · '있잖아 …' · '비서야 …' */
const LEAD_FILLER = /^(?:(?:듣고\s*있(?:어요|어|니|냐|지)|여보세요|저기요?|있잖아(?:요)?|(?:AI\s*)?비서(?:야|님)|야|자|어+|음+|아+|그+|흠+)(?=[\s?,.!~]|$)\s*[?,.!~]*\s*)+/
/** "… X 이렇게" — 짚어 준 말 */
const CUE = /^(.*?)\s*(?:이렇게|요렇게|이런\s*식으로|이걸로|그렇게)\s*(?:해\s*줘|해|요)?\s*$/
/** '…하라고 알려 줘' — 알려 달라는 말이어도 할 일(알림)로 */
// D-944 '1시간 뒤에 회의 있다고 알려 줘' 도(전에는 '회의 있다고' 가 할 일 글로 들어갔다)
const REMIND = /(?:하라고|으라고|라고|있다고)\s*(?:알려|말해|알림|리마인드|챙겨)/
/** 업체 · 고객 등록은 할 일이 아니다 */
const NOT_TODO_REGISTER = /(업체|고객|거래처|회원|잠재\s*고객)\s*(?:을|를)?\s*(?:새로\s*)?등록/
/** 묻는 말 — 넣지 않는다 */
const QUESTION = /(\?|어떻게|방법|되나요|될까|할까|뭐야|뭐지|뭐가|있나|있어요\?|알려|보여|몇\s*개|무슨)/

/**
 * 동사 마디 — 여기까지가 한 덩어리(그 앞 글이 할 일들).
 * '추가 서류 받기' · '사업자등록증' 처럼 이름 속 낱말은 동사로 읽지 않게, 추가 · 등록 · 메모는 '해 · 하고' 가 붙을 때만,
 * 넣어 · 적어 · 올려 · 잡아는 뒤에 줘 · 주 · 둬 · 놔(또는 말 끝)가 올 때만 동사로 본다.
 */
const VERB_END = /(?:(?:을|를)\s*)?(?:(?:추가|등록|메모|고정)\s*(?:해서|해|하고|하자|할래|하기)|넣고|적고|넣자|(?:넣어|적어|올려|잡아)(?=\s*(?:줘|주|줄|둬|두|놔|놓|$|[.,!|\n])))(?:\s*(?:줘요|줘라|줘|주세요|줄래요|줄래|줄\s*수\s*있(?:어요|어|니|나)|주면\s*(?:좋겠어요|좋겠어|좋겠다)|주라|주고요|주고|둬|두고|놔줘|놔|놓고|놓아))?(?:\s*(?:줘|주세요|줘요))?/g

/** 날짜 말 뒤에 붙는 말 — '수요일쯤 · 내일부터 · 금요일까지'(D-844 '쯤 · 경 · 부터' 가 내용에 남던 것) */
const DATE_TAIL = '(?:쯤|경)?(?:에는|에|은|는|엔|까지|부터|도)?'
const DATE_STRIP = [
  new RegExp(`(?:다다음|다음|이번)\\s*주\\s*[월화수목금토일]요일${DATE_TAIL}`, 'g'),
  new RegExp(`담주\\s*[월화수목금토일]요일${DATE_TAIL}`, 'g'),
  new RegExp(`[월화수목금토일]요일${DATE_TAIL}`, 'g'),
  // D-844 '내년 1월 2일' 의 '내년' 도 날짜 말이다
  // D-898 '2028년 3월 2일' 의 해도 날짜 말이다('2028년 세무사 미팅' 으로 남던 것)
  new RegExp(`(?:(?:(?<!\\d)(?:19|20)\\d{2}\\s*년|내년|명년|올해|금년)\\s*)?\\d{1,2}\\s*월\\s*\\d{1,2}\\s*일${DATE_TAIL}`, 'g'),
  new RegExp(`(?<![\\d/])\\d{1,2}\\s*\\/\\s*\\d{1,2}(?![\\d/])${DATE_TAIL}`, 'g'),
  new RegExp(`다음\\s*달\\s*\\d{1,2}\\s*일${DATE_TAIL}`, 'g'),
  /\d+\s*(?:일|주)\s*(?:뒤|후)(?:쯤)?(?:에는|에|엔)?/g,
  // D-844 '오늘 중으로 · 오늘 안에 · 내일 내로' — 기한 말까지 뗀다('중으로 견적서 보내기' 로 남던 것)
  new RegExp(`(?:오늘|내일|모레|글피)(?:\\s*(?:중으로|중에|안으로|안에|내로|내에))?${DATE_TAIL}`, 'g'),
  /(?:매일|날마다)\s*(?:고정)?(?:으로|로|은|는|에)?/g,
]
const TARGET_STRIP = /(?:내\s*|개인\s*|업무\s*)?(?:일정|할\s*일|할일|스케줄|달력|캘린더|투두)(?:\s*목록|\s*표)?(?:에다가|에다|에도|에는|에|으로|로)?/g
const COMPANY_STRIP = /(?:내|우리)\s*회사\s*(?:일|업무)?(?:으로|로|에|은|는)?/g
const FILLER = /(?:^|\s)(?:좀|그거|이거|저거|그리고|일단|어+|음+|그+|아+|뭐냐|있잖아|하나만|하나|그냥|막|뭐|이제|혹시|그러니까|그니까|알겠지|알았지|알지|응|네|듣고\s*있어\??)(?=\s|$)/g
const CUE_WORDS = /(?:^|\s)(?:요렇게|이렇게|이런\s*식으로|이걸로)(?=\s|$)/g
// D-847 '2시간 뒤 · 미팅 1시간' 의 '시간' 은 시각이 아니다('2시 간 뒤' 로 쪼개지던 것)
const TIME = /(오전|오후|아침|저녁|낮|밤|새벽)?\s*(\d{1,2})\s*시(?!간)(?:\s*(반|\d{1,2}\s*분))?(?:\s*정각)?(?:으로|로|에|부터|까지|쯤)?/
/** D-847 시각 두 개로 말한 동안 — '3시부터 5시까지 · 3~5시 · 오후 2시에서 4시 사이'(앞 시각만 떼고 뒤가 '5시까지' 로 남던 것) */
const TIME_RANGE =
  /(오전|오후|아침|저녁|낮|밤|새벽)?\s*(\d{1,2})\s*(?:시(?!간))?(?:\s*(반|\d{1,2}\s*분))?\s*(?:부터|에서|~|∼|-|–)\s*(?:(오전|오후|아침|저녁|낮|밤|새벽)\s*)?(\d{1,2})\s*시(?!간)(?:\s*(반|\d{1,2}\s*분))?\s*(?:까지|사이(?:에)?)?/
/** "그거는 B 내용으로" — 앞 줄에 붙이는 말 */
const REF_NOTE = /^(?:그거|이거|저거|그건|이건|그것|이것|거기|그\s*일정|그\s*할\s*일|그\s*미팅|내용)(?:은|는|에는|엔)?\s+(.+)$/

/**
 * D-907 말로 여러 일정을 한꺼번에 — 대표(2026-12-14) "오늘 일정 좀 넣어 줘. 일단 오후 5시 반에 회사 전체 회의 갈 거고, 그다음에 뭐였더라?
 * 오후 7시에 교육이고, 9시에는 그 저걸로 갈 거야. 저 운동하러 갈 거야. 이거 3개 다 개인 일정이니까 개인 일정 넣어 줘" 가
 * 받아 적힌 말 그대로 한 줄 + '볼래' 한 줄로 들어갔다 → 시각마다 한 줄 · 군말 떼기 · 혼잣말 물음 · '그 저걸로' 는 다음 말 · 앞 시각의 오후 잇기 · '3개 다 개인 일정' 은 모두에.
 */
/** 혼잣말 · 되묻는 말 — 일정 사이를 끊는 자리(쉼표)로 바꾼다(물음표 때문에 묻는 말로 읽혀 통째로 빠지던 것) */
const SELF_TALK =
  /(?:(?:그\s*)?다음(?:에|엔)?(?:는|은)?\s*)?(?:뭐(?:였|이었)?(?:더라|드라)|뭐였지|뭐였나|뭐\s*있(?:더라|었지|었더라|고\s*있지))\s*\?*|(?:그\s*)?다음(?:에|엔)?(?:는|은)?\s*뭐\s*있지\s*\?*|어디\s*보자\s*\?*|(?:^|\s)있고\s*있지\s*\?*/g
export const dropSelfTalk = (t: string): string => String(t ?? '').replace(SELF_TALK, ', ').replace(/\s*,\s*(?:,\s*)+/g, ', ')

/** 받아 적힌 말의 꼬리 · 군말 — 할 일 이름에는 필요 없다('회사 전체 회의 가야 되는 거고' → '회사 전체 회의') */
const SPOKEN_STRIP: readonly RegExp[] = [
  // '그다음 · 다음에 · 담에' 만('다음 약속 · 다음 주' 의 '다음' 은 내용이다)
  /(?:^|\s)(?:그\s*다음(?:에|엔)?|다음(?:에|엔)|담에)(?:는|은)?(?=\s|$)/g,
  /(?:^|\s)(?:그리고\s*나서|그\s*뒤에|그\s*후에|이후에|마지막으로|끝으로|첫\s*번째로?|두\s*번째로?|세\s*번째로?)(?=\s|$)/g,
  /\s*(?:가야|해야|있어야|봐야|들러야|만나야)\s*(?:되는|하는|될|할|되고|하고|돼서|돼|되|해|함)?\s*(?:거고|거야|거지|거예요|건데|거)?(?=\s|$)/g,
  /\s*(?:갈|할|볼|올|있을|들를|하러\s*갈)\s*(?:거고|거야|거예요|거지|건데|겁니다|예정이고|예정이야|예정이에요)(?=\s|$)/g,
  // 말을 잇는 '있고 · 있지' 만 — '…할 수 있어' 의 '있' · 말끝 '있다' 는 남긴다('다시 고칠 수 있다')
  /(?:^|(?<!수)\s)(?:있고|있지|있어|있음|있는데|있거든|있어요)(?=\s|$)/g,
  /(?:^|\s)(?:한\s*번|한번)(?=\s|$)/g,
  /\s*(?:넣어|적어|올려|잡아)?\s*(?:볼래|봐\s*줘|봐줘)(?=\s|$)/g,
  /(?:^|\s)(?:이거|그거|이것|그것)?\s*(?:\d+|한|두|세|네|다섯|여섯)\s*(?:개|가지|건)\s*(?:다|모두|전부)?(?=\s|$)/g,
  // '둘 다 업무로 · 다 업무로' — 종류를 다시 말한 꼬리(업무는 기본)
  /(?:^|\s)(?:둘|셋|넷)?\s*(?:다|모두|전부)\s*업무(?:로|으로)?(?=\s|$)/g,
  /(?:^|\s)(?:둘|셋|넷)(?:\s*다)?(?=\s|$)/g,
  /(?:^|\s)(?:이니까|이고|이야|이에요|예요|이거든|이라서|니까)(?=\s|$)/g,
  /(?:^|\s)(?:그\s*)?(?:저걸로|그걸로|저거로|그거로|저것|저거|저)(?=\s|$)/g,
]
/** 받아 적힌 말의 꼬리를 뗀다 — 낱말 끝('교육이고' · '운동하러')도 */
export function dropSpoken(raw: string): string {
  let t = ` ${String(raw ?? '')} `
  for (let i = 0; i < 2; i += 1) for (const re of SPOKEN_STRIP) t = t.replace(re, ' ')
  t = t
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/^(\S{2,}?)(?:이고|이야|이에요|이니까|이거든|이라서)$/, '$1').replace(/^(\S+?)하러$/, '$1'))
    .join(' ')
    // 말을 잇는 '…고' — '점심 먹고' → '점심' · '한솔테크 가고' → '한솔테크 가기' · '운동하고' → '운동'
    .replace(/\s먹고$/, '')
    .replace(/(\S{2,}?)하고$/, '$1')
    .replace(/\s(가|오|들르|들리|만나|받|보내|챙기)고$/, ' $1기')
  return t.replace(/(?:^|\s)(?:다|모두|전부)$/, '').replace(/\s+/g, ' ').trim()
}

/** 할 일이 아닌 꼬리만 남은 줄('볼래' · '해' · '이야') */
const JUNK_ITEM = /^(?:볼래|봐|해|해줘|줘|주세요|부탁해|부탁|할래|넣어|넣어줘|이야|이고|있지|있고|한번|다|그래|응|네|오케이|ok|이니까|거야|거고|저|그|이|다시|한번더|또)$/i

/**
 * D-913 쉼표 · 시각 없이 이어 말한 목록 — '견적서 보내기 계약서 검토 세금계산서 발행 · 은행 가기 서류 정리 대표님 통화'.
 * 일 낱말(보내기 · 검토 · 발행 · 통화 …)로 끝나는 마디가 셋 넘게 이어지고 마지막 낱말도 일 낱말일 때만 나눈다(둘이면 '미팅 준비 자료 정리' 처럼 한 일일 수 있다).
 * 일 낱말이 붙어 있거나('서류 검토 요청') · 잇는 말('후 · 하고 · 및')이 있으면 나누지 않는다. 나눈 줄은 판에서 한 번 누르게(split).
 */
const LIST_ACT = /(?:하기|보내기|받기|만들기|챙기기|넣기|올리기|쓰기|내기|가기|확인|요청|준비|제출|작성|검토|정리|연락|전화|미팅|방문|신청|등록|발급|발행|납부|신고|발송|회의|상담|통화|예약|결제|청구|입금|이체|정산|계약|점검|수정|공유|보고|안내|접수|처리|회신)$/
const LIST_JOIN = /^(?:후|뒤|다음|전|및|하고|그리고|또는|이나|나|에|에서|로|으로|을|를|의|위해|위한|관련|겸)$/
export function splitBareList(content: string): string[] | null {
  const words = String(content ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  if (words.length < 6 || words.some((w) => LIST_JOIN.test(w) || /[,·/]/.test(w))) return null
  const ends = words.map((w, i) => (LIST_ACT.test(w) ? i : -1)).filter((i) => i >= 0)
  if (ends.length < 3 || ends[ends.length - 1] !== words.length - 1) return null
  let prev = -1
  for (const e of ends) {
    if (e - prev < 2) return null
    prev = e
  }
  return ends.map((e, i) => words.slice(i ? ends[i - 1] + 1 : 0, e + 1).join(' '))
}
/** 넣으라는 말 앞이 그런 목록인가(일정 · 날짜 낱말 없이 '견적서 보내기 계약서 검토 세금계산서 발행 넣어 줘') */
function bareListOrder(t: string): boolean {
  if (!/(?:넣어|추가해|적어|올려)\s*(?:줘요|줘|주세요|줄래)\s*[.!~]*$/.test(t)) return false
  const body = t.replace(VERB_END, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').trim()
  return splitBareList(body) !== null
}

/** 시각 자리(동안 '3시~5시' 는 한 덩어리) */
function clockSpans(s: string): { start: number; end: number }[] {
  const spans: { start: number; end: number }[] = []
  const add = (re: RegExp) => {
    const g = new RegExp(re.source, 'g')
    for (let m = g.exec(s); m; m = g.exec(s)) {
      if (!m[0]) {
        g.lastIndex += 1
        continue
      }
      const lead = m[0].length - m[0].trimStart().length
      const start = m.index + lead
      const end = m.index + m[0].length
      if (!spans.some((x) => start < x.end && end > x.start)) spans.push({ start, end })
    }
  }
  add(TIME_RANGE)
  add(TIME)
  return spans.sort((a, b) => a.start - b.start)
}

/** 시각이 둘 넘게 든 덩어리를 시각마다 한 줄로 — 시각이 앞이면('5시 반 회의 7시 교육') 시각 앞에서, 뒤면('회의 5시 반 교육 7시') 시각 뒤에서 끊는다 */
function splitAtClocks(piece: string): string[] {
  const spans = clockSpans(piece)
  if (spans.length < 2) return [piece]
  let head = ` ${piece.slice(0, spans[0].start)} `
  for (const re of DATE_STRIP) head = head.replace(re, ' ')
  head = dropSpoken(head.replace(TARGET_STRIP, ' ').replace(VERB_END, ' ').replace(FILLER, ' '))
  const timeFirst = head.replace(/[\s,.?!]/g, '').length === 0
  // 시각 바로 앞의 날짜 말('… 화요일 2시 한솔테크 방문')은 그 시각의 줄로 — 앞 줄에 붙어 날짜가 틀리던 것
  const cuts = timeFirst
    ? spans.slice(1).map((x, i) => {
        const from = spans[i].end
        const m = DATE_BEFORE.exec(piece.slice(from, x.start))
        return m ? from + m.index : x.start
      })
    : spans.slice(0, -1).map((x) => x.end)
  const out: string[] = []
  let from = 0
  for (const c of cuts) {
    out.push(piece.slice(from, c))
    from = c
  }
  out.push(piece.slice(from))
  return out.map((x) => x.trim()).filter(Boolean)
}

/** 시각 바로 앞의 날짜 말 */
const DATE_BEFORE = /(?:(?:다다음|다음|이번)\s*주\s*)?(?:[월화수목금토일]요일|오늘|내일|모레|글피|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*일)(?:에는|에|은|는|엔)?\s*$/
/** '운동이랑 식사는 개인 일정이야' — 이름을 대고 붙인 종류(그 줄에만) */
const KIND_NAMED = /((?:[가-힣A-Za-z0-9]+\s*(?:이랑|랑|하고|와|과|,)\s*)*[가-힣A-Za-z0-9]+?)(?:은|는)\s*(개인\s*(?:일정|일)|(?:내|우리)\s*회사\s*(?:일|업무)?)(?:이야|이에요|예요|이니까|이고|으로|로|에)?/
const POINT_ALL = /^(?:이거|그거|이것|그것|이건|그건|이것들|그것들|얘네|걔네|전부|모두|다)$/
/** '3개 다 개인 일정 · 다 내 회사 일로' — 말 전체가 모두에 붙인 종류 */
const ALL_KIND = /(?:(?:\d+|한|두|세|네|다섯|여섯)\s*(?:개|가지|건)\s*(?:다|모두|전부)?|(?:^|\s)(?:다|모두|전부))\s*(?:다\s*)?(개인\s*(?:일정|일)|(?:내|우리)\s*회사\s*(?:일|업무)?)/

/** 때 말 없는 시각('9시')이 앞 시각이 오후 · 저녁이고 더 늦으면 같은 때 말을 붙인다('오후 7시 … 9시' → '오후 9시') */
const TIME_HEAD = /^(?:(오전|오후|아침|저녁|낮|밤|새벽)\s)?(\d{1,2})시/

/** 덩어리 안에서 할 일 하나씩 — 쉼표 · 그리고 · 또 · '…하고 ' · '…이랑 ' */
function splitItems(segment: string): string[] {
  // D-907 시각이 여럿이면 시각이 줄을 가른다 — '하고 · 이랑 · 랑' 으로는 끊지 않는다('4시에 대표님이랑 통화' 가 두 줄이 되던 것)
  const multi = clockSpans(segment).length >= 2
  return (multi ? segment : segment.replace(/(\S)(?:하고|이랑|랑)\s+/g, '$1|'))
    .split(/[,·|]|\s(?:그리고|또|그다음에|그\s*다음에?|다음으로)\s/)
    .map((s) => s.trim())
    .filter(Boolean)
    // D-907 한 덩어리에 시각이 여럿이면 시각마다 한 줄('오후 5시 반 회사 전체 회의 오후 7시 교육 9시 운동' 이 한 줄로 들어가던 것)
    .flatMap(splitAtClocks)
}

/** 글 끝 · 앞의 토씨 · 이음말 떼기 */
function trimParticles(s: string): string {
  let t = s.trim()
  for (let i = 0; i < 3; i += 1) {
    t = t
      // D-826 '금요일까지 제안서 보내기' — 날짜를 떼고 남은 '까지' 가 내용 앞에 붙던 것
      .replace(/^(?:은|는|에|에는|에서|도|까지는|까지|그리고|또)\s+/, '')
      .replace(/\s*(?:해\s*(?:줘요|줘|주세요|줄래)|하는\s*걸로|으로\s*해|로\s*해)$/, '')
      // '라고' 는 남긴다 — '약 먹으라고' · '은행 가라고' 는 todoCore 가 '약 먹기' · '은행 가기' 로(D-763)
      .replace(/\s*(?:을|를|은|는|이|가|으로|로|에|도|이랑|랑|하고|해서|해|이라고)$/, (m: string, offset: number, all: string) => (keepTail(all.slice(0, offset + m.length)) ? m : ''))
      .trim()
  }
  return t
}

/**
 * D-914 낱말 자체가 토씨 글자로 끝나는 것은 떼지 않는다 — '내일 휴가 넣어 줘' 가 '휴' 가 되어 통째로 빠지고 · '인사 평가' 가 '인사 평' 으로 들어가던 것(예전부터).
 * 붙은 토씨('회의가 · 미팅이')와 낱말을 글자만으로 가를 수 없어, 흔한 낱말만 남긴다.
 */
const KEEP_TAIL =
  /(?:휴가|평가|요가|단가|물가|대가|원가|정가|시가|주가|부가|추가|참가|증가|특가|고가|저가|할인가|판매가|공급가|견적가|매매가|분양가|전문가|작가|화가|국가|건강|아이|차이|사이|나이|오이|종이|놀이|어린이|고양이|정리|처리|관리|수리|요리|자리|소리|우리|거리|도로|경로|진로|통로|미로|제도|정도|속도|지도|태도|용도|한도|연도|진도|시도|보도|매도|수도|포도|난이도|만족도|인지도|마을|가을|노을|하늘)$/
const keepTail = (upTo: string): boolean => KEEP_TAIL.test(upTo.replace(/\s+$/, ''))

/** "B(하는) 내용" → "B" — 내용 말이 없으면 그대로 */
function noteOf(s: string): string {
  const m = /^(.+?)\s*(?:이라는|라는|하는|한|이란)?\s*내용(?:으로|로|이야|이에요)?$/.exec(trimParticles(s))
  return trimParticles(m ? m[1] : s)
}

/** 끝이 '도 · 을' 로 끝나는 낱말(떼면 안 되는 것) */
const KEEP_DO = /(?:정도|제도|속도|지도|태도|용도|강도|각도|온도|습도|한도|연도|년도|시도|포도|인도|보도|매도|진도|고도|경도|빈도|밀도|농도|난이도|만족도|인지도|수도|부도|도도)$/
const KEEP_EUL = /(?:마을|가을|고을|노을)$/
/** 'X 가라고' 처럼 움직임 말 + 라고 → 'X 가기' */
const VERB_STEMS = new Set(['쓰', '가', '오', '자', '보내', '사', '타', '끝내', '챙기', '마시', '내', '쉬', '보', '나가', '들르', '부치', '맡기', '받', '찾', '읽', '먹', '씻'])

/** 같은 말이 붙어 되풀이되면 하나로 — '저녁 운동 저녁 운동' → '저녁 운동' */
function dedupeRepeats(words: string[]): string[] {
  const w = [...words]
  for (let changed = true; changed; ) {
    changed = false
    for (let n = Math.floor(w.length / 2); n >= 1 && !changed; n -= 1) {
      for (let i = 0; i + 2 * n <= w.length; i += 1) {
        if (w.slice(i, i + n).join(' ') === w.slice(i + n, i + 2 * n).join(' ')) {
          w.splice(i + n, n)
          changed = true
          break
        }
      }
    }
  }
  return w
}

/** 낱말 끝 토씨(도 · 을 · 를 · 에) — 할 일 이름에는 필요 없다 */
export function dropWordParticle(word: string): string {
  if (word.length < 3) return word
  if (/도$/.test(word) && !KEEP_DO.test(word)) return word.slice(0, -1)
  if (/(?:을|를)$/.test(word) && !KEEP_EUL.test(word)) return word.slice(0, -1)
  if (/(?:에는|에서)$/.test(word)) return word.slice(0, -2)
  if (/[에엔]$/.test(word) && !/(?:모레|어제|아래|위에)$/.test(word)) return word.slice(0, -1)
  return word
}

/** '…하라고 · …으라고 · …라고' 를 할 일 이름으로 — '운동하라고' → '운동' · '약 먹으라고' → '약 먹기' */
function dropOrderEnding(t: string): string {
  return t
    // D-918 '이번 주 정리해 달라고 (알려 줘)' → '이번 주 정리'(예전에는 '정리해 달' 이 남았다)
    .replace(/(\S+?)\s*해\s*(?:달라고|달래)$/, '$1')
    .replace(/\s*(?:이|가)?\s*있다고$/, '')
    .replace(/\s*(?:을|를)?\s*하라고$/, '')
    .replace(/(\S+?)하라고$/, '$1')
    .replace(/(\S+?)으라고$/, '$1기')
    .replace(/(\S+?)라고$/, (_all, stem: string) => (VERB_STEMS.has(stem.slice(-2)) || VERB_STEMS.has(stem.slice(-1)) ? `${stem}기` : stem.replace(/이$/, '')))
    .replace(/\s*(?:해야\s*(?:돼|되|함|해)|할\s*것|하기로|하자고|하래)$/, '')
    .replace(/(\S+?)하는\s*(?:거|것)$/, '$1')
    .trim()
}

/**
 * D-763 할 일 글에서 핵심만 — 군말 · 되풀이 · 시키는 말을 떼고, "… 이렇게" 로 짚어 준 말이 있으면 그 말.
 * '저녁에 운동도 하라고 저녁 운동 이렇게' → '저녁 운동'
 */
export function todoCore(raw: string): string {
  let t = ` ${String(raw ?? '').trim().replace(LEAD_FILLER, '')} `.replace(/\s+/g, ' ')
  // '…하라고 알려 줘' — 알려 달라는 말은 떼고 할 일만
  t = t.replace(/\s*(?:알려|말해|챙겨|리마인드\s*해)\s*(?:줘요|줘|주세요|줄래)?\s*$|\s+알림\s*(?:해\s*)?(?:줘요|줘|주세요)?\s*$/, ' ')
  // "… X 이렇게(이런 식으로 · 이걸로)" — 마지막에 짚은 말을 쓴다
  const cue = CUE.exec(t.trim())
  if (cue && cue[1].trim()) {
    const parts = cue[1].split(/\s(?:그리고|그래서|그냥|아니)\s|(?:하라고|으라고|이라고|라고|하고|해서)(?:\s|$)|[,]/).map((x) => x.trim()).filter((x) => x.replace(/\s/g, '').length >= 2)
    if (parts.length) t = ` ${parts[parts.length - 1]} `
  }
  t = t.replace(CUE_WORDS, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').trim()
  t = dropOrderEnding(trimParticles(t))
  const words = dedupeRepeats(t.split(' ').filter(Boolean).map(dropWordParticle))
  return trimParticles(words.join(' ')).replace(/\s+/g, ' ').trim()
}

/** 할 일 적기 칸 — 말로 받아 적은 글이면(시키는 말 · 군말이 있으면) 핵심만, 아니면 적은 그대로 */
export function spokenTodoCore(text: string): string {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  const spoken = LEAD_FILLER.test(t) || new RegExp(VERB_END.source).test(t) || /(?:이렇게|하라고|으라고)(?:\s|$)/.test(t)
  if (!spoken) return t
  const items = todoCommand(t, '2000-01-01')
  const core = items?.length ? items.map((i) => i.content).join(' · ') : todoCore(t.replace(VERB_END, ' ').replace(TARGET_STRIP, ' '))
  return core.replace(/\s/g, '').length >= 2 ? core : t
}

/** D-764 앞 군말 떼기('듣고 있어? …' · '비서야 …') — 할 일 끝내기 · 미루기(todoEdit)도 같은 규칙 */
export const dropLeadFiller = (t: string): string => String(t ?? '').replace(LEAD_FILLER, '')
/** D-764 날짜 말 · 할 일 낱말 · 군말 떼기 — 남은 낱말로 할 일을 찾는다(todoEdit) */
export function stripTodoWords(t: string): string {
  let s = ` ${t} `
  for (const re of DATE_STRIP) s = s.replace(re, ' ')
  return s.replace(TARGET_STRIP, ' ').replace(FILLER, ' ').replace(CUE_WORDS, ' ').replace(/\s+/g, ' ').trim()
}

function cleanItem(raw: string): { content: string; time: string } {
  let t = ` ${raw} `
  const range = TIME_RANGE.exec(t)
  const tm = range ? null : TIME.exec(t)
  let time = ''
  if (range) {
    const part = (h: string, m?: string) => `${Number(h)}시${m ? ` ${m.replace(/\s/g, '')}` : ''}`
    time = `${range[1] ? `${range[1]} ` : ''}${part(range[2], range[3])}~${range[4] ? `${range[4]} ` : ''}${part(range[5], range[6])}`
    t = t.replace(range[0], ' ')
  }
  if (tm) {
    time = `${tm[1] ? `${tm[1]} ` : ''}${Number(tm[2])}시${tm[3] ? ` ${tm[3].replace(/\s/g, '')}` : ''}`
    t = t.replace(tm[0], ' ')
  }
  // D-837 느슨한 날짜 말('20일 · 월말 · 주말')은 그 말로 날짜를 읽었을 때만 내용에서 뗀다 — 분명한 날짜 말이 따로 있으면 내용이다('내일 월말 결산 준비')
  if (!STRONG_DATE.test(t)) {
    if (LOOSE_DATE.test(t)) t = t.replace(new RegExp(`(?:${LOOSE_DATE.source})(?:날)?(?:쯤)?(?:에는|에|까지|은|는|엔)?`, 'g'), ' ')
    // D-844 느슨한 기한 말('이번 주 안에 · 다음 달에 · 3월에')은 다른 날짜 말이 하나도 없을 때만 날짜로 읽힌다 — 그때만 뗀다
    else t = t.replace(new RegExp(`(?:${SOFT_DATE.source})(?:에는|에|까지|엔)?`, 'g'), ' ')
  }
  for (const re of DATE_STRIP) t = t.replace(re, ' ')
  t = t.replace(TARGET_STRIP, ' ').replace(COMPANY_STRIP, ' ').replace(VERB_END, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ')
  // D-907 받아 적힌 말의 꼬리('가야 되는 거고 · 있고 있지 · 한번 넣어 볼래 · 3개 다')
  t = trimParticles(dropSpoken(t))
  // "A 는 B 내용으로" → "A — B"
  const note = /^(.+?)(?:은|는)\s+(.+?\s*내용(?:으로|로|이야|이에요)?)$/.exec(t)
  const content = (note ? `${todoCore(note[1])} — ${noteOf(note[2])}` : todoCore(t)).replace(/^['"‘“]|['"’”]$/g, '').trim()
  return { content, time }
}

/**
 * D-908 반복 할 일 말 — '매주 월요일 아침에 미수금 정리하라고 알려 줘 · 월요일마다 · 2주마다 금요일 · 매달 25일에 급여 이체 · 매월 말일'.
 * 예전에는 '매주 아침 미수금 정리' 한 줄이 한 번만 들어갔다. 일정 화면의 반복(D-139 repeatDates)과 같은 날짜로 날마다 한 줄.
 * 몇 번은 말한 대로('12번 · 3달 동안 · 연말까지') · 안 말하면 매주 · 2주마다는 석 달 · 매월은 1년(판에서 고친다).
 * 매월 날짜 마감(업무)이 주말 · 공휴일이면 그 전 평일로(일정 화면 기본과 같다) · 요일을 말한 매주 · 개인 일정은 그대로.
 */
const REPEAT_WEEK = /(?:매\s*주|주\s*마다|(?:일|1)\s*주일(?:에|마다)\s*(?:한|1)\s*번|주\s*(?:1\s*회|(?:한|1)\s*번)|[월화수목금토일]요일\s*마다)/
const REPEAT_BIWEEK = /(?:격주|(?:2|두|이)\s*주\s*(?:마다|에\s*(?:한|1)\s*번|간격))/
const REPEAT_MONTH = /(?:매\s*달|매\s*월|달\s*마다|(?:한|1)\s*달(?:에|마다)\s*(?:한|1)\s*번|월\s*(?:1\s*회|(?:한|1)\s*번))/
/** 반복을 말했는가 */
export const REPEAT_SAID = new RegExp(`${REPEAT_BIWEEK.source}|${REPEAT_WEEK.source}|${REPEAT_MONTH.source}`)
/** 반복 말 떼기 — '월요일마다' 의 요일은 남긴다(날짜 읽기 · DATE_STRIP 이 쓴다) */
const REPEAT_STRIP: readonly [RegExp, string][] = [
  [/([월화수목금토일]요일)\s*마다(?:에는|에|는)?/g, '$1'],
  [/(?:매\s*주|매\s*달|매\s*월)(?:\s*마다)?(?:에는|에|은|는|씩)?/g, ' '],
  [/격주(?:로|마다|에)?/g, ' '],
  [/(?:2|두|이)\s*주\s*(?:마다|에\s*(?:한|1)\s*번(?:씩)?|간격(?:으로)?)(?:에는|에)?/g, ' '],
  [/(?:(?:일|1)\s*주일|(?:한|1)\s*달)(?:에|마다)\s*(?:한|1)\s*번(?:씩)?/g, ' '],
  [/(?:주|월)\s*(?:한|1)\s*번(?:씩)?/g, ' '],
  [/(?:주|달)\s*마다(?:에는|에)?/g, ' '],
  [/(?:주|월)\s*1\s*회(?:씩)?/g, ' '],
  [/(?<!(?:주|월|달에|주일에|주일마다)\s*)(\d{1,2})\s*(?:번|회)(?:\s*만)?(?:씩)?(?:\s*(?:반복(?:해서|으로)?|정도))?(?=\s|$)/g, ' '],
  [/(\d{1,2})\s*(?:주|달|개월)\s*(?:동안|간)/g, ' '],
  [/(?:연말|올해\s*말|올해)\s*까지/g, ' '],
  [/(?:다음\s*주|담주|이번\s*주|다음\s*달|담달|이번\s*달|오늘|내일|모레)\s*부터/g, ' '],
  [/반복(?:해서|으로|해)?(?=\s|$)/g, ' '],
]
/** 안 말했을 때 몇 번 — 매주 · 2주마다는 석 달, 매월은 1년 */
const REPEAT_DEFAULT: Record<TodoRepeatEvery, number> = { weekly: 12, biweekly: 6, monthly: 12 }

/** 말 → 반복(없으면 null) · 반복 말을 뗀 글 */
export function repeatOfTalk(piece: string, start: string): { repeat: TodoRepeat; rest: string } | null {
  const t = String(piece ?? '')
  if (!REPEAT_SAID.test(t)) return null
  // '두 달마다 · 3달마다' 는 매달이 아니다 — 없는 반복이라 한 줄로 둔다
  if (/(?:두|세|석|네|넉|다섯|여섯|(?<!\d)[2-9]|1\d)\s*달\s*마다|격월/.test(t)) return null
  const every: TodoRepeatEvery = REPEAT_BIWEEK.test(t) ? 'biweekly' : REPEAT_MONTH.test(t) && !REPEAT_WEEK.test(t) ? 'monthly' : 'weekly'
  let count = REPEAT_DEFAULT[every]
  const times = /(?<!(?:주|월|달에|주일에|주일마다)\s*)(\d{1,2})\s*(?:번|회)(?!\s*째)/.exec(t)
  const span = /(\d{1,2})\s*(주|달|개월)\s*(?:동안|간)/.exec(t)
  if (times) count = Number(times[1])
  else if (span) {
    const n = Number(span[1])
    const weeks = span[2] === '주' ? n : Math.round((n * 52) / 12)
    count = every === 'monthly' ? (span[2] === '주' ? Math.max(1, Math.round(n / 4)) : n) : every === 'biweekly' ? Math.ceil(weeks / 2) : weeks
  } else if (/(?:연말|올해\s*말|올해)\s*까지/.test(t) && /^\d{4}-\d{2}-\d{2}$/.test(start)) {
    const end = `${start.slice(0, 4)}-12-31`
    count = repeatDates(start, every, REPEAT_MAX).filter((d) => d <= end).length || 1
  }
  count = Math.max(1, Math.min(REPEAT_MAX, count))
  let rest = ` ${t} `
  for (const [re, to] of REPEAT_STRIP) rest = rest.replace(re, to)
  return { repeat: { every, count }, rest: rest.replace(/\s+/g, ' ').trim() }
}

/**
 * D-944 그 달의 n번째 요일 — '매달 첫째 주 월요일 · 다음 달 둘째 주 화요일 · 마지막 주 금요일'.
 * 일정 화면의 반복(매주 · 2주마다 · 매월 같은 날)에는 없는 꼴이라 날짜마다 한 줄로 만든다(부르는 쪽이 늘 한 번 누르게).
 * 전에는 '월요일' 만 읽혀 다음 주 월요일 · 매달 그 날짜(21일)에 '첫째 주 월간 회의' 12줄이 바로 들어갔다.
 */
export const NTH_WEEKDAY = /(첫째|첫\s*번째|첫|둘째|두\s*번째|셋째|세\s*번째|넷째|네\s*번째|마지막)\s*(?:주|번째\s*주)\s*(?:의\s*)?([월화수목금토일])요일/
const NTH_STRIP = /(?:(?:매\s*달|매\s*월|달\s*마다|다음\s*달|담달|이번\s*달|이달)\s*)?(?:첫째|첫\s*번째|첫|둘째|두\s*번째|셋째|세\s*번째|넷째|네\s*번째|마지막)\s*(?:주|번째\s*주)\s*(?:의\s*)?(?:[월화수목금토일]요일)?(?:에는|에|마다)?/g
function nthWeekdayDates(piece: string, today: string, count: number): string[] | null {
  const m = NTH_WEEKDAY.exec(piece)
  if (!m) return null
  const n = /첫/.test(m[1]) ? 1 : /둘|두/.test(m[1]) ? 2 : /셋|세/.test(m[1]) ? 3 : /넷|네/.test(m[1]) ? 4 : -1
  const wd = WEEKDAY_OF[m[2]]
  let y = Number(today.slice(0, 4))
  let mo = Number(today.slice(5, 7))
  if (/(?:다음\s*달|담달)/.test(piece)) mo += 1
  const out: string[] = []
  for (let guard = 0; out.length < count && guard < 40; guard += 1) {
    if (mo > 12) {
      mo -= 12
      y += 1
    }
    const p2 = (x: number) => String(x).padStart(2, '0')
    let d: string
    if (n > 0) {
      const first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay()
      d = `${y}-${p2(mo)}-${p2(1 + ((wd - first + 7) % 7) + (n - 1) * 7)}`
    } else {
      const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate()
      const lastDow = new Date(Date.UTC(y, mo - 1, lastDay)).getUTCDay()
      d = `${y}-${p2(mo)}-${p2(lastDay - ((lastDow - wd + 7) % 7))}`
    }
    if (d >= today) out.push(d)
    mo += 1
  }
  return out
}

/** 매월 마감(업무)을 당길 쉬는 날 — 공휴일 표(주말은 repeatDates 가 본다) */
function holidaySet(from: string): ReadonlySet<string> {
  const y = Number(from.slice(0, 4))
  return new Set([y, y + 1, y + 2].flatMap((yy) => (KR_PUBLIC_HOLIDAYS[yy] ?? []).map((h) => h.date)))
}

/** '월요일하고 목요일 · 월 · 수 · 금요일' → '월수목요일'(한 덩어리로 묶었다가 expandDays 가 요일마다 한 줄로) */
const DAY_LIST = /([월화수목금토일])(?:요일)?((?:\s*(?:하고|이랑|랑|과|와|,|·|및)\s*[월화수목금토일](?:요일)?)+)(?=요일)/g
const DAY_BARE = /(?<![가-힣])([월화수목금토일])((?:\s*[,·]\s*[월화수목금토일]|\s+[월화수목금토일])+)(?![가-힣])(?:\s*요일)?/g
const DAY_SPACED = /(?<![가-힣])([월화수목금토일])((?:\s+[월화수목금토일])+)요일/g
const joinDays = (seg: string): string => {
  let t = seg.replace(DAY_LIST, (all, first: string, rest: string) => (/요일/.test(all) || /[,·]/.test(rest) ? `${first}${rest.replace(/[^월화수목금토일]/g, '')}` : all))
  t = t.replace(DAY_SPACED, (_a, first: string, rest: string) => `${first}${rest.replace(/[^월화수목금토일]/g, '')}요일`)
  // '화요일 목요일 10시 회의' — 요일을 띄어서만 이어 말한 것도(앞 요일 하나로만 들어가던 것)
  t = t.replace(/(?<![가-힣])([월화수목금토일])요일((?:\s+[월화수목금토일]요일)+)(?![가-힣])/g, (_a, first: string, rest: string) => `${first}${rest.replace(/요일/g, '').replace(/[^월화수목금토일]/g, '')}요일`)
  // '매주 월, 수, 금 수영' — 반복을 말했을 때만(요일 없이 한 글자씩은 '월 · 일' 과 헷갈린다)
  if (REPEAT_SAID.test(t)) t = t.replace(DAY_BARE, (_a, first: string, rest: string) => `${first}${rest.replace(/[^월화수목금토일]/g, '')}요일`)
  return t
}
function expandDays(piece: string): string[] {
  const m = /([월화수목금토일]{2,7})요일/.exec(piece)
  if (!m) return [piece]
  return [...new Set(m[1].split(''))].map((d) => piece.replace(m[0], `${d}요일`))
}

/** 넣을 날짜들 — 매일이면 [] · 반복이면 날마다 · 아니면 그날 하나 */
export function todoDates(it: Pick<TodoCommandItem, 'date' | 'daily' | 'repeat' | 'kind'>, today: string): string[] {
  if (it.daily) return []
  const start = it.date || today
  if (!it.repeat) return [start]
  const skip = it.repeat.every === 'monthly' && it.kind !== 'personal'
  return repeatDates(start, it.repeat.every, it.repeat.count, { skipOff: skip ? holidaySet(start) : null, notBefore: today })
}

/** '매주 · 12번' — 판 · 넣은 뒤 */
export const repeatLabel = (r: TodoRepeat): string => `${REPEAT_LABEL[r.every]} · ${r.count}번`

/** 요일을 말한 매주 · 2주마다가 오늘이 그 요일이면 오늘부터(날짜 읽기는 '월요일' 을 다음 주 월요일로 읽는다) */
const WEEKDAY_OF: Record<string, number> = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 }

/**
 * D-955 '12월 24일부터 26일까지 휴가 · 다음 주 월요일부터 수요일까지 출장' — 시작 날(이미 읽은 날)부터 끝 날까지 날마다 한 줄.
 * 전에는 시작 날 하루에 '26일까지 휴가' 한 줄만 들어갔다(달력 · 빈 시간 묻기가 나머지 날을 비어 있다고 봤다). 14일까지만 · 한 번 누르게(split).
 */
const UNTIL = /(?:(\d{1,2})\s*월\s*)?(\d{1,2})\s*일\s*까지|(?:(?:이번|다음)\s*주\s*)?([월화수목금토일])요일\s*까지/
function spanUntil(piece: string, content: string, start: string, today: string): { dates: string[]; start: string; content: string } | null {
  // '…부터 (끝 날)까지' — 끝 날은 '26일 · 1월 2일 · (다음 주) 수요일'
  const sp = /^(.*?)\s*부터\s*((?:(\d{1,2})\s*월\s*)?(\d{1,2})\s*일|(?:(?:이번|다음)\s*주\s*)?([월화수목금토일])요일)\s*까지/.exec(piece)
  if (!sp) return null
  // 시작 날 — '부터' 앞의 날짜 말(없거나 못 읽으면 이미 읽은 날)
  const head = dateOfTalk(sp[1], today) || start
  if (!head) return null
  const [sy, sm, sd] = head.split('-').map(Number)
  let end = ''
  if (sp[4]) {
    let y = sy
    let mo = sp[3] ? Number(sp[3]) : sm
    const d = Number(sp[4])
    if (!sp[3] && d < sd) mo += 1
    if (sp[3] && mo < sm) y += 1
    if (mo > 12) {
      mo -= 12
      y += 1
    }
    const real = new Date(Date.UTC(y, mo - 1, d))
    if (real.getUTCMonth() !== mo - 1 || real.getUTCDate() !== d) return null
    end = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  } else {
    const wd = WEEKDAY_OF[sp[5]]
    for (let i = 1; i <= 7; i += 1) {
      const c = addDays(head, i)
      if (weekdayOf(c) === wd) {
        end = c
        break
      }
    }
  }
  if (!end || end <= head) return null
  const dates: string[] = []
  for (let c = head; c <= end && dates.length <= 14; c = addDays(c, 1)) dates.push(c)
  if (dates.length > 14) return null
  // 할 일 글에 남은 끝 날 · '부터'(시작 날만 읽고 끝 날을 글에 남긴 꼴)는 뗀다
  const rest = content.replace(UNTIL, ' ').replace(/(?:^|\s)부터(?=\s|$)/, ' ').replace(/\s+/g, ' ').trim()
  return rest ? { dates, start: head, content: rest } : null
}
function repeatStart(piece: string, date: string, every: TodoRepeatEvery, today: string): string {
  // '다음 달부터 매달 25일' — 이번 달 날짜로 읽혔으면 다음 달로
  if (every === 'monthly') return /(?:다음\s*달|담달)\s*부터/.test(piece) && date.slice(0, 7) === today.slice(0, 7) ? repeatDates(date, 'monthly', 2)[1] ?? date : date
  // '다음 주부터 매주 화요일' — 이번 주 날짜로 읽혔으면 다음 주로
  if (/(?:다음\s*주|담주)\s*부터/.test(piece)) {
    const nextMon = addDays(today, 7 - ((weekdayOf(today) + 6) % 7))
    let d = date
    for (let i = 0; i < 2 && d < nextMon; i += 1) d = addDays(d, 7)
    return d
  }
  const wd = /(?:^|[^가-힣])?([월화수목금토일])요일/.exec(piece)
  if (!wd) return date
  // '다음 주 월요일부터' 처럼 주를 말했으면 읽은 날짜 그대로
  if (/(?:다음|이번|다다음)\s*주|담주/.test(piece)) return date
  if (weekdayOf(today) === WEEKDAY_OF[wd[1]] && date === addDays(today, 7)) return today
  return date
}

/**
 * D-806 시킨 말이 아닌 것 — 하지 말라는 말(넣지 마) · 해도 되냐 · 해야 하나 · 하는 법 · 이미 했다는 말(넣었어 · 넣어 놨어 · 추가했어).
 * 예전에는 '할 일 추가했어' 가 '추가했어' 라는 할 일을, '일정에 넣어도 돼' 가 '미팅 넣어 돼' 라는 할 일을 만들었다.
 * (내용에 든 부정 — '…하지 말기 일정에 넣어 줘' — 은 넣는 동사가 아니라 그대로 넣는다.)
 */
const NOT_ORDER =
  /(?:넣|적|올리|잡|추가하|등록하)지\s*(?:마|말)|(?:넣어|적어|올려|잡아|추가해|등록해)(?:도\s*(?:돼|되나|될까|괜찮)|야\s*(?:해|하나|할까|하는데|돼|되나|겠))|(?:추가|등록)\s*하는\s*(?:법|방법)|(?:넣는|적는|올리는)\s*(?:법|방법)|(?:넣었|적었|올렸|잡았|추가했|등록했|(?:넣어|적어|올려|잡아|추가해|등록해)\s*(?:놨|뒀|놓았|두었))(?:어요|어|다|음|네|습니다|는데|지)?\s*[.!~]*$/

/** '오늘 한 일 적어 줘 · 어제 한 일 정리해서 적어 줘' — 돌아보기 */
export const DID_LOOKBACK = /^(?:오늘|어제|그저께|그제|이번\s*주|지난\s*주)\s*(?:에\s*)?(?:한|했던)\s*(?:일|거|것)\s*(?:을|를|좀)?\s*(?:정리해서\s*)?(?:적어|써|올려)\s*(?:줘요?|주세요|줄래)\s*[.!~]*$/

const CLOCK_WORD = /(?:^|\s)\d{1,2}\s*시(?:\s*(?:반|\d{1,2}\s*분))?(?:에|까지|부터|쯤)?(?=\s)/

/** 이 말이 '할 일 넣어 줘' 인가(묻는 말 · 동사 없는 말은 아님) */
export function isTodoCommand(text: string): boolean {
  const t = String(text ?? '').replace(LEAD_FILLER, '').trim()
  if (t.length < 4) return false
  // D-763 '…하라고 알려 줘' 는 알림 할 일
  if (REMIND.test(t) && (DATE_WORD.test(t) || TOD_WORD.test(t) || TARGET.test(t) || REPEAT_SAID.test(t) || REL_SAID.test(t) || CLOCK_WORD.test(` ${t} `))) return true
  // D-918 '30분 뒤에 알려 줘 …' · '이따 5시에 ○○ 전화 알려 줘' — 시각을 말한 '알려 줘'
  if ((REL_SAID.test(t) && REMIND_TAIL.test(t) && !REMIND_ASK_NOT.test(t.replace(REL_TIME, ' ')) && !REMIND_JOINED.test(t)) || remindClockSaid(t)) return true
  // D-908 '매월 말일에 부가세 자료 정리 알려 줘' — 반복을 말한 '알려 줘' 는 알림 할 일(묻는 말 낱말이 없을 때만)
  if (REPEAT_SAID.test(t) && /(?:알려|알림|리마인드\s*해)\s*(?:줘|주세요|줄래)\s*[.!~]*$/.test(t) && !/(뭐|뭘|언제|얼마|몇|어디|누구|있어|있나|\?)/.test(t) && !NOT_ORDER.test(t)) return true
  if (!VERB.test(t) || QUESTION.test(t) || NOT_TODO_REGISTER.test(t) || NOT_ORDER.test(t)) return false
  // D-832 '오늘 한 일 적어 줘' 는 한 일을 돌아봐 달라는 말이다('한 일' 이라는 할 일을 만들지 않는다)
  if (DID_LOOKBACK.test(t)) return false
  // '일정 · 할 일' 낱말 · 날짜 말 · 'B 내용으로 올려 줘' 가운데 하나가 같이 있어야(동사만 있는 '새 업체 등록해 줘' 는 아님)
  // D-763 때 말(아침 · 저녁 · 오후)과 '등록해 줘' 도 — '저녁에 운동 등록해 줘'
  // '매일 스트레칭 고정해 줘' — 고정은 '매일' 과 같이 올 때만(D-752 매일 고정 할 일)
  if (/고정\s*해/.test(t) && !/(추가|넣어|잡아|적어|올려|등록)/.test(t)) return /매일|날마다/.test(t)
  // D-830 시각만 말해도('3시에 ○○ 통화 넣어 줘') 오늘 할 일 — '…다고 적어 줘' 같은 받아 적기는 아님
  if (CLOCK_WORD.test(t) && /(추가|넣어|잡아|올려)/.test(t) && !/[다라]고\s/.test(t)) return true
  // D-913 '견적서 보내기 계약서 검토 세금계산서 발행 넣어 줘' — 일 낱말 셋 넘게 이어 말한 목록이면 '일정' 낱말이 없어도 할 일 말
  if (bareListOrder(t)) return true
  // D-946 '점심 만 원 적어 줘 · 저녁 3만 원 적어 줘' 는 쓴 돈이다(때 낱말 '점심 · 저녁' 이 있어도 — 금액 + 적어 · 일정 낱말 없음)
  const moneyNote = /\d\s*(?:원|만\s*원|천\s*원|만원|천원)/.test(t) && /(적어|기록)/.test(t) && !/(일정|할\s*일|스케줄|시에|\d\s*시(?!간))/.test(t)
  return TARGET.test(t) || (!moneyNote && (DATE_WORD.test(t) || REPEAT_SAID.test(t) || /내용\s*(?:으로|로)/.test(t)) && /(추가|넣어|잡아|적어|올려)/.test(t)) || (!moneyNote && TOD_WORD.test(t) && /(추가|넣어|잡아|적어|올려|등록)/.test(t)) || softTodoSaid(t)
}

/**
 * D-942 느슨한 기한 + 넣으라는 말('이번 주 안에 견적서 보내기 넣어 줘 · 다음 주 중에 ○○ 방문 넣어 줘 · 이번 달 안에 부가세 정리 추가해 줘') —
 * 전에는 '일정 · 할 일' 낱말이 없다고 아무 일도 안 됐다(D-844 느슨한 기한 말만으로는 할 일 말로 보지 않는 것은 그대로 — 넣어 · 추가 · 잡아가 같이 있을 때만).
 * 날짜는 그 기한의 끝(날짜 읽기 그대로 — 이번 주 안에 = 이번 주 금요일)이라 길잡이가 판에서 한 번 누르게 한다.
 */
const SOFT_DEADLINE = /(?:이번\s*주|금주|다음\s*주|담주|이번\s*달|이달|다음\s*달|올해|금년)\s*(?:안에|안으로|내로|내에|중에|중으로)/
export const softTodoSaid = (t: string): boolean => SOFT_DEADLINE.test(t) && !STRONG_DATE.test(t) && /(추가|넣어|잡아)/.test(t) && !/(적어|기록|메모)/.test(t)

const kindOf = (s: string): TodoKind => (/개인\s*(?:일정|일|적)|개인적으로/.test(s) ? 'personal' : /(?:내|우리)\s*회사/.test(s) ? 'company' : 'work')
/** D-763 업체가 안 붙은 개인 일(운동 · 병원 · 가족 …)은 개인 일정으로 */
const PERSONAL_HINT = /(휴가|연차|반차|월차|병가|휴무|운동|헬스|필라테스|요가|산책|러닝|조깅|등산|수영|병원|치과|한의원|약\s*먹|가족|아이|애들|생일|기념일|장\s*보기|장보기|미용실|이발|데이트|부모님|어머니|아버지|엄마|아빠)/

/**
 * 말 → 넣을 할 일 줄. 할 일 말이 아니거나 넣을 글이 하나도 없으면 null(대화창이 보통 질문으로 다룬다).
 * today 는 YYYY-MM-DD(이 기기 날짜).
 */
/**
 * D-803 '새 할 일 내일 세무사 통화' · '할 일: 금요일 견적서 보내기' — 넣으라는 동사 없이 '새 할 일' · '할 일:' 로 시작하는 말.
 * 뒤에 두 낱말 넘게(또는 날짜 말) 이어질 때만 · 묻는 말('새 일정 뭐 있어')은 아님. 읽은 뒤에는 '… 할 일에 넣어 줘' 와 같은 길.
 */
const NEW_LEAD = /^(?:새\s*(?:할\s*일|할일|일정)\s*[:：]?|(?:할\s*일|할일|일정)\s*[:：])\s*(.+)$/
function leadTodo(src: string): string {
  const m = NEW_LEAD.exec(src)
  if (!m) return src
  const rest = m[1].trim()
  if (QUESTION.test(rest) || VERB.test(rest) || /(뭐|있어|있나|없어|어때|언제|몇)/.test(rest)) return src
  if (rest.split(' ').length < 2 && !DATE_WORD.test(rest)) return src
  return `${rest} 할 일에 넣어 줘`
}

/** D-930 '30분 전에 · 1시간 전에 알려 줘'(그 시각보다 앞서) — 분 · 시간만(하루 전은 아직) */
const REMIND_LEAD = /(?:(\d{1,3})\s*(분|시간)|(하루|1\s*일|이틀|2\s*일))\s*전에?\s*(?=(?:알려|알림|리마인드))/
/** D-932 앞서 알릴 때 말 — 1440 → '하루' · 2880 → '이틀' · 60 → '1시간' · 30 → '30분' */
export const leadWord = (lead: number): string => (lead >= 2880 ? '이틀' : lead >= 1440 ? '하루' : lead % 60 === 0 && lead > 0 ? `${lead / 60}시간` : `${lead}분`)
/** D-932 앞서 알릴 분 — 분 · 시간(180분까지) · 하루(1440) · 이틀(2880) */
export function leadOf(m: RegExpExecArray | null): number {
  if (!m) return 0
  if (m[3]) return /이틀|2/.test(m[3]) ? 2880 : 1440
  return Math.min(180, Number(m[1]) * (m[2] === '시간' ? 60 : 1))
}
/** '평일 · 평일마다 · 매주 평일' · '주말마다' — 요일 묶음 */
const WEEKDAYS_SAID = /(?:매주\s*)?평일(?:마다|에는|에)?\s+/
const WEEKEND_SAID = /(?:매주\s*)?주말마다\s+/

/**
 * D-918 '30분 뒤에 · 1시간 반 뒤에 · 2시간 후에 · 10분 있다가' → 그 시각('오후 3시 42분') — 지금 시각(하루 안의 분)을 알 때만.
 * 자정을 넘으면 '내일 오전 …'. '3시 30분 뒤' 의 '30분 뒤' 는 시각이 아니다(앞이 시각).
 */
const REL_TIME = /(?:(\d{1,2})\s*시간(?:\s*(반|(\d{1,2})\s*분))?|(?<!\d\s*시\s*)(\d{1,3})\s*분)\s*(?:만\s*)?(?:뒤|후|있다가|있다|이따가?)(?:에는|에|쯤)?(?=[\s,.!~]|$)/
export const REL_SAID = new RegExp(REL_TIME.source)
/** '이따 5시 · 있다가 9시' — 때 말 없는 시각이 지금보다 이르면 오후로(이따는 오늘 늦은 때) */
const LATER_CLOCK = /(?:좀\s*|조금\s*)?(?:이따가?|있다가)\s*(\d{1,2})\s*시(?!간)/
const clockText = (min: number): string => {
  const h = Math.floor(min / 60)
  const m = min % 60
  const hh = h > 12 ? h - 12 : h === 0 ? 12 : h
  return `${h < 12 ? '오전' : '오후'} ${hh}시${m ? ` ${m}분` : ''}`
}
export function withRelClock(text: string, nowMin?: number): string {
  if (nowMin === undefined || !Number.isFinite(nowMin)) return text
  const now = Math.max(0, Math.min(1439, Math.floor(nowMin)))
  return text
    .replace(new RegExp(REL_TIME.source, 'g'), (whole: string, h?: string, half?: string, hm?: string, mm?: string) => {
      const add = h !== undefined ? Number(h) * 60 + (half === '반' ? 30 : hm ? Number(hm) : 0) : Number(mm)
      if (!add || add > 24 * 60) return whole
      const at = now + add
      return `${at >= 1440 ? '내일 ' : ''}${clockText(at % 1440)}`
    })
    .replace(LATER_CLOCK, (_whole: string, hs: string) => {
      const h = Number(hs)
      return h >= 1 && h <= 11 && h * 60 <= now ? `오후 ${h}시` : `${hs}시`
    })
}
/** D-918 '이따 5시에 ○○ 전화 알려 줘' — '하라고' 없이 시각 + '알려 줘'(묻는 말 · 번호 · 주소 · 일정 묻기는 아님) */
const REMIND_TAIL = /(?:알려|알림\s*(?:해|줘)|리마인드\s*해)\s*(?:줘요|줘|주세요|줄래)?\s*[.!~]*$|\s알림\s*[.!~]*$/
const REMIND_ASK_NOT = /(번호|연락처|주소|메일|위치|어디|뭐|뭘|언제|얼마|몇|누구|있어|있나|있는지|일정|스케줄|할\s*일|약속|계획|브리핑|날씨|뉴스|매출|비용|수입|지출|\?)/
/** 여러 일을 이어 시킨 말('… 잡고 … 보여 주고 … 매출도 알려 줘')은 이어 말하기가 나눈다 — 한 줄 알림으로 읽지 않는다 */
const REMIND_JOINED = /(?:주고|하고|잡고|넣고|적고|보내고|옮기고)\s|도\s*알려/
const remindClockSaid = (t: string): boolean => REMIND_TAIL.test(t) && new RegExp(TIME.source).test(t) && !REMIND_ASK_NOT.test(t.replace(new RegExp(TIME.source, 'g'), ' ')) && !REMIND_JOINED.test(t) && !NOT_ORDER.test(t)

/**
 * D-908 때를 먼저 말하고 '알려 줘' 뒤에 할 일 — '내일 3시에 알려 줘 한솔테크 전화'(예전에는 아무것도 안 됐다).
 * 앞이 날짜 · 시각 · 반복 말뿐이고 뒤가 묻는 말이 아닐 때만 → '… 한솔테크 전화 하라고 알려 줘' 로 고쳐 같은 길.
 */
const REMIND_FIRST = /^(.{1,30}?)\s*(?:알려|알림\s*해|리마인드\s*해)\s*(?:줘요|줘|주세요|줄래)\s*[,.!~]*\s+(.{2,40}?)\s*[.!~]*$/
function remindFirst(src: string): string | null {
  const m = REMIND_FIRST.exec(src)
  if (!m) return null
  let head = ` ${m[1]} `
  if (!(DATE_WORD.test(head) || REPEAT_SAID.test(head) || new RegExp(TIME.source).test(head))) return null
  for (const re of DATE_STRIP) head = head.replace(re, ' ')
  for (const [re] of REPEAT_STRIP) head = head.replace(re, ' ')
  head = head.replace(new RegExp(TIME.source, 'g'), ' ').replace(new RegExp(`(?:${LOOSE_DATE.source})(?:에는|에|까지)?`, 'g'), ' ').replace(/(?:^|\s)(?:에|에는|때|쯤|좀)(?=\s|$)/g, ' ')
  if (head.replace(/[\s,]/g, '').length) return null
  const tail = m[2].trim()
  if (QUESTION.test(tail) || VERB.test(tail) || /(뭐|언제|얼마|몇|어디|누구|있어|있나|없어)/.test(tail)) return null
  return `${m[1].trim()} ${tail} 하라고 알려 줘`
}

export function todoCommand(text: string, today: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}, nowMin?: number): TodoCommandItem[] | null {
  // D-836 · D-837 때를 이르는 다른 말('명일 · 사흘 뒤 · 금욜')은 먼저 아는 말로 — 어디서 불러도 같은 날짜로
  // D-907 혼잣말 물음('그다음에 뭐였더라?')은 끊는 자리로 — 그 물음표 때문에 묻는 말로 읽혀 통째로 빠지던 것
  // '오후에 3시 반' → '오후 3시 반'(때 말이 시각에 붙어 읽히게)
  // D-918 '30분 뒤에 · 이따 5시에' — 지금 시각을 알면 그 시각으로(할 일 글 맨 앞 시각 · 알림이 읽는 꼴)
  // D-930 '평일 아침 9시에 … · 주말마다 …' — 요일 묶음은 요일마다(월 · 수 · 금요일마다 와 같은 길) · '30분 전에 알려 줘' 는 앞서 알릴 분만 떼어 둔다
  const leadM = REMIND_LEAD.exec(String(text ?? ''))
  const remindLead = leadOf(leadM)
  // D-934 '… 미팅 넣고 하루 전에 알려 줘' — 넣으라는 말 + 알림(앞서 알릴 때를 뗀 뒤 '넣고 알려 줘' 는 '넣어 줘' 하나로)
  const said0 = String(text ?? '').replace(REMIND_LEAD, ' ').replace(WEEKDAYS_SAID, '월 화 수 목 금요일마다 ').replace(WEEKEND_SAID, '토 일요일마다 ')
    .replace(/\s*(?:넣고|추가하고|잡고|적고|등록하고)\s+(?:알려|알림)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래)?\s*[.!~]*$/, ' 넣어 줘')
    // D-940 '할 일 하나 추가 내일 은행 가기 · 일정 추가: 금요일 3시 세무사 미팅' — 앞에 놓인 '추가' 는 시키는 말(할 일 글이 아니다 — 전에는 '추가 은행 가기' 가 들어갔다)
    // D-943 업체 이름이 앞에 있어도('대성기계 할 일 추가 견적서 보내기' — 전에는 '대성기계 추가 견적서 보내기')
    .replace(/^((?:[^\s]{2,20}\s+)?(?:오늘|내일)?\s*(?:할\s*일|일정|스케줄)\s*(?:하나|한\s*개|두\s*개|좀)?\s*)추가(?:요)?\s*[:,]?\s+(?!해|하)(.{2,})$/, '$1$2 추가해 줘')
    // D-955 '금요일 오후 2시에 세무사 미팅 넣어 줘 30분 · 1시간 동안' — 시작 시각 + 그 길이를 '오후 2시~2시 반' 으로(전에는 '30분' 이 따로 할 일 한 줄이 됐다)
    .replace(/^(.*?)((?:(?:오전|오후|아침|저녁|낮|밤)\s*)?(\d{1,2})\s*시(?:\s*(반|(\d{1,2})\s*분))?)(?:에|부터)?(\s.*?)\s*((?:넣어|추가해|잡아|적어|올려)\s*(?:줘요|줘|주세요|줄래))\s+(?:(\d{1,3})\s*분|(\d|한|두|세)\s*시간(\s*반)?)\s*(?:동안|정도|짜리|쯤)?\s*[.!~]*$/, (all, a: string, clock: string, h: string, half: string | undefined, mm: string | undefined, b: string, verb: string, dm: string | undefined, dh: string | undefined, dhalf: string | undefined) => {
      const startMin = Number(h) * 60 + (half === '반' ? 30 : mm ? Number(mm) : 0)
      const hours = dh ? ({ 한: 1, 두: 2, 세: 3 } as Record<string, number>)[dh] ?? Number(dh) : 0
      const dur = dm ? Number(dm) : hours * 60 + (dhalf ? 30 : 0)
      if (!(dur > 0) || dur > 720) return all
      const e = startMin + dur
      const eh = Math.floor(e / 60) > 12 ? Math.floor(e / 60) - 12 : Math.floor(e / 60)
      const em = e % 60
      return `${a}${clock}~${eh}시${em === 30 ? ' 반' : em ? ` ${em}분` : ''}${b} ${verb}`
    })
    // D-949 시키는 말 뒤에 붙인 때('○○ 다음 미팅 잡아 줘 다음 주 화요일 2시') — 때를 앞으로(전에는 때를 버리고 **오늘** 할 일로 바로 들어갔다)
    .replace(/^(.{2,40}?)\s*((?:넣어|추가해|잡아|적어|올려)\s*(?:줘요|줘|주세요|줄래))\s+((?:(?:오늘|내일|모레|글피|(?:다음|이번|다다음)\s*주|담주|[월화수목금토일]요일|오전|오후|저녁|아침|낮|밤|\d{1,2}\s*월|\d{1,2}\s*일|\d{1,2}\s*시(?:\s*반|\s*\d{1,2}\s*분)?)(?:\s*(?:에|까지|쯤|부터))?\s*)+)[.!~]*$/, '$3 $1 $2')
  const src0 = dropSelfTalk(leadTodo(withRelClock(plainWords(said0).replace(/\s+/g, ' ').trim(), nowMin).replace(LEAD_FILLER, '').replace(/^[?,.!~\s]+/, '')))
    .replace(/^[?,.!~\s]+/, '')
    .replace(/(오전|오후|아침|저녁|낮|밤|새벽)\s*(?:에는|에|엔)\s+(?=\d{1,2}\s*시)/g, '$1 ')
  if (!isTodoCommand(src0)) {
    const flipped = remindFirst(src0)
    return flipped ? todoCommand(flipped, today, clients, aliases, nowMin) : null
  }
  // D-918 알려 달라고 한 말이면 줄마다 표시(시각이 있는 줄은 그 시각에 이 기기로 알린다)
  const remind = /(?:알려|알림|리마인드)/.test(src0) || (leadM !== null && remindLead > 0)
  // D-907 '운동이랑 식사는 개인 일정이야' — 그 줄에만 붙이고 말에서는 뗀다(나머지 줄까지 개인 일정이 되던 것)
  const named = KIND_NAMED.exec(src0)
  const namedWords = named ? named[1].split(/\s*(?:이랑|랑|하고|와|과|,)\s*/).map((w) => w.trim()).filter(Boolean) : []
  const namedAll = namedWords.length > 0 && namedWords.every((w) => POINT_ALL.test(w))
  const namedKind: TodoKind | null = named ? kindOf(named[2]) : null
  const src = named && !namedAll ? src0.replace(named[0], ' ').replace(/\s+/g, ' ').trim() : src0
  // D-907 '3개 다 개인 일정 · 다 내 회사 일로 · 이거는 개인 일정이야' — 말 전체가 모두에 붙인 종류
  const allKindWord = ALL_KIND.exec(src)?.[1] ?? (namedAll && named ? named[2] : '')
  const allKind: TodoKind | null = allKindWord ? kindOf(allKindWord) : null
  // 동사 마디마다 끊는다 — "A 추가해 주고, 내일은 B 넣어 줘" → [A] [내일은 B]
  const segments = src
    .replace(VERB_END, (m) => `${m}|`)
    .split(/[|.!\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  const out: TodoCommandItem[] = []
  /** D-907 종류를 그 줄이 직접 말했는가(나중에 '개인 일정으로 넣어 줘' 만 남은 마디가 나머지에 붙인다) */
  const ownKind = new Set<TodoCommandItem>()
  let carry = today
  // D-763 때 말만 있는 마디('저녁에 등록해 줘') — 다음 할 일 앞에 붙인다
  let tod = ''
  // D-907 시각만 남은 줄('9시에는 그 저걸로 갈 거야') — 다음 줄('저 운동하러 갈 거야')이 그 시각을 받는다
  let heldTime = ''
  // D-907 앞 시각의 때 말('오후 7시') — 때 말 없이 더 늦은 시각('9시')에 잇는다
  let lastClock: { word: string; hour: number } | null = null
  for (const seg of segments) {
    const before = out.length
    // "그거는 B 내용으로 해 줘" — 앞 줄에 붙인다
    const ref = REF_NOTE.exec(seg.replace(VERB_END, ' ').trim())
    if (ref && out.length && /내용/.test(seg)) {
      const note = noteOf(ref[1].replace(VERB_END, ' ').replace(/\s+/g, ' '))
      const last = out[out.length - 1]
      if (note.length >= 2) last.content = `${last.content.split(' — ')[0]} — ${note}`.slice(0, 200)
      continue
    }
    // D-763 "… 넣어 줘 그냥 X 이렇게" — 동사 뒤에 다시 짚어 준 말은 앞 줄 이름을 바꾼다(새 줄 아님)
    if (out.length && CUE.test(seg.trim()) && !new RegExp(VERB_END.source).test(seg)) {
      const core = todoCore(seg)
      if (core.replace(/\s/g, '').length >= 2) {
        const last = out[out.length - 1]
        const timeHead = /^(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\s)?\d{1,2}시(?:\s(?:반|\d{1,2}분))?\s/.exec(last.content)?.[0] ?? ''
        last.content = `${timeHead}${core}`.slice(0, 200)
        continue
      }
    }
    // D-908 '매주 월요일하고 목요일 운동' — 요일 여럿은 요일마다 한 줄('하고' 에서 갈려 요일만 남은 줄이 빠지던 것)
    const pieces = splitItems(joinDays(seg)).flatMap(expandDays)
    const own = pieces.map((p) => dateOfTalk(p, today))
    const dates = [...new Set(own.filter(Boolean))]
    // 날짜가 한 가지면 그 덩어리 전부 그날('A, B 내일 일정에 넣어 줘') · 여럿이면 앞에서 이어받기
    let run = dates.length === 1 ? dates[0] : carry
    const dailySeg = /매일|날마다/.test(seg) && dates.length === 0
    pieces.forEach((piece, i) => {
      if (own[i]) run = own[i]
      const daily = /매일|날마다/.test(piece) || dailySeg
      // D-908 반복('매주 월요일 · 2주마다 · 매달 25일') — 반복 말은 떼고 넣을 때 날짜마다 한 줄
      const rep = daily ? null : repeatOfTalk(piece, run)
      const start = rep ? repeatStart(piece, run, rep.repeat.every, today) : run
      const cleaned = cleanItem(rep ? rep.rest : piece)
      let { content } = cleaned
      let { time } = cleaned
      if (TOD_ONLY.test(content.replace(/\s+/g, ' ').trim()) && !time) {
        tod = content.replace(/^(?:오늘|내일|모레)\s*/, '').trim()
        return
      }
      // D-907 꼬리만 남은 줄('볼래') · 시각만 남은 줄은 넣지 않는다 — 시각은 다음 줄이 받는다
      if (content.replace(/\s/g, '').length < 2 || JUNK_ITEM.test(content.replace(/\s/g, ''))) {
        if (time) heldTime = time
        return
      }
      if (!time && heldTime) time = heldTime
      heldTime = ''
      // D-907 앞 시각이 오후 · 저녁이고 이번 시각이 때 말 없이 더 늦으면(8 ~ 11시) 같은 때 말
      const th = TIME_HEAD.exec(time)
      if (th) {
        const hour = Number(th[2])
        if (!th[1] && lastClock && /^(?:오후|저녁|밤)$/.test(lastClock.word) && hour >= 8 && hour <= 11 && hour > lastClock.hour) time = `${lastClock.word} ${time}`
        lastClock = { word: th[1] ?? (lastClock && /^(?:오후|저녁|밤)$/.test(lastClock.word) && hour >= 8 && hour <= 11 && hour > lastClock.hour ? lastClock.word : ''), hour }
      }
      if (tod && !time && !TOD_WORD.test(content)) content = `${tod} ${content}`
      const ids = findClients(piece, clients, aliases)
      const said = kindOf(piece) === 'work' ? kindOf(seg) : kindOf(piece)
      const kind: TodoKind = allKind && said === 'work' ? allKind : said === 'work' && ids.length === 0 && PERSONAL_HINT.test(content) ? 'personal' : said
      const item: TodoCommandItem = {
        content: `${time ? `${time} ` : ''}${content}`.slice(0, 200),
        date: daily ? '' : start,
        daily,
        kind,
        clientId: kind === 'work' && ids.length === 1 ? ids[0] : null,
        ...(rep ? { repeat: rep.repeat } : {}),
        ...(remind ? { remind: true as const } : {}),
        ...(remind && remindLead > 0 ? { remindLead } : {}),
      }
      if (item.kind !== 'work') item.clientId = null
      // D-944 그 달의 n번째 요일 — 날짜마다 한 줄(반복 표시 없이 · 매달을 말했으면 반복 횟수만큼)
      const nth = daily ? null : nthWeekdayDates(piece, today, rep && rep.repeat.every === 'monthly' ? rep.repeat.count : 1)
      if (nth && nth.length) {
        const plain = content.replace(NTH_STRIP, ' ').replace(/\s+/g, ' ').trim() || content
        for (const d of nth) {
          const it: TodoCommandItem = { ...item, content: `${time ? `${time} ` : ''}${plain}`.slice(0, 200), date: d }
          delete it.repeat
          if (out.some((x) => x.content === it.content && x.date === it.date)) continue
          out.push(it)
          if (said !== 'work') ownKind.add(it)
        }
        return
      }
      // D-955 '…부터 …까지' — 시작 날부터 끝 날까지 날마다 한 줄(한 번 누르게)
      const upto = daily || item.repeat ? null : spanUntil(piece, content, start, today)
      if (upto) {
        for (const d of upto.dates) {
          const it: TodoCommandItem = { ...item, content: `${time ? `${time} ` : ''}${upto.content}`.slice(0, 200), date: d, split: true }
          if (out.some((x) => x.content === it.content && x.date === it.date)) continue
          out.push(it)
          if (said !== 'work') ownKind.add(it)
        }
        return
      }
      // D-913 쉼표 없이 이어 말한 목록이면 일마다 한 줄(시각은 첫 줄에)
      const parts = item.repeat ? null : splitBareList(content)
      const made: TodoCommandItem[] = parts
        ? parts.map((pc, k) => {
            const pids = findClients(pc, clients, aliases)
            const pk: TodoKind = kind === 'work' && pids.length === 0 && PERSONAL_HINT.test(pc) && !allKind ? 'personal' : kind
            return { ...item, content: `${k === 0 && time ? `${time} ` : ''}${pc}`.slice(0, 200), kind: pk, clientId: pk === 'work' ? (pids.length === 1 ? pids[0] : null) : null, split: true as const }
          })
        : [item]
      for (const it of made) {
        if (out.some((x) => x.content === it.content && x.date === it.date)) continue
        out.push(it)
        if (said !== 'work') ownKind.add(it)
      }
    })
    if (dates.length) carry = run
    // D-907 줄 없이 종류만 말한 마디('이거 3개 다 개인 일정이니까 개인 일정 넣어 줘') — 앞에서 종류를 말하지 않은 줄에 붙인다
    const segKind = kindOf(seg)
    if (out.length === before && segKind !== 'work') {
      for (const it of out) {
        if (ownKind.has(it)) continue
        it.kind = segKind
        it.clientId = null
      }
    }
  }
  if (namedKind && !namedAll) {
    for (const it of out) {
      if (!namedWords.some((w) => it.content.includes(w))) continue
      it.kind = namedKind
      if (namedKind !== 'work') it.clientId = null
    }
  }
  return out.length ? out.slice(0, 12) : null
}

/**
 * D-940 할 말 없이 때만 말한 알림 — '10분 뒤에 알려 줘 · 1시간 뒤에 알림 해 줘 · 내일 오전 9시에 알람 맞춰 줘 · 5시에 알람 설정해 줘'.
 * 예전에는 할 일 글이 없다고 아무것도 안 됐다 → '오전 10시 10분 알림' 한 줄(그 시각에 이 기기로 알림 · D-918 과 같은 길).
 * 앞이 날짜 · 시각뿐일 때만(할 일이 있으면 D-918 '○○ 하라고 알려 줘' 가 받는다) · '깨워 줘' 는 받지 않는다(OS 를 닫으면 못 깨운다).
 */
// D-944 '내일 9시에 깨워 줘'(모닝콜)도 그 시각 알림
const ALARM_TAIL = /^(.*?)\s*(?:(?:알람|알림|리마인더?)\s*(?:좀\s*|하나\s*|한\s*번\s*)?(?:맞춰|설정해|해|걸어|켜|울려)|알려|깨워)\s*(?:줘요|줘|주세요|줄래|줄\s*수\s*있어)?\s*[.!~?]*$/
export function alarmTodo(text: string, today: string, nowMin?: number): TodoCommandItem | null {
  const t0 = plainWords(String(text ?? '')).replace(LEAD_FILLER, '').replace(/\s+/g, ' ').trim()
  if (t0.length < 4 || t0.length > 30 || NOT_ORDER.test(t0)) return null
  // '알람 맞춰 줘 3시 · 알림 해 줘 10분 뒤에' — 때를 뒤에 말한 것도 같은 꼴로
  const flip = /^(?:알람|알림)\s*(?:좀\s*)?(?:맞춰|설정해|걸어|해)\s*(?:줘요|줘|주세요)\s+(.{2,16})$/.exec(t0)
  if (flip) return alarmTodo(`${flip[1]} 알람 맞춰 줘`, today, nowMin)
  const t = withRelClock(t0, nowMin)
  const m = ALARM_TAIL.exec(t)
  if (!m) return null
  const head = m[1]
  const tm = new RegExp(TIME.source).exec(` ${head} `)
  if (!tm) return null
  // 시각 · 날짜 말을 다 떼면 남는 것이 없어야 한다('한솔테크 전화' 같은 할 일이 있으면 D-918 이 받는다)
  let rest = ` ${head} `.replace(new RegExp(TIME.source, 'g'), ' ')
  for (const re of DATE_STRIP) rest = rest.replace(re, ' ')
  if (rest.replace(/(?:에는|에|쯤|좀|그때|정각|딱|맞춰서|맞춰|다시|한\s*번\s*더|또)/g, ' ').trim()) return null
  const { time } = cleanItem(head)
  if (!time) return null
  const date = dateOfTalk(head, today) || today
  return { content: `${time} 알림`, date, daily: false, kind: 'personal', clientId: null, remind: true }
}

/**
 * D-911 '다음 주에 ○○ 미팅 잡아 줘 · ○○ 대표님이랑 미팅 날짜 잡아 줘 · 세무사랑 통화 잡아 줘' — 시각 · 날짜를 안 정한 '잡아 줘' 는
 * 약속을 잡으라는 할 일 한 줄('○○ 미팅 날짜 잡기' · 오늘 · 때를 말했으면 '— 다음 주'). 예전에는 아무것도 안 됐다.
 * 시각이 있으면('내일 3시 미팅 잡아 줘') 할 일 넣기가 먼저 받는다(여기까지 오지 않는다). 부르는 쪽이 한 번 누르게 한다.
 */
// D-946 '○○ 미팅 하나 잡아 줘'(하나 · 한 번)도
const ARRANGE = /^(.*?)\s*(미팅|약속|상담|통화|방문|회의|면담|식사|점심|저녁)\s*(?:날짜|날|시간|일정|자리)?\s*(?:을|를|좀|도)?\s*(?:하나\s*|한\s*번\s*|한\s*건\s*)?(?:좀\s*)?(?:잡아|잡자|정해)\s*(?:줘요|줘|주세요|줄래|봐\s*줘)?\s*[.!~]*$/
export function meetArrange(text: string, today: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): TodoCommandItem | null {
  const t = plainWords(String(text ?? '')).replace(LEAD_FILLER, '').replace(/\s+/g, ' ').trim()
  if (t.length < 5 || t.length > 50 || new RegExp(TIME.source).test(t) || QUESTION.test(t) || NOT_ORDER.test(t) || /(?:잡지|정하지)\s*(?:마|말)/.test(t)) return null
  const m = ARRANGE.exec(t)
  if (!m) return null
  let head = ` ${m[1]} `
  const soft = ((SOFT_DATE.exec(head) ?? LOOSE_DATE.exec(head) ?? /(?:다음|이번|다다음)\s*주|담주|이번\s*달|다음\s*달/.exec(head))?.[0]?.trim() ?? '').replace(/\s*(?:에는|에|엔|까지|쯤)$/, '')
  for (const re of DATE_STRIP) head = head.replace(re, ' ')
  head = head.replace(new RegExp(`(?:${SOFT_DATE.source})(?:에는|에|까지|엔)?`, 'g'), ' ').replace(/(?:다음|이번|다다음)\s*주(?:에|에는)?|담주(?:에)?/g, ' ')
  const who = head.replace(/(?:^|\s)(?:이랑|랑|하고|와|과|이|가|은|는|에게|한테|님과)(?=\s|$)/g, ' ').replace(/(\S+?)(?:이랑|랑|하고|와|과|한테|에게)(?=\s|$)/g, '$1').replace(FILLER, ' ').replace(/\s+/g, ' ').trim()
  const ids = findClients(t, clients, aliases)
  const name = ids.length === 1 ? (clients.find((c) => c.id === ids[0])?.companyName ?? '').replace(/\(주\)|㈜|주식회사/g, '').trim() : ''
  const whoText = who || name
  if (!whoText && !soft) return null
  const content = `${whoText ? `${whoText} ` : ''}${m[2]} 날짜 잡기${soft ? ` — ${soft}` : ''}`.replace(/\s+/g, ' ').trim()
  return { content: content.slice(0, 200), date: today, daily: false, kind: 'work', clientId: ids.length === 1 ? ids[0] : null }
}

/**
 * D-910 붙여 넣은 글의 한 줄 → 할 일 한 줄(나누지 않는다 — 쉼표 · '하고' 가 들어 있어도 한 줄).
 * 날짜를 말하지 않은 줄은 fallback 날짜(시킨 말의 날짜 · 없으면 오늘). 넣을 글이 2자 안 되면 null.
 */
export function todoLine(line: string, today: string, fallback: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}, fallbackClient: string | null = null): TodoCommandItem | null {
  const t = plainWords(String(line ?? '')).replace(/\s+/g, ' ').trim()
  if (t.replace(/\s/g, '').length < 2) return null
  const said = dateOfTalk(t, today)
  const { content, time } = cleanItem(t)
  if (content.replace(/\s/g, '').length < 2 || JUNK_ITEM.test(content.replace(/\s/g, ''))) return null
  const ids = findClients(t, clients, aliases)
  const k = kindOf(t)
  const kind: TodoKind = k === 'work' && ids.length === 0 && !fallbackClient && PERSONAL_HINT.test(content) ? 'personal' : k
  const clientId = kind === 'work' ? (ids.length === 1 ? ids[0] : ids.length === 0 ? fallbackClient : null) : null
  return { content: `${time ? `${time} ` : ''}${content}`.slice(0, 200), date: said || fallback || today, daily: false, kind, clientId }
}

/**
 * D-907 정리하고도 받아 적힌 말 같은 줄이 남았나 — 그러면 '바로 넣기' 여도 넣을 할 일 판에서 한 번 누르게(그 자리에서 고칠 수 있다).
 * 예전에는 '오후 5시 반 이고 회사 전체 회의 가야 되는 거고 …' 같은 줄이 말없이 들어갔다.
 */
const SPOKEN_LEFT = /(?:거고|거야|거지|더라|볼래|있지|는데|싶어|같아|이니까|니까|해서|하는데|했는데|라서|잖아|거든)(?=\s|$)/
export const todoLooksSpoken = (items: readonly Pick<TodoCommandItem, 'content' | 'split'>[]): boolean => items.some((it) => it.split === true || SPOKEN_LEFT.test(it.content) || it.content.replace(/^(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\s)?\d{1,2}시(?:\s(?:반|\d{1,2}분))?(?:~\S+)?\s/, '').length > 40)

/** '오늘' · '내일' · '12/10' · '매일' — 판 줄 · 넣은 뒤 알림 */
export function todoDayLabel(it: Pick<TodoCommandItem, 'date' | 'daily'>, today: string): string {
  if (it.daily) return '매일'
  if (it.date === today) return '오늘'
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  if (it.date === d.toISOString().slice(0, 10)) return '내일'
  // D-1060 열 달도 더 남은 날은 해까지 — 며칠 전에 지난 날을 말한 것일 수 있다('12월 29일' 을 1월 2일에)
  const far = Date.parse(`${it.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`) > 300 * 86_400_000
  return `${far ? `${it.date.slice(0, 4)}.` : ''}${Number(it.date.slice(5, 7))}/${Number(it.date.slice(8))}`
}

/** '오늘 2 · 내일 1 · 매일 1' */
/**
 * D-826 말끝 없이 적은 약속 — '다음 주 월요일 10시에 한솔테크 방문' · '내일 3시 미팅' · '금요일까지 제안서 보내기'.
 * 넣으라는 말은 아니지만 일정 앱에 가장 흔히 적는 꼴이다. 예전에는 받지 못해 AI 로 넘어갔다.
 * 날짜 말이 있고 · 약속 낱말(미팅 · 방문 · 통화 …)이나 '…하기' 로 끝나고 · 묻는 말 · 들은 말 · 이미 한 일이 아닐 때만.
 * 시킨 말이 아니므로 바로 넣지 않는다 — 부르는 쪽이 '이렇게 넣을게요' 판으로 한 번 누르게 한다.
 */
// D-946 '내일 아침 9시 은행 · 다음 주 수요일 2시 세무사' — 들를 곳 · 만날 전문가로 끝나는 약속도
const BARE_TAIL = /(?:미팅|방문|통화|상담|회의|휴가|연차|반차|월차|외근|재택(?:\s*근무)?|병가|휴무|조퇴|워크숍|식사|점심|저녁|약속|마감|제출|면담|교육|세미나|강의|촬영|출장|발송|납부|신고|발표|접수|전화|연락|은행|병원|치과|약국|세무서|구청|시청|법원|등기소|공항|회식|세무사|노무사|회계사|법무사|변호사|(?:하|보내|받|내|쓰|만들|챙기|올리|찍|읽|끝내|넘기|뽑|넣|고치|바꾸|가|보)기)$/
const BARE_NOT = /(\?|언제|뭐|무엇|몇|어디|누구|왜|얼마|어떻게|어때|있어|없어|했|됐|였|한대|된대|더라|던데|같아|할까|하자|할게|갈게|올게|취소|줘|주세요|라고|다고|냐고|자고)/
// D-946 '오후 2시 반 대성기계 방문'(때 말 + 시각으로 시작 — 오늘) · '2시간 뒤에 회의' 도
const BARE_DATE = /(오늘|내일|모레|글피|[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*\/\s*\d{1,2}|\d+\s*(?:일|주)\s*(?:뒤|후)|다음\s*달\s*\d{1,2}\s*일|^(?:오전|오후|저녁|아침|낮|밤)\s*\d{1,2}\s*시|\d{1,2}\s*(?:시간|분)\s*(?:뒤|후)(?:에)?\s)/
export function bareTodo(text: string, today: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}, nowMin?: number): TodoCommandItem[] | null {
  const t00 = String(text ?? '').replace(/\s+/g, ' ').trim().replace(LEAD_FILLER, '').replace(/[.!~]+$/, '').trim()
  // D-955 근무 말('내일 연차야 · 이번 주 금요일 휴가 · 오늘 외근 · 다음 주 내내 출장이야') — '…야' 를 떼고 · '(이번 · 다음) 주 내내' 는 그 주 평일(오늘부터 · 월요일부터 금요일까지)
  const t0 = t00
    .replace(/(휴가|연차|반차|월차|외근|출장|재택(?:\s*근무)?|병가|휴무|조퇴|워크숍)\s*(?:이야|야|예요|이에요|입니다|임|이라서|이라)$/, '$1')
    .replace(/^이번\s*주\s*(?:내내|동안|전부)\s+/, '오늘부터 금요일까지 ')
    .replace(/^다음\s*주\s*(?:내내|동안|전부)\s+/, '다음 주 월요일부터 금요일까지 ')
  // D-943 날짜를 맨 뒤에 둔 말('대성기계 견적서 보내기 내일 · 세무사 미팅 금요일 · 견적서 제출 금요일까지') — 날짜를 앞으로 옮겨 같은 길로
  const tail = /^(.{3,30}?)\s+((?:(?:이번|다음)\s*주\s*)?[월화수목금토일]요일|오늘|내일|모레|글피|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*\/\s*\d{1,2})(까지)?$/.exec(t0)
  const t = tail && BARE_TAIL.test(tail[1]) && !BARE_DATE.test(tail[1]) ? `${tail[2]}${tail[3] ?? ''} ${tail[1]}` : t0
  // D-955 '오늘 외근 · 내일 연차' 처럼 다섯 글자 근무 말도
  if (t.length < (/(?:휴가|연차|반차|월차|외근|출장|재택|병가|휴무|조퇴)$/.test(t) ? 5 : 6) || t.length > 40) return null
  // D-837 느슨한 날짜 말('20일 한솔테크 미팅 · 월말 결산 미팅')로 시작한 말도 — 맨 앞에 있을 때만(가운데의 '3일' 은 날 수일 수 있다)
  const loose = new RegExp(`^(?:${LOOSE_DATE.source})`).test(t)
  if ((!BARE_DATE.test(t) && !loose) || !BARE_TAIL.test(t) || BARE_NOT.test(t) || VERB.test(t) || TARGET.test(t)) return null
  return todoCommand(`${t} 일정에 넣어 줘`, today, clients, aliases, nowMin)
}

export function todoCommandSummary(items: readonly TodoCommandItem[], today: string): string {
  const counts = new Map<string, number>()
  const repeats = new Map<string, number>()
  for (const it of items) {
    // D-908 반복 줄은 '매주 12번' 으로(넣을 날 하나로 세면 '매주 1' 처럼 읽혀 헷갈린다)
    if (it.repeat) {
      const k = `${REPEAT_LABEL[it.repeat.every]} ${todoDates(it, today).length}번`
      repeats.set(k, (repeats.get(k) ?? 0) + 1)
      continue
    }
    counts.set(todoDayLabel(it, today), (counts.get(todoDayLabel(it, today)) ?? 0) + 1)
  }
  return [...[...counts].map(([k, n]) => `${k} ${n}`), ...[...repeats].map(([k, n]) => (n > 1 ? `${k} × ${n}` : k))].join(' · ')
}

/**
 * D-922 시키지 않고 말한 할 일 · 약속 — '내일까지 견적서 보내야 돼 · 오늘 세무사한테 전화해야 돼 · 견적서 보내야 하는데 까먹을 것 같아' ·
 * '다음 주 화요일 2시에 세무사 미팅 잡혔어 · 금요일에 다움에너지 방문 예정이야'. 예전에는 AI 로 갔다(아무것도 안 들어감).
 * 시킨 말이 아니라 넣을 할 일 판에서 한 번 누르게 한다(부르는 쪽 · ask). 묻는 말('뭐 해야 돼 · 어떻게 해야 해')은 받지 않는다.
 */
const DUTY_TAIL = /(\S+?)야\s*(?:돼|되|해|함|한다|하는데|되는데|돼요|해요|합니다|겠어|겠다|지|겠네)(?:\s*(?:까먹을|잊어버릴|잊을)\s*것\s*같아(?:요)?)?$/
const DUTY_FORGET = /(?:까먹을|잊어버릴|잊을)\s*것\s*같아/
const DUTY_NOT = /(\?|뭐|뭘|무엇|어떻게|왜|언제|얼마|몇|어디|누구|할까|되나|하나요|돼\?|안\s*해도|말아야|않아야|지\s*말)/
/** '…하기로 했어' 는 들은 말 · 업체 사정과 같이 오는 일이 많아 업체 기록(들은 말 · D-919)이 받는다 — 여기서는 '잡혔어 · 예정이야' 만 */
const APPT_TAIL = /\s*(?:잡혔(?:어요|어|음|다|네)?|예정(?:이야|이에요|입니다|임|이고)?)$/
/** 넣는 · 옮기는 · 지우는 말의 '…야 해'('일정에 넣어야 해 · 내일로 미뤄야 해')는 할 일 이름이 아니다(D-806 시킨 말이 아님) */
const DUTY_EDIT = /(?:넣어|적어|올려|잡아|추가해|등록해|미뤄|미루어|옮겨|바꿔|당겨|취소해|지워|삭제해|끝내|완료해)야/
const APPT_NOUN = /(?:미팅|방문|통화|상담|회의|식사|점심|저녁|약속|면담|교육|세미나|강의|촬영|출장|발표|행사|모임|워크숍|인터뷰|검진|진료)$/
/** '보내야' → '보내기' · '받아야' → '받기' · '전화해야' → '전화하기' · '챙겨야' → '챙기기' · '써야' → '쓰기' */
function dutyStem(word: string): string {
  const w = word.replace(/야$/, '')
  if (/해$/.test(w)) return `${w.slice(0, -1)}하기`
  if (/봐$/.test(w)) return `${w.slice(0, -1)}보기`
  // D-1124 '보내 줘야 돼 · 알려 줘야 해' → '보내 주기'(전에는 '보내 줘기')
  if (/줘$/.test(w)) return `${w.slice(0, -1)}주기`
  if (/와$/.test(w)) return `${w.slice(0, -1)}오기`
  if (/써$/.test(w)) return `${w.slice(0, -1)}쓰기`
  if (/려$/.test(w)) return `${w.slice(0, -1)}리기`
  if (/겨$/.test(w)) return `${w.slice(0, -1)}기기`
  if (/혀$/.test(w)) return `${w.slice(0, -1)}히기`
  if (/셔$/.test(w)) return `${w.slice(0, -1)}시기`
  if (/쳐$/.test(w)) return `${w.slice(0, -1)}치기`
  if (/[아어]$/.test(w) && w.length >= 2) return `${w.slice(0, -1)}기`
  return `${w}기`
}
/** D-952 약속 소식의 때 말 — '○○ 미팅 다음 주 화요일 2시로 잡혔어 · ○○랑 미팅 잡혔어 다음 주 화요일 2시' 의 때를 앞으로 옮겨 읽는다 */
const APPT_WHEN = '(?:(?:오늘|내일|모레|글피|이번\\s*주|다음\\s*주|다다음\\s*주|담주|[월화수목금토일]요일|\\d{1,2}\\s*월\\s*\\d{1,2}\\s*일|\\d{1,2}\\s*일|오전|오후|아침|저녁|점심|밤|\\d{1,2}\\s*시(?:\\s*\\d{1,2}\\s*분|\\s*반)?)(?:\\s*(?:에|부터|쯤))?\\s*)+'
function apptWhenFirst(t: string): string {
  // 뒤에 붙인 때 — '○○랑 미팅 잡혔어 다음 주 화요일 2시'
  const tail = new RegExp(`^(.{2,40}?)\\s+((?:잡혔|예정)\\S*)\\s+(${APPT_WHEN})$`).exec(t)
  // 같이 하는 업체의 '랑 · 하고 · 와' 는 뗀다(때를 앞으로 옮기면 아래 APPT 가 그 말을 못 떼어 두 줄로 갈린다)
  const who = (x: string) => x.replace(/^(\S+?)(?:이랑|랑|하고|와|과)\s/, '$1 ')
  if (tail) return `${tail[3].trim()} ${who(tail[1])} ${tail[2]}`
  // 약속 낱말 뒤에 붙인 때 — '○○ 1차 미팅 다음 주 화요일 2시로 잡혔어'
  const mid = new RegExp(`^(.{2,40}?(?:미팅|방문|통화|상담|회의|식사|약속|면담|교육|세미나|강의|촬영|출장|발표|행사|모임|인터뷰))\\s+(${APPT_WHEN})(?:으로|로)?\\s*((?:잡혔|예정)\\S*)$`).exec(t)
  if (mid) return `${mid[2].replace(/\s*(?:에|부터|쯤)\s*$/, '').trim()} ${who(mid[1])} ${mid[3]}`
  return t
}

export function dutyTodo(text: string, today: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}, nowMin?: number): TodoCommandItem[] | null {
  const t = apptWhenFirst(String(text ?? '').replace(/\s+/g, ' ').trim().replace(LEAD_FILLER, '').replace(/[.!~]+$/, '').trim())
  if (t.length < 6 || t.length > 60 || /[\n,]/.test(t) || DUTY_NOT.test(t) || DUTY_EDIT.test(t) || negated(t)) return null
  const dated = BARE_DATE.test(t) || new RegExp(`^(?:${LOOSE_DATE.source})`).test(t) || new RegExp(TIME.source).test(t) || /(?:이따|이번\s*주|다음\s*주|다음\s*달|월말|주말)/.test(t)
  const duty = DUTY_TAIL.exec(t)
  // D-941 날짜 없이도 업체 한 곳을 짚은 할 일('대성기계 견적서 보내야 돼 · 한솔테크 전화해야 하는데')은 넣을 할 일 판(오늘 · 한 번 누르게) — 혼잣말 투정과 가르는 표지
  if (duty && (dated || DUTY_FORGET.test(t) || findClients(t, clients, aliases).length === 1)) {
    const head = t.slice(0, duty.index).replace(/\s*(?:하는데|는데)\s*$/, '').trim()
    // D-956 '이거 내일 해야겠다 · 그거 금요일까지 해야 돼' — 무엇인지 가리키기만 한 말은 넣지 않는다(전에는 '하기' 한 줄이 들어갈 뻔했다)
    if (/^(?:이거|그거|저거|이것|그것|저것|이건|그건|저건)(?:\s|$)/.test(head) && /^(?:하|해)/.test(duty[1])) return null
    const core = `${head} ${dutyStem(`${duty[1]}야`)}`.replace(/\s+/g, ' ').trim()
    if (core.replace(/\s/g, '').length < 3) return null
    return todoCommand(`${core} 일정에 넣어 줘`, today, clients, aliases, nowMin)
  }
  const appt = APPT_TAIL.exec(t)
  if (appt && dated) {
    // '한솔테크랑 내일 3시 미팅' — 같이 하는 사람 · 업체의 '랑 · 하고 · 와' 는 떼고 한 줄로(두 줄로 갈리지 않게)
    const head = t.slice(0, appt.index).replace(/(?:을|를|이|가)$/, '').replace(/^(\S+?)(?:이랑|랑|하고|와|과)\s/, '$1 ').trim()
    if (!APPT_NOUN.test(head.replace(/(?:하는\s*거|하는\s*것)$/, '').trim())) return null
    return todoCommand(`${head} 일정에 넣어 줘`, today, clients, aliases, nowMin)
  }
  return null
}
