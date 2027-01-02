/**
 * D-1127 내 답 속의 고객 이름 — 저장할 때는 자리 표시로 되돌리고, 보낼 때는 다른 고객 이름이 남았는지 본다.
 *
 *  - 사람을 먼저, 회사를 나중에('한솔' 회사의 '김한솔 대표님' 이 '김[회사]님' 이 되지 않게).
 *  - 두 글자 회사 이름은 보통 낱말과 겹친다('대한 · 지원 · 미래 · 우리') — 법인 표시가 붙은 것만 바꾼다. 못 바꾼 것은 창이 사람에게 보여 준다.
 *  - 앞뒤가 이어진 낱말 속은 건드리지 않는다('최대한 빨리').
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { ROLE } from './customerWho'

type Named = Pick<ClientOpsRecord, 'companyName'> & Partial<Pick<ClientOpsRecord, 'representativeName' | 'contactName' | 'contactTitle'>>

const LEGAL = '(?:\\(\\s*[주유사재]\\s*\\)|㈜|주식회사|유한회사|유한책임회사|농업회사법인|영농조합법인|사단법인|재단법인|협동조합)'
const JOSA = '(?:은|는|이|가|을|를|과|와|의|에|에서|에게|께|께서|로|으로|도|만|랑|이랑|라고|이라고|라면|이라면|이고|처럼|까지|부터|보다|측|쪽|입니다|이에요|예요)'
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** 글자 사이에 빈칸이 끼어도 같은 이름('한솔 테크 · 김 한솔') */
const loose = (s: string): string => [...s.replace(/\s+/g, '')].map(esc).join('\\s?')

/** 회사 이름의 알맹이 — 법인 표시 · 괄호 속(공장 · 지점)을 뗀 것 */
export const coreCompany = (v: string): string =>
  v
    .replace(new RegExp(LEGAL, 'g'), ' ')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** 이름이 아니라 부르는 말만 적은 칸 */
