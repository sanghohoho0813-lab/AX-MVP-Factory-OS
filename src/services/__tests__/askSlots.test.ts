/* D-1138 만날 날 여쭙기 — 내 일정에서 비어 있는 때만 · 두 분께 같은 때를 말하지 않음 · 고르신 때가 다음 약속으로 · 여쭌 것은 안내 열쇠 하나에 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { awayDays, clashOf, heldWord, lastSlotsAsked, pickSlots, slotChoices, slotKey, slotRows, slotSetNotice, slotSetText, slotText, slotsAskedLine, slotsDue, slotsNotice, slotsText, slotsWaiting, withSlotPicked, withSlotsClosed, type SlotWorld } from '../askSlots'
import { normalizeClientOps } from '../clientOpsService'
import { withNextAction } from '../clientOpsNextAction'
import { buildDecisions } from '../decisions'
import { journalReview, reviewPeriod } from '../journalReview'
import { withNoticeSent } from '../outbound'
import { planCommand } from '../command/router'
import { spansIn } from '../freeTime'
import { todoClock } from '../notify/notifyPlan'

let pass = 0
let fail = 0
const check = (n: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log(`FAIL  ${n}`, got === undefined ? '' : JSON.stringify(got))
  }
}
/** 2027-01-05 는 화요일 */
const T = '2027-01-05'
const at = (d: string) => `${d}T03:00:00.000Z`
const mk = (o: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '새봄푸드', representativeName: '박은영', contactPhone: '010-1111-2222', businessAddress: '충북 청주시 흥덕구 직지대로 1', status: 'active', createdAt: at('2026-01-01'), updatedAt: at('2026-01-01'), ...o }) as ClientOpsRecord
const todo = (content: string, dueDate: string, o: Partial<JournalEntry> = {}): JournalEntry => ({ id: `t-${content}-${dueDate}`, workspaceId: null, authorUserId: null, clientId: null, entryType: 'follow_up', content, entryDate: T, dueDate, completed: false, completedAt: null, pinned: false, createdAt: at(T), updatedAt: at(T), ...o }) as unknown as JournalEntry
const world = (o: Partial<SlotWorld> = {}): SlotWorld => ({ entries: [], clients: [mk()], offDays: new Map(), today: T, nowMin: 600, ...o })

/* AS1 고르기 */
{
  const r = mk()
  const free = pickSlots(r, 'v', world())
  check('AS1 찾아뵙기 — 모레부터 사흘 · 날마다 하나 · 오전과 오후가 섞인다', free.length === 3 && free[0].date >= '2027-01-07' && new Set(free.map((s) => s.date)).size === 3 && free.some((s) => s.at < 720) && free.some((s) => s.at >= 720), free)
  check('AS1b 통화는 내일부터', pickSlots(r, 'c', world())[0].date === '2027-01-06', pickSlots(r, 'c', world()))
  check('AS1c 주말은 없다', slotChoices(r, 'v', world()).every((s) => ![0, 6].includes(new Date(`${s.date}T00:00:00Z`).getUTCDay())))
  const feb = world({ today: '2027-02-04' })
  check('AS1d 설 연휴(2/6 ~ 2/9)에는 여쭙지 않는다', slotChoices(r, 'v', feb).every((s) => !['2027-02-08', '2027-02-09'].includes(s.date)), slotChoices(r, 'v', feb).slice(0, 5))
  const off = world({ offDays: new Map([['2027-01-07', '회사 쉬는 날']]), entries: [todo('제주 출장', '2027-01-08')] })
  check('AS2 일정에 적은 쉬는 날 · 출장 적은 날은 뺀다', slotChoices(r, 'v', off).every((s) => s.date !== '2027-01-07' && s.date !== '2027-01-08'), slotChoices(r, 'v', off).slice(0, 4))
  check('AS2b 까닭을 보여 준다', clashOf({ date: '2027-01-07', at: 600 }, 'v', off, 'c1').includes('회사 쉬는 날') && clashOf({ date: '2027-01-08', at: 600 }, 'v', off, 'c1').includes('제주 출장'), [clashOf({ date: '2027-01-07', at: 600 }, 'v', off, 'c1'), clashOf({ date: '2027-01-08', at: 600 }, 'v', off, 'c1')])
  check('AS2c 끝낸 출장은 막지 않는다', slotChoices(r, 'v', world({ entries: [todo('제주 출장', '2027-01-08', { completed: true })] })).some((s) => s.date === '2027-01-08'))
}

