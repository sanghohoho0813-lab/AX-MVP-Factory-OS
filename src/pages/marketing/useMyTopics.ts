/**
 * D-1024 글 · 대본 화면의 주제 칩 — 내 고객의 관심 주제 → 내 분야 → 나머지(services/marketing/myTopics).
 *  - 다 읽기 전에는 칩을 그리지 않는다(누르려는 순간 자리가 바뀌지 않게) — 1.5초 안에 못 읽으면 예전 차례 그대로 그리고 그 뒤로 바꾸지 않는다.
 *  - D-1115 주제가 제도 이야기면 확인해 둔 기준(ruleFacts — 특허 연차료 · 인증 유효기간 · 신고일)을 글 쓰는 AI 에 같이 보낸다. 올해 달라진 것이 먼저.
 *  - 업체는 이 작업공간 것만 읽는다(읽기만 · 이름 · 메모는 쓰지 않는다).
 */
import { useEffect, useMemo, useState } from 'react'
import { listClients } from '../../services/clientOpsService'
import { useBrandProfile } from '../../services/brandProfile'
import { askedByClients, askedFact, askedLine, myFields, myTopics, type AskedCount, type MyTopic } from '../../services/marketing/myTopics'
import { isMarketingCustomer } from '../../services/marketing/persona'
import { newsFactText, newsOfTopic, newsSource, newsTopics } from '../../services/yearNews'
import { loadTopicRules, topicRule } from '../../services/marketing/topicFacts'
import { readWeekTopics, topicChips, type TopicChip } from '../../services/marketing/quickStart'

const WAIT_MS = 1500
/** 대표 계정의 분야 — 전략 탭 차례에서 먼저 다루는 것 */
const OWNER_FIELDS = ['gov_money', 'corp', 'tax', 'hr']

export function useMyTopics(workspaceId: string | null, today: string, prefs: { interests?: readonly string[] }, prefsLoaded: boolean, topic: string) {
  const brand = useBrandProfile()
  const customer = isMarketingCustomer()
  const [asked, setAsked] = useState<AskedCount[] | null>(null)
  const [late, setLate] = useState(false)
  useEffect(() => {
    let alive = true
    setAsked(null)
    setLate(false)
    const t = window.setTimeout(() => alive && setLate(true), WAIT_MS)
    void listClients(workspaceId)
      .then((list) => alive && setAsked(askedByClients(list)))
      .catch(() => alive && setAsked([]))
    return () => {
      alive = false
      window.clearTimeout(t)
    }
  }, [workspaceId])
  const known = asked !== null && prefsLoaded && (!customer || (brand.loaded && brand.workspaceId === workspaceId))
  const [shown, setShown] = useState<{ ws: string | null; list: MyTopic[] } | null>(null)
  useEffect(() => {
    // 한 번 그린 차례는 그 화면에 있는 동안 그대로 둔다
    if (shown?.ws === workspaceId) return
    const news = (fields: readonly string[]) => newsTopics(today, fields).map((n) => ({ topic: n.topic, short: `올해 ${n.name}` }))
    if (known) {
      const p = brand.profile
      const interests = customer ? (prefs.interests ?? []) : []
      const field = customer ? [p.specialties, p.industry].filter(Boolean).join(' · ') : ''
      setShown({ ws: workspaceId, list: myTopics({ asked, interests, field, news: news(customer ? myFields(interests, field) : OWNER_FIELDS) }) })
    } else if (late) setShown({ ws: workspaceId, list: myTopics({ news: news([]) }) })
  }, [known, late, workspaceId, shown, asked, prefs, brand.profile, customer, today])

  const list = shown?.ws === workspaceId ? shown.list : null
  const chips = useMemo<TopicChip[]>(() => topicChips(readWeekTopics(today), list ?? []), [today, list])
  const mine = useMemo(() => (asked ?? []).find((a) => a.topic === topic.trim()), [asked, topic])
  const news = useMemo(() => newsOfTopic(topic, today), [topic, today])
  // 적는 동안 글자마다 읽지 않게 잠깐 멈춘 뒤에 — 기준 표는 제도 낱말이 있을 때만 받는다
  const [, setRules] = useState(0)
  useEffect(() => {
    let alive = true
    const t = window.setTimeout(() => void loadTopicRules([topic], today).then((got) => alive && got && setRules((n) => n + 1)), 300)
    return () => {
      alive = false
      window.clearTimeout(t)
    }
  }, [topic, today])
  const basis = news ? null : topicRule(topic, today)
  return {
    chips,
    ready: list !== null,
    line: (ai: boolean) => [news ? `${news.lines[0]} — ${newsSource(news)}${ai ? '. 이 사실도 글에 써요.' : ''}` : '', basis && ai ? `확인해 둔 기준도 글에 써요 — ${basis.names[0]}${basis.names.length > 1 ? ` 외 ${basis.names.length - 1}` : ''}` : '', askedLine(mine, ai)].filter(Boolean).join(' '),
    fact: [news ? newsFactText(news) : '', basis ? basis.text : '', askedFact(mine)].filter(Boolean).join('\n'),
  }
}
