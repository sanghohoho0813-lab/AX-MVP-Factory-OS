/**
 * D-1024 무엇에 대해 쓸까요 — 내 고객이 물은 것 먼저 · 그다음 내 분야.
 *
 * 예전에는 [먼저 내 채널을 알려 주세요] 에서 '정부 돈' 을 고르고 분야를 적어도, 글 · 대본 화면이 내미는 주제는 누구에게나 같은 셋(정관정비 · 미처분이익잉여금 · 가업승계)이었다.
 * 그리고 상담에서 고객이 실제로 묻는 것은 업체 기록에 다 있는데 글 쓰는 곳에서는 아무도 몰랐다.
 *  - 업체 기록에서 읽는 것은 **주제 이름과 곳 수뿐**이다 — 회사 · 사람 이름 · 남긴 말 · 메모 글은 가져오지 않는다(고객 사례를 쓰는 길은 clientCase 하나).
 *  - 한 곳뿐인 것은 수를 말하지 않고 AI 에도 보내지 않는다(누구 이야기인지 짚이지 않게).
 *  - 주제 이름은 영업 관리 › 전략 목록 그대로(salesStrategyTopics) — 그 목록에 없는 분야(마케팅 · 경기 …)만 '이번 주 뜨는 주제' 의 이름으로 더한다.
 *  - 대표 계정은 전략 탭 차례 그대로(D-602) — 고객이 물은 것만 앞에 온다.
 *  - D-1079 1 ~ 3월에는 '올해 달라진 것'(yearNews — 공식 문서로 확인한 사실) 하나를 처음 보이는 셋 안에 · 나머지는 그 바로 뒤에.
 * 규칙 계산이다(AI 아님).
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { particle } from '../../lib/josa'
import { askedTopics, pickedTopics, topicsIn } from '../askedTopics'
import { strategyTopicKey, strategyTopicNames } from '../salesStrategyTopics'
import { INTEREST_GROUPS } from './interests'
import { TOPIC_BY_ID } from './radarPlaybook'

export interface AskedCount {
  /** 주제 칸에 들어가는 이름(전략 목록 그대로) */
  topic: string
  /** 짧은 이름 — 업체 기록에 적힌 말(가지급금 · 정책자금) */
  short: string
  /** 관심 주제로 적혀 있는(고민 · 들은 사정 · 관심 분야) 업체 수 */
  count: number
  /** 그중 고민 · 남긴 말에 그 이야기가 적힌 업체 수 — 글에 '고객이 말했다' 고 쓸 수 있는 것은 이것뿐(관심 분야 칸은 자료 분석이 채우기도 한다) */
  heard: number
}

/** 관심사 이름 가운데 전략 목록의 낱말과 다르게 부르는 것 */
const SAME_AS: Record<string, string> = {
  절세: '법인세/소득세 절세 구조 검토',
  법인세: '법인세/소득세 절세 구조 검토',
  종소세: '법인세/소득세 절세 구조 검토',
  주식이동: '지분구조 정리',
}
const SHORT_OF: Record<string, string> = { '법인세/소득세 절세 구조 검토': '절세', '지분구조 정리': '지분 정리' }

const byKey = (() => {
  let map: Map<string, string> | null = null
  return () => (map ??= new Map(strategyTopicNames().map((n) => [strategyTopicKey(n), n])))
})()

/** 관심사 · 물어본 것 이름 → 주제 이름. 모르는 이름이면 null(주제를 지어내지 않는다) */
export function topicOfInterest(name: string): string | null {
  const n = name.trim()
  if (!n) return null
  return SAME_AS[n] ?? byKey().get(strategyTopicKey(n)) ?? null
}

