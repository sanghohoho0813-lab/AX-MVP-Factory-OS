/**
 * D-1110 인증 · 확인서 · 등록 권리 글 읽기 — 어느 날짜가 '끝나는 날' 이고 어느 날짜가 '등록한 날' 인지.
 *
 * 여기서 읽은 날은 고객 글로 나간다. 그래서
 *  - 날짜마다 바로 앞뒤 글로 무슨 날인지 정하고, 정하지 못하면 비워 둔다(시작일을 끝나는 날로 읽어 '이미 끝났습니다' 라고 보내지 않게).
 *  - 칸에는 메모가 섞인다('2027-02-28까지 · 연구소는 없음'). 글을 조각으로 나눠 **아는 말로만 된 조각**의 날짜만 믿는다 — 모르는 말의 낱말표를 늘리지 않는다.
 *  - 또렷하지 않으면 숨기지 않고 `ask` — 글은 나가지 않지만 창 · 미팅 준비에서 여쭙는다. 아무 말 없이 사라지는 것이 가장 나쁘다.
 *  - 가지고 있다는 근거가 있어야 센다 — '준비 중 · 포기함 · 출원 중' 은 가진 것이 아니다.
 *  - 읽는 규칙을 고치면 `__tests__/keepCases.ts` 에 그 글을 먼저 적는다.
 * 아무것도 들여오지 않는다(순수 글자).
 */

export type KeepDateRole = 'until' | 'start' | 'reg' | 'filed' | 'paid' | 'issued' | ''

export interface KeepDate {
  date: string
  /** 글에서의 자리 */
  from: number
  to: number
  role: KeepDateRole
}

const realDay = (y: number, m: number, d: number): string => {
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : ''
}

