/**
 * D-764 말로 할 일 끝내기 · 미루기 · 옮기기 — 대표(2026-12-08): "음성 하나로 OS 안에서 할 수 있는 모든 것이 컨트롤되게 — 진짜 사소한 것까지."
 *
 *  - "○○ 전화 끝났어" · "○○ 완료해 줘" · "오늘 할 일 다 했어"  → 남은 할 일에서 찾아 끝냄
 *  - "○○ 내일로 미뤄 줘" · "○○ 금요일로 옮겨 줘" · "오늘 할 일 다 내일로" · "밀린 할 일 다 오늘로" → 기한을 옮김
 *  - 찾는 말은 할 일 글 · 업체 이름으로(규칙 · AI 아님). 한 줄로 분명하면 묻지 않고 바로 하고 [되돌리기] 를 준다(D-763 '바로' 와 같게).
 *    두 줄 넘게 비슷하면 그때만 '어느 할 일인가요?' 한 번(대표: 되묻는 것은 꼭 필요한 한 가지만).
 *  - '끝났어 · 다 했어' 처럼 흔한 말은(casual) 맞는 할 일이 분명할 때만 한다 — 없으면 보통 물음으로 넘긴다
 *    ('미팅 끝났는데 직원 18명이래' 같은 상담 메모는 그대로 메모 카드로).
 * 지우기는 말로 하지 않는다(되돌리기 어려운 일은 화면에서).
 */
import { josa } from '../../lib/josa'
import { dateOfTalk, NAMED_DAY_SRC } from './homeTalk'
import { findClients, normName, type NamedClient } from './homeAsk'
import { dropLeadFiller, dropWordParticle, leadWord, stripTodoWords } from './todoCommand'
import type { JournalEntry } from '../../types/bridge'
import { isDailyTodo, todoDoneOn } from '../journalKind'
import { isReplyTodo } from '../pitchState'
import { askish, negated } from '../command/spoken'
import { clockLabel, todoClock } from '../notify/notifyPlan'

export type TodoEditAction = 'done' | 'move' | 'reopen' | 'mark' | 'client' | 'remind'
/** D-850 중요 표시 색 — services/todoMarks 의 MarkColor 와 같은 값(길잡이를 가볍게 두려고 여기 한 벌 · 시험이 같은지 본다) */
export type TodoMarkColor = 'red' | 'orange' | 'blue' | 'green'
export const TODO_MARK_WORD: Record<TodoMarkColor, string> = { red: '빨강', orange: '주황', blue: '파랑', green: '초록' }
export type TodoEditScope = 'today' | 'tomorrow' | 'overdue' | 'undone' | 'any'

export interface TodoEditCommand {
  action: TodoEditAction
  /** 찾을 낱말(군말 · 날짜 · 시키는 말을 뗀 핵심) — 비면 scope · 업체로만 */
  words: string[]
  /** move — 옮길 날(YYYY-MM-DD) · '' 이면 미루기 규칙(내일 · 기한이 더 뒤면 그 다음 날) */
  to: string
  /** D-848 move — 날 수로 미루기('하루 · 이틀 · 일주일 미뤄 줘') — 그 할 일이 놓인 날(지났으면 오늘)에서 이만큼 뒤 · D-849 음수면 당기기('하루 당겨 줘' — 오늘보다 앞으로는 안 감) */
  shift?: number
  /** D-849 '방금 넣은 거 · 아까 넣은 할 일 · 마지막에 넣은 거' — 낱말 대신 가장 최근에 넣은 할 일 하나 */
  recent?: boolean
  /** D-931 remind — 이미 넣은 할 일에 알림 달기('○○ 미팅 1시간 전에 알려 줘') · 앞서 알릴 분(0 = 그 시각) */
  lead?: number
  /** D-850 mark — 달 색('중요 · 급한 · 별표' 는 빨강) · null 이면 표시를 뺀다 */
  mark?: TodoMarkColor | null
  /** D-848 move — 바꿀 시각('오후 4시' · '3시 반') — 할 일 글 맨 앞의 시각을 바꾼다(날짜는 `to` 가 있을 때만) */
  time?: string
  /** D-940 move — 몇 분 미루기 · 당기기('30분 미뤄 줘 · 1시간 당겨 줘 · 30분 늦어진대') — 할 일 글 맨 앞 시각을 이만큼(음수면 앞으로) · 날짜는 그대로 */
  shiftMin?: number
  clientId: string | null
  /** '다 · 전부 · 모두' — 찾은 할 일 모두 */
  all: boolean
  scope: TodoEditScope
  /** '끝났어 · 다 했어' 처럼 흔한 말 — 맞는 할 일이 분명할 때만 한다(없으면 보통 물음으로) */
  casual: boolean
  /** D-905 client — 방금 넣은 할 일을 걸 업체('방금 넣은 할 일 다움에너지로 바꿔 줘' · 이어 묻기 '아니 다움에너지') */
  toClient?: string
  /** D-904 가리키는 말('그거 · 거기 미팅')로 이어받은 것 — 한 줄로 분명해도 바로 바꾸지 않고 그 줄을 보여 주고 한 번 누르게 한다 */
  ask?: boolean
  /** D-1007 맞는 할 일이 없으면 이 업체의 '다음 약속' 결과 창으로(말한 만남이 적어 둔 약속과 맞을 때만 — 길잡이가 붙인다) */
  appt?: { path: string; name: string }
  /** 화면에 보일 '알아들은 것' */
  heard: string
}

/** 분명히 끝내라는 말 — '완료해 줘' · '완료 처리' · '끝난 걸로 해 줘' · '체크해 줘' · '했다고 표시' */
const DONE_SAY = /(?:완료|끝냄|끝난\s*걸로|끝낸\s*걸로|한\s*걸로|했다고|다\s*했다고|체크)\s*(?:처리|표시|로)?\s*(?:해|해\s*줘|해줘|해\s*주세요|해\s*줄래|해\s*줘요|하기|해\s*놔|해\s*둬|로\s*바꿔|시켜|처리|표시|$)|(?:끝내|마무리\s*(?:해|지어))\s*(?:줘요|줘|주세요|줄래|놔|둬)/
/** 흔한 끝냄 말(말 끝에만) — '끝났어 · 다 했어 · 했어 · 마쳤어 · 보냈어 · 다녀왔어' */
// D-841 '블로그 글 올렸어 · 초안 썼어 · 세금계산서 끊었어 · 대표님 만났어' 도 끝냈다는 말이다(맞는 할 일이 분명할 때만 끝낸다 — 없으면 보통 물음)
const DONE_CASUAL = /(?:끝났|끝냈|했|마쳤|보냈|다녀왔|갔다\s*왔|드렸|넣었|올렸|썼|끊었|만났|만들었|고쳤|챙겼|끝)(?:어요|어|다|음|네|습니다)?\s*[.!~]*$/
/** 상담 메모 · 이야기 말 — 흔한 끝냄 말이어도 메모로 둔다 */
const TALK = /(이래|이래요|래요|대요|더라|던데|는데|한데|했는데|었는데|았는데|라던|라고\s*하|\d+\s*(?:명|억|만|원|%)|기로\s*했|하기로|할\s*예정|예정이|계획이|할\s*거|한대|있대|없대)/
/** 앞날을 가리키는 말 — '다음 주 화요일에 미팅 하기로 했어' 는 끝낸 일이 아니라 약속이다 */
const FUTURE = /(내일|모레|글피|다음\s*주|담주|다음\s*달|[월화수목금토일]요일|\d+\s*(?:일|주)\s*(?:뒤|후)|\d{1,2}\s*월\s*\d{1,2}\s*일)/
/**
 * D-841 남이 한 일 — '고객이 서류 올렸어 · 대표님이 계약서 보냈어 · 한솔테크에서 입금했어' 는 내가 끝낸 할 일이 아니다.
 * 흔한 끝냄 말(DONE_CASUAL)로는 끝내지 않는다(분명히 시킨 '… 완료해 줘' 는 그대로).
 */
