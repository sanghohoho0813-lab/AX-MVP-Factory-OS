/**
 * D-1031 카카오톡 대화를 붙여 넣으면 → 누가 · 언제 · 무슨 말을 했는지, 그리고 그 업체에 적을 것.
 *
 * 고객과의 이야기는 대부분 카톡에 있는데 OS 에는 없었다. 다시 연락할 때(D-1026)도 · 받을 서류도 · 다음 약속도 카톡에서 정한 것은 빠졌다.
 *  - 읽는 꼴 셋: 'PC 복사 [이름] [오후 3:12] 글' · '휴대폰 내보내기 2026년 12월 29일 오후 3:12, 이름 : 글' · 날짜 줄
 *  - '내일' 은 **그 말을 한 날**부터 센다(어제 대화를 오늘 붙여 넣어도)
 *  - 고객 말 '내일 보내드릴게요' 는 고객이 줄 것 · 내 말 '견적서 보내드릴게요' 는 내가 할 일
 *  - 약속은 묻는 말만으로 정하지 않는다('화요일 2시 어떠세요?' 는 상대가 그러자고 했을 때만) · 그 뒤 바꾸자는 말이 있으면 비워 둔다
 * 규칙으로 읽는다(AI 아님) · 밖으로 보내지 않는다 · 읽은 것은 창에서 보고 끈다.
 */
import { PC, PHONE, kakaoLines } from './kakaoShape'
import { addDaysLocal as addDays, splitNextTime } from './clientOpsNextAction'
import { HIDDEN_SECRET, saysSecret, scrubSecrets } from './clientBulkSecrets'
import { talkNext, type TalkNext } from './homeAsk/talkAppt'
import { dateOfTalk } from './homeAsk/homeTalk'
import { docNamesIn, readPromised, type PromisedDoc } from './promisedDocs'

export interface KakaoLine {
  who: string
  /** 'HH:MM' */
  time: string
  /** YYYY-MM-DD — 글에 날짜가 없으면 '' */
  day: string
  text: string
  /** 붙인 파일 이름(사진 · 동영상은 '사진') */
  file?: string
}

export interface KakaoTalk {
  lines: KakaoLine[]
  /** 말한 사람(나온 차례) */
  speakers: string[]
  /** '김한솔 님과 카카오톡 대화' — 내보낸 글 머리의 상대 이름 */
  partner: string
  /** 날짜가 없는 대화라 날을 어림했다 — 앞서 적은 말과 견줄 때 날을 보지 않는다 */
  guessed?: boolean
}

/** 휴대폰에서 내보낸 글의 알림 줄('… 오후 3:12, 김한솔님이 들어왔습니다.') */
const PHONE_NOTE = /^20\d{2}\s*[년.\-/]\s*\d{1,2}\s*[월.\-/]\s*\d{1,2}\s*[일.]?\s*(?:오전|오후|AM|PM)?\s*\d{1,2}:\d{2}\s*(?:AM|PM)?\s*(?:,.*)?$/i
const DAY_LINE = /^[-–—=\s]*(20\d{2})년\s*(\d{1,2})월\s*(\d{1,2})일(?:\s*[월화수목금토일]요일)?[-–—=\s]*$/
const HEAD = /^(.{1,40}?)\s*님과\s*카카오톡\s*대화\s*$/
const SAVED_AT = /^저장한\s*날짜\s*:/
/** 말이 아닌 줄 */
const NOT_SAID = /^(?:\(?이모티콘\)?|삭제된 메시지입니다\.?|메시지가 삭제되었습니다\.?|채팅방 관리자가 메시지를 가렸습니다\.?|음성메시지|투표(?::.*)?|일정(?::.*)?|(?:보이스톡|페이스톡|그룹콜)(?:\s*(?:해요|취소|부재중|종료|\d.*))?\.?)$/
const PHOTO = /^(?:사진|동영상)(?:\s*\d+\s*장)?$/
const FILE = /^파일\s*:\s*(.+)$/

const two = (n: number): string => String(n).padStart(2, '0')
function clockOf(half: string | undefined, h: string, m: string): string {
  let n = Number(h)
  const ap = (half ?? '').toUpperCase()
  if ((ap === '오후' || ap === 'PM') && n < 12) n += 12
  if ((ap === '오전' || ap === 'AM') && n === 12) n = 0
  return n > 23 || Number(m) > 59 ? '' : `${two(n)}:${m}`
}