/** 두 자리 해('27.02.28')는 점 · '년' 으로 적은 것만 — 번호 · 전화와 섞이지 않게 */
const DATE = /(^|[^\d.-])((?:19|20)\d{2}|[1-4]\d(?=\s*[./년]))\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})(?!\d)(?:\s*일(?!반)|\.(?!\d))?/g
const RANGE = /^\s*\)?\s*(?:[~∼～〜–—→-]|부터|에서|to)\s*\(?\s*['’]?$/i
/** '까지' 뒤에 오면 끝나는 날이 아니라 할 일의 기한 */
const TASK = '(?:서류|접수|제출|신청|준비|보완|심사|심의|내기|납부|받기로|받을|완료|작성|회신|연락)'
const AFTER_UNTIL = new RegExp(`^\\s*\\(?\\s*(?:까지(?!\\s*${TASK})|에?\\s*만료(?!\\s*(?:일|전|되기))|에\\s*끝)`)
const AFTER_TASK = new RegExp(`^\\s*까지\\s*${TASK}`)
const LABEL_END = '\\s*(?:은|는|이|:|：|=|\\(|\\s)?\\s*$'
const BEFORE: [KeepDateRole, RegExp][] = [
  ['until', /(?:expir(?:y|es?|ation)|valid\s*(?:until|to|thru))(?:\s*date)?\s*[:：]?\s*$/i],
  ['issued', /(?:issued?|initial|approval)(?:\s*(?:date|approval|certification))?\s*[:：]?\s*$/i],
  ['until', new RegExp(`(?:만\\s*료\\s*(?:예\\s*정\\s*)?일?\\s*자?|유\\s*효(?:\\s*(?:기\\s*간|기\\s*한))?|종\\s*료\\s*일|끝나는\\s*날)${LABEL_END}`)],
  // 특허정보 사이트 꼴 — '등록번호(일자) 10-1234567-0000 (2024.02.10)'
  ['filed', /출원\s*번호\s*\(\s*일자\s*\)[^가-힣]*$/],
  ['reg', /등록\s*번호\s*\(\s*일자\s*\)[^가-힣]*$/],
  ['reg', new RegExp(`등\\s*록\\s*(?:연월)?\\s*일?\\s*자?${LABEL_END}`)],
  ['filed', new RegExp(`출\\s*원\\s*(?:연월)?\\s*일?\\s*자?${LABEL_END}`)],
  ['issued', new RegExp(`(?:발급|확인|인증|발행|교부|취득|심사|인정|지정|갱신)\\s*(?:연월)?\\s*일?\\s*자?${LABEL_END}`)],
]
const OTHER_REG = /(?:사업자|공장|법인|이전|변경|연구소)\s*등\s*록\s*(?:연월)?\s*일?\s*자?[\s:：]*$/
const AFTER: [KeepDateRole, RegExp][] = [
  ['reg', /^\s*[()]?\s*(?:에\s*)?(?:설정\s*)?등록(?!\s*(?:증|번호|원부|만료|예정|신청|료|일|결정|연월일|공고))/],
  ['filed', /^\s*[()]?\s*(?:에\s*)?출원(?!\s*(?:번호|예정|인|일|공고))/],
  ['issued', /^\s*\)?\s*(?:에\s*)?(?:발급|취득|인증|확인|받음|교부)/],
]
const ONE_LABEL = /(출\s*원|등\s*록|만\s*료|발\s*급|확\s*인)\s*(?:연월)?\s*일\s*자?/g
const LABEL_ROLE: Record<string, KeepDateRole> = { 출원: 'filed', 등록: 'reg', 만료: 'until', 발급: 'issued', 확인: 'issued' }

/** 글 속의 날짜와 그 날이 무슨 날인지 — 모르면 '' */
export function keepDates(raw: string): KeepDate[] {
  // '2024.07.01-2027.06.30' — 붙여 적은 기간의 줄표를 물결로(길이는 그대로)
  const text = raw.replace(/([./년월]\s?\d{1,2}[.일]?)-(?=(?:19|20)\d{2}\s*[./년])/g, '$1~')
  const out: KeepDate[] = []
  for (const m of text.matchAll(DATE)) {
    const date = realDay(Number(m[2]) + (m[2].length === 2 ? 2000 : 0), Number(m[3]), Number(m[4]))
    if (date) out.push({ date, from: m.index + m[1].length, to: m.index + m[0].length, role: '' })
  }
  const before = (i: number): string => text.slice(i ? out[i - 1].to : 0, out[i].from)
  const after = (i: number): string => text.slice(out[i].to, out[i + 1]?.from)
  for (let i = 0; i < out.length; i += 1) {
    const d = out[i]
    if (d.role) continue
    const pre = before(i)
    const post = after(i)
    // '출원일 등록일' 처럼 이름표가 나란하고 날짜도 나란하면 차례대로. 날짜 수가 다르면 정하지 않는다
    const labels = [...pre.matchAll(ONE_LABEL)]
    const last = labels[labels.length - 1]
    const prev = labels[labels.length - 2]
    if (last && prev && /^\s*$/.test(pre.slice(last.index + last[0].length)) && /^[\s|·/]*$/.test(pre.slice(prev.index + prev[0].length, last.index))) {
      if (out[i + 1] && /^[\s|·/]*$/.test(post)) {
        d.role = LABEL_ROLE[prev[1].replace(/\s/g, '')]
        out[i + 1].role = LABEL_ROLE[last[1].replace(/\s/g, '')]
      }
      continue
    }
    if (out[i + 1] && RANGE.test(post)) {
      d.role = 'start'
      out[i + 1].role = AFTER_TASK.test(after(i + 1)) ? '' : 'until'
      continue
    }
    if (/연차료[^\d]{0,6}$/.test(pre) && /^\s*(?:분\s*)?까지/.test(post)) d.role = 'paid'
    else if (/^\s*(?:부터|[~∼～〜])/.test(post)) d.role = 'start'
    else if (/(?:^|[\s(:：])[~∼～〜]\s*$/.test(pre)) d.role = 'until'
    else if (AFTER_UNTIL.test(post)) d.role = 'until'
    else if (AFTER_TASK.test(post)) d.role = ''
    // '10-1234567 (2024.2.10)' — 등록번호 바로 뒤 괄호의 날은 등록한 날
    else if (/(?:10|20|30|40|41|45)-\d{7}(?:-\d{4})?\s*(?:호\s*)?\(\s*$/.test(pre) && /^\s*\.?\s*(?:\)|$)/.test(post)) d.role = 'reg'
    // '사업자등록일 · 공장등록일' 은 이 권리의 등록일이 아니다
    else if (OTHER_REG.test(pre)) d.role = ''
    else d.role = BEFORE.find(([, re]) => re.test(pre))?.[0] ?? AFTER.find(([, re]) => re.test(post))?.[0] ?? ''
  }
  return out
}

export const keepDateOf = (text: string, role: KeepDateRole): string => {
  const all = keepDates(text).filter((d) => d.role === role)
  // 끝나는 날이 둘 이상이면(예전 것과 새것을 같이 적어 둔 칸) 늦은 쪽
  return role === 'until' ? (all.map((d) => d.date).sort().pop() ?? '') : (all[0]?.date ?? '')
}

/* ------------------------------------------------------------------ */
/* 등록번호                                                              */
/* ------------------------------------------------------------------ */

/** 등록번호 — '10-1234567' · 뒤에 '-0000' · '-00-00' 이 붙기도 한다. 출원번호('10-2021-0012345')의 뒤쪽 조각은 아니다 */
const NUMBER = /(^|[^\d-])((?:10|20|30|40|41|45)-\d{7})(?:-\d{4}|(?:-\d{2}){1,3})?(?![\d-])/g
/** 띄어 찍힌 번호 · 긴 줄표를 한 꼴로 */
export const tidyNumbers = (text: string): string => text.replace(/[‐‑‒–—－]/g, (x, i: number) => (/\d/.test(text.slice(0, i).trimEnd().slice(-1)) && /\d/.test(text.slice(i + 1).trimStart()[0] ?? '') ? '-' : x)).replace(/(^|[^\d-])(\d{2})\s*-\s*(?=\d{7}(?!\d))/g, '$1$2-').replace(/(^|[^\d-])(\d{2})\s*-\s*(\d{4})\s*-\s*(?=\d{7}(?!\d))/g, '$1$2-$3-')
  // 줄표 없이 이어 찍힌 등록번호 — '등록번호' 라고 적힌 것만(출원번호도 열세 자리라 번호만으로는 가르지 못한다)
  .replace(RUN_ON, '$1$2-$3')
  // 뒤에 '0000' 이 붙어 찍힌 것 — 출원번호('10' + 해 네 자리 + …)가 아닌 것만
  .replace(/(^|[^\d-])(10|20|30|40|41|45)((?!19\d\d|20[0-3]\d)\d{7})0000(?!\d)/g, '$1$2-$3')
const RUN_ON = /((?:등록|특허|상표|디자인)\s*번호\s*(?:\(\s*일자\s*\))?\s*[:：]?\s*(?:제\s*)?)(10|20|30|40|41|45)(\d{7})(?:\d{4}|\d{6})?(?!\d)/g
export interface RightNumber {
  no: string
  from: number
  to: number
}
export function rightNumbers(text: string): RightNumber[] {
  const out: RightNumber[] = []
  for (const m of text.matchAll(NUMBER)) if (!out.some((x) => x.no === m[2])) out.push({ no: m[2], from: m.index + m[1].length, to: m.index + m[0].length })
  return out
}

/** 앞에 적은 것 모두에 걸리는 말 */
export const SHARED = /둘\s*다|셋\s*다|모두|전부|공통|통합|(?:^|[\s(])각각?(?=\s|$)/

/** 한 칸에 적힌 여러 건 — 번호마다 그 건의 글. 날짜가 앞에 오는 글 · 뒤에 오는 글을 가른다 */
export function rightTexts(text: string): { no: string; text: string }[] {
  const nos = rightNumbers(text)
  if (nos.length < 2) return [{ no: nos[0]?.no ?? '', text }]
  const dates = keepDates(text)
  // '등록번호: 10-1111111, 10-2222222 / 등록일: 2024.3.5, 2025.6.7' — 번호끼리 · 날짜끼리 모여 있고 수가 같으면 차례대로
  const gap = (x: string): boolean => /^(?:\s|[,·/;]|제|호|-\d{2,4})*$/.test(x)
  const tight = (xs: readonly { from: number; to: number }[]): boolean => xs.every((x, i) => i === 0 || gap(text.slice(xs[i - 1].to, x.from)))
  // '10-1111111, 10-2222222 (각 2024.3.5 등록)' — 하나의 날이 모두의 날
  if (dates.length === 1 && dates[0].role === 'reg' && SHARED.test(text)) return nos.map((x) => ({ no: x.no, text: `등록번호 ${x.no} · 등록일 ${dates[0].date}` }))
  if (dates.length === nos.length && tight(nos) && tight(dates) && dates[0].role === 'reg') return nos.map((x, i) => ({ no: x.no, text: `등록번호 ${x.no} · 등록일 ${dates[i].date}` }))
  // 쉼표 · 줄로 나뉘어 있고(괄호 안은 빼고) 조각마다 번호가 하나씩이면 그 조각
  const cuts: { from: number; to: number }[] = []
  let at = 0
  let depth = 0
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]
    if (c === '(') depth += 1
    else if (c === ')') depth = Math.max(0, depth - 1)
    else if (!depth && (',;\n'.includes(c) || (c === '/' && text[i - 1] === ' ' && text[i + 1] === ' '))) {
      cuts.push({ from: at, to: i })
      at = i + 1
    }
  }
  cuts.push({ from: at, to: text.length })
  const own = (c: { from: number; to: number }): RightNumber[] => nos.filter((x) => x.from >= c.from && x.from < c.to)
  if (cuts.length > 1 && cuts.every((c) => own(c).length <= 1)) {
    const out: { no: string; text: string }[] = []
    for (const c of cuts) {
      const no = own(c)[0]?.no
      // 번호 없는 조각('…, 2024.3.5 등록')은 바로 앞 건의 것
      if (no) out.push({ no, text: text.slice(c.from, c.to) })
      else if (out.length) out[out.length - 1].text += `,${text.slice(c.from, c.to)}`
    }
    return out
  }
  const dateFirst = dates.length > 0 && dates[0].from < nos[0].from
  return nos.map((x, i) => ({ no: x.no, text: dateFirst ? text.slice(i ? nos[i - 1].to : 0, x.to) : text.slice(i ? x.from : 0, nos[i + 1]?.from ?? text.length) }))
}

/* ------------------------------------------------------------------ */
/* 조각 — 아는 말로만 되어 있는가                                              */
/* ------------------------------------------------------------------ */

/** 사람이 옛 메모를 남겨 둔 자리 — 이 뒤는 읽지 않는다(날짜를 고쳐 적을 때 `withEndDay · withRegDay` 가 쓴다) */
export const OLD_NOTE = '※'
const upToNote = (text: string): string => text.split(OLD_NOTE)[0]

export interface Frag {
  from: number
  to: number
  text: string
  dates: KeepDate[]
  /** 날짜 · 번호를 뺀 글 */
  words: string
}

/** '· , ; 줄바꿈 / ( )' 로 나눈 조각. 날짜 속의 '/' · '9001/14001' 은 나누지 않는다 */
export function fragsOf(text: string, dates: readonly KeepDate[] = keepDates(text)): Frag[] {
  const cuts: number[] = []
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]
    if (!'·,;\n()|[]/'.includes(c) || dates.some((d) => i >= d.from && i < d.to)) continue
    if (c === '/' && /\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? '')) continue
    cuts.push(i)
  }
  const out: Frag[] = []
  let at = 0
  for (const c of [...cuts, text.length]) {
    const mine = dates.filter((d) => d.from >= at && d.from < c)
    let words = ''
    let p = at
    for (const d of mine) {
      words += `${text.slice(p, d.from)} `
      p = d.to
    }
    words += text.slice(Math.min(p, c), c)
    if (words.trim() || mine.length) out.push({ from: at, to: c, text: text.slice(at, c), dates: mine, words })
    at = c + 1
  }
  return out
}

