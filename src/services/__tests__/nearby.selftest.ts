/**
 * D-1121 가는 김에 들를 곳 — 주소 읽기 · 같은 시/군/구 · 들를 까닭 · 여쭤볼 글 · 말로.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { normalizeClientOps } from '../clientOpsService'
import { withNextAction } from '../clientOpsNextAction'
import { NEAR_NEXT, areaLabel, areaOf, nearLevel, nearSlotFree, nearStops, nearText, type NearStop } from '../nearby'
import { goKindOf } from '../apptKind'
import { setWaitingUpload } from '../uploadWaiting'
import { nearAsk } from '../command/nearSay'
import { planCommand, type PlanContext } from '../command/router'
import { runListAsk } from '../command/listRun'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail: unknown = ''): void {
  if (ok) passed += 1
  else {
    failed += 1
    console.log(`FAIL ${name} — ${(typeof detail === 'string' ? detail : JSON.stringify(detail))?.slice(0, 900)}`)
  }
}
const TODAY = '2027-01-18'
const DAY = '2027-01-20'
const at = (d: string) => `${d}T03:00:00.000Z`

/* ── 주소 ── */
for (const [addr, want] of [
  ['충청북도 청주시 흥덕구 오송읍 연제리 100', '충북/청주/흥덕구'],
  ['충북 청주시 흥덕구 대농로 1', '충북/청주/흥덕구'],
  ['충북 청주 흥덕구 대농로 1', '충북/청주/흥덕구'],
  ['청주시 흥덕구 대농로 1', '/청주/흥덕구'],
  ['(28161) 충북 청주시 상당구 1', '충북/청주/상당구'],
  ['[28161] 충북 청주시 상당구 1', '충북/청주/상당구'],
  ['28161 충북 진천군 덕산읍 1', '충북/진천/'],
  ['충북 진천군 덕산읍 이덕로 12', '충북/진천/'],
  ['서울특별시 강남구 테헤란로 123, 4층 401호 (역삼동)', '서울/서울/강남구'],
  ['서울 강남구', '서울/서울/강남구'],
  ['서울시 중구 1', '서울/서울/중구'],
  ['부산광역시 기장군 정관읍 1', '부산/부산/기장군'],
  ['대전 유성구 대학로 99', '대전/대전/유성구'],
  ['세종특별자치시 한누리대로 1', '세종/세종/'],
  ['세종시 조치원읍 1', '세종/세종/'],
  ['경기도 성남시 분당구 판교로 1', '경기/성남/분당구'],
  ['경기 광주시 경안로 1', '경기/광주/'],
  ['광주광역시 북구 1', '광주/광주/북구'],
  ['전북특별자치도 전주시 덕진구 1', '전북/전주/덕진구'],
  ['제주특별자치도 제주시 연동 1', '제주/제주/'],
  ['제주 서귀포시 1', '제주/서귀포/'],
  ['강원도 고성군 1', '강원/고성/'],
] as const) {
  const a = areaOf(addr)
  check(`주소 ${addr}`, a ? `${a.wide}/${a.city}/${a.gu}` === want : false, a)
}
for (const addr of ['', '강남역 스타벅스', '스타벅스', '본사', '광주시 경안로 1', '고성군 1', '테헤란로 123', '역삼동 1-2', '충북', '저희 사무실'])
  check(`주소 아님 · ${addr || '빈 칸'}`, areaOf(addr) === null || (addr === '충북' && areaOf(addr) === null), areaOf(addr))
const lv = (a: string, b: string) => nearLevel(areaOf(a), areaOf(b))
check('같은 구', lv('충북 청주시 흥덕구 1', '청주시 흥덕구 2') === 2)
check('같은 시 다른 구', lv('충북 청주시 흥덕구 1', '충북 청주시 상당구 2') === 1)
check('구를 안 적은 곳', lv('충북 청주시 흥덕구 1', '충북 청주시') === 1)
check('같은 군', lv('충북 진천군 덕산읍', '충청북도 진천군 진천읍') === 2)
check('이름이 같은 다른 곳(강원 고성 · 경남 고성 · 경기 광주 · 광주광역시)', lv('강원 고성군 1', '경남 고성군 1') === 0 && lv('경기 광주시 1', '광주광역시 북구 1') === 0)
check('광역시마다 있는 중구', lv('서울 중구 1', '부산 중구 1') === 0 && lv('서울 중구 1', '서울 강남구 1') === 1)
check('못 읽으면 가깝다고 하지 않는다', lv('', '') === 0)

