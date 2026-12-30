/** D-1043 약속 나서기 — 만나는 곳 · 길찾기에 넣을 주소 · 달력 파일 · 바뀐 약속 */
const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
} as Storage
;(globalThis as unknown as { window: unknown }).window = { localStorage: globalThis.localStorage, location: { search: '', href: 'http://localhost/', pathname: '/' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true }

import type { ClientOpsRecord } from '../../types/clientOps'
const G = await import('../goOut')
const { normalizeClientOps } = await import('../clientOpsService')
const { outboundNotices } = await import('../outbound')
const { planCommand } = await import('../command/router')

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log(`FAIL  ${name}`, got === undefined ? '' : JSON.stringify(got))
  }
}

const T = '2026-12-30'
const rec = (over: Partial<ClientOpsRecord> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', status: 'lead', contactName: '김한솔', contactTitle: '대표', contactPhone: '010-1111-2222', businessAddress: '서울특별시 강남구 테헤란로 123, 4층 401호 (역삼동)', nextAction: '1차 미팅 · 오후 2시', nextActionDueDate: '2026-12-31', ...over } as unknown as ClientOpsRecord)

/* 1. 지도에서 찾을 말 — 뜻을 먼저 적은 표 */
const MAP: [string, string][] = [
  ['서울특별시 강남구 테헤란로 123, 4층 401호 (역삼동)', '서울특별시 강남구 테헤란로 123'],
  ['서울 강남구 테헤란로 123 4층', '서울 강남구 테헤란로 123'],
  ['경기도 화성시 동탄대로 636-3 지식산업센터 B동 1204호', '경기도 화성시 동탄대로 636-3'],
  ['서울 금천구 가산디지털1로 168, C동 905호', '서울 금천구 가산디지털1로 168'],
  ['서울 성동구 성수이로7길 27 2층', '서울 성동구 성수이로7길 27'],
  ['대전 유성구 대학로 99번길 12', '대전 유성구 대학로 99번길 12'],
  ['부산 해운대구 센텀중앙로 97 A동 2203호', '부산 해운대구 센텀중앙로 97'],
  ['서울 강남구 역삼동 737-3 3층', '서울 강남구 역삼동 737-3'],
  ['경기도 안성시 공도읍 만정리 산 12-1 1동', '경기도 안성시 공도읍 만정리 산 12-1'],
  ['경북 구미시 산동읍 첨단기업1로 17', '경북 구미시 산동읍 첨단기업1로 17'],
  ['[06236] 서울 강남구 테헤란로 152(역삼동, 강남파이낸스센터) 10층', '서울 강남구 테헤란로 152'],
  ['06236 서울 강남구 테헤란로 152', '서울 강남구 테헤란로 152'],
  ['서울 중구 세종대로 지하 101', '서울 중구 세종대로 지하 101'],
  // 주소가 아닌 것은 적힌 그대로
  ['강남역 11번 출구 스타벅스', '강남역 11번 출구 스타벅스'],
  ['구로디지털단지역 앞 커피빈 2층', '구로디지털단지역 앞 커피빈 2층'],
  ['코엑스 A홀 3번 문', '코엑스 A홀 3번 문'],
]
for (const [from, want] of MAP) check(`지도 — ${from}`, G.mapQuery(from) === want, G.mapQuery(from))
check('길찾기 주소 — 카카오맵 · 네이버지도(한글은 부호로)', G.kakaoMapUrl('서울 강남구 테헤란로 123 4층') === `https://map.kakao.com/link/search/${encodeURIComponent('서울 강남구 테헤란로 123')}` && G.naverMapUrl('강남역 스타벅스') === `https://map.naver.com/p/search/${encodeURIComponent('강남역 스타벅스')}`)
check('주소 꼴인가 — 도로명 · 지번은 예 · 가게 이름은 아니오', G.looksAddress('서울 강남구 테헤란로 123') && G.looksAddress('경기 화성시 봉담읍 상리 12-3') && !G.looksAddress('강남역 스타벅스') && !G.looksAddress('강남역 11번 출구') && !G.looksAddress('본사'))

/* 2. 찾아가는 약속인가 */
const KINDS: [string, string][] = [
  ['1차 미팅 · 오후 2시', 'visit'],
  ['본사 방문', 'visit'],
  ['2차 상담', 'visit'],
  ['전화 상담 · 오전 10시', 'remote'],
  ['첫 통화', 'remote'],
  ['화상 미팅 · 오후 3시', 'remote'],
  ['줌 미팅', 'remote'],
  ['내방 상담 · 오후 2시', 'mine'],
  ['우리 사무실 방문', 'mine'],
  ['견적서 보내기', 'task'],
  ['미팅 준비', 'task'],
  ['자료 받기', 'task'],
]
for (const [t, want] of KINDS) check(`약속 갈래 — ${t}`, G.goKindOf(t) === want, G.goKindOf(t))

/* 3. 만나는 곳 */
check('만나는 곳 — 찾아가면 회사 주소 · 통화 · 오시는 약속은 비움', G.placeOf(rec()).from === 'company' && G.placeOf(rec({ nextAction: '전화 상담 · 오전 10시' })).from === 'none' && G.placeOf(rec({ nextAction: '내방 상담' })).from === 'none')
const cafe = G.withApptPlace(rec(), '2026-12-31', ' 강남역  스타벅스 ')
check('다른 곳에서 만나면 그 약속에만 — 회사 주소는 그대로', G.placeOf(cafe).text === '강남역 스타벅스' && G.placeOf(cafe).from === 'typed' && cafe.businessAddress === rec().businessAddress)
const movedCafe = { ...cafe, nextActionDueDate: '2027-01-05' }
check('약속 날이 바뀌면 만나는 곳은 다시 회사 주소 · 지난번 곳은 한 번 누르게', G.placeOf(movedCafe).from === 'company' && G.lastPlace(movedCafe) === '강남역 스타벅스' && G.lastPlace(cafe) === '')
check('창을 연 뒤 약속이 바뀌었으면 적지 않는다', G.withApptPlace(movedCafe, '2026-12-31', '다른 곳') === movedCafe)
check('비우면 회사 주소로 돌아온다(빈 칸을 남기지 않는다)', G.placeOf(G.withApptPlace(cafe, '2026-12-31', '')).from === 'company' && !('apptGo' in G.withApptPlace(cafe, '2026-12-31', '')))
check('저장 · 다시 읽기 — 그대로 · 엉뚱한 값은 버린다', normalizeClientOps(cafe).apptGo?.place === '강남역 스타벅스' && normalizeClientOps({ ...rec(), apptGo: { date: '내일', place: 'x' } } as unknown as ClientOpsRecord).apptGo === undefined && normalizeClientOps({ ...rec(), apptGo: { date: '2026-12-31', place: '가'.repeat(300) } } as unknown as ClientOpsRecord).apptGo?.place?.length === 80)

/* 4. 달력 */
const e = G.calEventOf(rec(), 'https://os.example/')!
check('달력 칸 — 업체 + 약속 이름 · 오후 2시 · 주소 · 업체 화면 주소(전화 · 메모 0)', e.title === '한솔테크(주) 1차 미팅' && e.clock === 840 && e.place.startsWith('서울특별시') && e.url === 'https://os.example/ops/clients/c1' && !JSON.stringify(e).includes('010'), e)
const g = new URL(G.googleCalUrl(e))
check('구글 달력 — 한국 오후 2시 = 세계시 05시 ~ 06시 · 서울 · 제목 · 장소', g.host === 'calendar.google.com' && g.searchParams.get('dates') === '20261231T050000Z/20261231T060000Z' && g.searchParams.get('ctz') === 'Asia/Seoul' && g.searchParams.get('text') === '한솔테크(주) 1차 미팅' && g.searchParams.get('location') === rec().businessAddress, g.searchParams.get('dates'))
const early = G.calEventOf(rec({ nextAction: '조찬 미팅 · 오전 8시' }))!
check('아침 8시 약속 — 세계시로는 전날 밤 23시', new URL(G.googleCalUrl(early)).searchParams.get('dates') === '20261230T230000Z/20261231T000000Z')
const day = G.calEventOf(rec({ nextAction: '1차 미팅' }))!
check('시각을 안 정한 약속 — 하루 종일(끝은 다음 날 · 해가 넘어가도)', day.clock === null && new URL(G.googleCalUrl(day)).searchParams.get('dates') === '20261231/20270101')
const ics = G.icsOf(e, '2026-12-30T00:10:20.123Z')
const unfold = ics.replace(/\r\n /g, '')
check('달력 파일 — 머리 · 끝 · 고유 번호 · 만든 때 · 시작 · 끝', unfold.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') && unfold.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n') && unfold.includes('UID:c1-2026-12-31-840@') && unfold.includes('DTSTAMP:20261230T001020Z\r\n') && unfold.includes('DTSTART:20261231T050000Z\r\nDTEND:20261231T060000Z\r\n'), unfold)
check('달력 파일 — 하루 전 · 1시간 전에 울린다', (unfold.match(/BEGIN:VALARM/g) ?? []).length === 2 && unfold.includes('TRIGGER:-P1D') && unfold.includes('TRIGGER:-PT1H'))
check('달력 파일 — 쉼표 · 쌍반점은 부호로 · 줄바꿈은 모두 CRLF', unfold.includes('LOCATION:서울특별시 강남구 테헤란로 123\\, 4층 401호 (역삼동)') && !/[^\r]\n/.test(ics))
const long = G.icsOf({ ...e, title: '아주 긴 이름의 주식회사 한솔테크놀로지엔지니어링 대표님과 1차 미팅, 제안 설명 😀 그리고 공장 둘러보기' }, '2026-12-30T00:10:20Z')
const enc = new TextEncoder()
check('달력 파일 — 한 줄 75바이트까지 · 이으면 글자가 깨지지 않는다', long.split('\r\n').every((l) => enc.encode(l).length <= 75) && long.replace(/\r\n /g, '').includes('SUMMARY:아주 긴 이름의 주식회사 한솔테크놀로지엔지니어링 대표님과 1차 미팅\\, 제안 설명 😀 그리고 공장 둘러보기'))
const dayIcs = G.icsOf(day, '2026-12-30T00:10:20Z')
check('달력 파일(하루 종일) — 날짜만 · 전날 저녁 6시', dayIcs.includes('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101') && dayIcs.includes('TRIGGER:-PT6H'))
check('파일 이름 — 영문 · 끝은 .ics(한글 이름을 지우는 브라우저가 있다)', G.icsName(e) === 'appointment-2026-12-31.ics', G.icsName(e))
check('날짜 · 할 일이 없으면 달력 칸 없음', G.calEventOf(rec({ nextActionDueDate: '' })) === null && G.calEventOf(rec({ nextAction: '' })) === null)

