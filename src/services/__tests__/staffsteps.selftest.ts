/**
 * D-1108 직원 수 문턱 — 언제 알리고 · 무엇을 말하고 · 무엇은 말하지 않는가.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { staffCount, staffCross, staffDoors, staffKey, staffLetter, staffSteps, staffTalk, planStaffLine, withStaffKnown } from '../staffSteps'
import { withFactConfirmed, withFactValue, withProfileFieldTyped } from '../customerFacts'
import { openPlans, planLetter, withPlan, withPlanDone } from '../hirePlan'
import { normalizeNotices, outboundNotices, withNoticeSent } from '../outbound'
import { meetingScript } from '../consultTalk'
import { planCommand } from '../command/router'
import { staffAsk } from '../command/staffCommand'
import { newsResult } from '../command/newsRun'
import { mergeClientEdits } from '../clientMerge'

let pass = 0
let fail = 0
const ok = (cond: unknown, name: string, extra = '') => {
  if (cond) pass += 1
  else {
    fail += 1
    console.log(`FAIL ${name}${extra ? ` — ${extra}` : ''}`)
  }
}
const TODAY = '2027-01-13'
const NOW = `${TODAY}T03:00:00.000Z`
const signed = { sales: { stage: 'contracted' }, contract: { status: 'signed', signedAt: '2026-06-01' } }
const base = (over: Partial<ClientOpsRecord> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '김한솔', contactPhone: '010-1111-2222', status: 'active', employeeCount: '4명', industry: '서비스 / 광고대행', businessAddress: '충북 청주시 흥덕구', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', ...signed, ...over } as never)
const grow = (r: ClientOpsRecord, n: string, day = TODAY) => withFactValue(r, 'employeeCount', n, { source: 'meeting', asOf: '', now: `${day}T03:00:00.000Z` })
const notes = (r: ClientOpsRecord, d = TODAY) => outboundNotices([r], d, '이상호').filter((n) => n.kind === 'staff')

/* ── 언제 ── */
ok(staffCount('약 12명') === 12 && staffCount('') === null && staffCount('0명') === null && staffCount('1,200명') === 1200, '직원 수 읽기')
ok(!staffLetter(base({ employeeCount: '12명' }), TODAY), '예전부터 12명인 업체에 한꺼번에 나가지 않는다')
const six = grow(base(), '6명')
ok(staffLetter(six, TODAY)?.ids.join() === 'staff:5' && staffCross(six, TODAY)?.from === 4, '4명 → 6명이면 5명 이야기', JSON.stringify(staffLetter(six, TODAY)))
ok(staffLetter(grow(base(), '12명'), TODAY)?.ids.join() === 'staff:5,staff:10', '4명 → 12명이면 두 문턱을 한 통으로')
ok(!staffLetter(grow(base({ employeeCount: '12명' }), '8명'), TODAY) && !staffLetter(grow(base({ employeeCount: '6명' }), '7명'), TODAY), '줄었거나 문턱을 넘지 않았으면 없다')
ok(!staffLetter(grow(base({ employeeCount: '' }), '12명'), TODAY), '처음 적은 수는 늘어난 것이 아니다')
ok(!!staffLetter(six, '2027-02-20') && !staffLetter(six, '2027-03-20'), '달포가 지나면 들추지 않는다')
// 글자를 치는 동안의 값은 앞 값이 되지 않는다
const typed = ['1', '12', '12명'].reduce((r, v) => withProfileFieldTyped(r, 'employeeCount', v, NOW), base())
ok(typed.factMeta?.employeeCount?.was?.value === '4', '치는 동안의 값이 앞 값이 되지 않는다', JSON.stringify(typed.factMeta?.employeeCount))
ok(withFactConfirmed(six, 'employeeCount', NOW).factMeta?.employeeCount?.was?.value === '4' && normalizeClientOps(JSON.parse(JSON.stringify(six))).factMeta?.employeeCount?.was?.value === '4', '확인해도 · 저장했다 읽어도 앞 값이 남는다')
// 칸은 글자마다 저장된다 — 처음 적는 중인 수(1 → 12)나 지웠다 다시 친 수가 '늘어난 것' 이 되지 않는다
const type = (r: ClientOpsRecord, vs: string[], day = TODAY) => vs.reduce((x, v) => withProfileFieldTyped(x, 'employeeCount', v, `${day}T03:00:00.000Z`), r)
ok(!staffLetter(type(base({ employeeCount: '' }), ['1', '12', '12명']), TODAY), '빈칸에 처음 12명을 쳐도 늘어난 것이 아니다')
ok(!staffLetter(type(base({ employeeCount: '12명' }), ['12', '1', '', '1', '13', '13명']), TODAY), '12명이던 칸을 지우고 13명으로 쳐도 10명 안내가 나가지 않는다')
ok(staffLetter(type(base(), ['', '6', '6명']), TODAY)?.ids.join() === 'staff:5', '4명이던 칸을 지우고 6명으로 치면 5명 안내')
ok(type(base(), ['', '6명']).factMeta?.employeeCount?.was?.value === '4' && type(base(), ['']).employeeCount === '' && !staffLetter(type(base(), ['']), TODAY), '비운 칸은 앞 수만 기억한다')
// 아직 안 보낸 안내가 있는데 다음 날 수가 또 바뀌어도 잃지 않는다
ok(staffLetter(grow(grow(base(), '6명', '2027-01-05'), '7명', '2027-01-06'), '2027-01-06')?.ids.join() === 'staff:5', '4 → 6 → 다음 날 7 이어도 5명 안내가 남는다')
// 잘못 친 수(44명)를 바로잡으면 그 수를 기억하지 않는다
const fixed = grow(grow(base(), '44명', '2027-01-05'), '4명', '2027-01-06')
ok(!staffLetter(fixed, '2027-01-07') && staffLetter(grow(fixed, '6명', '2027-01-20'), '2027-01-20')?.ids.join() === 'staff:5', '44명으로 잘못 쳤다가 4명으로 고친 뒤에도 5명 안내는 나간다', JSON.stringify(fixed.factMeta?.employeeCount))
// 적힌 꼴
for (const [t, n] of [['5명(대표 포함)', 4], ['5명(대표님 빼고)', 5], ['2027년 1월 기준 12명', 12], ['정규직 3명, 계약직 4명', 7], ['총 8명(정규 5명 · 계약 3명)', 8], ['5인 미만', 4], ['4~5명', 5], ['12', 12], ['1,200명', 1200], ['12명(2026.12월)', 12]] as const) ok(staffCount(t) === n, `직원 수 읽기 '${t}' = ${n}`, String(staffCount(t)))
// 계획대로 뽑은 사람까지
const plan = (r: ClientOpsRecord, n: number, when = '2027-02') => withPlan(r, { kind: 'youth', count: n, when }, NOW)
const hired = (() => {
  const r = plan(grow(base({ employeeCount: '3명' }), '4명', '2027-01-05'), 2)
  return withPlanDone(r, openPlans(r)[0].id, '2027-02-02', 2, '2027-02-03T03:00:00.000Z')
})()
ok(staffLetter(hired, '2027-02-05')?.lines[0].startsWith('새로 오신 분까지 직원이 6명이신 것으로'), '뽑은 사람까지 세어 넘으면', JSON.stringify(staffCross(hired, '2027-02-05')))
ok(!staffCross({ ...hired, factMeta: { ...hired.factMeta, employeeCount: { ...hired.factMeta?.employeeCount, asOf: '2027-02-10', updatedAt: '2027-02-10T03:00:00.000Z', was: undefined } as never } }, '2027-02-12'), '그 뒤에 받은 명부가 있으면 뽑은 사람을 또 더하지 않는다')

