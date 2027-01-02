/** D-1016 들은 말에서 다음 약속 · 회사 숫자 읽기 — 날짜마다 '무엇의 날인지' 를 가리는지 표로 잰다 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { customerWho } from '../customerWho'
import { newDocRequest, requestSummary, todoRequestProgress, withDocRequest, withItemDone } from '../docRequests'
import { talkNumbers } from '../homeAsk/homeTalk'
import { talkNext } from '../homeAsk/talkAppt'
import { readMeeting, withMeetingRecord } from '../meetingMemo'
import { datedPromises, newPromisedDocs, withDatedPromises } from '../promisedDocs'
import { undoAppt, withApptResult } from '../apptResult'
import { applyTalk, talkFound } from '../homeAsk/talkApply'
import { outboundNotices, withNoticeSent } from '../outbound'
import { readFact } from '../customerFacts'
import { APPT_CASES, NUMBER_CASES, WHO_CASES } from './talkCases'

let pass = 0
let fail = 0
const ok = (cond: boolean, name: string, extra = '') => {
  if (cond) pass++
  else {
    fail++
    console.error(`✗ ${name}${extra ? ` — ${extra}` : ''}`)
  }
}

const T = '2027-01-13' // 수요일
const next = (rows: [string, string][], today = T, met = today) => {
  for (const [said, want] of rows) {
    const n = talkNext(said, today, met)
    const got = n ? `${n.date.slice(2)} ${n.text}` : '-'
    ok(got === want, `다음 약속: ${said}`, `${got} (바른 값 ${want})`)
  }
}

// ① 약속이 아닌 날 — 기한 · 되풀이 · 만기 · 안 되는 날
next([
  ['다음 주 화요일 2시 미팅. 대출이 안 된대. 2월 10일에 만기 돌아온대', '27-01-19 미팅 · 2시'],
  ['다음 주 화요일 2시에 2차 미팅하기로 했어. 이번 주는 바쁘시대. 부가세 신고가 25일까지래', '27-01-19 2차 미팅 · 2시'],
  ['다음 주 화요일 2시 방문하기로. 대표님 수요일은 휴무래. 재무제표는 금요일까지 준비해 주신대', '27-01-19 방문 · 2시'],
  ['다음 주 화요일 2시 미팅. 재무제표를 아직 못 해서 1월 29일까지 주신대', '27-01-19 미팅 · 2시'],
  ['이번 주는 2차 미팅이 어렵대. 재무제표는 금요일까지 보내 주신대', '-'],
  ['통화 안 됨. 1월 20일까지 회신 달라고 문자 남김', '-'],
  ['2차 미팅 전에 1월 20일까지 재무제표 보내 주시기로', '-'],
  ['2차 미팅 전에 1월 20일에 재무제표 보내 주시기로', '-'],
  ['재무제표는 1월 20일까지 주시면 2차 미팅 때 보기로', '-'],
  ['2차 미팅 때 보여 드릴 자료는 1월 20일까지 준비하기로', '-'],
  ['금요일까지 서류 받아서 다음 주 화요일에 방문하기로', '27-01-19 방문'],
  ['월요일마다 회의가 있어서 화요일에 방문하기로', '27-01-19 방문'],
  ['25일 급여일이라 26일에 뵙기로', '27-01-26 미팅'],
  ['금요일 3시까지 서류 보내기로', '-'],
  ['화요일 2시까지 오시기로 했어', '27-01-19 미팅 · 2시'],
  ['화요일 3시부터 5시까지 미팅', '27-01-19 미팅 · 3시'],
])

// ② 이미 만난 이야기 · 머리말
next([
  ['1/13 1차 미팅\n직원 12명\n다음 주 화요일 2시에 다시 방문하기로', '27-01-19 방문 · 2시'],
  ['오늘 1차 미팅 진행. 다음 주 화요일 2시에 다시 뵙기로 함', '27-01-19 미팅 · 2시'],
  ['1/12 1차 미팅. 직원 12명. 다음 주 화요일 2시에 다시 방문하기로', '27-01-19 방문 · 2시'],
  ['1/12 1차 미팅. 직원 12명', '-'],
  ['화요일에 방문해서 사업계획서 받았음', '-'],
  ['월요일에 통화했을 때는 관심 없다고 하셨음', '-'],
  ['지난 화요일에 방문했어', '-'],
  ['지난 화요일 미팅에서 목요일 2시에 뵙기로 했어', '27-01-14 미팅 · 2시'],
  ['어제 통화에서 목요일에 방문하기로 했어', '27-01-14 방문'],
  ['12월 3일에 방문했어', '-'],
  ['화요일에 방문했고 직원 12명', '-'],
  ['목요일 2시에 만났어', '-'],
  ['오늘 방문 잘 했고 다음 주 수요일 2시에 다시 뵙기로 했습니다', '27-01-20 미팅 · 2시'],
])

// ③ 흔한 약속 말
next([
  ['화요일 2시에 뵙는 걸로 했어', '27-01-19 미팅 · 2시'],
  ['화요일 2시로 방문 말씀드렸어', '27-01-19 방문 · 2시'],
  ['1월 20일 2시 방문 예약했음', '27-01-20 방문 · 2시'],
  ['1월 20일 2시 방문 일정 확인했음', '27-01-20 방문 · 2시'],
  ['다음 주 화요일 3시 미팅 (수요일은 안 됨)', '27-01-19 미팅 · 3시'],
  ['다음 주 화요일 3시 방문 - 대표님 바쁘셔서 30분만', '27-01-19 방문 · 3시'],
  ['다음 주 화요일 오후 2시에 2차 미팅하기로 했어', '27-01-19 2차 미팅 · 오후 2시'],
  ['1월 27일 수요일 오후 2시에 2차 미팅하기로', '27-01-27 2차 미팅 · 오후 2시'],
  ['2/3 수요일 10시 방문', '27-02-03 방문 · 10시'],
  ['27일(수) 오후 2시 2차 미팅', '27-01-27 2차 미팅 · 오후 2시'],
  ['목요일에 세무사님도 같이 뵙기로 했어', '27-01-14 미팅'],
  ['대표님이 20일에 2차 미팅 하자고 하셨어', '27-01-20 2차 미팅'],
  ['내일 오후 3시에 전화 주신대', '27-01-14 통화 · 오후 3시'],
  ['금요일에 방문한다고 하셨어', '27-01-15 방문'],
  ['2차 미팅은 27일 그대로 하기로', '27-01-27 2차 미팅'],
  ['한 달 뒤에 다시 뵙기로', '27-02-13 미팅 날짜 잡기'],
])

// ④ 안 되는 날 · 옮긴 날
next([
  ['다음 주 화요일은 어렵고 목요일 3시에 2차 미팅', '27-01-21 2차 미팅 · 3시'],
  ['2차 미팅은 다음 주 화요일은 안 되고 목요일 3시로 하재', '27-01-21 2차 미팅 · 3시'],
  ['목요일 2시 미팅을 금요일 3시로 변경', '27-01-15 미팅 · 3시'],
  ['2차 미팅은 화요일에서 목요일로 바꿨어', '27-01-14 2차 미팅'],
  ['화요일 2시에 만나자고 하셨는데 제가 안 돼서 수요일 2시로 바꿨어', '27-01-20 미팅 · 2시'],
  ['화요일 2시에 2차 미팅하기로 했다가 목요일 3시로 바꿨어', '27-01-14 2차 미팅 · 3시'],
  ['화요일이 안 되면 목요일에 방문하기로', '-'],
  ['화요일 3시는 어렵고 4시에 방문하기로', '27-01-19 방문 · 4시'],
  ['화요일 미팅은 취소하고 목요일 2시에 만나기로', '27-01-14 미팅 · 2시'],
  ['이번 주는 출장이라 다음 주 화요일 2시에 뵙기로', '27-01-19 미팅 · 2시'],
  ['화요일에 못 가니까 수요일에 방문', '27-01-20 방문'],
  ['대표님이 목요일에 병원 가셔서 금요일 2시에 만나기로', '27-01-15 미팅 · 2시'],
  ['화요일 2시 미팅하기로 했는데 그날 안 된대', '-'],
  ['화요일 미팅은 어렵대', '-'],
])

// ⑤ 남의 약속 · 여러 약속
next([
  ['화요일에 세무사 미팅 있대. 2차 미팅은 목요일 2시', '27-01-14 2차 미팅 · 2시'],
  ['거래처 미팅이 화요일이라 목요일 3시에 2차 미팅', '27-01-14 2차 미팅 · 3시'],
  ['은행 방문은 수요일이래', '-'],
  ['다음 주 화요일에 직원 면담한대', '-'],
  ['경쟁사 미팅이 내일 있대', '-'],
  ['다음 주 화요일 2시 미팅, 월요일에 확인 전화 드리기로', '27-01-19 미팅 · 2시'],
  ['2차 미팅은 다음 주 수요일 10시. 그 전에 금요일에 통화하기로', '27-01-20 2차 미팅 · 10시'],
  ['2차 미팅은 1월 20일, 3차 미팅은 1월 27일', '27-01-20 2차 미팅'],
  ['미팅 전에 금요일에 연락하기로', '27-01-15 통화'],
])

// ⑥ 날을 못 박지 않은 말은 '날짜 잡기' — 그 주 월요일 약속으로 고객에게 안내가 나가지 않게
next([
  ['다음 주에 만나재', '27-01-18 미팅 날짜 잡기'],
  ['2월 중에 다시 방문하기로', '27-02-01 방문 날짜 잡기'],
  ['다음 달 초에 2차 미팅하기로', '27-02-01 2차 미팅 날짜 잡기'],
])

// 적는 꼴 — 받아 적은 숫자 · 14:00 · 줄인 요일 · 쉼표
next([
  ['다음 주 수요일 오후 두 시에 2차 미팅', '27-01-20 2차 미팅 · 오후 2시'],
  ['1월 20일 14:00 2차 미팅', '27-01-20 2차 미팅 · 14시'],
  ['1월 20일 14:30 방문', '27-01-20 방문 · 14시 30분'],
  ['다음주 화 2시 미팅', '27-01-19 미팅 · 2시'],
  ['차주 목요일 2시 미팅', '27-01-21 미팅 · 2시'],
  ['다음 주 화요일 2시, 2차 미팅', '27-01-19 2차 미팅 · 2시'],
  ['2차 미팅, 1월 20일 2시', '27-01-20 2차 미팅 · 2시'],
  ['다음 주 월요일은 창립기념일이라 화요일에 방문하래', '27-01-19 방문'],
  ['매주 화요일에 회의라서 수요일에 방문하기로', '27-01-20 방문'],
  ['1월 25일부터 27일까지 출장이라 28일에 방문', '27-01-28 방문'],
])

// ⑦ 지난 미팅을 오늘 적을 때 — 만난 날부터 세고, 그날이 이미 지났으면 오늘부터
next([['다음 주 화요일 2시에 2차 미팅', '27-01-19 2차 미팅 · 2시']], T, '2027-01-08')
next([['다음 주 목요일 2시에 2차 미팅', '27-01-14 2차 미팅 · 2시']], T, '2027-01-08')
next([['내일 통화하기로', '27-01-14 통화']], T, '2027-01-12')
next([['1월 12일에 2차 미팅', '-']], T, '2027-01-08')

// ⑧ 회사 숫자 — 월 매출 · 매출채권 · 목표 · 지난 값 · 개인 재산 · 한 곳의 직원 수
for (const [said, want] of [
  ['월 매출 3억 정도래', '-'],
  ['한 달 매출이 3억이래', '-'],
  ['매출채권이 8억이래', '-'],
  ['작년 매출 35억 올해 목표 50억', '매출2026=35억원,올해 예상 매출2027=50억원'],
  ['올해 매출 목표 50억', '올해 예상 매출2027=50억원'],
  ['매출 20억이었는데 35억으로 늘었대', '매출=35억원'],
  ['작년 매출이 20억이었대', '매출2026=20억원'],
  ['개인 자산 20억', '-'],
  ['유동자산 5억', '-'],
  ['직원 2명 곧 그만둔대', '-'],
  ['작년까지 직원 20명 있었는데 지금은 12명', '직원 수=12명'],
  ['직원 20명까지 늘리고 싶대', '-'],
  ['본사 직원 5명 공장 직원 20명', '-'],
  ['직원 12명 만 60세 이상 3명', '직원 수=12명'],
  ['지인 소개로 만남 매출 35억 직원 12명', '매출=35억원,직원 수=12명'],
  ['지인은 매출 35억 하신대', '-'],
  ['직원 12명이래', '직원 수=12명'],
  ['직원 32명이고 매출 35억', '직원 수=32명,매출=35억원'],
  ['직원이 15명에서 12명으로 줄었대', '직원 수=12명'],
  ['직원 열두 명이고 매출 삼십오억', '직원 수=12명,매출=35억원'],
  ['매출은 35억쯤 나오고 직원은 12명', '매출=35억원,직원 수=12명'],
  ['매출이 50억에서 35억으로 줄었대', '매출=35억원'],
  ['매출이 월 3억쯤', '-'],
  ['총자산 40억 부채 15억', '자산=40억원,부채=15억원'],
] as [string, string][]) {
  const got = talkNumbers(said, 2027).map((n) => `${n.label}${n.asOf}=${n.display}`).join(',') || '-'
  ok(got === want, `숫자: ${said}`, `${got} (바른 값 ${want})`)
}

// ⑨ 고객에게 나가는 글의 부르는 말
for (const [contact, rep, want] of [
  ['경리 김민수', '', '김민수님'],
  ['부장 이영희', '', '이영희 부장님'],
  ['김민수 (경리)', '', '김민수님'],
  ['이영희(부장)', '', '이영희 부장님'],
  ['홍길동 책임', '', '홍길동 책임님'],
  ['홍길동 연구원', '', '홍길동 연구원님'],
  ['홍길동 과장 010-1234-5678', '', '홍길동 과장님'],
  ['해외영업팀', '', '해외영업팀 담당자님'],
  ['영업팀 김민수', '', '김민수님'],
  ['김민수', '', '김민수 대표님'],
  ['대표 김민수', '', '김민수 대표님'],
  ['', '홍길동 이사', '홍길동 이사님'],
  ['', '홍길동 전무', '홍길동 전무님'],
  ['', '홍길동 대표이사', '홍길동 대표님'],
  ['', '대표이사:홍길동', '홍길동 대표님'],
  ['', '확인중', '대표님'],
  ['', '', '대표님'],
  ['이과장', '', '이과장님'],
] as [string, string, string][]) {
  const got = customerWho({ contactName: contact, representativeName: rep })
  ok(got === want, `부르는 말: ${contact || rep || '(빈 칸)'}`, `${got} (바른 값 ${want})`)
}

// ⑩ 부탁해 둔 서류의 새 약속 — 말한 서류만 미룬다
const AT = '2027-01-02T01:00:00.000Z'
const base = normalizeClientOps({ id: 'c1', companyName: '우일산업', status: 'waiting', services: {}, documents: {}, fees: [], updatedAt: AT, createdAt: AT, archivedAt: null } as never) as ClientOpsRecord
const asked = (() => {
  const req = newDocRequest(base, { id: 'r1', title: '서류 요청', text: '1. 최근 재무제표\n2. 주주명부\n3. 정관', today: '2027-01-08', nowIso: '2027-01-08T01:00:00Z', todoId: 't1' })
  return req ? withDocRequest(base, req) : base
})()
let seq = 0
const late = (memo: string) => withDatedPromises(asked, datedPromises(memo, asked, T), `${T}T01:00:00Z`, () => `n${++seq}`)
const shape = (r: typeof base) => (r.docRequests ?? []).map((q) => `${q.items.map((i) => i.label).join('+')}@${q.dueOn?.slice(5) ?? '-'}`).join(' | ')
ok(shape(late('정관은 2월 말에 보내 주신대')) === '최근 재무제표+주주명부@- | 정관@02-28', '서류 하나만 늦게 — 나머지는 그대로', shape(late('정관은 2월 말에 보내 주신대')))
ok(requestSummary(late('정관은 2월 말에 보내 주신대'), '2027-01-20')?.due === '', '늦는 서류 하나 때문에 나머지 독촉이 멈추지 않는다')
ok(shape(late('재무제표랑 주주명부랑 정관 다음 주 금요일까지 보내 주신대')) === '최근 재무제표+주주명부+정관@01-22', '모두 같은 날 — 요청 하나 그대로', shape(late('재무제표랑 주주명부랑 정관 다음 주 금요일까지 보내 주신대')))
ok(shape(late('재무제표는 금요일까지, 주주명부는 다음 주 금요일까지, 정관은 2월 말에 보내 주신대')) === '최근 재무제표@01-15 | 주주명부@01-22 | 정관@02-28', '날이 다르면 줄도 셋', shape(late('재무제표는 금요일까지, 주주명부는 다음 주 금요일까지, 정관은 2월 말에 보내 주신대')))
ok(late('정관은 2월 말에 보내 주신대').docRequests?.every((q) => q.todoId === 't1') === true, '확인 할 일은 나뉜 줄이 같이 쓴다(마지막 서류까지 받아야 끝)')

// ⑪ 만난 날 기준 — 서류와 약속이 같은 날로
const memo = '재무제표는 다음 주 화요일까지 보내 주시기로. 다음 주 화요일 2시에 2차 미팅'
const read = readMeeting(memo, base, 1, T, 10 * 60, '2027-01-08')
ok(read.promised[0]?.due === '2027-01-19' && read.next?.date === '2027-01-19', '1/8 미팅을 1/13 에 — 다음 주 화요일은 둘 다 1/19', `${read.promised[0]?.due} · ${read.next?.date}`)
ok(newPromisedDocs('재무제표는 1월 10일까지 주신대', base, '2027-01-08', T)[0]?.due === '2027-01-10', '날짜로 말한 기한은 지났어도 그날')

// ⑫ 잡아 둔 약속 — 서류 기한 · 시각 없는 되풀이가 덮지 않는다
const kept = { ...base, nextAction: '2차 미팅 · 오전 10시', nextActionDueDate: '2027-01-27' }
const keep = (t: string) => {
  const r = readMeeting(t, kept, 1, T, 10 * 60)
  return `${r.next?.date} ${r.next?.text}`
}
ok(keep('2차 미팅 전에 1월 20일까지 재무제표 보내 주시기로') === '2027-01-27 2차 미팅 · 오전 10시', '2차 미팅 전에 받을 서류의 기한은 약속이 아니다', keep('2차 미팅 전에 1월 20일까지 재무제표 보내 주시기로'))
ok(keep('2차 미팅은 27일 그대로 하기로') === '2027-01-27 2차 미팅 · 오전 10시', '그대로 하기로 — 시각도 그대로', keep('2차 미팅은 27일 그대로 하기로'))
ok(keep('2차 미팅은 28일 3시로 옮기기로') === '2027-01-28 2차 미팅 · 오후 3시', '옮기면 새 날로', keep('2차 미팅은 28일 3시로 옮기기로'))
const saved = withMeetingRecord(kept, { round: 1, roundNo: 1, text: '2차 미팅 전에 1월 20일까지 재무제표 보내 주시기로', asks: [], heard: true, docs: true, next: null, move: false }, { today: T, at: `${T}T01:00:00Z`, nowMin: 600 }).next
ok(saved.nextActionDueDate === '2027-01-27' && saved.docRequests?.[0]?.dueOn === '2027-01-20', '저장해도 약속은 1/27 · 서류는 1/20까지', `${saved.nextActionDueDate} · ${saved.docRequests?.[0]?.dueOn}`)

// ⑬ 큰 표 — 독립 검토가 만든 문장 · 새로 지은 문장
for (const [said, want] of APPT_CASES) {
  const n = talkNext(said, T)
  const got = n ? `${n.date.slice(5)} ${n.text}` : '-'
  ok(got === want, `표 약속: ${said}`, `${got} (바른 값 ${want})`)
}
for (const [said, want] of NUMBER_CASES) {
  const got = talkNumbers(said, 2027).map((k) => `${k.label}${k.asOf}=${k.display}`).join(',') || '-'
  ok(got === want, `표 숫자: ${said}`, `${got} (바른 값 ${want})`)
}
for (const [rep, contact, title, want] of WHO_CASES) {
  const got = customerWho({ representativeName: rep, contactName: contact, contactTitle: title })
  ok(got === want, `표 부르는 말: ${rep || contact} ${title}`, `${got} (바른 값 ${want})`)
}

// ⑭ 옛 해의 숫자가 새 해를 덮지 않는다 · 적힌 앞날 약속을 바꾸는 약속은 was 를 달고 온다(저절로 적는 자리는 묻는다)
const with28 = applyTalk(base, talkFound('작년 매출 28억', base, T), AT)
const with20 = applyTalk(with28, talkFound('재작년 매출 20억', with28, T), AT)
ok(readFact(with20, 'revenue')?.value === '2800000000', '재작년 20억이 작년 28억을 덮지 않는다', String(readFact(with20, 'revenue')?.value))
const heardNext = talkFound('다음 주 화요일 2시에 방문하기로', kept, T).next
ok(!!heardNext?.was?.includes('2차 미팅') && heardNext.date === '2027-01-19', '적힌 앞날 약속이 있으면 was', JSON.stringify(heardNext))
ok(!talkFound('다음 주 화요일 2시에 방문하기로', { ...kept, nextActionDueDate: '2027-01-08' }, T).next?.was, '지난 약속은 묻지 않고 바꾼다')

// ⑮ 나뉜 요청 — 아직 기다리는 서류가 있으면 '모두 받았습니다' 라고 하지 않는다 · 확인 할 일은 마지막 서류까지
const doneAt = '2027-01-15'
const plan = withApptResult(
  { ...asked, nextAction: '방문 · 오후 2시', nextActionDueDate: T },
  { outcome: 'done', memo: '정관은 2월 말에 보내 주신대', doneOn: T, next: null, heard: true, docs: true, move: false } as Parameters<typeof withApptResult>[1],
  { today: T, at: `${T}T03:00:00.000Z` },
).next
const twoRaw = ['최근 재무제표', '주주명부'].reduce((r, l) => withItemDone(r, 'r1', l, doneAt), plan)
// D-1134 만나고 온 날이면 '잘 받았습니다' 는 만난 뒤 글에 같이 나간다(한 통)
const together = outboundNotices([twoRaw], doneAt)
ok(together.filter((n) => n.kind === 'got').length === 0 && together.some((n) => n.kind === 'met' && /서류 잘 받았습니다/.test(n.text) && !/모두/.test(n.text) && /1\. 정관 \(2월 28일까지 주시기로 하신 것\)/.test(n.text)), '만나고 온 날에는 받은 안내와 감사 인사가 한 통', JSON.stringify(together.map((n) => [n.kind, n.text])))
const two = { ...twoRaw, notices: { ...twoRaw.notices, [`met:${T}`]: T } }
const gotNote = outboundNotices([two], doneAt).filter((n) => n.kind === 'got')
ok(gotNote.length === 1 && !/모두/.test(gotNote[0].text) && /1\. 정관 \(2월 28일까지 주시기로 하신 것\)/.test(gotNote[0].text) && /말씀하신 날에 맞춰/.test(gotNote[0].text), '받은 안내에 아직 기다리는 정관이 같이', gotNote[0]?.text)
ok(gotNote[0]?.title === '서류 2가지 받음 · 남은 1가지' && gotNote[0]?.todoId === undefined, '확인 할 일은 아직 끝내지 않는다', gotNote[0]?.title)
ok(JSON.stringify(todoRequestProgress([two], doneAt).get('t1')) === JSON.stringify({ got: 2, total: 3, done: false }), '할 일 줄의 서류 수는 나뉜 줄을 합쳐서', JSON.stringify(todoRequestProgress([two], doneAt).get('t1')))
const sentTwo = withNoticeSent(two, gotNote[0], doneAt)
ok(sentTwo.record.docRequests?.find((r) => r.id === 'r1')?.closedAt === doneAt && requestSummary(sentTwo.record, doneAt)?.total === 1, '보냈어요 — 다 받은 요청만 끝난다')
const partId = plan.docRequests?.find((r) => r.id !== 'r1')?.id ?? ''
const last = withItemDone(sentTwo.record, partId, '정관', '2027-02-26')
const lastNote = outboundNotices([last], '2027-02-26').filter((n) => n.kind === 'got')
ok(lastNote.length === 1 && /모두 잘 받았습니다/.test(lastNote[0].text) && lastNote[0].todoId === 't1', '마지막 서류까지 받으면 모두 받았다고 · 확인 할 일도 끝', lastNote[0]?.text)
// 둘을 같은 날 받으면 한 통 · 되돌리면 둘 다 다시
const both = withItemDone(two, partId, '정관', doneAt)
const bothNote = outboundNotices([both], doneAt).filter((n) => n.kind === 'got')
const bothSent = bothNote[0] ? withNoticeSent(both, bothNote[0], doneAt) : null
ok(
  bothNote.length === 1 && /모두 잘 받았습니다/.test(bothNote[0].text) && /3\. 정관/.test(bothNote[0].text) && bothNote[0].todoId === 't1' &&
    !!bothSent && (bothSent.record.docRequests ?? []).every((r) => r.closedAt === doneAt) && outboundNotices([bothSent.record], doneAt).filter((n) => n.kind !== 'met').length === 0 &&
    outboundNotices([bothSent.undo(bothSent.record)], doneAt).filter((n) => n.kind === 'got').length === 1,
  '요청이 둘이어도 한 통 — 보내면 둘 다 끝 · 되돌리면 다시 뜬다',
)

// ⑯ 되돌리기 — 나뉜 요청이 다시 한 줄로(그 사이 받은 표시는 그대로)
const before16 = { ...asked, nextAction: '방문 · 오후 2시', nextActionDueDate: T }
const labels = (r: ClientOpsRecord) => (r.docRequests ?? []).map((q) => q.items.map((i) => `${i.label}${i.doneAt ? '✓' : ''}`).join('+')).join(' | ')
ok(labels(undoAppt(plan, before16, plan)) === '최근 재무제표+주주명부+정관', '그대로 되돌리기', labels(undoAppt(plan, before16, plan)))
const ticked = withItemDone(withItemDone(plan, 'r1', '최근 재무제표', T), partId, '정관', T)
ok(labels(undoAppt(ticked, before16, plan)) === '최근 재무제표✓+주주명부+정관✓', '그 사이 받은 표시를 지키며 되돌리기', labels(undoAppt(ticked, before16, plan)))

console.log(`${pass} passed, ${fail} failed`)
if (fail > 0) process.exitCode = 1