const TITLE = '(?:과장|부장|대리|팀장|이사|차장|실장|대표|주임|사원|변리사|님)'
/** 이 칸에 흔히 적는 말 — 이 말로만 된 조각의 날짜만 믿는다 */
const KNOWN = new RegExp(
  [
    '유\\s*효\\s*(?:기\\s*간|기\\s*한|함)?', '만\\s*료\\s*(?:예\\s*정\\s*)?(?:일\\s*자?)?', '까지', '부터', '에서', '기간', '기한', '종료\\s*일?', '존속', '끝나는\\s*날',
    '(?:확인|인증|발급|지정|인정)\\s*(?:일\\s*자?|번호|기관|서)?', '취득\\s*일?', '(?:설정\\s*)?등록\\s*(?:연월일|일\\s*자?|번호|증|원부|권)?', '출원\\s*(?:연월일|일\\s*자?|번호)',
    '(?:갱신|연장|재\\s*확인|재\\s*인증)\\s*(?:완료|함|했음|됨|일|받음|본)', '완료', '받(?:음|았음|았어요|았습니다)', '(?:보유|유지|사용)\\s*중?', '있(?:음|어요|습니다|다)',
    '둘\\s*다', '셋\\s*다', '모두', '전부', '공통', '통합', '각각?', '최초', '이전', '새', '짜리', '(?:갱신|연장|재\\s*확인|재\\s*인증)\\s*등록', 'KS\\s*Q',
    '(?:certificate|cert|registration)\\.?', '\\bno\\b\\.?', '(?:initial|first|current|original|approval|issued?|expiry|expires?|expiration|valid(?:ity)?|effective)', '\\b(?:date|until|from|to|of)\\b',
    '현재', '지금', '기준', '최신', '정상', '등급', '혁신\\s*성장', '연구\\s*개발', '벤처\\s*투자', '투자', '예비', '일반', '유형', '기술', '경영', '혁신', '품질', '환경', '안전\\s*보건', '시스템', '중소\\s*기업', '기업', '증명서?', '증서', '공고\\s*일', '공개\\s*(?:일|번호)', '특허권자?', '상표권자?', '발명',
    `담당자?\\s*[:：]?\\s*(?:[가-힣]{2,4}\\s*${TITLE}|[가-힣]{1,2}${TITLE}|[가-힣]{2,3}(?=\\s|$))`, '기술보증기금', '기보', '벤처기업협회', '협회', 'D-?day', '(?:^|\\s)[A-Ca-c]{1,3}(?=\\s|$|등급)', '[제호년월일건총형서증]',
  ].join('|'),
  'gi',
)
/** 혼자 남은 토씨 */
const PARTICLE = /(^|\s)(?:은|는|이|가|에|도|만|의|로|부로|으로|을|를|임|됨|함|및|와|과|요|간|분|유|예|네|o|v)(?=\s|$)/gi
/** 이 조각에 모르는 말이 없는가 — strip 은 그 인증 · 권리의 이름을 지우는 함수 */
const cleanOf = (words: string, strip: (t: string) => string): boolean => !/[가-힣A-Za-z]/.test(strip(words).replace(KNOWN, ' ').replace(PARTICLE, ' ').replace(PARTICLE, ' '))

