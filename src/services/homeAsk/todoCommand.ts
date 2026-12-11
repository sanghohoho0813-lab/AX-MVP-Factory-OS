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
import { plainWords } from '../command/spoken'
import type { TodoKind } from '../journalKind'

export interface TodoCommandItem {
  /** 할 일 글(시각이 있으면 맨 앞에 — '오후 2시 한빛푸드 미팅') */
  content: string
  /** YYYY-MM-DD — 매일 고정이면 '' */
  date: string
  daily: boolean
  kind: TodoKind
  clientId: string | null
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
const REMIND = /(?:하라고|으라고|라고)\s*(?:알려|말해|알림|리마인드|챙겨)/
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

/** 덩어리 안에서 할 일 하나씩 — 쉼표 · 그리고 · 또 · '…하고 ' · '…이랑 ' */
function splitItems(segment: string): string[] {
  return segment
    .replace(/(\S)(?:하고|이랑|랑)\s+/g, '$1|')
    .split(/[,·|]|\s(?:그리고|또|그다음에|그\s*다음에?|다음으로)\s/)
    .map((s) => s.trim())
    .filter(Boolean)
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
      .replace(/\s*(?:을|를|은|는|이|가|으로|로|에|도|이랑|랑|하고|해서|해|이라고)$/, '')
      .trim()
  }
  return t
}

/** "B(하는) 내용" → "B" — 내용 말이 없으면 그대로 */
function noteOf(s: string): string {
  const m = /^(.+?)\s*(?:이라는|라는|하는|한|이란)?\s*내용(?:으로|로|이야|이에요)?$/.exec(trimParticles(s))
  return trimParticles(m ? m[1] : s)
}

