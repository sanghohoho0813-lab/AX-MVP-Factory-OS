/**
 * D-827 간단한 셈 — '100만 원의 10%는 얼마야' · '110만 원에서 부가세 빼면' · '300만 원에서 3.3% 떼면' · '250만 원 곱하기 12'.
 *
 * 견적 · 수수료를 따질 때 하루에도 몇 번 묻는 셈인데 규칙 답이 없어 AI 로만 넘어갔다
 * (AI 는 큰 수의 셈을 틀릴 수 있고, 꺼져 있으면 '못 답했어요').
 *  - 퍼센트: A의 N% · A에서 N% 빼면 · A에 N% 더하면 · A는 B의 몇 %
 *  - 부가세 10%: 더하기(공급가 → 합계) · 떼기(합계 → 공급가 + 부가세) · 부가세만
 *  - 네 가지 셈: 더하기 · 빼기 · 곱하기 · 나누기
 * 세금 계산기(taxCalc — 세무사 검토가 끝난 식)와는 다른 것이다 — 세법 판단이 드는 말(소득세 · 법인세 · 4대보험 · 퇴직금 …)은 받지 않는다.
 * 다른 길잡이가 받지 않은 말만 여기로 온다(길잡이 맨 끝). 규칙만(AI 아님).
 */
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { moneyOf, normalizeSpoken, percentOf } from './spoken'
import type { CommandResult } from './types'

export type MathCommand =
  | { op: 'percent-of'; base: number; pct: number; money: boolean }
  | { op: 'percent-off'; base: number; pct: number; money: boolean }
  | { op: 'percent-add'; base: number; pct: number; money: boolean }
  | { op: 'ratio'; part: number; whole: number }
  | { op: 'vat-add'; base: number }
  | { op: 'vat-split'; base: number }
  | { op: 'vat-of'; base: number }
  | { op: 'arith'; a: number; b: number; sign: '+' | '-' | '×' | '÷'; money: boolean }

/** 세법 판단이 드는 말 — 단순 셈으로 답하지 않는다(모듈 · 대화가 답한다) */
const TAX_LAW = /(소득세|법인세|양도세|양도\s*소득|증여세|상속세|종소세|종합\s*소득|4대\s*보험|사대\s*보험|퇴직금|연말\s*정산|원천\s*징수|세액\s*공제|간이\s*과세|면세|가지급금|지원금|세율)/
/** 묻는 꼴 — 값이 궁금한 말 */
const ASKS = /(얼마|몇|계산|뭐야|\?|=)\s*[가-힣]*\s*$|(?:%|퍼센트|프로)\s*(?:는|은)?\s*$|(?:하면|빼면|떼면|더하면|곱하면|나누면|포함하면|제외하면)\s*$/
const NUM = String.raw`\d[\d,]*(?:\.\d+)?(?:\s*(?:조|억|천만|백만|만|천)(?:\s*\d[\d,]*(?:\.\d+)?\s*(?:천만|백만|만|천))*)?\s*원?`
const SIGN: Record<string, '+' | '-' | '×' | '÷'> = { 더하기: '+', 플러스: '+', '+': '+', 빼기: '-', 마이너스: '-', '-': '-', 곱하기: '×', x: '×', X: '×', '×': '×', '*': '×', 나누기: '÷', '÷': '÷', '/': '÷' }

/** 금액 조각이면 원, 아니면 그냥 수 */
function numOf(token: string): { n: number; money: boolean } | null {
  const t = token.trim()
  const m = moneyOf(t)[0]
  if (m && m.raw.replace(/\s/g, '').length >= t.replace(/\s/g, '').length - 1) return { n: m.won, money: true }
  const plain = Number(t.replace(/[,\s원]/g, ''))
  return Number.isFinite(plain) && /\d/.test(t) ? { n: plain, money: /원/.test(t) } : null
}