/* AS3 잡힌 일 */
{
  const r = mk()
  const other = mk({ id: 'c2', companyName: '한솔정밀', businessAddress: '부산 해운대구 1', nextAction: '방문 · 오후 2시', nextActionDueDate: '2027-01-07' })
  const w = world({ clients: [r, other] })
  const on7 = slotChoices(r, 'v', w).filter((s) => s.date === '2027-01-07').map((s) => s.at)
  check('AS3 다른 업체 방문(오후 2시) 앞뒤 한 시간은 오가는 시간으로 비운다', on7.length > 0 && on7.every((a) => a + 60 <= 780 || a >= 960), on7)
  const call = slotChoices(r, 'c', world({ entries: [todo('오전 10시 세무사 통화', '2027-01-06')] })).filter((s) => s.date === '2027-01-06').map((s) => s.at)
  check('AS3b 통화끼리는 바로 이어도 된다', !call.includes(600) && call.includes(660), call)
  check('AS3c 이 업체의 예전 약속은 막지 않는다(날을 다시 정하는 중)', slotChoices(mk({ nextAction: '방문 · 오전 10시', nextActionDueDate: '2027-01-07' }), 'v', world({ clients: [mk({ nextAction: '방문 · 오전 10시', nextActionDueDate: '2027-01-07' })] })).some((s) => s.date === '2027-01-07' && s.at === 600))
  const long = slotChoices(r, 'm', world({ entries: [todo('오전 9시~12시 교육', '2027-01-07')] })).filter((s) => s.date === '2027-01-07').map((s) => s.at)
  check('AS3d 끝 시각을 적은 일은 끝날 때까지', long.every((a) => a >= 780), long)
}

/* AS4 두 분께 같은 때를 말하지 않는다 */
{
  const r = mk()
  const first = pickSlots(r, 'v', world())
  const asked = withNoticeSent(mk({ id: 'c2', companyName: '한솔정밀' }), slotsNotice(mk({ id: 'c2', companyName: '한솔정밀' }), 'v', first, 'x', T), T).record
  const w = world({ clients: [r, asked] })
  const second = pickSlots(r, 'v', w)
  check('AS4 다른 고객께 여쭙고 기다리는 때는 뺀다', second.length === 3 && second.every((s) => !first.some((f) => f.date === s.date && Math.abs(f.at - s.at) < 120)), { first, second })
  check('AS4b 왜 걸리는지는 내 화면에만', clashOf(first[0], 'v', w, 'c1').includes('한솔정밀에 여쭌 때'), clashOf(first[0], 'v', w, 'c1'))
  const settled = withSlotsClosed(asked, lastSlotsAsked(asked, T)!.id, 'yes', at(T))
  check('AS4c 그쪽이 정해지면 다시 비어 있는 때', pickSlots(r, 'v', world({ clients: [r, settled] })).some((s) => first.some((f) => f.date === s.date && f.at === s.at)))
}

/* AS5 가는 김에 */
{
  const r = mk()
  const near = mk({ id: 'c2', companyName: '한솔정밀', businessAddress: '충북 청주시 흥덕구 공단로 9', nextAction: '방문 · 오전 10시', nextActionDueDate: '2027-01-14' })
  const got = pickSlots(r, 'v', world({ clients: [r, near] }))
  check('AS5 그 근처에 가는 날이 있으면 그날을 넣는다', got.some((s) => s.date === '2027-01-14' && s.near === '한솔정밀'), got)
  check('AS5b 고객 글에는 그 까닭 · 다른 고객 이름이 없다', !slotsText(r, 'v', got).includes('한솔') && !slotsText(r, 'v', got).includes('근처'))
  check('AS5c 통화에는 따지지 않는다', pickSlots(r, 'c', world({ clients: [r, near] })).every((s) => !s.near))
}

/* AS6 글 */
{
  const r = mk()
  const s = [{ date: '2027-01-07', at: 600 }, { date: '2027-01-08', at: 870 }]
  const text = slotsText(r, 'v', s, { sender: '나은컨설팅 강하람', about: '벤처인증 서류 확인' })
  check('AS6 번호 · 날짜 · 시각 · 내 이름', text.includes('1. 1월 7일(목) 오전 10시') && text.includes('2. 1월 8일(금) 오후 2시 반') && text.includes('나은컨설팅 강하람입니다') && text.includes('말씀드릴 것: 벤처인증 서류 확인') && text.includes('편하신 번호 하나만'), text)
  check('AS6b 하나뿐이면 번호를 안 붙인다', !/^1\. /m.test(slotsText(r, 'c', [s[0]])) && slotsText(r, 'c', [s[0]]).includes('괜찮으신지'))
  check('AS6c 다시 여쭐 때는 다른 글', slotsText(r, 'v', s, { again: true }) !== slotsText(r, 'v', s) && slotsText(r, 'v', s, { again: true }).includes('다시 여쭙니다'))
  check('AS6d 확인 글 — 반으로 끝나는 시각도 맞는 조사', slotSetText(r, 'v', s[1], '').includes('1월 8일(금) 오후 2시 반으로 적어') && slotSetText(r, 'v', s[0], '').includes('오전 10시로 적어') && slotSetText(r, 'c', s[0], '').includes('전화드리겠습니다'), slotSetText(r, 'v', s[1], ''))
}

