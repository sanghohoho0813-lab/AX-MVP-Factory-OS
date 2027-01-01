/**
 * D-787 지원사업 한 장 — 지원사업 화면 · 고객 관리 카드가 쓰는 함수 그대로(grantClients · grantIndex · fitSummary).
 * 업체 × 공고를 다시 판정하지 않는다(같은 목록이면 저장해 둔 결과를 그대로 받는다 — D-143).
 *  - 업체 한 곳: 조건 맞음 → 확인 필요 순 · 마감 급한 순으로 5건(공고 이름 · 판정 · 마감) + 맞음 n건 · 확인 필요 n건.
 *  - 업체 전체: 조건이 맞는 공고가 있는 업체(맞는 수 · 이번 주 마감 수) 8곳.
 * 줄에는 회사 이름 · 공고 이름만(사람 이름 없음). 금액 · 선정 가능성은 쓰지 않는다(공고에 없는 숫자를 만들지 않는다).
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { VERDICT_LABEL, deadlineOf, type GrantMatch, type GrantNotice } from '../grants/grantMatch'
import { seasonNotices, seasonReach, seasonRows } from '../grants/season'
import { fitSummary, grantClients, grantIndex } from '../grants/grantView'
import type { GrantsAsk } from './grantsCommand'
import type { CommandResult, CommandRow } from './types'

const MAX_NOTICES = 5
const MAX_CLIENTS = 8

/** D-1092 미리 준비할 사업 한 장 — 지원사업 화면 · 업체 화면의 '미리 준비할 사업' 과 같은 함수 */
function soonResult(ask: GrantsAsk, records: readonly ClientOpsRecord[], notices: readonly GrantNotice[], today: string): CommandResult {
  const season = seasonNotices(notices, today)
  const open = { label: '미리 준비할 사업 보기', path: '/grants?season=1' }
  if (!season.length) return { kind: 'grants', ok: true, title: '미리 준비할 사업으로 정리해 둔 것이 지금은 없어요', heard: [ask.heard], rows: [], links: [{ label: '지원사업 열기', path: '/grants' }], aiText: '' }
  if (ask.clientId) {
    const record = records.find((r) => r.id === ask.clientId)
    if (!record) return { kind: 'grants', ok: false, title: '그 업체 기록을 읽지 못했어요 — 고객 관리에서 열어 주세요', heard: [ask.heard], rows: [], links: [{ label: '고객 관리 열기', path: '/ops/clients' }], aiText: '' }
    const rows = seasonRows(record, season, today)
    const link = { label: '업체 화면에서 보기', path: `/ops/clients/${encodeURIComponent(record.id)}?tab=smart` }
    if (!rows.length) return { kind: 'grants', ok: true, title: `${record.companyName} — 미리 준비할 사업이 지금은 없어요`, heard: [ask.heard], rows: [], notes: ['주소 · 업종 · 설립일 · 직원 수를 채우면 더 정확해져요'], links: [link, open], aiText: '' }
    return {
      kind: 'grants',
      ok: true,
      title: `${record.companyName} — 미리 준비할 사업 ${rows.length}개`,
      heard: [ask.heard],
      rows: rows.slice(0, MAX_NOTICES).map((x, i) => ({ label: x.match.deadline.label, value: `${x.match.notice.title}${x.again ? ' · 작년에 도전' : x.match.verdict === 'check' ? ' · 확인 필요' : ''}`, strong: i === 0 })),
      notes: [...(rows.length > MAX_NOTICES ? [`그 밖에 ${rows.length - MAX_NOTICES}개 — [${link.label}] 에서 모두 볼 수 있어요`] : []), '정부 공고로 확인한 때예요 — 날짜가 없는 것은 공고가 나오면 바뀌어요'],
      links: [link, open],
      aiText: [`${record.companyName} 미리 준비할 지원사업(규칙 계산 · 그대로)`, ...rows.slice(0, MAX_NOTICES).map((x) => `- ${x.match.notice.title}: ${x.match.deadline.label} · ${VERDICT_LABEL[x.match.verdict]}`)].join('\n'),
    }
  }
  const reach = seasonReach(grantClients(records, today), season, today)
  const rows = season.map((n) => ({ n, c: reach.get(n.id) ?? [] })).filter((x) => x.c.length)
  const places = new Set(rows.flatMap((x) => x.c.map((y) => y.client.record.id))).size
  const shown = rows.length ? rows : season.map((n) => ({ n, c: [] as { match: GrantMatch }[] }))
  return {
    kind: 'grants',
    ok: true,
    title: rows.length ? `미리 준비할 사업 ${rows.length}개 — 말씀드릴 업체 ${places}곳` : `미리 준비할 사업 ${season.length}개 — 맞는 업체는 아직 없어요`,
    heard: [ask.heard],
    rows: shown.slice(0, MAX_CLIENTS).map(({ n, c }, i) => {
      const fit = c.filter((x) => x.match.verdict === 'fit').length
      const check = c.length - fit
      return { label: deadlineOf(n, today).label, value: `${n.title}${c.length ? ` — ${[fit ? `맞음 ${fit}곳` : '', check ? `확인 ${check}곳` : ''].filter(Boolean).join(' · ')}` : ''}`, strong: i === 0 }
    }),
    notes: [...(shown.length > MAX_CLIENTS ? [`그 밖에 ${shown.length - MAX_CLIENTS}개 — [${open.label}] 에서 모두 볼 수 있어요`] : []), '정부 공고로 확인한 때예요 — 날짜가 없는 것은 공고가 나오면 바뀌어요'],
    links: [open],
    aiText: ['미리 준비할 지원사업(규칙 계산 · 그대로)', ...shown.slice(0, 20).map(({ n, c }) => `- ${n.title}: ${deadlineOf(n, today).label}${c.length ? ` · 맞는 업체 ${c.length}곳` : ''}`)].join('\n'),
  }
}