/* ── 들를 까닭 ── */
let n = 0
const rec = (name: string, over: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: `c${(n += 1)}`, companyName: name, representativeName: '김한솔', contactPhone: '010-2222-3333', status: 'active', businessAddress: '충북 청주시 흥덕구 대농로 1', contract: { signedAt: '2026-09-01', kind: 'cash' }, createdAt: at('2026-09-01'), updatedAt: at('2027-01-10'), care: { lastContactAt: '2027-01-10' }, ...over } as never)
const visit = rec('오늘갈곳', { nextAction: '현장 방문 · 오후 2시', nextActionDueDate: DAY })
const quietOne = rec('까닭없음')
const docs = rec('서류곳', { docRequests: [{ id: 'r1', sentAt: '2027-01-08', items: [{ label: '재무제표', keys: [] }, { label: '주주명부 (차명 정리 전)', keys: [] }] }] })
const docsNew = rec('방금부탁', { docRequests: [{ id: 'r1', sentAt: '2027-01-18', items: [{ label: '재무제표', keys: [] }] }] })
const docsDue = rec('약속전', { docRequests: [{ id: 'r1', sentAt: '2027-01-08', dueOn: '2027-01-25', items: [{ label: '재무제표', keys: [] }] }] })
const soon = rec('따로잡힘', { nextAction: '2차 미팅 · 오후 3시', nextActionDueDate: '2027-01-26' })
const sameDay = rec('같은날', { nextAction: '방문 · 오후 5시', nextActionDueDate: DAY, docRequests: [{ id: 'r1', sentAt: '2027-01-08', items: [{ label: '재무제표', keys: [] }] }] })
const care = rec('오래조용', { care: { lastContactAt: '2026-11-01' }, businessAddress: '청주시 상당구 1' })
const far = rec('먼곳', { businessAddress: '충북 충주시 1', care: { lastContactAt: '2026-11-01' } })
const noAddr = rec('주소없음', { businessAddress: '', care: { lastContactAt: '2026-11-01' } })
const lost = rec('이탈한곳', { status: 'waiting', docRequests: [{ id: 'r1', sentAt: '2027-01-08', items: [{ label: '재무제표', keys: [] }] }], sales: { stage: 'lost', source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: at('2027-01-10') } })
const gone = rec('보관한곳', { archivedAt: at('2027-01-10'), care: { lastContactAt: '2026-11-01' } })
const lead = rec('상담한곳', { status: 'waiting', contract: { signedAt: '', kind: '' }, care: undefined, sales: { stage: 'm1done', source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, history: [{ at: at('2026-12-01'), from: 'lead', to: 'm1done' }], movedAt: at('2026-12-01'), meetings: [{ id: 'm1', round: 1, at: at('2026-12-01'), memo: '이야기' }] } })
const met = rec('석달못뵘', { sales: { stage: 'contracted', source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: at('2026-09-01'), meetings: [{ id: 'm1', round: 1, at: at('2026-10-01'), memo: '이야기' }] } })
const all = [visit, quietOne, docs, docsNew, docsDue, soon, sameDay, care, far, noAddr, lost, gone, lead, met]
const area = areaOf(visit.businessAddress)!
const js: JournalEntry[] = []
const list = nearStops(all, area, DAY, TODAY, js, [visit.id])
const names = (l: NearStop[]) => l.map((s) => s.record.companyName).join()
check('같은 구 — 까닭이 있는 곳만 · 급한 것 먼저', names(list.here) === '서류곳,따로잡힘,상담한곳,석달못뵘', names(list.here))
check('같은 시 다른 구', names(list.around) === '오래조용', names(list.around))
check('주소가 없는 곳은 몇 곳인지', list.blind === 1, list.blind)
const of = (name: string) => [...list.here, ...list.around].find((s) => s.record.companyName === name)!
check('까닭 글', of('서류곳').whys[0].text === '안 온 서류 2 — 재무제표 · 주주명부 (차명 정리 전)' && of('따로잡힘').whys[0].text.startsWith('1/26 방문이 따로') && /일째 조용/.test(of('오래조용').whys[0].text) && of('석달못뵘').whys[0].text === '마지막으로 뵌 지 111일', list)
check('내 메모가 붙은 서류 이름은 고객 글에 안 쓴다', of('서류곳').docs.join() === '재무제표', of('서류곳').docs)
const noJ = nearStops(all, area, DAY, TODAY, null, [visit.id])
check('업무 일기를 못 읽었으면 안부 · 다시 연락을 말하지 않는다', names(noJ.here) === '서류곳,따로잡힘' && !noJ.around.length, [names(noJ.here), names(noJ.around)])
const reply = { id: 'j1', clientId: quietOne.id, entryType: 'follow_up', serviceKey: 'pitch:follow', content: '진단서 전달 · 반응 확인', completed: false, dueDate: '2027-01-17', entryDate: '2027-01-14', createdAt: at('2027-01-14') } as unknown as JournalEntry
check('드린 자료의 반응을 못 들은 곳', nearStops([quietOne], area, DAY, TODAY, [reply]).here[0]?.whys[0].why === 'reply')
check('반응을 들었으면 까닭이 아니다', !nearStops([quietOne], area, DAY, TODAY, [{ ...reply, completed: true, completedAt: at('2027-01-17') } as JournalEntry]).here.length)
setWaitingUpload(docs.id, 1)
check('올려 주신 서류를 확인하기 전이면 안 온 서류라고 하지 않는다', !nearStops([docs], area, DAY, TODAY, js).here.some((s) => s.whys.some((w) => w.why === 'docs')))
setWaitingUpload(docs.id, 0)
check('지역을 모르면 빈 목록', !nearStops(all, null, DAY, TODAY, js).here.length)

