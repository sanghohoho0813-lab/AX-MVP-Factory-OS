/** D-1023 소개 — 때 · 글 · 누구 소개인지 · 고맙다는 인사 · 영업자와 섞이지 않게 */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import { byFromQuery, readReferTag, referCode, referTag, withBy } from '../../lib/referTag'
import { REFER_SKIP, recentGood, referAskText, referDue, referForwardText, referIndex, referLink, referMoment, referNotice, referredBy, referredFrom, thanksNotices, withReferSkipped, withoutReferSkipped } from '../referral'
import { outboundNotices, withNoticeSent } from '../outbound'
import { EMPTY_INTAKE_FORM, messageMax, cleanPhone, noteSent, noteUnsure, phoneProblem, sentKind, unanswered, validateIntake, intakeErrorText, type IntakeForm } from '../intakeLink'
import { withSalesInfo } from '../salesPipeline'
import { agentNameGuess, contractCloseDraft } from '../salesContract'
import { gatheredRecord } from '../clientGather'
import { sentTick } from '../command/tickCommand'
import { clientAsk } from '../command/clientCommand'
import { MOVED_IN_TEXT } from '../clientOpsActivity'
import { leftWords } from '../leftWords'
import { careItemFor } from '../clientCare'
import { planCommand } from '../command/router'
import { normalizeSpoken } from '../command/spoken'

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log('FAIL ', name, got === undefined ? '' : JSON.stringify(got).slice(0, 900))
  }
}
const T = '2026-12-28'
const svc = (over: object) => ({ status: 'in_progress', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null, ...over })
const done = (day: string) => svc({ status: 'done', completedAt: `${day}T03:00:00.000Z` })
const rec = (id: string, over: object = {}): ClientOpsRecord => normalizeClientOps({ id, companyName: `${id}사`, representativeName: '', status: 'active', contract: { signedAt: '2026-03-02' }, createdAt: '2026-03-02T00:00:00.000Z', updatedAt: '2026-03-02T00:00:00.000Z', ...over })
const garam = (over: object = {}) => rec('b7c1d2e3-0001-4aaa-8bbb-000000000001', { companyName: '가람정밀(주)', representativeName: '정가람', contactPhone: '010-1111-2222', ...over })
/** 서버(0027)가 넣는 모양 그대로 — 하고 싶은 말 맨 앞에 표시 */
const applied = (id: string, concern: string, over: object = {}) =>
  rec(id, {
    companyName: '새한테크', contactName: '이새한', status: 'waiting', contract: {}, createdAt: '2026-12-27T02:00:00.000Z', updatedAt: '2026-12-27T02:00:00.000Z',
    nextAction: '상담 신청 — 연락드리기', nextActionDueDate: '2026-12-27',
    sales: { stage: 'lead', source: '상담 링크', referrer: '', interests: [], concern, expectedFee: null, history: [], movedAt: '2026-12-27T02:00:00.000Z' },
    activity: [{ id: 'a1', at: '2026-12-27T02:00:00.000Z', kind: 'sales', text: '상담 신청 링크로 직접 신청 — 잠재고객 등록 · 상담 링크', serviceKey: null }],
    ...over,
  })

/* 주소 · 표시 */
{
  const a = garam()
  const code = referCode(a.id)
  check('주소 표시는 7자리 · 늘 같은 값 · 이름이 안 들어감', /^[2-9a-hj-km-z]{7}$/.test(code) && code === referCode(a.id) && code !== referCode(`${a.id}x`), code)
  const url = withBy('https://os.example/ask/0123456789ab', a.id)
  check('주소에서 다시 읽음', byFromQuery(new URL(url).search) === code && byFromQuery('?by=<script>') === '' && byFromQuery('?from=blog') === '', url)
  const codes = new Set(Array.from({ length: 4000 }, (_, i) => referCode(`${i}-c1-${i * 7}`)))
  check('4,000곳이 서로 다른 표시', codes.size === 4000, codes.size)
  check('표시 붙이고 떼기', readReferTag(`${referTag({ by: code })}직원 3명 뽑으려고요`).text === '직원 3명 뽑으려고요' && readReferTag(referTag({ name: '정가람 (대표)' }) + '안녕').name === '정가람 대표', referTag({ name: '정가람 (대표)' }))
  check('소개가 아니면 표시 없음', referTag({}) === '' && !readReferTag('(소개팅 앱 만들어요) 상담').referred && !readReferTag('소개받고 왔어요').referred)
}

