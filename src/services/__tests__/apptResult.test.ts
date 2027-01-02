/**
 * D-1007 약속 결과 남기기 — 규칙(때 · 단계 · 읽은 말 · 기록) · 저장 한 길(두 번 눌러도 한 번 · 바뀌면 저장 안 함 · 실패하면 일기 거둠 · 되돌리기) · 말로 하는 길.
 */
import { apptDue, apptPath, tidyTime } from '../apptDue'
import { apptHeard, apptOf, apptOutcomeLabel, apptOutcomes, apptStageOf, heardWords, saveApptResult, undoAppt, withApptResult, type ApptInput } from '../apptResult'
import { closesByMeeting, isMeetingAppt } from '../apptKind'
import { newPromisedDocs, promisedDocs, readPromised } from '../promisedDocs'
import { askedWhen, newDocRequest, normalizeDocRequests, requestProgress, slotsFor } from '../docRequests'
import { pendingDocs } from '../goalProgress'
import { outboundNotices } from '../outbound'
import { wrapResult } from '../command/askCommand'
import { apptInMemo, apptSaid, missedCallTodo, type ApptClient } from '../command/apptCommand'
import { planCommand } from '../command/router'
import { isPlainCall, lastMissId, missesOf, missKindOf, missText, retryDays } from '../missed'
import { lastContact, recontactOf } from '../recontact'
import { recallAsk, recallResult } from '../command/recallCommand'
import { metResult } from '../command/metCommand'
import { withSalesStage } from '../salesPipeline'
import { listClients, normalizeClientOps, onClientSaveNews, saveClient } from '../clientOpsService'
import { listJournal } from '../journalService'
import { salesRisks, salesActionPath, lastSalesTouch } from '../salesSignals'
import { buildDecisions } from '../decisions'
import { STORAGE_KEYS, writeJson } from '../../storage/localStore'
import { callToAsk, dropCall, holdCall, markLeft, noteCall } from '../../lib/callBack'
import { dueByCall } from '../apptDue'
import type { ClientOpsRecord } from '../../types/clientOps'

// 업체 기록만 저장이 막힌 때(저장 공간 가득 참 흉내) — 업무 일기는 그대로 저장된다
let failClient = false
const realStringify = JSON.stringify.bind(JSON)
JSON.stringify = ((v: unknown, ...r: []) => {
  if (failClient && Array.isArray(v) && v[0] && typeof v[0] === 'object' && 'companyName' in v[0]) throw new Error('저장 공간이 없습니다')
  return realStringify(v, ...r)
}) as typeof JSON.stringify

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++
    console.log(`PASS  ${name}`)
  } else {
    failed++
    console.log(`FAIL  ${name}${detail === undefined ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 700)}`)
  }
}

const T = '2026-09-05'
const AT = '2026-09-05T01:00:00.000Z'
const mk = (id: string, name: string, p: Record<string, unknown>) =>
  normalizeClientOps({ id, companyName: name, status: 'active', services: {}, documents: {}, fees: [], updatedAt: AT, createdAt: AT, archivedAt: null, ...p } as never) as ClientOpsRecord
const visit = mk('c1', '우일산업', { status: 'active', nextAction: '중간 점검 방문 · 오후 2시', nextActionDueDate: '2026-09-03', employeeCount: '10' })
const lead = (p: Record<string, unknown> = {}, stage = 'm1sched') =>
  mk('p1', '미래바이오랩', { status: 'waiting', nextAction: '1차 미팅 · 오전 10시', nextActionDueDate: '2026-09-04', sales: { stage, source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: AT }, ...p })
const input = (p: Partial<ApptInput>): ApptInput => ({ outcome: 'done', memo: '', next: null, heard: true, move: false, ...p })

// ------------- 때 -------------
check('AR-01 결과를 물을 때 — 지난 날 · 오늘 시각 지남 · 오늘 시각 없음 · 아직 · 날짜 없음',
  apptDue('2026-09-03', '방문', T, 600) === 'late' && apptDue(T, '미팅 · 오전 9시', T, 550) === 'now' && apptDue(T, '미팅', T, 550) === 'today' &&
  apptDue(T, '미팅 · 오후 2시', T, 550) === null && apptDue('2026-09-06', '미팅', T, 550) === null && apptDue('', '미팅', T, 550) === null)

// ------------- 단계 -------------
{
  const a = apptStageOf(lead(), '1차 미팅 · 오전 10시')
  check('AR-02 1차 미팅 예정 업체의 1차 미팅 → 한 단계 앞으로 · 확실', a?.round === 1 && a.canMove && a.sure, a)
  check('AR-03 계약한 업체의 방문은 단계 없음 · 혼자 하는 일(미팅 준비 · 견적서 보내기)도 없음', apptStageOf(visit, visit.nextAction) === null && apptStageOf(lead(), '미팅 준비') === null && apptStageOf(lead(), '견적서 보내기') === null)
  const v = apptStageOf(lead({}, 'lead'), '방문 · 오후 2시')
  check('AR-04 차수를 모르는 방문은 확실하지 않음(체크 꺼 둠)', v !== null && v.sure === false, v)
  check('AR-05 이미 지난 단계로는 안 옮김', apptStageOf(lead({}, 'closing'), '1차 미팅')?.canMove === false)
  check('AR-06 보류 · 이탈한 업체는 없음', apptStageOf(lead({}, 'hold'), '1차 미팅') === null && apptStageOf(lead({}, 'lost'), '1차 미팅') === null)
}

// ------------- 읽은 말 -------------
{
  const h = apptHeard('직원 32명으로 늘었고 청년 2명 뽑는대요. 9월 17일 오후 2시에 2차 미팅 하기로 했어요', visit, T)
  check('AR-07 들은 말 → 숫자 · 사정 · 다음 약속(날짜)', h.next?.date === '2026-09-17' && h.numbers.length + h.answers.length > 0, h)
  check('AR-08 읽은 낱말 한 줄', heardWords(h).some((w) => /32명/.test(w)), heardWords(h))
  check('AR-09 다녀온 날 이야기는 다음 약속이 아니다', apptHeard('9월 3일에 방문해서 봤어요', visit, T).next === null && apptHeard('오늘 다녀왔어요', visit, T).next === null)
}

// ------------- 기록 -------------
{
  const p = withApptResult(visit, input({ memo: '대표님 만족하심' }), { today: T, at: AT })
  check('AR-10 방문 했어요 → 약속 비움 · 활동 기록 한 줄 · 일기에 들은 말 · 만난 날', p.next.nextAction === '' && p.next.nextActionDueDate === '' && p.journal?.entryDate === '2026-09-03' && /대표님 만족하심/.test(p.journal.content) && p.next.activity[0].text.includes('9/3 중간 점검 방문') , { a: p.next.activity[0], j: p.journal })
  const q = withApptResult(lead(), input({ memo: '가지급금 정리 필요', move: true, next: { text: '2차 미팅 · 오후 2시', date: '2026-09-17' } }), { today: T, at: AT })
  check('AR-11 1차 미팅 했어요 → 미팅 기록 한 줄(만난 날) · 단계 앞으로 · 다음 약속 · 일기에는 들은 말을 두 번 적지 않음',
    q.next.sales?.meetings?.length === 1 && q.next.sales.meetings[0].text === '가지급금 정리 필요' && q.next.sales.meetings[0].at.startsWith('2026-09-04') && q.next.sales.stage !== 'm1sched' && q.next.nextActionDueDate === '2026-09-17' && !!q.journal && !q.journal.content.includes('가지급금'), { s: q.next.sales, j: q.journal })
  check('AR-12 받을 자료를 지어내지 않는다', (q.next.sales?.meetings?.[0].nextDocs ?? []).length === 0)
  const m = withApptResult(visit, input({ outcome: 'moved', memo: '대표님 출장', next: { text: '중간 점검 방문 · 오후 3시', date: '2026-09-10' } }), { today: T, at: AT })
  check('AR-13 날짜 바뀜 → 날짜 · 시각만 · 일기 0 · 단계 그대로', m.next.nextAction === '중간 점검 방문 · 오후 3시' && m.next.nextActionDueDate === '2026-09-10' && m.journal === null && m.next.activity[0].text.includes('대표님 출장'))
  const c = withApptResult(lead(), input({ outcome: 'canceled' }), { today: T, at: AT })
  check('AR-14 취소 → 약속 비움 · 단계 그대로 · 일기 0', c.next.nextAction === '' && c.next.sales?.stage === 'm1sched' && c.journal === null)
  check('AR-15 바뀜 · 취소는 만난 것으로 치지 않는다(마지막 접촉 그대로)', lastSalesTouch(c.next) === lastSalesTouch(lead()) || !String(lastSalesTouch(c.next)).startsWith('2026-09-05'), { a: lastSalesTouch(c.next), b: lastSalesTouch(lead()) })
  const off = withApptResult(visit, input({ memo: '직원 32명으로 늘었대요', heard: false }), { today: T, at: AT })
  const on = withApptResult(visit, input({ memo: '직원 32명으로 늘었대요' }), { today: T, at: AT })
  check('AR-16 업체 정보에도 적기를 끄면 그대로 · 켜면 바뀜', off.next.employeeCount === visit.employeeCount && on.next.employeeCount !== visit.employeeCount, { off: off.next.employeeCount, on: on.next.employeeCount })
  check('AR-17 앞날을 만난 날로 받지 않는다', withApptResult(visit, input({ doneOn: '2026-09-20' }), { today: T, at: AT }).journal?.entryDate === '2026-09-03')
}

