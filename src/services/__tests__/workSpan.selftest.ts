/**
 * D-1126 '얼마나 걸려요?' — 기간 읽기 · 날 세기 · 앞선 기록 · 제안서 → 계약 → 목표일 → 늦어질 때 알림 · 말로.
 */
import type { ClientOpsRecord, SalesProposal } from '../../types/clientOps'
import { normalizeClientOps, withService } from '../clientOpsService'
import { mergeClientEdits } from '../clientMerge'
import { buildDecisions } from '../decisions'
import { buildOfferDoc, cleanOffer, offerChips, offerKakao, type OfferInput } from '../offerSheet'
import { quoteLines } from '../billPaper'
import { outboundNotices, withNoticeSent } from '../outbound'
import { contractCloseDraft, contractPromises, withContractClose } from '../salesContract'
import { lateWorks, toldDate } from '../workPromise'
import { pastDays, pastDaysText, pastFees } from '../workPast'
import { workNameKey } from '../contractWork'
import { serviceCallName } from '../../content/clientOpsCatalog'
import { spanEnd, spanOf, spanWord } from '../workSpan'
import { planCommand } from '../command/router'
import { spanOfWorkAsk } from '../command/spanSay'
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
const at = (day: string): string => `${day}T03:00:00.000Z`

/* ── 기간 읽기 ── */
const READ: [string, [number, number] | null][] = [
  ['6주', [0, 42]], ['약 6주', [0, 42]], ['6주 정도', [0, 42]], ['두 달', [2, 0]], ['두달 정도', [2, 0]], ['2개월', [2, 0]], ['3~4주', [0, 28]], ['3 ~ 4주', [0, 28]], ['3주~4주', [0, 28]], ['2∼3개월', [3, 0]],
  ['한 달 반', [1, 15]], ['한달', [1, 0]], ['일주일', [0, 7]], ['이주일', [0, 14]], ['보름', [0, 15]], ['반년', [6, 0]], ['1년', [12, 0]], ['1년 반', [18, 0]], ['10일 이내', [0, 10]], ['최대 3개월', [3, 0]], ['석 달', [3, 0]], ['넉달', [4, 0]],
  ['3주~2개월', [2, 0]], ['90일', [0, 90]], ['약 2~3개월 소요', [3, 0]], ['3개월 안', [3, 0]],
  ['1.5개월', [1, 15]], ['2.5주', [0, 17]], ['1~2.5개월', [2, 15]], ['6주(예상)', [0, 42]], ['6주.', [0, 42]], ['열흘', [0, 10]], ['한두 달', [2, 0]], ['두세 달', [3, 0]], ['3개월 걸려요', [3, 0]], ['3개월 예정', [3, 0]], ['3개월 안에', [3, 0]], ['1년 6개월', [18, 0]], ['2개월 2주', [2, 14]], ['6–8주', [0, 56]], ['6～8주', [0, 56]], ['보름~한 달', [1, 0]],
  ['1.2주', null], ['0.5개월', null], ['2(3)개월', null], ['빠르면 2주', null], ['2개월~3주', null], ['3개월~6주', null], ['2주~10일', null], ['2주 6개월', null], ['1~2~3주', null], ['~3개월', null],
  ['', null], ['협의', null], ['서류 받은 뒤 2주', null], ['접수 후 30일', null], ['3월까지', null], ['상반기', null], ['4~3주', null], ['0주', null], ['99년', null], ['2주마다', null], ['6', null], ['3월', null], ['심사 기간 제외 2주', null], ['하루', null],
]
{
  const bad = READ.filter(([t, w]) => {
    const s = spanOf(t)
    return w ? !s || s.months !== w[0] || s.days !== w[1] : s !== null
  })
  check(`읽기 1 기간 ${READ.length}가지`, bad.length === 0, bad.map(([t]) => `${t} → ${JSON.stringify(spanOf(t))}`))
  check('세기 1 달은 같은 날 · 없으면 말일', spanEnd('2027-01-29', '한 달') === '2027-03-01' && spanEnd('2027-03-31', '6개월') === '2027-09-30', [spanEnd('2027-01-29', '한 달'), spanEnd('2027-03-31', '6개월')])
  check('세기 2 주말이면 다음 월요일', spanEnd('2027-01-04', '5일') === '2027-01-11' && spanEnd('2027-01-04', '6주') === '2027-02-15', [spanEnd('2027-01-04', '5일')])
  check('세기 3 못 읽으면 날짜 없음', spanEnd('2027-01-04', '협의') === '' && spanEnd('', '6주') === '')
  check('말 1 날 수 → 적을 말(올림) · 다시 읽힌다', spanWord(5) === '5일' && spanWord(42) === '약 6주' && spanWord(43) === '약 7주' && spanWord(75) === '약 3개월' && [5, 9, 42, 61, 200, 700].every((n) => spanOf(spanWord(n)) !== null), [spanWord(43), spanWord(75)])
}