/* AS7 여쭌 것 읽기 */
{
  const r = mk()
  const s = pickSlots(r, 'v', world())
  const n = slotsNotice(r, 'v', s, 'x', T)
  const { record: sent, undo } = withNoticeSent(r, n, T)
  const read = normalizeClientOps(JSON.parse(JSON.stringify(sent))) as ClientOpsRecord
  const a = lastSlotsAsked(read, T)
  check('AS7 저장했다 읽어도 여쭌 때 그대로', a?.kind === 'v' && JSON.stringify(a.slots) === JSON.stringify(s.map(({ date, at: m }) => ({ date, at: m }))) && !a.closed && a.times === 1, a)
  check('AS7b 기다리는 중', slotsWaiting(read, T) !== null && slotsAskedLine(read, '2027-01-07') === '1/5에 만날 날을 여쭸어요 · 2일째', slotsAskedLine(read, '2027-01-07'))
  check('AS7c 되돌리면 안 여쭌 것', lastSlotsAsked(undo(sent), T) === null)
  const again = slotsNotice(read, 'v', s.slice(1), 'y', T)
  check('AS7d 같은 날 다른 때로 다시 여쭈면 새 줄이 가장 최근', again.mark.type === 'notice' && /@2\.v\./.test(again.mark.id) && lastSlotsAsked(withNoticeSent(read, again, T).record, T)?.slots.length === 2, again.mark)
  check('AS7e 같은 글을 또 눌러도 한 번', slotsNotice(read, 'v', s, 'x', T).mark.type === 'notice' && JSON.stringify(slotsNotice(read, 'v', s, 'x', T).mark) === JSON.stringify(n.mark))
  check('AS7f 번호는 그대로 · 지난 때는 지난 것으로', JSON.stringify(slotRows(a!, s[1].date, 0).map((x) => [x.no, x.past])) === JSON.stringify([[1, true], [2, false], [3, false]]), slotRows(a!, s[1].date, 0))
  check('AS7g 한 달 반이 지나면 잊는다', lastSlotsAsked(read, '2027-02-25') === null)
  const bad = mk({ notices: { 'slots:2027-01-05@v.9913991299': T, 'slots:2027-01-05@v.2701071000+2701081400': T } })
  check('AS7h 없는 날짜는 읽지 않는다', lastSlotsAsked(bad, T)?.slots.length === 2, lastSlotsAsked(bad, T))
  check('AS7i 열쇠 꼴', slotKey({ date: '2027-01-07', at: 870 }) === '2701071430')
}

/* AS8 고르신 때 → 다음 약속 */
{
  const r = mk()
  const s = pickSlots(r, 'v', world())
  const sent = withNoticeSent(r, slotsNotice(r, 'v', s, 'x', T), T).record
  const a = lastSlotsAsked(sent, T)
  const done = withSlotPicked(sent, a, 'v', s[1], at('2027-01-06'))
  check('AS8 고르신 때가 다음 약속', done.nextAction === `방문 · ${slotText(s[1]).split(') ')[1]}` && done.nextActionDueDate === s[1].date, [done.nextAction, done.nextActionDueDate])
  check('AS8b 더 기다리지 않는다', slotsWaiting(done, T) === null && lastSlotsAsked(done, T)?.closed === true)
  const pre = mk({ status: 'waiting', sales: { stage: 'lead', source: '', referrer: '', interests: [], meetings: [], history: [], concern: '', movedAt: at('2027-01-01') } })
  check('AS8c 잠재고객의 첫 만남이면 1차 미팅 예정으로', withSlotPicked(pre, null, 'v', s[1], at(T)).sales?.stage === 'm1sched', withSlotPicked(pre, null, 'v', s[1], at(T)).sales?.stage)
  check('AS8d 통화는 단계를 옮기지 않는다', withSlotPicked(pre, null, 'c', s[1], at(T)).sales?.stage === 'lead')
  const byHand = { ...sent, nextAction: '미팅 · 오후 3시', nextActionDueDate: '2027-01-20' }
  check('AS8e 손으로 약속을 적어도 기다림이 끝난다', slotsWaiting(byHand, T) === null)
  check('AS8f 내일 약속의 확인 글은 전날 안내를 드린 것과 같다', JSON.stringify(slotSetNotice(r, { date: '2027-01-06', at: 600 }, 'x', T).mark).includes('meet:2027-01-06') && JSON.stringify(slotSetNotice(r, s[1], 'x', T).mark).includes('slots:2027-01-05@ok.'))
  const okSent = withNoticeSent(done, slotSetNotice(done, s[1], 'x', T), T).record
  check('AS8h 적혀 있던 것은 말없이 덮지 않는다 — 날짜 없는 할 일 · 지난 약속도', heldWord(mk({ nextAction: '견적서 보내기' }), T) === '견적서 보내기' && heldWord(mk({ nextAction: '방문 · 오후 2시', nextActionDueDate: '2027-01-03' }), T).includes('지난 약속') && heldWord(mk(), T) === '', heldWord(mk({ nextAction: '방문 · 오후 2시', nextActionDueDate: '2027-01-03' }), T))
  check('AS8g 확인 글은 여쭌 것으로 세지 않는다', lastSlotsAsked(okSent, T)?.slots.length === 3)
}