// ------------- 저장 -------------
writeJson(STORAGE_KEYS.operationsClients, [visit, lead()])
const get = async (id: string) => (await listClients(null)).find((c) => c.id === id) as ClientOpsRecord
{
  const seen = { text: visit.nextAction, date: visit.nextActionDueDate }
  const args = { workspaceId: null, userId: null, clientId: 'c1', seen, input: input({ memo: '직원 32명으로 늘었대요', next: { text: '전화', date: '2026-09-12' } }), today: T, at: AT }
  const [a, b] = await Promise.all([saveApptResult(args), saveApptResult(args)])
  const js = (await listJournal(null)).filter((e) => e.clientId === 'c1')
  check('AR-18 빠르게 두 번 저장해도 한 번 — 둘째는 바뀜 · 일기 한 줄', a.kind === 'saved' && b.kind === 'changed' && js.length === 1, { a: a.kind, b: b.kind, n: js.length })
  const now = await get('c1')
  check('AR-19 저장된 것 — 다음 약속 · 직원 수', now.nextAction === '전화' && now.nextActionDueDate === '2026-09-12' && /32/.test(now.employeeCount), { n: now.nextAction, e: now.employeeCount })
  // 그 사이 다른 칸을 고침 → 되돌려도 그 칸은 남는다
  await saveClient({ ...now, notes: '다른 데서 적은 메모' })
  if (a.kind === 'saved') await a.undo()
  const back = await get('c1')
  check('AR-20 되돌리기 — 약속 · 직원 수 그 전으로 · 일기 지움 · 다른 데서 고친 메모는 그대로', back.nextAction === visit.nextAction && back.nextActionDueDate === visit.nextActionDueDate && back.employeeCount === visit.employeeCount && back.notes === '다른 데서 적은 메모' && (await listJournal(null)).filter((e) => e.clientId === 'c1').length === 0, { n: back.nextAction, e: back.employeeCount, m: back.notes })
}
{
  const seen = { text: visit.nextAction, date: visit.nextActionDueDate }
  failClient = true
  let err = ''
  await saveApptResult({ workspaceId: null, userId: null, clientId: 'c1', seen, input: input({ memo: '메모' }), today: T, at: AT }).catch((e: unknown) => (err = String(e)))
  failClient = false
  check('AR-21 업체 기록을 못 고치면 일기도 거둔다 · 약속 그대로', err !== '' && (await listJournal(null)).filter((e) => e.clientId === 'c1').length === 0 && (await get('c1')).nextAction === visit.nextAction, { err })
  await saveClient({ ...(await get('c1')), nextActionDueDate: '2026-09-09' })
  const r = await saveApptResult({ workspaceId: null, userId: null, clientId: 'c1', seen, input: input({}), today: T, at: AT })
  check('AR-22 다른 기기에서 약속을 먼저 옮겼으면 저장하지 않는다', r.kind === 'changed' && r.record.nextActionDueDate === '2026-09-09' && (await listJournal(null)).filter((e) => e.clientId === 'c1').length === 0)
}
{
  const prev = lead()
  const p = withApptResult(prev, input({ memo: '가지급금 정리 필요', move: true }), { today: T, at: AT })
  const edited = { ...p.next, nextAction: '내가 새로 적은 약속', nextActionDueDate: '2026-09-20' }
  const u = await undoAppt(edited, prev, p.next)
  check('AR-23 되돌리기 — 그 사이 새로 적은 약속은 덮지 않는다 · 단계 · 미팅 기록은 되돌림', u.nextAction === '내가 새로 적은 약속' && u.nextActionDueDate === '2026-09-20' && u.sales?.stage === 'm1sched' && (u.sales.meetings ?? []).length === 0, u.sales)
}

{
  // 단계 · 미팅 기록을 바꾼 뒤 — 다른 영업 칸 · 다른 숫자를 고쳤어도 이 저장이 한 것은 모두 되돌아온다(반만 되돌리지 않는다)
  const prev = lead()
  const p = withApptResult(prev, input({ memo: '직원 32명으로 늘었대요', move: true }), { today: T, at: AT })
  const later = { ...p.next, companyPhone: '02-000-0000', sales: { ...p.next.sales!, referrer: '김 이사', expectedFee: 3_000_000 } }
  const u = undoAppt(later, prev, p.next)
  check('AR-30 되돌리기 — 그 뒤 소개한 사람 · 수수료 · 전화를 고쳤어도 단계 · 미팅 기록 · 약속은 돌아오고 고친 칸은 남는다',
    u.nextAction === prev.nextAction && u.sales?.stage === 'm1sched' && (u.sales.meetings ?? []).length === 0 && u.sales.history.length === prev.sales!.history.length && u.sales.referrer === '김 이사' && u.sales.expectedFee === 3_000_000 && u.companyPhone === '02-000-0000' && u.employeeCount === prev.employeeCount, u.sales)
  const moved2 = withSalesStage(p.next, 'm2', '2026-09-05T05:00:00.000Z')
  const v = undoAppt(moved2, prev, p.next)
  check('AR-31 되돌리기 — 그 뒤에 단계를 또 옮겼으면 단계는 그대로 두고 미팅 기록 · 약속만', v.sales?.stage === 'm2' && (v.sales.meetings ?? []).length === 0 && v.nextAction === prev.nextAction, v.sales)
}
{
  // 앞 저장이 아직 도는 중에 결과를 저장 — 방금 고친 칸이 사라지지 않는다 · 소식이 업체 화면까지 간다
  await saveClient({ ...(await get('c1')), nextAction: visit.nextAction, nextActionDueDate: visit.nextActionDueDate })
  const seen = { text: visit.nextAction, date: visit.nextActionDueDate }
  const news: string[] = []
  const off = onClientSaveNews((n) => news.push(n.kind))
  const before = await get('c1')
  const first = saveClient({ ...before, companyPhone: '02-111-2222' })
  const r = await saveApptResult({ workspaceId: null, userId: null, clientId: 'c1', seen, input: input({}), today: T, at: AT })
  await first
  const now = await get('c1')
  check('AR-32 앞 저장이 도는 중이어도 그 칸이 남는다 · 열린 업체 화면에도 알린다', r.kind === 'saved' && now.companyPhone === '02-111-2222' && now.nextAction === '' && news.includes('refreshed'), { p: now.companyPhone, news })
  news.length = 0
  if (r.kind === 'saved') {
    const u = await r.undo()
    check('AR-33 되돌리기도 알린다 · 일기까지 지움', news.includes('refreshed') && u.journalLeft === false && u.record.nextAction === visit.nextAction && u.record.companyPhone === '02-111-2222', { news, u: u.record.nextAction })
  }
  off()
}

