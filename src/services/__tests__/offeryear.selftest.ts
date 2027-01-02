/**
 * D-1113 제안서의 '앞으로 1년' — 무엇을 고를 수 있고 · 종이에 어떻게 나가고 · 계약하면 어디서 챙기는가.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { setCustomerAudience } from '../../config/customerAudience'
import { careWord } from '../careWord'
import { buildClientSchedule } from '../clientOpsSchedule'
import { careItemFor, careMessage } from '../clientCare'
import { lastMetOn, metOf, metThem } from '../metDays'
import { journalTouch } from '../recontact'
import type { JournalEntry } from '../../types/bridge'
import { normalizeClientOps } from '../clientOpsService'
import { buildMeetCare } from '../meetCare'
import { buildMonthNews, NOW_YM } from '../monthNews'
import { buildOfferDoc, offerKakao, savedOffer, withOfferSheet, type OfferInput } from '../offerSheet'
import { mergeClientEdits } from '../clientMerge'
import { offerYearDoc, promiseDate, promisedDays, yearWhen } from '../offerYear'
import { OFFER_YEAR_MAX, RHYTHMS, normalizeOfferYear } from '../offerYearShape'
import { movedRows, offerYearBest, offerYearChoices } from '../offerYearPick'
import { monthlySeries, withMonthly, withoutMonthlyFrom } from '../monthlyFee'
import { contractCloseDraft, withContractClose, yearNote, type ContractCloseDraft } from '../salesContract'
import { renewNext } from '../renewOffer'
import { withSalesStage } from '../salesPipeline'
import { buildYearPlan } from '../yearPlan'

let pass = 0
let fail = 0
const ok = (cond: unknown, name: string, extra: unknown = '') => {
  if (cond) pass += 1
  else {
    fail += 1
    console.log(`FAIL ${name}${extra === '' ? '' : ` — ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`}`)
  }
}
setCustomerAudience(true)
const T = '2027-01-04'
const round = (r: ClientOpsRecord): ClientOpsRecord => normalizeClientOps(JSON.parse(JSON.stringify(r)))
const SETTLE = [{ id: 'f_결산월', group: 'company', label: '결산월', value: '12월' }]
const rec = (over: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({
    id: 'c1', companyName: '주식회사 세종정밀', representativeName: '정세종', contactPhone: '010-1111-2222', status: 'waiting', businessType: 'corporation', establishedAt: '2015-03-02',
    nextAction: '', nextActionDueDate: '', contract: {}, sales: { stage: 'm2' }, services: {}, documents: {}, fees: [], activity: [], customFields: SETTLE, createdAt: '2026-12-01T03:00:00.000Z', updatedAt: '2026-12-20T03:00:00.000Z', ...over,
  } as never)
const input = (over: Partial<OfferInput> = {}): OfferInput => ({ heard: [], terms: '', lines: [{ name: '경영 자문', scope: '', fee: 50, monthly: true }], ...over })
const SENDER = { line: '한빛컨설팅', phone: '', intro: '' }

const r0 = rec()
const many = offerYearChoices(r0, T, true)
const few = offerYearChoices(r0, T, false)
const keys = (xs: readonly { key: string }[]) => xs.map((x) => x.key)

/* 고르기 */
ok(many.length === few.length + RHYTHMS.length && !few.some((x) => x.key.startsWith('rh:')), '날짜 없는 약속은 매달 받는 일에만', [many.length, few.length])
ok(few.some((x) => x.text === '법인세 신고' && x.care === '법인세 신고 전에 빠진 것 확인' && x.on === '2027-03-31'), '신고는 우리가 해 드린다고 하지 않는다', few)
ok([...few].every((x, i) => i === 0 || `${few[i - 1].on}-00`.slice(0, 10) <= `${x.on}-00`.slice(0, 10)), '날짜 순', few.map((x) => x.on))
const best = offerYearBest(many)
const bare = (xs: readonly { unsure?: true }[]) => xs.map(({ unsure: _, ...r }) => r) as never
ok(best.length >= 5 && best.length <= 8 && !best.some((x) => /부가세|중간예납/.test(x.text)), '추천에 누구에게나 있는 부가세는 없다', best.map((x) => x.text))
ok(keys(best).includes('rh:news') && keys(best).includes('rh:meet') && !keys(offerYearBest(few)).some((k) => k.startsWith('rh:')), '매달이면 한 달 한 장 · 석 달마다 만나기도 추천')
const person = offerYearChoices(rec({ companyName: '봄날꽃집', businessNumber: '123-45-67890', customFields: [] }), T, false)
ok(person.some((x) => /종합소득세/.test(x.text)) && person.every((x) => !/법인세|총회/.test(x.text)), '개인사업자는 법인세 · 총회가 없다', person.map((x) => x.text))
const blind = offerYearChoices(rec({ customFields: [] }), T, false).find((x) => x.key === 'yd:filing')
ok(blind?.on === '2027-03' && blind.unsure === true && !/확인\)/.test(blind.text), '결산월을 모르면 날짜를 찍지 않고 달까지만', blind)
const own = rec({ customFields: [...SETTLE, { id: 'f_o', group: 'company', label: '임원 임기 만료', value: '대표이사 정세종 2024-03-15 취임 · 3년이면 2027-03-15 만료' }] })
const ownBest = offerYearBest(offerYearChoices(own, T, true))
ok(ownBest.some((x) => x.key.startsWith('ev:') && x.care === '임원 임기 만료 — 중임 등기 확인' && !/정세종/.test(x.text)), '그 회사만의 날이 추천에 · 이름은 없다', ownBest)
// 판정 · 공고 · 금액 · 이름은 없다
ok(many.every((x) => !/만\s*원|억|가능성|정세종|신청하세요/.test(`${x.text}${x.care ?? ''}`)), '판정 · 금액 · 이름 0', many.filter((x) => /만\s*원|억|가능성|정세종/.test(x.text)))