/** 끝이 '도 · 을' 로 끝나는 낱말(떼면 안 되는 것) */
const KEEP_DO = /(?:정도|제도|속도|지도|태도|용도|강도|각도|온도|습도|한도|연도|년도|시도|포도|인도|보도|매도|진도|고도|경도|빈도|밀도|농도|난이도|만족도|인지도|수도|부도|도도)$/
const KEEP_EUL = /(?:마을|가을|고을|노을)$/
/** 'X 가라고' 처럼 움직임 말 + 라고 → 'X 가기' */
const VERB_STEMS = new Set(['가', '오', '자', '보내', '사', '타', '끝내', '챙기', '마시', '내', '쉬', '보', '나가', '들르', '부치', '맡기', '받', '찾', '읽', '먹', '씻'])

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
  t = t.replace(/\s*(?:알려|말해|챙겨|리마인드\s*해)\s*(?:줘요|줘|주세요|줄래)?\s*$/, ' ')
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
  t = trimParticles(t)
  // "A 는 B 내용으로" → "A — B"
  const note = /^(.+?)(?:은|는)\s+(.+?\s*내용(?:으로|로|이야|이에요)?)$/.exec(t)
  const content = (note ? `${todoCore(note[1])} — ${noteOf(note[2])}` : todoCore(t)).replace(/^['"‘“]|['"’”]$/g, '').trim()
  return { content, time }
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
  if (REMIND.test(t) && (DATE_WORD.test(t) || TOD_WORD.test(t) || TARGET.test(t))) return true
  if (!VERB.test(t) || QUESTION.test(t) || NOT_TODO_REGISTER.test(t) || NOT_ORDER.test(t)) return false
  // D-832 '오늘 한 일 적어 줘' 는 한 일을 돌아봐 달라는 말이다('한 일' 이라는 할 일을 만들지 않는다)
  if (DID_LOOKBACK.test(t)) return false
  // '일정 · 할 일' 낱말 · 날짜 말 · 'B 내용으로 올려 줘' 가운데 하나가 같이 있어야(동사만 있는 '새 업체 등록해 줘' 는 아님)
  // D-763 때 말(아침 · 저녁 · 오후)과 '등록해 줘' 도 — '저녁에 운동 등록해 줘'
  // '매일 스트레칭 고정해 줘' — 고정은 '매일' 과 같이 올 때만(D-752 매일 고정 할 일)
  if (/고정\s*해/.test(t) && !/(추가|넣어|잡아|적어|올려|등록)/.test(t)) return /매일|날마다/.test(t)
  // D-830 시각만 말해도('3시에 ○○ 통화 넣어 줘') 오늘 할 일 — '…다고 적어 줘' 같은 받아 적기는 아님
  if (CLOCK_WORD.test(t) && /(추가|넣어|잡아|올려)/.test(t) && !/[다라]고\s/.test(t)) return true
  return TARGET.test(t) || ((DATE_WORD.test(t) || /내용\s*(?:으로|로)/.test(t)) && /(추가|넣어|잡아|적어|올려)/.test(t)) || (TOD_WORD.test(t) && /(추가|넣어|잡아|적어|올려|등록)/.test(t))
}

const kindOf = (s: string): TodoKind => (/개인\s*(?:일정|일|적)|개인적으로/.test(s) ? 'personal' : /(?:내|우리)\s*회사/.test(s) ? 'company' : 'work')
/** D-763 업체가 안 붙은 개인 일(운동 · 병원 · 가족 …)은 개인 일정으로 */
const PERSONAL_HINT = /(운동|헬스|필라테스|요가|산책|러닝|조깅|등산|수영|병원|치과|한의원|약\s*먹|가족|아이|애들|생일|기념일|장\s*보기|장보기|미용실|이발|데이트|부모님|어머니|아버지|엄마|아빠)/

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

export function todoCommand(text: string, today: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): TodoCommandItem[] | null {
  // D-836 · D-837 때를 이르는 다른 말('명일 · 사흘 뒤 · 금욜')은 먼저 아는 말로 — 어디서 불러도 같은 날짜로
  const src = leadTodo(plainWords(String(text ?? '')).replace(/\s+/g, ' ').trim().replace(LEAD_FILLER, '').replace(/^[?,.!~\s]+/, ''))
  if (!isTodoCommand(src)) return null
  // 동사 마디마다 끊는다 — "A 추가해 주고, 내일은 B 넣어 줘" → [A] [내일은 B]
  const segments = src
    .replace(VERB_END, (m) => `${m}|`)
    .split(/[|.!\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  const out: TodoCommandItem[] = []
  let carry = today
  // D-763 때 말만 있는 마디('저녁에 등록해 줘') — 다음 할 일 앞에 붙인다
  let tod = ''
  for (const seg of segments) {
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
    const pieces = splitItems(seg)
    const own = pieces.map((p) => dateOfTalk(p, today))
    const dates = [...new Set(own.filter(Boolean))]
    // 날짜가 한 가지면 그 덩어리 전부 그날('A, B 내일 일정에 넣어 줘') · 여럿이면 앞에서 이어받기
    let run = dates.length === 1 ? dates[0] : carry
    const dailySeg = /매일|날마다/.test(seg) && dates.length === 0
    pieces.forEach((piece, i) => {
      if (own[i]) run = own[i]
      const daily = /매일|날마다/.test(piece) || dailySeg
      const cleaned = cleanItem(piece)
      let { content } = cleaned
      const { time } = cleaned
      if (TOD_ONLY.test(content.replace(/\s+/g, ' ').trim()) && !time) {
        tod = content.replace(/^(?:오늘|내일|모레)\s*/, '').trim()
        return
      }
      if (content.replace(/\s/g, '').length < 2) return
      if (tod && !time && !TOD_WORD.test(content)) content = `${tod} ${content}`
      const ids = findClients(piece, clients, aliases)
      const said = kindOf(piece) === 'work' ? kindOf(seg) : kindOf(piece)
      const kind: TodoKind = said === 'work' && ids.length === 0 && PERSONAL_HINT.test(content) ? 'personal' : said
      const item: TodoCommandItem = {
        content: `${time ? `${time} ` : ''}${content}`.slice(0, 200),
        date: daily ? '' : run,
        daily,
        kind,
        clientId: kind === 'work' && ids.length === 1 ? ids[0] : null,
      }
      if (!out.some((x) => x.content === item.content && x.date === item.date)) out.push(item)
    })
    if (dates.length) carry = run
  }
  return out.length ? out.slice(0, 12) : null
}

/** '오늘' · '내일' · '12/10' · '매일' — 판 줄 · 넣은 뒤 알림 */
export function todoDayLabel(it: Pick<TodoCommandItem, 'date' | 'daily'>, today: string): string {
  if (it.daily) return '매일'
  if (it.date === today) return '오늘'
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  if (it.date === d.toISOString().slice(0, 10)) return '내일'
  return `${Number(it.date.slice(5, 7))}/${Number(it.date.slice(8))}`
}

/** '오늘 2 · 내일 1 · 매일 1' */
/**
 * D-826 말끝 없이 적은 약속 — '다음 주 월요일 10시에 한솔테크 방문' · '내일 3시 미팅' · '금요일까지 제안서 보내기'.
 * 넣으라는 말은 아니지만 일정 앱에 가장 흔히 적는 꼴이다. 예전에는 받지 못해 AI 로 넘어갔다.
 * 날짜 말이 있고 · 약속 낱말(미팅 · 방문 · 통화 …)이나 '…하기' 로 끝나고 · 묻는 말 · 들은 말 · 이미 한 일이 아닐 때만.
 * 시킨 말이 아니므로 바로 넣지 않는다 — 부르는 쪽이 '이렇게 넣을게요' 판으로 한 번 누르게 한다.
 */
const BARE_TAIL = /(?:미팅|방문|통화|상담|회의|식사|점심|저녁|약속|마감|제출|면담|교육|세미나|강의|촬영|출장|발송|납부|신고|발표|접수|전화|연락|(?:하|보내|받|내|쓰|만들|챙기|올리|찍|읽|끝내|넘기|뽑|넣|고치|바꾸|가|보)기)$/
const BARE_NOT = /(\?|언제|뭐|무엇|몇|어디|누구|왜|얼마|어떻게|어때|있어|없어|했|됐|였|한대|된대|더라|던데|같아|할까|하자|할게|갈게|올게|취소|줘|주세요|라고|다고|냐고|자고)/
const BARE_DATE = /(오늘|내일|모레|글피|[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*\/\s*\d{1,2}|\d+\s*(?:일|주)\s*(?:뒤|후)|다음\s*달\s*\d{1,2}\s*일)/
export function bareTodo(text: string, today: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): TodoCommandItem[] | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(LEAD_FILLER, '').replace(/[.!~]+$/, '').trim()
  if (t.length < 6 || t.length > 40) return null
  // D-837 느슨한 날짜 말('20일 한솔테크 미팅 · 월말 결산 미팅')로 시작한 말도 — 맨 앞에 있을 때만(가운데의 '3일' 은 날 수일 수 있다)
  const loose = new RegExp(`^(?:${LOOSE_DATE.source})`).test(t)
  if ((!BARE_DATE.test(t) && !loose) || !BARE_TAIL.test(t) || BARE_NOT.test(t) || VERB.test(t) || TARGET.test(t)) return null
  return todoCommand(`${t} 일정에 넣어 줘`, today, clients, aliases)
}

export function todoCommandSummary(items: readonly TodoCommandItem[], today: string): string {
  const counts = new Map<string, number>()
  for (const it of items) counts.set(todoDayLabel(it, today), (counts.get(todoDayLabel(it, today)) ?? 0) + 1)
  return [...counts].map(([k, n]) => `${k} ${n}`).join(' · ')
}