const base = (over: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '(주)한솔테크', representativeName: '김한솔', contactName: '김한솔', contactPhone: '010-7777-1234', status: 'waiting', createdAt: at('2026-10-01'), ...over } as never)
const did = (id: string, company: string, from: string, to: string, key = 'venture', over: Record<string, unknown> = {}): ClientOpsRecord =>
  base({ id, companyName: company, status: 'active', services: { [key]: { status: 'done', startedAt: at(from), completedAt: at(to), dueDate: '', nextStep: '', note: '' } }, ...over })
const proposal = (over: Partial<SalesProposal> = {}): SalesProposal =>
  ({ at: '2027-01-04', packages: ['벤처인증'], feeManwon: 300, status: '제안 완료', monthly: false, note: '', lines: [{ name: '벤처인증', scope: '확인서 발급까지', fee: 300, span: '6주' }], ...over }) as never

/* ── 앞선 기록 ── */
{
  const list = [did('a', '가나', '2026-08-01', '2026-09-12'), did('b', '다라', '2026-09-01', '2026-09-22'), did('c', '마바', '2026-06-01', '2026-08-03'), did('d', '사아', '2026-10-01', '2026-10-01'), did('e', '자차', '2022-10-01', '2026-10-01'), did('f', '카타', '2026-10-01', '2026-11-01', 'patent')]
  const p = pastDays(list, '벤처인증', 'c1')
  check('기록 1 같은 업무만 · 같은 날 끝낸 것 · 몇 해 묵은 것은 빼고', p?.rows.length === 3 && p.lo === 21 && p.hi === 63 && p.mid === 42, p)
  check('기록 2 글', !!p && pastDaysText(p) === '앞서 3곳은 21일 ~ 63일(가운데 42일)', p && pastDaysText(p))
  check('기록 3 이 업체는 빼고 · 한 곳이면 그 날 수만', pastDaysText(pastDays(list, '벤처인증', 'a')!) === '앞서 2곳은 21일 · 63일' && pastDaysText(pastDays([list[0]], '벤처인증')!) === '앞서 1곳은 42일')
  check('기록 4 없으면 없음', pastDays([], '벤처인증') === null && pastDays(list, '없는 일') === null)
  const fee = (id: string, man: number, over: Partial<SalesProposal> = {}, opt = false) => base({ id, companyName: id, status: 'active', sales: { stage: 'contracted', proposal: proposal({ status: '계약 완료', lines: [{ name: '벤처 인증', scope: '', fee: man, ...(opt ? { opt: true } : {}) }], ...over }) } })
  const f = pastFees([fee('a', 200), fee('b', 300), fee('c', 900, { status: '제안 완료' }), fee('d', 800, {}, true)], '벤처인증')
  check('금액 1 계약한 것만 · 안 하신 것은 빼고', f?.rows.length === 2 && f.lo === 200 && f.hi === 300, f)
}