/** 아직 받지 않았거나 · 놓은 것 */
const NOT_HELD =
  /않|반납|해지|상실|준비|예정|계획|검토|희망|관심|신청|접수|심사|진행\s*중|출원\s*(?:중|만|함|했|한|서)|포기|양도|매각|소멸|말소|취소|무효|거절|반려|탈락|떨어|불합격|실패|미\s*(?:보유|취득|인증|등록)|없|아니|(?:^|[^\d])0\s*건|^\s*[xX×-]\s*$|만료|끝|안\s*(?:함|받)|컨설팅/
/** 가지고 있다고 말하는 것 — 아는 말로만 된 조각에서만 본다 */
const HELD = /있|보유|등록|인증|확인|취득|유효|받|유지|등급|유형|혁신\s*성장|연구\s*개발|투자|예비|^\s*(?:유|예|네|o|O|○|✓|v|V)\s*$|(?:^|[^\d])[1-9]\d{0,2}\s*건|^\s*[A-C]{1,3}\s*$/
/** 모르는 말이 섞여 있어도 가지고 있을 수 있는 글 — 사라지게 하지 않고 여쭌다 */
const SAYS_HELD = /있[음다어고으는]|보유|유지|만\s*료|끝|갱신|취득|받았|까지/
/** 남의 것일 수 있는 글 */
const OTHERS = /(?:^|[^발])명의|아님|아니|실시권|실시\s*계약|외주/
/** 기간이 길면(열 달 넘게) 품목 이름이 섞여 있어도 유효기간이다 — 다만 이런 일의 기간은 아니다 */
const OTHER_TERM = /심사|교육|사업|과제|계약|컨설팅|접수|신청|모집|협약|지원|수행|용역|감면|보험|보증|대출|할인/
const longTerm = (a: string, b: string): boolean => Date.parse(b) - Date.parse(a) >= 300 * 86_400_000
/** 달까지만 적힌 끝 — '2027년 2월까지' */
const MONTH_END = /(?:19|20)?\d{2}\s*[년./-]\s*\d{1,2}\s*월?\s*(?:까지|말|만료)/

