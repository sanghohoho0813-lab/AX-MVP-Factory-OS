/**
 * D-1121 가는 김에 들를 곳 — 주소 읽기 · 같은 시/군/구 · 들를 까닭 · 여쭤볼 글 · 말로.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { normalizeClientOps } from '../clientOpsService'
import { withNextAction } from '../clientOpsNextAction'
import { NEAR_NEXT, areaLabel, areaOf, nearForDay, nearLevel, nearSlotFree, nearStops, nearText, visitArea, type NearStop } from '../nearby'
import { outboundNotices } from '../outbound'
import { buildMonthNews } from '../monthNews'
import { apptName, goKindOf } from '../apptKind'
import { setWaitingUpload } from '../uploadWaiting'
import { regionSaid } from '../regions'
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
  ['청주시 흥덕구 대농로 1', '충북/청주/흥덕구'],
  // 독립 검토에서 나온 주소 꼴
  ['광주 북구 첨단과기로 1', '광주/광주/북구'],
  ['광주시 북구 1', '광주/광주/북구'],
  ['경기 광주 오포로 1', '경기/광주/'],
  ['경남 고성군 고성읍 1', '경남/고성/'],
  ['강원특별자치도 고성 1', '강원/고성/'],
  ['수원특례시 팔달구 1', '경기/수원/팔달구'],
  ['경기 수원 팔달구 1', '경기/수원/팔달구'],
  ['청주 흥덕구 1', '충북/청주/흥덕구'],
  ['서울특별시강남구 테헤란로 1', '서울/서울/강남구'],
  ['충청북도청주시흥덕구 1', '충북/청주/흥덕구'],
  ['28644, 충북 청주시 서원구 1', '충북/청주/서원구'],
  ['우)28644 충북 청주시 서원구 1', '충북/청주/서원구'],
  ['우 28644 충북 청주시 서원구 1', '충북/청주/서원구'],
  ['본사: 충북 청주시 서원구 1', '충북/청주/서원구'],
  ['전북자치도 전주시 덕진구 1', '전북/전주/덕진구'],
  ['충청도 청주시 흥덕구 1', '충북/청주/흥덕구'],
  ['전남광주통합특별시 북구 1', '광주/광주/북구'],
  ['전남광주통합특별시 순천시 1', '전남/순천/'],
  ['분당구 판교로 1', '경기/성남/분당구'],
  ['강남구 테헤란로 123', '서울/서울/강남구'],
  ['기장군 정관읍 1', '부산/부산/기장군'],
  ['인천 미추홀구 1', '인천/인천/미추홀구'],
  ['제주시 연동 1', '제주/제주/'],
  ['(우)28644 충북 청주시 서원구 1', '충북/청주/서원구'],
  ['경기도광주시 초월읍 1', '경기/광주/'],
  ['광주 오포읍 1', '경기/광주/'],
  ['서울 강남 테헤란로 1', '서울/서울/강남구'],
  ['경기 분당 1', '경기/성남/분당구'],
  ['부산진구 1', '부산/부산/부산진구'],
  ['인천 남구 1', '인천/인천/미추홀구'],
  ['경북 군위군 1', '대구/대구/군위군'],
  ['대한민국 충북 청주시 흥덕구', '충북/청주/흥덕구'],
  ['청주 오송읍 1', '충북/청주/'],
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
for (const addr of ['', '강남역 스타벅스', '스타벅스', '본사', '광주시 경안로 1', '고성군 1', '테헤란로 123', '역삼동 1-2', '충북', '저희 사무실', '중구 1', '이천 쌀밥집', '공주 떡볶이', '신도시 1', '혁신도시 2로', '취미시 1', '경기도 없는시 1', '대구탕 골목'])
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
check('비어 있으면 적을 수 있다 · 할 일이 있으면 덮지 않는다', nearSlotFree(docs) && !nearSlotFree({ nextAction: '견적 보내기' }) && !nearSlotFree(soon))
check('날이 지났어도 안 끝낸 일은 덮지 않는다', !nearSlotFree({ nextAction: '현장 방문' }) && !nearSlotFree({ nextAction: '자료 확인' }))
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
  ['흥덕구 근처 고객 누구 있어', '청주 흥덕구', ''],
  ['충북 가는 김에 들를 곳 있어', '충북', ''],
  ['제주도 가는데 들를 데 있어', '제주', ''],
  ['부산까지 내려가는데 들를 곳 있어', '부산', ''],
  ['서울에서 청주 가는 김에 들를 곳 있어', '청주', ''],
  ['내려가는 길에 들를 곳 있어', '', ''],
  ['출장인데 들를 곳 있으면 알려 줘', '', ''],
  ['청주에 들러야 할 곳 있어', '청주', ''],
  ['청주 가는 김에 누구 만나지', '청주', ''],
  ['청주 가는 김에 들를 곳 추천해 줘', '청주', ''],
  ['중구 가는 김에 들를 곳 있어', '중구', ''],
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

/* ── 독립 검토에서 나온 것 ── */
// 만나는 곳을 주소가 아닌 말로 적었으면 회사 주소로 짐작하지 않는다
const elsewhere = rec('강남에서', { nextAction: '미팅 · 오후 2시', nextActionDueDate: DAY, apptGo: { date: DAY, place: '강남역 2번 출구 스타벅스', kind: 'visit' } })
check('만나는 곳을 못 읽으면 모른다', visitArea(elsewhere) === null && nearForDay([elsewhere, docs], DAY, TODAY, js).length === 0, visitArea(elsewhere))
const rx = runListAsk({ key: 'near', heard: '', nearDay: '' } as never, [elsewhere, docs], TODAY, undefined as never, js as never)
check('답 — 가는 곳을 못 읽었으면 그렇다고', !rx.ok && rx.title.includes('못 읽었어요'), rx)
// 하루에 두 도시
const daejeon = rec('대전갈곳', { businessAddress: '대전 유성구 1', nextAction: '방문 · 오전 10시', nextActionDueDate: DAY })
const djDocs = rec('대전서류', { businessAddress: '대전 유성구 2', docRequests: docs.docRequests })
check('하루에 두 도시를 가면 둘 다', nearForDay([visit, daejeon, docs, djDocs], DAY, TODAY, js).map((x) => `${areaLabel(x.area)}:${x.list.here.map((s) => s.record.companyName)}`).join('|') === '청주 흥덕구:서류곳|대전 유성구:대전서류')
const r2c = runListAsk({ key: 'near', heard: '', nearDay: '' } as never, [visit, daejeon, docs, djDocs], TODAY, undefined as never, js as never)
check('답 — 두 도시', r2c.title === '1/20 청주 흥덕구 · 대전 유성구 가는 김에 들를 곳 2곳', r2c.title)
// 까닭
const one = (r: ClientOpsRecord, j: JournalEntry[] | null = js) => {
  const l = nearStops([r], area, DAY, TODAY, j)
  return [...l.here, ...l.around][0]?.whys.map((w) => w.text).join(' | ') ?? ''
}
const req = (dueOn: string, sentAt = '2027-01-08') => [{ id: 'r1', sentAt, dueOn, items: [{ label: '재무제표', keys: [] }] }]
check('주시기로 한 날이 지났으면 안 온 서류', one(rec('늦음', { docRequests: req('2027-01-15') })) === '안 온 서류 1 — 재무제표')
check('가는 날까지 주시기로 했으면 그렇게', one(rec('그날', { docRequests: req(DAY) })) === '1/20까지 주시기로 한 서류 1 — 재무제표')
check('그 전날까지 주시기로 한 것 · 뒤에 주시기로 한 것은 말하지 않는다', one(rec('전날', { docRequests: req('2027-01-19') })) === '' && one(rec('뒤', { docRequests: req('2027-01-22') })) === '')
check('오늘 기준 사흘이 안 된 부탁은 빼고', one(rec('이틀', { docRequests: req('', '2027-01-16') })) === '', one(rec('이틀', { docRequests: req('', '2027-01-16') })))
const rep = (dueDate: string) => [{ ...reply, id: `j${dueDate}`, dueDate } as JournalEntry]
check('반응을 여쭙기로 한 날이 아직이면 못 들었다고 하지 않는다', /^1\/20에 드린 자료의 반응을 여쭐 때/.test(one(quietOne, rep(DAY))) && one(quietOne, rep('2027-01-21')) === '', one(quietOne, rep(DAY)))
for (const a of ['고객이 우리 사무실로 방문', '화상 미팅 · 오후 2시', '전화 상담 · 오후 2시']) check(`그날 이미 만나거나 통화하기로 한 곳 · ${a}`, one(rec('이미', { nextAction: a, nextActionDueDate: DAY, docRequests: docs.docRequests })) === '', one(rec('이미', { nextAction: a, nextActionDueDate: DAY, docRequests: docs.docRequests })))
const jr = rec('일기에적음', { docRequests: docs.docRequests })
check('업무 일기에 그날 방문을 적어 둔 곳', one(jr, [{ id: 'jv', clientId: jr.id, entryType: 'follow_up', content: '오후 4시 일기에적음 방문', completed: false, dueDate: DAY, entryDate: TODAY, createdAt: at(TODAY) } as unknown as JournalEntry]) === '')
const soonFar = rec('다른데서', { nextAction: '미팅 · 오후 3시', nextActionDueDate: '2027-01-26', apptGo: { date: '2027-01-26', place: '부산 해운대구 1', kind: 'visit' } })
check('다른 도시에서 만나기로 한 약속은 당기자고 하지 않는다', one(soonFar) === '', one(soonFar))
const snoozed = rec('미뤄둠', { care: { lastContactAt: '2026-10-01', snoozeUntil: '2027-02-10' }, sales: met.sales })
check('안부를 미뤄 둔 곳', one(snoozed) === '', one(snoozed))
// 고객에게 가는 글에 나만 보는 표시가 안 나간다
const put = withNextAction(docs, NEAR_NEXT, '2027-01-19', { at: at(TODAY) })
const notice = outboundNotices([put], TODAY).find((x) => x.text.includes('일정 확인'))
check('약속 안내에 내 표시 0', !!notice && notice.text.includes('방문') && !notice.text.includes('확인 중'), notice?.text)
check('약속 이름 · 이번 달 한 일에도 0', apptName(NEAR_NEXT) === '방문' && !JSON.stringify(buildMonthNews(withNextAction(docs, NEAR_NEXT, '2027-02-05', { at: at(TODAY) }), js, '2027-01-26', '2027-01') ?? {}).includes('확인 중'))
// 말 — 지역 이름이 업체 이름의 앞부분이어도 지역
const medical = rec('대전메디칼(주)', { businessAddress: '대전 서구 1', docRequests: docs.docRequests })
const mctx = { clients: [...all, medical, djDocs], today: TODAY, aliases: {} } as unknown as PlanContext
check('대전 가는 김에 — 대전메디칼이 아니라 대전', ask('대전 가는 김에 들를 곳 있어', mctx)?.ask?.nearPlace === '대전' && !ask('대전 가는 김에 들를 곳 있어', mctx)?.ask?.nearClient, ask('대전 가는 김에 들를 곳 있어', mctx))
check('대전메디칼 가는 김에 — 그 업체', ask('대전메디칼 가는 김에 들를 곳 있어', mctx)?.ask?.nearClient === medical.id)
const runM = (q: string, list: ClientOpsRecord[]) => runListAsk(ask(q, { clients: list, today: TODAY, aliases: {} } as unknown as PlanContext)!.ask as never, list, TODAY, undefined as never, js as never)
const gj = rec('광산고객', { businessAddress: '광주 광산구 1', docRequests: docs.docRequests })
const ggj = rec('오포고객', { businessAddress: '경기 광주시 1', docRequests: docs.docRequests })
check('광주 — 고객이 한쪽에만 있으면 그쪽', runM('광주 가는 김에 들를 곳 있어', [gj]).rows[0]?.label === '광산고객' && runM('광주 가는 김에 들를 곳 있어', [ggj]).title.includes('경기 광주'), runM('광주 가는 김에 들를 곳 있어', [ggj]).title)
check('광주 — 양쪽에 있으면 어디인지 묻는다', !runM('광주 가는 김에 들를 곳 있어', [gj, ggj]).ok && runM('경기 광주 가는 김에 들를 곳 있어', [gj, ggj]).rows[0]?.label === '오포고객' && runM('광주광역시 가는 김에 들를 곳 있어', [gj, ggj]).rows[0]?.label === '광산고객')
const djung = rec('대전중구', { businessAddress: '대전 중구 1', docRequests: docs.docRequests })
const sjung = rec('서울중구', { businessAddress: '서울 중구 1', docRequests: docs.docRequests })
check('중구 — 한 도시뿐이면 그곳 · 둘이면 묻는다', runM('중구 가는 김에 들를 곳 있어', [djung]).rows[0]?.label === '대전중구' && !runM('중구 가는 김에 들를 곳 있어', [djung, sjung]).ok)
const ochang = rec('오창고객', { businessAddress: '충북 청주시 청원구 오창읍 1', docRequests: docs.docRequests })
check('오창 — 고객 주소에서 찾는다 · 모르는 곳이면 모른다고(엉뚱한 곳을 답하지 않는다)', runM('오창 가는데 들를 데 있어', [docs, ochang]).title.includes('청주 청원구') && !runM('송도 가는데 들를 데 있어', [visit, docs]).ok && runM('송도 가는데 들를 데 있어', [visit, docs]).title.includes("'송도'"), [runM('오창 가는데 들를 데 있어', [docs, ochang]).title, runM('송도 가는데 들를 데 있어', [visit, docs]).title])
check('구를 떼고 말해도 · 붙여 써도', nearAsk('강남 가는데 들를 데 있어', TODAY)?.place === '서울 강남구' && nearAsk('지금 해운대인데 근처에 고객 있어', TODAY)?.place === '부산 해운대구' && nearAsk('청주가는데들를데있어', TODAY)?.place === '청주' && nearAsk('청주 가는 동안에 들를 데 있어', TODAY)?.place === '청주')
check('충북 — 시 · 군이 달라도 같은 도', runM('충북 가는 김에 들를 곳 있어', [docs, far, djDocs]).rows.map((x) => x.label).join() === '서류곳,먼곳', runM('충북 가는 김에 들를 곳 있어', [docs, far, djDocs]).rows)
check('말 · 지역 이름표', areaLabel(area) === '청주 흥덕구')