// ------------- 말로 -------------
{
  const cs = [visit, lead(), mk('c3', '한솔테크', { status: 'active', nextAction: '대표님 통화 · 오전 11시', nextActionDueDate: '2026-09-05' }), mk('c4', '다움에너지', { status: 'active', nextAction: '3분기 점검 방문', nextActionDueDate: '2026-09-20' })]
  const say = (t: string, f: string | null = null) => apptSaid(t, cs, {}, f, T)
  check('AV-01 우일산업 방문 다녀왔어 → 했어요 창', say('우일산업 방문 다녀왔어')?.path === apptPath('c1', 'done'))
  check('AV-02 미래바이오랩 미팅 끝났어 · 만났어', say('미래바이오랩 미팅 끝났어')?.open === 'done' && say('미래바이오랩 대표님 만났어요')?.open === 'done')
  check('AV-03 통화했다는 말로 방문 약속을 닫지 않는다 · 통화 약속은 통화로', say('우일산업 통화했어') === null && say('한솔테크 통화했어')?.open === 'done')
  check('AV-04 앞날의 약속은 했어요로 열지 않는다', say('다움에너지 방문했어') === null)
  check('AV-05 취소됐어 → 취소 창 · 계약 취소는 아니다 · 상담 신청 취소도 아니다', say('다움에너지 방문 취소됐어')?.open === 'canceled' && say('다움에너지 계약 취소됐어') === null && say('다움에너지 상담 신청 취소됐어') === null)
  check('AV-06 안 했다 · 묻는 말 · 시키는 말은 받지 않는다', say('우일산업 방문 안 했어') === null && say('우일산업 방문했어?') === null && say('우일산업 방문 언제 했어') === null && say('우일산업 방문 메모해 줘') === null)
  check('AV-07 이름을 안 말해도 오늘 약속이 하나뿐이면 그 업체', say('통화했어')?.clientId === 'c3' && say('방문했어') === null)
  check('AV-07b 이름 없이 다른 사람 · 다른 날 이야기는 그 업체로 끌고 가지 않는다', ['세무사랑 통화했어', '세무사 통화했어', '은행 전화했어', '어제 통화했어', '거래처 통화 끝났어', '세무사 통화 취소됐어'].every((t) => say(t) === null), ['세무사랑 통화했어', '세무사 통화했어', '은행 전화했어', '어제 통화했어', '거래처 통화 끝났어', '세무사 통화 취소됐어'].map((t) => [t, say(t)?.name]))
  {
    const at4 = [{ id: 'z', companyName: '미래바이오랩', nextAction: '1차 미팅 · 오후 4시', nextActionDueDate: T }]
    const s4 = (t: string, m: number) => apptSaid(t, at4, {}, null, T, undefined, m)
    check('AV-07c 이름 없는 했어요는 그 시각이 지난 뒤에만 · 이름을 말하면 오늘 것은 언제나 · 취소는 시각 전에도', s4('미팅했어', 9 * 60) === null && s4('미팅했어', 17 * 60)?.open === 'done' && s4('미래바이오랩 미팅했어', 9 * 60)?.open === 'done' && s4('미팅 취소됐어', 9 * 60)?.open === 'canceled')
    check('AV-07d 차수가 다르면 그 약속이 아니다', s4('미래바이오랩 2차 미팅했어', 17 * 60) === null && s4('미래바이오랩 1차 미팅했어', 17 * 60)?.open === 'done')
  }
  check('AV-08 고른 업체가 있으면 그 업체', say('방문 다녀왔어', 'c1')?.clientId === 'c1')
  const ctx = { today: T, clients: cs }
  const p1 = planCommand('우일산업 방문 다녀왔어', ctx as never)
  check('AV-09 길잡이 — 맞는 할 일이 먼저 · 없으면 약속으로(붙임)', p1?.kind === 'todo-edit' ? p1.cmd.appt?.path === apptPath('c1', 'done') : p1?.kind === 'open' && p1.path === apptPath('c1', 'done'), p1)
  const p2 = planCommand('우일산업 방문 9월 10일로 미뤄졌어', ctx as never)
  check('AV-10 날짜가 바뀐 소식 → 그 날짜를 채운 창', p2?.kind === 'todo-edit' && p2.cmd.appt?.path === apptPath('c1', 'moved', { date: '2026-09-10' }), p2)
  const p3 = planCommand('다움에너지 방문 취소됐어', ctx as never)
  check('AV-11 취소 소식 → 바로 창', p3?.kind === 'open' && p3.path === apptPath('c4', 'canceled'), p3)
  const p4 = planCommand('우일산업 방문했는데 직원 32명으로 늘었대', ctx as never)
  check('AV-11b 취소하지 마 · 취소할까 · 적어 둔 약속이 없는 업체의 취소는 창을 열지 않는다', planCommand('다움에너지 방문 취소하지 마', ctx as never)?.kind !== 'open' && say('다움에너지 방문 취소할까') === null && say('다움에너지 방문 취소해 줘')?.open === 'canceled' && apptSaid('다움에너지 방문 취소해 줘', [mk('c4', '다움에너지', { status: 'active', nextAction: '', nextActionDueDate: '' })], {}, null, T) === null)
check('AV-11c 다녀왔지만 못 만났다 → "못 만났어요" 를 고른 창(닫지 않는다)', say('우일산업 방문했다가 못 만났어')?.open === 'missed' && say('우일산업 방문 못 했어')?.open === 'missed' && say('다움에너지 방문 못 가')?.open !== 'done', [say('우일산업 방문했다가 못 만났어'), say('우일산업 방문 못 했어')])
  check('AV-11d 방문 약속인데 전화를 안 받으셨다 → 무엇을 골랐다고 하지 않고 창만', say('우일산업 전화했는데 안 받아')?.open !== 'missed' && say('우일산업 전화했는데 안 받아')?.open !== 'done', say('우일산업 전화했는데 안 받아'))
  check('AV-12 만나고 온 말 → 기록 판(그 약속도 같이)', p4?.kind === 'paste-note' ? p4.cmd.met === true : p4?.kind === 'paste' && p4.cmd.note?.met === true, p4)
  check('AV-13 약속 이야기인지 — 말한 날 · 약속한 날', apptInMemo('어제 우일산업 방문했는데 직원 늘었대', visit, T)?.doneOn === '2026-09-04' && apptInMemo('우일산업 방문했는데 늘었대', visit, T)?.doneOn === '2026-09-03' && apptInMemo('우일산업 통화했는데 늘었대', visit, T) === null)
  {
    const m = (t: string, r: ApptClient = visit) => apptInMemo(t, r, T)
    const first = { id: 'z', companyName: '미래바이오랩', nextAction: '1차 미팅', nextActionDueDate: '2026-09-04' }
    const nope = [
      ['미래바이오랩 통화했는데 미팅은 다음 주로 미루재 직원 20명이래', first],
      ['우일산업 통화했는데 다음 주에 방문하기로 했어', visit],
      ['우일산업 통화했는데 9월 3일 방문은 못 해서 다음 주로 미루기로 했어', visit],
      ['우일산업 방문했는데 대표님이 안 계셔서 못 만났어 다음에 다시 가기로 했어', visit],
      ['미래바이오랩 2차 미팅했는데 직원 20명이래', first],
    ] as const
    const todayPm = { id: 'z', companyName: '우일산업', nextAction: '방문 · 오후 3시', nextActionDueDate: T }
    check('AV-13c 아직 그 시각 전인 오늘 약속 · 지난주 · 전화를 안 받은 이야기는 그 약속이 아니다', apptInMemo('우일산업 방문했는데 직원 늘었대', todayPm, T, 10 * 60) === null && apptInMemo('우일산업 방문했는데 직원 늘었대', todayPm, T, 16 * 60)?.doneOn === T && apptInMemo('지난주에 우일산업 방문했는데 직원 늘었대', todayPm, T, 16 * 60) === null && apptInMemo('우일산업 전화했는데 안 받으셔서 문자 남겼어', { ...todayPm, nextAction: '확인 통화' }, T, 16 * 60) === null)
    check('AV-13b 통화만 했다 · 못 만났다 · 미루자는 말로 적어 둔 약속을 닫지 않는다', nope.every(([t, r]) => m(t, r) === null), nope.map(([t, r]) => [t, m(t, r)]))
    const yes = [
      ['우일산업 방문했는데 연구소 신청을 아직 못 했대', visit],
      ['우일산업 방문했는데 계약은 다음 달로 미루재', visit],
      ['우일산업 다녀왔는데 직원 32명이래', visit],
      ['미래바이오랩 1차 미팅했는데 가지급금이 3억이래', first],
    ] as const
    check('AV-13c 만난 것이 분명하면 닫는다(다른 것을 못 했다 · 미룬다는 들은 말은 상관없다)', yes.every(([t, r]) => m(t, r) !== null), yes.map(([t, r]) => [t, m(t, r)]))
  }
  {
    // 이미 되던 말은 그대로 — 약속이 적혀 있는 업체라도
    const kind = (t: string) => planCommand(t, ctx as never)
    const same = ['우일산업 방문 알림 취소해 줘', '우일산업 방문 완료 취소해 줘', '우일산업 미팅 준비 취소해 줘', '우일산업 상담 메모 취소해 줘', '세무사 상담 취소했어']
    check('AV-16 알림 · 완료 · 준비 · 메모 취소 · 남의 상담 취소는 약속 취소 창이 아니다', same.every((t) => { const p = kind(t); return !(p?.kind === 'open' && p.path.includes('appt=')) }), same.map((t) => [t, kind(t)?.kind]))
    const canceled = ['우일산업 방문 취소됐어', '우일산업 방문 갑자기 취소됐대', '우일산업 방문 일정 취소됐어요', '우일산업 방문이 취소됐어', '우일산업 방문 취소해 줘']
    check('AV-17 약속을 취소했다는 말은 취소 창', canceled.every((t) => { const p = kind(t); return p?.kind === 'open' && p.path === apptPath('c1', 'canceled') }), canceled.map((t) => [t, kind(t)]))
    const res = kind('우일산업 방문 결과 남겨 줘')
    check('AV-18 방문 결과 남겨 줘 → 고르지 않은 채 창', res?.kind === 'open' && res.path === apptPath('c1', '1'), res)
    check('AV-19 방문 완료했어 · 완료 → 했어요 창', say('우일산업 방문 완료했어')?.open === 'done' && say('우일산업 방문 완료')?.open === 'done')
    const side = kind('우일산업 방문 자료 정리 목요일로 옮겨 줘')
    check('AV-20 딸린 일(자료 정리)을 옮기는 말에 약속을 붙이지 않는다', side?.kind === 'todo-edit' && !side.cmd.appt, side)
  }
  check('AV-14 방금 거 취소해 줘 · 할 일 옮기기는 예전 그대로', planCommand('방금 거 취소해 줘', ctx as never)?.kind !== 'open' && !(planCommand('잔금 청구 금요일로 옮겨 줘', ctx as never) as { cmd?: { appt?: unknown } })?.cmd?.appt)
  // 기록에서 찾기 — 미팅 기록 글
  const met = withApptResult(lead(), input({ memo: '골프를 좋아하신다고 함', move: true }), { today: T, at: AT }).next
  const ra = recallAsk('기록에서 골프 찾아 줘', [met]) ?? recallAsk('골프 얘기 나온 업체 어디였지', [met])
  const rr = ra ? recallResult(ra, [met], [], [], T) : null
  {
    const line = (content: string) => ({ id: 'j1', workspaceId: null, userId: null, entryType: 'note', entryDate: '2026-09-03', content, clientId: 'c1', serviceKey: 'appt:done', completed: false, completedAt: null, dueDate: null, createdAt: AT, updatedAt: AT }) as never
    const ask = { kind: 'met', focus: 'meet', span: 'day', day: '2026-09-03', dayWord: '9월 3일', count: false } as never
    const r1 = metResult(ask, [visit], [line('중간 점검 방문 — 했어요\n연구소 준비 중이고 채용 예정이래요')], T)
    const r2 = metResult({ ...(ask as object), focus: 'call' } as never, [visit], [line('중간 점검 방문 — 했어요\n세무사와 통화하기로')], T)
    check('AV-21 들은 말에 예정 · 준비가 있어도 만난 업체에 나온다 · 들은 말의 통화는 통화가 아니다', r1.rows.length === 1 && r2.rows.length === 0, { r1, r2 })
  }
  check('AV-15 미팅 기록에만 적힌 말도 기록에서 찾기에 나온다', !!rr && JSON.stringify(rr.rows).includes('골프'), { ra, rr })
}