const OTHER_DID = /(?:고객(?:사)?|손님|대표(?:님)?|사장(?:님)?|업체|거래처|담당(?:자)?|직원|팀장(?:님)?|상대방?|저쪽|그쪽)(?:이|가|께서|에서|측에서|쪽에서)\s|[가-힣A-Za-z0-9)](?:측에서|쪽에서|에서)\s+(?:\S+\s+){0,3}\S*(?:보냈|올렸|넣었|드렸|줬|왔)/
/** 말한 업체가 그 말의 임자인가 — 업체 이름(+ 대표님 · 담당자) 바로 뒤가 '이 · 가 · 께서'('한솔테크가 서류 보냈어 · 한솔테크 대표님이 계약서 보냈어' · 업체가 한 일) */
export function clientIsSubject(text: string, clients: readonly NamedClient[], ids: readonly string[]): boolean {
  const t = text.replace(/\(주\)|㈜|주식회사/g, '')
  return clients.some((c) => {
    if (!ids.includes(c.id)) return false
    const base = c.companyName.replace(/\(주\)|㈜|주식회사|\s/g, '')
    if (base.length < 2) return false
    const head = base.slice(0, Math.min(base.length, 6)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`${head}[가-힣A-Za-z0-9()]{0,6}(?:\\s(?:대표(?:님)?|사장(?:님)?|담당자?(?:님)?|직원|쪽|측))?(?:이|가|께서)\\s`).test(t)
  })
}
/** 옮기라는 말 */
const MOVE_SAY = /(미뤄|미루|미룰|미뤄줘|연기|옮겨|옮기|넘겨|넘기|변경해|바꿔|당겨|당기)/
const MOVE_ORDER = /(?:미뤄|미뤄요|미루자|미룰래|미루기|연기\s*(?:해|하자)|옮겨|옮기자|넘겨|넘기자|당겨|당기자|(?:로|으로)\s*(?:변경\s*해|변경|바꿔))\s*(?:줘요|줘|주세요|줄래|둬|놔|$|[.!~])/
// D-817 '방금 뭐 했어 · 누구한테 보냈어 · 어디 다녀왔어 · 얼마 보냈어' 는 묻는 말이다 — 할 일 글에 '뭐' 가 들어 있다고 끝내지 않는다
// D-943 '방금 뭐라고 했어' 도 묻는 말이다(다시 읽어 달라는 말 — 끝내기가 아니다)
const QUESTION = /(\?|어떻게|방법|될까|할까|뭐야|뭐지|뭐가|뭐라고|뭐\s*(?:했|한|보냈|끝났|끝냈|넣었|드렸|마쳤|올렸|썼|샀|받았|만들었|적었|말했|그랬|왔어|갔어)|뭘|무엇|무슨|누구|누가|어디|얼마(?!\s*전)|있나|있어\?|몇\s*(?:개|시|명|건|번|곳|군데|편|장|통|가지|권|대)|언제|왜)/
const ALL = /(?:^|\s)(?:다|전부|모두|싹|몽땅|모조리)(?=\s|$)|다\s*(?=했|끝|내일|오늘|모레|미뤄|옮겨)/
// D-943 '오늘 한 거 · 오늘 했던 거' 도 오늘 할 일(끝냈다고 표시해 달라는 말)
const SCOPE_TODAY = /오늘\s*(?:(?:한|했던|끝낸)\s*)?(?:할\s*일|할일|일정|일|거|것|꺼)(?=\s|$|[은는을를이가도])/
/** D-849 '내일 할 일 오늘로 당겨 줘 · 내일 할 일 다 모레로' — 내일에 놓인 것만('내일 할 일로 넣어 줘' 같은 넣는 말은 다른 길잡이가 먼저 받는다) */
const SCOPE_TOMORROW = /내일\s*(?:할\s*일|할일|일정|거|것|꺼)(?=\s|$|[은는을를이가도])/
const SCOPE_OVERDUE = /(?:어제\s*|지난\s*주에?\s*)?(?:밀린|지난|늦은|(?<=어제\s*)(?:못|안)\s*한|(?<=주에?\s*)(?:못|안)\s*한)\s*(?:할\s*일|할일|일정|일|거|것|꺼)(?=\s|$|[은는을를이가도들])|(?:밀린|지난|늦은)\s*(?:할\s*일|할일|일정|일|거|것|꺼)(?=\s|$|[은는을를이가도들])/
/** D-956 '안 한 거 · 못 한 거 · 아직 안 끝낸 거'(언제 것인지 말하지 않은 것) — 오늘까지 기한인데 안 끝낸 것(밀린 것 + 오늘 것 · 매일 고정은 빼고) · '오늘 안 한 거' 는 오늘 것 */
const SCOPE_UNDONE = /(?:아직\s*)?(?:못|안)\s*(?:한|끝낸|끝난)\s*(?:할\s*일|할일|일정|일|거|것|꺼)(?=\s|$|[은는을를이가도들])/
const SCOPE_TODAY_UNDONE = /오늘\s*(?:아직\s*)?(?:못|안)\s*(?:한|끝낸|끝난)\s*(?:할\s*일|할일|일정|일|거|것|꺼)(?=\s|$|[은는을를이가도들])/
/** 옮길 날 — '내일로 · 금요일로 · 12월 10일로 · 다음 주 화요일로 · 오늘로' (날짜 말 바로 뒤 '(으)로') */
// D-837 '20일로 · 월말로 · 주말로 · 다음 주 초로 · 한 달 뒤로' 도 옮길 날
/**
 * 옮길 날 — '…(으)로'. D-844 'N월 말 · 다음 달 중순 · 크리스마스 · 다음 주 · 다음 달 · 3월' 도(전에는 못 읽어 '다음 주로 미뤄 줘' 가 **내일**로 읽혔다).
 * 짧은 말('다음 주 · 다음 달 · N월')은 긴 말(다음 주 초 · 다음 달 5일 · N월 N일) 뒤에 둔다.
 */
const TO_DATE = new RegExp(
  `((?:(?:다다음|다음|이번)\\s*주\\s*)?[월화수목금토일]요일|담주\\s*[월화수목금토일]요일|(?:(?:내년|명년|(?:19|20)\\d{2}\\s*년)\\s*)?\\d{1,2}\\s*월\\s*\\d{1,2}\\s*일|\\d{1,2}\\s*\\/\\s*\\d{1,2}|다음\\s*달\\s*\\d{1,2}\\s*일|\\d+\\s*(?:일|주)\\s*(?:뒤|후)|(?:\\d{1,2}|한|두|세|석)\\s*달\\s*(?:뒤|후)|다음\\s*주말|주말|다음\\s*주\\s*초|다음\\s*달\\s*(?:초|말)|월초|월말|말일|(?:이번\\s*달|이달)\\s*말|연말|(?:이번\\s*달|이달)\\s*\\d{1,2}\\s*일|(?<![\\d월/.])(?:[12]\\d|3[01]|[1-9])\\s*일|오늘|내일|모레|글피|(?:(?:내년|명년)\\s*)?\\d{1,2}\\s*월\\s*(?:초순|초|중순|하순|말)|다음\\s*달\\s*중순|(?:이번\\s*달|이달)\\s*중순|${NAMED_DAY_SRC}|(?:(?:내년|명년)\\s*)?(?<![\\d/.])\\d{1,2}\\s*월|다다음\\s*주|다음\\s*주|담주|이번\\s*주|금주|다음\\s*달|이번\\s*달|이달)\\s*(?:으로|로)`,
)
/** 찾는 말에서 뗄 것 — 시키는 말 · 끝냄 말 · '다 · 전부' */
const VERB_STRIP =
  /(?:완료|끝냄|끝난\s*걸로|끝낸\s*걸로|한\s*걸로|했다고|체크|끝내|마무리\s*(?:했|해|지었|지어)|해결했|미뤄|미루자|미룰래|미루기|미뤄요|연기|옮겨|옮기자|넘겨|넘기자|앞당겨|당겨|당기자|변경|바꿔|끝났|끝냈|다\s*했|마쳤|처리했|완료했|보냈|다녀왔|갔다\s*왔|드렸|넣었|올렸|썼|끊었|만났|만들었|고쳤|챙겼)\S*|(?:처리|표시)\s*(?:해\S*)?|(?:해\s*)?(?:줘요|줘|주세요|줄래|둬|놔)|(?:^|\s)(?:다|전부|모두|싹|몽땅|모조리|것|거|건|그거|이거|그|저|끝|했어요|했어|했다|했음)(?=\s|$)/g

