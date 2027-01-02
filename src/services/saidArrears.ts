/**
 * D-1123 대표님 말씀을 적어 두는 칸 이름 — 여쭙는 쪽(askFacts)과 읽는 쪽(policyEvidence)이 같이 쓴다. 아무것도 들여오지 않는다.
 */
export const ARREARS_LABEL = '밀린 세금 · 보험료'
export const LOAN_LABEL = '쓰고 있는 정책자금 · 대출'

/** 칸의 글 → 무엇이 밀렸나. 어느 것인지 안 적었으면 both 로 보지 않고 '어느 것인지 모름'(unknown) */
export function saidArrears(text: string): { kind: 'none' | 'tax' | 'insurance' | 'both' | 'unknown' } | null {
  const t = text.trim()
  if (/^없다고/.test(t)) return { kind: 'none' }
  if (!/^있다고/.test(t)) return null
  // '부가세만 밀렸고 4대보험은 잘 내고 있어요' — 잘 내고 있다는 마디의 낱말은 밀린 것이 아니다
  const said = t
    .replace(/^있다고 하심(?:\([^)]*\))?/, '')
    .split(/(?:고요?|는데요?|지만|[,./·])\s+/)
    .filter((s) => !/없|안\s*밀|밀리지\s*않|잘\s*내|다\s*(?:냈|내)|완납|정상/.test(s) || /못\s*(?:냈|내)/.test(s))
    .join(' ')
  const tax = /세금|국세|지방세|부가세|소득세|법인세|종소세|원천세|재산세|세무서/.test(said)
  const ins = /보험|국민연금|건강|고용|산재|공단/.test(said)
  return { kind: tax && ins ? 'both' : tax ? 'tax' : ins ? 'insurance' : 'unknown' }
}

/** 그렇게 말씀하신 날 — '(1/5)' 에는 해가 없어 오늘에서 가장 가까운 지난 그날로 */
export function saidArrearsOn(text: string, today: string): string {
  const m = /하심\((\d{1,2})\/(\d{1,2})\)/.exec(text)
  if (!m) return ''
  const tail = `-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  const here = `${today.slice(0, 4)}${tail}`
  return here <= today ? here : `${Number(today.slice(0, 4)) - 1}${tail}`
}