/* AS9 확인할 것 · 주간 돌아보기 */
{
  const r = mk()
  const s = pickSlots(r, 'v', world())
  const sent = withNoticeSent(r, slotsNotice(r, 'v', s, 'x', T), T).record
  check('AS9 이틀 전에는 묻지 않는다', slotsDue(sent, '2027-01-06') === null && slotsDue(sent, '2027-01-07') !== null)
  const ds = buildDecisions(sent, '2027-01-07', [])
  const d = ds.find((x) => x.id.startsWith('ask:slots:'))
  check('AS9b 이틀째 확인할 것에 한 줄 → 그 창으로', !!d && d.title.includes('만날 날 답이 왔나요') && d.yesPath?.endsWith('?slots=1') === true, ds.map((x) => x.title))
  check('AS9c 기다리는 동안 「다음 약속이 없어요」 를 같이 묻지 않는다', !ds.some((x) => x.id.startsWith('next:empty')), ds.map((x) => x.id))
  check('AS9d 여쭌 적이 없으면 「만날 날 여쭙기」 로 가는 길', buildDecisions(r, '2027-01-07', []).find((x) => x.id.startsWith('next:empty'))?.openPath?.endsWith('?slots=1') === true)
  const past = buildDecisions(sent, '2027-01-20', []).find((x) => x.id.startsWith('ask:slots:'))
  check('AS9e 여쭌 날이 다 지나면 다시 여쭐지', past?.title.includes('모두 지났어요') === true && past.yesLabel === '다시 여쭙기', past?.title)
  let three = sent
  for (const on of ['2027-01-07', '2027-01-09']) three = withNoticeSent(three, slotsNotice(three, 'v', s, 'x', on), on).record
  check('AS9f 세 번 여쭸으면 전화를 권한다', lastSlotsAsked(three, '2027-01-11')?.times === 3 && slotsDue(three, '2027-01-11')?.call === true, lastSlotsAsked(three, '2027-01-11'))
  const talk = [{ ...todo('통화 — 자료 보내 드리기로', '2027-01-05'), entryType: 'call', dueDate: null, clientId: 'c1', completed: false } as unknown as JournalEntry]
  const week = (c: ClientOpsRecord) => journalReview(talk, [c], '2027-01-05', reviewPeriod('this', '2027-01-05')).loose.length
  check('AS9g 주간 돌아보기 — 여쭙고 기다리는 곳은 비어 있는 곳이 아니다', week(r) === 1 && week(sent) === 0, [week(r), week(sent)])
  check('AS9h 보관한 · 이탈한 곳은 기다리지 않고, 계약이 끝난 고객께 여쭌 것은 기다린다', slotsWaiting({ ...sent, status: 'completed' }, T) !== null && slotsWaiting({ ...sent, archivedAt: at(T) }, T) === null && slotsWaiting({ ...sent, sales: { ...sent.sales, stage: 'lost' } } as never, T) === null)
  // [아직] 은 영영 아님이 아니다 — 사흘 뒤 다시 · 여쭌 때가 다 지나면 따로
  const no = (r0: ClientOpsRecord, id: string, on: string) => ({ ...r0, decided: { ...(r0.decided ?? {}), [id]: { a: 'no' as const, at: at(on) } } })
  const ids = (r0: ClientOpsRecord, on: string) => buildDecisions(r0, on, []).map((x) => x.id).filter((x) => x.startsWith('ask:slots:'))
  const first = ids(sent, '2027-01-07')[0]
  const still = no(sent, first, '2027-01-07')
  check('AS9i [아직] 뒤 이틀은 조용 · 사흘 뒤 다시', ids(still, '2027-01-09').length === 0 && ids(still, '2027-01-10').length === 1 && ids(still, '2027-01-10')[0] !== first, [ids(still, '2027-01-09'), ids(still, '2027-01-10')])
  check('AS9j 여쭌 때가 모두 지나면 [아직] 이었어도 한 번 더', ids(still, '2027-01-14').some((x) => x.endsWith(':past')), ids(still, '2027-01-14'))
  const passed = no(still, ids(still, '2027-01-14')[0], '2027-01-14')
  check('AS9k 거기에도 [아직] 이면 더 묻지 않고, 한참 뒤에는 「다음 약속이 없어요」 로 돌아간다', ids(passed, '2027-01-20').length === 0 && buildDecisions(passed, '2027-02-05', []).some((x) => x.id.startsWith('next:empty')), buildDecisions(passed, '2027-02-05', []).map((x) => x.id))
}