const addYears = (ymd: string, n: number): string => {
  const t = new Date(`${Number(ymd.slice(0, 4)) + n}${ymd.slice(4)}T00:00:00Z`)
  return Number.isNaN(t.getTime()) ? '' : new Date(t.getTime() - 86_400_000).toISOString().slice(0, 10)
}

export interface EndRead {
  /** 끝나는 날 — 또렷할 때만 */
  until: string
  held: boolean
  /** 날짜가 있는데 이 인증이 끝나는 날인지 모른다 — 고객 글에 쓰지 않고 여쭌다 */
  ask: boolean
}

/** 확인서 · 인증서 하나에 적힌 글 — bare: 이름만 적혀 있어도 가진 것('보유 인증 : 벤처, 이노비즈') */
export function readEnd(raw: string, strip: (t: string) => string, bare = false, today = ''): EndRead {
  const text = upToNote(raw)
  const dates = keepDates(text)
  const sure: string[] = []
  const items: { from: string; to: string }[] = []
  /** 이름표 없이 날짜만 적은 것 */
  const plain: string[] = []
  let loose = false
  let risky = false
  let word: 'held' | 'not' | '' = ''
  for (const f of fragsOf(text, dates)) {
    const clean = cleanOf(f.words, strip)
    const not = NOT_HELD.test(strip(f.words).replace(/만\s*료\s*(?:예\s*정\s*)?일?|유\s*효\s*기\s*간|심사\s*일/g, (x) => (f.dates.length ? '' : x)))
    for (const d of f.dates) {
      const start = d.role === 'start' ? /^\s*(?:부터)?\s*(\d)\s*년(?:간|동안)?/.exec(text.slice(d.to)) : null
      const from = d.role === 'until' ? f.dates.find((x) => x.role === 'start' && x.to <= d.from) : undefined
      if (start && clean) sure.push(addYears(d.date, Number(start[1])))
      else if (d.role === 'until' && !risky && clean) sure.push(d.date)
      else if (d.role === 'until' && !risky && from && longTerm(from.date, d.date) && !OTHER_TERM.test(f.words) && !not) items.push({ from: from.date, to: d.date })
      else if (d.role === 'until' || (!d.role && clean)) {
        loose = true
        if (!d.role && !risky && !/발급|취득|심사|등록|출원/.test(f.words)) plain.push(d.date)
      }
    }
    if (MONTH_END.test(f.words) && !f.dates.length) loose = true
    // 끝난다고 적혀 있고 날짜 · 숫자가 있으면 '없는 것' 이 아니다
    if (not && /만\s*료|끝|종\s*료|지\s*남/.test(f.words) && (f.dates.length || /\d/.test(strip(f.words)))) loose = true
    if (!word) {
      if (clean && (HELD.test(f.words) || (bare && !f.dates.length) || f.dates.some((d) => d.role === 'issued' || d.role === 'start')) && !(/만\s*료|끝/.test(f.words) && !f.dates.length)) word = 'held'
      else if (not && !f.dates.some((d) => d.role === 'until')) word = 'not'
    }
    if (not && !clean) risky = true
  }
  // 이름표 없이 적은 날 하나만 앞날이면 끝나는 날이다 — 받은 날은 앞날일 수 없다
  const ahead = today ? [...new Set(plain)].filter((d) => d > today) : []
  // 이어지는 두 기간(예전 것 · 새것)이면 나중 것. 겹치면 품목마다 다른 것이라 정하지 않는다
  const term = [...items].sort((a, b) => a.to.localeCompare(b.to))
  const chain = term.every((x, i) => i === 0 || (x.to === term[i - 1].to && x.from === term[i - 1].from) || x.from >= term[i - 1].to)
  // '발급일 2026.2.11 · 유효기간 발급일로부터 2년' — 어느 날부터인지까지 적힌 것만 센다
  const span = dates.length === 1 && !['until', 'start'].includes(dates[0].role) ? /(발급|확인|인증|취득|그\s*날)\s*일?\s*로?\s*부터\s*(\d)\s*년/.exec(text) : null
  if (span && (/그/.test(span[1]) || text.indexOf(span[1]) < span.index)) sure.push(addYears(dates[0].date, Number(span[2])))
  const known = [...sure.filter(Boolean), ...(term.length && chain ? [term[term.length - 1].to] : [])].sort()
  const until = known.pop() ?? (!term.length && ahead.length === 1 ? ahead[0] : '')
  if (until) return { until, held: true, ask: false }
  if (loose || term.length) return { until: '', held: true, ask: true }
  if (word === 'held') return { until: '', held: true, ask: false }
  // 무엇인지 못 알아들었는데 날짜가 적혀 있다 — 없는 것으로 치지 않는다
  const asked = (word === 'not' && /있음|있다|유지|보유\s*중/.test(text) && !/않|없/.test(text)) || (word === '' && (dates.length > 0 || /(?:19|20)\d{2}/.test(text) || SAYS_HELD.test(text)))
  return { until: '', held: asked, ask: asked }
}