/* ── 제안서 ── */
const input = (over: Partial<OfferInput> = {}): OfferInput => ({ heard: [], terms: '', voices: [], results: [], year: [], lines: [{ name: '벤처인증', scope: '확인서 발급까지', fee: 300, span: ' 약  6주 ' }, { name: '경영 자문', scope: '', fee: 50, monthly: true, span: '1년' }], ...over }) as never
{
  const c = cleanOffer(input())
  check('제안 1 적은 기간이 남는다 · 매달 일에는 없다', c.lines?.[0].span === '약 6주' && !c.lines?.[1].span, c.lines)
  const r = base({ sales: { stage: 'm2', proposal: proposal({ lines: c.lines }) } })
  check('제안 2 저장했다 읽어도 그대로', normalizeClientOps(JSON.parse(JSON.stringify(r))).sales?.proposal?.lines?.[0].span === '약 6주')
  const doc = buildOfferDoc(r, c, '2027-01-04', { line: '미래에이아이랩', phone: '', intro: '' } as never)
  const text = offerKakao(doc)
  check('제안 3 카톡 글 · 종이의 한 줄', /벤처인증 — 확인서 발급까지 \(300만원 · 걸리는 기간 약 6주\)/.test(text) && /필요한 자료가 제때 모였을 때/.test(doc.note), text)
  const plain = buildOfferDoc(r, cleanOffer(input({ lines: [{ name: '벤처인증', scope: '', fee: 300 }] as never })), '2027-01-04', { line: '', phone: '', intro: '' } as never)
  check('제안 4 안 적으면 예전 글 그대로', plain.note === '지원금 · 자금 · 인증처럼 심사가 있는 일은 결과를 미리 약속드리지 않습니다.' && !/걸리는 기간/.test(offerKakao(plain)))
  const chip = offerChips(base({ id: 'n' }), [base({ id: 'x', sales: { stage: 'contracted', proposal: proposal({ status: '계약 완료' }) } })], ['벤처인증']).find((x) => x.name === '벤처인증')
  check('제안 5 다음 고객에게도 앞서 적은 기간이 이어진다', chip?.span === '6주', chip)
  const q = quoteLines(r)
  const lines = (Array.isArray(q) ? q : (q as { lines: { note: string }[] }).lines) as { note: string }[]
  check('견적 1 견적서 칸에도', lines.some((l) => /걸리는 기간 약 6주/.test(l.note)), q)
}

{
  // 다른 업체 이야기가 든 기간은 다음 고객 종이로 이어지지 않는다
  const from = (span: string) => offerChips(base({ id: 'n' }), [base({ id: 'x', companyName: '다움에너지', sales: { stage: 'contracted', proposal: proposal({ status: '계약 완료', lines: [{ name: '벤처인증', scope: '', fee: 300, span }] }) } })], ['벤처인증']).find((x) => x.name === '벤처인증')?.span
  check('제안 6 읽을 수 있는 기간만 이어진다', from('다움에너지 실사 뒤 2주') === undefined && from('12월 20일까지') === undefined && from('약 2달') === '약 2달', [from('다움에너지 실사 뒤 2주'), from('12월 20일까지')])
  const long = quoteLines(base({ sales: { stage: 'm2', proposal: proposal({ lines: [{ name: '벤처인증', scope: '가'.repeat(108), fee: 300, span: '약 3개월' }] }) } }))
  check('견적 2 설명이 길어도 기간은 잘리지 않는다', long[0].note.endsWith('걸리는 기간 약 3개월') && long[0].note.length <= 120, long[0].note)
}

