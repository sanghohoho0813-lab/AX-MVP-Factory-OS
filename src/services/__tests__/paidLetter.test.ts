/* D-1139 입금 확인 글 — 보내신 돈을 받았다는 답 · 사흘까지 · 금액은 적지 않음 · 매달 돈은 늦었던 것만 · 첫 안내와 두 통 0 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { bundleGroups, bundleNotice } from '../outboundBundle'
import { outboundNotices, withNoticeSent } from '../outbound'
import { textKindsIn } from '../command/clientCommand'
import { planCommand } from '../command/router'
import { sentChoices } from '../command/tickRun'
import { noticeSays } from '../noticeShape'

let pass = 0
let fail = 0
const check = (n: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log(`FAIL  ${n}`, got === undefined ? '' : JSON.stringify(got))
  }
}
/** 2027-01-12 는 화요일 */
const T = '2027-01-12'
const at = (d: string) => `${d}T03:00:00.000Z`
const fee = (o: object) => ({ id: 'f1', serviceKey: null, kind: 'deposit', label: '계약금', amount: 1_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '2027-01-12', receivedAt: null, note: '', ...o })
const svc = (status: string) => ({ status, dueDate: '', nextStep: '', note: '', startedAt: at('2027-01-10'), completedAt: null, waitingSince: null })
const mk = (o: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '새봄푸드', representativeName: '박은영', contactPhone: '010-1111-2222', status: 'active', createdAt: at('2026-12-01'), updatedAt: at('2026-12-01'), services: {}, fees: [], docRequests: [], ...o } as never)
const paid = (r: ClientOpsRecord, d = T) => outboundNotices([r], d, '나은컨설팅 강하람').filter((n) => n.kind === 'paid')
const one = (r: ClientOpsRecord, d = T) => paid(r, d)[0]

