/**
 * D-784 고객 목록 한 장 · D-785 영업 현황 한 장 — 그 화면이 쓰는 함수 그대로.
 *  - 서류 덜 받음 · 받을 돈 · 받을 날 지남 · 약속 지남 · 회신 대기 = 고객 관리 '보기'(clientOpsFilter)와 같은 조건 · [고객 관리에서 보기] 는 그 보기로 열린다
 *  - 모듈이 되는 업체 = 고객 관리 카드의 추천 띠(cardRecoChips — 지원사업은 공고 목록이 필요해 여기서는 세지 않는다)
 *  - 영업 단계 · 현황 = 영업 보드(groupBySalesStage)
 * 줄에는 회사 이름과 그 화면의 값만(사람 이름 · 전화 없음). 무거운 판정을 부르므로 runner 가 그때 import 한다.
 */
import type { ClientOpsRecord, SalesStage } from '../../types/clientOps'
import { SALES_STAGE_LABEL, SALES_STAGE_ORDER } from '../../types/clientOps'
import { SERVICES } from '../../content/clientOpsCatalog'
import { clientOpsProgress } from '../clientOpsAlerts'
import { filterClients, type ClientFilterKey } from '../clientOpsFilter'
import { cardRecoChips } from '../clientInsights'
import { requestSummary } from '../docRequests'
import { moneyPlanOf } from '../feeStatus'
import { INSIGHT_TONE_LABEL } from '../insightLabels'
import { daysInStage, groupBySalesStage, isContractClient, isProspect, salesInFlow } from '../salesPipeline'
import type { ListAsk } from './listCommand'
import type { CommandResult, CommandRow } from './types'
import { won } from './types'

/** 한 장에 보이는 줄 수 — 나머지는 '그 밖에 n곳' */
const MAX = 8
const md = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')

type Row = { name: string; value: string; rank: number }

function listResult(ask: ListAsk, rows: Row[], what: string, link: { label: string; path: string }, sumText = '', empty = ''): CommandResult {
  const sorted = [...rows].sort((a, b) => b.rank - a.rank)
  if (!sorted.length) return { kind: 'client-list', ok: true, title: empty || `${what} 업체가 지금은 없어요`, heard: [ask.heard], rows: [], links: [link], aiText: '' }
  const shown: CommandRow[] = sorted.slice(0, MAX).map((r, i) => ({ label: r.name, value: r.value, strong: i === 0 }))
  const title = `${what} 업체 ${sorted.length}곳${sumText ? ` · ${sumText}` : ''}`
  return {
    kind: 'client-list',
    ok: true,
    title,
    heard: [ask.heard],
    rows: shown,
    notes: [...(sorted.length > MAX ? [`그 밖에 ${sorted.length - MAX}곳 — [${link.label}] 에서 모두 볼 수 있어요`] : []), '고객 관리 · 영업 보드와 같은 기준이에요(규칙 계산)'],
    links: [link],
    aiText: [`${title}(규칙 계산 · 그대로)`, ...sorted.slice(0, 20).map((r) => `- ${r.name}: ${r.value}`)].join('\n'),
  }
}