/* ── 안내 한 통 ── */
const letter = notes(six)[0]
ok(!!letter && letter.text.includes('김한솔 대표님') && /근로기준법|제\d+조/.test(letter.text) === false, '보낼 글에 조문 번호를 늘어놓지 않는다', letter?.text)
ok(!/늘었|늘어나|벌금|과태료|처벌|저희가|신고해 드/.test(letter?.text ?? ''), '늘었다고 단정 · 겁주기 · 대신 해 드린다는 말 0', letter?.text)
ok(/공인노무사와 확인/.test(letter?.text ?? '') && /아르바이트도 넣고/.test(letter?.text ?? ''), '세는 법 · 확인할 곳')
ok(notes({ ...six, status: 'waiting' }).length === 0, '계약 전인 분께는 글로 보내지 않는다')
const sent = withNoticeSent(six, letter, TODAY, NOW).record
ok(notes(normalizeClientOps(JSON.parse(JSON.stringify(sent)))).length === 0 && Object.keys(normalizeNotices(sent.notices).notices ?? {}).includes('staff:5'), '보낸 뒤에는 다시 뜨지 않는다', JSON.stringify(sent.notices))
ok(notes(withStaffKnown(six, 5, NOW)).length === 0 && notes(normalizeClientOps(JSON.parse(JSON.stringify(withStaffKnown(six, 5, NOW))))).length === 0, '이미 챙기고 계시면 보내지 않는다')
ok(outboundNotices([plan(six, 1)], TODAY, '').filter((n) => n.clientId === 'c1').every((n) => n.kind !== 'staff'), '같은 날 다른 안내가 있으면 그 글 뒤로')

