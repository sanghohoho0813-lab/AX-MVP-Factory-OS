/**
 * D-1112 계약한 고객을 만나기 전 한 장 — 무엇을 여쭙고 · 무엇이 '나만 보기' 이고 · 언제부터의 일을 세는가.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { setCustomerAudience } from '../../config/customerAudience'
import { normalizeClientOps } from '../clientOpsService'
import { buildAgenda } from '../upcomingAgenda'
import { buildClientSchedule } from '../clientOpsSchedule'
import { meetPrepPath } from '../apptKind'
import { buildMeetCare, careAskText, careTalks, isCareMeeting } from '../meetCare'
import { buildMonthNews, NOW_YM } from '../monthNews'
import { setWaitingUpload } from '../uploadWaiting'

let pass = 0
let fail = 0
const ok = (cond: unknown, name: string, extra: unknown = '') => {
  if (cond) pass += 1
  else {
    fail += 1
    console.log(`FAIL ${name}${extra === '' ? '' : ` — ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`}`)
  }
}
const T = '2027-03-20'
const iso = (d: string, h = '03') => `${d}T${h}:00:00.000Z`
const rec = (over: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({
    id: 'c1', companyName: '주식회사 세종정밀', representativeName: '정세종', contactPhone: '010-1111-2222', status: 'active', businessType: 'corporation',
    nextAction: '정책자금 서류 확인 미팅 · 오후 2시', nextActionDueDate: '2027-03-22', employeeCount: '12명', establishedAt: '2015-03-02',
    factMeta: { employeeCount: { source: 'manual', status: 'confirmed', asOf: '', confirmedAt: iso('2027-03-01'), updatedAt: iso('2027-03-01') } },
    contract: { status: 'signed', signedAt: '2026-06-02', kind: 'service' }, sales: { stage: 'contracted' }, services: {}, documents: {}, fees: [], activity: [],
    createdAt: iso('2026-06-02'), updatedAt: iso('2027-03-10'), ...over,
  } as never)
let n = 0
const j = (entryDate: string, entryType: string, content: string, over: Partial<JournalEntry> = {}): JournalEntry =>
  ({ id: `j${(n += 1)}`, clientId: 'c1', entryDate, entryType, content, dueDate: '', completed: false, completedAt: '', serviceKey: '', pinned: false, createdAt: iso(entryDate), updatedAt: iso(entryDate), ...over }) as unknown as JournalEntry
const say = (r: ClientOpsRecord, log: JournalEntry[] = [], day = T) => buildMeetCare(r, log, day).asks.map((a) => a.say)

ok(isCareMeeting(rec()) && !isCareMeeting(rec({ status: 'waiting', sales: { stage: 'm2' }, contract: {} })), '계약한 고객만')

/* ── 여쭐 것 ── */
const REQ = { id: 'r1', sentAt: '2027-03-02', sentAtIso: iso('2027-03-02'), title: '정책자금 서류', items: [{ label: '재무제표', where: '' }, { label: '4대보험 가입자명부', where: '' }], todoId: 'todo-req' }
{
  const r = rec({ docRequests: [REQ] })
  const a = buildMeetCare(r, [], T).asks
  ok(a[0]?.kind === 'doc' && a[0].say === '지난번에 부탁드린 재무제표 · 4대보험 가입자명부는 언제쯤 받을 수 있을까요?' && a[0].note === '18일째 기다리는 중', '안 온 서류가 맨 먼저 · 며칠째', a)
  setWaitingUpload('c1', 2)
  const u = buildMeetCare(r, [], T)
  ok(u.uploads === 2 && !u.asks.some((x) => x.id === 'doc:wait'), '이미 올려 주셨으면 여쭙지 않고 넣을 것이 있다고', u.asks)
  setWaitingUpload('c1', 0)
  const d = buildMeetCare(rec({ docRequests: [{ ...REQ, dueOn: '2027-03-25' }] }), [], T).asks[0]
  ok(d?.say === '3/25까지 주시기로 하신 재무제표 · 4대보험 가입자명부, 그날 받을 수 있을까요?' && /아직 그날 전/.test(d.note), '주시기로 한 날 전이면 재촉하지 않는 말', d)
  const past = buildMeetCare(rec({ docRequests: [{ ...REQ, dueOn: '2027-03-15' }] }), [], T).asks[0]
  ok(/언제쯤 받을 수 있을까요/.test(past?.say ?? ''), '그날이 지났으면 다시 여쭌다', past)
  const got = rec({ docRequests: [REQ], documents: { financialStatements: { received: true, uploadedAt: iso('2027-03-10'), issuedAt: '', fileName: 'a.pdf' } } })
  ok(!/재무제표/.test(say(got)[0] ?? ''), '받은 서류는 빠진다', say(got))
}
{
  const r = rec({ services: { venture: { status: 'waiting_client', waitingSince: iso('2027-03-10'), startedAt: iso('2027-02-01'), completedAt: null, dueDate: '', nextStep: '기술 설명 답 기다림', memo: '' } } })
  const a = buildMeetCare(r, [], T).asks.find((x) => x.kind === 'reply')
  ok(/여쭤본 것, 답을 들을 수 있을까요\?$/.test(a?.say ?? '') && !/기술 설명/.test(a?.say ?? '') && a?.note === '기술 설명 답 기다림 · 10일째 기다리는 중', '회신 대기 — 내부 글은 덧붙임에만', a)
}
{
  const log = [j('2027-03-10', 'follow_up', '맞춤 진단서 전달 · 반응 확인 — 정책자금', { serviceKey: 'pitch:follow', dueDate: '2027-03-13' })]
  const c = buildMeetCare(rec(), log, T)
  ok(c.asks.some((a) => a.kind === 'pitch' && /진단서는 받아 보셨어요/.test(a.say)) && c.todos.length === 0, '확인 안 한 진단서 — 여쭐 것에만(할 일에 두 번 아님)', c)
  const done = buildMeetCare(rec(), [{ ...log[0], completed: true, completedAt: iso('2027-03-14') }], T)
  ok(!done.asks.some((a) => a.kind === 'pitch'), '확인을 마쳤으면 다시 여쭙지 않는다')
}
{
  const plan = { hirePlans: [{ id: 'p1', kind: 'youth', when: '2027-05', count: 2, saidAt: iso('2027-03-01'), at: iso('2027-03-01') }] }
  ok(say(rec(plan)).some((x) => /5월에 청년 2명/.test(x) && /그대로/.test(x)), '들은 채용 계획을 이어 여쭌다', say(rec(plan)))
  setCustomerAudience(true)
  ok(!say(rec(plan)).some((x) => /청년/.test(x)), '구독 고객 계정에는 채용 계획(닫힌 기능)이 없다', say(rec(plan)))
  setCustomerAudience(false)
}
ok(!say(rec()).some((x) => /직원/.test(x)), '이번 달에 적은 직원 수는 다시 묻지 않는다', say(rec()))
{
  const old = rec({ factMeta: { employeeCount: { source: 'manual', status: 'confirmed', asOf: '', confirmedAt: iso('2026-10-02'), updatedAt: iso('2026-10-02') } } })
  const a = buildMeetCare(old, [], T).asks.find((x) => x.id === 'staff')
  ok(a?.say === '직원은 그대로 12분이세요?' && a.note === '10월에 적은 수예요', '석 달 지난 직원 수는 다시', a)
  ok(say(rec({ employeeCount: '', factMeta: {} })).includes('지금 직원은 대표님 빼고 몇 분이세요?'), '비어 있으면 여쭌다')
}
ok(buildMeetCare(rec(), [], T).asks.some((a) => a.kind === 'year' && /2026년/.test(a.note)), '지난해 서류 — 아직 안 온 것', buildMeetCare(rec(), [], T).asks)

