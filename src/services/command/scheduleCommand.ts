/**
 * D-761 말로 일정 묻기 — "오늘 일정 뭐 있어?" · "내일 할 일 알려 줘" · "이번 주 약속 정리해 줘"
 *
 * 업무 일기 할 일(기한이 그날 · 그 주) + 매일 고정 할 일(오늘만) + 업체 다음 약속(그날 · 그 주)을 한 목록으로.
 * 늦은 할 일(기한 지남 · 안 끝남)은 오늘을 물을 때 맨 앞에. 규칙 계산이다 — AI 가 아니다.
 */
import type { JournalEntry } from '../../types/bridge'
import { dailyDoneOn, isDailyTodo } from '../journalKind'
import { dateOfTalk } from '../homeAsk/homeTalk'
import { josa } from '../../lib/josa'
import type { CommandResult, CommandRow } from './types'

export interface ScheduleQuery {
  from: string
  to: string
  /** '오늘' · '내일' · '이번 주' · '12/10' */
  label: string
  /** D-811 '밀린 일 뭐야' — 기한이 지났는데 안 끝낸 것만 */
  lateOnly?: boolean
  /** D-811 '○○ 할 일 뭐 있어' — 그 업체에 걸린 남은 할 일 · 다음 약속만(때를 말하지 않았을 때 — 길잡이가 붙인다) */
  clientId?: string
  /** D-859 업체와 때를 같이 말한 말('내일 ○○ 할 일 뭐 있어 · 이번 주 ○○ 일정') — 그 업체 것 가운데 그 기간(from ~ to) 것만 */
  dated?: boolean
  /** D-814 '매일 하는 일 뭐야' — 매일 고정 할 일만(오늘 했는지 같이) */
  dailyOnly?: boolean
  /** D-882 낱말로 — '세무사 일정 뭐 있어 · 은행 관련 할 일 · 이번 주 미팅 일정'(글에 그 낱말이 든 남은 할 일 · 약속만 · 때를 말했으면 dated) */
  word?: string
  /** D-886 중요 표시(꼬리표)한 할 일만 — '중요한 할 일 뭐 있어 · 표시해 둔 일 · 빨간색 표시한 할 일'(any = 색 상관없이 · 때를 말했으면 dated) */
  mark?: 'any' | 'red' | 'orange' | 'blue' | 'green'
  /** D-867 '내일 준비해 줘 · 내일 뭐 챙겨야 돼' — 그날 약속 · 할 일 + 약속 있는 업체의 덜 받은 서류 · 지난 돈 · 안 보낸 안내(prepRun) */
  prep?: boolean
  /** D-867 구독 고객이면 닫힌 길(말하기 대본)을 내밀지 않는다 — 길잡이가 붙인다 */
  basic?: boolean
}

const ASK = /(일정|할\s*일|할일|스케줄|약속|미팅|해야\s*(?:할|될)\s*(?:거|것|일))/
const WHAT = /(뭐|뭘|무엇|있어|있나|있니|있지|없지|없나|없니|알려|보여|정리|몇\s*(?:개|건|시)|어때|확인|읽어|말해|브리핑)/
const ADD = /(추가|넣어|넣고|적어|올려|등록|잡아)/
const PREP = /(준비|챙겨|챙길|가져가|자료|어떻게|전략|물어볼|말할|제안|설명|부터|먼저|순서|우선|좋을까|좋을지|추천|정해\s*줘|뭐\s*하는\s*(?:곳|화면|데|메뉴|거|기능)|무슨\s*(?:화면|메뉴|기능)|사용법|쓰는\s*법)/
const WHEN = /(오늘|내일|모레|이번\s*주|다음\s*주|담주|금주|주간|요일|\d+\s*월|\d+\s*일)/
/** D-811 '밀린 일 뭐야 · 늦은 거 있어 · 못 끝낸 일 알려 줘' — 기한이 지난 할 일만 */
// D-855 '빠뜨린 거 있어 · 놓친 거 있어 · 빼먹은 일' 도 밀린 일을 묻는 말('놓치면 끝나는 기한' 은 기한 목록 — 다른 길잡이)
const LATE = /(밀린|늦은|늦어진|기한\s*(?:이\s*)?지난|못\s*(?:한|끝낸)|안\s*(?:한|끝낸)|빠뜨린|놓친|빼먹은|까먹은)\s*(?:할\s*)?(?:일|거|것|업무)/
/** D-811 때만 말하고 '뭐 있어' 라고 묻는 말 — '금요일에 뭐 있어' · '내일 뭐 있지'(일정 · 할 일이라는 낱말이 없어도 · '오늘 뭐 있어' 는 오늘 브리핑이 받는다) */
const DAY_WHAT = /^(?:(?:이번\s*주|다음\s*주|담주)\s*)?(?:내일|모레|글피|[월화수목금토일]요일|(?:(?:19|20)\d{2}\s*년\s*)?\d{1,2}\s*월\s*\d{1,2}\s*일|(?:[12]\d|3[01]|[1-9])\s*일|\d+\s*(?:일|주)\s*(?:뒤|후)|월말|말일|연말|크리스마스(?:\s*이브)?|성탄절|설날|추석|새해\s*첫\s*날|어린이\s*날|어버이\s*날|현충일|광복절|개천절|한글날|삼일절)(?:에는|에|은|는|엔|날)?\s*(?:(?:오전|오후|저녁|아침|점심|밤)(?:에는|에|엔)?\s*)?(?:(?:뭐|뭐가|무슨\s*일)\s*(?:있어|있지|있나|있니|있더라|있는지|잡혀\s*있어|잡혔어|잡혀\s*있지)|(?:뭐|뭘)\s*해야\s*(?:해|돼|하지|되지|하나|하더라)|(?:일정\s*)?(?:비어\s*있(?:어|나|니|지)|비었(?:어|나|니|지)|한가(?:해|한가|하지)|시간\s*(?:돼|되나|되지|있어|있나|괜찮아)|여유\s*있(?:어|나|지)))(?:요)?\s*\??$/