/* AS11 비어 있지 않은 때를 비었다고 하지 않는다(독립 검토에서 나온 글 그대로) */
{
  const r = mk()
  const at7 = (text: string, kind: 'v' | 'm' | 'c' = 'm') => slotChoices(r, kind, world({ entries: [todo(text, '2027-01-07')] })).filter((s) => s.date === '2027-01-07').map((s) => s.at)
  for (const t of ['오전 9시 부산 출장', '오전 7시 KTX 부산 출장', '2박 3일 제주', '오전 10시 민방위', '오후 반차']) check(`AS11 '${t}' — 그날은 내밀지 않는다`, at7(t).length === 0, at7(t))
  const busyTo = (t: string, from: number, to: number) => check(`AS11b '${t}' — ${from / 60}시부터 ${to / 60}시까지는 안 비었다`, at7(t, 'c').every((a) => a + 60 <= from || a >= to), at7(t, 'c'))
  busyTo('오전 10시부터 오후 5시까지 세미나', 600, 1020)
  busyTo('오후 2시부터 4시까지 교육', 840, 960)
  busyTo('14:00~16:00 교육', 840, 960)
  busyTo('14시-16시 교육', 840, 960)
  busyTo('오후 2시-5시 교육', 840, 1020)
  busyTo('오후 2~4시 교육', 840, 960)
  busyTo('오후 2시~4시 교육', 840, 960)
  busyTo('오후 2시 교육 3시간', 840, 1020)
  busyTo('회의 오후 2시', 840, 900)
  busyTo('세미나 오후 2시', 840, 900)
  busyTo('미팅 14:00', 840, 900)
  busyTo('정오 점심 약속', 720, 780)
  busyTo('오후 2:30 미팅', 870, 930)
  busyTo('2:30 미팅', 870, 930)
  busyTo('오후 2:30~4:00 교육', 870, 960)
  busyTo('3시부터 두 시간 회의', 900, 1020)
  busyTo('2시 한솔 통화 3시 다움 통화', 840, 960)
  check("AS11j 범위의 끝을 또 다른 일로 세지 않는다", at7('오후 2시~4시 통화', 'c').includes(960), at7('오후 2시~4시 통화', 'c'))
  const trip = (text: string, due: string, d: string) => slotChoices(r, 'm', world({ entries: [todo(text, due)] })).every((s) => s.date !== d)
  check('AS11c 한 줄에 적은 여러 날 출장 — 걸친 날 모두', ['2027-01-07', '2027-01-08'].every((d) => trip('부산 출장 1/6~1/8', '2027-01-06', d)) && !trip('부산 출장 1/6~1/8', '2027-01-06', '2027-01-11'))
  check('AS11d 2박 3일 · 사흘 동안 · 6~8일', trip('2박 3일 제주', '2027-01-06', '2027-01-08') && trip('3일간 휴가', '2027-01-06', '2027-01-08') && trip('6~8일 휴가', '2027-01-06', '2027-01-08') && trip('1월 6일부터 8일까지 휴가', '2027-01-06', '2027-01-07'))
  check('AS11e 해를 넘기는 출장', JSON.stringify(awayDays('출장 12/30~1/2', '2026-12-30')) === '["2026-12-30","2027-01-02"]', awayDays('출장 12/30~1/2', '2026-12-30'))
  const other = (nextAction: string, d = '2027-01-07') => slotChoices(r, 'c', world({ clients: [r, mk({ id: 'c2', companyName: '한솔정밀', nextAction, nextActionDueDate: '2027-01-07' })] })).filter((s) => s.date === d).map((s) => s.at)
  check('AS11f 다른 업체 약속의 끝 시각', other('실사 · 오전 10시 ~ 오후 5시').every((a) => a >= 1020), other('실사 · 오전 10시 ~ 오후 5시'))
  const w = world({ clients: [r, mk({ id: 'c2', companyName: '한솔정밀', nextAction: '부산 공장 실사', nextActionDueDate: '2027-01-07' })] })
  check('AS11g 몇 시인지 안 적은 약속이 있는 날은 저절로 고르지 않고, 고르면 그렇다고', pickSlots(r, 'm', w).every((s) => s.date !== '2027-01-07') && clashOf({ date: '2027-01-07', at: 600 }, 'm', w, 'c1').includes('몇 시인지 안 적은'), [pickSlots(r, 'm', w), clashOf({ date: '2027-01-07', at: 600 }, 'm', w, 'c1')])
  check('AS11h 책상에서 하는 일은 막지 않는다', ['미팅 자료 만들기', '제안서 쓰기', '휴가 신청', '방문 일정 잡기', '출장비 정리'].every((t) => at7(t).length > 0), ['미팅 자료 만들기', '제안서 쓰기', '휴가 신청', '방문 일정 잡기', '출장비 정리'].map((t) => at7(t)))
  const all = Array.from({ length: 21 }, (_, i) => mk({ id: `x${i}`, companyName: `회사${i}`, nextAction: '방문', nextActionDueDate: new Date(Date.parse('2027-01-06T00:00:00Z') + i * 86_400_000).toISOString().slice(0, 10) }))
  check('AS11i 날마다 시각 없는 약속이 있으면 — 비워 두지 않고 골라 주되 까닭을 보인다', pickSlots(r, 'm', world({ clients: [r, ...all] })).length === 3)
}

