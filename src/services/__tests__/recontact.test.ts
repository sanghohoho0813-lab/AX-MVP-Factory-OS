/** D-1026 상담 뒤 조용해진 잠재고객 — 언제 · 왜 · 뭐라고 · 겹치지 않게 · 확인 안 한 말 0 */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { againBoardOnly, againText, journalTouch, lastContact, recontactNow, recontactOf, recontacts, recontactsToday, withAgainSkipped } from '../recontact'
import { againNoticeNow, outboundNotices, withNoticeSent, NOTICE_KIND_WORD } from '../outbound'
import { buildDecisions } from '../decisions'
import { noticeSection } from '../assistant/turn'
import { briefInputOf } from '../command/briefInput'
import { briefResult } from '../command/askCommand'
import { clientTextResult } from '../command/clientCommand'
import { planCommand } from '../command/router'
import { runListAsk } from '../command/listRun'
import { withProposal } from '../proposalRecord'
import { contactRead, type ContactRead } from '../contactLine'
import { missesOf } from '../missed'
import { talkedOn } from '../recontact'
import { withSalesStage } from '../salesPipeline'
import { withScenarioAnswer } from '../scenarioAnswers'
import { hasNext, journalReview, noNextKey, reviewPeriod, startWeek, withNoNext } from '../journalReview'
import { reviewContext } from '../journalReviewAi'

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log('FAIL ', name, got === undefined ? '' : JSON.stringify(got).slice(0, 900))
  }
}
const T = '2026-12-29'
const ago = (n: number): string => new Date(Date.parse(`${T}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
const at = (n: number): string => `${ago(n)}T03:00:00.000Z`
const sales = (stage: string, moved: number, over: object = {}) => ({
  stage, source: '', referrer: '', interests: [], concern: '', expectedFee: null, movedAt: at(moved),
  history: stage === 'lead' ? [{ at: at(moved), from: null, to: 'lead' }] : [{ at: at(moved + 5), from: null, to: 'lead' }, { at: at(moved), from: 'lead', to: stage }],
  ...over,
})
const rec = (id: string, over: object = {}): ClientOpsRecord =>
  normalizeClientOps({ id, companyName: `${id}상사`, representativeName: '김대표', contactPhone: '010-1111-2222', status: 'waiting', createdAt: at(120), updatedAt: at(0), activity: [], ...over } as never)
const j = (over: object): JournalEntry => ({ id: `j${Math.round(Math.random() * 1e9)}`, workspaceId: null, ownerId: 'u', entryDate: T, entryType: 'note', content: '', clientId: null, projectId: null, serviceKey: null, dueDate: '', completed: false, completedAt: null, pinned: false, createdAt: at(0), updatedAt: at(0), ...over }) as never
/** 확인하지 않은 말 — 새 소식 · 바뀐 제도 · 돈 · 가능성 */
const MADE_UP = /새로 나온|달라진|일정이 있|요건|한도|보증|금리|혜택|가능성|추천|\d+\s*(?:만|억)|원\b|정책자금 (?:이|·)/

/* ---- 마지막 연락 ---- */
{
  const quiet = rec('가', { sales: sales('m1done', 40) })
  check('L1 기록을 고친 날(updatedAt 오늘)은 연락이 아니다 — 단계 옮긴 날', lastContact(quiet) === ago(40), lastContact(quiet))
  check('L2 등록만 한 곳(처음 단계 그대로)은 연락 기록 없음', lastContact(rec('나', { sales: sales('lead', 40) })) === '')
  const tm = journalTouch([
    j({ clientId: '가', entryType: 'call', entryDate: ago(3), content: '김대표님 통화' }),
    j({ clientId: '나', entryDate: ago(2), content: '가격표 정리' }),
    j({ clientId: '다', entryDate: ago(4), content: '사무실 방문 — 청년 채용 이야기' }),
    j({ clientId: '라', entryType: 'follow_up', dueDate: ago(-2), content: '견적 보내기' }),
    j({ clientId: '마', entryType: 'follow_up', dueDate: ago(20), content: '견적 보내기' }),
    j({ clientId: '바', entryType: 'follow_up', dueDate: ago(6), content: '대표님과 통화', completed: true, completedAt: at(5) }),
    j({ clientId: '사', entryDate: ago(1), content: '미팅 날짜 잡기' }),
    j({ clientId: '아', entryDate: ago(1), content: '통화', serviceKey: 'personal' }),
    j({ clientId: '자', entryDate: ago(-3), content: '방문 예정' }),
  ], T)
  check('L3 업무 일기의 통화 · 방문 · 끝낸 연락 할 일이 마지막 연락', tm.get('가')?.last === ago(3) && tm.get('다')?.last === ago(4) && tm.get('바')?.last === ago(5), [...tm])
  check('L4 연락이 아닌 메모 · 앞으로 할 일 메모 · 앞날 · 개인 일정은 아니다', !tm.get('나')?.last && !tm.get('사')?.last && !tm.has('아') && !tm.get('자')?.last)
  check('L5 앞으로 할 일이 남았으면 open · 일주일 넘게 밀린 것은 아니다', tm.get('라')?.open === true && tm.get('마')?.open === false)
  const sent = rec('차', { sales: sales('m1done', 40), notices: { [`meet:${ago(20)}`]: ago(21), [`again:${ago(5)}`]: ago(5) } })
  check('L6 보낸 안내는 연락 · 다시 연락한 것 스스로는 연락으로 세지 않는다', lastContact(sent) === ago(21), lastContact(sent))
  check('L7 업체 화면의 연락 기록 · 미팅 기록 · 제안한 날', lastContact(rec('카', { care: { lastContactAt: ago(9) } })) === ago(9) && lastContact(rec('타', { sales: { ...sales('m1done', 40), meetings: [{ id: 'm', round: 1, at: at(12), text: '메모', reaction: '', issues: [], hesitant: [], nextDocs: [] }] } })) >= ago(12))
}

/* ---- 업무 일기 읽기(D-1027 검토) ---- */
{
  const touch = (over: object) => journalTouch([j({ clientId: 'z', entryDate: ago(3), ...over })], T).get('z')?.last === ago(3)
  const yes = [
    '통화함 — 다음 주에 자료 보내 주시기로', '한솔 대표님 만나 뵙고 옴', '대표님 뵀음 · 직원 32명', '회사 다녀옴', '톡으로 안부', '카톡 드림', '견적서 보냄', '제안서 전달함', '계약서 보내 드림',
    '2차 미팅 완료 — 다음 미팅은 1월 예정', '전화드렸더니 1월에 다시 하재', '문자 보냈음', '메일 회신 받음', '사무실 방문해서 설명드림', '상담 — 청년 채용 이야기',
  ]
  const no = [
    '미팅 자료 만들기', '미팅 날짜 잡기', '통화 녹음 정리', '회의실 예약', '문자 발송 업체 비교', '방문 예정', '내일 전화드리기', '상담 준비', '전화했는데 안 받으심', '부재중', '찾아갔는데 못 만남', '연락처 정리', '가격표 정리', '전화 안 받음',
  ]
  const y = yes.filter((t) => !touch({ content: t }))
  const n = no.filter((t) => touch({ content: t }))
  check('J1 고객과 말을 주고받은 글은 연락이다', y.length === 0, y)
  check('J2 준비 · 날짜 잡기 · 안 받으신 전화는 연락이 아니다', n.length === 0, n)
  const doneTodo = (content: string, over: object = {}) => journalTouch([j({ clientId: 'z', entryType: 'follow_up', entryDate: ago(9), dueDate: ago(4), content, completed: true, completedAt: at(3), ...over })], T).get('z')?.last ?? ''
  check('J3 끝낸 할 일 — 전화 · 견적 보내기는 연락 · 미팅 자료 만들기 · 회의실 예약은 아니다', doneTodo('대표님께 전화드리기') === ago(3) && doneTodo('견적서 보내기') === ago(3) && !doneTodo('미팅 자료 만들기') && !doneTodo('회의실 예약'))
  check('J4 제안 뒤 [반응 확인] 을 끝낸 것 · 약속 [했어요] 도 연락이다', doneTodo('맞춤 진단서 전달 · 반응 확인', { serviceKey: 'pitch:follow' }) === ago(3) && doneTodo('영업 제안 반응 확인', { serviceKey: 'pitch:offer' }) === ago(3))
  check('J5 전화 기록(통화)이라도 안 받으신 것은 연락이 아니다', !touch({ entryType: 'call', content: '전화했는데 안 받으심' }) && touch({ entryType: 'call', content: '김대표님' }))
}

/* ---- 한 줄 읽기 표(독립 검토) ---- */
{
  const table: Record<Exclude<ContactRead, ''> | 'none', string[]> = {
    talked: [
      '2차 미팅 진행. 다음 주 계약 예정', '통화 - 다음주 화요일 방문 예정', '방문 상담 진행함. 다음 미팅 1/5 예정', '미팅 내용: 매출 20억, 내년 공장 이전 예정', '오전엔 전화 안 받으심, 오후에 통화됨',
      '부재중 전화 와서 콜백, 통화함', '대표님은 못 만났고 부장님과 상담함', '통화함 — 자료는 아직 못 받음', '통화했는데 대출은 안 됐대', '전화 안 받으셔서 문자 드렸더니 답장 옴', '대표님이 전화 주심 — 정관 문의',
      '방문했는데 대표님이 가지급금 걱정하심', '1차 미팅 완료', '사무실에서 대표님과 이야기 나눔', '통화 — 1월에 다시 하자고', '2차 미팅', '세무사 대동해서 미팅함', '대표님께 전화드렸더니 검토 중이라고', '통화 중에 직원 32명이라고 하심',
      '연결 안 되다가 저녁에 연결됨', '통화 시도 3번째에 연결됨', '통화 완료. 제안서 검토 후 답 주신다고 — 아직 답 없음', '미팅 취소하고 다음 주 화요일로 다시 잡음',
    ],
    sent: ['문자 남김', '카톡 드림', '견적서 메일로 보냄', '소개서 전달함', '안부 문자 보냄'],
    tried: [
      '전화드렸지만 받지 않으심', '전화 받지 않음', '전화 꺼져 있음', '통화중', '통화 실패', '통화 시도', '카톡 답장 없음', '회신 없음', '연락 두절', '방문했으나 안 계심', '방문했는데 문 닫혀 있음', '미팅 취소됨',
      '카톡 보냈는데 답장 없음', '전화 여러 번 했는데 안 받으심', '부재중', '부재중 전화 옴', '연락이 닿지 않음', '찾아갔는데 못 만남', '전화 연결 안 됨', '통화 안 됨', '전화 안 연결됨', '문자 보냈는데 답 없음',
    ],
    none: ['세무사와 통화함', '은행에 문의함', '전화해보기', '연락 필요', '미팅 — 다음 주 화요일 오후 3시', '방문 - 1/5 예정', '미팅 자료 정리함', '정관 검토함', '제안 계획 세움', '다음 방안 계획', '통화 녹음 정리함', '내일 다시 전화드리기'],
  }
  const bad = Object.entries(table).flatMap(([want, list]) => list.map((t) => ({ t, got: contactRead(t) || 'none', want })).filter((x) => x.got !== want))
  check('J6 한 줄 읽기 표 — 이야기함 · 보내기만 함 · 못 닿음 · 연락 아님', bad.length === 0, bad)
  const callNo = ['전화드렸지만 받지 않으심', '통화중', '세무사와 통화함', '전화해보기', '연락 필요', '부재중'].filter((t) => contactRead(t, { call: true }) === 'talked')
  const callYes = ['김대표님', '다음 주 방문 예정', '오전엔 전화 안 받으심, 오후에 통화됨', '매출 20억 · 직원 12명', '자료는 다음 주에 받기로', '세무사와 상의해 보겠다고 하심'].filter((t) => contactRead(t, { call: true }) !== 'talked')
  check('J7 통화로 적은 기록 — 못 닿은 것 · 다른 곳과 한 통화 · 걸 일은 빼고 모두 통화', callNo.length === 0 && callYes.length === 0, { callNo, callYes })
  const touch = (over: object) => journalTouch([j({ clientId: 'z', entryDate: ago(3), ...over })], T).get('z')
  const again = touch({ entryType: 'follow_up', dueDate: ago(3), content: '한솔테크 다시 전화하기', completed: true, completedAt: at(3) })
  const prep = touch({ entryType: 'follow_up', dueDate: ago(3), content: '연구소 설립 진행 준비', serviceKey: 'pitch:next', completed: true, completedAt: at(3) })
  check('J8 "다시 전화하기" 를 끝낸 것만으로는 통화가 아니다 · 제안 준비를 끝낸 것도', again?.last === '' && again.tried === ago(3) && prep?.last === '' && !prep.tried, { again, prep })
}

/* ---- 독립 검토에서 나온 것 ---- */
{
  const why = (r: ClientOpsRecord, touch?: Parameters<typeof recontactOf>[3]) => recontactOf(r, T, '', touch)?.why ?? ''
  const missLine = (n: number, over = '연락 안 됨 · 첫 통화 — 안 받으심 · 다시 걸 날 12/1') => ({ id: `ms${n}${over.length}`, at: at(n), kind: 'profile', text: over, serviceKey: null })
  const quiet = rec('v1', { sales: sales('m1done', 100), notices: { [`again:${ago(70)}`]: ago(70), [`again:${ago(35)}`]: ago(35) } })
  check('V1 두 번 연락해도 답이 없던 곳 — "답장 없음 · 안 받으심" 을 적었다고 처음부터 세지 않는다', why(quiet, journalTouch([j({ clientId: 'v1', entryDate: ago(40), content: '카톡 보냈는데 답장 없음' }), j({ clientId: 'v1', entryDate: ago(33), content: '전화드렸지만 받지 않으심' })], T).get('v1')) === '')
  check('V1b 어제 걸었는데 안 받으신 곳은 며칠 조용히 · 일주일 뒤 다시', why(rec('v2', { sales: sales('m1done', 60) }), { last: '', open: false, tried: ago(1) }) === '' && why(rec('v2', { sales: sales('m1done', 60) }), { last: '', open: false, tried: ago(7) }) === 'talk')
  const site = rec('v3', { createdAt: at(70), sales: { ...sales('lead', 70), source: '홈페이지 상담신청' }, activity: [missLine(60), missLine(62)] })
  const link = rec('v4', { createdAt: at(3), sales: { ...sales('lead', 3), source: '상담 링크' }, activity: [missLine(1), { id: 'a', at: at(3), kind: 'sales', text: '상담 신청 링크로 직접 신청 — 잠재고객 등록 · 상담 링크', serviceKey: null }] })
  check('V2 걸었던 분께 "연락이 늦었습니다" 라고 하지 않는다 — 홈페이지 신청 · 링크 · 말로 달라고 했을 때', why(site) === 'hello' && !recontactOf(site, T)?.text.includes('늦었') && !(recontactNow(link, T)?.text ?? '늦었').includes('늦었') && !(recontactNow(link, T)?.text ?? '').includes('신청해 주셔서 감사'), [recontactOf(site, T), recontactNow(link, T)?.text])
  const lateSent = rec('v5', { createdAt: at(30), sales: { ...sales('lead', 30), source: '홈페이지 상담신청' }, notices: { [`again:${ago(5)}`]: ago(5) } })
  check('V2c 늦은 첫 연락을 이미 보낸 분은 말로 달라고 해도 두 번째 글', recontactNow(lateSent, T)?.tries === 1 && !(recontactNow(lateSent, T)?.text ?? '늦었').includes('늦었') && (recontactNow(lateSent, T)?.text ?? '').includes('한 번 더 연락드립니다'), recontactNow(lateSent, T))
  const m2 = [missLine(6), missLine(9)]
  const called = rec('v6', { sales: sales('lead', 40), activity: m2 })
  const spoke = journalTouch([j({ clientId: 'v6', entryType: 'call', entryDate: ago(2), content: '통화함 — 1/2 다시 통화하기로' })], T).get('v6')
  check('V4 통화가 된 뒤에는 "앞서 2번 안 받으셨어요" 가 아니다 · 문자만 남긴 것은 그대로 센다', missesOf(called, talkedOn(called, spoke)).n === 0 && missesOf(called, talkedOn(called, journalTouch([j({ clientId: 'v6', entryDate: ago(5), content: '문자 남김' })], T).get('v6'))).n === 2, spoke)
  const both = rec('v7', { activity: [missLine(3, '못 만남 · 12/26 방문 · 다시 걸 날 12/27')] })
  check('V4b 못 뵌 것과 안 받으신 것은 따로 센다', missesOf(both, '', 'call').n === 0 && missesOf(both, '', 'meet').n === 1 && missesOf(both).n === 1)
  const parked = rec('v8', { createdAt: at(80), sales: sales('hold', 31, { source: '소개', history: [{ at: at(80), from: null, to: 'lead' }, { at: at(31), from: 'lead', to: 'hold' }] }), activity: [missLine(40), missLine(45)] })
  check('V5 보류로 옮긴 날은 이야기한 날이 아니다 — "지난번 연락드린 뒤로" 0 · 연락 기록 없음', lastContact(parked) === '' && why(parked) === 'hold' && recontactOf(parked, T)?.title === '보류한 지 31일 · 연락 기록 없음' && !recontactOf(parked, T)?.text.includes('지난번'), recontactOf(parked, T))
  const stopped = withSalesStage({ ...quiet }, 'lost', at(95))
  check('V5b 두 번 답이 없어 멈춘 곳을 이탈로 옮겨도 다시 시작하지 않는다 · 방금 보류한 곳은 한 달 조용히', recontactOf({ ...stopped, sales: { ...stopped.sales!, movedAt: at(95) } } as ClientOpsRecord, T) === null && why(rec('v9', { sales: sales('hold', 3, { history: [{ at: at(60), from: 'lead', to: 'm1done' }, { at: at(3), from: 'm1done', to: 'hold' }] }) })) === '')
  const offer = (pk: string, d: number, r: ClientOpsRecord) => withProposal(r, { packages: [pk], status: '제안 완료', feeManwon: 300 } as never, at(d))
  const twice = offer('고용지원금 챙기기', 1, offer('연구소 설립', 100, rec('w1', { sales: sales('m1done', 120) })))
  check('V8 제안한 것이 바뀌면 그날부터 다시 센다 — 상태 · 개수가 같아도', lastContact(twice) === ago(1) && why(twice) === '' && lastContact(withProposal(twice, { packages: ['고용지원금 챙기기'], status: '제안 완료', feeManwon: 200 } as never, at(0))) === ago(1), [lastContact(twice), twice.activity.map((a) => a.text)])
  const copied = rec('w2', { createdAt: at(120), sales: { ...sales('lead', 120), source: '홈페이지 상담신청' }, activity: [{ id: 'c', at: at(31), kind: 'sales', text: '다시 연락 문구 복사', serviceKey: null }] })
  check('V9 문구를 복사한 것은 보낸 것이 아니다 — "보낸 지 31일" 0 · 복사한 뒤 며칠만 조용히', recontactOf(copied, T)?.tries === 0 && !/보낸 지/.test(recontactOf(copied, T)?.title ?? '보낸 지') && why({ ...copied, activity: [{ ...copied.activity[0], at: at(2) }] }) === '', recontactOf(copied, T))
  const plan = withScenarioAnswer(rec('w3', { sales: { ...sales('lead', 20), source: '소개' }, nextAction: '다시 전화하기', nextActionDueDate: T }), 'facility', 'yes', at(5))
  check('V10 이야기한 기록이 없는 곳에 "지난번에 말씀하신" 이라고 쓰지 않는다', why(plan) === 'planned' && !recontactOf(plan, T)?.text.includes('말씀하신'), recontactOf(plan, T)?.text)
  const unread = rec('w4', { sales: sales('m2', 40, { proposal: { packages: ['연구소 설립'], status: '제안 완료', feeManwon: 300, at: ago(40) } }) })
  const [blindOne, sureOne] = [againNoticeNow(unread, T, '', null), againNoticeNow(unread, T, '', [])]
  check('V6 업무 일기를 못 읽었으면 "며칠 · 연락 없음" 이라고 말하지 않는다', blindOne?.title === '마지막 연락 확인 전' && /40일 · 연락 없음/.test(sureOne?.title ?? '') && !(againNoticeNow(site, T, '', null)?.text ?? '늦었').includes('늦었'), [blindOne?.title, sureOne?.title])
  const three = Array.from({ length: 3 }, (_, i) => rec(`x${i}`, { sales: sales('hold', 40), nextAction: '다시 연락', nextActionDueDate: T }))
  const talk = Array.from({ length: 3 }, (_, i) => rec(`y${i}`, { sales: sales('m1done', 31 + i) }))
  const list = outboundNotices([...three, ...talk], T, '', [...three, ...talk], [])
  const sentPlanned = three.map((r) => withNoticeSent(r, list.find((n) => n.clientId === r.id)!, T, at(0)).record)
  const left = outboundNotices([...sentPlanned, ...talk], T, '', [...sentPlanned, ...talk], []).map((n) => n.clientId)
  check('V12 약속한 연락 셋을 보내도 오늘 몫 세 곳은 그대로', list.length === 6 && left.join() === 'y0,y1,y2', left)
}

/* ---- 언제 · 왜 ---- */
{
  const why = (r: ClientOpsRecord, touch?: { last: string; open: boolean }) => recontactOf(r, T, '', touch)?.why ?? ''
  check('W1 이야기한 뒤 30일 — 29일은 아직', why(rec('a', { sales: sales('m1done', 30) })) === 'talk' && why(rec('a', { sales: sales('m1done', 29) })) === '')
  const offered = (d: number, over: object = {}) => rec('b', { sales: sales('m2', d, { proposal: { packages: ['정책자금 준비'], status: '제안 완료', feeManwon: 300, at: ago(d) }, ...over }) })
  check('W2 제안드린 뒤 14일 — 13일은 아직', why(offered(14)) === 'offer' && why(offered(13)) === '')
  check('W2b 제안한 날과 마지막 연락한 날이 다르면 "제안드린 지" 라고 하지 않는다', (recontactOf(offered(40), T, '', { last: ago(20), open: false })?.title ?? '') === '제안 뒤 마지막 연락 20일 전')
  const priced = offered(20)
  const resaved = withProposal(priced, { packages: ['정책자금 준비'], status: '제안 완료', feeManwon: 250 } as never, at(1))
  const resaved2 = withProposal(withProposal(rec('b9', { sales: sales('m1done', 40) }), { packages: ['정책자금 준비'], status: '제안 완료', feeManwon: 300 } as never, at(20)), { packages: ['정책자금 준비'], status: '제안 완료', feeManwon: 250 } as never, at(1))
  check('W2d 금액만 고쳐 저장한 것은 새 연락이 아니다', lastContact(resaved2) === ago(20) && why(resaved2) === 'offer', [lastContact(resaved2), lastContact(resaved)])
  const moved = withProposal(resaved2, { packages: ['정책자금 준비'], status: '견적 전달', feeManwon: 250 } as never, at(0))
  check('W2e 상태가 바뀐 저장(견적 전달)은 그날로', lastContact(moved) === ago(0), lastContact(moved))
  const draft = withProposal(rec('b3', { sales: sales('m1done', 40) }), { packages: ['x'], status: '제안서 작성', feeManwon: 300 } as never, at(2))
  check('W2f 초안 저장은 연락이 아니다', lastContact(draft) === ago(40) && why(draft) === 'talk', lastContact(draft))
  const docs = rec('b4', { sales: sales('m1done', 40), docRequests: [{ id: 'q', title: '서류 요청', items: [{ label: '재무제표', where: '', doneAt: ago(4) }], sentAt: ago(50), sentAtIso: at(50), closedAt: ago(4) }] })
  check('W2g 부탁한 서류를 보내 주신 날도 연락', lastContact(docs) === ago(4) && why(docs) === '', lastContact(docs))
  check('W2h 등록하며 같이 넣은 서류는 연락이 아니다', (() => {
    const up = (n: number) => ({ id: 'u', at: at(n), files: 1, placed: [{ docKey: 'financials', label: '재무제표', fileName: 'a.pdf' }], entered: [], refreshed: [], asked: [], modules: [], other: 0 })
    return lastContact(rec('b5', { createdAt: at(70), docUploads: [up(70)] })) === '' && lastContact(rec('b5', { createdAt: at(70), docUploads: [up(5)] })) === ago(5)
  })())
  check('W2c 작성만 한 제안은 제안이 아니다', why(rec('b2', { sales: sales('m1done', 20, { proposal: { packages: ['x'], status: '제안서 작성', feeManwon: 300, at: ago(20) } }) })) === '')
  check('W3 보류 30일 · 이탈 90일 · 연락 기록 없음 60일', why(rec('c', { sales: sales('hold', 30) })) === 'hold' && why(rec('c', { sales: sales('lost', 89) })) === '' && why(rec('c', { sales: sales('lost', 90) })) === 'lost' && why(rec('c', { createdAt: at(60), sales: sales('lead', 60) })) === 'never' && why(rec('c', { createdAt: at(59), sales: sales('lead', 59) })) === '')
  check('W4 다음 약속이 앞날이면 · 할 일이 잡혀 있으면 · 서류를 기다리면 올리지 않는다',
    why(rec('d', { sales: sales('m1done', 60), nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: ago(-3) })) === '' &&
    why(rec('d', { sales: sales('m1done', 60) }), { last: '', open: true }) === '' &&
    why(rec('d', { sales: sales('m1done', 60), docRequests: [{ id: 'q', title: '서류 요청', items: [{ label: '재무제표', where: '' }], sentAt: ago(50), sentAtIso: at(50) }] })) === '')
  check('W5 어제 통화했으면(업무 일기) 올리지 않는다', why(rec('e', { sales: sales('m1done', 60) }), { last: ago(1), open: false }) === '')
  check('W6 결과를 안 적은 지난 약속은 [결과 남기기] 가 맡는다', why(rec('f', { sales: sales('m1done', 60), nextAction: '2차 미팅', nextActionDueDate: ago(5) })) === '')
  const plan = (d: number, over: object = {}) => rec('g', { sales: sales('hold', 31), nextAction: '다시 연락드리기', nextActionDueDate: ago(d), ...over })
  check('W7 다시 연락하기로 한 날 — 그날부터 2주 · 그 뒤엔 조용한 날로 센다', why(plan(0)) === 'planned' && why(plan(14)) === 'planned' && why(plan(15)) === 'hold' && why(plan(-1)) === '')
  check('W7b 그날 뒤로 보냈거나 넘겼으면 다시 묻지 않는다', why(plan(3, { notices: { [`again:${ago(1)}`]: ago(1) } })) === '' && why(withAgainSkipped(plan(3), at(0))) === '')
  check('W7c 그날 이미 통화했거나 · 새로 할 일을 잡아 두었으면 끝난 것', why(plan(3), { last: ago(1), open: false }) === '' && why(plan(3), { last: '', open: true }) === '' && why(plan(3), { last: ago(8), open: false }) === 'planned')
  check('W7d "연락 주기로" 는 고객이 할 일 — 다시 연락하기로 한 날이 아니다', why(plan(3, { sales: sales('hold', 10), nextAction: '다시 연락 주기로 함' })) !== 'planned')
  const closed = (() => {
    const p = plan(0)
    const n = againNoticeNow(p, T, '', [])
    if (!n) return null
    const sent = withNoticeSent(p, n, T, at(0))
    return { sent: sent.record, back: sent.undo(sent.record), kept: sent.undo({ ...sent.record, nextAction: '1차 미팅', nextActionDueDate: ago(-3) }) }
  })()
  check("W7e [보냈어요] → 그 '다시 연락' 약속은 끝(또 묻지 않게) · 되돌리면 다시 · 그 사이 새 약속은 덮지 않는다", closed?.sent.nextAction === '' && closed.sent.nextActionDueDate === '' && closed.back.nextAction === '다시 연락드리기' && closed.kept.nextAction === '1차 미팅', closed)
  check('W8 계약한 업체 · 보관한 업체 · 끝난 업체는 없음', ['active', 'done'].every((s) => why(rec('h', { status: s, sales: sales('m1done', 60) })) === '') && why(rec('h', { sales: sales('m1done', 60), archivedAt: at(1) })) === '')
  const base = rec('i', { sales: sales('m1done', 100) })
  check('W9 보낸 뒤 30일 조용 · 답 없이 두 번이면 멈춤 · 그 뒤 만나면 처음부터',
    why({ ...base, notices: { [`again:${ago(29)}`]: ago(29) } }) === '' && why({ ...base, notices: { [`again:${ago(30)}`]: ago(30) } }) === 'talk' &&
    why({ ...base, notices: { [`again:${ago(70)}`]: ago(70), [`again:${ago(35)}`]: ago(35) } }) === '' &&
    why({ ...base, notices: { [`again:${ago(70)}`]: ago(70), [`again:${ago(65)}`]: ago(65) } }, { last: ago(33), open: false }) === 'talk')
  check('W10 이번엔 넘기기 → 한 달 조용 · 다시', why(withAgainSkipped(base, at(29))) === '' && why(withAgainSkipped(base, at(30))) === 'talk')
}

/* ---- 상담 신청 링크로 들어온 분 ---- */
{
  const lead = (n: number, over: object = {}) => rec('k', {
    createdAt: at(n), sales: { ...sales('lead', n), source: '상담 링크', concern: '고용지원금 받을 수 있나 궁금해요' },
    nextAction: '상담 신청 — 연락드리기', nextActionDueDate: ago(n),
    activity: [{ id: 'a', at: at(n), kind: 'sales', text: '상담 신청 링크로 직접 신청 — 잠재고객 등록 · 상담 링크', serviceKey: null }], ...over,
  })
  check('H1 첫 인사를 못 보낸 채 2주 — 그 전엔 첫 인사 안내가 맡고 · 그 뒤엔 늦은 첫 연락', !recontactOf(lead(14), T) && recontactOf(lead(15), T)?.why === 'late' && /연락이 늦었습니다/.test(recontactOf(lead(15), T)?.text ?? ''))
  const greeted = (n: number, g: number) => lead(n, { notices: { [`hello:${ago(n)}`]: ago(g) } })
  check('H2 첫 인사를 보냈는데 답이 없음 — 7일 뒤 · 남긴 말의 주제로', !recontactOf(greeted(9, 6), T) && recontactOf(greeted(9, 7), T)?.why === 'hello' && (recontactOf(greeted(9, 7), T)?.text ?? '').includes('고용지원금 이야기로 상담 신청해 주신 일로'), recontactOf(greeted(9, 7), T)?.text)
  const site = (n: number, over: object = {}) => rec('ks', { createdAt: at(n), sales: { ...sales('lead', n), source: '홈페이지 상담신청' }, ...over })
  check('H2b 홈페이지로 신청한 분도 "처음 인사" 가 아니라 늦은 첫 연락', recontactOf(site(61), T)?.why === 'late' && recontactOf(rec('kt', { createdAt: at(61), sales: { ...sales('lead', 61), source: '지인 소개' } }), T)?.why === 'never')
  check('H2c 어제 신청한 분에게 "연락이 늦었습니다" 라고 하지 않는다', !(recontactNow(lead(1), T)?.text ?? '늦었').includes('늦었') && (recontactNow(lead(1), T)?.text ?? '').includes('상담 신청해 주셔서 감사합니다'), recontactNow(lead(1), T)?.text)
  const second = recontactOf(lead(50, { notices: { [`again:${ago(31)}`]: ago(31) } }), T)
  check('H2d 늦은 첫 연락을 이미 보냈으면 두 번째 글 — "아직 연락 전 · 늦었습니다" 0 · 다시가 두 번 0', second?.title === '첫 연락 보낸 지 31일 · 답 없음' && !second.text.includes('늦었') && (second.text.match(/다시/g) ?? []).length <= 2 && !second.text.includes('일로 다시 연락드립니다. 한 번 더'), second)
  check('H3 첫 인사 안내와 같은 날 두 줄이 되지 않는다', outboundNotices([lead(3)], T, '', [lead(3)], []).map((n) => n.kind).join() === 'hello' && outboundNotices([lead(15)], T, '', [lead(15)], []).map((n) => n.kind).join() === 'again', outboundNotices([lead(15)], T, '', [lead(15)], []).map((n) => n.kind))
}

/* ---- 글 ---- */
{
  const said = withScenarioAnswer(rec('m', { sales: sales('m1done', 40, { interests: ['연구소', '정책자금'] }) }), 'hireYouth', 'yes', at(40))
  const whys = ['planned', 'late', 'offer', 'hello', 'talk', 'hold', 'lost', 'never'] as const
  const withOffer = { ...said, sales: { ...said.sales!, proposal: { packages: ['고용지원금 챙기기', '연구소 설립', '벤처인증'], status: '견적 전달', feeManwon: 300, terms: '비싸다고 함', at: ago(20) } } } as ClientOpsRecord
  const all = whys.flatMap((w) => [0, 1].map((n) => againText(w, withOffer, '한결컨설팅 이준', { last: ago(20), days: 20, tries: n })))
  check('X1 여덟 가지 글 모두 — 확인 안 한 말 · 금액 · 관심사로 넘겨짚는 말 · 메모 0', all.every((t) => !MADE_UP.test(t) && !t.includes('비싸') && !t.includes('300만')), all.find((t) => MADE_UP.test(t)))
  check('X2 부르는 말 · 보내는 사람 · 거절하기 쉬운 끝말', all.every((t) => /^안녕하세요, 김대표님\. 한결컨설팅 이준입니다\.\n/.test(t) && t.includes('언제쯤 다시 연락드리면 좋을지만 알려 주세요')), all[0])
check('X3 제안 상품 이름은 고객 글에 쓰지 않는다(남이 볼 수 있다) · 두 번째는 "한 번 더"', all[4].includes('지난번에 말씀드린 제안은 살펴보셨는지') && all[5].includes('한 번 더 연락드립니다.') && all.every((t) => !/고용지원금 챙기기|연구소 설립|벤처인증/.test(t)), all[4])
  const secret = rec('x9', { sales: sales('m2', 20, { proposal: { packages: ['가지급금 리스크 정리', '정관 정비 300만원'], status: '견적 전달', feeManwon: 300, at: ago(20) } }) })
  check('X3b "가지급금 …" 같은 이름은 글에 없고 화면 줄에만', !/가지급금|정관|300/.test(recontactOf(secret, T)?.text ?? '가지급금') && (recontactOf(secret, T)?.title ?? '').startsWith('가지급금 리스크 정리 외 1 제안 뒤 20일'), recontactOf(secret, T))
  const deal = rec('x8', { sales: sales('m2', 20, { proposal: { packages: ['연구소'], status: '조건 조율', feeManwon: 300, at: ago(20) } }) })
  check('X3c 조건을 이야기하던 건은 "제안 살펴보셨는지" 가 아니다', (recontactOf(deal, T)?.text ?? '').includes('지난번에 말씀 나눈 건은 어떻게 생각하고 계신지'))
  const planned = (o: { last: string }) => againText('planned', rec('x7'), '', { last: o.last, days: 0, tries: 0 })
  check('X3d 다시 연락하기로 한 날 — 약속했다고 쓰지 않는다 · 연락한 적 없으면 첫 인사 말', !/하기로 해서/.test(planned({ last: ago(9) }) + planned({ last: '' })) && planned({ last: '' }).includes('한번 인사드리고') && !planned({ last: '' }).includes('다시 인사'))
  check('X4 글에 두 칸 띄움 · 빈 이름 0', all.every((t) => !/ {2}|undefined|null|\(\)/.test(t)))
  const loan = withScenarioAnswer(rec('n', { sales: sales('m1done', 40, { concern: '가지급금 정리하고 싶어 함' }) }), 'loan', 'yes', at(40))
  check('X5 내가 적은 고민(가지급금)은 고객 글에 없다', !(recontactOf(loan, T)?.text ?? '가지급금').includes('가지급금') && recontactOf(loan, T)?.said === '가지급금')
  check('X6 들은 계획(청년 채용)은 글에 — "지난번에 말씀하신"', (recontactOf(said, T)?.text ?? '').includes('지난번에 말씀하신 청년 채용은 어떻게 되어 가시는지'), recontactOf(said, T)?.text)
}

/* ---- 오늘 보낼 안내 ---- */
{
  const many = Array.from({ length: 6 }, (_, i) => rec(`q${i}`, { sales: sales('m1done', 31 + i) }))
  const off = outboundNotices(many, T)
  check('N1 업무 일기를 안 넘긴 곳(종 · 엔진 · 팀장 화면)에는 "다시 연락" 이 없다 — 어제 통화한 곳에 잘못 뜨지 않게', off.length === 0, off.length)
  const on = outboundNotices(many, T, '한결 이준', many, [])
  check('N2 하루 세 곳 — 조용한 지 얼마 안 된 곳부터 · 종류 이름', on.length === 3 && on.every((n) => n.kind === 'again') && on.map((n) => n.clientId).join() === 'q0,q1,q2' && NOTICE_KIND_WORD.again === '다시 연락', on.map((n) => n.clientId))
  const s1 = withNoticeSent(many[0], on[0], T, at(0)).record
  const after = outboundNotices([s1, ...many.slice(1)], T, '', [s1, ...many.slice(1)], [])
  check('N3 [보냈어요] → 오늘 남은 자리는 둘(더 채우지 않는다) · 기록에 "다시 연락"', after.map((n) => n.clientId).join() === 'q1,q2' && s1.activity[0].text.includes('다시 연락 ·'), [after.map((n) => n.clientId), s1.activity[0]?.text])
  const round = normalizeClientOps(JSON.parse(JSON.stringify(s1)))
  check('N4 저장하고 다시 읽어도 보낸 날이 남는다 · 다시 연락은 연락으로 세지 않는다', !!round.notices?.[`again:${T}`] && lastContact(round) === ago(31), [round.notices, lastContact(round)])
  check('N5 이미 다른 안내가 뜬 업체는 두 줄이 되지 않는다', (() => {
    const appt = rec('r', { sales: sales('m1done', 60), nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: ago(-1) })
    return outboundNotices([appt], T, '', [appt], []).length === 1
  })())
  const old = rec('s', { sales: sales('m1done', 200) })
  check('N6 반년 넘게 조용한 곳 · 이탈 · 연락한 적 없는 곳은 영업 보드에서만', recontactsToday([old], T).length === 0 && recontacts([old], T).length === 1 && againBoardOnly(recontacts([old], T)[0]))
  const planned = Array.from({ length: 5 }, (_, i) => rec(`p${i}`, { sales: sales('hold', 40), nextAction: '다시 연락', nextActionDueDate: T }))
  check('N7 다시 연락하기로 한 날은 세 곳 한도에 세지 않는다', recontactsToday([...planned, ...many], T).length === 8)
  check('N8 AI 비서 자료 · 오늘 브리핑도 같은 수(업무 일기까지)', noticeSection(many, T, [])?.rows.length === 3 && briefInputOf(T, [], many).notices.length === 3 && briefInputOf(T, [], many, many, null).notices.length === 0)
  check('N8b AI 자료에 글 · 이름 · 전화 0', !/안녕하세요|김대표|010-/.test(JSON.stringify(noticeSection(many, T, [])?.rows)))
  const talked = [j({ clientId: 'q0', entryType: 'call', entryDate: ago(1), content: '통화함' })]
  check('N9 어제 통화를 적은 곳은 빠지고 다음 곳이 올라온다', outboundNotices(many, T, '', many, talked).map((n) => n.clientId).join() === 'q1,q2,q3')
  check('N10 다시 연락 글은 고객이 볼 수 없는 말이 없다 — 화면에만 보이는 "말씀하신 것" 은 따로', on.every((n) => !n.text.includes('조용') && !n.text.includes('보류')))
}

/* ---- 말 · 확인할 것 ---- */
{
  const r = rec('t', { companyName: '한솔테크', sales: sales('m1done', 40) })
  const plan = planCommand('한솔테크 다시 연락 문구 줘', { clients: [r], today: T } as never)
  check('S1 "○○ 다시 연락 문구 줘" → 그 업체 문구', plan?.kind === 'client' && (plan as { ask: { kind: string } }).ask.kind === 'text' && (plan as { ask: { kinds: string[] } }).ask.kinds.join() === 'again', plan)
  const n = againNoticeNow(r, T, '한결 이준', [])
  const res = clientTextResult((plan as never as { ask: never }).ask, r, n ? [n] : [], NOTICE_KIND_WORD, T)
  check('S2 답에 그 글', JSON.stringify(res).includes('다시 인사드립니다'), res)
  check('S3 아직 때가 아니어도(어제 만남) 달라면 준다 · 계약 고객은 없음', recontactNow(rec('u', { sales: sales('m1done', 1) }), T)?.title === '마지막 연락 1일 전' && againNoticeNow(rec('u', { status: 'active' }), T) === null)
  const ask = planCommand('상담하고 연락 없는 고객 누구야', { clients: [r], today: T } as never)
  check('S4 묻는 말은 문구로 가지 않는다', (ask as { ask?: { kind?: string } } | null)?.ask?.kind !== 'text', ask)
  const lists: [string, string][] = [
    ['연락 끊긴 잠재고객 누구야', 'again'], ['제안하고 연락 없는 업체 어디야', 'again'], ['상담하고 연락 안 한 고객 누구야', 'again'], ['견적 보내고 답 없는 업체 어디야', 'again'], ['조용한 잠재고객 있어?', 'again'],
    ['조용한 고객 누구야', 'quiet'], ['한 달 넘게 연락 안 한 고객 누구야', 'quiet'], ['요즘 연락 없는 고객', 'quiet'],
  ]
  const got = lists.map(([s]) => (planCommand(s, { clients: [r], today: T } as never) as { ask?: { care?: string } } | null)?.ask?.care ?? '')
  check('S4b 잠재고객 · 상담 · 제안을 말한 "연락 끊긴 …" 은 계약 전 업체 목록 · 그 밖은 예전 그대로 계약 고객', got.every((g, n) => g === lists[n][1]), got)
  const leadAsk = (planCommand('연락 끊긴 잠재고객 누구야', { clients: [r], today: T } as never) as { ask: never }).ask
  const card = runListAsk(leadAsk, [r, rec('어제통화', { sales: sales('m1done', 60) }), rec('계약', { status: 'active', sales: sales('m1done', 60) })], T, () => true, [j({ clientId: '어제통화', entryType: 'call', entryDate: ago(1), content: '통화' })])
  check('S4c 답 = 영업 보드와 같은 목록(어제 통화한 곳 · 계약 고객 빠짐) · 영업 보드 · 보낼 안내로 가는 단추', card.rows.length === 1 && JSON.stringify(card.rows).includes('한솔테크') && card.links.map((l) => l.path).join() === '/sales/board,/?notices=1', [card.title, card.rows, card.links])
  const q = (days: number, stage: string) => buildDecisions(rec('v', { createdAt: at(days + 5), sales: sales(stage, days) }), T, [], undefined, new Map()).find((d) => d.kind === 'followup')
  check('S5 확인할 것 — 보낼 안내가 맡는 곳은 묻지 않고(40일) · 반년 넘은 곳 · 이탈 · 연락한 적 없는 곳만', !q(40, 'm1done') && !!q(200, 'm1done') && !!q(100, 'lost') && !!q(70, 'lead'))
  check('S6 확인할 것의 글도 같은 글(확인 안 한 말 0)', [q(200, 'm1done'), q(100, 'lost'), q(70, 'lead')].every((d) => d?.effect.type === 'copy' && !MADE_UP.test(d.effect.text)))
  check('S6b 업무 일기를 못 봤으면 묻지 않는다 · 어제 통화를 적었으면 묻지 않는다', (() => {
    const v = rec('v', { createdAt: at(75), sales: sales('lead', 70) })
    const ask1 = buildDecisions(v, T, []).some((d) => d.kind === 'followup')
    const ask2 = buildDecisions(v, T, [], undefined, new Map([['v', { last: ago(1), open: false }]])).some((d) => d.kind === 'followup')
    return !ask1 && !ask2
  })())
  check('S6c 업무 일기를 못 읽었으면 목록 대신 "지금은 알 수 없어요"', runListAsk(leadAsk, [r], T, () => true, null).title.includes('지금은 알 수 없어요'))
  const p = withProposal(rec('w', { sales: sales('m1done', 40) }), { packages: ['연구소 설립'], status: '제안 완료', feeManwon: 300 } as never, at(16))
  check('S7 상품 · 제안에서 저장한 제안 → 16일 뒤', recontactOf(p, T)?.why === 'offer' && recontactOf(p, T)?.days === 16 && (recontactOf(p, T)?.text ?? '').includes('제안은 살펴보셨는지') && recontactOf(p, T)?.title === '연구소 설립 제안 뒤 16일 · 연락 없음', recontactOf(p, T))
}


/* ---- D-1072 주간 돌아보기 — 이야기했는데 다음이 비어 있는 곳(T = 2026-12-29 화요일) ---- */
{
  const wk = reviewPeriod('this', T)
  const lw = reviewPeriod('last', T)
  check('JR1 이번 주 = 월요일부터 오늘 · 지난주 = 월 ~ 일', wk.from === '2026-12-28' && wk.to === T && lw.from === '2026-12-21' && lw.to === '2026-12-27', [wk, lw])
  const call = (id: string, n: number, content = '대표님과 통화 — 자료 보내 주시기로') => j({ clientId: id, entryType: 'call', entryDate: ago(n), content })
  const base = { sales: sales('m1done', 40) }
  const cs = [
    rec('가', base),
    rec('나', { ...base, nextAction: '2차 미팅', nextActionDueDate: ago(-3) }),
    rec('다', base),
    rec('라', { sales: sales('hold', 40) }),
    rec('마', { status: 'active', services: { venture: { status: 'in_progress', dueDate: ago(-5) } } }),
    rec('바', { status: 'active' }),
    rec('사', { ...base, archivedAt: at(1) }),
    rec('아', { ...base, decided: { [noNextKey(T)]: { a: 'no', at: at(1) } } }),
    rec('자', base),
    rec('차', { sales: { ...sales('m1done', 40), meetings: [{ id: 'm', at: at(1), stage: 'm1done', memo: '자금 문의', tools: [], tasks: [] }] } }),
  ]
  const es = [
    call('가', 1), call('나', 1), call('다', 1), j({ clientId: '다', entryType: 'follow_up', dueDate: ago(20), content: '견적 보내기' }),
    call('라', 1), call('마', 1), call('바', 1, '김대표님 통화 — 다음 달 이야기'), call('사', 1), call('아', 1),
    j({ clientId: '자', entryDate: ago(1), content: '가격표 정리' }),
    j({ clientId: '가', entryType: 'follow_up', dueDate: ago(1), content: '계약서 정리', completed: true, completedAt: at(1) }),
    j({ clientId: null, entryType: 'note', entryDate: ago(1), content: '병원', serviceKey: 'personal' }),
  ]
  const r = journalReview(es, cs, T, wk)
  const names = (x: { record: ClientOpsRecord }[]) => x.map((y) => y.record.id).sort().join('')
  check('JR2 다음 약속 · 안 끝난 할 일 · 목표일 남은 업무가 있으면 빼고, 보류 · 보관 · 안 잡음이라고 한 곳도 뺀다', names(r.loose) === '가바차', [names(r.loose), r.talked.map((x) => x.id)])
  check('JR3 이야기가 아닌 메모(가격표 정리)는 이야기한 곳이 아니다 · 미팅 기록은 이야기한 곳', !r.talked.some((x) => x.id === '자') && r.talked.some((x) => x.id === '차'))
  check('JR4 세는 것 — 끝낸 할 일 1 · 기록(개인 일정 빼고)', r.done === 1 && r.notes === 9, [r.done, r.notes])
  check('JR5 목록 글은 그날 적은 첫 줄 · 미팅 기록만 있으면 미팅', r.loose.find((x) => x.record.id === '바')?.line === '김대표님 통화 — 다음 달 이야기' && r.loose.find((x) => x.record.id === '차')?.line === '미팅')
  const later = journalReview([call('가', 5), call('가', 1)], cs, T, lw)
  check('JR6 지난주를 봐도 그 뒤 이야기가 마지막 날', later.loose.length === 1 && later.loose[0].date === ago(1), later.loose.map((x) => x.date))
  check('JR7 지난 약속도 다음 약속이다([결과 남기기] 가 맡는다) · 목표일이 지난 업무만 있으면 다음이 없다',
    hasNext(rec('카', { nextAction: '방문', nextActionDueDate: ago(3) }), false, T) && !hasNext(rec('타', { status: 'active', services: { venture: { status: 'in_progress', dueDate: ago(3) } } }), false, T))
  const kept = withNoNext(cs[0], T, at(0))
  check('JR8 [안 잡아도 돼요] = 확인할 것 [안 잡음] 과 같은 답 — 돌아보기 · 확인할 것 둘 다 이번 달 조용', !journalReview(es, [kept], T, wk).loose.length && !buildDecisions(kept, T, []).some((d) => d.id === noNextKey(T)))
  check('JR9 월요일 아침 — 이번 주가 비고 지난주에 적은 것이 있으면 지난주부터', startWeek([call('가', 4)], '2026-12-28') === 'last' && startWeek([call('가', 4), call('나', 1)], '2026-12-28') === 'this' && startWeek([], T) === 'this')
  const ctx = JSON.stringify(reviewContext(es, cs, T, r))
  check('JR10 AI 에 보내는 것 — 대표 이름 · 전화 · 개인 일정 0', !/김대표|010-1111|병원/.test(ctx) && ctx.includes('가상사'), ctx.slice(0, 600))
  const ask = (q: string) => planCommand(q, { clients: cs.map((c) => ({ id: c.id, companyName: c.companyName })), today: T } as never)
  const yes = ['다음 약속 안 잡은 업체 어디야', '다음 약속 없는 고객 누구야', '다음 미팅 못 잡은 곳 있어', '놓친 후속 연락 있어', '놓친 연락 있어?']
  const no = ['가상사 다음 약속 잡아 줘', '다음 약속 언제야', '다음 약속 뭐야', '연락 없는 고객 누구야', '다음 약속 넣어 줘', '다음 할 일 없는 업체 어디야']
  const got = (q: string) => { const p = ask(q) as { kind?: string; ask?: { care?: string } } | null; return JSON.stringify(p ?? null).includes('"loose"') }
  check('JR11 말로 묻기 — 다음이 빈 곳 · 다른 물음은 가로채지 않는다', yes.every(got) && !no.some(got), [yes.filter((q) => !got(q)), no.filter(got)])
  const list = runListAsk({ key: 'care', care: 'loose', heard: '' } as never, cs, T, () => true, es)
  check('JR12 말로 물은 답 = 같은 목록 · 적은 글은 싣지 않는다', list.rows.length === 3 && !/통화 —|자료 보내/.test(JSON.stringify(list)) && list.links.some((l) => l.path === '/journal/week'), list)
  const cant = runListAsk({ key: 'care', care: 'loose', heard: '' } as never, cs, T)
  check('JR13 업무 일기를 못 읽었으면 없다고 하지 않는다', cant.ok === false && /읽지 못해/.test(cant.title))
  // 월요일 아침 한 장 — 지난주에 이야기하고 다음을 안 정한 곳(화요일부터는 말하지 않는다)
  const MON = '2026-12-28'
  const wkEs = [call('가', 5), call('나', 5), call('바', 4)]
  const mon = briefResult(briefInputOf(MON, wkEs, cs))
  const monRow = mon.rows.find((x) => x.label.startsWith('다음이 빈 곳'))
  check('JR14 월요일 아침 한 장 — 다음이 빈 곳 2곳 · 머리 글은 수만 · 주간 돌아보기로',
    monRow?.label === '다음이 빈 곳 2곳' && /^지난주에 이야기한 .+ 외 1곳$/.test(monRow.value) && mon.title.includes('다음이 빈 곳 2곳') && !mon.title.includes('가상사') && mon.links.some((l) => l.path === '/journal/week'), [mon.title, monRow, mon.links])
  check('JR15 화요일에는 말하지 않는다 · 업무 일기를 못 읽었으면 세지 않는다', !briefInputOf(T, wkEs, cs).loose && !briefInputOf(MON, wkEs, cs, cs, null).loose)
}

console.log(`다시 연락: ${pass} 통과 · ${fail} 실패`)
if (fail) process.exit(1)
