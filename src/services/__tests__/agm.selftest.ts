/**
 * D-1109 정기 주주총회 준비 — 임기 세기 · 누구에게 언제 · 글에 무엇이 들어가고 무엇은 안 들어가는가.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { agmInner, agmItems, agmPlanOf, agmRows, agmSeason, agmTalk, nextAgm, officerLetter } from '../agm'
import { buildClientSchedule } from '../clientOpsSchedule'
import { meetingScript } from '../consultTalk'
import { greetRows, greetSeasonNext, seasonsNow } from '../greeting'
import { normalizeNotices, outboundNotices, withNoticeSent } from '../outbound'
import { officerEndsWith } from '../registryTax'
import { buildYearPlan } from '../yearPlan'
import { planCommand } from '../command/router'
import { newsResult } from '../command/newsRun'

let pass = 0
let fail = 0
const ok = (cond: unknown, name: string, extra = '') => {
  if (cond) pass += 1
  else {
    fail += 1
    console.log(`FAIL ${name}${extra ? ` — ${extra}` : ''}`)
  }
}
const FEB = '2027-02-10'
const signed = { sales: { stage: 'contracted' }, contract: { status: 'signed', signedAt: '2026-06-01' } }
const field = (label: string, value: string, group = 'company') => ({ id: `f_${label}`, group, label, value })
const corp = (over: Record<string, unknown> = {}, fields: ReturnType<typeof field>[] = []): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '주식회사 한솔테크', representativeName: '김한솔', contactPhone: '010-1111-2222', status: 'active', businessType: 'corporation', corporateRegistrationNumber: '110111-1234567', industry: '제조업 / 금속가공', createdAt: '2026-05-01T00:00:00.000Z', updatedAt: '2026-05-01T00:00:00.000Z', ...signed, customFields: fields, ...over } as never)
const OFF = (v: string) => field('임원 임기', v, 'people')

/* ── 감사 임기(상법 제410조) ── */
const audit = (start: string, settle = 12) => officerEndsWith({ role: '감사', start, ends: `${Number(start.slice(0, 4)) + 3}${start.slice(4)}` }, null, settle)
ok(audit('2024-05-10') === '2027-03-31', '2024.5.10 취임 → 2026년 결산의 정기총회(2027.3.31)', audit('2024-05-10'))
ok(audit('2024-03-25') === '2027-03-31', '2024.3.25 취임 → 2027.3.25 전 마지막 결산은 2026.12.31', audit('2024-03-25'))
ok(audit('2024-05-10', 3) === '2027-06-30', '3월 결산이면 6월', audit('2024-05-10', 3))
ok(officerEndsWith({ role: '감사', start: '2024-05-10', ends: '2028-01-15' }, null) === '2028-01-15', '사람이 고쳐 적은 날은 그대로')
ok(officerEndsWith({ role: '사내이사', start: '2024-05-10', ends: '2027-05-10' }, 2) === '2026-05-10' && officerEndsWith({ role: '사내이사', start: '2024-05-10', ends: '2027-05-10' }, null) === '2027-05-10', '이사는 정관 임기 · 모르면 3년')
{
  // 예전에 '3년이면 2027-05-10' 으로 저장해 둔 감사도 3월로 알려 준다
  const r = corp({}, [OFF('감사 이감사 2024-05-10 취임 · 3년이면 2027-05-10 만료')])
  const ev = buildClientSchedule(r, '2027-03-20').find((e) => e.id.includes(':officer:'))
  ok(ev?.date === '2027-03-31' && /정기총회가 끝날 때까지/.test(ev.detail), '예전에 적어 둔 감사도 일정은 총회 때로', JSON.stringify(ev))
}

