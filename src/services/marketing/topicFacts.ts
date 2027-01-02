/**
 * D-1115 글 한 편의 사실 칸 — 올해 달라진 것(yearNews) + 그 주제에 걸린 확인한 기준(ruleFacts).
 *
 * 기준 표는 무거워서(고용지원금 · 직원 수 · 인증 · 총회 표를 모두 읽는다) 제도 낱말이 든 주제를 만났을 때만 받는다.
 * 받아 온 것은 이 탭이 기억해, 여러 글을 한꺼번에 쓰는 자료와 점검이 같은 사실로 잰다(AI 가 받은 숫자를 '사실 목록에 없는 숫자' 라고 하지 않게).
 */
import { RULE_WORDS } from '../aiAssist/ruleWords'
import { isCustomerAudience } from '../../config/customerAudience'
import { newsForWriting } from '../yearNews'

interface Kept {
  text: string
  names: string[]
}
const kept = new Map<string, Kept>()
/** 계정이 바뀌면 보낼 수 있는 기준이 다르다(구독 고객에게 닫힌 것) · 날이 바뀌면 신고일이 다르다 */
const keyOf = (topic: string, today: string): string => `${isCustomerAudience() ? 'c' : 'o'}|${today}|${topic.trim()}`
const wanted = (topic: string): boolean => RULE_WORDS.test(topic)

/** 주제의 기준을 받아 둔다 — 새로 받은 것이 있으면 true. 못 받아도 글 쓰는 일은 그대로 한다 */
export async function loadTopicRules(topics: readonly string[], today: string): Promise<boolean> {
  const need = [...new Set(topics.map((t) => t.trim()))].filter((t) => t && wanted(t) && !kept.has(keyOf(t, today)))
  if (!need.length) return false
  try {
    const { factsForWriting } = await import('../ruleFacts')
    const opts = { basic: isCustomerAudience() }
    for (const t of need) {
      const f = factsForWriting(t, today, opts)
      kept.set(keyOf(t, today), { text: f.text, names: f.sources.map((s) => s.name) })
    }
    return true
  } catch {
    return false
  }
}

/** 받아 둔 기준 — 아직 안 받았거나 없으면 null */
export function topicRule(topic: string, today: string): Kept | null {
  const got = kept.get(keyOf(topic, today))
  return got?.text ? got : null
}

/** 여러 글을 한꺼번에 쓰는 자료 · 점검의 사실 칸 */
export const topicFacts = (topic: string, today: string): string => [newsForWriting(topic, today), topicRule(topic, today)?.text ?? ''].filter(Boolean).join('\n')

/** 기준을 받은 뒤에 시작한다 — 느린 곳에서 글쓰기가 안 눌린 것처럼 보이지 않게 오래 기다리지 않는다 */
export async function afterTopicRules(topics: readonly string[], today: string, go: () => void): Promise<void> {
  await Promise.race([loadTopicRules(topics, today), new Promise((done) => setTimeout(done, 1500))])
  go()
}