/* ── 업종 ── */
ok(staffSteps({ industry: '제조업 / 금속가공' }).some((s) => s.at === 20) && !staffSteps({ industry: '서비스 / 광고대행' }).some((s) => s.at === 20) && !staffSteps({ industry: '' }).some((s) => s.at === 20), '안전보건관리담당자는 제조업인 것이 또렷할 때만')

/* ── 만나서 할 말 ── */
ok(staffTalk(base(), TODAY)[0]?.at === 5 && /한 분만 더/.test(staffTalk(base(), TODAY)[0].say), '한 사람 남았으면 그 이야기부터')
ok(/2월에 2명을 더 뽑으시면 직원이 10명이/.test(staffTalk(plan(base({ employeeCount: '8명' }), 2), TODAY)[0]?.say ?? ''), '들은 계획대로면 넘는 문턱', JSON.stringify(staffTalk(plan(base({ employeeCount: '8명' }), 2), TODAY)))
ok(/2월에 2명을 뽑으셨으면 직원이 10명이 되셨을 텐데/.test(staffTalk(plan(base({ employeeCount: '8명' }), 2), '2027-03-20')[0]?.say ?? ''), '그달이 지났으면 지난 말로', JSON.stringify(staffTalk(plan(base({ employeeCount: '8명' }), 2), '2027-03-20')))
ok(staffTalk(base({ employeeCount: '12명' }), TODAY).map((t) => t.at).join() === '10' && staffTalk(base({ employeeCount: '35명' }), TODAY).map((t) => t.at).join() === '30,10', '지금 해당되는 것은 큰 쪽부터 둘', staffTalk(base({ employeeCount: '35명' }), TODAY).map((t) => t.at).join())
ok(staffTalk(withStaffKnown(base({ employeeCount: '12명' }), 10, NOW), TODAY).length === 0 && staffTalk(base({ employeeCount: '' }), TODAY).length === 0, '이미 챙긴 것 · 직원 수를 모르면 없다')
const rules = base({ employeeCount: '12명', customDocuments: [{ id: 'd1', key: 'customdoc_d1', label: '취업규칙(2026)', validMonths: null, sensitive: false }] as never, documents: { customdoc_d1: { received: true, updatedAt: '2026-12-01T00:00:00Z' } } as never })
ok(staffTalk(rules, TODAY).length === 0, '취업규칙을 받아 두었으면 신고했는지 여쭙지 않는다', JSON.stringify(staffTalk(rules, TODAY)))
ok(meetingScript(base(), [], [], [], [], staffTalk(base(), TODAY).map((t) => t.say)).sections.some((s) => s.id === 'staff'), '말하기 대본에도')

/* ── 나만 보기 ── */
ok(staffDoors(base()).some((d) => /소상공인 기준/.test(d)) && staffDoors(base({ employeeCount: '9명', industry: '제조업 / 금속가공' })).length === 2, '소상공인 · 두루누리 문턱', JSON.stringify(staffDoors(base({ employeeCount: '9명', industry: '제조업 / 금속가공' }))))
ok(staffDoors(base({ employeeCount: '20명' })).length === 0, '이미 지난 문턱은 말하지 않는다')

/* ── 채용 계획 안내 ── */
const four = plan(base(), 1)
ok(planStaffLine(four, openPlans(four)) === '뽑으시면 직원이 5명이 됩니다. 5명부터는 연장 · 휴일 수당(50% 이상 더), 연차, 공휴일 유급이 모두 적용됩니다.', '채용 계획 글에 한 줄', planStaffLine(four, openPlans(four)))
ok(!!planLetter(four, TODAY)?.lines.some((l) => l.startsWith('뽑으시면 직원이 5명이')) && planStaffLine(base({ employeeCount: '6명' }), [{ kind: 'youth', count: 1 }]) === '' && planStaffLine(base(), [{ kind: 'convert', count: 3 }]) === '', '문턱을 넘을 때만 · 정규직 전환은 수가 늘지 않는다')