/* 5. 약속이 바뀌면 */
const put = G.withCalOpened(cafe, { date: '2026-12-31', text: '1차 미팅 · 오후 2시' }, '2026-12-30T00:00:00.000Z')
check('달력을 연 때를 적는다 — 만나는 곳은 그대로 · 지금 약속이면 알리지 않는다', G.calOpened(put) && put.apptGo?.place === '강남역 스타벅스' && G.calStale(put, T) === '')
check('시각 · 날짜가 바뀌면 예전 때를 알린다', G.calStale({ ...put, nextAction: '1차 미팅 · 오후 4시' }, T) === '12월 31일(목) 오후 2시' && G.calStale({ ...put, nextActionDueDate: '2027-01-05' }, T) === '12월 31일(목) 오후 2시', G.calStale({ ...put, nextAction: '1차 미팅 · 오후 4시' }, T))
check('약속을 비워도(취소) 알린다 · 이미 지난 때는 말하지 않는다', G.calStale({ ...put, nextAction: '', nextActionDueDate: '' }, T) !== '' && G.calStale({ ...put, nextActionDueDate: '2027-01-05' }, '2027-01-01') === '' && G.calStale({ ...put, nextActionDueDate: '2027-01-05' }, '2026-12-31', 15 * 60) === '')
check('시각을 다르게 적었을 뿐(오후 2시 = 14:00 꼴)이면 같은 약속', G.calStale({ ...put, nextAction: '1차 미팅 · 2시' }, T) === '')
check('그사이 약속이 바뀌었으면 적지 않는다', G.withCalOpened({ ...cafe, nextAction: '2차 미팅' }, { date: '2026-12-31', text: '1차 미팅 · 오후 2시' }, 'x').apptGo?.cal === undefined)
check('만나는 곳을 고쳐도 달력 기록은 남는다', G.withApptPlace(put, '2026-12-31', '회사 앞 카페').apptGo?.cal?.date === '2026-12-31')
check('저장 · 다시 읽기 — 달력 기록 그대로', normalizeClientOps(put).apptGo?.cal?.text === '1차 미팅 · 오후 2시')