/** D-844 말끝 없이 '때 + 일정' 뿐인 말의 '때' 조각들 */
const BARE_WHEN =
  /오늘|내일|모레|글피|다다음\s*주|다음\s*주|담주|이번\s*주|금주|이번\s*달|이달|다음\s*달|내년|주말|월말|말일|연말|\d+\s*(?:일|주)\s*(?:뒤|후)|\d{1,2}\s*월|\d{1,2}\s*일|[월화수목금토일]요일|초순|중순|하순|오전|오후|아침|저녁|크리스마스(?:\s*이브)?|성탄절|설날|추석|새해\s*첫\s*날|어린이\s*날|어버이\s*날|현충일|광복절|개천절|한글날|삼일절|까지|쯤|에|의|초|말/g

function plus(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/* ------------------------------------------------------------------ */
/* D-867 그날 준비 — '내일 준비해 줘 · 내일 뭐 준비해야 돼 · 금요일 미팅 뭐 챙겨야 돼' */
/* ------------------------------------------------------------------ */

const PREP_DAY = '(오늘|내일|모레|글피|(?:(?:이번\\s*주|다음\\s*주|담주)\\s*)?[월화수목금토일]요일|\\d{1,2}\\s*월\\s*\\d{1,2}\\s*일|(?:[12]\\d|3[01]|[1-9])\\s*일)'
const PREP_WHAT = '(?:뭐야|뭐\\s*있어|뭐가\\s*있어|있어|알려\\s*줘|정리해\\s*줘|보여\\s*줘)'
/**
 * 맨 앞부터 맨 끝까지 '때 + (미팅 · 약속 · 일정) + 준비 · 챙길 것' 꼴일 때만 — 무엇을 어떻게 준비할지 묻는 말('발표 준비 어떻게 해 · 미팅 자료 만들어 줘')·
 * 적는 말('미팅 준비 할 일로 넣어 줘') · 했다는 말('준비 다 했어')은 받지 않는다(대화 · 할 일 넣기가 그대로).
 */
const PREP_SAY = new RegExp(
  `^${PREP_DAY}(?:에는|에|은|는|의)?\\s*(?:(?:거|것|꺼)\\s*)?(?:(?:미팅|약속|일정|상담|회의|방문|외근|일)(?:들)?(?:을|를|은|는|에|이|가)?\\s*)?(?:미리\\s*)?(?:(?:뭐|뭘|뭐를|무엇을?)\\s*)?(?:` +
    [
      '준비\\s*(?:좀\\s*)?(?:해\\s*줘|해\\s*줄래|시켜\\s*줘)',
      `준비\\s*할\\s*(?:거|것|게)(?:\\s*(?:좀\\s*)?${PREP_WHAT})?`,
      '준비\\s*해야\\s*(?:돼|해|하지|할까|하나|되지|되나|하더라)',
      `준비물(?:이|은)?\\s*${PREP_WHAT}`,
      `챙길\\s*(?:거|것|게)(?:\\s*(?:좀\\s*)?${PREP_WHAT})?`,
      '챙겨야\\s*(?:돼|해|하지|할까|하나|되지|되나)',
      '(?:미리\\s*)?챙겨\\s*줘',
      `가져갈\\s*(?:거|것|게)\\s*${PREP_WHAT}`,
      `필요한\\s*(?:거|것|게)\\s*${PREP_WHAT}`,
      '대비\\s*해\\s*줘',
      '미리\\s*알려\\s*줘',
      '브리핑\\s*(?:좀\\s*)?(?:해\\s*줘|해\\s*줄래)?',
      // D-908 '내일 일정 알려 주고 준비할 거 챙겨 줘 · 보여 주고 챙길 거 정리해 줘' — 일정 + 준비를 이어 말한 것도 준비 한 장(일정이 들어 있다)
      `(?:알려|보여)\\s*주고\\s*(?:(?:준비\\s*할|챙길|필요한)\\s*(?:거|것|게)(?:도|은|는)?\\s*(?:좀\\s*)?(?:챙겨|알려|정리해|보여)\\s*줘|준비\\s*(?:좀\\s*)?(?:해|시켜)\\s*줘)`,
    ].join('|') +
    `)\\s*\\??$`,
)

/** D-882 낱말 + 일정 · 할 일('세무사 일정 뭐 있어') — 앞에 때 말이 올 수 있다 */
const KEY_ASK = /^(?:(오늘|내일|모레|이번\s*주|다음\s*주)\s*)?([가-힣A-Za-z0-9]{2,8}?)(?:\s*(?:관련|관련된|쪽|에\s*대한))?\s*(?:일정|할\s*일|할일|스케줄|약속)(?:만|은|는|이|가)?\s*(?:뭐|뭐가|언제|있어|있나|알려|보여|몇)[가-힣\s]*\??$/
/** 때 말이 섞인 낱말('연말까지 · 지난주 · 금요일까지 · 다음달')은 낱말이 아니다 */
const KEY_TIME = /(까지|부터|동안|마다|오늘|내일|모레|어제|그제|지난|저번|이번|다음|요일|주말|지금|이따|당장|곧|\d|(?:주|달|월|일|해|년|말|초)$)/
/** 낱말이 아닌 것 — 때 · 양 · 꾸미는 말 · 다른 갈래(중요 표시 색 · 개인 일정 · 세금 신고 날짜는 여기서 거르지 않는다) */
const KEY_STOP = /^(미룬|남은|밀린|늦은|끝낸|끝난|못한|안한|놓친|빠진|급한|새로운|같은|보낸|받은|잡힌|잡은|정한|있는|없는|하는|해야할|전부|나머지|오늘|내일|모레|글피|이번|다음|지난|저번|남은|밀린|늦은|매일|전체|모든|모두|내|우리|새|다른|중요|중요한|급한|개인|회사|고객|업체|거래처|오전|오후|저녁|아침|점심|주말|월말|연말|연초|앞으로|최근|요즘|무슨|어떤|어느|올해|내년|금주|주간|업무|작업|세금|신고|납부|빨간색|빨강|주황색|주황|파란색|파랑|초록색|초록|노란색|\d+월|\d+일|[월화수목금토일]요일)$/

export function prepQuery(text: string, today: string): ScheduleQuery | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[.!~]+$/, '').trim()
  if (t.length < 5 || t.length > 30) return null
  const m = PREP_SAY.exec(t)
  if (!m) return null
  const word = m[1].replace(/\s+/g, ' ')
  // '오늘 브리핑해 줘' 는 오늘 브리핑이 그대로 받는다 · '오늘 챙길 것' 은 알림(챙길 것) 이름과 겹친다 — 오늘은 '준비' 라고 말했을 때만
  if (word === '오늘' && !/준비/.test(t)) return null
  const day = word === '오늘' ? today : dateOfTalk(word, today) || dateOfTalk(`${word}에`, today)
  if (!day || day < today) return null
  const label = day === today ? '오늘' : day === plus(today, 1) ? '내일' : day === plus(today, 2) ? '모레' : `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`
  return { from: day, to: day, label, prep: true }
}