export interface RegRead {
  reg: string
  filed: string
  paid: string
  /** 상표 — 끝나는 날이 적혀 있으면 */
  until: string
  held: boolean
  ask: boolean
}

/** 권리를 놓았다고 적은 조각 — 그 말만 있을 때('무효심판 승소 · 미납 시 소멸 주의' 는 아니다) */
const GONE = /(?:소멸|포기|말소|반납)\s*(?:됨|함|했음|했다|되었음|됐음|됐다고?\s*함?)\s*$|^(?:은|는)?\s*(?:권리\s*)?(?:연차료\s*(?:미납|안\s*냄)(?:으로)?\s*)?(?:권리\s*)?(?:소멸|포기|말소|무효|취소|양도|매각|거절|반려)\s*(?:됨|함|했음|되었음|결정|확정|완료|등록)?$|(?:에게|한테)\s*(?:양도|매각|이전|넘)/

/** 특허 · 상표 · 디자인 하나에 적힌 글 — hasNo: 등록번호를 안다 */
export function readReg(raw: string, hasNo: boolean, strip: (t: string) => string, bare = false, today = '', endsByDate = false): RegRead {
  const text = upToNote(raw)
  const dates = keepDates(text)
  const of = (role: KeepDateRole): string[] => [...new Set(dates.filter((d) => d.role === role).map((d) => d.date))].sort()
  const frags = fragsOf(text, dates)
  const none: RegRead = { reg: '', filed: '', paid: '', until: '', held: false, ask: false }
  if (frags.some((f) => GONE.test(f.words.replace(/[\d-]/g, '').replace(/\s+/g, ' ').trim()))) return none
  const reg = of('reg')
  const until = [...new Set(frags.filter((f) => cleanOf(f.words, strip)).flatMap((f) => f.dates.filter((d) => d.role === 'until').map((d) => d.date)))].sort().pop() ?? ''
  const base = { filed: of('filed')[0] ?? '', paid: of('paid').pop() ?? '', until }
  // 다른 사람 이름의 권리일 수 있으면 날짜를 쓰지 않고 여쭌다
  if (OTHERS.test(text) && (reg.length || until || hasNo)) return { ...base, reg: '', until: '', held: true, ask: true }
  if (reg.length === 1) return { ...base, reg: reg[0], held: true, ask: false }
  if (reg.length > 1) return { ...base, reg: '', held: true, ask: true }
  if (until) return { ...base, reg: '', held: true, ask: false }
  // 상표 — 이름표 없이 적은 앞날 하나는 끝나는 날
  const ahead = endsByDate && today && dates.length === 1 && !dates[0].role && dates[0].date > today && frags.every((f) => cleanOf(f.words, strip)) ? dates[0].date : ''
  if (ahead) return { ...base, reg: '', until: ahead, held: true, ask: false }
  if (hasNo) return { ...base, reg: '', held: true, ask: false }
  for (const f of frags) {
    if (cleanOf(f.words, strip) && (bare || HELD.test(f.words)) && !/(?:^|[^\d])0\s*건/.test(f.words) && !f.dates.length) return { ...base, reg: '', held: true, ask: false }
    if (NOT_HELD.test(f.words)) return none
  }
  // 무슨 날인지 모르는 날짜만 있으면 여쭌다(출원한 날만 있으면 아직 권리가 아니다)
  return !base.filed && (dates.some((d) => d.role === 'until' || (!d.role && frags.every((f) => cleanOf(f.words, strip)))) || SAYS_HELD.test(text)) ? { ...base, reg: '', held: true, ask: true } : none
}

