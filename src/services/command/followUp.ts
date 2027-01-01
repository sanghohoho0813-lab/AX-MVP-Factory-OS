/**
 * D-833 이어 묻기 — "한솔테크 전화번호 뭐야" 다음의 "주소는?" · "오늘 일정 뭐 있어" 다음의 "내일은?" · "다움에너지는?"
 *
 * 대표(2026-12-08): "중소기업 컨설팅계의 LLM 처럼." 대화는 앞 말을 이어 묻는다 — 오늘 대화창은 말마다 따로 읽어
 * 이어 묻는 짧은 말을 못 알아들었다(대화로 넘어가 엉뚱한 답 · 업체 이름만 말한 것으로 읽음).
 *
 * 여기는 이어 묻는 말을 **온전한 말로 고쳐 주기만** 한다(규칙 · AI 가 아니다) — 고친 말은 같은 길잡이(planCommand)가 읽는다.
 *  ① 때만 바꿔 묻기 — 앞 물음의 때 말을 바꾼다('오늘 일정 뭐 있어' → '내일은?' = '내일 일정 뭐 있어')
 *  ② 업체만 바꿔 묻기 — 앞 물음의 업체를 바꾼다('한솔테크 전화번호 뭐야' → '다움에너지는?' = '다움에너지 전화번호 뭐야')
 *  ③ 업체 이어받기 — 업체 이름 없이 그 업체 일을 물으면 앞 말의 업체로('주소는?' = '한솔테크 주소는?')
 *  ④ 갈래만 바꿔 묻기(D-857) — 돈을 물은 뒤 '교통비는? · 매출은? · 남는 돈은?' = 앞 물음의 때 + 그 갈래
 *  ⑤ 숫자만 바꿔 묻기(D-857) — 설계서 · 계산을 물은 뒤 '3명은? · 5억이면?' = 앞 물음의 그 숫자만 바꾼 말
 *  ⑥ 고쳐 말하기(D-863) — '아니 다움에너지 · 아니 내일 거 말이야 · 오늘 말고 내일 · 식비 말고 교통비' = 앞 물음에서 그것만 고친 말
 *     (고친 낱말을 '…는?' 꼴로 바꿔 위 ① ~ ⑤ 가 그대로 읽는다 — 새 규칙을 만들지 않는다)
 *  ⑧ 방금 적은 돈(D-905) — 돈을 적은 바로 뒤의 '아니 3만 원 · 그거 어제 쓴 거야 · 그거 식비로 바꿔 줘 · 3만 원이야' = '방금 적은 돈 …으로 고쳐 줘'
 *     (한 번 누르게 · 아직 안 적은 판이면 그 판을 고친다 — 받는 곳이 정한다) · 할 일의 업체도('아니 다움에너지' = '방금 넣은 할 일 다움에너지로 바꿔 줘')
 *  ⑦ 방금 넣은 할 일(D-904) — 할 일을 넣은 바로 뒤의 '그거 4시로 바꿔 줘 · 모레로 옮겨 줘 · 아니 4시로' = '방금 넣은 할 일 …'
 *     (있던 '방금 넣은 거' 읽기에 태운다 · 그 줄을 보여 주고 한 번 누르게)
 * 지키는 것:
 *  - **묻는 말만** 이어받는다. 앞 말이 바꾸는 말(수금 처리 · 영업 단계 · 메모 · 할 일)이었으면 ① ② 는 하지 않고,
 *    ③ 도 읽는 답(업체 한 줄 · 보낼 문구 · 최근 기록)으로 읽힐 때만 — 말한 적 없는 업체에 무엇을 적지 않는다.
 *  - 그 말만으로 이미 읽히는 말은 건드리지 않는다(업체 이름만 말한 것 '다움에너지는?' 만 ② 가 먼저).
 *  - 10분이 지난 앞 말은 잊는다.
 */
import { isKakaoTalk } from '../kakaoShape'
import { findClients, normName, tokensOf } from '../homeAsk/homeAsk'
import { planCommand, type CommandPlan, type PlanContext } from './router'
import { docSwap, segSwap } from './listCommand'
import { normalizeSpoken, stripClientRef } from './spoken'
import { josa } from '../../lib/josa'
import { clockLabel } from '../notify/notifyPlan'

export interface LastSay {
  /** 앞에 한 말(이어받아 고친 말이면 고친 말) */
  q: string
  /** 한 때(ms) */
  at: number
}

export interface FollowUp {
  /** 온전한 말로 고친 것 */
  text: string
  why: 'period' | 'client' | 'carry' | 'topic' | 'amount' | 'fix' | 'refer'
  /** D-903 가리키는 말로 이어받은 쓰는 일 — 받는 곳은 길잡이를 `confirm` 으로 불러 한 번 누르게 한다(일을 넘기는 곳은 이어받지 않는다) */
  confirm?: true
}

/** 길잡이 문맥 + 그 말만으로 열리는 메뉴 화면이 있는지(오늘 대화창의 화면 찾기 — 없으면 묻지 않는다) */
export type FollowContext = PlanContext & {
  opensScreen?: (said: string) => boolean
  /** D-863 그 말로 실제로 찾아지는 메뉴 화면이 있는가(화면 찾기 표를 받은 뒤에만 참 — 고쳐 말한 화면 이름을 확인할 때) */
  findsScreen?: (said: string) => boolean
  /** D-904 넣을 할 일 판이 아직 안 눌린 채 떠 있다 — 앞 말의 할 일은 아직 넣지 않았다(고칠 할 일이 없다 · 때를 고쳐 말하면 그 판을 고쳐 다시 띄운다) */
  todoPending?: boolean
}

const WINDOW_MS = 10 * 60 * 1000

/** 때를 가리키는 말(앞 물음에서 찾아 바꿀 것) */
// D-876 분기 · 반기 · 작년 달도 때 말이다('이번 분기 매출 얼마야' ▶ '지난 분기는? · 비용은?' — 전에는 이어받지 못하거나 '비용은?' 이 이번 달로 답했다) · 긴 말부터
const PERIOD = '(?:(?:작년|올해)\\s*[1-4]\\s*분기|(?:이번|지난|저번|전)\\s*분기|[1-4]\\s*분기|(?:작년|올해)\\s*(?:상반기|하반기)|상반기|하반기|작년\\s*\\d{1,2}\\s*월|작년\\s*(?:같은\\s*달|이맘때)|오늘|내일|모레|글피|어제|그저께|그제|이번\\s*주|다음\\s*주|담주|지난\\s*주|저번\\s*주|이번\\s*달|지난\\s*달|저번\\s*달|다음\\s*달|올해|작년|[월화수목금토일]요일|\\d{1,2}\\s*월(?:\\s*\\d{1,2}\\s*일)?)'
/** 때만 말한 이어 묻기 — '내일은?' · '지난달은' · '금요일도' */
const PERIOD_ONLY = new RegExp(`^(?:그럼\\s*|그러면\\s*)?(${PERIOD})(?:은|는|도|엔|에는|에)?(?:요)?\\s*\\??$`)
const PERIOD_IN = new RegExp(PERIOD)
/**
 * D-857 날짜로만 읽히는 때 말 — '다음 주 월요일은? · 15일은? · 주말은?'. 일정 물음만 이 말을 날짜로 읽는다
 * (돈 물음은 '15일' 을 못 읽고 이번 달로 답한다 — 조용히 다른 답이 되므로 일정에만).
 */
