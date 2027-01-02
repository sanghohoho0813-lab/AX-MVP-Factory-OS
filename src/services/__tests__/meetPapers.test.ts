/* D-1137 만나서 보여 드릴 것 — 있는 종이만 · 금액이 든 것은 표시 · 구독 고객에게 닫힌 종이는 없다 */
import { normalizeClientOps } from '../clientOpsService'
import { goalPaperYear, meetReport, paperChoices, reportHasBody } from '../meetPapers'
import type { SubsidyBook } from '../subsidyIncome'
import type { ClientOpsRecord } from '../../types/clientOps'

let pass = 0
let fail = 0
const check = (n: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log(`FAIL  ${n}`, got === undefined ? '' : JSON.stringify(got))
  }
}
const T = '2027-02-10'
const at = (d: string) => `${d}T03:00:00.000Z`
const mk = (o: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '새봄푸드', representativeName: '박은영', status: 'active', createdAt: at('2026-01-01'), updatedAt: at('2026-01-01'), ...o }) as ClientOpsRecord
const keys = (r: ClientOpsRecord, o = { customer: false, intro: false }) => paperChoices(r, T, o).map((x) => `${x.key}${x.on ? '+' : '-'}`).join(' ')
const venture = { venture: { status: 'done', startedAt: at('2026-10-01'), completedAt: at('2026-12-15'), waitingSince: null, dueDate: '', nextStep: '', note: '', updatedAt: at('2026-12-15') } }
const fin = [
  { id: 'a', label: '결산 2026년', value: '매출 3,120,000,000원 · 영업이익 210,000,000원' },
  { id: 'b', label: '결산 2025년', value: '매출 2,700,000,000원 · 영업이익 150,000,000원' },
]
const offer = { title: '', status: '제안 준비', heard: [], lines: [{ name: '정책자금 신청 준비', scope: '', fee: 300 }], terms: '', amount: 300, updatedAt: at('2027-02-09') }
const pre = { status: 'waiting', sales: { stage: 'm1sched', source: '', referrer: '', interests: [], meetings: [], history: [], concern: '', movedAt: at('2027-02-01') } }

check('MP1 아무 기록 없는 계약 고객 — 빈 성과 보고서를 내밀지 않는다', keys(mk()) === 'diagnosis- plan+', keys(mk()))
check('MP2 마친 일이 있으면 성과 보고서부터', keys(mk({ services: venture })).startsWith('report+'), keys(mk({ services: venture })))
check('MP3 결산이 한 해뿐이면 비교 종이가 없다', !keys(mk({ customFields: [fin[0]] })).includes('fin'))
check('MP4 두 해면 그 해 이름으로', paperChoices(mk({ customFields: fin }), T, { customer: false, intro: false }).some((x) => x.key === 'fin' && x.title === '2026년 결산 비교'))
const goals = mk({ yearGoals: [{ id: 'g1', year: 2027, kind: 'etc', text: '불량률 3%로 낮추기', status: 'open', at: at('2027-01-10') }] })
check('MP5 올해 목표', goalPaperYear(goals, T) === 2027 && keys(goals).includes('goals+'), keys(goals))
check('MP5b 지난해 목표만 있으면 내밀지 않는다', goalPaperYear(mk({ yearGoals: [{ id: 'g1', year: 2026, kind: 'etc', text: '공장 이전', status: 'open', at: at('2026-01-10') }] }), T) === 0)
check('MP6 계약 전 — 만든 소개와 제안서', keys(mk({ ...pre, sales: { ...pre.sales, proposal: offer } }), { customer: false, intro: true }) === 'intro+ diagnosis+ plan- offer+', keys(mk({ ...pre, sales: { ...pre.sales, proposal: offer } }), { customer: false, intro: true }))
check('MP7 금액이 든 것은 표시한다', paperChoices(mk({ ...pre, sales: { ...pre.sales, proposal: offer } }), T, { customer: false, intro: false }).some((x) => x.key === 'offer' && /금액/.test(x.note ?? '')))
check('MP8 이미 뵌 분께 내 소개는 꺼 둔 채', keys(mk({ ...pre, sales: { ...pre.sales, stage: 'm1done', meetings: [{ id: 'm', round: 1, at: at('2027-02-02'), text: '' }] } }), { customer: false, intro: true }).includes('intro-'))
check('MP9 구독 고객 계정 — 진단서 · 1년 일정은 없다', !/diagnosis|plan/.test(keys(mk({ services: venture }), { customer: true, intro: true })), keys(mk({ services: venture }), { customer: true, intro: true }))
check('MP10 구독 고객 계정에서 보여 드릴 것이 없으면 빈 목록', keys(mk(), { customer: true, intro: true }) === '', keys(mk(), { customer: true, intro: true }))
check('MP11 계약한 분의 지난 제안서(이미 계약한 것)는 내밀지 않는다', !keys(mk({ sales: { ...pre.sales, stage: 'contracted', proposal: { ...offer, status: '계약 완료' } } })).includes('offer'))
check('MP12 보고서에 적을 것이 있나', reportHasBody(meetReport(mk({ services: venture }), T)) && !reportHasBody(meetReport(mk(), T)))

/* 네 번째 독립 검토 */
check('MP13 일을 마친 고객 — 소개 · 진단서를 켜 두지 않고 성과 보고서를', keys(mk({ status: 'completed', services: venture }), { customer: false, intro: true }) === 'report+ diagnosis- plan-', keys(mk({ status: 'completed', services: venture }), { customer: false, intro: true }))
const only = paperChoices(mk(), T, { customer: false, intro: false, subsidy: { unclear: 0, paid: [{ who: 'e1', programName: '청년일자리도약장려금', amount: 3_600_000, date: '2027-01-20' }] satisfies SubsidyBook['paid'] } })
check('MP14 받은 고용지원금만 있는 고객도 성과 보고서가 있다', only[0]?.key === 'report' && !keys(mk()).includes('report'), only.map((x) => x.key))

console.log(`\ntest:meetpapers — ${pass} pass · ${fail} fail`)
if (fail) process.exit(1)