/* ── 지난 이야기 ── */
const LOG = [
  j('2027-02-10', 'note', '정책자금 상담 미팅 — 했어요\n설비 2대 더 들이신대요. 5월에 결정', { serviceKey: 'appt:done' }),
  j('2027-03-05', 'call', '재무제표 관련 통화\n세무사에게 받아 주신다고 함'),
  j('2027-03-06', 'call', '전화 안 받으심'),
  j('2027-03-07', 'call', '세무사와 통화함'),
  j('2027-03-08', 'note', '대표님 통화함', { serviceKey: 'personal' }),
  j('2027-03-09', 'note', '다음 주 미팅 준비'),
  j('2027-03-09', 'note', '다른 업체 미팅 진행', { clientId: 'c2' }),
]
{
  const t = careTalks(rec(), LOG, T)
  ok(t.length === 2 && t[0].on === '2027-03-05' && t[0].what === '통화' && /세무사에게 받아/.test(t[0].text) && !t[0].met, '이야기한 것만 · 새것부터', t)
  ok(t[1].what === '정책자금 상담 미팅' && t[1].met && t[1].text === '설비 2대 더 들이신대요. 5월에 결정', '약속 결과의 들은 말', t[1])
  const both = rec({ sales: { stage: 'contracted', meetings: [{ id: 'm', at: iso('2027-02-10'), round: 3, text: '설비 2대 더 들이신대요. 5월에 결정', issues: [], hesitant: [], nextDocs: [], reaction: '' }] } })
  const c = careTalks(both, [j('2027-02-10', 'note', '정책자금 상담 미팅 — 했어요\n들은 말은 미팅 기록에 적었어요', { serviceKey: 'appt:done' })], T)
  ok(c.filter((x) => x.text).length === 1, '미팅 기록과 업무 일기에 같은 말이 두 번 나오지 않는다', c)
}