/* ── 계약 → 목표일 ── */
const closed = (r: ClientOpsRecord, today = '2027-01-04'): ClientOpsRecord => withContractClose(r, { ...contractCloseDraft(r, { today } as never), signedAt: today, services: ['venture'] } as never, at(today))
const deal = (over: Record<string, unknown> = {}): ClientOpsRecord => base({ sales: { stage: 'closing', proposal: proposal() }, ...over })
{
  const r = closed(deal())
  check('계약 1 목표일 · 말한 날이 잡힌다', r.services.venture.dueDate === '2027-02-15' && r.services.venture.told === '2027-02-15' && r.services.venture.status === 'in_progress', r.services.venture)
  check('계약 2 창에 보이는 날 = 저장되는 날', JSON.stringify(contractPromises(deal(), { services: ['venture'], works: [], dueFrom: '', signedAt: '2027-01-04' } as never, '2027-01-04')) === JSON.stringify([{ name: '벤처인증', span: '6주', on: '2027-02-15', kept: false }]), contractPromises(deal(), { services: ['venture'], works: [], dueFrom: '', signedAt: '2027-01-04' } as never, '2027-01-04'))
  const mine = closed(deal({ services: { venture: { status: 'not_started', dueDate: '2027-01-29', nextStep: '', note: '' } } }))
  check('계약 3 먼저 적어 둔 목표일은 그대로 · 첫 안내가 말할 그 날이 말한 날', mine.services.venture.dueDate === '2027-01-29' && mine.services.venture.told === '2027-01-29', mine.services.venture)
  const pre = deal({ services: { venture: { status: 'not_started', dueDate: '2027-01-29', nextStep: '', note: '' } } })
  const pd = { ...contractCloseDraft(pre, { today: '2027-01-04' }), signedAt: '2027-01-04', services: ['venture'] as never }
  check('계약 3b 창도 적어 둔 목표일을 보인다', contractPromises(pre, pd, '2027-01-04').some((x) => x.on === '2027-01-29' && x.kept), contractPromises(pre, pd, '2027-01-04'))
  const typed = withContractClose(pre, { ...pd, spans: { 벤처인증: '두 달' } }, at('2027-01-04'))
  check('계약 3c 창에서 기간을 적으면 그 날로', typed.services.venture.dueDate === '2027-03-04' && typed.services.venture.told === '2027-03-04', typed.services.venture)
  const past = closed(deal({ services: { venture: { status: 'not_started', dueDate: '2026-12-01', nextStep: '', note: '' } } }))
  check('계약 3d 적어 둔 목표일이 이미 지났으면 새로 잡는다', past.services.venture.dueDate === '2027-02-15', past.services.venture)
  // 지난 계약에서 저절로 잡힌 날 — 시작 전으로 되돌린 뒤 다시 계약
  const ran = withNoticeSent(withService(closed(deal(), '2026-09-01'), 'venture', { dueDate: '2027-03-02' }), { mark: { type: 'notice', id: 'late:2027-03-02@venture' }, title: '', kind: 'late' }, '2026-10-10', at('2026-10-10')).record
  const backed = withService(ran, 'venture', { status: 'not_started' })
  const redo = withContractClose(backed, { ...contractCloseDraft(backed, { today: '2027-01-04' }), signedAt: '2027-01-04', services: ['venture'] as never, spans: { 벤처인증: '6주' } }, at('2027-01-04'))
  check('계약 3e 지난 계약의 날 · 알린 표시를 이어 쓰지 않는다', redo.services.venture.dueDate === '2027-02-15' && toldDate(redo, 'venture') === '2027-02-15', [redo.services.venture, redo.notices, toldDate(redo, 'venture')])
  const old = withContractClose(deal(), { ...contractCloseDraft(deal(), { today: '2027-01-04' } as never), signedAt: '2026-06-01', services: ['venture'] } as never, at('2027-01-04'))
  check('계약 4 이미 지난 날이면 넣지 않는다', !old.services.venture.dueDate && !old.services.venture.told, old.services.venture)
  const none = closed(deal({ sales: { stage: 'closing', proposal: proposal({ lines: [{ name: '벤처인증', scope: '', fee: 300 }] }) } }))
  check('계약 5 기간을 안 적었으면 예전 그대로', !none.services.venture.dueDate && none.services.venture.told === undefined, none.services.venture)
}

{
  // 이미 계약한 고객의 추가 계약 — 처음 계약한 날이 아니라 오늘부터
  const was = base({ status: 'active', contract: { signedAt: '2026-12-04' }, sales: { stage: 'contracted' } })
  const d = { ...contractCloseDraft(was, { today: '2027-01-04' }), signedAt: '2026-12-04', more: true, dueFrom: undefined, services: ['patent'] as never, spans: { [workNameKey(serviceCallName('patent'))]: '두 달' } }
  check('계약 10 추가 계약은 오늘부터 센다', contractPromises(was, d, '2027-01-04')[0]?.on === '2027-03-04' && withContractClose(was, d, at('2027-01-04')).services.patent.dueDate === '2027-03-04', contractPromises(was, d, '2027-01-04'))
  // 첫 안내를 보내기 전에 고친 목표일 — 첫 안내가 말한 날이 고객이 들은 날이다
  const fixed = withService(closed(deal()), 'venture', { dueDate: '2027-04-05' })
  const first = outboundNotices([fixed], '2027-01-05', '미래에이아이랩').find((n) => n.kind === 'start')!
  const after = withNoticeSent(fixed, first, '2027-01-05', at('2027-01-05'))
  check('늦음 0 첫 안내가 옮긴 날로 말했으면 늦어진다는 글을 또 보내지 않는다', /4월 5일/.test(first.text) && !outboundNotices([after.record], '2027-01-12', '미래에이아이랩').some((n) => n.kind === 'late') && toldDate(after.record, 'venture') === '2027-04-05', [first.text, after.record.notices])
  check('늦음 0b 되돌리면 표시도 사라진다', !Object.keys(after.undo(after.record).notices ?? {}).some((k) => k.startsWith('late:')), after.undo(after.record).notices)
  // 잘못 눌렀다 되돌린 날부터 세지 않는다
  const slip = { ...base({ status: 'active' }), services: { ...base().services, venture: { ...base().services.venture, status: 'not_started' as const, startedAt: at('2026-06-01') } }, activity: [{ id: 'a1', at: at('2026-06-01'), kind: 'service_status', message: '', serviceKey: 'venture' }] } as unknown as ClientOpsRecord
  check('시작 1 되돌려 둔 지 오래면 시작한 날도 새로', (withService(slip, 'venture', { status: 'in_progress' }).services.venture.startedAt ?? '') > at('2026-06-02'), withService(slip, 'venture', { status: 'in_progress' }).services.venture)
}