// ------------- 다시 본 것 — 못 만났다 · 지난 이야기 · 보내 주기로 한 서류(D-1009) -------------
{
  const cs = [visit, lead()]
  const ctx = { today: T, clients: cs }
  const lost = planCommand('우일산업 방문했는데 대표님 안 계셔서 못 만났어 다음 주에 다시 가기로 했어', ctx as never)
  const lostCmd = lost as { kind?: string; cmd?: { note?: { memo?: string }; memo?: string } } | null
  check('AV-22 못 만났지만 정한 것이 있는 말 — 빈 창으로 가로채지 않고 기록 판(말한 것이 남는다)', lost?.kind === 'paste' || lost?.kind === 'paste-note' ? !!(lostCmd?.cmd?.note?.memo ?? lostCmd?.cmd?.memo) : false, lost)
  const m = (t: string, r: ApptClient) => apptInMemo(t, r, T, 18 * 60)
  const call = { id: 'z', companyName: '우일산업', nextAction: '확인 통화', nextActionDueDate: '2026-09-04' }
  const spoke = ['우일산업 통화했는데 지원금 못 받았대', '우일산업 통화했는데 대출 안 됐대', '우일산업 통화했는데 제안 계약하재', '우일산업 전화했는데 보조금 못 받아서 걱정이래']
  check('AV-23 통화는 했다 — 지원금을 못 받았다 · 대출이 안 됐다 · 제안 계약하재는 못 만난 이야기가 아니다', spoke.every((t) => m(t, call) !== null), spoke.map((t) => [t, m(t, call)]))
  const missed = ['우일산업 전화했는데 안 받으셔', '우일산업 전화했는데 대표님이 안 받아', '우일산업 통화가 안 됐어 문자 남겼어', '우일산업 전화를 못 받으셨대', '우일산업 통화했는데 대표님 부재중이래']
  check('AV-24 전화를 안 받았다 · 통화가 안 됐다는 그대로 못 만난 이야기', missed.every((t) => m(t, call) === null), missed.map((t) => [t, m(t, call)]))
  // T = 2026-09-05(토) · 이번 주 8/31 ~ · 지난주 8/24 ~ 8/30
  check('AV-25 지난주에 방문했다는 말로 이번 주 밀린 약속을 닫지 않는다 · 지난주 약속은 닫는다', m('지난주에 우일산업 방문했는데 직원 늘었대', visit) === null && m('저번 주에 우일산업 방문했는데 직원 늘었대', visit) === null && m('지난주에 우일산업 방문했는데 직원 늘었대', { ...visit, nextActionDueDate: '2026-08-27' }) !== null && m('지난달에 우일산업 방문했는데 직원 늘었대', { ...visit, nextActionDueDate: '2026-08-20' }) !== null && m('지난달에 우일산업 방문했는데 직원 늘었대', visit) === null)
}

{
  const same = (a: string[], b: string[]) => JSON.stringify(a) === JSON.stringify(b)
  const give: [string, string[]][] = [
    ['재무제표랑 주주명부 보내 주신대', ['최근 재무제표', '주주명부']],
    ['직원 22명이래. 재무제표하고 정관은 다음 주에 보내주시기로 했어요', ['최근 재무제표', '정관']],
    ['등기부등본 · 사업자등록증 챙겨 주신다고 함', ['법인등기부등본', '사업자등록증']],
    ['4대보험 명부 금요일까지 준대', ['4대보험 가입자 명부']],
    ['크레탑 보고서는 떼서 보내 주겠대', ['크레탑 기업종합보고서']],
    ['주주명부 받기로 했어', ['주주명부']],
    ['세무사한테 말해서 급여대장이랑 원천세 신고서 보내신대요', ['급여대장', '원천징수이행상황신고서']],
    ['공장 건물 등기부등본도 준비해 주시기로', ['부동산 등기부등본']],
  ]
  check('PD-01 보내 주기로 한 서류 — 말한 이름을 요청 이름으로', give.every(([t, w]) => same(promisedDocs(t), w)), give.map(([t]) => [t, promisedDocs(t)]))
  const none = [
    '재무제표 보내 달래', '재무제표 보내 달라고 하셨어', '견적서랑 정관 초안 보내 드리기로 했어', '재무제표 보내 주셨어', '재무제표는 안 보내 준대', '재무제표 보내 주면 계산해 드린다고 했어', '재무제표 보내 주신다면 검토', '내가 주주명부 보내 주기로 했어', '재무제표 보내기로 했어',
    '재무제표 보는 법 알려 준대', '벤처확인서 받기로 했대', '주주명부 정리가 안 됐대. 다음에 자료 보내 주신대', '재무제표를 봤는데 자료 보내 주신대', '',
  ]
  check('PD-02 내가 줄 것 · 이미 받은 것 · 가정 · 안 준다 · 누가 보내는지 모르는 말은 읽지 않는다', none.every((t) => promisedDocs(t).length === 0), none.map((t) => [t, promisedDocs(t)]).filter(([, d]) => (d as string[]).length))

  const memo = '청년 뽑을 계획 있고 재무제표랑 주주명부 보내 주신대'
  const p = withApptResult(visit, input({ memo, docs: true }), { today: T, at: AT })
  const req = p.next.docRequests?.[0]
  check('PD-03 했어요 → 요청한 서류 한 줄(만난 날 · 두 가지) · 활동 기록 · 알림 글', p.next.docRequests?.length === 1 && req?.sentAt === '2026-09-03' && same(req.items.map((i) => i.label), ['최근 재무제표', '주주명부']) && req.title === '중간 점검 방문에서 보내 주시기로 한 서류' && p.done.includes('받을 서류 2가지') && JSON.stringify(p.next.activity).includes('보내 주시기로 한 서류 — 최근 재무제표 · 주주명부'), { req, done: p.done })
  const prog = req ? requestProgress(p.next, req, T) : null
  check('PD-04 기다린 날은 만난 날부터 · 재무제표는 서류함 칸과 이어짐', prog?.waitingDays === 2 && prog.got === 0 && prog.items[0].keys.length === 1, prog)
  check('PD-05 체크를 끄거나 말하지 않으면 요청을 만들지 않는다', !withApptResult(visit, input({ memo, docs: false }), { today: T, at: AT }).next.docRequests?.length && !withApptResult(visit, input({ memo: '직원 늘었대', docs: true }), { today: T, at: AT }).next.docRequests?.length)
  const again = newPromisedDocs('재무제표랑 정관 보내 주신대', p.next, T).map((d) => d.name)
  check('PD-06 이미 부탁해 두고 기다리는 서류는 뺀다', same(again, ['정관']), again)
  const undone = undoAppt({ ...p.next, companyPhone: '02-333-4444' }, visit, p.next)
  check('PD-07 되돌리면 그 요청 줄만 사라지고 그 뒤 고친 칸은 남는다', !(undone.docRequests ?? []).length && undone.companyPhone === '02-333-4444' && undone.nextAction === visit.nextAction, undone.docRequests)
  const labels = ['최근 재무제표', '사업자등록증', '법인등기부등본', '4대보험 가입자 명부', '중소기업 확인서', '크레탑 기업종합보고서', '대표자 건강보험 득실확인서', '대표자 신분증 사본']
  check('PD-08 기본 서류 이름은 서류함 칸 하나와 이어진다', labels.every((l) => slotsFor(visit, l).length === 1), labels.map((l) => [l, slotsFor(visit, l)]))
}

{
  // 독립 검토(D-1009)에서 틀리게 읽던 말들
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const rows: [string, string[]][] = [
    ['재무제표는 이미 받았고 주주명부는 다음 주에 보내 주신대', ['주주명부']],
    ['재무제표는 못 주고 주주명부만 보내 주신대', ['주주명부']],
    ['재무제표는 안 되고 정관은 보내 준대', ['정관']],
    ['재무제표 말고 주주명부 보내 주신대', ['주주명부']],
    ['정관은 없고 주주명부는 준대', ['주주명부']],
    ['재무제표 보고 연락 주신대', []],
    ['정관 바꿔 주기로 했어', []],
    ['재무제표 기준으로 정책자금 가능 금액 뽑아 주기로 했어', []],
    ['재무제표 분석 결과 보내 주기로 했어', []],
    ['재무제표는 세무사한테 받아서 보내 주신대요', ['최근 재무제표']],
    ['국세 · 지방세 납세증명서 보내 주신대', ['국세 납세증명서', '지방세 납세증명서']],
    ['정관은 없대요 주주명부는 보내 주신대요', ['주주명부']],
    ['정관을 바꿔야 해서 등기부등본 보내 주신대', ['법인등기부등본']],
    ['재무제표에 가지급금이 있대 정리해 주기로 했어', []],
    ['재무제표하고 주주명부 준대', ['최근 재무제표', '주주명부']],
  ]
  check('PD-09 이미 받은 것 · 못 주는 것 · 그걸로 할 일은 받을 서류가 아니다', rows.every(([t, w]) => same(promisedDocs(t), w)), rows.map(([t, w]) => [t, promisedDocs(t), w]).filter(([, a, b]) => !same(a, b)))
  const due = (t: string) => readPromised(t, '2026-12-24')[0]?.due
  check('PD-10 주시기로 한 날 — 날짜 · 다음 주(그 주 금요일) · 다음 달(말일) · 때를 안 말하면 빈칸', same([due('재무제표는 1월 20일에 보내 주시기로 했어'), due('재무제표 다음 주에 보내 주신대'), due('재무제표 다음 달에 보내 주신대'), due('재무제표 월요일에 보내 주신대'), due('재무제표 보내 주신대')], ['2027-01-20', '2027-01-01', '2027-01-31', '2026-12-28', '']), [due('재무제표는 1월 20일에 보내 주시기로 했어'), due('재무제표 다음 주에 보내 주신대'), due('재무제표 다음 달에 보내 주신대'), due('재무제표 월요일에 보내 주신대'), due('재무제표 보내 주신대')])
  const visit = lead({ nextAction: '14시 방문', nextActionDueDate: T })
  const p = withApptResult(visit, input({ memo: '재무제표는 20일 뒤에 보내 주신대. 정관은 내일 보내 주신대', docs: true }), { today: T, at: AT }).next
  const [a, b] = [p.docRequests?.find((r) => r.items[0].label === '최근 재무제표'), p.docRequests?.find((r) => r.items[0].label === '정관')]
  const at = (r: typeof a, d: string) => r && requestProgress(p, r, d)
  check('PD-11 말한 날 전에는 기다린 날 0 · 그날부터 센다 · 말한 날이 다르면 요청을 나눈다', at(a, '2026-09-20')?.waitingDays === 0 && at(a, '2026-09-20')?.due === '2026-09-25' && at(a, '2026-09-29')?.waitingDays === 4 && at(b, '2026-09-09')?.waitingDays === 3, p.docRequests)
  // D-1103 요청이 둘이어도 한 통 — 몇 요청을 다시 부탁하는지로 본다
  const nudged = (d: string) => outboundNotices([p], d, '담당자').filter((n) => n.kind === 'docs').flatMap((n) => (n.mark.type === 'resend' ? [n.mark.reqId, ...(n.mark.more ?? [])] : []))
  check('PD-12 보낼 안내 — 말한 날 전에 "아직 도착하지 않아" 를 띄우지 않는다', nudged('2026-09-20').length === 1 && nudged('2026-09-29').length === 2, [nudged('2026-09-20'), nudged('2026-09-29')])
  check('PD-13 저장된 값을 다시 읽어도 주시기로 한 날이 남는다', normalizeDocRequests(p.docRequests).docRequests?.find((r) => r.id === a?.id)?.dueOn === '2026-09-25')
  const asked = { ...visit, docRequests: [newDocRequest(visit, { id: 'q', title: '요청', text: '1. 주주명부(최근 것)\n2. 통장사본\n3. 정관 사본\n4. 임원 퇴직금 규정', today: T, nowIso: AT })!] }
  check('PD-14 칸이 없는 서류도 이름이 조금 다르다고 두 줄이 되지 않는다', newPromisedDocs('주주명부랑 통장 사본이랑 정관이랑 퇴직금 지급 규정 보내 주신대', asked, T).length === 0, newPromisedDocs('주주명부랑 통장 사본이랑 정관이랑 퇴직금 지급 규정 보내 주신대', asked, T))
  const held = { ...visit, documents: { ...visit.documents, [slotsFor(visit, '사업자등록증')[0]]: { ...visit.documents[slotsFor(visit, '사업자등록증')[0]], received: true, uploadedAt: AT, updatedAt: AT } } }
  check('PD-15 서류함에 쓸 수 있는 것이 있으면 다시 부탁하지 않는다 · 새로 준다고 하면 적는다', newPromisedDocs('사업자등록증 보내 주신대', held, T).length === 0 && newPromisedDocs('사업자등록증 새로 떼서 보내 주신대', held, T).length === 1)
  const bareRec = { ...visit, docRequests: undefined, decided: undefined }
  const done = withApptResult(bareRec, input({ memo: '재무제표 보내 주신대. 청년 한 명 뽑을 계획이래', docs: true }), { today: T, at: AT }).next
  const more = { ...done, docRequests: [...(done.docRequests ?? []), newDocRequest(visit, { id: 'other', title: '다른 요청', text: '1. 정관', today: T, nowIso: AT })!] }
  const back = undoAppt(more, bareRec, done)
  check('PD-16 요청이 하나도 없던 업체 — 되돌리면 이 약속의 요청 · 들은 답만 사라지고 뒤에 더한 요청은 남는다', same((back.docRequests ?? []).map((r) => r.id), ['other']) && Object.keys(back.decided ?? {}).length === 0 && Object.keys(done.decided ?? {}).length > 0, [back.docRequests, back.decided])
}