/**
 * D-886 중요 표시(D-755 꼬리표)한 할 일을 묻는 말 — '중요한 할 일 뭐 있어 · 중요 표시한 일 · 표시해 둔 일 · 빨간색 표시한 할 일 · 이번 주 중요한 일'.
 * 전에는 표시를 버리고 **오늘 일정 전체**를 내거나 규칙 답이 없었다. 무엇이 중요한지 **판단**을 묻는 말('뭐가 제일 중요해 · 중요한 일부터 정해 줘')은 대화로.
 */
const MARK_COLOR_ASK: readonly [RegExp, 'red' | 'orange' | 'blue' | 'green'][] = [[/주황/, 'orange'], [/파란|파랑/, 'blue'], [/초록|녹색/, 'green'], [/빨간|빨강/, 'red']]
const MARK_ASK = /(?:중요(?:한|\s*표시(?:\s*(?:한|된|해\s*(?:둔|놓은|논)))?)|(?:표시|별표|꼬리표|마크)\s*(?:한|된|해\s*(?:둔|놓은|논)|달아\s*(?:둔|놓은)|붙인)|(?:빨간|빨강|주황|파란|파랑|초록|녹)\s*색?(?:\s*(?:표시|꼬리표|마크|점))?(?:\s*(?:한|된|해\s*(?:둔|놓은)|달아\s*둔|붙인))?)\s*(?:할\s*일|일정|업무|일)(?:들)?(?:만|은|는|이|가|도)?\s*(?:뭐|뭐가|뭐야|뭐\s*있|있어|있나|있지|알려|보여|정리|몇\s*개|몇\s*건|남았)/
const MARK_NOT = /(제일|가장|젤|부터|먼저|순서|우선|정해|골라|추천|어떤\s*(?:게|것이|일이)|뭐가\s*(?:더\s*)?중요|왜|어떻게|해\s*줘$|달아|붙여|빼\s*줘|풀어)/
function markQuery(t: string, today: string): ScheduleQuery | null {
  if (t.length < 6 || t.length > 30 || !MARK_ASK.test(t) || MARK_NOT.test(t) || ADD.test(t)) return null
  // '중요한 일 뭐야 · 오늘 중요한 일 뭐 있어' 는 무엇이 중요한지 묻는 말일 수 있다(대화로) — '할 일 · 일정' 이라고 했거나 표시 · 색 · 개수를 말했을 때만
  if (/중요한\s*(?:일|업무)(?!정)/.test(t) && !/(표시|별표|꼬리표|마크|색|몇\s*(?:개|건)|남았)/.test(t)) return null
  const color = MARK_COLOR_ASK.find(([re]) => re.test(t))?.[1]
  const when = /^(오늘|내일|모레|이번\s*주|다음\s*주|이번\s*달)/.exec(t)?.[1]
  const base = when ? scheduleQuery(`${when} 일정 뭐 있어`, today) : null
  // label 은 때 말만(없으면 '오늘') — 한 장의 머리 글은 scheduleAnswer 가 표시 · 업체 이름과 함께 짓는다
  return base ? { ...base, mark: color ?? 'any', dated: true } : { from: today, to: today, label: '오늘', mark: color ?? 'any' }
}