// 독립 검토에서 나온 문장 — 시 · 도를 붙여 말한 광역시 · 지나온 곳 · 지역과 같은 보통 낱말
const SAID_AT: [string, string][] = [
  ['전남 광주 가는데 들를 데 있어', '광주'], ['충남 대전 가는데', '대전'], ['경북 대구 가는 김에', '대구'], ['경남 부산 가는데', '부산'], ['경남 울산 가는데', '울산'], ['경기도 인천 가는데', '인천'], ['경기 광주 가는데', '경기 광주'],
  ['청주 말고 대전 가는데', '대전'], ['청주 대신 대전 가는데', '대전'], ['청주 아니고 대전 가는데', '대전'], ['서울 갔다가 청주 가는데', '청주'], ['천안 지나서 대전 가는데', '대전'], ['내일 부산 가고 모레 대구 가는데', '대구'],
  ['예산 얘기하러 대전 가는데', '대전'], ['공사 진도 보러 강남 가는데', '서울 강남구'], ['수영 끝나고 강남 가는데', '서울 강남구'], ['구리 단가 협의하러 강남 가는데', '서울 강남구'], ['인제 대전 가는데', '대전'],
  ['전라도 광주 가는데', '광주'], ['광주 상무지구 가는데', '광주'], ['광주 송정역 가는데', '광주'], ['경상도 고성 가는데', '경남 고성'], ['예산 가는데 들를 곳', '예산'], ['진도 내려가는데', '진도'], ['청주 흥덕구 가는 김에', '청주 흥덕구'],
  ['서울에서 청주 가는 김에', '청주'], ['대전에 갈 일 있는데', '대전'], ['대구 중구 가는데', '대구 중구'],
]
for (const [t, want] of SAID_AT) {
  const r = regionSaid(t)
  check(`말한 곳 · ${t}`, !!r && !!r.area.wide && areaLabel(r.area) === want, r)
}
const market = rec('역전상회', { businessAddress: '대전 중구 중앙시장길 1', docRequests: docs.docRequests })
check("'시장 가는 김에' 가 중앙시장길 고객으로 가지 않는다", !runM('시장 가는 김에 들를 곳 있어', [market]).ok, runM('시장 가는 김에 들를 곳 있어', [market]).title)

console.log(`가는 김에 들를 곳: ${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