{
  // 다섯 번째 독립 검토 — 돈 약속 · 이미 받은 것 · 취소 · 때 말(고객에게 다시 부탁하는 글로 나간다)
  const MET = '2026-12-24' // 목
  const read = (t: string) => readPromised(t, MET).map((d) => d.name + (d.due ? `@${d.due.slice(2)}` : '')).join('|')
  const bad = (rows: [string, string][]) => rows.filter(([t, w]) => read(t) !== w).map(([t, w]) => `${t} → ${read(t) || '없음'}(바른 값 ${w || '없음'})`)
  const money: [string, string][] = ['퇴직금 규정 정비 비용 200만 원 주시기로 했어', '통장 사본 보내 드리면 계약금 바로 주시기로 했어', '정관 정비 수수료는 다음 주에 주시기로 했어', '특허증 나오면 잔금 주신대', '임대차 계약서 쓰면 보증금 내 준대', '정관 1억 넘는 거 바꿔 주신대'].map((t) => [t, ''])
  check('PD-17 돈을 주기로 한 말은 서류 약속이 아니다', bad(money).length === 0, bad(money))
  const cut: [string, string][] = [
    ['재무제표 받음, 주주명부 보내 주신대', '주주명부'], ['재무제표 이미 보냈대 정관도 보내 주신대', '정관'], ['재무제표 대신 부가세 신고서 보내 주신대', '부가세 과세표준증명'], ['재무제표 수령 완료, 정관 보내 주신대', '정관'],
    ['재무제표는 보냈다고 하고 정관은 보내 주신대', '정관'], ['재무제표는 아직 안 나와서 주주명부 먼저 보내 주신대', '주주명부'], ['정관은 홈페이지에 있으니 주주명부 보내 주신대', '주주명부'],
    ['재무제표 보내 주기로 한 거 취소', ''], ['재무제표 보내 주실 거냐고 물어봤어', ''], ['재무제표하고 주주명부 보내 주신대', '최근 재무제표|주주명부'],
  ]
  check('PD-18 이미 받은 것 · 대신 · 아직 없는 것 · 취소 · 물어본 것은 빼고 준다는 것만', bad(cut).length === 0, bad(cut))
  const when: [string, string][] = [
    ['이번 주는 바빠서 다음 주에 재무제표 보내 주신대', '최근 재무제표@27-01-01'], ['재무제표 2월에 보내 주신대', '최근 재무제표@27-02-28'], ['재무제표 내년 1월에 보내 주신대', '최근 재무제표@27-01-31'],
    ['재무제표는 다음 주에, 주주명부는 다음 달에 보내 주신대', '최근 재무제표@27-01-01|주주명부@27-01-31'], ['재무제표 다담주에 보내 주신대', '최근 재무제표@27-01-08'], ['재무제표 1월 둘째 주까지 보내 주신대', '최근 재무제표@27-01-14'],
    ['재무제표 일주일 안에 보내 주신대', '최근 재무제표@26-12-31'], ['재무제표 열흘 뒤에 보내 주신대', '최근 재무제표@27-01-03'], ['다음 달에 계약하기로 하고 재무제표 보내 주신대', '최근 재무제표'],
    ['12월 31일 기준 재무제표 보내 주신대', '최근 재무제표'], ['재무제표랑 주주명부 다음 주 화요일까지 보내 주신대', '최근 재무제표@26-12-29|주주명부@26-12-29'], ['주주명부 월말에 보내 주신대', '주주명부@26-12-31'],
  ]
  check('PD-19 때 말 — 준다는 말에 붙은 때 · 서류마다 자기 때 · 달만 말하면 말일 · 다른 일의 때는 읽지 않는다', bad(when).length === 0, bad(when))
  const sure = (t: string) => readPromised(t, MET).every((d) => d.sure)
  check('PD-20 아는 말로만 된 약속이면 켠 채 · 모르는 말이 섞이거나 때를 못 읽었으면 끈 채 보여 준다', sure('대표님이 재무제표랑 주주명부 다음 주 화요일까지 보내 주신대') && sure('세무사 사무실에서 재무제표 메일로 보내 주기로 했어') && !sure('이번 주는 바빠서 다음 주에 재무제표 보내 주신대') && !sure('재무제표 연초에 보내 주신대'))
  const visit = lead({ nextAction: '14시 방문', nextActionDueDate: T })
  const p = withApptResult(visit, input({ memo: '재무제표는 20일 뒤에 보내 주신대', docs: true }), { today: T, at: AT }).next
  const view = (d: string) => requestProgress(p, p.docRequests![0], d)
  check("PD-21 약속한 그날까지는 '9/25까지 주시기로' · 다음 날부터 1일째", view('2026-09-25').due === '2026-09-25' && view('2026-09-26').due === '' && view('2026-09-26').waitingDays === 1 && askedWhen(0, '2026-09-25') === '9/25까지 주시기로' && askedWhen(0, '') === '오늘 부탁' && askedWhen(3, '') === '3일째')
  check('PD-22 말로 묻는 답 · 맡긴 일도 같은 글(약속한 날 전에 0일째라고 하지 않는다)', pendingDocs(p, '2026-09-20').asked?.due === '2026-09-25' && pendingDocs(p, '2026-09-28').asked?.due === '' && pendingDocs(p, '2026-09-28').asked?.days === 3)
}

{
  const m = (t: string, r = visitOn('2026-09-03')) => apptInMemo(t, r, T)
  function visitOn(d: string) { return lead({ nextAction: '14시 방문', nextActionDueDate: d }) }
  const callOn = lead({ nextAction: '통화', nextActionDueDate: '2026-09-03' })
  const missedSaid = ['방문했는데 못 봤어 다음에 다시 가기로', '방문했는데 대표님 얼굴 못 봤어', '방문했는데 대표님이 외근 중이라 못 봤어', '방문했는데 아무도 없었어', '방문했는데 문이 닫혀 있었어', '방문했는데 대표님 출장 중이셨어']
  check('AV-26 못 만났다는 말로 약속을 닫지 않는다', missedSaid.every((t) => m(t) === null) && ['전화했는데 대표님이 바빠서 못 받으셨어', '전화했는데 전화기가 꺼져 있대', '전화했더니 통화 중이래 내일 다시 하기로', '전화했는데 직원이 받아서 대표님은 못 통화했어'].every((t) => m(t, callOn) === null), missedSaid.filter((t) => m(t)))
  const metSaid = ['방문했는데 재무제표는 바빠서 못 봤어', '방문했는데 지원금 못 받았대', '방문했는데 직원들이 출장 중이라 조용했어', '방문했는데 지난달 매출 5억 찍었대', '지난주에 납품이 많아서 바빴대 방문했는데', '지난달 매출 5억 찍었대 방문했는데']
  check('AV-27 만난 이야기는 그대로 닫는다(다른 이야기의 지난주 · 지난달에 걸리지 않게)', metSaid.every((t) => m(t) !== null) && m('전화했는데 자격이 안 돼서 지원금 못 받았대', callOn) !== null, metSaid.filter((t) => !m(t)))
  const hearsay = ['통화했는데 신용 등급 낮아서 못 받는대', '통화했는데 체납이라 대출 못 받는대', '통화했는데 휴가 중이라 다음 주에 자료 준대', '전화했는데 통화 중이라 좀 기다렸다가 얘기했어']
  const insteadOf = ['방문했는데 대표님 출장 중이라 이사님 만났어', '방문했는데 담당자가 휴가 중이라 대표님만 뵀어', '방문했는데 지점 하나 문 닫았대', '방문했는데 직원이 아무도 없대 혼자 하신대', '방문했는데 기계를 못 봤어']
  check('AV-29 들은 말(못 받는대 · 닫았대 · 없대)과 대신 만난 사람은 만난 것이다 · 직원만 만난 것은 아니다', hearsay.every((t) => m(t, callOn) !== null) && insteadOf.every((t) => m(t) !== null) && m('방문했는데 직원만 만났어 대표님 안 계셔서') === null && m('방문했는데 대표님은 못 만나고 직원이랑 얘기했어') === null, [...hearsay.filter((t) => !m(t, callOn)), ...insteadOf.filter((t) => !m(t))])
  check("AV-30 '전화 상담' 약속은 '통화했어' 로도 닫힌다", m('통화했는데 직원 늘었대', lead({ nextAction: '전화 상담', nextActionDueDate: '2026-09-03' })) !== null)
  // T = 2026-09-05(토) — 지지난주 8/17 ~ 8/23 · 지난주 8/24 ~ 8/30
  check('AV-28 지지난주는 지지난주 약속만', m('지지난주에 방문했는데 직원 늘었대', visitOn('2026-08-20')) !== null && m('지지난주에 방문했는데 직원 늘었대', visitOn('2026-08-27')) === null && m('지난주에 방문했는데 직원 늘었대', visitOn('2026-08-27')) !== null)
}