/* AS12 날이 정해졌거나 만나고 온 뒤 */
{
  const r = mk()
  const s = pickSlots(r, 'v', world())
  const sent = withNoticeSent(r, slotsNotice(r, 'v', s, 'x', T), T, at(T)).record
  const byHand = withNextAction(sent, '방문 · 오전 10시', '2027-01-08', { at: at('2027-01-06') })
  const met = { ...byHand, nextAction: '', nextActionDueDate: '', activity: [{ id: 'm1', kind: 'appt' as const, text: '약속 · 1/8 방문 — 했어요', serviceKey: null, at: at('2027-01-08') }, ...byHand.activity] }
  check('AS12 손으로 정하고 만나고 온 뒤 되살아나지 않는다', slotsWaiting(byHand, '2027-01-06') === null && slotsWaiting(met, '2027-01-09') === null && slotsAskedLine(met, '2027-01-09') === '')
  check('AS12b 지난 약속의 결과를 아직 안 남겼어도', slotsWaiting(byHand, '2027-01-12') === null)
  const work = withNextAction(sent, '견적서 검토', '2027-01-20', { at: at('2027-01-06') })
  check('AS12c 내 할 일을 적은 것은 날이 정해진 것이 아니다', slotsWaiting(work, '2027-01-07') !== null && slotsDue(work, '2027-01-07') !== null)
  const had = withNextAction(mk(), '방문 · 오후 2시', '2027-01-14', { at: at('2027-01-04') })
  const moved = withNoticeSent(had, slotsNotice(had, 'v', s, 'x', T), T, at(T)).record
  check('AS12d 적어 둔 약속을 옮기려고 여쭌 것은 기다린다', slotsWaiting(moved, '2027-01-07') !== null, slotsWaiting(moved, '2027-01-07'))
  check('AS12e 그 뒤 새 날로 적으면 끝', slotsWaiting(withNextAction(moved, '방문 · 오전 10시', '2027-01-11', { at: at('2027-01-06') }), '2027-01-07') === null)
  // 어느 길로 적힌 약속이든(옮겼어요 · 안 받으심 · 1차 미팅 날짜만) — 여쭐 때 이미 있던 것이면 기다린다
  const other = { ...mk(), nextAction: '첫 통화', nextActionDueDate: '2027-01-07', activity: [{ id: 'x0', kind: 'profile' as const, text: '연락 안 됨 · 첫 통화 — 안 받으심 · 다시 1/7', serviceKey: null, at: at('2027-01-05') }] } as ClientOpsRecord
  const asked = withNoticeSent(other, slotsNotice(other, 'c', s, 'x', T), T, at(T)).record
  check('AS12i 전부터 있던 약속은 어느 길로 적혔든 기다린다', slotsWaiting(asked, '2027-01-06') !== null && /~270107$/.test(lastSlotsAsked(asked, '2027-01-06')?.id ?? ''), lastSlotsAsked(asked, '2027-01-06'))
  const missed = { ...sent, nextAction: '정기 통화', nextActionDueDate: '2027-01-08', activity: [{ id: 'x1', kind: 'profile' as const, text: '연락 안 됨 · 정기 통화 — 안 받으심', serviceKey: null, at: at('2027-01-06') }, ...sent.activity] }
  check('AS12j 그 뒤 전화를 안 받으셔서 적은 다시 걸 날은 정해진 날이 아니다', slotsWaiting(missed, '2027-01-07') !== null)
  check('AS12k 저장했다 읽어도 열쇠가 남는다', normalizeClientOps(JSON.parse(JSON.stringify(asked))).notices?.[lastSlotsAsked(asked, '2027-01-06')?.id ?? ''] === T)
  const call = { ...sent, activity: [{ id: 'm2', kind: 'appt' as const, text: '약속 · 1/6 통화 — 했어요', serviceKey: null, at: at('2027-01-06') }, ...sent.activity] }
  check('AS12f 통화하고 온 뒤에도', slotsWaiting(call, '2027-01-07') === null)
  const task = { ...sent, activity: [{ id: 'm3', kind: 'appt' as const, text: '약속 · 1/6 견적서 보내기 — 했어요', serviceKey: null, at: at('2027-01-06') }, ...sent.activity] }
  check('AS12g 혼자 하는 일을 끝낸 것은 아니다', slotsWaiting(task, '2027-01-07') !== null)
  const again = withNoticeSent(met, slotsNotice(met, 'v', s, 'x', '2027-02-01'), '2027-02-01', at('2027-02-01')).record
  check('AS12h 만난 뒤 새로 여쭈면 다시 첫 번째', lastSlotsAsked(again, '2027-02-02')?.times === 1, lastSlotsAsked(again, '2027-02-02'))
  const twice = pickSlots(mk({ id: 'c9' }), 'v', world({ clients: [mk({ id: 'c9' }), work] }))
  check('AS12i 할 일이 적힌 고객께 여쭌 때도 다른 분께 내밀지 않는다', twice.every((x) => !s.some((y) => x.date === y.date && Math.abs(x.at - y.at) < 120)), { s, twice })
}