/* 6. 보낼 안내 — 다른 곳에서 만나면 장소도 */
const meet = (r: ClientOpsRecord) => outboundNotices([r], T, '김컨설', [r]).find((n) => n.kind === 'meet')?.text ?? ''
check('약속 안내 — 적어 둔 다른 곳은 같이 확인 · 회사 주소는 적지 않는다', meet(cafe).includes('장소: 강남역 스타벅스') && !meet(rec()).includes('장소') && !meet(rec()).includes('테헤란로'), meet(cafe))
check('약속이 옮겨지면 예전 장소를 말하지 않는다', !meet({ ...cafe, nextActionDueDate: '2026-12-30' }).includes('스타벅스'))

const call = { ...cafe, nextAction: '전화 상담 · 오후 2시' }
check('같은 날이어도 통화 · 화상 · 우리 사무실로 바뀌면 예전 장소를 말하지 않는다', !meet(call).includes('스타벅스') && !meet({ ...cafe, nextAction: '화상 미팅 · 오후 2시' }).includes('스타벅스') && !meet({ ...cafe, nextAction: '저희 사무실 방문 · 오후 2시' }).includes('스타벅스') && G.placeOf(call).from === 'none', [meet(call), G.placeOf(call)])
check('… 같은 꼴(1차 미팅 → 2차 미팅)이면 그 곳 그대로 · 바뀐 약속에서는 한 번 누르게', meet({ ...cafe, nextAction: '2차 미팅 · 오후 2시' }).includes('스타벅스') && G.lastPlace(call) === '강남역 스타벅스' && G.lastPlace(cafe) === '')
check('괄호를 붙여 쓴 도로명주소도 주소', G.looksAddress('서울 마포구 월드컵북로 396(상암동, 누리꿈스퀘어) 비즈니스타워 3층') && !G.looksAddress('강남역 스타벅스'))
check('저장 · 다시 읽기 — 약속 꼴도 그대로', normalizeClientOps(cafe).apptGo?.kind === 'visit')