/* 챙겨 드릴 일 말투 */
for (const [a, b] of [
  ['정기주주총회 — 배당 · 임원 보수 · 정관 안건', '정기주주총회 준비 — 배당 · 임원 보수 · 정관 안건'],
  ['결산 전 점검 — 부채 · 이익 · 연구개발비', '결산 전 점검 — 부채 · 이익 · 연구개발비'],
  ['새 재무제표로 다시 진단', '새 재무제표로 다시 진단'],
  ['부가세 예정신고', '부가세 예정신고 전에 빠진 것 확인'],
] as const) ok(careWord(a) === b, `말투 — ${a}`, careWord(a))

/* 종이 · 글 */
const year = bare(best) as typeof best
const doc = buildOfferDoc(r0, input({ year }), T, SENDER)
ok(doc.year.title === '앞으로 1년, 이렇게 챙겨 드립니다' && doc.year.rows.length === best.length && doc.year.rows[0].when === '매달', '매달 받는 일 — 챙겨 드립니다', doc.year)
const once = buildOfferDoc(r0, input({ year, lines: [{ name: '정책자금 준비', scope: '', fee: 300 }] }), T, SENDER)
ok(once.year.title === '앞으로 1년, 미리 알아 두실 날' && once.year.rows.every((x) => !/매달|석 달/.test(x.when)) && once.year.rows.some((x) => x.text === '법인세 신고') && !/챙겨/.test(offerKakao(once)), '한 번 하는 일 — 약속이 아니라 미리 알아 두실 날', once.year)
ok(offerKakao(doc).includes('■ 앞으로 1년, 이렇게 챙겨 드립니다\n- 매달 한 일과 앞으로 할 일을 한 장으로 알려 드리기'), '카톡 글에도', offerKakao(doc))
ok(!offerKakao(buildOfferDoc(r0, input(), T, SENDER)).includes('앞으로 1년'), '고르지 않으면 칸이 없다')
ok(offerYearDoc(year, true, '2027-04-10').rows.every((x) => !/3월/.test(x.when)), '뒤에 다시 보면 지난 날은 빠진다', offerYearDoc(year, true, '2027-04-10').rows)
ok(yearWhen('2028-03-31', T) === '2028년 3월 31일' && yearWhen('2027-11', T) === '11월' && yearWhen('매달', T) === '매달', '때를 읽는 글')

/* 저장 */
const saved = round(withOfferSheet(r0, input({ year }), '2027-01-04T03:00:00.000Z'))
ok(JSON.stringify(savedOffer(saved)?.year) === JSON.stringify(year), '저장하고 다시 읽어도 그대로', savedOffer(saved)?.year)
ok(withOfferSheet(saved, input({ year }), '2027-01-05T03:00:00.000Z') === saved, '바뀐 것이 없으면 기록 그대로')
ok(savedOffer(round(withOfferSheet(saved, input(), '2027-01-05T03:00:00.000Z')))?.year === undefined, '모두 빼면 칸이 없다')
ok(normalizeOfferYear([null, 3, { key: 'a' }, { key: 'x', on: '어느날', text: '가' }, { key: 'y', on: '2027-03-31', text: ' ' }, { key: 'z', on: '2027-03', text: '총회' }, { key: 'z', on: '2027-03', text: '총회' }]).length === 1, '모양이 틀린 줄은 버린다')
ok(normalizeOfferYear(Array.from({ length: 20 }, (_, i) => ({ key: `k${i}`, on: '2027-03', text: `일 ${i}` }))).length === OFFER_YEAR_MAX, '한도')

