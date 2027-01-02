/**
 * D-1118 영업 돌아보기 · 안 된 까닭 — 까닭을 적는 길 · 새로 온 곳만 세는지 · 어디까지 갔는지 · 어디서 멈췄는지 · 말로 묻기.
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord, SalesStage } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { gatheredRecord } from '../clientGather'
import { recontacts, journalTouch } from '../recontact'
import { salesStageOf, withSalesStage, withStopWhy } from '../salesPipeline'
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
  const noted = withStopWhy(moved(lead('자람유통', '2027-01-04'), ['hold', '2027-01-09']), { picks: [], note: '사모님과 상의' })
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

  /* ── 말로 ── */
  const ctx = { clients: all, today: TODAY } as unknown as PlanContext
  const SAYS: readonly (readonly [string, string | null])[] = [
    ['영업 돌아보기', 'q'], ['영업 성적 알려 줘', 'q'], ['왜 계약이 안 됐지', 'q'], ['계약이 왜 안 됐어', 'q'], ['이탈한 이유 알려 줘', 'q'], ['안 된 까닭 모아 줘', 'q'], ['보류 까닭 뭐야', 'q'],
    ['어디서 온 고객이 계약 많이 했어', 'q'], ['어디서 온 분이 제일 많이 계약했어', 'q'], ['계약률 얼마야', 'q'], ['최근 1년 계약률 알려 줘', 'year'], ['지금까지 계약률 얼마야', 'all'], ['12월 계약률 알려 줘', 'range'], ['올해 계약률 어때', 'range'],
    ['계약률 높이려면 어떻게 해', null], ['고객이 왜 안 살까', null], ['왜 계약을 미루실까', null], ['보류로 옮겨 줘', null], ['계약이 안 된 이유 적어 줘', null], ['이탈한 업체 어디야', null],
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
  check('말 4 AI 로 넘기는 글에 업체 이름 0', all.every((r) => !out.aiText.includes(r.companyName)), out.aiText)
  check('말 5 업무 일기를 못 읽었으면 세지 않는다', runListAsk({ key: 'look', look: 'q', heard: '' }, all, TODAY, () => true, null).ok === false)
}

console.log(`\nsaleslook: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
