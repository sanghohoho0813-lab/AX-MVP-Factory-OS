/** D-1026 상담 뒤 조용해진 잠재고객 — 언제 · 왜 · 뭐라고 · 겹치지 않게 · 확인 안 한 말 0 */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { againBoardOnly, againText, journalTouch, lastContact, recontactNow, recontactOf, recontacts, recontactsToday, withAgainSkipped } from '../recontact'
import { againNoticeNow, outboundNotices, withNoticeSent, NOTICE_KIND_WORD } from '../outbound'
import { buildDecisions } from '../decisions'
import { noticeSection } from '../assistant/turn'
import { briefInputOf } from '../command/briefInput'
import { clientTextResult } from '../command/clientCommand'
import { planCommand } from '../command/router'
import { runListAsk } from '../command/listRun'
import { withProposal } from '../proposalRecord'
import { withScenarioAnswer } from '../scenarioAnswers'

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

/* ---- 언제 · 왜 ---- */
{
  const why = (r: ClientOpsRecord, touch?: { last: string; open: boolean }) => recontactOf(r, T, '', touch)?.why ?? ''
  check('W1 이야기한 뒤 30일 — 29일은 아직', why(rec('a', { sales: sales('m1done', 30) })) === 'talk' && why(rec('a', { sales: sales('m1done', 29) })) === '')
  const offered = (d: number, over: object = {}) => rec('b', { sales: sales('m2', d, { proposal: { packages: ['정책자금 준비'], status: '제안 완료', feeManwon: 300, at: ago(d) }, ...over }) })
  check('W2 제안드린 뒤 14일 — 13일은 아직', why(offered(14)) === 'offer' && why(offered(13)) === '')
  check('W2b 제안한 날과 마지막 연락한 날이 다르면 "제안드린 지" 라고 하지 않는다', (recontactOf(offered(40), T, '', { last: ago(20), open: false })?.title ?? '') === '제안 뒤 마지막 연락 20일 전')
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
  check('H3 첫 인사 안내와 같은 날 두 줄이 되지 않는다', outboundNotices([lead(3)], T, '', [lead(3)], []).map((n) => n.kind).join() === 'hello' && outboundNotices([lead(15)], T, '', [lead(15)], []).map((n) => n.kind).join() === 'again', outboundNotices([lead(15)], T, '', [lead(15)], []).map((n) => n.kind))
}

/* ---- 글 ---- */
{
  const said = withScenarioAnswer(rec('m', { sales: sales('m1done', 40, { interests: ['연구소', '정책자금'] }) }), 'hireYouth', 'yes', at(40))
  const whys = ['planned', 'late', 'offer', 'hello', 'talk', 'hold', 'lost', 'never'] as const
  const withOffer = { ...said, sales: { ...said.sales!, proposal: { packages: ['고용지원금 챙기기', '연구소 설립', '벤처인증'], status: '견적 전달', feeManwon: 300, terms: '비싸다고 함', at: ago(20) } } } as ClientOpsRecord
  const all = whys.flatMap((w) => [0, 1].map((n) => againText(w, withOffer, '한결컨설팅 이준', n)))
  check('X1 여덟 가지 글 모두 — 확인 안 한 말 · 금액 · 관심사로 넘겨짚는 말 · 메모 0', all.every((t) => !MADE_UP.test(t.replace(/고용지원금 챙기기 · 연구소 설립/g, '')) && !t.includes('비싸') && !t.includes('300만')), all.find((t) => MADE_UP.test(t)))
  check('X2 부르는 말 · 보내는 사람 · 거절하기 쉬운 끝말', all.every((t) => /^안녕하세요, 김대표님\. 한결컨설팅 이준입니다\.\n/.test(t) && t.includes('언제쯤 다시 연락드리면 좋을지만 알려 주세요')), all[0])
  check('X3 제안은 이름 둘까지 · 두 번째는 "한 번 더"', all[4].includes('지난번에 말씀드린 고용지원금 챙기기 · 연구소 설립 등 제안은') && all[5].includes('한 번 더 연락드립니다.'), all[4])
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
  const q = (days: number, stage: string) => buildDecisions(rec('v', { createdAt: at(days + 5), sales: sales(stage, days) }), T, []).find((d) => d.kind === 'followup')
  check('S5 확인할 것 — 보낼 안내가 맡는 곳은 묻지 않고(40일) · 반년 넘은 곳 · 이탈 · 연락한 적 없는 곳만', !q(40, 'm1done') && !!q(200, 'm1done') && !!q(100, 'lost') && !!q(70, 'lead'))
  check('S6 확인할 것의 글도 같은 글(확인 안 한 말 0)', [q(200, 'm1done'), q(100, 'lost'), q(70, 'lead')].every((d) => d?.effect.type === 'copy' && !MADE_UP.test(d.effect.text)))
  const p = withProposal(rec('w', { sales: sales('m1done', 40) }), { packages: ['연구소 설립'], status: '제안 완료', feeManwon: 300 } as never, at(16))
  check('S7 상품 · 제안에서 저장한 제안 → 16일 뒤', recontactOf(p, T)?.why === 'offer' && recontactOf(p, T)?.days === 16 && (recontactOf(p, T)?.text ?? '').includes('연구소 설립 제안은 살펴보셨는지'), recontactOf(p, T))
}

console.log(`다시 연락: ${pass} 통과 · ${fail} 실패`)
if (fail) process.exit(1)
