/** D-1128 올해 함께 이룰 것 — 목표 이름 · 지금 어디 · 여쭐 말 · 종이 글 · 저장 다듬기 · 두 기기 */
import type { ClientOpsRecord, YearGoal } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { mergeClientEdits } from '../clientMerge'
import { gatheredRecord } from '../clientGather'
import { GOAL_NOTE, goalAsk, goalBase, goalLine, goalNow, goalPaper, goalText, goalTitle, goalYear, goalYearEnd, goalsDoneIn, goalsOf, openGoals, pastGoals, withGoal, withGoalCarried, withGoalCheck, withGoalDone, withGoalOff, withGoalOpen } from '../yearGoals'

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
const NOW = '2027-01-06T01:00:00.000Z'
const firm = (over: Record<string, unknown> = {}): ClientOpsRecord => normalizeClientOps({ id: 'c1', companyName: '(주)한솔테크', representativeName: '김한솔', contactName: '김한솔', status: 'active', employeeCount: '8명', createdAt: '2026-10-01T00:00:00.000Z', ...over } as never)
const add = (r: ClientOpsRecord, d: Parameters<typeof withGoal>[1]) => withGoal(r, d, NOW) as ClientOpsRecord

{
  check('해 1 11월부터 다음 해', goalYear('2027-01-06') === 2027 && goalYear('2027-10-31') === 2027 && goalYear('2027-11-01') === 2028)
  let r = add(firm(), { id: 'a', year: 2027, kind: 'staff', target: 10, base: 8, baseOf: '1월 5일', how: '상반기에 한 명, 하반기에 한 명' })
  r = add(r, { id: 'b', year: 2027, kind: 'cert', cert: 'innobiz' })
  r = add(r, { id: 'c', year: 2027, kind: 'sales', target: 1_500_000_000, base: 1_200_000_000, baseOf: '2026년 결산' })
  check('이름 1', r.yearGoals!.map(goalTitle).join(' | ') === '직원 8명 → 10명 | 이노비즈 인증 받기 | 매출 12억원 → 15억원', r.yearGoals!.map(goalTitle))
  check('정하기 1 한 해에 셋까지', withGoal(r, { year: 2027, kind: 'etc', text: '하나 더' }, NOW) === null && withGoal(r, { year: 2028, kind: 'etc', text: '다음 해' }, NOW) !== null)
  check('정하기 2 고치기는 같은 줄', add(r, { id: 'a', year: 2027, kind: 'staff', target: 11, base: 8 }).yearGoals!.length === 3)
  const back = normalizeClientOps(JSON.parse(JSON.stringify(r)))
  check('저장 1 읽어도 그대로', JSON.stringify(back.yearGoals) === JSON.stringify(normalizeClientOps(back as never).yearGoals) && back.yearGoals!.length === 3, back.yearGoals)
  check('저장 2 빈 목표 · 모르는 값은 버린다', normalizeClientOps({ ...firm(), yearGoals: [{ id: 'x', year: 2027, kind: 'etc', text: '' }, { id: 'y', year: 1999, kind: 'staff', target: 3 }, null, { id: 'z', year: 2027, kind: 'cert' }] } as never).yearGoals === undefined)

  const ask = goalAsk(r, T)
  check('여쭐 말 1 정한 목표', ask?.say === '올해 함께 정한 목표(직원 10명 · 이노비즈 · 매출 15억원), 지금 어디까지 오셨어요?' && /지금 8명/.test(ask.note), ask)
  check('여쭐 말 2 아직 없으면 1 ~ 3월에만', /세 가지만 꼽으면/.test(goalAsk(firm(), T)?.say ?? '') && goalAsk(firm(), '2027-06-01') === null && /내년에/.test(goalAsk(firm(), '2027-11-20')?.say ?? ''))
  check('여쭐 말 3 더 여쭙지 않기', goalAsk(firm({ decided: { 'goals:2027': { a: 'no', at: NOW } } }), T) === null)
  const old = goalAsk({ ...r, yearGoals: r.yearGoals!.map((g) => ({ ...g, year: 2026 })) }, T)
  check('여쭐 말 4 지난해 목표', /2026년에 정한 목표\(.+\)는 어떻게 되셨어요/.test(old?.say ?? ''), old)

  const text = goalText(r, goalPaper(r, 2027), '미래 컨설팅 김상담')
  check('글 1 목표 · 할 일 · 약속이 아니라는 말', text.startsWith('김한솔 대표님, 2027년에 함께 이룰 것을') && text.includes('1. 직원 8명 → 10명\n   상반기에 한 명, 하반기에 한 명') && text.includes(GOAL_NOTE) && text.endsWith('미래 컨설팅 김상담') && !/예상|가능성|판정|메모/.test(text), text)
  check('글 2 들은 이야기는 종이에 없다', !goalText(withGoalCheck(r, 'a', { id: 'k', on: T, text: '자금이 막혀 미룬다고 하심' }, NOW), goalPaper(withGoalCheck(r, 'a', { id: 'k', on: T, text: '자금이 막혀 미룬다고 하심' }, NOW), 2027), '').includes('막혀'))

  const done = withGoalDone(r, 'a', '2027-06-10', NOW)
  check('이룸 1', openGoals(done, 2027).length === 2 && goalsDoneIn(done, '2027-01-01', '2027-12-31').map((g) => g.text).join() === '직원 8명 → 10명' && goalsDoneIn(done, '2027-07-01', '2027-12-31').length === 0 && /3개 중 1개 이룸/.test(goalLine(done, '2027-06-11')), goalLine(done, '2027-06-11'))
  check('이룸 2 되돌리기', openGoals(withGoalOpen(done, 'a', NOW), 2027).length === 3 && withGoalOpen(done, 'a', NOW).yearGoals![0].doneOn === undefined)
  check('접기', goalsOf(withGoalOff(r, 'b', NOW), 2027).length === 2)
  const last = { ...r, yearGoals: r.yearGoals!.map((g) => ({ ...g, year: 2026 })) }
  const carried = withGoalCarried({ ...last, employeeCount: '9명' }, 'a', 2027, 'n1', NOW)!
  check('이어 가기 — 지난해 것은 접고 지금 숫자로 새로', pastGoals(carried, T).length === 2 && goalsOf(carried, 2027)[0].base === 9 && goalsOf(carried, 2027)[0].target === 10, carried.yearGoals)
  const late = withGoalDone(last, 'b', goalYearEnd(2026), NOW)
  check('이룸 3 해가 지난 뒤에 적은 것은 날을 적지 않는다', goalsDoneIn(late, '2026-01-01', '2026-12-31')[0].yearOnly && goalPaper(late, 2026).rows[1].done === '이루셨습니다' && !goalsDoneIn(done, '2027-01-01', '2027-12-31')[0].yearOnly, goalPaper(late, 2026).rows)
  check('개요 줄', goalLine(firm(), T) === '' && /^2027년 목표 3개 · 직원 10명/.test(goalLine(r, T)) && /지난 목표 3개/.test(goalLine(last, T)), goalLine(r, T))
}
{
  const g = (over: Partial<YearGoal>): YearGoal => ({ id: 'g', year: 2027, kind: 'staff', text: '', status: 'open', at: NOW, updatedAt: NOW, ...over })
  check('지금 1 직원 수', goalNow(firm({ employeeCount: '10명' }), g({ target: 10 }), T).reached && !goalNow(firm(), g({ target: 10 }), T).reached && /아직 몰라요/.test(goalNow(firm({ employeeCount: '' }), g({ target: 10 }), T).text))
  check('지금 2 결산이 나와야 안다', goalNow(firm(), g({ kind: 'sales', target: 1e9 }), T).text === '2027년 결산이 나오면 알 수 있어요')
  check('지금 3 인증', goalNow(firm({ certifications: '이노비즈' }), g({ kind: 'cert', cert: 'innobiz' }), T).reached || goalNow(firm({ factValues: { certifications: '이노비즈' } }), g({ kind: 'cert', cert: 'innobiz' }), T).reached)
  const paid = firm({ fundingApplications: [{ id: 'f1', programName: '창업기반지원자금', status: 'executed', executedAmount: 150_000_000, executedAt: '2027-03-02' }] })
  check('지금 4 그해에 들어온 돈만', goalNow(paid, g({ kind: 'fund', target: 100_000_000 }), T).reached && !goalNow(paid, g({ kind: 'fund', target: 100_000_000, year: 2026 }), T).reached, goalNow(paid, g({ kind: 'fund', target: 1e8 }), T))
  check('지금 숫자 1 직원', goalBase(firm(), 'staff').base === 8 && goalBase(firm({ employeeCount: '' }), 'staff').base === undefined && goalBase(firm(), 'etc').base === undefined)
}
{
  const base = add(firm(), { id: 'a', year: 2027, kind: 'staff', target: 10, base: 8 })
  const a = withGoalDone(base, 'a', '2027-06-10', '2027-06-10T01:00:00.000Z')
  const b = add(base, { id: 'b', year: 2027, kind: 'cert', cert: 'venture' })
  const m = mergeClientEdits(base, a, b)
  check('두 기기 1 서로 다른 목표를 고치면 둘 다', m.conflicts.length === 0 && m.merged.yearGoals!.length === 2 && m.merged.yearGoals!.find((g) => g.id === 'a')!.status === 'done', m)
  const c = withGoalDone(base, 'a', '2027-06-12', '2027-06-12T01:00:00.000Z')
  const both = mergeClientEdits(base, a, c)
  check('두 기기 2 둘 다 이뤘다고 하면 먼저 이룬 날로 · 묻지 않는다', both.conflicts.length === 0 && both.merged.yearGoals![0].doneOn === '2027-06-10', both.conflicts)
  const g = gatheredRecord(firm({ id: 'k' }), base, NOW)
  check('모으기 — 목표도 따라온다', g.yearGoals?.length === 1)
}

console.log(`\n올해 목표: 통과 ${passed} / 실패 ${failed}`)
if (failed) process.exit(1)