export function runGrantsAsk(ask: GrantsAsk, records: readonly ClientOpsRecord[], notices: readonly GrantNotice[], today: string): CommandResult {
  const all = { label: '지원사업 열기', path: '/grants' }
  if (ask.soon) return soonResult(ask, records, notices, today)
  if (!notices.length) {
    return { kind: 'grants', ok: false, title: '받아 둔 지원사업 공고가 아직 없어요 — 지원사업 화면에서 공고를 받아 오거나 붙여 넣어 주세요', heard: [ask.heard], rows: [], links: [all], aiText: '' }
  }
  const clients = grantClients(records, today)
  const index = grantIndex(notices, clients, today)
  if (ask.clientId) {
    const client = clients.find((c) => c.record.id === ask.clientId)
    const name = client?.record.companyName ?? '업체'
    const link = { label: '이 업체에 맞는 공고 보기', path: `/grants?view=clients&client=${encodeURIComponent(ask.clientId)}` }
    if (!client) return { kind: 'grants', ok: false, title: '그 업체 기록을 읽지 못했어요 — 고객 관리에서 열어 주세요', heard: [ask.heard], rows: [], links: [{ label: '고객 관리 열기', path: '/ops/clients' }], aiText: '' }
    const ms = (index.byClient.get(ask.clientId) ?? []).filter((m) => m.verdict === 'fit' || m.verdict === 'check')
    const s = fitSummary(ms)
    if (!ms.length) {
      return { kind: 'grants', ok: true, title: `${name}에 조건이 맞는 접수 중 공고가 지금은 없어요`, heard: [ask.heard], rows: [], notes: ['주소 · 업종 · 설립일 · 직원 수를 채우면 더 정확히 맞춰요'], links: [link, all], aiText: '' }
    }
    const rows: CommandRow[] = ms.slice(0, MAX_NOTICES).map((m, i) => ({ label: `${VERDICT_LABEL[m.verdict]} · ${m.deadline.label}`, value: m.notice.title.slice(0, 80), strong: i === 0 }))
    const title = `${name}에 맞는 공고 — 조건 맞음 ${s.fit}건${s.check ? ` · 확인 필요 ${s.check}건` : ''}${s.urgentFit ? ` · 7일 안 마감 ${s.urgentFit}건` : ''}`
    return {
      kind: 'grants',
      ok: true,
      title,
      heard: [ask.heard],
      rows,
      notes: [...(ms.length > MAX_NOTICES ? [`그 밖에 ${ms.length - MAX_NOTICES}건 — [${link.label}] 에서 모두 볼 수 있어요`] : []), '지원사업 화면과 같은 판정이에요(규칙 계산) — 선정을 보장하지 않아요 · 공고 원문 확인'],
      links: [link, { label: '업체 화면 열기', path: `/ops/clients/${encodeURIComponent(ask.clientId)}?tab=smart` }],
      aiText: [`${title}(규칙 계산 · 그대로)`, ...ms.slice(0, MAX_NOTICES).map((m) => `- ${m.notice.title}: ${VERDICT_LABEL[m.verdict]} · ${m.deadline.label}`)].join('\n'),
    }
  }
  const rows = clients
    .map((c) => ({ name: c.record.companyName, s: fitSummary(index.byClient.get(c.record.id) ?? []) }))
    .filter((x) => x.s.fit > 0)
    .sort((a, b) => b.s.urgentFit - a.s.urgentFit || b.s.fit - a.s.fit || a.name.localeCompare(b.name))
  const link = { label: '업체별로 보기', path: '/grants?view=clients' }
  if (!rows.length) return { kind: 'grants', ok: true, title: '조건이 맞는 접수 중 공고가 있는 업체가 지금은 없어요', heard: [ask.heard], rows: [], notes: ['업체의 주소 · 업종 · 설립일을 채우면 더 정확히 맞춰요'], links: [link, all], aiText: '' }
  const title = `맞는 공고가 있는 업체 ${rows.length}곳`
  return {
    kind: 'grants',
    ok: true,
    title,
    heard: [ask.heard],
    rows: rows.slice(0, MAX_CLIENTS).map((r, i) => ({ label: r.name, value: `조건 맞음 ${r.s.fit}건${r.s.urgentFit ? ` · 7일 안 마감 ${r.s.urgentFit}건` : ''}`, strong: i === 0 })),
    notes: [...(rows.length > MAX_CLIENTS ? [`그 밖에 ${rows.length - MAX_CLIENTS}곳 — [${link.label}] 에서 모두 볼 수 있어요`] : []), '지원사업 화면 · 고객 카드와 같은 판정이에요(규칙 계산)'],
    links: [link, all],
    aiText: [`${title}(규칙 계산 · 그대로)`, ...rows.slice(0, 20).map((r) => `- ${r.name}: 조건 맞음 ${r.s.fit}건${r.s.urgentFit ? ` · 7일 안 마감 ${r.s.urgentFit}건` : ''}`)].join('\n'),
  }
}