/** 내 고객의 관심 주제 — 업체마다 한 번 · 고민으로 말한 곳이 많은 차례 → 적힌 곳이 많은 차례 → 최근에 등록한 업체 것 */
export function askedByClients(records: readonly ClientOpsRecord[]): AskedCount[] {
  const out = new Map<string, AskedCount & { last: string }>()
  for (const r of records) {
    if (r.archivedAt) continue
    const mine = new Map<string, string>()
    for (const name of [...askedTopics(r), ...(r.sales?.interests ?? [])]) {
      const topic = topicOfInterest(name)
      if (topic && !mine.has(topic)) mine.set(topic, SHORT_OF[topic] ?? name.trim())
    }
    const heard = new Set([...topicsIn(r.sales?.concern ?? ''), ...pickedTopics(r.sales?.asked)].map(topicOfInterest))
    for (const [topic, short] of mine) {
      const had = out.get(topic)
      const said = heard.has(topic) ? 1 : 0
      if (had) {
        had.count += 1
        had.heard += said
        if (r.createdAt > had.last) had.last = r.createdAt
      } else out.set(topic, { topic, short, count: 1, heard: said, last: r.createdAt })
    }
  }
  return [...out.values()]
    .sort((a, b) => b.heard - a.heard || b.count - a.count || b.last.localeCompare(a.last))
    .map(({ topic, short, count, heard }) => ({ topic, short, count, heard }))
}

/** 관심 분야 묶음마다 먼저 보일 주제(전략 목록의 이름) — 없는 분야는 뜨는 주제 이름으로 */
const GROUP_TOPICS: Record<string, readonly RegExp[]> = {
  gov_money: [/정책자금/, /고용지원금/, /정부지원사업/, /대환대출/, /수출바우처/, /정부과제/],
  tax: [/절세 구조/, /세무조사/, /신고 전/, /통합고용세액공제/, /투자세액공제/, /연구인력개발비/],
  corp: [/법인전환/, /가업승계/, /가지급금/, /정관/, /이익잉여금/, /임원퇴직금/, /지분구조/, /이익소각/, /배당/],
  cert: [/벤처/, /연구소/, /이노비즈/, /^ISO/, /특허/, /소재·부품/],
  hr: [/청년고용/, /고용지원금/, /임금체계/, /4대보험/, /통합고용세액공제/, /복지기금/],
  finance: [/대환대출/, /가수금/, /가지급금/],
}

/** 적어 둔 업종 · 전문 글에서 분야를 읽는다 — 관심 분야를 고르지 않은 사람에게도 */
const FIELD_WORDS: readonly [string, RegExp][] = [
  ['gov_money', /정책\s*자금|(?<!고용\s?)지원\s*금|지원\s*사업|보조금|정부\s*(?:돈|지원|과제)/],
  ['tax', /세무|세금|절세|기장|회계/],
  ['corp', /승계|법인\s*(?:전환|설립|컨설팅)|정관|지분|주식/],
  ['cert', /인증|벤처|연구소|이노비즈|메인비즈|ISO|특허/i],
  ['hr', /노무|인사(?!이트)|채용|고용|급여/],
  ['finance', /재무|자금\s*조달|대출|금융/],
  ['growth', /마케팅|브랜딩|영업|창업|사업\s*전략|경영\s*전략/],
  ['automation', /자동화|AX/],
  ['ai_tools', /\bAI\b|인공지능|챗\s*GPT|ChatGPT/i],
]