const DAY = '(?:(?:이번|다음|지난|저번)\\s*주\\s*[월화수목금토일]요일|담주\\s*[월화수목금토일]요일|(?:이번|다음)\\s*주말|주말|\\d{1,2}\\s*일(?!\\s*(?:동안|간|안|치|째|전|뒤|후|이내|마다|씩)))'
/** D-936 시각만 말한 이어 묻기('4시는? · 오후 4시 반은? · 4시에는?') · 앞 말 속 시각 */
const CLOCK_WORD = '(?:(?:오전|오후|저녁|아침|낮|밤)\\s*)?\\d{1,2}\\s*시(?!간)(?:\\s*(?:반|\\d{1,2}\\s*분))?'
const CLOCK_ONLY = new RegExp(`^(?:그럼\\s*|그러면\\s*)?(${CLOCK_WORD})(?:은|는|도|엔|에는|에|쯤은|쯤)?(?:요)?\\s*\\??$`)
const CLOCK_IN = new RegExp(CLOCK_WORD)
/** D-938 빈 시간을 물은 뒤 그 날 · 그 시각을 가리키는 말 — '그럼 · 좋아 …' · '그때 · 그 시간에'('거기' 는 업체를 가리키는 말이라 쓰지 않는다) */
const SLOT_LEAD = /^(?:(그럼|그러면|좋아|좋아요|오케이|그래|그래요|알았어)[\s,.!]*)(?:그\s*때(?:에)?|그\s*시간(?:에|으로|대에|대로)?|그\s*시각(?:에|으로)?)?\s*/
const SLOT_WORD = /(?:^|\s)(?:그\s*때(?:에)?|그\s*시간(?:에|으로|대에|대로)?|그\s*시각(?:에|으로)?)(?=\s|$)/
const DAY_ONLY = new RegExp(`^(?:그럼\\s*|그러면\\s*)?(${DAY})(?:은|는|도|엔|에는|에)?(?:요)?\\s*\\??$`)
const DAY_IN = new RegExp(`${DAY}|${PERIOD}`)
/** 앞 물음에 때 말이 없을 때 떼고 붙일 말머리 — '이따 뭐 있어' ▶ '내일은?' = '내일 뭐 있어' */
const SOON = /^(?:이따가?|좀\s*있다가?|조금\s*있다가?|지금)\s*/

/** D-857 끝에 '은 · 는 · 도' 가 붙은 짧은 낱말 하나 — '교통비는? · 서류는? · 매출도' */
const TOPIC_ONLY = /^(?:그럼\s*|그러면\s*)?([가-힣A-Za-z][가-힣A-Za-z0-9 ]{0,9}?)\s*(?:은|는|도)(?:요)?\s*\??$/
/** 갈래로 읽지 않는 말(맞장구 · 가리키는 말) */
const TOPIC_NOT = /^(?:이건|그건|저건|이거|그거|저거|이것|그것|뭐|왜|진짜|정말|그래|응|아니|나|너|우리|여기|거기|지금|다음|이번|그때|요즘|혹시|근데|하나|전부|모두|나머지|다른\s*거|다른\s*것)$/
/** 버는 돈 · 남는 돈 쪽 낱말 — '얼마 썼어' 가 아니라 '얼마야' 로 묻는다 */
const TOPIC_EARN = /(매출|수입|수익|번\s*돈|남는\s*돈|남은\s*돈|순이익|이익|들어온\s*돈|받은\s*돈|정기\s*결제|구독|고정비|비용|지출|쓴\s*돈|나간\s*돈)/
/** 쓴 돈을 이름으로 묻는 낱말 꼴 — '택시비 · 커피값 · 보험료 · 식대 · 통신 요금 · 월세' */
const TOPIC_SPEND = /(?:비|값|료|대|요금|세|금)$/
/** 업체 일을 낱말만으로 물을 때 다르게 부른 말 */
const CARRY_ALIAS: Record<string, string> = { 돈: '받을 돈', 미수: '받을 돈', 대표: '대표 이름', 대표님: '대표 이름', 담당: '담당자', 직원: '직원 수', 약속: '다음 약속', 일정: '할 일', 연락처: '전화번호', 번호: '전화번호', 메일: '이메일' }

/** 여는 말뿐인 말 — '열어 줘 · 그 화면 띄워 줘 · 보여 줘' */
const CARRY_OPEN = /^(?:화면\s*)?(?:좀\s*)?(?:열어|띄워|보여|들어가)\s*(?:줘|봐|줄래|보자)?$/
/** 업체 탭 이름뿐인 여는 말 — '서류함 열어 줘 · 메모 보여 줘 · 맞춤 추천 띄워 줘' */
const CARRY_TAB = /^(?:서류함?|업무\s*일기|일지|메모|맞춤\s*추천|추천)\s*(?:탭\s*)?(?:을|를|도)?\s*(?:좀\s*)?(?:열어|띄워|보여)\s*(?:줘|봐|줄래)?$/

/** 내가 쓴 글 · 콘텐츠를 가리키는 말 — 업체 화면으로 이어받지 않는다('써 둔 대본 보여 줘' 는 그 업체 말하기 대본이 아니다) */
const CARRY_MINE = /(써\s*둔|내가\s*쓴|지난번|저번에|릴스|쇼츠|영상|스레드|콘텐츠|블로그)/

/** D-857 숫자만 말한 이어 묻기 — '3명은? · 5억이면? · 그럼 20년은?' */
const AMOUNT_ONLY = /^(?:그럼\s*|그러면\s*)?(\d[\d,.]*\s*(?:명|억|천만|백만|만|천|원|년|개월|%|퍼센트|프로)(?:\s*\d[\d,.]*\s*(?:천만|백만|만|천)?\s*원?)?)\s*(?:이면|이라면|으로|로|은|는|도|면)?(?:요)?\s*\??$/
/** 숫자의 단위 갈래 — 같은 갈래끼리만 바꾼다(사람 수 ↔ 사람 수 · 돈 ↔ 돈) */
const unitOf = (q: string): 'head' | 'money' | 'year' | 'rate' | '' =>
  /명$/.test(q) ? 'head' : /(?:년|개월)$/.test(q) ? 'year' : /(?:%|퍼센트|프로)$/.test(q) ? 'rate' : /(?:억|만|천|원)$/.test(q) ? 'money' : ''
const AMOUNT_IN: Record<'head' | 'money' | 'year' | 'rate', RegExp> = {
  head: /\d[\d,.]*\s*명/g,
  money: /\d[\d,.]*\s*(?:억|천만|백만|만|천)(?:\s*\d[\d,.]*\s*(?:천만|백만|만|천))*(?:\s*원)?|\d[\d,.]*\s*원/g,
  year: /\d[\d,.]*\s*(?:년|개월)/g,
  rate: /\d[\d,.]*\s*(?:%|퍼센트|프로)/g,
}