/** 비밀번호 이야기 둘레에서도 지우지 않는 것 — 전화 · 사업자번호 · 날짜 · 시각 · 주소 · 메일 · 파일 */
const PLAIN_RUN = /^(?:\(?0\d{1,2}\)?-?\d{3,4}-?\d{4}|1[5-9]\d{2}-?\d{4}|\d{3}-\d{2}-\d{5}|\d{2,4}[./-]\d{1,2}(?:[./-]\d{1,2})?|\d{1,2}\/\d{1,2}|\d{1,2}:\d{2}|https?:.*|www\..*|.+\.(?:com|net|org|kr|io)(?:\/.*)?|[^@\s]+@[^@\s]+\.[a-z]{2,}|.+\.(?:pdf|jpe?g|png|xlsx?|docx?|hwpx?|pptx?|zip|txt))$/i
const COUNTED = /^\s*(?:원|만|억|천|%|퍼|년|월|일|명|개|건|시|분|호|층|평|번지|부|장|통)/
/** 암호 꼴(영문 · 숫자 · 기호가 섞인 토막)과 홀로 선 숫자를 지운다 */
function hideRuns(text: string): string {
  return text.replace(/[\x21-\x7e]{4,60}/g, (run: string, at: number) => {
    const core = run.replace(/^[("'[<]+|[)"'\]>.,~]+$/g, '')
    if (core.length < 4 || PLAIN_RUN.test(core)) return run
    if (/^[\d,.~-]+$/.test(core)) return core.includes(',') || COUNTED.test(text.slice(at + run.length)) ? run : HIDDEN_SECRET
    return /[A-Za-z0-9]/.test(core) && /[\d!@#$%^&*?_+=]/.test(core) ? HIDDEN_SECRET : run
  })
}
/** 계정을 물었거나 알려 주는 말 — 다음 말에 아이디 · 암호가 온다 */
const LOGIN_TALK = /(?:계정|아이디|로그인|접속\s*정보|인증서)(?!\s*(?:만들|새로))/

/**
 * 줄마다 — 붙어 온 빈칸 뭉치를 하나로(표를 붙여 넣은 말) · 비밀번호 · 주민등록번호는 읽기 전에 지운다(할 일 · 물음 · 파일 이름 어디에도 남지 않게).
 * 비밀번호 · 계정 이야기가 나온 줄과 그 뒤 네 마디 · 바로 앞 한 마디에서는 암호 꼴 토막을 모두 지운다 — '이게 비밀번호예요' 는 암호를 보낸 다음에 온다.
 */
function cleaned(lines: readonly KakaoLine[]): KakaoLine[] {
  const said = lines.map((l) => l.text.replace(/[^\S\n]+/g, ' ').trim())
  const near = said.map(() => false)
  said.forEach((t, i) => {
    if (saysSecret(t)) for (let n = Math.max(0, i - 1); n <= i + 4 && n < near.length; n += 1) near[n] = true
    else if (LOGIN_TALK.test(t)) for (let n = i; n <= i + 3 && n < near.length; n += 1) near[n] = true
  })
  return lines.map((l, i) => {
    const line = said[i]
    const runs = line.split(/\s+/)
    // 영문 · 숫자 토막만 온 말('hansol77 Hansol77!!')은 통째로
    const alone = near[i] && !!line && runs.every((r) => /^[\x21-\x7e]+$/.test(r)) && runs.some((r) => r.length >= 4 && !PLAIN_RUN.test(r)) && !/^[A-Za-z]{1,3}$/.test(line)
    const text = alone ? HIDDEN_SECRET : near[i] ? hideRuns(scrubSecrets(saysSecret(line) ? line.replace(/\s+/g, ' ') : line)) : scrubSecrets(line)
    return { ...l, text, ...(l.file ? { file: l.file === '사진' ? l.file : scrubSecrets(l.file.replace(/\s+/g, ' ')) } : {}) }
  })
}

export function readKakaoTalk(raw: string): KakaoTalk | null {
  const lines: KakaoLine[] = []
  let day = ''
  let partner = ''
  let open = false
  const push = (who: string, time: string, on: string, said: string) => {
    lines.push({ who: who.trim(), time, day: on, text: said.trim() })
    open = true
  }
  for (const rawLine of kakaoLines(raw).replace(/\u200b|\ufeff/g, '').split(/\r?\n/)) {
    const line = rawLine.trim()
    const d = DAY_LINE.exec(line)
    if (d) {
      day = `${d[1]}-${two(Number(d[2]))}-${two(Number(d[3]))}`
      open = false
      continue
    }
    const pc = PC.exec(line)
    const time = pc ? clockOf(pc[2] ?? pc[5], pc[3], pc[4]) : ''
    if (pc && time) {
      push(pc[1], time, day, pc[6])
      continue
    }
    const ph = PHONE.exec(line)
    const at = ph ? clockOf(ph[4] ?? ph[7], ph[5], ph[6]) : ''
    if (ph && at) {
      day = `${ph[1]}-${two(Number(ph[2]))}-${two(Number(ph[3]))}`
      push(ph[8], at, day, ph[9])
      continue
    }
    if (!lines.length) {
      const h = HEAD.exec(line)
      if (h) partner = h[1].trim()
    }
    if (!line || PHONE_NOTE.test(line) || SAVED_AT.test(line)) {
      if (!line) continue
      open = false
      continue
    }
    // 여러 줄로 보낸 말 — 앞사람 말에 잇는다
    if (open && lines.length) lines[lines.length - 1].text = `${lines[lines.length - 1].text}\n${line}`.trim()
  }
  if (!lines.length) return null
  const kept = lines.flatMap((l): KakaoLine[] => {
    if (!l.text || NOT_SAID.test(l.text)) return []
    if (PHOTO.test(l.text)) return [{ ...l, file: '사진' }]
    const f = FILE.exec(l.text)
    return [f ? { ...l, file: f[1].trim() } : l]
  })
  if (!kept.length) return null
  return { lines: cleaned(kept), speakers: [...new Set(kept.map((l) => l.who))], partner }
}

/** 카톡 꼴이 아닌 글(고객이 보낸 말만 복사한 것) — 모두 고객 말로 */
export function plainTalk(raw: string, who = '고객'): KakaoTalk | null {
  const text = String(raw ?? '').trim()
  return text ? { lines: cleaned([{ who, time: '', day: '', text }]), speakers: [who], partner: who } : null
}

/* ------------------------------------------------------------------ */
/* 날 · 사람                                                             */
/* ------------------------------------------------------------------ */

/** 며칠 안의 대화만 읽는다 — 내보낸 글은 몇 년 치일 수 있다 */
export const TALK_DAYS = 14
const TALK_LINES = 300

/**
 * 날짜 없는 줄에 날을 — 마지막 말이 lastDay 이고, 시각이 거꾸로 가면 하루 앞이다(23:50 다음에 09:10).
 * 날짜 줄 앞에 날짜 없이 놓인 말은 언제인지 모른다('' — '내일' 을 세지 않는다).
 */
export function withDays(talk: KakaoTalk, lastDay: string): KakaoTalk {
  if (talk.lines.some((l) => l.day)) return talk
  let day = lastDay
  const out = [...talk.lines]
  for (let i = out.length - 1; i >= 0; i--) {
    const after = out[i + 1]
    if (after?.time && out[i].time && out[i].time > after.time) day = addDays(day, -1)
    out[i] = { ...out[i], day }
  }
  return { ...talk, lines: out, guessed: true }
}

/** 최근 것만 — 마지막 말에서 두 주 · 300마디까지. older = 읽지 않은 앞 말 수 */
export function recentTalk(talk: KakaoTalk): { talk: KakaoTalk; older: number } {
  const last = talk.lines.at(-1)?.day ?? ''
  const from = last ? addDays(last, -TALK_DAYS) : ''
  const lines = talk.lines.filter((l) => !from || !l.day || l.day >= from).slice(-TALK_LINES)
  return { talk: { ...talk, lines }, older: talk.lines.length - lines.length }
}

const TITLES = /(?:대표|사장|이사|부장|차장|과장|대리|실장|팀장|원장|소장|회장|본부장|담당자?|컨설턴트|세무사|노무사)(?:님)?|님|\(주\)|㈜|주식회사/g
const plainName = (s: string): string => s.replace(TITLES, '').replace(/[\s()[\]/_·,.-]/g, '').toLowerCase()
const hasName = (who: string, name: string): boolean => {
  const n = plainName(name)
  return n.length >= 2 && plainName(who).includes(n)
}
type Named = { companyName: string; representativeName?: string; contactName?: string }
const nameOf = (r: Named): string[] => [r.companyName, r.representativeName ?? '', r.contactName ?? ''].filter(Boolean)
const isClient = (who: string, r: Named): boolean => nameOf(r).some((n) => hasName(who, n))

/** 말한 사람 이름 · 내보낸 글 머리로 어느 업체인지 — 회사 이름 · 사람 이름 어느 쪽이든. 둘이 나오면 사람이 고른다(이름 속에 다른 회사 이름이 든 '김한솔' 을 '한솔' 로 정하지 않게) */
export function clientsOfTalk<T extends Named>(talk: KakaoTalk, records: readonly T[], me: string): T[] {
  const whos = [talk.partner, ...talk.speakers].filter((w) => w && !(me && hasName(w, me)))
  return records.filter((r) => whos.some((w) => isClient(w, r)))
}

/**
 * 이 업체라고 바로 정해도 되는가 — 사람 이름 속에 든 짧은 회사 이름('김대한' 속 '대한' · '박하나' 속 '하나')은 다른 사람일 수 있다. 그때는 골라 달라고 묻는다.
 * 회사 이름이 따로 떨어져 적혀 있거나('한솔 김대표') 대표 · 담당자 이름이 맞으면 정해도 된다.
 */
export function sureClient(talk: KakaoTalk, r: Named, me: string): boolean {
  return [talk.partner, ...talk.speakers]
    .filter((w) => w && !(me && hasName(w, me)))
    .some((w) => {
      if ([r.representativeName ?? '', r.contactName ?? ''].some((n) => n && hasName(w, n))) return true
      const co = plainName(r.companyName)
      if (co.length < 2 || !plainName(w).includes(co)) return false
      return co.length >= 4 || plainName(w) === co || w.split(/[\s()[\]/_·,.-]+/).some((t) => plainName(t) === co) || /\(주\)|㈜|주식회사/.test(w)
    })
}

/** 누가 고객 쪽인가 — sure 가 아니면 사람에게 묻는다 */
export function customersOf(talk: KakaoTalk, me: string, record: Named | null): { customers: string[]; sure: boolean } {
  const { speakers, partner } = talk
  const mine = speakers.filter((s) => !!me && hasName(s, me))
  const theirs = speakers.filter((s) => !mine.includes(s) && ((!!partner && s === partner) || (!!record && isClient(s, record))))
  if (speakers.length === 1) return { customers: mine.length ? [] : speakers, sure: mine.length > 0 || theirs.length > 0 || !!partner }
  if (mine.length) {
    const rest = speakers.filter((s) => !mine.includes(s))
    // 셋이 넘는 방 — 세무사 · 직원이 섞였을 수 있다. 아는 고객만 켜 두고 묻는다
    if (rest.length === 1 || theirs.length === rest.length) return { customers: rest, sure: true }
    return { customers: theirs, sure: false }
  }
  if (theirs.length) return { customers: theirs, sure: speakers.length === 2 }
  return { customers: [], sure: false }
}

/** 고객 · 나 · 다른 분(세무사 · 직원) — 다른 분의 말은 적기만 하고 할 일 · 약속 · 서류로 읽지 않는다 */
export type Side = '고객' | '나' | '다른 분'
/** 고객이 아닌 사람 가운데 나 — 내 이름과 맞거나 한 사람뿐이면. 모르면 빈 목록(사람에게 묻는다) */
export function meOf(talk: KakaoTalk, customers: readonly string[], me: string): string[] {
  const rest = talk.speakers.filter((s) => !customers.includes(s))
  const named = rest.filter((s) => !!me && hasName(s, me))
  return named.length ? named : rest.length === 1 ? rest : []
}
export const sideOf = (who: string, customers: readonly string[], mine?: readonly string[]): Side => (customers.includes(who) ? '고객' : !mine || mine.includes(who) ? '나' : '다른 분')

/* ------------------------------------------------------------------ */
/* 읽기                                                                 */
/* ------------------------------------------------------------------ */

export interface KakaoRead {
  /** 고객이 한 말(업체 사정 · 숫자를 읽을 글) */
  heard: string
  /** 받을 서류 — 고객이 주겠다고 한 것 · 내가 부탁한 것 */
  docs: PromisedDoc[]
  /** 다음 약속 — 정해진 것만 */
  next: TalkNext | null
  /** 만날 날 이야기가 있었는데 또렷하지 않아 비워 뒀다 — 창이 '날을 골라 주세요' 라고 알린다 */
  unsettled: boolean
  /** 비워 둔 까닭이 된 그 약속 — [날짜 정하기] 를 누르면 여기서 고친다(저절로 적지 않는다) */
  maybe: TalkNext | null
  /** 내가 하기로 한 것 */
  mine: { text: string; date: string }[]
  /** 고객의 마지막 물음 · 부탁에 아직 답하지 않았다 */
  unanswered: string
  /** 고객이 카톡으로 보낸 파일(서류함에는 없다) */
  files: string[]
  /** 마지막 말을 한 날 */
  day: string
}

const SENTENCE = /[^.!?~\n]+[.!?~]*/g
/** '2~3시 · 1/5~1/7 · 월요일~수요일' — 사이를 말한 것이라 한 때로 정하지 않는다 */
const RANGE = /(\d\s*(?:일|시|분|월)?|요일)\s*~\s*(?=\d|[월화수목금토일]요일|오전|오후)/g
const sentences = (t: string): string[] => (t.replace(RANGE, '$1∼').match(SENTENCE) ?? []).map((s) => s.trim()).filter(Boolean)

/* ---- 약속 — 정해졌다고 볼 수 있는 말만 받고, 그 뒤 날 이야기가 '그대로' 가 아니면 비워 둔다 ---- */

/** 그러자는 말머리 — 낱말이 거기서 끝나야 한다('네이버로 · 예정된 회의가') */
const YES_HEAD =
  /^(?:(?:네+에*|넵+|넹+|예+|옙+|응+)(?=[^가-힣]|$|알겠|좋|괜찮|가능|그렇게|감사)|(?:감사합니다|고맙습니다|안녕하세요|확인했습니다|확인했어요|ㅇㅇ|ㅇㅋ|오케이|ok|좋(?:아요|습니다|네요|아용|습니당|지요|죠|겠어요|겠네요)|알겠(?:습니다|어요|습니당)|그럼요|그래요|그러시죠|그렇게\s*(?:하|해)[가-힣]*|(?:가능|괜찮)(?:합니다|해요|습니다|아요|아용)|맞(?:습니다|아요)|[ㅎㅋ]+|\^\^)(?![가-힣]))/i
const YES_WORD = /^(?:네|넵|넹|예|옙|응|ㅇㅇ|ㅇㅋ|오케이|ok|좋|알겠|그럼|그래|그러|그렇게|가능|괜찮|맞)/i
const YES_FIRM = /^(?:ㅇㅋ|오케이|ok|좋|알겠|그럼|그래|그러|그렇게|가능|괜찮|맞)/i
/** 그러자고 한 것처럼 시작해도 아직 정한 것이 아닌 말('네 근데 제가 확인하고 말씀드릴게요' · '넵 확인해볼게요' · '알겠습니다 남편이랑 상의해볼게요') */
const WAVER = /근데|그런데|다만|잠시|잠깐|여쭤|여쭈|물어|상의|의논|고민|생각해|글쎄|모르|아마|그렇네|확인해\s*(?:볼|보)|확인\s*(?:하고|해\s*보고|후)|보고\s*(?:연락|말씀)|봐야|(?:연락|말씀|전화|회신)\s*(?:을\s*)?드(?:릴|리겠)|(?:시|날|요일|시간|일정)[^.!?]*\?/
const WAIT_FOR_ME = /잠시|잠깐|여쭤|여쭈|물어\s*보|상의|의논|고민|생각해|글쎄|모르겠|확인해\s*(?:볼|보고)|확인\s*(?:하고|후)/
/** 못 만난다 · 다른 때로 — 날을 다시 말하지 않아도 */
const OFF_ALONE = /취소|미루|미뤄|연기|늦춰|늦출|늦추|당겨|당길|앞당|못\s*(?:가|갈|뵐|뵙|봬|오|나갈|나가)|안\s*(?:오셔|오시|가셔)|급한\s*일|외근|출장(?!비)|바빠|바쁘/
/** 다른 사람이 바쁜 이야기('요즘 직원들이 바빠서')는 만날 약속과 상관없다 */
const THEY_BUSY = /(?:직원|현장|회사|가게|매장|공장|세무사|거래처)[^.]*바(?:빠|쁘|쁜)/
const NO = /어렵|어려|힘들|안\s*(?:될|돼|되|됩|맞|오|가)|못\s|못\s*(?:갈|가|뵐|할|봐|나|오)|불가|곤란|취소|미뤄|미루|연기|변경|바꿔|바꿀|바꾸|바뀌|다른\s*(?:날|시간|때|요일)|다음에|말고|아니[라고면]|선약|휴무|쉬는|쉽니다|쉬어|예약이|병원|겹|생겨|생겼|생길|늦|당겨|당길|앞당|외근|출장(?!비)|세미나|바빠|바쁘|부산|멀어|있어서|있어요|있는데|있습니다|그렇네|애매|빠듯/
/** 서류 · 돈 · 내가 해 드릴 일의 날짜('정관은 내일 보내드릴게요') — 만날 날 이야기가 아니다 */
const NOT_MEET = /보내|전달|올려|발송|자료|서류|입금|이체|결제|까지|신고|접수|발급/
/** 묻는 말끝을 떼면 약속 글이 된다 — '화요일 2시 방문 괜찮으세요?' → '화요일 2시 방문' */
const ASK_END = /\s*(?:(?:하는\s*(?:게|건|것은?)|드리는\s*(?:게|건)|드려도|해도|가도|뵈어도|봬도|시간|일정)?\s*(?:은|는|이|가|도|로|으로)?\s*(?:괜찮으(?:세요|신가요|실까요)|괜찮을까요|어떠(?:세요|신가요|실까요)|어떨까요|가능하(?:세요|신가요|실까요)|가능할까요|되(?:세요|시나요|실까요|나요)|될까요|좋으(?:세요|실까요)|좋을까요|편하(?:세요|신가요)|할까요|드릴까요|뵐까요|볼까요|갈까요))\s*\??\s*$/
/** 오라고 한 말 · 올 수 있냐는 말 — 상대가 그러겠다고 해야 정해진다 */
const INVITE = /\s*(?:저희\s*|우리\s*|제\s*)?(?:사무실|회사|공장|매장|본사|여기|이쪽|이리)?\s*(?:으?로|에)?\s*(?:한\s*번\s*)?(?:오실\s*수\s*있|와\s*주실\s*수\s*있|방문해\s*주실\s*수\s*있|뵐\s*수\s*있|만날\s*수\s*있|방문\s*(?:가능하|해\s*주세요)|와\s*주세요|오세요|오십시오|오시면\s*(?:돼|됩|좋)|들러\s*주세요)[^.]*$/
const MEETY = /만나|미팅|방문|통화|전화|뵙|봬|뵐|뵈|상담|회의|찾아/
const COMING = /오시|오세|오셔|오십|와\s*주|갈\s*(?:게|께)|가겠|가게\s*(?:됐|되)|(?<![가-힣])봐요/
/** 우리 약속이 아니라 기관 · 은행에서 나오는 날 */
const THIRD = /(?:기관|공단|은행|진흥원|심사\S{0,2}|세무서|노동청|노동부|기보|신보|중진공|소진공|평가\S{0,2}|조사관|감리)\s*(?:에서|이|가|께서|님이|님께서|분이|직원\S*)?\s[^.]*(?:나옵|나온|나오|오신|오십|온다|온대|옵니다|방문하|방문\s*나)/

const CLOCK_WORDS: Record<string, number> = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12 }
const CLOCK_TAIL = String.raw`\s*시(?!\s*간)(?=$|[\s.,?!~∼]|[에반쯤까로는은도이가부요면정로])\s*(반|(\d{1,2})\s*분)?`
const NUM_CLOCK = new RegExp(String.raw`(?<!\d)(\d{1,2})${CLOCK_TAIL}`, 'g')
const WORD_CLOCK = new RegExp(String.raw`(?<![가-힣])(열한|열두|다섯|여섯|일곱|여덟|아홉|열|한|두|세|네)${CLOCK_TAIL}`, 'g')
/** 말 속의 시각 — 오전 · 오후를 접은 분('2시 반' 과 '14:30' 은 같다) */
function clocksIn(s: string): number[] {
  const at = (h: number, half: string | undefined, m: string | undefined) => (h % 12) * 60 + (half?.trim() === '반' ? 30 : Number(m ?? 0))
  return [
    ...[...s.matchAll(NUM_CLOCK)].map((m) => at(Number(m[1]), m[2], m[3])),
    ...[...s.matchAll(/(?<![\d:])(\d{1,2}):(\d{2})(?!\d)/g)].map((m) => at(Number(m[1]), undefined, m[2])),
    ...[...s.matchAll(WORD_CLOCK)].map((m) => at(CLOCK_WORDS[m[1]], m[2], m[3])),
  ]
}
/** 만날 날을 말한 줄('화요일 2시에 방문 …') */
const DAY_TALK = /[월화수목금토일](?:요일|욜)|내일|모레|글피|주말|\d\s*일(?!\s*(?:치|분|간|정도))|\d\s*\/\s*\d|(?:다음|이번|그)\s*(?:다음\s*)?주(?!주|소|식|차|문)/
const WHEN_TALK = new RegExp(`${DAY_TALK.source}|오늘|다음\\s*달|오전|오후|그날|그때|그\\s*시간|날짜|일정|약속|(?<![가-힣])시간(?!\\s*당)|맞(?:으시|으세|죠|지|나)`)
/** '그대로' 로 읽히는 말 — 그때 뵙겠다 · 기다리겠다 · 좋다 · 고맙다 */
const STILL = /뵙|뵐|봬|뵈|뵀|만나|오세요|오시면|오십시오|와\s*주세요|기다리|감사|고맙|좋(?:아요|습니다|네요|지요|죠|아용)|괜찮(?:습니다|아요|네요)|가능(?:합니다|해요)|알겠|그렇게|부탁|찾아|방문|갈\s*(?:게|께)|가겠|드리겠|드릴\s*(?:게|께)|챙겨|준비|보여|조심|맞(?:습니다|아요|네요|죠|으시|으세)|비워\s*(?:두|놓|뒀)|적어\s*(?:두|놓|뒀)/
/** 약속을 흔들지 않는 물음 — 주차 · 주소 · 준비할 것 */
const LOGISTICS = /주차|주소|건물|몇\s*층|어디|몇\s*분|준비|필요|챙겨|가져/
const CALL_AGAIN = /(?:연락|말씀|전화|회신)\s*(?:을\s*)?드(?:릴|리)/
const PAST_TALK = /작년|재작년|저번|어제|그저께|지난\s*(?:주|달|번|해|\d)|하신\s*건|하셨던|했던/
/** 말하는 때를 가리키는 오전 · 오후 — 안 적었으면 일하는 시간으로(1 ~ 6시는 오후) */
const isPm = (time: string): boolean => (/오전|아침/.test(time) ? false : /오후|저녁|점심|밤/.test(time) ? true : ((h) => h >= 12 || h < 7)(Number(/(\d{1,2})\s*시/.exec(time)?.[1] ?? 12)))

/** 정한 약속(hit) 뒤에 나온 말 — 상관없는 말 / 그대로라는 말 / 흔드는 말. 모르면 흔드는 말로 본다(틀린 약속을 적느니 사람이 적는다) */
function about(s: string, day: string, hit: TalkNext, byCustomer: boolean): 'none' | 'same' | 'off' {
  const clocks = clocksIn(s)
  const when = WHEN_TALK.test(s) || clocks.length > 0 || MEETY.test(s) || COMING.test(s)
  if (!when) return (OFF_ALONE.test(s) && !THEY_BUSY.test(s)) || (byCustomer && CALL_AGAIN.test(s) && /다시|제가|저희가|보고|확인/.test(s)) ? 'off' : 'none'
  if (PAST_TALK.test(s) && !MEETY.test(s) && !COMING.test(s) && !clocks.length && !/[월화수목금토일](?:요일|욜)/.test(s) && !NO.test(s)) return 'none'
  const logi = LOGISTICS.test(s)
  if (NO.test(s) && !(logi && !/못|안\s|말고|어렵|취소|바꾸|바꿔|늦/.test(s))) return 'off'
  // 다른 날 · 다른 때
  const { time } = splitNextTime(hit.text)
  const [own] = clocksIn(time)
  const week = '일월화수목금토'[new Date(`${hit.date}T00:00:00Z`).getUTCDay()]
  if (/그\s*다음\s*주|∼/.test(s)) return 'off'
  if (NOT_MEET.test(s) && !MEETY.test(s) && !COMING.test(s) && !/그날|그때/.test(s)) return 'none'
  if ([...s.matchAll(/([월화수목금토일])(?:요일|욜)/g)].some((m) => m[1] !== week)) return 'off'
  if (/주말/.test(s) && !/[토일]/.test(week)) return 'off'
  if (clocks.some((c) => own === undefined || c !== own)) return 'off'
  if (own !== undefined && ((/오전|아침/.test(s) && isPm(time)) || (/오후|저녁/.test(s) && !isPm(time)))) return 'off'
  if (/내일|모레|글피|\d\s*일(?!\s*(?:치|분|간|정도))|\d\s*\/\s*\d/.test(s)) {
    const date = dateOfTalk(s, day)
    if (date && date !== hit.date) return 'off'
  } else if (/(?:다음|이번)\s*주(?!주|말|소|식|차|문)/.test(s) && !/[월화수목금토일](?:요일|욜)/.test(s)) {
    const back = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
    const from = addDays(day, -back + (/다음\s*주/.test(s) ? 7 : 0))
    if (hit.date < from || hit.date > addDays(from, 6)) return 'off'
  }
  if (byCustomer && CALL_AGAIN.test(s)) return 'off'
  if (/\?\s*$/.test(s)) return (logi && !/몇\s*시|날짜|일정|가능|괜찮|어때|어떠/.test(s)) || /맞(?:으시|으세|죠|지|나)/.test(s) ? 'same' : 'off'
  return STILL.test(s) ? 'same' : 'off'
}

/** 상대의 답이 그러자는 말인가 — 말머리('네')를 떼고 남은 말까지 본다. '네 제가 그날은 병원이라 · 넵 확인해볼게요' 는 아니다 */
function agreed(reply: string, day: string, hit: TalkNext, byCustomer: boolean): boolean {
  let rest = reply.trim()
  let yes = false
  let firm = false
  for (;;) {
    const m = YES_HEAD.exec(rest)
    if (!m) break
    yes = yes || YES_WORD.test(m[0])
    firm = firm || YES_FIRM.test(m[0])
    rest = rest.slice(m[0].length).replace(/^[\s,.!~ㅎㅋ^ㅠㅜ]+/, '')
  }
  if (/^[?]/.test(rest)) return false
  let same = false
  for (const s of sentences(rest)) {
    const said = about(s, day, hit, byCustomer)
    if (said === 'off') return false
    if (said === 'same') same = true
    else if (WAVER.test(s) || (!firm && !STILL.test(s))) return false
  }
  return yes || same
}

/** '미팅은 언제가 편하세요?' 처럼 때를 물은 말 */
const WHEN_ASK = /언제|몇\s*시|어느\s*(?:날|요일|시간)|편하(?:신|세요|실)|가능하신|시간\s*(?:괜찮|되)/
/** 날과 때만 적은 답 — '금요일 오후 4시요' */
const BARE_WHEN = /^(?:네+|넵|예|음+|저는|저희는|그럼)?[\s,]*((?:[월화수목금토일](?:요일|욜)|내일|모레|(?:다음|이번)\s*주|\d{1,2}\s*월|\d{1,2}\s*일|\d{1,2}\s*\/\s*\d{1,2}|오전|오후|\d{1,2}\s*시|반|\d{1,2}\s*분|\d{1,2}:\d{2}|에|쯤|\s)+)(?:이요|요|이에요|예요|로|정도|좋(?:아요|습니다|겠어요|겠습니다)|괜찮(?:아요|습니다)|가능(?:해요|합니다)|편(?:해요|합니다)|부탁\S*|어떠세요|어떨까요|오세요|\s)*[.!?~]*$/

function apptOf(lines: readonly KakaoLine[], side: (w: string) => Side, today: string, fresh: readonly boolean[]): { next: TalkNext | null; unsettled: boolean; maybe: TalkNext | null } {
  /** 서류 · 자료 날짜('금요일까지 보내드릴게요')는 만날 날이 아니다 */
  const unsettled = lines.some((l, i) => fresh[i] && !l.file && side(l.who) !== '다른 분' && sentences(l.text).some((s) => MEETY.test(s) && DAY_TALK.test(s) && !/까지/.test(s)))
  const other = (i: number, n: number) => side(lines[n].who) !== side(lines[i].who) && side(lines[n].who) !== '다른 분' && !lines[n].file
  /** by = 정해진 줄 — 말한 줄이거나, 물었으면 그러자고 한 답 */
  let got: { at: number; by: number; next: TalkNext } | null = null
  /** 답이 없거나 또렷하지 않아 정하지 못한 마지막 때 — [날짜 정하기] 에 미리 적어 준다 */
  let asked: TalkNext | null = null
  lines.forEach((l, i) => {
    if (!l.day || l.file || side(l.who) === '다른 분') return
    for (const s of sentences(l.text)) {
      if (/∼/.test(s) || THIRD.test(s)) continue
      const invite = INVITE.test(s) && DAY_TALK.test(s) && !NO.test(s)
      const asks = invite || /\?\s*$/.test(s) || ASK_END.test(s)
      let cand: TalkNext | null = null
      let bare = false
      if (invite) cand = talkNext(`${s.replace(INVITE, '')} 방문 하기로`, l.day)
      else if (asks) {
        const cut = s.replace(ASK_END, '').replace(/\?\s*$/, '').trim()
        if (MEETY.test(cut)) cand = talkNext(/방문|미팅|통화|전화|상담|회의/.test(cut.slice(-6)) ? `${cut} 하기로` : cut, l.day)
      }
      if (!cand && !MEETY.test(s)) {
        // '언제가 편하세요?' → '금요일 오후 4시요' → 물은 쪽이 받아야 정해진다
        const q = lines.slice(Math.max(0, i - 3), i).filter((_, n) => other(i, Math.max(0, i - 3) + n)).at(-1)?.text ?? ''
        const when = WHEN_ASK.test(q) && (MEETY.test(q) || /편하|시간|뵈|봬/.test(q)) && !NOT_MEET.test(q) ? BARE_WHEN.exec(s)?.[1]?.trim() : ''
        if (when && DAY_TALK.test(when) && clocksIn(when).length === 1) {
          cand = talkNext(`${when} ${/방문|찾아/.test(q) ? '방문' : /통화|전화/.test(q) ? '통화' : '미팅'} 하기로`, l.day)
          bare = !!cand
        }
      }
      let next: TalkNext | null = null
      let by = i
      if (asks || bare) {
        if (!cand || cand.date < today) continue
        asked = cand
        // 상대가 그러자고 한 첫 답 — 거절 · 머뭇거림 · 다른 날을 말했으면 정해진 것이 아니다
        const r = lines.findIndex((_, n) => n > i && other(i, n))
        if (r >= 0 && agreed(lines[r].text.replace(/\s+/g, ' '), lines[r].day || l.day, cand, side(lines[r].who) === '고객')) {
          next = cand
          by = r
        }
      } else next = NO.test(s) && !MEETY.test(s) ? null : talkNext(s, l.day)
      // 날을 이미 정했는데 '다음 주에 뵙겠습니다' 는 새 약속이 아니다
      if (next && next.date >= today && !(got && /날짜\s*잡기/.test(next.text))) got = { at: i, by, next }
    }
  })
  const hit = got as { at: number; by: number; next: TalkNext } | null
  if (!hit) return { next: null, unsettled: unsettled || (asked !== null && fresh.some(Boolean)), maybe: asked as TalkNext | null }
  // 정한 뒤에 바꾸자는 말 · 못 만난다는 말 · 다른 날 이야기가 있으면 비워 둔다 — 틀린 약속을 적느니 사람이 적는다
  const answer = hit.by === hit.at ? lines.findIndex((_, n) => n > hit.at && other(hit.at, n)) : -1
  const shaken =
    (answer >= 0 && WAIT_FOR_ME.test(lines[answer].text)) ||
    lines.some((l, n) => n > hit.at && n !== hit.by && !l.file && side(l.who) !== '다른 분' && sentences(l.text.replace(/\n/g, '. ')).some((s) => about(s, l.day || hit.next.date, hit.next, side(l.who) === '고객') === 'off'))
  if (shaken) return { next: null, unsettled: true, maybe: hit.next }
  // 이미 적어 둔 대화에서 정한 약속이면 새로 적을 것이 아니다 — 그 뒤에 인사 한마디가 늘었다고 다시 묻지 않는다
  return fresh[hit.at] || fresh[hit.by] ? { next: hit.next, unsettled: false, maybe: null } : { next: null, unsettled: false, maybe: null }
}

/** 고객 말 → 약속 읽기가 아는 꼴로('내일 보내드릴게요' → '내일 보내 주시기로') */
const asHeard = (s: string): string =>
  s
    .replace(/(?<![가-힣])(?:제가|저희가|우리가|저희|내가)(?=\s)/g, ' ')
    .replace(/(보내|전달해|올려|챙겨|준비해|정리해|떼어?|뽑아|찾아|가져다|넘겨|전해|공유해)\s*(?:놓고\s*)?(?:드릴\s*(?:게|께)요?|드리겠습니다|드리겠어요|드리죠|드릴\s*(?:거|예정)\S*|드리도록\s*하겠습니다)/g, '$1 주시기로')
    .replace(/(?:보낼|보내\s*놓을)\s*(?:게|께)요?|보내겠습니다|보내\s*놓겠습니다/g, '보내 주시기로')
    .replace(/(?<=[가-힣)]\s)(?:드릴\s*(?:게|께)요?|드리겠습니다)/g, '주시기로')
const GIVING = /주시기로/

const ASKED = /받을\s*수\s*있|받아\s*볼\s*수|부탁|보내\s*(?:주|줘)|전달\s*(?:해\s*)?주|주시면|주세요|주실\s*수|준비해\s*주|챙겨\s*주|필요(?:합니다|해요|하|한)/
const NOT_ASKED = /보내\s*드|드렸|드리겠|드릴\s*(?:게|께)|받았|잘\s*받|감사(?!하겠|드리겠|합니다\s*[.!~]*$)/
/** 내가 보낸 것을 봐 달라 · 보고 연락 달라 — 서류를 부탁한 말이 아니다 */
const TO_READ = /보시고|보신|봤|보고\s*(?:연락|말씀|회신)|검토|수정본|초안|회신/
/** 풀이말 없이 이름만 적은 줄('- 사업자등록증 · 재무제표 3년치') */
const LISTED = /(?:습니다|니다|세요|(?<!이)[아어해려네군겠]요|게요|까요|나요|시고|봤|했)/
/** 내 말에서 부탁한 서류 — 부탁한 문장에 든 것 + 같은 말에 이름만 줄줄이 적은 것 */
function askedIn(text: string): string[] {
  const all = docClauses(text)
  if (!all.some((s) => ASKED.test(s) && !NOT_ASKED.test(s) && !TO_READ.test(s))) return []
  return [...new Set(all.filter((s) => !TO_READ.test(s) && !NOT_ASKED.test(s) && (ASKED.test(s) || !LISTED.test(s))).flatMap((s) => docNamesIn(s)))]
}
/** 받았다는 내 말('잘 받았습니다 · 확인했습니다') */
const GOT = /받았|받아\s*(?:보|봤)|확인\s*(?:했|됐|되었)|(?:잘|다)\s*왔|도착|들어왔/
/** 이미 보냈다 · 드렸다는 말('말씀드렸듯이 · 부탁드렸던' 은 아니다) */
const SENT_ALREADY = /보냈|보낸\s*(?:거|것|건)|보내\s*(?:드렸|놨|놓았|놓은|뒀|두었)|(?<!(?:말씀|연락|부탁|전화|문의|안내|설명)\s?)드(?:렸|린\s*(?:거|것|건))|송부|전송\s*(?:했|완료|하였|됐)|발송\s*(?:했|완료)|제출\s*(?:했|완료)|(?:팩스|메일|카톡|우편)\S*\s*(?:넣었|넣어\s*(?:놨|드렸))|올렸|올려\s*(?:놨|드렸)|첨부/
/** 가진 것을 물은 말 — 주겠다고 하면 그때 받을 서류가 된다 */
const HAVE_ASK = /있(?:으신가요|으세요|나요|으실까요|으신지요)\s*\??\s*$/
/** '재무제표는 받았고 주주명부만 부탁드려요' — 받은 것과 부탁한 것을 가른다 */
const docClauses = (t: string): string[] => sentences(t).flatMap((s) => s.split(/(?<=(?:받았|확인했|도착했|들어왔|왔|보냈|드렸)(?:고요?|는데요?|으니까?|으며|습니다|어요|지만))[,\s]+/)).filter(Boolean)

const WHEN_CUT = /(?:오늘|내일|모레|글피|금일|명일|(?:다다음|다음|이번)\s*주(?:\s*[월화수목금토일]요일)?|[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*\/\s*\d{1,2}|(?<!\d)\d{1,2}일|오전|오후|저녁|아침|점심|(?<![가-힣])중|(?<![가-힣])안|\d{1,2}\s*시(?:\s*\d{1,2}\s*분|\s*반)?)(?:까지|에|으로|중으로|중에|안에|쯤)?(?=\s|$)/g
/** '네 세무사님께 받아서 내일 보내 주시기로' 처럼 무엇인지 따로 말하지 않은 말인가 — 다른 물건을 말했으면('인감도장도 …') 앞에 부탁한 서류 이야기가 아니다 */
const SAME_THING =
  /주시기로|보내|전달해|올려|챙겨서?|준비(?:해서|해|되는)?|정리해서?|떼어?서?|뽑아서?|찾아서?|받아서?|발급(?:받아서|해서)?|스캔(?:해서)?|찍어서|확인해서|요청(?:하신|주신)|말씀(?:하신|주신)|부탁(?:하신|주신)|(?:한꺼|한)번에|되는\s*대로|오전|오후|저녁|아침|점심|퇴근|출근|시간|세무사(?:님|사무실)?|회계사(?:님|사무실)?|담당자|직원|경리|대표님|이사님|이메일|메일|카톡|팩스|서류들?|자료들?|파일|사본|그거|이거|그건|바로|빨리|얼른|곧|모두|전부|같이|그럼|그러면|일단|우선|둘\s*다|한테|에게|까지|정도|네+|넵|예|알겠습니다|\d+|[다것거중안전후시분쯤께꼭]/g
const sameThing = (heard: string): boolean => !/[가-힣]{2,}/.test(heard.replace(WHEN_CUT, ' ').replace(SAME_THING, ' ').replace(/(?<=^|\s)(?:으로|로|에|은|는|을|를|이|가|도|요|님|서)(?=\s|$)/g, ' '))

function docsOf(lines: readonly KakaoLine[], side: (w: string) => Side, fresh: readonly boolean[]): PromisedDoc[] {
  const out = new Map<string, PromisedDoc>()
  /** 내가 마지막으로 부탁한 서류 · 어느 줄에서 */
  let asked: { at: number; names: string[] } | null = null
  /** 무엇인지 모르지만 보냈다 · 받았다 — 기다리던 서류를 끈 채 묻는다('맞으면 켜 주세요') */
  const blur = () => {
    for (const [name, d] of out) out.set(name, { ...d, sure: false })
  }
  lines.forEach((l, i) => {
    if (side(l.who) === '다른 분') return
    if (l.file) {
      if (side(l.who) !== '고객') return
      const names = l.file === '사진' ? [] : docNamesIn(l.file.replace(/[_\-.]+/g, ' '))
      for (const name of names) out.delete(name)
      if (!names.length) blur()
      return
    }
    if (side(l.who) === '나') {
      if (GOT.test(l.text)) {
        const got = docClauses(l.text).filter((s) => GOT.test(s)).flatMap((s) => docNamesIn(s))
        for (const name of got) out.delete(name)
        if (!got.length) blur()
      }
      const names = askedIn(l.text)
      if (!names.length) {
        const have = sentences(l.text).filter((s) => HAVE_ASK.test(s)).flatMap((s) => docNamesIn(s))
        if (have.length) asked = { at: i, names: have }
        return
      }
      asked = { at: i, names }
      if (fresh[i]) for (const name of names) if (!out.has(name)) out.set(name, { name, due: '', sure: true, asked: true })
      return
    }
    // 이미 보냈다는 서류는 받을 것이 아니다
    if (SENT_ALREADY.test(l.text)) {
      const sent = docClauses(l.text).filter((s) => SENT_ALREADY.test(s)).flatMap((s) => docNamesIn(s))
      const last = asked as { at: number; names: string[] } | null
      for (const name of sent) out.delete(name)
      if (!sent.length && last && /둘\s*다|모두|전부|(?<![가-힣])다\s/.test(l.text)) for (const name of last.names) out.delete(name)
      else if (!sent.length) blur()
    }
    for (const s of sentences(l.text)) {
      const heard = asHeard(s)
      if (!GIVING.test(heard) || /\?\s*$/.test(s)) continue
      const said = readPromised(heard, l.day)
      if (said.length) {
        if (fresh[i]) for (const d of said) out.set(d.name, d)
        continue
      }
      // '네 내일 보내드릴게요' — 바로 앞에 부탁한 서류(열 마디 안)
      const a = asked as { at: number; names: string[] } | null
      if (!a || i - a.at > 10 || docNamesIn(s).length || s.length > 40 || !fresh[i] || !sameThing(heard)) continue
      for (const name of a.names) {
        const [d] = readPromised(`${name} ${heard.replace(/^(?:네|넵|예|알겠습니다)[,.\s]*/, '')}`, l.day)
        out.set(name, d ? { ...d, name, sure: true } : { name, due: '', sure: true })
      }
    }
  })
  return [...out.values()].slice(0, 10)
}

const DOING = /(보내|전달|작성|준비|확인|알아|검토|계산|정리|만들|연락|전화|뽑|신청|접수|문의|견적)/
/** 고객이 언제 주느냐고 물은 것 — '제안서 언제 주시나요?' → '제안서' */
const WHEN_GIVE = /([가-힣A-Za-z0-9]{2,12}?)\s*(?:은|는|이|가|도)?\s*(?:혹시\s*)?언제(?:쯤|까지)?\s*(?:까지\s*)?(?:주|보내|받|나오)/
const GIVE_ONLY = /^(?:네+|넵|예)?[\s,]*(?:[^,]{0,16}?(?:까지|에|중으로|안으로|안에)\s*)?(?:드리겠습니다|드릴\s*(?:게|께)요)[.!~\s]*$/
const WILL = /(드리겠|드릴\s*(?:게|께)|하겠습니다|할\s*(?:게|께)요|보겠습니다|볼\s*(?:게|께)요|드리도록|놓겠습니다|놓을\s*(?:게|께)요|두겠습니다)/
/** 인사 · 대꾸 · 만나는 약속(다음 약속이 받는다) */
const MANNERS = /부탁\s*드리|감사|기다리|인사\s*드리|알겠습니다|참고하|유의|찾아\s*뵙|방문\s*드리|뵙겠|뵐\s*(?:게|께)|죄송|말씀\s*드리(?:겠|면)|조심|축하/
/** 고객이 부탁한 것 — '계약서 사본 하나 보내주세요' → '계약서 사본 하나' */
const WANTS = /([가-힣A-Za-z0-9 ]{2,24}?)\s*(?:을|를|은|는|도)?\s*(?:좀\s*)?(?:보내|전달해|알려|확인해|준비해|뽑아|검토해)\s*(?:주|줘|줄)/
/** 내 말 '견적서 내일까지 보내드리겠습니다' → '견적서 보내기' */
function dutyText(s: string): string {
  const t = s
    .replace(/[.!~?]+$/g, '')
    .replace(/^(?:네+|넵|예|그럼|그러면|일단|우선|저도|제가|저희가|저희|대표님|사장님|알겠습니다)[,\s]+/g, '')
    .replace(/^(?:네+|넵|예|그럼|그러면|일단|우선|저도|제가|저희가|저희|대표님|사장님)[,\s]+/g, '')
    .replace(WHEN_CUT, ' ')
    .replace(/(?<![가-힣])(?:바로|곧|얼른|빨리|이따|지금|금방|먼저|다시\s*한\s*번|한번|한\s*번)(?=\s)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const end = t
    .replace(/(보내)\s*(?:드리|드릴|놓).*$/, '보내기')
    .replace(/(전달|연락|전화|확인|검토|작성|준비|정리|문의|신청|접수|계산)\s*(?:을|를)?\s*(?:해\s*)?(?:서\s*)?(?:드리|드릴|하겠|할|해\s*보|보겠|볼|해\s*두|해\s*놓).*$/, '$1하기')
    .replace(/(알아)\s*(?:봐|보).*$/, '알아보기')
    .replace(/(만들|뽑)(?:어|아)\s*(?:드리|드릴|보내|놓|두).*$/, '$1기')
    .replace(/\s*(?:알려|말씀)\s*(?:드리|드릴).*$/, ' 알려 드리기')
  // '견적서도 보내기' → '견적서 보내기'('한도 · 정도' 는 그대로)
  return /기$/.test(end) ? end.replace(/([서표부증장본료안획])도(?=\s)/g, '$1').replace(/(?<=[가-힣]{2})(?:은|는|을|를)(?=\s+\S+기$)/, '').trim() : ''
}

function dutiesOf(lines: readonly KakaoLine[], side: (w: string) => Side, today: string, fresh: readonly boolean[]): { text: string; date: string }[] {
  const out: { text: string; date: string }[] = []
  lines.forEach((l, i) => {
    if (side(l.who) !== '나' || l.file || !fresh[i]) return
    for (const s of sentences(l.text)) {
      const give = GIVE_ONLY.test(s) ? lines.slice(Math.max(0, i - 3), i).filter((x) => side(x.who) === '고객' && !x.file).flatMap((x) => sentences(x.text)).map((x) => WHEN_GIVE.exec(x)?.[1] ?? '').filter(Boolean).at(-1) : ''
      if (!give && (!WILL.test(s) || !DOING.test(s) || MANNERS.test(s) || /\?\s*$/.test(s))) continue
      let text = give ? `${give.replace(/(?:은|는|이|가)$/, '')} 보내기` : dutyText(s)
      if (/^(?:\S{2,4}기|\S{2,3}하기)$/.test(text)) {
        const want = lines.slice(Math.max(0, i - 4), i).filter((x) => side(x.who) === '고객' && !x.file).flatMap((x) => sentences(x.text)).map((x) => WANTS.exec(x)?.[1]?.trim() ?? '').filter(Boolean).at(-1)
        if (want) text = `${want.replace(/^(?:네|그럼|그리고|혹시|저희|제|대표님|그런데|근데)[,\s]+/, '')} ${text}`
      }
      // 무엇을 할지 없는 말('확인하겠습니다 · 보내드릴게요')은 앞말 없이는 할 일이 되지 않는다
      if (text.replace(/\s/g, '').length < 5 || text.length > 40) continue
      // 그 뒤에 보냈으면 한 일이다
      const after = lines.slice(i + 1).filter((x) => side(x.who) === '나')
      if (/보내|전달|만들|뽑|작성/.test(text) && after.some((x) => (x.file && x.file !== '사진') || SENT_ALREADY.test(x.text))) continue
      const said = l.day ? dateOfTalk(s, l.day) : ''
      const date = said && said >= today ? said : today
      if (!out.some((x) => x.text === text)) out.push({ text, date })
    }
  })
  return out.slice(0, 5)
}

const WAITS = /\?|(?:나요|까요|가요|은지요|는지요|을지요|주세요|부탁(?:드려요|드립니다|해요)|알려\s*주)[.!~\s]*$/

/** customers = 고객 쪽 사람 이름 · fresh[i] = 아직 적어 두지 않은 말인가(비우면 모두 새 말) · mine = 나(비우면 고객 아닌 사람 모두) */
export function readTalk(talk: KakaoTalk, customers: readonly string[], today: string, fresh: readonly boolean[] = talk.lines.map(() => true), mine?: readonly string[]): KakaoRead {
  const isCustomer = (w: string) => customers.includes(w)
  const side = (w: string) => sideOf(w, customers, mine)
  const { lines } = talk
  const theirs = lines.filter((l, i) => fresh[i] && isCustomer(l.who))
  const lastMine = lines.findLastIndex((l) => !isCustomer(l.who))
  const appt = apptOf(lines, side, today, fresh)
  const tail = lines.filter((l, i) => i > lastMine && fresh[i] && isCustomer(l.who) && !l.file && WAITS.test(l.text.trim()))
  return {
    heard: theirs.filter((l) => !l.file).map((l) => l.text).join('\n').slice(0, 4000),
    docs: docsOf(lines, side, fresh),
    next: appt.next,
    unsettled: appt.unsettled,
    maybe: appt.maybe,
    mine: dutiesOf(lines, side, today, fresh),
    // 말한 사람이 나뿐이거나 카톡 꼴이 아닌 글이면 답을 했는지 모른다
    unanswered: lastMine >= 0 && tail.length ? tail.map((l) => l.text.replace(/\s+/g, ' ').trim()).join(' ').slice(0, 80) : '',
    files: theirs.flatMap((l) => (l.file ? [l.file] : [])),
    day: lines.at(-1)?.day ?? '',
  }
}

/* ------------------------------------------------------------------ */
/* 업무 일기에 남길 글                                                    */
/* ------------------------------------------------------------------ */

/** 이 종류의 업무 일기 — 같은 대화를 또 붙여 넣어도 두 번 적지 않게 견준다 */
export { KAKAO_KEY } from './kakaoShape'
const LINE = /^(?:(\d{1,2}\/\d{1,2}) )?(?:(\d{2}:\d{2}) )?(고객|나|다른 분)(?:\([^)]*\))?: ([\s\S]*)$/
const md = (d: string): string => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '')
const flat = (t: string): string => scrubSecrets(t.replace(/\s+/g, ' ')).replace(/\s+/g, ' ').trim()
const keyOf = (time: string, side: string, text: string): string => `${time}|${side}|${text}`

/** 한 줄 — '12/29 15:12 고객: 네 내일 보내드릴게요' */
const lineText = (l: KakaoLine, side: string, name: string): string => `${[md(l.day), l.time].filter(Boolean).join(' ')}${l.day || l.time ? ' ' : ''}${side}${name ? `(${name})` : ''}: ${l.file ? (l.file === '사진' ? '(사진)' : `(파일 ${l.file})`) : flat(l.text)}`

/** 앞서 적어 둔 말들 — 업무 일기 글에서 */
export function savedKeys(contents: readonly string[]): Set<string> {
  const out = new Set<string>()
  for (const c of contents)
    for (const row of c.split('\n')) {
      const m = LINE.exec(row)
      if (!m) continue
      const key = keyOf(m[2] ?? '', m[3], m[4])
      out.add(key)
      if (m[1]) out.add(`${m[1]}|${key}`)
    }
  return out
}

/** 짧은 말('네')은 다른 날 같은 시각에도 나온다 — 날까지 같아야 같은 말로 본다(날을 어림한 대화는 날을 보지 않는다) */
const SHORT = 8
export function freshOf(talk: KakaoTalk, customers: readonly string[], saved: ReadonlySet<string>, mine?: readonly string[]): boolean[] {
  return talk.lines.map((l) => {
    const m = LINE.exec(lineText(l, sideOf(l.who, customers, mine), ''))
    if (!m) return true
    const key = keyOf(m[2] ?? '', m[3], m[4])
    if (!saved.has(key)) return true
    return m[4].length < SHORT && !!m[1] && !talk.guessed && !saved.has(`${m[1]}|${key}`)
  })
}

export const KAKAO_MEMO_MAX = 6000

/** 업무 일기 글 — 첫 줄은 '이야기한 기록' 으로 읽힌다(contactLine) · 새 말만 · 길면 최근 것부터 남긴다 */
export function talkMemo(talk: KakaoTalk, customers: readonly string[], fresh: readonly boolean[], mine?: readonly string[]): string {
  const many = customers.length > 1
  const rows = talk.lines.filter((_, i) => fresh[i]).map((l) => {
    const side = sideOf(l.who, customers, mine)
    return lineText(l, side, side === '다른 분' || (many && side === '고객') ? l.who.replace(/[()]/g, '') : '')
  })
  const days = [...new Set(talk.lines.filter((_, i) => fresh[i]).map((l) => l.day).filter(Boolean))].sort()
  const span = days.length ? ` — ${md(days[0])}${days.length > 1 ? ` ~ ${md(days.at(-1) as string)}` : ''}` : ''
  const both = talk.lines.some((l, i) => fresh[i] && customers.includes(l.who))
  const head = `${both ? '카톡으로 이야기함' : '카톡 보냄'}${span} · ${rows.length}마디`
  let body = rows
  let cut = 0
  while (body.join('\n').length > KAKAO_MEMO_MAX && body.length > 1) {
    body = body.slice(1)
    cut += 1
  }
  return [head, ...(cut ? [`(앞의 ${cut}마디는 길어서 뺐어요)`] : []), body.join('\n').slice(0, KAKAO_MEMO_MAX)].join('\n')
}