/** 이 말이 일정을 묻는가 */
export function scheduleQuery(text: string, today: string): ScheduleQuery | null {
  const t = String(text ?? '').trim()
  {
    const marked = markQuery(t, today)
    if (marked) return marked
  }
  // D-882 낱말로 묻는 일정 — '세무사 일정 뭐 있어 · 은행 관련 할 일 뭐 있어 · 이번 주 미팅 일정 알려 줘'
  //   전에는 낱말을 버리고 **오늘 일정 전체**를 냈다. 글에 그 낱말이 든 남은 할 일 · 다음 약속만(때를 말했으면 그 기간 것만)
  {
    const key = KEY_ASK.exec(t)
    const word = key?.[2] ?? ''
    if (key && t.length <= 30 && !KEY_STOP.test(word) && !KEY_TIME.test(word) && !ADD.test(t) && !PREP.test(t)) {
      const base = key[1] ? scheduleQuery(`${key[1]} 일정 뭐 있어`, today) : null
      return base ? { ...base, word, dated: true } : { from: today, to: today, label: `'${word}'`, word }
    }
  }
  // D-873 '할 일 없는 업체 있어 · 다음 할 일 없는 고객 어디야' 는 내 일정이 아니라 업체 목록을 묻는 말이다(전에는 오늘 일정을 냈다)
  if (/없는\s*(?:업체|고객|회사|거래처)/.test(t)) return null
  // D-814 매일 고정 할 일만 — '매일 하는 일 뭐야 · 매일 고정 할 일 뭐 있어 · 매일 할 일 다 했어?'
  if (/(매일|날마다|맨날)\s*(?:하는|해야\s*하는|고정|고정된)?\s*(?:할\s*)?(?:일|거|것|업무|루틴)/.test(t) && (WHAT.test(t) || /(다\s*했|했나|했어\??$)/.test(t)) && !ADD.test(t) && !PREP.test(t) && t.length <= 30) return { from: today, to: today, label: '매일', dailyOnly: true }
  // D-811 밀린 일만 — '밀린 일 뭐야'('할 일' 이라는 낱말이 없어도 · 적는 말 · 순서 물음은 아님)
  if (LATE.test(t) && WHAT.test(t) && !ADD.test(t) && !PREP.test(t) && t.length <= 30) return { from: today, to: today, label: '밀린', lateOnly: true }
  // D-871 '제일 오래된 할 일 뭐야 · 가장 오래 밀린 일 뭐야' — 밀린 일 한 장(전에는 오늘 일정을 냈다)
  if (/(?:제일|가장|젤)\s*(?:오래된|오래\s*(?:된|밀린|묵은|안\s*한|미룬))\s*(?:할\s*)?(?:일|거|것|업무)/.test(t) && WHAT.test(t) && !ADD.test(t) && t.length <= 30) return { from: today, to: today, label: '밀린', lateOnly: true }
  // D-828 '오늘 뭐 남았어 · 남은 일 뭐야 · 할 거 뭐 남았지' — 오늘 남은 일(일정 · 할 일이라는 낱말이 없어도 · 서류 · 돈이 남았냐는 말은 아님)
  if (t.length <= 22 && /^(?:오늘\s*)?(?:(?:할\s*(?:일|거)\s*)?(?:뭐|뭐가|몇\s*개)\s*남았(?:어요?|지|나|니)?|남은\s*(?:할\s*)?(?:일|거|것)\s*(?:은|는|이|가)?\s*(?:뭐|뭐야|뭐\s*있어|있어|알려\s*줘|보여\s*줘|몇\s*개(?:야)?))\s*\??$/.test(t)) return { from: today, to: today, label: '오늘' }
  // D-828 '오후에 뭐 있어 · 저녁에 뭐 있어' — 오늘 일정
  if (/^(?:오늘\s*)?(?:오전|오후|저녁|아침|점심|밤)(?:에는|에|엔)?\s*(?:뭐|뭐가|무슨\s*일)\s*(?:있어|있지|있나|있니|잡혀\s*있어)\s*\??$/.test(t)) return { from: today, to: today, label: '오늘' }
  // D-855 '이따 뭐 있어 · 3시에 뭐 있어' — 오늘 일정 · '오늘 뭐 해야 돼'('내일 뭐 해야 돼' 와 같게 · '뭐부터' 는 순서 물음이라 대화가) · '할 일 얼마나 남았어'
  if (/^(?:오늘\s*)?(?:이따가?|좀\s*있다가?|조금\s*있다가?|(?:오전|오후|저녁|아침)?\s*\d{1,2}\s*시(?:\s*반)?(?:에|쯤|쯤에)?)\s*(?:뭐|뭐가|무슨\s*일)\s*(?:있어|있지|있나|있니|잡혀\s*있어)\s*\??$/.test(t)) return { from: today, to: today, label: '오늘' }
  if (/^오늘\s*(?:뭐|뭘)\s*해야\s*(?:해|돼|하지|되지|하나|하더라)\s*\??$/.test(t)) return { from: today, to: today, label: '오늘' }
  // D-934 '오늘 할 일 · 내일 할 거'(때 + 할 일 뿐인 말) — 그날 일정(이번 주 · 다음 주는 아래 '일정' 과 같은 읽기)
  {
    const bareTodoAsk = /^(오늘|내일|모레)\s*(?:할\s*일|할일|할\s*거|할\s*것)\s*(?:은|는|들)?\s*\??$/.exec(t)
    if (bareTodoAsk) {
      const d0 = bareTodoAsk[1] === '오늘' ? today : plus(today, bareTodoAsk[1] === '내일' ? 1 : 2)
      return { from: d0, to: d0, label: bareTodoAsk[1] }
    }
  }
  if (/^(?:오늘\s*)?할\s*(?:일|거)\s*(?:이|가|은|는)?\s*(?:얼마나|몇\s*개)\s*남았(?:어요?|지|나|니)?\s*\??$/.test(t)) return { from: today, to: today, label: '오늘' }
  // D-921 '안 끝난 일 몇 개야 · 못 끝낸 일 뭐야 · 아직 안 한 일 있어' — 오늘 남은 일(늦은 일 포함 한 장)
  if (t.length <= 22 && /^(?:오늘\s*)?(?:아직\s*)?(?:안\s*끝난|못\s*끝낸|안\s*끝낸|안\s*한|못\s*한)\s*(?:할\s*)?(?:일|거|것|업무)\s*(?:은|는|이|가)?\s*(?:뭐|뭐야|뭐\s*있어|있어|알려\s*줘|보여\s*줘|몇\s*개(?:야)?)\s*\??$/.test(t)) return { from: today, to: today, label: '오늘' }
  // D-855 '이번 주 뭐 있어 · 다음 주에 뭐 있지'(전에는 '이번 주 일정' 만 알았다) · '오늘 바빠? · 내일 한가해? · 금요일 비어? · 이번 주 바빠?' — 그날 · 그 주 일정
  {
    const weekOf = (next: boolean): ScheduleQuery => {
      const dow = new Date(`${today}T00:00:00Z`).getUTCDay()
      const monday = plus(today, (next ? 7 : 0) - ((dow + 6) % 7))
      return next ? { from: monday, to: plus(monday, 6), label: '다음 주' } : { from: today, to: plus(monday, 6), label: '이번 주' }
    }
    // D-921 '이번 주 뭐 해야 돼 · 다음 주에 뭐 해야 하지'('오늘 · 내일 뭐 해야 돼' 와 같게)
    const wk = /^(이번|다음)\s*주(?:에는|에|는|엔)?\s*(?:(?:뭐|뭐가|무슨\s*일)\s*(?:있어|있지|있나|있니|잡혀\s*있어)|(?:뭐|뭘)\s*해야\s*(?:해|돼|하지|되지|하나|하더라))\s*\??$/.exec(t)
    if (wk) return weekOf(wk[1] === '다음')
    const busy = /^(오늘|내일|모레|(?:(?:이번|다음)\s*주\s*)?[월화수목금토일]요일|이번\s*주|다음\s*주)(?:에는|에|은|는|엔)?\s*(?:많이\s*|좀\s*)?(?:바빠|바쁘지|바쁜가|한가해|한가하지|한가한가|비어|비었어|비어\s*있어|시간\s*(?:돼|되나|있어|괜찮아))\s*\??$/.exec(t)
    // D-871 '오늘 누구 만나 · 내일 누구 만나지 · 이번 주 약속 누구누구야 · 금요일 누구랑 미팅이야' — 그날 · 그 주 일정(약속이 누구와인지는 일정 줄에 있다)
    const meet = /^(오늘|내일|모레|(?:(?:이번|다음)\s*주\s*)?[월화수목금토일]요일|이번\s*주|다음\s*주)(?:에는|에|은|는|엔)?\s*(?:누구(?:누구)?\s*(?:를|랑|하고|와)?\s*(?:만나|보기로|뵙기로|만나기로|미팅|약속)[가-힣]{0,5}(?:\s*했[가-힣]{0,3})?|(?:약속|미팅|만날\s*사람|만나는\s*사람)\s*(?:은|는|이|가)?\s*누구(?:누구)?[가-힣]{0,4})\s*\??$/.exec(t)
    const when = (busy ?? meet)?.[1]
    if (when) {
      if (/^(?:이번|다음)\s*주$/.test(when)) return weekOf(when.startsWith('다음'))
      const d0 = when === '오늘' ? today : dateOfTalk(`${when}에`, today)
      if (d0) return { from: d0, to: d0, label: d0 === today ? '오늘' : d0 === plus(today, 1) ? '내일' : `${Number(d0.slice(5, 7))}/${Number(d0.slice(8))}` }
    }
  }
  // D-828 '주말에 뭐 있어 · 이번 주말 일정 · 다음 주말 약속 있어' — 토 · 일 이틀
  if (/주말/.test(t) && !/주말마다/.test(t) && (WHAT.test(t) || ASK.test(t)) && !ADD.test(t) && !PREP.test(t) && t.length <= 24) {
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay()
    const sat = plus(today, (6 - dow + 7) % 7 + (/다음\s*주말|담주\s*주말/.test(t) ? 7 : 0))
    // 오늘이 일요일이면 '주말' 은 오늘(어제 토요일은 지났다)
    return dow === 0 && !/다음\s*주말|담주\s*주말/.test(t) ? { from: today, to: today, label: '주말' } : { from: sat, to: plus(sat, 1), label: /다음\s*주말|담주\s*주말/.test(t) ? '다음 주말' : '주말' }
  }
  // D-828 '다음 미팅 언제야 · 다음 약속 뭐야'(업체 이름 없이) — 앞으로 2주
  if (/^다음\s*(?:미팅|약속|일정)\s*(?:은|는|이|가)?\s*(?:언제|뭐|누구)/.test(t) && t.length <= 20) return { from: today, to: plus(today, 14), label: '앞으로 2주' }
  // D-811 '금요일에 뭐 있어' — 때 + '뭐 있어' 뿐인 말은 그날 일정
  if (!ASK.test(t) && DAY_WHAT.test(t)) {
    const d0 = dateOfTalk(t, today)
    // 날짜로 읽지 못한 말은 받지 않는다(오늘로 잘못 답하지 않게)
    if (!d0) return null
    return { from: d0, to: d0, label: d0 === today ? '오늘' : d0 === plus(today, 1) ? '내일' : `${Number(d0.slice(5, 7))}/${Number(d0.slice(8))}` }
  }
  // D-844 말끝 없이 때 + '일정' 뿐인 말('모레 일정 · 12월 15일 일정 · 다음 달 일정')도 일정을 묻는 말이다(약속 · 미팅으로 끝나는 말은 넣을 약속일 수 있어 받지 않는다)
  const bareHead = t.replace(/(?:일정|스케줄)\s*(?:은|는)?\s*\??$/, '')
  const bare =
    t.length <= 20 && bareHead !== t && bareHead.trim().length >= 2 && !ADD.test(t) &&
    // 때 말을 다 떼면 남는 것이 없어야 한다('이번 달 세금 일정' 은 내 일정이 아니라 세금 신고 날짜를 묻는 말 — 대화가 답한다)
    bareHead.replace(BARE_WHEN, '').replace(/[\s]/g, '') === ''
  if (!ASK.test(t) || (!WHAT.test(t) && !bare) || ADD.test(t)) return null
  // D-836 '오늘 미팅 메모 정리해 줘 · 회의 내용 요약해 줘' 는 일정 목록이 아니라 적어 둔 글을 정리해 달라는 말(대화가 답한다)
  if (/(?:미팅|회의|약속|상담|통화|면담)\s*(?:메모|회의록|내용|녹음|결과|후기|기록)/.test(t)) return null
  // '○○ 미팅 뭐 준비해?' · '무엇부터 할까 · 순서 정해 줘' 는 일정 목록이 아니라 준비 · 순서 물음(AI 가 할 일 · 업체 자료를 보고)
  if (PREP.test(t)) return null
  // '미팅 · 약속' 만 있고 때(오늘 · 내일 · 이번 주 · 요일 · 날짜)가 없으면 일정 묻기로 보지 않는다
  if (!/(일정|스케줄|할\s*일|할일)/.test(t) && !WHEN.test(t)) return null
  if (/이번\s*주|금주|주간/.test(t)) {
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay()
    const monday = plus(today, -((dow + 6) % 7))
    return { from: today, to: plus(monday, 6), label: '이번 주' }
  }
  if (/다음\s*주|담주/.test(t) && !/요일/.test(t)) {
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay()
    const monday = plus(today, 7 - ((dow + 6) % 7))
    return { from: monday, to: plus(monday, 6), label: '다음 주' }
  }
  // D-844 달을 물은 말 — '이번 달 일정 · 다음 달 일정 뭐 있어 · 1월 일정 보여 줘'(전에는 못 읽고 **오늘** 일정을 냈다)
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7))
  const p2 = (n: number) => String(n).padStart(2, '0')
  const monthEnd = (yy: number, mm: number) => `${yy}-${p2(mm)}-${p2(new Date(Date.UTC(yy, mm, 0)).getUTCDate())}`
  if (/(?:이번\s*달|이달)(?!\s*(?:말|초|중순|\d))/.test(t)) return { from: today, to: monthEnd(y, m), label: '이번 달' }
  if (/다음\s*달(?!\s*(?:말|초|중순|\d))/.test(t)) {
    const n = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 }
    return { from: `${n.y}-${p2(n.m)}-01`, to: monthEnd(n.y, n.m), label: '다음 달' }
  }
  const mo = /(?:(내년)\s*)?(?<![\d/.])(\d{1,2})\s*월(?!\s*(?:\d|말|초|중순|하순))/.exec(t)
  if (mo && Number(mo[2]) >= 1 && Number(mo[2]) <= 12) {
    const mm = Number(mo[2])
    const yy = mo[1] ? y + 1 : mm < m ? y + 1 : y
    return { from: yy === y && mm === m ? today : `${yy}-${p2(mm)}-01`, to: monthEnd(yy, mm), label: `${mm}월` }
  }
  const d0 = dateOfTalk(t, today)
  // 못 읽은 때 말(어제 · 지난주 · 올해 · 분기 …)이 있으면 오늘로 답하지 않는다(대화 · 돌아보기가 받는다)
  if (!d0 && /(지난|작년|어제|그저께|그제|엊그제|올해|금년|내년|분기|반기|연초)/.test(t)) return null
  const d = d0 || today
  const label = d === today ? '오늘' : d === plus(today, 1) ? '내일' : `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`
  // '연말까지 일정 뭐 남았어 · 금요일까지 할 일' — 오늘부터 그날까지
  if (d > today && /까지/.test(t)) return { from: today, to: d, label: `${label}까지` }
  return { from: d, to: d, label }
}