// ------------- 다른 화면 길 -------------
{
  const r = salesRisks([lead()], T)[0]
  check('AR-24 영업 신호 — 지난 약속은 결과 남기기 → 약속 결과 창', r?.action === '결과 남기기' && salesActionPath(r.action, 'p1') === apptPath('p1'), r)
  const d = buildDecisions(lead({ nextActionDueDate: '2026-08-20' }), T, []).find((x) => x.id.startsWith('next'))
  check('AR-25 확인할 것 — 지난 약속 줄에 결과를 남기는 길', d?.openPath === apptPath('p1') && !!d.openLabel, d)
  check('AR-26 만나는 약속인지', isMeetingAppt('2차 미팅') && !isMeetingAppt('견적서 보내기'))
}

{
  const c = (nextAction: string, nextActionDueDate: string) => closesByMeeting({ nextAction, nextActionDueDate }, 1, T)
  check('AR-27 미팅 준비에서 다음 약속을 비우고 저장 — 그 차수 · 지난 만남만 거둔다', c('1차 미팅 · 오전 10시', '2026-09-04') && c('사무실 방문', T) && !c('2차 미팅', T) && !c('1차 미팅', '2026-09-08') && !c('견적서 보내기', '2026-09-04') && !c('1차 미팅', ''))
  check('AR-27b 오늘 약속은 그 시각이 지난 뒤에만 거둔다(예전 미팅을 아침에 늦게 적은 것)', !closesByMeeting({ nextAction: '방문 · 오후 3시', nextActionDueDate: T }, 1, T, 10 * 60) && closesByMeeting({ nextAction: '방문 · 오후 3시', nextActionDueDate: T }, 1, T, 16 * 60))
  const w = (nowMin?: number) => wrapResult({ today: T, tomorrow: '2026-09-06', entries: [], notices: [], kindWord: {}, overdue: { count: 0, sum: 0, first: '' }, did: { total: 0, finished: 0, latest: '' }, clients: [{ id: 'a', companyName: '가나', nextAction: '방문', nextActionDueDate: '2026-09-03' }, { id: 'b', companyName: '다라', nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: T }, { id: 'c', companyName: '마바', nextAction: '미팅', nextActionDueDate: '2026-09-09' }], nowMin })
  const row = (x: ReturnType<typeof w>) => x.rows.find((r) => r.label.startsWith('결과 안 적은 약속'))
  check('AR-28 하루 마무리 — 지난 약속 중 결과를 안 적은 것(가장 최근 것부터 · 그 창으로) · 아직 시각 전인 오늘 약속은 뺀다', row(w(13 * 60))?.value === '가나 · 방문' && row(w(18 * 60))?.label === '결과 안 적은 약속 2건' && w(18 * 60).links?.some((l) => l.path === apptPath('b')) === true, [row(w(13 * 60)), row(w(18 * 60)), w(18 * 60).links])
}

{
  const h = apptHeard('9월 17일 3시에 다시 방문하기로', lead(), T).next
  check('AR-29 시각을 3시라고만 말해도 고르기 칸과 같은 꼴 — 오후 3시 · 2시 30분은 오후 2시 반 · 못 읽으면 그대로', h?.text === '방문 · 오후 3시' && tidyTime('2시 30분') === '오후 2시 반' && tidyTime('오전 10시') === '오전 10시' && tidyTime('') === '' && apptPath('a', 'moved', { date: '2026-09-10', time: '3시' }).endsWith(encodeURIComponent('오후 3시')), h)
}

// ------------- D-1027 못 닿은 약속 -------------
{
  const call = mk('m1', '새봄푸드', { status: 'waiting', nextAction: '첫 통화 · 오전 10시', nextActionDueDate: '2026-09-04', representativeName: '한새봄', sales: { stage: 'lead', source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, movedAt: AT, history: [] } })
  const link = mk('m2', '봄날카페', { status: 'waiting', nextAction: '상담 신청 — 연락드리기', nextActionDueDate: '2026-09-04', representativeName: '', contactName: '김영희 과장', sales: { stage: 'lead', source: '상담 링크', referrer: '', interests: [], concern: '', expectedFee: null, movedAt: AT, history: [] }, activity: [{ id: 'a', at: AT, kind: 'sales', text: '상담 신청 링크로 직접 신청 — 잠재고객 등록 · 상담 링크', serviceKey: null }] })
  const miss = (r: ClientOpsRecord, p: Partial<ApptInput> = {}, day = T) => withApptResult(r, input({ outcome: 'missed', ...p }), { today: day, at: `${day}T02:00:00.000Z` })

  check('MS-01 고를 수 있는 답 — 통화 · 만남에만 · 혼자 하는 일에는 없음 · 부르는 말은 갈래마다', apptOutcomes('첫 통화 · 오전 10시').includes('missed') && apptOutcomes('1차 미팅').includes('missed') && !apptOutcomes('견적서 보내기').includes('missed') && apptOutcomeLabel('missed', '첫 통화') === '안 받으셨어요' && apptOutcomeLabel('missed', '중간 점검 방문') === '못 만났어요')
  // 9/5 는 토요일
  check('MS-02 다시 걸 날 — 주말 · 공휴일을 건너뛴다', retryDays('2026-09-05').join() === '2026-09-07,2026-09-08,2026-09-14' && retryDays('2026-09-23')[0] === '2026-09-28', [retryDays('2026-09-05'), retryDays('2026-09-23')])
  const a = miss(call)
  check('MS-03 한 줄만 남긴다 — 업무 일기 0 · 단계 그대로 · 약속은 다음 평일로 · 시각은 비움', a.journal === null && a.next.nextAction === '첫 통화' && a.next.nextActionDueDate === '2026-09-07' && a.next.sales?.stage === 'lead' && a.next.activity.length === call.activity.length + 1 && a.next.activity[0].text.startsWith('연락 안 됨 · 첫 통화 — 안 받으심 · 다시 걸 날'), a.next.activity[0])
  const b = miss(a.next, { memo: '비서가 받음', next: { text: '첫 통화 · 오후 2시', date: '2026-09-09' } }, '2026-09-07')
  check('MS-04 두 번째 — "2번째" · 메모 · 고른 날과 시각', /안 받으심 · 2번째 · 비서가 받음/.test(b.next.activity[0].text) && b.next.nextAction === '첫 통화 · 오후 2시' && b.next.nextActionDueDate === '2026-09-09' && missesOf(b.next).n === 2, b.next.activity[0])
  const c = miss(b.next, {}, '2026-09-09')
  check('MS-05 세 번째는 저절로 일주일 뒤', c.next.nextActionDueDate === '2026-09-16', c.next.nextActionDueDate)
  const met = withApptResult(c.next, input({ outcome: 'done', memo: '통화함' }), { today: '2026-09-16', at: '2026-09-16T02:00:00.000Z' }).next
  check('MS-06 통화가 되면 횟수는 처음부터', missesOf(met).n === 0 && missesOf(miss({ ...met, nextAction: '전화', nextActionDueDate: '2026-09-17' } as ClientOpsRecord, {}, '2026-09-17').next).n === 1)
  check('MS-07 안 받으신 전화는 연락으로 세지 않는다', lastContact(c.next) === '' && lastContact(met) !== '', [lastContact(c.next), lastContact(met)])
  const v = miss(visit)
  check('MS-08 뵙지 못한 약속 → 다시 잡는 전화 · 언제의 약속이었는지', v.next.nextAction === '전화해서 중간 점검 방문 다시 잡기' && v.next.activity[0].text.startsWith('못 만남 · 9/3 중간 점검 방문'), v.next.activity[0])
  const v2 = miss(v.next, {}, '2026-09-07')
  check('MS-09 그 전화도 안 받으시면 같은 일 그대로(이름이 길어지지 않는다)', v2.next.nextAction === '전화해서 중간 점검 방문 다시 잡기' && !/번째/.test(v2.next.activity[0].text) && v2.next.nextActionDueDate === retryDays('2026-09-07')[1], v2.next.activity[0])
  const text = (r: ClientOpsRecord, before = 0, date = T) => missText(r, '한결컨설팅 이준', { kind: missKindOf(apptOf(r).text) ?? 'call', name: apptOf(r).text, date, today: T, before })
  check('MS-10 남길 문자 — 아는 것만 · 약속 이름 · 메모 · 횟수를 쓰지 않는다', text(call).startsWith('안녕하세요, 한새봄 대표님. 한결컨설팅 이준입니다.\n전화드렸는데 연결이 되지 않아') && !/첫 통화|번째|안 받/.test(text(call, 2)) && text(call, 1).includes('다시 전화드렸는데'), text(call, 1))
  check('MS-11 상담 신청하신 분께는 신청해 주신 일로 · 대표인지 모르면 대표님이라 하지 않는다', text(link).includes('상담 신청해 주셔서 전화드렸는데') && !text(link).includes('대표님'), text(link))
  check('MS-12 뵙지 못한 날을 그대로 — 지난 날은 날짜로 · 탓하지 않는다', text(visit, 0, '2026-09-03').includes('9월 3일에 뵙기로 했는데 뵙지 못해 연락드립니다') && !/안 계|안 나오/.test(text(visit, 0, '2026-09-03')), text(visit, 0, '2026-09-03'))

  const cs = [call, link, visit, mk('m3', '한솔테크', { status: 'waiting' })]
  const at7 = '2026-09-07'
  const say7 = (t: string) => apptSaid(t, cs, {}, null, at7)
  check('MS-13 말 — "전화했는데 안 받으셔" → "안 받으셨어요" 를 고른 창 · 다시 걸 날을 말했으면 채운 채', say7('새봄푸드 전화했는데 안 받으셔')?.path === apptPath('m1', 'missed') && say7('새봄푸드 전화했는데 안 받아 내일 다시 걸게')?.path === apptPath('m1', 'missed', { date: '2026-09-08' }), [say7('새봄푸드 전화했는데 안 받으셔'), say7('새봄푸드 전화했는데 안 받아 내일 다시 걸게')])
  const ctx = { today: at7, clients: cs }
  const p = planCommand('한솔테크 전화했는데 안 받아', ctx as never) as { kind?: string; items?: { content: string; date: string; clientId: string | null }[]; ask?: boolean } | null
  check('MS-14 적어 둔 약속이 없으면 다시 걸 할 일 한 줄 — 한 번 누르게', p?.kind === 'todo' && p.ask === true && p.items?.length === 1 && p.items[0].content === '한솔테크 다시 전화하기' && p.items[0].date === '2026-09-08' && p.items[0].clientId === 'm3', p)
  const other = ['세무사한테 전화했는데 안 받아', '한솔테크 전화 안 받으면 어떻게 해', '한솔테크 연구소 신청을 못 했대']
  check('MS-15 다른 곳 · 묻는 말 · 들은 이야기는 이 길로 오지 않는다', other.every((t) => missedCallTodo(t, cs, {}, at7) === null), other.map((t) => missedCallTodo(t, cs, {}, at7)))
  // 걸었는데 안 받으신 분께 '연락이 늦었습니다' 라고 하지 않는다
  const late = { ...miss(link, {}, '2026-09-05').next, createdAt: '2026-09-04T01:00:00.000Z', nextAction: '', nextActionDueDate: '' } as ClientOpsRecord
  const again = recontactOf(late, '2026-11-20')
  check('MS-16 다시 연락할 때 — 걸었던 것을 안다("연락이 늦었습니다" 0)', !!again && !again.text.includes('늦었') && /전화 1번 안 받으심/.test(again.title), again)
}