const plusDay = (d: string, n: number): string => {
  const x = new Date(`${d}T00:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
/** '오늘' · '내일' · '모레' · '12/15' */
export const dayWord = (d: string, today: string): string => (d === today ? '오늘' : d === plusDay(today, 1) ? '내일' : d === plusDay(today, 2) ? '모레' : `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`)

/** D-848 바꿀 시각 — '(내일 )오후 4시로 · 3시 반으로 · 10시 30분으로'('2시간으로' 는 아님) · 앞의 날짜 말은 같이 옮길 날 */
const TO_TIME = /((?:오늘|내일|모레|글피|(?:(?:다다음|다음|이번)\s*주\s*)?[월화수목금토일]요일)\s*)?((?:오전|오후|아침|저녁|낮|밤|새벽)\s*)?(\d{1,2})\s*시(?!간)(?:\s*(반|\d{1,2}\s*분))?\s*(?:으로|로)/
/** D-848 날 수로 미루기 */
// D-849 '하루 당겨 줘 · 이틀 앞당겨 줘' 는 그만큼 앞으로(넷째 묶음이 당기는 말이면 음수)
/** D-940 몇 분 · 몇 시간 미루기 · 당기기 · 그런 소식 — '30분 미뤄 줘 · 1시간 반 당겨 줘 · 한 시간 늦춰 줘 · 30분 늦어진대 · 20분 당겨졌어' */
const MIN_SHIFT = /(?:(\d{1,3})\s*분|(한|두|세|\d{1,2})\s*시간(\s*반)?|반\s*시간)\s*(?:만|씩|더|정도|쯤)?\s*(?:뒤로|후로|늦게|앞으로|일찍)?\s*((?:미뤄|미루어|늦춰|연기해|앞당겨|당겨)\s*(?:줘요|줘|주세요|줄래|놔|둬)?|(?:늦어|미뤄|당겨|빨라|앞당겨)(?:진대|졌어|졌대|진다고|진대요|졌어요)|늦는대|연기(?:됐어|됐대|된대))\s*[.!~]*$/
const SHIFT = /(?:(하루|이틀|사흘|나흘)|(\d{1,3})\s*일|(\d{1,2})\s*주일?|한\s*주|일주일)\s*(?:만|씩|더|정도|쯤)?\s*(?:앞으로\s*)?(?=(미뤄|미루|미룰|연기|늦춰|앞당겨|당겨|당기))/
/**
 * D-849 끝낸 할 일을 다시 여는 말 — '○○ 완료 취소해 줘 · 체크 풀어 줘 · 다시 살려 줘 · 안 끝난 걸로 해 줘 · 미완료로 바꿔 줘'.
 * 계약 · 입금 · 서류 받음을 되돌리라는 말('계약 완료 취소 · 입금 취소')은 할 일이 아니다.
 */
const REOPEN_SAY =
  /(?:완료|끝낸\s*(?:거|것)|끝난\s*(?:거|것)|끝냄|체크)\s*(?:를|을|한\s*(?:거|것))?\s*(?:취소|해제|풀어|빼)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|놔|둬|$)|다시\s*(?:살려|되살려)\s*(?:줘요|줘|주세요|줄래|놔|$)|(?:미완료|진행\s*중|안\s*끝난\s*(?:걸|것으)|아직\s*안\s*(?:한|끝난)\s*(?:걸|것으)|안\s*한\s*(?:걸|것으))로\s*(?:해|바꿔|돌려|표시)/
const REOPEN_NOT = /(계약\s*완료|입금|수금|결제|받음|보냄|보냈어요)/
/** 다시 여는 말에서 뗄 것 — 먼저 말 덩어리('완료 취소 · 다시 살려 · 안 끝났어'), 그다음 군말 */
const REOPEN_PHRASE =
  /(?:완료|끝낸\s*(?:거|것)|끝난\s*(?:거|것)|끝냄|체크)\s*(?:를|을|한\s*(?:거|것))?\s*(?:취소|해제|풀어|빼)\S*|다시\s*(?:살려|되살려)\S*|(?:미완료|진행\s*중|안\s*끝난\s*(?:걸|것으)|아직\s*안\s*(?:한|끝난)\s*(?:걸|것으)|안\s*한\s*(?:걸|것으))로\s*(?:해|바꿔|돌려|표시)\S*|(?:아직\s*)?(?:안|못)\s*(?:끝났|끝냈|했|마쳤)\S*/g
const REOPEN_FILLER = /(?:해\s*)?(?:줘요|줘|주세요|줄래|둬|놔)(?=\s|$)|(?:^|\s)(?:다시|그거|이거|것|거|건|아직)(?=\s|$)/g
/**
 * D-850 중요 표시(D-755 꼬리표)를 말로 — '○○ 중요 표시해 줘 · 급한 걸로 표시해 줘 · 별표 해 줘 · 빨간색으로 표시해 줘 · 초록색 꼬리표 달아 줘'.
 * '표시 · 별표 · 꼬리표' 가 있어야 한다('테마 초록으로 해 줘 · 중요해' 는 아니다) · '체크 표시 · 했다고 표시' 는 끝내기(DONE_SAY).
 */
const MARK_HEAD = '(?:(?:중요|급한\\s*(?:걸|거|일|것)?|긴급|우선(?:순위)?)\\s*(?:으로|로|하다고)?\\s*(?:표시|마크|꼬리표)|별표|(?:빨간|주황|파란|초록|노란)\\s*색?\\s*(?:으로|로)?\\s*(?:표시|꼬리표|마크|점)|(?:빨강|파랑|녹색|주황)\\s*(?:으로|로)?\\s*(?:표시|꼬리표|마크|점))'
const MARK_SAY = new RegExp(`${MARK_HEAD}\\s*(?:를|을)?\\s*(?:해|달아|붙여|쳐|찍어|해\\s*놔|해\\s*둬)?\\s*(?:줘요|줘|주세요|줄래|놔|둬)`)
const MARK_OFF = /(?:중요\s*표시|중요|별표|표시|꼬리표|마크)\s*(?:를|을)?\s*(?:빼|풀어|해제|없애|떼)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|놔|둬|$)/
const MARK_COLOR: readonly [RegExp, TodoMarkColor][] = [[/주황/, 'orange'], [/파란|파랑/, 'blue'], [/초록|녹색/, 'green'], [/빨간|빨강/, 'red']]
/** 표시 말에서 뗄 것 — 먼저 말 덩어리('중요 표시 빼 · 빨간색으로 표시해'), 그다음 말끝 · 군말 */
const MARK_PHRASE = new RegExp(`(?:중요\\s*표시|중요|별표|표시|꼬리표|마크)\\s*(?:를|을)?\\s*(?:빼|풀어|해제|없애|떼)\\S*|${MARK_HEAD}\\S*`, 'g')
const MARK_FILLER = /(?:(?:해|달아|붙여|쳐|찍어)\s*)?(?:줘요|줘|주세요|줄래|둬|놔)(?=\s|$)|(?:^|\s)(?:좀|것|거|건|그거|이거)(?=\s|$)/g
/** D-933 '알림 빼 줘 · 꺼 줘 · 취소해 줘 · 풀어 줘' — 걸어 둔 알림 거두기 */
const REMIND_OFF = /(?:알림|알람|리마인더)\s*(?:을|를|은|는|도)?\s*(?:빼|꺼|끄|취소|해제|없애|풀어)/
const REMIND_OFF_PHRASE = /(?:알림|알람|리마인더)\s*(?:을|를|은|는|도)?\s*(?:빼|꺼|끄|취소|해제|없애|풀어)\S*/g
/** D-931 '1시간 전에 · 30분 전에 알려 줘 · 10분 전에 알림' — 이미 넣은 할 일에 알림 달기 */
const REMIND_ON = /(?:(\d{1,3})\s*(분|시간)|(하루|1\s*일|이틀|2\s*일))\s*전에?\s*(?:알려|알림|리마인드)/
/** D-849 '방금 넣은 거 · 아까 적은 할 일 · 마지막에 넣은 거 · 방금 거' — 가장 최근에 넣은 할 일('마지막 할 일' 은 목록의 끝 줄일 수도 있어 받지 않는다 · D-817) */
const RECENT =
  /(?:^|\s)(?:(?:방금|아까|좀\s*전에?|조금\s*전에?)\s*(?:(?:넣은|적은|추가한|등록한|만든|올린|말한)\s*)?|(?:마지막에|마지막으로|맨\s*나중에|제일\s*나중에)\s*(?:넣은|적은|추가한|등록한|만든|올린)\s*)(?:거|것|건|할\s*일|일정|약속|그거)(?:을|를|은|는|도)?(?=\s|$)/
/** 할 일 글 맨 앞의 시각('오후 3시 · 3시 반 · 10시~12시') */
const HEAD_TIME = /^(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\s)?\d{1,2}시(?:\s(?:반|\d{1,2}분))?(?:~(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\s)?\d{1,2}시(?:\s(?:반|\d{1,2}분))?)?\s+/
/** D-848 할 일 글의 시각 바꾸기 — 맨 앞에 시각이 있으면 바꾸고 없으면 붙인다 */
/** 할 일 글 맨 앞 동안의 끝 시각('3시~4시 반 미팅' → '4시 반') — 맨 앞 시각이 그 앞(오후)이면 그 때 말을 이어받는다 */
const HEAD_RANGE_END = /^(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\s)?\d{1,2}시(?:\s(?:반|\d{1,2}분))?~((?:(?:오전|오후|아침|저녁|낮|밤|새벽)\s)?\d{1,2}시(?:\s(?:반|\d{1,2}분))?)/
export const withTodoTime = (content: string, time: string): string => `${time} ${String(content ?? '').replace(HEAD_TIME, '').trim()}`.slice(0, 200)

/** 찾을 낱말 — 조사 · 붙은 '했어' · 군말을 뗀다 */
const wordsOf = (rest: string): string[] =>
  rest
    // '운동했어' · '통화했음' — 붙은 '했어' 를 뗀다
    .replace(/(\S{2,}?)(?:했|하였)(?:어요|어|다|음|네|습니다)?(?=\s|$)/g, '$1')
    .split(/\s+/)
    .map((w) => dropWordParticle(w.replace(/(?:은|는|이|가|을|를|도|로|으로|에|에서|하고|랑|이랑)$/, (m) => (w.length - m.length >= 2 ? '' : m))))
    .map((w) => w.trim())
    // D-949 '방금 · 막 · 이제 · 드디어 미팅 끝났어' 의 때 말은 찾을 낱말이 아니다
    .filter((w) => w.length >= 1 && !/^(?:할|일|일정|하기|해|하|좀|것|거|방금|막|이제|드디어|지금|아까)$/.test(w))
    .slice(0, 8)

/** 이 말이 할 일 끝내기 · 옮기기인가 — 아니면 null(다른 길잡이가 본다) */
/** D-862 고맙다는 인사('수고했어 · 고생했어 · 애썼어')는 끝낸 일이 아니다 — '수고' 가 든 할 일을 끝낸 것으로 읽지 않게 */
const THANKS = /^(?:오늘(?:도)?\s*|정말\s*|진짜\s*|너무\s*|덕분에\s*)*(?:수고|고생|애)\s*(?:많이\s*)?(?:많았|했|하셨|썼|쓰셨)[가-힣]{0,6}\s*[.!~]*$/
/** D-862 내 상태 · 기분을 말한 한 마디('퇴근했어 · 피곤했어 · 도착했어 · 깜빡했어')도 끝낸 할 일이 아니다 — 그 낱말이 든 할 일을 끝내지 않게.
 *  '신고했어 · 제출했어 · 입금했어' 처럼 한 일을 말한 것은 그대로 */
const MOOD = /^(?:오늘(?:도)?\s*|방금\s*|이제\s*|막\s*|지금\s*|나\s*|저\s*)*(?:피곤|깜빡|실수|걱정|후회|착각|긴장|당황|감동|실망|만족|지각|야근|퇴근|출근|도착|고민|생각|감사|미안|죄송)\s*(?:했|하셨)[가-힣]{0,4}\s*[.!~]*$/

export function todoEditCommand(text: string, today: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): TodoEditCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/^[?,.!~\s]+/, '').trim()
  if (t.length < 4 || t.length > 80 || QUESTION.test(t)) return null
  if (THANKS.test(t) || MOOD.test(t)) return null
  // D-804 '안 끝났어 · 아직 못 했어 · 미루지 마' 는 끝내라 · 옮기라는 말이 아니다('못 한 할 일 다 오늘로' 의 '못 한' 은 꾸미는 말이라 그대로)
  // D-807 '완료해도 돼 · 미뤄야 해' 도 시킨 말이 아니다
  // D-849 끝낸 할 일을 다시 여는 말은 부정문이 아니다('안 끝난 걸로 해 줘 · 완료 취소해 줘') — 부정문 검사보다 먼저 본다
  if (askish(t)) return null
  if (REOPEN_SAY.test(t) && !REOPEN_NOT.test(t)) {
    const rids = findClients(t, clients, aliases)
    const rid = rids.length === 1 ? rids[0] : null
    const rw = wordsOf(stripTodoWords(t.replace(REOPEN_PHRASE, ' ')).replace(REOPEN_FILLER, ' ').replace(/[.,!~?]/g, ' '))
    // 무엇을 다시 열지 말하지 않았으면 하지 않는다('완료 취소해 줘' 만으로는 모른다)
    if (!rw.length && !rid) return null
    return { action: 'reopen', words: rw, to: '', clientId: rid, all: false, scope: 'any', casual: false, heard: `${rw.length ? `'${rw.join(' ')}'` : '그 업체 할 일'} 다시 열기` }
  }
  if (negated(t)) return null
  // D-931 이미 넣은 할 일에 알림 달기 — '한솔테크 미팅 1시간 전에 알려 줘 · 세무사 통화 10분 전에 알림 · 방금 넣은 거 30분 전에 알려 줘'
  //   (시각 · 날짜를 같이 말한 '내일 3시 미팅 30분 전에 알려 줘' 는 새 할 일 — 할 일 넣기가 먼저 받는다)
  // D-933 걸어 둔 알림 거두기 — '세무사 통화 알림 빼 줘 · 한솔테크 미팅 알림 취소해 줘 · 방금 넣은 거 알림 꺼 줘'(무엇인지 말한 것만 — '알림 꺼 줘' 는 알림 설정)
  if (REMIND_OFF.test(t)) {
    const oids = findClients(t, clients, aliases)
    const oid = oids.length === 1 ? oids[0] : null
    const orM = RECENT.exec(t)
    const obase = (orM ? t.replace(orM[0], ' ') : t).replace(REMIND_OFF_PHRASE, ' ').replace(/(?:해\s*)?(?:줘요|줘|주세요|줄래)(?=\s|$)/g, ' ')
    const ow = wordsOf(stripTodoWords(obase).replace(/[.,!~?]/g, ' '))
    const orecent = !!orM && !ow.length
    if (ow.length || oid || orecent) {
      const what = orecent ? '방금 넣은 할 일' : ow.length ? `'${ow.join(' ')}'` : '그 업체 할 일'
      return { action: 'remind', words: ow, to: '', ...(orecent ? { recent: true } : {}), clientId: oid, all: false, scope: 'any', casual: false, lead: -1, heard: `${what} 알림 빼기` }
    }
  }
  // D-934 넣으라는 말이 같이 있으면('… 미팅 넣고 하루 전에 알려 줘') 새 할 일이다 — 할 일 넣기가 받는다
  const leadM = /(?:넣고|추가하고|잡고|적고|등록하고|넣어\s*줘|추가해\s*줘)/.test(t) ? null : REMIND_ON.exec(t)
  if (leadM) {
    const lead = leadM[3] ? (/이틀|2/.test(leadM[3]) ? 2880 : 1440) : Math.min(180, Number(leadM[1]) * (leadM[2] === '시간' ? 60 : 1))
    const lids = findClients(t, clients, aliases)
    const lid = lids.length === 1 ? lids[0] : null
    const lrM = RECENT.exec(t)
    const lbase = (lrM ? t.replace(lrM[0], ' ') : t).replace(REMIND_ON, ' ').replace(/(?:해\s*)?(?:줘요|줘|주세요|줄래)(?=\s|$)/g, ' ')
    const lw = wordsOf(stripTodoWords(lbase).replace(/[.,!~?]/g, ' '))
    const lrecent = !!lrM && !lw.length
    if (!lw.length && !lid && !lrecent) return null
    const what = lrecent ? '방금 넣은 할 일' : lw.length ? `'${lw.join(' ')}'` : '그 업체 할 일'
    return { action: 'remind', words: lw, to: '', ...(lrecent ? { recent: true } : {}), clientId: lid, all: false, scope: 'any', casual: false, lead, heard: `${what} ${leadWord(lead)} 전에 알림` }
  }
  // D-850 중요 표시 달기 · 빼기 — 무엇에 달지 말하지 않았으면 하지 않는다
  const markOff = MARK_OFF.test(t) && !/(?:체크|완료)\s*(?:표시)?\s*(?:를|을)?\s*(?:빼|풀어|해제)/.test(t)
  if (markOff || MARK_SAY.test(t)) {
    const mids = findClients(t, clients, aliases)
    const mid = mids.length === 1 ? mids[0] : null
    // D-904 '방금 넣은 거 중요 표시해 줘' — 낱말이 아니라 가장 최근에 넣은 할 일(옮기기 · 끝내기와 같은 읽기)
    const mrM = RECENT.exec(t)
    // '방금 넣은 세무사 통화 중요 표시해 줘' — 꾸미는 말('방금 넣은')은 찾는 낱말이 아니다(옮기기 · 끝내기와 같게 · 전에는 낱말로 세어 못 찾았다)
    const mbase = mrM ? t.replace(mrM[0], ' ') : t.replace(/(?:^|\s)(?:방금|아까|좀\s*전에?|조금\s*전에?|마지막에|마지막으로)\s*(?:넣은|적은|추가한|등록한|만든|올린|말한)(?=\s)/, ' ')
    const mw = wordsOf(stripTodoWords(mbase.replace(MARK_PHRASE, ' ')).replace(MARK_FILLER, ' ').replace(/[.,!~?]/g, ' '))
    const mrecent = !!mrM && !mw.length
    if (!mw.length && !mid && !mrecent) return null
    const mark: TodoMarkColor | null = markOff ? null : (MARK_COLOR.find(([re]) => re.test(t))?.[1] ?? 'red')
    const what = mrecent ? '방금 넣은 할 일' : mw.length ? `'${mw.join(' ')}'` : '그 업체 할 일'
    return { action: 'mark', words: mw, to: '', ...(mrecent ? { recent: true } : {}), clientId: mid, all: false, scope: 'any', casual: false, mark, heard: mark ? `${what} ${TODO_MARK_WORD[mark]} 표시` : `${what} 표시 빼기` }
  }
  // D-905 방금 넣은 할 일의 업체 바꾸기 — '방금 넣은 할 일 다움에너지로 바꿔 줘 · 방금 넣은 거 업체 다움에너지로 고쳐 줘'
  //   (이어 묻기가 할 일을 넣은 뒤의 '아니 다움에너지 · 그거 다움에너지로 바꿔 줘' 를 이 꼴로 넘긴다) — 업체 이름 하나뿐일 때만
  const recentC = RECENT.exec(t)
  if (recentC) {
    const rem = t.replace(recentC[0], ' ').trim()
    const vm = /^(?:(?:업체|고객사?|회사|거래처)(?:를|을|는)?\s+)?(\S+?)\s*(?:으로|로)\s*(?:바꿔|고쳐|옮겨|변경해|수정해)\s*(?:줘요|줘|주세요|줄래|놔|둬)?\s*[.!~]*$/.exec(rem)
    const ids = vm ? findClients(vm[1], clients, aliases) : []
    if (vm && ids.length === 1) {
      const name = clients.find((c) => c.id === ids[0])?.companyName ?? ''
      return { action: 'client', words: [], to: '', recent: true, toClient: ids[0], clientId: null, all: false, scope: 'any', casual: false, heard: `방금 넣은 할 일 → ${name}` }
    }
  }
  // D-839 '○○ 설립일 3월 5일로 바꿔 줘' 는 회사 정보를 고치라는 말이다 — 할 일 옮기기가 아니다(해를 말했으면 업체 정보 고치기가 먼저 받는다)
  if (/(?:설립일|개업일|창립일|사업자\s*(?:등록)?\s*번호)/.test(t) && /(?:바꿔|고쳐|수정|변경|정정)/.test(t)) return null
  // D-940 몇 분 · 몇 시간 미루기 · 당기기 — '세무사 미팅 30분 미뤄 줘 · 1시간 당겨 줘 · 오늘 미팅 30분 늦어진대'(남이 바꾼 소식은 한 번 누르게)
  //   할 일 글 맨 앞 시각만 그만큼 옮긴다(날짜 그대로 · 시각이 없는 할 일은 찾지 않는다). 전에는 대화로 갔다(D-848 — 날짜를 옮기지 않으려고 받지 않았다)
  {
    const sm = MIN_SHIFT.exec(t)
    if (sm && !negated(t) && !askish(t)) {
      const mins = sm[1] ? Number(sm[1]) : sm[2] ? (({ 한: 1, 두: 2, 세: 3 } as Record<string, number>)[sm[2]] ?? Number(sm[2])) * 60 + (sm[3] ? 30 : 0) : 30
      const back = /당겨|당기|앞당|빨라|일찍/.test(sm[4])
      const news = /(?:진대|졌어|졌대|진다고|는대|됐어|됐대|된대)/.test(sm[4])
      if (mins > 0 && mins <= 12 * 60) {
        const ids = findClients(t, clients, aliases)
        const clientId = ids.length === 1 ? ids[0] : null
        const recentS = RECENT.exec(t)
        let rest = t.replace(sm[0], ' ')
        if (recentS) rest = rest.replace(recentS[0], ' ')
        const said: TodoEditScope = SCOPE_TODAY.test(rest) ? 'today' : SCOPE_TOMORROW.test(rest) ? 'tomorrow' : 'any'
        rest = rest.replace(SCOPE_TODAY, ' ').replace(SCOPE_TOMORROW, ' ')
        const words = wordsOf(stripTodoWords(rest).replace(VERB_STRIP, ' ').replace(/[.,!~?]/g, ' '))
        const recent = !!recentS && !words.length
        if (words.length || clientId || recent || said !== 'any') {
          const what = recent ? '방금 넣은 할 일' : words.length ? `'${words.join(' ')}'` : said === 'today' ? '오늘 할 일' : said === 'tomorrow' ? '내일 할 일' : '그 업체 할 일'
          const amount = mins % 60 === 0 ? `${mins / 60}시간` : mins > 60 ? `${Math.floor(mins / 60)}시간 ${mins % 60}분` : `${mins}분`
          return { action: 'move', words, to: '', shiftMin: back ? -mins : mins, ...(recent ? { recent: true } : {}), clientId, all: false, scope: said, casual: false, ...(news ? { ask: true } : {}), heard: `${what} ${amount} ${back ? '앞으로' : '뒤로'}` }
        }
      }
    }
  }
  // D-848 하루보다 짧게 미루라는 말('30분 미뤄 줘 · 한 시간 뒤로 · 오후로 미뤄 줘')은 날짜를 옮기라는 말이 아니다 — 전에는 **내일**로 옮겼다(대화가 받는다)
  if (/(?:\d+\s*분|\d+\s*시간|한\s*시간|두\s*시간|반\s*시간|조금|잠깐)\s*(?:만|씩|더|정도|쯤)?\s*(?:뒤로|후로|늦게)?\s*(?:미뤄|미루|미룰|연기|늦춰|옮겨)|(?:오전|오후|저녁|아침|점심|밤)\s*(?:으로|로)\s*(?:미뤄|미루|옮겨|바꿔|변경)/.test(t)) return null
  // D-849 '무기한 미뤄 줘 · 언젠가로 미뤄 줘' 는 날짜가 없다 — 내일로 옮기지 않는다(할 일은 늘 기한이 있다 · 대화가 받는다)
  if (/(?:무기한|기약\s*없이|언젠가|나중으로)/.test(t) && /미뤄|미루|연기|옮겨/.test(t)) return null
  // D-848 시각을 바꾸라는 말 — '○○ 미팅 4시로 바꿔 줘 · 시간 오후 3시 반으로 옮겨 줘 · 내일 오후 2시로 옮겨 줘'(날짜 + 시각)
  const timeM = TO_TIME.exec(t)
  // D-849 '당겨 줘' 는 어디로(날짜 · 시각 · 날 수)를 말했을 때만 — '앞당겨 줘' 만으로는 며칠인지 모른다
  const move = MOVE_SAY.test(t) && MOVE_ORDER.test(t) && (/미뤄|미루|미룰|연기/.test(t) || TO_DATE.test(t) || !!timeM || (/당겨|당기/.test(t) && SHIFT.test(t)))
  // D-849 '○○ 계약 끝내 줘 · 구독 끝내 줘' 는 할 일을 끝내라는 말이 아니다(계약 · 구독을 그만두라는 말일 수 있다 — 말로 하지 않는다)
  const doneSay = !move && DONE_SAY.test(t) && !/(?:계약|거래|구독|이용)(?:을|를|은|는)?\s*끝내/.test(t)
  const ids = findClients(t, clients, aliases)
  const clientId = ids.length === 1 ? ids[0] : null
  // D-841 업체가 한 일('한솔테크가 서류 올렸어')도 남이 한 일이다 — 업체 이름 바로 뒤가 '이 · 가'
  const clientDid = clientIsSubject(t, clients, ids)
  const casual = !move && !doneSay && DONE_CASUAL.test(t) && !TALK.test(t) && !FUTURE.test(t) && t.length <= 40 && !OTHER_DID.test(t) && !clientDid
  if (!move && !doneSay && !casual) return null
  const toM = move ? TO_DATE.exec(t) : null
  // 짧은 말('다음 주 · 다음 달 · 크리스마스 · 3월')은 '에' 를 붙여 읽는다(날짜 읽는 곳이 그 꼴로 안다)
  let to = toM ? dateOfTalk(toM[1], today) || dateOfTalk(`${toM[1]}에`, today) : ''
  // '오늘로' 는 오늘 · 그 밖에 지난 날(dateOfTalk 가 '' — 지난 날은 안 읽음)은 옮기지 않는다
  if (move && toM && !to) return null
  // D-848 시각 앞에 놓인 날짜 말('내일 오후 2시로') — 그날로도 옮긴다
  const time = move && timeM ? `${timeM[2] ? `${timeM[2].trim()} ` : ''}${Number(timeM[3])}시${timeM[4] ? ` ${timeM[4].replace(/\s/g, '')}` : ''}` : ''
  const timeDay = move && timeM && !toM && timeM[1] ? dateOfTalk(timeM[1], today) : ''
  if (timeDay) to = timeDay
  // D-848 날 수로 미루기 — '하루 · 이틀 · 3일 · 일주일 · 2주 미뤄 줘'('… 뒤로' 는 위의 옮길 날이 받는다)
  const shiftM = move && !toM && !timeM ? SHIFT.exec(t) : null
  const days = shiftM ? (shiftM[1] ? ({ 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4 } as Record<string, number>)[shiftM[1]] : shiftM[2] ? Number(shiftM[2]) : shiftM[3] ? Number(shiftM[3]) * 7 : 7) : 0
  if (days < 0 || days > 366) return null
  const shift = shiftM && /당/.test(shiftM[4] ?? '') ? -days : days
  const said: TodoEditScope = SCOPE_TODAY_UNDONE.test(t) ? 'today' : SCOPE_OVERDUE.test(t) ? 'overdue' : SCOPE_UNDONE.test(t) ? 'undone' : SCOPE_TODAY.test(t) ? 'today' : move && SCOPE_TOMORROW.test(t) ? 'tomorrow' : 'any'
  const all = ALL.test(t) && (said !== 'any' || /할\s*일|할일|일정/.test(t))
  // 찾는 낱말 — 옮길 날 · 날짜 말 · 할 일 낱말 · 시키는 말 · 군말을 뗀 나머지
  let rest = toM ? t.replace(toM[0], ' ') : t
  if (timeM) rest = rest.replace(timeM[0], ' ').replace(/(?:^|\s)(?:시간|시각)(?:을|를|은|는)?(?=\s|$)/g, ' ')
  if (shiftM) rest = rest.replace(shiftM[0], ' ')
  rest = rest.replace(SCOPE_TODAY_UNDONE, ' ').replace(SCOPE_OVERDUE, ' ').replace(SCOPE_UNDONE, ' ').replace(SCOPE_TODAY, ' ')
  if (said === 'tomorrow') rest = rest.replace(SCOPE_TOMORROW, ' ')
  // D-849 '방금 넣은 거 · 마지막에 넣은 할 일' — 낱말이 아니라 가장 최근에 넣은 할 일
  const recentM = RECENT.exec(rest)
  if (recentM) rest = rest.replace(recentM[0], ' ')
  // '방금 넣은 세무사 통화' — 꾸미는 말만 떼고 낱말(세무사 통화)로 찾는다
  else rest = rest.replace(/(?:^|\s)(?:방금|아까|좀\s*전에?|조금\s*전에?|마지막에|마지막으로)\s*(?:넣은|적은|추가한|등록한|만든|올린|말한)(?=\s)/, ' ')
  // D-943 '오늘 한 거 · 했던 거 · 한 일 다 체크해 줘' — '한 · 했던' 은 찾을 낱말이 아니다(전에는 '한' 이 든 할 일 — 한솔테크 미팅 — 을 끝내려 했다)
  rest = rest.replace(/(?:^|\s)(?:한|했던|끝낸|마친|해\s*둔|해\s*놓은)\s*(?=(?:거|것|건|일|게)(?:\s|$|[을를은는이가도]))/g, ' ')
  rest = stripTodoWords(rest).replace(VERB_STRIP, ' ').replace(/[.,!~?]/g, ' ')
  const words = wordsOf(rest)
  const recent = !!recentM && !words.length
  // 흔한 말인데 찾을 말이 없으면('다 했어') 하지 않는다 — 무엇을 했는지 모른다
  if (casual && !words.length && !clientId && !all && !recent) return null
  // D-817 무엇인지 · 어느 날인지 말하지 않은 '할 일 다 끝냈어 · 할 일 다 내일로' 는 오늘 것만 — 앞날에 적어 둔 할 일까지 한꺼번에 바꾸지 않는다
  const scope: TodoEditScope = all && said === 'any' && !words.length && !clientId ? 'today' : said
  const target = time ? `${to ? `${dayWord(to, today)} ` : ''}${josa(time, '으로/로')}` : to ? `${dayWord(to, today)}로` : shift ? (shift < 0 ? `${-shift}일 앞으로` : `${shift}일 뒤로`) : '내일로'
  const what = recent ? '방금 넣은 할 일' : all ? `${scope === 'today' ? '오늘 ' : scope === 'tomorrow' ? '내일 ' : scope === 'overdue' ? '밀린 ' : scope === 'undone' ? '안 끝낸 ' : ''}할 일 모두` : words.length ? `'${words.join(' ')}'` : scope === 'today' ? '오늘 할 일' : scope === 'tomorrow' ? '내일 할 일' : scope === 'overdue' ? '밀린 할 일' : scope === 'undone' ? '안 끝낸 할 일' : '할 일'
  return { action: move ? 'move' : 'done', words, to, ...(shift ? { shift } : {}), ...(time ? { time } : {}), ...(recent ? { recent: true } : {}), clientId, all, scope, casual, heard: move ? `${what} ${target} ${time ? '바꾸기' : '옮기기'}` : `${what} 끝내기` }
}

export interface TodoEditMatch {
  /** 바로 바꿀 할 일 */
  picked: JournalEntry[]
  /** 여럿이 비슷해 고르게 할 것(최대 5) */
  choices: JournalEntry[]
  /** '다' 라고 했는데 한 번에 못 바꾼 줄 수 */
  more?: number
  /** 한꺼번에 끝내지 않고 남긴 고객 반응 확인 할 일 수 */
  reply?: number
}

const flat = (s: string) => normName(s).replace(/\s/g, '')

/** 할 일이 지금 놓인 날(기한, 없으면 적은 날) */
const dayOf = (e: JournalEntry): string => (/^\d{4}-\d{2}-\d{2}$/.test(e.dueDate) ? e.dueDate : e.entryDate)

/** 한마디로 한꺼번에 바꾸는 줄 수 — 넘으면 몇 개가 남았는지 말한다 */
const ALL_MAX = 200

/**
 * 남은 할 일에서 찾기 — 낱말이 글(또는 업체 이름)에 들어 있는 비율로 줄 세운다.
 * 맨 앞 한 줄이 분명하면 picked 하나 · 비슷한 게 여럿이면 choices · '다' 면 맞는 것 모두.
 */
export function matchTodoEdit(cmd: TodoEditCommand, entries: readonly JournalEntry[], today: string, clientName: (id: string) => string = () => '', now = Date.now()): TodoEditMatch {
  const m = matchTodo(cmd, entries, today, clientName, now)
  // D-904 가리키는 말로 이어받은 것은 한 줄로 정해졌어도 바로 바꾸지 않는다 — 그 줄을 보여 주고 한 번 누르게('다 · 전부' 는 이어받지 않는다)
  return cmd.ask && !cmd.all && m.picked.length ? { picked: [], choices: m.picked.slice(0, 5) } : m
}

function matchTodo(cmd: TodoEditCommand, entries: readonly JournalEntry[], today: string, clientName: (id: string) => string, now: number): TodoEditMatch {
  // D-849 다시 열기는 끝낸 할 일에서 찾는다(끝낸 지 30일 안 · 가장 최근에 끝낸 것 먼저)
  const reopen = cmd.action === 'reopen'
  let open = entries.filter((e) => e.entryType === 'follow_up' && !!todoDoneOn(e, today) === reopen)
  if (reopen) open = open.filter((e) => !e.completedAt || now - Date.parse(e.completedAt) <= 30 * 86400000)
  // D-849 '방금 넣은 거' — 가장 최근에 넣은 할 일 하나(하루 안에 넣은 것만 · 그보다 오래됐으면 고르게 한다)
  if (cmd.recent) {
    const latest = [...open].filter((e) => !(cmd.action === 'move' && isDailyTodo(e))).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
    // D-904 가리키는 말('그거')로 이어받은 것은 방금(10분 안) 넣은 것만 — 넣으려다 그만둔 뒤의 '그거' 가 한참 전에 넣은 다른 할 일을 가리키지 않게
    const within = cmd.ask ? 10 * 60_000 : 86400000
    return latest && now - Date.parse(latest.createdAt) <= within ? { picked: [latest], choices: [] } : { picked: [], choices: [] }
  }
  // 매일 고정 할 일은 날짜가 없다 — 옮기기에서는 뺀다(끝내기는 '오늘 함')
  if (cmd.action === 'move') open = open.filter((e) => !isDailyTodo(e))
  // D-931 알림 달기는 시각이 있는 할 일 · 오늘이나 앞으로의 것(매일 하는 것 포함)만
  if (cmd.action === 'remind') open = open.filter((e) => HEAD_TIME.test(e.content) && (isDailyTodo(e) || (e.dueDate ?? '') >= today))
  // D-940 몇 분 미루기는 시각이 있는 할 일 · 오늘이나 앞으로의 것만
  if (cmd.action === 'move' && cmd.shiftMin) open = open.filter((e) => HEAD_TIME.test(e.content) && (e.dueDate ?? '') >= today)
  if (cmd.scope === 'today') open = open.filter((e) => isDailyTodo(e) || dayOf(e) === today)
  else if (cmd.scope === 'tomorrow') open = open.filter((e) => !isDailyTodo(e) && dayOf(e) === plusDay(today, 1))
  else if (cmd.scope === 'overdue') open = open.filter((e) => !isDailyTodo(e) && e.dueDate !== '' && e.dueDate < today)
  else if (cmd.scope === 'undone') open = open.filter((e) => !isDailyTodo(e) && e.dueDate !== '' && e.dueDate <= today)
  if (cmd.clientId) {
    const name = flat(clientName(cmd.clientId))
    open = open.filter((e) => e.clientId === cmd.clientId || (name.length >= 2 && flat(e.content).includes(name)))
  }
  const words = cmd.words.map(flat).filter((w) => w.length >= 1)
  // 업체로 이미 거른 낱말(업체 이름)은 점수에서 뺀다
  const nameFlat = cmd.clientId ? flat(clientName(cmd.clientId)) : ''
  const want = words.filter((w) => !(nameFlat && (nameFlat.includes(w) || w.includes(nameFlat))))
  const rank = (e: JournalEntry): number => {
    if (!want.length) return 1
    const hay = flat(`${e.content} ${e.clientId ? clientName(e.clientId) : ''}`)
    return want.filter((w) => hay.includes(w)).length / want.length
  }
  // 가까운 날 먼저(밀린 것 · 오늘 · 앞으로), 같은 날은 먼저 적은 것
  const near = (e: JournalEntry) => (isDailyTodo(e) ? 0 : Math.abs(Date.parse(`${dayOf(e)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)))
  const scored = open
    .map((e) => ({ e, s: rank(e) }))
    .filter((x) => x.s >= (want.length >= 3 ? 0.6 : want.length === 2 ? 0.5 : 1))
    .sort((a, b) => b.s - a.s || (reopen ? String(b.e.completedAt ?? '').localeCompare(String(a.e.completedAt ?? '')) : near(a.e) - near(b.e)) || a.e.createdAt.localeCompare(b.e.createdAt))
  if (!scored.length) return { picked: [], choices: [] }
  // D-1086 한꺼번에 끝내는 말에서 고객 반응을 확인하는 할 일은 뺀다 — 끝내면 묻지도 않은 고객이 '반응 확인함' 이 된다(D-974)
  if (cmd.all) {
    const reply = cmd.action === 'done' ? scored.filter((x) => isReplyTodo(x.e)).length : 0
    const list = scored.filter((x) => !(cmd.action === 'done' && isReplyTodo(x.e))).map((x) => x.e)
    return { picked: list.slice(0, ALL_MAX), choices: [], ...(list.length > ALL_MAX ? { more: list.length - ALL_MAX } : {}), ...(reply ? { reply } : {}) }
  }
  const top = scored[0]
  const ties = scored.filter((x) => x.s === top.s)
  // D-866 무엇인지 하나도 말하지 않은 끝내기('완료해 줘 · 끝내 줘 · 체크해 줘' — 낱말 · 업체 · 날 없음)는 남은 할 일이 하나뿐이어도 바로 끝내지 않는다 — 한 번 누르게
  if (cmd.action === 'done' && !want.length && !cmd.clientId && cmd.scope === 'any') return { picked: [], choices: ties.slice(0, 5).map((x) => x.e) }
  // 낱말이 하나도 없으면(업체 · 오늘로만) 한 줄일 때만 바로
  if (ties.length === 1 && (want.length > 0 || scored.length === 1)) return { picked: [top.e], choices: [] }
  // 같은 점수 · 같은 글이 여럿(같은 할 일을 여러 날에 적어 둠) — 가장 가까운 날 하나
  if (want.length && ties.every((x) => flat(x.e.content) === flat(top.e.content) && x.e.clientId === top.e.clientId)) return { picked: [top.e], choices: [] }
  // 낱말이 할 일 글과 꼭 같은 줄이 하나면 그 줄
  const exact = ties.filter((x) => flat(x.e.content) === want.join(''))
  if (exact.length === 1) return { picked: [exact[0].e], choices: [] }
  return { picked: [], choices: ties.slice(0, 5).map((x) => x.e) }
}

