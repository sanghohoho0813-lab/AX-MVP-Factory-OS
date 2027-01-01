/**
 * 맞춤 추천 판정 이름표 (D-190) — clientInsights 가 다시 내보낸다.
 * D-479 AI 지시문 묶음(builders)이 이 이름표 하나 때문에 판정 엔진 전체(정책자금 · 인증 · 절세 …)를 받던 것을 떼어 냄. 값은 그대로.
 */
export type InsightTone = 'good' | 'maybe' | 'done' | 'need' | 'no'

export const INSIGHT_TONE_LABEL: Record<InsightTone, string> = {
  good: '가능성 높음',
  maybe: '검토해 볼 만함',
  done: '분석 있음',
  need: '정보가 더 필요해요',
  no: '지금은 어려움',
}

/**
 * 받을 자료를 부탁할 판정인가 — 정보가 더 필요하거나, 대표님 말씀으로만 나온 추천(D-1009 — 아직 서류로 확인하지 않은 것).
 * 추천이 됐다고 요청 문구 · 진단서 · 대본의 '받을 자료' 에서 빠지지 않게, 받을 것을 고르는 곳은 모두 이 한 줄을 쓴다.
 * D-1111 먼저 꺼내지 않는 판정(quiet — 음식점의 연구소)의 자료는 부탁하지 않는다.
 */
export const needsDocs = (i: { tone: InsightTone; heard?: string; quiet?: boolean }): boolean => (i.tone === 'need' && !i.quiet) || !!i.heard
