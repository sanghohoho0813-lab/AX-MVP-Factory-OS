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
 * 규칙 계산이다 — AI 가 아니다(답 글에 'AI' 라고 쓰지 않는다).
 */
import { findClients, type NamedClient } from './homeAsk'
import { dateOfTalk } from './homeTalk'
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
const VERB = /(추가|넣어|넣고|넣자|적어|올려|등록|잡아|메모해)/
/** 어디에 — 일정 · 할 일 */
const TARGET = /(일정|할\s*일|할일|스케줄|달력|캘린더|투두)/
/** 날짜 말이 있는가(동사만 있고 '일정' 낱말이 없을 때 — '내일 3시 미팅 잡아 줘') */
const DATE_WORD = /(오늘|내일|모레|글피|[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*\/\s*\d{1,2}|\d+\s*(일|주)\s*(뒤|후)|매일|날마다|다음\s*달\s*\d{1,2}\s*일)/
/** 묻는 말 — 넣지 않는다 */
const QUESTION = /(\?|어떻게|방법|되나요|될까|할까|뭐야|뭐지|뭐가|있나|있어요\?|알려|보여|몇\s*개|무슨)/

/**
 * 동사 마디 — 여기까지가 한 덩어리(그 앞 글이 할 일들).
 * '추가 서류 받기' · '사업자등록증' 처럼 이름 속 낱말은 동사로 읽지 않게, 추가 · 등록 · 메모는 '해 · 하고' 가 붙을 때만,
 * 넣어 · 적어 · 올려 · 잡아는 뒤에 줘 · 주 · 둬 · 놔(또는 말 끝)가 올 때만 동사로 본다.
 */
const VERB_END = /(?:(?:을|를)\s*)?(?:(?:추가|등록|메모)\s*(?:해서|해|하고|하자|할래|하기)|넣고|적고|넣자|(?:넣어|적어|올려|잡아)(?=\s*(?:줘|주|둬|두|놔|놓|$|[.,!|\n])))(?:\s*(?:줘요|줘라|줘|주세요|줄래|주라|주고요|주고|둬|두고|놔줘|놔|놓고|놓아))?(?:\s*(?:줘|주세요|줘요))?/g

const DATE_STRIP = [
  /(?:다다음|다음|이번)\s*주\s*[월화수목금토일]요일(?:에는|에|은|는|엔)?/g,
  /담주\s*[월화수목금토일]요일(?:에는|에|은|는|엔)?/g,
  /[월화수목금토일]요일(?:에는|에|은|는|엔)?/g,
  /\d{1,2}\s*월\s*\d{1,2}\s*일(?:에는|에|은|는|엔)?/g,
  /(?<![\d/])\d{1,2}\s*\/\s*\d{1,2}(?![\d/])(?:에는|에|은|는|엔)?/g,
  /다음\s*달\s*\d{1,2}\s*일(?:에는|에|은|는|엔)?/g,
  /\d+\s*(?:일|주)\s*(?:뒤|후)(?:에는|에|엔)?/g,
  /(?:오늘|내일|모레|글피)(?:에는|은|는|에|엔|도)?/g,
  /(?:매일|날마다)\s*(?:고정)?(?:으로|로|은|는|에)?/g,
]
const TARGET_STRIP = /(?:내\s*|개인\s*|업무\s*)?(?:일정|할\s*일|할일|스케줄|달력|캘린더|투두)(?:\s*목록|\s*표)?(?:에다가|에다|에도|에는|에|으로|로)?/g
const COMPANY_STRIP = /(?:내|우리)\s*회사\s*(?:일|업무)?(?:으로|로|에|은|는)?/g
const FILLER = /(?:^|\s)(?:좀|그거|이거|저거|그리고|일단|어+|음+|그+|아+|뭐냐|있잖아|하나만|하나)(?=\s|$)/g
const TIME = /(오전|오후|아침|저녁|낮|밤)?\s*(\d{1,2})\s*시(?:\s*(반|\d{1,2}\s*분))?(?:으로|로|에|부터|까지|쯤)?/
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
      .replace(/^(?:은|는|에|에는|에서|도|그리고|또)\s+/, '')
      .replace(/\s*(?:해\s*(?:줘요|줘|주세요|줄래)|하는\s*걸로|으로\s*해|로\s*해)$/, '')
      .replace(/\s*(?:을|를|은|는|이|가|으로|로|에|도|이랑|랑|하고|해서|해|라고|이라고)$/, '')
      .trim()
  }
  return t
}