export function fieldsIn(text: string): string[] {
  return FIELD_WORDS.map(([id, re]) => ({ id, at: text.search(re) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.id)
}

/** 묶음 하나의 주제 이름 */
function topicsOfGroup(id: string, names: readonly string[]): string[] {
  const own = (GROUP_TOPICS[id] ?? []).map((re) => names.find((n) => re.test(n))).filter((n): n is string => !!n)
  if (own.length) return own
  return (INTEREST_GROUPS.find((g) => g.id === id)?.topics ?? []).map((t) => TOPIC_BY_ID.get(t)?.label ?? '').filter((t) => t && !/(?<![A-Za-z])AX(?![A-Za-z])/.test(t))
}

/** 분야를 돌아가며 하나씩 — 두 분야를 골랐으면 앞의 셋 안에 둘 다 */
function byFields(ids: readonly string[], names: readonly string[]): string[] {
  const lists = ids.map((id) => topicsOfGroup(id, names))
  const out: string[] = []
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i += 1) for (const l of lists) if (l[i] && !out.includes(l[i])) out.push(l[i])
  return out
}

/** 분야 묶음 → 주제 이름(1주일치가 주마다 돌아가며 쓴다) */
export const fieldTopics = (fields: readonly string[]): string[] => byFields(fields, strategyTopicNames())

/**
 * D-630 접힌 칩의 짧은 이름 — 긴 주제 이름('정관정비 및 임원보수 규정')의 첫 낱말('정관정비').
 * 첫 낱말이 한 글자이면 온전한 이름 그대로.
 */
export function shortTopic(topic: string): string {
  const first = topic.trim().split(/\s+/)[0] ?? ''
  return first.length >= 2 && first.length < topic.trim().length ? first : topic
}

/** 여러 주제를 나란히 보일 때의 이름 — 목록에 있는 것만 짧게, 겹치면 온전한 이름(직접 적은 글은 그대로) */
export function topicLabels(topics: readonly string[], known: readonly MyTopic[]): string[] {
  const short = topics.map((t) => {
    const k = known.find((x) => x.topic === t)
    return k ? (k.short ?? shortTopic(t)) : t
  })
  return short.map((s, i) => (short.indexOf(s) === short.lastIndexOf(s) ? s : topics[i]))
}

export interface MyTopic {
  topic: string
  short?: string
  /** 물은 업체 수(내 고객이 물은 주제만) */
  asked?: number
}

/** 올해 달라진 것 하나가 놓이는 자리 — 처음 보이는 셋의 맨 끝 */
const NEWS_AT = 2

/** 앞에 올리는 '고객이 물은 것' 의 수 — 처음 보이는 셋에 내 분야도 하나는 남게 */
export const ASKED_FIRST = 2

/** 우리 분야 주제 목록 — 고객이 물은 것(많이 물은 둘) → 내가 고른 · 적은 분야 → 나머지(물은 것이 더 있으면 그 자리에 표시) */
export function myTopics(input: { asked?: readonly AskedCount[]; interests?: readonly string[]; field?: string; news?: readonly { topic: string; short: string }[] }): MyTopic[] {
  const names = strategyTopicNames()
  const asked = input.asked ?? []
  const count = new Map(asked.map((a) => [a.topic, a]))
  const fields = myFields(input.interests, input.field)
  const order = [...new Set([...asked.slice(0, ASKED_FIRST).map((a) => a.topic), ...byFields(fields, names), ...asked.map((a) => a.topic), ...names])]
  const list = order.map((topic): MyTopic => {
    const a = count.get(topic)
    return a ? { topic, short: a.short, asked: a.count } : { topic }
  })
  return [...list.slice(0, NEWS_AT), ...(input.news ?? []).map((n) => ({ topic: n.topic, short: n.short })), ...list.slice(NEWS_AT)]
}
/** 관심 분야 고른 것 · 적은 글 → 분야 묶음 이름(올해 달라진 것을 고를 때도 같은 차례) */
export const myFields = (interests: readonly string[] = [], field = ''): string[] => [...new Set([...interests.filter((id) => INTEREST_GROUPS.some((g) => g.id === id)), ...fieldsIn(field)])]

/** 고른 주제 아래 한 줄 — 관심 있는 고객이 없으면 ''. useFact: 이 사실을 글 쓰는 AI 에도 보내는가 */
export function askedLine(a: AskedCount | undefined, useFact = false): string {
  if (!a) return ''
  if (a.heard >= 2 && a.heard === a.count) return `내 고객 ${a.heard}곳이 고민으로 말한 주제예요${useFact ? ' — 이 사실도 글에 써요' : ''}.`
  if (a.heard >= 2 && useFact) return `내 고객 ${a.count}곳의 관심 주제예요 — 고민으로 말한 ${a.heard}곳은 글에도 써요.`
  return a.count >= 2 ? `내 고객 ${a.count}곳의 관심 주제예요.` : '내 고객의 관심 주제예요.'
}

/** 글에 쓸 수 있는 사실 한 줄(주제 이름과 곳 수뿐) — 고민으로 말한 곳이 둘부터. 한 곳이면 '' */
export function askedFact(a: AskedCount | undefined): string {
  return a && a.heard >= 2 ? `'${a.short}'${particle(a.short, '을/를')} 고민으로 말한 고객이 ${a.heard}곳 있다(회사 · 사람 이름은 쓰지 않는다)` : ''
}