/* 계약 전에는 아무 데도 · 계약하면 일정 · 월간 알림 · 만나기 전 한 장 */
const promise = (r: ClientOpsRecord, day = T) => buildClientSchedule(r, day).filter((e) => e.id.includes(':promise:'))
ok(promisedDays(saved, T).length === 0 && promise(saved).length === 0, '제안만 한 것은 약속이 아니다')
const draft = contractCloseDraft(saved, { today: T })
ok(/'앞으로 1년' \d+개는 저장하면 일정에 들어가요/.test(yearNote(draft)) && yearNote(contractCloseDraft(round(withOfferSheet(r0, input({ year, lines: [{ name: '정책자금 준비', scope: '', fee: 300 }] }), '2027-01-04T03:00:00.000Z')), { today: T })) === '', '계약 창 한 줄 — 매달 받는 일로 제안했을 때만', yearNote(draft))
/** 창에서 매달 받는 날을 고르고 저장(25일) — drop 이면 매달 줄을 뺀 채 */
const close = (r: ClientOpsRecord, day: string, over: Partial<ContractCloseDraft> = {}, drop = false): ClientOpsRecord => {
  const d = contractCloseDraft(r, { today: day })
  const lines = drop ? [{ label: '정책자금 준비', amount: 3_000_000 }] : d.lines.map((l) => (l.monthly ? { ...l, monthly: { ...l.monthly, day: 25 } } : l))
  return round(withContractClose(r, { ...d, lines, ...over } as ContractCloseDraft, `${day}T05:00:00.000Z`))
}
const signed = close(saved, T)
ok(signed.status === 'active' && signed.sales?.proposal?.status === '계약 완료', '계약 저장', [signed.status, signed.sales?.proposal?.status])
ok(promisedDays(signed, T).length === best.length, '계약한 제안의 약속', promisedDays(signed, T))
const events = promise(signed)
ok(events.length === best.filter((x) => /^\d/.test(x.on) && !x.key.startsWith('ev:')).length && events.some((e) => e.date === '2027-03-31' && e.title === '법인세 신고 전에 빠진 것 확인' && e.detail === '제안서에 챙겨 드리기로 한 일' && !e.done), '일정에 그 날', events)
ok(events.some((e) => e.date === '2027-11-01' && /^결산 전 점검/.test(e.title)) && promise(signed, '2027-04-02').find((e) => e.date === '2027-03-31')?.done === true, '달만 아는 것은 그 달 첫 평일 · 지나면 회색')
const news = buildMonthNews(signed, [], '2027-03-10', NOW_YM).lines.filter((l) => l.id.startsWith('promise:'))
ok(news.length === 3 && news.every((l) => l.on && l.group === 'next') && news.some((l) => l.text === '법인세 신고 전에 빠진 것 확인 (3/31)'), '월간 알림 앞으로 할 일', news)
ok(buildMeetCare(signed, [], '2027-03-10').next.some((x) => /법인세 신고 전에/.test(x)), '만나기 전 한 장에도')
// 추가 계약을 제안해도 앞 약속은 남는다
const more = round(withOfferSheet(signed, input({ lines: [{ name: '벤처인증', scope: '', fee: 300 }] }), '2027-02-04T03:00:00.000Z'))
ok(promisedDays(more, '2027-02-04').length === best.length && promise(more).length === events.length, '추가 제안서를 써도 남는다', promisedDays(more, '2027-02-04').length)
// 한 번 하는 일로 계약한 것은 약속이 아니다
const s1 = round(withOfferSheet(r0, input({ year, lines: [{ name: '정책자금 준비', scope: '', fee: 300 }] }), '2027-01-04T03:00:00.000Z'))
const c1 = round(withContractClose(s1, { ...contractCloseDraft(s1, { today: T }), signedAt: T } as never, '2027-01-04T05:00:00.000Z'))
ok(c1.sales?.proposal?.status === '계약 완료' && promise(c1).length === 0, "'미리 알아 두실 날' 은 일정에 안 들어간다")
// 1년 일정표 · 재계약 제안서에 같은 날이 두 번 나오지 않는다
const plan = buildYearPlan(signed, [], [], T)
ok(plan.months.flatMap((m) => m.items).filter((x) => /법인세 신고/.test(x.title)).length === 1, '1년 일정표에 두 번 0')
ok(renewNext({ ...signed, contract: { ...signed.contract, endsAt: '2027-02-01' } }, plan, T, '2028-02-01').filter((l) => /법인세 신고/.test(l.text)).length === 1, '재계약 제안서에 두 번 0')
/* 석 달마다 뵙기 */
const care = (r: ClientOpsRecord, day: string) => careItemFor(r, day)
const quiet = { ...signed, care: { lastContactAt: '2027-03-01' } }
ok(care(quiet, '2027-03-20')?.meet === undefined && /^석 달마다 뵙기로 했어요 — 약속한 1\/4 뒤 8\d일째 만난 기록 없음$/.test(care(quiet, '2027-03-29')?.text ?? ''), '계약하고 80일 — 뵐 때', [care(quiet, '2027-03-20')?.text, care(quiet, '2027-03-29')?.text])
const met = { ...quiet, activity: [{ id: 'a1', at: '2027-02-10T05:00:00.000Z', kind: 'appt', text: '약속 · 2/10 경과 확인 미팅 — 했어요', serviceKey: null }, ...quiet.activity] } as ClientOpsRecord
ok(lastMetOn(met, '2027-03-29') === '2027-02-10' && !care(met, '2027-03-29')?.meet && care(met, '2027-05-03')?.text.includes('마지막 만남 2/10 · 82일 전'), '만난 날부터 다시 센다', [lastMetOn(met, '2027-03-29'), care(met, '2027-05-03')?.text])
ok(lastMetOn({ ...quiet, activity: [{ ...met.activity[0], text: '약속 · 2/10 통화 — 했어요' }] } as ClientOpsRecord, '2027-03-29') === '', '통화는 만남이 아니다')
ok(!care({ ...quiet, nextAction: '정기 미팅 · 오후 2시', nextActionDueDate: '2027-04-05' }, '2027-03-29')?.meet, '만날 약속이 잡혀 있으면 쉰다')
ok(!care({ ...signed, care: { lastContactAt: '2027-03-25' } }, '2027-03-29')?.meet, '[연락했어요] 뒤 2주는 쉰다')
ok(!care({ ...quiet, sales: { ...quiet.sales!, proposal: { ...quiet.sales!.proposal!, year: quiet.sales!.proposal!.year!.filter((y) => y.key !== 'rh:meet') } } }, '2027-03-29')?.meet, '약속하지 않았으면 예전 그대로')
ok(!care({ ...quiet, contract: { ...quiet.contract, endsAt: '2027-03-10' } }, '2027-04-15')?.meet, '계약 기간이 끝났으면 묻지 않는다')
ok(!care({ ...quiet, fees: [{ id: 'm1', kind: 'etc', label: '자문료 1월분', amount: 500_000, dueDate: '2027-01-25', receivedAt: '2027-01-25', monthly: 'm_1' }] } as never, '2027-03-29')?.meet, '매달 받기를 그만뒀으면 묻지 않는다')
const msg = careMessage(quiet, care(quiet, '2027-03-29')!, '2027-03-29', '한빛컨설팅 한빛')
ok(/석 달에 한 번 뵙고 달라진 것을 함께 확인하기로 한 때가 되어/.test(msg) && /편하신 때 30분 뵐 수 있을까요/.test(msg) && !/80일|조용/.test(msg), '문구', msg)
// 떠난 고객
ok(promise({ ...signed, sales: { ...signed.sales!, stage: 'lost' } }).length === 0 && promise({ ...signed, status: 'completed' }).length === 0, '떠난 · 끝난 고객은 없다')

