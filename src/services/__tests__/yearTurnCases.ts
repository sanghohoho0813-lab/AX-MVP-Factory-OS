/**
 * D-1081 해 · 달 · 주가 바뀐 바로 뒤에도 맞게 답하는가(homeAsk.test 가 부른다).
 * 2027-01-04(월) 아침 — '지난주' 는 12/28 ~ 1/3 · '12월' 은 지난해 12월 · 업무만 완료로 바꾼 날도 '한 일' 이 있다 · 지난 달에는 '들어올 예정' 이 없다.
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { periodOf } from '../assistant/turn'
import { normalizeClientOps } from '../clientOpsService'
import { moneyResult } from '../command/askCommand'
import { runListAsk } from '../command/listRun'
import { metResult } from '../command/metCommand'
import { namedSpan } from '../command/moneyCompare'
import { perfResult } from '../command/perfRun'
import { planCommand } from '../command/router'
import { runWeekAsk } from '../command/weekRun'
import { reviewPeriod } from '../journalReview'
import { monthSummary } from '../finance/financeCore'

type Check = (name: string, ok: boolean, detail?: unknown) => void
const T = '2027-01-04'
const at = (d: string) => `${d}T03:00:00.000Z`
const fee = (o: object) => ({ serviceKey: null, kind: 'success', label: '', amount: 0, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, memo: '', ...o })
const svc = (o: object) => ({ status: 'in_progress', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null, ...o })
const rec = (o: object): ClientOpsRecord => normalizeClientOps({ status: 'active', services: {}, documents: {}, fees: [], activity: [], createdAt: at('2026-03-01'), updatedAt: at('2026-12-28'), ...o } as never)
const J = (id: string, entryDate: string, content: string, o: Partial<JournalEntry> = {}): JournalEntry => ({ id, workspaceId: null, ownerId: 'local', entryDate, entryType: 'note', content, clientId: null, projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: at(entryDate), updatedAt: at(entryDate), ...o })

export function runYearTurn(check: Check): void {
  const clients = [
    rec({ id: 'c1', companyName: '한솔테크(주)', contract: { signedAt: '2026-01-15' }, services: { venture: svc({ status: 'done', completedAt: at('2026-12-30') }) }, fees: [fee({ id: 'f1', label: '자문료', amount: 330000, dueDate: '2026-12-25' }), fee({ id: 'f2', label: '성공보수', amount: 5000000, dueDate: '2026-12-30', receivedAt: '2026-12-30' })] }),
    rec({ id: 'c2', companyName: '다움에너지', contract: { signedAt: '2026-12-10' }, createdAt: at('2026-12-03') }),
    rec({ id: 'c3', companyName: '나래푸드', contract: { signedAt: '2025-12-20' }, createdAt: at('2025-12-01') }),
  ]
  const journal = [J('a', '2026-12-29', '통화 — 1월에 직원 더 뽑는대', { entryType: 'call', clientId: 'c2' }), J('b', '2026-12-22', '지지난주 메모'), J('c', '2027-01-01', '새해 계획 정리'), J('d', '2026-11-12', '미팅 — 공장 견학', { clientId: 'c1' })]
  const plan = (q: string) => planCommand(q, { clients: clients.map((c) => ({ id: c.id, companyName: c.companyName })), today: T, aliases: {} } as never)
  const week = (q: string) => {
    const p = plan(q)
    return p?.kind === 'week' ? runWeekAsk(p.ask, journal, clients, T) : null
  }

  // 주 — 주간 돌아보기 화면과 같은 주
  const last = periodOf('지난주 한 일 정리해 줘', T)
  const screen = reviewPeriod('last', T)
  check("D-1081 월요일의 '지난주' = 지난 월 ~ 일(주간 돌아보기 화면과 같은 주)", last?.from === '2026-12-28' && last.to === '2027-01-03' && screen.from === last.from && screen.to === last.to, [last, screen])
  check("D-1081 '이번 주' = 월요일부터 오늘까지", periodOf('이번 주 한 일', '2027-01-07')?.from === '2027-01-04' && periodOf('이번 주 한 일', '2027-01-03')?.from === '2026-12-28')
  const w = week('지난주에 뭐 했지')
  check('D-1081 지난주 한 일 — 그 주 기록 · 마친 업무(업무 탭의 완료) · 들어온 돈', !!w && w.rows.some((r) => /마친 업무 1개/.test(r.label) && /한솔테크/.test(r.value)) && w.rows.some((r) => /들어온 돈/.test(r.label) && /5,000,000/.test(r.value)) && JSON.stringify(w.rows).includes('새해 계획') && !JSON.stringify(w.rows).includes('지지난주'), w)
  const d = week('12월 30일에 뭐 했지')
  check('D-1081 날을 집어 물으면 그날만 — 일기를 안 적었어도 마친 업무로', !!d && /12월 30일/.test(d.title) && /마친 업무/.test(JSON.stringify(d)) && !JSON.stringify(d).includes('직원 더'), d)
  const fri = week('지난주 금요일에 뭐 했어')
  check("D-1081 '지난주 금요일' — 그 하루(그 주 전체가 아니라)", !!fri && JSON.stringify(fri).includes('새해 계획') && !JSON.stringify(fri).includes('직원 더'), fri)

  // 달을 이름으로
  check("D-1081 1월에 말한 '12월' 은 지난해 12월 · '1월' 은 올해 · 앞으로 올 달은 지난해", namedSpan('12월', T)?.from === '2026-12-01' && namedSpan('1월', T)?.to === T && namedSpan('3월', T)?.from === '2026-03-01' && namedSpan('지난 분기', T)?.from === '2026-10-01' && namedSpan('작년', T)?.to === '2026-12-31')
  const list = (q: string) => {
    const p = plan(q)
    return p?.kind === 'list' ? runListAsk(p.ask, clients, T) : null
  }
  const dec = list('12월에 계약한 업체')
  check("D-1081 '12월에 계약한 업체' — 그 달에 계약한 곳만(계약 고객 전체가 아니라)", dec?.rows.length === 1 && dec.rows[0].label === '다움에너지' && /12월/.test(dec.title), dec)
  check("D-1081 '12월에 새로 들어온 고객' — 등록한 날로", list('12월에 새로 들어온 고객 있어')?.rows.length === 1)
  check("D-1081 기간을 안 말하면 예전 그대로 전체", list('계약한 업체 어디야')?.rows.length === 3)
  const met = plan('작년에 만난 업체 어디야')
  check("D-1081 '작년에 만난 업체' — 그해 기록만", met?.kind === 'met' && metResult(met.ask, clients, journal, T).rows.length === 1)
  const perf = plan('12월 성과 알려 줘')
  const pr = perf?.kind === 'perf' ? perfResult(perf.ask, { records: clients, journal, receivedOf: () => 5_000_000 }, T) : null
  check("D-1081 '12월 성과' — 그 달 · 마친 업무 줄", !!pr && /2026년 12월 성과/.test(pr.title) && pr.rows.some((r) => r.label === '마친 업무' && /한솔테크\(주\)/.test(r.value)), pr)

  // 지난 달의 돈
  const m = moneyResult({ ym: '2026-12', label: '지난해 12월', focus: 'revenue' }, monthSummary({ records: clients, incomes: [], expenses: [], subscriptions: [], settings: {} } as never, '2026-12', T))
  check("D-1081 지난 달은 '들어올 예정' 이 아니라 못 받은 돈", m.rows.some((r) => r.label === '못 받은 돈' && /330,000/.test(r.value)) && !/예정/.test(JSON.stringify(m.rows)) && /못 받은 돈/.test(m.title), m)
}