/* ── 언제 · 누구에게 ── */
ok(nextAgm(corp(), FEB)?.by === '2027-03-31' && nextAgm(corp(), FEB)?.guess === true, '결산월을 모르면 12월 결산으로 보고 그렇게 말한다')
ok(nextAgm(corp({}, [field('결산월', '3월')]), FEB)?.by === '2027-06-30' && nextAgm(corp({}, [field('결산월', '3월')]), FEB)?.guess === false, '3월 결산이면 6월')
ok(nextAgm(corp(), '2027-04-01')?.by === '2028-03-31', '지난 총회는 다음 해로')
ok(!nextAgm(corp({ businessType: 'individual', corporateRegistrationNumber: '', companyName: '한솔식당' }), FEB), '개인사업자 없음')
ok(!nextAgm(corp({ companyName: '유한회사 한솔' }), FEB), '주식회사가 아니면 없음')
ok(nextAgm(corp({ establishedAt: '2027-01-05' }), FEB)?.by === '2028-03-31', '올해 세운 회사는 첫 결산 뒤')
ok(agmRows([corp()], agmSeason(FEB), FEB).length === 1 && agmRows([corp()], agmSeason('2027-01-10'), '2027-01-10').length === 0 && agmRows([corp()], agmSeason('2027-03-20'), '2027-03-20').length === 0, '총회 두 달 전 ~ 2주 전까지만')
ok(agmRows([corp({ sales: { stage: 'proposal' }, contract: {}, status: 'waiting' })], agmSeason(FEB), FEB).length === 0, '이야기한 적 없는 계약 전 업체 없음')
ok(agmRows([corp()], { ...agmSeason('2027-11-10', true), only: 'c1' }, '2027-11-10').length === 1, '한 곳을 짚으면 철이 아니어도 미리 볼 수 있다')
ok(seasonsNow(FEB).some((s) => s.kind === 'agm') && greetSeasonNext(FEB, 'agm').kind === 'agm', '오늘 화면 차례에 들어간다')
ok(greetRows([corp()], agmSeason(FEB), FEB).length === 1, '보내는 창이 같은 줄을 그린다')