/* PL1 한 건 */
{
  const r = mk({ services: { policyFund: svc('in_progress') }, fees: [fee({ receivedAt: T, agentFee: 200_000, agentName: '김영업' })] })
  const n = one(r)
  check('PL1 받은 날 바로 한 통', !!n && n.text.includes('오늘 보내 주신 계약금 입금 확인했습니다') && n.text.startsWith('안녕하세요, 박은영 대표님.'), n?.text)
  check('PL1b 이어서 할 일', !!n && n.text.includes('정책자금 일은 이어서 진행하겠습니다'), n?.text)
  check('PL1c 금액 · 수수료 · 영업자 이름은 글에 없다(부가세를 더해 보내셨을 수 있다)', !!n && !/만원|원 |김영업|수수료/.test(n.text), n?.text)
  check('PL1d 목록 한 줄에는 금액', !!n && n.title.includes('100만원') && n.title.includes('오늘'), n?.title)
  check('PL1e 사흘까지 · 그 뒤엔 없다', paid(r, '2027-01-15').length === 1 && paid(r, '2027-01-16').length === 0)
  check('PL1f 다음 날에는 날짜로', one(r, '2027-01-13').text.includes('1월 12일(화) 보내 주신'), one(r, '2027-01-13').text)
  const s = withNoticeSent(r, n, T, at(T))
  const read = normalizeClientOps(JSON.parse(JSON.stringify(s.record)))
  check('PL1g [보냈어요] 뒤에는 안 뜨고 · 저장했다 읽어도', paid(read).length === 0 && read.notices?.['paid:f1'] === T, read.notices)
  check('PL1h 되돌리면 다시', paid(s.undo(read)).length === 1)
}
/* PL2 여러 건 · 나눠 받은 돈 */
{
  const two = mk({ fees: [fee({ receivedAt: T }), fee({ id: 'f2', label: '자문료 1월분', kind: 'interim', receivedAt: T })] })
  check('PL2 같은 날 두 건은 한 통', paid(two).length === 1 && one(two).text.includes('계약금 · 자문료 1월분 입금 확인했습니다'), paid(two).map((n) => n.text))
  const diff = mk({ fees: [fee({ receivedAt: '2027-01-11' }), fee({ id: 'f2', label: '중도금', kind: 'interim', receivedAt: T })] })
  check('PL2b 날이 다르면 줄로', one(diff).text.includes('· 계약금 — 1월 11일(월)') && one(diff).text.includes('· 중도금 — 1월 12일(화)'), one(diff).text)
  const sent = withNoticeSent(two, one(two), T, at(T)).record
  check('PL2c 둘 다 보낸 것으로', sent.notices?.['paid:f1'] === T && sent.notices?.['paid:f2'] === T, sent.notices)
  const part = mk({ fees: [fee({ label: '계약금 (일부)', amount: 600_000, receivedAt: T }), fee({ id: 'f2', label: '계약금 (나머지)', amount: 400_000, partOf: 'f1', dueDate: '2027-01-20' })] })
  check('PL3 일부만 받은 돈은 받은 금액과 남은 금액', one(part).text.includes('계약금 100만원 가운데 60만원 입금 확인했습니다') && one(part).text.includes('남은 40만원은 1월 20일(수)까지'), one(part).text)
  const noDay = mk({ fees: [fee({ label: '계약금 (일부)', amount: 600_000, receivedAt: T }), fee({ id: 'f2', label: '계약금 (나머지)', amount: 400_000, partOf: 'f1', dueDate: '' })] })
  check('PL3b 남은 돈의 날을 모르면 날을 지어내지 않는다', one(noDay).text.includes('남은 금액은 40만원입니다'), one(noDay).text)
  const cut = mk({ fees: [fee({ label: '계약금 (일부)', amount: 600_000, receivedAt: T })] })
  check('PL3c 나머지를 깎아 드린 돈은 그냥 받았다고', one(cut).text.includes('보내 주신 계약금 입금 확인했습니다') && !one(cut).text.includes('만원'), one(cut).text)
  check('PL3d 일부를 받은 날 나머지를 재촉하지 않는다', outboundNotices([part], T, '').every((n) => n.kind !== 'fee'))
}
/* PL4 매달 받는 돈 */
{
  const m = (o: object) => fee({ kind: 'success', label: '자문료 1월분', monthly: 'm_a', amount: 330_000, dueDate: '2027-01-05', receivedAt: T, ...o })
  check('PL4 매달 돈은 달마다 알리지 않는다', paid(mk({ fees: [m({})] })).length === 0)
  check('PL4b 늦어서 안내를 보냈던 돈이 들어오면 답한다', paid(mk({ fees: [m({})], notices: { 'fee:f1': '2027-01-09' } })).length === 1)
  check('PL4c 미리 보낸 안내는 재촉이 아니다', paid(mk({ fees: [m({})], notices: { 'fee:f1': '2027-01-04' } })).length === 0)
  const late = mk({ fees: [m({ id: 'f0', label: '자문료 12월분', dueDate: '2026-12-05' }), m({})], notices: { 'fee:f0': '2027-01-09' } })
  check('PL4d 두 달이 밀렸다가 같이 들어오면 둘 다', one(late).text.includes('자문료 12월분 · 자문료 1월분'), one(late)?.text)
}
/* PL5 다른 안내와 */
{
  const start = { id: 'st-2027', on: T, works: ['policyFund'], fees: ['f1', 'f2'], monthly: [], more: false, offer: false }
  const r = mk({ services: { policyFund: svc('in_progress') }, contract: { signedAt: T, startsAt: T, endsAt: '', kind: 'cash', policies: [], note: '', start }, fees: [fee({ receivedAt: T }), fee({ id: 'f2', label: '잔금', kind: 'success', dueDate: '2027-02-10' })] })
  const all = outboundNotices([r], T, '나은컨설팅')
  const first = all.find((n) => n.kind === 'start')
  check('PL5 계약 첫 안내가 아직이면 그 글이 말한다(두 통 0)', !!first && first.text.includes('입금 확인했습니다') && paid(r).length === 0, all.map((n) => n.kind))
  const sent = withNoticeSent(r, first!, T, at(T)).record
  check('PL5b 첫 안내를 보냈으면 같은 말을 또 하지 않는다', paid(sent).length === 0 && sent.notices?.['paid:f1'] === T, sent.notices)
  const before = mk({ ...r, fees: [fee({}), fee({ id: 'f2', label: '잔금', kind: 'success', dueDate: '2027-02-10' })] } as never)
  const told = withNoticeSent(before, outboundNotices([before], T, '').find((n) => n.kind === 'start')!, T, at(T)).record
  const later = { ...told, fees: told.fees.map((f) => (f.id === 'f1' ? { ...f, receivedAt: T } : f)) }
  check('PL5c 첫 안내를 보낸 뒤 그날 입금하시면 답한다', paid(later).length === 1, later.notices)
  check('PL5d 돌려드린 돈 · 떠난 곳에는 내지 않는다', paid(mk({ fees: [fee({ receivedAt: T, refunds: [{ id: 'x', amount: 1_000_000, on: T, note: '' }] })] })).length === 0 && paid(mk({ sales: { stage: 'lost' }, fees: [fee({ receivedAt: T })] })).length === 0)
  check('PL5e 금액을 모르는 돈 · 앞날로 적힌 돈', paid(mk({ fees: [fee({ amount: null, receivedAt: T })] })).length === 0 && paid(mk({ fees: [fee({ receivedAt: '2027-01-13' })] })).length === 0)
  const inv = mk({ fees: [fee({ receivedAt: T, invoiceAt: '2027-01-12' })] })
  check('PL5f 세금계산서를 이미 발행했으면 그 말까지', one(inv).text.includes('세금계산서는 오늘 발행해 드렸습니다'), one(inv).text)
  const mix = mk({ fees: [fee({ receivedAt: T }), fee({ id: 'f9', label: '컨설팅 비용', kind: 'success', dueDate: '2027-01-08' })] })
  const list = outboundNotices([mix], T, '나은컨설팅')
  const f = list.find((n) => n.kind === 'fee')
  check('PL5g 같은 날 다른 돈을 부탁드리면 한 통 — 받은 것 먼저', list.length === 1 && !!f && f.text.split('\n')[1] === '오늘 보내 주신 계약금 잘 받았습니다.' && f.text.includes('컨설팅 비용'), list.map((n) => n.text))
  const both = withNoticeSent(mix, f!, T, at(T)).record
  check('PL5h 보내면 둘 다 적힌다', both.notices?.['paid:f1'] === T && both.notices?.['fee:f9'] === T && outboundNotices([both], T, '').length === 0, both.notices)
  const docs = mk({ fees: [fee({ receivedAt: T })], docRequests: [{ id: 'r1', sentAt: '2027-01-05', title: '서류', items: [{ label: '재무제표', where: '' }] }] })
  const b = bundleNotice([...bundleGroups(outboundNotices([docs], T, '나은컨설팅')).values()][0] ?? [])
  check('PL5i 서류 부탁과는 사람이 한 통으로 묶을 수 있다 — 받은 것 먼저', !!b && b.text.includes('[입금 확인]') && b.text.indexOf('[입금 확인]') < b.text.indexOf('[서류]'), b?.text)
}
/* PL7 독립 검토에서 나온 것 */
{
  const priv = one(mk({ services: { policyFund: svc('in_progress') }, fees: [fee({ label: '가지급금 정리 비용', kind: 'deposit', receivedAt: T })] }))
  check('PL7 문자 알림에 뜨면 곤란한 이름은 부르지 않는다', !!priv && !priv.text.includes('가지급금') && priv.text.includes('보내 주신 대금 입금 확인했습니다'), priv?.text)
  const g = (o: object) => fee({ kind: 'success', label: '자문료 1월분', monthly: 'm_a', amount: 330_000, dueDate: '2027-01-10', receivedAt: '2027-01-10', ...o })
  const last = mk({ fees: [g({ id: 'a12', label: '자문료 12월분', dueDate: '2026-12-10', receivedAt: '2026-12-16' }), g({})], notices: { 'fee:a12': '2026-12-15', 'paid:a12': '2026-12-16' } })
  check('PL7b 앞 달이 늦었어도 이 달을 제날짜에 보내셨으면 띄우지 않는다', paid(last).length === 0, paid(last).map((n) => n.text))
  const thrice = mk({
    fees: [fee({ label: '계약금 (일부)', amount: 600_000, receivedAt: '2027-01-11' }), fee({ id: 'f2', label: '계약금 (일부)', amount: 300_000, partOf: 'f1', receivedAt: T }), fee({ id: 'f3', label: '계약금 (나머지)', amount: 100_000, partOf: 'f1', dueDate: '2027-01-25' })],
  })
  check('PL7c 이틀에 나눠 보내셔도 남은 금액은 한 번만', one(thrice).text.split('남은 10만원').length === 2, one(thrice).text)
  const soon = mk({ fees: [fee({ label: '계약금 (일부)', amount: 600_000, receivedAt: T }), fee({ id: 'f2', label: '계약금 (나머지)', amount: 400_000, partOf: 'f1', dueDate: '2027-01-13' })] })
  const s1 = outboundNotices([soon], T, '나은컨설팅').filter((n) => n.kind === 'fee' || n.kind === 'paid')
  check('PL7d 그 나머지를 부탁드리는 글이면 남은 금액을 두 번 말하지 않는다', s1.length === 1 && s1[0].text.split('40만원').length === 2, s1.map((n) => n.text))
  const claim = mk({
    services: { policyFund: { ...svc('done'), completedAt: at(T) } },
    fees: [fee({ kind: 'success', label: '잔금 (일부)', amount: 400_000, receivedAt: '2027-01-11', dueDate: '' }), fee({ id: 'f2', kind: 'success', label: '잔금 (나머지)', amount: 600_000, partOf: 'f1', dueDate: '', conditionKind: 'project_done', conditionMetAt: T })],
  })
  const s2 = outboundNotices([claim], T, '나은컨설팅').filter((n) => n.kind === 'fee' || n.kind === 'paid')
  check('PL7e 잘 받았다는 말을 두 번 하지 않는다', s2.length === 1 && (s2[0].text.match(/잘 (?:받았|확인했)습니다/g) ?? []).length === 1, s2.map((n) => n.text))
  const wrong = mk({ fees: [fee({ receivedAt: '2027-01-20' })], notices: { 'paid:f1': T } })
  check('PL7f 잘못 적은 입금을 되돌린 뒤 진짜로 들어오면 다시 답한다', paid(wrong, '2027-01-20').length === 1)
  const work = one(mk({ services: { taxAdvisory: svc('in_progress') }, fees: [fee({ receivedAt: T })] }))
  check("PL7g '업무 일' 처럼 겹치지 않는다", !!work && !/업무 일은|일 일은/.test(work.text), work?.text)
  const old = one(mk({ fees: [fee({ receivedAt: T, invoiceAt: '2026-12-30' })] }))
  check('PL7h 지난해 계산서는 말하지 않는다', !!old && !old.text.includes('세금계산서'), old?.text)
  // 받은 돈이 없는 업체에 '입금 확인 문자' 를 물으면 독촉 글을 내주지 않는다
  const due = mk({ fees: [fee({ id: 'f2', label: '중도금', dueDate: '2027-01-08' })] })
  const own = outboundNotices([due], T, '')
  check("PL7i 받은 돈이 없으면 독촉 글을 '입금 확인' 이라고 내주지 않는다", own.length === 1 && !noticeSays(own[0], ['paid']) && sentChoices({ kinds: ['paid'] }, own).length === 0, own.map((n) => n.kind))
  const both = mk({ fees: [fee({ receivedAt: T }), fee({ id: 'f9', label: '컨설팅 비용', kind: 'success', dueDate: '2027-01-08' })] })
  check('PL7j 다른 부탁에 얹혀 나가는 글이면 그 글을', sentChoices({ kinds: ['paid'] }, outboundNotices([both], T, '')).length === 1)
}
/* PL6 말로 */
{
  for (const t of ['입금 확인 문자', '입금 확인했다고 보낼 글', '입금 확인 답장', '입금 확인 안내 문자', '입금 확인됐다는 문자', '입금 잘 받았다고 문자', '돈 받았다고 문자', '입금 확인 안내']) check(`PL6 '${t}'`, textKindsIn(t).length === 1 && textKindsIn(t)[0][0].includes('paid'), textKindsIn(t).map((x) => x[2]))
  for (const t of ['입금 안내 문자', '잔금 안내 문구', '돈 보내 달라는 문자', '입금 확인해 달라는 문자', '입금 확인 부탁 문자']) check(`PL6b '${t}' 는 예전대로`, textKindsIn(t).some(([k]) => k.includes('fee')) && !textKindsIn(t).some(([k]) => k.includes('paid')))
  const p = planCommand('새봄푸드 입금 확인 문자 보여 줘', { today: T, nowMin: 600, clients: [{ id: 'c1', companyName: '새봄푸드' }] } as never)
  check('PL6c 업체 이름과 같이', JSON.stringify(p ?? '').includes('"paid"'), p)
}
console.log(`\n입금 확인 글 ${pass} passed · ${fail} failed`)
process.exit(fail ? 1 : 0)