/* ---------------- D-863 고쳐 말하기 ---------------- */
/** '아니 …' 로 시작한 말 — '아니 다움에너지 · 아니야 내일 · 아니요 지난달이요' */
const FIX_LEAD = /^(?:아니(?:야|요|에요)?|아냐|아니다)[,.\s]+(?=\S)/
/** '… 말고 … · … 아니고 … · …가 아니라 … · … 대신 …' — 뒤쪽이 고친 것 */
const FIX_OVER = /^(.{1,14}?)\s*(?:말고|아니고|(?:이|가)?\s*아니라|대신(?:에)?)\s+(\S.{0,20})$/
/** '… 말이야 · … 말한 거야' 로 끝난 말 */
const FIX_SAY = /^(.{1,16}?)\s*(?:말이야|말이에요|말야|말한\s*거야|말하는\s*거야)\s*[.!?~]*$/
/** 고친 것이 아니라 그만두는 말 · 따지는 말 — 이어받지 않는다 */
const FIX_NOT = /^(?:됐어|됐다|괜찮아|그만|취소|몰라|그냥|아니야|아니|말고|그게|그거|이거|다시|응|네|그래|맞아|알았어|알겠어|오케이|잠깐|잠깐만|근데|진짜|정말)$|고마워|고맙|감사|(?:말고|아니고|대신)$|아니야|아닌데|아니라|아니잖|안\s|못\s|없어|없는데|틀렸|잘못|왜|어떻게|뭐야|뭔데|됐어|괜찮/
/** 시키는 말끝 — 고친 낱말이 아니다 */
const FIX_VERB = /(?:줘|주세요|해|해라|하자|할게|했어|했다|됐어|놔|둬)$/
/** 고친 낱말 뒤에 붙는 군말 — '내일 거 · 다움에너지요 · 교통비로 · 지난달 거 말이야' */
const FIX_TAILS: readonly RegExp[] = [/\s+(?:거|것|걸로|쪽|쪽으로)$/, /(?:이요|요|이야|야)$/, /(?:으로|로)$/]

/** '…은? · …는?' — 받침에 맞춰(고친 말이 내 말풍선에 그대로 보인다) */
function topicJosa(word: string): string {
  const code = word.charCodeAt(word.length - 1)
  if (code < 0xac00 || code > 0xd7a3) return '는'
  return (code - 0xac00) % 28 === 0 ? '는' : '은'
}

/**
 * D-904 방금 넣은 할 일을 가리키는 말 — '그거 · 그것 · 이거 · 그 일정 · 그 약속 · 그 미팅'.
 * '그 ○○' 의 ○○ 은 흔한 이름(일정 · 약속 · 할 일 · 일 · 건)이거나 방금 넣은 할 일 글에 든 낱말일 때만(다른 할 일을 가리킨 말일 수 있다).
 */
const THING_REF = /(?:^|\s)(?:(?:방금|아까)\s*)?(?:그거|그것|그건|그걸|이거|이것|이건|이걸|(?:그|이)\s*(일정|약속|할\s*일|일|건|[가-힣A-Za-z0-9]{2,10}?))(?:은|는|을|를|도)?(?=\s|$)/
const THING_PLAIN = /^(?:일정|약속|할\s*일|일|건)$/
/** 말 속의 시각('오후 3시 · 3시 반 · 10시 30분' — '2시간' 은 아니다) */
const TIME_SRC = '(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\\s*)?\\d{1,2}\\s*시(?!간)(?:\\s*(?:반|\\d{1,2}\\s*분))?'
const TIME_IN = new RegExp(TIME_SRC)
/** 말 속의 날짜 말(요일만 말한 것도) */
const DATE_SRC = `(?:${DAY}|[월화수목금토일]요일|오늘|내일|모레|글피)`
const DATE_IN = new RegExp(DATE_SRC)
/**
 * D-904 아직 넣지 않은 할 일(넣을 할 일 판이 떠 있음)의 때를 고쳐 말한 것 — 앞 말의 시각 · 날짜 말을 바꿔 끼운 말(그 판이 고친 때로 다시 뜬다).
 * 넣은 것이 없으니 '방금 넣은 할 일' 을 고치면 엉뚱한 할 일을 가리킨다. 앞 말에 바꿀 말이 있고 · 바꾼 말이 할 일 넣기로 읽히며 · 달라졌을 때만.
 */
function pendingTodoSay(core: string, last: LastSay, lastPlan: CommandPlan | null, ctx: PlanContext): string | null {
  if (lastPlan?.kind !== 'todo') return null
  const c = core.replace(/(?:으로|로)$/, '').trim()
  let text = ''
  const both = new RegExp(`^(${DATE_SRC})\\s*(${TIME_SRC})$`).exec(c)
  if (both && DATE_IN.test(last.q) && TIME_IN.test(last.q)) text = last.q.replace(DATE_IN, both[1]).replace(TIME_IN, both[2])
  else if (new RegExp(`^${TIME_SRC}$`).test(c) && TIME_IN.test(last.q)) text = last.q.replace(TIME_IN, c)
  else if (new RegExp(`^${DATE_SRC}$`).test(c) && DATE_IN.test(last.q)) text = last.q.replace(DATE_IN, c)
  else if (!c.includes(' ')) {
    // D-905 업체를 고쳐 말한 것('아니 다움에너지') — 앞 말의 업체 이름을 바꿔 끼운다(업체 없이 적은 약속이면 앞에 붙인다)
    const ids = findClients(c, ctx.clients, ctx.aliases ?? {})
    const to = ids.length === 1 ? ctx.clients.find((x) => x.id === ids[0]) : undefined
    const lastIds = findClients(last.q, ctx.clients, ctx.aliases ?? {})
    const tok = lastIds.length === 1 ? clientToken(last.q, lastIds[0], ctx) : null
    if (to && lastIds.length === 1 && lastIds[0] !== to.id && tok) text = last.q.replace(tok, to.companyName)
    else if (to && lastIds.length === 0) text = `${to.companyName} ${last.q}`
  }
  if (!text || text === last.q) return null
  const plan = planCommand(text, ctx)
  return plan?.kind === 'todo' && plan.items.length === lastPlan.items.length && JSON.stringify(plan.items) !== JSON.stringify(lastPlan.items) ? text : null
}

/**
 * D-905 방금 적은 돈을 고쳐 말한 낱말('3만 원 · 3만 원이었어 · 어제 쓴 거 · 주차비 · 식비') → '방금 적은 돈 …으로 고쳐 줘'.
 * 그렇게 고친 말이 돈 고치기(money-fix)로 읽힐 때만(금액 · 지난 날 · …비 이름 · 분류 낱말).
 */
function moneyFixSay(core: string, ctx: PlanContext): string | null {
  const c = core
    .replace(/(?:이었어요|였어요|이었어|였어|이었음|였음|이었다|였다|이에요|예요|이야|야)$/, '')
    .replace(/\s*(?:쓴|산|낸|받은|들어온|결제한|나간)\s*(?:거|것)?$/, '')
    .replace(/(?:으로|로|에)$/, '')
    .trim()
  if (!c || c.length > 20) return null
  const text = `방금 적은 돈 ${josa(c, '으로/로')} 고쳐 줘`
  return planCommand(text, ctx)?.kind === 'money-fix' ? text : null
}

/** D-905 돈을 적은 바로 뒤의 고치는 말 — '그거 3만 원으로 고쳐 줘 · 날짜 어제로 바꿔 줘 · 그거 어제 쓴 거야 · 3만 원이야 · 식비로 바꿔 줘' */
function recentMoneySay(t: string, ctx: PlanContext): string | null {
  const b = t
    .replace(/[.!~]+$/, '')
    .trim()
    .replace(/^(?:그거|그것|그건|이거|이건|방금\s*거|아까\s*거|그\s*돈|그\s*비용|그\s*매출)(?:은|는|도)?\s*/, '')
  let m: RegExpExecArray | null
  let core = ''
  if ((m = /^(.+?)\s*(?:으로|로)?\s*(?:고쳐|바꿔|수정해|변경해|정정해)\s*(?:줘요|줘|주세요|줄래)?$/.exec(b))) core = m[1]
  else if ((m = /^(.+?)\s*(?:쓴|산|낸|받은|들어온|결제한|나간)\s*(?:거|것)(?:야|예요|이에요|였어|였어요|임)?$/.exec(b))) core = m[1]
  else if ((m = /^(.+?)(?:이었어요|였어요|이었어|였어|이에요|예요|이야|야)$/.exec(b))) core = m[1]
  if (!core) return null
  // '금액 · 날짜 · 분류' 처럼 무엇을 고칠지 앞에 붙인 말은 돈 고치기가 뗀다
  return moneyFixSay(core.replace(/^(?:금액|액수|날짜|날|분류|종류|이름|항목)(?:을|를|은|는)?\s+/, ''), ctx)
}

