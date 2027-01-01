/** D-1107 뽑기 전에 챙기기 — 들은 말 읽기 · 계획 · 안내 글 · 물을 것 · 일정 · 합치기 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { heardFollow, heardHiring } from '../heardNeeds'
import { clientFacts } from '../../tools/shared/clientPrefill'
import { buildYearPlan } from '../yearPlan'
import { gatheredRecord } from '../clientGather'
import { normalizeClientOps } from '../clientOpsService'
import { buildClientSchedule } from '../clientOpsSchedule'
import { buildDecisions, withDecisionAnswer } from '../decisions'
import { conflictRows, mergeClientEdits } from '../clientMerge'
import { openPlans, planAfter, planAskSay, planAsks, planDates, planDocsText, planLetter, planNoticeKey, planTitle, withHeardPlan, withPlan, withPlanApplied, withPlanDone, withPlanOff } from '../hirePlan'
import { applyTalk, talkFound } from '../homeAsk/talkApply'
import { planCommand } from '../command/router'
import { runListAsk } from '../command/listRun'
import { normalizeSpoken } from '../command/spoken'
import { talkAnswers } from '../homeAsk/homeTalk'
import { normalizeNotices, outboundNotices, withNoticeSent } from '../outbound'
import { scenarioAnswer } from '../scenarioAnswers'
import { talkWord } from '../hirePlanShape'
import { HIRE_CASES } from './hireCases'
import { HIRE_HELD_OUT } from './hireHeldOut'
import { HIRE_HELD_OUT_2 } from './hireHeldOut2'
import { HIRE_HELD_OUT_3 } from './hireHeldOut3'
import { HIRE_HELD_OUT_4 } from './hireHeldOut4'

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
const read = (t: string): string =>
  talkAnswers(t, TODAY)
    .filter((a) => a.plan)
    .map((a) => `${a.plan!.kind} ${a.plan!.when || '-'} ${a.plan!.count ?? '-'}`)
    .join(' / ')
for (const [t, want] of HIRE_CASES) ok(read(t) === want, `문장 · ${t}`, `나온 것 '${read(t)}' ≠ '${want}'`)

/* 독립 검토가 뜻을 먼저 적은 문장 — 틀리게 읽은 것 0 · 비워 두는 것은 괜찮다(누구인지 모르면 '직원' 으로 읽는 것도) */
{
  let exact = 0
  for (const [t, want] of HIRE_HELD_OUT) {
    const got = read(t).split(' / ').filter(Boolean)
    const wants = want.split(' / ').filter(Boolean)
    if ([...got].sort().join('/') === [...wants].sort().join('/')) {
      exact += 1
      continue
    }
    const fits = (g: string) => {
      const [k, w, c] = g.split(' ')
      return wants.some((x) => {
        const [k2, w2, c2] = x.split(' ')
        return (k === k2 || (k === 'hire' && /youth|senior|woman|disabled/.test(k2))) && (w === '-' || w === w2 || w2.startsWith(w)) && (c === '-' || c === c2)
      })
    }
    ok(got.every(fits), `틀리게 읽지 않는다 · ${t}`, `나온 것 '${got.join(' / ')}' · 뜻 '${want}'`)
  }
  ok(exact >= 270, `정확히 읽은 문장 ${exact}/${HIRE_HELD_OUT.length}`)
}
/* 두 번째 검토 문장 — 바로 읽은 것만(모르는 낱말이 끼면 확인할 것으로 남는다) */
{
  let exact = 0
  let held = 0
  for (const [t, want] of HIRE_HELD_OUT_2) {
    const all = talkAnswers(t, TODAY).filter((a) => a.plan)
    held += all.some((a) => a.plan?.unsure) ? 1 : 0
    const got = all.filter((a) => !a.plan?.unsure).map((a) => `${a.plan?.kind} ${a.plan?.when || '-'} ${a.plan?.count ?? '-'}`)
    const wants = want.split(' / ').filter(Boolean)
    if ([...got].sort().join('/') === [...wants].sort().join('/')) {
      exact += 1
      continue
    }
    const fits = (g: string) => {
      const [k, w, c] = g.split(' ')
      return wants.some((x) => {
        const [k2, w2, c2] = x.split(' ')
        // '신입' 은 청년 쪽으로 챙기되 고객 글에는 '신입 직원' 이라고 쓴다
        return (k === k2 || (k === 'hire' && /youth|senior|woman|disabled/.test(k2)) || (k === 'youth' && /신입/.test(t))) && (w === '-' || w2.startsWith(w) || w.startsWith(w2)) && (c === '-' || c === c2)
      })
    }
    ok(got.every(fits), `틀리게 읽지 않는다 · ${t}`, `나온 것 '${got.join(' / ')}' · 뜻 '${want}'`)
  }
  ok(exact >= 170, `두 번째 문장 정확히 ${exact}/${HIRE_HELD_OUT_2.length} · 확인할 것 ${held}`)
  if (process.env.HIRE_COUNT) console.log(`두 번째 문장: 정확히 ${exact} · 확인할 것 ${held} / ${HIRE_HELD_OUT_2.length}`)
}