/* ------------------------------------------------------------------ */
/* 고쳐 적기                                                             */
/* ------------------------------------------------------------------ */

const tidy = (t: string): string => t.replace(/\(\s*\)/g, '').replace(/\s*([·,;/])\s*(?:[·,;/]\s*)+/g, ' $1 ').replace(/^[\s·,;/~:：-]+|[\s·,;/~:：-]+$/g, '').replace(/[ \t]{2,}/g, ' ')
/** 날짜를 적으면 남겨 둘 것이 없는 글 */
const EMPTY_SAY = /^(?:있음|보유\s*중?|등록|예|네|유|없음|미보유|준비\s*중|신청\s*중|출원\s*중|신청\s*예정|예정)?$/
/** 끝나는 날을 바꿔 적는다 — 읽던 날짜 말만 빼고 적혀 있던 메모는 뒤에 그대로. 새 날짜가 그대로 읽히지 않으면 메모를 '※' 뒤로 */
export function withEndDay(raw: string, date: string, strip: (t: string) => string): string {
  const text = raw.trim()
  const dates = keepDates(upToNote(text))
  // '있음 · 준비 중' 뿐이면 새 날짜만
  if (EMPTY_SAY.test(text)) return `${date}까지`
  const now = readEnd(text, strip).until
  const reads = (t: string): boolean => readEnd(t, strip).until === date
  // 읽던 날짜만 그 자리에서 — 적혀 있던 차례 그대로
  const hit = now ? [...dates].reverse().find((d) => d.date === now) : undefined
  const same = hit ? `${text.slice(0, hit.from)}${date}${text.slice(hit.to)}` : text && !dates.length ? `${text} · ${date}까지` : ''
  if (same && reads(same)) return same
  let rest = text
  for (const f of fragsOf(upToNote(text), dates).reverse()) {
    if (!f.dates.some((d) => d.role === 'until' || (!d.role && f.dates.length === 1)) || !cleanOf(f.words, strip)) continue
    rest = `${rest.slice(0, f.from)}${rest.slice(f.to)}`
  }
  rest = tidy(rest)
  if (EMPTY_SAY.test(rest)) rest = ''
  const plain = [`${date}까지`, rest].filter(Boolean).join(' · ')
  return reads(plain) ? plain : `${date}까지 ${OLD_NOTE} ${rest}`
}
/** 등록한 날을 바꿔 적는다 — 그 권리 하나만 적힌 글(여러 건이면 그 건의 조각)에서 */
export function withRegDay(raw: string, no: string, date: string, strip: (t: string) => string): string {
  const text = raw.trim()
  const dates = keepDates(upToNote(text))
  const reg = dates.filter((d) => d.role === 'reg')
  const one = reg.length === 1 ? reg[0] : !reg.length && dates.length === 1 && !dates[0].role ? dates[0] : null
  const plain = one
    ? `${text.slice(0, one.from)}${date}${/등\s*록\s*(?:연월)?\s*일?\s*자?[\s:：(]*$/.test(text.slice(0, one.from)) || one.role === 'reg' ? '' : ' 등록'}${text.slice(one.to)}`
    : [EMPTY_SAY.test(text) ? '' : text, `등록일 ${date}`].filter(Boolean).join(' · ')
  if (readReg(plain, no !== '', strip).reg === date) return plain
  return `${[no ? `등록번호 ${no}` : '', `등록일 ${date}`].filter(Boolean).join(' · ')} ${OLD_NOTE} ${text}`
}
/** 상표의 끝나는 날(갱신한 뒤) — 번호 · 등록일은 그대로 두고 끝나는 날만 바꾼다 */
export function withRightEnd(raw: string, no: string, date: string, strip: (t: string) => string): string {
  const text = raw.trim()
  let rest = text
  for (const f of fragsOf(upToNote(text)).reverse()) if (f.dates.some((d) => d.role === 'until') && !f.dates.some((d) => d.role === 'reg') && cleanOf(f.words, strip)) rest = `${rest.slice(0, f.from)}${rest.slice(f.to)}`
  const plain = [tidy(rest), `${date}까지`].filter(Boolean).join(' · ')
  return readReg(plain, no !== '', strip).until === date ? plain : `${[no ? `등록번호 ${no}` : '', `${date}까지`].filter(Boolean).join(' · ')} ${OLD_NOTE} ${text}`
}
/** 출원한 날을 더 적는다 */
export const withFiledDay = (raw: string, no: string, date: string, strip: (t: string) => string): string => {
  const plain = [raw.trim(), `출원일 ${date}`].filter(Boolean).join(' · ')
  return readReg(plain, no !== '', strip).filed === date ? plain : `출원일 ${date} · ${raw.trim()}`
}