/* ── 글 ── */
const full = corp(
  { taxProfile: { retireMult: '' } },
  [OFF('대표이사 김한솔 2024-03-10 중임 · 3년이면 2027-03-10 만료 / 감사 이감사 2024-05-10 취임 · 정기총회까지 2027-03-31 만료 / 사내이사 박이사 2026-04-01 취임 · 3년이면 2029-04-01 만료'), field('자본금', '1억원'), field('결산월', '12월')],
)
const text = agmRows([full], agmSeason(FEB), FEB, '이상호')[0]?.text ?? ''
ok(/3월은 정기 주주총회를 여는 달입니다\(12월 결산\)/.test(text) && /2026년 재무제표 승인/.test(text), '어느 해 총회인지', text)
ok(/대표이사 김한솔님 임기가 2027년 3월 10일에 끝납니다/.test(text) && /감사 이감사님 임기가 이번 총회로 끝납니다/.test(text) && !/박이사/.test(text), '이번에 끝나는 임원만 이름으로', text)
ok(/2주 안에 등기/.test(text) && /10일 전까지/.test(text) && !/2주\(자본금/.test(text), '등기 기한 · 자본금 10억 미만이면 10일 전', text)
ok(/2주\(자본금 10억 원 미만이면 10일\)/.test(agmRows([corp()], agmSeason(FEB), FEB)[0].text) && /2주 전까지/.test(agmRows([corp({}, [field('자본금', '20억원')])], agmSeason(FEB), FEB)[0].text), '자본금을 모르면 둘 다 · 10억 이상이면 2주')
ok(!/저희가|해 드리|대행|과태료|벌금|잉여금|절세|가능성/.test(text), '등기 · 의사록을 해 드린다는 말 · 겁주기 · 내부 숫자 0', text)
ok(!/\d+(?:,\d{3})+원|\d+억 \d/.test(text), '금액을 말하지 않는다')
ok(/임원 퇴직금/.test(text), '퇴직금 기준을 본 적이 없으면 한 줄')
ok(!agmItems(agmPlanOf(corp({ taxProfile: { retireMult: '3' } }), FEB)!).some((t) => /^임원 퇴직금/.test(t)), '퇴직금 배수가 적혀 있으면 없다')
ok(/등기부등본에서 마지막 취임/.test(agmRows([corp()], agmSeason(FEB), FEB)[0].text), '임원 임기를 모르면 등기부등본을 보시라고')
// 쌓아 둔 이익
const loss = corp({}, [field('결산 2026년', '매출액 10억원 · 미처분이익잉여금 -2억원')])
const gain = corp({}, [field('결산 2026년', '매출액 10억원 · 미처분이익잉여금 5억원')])
ok(!/배당 —/.test(agmRows([loss], agmSeason(FEB), FEB)[0].text) && /배당 —/.test(agmRows([gain], agmSeason(FEB), FEB)[0].text), '쌓아 둔 이익이 없으면 배당 이야기를 꺼내지 않는다')
ok(agmInner(agmPlanOf(gain, FEB)!).some((t) => t.includes('2026년 미처분이익잉여금')) && !/잉여금/.test(agmRows([gain], agmSeason(FEB), FEB)[0].text), '잉여금 숫자는 나만 보기에만', JSON.stringify(agmInner(agmPlanOf(gain, FEB)!)))

/* ── 보낸 표시 ── */
const mark = agmRows([full], agmSeason(FEB), FEB)[0].mark!
ok(mark === 'greet:2026-agm' && normalizeNotices({ [mark]: FEB }).notices?.[mark] === FEB, '보낸 표시는 결산한 해로 · 저장을 견딘다', mark)
ok(agmRows([corp({ notices: { [mark]: FEB } })], agmSeason('2027-02-20'), '2027-02-20')[0].sentOn === FEB, '보낸 분은 보낸 날과 함께')

/* ── 임원 임기 한 통 ── */
const dir = corp({}, [OFF('대표이사 김한솔 2024-07-20 중임 · 3년이면 2027-07-20 만료')])
ok(!officerLetter(dir, '2027-06-01') && officerLetter(dir, '2027-07-01')?.ids.join() === 'officer:2027-07-20', '총회 철이 아닐 때 끝나는 이사는 한 달 전')
const n = outboundNotices([dir], '2027-07-01', '이상호').find((x) => x.kind === 'officer')
ok(!!n && /김한솔 대표님/.test(n.text) && /7월 20일에 끝납니다/.test(n.text) && /정관에 임기를 2년으로/.test(n.text) && !/저희가|과태료/.test(n.text), '글', n?.text)
const sentDir = withNoticeSent(dir, n!, '2027-07-01', '2027-07-01T03:00:00.000Z').record
ok(!officerLetter({ ...sentDir }, '2027-07-05') && officerLetter(sentDir, '2027-07-25')?.ids.join() === 'officer:2027-07-20@done', '보내면 조용 · 끝난 뒤 등기를 마쳤는지 한 번')
ok(normalizeNotices({ 'officer:2027-07-20@done': '2027-07-25' }).notices?.['officer:2027-07-20@done'] === '2027-07-25', '표시가 저장을 견딘다')
ok(!officerLetter(dir, '2027-09-20'), '끝난 지 오래면 묻지 않는다(옛 등기부등본일 수 있다)')
const both = corp({ notices: { 'greet:2026-agm': FEB } }, [OFF('대표이사 김한솔 2024-04-10 중임 · 3년이면 2027-04-10 만료 / 감사 이감사 2024-05-10 취임 · 정기총회까지 2027-03-31 만료')])
ok(!officerLetter(both, '2027-03-25'), '총회 준비 글에서 말씀드린 것은 앞에서 또 보내지 않는다')
const first = officerLetter(both, '2027-04-05')
ok(first?.ids.join() === 'officer:2027-03-31@done' && /감사 이감사님\(3월 정기 주주총회\) 임기가/.test(first.lines[0]), '감사는 총회가 지난 뒤 등기를', JSON.stringify(first))
ok(officerLetter({ ...both, notices: { ...both.notices, 'officer:2027-03-31@done': '2027-04-05' } }, '2027-04-15')?.ids.join() === 'officer:2027-04-10@done', '한 분 이야기를 했어도 다음 분 것은 따로')
// 총회 철에 같이 끝난 분은 한 통으로
ok(!officerLetter({ ...full, notices: { 'greet:2026-agm': FEB } }, '2027-03-20'), '총회를 여는 달에는 등기를 재촉하지 않는다')
const two = outboundNotices([full], '2027-04-05', '').filter((x) => x.kind === 'officer')
ok(two.length === 1 && /김한솔님\(3월 10일\) · 감사 이감사님\(3월 정기 주주총회\)/.test(two[0].text), '대표이사 · 감사를 한 통으로', two.map((x) => x.text).join(' | '))
ok(!officerLetter(withNoticeSent(full, two[0], '2027-04-05', '2027-04-05T03:00:00.000Z').record, '2027-04-06'), '보내면 둘 다 조용')
ok(!officerLetter(corp({ sales: { stage: 'proposal' }, contract: {}, status: 'waiting' }, [OFF('대표이사 김한솔 2024-07-20 중임 · 3년이면 2027-07-20 만료')]), '2027-07-01'), '계약 전 업체 없음')

/* ── 만나서 · 일정표 · 말 ── */
ok(agmTalk(full, FEB).some((t) => /보수 한도/.test(t)) && !agmTalk(full, '2026-11-01').length, '총회 석 달 전부터 여쭐 말', JSON.stringify(agmTalk(full, FEB)))
ok(meetingScript(full, [], [], [], [], [], agmTalk(full, FEB)).sections.some((s: { id: string }) => s.id === 'agm'), '대본에 한 칸')
ok(buildYearPlan(full, [], [], FEB).months.flatMap((m) => m.items).some((i) => i.path === '/?greet=agm&only=c1'), '1년 일정표의 총회 줄에서 보낼 글로')
ok(!buildYearPlan(corp({ sales: { stage: 'proposal' }, contract: {}, status: 'waiting' }), [], [], FEB).months.flatMap((m) => m.items).some((i) => i.path?.startsWith('/?greet=agm')), '계약 전 업체의 일정표에는 단추 없음')
const ctx = { today: FEB, clients: [full] } as never
const say = (t: string) => planCommand(t, ctx) as { kind: string; path?: string; ask?: never } | null
ok(say('주주총회 준비할 고객 누구야')?.path === '/?greet=agm' && say('한솔테크 주총 안내 써 줘')?.path === '/?greet=agm&only=c1', '말로 창 열기')
const card = newsResult(say('한솔테크 임원 임기 언제 끝나')?.ask as never, FEB, full)
ok(/대표이사 2027\.3\.10까지/.test(card.title) && card.rows.length === 3 && card.rows.some((r) => r.label === '감사 이감사' && /2027\.3\.31까지 · 정기총회/.test(r.value)) && card.notes?.some((x) => x.includes('상법')), '임기를 물으면 사람마다 끝나는 날부터', JSON.stringify(card))
ok(/기록에 없어요/.test(newsResult({ ids: [], agm: 'term' }, FEB, corp()).title), '등기부등본이 없으면 그렇다고')
ok(/3월에 정기 주주총회/.test(newsResult(say('한솔테크 주주총회에서 뭐 정해야 돼')?.ask as never, FEB, full).title), '총회를 물으면 그 회사 것으로')
ok(newsResult(say('주주총회에서 뭐 정해야 돼')?.ask as never, FEB, null).rows.length >= 4, '업체 없이 물으면 표 그대로')
for (const t of ['주주총회 의사록 써 줘', '내일 주주총회 준비하기 넣어 줘', '주총 릴스 대본 써 줘', '한솔테크 주주총회 언제야']) ok(!/agm/.test(JSON.stringify(say(t) ?? '')), `받지 않는다 · ${t}`, JSON.stringify(say(t)))

console.log(`agm: ${pass} 통과 · ${fail} 실패`)
if (fail) process.exit(1)