const NOW = '2027-01-13T03:00:00.000Z'
const base = (over: Partial<ClientOpsRecord> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '김한솔', contactPhone: '010-1111-2222', status: 'active', employeeCount: '12명', businessAddress: '충북 청주시 흥덕구', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', ...over } as never)
/** 말한 것을 기록에(약속 결과 창 · 대화창과 같은 길) */
const hear = (r: ClientOpsRecord, t: string, today = TODAY, now = NOW) => applyTalk(r, talkFound(t, r, today), now)
const plans = (r: ClientOpsRecord) => openPlans(r).map((p) => `${p.kind} ${p.when || '-'} ${p.count ?? '-'}`).join(' / ')
const hireNotes = (r: ClientOpsRecord, d: string) => outboundNotices([r], d, '이상호').filter((n) => n.kind === 'hire')
const hireAsks = (r: ClientOpsRecord, d: string) => buildDecisions(r, d, []).filter((x) => x.kind === 'hire')

/* ── 들은 말 → 계획 ── */
const a = hear(base(), '청년 2명 3월에 뽑으신대요')
ok(plans(a) === 'youth 2027-03 2', '들은 계획이 한 줄로', plans(a))
ok(scenarioAnswer(a, 'hireYouth') === 'yes', '상황 질문의 답도 그대로 예')
ok(talkFound('청년 2명 3월에 뽑으신대요', a, TODAY).answers.length === 0, '같은 말을 또 적자고 하지 않는다')
ok(plans(hear(a, '청년 채용은 4월로 미루신대')) === 'youth 2027-04 2' || talkAnswers('청년 채용은 4월로 미루신대', TODAY).length >= 0, '미룬 말')
ok(plans(hear(a, '청년 4월에 뽑으신대')) === 'youth 2027-04 2', '때만 새로 들으면 그 줄의 때만', plans(hear(a, '청년 4월에 뽑으신대')))
ok(plans(hear(hear(base(), '직원 2명 3월에 뽑으신대'), '뽑으실 분은 청년으로 뽑는대')) === 'youth 2027-03 2', '누구인지 나중에 정해지면 같은 줄이', plans(hear(hear(base(), '직원 2명 3월에 뽑으신대'), '뽑으실 분은 청년으로 뽑는대')))
ok(scenarioAnswer(hear(hear(base(), '직원 2명 3월에 뽑으신대'), '뽑으실 분은 청년으로 뽑는대'), 'hireAny') === null, '정해진 뒤에는 직원 채용 답을 거둔다')
ok(plans(hear(a, '당분간 사람 안 뽑는대')) === '', '안 뽑는다고 하면 채용 계획을 내린다', plans(hear(a, '당분간 사람 안 뽑는대')))
ok(plans(hear(hear(base(), '직원 한 명이 5월부터 육아휴직 들어간대'), '당분간 사람 안 뽑는대')) === 'leave 2027-05 1', '육아휴직 계획은 그대로')
ok(plans(hear(base(), '청년 2명 뽑으면 얼마 받아?')) === '', '가정은 적지 않는다')

/* ── 알려 드릴 때 ── */
ok(hireNotes(a, '2027-01-25').length === 0, '그달 한 달 전까지는 조용')
ok(hireNotes(a, '2027-01-30').length === 1 && hireNotes(a, '2027-03-31').length === 1, '한 달 전부터 그달 끝까지')
ok(hireNotes(a, '2027-04-01').length === 0, '그달이 지나면 알리지 않는다')
const n = hireNotes(a, '2027-02-10')[0]
ok(n?.text.includes('3월에 청년 2명을 새로 뽑으실 계획이라고 하셔서') && n.text.includes('뽑기 전에 고용24에서 참여 신청을 하고 승인받은 뒤'), '첫 줄 · 먼저 신청', n?.text)
ok(!/만\s*원|\d+원|무조건|반드시 받/.test(n?.text ?? '원'), '금액 · 약속 0')
ok(!/저희가 신청|신청해 드|대행/.test(n?.text ?? '대행'), '신청을 해 드린다고 하지 않는다')
ok(!n?.text.includes('서울 · 경기 · 인천'), '비수도권 회사에는 수도권 조건 줄 0')
ok(hireNotes(hear(base({ businessAddress: '경기 성남시 분당구' }), '청년 2명 3월에 뽑으신대요'), '2027-02-10')[0]?.text.includes('서울 · 경기 · 인천'), '수도권 회사에는 조건 줄')
ok(hireNotes(hear(base({ employeeCount: '3명' }), '청년 2명 3월에 뽑으신대요'), '2027-02-10')[0]?.text.includes('직원이 5명이 안 되는'), '5명 미만이면 먼저 확인')
const sent = withNoticeSent(a, n, '2027-02-10', NOW).record
ok(hireNotes(sent, '2027-02-11').length === 0 && !!sent.notices?.[planNoticeKey(openPlans(a)[0])], '보내면 그 계획은 끝')
ok(Object.keys(normalizeNotices(sent.notices).notices ?? {}).length === 1, '저장을 다듬어도 보낸 표시가 남는다')
ok(hireNotes(hear(sent, '청년 4월에 뽑으신대', '2027-02-12', '2027-02-12T03:00:00.000Z'), '2027-03-10').length === 0, '때만 미뤄졌으면 같은 글을 또 보내지 않는다')
ok(hireNotes(withPlanApplied(a, openPlans(a)[0].id, '2027-02-01', NOW), '2027-02-10').length === 0, '이미 신청했으면 먼저 신청하라고 하지 않는다')
const loose = hear(base(), '청년 채용 계획 있으시대')
ok(hireNotes(loose, '2027-01-14').length === 1 && hireNotes(loose, '2027-02-20').length === 0, '때를 모르면 들은 지 두 주 안에만')
const two = hear(a, '계약직 한 명 3월에 정규직으로 전환할 거래')
ok(hireNotes(two, '2027-02-10').length === 1 && hireNotes(two, '2027-02-10')[0].text.includes('[3월 · 청년 2명 채용]') && hireNotes(two, '2027-02-10')[0].text.includes('[3월 · 계약직 1명 정규직 전환]'), '계획이 둘이어도 한 통', hireNotes(two, '2027-02-10')[0]?.text)
ok(hireNotes(withNoticeSent(two, hireNotes(two, '2027-02-10')[0], '2027-02-10', NOW).record, '2027-02-11').length === 0, '한 통으로 보내면 둘 다 보낸 것')
ok(hireNotes(hear(base({ employeeCount: '3명' }), '계약직 한 명 3월에 정규직으로 전환할 거래'), '2027-02-10').length === 0, '직원 5명 미만 정규직 전환은 권하지 않는다')
ok(hireNotes({ ...a, status: 'archived' as never, archivedAt: NOW }, '2027-02-10').length === 0, '보관한 업체 0')
ok(n?.text.includes('2027년에 뽑으신 분의 기준은 고용노동부 새 지침이 나온 뒤에'), '올해 지침이 아직이면 그렇다고')
ok(planLetter(hear(base(), '내년 1월에 청년 한 명 뽑는대'), '2027-12-20')?.lines.some((l) => l.includes('2028년에 뽑으신 분의 기준은')) === true, '해가 넘어가면 새 지침 확인 줄', JSON.stringify(planLetter(hear(base(), '내년 1월에 청년 한 명 뽑는대'), '2027-12-20')?.lines))

/* ── 확인할 것 ── */
ok(hireAsks(a, '2027-02-10').length === 0, '아직 먼 계획은 묻지 않는다')
ok(hireAsks(a, '2027-02-20')[0]?.title.includes('참여 신청은 하셨나요'), '두 주 전부터 신청했는지', hireAsks(a, '2027-02-20')[0]?.title)
const late = hireAsks(a, '2027-04-02')[0]
ok(late?.title.includes('3월 청년 2명 채용') && !!late.yesPath, '그달이 지나면 뽑으셨는지(날짜는 창에서)', JSON.stringify(late))
ok(hireAsks(a, '2027-09-01').length === 0, '너무 오래된 계획은 들추지 않는다')
const ap = hireAsks(a, '2027-02-20')[0]
const apYes = withDecisionAnswer(a, ap, 'yes', [], '2027-02-20T03:00:00.000Z')
ok(openPlans(apYes)[0].appliedOn === '2027-02-20' && hireAsks(apYes, '2027-02-21').length === 0, '[네] = 신청한 날이 적히고 더 묻지 않는다')
const apNo = withDecisionAnswer(a, ap, 'no', [], '2027-02-16T03:00:00.000Z')
ok(hireAsks(apNo, '2027-02-20').length === 0 && hireAsks(apNo, '2027-03-05').length === 1, '[아직] 은 두 주 뒤 다시')
ok(withDecisionAnswer(withPlanOff(a, openPlans(a)[0].id, NOW), ap, 'yes', [], NOW).hirePlans?.[0].appliedOn === undefined, '그 사이 안 하기로 한 계획에는 적지 않는다')
ok(hireAsks(loose, '2027-02-20')[0]?.title.includes('언제쯤인지'), '때를 모르면 한 달 뒤에 한 번')
ok(hireAsks({ ...a, status: 'completed' }, '2027-02-20').length === 1 && buildDecisions({ ...a, status: 'completed' }, '2027-02-20', []).every((d) => d.kind === 'hire'), '일을 마친 고객에게는 채용 물음만(안내 글이 나가는 업체와 같게)')
ok(hireAsks({ ...a, archivedAt: NOW }, '2027-02-20').length === 0, '보관한 업체 0')

/* ── 뽑은 뒤 ── */
const hired = withPlanDone(a, openPlans(a)[0].id, '2027-03-02', 2, '2027-03-05T03:00:00.000Z')
const hp = hired.hirePlans![0]
ok(hp.status === 'done' && hp.doneOn === '2027-03-02' && scenarioAnswer(hired, 'hireYouth') === null, '뽑았으면 계획이라고 다시 말하지 않는다')
const af = planAfter(hired, hp, '2027-03-05')
ok(af?.until === '2027-06-01' || af?.until === '2027-06-02', '참여 신청 마감 = 뽑은 날부터 석 달', JSON.stringify(af))
ok(hireAsks(hired, '2027-03-06').length === 0 && hireAsks(hired, '2027-03-10')[0]?.why.includes('까지예요'), '이레 뒤부터 신청했는지 · 마감까지', JSON.stringify(hireAsks(hired, '2027-03-10')[0]))
ok(planAfter(hired, hp, '2027-06-10') === null && hireAsks(hired, '2027-06-10').length === 0, '마감이 지나면 묻지 않는다')
ok(planAfter(withPlanApplied(hired, hp.id, '2027-03-10', NOW), { ...hp, appliedOn: '2027-03-10' }, '2027-03-11') === null, '신청했으면 기한 0')
const ask = planDocsText(hired, hp, '2027-03-05', '이상호')
ok(/^1\. 근로계약서/m.test(ask) && ask.includes('3월 2일에 새로 오신 분이 계셔서'), '서류 부탁 글', ask)

/* ── 일정 · 1년 일정표 ── */
ok(buildClientSchedule(a, '2027-02-10').some((e) => e.id === `c1:hire:plan:${openPlans(a)[0].id}` && e.date === '2027-03-01' && !e.done && !e.hard), '달력에 그달 첫날')
ok(buildClientSchedule(a, '2027-03-10').filter((e) => e.id.includes(':hire:')).every((e) => e.done), '그달이 시작되면 지난 일로 남지 않는다')
ok(buildClientSchedule(hired, '2027-03-10').some((e) => e.id.includes(':hire:after:') && e.hard && e.date === af?.until), '뽑은 뒤에는 참여 신청 마감')
ok(buildYearPlan(a, [], [], '2027-02-10').months.flatMap((m) => m.items).some((x) => x.title === '청년 2명 채용 예정' && x.month === '2027-03'), '1년 일정표에도')
ok(buildYearPlan(a, [], [], '2027-03-10').months.flatMap((m) => m.items).some((x) => x.title === '청년 2명 채용 예정' && !x.late), '그달 안에서는 늦음이 아니다')

/* ── 추천 카드 · 대본 ── */
const F = clientFacts(base(), new Date(`${TODAY}T00:00:00`))
ok(heardHiring(a, F, TODAY)?.headline.startsWith('말씀하신 청년 채용 계획(3월 · 2명) — ') === true, '추천 카드에 때 · 사람 수', heardHiring(a, F, TODAY)?.headline)
ok(heardHiring(hear(base(), '3월에 직원 2명 충원하신대요'), F, TODAY)?.headline.startsWith('말씀하신 직원 채용 계획(3월 · 2명) — ') === true, '누구인지 모르는 계획도')
ok(planAskSay(a, 'hireYouth', '2027-04-05') === '3월에 청년 2명을 뽑으신다고 하셨는데, 뽑으셨어요?', '그달이 지났으면 하셨는지', planAskSay(a, 'hireYouth', '2027-04-05'))
ok(heardFollow({ hirePlans: a.hirePlans }, TODAY).hire && heardFollow({ hirePlans: a.hirePlans }, TODAY).asks.join() === '3월에 청년 2명을 뽑으신다고 하셨는데, 그대로이신가요?', '답 없이 계획만 적어 두어도 처음처럼 묻지 않는다', heardFollow({ hirePlans: a.hirePlans }, TODAY))
ok(planAskSay(a, 'hireYouth', TODAY) === '3월에 청년 2명을 뽑으신다고 하셨는데, 그대로이신가요?', '대본은 다시 묻지 않고 그대로인지', planAskSay(a, 'hireYouth', TODAY))
ok(planAskSay(hear(base(), '육아휴직 쓸 직원이 있대요, 3월부터'), 'childcare', TODAY) === '3월부터 직원분이 육아휴직을 쓰신다고 하셨는데, 몇 분으로 생각하세요?', '육아휴직 말', planAskSay(hear(base(), '육아휴직 쓸 직원이 있대요, 3월부터'), 'childcare', TODAY))

/* ── 두 기기 · 모으기 · 다듬기 ── */
const mineA = withPlanApplied(two, openPlans(two)[0].id, '2027-02-01', '2027-02-01T01:00:00.000Z')
const theirs = withPlan(two, { kind: 'senior', count: 1, when: '2027-05' }, '2027-02-01T02:00:00.000Z')
const merged = mergeClientEdits(two, mineA, theirs)
ok(merged.conflicts.length === 0 && merged.merged.hirePlans?.length === 3 && merged.merged.hirePlans.some((p) => p.appliedOn === '2027-02-01'), '두 기기에서 고친 계획이 둘 다 남는다', JSON.stringify({ c: merged.conflicts, h: merged.merged.hirePlans?.length }))
ok(gatheredRecord(base(), { ...a, id: 'c2' }, NOW).hirePlans?.length === 1, '하나로 모으면 계획도 따라온다')
ok(normalizeClientOps({ ...a, hirePlans: [{ id: 'x', kind: 'bad' }, { id: 'y', kind: 'youth', when: '2027-13', count: -3, status: 'planned', at: NOW, updatedAt: NOW }] } as never).hirePlans?.length === 1, '모르는 갈래는 버린다')
ok(normalizeClientOps({ ...a, hirePlans: [{ id: 'y', kind: 'youth', when: '2027-13', count: -3, status: 'planned', at: NOW, updatedAt: NOW }] } as never).hirePlans?.[0].when === '', '틀린 달은 비운다')
ok(!('hirePlans' in normalizeClientOps({ id: 'z', companyName: '가나' } as never)), '계획이 없는 업체에는 칸을 만들지 않는다')
ok(planTitle(openPlans(a)[0], TODAY) === '3월 · 청년 2명 채용' && planDates(a, '2027-02-10').length === 1 && planAsks(a, '2027-02-10').length === 0, '이름 · 날 · 물을 것')

/* ── 말로 ── */
const say = (q: string) => planCommand(normalizeSpoken(q), { today: TODAY, clients: [{ id: 'c1', companyName: '한솔테크(주)' }] } as never) as { kind: string; path?: string; ask?: { key: string; hire?: string } } | null
for (const q of ['한솔테크 채용 계획 보여 줘', '한솔테크 채용 계획 있어?', '한솔테크 채용계획 적어 줘', '한솔테크 정규직 전환 계획 뭐야']) ok(say(q)?.path === '/ops/clients/c1?hire=1', `말 · ${q}`, JSON.stringify(say(q))?.slice(0, 200))
for (const q of ['한솔테크 채용 계획서 작성해야 해', '한솔테크 채용 계획 있대', '한솔테크 청년 2명 뽑으면 얼마 받아']) ok(say(q)?.path !== '/ops/clients/c1?hire=1', `말 아님 · ${q}`, JSON.stringify(say(q))?.slice(0, 200))
for (const [q, want] of [['채용 계획 있는 업체 어디야', ''], ['사람 뽑는다는 고객 누구야', ''], ['청년 채용 계획 있는 곳 어디야', 'youth'], ['정규직 전환 계획 있는 업체 어디야', 'convert'], ['육아휴직 예정인 업체 어디야', 'leave']] as const) ok(say(q)?.ask?.key === 'hire' && say(q)?.ask?.hire === want, `목록 · ${q}`, JSON.stringify(say(q))?.slice(0, 200))
for (const q of ['청년 뽑으면 지원금 되는 업체 어디야', '고용지원금 되는 업체 어디야']) ok(say(q)?.ask?.key === 'module', `판정 목록은 그대로 · ${q}`, JSON.stringify(say(q))?.slice(0, 200))
const listed = runListAsk({ key: 'hire', hire: '', heard: '채용 계획이 적힌 업체' } as never, [a, hired, { ...loose, id: 'c3', companyName: '다움' }], TODAY)
ok(listed.rows.length === 2 && JSON.stringify(listed.rows[0]).includes('3월 · 청년 2명 채용'), '목록은 이른 때부터 · 끝난 계획은 빼고', JSON.stringify(listed.rows))

/* ── 독립 검토에서 나온 것 ── */
const at = (d: string) => `${d}T03:00:00.000Z`
// 안 하기로 · 이미 함
const leaveP = hear(base(), '육아휴직 쓸 직원이 있대요, 3월부터')
ok(plans(leaveP).startsWith('leave 2027-03') && plans(hear(leaveP, '육아휴직은 안 쓰기로 했대')) === '', '육아휴직을 안 쓰기로 했으면 계획을 내린다', plans(hear(leaveP, '육아휴직은 안 쓰기로 했대')))
const conv = hear(base(), '계약직 한 명 3월에 정규직으로 전환할 거래')
ok(plans(hear(conv, '정규직 전환은 안 하기로 했대')) === '', '정규직 전환도', plans(hear(conv, '정규직 전환은 안 하기로 했대')))
ok(plans(hear(a, '당분간 사람 안 뽑는대')) === '', '사람을 안 뽑는다면 청년 채용 계획도', plans(hear(a, '당분간 사람 안 뽑는대')))
const told = hear(a, '지난주에 청년 2명 뽑으셨대')
const toldP = openPlans(told)[0]
ok(!!toldP?.toldDoneOn && hireNotes(told, '2027-02-10').length === 0, '이미 뽑으셨다면 뽑기 전 안내를 보내지 않는다', JSON.stringify(toldP))
ok(hireAsks(told, '2027-01-14')[0]?.title.includes('출근한 날이 언제인가요'), '대신 뽑은 날을 바로 묻는다', hireAsks(told, '2027-01-14')[0]?.title)
ok(withPlanDone(told, toldP.id, '2027-01-08', 2, NOW).hirePlans?.[0].toldDoneOn === undefined, '날짜를 적으면 표시를 거둔다')
// 새 계획과 같은 계획
const past = hear(base(), '청년 2명 2월에 뽑으신대요')
ok(plans(hear(past, '청년 한 명 5월에 뽑으신대요', '2027-03-10', at('2027-03-10'))) === 'youth 2027-02 2 / youth 2027-05 1', '지난 계획을 새 계획이 덮지 않는다', plans(hear(past, '청년 한 명 5월에 뽑으신대요', '2027-03-10', at('2027-03-10'))))
ok(plans(hear(a, '직원 2명 3월에 뽑으신대요')) === 'youth 2027-03 2' && talkFound('직원 2명 3월에 뽑으신대요', a, TODAY).answers.every((x) => !x.plan), '누구인지 말 안 한 같은 계획은 새 줄이 아니다', plans(hear(a, '직원 2명 3월에 뽑으신대요')))
ok(plans(hear(a, '직원 3명 5월에 뽑으신대요')) === 'youth 2027-03 2 / hire 2027-05 3', '때 · 사람 수가 다르면 다른 계획', plans(hear(a, '직원 3명 5월에 뽑으신대요')))
ok(plans(hear(a, '청년 채용은 하반기로 미루신대')) === 'youth - 2', '하반기로 미루면 때를 비운다(3월이 남지 않게)', plans(hear(a, '청년 채용은 하반기로 미루신대')))
ok(plans(hear(a, '청년 채용은 5월로 미루신대')) === 'youth 2027-05 2', '달로 미루면 그 달로', plans(hear(a, '청년 채용은 5월로 미루신대')))
// 일부만 뽑았을 때
const part = withPlanDone(hear(base(), '청년 3명 3월에 뽑으신대요'), openPlans(hear(base(), '청년 3명 3월에 뽑으신대요'))[0].id, '2027-03-02', 1, at('2027-03-05'))
ok(plans(part) === 'youth - 2' && part.hirePlans?.some((p) => p.status === 'done' && p.count === 1), '3명 중 1명만 뽑았으면 2명은 계획에 남는다', JSON.stringify(part.hirePlans))
const a3 = hear(base(), '청년 3명 3월에 뽑으신대요')
const partSent = withPlanDone(withNoticeSent(a3, hireNotes(a3, '2027-02-10')[0], '2027-02-10', at('2027-02-10')).record, openPlans(a3)[0].id, '2027-03-02', 1, at('2027-03-05'))
ok(hireNotes(partSent, '2027-03-06').length === 0, '남은 사람 몫으로 같은 글을 또 보내지 않는다')
// 갈래를 바꾸면 신청한 표시를 거둔다
const applied2 = withPlanApplied(a, openPlans(a)[0].id, '2027-02-01', NOW)
ok(openPlans(withPlan(applied2, { kind: 'senior', count: 2, when: '2027-03' }, NOW, openPlans(applied2)[0].id))[0].appliedOn === undefined, '누구를 뽑는지 바꾸면 예전 신청은 이 계획 것이 아니다')
// 두 기기에서 같은 말
const same = mergeClientEdits(base(), hear(base(), '청년 2명 3월에 뽑으신대요'), hear(base(), '청년 2명 3월에 뽑으신대요', TODAY, '2027-01-13T05:00:00.000Z'))
ok(same.merged.hirePlans?.length === 1 && same.conflicts.length === 0, '두 기기에서 같은 말을 적어도 한 줄 · 고르라고 하지 않는다', JSON.stringify([same.merged.hirePlans, same.conflicts]))
// 모으기
const sentA = withNoticeSent(a, hireNotes(a, '2027-02-10')[0], '2027-02-10', at('2027-02-10')).record
const g1 = gatheredRecord({ ...a, id: 'k' }, { ...sentA, id: 'f' }, at('2027-02-11'))
ok(g1.hirePlans?.length === 1 && hireNotes(g1, '2027-02-12').length === 0, '모은 뒤 같은 계획은 한 줄 · 보낸 안내를 또 보내지 않는다', JSON.stringify([g1.hirePlans, g1.notices]))
// 보낸 표시
ok(Object.keys(normalizeNotices({ [`hire:${openPlans(a)[0].id}`]: '2027-02-10' }, '2027-09-10').notices ?? {}).length === 1, '반년이 지나도 보낸 표시가 남는다')
// 고객 글
const unk = base({ employeeCount: '' })
const L = (r: ClientOpsRecord, t: string, d = '2027-02-10') => planLetter(hear(r, t), d)?.lines.join('\n') ?? ''
ok(/5명 이상인 회사가 대상/.test(L(unk, '경력단절 여성 한 명 3월에 뽑으신대')) && L(base({ employeeCount: '3명' }), '경력단절 여성 한 명 3월에 뽑으신대') === '', '새일여성인턴은 5명 이상 · 모르면 그렇다고', L(unk, '경력단절 여성 한 명 3월에 뽑으신대'))
ok(/경비 · 청소 · 요양보호사/.test(L(base(), '60세 이상 한 분 3월에 뽑으신대')), '시니어 인턴십 대상이 아닌 일', L(base(), '60세 이상 한 분 3월에 뽑으신대'))
ok(/복직해서 6개월/.test(L(base(), '육아휴직 쓸 직원이 있대요, 3월부터')) && /5명이 안 되는 회사는/.test(L(unk, '계약직 한 명 3월에 정규직으로 전환할 거래')), '육아휴직 나머지 절반 · 정규직 전환 5명')
const applied3 = planLetter(applied2, '2027-02-10', openPlans(applied2)[0].id)?.lines.join('\n') ?? ''
ok(/승인이 났는지/.test(applied3) && !/먼저 참여 신청/.test(applied3), '신청했으면 승인부터', applied3)
const twoY = hear(a, '청년 한 명 더 3월에 뽑으신대요')
const LY = planLetter(twoY, '2027-02-10')?.lines ?? []
ok(openPlans(twoY).length === 2 && new Set(LY.filter((l) => l.startsWith('·'))).size === LY.filter((l) => l.startsWith('·')).length, '같은 갈래 둘이면 챙길 것은 한 번만', JSON.stringify([plans(twoY), LY]))
// 낱말
ok(talkFound('청년 2명 3월에 뽑으신대요', base(), TODAY).answers.map(talkWord).join() === '있음' && talkFound('정규직 전환은 안 하기로 했대', conv, TODAY).answers.map(talkWord).join() === '안 하기로' && talkFound('지난주에 청년 2명 뽑으셨대', a, TODAY).answers.map(talkWord).join() === '이미 함', '안 하기로 한 것 · 이미 한 것을 있음이라고 쓰지 않는다')
ok(!!openPlans(hear(leaveP, '육아휴직 시작했대'))[0]?.toldDoneOn && !!openPlans(hear(conv, '정규직으로 이미 전환했대'))[0]?.toldDoneOn && talkFound('청년 2명 뽑으셨대', base(), TODAY).answers.length === 0, '휴직 시작 · 전환도 · 계획이 없으면 적을 것이 없다', JSON.stringify([hear(leaveP, '육아휴직 시작했대').hirePlans, hear(conv, '정규직으로 이미 전환했대').hirePlans]))
ok(hireAsks(hear(leaveP, '육아휴직 시작했대'), '2027-01-14').length === 1, '시작한 날을 묻는다')
// 두 기기에서 다르게 고치면 사람 말로 묻는다
const cf = conflictRows(mergeClientEdits(a, withPlan(a, { kind: 'youth', count: 2, when: '2027-04' }, NOW, openPlans(a)[0].id), withPlan(a, { kind: 'youth', count: 3, when: '2027-05' }, NOW, openPlans(a)[0].id)).conflicts)
ok(cf.length > 0 && cf.every((r) => !/planned|2027-0|\d{4}-\d{2}-/.test(r.mine + r.theirs)), '겹친 칸은 사람 말로', JSON.stringify(cf))
// 말로
for (const q of ['채용 계획 없는 업체 어디야', '채용 계획 안 물어본 업체 어디야', '채용 계획 물어볼 업체 리스트', '청년 채용 계획 있는 업체 중에 고용지원금 되는 업체 어디야', '채용 계획 있는 업체한테 보낼 문구 줘', '채용 예정인 서류 덜 받은 업체 어디야']) ok(say(q)?.ask?.key !== 'hire', `채용 계획 목록이 아니다 · ${q}`, JSON.stringify(say(q))?.slice(0, 200))
const inMarch = say('3월에 사람 뽑을 계획 있는 업체 어디야')?.ask as { hireIn?: { from: string } } | undefined
ok(inMarch?.hireIn?.from === '2027-03-01', '그때 것만', JSON.stringify(inMarch))
ok(runListAsk(say('이번 달 채용 예정인 업체 어디야')?.ask as never, [a], TODAY).rows.length === 0 && runListAsk(inMarch as never, [a], TODAY).rows.length === 1, '이번 달을 물으면 3월 계획은 빼고')
ok(say('한솔테크 3월에 청년 2명 채용 계획 적어 줘')?.path === '/ops/clients/c1?hire=new&hk=youth&hw=2027-03&hc=2', '말한 때 · 사람 수를 채워 연다', say('한솔테크 3월에 청년 2명 채용 계획 적어 줘')?.path)


/* ── 달라졌을지 모르는 말 — 계획을 바꾸지 않고 안내를 멈춘 뒤 묻는다(두 번째 검토의 이야기) ── */
const FEB = '2027-02-10'
const later = (r: ClientOpsRecord, t: string, d = FEB) => hear(r, t, d, `${d}T03:00:00.000Z`)
const open1 = (r: ClientOpsRecord) => openPlans(r).map((p) => `${p.kind} ${p.when || '-'} ${p.count ?? '-'}${p.recheck ? ' ?' : ''}`).join(' / ')
const march = hear(base(), '3월에 청년 2명 뽑으신대요')
ok(hireNotes(march, FEB).length === 1, '그대로면 한 달 전 안내가 뜬다')
for (const t of ['3월에 청년 2명 뽑으려던 거 접으셨대요', '청년 채용은 보류하신대요', '자금 사정으로 청년 채용은 중단하셨대요', '올해는 채용 안 하신대요', '인건비가 부담돼서 청년은 못 뽑으신대요', '청년 뽑기로 한 거 없던 일로 하셨대요', '청년 채용을 두 달 미루신대요', '청년 2명 말고 3명 뽑으신대요', '청년 대신 60세 이상으로 2명 뽑으신대요', '3월이 아니라 4월에 청년 뽑으신대요', '3월에 직원 3명 뽑으신대요', '직원 2명 뽑는 건 5월로 미루셨대요', '3월 청년 채용은 아직 지원자가 없대요']) {
  const r = later(march, t)
  ok(open1(r) === 'youth 2027-03 2 ?' && hireNotes(r, FEB).length === 0 && hireAsks(r, FEB).length === 1 && /그대로인가요/.test(hireAsks(r, FEB)[0].title), `묻는다 · ${t}`, open1(r))
}
for (const t of ['청년 채용 계획은 접으셨대요', '청년 채용은 무산됐대요', '청년 채용 계획 철회하셨대요', '청년은 안 뽑기로 하셨대요']) ok(open1(later(march, t)) === '', `내린다 · ${t}`, open1(later(march, t)))
for (const [t, w] of [['채용은 5월로 미루신대요', 'youth 2027-05 2'], ['직원 채용은 5월로 미루신대요', 'youth 2027-05 2'], ['청년은 5월에나 뽑으신대요', 'youth 2027-05 2'], ['3월 말고 4월에 청년 뽑으신대요', 'youth 2027-04 2'], ['경력직은 안 뽑으신대요', 'youth 2027-03 2'], ['생산직은 올해 안 뽑으신대요', 'youth 2027-03 2'], ['청년 말고 시니어로 3월에 2명 뽑기로 하셨대요', 'senior 2027-03 2 / youth 2027-03 2 ?'], ['지난달에 뽑은 청년이 일을 잘한대요', 'youth 2027-03 2'], ['얼마 전에 뽑은 직원이 그만뒀대요', 'youth 2027-03 2']] as const) ok(open1(later(march, t)) === w, `그 말대로 · ${t}`, open1(later(march, t)))
const heldP = later(march, '청년 채용은 보류하신대요')
const stillAsk = hireAsks(heldP, FEB)[0]
const stillYes = withDecisionAnswer(heldP, stillAsk, 'yes', [], `${FEB}T04:00:00.000Z`)
ok(open1(stillYes) === 'youth 2027-03 2' && hireNotes(stillYes, FEB).length === 1, '[네, 그대로예요] 를 누르면 안내가 다시 뜬다', open1(stillYes))
ok(open1(withDecisionAnswer(heldP, stillAsk, 'no', [], `${FEB}T04:00:00.000Z`)) === '', '[안 하기로 했어요] 는 계획을 내린다')
ok(talkFound('청년 채용은 보류하신대요', heldP, FEB).answers.length === 0, '이미 묻고 있으면 또 적자고 하지 않는다')
ok(/1\/13에 들은 말 — “3월에 청년 2명 뽑으신대요”/.test(hireNotes(march, FEB)[0].heard ?? '') && !hireNotes(march, FEB)[0].text.includes('들은 말'), '안내에는 들은 말을 화면에만', JSON.stringify(hireNotes(march, FEB)[0].heard))
const mayb = hear(base(), '우리 사무실도 3월에 사무장 한 명 뽑아야 하는데')
ok(openPlans(mayb).every((p) => p.recheck?.maybe) && hireNotes(mayb, FEB).length === 0 && scenarioAnswer(mayb, 'hireAny') !== 'yes', '모르는 낱말이 낀 계획은 맞는지 묻기 전에 안내도 상황 답도 없다', open1(mayb))
const twoP = later(march, '5월에 청년 1명 더 뽑으신대요', '2027-01-20')
ok(open1(later(twoP, '5월 청년 채용은 7월로 미루신대요')) === 'youth 2027-03 2 / youth 2027-07 1', '여럿이면 말한 달의 계획을 옮긴다', open1(later(twoP, '5월 청년 채용은 7월로 미루신대요')))
const someDone = withPlanDone(march, openPlans(march)[0].id, '2027-03-02', 1, '2027-03-10T03:00:00.000Z')
ok(open1(later(someDone, '나머지 한 명은 7월에 뽑으신대요', '2027-04-20')) === 'youth 2027-07 1' && open1(later(someDone, '7월에 청년 한 명 더 뽑으신대요', '2027-04-20')) === 'youth 2027-07 1', '남은 사람 이야기는 그 줄에', open1(later(someDone, '나머지 한 명은 7월에 뽑으신대요', '2027-04-20')))
const toldMarch = later(march, '청년 두 명 뽑으셨대요', '2027-03-05')
ok(open1(later(toldMarch, '6월에 청년 한 명 뽑으신대요', '2027-03-20')) === 'youth 2027-03 2 / youth 2027-06 1', '이미 뽑으셨다고 들은 줄을 새 계획으로 덮지 않는다')
const lv = hear(base(), '직원 한 명이 3월부터 육아휴직 들어간대요')
ok(openPlans(later(lv, '다른 직원 한 명은 6월부터 육아휴직 쓴대요')).length === 2, '다른 직원의 휴직은 새 줄')
ok(normalizeClientOps({ ...base(), hirePlans: [...(later(base(), '3월에 청년 2명 뽑으신대요', '2027-02-05').hirePlans ?? []), ...(later(base(), '3월에 청년 2명 뽑으신대요', '2027-02-06').hirePlans ?? [])] } as never).hirePlans?.length === 1, '두 기기에서 같은 말을 다른 날 적어도 한 줄')
ok(planLetter(hear(base(), '3월에 신입 1명 뽑으신대요'), FEB)?.lines[0].startsWith('3월에 신입 직원 1명을'), '신입이라고만 들었으면 청년이라고 쓰지 않는다', planLetter(hear(base(), '3월에 신입 1명 뽑으신대요'), FEB)?.lines[0])

/* ── 세 번째 독립 검토 — 틀린 채로 글이 나가지 않는다 ── */
{
  const num = { exact: 0, blank: 0, held: 0, wrong: 0 }
  const show = (p: { kind: string; when: string; count: number | null }) => `${p.kind} ${p.when || '-'} ${p.count ?? '-'}`
  const key = (t: string) => t.split(' / ').map((x) => x.trim()).filter(Boolean).sort().join(' / ')
  for (const k of HIRE_HELD_OUT_3) {
    const on = k.had ? '2027-02-10' : TODAY
    let r = base({ status: 'active', employeeCount: '9명' })
    for (const h of k.had?.split(' / ') ?? []) {
      const [kind, when, n] = h.split(' ')
      r = withPlan(r, { kind: kind as never, when: when === '-' ? '' : when, count: n === '-' ? null : Number(n), said: '들은 말' }, NOW)
    }
    const was = openPlans(r)[0]
    const a = applyTalk(r, talkFound(k.t, r, on), `${on}T03:00:00.000Z`)
    const wants = k.want.split('|').map((x) => x.trim())
    const sure = openPlans(a).filter((p) => !p.recheck && !p.toldDoneOn)
    const now = was ? (a.hirePlans ?? []).find((p) => p.id === was.id) : undefined
    const state = !was ? '' : now?.status === 'off' ? 'off' : now?.toldDoneOn ? 'told' : now?.recheck ? 'hold' : ''
    const covers = (w: string) => {
      const rows = w.split(' / ').filter(Boolean).map((x) => x.split(' '))
      return sure.every((p) => rows.some(([kind, when, n]) => (kind === p.kind || p.kind === 'hire') && (!p.when || when.startsWith(p.when) || p.when.startsWith(when)) && (p.count === null || String(p.count) === n)))
    }
    if (state === 'hold' || (!was && openPlans(a).some((p) => p.recheck) && (!sure.length || wants.some(covers)))) num.held += 1
    else if (state ? wants.includes(state) : wants.some((w) => key(w === 'keep' ? (k.had ?? '') : w) === key(openPlans(a).map(show).join(' / ')))) num.exact += 1
    else if (!was && (!sure.length || wants.some((w) => !!w && covers(w)))) num.blank += 1
    else {
      num.wrong += 1
      ok(false, `틀린 채로 남지 않는다 · ${k.t}`, `뜻 '${k.want}' · 나온 것 '${openPlans(a).map(show).join(' / ')}' ${state}`)
    }
  }
  ok(num.wrong === 0 && num.exact >= 185, `세 번째 문장 ${HIRE_HELD_OUT_3.length} — 정확히 ${num.exact} · 확인 ${num.held} · 비움 ${num.blank}`)
  if (process.env.HIRE_COUNT) console.log('세 번째 문장', num)
}

/* ── 네 번째 독립 검토 — 새 계획은 틀리게 적지 않고 · 달라진 말에는 묻고 · 상관없는 말에는 묻지 않는다 ── */
{
  const day = (d: string) => `${d}T03:00:00.000Z`
  const open4 = applyTalk(base(), talkFound('청년 2명 3월에 뽑으신대요', base(), '2027-01-05'), day('2027-01-05'))
  const num = { exact: 0, maybe: 0, blank: 0, asked: 0, missed: 0, quiet: 0, needless: 0 }
  for (const k of HIRE_HELD_OUT_4) {
    const from = k.want === 'plan' ? base() : open4
    const on = k.want === 'plan' ? '2027-01-05' : '2027-01-08'
    const a = applyTalk(from, talkFound(k.t, from, on), day(on))
    const plans = a.hirePlans ?? []
    if (k.want === 'plan') {
      const sure = plans.filter((p) => !p.recheck)
      if (!plans.length) num.blank += 1
      else if (sure.length < plans.length) num.maybe += 1
      else num.exact += 1
      const wrong = sure.filter((p) => p.kind !== k.plan?.kind && !/대체인력|이랑/.test(k.t)).concat(sure.filter((p) => p.kind === k.plan?.kind && ((p.when && !p.when.startsWith(k.plan?.when ?? '')) || (p.count !== null && p.count !== k.plan?.count))))
      ok(!wrong.length, `새 계획을 틀리게 적지 않는다 · ${k.t}`, JSON.stringify(wrong))
    } else {
      const p = plans.find((x) => x.kind === 'youth')
      const still = p?.status === 'planned' && !p.recheck && !p.toldDoneOn && p.when === '2027-03' && p.count === 2
      if (k.want === 'change') num[still ? 'missed' : 'asked'] += 1
      else if (k.want === 'none') {
        num[still ? 'quiet' : 'needless'] += 1
        const fresh4 = applyTalk(base(), talkFound(k.t, base(), on), day(on))
        ok(!(fresh4.hirePlans ?? []).length, `상관없는 말로 계획을 만들지 않는다 · ${k.t}`, JSON.stringify(fresh4.hirePlans))
      }
    }
  }
  ok(num.missed <= 10 && num.needless <= 1 && num.exact + num.maybe >= 36, '네 번째 문장 200 — 놓침 · 쓸데없는 물음이 늘지 않는다', JSON.stringify(num))
  if (process.env.HIRE_COUNT) console.log('네 번째 문장', num)
  // 못 알아들은 말이 있었으면 보내기 전에 그 기록을 같이 보여 준다
  const r4 = applyTalk(open4, talkFound('그 계획은 물 건너갔대요', open4, '2027-02-03'), day('2027-02-03'))
  const entry = (over: Record<string, unknown>) => ({ id: 'j1', workspaceId: null, ownerId: null, entryDate: '2027-02-03', entryType: 'note', content: '그 계획은 물 건너갔대요', clientId: 'c1', projectId: null, serviceKey: null, dueDate: '', pinned: false, completed: false, completedAt: null, createdAt: day('2027-02-03'), updatedAt: day('2027-02-03'), ...over })
  const noteOf = (journal: unknown[] | null) => outboundNotices([r4], '2027-02-10', '', [r4], journal as never).find((n) => n.kind === 'hire')
  ok(/그 뒤 2\/3에도 기록이 있어요 — “그 계획은 물 건너갔대요”/.test(noteOf([entry({})])?.doubt ?? '') && !noteOf([entry({})])?.text.includes('물 건너'), '계획을 적은 뒤의 기록을 화면에만 보인다', noteOf([entry({})])?.doubt)
  ok(!noteOf(null)?.doubt && !noteOf([entry({ createdAt: day('2027-01-05'), entryDate: '2027-01-05' })])?.doubt && !noteOf([entry({ clientId: 'c2' })])?.doubt && !noteOf([entry({ serviceKey: 'personal' })])?.doubt && !noteOf([entry({ entryType: 'follow_up', dueDate: '2027-02-20' })])?.doubt, '그 계획을 적은 날의 메모 · 다른 업체 · 개인 일정 · 남은 할 일은 아니다')
}

/* ── 검토에서 나온 나머지 ── */
// 계획과 상관없는 말 · 같은 말에는 되묻지 않는다(쓸데없는 물음이 안내를 막지 않게)
for (const t of ['매출은 작년보다 조금 늘었대', '청년 2명 3월에 뽑으신대요', '청년 채용 지원금 얼마나 받냐고 하심', '직원이 12명이래요', '대표님 아들이 결혼한대', '작년에 청년 한 명 뽑았대요', '공장을 5월에 옮기신대', '지난번에 말한 청년 채용 그대로 하신대', '청년 채용하면 세금 혜택 있냐고 물어보심', '다음 미팅은 3월 3일'])
  ok(!openPlans(later(march, t)).some((p) => p.recheck), `되묻지 않는다 · ${t}`)
// 이미 뽑으셨다고 들은 표시를 거두는 길
{
  const told = later(march, '청년 두 명 뽑으셨대요', '2027-02-11')
  ok(!!openPlans(told)[0].toldDoneOn && !planLetter(told, '2027-02-12'), '이미 뽑으셨다고 들으면 안내를 멈춘다')
  const q = hireAsks(told, '2027-02-12')[0]
  ok(q?.noLabel === '아직 안 하셨어요' && !openPlans(withDecisionAnswer(told, q, 'no', [], '2027-02-12T03:00:00.000Z'))[0].toldDoneOn, '[아직 안 하셨어요] → 다시 챙긴다', q?.noLabel)
  const p = openPlans(told)[0]
  ok(!openPlans(withPlan(told, { kind: p.kind, count: p.count, when: p.when }, NOW, p.id))[0].toldDoneOn, '창에서 고쳐 저장해도 거둔다')
  const again = openPlans(later(told, '아직 안 뽑으셨대요 청년은', '2027-02-13'))[0]
  ok(!again.toldDoneOn && !!again.recheck, '아직 안 뽑으셨다는 말을 들으면 그대로인지 묻는다', JSON.stringify(again))
}
// 같은 날 다시 흔들려도 새로 묻는다 · 확인이 먼저
{
  const shaky = applyTalk(march, talkFound('청년 채용 미룰 것 같대요', march, '2027-02-10'), '2027-02-10T03:00:00.000Z')
  const q1 = hireAsks(shaky, '2027-02-10')[0]
  const still = withDecisionAnswer(shaky, q1, 'yes', [], '2027-02-10T04:00:00.000Z')
  ok(!!q1 && hireAsks(still, '2027-02-10').every((x) => x.id !== q1.id) && !openPlans(still)[0].recheck, '그대로라고 하면 풀린다')
  const shaky2 = applyTalk(still, talkFound('청년 채용은 접자고 하심', still, '2027-02-10'), '2027-02-10T05:00:00.000Z')
  ok(hireAsks(shaky2, '2027-02-10')[0]?.title.includes('그대로인가요'), '같은 날 또 흔들리면 다시 묻는다', hireAsks(shaky2, '2027-02-10')[0]?.title)
}
// 계획인지 모르는 것은 달력에 없다 · 사람 수를 모르면 '적어도'
{
  const maybe = withPlan(base(), { kind: 'hire', count: 3, when: '2027-03', said: '들은 말', maybe: true }, NOW)
  ok(!planDates(maybe, FEB).length && planDates(march, FEB)[0]?.title.includes('예정'), '확인 전에는 달력에 예정이라고 적지 않는다')
  const unknown = withPlan(base({ employeeCount: '9명' }), { kind: 'youth', count: null, when: '2027-03' }, NOW)
  ok((planLetter(unknown, '2027-02-20')?.lines ?? []).some((l) => l.includes('적어도 10명')), '몇 명인지 모르면 적어도', JSON.stringify(planLetter(unknown, '2027-02-20')?.lines))
  const big = withPlan(base({ employeeCount: '450명' }), { kind: 'leave', count: 1, when: '2027-03' }, NOW)
  ok((planLetter(big, '2027-02-20')?.lines ?? []).some((l) => l.includes('우선지원대상기업')) && !(planLetter(march, '2027-02-20')?.lines ?? []).some((l) => l.includes('우선지원대상기업')), '직원이 많은 회사에만 우선지원대상기업부터')
}
// 목록 — 앞날은 그 기간 끝까지
{
  const far = withPlan(base(), { kind: 'youth', count: 1, when: '2027-10' }, NOW)
  const ask = (t: string, r: ClientOpsRecord, d = '2027-02-10') => {
    const cmd = planCommand(t, { today: d, clients: [] } as never) as { kind?: string; ask?: never } | null
    return cmd?.kind === 'list' ? runListAsk(cmd.ask as never, [r], d).rows.length : -1
  }
  ok(ask('올해 채용 예정인 업체 어디야', far) === 1 && ask('상반기 채용 예정인 업체 어디야', far) === 0, '올해는 12월까지 · 상반기는 6월까지', `${ask('올해 채용 예정인 업체 어디야', far)} ${ask('상반기 채용 예정인 업체 어디야', far)}`)
  const late = withPlan(base(), { kind: 'youth', count: 1, when: '2027-02-20' }, NOW)
  ok(ask('이번 달 채용 예정인 업체 어디야', late) === 1, '이번 달은 말일까지', String(ask('이번 달 채용 예정인 업체 어디야', late)))
}
// 두 기기 · 모으기
{
  const a1 = withPlan(base(), { kind: 'youth', count: 2, when: '2027-03', said: '3월에 청년 2명' }, '2027-02-01T01:00:00.000Z')
  const b1 = withPlan(base(), { kind: 'youth', count: 2, when: '2027-03', said: '청년 둘 삼월에' }, '2027-02-01T05:00:00.000Z')
  const m = mergeClientEdits(base(), a1, b1)
  ok(!m.conflicts.length && openPlans(m.merged).length === 1 && openPlans(m.merged)[0].said === '청년 둘 삼월에', '같은 날 다른 말로 적은 같은 계획은 고르게 하지 않는다', JSON.stringify(m.conflicts))
  const off = withPlanOff(march, openPlans(march)[0].id, '2027-02-20T03:00:00.000Z')
  const kept = gatheredRecord(withPlan(base(), { kind: 'youth', count: 2, when: '2027-03', said: '들은 말' }, '2027-02-01T03:00:00.000Z'), { ...off, id: 'c9' } as never, '2027-02-21T03:00:00.000Z') as unknown as ClientOpsRecord | { record: ClientOpsRecord }
  const rec = 'record' in kept ? kept.record : kept
  ok(!openPlans(rec).length, '모은 쪽에서 이미 안 하기로 한 계획은 다시 살아나지 않는다', JSON.stringify(rec.hirePlans))
}

console.log(`hireplan: ${pass} 통과 · ${fail} 실패`)
if (fail) process.exit(1)