/* AS10 말 */
{
  const names = [{ id: 'c1', companyName: '새봄푸드' }]
  const go = (t: string) => {
    const p = planCommand(t, { today: T, nowMin: 600, clients: names } as never)
    return JSON.stringify(p ?? '').includes('slots=1')
  }
  const yes = ['새봄푸드 만날 날 여쭤봐 줘', '새봄푸드 언제 만날지 물어볼 글 써 줘', '새봄푸드 미팅 날짜 여쭤볼 글', '새봄푸드 뵐 날 여쭙기', '새봄푸드 언제 시간 되시는지 여쭤봐 줘', '새봄푸드 약속 시간 물어보는 문자', '새봄푸드 편한 시간 물어봐 줘', '새봄푸드 언제 볼 수 있는지 물어봐 줘', '새봄푸드 편하신 때 여쭤봐 줘']
  const no = ['새봄푸드 미팅 언제야', '새봄푸드 미팅 날짜 여쭤봐야 돼', '새봄푸드 만날 날 여쭤보라고 내일 알려 줘', '새봄푸드 다음 약속 뭐야', '내일 시간 돼?', '새봄푸드 만날 때 여쭤볼 것 정리해 줘', '새봄푸드 방문할 때 물어볼 질문 뽑아 줘', '새봄푸드 미팅할 때 여쭤볼 내용 보여 줘', '새봄푸드 통화할 때 물어볼 것 알려 줘', '새봄푸드 결산 볼 때 여쭤볼 질문 써 줘', '새봄푸드 서류 볼 시간 물어봐 줘', '새봄푸드 만날 날 여쭤봐 달라고 내일 알려 줘', '새봄푸드 약속 날짜 여쭤봤는지 확인해 줘']
  const how = (t: string) => JSON.stringify(planCommand(t, { today: T, nowMin: 600, clients: names } as never) ?? '').includes('fn-ask-slots')
  for (const t of ['첫 방문 때 뭐 물어보면 돼', '미팅 전에 물어보는 법 알려 줘', '미팅 가서 물어보려면 뭐 준비해']) check(`AS10b 하는 법 안내가 가로채지 않는다 '${t}'`, !how(t))
  check('AS10c 만날 날을 여쭙는 법은 안내로', how('고객한테 만날 날 여쭤보는 법 알려 줘'))
  for (const t of yes) check(`AS10 '${t}'`, go(t))
  for (const t of no) check(`AS10 아니다 '${t}'`, !go(t))
}