{
  // 제안서 한 장을 쓰지 않는 계정(대표)도 계약 창에서 적으면 된다
  const bare = base({ sales: { stage: 'closing', proposal: { at: '2027-01-04', packages: ['벤처'], feeManwon: 300, status: '제안 완료', monthly: null, note: '' } } })
  const d = { ...contractCloseDraft(bare, { today: '2027-01-04' }), signedAt: '2027-01-04', services: ['venture', 'patent'] as never, spans: { 벤처인증: '두 달', 특허: '접수 뒤 상의' } }
  const list = contractPromises(bare, d, '2027-01-04')
  const r = withContractClose(bare, d, at('2027-01-04'))
  check('계약 6 창에서 적은 기간 · 못 읽는 글은 날짜를 넣지 않는다', r.services.venture.dueDate === '2027-03-04' && r.services.venture.told === '2027-03-04' && !r.services.patent?.dueDate, [list, r.services.venture, r.services.patent])
  const over = withContractClose(deal(), { ...contractCloseDraft(deal(), { today: '2027-01-04' }), signedAt: '2027-01-04', services: ['venture'] as never, spans: { 벤처인증: '' } }, at('2027-01-04'))
  check('계약 7 창에서 지우면 제안서의 기간도 쓰지 않는다', !over.services.venture.dueDate, over.services.venture)
  const first = outboundNotices([r], '2027-01-04', '미래에이아이랩').find((n) => n.kind === 'start')
  check('계약 8 첫 안내에 마무리 예정일 · 조건 한 줄', !!first && /벤처인증.*3월 4일\(목\)쯤 마무리 예정/.test(first.text) && /제때 모였을 때/.test(first.text), first?.text)
  const plain = outboundNotices([withContractClose(bare, { ...d, spans: {} }, at('2027-01-04'))], '2027-01-04', '미래에이아이랩').find((n) => n.kind === 'start')
  check('계약 9 안 적었으면 첫 안내는 예전 그대로', !!plain && !/마무리 예정|제때 모였을/.test(plain.text), plain?.text)
}