/* 신청이 들어오면 — 누구 소개인지 · 남긴 말에는 표시가 안 보임 */
{
  const g = garam()
  const lead = applied('n1', `(소개 ${referCode(g.id)}) 직원 3명 더 뽑으려고요`)
  check('유입 경로 = 소개 · 표시 떼어 둠', lead.sales?.source === '소개' && lead.sales.referCode === referCode(g.id) && lead.sales.concern === '직원 3명 더 뽑으려고요', lead.sales)
  check('남긴 말에 표시가 없음', leftWords(lead)?.text === '직원 3명 더 뽑으려고요', leftWords(lead))
  check('저장했다 다시 읽어도 그대로', normalizeClientOps(JSON.parse(JSON.stringify(lead))).sales?.referCode === referCode(g.id))
  const ix = referIndex([g, lead])
  check('누구 소개 — 우리 고객', referredBy(lead, ix)?.client?.id === g.id && /정가람 대표님 \(가람정밀\(주\)\)/.test(referredBy(lead, ix)?.label ?? ''), referredBy(lead, ix)?.label)
  const typed = applied('n2', '(소개: 정가람 대표님) 상담 받고 싶어요')
  check('이름만 적어 온 소개도 잇는다', referredBy(typed, referIndex([g, typed]))?.client?.id === g.id && typed.sales?.referrer === '정가람 대표님', typed.sales)
  const both = applied('n3', '(소개: 가람정밀 정가람 대표) 문의')
  check('회사와 이름을 같이 적어도', referredBy(both, referIndex([g, both]))?.client?.id === g.id)
  const stranger = applied('n4', '(소개: 김모름) 문의')
  check('모르는 이름은 적힌 그대로 · 지어 잇지 않음', referredBy(stranger, referIndex([g, stranger]))?.client === null && referredBy(stranger, referIndex([g, stranger]))?.label === '김모름')
  const same = rec('z9', { companyName: '다른회사', representativeName: '정가람' })
  check('같은 이름이 둘이면 짚지 않는다', referredBy(typed, referIndex([g, same, typed]))?.client === null)
  const only = applied('n5', '(소개) 문의')
  check('소개라고만 고르면 유입 경로만', only.sales?.source === '소개' && referredBy(only, ix) === null)
  const plain = applied('n6', '문의')
  check('소개가 아닌 신청은 예전 그대로', plain.sales?.source === '상담 링크' && plain.sales.referCode === undefined && plain.sales.concern === '문의', plain.sales)
  // 첫 인사
  const hello = outboundNotices([g, lead], T, '김컨설 팀장').find((n) => n.kind === 'hello')
  check('첫 인사 줄에 소개한 분 · 문구에는 없음', /정가람/.test(hello?.from ?? '') && !/정가람|가람정밀|소개/.test(hello?.text ?? ''), hello)
  const alone = outboundNotices([lead], T, '', [g, lead])
  check('업체 하나만 봐도 소개한 분을 앎 · 다른 업체 줄은 안 섞임', alone.every((n) => n.clientId === lead.id) && /정가람/.test(alone.find((n) => n.kind === 'hello')?.from ?? ''), alone.map((n) => n.kind))
  const fixed = withSalesInfo(lead, { referrer: '박소개' })
  check('소개한 사람을 고쳐 적으면 그 글이 이긴다', fixed.sales?.referCode === undefined && fixed.sales?.referrer === '박소개', fixed.sales)
  const other = withSalesInfo(lead, { concern: '직원 4명', referrer: '' })
  check('다른 칸만 고치면 소개 표시는 그대로', other.sales?.referCode === referCode(g.id) && other.sales?.concern === '직원 4명', other.sales)
  const keep = rec('k1', { companyName: '새한테크', status: 'waiting', contract: {}, sales: { stage: 'lead', source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [], movedAt: '' } })
  check('두 기록을 모아도 소개가 따라온다', gatheredRecord(keep, lead, `${T}T00:00:00.000Z`).sales?.referCode === referCode(g.id))
}