/** "B(하는) 내용" → "B" — 내용 말이 없으면 그대로 */
function noteOf(s: string): string {
  const m = /^(.+?)\s*(?:이라는|라는|하는|한|이란)?\s*내용(?:으로|로|이야|이에요)?$/.exec(trimParticles(s))
  return trimParticles(m ? m[1] : s)
}

function cleanItem(raw: string): { content: string; time: string } {
  let t = ` ${raw} `
  const tm = TIME.exec(t)
  let time = ''
  if (tm) {
    time = `${tm[1] ? `${tm[1]} ` : ''}${Number(tm[2])}시${tm[3] ? ` ${tm[3].replace(/\s/g, '')}` : ''}`
    t = t.replace(tm[0], ' ')
  }
  for (const re of DATE_STRIP) t = t.replace(re, ' ')
  t = t.replace(TARGET_STRIP, ' ').replace(COMPANY_STRIP, ' ').replace(VERB_END, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ')
  t = trimParticles(t)
  // "A 는 B 내용으로" → "A — B"
  const note = /^(.+?)(?:은|는)\s+(.+?\s*내용(?:으로|로|이야|이에요)?)$/.exec(t)
  const content = (note ? `${trimParticles(note[1])} — ${noteOf(note[2])}` : t).replace(/^['"‘“]|['"’”]$/g, '').trim()
  return { content, time }
}

/** 이 말이 '할 일 넣어 줘' 인가(묻는 말 · 동사 없는 말은 아님) */
export function isTodoCommand(text: string): boolean {
  const t = String(text ?? '').trim()
  if (t.length < 4 || !VERB.test(t) || QUESTION.test(t)) return false
  // '일정 · 할 일' 낱말 · 날짜 말 · 'B 내용으로 올려 줘' 가운데 하나가 같이 있어야(동사만 있는 '새 업체 등록해 줘' 는 아님)
  return TARGET.test(t) || ((DATE_WORD.test(t) || /내용\s*(?:으로|로)/.test(t)) && /(추가|넣어|잡아|적어|올려)/.test(t))
}

const kindOf = (s: string): TodoKind => (/개인\s*(?:일정|일|적)|개인적으로/.test(s) ? 'personal' : /(?:내|우리)\s*회사/.test(s) ? 'company' : 'work')

/**
 * 말 → 넣을 할 일 줄. 할 일 말이 아니거나 넣을 글이 하나도 없으면 null(대화창이 보통 질문으로 다룬다).
 * today 는 YYYY-MM-DD(이 기기 날짜).
 */
export function todoCommand(text: string, today: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): TodoCommandItem[] | null {
  const src = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (!isTodoCommand(src)) return null
  // 동사 마디마다 끊는다 — "A 추가해 주고, 내일은 B 넣어 줘" → [A] [내일은 B]
  const segments = src
    .replace(VERB_END, (m) => `${m}|`)
    .split(/[|.!\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  const out: TodoCommandItem[] = []
  let carry = today
  for (const seg of segments) {
    // "그거는 B 내용으로 해 줘" — 앞 줄에 붙인다
    const ref = REF_NOTE.exec(seg.replace(VERB_END, ' ').trim())
    if (ref && out.length && /내용/.test(seg)) {
      const note = noteOf(ref[1].replace(VERB_END, ' ').replace(/\s+/g, ' '))
      const last = out[out.length - 1]
      if (note.length >= 2) last.content = `${last.content.split(' — ')[0]} — ${note}`.slice(0, 200)
      continue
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
      const { content, time } = cleanItem(piece)
      if (content.replace(/\s/g, '').length < 2) return
      const kind = kindOf(piece) === 'work' ? kindOf(seg) : kindOf(piece)
      const ids = findClients(piece, clients, aliases)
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
export function todoCommandSummary(items: readonly TodoCommandItem[], today: string): string {
  const counts = new Map<string, number>()
  for (const it of items) counts.set(todoDayLabel(it, today), (counts.get(todoDayLabel(it, today)) ?? 0) + 1)
  return [...counts].map(([k, n]) => `${k} ${n}`).join(' · ')
}