const NOT_NAME = /^(?:고객|손님|선생|사장|대표|담당|담당자|이사|부장|과장|실장|없음|미정|모름)$/
interface Person {
  /** 온 이름('김한솔 · John Smith') */
  full: string
  /** 성 + 직함만 적은 칸('박과장') */
  titled?: string
}
function peopleOf(r: Named): Person[] {
  const out: Person[] = []
  for (const cell of [r.representativeName, r.contactName]) {
    for (const raw of (cell ?? '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\+?\d[\d\s().-]{5,}\d/g, ' ').split(/[,/·&;\n]|\s및\s|\s외\s/)) {
      let one = raw.replace(/\s+/g, ' ').trim().replace(/\s*(?:님|씨)$/, '')
      if (!one) continue
      if (/^[A-Za-z][A-Za-z .'-]+$/.test(one)) {
        out.push({ full: one })
        continue
      }
      const spoken = one
      one = one.replace(new RegExp(`^(?:공동|각자)?\\s*${ROLE}\\s*[:：]?\\s+`), '').replace(new RegExp(`\\s*(?:공동|각자)?\\s*${ROLE}$`), '').trim()
      const name = one.replace(/\s+/g, '')
      if (/^[가-힣]{2,4}$/.test(name) && !NOT_NAME.test(name)) out.push({ full: name })
      else if (/^[가-힣]$/.test(name) && /^[가-힣]{3,6}$/.test(spoken.replace(/\s/g, ''))) out.push({ full: '', titled: spoken.replace(/\s/g, '') })
    }
  }
  return out
}

const START = '(^|[^가-힣A-Za-z0-9])'
const HON = '(?:님|씨)'
const END = `(?=$|[^가-힣A-Za-z0-9]|${JOSA}{1,2}(?![가-힣]))`

/** 이 고객의 이름이 든 곳을 바꾼다. strict 는 온 이름만(다른 고객 이름을 찾을 때 — '김 대표님' 은 누구나일 수 있다) */
function swap(text: string, r: Named, who: string, company: string, strict: boolean): string {
  let t = text
  const go = (body: string, to: string, flags = 'g') => {
    t = t.replace(new RegExp(`${START}${body}`, flags), (_, a: string) => `${a}${to}`)
  }
  for (const p of peopleOf(r)) {
    if (p.titled) {
      if (!strict) go(`${loose(p.titled)}\\s*님?${END}`, who)
      continue
    }
    if (/^[A-Za-z]/.test(p.full)) {
      const first = p.full.split(/\s+/)[0]
      go(`${loose(p.full)}\\s*(?:${ROLE})?\\s*${HON}?${END}`, who, 'gi')
      if (!strict && first.length >= 3) go(`${esc(first)}\\s*(?:${ROLE}\\s*${HON}?|${HON})${END}`, who, 'gi')
      continue
    }
    const full = loose(p.full)
    go(`${full}\\s*(?:${ROLE}\\s*)?${HON}`, who)
    go(`${full}\\s*${ROLE}${END}`, who)
    go(`${full}(?=께)`, who)
    if (strict || p.full.length < 3) continue
    const given = esc(p.full.slice(1))
    go(`${given}\\s*(?:${ROLE}\\s*)?님`, who)
    go(`${esc(p.full[0])}\\s*${ROLE}\\s*님`, who)
  }
  const core = coreCompany(r.companyName ?? '')
  const len = core.replace(/\s/g, '').length
  if (len >= 1) {
    const name = loose(core)
    const wide = `(?:${LEGAL}\\s*)${name}(?:\\s*${LEGAL})?${END}`
    const tail = `${name}\\s*${LEGAL}${END}`
    go(wide, company, 'gi')
    go(tail, company, 'gi')
    if (len >= 3) go(`${name}${END}`, company, 'gi')
  }
  return t
}

/** 내 답으로 둘 글 — 이 고객의 이름을 자리 표시로 */
export const withoutNames = (text: string, r: Named, who: string, company: string): string => swap(text, r, who, company, false)

const flat = (v: string): string => v.replace(/\s+/g, '').toLowerCase()
/** 글 속에 이 고객의 온 이름 · 회사 이름이 있나 — 있으면 그 이름 */
export function nameIn(text: string, r: Named): string {
  const t = flat(text)
  const core = coreCompany(r.companyName ?? '')
  const names = peopleOf(r).map((p) => p.full).filter(Boolean)
  // 글자가 아예 없으면 더 보지 않는다(업체가 수백 곳이어도 적을 때마다 돈다)
  if (!(flat(core).length >= 2 && t.includes(flat(core))) && !names.some((n) => t.includes(flat(n)))) return ''
  if (names.some((n) => n.length >= 3 && new RegExp(`${START}${loose(n)}${END}`, 'i').test(text))) return names.find((n) => t.includes(flat(n)))!
  const mark = '\u0001'
  const mark2 = '\u0002'
  const out = swap(text, r, mark, mark2, true)
  if (out.includes(mark2)) return (r.companyName ?? '').trim()
  return out.includes(mark) ? names.find((n) => t.includes(flat(n))) ?? '' : ''
}

/** 다음 고객에게도 그대로 나가면 곤란한 것 — 금액 · 날짜 · 번호 */
export function leftFacts(text: string): string[] {
  const out: string[] = []
  if (/\d[\d,.]*\s*(?:만|억|천|백)*\s*원|\d+\s*(?:만|억)(?:\s|$)/.test(text)) out.push('금액')
  if (/\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\/\d{1,2}|(?:오늘|내일|모레|이번\s*주|다음\s*주)|[월화수목금토일]요일|\d{1,2}\s*시(?!간)/.test(text)) out.push('날짜')
  if (/\d{2,4}-\d{3,4}-\d{4}|\d{2,6}-\d{2,6}-\d{2,}/.test(text)) out.push('번호')
  return out
}