/* 영업자(수수료)와 섞이지 않게 */
{
  const lead = applied('n7', '(소개: 정가람 대표) 문의')
  check('신청 화면에 적힌 소개한 분을 영업자로 채우지 않는다', contractCloseDraft(lead, { today: T, records: [lead] }).agentName === '', contractCloseDraft(lead, { today: T, records: [lead] }).agentName)
  const mine = rec('m1', { status: 'waiting', contract: {}, sales: { stage: 'closing', source: '소개', referrer: '박영업', interests: [], concern: '', expectedFee: null, history: [], movedAt: '' } })
  check('내가 적은 소개한 사람은 예전 그대로', contractCloseDraft(mine, { today: T, records: [mine] }).agentName === '박영업')
}

/* 부탁하기 좋은 때 */
{
  const told = { 'done:2026-12-27@venture': '2026-12-27' }
  check('어제 끝내고 완료 안내를 보냈으면 오늘', referMoment(garam({ notices: told, services: { venture: done('2026-12-27') } }), T)?.why.startsWith('12/27 ') === true)
  check('결과를 아직 안 알렸으면 사흘 뒤부터', referMoment(garam({ services: { venture: done('2026-12-27') } }), T) === null && referMoment(garam({ services: { venture: done('2026-12-25') } }), T) !== null && referMoment(garam({ notices: { 'done:2026-12-27@policyFund': '2026-12-27' }, services: { venture: done('2026-12-27') } }), T) === null)
  check('오늘 끝낸 날은 아직(결과부터)', referMoment(garam({ services: { venture: done(T) } }), T) === null)
  check('14일 넘으면 없음', referMoment(garam({ services: { venture: done('2026-12-13') } }), T) === null && referMoment(garam({ services: { venture: done('2026-12-14') } }), T) !== null)
  check('끝낸 때를 모르면 없음', referMoment(garam({ services: { venture: svc({ status: 'done' }) } }), T) === null)
  check('계약 전 · 끝난 고객 · 보관한 곳은 없음', referMoment(garam({ status: 'waiting', services: { venture: done('2026-12-27') } }), T) === null && referMoment(garam({ status: 'completed', services: { venture: done('2026-12-27') } }), T) === null && referMoment(garam({ archivedAt: '2026-12-27T00:00:00.000Z', services: { venture: done('2026-12-27') } }), T) === null)
  const late = garam({ services: { venture: done('2026-12-24') }, fees: [{ id: 'f1', label: '잔금', amount: 1000000, dueDate: '2026-12-01', receivedAt: null }] })
  check('밀린 돈이 있으면 부탁보다 먼저', referMoment(late, T) === null, late.fees)
  check('창을 직접 열면 글에는 그 일이 들어간다', recentGood(late, T) !== null)
  const g = garam({ services: { venture: done('2026-12-24') } })
  const asked = withNoticeSent(g, referNotice(g, T, '글'), T).record
  check('부탁한 뒤 90일 조용 · 다시 읽어도', referMoment(asked, T) === null && referMoment(normalizeClientOps(JSON.parse(JSON.stringify(asked))), '2027-01-02') === null, asked.notices)
  const skipped = normalizeClientOps(JSON.parse(JSON.stringify(withReferSkipped(g, `${T}T01:00:00.000Z`))))
  check('[다음에] 도 90일', referMoment(skipped, '2027-01-02') === null && skipped.decided?.[REFER_SKIP]?.a === 'no', skipped.decided)
  check('[되돌리기] 면 다시', referMoment(withoutReferSkipped(skipped, undefined), T) !== null)
  const lead = applied('n8', `(소개 ${referCode(g.id)}) 문의`)
  check('막 소개해 준 분께는 또 부탁하지 않는다', referDue([g], T).length === 1 && referDue([g, lead], T).length === 0)
  check('안부 줄이 부탁한 날을 연락으로 센다', careItemFor(garam({ createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-01T00:00:00.000Z', notices: { [`refer:${T}`]: T } }), T)?.reason !== 'quiet', careItemFor(garam({ notices: { [`refer:${T}`]: T } }), T))
}

/* 글 */
{
  const g = garam({ services: { venture: done('2026-12-27') } })
  const link = referLink('https://os.example/ask/0123456789ab', g.id)
  const ask = referAskText(g, '밝은컨설팅 김컨설 팀장', recentGood(g, T), true)
  const fwd = referForwardText({ sender: '밝은컨설팅 김컨설 팀장', specialties: '정책자금 · 고용지원금', link })
  check('부탁 글 — 대표님 이름 · 맡긴 일 · 부담 없이', /정가람 대표님/.test(ask) && /편하게 넘기셔도/.test(ask) && /그대로 전해/.test(ask), ask)
  check('전달 글 — 주소가 끝 줄 · 소개하는 분 이름은 없음', fwd.split('\n').at(-1) === link && !/정가람|가람정밀/.test(fwd) && /김컨설/.test(fwd), fwd)
  check('사례금 · 할인 · 보장 말 0', !/사례|할인|수수료|보장|무조건|환급/.test(ask + fwd))
  check('주소가 없으면 전화 · 전화도 없으면 말로', /010-/.test(referForwardText({ sender: '김', phone: '010-1' })) && !/undefined|\n$/.test(referForwardText({ sender: '' })), referForwardText({ sender: '' }))
}

/* 고맙다는 인사 */
{
  const g = garam()
  const lead = applied('n9', `(소개 ${referCode(g.id)}) 비밀 고민입니다`)
  const [n, ...rest] = thanksNotices([g, lead], T, '김컨설 팀장')
  check('한 통 · 소개한 분에게', n?.clientId === g.id && rest.length === 0 && /정가람 대표님/.test(n.text), n)
  check('글에 누가 신청했는지 · 고민 · 계약 이야기 0', !/새한|이새한|비밀|계약|신청/.test(n.text), n.text)
  const sent = withNoticeSent(g, n, T).record
  check('[보냈어요] 뒤 없음 · 저장했다 읽어도', thanksNotices([normalizeClientOps(JSON.parse(JSON.stringify(sent))), lead], T, '').length === 0, sent.notices)
  const lead2 = applied('n10', `(소개 ${referCode(g.id)}) 또`, { companyName: '두번째', createdAt: '2026-12-28T02:00:00.000Z' })
  check('그 뒤 또 소개하면 다시 한 통', thanksNotices([sent, lead, lead2], T, '')[0]?.mark.type === 'notice' && thanksNotices([sent, lead, lead2], T, '').length === 1)
  check('둘을 소개해도 한 통', thanksNotices([g, lead, lead2], T, '').length === 1 && /외 1곳/.test(thanksNotices([g, lead, lead2], T, '')[0].title))
  check('14일 지난 소개 · 옮겨 온 예전 목록은 없음', thanksNotices([g, applied('n11', `(소개 ${referCode(g.id)}) 문의`, { createdAt: '2026-12-10T02:00:00.000Z' })], T, '').length === 0)
  check('소개해 주신 곳', referredFrom(g.id, [g, lead, lead2]).map((c) => c.id).join() === 'n10,n9', referredFrom(g.id, [g, lead, lead2]).map((c) => c.id))
  const self = applied('n12', '문의')
  const own = { ...self, sales: { ...self.sales!, referCode: referCode(self.id) } }
  check('자기 주소로 자기가 신청하면 소개가 아니다', referredBy(own, referIndex([own])) === null)
}

/* 신청 화면 */
{
  const f: IntakeForm = { ...EMPTY_INTAKE_FORM, name: '이새한', phone: '010-2222-3333', consent: true }
  check('보통 신청은 500자 그대로', messageMax(f) === 500 && validateIntake({ ...f, message: 'ㄱ'.repeat(500) }) === '')
  const by = { ...f, by: referCode('x') }
  check('소개 신청은 표시까지 더해 500자', messageMax(by) === 500 - referTag({ by: by.by }).length && validateIntake({ ...by, message: 'ㄱ'.repeat(messageMax(by) + 1) }) !== '' && validateIntake({ ...by, message: 'ㄱ'.repeat(messageMax(by)) }) === '')
}

/* 독립 검토에서 짚은 것(D-1023) */
{
  const g = garam()
  const code = referCode(g.id)
  const again = (r: ClientOpsRecord) => normalizeClientOps(JSON.parse(JSON.stringify(r)))
  // 1 표시는 서버가 넣은 그대로일 때 한 번만 뗀다
  const twice = applied('r1', `(소개 ${code}) (소개: 정가람 대표님) 소개로 왔어요`)
  check('신청한 분이 적은 (소개: …) 는 남는다', twice.sales?.concern === '(소개: 정가람 대표님) 소개로 왔어요' && again(again(twice)).sales?.concern === twice.sales.concern, twice.sales)
  const memo = withSalesInfo(applied('r2', '문의'), { source: '전화', concern: '(소개: 박영업) 통화 때 하신 말씀' })
  check('내가 적은 고민은 저장할 때 잘리지 않는다', again(memo).sales?.concern === '(소개: 박영업) 통화 때 하신 말씀' && again(memo).sales?.source === '전화', again(memo).sales)
  const chosen = applied('r3', '(소개) 문의', { sales: { stage: 'lead', source: '스레드', referrer: '', interests: [], concern: '(소개) 문의', expectedFee: null, history: [], movedAt: '' } })
  check('경로를 고른 신청의 글은 그대로', chosen.sales?.source === '스레드' && chosen.sales.concern === '(소개) 문의', chosen.sales)
  // 2 이름만 같은 다른 분
  const people = [garam(), rec('p1', { companyName: '대성정밀', representativeName: '김철수' })]
  const by = (typed: string) => referredBy(rec('q', { status: 'waiting', sales: { stage: 'lead', source: '소개', referrer: typed, interests: [], concern: '', expectedFee: null, history: [], movedAt: '' } }), referIndex(people))
  for (const t of ['삼성생명 김철수 지점장', '가온세무회계 김철수 세무사', '노무사 김철수', '한빛정밀 김철수 대표']) check(`'${t}' 는 우리 고객 김철수가 아니다`, by(t)?.client === null && by(t)?.label === t, by(t)?.label)
  for (const t of ['대성정밀 김철수 대표', '대성정밀 김철수 대표님', '대성정밀', '(주)대성정밀 김철수']) check(`'${t}' 는 그 고객`, by(t)?.client?.id === 'p1' && by(t)?.sure === true, by(t)?.label)
  check('이름만 적은 것은 잇되 확실하다고 하지 않는다', by('김철수 대표님')?.client?.id === 'p1' && by('김철수')?.sure === false, by('김철수'))
  const nameOnly = applied('r4', '(소개: 김철수) 문의')
  const doubt = thanksNotices([...people, nameOnly], T, '')[0]
  check('이름만 같으면 보내기 전에 묻는 한 줄 · 주소로 온 것은 없음', /이 분이 맞으면/.test(doubt?.doubt ?? '') && thanksNotices([g, applied('r5', `(소개 ${code}) 문의`)], T, '')[0]?.doubt === undefined, doubt)
  // 3 자기 주소로 다시 신청한 고객(다른 기록)
  const selfAgain = applied('r6', `(소개 ${code}) 문의`, { companyName: '정가람', contactPhone: '01011112222' })
  check('같은 전화로 다시 신청하면 자기 소개가 아니다', referredBy(selfAgain, referIndex([g, selfAgain])) === null && thanksNotices([g, selfAgain], T, '').length === 0 && referredFrom(g.id, [g, selfAgain]).length === 0)
  const good = garam({ services: { venture: done('2026-12-22') } })
  check('그런 신청 때문에 소개 부탁이 멈추지 않는다', referDue([good], T).length === 1 && referDue([good, selfAgain], T).length === 1 && referDue([good, applied('r6b', `(소개 ${code}) 문의`)], T).length === 0, referDue([good], T).length)
  // 4 영업자 — 신청한 분이 적은 것과 내가 적은 것
  const typed = applied('r7', '(소개: 이소개) 문의')
  const draft = (r: ClientOpsRecord, all = [r]) => contractCloseDraft(r, { today: T, records: all }).agentName
  check('신청한 분이 적은 소개한 분은 영업자가 아니다', draft(typed) === '' && agentNameGuess(typed) === '')
  const mine = withSalesInfo(typed, { referrer: '박영업' })
  check('신청으로 온 업체라도 내가 고쳐 적은 이름은 영업자로', draft(mine) === '박영업' && agentNameGuess(mine) === '박영업' && again(mine).sales?.referSaid === undefined, mine.sales)
  const plain = withSalesInfo(applied('r8', '문의'), { referrer: '박영업' })
  check('소개 없이 들어온 신청에 적은 영업자도', draft(plain) === '박영업' && draft(again(plain)) === '박영업')
  check('다른 칸을 고쳐도 신청한 분이 적은 것은 그대로', draft(again(withSalesInfo(typed, { concern: '직원 4명' }))) === '')
  // 5 잘못 온 주소 — 유입 경로를 고치면 소개가 풀린다
  const wrong = applied('r9', `(소개 ${code}) 문의`)
  const fixed = again(withSalesInfo(wrong, { source: '스레드' }))
  check('유입 경로를 바꾸면 소개가 풀린다', referredBy(fixed, referIndex([g, fixed])) === null && fixed.sales?.source === '스레드', fixed.sales)
  // 6 두 기록을 모은 뒤
  const lead = applied('r10', `(소개 ${code}) 문의`)
  const keep = rec('r11', { companyName: '새한테크', status: 'waiting', contract: {}, createdAt: '2026-01-05T00:00:00.000Z' })
  const both = again(gatheredRecord(keep, lead, `${T}T00:00:00.000Z`))
  const one = thanksNotices([g, both], T, '')
  check('모은 뒤에도 고맙다는 인사가 남는다', one.length === 1 && one[0].clientId === g.id && both.sales?.source === '소개', both.sales)
  const thanked = withNoticeSent(g, thanksNotices([g, lead], T, '')[0], T).record
  check('이미 인사했으면 모아도 다시 없음', thanksNotices([thanked, both], T, '').length === 0)
  const oldG = garam({ archivedAt: '2026-12-20T00:00:00.000Z' })
  const newG = rec('r12', { companyName: '가람정밀', representativeName: '정가람', contactPhone: '010-1111-2222' })
  check('소개한 분의 기록을 모았으면 지금 기록으로', referredBy(lead, referIndex([oldG, newG, lead]))?.client?.id === 'r12' && thanksNotices([oldG, newG, lead], T, '')[0]?.clientId === 'r12')
  // 7 같은 날 두 번째 소개
  const second = applied('r13', `(소개 ${code}) 또`, { companyName: '두번째' })
  const after = thanksNotices([again(thanked), lead, second], T, '')
  check('같은 날 또 소개해도 그 소개에 한 통 · 이미 인사한 곳은 안 셈', after.length === 1 && /두번째/.test(after[0].title) && !/외/.test(after[0].title), after[0]?.title)
  // 9 예전 목록을 옮겨 온 업체
  const moved = rec('r14', { createdAt: `${T}T01:00:00.000Z`, sales: { stage: 'closing', source: '소개', referrer: '가람정밀', interests: [], concern: '', expectedFee: null, history: [], movedAt: '' }, activity: [{ id: 'm', at: `${T}T01:00:00.000Z`, kind: 'profile', text: MOVED_IN_TEXT, serviceKey: null }] })
  check('옮겨 온 예전 목록 때문에 소개 부탁이 멈추지 않는다', referDue([good, moved], T).some((x) => x.client.id === good.id), referDue([good, moved], T).length)
  // 8 말로
  const names = [{ id: 'c1', companyName: '한솔테크(주)' }]
  for (const t of ['한솔테크 소개 부탁했어', '한솔테크 소개 부탁 문자 보냈어', '한솔테크 소개 부탁했다고 적어 줘']) check(`말 '${t}'`, sentTick(t, names)?.kinds.join() === 'refer', sentTick(t, names))
  check("'감사 인사 보냈어' 는 첫 인사가 아니다", sentTick('한솔테크 감사 인사 보냈어', names)?.kinds.join() === 'thanks' && sentTick('한솔테크 첫 인사 보냈어', names)?.kinds.join() === 'hello')
  check('그냥 감사 문자 써 달라는 말은 예전 그대로', clientAsk('한솔테크 감사 문자 써 줘', names)?.kind !== 'text')
}

/* D-1035 하루 안에 다시 보낸 글 — 서버가 적지 않는 것을 '전달됐어요' 라고 하지 않게 */
{
  const mem = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), all: () => [...m.entries()].join('|') }
  }
  const s = mem()
  const f = (message: string, over: object = {}) => ({ ...EMPTY_INTAKE_FORM, name: '박다시', phone: '010-2222-0001', message, ...over })
  const at = Date.parse('2026-12-30T01:00:00Z')
  const H = 3600_000
  check('처음 보냄은 그냥 보낸 것', noteSent('abc', f('정책자금 상담'), at, s) === false)
  check('번호 · 글을 그대로 남기지 않는다', !/2222|정책자금|박다시/.test(s.all()), s.all())
  check('하루 안에 다른 글이면 새 글은 안 들어간 것', noteSent('abc', f('급합니다', { phone: '01022220001' }), at + 3 * H, s) === true)
  check('같은 글 · 빈 글이면 버려진 것이 없다', noteSent('abc', f('정책자금  상담 '), at + 3 * H, s) === false && noteSent('abc', f(''), at + 3 * H, s) === false)
  check('다른 연락처 · 다른 주소는 새 신청', noteSent('abc', f('급합니다', { phone: '010-3333-0001' }), at + 3 * H, s) === false && noteSent('def', f('급합니다'), at + 3 * H, s) === false)
  check('다시 보냈다고 하루를 새로 세지 않는다', noteSent('abc', f('또'), at + 23 * H, s) === true && noteSent('abc', f('또'), at + 25 * H, s) === false)
  check('저장 공간을 막아 둔 브라우저 · 깨진 값', noteSent('abc', f('글'), at, null) === false && noteSent('abc', f('글'), at, { getItem: () => '{x', setItem: () => { throw new Error('full') } }) === false)

  /* D-1062 답을 못 받은 신청 — 들어갔는지 모르는 것을 '잘 전달됐어요' 라고 하지 않게 */
  const u = mem()
  noteUnsure('abc', f('정책자금 상담'), at, u)
  check('답을 못 받은 뒤 고쳐 보냄 → 어느 글이 갔는지 모른다고', sentKind('abc', f('특허 상담'), at + 60_000, u) === 'maybe')
  check('같은 글을 그대로 다시 보냄 → 어느 쪽이든 그 글이다', sentKind('abc', f('정책자금 상담'), at + 60_000, u) === 'sent' && sentKind('abc', f(''), at + 60_000, u) === 'sent')
  check('다른 분 · 하루 뒤는 새 신청', sentKind('abc', f('특허', { phone: '010-3333-0001' }), at + 60_000, u) === 'sent' && sentKind('abc', f('특허'), at + 25 * H, u) === 'sent')
  const v = mem()
  noteSent('abc', f('처음'), at, v)
  noteUnsure('abc', f('둘째'), at + H, v)
  check('이미 들어간 신청이 있으면 그 기록을 덮지 않는다', sentKind('abc', f('둘째'), at + 2 * H, v) === 'again')
  check('서버가 까닭을 말한 거절은 못 받은 것이 아니다', !unanswered({ message: 'too many requests' }) && !unanswered({ message: 'invalid phone' }) && !unanswered({ message: 'name required' }) && unanswered({ message: 'TypeError: Failed to fetch' }) && unanswered(new Error('Load failed')))
}

/* D-1062 걸 수 없는 번호로 '곧 연락드릴게요' 가 되지 않게 */
{
  const ok = ['010-1234-5678', '01012345678', '010.1234.5678', '０１０－１２３４－５６７８', '010 1234 5678', '02-123-4567', '02-1234-5678', '031-123-4567', '0507-1234-5678', '1588-1234', '+82 10-1234-5678', '82-10-1234-5678', '011-123-4567', '+1 415 555 0100', '(02) 123-4567', '']
  const bad = ['--------', '010-1234-567', '010-1234', '010-1234-56789', '1234-5678', '전화 주세요', '010-1234-5678 저녁', '02-12345']
  for (const p of ok) check(`번호 통과 — '${p}'`, phoneProblem(p) === '', phoneProblem(p))
  for (const p of bad) check(`번호 다시 확인 — '${p}'`, phoneProblem(p) !== '', p)
  check('서버로 가는 꼴은 서버 규칙(숫자 · 하이픈)에 맞는다', ok.filter(Boolean).every((p) => /^[0-9+() -]{8,20}$/.test(cleanPhone(p))), ok.map(cleanPhone))
  check('몰렸을 때 남의 탓을 하지 않는다', /몰렸어요/.test(intakeErrorText({ message: 'too many requests' })) && !/너무 많이/.test(intakeErrorText({ message: 'too many requests' })))
  check("'(주)' 가 붙은 소개한 분 이름 — '주' 가 이름에 남지 않는다", referTag({ name: '(주)가람정밀 정가람' }).includes('가람정밀 정가람') && !/주 가람|주가람/.test(referTag({ name: '(주)가람정밀 정가람' })) && !/㈜/.test(referTag({ name: '㈜ 가람정밀' })))
}

/* 말로 */
{
  const ctx = { clients: [{ id: 'c1', companyName: '한솔테크(주)' }], today: T, basic: true }
  const go = (t: string) => {
    const p = planCommand(normalizeSpoken(t), ctx as unknown as Parameters<typeof planCommand>[1])
    return p?.kind === 'open' ? p.path : (p?.kind ?? null)
  }
  for (const t of ['한솔테크 소개 부탁 글 써 줘', '한솔테크 소개 부탁해 줘', '한솔테크 소개 부탁 문구 만들어 줘', '한솔테크 소개해 달라고 부탁 글 써 줘']) check(`말 '${t}'`, go(t) === '/ops/clients/c1?refer=1', go(t))
  for (const t of ['한솔테크 회사 소개 글 써 줘', '한솔테크 소개한 사람 박영업으로 적어 줘', '한솔테크 소개서 만들어 줘', '한솔테크 소개 부탁했어', '한솔테크 회사 소개 주소 알려 줘', '한솔테크 신제품 소개 요청 메일 써 줘', '한솔테크 소개 부탁했다고 적어 줘', '한솔테크 서비스 소개 부탁 글 써 줘']) check(`말 '${t}' 는 아니다`, go(t) !== '/ops/clients/c1?refer=1', go(t))
}

console.log(`\nD-1023 소개: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