/* ── 여쭤볼 글 ── */
const text = (name: string) => nearText(of(name), area, DAY, TODAY, '미래AI랩 김상호')
check('글 — 지역까지만 · 다른 고객 이름 0', all.every((r) => !list.here.some((s) => s.record.id !== r.id && nearText(s, area, DAY, TODAY, '').includes(r.companyName))) && text('서류곳').includes('1월 20일(수)에 청주 흥덕구에 갈 일이 있어'), text('서류곳'))
check('글 — 받아 갈 서류', text('서류곳').includes('부탁드린 재무제표도 그때 주시면') && !text('서류곳').includes('차명'), text('서류곳'))
check('글 — 따로 잡힌 약속은 당겨도 되는지', text('따로잡힘').includes('1월 26일(화)에 뵙기로 한 것을 그날로 당겨도'), text('따로잡힘'))
check('글 — 조용 · 이탈 · 며칠째 같은 내부 말 0', ![...list.here, ...list.around].some((s) => /조용|이탈|보류|일째|뵌 지|다시 연락/.test(nearText(s, area, DAY, TODAY, ''))))
check('글 — 오늘 가는 날', nearText(of('서류곳'), area, TODAY, TODAY, '').includes('오늘(월)에') , nearText(of('서류곳'), area, TODAY, TODAY, ''))

