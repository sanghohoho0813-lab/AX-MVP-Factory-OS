/** D-1129 무슨 일로 벌었나 — 돈의 일 이름 · 기간 · 돌려준 돈 · 모르는 돈 · 이어서 하신 일 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { MIXED, nextWorks, workLook, workOfLabel, workSpan } from '../workLook'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail: unknown = ''): void {
  if (ok) passed += 1
  else {
    failed += 1
    console.log(`FAIL ${name} — ${(typeof detail === 'string' ? detail : JSON.stringify(detail))?.slice(0, 1500)}`)
  }
}
const T = '2027-01-06'
let n = 0
const firm = (over: Record<string, unknown> = {}): ClientOpsRecord => normalizeClientOps({ id: `c${++n}`, companyName: `업체${n}`, status: 'active', createdAt: '2026-01-01T00:00:00.000Z', ...over } as never)
const fee = (label: string, amount: number, on: string | null, over: Record<string, unknown> = {}) => ({ id: `f${++n}`, serviceKey: null, kind: 'deposit', label, amount, receivedAt: on, dueDate: on ?? '2027-02-01', ...over })
const done = (from: string, to: string) => ({ status: 'done', startedAt: `${from}T01:00:00.000Z`, completedAt: `${to}T01:00:00.000Z` })
const going = (from: string) => ({ status: 'in_progress', startedAt: `${from}T01:00:00.000Z` })

/* ── 돈 이름에서 일 이름 ── */
const NAMES: [string, string][] = [
  ['벤처인증 잔금', '벤처인증'],
  ['벤처인증 계약금(절반)', '벤처인증'],
  ['정책자금 성공보수', '정책자금'],
  ['성공 보수', ''],
  ['계약금', ''],
  ['계약금(절반)', ''],
  ['착수금', ''],
  ['잔금', ''],
  ['중도금(1차)', ''],
  ['1월분 자문료', '자문료'],
  ['자문료 1월분', '자문료'],
  ['조정료 2027년분', '조정료'],
  ['강의료', '강의료'],
  ['특허 출원 2차 중도금', '특허 출원'],
  ['추가 계약금', ''],
  ['홈페이지 만들기 비용', '홈페이지 만들기'],
  ['현금영수증 교육', '현금영수증 교육'],
  ['정책자금 · 잔금', '정책자금'],
]
for (const [label, want] of NAMES) if (label !== '1월분 자문료') check(`이름 ${label}`, workOfLabel(label) === want, workOfLabel(label))

/* ── 셈 ── */
{
  const a = firm({ fees: [fee('벤처인증 계약금', 1_000_000, '2026-03-02'), fee('벤처인증 잔금', 2_000_000, '2026-05-02'), fee('자문료 12월분', 300_000, '2026-12-25', { monthly: 'm_1' })], services: { venture: done('2026-03-02', '2026-04-21') } })
  const b = firm({ fees: [fee('성공보수', 5_000_000, '2026-09-01', { serviceKey: 'policyFund', refunds: [{ id: 'r1', amount: 500_000, on: '2026-10-01' }] }), fee('계약금', 700_000, '2025-02-01')] })
  const c = firm({ fees: [fee('계약금', 900_000, '2026-06-01'), fee('잔금', 900_000, null)] })
  const all = [a, b, c]
  const look = workLook(all, [{ id: 'i1', clientId: '', name: '강의료', amount: 400_000, date: '2026-11-11', received: true, memo: '', createdAt: '', updatedAt: '' } as never, { id: 'i2', clientId: '', name: '강의료', amount: 400_000, date: '2026-12-30', received: false, memo: '', createdAt: '', updatedAt: '' } as never], '2026-01-07', T)
  check('셈 1 받은 돈만 · 돌려준 돈은 뺀다', look.total === 1_000_000 + 2_000_000 + 300_000 + 4_500_000 + 900_000 + 400_000, look.total)
  check('셈 2 일마다 많은 차례 · 모르는 돈은 맨 아래', look.rows.map((r) => r.name).join('|') === `정책자금 · 정부지원금|벤처인증 (혁신성장유형)|강의료|자문료|${MIXED}`, look.rows.map((r) => `${r.name} ${r.amount}`))
  check('셈 3 며칠 걸렸는지', look.rows[1].days?.rows.length === 1 && look.rows[1].days.mid === 50, look.rows[1].days)
  check('셈 4 때마다 받는 돈', look.regular === 300_000)
  check('셈 5 세 곳 가운데 한 곳이 절반 가까이', look.clients === 3 && look.top?.id === b.id && look.top.amount === 4_500_000, look.top)
  check('셈 6 기간 밖은 빼고 · 모두면 넣는다', workLook(all, [], '', T).total === look.total - 400_000 + 700_000)
  check('셈 7 두 곳뿐이면 한 곳이 많다는 말이 없다', workLook([a, b], [], '', T).top === null)
  check('셈 8 빈 기록', workLook([], [], '', T).rows.length === 0)
}
{
  const one = firm({ contract: { signedAt: '2026-06-01', start: { id: 'start1', on: '2026-06-01', fees: ['x1'], monthly: [], works: ['patent'] } }, fees: [fee('계약금', 500_000, '2026-06-01', { id: 'x1' })] })
  const two = firm({ contract: { signedAt: '2026-06-01', start: { id: 'start1', on: '2026-06-01', fees: ['x2'], monthly: [], works: ['patent', 'venture'] } }, fees: [fee('계약금', 500_000, '2026-06-01', { id: 'x2' })] })
  check('이름 없는 계약금 — 한 가지 일만 맡은 계약이면 그 일로', workLook([one], [], '', T).rows[0].name === '특허 출원', workLook([one], [], '', T).rows)
  check('두 가지를 맡았으면 나누지 않는다', workLook([two], [], '', T).rows[0].name === MIXED)
}
/* ── 이어서 하신 일 ── */
{
  const A = (o: Record<string, unknown>, rest: Record<string, unknown> = {}) => firm({ services: { policyFund: done('2026-01-05', '2026-03-05'), ...o }, ...rest })
  const list = [A({ venture: going('2026-04-01') }), A({ venture: done('2026-05-01', '2026-07-01') }), A({ venture: going('2026-01-10') }), A({}), A({}, { status: 'completed' }), A({}, { archivedAt: '2026-08-01T00:00:00.000Z' }), A({}, { status: 'waiting' }), A({ venture: { status: 'on_hold' } })]
  const next = nextWorks(list)
  check('이어 1 마친 뒤에 시작한 것만 센다', next.length === 1 && next[0].a === 'policyFund' && next[0].b === 'venture' && next[0].did === 8 && next[0].then === 2, next.map((x) => ({ ...x, open: x.open.length })))
  check('이어 2 아직 안 하신 곳 — 보관 · 계약 전 · 보류한 일이 있는 곳은 빼고(계약이 끝난 고객은 넣는다)', next[0].open.length === 2, next[0].open)
  check('이어 3 한 곳뿐이면 말하지 않는다', nextWorks(list.slice(0, 1).concat(list.slice(2, 5))).length === 0)
}
check('기간', workSpan('recent', T).from === '2026-01-07' && workSpan('last', T).to === '2026-12-31' && workSpan('this', T).from === '2027-01-01' && workSpan('all', T).from === '')
console.log(`\n무슨 일로 벌었나: 통과 ${passed} / 실패 ${failed}`)
if (failed) process.exit(1)
