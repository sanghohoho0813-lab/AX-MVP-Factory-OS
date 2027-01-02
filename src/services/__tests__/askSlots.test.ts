/* D-1138 만날 날 여쭙기 — 내 일정에서 비어 있는 때만 · 두 분께 같은 때를 말하지 않음 · 고르신 때가 다음 약속으로 · 여쭌 것은 안내 열쇠 하나에 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { clashOf, heldWord, lastSlotsAsked, pickSlots, slotChoices, slotKey, slotRows, slotSetNotice, slotSetText, slotText, slotsAskedLine, slotsDue, slotsNotice, slotsText, slotsWaiting, withSlotPicked, withSlotsClosed, type SlotWorld } from '../askSlots'
import { normalizeClientOps } from '../clientOpsService'
import { buildDecisions } from '../decisions'
import { journalReview, reviewPeriod } from '../journalReview'
import { withNoticeSent } from '../outbound'
import { planCommand } from '../command/router'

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
  check('AS9h 끝난 · 보관한 · 이탈한 곳은 기다리지 않는다', slotsWaiting({ ...sent, status: 'completed' }, T) === null && slotsWaiting({ ...sent, archivedAt: at(T) }, T) === null)
}

/* AS10 말 */
{
  const names = [{ id: 'c1', companyName: '새봄푸드' }]
  const go = (t: string) => {
    const p = planCommand(t, { today: T, nowMin: 600, clients: names } as never)
    return JSON.stringify(p ?? '').includes('slots=1')
  }
  const yes = ['새봄푸드 만날 날 여쭤봐 줘', '새봄푸드 언제 만날지 물어볼 글 써 줘', '새봄푸드 미팅 날짜 여쭤볼 글', '새봄푸드 뵐 날 여쭙기', '새봄푸드 언제 시간 되시는지 여쭤봐 줘', '새봄푸드 약속 시간 물어보는 문자']
  const no = ['새봄푸드 미팅 언제야', '새봄푸드 미팅 날짜 여쭤봐야 돼', '새봄푸드 만날 날 여쭤보라고 내일 알려 줘', '새봄푸드 다음 약속 뭐야', '내일 시간 돼?']
  for (const t of yes) check(`AS10 '${t}'`, go(t))
  for (const t of no) check(`AS10 아니다 '${t}'`, !go(t))
}

console.log(`\n만날 날 여쭙기 ${pass} passed · ${fail} failed`)
process.exit(fail ? 1 : 0)
