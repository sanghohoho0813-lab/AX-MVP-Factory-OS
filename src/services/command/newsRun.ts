/** D-1079 올해 달라진 것 한 장 — 글은 `yearNews` 표 그대로(새 사실을 짓지 않는다). 업체를 짚으면 그 업체에 해당되는 것과 보낼 문구. */
import { josa } from '../../lib/josa'
import type { ClientOpsRecord } from '../../types/clientOps'
import { greetRows, newsSeason } from '../greeting'
import { NEWS_CHECKED_ON, NEWS_YEAR, newsAt, newsNow, newsOf, newsSource, tellLine } from '../yearNews'
import { newsForClient } from '../fundNews'
import { newsHeard, type NewsAsk } from './newsCommand'
import { talkNews } from '../talkNews'
import { AGM_CHECKED_ON, AGM_LAW, AGM_TAX_LAW, agmItems, agmPlanOf, holdsAgm, nextAgm, officerList } from '../agm'
import { STAFF_CHECKED_ON, allStaffSteps, staffCount, staffSteps, staffTalk } from '../staffSteps'
import type { CommandResult } from './types'

const TELL = { label: '고객에게 알리기', path: '/?greet=law' }

export function newsResult(ask: NewsAsk, today: string, client: ClientOpsRecord | null, sender = ''): CommandResult {
  const base = { kind: 'news', ok: true, heard: [newsHeard(ask)] }
  if (ask.agm) return ask.agm === 'term' && client ? officerResult(client, newsHeard(ask)) : agmResult(today, client, newsHeard(ask))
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

/** D-1109 '한솔테크 임원 임기 언제 끝나' — 등기부등본에서 읽은 분마다 끝나는 날 */
function officerResult(client: ClientOpsRecord, heard: string): CommandResult {
  const list = officerList(client)
  const day = (d: string) => `${d.slice(0, 4)}.${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`
  const first = list[0]
  const none = holdsAgm(client) === false
  return {
    kind: 'news',
    ok: true,
    heard: [client.companyName, heard],
    title: none && !first ? `${josa(client.companyName, '은/는')} 주식회사가 아니라 3년마다 끝나는 이사 임기가 없어요` : first ? `${client.companyName} 임원 임기 — ${first.role} ${day(first.ends)}까지${first.meeting ? '(그해 정기총회)' : ''}${list.length > 1 ? ` 외 ${list.length - 1}명` : ''}` : `${client.companyName} 임원 임기가 기록에 없어요 — 등기부등본을 서류함에 올리면 읽어서 채워요`,
    rows: list.map((o) => ({ label: `${o.role} ${o.name}`, value: `${day(o.ends)}까지${o.meeting ? ' · 정기총회가 끝날 때' : ''}` })),
    notes: first ? ['연임해도 새 임기가 시작되는 날부터 2주 안에 등기해요 · 이사 임기는 정관에 2년으로 적힌 회사도 있어요', `${AGM_CHECKED_ON.replace(/-0?/g, '.')} 법 조문 확인 — 상법 제383조 · 제410조 · 제317조`] : [],
    links: [{ label: first ? '주주총회 안내 글 보기' : '업체 열기', path: first ? `/?greet=agm&only=${encodeURIComponent(client.id)}` : `/ops/clients/${encodeURIComponent(client.id)}?tab=docs` }, ...(first ? [{ label: '업체 열기', path: `/ops/clients/${encodeURIComponent(client.id)}` }] : [])],
    says: [],
    aiText: '',
  }
}

/** D-1109 주주총회에서 정할 것 · 임원 임기 — `agm` 표 그대로. 업체를 짚으면 그 회사 결산월 · 등기부의 임기로 */
function agmResult(today: string, client: ClientOpsRecord | null, heard: string): CommandResult {
  const plan = client ? agmPlanOf(client, today) : null
  const who = client ? josa(client.companyName, '은/는') : ''
  const rowOf = (t: string) => {
    const [label, ...rest] = t.split(' — ')
    return { label, value: rest.join(' — ') }
  }
  const general = { closesOn: `${Number(today.slice(0, 4)) - 1}-12-31`, by: '', mark: '', guess: true, officers: null, termKnown: false, noRetireRule: true, retained: null, small: null }
  const items = plan ? agmItems(plan) : client && !nextAgm(client, today) ? [] : agmItems(general)
  const by = plan ? `${Number(plan.by.slice(0, 4)) === Number(today.slice(0, 4)) ? '' : `${plan.by.slice(0, 4)}년 `}${Number(plan.by.slice(5, 7))}월` : ''
  return {
    kind: 'news',
    ok: true,
    heard: [...(client ? [client.companyName] : []), heard],
    title: plan ? `${who} ${by}에 정기 주주총회를 열어요${plan.guess ? '(12월 결산으로 봤어요)' : ''}` : client && !items.length && holdsAgm(client) === false ? `${who} 주식회사가 아니라 정기 주주총회를 열지 않아요` : client && !items.length && holdsAgm(client) ? `${who} 아직 첫 결산 전이라 정기 주주총회가 없어요` : client && !items.length ? `${who} 주식회사인지 기록에 없어요 — 법인등록번호를 적으면 그 회사에 맞게 알려 드려요` : '정기 주주총회는 보통 결산이 끝나고 석 달 안에 열어요(12월 결산이면 3월)',
    rows: items.map(rowOf),
    notes: [
      '주주분들께는 2주 전(자본금 10억 원 미만이면 10일 전)까지 알려요 — 작은 회사는 주주 모두가 동의하면 그 절차 없이 열 수 있어요',
      '감사의 임기는 3년이 아니라 3년 안에 오는 마지막 결산의 정기총회까지예요 · 바뀐 임원은 연임이어도 2주 안에 등기해요',
      `${AGM_CHECKED_ON.replace(/-0?/g, '.')} 법 조문 확인 — ${AGM_LAW} · ${AGM_TAX_LAW}`,
    ],
    links: [...(plan && client ? [{ label: '보낼 글 보기', path: `/?greet=agm&only=${encodeURIComponent(client.id)}` }] : [{ label: '준비할 고객 보기', path: '/?greet=agm' }]), ...(client ? [{ label: '업체 열기', path: `/ops/clients/${encodeURIComponent(client.id)}` }] : [])],
    says: ['주주총회 준비할 고객 누구야'],
    aiText: '',
  }
}