export interface ScheduleClient {
  id: string
  companyName: string
  nextAction?: string
  nextActionDueDate?: string
  archivedAt?: string | null
}

/** 물은 기간의 할 일 · 약속 → 결과 한 장 */
export function scheduleAnswer(q: ScheduleQuery, entries: readonly JournalEntry[], clients: readonly ScheduleClient[], today: string, /** D-886 중요 표시 창고(할 일 id → 색) — 부르는 쪽이 읽어 넘긴다 */ marks: Readonly<Record<string, { color?: string | null } | undefined>> = {}): CommandResult {
  const name = new Map(clients.map((c) => [c.id, c.companyName]))
  const inRange = (d: string) => d >= q.from && d <= q.to
  const rows: CommandRow[] = []
  const day = (d: string) => (q.from === q.to ? '' : `${Number(d.slice(5, 7))}/${Number(d.slice(8))} · `)
  const who = (e: JournalEntry) => (e.clientId && name.get(e.clientId) && !e.content.includes(name.get(e.clientId) ?? '') ? ` · ${name.get(e.clientId)}` : '')
  const todos = entries.filter((e) => e.entryType === 'follow_up' && !isDailyTodo(e))
  // D-814 매일 고정 할 일만 — 오늘 했는지 같이(안 한 것 먼저)
  if (q.dailyOnly) {
    const daily = entries.filter(isDailyTodo).sort((a, b) => Number(dailyDoneOn(a, today)) - Number(dailyDoneOn(b, today)))
    const left = daily.filter((e) => !dailyDoneOn(e, today)).length
    const drow: CommandRow[] = daily.map((e) => ({ label: dailyDoneOn(e, today) ? '오늘 함' : '오늘 아직', value: e.content, ...(dailyDoneOn(e, today) ? {} : { strong: true }) }))
    return {
      kind: 'schedule',
      ok: true,
      title: daily.length === 0 ? '매일 고정해 둔 할 일이 없어요' : left === 0 ? `매일 하는 일 ${daily.length}개 — 오늘 다 했어요` : `매일 하는 일 ${daily.length}개 — 오늘 ${left}개 남았어요`,
      heard: ['매일 하는 일'],
      rows: drow.slice(0, 20),
      notes: daily.length === 0 ? ["할 일을 적을 때 [펼쳐보기] › '매일 고정' 을 켜면 날마다 다시 떠요"] : undefined,
      links: [{ label: '오늘에서 보기', path: '/' }],
      aiText: ['[매일 하는 일 — OS 기록 그대로]', ...drow.slice(0, 20).map((r) => `${r.label}: ${r.value}`)].join('\n'),
    }
  }
  // D-886 중요 표시(꼬리표)한 남은 할 일만 — 할 일 창 · 달력의 색 점과 같은 표시 창고(todoMarks). 늦은 것 먼저 · 기한 없는 것은 뒤
  if (q.mark) {
    const inSpan = (d: string | undefined | null) => !!d && d >= q.from && d <= q.to
    const colorOf = (e: JournalEntry) => marks[e.id]?.color ?? null
    const hit = entries
      .filter((e) => e.entryType === 'follow_up' && !e.completed && !!colorOf(e) && (q.mark === 'any' || colorOf(e) === q.mark) && (q.clientId ? e.clientId === q.clientId : true) && (q.dated ? inSpan(e.dueDate) : true))
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
    const WORD: Record<string, string> = { red: '빨강', orange: '주황', blue: '파랑', green: '초록' }
    const mrow: CommandRow[] = hit.map((e) => ({
      label: `${!e.dueDate ? (isDailyTodo(e) ? '매일' : '할 일') : e.dueDate < today ? `늦음 · ${Number(e.dueDate.slice(5, 7))}/${Number(e.dueDate.slice(8))}` : e.dueDate === today ? '오늘' : `${Number(e.dueDate.slice(5, 7))}/${Number(e.dueDate.slice(8))}`}${q.mark === 'any' ? ` · ${WORD[colorOf(e) ?? ''] ?? ''}` : ''}`,
      value: `${e.content}${who(e)}`,
      ...(e.dueDate && e.dueDate < today ? { strong: true } : {}),
    }))
    const late = hit.filter((e) => e.dueDate && e.dueDate < today).length
    const head = `${q.clientId ? `${name.get(q.clientId) ?? '업체'} ` : ''}${q.dated ? `${q.label} ` : ''}${q.mark === 'any' ? '중요 표시한' : `${WORD[q.mark]} 표시한`}`
    return {
      kind: 'schedule',
      ok: true,
      title: mrow.length ? `${head} 할 일 ${mrow.length}개${late ? ` · 늦은 것 ${late}개` : ''}` : `${head} 할 일이 없어요`,
      heard: [`${head} 할 일`],
      rows: mrow.slice(0, 20),
      notes: mrow.length ? ['할 일 칸 오른쪽 위 꼬리표(중요 표시)를 단 것만 모았어요(끝낸 것은 뺌)'] : ['할 일 칸 오른쪽 위 구석을 누르거나 "○○ 중요 표시해 줘" 라고 말하면 표시가 달려요'],
      // 표시한 것이 없을 때 — 무엇부터 할지는 대화가 같이 골라 준다
      ...(mrow.length ? {} : { says: ['오늘 뭐부터 하면 좋을까'] }),
      links: [{ label: '일정 열기', path: '/ops/calendar' }],
      // 할 일 글에는 사람 이름이 들 수 있다 — AI 에 넘기지 않는다
      aiText: '',
    }
  }
  // D-882 낱말로 — 글에 그 낱말이 든 남은 할 일(늦은 것 먼저 · 기한 없는 것은 뒤) + 다음 약속 · 때를 말했으면 그 기간 것만
  if (q.word && !q.clientId) {
    const w = q.word
    const inSpan = (d: string | undefined | null) => !!d && d >= q.from && d <= q.to
    const hit = todos.filter((e) => !e.completed && e.content.includes(w) && (q.dated ? inSpan(e.dueDate) : true)).sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
    const wrow: CommandRow[] = hit.map((e) => ({
      label: !e.dueDate ? '할 일' : e.dueDate < today ? `늦음 · ${Number(e.dueDate.slice(5, 7))}/${Number(e.dueDate.slice(8))}` : e.dueDate === today ? '오늘' : `${Number(e.dueDate.slice(5, 7))}/${Number(e.dueDate.slice(8))}`,
      value: `${e.content}${who(e)}`,
      ...(e.dueDate && e.dueDate < today ? { strong: true } : {}),
    }))
    for (const c of clients) {
      if (c.archivedAt || !c.nextAction || !c.nextAction.includes(w) || (q.dated && !inSpan(c.nextActionDueDate))) continue
      wrow.push({ label: c.nextActionDueDate ? `${Number(c.nextActionDueDate.slice(5, 7))}/${Number(c.nextActionDueDate.slice(8))} 다음 약속` : '다음 할 일', value: `${c.nextAction} · ${c.companyName}` })
    }
    const late = hit.filter((e) => e.dueDate && e.dueDate < today).length
    const span = q.dated ? `${q.label} ` : ''
    return {
      kind: 'schedule',
      ok: true,
      title: wrow.length ? `${span}'${w}' 일정 · 할 일 ${wrow.length}개${late ? ` · 늦은 것 ${late}개` : ''}` : `${span}'${w}'${/[가-힣]$/.test(w) && (w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '이' : '가'} 든 일정 · 할 일이 없어요`,
      heard: [`${span}'${w}' 일정`],
      rows: wrow.slice(0, 20),
      notes: [`할 일 글 · 다음 약속에 '${w}'${/[가-힣]$/.test(w) && (w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '이' : '가'} 든 것만 모았어요(끝낸 것은 뺌)`],
      links: [{ label: '일정 열기', path: '/ops/calendar' }],
      // 할 일 글에는 사람 이름이 들 수 있다 — AI 에 넘기지 않는다
      aiText: '',
    }
  }
  // D-811 업체 한 곳 — 그 업체에 걸린 남은 할 일(늦은 것 먼저 · 기한 없는 것은 뒤) + 다음 약속
  if (q.clientId) {
    const c = clients.find((x) => x.id === q.clientId)
    const cname = c?.companyName ?? '업체'
    // D-859 때를 같이 말했으면 그 기간 것만 · '밀린' 이면 기한이 지난 것만(전에는 업체를 잊고 그날 · 밀린 전체를 보여 줬다)
    const inSpan = (d: string | undefined | null) => !!d && d >= q.from && d <= q.to
    const mine = todos
      .filter((e) => e.clientId === q.clientId && !e.completed && (q.lateOnly ? !!e.dueDate && e.dueDate < today : q.dated ? inSpan(e.dueDate) : true))
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
    const crow: CommandRow[] = mine.map((e) => ({
      label: !e.dueDate ? '할 일' : e.dueDate < today ? `늦음 · ${Number(e.dueDate.slice(5, 7))}/${Number(e.dueDate.slice(8))}` : e.dueDate === today ? '오늘' : `${Number(e.dueDate.slice(5, 7))}/${Number(e.dueDate.slice(8))}`,
      value: e.content,
      ...(e.dueDate && e.dueDate < today ? { strong: true } : {}),
    }))
    const hasNext = !!(c && !c.archivedAt && c.nextAction) && !q.lateOnly && (!q.dated || inSpan(c!.nextActionDueDate))
    const span = q.lateOnly ? '밀린 일' : q.dated ? q.label : ''
    if (hasNext) crow.push({ label: c!.nextActionDueDate ? `${Number(c!.nextActionDueDate.slice(5, 7))}/${Number(c!.nextActionDueDate.slice(8))} 다음 약속` : '다음 할 일', value: c!.nextAction ?? '' })
    return {
      kind: 'schedule',
      ok: true,
      title: span
        ? crow.length === 0 ? `${cname} — ${span}${q.lateOnly ? '이' : ' 잡힌 일이'} 없어요` : `${cname} — ${span} ${q.lateOnly ? `${mine.length}개` : `할 일 ${mine.length}개${hasNext ? ' · 약속 있음' : ''}`}`
        : crow.length === 0 ? `${cname} — 남은 할 일 · 잡힌 약속이 없어요` : `${cname} — 남은 할 일 ${mine.length}개${hasNext ? ' · 다음 약속 있음' : ''}`,
      heard: [span ? `${cname} ${span}` : `${cname} 할 일 · 약속`],
      rows: crow.slice(0, 20),
      notes: crow.length > 20 ? [`${crow.length - 20}개 더 있어요 — 업체 화면에서 모두 보세요`] : undefined,
      links: [
        { label: '업체 화면 열기', path: `/ops/clients/${encodeURIComponent(q.clientId)}` },
        { label: '일정에서 보기', path: '/ops/calendar' },
      ],
      aiText: [`[${cname} 남은 할 일 · 약속 — OS 기록 그대로]`, ...crow.slice(0, 20).map((r) => `${r.label}: ${r.value}`)].join('\n'),
    }
  }
  // D-811 밀린 일만 — 기한이 지났는데 안 끝낸 할 일(오래된 것부터) · 지난 업체 약속
  if (q.lateOnly) {
    const lateTodos = todos.filter((e) => !e.completed && e.dueDate && e.dueDate < today).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    const lateMeets = clients.filter((c) => !c.archivedAt && c.nextAction && c.nextActionDueDate && c.nextActionDueDate < today).sort((a, b) => (a.nextActionDueDate ?? '').localeCompare(b.nextActionDueDate ?? ''))
    const lateRows: CommandRow[] = [
      ...lateTodos.map((e) => ({ label: `${Number(e.dueDate.slice(5, 7))}/${Number(e.dueDate.slice(8))} 까지였음`, value: `${e.content}${who(e)}`, strong: true })),
      ...lateMeets.map((c) => ({ label: `${Number((c.nextActionDueDate ?? '').slice(5, 7))}/${Number((c.nextActionDueDate ?? '').slice(8))} 업체 약속`, value: `${c.companyName} · ${c.nextAction}` })),
    ]
    return {
      kind: 'schedule',
      ok: true,
      title: lateRows.length === 0 ? '밀린 일이 없어요' : `밀린 할 일 ${lateTodos.length}개${lateMeets.length ? ` · 날짜가 지난 업체 약속 ${lateMeets.length}개` : ''}`,
      heard: ['밀린 일'],
      rows: lateRows.slice(0, 20),
      notes: lateRows.length > 20 ? [`${lateRows.length - 20}개 더 있어요 — 일정에서 모두 보세요`] : lateRows.length ? ["끝낸 일이면 '○○ 끝났어' · 미룰 일이면 '○○ 내일로 미뤄 줘' 라고 말해 보세요"] : undefined,
      links: [{ label: '일정에서 보기', path: '/ops/calendar' }],
      aiText: ['[밀린 일 — OS 기록 그대로]', ...lateRows.slice(0, 20).map((r) => `${r.label}: ${r.value}`)].join('\n'),
    }
  }
  const late = q.from === today ? todos.filter((e) => !e.completed && e.dueDate && e.dueDate < today) : []
  for (const e of late.slice(0, 5)) rows.push({ label: `늦음 · ${Number(e.dueDate.slice(5, 7))}/${Number(e.dueDate.slice(8))}`, value: `${e.content}${who(e)}`, strong: true })
  const due = todos.filter((e) => e.dueDate && inRange(e.dueDate)).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || Number(a.completed) - Number(b.completed))
  for (const e of due) rows.push({ label: `${day(e.dueDate)}${e.completed ? '끝냄' : '할 일'}`, value: `${e.content}${who(e)}` })
  if (q.from <= today && today <= q.to) {
    for (const e of entries.filter(isDailyTodo)) rows.push({ label: dailyDoneOn(e, today) ? '매일 · 오늘 함' : '매일', value: e.content })
  }
  const meets = clients.filter((c) => !c.archivedAt && c.nextAction && c.nextActionDueDate && inRange(c.nextActionDueDate)).sort((a, b) => (a.nextActionDueDate ?? '').localeCompare(b.nextActionDueDate ?? ''))
  for (const c of meets) rows.push({ label: `${day(c.nextActionDueDate ?? '')}업체 약속`, value: `${c.companyName} · ${c.nextAction}` })
  const open = due.filter((e) => !e.completed).length + meets.length
  const title =
    rows.length === 0
      ? // 날짜 꼴('12/25')은 '…일' 로 읽으니 늘 '은' · 그 밖('이번 주 · 12/31까지')은 받침을 보고(D-844 — '이번 주은 · 다음 주은' 으로 나오던 것)
        `${/\d$/.test(q.label) ? `${q.label}은` : josa(q.label, '은/는')} 잡힌 일정이 없어요`
      : `${q.label} 할 일 ${due.filter((e) => !e.completed).length}개 · 업체 약속 ${meets.length}개${late.length ? ` · 늦은 할 일 ${late.length}개` : ''}`
  return {
    kind: 'schedule',
    ok: true,
    title,
    heard: [`${q.label} 일정`],
    rows: rows.slice(0, 20),
    notes: rows.length > 20 ? [`${rows.length - 20}개 더 있어요 — 일정에서 모두 보세요`] : open === 0 && rows.length ? ['남은 일이 없어요'] : undefined,
    links: [{ label: '일정에서 보기', path: '/ops/calendar' }],
    aiText: [`[${q.label} 일정 — OS 기록 그대로]`, ...rows.map((r) => `${r.label}: ${r.value}`)].join('\n'),
  }
}