/* AS13 — 여섯 번째 독립 검토에서 나온 글(시각 · 출장 · 휴가) */
{
  const T: [string, string][] = [
    ['오전 10시 한빛 미팅, 오후 2시~4시 노무 교육', '10:00-11:00 14:00-16:00'],
    ['10시 한빛 미팅, 2~4시 교육', '10:00-11:00 14:00-16:00'],
    ['10시~11시 한빛, 2시~4시 가람', '10:00-11:00 14:00-16:00'],
    ['미팅 오전 10시, 공장 견학 오후 2시~5시', '10:00-11:00 14:00-17:00'],
    ['7:30 조찬 포럼', '07:30-08:30'],
    ['6:50 KTX 대전', '06:50-07:50'],
    ['7:00 조찬 간담회', '07:00-08:00'],
    ['5:30 공항 출발', '05:30-06:30'],
    ['7시 반 조찬 모임', '07:30-08:30'],
    ['2:30 미팅', '14:30-15:30'],
    ['6:30 저녁 식사', '18:30-19:30'],
    ['7시 회식', '19:00-20:00'],
    ['오후 2시 줌 강의 1시간 30분', '14:00-15:30'],
    ['오후 2시 교육 2시간 30분', '14:00-16:30'],
    ['10:30 줌 90분', '10:30-12:00'],
    ['오후 1시 컨설팅 1.5시간', '13:00-14:30'],
    ['오후 2시 한빛 미팅 오후 3시 가람 미팅', '14:00-15:00 15:00-16:00'],
    ['오후 3시 한빛 방문 / 오전 10시 가람 통화', '15:00-16:00 10:00-11:00'],
    ['한빛 10시, 가람 오후 2시', '10:00-11:00 14:00-15:00'],
    ['오후 2시 한빛, 오후 2시 반 가람', '14:00-15:00 14:30-15:30'],
    ['2시30 가람정밀 미팅', '14:30-15:30'],
    ['오후 2시~4 정부과제 평가', '14:00-16:00'],
    ['14:00~16 온라인 강의', '14:00-16:00'],
    ['오후 2시 시작 5시 종료 세미나', '14:00-17:00'],
    ['한빛 10시 가람 2시', '10:00-11:00 14:00-15:00'],
    ['오전 9시~오전 11시 한빛 · 오후 1시~3시 가람', '09:00-11:00 13:00-15:00'],
    ['오후 1시 한빛 2시간 가람 1시간', '13:00-16:00'],
    ['오후 2시 → 3시로 변경 한빛 미팅', '15:00-16:00'],
    ['6시 기상 후 출발', '06:00-07:00'],
    ['2시안 디자인 확정', ''],
    ['5시까지 견적서 보내기', ''],
    ['3시 전에 한빛 전화', ''],
    ['미팅 2시에서 4시로 변경', '16:00-17:00'],
    ['두 시 가람정밀 미팅', '14:00-15:00'],
    ['열한 시에 은행', '11:00-12:00'],
    ['13일 11시 가람 방문', '11:00-12:00'],
    ['오후 세시 미팅', '15:00-16:00'],
    ['3~5시 노무 교육', '15:00-17:00'],
    ['9~6시 교육', '09:00-18:00'],
    ['오후 2–4시 강의', '14:00-16:00'],
    ['PM 3:00 화상회의', '15:00-16:00'],
    // 두 번째로 지은 것
    ['11시 반 다온산업 점심', '11:30-12:30'],
    ['오전 9시 반부터 12시까지 현장 점검', '09:30-12:00'],
    ['다온산업 통화 4시 30분', '16:30-17:30'],
    ['1시 점심 후 3시 은행', '13:00-14:00 15:00-16:00'],
    ['오후 4시 상담 30분 전 도착', '16:00-17:00'],
    ['10시 줌(40분)', '10:00-10:40'],
    ['세무서 들렀다가 2시 다온', '14:00-15:00'],
    ['8시 30분 출근 전 전화', '08:30-09:30'],
    ['오후 1시 30분~3시 30분 설명회', '13:30-15:30'],
    ['13:30-15:00 컨설팅', '13:30-15:00'],
    ['저녁 7시 송년회', '19:00-20:00'],
    ['오후 다섯 시 마감 회의', '17:00-18:00'],
    ['한 시 반 커피', '13:30-14:30'],
    ['10시 이후 아무 때나 전화', ''],
    ['제안서 3안 검토', ''],
    ['24시간 모니터링 계약 검토', ''],
    ['4시 다온 / 6시 저녁', '16:00-17:00 18:00-19:00'],
    ['오전 11시 미팅 (1시간 이내)', '11:00-12:00'],
    ['12시~1시 점심 약속', '12:00-13:00'],
    ['오후 3시 계약서 사인, 이어서 5시 공장', '15:00-16:00 17:00-18:00'],
    ['7시 퇴근 후 모임', '19:00-20:00'],
    ['오전 7시 수영', '07:00-08:00'],
    ['2026년 결산 3시 미팅', '15:00-16:00'],
    ['두시간 교육 오후 2시', '14:00-16:00'],
    ['한 시간 통화 11시', '11:00-12:00'],
    ['2시 방문(3시 이후는 안 됨)', '14:00-15:00'],
    ['10:00 IR 발표 → 12:00 점심', '10:00-11:00 12:00-13:00']]
  const hm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
  const off = T.map(([x, want]) => [x, spansIn(x).map((s) => `${hm(s.at)}-${hm(s.end)}`).join(' '), want]).filter(([, got, want]) => got !== want)
  check(`AS13a 한 줄에 적힌 시각 ${T.length}가지`, off.length === 0, off)
  const two = spansIn('오전 10시 한빛 미팅, 오후 2시 가람 방문').map((s) => s.text)
  check('AS13b 일정마다 제 이름으로', two.join('|') === '한빛 미팅|가람 방문' && spansIn('한빛 10시, 가람 2시').map((s) => s.text).join('|') === '한빛|가람', two)
  const ALARM: [string, number | null][] = [['7:30 조찬 포럼', 450], ['3~5시 노무 교육', 900], ['9~6시 교육', 540], ['오후 2–4시 강의', 840], ['PM 3:00 화상회의', 900], ['두 시 가람', 840], ['오후 세시 은행', 900], ['2시안 디자인 확정', null], ['2시30 가람', 870]]
  check('AS13c 알림도 같은 시각으로', ALARM.every(([x, want]) => todoClock(x) === want), ALARM.map(([x]) => [x, todoClock(x)]))
  const wk = '2027-01-14'
  const why = (content: string, due = wk) =>
    clashOf({ date: wk, at: 600 }, 'c', { entries: [{ id: 'e', clientId: null, entryType: 'follow_up', content, dueDate: due, completed: false, entryDate: '2027-01-10' } as never], clients: [{ id: 'z', companyName: '한빛여행', nextAction: '', nextActionDueDate: '' } as never], today: '2027-01-12', nowMin: 540 }, 'x')
  const shut = ['휴가 (급한 연락은 문자로)', '부산 출장 (한빛 계약서 확인)', '제주 출장 — 급한 일은 연락 주세요', '대전 출장, 결과 보고', '연차 — 병원 예약', '부산 출장 (현장 확인)', '1박 2일 워크숍 (제안서 작성)', '여름 휴가', '제주 여행', '전시회 참관', '부산 출장 일정', '오후 반차'].filter((x) => !why(x))
  const longer = ([['1/12부터 사흘 출장', '2027-01-12'], ['휴가 이틀', '2027-01-13'], ['부산 출장 3일', '2027-01-12']] as const).filter(([x, d]) => !why(x, d))
  const open = ['연차수당 계산', '출장비 정산', '휴가비 지급', 'KTX 표 예매', '골프웨어 업체 통화 오후 5시', '여행사 대표 미팅 오후 3시', '한빛여행 계약서 검토', '직원 연차 규정 검토', '워크숍 장소 알아보기', '샘플 2박스 전달', '출장 보고서 쓰기', '박람회 참가 신청'].filter((x) => why(x))
  check('AS13d 자리를 비우는 날은 그날 · 며칠이면 며칠', shut.length === 0 && longer.length === 0 && !why('출장 12일', '2027-01-12'), { shut, longer })
  check("AS13e '연차수당 계산 · KTX 표 예매' 같은 사무 일은 하루를 막지 않는다", open.length === 0 && !why('샘플 2박스 전달', '2027-01-13'), open)
}

console.log(`\n만날 날 여쭙기 ${pass} passed · ${fail} failed`)
process.exit(fail ? 1 : 0)
