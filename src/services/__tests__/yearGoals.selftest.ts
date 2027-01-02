/** D-1128 올해 함께 이룰 것 — 목표 이름 · 지금 어디 · 여쭐 말 · 종이 글 · 저장 다듬기 · 두 기기 */
import type { ClientOpsRecord, YearGoal } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { mergeClientEdits } from '../clientMerge'
import { gatheredRecord } from '../clientGather'
import { GOAL_NOTE, goalAsk, goalBase, goalLine, goalNow, goalPaper, goalPassed, goalText, goalTitle, goalYear, goalsDoneIn, goalsOf, goalsUnsure, goalSayable, openGoals, pastGoals, withGoal, withGoalCarried, withGoalCheck, withGoalDone, withGoalOff, withGoalOpen } from '../yearGoals'

import { buildClientReport } from '../clientReport'
import { renewDone } from '../renewOffer'
import { GOAL_SAYS } from './goalCases'
import { planCommand } from '../command/router'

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
  const late = withGoalDone(last, 'b', '', NOW)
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

/* ── 검토에서 나온 것 ── */
{
  const fin = (y: number, won: string) => ({ id: `fy${y}`, group: 'credential', label: `결산 ${y}년`, value: `매출 ${won}`, updatedAt: NOW })
  const three = firm({ customFields: [fin(2023, '5억원'), fin(2024, '8억원'), fin(2025, '12억원')] })
  check('시작 숫자는 가장 새 결산', goalBase(three, 'sales').base === 1_200_000_000 && goalBase(three, 'sales').baseOf === '2025년 결산', goalBase(three, 'sales'))
  check('어림한 직원 수는 시작 숫자로 쓰지 않는다', ['5~10명', '30명 미만', '약 20명', '10명 내외'].every((v) => goalBase(firm({ employeeCount: v }), 'staff').base === undefined) && goalBase(firm({ employeeCount: '12명(대표 포함)' }), 'staff').base === 12)
  const g = (over: Partial<YearGoal>): YearGoal => ({ id: 'g', year: 2027, kind: 'staff', text: '', status: 'open', at: NOW, updatedAt: NOW, ...over })
  check('지금보다 적은 목표는 화살표 없이', goalTitle(g({ base: 8, target: 5 })) === '직원 5명' && goalTitle(g({ base: 0, target: 1 })) === '직원 1명' && goalTitle(g({ base: 8, target: 10 })) === '직원 8명 → 10명')
  const own = firm({ yearGoals: [g({ id: 'a', kind: 'etc', text: '가지급금 정리하기 (세무조사 대비)', status: 'done', doneOn: '2027-01-05' }), g({ id: 'b', base: 8, target: 10, status: 'done', doneOn: '2027-01-05' })] })
  const rep = buildClientReport(own, T, 'year')
  check('보고서 — 곤란한 말이 든 목표는 빼고 내 화면에만 알린다', rep.goals.map((x) => x.text).join() === '직원 8명 → 10명' && rep.goalsHeld.length === 1, [rep.goals, rep.goalsHeld])
  const offer = renewDone(firm({ ...own, contract: { signedAt: '2026-06-01', kind: 'retainer' } }), T)
  check('재계약 제안서 — 정해 둔 이름은 켠 채 · 곤란한 말이 든 것은 꺼 둔 채', offer.some((l) => l.text.includes('직원 8명 → 10명') && l.on) && offer.some((l) => l.text.includes('가지급금') && !l.on), offer)
  const saved = renewDone(firm({ contract: { signedAt: '2026-06-01', kind: 'retainer', endsAt: '2027-05-31', renewal: { at: T, from: '2027-06-01', end: '2028-05-31', monthly: [], once: [], terms: '', words: '', done: ['함께 정한 목표를 이룸 — 이노비즈 인증 받기 (2027년 1월)', '직접 적은 줄'], next: [] } } }), T)
  check('재계약 제안서 — 되돌린 목표는 되살리지 않는다', !saved.some((l) => l.text.includes('이노비즈')) && saved.some((l) => l.text === '직접 적은 줄'), saved)
  const only = firm({ yearGoals: [g({ id: 'y', year: 2026, base: 8, target: 10, status: 'done' })] })
  check('날을 모르는 목표 — 그 해가 기간에 온전히 들 때만', goalsDoneIn(only, '2026-12-20', T, T).length === 0 && goalsDoneIn(only, '2026-01-01', '2026-12-31', T).length === 1 && goalsDoneIn(firm({ yearGoals: [g({ id: 'y', base: 8, target: 10, status: 'done' })] }), '2027-01-01', '2027-05-05', '2027-05-05').length === 1)
  check('연말 — 내년 것을 여쭙고 그 해로 연다', goalAsk(firm(), '2027-12-15')?.year === 2028 && /^내년에/.test(goalAsk(firm(), '2027-12-15')?.say ?? '') && goalAsk(firm(), '2027-12-15')?.fresh === true)
  const two = firm({ yearGoals: [g({ id: 'p', year: 2024, base: 3, target: 5 }), g({ id: 'q', year: 2026, kind: 'cert', cert: 'venture' })] })
  check('지난 목표는 해마다 · 6월에는 새로 여쭙지 않는다 · 여쭙지 않기를 듣는다', /^2024년에 정한 목표\(직원 5명\) · 2026년에 정한 목표\(벤처.*\)는 어떻게 되셨어요\? 올해는 무엇을/.test(goalAsk(two, T)?.say ?? '') && !/무엇을/.test(goalAsk(two, '2027-06-10')?.say ?? '') && !/무엇을/.test(goalAsk({ ...two, decided: { 'goals:2027': { a: 'no', on: T } } } as never, T)?.say ?? ''), goalAsk(two, T)?.say)
  // 두 기기
  const open = firm({ yearGoals: [g({ id: 'a', base: 8, target: 10 })] })
  const phone = withGoal(open, { id: 'a', year: 2027, kind: 'staff', target: 10, base: 8, how: '상반기 한 명', was: { target: 10, base: 8 } }, NOW)!
  const pc = withGoal(phone, { id: 'a', year: 2027, kind: 'staff', target: 12, base: 8, was: { target: 10, base: 8 } }, NOW)!
  check('고치기 — 다른 기기에서 적은 칸은 그대로', pc.yearGoals![0].how === '상반기 한 명' && pc.yearGoals![0].target === 12, pc.yearGoals)
  check('접은 것을 고쳐 저장하면 다시 보인다', withGoal(withGoalOff(open, 'a', NOW), { id: 'a', year: 2027, kind: 'staff', target: 11, was: { target: 10 } }, NOW)!.yearGoals![0].status === 'open')
  const dup = normalizeClientOps({ ...open, yearGoals: [g({ id: 'a', base: 8, target: 10, checks: [{ id: 'k1', on: T, text: '한 명 뽑음' }] }), g({ id: 'z', base: 8, target: 10, status: 'done', doneOn: T, checks: [{ id: 'k2', on: T, text: '두 명째' }] }), g({ id: 'o', base: 8, target: 10, status: 'off' })] } as never)
  check('같은 목표 두 벌은 한 줄로 — 들은 이야기 · 이룬 것은 모은다', dup.yearGoals!.length === 2 && dup.yearGoals![0].status === 'done' && dup.yearGoals![0].checks!.length === 2, dup.yearGoals)
  const old = firm({ yearGoals: [g({ id: 'p', year: 2026, base: 8, target: 10 }), g({ id: 'n', base: 8, target: 10 })] })
  check('이어서 — 같은 목표가 이미 있으면 지난해 것만 접는다', withGoalCarried(old, 'p', 2027, 'x', NOW)!.yearGoals!.length === 2)
  check('이미 넘은 목표는 이어 가지 않는다', goalPassed(firm({ employeeCount: '12명' }), g({ year: 2026, base: 8, target: 10 })) && !goalPassed(firm(), g({ year: 2026, base: 7, target: 10 })))
  const gathered = gatheredRecord(firm({ id: 'k', yearGoals: [g({ id: 'x', base: 8, target: 10, status: 'off' })] }), firm({ id: 'f', yearGoals: [g({ id: 'a', base: 8, target: 10 }), g({ id: 'b', kind: 'cert', cert: 'venture' })] }), NOW)
  check('모으기 — 접어 둔 것 때문에 산 목표를 버리지 않는다', gathered.yearGoals!.filter((x) => x.status === 'open').length === 2, gathered.yearGoals)
  const half = firm({ customFields: [{ id: 'h', group: 'credential', label: '결산 2027년', value: '매출 7억원 (6개월)', updatedAt: NOW }] })
  check('여섯 달 치를 한 해처럼 말하지 않는다', !/결산 매출/.test(goalNow(half, g({ kind: 'sales', target: 5e8 }), '2027-08-01').text) && !goalNow(half, g({ kind: 'sales', target: 5e8 }), '2027-08-01').reached, goalNow(half, g({ kind: 'sales', target: 5e8 }), '2027-08-01'))
}
/* ── 두 번째 검토에서 나온 것 ── */
{
  const g = (over: Partial<YearGoal>): YearGoal => ({ id: 'g', year: 2026, kind: 'staff', text: '', status: 'open', at: NOW, updatedAt: NOW, ...over })
  const fin = (y: number, won: string) => ({ id: `fy${y}`, group: 'credential', label: `결산 ${y}년`, value: `매출 ${won}`, updatedAt: NOW })
  const late = firm({ yearGoals: [g({ base: 8, target: 10, status: 'done', doneOn: '2027-01-03' })] })
  check('해가 바뀐 뒤에 이룬 목표는 해까지 적는다', goalPaper(late, 2026).rows[0].done === '2027년 1월에 이루셨습니다', goalPaper(late, 2026).rows)
  const dunno = firm({ contract: { signedAt: '2026-06-01', kind: 'retainer' }, yearGoals: [g({ base: 8, target: 10, status: 'done' })] })
  check('이룬 날을 모르는 목표 — 재계약 제안서에는 꺼 둔 채로 · 보고서에는 뺐다고 알린다', renewDone(dunno, T).some((l) => !l.on && /직원 8명 → 10명 \(2026년\)/.test(l.text)) && goalsUnsure(dunno, '2026-06-01', T, T).length === 1 && buildClientReport(dunno, T, 'contract').goalsUnsure.length === 1, renewDone(dunno, T))
  check('12월 31일에 이룬 것은 그날 것이다', !goalsDoneIn(firm({ yearGoals: [g({ base: 8, target: 10, status: 'done', doneOn: '2026-12-31' })] }), '2026-12-01', '2026-12-31', T)[0].yearOnly)
  const before = firm({ customFields: [fin(2025, '12억원')] })
  check('매출 목표는 그 해 결산으로만 넘었는지 본다', !goalPassed(before, g({ kind: 'sales', target: 1e9 })) && goalPassed(firm({ customFields: [fin(2026, '12억원')] }), g({ kind: 'sales', target: 1e9 })))
  check('앞 해 것이 아닌 결산은 어느 해 숫자인지 적는다', goalTitle(g({ year: 2027, kind: 'sales', base: 1e9, baseOf: '2024년 결산', target: 1.5e9 })) === '매출 15억원 (2024년 10억원)' && goalTitle(g({ year: 2027, kind: 'sales', base: 1e9, baseOf: '2026년 결산', target: 1.5e9 })) === '매출 10억원 → 15억원', goalTitle(g({ year: 2027, kind: 'sales', base: 1e9, baseOf: '2024년 결산', target: 1.5e9 })))
  check('보통 목표는 가리지 않는다', ['불량률 3%로 낮추기', '현장 담당자 교육 마치기', '할인 행사 세 번'].every((text) => goalSayable({ kind: 'etc', text })) && !goalSayable({ kind: 'etc', text: '가지급금 정리' }))
  check('직원 수 — 적은 날은 수가 아니다 · 두 가지 수는 비운다', goalBase(firm({ employeeCount: '2026년 3월 12명' }), 'staff').base === 12 && goalBase(firm({ employeeCount: '정규직 5명, 계약직 3명' }), 'staff').base === undefined, [goalBase(firm({ employeeCount: '2026년 3월 12명' }), 'staff'), goalBase(firm({ employeeCount: '정규직 5명, 계약직 3명' }), 'staff')])
  const kept = gatheredRecord(firm({ id: 'k', yearGoals: [g({ id: 'x', year: 2027, base: 8, target: 10 })] }), firm({ id: 'f', yearGoals: [g({ id: 'a', year: 2027, base: 8, target: 10, how: '상반기 한 명', checks: [{ id: 'c1', on: T, text: '한 명 뽑음' }] })] }), NOW)
  check('모으기 — 같은 목표의 할 일 · 들은 이야기도 따라온다', kept.yearGoals!.length === 1 && kept.yearGoals![0].how === '상반기 한 명' && kept.yearGoals![0].checks?.length === 1, kept.yearGoals)
  // 목표를 말했는데 다 못 알아들은 말 — 그 회사의 지금 숫자를 바꾸지 않는다
  const clients = [normalizeClientOps({ id: 'h', companyName: '한솔테크', status: 'active' } as never)]
  const bad = ['한솔테크 올해 목표 직원 두 명쯤 더 구해 보기로 적어 줘', '한솔테크 올해 목표 매출 15억 정도 바라신대 적어 줘', '한솔테크 직원 수 목표치 20명으로 바꿔 줘', '한솔테크 올해 목표 예상 매출 15억으로 적어 줘'].filter((t) => planCommand(t, { today: T, clients, nowMin: 600 } as never)?.kind === 'client-edit')
  check('목표 말이 회사 정보를 고치지 않는다', bad.length === 0, bad)
  const named = [normalizeClientOps({ id: 'm', companyName: '목표설계사무소', status: 'active' } as never)]
  check('이름 속 목표는 목표가 아니다', ['목표설계사무소 직원 12명으로 적어 줘', '목표설계사무소 매출 15억으로 적어 줘', '목표설계사무소 전화번호 010-1234-5678로 바꿔 줘'].every((t) => planCommand(t, { today: T, clients: named, nowMin: 600 } as never)?.kind === 'client-edit'))
  const year = (say: string, today: string) => { const p = planCommand(say, { today, clients, nowMin: 600 } as never) as { path?: string } | null; return new URLSearchParams(p?.path?.split('?')[1] ?? '').get('goals') }
  check('11 · 12월의 새해 목표는 다음 해', year('한솔테크 새해 목표 적어 줘', '2026-12-20') === '2027' && year('한솔테크 올해 목표 보여 줘', '2026-12-20') === '2026' && year('한솔테크 새해 목표 적어 줘', T) === '2027', [year('한솔테크 새해 목표 적어 줘', '2026-12-20'), year('한솔테크 올해 목표 보여 줘', '2026-12-20')])
}
{
  const clients = ['(주)한솔테크', '다움에너지', '미래푸드', '청우정밀', '목표설계사무소', '올해컴퍼니'].map((companyName, i) => normalizeClientOps({ id: `c${i + 1}`, companyName, status: 'active' } as never))
  const bad: string[] = []
  for (const [say, want, focus, fill] of GOAL_SAYS)
    for (const basic of [false, true]) {
      const p = planCommand(say, { today: T, clients, nowMin: 600, basic, ...(focus ? { focusClientId: focus } : {}) } as never) as { kind: string; path?: string } | null
      const q = p?.kind === 'open' ? new URLSearchParams(p.path?.split('?')[1] ?? '') : null
      const got = !!q?.get('goals')
      const filled = q?.get('gk') ? `${q.get('gk')} ${q.get('gt') ?? (q.get('gm') ? `+${q.get('gm')}` : q.get('gc'))}` : ''
      if (got !== want || (want && filled !== (fill ?? ''))) bad.push(`${say}${focus ? ' [고른 업체]' : ''} → ${p ? `${p.kind} ${p.path ?? ''}` : '대화'}`)
    }
  check(`말 ${GOAL_SAYS.length}가지`, bad.length === 0, [...new Set(bad)])
}
console.log(`\n올해 목표: 통과 ${passed} / 실패 ${failed}`)
if (failed) process.exit(1)