/* ── 지난 만남 뒤 한 일 ── */
{
  const svc = (status: string, completedAt: string | null, startedAt = iso('2026-12-01')) => ({ status, startedAt, completedAt, waitingSince: null, dueDate: '', nextStep: '', memo: '' })
  const r = rec({
    services: { venture: svc('done', iso('2027-01-15')), patent: svc('done', iso('2027-03-02')), policyFund: svc('in_progress', null) },
    notices: { 'news:now:2027-03-10': '2027-03-10' },
  })
  const todo = j('2027-03-03', 'follow_up', '연구소 현판 사진 정리', { completed: true, completedAt: iso('2027-03-04') })
  const c = buildMeetCare(r, [...LOG, todo], T)
  ok(c.metOn === '2027-02-10', '지난 만남 — 통화가 아니라 만난 날', c.metOn)
  ok(c.did.length === 1 && /마무리 \(3\/2\)/.test(c.did[0]), '그 뒤에 끝낸 일만(1월 일은 빠짐) · 진행 상황 글을 보냈어도 센다', c.did)
  ok(c.didInner.some((x) => /현판 사진/.test(x)) && !c.did.some((x) => /현판/.test(x)), '내가 끝낸 할 일은 나만 보기로', c.didInner)
  ok(c.doing.length === 1 && /진행 중/.test(c.doing[0]), '하고 있는 일', c.doing)
  ok(!c.did.some((x) => /만나 뵌 날|통화드린 날/.test(x)) && !c.next.some((x) => /3\/22/.test(x)), '만난 날 · 바로 위의 약속은 되풀이하지 않는다', [c.did, c.next])
  const today = buildMeetCare(r, [...LOG, j(T, 'note', '정책자금 서류 확인 미팅 — 했어요\n오늘 말씀', { serviceKey: 'appt:done' })], T)
  ok(today.metOn === '2027-02-10', '오늘 만난 것은 지난 만남이 아니다', today.metOn)
  ok(buildMeetCare(r, [], T).metOn === '' && buildMeetCare(r, [], T).did.length >= 0, '만난 적이 없으면 비워 둔다')
  const plain = buildMonthNews(r, LOG, T, NOW_YM).lines.filter((l) => l.group === 'did' && l.on)
  ok(!plain.some((l) => /3\/2\)/.test(l.text)), '고객에게 보내는 진행 상황 글은 예전 그대로(지난번 글 뒤부터)', plain)
}