/* ── 말 ── */
const ask = (t: string) => JSON.stringify(staffAsk(t))
for (const [t, n] of [['직원 5명 되면 뭐 달라져', 5], ['직원이 10명 넘으면 뭐 해야 돼?', 10], ['30인 이상이면 뭐가 달라지는 거야', 30], ['직원 50명 되면 뭐 챙겨야 돼', 50], ['직원 늘면 챙길 거 뭐 있어', 0], ['5인 이상 사업장 되면 뭐가 바뀌어', 5]] as const) ok(ask(t) === JSON.stringify({ staff: n }), `알아듣는다 · ${t}`, ask(t))
for (const t of ['직원 5명 뽑으면 얼마 받아', '직원 10명 넘는 업체 어디야', '직원 3명이면 4대보험 얼마야', '직원 5명 되면 세금 뭐 달라져', '직원 5명으로 적어 줘', '직원 명부 챙겨야 할 거 있어', '내일 직원 면접 챙겨야 돼']) ok(staffAsk(t) === null, `받지 않는다 · ${t}`, ask(t))
const p = planCommand('직원 10명 되면 뭐 챙겨야 돼', { today: TODAY, clients: [] } as never)
ok(p?.kind === 'news', '길잡이', JSON.stringify(p))
const card = newsResult({ ids: [], staff: 10 }, TODAY, null)
ok(/취업규칙/.test(card.title) && (card.rows ?? []).some((r) => r.value.includes('고용노동부에 신고')) && (card.notes ?? []).some((n) => /제93조/.test(n)), '한 장 · 출처', JSON.stringify(card))
ok(/한솔테크\(주\)는 지금 직원 4명/.test(newsResult({ ids: [], staff: 0, clientId: 'c1' }, TODAY, base()).title) && newsResult({ ids: [], staff: 3 }, TODAY, null).rows?.length === 0, '업체를 짚으면 그 회사 수로 · 5명 아래', newsResult({ ids: [], staff: 0, clientId: 'c1' }, TODAY, base()).title)

/* ── 두 기기 ── */
const m = mergeClientEdits(base(), grow(base(), '6명'), { ...base(), nextAction: '전화' } as ClientOpsRecord)
ok(m.conflicts.length === 0 && m.merged.factMeta?.employeeCount?.was?.value === '4', '다른 기기 고침과 합쳐도 앞 값이 남는다', JSON.stringify(m.conflicts))
ok(staffKey(5) === 'staff:5', '열쇠')

/* ── 검토에서 나온 것 ── */
{
  const typo = grow(grow(base({ employeeCount: '12명' }), '2명', '2027-02-01'), '12명', '2027-02-02')
  ok(!staffLetter(typo, '2027-02-03'), '12 → 2(잘못 침) → 다음 날 12 는 새로 넘은 것이 아니다', JSON.stringify(typo.factMeta?.employeeCount?.was))
  ok(!staffLetter(grow(grow(base({ employeeCount: '10명' }), '9명', '2027-02-01'), '10명', '2027-02-05'), '2027-02-06'), '10 → 9 → 10')
  ok(!staffLetter(grow(base({ employeeCount: '4~5명' }), '5명'), TODAY), "'4~5명' → '5명'")
  ok(!!staffLetter(grow(grow(base({ employeeCount: '4명' }), '3명', '2027-02-01'), '6명', '2027-02-05'), '2027-02-06'), '줄었다가 더 늘어 처음 넘은 것은 알린다')
  const maker = base({ employeeCount: '18명', industry: '제조업 / 금속가공' })
  ok(!staffLetter(grow(maker, '55명'), TODAY)?.ids.includes('staff:20') && !!staffLetter(grow(maker, '25명'), TODAY)?.ids.includes('staff:20'), '안전보건관리담당자는 20명 이상 50명 미만만')
  ok(staffTalk(base({ employeeCount: '60명', industry: '제조업 / 금속가공' }), TODAY).every((t) => t.at !== 20), '만나서 할 말도 50명 미만만')
}

console.log(`staffsteps: ${pass} 통과 · ${fail} 실패`)
if (fail) process.exit(1)