/* ── 독립 검토에서 나온 것 — 약속은 살아 있을 때만 ── */
const offer = (r: ClientOpsRecord, day: string, over: Partial<OfferInput> = {}) => round(withOfferSheet(r, input(over), `${day}T03:00:00.000Z`))
const ONE = [{ name: '벤처인증', scope: '', fee: 300 }]
{
  // ① 추가 계약에서 드린 약속은 그날부터 센다(처음 계약한 날이 아니다)
  const first = close(offer(r0, '2026-06-01', { lines: ONE }), '2026-06-01')
  ok(promisedDays(first, '2026-06-02').length === 0, '한 번 하는 일로 시작한 고객')
  const added = close(offer(first, '2027-01-04', { year }), '2027-01-04')
  ok(added.contract.signedAt === '2026-06-01' && promisedDays(added, T)[0]?.from === T, '추가 계약 — 약속한 날', [added.contract.signedAt, promisedDays(added, T)[0]])
  const on = (r: ClientOpsRecord, day: string) => careItemFor({ ...r, care: { lastContactAt: '2027-01-04' } }, day)?.text ?? ''
  ok(!/석 달마다/.test(on(added, '2027-01-20')) && /약속한 1\/4 뒤/.test(on(added, '2027-03-29')), '계약 다음 날부터 재촉하지 않는다', [on(added, '2027-01-20'), on(added, '2027-03-29')])
}
{
  // ② 되돌린 계약 · 끝난 계약의 약속은 새 계약에서 되살아나지 않는다
  // 업체 화면에서 되돌리는 것과 같은 길(영업은 클로징으로 · 되돌린 기록이 남는다)
  const moved = withSalesStage(signed, 'closing', '2027-01-20T03:00:00.000Z')
  const back = { ...moved, status: 'waiting' as const, sales: moved.sales! }
  ok(promisedDays(back, '2027-02-01').length === 0, '되돌리면 없다')
  const again = close(offer(back, '2027-02-01', { lines: ONE }), '2027-02-01')
  ok(again.status === 'active' && promisedDays(again, '2027-02-01').length === 0, '되돌린 뒤 한 번 하는 일로 새 계약', promisedDays(again, '2027-02-01'))
  const same = close({ ...back, sales: { ...back.sales, proposal: { ...back.sales.proposal!, status: '계약 예정' } } }, '2027-02-01')
  ok(promisedDays(same, '2027-02-01')[0]?.from === '2027-02-01', '같은 제안으로 다시 계약하면 그날부터', promisedDays(same, '2027-02-01')[0])
  const done = close(offer({ ...signed, status: 'completed' }, '2027-02-01', { lines: ONE }), '2027-02-01')
  ok(done.status === 'active' && promisedDays(done, '2027-02-01').length === 0, '끝난 고객의 새 계약', promisedDays(done, '2027-02-01'))
}
{
  // ③ 떠난 · 끝난 · 보관한 고객 — 글에도 안부 줄에도 없다
  const gone = [{ ...signed, sales: { ...signed.sales!, stage: 'lost' as const } }, { ...signed, status: 'completed' as const }, { ...signed, archivedAt: '2027-02-01' }, { ...signed, status: 'waiting' as const }]
  ok(gone.every((r) => !buildMonthNews(r, [], '2027-03-10', NOW_YM).lines.some((l) => l.id.startsWith('promise:')) && !/석 달마다/.test(careItemFor({ ...r, care: { lastContactAt: '2027-03-01' } }, '2027-03-29')?.text ?? '')), '떠난 고객 글에 약속 0')
}
{
  // ④ 계약이 끝난 뒤 · 그만 받은 뒤
  const ended = { ...signed, contract: { ...signed.contract, endsAt: '2027-03-25' } }
  ok(!promisedDays(ended, '2027-03-10').some((r) => r.on > '2027-03-25' && /^\d/.test(r.on)) && promisedDays(ended, '2027-03-10').some((r) => r.key === 'rh:news') && promisedDays(ended, '2027-03-26').length === 0, '계약이 끝나는 날 뒤의 것', promisedDays(ended, '2027-03-10'))
  const id = signed.fees.find((f) => f.monthly)!.monthly!
  const stop = withoutMonthlyFrom(signed, id, '2027-03', '2027-02-10T00:00:00.000Z')
  ok(promisedDays(stop, '2027-02-10').length > 0 && promisedDays(stop, '2027-02-10').every((r) => !/^\d/.test(r.on) || r.on < '2027-03') && promisedDays(stop, '2027-03-01').length === 0, '3월부터 그만 받기로 했으면 2월까지', promisedDays(stop, '2027-02-10'))
}
{
  // ⑩ 창에서 매달 줄을 빼고 계약했으면 약속이 아니다
  const only = close(saved, T, {}, true)
  ok(only.status === 'active' && promisedDays(only, T).length === 0 && promise(only).length === 0, '매달 줄을 뺀 계약', promisedDays(only, T))
}
{
  // ⑤ 이미 중임한 임원 임기 · 접수한 신청 건을 앞으로 할 일로 적지 않는다
  const OFFICER = { id: 'f_o', group: 'company', label: '임원 임기 만료', value: '대표이사 정세종 2024-03-15 취임 · 3년이면 2027-03-15 만료' }
  const base = rec({ customFields: [...SETTLE, OFFICER] })
  const rows = bare(offerYearBest(offerYearChoices(base, T, true))) as typeof best
  const c = close(offer(base, T, { year: rows }), T)
  const line = (r: ClientOpsRecord) => buildMonthNews(r, [], '2027-02-20', NOW_YM).lines.filter((l) => l.id.includes(':officer:')).map((l) => l.text)
  ok(line(c).length === 1 && /임원 임기 만료 — 중임 등기 확인 \(3\/15\)/.test(line(c)[0]), '임기 전에는 있다', line(c))
  ok(line({ ...c, customFields: [...SETTLE, { ...OFFICER, value: '대표이사 정세종 2027-02-10 중임 · 3년이면 2030-02-10 만료' }] } as never).length === 0, '중임했으면 없다')
}
{
  // ⑥ 달마다 떼는 증명서 · 직원 서류는 추천하지 않는다 · 직원 이름이 든 칸은 고를 수도 없다
  const day = (on: string, name = 'a.pdf') => ({ received: true, uploadedAt: '2027-01-02T00:00:00.000Z', issuedAt: '', validUntil: on, fileName: name })
  const docs = rec({
    customFields: [...SETTLE, { id: 'f_o', group: 'company', label: '임원 임기 만료', value: '대표이사 정세종 2024-03-15 취임 · 3년이면 2027-03-15 만료' }],
    customDocuments: ['국세 납세증명서', '김철수 재직증명서', '건강보험 자격득실확인서', '공장등록증명서', 'ISO 9001 인증서', '벤처기업확인서'].map((label, i) => ({ id: `d${i}`, key: `custom_d${i}`, label })),
    documents: { custom_d0: day('2027-02-01'), custom_d1: day('2027-02-02'), custom_d2: day('2027-02-03'), custom_d3: day('2027-02-04'), custom_d4: day('2027-06-04'), custom_d5: day('2027-09-30') },
  })
  const all = offerYearChoices(docs, T, true)
  const pick = offerYearBest(all)
  ok(!all.some((x) => /김철수|득실/.test(x.text)), '직원 이름 · 개인 서류는 고르는 칸에도 없다', all.map((x) => x.text))
  ok(pick.some((x) => /임원 임기/.test(x.text)) && !pick.some((x) => /납세증명|공장등록/.test(x.text)), '추천에는 진짜 챙길 일만', pick.map((x) => x.text))
  // ⑫ 계약 전이어도 인증 갱신이 보이고 · 벤처는 만료일이 아니라 다시 신청할 마지막 날
  const v = all.filter((x) => /벤처/.test(x.text))
  ok(v.length === 1 && /다시 신청할 마지막 날/.test(v[0].text) && v[0].on < '2027-09-30', '벤처 — 마지막 신청일', all.filter((x) => /벤처|ISO/.test(x.text)))
}
{
  // ⑦ 저장한 뒤 날짜가 바뀐 줄
  const blindRows = bare(offerYearChoices(rec({ customFields: [] }), T, true)) as typeof best
  const old = [{ key: 'yd:filing', on: '2027-03-31', text: '법인세 신고' }]
  const now = offerYearChoices(rec({ customFields: [{ ...SETTLE[0], value: '6월' }] }), T, true)
  const m = movedRows(old, now)
  ok(m.length === 1 && m[0].was.on === '2027-03-31' && /^2027-(?:09-30|10)/.test(m[0].now.on) && movedRows(blindRows, offerYearChoices(rec({ customFields: [] }), T, true)).length === 0, '결산월이 6월로 바뀌면 알린다', [m, now.filter((x) => x.key === 'yd:filing')])
}
{
  // ⑧⑨ 누구를 만났나 · 업무 일기로 만난 것도
  let n = 0
  const e = (entryDate: string, entryType: string, content: string, over: Partial<JournalEntry> = {}): JournalEntry => ({ id: `e${(n += 1)}`, clientId: 'c1', entryDate, entryType, content, dueDate: '', completed: false, completedAt: '', serviceKey: '', pinned: false, createdAt: `${entryDate}T03:00:00.000Z`, updatedAt: '', ...over }) as unknown as JournalEntry
  for (const t of ['세무사 미팅', '신보 방문', '내부 회의', '직원 회의', '은행 방문 상담', '주무관 면담', '팀 회의', '노무법인 미팅', '법률사무소 상담', '특허법인 방문']) ok(!metThem(t), `이 고객이 아니다 — ${t}`)
  for (const t of ['대표님 미팅', '정기 방문', '경과 확인 미팅', '2분기 점검 미팅', '대표님 방문 — 은행 이야기', '보험 상담', '설비 상담 미팅', '직원 교육 방문']) ok(metThem(t), `이 고객을 만난 것 — ${t}`)
  const when = (list: JournalEntry[], day = '2027-03-29') => careItemFor(quiet, day, journalTouch(list, day).get('c1'))
  ok(/석 달마다/.test(when([e('2027-02-20', 'note', '세무사 미팅 진행함')])?.text ?? ''), '세무사를 만난 것은 세지 않는다')
  ok(!when([e('2027-02-20', 'note', '대표님 미팅 진행함 — 대출 이야기')])?.meet, '업무 일기에 적은 만남')
  ok(!when([e('2027-02-01', 'follow_up', '정기 방문', { completed: true, completedAt: '2027-02-20T03:00:00.000Z', dueDate: '2027-02-20' })])?.meet, "끝낸 '정기 방문' 할 일")
  ok(metOf(e('2027-02-01', 'follow_up', '정기 방문')) === null && metOf(e('2027-02-01', 'call', '대표님 상담 통화')) === null && metOf(e('2027-02-01', 'note', '미팅 자료 준비')) === null, '안 끝낸 것 · 통화 · 준비는 아니다')
  ok(!careItemFor(quiet, '2027-03-29', null)?.meet, "업무 일기를 못 읽었으면 '만난 기록 없음' 이라고 하지 않는다")
  ok(buildMeetCare(quiet, [e('2027-02-01', 'follow_up', '정기 방문', { completed: true, completedAt: '2027-02-20T03:00:00.000Z' })], '2027-03-29').metOn === '2027-02-20' && buildMeetCare(quiet, [e('2027-02-20', 'note', '세무사 미팅 — 했어요', { serviceKey: 'appt:done' })], '2027-03-29').metOn === '', '만나기 전 한 장도 같은 날')
}
{
  // ⑬ 달만 아는 일은 그 달이 끝날 때까지 할 일이다
  const at = (day: string) => promise(signed, day).find((x) => /^결산 전 점검/.test(x.title))
  ok(at('2027-11-10')?.date === '2027-11-30' && !at('2027-11-10')?.done && at('2027-12-02')?.done === true, '11월 중순에도 끝난 것으로 보이지 않는다', [at('2027-11-10'), at('2027-12-02')])
}