// ------------- D-1027 독립 검토 -------------
{
  const cs = [
    mk('r1', '새봄푸드', { status: 'waiting', nextAction: '첫 통화', nextActionDueDate: '2026-09-04', sales: { stage: 'lead', source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, movedAt: AT, history: [] } }),
    mk('r2', '한솔테크', { status: 'waiting' }),
  ]
  const at7 = '2026-09-07'
  const say = (t: string) => apptSaid(t, cs, {}, null, at7, undefined, 14 * 60)
  const open = (t: string) => say(t)?.open ?? ''
  check('MR-1 아직 못 건 전화("전화 못 했어") · 나중에 이야기된 통화 — "안 받으셨어요" 를 고르지 않는다', open('새봄푸드 전화 못 했어') !== 'missed' && open('새봄푸드 오늘 바빠서 전화 못 했어') !== 'missed' && open('새봄푸드 전화했는데 안 받다가 나중에 통화했어') === 'done', ['새봄푸드 전화 못 했어', '새봄푸드 전화했는데 안 받다가 나중에 통화했어'].map(open))
  // 저장의 답을 못 받고 다시 누름 — 같은 날 다시 걸기로 했으면 약속 글 · 날짜가 그대로라 '바뀜' 으로 가를 수 없다
  const same = mk('r9', '같은날상사', { status: 'waiting', nextAction: '첫 통화', nextActionDueDate: T })
  writeJson(STORAGE_KEYS.operationsClients, [...(await listClients(null)), same])
  const seen = { ...apptOf(same), missId: lastMissId(same) }
  const go = () => saveApptResult({ workspaceId: null, userId: null, clientId: 'r9', seen, input: input({ outcome: 'missed', next: { text: '첫 통화', date: T } }), today: T, at: AT })
  const one = await go()
  const two = await go()
  const lines = (two.record.activity ?? []).filter((x) => x.text.startsWith('연락 안 됨')).length
  check('MR-0 같은 결과를 두 번 저장해도 한 줄 — 둘째는 이미 적힌 것', one.kind === 'saved' && two.kind === 'already' && lines === 1, { one: one.kind, two: two.kind, lines })
  const p = (o: { date?: string; time?: string }) => apptPath('r1', 'missed', o)
  const when: [string, { date?: string; time?: string }][] = [
    ['새봄푸드 전화했는데 안 받아 이따 4시에 다시 걸게', { date: at7, time: '오후 4시' }],
    ['새봄푸드 전화했는데 안 받아 오후에 다시 걸게', { date: at7 }],
    ['새봄푸드 전화했는데 안 받아 30분 뒤에 다시 걸게', { date: at7, time: '오후 2시 반' }],
    ['새봄푸드 전화했는데 안 받아 내일 오후 3시에 다시 걸게', { date: '2026-09-08', time: '오후 3시' }],
  ]
  const wrong = when.filter(([t, o]) => say(t)?.path !== p(o)).map(([t]) => ({ t, got: say(t)?.path }))
  check('MR-2 다시 걸 때를 말한 그대로 — 이따 4시 · 오후에 · 30분 뒤 · 내일 오후 3시', wrong.length === 0, wrong)
  const todo = (t: string) => missedCallTodo(t, cs, {}, at7, 14 * 60)
  check('MR-3 약속 없는 곳도 같은 때 · 시켜 놓은 말("안 받으면 문자 보내") · 나중에 전화 온 것 · 못 건 것은 아니다',
    todo('한솔테크 전화했는데 안 받아 이따 4시에 다시 걸게')?.content === '오후 4시 한솔테크 다시 전화하기' && todo('한솔테크 전화했는데 안 받아 이따 4시에 다시 걸게')?.date === at7 &&
    todo('한솔테크 전화 안 받으면 문자 보내') === null && todo('한솔테크 전화했는데 안 받으시더니 나중에 전화 왔어') === null && todo('한솔테크 전화 못 했어') === null && open('새봄푸드 전화 안 받으면 문자 보내') === '',
    [todo('한솔테크 전화했는데 안 받아 이따 4시에 다시 걸게'), todo('한솔테크 전화 안 받으면 문자 보내')])
  check('MR-4 걸었는데 이야기를 못 한 것("전화했는데 통화 못 했어")은 안 받으신 쪽 · 때를 말했으면 그때',
    open('새봄푸드 전화했는데 통화 못 했어') === 'missed' && open('새봄푸드 안 받으셔서 통화를 못 했어') === 'missed' && todo('한솔테크 전화했는데 통화 못 했어')?.content === '한솔테크 다시 전화하기' &&
    todo('한솔테크 전화했는데 통화 못 했어 내일 다시 걸게')?.date === '2026-09-08' && todo('한솔테크 바빠서 통화 못 했어') === null,
    [open('새봄푸드 전화했는데 통화 못 했어'), open('새봄푸드 안 받으셔서 통화를 못 했어'), todo('한솔테크 전화했는데 통화 못 했어'), todo('한솔테크 전화했는데 통화 못 했어 내일 다시 걸게')])
}

// ------------- D-1136 약속에 없던 통화 -------------
{
  const CALL = '2026-09-05T02:10:00.000Z'
  const ahead = mk('k1', '한빛정밀', { status: 'active', nextAction: '중간 점검 방문 · 오후 2시', nextActionDueDate: '2026-09-09', employeeCount: '10' })
  const seen = { text: '통화', date: T, missId: '', call: CALL }
  check('CB1 약속에 없던 통화에는 두 가지만', apptOutcomes('통화', true).join() === 'done,missed')
  const p1 = withApptResult(ahead, input({ memo: '직원이 12명으로 늘었대요' }), { today: T, at: CALL, call: CALL })
  check('CB2 통화했어요 — 적어 둔 방문 약속은 그대로 · 들은 숫자는 적힌다', p1.next.nextAction === ahead.nextAction && p1.next.nextActionDueDate === '2026-09-09' && /12/.test(p1.next.employeeCount) && p1.journal?.entryType === 'call' && /^통화 — 했어요/.test(p1.journal.content), p1)
  check('CB3 활동 기록은 통화로 · 전화 단추를 누른 때', p1.next.activity?.some((a) => a.kind === 'appt' && a.text === '약속 · 9/5 통화 — 했어요' && a.at === CALL) === true, p1.next.activity)
  const p2 = withApptResult(ahead, input({ memo: '', next: { text: '방문 · 오전 10시', date: '2026-09-15' } }), { today: T, at: CALL, call: CALL })
  check('CB4 바꾸겠다고 고르면 그 날로', p2.next.nextActionDueDate === '2026-09-15' && p2.next.nextAction === '방문 · 오전 10시', p2.next.nextAction)
  const p3 = withApptResult(ahead, input({ outcome: 'missed' }), { today: T, at: CALL, call: CALL })
  check('CB5 안 받으셨어요 — 약속은 그대로 · 못 닿은 것만', p3.next.nextAction === ahead.nextAction && p3.next.nextActionDueDate === '2026-09-09' && p3.journal === null && missesOf(p3.next).n === 1 && /다음 약속은 그대로/.test(p3.done), p3)
  const bare = mk('k2', '새벽공방', { status: 'waiting', nextAction: '', nextActionDueDate: '' })
  const p4 = withApptResult(bare, input({ outcome: 'missed' }), { today: T, at: CALL, call: CALL })
  check('CB6 약속이 없던 업체면 다시 걸 날이 생긴다', p4.next.nextAction === '다시 전화' && p4.next.nextActionDueDate > T, [p4.next.nextAction, p4.next.nextActionDueDate])

  writeJson(STORAGE_KEYS.operationsClients, [ahead])
  writeJson(STORAGE_KEYS.opsJournalEntries, [])
  const go = (i: Partial<ApptInput>) => saveApptResult({ workspaceId: null, userId: null, clientId: 'k1', seen, input: input(i), today: T, at: '2026-09-05T02:30:00.000Z' })
  const [a, b] = await Promise.all([go({ memo: '대표님이 청년 2명 뽑으신대요' }), go({ memo: '대표님이 청년 2명 뽑으신대요' })])
  const now = (await listClients(null))[0]
  const notes = await listJournal(null)
  check('CB7 두 번 눌러도 한 번 — 둘째는 이미 적은 통화', a.kind === 'saved' && b.kind === 'already' && (now.activity ?? []).filter((x) => /통화 — 했어요/.test(x.text)).length === 1 && notes.length === 1, { a: a.kind, b: b.kind, n: notes.length, act: now.activity })
  if (a.kind === 'saved') await a.undo()
  const back = (await listClients(null))[0]
  check('CB8 되돌리면 그 통화만 — 약속은 그대로', !(back.activity ?? []).some((x) => /통화 — 했어요/.test(x.text)) && back.nextAction === ahead.nextAction && (await listJournal(null)).length === 0, back.activity)
  const miss = await go({ outcome: 'missed' })
  const again = await go({ outcome: 'missed' })
  check('CB9 안 받으신 것도 한 번만', miss.kind === 'saved' && again.kind === 'already' && missesOf((await listClients(null))[0]).n === 1, [miss.kind, again.kind])
}