/* ── 다음 약속 칸 ── */
check('비어 있으면 적을 수 있다 · 할 일이 있으면 덮지 않는다', nearSlotFree(docs, TODAY) && !nearSlotFree({ nextAction: '견적 보내기', nextActionDueDate: '' }, TODAY) && !nearSlotFree(soon, TODAY))
check('지난 방문은 결과부터 · 지난 다른 일은 바꿔 적어도', !nearSlotFree({ nextAction: '현장 방문', nextActionDueDate: '2027-01-10' }, TODAY) && nearSlotFree({ nextAction: '자료 확인', nextActionDueDate: '2027-01-10' }, TODAY))
check('적은 글은 찾아가는 약속으로 읽힌다', goKindOf(NEAR_NEXT) === 'visit' && goKindOf(withNextAction(docs, NEAR_NEXT, DAY).nextAction) === 'visit')

/* ── 말로 ── */
const ctx = { clients: all, today: TODAY, aliases: {} } as unknown as PlanContext
const ask = (q: string, c = ctx) => planCommand(q, c) as { kind: string; ask?: { key?: string; nearPlace?: string; nearDay?: string; nearClient?: string } } | null
for (const [q, place, day] of [
  ['내일 청주 가는데 들를 데 있어', '청주', '2027-01-19'],
  ['청주 가는 김에 들를 곳 있어?', '청주', ''],
  ['청주시 흥덕구 가는 김에 들를 곳 알려 줘', '청주 흥덕구', ''],
  ['수요일에 청주 갈 건데 들를 만한 고객 있어', '청주', '2027-01-20'],
  ['청주 근처에 들를 만한 업체 어디 있어', '청주', ''],
  ['청주 쪽에 들를 데 있나', '청주', ''],
  ['내일 나가는 김에 들를 곳 있어', '', '2027-01-19'],
  ['가는 김에 들를 곳', '', ''],
  ['흥덕구 근처 고객 누구 있어', '흥덕구', ''],
] as const) {
  const a = nearAsk(q, TODAY)
  check(`말 · ${q}`, !!a && a.place === place && a.day === day, a)
  check(`말 길잡이 · ${q}`, ask(q)?.kind === 'list' && ask(q)?.ask?.key === 'near', ask(q))
}
check('말 · 업체 이름', ask('오늘갈곳 가는 김에 들를 곳 있어')?.ask?.nearClient === visit.id && ask('오늘갈곳 근처에 들를 데 있어')?.ask?.nearClient === visit.id, ask('오늘갈곳 가는 김에 들를 곳 있어'))
for (const q of ['내일 은행 들를 거야', '내일 세무서 들르기 넣어 줘', '청주 고객 몇 곳이야', '근처 맛집 알려 줘', '들를 곳이 너무 많아서 힘들다', '청주 가는 김에 서류 받아 오기 넣어 줘', '고객이 사무실 들른대'])
  check(`말 아님 · ${q}`, ask(q)?.ask?.key !== 'near', ask(q))
const run = (q: string, j: JournalEntry[] | null = js) => runListAsk(ask(q)!.ask as never, all, TODAY, undefined as never, j as never)
const r1 = run('청주 가는 김에 들를 곳 있어?')
check('답 — 창과 같은 곳', r1.rows.length === 5 && r1.title.includes('청주 가는 김에 들를 곳 5곳'), r1)
const r2 = run('오늘갈곳 가는 김에 들를 곳 있어')
check('답 — 그 업체가 있는 구 먼저 · 약속 날로', r2.rows[0]?.label === '서류곳' && r2.title.startsWith('1/20 청주 흥덕구'), r2)
const r3 = run('가는 김에 들를 곳')
check('답 — 아무 말 없으면 가장 가까운 방문 약속', r3.title.startsWith('1/20 청주 흥덕구'), r3.title)
check('답 — 고객이 없는 지역', run('제천 가는 김에 들를 곳 있어').title === '제천 쪽에 주소가 적힌 고객이 없어요', run('제천 가는 김에 들를 곳 있어').title)
check('답 — 그날 약속이 없으면', /찾아가는 약속이 없어요/.test(run('내일 나가는 김에 들를 곳 있어').title), run('내일 나가는 김에 들를 곳 있어').title)
check('답 — AI 로 안 넘긴다', !r1.aiText)
check('말 · 지역 이름표', areaLabel(area) === '청주 흥덕구')

console.log(`가는 김에 들를 곳: ${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