/** 미루기 규칙(journalService postponedDue 와 같음 — 길잡이를 가볍게 두려고 여기 한 벌): 내일, 기한이 이미 더 뒤면 그 다음 날 */
function postponedDue(dueDate: string, today: string): string {
  return plusDay(/^\d{4}-\d{2}-\d{2}$/.test(dueDate) && dueDate > today ? dueDate : today, 1)
}

/** 이 할 일에 줄 고친 칸 — 끝내기 · 옮기기 */
/** D-905 할 일 글 속의 업체 이름을 새 업체 이름으로(글에 옛 이름이 없으면 그대로) */
function swapName(content: string, oldName: string, newName: string): string {
  const base = (n: string) => n.replace(/\(주\)|㈜|주식회사/g, '').trim()
  for (const o of [oldName, base(oldName)]) if (o.length >= 2 && content.includes(o)) return content.replace(o, newName).slice(0, 200)
  return content
}

export function todoEditPatch(cmd: Pick<TodoEditCommand, 'action' | 'to' | 'shift' | 'time' | 'mark' | 'toClient'> & { shiftMin?: number }, e: JournalEntry, today: string, names?: (id: string) => string): Partial<JournalEntry> {
  if (cmd.action === 'done') return { completed: true }
  // D-905 업체 바꾸기 — 그 할 일의 업체 칸 + 글 속의 옛 업체 이름(날짜 · 끝냄은 그대로)
  if (cmd.action === 'client') {
    const to = cmd.toClient ?? ''
    if (!to) return {}
    const content = e.clientId && names ? swapName(e.content, names(e.clientId), names(to)) : e.content
    return { clientId: to, ...(content !== e.content ? { content } : {}) }
  }
  if (cmd.action === 'reopen') return { completed: false }
  // D-850 중요 표시는 업무 일기 표가 아니라 표시 창고(todoMarks)에 — 여기서 고칠 칸은 없다
  if (cmd.action === 'mark') return {}
  // D-940 몇 분 미루기 · 당기기 — 글 맨 앞 시각(동안이면 끝도)을 그만큼 · 날짜 그대로 · 시각이 없거나 하루를 넘으면 그대로
  if (cmd.shiftMin) {
    const at = todoClock(e.content)
    const moved = at === null ? null : at + cmd.shiftMin
    if (moved === null || moved < 0 || moved > 1439) return {}
    const range = HEAD_RANGE_END.exec(e.content)
    const endAt = range ? todoClock(range[1]) : null
    const endMoved = endAt !== null && endAt > (at ?? 0) ? endAt + cmd.shiftMin : null
    const time = endMoved !== null && endMoved <= 1439 ? `${clockLabel(moved)}~${clockLabel(endMoved)}` : clockLabel(moved)
    return { content: withTodoTime(e.content, time), completed: false }
  }
  // D-848 시각만 바꾸는 말은 날짜를 건드리지 않는다(전에는 못 알아들었다) · 날짜도 말했으면 그날로
  if (cmd.time) return { content: withTodoTime(e.content, cmd.time), ...(cmd.to ? { dueDate: cmd.to } : {}), completed: false }
  // D-848 날 수로 미루기 — 놓인 날(지났으면 오늘)에서 그만큼 뒤
  // D-849 당기기(음수)는 오늘보다 앞으로 가지 않는다
  if (cmd.shift && !cmd.to) {
    const moved = plusDay(/^\d{4}-\d{2}-\d{2}$/.test(e.dueDate) && e.dueDate > today ? e.dueDate : today, cmd.shift)
    return { dueDate: moved < today ? today : moved, completed: false }
  }
  return { dueDate: cmd.to || postponedDue(e.dueDate, today), completed: false }
}