export function runListAsk(ask: ListAsk, records: readonly ClientOpsRecord[], today: string, usable: (key: string) => boolean = () => true): CommandResult {
  const live = records.filter((r) => r.archivedAt === null)
  const view = (key: ClientFilterKey) => ({ label: '고객 관리에서 보기', path: `/ops/clients?filter=${key}` })
  const board = { label: '영업 보드 열기', path: '/sales/board' }
  const pick = (key: ClientFilterKey) => filterClients([...live], key, today)

  if (ask.key === 'docs') {
    const rows = pick('docs').map((r) => {
      const s = requestSummary(r, today)
      return { name: r.companyName, value: s ? `받은 ${s.got}/${s.total} · ${s.waitingDays === 0 ? '오늘 부탁' : `${s.waitingDays}일째`}` : '요청함', rank: s?.waitingDays ?? 0 }
    })
    return listResult(ask, rows, '서류를 덜 받은', view('docs'), '', '서류를 부탁해 두고 아직 못 받은 업체가 없어요')
  }
  if (ask.key === 'unpaid') {
    const rows = pick('unpaid').map((r) => {
      const n = clientOpsProgress(r, today).unpaidNet
      return { name: r.companyName, value: won(n), rank: n }
    })
    return listResult(ask, rows, '받을 돈이 있는', view('unpaid'), `모두 ${won(rows.reduce((s, r) => s + r.rank, 0))}`, '받을 돈이 남은 업체가 없어요')
  }
  if (ask.key === 'overdue') {
    const rows = pick('overdue').map((r) => {
      const n = moneyPlanOf(r, today).overdue
      return { name: r.companyName, value: n > 0 ? won(n) : '금액 미정', rank: n }
    })
    return listResult(ask, rows, '받을 날이 지난', view('overdue'), '', '받을 날이 지난 돈이 있는 업체가 없어요')
  }
  if (ask.key === 'late') {
    const rows = pick('late').map((r) => ({ name: r.companyName, value: `${md(r.nextActionDueDate)} · ${r.nextAction.trim() || '다음 할 일'}`.slice(0, 60), rank: -Date.parse(r.nextActionDueDate || today) }))
    return listResult(ask, rows, '다음 약속이 지난', view('late'), '', '다음 약속이 지난 업체가 없어요')
  }
  if (ask.key === 'waiting') {
    const rows = pick('waiting').map((r) => {
      const labels = SERVICES.filter((s) => r.services[s.key]?.status === 'waiting_client').map((s) => s.label)
      return { name: r.companyName, value: labels.length ? labels.slice(0, 3).join(' · ') : '회신 대기', rank: labels.length }
    })
    return listResult(ask, rows, '고객 회신을 기다리는', view('waiting'), '', '고객 회신을 기다리는 업체가 없어요')
  }
  if (ask.key === 'module') {
    const want = new Set(ask.modules ?? [])
    const rows: Row[] = []
    for (const r of live) {
      const chips = cardRecoChips(r, today, 0, usable).filter((c) => want.has(c.key))
      if (!chips.length) continue
      rows.push({ name: r.companyName, value: chips.map((c) => `${c.label} · ${INSIGHT_TONE_LABEL[c.tone]}`).join(' / '), rank: chips.reduce((s, c) => s + (c.tone === 'good' ? 2 : 1), 0) })
    }
    const what = ask.heard.replace(/\s*업체$/, '')
    const res = listResult(ask, rows, what, { label: '고객 관리 열기', path: '/ops/clients' }, '', `${what} 업체가 아직 안 잡혀요 — 사업자등록증 · 재무제표 · 4대보험 명부를 받으면 판정해요`)
    return want.has('grants') ? { ...res, notes: [...(res.notes ?? []), '지원사업은 공고 목록과 맞춰 봐야 해서 지원사업 화면에서 봐 주세요'] } : res
  }
  if (ask.key === 'stage' && ask.stage) {
    const stage: SalesStage = ask.stage
    const now = new Date(`${today}T12:00:00`)
    const rows = groupBySalesStage([...live])[stage].map((r) => {
      const d = daysInStage(r, now)
      return { name: r.companyName, value: d === null ? SALES_STAGE_LABEL[stage] : d === 0 ? '오늘 옮김' : `${d}일째`, rank: d ?? -1 }
    })
    return listResult(ask, rows, `${SALES_STAGE_LABEL[stage]} 단계`, board, '', `${SALES_STAGE_LABEL[stage]} 단계에 있는 업체가 없어요`)
  }
  if (ask.key === 'count') {
    const contract = live.filter((r) => isContractClient(r)).length
    const prospect = live.filter((r) => isProspect(r)).length
    return {
      kind: 'client-list',
      ok: true,
      title: `계약 고객 ${contract}곳 · 잠재고객 ${prospect}곳`,
      heard: [ask.heard],
      rows: [
        { label: '계약 고객', value: `${contract}곳`, strong: true },
        { label: '잠재고객', value: `${prospect}곳` },
        { label: '모두', value: `${live.length}곳` },
      ],
      notes: ['고객 관리 옆 숫자와 같은 기준이에요(보관한 업체는 뺌)'],
      links: [{ label: '고객 관리 열기', path: '/ops/clients' }, board],
      aiText: `고객 수(규칙 계산): 계약 고객 ${contract}곳 · 잠재고객 ${prospect}곳 · 모두 ${live.length}곳`,
    }
  }
  // D-785 영업 현황 — 영업 보드 칸마다 몇 곳 · 진행 중 · 이번 달 계약
  const g = groupBySalesStage([...live])
  const flow = salesInFlow([...live])
  const ym = today.slice(0, 7)
  const wonThisMonth = g.contracted.filter((r) => (r.sales?.movedAt ?? '').slice(0, 7) === ym).length
  const rows: CommandRow[] = [{ label: '진행 중인 영업', value: `${flow.list.length}곳`, strong: true }]
  for (const s of SALES_STAGE_ORDER) {
    if (s === 'contracted') continue
    const list = g[s]
    if (!list.length) continue
    rows.push({ label: SALES_STAGE_LABEL[s], value: `${list.length}곳 — ${list.slice(0, 3).map((r) => r.companyName).join(' · ')}${list.length > 3 ? ' …' : ''}`.slice(0, 80) })
  }
  rows.push({ label: '이번 달 계약', value: `${wonThisMonth}곳` })
  const title = `진행 중인 영업 ${flow.list.length}곳 · 이번 달 계약 ${wonThisMonth}곳`
  return {
    kind: 'client-list',
    ok: true,
    title,
    heard: [ask.heard],
    rows,
    notes: ['영업 보드와 같은 기준이에요(보류 · 이탈은 진행 중에서 뺌)'],
    links: [board],
    aiText: [`영업 현황(규칙 계산 · 그대로): ${title}`, ...rows.slice(1).map((r) => `- ${r.label}: ${r.value}`)].join('\n'),
  }
}