/** D-905 할 일을 넣은 바로 뒤 업체를 바꾸라는 말 — '그거 다움에너지로 바꿔 줘 · 업체 다움에너지로 고쳐 줘 · 그 미팅 다움에너지로 바꿔 줘'(업체 이름 하나뿐일 때) */
function todoClientWord(t: string, ctx: PlanContext): string | null {
  const m = /^(?:(?:그거|그것|이거|그\s*(?:일정|약속|미팅|할\s*일))\s*)?(?:(?:업체|고객사?|회사|거래처)(?:를|을|는)?\s+)?(\S+?)\s*(?:으로|로)\s*(?:바꿔|고쳐|옮겨|변경해|수정해)\s*(?:줘요|줘|주세요|줄래)?\s*[.!~]*$/.exec(t)
  if (!m) return null
  const ids = findClients(m[1], ctx.clients, ctx.aliases ?? {})
  return ids.length === 1 ? (ctx.clients.find((c) => c.id === ids[0])?.companyName ?? null) : null
}

/**
 * 앞 말이 할 일 넣기였을 때 — 무엇인지 말하지 않고 고치라는 말('4시로 바꿔 줘 · 모레로 옮겨 줘')과 '그거 …' 를 '방금 넣은 할 일 …' 로.
 * 그렇게 고친 말이 '가장 최근에 넣은 할 일' 고치기로 읽힐 때만 돌려준다(아니면 null — 그 말 그대로).
 */
function recentTodoSay(t: string, lastPlan: CommandPlan | null, mine: CommandPlan | null, ctx: PlanContext): string | null {
  if (lastPlan?.kind !== 'todo' || lastPlan.items.length === 0) return null
  // 취소 · 지우기 안내처럼 다른 갈래로 읽힌 말은 그대로 · 업체를 가리킨 말('그 업체 …')은 업체 이어받기가 본다
  if ((mine && mine.kind !== 'todo-edit') || stripClientRef(t) !== null || findClients(t, ctx.clients, ctx.aliases ?? {}).length > 0) return null
  const m = THING_REF.exec(t)
  // 무엇인지 안 말한 말은 옮기라는 말일 때만('4시로 바꿔 줘 · 모레로 옮겨 줘 · 하루 미뤄 줘') — '완료해 줘' 는 방금 넣은 할 일을 끝내라는 말이 아닐 수 있다(예전처럼 고르게)
  const bare = mine?.kind === 'todo-edit' && mine.cmd.action === 'move' && mine.cmd.words.length === 0 && !mine.cmd.recent && !mine.cmd.all && mine.cmd.scope === 'any' && !mine.cmd.clientId
  if (!m && !bare) return null
  // '다 · 전부' 는 하나를 가리킨 말이 아니다
  if (/(?:^|\s)(?:다|전부|모두|싹|몽땅|모조리)(?=\s|$)/.test(t)) return null
  if (m?.[1] && !THING_PLAIN.test(m[1])) {
    const flat = (x: string) => x.replace(/\s/g, '')
    if (!lastPlan.items.some((it) => flat(it.content).includes(flat(m[1])))) return null
  }
  const body = (m ? t.replace(m[0], ' ') : t).replace(/\s+/g, ' ').trim()
  if (!body) return null
  const text = `방금 넣은 할 일 ${body}`
  const plan = planCommand(text, ctx)
  // 흔한 끝냄 말('그거 했어')은 받지 않는다 — 할 일을 끝냈다는 말이 아닐 수 있다(대화가 받는다)
  return plan?.kind === 'todo-edit' && plan.cmd.recent === true && !plan.cmd.all && !plan.cmd.casual ? text : null
}

/** 고쳐 말한 말이면 고친 것의 후보들(앞에서부터 시도) — 아니면 null */
function fixCores(t: string): string[] | null {
  let body = t.replace(/[.!?~]+$/, '').trim()
  let hit = false
  const lead = FIX_LEAD.exec(body)
  if (lead) {
    body = body.slice(lead[0].length).trim()
    hit = true
  }
  const say = FIX_SAY.exec(body)
  if (say) {
    body = say[1].trim()
    hit = true
  }
  const over = FIX_OVER.exec(body)
  // '…지 말고'(넣지 말고 · 보내지 말고)는 고쳐 말한 것이 아니라 하지 말라는 말이다
  if (over && !/지$/.test(over[1].trim())) {
    body = over[2].trim()
    hit = true
  }
  if (!hit || body.length < 1) return null
  const out: string[] = []
  const push = (x: string) => {
    const v = x.trim()
    if (v && !out.includes(v)) out.push(v)
  }
  push(body)
  // 군말을 한 겹씩 떼어 본다('내일 거 말이야' → '내일 거' → '내일')
  let cur = body
  for (let i = 0; i < 3; i++) {
    const next = FIX_TAILS.reduce((acc, re) => (acc === cur ? cur.replace(re, '') : acc), cur).trim()
    if (next === cur || next.length < 1) break
    push(next)
    cur = next
  }
  return out
}

/** 묻는 말(읽기만 하는 답)인가 — 이어받아 다시 물어도 아무것도 바뀌지 않는 갈래 */
export const readOnly = (p: CommandPlan | null): boolean =>
  !!p &&
  // D-912 성과 한 장 · D-909 맡긴 일 보기도 읽기만 하는 갈래('이번 달 성과' 뒤 '지난달은?')
  (p.kind === 'perf' || p.kind === 'posted' || p.kind === 'memory' || p.kind === 'recall' || p.kind === 'met' || p.kind === 'goals' || p.kind === 'reminders' || p.kind === 'schedule' || p.kind === 'money' || p.kind === 'week' || p.kind === 'history' || p.kind === 'inbox' || p.kind === 'notices' || p.kind === 'brief' || p.kind === 'list' || p.kind === 'grants' || p.kind === 'design' || p.kind === 'calc' || p.kind === 'now' || p.kind === 'news' || (p.kind === 'client' && (p.ask.kind === 'info' || p.ask.kind === 'text')))

const sameKind = (a: CommandPlan | null, b: CommandPlan | null): boolean => !!a && !!b && a.kind === b.kind && (a.kind !== 'client' || b.kind !== 'client' || a.ask.kind === b.ask.kind)

/** 앞 말에서 그 업체를 가리킨 낱말(이름 · 앞부분 · 별명) */
function clientToken(q: string, clientId: string, ctx: PlanContext): string | null {
  for (const t of tokensOf(q)) if (findClients(t, ctx.clients, ctx.aliases ?? {}).includes(clientId)) return t
  return null
}

/**
 * D-869 어느 대화창에서 이어 물어도 같은 앞 말 — 찾기 · 오른쪽 대화 판 · 모듈 대화창은 일을 다른 화면(AI 비서 · 오늘 대화창)으로 넘기고 닫힌다.
 * 그래서 넘긴 말을 이 탭 안에서만 잠깐 기억해 두고(저장하지 않는다 · 10분은 followUp 이 잰다), 다음에 어느 대화창에서 '내일은? · 아니 다움에너지' 라고 해도 이어받는다.
 * 그 대화창이 스스로 답한 말 뒤에는 잊는다(forgetSaid — 사이에 다른 이야기를 했으면 이어받지 않는다).
 */