/** '끝냈어요' · '내일로 옮겼어요' · '12/12로 옮겼어요' */
export function todoEditDoneText(cmd: Pick<TodoEditCommand, 'action' | 'to' | 'time' | 'mark' | 'lead'> & { shiftMin?: number }, n: number, today: string, firstTo = ''): string {
  if (cmd.action === 'client') return `할 일 ${n}개의 업체를 바꿨어요`
  if (cmd.action === 'remind') return (cmd.lead ?? 0) < 0 ? `할 일 ${n}개의 알림을 뺐어요` : `할 일 ${n}개에 ${(cmd.lead ?? 0) > 0 ? `${leadWord(cmd.lead ?? 0)} 전` : '그 시각'} 알림을 걸었어요`
  if (cmd.action === 'mark') return cmd.mark ? `할 일 ${n}개에 ${TODO_MARK_WORD[cmd.mark]} 표시를 달았어요` : `할 일 ${n}개의 표시를 뺐어요`
  if (cmd.action === 'done') return `할 일 ${n}개를 끝냈어요`
  if (cmd.action === 'reopen') return `할 일 ${n}개를 다시 열었어요`
  if (cmd.shiftMin) {
    const m = Math.abs(cmd.shiftMin)
    const amount = m % 60 === 0 ? `${m / 60}시간` : m > 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`
    return `할 일 ${n}개를 ${amount} ${cmd.shiftMin < 0 ? '앞당겼어요' : '미뤘어요'}`
  }
  if (cmd.time) return `할 일 ${n}개를 ${cmd.to ? `${dayWord(cmd.to, today)} ` : ''}${josa(cmd.time, '으로/로')} 바꿨어요`
  const to = cmd.to || firstTo
  return `할 일 ${n}개를 ${to ? `${dayWord(to, today)}로` : '뒤로'} 옮겼어요`
}

/**
 * D-921 남이 바꾼 일정 소식 — '한솔테크 미팅 다음 주로 미뤄졌어 · 다움에너지 미팅 3시에서 4시로 바뀌었어 · 세무사 미팅 금요일로 연기됐대'.
 * 예전에는 아무 일도 안 됐다. 옮기는 말('…로 미뤄 줘 · …로 바꿔 줘')로 고쳐 같은 할 일 옮기기에 태운다 — 시킨 말이 아니라 소식이라 부르는 쪽이 한 번 누르게 한다.
 * 어디로 옮겼는지('…로')가 없으면('미팅 연기됐어') 받지 않는다(어디로 옮길지 모른다 · 대화로).
 */
const CHANGED_TAIL = /\s*(미뤄졌|미루어졌|연기됐|연기되었|연기된|바뀌었|변경됐|변경되었|변경된|옮겨졌|당겨졌)(?:어요|어|습니다|대요|대|다고\s*(?:했어|해|함|하네|하셨어))?\s*[.!~]*$/
export function changedSay(text: string): string | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 6 || t.length > 80 || /\?/.test(t)) return null
  const m = CHANGED_TAIL.exec(t)
  if (!m) return null
  const head = t.slice(0, m.index).trim()
  if (!/(?:으로|로)$/.test(head)) return null
  const verb = /^(바뀌었|변경)/.test(m[1]) ? '바꿔 줘' : /^(옮겨졌|당겨졌)/.test(m[1]) ? '옮겨 줘' : '미뤄 줘'
  return `${head} ${verb}`
}