{
  // 독립 검토(1/2) ⑧⑨⑩⑪ — 약속은 그 일로 받는 매달 돈을 따라간다
  const MON = (d: Record<string, unknown>) => ({ ...d, lines: (d.lines as { monthly?: { day: number } }[]).map((l) => (l.monthly ? { ...l, monthly: { ...l.monthly, day: 10 } } : l)) })
  const sheet = (r: ClientOpsRecord, day: string, mod: (d: Record<string, unknown>) => Record<string, unknown> = (d) => d) => round(withContractClose(r, mod({ ...contractCloseDraft(r, { today: day }) }) as never, `${day}T05:00:00.000Z`))
  const sent = offer(r0, '2027-01-04', { year })
  const a = sheet(sent, '2027-01-05', MON)
  const n = promisedDays(a, '2027-01-06').length
  ok(n === year.length, '계약 창을 그대로 저장 — 약속 그대로', [n, year.length])
  const undo = (r: ClientOpsRecord, day: string) => { const m = withSalesStage(r, 'closing', `${day}T01:00:00.000Z`); return round({ ...m, status: 'waiting' as const }) }
  const back = undo(a, '2027-02-01')
  const again = sheet(back, '2027-02-03')
  ok(again.status === 'active' && promisedDays(again, '2027-02-04').length === promisedDays(a, '2027-02-04').length && promisedDays(again, '2027-02-04')[0]?.from === '2027-02-03', '되돌렸다 같은 제안으로 다시 저장 — 매달 돈이 이어지면 약속도', promisedDays(again, '2027-02-04').length)
  // 되돌리고 돈까지 뺀 뒤 단계만 옮기고 다른 일의 매달 돈을 넣음 → 옛 약속은 되살아나지 않는다
  const bare0 = round({ ...back, fees: [] })
  const stage = round(withSalesStage(bare0, 'contracted', '2027-05-01T01:00:00.000Z'))
  const book = { id: 'm_x', name: '기장료', amount: 100_000, day: 25, first: '2027-05', count: 12 }
  ok(promisedDays(round(withMonthly(stage, book)), '2027-05-02').length === 0, '다른 일의 매달 돈으로 옛 약속이 되살아나지 않는다')
  // 자문은 그만 받고 기장료만 남음
  const both = round(withMonthly(a, { ...book, first: '2027-02' }))
  const adv = monthlySeries(both, '2027-04-01').find((s) => s.name !== '기장료')!.id
  const stop = round(withoutMonthlyFrom(both, adv, '2027-05'))
  ok(promisedDays(stop, '2027-04-20').length > 0 && promisedDays(stop, '2027-05-02').length === 0, '그만둔 일의 약속은 그 일과 함께 끝난다', promisedDays(stop, '2027-05-02'))
  const re = round(withMonthly(stop, { id: 'm_n', name: '경영 자문', amount: 400_000, day: 10, first: '2027-05', count: 9 }))
  ok(promisedDays(re, '2027-05-02').length > 0, '같은 일을 금액만 바꿔 새로 받으면 이어진다')
  // 이름을 고쳐 계약해도 그 묶음을 따라간다
  const named = sheet(sent, '2027-01-05', (d) => ({ ...MON(d), lines: (MON(d).lines as { label: string }[]).map((l) => ({ ...l, label: '월 고문료' })) }))
  ok(promisedDays(named, '2027-01-06').length === year.length, '창에서 이름을 고쳐도', monthlySeries(named, '2027-01-06').map((s) => s.name))
  // 창을 거치지 않은 계약 — 단계만 옮기고 나중에 매달 돈을 넣음 · 수금 계획으로 계약
  const only = round(withSalesStage(sent, 'contracted', '2027-01-05T01:00:00.000Z'))
  ok(promisedDays(only, '2027-01-06').length === 0, '아직 매달 받는 돈이 없으면 약속으로 세지 않는다')
  const later = round(withMonthly(only, { id: 'm_l', name: '자문료', amount: 500_000, day: 10, first: '2027-01', count: 12 }))
  ok(promisedDays(later, '2027-01-06').length === year.length && promisedDays(later, '2027-01-06')[0].from === '2027-01-05', '단계만 옮긴 뒤 매달 돈을 넣으면 약속도', promisedDays(later, '2027-01-06').length)
  ok(promisedDays(round({ ...later, sales: { ...later.sales!, proposal: { ...later.sales!.proposal!, at: '2027-03-02' } } }), '2027-03-03').length === 0, '계약한 뒤 새로 쓴 제안은 아직 약속이 아니다')
  // 창 안내는 매달 줄을 따라 바뀐다
  const d = contractCloseDraft(sent, { today: '2027-01-05' })
  ok(/일정에 들어가요/.test(yearNote(d)) && /일정에 넣지 않아요/.test(yearNote({ ...d, lines: d.lines.filter((l) => !l.monthly) })) && yearNote({ lines: [] }) === '', '창 안내', yearNote(d))
  // ⑫ 두 기기 — 한쪽은 계약, 한쪽은 옛 판에서 제안을 새로 적음
  const other = round(withOfferSheet(sent, input({ lines: ONE }), '2027-01-05T06:00:00.000Z'))
  const m1 = mergeClientEdits(sent, other, a)
  const p1 = round(m1.merged).sales!.proposal!
  ok(m1.conflicts.some((c) => c.path === 'sales.proposal') && p1.status === '계약 완료' && p1.lines?.[0].name === '경영 자문', '계약하지 않은 일이 계약 완료로 섞이지 않는다 — 어느 쪽인지 묻는다', [p1.status, p1.lines])
}
{
  // ⑤ 계약한 뒤 결산월을 알았다 — 그 회사의 달로
  const blind = rec({ customFields: [] })
  const rows = (bare(offerYearChoices(blind, '2027-01-04', true)) as typeof best).filter((r) => !r.key.startsWith('yd:vat'))
  const c = close(offer(blind, '2027-01-04', { year: rows }), '2027-01-05')
  const c6 = round({ ...c, customFields: [{ ...SETTLE[0], value: '6월' }] } as never)
  const at = (r: ClientOpsRecord, re: RegExp) => promisedDays(r, '2027-01-06').find((x) => re.test(x.text))?.on ?? ''
  ok(at(c, /주주총회/) === '2027-03' && at(c6, /주주총회/) === '2027-09' && at(c6, /법인세 신고/).startsWith('2027-09') && at(c6, /중간예납/) === '2027-03-02' && at(c6, /새 재무제표/) === '2027-10' && at(c6, /결산 전 점검/) === '2027-05', '6월 결산 — 총회 9월 · 신고 9월 · 새 재무제표 10월 · 결산 전 점검 5월', promisedDays(c6, '2027-01-06').map((x) => `${x.on} ${x.text}`))
  const c12 = round({ ...c, customFields: [{ ...SETTLE[0], value: '12월' }] } as never)
  ok(promisedDays(c12, '2027-01-06').map((x) => x.on).join() === promisedDays(c, '2027-01-06').map((x) => x.on).join(), '12월 결산이면 그대로')
  ok(promisedDays(c12, '2027-06-01').map((x) => x.on).join() === promisedDays(c, '2027-06-01').map((x) => x.on).join(), '지난 날이 내년 것으로 바뀌지 않는다', promisedDays(c12, '2027-06-01').map((x) => x.on))
  const news = (r: ClientOpsRecord, day: string) => buildMonthNews(r, [], day, day.slice(0, 7)).lines.filter((l) => l.id.startsWith('promise:')).map((l) => l.text).join(' / ')
  ok(/주주총회/.test(news(c, '2027-02-26')) && !/주주총회/.test(news(c6, '2027-02-26')) && /주주총회.*9월/.test(news(c6, '2027-08-27')), '월간 알림도 그 달에', [news(c6, '2027-02-26'), news(c6, '2027-08-27')])
  // 보내기 전이면 '날짜가 바뀌었어요' 로 모두 알린다
  const moved = movedRows(rows, offerYearChoices(rec({ customFields: [{ ...SETTLE[0], value: '6월' }] }), '2027-01-05', true)).map((m) => `${m.was.on}→${m.now.on} ${m.was.text}`)
  ok(['주주총회', '법인세 신고', '새 재무제표', '결산 전 점검'].every((w) => moved.some((x) => x.includes(w))), '바뀐 줄을 빠짐없이', moved)
  ok(movedRows(rows, offerYearChoices(blind, '2027-05-02', true)).length === 0, '해가 바뀐 같은 달은 바뀐 것이 아니다', movedRows(rows, offerYearChoices(blind, '2027-05-02', true)))
}
{
  // ⑬ 달만 아는 신고는 그 달의 신고 마지막 날까지
  for (const [on, day, key, want] of [['2027-04', '2027-04-10', 'yd:vat2:2027', '2027-04-26'], ['2027-07', '2027-07-05', 'yd:vat3:2027', '2027-07-26'], ['2027-01', '2027-01-06', 'yd:vat1:2027', '2027-01-25'], ['2027-03', '2027-03-10', 'yd:filing', '2027-03-31'], ['2027-03', '2027-03-10', 'yd:meet:2027', '2027-03-31']] as const)
    ok(promiseDate(on, day, key) === want, `${key} ${day}`, promiseDate(on, day, key))
}
{
  // ⑭ 누구를 만났나
  let n = 0
  const memo = (content: string) => ({ id: `q${(n += 1)}`, clientId: 'c1', entryDate: '2027-04-01', entryType: 'memo', content, dueDate: '', completed: false, completedAt: '', serviceKey: '', pinned: false, createdAt: '2027-04-01T03:00:00.000Z', updatedAt: '' }) as unknown as JournalEntry
  const saw = (t: string) => { const m = metOf(memo(t)); return !!m && metThem(m.name) }
  for (const t of ['대표님 만나서 가지급금 이야기', '대표님 만나고 옴', '대표님 모시고 신보 방문', '대표님과 은행 미팅', '대표님과 점심 식사', '오늘 공장 방문해서 대표님 뵘', '대표님 미팅 — 은행 이야기', '대표님 만나서 다음 주 미팅하기로 함', '세무사님 모시고 대표님 미팅', '2차 미팅 진행함', '대표님과 식사하며 상담']) ok(saw(t), `만남 — ${t}`)
  for (const t of ['다음 주 미팅하기로 함', '1/12 방문하기로 했어요', '상담 전화 드림', '상담 전화', '방문했는데 안 계심', '미팅 취소됨', '미팅 날짜 잡음', '신보 방문', '세무사 미팅 진행함', '거래처 대표님과 미팅', '대표님 만나서 드릴 자료 준비', '미팅 자료 보냄', '방문 예정', '대표님과 통화']) ok(!saw(t), `만남이 아니다 — ${t}`)
}

console.log(`\noffer-year: ${pass} pass / ${fail} fail`)
if (fail) process.exit(1)
