/**
 * D-1132 1주일치 글의 주제 셋 — 내 고객이 물은 것 · 내 분야에서.
 *
 * 예전에는 누가 눌러도 '정책자금 · 정부지원금 · 기업인증 · 정부지원사업 · 절세' 다섯 가운데 셋이었다 — 노무 · 세무 · 법인 컨설팅을 하는 구독 고객도
 * 정책자금 글 일주일치를 받았다. 다른 화면의 주제 칩(D-1024 myTopics)은 이미 내 분야 · 내 고객이 물은 것이 먼저인데 1주일치만 몰랐다.
 *  - 첫 자리는 내 고객이 물은 것(많이 물은 셋을 주마다 돌아가며) · 나머지는 내 분야에서 주마다 돌아가며 · 1 ~ 3월에는 '올해 달라진 것' 하나.
 *  - 아무것도 모르면(분야도 안 고르고 고객 기록도 없으면) 빈 목록 — 부른 쪽이 예전 다섯에서 고른다. 대표 계정은 예전 차례 그대로(D-348 대표가 정함).
 *  - 사람이 고른 주제(`WeekPick`)가 있으면 그 주에는 그것만.
 * 규칙 계산이다(AI 아님). 업체 기록에서 읽는 것은 주제 이름과 곳 수뿐(myTopics 와 같다).
 */
import { askedFact, fieldTopics, myFields, shortTopic, type AskedCount } from './myTopics'
import { customSource, type PackSource } from './contentPack'
import { WEEK_TOPIC_MAX } from './weekPick'

/** 물은 것 가운데 돌아가며 쓰는 수 */
const ASKED_TURN = 3

export interface WeekTopic {
  topic: string
  from: 'asked' | 'news' | 'field' | 'mine'
}

const weekNo = (start: string) => Math.floor(Date.parse(`${start}T00:00:00Z`) / (7 * 86400000))

/** 저절로 고르는 셋 — 아는 것이 없으면 [] */
export function autoWeekTopics(i: { start: string; asked?: readonly AskedCount[]; interests?: readonly string[]; field?: string; news?: readonly string[] }): WeekTopic[] {
  const turn = weekNo(i.start)
  const asked = (i.asked ?? []).map((a) => a.topic)
  const own = fieldTopics(myFields(i.interests, i.field))
  if (!asked.length && !own.length) return []
  const out: WeekTopic[] = []
  const add = (topic: string | undefined, from: WeekTopic['from']) => {
    if (topic && out.length < WEEK_TOPIC_MAX && !out.some((x) => x.topic === topic)) out.push({ topic, from })
  }
  const first = asked.slice(0, ASKED_TURN)
  if (first.length) add(first[turn % first.length], 'asked')
  const news = i.news ?? []
  const newsNow = news.length ? news[turn % news.length] : ''
  // '올해 정책자금' 을 쓰는 주에 '정책자금 점검' 까지 쓰지 않는다
  const near = (topic: string) => shortTopic(topic).split(/[/·]/).some((w) => w.length >= 3 && (newsNow.includes(w) || out.some((x) => x.topic.includes(w))))
  // 올해 달라진 것은 한 자리만 — 나머지 자리는 늘 찾는 내 분야
  const newsSeat = news.length ? 1 : 0
  const seats = WEEK_TOPIC_MAX - out.length - newsSeat
  const from = (turn * Math.max(1, seats)) % Math.max(1, own.length)
  for (let k = 0; k < own.length && out.length < WEEK_TOPIC_MAX - newsSeat; k += 1) if (!near(own[(from + k) % own.length])) add(own[(from + k) % own.length], 'field')
  if (newsSeat) add(newsNow, 'news')
  // 그래도 비면 물은 것 · 분야에서 채운다
  for (const t of asked) add(t, 'asked')
  for (const t of own) add(t, 'field')
  return out
}

/** 주제 → 글 재료. known: 고정 주제(정책자금 · 지원금 · 지원사업)면 이번 주 새 공고가 든 재료(부른 쪽) */
export function weekTopicSource(t: WeekTopic, asked: readonly AskedCount[], known: (topic: string) => PackSource | null): PackSource | null {
  const fixed = known(t.topic)
  // 고정 주제의 재료를 쓰되 이름은 고른 그대로(같은 이름이면 고정 주제 그 줄 — 담아 둔 묶음이 이어진다)
  const base = fixed ? (fixed.topic === t.topic ? fixed : { ...fixed, topic: t.topic, key: `custom:${t.topic}`, custom: true }) : customSource(t.topic)
  if (!base) return null
  const a = asked.find((x) => x.topic === t.topic)
  const fact = askedFact(a)
  const why =
    a && a.count >= 2
      ? `내 고객 ${a.count}곳의 관심 주제예요.`
      : t.from === 'news'
        ? '올해 바뀐 것이라 대표님들이 지금 찾는 주제예요.'
        : t.from === 'mine'
          ? '이번 주에 쓰려고 직접 고른 주제예요.'
          : '내가 하는 일의 주제예요.'
  return { ...base, why: fixed ? `${why} ${fixed.why}` : why, facts: fact ? [fact, ...base.facts].slice(0, 6) : base.facts }
}

/** 전략 목록의 이름 → 고정 주제 번호(이번 주 새 공고를 근거로 쓰는 것만) */
export const fixedIdOf = (topic: string): string =>
  /^정책자금/.test(topic) ? 'policy_fund' : /^(?:고용지원금|정부지원금)/.test(topic) ? 'sme_subsidy' : /^정부지원사업/.test(topic) ? 'grant_program' : ''
