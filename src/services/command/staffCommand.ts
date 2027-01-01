/**
 * D-1108 직원 수가 늘면 챙길 것을 묻는 말 — '직원 5명 되면 뭐 달라져 · 30인 이상이면 뭐 해야 돼 · 한솔테크 직원 늘면 챙길 거 뭐야'.
 * 답은 `staffSteps` 표(법 조문으로 확인한 것) 그대로. 얼마 받는지 · 세금은 얼마인지 묻는 말은 받지 않는다(설계서 · 계산 길).
 */
const COUNT = /(?:(?:직원|사람|인원|근로자|상시\s*근로자)(?:\s*수)?(?:이|가)?\s*(\d{1,3})\s*(?:명|인)|(?<!\d)(\d{1,3})\s*인)\s*(?:이상|이|을|를)?\s*(?:이?\s*(?:되면|넘으면|넘어가면|이면|부터)|사업장)?/
const MORE = /(?:직원|사람|인원)(?:이|을|를|\s*수(?:가|를)?)?\s*(?:더\s*)?(?:늘면|늘어나면|늘리면|뽑으면|많아지면)/
const ASKS = /(?:뭐|뭘|무엇|어떤|뭐가).{0,8}(?:달라|바뀌|챙|의무|해야|적용|신고|생기|있)|(?:달라지는|바뀌는|챙길|챙겨야\s*할|의무|적용되는|해야\s*(?:하는|할))\s*(?:거|것|게|점)?\s*(?:뭐|알려|있)/
const NOT = /얼마|지원금|장려금|세금|공제|보험료|월급|급여|연봉|(?:넣어|적어|써|만들어|보내|계산해|뽑아)\s*(?:줘|주)|몇\s*(?:곳|명)|업체|고객|어디/

/** 군말 — 이것 말고 다른 낱말이 남으면 다른 물음이다('직원 5명 이상이면 퇴직금 의무 있어 · 직원 뽑으면 4대보험 뭐 신고해야 돼') */
const PLAIN = /회사|사업장|기업|이제|그럼|그러면|앞으로|새로|또|더|혹시|우리|저희|대표님?|사장님|법(?:으로|적으로)?|지켜야|할|것|거|게|점|일|있(?:어|나|을까|니|지|는)?|알려|줘|주세요|되나|돼|되지|되는|해|하는|하지|하나|야|지|요|은|는|이|가|을|를|에|도|의|부터|이상|되면|넘으면|넘어가면|이면|[?.!~,]/g

const ASKS_WHOLE = new RegExp(`(?:${ASKS.source})[가-힣]*`)

export interface StaffAsk {
  /** 말한 직원 수(없으면 0) */
  staff: number
  clientId?: string
}

export function staffAsk(text: string, named: readonly string[] = []): StaffAsk | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 6 || t.length > 45 || named.length > 1 || NOT.test(t) || !ASKS.test(t)) return null
  const m = COUNT.exec(t)
  const n = m && /되면|넘으면|넘어가면|이면|부터|이상|사업장/.test(m[0]) ? Number(m[1] ?? m[2]) : 0
  if (!n && !MORE.test(t)) return null
  const rest = named.length ? t.replace(/^\S+\s*/, '') : t
  if (rest.replace(COUNT, ' ').replace(MORE, ' ').replace(ASKS_WHOLE, ' ').replace(PLAIN, '').replace(/\s+/g, '').length > 0) return null
  return { staff: n, ...(named[0] ? { clientId: named[0] } : {}) }
}