/* 7. 말로 */
const clients = [{ id: 'c1', companyName: '한솔테크(주)' }]
const say = (q: string) => planCommand(q, { clients, today: T } as unknown as Parameters<typeof planCommand>[1]) as unknown as { path?: string; kind?: string } | null
const goes = ['한솔테크 네이버지도로 보여 줘', '한솔테크 방문 폰 달력에 담아 줘', '한솔테크 길찾기 열어 줘', '한솔테크 지도로 열어 줘', '한솔테크 길 안내해 줘', '한솔테크 미팅 휴대폰 달력에 넣어 줘', '한솔테크 약속 구글 캘린더에 넣어 줘', '한솔테크 내 달력에 넣어 줘']
for (const q of goes) check(`말 — ${q}`, JSON.stringify(say(q)).includes('?go=1'), say(q))
const not = ['한솔테크 계약서 보내기 휴대폰 달력에 추가해 줘', '한솔테크 세금계산서 발행 내 캘린더에 등록해 줘', '한솔테크 견적서 보내기 내 캘린더에 넣어 줘', '한솔테크 잔금 받을 날 휴대폰 달력에 넣어 줘', '한솔테크 서류 요청 마감 내 달력에 넣어 줘', '한솔테크 기술지도 보고서 열어 줘', '한솔테크 경영지도 보고서 보여 줘', '한솔테크 현장지도 보고 일정 열어 줘', '한솔테크 찾아오는 길 안내 문자 써 줘', '한솔테크 미팅 내 달력에 넣었어', '한솔테크 내 달력에서 미팅 빼 줘', '일정 열어 줘', '내일 3시 한솔테크 미팅 달력에 넣어 줘', '내일 한솔테크 미팅 일정에 넣어 줘', '달력 보여 줘']
for (const q of not) check(`말(아님) — ${q}`, !JSON.stringify(say(q)).includes('?go=1'), say(q))

console.log(`goOut: ${pass} passed · ${fail} failed`)
if (fail) process.exit(1)
