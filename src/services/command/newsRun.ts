/** D-1079 올해 달라진 것 한 장 — 글은 `yearNews` 표 그대로(새 사실을 짓지 않는다). 업체를 짚으면 그 업체에 해당되는 것과 보낼 문구. */
import type { ClientOpsRecord } from '../../types/clientOps'
import { greetRows, newsSeason } from '../greeting'
import { NEWS_CHECKED_ON, NEWS_YEAR, newsAt, newsNow, newsOf, newsSource, tellLine } from '../yearNews'
import { newsForClient } from '../fundNews'
import { newsHeard, type NewsAsk } from './newsCommand'
import { talkNews } from '../talkNews'
import type { CommandResult } from './types'

const TELL = { label: '고객에게 알리기', path: '/?greet=law' }

export function newsResult(ask: NewsAsk, today: string, client: ClientOpsRecord | null, sender = ''): CommandResult {
  const base = { kind: 'news', ok: true, heard: [newsHeard(ask)] }
  if (client) {
    const lines = newsForClient(client, today).map((id) => tellLine(id, client, today))
    const season = newsSeason(today)
    const text = season ? (greetRows([client], season, today, sender)[0]?.text ?? '') : ''
    // D-1087 보내는 글에는 쓰지 않는 것(승계 · 자기주식)은 만나서 할 말로 — 줄에만(보낼 문구 · AI 0)
    const talk = talkNews(client, today).filter((n) => n.id === 'succession' || n.id === 'treasury')
    const meet = talk.map((n) => ({ label: `만나서 · ${n.name}`, value: n.say }))
    return {
      ...base,
      title: lines.length + talk.length ? `${client.companyName}에 알려 드릴 것 ${lines.length + talk.length}가지예요` : `${client.companyName}에 해당되는 것은 찾지 못했어요`,
      heard: [client.companyName, newsHeard(ask)],
      rows: [...(text ? [] : lines.map((l) => ({ label: l.split(' — ')[0], value: l.split(' — ').slice(1).join(' — ') }))), ...meet],
      ...(text ? { texts: [{ title: '보낼 문구', body: text }] } : {}),
      notes: ['회사 정보의 직원 수 · 업종을 보고 골랐어요 — 안 적힌 것은 넓게 적거나 뺐어요'],
      links: [TELL],
      aiText: '',
    }
  }
  const facts = ask.ids.length ? ask.ids.map((id) => newsAt(newsOf(id), today)) : newsNow(today)
  const one = facts.length === 1 ? facts[0] : null
  const sources = [...new Set(facts.map(newsSource))]
  return {
    ...base,
    title: one ? one.head : ask.ids.length ? `${NEWS_YEAR}년 1월부터 달라졌어요` : `올해 달라진 것 ${facts.length}가지예요`,
    rows: one ? one.lines.map((l) => ({ label: '', value: l })) : facts.map((n) => ({ label: n.name, value: ask.ids.length ? n.lines.join(' · ') : n.head })),
    notes: [`${NEWS_CHECKED_ON.replace(/-0?/g, '.')} 원문 확인 — ${sources.slice(0, 3).join(' · ')}${sources.length > 3 ? ' 등' : ''}`],
    links: [TELL],
    says: one ? ['올해 뭐 달라졌어'] : ['올해 최저임금 얼마야', '프리랜서 원천징수 얼마야'],
    aiText: facts.map((n) => `${n.head} ${n.lines.join(' / ')} (${n.source})`).join('\n'),
  }
}
