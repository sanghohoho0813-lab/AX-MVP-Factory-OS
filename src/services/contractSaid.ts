/**
 * D-1063 '계약하기로 했어' — 들은 말에서 계약 이야기를 읽는다(기록 판 · 약속 결과 창이 같이 쓴다).
 *
 * 예전에는 '한솔테크 300만 원에 계약하기로 했어 계약할 때 절반' 이라고 말하거나 약속 결과 창에 적어도 메모만 남고,
 * 영업 보드에서 그 업체를 다시 찾아 계약 완료 창을 열고 같은 금액을 다시 적어야 했다.
 *  - 저절로 계약으로 바꾸지 않는다 — 계약 완료 창으로 가는 단추와 '들은 금액' 만 채워 둔다(저장은 사람이)
 *  - 고민 중 · 안 하기로 · 다른 곳과 · 재계약 · 계약이 끝나는 이야기는 아니다(헷갈리면 읽지 않는다)
 *  - 금액은 그 말에 하나뿐일 때만(매출 · 대출 같은 다른 돈 · 매달 얼마씩은 읽지 않는다)
 * 순수 함수.
 */
import { moneyOf } from './command/spoken'
import { halfLines } from './contractWork'
import type { ContractCloseDraft } from './salesContract'

export interface ContractSaid {
  /** 원 — 또렷하지 않으면 null */
  amount: number | null
  /** 계약할 때 절반 · 마칠 때 절반 */
  half: boolean
  /** 계약하는 날이 앞날이라고 말했나('다음 달에 · 1월 5일에') */
  later: boolean
}

const AGREED = /계약(?:서)?(?:을|를|은)?\s*(?:진행\s*)?(?:하기로|쓰기로|체결하기로)\s*(?:했|함|하셨|됐|결정|정했)|계약(?:을|은)?\s*(?:진행\s*)?(?:하재|하자(?:고|네|셔|신다)|한대|한다고|하신대|하신다고|하시재|하시겠대|하시겠다고|하겠대|하겠다고|하시기로|할게요?래)/
const NOT = /(?:안|못)\s*(?:하|한)|않|말자|말기로|보류|취소|미루|미뤄|고민|생각해|생각\s*중|검토|알아보|비교|재계약|가계약|연장|계약\s*(?:기간|만료|끝|종료|해지)|다른\s*(?:곳|데|업체|회사|컨설|분)|경쟁|어렵|부담|싸면|깎|하면|되면|나오면|받으면|통과/
const LATER = /다음\s*(?:주|달|번|미팅|해)|다다음|담주|내일|모레|글피|내년|이번\s*주|이달\s*(?:말|안)|월말|연말|연초|\d{1,2}\s*월|\d{1,2}\s*일|[월화수목금토일]요일|\d{1,2}\s*\/\s*\d{1,2}|때\s|뒤에|후에|중에/
const HALF = /절반|반반|반\s*씩|반은|50\s*(?:%|퍼센트|프로)/
/** 계약 금액이 아닌 돈 앞에 오는 말 */
const OTHER_MONEY = /(?:매출|이익|순이익|대출|자금|부채|급여|월급|연봉|지원금|장려금|가지급금|보증금|월세|세금|보험료?|납입)[은는이가을를도]?\s*(?:약\s*|한\s*)?$/
const EACH = /(?:월|매달|매월|한\s*달에?|달마다)\s*$/

/** 마침표 · 쉼표 · 이음말로 끊은 마디 */
const parts = (t: string): string[] => t.split(/[.!?\n;]+|,\s+/).map((x) => x.trim()).filter(Boolean)

export function contractSaid(text: string): ContractSaid | null {
  const t = String(text ?? '').replace(/[ \t]+/g, ' ').trim()
  if (!t || t.length > 2000) return null
  const all = parts(t)
  const at = all.findIndex((p) => AGREED.test(p))
  if (at < 0) return null
  const said = all[at]
  // 그 마디와 바로 뒤 마디에 물리는 말('하기로 했다가 취소')이 있으면 읽지 않는다
  if (NOT.test(said) || /하기로\s*했(?:다가|었)/.test(said) || (all[at + 1] && /취소|보류|안\s*하|못\s*하|않/.test(all[at + 1]))) return null
  // 금액 — 계약 마디에 하나 · 없으면 바로 앞뒤 마디에 하나
  const pick = (p: string | undefined): number | null => {
    if (!p) return null
    const found = moneyOf(p).filter((m) => !OTHER_MONEY.test(p.slice(0, m.at)))
    if (found.length !== 1) return null
    const m = found[0]
    if (EACH.test(p.slice(0, m.at)) || /^\s*씩/.test(p.slice(m.at + m.raw.length))) return null
    return m.won >= 10_000 && m.won <= 10_000_000_000 ? m.won : null
  }
  const near = [all[at], all[at + 1], all[at - 1]]
  const amount = pick(near[0]) ?? (moneyOf(near[0]).length ? null : (pick(near[1]) ?? pick(near[2])))
  return { amount, half: near.some((p) => !!p && HALF.test(p)), later: LATER.test(said) }
}

/** 들은 조건 한 줄 — '300만원 · 계약할 때 절반 · 마칠 때 절반' */
export function contractSaidText(s: ContractSaid): string {
  const money = s.amount ? `${s.amount % 10_000 === 0 ? `${(s.amount / 10_000).toLocaleString('ko-KR')}만원` : `${s.amount.toLocaleString('ko-KR')}원`}` : ''
  return [money, s.half ? '계약할 때 절반 · 마칠 때 절반' : ''].filter(Boolean).join(' · ')
}

/** 계약 완료 창 주소 — 들은 금액 · 나눠 받기를 같이 넘긴다(창이 빈 칸일 때만 채운다) */
export function contractClosePath(clientId: string, s: ContractSaid | null = null): string {
  const q = new URLSearchParams({ close: clientId })
  if (s?.amount) q.set('amt', String(s.amount))
  if (s?.half) q.set('half', '1')
  return `/sales/board?${q.toString()}`
}

/** 창을 연 때 채워 둘 것 — 제안서 · 예상 수수료로 이미 채운 금액은 그대로 둔다 */
export function withSaidTerms(d: ContractCloseDraft, amt: string | null, half: boolean): ContractCloseDraft {
  const won = /^\d{4,11}$/.test(amt ?? '') ? Number(amt) : 0
  if (d.more || !won || d.lines.some((l) => (l.amount ?? 0) > 0)) return d
  const [first, ...rest] = d.lines
  if (!first || first.monthly) return d
  // 여러 일을 제안했는데 금액을 하나만 들었으면 어느 일의 돈인지 모른다 — 채우지 않고 알리기만
  const said = `말씀하신 금액 ${contractSaidText({ amount: won, half, later: false })}`
  if (rest.length) return { ...d, notes: [...(d.notes ?? []), `${said} — 어느 일의 돈인지 골라 적어 주세요.`] }
  const lines = [{ ...first, amount: won }]
  return {
    ...d,
    lines: half ? halfLines(lines) : lines,
    ...(half ? { half: true, whole: lines } : {}),
    notes: [...(d.notes ?? []), `${said} — 넣어 두었어요. 맞는지 확인하세요.`],
  }
}
