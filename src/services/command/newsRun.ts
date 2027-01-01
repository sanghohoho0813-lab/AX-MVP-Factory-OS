/** D-1079 올해 달라진 것 한 장 — 글은 `yearNews` 표 그대로(새 사실을 짓지 않는다). 업체를 짚으면 그 업체에 해당되는 것과 보낼 문구. */
import { josa } from '../../lib/josa'
import type { ClientOpsRecord } from '../../types/clientOps'
import { greetRows, newsSeason } from '../greeting'
import { NEWS_CHECKED_ON, NEWS_YEAR, newsAt, newsNow, newsOf, newsSource, tellLine } from '../yearNews'
import { newsForClient } from '../fundNews'
import { newsHeard, type NewsAsk } from './newsCommand'
import { talkNews } from '../talkNews'
import { STAFF_CHECKED_ON, allStaffSteps, staffCount, staffSteps, staffTalk } from '../staffSteps'
import type { CommandResult } from './types'

const TELL = { label: '고객에게 알리기', path: '/?greet=law' }

export function newsResult(ask: NewsAsk, today: string, client: ClientOpsRecord | null, sender = ''): CommandResult {
  const base = { kind: 'news', ok: true, heard: [newsHeard(ask)] }
  if (ask.staff !== undefined) return staffResult(ask.staff, today, client, newsHeard(ask))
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

/** D-1108 직원 수가 늘면 챙길 것 — `staffSteps` 표 그대로 · 업체를 짚으면 그 회사 직원 수로 */
function staffResult(n: number, today: string, client: ClientOpsRecord | null, heard: string): CommandResult {
  const cur = client ? staffCount(client.employeeCount) : null
  const all = client ? staffSteps(client).map((step) => ({ step, only: '' })) : allStaffSteps()
  // 말한 수가 있으면 그 수에서 해당되는 가장 높은 줄을 자세히 · 아래 것은 이름만
  const upto = n || (cur === null ? 0 : (all.find((x) => x.step.at > cur)?.step.at ?? cur))
  const on = upto ? all.filter((x) => x.step.at <= upto) : all
  const top = upto ? on.at(-1) : undefined
  const word = (x: (typeof all)[number]) => `${x.step.at}명부터${x.only ? `(${x.only})` : ''}`
  const rows = top
    ? [...top.step.duties.map((d, i) => ({ label: i ? '' : word(top), value: d.text, strong: !i })), ...on.slice(0, -1).reverse().map((x) => ({ label: word(x), value: x.step.name }))]
    : on.map((x) => ({ label: word(x), value: x.step.name }))
  const talk = client ? staffTalk(client, today) : []
  const sources = [...new Set((top ? [top] : on).flatMap((x) => x.step.duties.map((d) => d.source)))]
  return {
    kind: 'news',
    ok: true,
    heard: [...(client ? [client.companyName] : []), heard],
    title: !rows.length
      ? `직원이 ${upto}명이면 아직 새로 챙길 것이 없어요 — 5명부터예요`
      : client && cur !== null
        ? `${josa(client.companyName, '은/는')} 지금 직원 ${cur}명이에요 — ${top ? `${top.step.at}명${cur >= top.step.at ? '이 넘어' : '이 되면'} ${top.step.name}` : '챙길 것'}`
        : top
          ? `직원이 ${top.step.at}명이 되면 ${top.step.name}부터 챙기세요`
          : '직원이 5 · 10 · 30 · 50명이 될 때마다 챙길 것이 늘어요',
    rows: [...rows, ...talk.slice(0, 1).map((t) => ({ label: '만나서 할 말', value: t.say }))],
    notes: [
      ...(client && cur === null ? ['이 업체의 직원 수가 아직 없어요 — 회사 정보에 적으면 그 회사에 맞게 알려 드려요'] : []),
      '직원 수는 최근 한 달 하루 평균으로 세요(아르바이트 포함 · 파견 제외) — 적용되는 때는 공인노무사와 확인하세요',
      `${STAFF_CHECKED_ON.replace(/-0?/g, '.')} 법 조문 확인 — ${sources.slice(0, 3).join(' · ')}${sources.length > 3 ? ' 등' : ''}`,
    ],
    links: client ? [{ label: '업체 열기', path: `/ops/clients/${encodeURIComponent(client.id)}` }] : [],
    says: n ? ['직원 10명 되면 뭐 챙겨야 돼'] : ['직원 5명 되면 뭐가 달라져'],
    aiText: '',
  }
}
