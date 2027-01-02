/**
 * D-1132 1주일치에 쓸 주제 셋 — 직접 고른 것 → (구독 고객 · 팀장) 내 고객이 물은 것 · 내 분야 → 없으면 [](예전 고정 주제 다섯에서).
 *  - 다 읽기 전에는 ready 가 아니다 — 1.5초 안에 못 읽으면 있는 것만으로 정하고, 이 화면에 있는 동안 저절로 바꾸지 않는다(누르려는 순간 주제가 바뀌지 않게).
 *  - 업체는 이 작업공간 것만 읽는다(주제 이름과 곳 수만).
 */
import { useEffect, useMemo, useState } from 'react'
import { listClients } from '../../services/clientOpsService'
import { useBrandProfile } from '../../services/brandProfile'
import { askedByClients, myFields, myTopics, type AskedCount, type MyTopic } from '../../services/marketing/myTopics'
import { autoWeekTopics, type WeekTopic } from '../../services/marketing/weekTopics'
import type { WeekPick } from '../../services/marketing/weekPick'
import { newsTopics } from '../../services/yearNews'

const WAIT_MS = 1500
const OWNER_FIELDS = ['gov_money', 'corp', 'tax', 'hr']
const NONE: readonly AskedCount[] = []
const NO_HOME: readonly MyTopic[] = []
/** 본업 주제 다섯과 같은 수 */
const HOME_MAX = 5

export interface WeekTopicsNow {
  /** 본업 자리에 쓸 주제 — [] 면 예전 고정 주제에서 */
  list: WeekTopic[]
  asked: readonly AskedCount[]
  /** 고를 수 있는 주제(내 고객이 물은 것 · 내 분야 먼저) */
  choices: MyTopic[]
  picked: boolean
  /** '우리 본업 주제' 다섯 대신 보일 내 분야 주제 — 분야를 아는 구독 고객 · 팀장인데 정부 돈 일은 하지 않을 때만(아니면 []) */
  home: readonly MyTopic[]
  ready: boolean
}

export function useWeekTopics(opts: { workspaceId: string | null; today: string; start: string; customer: boolean; interests: readonly string[]; prefsReady: boolean; pick: WeekPick | undefined }): WeekTopicsNow {
  const { workspaceId, today, start, customer, interests, prefsReady, pick } = opts
  const brand = useBrandProfile()
  const [read, setRead] = useState<{ ws: string | null; asked: readonly AskedCount[] } | null>(null)
  const [late, setLate] = useState(false)
  useEffect(() => {
    let alive = true
    setLate(false)
    const t = window.setTimeout(() => alive && setLate(true), WAIT_MS)
    void listClients(workspaceId)
      .then((list) => alive && setRead({ ws: workspaceId, asked: askedByClients(list) }))
      .catch(() => alive && setRead({ ws: workspaceId, asked: NONE }))
    return () => {
      alive = false
      window.clearTimeout(t)
    }
  }, [workspaceId])
  const asked = read && read.ws === workspaceId ? read.asked : null
  const p = brand.profile
  const field = customer ? [p.specialties, p.industry].filter(Boolean).join(' · ') : ''
  const known = asked !== null && prefsReady && (!customer || (brand.loaded && brand.workspaceId === workspaceId))
  const ids = interests.join('|')
  /** 한 번 정한 것은 그대로 — 분야를 바꿔 고르면(ids) 다시 */
  const [fixed, setFixed] = useState<{ key: string; auto: WeekTopic[]; choices: MyTopic[]; asked: readonly AskedCount[]; home: readonly MyTopic[] } | null>(null)
  const key = `${workspaceId ?? ''}|${start}|${ids}|${field}`
  useEffect(() => {
    if (fixed?.key === key || !(known || late)) return
    const list = ids ? ids.split('|') : []
    const fields = customer ? myFields(list, field) : OWNER_FIELDS
    const news = newsTopics(today, fields, true)
    const choicesOf = (n: typeof news) => myTopics({ asked: asked ?? NONE, interests: customer ? list : [], field, news: n.map((x) => ({ topic: x.topic, short: `올해 ${x.name}` })) })
    setFixed({
      key,
      asked: asked ?? NONE,
      // 대표 계정은 예전 차례 그대로(고정 주제 다섯 — 이번 주 새 공고가 많은 순)
      auto: customer ? autoWeekTopics({ start, asked: asked ?? NONE, interests: list, field, news: news.map((n) => n.topic) }) : [],
      choices: choicesOf(news),
      // 정부 돈 일을 하지 않는 분의 [더 보기] — 올해 소식은 하나만(다섯 자리를 다 차지하지 않게)
      home: customer && fields.length > 0 && !fields.includes('gov_money') ? choicesOf(news.slice(0, 1)).slice(0, HOME_MAX) : NO_HOME,
    })
  }, [fixed, key, known, late, asked, ids, field, customer, start, today])
  const now = fixed?.key === key ? fixed : null
  const mine = pick && pick.start === start ? pick.topics.join('\n') : ''
  return useMemo(
    () => ({
      list: mine ? mine.split('\n').map((topic): WeekTopic => ({ topic, from: 'mine' })) : (now?.auto ?? []),
      asked: now?.asked ?? NONE,
      choices: now?.choices ?? [],
      picked: !!mine,
      home: now?.home ?? NO_HOME,
      ready: !!now,
    }),
    [mine, now],
  )
}
