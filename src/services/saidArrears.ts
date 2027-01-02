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
  const said = t.replace(/^있다고 하심(?:\([^)]*\))?/, '')
  const tax = /세금|국세|지방세|부가세|소득세|법인세|종소세|원천세|재산세|세무서/.test(said)
  const ins = /보험|국민연금|건강|고용|산재|공단/.test(said)
  return { kind: tax && ins ? 'both' : tax ? 'tax' : ins ? 'insurance' : 'unknown' }
}
