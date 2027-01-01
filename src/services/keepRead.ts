/**
 * D-1110 인증 · 확인서 · 등록 권리 글 읽기 — 어느 날짜가 '끝나는 날' 이고 어느 날짜가 '등록한 날' 인지.
 *
 * 여기서 읽은 날은 고객 글로 나간다. 그래서
 *  - 날짜마다 바로 앞뒤 글로 무슨 날인지 정하고, 정하지 못하면 비워 둔다(시작일을 끝나는 날로 읽어 '이미 끝났습니다' 라고 보내지 않게).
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
const RANGE = /^\s*\)?\s*(?:[~∼～〜–—-]|부터|에서)\s*\(?\s*$/
/** '까지' 뒤에 오면 끝나는 날이 아니라 할 일의 기한 */
const TASK = '(?:서류|접수|제출|신청|준비|보완|심사|심의|내기|납부|받기로|받을|완료|작성|회신|연락)'
const AFTER_UNTIL = new RegExp(`^\\s*\\(?\\s*(?:까지(?!\\s*${TASK})|에?\\s*만료(?!\\s*(?:일|전|되기))|에\\s*끝)`)
const AFTER_TASK = new RegExp(`^\\s*까지\\s*${TASK}`)
const LABEL_END = '\\s*(?:은|는|이|:|：|=|\\(|\\s)?\\s*$'
const BEFORE: [KeepDateRole, RegExp][] = [
  ['until', new RegExp(`(?:만\\s*료\\s*(?:예\\s*정\\s*)?일?\\s*자?|유\\s*효(?:\\s*(?:기\\s*간|기\\s*한))?|종\\s*료\\s*일|끝나는\\s*날)${LABEL_END}`)],
  ['reg', new RegExp(`등\\s*록\\s*(?:연월)?\\s*일?\\s*자?${LABEL_END}`)],
  ['filed', new RegExp(`출\\s*원\\s*(?:연월)?\\s*일?\\s*자?${LABEL_END}`)],
  ['issued', new RegExp(`(?:발급|확인|인증|발행|교부|취득|심사|인정|지정|갱신)\\s*(?:연월)?\\s*일?\\s*자?${LABEL_END}`)],
]
const AFTER: [KeepDateRole, RegExp][] = [
  ['reg', /^\s*\)?\s*(?:에\s*)?(?:설정\s*)?등록(?!\s*(?:증|번호|원부|만료|예정|신청|료))/],
  ['filed', /^\s*\)?\s*(?:에\s*)?출원(?!\s*(?:번호|예정|인))/],
  ['issued', /^\s*\)?\s*(?:에\s*)?(?:발급|취득|인증|확인|받음|교부)/],
]
const ONE_LABEL = /(출\s*원|등\s*록|만\s*료|발\s*급|확\s*인)\s*(?:연월)?\s*일\s*자?/g
const LABEL_ROLE: Record<string, KeepDateRole> = { 출원: 'filed', 등록: 'reg', 만료: 'until', 발급: 'issued', 확인: 'issued' }

/** 글 속의 날짜와 그 날이 무슨 날인지 — 모르면 '' */
export function keepDates(text: string): KeepDate[] {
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

/** 한 칸에 적힌 여러 건 — 번호마다 그 건의 글이 어디서 어디까지인가. 날짜가 앞에 오는 글 · 뒤에 오는 글을 가른다 */
export function rightParts(text: string): { no: string; from: number; to: number }[] {
  const nos = rightNumbers(text)
  if (nos.length < 2) return [{ no: nos[0]?.no ?? '', from: 0, to: text.length }]
  // 쉼표 · 줄로 나뉘어 있고 조각마다 번호가 하나씩이면 그 조각
  const cuts: { from: number; to: number }[] = []
  let at = 0
  for (const m of text.matchAll(/[,;\n]|\s\/\s/g)) {
    cuts.push({ from: at, to: m.index })
    at = m.index + m[0].length
  }
  cuts.push({ from: at, to: text.length })
  const own = (c: { from: number; to: number }): RightNumber[] => nos.filter((x) => x.from >= c.from && x.from < c.to)
  if (cuts.length > 1 && cuts.every((c) => own(c).length <= 1)) {
    const out: { no: string; from: number; to: number }[] = []
    for (const c of cuts) {
      const no = own(c)[0]?.no
      // 번호 없는 조각('…, 2024.3.5 등록')은 바로 앞 건의 것
      if (no) out.push({ no, ...c })
      else if (out.length) out[out.length - 1].to = c.to
    }
    return out
  }
  const first = keepDates(text)[0]
  const dateFirst = first !== undefined && first.from < nos[0].from
  return nos.map((x, i) => (dateFirst ? { no: x.no, from: i ? nos[i - 1].to : 0, to: x.to } : { no: x.no, from: i ? x.from : 0, to: nos[i + 1]?.from ?? text.length }))
}

/* ------------------------------------------------------------------ */
/* 가지고 있는가                                                           */
/* ------------------------------------------------------------------ */

/** 아직 받지 않았거나 · 놓은 것 */
const NOT_HELD =
  /준비|예정|계획|검토|희망|관심|신청\s*(?:중|함|했|한|서)?|접수|심사\s*(?:중|대기)|진행\s*중|출원\s*(?:중|만|함|했|한|서)|포기|양도|이전\s*(?:함|했|등록)|매각|소멸|말소|취소|무효|거절|반려|탈락|떨어|불합격|실패|미\s*보유|미\s*취득|미\s*인증|미\s*등록|없|아니|(?:^|[^\d])0\s*건|^\s*[xX×-]\s*$|만료\s*(?:됨|되|된|했)|끝남|안\s*(?:함|받)/
/** 이미 있는 것을 다시 받는 이야기 — 가진 것이다 */
const AGAIN = /갱신|재\s*확인|재\s*인증|재\s*신청|연장|다시|새로/

/** 준비 중 · 포기한 것인가 — '· , /' 로 나눈 조각 가운데 하나라도 그렇게 말하면(갱신 이야기는 빼고) */
export const keepNotHeld = (text: string): boolean => text.split(/[·,;\n/()]|\s-\s/).some((c) => NOT_HELD.test(c.replace(/유효\s*기간|출원\s*(?:일|번호)|만료\s*예정/g, '')) && !AGAIN.test(c))

const HELD = /있|보유|등록|인증|확인|취득|유효|받음|받았|해당|유형|등급|기관|협회|^\s*(?:유|예|네|o|O|○|✓|v|V|[ABC]{1,3})\s*$|(?:^|[^\d])[1-9]\d{0,2}\s*건/
/** 날짜 · 번호가 없어도 가지고 있다고 적은 글인가 */
export const keepHeldWord = (text: string): boolean => HELD.test(text)