/** 이 말이 간단한 셈인가 — 아니면 null */
export function mathCommand(raw: string): MathCommand | null {
  const t = dropLeadFiller(normalizeSpoken(raw)).replace(/\s+/g, ' ').trim()
  if (t.length < 4 || t.length > 44 || TAX_LAW.test(t)) return null
  const money = moneyOf(t)
  // 1. 부가세 10% — 금액 하나와 같이
  if (/(부가세|부가\s*가치세|vat)/i.test(t)) {
    if (money.length !== 1) return null
    const base = money[0].won
    const split = /(빼면|빼고|뺀|제외하면|제외하고|제외한|떼면|떼고|뗀|공급\s*가|포함된|포함인데|포함이면|포함\s*금액|포함가)/.test(t)
    const add = /(포함하면|포함해서|포함시키|더하면|더해서|붙이면|붙여서|합치면|합쳐서|별도)/.test(t)
    if (split && (!add || /공급\s*가/.test(t))) return { op: 'vat-split', base }
    if (add) return { op: 'vat-add', base }
    if (/(부가세|부가\s*가치세|vat)\s*(?:가|는|은|만)?\s*(?:얼마|몇|계산)/i.test(t)) return { op: 'vat-of', base }
    return null
  }
  // 2. 퍼센트
  if (/(?:%|퍼센트|프로)/.test(t)) {
    // A는 B의 몇 %
    if (/몇\s*(?:%|퍼센트|프로)/.test(t)) {
      const two = new RegExp(`(${NUM})\\s*(?:은|는|이|가)\\s*(${NUM})\\s*의\\s*몇`).exec(t)
      const a = two ? numOf(two[1]) : null
      const b = two ? numOf(two[2]) : null
      return a && b && b.n !== 0 ? { op: 'ratio', part: a.n, whole: b.n } : null
    }
    const pct = percentOf(t)
    if (pct === null || pct < 0 || pct > 1000 || !ASKS.test(t)) return null
    // 밑 수 — 금액 하나, 없으면 퍼센트 앞의 그냥 수('3000의 15%')
    let base: { n: number; money: boolean } | null = money.length === 1 ? { n: money[0].won, money: true } : null
    if (!base && money.length === 0) {
      const m = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:의|에서|에)\\s*\\d+(?:\\.\\d+)?\\s*(?:%|퍼센트|프로)`).exec(t)
      base = m ? numOf(m[1]) : null
    }
    if (!base) return null
    if (/(빼면|빼고|뺀|할인|깎으면|깎아|제하면|떼면|떼고|세일|공제하면)/.test(t)) return { op: 'percent-off', base: base.n, pct, money: base.money }
    if (/(더하면|더해서|올리면|인상|붙이면|얹으면|가산)/.test(t)) return { op: 'percent-add', base: base.n, pct, money: base.money }
    if (/(?:의|에서|에|중)\s*\d+(?:\.\d+)?\s*(?:%|퍼센트|프로)/.test(t)) return { op: 'percent-of', base: base.n, pct, money: base.money }
    // D-940 '1억 3%는 얼마야 · 500만 원 3.3%면 얼마' — 금액 바로 뒤의 퍼센트도 그 금액의 몇 %(전에는 '의' 가 없으면 못 읽었다)
    if (base.money && /(?:원|억|만|천)\s*\d+(?:\.\d+)?\s*(?:%|퍼센트|프로)\s*(?:는|은|이면|면|이|가)?\s*(?:얼마|몇|계산)/.test(t)) return { op: 'percent-of', base: base.n, pct, money: true }
    return null
  }
  // 3. 네 가지 셈 — 'A 곱하기 B' 꼴 하나만(앞뒤에 다른 말이 없을 때)
  const ar = new RegExp(`^(${NUM})\\s*(?:에|에서|을|를)?\\s*(더하기|플러스|\\+|빼기|마이너스|-|곱하기|[xX×*]|나누기|÷|/)\\s*(${NUM})\\s*(?:은|는|하면|이면|=)?\\s*(?:얼마|몇|뭐)?\\s*(?:야|지|예요|인가요|니)?\\??$`).exec(t)
  if (ar) {
    const a = numOf(ar[1])
    const b = numOf(ar[3])
    const sign = SIGN[ar[2]]
    if (!a || !b || !sign || (sign === '÷' && b.n === 0)) return null
    // 기호로 쓴 셈은 띄어 썼을 때만 — '20261001-0001'(번호) · '010-1234-5678' · '12/15'(날짜)는 셈이 아니다. 0 으로 시작하는 수도 번호다
    const symbolic = !/[가-힣]/.test(ar[2])
    if (symbolic && !new RegExp(`\\s${ar[2].replace(/[*+/]/g, '\\$&')}\\s`).test(t)) return null
    if (/^0\d/.test(ar[1].trim()) || /^0\d/.test(ar[3].trim())) return null
    // 곱하기 · 나누기는 한쪽만 돈일 때 돈(돈 × 돈은 뜻이 없다)
    const money2 = sign === '+' || sign === '-' ? a.money || b.money : a.money !== b.money
    return { op: 'arith', a: a.n, b: b.n, sign, money: money2 }
  }
  // 'A를 12개월로 나누면' · 'A를 3명이서 나누면'
  const div = new RegExp(`^(${NUM})\\s*(?:을|를)?\\s*(\\d{1,4})\\s*(?:개월|달|명|회|번|개|등분|주|일)?\\s*(?:으로|로|이서|이)\\s*나누면\\s*(?:얼마|몇)?\\s*(?:야|지|예요|인가요|씩이야|씩)?\\??$`).exec(t)
  if (div) {
    const a = numOf(div[1])
    const b = Number(div[2])
    if (a && b > 0) return { op: 'arith', a: a.n, b, sign: '÷', money: a.money }
  }
  return null
}

const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`
const plain = (n: number) => (Number.isInteger(n) ? n.toLocaleString('ko-KR') : (Math.round(n * 100) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 }))
const val = (n: number, money: boolean) => (money ? won(n) : plain(n))
const pctText = (p: number) => `${plain(p)}%`

/** 셈 한 장 — 답은 머리 글에, 풀이는 줄마다 */
export function mathResult(cmd: MathCommand): CommandResult {
  const base: Pick<CommandResult, 'kind' | 'ok' | 'heard' | 'links' | 'aiText'> = { kind: 'math', ok: true, heard: ['셈'], links: [], aiText: '' }
  if (cmd.op === 'vat-add') {
    const tax = Math.round(cmd.base * 0.1)
    return { ...base, title: `부가세를 더하면 ${won(cmd.base + tax)}`, rows: [{ label: '공급가액', value: won(cmd.base) }, { label: '부가세 10%', value: won(tax) }, { label: '합계', value: won(cmd.base + tax), strong: true }], notes: ['부가세 10% 기준이에요'] }
  }
  if (cmd.op === 'vat-split') {
    const supply = Math.round(cmd.base / 1.1)
    return { ...base, title: `부가세를 빼면 ${won(supply)}`, rows: [{ label: '합계(부가세 포함)', value: won(cmd.base) }, { label: '공급가액', value: won(supply), strong: true }, { label: '부가세', value: won(cmd.base - supply) }], notes: ['부가세 10% 기준이에요 — 합계 ÷ 1.1'] }
  }
  if (cmd.op === 'vat-of') {
    const tax = Math.round(cmd.base * 0.1)
    const inner = cmd.base - Math.round(cmd.base / 1.1)
    return { ...base, title: `부가세는 ${won(tax)}`, rows: [{ label: '공급가액이 이 금액이면', value: `부가세 ${won(tax)} · 합계 ${won(cmd.base + tax)}`, strong: true }, { label: '부가세가 이미 들어 있는 금액이면', value: `부가세 ${won(inner)} · 공급가액 ${won(cmd.base - inner)}` }], notes: ['부가세 10% 기준이에요'] }
  }
  if (cmd.op === 'ratio') {
    const p = (cmd.part / cmd.whole) * 100
    return { ...base, title: `${pctText(Math.round(p * 10) / 10)}`, rows: [{ label: '셈', value: `${plain(cmd.part)} ÷ ${plain(cmd.whole)} × 100`, strong: true }], notes: [] }
  }
  if (cmd.op === 'arith') {
    const r = cmd.sign === '+' ? cmd.a + cmd.b : cmd.sign === '-' ? cmd.a - cmd.b : cmd.sign === '×' ? cmd.a * cmd.b : cmd.a / cmd.b
    return { ...base, title: `${val(r, cmd.money)}`, rows: [{ label: '셈', value: `${plain(cmd.a)} ${cmd.sign} ${plain(cmd.b)}`, strong: true }], notes: [] }
  }
  // 퍼센트 세 가지 — 의 · 빼면 · 더하면
  const part = (cmd.base * cmd.pct) / 100
  if (cmd.op === 'percent-of') {
    return { ...base, title: `${val(cmd.base, cmd.money)}의 ${pctText(cmd.pct)}는 ${val(part, cmd.money)}`, rows: [{ label: '나머지', value: val(cmd.base - part, cmd.money) }], notes: [] }
  }
  const off = cmd.op === 'percent-off'
  const out = off ? cmd.base - part : cmd.base + part
  return {
    ...base,
    title: `${pctText(cmd.pct)}를 ${off ? '빼면' : '더하면'} ${val(out, cmd.money)}`,
    rows: [{ label: '원래', value: val(cmd.base, cmd.money) }, { label: pctText(cmd.pct), value: val(part, cmd.money) }, { label: off ? '뺀 값' : '더한 값', value: val(out, cmd.money), strong: true }],
    notes: [],
  }
}
