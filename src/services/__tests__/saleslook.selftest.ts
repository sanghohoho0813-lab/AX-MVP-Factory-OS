/**
 * D-1118 영업 돌아보기 · 안 된 까닭 — 까닭을 적는 길 · 새로 온 곳만 세는지 · 어디까지 갔는지 · 어디서 멈췄는지 · 말로 묻기.
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord, SalesStage } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { gatheredRecord } from '../clientGather'
import { recontacts, journalTouch } from '../recontact'
import { freshStop, salesStageOf, withSalesStage, withStopWhy } from '../salesPipeline'
import { cameOn, lookFrom, lookTitle, salesLook, sourceLine } from '../salesLook'
import { cleanStop, stopText } from '../stopWhy'
import { listAsk } from '../command/listCommand'
import { runListAsk } from '../command/listRun'
import { planCommand, type PlanContext } from '../command/router'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail: unknown = ''): void {
  if (ok) passed += 1
  else {
    failed += 1
    console.log(`FAIL ${name} — ${(typeof detail === 'string' ? detail : JSON.stringify(detail))?.slice(0, 900)}`)
  }
}
const TODAY = '2027-01-20'
const at = (day: string): string => `${day}T03:00:00.000Z`
let n = 0
const lead = (name: string, made: string, over: Record<string, unknown> = {}, sales: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({
    id: `c${(n += 1)}`, companyName: name, contactPhone: '010-1234-5678', status: 'waiting', createdAt: at(made), updatedAt: at(made), activity: [],
    sales: { stage: 'lead', source: '소개', referrer: '', interests: [], concern: '', expectedFee: null, history: [{ at: at(made), from: null, to: 'lead' }], movedAt: at(made), ...sales },
    ...over,
  } as never)
const moved = (r: ClientOpsRecord, ...steps: [SalesStage, string][]): ClientOpsRecord => steps.reduce((x, [to, day]) => withSalesStage(x, to, at(day)), r)
const note = (clientId: string, kind: string, day: string): JournalEntry => ({ id: `j${(n += 1)}`, entryType: 'note', kind, entryDate: day, content: `${kind} — 이야기`, clientId, completedAt: null, createdAt: at(day), updatedAt: at(day), dueDate: null, pinned: false, serviceKey: null }) as never

/* ── 까닭 ── */
{
  const r = moved(lead('한빛정밀', '2027-01-02'), ['m1done', '2027-01-06'])
  check('까닭 1 이야기 중인 곳에는 적지 않는다(단계가 바뀌었으면 그대로)', withStopWhy(r, { picks: ['cost'], note: '' }, at('2027-01-10')) === r)
  const lost = moved(r, ['lost', '2027-01-10'])
  const why = withStopWhy(lost, { picks: ['other', 'cost'], note: ' 내년에 다시 보자고 하심 ' }, at('2027-01-10'))
  check('까닭 2 고른 것 + 적은 말 · 활동 기록 한 줄', stopText(why.sales?.stopWhy) === '비용 부담 · 다른 곳과 함 — 내년에 다시 보자고 하심' && why.activity.filter((a) => a.text.includes('까닭 — 비용 부담')).length === 1, [why.sales?.stopWhy, why.activity[0]])
  const same = withStopWhy(why, { picks: ['cost', 'other'], note: '내년에 다시 보자고 하심' }, at('2027-01-11'))
  check('까닭 3 같은 것을 또 누르면 기록이 늘지 않는다', same.activity.length === why.activity.length)
  check('까닭 4 다시 읽어도 그대로 · 모르는 값은 버린다 · 아무것도 없으면 없는 것', JSON.stringify(normalizeClientOps(JSON.parse(JSON.stringify(why))).sales?.stopWhy) === JSON.stringify(why.sales?.stopWhy) && cleanStop({ picks: ['모름'], note: ' ' }) === undefined && cleanStop(null) === undefined)
  const back = moved(why, ['m2', '2027-01-15'])
  check('까닭 5 다시 진행해도 지우지 않는다(다음 미팅 준비에 쓴다)', stopText(back.sales?.stopWhy).startsWith('비용 부담'))
  const hold = moved(r, ['hold', '2027-01-10'])
  const again = withStopWhy({ ...hold, nextAction: '', nextActionDueDate: '' }, { picks: ['later'], note: '', again: '2027-04-10' }, at('2027-01-10'))
  check('까닭 6 보류 + 다시 연락할 날 → 다음 할 일 한 줄', again.nextAction === '다시 연락드리기' && again.nextActionDueDate === '2027-04-10', [again.nextAction, again.nextActionDueDate])
  const kept = withStopWhy({ ...hold, nextAction: '2차 미팅', nextActionDueDate: '2027-02-01' }, { picks: [], note: '', again: '2027-04-10' }, at('2027-01-10'))
  check('까닭 7 적어 둔 다음 약속은 덮지 않는다 · 이탈에는 다시 연락할 날을 넣지 않는다 · 이상한 날은 버린다', kept.nextAction === '2차 미팅' && withStopWhy({ ...lost, nextAction: '', nextActionDueDate: '' }, { picks: [], note: '', again: '2027-04-10' }).nextAction === '' && withStopWhy({ ...hold, nextAction: '', nextActionDueDate: '' }, { picks: [], note: '', again: '0027-04-1' }).nextAction === '')
  const due = recontacts([again], '2027-04-10', '김은혜', journalTouch([], '2027-04-10'))
  check("까닭 8 그날이 되면 '다시 연락' 목록에 · 까닭은 내 화면 줄에만(고객 글 0)", due.length === 1 && /때가 아님/.test(due[0].title) && !/때가 아님|보류|까닭/.test(due[0].text), due.map((x) => [x.title, x.text]))
  const other = lead('한빛정밀 주식회사', '2027-01-12')
  check('까닭 9 두 기록을 모아도 까닭이 남는다', stopText(gatheredRecord(other, why, at('2027-01-15')).sales?.stopWhy).startsWith('비용 부담'), gatheredRecord(other, why, at('2027-01-15')).sales)
}