let sharedSay: LastSay | null = null
export function rememberSaid(q: string, at = Date.now()): void {
  const text = String(q ?? '').trim()
  if (text) sharedSay = { q: text, at }
}
export function forgetSaid(): void {
  sharedSay = null
}
export function lastSaid(): LastSay | null {
  return sharedSay
}

/**
 * 이어 묻는 말이면 온전한 말로 — 아니면 null(그 말 그대로 읽는다).
 * now · last.at 은 ms. ctx 는 그 대화창이 길잡이에 주는 것 그대로.
 */
export function followUp(raw: string, last: LastSay | null, now: number, ctx: FollowContext, depth = 0): FollowUp | null {
  if (isKakaoTalk(raw)) return null
  const t = String(raw ?? '').replace(/\s+/g, ' ').trim()
  // 이어 묻는 말은 짧다(24자) — 가리키는 말('거기 · 그 업체')을 분명히 한 말은 길어도 받는다(D-903 · '거기 가서 서류 받아 오기 내일 할 일에 넣어 줘')
  if (!last || now - last.at > WINDOW_MS || t.length < 2 || t.length > (stripClientRef(t) !== null ? 60 : 24)) return null
  const lastPlan = planCommand(last.q, ctx)

  // ⑥ (D-863) 고쳐 말하기 — '아니 다움에너지 · 아니 내일 거 말이야 · 오늘 말고 내일 · 식비 말고 교통비 얼마 썼어'
  //    앞 말이 묻는 말(또는 업체 화면 열기)일 때만 — 바꾸는 말을 다른 업체 · 다른 값으로 다시 하지 않는다
  const cores = depth === 0 ? fixCores(t) : null
  if (cores) {
    // D-904 앞 말이 할 일 넣기였고 때를 고쳐 말한 것('아니 4시로 · 3시 말고 4시 · 아니 모레') — 방금 넣은 할 일의 시각 · 날짜를 고친다(그 줄을 보여 주고 한 번 누르게).
    //   때가 아닌 것을 고친 말('아니 다움에너지')은 예전처럼 다시 하지 않는다
    // D-905 앞 말이 돈 적기였으면 고쳐 말한 금액 · 날짜 · 이름 · 분류로 그 돈을 고친다(한 번 누르게 · 다시 적지 않는다)
    if (lastPlan?.kind === 'money-write' || lastPlan?.kind === 'money-fix') {
      for (const core of cores) {
        if (FIX_NOT.test(core)) return null
        const say = moneyFixSay(core, ctx)
        if (say) return { text: say, why: 'fix', confirm: true }
      }
      return null
    }
    if (lastPlan?.kind === 'todo') {
      for (const core of cores) {
        if (FIX_NOT.test(core)) return null
        // 아직 넣지 않았으면(넣을 할 일 판이 떠 있다) 그 판의 때를 고친다 — 넣은 할 일을 찾지 않는다
        if (ctx.todoPending) {
          const again = pendingTodoSay(core, last, lastPlan, ctx)
          if (again) return { text: again, why: 'fix', confirm: true }
          continue
        }
        const text = `방금 넣은 할 일 ${/(?:으로|로)$/.test(core) ? core : josa(core, '으로/로')} 바꿔 줘`
        const plan = planCommand(text, ctx)
        if (plan?.kind === 'todo-edit' && plan.cmd.recent === true && !plan.cmd.all && (!!plan.cmd.time || !!plan.cmd.to || plan.cmd.action === 'client')) return { text, why: 'fix', confirm: true }
      }
      return null
    }
    const lastOpen = lastPlan?.kind === 'open' || (!lastPlan && !!ctx.findsScreen?.(last.q))
    if (!(readOnly(lastPlan) || lastOpen)) return null
    const openIds = lastPlan?.kind === 'open' ? findClients(last.q, ctx.clients, ctx.aliases ?? {}) : []
    const openClient = openIds.length === 1 ? ctx.clients.find((c) => c.id === openIds[0]) : undefined
    for (const core of cores) {
      if (FIX_NOT.test(core)) return null
      // (가) 고친 말이 그 말만으로 온전한 물음이면 그 말로(읽는 답일 때만 · 앞 물음의 때 말은 이어받는다)
      const whole = planCommand(core, ctx)
      const bare = whole?.kind === 'client' && whole.ask.kind === 'info' && whole.ask.bare === true
      if (whole && readOnly(whole) && !bare) {
        const when = PERIOD_IN.exec(last.q)?.[0] ?? ''
        const dated = when && !PERIOD_IN.test(core) && sameKind(whole, lastPlan) ? `${when} ${core}` : ''
        if (dated && sameKind(planCommand(dated, ctx), whole)) return { text: dated, why: 'fix' }
        return { text: core, why: 'fix' }
      }
      // (나) 낱말 하나 · 한 덩어리면 '…는?' 꼴로 — 위의 이어 묻기가 그대로 읽는다
      //     (시키는 말 '…해 줘' 는 낱말이 아니다 — 그 말은 길잡이가 그대로 읽는다)
      if (whole && !readOnly(whole)) continue
      if (FIX_VERB.test(core)) continue
      if (core.length <= 14 && core.split(' ').length <= 3) {
        const again = followUp(`${core}${topicJosa(core)}?`, last, now, ctx, depth + 1)
        if (again) return { text: again.text, why: 'fix' }
        // 화면을 열어 달라던 말을 고친 것('스레드 열어 줘' → '아니 릴스') — 여는 것은 아무것도 바꾸지 않는다
        if (lastOpen) {
          // 그 업체로 연 모듈을 고친 것이면 업체는 그대로('한솔테크 정책자금 열어 줘' → '아니 고용지원금')
          //   이름 없이 연 모듈(고른 업체) 뒤에 업체를 말한 것이면 그 업체로 같은 모듈('정책자금 열어 줘' → '아니 다움에너지')
          const coreIds = findClients(core, ctx.clients, ctx.aliases ?? {})
          const tries = [...(openClient ? [`${openClient.companyName} ${core} 열어 줘`] : []), ...(coreIds.length === 1 && openIds.length === 0 && lastPlan?.kind === 'open' ? [`${core} ${last.q}`] : []), `${core} 열어 줘`]
          for (const text of tries) {
            const plan = planCommand(text, ctx)
            // 앞에 연 것과 같은 곳이면 고친 것이 아니다(군말이 낀 채 같은 화면을 다시 열지 않는다)
            const same = plan?.kind === 'open' && lastPlan?.kind === 'open' && plan.path === lastPlan.path
            if (!same && (plan ? plan.kind === 'open' : !!ctx.findsScreen?.(text))) return { text, why: 'fix' }
          }
        }
      }
    }
    // '아니 …' 로 시작했는데 고칠 것을 못 찾았으면 다른 이어 묻기로 읽지 않는다(앞 업체에 엉뚱하게 붙이지 않게)
    if (FIX_LEAD.test(t)) return null
  }
  const lastIds = findClients(last.q, ctx.clients, ctx.aliases ?? {})
  const lastClient = lastIds.length === 1 ? ctx.clients.find((c) => c.id === lastIds[0]) : undefined
  const mine = planCommand(t, ctx)
  // ⑨ (D-938) 빈 시간을 물은 바로 뒤 '그럼 그때 한솔테크 미팅 넣어 줘 · 그 시간에 세무사 통화 잡아 줘 · 좋아 한솔테크 미팅 넣어 줘' —
  //    물은 날 · 시각으로 넣을 할 일(한 번 누르게). 그때 · 그럼 같은 말이 있을 때만 · 말에 시각이 따로 있으면 받지 않는다(길잡이가 그대로)
  if (depth === 0 && lastPlan?.kind === 'schedule' && lastPlan.query.free?.at !== undefined && lastPlan.query.from === lastPlan.query.to) {
    const lead = SLOT_LEAD.exec(t)
    const said = SLOT_WORD.test(t) || !!lead?.[1]
    const core = t.replace(SLOT_LEAD, '').replace(new RegExp(SLOT_WORD.source, 'g'), ' ').replace(/\s+/g, ' ').trim()
    // 시각만 새로 말했으면('그럼 4시에 넣어 줘') 그 날만 붙인다 · 날을 새로 말했으면 받지 않는다
    if (said && core && !/(오늘|내일|모레|글피|요일|\d+\s*월|\d+\s*일|다음\s*주|이번\s*주)/.test(core)) {
      const d = lastPlan.query.from
      const next = new Date(`${ctx.today}T00:00:00Z`)
      next.setUTCDate(next.getUTCDate() + 1)
      const dayWord = d === ctx.today ? '오늘' : d === next.toISOString().slice(0, 10) ? '내일' : `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`
      const text = CLOCK_IN.test(core) ? `${dayWord} ${core}` : `${dayWord} ${clockLabel(lastPlan.query.free.at)} ${core}`
      const plan = planCommand(text, ctx)
      if (plan?.kind === 'todo' && plan.items.length === 1 && plan.items[0].date === d) return { text, why: 'refer', confirm: true }
    }
  }
  // ⑦ (D-904) 할 일을 넣은 바로 뒤의 '그거 4시로 바꿔 줘 · 모레로 옮겨 줘 · 그 미팅 중요 표시해 줘' — 방금 넣은 할 일(한 번 누르게)
  // ⑧ (D-905) 돈을 적은 바로 뒤의 고치는 말 — '그거 3만 원으로 고쳐 줘 · 그거 어제 쓴 거야 · 3만 원이야'
  if (depth === 0 && (lastPlan?.kind === 'money-write' || lastPlan?.kind === 'money-fix') && (!mine || mine.kind === 'todo-edit')) {
    const say = recentMoneySay(t, ctx)
    if (say) return { text: say, why: 'refer', confirm: true }
  }
  // ⑦-2 (D-905) 할 일을 넣은 바로 뒤 '그거 다움에너지로 바꿔 줘 · 업체 다움에너지로 고쳐 줘'
  if (depth === 0 && lastPlan?.kind === 'todo') {
    const to = todoClientWord(t, ctx)
    if (to) {
      const again = ctx.todoPending ? pendingTodoSay(to, last, lastPlan, ctx) : `방금 넣은 할 일 ${josa(to, '으로/로')} 바꿔 줘`
      const plan = again ? planCommand(again, ctx) : null
      if (again && (ctx.todoPending ? plan?.kind === 'todo' : plan?.kind === 'todo-edit' && plan.cmd.action === 'client')) return { text: again, why: 'refer', confirm: true }
    }
  }
  if (depth === 0 && ctx.todoPending) {
    // 아직 넣지 않았으면 그 판의 때를 고친다('그거 4시로 바꿔 줘 · 모레로 옮겨 줘') — 표시 · 끝내기는 넣은 뒤의 일이라 받지 않는다
    const said = recentTodoSay(t, lastPlan, mine, ctx)
    const edit = said ? planCommand(said, ctx) : null
    if (edit?.kind === 'todo-edit' && edit.cmd.action === 'move') {
      const to = /((?:\S+\s+){0,2}\S+?)(?:으로|로)\s*(?:옮겨|미뤄|미루|바꿔|변경|넘겨|당겨)/.exec(t)?.[1] ?? ''
      const words = to.split(/\s+/).filter(Boolean)
      const cores = [...(edit.cmd.time ? [edit.cmd.time] : []), ...words.map((_, i) => words.slice(i).join(' '))]
      for (const core of cores) {
        const again = pendingTodoSay(core, last, lastPlan, ctx)
        if (again) return { text: again, why: 'refer', confirm: true }
      }
    }
  } else if (depth === 0) {
    const recent = recentTodoSay(t, lastPlan, mine, ctx)
    if (recent) return { text: recent, why: 'refer', confirm: true }
  }
  // 끝의 '는 · 도' 를 뗀 것이 업체 이름뿐인가('다움에너지는?' · '다움에너지도')
  const tail = /(?:은|는|도)(?:요)?\s*\??$/.test(t)
  const stemPlan = tail ? planCommand(t.replace(/(?:은|는|도)(?:요)?\s*\??$/, ''), ctx) : null
  const named = stemPlan?.kind === 'client' && stemPlan.ask.kind === 'info' && stemPlan.ask.bare === true ? stemPlan.ask.clientId : ''
  // ⑩ (D-967) 기록에서 찾은 바로 뒤 '등산은? · 세무조사는?' — 찾던 낱말만 바꿔 끼운다(업체 · 때를 바꾼 말은 아래 이어 묻기가 받는다)
  if (lastPlan?.kind === 'recall' && tail && !named) {
    const word = t.replace(/(?:은|는|도)(?:요)?\s*\??$/, '').trim()
    if (/^[가-힣A-Za-z0-9]{2,12}$/.test(word) && !PERIOD_IN.test(word) && findClients(word, ctx.clients, ctx.aliases ?? {}).length === 0) {
      const [first, ...rest] = lastPlan.ask.words
      const at = first ? last.q.indexOf(first) : -1
      if (at >= 0) {
        let text = last.q.slice(0, at) + word + last.q.slice(at + first.length)
        for (const r of rest) text = text.replace(r, ' ')
        text = text.replace(/\s+/g, ' ').trim()
        const plan = planCommand(text, ctx)
        if (plan?.kind === 'recall' && plan.ask.words.includes(word)) return { text, why: 'topic' }
      }
    }
  }

  // ① 때만 바꿔 묻기 — 앞 물음이 묻는 말이고 때 말이 들어 있을 때
  const period = PERIOD_ONLY.exec(t)
  if (period && readOnly(lastPlan) && lastPlan?.kind !== 'brief' && PERIOD_IN.test(last.q)) {
    const text = last.q.replace(PERIOD_IN, period[1])
    if (text !== last.q && sameKind(planCommand(text, ctx), lastPlan)) return { text, why: 'period' }
  }
  // ①-2 (D-857) 일정을 물은 뒤 날짜로만 읽히는 때 말('다음 주 월요일은? · 15일은? · 주말은?') ·
  //      때 말 없이 물은 일정 · 돈('이따 뭐 있어 · 매출 얼마야') 뒤의 '내일은? · 지난달은?' — 답이 달라질 때만(같은 답을 되풀이하지 않는다)
  const day = period ?? DAY_ONLY.exec(t)
  if (day && lastPlan && (lastPlan.kind === 'schedule' || lastPlan.kind === 'brief' || (!!period && (lastPlan.kind === 'money' || lastPlan.kind === 'week')))) {
    const before = JSON.stringify(lastPlan)
    const base = last.q.replace(SOON, '')
    const tries = lastPlan.kind === 'money' || lastPlan.kind === 'week'
      ? PERIOD_IN.test(base) ? [] : [`${day[1]} ${base}`]
      : [DAY_IN.test(base) ? base.replace(DAY_IN, day[1]) : `${day[1]} ${base}`, `${day[1]} 일정 뭐 있어`]
    for (const text of tries) {
      const plan = planCommand(text, ctx)
      // 브리핑 뒤의 '내일은?' 은 그날 일정(D-857) — 그날 준비 장(D-867 '내일 브리핑해 줘')으로 바꾸지 않는다
      const same = lastPlan.kind === 'brief' ? plan?.kind === 'schedule' && !plan.query.prep : sameKind(plan, lastPlan)
      // 업체를 짚어 물은 일정은 그 업체를 잃지 않을 때만
      const keeps = !(lastPlan.kind === 'schedule' && lastPlan.query.clientId) || (plan?.kind === 'schedule' && plan.query.clientId === lastPlan.query.clientId)
      if (same && keeps && JSON.stringify(plan) !== before && text !== last.q) return { text, why: 'period' }
    }
  }

  // ①-3 (D-936) 빈 시간을 물은 뒤 시각만 바꿔 묻기 — '내일 3시에 시간 돼?' ▶ '4시는? · 오후 4시 반은? · 아니 4시'(앞 말의 시각만 바꿔 같은 물음)
  const clock = CLOCK_ONLY.exec(t)
  if (clock && lastPlan?.kind === 'schedule' && lastPlan.query.free?.at !== undefined && CLOCK_IN.test(last.q)) {
    const text = last.q.replace(CLOCK_IN, clock[1].replace(/\s+/g, ' ').trim())
    const plan = planCommand(text, ctx)
    if (text !== last.q && plan?.kind === 'schedule' && plan.query.free?.at !== undefined && plan.query.free.at !== lastPlan.query.free.at) return { text, why: 'period' }
  }

  // ② 업체만 바꿔 묻기 — '다움에너지는?' · '다움에너지도'(끝에 '는 · 도' 가 붙은 업체 이름뿐인 말)
  const opensFor = (p: CommandPlan | null, id: string): boolean => !!p && p.kind === 'open' && (p.path.includes(`/${encodeURIComponent(id)}`) || p.path.includes(`client=${encodeURIComponent(id)}`))
  if (named && lastClient && (readOnly(lastPlan) || opensFor(lastPlan, lastClient.id)) && named !== lastClient.id) {
    const token = clientToken(last.q, lastClient.id, ctx)
    const next = ctx.clients.find((c) => c.id === named)
    if (token && next) {
      const text = last.q.replace(token, next.companyName)
      const plan = planCommand(text, ctx)
      if (sameKind(plan, lastPlan) && (lastPlan?.kind !== 'open' || opensFor(plan, named))) return { text, why: 'client' }
    }
  }

  // ②-2 (D-863) 고른 업체([+] 로 골라 둔 업체)로 물은 말(이름을 말하지 않음) 뒤에 다른 업체를 말한 것 — 그 이름을 앞에 붙여 같은 물음으로
  //       ('전화번호 뭐야' ▶ '다움에너지는? · 아니 다움에너지' = '다움에너지 전화번호 뭐야')
  const focusId = ctx.focusClientId ?? ''
  if (named && lastIds.length === 0 && focusId && named !== focusId && readOnly(lastPlan) && JSON.stringify(lastPlan).includes(focusId)) {
    const next = ctx.clients.find((c) => c.id === named)
    if (next) {
      const text = `${next.companyName} ${last.q}`
      const plan = planCommand(text, ctx)
      const json = JSON.stringify(plan)
      if (sameKind(plan, lastPlan) && json.includes(named) && !json.includes(focusId)) return { text, why: 'client' }
    }
  }

  // ⑤ (D-857) 숫자만 바꿔 묻기 — 설계서 · 계산을 물은 뒤 '3명은? · 5억이면?'(앞 말에 같은 갈래의 숫자가 딱 하나일 때)
  const amount = AMOUNT_ONLY.exec(normalizeSpoken(t))
  if (amount && lastPlan && (lastPlan.kind === 'design' || lastPlan.kind === 'calc')) {
    const unit = unitOf(amount[1].trim())
    const base = normalizeSpoken(last.q)
    const found = unit ? base.match(AMOUNT_IN[unit]) ?? [] : []
    if (unit && found.length === 1) {
      const text = base.replace(found[0], amount[1].trim())
      const plan = planCommand(text, ctx)
      if (sameKind(plan, lastPlan) && JSON.stringify(plan) !== JSON.stringify(lastPlan)) return { text, why: 'amount' }
    }
  }

  // ④ (D-857) 갈래만 바꿔 묻기 — 돈을 물은 뒤 '교통비는? · 매출은? · 남는 돈은?'(그 말만으로는 안 읽힐 때 · 앞 물음의 때 그대로)
  const topic = TOPIC_ONLY.exec(t)
  // ④′ (D-877) 조건만 바꿔 묻기 — 조건으로 업체를 찾은 뒤 '건설업은? · 경기는? · 20명은? · 이메일은?'(같은 갈래 조건을 바꿔 끼운다 · 읽는 답일 때만)
  if (!mine && lastPlan?.kind === 'list' && lastPlan.ask.key === 'seg') {
    const said = (topic?.[1] ?? AMOUNT_ONLY.exec(normalizeSpoken(t))?.[1] ?? '').trim()
    for (const text of said ? segSwap(last.q, said) : []) {
      const plan = planCommand(text, ctx)
      if (plan?.kind === 'list' && plan.ask.key === 'seg' && JSON.stringify(plan.ask.seg) !== JSON.stringify(lastPlan.ask.seg)) return { text, why: 'topic' }
    }
  }
  // ④″ (D-885) 서류 · 인증 목록 뒤 — '연구소는? · 사업자등록증은? · 다음 달은? · 지난 건?'(같은 갈래 낱말만 바꿔 끼운다 · 읽는 답일 때만)
  if (!mine && lastPlan?.kind === 'list' && (lastPlan.ask.key === 'docq' || lastPlan.ask.key === 'cert')) {
    const said = (topic?.[1] ?? /^(.+?)(?:은|는|도)?\s*\??$/.exec(t)?.[1] ?? '').trim()
    for (const text of said ? docSwap(last.q, said) : []) {
      const plan = planCommand(text, ctx)
      if (plan?.kind === 'list' && (plan.ask.key === 'docq' || plan.ask.key === 'cert') && JSON.stringify(plan.ask) !== JSON.stringify(lastPlan.ask)) return { text, why: 'topic' }
    }
  }
  if (!mine && topic && lastPlan?.kind === 'money' && !TOPIC_NOT.test(topic[1].trim()) && !PERIOD_ONLY.test(t)) {
    const word = topic[1].trim()
    // D-876 견준 말 뒤에는 견준 답으로 — '지난달보다 매출 늘었어' ▶ '비용은? · 식비는?' → '지난달보다 비용 늘었어'
    //   (전에는 '지난달 비용 얼마야' 한 기간의 숫자로 답했다 · 못 바꾸면 이어받지 않는다)
    if (lastPlan.ask.compare) {
      const swapped = last.q.replace(/(매출|수입|들어온\s*돈|번\s*돈|비용|지출|쓴\s*돈|나간\s*돈|남는\s*돈|남은\s*돈|순이익|이익|[가-힣]{1,6}(?:비|값|료))/, word)
      const plan = swapped !== last.q ? planCommand(swapped, ctx) : null
      return plan?.kind === 'money' && plan.ask.compare && JSON.stringify(plan) !== JSON.stringify(lastPlan) ? { text: swapped, why: 'topic' } : null
    }
    const when = PERIOD_IN.exec(last.q)?.[0] ?? ''
    const earn = TOPIC_EARN.test(word)
    const tries = earn ? [`${when} ${word} 얼마야`] : TOPIC_SPEND.test(word) ? [`${when} ${word} 얼마 썼어`] : []
    for (const text0 of tries) {
      const text = text0.trim()
      const plan = planCommand(text, ctx)
      // 쓴 돈 갈래 · 이름으로 읽혔거나(식비 · 택시비) 버는 돈 · 남는 돈으로 읽혔을 때만
      const took = plan?.kind === 'money' && (earn || !!plan.ask.spend?.category || !!plan.ask.spend?.word)
      if (took && JSON.stringify(plan) !== JSON.stringify(lastPlan)) return { text, why: 'topic' }
    }
  }

  // ③ 업체 이어받기 — 그 말만으로는 안 읽히고 · 업체 이름이 없고 · 앞 말이 업체 한 곳을 말했을 때(읽는 답으로 읽힐 때만)
  //    (D-857) 그 말만으로 읽혀도 여러 업체 답(목록 · 업체 없는 지원사업)이고 '영업 단계는?' 처럼 낱말만 물은 말이면 앞 말의 업체가 먼저
  //    — 여러 업체를 묻는 말('서류 덜 받은 업체는? · 영업 현황은?')은 그대로 여러 업체 답
  const general = !!mine && !!topic && !/(업체|고객|거래처|회사|어디|누구|현황|전체|모두|다들)/.test(t) && (mine.kind === 'list' || (mine.kind === 'grants' && !mine.ask.clientId))
  //    하는 법 안내로 읽히는 말('서류 올리기 링크 줘')도 앞 말의 업체 화면이 열리면 그쪽이 먼저
  const howish = mine?.kind === 'how'
  //    (D-878) 업무를 묻는 말('정책자금 어디까지 했어 · 진행 중인 업무 뭐 있어')도 업체들을 묻지 않았으면 앞 말의 업체가 먼저(여러 업체 목록보다)
  const workish = mine?.kind === 'list' && mine.ask.key === 'work' && !/(업체|고객|거래처|회사|어디(?!까지)|누구|전체|모두|다들|우리)/.test(t)
  // D-903 가리키는 말('거기 · 그 업체')로 시킨 할 일 넣기는 그 말만으로도 읽히지만('3시 거기 미팅') 앞 말의 업체가 먼저다
  const refers = stripClientRef(t.replace(/^(?:그럼|그러면|그리고|또)\s+/, '')) !== null
  // D-904 메모 · 할 일 고치기도 그 말만으로 읽히지만(업체 없는 메모 · 아무 업체 할 일) 가리킨 업체가 먼저다
  if ((!mine || general || howish || workish || (refers && (mine.kind === 'todo' || mine.kind === 'memo' || mine.kind === 'todo-edit' || mine.kind === 'refuse'))) && lastClient && !ctx.focusClientId && findClients(t, ctx.clients, ctx.aliases ?? {}).length === 0) {
    // D-903 가리키는 말('거기 · 그 업체 · 이 업체 · 해당 업체 · 여기')은 길잡이와 같은 함수로 뗀다(말 가운데 있어도 — '내일 그 업체 할 일 뭐 있어')
    const lead = t.replace(/^(?:그럼|그러면|그리고|또)\s+/, '')
    const said = stripClientRef(lead) ?? lead
    // 업체 한 줄 · 보낼 문구 · 최근 기록 · 판정 물음(판정은 그 업체 자료로 대화가 답한다) · 그 업체 지원사업 · 설계서 · 할 일 · 그 업체 화면 열기
    // — 무엇을 적는 말은 이어받지 않는다
    const id = lastClient.id
    // 그 업체 화면 열기 — 업체 이름 + 여는 말은 무엇이든 그 업체 화면을 여는 말로 읽히므로('한솔테크 설정 열어 줘') 좁게 받는다:
    // 여는 말뿐('열어 줘') → 업체 화면 · 탭 이름뿐('서류함 열어 줘 · 메모 보여 줘') → 그 탭 · 업체로 여는 깊은 길(말하기 대본 · 진단서 · 올리기 링크 · 제안서 · 모듈)
    // — 그 말만으로 열리는 화면이 있으면(메뉴 화면) 이어받지 않는다
    const opensCarry = (plan: CommandPlan | null): boolean => {
      if (!plan || plan.kind !== 'open' || !opensFor(plan, id) || ctx.opensScreen?.(said) || CARRY_MINE.test(said)) return false
      if (/(?:talk|diag|uplink)=1|[?&]client=/.test(plan.path)) return true
      if (/[?&]tab=/.test(plan.path)) return CARRY_TAB.test(said)
      return CARRY_OPEN.test(said)
    }
    const readable = (plan: CommandPlan | null): boolean =>
      !!plan &&
      (plan.kind === 'history' ||
        (plan.kind === 'client' && (plan.ask.kind === 'text' || plan.ask.kind === 'verdict' || (plan.ask.kind === 'info' && !plan.ask.bare))) ||
        (plan.kind === 'grants' && plan.ask.clientId === id) ||
        (plan.kind === 'design' && plan.cmd.clientId === id) ||
        (plan.kind === 'schedule' && plan.query.clientId === id) ||
        // D-904 '거기 삭제해 줘 · 그 업체한테 문자 보내 줘' — 지우지 · 보내지 않고 그 업체의 어디서 하는지만 알려 주는 한 장(읽기)
        (plan.kind === 'refuse' && plan.cmd.clientId === id) ||
        opensCarry(plan))
    const stem = TOPIC_ONLY.exec(said)?.[1].trim() ?? ''
    const word = CARRY_ALIAS[stem] ?? stem
    // 낱말만 물은 말('서류는? · 돈은? · 할 일은?')은 묻는 말끝을 붙여 본다
    const tries = [`${lastClient.companyName} ${said}`, ...(word && !TOPIC_NOT.test(stem) && !PERIOD_ONLY.test(said) && !DAY_ONLY.test(said) ? [`${lastClient.companyName} ${word} 알려 줘`, `${lastClient.companyName} ${word} 뭐 있어`] : [])]
    if (normName(said).length >= 2)
      for (const text of general || howish ? tries.slice(0, 1) : tries) {
        const plan = planCommand(text, ctx)
        if (howish ? opensCarry(plan) : readable(plan)) return { text, why: 'carry' }
      }
    // D-903 쓰는 일은 가리키는 말을 분명히 했을 때만('거기 잔금 받았어 · 그 업체 사업자등록증 받았어 · 거기 미팅 내일 3시로 잡아 줘') — 그것도 한 번 누르게(confirm)
    //   한 번 누르는 판이 있는 일만: 넣을 할 일 · 입금 · 서류 받음 · 안내 보냄.
    //   D-904 영업 단계 · 업체 정보 · 회사 숫자 · 서류 날짜 · 메모 · 그 업체 할 일 고치기도 — 전에는 바로 바뀌는 일이라 이어받지 않았다(그래서 '그 업체 매출 30억으로 적어 줘' 가 내 장부로 갔다).
    //   이제 받는 곳이 한 번 누르는 판을 띄운다(누구 것 · 무엇이 어떻게 바뀌는지 보여 준 뒤에)
    if (refers && !howish && normName(said).length >= 2) {
      const text = `${lastClient.companyName} ${said}`
      const plan = planCommand(text, ctx)
      const here =
        plan?.kind === 'todo'
          ? plan.items.length > 0 && plan.items.every((it) => it.clientId === id)
          : plan?.kind === 'todo-edit'
            ? plan.cmd.clientId === id && !plan.cmd.all
            : (plan?.kind === 'fee' || plan?.kind === 'doc-tick' || plan?.kind === 'sent-tick' || plan?.kind === 'stage' || plan?.kind === 'client-edit' || plan?.kind === 'doc-date' || plan?.kind === 'memo' || plan?.kind === 'money-write' || plan?.kind === 'goal') && plan.cmd.clientId === id
      if (here) return { text, why: 'refer', confirm: true }
    }
  }
  return null
}
