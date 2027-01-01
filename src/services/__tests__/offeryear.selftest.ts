/**
 * D-1113 제안서의 '앞으로 1년' — 무엇을 고를 수 있고 · 종이에 어떻게 나가고 · 계약하면 어디서 챙기는가.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { setCustomerAudience } from '../../config/customerAudience'
import { careWord } from '../careWord'
import { buildClientSchedule } from '../clientOpsSchedule'
import { careItemFor, careMessage, lastMetOn } from '../clientCare'
import { normalizeClientOps } from '../clientOpsService'
import { buildMeetCare } from '../meetCare'
import { buildMonthNews, NOW_YM } from '../monthNews'
import { buildOfferDoc, offerKakao, savedOffer, withOfferSheet, type OfferInput } from '../offerSheet'
import { offerYearDoc, promisedDays, yearWhen } from '../offerYear'
import { OFFER_YEAR_MAX, RHYTHMS, normalizeOfferYear } from '../offerYearShape'
import { offerYearBest, offerYearChoices } from '../offerYearPick'
import { contractCloseDraft, withContractClose } from '../salesContract'
import { renewNext } from '../renewOffer'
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
ok(promisedDays(saved).length === 0 && promise(saved).length === 0, '제안만 한 것은 약속이 아니다')
const draft = contractCloseDraft(saved, { today: T })
ok((draft.notes ?? []).some((n) => /'앞으로 1년' \d+개는 저장하면 일정에 들어가요/.test(n)) && !(contractCloseDraft(round(withOfferSheet(r0, input({ year, lines: [{ name: '정책자금 준비', scope: '', fee: 300 }] }), '2027-01-04T03:00:00.000Z')), { today: T }).notes ?? []).some((n) => /앞으로 1년/.test(n)), '계약 창 한 줄 — 매달 받는 일로 제안했을 때만', draft.notes)
const signed = round(withContractClose(saved, { ...draft, signedAt: T } as never, '2027-01-04T05:00:00.000Z'))
ok(signed.status === 'active' && signed.sales?.proposal?.status === '계약 완료', '계약 저장', [signed.status, signed.sales?.proposal?.status])
ok(promisedDays(signed).length === best.length, '계약한 제안의 약속', promisedDays(signed))
const events = promise(signed)
ok(events.length === best.filter((x) => /^\d/.test(x.on) && !x.key.startsWith('ev:')).length && events.some((e) => e.date === '2027-03-31' && e.title === '법인세 신고 전에 빠진 것 확인' && e.detail === '제안서에 챙겨 드리기로 한 일' && !e.done), '일정에 그 날', events)
ok(events.some((e) => e.date === '2027-11-01' && /^결산 전 점검/.test(e.title)) && promise(signed, '2027-04-02').find((e) => e.date === '2027-03-31')?.done === true, '달만 아는 것은 그 달 첫 평일 · 지나면 회색')
const news = buildMonthNews(signed, [], '2027-03-10', NOW_YM).lines.filter((l) => l.id.startsWith('promise:'))
ok(news.length === 3 && news.every((l) => l.on && l.group === 'next') && news.some((l) => l.text === '법인세 신고 전에 빠진 것 확인 (3/31)'), '월간 알림 앞으로 할 일', news)
ok(buildMeetCare(signed, [], '2027-03-10').next.some((x) => /법인세 신고 전에/.test(x)), '만나기 전 한 장에도')
// 추가 계약을 제안해도 앞 약속은 남는다
const more = round(withOfferSheet(signed, input({ lines: [{ name: '벤처인증', scope: '', fee: 300 }] }), '2027-02-04T03:00:00.000Z'))
ok(promisedDays(more).length === best.length && promise(more).length === events.length, '추가 제안서를 써도 남는다', promisedDays(more).length)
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
ok(care(quiet, '2027-03-20')?.meet === undefined && /^석 달마다 뵙기로 했어요 — 계약 1\/4 뒤 8\d일째 만난 기록 없음$/.test(care(quiet, '2027-03-29')?.text ?? ''), '계약하고 80일 — 뵐 때', [care(quiet, '2027-03-20')?.text, care(quiet, '2027-03-29')?.text])
const met = { ...quiet, activity: [{ id: 'a1', at: '2027-02-10T05:00:00.000Z', kind: 'appt', text: '약속 · 2/10 경과 확인 미팅 — 했어요', serviceKey: null }, ...quiet.activity] } as ClientOpsRecord
ok(lastMetOn(met) === '2027-02-10' && !care(met, '2027-03-29')?.meet && care(met, '2027-05-03')?.text.includes('마지막 만남 2/10 · 82일 전'), '만난 날부터 다시 센다', [lastMetOn(met), care(met, '2027-05-03')?.text])
ok(lastMetOn({ ...quiet, activity: [{ ...met.activity[0], text: '약속 · 2/10 통화 — 했어요' }] } as ClientOpsRecord) === '', '통화는 만남이 아니다')
ok(!care({ ...quiet, nextAction: '정기 미팅 · 오후 2시', nextActionDueDate: '2027-04-05' }, '2027-03-29')?.meet, '만날 약속이 잡혀 있으면 쉰다')
ok(!care({ ...signed, care: { lastContactAt: '2027-03-25' } }, '2027-03-29')?.meet, '[연락했어요] 뒤 2주는 쉰다')
ok(!care({ ...quiet, sales: { ...quiet.sales!, proposal: { ...quiet.sales!.proposal!, year: quiet.sales!.proposal!.year!.filter((y) => y.key !== 'rh:meet') } } }, '2027-03-29')?.meet, '약속하지 않았으면 예전 그대로')
ok(!care({ ...quiet, contract: { ...quiet.contract, endsAt: '2027-03-10' } }, '2027-04-15')?.meet, '계약 기간이 끝났으면 묻지 않는다')
ok(!care({ ...quiet, fees: [{ id: 'm1', kind: 'etc', label: '자문료 1월분', amount: 500_000, dueDate: '2027-01-25', receivedAt: '2027-01-25', monthly: 'm_1' }] } as never, '2027-03-29')?.meet, '매달 받기를 그만뒀으면 묻지 않는다')
const msg = careMessage(quiet, care(quiet, '2027-03-29')!, '2027-03-29', '한빛컨설팅 한빛')
ok(/석 달에 한 번 뵙고 달라진 것을 함께 확인하기로 한 때가 되어/.test(msg) && /편하신 때 30분 뵐 수 있을까요/.test(msg) && !/80일|조용/.test(msg), '문구', msg)
// 떠난 고객
ok(promise({ ...signed, sales: { ...signed.sales!, stage: 'lost' } }).length === 0 && promise({ ...signed, status: 'completed' }).length === 0, '떠난 · 끝난 고객은 없다')

console.log(`\noffer-year: ${pass} pass / ${fail} fail`)
if (fail) process.exit(1)