/* ── 늦어질 때 ── */
{
  const r = closed(deal())
  const notes = (x: ClientOpsRecord, day: string) => outboundNotices([x], day, '미래에이아이랩').filter((n) => n.kind === 'late')
  const sent = { ...r, contract: { ...r.contract, start: undefined } } as ClientOpsRecord
  check('늦음 1 말한 날 그대로면 조용', notes(sent, '2027-02-01').length === 0)
  const moved = withService(sent, 'venture', { dueDate: '2027-03-02' })
  const n = notes(moved, '2027-02-10')[0]
  check('늦음 2 목표일을 늦추면 먼저 알리는 글', !!n && /2월 15일\(월\)쯤 마무리할 예정이었는데, 조금 더 걸려 3월 2일\(화\)쯤/.test(n.text), notes(moved, '2027-02-10'))
  check('늦음 3 사흘까지는 따로 알리지 않는다', notes(withService(sent, 'venture', { dueDate: '2027-02-18' }), '2027-02-10').length === 0)
  check('늦음 4 새 날짜도 지났으면 글이 아니라 날짜부터', notes(moved, '2027-03-05').length === 0)
  check('늦음 5 끝냈으면 없음', notes(withService(moved, 'venture', { status: 'done' }), '2027-02-10').length === 0)
  const told = withNoticeSent(moved, n, '2027-02-10', at('2027-02-10'))
  check('늦음 6 보냈으면 조용 · 말한 날이 새 날짜로', notes(told.record, '2027-02-11').length === 0 && toldDate(told.record, 'venture') === '2027-03-02' && lateWorks(told.record, '2027-02-11').length === 0, told.record.notices)
  const keptLong = withNoticeSent(told.record, { mark: { type: 'notice', id: 'greet:2027-ny' }, title: '', kind: 'greet' }, '2027-08-10', at('2027-08-10'))
  check('늦음 6b 몇 달 뒤 다른 안내를 보내도 알린 표시가 남는다', toldDate(keptLong.record, 'venture') === '2027-03-02', keptLong.record.notices)
  const two = withService(withService({ ...told.record, services: { ...told.record.services, patent: { ...told.record.services.patent, status: 'in_progress', startedAt: at('2027-01-04'), dueDate: '2027-03-30', told: '2027-03-01' } } } as ClientOpsRecord, 'venture', {}), 'patent', {})
  check('늦음 6c 늦는 일이 둘이면 사흘 뒤에', notes(two, '2027-02-10').length === 0 && notes(two, '2027-02-13').length === 1, notes(two, '2027-02-10'))
  check('늦음 7 저장했다 읽어도 남는다', toldDate(normalizeClientOps(JSON.parse(JSON.stringify(told.record))), 'venture') === '2027-03-02')
  check('늦음 8 또 늦어지면 다시', notes(withService(told.record, 'venture', { dueDate: '2027-03-20' }), '2027-03-01').length === 1)
  check('늦음 9 되돌리면 그 전으로', toldDate(told.undo(told.record), 'venture') === '2027-02-15')
  const late = buildDecisions(sent, '2027-02-17', [])
  const d = late.find((x) => x.kind === 'stale')
  check('늦음 10 말한 날이 지나면 일주일을 기다리지 않고 묻는다', !!d && /계약할 때 2\/15쯤으로 잡았어요/.test(JSON.stringify(d)), late.map((x) => x.id))
  check('늦음 11 말한 적 없는 업무는 예전처럼 일주일 뒤', !buildDecisions(withService(sent, 'venture', { told: '' }), '2027-02-17', []).some((x) => x.kind === 'stale'))
  const again = withService(withService(told.record, 'venture', { status: 'done' }), 'venture', { status: 'in_progress' }, true)
  check('늦음 12 끝낸 일을 새 계약으로 다시 맡으면 지난번에 말한 날은 쓰지 않는다', !again.services.venture.told && !again.services.venture.dueDate, again.services.venture)
  const rec = mergeClientEdits(sent, moved, { ...sent, notes: '다른 기기' } as never).merged
  check('늦음 13 다른 기기 고침과 합쳐도 말한 날이 남는다', rec.services?.venture?.told === '2027-02-15' && rec.services.venture.dueDate === '2027-03-02', rec.services?.venture)
}

/* ── 말로 ── */
{
  const YES: [string, 'days' | 'fee'][] = [['벤처인증 보통 얼마나 걸렸어', 'days'], ['벤처인증 얼마나 걸렸나요?', 'days'], ['벤처인증 며칠 걸렸는지 알려줘', 'days'], ['우리 벤처인증 며칠 걸려', 'days'], ['벤처인증은 평균 며칠이나 걸렸지?', 'days'], ['정책자금 끝내는 데 얼마나 걸렸어', 'days'], ['벤처인증 얼마에 계약했어', 'fee'], ['벤처인증 보통 얼마에 했지', 'fee']]
  const NO = ['벤처인증 얼마나 걸려', '벤처인증 며칠 걸려요?', '계약까지 보통 며칠 걸려', '서울까지 얼마나 걸렸어', '비행기 얼마에 했지', '벤처인증 끝났어', '감기 얼마나 걸렸어', '벤처인증 얼마야']
  const bad = [...YES.filter(([t, of]) => spanOfWorkAsk(t)?.of !== of).map(([t]) => t), ...NO.filter((t) => spanOfWorkAsk(t) !== null)]
  check('말 2 내 기록을 묻는 말만', bad.length === 0, bad)
  const plan = planCommand('벤처인증 보통 얼마나 걸렸어', { clients: [], today: '2027-01-05', nowMin: 600 } as never) as { kind: string; ask?: never } | null
  check('말 3 길잡이', plan?.kind === 'list', plan)
  const res = plan?.ask ? runListAsk(plan.ask, [did('a', '가나', '2026-08-01', '2026-09-12'), did('b', '다라', '2026-09-01', '2026-09-22')], '2027-01-05') : null
  check('말 4 답', !!res && /앞서 2곳은 21일 · 42일 걸렸어요/.test(res.title) && res.rows[0]?.value === '21일 · 2026년 9월 완료', res)
}

console.log(`\n기간 · 목표일: 통과 ${passed} / 실패 ${failed}`)
if (failed) process.exit(1)