/* ── 셈 ── */
const signed = (r: ClientOpsRecord, day: string, amount: number): ClientOpsRecord =>
  ({ ...moved(r, ['contracted', day]), status: 'active', contract: { ...r.contract, signedAt: day }, fees: [{ id: `f${(n += 1)}`, kind: 'retainer', label: '착수금', amount, status: 'paid', dueDate: day, paidAt: day, condition: null, serviceKey: null, note: '' }] }) as never
{
  const a = signed(moved(lead('가람정밀', '2026-12-01'), ['m1done', '2026-12-05']), '2026-12-15', 3_000_000)
  const b = lead('나래식품', '2026-12-10', {}, { source: '스레드' })
  const c = withStopWhy(moved(lead('다온기계', '2026-12-12'), ['m1done', '2026-12-16'], ['lost', '2026-12-20']), { picks: ['cost'], note: '' })
  const d = moved(lead('라온산업', '2027-01-03', {}, { source: '상담 링크' }), ['lost', '2027-01-08'])
  const e = moved(lead('마루건설', '2026-11-02'), ['closing', '2026-11-20'], ['hold', '2026-11-25'])
  const old = lead('바다물류', '2026-03-01')
  const straight = normalizeClientOps({ id: 'st', companyName: '사라정공', status: 'active', createdAt: at('2026-12-20'), sales: { stage: 'contracted', source: '', history: [{ at: at('2026-12-20'), from: null, to: 'contracted' }], movedAt: at('2026-12-20') } } as never)
  const movedIn = lead('아라테크', '2026-12-21', { activity: [{ id: 'm', at: at('2026-12-21'), kind: 'profile', text: '엑셀 목록에서 옮겨 옴' }] })
  const noted = withStopWhy(moved(lead('자람유통', '2027-01-04'), ['hold', '2027-01-09']), { picks: [], note: '사모님과 상의' }, at('2027-01-09'))
  const all = [a, b, c, d, e, old, straight, movedIn, noted]
  const journal = [note(b.id, '방문', '2026-12-14'), note(b.id, '방문', '2027-02-02')]
  const l = salesLook(all, journal, 'q', TODAY)
  check('셈 1 기간의 첫날 — 석 달 · 1년 · 달 끝은 그 달 마지막 날로', lookFrom('q', TODAY) === '2026-10-20' && lookFrom('year', TODAY) === '2026-01-20' && lookFrom('q', '2027-05-31') === '2027-02-28')
  check('셈 2 처음부터 계약 고객 · 옮겨 온 곳은 빼고 몇 곳인지', l.came === 6 && l.skipped === 2 && !cameOn(straight) && !cameOn(movedIn), [l.came, l.skipped])
  check('셈 3 만남(미팅 단계 · 업무 일기 방문) · 제안 · 계약', l.met === 4 && l.offered === 2 && l.signed === 1 && l.amount === 3_000_000, [l.met, l.offered, l.signed, l.amount])
  check('셈 4 이야기 중 + 보류 + 안 됨 + 계약 = 새로 온 곳', l.going === 1 && l.hold === 2 && l.lost === 2 && l.going + l.hold + l.lost + l.signed === l.came, [l.going, l.hold, l.lost])
  check('셈 5 어디서 왔나 — 계약한 순 · 금액', l.sources[0].name === '소개' && sourceLine(l.sources[0]) === '4곳 가운데 1곳 계약 · 300만원' && l.sources.reduce((s, x) => s + x.came, 0) === l.came, l.sources)
  check('셈 6 어디서 멈췄나 — 만나기 전 2 · 만난 뒤 1 · 제안한 뒤 1', l.stops.map((s) => s.list.length).join() === '2,1,1', l.stops.map((s) => [s.label, s.list.map((r) => r.companyName)]))
  check('셈 7 까닭 — 고른 것 · 글만 적은 곳 · 안 적은 곳', l.whys.map((w) => `${w.label} ${w.list.length}`).join() === '비용 부담 1,그 밖(적어 둔 글) 1' && l.blank.map((r) => r.companyName).sort().join() === '라온산업,마루건설', [l.whys.map((w) => w.label), l.blank.map((r) => r.companyName)])
  check('셈 8 가장 많이 멈춘 자리에 맞는 말 한 줄 · 갈 곳', /만나기 전에 멈춘 곳이 가장 많아요/.test(l.tip?.text ?? '') && l.tip?.to === '/?notices=1', l.tip)
  check('셈 9 한 줄 제목', lookTitle(l) === '석 달 동안 새로 온 6곳 가운데 1곳이 계약했어요', lookTitle(l))
  check('셈 10 계약까지 며칠 — 가운데 값', l.days === 14, l.days)
  const dec = salesLook(all, journal, 'q', TODAY, { from: '2026-12-01', to: '2026-12-31', label: '12월' })
  check('셈 11 짚은 달만 — 그때 온 곳이 지금 어디까지 갔는지', dec.came === 3 && lookTitle(dec) === '12월에 새로 온 3곳 가운데 1곳이 계약했어요', [dec.came, lookTitle(dec)])
  const none = salesLook([], [], 'q', TODAY)
  check('셈 12 아무도 없으면 0 · 말은 지어내지 않는다', lookTitle(none) === '석 달 동안 새로 온 곳이 없어요' && none.tip === null && none.first === null && none.days === null)
  check('셈 13 한 곳만 멈췄으면 버릇이라고 하지 않는다', salesLook([c], [], 'q', TODAY).tip === null)
  const hi = { ...d, notices: { 'hello:2027-01-03': at('2027-01-06') } } as ClientOpsRecord
  const f = salesLook([hi, { ...lead('차오름', '2027-01-05', {}, { source: '상담 링크' }), notices: { 'hello:2027-01-05': at('2027-01-05') } } as ClientOpsRecord], [], 'q', TODAY).first
  check('셈 14 상담 신청한 분께 첫 연락까지 — 그날 한 곳 · 가장 늦은 곳', f?.n === 2 && f.sameDay === 1 && f.slow?.days === 3 && f.slow.record.companyName === '라온산업', f)
  check('셈 15 보관한 곳은 안 된 곳으로 · 계약한 곳은 보관해도 계약', salesLook([{ ...b, archivedAt: at('2027-01-10') }, { ...a, archivedAt: at('2027-01-10') }], journal, 'q', TODAY).lost === 1 && salesStageOf(a) === 'contracted')

  /* ── 독립 검토에서 나온 것 ── */
  // 연락 안 한 신청이 사라지지 않는다
  const ask3 = ['가', '나', '다'].map((x) => lead(`신청${x}`, '2027-01-04', {}, { source: '상담 링크' }))
  const f3 = salesLook([{ ...ask3[0], notices: { 'hello:2027-01-04': at('2027-01-04') } } as ClientOpsRecord, ask3[1], ask3[2], lead('오늘신청', TODAY, {}, { source: '상담 링크' })], [], 'q', TODAY).first
  check('검토 3 상담 신청 3곳 가운데 1곳만 그날 · 연락한 기록이 없는 곳 2곳(오늘 온 것은 아직)', f3?.n === 3 && f3.sameDay === 1 && f3.none === 2, f3)
  // 다시 진행했다가 또 멈춘 곳
  const twice = moved(withStopWhy(moved(lead('두번', '2026-12-01'), ['hold', '2026-12-10']), { picks: ['later'], note: '' }, at('2026-12-10')), ['m2', '2026-12-20'], ['lost', '2027-01-05'])
  const t2 = salesLook([twice], [], 'q', TODAY)
  check('검토 4 또 멈춘 곳에 예전 까닭을 이번 까닭으로 세지 않는다', t2.whys.length === 0 && t2.blank.length === 1 && !freshStop(twice), [t2.whys, t2.blank.length])
  const same2 = withStopWhy(twice, { picks: ['later'], note: '' }, at('2027-01-05'))
  check('검토 4b 같은 까닭을 다시 골라도 이번 까닭이 된다', freshStop(same2)?.picks.join() === 'later' && salesLook([same2], [], 'q', TODAY).whys.length === 1)
  check('검토 4c 보류에서 이탈로 이어 옮긴 것은 그 까닭 그대로', !!freshStop(moved(withStopWhy(moved(lead('이어', '2026-12-01'), ['hold', '2026-12-10']), { picks: ['cost'], note: '' }, at('2026-12-10')), ['lost', '2026-12-30'])))
  // 적어 둔 까닭을 지울 길
  const wiped = withStopWhy(same2, { picks: [], note: '', clear: true }, at('2027-01-06'))
  check('검토 6 까닭을 모두 끄고 저장하면 지워진다 · 지우라고 하지 않았으면 그대로', !wiped.sales?.stopWhy && withStopWhy(same2, { picks: [], note: '' }, at('2027-01-06')) === same2)
  // 제안했던 곳
  const gave = lead('제안했던곳', '2026-12-01', { activity: [{ id: 'p1', at: at('2026-12-10'), kind: 'sales', text: '제안 저장 — 견적 전달 · 2개 · 300만원' }] }, { proposal: { packages: ['a'], feeManwon: 300, status: '보류', at: '2026-12-15', monthly: null } })
  check('검토 7 제안 상태를 보류로 고쳐도 제안한 곳이다', salesLook([moved(gave, ['m1done', '2026-12-05'], ['lost', '2026-12-20'])], [], 'q', TODAY).stops.find((s) => s.key === 'offer')?.list.length === 1)
  const draft = lead('초안만', '2026-12-01', { activity: [{ id: 'p1', at: at('2026-12-10'), kind: 'sales', text: '제안 저장 — 제안서 작성 · 2개 · 300만원' }] })
  check('검토 7b 초안만 만든 곳은 아니다', salesLook([draft], [], 'q', TODAY).offered === 0)
  // 만난 사람이 그 대표님인가
  const say = (content: string, day: string) => ({ ...note('zz', '방문', day), content })
  const mm = { ...lead('만남셈', '2026-12-01'), id: 'zz' } as ClientOpsRecord
  check('검토 8 세무사 · 내부 회의 · 신보 방문 · 앞날은 만남이 아니다', [say('세무사 미팅 — 이야기', '2026-12-05'), say('신보 방문 — 상담', '2026-12-06'), say('내부 회의 진행함', '2026-12-07'), say('1차 미팅 함', '2027-02-05')].every((j) => salesLook([mm], [j], 'q', TODAY).met === 0) && salesLook([mm], [say('대표님 미팅 — 이야기 나눔', '2026-12-08')], 'q', TODAY).met === 1)
  // 처음부터 계약 고객
  const bare = normalizeClientOps({ id: 'bare', companyName: '계약고객', status: 'active', createdAt: at('2026-12-20'), contract: { signedAt: '2026-12-20' } } as never)
  const mixed = gatheredRecord(bare, lead('잠재기록', '2026-12-22', {}, { meetings: [{ id: 'm1', at: at('2026-12-23'), round: 1, text: '이야기', reaction: '' }] }), at('2027-01-02'))
  check('검토 10 계약 고객에 잠재 기록을 모아도 새로 온 곳이 되지 않는다', !cameOn(bare) && !cameOn(mixed), [cameOn(bare), cameOn(mixed), mixed.sales?.history])
  const plan0 = normalizeClientOps({ id: 'pl', companyName: '단계만', status: 'active', createdAt: at('2026-12-20'), activity: [{ id: 'a', at: at('2026-12-28'), kind: 'profile', text: '계약 단계 · 계약 전 → 계약 완료' }] } as never)
  check('검토 15 계약 전으로 등록했다가 단계만 옮긴 곳은 새로 온 곳', cameOn(plan0) === '2026-12-20', cameOn(plan0))

  /* ── 말로 ── */
  const ctx = { clients: all, today: TODAY } as unknown as PlanContext
  const SAYS: readonly (readonly [string, string | null])[] = [
    ['영업 돌아보기', 'q'], ['영업 성적 알려 줘', 'q'], ['왜 계약이 안 됐지', 'q'], ['계약이 왜 안 됐어', 'q'], ['이탈한 이유 알려 줘', 'q'], ['안 된 까닭 모아 줘', 'q'], ['보류 까닭 뭐야', 'q'],
    ['어디서 온 고객이 계약 많이 했어', 'q'], ['어디서 온 분이 제일 많이 계약했어', 'q'], ['계약률 얼마야', 'q'], ['최근 1년 계약률 알려 줘', 'year'], ['지금까지 계약률 얼마야', 'all'], ['12월 계약률 알려 줘', 'range'], ['올해 계약률 어때', 'range'],
    ['계약률 높이려면 어떻게 해', null], ['고객이 왜 안 살까', null], ['왜 계약을 미루실까', null], ['보류로 옮겨 줘', null], ['계약이 안 된 이유 적어 줘', null], ['이탈한 업체 어디야', null],
    // 독립 검토에서 나온 것 — 계약 · 영업을 말하지 않은 되물음 · 할 일 · 뜻 묻기 · 못 읽는 때
    ['왜 안 됐어', null], ['왜 안 했어?', null], ['왜 안 된 거야?', null], ['왜 안 된대', null], ['안 된 이유가 뭐야', null], ['왜 안 했는지 모르겠네', null], ['고객이 왜 안 했지', null],
    ['왜 안 됐는지 내일 세무사한테 물어봐야 돼', null], ['전환율이 뭐야', null], ['계약률이랑 매출 알려 줘', null], ['이탈 까닭 남기는 법', null], ['재작년 계약률 얼마야', null], ['재작년에 왜 계약이 안 됐지', null], ['재작년 12월 계약률', null], ['올해 3분기 계약률', null],
    ['이번 달 영업 어땠어', 'range'], ['지난달 영업 돌아봐 줘', 'range'], ['영업 분석해 줘', 'q'], ['계약까지 보통 며칠 걸려', 'q'], ['만난 고객 중 몇 명이 계약했어', 'q'], ['계약이 왜 이렇게 안 돼', 'q'], ['영업이 왜 안 됐지', 'q'], ['작년에 왜 계약이 안 됐지', 'range'],
  ]
  for (const [q, want] of SAYS) {
    const got = listAsk(q, TODAY)
    const key = got?.key === 'look' ? (got.range ? 'range' : got.look) : null
    check(`말 1 '${q}' → ${want ?? '다른 길'}`, key === want, got)
  }
  const plan = planCommand('왜 계약이 안 됐지', ctx)
  check('말 2 길잡이가 그대로 받는다', plan?.kind === 'list' && plan.ask.key === 'look', plan)
  const out = runListAsk({ key: 'look', look: 'q', heard: '영업 돌아보기' }, all, TODAY, () => true, journal)
  check('말 3 화면과 같은 제목 · 숫자 · 화면으로 가는 길', out.title === lookTitle(l) && out.links[0].path === '/sales/board?look=1' && out.rows.some((r) => r.value.includes('새로 온 6곳 · 만난 4곳 · 제안한 2곳 · 계약 1곳')), out)
  const dec2 = runListAsk({ key: 'look', look: 'q', range: { from: '2026-12-01', to: '2026-12-31' }, lookLabel: '12월', heard: '' }, all, TODAY, () => true, journal)
  check('말 3b 짚은 기간은 화면도 그 기간으로 · 뺀 곳 글은 화면과 같게', dec2.links[0].path === `/sales/board?look=1&from=2026-12-01&to=2026-12-31&span=${encodeURIComponent('12월')}` && !!out.notes?.some((x) => x.includes('처음부터 계약 고객이거나 목록에서 옮겨 온 2곳은 빼고')), [dec2.links, out.notes])
  check('말 4 AI 로 넘기는 글에 업체 이름 0', all.every((r) => !out.aiText.includes(r.companyName)), out.aiText)
  check('말 5 업무 일기를 못 읽었으면 세지 않는다', runListAsk({ key: 'look', look: 'q', heard: '' }, all, TODAY, () => true, null).ok === false)
}

console.log(`\nsaleslook: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