// ------------- D-1136 세 번째 독립 검토 — 통화가 약속을 덮는 길 · 묻는 줄 -------------
{
  const CALL = '2026-09-05T02:10:00.000Z'
  const base = mk('k1', '한빛정밀', { status: 'active', representativeName: '김한빛', nextAction: '', nextActionDueDate: '' })
  const fresh = { ...base, nextAction: '공장 방문 · 오후 2시', nextActionDueDate: '2026-09-12' }
  const keep = { text: '', date: '' }
  const go = (i: Partial<ApptInput>, k = keep) => saveApptResult({ workspaceId: null, userId: null, clientId: 'k1', seen: { text: '통화', date: T, missId: '', call: CALL, keep: k }, input: input(i), today: T, at: '2026-09-05T02:30:00.000Z' })
  const put = () => {
    writeJson(STORAGE_KEYS.operationsClients, [fresh])
    writeJson(STORAGE_KEYS.opsJournalEntries, [])
  }
  const now = async () => (await listClients(null))[0]
  put()
  const m = await go({ outcome: 'missed', next: { text: '다시 전화', date: '2026-09-07' } })
  check('CB10 적는 사이 생긴 약속 — 안 받으셨어요 가 덮지 않는다', m.kind === 'saved' && (await now()).nextAction === fresh.nextAction && (await now()).nextActionDueDate === '2026-09-12' && missesOf(await now()).n === 1, [(await now()).nextAction])
  put()
  const d = await go({ memo: '9일에 다시 통화하기로', next: { text: '통화', date: '2026-09-09' } })
  check('CB11 사람이 새 날을 골랐으면 덮기 전에 묻는다(아직 저장 0)', d.kind === 'changed' && (await now()).nextAction === fresh.nextAction && (await listJournal(null)).length === 0, d.kind)
  const d2 = await go({ memo: '9일에 다시 통화하기로', next: { text: '통화', date: '2026-09-09' } }, { text: fresh.nextAction, date: fresh.nextActionDueDate })
  check('CB11b 보고 다시 누르면 그 날로', d2.kind === 'saved' && (await now()).nextActionDueDate === '2026-09-09', (await now()).nextActionDueDate)
  put()
  const w = await go({ memo: '자재값이 올랐다고' })
  check('CB11c 새 날을 안 골랐으면 약속은 그대로 두고 적는다', w.kind === 'saved' && (await now()).nextAction === fresh.nextAction && (await listJournal(null)).filter((e) => e.content.includes('자재값')).length === 1, [w.kind, (await now()).nextAction, (await listJournal(null)).map((e) => e.content)])

  const monthly = { ...base, nextAction: '정기 통화 · 오전 10시', nextActionDueDate: '2026-09-16' }
  const off = withApptResult(monthly, input({ memo: '급하게 여쭤보심' }), { today: T, at: CALL, call: CALL })
  check('CB12 앞날의 정기 통화는 오늘 통화로 사라지지 않는다', off.next.nextActionDueDate === '2026-09-16')
  const on = withApptResult(monthly, input({ memo: '이번 달 것 미리 함', wasIt: true }), { today: T, at: CALL, call: CALL })
  check('CB12b 그 통화였다고 켜면 비운다', on.next.nextAction === '' && on.next.nextActionDueDate === '')
  const yes = ['첫 통화', '다시 전화', '정기 통화', '전화하기', '김한빛 대표님과 통화', '한빛정밀 전화', '정책자금 전화 상담', '상담 통화', '안부 전화', '2차 전화 상담', '연락드리기'].filter((n) => !isPlainCall(n, base))
  const no = ['세무사와 통화', '서류 오면 연락드리기', '견적 보내고 전화', '콜라보 제안 정리', '미수금 전화', '경리 통화', '은행에 전화', '공장 방문', '제안서 보내기', '담당자 연락처 받기', '전화번호 확인'].filter((n) => isPlainCall(n, base))
  check('CB13 그 고객께 거는 통화로만 된 이름만', yes.length === 0 && no.length === 0, { yes, no })

  const night = withApptResult(base, input({ memo: '밤에 통화' }), { today: '2026-09-06', at: '2026-09-05T14:50:00.000Z', call: '2026-09-05T14:50:00.000Z' })
  check('CB14 자정 뒤에 적어도 전화한 날로', night.journal?.entryDate === '2026-09-05' && /9\/5 통화/.test(night.next.activity?.[0]?.text ?? ''), [night.journal?.entryDate, night.next.activity?.[0]?.text])

  // 이 기기의 통화 기억
  const t0 = 1_800_000_000_000
  const sec = (n: number) => t0 + n * 1000
  const box = new Map<string, string>()
  const shim = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) }
  const had = (globalThis as { localStorage?: unknown }).localStorage
  Object.defineProperty(globalThis, 'localStorage', { value: shim, configurable: true, writable: true })
  noteCall('a', sec(0))
  markLeft(sec(2))
  check('CB15 3초 만에 돌아왔으면 묻지 않고 · 나중에도 묻지 않는다', callToAsk(sec(3)) === null && callToAsk(sec(600)) === null)
  noteCall('a', sec(0))
  markLeft(sec(300))
  check('CB15b 전화 앱이 없는 PC — 한참 뒤 탭을 바꾼 것은 통화가 아니다', callToAsk(sec(400)) === null)
  localStorage.removeItem('axmvp.call')
  noteCall('a', sec(0))
  markLeft(sec(1))
  noteCall('b', sec(120))
  markLeft(sec(121))
  check('CB16 이어서 건 두 통화는 하나씩(방금 것부터)', callToAsk(sec(300))?.id === 'b')
  const real = Date.now
  Date.now = () => sec(310)
  dropCall('b')
  check('CB16b 하나를 적으면 남은 하나', callToAsk(sec(310))?.id === 'a')
  Date.now = real
  check('CB17 두 시간이 지나면 잊는다', callToAsk(sec(3 * 3600)) === null)
  holdCall('a', sec(400))
  check('CB17b 적다 만 말이 있으면 그날은 남는다', callToAsk(sec(3 * 3600))?.id === 'a' && callToAsk(sec(30 * 3600)) === null)
  // 다시 걸어도 적다 만 말이 있던 통화는 바로 물을 수 있다(금방 돌아와도 잊지 않는다)
  noteCall('a', sec(3600))
  markLeft(sec(3601))
  const re = callToAsk(sec(3603))
  check('CB18 같은 고객께 다시 걸어도 적던 말을 잇는다', re?.id === 'a' && re.held === true && re.at === sec(3600), re)
  for (const [i, id] of ['c', 'd', 'e', 'f', 'g'].entries()) {
    noteCall(id, sec(3700 + i * 60))
    markLeft(sec(3701 + i * 60))
  }
  check('CB18b 여러 곳에 더 걸어도 밀려나지 않는다', (JSON.parse(box.get('axmvp.call') ?? '[]') as { id: string }[]).map((x) => x.id).join('') === 'gfeda', box.get('axmvp.call'))
  check('CB19 오전 급한 전화는 오후 3시 통화를 끝내지 않는다', !dueByCall('2026-09-06', '정기 통화 · 오후 3시', '2026-09-06', 10 * 60))
  check('CB19b 한 시간 안이면 그 약속 · 지났어도 · 시각이 없어도', dueByCall('2026-09-06', '정기 통화 · 오후 3시', '2026-09-06', 14 * 60 + 5) && dueByCall('2026-09-06', '정기 통화 · 오후 3시', '2026-09-06', 17 * 60) && dueByCall('2026-09-06', '정기 통화', '2026-09-06', 9 * 60) && dueByCall('2026-09-04', '정기 통화 · 오후 3시', '2026-09-06', 9 * 60))
  check('CB19c 어제 밤 전화가 오늘 통화를 끝내지 않는다', !dueByCall('2026-09-06', '정기 통화', '2026-09-05', 23 * 60))
  Object.defineProperty(globalThis, 'localStorage', { value: had, configurable: true, writable: true })
}

console.log(`\napptResult: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