/* ── 만나기 전에 끝낼 일 ── */
{
  const log = [
    j('2027-03-10', 'follow_up', '세종정밀 견적서 보내기', { dueDate: '2027-03-18' }),
    j('2027-03-10', 'follow_up', '신청서 초안 확인', { dueDate: '2027-03-22' }),
    j('2027-03-10', 'follow_up', '4월 점검', { dueDate: '2027-04-10' }),
    j('2027-03-10', 'follow_up', '서류 받았는지 확인', { dueDate: '2027-03-20', id: 'todo-req' }),
    j('2027-03-10', 'follow_up', '서류 다 받을 때까지', { dueDate: '2027-03-20', serviceKey: 'goal:docs' }),
    j('2027-03-10', 'follow_up', '헬스장', { dueDate: '2027-03-20', serviceKey: 'personal' }),
  ]
  const t = buildMeetCare(rec({ docRequests: [REQ] }), log, T).todos
  ok(t.map((x) => x.text).join('|') === '세종정밀 견적서 보내기|신청서 초안 확인' && t[0].late && !t[1].late, '그날까지인 것 · 밀린 것만', t)
}

/* ── 돈 · 계약 — 나만 보기 ── */
{
  const fee = (id: string, label: string, amount: number, dueDate: string, over: Record<string, unknown> = {}) => ({ id, serviceKey: null, kind: 'etc', label, amount, agentFee: null, agentName: '', agentPaidAt: null, dueDate, receivedAt: null, note: '', ...over })
  const r = rec({
    fees: [fee('a', '잔금', 3_000_000, '2027-03-01'), fee('b', '중도금', 1_000_000, '2027-03-28'), fee('c', '성과보수', 500_000, '2027-06-01'), fee('d', '계약금', 2_000_000, '2026-06-02', { receivedAt: '2026-06-02' })],
    contract: { status: 'signed', signedAt: '2026-04-21', kind: 'service', termFrom: '2026-04-21', endsAt: '2027-04-20' },
  })
  const c = buildMeetCare(r, [], T)
  ok(c.money.map((m) => m.id).join() === 'a,b,renew' && /19일 지났어요/.test(c.money[0].text) && /3\/28에 받기로/.test(c.money[1].text), '지난 돈 · 두 주 안 돈 · 재계약 때', c.money)
  ok(c.money[2].path.endsWith('?renew=1') && c.money[0].path.endsWith('?tab=fees'), '갈 곳')
  const text = careAskText(c.asks)
  ok(text.startsWith('· ') && !/만원|300만|지났어요|기다리는 중/.test(text), '복사하는 말에는 돈 · 나만 볼 덧붙임이 없다', text)
}

/* ── 들어가는 길 ── */
ok(meetPrepPath('c1', '정책자금 서류 확인 미팅 · 오후 2시') === '/sales/meeting?client=c1' && meetPrepPath('c1', '세무사에게 자료 보내기') === '' && meetPrepPath('c1', '') === '', '만나는 약속만 미팅 준비로')
{
  const r = rec({ nextActionDueDate: '2027-03-25' })
  const item = (x: ClientOpsRecord) => buildAgenda({ schedule: buildClientSchedule(x, T), journal: [], clientNames: new Map([['c1', x.companyName]]), prospectIds: new Set(), today: T }).find((a) => a.kind === 'next')
  ok(item(r)?.href === '/sales/meeting?client=c1' && item(rec({ nextAction: '견적 회신', nextActionDueDate: '2027-03-25' }))?.href === '/ops/clients/c1', '다가오는 약속에서도', item(r))
}

/* ── 독립 검토에서 나온 것 ── */
ok(meetPrepPath('c1', '안부 방문', true) === '', '끝난 고객의 방문은 업체 화면으로')
{
  const closed = rec({ status: 'completed', nextAction: '안부 방문', nextActionDueDate: '2027-03-25' })
  const href = buildAgenda({ schedule: buildClientSchedule(closed, T), journal: [], clientNames: new Map([['c1', closed.companyName]]), prospectIds: new Set(), closedIds: new Set(['c1']), today: T }).find((a) => a.kind === 'next')?.href
  ok(href === '/ops/clients/c1', '다가오는 약속에서도', href)
  const zero = rec({ employeeCount: '0명', factMeta: { employeeCount: { source: 'manual', status: 'confirmed', asOf: '', confirmedAt: iso('2026-10-02'), updatedAt: iso('2026-10-02') } } })
  ok(say(zero).includes('지금도 직원 없이 혼자 하고 계세요?') && !say(zero).some((x) => /0분/.test(x)), '직원 0명', say(zero))
}
{
  // 같은 날 같은 만남이 두 줄로 나오지 않는다
  const both = rec({ sales: { stage: 'contracted', meetings: [{ id: 'm', at: iso('2027-02-10'), round: 3, text: '5월에 결정하신대요', issues: [], hesitant: [], nextDocs: [], reaction: '' }] } })
  const t = careTalks(both, [j('2027-02-10', 'note', '정책자금 상담 미팅 — 했어요\n들은 말은 미팅 기록에 적었어요', { serviceKey: 'appt:done' })], T)
  ok(t.length === 1 && t[0].text === '5월에 결정하신대요', '미팅 기록이 있으면 빈 약속 줄은 뺀다', t)
  ok(careTalks(rec(), [j('2027-02-10', 'note', '경과 미팅 — 했어요', { serviceKey: 'appt:done' })], T).length === 1, '적은 말이 없어도 하나뿐이면 보인다')
  ok(buildMeetCare(rec(), [j('2027-03-05', 'note', '세무사 미팅 — 했어요', { serviceKey: 'appt:done' }), j('2027-03-06', 'note', '신보 방문 상담 — 했어요', { serviceKey: 'appt:done' })], T).metOn === '', '세무사 · 기관과 만난 것은 지난 만남이 아니다')
}
{
  const st = { status: 'in_progress', startedAt: iso('2026-12-01'), completedAt: null, waitingSince: null, dueDate: '', nextStep: '사모님 명의 차량부터 정리 — 민감', note: '' }
  const c = buildMeetCare(rec({ services: { policyFund: st } }), [], T)
  ok(!c.next.some((x) => /사모님/.test(x)) && c.nextInner.some((x) => /사모님/.test(x)), '업무에 적어 둔 내 글은 나만 보기로', [c.next, c.nextInner])
}
{
  const plan = (over: Record<string, unknown>) => say(rec({ hirePlans: [{ id: 'p1', kind: 'youth', when: '2027-05', count: 2, at: iso('2027-03-01'), updatedAt: iso('2027-03-01'), status: 'planned', ...over }] })).filter((x) => /청년|직원 1명이|정규직/.test(x))
  ok(plan({ toldDoneOn: '2027-03-10' })[0] === '청년 2명을 뽑으셨다고 하셨는데, 언제부터 출근하셨어요?', "이미 뽑으셨다고 들었으면 '그대로이신가요' 가 아니다", plan({ toldDoneOn: '2027-03-10' }))
  ok(plan({ recheck: { on: '2027-03-10', said: '뽑을 수도', maybe: true } })[0] === '5월에 청년 2명을 뽑으실 수도 있다고 하셨는데, 정해지셨어요?', "'뽑을 수도' 는 그 말 그대로", plan({ recheck: { on: '2027-03-10', said: '뽑을 수도', maybe: true } }))
  ok(plan({ kind: 'leave', toldDoneOn: '2027-03-10', count: 1 })[0] === '직원 1명이 육아휴직을 시작하셨다고 하셨는데, 언제부터 쉬고 계세요?' && plan({ kind: 'convert', toldDoneOn: '2027-03-10', count: 1 })[0]?.endsWith('정규직으로 바꾸셨다고 하셨는데, 언제 바꾸셨어요?'), '육아휴직 · 정규직 전환', [plan({ kind: 'leave', toldDoneOn: '2027-03-10', count: 1 }), plan({ kind: 'convert', toldDoneOn: '2027-03-10', count: 1 })])
}

console.log(`meetcare: ${pass} pass · ${fail} fail`)
if (fail) process.exit(1)
